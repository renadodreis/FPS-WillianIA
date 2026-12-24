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
  const chao = []; g.scene.traverse(m => { if (/^floor$/i.test(m.name)) chao.push(m); });
  for (const m of chao) m.parent.remove(m);            // como no jogo: ele entra na caixa e muda a escala do carro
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
  const { criarCabines, OLHO, SOBE_COM_FAIXA } = await import('../js/cabines.js'), { criarMotoristas } = await import('../js/motorista.js');
  const pincel = new Proxy({}, { get: () => () => {}, set: () => true });
  const doc = { createElement: () => ({ getContext: () => pincel }) };
  // `cede`: descendo a estrada, a mão parada puxa o aro 4 cm para cima
  for (const n in CARROS) for (const cede of [0, 0.04]) {
    if (cede && n !== 'ESPORTIVO GT') continue;          // só nele o visor é rente ao aro
    const { T, ms } = await opacas(CARROS[n]), g = new T.Group(), R = new T.Raycaster(), p = new T.Vector3(), C = criarCabines({ doc });
    C.entrar(n, g, new T.Group());
    if (cede) {
      const M = criarMotoristas(), v = { group: g, cfg: { name: n } }, y0 = C.aro.no.position.y;
      M.pousar(v, C.aro); M.levantar(v); M.ceder(v, C.ceder(new T.Vector3(0, cede, 0)));
      assert.ok(Math.abs(C.aro.no.position.y - y0 - SOBE_COM_FAIXA) < 1e-6, `o aro subiu ${C.aro.no.position.y - y0} m`);
    }
    g.updateMatrixWorld(true);
    let visor = null; const cabine = [];
    g.traverse(m => { if (m.isMesh) { if (m.material.map) visor = m; else if (!cede || C.aro.no === m.parent || !m.parent.name.startsWith('motorista')) cabine.push(m); } });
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
    console.log(`      ${n}${cede ? ', aro cedido' : ''}: visor ${(100 * ve / total).toFixed(0)} % à vista, topo a ${alto.toFixed(1)}°, capô a ${capo.toFixed(1)}°`);
    assert.ok(ve / total > 0.97, `${n}: só ${(100 * ve / total).toFixed(0)} % do visor aparece`);
    assert.ok(alto < capo + (cede ? 1.6 : 0.5), `${n}: o visor cobre a pista (${alto.toFixed(1)}°, capô ${capo.toFixed(1)}°)`);
  }
});

/* Âncora: raios de cada olho contra o modelo do disco, com e sem a coluna fina. Largura
   em graus que a coluna da esquerda tapa; "nos dois" é o que nenhum dos olhos vê. */
it('a coluna do esportivo não tapa a curva à esquerda, e o resto do carro fica no lugar', async () => {
  const { OLHO, afinarColuna } = await import('../js/cabines.js');
  const { T, ms } = await opacas(CARROS['ESPORTIVO GT']), R = new T.Raycaster(), O = OLHO['ESPORTIVO GT'], v = new T.Vector3();
  const tapa = (el, az, oz) => {
    const e = el * Math.PI / 180, a = az * Math.PI / 180;
    R.set(new T.Vector3(O[0], O[1], O[2] + oz), new T.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)));
    const h = R.intersectObjects(ms, false)[0];
    return !!h && h.distance < 3;
  };
  const mede = () => [0, 4, 8, 12].map(el => {
    const olhos = [-0.032, 0.032].map(oz => { const l = []; for (let az = -45; az < 0; az += 0.25) l.push(tapa(el, az, oz)); return l; });
    return [...olhos.map(l => l.filter(Boolean).length / 4), olhos[0].filter((x, i) => x && olhos[1][i]).length / 4];
  });
  const antes = mede();
  let mexidos = 0, longe = 0;
  for (const m of ms) {                 // para o espaço da carroceria (o do jogo), e de volta
    const p = m.geometry.attributes.position, a = new Float32Array(p.count * 3), I = m.matrixWorld.clone().invert(), g = new T.BufferGeometry();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); v.y -= CARROS['ESPORTIVO GT'][5]; v.toArray(a, i * 3); }
    g.setAttribute('position', new T.BufferAttribute(a, 3)); g.setIndex(m.geometry.index);
    const f = afinarColuna(g, 'ESPORTIVO GT');
    if (!f) continue;
    const q = f.attributes.position, novo = new T.BufferAttribute(new Float32Array(p.count * 3), 3);
    for (let i = 0; i < p.count; i++) {
      const d = Math.hypot(q.getX(i) - a[i * 3], q.getY(i) - a[i * 3 + 1], q.getZ(i) - a[i * 3 + 2]);
      if (d > 1e-5) { mexidos++; longe = Math.max(longe, d); }
      v.fromBufferAttribute(q, i); v.y += CARROS['ESPORTIVO GT'][5]; v.applyMatrix4(I); novo.setXYZ(i, v.x, v.y, v.z);
    }
    m.geometry = m.geometry.clone(); m.geometry.setAttribute('position', novo); m.geometry.boundingSphere = m.geometry.boundingBox = null;
  }
  const depois = mede();
  console.log(`      graus [olho esquerdo, direito, nos dois] a 0, 4, 8 e 12° de altura: ${JSON.stringify(antes)} → ${JSON.stringify(depois)}; ${mexidos} vértices, o maior andou ${(longe * 100).toFixed(1)} cm`);
  depois.forEach(([e, d, dois], i) => {
    assert.ok(e < antes[i][0] * 0.62 && d < antes[i][1] * 0.62, `ainda larga: ${e} e ${d}`);
    assert.equal(dois, 0, 'há um pedaço da rua que nenhum dos olhos vê');
  });
  assert.ok(depois.every(([e]) => e > 2), 'a coluna sumiu');
  assert.ok(mexidos > 0 && mexidos < 40 && longe < 0.09, `mexeu além da coluna: ${mexidos} vértices, ${longe} m`);
});

