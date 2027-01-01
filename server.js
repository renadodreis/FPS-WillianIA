/* ================================================================
   Servidor BATTLE ROYALE — Express (estáticos) + Socket.io.
   Uma sala global com máquina de estados:
     LOBBY → (host inicia) → PLAYING (nave→queda→combate) → ENDED → LOBBY
   Cada partida usa uma seed nova (mapa/loot/zona/rota da nave mudam).
   O servidor é dono de: fase da partida, loot dos baús, HP do boss,
   kills/colocação, vencedor, chat e ranking global.
   ================================================================ */
'use strict';
const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const { Server } = require('socket.io');
const CityProto = require('./city-destruction-protocol.js');
const ShipProto = require('./ship-protocol.js');
const BRColors = require('./brcolors.js');

const app = express();
// O harness usa um token por processo para não confundir uma porta ocupada
// por servidor antigo com o filho recém-criado. Em produção a variável não
// existe e nenhum header de QA é publicado.
if (process.env.QA_BOOT_TOKEN) {
  app.use((req, res, next) => {
    res.set('X-QA-Boot-Token', process.env.QA_BOOT_TOKEN);
    next();
  });
}
// Fonte autoral local: o builder pode lê-la, mas nenhuma variação codificada
// do caminho deve alcançar o express.static.
app.use('/assets/models', (req, res, next) => {
  let decoded;
  try {
    decoded = decodeURIComponent(req.path).replaceAll('\\', '/');
  } catch (error) {
    return res.sendStatus(400);
  }
  const normalized = path.posix.normalize('/' + decoded);
  if (path.posix.basename(normalized).toLowerCase() === 'boss-castle.v1.glb')
    return res.sendStatus(404);
  next();
});
/* cache: código do jogo REVALIDA sempre (no-cache + ETag = 304 barato) —
   sem isto o Cloudflare/navegador seguravam js antigo por 4h e o jogador
   via a versão velha mesmo com o deploy no ar. Modelos 3D são pesados e
   têm nome próprio versionado: podem cachear por 1 dia. */
app.use((req, res, next) => {
  if (req.path.startsWith('/assets/models/'))
    res.set('Cache-Control', 'public, max-age=86400');
  else if (req.path.startsWith('/vendor/'))
    res.set('Cache-Control', 'no-store');   // o SUCESSO troca por imutável (abaixo); erro não fica guardado
  else res.set('Cache-Control', 'no-cache');
  next();
});
/* AS BIBLIOTECAS DO CLIENTE SAEM DAQUI, não do CDN. O importmap buscava three,
   os addons e cannon-es no jsDelivr — 26 requisições por boot — e uma que
   falhasse (net::ERR_FAILED em 2 ms) travava o jogo em "CARREGANDO O
   MUNDO..." sem aviso nem nova tentativa: no 4G do jogador e na suíte (os
   "flakes de boot de XR" eram isso; laudo b92a932, §1). As versões são as que
   o cliente já usava (three 0.184 pelo alias `three-cliente`; o servidor e os
   bots seguem no `three` das dependências) e vão no CAMINHO: cache imutável.
   Versão instalada diferente da do caminho grita no log (falha silenciosa por
   construção é pior que falha barulhenta). */
const BIBLIOTECAS_DO_CLIENTE = [
  ['/vendor/three@0.184.0/build', 'three-cliente', 'build', '0.184.0'],
  ['/vendor/three@0.184.0/examples/jsm', 'three-cliente', 'examples/jsm', '0.184.0'],
  ['/vendor/cannon-es@0.20.0/dist', 'cannon-es', 'dist', '0.20.0'],
];
/* Cache imutável só na resposta de SUCESSO: o 404 e o 301 saíam com um ano de
   cache e a borda os guardava — na próxima troca de versão, um caminho errado
   ficaria errado por um ano (laudo af4eb8f). Sem redirecionamento de pasta. E
   em gzip no fio, como os modelos: a borda comprime o JS, mas o servidor
   local mandava o three cru (o D6 medido aqui dava 5,4–5,9 MB). */
const VENDOR_IMUTAVEL = 'public, max-age=31536000, immutable';
for (const [rota, pacote, sub, versao] of BIBLIOTECAS_DO_CLIENTE) {
  let instalada = null;
  try { instalada = JSON.parse(fs.readFileSync(path.join(__dirname, 'node_modules', pacote, 'package.json'), 'utf8')).version; } catch { /* abaixo */ }
  if (instalada !== versao) console.error(`[VENDOR] ${pacote} instalado ${instalada} ≠ ${versao} (${rota}) — o cliente vai quebrar`);
  const dir = path.join(__dirname, 'node_modules', pacote, sub);
  app.use(rota, servirComprimido({ dir, aceita: url => /\.js$/i.test(url),
    tipo: 'application/javascript; charset=UTF-8', cache: VENDOR_IMUTAVEL }).middleware);
  app.use(rota, express.static(dir, { index: false, redirect: false, setHeaders: res => res.set('Cache-Control', VENDOR_IMUTAVEL) }));
}
/* MULTIVIEW NO HEADSET, atrás de `?multiview=1` (js/xr/multiview.js explica).
   O arquivo do three sai remendado de um endereço PRÓPRIO, com o hash dos bytes
   no caminho: o cache das bibliotecas é imutável, e byte novo pede URL nova. Sem
   a chave, ninguém chega aqui e o remendo nem é calculado. Se o three instalado
   não casar com o remendo, a página sai com o three de sempre e o log grita. */
const THREE_BUILD = path.join(__dirname, 'node_modules', 'three-cliente', 'build');
let threeMultiview = null;
function threeComMultiview() {
  threeMultiview ||= import(require('url').pathToFileURL(path.join(__dirname, 'js', 'xr', 'multiview.js')).href).then(({ remendarThree }) => {
    // o núcleo não muda: aponta para o de sempre, que o navegador talvez já tenha
    const js = Buffer.from(remendarThree(fs.readFileSync(path.join(THREE_BUILD, 'three.module.js'), 'utf8'))
      .replaceAll("'./three.core.js'", "'/vendor/three@0.184.0/build/three.core.js'"));
    const hash = require('crypto').createHash('sha256').update(js).digest('hex').slice(0, 10);
    return { js, gz: zlib.gzipSync(js, { level: 9 }), rota: `/vendor/three@0.184.0-mv.${hash}/build/` };
  }).catch(e => { console.error('[MULTIVIEW] remendo recusado, servindo o three original:', e.message); return null; });
  return threeMultiview;
}
app.get('/', (req, res, next) => {
  if (req.query.multiview !== '1') return next();
  threeComMultiview().then(m => {
    if (!m) return next();
    res.type('html').send(fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8')
      .replace('/vendor/three@0.184.0/build/', () => m.rota));
  }).catch(next);
});
app.get(/^\/vendor\/three@0\.184\.0-mv\.[0-9a-f]+\/build\/three\.module\.js$/, (req, res, next) => {
  threeComMultiview().then(m => {
    if (!m || !req.path.startsWith(m.rota)) return next();
    res.set('Cache-Control', VENDOR_IMUTAVEL);
    res.vary('Accept-Encoding').type('application/javascript');
    return /\bgzip\b/i.test(req.headers['accept-encoding'] || '') ? res.set('Content-Encoding', 'gzip').end(m.gz) : res.end(m.js);
  }).catch(next);
});
app.use('/vendor', (req, res) => res.status(404).set('Cache-Control', 'no-store').end());
// whitelist explícita: nada de server.js/node_modules baixável por qualquer um
const PUBLIC = ['index.html', 'style.css', 'game.js', 'multiplayer-client.js', 'br-game.js',
  'city-destruction-client.js', 'city-destruction-protocol.js', 'ship-protocol.js', 'brcolors.js', 'favicon.svg'];

/* DIÁRIO DO VR (js/xr/xrdiario.js): 30 s de jogo resumidos por quem joga sem
   cabo. Só vira linha de LOG: aberto a qualquer um, então corpo de 2 KB, número
   com teto, texto saneado e no máximo 30 linhas por minuto no servidor todo. */
const diarioVR = { minuto: 0, n: 0 };
const MODO_DE_ALTURA = new Map([['auto', 'AUTOMÁTICA'], ['sentado', 'SENTADO'], ['empe', 'EM PÉ']]);   // só estes três entram no log
app.post('/diag/vr', express.text({ type: () => true, limit: '2kb' }), (req, res) => {
  res.status(204).end();
  const minuto = Math.floor(Date.now() / 60000);
  if (diarioVR.minuto !== minuto) { diarioVR.minuto = minuto; diarioVR.n = 0; }
  if (++diarioVR.n > 30) return;
  let d; try { d = JSON.parse(req.body); } catch { return; }
  if (!d || typeof d !== 'object') return;
  const n = (v, max, casas = 0) => (Number.isFinite(+v) ? +Math.max(0, Math.min(max, +v)).toFixed(casas) : '?');
  const grau = v => (Number.isFinite(+v) ? (+v < 0 ? '-' : '+') + n(Math.abs(v), 20, 1) : '?');
  const faixa = l => (Array.isArray(l) ? l : []).slice(0, 3).map(v => n(v, 4, 2)).join('/') || '?';
  const ajuste = Number.isFinite(d.aj) ? Math.max(-50, Math.min(50, Math.round(d.aj))) : '?';
  const armas = Object.entries(d.armas && typeof d.armas === 'object' ? d.armas : {}).slice(0, 16)
    .map(([k, v]) => `${paraLog(k, 28)}=${n(v?.ok, 9999)}/${n(v?.n, 9999)}` +
      (v?.d === undefined ? '' : ` a ${n(v.d, 999)}m passou ${n(v.cm, 9999)}cm mira ${grau(v.x)}°dir ${grau(v.y)}°alto`) +
      (v?.sa ? ` (${n(v.sa, 9999)} sem alvo)` : '') + (v?.ba ? ` (${n(v.ba, 9999)} barrados)` : '') + (v?.oo ? ` (${n(v.oo, 9999)} pelo outro olho)` : '') + (v?.re ? ` (${n(v.re, 9999)} sem ajuda)` : '')).join(' · ');
  console.log(`[VR] parte=${n(d.parte, 9999)}${d.fim === true ? ' fim' : ''} ${d.online === true ? 'online' : 'solo'} ${n(d.seg, 3600)}s` +
    ` fps=${n(d.fps, 240)} p95=${n(d.p95, 60000)}ms pior=${n(d.pior, 600000)}ms >50ms=${n(d.q50, 1e5)} >200ms=${n(d.q200, 1e5)}` +
    ` cabeça=${faixa(d.alt)}m vista=${faixa(d.vista)}m altura=${MODO_DE_ALTURA.get(d.modo) || '?'} ajuste=${ajuste > 0 ? '+' : ''}${ajuste}cm` +
    `${n(d.dir, 1) === 1 ? ' dirigindo' : ''}${n(d.voo, 1) === 1 ? ' voando' : ''} vida=${n(d.vida, 999)} acertos: ${armas || '-'}`);
});
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
// probe automático dos navegadores por /favicon.ico → serve o SVG (evita o 404)
app.get('/favicon.ico', (req, res) => res.type('image/svg+xml').sendFile(path.join(__dirname, 'favicon.svg')));
for (const f of PUBLIC) app.get('/' + f, (req, res) => res.sendFile(path.join(__dirname, f)));
/* COMPRIMIDO NO FIO, UMA VEZ. O Cloudflare comprime o JS (o game.js chega em
   brotli, ~107 KB) mas passa o `model/gltf-binary` CRU, e os modelos são
   quase todo o boot do celular em 4G (14 de 17 MB; laudo a9a4ffd, D6). A
   geometria dos GLB é float sem compressão: gzip tira ~40 % do que o boot
   baixa. Cada arquivo é comprimido UMA vez, no threadpool do zlib, e fica em
   memória — comprimir por pedido disputaria a única vCPU com a partida. O
   1º pedido de um arquivo espera a compressão dele; em produção os modelos
   já rodam depois do boot. Só entra o que `aceita` deixa (e o que o
   express.static serviria: a fonte v1 do castelo sai com 404 no bloqueio
   acima, e sai daqui também). Vale para os modelos e para /vendor/. */
function servirComprimido({ dir, aceita, tipo, cache = null }) {
  const prontos = new Map();   // caminho da URL (decodificado) → Promise<{ gz, etag, mtime } | null>
  function comprimido(url) {
    let pronto = prontos.get(url);
    if (pronto) return pronto;
    if (!aceita(url)) return Promise.resolve(null);
    const arq = path.join(dir, url);
    pronto = fs.promises.stat(arq).then(st => {
      if (!st.isFile()) throw new Error('não é arquivo');
      // null = sai cru (gzip não ganhou nada); fica no mapa para não recomprimir
      return fs.promises.readFile(arq).then(buf => new Promise(res => zlib.gzip(buf, { level: 9 }, (err, gz) =>
        res(err || gz.length >= buf.length ? null
          : { gz, etag: `W/"gz-${buf.length.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`, mtime: st.mtime }))));
    }).catch(() => { prontos.delete(url); return null; });   // o que não existe não ocupa o mapa
    prontos.set(url, pronto);
    return pronto;
  }
  function preaquecer(sub = dir, url = '/') {
    let itens;
    try { itens = fs.readdirSync(sub, { withFileTypes: true }); } catch { return Promise.resolve(); }
    // um por vez: em produção a VM tem uma vCPU, e a partida roda nela
    return itens.reduce((fila, e) => fila.then(() => (e.isDirectory()
      ? preaquecer(path.join(sub, e.name), url + e.name + '/')
      : comprimido(url + e.name))), Promise.resolve());
  }
  function middleware(req, res, next) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.vary('Accept-Encoding');
    if (req.headers.range || !/\bgzip\b/i.test(req.headers['accept-encoding'] || '')) return next();
    let url;
    try { url = path.posix.normalize('/' + decodeURIComponent(req.path).replaceAll('\\', '/')); } catch { return next(); }
    comprimido(url).then(m => {
      if (!m) return next();
      res.set({ 'Content-Type': tipo, 'Content-Encoding': 'gzip', ETag: m.etag, 'Last-Modified': m.mtime.toUTCString() });
      if (cache) res.set('Cache-Control', cache);
      if (req.fresh) return res.status(304).end();
      res.set('Content-Length', String(m.gz.length));
      return req.method === 'HEAD' ? res.end() : res.end(m.gz);
    }, next);
  }
  return { middleware, preaquecer, comprimido };
}
const MODELOS_DIR = path.join(__dirname, 'assets', 'models');
const Modelos = servirComprimido({ dir: MODELOS_DIR, tipo: 'model/gltf-binary',
  aceita: url => /\.glb$/i.test(url) && path.posix.basename(url).toLowerCase() !== 'boss-castle.v1.glb' });
app.use('/assets/models', Modelos.middleware);
// modelos 3D: static restrito à pasta (o express.static bloqueia path traversal);
// a pasta agora tem subdiretórios (Armas/, Cenários/, Personagens/, Veículos/)
app.use('/assets/models', express.static(MODELOS_DIR));
app.use('/assets/audio', express.static(path.join(__dirname, 'assets', 'audio'), {
  index: false, redirect: false,
  setHeaders: res => res.set('Cache-Control', 'public, max-age=86400'),
}));
app.use('/js', express.static(path.join(__dirname, 'js'))); // módulos ES do jogo
const server = http.createServer(app);
// Testes com tick manual podem ocupar a thread do Chrome por minutos. O
// cliente de produção recarrega ao reconectar, mas o harness preserva o
// contexto para inspecioná-lo; em QA, portanto, mantenha a identidade viva.
/* QUEDA NÃO É SAÍDA (auditoria do multiplayer 338d153, MP-2): a conexão que
   cai sem o jogador pedir volta com a MESMA identidade e os eventos perdidos
   (connection state recovery do socket.io), dentro da janela em que o
   servidor guarda o personagem (`RECONEXAO_S`, ver o `disconnect`). */
const RECONEXAO_S = Math.max(1, +process.env.RECONEXAO_S || 120);
const io = new Server(server, {
  ...(process.env.QA_BOOT_TOKEN ? { pingTimeout: 10 * 60 * 1000 } : {}),
  connectionStateRecovery: { maxDisconnectionDuration: RECONEXAO_S * 1000, skipMiddlewares: true },
});
/* QUEM TROCA DE REDE (Wi-Fi → 4G) chega pela conexão nova com a velha ainda aberta
   deste lado: ela morreu sem fechar, e só o ping diz isso, até 45 s depois. A sessão só
   era guardada quando a velha fechava; ele ganhava outra identidade, a página
   recarregava e a partida acabava para ele. O `pid` só quem o recebeu conhece: quem
   chega com ele é o dono, e a conexão velha fecha na hora. */
{
  const sala = io.of('/'), restaurar = sala.adapter.restoreSession.bind(sala.adapter);
  sala.adapter.restoreSession = (pid, offset) => {
    for (const s of sala.sockets.values()) if (s.pid === pid) { s.conn.close(true); break; }
    return restaurar(pid, offset);
  };
}

