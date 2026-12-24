/* O QUE O MOTORISTA VÊ: a pista por baixo do teto, também descendo o morro, e um
   painel que anda (laudo do revisor, itens 10 e 11). Node puro.
   Âncora da vista: raios contra o MODELO desenhado (o .glb do disco), posto no
   chassi pela mesma normalização do js/car.js (`normalizedModel`). */
'use strict';
const { it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const CARROS = {   // arquivo, meia-caixa x e z, giro, fundo, comDrop: os do cfg de js/car.js (conferidos abaixo)
  'BUGGY': ['gumball-car.optimized.glb', 1.8, 0.85, Math.PI / 2, -1.2, 0.65],
  'ESPORTIVO GT': ['mazda-rx7.v2.glb', 1.9, 0.88, Math.PI, -1.06, 0.5],
  'CAMINHÃO MILITAR': ['truck-drifter.optimized.glb', 2.7, 1.05, 0, -1.47, 0.3],
};
const VIDRO = /^(9ba3b8|b2b8c7|c8d0e0)$/;

async function opacas([arq, hx, hz, giro, fundo, desce]) {
  const T = await import('three'), { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
  globalThis.self ||= globalThis; globalThis.ProgressEvent ||= class {};
  const b = fs.readFileSync(path.join(__dirname, '..', 'assets', 'models', 'Veículos', arq));
  const l = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), erro = console.error;
  console.error = () => {};                             // textura não abre em Node, e aqui não importa
  let g;
  try { g = await new Promise((ok, no) => l.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', ok, no)); } finally { console.error = erro; }
  const o = new T.Group(), k = new T.Group(); o.rotation.y = giro; o.add(g.scene); k.add(o); k.updateMatrixWorld(true);
  const s = new T.Box3().setFromObject(o).getSize(new T.Vector3()), ex = hx * 1.96 / s.x;
  k.scale.set(ex, ex, hz * 1.96 / s.z); k.updateMatrixWorld(true);
  const c = new T.Box3().setFromObject(k);
  k.position.set(-(c.min.x + c.max.x) / 2, fundo - c.min.y + desce, -(c.min.z + c.max.z) / 2); k.updateMatrixWorld(true);
  const ms = [];
  k.traverse(m => { if (!m.isMesh) return; m.material.side = T.DoubleSide;
    if (!m.material.transparent && !VIDRO.test(m.material.color.getHexString()) && m.material.name !== 'PaletteMaterial002') ms.push(m); });
  return { T, ms };
}

it('descendo 20°, o teto não cobre a pista: sobra céu acima do horizonte', async () => {
  const { OLHO, espiar } = await import('../js/cabines.js'), fonte = fs.readFileSync(path.join(__dirname, '..', 'js', 'car.js'), 'utf8');
  for (const n in CARROS) {
    assert.ok(fonte.includes(`${CARROS[n][0]}`) && fonte.includes(`groundOffset: ${CARROS[n][4]}`), `${n}: o cfg mudou, refaça a tabela`);
    const { T, ms } = await opacas(CARROS[n]), R = new T.Raycaster(), d = new T.Vector3(), olho = new T.Vector3();
    for (const graus of [0, 10, 20]) {
      const desce = graus * Math.PI / 180;
      olho.fromArray(OLHO[n]).add(espiar(n, desce, d));
      let teto = 90;                                    // 1º ângulo ACIMA DO HORIZONTE DO MUNDO em que há teto
      for (let a = 0; a < 80 && teto === 90; a++) {
        const r = a * Math.PI / 180 + desce;           // o nariz aponta para baixo: no espaço do carro o horizonte sobe
        R.set(olho, new T.Vector3(Math.cos(r), Math.sin(r), 0));
        const h = R.intersectObjects(ms, false)[0];
        if (h && h.distance < 3 && h.point.y > olho.y) teto = a;
      }
      console.log(`      ${n} descendo ${graus}°: teto ${teto}° acima do horizonte`);
      assert.ok(teto >= 14, `${n} descendo ${graus}°: teto a ${teto}° do horizonte`);
    }
  }
});

it('os ponteiros marcam: parado no zero, e cada um segue o que mede', async () => {
  const T = await import('three'), { criarCabines } = await import('../js/cabines.js'), agora = performance.now;
  let t = 1000; performance.now = () => t;
  try {
    for (const [n, a, b] of [['ESPORTIVO GT', { kmh: 100, rpm: 0.5 }, { kmh: 100, rpm: 1 }], ['CAMINHÃO MILITAR', { kmh: 60, rpm: 0.4 }, { kmh: 60, rpm: 0.9 }]]) {
      const C = criarCabines({ doc: null }), g = new T.Group(), corpo = new T.Group(); g.add(corpo);
      C.entrar(n, g, corpo);
      const ps = []; g.traverse(m => { if (m.name === 'ponteiro') ps.push(m); });
      assert.equal(ps.length, 2);
      const le = q => { for (let i = 0; i < 120; i++) { t += 14; C.velocidade(q.kmh, null, { rpm: q.rpm, vf: q.kmh / 3.6, marcha: 2 }); } return ps.map(p => p.rotation.x * 180 / Math.PI); };
      const zero = le({ kmh: 0, rpm: 0 }), um = le(a), dois = le(b);
      assert.ok(zero.every(x => Math.abs(x + 225) < 1), `parado: ${zero}`);
      assert.ok(um[0] - zero[0] > 80 && um[1] - zero[1] > 60, `${n}: ${zero} → ${um}`);
      assert.ok(Math.abs(dois[0] - um[0]) < 1 && dois[1] - um[1] > 60, `${n}: só o giro subiu, ${um} → ${dois}`);
    }
  } finally { performance.now = agora; }
});

/* Âncora: a reta de cada olho até a chapa do visor, contra o que está desenhado
   (modelo e cabine). O aro do esportivo cobria metade do número. */
it('o velocímetro aparece inteiro para os dois olhos, e não sobe na frente da pista', async () => {
  const { criarCabines, OLHO } = await import('../js/cabines.js');
  const pincel = new Proxy({}, { get: () => () => {}, set: () => true });
  const doc = { createElement: () => ({ getContext: () => pincel }) };
  for (const n in CARROS) {
    const { T, ms } = await opacas(CARROS[n]), g = new T.Group(), R = new T.Raycaster(), p = new T.Vector3();
    criarCabines({ doc }).entrar(n, g, new T.Group());
    g.updateMatrixWorld(true);
    let visor = null; const cabine = [];
    g.traverse(m => { if (m.isMesh) { if (m.material.map) visor = m; else cabine.push(m); } });
    assert.ok(visor, `${n}: sem visor`);
    visor.geometry.computeBoundingBox();
    const b = visor.geometry.boundingBox;
    let ve = 0, total = 0, alto = -90;
    for (const olho of [-0.032, 0.032]) for (let i = 0; i <= 10; i++) for (let j = 0; j <= 6; j++) {
      const o = new T.Vector3().fromArray(OLHO[n]); o.z += olho;
      p.set(b.min.x + (b.max.x - b.min.x) * i / 10, b.min.y + (b.max.y - b.min.y) * j / 6, 0).applyMatrix4(visor.matrixWorld).sub(o);
      const longe = p.length(); R.set(o, p.normalize()); R.far = longe - 0.002; total++;
      if (!R.intersectObjects([...ms, ...cabine], false).length) ve++;
      alto = Math.max(alto, Math.asin(p.y) * 180 / Math.PI);
    }
    /* o que o carro já cobre da pista, no rumo do visor: o capô */
    R.far = Infinity; let capo = -40; const o = new T.Vector3().fromArray(OLHO[n]);
    for (let a = -40; a < 0; a += 0.1) { R.set(o, new T.Vector3(Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180), 0)); if (R.intersectObjects(ms, false)[0]) capo = a; }
    console.log(`      ${n}: visor ${(100 * ve / total).toFixed(0)} % à vista, topo a ${alto.toFixed(1)}°, capô a ${capo.toFixed(1)}°`);
    assert.ok(ve / total > 0.97, `${n}: só ${(100 * ve / total).toFixed(0)} % do visor aparece`);
    assert.ok(alto < capo + 0.5, `${n}: o visor cobre a pista (${alto.toFixed(1)}°, capô ${capo.toFixed(1)}°)`);
  }
});
