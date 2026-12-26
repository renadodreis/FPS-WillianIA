/* ================================================================
   CADÊNCIA E APERTO GUARDADO (js/hitfeel-core.js, ligados no shootUpdate
   do game.js). O laço daqui é o do shootUpdate, linha a linha: a arma está
   pronta quando `t - lastShot >= 60/rpm`; o aperto da semiautomática entra
   no gatilho e sai quando ela fica pronta.
   Aceite da frente: a cadência medida bate com o número da arma a 30, 60, 72
   e 120 quadros (erro ≤ 1 %), nunca mais de 12 tiros em 1 s; o DMR apertado
   0,02 a 0,14 s antes da hora dispara 10 de 10 (5 de 10 sem guardar, a 60 FPS); um aperto,
   no máximo um tiro.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { importar } = require('./helpers/pve-mundo');

let H, A;
before(async () => {
  H = await importar('hitfeel-core.js');
  const THREE = await import('three');
  const { createWeapons } = await importar('weapons.js');
  ({ arsenal: A } = createWeapons({ camera: new THREE.PerspectiveCamera() }));
});
const arma = nome => { const w = A.find(a => a.name.startsWith(nome)); assert.ok(w, nome); return w; };

/* `apertos`: instantes em que o dedo aperta (semiautomática); `segura`: o
   dedo no gatilho o tempo todo (automática). Devolve os instantes dos tiros. */
function atirar(w, { fps, segundos, segura = false, apertos = [], acumula = true, guarda = true }) {
  const dt = 1 / fps, intervalo = 60 / w.rpm, G = H.criarGatilho();
  let lastShot = -9, k = 0;
  const tiros = [];
  for (let q = 1; q <= Math.round(segundos * fps); q++) {
    const t = q * dt;
    let clicou = false;
    while (k < apertos.length && apertos[k] <= t) { clicou = true; k++; }
    if (clicou) G.apertou(t);
    const quer = w.auto || segura ? segura : guarda ? G.quer(t, dt) : clicou;
    if (quer && t - lastShot >= intervalo) {
      G.gastou();
      lastShot = acumula ? H.proximoLastShot(lastShot, t, intervalo, dt) : t;
      tiros.push(t);
    }
  }
  return tiros;
}
const maisEmUmSegundo = tiros => {
  let m = 0;
  for (let i = 0, j = 0; i < tiros.length; i++) { while (tiros[i] - tiros[j] >= 1 - 1e-9) j++; m = Math.max(m, i - j + 1); }
  return m;
};

describe('cadência igual ao número da arma em qualquer FPS', () => {
  it('automáticas a 30, 45, 60, 72, 90 e 120 quadros: erro ≤ 1 %, nunca mais de 12 tiros em 1 s', () => {
    const linhas = {};
    for (const nome of ['FUZIL', 'PLASMA', 'ESCOPETA "RAJADA"']) {
      const w = arma(nome);
      linhas[nome] = {};
      for (const fps of [30, 45, 60, 72, 90, 120]) {
        const tiros = atirar(w, { fps, segundos: 20, segura: true });
        const rpm = (tiros.length - 1) / (tiros.at(-1) - tiros[0]) * 60;
        linhas[nome][fps] = Math.round(rpm);
        assert.ok(Math.abs(rpm - w.rpm) / w.rpm <= 0.01, `${nome} a ${fps} FPS: ${rpm.toFixed(1)} rpm contra ${w.rpm}`);
        assert.ok(maisEmUmSegundo(tiros) <= 12, `${nome} a ${fps} FPS: ${maisEmUmSegundo(tiros)} tiros em 1 s`);
      }
    }
  });
  it('sem o acumulador o fuzil a 60 FPS cai para 600 rpm (o defeito, medido aqui)', () => {
    const tiros = atirar(arma('FUZIL'), { fps: 60, segundos: 20, segura: true, acumula: false });
    assert.equal(Math.round((tiros.length - 1) / (tiros.at(-1) - tiros[0]) * 60), 600);
  });
});

