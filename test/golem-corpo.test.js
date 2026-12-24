/* ================================================================
   O CORPO DO GOLEM (js/golem.js sobre js/corpos.js), lido do que vai para a
   placa. A régua do tiro é o golem ANTIGO: as mesmas caixas e as mesmas quatro
   esferas, refeitas aqui, medidas com a mesma conta — o novo tem de acertar
   igual ou melhor.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { criarPalco, folga } = require('./helpers/inimigo-node');
const { importar } = require('./helpers/pve-mundo');

const PES = [9, 12], RAIO = 30, OMEGA = 0.055;    // a ronda de br-game.js
const morro = (x, z) => 0.8 * Math.sin(x * 0.12) + 0.6 * Math.sin(z * 0.15);

/* o golem de antes: as caixas e o núcleo, com as esferas dele. Olhava para -Z */
function antigo(THREE) {
  const tri = [], cx = (w, h, d, x, y, z) => poe(new THREE.BoxGeometry(w, h, d), x, y, z), poe = (forma, x, y, z) => {
    const g = forma.toNonIndexed().attributes.position;
    for (let i = 0; i < g.count; i += 3) tri.push([0, 1, 2].map(k => ({ x: g.getX(i + k) + x, y: g.getY(i + k) + y, z: g.getZ(i + k) + z })));
  };
  for (const s of [-1, 1]) { cx(0.9, 2.1, 1.1, s * 0.7, 1.05, 0); cx(0.8, 2.6, 1, s * 1.7, 2.6, 0); }
  cx(2.6, 2.2, 1.6, 0, 3.1, 0); cx(2.7, 0.5, 1.7, 0, 4.1, 0); cx(1.3, 1.1, 1.2, 0, 4.9, 0);
  poe(new THREE.SphereGeometry(0.42, 12, 9), 0, 3.1, -0.85);
  const e = (x, y, z, r, part) => ({ c: new THREE.Vector3(x, y, z), r, part });
  return { tri, esf: [e(0, 4.9, 0, 0.75, 'head'), e(0, 3.1, -0.85, 0.55, 'core'), e(0, 3.1, 0, 1.5, 'body'), e(0, 1.1, 0, 0.9, 'body')] };
}
/* a primeira esfera que a reta encontra: a mesma conta do fire() */
function primeira(esf, o, d) {
  let t = Infinity, part = null;
  for (const s of esf) {
    const v = s.c.clone().sub(o), p = v.dot(d), d2 = v.lengthSq() - p * p;
    if (p > 0 && d2 < s.r * s.r) { const h = p - Math.sqrt(s.r * s.r - d2); if (h < t) { t = h; part = s.part; } }
  }
  return part;
}

