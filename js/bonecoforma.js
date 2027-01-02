//# allFunctionsCalledOnLoad
/* ================================================================
   A FORMA DO SOLDADO ONLINE: a geometria de um boneco, com as seis armas e o
   paraquedas, e a conta que dobra cotovelo e joelho.

   Tudo é modelado por código e cai numa geometria só (js/bonecos.js a desenha
   para a sala inteira). Duas peças bastam: o TUBO, que é uma pilha de anéis
   arredondados com a normal alisada, e o BLOCO, uma caixa de canto chanfrado
   que gasta os mesmos 24 vértices da caixa de quina viva.

   O tamanho não é gosto: a esfera de acerto da cabeça tem 0,28 m, a do tronco
   0,42 e a das pernas 0,34 (`esferasDoCorpo`, br-game.js), e o desenho tem de
   caber nelas e enchê-las. Quem confere é test/boneco-silhueta.test.js.
   ================================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const QUADRIL = 0.78, PESCOCO = 1.41;     // em pé: topo da perna, topo do tronco
export const OSSOS = Object.freeze(['legL', 'legR', 'shinL', 'shinR', 'upper', 'armL', 'armR', 'foreL', 'foreR', 'head', 'weapon', 'muzzle', 'chute']);
export const CLASSES = Object.freeze(['FUZIL', 'ESCOPETA', 'DMR', 'SNIPER', 'BAZUCA', 'PLASMA', 'FACA']);
export const BOCA_Z = Object.freeze({ FUZIL: -0.9, ESCOPETA: -0.82, DMR: -1.05, SNIPER: -1.3, BAZUCA: -0.98, PLASMA: -0.68 });
export const CORPO = 0, ROUPA = 1, DETALHE = 2, VISOR = 3, VELAME = 4, TINTAS = 5;   // o que muda de jogador para jogador
/* corpulência por osso (largura, fundura): é ela que enche a esfera de acerto
   sem mexer na altura, que é contrato (topo 1,91 m; cabeça a 1,66 m) */
const CORPULENCIA = { leg: [1.24, 1.24], shi: [1.24, 1.16], upp: [1.13, 1.06], arm: [1.12, 1.1], for: [1.12, 1.1], hea: [1.16, 1.1] };
const RUGOSIDADE = [0.72, 0.85, 0.62, 0.3, 0.9];

/* medidas dos membros: do quadril ao joelho, do joelho à sola, do ombro ao
   cotovelo, do cotovelo ao meio da mão */
const COXA = 0.37, BRACO = 0.29, ANTEBRACO = 0.32;
const OMBRO_X = 0.33, OMBRO_Y = 1.36 - QUADRIL, PERNA_X = 0.15;
/* a arma no referencial do braço direito; punho e guarda-mão no da arma */
export const ARMA_NO_BRACO = Object.freeze([-0.2, -0.13, -0.16]);
const PUNHO = [0.005, -0.075, 0.0], GUARDA_MAO = [-0.01, -0.045, -0.31];