describe('aperto guardado', () => {
  const cada = (passo, n, de = 0.5) => Array.from({ length: n }, (_, i) => de + i * passo);
  /* o jogador que aperta logo depois de ver o tiro sair, um pouco antes do fim
     do ciclo: hoje esse aperto some (no DMR, a 0,38 s de um ciclo de 0,40 s,
     7 de 10 disparavam). Guardado, sai no quadro em que a arma fica pronta. */
  function reativo(w, fps, cedo, n, guarda = true) {
    const dt = 1 / fps, intervalo = 60 / w.rpm, G = H.criarGatilho();
    let lastShot = -9, proximo = 0.5, apertos = 0, atraso = 0, apertouEm = 0;
    const tiros = [];
    for (let q = 1; q <= Math.round((n * intervalo + 3) * fps); q++) {
      const t = q * dt;
      let clicou = false;
      if (apertos < n && t >= proximo) { clicou = true; apertos++; proximo = Infinity; G.apertou(t); apertouEm = t; }
      if ((guarda ? G.quer(t, dt) : clicou) && t - lastShot >= intervalo) {
        G.gastou();
        atraso = Math.max(atraso, t - Math.max(apertouEm, lastShot + intervalo));   // desde que havia aperto E arma pronta
        lastShot = H.proximoLastShot(lastShot, t, intervalo, dt);
        tiros.push(t);
      }
      if (proximo === Infinity && (tiros.length >= apertos || G.quer(t, dt) === false)) proximo = (tiros.length ? tiros.at(-1) : t) + intervalo - cedo;
    }
    return { tiros: tiros.length, atraso };
  }
  it('aperto 0,02 a 0,14 s antes da hora: sai no quadro em que a arma fica pronta, 10 de 10', () => {
    for (const nome of ['DMR', 'SNIPER', 'ESCOPETA "TROVÃO"']) for (const fps of [30, 60, 72, 120]) for (const cedo of [0.02, 0.08, 0.14]) {
      const r = reativo(arma(nome), fps, cedo, 10);
      assert.equal(r.tiros, 10, `${nome} ${fps} FPS, ${cedo} s antes`);
      assert.ok(r.atraso <= 1 / fps + 1e-9, `${nome} ${fps} FPS: saiu ${r.atraso.toFixed(3)} s depois de pronta`);
    }
    // o defeito, medido no mesmo laço: sem guardar, a 60 FPS só metade desses apertos vira tiro
    assert.equal(reativo(arma('DMR'), 60, 0.02, 10, false).tiros, 5);
    // um tiro e um aperto 0,2 s antes da hora: passa da janela (0,15 s e o quadro) e some, como antes
    const dmr = arma('DMR'), ciclo = 60 / dmr.rpm;
    assert.equal(atirar(dmr, { fps: 60, segundos: 3, apertos: [0.5, 0.5 + ciclo - 0.2] }).length, 1);
    assert.equal(atirar(dmr, { fps: 60, segundos: 3, apertos: [0.5, 0.5 + ciclo - 0.1] }).length, 2);
  });
  it('um aperto é no máximo um tiro, e a cadência continua mandando', () => {
    for (const nome of ['DMR', 'SNIPER', 'ESCOPETA "TROVÃO"', 'FACA']) {
      const w = arma(nome);
      for (const fps of [30, 60, 72, 120]) {
        const apertos = cada(0.05, 60);   // 20 apertos por segundo: muito além da cadência
        const tiros = atirar(w, { fps, segundos: 4, apertos });
        assert.ok(tiros.length <= apertos.length);
        for (let i = 1; i < tiros.length; i++) assert.ok(tiros[i] - tiros[i - 1] >= 60 / w.rpm - 1 / fps - 1e-9, `${nome} ${fps}: ${tiros[i] - tiros[i - 1]}`);
        assert.ok(maisEmUmSegundo(tiros) <= Math.min(12, Math.ceil(w.rpm / 60) + 1));
        // um aperto solto, depois de tudo pronto: exatamente um tiro
        assert.equal(atirar(w, { fps, segundos: 3, apertos: [1] }).length, 1);
      }
    }
  });
  it('o aperto guardado morre em 0,15 s e no soltar()', () => {
    const G = H.criarGatilho();
    G.apertou(1);
    assert.equal(G.quer(1.15), true);
    assert.equal(G.quer(1.16), false);
    G.apertou(2); G.soltar();
    assert.equal(G.quer(2.01), false);
    G.apertou(3); G.gastou();
    assert.equal(G.quer(3.01), false);
  });
});

