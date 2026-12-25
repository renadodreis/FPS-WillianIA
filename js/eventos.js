/* ================================================================
   EVENTOS DO SOLO: suprimento, comboio e posto tomado.

   "Esse mapa está sem graça, falta mais eventos, quero ele mais real" (o dono,
   que também disse dos inimigos: "eles vêm em enxames, já está chato"). Então
   evento aqui é coisa que ACONTECE LONGE e chama: ninguém vem até o jogador, e
   quem ignora só vê o evento acabar.

   · O DIRETOR escolhe quando e qual. Um por vez; intervalo sorteado dentro de
     uma faixa ("not purely random, nor deterministically uniform", Booth,
     2009); nunca durante queda, voo, morte, briga ou a cinemática da cidade.
     Fontes em docs/vr/referencia-eventos.md.
   · NINGUÉM NASCE A MAIS. Os defensores são soldados que já existem, tomados de
     longe e de fora da vista (ou mortos que esperavam voltar): o total de vivos
     não cresce, e valem as regras de sempre — dois atacando, ritmo, recompensa
     por morte (js/mente.js, js/recompensa.js). No fim voltam para a casa deles.
   · NINGUÉM APARECE NA FRENTE DO JOGADOR: gente e caminhão entram e saem de
     cena longe ou atrás de alguma coisa.

   Este arquivo não desenha: escreve em `cena`, que js/eventosdesenho.js lê.
   Sorteio próprio; não toca no Math.random semeado.
   ================================================================ */
import * as THREE from 'three';
import { sorteador, diretorDe } from './mente.js';
import { corpoEmSolido, linhaLivre } from './aihelpers.js';

export const RITMO_EVENTO = Object.freeze({
  PRIMEIRO_S: [28, 42],    // do começo da partida ao primeiro
  /* quem está nos primeiros passos aprende sem evento: o relógio do primeiro começa
     quando eles acabam. Mas não para sempre: no headset, quem ignora tudo leva 112 s
     para ver os passos passarem, e o de recarregar nem aparece a quem não atira */
  APRENDE_ATE_S: 120,
  RESPIRO_S: [60, 95],     // do fim de um ao começo do outro
  VOLTA_S: 18,             // depois de morte, voo, cinemática
  TENTA_S: 5,              // não havia lugar: olha de novo
  CALMA_S: 20,             // do fim do assalto ao morro (ou de tomado) ao próximo
});
export const TIPOS_DE_EVENTO = Object.freeze(['suprimento', 'comboio', 'invasao']);
export const SUPRIMENTO = Object.freeze({ PERTO: 105, LONGE: 175, ALTO: 78, AVIAO: 52, DESCE: 6.2, GUARDAS: 3, ESPERA_S: 100, ABRE: 2.7 });
export const COMBOIO = Object.freeze({ CARROS: 3, VAO: 15, VEL: 9.5, PISTA_ATE: 400, PARADA_S: 75, SOLDADOS: 5, OUVE_TIRO: 60, PERCEBE: 22, CARGA: 3.4, FAIXA: 1.9 });
export const INVASAO = Object.freeze({ PERTO: 120, LONGE: 560, GENTE: 6, ESPERA_S: 150, SEGURO_S: 240, SEGURO_M: 42, TIPOS: ['posto', 'oficina', 'celeiro', 'lanchonete'] });
const NASCE_VISTO_M = 160;   // a mais disto uma pessoa some na paisagem
const NOME_DO_LUGAR = { posto: 'POSTO', oficina: 'OFICINA', celeiro: 'CELEIRO', lanchonete: 'LANCHONETE' };
/* até onde o aviso ainda ajuda, e quanto dura com inimigo à vista */
export const AVISO = Object.freeze({ PERTO: 15, BRIGA: 60, BRIGA_S: 2, LEITURA_S: 1.2 });
const TAU = Math.PI * 2, V3 = THREE.Vector3;
const longe = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const FRENTE = { N: [0, -1], S: [0, 1], L: [1, 0], O: [-1, 0] };

/* ---------------- quando e qual ---------------- */
export function criarDiretorDeEventos(sorte) {
  const primeiro = sorte(...RITMO_EVENTO.PRIMEIRO_S);
  const D = {
    ativo: null, ultimo: null, relogio: 0, proximo: primeiro, feitos: 0, primeiro, esperou: false,
    /* `tentar(tipo)` monta o evento e diz se deu; `aprendendo()`: ainda há passo do tutorial por mostrar */
    passo(dt, livre, tentar, aprendendo = null) {
      D.relogio += dt;
      if (D.ativo) return null;
      const aprende = !D.feitos && !!aprendendo && aprendendo();
      if (aprende && D.relogio < RITMO_EVENTO.APRENDE_ATE_S) D.esperou = true;
      else if (D.esperou) { D.esperou = false; if (!aprende) D.proximo = Math.max(D.proximo, D.relogio + D.primeiro); }
      if (!livre) { D.proximo = Math.max(D.proximo, D.relogio + RITMO_EVENTO.VOLTA_S); return null; }
      if (D.esperou || D.relogio < D.proximo) return null;
      /* o primeiro é o avião, que se vê de qualquer lugar; depois, sorteio sem repetir enquanto der */
      const fila = TIPOS_DE_EVENTO.map(tipo => ({ tipo, k: !D.feitos ? (tipo === 'suprimento' ? 0 : 1) : tipo === D.ultimo ? 2 : sorte() })).sort((a, b) => a.k - b.k);
      for (const { tipo } of fila) if (tentar(tipo)) { D.ativo = D.ultimo = tipo; D.feitos++; return tipo; }
      D.proximo = D.relogio + RITMO_EVENTO.TENTA_S;
      return null;
    },
    acabou() { D.ativo = null; D.proximo = D.relogio + sorte(...RITMO_EVENTO.RESPIRO_S); },
  };
  return D;
}

/* "à esquerda", para quem está olhando para `frente`. Aviso no headset são duas
   linhas de uns 25 caracteres: título e onde */
export function ladoDe(frente, dx, dz) {
  return setorDe(Math.atan2(frente.x * dz - frente.z * dx, frente.x * dx + frente.z * dz));
}
/* `folga` estreita a frente e o atrás (ou alarga, negativa): é a histerese do aviso */
const setorDe = (a, folga = 0) => Math.abs(a) < 0.6 - folga ? 'à frente' : Math.abs(a) > 2.5 + folga ? 'atrás' : a > 0 ? 'à direita' : 'à esquerda';

/* COMO A CAIXA ASSENTA EM (x, z): inclinada com o terreno e enterrada 3 cm no
   ponto mais alto da pegada. Nivelada, na encosta, o lado de baixo aparecia no
   ar. `folga` é o que ainda sobra debaixo dela no ponto mais baixo; o calço
   desce CALCO abaixo da base e a cobre. A roda de pontos vale para todo giro. */