export function montarPecas() {
  const partes = [], m4 = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion();
  const p = new THREE.Vector3(), um = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  const fixa = (cor, rug, metal = 0, brilho = 0, forca = 0) => ({ cor, rug, metal, brilho, forca });

  /* `tinta`: número = cor do jogador; objeto = cor fixa. `tom`: quanto dela
     chega a esta peça. A face de baixo sai mais escura (é a sombra que o corpo
     faz em si mesmo): sem ela o soldado longe vira um recorte chapado */
  function peca(geo, osso, tinta, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, tom = 1, classe = '' } = {}) {
    geo.applyMatrix4(m4.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), um));
    const gordo = CORPULENCIA[osso.slice(0, 3)];
    if (gordo) geo.applyMatrix4(m4.makeScale(gordo[0], 1, gordo[1]));
    const n = geo.attributes.position.count, doJogador = typeof tinta === 'number', nor = geo.attributes.normal, t0 = geo.attributes.tom;
    const enche = (nome, ...v) => {
      const a = new Float32Array(n * v.length);
      for (let i = 0; i < a.length; i++) a[i] = v[i % v.length];
      geo.setAttribute(nome, new THREE.BufferAttribute(a, v.length));
      return a;
    };
    enche('aPeca', OSSOS.indexOf(osso), doJogador ? tinta : -1, CLASSES.indexOf(classe) + 1);
    enche('aSup', doJogador ? RUGOSIDADE[tinta] : tinta.rug, doJogador ? 0 : tinta.metal);
    c.setHex(doJogador ? 0xffffff : tinta.cor);
    const cor = enche('aCor', c.r, c.g, c.b);
    for (let i = 0; i < n; i++) {
      const k = tom * (t0 ? t0.getX(i) : 1) * (1 - 0.3 * Math.max(0, -nor.getY(i)));
      for (let j = 0; j < 3; j++) cor[i * 3 + j] *= k;
    }
    geo.deleteAttribute('tom');
    c.setHex(doJogador ? 0 : tinta.brilho).multiplyScalar(doJogador ? 0 : tinta.forca); enche('aBrilho', c.r, c.g, c.b);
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
  /* anéis de baixo para cima: [y, raioX, raioZ, desvioX, desvioZ, tom]; raio 0 = ponta.
     `quina`: 2 = elipse; maior = cantos mais retos. `aberto`: sem tampas */
  function tubo(osso, tinta, aneis, { lados = 9, quina = 2, aberto = false, ...op } = {}) {
    const pos = [], ix = [], tom = [], ini = [];
    const raso = v => Math.sign(v) * Math.abs(v) ** (2 / quina);
    for (const [y, a, b, dx = 0, dz = 0, t = 1] of aneis) {
      ini.push(pos.length / 3);
      const n = a ? lados : 1;
      for (let i = 0; i < n; i++) {
        const g = (i + 0.5) / lados * Math.PI * 2;
        pos.push(dx + a * raso(Math.sin(g)), y, dz + b * raso(Math.cos(g))); tom.push(t);
      }
    }
    for (let k = 0; k + 1 < aneis.length; k++) {
      const [A, B] = [ini[k], ini[k + 1]], pA = !aneis[k][1], pB = !aneis[k + 1][1];
      for (let i = 0; i < lados; i++) {
        const j = (i + 1) % lados;
        if (pA) ix.push(A, B + j, B + i);
        else if (pB) ix.push(A + i, A + j, B);
        else ix.push(A + i, A + j, B + j, A + i, B + j, B + i);
      }
    }
    if (!aberto) for (const [k, vira] of [[0, true], [aneis.length - 1, false]]) {
      const [y, a, , dx = 0, dz = 0, t = 1] = aneis[k];
      if (!a) continue;
      const m = pos.length / 3; pos.push(dx, y, dz); tom.push(t);
      for (let i = 0; i < lados; i++) { const j = (i + 1) % lados; ix.push(m, ini[k] + (vira ? j : i), ini[k] + (vira ? i : j)); }
    }
    peca(geometria(pos, null, ix, tom), osso, tinta, op);
  }
  /* caixa de canto chanfrado: 24 vértices, normal da face; o chanfro mistura as duas */
  function bloco(osso, tinta, w, h, d, op = {}) {
    const s = [w / 2, h / 2, d / 2], r = op.chanfro ?? Math.min(w, h, d) * 0.28, pos = [], nor = [], ix = [], id = {};
    for (let eixo = 0; eixo < 3; eixo++) for (const l of [-1, 1]) {
      const [u, v] = [(eixo + 1) % 3, (eixo + 2) % 3];
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const o = [0, 0, 0], n = [0, 0, 0], k = [0, 0, 0];
        o[eixo] = l * s[eixo]; o[u] = a * (s[u] - r); o[v] = b * (s[v] - r); n[eixo] = l; k[eixo] = l; k[u] = a; k[v] = b;
        id[`${eixo}${k}`] = pos.length / 3; pos.push(...o); nor.push(...n);
      }
    }
    /* a ordem do triângulo sai do lado de fora: sólido convexo com o meio na origem */
    const tri = (a, b, f) => {
      const P = i => new THREE.Vector3().fromArray(pos, i * 3), A = P(a), n = P(b).sub(A).cross(P(f).sub(A));
      if (n.dot(A) > 0) ix.push(a, b, f); else ix.push(a, f, b);
    };
    const v = (eixo, k) => id[`${eixo}${k}`], quad = (a, b, f, g) => { tri(a, b, f); tri(b, g, f); };
    for (let eixo = 0; eixo < 3; eixo++) {
      const [a, b] = [(eixo + 1) % 3, (eixo + 2) % 3], K = (l, i, j) => { const k = [0, 0, 0]; k[eixo] = l; k[a] = i; k[b] = j; return k; };
      for (const l of [-1, 1]) quad(v(eixo, K(l, -1, -1)), v(eixo, K(l, 1, -1)), v(eixo, K(l, -1, 1)), v(eixo, K(l, 1, 1)));
      for (const i of [-1, 1]) for (const j of [-1, 1])
        quad(v(a, K(-1, i, j)), v(b, K(-1, i, j)), v(a, K(1, i, j)), v(b, K(1, i, j)));
    }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const l of [-1, 1]) tri(v(0, [i, j, l]), v(1, [i, j, l]), v(2, [i, j, l]));
    peca(geometria(pos, nor, ix), osso, tinta, op);
  }

  /* ---------------- pernas: coxa, joelheira, canela e bota ---------------- */
  for (const [lado, s] of [['L', -1], ['R', 1]]) {
    const coxa = 'leg' + lado, canela = 'shin' + lado;
    tubo(coxa, ROUPA, [[-0.4, 0.074, 0.08], [-0.33, 0.09, 0.098], [-0.17, 0.112, 0.122], [-0.03, 0.128, 0.14, 0, 0, 0.9], [0.06, 0.1, 0.11, 0, 0, 0.75]]);
    tubo(canela, ROUPA, [[-0.27, 0.082, 0.088, 0, 0, 0.7], [-0.21, 0.104, 0.11, 0, 0.01], [-0.1, 0.1, 0.106, 0, 0.012], [0.05, 0.074, 0.08]]);
    bloco(canela, DETALHE, 0.13, 0.15, 0.06, { y: 0.005, z: -0.075, chanfro: 0.028, tom: 0.8 });
    tubo(canela, DETALHE, [[-0.37, 0.072, 0.082], [-0.3, 0.08, 0.09], [-0.23, 0.088, 0.096]], { tom: 0.92 });
    bloco(canela, DETALHE, 0.145, 0.1, 0.3, { y: -0.355, z: -0.055, chanfro: 0.035 });
    bloco(canela, DETALHE, 0.155, 0.035, 0.31, { y: -0.4, z: -0.055, chanfro: 0.012, tom: 0.4 });
    bloco(coxa, DETALHE, 0.05, s > 0 ? 0.17 : 0.12, 0.11, { x: s * 0.125, y: -0.14, tom: 0.7 });   // coldre e bolso
  }

  /* ---------------- tronco: bacia, jaqueta, cinto, colete, mochila ---------------- */
  const Y = y => y - QUADRIL;
  tubo('upper', ROUPA, [[Y(0.68), 0.1, 0.1, 0, 0, 0.7], [Y(0.76), 0.185, 0.15], [Y(0.86), 0.205, 0.16], [Y(0.93), 0.195, 0.15]], { lados: 10 });
  tubo('upper', DETALHE, [[Y(0.87), 0.21, 0.165], [Y(0.885), 0.222, 0.177], [Y(0.925), 0.222, 0.177], [Y(0.94), 0.21, 0.165]], { lados: 10, aberto: true, tom: 0.55 });
  tubo('upper', CORPO, [[Y(0.92), 0.2, 0.155, 0, 0, 0.8], [Y(1.04), 0.224, 0.165], [Y(1.18), 0.255, 0.175], [Y(1.3), 0.278, 0.172], [Y(1.385), 0.235, 0.14], [Y(1.43), 0.12, 0.11, 0, 0, 0.8]], { lados: 12, quina: 2.3 });
  bloco('upper', ROUPA, 0.36, 0.36, 0.09, { y: Y(1.15), z: -0.165, chanfro: 0.035, tom: 0.8 });     // placa da frente
  bloco('upper', ROUPA, 0.36, 0.38, 0.07, { y: Y(1.15), z: 0.155, chanfro: 0.03, tom: 0.7 });        // e a das costas
  tubo('upper', ROUPA, [[Y(0.98), 0.216, 0.168], [Y(0.99), 0.232, 0.182], [Y(1.1), 0.252, 0.19], [Y(1.11), 0.236, 0.176]], { lados: 12, quina: 2.3, aberto: true, tom: 0.62 });
  for (const s of [-1, 1]) bloco('upper', DETALHE, 0.08, 0.15, 0.15, { x: s * 0.235, y: Y(0.865), z: 0.02, rz: s * 0.1, chanfro: 0.028, tom: 0.8 });   // bolsas do cinto
  for (const s of [-1, 1]) bloco('upper', ROUPA, 0.07, 0.035, 0.3, { x: s * 0.125, y: Y(1.375), rz: -s * 0.3, tom: 0.75 });
  for (const s of [-1, 0, 1]) bloco('upper', DETALHE, 0.092, 0.14, 0.055, { x: s * 0.105, y: Y(1.065), z: -0.225, tom: s ? 0.85 : 0.95 });
  bloco('upper', DETALHE, 0.055, 0.1, 0.045, { x: -0.115, y: Y(1.25), z: -0.22, tom: 0.45 });         // rádio e antena
  bloco('upper', DETALHE, 0.014, 0.16, 0.014, { x: -0.13, y: Y(1.36), z: -0.215, tom: 0.35 });
  bloco('upper', ROUPA, 0.1, 0.05, 0.03, { x: 0.09, y: Y(1.265), z: -0.215, tom: 1.15 });
  bloco('upper', DETALHE, 0.35, 0.4, 0.18, { y: Y(1.16), z: 0.27, chanfro: 0.05 });                   // mochila
  bloco('upper', DETALHE, 0.33, 0.1, 0.2, { y: Y(1.375), z: 0.265, chanfro: 0.04, tom: 1.15 });
  bloco('upper', DETALHE, 0.23, 0.18, 0.06, { y: Y(1.1), z: 0.375, chanfro: 0.022, tom: 0.8 });
  for (const s of [-1, 1]) bloco('upper', DETALHE, 0.025, 0.4, 0.19, { x: s * 0.1, y: Y(1.2), z: 0.28, chanfro: 0.006, tom: 0.45 });
  tubo('upper', ROUPA, [[-0.2, 0.05, 0.05, 0, 0, 0.6], [-0.19, 0.065, 0.065], [0.19, 0.065, 0.065], [0.2, 0.05, 0.05, 0, 0, 0.6]], { lados: 8, y: Y(0.925), z: 0.255, rz: Math.PI / 2, tom: 1.1 });

  /* ---------------- braços: ombreira, manga, cotoveleira e luva ---------------- */
  for (const [lado, s] of [['L', -1], ['R', 1]]) {
    const braco = 'arm' + lado, ante = 'fore' + lado;
    tubo(braco, CORPO, [[-0.32, 0.055, 0.058], [-0.27, 0.066, 0.07], [-0.13, 0.078, 0.084], [-0.01, 0.1, 0.104], [0.07, 0.066, 0.074]], { lados: 8 });
    bloco(braco, ROUPA, 0.05, 0.15, 0.16, { x: s * 0.075, y: -0.04, chanfro: 0.022, rz: s * 0.12, tom: 0.85 });
    tubo(ante, CORPO, [[-0.23, 0.05, 0.053], [-0.08, 0.066, 0.07], [0.035, 0.056, 0.06]], { lados: 8 });
    bloco(ante, DETALHE, 0.085, 0.11, 0.045, { y: 0.005, z: 0.055, chanfro: 0.018, tom: 0.7 });
    tubo(ante, DETALHE, [[-0.29, 0.042, 0.046], [-0.26, 0.054, 0.056], [-0.2, 0.06, 0.063]], { lados: 8, tom: 0.6 });
    bloco(ante, DETALHE, 0.075, 0.11, 0.09, { y: -0.325, chanfro: 0.025, tom: 0.62 });
    bloco(ante, DETALHE, 0.032, 0.07, 0.036, { x: -s * 0.04, y: -0.3, z: -0.045, rx: 0.35, tom: 0.7 });
  }

  /* ---------------- cabeça: balaclava, óculos e capacete ----------------
     a cor do corpo vai do pescoço ao alto do capacete, com o meio em 1,66 m:
     o meio da esfera de acerto */
  tubo('head', CORPO, [[0, 0.09, 0.095, 0, 0.01, 0.55], [0.06, 0.1, 0.11, 0, 0.01, 0.6], [0.1, 0.135, 0.155, 0, 0, 0.66], [0.2, 0.162, 0.186, 0, 0, 0.72], [0.34, 0.165, 0.186, 0, 0, 0.6]], { lados: 10 });
  tubo('head', ROUPA, [[-0.01, 0.15, 0.16, 0, 0.01, 0.7], [0.03, 0.168, 0.18, 0, 0.008], [0.07, 0.158, 0.172, 0, 0.006], [0.1, 0.12, 0.135, 0, 0.004, 0.7]], { lados: 10, aberto: true, tom: 0.9 });   // lenço
  bloco('head', DETALHE, 0.15, 0.09, 0.05, { y: 0.135, z: -0.155, chanfro: 0.022, tom: 0.7 });        // máscara
  bloco('head', DETALHE, 0.325, 0.115, 0.1, { y: 0.262, z: -0.145, chanfro: 0.03, tom: 0.4 });
  bloco('head', VISOR, 0.275, 0.082, 0.06, { y: 0.264, z: -0.18, chanfro: 0.024 });
  tubo('head', CORPO, [[0.3, 0.2, 0.226, 0, 0.004, 0.8], [0.335, 0.204, 0.23, 0, 0.004], [0.41, 0.185, 0.21, 0, 0.004], [0.468, 0.125, 0.145, 0, 0.004, 1.05], [0.5, 0, 0, 0, 0.004, 1.1]], { lados: 12, aberto: true });
  tubo('head', DETALHE, [[0.292, 0.2, 0.226, 0, 0.004], [0.3, 0.212, 0.238, 0, 0.004], [0.33, 0.212, 0.238, 0, 0.004], [0.338, 0.202, 0.228, 0, 0.004]], { lados: 12, aberto: true, tom: 0.7 });
  bloco('head', CORPO, 0.3, 0.17, 0.08, { y: 0.225, z: 0.17, chanfro: 0.035, tom: 0.85 });              // nuca
  for (const s of [-1, 1]) bloco('head', DETALHE, 0.055, 0.14, 0.13, { x: s * 0.18, y: 0.215, z: 0.02, chanfro: 0.024, tom: 0.85 });
  bloco('head', DETALHE, 0.06, 0.06, 0.04, { y: 0.395, z: -0.218, rx: 0.3, tom: 0.5 });
  bloco('head', DETALHE, 0.05, 0.02, 0.3, { y: 0.478, z: 0.004, chanfro: 0.008, tom: 0.7 });

  /* ---------------- armas: silhueta por CLASSE, nunca autoridade de dano ---------------- */
  const ACO = fixa(0x33383f, 0.42, 0.55), PRETO = fixa(0x1c1f23, 0.6, 0.2), MADEIRA = fixa(0x7d5230, 0.6), AREIA = fixa(0x8b7a56, 0.75);
  const OLIVA = fixa(0x4c5a35, 0.7), BRANCO = fixa(0xb9c2c9, 0.45, 0.15), LENTE = fixa(0x0b1a2a, 0.12, 0, 0x2a6ea8, 0.35);
  const VERDE = fixa(0x05201f, 1, 0, 0x2ee6c8, 1.2), AMBAR = fixa(0x2a1500, 1, 0, 0xff9a2e, 1.2), CLARAO = fixa(0xffb347, 0.3, 0, 0xff7a18, 4);
  const arma = classe => ({
    cx: (t, w, h, d, x, y, z, rx = 0, chanfro) => bloco('weapon', t, w, h, d, { x, y, z, rx, chanfro, classe }),
    // cano: do z de trás ao da frente
    cil: (t, r, z0, z1, y = 0, lados = 7, r1 = r) => tubo('weapon', t, [[z1, r1, r1], [z0, r, r]], { lados, y, rx: Math.PI / 2, classe }),
  });
  let a = arma('FUZIL');
  a.cx(ACO, 0.062, 0.1, 0.28, 0, 0.005, -0.1);
  a.cx(AREIA, 0.07, 0.076, 0.27, 0, 0.012, -0.37);
  a.cil(ACO, 0.015, -0.5, -0.8, 0.018); a.cil(PRETO, 0.025, -0.78, -0.89, 0.018);
  a.cx(PRETO, 0.042, 0.19, 0.075, 0, -0.13, -0.175, -0.22);
  a.cx(PRETO, 0.042, 0.12, 0.055, 0, -0.085, 0.0, 0.35);
  a.cx(AREIA, 0.05, 0.11, 0.19, 0, -0.02, 0.12);
  a.cx(PRETO, 0.05, 0.06, 0.09, 0, 0.085, -0.12); a.cx(ACO, 0.016, 0.05, 0.02, 0, 0.07, -0.48);
  a = arma('ESCOPETA');
  a.cx(ACO, 0.066, 0.1, 0.24, 0, 0.005, -0.1);
  a.cil(ACO, 0.024, -0.2, -0.8, 0.035, 8); a.cil(PRETO, 0.021, -0.2, -0.66, -0.018);
  a.cx(MADEIRA, 0.082, 0.075, 0.19, 0, -0.018, -0.4);
  a.cx(MADEIRA, 0.05, 0.1, 0.12, 0, -0.06, 0.03, 0.45); a.cx(MADEIRA, 0.056, 0.13, 0.2, 0, -0.045, 0.15, -0.08);
  a = arma('DMR');
  a.cx(ACO, 0.062, 0.1, 0.32, 0, 0.0, -0.12);
  a.cx(OLIVA, 0.066, 0.07, 0.3, 0, 0.008, -0.42);
  a.cil(ACO, 0.014, -0.56, -0.95, 0.014); a.cil(PRETO, 0.024, -0.93, -1.04, 0.014);
  a.cx(PRETO, 0.042, 0.13, 0.08, 0, -0.1, -0.18, -0.1); a.cx(PRETO, 0.042, 0.12, 0.055, 0, -0.085, 0.0, 0.35);
  a.cx(OLIVA, 0.054, 0.13, 0.22, 0, -0.03, 0.14);
  a.cil(PRETO, 0.032, -0.04, -0.28, 0.11, 8); a.cil(LENTE, 0.036, -0.27, -0.3, 0.11, 8);
  a = arma('SNIPER');   // cano bem mais longo, luneta maior e bipé: inconfundível com a DMR
  a.cx(OLIVA, 0.07, 0.11, 0.5, 0, -0.012, -0.2);
  a.cx(OLIVA, 0.056, 0.13, 0.24, 0, -0.04, 0.15); a.cx(PRETO, 0.045, 0.12, 0.06, 0, -0.095, 0.01, 0.3);
  a.cil(ACO, 0.02, -0.42, -1.18, 0.022, 7, 0.015); a.cx(PRETO, 0.05, 0.042, 0.1, 0, 0.022, -1.23);
  a.cil(PRETO, 0.032, 0.02, -0.28, 0.125, 8); a.cil(PRETO, 0.05, -0.24, -0.36, 0.125, 8); a.cil(LENTE, 0.044, -0.35, -0.37, 0.125, 8);
  a.cx(PRETO, 0.04, 0.09, 0.1, 0, -0.09, -0.16);
  for (const s of [-1, 1]) bloco('weapon', ACO, 0.018, 0.24, 0.018, { x: s * 0.06, y: -0.15, z: -0.48, rz: s * 0.4, rx: 0.15, classe: 'SNIPER' });
  a = arma('BAZUCA');
  a.cil(OLIVA, 0.072, 0.28, -0.78, 0.13, 10); a.cil(PRETO, 0.095, 0.38, 0.24, 0.13, 10, 0.075); a.cil(PRETO, 0.088, -0.68, -0.8, 0.13, 10);
  tubo('weapon', AMBAR, [[-0.97, 0, 0], [-0.86, 0.05, 0.05], [-0.78, 0.062, 0.062]], { lados: 8, y: 0.13, rx: Math.PI / 2, classe: 'BAZUCA' });
  a.cx(PRETO, 0.045, 0.14, 0.055, 0, -0.03, 0.0, 0.25); a.cx(PRETO, 0.045, 0.13, 0.05, 0, -0.01, -0.31);
  a.cx(ACO, 0.05, 0.08, 0.12, -0.09, 0.17, -0.18);
  a = arma('PLASMA');
  a.cx(BRANCO, 0.1, 0.13, 0.36, 0, 0.01, -0.14, 0, 0.035);
  a.cx(PRETO, 0.075, 0.09, 0.22, 0, 0.0, -0.4); a.cx(VERDE, 0.108, 0.03, 0.26, 0, 0.035, -0.16);
  a.cil(VERDE, 0.034, -0.48, -0.66, 0.005, 8);
  for (const z of [-0.53, -0.61]) a.cx(BRANCO, 0.1, 0.1, 0.03, 0, 0.005, z);
  a.cx(PRETO, 0.045, 0.12, 0.06, 0, -0.095, 0.0, 0.35); a.cx(BRANCO, 0.06, 0.1, 0.14, 0, -0.01, 0.11);
  peca(new THREE.SphereGeometry(0.09, 6, 4).deleteAttribute('uv'), 'muzzle', CLARAO, {});
  /* a faca vai na mão, não no nó da arma: `weapon` guardado = sem arma de fogo */
  bloco('foreR', PRETO, 0.03, 0.035, 0.13, { y: -0.345, z: -0.02, rx: -0.75, classe: 'FACA' });
  tubo('foreR', BRANCO, [[-0.32, 0, 0, 0, 0.012], [-0.24, 0.007, 0.022], [-0.07, 0.008, 0.024]], { lados: 4, y: -0.345, z: -0.02, rx: 0.82, classe: 'FACA' });

  /* ---------------- paraquedas: gomos em dois tons, com a barra recortada ----------------
     O velame se vê por dentro e por fora: em vez de um material de dois lados
     (que seria outro comando), o avesso é desenhado virado */
  const GOMOS = 10, FAIXAS = 4;
  for (const avesso of [false, true]) {
    const pos = [], nor = [], ix = [], tom = [];
    for (let g = 0; g < GOMOS; g++) for (let f = 0; f <= FAIXAS; f++) for (const u of [0, 0.5, 1]) {
      const az = (g + u) / GOMOS * Math.PI * 2, el = f / FAIXAS * Math.PI / 2, bojo = u === 0.5 ? 1 : 0.955;
      const n = [Math.sin(el) * Math.sin(az), Math.cos(el), Math.sin(el) * Math.cos(az)], i = pos.length / 3;
      pos.push(n[0] * 1.72 * bojo, n[1] * 1.7 * (u === 0.5 ? 1 : 0.985) + (f === FAIXAS && u === 0.5 ? 0.16 : 0), n[2] * 1.72 * bojo);
      nor.push(...n.map(v => avesso ? -v : v)); tom.push((g % 2 ? 0.62 : 1) * (avesso ? 0.7 : 1));
      if (f < FAIXAS && u < 1) ix.push(...(avesso ? [i, i + 1, i + 3, i + 1, i + 4, i + 3] : [i, i + 3, i + 1, i + 1, i + 3, i + 4]));
    }
    peca(geometria(pos, nor, ix, tom), 'chute', VELAME, { y: 4.4 });
  }

  const junta = mergeGeometries(partes);
  for (const g of partes) g.dispose();
  return junta;
}