describe('O corpo do Golem', () => {
  let P, criarGolem;
  before(async () => { P = await criarPalco(); ({ criarGolem } = await importar('golem.js')); });
  const nasce = (chao = () => 0) => criarGolem({ THREE: P.THREE, scene: P.scene, heightAt: chao });
  const copia = G => G.hitSpheres().map(e => ({ c: e.c.clone(), r: e.r, part: e.part }));
  function ronda(G, i, chao = morro) {
    const a = i / 60 * OMEGA, p = G.group.position;
    p.set(Math.cos(a) * RAIO, 0, Math.sin(a) * RAIO); p.y = chao(p.x, p.z);
    G.group.rotation.y = Math.atan2(Math.sin(a), -Math.cos(a));
  }

  it('o tiro acerta o que se vê, melhor que no antigo', () => {
    const A = antigo(P.THREE), G = nasce(); let pf = 0, ps = 0, pa = 0, vf = 0, vs = 0, va = 0, n = 0;
    for (const caso of [{}, { orbeEm: 0.2 }, { murroEm: 0.3 }]) {
      for (let i = 0; i < 90; i++) G.passo(1 / 60, caso);
      const esf = copia(G), { tri } = P.desenho(G.corpo);
      for (let k = 0; k < 8; k++) {
        const f = folga(tri, esf, k * Math.PI / 4, 0.05), v = folga(A.tri, A.esf, k * Math.PI / 4, 0.05);
        pf += f.fura; ps = Math.max(ps, f.sobra); pa += f.ar; vf += v.fura; vs = Math.max(vs, v.sobra); va += v.ar; n++;
      }
    }
    console.log(`      antigo: ${(vf / n * 100).toFixed(1)} % do desenho fura, ${(vs * 100).toFixed(0)} cm de sobra, ${(va / n * 100).toFixed(1)} % de ar · novo: ${(pf / n * 100).toFixed(1)} %, ${(ps * 100).toFixed(0)} cm, ${(pa / n * 100).toFixed(1)} %`);
    assert.ok(pf / n < 0.12 && pf < vf, `${(pf / n * 100).toFixed(1)} % do desenho não acerta (antigo ${(vf / n * 100).toFixed(1)} %)`);
    assert.ok(ps <= vs && pa <= va, `sobra ${ps} m e ${(pa / n * 100).toFixed(1)} % de ar (antigo ${vs} e ${(va / n * 100).toFixed(1)} %)`);
  });

  it('o núcleo que se vê de frente é o ponto fraco que o tiro acha', () => {
    const G = nasce(), T = P.THREE; G.passo(1 / 60);
    const { v } = P.desenho(G.corpo), frente = Math.sin(G.corpo.group.rotation.y) > 0.5 ? 'x' : 'z';
    const s = Math.sign(G.corpo.group.rotation.y === 0 ? 1 : Math.cos(G.corpo.group.rotation.y));
    /* onde a brasa grande está DESENHADA: vértices que brilham, no tronco, perto do eixo */
    const at = P.C.especies.golem.malha.geometry.attributes, nomes = Object.keys(at).filter(k => k === 'aBrilho');
    assert.deepEqual(nomes, ['aBrilho']);
    const c = new T.Vector3(); let n = 0;
    v.forEach((p, i) => { if (p.osso === 1 && at.aBrilho.getX(i) + at.aBrilho.getY(i) + at.aBrilho.getZ(i) > 0.2 && Math.abs(p.x) < 0.45) { c.x += p.x; c.y += p.y; c.z += p.z; n++; } });
    assert.ok(n > 20 && frente === 'z'); c.multiplyScalar(1 / n);
    const nucleo = G.hitSpheres()[0], tela = Math.hypot(c.x - nucleo.c.x, c.y - nucleo.c.y);
    assert.ok(tela < 0.12, `núcleo desenhado a ${(tela * 100).toFixed(0)} cm da esfera`);
    const w = new T.Vector3(); G.core.getWorldPosition(w); assert.ok(w.distanceTo(nucleo.c) < 1e-6);
    const olho = new T.Vector3(c.x, 1.6, c.z + s * 15), d = c.clone().sub(olho).normalize();
    assert.equal(primeira(copia(G), olho, d), 'core', 'mirando no núcleo, o tiro acha outra parte antes');
    const A = antigo(T); console.log('      antigo, mirando no núcleo:', primeira(A.esf, new T.Vector3(0, 1.6, -15), new T.Vector3(0, 3.1, -1.27).sub(new T.Vector3(0, 1.6, -15)).normalize()));
  });

  it('na ronda do forte, em terreno ondulado, a sola não corre nem afunda', () => {
    const G = nasce(morro), pe = PES.map(() => ({ v: null, soma: 0, n: 0 })), passadas = []; let fundo = 0;
    for (let i = 0; i < 900; i++) {
      ronda(G, i); G.passo(1 / 60);
      const { v } = P.desenho(G.corpo, { ossos: o => PES.includes(o) });
      if (i > 60) PES.forEach((osso, j) => {
        const s = pe[j], V = v.filter(x => x.osso === osso).map(x => ({ x: x.x, z: x.z, h: x.y - morro(x.x, x.z) })), baixo = Math.min(...V.map(x => x.h));
        fundo = Math.min(fundo, baixo); let d = 0, n = 0;
        if (s.v) V.forEach((x, a) => { const y = s.v[a]; if (x.h < 0.03 && y.h < 0.03) { d += Math.hypot(x.x - y.x, x.z - y.z); n++; } });
        if (n) { s.soma += d / n; s.n++; } else if (s.n && baixo > 0.06) { if (s.n > 3) passadas.push(s.soma); s.soma = s.n = 0; }
        s.v = V;
      });
    }
    const cm = passadas.reduce((a, b) => a + b, 0) / Math.max(1, passadas.length) * 100;
    console.log(`      ${passadas.length} passadas, ${cm.toFixed(1)} cm por passada, ${(-fundo * 100).toFixed(1)} cm no chão`);
    assert.ok(passadas.length >= 6, `só ${passadas.length} passadas medidas`);
    assert.ok(cm < 5 && fundo > -0.06, `${cm.toFixed(1)} cm por passada, ${(-fundo * 100).toFixed(1)} cm dentro do chão`);
  });

  it('avisa: os punhos sobem acima da cabeça antes do murro e descem com ele', () => {
    const G = nasce(), topo = o => Math.max(...P.desenho(G.corpo, { ossos: x => o.includes(x) }).v.map(v => v.y));
    for (let i = 0; i < 60; i++) G.passo(1 / 60, { murroEm: 2 });
    assert.ok(topo([4]) < topo([2]) - 1, 'os braços já estavam no alto');
    for (let i = 0; i < 36; i++) G.passo(1 / 60, { murroEm: 0.6 - i / 60 });
    assert.ok(topo([4]) > topo([2]), `punho a ${topo([4]).toFixed(2)} m, cabeça a ${topo([2]).toFixed(2)} m`);
    G.bater(); for (let i = 0; i < 14; i++) G.passo(1 / 60, { murroEm: 2 });
    assert.ok(topo([4]) < 3.4, `0,23 s depois do murro o punho ainda está a ${topo([4]).toFixed(2)} m`);
  });

  it('encara o alvo em luta, e vira com peso', () => {
    const G = nasce(); G.passo(1 / 60); const y0 = G.corpo.group.rotation.y;
    G.passo(1 / 60, { rumo: y0 + 2 }); assert.ok(Math.abs(G.corpo.group.rotation.y - y0) < 0.06, 'estalou');
    for (let i = 0; i < 60; i++) G.passo(1 / 60, { rumo: y0 + 2 });
    assert.ok(Math.abs(G.corpo.group.rotation.y - y0 - 2) < 0.01);
  });

  it('morre desmontando, sem atravessar o chão, e some', () => {
    const G = nasce(); for (let i = 0; i < 30; i++) G.passo(1 / 60);
    G.morrer(); let fundo = 0; for (let i = 0; i < 180; i++) { G.queda(1 / 60); if (i % 6 === 0) for (const v of P.desenho(G.corpo).v) fundo = Math.min(fundo, v.y); }
    const topo = Math.max(...P.desenho(G.corpo).v.map(v => v.y));
    console.log(`      ${(-fundo * 100).toFixed(0)} cm no chão, monte de ${topo.toFixed(2)} m`);
    assert.ok(topo < 2.2, `monte de ${topo.toFixed(2)} m`); assert.ok(fundo > -0.35, `${(-fundo * 100).toFixed(0)} cm no chão`);
    for (let i = 0; i < 180; i++) G.queda(1 / 60);
    assert.equal(P.desenho(G.corpo).instancias, 0);
  });

  it('um comando de desenho, e nada do Math.random semeado', () => {
    const r = Math.random; let n = 0; Math.random = () => { n++; return r(); };
    try { nasce(); } finally { Math.random = r; }
    assert.equal(n, 0, `${n} sorteios gastos`);
  });
});
