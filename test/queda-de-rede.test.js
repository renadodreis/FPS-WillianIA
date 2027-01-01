/* ================================================================
   A CONEXÃO CAI NO MEIO DA PARTIDA (laudo do online, item 10).

   Doze segundos sem rede e a tela não dizia nada: o mundo parava, os tiros não
   contavam e o jogador achava que o jogo tinha travado. Na volta saíam de uma vez as
   posições guardadas, e a de agora, metros adiante, o servidor recusava como salto.

   A rede é um túnel TCP de verdade entre a página e o servidor. ÂNCORAS, nenhuma do
   código testado: a área do aviso na tela (no headset, o que se pinta no painel e se
   ele está na cena), o que sai pelo WebSocket quadro a quadro, o que chega ao
   servidor e o que ele repassa, lidos na biblioteca (helpers/espia-estado.js).
   Portas 4220 a 4225, deslocadas por QA_PORTAS.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');
const { abrirTunel } = require('./helpers/tunel.js');
const { instalarLevar } = require('./helpers/levar.js');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* o servidor espiado: cada `state` que chega e cada repasse, num arquivo deste teste */
const DESLOCA = +process.env.QA_PORTAS || 0;   // o bootGame desloca as dele; o túnel e o anfitrião, aqui
function espiao(porta) {
  const arq = path.join(os.tmpdir(), `espia-estado-${process.pid}-${porta}.txt`); fs.writeFileSync(arq, '');
  const ler = () => fs.readFileSync(arq, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  return { ler, env: { ESPIA_ESTADO: arq, NODE_OPTIONS: '--require ' + path.join(__dirname, 'helpers', 'espia-estado.js') } };
}

/* antes do jogo: anota cada `state` que sai pelo fio, com a posição do jogador naquela hora */
const FIO = `(() => { const enviar = WebSocket.prototype.send; window.__fio = [];
  WebSocket.prototype.send = function (d) {
    if (typeof d === 'string' && d.includes('["state",')) { const s = JSON.parse(d.slice(d.indexOf('['))) [1], p = window.__MP && window.__MP.player.pos;
      window.__fio.push({ em: performance.now(), t: s.t, longe: p ? Math.hypot(s.pos[0] - p.x, s.pos[2] - p.z) : 0 }); }
    return enviar.call(this, d); }; })();`;

/* na página: a cada 40 ms, o aviso está à vista? */
function vigiar() {
  const el = document.getElementById('brRede'), L = window.__aviso = [];
  const cv = CanvasRenderingContext2D.prototype.fillText; let pintado = '';
  CanvasRenderingContext2D.prototype.fillText = function (s) { if (this.canvas.width === 896 && this.canvas.height === 256) pintado = String(s) + '|' + pintado.slice(0, 200); return cv.apply(this, arguments); };
  window.__painel = () => { let no = null; window.__MP.scene.traverse(o => { if (o.name === 'xrHudAviso' && o.visible) no = o; }); return no ? pintado : ''; };
  setInterval(() => {
    const r = el.getBoundingClientRect(), c = getComputedStyle(el), dom = c.display !== 'none' && r.width > 100 && r.height > 14 && r.left >= 0 && r.right <= innerWidth && r.top >= 0;
    const vista = window.__game.XR.presenting ? /CONEXÃO CAIU/.test(window.__painel()) : dom;
    L.push([performance.now(), vista ? 1 : 0]);
  }, 40);
}

/* anda para longe com a rede no estado dado; devolve o que o jogador e o servidor viram */
async function queda(h, bot, tunel, modo, foraMs, voltaMs, esp) {
  const id = await h.play(() => window.__MP.socket.id), vistos = new Set(), ouvir = d => { if (d.id === id && d.t !== undefined) vistos.add(d.t); };
  bot.on('playerUpdate', ouvir);
  await h.play(() => { window.__game.keys.KeyW = true; }); await sleep(700);
  const t0 = await h.play(() => performance.now()); tunel[modo]();
  await sleep(foraMs);
  const t1 = await h.play(() => performance.now()); tunel.volta();
  await sleep(voltaMs);
  await h.play(() => { window.__game.keys.KeyW = false; }); await sleep(400);
  bot.off('playerUpdate', ouvir);
  const r = await h.play((a, b) => {
    const av = window.__aviso.filter(x => x[0] > a), sim = av.filter(x => x[1]), fio = window.__fio;
    return { entrou: sim.length ? Math.round(sim[0][0] - a) : null, saiu: sim.length ? Math.round(sim[sim.length - 1][0] - b) : null,
      mudo: fio.filter(s => s.em > a + 1400 && s.em < b).length, volta: fio.filter(s => s.em >= b).map(s => ({ t: s.t, longe: +s.longe.toFixed(1), em: Math.round(s.em - b) })),
      id: window.__MP.socket.id, ligado: window.__MP.socket.connected, ate: Math.round(performance.now() - b) };
  }, t0, t1);
  /* o que saiu enquanto a conexão velha ainda parecia viva se perdeu com ela: conta o que foi
     mandado com o aviso já fora da tela (e com tempo de chegar antes da leitura) */
  await sleep(300);
  const L = esp.ler(), chegou = new Set(L.filter(x => x.q === 'chega' && x.id === id).map(x => x.t)), repasse = new Set(L.filter(x => x.q === 'sai' && x.de === id).map(x => x.t));
  const depois = r.volta.filter(s => (r.saiu === null || s.em > r.saiu + 60) && s.em < r.ate - 300);
  r.naoChegou = depois.filter(s => !chegou.has(s.t)).map(s => s.em);
  r.recusados = depois.filter(s => chegou.has(s.t) && !repasse.has(s.t)).length;
  /* chegou e valeu, mas veio no mesmo pacote de outra (a volta pelo HTTP) e o socket.io descarta o
     volátil com o transporte ocupado: o outro a vê 50 ms depois. Fica no diagnóstico */
  r.perdidas = depois.filter(s => repasse.has(s.t) && !vistos.has(s.t)).map(s => s.em);
  r.mesmo = r.id === id;
  return r;
}
const conta = r => `entrou ${r.entrou} ms depois da queda, saiu ${r.saiu} ms depois da volta; posições na volta ${r.volta.length} (1ª aos ${r.volta[0] && r.volta[0].em} ms), recusadas ${r.recusados}, sem chegar ao servidor ${r.naoChegou.length}, repasse descartado ${r.perdidas.length} (${r.perdidas.join(', ')}), a mais velha a ${Math.max(0, ...r.volta.map(s => s.longe))} m`;

describe('queda de rede no computador', { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h, bot, tunel; const esp = espiao(4221);
  before(async () => {
    tunel = await abrirTunel({ destino: 4221 + DESLOCA, porta: 4220 + DESLOCA });
    h = await bootGame({ port: 4220, serverPort: 4221, initScripts: [FIO], extraEnv: { ...esp.env, COUNTDOWN_S: '1' } });
    bot = await startBRMatch(h, { serverPort: 4221 + DESLOCA, flags: { cidade: false, golem: false, animais: false } });
    await h.play(vigiar);
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); if (tunel) tunel.fecha(); });

  it('sala quieta e página congelada por 3 s não são queda: nada de aviso', async t => {
    const n0 = await h.play(() => window.__aviso.length);
    await sleep(5000);
    await h.play(() => { const f = performance.now() + 3000; while (performance.now() < f); });
    await sleep(1500);
    const vezes = await h.play(n => window.__aviso.slice(n).filter(x => x[1]).length, n0);
    t.diagnostic(`leituras com o aviso: ${vezes}`);
    assert.equal(vezes, 0, 'aviso de queda com a rede de pé');
  });

  it('rede muda (ninguém fecha a conexão): avisa em até 2 s, some na volta, e só a posição de agora vai', async t => {
    const r = await queda(h, bot, tunel, 'cala', 5000, 4500, esp); t.diagnostic(conta(r));
    assert.ok(r.entrou !== null && r.entrou <= 2000, `o aviso levou ${r.entrou} ms`);
    assert.ok(r.saiu <= 1500, `o aviso ficou ${r.saiu} ms depois da volta`);
    assert.equal(r.mudo, 0, 'com a rede muda a posição continuou saindo');
    assert.ok(r.volta.length > 10 && r.volta.every(s => s.longe < 1.5), `foi posição velha: ${JSON.stringify(r.volta.slice(0, 4))}`);
    assert.equal(r.recusados, 0, 'o servidor recusou a volta de quem jogou limpo'); assert.deepEqual(r.naoChegou, [], 'posição mandada depois da volta não chegou ao servidor');
  });

  it('conexão fechada dos dois lados: avisa na hora, volta o mesmo jogador, e nada do que ficou guardado sai', async t => {
    const r = await queda(h, bot, tunel, 'corta', 4000, 8000, esp); t.diagnostic(conta(r));
    assert.ok(r.entrou !== null && r.entrou <= 700, `o aviso levou ${r.entrou} ms`);
    assert.ok(r.mesmo && r.ligado, 'voltou como outro');
    assert.equal(r.mudo, 0);
    assert.ok(r.volta.length > 10 && r.volta.every(s => s.longe < 1.5), `foi posição velha: ${JSON.stringify(r.volta.slice(0, 4))}`);
    assert.equal(r.recusados, 0, 'o servidor recusou a volta de quem jogou limpo'); assert.deepEqual(r.naoChegou, [], 'posição mandada depois da volta não chegou ao servidor');
  });

  it('a conexão velha morre muda e a rede nova já passa: volta em segundos, e não quando o ping desistir', async t => {
    const r = await queda(h, bot, tunel, 'enterra', 100, 11500, esp); t.diagnostic(conta(r));
    assert.ok(r.entrou !== null && r.entrou <= 2000);
    assert.ok(r.mesmo && r.ligado && r.volta.length > 10, `não voltou: ligado ${r.ligado}, mesmo ${r.mesmo}`);
    assert.ok(r.saiu <= 10000, `${r.saiu} ms até o aviso sair`); assert.equal(r.recusados, 0, 'o servidor recusou a volta de quem jogou limpo'); assert.deepEqual(r.naoChegou, [], 'posição mandada depois da volta não chegou ao servidor');
  });

  /* o recuo padrão da biblioteca chega a 5 s (até 7,5 com o sorteio): quem saía do túnel ficava mais 4 s fora da
     partida com a rede já de pé. E a tela oferecia ABRIR BAÚ embaixo do aviso de conexão caída */
  it('fora do ar ao lado de um baú: tenta voltar a cada 2,6 s ou menos, e não oferece o que ninguém abriria', async t => {
    await h.play(instalarLevar);
    const oferece = () => h.play(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r({ bau: !!window.__BR_bauPerto, dica: /ABRIR BAÚ/.test(document.getElementById('brHint').textContent) && document.getElementById('brHint').style.display !== 'none' })))));
    await h.play(async () => { const P = window.__MP.player.pos, G = window.__game, c = window.__BR_debug.crates.filter(o => !o.opened && o.key !== 'torre').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0], x = c.x + Math.sin(c.dado.ry) * 1.3, z = c.z + Math.cos(c.dado.ry) * 1.3; await window.__levar(x, G.groundAt(x, z, c.g.position.y + 0.6), z); });
    assert.deepEqual(await oferece(), { bau: true, dica: true }, 'cenário: o baú não se oferece com a rede de pé');
    tunel.tentativas.length = 0; const t0 = Date.now(); tunel.corta(); await sleep(2500);
    const semRede = await oferece(); await sleep(11500);
    const T = [t0, ...tunel.tentativas, Date.now()], vaos = T.slice(1).map((x, i) => x - T[i]);
    const t1 = Date.now(); tunel.volta(); await h.page.waitForFunction('window.__MP.socket.connected', { timeout: 12000, polling: 50 }); const voltou = Date.now() - t1; await sleep(1200);
    t.diagnostic(`${tunel.tentativas.length} tentativas em 14 s, a maior espera ${Math.max(...vaos)} ms; voltou ${voltou} ms depois da rede`);
    assert.deepEqual(semRede, { bau: false, dica: false }, 'sem conexão a tela ofereceu o baú');
    assert.ok(Math.max(...vaos) <= 2600, `ficou ${Math.max(...vaos)} ms sem tentar`); assert.ok(voltou <= 3500, `${voltou} ms`);
    assert.deepEqual(await oferece(), { bau: true, dica: true }, 'a rede voltou e o baú não');
  });
});

