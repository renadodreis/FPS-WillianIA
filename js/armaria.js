/* ================================================================
   ARMARIA — as armas modeladas por código.

   POR QUÊ. O dono, no headset: "armas que tampam a visão, miras que estão
   tapadas"; "a 12 é a arma mais bugada, tapa toda a visão, mira zoada". Os GLBs
   eram desenho de vitrine: a 12 tinha 11 cm da mira ao cano, um trilho serrado
   de 5 cm de largura na frente do olho e nenhuma alça para olhar através.
   Aqui a arma nasce DA LINHA DE MIRA: primeiro o anel e a massa, depois o
   corpo, que tem de caber embaixo deles.

   AS REGRAS DE QUEM DESENHA AQUI
   · unidade = metro, no espaço do `gun.group`: −Z é o cano, +Y é cima, e a
     mão direita fica em z ≈ 0,2. As medidas são de arma real.
   · nada desenhado entra no cone que vai do anel à massa da frente.
   · uma malha por peça que se MEXE, e um material só para todas as armas
     (js/acabamento.js): a arma inteira sai em 3 a 5 comandos de desenho.
   · nada consome o `Math.random` seedado: quem chama envolve em `noSeed`.
   ================================================================ */
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { acabarArma, materialAcabado, MATERIAIS } from './acabamento.js';

const VINCO = 0.62;                     // rad: abaixo disto a dobra é curva, não quina

/* fechada e com a face para fora, venha o contorno em que sentido vier */
function paraFora(g) {
  g = g.index ? g.toNonIndexed() : g;
  const p = g.attributes.position.array;
  let vol = 0;
  for (let i = 0; i < p.length; i += 9)
    vol += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7])
      - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6])
      + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
  if (vol < 0) for (let i = 0; i < p.length; i += 9)
    for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; }
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  return toCreasedNormals(g, VINCO);
}

/* arredonda as quinas do contorno com `rc` de alcance; [z, y, 0] fica viva */
function arredonda(pts, rc) {
  if (!rc) return pts;
  const out = [], n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], r = p[2] === undefined ? rc : p[2];
    const da = Math.hypot(a[0] - p[0], a[1] - p[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]);
    if (!r) { out.push(p); return; }
    const u = Math.min(r, da * 0.48) / da, v = Math.min(r, db * 0.48) / db;
    const A = [p[0] + (a[0] - p[0]) * u, p[1] + (a[1] - p[1]) * u], B = [p[0] + (b[0] - p[0]) * v, p[1] + (b[1] - p[1]) * v];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4, m = (1 - t) * (1 - t), q = 2 * t * (1 - t), w = t * t;
      out.push([A[0] * m + p[0] * q + B[0] * w, A[1] * m + p[1] * q + B[1] * w]);
    }
  });
  return out;
}

/* PERFIL: o contorno da peça vista de lado ([z, y]…), com `larg` de espessura
   em X, cantos chanfrados. `furos` são contornos vazados. */
export function perfil(pts, larg, { x = 0, ch = 0.002, voltas = 1, furos = [], rc = 0 } = {}) {
  pts = arredonda(pts, rc);
  furos = furos.map(f => arredonda(f, rc));
  const forma = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  for (const f of furos) forma.holes.push(new THREE.Path(f.map(([z, y]) => new THREE.Vector2(z, y))));
  const c = Math.min(ch, larg * 0.49);
  const g = new THREE.ExtrudeGeometry(forma, { depth: larg - 2 * c, steps: 1, curveSegments: 4,
    bevelEnabled: c > 0, bevelThickness: c, bevelSize: c, bevelOffset: -c, bevelSegments: voltas });
  g.translate(0, 0, -(larg - 2 * c) / 2);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)));
  g.translate(x, 0, 0);
  return paraFora(g);
}
export const caixa = (w, h, d, x, y, z, op = {}) =>
  perfil([[z - d / 2, y - h / 2], [z + d / 2, y - h / 2], [z + d / 2, y + h / 2], [z - d / 2, y + h / 2]], w, { x, ch: 0.0012, ...op });

/* TORNO: sólido de revolução em torno do eixo Z que passa por (x, y);
   `pts` = [z, raio]… Contorno que volta por dentro faz tubo oco. */
