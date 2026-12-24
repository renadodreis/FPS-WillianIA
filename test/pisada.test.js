/* ================================================================
   QA — O PÉ QUE PISA NÃO ESCORREGA.

   O dono: "andam bugados". Medido com o passo REAL do jogo (js/passo.js), por
   vértice desenhado: em linha reta no plano a sola quase não corria, e era só
   isso que se testava. Subindo uma ladeira de 20° ela escorregava de 18 a 34 cm
   por passada e entrava até 12 cm no chão; virando no lugar, girava como num
   prato (1,5 m de sola arrastada em 8 s); arrancando e parando, 14 a 28 cm.

   A MEDIDA: os vértices da sola a menos de 1,5 cm do chão em dois quadros
   seguidos; quanto eles andaram, somado do pousar ao sair. E o solavanco: o
   maior giro de um osso da perna num quadro (o joelho virava 180° na ladeira).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { criarPalco } = require('./helpers/inimigo-node');
const { importar } = require('./helpers/pve-mundo');

const PES = [9, 12], PERNA = [7, 8, 10, 11], RAMPA = Math.tan(20 * Math.PI / 180);
// escala, andar e correr (m/s) e giro (rad/s) de cada um no jogo
const QUEM = { soldado: [1.75 / 2.1, 1.9, 4.2, 6], esqueleto: [1, 1.35, 3.3, 6], zumbi: [1, 0.85, 2.4, 2.6], robo: [1.16, 1.2, 2.6, 1.9] };
const plano = () => 0, ladeira = (x, z) => z * RAMPA, morro = (x, z) => 0.5 * Math.sin(x * 0.7) + 0.4 * Math.sin(z * 0.9);
const reto = () => ({ dx: 0, dz: 1 }), quadra = t => { const k = Math.floor(t / 1.6) % 4; return { dx: [0, 1, 0, -1][k], dz: [1, 0, -1, 0][k] }; };
const CASOS = {
  'andando': [plano, 1, reto], 'correndo': [plano, 2, reto], 'subindo': [ladeira, 1, reto], 'subindo correndo': [ladeira, 2, reto],
  'descendo': [ladeira, 1, () => ({ dx: 0, dz: -1 })], 'atravessando a ladeira': [ladeira, 1, () => ({ dx: 1, dz: 0 })], 'no morro': [morro, 1, reto],
  'virando esquinas': [plano, 1, quadra], 'virando correndo': [plano, 2, quadra], 'de lado, mirando': [plano, 1, () => ({ dx: 0, dz: 1, olhar: Math.PI / 2 })],
  'girando no lugar': [plano, 0, t => ({ olhar: t * 1.2 })], 'arrancando e parando': [plano, 1, t => (t % 2 < 1.1 ? reto() : {})],
};

describe('A pisada dos inimigos', () => {
  let P, criarPasso, novoPasso;
  before(async () => { P = await criarPalco(); ({ criarPasso, novoPasso } = await importar('passo.js')); });

  function anda(especie, [chao, marcha, rumo]) {
    const T = P.THREE, [escala, ...vel] = QUEM[especie], passo = criarPasso({ Structures: null, heightAt: chao }), k = novoPasso();
    const c = P.por(especie, { escala, classe: especie === 'soldado' ? P.CLASSE.SOLDADO : 0, chao }), g = c.group, r = { passadas: [], fundo: 0, joelho: 0, pousado: 0 };
    g.position.set(0, chao(0, 0), 0); c.viver();
    const pe = PES.map(() => ({ v: null, soma: 0, n: 0 })); let antes = null;
    for (let i = 0; i < 480; i++) {
      const o = rumo(i / 60), p = g.position;
      passo.andar(k, p, o.dz === undefined ? null : { x: p.x + o.dx * 9, z: p.z + o.dz * 9 }, marcha ? vel[marcha - 1] : 0, 1 / 60, { giro: vel[2], olhar: o.olhar === undefined ? null : o.olhar });
      g.rotation.y = k.yaw; c.quadro(1 / 60);
      const { v } = P.desenho(c, { ossos: x => PES.includes(x) });
      const q = PERNA.map(x => new T.Quaternion().setFromRotationMatrix(c.ossos[x]));
      if (i > 45) {
        q.forEach((x, j) => { r.joelho = Math.max(r.joelho, x.angleTo(antes[j]) * 180 / Math.PI); });
        PES.forEach((osso, j) => {
          const s = pe[j], V = v.filter(x => x.osso === osso).map(x => ({ x: x.x, z: x.z, h: x.y - chao(x.x, x.z) })), baixo = Math.min(...V.map(x => x.h));
          r.fundo = Math.min(r.fundo, baixo);
          let d = 0, n = 0; if (s.v) V.forEach((x, a) => { const y = s.v[a]; if (x.h < 0.015 && y.h < 0.015) { d += Math.hypot(x.x - y.x, x.z - y.z); n++; } });
          if (n) { s.soma += d / n; s.n++; r.pousado++; } else if (s.n && baixo > 0.03) { if (s.n > 3) r.passadas.push(s.soma); s.soma = s.n = 0; }
          s.v = V;
        });
      }
      antes = q;
    }
    pe.forEach(s => { if (s.n > 60) r.passadas.push(s.soma); });
    P.scene.remove(g); g.visible = false;
    return r;
  }

  for (const especie of Object.keys(QUEM)) it(`${especie}: a sola não escorrega nem entra no chão, em plano, ladeira e curva`, () => {
    const L = [], ruim = [];
    for (const caso in CASOS) {
      const r = anda(especie, CASOS[caso]), cm = r.passadas.reduce((a, b) => a + b, 0) / Math.max(1, r.passadas.length) * 100, linha = `${caso}: ${cm.toFixed(1)} cm por passada, ${(-r.fundo * 100).toFixed(1)} cm no chão, osso ${r.joelho.toFixed(0)}° num quadro`;
      L.push(linha);
      assert.ok(r.pousado > 100 && r.passadas.length, `${caso}: o pé quase não pousou, nada foi medido (${r.pousado})`);
      if (cm > 3 || r.fundo < -0.025 || r.joelho > 40) ruim.push(linha);
    }
    console.log(`      ${especie}\n        ` + L.join('\n        '));
    assert.ok(!ruim.length, ruim.join(' · '));
  });

  it('quem para com o pé no ar termina o passo e descansa', () => {
    for (const especie of Object.keys(QUEM)) {
      const c = P.por(especie, { escala: QUEM[especie][0], classe: especie === 'soldado' ? P.CLASSE.SOLDADO : 0 }); let n = 0;
      for (const ate of [37, 45, 52]) {
        for (let i = 0; i < ate; i++) { c.group.position.z += QUEM[especie][1] / 60; c.quadro(1 / 60); }
        for (let i = 0; i < 90; i++) c.quadro(1 / 60);
        const f = c.fase; for (let i = 0; i < 60; i++) c.quadro(1 / 60);
        assert.equal(c.fase, f, `${especie}: parado há 1,5 s e ainda marchando no lugar`);
        const { v } = P.desenho(c, { ossos: x => PES.includes(x) });
        for (const o of PES) { const y = Math.min(...v.filter(x => x.osso === o).map(x => x.y)); assert.ok(Math.abs(y) < 0.012, `${especie}: pé ${o} a ${(y * 100).toFixed(1)} cm do chão`); n++; }
      }
      assert.equal(n, 6); P.scene.remove(c.group); c.group.visible = false;
    }
  });

  /* fora da vista os pés não são resolvidos (processador). Quem reaparece tem de
     estar no passo em que estaria se tivesse sido visto o tempo todo */
  it('quem volta para a vista aparece no meio do passo, sem salto nem escorregão', () => {
    for (const especie of Object.keys(QUEM)) for (const some of [40, 67, 95]) {
      const [escala, vel] = QUEM[especie], faz = () => { const c = P.por(especie, { escala, classe: especie === 'soldado' ? P.CLASSE.SOLDADO : 0, chao: ladeira }); c.group.position.set(0, 0, 0); c.viver(); return c; };
      const A = faz(), D = faz(); D.fase = A.fase; const anda1 = c => { c.group.position.z += vel / 60; c.group.position.y = ladeira(0, c.group.position.z); c.quadro(1 / 60); };
      const sola = c => { const { v } = P.desenho(c, { ossos: x => PES.includes(x) }); return PES.map(o => { const V = v.filter(x => x.osso === o); return V.reduce((s, x) => s.add(new P.THREE.Vector3(x.x, x.y, x.z)), new P.THREE.Vector3()).multiplyScalar(1 / V.length); }); };
      // o que não se vê: o quadro anda, ninguém desenha
      let pes = 0; const visto = c => { c.visto = true; }, some1 = c => { c.visto = false; const x = c.pe[0].x; anda1(c); if (c.pe[0].x !== x) pes++; };
      for (let i = 0; i < 80 + some; i++) { visto(A); anda1(A); sola(A); if (i < 80) { visto(D); anda1(D); sola(D); } else some1(D); }
      const a = sola(A), d = sola(D);
      assert.equal(pes, 0, `${especie}: os pés foram resolvidos fora da vista`);
      a.forEach((p, i) => assert.ok(p.distanceTo(d[i]) < 0.13, `${especie}: pé ${i} reaparece a ${(p.distanceTo(d[i]) * 100).toFixed(0)} cm de onde estaria`));
      for (const c of [A, D]) { P.scene.remove(c.group); c.group.visible = false; }
    }
  });
});
