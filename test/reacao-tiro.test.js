/* "CADÊ A FÍSICA" — o inimigo sente o tiro na parte em que a bala pegou, e cai no
   rumo dela assentando no chão que está debaixo dele (js/reacao.js, js/corpos.js).

   Âncora: os vértices que vão para a placa (helpers/inimigo-node.js), contra um
   GÊMEO que não levou o tiro, no mesmo quadro. O alvo (as esferas do tiro) não
   pode sair do lugar por causa da reação. Em Node, sem navegador. */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { criarPalco, folga } = require('./helpers/inimigo-node');
const { importar } = require('./helpers/pve-mundo');
const { criarSolo } = require('./helpers/solo-node');
const { morroReal, chaoSobre } = require('./helpers/morro-node');

const GENTE = { soldado: 0.8333, esqueleto: 1, zumbi: 1, robo: 1.16 };
const OSSO = { cabeca: 2, peito: 1, bracoE: 4, bracoD: 6, pernaE: 8, pernaD: 11 }, DT = 1 / 72;
const RUMO = [[0, -1], [0, 1], [1, 0], [-1, 0], [0.7, -0.7], [-0.7, 0.7]];
let P, T, VERBA;
before(async () => { P = await criarPalco(); T = P.THREE; VERBA = (await importar('reacao.js')).VERBA; });

const novo = (esp, o = {}) => { const c = P.por(esp, { escala: GENTE[esp], classe: P.CLASSE.SOLDADO, ...o }); if (o.x !== undefined) c.group.position.set(o.x, o.chao ? o.chao(o.x, o.z) : 0, o.z); for (let i = 0; i < 60; i++) c.quadro(DT); return c; };
const centro = (c, osso) => { const { v } = P.desenho(c, { ossos: o => o === osso }), m = new T.Vector3(); for (const p of v) m.add(p); return m.divideScalar(v.length); };
/* o ponto em que a bala entra: na pele do osso, do lado de onde ela vem */
const entrada = (c, osso, d) => centro(c, osso).addScaledVector(d, -0.03);
const gemeos = (esp, o) => { const a = novo(esp, o), b = novo(esp, o); b.fase = a.fase; b.t = a.t; return [a, b]; };

describe('cada parte atingida reage por si, no rumo da bala', () => {
  for (const esp of Object.keys(GENTE)) it(esp, t => {
    const linha = [], peso = esp === 'robo' ? 0.5 : 1;
    for (const parte of Object.keys(OSSO)) {
      let menor = 9;
      for (const [x, z] of RUMO) {
        const [a, b] = gemeos(esp), d = new T.Vector3(x, 0, z).normalize(), k = OSSO[parte]; let pico = 0, noRumo = 0;
        a.sentir(entrada(a, k, d), d, 26);
        for (let i = 0; i < 14; i++) { a.quadro(DT); b.quadro(DT); const m = centro(a, k).sub(centro(b, k)); if (m.length() > pico) { pico = m.length(); noRumo = m.dot(d); } }
        menor = Math.min(menor, pico);
        if (!parte.startsWith('perna')) assert.ok(noRumo > 0.6 * pico, `${parte}, bala para (${x}, ${z}): andou ${(pico * 100).toFixed(1)} cm, só ${(noRumo * 100).toFixed(1)} no rumo dela`);
        for (let i = 0; i < 60; i++) { a.quadro(DT); b.quadro(DT); }
        assert.ok(centro(a, k).distanceTo(centro(b, k)) < 0.004, `${parte}: não voltou à pose em 1 s`);
      }
      linha.push(`${parte} ${(menor * 100).toFixed(1)}`);
      const min = { cabeca: 0.045, peito: 0.025, bracoE: 0.09, bracoD: 0.09, pernaE: 0.02, pernaD: 0.02 }[parte] * peso;
      assert.ok(menor > min, `${parte}: um tiro de fuzil mexe só ${(menor * 100).toFixed(1)} cm`);
    }
    t.diagnostic(`${esp}, um tiro de fuzil, cm (pior rumo): ${linha.join(' · ')}`);
  });

  it('perna atingida: o quadril desce e o pé não sai do lugar', () => {
    const [a, b] = gemeos('soldado'), d = new T.Vector3(0, 0, -1); a.sentir(entrada(a, 8, d), d, 26);
    let desceu = 0, pe = 0; for (let i = 0; i < 20; i++) { a.quadro(DT); b.quadro(DT); desceu = Math.max(desceu, centro(b, 0).y - centro(a, 0).y); for (const o of [9, 12]) pe = Math.max(pe, centro(a, o).distanceTo(centro(b, o))); }
    assert.ok(desceu > 0.025, `quadril desceu ${(desceu * 100).toFixed(1)} cm`); assert.ok(pe < 0.002, `o pé andou ${(pe * 100).toFixed(1)} cm`);
  });
});