export function montarCordas() {
  const v = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) v.push(sx * 0.37, 1.83, sz * 0.03, sx * 1.36, 4.4, sz * 0.99, sx * 0.37, 1.83, sz * 0.03, sx * 0.52, 4.4, sz * 1.6);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
  const n = v.length / 3, peca = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) peca.set([OSSOS.indexOf('chute'), -1, 0], i * 3);
  g.setAttribute('aPeca', new THREE.BufferAttribute(peca, 3));
  return g;
}

/* ================================================================
   JOELHO E COTOVELO. Quem anima (br-game.js) escreve o ângulo da perna e do
   braço INTEIROS, como sempre; aqui eles viram coxa e canela, braço e
   antebraço. Com arma, as duas mãos vão a ela: a direita no punho, a esquerda
   no guarda-mão, e o ombro esquerdo avança para alcançar.

   Agachado, a perna inteira aberta a 72° punha as botas a 0,75 m do corpo,
   fora da esfera de acerto; dobrada, ela se recolhe debaixo dele.
   ================================================================ */
const AGACHADO_Y = 0.238, ABERTURA = 1.265;        // quadril e ângulo da perna agachada (AGACHA, br-game.js)
const S = new THREE.Vector3(), T = new THREE.Vector3(), P = new THREE.Vector3(), D = new THREE.Vector3(), C = new THREE.Vector3();
const X = new THREE.Vector3(), Yv = new THREE.Vector3(), Z = new THREE.Vector3(), eixo = new THREE.Vector3(), local = new THREE.Matrix4();
const mistura = (a, b, k) => a + (b - a) * k;

