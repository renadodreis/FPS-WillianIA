/* ================================================================
   A FORMA DOS INIMIGOS DO SOLO: soldado (com o Executivo), esqueleto, zumbi e
   robô, modelados por código, uma geometria por espécie.

   Duas peças bastam: o TUBO (pilha de anéis arredondados, normal alisada) e o
   BLOCO (caixa de canto chanfrado). É o mesmo vocabulário do soldado online
   (js/bonecoforma.js), que é a régua de acabamento do jogo.

   Toda peça nasce no referencial do OSSO dela: a origem é a junta, o membro
   desce em -Y e a frente é +Z (o inimigo olha para +Z, ao contrário do jogador).
   O tamanho sai das esferas de acerto: quem confere, dos dois lados, é
   test/corpos-inimigos.test.js.
   ================================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const OSSOS = Object.freeze(['pelve', 'torso', 'cabeca', 'bracoE', 'antebracoE', 'bracoD', 'antebracoD',
  'coxaE', 'canelaE', 'peE', 'coxaD', 'canelaD', 'peD', 'arma']);
export const O = Object.freeze(Object.fromEntries(OSSOS.map((k, i) => [k, i])));

/* CLASSE: peça que só alguns vestem (bit na máscara de cada um) */
export const CLASSE = Object.freeze({ SOLDADO: 1, EXECUTIVO: 2, COLETE: 4, FOGO: 8, MOCHILA: 16 });

/* medidas do rig por espécie, em metros antes da escala do grupo.
   quadril = coxa + canela + tornozelo; ombro e pescoço contam do quadril */
export const MEDIDAS = Object.freeze({
  soldado: { coxa: 0.47, canela: 0.45, tornozelo: 0.09, quadrilX: 0.13, pescoco: 0.62, ombroX: 0.3, ombroY: 0.5, braco: 0.31, antebraco: 0.3 },
  esqueleto: { coxa: 0.46, canela: 0.45, tornozelo: 0.07, quadrilX: 0.12, pescoco: 0.58, ombroX: 0.26, ombroY: 0.49, braco: 0.32, antebraco: 0.31 },
  zumbi: { coxa: 0.45, canela: 0.43, tornozelo: 0.08, quadrilX: 0.14, pescoco: 0.6, ombroX: 0.29, ombroY: 0.5, braco: 0.32, antebraco: 0.33 },
  robo: { coxa: 0.42, canela: 0.46, tornozelo: 0.12, quadrilX: 0.21, pescoco: 0.7, ombroX: 0.45, ombroY: 0.52, braco: 0.3, antebraco: 0.36 },
});

function oficina() {
  const partes = [], m4 = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion();
  const p = new THREE.Vector3(), um = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  /* mat: { cor, rug, metal, brilho } — `tinge`: a cor do indivíduo multiplica a da peça */
  function peca(geo, osso, mat, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, tom = 1, classe = 0, tinge = mat.tinge || 0 } = {}) {
    geo.applyMatrix4(m4.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), um));
    const n = geo.attributes.position.count, nor = geo.attributes.normal, t0 = geo.attributes.tom;
    const enche = (nome, ...v) => {
      const a = new Float32Array(n * v.length);
      for (let i = 0; i < a.length; i++) a[i] = v[i % v.length];
      geo.setAttribute(nome, new THREE.BufferAttribute(a, v.length));
      return a;
    };
    enche('aPeca', O[osso], classe, tinge);
    enche('aSup', mat.rug ?? 0.8, mat.metal || 0);
    c.setHex(mat.cor);
    const cor = enche('aCor', c.r, c.g, c.b);
    for (let i = 0; i < n; i++) {             // a face de baixo é mais escura: a sombra do corpo nele mesmo
      const k = tom * (t0 ? t0.getX(i) : 1) * (1 - 0.32 * Math.max(0, -nor.getY(i)));
      for (let j = 0; j < 3; j++) cor[i * 3 + j] *= k;
    }
    geo.deleteAttribute('tom');
    c.setHex(mat.brilho || 0).multiplyScalar(mat.forca ?? 1); enche('aBrilho', c.r, c.g, c.b);
    partes.push(geo);
  }
  const geometria = (pos, nor, ix, tom) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(ix);
    if (nor) g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3)); else g.computeVertexNormals();
    if (tom) g.setAttribute('tom', new THREE.BufferAttribute(new Float32Array(tom), 1));
    return g;
  };
  /* anéis de baixo para cima: [y, raioX, raioZ, desvioX, desvioZ, tom]; raio 0 = ponta */
  function tubo(osso, mat, aneis, { lados = 8, quina = 2, aberto = false, ...op } = {}) {
    const pos = [], ix = [], tom = [], ini = [], raso = v => Math.sign(v) * Math.abs(v) ** (2 / quina);
    for (const [y, a, b, dx = 0, dz = 0, t = 1] of aneis) {
      ini.push(pos.length / 3);
      for (let i = 0; i < (a ? lados : 1); i++) {
        const g = (i + 0.5) / lados * Math.PI * 2;
        pos.push(dx + a * raso(Math.sin(g)), y, dz + b * raso(Math.cos(g))); tom.push(t);
      }
    }
    for (let k = 0; k + 1 < aneis.length; k++) {
      const A = ini[k], B = ini[k + 1], pA = !aneis[k][1], pB = !aneis[k + 1][1];
      for (let i = 0; i < lados; i++) {
        const j = (i + 1) % lados;
        if (pA) ix.push(A, B + j, B + i); else if (pB) ix.push(A + i, A + j, B); else ix.push(A + i, A + j, B + j, A + i, B + j, B + i);
      }
    }
    if (!aberto) for (const [k, vira] of [[0, true], [aneis.length - 1, false]]) {
      const [y, a, , dx = 0, dz = 0, t = 1] = aneis[k];
      if (!a) continue;
      const m = pos.length / 3; pos.push(dx, y, dz); tom.push(t);
      for (let i = 0; i < lados; i++) { const j = (i + 1) % lados; ix.push(m, ini[k] + (vira ? j : i), ini[k] + (vira ? i : j)); }
    }
    peca(geometria(pos, null, ix, tom), osso, mat, op);
  }
  /* 24 vértices; `topo` afina a face de cima (peito em cunha, lâmina, mandíbula) */
  function bloco(osso, mat, w, h, d, op = {}) {
    const s = [w / 2, h / 2, d / 2], r = op.chanfro ?? Math.min(w, h, d) * 0.28, pos = [], nor = [], ix = [], id = {};
    const [tx, tz] = op.topo || [1, 1];
    for (let eixo = 0; eixo < 3; eixo++) for (const l of [-1, 1]) {
      const u = (eixo + 1) % 3, v = (eixo + 2) % 3;
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const o = [0, 0, 0], n = [0, 0, 0], k = [0, 0, 0];
        o[eixo] = l * s[eixo]; o[u] = a * (s[u] - r); o[v] = b * (s[v] - r); n[eixo] = l; k[eixo] = l; k[u] = a; k[v] = b;
        const f = (o[1] / s[1] + 1) / 2; o[0] *= 1 + (tx - 1) * f; o[2] *= 1 + (tz - 1) * f;
        id[`${eixo}${k}`] = pos.length / 3; pos.push(...o); nor.push(...n);
      }
    }
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    const tri = (a, b, f) => {
      A.fromArray(pos, a * 3); B.fromArray(pos, b * 3).sub(A); C.fromArray(pos, f * 3).sub(A);
      if (B.cross(C).dot(A) > 0) ix.push(a, b, f); else ix.push(a, f, b);
    };
    const v = (eixo, k) => id[`${eixo}${k}`], quad = (a, b, f, g) => { tri(a, b, f); tri(b, g, f); };
    for (let eixo = 0; eixo < 3; eixo++) {
      const a = (eixo + 1) % 3, b = (eixo + 2) % 3, K = (l, i, j) => { const k = [0, 0, 0]; k[eixo] = l; k[a] = i; k[b] = j; return k; };
      for (const l of [-1, 1]) quad(v(eixo, K(l, -1, -1)), v(eixo, K(l, 1, -1)), v(eixo, K(l, -1, 1)), v(eixo, K(l, 1, 1)));
      for (const i of [-1, 1]) for (const j of [-1, 1]) quad(v(a, K(-1, i, j)), v(b, K(-1, i, j)), v(a, K(1, i, j)), v(b, K(1, i, j)));
    }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const l of [-1, 1]) tri(v(0, [i, j, l]), v(1, [i, j, l]), v(2, [i, j, l]));
    peca(geometria(pos, nor, ix), osso, mat, op);
  }
  return { tubo, bloco, fechar: () => mergeGeometries(partes, false) };
}

