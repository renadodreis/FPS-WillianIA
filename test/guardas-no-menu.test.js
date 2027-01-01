/* ================================================================
   O POSTO DOS GUARDAS DA TORRE NÃO PRENDE O CLIQUE DO JOGAR SOLO.

   Escolher o posto de um guarda (js/guardasdatorre.js, `planejarPostos`) são
   centenas de visadas. Era feito no primeiro pensamento dele, um guarda
   inteiro por quadro, no primeiro segundo e meio do solo: num processador 4×
   mais lento, 30 a 105 ms de conta por quadro (N = 7 entradas medidas por
   perfil), somando uns 0,3 s; o quadro do clique tinha a maior fatia dela.

   1. Com o menu na tela os 14 postos ficam prontos, e são os MESMOS que o
      jogo escolhe na hora, lugar por lugar (o mundo do menu é o da partida).
   2. Quem pensa sem posto (o clique que chega antes de a fila do menu
      andar) não leva o posto mais caro inteiro num quadro: a conta anda em
      fatias de tempo no `decidir`, e em 600 quadros todos têm o seu.
      Medido também na página fria de um celular lento (processador 4× mais
      lento, clique assim que o botão solta, nenhum posto pronto nele): o
      pior quadro tinha 87 e 91 ms dessa conta antes, e 12 e 14 depois
      (N = 2 de cada, máquina com carga 19 em 12 núcleos); o relógio, com a
      máquina cheia, mede a fila do sistema, e por isso o teste conta visadas.
   0. Em fatias, o plano é o de antes: a conta inteira de 7a99047, copiada
      aqui como referência, contra a de agora, em 3 000 mundos sorteados
      (caixas de parede e a visada por elas). O abrigo passou a testar a
      folga só de quem chega a vez, na ordem da distância.

   ÂNCORAS: o relógio da página em volta do `decidir` que js/enemies.js chama
   (a mente dos guardas da torre) e a fronteira de quadro do
   `requestAnimationFrame`; o que se compara no caso 1 é o plano que a conta
   pura faz agora, com o jogo rodando. Porta 4247.

   3. Com a torre no chão a fila do menu ACABA (quem entra tarde numa partida
      online): ela rodava em vazio, 13 milhões de chamadas em 15 s. E se a
      torre volta, o jogo planeja.

   Mutantes (o número que este arquivo deu):
   - `adiantar` devolvendo false com a torre no chão: caso 3 vermelho;
   - o abrigo ficando com o último candidato que passa, e não o primeiro:
     439 de 3 000 planos diferentes — caso 0 vermelho;
   - sem a fila no menu (game.js sem o `aosPoucos` dos guardas): 0 de 14
     prontos com o menu na tela — caso 1 vermelho;
   - o `decidir` andando a fila sem teto de tempo (um posto inteiro por
     quadro, como antes): 3 362 visadas num quadro, as do posto mais caro
     inteiro (61 ms no processador 8× mais lento) — caso 2 vermelho; com o
     teto, 1 101 (12 ms). Na árvore de antes, o mesmo 3 362, e o caso 1 dá
     0 de 14 prontos com o menu na tela.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');
const { CHROME, bootGame } = require('./helpers/harness');

/* A CONTA DE ANTES (js/guardasdatorre.js em 7a99047), inteira e de uma vez: a referência do caso 0 */
function planoDeAntes({ casa, y, chegadas, livre, ve, passa, dentro = () => true }) {
  const RAIO = 4.5, PASSO = 0.6, OLHO = 1.4, OLHO_DELE = 1.62;
  const c = [], olho = { x: 0, y: y + OLHO, z: 0 }, alvo = { x: 0, y: y + OLHO_DELE, z: 0 }, pe = { x: casa.x, y: y + 0.5, z: casa.z }, ali = { x: 0, y: y + 0.5, z: 0 };
  const quantos = (x, z) => { let n = 0; olho.x = x; olho.z = z; for (const [ax, az] of chegadas) { alvo.x = ax; alvo.z = az; if (ve(olho, alvo)) n++; } return n; };
  const firme = (x, z) => Math.min(quantos(x, z), quantos(x + 0.3, z), quantos(x - 0.3, z), quantos(x, z + 0.3), quantos(x, z - 0.3));
  const M = Math.floor(RAIO / PASSO);
  for (let i = -M; i <= M; i++) for (let k = -M; k <= M; k++) {
    const dx = i * PASSO, dz = k * PASSO, x = casa.x + dx, z = casa.z + dz;
    if (dx * dx + dz * dz > RAIO * RAIO || !dentro(x, z) || !livre(x, y, z)) continue;
    ali.x = x; ali.z = z;
    if ((i || k) && !passa(pe, ali)) continue;
    const n = quantos(x, z);
    c.push({ x, y, z, n, f: n ? firme(x, z) : 0, d: Math.hypot(dx, dz) });
  }
  const casaLivre = c.find(p => p.d === 0) || { x: casa.x, y, z: casa.z, n: 0, f: 0, d: 0 };
  const fogo = c.filter(p => p.f >= 2).sort((a, b) => a.d - b.d)[0] || c.filter(p => p.n >= 2).sort((a, b) => a.d - b.d)[0] || casaLivre;
  const longe = p => Math.hypot(p.x - fogo.x, p.z - fogo.z);
  const abrigo = c.filter(p => p.n === 0 && longe(p) <= 3 && longe(p) >= 0.9 && Math.max(quantos(p.x + 0.3, p.z), quantos(p.x - 0.3, p.z), quantos(p.x, p.z + 0.3), quantos(p.x, p.z - 0.3)) === 0)
    .sort((a, b) => longe(a) - longe(b))[0] || null;
  return { fogo, abrigo, casa: casaLivre, vistas: c.sort((a, b) => a.d - b.d).slice(0, 40) };
}