/* osso que nasce em `de` e aponta (−Y) para `ate`, com o X o mais perto de `eixo` */
function osso(saida, pai, de, ate) {
  Yv.subVectors(de, ate).normalize();
  X.copy(eixo).addScaledVector(Yv, -eixo.dot(Yv));
  if (X.lengthSq() < 0.03) X.set(0, 0, 1).addScaledVector(Yv, -Yv.z);
  X.normalize(); Z.crossVectors(X, Yv);
  saida.multiplyMatrices(pai, local.makeBasis(X, Yv, Z).setPosition(de));
}
function perna(coxa, canela, pai, no, s) {
  const q = no.position.y, c = Math.min(1, Math.max(0, (QUADRIL - q) / (QUADRIL - AGACHADO_Y)));
  const sw = no.rotation.x + s * ABERTURA * c;          // só a passada: sem a abertura do agachar
  const anda = sw > 0 ? sw * 0.95 : sw * 0.7, dobra = sw > 0 ? 0.06 + sw * 0.35 : 0.06 - sw * 1.0;
  // à frente (esquerda): pé plantado, joelho alto; atrás (direita): joelho no chão
  const a = mistura(anda + 0.03, (s < 0 ? 2.05 : 1.15) + sw * 0.5, c), d = mistura(dobra, (s < 0 ? 2.05 : 2.62) + sw * 0.35, c);
  coxa.multiplyMatrices(pai, local.makeRotationX(a).setPosition(s * PERNA_X, q, no.position.z));
  canela.multiplyMatrices(coxa, local.makeRotationX(-d).setPosition(0, -COXA, 0));
}
/* `c`: o corpo de js/bonecos.js. Escreve `c.ossos` a partir dos nós da cena. */
export function posar(c) {
  const o = c.ossos, g = c.g.matrixWorld, up = c.upper.matrixWorld;
  perna(o[0], o[2], g, c.legL, -1); perna(o[1], o[3], g, c.legR, 1);
  const arma = c.weapon.visible ? Math.min(1, c.weapon.scale.x) : 0, giro = -0.56 * arma, co = Math.cos(giro), se = Math.sin(giro);
  o[4].multiplyMatrices(up, local.makeRotationY(giro));
  const cai = c.chute.visible, tR = c.armR.rotation.x, coR = Math.cos(tR), seR = Math.sin(tR);
  for (const s of [-1, 1]) {
    S.set(s * OMBRO_X * co, OMBRO_Y, -s * OMBRO_X * se);
    // solta: a mão pende e balança com o braço; o golpe de faca vai para a FRENTE
    let t = (s < 0 ? c.armL : c.armR).rotation.x;
    if (t < -0.7) t = -t;
    T.set(s * 0.035, -0.55 * Math.cos(t) + 0.08 * Math.sin(t), -0.55 * Math.sin(t) - 0.08 * Math.cos(t)).add(S);
    P.set(s * 0.45, -0.1, 1);
    if (cai) { T.set(s * 0.37, 1.83 - QUADRIL, -0.03); P.set(s, -0.3, -0.5); }
    if (arma) {
      const m = s < 0 ? GUARDA_MAO : PUNHO, w = c.weapon.position, x = w.x + m[0], y = w.y + m[1], z = w.z + m[2];
      T.lerp(C.set(c.armR.position.x + x, OMBRO_Y + y * coR - z * seR, y * seR + z * coR), arma);
      P.lerp(s < 0 ? C.set(-0.25, -1, 0.1) : C.set(0.45, -1, 0.35), arma);
    }
    D.subVectors(T, S);
    const d = Math.min(BRACO + ANTEBRACO - 0.004, Math.max(0.1, D.length()));
    D.normalize(); P.addScaledVector(D, -P.dot(D)).normalize();
    const ao = (BRACO * BRACO - ANTEBRACO * ANTEBRACO + d * d) / (2 * d);
    C.copy(S).addScaledVector(D, ao).addScaledVector(P, Math.sqrt(Math.max(0, BRACO * BRACO - ao * ao)));   // cotovelo
    T.copy(S).addScaledVector(D, d);
    eixo.set(co, 0, -se);
    const i = s < 0 ? 5 : 6;
    osso(o[i], up, S, C); osso(o[i + 2], up, C, T);
  }
}