describe('queda de rede no celular', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  let h, bot, tunel; const esp = espiao(4223);
  before(async () => {
    tunel = await abrirTunel({ destino: 4223 + DESLOCA, porta: 4222 + DESLOCA });
    h = await bootGame({ port: 4222, serverPort: 4223, extraEnv: { ...esp.env, COUNTDOWN_S: '1' }, query: '?mobile=1', viewport: { width: 740, height: 360, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, initScripts: [FIO] });
    bot = await startBRMatch(h, { serverPort: 4223 + DESLOCA, flags: { cidade: false, golem: false, animais: false } });
    await h.play(vigiar);
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); if (tunel) tunel.fecha(); });

  it('o aviso aparece em até 2 s, inteiro, sem cobrir a vida, os botões nem o que se lê no topo', async t => {
    const r = await queda(h, bot, tunel, 'cala', 3000, 2500, esp); t.diagnostic(conta(r));
    assert.ok(r.entrou !== null && r.entrou <= 2000, `o aviso levou ${r.entrou} ms`); assert.ok(r.saiu <= 1500); assert.equal(r.recusados, 0, 'o servidor recusou a volta de quem jogou limpo'); assert.deepEqual(r.naoChegou, [], 'posição mandada depois da volta não chegou ao servidor');
    const m = await h.play(async () => {
      document.getElementById('brTop').classList.add('semrede');
      const el = document.getElementById('brRede'), r = el.getBoundingClientRect(), cobre = [];
      for (const e of document.querySelectorAll('#healthWrap, #minimapWrap, #brZoneMap, #touchUI *, #fps, #score, #killfeed .kf')) {
        const q = e.getBoundingClientRect(), c = getComputedStyle(e);
        if (c.display === 'none' || c.visibility === 'hidden' || !q.width || !q.height || q.width > innerWidth * 0.9) continue;
        const w = Math.min(r.right, q.right) - Math.max(r.left, q.left), a = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
        if (w > 1 && a > 1) cobre.push(`${e.id || e.className} ${Math.round(w)}×${Math.round(a)}`);
      }
      document.getElementById('brTop').classList.remove('semrede');
      return { r: [r.left, r.top, r.width, r.height].map(Math.round), corta: el.scrollWidth > el.clientWidth + 1, cobre, tela: [innerWidth, innerHeight] };
    });
    t.diagnostic(JSON.stringify(m));
    assert.deepEqual(m.cobre, []); assert.equal(m.corta, false); assert.ok(m.r[0] >= 0 && m.r[0] + m.r[2] <= m.tela[0]);
  });
});

describe('queda de rede no headset', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  let h, bot, tunel; const esp = espiao(4225);
  before(async () => {
    tunel = await abrirTunel({ destino: 4225 + DESLOCA, porta: 4224 + DESLOCA });
    h = await bootEmVR(o => bootGame({ ...o, serverPort: 4225 }), { port: 4224, initScripts: [FIO], extraEnv: { ...esp.env, COUNTDOWN_S: '1' } });
    bot = await startBRMatch(h, { serverPort: 4225 + DESLOCA, flags: { cidade: false, golem: false, animais: false } });
    await h.play(vigiar);
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); if (tunel) tunel.fecha(); });

  it('o painel do headset diz a queda em até 2 s e se cala na volta', async t => {
    const r = await queda(h, bot, tunel, 'cala', 4000, 2500, esp); t.diagnostic(conta(r));
    assert.ok(r.entrou !== null && r.entrou <= 2000, `o aviso levou ${r.entrou} ms`);
    assert.ok(r.saiu <= 1500, `o aviso ficou ${r.saiu} ms depois da volta`); assert.equal(r.recusados, 0, 'o servidor recusou a volta de quem jogou limpo'); assert.deepEqual(r.naoChegou, [], 'posição mandada depois da volta não chegou ao servidor');
  });
});
