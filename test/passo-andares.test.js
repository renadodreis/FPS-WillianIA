/* ================================================================
   O PASSO DO INIMIGO ONDE HÁ ANDAR (js/passo.js): escada, laje e beirada.

   Nenhum teste de inimigo tinha chão com andar em cima de andar, e três defeitos
   moravam aí: o soldado parava no pé da escada da Torre (1 de 37 pontos em 300 s,
   porque o bloqueio debaixo dos degraus parece parede), dava como alcançado um
   ponto dois andares acima, e atravessava a beirada atrás do alvo.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { mundoReal, comEstruturas, importar } = require('./helpers/pve-mundo');

const DT = 1 / 60, CORPO = { r: 0.42, h: 1.9, giro: 6 };

/* a escada da Torre Nexus: os pontos de passagem de todos os lances, com o piso de verdade */
async function torre() {
  const { t, mundo, paredes } = await mundoReal(424242), S = await comEstruturas(paredes), N = mundo.cidade.nexus, I = N.info, { cx, cz, gy } = mundo.cidade;
  t.platforms.length = 0; for (const op of N.ops) if (op.plataforma) t.platforms.push(op.plataforma);
  const M = await importar('passo.js'), P = M.criarPasso({ Structures: S, obstaclesNear: () => [], heightAt: t.heightAt, groundAt: t.groundAt, WATER_LEVEL: t.WATER_LEVEL });
  const xA = cx + (I.xA0 + I.xA1) / 2, xB = cx + (I.xB0 + I.xB1) / 2, zB = cz + I.zBot, zM = cz + I.zMid, sobe = [];
  for (let k = 1; k <= 9; k++) sobe.push({ x: xA, z: zB + 0.7 }, { x: xA, z: zM - 0.8, trilho: 1 }, { x: xB, z: zM - 0.8, trilho: 1 }, { x: xB, z: zB + 0.8, trilho: 1 });
  sobe.push({ x: cx + 4, z: cz - 3 });
  const desce = sobe.slice(0, -1).reverse().map((q, k) => ({ ...q, trilho: k % 4 !== 0 })); desce.push({ x: cx + 2, z: cz + 2 });
  return { t, S, P, M, I, sobe, desce, inicio: { x: cx + 2, y: I.lobbyY, z: cz + 2 }, topo: gy + 9 * I.fh };
}
function seguir(A, c, p, rota, vel, teto = 200) {
  const r = { feitos: 0, salto: 0, fora: 0, preso: 0, s: 0 }; let y = p.y;
  for (; r.s < teto && r.feitos < rota.length; r.s += DT) {
    const q = rota[r.feitos]; A.P.andar(c, p, q, vel, DT, { ...CORPO, chega: 0.45, trilho: !!q.trilho });
    r.salto = Math.max(r.salto, Math.abs(p.y - y)); y = p.y; r.preso += c.preso;
    if (Math.abs(A.t.groundAt(p.x, p.z, p.y + 0.1) - p.y) > 0.25) r.fora++;
    if (c.chegou) r.feitos++;
  }
  return r;
}
/* laje de 6 x 6 a `alto` m do chão, sem mureta; ou a forma que se pedir, com o relevo que se pedir debaixo */
async function laje(alto, tem = (x, z) => Math.abs(x) <= 3 && Math.abs(z) <= 3, relevo = () => 0) {
  const S = await comEstruturas([]), M = await importar('passo.js'), chao = (x, z, y = 999) => (tem(x, z) && y >= alto - 0.65 ? alto : relevo(x, z));
  return { P: M.criarPasso({ Structures: S, obstaclesNear: () => [], heightAt: relevo, groundAt: chao, WATER_LEVEL: -50 }), c: M.novoPasso(), p: { x: 0, y: alto, z: 0 } };
}