describe('papel de cada arma: queda com a distância', () => {
  /* tempo para matar 100 de vida com tudo no corpo (os chumbos todos): tiros
     que faltam depois do primeiro, vezes o ciclo */
  const ttk = (nome, d, vida = 100) => {
    const w = arma(nome), porTiro = H.danoNaDistancia(w, d) * w.pellets;
    return (Math.ceil(vida / porTiro) - 1) * 60 / w.rpm;
  };
  const melhor = d => ['FUZIL', 'ESCOPETA "TROVÃO"', 'DMR', 'PLASMA', 'SNIPER', 'ESCOPETA "RAJADA"']
    .map(n => [n, ttk(n, d)]).sort((a, b) => a[1] - b[1])[0][0];
  it('escopetas mandam até 12 m, fuzil e plasma de 15 a 45 m, DMR além de 60', () => {
    for (const d of [2, 5, 8, 12]) assert.match(melhor(d), /ESCOPETA/, `a ${d} m`);
    for (const d of [15, 25, 35, 45]) assert.match(melhor(d), /FUZIL|PLASMA/, `a ${d} m`);
    for (const d of [60, 80, 100, 150, 200]) assert.match(melhor(d), /DMR|SNIPER/, `a ${d} m`);
    assert.equal(ttk('ESCOPETA "TROVÃO"', 12), 0, 'a TROVÃO mata de um tiro até 12 m');
    assert.equal(H.danoNaDistancia(arma('DMR'), 200), arma('DMR').dmg);
    assert.equal(H.danoNaDistancia(arma('SNIPER'), 200), arma('SNIPER').dmg);
  });
  /* no BR: o servidor corta o tiro em 95 (os chumbos juntos, br-game.js agrega) e o colete
     absorve 70 % até acabar (armorAbsorb, a conta do servidor) */
  const ttkBR = (nome, d, colete) => {
    const w = arma(nome), x = Math.min(H.SHOT_DMG_CAP, H.danoNaDistancia(w, d) * w.pellets);
    let vida = 100, a = colete, n = 0;
    while (vida > 1e-6 && n < 99) { n++; const r = H.armorAbsorb(a, x); vida -= r.dmg; a = r.armor; }
    return (n - 1) * 60 / w.rpm;
  };
  const melhorBR = (d, c) => ['FUZIL', 'ESCOPETA "TROVÃO"', 'DMR', 'PLASMA', 'SNIPER', 'ESCOPETA "RAJADA"']
    .map(n => [n, ttkBR(n, d, c)]).sort((a, b) => a[1] - b[1])[0][0];
  it('no BR, com colete 0, 50 e 100, os papéis são os mesmos — dentro do teto de 95 por tiro', () => {
    for (const c of [0, 50, 100]) {
      for (const d of [2, 5, 8, 12]) assert.match(melhorBR(d, c), /ESCOPETA/, `colete ${c}, ${d} m`);
      for (const d of [15, 25, 35, 45]) assert.match(melhorBR(d, c), /FUZIL|PLASMA/, `colete ${c}, ${d} m`);
      for (const d of [60, 80, 100, 150, 200]) assert.match(melhorBR(d, c), /DMR|SNIPER/, `colete ${c}, ${d} m`);
    }
    // os tetos do servidor por jogador: nenhum tiro passa de 95, e nenhuma arma de 12/s e 520/s
    assert.equal(H.SHOT_DMG_CAP, 95); assert.equal(H.HITS_PER_S, 12); assert.equal(H.DMG_BUDGET_PER_S, 520);
    for (const w of A) if (!w.rocket && w.dmg) {
      assert.ok(w.rpm / 60 <= H.HITS_PER_S, w.name);
      assert.ok(Math.min(95, w.dmg * w.pellets) * w.rpm / 60 <= H.DMG_BUDGET_PER_S, `${w.name}: ${Math.min(95, w.dmg * w.pellets) * w.rpm / 60}/s`);
    }
  });
});

describe('foguetes da caixa da torre', () => {
  it('no solo a bazuca chega com 12 (pente + reserva); no BR o baú da torre dá 6 e a morte não solta mais que o teto', async () => {
    const W = await importar('weapons.js'), baz = arma('BAZUCA');
    assert.equal(baz.magSize + baz.reserveStart, W.FOGUETES_DA_CAIXA.solo);
    const fonte = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'server.js'), 'utf8');
    const torre = /torre: \[\{ type: 'weapon', rarity: 'lendário', weapon: 3, ammo: (\d+) \}/.exec(fonte);
    assert.ok(torre, 'o baú fixo da torre mudou de forma no server.js');
    assert.equal(+torre[1], W.FOGUETES_DA_CAIXA.br, 'o baú da torre no BR não dá o número da frente ARMAS');
    const jogo = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'game.js'), 'utf8');
    assert.match(jogo, /createStructures\(\{[^\n]*foguetesNaCaixa: FOGUETES_DA_CAIXA\.solo/, 'a caixa do terraço não recebe o número do arsenal: desenha os 5 de reserva');
    const teto = /const DROP_WEAPON_AMMO = \[([^\]]+)\]/.exec(fonte)[1].split(',').map(Number)[3];
    const lendario = +/\{ rarity: 'lendário', weapon: 3, ammo: (\d+) \}/.exec(fonte)[1];
    assert.ok(teto >= W.FOGUETES_DA_CAIXA.br + 2 * lendario && teto <= 2 * W.FOGUETES_DA_CAIXA.br, `teto do loot de morte ${teto}`);
  });
});