describe('o plano em fatias é o de antes', () => {
  it('0 — 3 000 mundos sorteados, o mesmo plano lugar por lugar', async t => {
    const Gd = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'guardasdatorre.js')).href);
    let s = 1, dif = 0, abrigos = 0, fatias = 0; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let m = 0; m < 3000; m++) {
      const caixas = [];
      for (let i = 0, n = 3 + Math.floor(rnd() * 25); i < n; i++) { const x = (rnd() - 0.5) * 12, z = (rnd() - 0.5) * 12, w = 0.2 + rnd() * 2.5, d = 0.2 + rnd() * 2.5; caixas.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2, rnd() < 0.7 ? 3 : 1.5]); }
      const livre = (x, y, z) => !caixas.some(b => x > b[0] - 0.45 && x < b[1] + 0.45 && z > b[2] - 0.45 && z < b[3] + 0.45);
      const ve = (a, b) => { for (let k = 0; k <= 40; k++) { const q = k / 40, x = a.x + (b.x - a.x) * q, y = a.y + (b.y - a.y) * q, z = a.z + (b.z - a.z) * q; if (caixas.some(c => x > c[0] && x < c[1] && z > c[2] && z < c[3] && y < c[4])) return false; } return true; };
      const pedido = { casa: { x: (rnd() - 0.5) * 3, z: (rnd() - 0.5) * 3 }, y: 0, chegadas: [0, 1, 2].map(() => [(rnd() - 0.5) * 10, (rnd() - 0.5) * 10]), livre, ve, passa: ve, dentro: (x, z) => x > -5.5 || z > -2 };
      const antes = planoDeAntes(pedido);
      const g = Gd.planejarPostosAosPoucos(pedido); let r; while (!(r = g.next()).done) fatias++;
      if (antes.abrigo) abrigos++;
      if (JSON.stringify(antes) !== JSON.stringify(r.value) || JSON.stringify(antes) !== JSON.stringify(Gd.planejarPostos(pedido))) dif++;
    }
    t.diagnostic(`${abrigos} mundos com abrigo, ${(fatias / 3000).toFixed(1)} fatias por plano`);
    assert.ok(abrigos > 300 && fatias > 3000 * 10, 'cenário: poucos abrigos, ou a conta não saiu em fatias');
    assert.equal(dif, 0, `${dif} de 3 000 planos diferentes dos de antes`);
  });
});

const sleep = ms => new Promise(r => setTimeout(r, ms));