const LADOS = [['E', 1], ['D', -1]];          // de frente para +Z, a esquerda dele é +X

/* ---------------- SOLDADO, guarda e EXECUTIVO ---------------- */
function soldado({ tubo, bloco }) {
  const S = CLASSE.SOLDADO, X = CLASSE.EXECUTIVO, V = CLASSE.COLETE;
  const farda = { cor: 0xffffff, rug: 0.88, tinge: 1 }, couro = { cor: 0x2a2620, rug: 0.7 }, borracha = { cor: 0x17181a, rug: 0.9 };
  const placa = { cor: 0x5d6b4a, rug: 0.68, metal: 0.05 }, aco = { cor: 0x2b2f36, rug: 0.42, metal: 0.6 }, pele = { cor: 0xb98a68, rug: 0.7 };
  const luva = { cor: 0x24262a, rug: 0.85 }, lente = { cor: 0x1a0505, rug: 0.25, brilho: 0xff2a14, forca: 2.2 };
  const terno = { cor: 0x1b1f2a, rug: 0.72 }, camisa = { cor: 0xe6e8ec, rug: 0.7 }, gravata = { cor: 0x8a1620, rug: 0.6 }, cabelo = { cor: 0x1d1612, rug: 0.8 };
  for (const [l, s] of LADOS) {
    for (const [mat, classe] of [[farda, S], [terno, X]]) {
      tubo('coxa' + l, mat, [[-0.49, 0.078, 0.086], [-0.36, 0.096, 0.106], [-0.16, 0.118, 0.128], [0.0, 0.132, 0.142, 0, 0, 0.9], [0.07, 0.1, 0.11, 0, 0, 0.75]], { classe });
      tubo('canela' + l, mat, classe === S ? [[-0.33, 0.082, 0.09, 0, 0, 0.7], [-0.24, 0.102, 0.108, 0, -0.012], [-0.12, 0.1, 0.106, 0, -0.014], [0.05, 0.078, 0.084]]
        : [[-0.42, 0.088, 0.1, 0, 0.01, 0.8], [-0.2, 0.088, 0.094], [0.05, 0.08, 0.086]], { classe });
      tubo('braco' + l, mat, [[-0.33, 0.064, 0.068], [-0.16, 0.08, 0.085], [-0.03, 0.094, 0.098], [0.06, 0.07, 0.08, -s * 0.03, 0, 0.9]], { classe });
      tubo('antebraco' + l, mat, [[-0.25, 0.052, 0.056, 0, 0, 0.8], [-0.12, 0.068, 0.072], [0.04, 0.064, 0.068]], { classe });
    }
    bloco('canela' + l, placa, 0.14, 0.17, 0.07, { y: 0.0, z: 0.075, chanfro: 0.028, classe: S });
    tubo('canela' + l, couro, [[-0.45, 0.078, 0.088], [-0.38, 0.084, 0.094], [-0.28, 0.092, 0.1]], { classe: S });
    bloco('pe' + l, couro, 0.145, 0.12, 0.31, { y: -0.025, z: 0.06, chanfro: 0.04 });
    bloco('pe' + l, borracha, 0.155, 0.035, 0.32, { y: -0.072, z: 0.06, chanfro: 0.01 });
    bloco('antebraco' + l, luva, 0.085, 0.13, 0.1, { y: -0.3, z: 0.005, chanfro: 0.03, classe: S });
    bloco('antebraco' + l, pele, 0.08, 0.13, 0.095, { y: -0.3, z: 0.005, chanfro: 0.03, classe: X });
    bloco('braco' + l, placa, 0.15, 0.17, 0.19, { x: s * 0.02, y: 0.0, chanfro: 0.05, topo: [0.8, 0.8], classe: S });
    bloco('coxa' + l, couro, 0.055, 0.18, 0.13, { x: s * 0.13, y: -0.16, chanfro: 0.02, classe: S });
  }
  /* tronco: bacia e jaqueta; paletó no executivo */
  for (const [mat, classe] of [[farda, S], [terno, X]]) {
    tubo('pelve', mat, [[-0.1, 0.12, 0.12, 0, 0, 0.7], [-0.02, 0.2, 0.165], [0.09, 0.212, 0.168], [0.16, 0.2, 0.155]], { lados: 10, classe });
    tubo('torso', mat, [[0.08, 0.205, 0.158, 0, 0, 0.8], [0.22, 0.232, 0.172], [0.38, 0.272, 0.186], [0.5, 0.292, 0.182], [0.58, 0.24, 0.15], [0.63, 0.11, 0.105, 0, 0, 0.8]], { lados: 12, quina: 2.3, classe });
  }
  tubo('pelve', couro, [[0.08, 0.216, 0.174], [0.095, 0.228, 0.186], [0.145, 0.228, 0.186], [0.16, 0.214, 0.17]], { lados: 10, aberto: true });
  bloco('pelve', aco, 0.07, 0.05, 0.03, { y: 0.12, z: 0.185, chanfro: 0.01 });
  for (const x of [-0.16, 0.16]) bloco('pelve', couro, 0.1, 0.13, 0.07, { x, y: 0.05, z: 0.15, ry: x * 2.4, chanfro: 0.025, classe: S });
  /* peitoral de lona: todo soldado tem; o COLETE de placas é a mais, e cai */
  bloco('torso', farda, 0.4, 0.4, 0.08, { y: 0.34, z: 0.165, chanfro: 0.035, tom: 0.62, classe: S });
  for (const x of [-0.13, 0, 0.13]) bloco('torso', couro, 0.11, 0.15, 0.07, { x, y: 0.23, z: 0.225, chanfro: 0.025, classe: S });
  bloco('torso', placa, 0.47, 0.44, 0.1, { y: 0.36, z: 0.19, chanfro: 0.045, topo: [0.8, 0.9], classe: V });
  bloco('torso', placa, 0.47, 0.46, 0.09, { y: 0.35, z: -0.18, chanfro: 0.045, topo: [0.85, 0.9], tom: 0.9, classe: V });
  for (const s of [-1, 1]) { bloco('torso', placa, 0.09, 0.3, 0.3, { x: s * 0.26, y: 0.26, chanfro: 0.03, tom: 0.85, classe: V }); bloco('torso', placa, 0.12, 0.07, 0.34, { x: s * 0.17, y: 0.58, rz: -s * 0.35, chanfro: 0.025, classe: V }); }
  bloco('torso', couro, 0.36, 0.42, 0.17, { y: 0.34, z: -0.27, chanfro: 0.06, classe: CLASSE.MOCHILA });
  tubo('torso', farda, [[-0.2, 0.06, 0.06], [0.2, 0.06, 0.06]], { x: 0, y: 0.6, z: -0.27, rz: Math.PI / 2, tom: 0.8, classe: CLASSE.MOCHILA });
  /* camisa, gravata e lapelas */
  bloco('torso', camisa, 0.17, 0.36, 0.05, { y: 0.4, z: 0.172, chanfro: 0.015, topo: [1.2, 1], classe: X });
  bloco('torso', gravata, 0.055, 0.32, 0.03, { y: 0.39, z: 0.2, chanfro: 0.01, topo: [0.7, 1], classe: X });
  for (const s of [-1, 1]) bloco('torso', terno, 0.09, 0.4, 0.05, { x: s * 0.12, y: 0.37, z: 0.182, rz: -s * 0.2, chanfro: 0.015, tom: 1.5, classe: X });
  /* cabeça: rosto coberto e capacete com aba; no executivo, rosto, cabelo e óculos */
  const Y = y => y + 0.02;
  tubo('cabeca', pele, [[Y(-0.02), 0.075, 0.08], [Y(0.06), 0.085, 0.09]], { aberto: true });
  tubo('cabeca', { cor: 0x3a3a34, rug: 0.95 }, [[Y(0.02), 0.09, 0.1, 0, 0.01, 0.7], [Y(0.08), 0.135, 0.15, 0, 0.015], [Y(0.19), 0.158, 0.172], [Y(0.28), 0.15, 0.165]], { lados: 10, classe: S });
  tubo('cabeca', placa, [[Y(0.15), 0.2, 0.222, 0, -0.01, 0.75], [Y(0.2), 0.212, 0.236], [Y(0.31), 0.2, 0.224], [Y(0.385), 0.15, 0.17], [Y(0.43), 0.07, 0.08], [Y(0.44), 0, 0]], { lados: 12, classe: S });
  bloco('cabeca', placa, 0.3, 0.035, 0.12, { y: Y(0.225), z: 0.215, rx: 0.22, chanfro: 0.012, tom: 0.8, classe: S });
  bloco('cabeca', borracha, 0.29, 0.1, 0.09, { y: Y(0.165), z: 0.14, chanfro: 0.03, classe: S });
  bloco('cabeca', lente, 0.23, 0.05, 0.03, { y: Y(0.168), z: 0.185, chanfro: 0.014, classe: S });
  bloco('cabeca', { cor: 0x33342e, rug: 0.9 }, 0.13, 0.09, 0.09, { y: Y(0.07), z: 0.135, chanfro: 0.03, classe: S });
  for (const s of [-1, 1]) bloco('cabeca', borracha, 0.05, 0.13, 0.11, { x: s * 0.195, y: Y(0.16), chanfro: 0.02, classe: S });
  tubo('cabeca', pele, [[Y(0.02), 0.09, 0.1, 0, 0.02, 0.8], [Y(0.09), 0.13, 0.15, 0, 0.015], [Y(0.2), 0.155, 0.17], [Y(0.31), 0.145, 0.16], [Y(0.37), 0.08, 0.09], [Y(0.38), 0, 0]], { lados: 10, classe: X });
  tubo('cabeca', cabelo, [[Y(0.21), 0.165, 0.16, 0, -0.03], [Y(0.3), 0.168, 0.182, 0, -0.012], [Y(0.38), 0.12, 0.13, 0, -0.01], [Y(0.41), 0, 0]], { lados: 10, classe: X });
  bloco('cabeca', { cor: 0x08090b, rug: 0.2, metal: 0.3 }, 0.29, 0.062, 0.06, { y: Y(0.205), z: 0.155, chanfro: 0.016, classe: X });
  bloco('cabeca', pele, 0.045, 0.07, 0.05, { y: Y(0.16), z: 0.175, chanfro: 0.015, tom: 0.92, classe: X });
  /* fuzil: a coronha em -Z, o cano em +Z, punho na origem do osso */
  const polimero = { cor: 0x26282c, rug: 0.7 };
  bloco('arma', aco, 0.06, 0.1, 0.34, { y: 0.07, z: 0.1, chanfro: 0.016 });
  bloco('arma', polimero, 0.065, 0.085, 0.26, { y: 0.065, z: 0.38, chanfro: 0.02 });
  tubo('arma', aco, [[0, 0.016, 0.016], [0.24, 0.016, 0.016]], { y: 0.075, z: 0.5, rx: Math.PI / 2, lados: 6 });
  tubo('arma', aco, [[0, 0.027, 0.027], [0.09, 0.027, 0.027]], { y: 0.075, z: 0.7, rx: Math.PI / 2, lados: 6 });
  bloco('arma', polimero, 0.05, 0.13, 0.055, { y: -0.03, z: 0, rx: -0.25, chanfro: 0.015 });
  bloco('arma', polimero, 0.045, 0.2, 0.075, { y: -0.06, z: 0.14, rx: 0.22, chanfro: 0.014 });
  bloco('arma', polimero, 0.05, 0.1, 0.24, { y: 0.045, z: -0.2, chanfro: 0.02 });
  bloco('arma', aco, 0.04, 0.05, 0.14, { y: 0.15, z: 0.1, chanfro: 0.012 });
  bloco('arma', lente, 0.022, 0.026, 0.012, { y: 0.15, z: 0.174, chanfro: 0.004 });
  tubo('arma', { cor: 0xffe2a8, brilho: 0xffb545, forca: 6 }, [[0, 0, 0], [0.09, 0.075, 0.075], [0.3, 0, 0]], { y: 0.075, z: 0.78, rx: Math.PI / 2, lados: 6, classe: CLASSE.FOGO });
}