export const CALCO = 0.12, TOMBO_MAX = Math.tan(15 * Math.PI / 180);
export function apoioDaCaixa(heightAt, x, z, out = {}) {
  const R = 1.06, N = 8;                       // até a quina
  let h = heightAt(x, z), gx = 0, gz = 0;
  for (let i = 0; i < N; i++) { const s = Math.sin(i / N * TAU), c = Math.cos(i / N * TAU), y = heightAt(x + s * R, z + c * R); h += y; gx += y * s; gz += y * c; }
  h /= N + 1; gx *= 2 / (N * R); gz *= 2 / (N * R);
  const g = Math.hypot(gx, gz), k = g > TOMBO_MAX ? TOMBO_MAX / g : 1; gx *= k; gz *= k;
  let hi = -Infinity, lo = Infinity;
  for (let i = 0; i <= N * 2; i++) {           // quinas, e a meia distância
    const r = i === N * 2 ? 0 : i < N ? R : R * 0.55, a = i / N * TAU, dx = Math.sin(a) * r, dz = Math.cos(a) * r, e = heightAt(x + dx, z + dz) - h - gx * dx - gz * dz;
    if (e > hi) hi = e; if (e < lo) lo = e;
  }
  const n = 1 / Math.hypot(gx, 1, gz);
  out.y = h + hi - 0.03; out.nx = -gx * n; out.nz = -gz * n; out.folga = hi - 0.03 - lo; out.tombo = g;
  return out;
}

