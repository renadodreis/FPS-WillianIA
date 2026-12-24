/* ================================================================
   O CORPO DOS INIMIGOS DO SOLO (js/corpos.js, js/corpoforma.js).
   O dono: "andam bugados", "aparece sempre agachando no solo", "precisamos
   remodelar esse boneco". Tudo aqui é lido do que vai para a placa — os
   triângulos com a matriz de osso de cada um (test/helpers/inimigo-node.js).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { criarPalco, folga, silhueta } = require('./helpers/inimigo-node');

const ESPECIES = { soldado: 0.8333, robo: 1.16, esqueleto: 1, zumbi: 1 };
const PES = [9, 12], VEL = { soldado: [1.9, 4.2], robo: [1.2, 2.6], esqueleto: [1.2, 3.3], zumbi: [0.8, 2.3] };

describe('Corpo dos inimigos', () => {
  let P;
  before(async () => { P = await criarPalco(); });
  const andar = (c, vx, vz, n = 90) => { for (let i = 0; i < n; i++) { c.group.position.x += vx / 60; c.group.position.z += vz / 60; c.quadro(1 / 60); } };

  /* o pé que encosta no chão não pode andar junto com o corpo. Mede o ponto MAIS
     BAIXO de cada pé, no mundo, entre dois quadros em que ele está pousado */
  // a bota é da farda e o sapato, do terno: os dois calçados são medidos
  for (const [esp, vels, roupa = 'SOLDADO'] of [...Object.entries(VEL), ['soldado', VEL.soldado, 'EXECUTIVO']]) for (const vel of vels) for (const [modo, rumo] of [['de frente', 0], ['de lado', Math.PI / 2], ['de costas', Math.PI]])
    it(`${esp}${roupa === 'EXECUTIVO' ? ' de terno' : ''} ${modo} a ${vel} m/s: o pé de apoio não patina e não fura o chão`, () => {
      const c = P.por(esp, { escala: ESPECIES[esp], classe: P.CLASSE[roupa] }), dx = Math.sin(rumo) * vel, dz = Math.cos(rumo) * vel;
      andar(c, dx, dz);
      let anda = 0, escorrega = 0, fundo = 0, pousado = 0; const antes = {};
      for (let q = 0; q < 120; q++) {
        andar(c, dx, dz, 1); anda += vel / 60;
        const { v } = P.desenho(c, { ossos: o => PES.includes(o) });
        for (const o of PES) {
          const pe = v.filter(p => p.osso === o), y = Math.min(...pe.map(p => p.y)); fundo = Math.min(fundo, y);
          const sola = pe.reduce((s, p) => { s.x += p.x / pe.length; s.z += p.z / pe.length; return s; }, { x: 0, z: 0, y });
          if (antes[o] && y < 0.012 && antes[o].y < 0.012) { escorrega += Math.hypot(sola.x - antes[o].x, sola.z - antes[o].z); pousado++; }
          antes[o] = sola;
        }
      }
      assert.ok(pousado > 40, `pré-condição: pé pousado em ${pousado} quadros`);
      assert.ok(escorrega / anda < 0.14, `o pé pousado andou ${(escorrega / anda * 100).toFixed(0)} % do que o corpo andou`);
      assert.ok(fundo > -0.025, `pé ${(-fundo * 100).toFixed(1)} cm dentro do chão`);
    });

  for (const esp of Object.keys(ESPECIES)) it(`${esp}: anda em pé, não agachado`, () => {
    const c = P.por(esp, { escala: ESPECIES[esp], classe: P.CLASSE.SOLDADO }), topo = () => Math.max(...P.desenho(c, { ossos: o => o === 2 }).v.map(v => v.y));
    for (let i = 0; i < 30; i++) c.quadro(1 / 60);
    const parado = topo(); andar(c, 0, VEL[esp][0]);
    let menor = 9; for (let i = 0; i < 60; i++) { andar(c, 0, VEL[esp][0], 1); menor = Math.min(menor, topo()); }
    assert.ok(menor > parado * 0.92, `cabeça a ${menor.toFixed(2)} m andando, ${parado.toFixed(2)} parado`);
    if (esp === 'soldado') assert.ok(Math.abs(parado - 1.75) < 1.75 * 0.05, `humano de ${parado.toFixed(2)} m`);
  });

  /* esfera × desenho, dos DOIS lados, em oito azimutes, parado, andando e mirando */
  for (const esp of Object.keys(ESPECIES)) it(`${esp}: o tiro no corpo acerta, e fora do corpo não`, () => {
    const c = P.por(esp, { escala: ESPECIES[esp], classe: P.CLASSE.SOLDADO });
    let fura = 0, sobra = 0, n = 0;
    for (const modo of ['parado', 'andando', 'mirando']) {
      c.pose.mira = modo === 'mirando' ? 1 : 0; andar(c, 0, modo === 'andando' ? VEL[esp][0] : 0, 100);
      // as esferas ANTES do desenho: o tiro sai antes de a tela ser desenhada
      const esf = c.esferas().map(e => ({ c: e.c.clone(), r: e.r })), { tri } = P.desenho(c, { ossos: o => o !== 13 || esp === 'robo' });
      for (let a = 0; a < 8; a++) { const f = folga(tri, esf, a * Math.PI / 4); fura += f.fura; sobra = Math.max(sobra, f.sobra); n++; }
    }
    assert.ok(fura / n < 0.17, `${(fura / n * 100).toFixed(0)} % do desenho não acerta`);
    assert.ok(sobra <= 0.16, `acerta ${(sobra * 100).toFixed(0)} cm fora do desenho`);
    assert.equal(c.esferas()[0].part, 'head');
  });

  /* O que o tiro consulta quando passa rente (js/corpo.js): a superfície desenhada
     em bolas miúdas. Os dois lados: o corpo que se vê conta, e o ar em volta não
     (o boneco antigo do esqueleto contava 40 % da própria área em ar). */
  for (const esp of ['soldado', 'esqueleto', 'zumbi', 'robo']) it(`${esp}: o tiro que passa pelo desenho acerta, e o que passa ao lado não`, async () => {
    const { criarCorpo } = await import('../js/corpo.js'), Corpo = criarCorpo(P.THREE);
    const c = P.por(esp, { escala: ESPECIES[esp], classe: P.CLASSE.SOLDADO }), alvo = { corpo: c, group: c.group, hitSpheres: () => c.esferas() };
    let pior = 0, sobra = 0, arMax = 0;
    for (const mira of [0, 1]) {
      c.pose.mira = mira; andar(c, 0, mira ? 0 : VEL[esp][0], 100);
      const esf = Corpo.esferas(alvo).map(e => ({ c: e.c.clone(), r: e.r, part: e.part }));
      assert.ok(esf.some(e => e.part === 'head') && esf.length > 60);
      const { tri } = P.desenho(c, esp === 'soldado' || esp === 'robo' ? {} : { ossos: o => o !== 13 });
      for (let a = 0; a < 8; a++) { const f = folga(tri, esf, a * Math.PI / 4); pior = Math.max(pior, f.fura); sobra = Math.max(sobra, f.sobra); arMax = Math.max(arMax, f.ar); }
    }
    assert.ok(pior < 0.05, `${(pior * 100).toFixed(1)} % do desenho não acerta`);
    assert.ok(sobra <= 0.16, `acerta ${(sobra * 100).toFixed(0)} cm fora do desenho`);
    assert.ok(arMax < 0.4, `acerta o ar em ${(arMax * 100).toFixed(0)} % da área do corpo`);
  });

  it('quatro silhuetas que se distinguem de longe', () => {
    const S = Object.fromEntries(Object.entries(ESPECIES).map(([e, escala]) => { const c = P.por(e, { escala, classe: P.CLASSE.SOLDADO }); c.quadro(1 / 60); return [e, silhueta(P.desenho(c).tri, 0.4, 0.04)]; }));
    const nomes = Object.keys(S);
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const A = S[nomes[i]], B = S[nomes[j]]; let comum = 0; for (const k of A) if (B.has(k)) comum++;
      const iou = comum / (A.size + B.size - comum);
      assert.ok(iou < 0.72, `${nomes[i]} e ${nomes[j]} têm ${(iou * 100).toFixed(0)} % da silhueta em comum`);
    }
  });

  for (const [esp, escala] of Object.entries(ESPECIES)) it(`${esp}: cai, fica no chão e não o atravessa`, () => {
    for (const dir of [[0, 1], [0, -1], [1, 0]]) {
      const c = P.por(esp, { escala }); andar(c, 0, 1);
      c.morrer(...dir);
      let fundo = 0, osso = -1; for (let i = 0; i < 100; i++) { c.quadro(1 / 60); if (i % 5 === 0) for (const v of P.desenho(c).v) if (v.y < fundo) { fundo = v.y; osso = v.osso; } }
      const topo = Math.max(...P.desenho(c, { ossos: o => o === 2 }).v.map(v => v.y));
      assert.ok(topo < 0.75 * escala, `ainda de pé: cabeça a ${topo.toFixed(2)} m depois de 1,7 s (golpe ${dir})`);
      assert.ok(fundo > -0.14, `corpo ${(-fundo * 100).toFixed(0)} cm dentro do chão (osso ${osso}, golpe ${dir})`);
      for (let i = 0; i < 600; i++) c.quadro(1 / 60);
      assert.equal(P.desenho(c).instancias, 0, 'o corpo ficou desenhado para sempre');
    }
  });

  it('o aviso se vê: a espada sobe acima da cabeça antes de descer, e o olho do robô acende', () => {
    const c = P.por('esqueleto'); c.quadro(1 / 60); c.pose.mira = 1;
    const ponta = g => { c.pose.golpe = g; c.quadro(0); const { v } = P.desenho(c, { ossos: o => o === 13 || o === 2 }); return { y: Math.max(...v.filter(p => p.osso === 13).map(p => p.y)), z: Math.max(...v.filter(p => p.osso === 13).map(p => p.z)) - c.group.position.z, punho: Math.min(...v.filter(p => p.osso === 13).map(p => p.y)) }; };
    assert.ok(ponta(0.3).y > 1.9, `espada a ${ponta(0.3).y.toFixed(2)} m no alto do aviso`);
    assert.ok(ponta(0.52).punho < 1 && ponta(0.52).z > 1, 'a espada não desce à frente');
    const r = P.por('robo', { escala: 1.16 }), brilho = a => { r.pose.aviso = a; r.quadro(0); P.desenho(r); return P.C.especies.robo.dados[43 * 4]; };
    assert.ok(brilho(1) > brilho(0) * 3, `olho ${brilho(0)} → ${brilho(1)}`);
  });

  /* quem está de colete se reconhece a 15 m, de dia e de noite, SEM brilhar: a cor é
     da luz. Lido do que vai para a placa: quanto do colete é claro, de cada lado, e
     que nada nele emite */
  it('o colete tem faixa clara dos quatro lados, muito acima da farda, e nenhum brilho', () => {
    const c = P.por('soldado', { escala: 0.8333, classe: P.CLASSE.SOLDADO | P.CLASSE.COLETE }); c.quadro(1 / 60); P.desenho(c);
    const at = P.C.especies.soldado.malha.geometry.attributes, ix = P.C.especies.soldado.malha.geometry.index.array;
    const Y = i => 0.2126 * at.aCor.getX(i) + 0.7152 * at.aCor.getY(i) + 0.0722 * at.aCor.getZ(i), area = { frente: 0, costas: 0, esquerda: 0, direita: 0 };
    for (let t = 0; t < ix.length; t += 3) {
      if (at.aPeca.getY(ix[t]) !== P.CLASSE.COLETE) continue;
      const [A, B, D] = [0, 1, 2].map(k => new P.THREE.Vector3().fromBufferAttribute(at.position, ix[t + k]));
      assert.equal(at.aBrilho.getX(ix[t]) + at.aBrilho.getY(ix[t]) + at.aBrilho.getZ(ix[t]), 0, 'peça do colete que brilha no escuro');
      if (Y(ix[t]) < 0.5) continue;
      const n = B.sub(A).cross(D.sub(A)).multiplyScalar(0.5);
      area.frente += Math.max(0, n.z); area.costas += Math.max(0, -n.z); area.esquerda += Math.max(0, n.x); area.direita += Math.max(0, -n.x);
    }
    for (const k in area) assert.ok(area[k] > 0.012, `${k}: ${(area[k] * 1e4).toFixed(0)} cm² de faixa clara`);
  });

  /* o canhão do robô flutuava a 11 cm do cotovelo e os ombros, a 6 cm do tórax:
     ninguém media se as peças encostam. Vão da superfície de cada osso à do que o
     segura (amostra de um lado, triângulo do outro) */
  for (const esp of Object.keys(ESPECIES)) it(`${esp}: nenhuma peça solta do corpo, parado, andando ou mirando`, () => {
    const T = P.THREE, tr = new T.Triangle(), q = new T.Vector3(), p = new T.Vector3(), vec = v => new T.Vector3(v.x, v.y, v.z);
    const SEGURA = [[1, 0], [2, 1], [3, 1], [4, 3], [5, 1], [6, 5], [7, 0], [8, 7], [9, 8], [10, 0], [11, 10], [12, 11], ...(esp === 'robo' ? [[13, 6]] : [])];
    const vao = (A, B) => {
      let m = 0.3; const caixas = B.map(t => new T.Box3().setFromPoints(t));
      for (const t of A) for (let i = 0; i <= 3; i++) for (let k = 0; i + k <= 3; k++) {
        p.set(0, 0, 0).addScaledVector(t[0], i / 3).addScaledVector(t[1], k / 3).addScaledVector(t[2], 1 - (i + k) / 3);
        for (let j = 0; j < B.length && m > 0.01; j++) if (caixas[j].distanceToPoint(p) < m) m = Math.min(m, tr.set(...B[j]).closestPointToPoint(p, q).distanceTo(p));
      }
      return m;
    };
    for (const [modo, vel, mira] of [['parado', 0, 0], ['andando', VEL[esp][0], 0], ['mirando', 0, 1]]) {
      const c = P.por(esp, { escala: ESPECIES[esp], classe: P.CLASSE.SOLDADO }); c.pose.mira = mira; andar(c, 0, vel);
      for (let i = 0; i < (vel ? 4 : 1); i++) {
        andar(c, 0, vel, 9); const G = {};
        for (const t of P.desenho(c).tri) { const x = t.map(vec); if (tr.set(...x).getArea() > 1e-7) (G[t[0].osso] = G[t[0].osso] || []).push(x); }
        for (const [o, pai] of SEGURA) { const d = Math.min(vao(G[o], G[pai]), vao(G[pai], G[o])); assert.ok(d < 0.025, `${modo}: osso ${o} a ${(d * 100).toFixed(1)} cm do osso ${pai}`); }
      }
    }
  });

  it('doze soldados são um comando de desenho, e nada disso gasta o Math.random semeado', async () => {
    const { THREE } = P, { corposDe } = await import('../js/corpos.js');
    const r = Math.random; let n = 0; Math.random = () => { n++; return r(); };
    try {
      const cena = new THREE.Scene(), antes = n, C = corposDe(cena, null), l = [];
      for (let i = 0; i < 12; i++) { const g = new THREE.Group(); g.position.set(i - 6, 0, 0); cena.add(g); l.push(g); C.corpo('soldado', g); }
      const daCena = n - antes - 12 * 4;                // só os doze Group deste teste
      for (let i = 0; i < 5; i++) C.raiz.update(P.cam);           // os quatro primeiros aquecem os programas
      const visiveis = C.raiz.children.filter(m => m.visible);
      assert.equal(visiveis.length, 1); assert.equal(visiveis[0].geometry.instanceCount > 5, true);
      assert.equal(daCena, 0, `${daCena} sorteios gastos`);
    } finally { Math.random = r; }
  });
});