/* ---------------- ESQUELETO: osso de verdade, com cota e espada ---------------- */
function esqueleto({ tubo, bloco }) {
  const osso = { cor: 0xe2d8bd, rug: 0.75, tinge: 1 }, velho = { cor: 0xb5a684, rug: 0.85, tinge: 1 }, breu = { cor: 0x120e0b, rug: 1 };
  const olho = { cor: 0x04140c, brilho: 0x3dffb0, forca: 2.6 }, ferro = { cor: 0x5a5148, rug: 0.5, metal: 0.65 }, trapo = { cor: 0x5a2320, rug: 0.95 }, couro = { cor: 0x3b2a1c, rug: 0.85 };
  const comprido = (o, y0, y1, r) => tubo(o, osso, [[y1, r * 1.55, r * 1.5], [y1 + 0.05, r, r], [(y0 + y1) / 2, r * 0.82, r * 0.82, 0, 0, 0.92], [y0 - 0.06, r, r], [y0, r * 1.7, r * 1.55], [y0 + 0.03, r, r]], { lados: 7 });
  for (const [l, s] of LADOS) {
    comprido('coxa' + l, 0.0, -0.45, 0.042); comprido('canela' + l, -0.01, -0.44, 0.036);
    bloco('canela' + l, osso, 0.09, 0.09, 0.06, { y: 0.005, z: 0.045, chanfro: 0.028 });
    tubo('canela' + l, osso, [[-0.42, 0.017, 0.017], [-0.06, 0.017, 0.017]], { x: s * 0.045, z: -0.02, lados: 5, aberto: true });
    bloco('pe' + l, osso, 0.1, 0.06, 0.12, { y: -0.035, z: -0.01, chanfro: 0.025 });
    for (const x of [-0.035, 0, 0.035]) bloco('pe' + l, osso, 0.028, 0.032, 0.17, { x, y: -0.05, z: 0.12, ry: x * 2.5, chanfro: 0.011 });
    comprido('braco' + l, 0.0, -0.31, 0.034); comprido('antebraco' + l, -0.01, -0.28, 0.026);
    tubo('antebraco' + l, osso, [[-0.27, 0.014, 0.014], [-0.03, 0.014, 0.014]], { x: s * 0.034, lados: 5, aberto: true });
    bloco('antebraco' + l, osso, 0.075, 0.085, 0.04, { y: -0.32, chanfro: 0.018 });
    for (const x of [-0.027, 0, 0.027]) bloco('antebraco' + l, osso, 0.018, 0.09, 0.022, { x, y: -0.395, z: 0.012, rx: -0.35, chanfro: 0.007 });
    tubo('antebraco' + l, ferro, [[-0.24, 0.05, 0.05], [-0.1, 0.062, 0.062]], { lados: 7, aberto: true });
    // ombreira só no braço da espada: silhueta torta, de quem morreu em batalha
    if (l === 'D') { tubo('braco' + l, ferro, [[-0.1, 0.105, 0.115], [-0.02, 0.115, 0.125], [0.06, 0.085, 0.095], [0.1, 0, 0]], { lados: 9 }); tubo('braco' + l, ferro, [[0, 0.02, 0.02], [0.11, 0, 0]], { x: -0.06, y: 0.06, rz: 0.7, lados: 5 }); }
  }
  /* bacia em asa, coluna, caixa torácica de costelas de verdade */
  for (const s of [-1, 1]) bloco('pelve', osso, 0.12, 0.17, 0.05, { x: s * 0.095, y: 0.03, z: -0.01, rz: s * 0.5, ry: -s * 0.35, chanfro: 0.022, topo: [1.35, 1] });
  bloco('pelve', velho, 0.1, 0.09, 0.09, { y: -0.03, chanfro: 0.03 });
  tubo('torso', breu, [[0.2, 0.09, 0.07], [0.35, 0.145, 0.1], [0.5, 0.11, 0.08]], { lados: 8 });      // o escuro entre as costelas
  for (let i = 0; i < 9; i++) bloco('torso', velho, 0.058, 0.044, 0.062, { y: -0.03 + i * 0.066, z: -0.055 - Math.sin(i / 8 * 3.1) * 0.03, chanfro: 0.016 });
  for (let i = 0; i < 5; i++) {
    const y = 0.21 + i * 0.066, a = [0.135, 0.165, 0.178, 0.172, 0.14][i], b = [0.095, 0.118, 0.126, 0.12, 0.1][i];
    tubo('torso', osso, [[-0.017, a - 0.012, b - 0.012], [-0.012, a, b], [0.012, a, b], [0.017, a - 0.012, b - 0.012]], { y, lados: 12, aberto: true, rx: 0.16 });
  }
  bloco('torso', osso, 0.05, 0.27, 0.03, { y: 0.36, z: 0.115, rx: -0.05, chanfro: 0.012 });
  for (const s of [-1, 1]) { bloco('torso', osso, 0.23, 0.035, 0.038, { x: s * 0.13, y: 0.525, z: 0.055, rz: s * 0.1, ry: s * 0.25, chanfro: 0.012 }); bloco('torso', velho, 0.13, 0.17, 0.025, { x: s * 0.14, y: 0.42, z: -0.115, rz: s * 0.2, chanfro: 0.01, topo: [1.2, 1] }); }
  /* cinto, saia de trapo e correia */
  tubo('pelve', couro, [[0.055, 0.175, 0.125], [0.115, 0.17, 0.12]], { lados: 10, aberto: true });
  bloco('pelve', ferro, 0.075, 0.075, 0.03, { y: 0.085, z: 0.13, chanfro: 0.012 });
  bloco('pelve', trapo, 0.17, 0.36, 0.022, { y: -0.12, z: 0.12, rx: -0.1, chanfro: 0.008, topo: [1.3, 1] });
  bloco('pelve', trapo, 0.2, 0.42, 0.022, { y: -0.14, z: -0.12, rx: 0.1, chanfro: 0.008, topo: [1.2, 1], tom: 0.8 });
  bloco('torso', couro, 0.055, 0.5, 0.02, { x: 0.02, y: 0.36, z: 0.142, rz: 0.75, chanfro: 0.008 });
  /* crânio: calota, maçãs, órbitas fundas com brasa, nariz, dentes e mandíbula */
  tubo('cabeca', velho, [[-0.05, 0.03, 0.03], [0.08, 0.034, 0.034]], { lados: 6, aberto: true, z: -0.02 });
  tubo('cabeca', osso, [[0.1, 0.085, 0.09, 0, 0.0, 0.8], [0.16, 0.115, 0.13, 0, -0.005], [0.24, 0.138, 0.168, 0, -0.02], [0.32, 0.13, 0.16, 0, -0.025], [0.38, 0.08, 0.105, 0, -0.03], [0.4, 0, 0, 0, -0.03]], { lados: 12 });
  bloco('cabeca', osso, 0.15, 0.1, 0.08, { y: 0.12, z: 0.09, chanfro: 0.028, topo: [1.25, 1] });
  bloco('cabeca', osso, 0.24, 0.036, 0.06, { y: 0.255, z: 0.128, rx: 0.25, chanfro: 0.014 });
  for (const s of [-1, 1]) {
    bloco('cabeca', breu, 0.082, 0.078, 0.05, { x: s * 0.057, y: 0.202, z: 0.125, rz: -s * 0.18, chanfro: 0.022 });
    bloco('cabeca', olho, 0.026, 0.026, 0.02, { x: s * 0.055, y: 0.2, z: 0.148, chanfro: 0.008 });
    bloco('cabeca', osso, 0.05, 0.034, 0.09, { x: s * 0.105, y: 0.155, z: 0.075, ry: s * 0.4, chanfro: 0.012 });
    bloco('cabeca', osso, 0.026, 0.1, 0.07, { x: s * 0.088, y: 0.07, z: 0.02, rx: 0.3, chanfro: 0.01 });
  }
  bloco('cabeca', breu, 0.034, 0.044, 0.02, { y: 0.142, z: 0.13, chanfro: 0.008, topo: [0.4, 1] });
  bloco('cabeca', breu, 0.12, 0.03, 0.05, { y: 0.06, z: 0.085, chanfro: 0.01 });
  for (let i = -3; i <= 3; i++) bloco('cabeca', osso, 0.016, 0.026, 0.014, { x: i * 0.019, y: 0.076, z: 0.128 - Math.abs(i) * 0.005, chanfro: 0.004 });
  bloco('cabeca', osso, 0.15, 0.036, 0.1, { y: 0.024, z: 0.078, rx: 0.12, chanfro: 0.014 });
  /* espada: punho na mão, lâmina para +Z; e um broquel partido no outro braço */
  tubo('arma', couro, [[-0.1, 0.017, 0.017], [0.08, 0.017, 0.017]], { rx: Math.PI / 2, lados: 6 });
  bloco('arma', ferro, 0.2, 0.035, 0.035, { z: 0.1, chanfro: 0.012 });
  bloco('arma', { cor: 0x9aa0a4, rug: 0.35, metal: 0.75 }, 0.062, 0.8, 0.016, { z: 0.51, rx: Math.PI / 2, chanfro: 0.007, topo: [0.45, 1] });
  bloco('arma', ferro, 0.05, 0.05, 0.05, { z: -0.12, chanfro: 0.018 });
  tubo('antebracoE', { cor: 0x4a3320, rug: 0.9 }, [[-0.012, 0.2, 0.2], [0.012, 0.2, 0.2]], { x: 0.075, y: -0.16, rz: Math.PI / 2, lados: 9 });
  tubo('antebracoE', ferro, [[-0.018, 0.2, 0.2], [-0.018, 0.215, 0.215], [0.018, 0.215, 0.215], [0.018, 0.2, 0.2]], { x: 0.075, y: -0.16, rz: Math.PI / 2, lados: 9, aberto: true });
  tubo('antebracoE', ferro, [[0, 0.06, 0.06], [0.035, 0.035, 0.035], [0.045, 0, 0]], { x: 0.087, y: -0.16, rz: -Math.PI / 2, lados: 8 });
}