export function torno(pts, x, y, { seg = 16, fecha = true } = {}) {
  const p = pts.map(([z, r]) => new THREE.Vector2(Math.max(r, 0), z));
  if (fecha) {
    if (p[0].x > 0) p.unshift(new THREE.Vector2(0, p[0].y));
    if (p[p.length - 1].x > 0) p.push(new THREE.Vector2(0, p[p.length - 1].y));
  } else p.push(p[0].clone());
  const g = new THREE.LatheGeometry(p, seg);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, 0);
  return paraFora(semDegenerado(g));
}
/* o torno que toca o eixo gera triângulo de área zero, e ele vira quina falsa */
function semDegenerado(g) {
  const n = g.index ? g.toNonIndexed() : g, p = n.attributes.position, fica = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    if (b.sub(a).cross(c.sub(a)).lengthSq() > 1e-18) for (let k = 0; k < 9; k++) fica.push(p.array[i * 3 + k]);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(fica, 3));
}
/* anel vertical (a alça): furo de raio `r`, aro de `e`, `d` de fundo */
export const anel = (r, e, d, x, y, z, seg = 24) =>
  torno([[z - d / 2, r], [z - d / 2, r + e * 0.7], [z - d / 4, r + e], [z + d / 4, r + e], [z + d / 2, r + e * 0.7], [z + d / 2, r]], x, y, { seg, fecha: false });
export const gira = (g, rx, ry, rz, cx = 0, cy = 0, cz = 0) => g.translate(-cx, -cy, -cz)
  .applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))).translate(cx, cy, cz);

/* junta as peças [geometria, material] numa malha só, já com o acabamento */
export function forjarPeca(lista, nome) {
  const g = mergeGeometries(lista.map(([geo, mat]) =>
    acabarArma(new THREE.Mesh(geo), { material: typeof mat === 'string' ? MATERIAIS[mat] : mat }).geometry));
  const m = new THREE.Mesh(g, materialAcabado());
  m.name = nome;
  m.castShadow = m.receiveShadow = false;
  m.frustumCulled = false;
  m.userData.importedWeaponModel = true;
  return m;
}

/* cartucho calibre 12 em pé ou deitado: copo vermelho, base de latão */
function cartucho(x, y, z, eixo = 'y') {
  const s = 0.031, copo = torno([[-s + 0.014, 0.0102], [s - 0.003, 0.0102], [s, 0.0085]], 0, 0, { seg: 14 });
  const base = torno([[-s, 0.0112], [-s + 0.0015, 0.0112], [-s + 0.002, 0.0104], [-s + 0.0142, 0.0104]], 0, 0, { seg: 14 });
  for (const g of [copo, base]) { if (eixo === 'y') g.rotateX(-Math.PI / 2); g.translate(x, y, z); }
  return [[copo, 'cartucho'], [base, 'latao']];
}

/* ---------------- 12 "TROVÃO": bomba, 18 pol, anel fantasma ----------------
   Proporções de uma 590 de serviço: 99 cm, cano de 46 cm, caixa de 21,5 × 7 ×
   3,8 cm. A linha de mira passa 4,5 cm acima do cano (eram 11,3). */
