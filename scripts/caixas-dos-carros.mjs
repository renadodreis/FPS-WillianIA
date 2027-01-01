/* GERA js/caixas-carros.js: as caixas de bala do buggy, do esportivo e do caminhão,
   tiradas do modelo desenhado.

     node scripts/caixas-dos-carros.mjs

   1. Esculpe: um bloco de cubos de 2,5 cm perde todo cubo por onde passa alguma
      reta que não toca o desenho (288 direções, frestas de até 6 cm tapadas).
      Caixa feita do que sobra não para bala no ar, por construção.
   2. Cresce caixas dentro do que sobrou, até não crescerem mais.
   3. Escolhe, uma a uma, a que cobre mais retas que batem no desenho.
   A primeira é a principal: passa pelo meio do carro e vai até o teto (a fumaça e
   o estilhaço leem só ela). Trocou o modelo ou a medida em js/car.js: rode de novo;
   test/malha-desenhada/carros-caixas-bala.js mede o resultado contra a malha do jogo. */
/* global Buffer, URL, console */
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildCarRig } from '../js/carwheels.js';
import { aosPoucos } from '../js/aospoucos.js';

const RAIZ = new URL('..', import.meta.url);
const CUBO = 0.025, PX = 0.01, TAPA = 3, RECUA = 1, MAX = 40;
/* os números de js/car.js (modelUrl, half, modelYaw, groundOffset, comDrop e as rodas);
   chão = −acimaDoChao */
const CARROS = {
  buggy: { url: 'gumball-car.optimized.glb', half: [1.8, 0.85], giro: Math.PI / 2, fundo: -1.2, desce: 0.65, chao: -0.58, rodas: {
    wheelsVis: [[1.147, -0.993, 0.612], [1.147, -0.993, -0.612], [-0.814, -0.993, 0.612], [-0.814, -0.993, -0.612]], wheelRVis: 0.207, wheelWVis: 0.16 } },
  esportivo: { url: 'mazda-rx7.v2.glb', half: [1.9, 0.88], giro: Math.PI, fundo: -1.06, desce: 0.5, chao: -0.555, rodas: {
    wheelsVis: [[1.14, -0.745, 0.61], [1.14, -0.745, -0.61], [-0.985, -0.744, 0.6], [-0.985, -0.744, -0.6]], wheelRVis: 0.28, wheelWVis: 0.24 } },
  caminhao: { url: 'truck-drifter.optimized.glb', half: [2.7, 1.05], giro: 0, fundo: -1.47, desce: 0.3, chao: -0.554, rodas: {
    wheelsVis: [[1.673, -0.387, 0.916], [1.673, -0.387, -0.916], [-0.812, -0.343, 0.916], [-0.812, -0.343, -0.916]], wheelRVis: [0.437, 0.437, 0.481, 0.481], wheelWVis: 0.22 } },
};
let semente = 12345;
const sorteio = () => {
  semente = (semente + 0x6D2B79F5) | 0;
  let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/* triângulos no referencial do grupo do carro, como js/car.js os monta: o modelo
   normalizado e as rodas recortadas, sem o esterço com que vieram de fábrica */
async function triangulos({ url, half, giro, fundo, desce, rodas }) {
  const b = fs.readFileSync(new URL(`assets/models/Veículos/${url}`, RAIZ));
  const n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString());
  delete j.images; delete j.textures; delete j.samplers;   // o Node não abre imagem
  j.materials = (j.materials || []).map(m => ({ name: m.name }));
  let txt = Buffer.from(JSON.stringify(j));
  txt = Buffer.concat([txt, Buffer.alloc((4 - txt.length % 4) % 4, 32)]);
  const resto = b.subarray(20 + n), cab = Buffer.alloc(20);
  cab.write('glTF', 0); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(20 + txt.length + resto.length, 8);
  cab.writeUInt32LE(txt.length, 12); cab.write('JSON', 16);
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(Buffer.concat([cab, txt, resto])).buffer, '');
  const chao = []; scene.traverse(o => { if (/^floor$/i.test(o.name)) chao.push(o); }); chao.forEach(o => o.removeFromParent());
  const virado = new THREE.Group(); virado.rotation.y = giro; virado.add(scene); virado.updateMatrixWorld(true);
  const cru = new THREE.Box3().setFromObject(virado).getSize(new THREE.Vector3());
  const raiz = new THREE.Group(), k = half[0] * 2 * 0.98 / cru.x;
  raiz.scale.set(k, k, half[1] * 2 * 0.98 / cru.z); raiz.add(virado); raiz.updateMatrixWorld(true);
  const cx = new THREE.Box3().setFromObject(raiz);
  raiz.position.set(-(cx.min.x + cx.max.x) / 2, fundo - cx.min.y, -(cx.min.z + cx.max.z) / 2); raiz.updateMatrixWorld(true);
  const T = [], v = new THREE.Vector3();
  const { bodyParts, wheels } = await aosPoucos(buildCarRig(raiz, { ...rodas, modelUrl: url }), Infinity);
  for (const [pecas, centro] of [[bodyParts, new THREE.Vector3()], ...wheels.map(w => [w.parts, w.center])]) for (const { geometry } of pecas) {
    const p = geometry.attributes.position, ix = geometry.index;
    for (let i = 0; i < (ix ? ix.count : p.count); i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).add(centro); T.push(v.x, v.y + desce, v.z); }
  }
  return new Float32Array(T);
}