describe('o alvo não se mexe enquanto ele vive', () => {
  for (const esp of Object.keys(GENTE)) it(`${esp}: uma rajada na cabeça não tira a cabeça de baixo da mira`, t => {
    const [a, b] = gemeos(esp), d = new T.Vector3(0, 0, -1); let alvo = 0, solta = 0, fura = 0;
    for (let i = 0; i < 72; i++) {
      if (i % 6 === 0) a.sentir(entrada(a, 2, d), d, 45);
      a.quadro(DT); b.quadro(DT);
      const A = a.esferas(), B = b.esferas(); A.forEach((s, k) => { alvo = Math.max(alvo, s.c.distanceTo(B[k].c)); });
      solta = Math.max(solta, centro(a, 2).distanceTo(centro(b, 2)));
      a.esferas().forEach((s, k) => { alvo = Math.max(alvo, s.c.distanceTo(b.esferas()[k].c)); });       // e depois de desenhado
      if (i % 6 === 4) fura = Math.max(fura, folga(P.desenho(a, { ossos: o => o === 2 }).tri, A.filter(s => s.part === 'head'), Math.PI / 2 * 0).fura);
    }
    t.diagnostic(`${esp}: esferas andam ${(alvo * 100).toFixed(1)} cm, a cabeça desenhada até ${(solta * 100).toFixed(1)} cm; ${(fura * 100).toFixed(0)} % dela fora da esfera, de frente`);
    assert.ok(alvo < 1e-6, `o alvo andou ${(alvo * 100).toFixed(1)} cm`);
    assert.ok(solta < 0.2 * GENTE[esp], `a cabeça desenhada saiu ${(solta * 100).toFixed(1)} cm de cima do alvo`);
    assert.ok(fura < 0.1, `${(fura * 100).toFixed(0)} % da cabeça desenhada, de frente, não acerta`);
  });
});

/* deitado: para onde foi o corpo, e o vão entre os vértices e o chão */
function queda(esp, parte, x, z, o = {}) {
  const c = novo(esp, o), d = new T.Vector3(x, 0, z).normalize(), p0 = c.group.position.clone();
  if (parte) c.sentir(entrada(c, OSSO[parte], d), d, 60); else c.sentir(c.group.position, d, 100);
  c.morrer(d.x, d.z); for (let i = 0; i < 130; i++) c.quadro(DT);
  const { v } = P.desenho(c), chao = o.chao || (() => 0), m = new T.Vector3(); let fundo = 0, alto = 0; const porOsso = {};
  for (const p of v) { const h = p.y - chao(p.x, p.z); fundo = Math.min(fundo, h); if (p.osso === 2) alto = Math.max(alto, h); m.add(p); porOsso[p.osso] = Math.min(porOsso[p.osso] ?? 9, h); }
  m.divideScalar(v.length).sub(p0); m.y = 0;
  return { c, erro: m.angleTo(d) * 180 / Math.PI, longe: m.length(), fundo, alto, tronco: porOsso[1], cabeca: porOsso[2] };
}