describe('o posto dos guardas da torre não prende o clique do solo', { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 4247, autoStart: false, online: false, query: '?tier=baixo' }); });
  after(async () => { if (h) await h.close(); });
  async function jogar() {
    if (await h.page.evaluate(() => window.__game.state.started)) return;
    await h.page.evaluate(() => document.getElementById('btnNew').click());
    await h.page.waitForFunction('window.__game.state.started', { timeout: 60000 });
  }

  it('1 — com o menu na tela os 14 postos ficam prontos, e são os mesmos que o jogo escolhe na hora', async t => {
    await h.page.waitForFunction('!!window.__game && !!window.__game.GuardasDaTorre', { timeout: 120000 });
    /* o menu fica na tela até todos terem posto, por no máximo 30 s */
    const menu = await h.page.evaluate(async () => {
      const G = window.__game, T = G.GuardasDaTorre, conta = () => T.daTorre.filter(e => e.torre.lugares).length, t0 = performance.now();
      while (conta() < T.daTorre.length && performance.now() - t0 < 30000) await new Promise(r => setTimeout(r, 100));
      return { prontos: conta(), total: T.daTorre.length, jogando: G.state.started, ms: Math.round(performance.now() - t0) };
    });
    t.diagnostic(JSON.stringify(menu));
    assert.equal(menu.jogando, false, 'cenário: o jogo começou antes do menu');
    assert.equal(menu.prontos, menu.total, `${menu.prontos} de ${menu.total} postos prontos com o menu na tela`);
    await jogar();
    await sleep(1000);
    const r = await h.page.evaluate(() => {
      const T = window.__game.GuardasDaTorre, txt = L => JSON.stringify(L), dif = [];
      for (const e of T.daTorre) {
        const doMenu = e.torre.lugares, olhar = e.torre.olharBase;
        T.planejar(e);
        if (txt(doMenu) !== txt(e.torre.lugares) || olhar !== e.torre.olharBase) dif.push(e.name);
        e.torre.lugares = doMenu; e.torre.olharBase = olhar;
      }
      return { dif, lugares: T.daTorre.reduce((s, e) => s + e.torre.lugares.vistas.length, 0), abrigos: T.daTorre.filter(e => e.torre.lugares.abrigo).length };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.lugares > 300 && r.abrigos >= 1, `cenário: planos vazios ${JSON.stringify(r)}`);
    assert.deepEqual(r.dif, [], 'posto escolhido no menu diferente do que o jogo escolhe');
  });

  /* o clique que chega antes de a fila do menu andar: nenhum tem posto, e quem pensa espera o dele. A conta de um quadro
     se mede em VISADAS (o `segBlocked` que a mente dos guardas faz dentro do `decidir`), não no relógio: com a máquina
     cheia o relógio mede a fila do sistema. Processador 8× mais lento, e o quadro é o `QA.tick` (a fila do menu não
     anda entre eles: só o `decidir` trabalha) */
  it('2 — sem posto no começo, nenhum quadro leva o posto mais caro inteiro; em 600 quadros todos têm o seu', async t => {
    await h.page.waitForFunction('!!window.__game && !!window.__game.GuardasDaTorre', { timeout: 120000 });
    await jogar();
    const cdp = await h.page.createCDPSession();
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 8 });
    try {
      const r = await h.page.evaluate(() => {
        const G = window.__game, T = G.GuardasDaTorre, S = G.Structures, M = T.daTorre[0].plan.mente, dec = M.decidir, seg = S.segBlocked;
        let dentro = false, visadas = 0, ms = 0;
        S.segBlocked = function (...a) { if (dentro) visadas++; return seg.apply(this, a); };
        M.decidir = function (...a) { const t0 = performance.now(); dentro = true; try { return dec.apply(this, a); } finally { dentro = false; ms += performance.now() - t0; } };
        const quadros = [];
        try {
          for (const e of T.daTorre) e.torre.lugares = null;
          window.QA.reset(S.heliSpot.x + 30, S.heliSpot.z + 30);
          const falta = () => T.daTorre.filter(e => !e.torre.lugares).length;
          for (let i = 0; i < 600 && falta(); i++) { visadas = 0; ms = 0; window.QA.tick(1); quadros.push([visadas, ms]); }
          /* o preço de cada posto inteiro, como o `decidir` fazia antes: um guarda por quadro */
          const inteiro = T.daTorre.map(e => { const L = e.torre.lugares, o = e.torre.olharBase; visadas = 0; dentro = true; T.planejar(e); dentro = false; e.torre.lugares = L; e.torre.olharBase = o; return visadas; });
          const v = quadros.map(q => q[0]), maior = Math.max(...v);
          return { falta: falta(), quadros: quadros.length, comConta: v.filter(x => x > 0).length, maior, msDoMaior: +quadros[v.indexOf(maior)][1].toFixed(1),
            msMaior: +Math.max(...quadros.map(q => q[1])).toFixed(1), inteiro, maisCaro: Math.max(...inteiro) };
        } finally { S.segBlocked = seg; M.decidir = dec; }
      });
      t.diagnostic(JSON.stringify(r));
      assert.ok(r.comConta >= 2 && r.maisCaro > 500, `cenário: ${JSON.stringify(r)}`);
      assert.equal(r.falta, 0, `${r.falta} guardas sem posto depois de ${r.quadros} quadros`);
      assert.ok(r.maior <= 0.75 * r.maisCaro, `${r.maior} visadas num quadro, contra ${r.maisCaro} do posto mais caro inteiro (${r.msDoMaior} ms)`);
    } finally { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); }
  });

  it('3 — com a torre no chão a fila do menu acaba, e quando ela volta os postos saem', async t => {
    await h.page.waitForFunction('!!window.__game && !!window.__game.GuardasDaTorre', { timeout: 120000 });
    await jogar();
    const r = await h.page.evaluate(() => {
      const { GuardasDaTorre: T, Structures: S } = window.__game, estado = S.city.getState, falta = () => T.daTorre.filter(e => !e.torre.lugares).length;
      for (const e of T.daTorre) e.torre.lugares = null;
      let caida, comEla;
      try { S.city.getState = () => 'destroyed'; caida = T.adiantar(); comEla = falta(); } finally { S.city.getState = estado; }
      const deVolta = T.adiantar();
      let n = 0; while (!T.adiantar(50) && n < 2000) n++;
      return { caida, comEla, total: T.daTorre.length, deVolta, falta: falta() };
    });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.comEla, r.total, 'planejou com a torre no chão');
    assert.equal(r.caida, true, 'a fila do menu continua chamando com a torre no chão');
    assert.equal(r.deVolta, false, 'cenário: nada a planejar quando ela voltou');
    assert.equal(r.falta, 0, `${r.falta} guardas sem posto depois que a torre voltou`);
  });
});