function retaNaMalha(T, o, d) {
  let melhor = Infinity;
  for (let i = 0; i < T.length; i += 9) {
    const ax = T[i], ay = T[i + 1], az = T[i + 2], ex = T[i + 3] - ax, ey = T[i + 4] - ay, ez = T[i + 5] - az;
    const fx = T[i + 6] - ax, fy = T[i + 7] - ay, fz = T[i + 8] - az;
    const px = d[1] * fz - d[2] * fy, py = d[2] * fx - d[0] * fz, pz = d[0] * fy - d[1] * fx, det = ex * px + ey * py + ez * pz;
    if (Math.abs(det) < 1e-12) continue;
    const tx = o[0] - ax, ty = o[1] - ay, tz = o[2] - az, u = (tx * px + ty * py + tz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, w = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (w < 0 || u + w > 1) continue;
    const t = (fx * qx + fy * qy + fz * qz) / det;
    if (t > 0 && t < melhor) melhor = t;
  }
  return melhor;
}
function bateNaCaixa(c, o, d) {
  let a = 0, b = Infinity;
  for (let k = 0; k < 3; k++) {
    const x = (c.min[k] - o[k]) / d[k], y = (c.max[k] - o[k]) / d[k];
    a = Math.max(a, Math.min(x, y)); b = Math.min(b, Math.max(x, y));
  }
  return a <= b;
}

function gerar(tipo, T) {
  const { chao } = CARROS[tipo], lo = [9, 9, 9], hi = [-9, -9, -9];
  T.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
  const N = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / CUBO)), O = [0, 1, 2].map(k => (lo[k] + hi[k] - N[k] * CUBO) / 2);
  const M = N.map(v => v + 1), cubo = (x, y, z) => x + N[0] * (y + N[1] * z), quina = (x, y, z) => x + M[0] * (y + M[1] * z);
  const vivo = new Uint8Array(N[0] * N[1] * N[2]).fill(1), dentro = new Uint8Array(M[0] * M[1] * M[2]);

  for (let az = 0; az < 180; az += 7.5) for (const inc of [-50, -35, -22, -12, -6, -2, 2, 6, 12, 22, 35, 50]) {
    const ca = Math.cos(az * Math.PI / 180), sa = Math.sin(az * Math.PI / 180), ci = Math.cos(inc * Math.PI / 180), si = Math.sin(inc * Math.PI / 180);
    const pu = (x, z) => ca * z - sa * x, pv = (x, y, z) => ci * y - si * (ca * x + sa * z);
    const raio = Math.hypot(...hi.map((v, k) => Math.max(v, -lo[k]))) + 0.1, L = Math.ceil(2 * raio / PX);
    let R = new Uint8Array(L * L);
    for (let i = 0; i < T.length; i += 9) {
      const q = [0, 3, 6].map(k => [(pu(T[i + k], T[i + k + 2]) + raio) / PX, (pv(T[i + k], T[i + k + 1], T[i + k + 2]) + raio) / PX]);
      for (const [a, b] of q) R[Math.floor(a) + L * Math.floor(b)] = 1;
      const [A, B, C] = q, D = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
      if (Math.abs(D) < 1e-9) continue;
      const x1 = Math.max(A[0], B[0], C[0]), y1 = Math.max(A[1], B[1], C[1]);
      for (let y = Math.floor(Math.min(A[1], B[1], C[1])); y <= y1; y++) for (let x = Math.floor(Math.min(A[0], B[0], C[0])); x <= x1; x++) {
        const dx = x + 0.5 - A[0], dy = y + 0.5 - A[1];
        const s = ((B[0] - A[0]) * dy - dx * (B[1] - A[1])) / D, r = (dx * (C[1] - A[1]) - (C[0] - A[0]) * dy) / D;
        if (s >= -1e-6 && r >= -1e-6 && s + r <= 1 + 1e-6) R[x + L * y] = 1;
      }
    }
    for (const [voltas, valor] of [[TAPA, 1], [RECUA, 0]]) for (let volta = 0; volta < voltas; volta++) {
      const Q = R.slice();
      for (let i = L; i < R.length - L; i++) if (R[i] !== valor && (R[i - 1] === valor || R[i + 1] === valor || R[i - L] === valor || R[i + L] === valor)) Q[i] = valor;
      R = Q;
    }
    for (let z = 0; z < M[2]; z++) for (let y = 0; y < M[1]; y++) for (let x = 0; x < M[0]; x++) {
      const X = O[0] + x * CUBO, Y = O[1] + y * CUBO, Z = O[2] + z * CUBO;
      dentro[quina(x, y, z)] = R[Math.floor((pu(X, Z) + raio) / PX) + L * Math.floor((pv(X, Y, Z) + raio) / PX)];
    }
    for (let z = 0; z < N[2]; z++) for (let y = 0; y < N[1]; y++) for (let x = 0; x < N[0]; x++) {
      const i = cubo(x, y, z);
      for (let k = 0; vivo[i] && k < 8; k++) if (!dentro[quina(x + (k & 1), y + (k >> 1 & 1), z + (k >> 2))]) vivo[i] = 0;
    }
  }

  const S = new Int32Array(M[0] * M[1] * M[2]);
  for (let z = 1; z < M[2]; z++) for (let y = 1; y < M[1]; y++) for (let x = 1; x < M[0]; x++)
    S[quina(x, y, z)] = vivo[cubo(x - 1, y - 1, z - 1)] + S[quina(x - 1, y, z)] + S[quina(x, y - 1, z)] + S[quina(x, y, z - 1)]
      - S[quina(x - 1, y - 1, z)] - S[quina(x - 1, y, z - 1)] - S[quina(x, y - 1, z - 1)] + S[quina(x - 1, y - 1, z - 1)];
  const cheios = b => S[quina(b[3], b[4], b[5])] - S[quina(b[0], b[4], b[5])] - S[quina(b[3], b[1], b[5])] - S[quina(b[3], b[4], b[2])]
    + S[quina(b[0], b[1], b[5])] + S[quina(b[0], b[4], b[2])] + S[quina(b[3], b[1], b[2])] - S[quina(b[0], b[1], b[2])];
  const volume = b => (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]);
  const sobrou = [], candidatas = new Map();
  vivo.forEach((v, i) => { if (v) sobrou.push(i); });
  for (let t = 0; t < 16000; t++) {
    const i = sobrou[Math.floor(sorteio() * sobrou.length)], x = i % N[0], y = Math.floor(i / N[0]) % N[1], z = Math.floor(i / N[0] / N[1]);
    const b = [x, y, z, x + 1, y + 1, z + 1], pressa = [sorteio(), sorteio(), sorteio()], abertos = new Set([0, 1, 2, 3, 4, 5]);
    while (abertos.size) for (const L of [...abertos]) {
      if (sorteio() > 0.05 + pressa[L % 3] ** 2) continue;
      const c = b.slice(); c[L] += L < 3 ? -1 : 1;
      if (c[L] < 0 || c[L] > N[L % 3] || cheios(c) !== volume(c)) abertos.delete(L); else b[L] = c[L];
    }
    candidatas.set(b.join(), b);
  }

  /* retas de quem atira: em pé, agachado e de cima, de 5 a 19 m, em volta toda */
  const batem = [], livres = [], anel = [0, 1, 2, 3, 4, 5, 6, 7].map(k => [Math.cos(k * Math.PI / 4) * 0.02, Math.sin(k * Math.PI / 4) * 0.02]);
  while (batem.length < 12000 || livres.length < 12000) {
    const az = sorteio() * 2 * Math.PI, longe = 5 + sorteio() * 14, o = [Math.cos(az) * longe, chao + [1.62, 1, 1.62, 1, 4][Math.floor(sorteio() * 5)], Math.sin(az) * longe];
    const d = [0, 1, 2].map(k => lo[k] - 0.1 + sorteio() * (hi[k] - lo[k] + 0.2) - o[k]), len = Math.hypot(...d);
    for (let k = 0; k < 3; k++) d[k] /= len;
    const t = retaNaMalha(T, o, d);
    if (t < Infinity) { if (batem.length < 12000 && o[1] + d[1] * t > chao) batem.push([o, d]); continue; }
    if (livres.length >= 12000) continue;
    const h = Math.hypot(d[0], d[2]), lado = [-d[2] / h, 0, d[0] / h], cima = [-d[1] * d[0] / h, h, -d[1] * d[2] / h];
    if (anel.every(([a, b]) => retaNaMalha(T, o.map((v, k) => v + lado[k] * a + cima[k] * b), d) === Infinity)) livres.push([o, d]);
  }
  const C = [...candidatas.values()].map(b => ({
    min: [0, 1, 2].map(k => +(O[k] + b[k] * CUBO).toFixed(3)), max: [0, 1, 2].map(k => +(O[k] + b[k + 3] * CUBO).toFixed(3)), volume: volume(b),
  })).filter(c => !livres.some(([o, d]) => bateNaCaixa(c, o, d)));
  const cobre = C.map(c => { const l = []; batem.forEach(([o, d], r) => { if (bateNaCaixa(c, o, d)) l.push(r); }); return l; });
  const coberta = new Uint8Array(batem.length), saida = [];
  const usar = k => { saida.push([...C[k].min, ...C[k].max]); for (const r of cobre[k]) coberta[r] = 1; };
  const noMeio = C.map((c, k) => k).filter(k => [0, 2].every(e => C[k].min[e] < -0.2 && C[k].max[e] > 0.15)), teto = Math.max(...noMeio.map(k => C[k].max[1]));
  usar(noMeio.filter(k => C[k].max[1] > teto - 0.06).sort((a, b) => C[b].volume - C[a].volume)[0]);
  while (saida.length < MAX) {
    let ganho = 0, melhor = -1;
    cobre.forEach((l, k) => { let g = 0; for (const r of l) g += 1 - coberta[r]; if (g > ganho) { ganho = g; melhor = k; } });
    if (ganho < 5) break;
    usar(melhor);
  }
  console.log(`${tipo}: ${C.length} candidatas, ${saida.length} caixas, ${batem.length - coberta.reduce((a, v) => a + v, 0)} de ${batem.length} retas que batem no desenho passam`);
  return saida;
}

let js = `/* GERADO por scripts/caixas-dos-carros.mjs a partir dos modelos desenhados: não edite.
   Caixas de bala dos carros, no referencial do chassi: [x0, y0, z0, x1, y1, z1]. */
export const CAIXAS_DOS_CARROS = {\n`;
for (const tipo of Object.keys(CARROS)) js += `  ${tipo}: [\n${gerar(tipo, await triangulos(CARROS[tipo])).map(c => `    [${c.join(', ')}],\n`).join('')}  ],\n`;
fs.writeFileSync(new URL('js/caixas-carros.js', RAIZ), `${js}};\n`);