describe('cai no rumo da bala', () => {
  for (const esp of ['soldado', 'zumbi', 'robo']) it(esp, t => {
    let pior = 0; for (const parte of [...Object.keys(OSSO), null]) for (const [x, z] of RUMO) {
      const q = queda(esp, parte, x, z); pior = Math.max(pior, q.erro);
      assert.ok(q.erro < (parte && parte.startsWith('perna') ? 45 : 25), `${parte}, bala para (${x}, ${z}): caiu a ${q.erro.toFixed(0)}° dela`);
      assert.ok(q.alto < 0.75 * GENTE[esp] && q.longe > 0.4, `${parte} (${x}, ${z}): não deitou (cabeça a ${q.alto.toFixed(2)} m)`);
      assert.ok(q.fundo > -0.14, `${parte} (${x}, ${z}): ${(-q.fundo * 100).toFixed(0)} cm dentro do chão`);
    }
    t.diagnostic(`${esp}: pior desvio ${pior.toFixed(0)}°`);
  });

  it('cada parte cai de um jeito: no meio do tombo as poses não se parecem', () => {
    const meio = parte => { const c = novo('soldado'), d = new T.Vector3(0, 0, -1); c.sentir(entrada(c, OSSO[parte], d), d, 60); c.morrer(0, -1); for (let i = 0; i < 25; i++) c.quadro(DT); return [0, 2, 4, 8].map(o => centro(c, o)); };
    const L = ['cabeca', 'peito', 'bracoE', 'pernaE'].map(meio);
    for (let i = 0; i < 4; i++) for (let k = i + 1; k < 4; k++) { const d = Math.max(...L[i].map((p, j) => p.distanceTo(L[k][j]))); assert.ok(d > 0.12, `quedas ${i} e ${k} a ${(d * 100).toFixed(0)} cm uma da outra`); }
  });

  it('nenhum membro se solta de quem cai inteiro: cotovelo, joelho e pescoço no lugar em toda a queda', () => {
    for (const esp of ['soldado', 'zumbi', 'robo']) for (const parte of Object.keys(OSSO)) for (const z of [-1, 1]) {
      const c = novo(esp), d = new T.Vector3(0, 0, z), M = c.md; c.sentir(entrada(c, OSSO[parte], d), d, 60); c.morrer(0, z);
      for (let i = 0; i < 70; i++) {
        c.quadro(DT); P.desenho(c);
        for (const [a, b, l] of [[3, 4, M.braco], [5, 6, M.braco], [7, 8, M.coxa], [10, 11, M.coxa], [8, 9, M.canela], [11, 12, M.canela]]) {
          const e = new T.Vector3(0, -l, 0).applyMatrix4(c.ossos[a]).distanceTo(new T.Vector3().setFromMatrixPosition(c.ossos[b]));
          assert.ok(e < 0.02, `${esp}, tiro em ${parte}, quadro ${i}: osso ${b} a ${(e * 100).toFixed(0)} cm do ${a}`);
        }
      }
    }
  });

  /* a cabeça de quem tomba bate no chão a uns 9 m/s: 12 cm por quadro já é a queda */
  it('da morte ao chão nada pula: a arma e as mãos saem de onde estavam', t => {
    for (const esp of Object.keys(GENTE)) for (const mira of [0, 1]) {
      const c = novo(esp), d = new T.Vector3(0, 0, -1); c.pose.mira = mira; for (let i = 0; i < 60; i++) c.quadro(DT);
      const pos = () => Array.from({ length: 14 }, (_, o) => o).filter(o => o !== 13 || esp === 'soldado' || esp === 'robo').map(o => centro(c, o));
      let A = pos(), pior = 0; c.sentir(entrada(c, 1, d), d, 26); c.morrer(0, -1);
      for (let i = 0; i < 90; i++) { c.quadro(DT); const B = pos(); B.forEach((p, k) => { pior = Math.max(pior, p.distanceTo(A[k])); }); A = B; }
      t.diagnostic(`${esp}, mira ${mira}: ${(pior * 100).toFixed(1)} cm num quadro`); assert.ok(pior < 0.16, `${esp}: uma peça pulou ${(pior * 100).toFixed(0)} cm num quadro de 1/72 s`);
    }
  });

  it('esqueleto: a parte em que a bala pegou voa mais longe que as outras', () => {
    const voo = parte => { const c = novo('esqueleto'), d = new T.Vector3(0, 0, -1); c.sentir(entrada(c, 2, d).setY(parte === 2 ? centro(c, 2).y : centro(c, 8).y), d, 60); c.morrer(0, -1); for (let i = 0; i < 100; i++) c.quadro(DT); return -centro(c, 2).z; };
    const cab = voo(2), outra = voo(8); assert.ok(cab > outra + 0.5, `crânio: ${cab.toFixed(2)} m com tiro nele, ${outra.toFixed(2)} m com tiro na perna`);
  });
});