export function criarEventos(deps) {
  const { player, state, Enemies, heightAt, slopeAt, WATER_LEVEL, Structures, obstaclesNear, retaNoRelevo = null, Estrada = null, lugares = [], atracoes = [],
    Pickups, SFX = {}, lastShotInfo = { t: -99, pos: { x: 0, z: 0 } }, carros = [], semente = 1, avisar = () => {}, calar = () => {}, addScore = () => {},
    frente = () => ({ x: 0, z: -1 }), ocupado = () => false, aprendendo = null, altoDoOlho = 1.6,
    emLuta = () => false,                               // no assalto ao Morro do Vagalume
    frota = { por: () => null, tirar() {} } } = deps;   // frota: vida e corpo dos caminhões (js/veiculos.js + cannon)
  const sorte = sorteador(semente ^ 0xE7E9705), combate = diretorDe(player);
  const diretor = criarDiretorDeEventos(sorte);
  /* tronco não conta: atrás de uma árvore sobra ombro dos dois lados */
  const mundo = { Structures, heightAt, retaNoRelevo };

  const pose = () => ({ on: false, x: 0, y: 0, z: 0, yaw: 0 });
  const cena = {
    aviao: pose(), paraquedas: { ...pose(), abre: 0 }, fumaca: { ...pose(), forca: 0 },
    /* 0 suprimento, 1 posto, 2 carga do comboio. `q` é a pose inteira, a mesma para o desenho e para a bala */
    caixas: [1, 1, 0.78].map(escala => ({ ...pose(), aberta: 0, escala, q: new THREE.Quaternion() })),
    bandeira: { ...pose(), livre: 0 },
    carros: Array.from({ length: COMBOIO.CARROS }, () => ({ on: false, position: new V3(), quaternion: new THREE.Quaternion(), giro: 0, aberta: 0, yaw: 0, item: null })),
  };

  const _cima = new V3(0, 1, 0), _n = new V3(), _qy = new THREE.Quaternion(), _apoio = {};
  /* giro em torno do prumo da própria caixa, já tombada para (nx, nz) */
  const girar = (C, nx = 0, nz = 0) => C.q.setFromUnitVectors(_cima, _n.set(nx, Math.sqrt(1 - nx * nx - nz * nz), nz)).multiply(_qy.setFromAxisAngle(_cima, C.yaw));
  const assenta = (x, z) => { apoioDaCaixa(heightAt, x, z, _apoio); return _apoio.tombo <= TOMBO_MAX && _apoio.folga <= CALCO - 0.02; };
  function assentarCaixa(C) { apoioDaCaixa(heightAt, C.x, C.z, _apoio); C.y = _apoio.y; girar(C, C.nx = _apoio.nx, C.nz = _apoio.nz); }

  /* ---------------- o que o jogador vê ---------------- */
  const _olho = new V3(), _p = new V3();
  const olho = () => _olho.set(player.pos.x, player.pos.y + altoDoOlho, player.pos.z);
  const avista = (x, y, z) => { _p.set(x, y, z); return olho().distanceTo(_p) < 420 && linhaLivre(_olho, _p, mundo); };
  const some = (x, y, z, alto = 1.5, minimo = 90) => { const d = Math.hypot(x - player.pos.x, z - player.pos.z); return d > 300 || (d > minimo && !avista(x, y + alto, z)); };
  /* a mão chega lá? Voando, `player.pos` é o chão debaixo do helicóptero, e o prêmio é de quem VAI até o lugar */
  const alcanca = (q, r) => !player.dead && !state.flying && longe(q, player.pos) < r && Math.abs(player.pos.y - q.y) < 3;
  const onde = p => `${Math.max(10, Math.round(longe(p, player.pos) / 10) * 10)} m ${ladoDe(frente(), p.x - player.pos.x, p.z - player.pos.z)}`;

  /* O AVISO NÃO ENVELHECE NA TELA. "40 m à frente" sai quando a frase deixa de ser
     verdade: chegou perto, ou o lugar mudou de lado (quem se vira para olhar já
     leu; o mínimo é para quem estava girando a cabeça quando ele nasceu). E com
     inimigo à vista a menos de 60 m qualquer aviso daqui dura no máximo 2 s.
     No assalto ao morro, o que acontece longe se cala: "CAIXA NO CHÃO, fumaça a 170 m"
     era o maior texto da tela com o chefe atirando e em cima do baú final. */
  let av = null, calma = 0;
  function dizer(html, ms, alvo = null, comLado = false) {
    const d = alvo ? longe(alvo, player.pos) : 0;
    if ((comLado && d < AVISO.PERTO) || (calma && d > AVISO.BRIGA)) return;
    const a = comLado ? angulo(alvo) : 0;
    const este = av = { html, t: 0, fim: ms / 1000, alvo: alvo && { x: alvo.x, z: alvo.z }, chega: d >= AVISO.PERTO, setor: comLado ? setorDe(a) : null, olhar: 0, briga: false };
    avisar(html, ms, { canal: 'evento', vale: () => av === este });   // se esperou a vez, só entra se ainda for verdade
  }
  const angulo = p => { const f = frente(), dx = p.x - player.pos.x, dz = p.z - player.pos.z; return Math.atan2(f.x * dz - f.z * dx, f.x * dx + f.z * dz); };
  function calarAviso() { if (av) { calar(av.html); av = null; } }
  function vigiarAviso(dt, ev) {
    if (!av) return;
    if ((av.t += dt) >= av.fim) { calarAviso(); return; }     // o painel do headset segura no mínimo 2,5 s sozinho
    if ((ev && ev.fim) || (av.chega && longe(av.alvo, player.pos) < AVISO.PERTO)) { calarAviso(); return; }
    if (av.setor && av.t > AVISO.LEITURA_S) { const a = angulo(av.alvo); if (setorDe(a) !== av.setor && setorDe(a, 0.2) !== av.setor && setorDe(a, -0.2) !== av.setor) { calarAviso(); return; } }
    if (!av.briga && ev && (av.olhar -= dt) <= 0) {
      av.olhar = 0.2;
      for (const e of ev.gente) { const p = e.group.position; if (e.alive && longe(p, player.pos) < AVISO.BRIGA && avista(p.x, p.y + 1.4, p.z)) { av.briga = true; break; } }
    }
    if (av.briga && av.t >= AVISO.BRIGA_S) calarAviso();
  }

  /* ---------------- chão que serve ---------------- */
  function andavel(x, z, folga = 0.6) {
    if (Math.abs(x) > 500 || Math.abs(z) > 500) return false;
    if (heightAt.favela && heightAt.favela.dentro(x, z, 8)) return false;      // o morro tem dono
    const y = heightAt(x, z);
    if (y < WATER_LEVEL + 0.6 || slopeAt(x, z) > 0.45) return false;
    for (const o of obstaclesNear(x, z)) if (Math.hypot(o.x - x, o.z - z) < o.r + folga) return false;
    return !corpoEmSolido(_p.set(x, y, z), folga, 1.9, Structures);
  }
  const _abaixo = new V3(0, -1, 0);
  function limpo(x, z) {        // caixa que cai do céu: plano, aberto, sem teto, fora da pista e das construções
    if (!andavel(x, z, 5.5) || !assenta(x, z)) return false;
    const y = heightAt(x, z);
    for (let i = 0; i < 6; i++) if (Math.abs(heightAt(x + Math.cos(i) * 3.5, z + Math.sin(i) * 3.5) - y) > 0.9) return false;
    if (Estrada && Estrada.dentro(x, z, 4)) return false;
    for (const a of atracoes) if (Math.hypot(a.x - x, a.z - z) < 20) return false;      // canhão, cama elástica...: quase tudo sem colisor
    for (const s of Structures.sites || []) if (Math.hypot(s.x - x, s.z - z) < s.r + 9) return false;
    return !(Structures.rayHit(_p.set(x, y + 70, z), _abaixo, 69) < 69);
  }

  /* ---------------- gente emprestada ---------------- */
  const emprestados = new Map();   // soldado → { home, waypoints, ev }
  const livres = () => Enemies.list.filter(e => {
    if (e.plan || emprestados.has(e)) return false;
    const p = e.group.position;
    return !e.alive ? e.deadT > 3 : e.fsm === 'PATRULHA' && longe(p, player.pos) > 110 && some(p.x, p.y, p.z);
  }).sort((a, b) => a.alive - b.alive || longe(b.group.position, player.pos) - longe(a.group.position, player.pos));

  function por(ev, e, p, rumo, ronda) {
    let casa = e.alive ? { home: e.home, waypoints: e.waypoints } : null;
    e.respawn();
    casa = casa || { home: e.home, waypoints: e.waypoints };
    emprestados.set(e, { ...casa, ev });
    e.home = { x: ev.x, z: ev.z };
    e.waypoints = Array.from({ length: 4 }, (_, i) => pontoEmVolta(ev, i / 4 * TAU + e.id, ronda) || { x: p.x, z: p.z });
    e.wpIdx = e.id % 4; e.wpMelhor = undefined; e.olharPara = null; e.burstLeft = 0; e.avisoAte = 0;
    e.group.position.set(p.x, heightAt(p.x, p.z), p.z);
    e.yaw = e.passo.yaw = rumo; e.group.rotation.set(0, rumo, 0);
    ev.gente.push(e);
    ev.nasceram++;
    if (api.nasceu) api.nasceu(e, ev);
  }
  function pontoEmVolta(c, a, [r0, r1]) {
    for (let i = 0; i < 8; i++) {
      const r = sorte(r0, r1), b = a + sorte(-0.5, 0.5), x = c.x + Math.sin(b) * r, z = c.z + Math.cos(b) * r;
      if (andavel(x, z)) return { x, z };
    }
    return null;
  }
  /* um ponto em volta de `c` que o jogador não está vendo (null: agora não há) */
  function escondido(c, r0, r1) {
    for (let i = 0; i < 30; i++) {
      const a = sorte(TAU), r = sorte(r0, r1), x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, d = Math.hypot(x - player.pos.x, z - player.pos.z);
      if (d < 70 || !andavel(x, z)) continue;
      if (d > NASCE_VISTO_M || !avista(x, heightAt(x, z) + 1.5, z)) return { x, z };
    }
    return null;
  }
  /* baixa quem morreu (ou fugiu para longe) e devolve quem sobrou de evento velho */
  let devolverEm = 0;
  function cuidarDaGente(dt) {
    const ev = api.atual;
    if (ev) for (let i = ev.gente.length - 1; i >= 0; i--) {
      const e = ev.gente[i];
      if (e.alive && longe(e.group.position, ev) < 130) continue;
      ev.gente.splice(i, 1); if (!e.alive) ev.mortos++;
    }
    if ((devolverEm -= dt) > 0) return;
    devolverEm = 1;
    for (const [e, a] of emprestados) {
      if (!e.alive) { emprestados.delete(e); continue; }   // renasce sozinho, longe (js/enemies.js)
      if (a.ev === ev || e.fsm !== 'PATRULHA') continue;
      const p = e.group.position;
      if (longe(p, player.pos) < 110 || !some(p.x, p.y, p.z) || longe(a.home, player.pos) < 110) continue;
      e.home = a.home; e.waypoints = a.waypoints; e.wpIdx = 0; e.wpMelhor = undefined;
      p.set(a.home.x, heightAt(a.home.x, a.home.z), a.home.z);
      emprestados.delete(e);
    }
  }

  /* ---------------- prêmio ----------------
     Cai fora da caixa e do caminhão (`evita`), no piso de quem está ali: os itens
     do comboio nasciam dentro da lataria, e na ponte iam todos para o rio. O que
     não for pego entra na bolsa (js/pickups.js, `entregar`). */
  const PTS = 300;
  const entregar = Pickups.entregar || (({ x, y, z, itens, pts }) => { for (const [tipo, q] of itens) Pickups.spawn({ x, y, z }, tipo, q); addScore(pts, false); });   // chão de teste, sem a entrega
  function premiar(titulo, x, y, z, itens) {
    entregar({ fonte: 'evento', x, y, z, itens, pts: PTS, titulo, sub: 'pegue os itens', evita: emCima });
    if (SFX.caixaAbre) SFX.caixaAbre(_p.set(x, y, z));
    api.premios++;
  }
  /* (x, z) está na pegada de alguma coisa do evento, com folga para o item se ver inteiro? */
  function emCima(x, z) {
    for (const C of cena.caixas) if (C.on && Math.hypot(C.x - x, C.z - z) < 1.1 * C.escala + 0.45) return true;
    if (cena.bandeira.on && Math.hypot(cena.bandeira.x - x, cena.bandeira.z - z) < 1.3) return true;
    for (const c of cena.carros) {
      if (!c.on) continue;
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), dx = x - c.position.x, dz = z - c.position.z;
      if (Math.abs(dx * fx + dz * fz) < 3.1 && Math.abs(-dx * fz + dz * fx) < 1.55) return true;
    }
    return false;
  }

  const novo = (tipo, x, z, extra) => ({ tipo, x, z, fase: '', t: 0, desde: 0, gente: [], mortos: 0, nasceram: 0, semJogador: 0, fim: null, d0: Math.hypot(x - player.pos.x, z - player.pos.z), ...extra });
  /* andou para lá: o prazo de quem ignora não vale para quem está a caminho */
  const vemVindo = ev => longe(ev, player.pos) < ev.d0 - 60;
  const mudar = (ev, fase) => { ev.fase = fase; ev.desde = ev.t; };

  /* a tampa abre PARA o jogador ver dentro. A caixa é igual dos dois lados: virar
     180° antes de a tampa subir não se nota (a dobradiça fica em −z dela) */
  function abrir(C, k) {
    if (!C.aberta && (player.pos.x - C.x) * Math.sin(C.yaw) + (player.pos.z - C.z) * Math.cos(C.yaw) < 0) { C.yaw += Math.PI; girar(C, C.nx, C.nz); }
    C.aberta = Math.min(1, C.aberta + k);
  }

  /* ================= SUPRIMENTO ================= */
  const suprimento = {
    iniciar() {
      const gente = livres();
      if (gente.length < 2) return null;
      const P = player.pos, f = frente(), pista = Estrada ? pistaPerto(P) : null;
      let melhor = null, nota = -9;
      for (let i = 0, bons = 0; i < 70 && bons < 8; i++) {       // oito lugares que servem já dão escolha; os 70 custavam um quadro do headset
        const a = sorte(TAU), r = sorte(SUPRIMENTO.PERTO, SUPRIMENTO.LONGE), x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
        if (!limpo(x, z)) continue;
        bons++;
        let n = sorte(0.4) + 0.3 * (Math.sin(a) * f.x + Math.cos(a) * f.z);
        if (avista(x, heightAt(x, z) + 9, z)) n += 1;                                  // a fumaça se vê daqui
        if (pista) n += 0.5 * (longe(P, pista) - Math.hypot(x - pista.x, z - pista.z)) / r;   // puxa para a pista
        if (n > nota) { nota = n; melhor = { x, z }; }
      }
      if (!melhor) return null;
      const ev = novo('suprimento', melhor.x, melhor.z, { y: heightAt(melhor.x, melhor.z) });
      /* o avião cruza de lado, para se ver passar, e entra e sai além da névoa */
      const l = longe(ev, P), sx = (ev.x - P.x) / l, sz = (ev.z - P.z) / l, m = sorte() < 0.5 ? 1 : -1;
      ev.dx = -sz * m; ev.dz = sx * m; ev.yaw = Math.atan2(ev.dx, ev.dz); ev.alto = ev.y + SUPRIMENTO.ALTO;
      ev.u = -430;
      mudar(ev, 'aviao');
      dizer(`SUPRIMENTO NO AR<small>${onde(ev)}</small>`, 4500, ev, true);
      return ev;
    },
    passo(ev, dt) {
      const { aviao: A, paraquedas: Q, fumaca: F } = cena, C = cena.caixas[0], P = player.pos;
      if (ev.u < 470) {
        ev.u += SUPRIMENTO.AVIAO * dt;
        A.on = true; A.x = ev.x + ev.dx * ev.u; A.z = ev.z + ev.dz * ev.u; A.y = ev.alto; A.yaw = ev.yaw;
        ev.som = (ev.som || 0) - dt;
        if (ev.som <= 0 && SFX.aviao) { ev.som = 0.5; SFX.aviao(_p.set(A.x, A.y, A.z)); }
      } else A.on = false;
      if (ev.fase === 'aviao' && ev.u >= -16) {
        mudar(ev, 'caindo');
        ev.faltam = SUPRIMENTO.GUARDAS;
      }
      /* os guardas vêm a pé de algum canto que não se vê daqui; se não há canto, tentam de novo */
      if (ev.faltam > 0 && ev.fase !== 'aviao' && !ev.fim && (ev.procura = (ev.procura || 0) - dt) <= 0) {
        ev.procura = 0.4;
        const e = livres()[0], p = e && escondido(ev, 24, 60 + (ev.t - ev.desde) * 3);
        if (p) { por(ev, e, p, Math.atan2(ev.x - p.x, ev.z - p.z), [3.5, 8]); ev.faltam--; }
      }
      if (ev.fase === 'caindo') {
        const q = ev.t - ev.desde, solta = Math.min(q, 1.1), y = ev.alto - 2.5 - 4.2 * solta * solta - Math.max(0, q - 1.1) * SUPRIMENTO.DESCE, k = 16 * Math.exp(-q * 1.4);
        C.on = true; C.aberta = 0; C.x = ev.x - ev.dx * k; C.z = ev.z - ev.dz * k; C.y = Math.max(ev.y, y); C.yaw = ev.yaw; girar(C);
        Q.on = q > 0.5; Q.abre = Math.min(1, Math.max(0, (q - 0.5) / 0.9)); Q.x = C.x; Q.y = C.y; Q.z = C.z; Q.yaw = ev.yaw;
        if (y <= ev.y) {
          C.x = ev.x; C.z = ev.z; assentarCaixa(C); mudar(ev, 'chao');
          F.on = true; F.forca = 0; F.x = ev.x; F.z = ev.z; F.y = ev.y;
          dizer(`CAIXA NO CHÃO<small>fumaça a ${onde(ev)}</small>`, 4500, ev, true);
        }
      }
      if (ev.fase === 'chao') {
        F.forca = Math.min(1, F.forca + dt / 3);
        if (alcanca(ev, SUPRIMENTO.ABRE)) { mudar(ev, 'abrindo'); if (SFX.uiToggle) SFX.uiToggle(); }
        else if (ev.t - ev.desde > SUPRIMENTO.ESPERA_S * (vemVindo(ev) ? 2 : 1) && longe(ev, P) > 45) ev.fim = 'ignorado';
      }
      if (ev.fase === 'abrindo') {
        abrir(C, dt / 0.7);
        if (C.aberta >= 1) {
          premiar('SUPRIMENTO ABERTO', ev.x, ev.y, ev.z, [[(player.armor || 0) >= 100 ? 'colete3' : 'colete2'], ['ammo', 2], ['med', 1], ['nade', 1]]);
          ev.fim = 'ganhou';
        }
      }
      if (ev.fim) C.sobra = true;
    },
  };

  /* ================= COMBOIO ================= */
  const _f = new V3(), _u = new V3(), _r = new V3(), _m = new THREE.Matrix4();
  function pistaPerto(P) {
    let melhor = null, d = Infinity;
    for (let s = 0; s < Estrada.comprimento; s += 25) { const q = Estrada.pontoEm(s), e = longe(q, P); if (e < d) { d = e; melhor = q; q.s = s; q.d = e; } }
    return melhor;
  }
  /* centro da faixa a `s` metros, indo para `dir` (mão direita) */
  function faixa(s, dir) {
    const q = Estrada.pontoEm(s), tx = q.tx * dir, tz = q.tz * dir;
    return { x: q.x - tz * COMBOIO.FAIXA, z: q.z + tx * COMBOIO.FAIXA, tx, tz, y: q.y };
  }
  /* em cima da ponte vale o tabuleiro; no resto, o chão que a roda pisa */
  const alturaNaPista = (x, z) => { const h = heightAt(x, z), q = Estrada.em(x, z); return q && q.vao ? Math.max(h, q.y) : h; };
  function assentar(c, s, dir) {
    const a = faixa(s + 1.5 * dir, dir), b = faixa(s - 1.5 * dir, dir), m = faixa(s, dir);
    _f.set(a.x - b.x, alturaNaPista(a.x, a.z) - alturaNaPista(b.x, b.z), a.z - b.z).normalize();
    const e = alturaNaPista(m.x - m.tz * 0.8, m.z + m.tx * 0.8), d = alturaNaPista(m.x + m.tz * 0.8, m.z - m.tx * 0.8);
    _r.set(-m.tz * 1.6, e - d, m.tx * 1.6).normalize();     // direita de quem dirige
    _u.crossVectors(_r, _f).normalize(); _r.crossVectors(_f, _u);
    c.position.set(m.x, alturaNaPista(m.x, m.z) + 0.554, m.z);
    c.quaternion.setFromRotationMatrix(_m.makeBasis(_f, _u, _r));
  }
  /* a rota inteira é assentada uma vez, na saída: andando, só se interpola (a
     consulta da pista cria objeto, e por quadro nada pode ser criado) */
  const PASSO_ROTA = 2;
  function tracar(s0, dir, metros) {
    const n = Math.ceil(metros / PASSO_ROTA) + 1, R = new Float32Array(n * 7), c = { position: new V3(), quaternion: new THREE.Quaternion() };
    for (let i = 0; i < n; i++) { assentar(c, s0 + dir * i * PASSO_ROTA, dir); c.position.toArray(R, i * 7); c.quaternion.toArray(R, i * 7 + 3); }
    return R;
  }
  const _q2 = new THREE.Quaternion();
  function porNaRota(c, R, u) {
    const n = R.length / 7, k = Math.max(0, Math.min(n - 1.001, u / PASSO_ROTA)), i = Math.floor(k), t = k - i, a = i * 7, b = a + 7;
    c.position.set(R[a] + (R[b] - R[a]) * t, R[a + 1] + (R[b + 1] - R[a + 1]) * t, R[a + 2] + (R[b + 2] - R[a + 2]) * t);
    c.quaternion.fromArray(R, a + 3).slerp(_q2.fromArray(R, b + 3), t);
    _f.set(1, 0, 0).applyQuaternion(c.quaternion); c.yaw = Math.atan2(_f.x, _f.z);
  }
  /* o para-choque de trás do último caminhão, onde fica a carga */
  const traseira = c => _p.set(c.position.x - Math.sin(c.yaw) * 3.3, c.position.y - 0.5, c.position.z - Math.cos(c.yaw) * 3.3);
  /* a carga vai no estrado do último: a pose é daqui, e o desenho e a bala a leem */
  const _noEstrado = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), -Math.PI / 2);
  function porCarga() {
    const c = cena.carros[cena.carros.length - 1], G = cena.caixas[2];
    G.on = c.on; if (!c.on) return;
    _f.set(-3.02, 0.12, 0).applyQuaternion(c.quaternion).add(c.position);
    G.x = _f.x; G.y = _f.y; G.z = _f.z; G.q.copy(c.quaternion).multiply(_noEstrado); G.aberta = c.aberta;
  }
  const FILA = (COMBOIO.CARROS - 1) * COMBOIO.VAO;
  const comboio = {
    iniciar() {
      if (!Estrada || cena.carros.some(c => c.on)) return null;
      const perto = pistaPerto(player.pos);
      if (perto.d > COMBOIO.PISTA_ATE || livres().length < 3) return null;
      const L = Estrada.comprimento, dif = (a, b) => ((a - b + L * 1.5) % L) - L / 2;
      const parada = Estrada.paradas.filter(p => p.tipo !== 'mirante').map(p => ({ s: p.s, d: Math.abs(dif(p.s, perto.s)) })).sort((a, b) => a.d - b.d)[0];
      const alvo = parada && parada.d < 260 ? parada.s : perto.s;
      const de = sorte() < 0.5 ? 1 : -1;
      for (const dir of [de, -de]) for (let r = 180; r <= 700; r += 40) {
        const s = alvo - dir * r;
        if (Math.abs(dif(s, perto.s)) < 60) continue;
        const oculto = cena.carros.every((_, i) => { const q = faixa(s - dir * i * COMBOIO.VAO, dir); return some(q.x, q.y, q.z, 2.2, 130); });
        if (!oculto) continue;
        const q = faixa(alvo, dir), ev = novo('comboio', q.x, q.z, { rota: tracar(s - dir * FILA, dir, FILA + r + 520), u: FILA, v: COMBOIO.VEL, resta: r, preso: 0, visto: 0, desceu: 0, tiroVisto: lastShotInfo.t });
        cena.carros.forEach((c, i) => {
          c.on = true; c.giro = 0; c.aberta = 0;
          porNaRota(c, ev.rota, ev.u - i * COMBOIO.VAO);
          c.item = frota.por(i, c, () => { c.on = false; });
          c.vida0 = c.item ? c.item.vida : 0;
        });
        mudar(ev, 'indo');
        /* "vai parar a 160 m à esquerda" não cabe na linha do headset (859 px de 824): o verbo vai no título */
        if (longe(ev, player.pos) < 60) dizer('COMBOIO NA PISTA<small>vem para cá</small>', 4500);
        else dizer(`COMBOIO VAI PARAR<small>a ${onde(ev)}</small>`, 4500, ev, true);
        return ev;
      }
      return null;
    },
    passo(ev, dt) {
      const cs = cena.carros, P = player.pos, ultimo = cs[cs.length - 1];
      let vivos = 0, d = Infinity, feriu = false, tiro = false, todosSomem = ev.fase === 'embora', primeiro = null;
      const novoTiro = lastShotInfo.t > ev.tiroVisto;
      for (const c of cs) {
        if (!c.on) { feriu = true; continue; }
        vivos++; primeiro = primeiro || c; d = Math.min(d, longe(c.position, P));
        if (c.item && c.item.vida < c.vida0) feriu = true;
        if (novoTiro && longe(c.position, lastShotInfo.pos) < COMBOIO.OUVE_TIRO) tiro = true;
        if (todosSomem && !some(c.position.x, c.position.y, c.position.z, 1.6, 150)) todosSomem = false;
      }
      if (ev.fase !== 'briga') {
        const freio = ev.fase === 'indo' ? Math.max(0, ev.resta) : Infinity;
        let quer = ev.fase === 'parado' ? 0 : Math.min(COMBOIO.VEL, Math.sqrt(2 * 2.2 * freio));
        const barra = naFrente(cs[0]);
        if (barra) { quer = 0; ev.preso += dt; } else ev.preso = 0;
        ev.v += Math.max(-7 * dt, Math.min(2.4 * dt, quer - ev.v));
        if (ev.fase === 'indo' && (ev.resta < 0.4 || (ev.v < 0.15 && ev.resta < 2))) { mudar(ev, 'parado'); ev.v = 0; }
        if (ev.fase === 'parado' && ev.t - ev.desde > COMBOIO.PARADA_S) mudar(ev, 'embora');
        /* atacado? */
        ev.tiroVisto = lastShotInfo.t;
        ev.visto = d < COMBOIO.PERCEBE && !player.dead && !state.flying && !combate.emGraca ? ev.visto + dt : 0;
        if (feriu || tiro || ev.visto > 1 || (ev.preso > 4 && d < 60)) {
          mudar(ev, 'briga');
          dizer('COMBOIO PAROU<small>carga no último carro</small>', d < AVISO.BRIGA ? AVISO.BRIGA_S * 1000 : 3500, ultimo.position);
        } else if (todosSomem) ev.fim = 'ignorado';
        else if (ev.preso > 60) ev.fim = 'ignorado';
      } else {
        ev.v = Math.max(0, ev.v - 6 * dt);
        /* descem um a um, pelo lado que o caminhão esconde do jogador */
        if (ev.v === 0 && ev.desceu < COMBOIO.SOLDADOS && ev.t - (ev.ultimaDescida || 0) > 0.45 && vivos) {
          ev.ultimaDescida = ev.t;
          const e = livres()[0], de = cs.filter(k => k.on), c = de[ev.desceu % de.length];
          ev.x = c.position.x; ev.z = c.position.z;
          const p = e && ladoCoberto(c, ev.desceu);
          ev.desceu = e ? ev.desceu + 1 : COMBOIO.SOLDADOS;
          if (p) {
            por(ev, e, p, Math.atan2(P.x - p.x, P.z - p.z), [4, 9]);
            e.fsm = 'ALERTA'; e.lastKnown.copy(P); e.alertT = state.gameTime; e.chegouEm = 0;
          }
        }
        if (!ev.limpou && ev.desceu >= COMBOIO.SOLDADOS && !ev.gente.length) {
          ev.limpou = true; mudar(ev, 'briga');
          dizer('COMBOIO DOMINADO<small>carga no último carro</small>', 4000, ultimo.position);
        }
        for (const e of ev.gente) d = Math.min(d, longe(e.group.position, P) + 50);
        ev.semJogador = d > 170 ? ev.semJogador + dt : 0;
        if (ev.semJogador > 30 || (ev.limpou && ev.t - ev.desde > 120 && longe(ev, P) > 60)) ev.fim = 'largado';
      }
      if (ev.v > 0) {
        ev.u += ev.v * dt; ev.resta -= ev.v * dt;
        for (let i = 0; i < cs.length; i++) if (cs[i].on) { porNaRota(cs[i], ev.rota, ev.u - i * COMBOIO.VAO); cs[i].giro += ev.v * dt / 0.46; }
        const m = primeiro || cs[0]; ev.x = m.position.x; ev.z = m.position.z;
        if (ev.u > (ev.rota.length / 7 - 2) * PASSO_ROTA) ev.fim = 'ignorado';
      } else { ev.x = ultimo.position.x; ev.z = ultimo.position.z; }
      ev.som = (ev.som || 0) - dt;
      if (ev.som <= 0 && ev.v > 1 && SFX.motorLonge) { ev.som = 0.45; SFX.motorLonge(cs[1].position); }
      /* a carga: chegar atrás do último, ou explodi-lo */
      if (ev.v < 0.2 && !ev.pagou) {
        const q = traseira(ultimo);
        if (!ultimo.on || alcanca(q, COMBOIO.CARGA) || ultimo.aberta > 0) {
          if (ultimo.on && ev.fase !== 'briga') { mudar(ev, 'briga'); return; }
          ultimo.aberta = Math.min(1, ultimo.aberta + dt / 0.6);
          if (ultimo.aberta >= 1) {
            ev.pagou = true;
            /* 1,4 m atrás do para-choque: ali já é chão livre */
            const x = q.x - Math.sin(ultimo.yaw) * 1.4, z = q.z - Math.cos(ultimo.yaw) * 1.4;
            premiar('CARGA DO COMBOIO', x, alturaNaPista(x, z), z, [['colete3'], ['ammo', 2], ['ammo', 1], ['med', 2], ['nade', 2]]);
            ev.fim = 'ganhou';
          }
        }
      }
    },
  };
  /* gente ou carro no caminho do primeiro caminhão */
  function naFrente(c) {
    if (!c.on) return false;
    if (!state.flying && noCaminho(c, player.pos)) return true;
    for (const v of carros) if (!v.destruido && noCaminho(c, v.group.position)) return true;
    return false;
  }
  function noCaminho(c, p) {
    const sx = Math.sin(c.yaw), sz = Math.cos(c.yaw), dx = p.x - c.position.x, dz = p.z - c.position.z, u = dx * sx + dz * sz;
    return u > 1 && u < 13 && Math.abs(dx * sz - dz * sx) < 2.6 && Math.abs(p.y - c.position.y) < 4;
  }
  function ladoCoberto(c, i) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), dx = player.pos.x - c.position.x, dz = player.pos.z - c.position.z;
    const m = dx * -fz + dz * fx > 0 ? -1 : 1;           // o lado oposto ao jogador
    for (const l of [m, -m]) for (const u of [i % 2 ? -1.2 : 1, -3.4, 0, 3.2]) for (const r of [2, 2.8, 3.8]) {
      const x = c.position.x + fx * u - fz * l * r, z = c.position.z + fz * u + fx * l * r;
      if (Math.abs(heightAt(x, z) - c.position.y) < 1.8 && andavel(x, z, 0.45)) return { x, z };
    }
    return null;
  }

  /* ================= POSTO TOMADO ================= */
  const invasao = {
    iniciar() {
      if (cena.bandeira.on) return null;
      const gente = livres();
      if (gente.length < 3) return null;
      const P = player.pos;
      const ops = lugares.filter(l => INVASAO.TIPOS.includes(l.tipo)).map(l => ({ l, d: longe(l, P) + (l === api.ultimoPosto ? 200 : 0) }))
        .filter(({ d }) => d > INVASAO.PERTO && d < INVASAO.LONGE).sort((a, b) => a.d - b.d);
      for (const { l } of ops) {
        const [fx, fz] = FRENTE[l.frente] || FRENTE.S, prof = fx ? l.hx : l.hz, larg = fx ? l.hz : l.hx;
        let mastro = null;
        for (let i = 0; i < 40 && !mastro; i++) {       // no pátio, à vista da pista
          const u = prof - 2 - (i % 5) * 1.2, w = (i % 2 ? 1 : -1) * Math.floor(i / 10 + 1) * larg * 0.22, x = l.x + fx * u - fz * w, z = l.z + fz * u + fx * w;
          if (andavel(x, z, 1.6) && andavel(x - fx * 2.4, z - fz * 2.4, 1.3) && assenta(x - fx * 2.4, z - fz * 2.4)) mastro = { x, z };
        }
        if (!mastro) continue;
        const ev = novo('invasao', l.x, l.z, { lugar: l, nome: NOME_DO_LUGAR[l.tipo] });
        const area = [2, Math.max(l.hx, l.hz) * 0.8];
        for (const e of gente) {
          if (ev.gente.length >= INVASAO.GENTE) break;
          let p = null;
          for (let i = 0; i < 12 && !p; i++) {
            const x = l.x + sorte(-1, 1) * (l.hx - 2), z = l.z + sorte(-1, 1) * (l.hz - 2);
            if (andavel(x, z) && some(x, heightAt(x, z), z, 1.5, 80) || (longe({ x, z }, P) > NASCE_VISTO_M && andavel(x, z))) p = { x, z };
          }
          if (p) por(ev, e, p, sorte(TAU), area);
        }
        if (ev.gente.length < 3) { for (const e of ev.gente) emprestados.get(e).ev = null; continue; }
        const B = cena.bandeira, C = cena.caixas[1];
        B.on = true; B.livre = 0; B.x = mastro.x; B.z = mastro.z; B.y = heightAt(B.x, B.z); B.yaw = Math.atan2(fx, fz);
        C.on = true; C.aberta = 0; C.sobra = false; C.x = mastro.x - fx * 2.4; C.z = mastro.z - fz * 2.4; C.yaw = B.yaw; assentarCaixa(C);
        api.ultimoPosto = l;
        mudar(ev, 'tomado');
        dizer(`${ev.nome} INVADID${/A$|E$/.test(ev.nome) ? 'A' : 'O'}<small>${onde(l)}</small>`, 4500, l, true);
        return ev;
      }
      return null;
    },
    passo(ev, dt) {
      const P = player.pos, d = longe(ev, P), B = cena.bandeira, C = cena.caixas[1];
      if (d < 70 || vemVindo(ev)) ev.chegou = true;
      if (ev.fase === 'tomado') {
        if (!ev.gente.length) {
          if (!ev.mortos) { ev.fim = 'ignorado'; return; }
          mudar(ev, 'livre');
          api.seguro = { x: ev.x, z: ev.z, ate: diretor.relogio + INVASAO.SEGURO_S, avisou: false };
          dizer(`${ev.nome} LIVRE<small>caixa junto da bandeira</small>`, 5000, C);
        } else {
          ev.semJogador = d > 200 ? ev.semJogador + dt : 0;
          if (!ev.chegou ? ev.t > INVASAO.ESPERA_S : ev.semJogador > 40) ev.fim = 'ignorado';
        }
        return;
      }
      B.livre = Math.min(1, B.livre + dt / 1.5); abrir(C, dt / 0.8);
      if (alcanca(C, 3.2)) {
        premiar('CAIXA DO INVASOR', C.x, C.y, C.z, [['colete3'], ['ammo', 2], ['med', 2], ['nade', 1]]);
        ev.fim = 'ganhou';
      } else if (ev.t - ev.desde > 120 && d > 60) ev.fim = 'largado';
    },
  };

  /* ---------------- lugar seguro ----------------
     Quem limpou fica com o lugar: ali dentro ninguém o percebe por um tempo (a
     mesma graça de quem acaba de nascer, js/mente.js). Atirar de dentro
     denuncia: é abrigo, não guarita. */
  function abrigo() {
    const S = api.seguro;
    if (!S) return;
    if (diretor.relogio > S.ate) { api.seguro = null; api.abrigado = false; return; }
    api.abrigado = longe(S, player.pos) < INVASAO.SEGURO_M && !combate.atacantes && state.gameTime - lastShotInfo.t > 12;
    if (api.abrigado) combate.graca(0.5);
    if (api.abrigado && !api.atual && !S.avisou) { S.avisou = true; dizer('LUGAR SEGURO<small>até você atirar</small>', 3500); }
  }

  /* ---------------- sobras: só saem de cena sem ninguém ver ---------------- */
  const tentar = tipo => !!api.comecar(tipo);
  let sobraEm = 0;
  function varrer(dt) {
    if ((sobraEm -= dt) > 0) return;
    sobraEm = 0.7;
    const ev = api.atual, tipo = ev && ev.tipo;
    if (tipo !== 'suprimento') {
      const C = cena.caixas[0], F = cena.fumaca;
      cena.aviao.on = false;
      if (C.on && some(C.x, C.y, C.z, 0.8, 60)) C.on = false;
      if (F.on && (!C.on || F.forca <= 0)) F.on = false;
    }
    if (tipo !== 'comboio') for (const c of cena.carros) if (c.on && some(c.position.x, c.position.y, c.position.z, 1.2, 80)) c.on = false;
    for (const c of cena.carros) if (!c.on && c.item) { frota.tirar(c.item); c.item = null; }
    if (tipo !== 'invasao' && !api.seguro) for (const k of [cena.bandeira, cena.caixas[1]]) if (k.on && some(k.x, k.y, k.z, 2, 60)) k.on = false;
  }

  /* o corpo não entra em caixa nem em caminhão */
  function empurrar(p, r) {
    for (let i = 0; i < 2; i++) {
      const C = cena.caixas[i];
      if (!C.on || Math.abs(p.y - C.y) >= 1.2) continue;
      const dx = p.x - C.x, dz = p.z - C.z, d = Math.hypot(dx, dz), m = 0.95 + r;
      if (d < m && d > 1e-4) { p.x = C.x + dx / d * m; p.z = C.z + dz / d * m; }
    }
    for (const c of cena.carros) {
      if (!c.on || Math.abs(p.y - c.position.y) > 2.6) continue;
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), dx = p.x - c.position.x, dz = p.z - c.position.z;
      const u = dx * fx + dz * fz, w = -dx * fz + dz * fx, a = 2.5 + r, b = 1.05 + r;
      if (Math.abs(u) >= a || Math.abs(w) >= b) continue;
      if (a - Math.abs(u) < b - Math.abs(w)) { const k = Math.sign(u || 1) * a - u; p.x += fx * k; p.z += fz * k; }
      else { const k = Math.sign(w || 1) * b - w; p.x -= fz * k; p.z += fx * k; }
    }
  }

  /* bala e visada: as caixas do chão e a carga (os caminhões entram pela frota),
     na pose do desenho: alinhada aos eixos, a bala parava a 20 cm da chapa */
  const MEIO = 0.77, ALTO = 1.13, _ol = new V3(), _dl = new V3(), _qi = new THREE.Quaternion();
  function raio(o, d, max) {
    let best = max;
    for (const C of cena.caixas) {
      if (!C.on) continue;
      let a = 0, b = best;
      _qi.copy(C.q).invert(); _ol.set(o.x - C.x, o.y - C.y, o.z - C.z).applyQuaternion(_qi); _dl.copy(d).applyQuaternion(_qi);
      for (let k = 0; k < 3 && a <= b; k++) {
        const O = _ol.getComponent(k), V = _dl.getComponent(k), lo = (k === 1 ? 0 : -MEIO) * C.escala, hi = (k === 1 ? ALTO : MEIO) * C.escala;
        if (Math.abs(V) < 1e-9) { if (O < lo || O > hi) a = Infinity; continue; }
        const t0 = (lo - O) / V, t1 = (hi - O) / V;
        a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1));
      }
      if (a <= b && a < best) best = a;
    }
    return best < max ? best : Infinity;
  }

  const _a = new V3();
  function segmento(a, b) {
    _a.set(b.x - a.x, b.y - a.y, b.z - a.z);
    const L = _a.length();
    return L > 1e-4 && raio(a, _a.multiplyScalar(1 / L), L) < L;
  }

  /* a marca do evento no radar: losango vermelho que pulsa; verde quando é só buscar */
  function pintar(ctx, C, alcance, yaw, t) {
    const ev = api.atual;
    if (!ev || ev.fase === 'aviao') return;
    let x = (ev.x - player.pos.x) / alcance * C, y = (ev.z - player.pos.z) / alcance * C;
    const d = Math.hypot(x, y), max = C * 0.8;
    if (d > max) { x *= max / d; y *= max / d; }
    const r = 7 + 1.6 * Math.sin(t * 5);
    ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw);
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.8, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.8, 0); ctx.closePath();
    ctx.fillStyle = ev.fase === 'livre' || ev.limpou ? '#46e07a' : '#ff4a36'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 1.6;
    ctx.fill(); ctx.stroke(); ctx.restore();
  }

  const EVENTOS = { suprimento, comboio, invasao };
  const api = {
    cena, diretor, atual: null, premios: 0, seguro: null, abrigado: false, ultimoPosto: null, historia: [], emprestados, raio, segmento, pintar, nasceu: null, livre: false,
    /* QA e menu: começa já um evento */
    comecar(tipo) {
      if (api.atual) return null;
      const ev = EVENTOS[tipo].iniciar();
      if (ev) { api.atual = ev; diretor.ativo = diretor.ultimo = tipo; api.historia.push(ev); if (api.historia.length > 30) api.historia.shift(); }
      return ev;
    },
    update(dt) {
      if (!state.started || !(dt > 0)) return;
      const ev = api.atual, luta = emLuta();
      calma = luta ? RITMO_EVENTO.CALMA_S : Math.max(0, calma - dt);
      if (calma) diretor.proximo = Math.max(diretor.proximo, diretor.relogio + calma);
      api.livre = !luta && !ocupado() && !player.dead && !state.flying && !state.cinematic && (!combate.emGraca || api.abrigado) && combate.atacantes === 0 && combate.intensidade < 0.7;   // o abrigo protege, não cala o mapa
      diretor.passo(dt, api.livre, tentar, aprendendo);
      if (ev) {
        ev.t += dt;
        cuidarDaGente(dt);
        EVENTOS[ev.tipo].passo(ev, dt);
        if (ev.fim) { api.atual = null; diretor.acabou(); }
      } else cuidarDaGente(dt);
      vigiarAviso(dt, ev);
      const F = cena.fumaca, Q = cena.paraquedas;
      if (F.on && !(api.atual && api.atual.tipo === 'suprimento')) F.forca = Math.max(0, F.forca - dt / 8);
      /* o pano murcha aqui, e não no passo: aberta a caixa logo no pouso, o evento acaba antes e ele ficava parado no ar */
      if (Q.on && !(ev && ev.fase === 'caindo') && (Q.abre -= dt / 1.6) <= 0) Q.on = false;
      if (!state.driving && !state.flying) empurrar(player.pos, player.radius || 0.42);
      for (const e of emprestados.keys()) if (e.alive) empurrar(e.group.position, 0.4);
      abrigo();
      varrer(dt);
      porCarga();
    },
    /* JOGAR DE NOVO: tudo sai de cena; a casa de cada soldado volta pelo instantâneo do game.js */
    recomecar() {
      api.atual = api.seguro = api.ultimoPosto = null; api.abrigado = false; av = null; calma = 0; api.premios = 0; api.historia.length = 0;
      emprestados.clear();
      for (const k of [cena.aviao, cena.paraquedas, cena.fumaca, cena.bandeira, ...cena.caixas, ...cena.carros]) k.on = false;
      for (const c of cena.carros) if (c.item) { frota.tirar(c.item); c.item = null; }
      Object.assign(diretor, criarDiretorDeEventos(sorte), { passo: diretor.passo, acabou: diretor.acabou });
    },
  };
  return api;
}