/* ---------------- ZUMBI: corcunda, um braço maior, roupa rasgada ---------------- */
function zumbi({ tubo, bloco }) {
  const pele = { cor: 0x7f9460, rug: 0.85, tinge: 1 }, ferida = { cor: 0x5e1c18, rug: 0.6 }, calca = { cor: 0x2f3440, rug: 0.95 }, camisa = { cor: 0x8c7f66, rug: 0.95 };
  const olho = { cor: 0x140a02, brilho: 0xffa21e, forca: 2.4 }, osso = { cor: 0xd8cba6, rug: 0.7 }, cabelo = { cor: 0x26201a, rug: 0.95 }, breu = { cor: 0x140808, rug: 1 }, sapato = { cor: 0x241d18, rug: 0.85 };
  for (const [l, s] of LADOS) {
    const g = l === 'E' ? 1.18 : 1;
    tubo('coxa' + l, calca, [[-0.47, 0.082, 0.09], [-0.3, 0.1, 0.112], [-0.1, 0.122, 0.135], [0.06, 0.11, 0.12, 0, 0, 0.8]]);
    if (l === 'E') tubo('canela' + l, calca, [[-0.4, 0.092, 0.1, 0, 0, 0.7], [-0.2, 0.09, 0.1], [0.05, 0.082, 0.09]]);
    else { tubo('canela' + l, calca, [[-0.16, 0.1, 0.105, 0, 0, 0.6], [0.05, 0.084, 0.092]]); tubo('canela' + l, pele, [[-0.43, 0.05, 0.056], [-0.25, 0.074, 0.08, 0, -0.012], [-0.08, 0.066, 0.07]]); }
    if (l === 'E') bloco('pe' + l, sapato, 0.13, 0.12, 0.29, { y: -0.02, z: 0.05, chanfro: 0.04 });
    else { bloco('pe' + l, pele, 0.11, 0.075, 0.24, { y: -0.04, z: 0.05, chanfro: 0.03 }); for (const x of [-0.035, 0, 0.035]) bloco('pe' + l, pele, 0.03, 0.035, 0.06, { x, y: -0.055, z: 0.175, chanfro: 0.011 }); }
    tubo('braco' + l, camisa, [[-0.2, 0.09 * g, 0.092 * g, 0, 0, 0.7], [-0.05, 0.1 * g, 0.105 * g], [0.06, 0.08, 0.09, -s * 0.03]], { lados: 8 });
    tubo('braco' + l, pele, [[-0.34, 0.056 * g, 0.058 * g], [-0.12, 0.07 * g, 0.072 * g]]);
    tubo('antebraco' + l, pele, [[-0.29, 0.044 * g, 0.046 * g], [-0.14, 0.066 * g, 0.068 * g], [0.04, 0.056 * g, 0.058 * g]]);
    bloco('antebraco' + l, pele, 0.105 * g, 0.1, 0.055, { y: -0.34, chanfro: 0.022 });
    for (const x of [-0.04, -0.013, 0.014, 0.041]) bloco('antebraco' + l, pele, 0.022, 0.12, 0.026, { x: x * g, y: -0.44, z: 0.022, rx: -0.45, chanfro: 0.008 });
    bloco('antebraco' + l, pele, 0.026, 0.085, 0.028, { x: -s * 0.065, y: -0.37, z: 0.025, rz: -s * 0.6, chanfro: 0.009 });
  }
  bloco('antebracoD', ferida, 0.05, 0.12, 0.03, { x: -0.045, y: -0.12, z: 0.04, chanfro: 0.012 });
  bloco('antebracoD', osso, 0.018, 0.13, 0.018, { x: -0.052, y: -0.12, z: 0.052, chanfro: 0.006 });
  tubo('pelve', calca, [[-0.1, 0.13, 0.13, 0, 0, 0.7], [-0.02, 0.205, 0.17], [0.1, 0.2, 0.165], [0.15, 0.18, 0.15]], { lados: 10 });
  /* tronco: barriga para a frente, corcunda atrás, camisa aberta com costela à mostra */
  tubo('torso', camisa, [[0.0, 0.222, 0.19, 0, 0.01, 0.75], [0.1, 0.212, 0.192, 0, 0.018], [0.26, 0.24, 0.2, 0, 0], [0.42, 0.282, 0.205, 0, -0.03], [0.54, 0.262, 0.178, 0, -0.045], [0.62, 0.13, 0.12, 0, -0.03, 0.8]], { lados: 12, quina: 2.2 });
  bloco('torso', pele, 0.16, 0.38, 0.05, { x: 0.03, y: 0.27, z: 0.175, rz: 0.12, chanfro: 0.02 });
  bloco('torso', ferida, 0.12, 0.15, 0.04, { x: 0.09, y: 0.32, z: 0.185, chanfro: 0.018 });
  for (const i of [0, 1, 2]) bloco('torso', osso, 0.12, 0.018, 0.022, { x: 0.09, y: 0.275 + i * 0.044, z: 0.2, rz: 0.12, chanfro: 0.007 });
  for (const [x, y, r] of [[-0.17, -0.03, 0.2], [0.02, -0.05, -0.1], [0.18, -0.02, -0.3]]) bloco('torso', camisa, 0.12, 0.14, 0.02, { x, y, z: 0.17, rz: r, chanfro: 0.008, tom: 0.8, topo: [1.3, 1] });
  for (let i = 0; i < 4; i++) bloco('torso', osso, 0.035, 0.035, 0.05, { y: 0.26 + i * 0.085, z: -0.225 + i * 0.006, chanfro: 0.012, tom: 0.85 });
  /* cabeça caída: testa funda, mandíbula aberta, meio couro cabeludo */
  tubo('cabeca', pele, [[-0.06, 0.066, 0.07], [0.07, 0.07, 0.076]], { lados: 8, aberto: true });
  tubo('cabeca', pele, [[0.06, 0.08, 0.09, 0, 0.01, 0.75], [0.12, 0.118, 0.13], [0.22, 0.142, 0.158, 0, -0.01], [0.31, 0.135, 0.152, 0, -0.015], [0.375, 0.08, 0.095, 0, -0.02], [0.39, 0, 0, 0, -0.02]], { lados: 11 });
  bloco('cabeca', pele, 0.22, 0.045, 0.06, { y: 0.245, z: 0.12, rx: 0.3, chanfro: 0.018, tom: 0.9 });
  for (const s of [-1, 1]) { bloco('cabeca', breu, 0.07, 0.056, 0.04, { x: s * 0.056, y: 0.2, z: 0.122, chanfro: 0.018 }); bloco('cabeca', olho, 0.034, 0.028, 0.02, { x: s * 0.056, y: 0.2, z: 0.142, chanfro: 0.009 }); bloco('cabeca', pele, 0.03, 0.075, 0.05, { x: s * 0.147, y: 0.19, z: -0.01, chanfro: 0.013 }); }
  bloco('cabeca', breu, 0.03, 0.03, 0.02, { y: 0.152, z: 0.142, chanfro: 0.008 });
  bloco('cabeca', breu, 0.115, 0.07, 0.06, { y: 0.085, z: 0.108, chanfro: 0.02 });
  for (let i = -2; i <= 2; i++) { bloco('cabeca', osso, 0.017, 0.022, 0.014, { x: i * 0.022, y: 0.112, z: 0.138, chanfro: 0.004 }); bloco('cabeca', osso, 0.015, 0.02, 0.014, { x: i * 0.021, y: 0.056, z: 0.133, chanfro: 0.004 }); }
  bloco('cabeca', pele, 0.14, 0.045, 0.11, { y: 0.03, z: 0.085, rx: 0.3, chanfro: 0.018, tom: 0.9 });
  bloco('cabeca', ferida, 0.09, 0.06, 0.05, { x: -0.075, y: 0.325, z: 0.075, rz: 0.3, chanfro: 0.018 });
  tubo('cabeca', cabelo, [[0.2, 0.147, 0.13, 0.01, -0.05], [0.31, 0.145, 0.14, 0.012, -0.035], [0.385, 0.08, 0.085, 0.015, -0.03], [0.405, 0, 0, 0.015, -0.03]], { lados: 9 });
}