describe('assenta no chão desenhado, também em ladeira', () => {
  for (const esp of Object.keys(GENTE)) it(esp, t => {
    const chao = (x, z) => 0.4 * z + 0.12 * Math.sin(x * 0.9); let fundo = 0, vao = 0;
    for (const [x, z] of RUMO) { const q = queda(esp, 'peito', x, z, { chao, x: 3, z: 5 }); fundo = Math.min(fundo, q.fundo); vao = Math.max(vao, q.tronco, q.cabeca); }
    t.diagnostic(`${esp}, ladeira de 21,8°: ${(-fundo * 100).toFixed(0)} cm dentro do chão, tronco ou cabeça a até ${(vao * 100).toFixed(0)} cm dele`);
    assert.ok(fundo > -0.16, `${(-fundo * 100).toFixed(0)} cm dentro da ladeira`);
    assert.ok(vao < 0.3, `tronco ou cabeça a ${(vao * 100).toFixed(0)} cm do chão`);
  });
});

/* na escada da mansão os corpos ficavam em pé de cabeça para baixo, com os pés a 1,7 m do piso: o
   vão ao lado dela, lido a metro e meio, virava uma ladeira de 60°. `voa` é o vértice desenhado
   mais alto acima do piso que o segura (o debaixo dele ou o debaixo dos pés, o que for mais alto).
   O fuzil fica de fora: largado em cima da mureta, está no lugar */
describe('na beira, na escada e junto da mureta ninguém fica atravessado', () => {
  const voa = (c, chao, py) => Math.max(...P.desenho(c, { ossos: o => o !== 13 }).v.map(p => p.y - Math.max(chao(p.x, p.z), py)));
  /* o peito tem piso embaixo dele: nem no ar, para lá da beira, nem dentro da mureta */
  const peito = (c, piso) => { const { v } = P.desenho(c, { ossos: o => o === 1 }), m = new T.Vector3(); for (const p of v) m.add(p); m.divideScalar(v.length); return m.y - piso(m.x, m.z); };
  function cai(chao, x, z, py, a, esp = 'soldado') {
    const c = P.por(esp, { escala: GENTE[esp], classe: P.CLASSE.SOLDADO, yaw: a * 1.7, chao }), d = new T.Vector3(Math.sin(a), 0, Math.cos(a)); c.group.position.set(x, py, z); for (let i = 0; i < 4; i++) c.quadro(DT);
    c.sentir(new T.Vector3(x, py + 1.1, z), d, 60); c.morrer(d.x, d.z); for (let i = 0; i < 130; i++) c.quadro(DT);
    return c;
  }
  const lance = (x, z) => -0.65 * z;      // o braço que passa da beira do lance se mede contra o lance
  const LUGARES = { 'beira de laje': [(x, z) => (z > 0.5 ? -3 : 0)], 'mureta na frente': [(x, z) => (z > 0.4 && z < 0.6 ? 0.9 : 0)], 'lance de escada estreito': [(x, z) => (Math.abs(x) < 0.6 ? lance(x, z) : -3), lance], patamar: [(x, z) => (z > 0.3 ? Math.max(lance(x, z - 0.3), -3) : Math.abs(x) < 1.2 ? 0 : 0.9)] };
  for (const [nome, [chao, piso = chao]] of Object.entries(LUGARES)) it(nome, () => {
    for (const esp of ['soldado', 'robo']) for (let k = 0; k < 8; k++) {
      const tomba = (onde, contra) => { const c = cai(onde, 0, 0, 0, k * Math.PI / 4, esp); return [voa(c, contra, 0), peito(c, onde)]; }, [alto, sobre] = tomba(chao, piso), plano = () => 0, [liso, normal] = tomba(plano, plano);      // o mesmo tombo no chão liso
      assert.ok(alto < liso + 0.35, `${esp}, bala a ${k * 45}°: ${alto.toFixed(2)} m acima do piso; no chão liso, ${liso.toFixed(2)}`);
      assert.ok(Math.abs(sobre - normal) < 0.35, `${esp}, bala a ${k * 45}°: o peito a ${sobre.toFixed(2)} m do piso debaixo dele; no chão liso, ${normal.toFixed(2)}`);
    }
  });
  it('na escada da mansão e nas outras do morro, de verdade', async t => {
    const M = await morroReal(), g = chaoSobre(M.heightAt, M.pisos), { nos, arestas } = M.morro.caminhos, altos = [];
    for (const [a, b] of arestas) {
      const A = nos[a], B = nos[b], x = (A.x + B.x) / 2, z = (A.z + B.z) / 2, y = (A.y + B.y) / 2, py = g(x, z, y + 0.3); if (Math.abs(A.y - B.y) < 0.8 || Math.abs(py - y) > 0.6) continue;      // só os lances
      for (let k = 0; k < 8; k++) altos.push(voa(cai((u, w) => g(u, w, py + 0.3), x, z, py, k * Math.PI / 4), (u, w) => g(u, w, py + 0.3), py));
    }
    const ruins = altos.filter(v => v > 0.95).length; t.diagnostic(`${altos.length} mortes em lances: a mais de 0,95 m do piso ${ruins}, a pior ${Math.max(...altos).toFixed(2)} m`);
    assert.ok(altos.length > 300, `cenário: ${altos.length} mortes`); assert.equal(ruins, 0, `${ruins} de ${altos.length} corpos atravessados`);
  });
});