/* ---------------- utilidades ---------------- */
const clean = s => String(s == null ? '' : s).replace(/[<>&"']/g, '').trim();
// versão leve: preserva aspas (nomes de arma, chat) — o cliente escapa antes de renderizar
const cleanSoft = s => String(s == null ? '' : s).replace(/[<>&]/g, '').trim();
const cleanNick = n => clean(n).slice(0, 14) || 'Recruta';
// texto do cliente que vai para o LOG: uma linha só, sem controle, com teto
// (um "\n[CHEAT] ..." no nick ou no `diag` forjaria linha própria no log)
// anti-teleporte: recusando seguido por este tempo, a posição re-ancora (lag extremo legítimo)
const RECUSA_ANCORA_MS = 1000;
// `state` por jogador: rajada máxima e ritmo sustentado (o cliente manda 20/s)
const STATE_RAJADA = 60, STATE_POR_S = 30;
const paraLog = (s, max = 60) => String(s == null ? '' : s)
  // eslint-disable-next-line no-control-regex -- tirar controle é o objetivo
  .replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/g, ' ').replace(/"/g, "'").slice(0, max);
// onde o jogador está na partida, para as linhas de diagnóstico
const faseDoJogador = p => match.phase !== 'PLAYING' ? match.phase.toLowerCase()
  : p.ship ? 'nave' : p.fall ? 'queda' : 'chão';
const tempoDePartida = () => match.phase === 'PLAYING' || match.phase === 'ENDED'
  ? ` · partida ${match.num} t=${Math.round((Date.now() - match.t0) / 1000)}s` : '';
const WEAPON_CODES = ['FUZIL', 'ESCOPETA', 'DMR', 'BAZUCA', 'PLASMA', 'FACA', 'SNIPER'];
function weaponCode(value) {
  const raw = cleanSoft(value).toUpperCase().slice(0, 48);
  return WEAPON_CODES.find(code => raw === code || raw.startsWith(code + ' ')) || null;
}
/* ---------------- postura (agachar) ----------------
   O `state` leva `crouch`: o `crouchT` do cliente (0 = em pé, 1 = agachado,
   olho 1,62 → 1,04 m no game.js). O servidor repassa no `playerUpdate` e é
   isso que abaixa o boneco remoto, as esferas de acerto dele e o que os bots
   enxergam (scripts/bots.js). Modelo client-authoritative: não há como provar
   que alguém está agachado, então o campo é LIMITADO para que mentir custe o
   mesmo que agachar de verdade:
   - número finito em [0, 1]; qualquer outra coisa vale 0 — em pé é a postura
     MAIS visível, então lixo no campo nunca esconde ninguém;
   - só a pé (nave, queda, paraquedas, carro e helicóptero valem 0);
   - agachado anda a 2,6 m/s (game.js CROUCH_SPEED). Acima de SPEED_MAX o
     jogador é repassado EM PÉ. A velocidade é o CAMINHO na janela (soma dos
     trechos entre pacotes aceitos), não o deslocamento: zigue-zague no lugar
     não a disfarça. A folga de 30 % cobre o tremor de chegada dos pacotes
     (medido em test/postura-servidor.test.js: ±40 ms não derruba ninguém).
   Custo para quem é honesto: quem agacha ANDANDO aparece agachado ~0,4 s
   depois (a janela ainda contém a caminhada); deslizando, aparece em pé. */
const CROUCH = Object.freeze({
  SPEED_MAX: 2.6 * 1.3,   // m/s
  WINDOW_S: 0.5,          // janela do caminho percorrido
  MIN_SPAN_S: 0.2,        // piso do denominador: rajada de pacotes não divide por ~0
  HIST_MAX: 64,           // teto do histórico sob flood de `state`
});
function crouchFromState(p, d, nowMs) {
  const car = Number.isInteger(d.car) ? d.car : -1;
  if (p.ship || p.fall || d.ship || d.fall || d.chute || car >= 0 || d.heli) {
    p.crouchHist = null;
    return 0;
  }
  const t = nowMs / 1000;
  const h = p.crouchHist || (p.crouchHist = []);
  const prev = h[h.length - 1];
  // `s` = caminho acumulado: tirar amostra do MEIO (teto) não apaga caminho
  const s = prev ? prev.s + Math.hypot(p.pos[0] - prev.x, p.pos[2] - prev.z) : 0;
  h.push({ t, x: p.pos[0], z: p.pos[2], s });
  while (h.length > 2 && t - h[1].t >= CROUCH.WINDOW_S) h.shift();
  if (h.length > CROUCH.HIST_MAX) h.splice(1, h.length - CROUCH.HIST_MAX);
  const raw = d.crouch;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 0;
  const span = Math.max(t - h[0].t, CROUCH.MIN_SPAN_S);
  return (h[h.length - 1].s - h[0].s) / span > CROUCH.SPEED_MAX ? 0 : Math.min(1, raw);
}

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- ranking global (best-effort em disco) ----------------
   AVISO: no free tier do Render o disco é efêmero — o arquivo zera quando
   o serviço dorme/redeploya. Cada navegador também guarda as próprias
   estatísticas em localStorage como espelho. */
// RANK_FILE por env: no deploy Docker o ranking vive num volume (/data)
const RANK_FILE = process.env.RANK_FILE || path.join(__dirname, 'br-rank.json');
let globalRank = {};
try { globalRank = JSON.parse(fs.readFileSync(RANK_FILE, 'utf8')); } catch (e) { globalRank = {}; }
let rankDirty = false;
function pruneRank(max = 500) { // sem teto, nicks aleatórios inflariam memória/disco pra sempre
  const keys = Object.keys(globalRank);
  if (keys.length <= max) return keys.length;
  keys.sort((a, b) => globalRank[b].points - globalRank[a].points);
  for (const k of keys.slice(max)) delete globalRank[k];
  return max;
}
setInterval(() => {
  if (!rankDirty) return;
  rankDirty = false;
  pruneRank();
  fs.writeFile(RANK_FILE, JSON.stringify(globalRank), () => {});
}, 5000).unref(); // unref: testes que dão require() conseguem encerrar
function saveRankNow() { // usado por testes/desligamento: grava sem esperar o intervalo
  pruneRank();
  fs.writeFileSync(RANK_FILE, JSON.stringify(globalRank));
}
function rankEntry(nick) {
  const key = nick.toLowerCase();
  if (!globalRank[key]) globalRank[key] = { nick, points: 0, wins: 0, kills: 0, matches: 0, sumPlace: 0 };
  globalRank[key].nick = nick;
  return globalRank[key];
}
function topRank(n = 10) {
  return Object.values(globalRank)
    .sort((a, b) => b.points - a.points).slice(0, n)
    .map(r => ({ nick: r.nick, points: r.points, wins: r.wins, kills: r.kills,
      matches: r.matches, avgPlace: r.matches ? +(r.sumPlace / r.matches).toFixed(1) : 0 }));
}

/* ---------------- estado da sala/partida ---------------- */
const WORLD = 1100, LIM = WORLD / 2 - 60; // limites úteis do mapa
const players = new Map(); // id -> { nick, colors, kills, alive, spectator, placement, pos, lastChat, lastHits: [] }

/* anfitrião: SÓ quem digitar o código vira host (nada de host aleatório).
   Código fixo abaixo; a variável de ambiente HOST_CODE sobrescreve se quiser trocar. */
const HOST_CODE = String(process.env.HOST_CODE || 'QUEDALIVRE').toUpperCase();
let hostId = null;

/* knobs de teste (QA) — em produção ficam nos padrões */
const COUNTDOWN_S = Math.max(1, +process.env.COUNTDOWN_S || 10);
const NEXT_IN_S = Math.max(1, +process.env.NEXT_IN_S || 14);
const SALA_VAZIA_S = Math.max(1, +process.env.SALA_VAZIA_S || 60);   // sala vazia por isto volta à fábrica (MP-5)
const FLY_TIME = Math.max(1, +process.env.FLY_TIME || 55);
const BR_FAST = !!process.env.BR_FAST; // acelera o backstop da zona nos testes
const ZONE_HP = BR_FAST ? 20 : 175;
const ZONE_GRACE_S = BR_FAST ? 2 : 25;   // pós-voo: janela de queda sem punição
const FLOAT_AFTER_S = BR_FAST ? 3 : 60;  // "nunca pousou" vale a partir daqui
const AFK_MS = BR_FAST ? 4000 : 45000;
// invulnerabilidade de queda de paraquedas: só vale na janela inicial
// (nave termina em flyTime, a descida dura mais um tanto). Fora dela, o flag
// de queda não concede invulnerabilidade. Tunável nos testes.
const FALL_GRACE_S = Math.max(1, +process.env.FALL_GRACE_S || 30);
const ZONE_DRAIN_X = BR_FAST ? 10 : 1;
const CLAIM_COOLDOWN_MS = Math.max(500, +process.env.CLAIM_COOLDOWN_MS || 30000);
/* teto de conexões simultâneas por IP. Loopback é ISENTO (os bots e o host
   de teste conectam de localhost — sem isenção a lobby esvaziaria).
   IP_LIMIT_ALL=1 desliga o bypass (usado só nos testes). Atrás de proxy o
   IP real vem no X-Forwarded-For. */
const MAX_CONN_PER_IP = Math.max(1, +process.env.MAX_CONN_PER_IP || 6);
const IP_BYPASS_LOOPBACK = process.env.IP_LIMIT_ALL !== '1';
const connByIp = new Map();
// tentativas erradas de código de anfitrião contadas POR IP (o cooldown
// sobrevive a reconexão, ao contrário de um contador por-socket).
const claimFailByIp = new Map();
/* O COOLDOWN NÃO PODE MORRER COM A CONEXÃO. Antes, a ÚLTIMA conexão de um IP
   saindo levava o histórico de tentativas junto (era higiene de memória junto
   com o contador de conexões): quem errava 5 códigos ganhava 5 tentativas
   novas só reconectando — e agora existe um botão que desconecta (SOLO), o
   que deixaria o zerador a um clique. Aqui só sai o que JÁ EXPIROU, então o
   mapa segue limitado aos IPs com tentativa viva dentro da janela. */
function pruneClaimFails(now = Date.now()) {
  for (const [k, ts] of claimFailByIp) {
    const vivas = ts.filter(t => now - t < CLAIM_COOLDOWN_MS);
    if (vivas.length) claimFailByIp.set(k, vivas);
    else claimFailByIp.delete(k);
  }
}
const KILL_CREDIT_WINDOW_MS = 10000; // crédito de kill só com acerto validado nos últimos 10s
function clientIp(socket) {
  const xff = socket.handshake.headers['x-forwarded-for'];
  if (xff) return String(xff).split(',')[0].trim();
  return socket.handshake.address || 'unknown';
}
function isLoopback(ip) {
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip === 'unknown';
}
// GAS_DEFAULT (QA): fixa o modo inicial do gás — os testes legados assumem a
// clássica; em produção o padrão é 'auto' (cada partida sorteia o modo)
const GAS_DEFAULT = ['auto', 'classica', 'inversa', 'off'].includes(process.env.GAS_DEFAULT)
  ? process.env.GAS_DEFAULT : 'auto';
const CITY_DELAY_MS = Math.max(500, +process.env.CITY_DESTRUCTION_DELAY_MS || CityProto.DELAY_DEFAULT);
const CITY_IMPACT_MS = Math.max(300, +process.env.CITY_DESTRUCTION_IMPACT_DELAY_MS || CityProto.IMPACT_DELAY_DEFAULT);
// TEMPO da partida (regra da sala): escala o cronograma da zona/gás. 'normal' =
// ritmo atual (~8 min). Só o host altera; congelado no plano no início da partida.
const TEMPO_SCALE = { relampago: 0.38, curta: 0.62, normal: 1, longa: 1.5, maratona: 2.25 };
const TEMPO_MODES = Object.keys(TEMPO_SCALE);
const TEMPO_DEFAULT = TEMPO_MODES.includes(process.env.TEMPO_DEFAULT) ? process.env.TEMPO_DEFAULT : 'normal';

const match = {
  phase: 'LOBBY',            // LOBBY | COUNTDOWN | PLAYING | ENDED
  // WORLD_SEED fixa o mapa (QA/depuração); sem ela, seed aleatória por processo
  seed: process.env.WORLD_SEED ? (+process.env.WORLD_SEED >>> 0) : (Math.random() * 0xFFFFFFFF) >>> 0,
  num: 0,
  t0: 0,                     // Date.now() do início (nave decola)
  plan: null,                // { ship, zone, boss } enviado a todos
  aliveCount: 0,
  openedChests: new Map(),   // chave do baú -> quem o abriu
  drops: new Map(),          // dropId -> { pos, items, taken }
  dropSeq: 0,
  bossHp: 0, bossMaxHp: 0, bossDead: false,
  baus: null,                // { seed, lista, porChave }: os baús da semente (bausDaPartida)
  bauDoGolem: null,          // o lendário: nasce quando o golem cai
  carOwners: {},             // idx do veículo -> socket.id (posse arbitrada aqui)
  carSolto: {},              // idx -> { id, ate, t }: quem saiu reporta o carro que ainda rola
  alturaDoChao: null,        // heightAt do relevo da semente (o helicóptero no chão)
  solo: null,                // o sólido da semente (montarSolo): coluna, paredes, rocha
  veiculos: null,            // id -> vida/estado/pose (montarVeiculos, no início da partida)
  bombas: [],                // as bombas do posto: vida e estouro (montarBombas, no início da partida)
  heliOwner: null,           // socket.id de quem pilota o helicóptero
  flags: { golem: true, animais: true, zumbis: false, bots: 0, ciclo: 'auto', cidade: true, gas: GAS_DEFAULT, alien: true, tempo: TEMPO_DEFAULT }, // regras da sala (só o host altera)
  cityDestruction: { eventId: null, seed: null, state: 'intact', cinematicStartedAt: null, impactAt: null },
  countdownTimer: null, endTimer: null,
  botsPending: false,        // troca de "bots na sala" pedida durante a partida
};

function resetRoundState() {
  match.openedChests.clear();
  match.drops.clear();
  match.dropSeq = 0;
  match.bossHp = 0;
  match.bossMaxHp = 0;
  match.bossDead = !match.flags.golem;
  match.bauDoGolem = null;
  match.carOwners = {};
  match.carSolto = {};
  match.veiculos = null;
  match.bombas = [];
  match.heliOwner = null;
  match.alturaDoChao = null;
  match.solo = null;
}

/* troca de "bots na sala" pedida no meio da partida só materializa quando a
   sala volta ao lobby (ver o handler de setFlags) */
function applyPendingBots() {
  if (!match.botsPending) return;
  match.botsPending = false;
  syncBots();
}

function freeCarsOf(id) {
  for (const k of Object.keys(match.carOwners)) {
    if (match.carOwners[k] === id) {
      delete match.carOwners[k];
      { const veh = veiculoPorId(+k); if (veh) veh.semRede = null; }
      io.emit('carFree', { idx: +k });
    }
  }
}

/* Com 3600 e o núcleo contando como ponto fraco (js/golem.js; antes a esfera do
   corpo ficava na frente dele), o GOLEM caía 28 a 33 % mais rápido para quem mira
   no núcleo. Em 4200 a média das três miras (núcleo, cabeça, peito) volta à de
   antes: fuzil 16,4→16,6 s, 12 39,5→39,1 s, DMR 26,2→26,2 s, uma pessoa só. */
const GOLEM_HP = 4200;

function buildPlan(seed, gasMode = 'classica', tempo = 'normal') {
  const rng = mulberry32(seed ^ 0x9E3779B9);
  const tScale = TEMPO_SCALE[tempo] || 1; // escala a duração da zona pelo preset
  // nave: atravessa o mapa passando perto do centro
  /* as pontas DENTRO do quadrado em que a queda prende o jogador (br-game.js:
     ±WORLD_SIZE/2 − 8 = ±542): fora dele o salto saía preso na borda e o
     servidor via 78–230 m num pacote — strike e pose recusada para quem joga
     limpo, em 56,5 % das partidas no salto automático (auditoria do
     multiplayer 338d153, MP-4). Os sorteios são os mesmos (o resto do plano
     não muda). */
  const BORDA = 530, naBorda = v => Math.max(-BORDA, Math.min(BORDA, v));
  const a = rng() * Math.PI * 2;
  const ship = {
    from: [naBorda(Math.cos(a) * 620), naBorda(Math.sin(a) * 620)],
    to: [naBorda(-Math.cos(a) * 620 + (rng() - 0.5) * 300), naBorda(-Math.sin(a) * 620 + (rng() - 0.5) * 300)],
    alt: 250, flyTime: FLY_TIME,
  };
  // flag da sala: gás pode ser sorteado, invertido ou desligado (playtest:
  // "fechando de fora pra dentro sempre fica chato" + vulcão no canto)
  const gas = gasMode === 'auto' ? (rng() < 0.55 ? 'classica' : 'inversa') : gasMode;
  if (gas === 'off') return { ship, zone: [], gas, tempo, boss: { hp: GOLEM_HP } };
  // ritmo folgado: dá pra explorar o mapa antes do gás apertar (escalado por tempo)
  const waits = [110, 80, 65, 50, 40].map(w => Math.round(w * tScale));  // s parado antes de mexer
  const shrinks = [40, 32, 26, 22, 18].map(s => Math.round(s * tScale)); // s em movimento
  const dps = [1, 2, 4, 7, 12];
  const phases = [];
  let t = ship.flyTime + 30; // gás só começa a contar depois da queda
  if (gas === 'inversa') {
    // gás nasce pequeno no centro e cresce: o endgame é nas BORDAS do mapa
    // (centro fixo perto do meio — os 4 cantos, vulcão incluso, sobram)
    const radii = [16, 70, 150, 240, 360, 480];
    const cx = (rng() - 0.5) * 120, cz = (rng() - 0.5) * 120;
    for (let i = 0; i < 5; i++) {
      phases.push({ cx, cz, r0: radii[i], nx: cx, nz: cz, r1: radii[i + 1],
        tWaitEnd: t + waits[i], tShrinkEnd: t + waits[i] + shrinks[i], dps: dps[i] });
      t += waits[i] + shrinks[i];
    }
    return { ship, zone: phases, gas, tempo, boss: { hp: GOLEM_HP } };
  }
  // clássica: 5 fases encolhendo; cada centro cabe dentro do círculo anterior
  const radii = [560, 340, 200, 110, 55, 24];
  let cx = (rng() - 0.5) * 300, cz = (rng() - 0.5) * 300;
  for (let i = 0; i < 5; i++) {
    const r0 = radii[i], r1 = radii[i + 1];
    const ang = rng() * Math.PI * 2, d = rng() * Math.max(0, r0 - r1) * 0.8;
    const nx = Math.max(-LIM, Math.min(LIM, cx + Math.cos(ang) * d));
    const nz = Math.max(-LIM, Math.min(LIM, cz + Math.sin(ang) * d));
    phases.push({ cx, cz, r0, nx, nz, r1, tWaitEnd: t + waits[i], tShrinkEnd: t + waits[i] + shrinks[i], dps: dps[i] });
    t += waits[i] + shrinks[i];
    cx = nx; cz = nz;
  }
  return { ship, zone: phases, gas, tempo, boss: { hp: GOLEM_HP } };
}

/* loot dos baús — rolado no servidor (anti-trapaça leve) */
const WEAPON_TIERS = [ // idx do arsenal: 1=escopeta 0=fuzil 2=DMR 3=bazuca 4=plasma 6=sniper leve 7=escopeta rajada
  { rarity: 'incomum',  weapon: 1, ammo: 18 },
  { rarity: 'incomum',  weapon: 7, ammo: 27 },
  { rarity: 'raro',     weapon: 0, ammo: 90 },
  { rarity: 'raro',     weapon: 6, ammo: 30 },
  { rarity: 'épico',    weapon: 2, ammo: 24 },
  { rarity: 'lendário', weapon: 3, ammo: 3 },
];
/* espólio fixo, de quem foi buscar longe: o do golem, o do heliponto da TORRE NEXUS e o da sala do chefe, no alto do morro */
const BAU_FIXO = {
  boss: [{ type: 'weapon', rarity: 'lendário', weapon: 4, ammo: 160 }, { type: 'armor', amount: 100 }, { type: 'med' }, { type: 'med' }],
  torre: [{ type: 'weapon', rarity: 'lendário', weapon: 3, ammo: 6 }, { type: 'armor', amount: 50 }, { type: 'med' }],
  'favela-chefe': [{ type: 'weapon', rarity: 'lendário', weapon: 4, ammo: 120 }, { type: 'armor', amount: 100 }, { type: 'med' }, { type: 'nade' }],
};
function rollChest(rng, luck = 0) {
  const items = [];
  const r = rng() + luck;
  // todo mundo nasce só de faca: baú sem arma parece "baú vazio" — munição
  // solta caiu de 38% pra 12% e o resto sempre entrega uma arma (as bandas
  // preservam as proporções de raridade do arsenal expandido)
  if (r < 0.12) items.push({ type: 'ammo', amount: 40 + Math.floor(rng() * 50) });
  else if (r < 0.46) items.push({ type: 'weapon', ...WEAPON_TIERS[rng() < 0.5 ? 0 : 1] }); // incomum: escopeta clássica ou rajada
  else if (r < 0.74) items.push({ type: 'weapon', ...WEAPON_TIERS[rng() < 0.55 ? 2 : 3] }); // raro: fuzil ou sniper leve
  else if (r < 0.92) items.push({ type: 'weapon', ...WEAPON_TIERS[4] });
  else items.push({ type: 'weapon', ...WEAPON_TIERS[5] });
  if (rng() < 0.55) items.push({ type: 'med' });
  if (rng() < 0.3) items.push({ type: 'armor', amount: 50 });
  if (rng() < 0.22) items.push({ type: 'ammo', amount: 24 });
  if (rng() < 0.18) items.push({ type: 'nade' });   // sorteada por último: o resto do baú sai igual ao de sempre
  return items;
}

/* ---------------- ciclo da partida ---------------- */
function roster(withPos) {
  return [...players.entries()].map(([id, p]) => ({
    id, nick: p.nick, colors: p.colors, kills: p.kills,
    alive: p.alive, spectator: p.spectator, bot: !!p.bot,
    carregando: !p.greeted,   // conectou, mas o jogo dele ainda não subiu (MP-1)
    ...(withPos ? { pos: p.pos } : {}), // pos só no init — broadcast viraria wallhack
  }));
}
const sysChat = msg => io.emit('chat', { sys: true, msg });
const vivos = () => [...players].filter(([, p]) => !p.spectator && p.alive);
/* o total é contado AQUI: quem morre manda a lista antes do `checkVictory`, e o
   painel de todos ficava com um vivo a mais até a morte seguinte */
const broadcastRoster = () => {
  match.aliveCount = vivos().length;
  io.emit('roster', { phase: match.phase, players: roster(false), aliveCount: match.aliveCount, hostId });
};

function startCountdown() {
  if (match.phase !== 'LOBBY') return;
  match.phase = 'COUNTDOWN';
  let n = COUNTDOWN_S;
  sysChat(`Partida começando em ${n}s — se prepara!`);
  io.emit('countdown', { n });
  match.countdownTimer = setInterval(() => {
    n--;
    io.emit('countdown', { n });
    if (n <= 0) { clearInterval(match.countdownTimer); startMatch(); }
  }, 1000);
  broadcastRoster();
}

/* PRONTO = o `hello` chegou. O socket conecta no começo do módulo do jogo,
   antes do mundo; o ouvinte do `matchStart` só existe depois do boot do BR,
   no MESMO bloco síncrono que emite o `hello` (multiplayer-client.js). Quem
   não está pronto quando a partida começa perderia o `matchStart` e ficaria
   VIVO na nave sem nunca mandar estado: um fantasma contado nos vivos até o
   backstop de inatividade (auditoria do multiplayer 338d153, MP-1). */
const participa = p => !p.spectator && p.greeted;

function startMatch() {
  // sala esvaziou durante a contagem: volta pro lobby em vez de rodar partida vazia
  if (![...players.values()].some(participa)) {
    match.phase = 'LOBBY';
    broadcastRoster();
    return;
  }
  match.phase = 'PLAYING';
  match.num++;
  match.t0 = Date.now();
  match.plan = buildPlan(match.seed, match.flags.gas, match.flags.tempo);
  resetRoundState();
  match.plan.flags = { ...match.flags }; // congela as regras da partida
  // destruição da cidade: timestamps ABSOLUTOS do servidor (fonte de verdade)
  if (match.flags.cidade) {
    const seed = (match.seed ^ 0xC17DE57) >>> 0;
    match.cityDestruction = {
      eventId: 'city-' + (match.num) + '-' + seed,
      seed,
      state: 'intact',
      cinematicStartedAt: match.t0 + CITY_DELAY_MS,
      impactAt: match.t0 + CITY_DELAY_MS + CITY_IMPACT_MS,
    };
  } else {
    match.cityDestruction = { eventId: null, seed: null, state: 'intact', cinematicStartedAt: null, impactAt: null };
  }
  match.plan.city = match.flags.cidade ? { ...match.cityDestruction } : null;
  match.bossMaxHp = match.plan.boss.hp;
  match.bossHp = match.bossMaxHp;
  // veículos com vida cheia, nas vagas da semente (js/veiculo-vida.js)
  const mundo = mundoDaSemente(match.seed), frota = mundo && mundo.frota;
  if (!frota) console.error('[VEICULOS] frota indisponível nesta partida — veículo sem vida (regras não carregaram)');
  montarVeiculos(frota);
  montarBombas(mundo);
  match.alturaDoChao = frota ? mundo.altura : null;
  match.solo = frota ? mundo.solo : null;
  match.plan.veiculos = [...match.veiculos.values()].map(resumoDoVeiculo);
  match.bossDead = !match.flags.golem; // GOLEM desligado = já "morto" pro servidor
  match.aliveCount = 0;
  // slots da nave: atribuídos AQUI (cliente não escolhe), fixos durante o voo;
  // desconexão de um jogador não realoca os outros (índice por jogador).
  // O slot também é a âncora inicial do speed-check local (spawn fora dele
  // já conta como movimento impossível).
  const shipSlots = {};
  let slotIdx = 0;
  for (const [id, p] of players) {
    if (!participa(p)) { p.spectator = true; continue; } // entrou tarde ou ainda carrega: espectador
    p.alive = true; p.kills = 0; p.placement = 0;
    p.zoneHp = ZONE_HP; p.lastState = Date.now(); p.canDrop = true; p.landed = false; p.hitBy = {}; p.pendingDrop = null;
    shipSlots[id] = slotIdx;
    const sl = ShipProto.slotLocal(slotIdx);
    p.shipLocalPrev = [sl[0], ShipProto.DIMS.floorY, sl[1]];
    p.shipLocalT = match.t0;
    p.shipLocal = null;
    slotIdx++;
    match.aliveCount++;
  }
  match.plan.shipSlots = shipSlots;
  io.emit('matchStart', { t0: match.t0, serverNow: Date.now(), plan: match.plan, num: match.num });
  broadcastRoster();
  sysChat(`Partida #${match.num} começou — ${match.aliveCount} na nave. Boa sorte!`);
  console.log(`[MATCH ${match.num}] começou com ${match.aliveCount} jogadores · seed ${match.seed}`);
}

function endMatch(winnerId) {
  if (match.phase !== 'PLAYING') return;
  match.phase = 'ENDED';
  const w = winnerId ? players.get(winnerId) : null;
  if (w) { w.placement = 1; }
  // ranking da partida: colocação crescente
  const ranking = [...players.values()]
    .filter(p => !p.spectator && p.placement > 0)
    .sort((a, b) => a.placement - b.placement)
    .map(p => ({ nick: p.nick, kills: p.kills, placement: p.placement }));
  // pontos globais
  const total = ranking.length;
  for (const p of players.values()) {
    if (p.spectator || !p.placement) continue;
    const e = rankEntry(p.nick);
    e.matches++; e.kills += p.kills; e.sumPlace += p.placement;
    e.points += 5 + p.kills * 25 + (p.placement === 1 ? 100 : 0) +
      (p.placement <= Math.ceil(total / 2) ? 20 : 0);
    if (p.placement === 1) e.wins++;
  }
  rankDirty = true;
  io.emit('matchEnd', {
    winner: w ? { id: winnerId, nick: w.nick, kills: w.kills } : null,
    ranking, globalTop: topRank(), nextIn: NEXT_IN_S,
  });
  sysChat(w ? `🏆 ${w.nick} VENCEU a partida #${match.num} com ${w.kills} kills!` : 'Partida encerrada sem sobreviventes.');
  console.log(`[MATCH ${match.num}] vencedor: ${w ? w.nick : '(ninguém)'}`);
  // evento consumado morre com a partida: init do lobby seguinte não pode
  // carregar 'destroyed' antigo (cliente recarrega e nasceria em ruínas)
  match.cityDestruction = { eventId: null, seed: null, state: 'intact', cinematicStartedAt: null, impactAt: null };
  /* MAPA NOVO, sorteado já e montado enquanto a sala lê o resultado. O número fica nesta função até o `nextMatch`: quem o
     recebesse antes teria o mapa e os baús da próxima só para ele */
  const proxima = (Math.random() * 0xFFFFFFFF) >>> 0;
  adiantarMundo(proxima);
  match.endTimer = setTimeout(() => {
    mundos.delete(match.seed); match.baus = null;   // o da partida que acabou não serve a mais ninguém
    match.seed = proxima;
    // O cliente recarrega assim que recebe nextMatch. Limpe ANTES de publicar
    // o lobby, senão o init dessa recarga ainda contém os baús da rodada velha.
    resetRoundState();
    match.phase = 'LOBBY';
    for (const p of players.values()) { p.spectator = false; p.alive = false; p.placement = 0; }
    applyPendingBots(); // troca de "bots na sala" pedida durante a partida
    io.emit('nextMatch', { worldSeed: match.seed }); // browser recarrega; bots persistentes reconstroem o mapa
  }, NEXT_IN_S * 1000);
}

/* loot de morte: tipos conhecidos e tetos do que o jogo realmente solta
   (br-game.js e scripts/bots.js: munição 60, colete 50, armas com o pente) */
const DROP_TYPES = new Set(['weapon', 'ammo', 'armor', 'med', 'nade']);
const DROP_CAP = { weaponAmmo: 300, ammo: 60, armor: 50 };
// teto de munição por arma (índice do arsenal): o que baú/torre entregam, com folga
const DROP_WEAPON_AMMO = [300, 90, 96, 12, 300, 0, 90, 90];
const DROP_PENDING_MS = 5000;
function sanitizeDropItems(list) {
  let weapons = 0;
  return list.slice(0, 10).map(it => {
    if (!it || typeof it !== 'object') return null;
    const type = clean(it.type).slice(0, 8);
    if (!DROP_TYPES.has(type)) return null;
    const o = { type };
    if (type === 'weapon') {
      if (!Number.isInteger(it.weapon) || it.weapon < 0 || it.weapon >= DROP_WEAPON_AMMO.length || ++weapons > 7) return null;
      o.weapon = it.weapon;
      o.ammo = Math.max(0, Math.min(DROP_WEAPON_AMMO[it.weapon] ?? DROP_CAP.weaponAmmo, Math.round(+it.ammo) || 0));
    } else if (type === 'ammo' || type === 'armor') {
      o.amount = Math.max(0, Math.min(DROP_CAP[type], Math.round(+it.amount) || 0));
      if (!o.amount) return null;
    }
    const rar = clean(it.rarity).slice(0, 12);
    if (rar) o.rarity = rar;
    return o;
  }).filter(Boolean);
}
function publishDrop(p, items) {
  if (!p.canDrop || match.phase !== 'PLAYING' || !Array.isArray(p.pos)) return;
  p.canDrop = false;
  p.pendingDrop = null;
  const pos = p.pos.slice(0, 3);
  const id = 'drop' + (++match.dropSeq);
  match.drops.set(id, { pos, items, taken: false });
  io.emit('dropSpawn', { id, pos, items });
}

function checkVictory() {
  if (match.phase !== 'PLAYING') return;
  const alive = vivos();
  match.aliveCount = alive.length;
  if (alive.length === 1) endMatch(alive[0][0]);
  else if (alive.length === 0) endMatch(match.lastDead || null); // morte mútua: último a cair vence
}

/* ---------------- destruição da cidade (relógio do servidor) ----------------
   ticker curto em vez de setTimeout único: sobrevive a ajustes de relógio e
   garante transições exatamente-uma-vez por eventId. */
let cityFired = { cinematic: null, impact: null }; // eventIds já disparados
function cityBroadcast() { io.emit('cityDestruction', { ...match.cityDestruction }); }
setInterval(() => {
  const cd = match.cityDestruction;
  if (match.phase !== 'PLAYING' || !cd || !cd.eventId) return;
  const now = Date.now();
  if (cd.state === 'intact' && now >= cd.cinematicStartedAt && cityFired.cinematic !== cd.eventId) {
    cityFired.cinematic = cd.eventId;
    cd.state = 'cinematic';
    cityBroadcast();
    sysChat('⚠ ALERTA: mísseis se aproximando da cidade!');
  }
  if (cd.state === 'cinematic' && now >= cd.impactAt && cityFired.impact !== cd.eventId) {
    cityFired.impact = cd.eventId;
    cd.state = 'destroyed';
    // mortes autoritativas: última posição válida vs raio letal do centro da cidade
    const C = CityProto.CITY_CENTER, R = CityProto.CITY_KILL_RADIUS;
    const vitimas = [];
    for (const [id, p] of players) {
      if (p.spectator || !p.alive) continue;
      if (Math.hypot(p.pos[0] - C.x, p.pos[2] - C.z) > R) continue;
      vitimas.push([id, p]);
    }
    /* COLOCAÇÃO DE MORTE SIMULTÂNEA. Aqui não dá pra chamar checkVictory por
       vítima (como fazem `died` e o laço da zona): o ataque mata todo mundo do
       raio no MESMO instante, e encerrar no meio do laço coroaria alguém que
       também está dentro do raio. Mas ler `match.aliveCount` sem descontar as
       mortes que este laço está causando dava a MESMA colocação pra todas as
       vítimas ("#5 #5 #5 #2 #1"): as posições do meio não existiam e o bônus
       global de metade-de-cima caía no balde errado. Morte simultânea ocupa a
       faixa de baixo em BLOCO; a ordem dentro da faixa é arbitrária de direito. */
    let colocacao = match.aliveCount;
    for (const [id, p] of vitimas) {
      p.alive = false;
      p.placement = colocacao--;
      match.lastDead = id;
      freeCarsOf(id);
      io.emit('playerKilled', {
        victimId: id, victimNick: p.nick,
        killerId: null, killerNick: null, killerKills: 0,
        weapon: 'MÍSSEIS', byZone: false, byCity: true,
        cause: 'city',
        placement: p.placement,
      });
      console.log(`[CIDADE] ${p.nick} morreu no ataque de mísseis`);
    }
    cityBroadcast();
    broadcastRoster();
    checkVictory();
  }
}, 250).unref();

/* ---------------- zona autoritativa (backstop do servidor) ----------------
   O dano de gás normal é aplicado pelo cliente, mas cliente com aba oculta
   congela o loop e ficava "vivo flutuando fora da safe" pra sempre, travando
   a vitória. Aqui o servidor espelha o círculo e elimina quem o cliente não
   elimina: fora da zona, flutuando na altitude da nave ou AFK sem mandar estado. */
/* centro da nave em t — delega ao ship-protocol.js: o bob senoidal agora é
   IDÊNTICO em cliente e servidor (antes o cliente balançava e aqui não) */
function shipPosAt(t, plan = match.plan) {
  const pose = ShipProto.poseAt(plan.ship, t);
  return [pose.x, pose.y, pose.z];
}

function zoneAt(t, plan = match.plan) {
  const ph = plan.zone;
  if (!ph || !ph.length) return null; // gás desligado pela sala
  const inversa = plan.gas === 'inversa';
  let cur = null, shrinking = false, k = 0;
  for (const p of ph) {
    if (t < p.tWaitEnd) { cur = p; break; }
    if (t < p.tShrinkEnd) { cur = p; shrinking = true; k = (t - p.tWaitEnd) / (p.tShrinkEnd - p.tWaitEnd); break; }
  }
  if (!cur) {
    const last = ph[ph.length - 1];
    return { x: last.nx, z: last.nz, r: last.r1, dps: last.dps + 3, inversa };
  }
  if (shrinking) return {
    x: cur.cx + (cur.nx - cur.cx) * k, z: cur.cz + (cur.nz - cur.cz) * k,
    r: cur.r0 + (cur.r1 - cur.r0) * k, dps: cur.dps, inversa,
  };
  return { x: cur.cx, z: cur.cz, r: cur.r0, dps: cur.dps, inversa };
}
setInterval(() => {
  if (match.phase !== 'PLAYING' || !match.plan) return;
  const t = (Date.now() - match.t0) / 1000;
  const flyT = match.plan.ship.flyTime;
  if (t < flyT + ZONE_GRACE_S) return; // janela de queda: ninguém é punido ainda
  const zone = zoneAt(t);
  const now = Date.now();
  for (const [id, p] of players) {
    if (p.spectator || !p.alive) continue;
    const dz = zone ? Math.hypot(p.pos[0] - zone.x, p.pos[2] - zone.z) : 0;
    // gás mata onde o gás está: fora do círculo (clássica) ou dentro (inversa)
    const inGas = zone ? (zone.inversa ? dz < zone.r - 1 : dz > zone.r + 1) : false;
    const floating = p.pos[1] > 120 && t > flyT + FLOAT_AFTER_S; // nunca pousou
    const afk = now - (p.lastState || match.t0) > AFK_MS;        // parou de mandar estado
    if (inGas || floating) p.zoneHp -= (zone ? zone.dps : 4) * ZONE_DRAIN_X + (floating ? 6 : 0);
    else if (afk) p.zoneHp -= 25;
    else p.zoneHp = Math.min(ZONE_HP, p.zoneHp + 8);
    if (p.zoneHp <= 0) {
      p.alive = false;
      p.placement = match.aliveCount;
      match.lastDead = id;
      io.emit('playerKilled', {
        victimId: id, victimNick: p.nick,
        killerId: null, killerNick: null, killerKills: 0,
        weapon: inGas ? 'ZONA' : (floating ? 'QUEDA' : 'INATIVIDADE'),
        byZone: inGas, cause: inGas ? 'gas' : 'environment', placement: p.placement,
      });
      console.log(`[ZONA] servidor eliminou ${p.nick} (gás=${inGas} voando=${floating} afk=${afk})`);
      broadcastRoster();
      checkVictory();
      if (match.phase !== 'PLAYING') break; // partida acabou dentro do loop
    }
  }
}, 1000).unref(); // unref: só relevante pros testes de unidade (listen mantém o processo vivo)

/* invulnerável a combate PvP? nave (já validada pelo anti-cheat) OU queda
   de paraquedas dentro da janela inicial. `p.fall` já cobre fall+chute.
   `p.landed` fecha a janela assim que o jogador toca o chão (reporta estado
   sem ship/fall/chute) — depois disso o flag de queda não protege mais. */
function combatImmune(p) {
  if (p.ship) {
    // a nave só imuniza durante a janela do voo (relógio do SERVIDOR):
    // cliente que para de mandar estado ou segue forjando ship=true depois
    // do fim não fica imortal — o flag congelado expira sozinho aqui
    return !!match.plan && (Date.now() - match.t0) / 1000 <= match.plan.ship.flyTime + 8;
  }
  if (!p.fall || p.landed) return false;
  return match.plan && Date.now() - match.t0 < (match.plan.ship.flyTime + FALL_GRACE_S) * 1000;
}

/* ---------------- veículos com VIDA (autoridade do servidor) ----------------
   Decisão do dono (2026-09-28): "carro pode segurar tiro, mas não... pra
   sempre!!". Veículo inteiro segura bala no cliente e nos bots; a VIDA mora
   aqui, para todos verem o mesmo. A regra (vida por tipo, dano por arma,
   explosivo, queima, explosão) é UMA só, em js/veiculo-vida.js — o mesmo
   módulo que cliente e bots importam. Referência: docs/mobile/referencia-veiculos.md.

   Ciclo: inteiro → (vida 0) queimando: não segura mais bala, motor morto,
   QUEIMA_S para sair → explode: quem ainda está dentro morre (crédito a quem
   destruiu), quem está perto leva dano pela distância, e o veículo SOME.

   ONDE ESTÁ CADA VEÍCULO: nasce na vaga da semente (js/paredes.js monta a
   planta; o caminhão depende do relevo — daí o terreno aqui, o mesmo que os
   bots constroem) e passa a valer a pose do MOTORISTA arbitrado (`carOwners`),
   que já passou pelo anti-teleporte do `state`. Ninguém mais move um veículo
   no servidor. O helicóptero (único) segue quem o pilota. */
let VV = null;                  // js/veiculo-vida.js, carregado no boot
let Explosivo = null;           // js/explosivo.js: a reta do estilhaço em lataria (a explosão da bomba do posto)
let MundoNode = null;           // os módulos do mapa: relevo, planta, obstáculos, morro, baús
// QA: encurta a queima nos testes; em produção vale VV.QUEIMA_S
const VEICULO_QUEIMA_MS = process.env.VEICULO_QUEIMA_S ? Math.max(200, +process.env.VEICULO_QUEIMA_S * 1000 || 0) : null;
function carregarRegrasDeVeiculo() {
  const url = f => require('url').pathToFileURL(path.join(__dirname, 'js', f)).href;
  return Promise.all([import(url('veiculo-vida.js')), import(url('terrain.js')), import(url('config.js')), import(url('paredes.js')), import(url('explosivo.js'))])
    .then(([vv, terrain, config, paredes, explosivo]) => { VV = vv; Explosivo = explosivo; MundoNode = { terrain, CFG: config.CFG, paredes }; })
    .then(() => Promise.all([import(url('obstaculos.js')), import(url('maptoys-core.js')), import(url('vulcao-solido.js')),
      import(url('castle.js')), import(url('watchtower.js')), import(url('favela.js')), import(url('baus.js')), import(url('navecaida.js')), import(url('saida-veiculo.js'))]))
    .then(([obst, toys, vulcao, castelo, torre, favela, baus, disco, saida]) => { Object.assign(MundoNode, { obst, toys, vulcao, castelo, torre, favela, baus, disco, saida }); })
    .catch(err => {
      // falha BARULHENTA: sem a regra, veículo vira cobertura eterna
      console.error(`[VEICULOS] regras indisponíveis: ${err && err.message} — veículo NÃO terá vida nesta execução`);
    });
}
/* O MUNDO DA SEMENTE: frota, relevo e sólido. Montá-lo leva de 1 a 3 s numa vCPU, e ele
   era montado logo depois do `nextMatch`: o servidor parava com a sala inteira
   recarregando. Agora ele sai em ETAPAS (em cada `yield` o laço pode voltar), e o da
   próxima partida é montado durante a tela de resultado (`adiantarMundo`). Quem não
   pode esperar (a subida do servidor) esgota as etapas de uma vez.
   Na memória ficam no máximo dois: o de agora e o seguinte; cada um pesa uns 13 MB. */
const mundos = new Map();       // semente -> { frota, altura, solo }
let obra = null;                // { seed, etapas }: o que está sendo montado
let vulcaoLido;                 // a rocha do vulcão é a mesma em toda semente
function* montarMundo(s) {
  const mundo = { frota: null, altura: null, solo: null, bombas: [] };
  try {
    const { paredes: P, terrain, CFG } = MundoNode, antes = Math.random;
    let t;
    Math.random = mulberry32(s);   // seedado só enquanto o relevo nasce, como no cliente e nos bots
    try {
      t = terrain.createTerrain({ lerp: (a, b, k) => a + (b - a) * k, clamp: (v, a, b) => Math.max(a, Math.min(b, v)) });
      t.buildHeightGrid(CFG.WORLD_SIZE, CFG.TERRAIN_SEGS);
    } finally { Math.random = antes; }
    yield;
    const plano = P.planejarEstruturas({ rng: P.rngEstruturas(P.sementeNormalizada(s)), heightAt: t.heightAt,
      slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
    mundo.frota = VV.frotaDoPlano(plano, t.heightAt);
    mundo.bombas = VV.servicosDaPista(t.heightAt);
    mundo.altura = t.heightAt;
    yield;
    if (MundoNode.obst) mundo.solo = yield* montarSolo(s, t, plano);
  } catch (err) {
    console.error(`[SOLO] mundo da semente ${s} incompleto: ${err && err.message} — ${mundo.frota ? 'vale só o relevo' : 'veículo sem vida'}`);
  }
  return mundo;
}
function guardarMundo(s, mundo) {
  if (mundos.size > 1) mundos.delete(mundos.keys().next().value);
  mundos.set(s, mundo);
  return mundo;
}
function mundoDaSemente(seed) {
  if (!VV || !MundoNode) return null;
  const s = Number(seed) >>> 0;
  if (mundos.has(s)) return mundos.get(s);
  const esta = obra && obra.seed === s ? obra : { etapas: montarMundo(s) };   // se já ia pela metade, termina
  if (esta === obra) obra = null;
  let r; do r = esta.etapas.next(); while (!r.done);
  return guardarMundo(s, r.value);
}
/* o mundo da próxima, uma fatia por vez: relevo, morro e obstáculos são etapas de uns 0,2 s e não se partem; o resto anda
   de `FATIA_MS` em `FATIA_MS`, com o laço livre no meio para quem está na tela de resultado */
const FATIA_MS = 12, RESPIRO_MS = 40;
function adiantarMundo(s) {
  if (!VV || !MundoNode) return;
  const minha = obra = { seed: s, etapas: montarMundo(s) };
  const andar = () => {
    if (obra !== minha) return;
    const ate = performance.now() + FATIA_MS;
    let r; do r = minha.etapas.next(); while (!r.done && performance.now() < ate);
    if (!r.done) { setTimeout(andar, RESPIRO_MS); return; }
    obra = null;
    guardarMundo(s, r.value);
  };
  setTimeout(andar, RESPIRO_MS);
}
/* ONDE SE PISA, pela semente — o que o `groundAt` do cliente pisa e o que
   segura corpo: relevo, as paredes da semente (lajes, telhados, degraus,
   muros — menos o ACABAMENTO `noCollide`, que o helicóptero do cliente
   atravessa), as plataformas do castelo (adarve, escada da muralha —
   castleGeometry, js/castle.js), das torres de vigia (towerPlatforms), das
   cabanas (pisosDaCabana) e do Morro do Vagalume (js/favela.js) e a rocha do vulcão. Usos: o helicóptero pilotado não está PISANDO em nada, e
   o carro solto cai como cai um carro. */
const SOLO_CEL = 8;
function* montarSolo(seed, terreno, plano) {
  const M = MundoNode, morro = M.favela.montadaDe(terreno.heightAt);   // fica guardado no relevo: quem vem depois o acha pronto
  yield;
  const mundo = M.paredes.construirMundoSolido({ worldSeed: seed, heightAt: terreno.heightAt, slopeAt: terreno.slopeAt,
    WATER_LEVEL: terreno.WATER_LEVEL, CITY: terreno.CITY, plano });
  yield;
  const { WORLD_SIZE, TREE_COUNT, ROCK_COUNT } = M.CFG;
  const obstaculos = M.obst.construirObstaculos({ worldSeed: seed, heightAt: terreno.heightAt, slopeAt: terreno.slopeAt,
    biomeAt: terreno.biomeAt, noise: (x, z) => terreno.simplex.noise(x, z), WATER_LEVEL: terreno.WATER_LEVEL, CITY: terreno.CITY,
    VOLCANO: terreno.VOLCANO, sitios: plano.sites, WORLD_SIZE, TREE_COUNT, ROCK_COUNT });
  yield;
  const extras = M.toys.paredesDasAtracoes(obstaculos.atracoes, terreno.heightAt);
  const plataformas = M.castelo.castleGeometry({ center: plano.forte, heightAt: terreno.heightAt }).walkSurfaces
    .concat(...plano.torres.map(t => M.torre.towerPlatforms(t.x, t.z, t.y)), ...plano.cabanas.map(c => M.paredes.pisosDaCabana(c, terreno.heightAt)), morro.pisos);
  /* o interior da Torre Nexus: as MESMAS plataformas que o cliente empilha
     (js/structures.js) — os lances são rampa lógica contínua, e os degraus
     (caixas de bala) deixavam, no começo de cada degrau, uma faixa de 5–7 cm
     sem chão debaixo (o lance do andar de baixo, a 3,3 m) */
  const daTorre = mundo.cidade.nexus.ops.filter(op => op.plataforma).map(op => op.plataforma);
  /* o topo do DISCO do Visitante (js/navecaida.js): o mesmo lugar (sorteio próprio da
     semente, com os sítios do plano) e os mesmos triângulos que o cliente pisa */
  const disco = M.disco.montarDisco(M.disco.sitioDoDisco({ worldSeed: seed, heightAt: terreno.heightAt, biomeAt: terreno.biomeAt,
    WATER_LEVEL: terreno.WATER_LEVEL, CITY: terreno.CITY, VOLCANO: terreno.VOLCANO, sitios: plano.sites }), terreno.heightAt);
  plataformas.push({ x0: disco.caixa.x0, x1: disco.caixa.x1, z0: disco.caixa.z0, z1: disco.caixa.z1, superficie: (x, z) => M.disco.chaoDoDisco(disco, x, z), disco: true });
  // o topo das pedras BAIXAS, que o pé do cliente pisa e a roda sobe (js/obstaculos.js `pisosDasPedras`)
  plataformas.push(...obstaculos.pisosDasPedras);
  const indexar = lista => {
    const celulas = new Map();
    lista.forEach((w, i) => {
      for (let a = Math.floor(w.x0 / SOLO_CEL); a <= Math.floor(w.x1 / SOLO_CEL); a++)
        for (let b = Math.floor(w.z0 / SOLO_CEL); b <= Math.floor(w.z1 / SOLO_CEL); b++) {
          const k = a * 100000 + b;
          if (!celulas.has(k)) celulas.set(k, []);
          celulas.get(k).push(i);
        }
    });
    return celulas;
  };
  const estado = (paredes, plats) => {
    // pisável: tudo menos o que é só de bala — o acabamento da cidade (cobertura, caixa d'água) e, no morro, telha, guarita e
    // pórtico (`soBala`; o que se pisa lá entra por `pisos`). O carro bate nos mesmos: no que segura corpo e nas lajes
    const piso = paredes.filter(w => !(w.noCollide && (w.acabamento || w.soBala))), corpo = M.paredes.criarConsultaParedes(piso);
    // `soCorpo`: só o que segura o corpo (a conta de quem atravessa parede a pé; a laje de bala não entra)
    return { piso, celulas: indexar(piso), corpo, soCorpo: M.paredes.criarConsultaParedes(piso.filter(w => !w.noCollide)), plataformas: plats, celulasPlat: indexar(plats) };
  };
  if (vulcaoLido === undefined) try {
    vulcaoLido = M.vulcao.montarVulcao(fs.readFileSync(path.join(__dirname, M.vulcao.VULCAO_GLB.replace(/^\//, ''))), terreno.VOLCANO);
  } catch (err) { vulcaoLido = null; console.error(`[SOLO] vulcão indisponível: ${err && err.message}`); }
  yield;
  const baus = yield* M.baus.bausEmEtapas({ worldSeed: seed, heightAt: terreno.heightAt, slopeAt: terreno.slopeAt,
    WATER_LEVEL: terreno.WATER_LEVEL, VOLCANO: terreno.VOLCANO, mundo, obstaculos });
  return {
    heightAt: terreno.heightAt, VOLCANO: terreno.VOLCANO, vulcao: vulcaoLido, forte: plano.forte, baus, disco, aguaY: terreno.WATER_LEVEL,
    deFe: estado(M.paredes.paredesDoJogo(mundo).concat(extras), plataformas.concat(daTorre)),
    destruida: estado(M.paredes.paredesComCidadeDestruida(mundo).concat(extras), plataformas),
  };
}
const soloAtual = () => (match.solo ? (match.cityDestruction && match.cityDestruction.state === 'destroyed' ? match.solo.destruida : match.solo.deFe) : null);
const topoDaPlataforma = (p, x, z) => {
  if (p.superficie) return p.superficie(x, z);          // a borda da piscina do morro
  if (!p.ramp) return p.y;
  if (typeof p.heightAt === 'function') return p.heightAt(p.axis === 'x' ? x : z);
  const k = p.axis === 'x' ? (x - p.x0) / (p.x1 - p.x0) : (z - p.z0) / (p.z1 - p.z0);
  return p.y0 + (p.y1 - p.y0) * Math.max(0, Math.min(1, k));
};
/* a superfície mais alta DEBAIXO de y em (x, z) — onde estaria pisando quem
   está ali (o que fica acima, como uma cobertura, não conta) */
function superficieSob(x, z, y) {
  const S = match.solo;
  let g = match.alturaDoChao ? match.alturaDoChao(x, z) : -Infinity;
  if (!S) return g;
  const lim = y + 0.05, cel = Math.floor(x / SOLO_CEL) * 100000 + Math.floor(z / SOLO_CEL);
  const E = soloAtual();
  for (const i of E.celulas.get(cel) || []) {
    const w = E.piso[i];
    if (x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 && w.y1 <= lim && w.y1 > g) g = w.y1;
  }
  for (const i of E.celulasPlat.get(cel) || []) {
    const p = E.plataformas[i];
    if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
    const t = topoDaPlataforma(p, x, z);
    if (t <= lim && t > g) g = t;
  }
  if (S.vulcao) {
    const v = MundoNode.vulcao.chaoDoVulcao(S.vulcao, x, z, S.heightAt, S.VOLCANO);
    if (v <= lim && v > g) g = v;
  }
  return g;
}
/* OS BAÚS são da semente (js/baus.js) e a lista mora aqui: o cliente desenha a
   que vem no `init`. Um baú só abre se existe na partida e está ao alcance da
   posição que o servidor tem do jogador: os 12 m do `takeDrop`, no mesmo andar. */
const BAU_M = 12, BAU_ALTO = 5;
function bausDaPartida() {
  if (!match.baus || match.baus.seed !== match.seed) {
    const mundo = mundoDaSemente(match.seed), lista = mundo && mundo.solo ? mundo.solo.baus.lista : [];
    match.baus = { seed: match.seed, lista, porChave: new Map(lista.map(b => [b.key, b])) };
  }
  return match.baus;
}
function bauAoAlcance(p, key) {
  const bau = key === 'boss' ? match.bauDoGolem : bausDaPartida().porChave.get(key);
  if (!bau || !Array.isArray(p.pos)) return false;
  const l = MundoNode.baus.ondeFica(bau, match.cityDestruction && match.cityDestruction.state === 'destroyed');
  return Math.hypot(p.pos[0] - l.x, p.pos[2] - l.z) <= BAU_M && Math.abs(p.pos[1] - l.y) <= BAU_ALTO && seVe(p, l.x, l.y, l.z);
}
/* ...e se VÊ (js/baus.js `veOBau`): a distância deixava abrir pela parede. Com folga, porque a
   posição que o servidor tem é a do último pacote, e quem acabou de passar pela porta ainda está do
   lado de fora dela: vale de onde ele está ou de onde esteve no último segundo e meio. As paredes
   são as do chão que o servidor já tem */
const VISTO_S = 1.5, _pe = { x: 0, y: 0, z: 0 };
function seVe(p, x, y, z) {
  const E = soloAtual();
  if (!E) return true;
  const ate = Date.now() - VISTO_S * 1000, alvo = { x, y, z };
  for (let i = -1; i < (p.rastro ? p.rastro.length : 0); i++) {
    const q = i < 0 ? p.pos : p.rastro[i];
    if (i >= 0 && q[3] < ate) continue;
    _pe.x = q[0]; _pe.y = q[1]; _pe.z = q[2];
    if (MundoNode.baus.veOBau(E.corpo.segmentoBloqueado, _pe, alvo)) return true;
  }
  return false;
}
/* A PÉ PELA PAREDE: por enquanto só CONTADO no log, sem recusa nem marca. Entre dois pacotes
   seguidos de quem anda a pé, as retas da cintura e do peito batem no que segura o corpo. Pacote
   atrasado ou passo longo (a reta corta a esquina que o corpo contornou) não entra na conta */
const _de = { x: 0, y: 0, z: 0 }, _para = { x: 0, y: 0, z: 0 };
function atravessou(p, d, pos, now) {
  const E = soloAtual(), q = p.lastPos;
  if (!E || !q || now - p.lastPosT > 250 || d.ship || d.fall || d.chute || d.heli || (Number.isInteger(d.car) && d.car >= 0)) return;
  if (Math.hypot(pos[0] - q[0], pos[2] - q[2]) > 1 || Math.abs(pos[1] - q[1]) > 0.7) return;
  for (const h of [0.9, 1.4]) {
    _de.x = q[0]; _de.y = q[1] + h; _de.z = q[2]; _para.x = pos[0]; _para.y = pos[1] + h; _para.z = pos[2];
    if (!E.soCorpo.segmentoBloqueado(_de, _para)) return;
  }
  p.paredes = (p.paredes || 0) + 1;
  if (p.paredes === 1 || p.paredes === 10 || p.paredes % 100 === 0)
    console.log(`[PAREDE] ${paraLog(p.nick, 14)} a pé dentro de parede ${p.paredes}× (${faseDoJogador(p)}${tempoDePartida()}) perto de ${pos.map(v => v.toFixed(1)).join(', ')}`);
}
/* onde o jogador esteve (o que o servidor aceitou), para a folga do `seVe` */
function anotarRastro(p, pos, now, aPe = true) {
  const r = p.rastro || (p.rastro = Array.from({ length: 32 }, () => [0, 0, 0, -Infinity, false]));   // 1,6 s a 20 por segundo
  const q = r[p.rastroI = ((p.rastroI | 0) + 1) % r.length];
  q[0] = pos[0]; q[1] = pos[1]; q[2] = pos[2]; q[3] = now; q[4] = aPe;   // a pé (fora de veículo, nave e queda)
  if (aPe) p.ultimoAPe = pos;
}
/* EMBARCAR, a regra do cliente (js/saida-veiculo.js `alcancaVeiculo`): o pé a até 2,2 m do piso do
   veículo e a visada do peito à lataria. De onde o jogador está ou esteve A PÉ no último segundo e
   meio (a pose do servidor é a do último pacote), com meio metro de folga no desnível pela pose
   atrasada do veículo. Do 10º andar da Torre o helicóptero do terraço fica 3,5 m acima, atrás da laje */
const EMBARQUE_FOLGA_M = 0.5, _peE = { x: 0, y: 0, z: 0 };
function embarcaDaqui(p, veh, agoraPos = null) {
  const E = soloAtual(), S = MundoNode && MundoNode.saida;
  if (!E || !S || !veh) return true;   // sem o mundo da semente, só a distância de sempre
  const { piso } = S.pontosDoVeiculo(veh, veh.tipo), lim = S.DESNIVEL_EMBARQUE;
  const ate = Date.now() - VISTO_S * 1000, bloqueia = (a, b) => E.corpo.segmentoBloqueado(a, b);
  const vale = q => {
    if (Math.abs(q[1] - piso) > lim + EMBARQUE_FOLGA_M || Math.hypot(q[0] - veh.x, q[2] - veh.z) > POSSE_VEICULO_M) return false;
    _peE.x = q[0]; _peE.y = Math.max(piso - lim, Math.min(piso + lim, q[1])); _peE.z = q[2];
    return S.alcancaVeiculo(_peE, veh, veh.tipo, bloqueia);
  };
  if (agoraPos && vale(agoraPos)) return true;
  for (const q of p.rastro || []) if (q[3] >= ate && q[4] && vale(q)) return true;
  // e o último lugar a pé, tenha a idade que tiver: a rede parada na hora de embarcar envelhecia o rastro inteiro
  return !!p.ultimoAPe && vale(p.ultimoAPe);
}
/* o golem caiu: o baú dele fica fora do corpo, do lado de quem o derrubou */
function bauDoGolem(p) {
  if (!match.solo) return null;
  const c = MundoNode.baus.rondaDoGolem((Date.now() - match.t0) / 1000, match.solo.forte);
  return match.solo.baus.doGolem(c.x, c.z, Array.isArray(p.pos) ? { x: p.pos[0], z: p.pos[2] } : null);
}
/* estado da partida: id (índice da frota ou 'heli') -> veículo */
function montarVeiculos(frota) {
  match.veiculos = new Map();
  match.heliOwner = null;
  if (!frota) return;
  for (const f of frota) {
    const T = VV.TIPOS[f.tipo];
    match.veiculos.set(String(f.id), {
      id: f.id, tipo: f.tipo, vida: T.vida, vidaMax: T.vida, estado: 'inteiro',
      x: f.x, y: f.y, z: f.z, yaw: f.ry, explodeEm: 0, autor: null, tinta: 0,   // tinta: demãos da oficina (js/oficina.js, tintaDe)
    });
  }
}
const veiculoPorId = v => (typeof v === 'number' || typeof v === 'string') && match.veiculos
  ? match.veiculos.get(String(v)) || null : null;
/* AS BOMBAS DO POSTO (js/veiculo-vida.js BOMBA): a vida é daqui, como a do carro. Antes ela só estourava na tela de
   quem jogou a granada, e online virou enfeite intocável. As da semente (`bombasDaPista`: os serviços que não pintam),
   inteiras a cada partida; a oficina segue na lista do `abastecer`, que as lê daqui */
function montarBombas(mundo) {
  match.bombas = (mundo && mundo.bombas ? mundo.bombas.filter(s => !s.pinta) : [])
    .map((b, i) => ({ i, x: b.x, y: b.y, z: b.z, vida: VV.BOMBA.VIDA, estourou: false, autor: null, estourouEm: 0 }));
}
const bombaPorIndice = i => (Number.isInteger(i) && match.bombas ? match.bombas[i] || null : null);
const centroDaBomba = b => ({ x: b.x, y: b.y + VV.BOMBA.CENTRO_Y, z: b.z });
/* a meia diagonal da caixa da bomba: a folga de alcance, como o `raio` do veículo */
const RAIO_DA_BOMBA = () => Math.hypot(VV.BOMBA.MEIA_X, VV.BOMBA.MEIA_Z, (VV.BOMBA.Y1 - VV.BOMBA.Y0) / 2);
const resumoDaBomba = (b, now = Date.now()) => ({ b: b.i, estourou: b.estourou, haS: b.estourou ? Math.round((now - b.estourouEm) / 100) / 10 : 0 });
const resumoDoVeiculo = veh => ({ v: veh.id, tipo: veh.tipo, vida: Math.round(veh.vida), vidaMax: veh.vidaMax,
  estado: veh.estado, tinta: veh.tinta, pos: [veh.x, veh.y, veh.z], ry: veh.yaw,
  ...(veh.barro ? { barro: veh.barro, barroCor: veh.barroCor } : {}) });
/* O BARRO do carro (js/barro.js), que só o motorista conta: 0..100 e a cor. É desenho, não regra; vai dentro do
   `state` e do `playerUpdate` de quem dirige, e o servidor só o limita e o guarda para quem entra no meio */
function barroDoPacote(d) {
  const b = Math.round(+d.barro);
  if (!Number.isFinite(b) || !Number.isInteger(d.barroCor) || d.barroCor < 0 || d.barroCor > 0xffffff) return null;
  return [Math.max(0, Math.min(100, b)), d.barroCor];
}
/* quem está DENTRO: o motorista arbitrado, ou o piloto do helicóptero */
function ocupanteDe(veh) {
  if (!veh) return null;
  if (veh.id === 'heli') return match.heliOwner;
  return match.carOwners[veh.id] || null;
}
const dist3 = (a, b) => Math.hypot(a[0] - b.x, a[1] - b.y, a[2] - b.z);
/* janelas COMPARTILHADAS com shotHit/explosionHit: acerto em veículo não
   ganha cadência nem orçamento próprio — gasta o mesmo do tiro em jogador */
function consumirJanelas(p, dmgReq, now) {
  p.hitWindow = p.hitWindow.filter(t => now - t < 1000);
  if (p.hitWindow.length >= 12) return false;
  p.hitWindow.push(now);
  if (dmgReq <= 0) return false;
  p.dmgWindow = (p.dmgWindow || []).filter(e => now - e.t < 1000);
  if (p.dmgWindow.reduce((a, e) => a + e.d, 0) + dmgReq > 520) return false;
  p.dmgWindow.push({ t: now, d: dmgReq });
  return true;
}
/* e um teto do que um atirador tira de veículo por segundo (já com o
   multiplicador do explosivo) — VV.VEICULO_DANO_POR_S */
/* FOGUETE: o teto do pedido é por tipo (a bazuca tira até 200 de um jogador e
   600 do golem) e cada DETONAÇÃO gasta uma ficha de um balde de 3, que volta a
   1 a cada 2,6 s (a bazuca recarrega em 2,8 s). A mesma detonação — mesmo
   ponto, a menos de 0,5 m, em até 300 ms — fere várias vítimas com uma ficha só,
   mas cada vítima uma vez. Sem o balde, o teto maior abriria o orçamento: com
   ele cabem 6 detonações em 10 s, contra 40 antes. Vale em explosionHit,
   vehicleBlast e bossHit, com o balde dividido entre os três. */
const TETO_EXPLOSIVO = { GRANADA: 130, BAZUCA: 200 };
const BALDE_FOGUETE = { fichas: 3, recargaMs: 2600, mesmaMs: 300, mesmaM: 0.5 };
function detonacaoAceita(p, impact, vitima, now) {
  const b = p.baldeFoguete || (p.baldeFoguete = { fichas: BALDE_FOGUETE.fichas, t: now, ultima: null });
  const u = b.ultima;
  if (u && now - u.t <= BALDE_FOGUETE.mesmaMs &&
      Math.hypot(impact[0] - u.pos[0], impact[1] - u.pos[1], impact[2] - u.pos[2]) <= BALDE_FOGUETE.mesmaM) {
    if (u.vitimas.has(vitima)) return false;
    u.vitimas.add(vitima);
    return true;
  }
  b.fichas = Math.min(BALDE_FOGUETE.fichas, b.fichas + (now - b.t) / BALDE_FOGUETE.recargaMs);
  b.t = now;
  if (b.fichas < 1) return false;
  b.fichas -= 1;
  b.ultima = { t: now, pos: impact.slice(0, 3), vitimas: new Set([vitima]) };
  return true;
}
function consumirTetoDeVeiculo(p, dano, now) {
  p.vehWindow = (p.vehWindow || []).filter(e => now - e.t < 1000);
  if (p.vehWindow.reduce((a, e) => a + e.d, 0) + dano > VV.VEICULO_DANO_POR_S) return false;
  p.vehWindow.push({ t: now, d: dano });
  return true;
}
function danificarVeiculo(veh, dano, autorId) {
  if (veh.estado !== 'inteiro' || !(dano > 0)) return;
  veh.vida = Math.max(0, veh.vida - dano);
  if (veh.parado) veh.parado.t = Date.now();   // apanhou na bomba: recomeça
  veh.autor = autorId;
  if (veh.vida > 0) {
    /* CONFIÁVEL, não volátil: com o transporte ocupado (uma rajada acabou de
       gerar playerFired para todos) o volátil é descartado, e cada cliente
       ficaria com uma vida diferente — o contrário de "todos veem o mesmo".
       Medido: 12 tiros seguidos de um `vehicleHit` perdiam o `vehicleHp`. */
    io.emit('vehicleHp', { v: veh.id, vida: Math.round(veh.vida) });
    return;
  }
  // vida zero: deixa de proteger AGORA; explode depois da queima
  veh.estado = 'queimando';
  veh.explodeEm = Date.now() + (VEICULO_QUEIMA_MS || VV.QUEIMA_S * 1000);
  io.emit('vehicleBurning', { v: veh.id, pos: [veh.x, veh.y, veh.z], by: autorId });
}
function danificarBomba(b, dano, autorId) {
  if (!b || b.estourou || !(dano > 0)) return;
  b.vida = Math.max(0, b.vida - dano);
  b.autor = autorId;
  if (b.vida <= 0) estourarBomba(b);
}
/* a explosão em `pos` (um veículo, ou outra bomba) nas bombas inteiras: a reta de js/veiculo-vida.js `danoNaBomba`, a do
   solo (js/posto.js `explosao`: a do veículo, raio 8, e a da bomba, 9, dão a mesma reta, presa a RAIO_M) */
function ferirBombas(pos, autorId) {
  for (const b of match.bombas || []) {
    if (b.estourou) continue;
    const c = centroDaBomba(b), tira = VV.tetoNaBomba(Math.hypot(pos[0] - c.x, pos[1] - c.y, pos[2] - c.z));
    danificarBomba(b, tira, autorId);
  }
}
/* quem está perto da explosão em `pos` leva o dano de veículo que explode (VV.danoDaExplosaoDoVeiculo), com o crédito
   para `autorId` (a vítima declara quem a feriu; vale se o servidor viu). `pular`: quem já morreu dentro */
function ferirEmVolta(pos, fromPos, autorId, weapon, pular = null) {
  const autor = autorId && players.get(autorId), now = Date.now();
  for (const [id, p] of players) {
    if (id === pular || p.spectator || !p.alive || combatImmune(p)) continue;
    const dmg = VV.danoDaExplosaoDoVeiculo(Math.hypot(p.pos[0] - pos[0], p.pos[1] + 1 - pos[1], p.pos[2] - pos[2]));
    if (dmg <= 0) continue;
    if (autor && autorId !== id) (p.hitBy || (p.hitBy = {}))[autorId] = now;
    io.to(id).emit('youWereHit', {
      dmg, fromPos,
      shooterId: autor ? autorId : null, shooterNick: autor ? autor.nick : null,
      weapon,
    });
  }
}
/* A BOMBA ESTOURA, para todos ao mesmo tempo (confiável: é a fumaça e a queima na tela de cada um): fere em volta pela
   regra da explosão de veículo, tira da lataria dos carros ao lado a reta do solo ('POSTO', js/explosivo.js, com o
   multiplicador dela) e das outras bombas. A cadeia (bomba, carro, bomba) termina: cada bomba estoura uma vez e cada
   carro queima uma vez, e o carro só explode depois da queima, pelo relógio */
function estourarBomba(b) {
  b.estourou = true; b.vida = 0; b.estourouEm = Date.now();
  const c = centroDaBomba(b), pos = [c.x, c.y, c.z], autor = b.autor && players.get(b.autor);
  io.emit('bombaEstourou', { b: b.i, pos, by: b.autor });
  console.log(`[POSTO] bomba ${b.i} estourou${autor ? ` (${paraLog(autor.nick, 14)})` : ''}`);
  ferirEmVolta(pos, pos, b.autor, 'POSTO');
  const L = Explosivo && Explosivo.linhaDoVeiculo('POSTO');
  if (L && match.veiculos) for (const veh of match.veiculos.values()) {
    if (veh.estado !== 'inteiro') continue;
    const d = VV.distanciaAoVeiculo(c, { x: veh.x, y: veh.y, z: veh.z, yaw: veh.yaw }, veh.tipo);
    if (d >= L.raio) continue;
    danificarVeiculo(veh, VV.danoExplosivoNoVeiculo('POSTO', Math.round(L.max * (1 - d / L.raio) + 20)), b.autor);
  }
  ferirBombas(pos, b.autor);
}
function explodirVeiculo(veh) {
  veh.estado = 'destruido';
  const pos = [veh.x, veh.y, veh.z];
  const dentro = ocupanteDe(veh);
  if (veh.id === 'heli') match.heliOwner = null;
  else if (match.carOwners[veh.id]) { delete match.carOwners[veh.id]; io.emit('carFree', { idx: veh.id }); }
  io.emit('vehicleExploded', { v: veh.id, pos });
  const autor = veh.autor && players.get(veh.autor);
  const p = dentro && players.get(dentro);
  const mudou = !!(p && !p.spectator && p.alive);
  if (mudou) {
    // ainda dentro na explosão: morre (PUBG Mobile, Warzone)
    const id = dentro;
    p.alive = false;
    p.placement = match.aliveCount;
    match.lastDead = id;
    freeCarsOf(id);
    const killer = autor && veh.autor !== id && !autor.spectator ? autor : null;
    if (killer) killer.kills++;
    io.emit('playerKilled', {
      victimId: id, victimNick: p.nick,
      killerId: killer ? veh.autor : null, killerNick: killer ? killer.nick : null,
      killerKills: killer ? killer.kills : 0,
      weapon: 'VEÍCULO', byZone: false, cause: killer ? 'player' : 'explosion', placement: p.placement,
    });
    console.log(`[VEICULOS] ${p.nick} morreu dentro do veículo ${veh.id}`);
    match.aliveCount = Math.max(0, match.aliveCount - 1);
  }
  // quem está perto leva o dano pela distância (crédito de kill para quem destruiu), e as bombas do posto também
  ferirEmVolta(pos, [pos[0], pos[1] + 0.5, pos[2]], veh.autor, 'VEICULO', dentro);
  ferirBombas(pos, veh.autor);
  if (mudou) { broadcastRoster(); checkVictory(); }
}
/* quem está dentro ficou sem rede? Conexão fechada (`retorno`: o personagem está guardado) vale logo, e o veículo
   segue desde a última pose, como na tela dele. Conexão viva e calada espera mais (SEM_REDE.CALADO_MS), e aí o
   veículo parte de AGORA: desde a última pose ele daria um pulo de 1,5 s para os outros. Devolve a hora de partida, ou 0 */
function semRedeDesde(p, veh, now) {
  const quieto = now - Math.max(p.chegouState || 0, veh.poseT || 0);
  if (p.retorno) return quieto >= VV.SEM_REDE.MS ? veh.poseT || now : 0;
  return quieto >= VV.SEM_REDE.CALADO_MS ? now : 0;
}
/* SEM PILOTO, O HELICÓPTERO DESCE (js/veiculo-vida.js HELI_SOLTO, a conta do cliente e dos bots):
   a partir da última pose do piloto, até o chão que sustenta ou a água; largado rápido no ar, bate
   e explode ao tocar. Antes ficava parado no ar onde o piloto saiu — cobertura flutuante */
/* O PILOTO QUE CAIU DA REDE também o deixa sem piloto (js/veiculo-vida.js SEM_REDE): sem
   pose dele (`semRedeDesde`), desce pela mesma conta, e a pose vai aos outros no `playerUpdate` dele (o personagem está
   lá dentro). Antes ficava parado no ar até ele voltar, e os bots o viam descer sozinhos */
function descerHeliSolto(heli, now) {
  const dono = match.heliOwner && players.get(match.heliOwner);
  /* mudo é ELE calado, não o helicóptero sem pose: com o pé no chão ele segue mandando `state`, a pose do
     helicóptero para de valer e nada desce (security-regression: o piloto com o pé no chão) */
  const desde = dono && dono.alive ? semRedeDesde(dono, heli, now) : 0, mudo = desde > 0;
  if ((dono && dono.alive && !mudo) || heli.estado === 'destruido' || !match.solo || !VV.alturaDoHeliSolto) return;
  if (mudo && (!heli.semRede || heli.semRede.id !== match.heliOwner)) heli.semRede = { id: match.heliOwner, t0: heli.poseT || now, tCli: dono.ultimoT, ate: Infinity };
  if (!heli.solto) {
    const apoio = VV.apoioDoHeli(superficieSob(heli.x, heli.z, heli.y), match.solo.aguaY);
    if (!VV.heliSoltoPousou(heli.y, apoio)) heli.solto = { y0: heli.y, t0: desde || heli.poseT || now, apoio, bate: VV.heliSoltoBate(heli.y, heli.vel || 0, apoio) };
  }
  const S = heli.solto;
  if (S) heli.y = VV.alturaDoHeliSolto(S.y0, (now - S.t0) / 1000, S.apoio);
  const pousou = !S || VV.heliSoltoPousou(heli.y, S.apoio);
  if (mudo) repassarQuemCaiu(match.heliOwner, dono, heli, pousou, now);
  if (!S || !pousou) return;
  heli.solto = null; heli.vel = 0;
  if (S.bate) { console.log('[VEICULOS] helicóptero sem piloto bateu no chão'); explodirVeiculo(heli); }
}
/* O MOTORISTA QUE CAIU DA REDE com o carro andando (js/veiculo-vida.js SEM_REDE): o carro rola no rumo em
   que ia, freando como o carro largado, até parar ou até o casco tocar parede; o chão é o que sustenta. */
function rolarSemRede(now) {
  const E = soloAtual();
  for (const k in match.carOwners) {
    const id = match.carOwners[k], p = players.get(id), veh = veiculoPorId(+k);
    if (!p || !p.alive || !veh || veh.estado === 'destruido') continue;
    let R = veh.semRede && veh.semRede.id === id ? veh.semRede : null;
    if (!R) {
      const v = Math.hypot(veh.vx || 0, veh.vz || 0);
      // carro parado (ou que ninguém dirigiu ainda) fica onde está: não há o que rolar
      const desde = veh.poseT && v >= CARRO_SOLTO_RODANDO_MS ? semRedeDesde(p, veh, now) : 0;
      if (!desde) continue;
      const chao = superficieSob(veh.x, veh.z, veh.y);
      R = veh.semRede = { id, desde, t0: veh.poseT, tCli: p.ultimoT, x0: veh.x, z0: veh.z, ux: veh.vx / v, uz: veh.vz / v, v,
        folga: Math.max(0, Math.min(CARRO_SOLTO_NO_AR_M, veh.y - chao)), ate: Infinity };
    }
    if (R.ate === Infinity) {
      const d = VV.rolouSemRede(R.v, (now - R.desde) / 1000), x = R.x0 + R.ux * d, z = R.z0 + R.uz * d;
      const y = superficieSob(x, z, veh.y + 1) + R.folga;
      const bateu = !!E && cascoAtravessa(E, veh, x, y, z, veh.yaw);
      if (!bateu) { veh.x = x; veh.y = y; veh.z = z; }
      if (bateu || d >= VV.rolouSemRede(R.v, Infinity)) R.ate = now + 1000;   // parou: a pose parada segue 1 s (o volátil pode cair)
    }
    repassarQuemCaiu(id, p, veh, R.ate !== Infinity, now);
  }
}
/* o personagem de quem caiu está dentro do veículo que o servidor move: a pose dele é a do veículo, e os
   outros (e os bots) a recebem no `playerUpdate` dele, como recebiam quando ele mandava. Parado, mais 1 s */
function repassarQuemCaiu(id, p, veh, parado, now) {
  const R = veh.semRede;
  if (parado && R.ate === Infinity) R.ate = now + 1000;
  if (now > R.ate) return;
  p.pos = [veh.x, veh.y, veh.z]; p.lastPos = p.pos; p.lastPosT = now;
  const heli = veh.id === 'heli';
  // o relógio dele, estimado (o desenho dos outros espaça os pacotes por ele, js/interp-rede.js)
  const t = Number.isFinite(p.ultimoT) ? Math.round(p.ultimoT + (now - p.chegouState)) : undefined;
  io.except(id).volatile.emit('playerUpdate', { id, pos: p.pos, rotY: veh.yaw || 0, ship: false, chute: false, car: heli ? -1 : veh.id,
    heli, fall: false, nick: p.nick, colors: p.colors, bot: !!p.bot, heldWeapon: p.heldWeapon, crouch: 0, t });
}
/* o casco do carro de (veh) até (x, y, z) com rumo `a1` atravessa parede ou laje? (a grade 3 × 5 do carro solto) */
function cascoAtravessa(E, veh, x, y, z, a1) {
  const a0 = veh.yaw || 0, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
  for (const [lx, lz] of cantosDoCarro(veh.tipo)) {
    if (E.corpo.segmentoBloqueado(
      { x: veh.x + lx * c0 + lz * s0, y: veh.y + 0.6, z: veh.z - lx * s0 + lz * c0 },
      { x: x + lx * c1 + lz * s1, y: y + 0.6, z: z - lx * s1 + lz * c1 })) return true;
  }
  return false;
}
/* a velocidade do carro no plano, para ele rolar no rumo em que ia. Nos últimos RUMO_MS, e não entre duas poses: num
   aparelho lento a pose anda de tantos em tantos pacotes, e o último par dizia 0 ou o dobro (a 15 m/s o carro rolou 8,9 m
   em vez dos 17). Pelo relógio de quem MANDOU (o da chegada treme com a rede), quando os dois concordam em até 0,25 s;
   com o teto do carro solto */
const RUMO_MS = 300;
function rumoDoCarro(veh, pos, tRem, agora) {
  const R = veh.rastro || (veh.rastro = []), ult = R[R.length - 1];
  if (ult && agora - ult.c >= 1000) R.length = 0;
  R.push({ c: agora, t: Number.isFinite(tRem) ? tRem : NaN, x: pos[0], z: pos[2] });
  while (R.length > 2 && agora - R[1].c >= RUMO_MS) R.shift();
  const a = R[0], dtc = (agora - a.c) / 1000, dtr = (tRem - a.t) / 1000, dt = dtr > 0.03 && Math.abs(dtr - dtc) < 0.25 ? dtr : dtc;
  if (!(dt > 0.03)) { veh.vx = veh.vz = 0; return; }
  const vx = (pos[0] - a.x) / dt, vz = (pos[2] - a.z) / dt, k = Math.min(1, CARRO_SOLTO_MS / (Math.hypot(vx, vz) || 1));   // a do carro solto por pacote
  veh.vx = vx * k; veh.vz = vz * k;
}
setInterval(() => {
  if (match.phase !== 'PLAYING' || !match.veiculos) return;
  const now = Date.now();
  const heli = match.veiculos.get('heli');
  if (heli) descerHeliSolto(heli, now);
  rolarSemRede(now);
  for (const veh of match.veiculos.values()) {
    if (veh.estado !== 'queimando' || now < veh.explodeEm) continue;
    explodirVeiculo(veh);
    if (match.phase !== 'PLAYING') break;
  }
}, 100).unref();
/* a pose do veículo vem do seu ocupante — o `pos` dele já passou pelo
   anti-teleporte. Carro: só o motorista ARBITRADO (`enterCar`). Assumir um
   veículo exige estar perto da pose que o servidor conhece dele: o cliente
   entra a 4,5 m (carro) / 5 m (heli); a folga cobre o carro parado que a
   física local de cada cliente deixou rolar um pouco. */
const POSSE_VEICULO_M = 12;
const CARRO_SOLTO_JANELA_MS = 12000;   // o esportivo a 118 km/h rola ~53 m em poucos segundos
const CARRO_SOLTO_MS = 45;             // m/s por pacote (o esportivo faz ~42)
const CARRO_SOLTO_NO_AR_M = 1.5;       // o centro do chassi acima do que tem debaixo: no ar
const CARRO_SOLTO_VY_MAX = 15;         // m/s de subida na decolagem (≈ 11 m de pulo)
const CARRO_SOLTO_FOLGA_M = 1.2;       // folga da parábola (jitter, pose amostrada)
const CARRO_SOLTO_ALTURA_MAX_M = 14;   // acima do que tem debaixo, nunca
const CARRO_SOLTO_RODANDO_MS = 1.5;    // abaixo disto, o carro saiu parado: não há o que rolar
/* teto da parábola do carro solto no ar, no instante `agora`.
   SEM quique (laudo f672d81): reiniciar a parábola no "toque" entre dois
   pacotes deixava o carro pairar a ~2,8 m por quiques seguidos — a folga
   entrava na energia e voltava no teto do arco novo —, e nenhuma das sete
   saídas reais medidas precisava dele: o que conserta o carro que pula é a
   subida pela velocidade horizontal. Também sem a janela de meio segundo na
   decolagem: efeito medido zero. Mecanismo que não muda o carro honesto e
   abre o desonesto sai. */
const tetoDoAr = (ar, agora) => {
  const T = (agora - ar.t0) / 1000;
  return ar.y0 + ar.vy0 * T - 4.9 * T * T + CARRO_SOLTO_FOLGA_M;
};
/* pontos do casco por tipo (js/veiculo-vida.js, referencial do chassi:
   X = comprimento, Z = largura), com folga para o carro que raspa a parede */
const cantosDoTipo = new Map();
function cantosDoCarro(tipo) {
  let c = cantosDoTipo.get(tipo);
  if (c) return c;
  const T = VV.TIPOS[tipo];
  const [hl, hw] = T ? T.planta : [1.5, 0.7];
  /* grade 3 × 5 (comprimento × largura): só os cantos deixavam passar, entre
     as duas linhas, obstáculo mais estreito que a largura (o pilar de 0,5 m
     do saguão da Torre, laudo f672d81) — as linhas ficam a ≤ 0,3 m */
  const L = hl - 0.2, W = hw - 0.15;
  c = [];
  for (const lx of [-L, 0, L]) for (const lz of [-W, -W / 2, 0, W / 2, W]) c.push([lx, lz]);
  cantosDoTipo.set(tipo, c);
  return c;
}
// sem frota montada (terreno indisponível) não há pose para comparar
const posseArbitrada = () => !!(match.veiculos && match.veiculos.size);
function pertoDoVeiculo(p, veh) {
  return !!veh && Array.isArray(p.pos) && veh.estado !== 'destruido'
    && Math.hypot(p.pos[0] - veh.x, p.pos[1] - veh.y, p.pos[2] - veh.z) <= POSSE_VEICULO_M;
}
/* o helicóptero pilotado está NO AR: o cliente o segura a 0,55 m do chão
   (js/heli.js), pousado inclusive. Quem declara pilotar com o pé no relevo
   está a pé — e o bot não mira em quem pilota. */
const HELI_SOBRE_O_CHAO_M = 0.4;
const heliNoAr = pos => !match.alturaDoChao
  || (pos[1] >= match.alturaDoChao(pos[0], pos[2]) + HELI_SOBRE_O_CHAO_M
    && pos[1] - superficieSob(pos[0], pos[2], pos[1]) >= HELI_SOBRE_O_CHAO_M);
function poseDoOcupante(socketId, p, d) {
  if (!match.veiculos) return;
  const car = Number.isInteger(d.car) ? d.car : -1;
  if (car >= 0 && match.carOwners[car] === socketId) {
    const veh = veiculoPorId(car);
    if (veh && veh.estado !== 'destruido') {
      const agora = Date.now(), dtv = (agora - (veh.poseT || 0)) / 1000;
      // velocidade de quem dirige (o carro solto só rola se saiu rodando)
      if (dtv > 0.03 && dtv < 1) veh.vel = Math.hypot(p.pos[0] - veh.x, p.pos[2] - veh.z) / dtv;
      rumoDoCarro(veh, p.pos, d.t, agora);
      veh.x = p.pos[0]; veh.y = p.pos[1]; veh.z = p.pos[2]; veh.yaw = +d.rotY || 0; veh.poseT = agora;
      const sujo = barroDoPacote(d);
      if (sujo) [veh.barro, veh.barroCor] = sujo;
      const n = veh.parado;   // desde quando ele está parado aqui (abastecer)
      if (!n || Math.hypot(veh.x - n.x, veh.z - n.z) > VV.TANQUE.FOLGA_M) veh.parado = { x: veh.x, z: veh.z, t: agora };
    }
  }
  const heli = veiculoPorId('heli');
  if (!heli) return;
  if (d.heli && !p.ship && !p.fall && heli.estado !== 'destruido' && heliNoAr(p.pos)) {
    const dono = match.heliOwner && players.get(match.heliOwner);
    // o primeiro a pilotar leva — estando ao lado dele
    if ((!dono || !dono.alive) && pertoDoVeiculo(p, heli) && embarcaDaqui(p, heli)) match.heliOwner = socketId;
    if (match.heliOwner === socketId) {
      const agora = Date.now(), dtv = (agora - (heli.poseT || 0)) / 1000;
      if (dtv > 0.03 && dtv < 1) heli.vel = Math.hypot(p.pos[0] - heli.x, p.pos[1] - heli.y, p.pos[2] - heli.z) / dtv;
      heli.x = p.pos[0]; heli.y = p.pos[1]; heli.z = p.pos[2]; heli.yaw = +d.rotY || 0; heli.poseT = agora; heli.solto = null;
    }
  } else if (match.heliOwner === socketId) { match.heliOwner = null; heli.semRede = null; }
}

/* o jogador sai da sala de vez: na desconexão por escolha, ou quando a janela
   de reconexão de quem caiu acaba (MP-2) */
const QUEDA_INVOLUNTARIA = new Set(['transport close', 'transport error', 'ping timeout',
  'forced close']);   // a conexão velha de quem já voltou por outra (`restoreSession`, acima)
function sairDaSala(id, p, motivo) {
  players.delete(id);
  // host não migra pra gente aleatória: fica vago até alguém dar o código de novo
  if (hostId === id) hostId = null;
  freeCarsOf(id);
  if (match.heliOwner === id) match.heliOwner = null;
  if (players.size === 0) {
    if (match.phase === 'COUNTDOWN' && match.countdownTimer) clearInterval(match.countdownTimer);
    if (match.phase !== 'PLAYING' && match.phase !== 'ENDED') match.phase = 'LOBBY';
    /* sala vazia volta à FÁBRICA — mas só se ficar vazia. No `nextMatch`
       todos os navegadores recarregam e desconectam juntos (10 ms): só com
       humanos a sala chegava a 0 e o anfitrião, de volta 250 ms depois,
       achava as regras padrão (auditoria do multiplayer 338d153, MP-5). */
    clearTimeout(match.fabricaTimer);
    match.fabricaTimer = setTimeout(() => {
      if (players.size > 0) return;
      match.flags = { golem: true, animais: true, zumbis: false, bots: 0, ciclo: 'auto', cidade: true, gas: GAS_DEFAULT, alien: true, tempo: TEMPO_DEFAULT };
      match.cityDestruction = { eventId: null, seed: null, state: 'intact', cinematicStartedAt: null, impactAt: null };
      match.botsPending = false; // a sala zerou: não há troca pendente a aplicar
      syncBots(); // flags.bots voltou a 0
    }, SALA_VAZIA_S * 1000);
  }
  io.emit('playerLeft', { id });
  if (p) sysChat(`${p.nick} saiu`);
  if (p && p.alive) { p.alive = false; checkVictory(); }
  broadcastRoster();
  /* o MOTIVO separa aba que morreu (`transport close`, na hora) de aba que
     travou (`ping timeout`, 20–45 s depois do travamento) */
  console.log(`[-] ${id}${p ? ' ' + paraLog(p.nick, 14) : ''} (${players.size} online) motivo=${motivo || '?'}${tempoDePartida()}`);
}

/* ---------------- conexões ---------------- */
io.on('connection', socket => {
  // recusa a conexão acima do teto por IP (loopback isento)
  const ip = clientIp(socket);
  socket.data.ip = ip; // sempre disponível (ex.: rate-limit de claimHost por IP)
  if (!(IP_BYPASS_LOOPBACK && isLoopback(ip))) {
    const n = connByIp.get(ip) || 0;
    if (n >= MAX_CONN_PER_IP) {
      socket.emit('rejected', { reason: 'too_many_connections' });
      socket.disconnect(true);
      return;
    }
    connByIp.set(ip, n + 1);
    socket.data.ipCounted = ip;
  }
  /* VOLTOU: o socket.io recuperou a sessão (mesmo id) e o personagem ainda
     estava guardado — reencaixa, sem `init` (que faria o cliente recarregar) */
  const guardado = socket.recovered ? players.get(socket.id) : null;
  if (guardado && guardado.retorno) {
    clearTimeout(guardado.retorno);
    guardado.retorno = null;
    guardado.lastState = Date.now();
    console.log(`[~] ${socket.id} voltou (${guardado.nick})`);
  } else {
    const isMidMatch = match.phase === 'PLAYING' || match.phase === 'ENDED';
    players.set(socket.id, {
      nick: 'Recruta', colors: null, kills: 0,
      alive: false, spectator: isMidMatch, placement: 0,
      pos: [0, 0, 0], lastChat: 0, hitWindow: [], lastState: Date.now(), zoneHp: ZONE_HP, canDrop: true,
      bot: false, heldWeapon: 'FACA', ship: false, fall: false, chute: false, landed: false,
    });

    socket.emit('init', {
      id: socket.id,
      mode: 'br',
      worldSeed: match.seed,
      phase: match.phase,
      matchNum: match.num,
      t0: match.t0, serverNow: Date.now(),
      plan: match.phase === 'PLAYING' || match.phase === 'ENDED' ? match.plan : null,
      bossHp: match.bossHp, bossMaxHp: match.bossMaxHp, bossDead: match.bossDead, bauDoGolem: match.bauDoGolem,
      baus: bausDaPartida().lista,
      openedChests: [...match.openedChests.keys()],
      drops: [...match.drops.entries()].filter(([, d]) => !d.taken).map(([id, d]) => ({ id, pos: d.pos, items: d.items.length })),
      hostId,
      flags: match.flags,
      cityDestruction: match.cityDestruction,
      // quem entra no meio vê a mesma vida/estado dos veículos que todos veem
      veiculos: match.phase === 'PLAYING' && match.veiculos ? [...match.veiculos.values()].map(resumoDoVeiculo) : [],
      // e as bombas do posto que já estouraram (a fumaça que falta)
      bombas: match.phase === 'PLAYING' && match.bombas ? match.bombas.map(b => resumoDaBomba(b)) : [],
      players: roster(true).filter(p => p.id !== socket.id),
      globalTop: topRank(),
    });
    console.log(`[+] ${socket.id} (${players.size} online, fase ${match.phase})`);
  }
  broadcastRoster();

  /* a resposta diz a fase: o cliente que terminou de carregar DEPOIS do
     `matchStart` (que se perdeu) descobre que a partida começou sem ele */
  socket.on('hello', (d, cb) => {
    const p = players.get(socket.id); if (!p) return;
    if (typeof cb === 'function') {
      cb({ phase: match.phase, worldSeed: match.seed, matchNum: match.num, spectator: !!p.spectator });
    }
    p.nick = cleanNick(d && d.nick);
    p.bot = !!(d && d.bot);
    if (d && Array.isArray(d.colors)) p.colors = BRColors.sanitizeColors(d.colors); // hex validado: nunca vira avatar branco
    // pronto ANTES do roster: senão o 1º roster dele ainda dizia "carregando"
    const primeiro = !p.greeted;
    p.greeted = true;
    broadcastRoster();
    // o lobby emite hello a cada tecla digitada no nick — só anuncia UMA vez
    if (primeiro) sysChat(`${p.nick} entrou${p.spectator ? ' (espectador até a próxima partida)' : ''}`);
  });

  socket.on('requestStart', () => {
    if (socket.id === hostId && (match.phase === 'LOBBY')) startCountdown();
  });

  /* vira anfitrião apresentando o código (impresso no console do servidor) */
  socket.on('claimHost', (d, cb) => {
    const p = players.get(socket.id);
    if (!p) { if (typeof cb === 'function') cb({ ok: false }); return; }
    // 5 tentativas erradas por janela esfriam o IP (contador por IP, não por
    // socket — reconectar não devolve tentativas)
    const nowH = Date.now();
    const ipKey = socket.data.ip || 'unknown';
    const fails = (claimFailByIp.get(ipKey) || []).filter(t => nowH - t < CLAIM_COOLDOWN_MS);
    /* esfriando: a resposta DIZ que é espera (e quanto falta) — antes era a
       mesma recusa do código errado, e o cliente apagava o código salvo e
       dizia "código errado" até para o código certo, inclusive no aparelho
       do dono na mesma rede (auditoria do multiplayer 338d153, MP-7) */
    if (fails.length >= 5) {
      claimFailByIp.set(ipKey, fails);
      const faltam = Math.max(1, Math.ceil((fails[fails.length - 5] + CLAIM_COOLDOWN_MS - nowH) / 1000));
      if (typeof cb === 'function') cb({ ok: false, esfriando: true, faltam });
      return;
    }
    const ok = clean(d && d.code).toUpperCase() === HOST_CODE;
    if (!ok) fails.push(nowH);
    claimFailByIp.set(ipKey, fails);
    if (ok && hostId !== socket.id) {
      hostId = socket.id;
      sysChat(`👑 ${p.nick} agora é o anfitrião`);
      broadcastRoster();
    }
    if (typeof cb === 'function') cb({ ok });
  });

  /* latência e RELÓGIO: o cliente mede o RTT deste ack e acerta o relógio da
     partida pela hora do servidor (MP-6: quem entra no meio usava o
     `serverNow` de um init recebido segundos antes do boot) */
  socket.on('pingx', cb => { if (typeof cb === 'function') cb(Date.now()); });

  /* resumo de quadros do cliente (br-game.js, a cada 20 s e logo depois de
     um engasgo): só vai para o LOG — nada de estado de jogo depende dele.
     Saneado (números com teto, texto numa linha só) e um a cada 4 s. */
  socket.on('diag', d => {
    const p = players.get(socket.id);
    if (!p || !d || typeof d !== 'object') return;
    const now = Date.now();
    if (now - (p.ultimoDiag || 0) < 4000) return;
    p.ultimoDiag = now;
    const n = (v, max) => (Number.isFinite(+v) ? Math.round(Math.max(0, Math.min(max, +v))) : '?');
    // a máquina (GPU, núcleos, memória) não muda numa conexão: sai uma vez
    const maquina = p.diagMaquina ? ''
      : ` cores=${n(d.cores, 256)} mem=${n(d.mem, 1024)} gpu="${paraLog(d.gpu, 80)}"`;
    p.diagMaquina = true;
    console.log(`[DIAG] ${paraLog(p.nick, 14)} ${faseDoJogador(p)}${tempoDePartida()}` +
      ` fps=${n(d.fps, 1000)} pior=${n(d.pior, 600000)}ms >100ms=${n(d.q100, 1e5)} >500ms=${n(d.q500, 1e5)}` +
      ` heap=${n(d.heap, 1e5)}MB rtt=${n(d.rtt, 1e5)}ms ctxLost=${n(d.ctxLost, 99)} oculta=${n(d.oculta, 99)}` +
      ` levou=${n(d.hitOk, 1e4)} tampou=${n(d.hitTampado, 1e4)}` +
      ` prog=${n(d.prog, 1e4)} tex=${n(d.tex, 1e5)} geo=${n(d.geo, 1e6)}${maquina}` +
      (d.err ? ` err="${paraLog(d.err, 120)}"` : ''));
  });

  /* CAIXA-PRETA (br-game.js): a aba que morre — crash do Chrome, falta de
     memória, GPU — não se despede. O cliente grava um resumo no navegador
     durante o jogo e o apaga ao sair direito; se sobrou, a aba anterior
     MORREU, e a abertura seguinte conta aqui. Só log; uma por conexão. */
  socket.on('caixaPreta', d => {
    const p = players.get(socket.id);
    if (!p || p.caixaPreta || !d || typeof d !== 'object') return;
    p.caixaPreta = true;
    const n = (v, max) => (Number.isFinite(+v) ? Math.round(Math.max(0, Math.min(max, +v))) : '?');
    const fase = ['LOBBY', 'COUNTDOWN', 'SHIP', 'FALL', 'PLAY', 'SPECT', 'ENDED'].includes(d.fase) ? d.fase : '?';
    console.log(`[CRASH] ${paraLog(p.nick, 14)}: a aba anterior morreu sem fechar há ${n(d.idade, 1e9)}s` +
      ` — partida ${n(d.partida, 1e6)} t=${n(d.t, 1e5)}s fase=${fase} ${d.oculta ? 'oculta' : 'visível'}` +
      ` heap=${n(d.heap, 1e5)}MB pior=${n(d.pior, 600000)}ms >500ms=${n(d.q500, 1e5)}` +
      ` prog=${n(d.prog, 1e4)} tex=${n(d.tex, 1e5)} geo=${n(d.geo, 1e6)} ctxLost=${n(d.ctxLost, 99)}` +
      ` gpu="${paraLog(d.gpu, 80)}"`);
  });

  /* regras da sala: só o anfitrião altera (GOLEM, animais, ciclo dia/noite) */
  socket.on('setFlags', d => {
    if (socket.id !== hostId || !d) return;
    if (typeof d.golem === 'boolean') match.flags.golem = d.golem;
    if (typeof d.animais === 'boolean') match.flags.animais = d.animais;
    if (typeof d.zumbis === 'boolean') match.flags.zumbis = d.zumbis;
    if (typeof d.cidade === 'boolean') match.flags.cidade = d.cidade;
    if (typeof d.alien === 'boolean') match.flags.alien = d.alien;
    if (['auto', 'dia', 'noite'].includes(d.ciclo)) match.flags.ciclo = d.ciclo;
    if (['auto', 'classica', 'inversa', 'off'].includes(d.gas)) match.flags.gas = d.gas;
    if (TEMPO_MODES.includes(d.tempo)) match.flags.tempo = d.tempo;
    if (Number.isInteger(d.bots)) {
      const n = Math.max(0, Math.min(8, d.bots));
      if (n !== match.flags.bots) {
        match.flags.bots = n;
        /* `syncBots` DERRUBA o processo dos bots pra subir outro. No meio da
           partida isso desconecta todos de uma vez, e cada disconnect roda
           checkVictory: se os bots eram a oposição restante, a partida ENCERRA
           na hora com um vencedor arbitrário — e os bots novos reconectam
           durante o PLAYING, viram espectadores e ficam parados no roster.
           Todas as outras regras já são congeladas em `match.plan.flags` no
           início da partida (startMatch); esta passava por fora do congelamento.
           A troca continua valendo — só que a partir da PRÓXIMA partida. */
        if (match.phase === 'LOBBY') syncBots();
        else match.botsPending = true;
      }
    }
    io.emit('flags', match.flags);
  });

  /* posse de veículo: o PRIMEIRO pedido leva (arbitragem do servidor mata a
     corrida de dois jogadores entrando no mesmo carro na mesma janela) */
  socket.on('enterCar', (d, cb) => {
    if (typeof cb !== 'function') return;
    const p = players.get(socket.id);
    const idx = d && Number.isInteger(d.idx) ? d.idx : -1;
    if (!p || !p.alive || match.phase !== 'PLAYING' || idx < 0 || idx > 31) return cb({ ok: false });
    const owner = match.carOwners[idx];
    if (owner && owner !== socket.id && players.has(owner)) return cb({ ok: false, ocupado: true });   // tem dono; as outras recusas são do lugar
    if (posseArbitrada() && owner !== socket.id && (!pertoDoVeiculo(p, veiculoPorId(idx))
      || !embarcaDaqui(p, veiculoPorId(idx), Array.isArray(p.pos) ? [p.pos[0], p.pos[1], p.pos[2], Date.now(), true] : null))) return cb({ ok: false });
    match.carOwners[idx] = socket.id;
    { const veh = veiculoPorId(idx); if (veh) { veh.vel = veh.vx = veh.vz = 0; veh.semRede = veh.rastro = null; } }   // a velocidade é de quem dirige AGORA
    socket.broadcast.emit('carTaken', { idx, id: socket.id });
    cb({ ok: true });
  });
  socket.on('leaveCar', d => {
    const idx = d && Number.isInteger(d.idx) ? d.idx : -1;
    if (largarCarro(socket, idx)) io.emit('carFree', { idx });
  });
  /* sair do carro: também vem DENTRO do `state` do tique da saída (`largar`),
     antes do `solto` dele — com o `leaveCar` à parte, chegando depois, o
     `solto` desse tique era recusado e o carro ficava 100 ms parado na pose
     do último tique dirigindo (laudo 4433c4d, §4.6). O `leaveCar` segue
     (o `state` é volátil e pode cair); o segundo não acha dono e não faz nada */
  function largarCarro(socket, idx) {
    if (match.carOwners[idx] === socket.id) {
      delete match.carOwners[idx];
      const now = Date.now(), veh = veiculoPorId(idx);
      if (veh) veh.semRede = null;
      // `t`: a hora da pose que o servidor tem do carro (o último estado dirigindo);
      // carro que saiu PARADO não rola — e entrar e sair sem dirigir não abre janela
      if (veh && (veh.vel || 0) >= CARRO_SOLTO_RODANDO_MS)
        match.carSolto[idx] = { id: socket.id, ate: now + CARRO_SOLTO_JANELA_MS, t: veh.poseT || now };
      else delete match.carSolto[idx];
      return true;
    }
    return false;
  }
  /* carro SOLTO (laudo d381d29, NC-2): o carro segue rolando depois que o
     motorista sai, e só o cliente dele o simula — o servidor e os outros
     ficavam com a pose de onde ele saiu, a até 53 m de onde o carro parou
     ("Veículo ocupado!" para quem chegava nele). Quem saiu segue dono da
     física até ele parar: só dele, na janela, sem dono novo, com velocidade
     de carro por pacote. Não dá poder novo — ele podia dirigir até ali. */
  socket.on('carSolto', d => {
    const r = aplicarCarroSolto(socket, d);
    if (r) socket.broadcast.volatile.emit('carRola', r);
  });
  /* o cliente manda o carro solto DENTRO do `state`, e o servidor o repassa
     DENTRO do `playerUpdate` (um pacote só nos dois sentidos): dois voláteis
     seguidos para o mesmo destino, o socket.io descarta o segundo — o
     ex-motorista sumia para todos enquanto o carro rolava (laudo afb1ae8,
     §4.1). O evento `carSolto` à parte segue aceito, com a MESMA conta.
     Devolve a pose aceita ({ idx, pos, rotY }) ou null. */
  function aplicarCarroSolto(socket, d) {
    const idx = d && Number.isInteger(d.idx) ? d.idx : -1;
    const solto = match.carSolto[idx];
    const now = Date.now();
    if (!solto || solto.id !== socket.id || now > solto.ate || match.carOwners[idx]) return null;
    const veh = veiculoPorId(idx), pos = d.pos;
    if (!veh || veh.estado === 'destruido' || !Array.isArray(pos) || pos.length < 3) return null;
    const [x, y, z] = pos;
    if (![x, y, z].every(Number.isFinite)) return null;
    const dt = Math.min(Math.max((now - solto.t) / 1000, 0.05), 0.5);
    // + folga: pacotes chegam amontoados (jitter), e o intervalo medido encolhe
    if (Math.hypot(x - veh.x, y - veh.y, z - veh.z) > CARRO_SOLTO_MS * dt + 1.5) return null;
    /* o carro solto CAI como cai um carro: não afunda; fora do chão (mais de
       CARRO_SOLTO_NO_AR_M acima do que tem debaixo) a altura máxima é a
       parábola desde a decolagem (vy até CARRO_SOLTO_VY_MAX) — pula lombada
       de ~10 m e não paira —; e não atravessa parede nem laje */
    if (match.alturaDoChao) {
      if (y < match.alturaDoChao(x, z) - 2) return null;
      const altura = y - superficieSob(x, z, y);
      let ar = solto.ar;
      if (altura > CARRO_SOLTO_NO_AR_M) {
        /* decolagem: a subida cabe na rampa — não passa da velocidade
           horizontal do pacote (+25 % do jitter do relógio). É o TETO, não
           uma estimativa: medir a subida pelo deslocamento do 1º pacote no ar
           dava 7,9 m/s a um carro que saiu a 10, e a parábola caía antes dele */
        /* ANCORADA no último pacote aceito no chão: pacote recusado não a
           renova (nem a velocidade, medida no tempo real) */
        if (!ar) ar = { t0: solto.t, y0: veh.y,
          vy0: Math.min(CARRO_SOLTO_VY_MAX, 1.25 * Math.hypot(x - veh.x, z - veh.z) / Math.max(0.05, (now - solto.t) / 1000)) };
        if (y > tetoDoAr(ar, now) || altura > CARRO_SOLTO_ALTURA_MAX_M) return null;
      } else ar = null;
      /* parede e laje: o CASCO, não só o centro — pela reta do centro o carro
         entrava pela porta da Torre com metade dele dentro da parede */
      const E = soloAtual();
      if (E && cascoAtravessa(E, veh, x, y, z, Number.isFinite(+d.rotY) ? +d.rotY : veh.yaw || 0)) return null;
      solto.ar = ar;
    }
    veh.x = x; veh.y = y; veh.z = z;
    if (Number.isFinite(+d.rotY)) veh.yaw = +d.rotY;
    solto.t = now;
    return { idx, pos: [x, y, z], rotY: veh.yaw };
  }

  /* DE VOLTA DA QUEDA (js/veiculo-vida.js SEM_REDE): enquanto ele estava mudo o servidor desceu o
     helicóptero ou rolou o carro dele, e os outros viram. A tela dele seguiu: a pose que ele manda agora,
     longe da do servidor, é de um mundo que ninguém mais viu — aceita, o veículo saltava para todos
     (122 m). Não conta como salto (não é trapaça: é atraso), e o servidor diz onde o veículo ficou
     (`carRola` com `teu`, normal, a cada 0,4 s no máximo); perto dela, tudo segue como sempre. */
  function longeDoQueFicou(d, pos, now) {
    const car = Number.isInteger(d.car) ? d.car : -1;
    const veh = car >= 0 && match.carOwners[car] === socket.id ? veiculoPorId(car)
      : d.heli && match.heliOwner === socket.id ? veiculoPorId('heli') : null;
    const R = veh && veh.semRede;
    if (!R || R.id !== socket.id) return false;
    /* o que ficou no caminho (rede muda: o TCP guarda e entrega tudo na volta) é de ANTES: a tela seguia
       dirigindo, e uma dessas poses cai perto de onde o carro parou. Aceita, ela encerrava o rolamento e as
       seguintes levavam o carro de volta ao caminho velho (os outros viram 11,87 m). Pelo relógio dele: mandada
       há mais de MS, não vale */
    if (Number.isFinite(R.tCli) && Number.isFinite(d.t) && now - (R.t0 + (d.t - R.tCli)) > VV.SEM_REDE.MS) return true;
    if (Math.hypot(pos[0] - veh.x, pos[1] - veh.y, pos[2] - veh.z) <= VV.SEM_REDE.ENCAIXE_M) { veh.semRede = null; return false; }
    if (!(now < (R.avisou || 0) + 400)) {
      R.avisou = now;
      socket.emit('carRola', { idx: veh.id, pos: [veh.x, veh.y, veh.z], rotY: veh.yaw || 0, teu: 1 });
    }
    return true;
  }
  socket.on('state', d => {
    const p = players.get(socket.id);
    if (!p || !d || !Array.isArray(d.pos) || d.pos.length < 3) return;
    // morto (não-espectador) não pilota avatar durante a partida
    if (match.phase === 'PLAYING' && !p.alive && !p.spectator) return;
    const pos = d.pos.slice(0, 3).map(Number);
    // NaN/Infinity envenenava a interpolação dos outros clientes e cegava a zona
    if (!pos.every(Number.isFinite)) return;
    pos[0] = Math.max(-WORLD, Math.min(WORLD, pos[0]));
    pos[1] = Math.max(-100, Math.min(600, pos[1]));
    pos[2] = Math.max(-WORLD, Math.min(WORLD, pos[2]));
    const now = Date.now();
    /* BURACO DE PACOTE: o cliente manda `state` a 20 Hz. Mais de 1,5 s sem
       nenhum, vivo na partida, é aba travada (o laço do jogo parou) ou rede
       parada — e os outros o viram congelar e teleportar. Medido na
       CHEGADA, antes de qualquer recusa do anti-teleporte. */
    if (match.phase === 'PLAYING' && p.alive && !p.spectator && p.chegouState && p.chegouStateNum === match.num) {
      const buraco = now - p.chegouState;
      if (buraco > 1500) console.log(`[NET] ${paraLog(p.nick, 14)}: ${(buraco / 1000).toFixed(1)} s sem state (${faseDoJogador(p)}${tempoDePartida()})`);
    }
    p.chegouState = now;
    p.chegouStateNum = match.num;
    p.ultimoT = Number.isFinite(d.t) ? d.t : NaN;   // o relógio dele, para o repasse de quando ele cair (repassarQuemCaiu)
    /* TETO DE `state`: o cliente honesto manda 20/s, e cada pacote é repassado
       para a sala inteira — sem teto, quem inunda multiplica o tráfego de todos.
       Balde de fichas: a rajada de quem volta de 3 s de rede parada (60
       represados) passa inteira; o ritmo sustentado acima de 30/s não. */
    const fichas = Math.min(STATE_RAJADA, (p.stateFichas ?? STATE_RAJADA) + (now - (p.stateFichasT || now)) * STATE_POR_S / 1000);
    p.stateFichasT = now;
    if (fichas < 1) { p.stateFichas = fichas; return; }
    p.stateFichas = fichas - 1;
    // de volta da queda, longe de onde o servidor deixou o veículo dele: não vale, e ele fica sabendo onde é
    if (match.phase === 'PLAYING' && p.alive && longeDoQueFicou(d, pos, now)) return;

    /* ---- anti-cheat: teleporte/speedhack e abuso do flag "ship" ----
       rejeitado = posição não propaga e lastState não renova (vira AFK pra zona) */
    if (match.phase === 'PLAYING' && p.alive && !p.spectator && match.plan) {
      const t = (now - match.t0) / 1000;
      if (d.ship) {
        // diz estar na nave: tempo e posição LOCAL validados; a posição
        // mundial é RECONSTRUÍDA do relógio+rota do servidor (d.pos, d.shipLocal,
        // timestamps e slot do cliente NUNCA são confiáveis — ship-protocol.js)
        if (t > match.plan.ship.flyTime + 8) { p.strikes = (p.strikes || 0) + 1; return; }
        const pose = ShipProto.poseAt(match.plan.ship, t);
        let local;
        if (d.shipLocal !== undefined) {
          local = ShipProto.sanitizeLocal(d.shipLocal);
          if (!local) { p.strikes = (p.strikes || 0) + 1; return; }
        } else {
          // legado (bot/cliente antigo sem shipLocal): converte o mundo pra
          // local e valida com as MESMAS regras abaixo — nada menos seguro.
          // Remover quando bots/clients externos migrarem pro protocolo novo.
          local = ShipProto.worldToLocal(pose, pos);
          local[1] = ShipProto.DIMS.floorY;
        }
        if (!ShipProto.localInCabin(local)) { p.strikes = (p.strikes || 0) + 1; return; }
        if (p.shipLocalPrev) {
          // speedhack DENTRO da cabine: regra própria da nave (não mexe nos
          // limites globais); dt mínimo de 50 ms evita divisão explosiva
          const dts = Math.max((now - (p.shipLocalT || now)) / 1000, 0.05);
          const spd = Math.hypot(local[0] - p.shipLocalPrev[0], local[2] - p.shipLocalPrev[2]) / dts;
          if (spd > ShipProto.DIMS.maxLocalSpeed) { p.strikes = (p.strikes || 0) + 1; return; }
        }
        p.shipLocalPrev = local;
        p.shipLocalT = now;
        p.shipLocal = local;
        const w = ShipProto.localToWorld(pose, local);
        pos[0] = w[0]; pos[1] = w[1]; pos[2] = w[2];
      } else if (p.lastPos) {
        const dt = Math.max((now - p.lastPosT) / 1000, 0.05);
        const hSpd = Math.hypot(pos[0] - p.lastPos[0], pos[2] - p.lastPos[2]) / dt;
        const vSpd = Math.abs(pos[1] - p.lastPos[1]) / dt;
        // carro esportivo ~42 m/s, queda 46 m/s: acima de 90/120 é teleporte
        if (hSpd > 90 || vSpd > 120) {
          p.strikes = (p.strikes || 0) + 1;
          if (!p.recusaDesde) p.recusaDesde = now;
          if (p.strikes === 20) console.log(`[CHEAT] ${paraLog(p.nick, 14)} (${socket.id}) movimento impossível: ${hSpd.toFixed(0)} m/s`);
          if (p.strikes > 120) { console.log(`[CHEAT] ${paraLog(p.nick, 14)} expulso por speedhack`); socket.disconnect(true); return; }
          /* rejeita; depois de RECUSA_ANCORA_MS recusando seguido, re-ancora
             (lag extremo legítimo). Pelo RELÓGIO: contada em pacotes (eram 10),
             quem manda 100/s re-ancorava um teleporte em 0,1 s */
          if (now - p.recusaDesde < RECUSA_ANCORA_MS) return;
          p.recusaDesde = 0;
        } else {
          p.recusaDesde = 0;
          if (hSpd > 55) p.strikes = (p.strikes || 0) + 1; // suspeito, mas passa
          atravessou(p, d, pos, now);
        }
      }
      p.lastPos = pos;
      p.lastPosT = now;
      anotarRastro(p, pos, now, !d.heli && !d.ship && !d.fall && !d.chute && !(Number.isInteger(d.car) && d.car >= 0));
    } else {
      p.lastPos = pos;
      p.lastPosT = now;
    }

    p.pos = pos;
    p.ship = !!d.ship;
    if (!p.ship) p.shipLocal = null;
    p.fall = !!d.fall || !!d.chute;
    p.chute = !!d.chute;
    // tocou o chão: fecha a janela de invulnerabilidade de queda. Uma vez
    // pousado, não "desapousa" na partida.
    if (match.phase === 'PLAYING' && p.alive && !p.ship && !p.fall) p.landed = true;
    p.heldWeapon = weaponCode(d.heldWeapon) || p.heldWeapon;
    // agachar: sanitizado e limitado pela velocidade (crouchFromState)
    p.crouch = crouchFromState(p, d, now);
    p.lastState = now;
    // veículo ocupado anda com quem está dentro (pose já validada acima)
    if (match.phase === 'PLAYING' && p.alive && !p.spectator) poseDoOcupante(socket.id, p, d);
    // o `carFree` (normal) sai DEPOIS do `playerUpdate` volátil: antes dele, ocupava o transporte e o descartava
    const largou = Number.isInteger(d.largar) && match.phase === 'PLAYING' && largarCarro(socket, d.largar);
    const soltoAceito = d.solto && match.phase === 'PLAYING' ? aplicarCarroSolto(socket, d.solto) : null;
    // ocupante repassado é o ARBITRADO pelo servidor, não o declarado
    const carDecl = Number.isInteger(d.car) ? d.car : -1;
    const noCarro = carDecl >= 0 && (!posseArbitrada() || match.carOwners[carDecl] === socket.id) ? carDecl : -1;
    const noHeli = !!d.heli && (!posseArbitrada() || match.heliOwner === socket.id);
    const sujo = noCarro >= 0 ? barroDoPacote(d) : null;
    socket.volatile.broadcast.emit('playerUpdate', {
      ...(soltoAceito ? { solto: soltoAceito } : {}),
      id: socket.id, pos: p.pos, rotY: +d.rotY || 0,
      ship: !!d.ship, chute: !!d.chute, car: noCarro,
      heli: noHeli, fall: p.fall,
      // posição local VALIDADA na cabine: os outros clientes interpolam no
      // referencial da nave (sem atraso quando ela se desloca)
      shipLocal: p.ship && p.shipLocal ? p.shipLocal : undefined,
      nick: p.nick, colors: p.colors, bot: !!p.bot, heldWeapon: p.heldWeapon,
      crouch: p.crouch,
      buz: noCarro >= 0 && d.buz ? 1 : undefined,   // buzina: só de quem o servidor sabe que dirige
      ...(sujo ? { barro: sujo[0], barroCor: sujo[1] } : {}),   // e o barro do carro dele
      /* relógio do REMETENTE (performance.now dele): os outros desenham o
         boneco entre os pacotes pelo espaçamento de ENVIO, não de chegada
         (js/interp-rede.js). Só serve para desenho — nada aqui confia nele. */
      t: Number.isFinite(d.t) ? d.t : undefined,
    });
    if (largou) io.emit('carFree', { idx: d.largar });
  });

  socket.on('shotHit', d => {
    const p = players.get(socket.id);
    if (!p || !d || !players.has(d.targetId)) return;
    // morto/espectador não atira; fora de partida não existe dano
    if (match.phase !== 'PLAYING' || !p.alive) return;
    const victim = players.get(d.targetId);
    if (!victim.alive) return;
    const weapon = weaponCode(d.weapon);
    if (!weapon) return;
    const maxRange = weapon === 'FACA' ? 4 : weapon === 'ESCOPETA' ? 120 : 320;
    // A nave/queda é uma fase invulnerável e tiros além do alcance útil não existem.
    if (combatImmune(p) || combatImmune(victim)) return;
    if (Math.hypot(p.pos[0] - victim.pos[0], p.pos[1] - victim.pos[1], p.pos[2] - victim.pos[2]) > maxRange) return;
    let fromPos = [p.pos[0], p.pos[1] + 1.5, p.pos[2]];
    if (Array.isArray(d.fromPos)) {
      const f = d.fromPos.slice(0, 3).map(Number);
      if (f.length !== 3 || !f.every(Number.isFinite) ||
          Math.hypot(f[0] - p.pos[0], f[1] - p.pos[1], f[2] - p.pos[2]) > 5) return;
      fromPos = f;
    }
    // anti-flood: no máx 12 acertos reportados por segundo por atirador
    const now = Date.now();
    p.hitWindow = p.hitWindow.filter(t => now - t < 1000);
    if (p.hitWindow.length >= 12) return;
    p.hitWindow.push(now);
    // anti-cheat: orçamento de dano por atirador (520/s cobre o pior caso legítimo
    // — fuzil automático só de headshot — e corta hack de dano infinito)
    const dmgReq = Math.min(Math.max(+d.dmg || 0, 0), 95);
    if (dmgReq <= 0) return;
    p.dmgWindow = (p.dmgWindow || []).filter(e => now - e.t < 1000);
    if (p.dmgWindow.reduce((a, e) => a + e.d, 0) + dmgReq > 520) return;
    p.dmgWindow.push({ t: now, d: dmgReq });
    // registra o acerto validado na vítima: o crédito de kill (evento `died`)
    // só é dado a quem realmente acertou aqui
    (victim.hitBy || (victim.hitBy = {}))[socket.id] = now;
    socket.broadcast.emit('playerFired', {
      shooterId: socket.id, targetId: d.targetId, weapon,
      fromPos, toPos: victim.pos.slice(0, 3),
    });
    io.to(d.targetId).emit('youWereHit', {
      dmg: dmgReq,
      fromPos,
      shooterId: socket.id, shooterNick: p.nick,
      weapon,
    });
  });

  /* dano explosivo (granada/bazuca) tem protocolo próprio: a origem é o
     PONTO DE IMPACTO, não o atirador — senão granada com FACA equipada
     era rejeitada pelo alcance de 4 m e a vítima checava cobertura contra
     a posição errada. MÍSSEIS do evento da cidade são do SERVIDOR e não
     passam por aqui: tipo fora da lista é descartado. */
  socket.on('explosionHit', d => {
    const p = players.get(socket.id);
    if (!p || !d || !players.has(d.targetId)) return;
    if (match.phase !== 'PLAYING' || !p.alive) return;
    const victim = players.get(d.targetId);
    if (!victim.alive) return;
    const kind = d.kind === 'GRANADA' || d.kind === 'BAZUCA' ? d.kind : null;
    if (!kind) return;
    if (combatImmune(p) || combatImmune(victim)) return;
    const impact = Array.isArray(d.impactPos) ? d.impactPos.slice(0, 3).map(Number) : [];
    if (impact.length !== 3 || !impact.every(Number.isFinite)) return;
    // granada não voa o mapa inteiro; foguete tem o alcance de tiro normal
    const maxReach = kind === 'BAZUCA' ? 340 : 80;
    if (Math.hypot(impact[0] - p.pos[0], impact[1] - p.pos[1], impact[2] - p.pos[2]) > maxReach) return;
    // além do raio real do splash (7,5 m + folga de lag) não existe dano
    if (Math.hypot(impact[0] - victim.pos[0], impact[1] - victim.pos[1], impact[2] - victim.pos[2]) > 12) return;
    const now = Date.now();
    if (kind === 'BAZUCA' && !detonacaoAceita(p, impact, d.targetId, now)) return;
    p.hitWindow = p.hitWindow.filter(t => now - t < 1000);
    if (p.hitWindow.length >= 12) return;
    p.hitWindow.push(now);
    // teto = dano máximo real no epicentro, por tipo (js/explosivo.js); orçamento é o mesmo dos tiros
    const dmgReq = Math.min(Math.max(+d.dmg || 0, 0), TETO_EXPLOSIVO[kind]);
    if (dmgReq <= 0) return;
    p.dmgWindow = (p.dmgWindow || []).filter(e => now - e.t < 1000);
    if (p.dmgWindow.reduce((a, e) => a + e.d, 0) + dmgReq > 520) return;
    p.dmgWindow.push({ t: now, d: dmgReq });
    (victim.hitBy || (victim.hitBy = {}))[socket.id] = now; // vale pro crédito de kill
    io.to(d.targetId).emit('youWereHit', {
      dmg: dmgReq, fromPos: impact,
      shooterId: socket.id, shooterNick: p.nick,
      weapon: kind,
    });
  });

  /* acerto de BALA em veículo: o mesmo modelo do shotHit — o cliente (ou
     o bot) diz em que veículo acertou, o servidor confere alcance, origem,
     cadência e orçamento (os MESMOS do tiro em jogador) e é quem desconta
     a vida (js/veiculo-vida.js). */
  /* `bomba` no lugar de `v`: a bomba do posto (js/veiculo-vida.js BOMBA), pelo MESMO portão */
  socket.on('vehicleHit', d => {
    const p = players.get(socket.id);
    if (!p || !d || !VV || match.phase !== 'PLAYING' || !p.alive) return;
    const bomba = d.bomba !== undefined ? bombaPorIndice(d.bomba) : null, veh = bomba || d.bomba !== undefined ? null : veiculoPorId(d.v);
    if (bomba ? bomba.estourou : !veh || veh.estado !== 'inteiro') return;
    const weapon = weaponCode(d.weapon);
    if (!weapon || !VV.DANO_BALA_MAX[weapon]) return;
    if (combatImmune(p) || (veh && ocupanteDe(veh) === socket.id)) return;
    const maxRange = weapon === 'ESCOPETA' ? 120 : 320;
    if (dist3(p.pos, bomba ? centroDaBomba(bomba) : veh) > maxRange + (bomba ? RAIO_DA_BOMBA() : VV.TIPOS[veh.tipo].raio)) return;
    if (Array.isArray(d.fromPos)) {
      const f = d.fromPos.slice(0, 3).map(Number);
      if (f.length !== 3 || !f.every(Number.isFinite) ||
          Math.hypot(f[0] - p.pos[0], f[1] - p.pos[1], f[2] - p.pos[2]) > 5) return;
    }
    const now = Date.now();
    const dano = VV.danoDeBalaNoVeiculo(weapon, +d.dmg);
    if (!consumirJanelas(p, dano, now) || !consumirTetoDeVeiculo(p, dano, now)) return;
    if (bomba) danificarBomba(bomba, dano, socket.id);
    else danificarVeiculo(veh, dano, socket.id);
  });

  /* abastecer ao volante (VV.TANQUE): só o motorista, ao lado da bomba, parado há
     tempo bastante e sem apanhar. É o servidor que devolve a vida, e ele RESPONDE a quem pediu
     (js/posto.js, js/oficina.js): recusado calado, o cliente dizia "Tanque cheio" e a vida não
     voltava. `espera`: ainda não conta como parado (a pose dele não chegou há pouco: a rede
     voltando de uma queda manda o pedido antes dela); `longe`: não está ao lado de bomba */
  socket.on('abastecer', (d, cb) => {
    const responder = typeof cb === 'function' ? cb : () => {};
    const p = players.get(socket.id);
    if (!p || !d || !VV || match.phase !== 'PLAYING' || !p.alive || !match.veiculos) return responder({ ok: false });
    const veh = Number.isInteger(d.v) ? veiculoPorId(d.v) : null, mundo = mundoDaSemente(match.seed), now = Date.now();
    if (!veh || !mundo || veh.estado !== 'inteiro' || match.carOwners[d.v] !== socket.id) return responder({ ok: false });
    if (!veh.parado || now - veh.parado.t < VV.TANQUE.CONFERE_S * 1000 || now - (veh.poseT || 0) > 1000) return responder({ ok: false, motivo: 'espera' });
    // as bombas como estão NESTA partida (a estourada não serve); a garagem da oficina, como na semente
    const aqui = mundo.bombas.map((s, i) => (s.pinta ? s : match.bombas[i] || s)), onde = VV.bombaAoLado(aqui, veh, veh.tipo);
    if (!onde) return responder({ ok: false, motivo: VV.bombaAoLado(aqui, veh, veh.tipo, true) ? 'estourada' : 'longe' });
    if (onde.pinta) veh.tinta++;
    veh.parado.t = now;
    veh.vida = veh.vidaMax;
    io.emit('vehicleHp', { v: veh.id, vida: veh.vida, tinta: veh.tinta });
    responder({ ok: true });
  });

  /* explosivo em veículo: o mesmo modelo do explosionHit (origem = ponto de
     impacto), com o multiplicador de explosivo aplicado AQUI */
  socket.on('vehicleBlast', d => {
    const p = players.get(socket.id);
    if (!p || !d || !VV || match.phase !== 'PLAYING' || !p.alive) return;
    const bomba = d.bomba !== undefined ? bombaPorIndice(d.bomba) : null, veh = bomba || d.bomba !== undefined ? null : veiculoPorId(d.v);
    if (bomba ? bomba.estourou : !veh || veh.estado !== 'inteiro') return;
    const kind = d.kind === 'GRANADA' || d.kind === 'BAZUCA' ? d.kind : null;
    if (!kind || combatImmune(p) || (veh && ocupanteDe(veh) === socket.id)) return;
    const impact = Array.isArray(d.impactPos) ? d.impactPos.slice(0, 3).map(Number) : [];
    if (impact.length !== 3 || !impact.every(Number.isFinite)) return;
    if (Math.hypot(impact[0] - p.pos[0], impact[1] - p.pos[1], impact[2] - p.pos[2]) > (kind === 'BAZUCA' ? 340 : 80)) return;
    /* o estilhaço (7,5 m + folga de lag) até a lataria: centro + raio do tipo. A bomba não anda: a distância é a
       de verdade, e o teto do pedido é a reta dela (VV.tetoNaBomba: zero a partir de RAIO_M) */
    const c = bomba && centroDaBomba(bomba), teto = bomba ? VV.tetoNaBomba(Math.hypot(impact[0] - c.x, impact[1] - c.y, impact[2] - c.z)) : VV.EXPLOSIVO_MAX;
    if (bomba ? teto <= 0 : dist3(impact, veh) > 12 + VV.TIPOS[veh.tipo].raio) return;
    const now = Date.now();
    if (kind === 'BAZUCA' && !detonacaoAceita(p, impact, bomba ? 'b' + bomba.i : 'v' + veh.id, now)) return;
    const dmgReq = Math.min(Math.max(+d.dmg || 0, 0), VV.EXPLOSIVO_MAX, teto);
    const dano = bomba ? dmgReq * (kind === 'BAZUCA' ? VV.BOMBA.FOGUETE : 1) : VV.danoExplosivoNoVeiculo(kind, dmgReq);
    if (!consumirJanelas(p, dmgReq, now) || !consumirTetoDeVeiculo(p, dano, now)) return;
    if (bomba) danificarBomba(bomba, dano, socket.id);
    else danificarVeiculo(veh, dano, socket.id);
  });

  socket.on('shotFired', d => {
    const p = players.get(socket.id);
    if (!p || !d || match.phase !== 'PLAYING' || !p.alive || p.ship || p.fall) return;
    const weapon = weaponCode(d.weapon);
    if (!weapon || !Array.isArray(d.fromPos) || !Array.isArray(d.toPos)) return;
    const fromPos = d.fromPos.slice(0, 3).map(Number);
    const toPos = d.toPos.slice(0, 3).map(Number);
    if (fromPos.length !== 3 || toPos.length !== 3 ||
        !fromPos.every(Number.isFinite) || !toPos.every(Number.isFinite)) return;
    const maxRange = weapon === 'FACA' ? 4 : weapon === 'ESCOPETA' ? 120 : 320;
    if (Math.hypot(fromPos[0] - p.pos[0], fromPos[1] - p.pos[1], fromPos[2] - p.pos[2]) > 5) return;
    if (Math.hypot(toPos[0] - fromPos[0], toPos[1] - fromPos[1], toPos[2] - fromPos[2]) > maxRange) return;
    socket.broadcast.emit('playerFired', { shooterId: socket.id, targetId: null, weapon, fromPos, toPos });
  });

  socket.on('died', (d, cb) => {
    const victim = players.get(socket.id);
    if (!victim || !victim.alive) { if (typeof cb === 'function') cb({}); return; }
    victim.alive = false;
    // loot que o cliente anunciou antes de morrer (ver deathDrop)
    if (victim.pendingDrop && Date.now() - victim.pendingDrop.t < DROP_PENDING_MS) publishDrop(victim, victim.pendingDrop.items);
    victim.pendingDrop = null;
    victim.placement = match.aliveCount; // morreu agora = posição atual
    match.lastDead = socket.id; // se todos caírem juntos, o último a morrer vence
    const allowedCauses = new Set([
      'player', 'gas', 'animal', 'skeleton', 'zombie', 'ghost', 'golem',
      'alien', 'boss', 'enemy', 'explosion', 'lava', 'environment', 'city',
    ]);
    const cause = d && d.cause && allowedCauses.has(d.cause.type) ? d.cause.type : null;
    const environmentalCause = cause && cause !== 'player';
    let killer = !environmentalCause && d && d.killerId ? players.get(d.killerId) : null;
    if (killer && killer.spectator) killer = null; // espectador não mata ninguém
    if (killer && d.killerId === socket.id) killer = null; // suicídio não vira eliminação própria no feed
    // crédito de kill só pra quem realmente acertou a vítima nos últimos 10s
    // (o `killerId` que a vítima declara não basta — precisa de acerto validado)
    if (killer && !(victim.hitBy && Date.now() - (victim.hitBy[d.killerId] || 0) < KILL_CREDIT_WINDOW_MS)) killer = null;
    if (killer) killer.kills++;
    const byZone = cause ? cause === 'gas' : !!(d && d.byZone);
    io.emit('playerKilled', {
      victimId: socket.id, victimNick: victim.nick,
      killerId: killer ? d.killerId : null, killerNick: killer ? killer.nick : null,
      killerKills: killer ? killer.kills : 0,
      weapon: cleanSoft(d && d.weapon).slice(0, 24) || (byZone ? 'ZONA' : '???'),
      byZone,
      cause: cause || (byZone ? 'gas' : (killer ? 'player' : 'environment')),
      placement: victim.placement,
    });
    freeCarsOf(socket.id); // motorista morto libera o carro
    if (match.heliOwner === socket.id) match.heliOwner = null; // e o piloto, o helicóptero
    broadcastRoster();
    checkVictory();
    if (typeof cb === 'function') cb({ placement: victim.placement });
  });

  /* baús: primeiro a abrir leva; o servidor rola o loot */
  socket.on('openChest', (d, cb) => {
    if (typeof cb !== 'function') return;
    const p = players.get(socket.id);
    // espectador/morto abrindo baú = grief (queima o loot dos vivos)
    if (!p || !p.alive) return cb({ ok: false });
    if (match.phase !== 'PLAYING' || !d || !d.key) return cb({ ok: false });
    const key = String(d.key).slice(0, 32), dono = match.openedChests.get(key);
    const itens = () => BAU_FIXO[key] || rollChest(mulberry32((match.seed ^ [...key].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)) >>> 0));
    // quem já o abriu e pede de novo não recebeu a resposta (o cliente desiste em 3 s): são os mesmos itens, não outro baú
    if (dono === socket.id) return cb({ ok: true, items: itens() });
    // anti-cheat: ninguém abre 2 baús em menos de 300ms (varredura automatizada)
    const nowC = Date.now();
    if (nowC - (p.lastChest || 0) < 300) return cb({ ok: false });
    p.lastChest = nowC;
    // baú lendário só existe depois do GOLEM cair — e só se o GOLEM existe na sala
    if (!bauAoAlcance(p, key)) return cb({ ok: false });
    if (dono) return cb({ ok: false, opened: true });
    match.openedChests.set(key, socket.id);
    socket.broadcast.emit('chestOpened', { key });
    cb({ ok: true, items: itens() });
  });

  /* drop de morte: espalha itens no chão, primeiro a pegar leva */
  /* LOOT DE MORTE: nasce da MORTE, no ponto em que o SERVIDOR viu o jogador,
     com valores plausíveis. O cliente e os bots emitem o drop ANTES do `died`
     (é a ordem deles): com o jogador vivo o drop fica pendente e sai no
     `died` do mesmo socket. Morte decidida pelo servidor (zona, cidade,
     inatividade) já zerou `alive` — aí o drop sai na hora. */
  socket.on('deathDrop', d => {
    const p = players.get(socket.id);
    if (!p || match.phase !== 'PLAYING') return;
    if (p.spectator) return;           // loot só de quem participa da partida
    if (!p.canDrop) return;            // um drop por vida — sem spam de loot
    if (!d || !Array.isArray(d.items)) return;
    const items = sanitizeDropItems(d.items);
    if (!items.length) return;
    if (p.alive) { p.pendingDrop = { items, t: Date.now() }; return; }
    publishDrop(p, items);
  });
  socket.on('takeDrop', (d, cb) => {
    if (typeof cb !== 'function') return;
    const p = players.get(socket.id);
    const drop = d && match.drops.get(d.id);
    if (!p || !p.alive || !drop) return cb({ ok: false });
    if (drop.taken === socket.id) return cb({ ok: true, items: drop.items });   // a resposta se perdeu, como no openChest
    if (drop.taken) return cb({ ok: false });
    // só pega se está perto de verdade (anti "aspirador" de loot à distância), e de onde o vê
    const dx = p.pos[0] - drop.pos[0], dz = p.pos[2] - drop.pos[2];
    if (dx * dx + dz * dz > 12 * 12 || !seVe(p, drop.pos[0], drop.pos[1], drop.pos[2])) return cb({ ok: false });
    drop.taken = socket.id;
    io.emit('dropTaken', { id: d.id });
    cb({ ok: true, items: drop.items });
  });

  /* boss sincronizado: HP mora aqui */
  socket.on('bossHit', d => {
    const p = players.get(socket.id);
    if (!p || !p.alive) return;
    if (match.phase !== 'PLAYING' || match.bossDead) return;
    // anti-cheat: orçamento de dano no boss (1200/s por jogador)
    const nowB = Date.now();
    p.bossWindow = (p.bossWindow || []).filter(e => nowB - e.t < 1000);
    /* o foguete que estoura no golem: até 600 (7 foguetes nos 4 200), só com o
       ponto da explosão e uma ficha do balde; o resto, o teto de 150 */
    const impact = d && d.kind === 'BAZUCA' && Array.isArray(d.impactPos) ? d.impactPos.slice(0, 3).map(Number) : null;
    const foguete = !!impact && impact.length === 3 && impact.every(Number.isFinite) &&
      Math.hypot(impact[0] - p.pos[0], impact[1] - p.pos[1], impact[2] - p.pos[2]) <= 340;
    const dmg = Math.min(Math.max(+((d || {}).dmg) || 0, 0), foguete ? 600 : 150);
    if (dmg <= 0) return;
    if (foguete && !detonacaoAceita(p, impact, '__boss', nowB)) return;
    if (p.bossWindow.reduce((a, e) => a + e.d, 0) + dmg > 1200) return;
    p.bossWindow.push({ t: nowB, d: dmg });
    match.bossHp = Math.max(0, match.bossHp - dmg);
    if (match.bossHp <= 0) {
      match.bossDead = true;
      match.bauDoGolem = bauDoGolem(p);
      io.emit('bossDead', { by: p.nick, tMatch: (Date.now() - match.t0) / 1000, bau: match.bauDoGolem });
      sysChat(`💀 O GOLEM caiu para ${p.nick} — loot lendário no local!`);
    } else {
      io.volatile.emit('bossHp', { hp: match.bossHp, max: match.bossMaxHp });
    }
  });

  socket.on('chat', d => {
    const p = players.get(socket.id); if (!p) return;
    const now = Date.now();
    if (now - p.lastChat < 1200) return; // anti-spam
    const msg = cleanSoft(d && d.msg).slice(0, 120);
    if (!msg) return;
    p.lastChat = now;
    io.emit('chat', { nick: p.nick, msg });
  });

  socket.on('disconnect', reason => {
    // devolve a vaga do IP ao pool (só se esta conexão foi contada)
    const ipc = socket.data.ipCounted;
    if (ipc && connByIp.has(ipc)) {
      const n = connByIp.get(ipc) - 1;
      if (n <= 0) connByIp.delete(ipc); else connByIp.set(ipc, n);
    }
    // o histórico de tentativas de anfitrião NÃO sai junto: só o que expirou
    pruneClaimFails();
    const p = players.get(socket.id);
    /* caiu SEM pedir, vivo, em partida: o personagem fica no mundo (como no
       Apex/PUBG/Warzone) e a vaga é guardada pela janela de reconexão. Sair
       por escolha (`io client disconnect`) e expulsão saem na hora. */
    if (p && QUEDA_INVOLUNTARIA.has(reason) && match.phase === 'PLAYING' && p.alive) {
      clearTimeout(p.retorno);
      p.retorno = setTimeout(() => {
        p.retorno = null;
        if (players.get(socket.id) === p) sairDaSala(socket.id, p, `não voltou em ${RECONEXAO_S}s (${reason})`);
      }, RECONEXAO_S * 1000);
      console.log(`[~] ${socket.id} ${paraLog(p.nick, 14)} caiu (${reason}) — guardado por ${RECONEXAO_S}s${tempoDePartida()}`);
      return;
    }
    sairDaSala(socket.id, p, reason);
  });
});

/* ---------------- bots gerenciados (flag do anfitrião) ----------------
   sobe/derruba um processo filho rodando scripts/bots.js apontando pra
   este servidor — os bots entram na sala como jogadores de verdade */
const PORT = process.env.PORT || 3000;
/* a porta de VERDADE, depois do listen: com PORT=0 o sistema escolhe uma
   livre (os testes usam isso — porta fixa na faixa efêmera do Linux,
   32768–60999, colidia com conexões de saída e derrubava o boot) */
let portaReal = PORT;
let botsProc = null;
function syncBots() {
  if (botsProc) { try { botsProc.kill(); } catch (e) { /* já morto */ } botsProc = null; }
  const n = match.flags.bots | 0;
  if (n > 0 && require.main === module) {
    /* stderr HERDADO, de propósito: com `stdio: 'ignore'` um crash dos bots
       (ou o aviso de terreno indisponível, que já fez os bots rodarem em
       produção sem relevo) sumia sem rastro. O stdout continua descartado —
       é o diário por bot ("pulando aos 30s"), ruído no log do container.
       BOTS_SCRIPT só existe para o teste trocar o processo por um dublê. */
    const script = process.env.BOTS_SCRIPT || path.join(__dirname, 'scripts', 'bots.js');
    const proc = require('child_process').spawn(process.execPath,
      [script, String(n), `http://localhost:${portaReal}`],
      { stdio: ['ignore', 'ignore', 'inherit'] });
    proc.on('exit', (code, signal) => {
      // morte pedida por nós (syncBots/exit) chega com sinal e não é falha
      if (code !== 0 && code !== null) console.error(`[BOTS] processo dos bots saiu com código ${code}`);
      else if (signal && proc === botsProc) console.error(`[BOTS] processo dos bots morto por ${signal}`);
      if (proc === botsProc) botsProc = null;
    });
    botsProc = proc;
    console.log(`[BOTS] ${n} bots entrando na sala`);
  }
}
process.on('exit', () => { if (botsProc) try { botsProc.kill(); } catch (e) { /* ok */ } });

/* internos expostos pra suite de QA; o listen só roda quando executado
   direto (node server.js) — require() nos testes não abre porta */
module.exports = { saveRankNow, buildPlan, zoneAt, shipPosAt, rollChest, mulberry32, LIM, rankEntry, pruneRank, topRank,
  crouchFromState, CROUCH };

if (require.main === module) {
  /* regras de veículo + a frota da semente inicial ANTES de abrir a porta:
     "no ar" passa a significar que a 1ª partida já nasce com a frota (a
     carga falhando é barulhenta e não segura o boot — ver carregarRegrasDeVeiculo) */
  carregarRegrasDeVeiculo().then(() => mundoDaSemente(match.seed)).finally(() => server.listen(PORT, () => {
    portaReal = server.address().port;
    console.log(`Servidor BR no ar em http://localhost:${portaReal} · seed inicial ${match.seed}`);
    if (process.env.NODE_ENV === 'production') Modelos.preaquecer();
    console.log('====================================================');
    console.log(`  CÓDIGO DO ANFITRIÃO: ${HOST_CODE}`);
    console.log('  cole no lobby (campo "código do anfitrião") ou');
    console.log(`  abra o jogo com ?host=${HOST_CODE} na URL`);
    console.log('====================================================');
  }));
}