/* ---------------- ROBÔ SENTINELA: bloco sobre pernas, um olho e um canhão ---------------- */
function robo({ tubo, bloco }) {
  const casco = { cor: 0xffffff, rug: 0.55, metal: 0.25, tinge: 1 }, ferro = { cor: 0x32363d, rug: 0.45, metal: 0.7 }, junta = { cor: 0x17191d, rug: 0.75, metal: 0.4 };
  const faixa = { cor: 0xe0a21a, rug: 0.6, metal: 0.1 }, olho = { cor: 0x200404, brilho: 0xff2a10, forca: 1.6 }, tubulacao = { cor: 0x70563a, rug: 0.5, metal: 0.6 };
  for (const [l, s] of LADOS) {
    tubo('coxa' + l, junta, [[-0.09, 0.09, 0.09], [0.09, 0.09, 0.09]], { rz: Math.PI / 2, lados: 9 });
    bloco('coxa' + l, casco, 0.2, 0.34, 0.24, { y: -0.2, chanfro: 0.045, topo: [1.1, 1.15] });
    bloco('coxa' + l, ferro, 0.06, 0.24, 0.16, { x: s * 0.115, y: -0.2, chanfro: 0.02 });
    tubo('canela' + l, junta, [[-0.11, 0.075, 0.075], [0.11, 0.075, 0.075]], { rz: Math.PI / 2, lados: 9 });
    bloco('canela' + l, casco, 0.2, 0.36, 0.24, { y: -0.24, z: -0.01, chanfro: 0.045, topo: [0.75, 0.8] });
    bloco('canela' + l, faixa, 0.15, 0.13, 0.05, { y: -0.03, z: 0.1, chanfro: 0.02 });
    tubo('canela' + l, tubulacao, [[-0.32, 0.018, 0.018], [-0.02, 0.018, 0.018]], { x: s * 0.07, z: -0.13, lados: 6, aberto: true });
    bloco('pe' + l, ferro, 0.24, 0.1, 0.4, { y: -0.07, z: 0.05, chanfro: 0.03, topo: [0.75, 0.75] });
    bloco('pe' + l, casco, 0.18, 0.08, 0.2, { y: 0.0, z: 0.0, chanfro: 0.03 });
    for (const x of [-0.07, 0.07]) bloco('pe' + l, junta, 0.07, 0.06, 0.1, { x, y: -0.09, z: 0.26, chanfro: 0.02 });
    /* ombros largos: a silhueta de longe */
    bloco('braco' + l, casco, 0.24, 0.26, 0.34, { x: s * 0.03, y: 0.03, chanfro: 0.06, topo: [0.75, 0.8] });
    bloco('braco' + l, faixa, 0.245, 0.045, 0.345, { x: s * 0.03, y: -0.075, chanfro: 0.012 });
    tubo('braco' + l, ferro, [[-0.3, 0.07, 0.07], [-0.08, 0.08, 0.08]], { lados: 8 });
    tubo('antebraco' + l, junta, [[-0.09, 0.075, 0.075], [0.09, 0.075, 0.075]], { rz: Math.PI / 2, lados: 9 });
  }
  bloco('antebracoE', casco, 0.17, 0.27, 0.19, { y: -0.16, chanfro: 0.04, topo: [0.85, 0.85] });
  bloco('antebracoE', ferro, 0.12, 0.08, 0.13, { y: -0.32, chanfro: 0.03 });
  for (const [x, z] of [[-0.04, 0.05], [0.04, 0.05], [0, -0.05]]) bloco('antebracoE', ferro, 0.035, 0.15, 0.04, { x, z, y: -0.41, rx: z > 0 ? -0.2 : 0.25, chanfro: 0.012 });
  /* o canhão é o antebraço direito inteiro, no osso da arma (cano em +Z) */
  bloco('arma', casco, 0.2, 0.2, 0.34, { z: 0.08, chanfro: 0.045 });
  bloco('arma', faixa, 0.205, 0.205, 0.04, { z: 0.2, chanfro: 0.04 });
  tubo('arma', ferro, [[0, 0.08, 0.08], [0.1, 0.09, 0.09], [0.12, 0.07, 0.07]], { z: 0.24, rx: Math.PI / 2, lados: 10 });
  for (let i = 0; i < 3; i++) { const a = i * 2.094; tubo('arma', ferro, [[0, 0.022, 0.022], [0.34, 0.022, 0.022]], { x: Math.sin(a) * 0.042, y: Math.cos(a) * 0.042, z: 0.34, rx: Math.PI / 2, lados: 6 }); }
  tubo('arma', ferro, [[0, 0.076, 0.076], [0.035, 0.076, 0.076]], { z: 0.6, rx: Math.PI / 2, lados: 10 });
  tubo('arma', olho, [[0, 0.026, 0.026], [0.02, 0.026, 0.026]], { z: 0.66, rx: Math.PI / 2, lados: 8 });
  tubo('arma', { cor: 0xffe2a8, brilho: 0xff9a35, forca: 6 }, [[0, 0, 0], [0.1, 0.12, 0.12], [0.42, 0, 0]], { z: 0.69, rx: Math.PI / 2, lados: 7, classe: CLASSE.FOGO });
  /* tronco: tórax em cunha sobre cintura fina, reator nas costas */
  tubo('pelve', junta, [[-0.02, 0.13, 0.12], [0.2, 0.12, 0.11]], { lados: 9 });
  bloco('pelve', casco, 0.34, 0.2, 0.28, { y: 0.0, chanfro: 0.05 });
  bloco('pelve', faixa, 0.16, 0.1, 0.05, { y: 0.0, z: 0.14, chanfro: 0.02 });
  bloco('torso', casco, 0.5, 0.42, 0.4, { y: 0.42, chanfro: 0.075, topo: [1.35, 1.05] });
  bloco('torso', casco, 0.34, 0.2, 0.3, { y: 0.18, chanfro: 0.05, topo: [1.2, 1.15], tom: 0.85 });
  bloco('torso', ferro, 0.36, 0.22, 0.06, { y: 0.42, z: 0.205, chanfro: 0.025, topo: [1.2, 1] });
  for (let i = 0; i < 3; i++) bloco('torso', junta, 0.3, 0.022, 0.03, { y: 0.35 + i * 0.05, z: 0.235, chanfro: 0.007 });
  bloco('torso', faixa, 0.09, 0.09, 0.03, { x: 0.2, y: 0.55, z: 0.2, chanfro: 0.015 });
  bloco('torso', ferro, 0.42, 0.36, 0.16, { y: 0.42, z: -0.25, chanfro: 0.04 });
  for (const s of [-1, 1]) tubo('torso', tubulacao, [[-0.18, 0.045, 0.045], [0.2, 0.045, 0.045], [0.25, 0.055, 0.055]], { x: s * 0.13, y: 0.5, z: -0.33, rx: -0.18, lados: 8 });
  /* cabeça: caixa baixa com um olho só, que carrega antes do tiro */
  tubo('cabeca', junta, [[-0.08, 0.1, 0.1], [0.05, 0.085, 0.085]], { lados: 9 });
  bloco('cabeca', casco, 0.34, 0.24, 0.34, { y: 0.16, chanfro: 0.06, topo: [0.8, 0.85] });
  bloco('cabeca', junta, 0.26, 0.11, 0.05, { y: 0.17, z: 0.165, chanfro: 0.02 });
  tubo('cabeca', olho, [[0, 0.042, 0.042], [0.03, 0.042, 0.042], [0.045, 0.025, 0.025]], { y: 0.17, z: 0.185, rx: Math.PI / 2, lados: 10 });
  bloco('cabeca', ferro, 0.05, 0.12, 0.16, { x: 0.18, y: 0.17, chanfro: 0.018 }); bloco('cabeca', ferro, 0.05, 0.12, 0.16, { x: -0.18, y: 0.17, chanfro: 0.018 });
  tubo('cabeca', junta, [[0, 0.01, 0.01], [0.13, 0.006, 0.006]], { x: -0.14, y: 0.24, z: -0.06, lados: 5 });
}

const FORMAS = { soldado, esqueleto, zumbi, robo };
export const ESPECIES = Object.freeze(Object.keys(FORMAS));
export function montarCorpo(especie) {
  const of = oficina();
  FORMAS[especie](of);
  return of.fechar();
}
