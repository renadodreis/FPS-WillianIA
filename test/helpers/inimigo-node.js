/* Lê, em Node, o que js/corpos.js manda para a placa: os triângulos do corpo no
   mundo, com a MESMA conta do shader (osso da linha do indivíduo × vértice). A
   âncora é o que se desenha, não a pose que o módulo acha que fez. */
'use strict';
const { importar } = require('./pve-mundo');

async function criarPalco() {
  const THREE = await import('three');
  const { corposDe, CLASSE } = await importar('corpos.js');
  const scene = new THREE.Scene(), C = corposDe(scene, null);
  const cam = new THREE.PerspectiveCamera(70, 1, 0.1, 900);
  cam.position.set(0, 1.6, 9); cam.lookAt(0, 1, 0); cam.updateMatrixWorld();
  function por(especie, { escala = 1, classe = 0, yaw = 0, chao = null } = {}) {
    const g = new THREE.Group(); g.scale.setScalar(escala); g.rotation.y = yaw; scene.add(g);
    return C.corpo(especie, g, { classe, chao });
  }
  /* vértices desenhados de `c`: [{p: Vector3, osso}] e a lista de triângulos */
  function desenho(c, { ossos = null } = {}) {
    for (const k in C.especies) for (const o of C.especies[k].lista) if (o !== c) { o.group.visible = false; if (o.morte >= 0) o.morte = 1e3; }
    c.group.visible = c.morte < 0;
    const p = c.group.position; cam.position.set(p.x, p.y + 1.6, p.z + 9); cam.lookAt(p.x, p.y + 1, p.z); cam.updateMatrixWorld();
    C.raiz.update(cam);
    const E = C.especies[c.especie], G = E.malha.geometry, at = G.attributes, D = E.dados, ix = G.index.array;
    if (G.instanceCount !== 1) return { v: [], tri: [], instancias: G.instanceCount };
    const mascara = D[42 * 4 + 3], v = [];
    for (let i = 0; i < at.position.count; i++) {
      const o = at.aPeca.getX(i), cl = at.aPeca.getY(i);
      if ((cl && !(cl & mascara)) || (ossos && !ossos(o))) { v.push(null); continue; }
      const x = at.position.getX(i), y = at.position.getY(i), z = at.position.getZ(i), l = r => D[o * 12 + r * 4] * x + D[o * 12 + r * 4 + 1] * y + D[o * 12 + r * 4 + 2] * z + D[o * 12 + r * 4 + 3];
      v.push({ x: l(0), y: l(1), z: l(2), osso: o });
    }
    const tri = [];
    for (let t = 0; t < ix.length; t += 3) if (v[ix[t]]) tri.push([v[ix[t]], v[ix[t + 1]], v[ix[t + 2]]]);
    return { v: v.filter(Boolean), tri, instancias: 1 };
  }
  return { THREE, C, scene, cam, CLASSE, por, desenho };
}

/* silhueta vista do azimute `az`, em células de `passo` m: Set de "a,y" */
function silhueta(tri, az, passo = 0.02) {
  const c = Math.cos(az), s = Math.sin(az), out = new Set();
  for (const T of tri) {
    const P = T.map(p => [(p.x * c - p.z * s) / passo, p.y / passo]);
    const [A, B, C] = P, ar = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if (Math.abs(ar) < 1e-9) continue;
    for (let y = Math.ceil(Math.min(A[1], B[1], C[1])); y <= Math.max(A[1], B[1], C[1]); y++)
      for (let x = Math.ceil(Math.min(A[0], B[0], C[0])); x <= Math.max(A[0], B[0], C[0]); x++) {
        const u = ((B[0] - x) * (C[1] - y) - (B[1] - y) * (C[0] - x)) / ar, v = ((C[0] - x) * (A[1] - y) - (C[1] - y) * (A[0] - x)) / ar;
        if (u >= 0 && v >= 0 && u + v <= 1) out.add(x + ',' + y);
      }
  }
  return out;
}
/* folga dos dois lados: % do desenho que o tiro atravessa sem acertar, e até
   quantos cm fora do desenho o tiro ainda conta como acerto; `ar` = área fora do
   desenho que conta, em fração da área do corpo */
function folga(tri, esferas, az, passo = 0.02) {
  const S = silhueta(tri, az, passo), c = Math.cos(az), s = Math.sin(az);
  const E = esferas.map(e => [(e.c.x * c - e.c.z * s) / passo, e.c.y / passo, e.r / passo]);
  const dentro = (x, y) => E.some(e => (x - e[0]) ** 2 + (y - e[1]) ** 2 <= e[2] ** 2);
  let fura = 0; for (const k of S) { const [x, y] = k.split(',').map(Number); if (!dentro(x, y)) fura++; }
  let sobra = 0; const N = Math.ceil(0.4 / passo);
  for (const e of E) for (let a = 0; a < 72; a++) {
    const x = Math.round(e[0] + Math.cos(a / 72 * 6.2832) * e[2]), y = Math.round(e[1] + Math.sin(a / 72 * 6.2832) * e[2]);
    if (y < 0) continue;
    let r = 0; busca: for (; r <= N; r++) for (let i = -r; i <= r; i++) if (S.has((x + i) + ',' + (y - r)) || S.has((x + i) + ',' + (y + r)) || S.has((x - r) + ',' + (y + i)) || S.has((x + r) + ',' + (y + i))) break busca;
    sobra = Math.max(sobra, r * passo);
  }
  let ar = 0; const X = E.map(e => [e[0] - e[2], e[0] + e[2], e[1] + e[2]]);
  for (let y = 1; y <= Math.max(...X.map(x => x[2])); y++) for (let x = Math.floor(Math.min(...X.map(v => v[0]))); x <= Math.max(...X.map(v => v[1])); x++) if (!S.has(x + ',' + y) && dentro(x, y)) ar++;
  return { fura: fura / S.size, sobra, ar: ar / S.size };
}
module.exports = { criarPalco, silhueta, folga };
