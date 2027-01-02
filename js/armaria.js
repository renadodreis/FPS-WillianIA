//# allFunctionsCalledOnLoad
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
import { acabarArma, materialAcabado, MATERIAIS, DOBRA } from './acabamento.js';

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
  /* o ExtrudeGeometry só acerta o sentido dos FUROS quando o contorno de fora
     vem anti-horário: no outro, a parede do furo sai do avesso e não se desenha */
  const fora = pts.map(([z, y]) => new THREE.Vector2(z, y));
  const forma = new THREE.Shape(THREE.ShapeUtils.isClockWise(fora) ? fora.reverse() : fora);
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

/* A `dobra` da coronha (js/acabamento.js) anda por VÉRTICE: o triângulo que vai
   do punho à soleira atravessava a zona que curva sem vértice nela, e a face
   dobrava por cima de si mesma. Onde há FURO junto dela isso abre a madeira
   (2,4 % da vista na DMR). Aqui a peça ganha vértices nos planos dessa zona; a
   forma não muda. Só a DMR usa: nas outras a folga já está dentro do teto. */
const FATIAS = [0, 1 / 3, 2 / 3, 1].map(t => DOBRA.Z0 + (DOBRA.Z1 - DOBRA.Z0) * t);
function fatiar(g) {
  const P = g.attributes.position.array, N = g.attributes.normal.array;
  let tris = [];
  for (let i = 0; i < P.length; i += 9) tris.push([0, 3, 6].map(k => [P[i + k], P[i + k + 1], P[i + k + 2], N[i + k], N[i + k + 1], N[i + k + 2]]));
  if (!tris.some(t => t.some(v => v[2] > DOBRA.Z0) && t.some(v => v[2] < DOBRA.Z1))) return g;
  for (const z of FATIAS) {
    const novo = [];
    for (const t of tris) {
      const lado = t.map(v => (Math.abs(v[2] - z) < 1e-6 ? 0 : Math.sign(v[2] - z)));
      if (!(lado.includes(1) && lado.includes(-1))) { novo.push(t); continue; }
      const partes = { '1': [], '-1': [] };
      for (let k = 0; k < 3; k++) {
        const a = t[k], b = t[(k + 1) % 3], la = lado[k], lb = lado[(k + 1) % 3];
        if (la >= 0) partes[1].push(a);
        if (la <= 0) partes[-1].push(a);
        if (la * lb < 0) {
          // sempre do lado de menor z: a aresta vizinha acha o mesmo ponto, sem fresta
          const [u, v] = a[2] < b[2] ? [a, b] : [b, a], f = (z - u[2]) / (v[2] - u[2]), m = u.map((x, j) => x + (v[j] - x) * f);
          m[2] = z; partes[1].push(m); partes[-1].push(m);
        }
      }
      for (const q of Object.values(partes)) for (let k = 1; k + 1 < q.length; k++) novo.push([q[0], q[k], q[k + 1]]);
    }
    tris = novo;
  }
  const f = tris.flat();
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(f.flatMap(v => v.slice(0, 3)), 3))
    .setAttribute('normal', new THREE.Float32BufferAttribute(f.flatMap(v => v.slice(3)), 3));
}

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

/* o alvo pousa EM CIMA da massa: o topo dela fica este tanto abaixo da linha */
const RASO = 0.0004;

/* ---------------- 12 "TROVÃO": bomba, 18 pol, anel fantasma ----------------
   Proporções de uma 590 de serviço: 99 cm, cano de 46 cm, caixa de 21,5 × 7 ×
   3,8 cm. A linha de mira passa 6,1 cm acima do cano, como no fuzil: com 4,5 a
   caixa subia até o miolo da vista e tapava as pernas do alvo a 25 m. */