function trovao() {
  const Y = 0.055, MIRA = 0.100;                      // eixo do cano e linha de mira
  const corpo = [
    // caixa de culatra: fundo reto, topo arredondado, ombro na frente
    [perfil([[0.158, 0.012], [0.158, 0.064], [0.148, 0.075], [-0.050, 0.075], [-0.062, 0.068], [-0.062, 0.004], [0.078, 0.002], [0.140, 0.004]], 0.038, { ch: 0.006, voltas: 3 }), 'aco'],
    // janela de ejeção e o ferrolho lá dentro
    [caixa(0.002, 0.024, 0.070, 0.0186, 0.050, 0.045), 'fosco'],
    [caixa(0.003, 0.015, 0.050, 0.0186, 0.051, 0.052, { ch: 0.0008 }), 'acoClaro'],
    // cano com coroa na boca, e a boca é um FURO
    [torno([[-0.055, 0.0135], [-0.075, 0.0135], [-0.085, 0.0112], [-0.514, 0.0112], [-0.519, 0.0122], [-0.525, 0.0122], [-0.5255, 0.0093], [-0.485, 0.0093]], 0, Y, { seg: 18 }), 'aco'],
    // tubo de munição, bujão e a abraçadeira que o prende ao cano
    [torno([[-0.055, 0.0128], [-0.452, 0.0128], [-0.453, 0.0145], [-0.476, 0.0145], [-0.482, 0.010]], 0, 0.0195, { seg: 18 }), 'aco'],
    [perfil([[-0.436, 0.006], [-0.420, 0.006], [-0.420, 0.068], [-0.436, 0.068]], 0.014, { ch: 0.003 }), 'aco'],
    // coronha com punho de pistola, numa peça só
    [perfil([[0.146, 0.070, 0], [0.172, 0.068], [0.205, 0.056], [0.240, 0.043], [0.300, 0.037], [0.462, 0.031, 0], [0.462, -0.092, 0],
      [0.440, -0.092], [0.330, -0.052], [0.268, -0.034], [0.247, -0.042], [0.252, -0.070], [0.262, -0.108], [0.250, -0.119], [0.219, -0.115],
      [0.207, -0.098], [0.196, -0.060], [0.182, -0.026], [0.164, -0.006], [0.146, 0.004, 0]], 0.036, { ch: 0.0095, voltas: 3, rc: 0.02 }), 'madeira'],
    [perfil([[0.460, 0.033], [0.478, 0.031], [0.481, -0.090], [0.460, -0.095]], 0.038, { ch: 0.006, voltas: 2 }), 'borracha'],
    // guarda-mato vazado
    [perfil([[0.178, 0.008], [0.182, -0.022], [0.172, -0.034], [0.110, -0.034], [0.094, -0.022], [0.082, 0.008]], 0.010, { ch: 0.0015, rc: 0.008,
      furos: [[[0.171, 0.004], [0.175, -0.021], [0.168, -0.029], [0.113, -0.029], [0.100, -0.020], [0.091, 0.004]]] }), 'aco'],
    // MASSA: rampa baixa e um poste de 2,6 mm; o topo dele é a linha de mira
    [perfil([[-0.470, Y + 0.009], [-0.512, Y + 0.009], [-0.512, 0.0805], [-0.500, 0.0805]], 0.009, { ch: 0.0015 }), 'aco'],
    [perfil([[-0.500, 0.079], [-0.509, 0.079], [-0.509, MIRA], [-0.505, MIRA]], 0.0026, { ch: 0.0003 }), 'marfim'],
    // ALÇA: anel fino e largo num pé de 5 mm, com o parafuso de regulagem baixo
    [anel(0.0088, 0.0017, 0.005, 0, MIRA, 0.140), 'aco'],
    [perfil([[0.124, 0.073], [0.150, 0.073], [0.1425, 0.0897], [0.1375, 0.0897]], 0.005, { ch: 0.0008 }), 'aco'],
    [caixa(0.016, 0.005, 0.030, 0, 0.0765, 0.137), 'aco'],
    // porta-cartuchos na lateral ESQUERDA: a face que o jogador vê
    [caixa(0.004, 0.030, 0.118, -0.0205, 0.034, 0.030), 'borracha'],
    [caixa(0.007, 0.009, 0.118, -0.0235, 0.040, 0.030), 'borracha'],
  ];
  for (let i = 0; i < 4; i++) corpo.push(...cartucho(-0.0325, 0.036, -0.013 + i * 0.0285));
  // telha: madeira com frisos, abraça o tubo
  const telha = [[perfil([[-0.158, 0.000], [-0.168, -0.009], [-0.330, -0.009], [-0.342, 0.002], [-0.342, 0.034], [-0.330, 0.040], [-0.170, 0.040], [-0.158, 0.034]], 0.045, { ch: 0.010, voltas: 3, rc: 0.008 }), 'madeira']];
  for (let i = 0; i < 9; i++) telha.push([caixa(0.0465, 0.022, 0.005, 0, 0.0135, -0.186 - i * 0.016, { ch: 0.0015 }), 'madeiraEscura']);
  for (const x of [-0.0165, 0.0165]) telha.push([caixa(0.003, 0.007, 0.110, x, 0.030, -0.105, { ch: 0.0006 }), 'acoClaro']);
  const gatilho = [[perfil([[0.134, 0.004], [0.143, 0.004], [0.142, -0.010], [0.136, -0.023], [0.132, -0.0225], [0.1355, -0.010]], 0.006, { ch: 0.001 }), 'acoClaro']];
  return { corpo, pecas: { pump: { lista: telha }, gatilho: { lista: gatilho, eixo: [0, 0.004, 0.138] } }, muzzle: [0, Y, -0.525] };
}

const FORJAS = { 1: trovao };
export const temForja = idx => !!FORJAS[idx];

/* devolve { corpo: Mesh, pecas: { nome: { malha, eixo } }, muzzle } no espaço da arma */
export function forjar(idx) {
  const f = FORJAS[idx](), pecas = {};
  for (const [nome, p] of Object.entries(f.pecas)) pecas[nome] = { malha: forjarPeca(p.lista, 'forja-' + nome), eixo: p.eixo || null };
  return { corpo: forjarPeca(f.corpo, 'forja-corpo'), pecas, muzzle: f.muzzle, maoSolta: !!f.maoSolta };
}