describe('tem teto de custo', () => {
  it('vinte atingidos no mesmo quadro: só VERBA deles recebem a reação', () => {
    const L = Array.from({ length: 20 }, (_, i) => { const c = novo('soldado'); c.group.position.set((i % 5) - 2, 0, -Math.floor(i / 5)); return c; });
    for (const k in P.C.especies) for (const o of P.C.especies[k].lista) { o.group.visible = L.includes(o); if (o.morte >= 0) o.morte = 1e3; }
    for (const c of L) { c.sentir(null, new T.Vector3(0, 0, -1), 60); c.quadro(DT); }
    P.cam.position.set(0, 1.6, 9); P.cam.lookAt(0, 1, 0); P.cam.updateMatrixWorld(); P.C.raiz.update(P.cam);
    assert.equal(L.filter(c => c.sente).length, VERBA);
  });
  /* aconteceu com um instrumento de medida: pediu as esferas de cada morto, e as fotos da luta
     mostraram um "guarda parado de costas" que era um deles, em pé onde tinha caído */
  it('quem pede o alvo de um corpo caído não o põe de pé', () => {
    for (const esp of Object.keys(GENTE)) {
      const c = novo(esp), alto = () => Math.max(...P.desenho(c, { ossos: o => o !== 13 }).v.map(p => p.y));
      c.morrer(0, -1); for (let i = 0; i < 130; i++) { c.quadro(DT); P.desenho(c); }
      const antes = alto(), alvo = c.esferas().map(s => s.c.y); c.quadro(DT); const depois = alto();
      assert.ok(antes < 0.9 && Math.abs(depois - antes) < 0.01, `${esp}: o ponto mais alto do morto foi de ${antes.toFixed(2)} para ${depois.toFixed(2)} m`);
      assert.ok(Math.max(...alvo) < 0.9, `${esp}: o alvo do morto está a ${Math.max(...alvo).toFixed(2)} m do chão`);
    }
  });
  it('corpo assentado não refaz a conta nem consulta o chão', () => {
    let n = 0; const chao = (x, z) => { n++; return 0.3 * z; }, c = novo('soldado', { chao, x: 0, z: 0 }), d = new T.Vector3(0, 0, 1);
    c.sentir(entrada(c, 1, d), d, 60); c.morrer(0, 1); n = 0; c.quadro(DT); P.desenho(c); assert.ok(n > 0 && n < 40, `${n} consultas num quadro de queda`);
    for (let i = 0; i < 130; i++) { c.quadro(DT); P.desenho(c); } n = 0; for (let i = 0; i < 60; i++) { c.quadro(DT); P.desenho(c); } assert.equal(n, 0);
  });
});

describe('o tiro do jogo chega à parte certa', () => {
  it('soldado, esqueleto e zumbi: cabeça, perna e granada', async () => {
    const W = await criarSolo(), d = new T.Vector3(0, 0, -1), L = [W.Enemies.list.find(e => !e.heavy), W.Skeletons.list[0], W.Night.list.find(z => !z.ghost)];
    for (const e of L) {
      assert.ok(e && e.corpo, 'faltou um bicho'); e.alive = e.enabled = true; e.health = e.hp = 500; const bola = i => e.corpo.esferas()[i].c.clone();
      e.damage(20, bola(0), d, true); assert.equal(e.corpo.dor.parte, 'cabeca');
      e.damage(20, bola(5), d, false); assert.equal(e.corpo.dor.parte, 'pernaE');
      e.damage(20, e.group.position, d, false); assert.equal(e.corpo.dor.parte, 'tudo');     // js/grenades.js passa a posição do bicho
      e.damage(9000, bola(0), d, true); assert.equal(e.corpo.tombo.agacha, 0.26, 'não caiu como quem levou na cabeça');
    }
  });
});