function trovao() {
  const Y = 0.055, MIRA = 0.116;                      // eixo do cano e linha de mira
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
    [perfil([[0.146, 0.070, 0], [0.168, 0.066], [0.200, 0.048], [0.236, 0.035], [0.300, 0.031], [0.462, 0.027, 0], [0.462, -0.092, 0],
      [0.440, -0.092], [0.330, -0.052], [0.268, -0.034], [0.247, -0.042], [0.252, -0.070], [0.262, -0.108], [0.250, -0.119], [0.219, -0.115],
      [0.207, -0.098], [0.196, -0.060], [0.182, -0.026], [0.164, -0.006], [0.146, 0.004, 0]], 0.030, { ch: 0.0085, voltas: 3, rc: 0.016 }), 'madeira'],
    [perfil([[0.460, 0.029], [0.478, 0.027], [0.481, -0.090], [0.460, -0.095]], 0.038, { ch: 0.006, voltas: 2 }), 'borracha'],
    // guarda-mato vazado
    [perfil([[0.178, 0.008], [0.182, -0.022], [0.172, -0.034], [0.110, -0.034], [0.094, -0.022], [0.082, 0.008]], 0.010, { ch: 0.0015, rc: 0.008,
      furos: [[[0.171, 0.004], [0.175, -0.021], [0.168, -0.029], [0.113, -0.029], [0.100, -0.020], [0.091, 0.004]]] }), 'aco'],
    // MASSA: rampa baixa e um poste de 2,6 mm; o topo dele é a linha de mira
    [perfil([[-0.462, Y + 0.009], [-0.512, Y + 0.009], [-0.512, MIRA - 0.0175], [-0.500, MIRA - 0.0175]], 0.0042, { ch: 0.0009 }), 'aco'],
    [perfil([[-0.500, MIRA - 0.019], [-0.509, MIRA - 0.019], [-0.509, MIRA - RASO], [-0.505, MIRA - RASO]], 0.0026, { ch: 0.0003 }), 'marfim'],
    // ALÇA: anel fino e largo num pé de 3 mm, com o parafuso de regulagem baixo
    [anel(0.0088, 0.0017, 0.005, 0, MIRA, 0.140), 'aco'],
    [perfil([[0.124, 0.073], [0.150, 0.073], [0.1425, MIRA - 0.0103], [0.1375, MIRA - 0.0103]], 0.0028, { ch: 0.0006 }), 'aco'],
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

/* LUNETA EM CONE. O olho que mira para a `OLHO` da ocular (é o recuo de
   js/xr/xrweapon.js e o `eyeRelief` do perfil), e dali um tubo reto fecha sobre si mesmo: com
   25 cm sobravam 47 % do diâmetro para ver o alvo. Aqui as duas paredes abrem
   junto com a linha do olho: a de dentro a 93-95 % do cone que passa pela borda
   da ocular (de fio para quem mira, não aparece) e a de fora abaixo de 100 %
   (some atrás da ocular). `r` é o raio de FORA da ocular, `comp` o comprimento. */
const OLHO = 0.20;
function luneta(y, z0, r, comp, { base = 0.07, larg = 0.012, mat = 'acoFosco' } = {}) {
  const cone = (z, f) => [z, f * r * (OLHO + z0 - z) / OLHO], z1 = z0 - comp, zi = t => z0 - comp * t;
  const casca = torno([cone(z1, 0.950), cone(z1, 0.990), cone(zi(0.80), 0.985), cone(zi(0.72), 0.975), cone(zi(0.24), 0.975), cone(zi(0.17), 0.990), [z0, r], [z0, 0.93 * r]],
    0, y, { seg: 28, fecha: false });
  const out = [[casca, mat]], raio = z => cone(z, 1)[1];
  for (const t of [0.34, 0.62]) {
    const z = zi(t), R = raio(z);
    out.push([torno([[z - 0.0055, R * 0.95], [z - 0.0055, R * 0.985], [z + 0.0055, R * 0.985], [z + 0.0055, R * 0.95]], 0, y, { seg: 28, fecha: false }), 'aco']);
    out.push([caixa(larg, y - R * 0.95 - base + 0.003, 0.011, 0, (y - R * 0.95 + base) / 2, z), 'aco']);
    // ajuste no pé, e não no tubo: a parede tem 2 mm, e ele furaria a vista por dentro
    out.push([gira(torno([[0, 0.0052], [0.0045, 0.0052], [0.0055, 0.0040]], 0, 0, { seg: 12 }), 0, Math.PI / 2, 0).translate(larg / 2, base + 0.006, z), mat]);
  }
  return out;
}
/* trilho dentado, baixo */
function trilho(z0, z1, y, larg = 0.017) {
  const pts = [], n = Math.round((z1 - z0) / 0.010);
  for (let i = 0; i < n; i++) { const z = z0 + i * 0.010; pts.push([z, y + 0.0042], [z + 0.0052, y + 0.0042], [z + 0.0056, y + 0.0018], [z + 0.0096, y + 0.0018]); }
  return [perfil([[z1, y - 0.002], [z0, y - 0.002], ...pts].reverse(), larg, { ch: 0.0008 }), 'aluminio'];
}
const guardaMato = (z0, z1, y, h, w = 0.009, mat = 'aluminio') => [perfil([[z1, y], [z1 + 0.003, y - h * 0.7], [z1 - 0.008, y - h], [z0 + 0.012, y - h], [z0, y - h * 0.6], [z0 - 0.004, y]], w, { ch: 0.0014, rc: 0.008,
  furos: [[[z1 - 0.005, y - 0.002], [z1 - 0.002, y - h * 0.68], [z1 - 0.010, y - h + 0.0045], [z0 + 0.014, y - h + 0.0045], [z0 + 0.005, y - h * 0.55], [z0 + 0.002, y - 0.002]]] }), mat];
const lingua = (z, y, mat = 'acoClaro') => ({ lista: [[perfil([[z - 0.004, y], [z + 0.005, y], [z + 0.004, y - 0.013], [z - 0.002, y - 0.025], [z - 0.006, y - 0.0245], [z - 0.0025, y - 0.013]], 0.006, { ch: 0.001 }), mat]], eixo: [0, y, z] });
/* anel de mira num pé fino, e a massa em poste. Os dois pés são LÂMINAS: ficam
   bem embaixo do ponto de mira, e com 8 mm o da massa cobria as pernas do alvo a 25 m */
const alca = (r, y, z, base, mat = 'aco') => [
  [anel(r, 0.0013, 0.0045, 0, y, z), mat],
  [perfil([[z - 0.014, base - 0.001], [z + 0.010, base - 0.001], [z + 0.0025, y - r - 0.0012], [z - 0.0025, y - r - 0.0012]], 0.0028, { ch: 0.0006 }), mat]];
const massa = (y, z, base, mat = 'aco', ponta = 'marfim') => [
  [perfil([[z + 0.030, base], [z - 0.006, base], [z - 0.006, y - 0.016], [z + 0.006, y - 0.016]], 0.0042, { ch: 0.0009 }), mat],
  [perfil([[z + 0.004, y - 0.018], [z - 0.0045, y - 0.018], [z - 0.0045, y - RASO], [z - 0.001, y - RASO]], 0.0025, { ch: 0.0003 }), ponta]];

/* ---------------- FUZIL "VAGALUME": carabina de assalto, 5,56 ---------------- */
function vagalume() {
  const Y = 0.045, MIRA = 0.112;
  const corpo = [
    [perfil([[0.168, 0.012], [0.168, 0.062], [0.160, 0.068], [-0.058, 0.068], [-0.062, 0.062], [-0.062, 0.014], [-0.050, 0.010]], 0.030, { ch: 0.005, voltas: 2 }), 'aluminio'],
    [perfil([[0.172, 0.018], [0.205, 0.010], [0.212, -0.006], [0.196, -0.016], [0.165, -0.016], [0.082, -0.014], [0.080, -0.046], [0.010, -0.050], [0.006, 0.014]], 0.026, { ch: 0.003, voltas: 2, rc: 0.006 }), 'aluminio'],
    trilho(-0.052, 0.150, 0.068),
    // janela de ejeção (o ferrolho anda atrás dela), defletor e botão de fechamento
    [caixa(0.0016, 0.021, 0.062, 0.0148, 0.044, 0.052), 'fosco'],
    [perfil([[0.086, 0.036], [0.100, 0.036], [0.090, 0.058], [0.084, 0.058]], 0.008, { x: 0.017, ch: 0.002 }), 'aluminio'],
    [torno([[0.108, 0.006], [0.130, 0.006], [0.133, 0.0045]], 0.0165, 0.050, { seg: 14 }), 'aco'],
    [caixa(0.036, 0.006, 0.012, 0, 0.0635, 0.176, { ch: 0.0018 }), 'aco'],                 // alavanca de armar
    [torno([[-0.055, 0.021], [-0.062, 0.023], [-0.070, 0.023], [-0.074, 0.018]], 0, Y, { seg: 18 }), 'aco'],
    // cano, bloco de gás e quebra-chamas de três janelas
    [torno([[-0.300, 0.0100], [-0.400, 0.0100], [-0.404, 0.0082], [-0.462, 0.0082], [-0.464, 0.0108], [-0.508, 0.0108], [-0.510, 0.0092], [-0.510, 0.0060], [-0.470, 0.0060]], 0, Y, { seg: 16 }), 'aco'],
    [perfil([[-0.352, 0.032], [-0.388, 0.032], [-0.388, 0.068], [-0.352, 0.068]], 0.020, { ch: 0.004, voltas: 2 }), 'aco'],
    ...massa(MIRA, -0.374, 0.066),
    ...alca(0.0086, MIRA, 0.138, 0.071),
    // punho
    [perfil([[0.170, -0.010], [0.210, 0.000], [0.215, -0.020], [0.238, -0.096], [0.232, -0.106], [0.205, -0.104], [0.199, -0.094], [0.186, -0.050], [0.176, -0.030]], 0.028, { ch: 0.007, voltas: 3, rc: 0.008 }), 'polimero'],
    // tubo da coronha e coronha de carabina: começa atrás do olho
    [torno([[0.166, 0.0170], [0.176, 0.0170], [0.178, 0.0140], [0.330, 0.0140]], 0, 0.040, { seg: 16 }), 'aluminio'],
    [perfil([[0.262, 0.060], [0.440, 0.060], [0.446, 0.052], [0.450, -0.066], [0.440, -0.072], [0.412, -0.050], [0.330, 0.002], [0.300, 0.018], [0.262, 0.020]], 0.036, { ch: 0.007, voltas: 2, rc: 0.012,
      furos: [[[0.350, 0.012], [0.425, 0.012], [0.425, -0.038]]] }), 'polimero'],
    [caixa(0.034, 0.128, 0.010, 0, -0.006, 0.452, { ch: 0.003 }), 'borracha'],
    guardaMato(0.100, 0.176, -0.012, 0.030),
  ];
  // guarda-mão em oitavo, com janelas dos dois lados
  corpo.push([torno([[-0.074, 0.0225], [-0.080, 0.0250], [-0.325, 0.0235], [-0.332, 0.0205]], 0, Y, { seg: 16 }), 'polimero']);
  for (let i = 0; i < 6; i++) for (const x of [-1, 1]) corpo.push([caixa(0.004, 0.009, 0.024, x * 0.0232, Y, -0.108 - i * 0.037, { ch: 0.001 }), 'fosco']);
  const mag = [[perfil([[0.074, -0.034], [0.072, -0.080], [0.060, -0.132], [0.046, -0.178], [-0.012, -0.164], [0.004, -0.118], [0.013, -0.072], [0.015, -0.034]], 0.021, { ch: 0.0025, rc: 0.012 }), 'aco'],
    [perfil([[0.050, -0.172], [0.045, -0.187], [-0.018, -0.171], [-0.013, -0.157]], 0.025, { ch: 0.002 }), 'borracha']];
  for (const d of [0, 0.014, 0.028]) mag.push([perfil([[0.062 - d, -0.052], [0.060 - d, -0.082], [0.044 - d, -0.146], [0.040 - d, -0.145], [0.055 - d, -0.082], [0.057 - d, -0.052]], 0.0228, { ch: 0.0006 }), 'fosco']);
  return { corpo, pecas: { mag: { lista: mag }, gatilho: lingua(0.146, -0.010), bolt: { lista: [[caixa(0.003, 0.015, 0.050, 0.0150, 0.044, 0.046, { ch: 0.0008 }), 'acoClaro']] } }, muzzle: [0, Y, -0.510] };
}

/* ---------------- DMR "FALCÃO": semi de precisão, cano longo, coronha vazada ---------------- */
function falcao() {
  const Y = 0.045, MIRA = 0.124;
  const corpo = [
    [perfil([[0.166, 0.004], [0.166, 0.058], [0.150, 0.068], [-0.070, 0.066], [-0.086, 0.058], [-0.086, 0.006], [-0.050, -0.002], [0.140, -0.004]], 0.036, { ch: 0.006, voltas: 2 }), 'aco'],
    [caixa(0.0016, 0.018, 0.078, 0.0178, 0.050, 0.040), 'fosco'],
    [torno([[-0.080, 0.0125], [-0.330, 0.0105], [-0.640, 0.0085], [-0.642, 0.0115], [-0.722, 0.0100], [-0.7225, 0.0062], [-0.660, 0.0062]], 0, Y, { seg: 16 }), 'aco'],
    [torno([[-0.080, 0.0060], [-0.395, 0.0060], [-0.400, 0.0050]], 0, Y + 0.014, { seg: 14 }), 'aco'],            // tubo de gás
    [perfil([[-0.385, 0.032], [-0.412, 0.032], [-0.412, 0.063], [-0.385, 0.063]], 0.020, { ch: 0.004, voltas: 2 }), 'aco'],
    // guarda-mão ventilado
    [perfil([[-0.088, 0.010], [-0.088, 0.058], [-0.368, 0.054], [-0.374, 0.046], [-0.374, 0.026], [-0.360, 0.018], [-0.120, 0.006]], 0.043, { ch: 0.009, voltas: 3, rc: 0.008 }), 'oliva'],
    // coronha com furo de polegar, onde o polegar do boneco passa (z 0,21-0,24); a barriga começa ACIMA da palma (era na altura dela: 5,7 cm de cabo atrás da mão)
    [fatiar(perfil([[0.158, 0.054, 0], [0.186, 0.038], [0.300, 0.029], [0.330, 0.040], [0.450, 0.042, 0], [0.450, -0.080, 0], [0.430, -0.080], [0.330, -0.046], [0.282, -0.034], [0.250, -0.033], [0.241, -0.046], [0.243, -0.106], [0.236, -0.116], [0.214, -0.112], [0.204, -0.090], [0.190, -0.046], [0.174, -0.016], [0.158, -0.004, 0]], 0.031, { ch: 0.009, voltas: 2, rc: 0.016,
      furos: [[[0.205, 0.013], [0.246, 0.013], [0.248, -0.016], [0.236, -0.021], [0.209, -0.020]]] })), 'oliva'],
    [caixa(0.037, 0.134, 0.018, 0, -0.015, 0.458, { ch: 0.005, voltas: 2 }), 'borracha'],
    guardaMato(0.094, 0.180, -0.002, 0.034, 0.010, 'aco'),
    ...luneta(MIRA, 0.140, 0.0227, 0.055, { base: 0.064, larg: 0.008 }),
    [caixa(0.018, 0.006, 0.180, 0, 0.0675, 0.010), 'aluminio'],
  ];
  for (let i = 0; i < 5; i++) for (const x of [-1, 1]) corpo.push([caixa(0.004, 0.012, 0.030, x * 0.0205, 0.034, -0.125 - i * 0.048, { ch: 0.0014 }), 'fosco']);
  const mag = [[perfil([[0.066, 0.002], [0.062, -0.050], [0.052, -0.088], [-0.020, -0.076], [-0.010, -0.040], [-0.006, 0.002]], 0.024, { ch: 0.003, rc: 0.008 }), 'aco'],
    [perfil([[0.054, -0.082], [0.051, -0.094], [-0.024, -0.081], [-0.021, -0.070]], 0.027, { ch: 0.002 }), 'borracha']];
  const bolt = [[caixa(0.003, 0.013, 0.070, 0.0180, 0.050, 0.040, { ch: 0.0008 }), 'acoClaro'],
    [gira(torno([[0, 0.0045], [0.022, 0.0045], [0.024, 0.0065], [0.034, 0.0065], [0.036, 0.004]], 0, 0, { seg: 14 }), 0, Math.PI / 2, 0).translate(0.017, 0.050, 0.010), 'acoClaro']];
  return { corpo, pecas: { mag: { lista: mag }, gatilho: lingua(0.148, -0.002), bolt: { lista: bolt } }, muzzle: [0, Y, -0.722] };
}

/* ---------------- BAZUCA "TROVOADA": tubo de 69 mm, ogiva de fora, mira de armar ---------------- */
function trovoada() {
  const X = 0.0575, Y = 0.040, MIRA = 0.115, XM = -0.072;
  const cano = (pts, o) => torno(pts.map(([z, r]) => [z, r * 0.89]), X, Y, o);
  const corpo = [
    [cano([[-0.400, 0.0350], [-0.400, 0.0405], [-0.385, 0.0410], [-0.375, 0.0385], [-0.060, 0.0385], [-0.055, 0.0420], [-0.030, 0.0420], [-0.025, 0.0385], [0.185, 0.0385], [0.198, 0.0405], [0.238, 0.0455], [0.241, 0.0455], [0.241, 0.0425], [0.198, 0.0350]], { seg: 24, fecha: false }), 'oliva'],
    [cano([[-0.330, 0.0392], [-0.310, 0.0392]], { seg: 24 }), 'alerta'], [cano([[0.160, 0.0392], [0.170, 0.0392]], { seg: 24 }), 'alerta'],
    // bloco do gatilho, punhos
    [perfil([[0.090, 0.010], [-0.060, 0.010], [-0.050, -0.034], [0.074, -0.034]], 0.030, { x: X, ch: 0.004, voltas: 2 }), 'aluminio'],
    [perfil([[0.020, -0.030], [0.054, -0.030], [0.060, -0.060], [0.066, -0.140], [0.056, -0.146], [0.026, -0.142], [0.020, -0.100]], 0.029, { x: X, ch: 0.008, voltas: 3, rc: 0.008 }), 'borracha'],
    [perfil([[-0.255, 0.009], [-0.205, 0.009], [-0.214, -0.030], [-0.212, -0.120], [-0.222, -0.130], [-0.244, -0.130], [-0.252, -0.120], [-0.250, -0.030]], 0.026, { x: X, ch: 0.007, voltas: 3, rc: 0.008 }), 'borracha'],
    guardaMato(-0.042, 0.022, -0.032, 0.032, 0.009),
    // apoio de ombro
    [perfil([[0.105, 0.009], [0.190, 0.009], [0.195, -0.016], [0.183, -0.028], [0.150, -0.018], [0.117, -0.026], [0.103, -0.016]], 0.050, { x: X, ch: 0.006, voltas: 2, rc: 0.010 }), 'borracha'],
    // braço da mira: sai para a esquerda, armado; alça e massa em quadro aberto
    [caixa(0.100, 0.010, 0.016, (X - 0.034 + XM) / 2 + 0.006, 0.062, 0.180, { ch: 0.002 }), 'aluminio'],
    [caixa(0.100, 0.010, 0.016, (X - 0.034 + XM) / 2 + 0.006, 0.062, -0.260, { ch: 0.002 }), 'aluminio'],
    [caixa(0.005, MIRA - 0.012 - 0.058, 0.010, XM, (MIRA - 0.012 + 0.058) / 2, 0.180, { ch: 0.001 }), 'aco'],
    [anel(0.0115, 0.0016, 0.005, XM, MIRA, 0.180), 'aco'],
    [caixa(0.004, MIRA - 0.012 - 0.058, 0.008, XM, (MIRA - 0.012 + 0.058) / 2, -0.260, { ch: 0.001 }), 'aco'],
    [perfil([[-0.256, MIRA - 0.016], [-0.264, MIRA - 0.016], [-0.264, MIRA - RASO], [-0.260, MIRA - RASO]], 0.0030, { x: XM, ch: 0.0003 }), 'marfim'],
  ];
  // a ogiva de fora: some no tiro e volta com a recarga
  const foguete = [
    [cano([[-0.220, 0.0300], [-0.375, 0.0300], [-0.382, 0.0340], [-0.405, 0.0340]], { seg: 20 }), 'oliva'],
    [cano([[-0.404, 0.0340], [-0.430, 0.0330], [-0.470, 0.0225], [-0.495, 0.0090], [-0.510, 0.0085], [-0.512, 0.0060]], { seg: 20 }), 'alerta']];
  return { corpo, pecas: { foguete: { lista: foguete }, gatilho: { lista: lingua(0, -0.032).lista.map(([g, m]) => [g.translate(X, 0, 0), m]), eixo: [X, -0.032, 0] } }, muzzle: [X, Y, -0.400] };
}

/* ---------------- PLASMA "VISITANTE": casco vivo, costelas e um esporão ---------------- */
function visitante() {
  const Y = 0.040, MIRA = 0.110;
  const corpo = [
    // casco: gota que engorda atrás, e o esporão que o fecha por cima
    [gira(torno([[0.205, 0.004], [0.190, 0.016], [0.150, 0.027], [0.095, 0.031], [0.030, 0.027], [-0.030, 0.019], [-0.070, 0.015]], 0, Y, { seg: 20 }), 0, 0, 0), 'quitina'],
    [perfil([[0.200, 0.066, 0], [0.150, 0.075], [0.090, 0.073], [0.000, 0.060], [-0.080, 0.044], [-0.130, 0.040], [-0.080, 0.056], [0.010, 0.078], [0.090, 0.088], [0.150, 0.087], [0.202, 0.079, 0]], 0.012, { ch: 0.004, voltas: 2, rc: 0.020 }), 'osso'],
    [perfil([[0.080, 0.018], [0.040, 0.004], [-0.020, -0.020], [-0.090, -0.028], [-0.150, -0.014], [-0.090, -0.040], [-0.010, -0.040], [0.050, -0.016], [0.100, 0.004]], 0.014, { ch: 0.005, voltas: 2, rc: 0.020 }), 'osso'],
    // punho em garra
    [perfil([[0.130, 0.018], [0.180, 0.022], [0.196, -0.010], [0.214, -0.070], [0.234, -0.110], [0.216, -0.122], [0.186, -0.112], [0.168, -0.070], [0.152, -0.028]], 0.030, { ch: 0.012, voltas: 3, rc: 0.018 }), 'quitina'],
    // canhão: três costelas que apertam o núcleo
    [torno([[-0.070, 0.0125], [-0.250, 0.0090], [-0.262, 0.0140], [-0.300, 0.0175], [-0.305, 0.0150], [-0.290, 0.0110]], 0, Y, { seg: 18 }), 'quitina'],
    ...alca(0.0125, MIRA, 0.105, 0.080, 'osso'),
    ...massa(MIRA, -0.225, 0.045, 'osso', 'plasma'),
  ];
  for (let i = 0; i < 4; i++) corpo.push([anel(0.0105 - i * 0.0004, 0.0062 - i * 0.0006, 0.010, 0, Y, -0.095 - i * 0.035, 18), i % 2 ? 'osso' : 'plasma']);
  for (const x of [-1, 1]) corpo.push([gira(torno([[0.150, 0.003], [0.110, 0.0045], [0.020, 0.0040], [-0.040, 0.0025]], 0, 0, { seg: 14 }), 0, x * -0.09, 0).translate(x * 0.0275, Y + 0.008, 0), 'plasma']);
  return { corpo, pecas: { gatilho: { lista: [[perfil([[0.118, 0.006], [0.128, 0.006], [0.124, -0.016], [0.112, -0.024], [0.116, -0.008]], 0.007, { ch: 0.002 }), 'osso']], eixo: [0, 0.006, 0.122] } }, muzzle: [0, Y, -0.305] };
}

/* ---------------- FACA "AURORA": lâmina de clipe, guarda de latão, cabo de nogueira ---------------- */
function aurora() {
  const corpo = [
    [perfil([[-0.045, 0.010], [-0.045, 0.036], [-0.155, 0.036], [-0.205, 0.028], [-0.262, 0.012], [-0.225, -0.002], [-0.180, -0.008], [-0.060, -0.008], [-0.055, 0.000]], 0.0046, { ch: 0.0021 }), 'acoClaro'],
    [perfil([[-0.070, 0.024], [-0.150, 0.024], [-0.160, 0.021], [-0.150, 0.018], [-0.070, 0.018]], 0.0050, { ch: 0.0004 }), 'aco'],       // sulco
    [perfil([[-0.046, -0.022], [-0.034, -0.026], [-0.034, 0.044], [-0.046, 0.048]], 0.022, { ch: 0.004, voltas: 2, rc: 0.006 }), 'latao'],
    [perfil([[-0.036, -0.010], [-0.036, 0.034], [0.000, 0.032], [0.040, 0.034], [0.074, 0.028], [0.080, 0.006], [0.074, -0.018], [0.040, -0.014], [0.010, -0.018]], 0.026, { ch: 0.009, voltas: 3, rc: 0.012 }), 'madeira'],
    [perfil([[0.072, -0.018], [0.084, -0.020], [0.090, 0.006], [0.084, 0.030], [0.072, 0.028]], 0.024, { ch: 0.005, voltas: 2, rc: 0.006 }), 'latao'],
  ];
  for (const z of [-0.012, 0.022, 0.054]) corpo.push([gira(torno([[-0.0138, 0.0032], [0.0138, 0.0032]], 0, 0, { seg: 14 }), 0, Math.PI / 2, 0).translate(0, 0.008, z), 'latao']);
  return { corpo, pecas: {}, muzzle: [0, 0.012, -0.262] };
}

/* ---------------- SNIPER "AGULHA": ferrolho, chassi de gelo, cano de caneta ---------------- */
function agulha() {
  const Y = 0.045, MIRA = 0.115;
  const corpo = [
    [torno([[0.150, 0.0165], [0.140, 0.0185], [-0.080, 0.0185], [-0.090, 0.0150]], 0, Y, { seg: 18 }), 'aco'],
    [caixa(0.003, 0.014, 0.074, 0.0175, 0.050, 0.030), 'fosco'],
    [torno([[-0.085, 0.0145], [-0.150, 0.0120], [-0.640, 0.0080], [-0.642, 0.0130], [-0.655, 0.0135], [-0.668, 0.0095], [-0.676, 0.0135], [-0.690, 0.0135], [-0.702, 0.0095], [-0.710, 0.0125], [-0.725, 0.0120], [-0.7255, 0.0058], [-0.650, 0.0058]], 0, Y, { seg: 16 }), 'acoFosco'],
    // chassi: berço de alumínio claro, fino e reto
    [perfil([[0.180, 0.034], [0.180, 0.006], [0.150, -0.014], [0.078, -0.016], [-0.040, -0.014], [-0.070, 0.002], [-0.330, 0.014], [-0.345, 0.022], [-0.345, 0.036], [-0.330, 0.040]], 0.036, { ch: 0.006, voltas: 2, rc: 0.006 }), 'gelo'],
    // punho e coronha de esqueleto
    [perfil([[0.158, 0.000], [0.200, 0.004], [0.206, -0.016], [0.226, -0.092], [0.220, -0.104], [0.192, -0.104], [0.186, -0.092], [0.176, -0.044], [0.164, -0.022]], 0.028, { ch: 0.008, voltas: 3, rc: 0.010 }), 'borracha'],
    [perfil([[0.176, 0.034], [0.290, 0.030], [0.450, 0.044], [0.450, -0.086], [0.432, -0.086], [0.420, -0.058], [0.300, -0.010], [0.176, 0.004]], 0.022, { ch: 0.004, voltas: 2, rc: 0.010,
      furos: [[[0.300, 0.014], [0.425, 0.026], [0.425, -0.040], [0.310, 0.004]]] }), 'gelo'],
    [caixa(0.030, 0.138, 0.014, 0, -0.020, 0.456, { ch: 0.004, voltas: 2 }), 'borracha'],
    [perfil([[0.290, 0.030], [0.400, 0.034], [0.396, 0.050], [0.296, 0.048]], 0.030, { ch: 0.007, voltas: 2, rc: 0.006 }), 'borracha'],
    guardaMato(0.094, 0.170, -0.012, 0.032, 0.009, 'gelo'),
    ...luneta(MIRA, 0.150, 0.0232, 0.100, { base: 0.062 }),
  ];
  for (let i = 0; i < 6; i++) for (const x of [-1, 1]) corpo.push([caixa(0.003, 0.008, 0.026, x * 0.0175, 0.022, -0.100 - i * 0.038, { ch: 0.001 }), 'fosco']);
  const mag = [[perfil([[0.066, -0.010], [0.064, -0.074], [-0.014, -0.070], [-0.012, -0.010]], 0.022, { ch: 0.003 }), 'aco'], [caixa(0.026, 0.009, 0.084, 0, -0.075, 0.025, { ch: 0.002 }), 'borracha']];
  const bolt = [[torno([[0.150, 0.0090], [0.176, 0.0090], [0.186, 0.0120], [0.194, 0.0105]], 0, Y, { seg: 16 }), 'acoClaro'],
    [caixa(0.003, 0.010, 0.066, 0.0178, 0.050, 0.030, { ch: 0.0008 }), 'acoClaro'],
    [gira(torno([[0, 0.0042], [0.034, 0.0036], [0.036, 0.0080], [0.048, 0.0095], [0.056, 0.0060]], 0, 0, { seg: 14 }), 0.55, Math.PI / 2, 0, 0, 0, 0).translate(0.012, 0.040, 0.128), 'acoClaro']];
  return { corpo, pecas: { mag: { lista: mag }, gatilho: lingua(0.140, -0.012), bolt: { lista: bolt } }, muzzle: [0, Y, -0.725] };
}

/* ---------------- 12 "RAJADA": automática curta, dois tubos e camisa furada ---------------- */
function rajada() {
  const Y = 0.050, MIRA = 0.116;
  const corpo = [
    [perfil([[0.164, 0.006], [0.164, 0.060], [0.150, 0.072], [-0.070, 0.072], [-0.080, 0.064], [-0.080, -0.010], [0.060, -0.012], [0.140, -0.004]], 0.044, { ch: 0.005, voltas: 2 }), 'polimeroPreto'],
    [caixa(0.0016, 0.024, 0.074, 0.0218, 0.046, 0.030), 'fosco'],
    trilho(-0.060, 0.090, 0.072),
    [torno([[-0.070, 0.0120], [-0.420, 0.0120], [-0.422, 0.0150], [-0.450, 0.0150], [-0.4505, 0.0095], [-0.410, 0.0095]], 0, Y, { seg: 18 }), 'aco'],
    // camisa do cano
    [torno([[-0.078, 0.0215], [-0.082, 0.0225], [-0.300, 0.0225], [-0.304, 0.0205], [-0.304, 0.0185], [-0.078, 0.0185]], 0, Y, { seg: 18, fecha: false }), 'acoFosco'],
    // dois tubos de munição, lado a lado
    ...[-1, 1].map(x => [torno([[-0.075, 0.0128], [-0.372, 0.0128], [-0.374, 0.0142], [-0.392, 0.0142], [-0.396, 0.010]], x * 0.0142, 0.0125, { seg: 16 }), 'aco']),
    [perfil([[-0.352, 0.000], [-0.336, 0.000], [-0.336, 0.066], [-0.352, 0.066]], 0.034, { ch: 0.005, voltas: 2 }), 'alerta'],
    // empunhadura dianteira vertical
    [perfil([[-0.198, 0.006], [-0.140, 0.006], [-0.148, -0.014], [-0.150, -0.100], [-0.158, -0.108], [-0.182, -0.108], [-0.190, -0.100], [-0.188, -0.014]], 0.032, { ch: 0.008, voltas: 3, rc: 0.008 }), 'borracha'],
    // punho e coronha rebatível de vergalhão
    [perfil([[0.158, 0.000], [0.206, 0.004], [0.212, -0.018], [0.236, -0.098], [0.230, -0.108], [0.202, -0.108], [0.196, -0.096], [0.182, -0.046], [0.166, -0.022]], 0.030, { ch: 0.008, voltas: 3, rc: 0.010 }), 'borracha'],
    [caixa(0.030, 0.044, 0.016, 0, 0.036, 0.170, { ch: 0.003 }), 'aco'],
    [perfil([[0.176, 0.048], [0.436, 0.042], [0.436, 0.032], [0.176, 0.038]], 0.010, { ch: 0.003, voltas: 2 }), 'aco'],
    [perfil([[0.176, 0.032], [0.436, -0.060], [0.436, -0.070], [0.176, 0.022]], 0.010, { ch: 0.003, voltas: 2 }), 'aco'],
    [caixa(0.030, 0.118, 0.010, 0, -0.014, 0.440, { ch: 0.003 }), 'borracha'],
    guardaMato(0.092, 0.170, -0.004, 0.034, 0.010, 'polimeroPreto'),
    ...alca(0.0090, MIRA, 0.128, 0.071), [caixa(0.014, 0.005, 0.034, 0, 0.0735, 0.128), 'aco'],
    ...massa(MIRA, -0.400, 0.060, 'aco', 'alerta'),
  ];
  for (let i = 0; i < 5; i++) for (const a of [-1.1, 0, 1.1]) corpo.push([gira(torno([[0, 0.0055], [0.0012, 0.0055]], 0, 0, { seg: 14 }), -Math.PI / 2, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationZ(a).setPosition(-Math.sin(a) * 0.0222, Y + Math.cos(a) * 0.0222, -0.105 - i * 0.040)), 'fosco']);
  // alavanca do ferrolho: vai e volta a cada tiro
  const pump = [[caixa(0.003, 0.018, 0.062, 0.0222, 0.046, 0.030, { ch: 0.0008 }), 'acoClaro'],
    [caixa(0.026, 0.008, 0.012, 0.034, 0.050, 0.004, { ch: 0.002, voltas: 2 }), 'acoClaro']];
  return { corpo, pecas: { pump: { lista: pump }, gatilho: lingua(0.138, -0.004) }, muzzle: [0, Y, -0.450], maoSolta: true };
}

/* a munição solta, deitada em Z e centrada na origem: o estojo que salta da
   arma e o cartucho que a mão leva à porta */
export function forjarEstojo(doze, cheio) {
  return forjarPeca(doze ? cartucho(0, 0, 0, 'z') : [[torno([[-0.022, 0.0054], [-0.0205, 0.0054], [-0.0200, 0.0046], [-0.0185, 0.0054], [0.010, 0.0054], [0.014, 0.0034], [0.022, 0.0034]], 0, 0, { seg: 14 }), 'latao']], cheio ? 'cartucho' : 'estojo');
}

const FORJAS = [vagalume, trovao, falcao, trovoada, visitante, aurora, agulha, rajada];
export const temForja = idx => !!FORJAS[idx];

/* devolve { corpo: Mesh, pecas: { nome: { malha, eixo } }, muzzle } no espaço da arma */
export function forjar(idx) {
  const f = FORJAS[idx](), pecas = {};
  for (const [nome, p] of Object.entries(f.pecas)) pecas[nome] = { malha: forjarPeca(p.lista, 'forja-' + nome), eixo: p.eixo || null };
  return { corpo: forjarPeca(f.corpo, 'forja-corpo'), pecas, muzzle: f.muzzle, maoSolta: !!f.maoSolta };
}