describe('Passo onde há andar', () => {
  for (const vel of [1.9, 2.6, 4.2]) it(`sobe e desce a Torre inteira a ${vel} m/s, com os pés no degrau`, async t => {
    const A = await torre(), c = A.M.novoPasso(), p = { ...A.inicio }, cima = seguir(A, c, p, A.sobe, vel), yTopo = p.y, baixo = seguir(A, c, p, A.desce, vel);
    t.diagnostic(JSON.stringify({ cima, baixo }));
    assert.equal(cima.feitos, A.sobe.length, `subiu ${cima.feitos} de ${A.sobe.length} pontos em ${cima.s.toFixed(0)} s`);
    assert.ok(Math.abs(yTopo - A.topo) < 0.3, `parou a ${yTopo.toFixed(1)} m; o 9º andar é ${A.topo.toFixed(1)}`);
    assert.equal(baixo.feitos, A.desce.length, `desceu ${baixo.feitos} de ${A.desce.length}`);
    for (const r of [cima, baixo]) { assert.equal(r.fora, 0, `${r.fora} quadros fora do piso`); assert.ok(r.salto < 0.09, `salto de ${(r.salto * 100).toFixed(1)} cm num quadro`); assert.equal(r.preso, 0, 'disse que não passa na escada em que passou'); }
  });

  /* no lance ele vai em linha reta, sem desvio nem busca. O chefe da favela, derrubado da
     escada pelo jogador, empurrava a parede dela para sempre: ninguém lhe dizia que dali não se sobe */
  it('derrubado do lance, ou segurado nele, ele diz que está preso; subindo, nunca', async () => {
    const lance = { x0: 0, x1: 6, z0: -0.7, z1: 0.7 }, noLance = (x, z) => x > lance.x0 && x < lance.x1 && Math.abs(z) < 0.7, sobe = x => x * 0.55;
    const paredes = []; for (let x = 2; x < 6; x += 0.5) paredes.push({ x0: x, x1: x + 0.5, z0: -0.7, z1: 0.7, y0: 0, y1: sobe(x) - 0.5 });      // o vão tapado debaixo dos degraus
    const S = await comEstruturas(paredes), M = await importar('passo.js'), chao = (x, z, y = 99) => (x >= 6 ? 3.3 : noLance(x, z) && y > sobe(x) - 0.65 ? sobe(x) : 0);
    const P = M.criarPasso({ Structures: S, obstaclesNear: () => [], heightAt: () => 0, groundAt: chao, WATER_LEVEL: -50 }), topo = { x: 5.9, y: 3.3, z: 0 };
    const anda = (p, seg, op = {}, cada = null) => { const c = M.novoPasso(); let em = null; for (let i = 0; i < seg * 60; i++) { P.andar(c, p, topo, 3.8, DT, { ...CORPO, chega: 0.1, trilho: true, ...op }); if (c.preso && em === null) em = i / 60; if (cada) cada(i / 60); } return em; };
    const livre = { x: 0.3, y: 0.1, z: 0 }; assert.equal(anda(livre, 5), null, 'preso num lance livre'); assert.ok(livre.y > 3.1, `parou a ${livre.y.toFixed(1)} m de altura`);
    const caiu = { x: 4.6, y: 0, z: 1.2 }, em = anda(caiu, 5); assert.ok(em !== null && em < 1, `ao pé da parede da escada ${em === null ? 'nunca avisou, em 5 s' : `avisou em ${em.toFixed(1)} s`}: (${caiu.x.toFixed(1)}; ${caiu.y.toFixed(1)}; ${caiu.z.toFixed(1)})`);
    const barra = { x: 3, y: sobe(3), z: 0 }, segura = anda({ x: 0.3, y: 0.1, z: 0 }, 6, { evita: barra }); assert.ok(segura !== null && segura < 4, `com o jogador no meio do lance ${segura === null ? 'nunca avisou, em 6 s' : `avisou em ${segura.toFixed(1)} s`}`);
  });

  /* quem segue uma rota de nós corta a quina com esta pergunta. O chefe da favela a fazia com um
     raio: ele passa na diagonal pela porta da sacada, o corpo não, e ele ficava 9 s do outro lado */
  it('a reta do corpo: porta de frente sim, na diagonal não; sobe rampa, não sobe muro nem pula da laje', async () => {
    const parede = (z0, z1) => ({ x0: 0, x1: 0.25, z0, z1, y0: 0, y1: 3 }), S = await comEstruturas([parede(-9, -1.2), parede(1.2, 9)]), M = await importar('passo.js'), THREE = await import('three');
    const chao = (x, z, y = 99) => (z > 20 && y >= 2.35 ? 3 : z > 10 && z <= 20 ? Math.min(3, (z - 10) * (x > 5 ? 2 : 0.5)) : 0);      // rampa de z 10 a 16 (a 63° para lá de x = 5), e laje de z 20 em diante
    const arvore = { x: -6, z: 0, r: 0.3 }, P = M.criarPasso({ Structures: S, obstaclesNear: () => [arvore], heightAt: () => 0, groundAt: chao, WATER_LEVEL: -50 }), p = (x, z, y = 0) => ({ x, y, z });
    assert.ok(P.reto(p(-3, 0), p(3, 0)), 'de frente para a porta'); assert.ok(P.reto(p(-3, 0.7), p(3, -0.7)));
    const a = p(-1, 4.2), b = p(1.25, -4.2); assert.ok(!S.segBlocked(new THREE.Vector3(a.x, 0.5, a.z), new THREE.Vector3(b.x, 0.5, b.z)), 'o raio tem de passar: senão o caso não mede nada'); assert.ok(!P.reto(a, b), 'na diagonal o corpo não passa');
    assert.ok(P.reto(p(2, 9), p(2, 15, 2.5)) && P.reto(p(2, 15, 2.5), p(2, 9)), 'rampa, nos dois sentidos'); assert.ok(!P.reto(p(8, 9), p(8, 11.4, 2.8)), 'barranco de 63°');
    assert.ok(!P.reto(p(2, 25, 3), p(2, 25 - 12, 0)) && !P.reto(p(2, 25, 3), p(2, 19)), 'da laje ao chão'); assert.ok(!P.reto(p(-9, 0), p(-3, 0)), 'tronco no meio'); assert.ok(P.reto(p(-9, 2), p(-3, 2)));
  });

  it('um ponto em outro andar não conta como alcançado: ele avisa e fica parado', async () => {
    const S = await comEstruturas([]), M = await importar('passo.js'), P = M.criarPasso({ Structures: S, obstaclesNear: () => [], heightAt: () => 0, WATER_LEVEL: -50 });
    for (const y of [3.3, 6.6, -3.3]) {
      const c = M.novoPasso(), p = { x: 0, y: 0, z: 0 }; let chegou = 0, preso = 0, depois = 0;
      for (let i = 0; i < 6 * 60; i++) { const x = p.x, z = p.z; P.andar(c, p, { x: 4, y, z: 0 }, 2.6, DT, CORPO); chegou += c.chegou; preso += c.preso; if (i > 180) depois += Math.hypot(p.x - x, p.z - z); }
      assert.equal(chegou, 0, `deu como alcançado um ponto ${y} m acima`);
      assert.ok(preso > 100, 'não avisou que daqui não se chega');
      assert.ok(depois < 0.05, `ficou andando em volta: ${depois.toFixed(2)} m em 3 s`);
    }
    const c = M.novoPasso(), p = { x: 0, y: 0, z: 0 }; let chegou = -1;
    for (let i = 0; i < 300 && chegou < 0; i++) { P.andar(c, p, { x: 4, y: 0.6, z: 0 }, 2.6, DT, CORPO); if (c.chegou) chegou = i; }
    assert.ok(chegou > 0, 'o ponto do mesmo andar, com degrau de 0,6 m, tem de contar');
  });

  /* casa e viela do morro têm o piso cheio por cima da encosta: ele parava no meio da sala.
     E o contrário continua valendo, na terra o mesmo barranco segura */
  it('a encosta escondida debaixo do piso não segura quem anda em cima dele', async () => {
    const encosta = x => 3.9 - 1.8 * Math.max(0, 3 - x);                                   // 61°, e a 10 cm do piso no alto
    for (const vel of [1.9, 2.6, 4.2]) for (const [de, piso] of [[-4, true], [0, false]]) {
      const A = await laje(4, () => piso, encosta); A.p.x = de; if (!piso) A.p.y = encosta(de);
      for (let i = 0; i < 12 * 60; i++) A.P.andar(A.c, A.p, { x: 8, y: piso ? 4 : 3.9, z: 0 }, vel, DT, CORPO);
      if (piso) assert.ok(A.p.x > 7, `a ${vel} m/s parou em x ${A.p.x.toFixed(2)}, em cima do piso`); else assert.ok(A.p.x < 1.5, `a ${vel} m/s escalou o barranco até x ${A.p.x.toFixed(2)}`);
    }
  });

  for (const alto of [1.5, 2.4, 3, 6]) it(`laje a ${alto} m: atrás do alvo ou empurrado, não cai da beirada`, async () => {
    for (const [x, z] of [[9, 0], [0, -9], [7, 7], [3.4, 0]]) {
      const A = await laje(alto); let baixo = Infinity;
      const outro = { alive: true, group: { position: { x: 0, y: alto, z: 0 } } };          // um colega que empurra por trás
      for (let i = 0; i < 12 * 60; i++) {
        A.P.andar(A.c, A.p, { x, y: alto, z }, 4.2, DT, { ...CORPO, queda: 1.2, vizinhos: [outro] });
        outro.group.position.x = A.p.x - Math.sign(x) * 0.5; outro.group.position.z = A.p.z - Math.sign(z) * 0.5; baixo = Math.min(baixo, A.p.y);
      }
      assert.ok(baixo > alto - 0.05, `foi parar a ${baixo.toFixed(1)} m de altura correndo para (${x}, ${z})`);
      assert.ok(Math.hypot(A.p.x, A.p.z) > 2, `nem chegou perto da beirada: (${A.p.x.toFixed(1)}, ${A.p.z.toFixed(1)})`);
    }
  });

  it('na laje, anda até onde o piso deixa e volta ao meio', async () => {
    const A = await laje(3);
    for (const [x, z] of [[2.5, 2.5], [-2.5, 2.5], [-2.5, -2.5], [0, 0]]) {
      let chegou = -1; for (let i = 0; i < 6 * 60 && chegou < 0; i++) { A.P.andar(A.c, A.p, { x, y: 3, z }, 1.9, DT, { ...CORPO, queda: 1.2 }); if (A.c.chegou) chegou = i; }
      assert.ok(chegou > 0, `não chegou a (${x}, ${z}): (${A.p.x.toFixed(1)}, ${A.p.z.toFixed(1)})`);
    }
  });

  it('laje em U: vai de uma ponta à outra pelo piso, e não pelo vão', async () => {
    const A = await laje(3, (x, z) => (Math.abs(x) >= 4 && Math.abs(x) <= 7 && z >= 0 && z <= 12) || (Math.abs(x) <= 7 && z >= -3 && z <= 0)); A.p.x = -5.5; A.p.z = 11;
    let chegou = -1, baixo = Infinity;
    for (let i = 0; i < 60 * 60 && chegou < 0; i++) { A.P.andar(A.c, A.p, { x: 5.5, y: 3, z: 11 }, 2.6, DT, { ...CORPO, queda: 1.2 }); baixo = Math.min(baixo, A.p.y); if (A.c.chegou) chegou = i / 60; }
    assert.ok(baixo > 2.95, `caiu no vão: ${baixo.toFixed(1)} m`);
    assert.ok(chegou > 0, `ficou em (${A.p.x.toFixed(1)}, ${A.p.z.toFixed(1)})`);
  });
});