/* Dirigindo pelo analógico, a mão desenhada vai com o aro. Na curva à esquerda a direita
   subia até o alto do volante, na frente da faixa do esportivo: em plena curva não havia
   velocidade para ler (test/xr-um-aperto viu "maoDireita" no lugar do visor). */
it('em curva, a mão que vai com o volante não tapa o velocímetro', async () => {
  const { criarCabines, OLHO } = await import('../js/cabines.js'), { criarMotoristas } = await import('../js/motorista.js');
  const pincel = new Proxy({}, { get: () => () => {}, set: () => true }), doc = { createElement: () => ({ getContext: () => pincel }) };
  for (const n in CARROS) {
    const { T, ms } = await opacas(CARROS[n]), g = new T.Group(), R = new T.Raycaster(), p = new T.Vector3(), C = criarCabines({ doc });
    const M = criarMotoristas(), v = { group: g, cfg: { name: n } };
const corpo = new T.Group();             // o volante do buggy é uma peça do modelo: a carroceria vai junto
    for (const m of ms) {
      const q = m.geometry.attributes.position, a = new Float32Array(q.count * 3), k = new T.BufferGeometry();   // o do disco é inteiro de 16 bits
      for (let i = 0; i < q.count; i++) { p.fromBufferAttribute(q, i).applyMatrix4(m.matrixWorld); p.y -= CARROS[n][5]; p.toArray(a, i * 3); }
      k.setAttribute('position', new T.BufferAttribute(a, 3)); k.setIndex(m.geometry.index); corpo.add(new T.Mesh(k, m.material));
    }
    corpo.position.y = CARROS[n][5]; g.add(corpo); C.entrar(n, g, corpo);
    assert.ok(C.aro, `${n}: sem volante`);
    const pior = { ve: 1, a: 0 }, ang = [];
    for (let a = -2; a <= 2.01; a += 0.2) {
      M.pousar(v, C.aro, { giro: a, cabeca: false }); g.updateMatrixWorld(true);
      ang.push(M.de(v).lados.map(L => L.ang));
      let visor = null; const resto = [];
      g.traverse(m => { let ok = m.isMesh; for (let q = m; q && ok; q = q.parent) ok = q.visible; if (ok) { if (m.name === 'velocimetroDaCabine') visor = m; else if (!m.material.transparent) resto.push(m); } });
      visor.geometry.computeBoundingBox(); const b = visor.geometry.boundingBox; let ve = 0, total = 0;
      for (const olho of [-0.032, 0.032]) for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) {
        const o = new T.Vector3().fromArray(OLHO[n]); o.z += olho;
        p.set(b.min.x + (b.max.x - b.min.x) * i / 8, b.min.y + (b.max.y - b.min.y) * j / 4, 0).applyMatrix4(visor.matrixWorld).sub(o);
        const longe = p.length(); R.set(o, p.normalize()); R.far = longe - 0.002; total++;
        if (!R.intersectObjects(resto, false).length) ve++;
      }
      if (process.env.VER) console.log(n, a.toFixed(1), (ve / total).toFixed(2));
      if (ve / total < pior.ve) { pior.ve = ve / total; pior.a = a; }
    }
    console.log(`      ${n}: no pior giro (${pior.a.toFixed(1)} rad) ${(100 * pior.ve).toFixed(0)} % do visor à vista`);
    assert.ok(pior.ve > 0.95, `${n}: com o volante a ${pior.a.toFixed(1)} rad só ${(100 * pior.ve).toFixed(0)} % do visor aparece`);
    assert.ok(ang[14][1] - ang[10][1] > 0.6, `${n}: a mão parou de acompanhar o volante`);
  }
});
