//# allFunctionsCalledOnLoad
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

/* CLASSE: peça que só alguns vestem (bit na máscara de cada um). CHEFE é o dono do morro
   e BLINDAGEM, o colete dele, que cai quando quebra (js/chefe.js) */
export const CLASSE = Object.freeze({ SOLDADO: 1, EXECUTIVO: 2, COLETE: 4, FOGO: 8, MOCHILA: 16, CHEFE: 32, BLINDAGEM: 64 });
/* o que o CIVIL veste (js/civis.js). Bits próprios, mas nunca 2, 8, 32 nem 64: com eles o trecho do
   índice (EXECUTIVO, CHEFE) e o clarão do tiro (FOGO) leriam a roupa como a do soldado. ARMADO é o
   revólver do motorista que desce para brigar (js/confronto.js): só ele o tem, e a pose mira com ele.
   UNIFORME é a faixa refletiva do frentista (js/frentista.js); BICO e RODO, o que ele tem na mão quando serve. Os dois
   moram no osso da arma, que js/corpos.js `moldar` não reparte em bolas: só ali cabe bit acima de 32768 (a chave é osso * 2^16 + classe) */
export const CIVIL = Object.freeze({ CALCA: 1, BERMUDA: 4, SAIA: 16, BONE: 128, LONGO: 256, MOCHILA: 512, AVENTAL: 1024, OBRA: 2048, BENGALA: 4096, CURTO: 8192, ARMADO: 16384, UNIFORME: 32768, BICO: 65536, RODO: 131072 });

/* medidas do rig por espécie, em metros antes da escala do grupo.
   quadril = coxa + canela + tornozelo; ombro e pescoço contam do quadril.
   `ponta`/`calcanhar`: até onde a sola vai do tornozelo. `ciclo`: metros de dois
   passos quase parado; `alto`: quanto o pé levanta; `rola`: quanto ele rola do
   calcanhar à ponta; `casa`: abertura dos pés sobre a do quadril; `tam`: gente = 1;
   `resto`: a que altura fica cada osso de quem morre desmontando */
export const MEDIDAS = Object.freeze({
  soldado: { coxa: 0.47, canela: 0.45, tornozelo: 0.09, quadrilX: 0.13, pescoco: 0.62, ombroX: 0.3, ombroY: 0.5, braco: 0.31, antebraco: 0.3, ponta: 0.215, calcanhar: 0.09, ciclo: 0.55, alto: 0.075, rola: 1, tam: 1, casa: 0.92 },
  civil: { coxa: 0.46, canela: 0.45, tornozelo: 0.08, quadrilX: 0.105, pescoco: 0.6, ombroX: 0.235, ombroY: 0.5, braco: 0.3, antebraco: 0.29, ponta: 0.19, calcanhar: 0.085, ciclo: 0.6, alto: 0.07, rola: 1, tam: 1, casa: 0.9 },
  esqueleto: { coxa: 0.46, canela: 0.45, tornozelo: 0.07, quadrilX: 0.12, pescoco: 0.58, ombroX: 0.26, ombroY: 0.49, braco: 0.32, antebraco: 0.31, ponta: 0.194, calcanhar: 0.045, ciclo: 0.55, alto: 0.075, rola: 1, tam: 1, casa: 0.92 },
  zumbi: { coxa: 0.45, canela: 0.43, tornozelo: 0.08, quadrilX: 0.14, pescoco: 0.6, ombroX: 0.29, ombroY: 0.5, braco: 0.32, antebraco: 0.33, ponta: 0.18, calcanhar: 0.065, ciclo: 0.55, alto: 0.075, rola: 1, tam: 1, casa: 0.92 },
  robo: { coxa: 0.42, canela: 0.46, tornozelo: 0.12, quadrilX: 0.21, pescoco: 0.7, ombroX: 0.45, ombroY: 0.52, braco: 0.3, antebraco: 0.36, ponta: 0.29, calcanhar: 0.12, ciclo: 0.95, alto: 0.11, rola: 0.75, tam: 1, casa: 1 },
  golem: { coxa: 0.98, canela: 0.92, tornozelo: 0.36, quadrilX: 0.68, pescoco: 1.98, ombroX: 1.5, ombroY: 1.6, braco: 1.12, antebraco: 1.1, ponta: 0.9, calcanhar: 0.44, ciclo: 2.5, alto: 0.24, rola: 0.55, tam: 2.4, casa: 1.04, resto: [0.6, 0.75, 0.55, 0.5, 0.5, 0.5, 0.5, 0.42, 0.5, 0.8, 0.42, 0.5, 0.8, 0.5] },
});

/* O ÍNDICE SAI EM TRECHOS: chefe | gente | executivo | contorno | miúda. O corpo é uma
   malha só, e quem não veste uma peça a pagava zerada no shader: cada soldado
   carregava os 3 614 triângulos do Executivo, em cada olho e em cada cascata da sombra.
   js/corpos.js desenha só o trecho que alguém na tela usa. `gente` é o rosto e as mãos
   que o chefe e o Executivo dividem, entre as peças de um e as do outro.

   MIÚDA é a peça que não faz contorno: a segunda maior medida dela abaixo disto
   (fivela, dedo, fita, lente). De longe e na sombra ela não é desenhada; sem elas
   a silhueta recua no máximo 6 cm. A ARMA fica inteira: sem o cano e o guarda-mão
   o fuzil perdia 40 cm, e o tiro que conta neles bateria no vazio. */
const MIUDA_M = 0.1;
const TRECHOS = Object.freeze({ chefe: 0, gente: 1, executivo: 2, contorno: 3, miuda: 4 });
const DO_CHEFE = CLASSE.CHEFE | CLASSE.BLINDAGEM;
const trechoDe = (classe, miuda) => (classe && !(classe & ~DO_CHEFE) ? TRECHOS.chefe : classe === (CLASSE.EXECUTIVO | CLASSE.CHEFE) ? TRECHOS.gente
  : classe === CLASSE.EXECUTIVO ? TRECHOS.executivo : miuda ? TRECHOS.miuda : TRECHOS.contorno);

function oficina({ miudas = false } = {}) {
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
      const k = tom * (1 - 0.32 * Math.max(0, -nor.getY(i)));
      for (let j = 0; j < 3; j++) cor[i * 3 + j] *= k * (t0 ? t0.getComponent(i, j) : 1);
    }
    geo.deleteAttribute('tom');
    c.setHex(mat.brilho || 0).multiplyScalar(mat.forca ?? 1); enche('aBrilho', c.r, c.g, c.b);
    partes.push({ geo, trecho: trechoDe(classe, miudas && ehMiuda(geo, osso)) });
  }
  const caixa = new THREE.Box3(), lado = new THREE.Vector3();
  function ehMiuda(geo, osso) {
    const [, meio, comprida] = caixa.setFromBufferAttribute(geo.attributes.position).getSize(lado).toArray().sort((a, b) => a - b);
    return osso === 'arma' ? comprida < MIUDA_M : meio < MIUDA_M;
  }
  const geometria = (pos, nor, ix, tom) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(ix);
    if (nor) g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3)); else g.computeVertexNormals();
    if (tom) g.setAttribute('tom', new THREE.BufferAttribute(new Float32Array(tom), 3));
    return g;
  };
  /* TINTA POR FACE (tatuagem): a face pintada ganha vértices só dela, então a cor tem
     aresta viva e a normal continua alisada. `faces`: [triângulo, [r, g, b]] */
  function pintar(g, faces) {
    const P = [...g.attributes.position.array], N = [...g.attributes.normal.array], C = [...g.attributes.tom.array], ix = [...g.index.array];
    for (const [t, cor] of faces) for (let k = 0; k < 3; k++) {
      const v = ix[t * 3 + k], novo = P.length / 3;
      for (let j = 0; j < 3; j++) { P.push(P[v * 3 + j]); N.push(N[v * 3 + j]); C.push(cor[j]); }
      ix[t * 3 + k] = novo;
    }
    const f = geometria(P, N, ix); f.setAttribute('tom', new THREE.BufferAttribute(new Float32Array(C), 3));
    return f;
  }
  /* anéis de baixo para cima: [y, raioX, raioZ, desvioX, desvioZ, tom]; raio 0 = ponta */
  /* `rasgo`: a barra de baixo em pontas (m); `abre`: lados da frente que faltam
     (camisa aberta); `mancha`: pele sem cor uniforme; `molde(anel, lado, v)`: acerta o
     vértice à mão (decote); `risco(anel, lado, metade)`: a tinta [r, g, b] daquela face,
     ou nada, com a diagonal espelhada para o desenho sair igual dos dois lados.
     O tom do anel é um número ou [r, g, b] */
  function tubo(osso, mat, aneis, { lados = 8, quina = 2, aberto = false, rasgo = 0, abre = 0, mancha = 0, molde = null, risco = null, ...op } = {}) {
    const pos = [], ix = [], tom = [], ini = [], faces = [], raso = v => Math.sign(v) * Math.abs(v) ** (2 / quina), falta = i => Math.min(i, lados - 1 - i) < abre / 2;
    for (const [y, a, b, dx = 0, dz = 0, t = 1] of aneis) {
      ini.push(pos.length / 3);
      for (let i = 0; i < (a ? lados : 1); i++) {
        const g = (i + 0.5) / lados * Math.PI * 2;
        const barra = rasgo && ini.length === 1 ? rasgo * [0, 0.9, 0.25, 1, 0.1, 0.6][i % 6] : 0;
        const v = [dx + a * raso(Math.sin(g)), y + barra, dz + b * raso(Math.cos(g))], m = 1 - mancha * (0.5 + 0.5 * Math.sin(i * 2.7 + y * 31 + ini.length * 1.9));
        if (molde) molde(ini.length - 1, i, v);
        pos.push(...v); for (let j = 0; j < 3; j++) tom.push((t.length ? t[j] : t) * m);
      }
    }
    for (let k = 0; k + 1 < aneis.length; k++) {
      const A = ini[k], B = ini[k + 1], pA = !aneis[k][1], pB = !aneis[k + 1][1];
      for (let i = 0; i < lados; i++) {
        const j = (i + 1) % lados;
        if (abre && (falta(i) || falta(j))) continue;
        for (let m = 0; risco && m < (pA || pB ? 1 : 2); m++) { const tinta = risco(k, i, m); if (tinta) faces.push([ix.length / 3 + m, tinta]); }
        if (pA) ix.push(A, B + j, B + i); else if (pB) ix.push(A + i, A + j, B); else if (risco && i >= lados / 2) ix.push(A + j, B + j, B + i, A + i, A + j, B + i); else ix.push(A + i, A + j, B + j, A + i, B + j, B + i);
      }
    }
    if (!aberto) for (const [k, vira] of [[0, true], [aneis.length - 1, false]]) {
      const [y, a, , dx = 0, dz = 0, t = 1] = aneis[k];
      if (!a) continue;
      const m = pos.length / 3; pos.push(dx, y, dz); for (let j = 0; j < 3; j++) tom.push(t.length ? t[j] : t);
      for (let i = 0; i < lados; i++) { const j = (i + 1) % lados; ix.push(m, ini[k] + (vira ? j : i), ini[k] + (vira ? i : j)); }
    }
    const g = geometria(pos, null, ix, tom);
    peca(faces.length ? pintar(g, faces) : g, osso, mat, op);
  }
  /* CORDÃO por `pontos` [x, y, z, raio]. Cada anel gira meio passo e a face fica plana:
     são os gomos da corrente */
  function cordao(osso, mat, pontos, { lados = 4, ...op } = {}) {
    const n = pontos.length, pos = [], ix = [], V = i => new THREE.Vector3(...pontos[Math.min(n - 1, Math.max(0, i))]);
    for (let i = 0; i < n; i++) {
      const p0 = V(i), t = V(i + 1).sub(V(i - 1)).normalize(), fora = new THREE.Vector3(p0.x, 0, p0.z), b = new THREE.Vector3().crossVectors(t, fora.addScaledVector(t, -fora.dot(t)).normalize());
      for (let k = 0; k < lados; k++) { const a = (k + i % 2 / 2) / lados * Math.PI * 2, r = pontos[i][3]; pos.push(...p0.clone().addScaledVector(fora, r * Math.cos(a)).addScaledVector(b, r * Math.sin(a)).toArray()); }
      const A = i * lados, B = A + lados, m = i % 2;
      for (let k = 0; i + 1 < n && k < lados; k++) { const j = (k + 1) % lados; ix.push(A + k, B + (m ? j : k), A + j, B + k, B + j, A + (m ? k : j)); }
    }
    const g = geometria(pos, null, ix).toNonIndexed(); g.computeVertexNormals(); g.setIndex([...Array(g.attributes.position.count).keys()]);
    peca(g, osso, mat, op);
  }
  /* caixa de quina viva, 12 triângulos: o que é fino ou pequeno demais para o chanfro aparecer */
  function chapa(osso, mat, w, h, d, op = {}) {
    const g = new THREE.BoxGeometry(w, h, d), P = g.attributes.position, [tx, tz] = op.topo || [1, 1];
    g.deleteAttribute('uv');
    for (let i = 0; i < P.count; i++) if (P.getY(i) > 0) { P.setX(i, P.getX(i) * tx); P.setZ(i, P.getZ(i) * tz); }
    peca(g, osso, mat, op);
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
  /* `trechos`: onde cada um ACABA no índice */
  function fechar() {
    partes.sort((a, b) => a.trecho - b.trecho);          // estável: dentro do trecho fica a ordem em que se modelou
    const g = mergeGeometries(partes.map(q => q.geo), false), fim = { chefe: 0, gente: 0, executivo: 0, contorno: 0, miuda: 0 };
    for (const q of partes) for (const k in TRECHOS) if (TRECHOS[k] >= q.trecho) fim[k] += q.geo.index.count;
    g.userData.trechos = fim;
    return g;
  }
  return { tubo, bloco, chapa, cordao, fechar };
}

const LADOS = [['E', 1], ['D', -1]];          // de frente para +Z, a esquerda dele é +X

/* ---------------- SOLDADO, guarda e EXECUTIVO ---------------- */
function soldado({ tubo, bloco }) {
  const S = CLASSE.SOLDADO, X = CLASSE.EXECUTIVO, V = CLASSE.COLETE, G = X | CLASSE.CHEFE, F = S | CLASSE.CHEFE;       // G: gente, o rosto e as mãos que o Executivo e o chefe dividem; F: a calça e o cinto da farda, que o chefe usa na cor dele
  const farda = { cor: 0xffffff, rug: 0.88, tinge: 1 }, couro = { cor: 0x2a2620, rug: 0.7 }, borracha = { cor: 0x17181a, rug: 0.9 };
  /* o COLETE se reconhece a 15 m, de dia e de noite: pano no verde do colete que ele
     larga (COLETES.colete1, js/recompensa.js) e faixa de lona clara dando a volta no
     tronco. É cor que a luz mostra, sem `brilho`: no escuro ela apaga com o resto.
     A 15 m, à noite, o colete tinha a claridade da farda (L* 4,2 contra 4,3 no
     headset emulado); agora tem 9,1, e o mato atrás dele, 15 */
  const placa = { cor: 0x5d6b4a, rug: 0.68, metal: 0.05 }, pano = { cor: 0x6f8f5a, rug: 0.72, metal: 0.03 }, faixa = { cor: 0xdfe3c4, rug: 0.8 }, aco = { cor: 0x2b2f36, rug: 0.42, metal: 0.6 }, pele = { cor: 0xb98a68, rug: 0.7 };
  const luva = { cor: 0x24262a, rug: 0.85 }, lente = { cor: 0x1a0505, rug: 0.25, brilho: 0xff2a14, forca: 2.2 };
  const terno = { cor: 0x2a3042, rug: 0.7 }, sapato = { cor: 0x120f0e, rug: 0.35 }, camisa = { cor: 0xe6e8ec, rug: 0.7 }, gravata = { cor: 0x8a1620, rug: 0.6 }, cabelo = { cor: 0x1d1612, rug: 0.8 };
  for (const [l, s] of LADOS) {
    tubo('coxa' + l, farda, [[-0.49, 0.078, 0.086], [-0.36, 0.096, 0.106], [-0.16, 0.118, 0.128], [0.0, 0.132, 0.142, 0, 0, 0.9], [0.07, 0.1, 0.11, 0, 0, 0.75]], { mancha: 0.34, lados: 9, classe: F });
    tubo('canela' + l, farda, [[-0.33, 0.082, 0.09, 0, 0, 0.7], [-0.24, 0.102, 0.108, 0, -0.012], [-0.12, 0.1, 0.106, 0, -0.014], [0.05, 0.078, 0.084]], { mancha: 0.34, lados: 9, classe: S });
    tubo('braco' + l, farda, [[-0.33, 0.064, 0.068], [-0.16, 0.08, 0.085], [-0.03, 0.094, 0.098], [0.06, 0.07, 0.08, -s * 0.03, 0, 0.9]], { mancha: 0.34, lados: 9, classe: S });
    tubo('antebraco' + l, farda, [[-0.25, 0.052, 0.056, 0, 0, 0.8], [-0.12, 0.068, 0.072], [0.04, 0.064, 0.068]], { mancha: 0.34, lados: 9, classe: S });
    /* calça com vinco e barra sobre o sapato; manga que cai do ombro, punho da camisa */
    tubo('coxa' + l, terno, [[-0.49, 0.07, 0.08], [-0.3, 0.086, 0.098], [-0.12, 0.106, 0.118], [0.0, 0.116, 0.128, 0, 0, 0.85], [0.07, 0.09, 0.1, 0, 0, 0.7]], { classe: X });
    tubo('canela' + l, terno, [[-0.43, 0.074, 0.088, 0, 0.014, 0.7], [-0.4, 0.07, 0.082, 0, 0.006, 0.95], [-0.2, 0.074, 0.084, 0, -0.008], [0.05, 0.071, 0.08]], { classe: X });
    bloco('canela' + l, terno, 0.008, 0.4, 0.012, { y: -0.19, z: 0.08, chanfro: 0.003, tom: 1.35, classe: X });
    tubo('braco' + l, terno, [[-0.33, 0.055, 0.06], [-0.16, 0.066, 0.073], [-0.04, 0.073, 0.082], [0.03, 0.064, 0.074, -s * 0.016], [0.07, 0.03, 0.045, -s * 0.045]], { lados: 10, classe: X });
    tubo('antebraco' + l, terno, [[-0.24, 0.05, 0.053, 0, 0, 0.75], [-0.22, 0.05, 0.053], [-0.1, 0.057, 0.061], [0.04, 0.056, 0.061]], { classe: X });
    tubo('antebraco' + l, camisa, [[-0.258, 0.042, 0.045], [-0.236, 0.044, 0.047]], { classe: X });
    bloco('pe' + l, sapato, 0.112, 0.085, 0.27, { y: -0.03, z: 0.035, chanfro: 0.034, topo: [0.72, 0.8], classe: X });
    bloco('pe' + l, sapato, 0.1, 0.05, 0.13, { y: -0.05, z: 0.165, chanfro: 0.022, topo: [0.8, 0.8], tom: 1.5, classe: X });
    bloco('pe' + l, borracha, 0.115, 0.02, 0.31, { y: -0.08, z: 0.07, chanfro: 0.006, classe: X }); bloco('pe' + l, borracha, 0.1, 0.04, 0.08, { y: -0.07, z: -0.055, chanfro: 0.008, classe: X });
    bloco('canela' + l, placa, 0.14, 0.17, 0.07, { y: 0.0, z: 0.075, chanfro: 0.028, classe: S });
    tubo('canela' + l, couro, [[-0.45, 0.078, 0.088], [-0.38, 0.084, 0.094], [-0.28, 0.092, 0.1]], { classe: S });
    bloco('pe' + l, couro, 0.145, 0.12, 0.31, { y: -0.025, z: 0.06, chanfro: 0.04, classe: S });
    bloco('pe' + l, borracha, 0.155, 0.035, 0.32, { y: -0.072, z: 0.06, chanfro: 0.01, classe: S });
    for (const [mat, classe] of [[luva, S], [pele, G]]) {        // palma e dedos fechados no fuzil
      bloco('antebraco' + l, mat, 0.076, 0.09, 0.05, { y: -0.29, z: 0.004, chanfro: 0.02, classe });
      for (const x of [-0.027, -0.009, 0.009, 0.027]) tubo('antebraco' + l, mat, [[-0.075, 0, 0], [-0.062, 0.009, 0.01], [0, 0.0105, 0.013]], { x, y: -0.325, z: 0.012, rx: -0.75, lados: 5, aberto: true, classe });
      tubo('antebraco' + l, mat, [[-0.06, 0, 0], [-0.05, 0.01, 0.011], [0, 0.013, 0.015]], { x: -s * 0.038, y: -0.285, z: 0.02, rx: -0.5, rz: -s * 0.5, lados: 5, aberto: true, classe });
    }
    bloco('braco' + l, placa, 0.15, 0.17, 0.19, { x: s * 0.02, y: 0.0, chanfro: 0.05, topo: [0.8, 0.8], classe: S });
    bloco('coxa' + l, couro, 0.055, 0.18, 0.13, { x: s * 0.13, y: -0.16, chanfro: 0.02, classe: S });
  }
  /* tronco: bacia e jaqueta; paletó no executivo */
  tubo('pelve', farda, [[-0.1, 0.12, 0.12, 0, 0, 0.7], [-0.02, 0.2, 0.165], [0.09, 0.212, 0.168], [0.16, 0.2, 0.155]], { lados: 10, mancha: 0.3, classe: F });
  tubo('torso', farda, [[0.08, 0.205, 0.158, 0, 0, 0.8], [0.22, 0.232, 0.172], [0.38, 0.272, 0.186], [0.5, 0.292, 0.182], [0.58, 0.24, 0.15], [0.63, 0.11, 0.105, 0, 0, 0.8]], { lados: 14, quina: 2.3, mancha: 0.3, classe: S });
  tubo('torso', farda, [[0.6, 0.125, 0.125, 0, 0.005, 0.8], [0.67, 0.105, 0.112, 0, 0.012], [0.672, 0.09, 0.096, 0, 0.012, 0.6]], { lados: 10, aberto: true, classe: S });
  tubo('pelve', couro, [[0.08, 0.216, 0.174], [0.095, 0.228, 0.186], [0.145, 0.228, 0.186], [0.16, 0.214, 0.17]], { lados: 10, aberto: true, classe: F });
  bloco('pelve', aco, 0.07, 0.05, 0.03, { y: 0.12, z: 0.185, chanfro: 0.01, classe: S });
  /* paletó: cintura marcada, aba que cai por cima do quadril, ombro em rampa */
  tubo('pelve', terno, [[-0.13, 0.254, 0.196, 0, 0.004, 0.72], [-0.11, 0.254, 0.196, 0, 0.004], [0.0, 0.24, 0.184], [0.1, 0.21, 0.162], [0.17, 0.2, 0.15]], { lados: 14, quina: 2.2, classe: X });
  tubo('torso', terno, [[0.06, 0.206, 0.156], [0.17, 0.212, 0.16], [0.32, 0.25, 0.178], [0.45, 0.276, 0.176, 0, -0.004], [0.54, 0.284, 0.15, 0, -0.01], [0.595, 0.19, 0.12, 0, -0.014], [0.63, 0.1, 0.095, 0, -0.01, 0.85]], { lados: 14, quina: 2.3, classe: X });
  for (const x of [-0.16, 0.16]) bloco('pelve', couro, 0.1, 0.13, 0.07, { x, y: 0.05, z: 0.15, ry: x * 2.4, chanfro: 0.025, classe: S });
  /* peitoral de lona: todo soldado tem; o COLETE de placas é a mais, e cai */
  bloco('torso', farda, 0.4, 0.4, 0.08, { y: 0.34, z: 0.165, chanfro: 0.035, tom: 0.62, classe: S });
  for (const x of [-0.13, 0, 0.13]) bloco('torso', couro, 0.11, 0.15, 0.07, { x, y: 0.23, z: 0.225, chanfro: 0.025, classe: S });
  bloco('torso', pano, 0.47, 0.44, 0.1, { y: 0.36, z: 0.19, chanfro: 0.045, topo: [0.8, 0.9], classe: V });
  bloco('torso', pano, 0.47, 0.46, 0.09, { y: 0.35, z: -0.18, chanfro: 0.045, topo: [0.85, 0.9], tom: 0.9, classe: V });
  for (const y of [0.4, 0.46, 0.52]) bloco('torso', farda, 0.35, 0.018, 0.016, { y, z: 0.206, rx: -0.03, chanfro: 0.005, tom: 0.42, classe: S });
  /* por cima das placas: fitas, rádio com antena, etiqueta e a faca */
  for (const y of [0.33, 0.47]) bloco('torso', pano, 0.4, 0.024, 0.014, { y, z: 0.243, chanfro: 0.005, tom: 0.58, classe: V });
  bloco('torso', faixa, 0.43, 0.062, 0.02, { y: 0.4, z: 0.24, chanfro: 0.006, classe: V }); bloco('torso', faixa, 0.44, 0.062, 0.02, { y: 0.4, z: -0.224, chanfro: 0.006, classe: V });
  bloco('torso', borracha, 0.062, 0.12, 0.045, { x: 0.15, y: 0.47, z: 0.252, chanfro: 0.012, classe: V }); tubo('torso', borracha, [[0, 0.006, 0.006], [0.17, 0.004, 0.004]], { x: 0.168, y: 0.52, z: 0.25, lados: 5, classe: V });
  bloco('torso', aco, 0.075, 0.03, 0.012, { x: -0.1, y: 0.51, z: 0.247, chanfro: 0.004, tom: 1.5, classe: V });
  bloco('torso', couro, 0.034, 0.19, 0.03, { x: -0.185, y: 0.36, z: 0.246, rz: 0.12, chanfro: 0.01, classe: V });
  for (const s of [-1, 1]) { bloco('torso', pano, 0.09, 0.3, 0.3, { x: s * 0.26, y: 0.26, chanfro: 0.03, tom: 0.85, classe: V }); bloco('torso', pano, 0.12, 0.07, 0.34, { x: s * 0.17, y: 0.58, rz: -s * 0.35, chanfro: 0.025, classe: V });
    bloco('torso', faixa, 0.095, 0.062, 0.31, { x: s * 0.262, y: 0.36, chanfro: 0.012, classe: V }); bloco('torso', faixa, 0.05, 0.075, 0.35, { x: s * 0.17, y: 0.585, rz: -s * 0.35, chanfro: 0.012, classe: V }); }
  bloco('torso', couro, 0.36, 0.42, 0.17, { y: 0.34, z: -0.27, chanfro: 0.06, classe: CLASSE.MOCHILA });
  tubo('torso', farda, [[-0.2, 0.06, 0.06], [0.2, 0.06, 0.06]], { x: 0, y: 0.6, z: -0.27, rz: Math.PI / 2, tom: 0.8, classe: CLASSE.MOCHILA });
  /* camisa no decote, gravata com nó, lapela com dente, botões, bolsos, lenço e o rasgo de trás */
  bloco('torso', camisa, 0.05, 0.32, 0.04, { y: 0.44, z: 0.157, rx: -0.09, chanfro: 0.01, topo: [3.1, 1], classe: X });
  tubo('torso', camisa, [[0.58, 0.1, 0.104, 0, 0, 0.8], [0.64, 0.085, 0.092, 0, 0.004, 0.9], [0.642, 0.076, 0.082, 0, 0.004, 0.6]], { lados: 14, aberto: true, classe: X });
  bloco('torso', gravata, 0.046, 0.045, 0.034, { y: 0.585, z: 0.137, rx: -0.2, chanfro: 0.012, topo: [1.25, 1], classe: X });
  bloco('torso', gravata, 0.062, 0.29, 0.018, { y: 0.42, z: 0.181, rx: -0.1, chanfro: 0.006, topo: [0.5, 1], classe: X });
  for (const s of [-1, 1]) {
    bloco('torso', camisa, 0.052, 0.03, 0.012, { x: s * 0.036, y: 0.612, z: 0.101, rz: s * 0.62, ry: s * 0.4, rx: -0.25, chanfro: 0.004, tom: 0.92, classe: X });
    bloco('torso', terno, 0.075, 0.3, 0.02, { x: s * 0.072, y: 0.42, z: 0.18, rz: -s * 0.24, rx: -0.09, ry: s * 0.16, chanfro: 0.007, topo: [1.25, 1], tom: 1.5, classe: X });
    bloco('torso', terno, 0.085, 0.085, 0.022, { x: s * 0.108, y: 0.565, z: 0.128, rz: -s * 0.62, rx: -0.4, ry: s * 0.3, chanfro: 0.007, tom: 1.25, classe: X });
    bloco('pelve', terno, 0.11, 0.032, 0.014, { x: s * 0.155, y: 0.02, z: 0.15, ry: s * 0.55, chanfro: 0.005, tom: 1.4, classe: X });
  }
  bloco('torso', camisa, 0.052, 0.026, 0.014, { x: 0.155, y: 0.415, z: 0.152, ry: 0.5, rz: 0.1, chanfro: 0.005, classe: X });
  bloco('torso', terno, 0.01, 0.24, 0.012, { x: 0.012, y: 0.18, z: 0.164, rx: -0.09, chanfro: 0.003, tom: 0.35, classe: X }); bloco('pelve', terno, 0.01, 0.26, 0.012, { x: 0.012, y: 0.0, z: 0.185, rx: 0.12, chanfro: 0.003, tom: 0.35, classe: X });
  for (const y of [0.18, 0.26]) bloco('torso', borracha, 0.02, 0.02, 0.012, { x: -0.012, y, z: 0.167 + (y - 0.18) * 0.08, chanfro: 0.006, classe: X });
  bloco('pelve', terno, 0.012, 0.2, 0.012, { y: -0.03, z: -0.187, rx: -0.12, chanfro: 0.003, tom: 0.3, classe: X }); bloco('torso', terno, 0.008, 0.44, 0.01, { y: 0.3, z: -0.172, chanfro: 0.003, tom: 0.6, classe: X });
  /* cabeça: rosto coberto e capacete com aba; no executivo, rosto, cabelo e óculos */
  const Y = y => y + 0.02;
  tubo('cabeca', pele, [[Y(-0.02), 0.075, 0.08], [Y(0.06), 0.085, 0.09]], { aberto: true });
  tubo('cabeca', { cor: 0x3a3a34, rug: 0.95 }, [[Y(0.02), 0.09, 0.1, 0, 0.01, 0.7], [Y(0.08), 0.135, 0.15, 0, 0.015], [Y(0.19), 0.158, 0.172], [Y(0.28), 0.15, 0.165]], { lados: 10, classe: S });
  tubo('cabeca', placa, [[Y(0.15), 0.2, 0.222, 0, -0.01, 0.75], [Y(0.2), 0.212, 0.236], [Y(0.31), 0.2, 0.224], [Y(0.385), 0.15, 0.17], [Y(0.43), 0.07, 0.08], [Y(0.44), 0, 0]], { lados: 12, classe: S });
  bloco('cabeca', placa, 0.3, 0.035, 0.12, { y: Y(0.225), z: 0.215, rx: 0.22, chanfro: 0.012, tom: 0.8, classe: S });
  bloco('cabeca', borracha, 0.29, 0.1, 0.09, { y: Y(0.165), z: 0.14, chanfro: 0.03, classe: S });
  for (const s of [-1, 1]) bloco('cabeca', lente, 0.112, 0.052, 0.022, { x: s * 0.058, y: Y(0.162), z: 0.193, ry: s * 0.2, chanfro: 0.009, topo: [0.94, 1], classe: S });
  bloco('cabeca', borracha, 0.036, 0.05, 0.03, { y: Y(0.262), z: 0.226, rx: -0.2, chanfro: 0.009, classe: S });          // suporte do visor noturno
  for (const s of [-1, 1]) bloco('cabeca', couro, 0.014, 0.15, 0.022, { x: s * 0.142, y: Y(0.09), z: 0.06, rx: 0.35, rz: s * 0.28, chanfro: 0.004, classe: S });
  tubo('cabeca', { cor: 0x23262a, rug: 0.7 }, [[0, 0.036, 0.034], [0.022, 0.034, 0.032], [0.03, 0.02, 0.02]], { y: Y(0.07), z: 0.176, rx: Math.PI / 2, lados: 8, classe: S });
  bloco('cabeca', { cor: 0x33342e, rug: 0.9 }, 0.13, 0.09, 0.09, { y: Y(0.07), z: 0.135, chanfro: 0.03, classe: S });
  for (const s of [-1, 1]) bloco('cabeca', borracha, 0.05, 0.13, 0.11, { x: s * 0.195, y: Y(0.16), chanfro: 0.02, classe: S });
  /* rosto: queixo, maçãs, boca fechada, nariz em cunha, orelha com o fone de segurança */
  tubo('cabeca', pele, [[Y(0.015), 0.062, 0.075, 0, 0.034, 0.75], [Y(0.05), 0.098, 0.118, 0, 0.026, 0.95], [Y(0.11), 0.126, 0.146, 0, 0.014], [Y(0.19), 0.148, 0.164, 0, 0.004], [Y(0.28), 0.146, 0.162], [Y(0.35), 0.11, 0.125, 0, -0.006], [Y(0.385), 0, 0]], { lados: 14, quina: 2.15, classe: G });
  bloco('cabeca', pele, 0.075, 0.042, 0.04, { y: Y(0.035), z: 0.128, chanfro: 0.018, classe: G });
  bloco('cabeca', { cor: 0x7a4a3c, rug: 0.8 }, 0.07, 0.011, 0.012, { y: Y(0.083), z: 0.154, chanfro: 0.004, classe: G });
  bloco('cabeca', pele, 0.054, 0.09, 0.05, { y: Y(0.155), z: 0.172, rx: -0.2, chanfro: 0.014, topo: [0.5, 0.5], tom: 1.05, classe: G });
  tubo('cabeca', cabelo, [[Y(0.12), 0.128, 0.09, 0, -0.072, 0.8], [Y(0.2), 0.152, 0.13, 0, -0.045], [Y(0.28), 0.158, 0.158, 0, -0.018], [Y(0.35), 0.132, 0.146, 0, -0.008, 1.3], [Y(0.395), 0.07, 0.085, 0, -0.01, 1.5], [Y(0.405), 0, 0]], { lados: 14, mancha: 0.35, classe: X });
  for (const [x, w, y, r] of [[0.07, 0.09, 0.352, -0.25], [-0.03, 0.16, 0.364, 0.12]]) bloco('cabeca', cabelo, w, 0.055, 0.1, { x, y: Y(y), z: 0.095, rz: r, rx: -0.35, chanfro: 0.022, tom: 1.35, classe: X });
  for (const s of [-1, 1]) {
    bloco('cabeca', pele, 0.026, 0.072, 0.046, { x: s * 0.153, y: Y(0.17), z: -0.004, ry: s * 0.25, chanfro: 0.011, tom: 0.92, classe: G });
    bloco('cabeca', cabelo, 0.016, 0.07, 0.036, { x: s * 0.146, y: Y(0.2), z: 0.04, chanfro: 0.006, classe: X });
    bloco('cabeca', cabelo, 0.07, 0.015, 0.02, { x: s * 0.052, y: Y(0.236), z: 0.158, rz: -s * 0.1, ry: s * 0.3, chanfro: 0.006, classe: X });
    bloco('cabeca', { cor: 0x07080a, rug: 0.12, metal: 0.4 }, 0.088, 0.054, 0.018, { x: s * 0.052, y: Y(0.197), z: 0.17, ry: s * 0.24, chanfro: 0.008, topo: [1.12, 1], classe: X });
    bloco('cabeca', borracha, 0.01, 0.014, 0.16, { x: s * 0.136, y: Y(0.208), z: 0.075, ry: -s * 0.18, chanfro: 0.003, classe: X });
  }
  bloco('cabeca', borracha, 0.03, 0.012, 0.014, { y: Y(0.212), z: 0.178, chanfro: 0.004, classe: X });
  bloco('cabeca', camisa, 0.018, 0.022, 0.022, { x: 0.166, y: Y(0.165), z: 0.006, chanfro: 0.007, classe: X });
  tubo('cabeca', camisa, [[-0.13, 0.0055, 0.0055, -0.04], [-0.06, 0.0055, 0.0055, -0.006], [0, 0.0055, 0.0055]], { x: 0.158, y: Y(0.15), z: -0.03, lados: 4, aberto: true, classe: X });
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

/* ---------------- CIVIL: gente comum (js/civis.js) ----------------
   Uma forma só para todos, e o que muda de um para outro são bits (CIVIL) e três tons da linha
   dele: a camisa (`tinta`), a pele e o cabelo (js/corpos.js, tinge 2 e 3). Homens e mulheres,
   trabalhador de obra, vendedor de avental, estudante de mochila, idoso de bengala: roupa e
   jeito de andar, nunca caricatura. Os nomes das peças seguem o soldado (+Z é a frente). */
function civil({ tubo, bloco }) {
  const K = CIVIL, camisa = { cor: 0xffffff, rug: 0.86, tinge: 1 }, pele = { cor: 0xffffff, rug: 0.7, tinge: 2 }, cabelo = { cor: 0xffffff, rug: 0.85, tinge: 3 };
  const jeans = { cor: 0x33435f, rug: 0.92 }, bermuda = { cor: 0x6b5a43, rug: 0.92 }, saia = { cor: 0x3d3446, rug: 0.88 }, tenis = { cor: 0xd8d6cf, rug: 0.7 }, sola = { cor: 0x26262a, rug: 0.9 };
  const chinelo = { cor: 0x2456a8, rug: 0.7 }, bolsa = { cor: 0x7a2f2a, rug: 0.85 }, olho = { cor: 0x120d0a, rug: 0.3 }, boca = { cor: 0x6d3f33, rug: 0.7 }, avental = { cor: 0xe9e4d8, rug: 0.9 };
  const laranja = { cor: 0xff7a1a, rug: 0.8 }, faixa = { cor: 0xe8ecd0, rug: 0.6 }, amarelo = { cor: 0xf2c21a, rug: 0.55 }, madeira = { cor: 0x5a3e26, rug: 0.8 };
  const PERNA = K.SAIA | K.BERMUDA;                       // canela de fora
  for (const [l, s] of LADOS) {
    tubo('coxa' + l, jeans, [[-0.48, 0.068, 0.076], [-0.24, 0.084, 0.096], [0, 0.112, 0.12, 0, 0, 0.9], [0.06, 0.09, 0.1, 0, 0, 0.75]], { lados: 9, mancha: 0.18, classe: K.CALCA });
    tubo('canela' + l, jeans, [[-0.42, 0.07, 0.08, 0, 0.006, 0.7], [-0.36, 0.064, 0.074], [-0.14, 0.074, 0.082, 0, -0.01], [0.04, 0.068, 0.076]], { lados: 9, mancha: 0.18, classe: K.CALCA });
    bloco('pe' + l, tenis, 0.098, 0.085, 0.265, { y: -0.03, z: 0.05, chanfro: 0.032, topo: [0.74, 0.72], classe: K.CALCA });
    bloco('pe' + l, sola, 0.106, 0.026, 0.275, { y: -0.067, z: 0.052, chanfro: 0.008, classe: K.CALCA });
    tubo('coxa' + l, bermuda, [[-0.42, 0.108, 0.118, 0, 0, 0.7], [-0.2, 0.108, 0.118], [0, 0.116, 0.124, 0, 0, 0.9], [0.06, 0.092, 0.102, 0, 0, 0.75]], { lados: 9, classe: K.BERMUDA });
    tubo('coxa' + l, pele, [[-0.47, 0.05, 0.056], [-0.3, 0.072, 0.08], [-0.12, 0.096, 0.104], [0.04, 0.1, 0.106]], { lados: 8, classe: K.SAIA });
    tubo('canela' + l, pele, [[-0.44, 0.036, 0.042], [-0.3, 0.046, 0.054, 0, -0.006], [-0.14, 0.058, 0.066, 0, -0.014], [0.04, 0.056, 0.062]], { lados: 8, classe: PERNA });
    bloco('pe' + l, pele, 0.082, 0.055, 0.235, { y: -0.035, z: 0.055, chanfro: 0.024, topo: [0.72, 0.62], classe: PERNA });
    bloco('pe' + l, chinelo, 0.098, 0.02, 0.262, { y: -0.07, z: 0.055, chanfro: 0.007, classe: PERNA });
    /* manga curta e braço de fora; a mão aberta */
    tubo('braco' + l, camisa, [[-0.17, 0.066, 0.072, 0, 0, 0.75], [-0.05, 0.068, 0.076], [0.03, 0.06, 0.07, -s * 0.014], [0.065, 0.026, 0.04, -s * 0.04]], { lados: 9 });
    tubo('braco' + l, pele, [[-0.31, 0.04, 0.043], [-0.14, 0.048, 0.052]], { lados: 8, aberto: true });
    tubo('antebraco' + l, pele, [[-0.25, 0.028, 0.032], [-0.1, 0.041, 0.044], [0.035, 0.04, 0.043]], { lados: 8 });
    bloco('antebraco' + l, pele, 0.036, 0.11, 0.074, { y: -0.3, z: 0.004, chanfro: 0.016, topo: [1, 0.8] });
    bloco('antebraco' + l, pele, 0.02, 0.06, 0.022, { x: -s * 0.004, y: -0.275, z: 0.046, rx: -0.45, chanfro: 0.008 });
  }
  tubo('pelve', jeans, [[-0.1, 0.11, 0.105, 0, 0, 0.7], [-0.02, 0.168, 0.135], [0.1, 0.17, 0.13]], { lados: 10, classe: K.CALCA });
  tubo('pelve', bermuda, [[-0.1, 0.11, 0.105, 0, 0, 0.7], [-0.02, 0.172, 0.138], [0.1, 0.172, 0.132]], { lados: 10, classe: K.BERMUDA });
  /* saia evasê até o joelho: abre para baixo, e a perna passa dentro dela */
  tubo('pelve', saia, [[-0.36, 0.215, 0.2, 0, 0.01, 0.8], [-0.2, 0.2, 0.178], [-0.02, 0.172, 0.142], [0.1, 0.17, 0.132]], { lados: 12, aberto: true, classe: K.SAIA });
  /* camiseta solta por cima do cós */
  tubo('torso', camisa, [[0.0, 0.186, 0.142, 0, 0, 0.72], [0.02, 0.188, 0.144], [0.16, 0.18, 0.136], [0.34, 0.205, 0.146], [0.46, 0.222, 0.142, 0, -0.004], [0.545, 0.2, 0.118, 0, -0.01], [0.595, 0.1, 0.09, 0, -0.008, 0.9]], { lados: 13, quina: 2.25, mancha: 0.14 });
  bloco('torso', avental, 0.32, 0.5, 0.03, { y: 0.2, z: 0.15, chanfro: 0.012, topo: [0.82, 1], classe: K.AVENTAL });
  /* colete de obra: laranja com a faixa clara dando a volta, e o capacete amarelo */
  tubo('torso', laranja, [[0.06, 0.198, 0.154], [0.3, 0.214, 0.158], [0.5, 0.232, 0.152, 0, -0.004], [0.56, 0.17, 0.11, 0, -0.008]], { lados: 13, quina: 2.25, aberto: true, classe: K.OBRA });
  tubo('torso', faixa, [[0.25, 0.212, 0.159], [0.3, 0.216, 0.161]], { lados: 13, quina: 2.25, aberto: true, classe: K.OBRA });
  tubo('cabeca', amarelo, [[0.24, 0.128, 0.14, 0, -0.004, 0.8], [0.3, 0.12, 0.132, 0, -0.008], [0.36, 0.078, 0.09, 0, -0.012], [0.38, 0, 0, 0, -0.012]], { lados: 11, classe: K.OBRA });
  bloco('cabeca', amarelo, 0.3, 0.014, 0.3, { y: 0.24, z: 0.02, chanfro: 0.006, topo: [1, 1], classe: K.OBRA });
  /* o uniforme do frentista: a faixa refletiva no peito e nas canelas, por cima da camisa (a cor dela é a `tinta`) e do jeans */
  const refletiva = { cor: 0xe8ecd8, rug: 0.35, brilho: 0xe8ecd8, forca: 0.3 };   // a fita devolve a luz: de noite ela ainda se lê
  tubo('torso', refletiva, [[0.22, 0.197, 0.15], [0.29, 0.205, 0.154]], { lados: 13, quina: 2.25, aberto: true, classe: K.UNIFORME });
  for (const [l] of LADOS) tubo('canela' + l, refletiva, [[-0.33, 0.071, 0.081], [-0.27, 0.073, 0.083]], { lados: 9, aberto: true, classe: K.UNIFORME });
  /* o bico da bomba na mão dele (a mangueira fica no desenho da bomba): o cabo na mão, a cabeça e a ponta cromada seguindo o braço (-Y) */
  const verde = { cor: 0x3f8a4a, rug: 0.5 }, cromo = { cor: 0xc9ccd0, rug: 0.3, metal: 0.7 }, borracha = { cor: 0x141516, rug: 0.9 };
  bloco('arma', verde, 0.036, 0.11, 0.05, { y: -0.3, chanfro: 0.012, classe: K.BICO });
  bloco('arma', verde, 0.046, 0.1, 0.07, { y: -0.39, z: 0.015, chanfro: 0.014, classe: K.BICO });
  tubo('arma', cromo, [[0, 0.012, 0.012], [0.15, 0.009, 0.009]], { y: -0.43, z: 0.03, rx: Math.PI, lados: 6, classe: K.BICO });
  /* o rodo do para-brisa: o cabo segue o braço e a borracha atravessa a ponta */
  bloco('arma', cromo, 0.022, 0.5, 0.022, { y: -0.55, chanfro: 0.006, classe: K.RODO });
  bloco('arma', borracha, 0.32, 0.05, 0.035, { y: -0.81, chanfro: 0.008, classe: K.RODO });
  /* a bengala mora no osso da arma, que o civil não usa: a pose a põe na mão, em pé, do comprimento até o chão */
  bloco('arma', madeira, 0.026, 1, 0.026, { y: -0.5, chanfro: 0.008, classe: K.BENGALA });
  bloco('arma', madeira, 0.028, 0.028, 0.11, { y: -0.01, z: 0.035, chanfro: 0.008, classe: K.BENGALA });
  /* o revólver, no mesmo osso (o antebraço direito): o cano segue o braço (-Y) e o cabo fica na mão. Com o braço
     esticado à frente, +Z do antebraço é para cima. O clarão só acende no quadro do tiro (FOGO) */
  const aco = { cor: 0x23262b, rug: 0.42, metal: 0.6 }, cabo = { cor: 0x3a2a1e, rug: 0.75 };
  bloco('arma', aco, 0.03, 0.2, 0.036, { y: -0.36, z: 0.066, chanfro: 0.008, classe: K.ARMADO });
  tubo('arma', aco, [[0, 0.03, 0.03], [0.07, 0.03, 0.03]], { y: -0.33, z: 0.045, lados: 7, classe: K.ARMADO });
  bloco('arma', cabo, 0.028, 0.04, 0.1, { y: -0.29, z: 0.0, rx: 0.2, chanfro: 0.01, classe: K.ARMADO });
  tubo('arma', { cor: 0xffe2a8, brilho: 0xffb545, forca: 6 }, [[0, 0, 0], [0.07, 0.055, 0.055], [0.24, 0, 0]], { y: -0.46, z: 0.066, rx: Math.PI, lados: 6, classe: CLASSE.FOGO });
  tubo('cabeca', pele, [[-0.07, 0.062, 0.066, 0, -0.012, 0.8], [0.08, 0.056, 0.06]], { lados: 8, aberto: true });
  /* rosto: queixo, maçãs, nariz, boca, orelhas, olhos e sobrancelha */
  tubo('cabeca', pele, [[0.03, 0.052, 0.062, 0, 0.034, 0.8], [0.07, 0.084, 0.1, 0, 0.022], [0.15, 0.104, 0.124, 0, 0.01], [0.23, 0.108, 0.128], [0.3, 0.088, 0.106, 0, -0.004], [0.335, 0, 0]], { lados: 12, quina: 2.1 });
  bloco('cabeca', pele, 0.036, 0.062, 0.04, { y: 0.16, z: 0.138, rx: -0.22, chanfro: 0.011, topo: [0.5, 0.5], tom: 1.05 });
  bloco('cabeca', boca, 0.052, 0.012, 0.012, { y: 0.103, z: 0.124, chanfro: 0.004 });
  for (const s of [-1, 1]) {
    bloco('cabeca', olho, 0.026, 0.015, 0.012, { x: s * 0.04, y: 0.186, z: 0.122, ry: s * 0.3, chanfro: 0.004 });
    bloco('cabeca', cabelo, 0.044, 0.011, 0.014, { x: s * 0.042, y: 0.213, z: 0.121, ry: s * 0.3, rz: -s * 0.1, chanfro: 0.004 });
    bloco('cabeca', pele, 0.02, 0.055, 0.034, { x: s * 0.108, y: 0.172, z: -0.004, ry: s * 0.25, chanfro: 0.008, tom: 0.92 });
  }
  tubo('cabeca', cabelo, [[0.13, 0.09, 0.066, 0, -0.056, 0.8], [0.21, 0.113, 0.1, 0, -0.034], [0.28, 0.108, 0.114, 0, -0.012], [0.335, 0.074, 0.084, 0, -0.008, 1.2], [0.355, 0, 0, 0, -0.008]], { lados: 11, mancha: 0.3, classe: K.CURTO });
  tubo('cabeca', cabelo, [[-0.1, 0.05, 0.03, 0, -0.112, 0.7], [0.02, 0.092, 0.05, 0, -0.1], [0.16, 0.118, 0.078, 0, -0.066], [0.27, 0.122, 0.124, 0, -0.022], [0.35, 0.07, 0.08, 0, -0.012, 1.2], [0.37, 0, 0, 0, -0.012]], { lados: 10, mancha: 0.3, classe: K.LONGO });
  tubo('cabeca', chinelo, [[0.238, 0.118, 0.134, 0, -0.004, 0.8], [0.3, 0.112, 0.126, 0, -0.008], [0.345, 0.076, 0.088, 0, -0.012], [0.365, 0, 0, 0, -0.012]], { lados: 11, classe: K.BONE });
  bloco('cabeca', chinelo, 0.17, 0.016, 0.11, { y: 0.25, z: 0.165, rx: 0.12, chanfro: 0.007, topo: [0.9, 1], classe: K.BONE });
  bloco('torso', bolsa, 0.27, 0.36, 0.13, { y: 0.32, z: -0.2, chanfro: 0.05, topo: [0.86, 0.8], classe: K.MOCHILA });
  for (const s of [-1, 1]) bloco('torso', bolsa, 0.04, 0.34, 0.02, { x: s * 0.12, y: 0.4, z: 0.142, rx: -0.06, chanfro: 0.007, tom: 0.8, classe: K.MOCHILA });
}

/* ---------------- O DONO DO MORRO: o alvo da favela (js/chefe.js) ----------------
   Tem de ser achado a 60 m no meio da guarnição e aguentar o olhar de perto: cabelo
   descolorido, camisa clara aberta e ouro onde os outros têm farda, capacete e lona.
   O colete (B) cai quando quebra, e aparecem o peito, a tatuagem e a corrente inteira.
   A calça e o cinto são os da farda, na cor dele (`tinta`); rosto e mãos, os de gente. */
function donoDoMorro({ tubo, bloco, chapa, cordao }) {
  const C = { classe: CLASSE.CHEFE }, B = { classe: CLASSE.BLINDAGEM }, Y = y => y + 0.02;
  const pele = { cor: 0xb98a68, rug: 0.62 }, camisa = { cor: 0xddd6c6, rug: 0.9 }, brim = { cor: 0xffffff, rug: 0.88, tinge: 1 }, preto = { cor: 0x121317, rug: 0.55, metal: 0.05 };
  const ouro = { cor: 0xf0b83a, rug: 0.26, metal: 0.82 }, tenis = { cor: 0xcfcfca, rug: 0.8 }, sola = { cor: 0xb8b09c, rug: 0.85 }, loiro = { cor: 0xf2dfa0, rug: 0.75 }, barba = { cor: 0x1c1512, rug: 0.9 };
  const luz = { cor: 0x2a3a08, brilho: 0xc8ff3a, forca: 1.8 }, tinta = [0.2, 0.27, 0.36], leve = [0.42, 0.48, 0.56], raiz = [0.1, 0.066, 0.056];
  for (const [l, s] of LADOS) {
    /* barra larga da bermuda, bolso, canela, meia e tênis de sola grossa */
    tubo('coxa' + l, brim, [[-0.53, 0.132, 0.15, 0, -0.006, 0.75], [-0.2, 0.128, 0.142]], { ...C, lados: 9 });
    chapa('coxa' + l, brim, 0.03, 0.15, 0.15, { ...C, x: s * 0.125, y: -0.3, tom: 1.35 });
    tubo('canela' + l, pele, [[-0.29, 0.056, 0.062, 0, -0.004], [-0.17, 0.074, 0.08, 0, -0.014], [0.02, 0.062, 0.07]], { ...C, aberto: true });
    tubo('canela' + l, tenis, [[-0.42, 0.056, 0.062], [-0.25, 0.066, 0.074, 0, -0.01]], { ...C, aberto: true });
    tubo('pe' + l, tenis, [[-0.06, 0.066, 0.152, 0, 0.055], [-0.01, 0.066, 0.146, 0, 0.05], [0.03, 0.054, 0.098, 0, 0.014], [0.075, 0.052, 0.062, 0, -0.012]], { ...C, quina: 2.8, aberto: true });
    tubo('pe' + l, sola, [[-0.09, 0.07, 0.158, 0, 0.055], [-0.048, 0.076, 0.166, 0, 0.055]], { ...C, quina: 2.8 });
    chapa('pe' + l, ouro, 0.13, 0.022, 0.09, { ...C, y: -0.012, z: 0.045, rx: 0.65 });
    /* manga curta e larga, braço forte, tatuagem de triângulos: fechada no esquerdo, faixa no direito */
    tubo('braco' + l, camisa, [[-0.2, 0.118, 0.124, 0, 0, 0.82], [-0.04, 0.112, 0.118, -s * 0.002], [0.06, 0.084, 0.096, -s * 0.03], [0.09, 0, 0, -s * 0.05]], { ...C, aberto: true });
    tubo('braco' + l, pele, [[-0.34, 0.063, 0.067], [-0.25, 0.078, 0.084], [-0.16, 0.086, 0.092]], { ...C, aberto: true, risco: (k, i, m) => (l === 'E' ? m === i % 2 : !k && m) && tinta });
    tubo('antebraco' + l, pele, l === 'E' ? [[-0.255, 0.046, 0.05], [-0.2, 0.054, 0.058], [-0.145, 0.063, 0.068], [-0.09, 0.07, 0.075], [-0.03, 0.071, 0.076], [0.045, 0.06, 0.064]] : [[-0.255, 0.046, 0.05], [-0.13, 0.066, 0.071], [-0.03, 0.071, 0.076], [0.045, 0.06, 0.064]],
      { ...C, aberto: true, risco: (k, i, m) => l === 'E' && (k === 2 ? tinta : (i + k) % 2 ? !m && tinta : m && k < 4 && leve) });
  }
  /* o peito, com a tatuagem no alto; a camisa aberta por cima, a aba solta e a gola */
  tubo('torso', pele, [[0.03, 0.208, 0.164, 0, 0, 0.85], [0.2, 0.232, 0.184], [0.32, 0.272, 0.2, 0, 0.002], [0.4, 0.294, 0.208, 0, 0.004], [0.48, 0.302, 0.196], [0.56, 0.255, 0.158], [0.64, 0.108, 0.108, 0, 0, 0.85]],
    { ...C, lados: 14, quina: 2.3, aberto: true, risco: (k, i, m) => { const n = Math.min(i, 13 - i); return k > 1 && k < 5 && n < 3 && n > 0 === (m === k % 2) && (k > 2 ? tinta : leve); } });
  tubo('torso', camisa, [[0.04, 0.24, 0.196, 0, -0.004, 0.9], [0.2, 0.256, 0.206, 0, -0.004], [0.4, 0.31, 0.222, 0, -0.004], [0.51, 0.312, 0.198, 0, -0.006], [0.585, 0.216, 0.15, 0, -0.01], [0.65, 0.128, 0.13, 0, -0.008, 0.95]], { ...C, lados: 14, quina: 2.3, aberto: true, abre: 2, molde: (k, i, v) => { if (k > 2 && Math.min(i, 13 - i) === 1) { v[0] *= 1.28; v[2] *= 0.6; } } });
  tubo('pelve', camisa, [[-0.2, 0.312, 0.258, 0, -0.004, 0.8], [0.0, 0.274, 0.224, 0, -0.002], [0.12, 0.236, 0.194, 0, -0.004, 0.95]], { ...C, lados: 14, quina: 2.5, aberto: true, abre: 2 });
  for (const s of [-1, 1]) chapa('torso', camisa, 0.07, 0.13, 0.014, { ...C, x: s * 0.118, y: 0.605, z: 0.09, rz: s * 0.62, ry: s * 0.6, rx: -0.5, tom: 1.05 });
  chapa('pelve', ouro, 0.085, 0.055, 0.02, { ...C, y: 0.095, z: 0.192 });
  /* corrente grossa deitada na pele, no decote do colete, e a medalha que acende */
  const meia = [[0, 0.476, 0.217], [0.036, 0.49, 0.216], [0.066, 0.527, 0.194], [0.086, 0.57, 0.156], [0.094, 0.612, 0.108], [0.092, 0.64, 0.05]], elos = [];
  for (let i = -8; i <= 8; i++) {
    const u = 5 * (Math.abs(i) / 8) ** 1.15, k = Math.min(4, Math.floor(u)), f = u - k, [P, Q] = [meia[k], meia[k + 1]];
    elos.push([(P[0] + (Q[0] - P[0]) * f) * Math.sign(i), P[1] + (Q[1] - P[1]) * f, P[2] + (Q[2] - P[2]) * f, 0.018]);
  }
  cordao('torso', ouro, elos, C);
  tubo('torso', ouro, [[0, 0.05, 0.05], [0.016, 0.05, 0.05], [0.022, 0.036, 0.036]], { ...C, y: 0.425, z: 0.206, rx: Math.PI / 2 }); chapa('torso', luz, 0.03, 0.03, 0.012, { ...C, y: 0.425, z: 0.23, rz: Math.PI / 4 });
  /* cabeça: descolorido no alto e raspado dos lados, óculos de armação dourada, barba desenhada */
  tubo('cabeca', loiro, [[Y(0.13), 0.146, 0.112, 0, -0.052, raiz], [Y(0.2), 0.154, 0.138, 0, -0.036, raiz], [Y(0.262), 0.158, 0.16, 0, -0.018, [0.64, 0.53, 0.42]], [Y(0.335), 0.146, 0.162, 0, 0.006, 1.05], [Y(0.4), 0.092, 0.112, 0, 0.012, 1.12], [Y(0.418), 0, 0, 0, 0.004, 1.12]], { ...C, lados: 12, mancha: 0.12 });
  tubo('cabeca', barba, [[Y(-0.006), 0.052, 0.066, 0, -0.04, 0.8], [Y(0.03), 0.098, 0.126, 0, -0.032], [Y(0.056), 0.112, 0.136, 0, -0.024]], { ...C, lados: 14, quina: 2.15, aberto: true, abre: 6, ry: Math.PI });
  for (const s of [-1, 1]) {
    bloco('cabeca', { cor: 0x07080a, rug: 0.08, metal: 0.5 }, 0.106, 0.064, 0.02, { ...C, x: s * 0.058, y: Y(0.198), z: 0.172, ry: s * 0.3, chanfro: 0.012, topo: [1.1, 1] });
    chapa('cabeca', ouro, 0.114, 0.009, 0.024, { ...C, x: s * 0.058, y: Y(0.232), z: 0.172, ry: s * 0.3 });
    chapa('cabeca', ouro, 0.009, 0.014, 0.17, { ...C, x: s * 0.14, y: Y(0.216), z: 0.08, ry: -s * 0.25 });
    chapa('cabeca', barba, 0.066, 0.017, 0.016, { ...C, x: s * 0.03, y: Y(0.104), z: 0.16, ry: s * 0.18, rz: -s * 0.2 }); chapa('cabeca', barba, 0.013, 0.05, 0.014, { ...C, x: s * 0.056, y: Y(0.072), z: 0.153, ry: s * 0.35, rz: s * 0.16 });
  }
  /* relógio no pulso que segura o guarda-mão */
  tubo('antebracoE', ouro, [[-0.245, 0.055, 0.059], [-0.205, 0.06, 0.064]], { ...C, aberto: true }); chapa('antebracoE', ouro, 0.056, 0.056, 0.022, { ...C, x: 0.052, y: -0.225, z: 0.03, ry: 1.05 });
  /* COLETE: preto, de decote baixo; em ouro, as duas placas do peito, a barra e o vagalume das costas */
  const decote = (k, i, v) => { const n = Math.min(i, 11 - i); if (k > 2 && n < 2) { const f = k === 3 ? [0.075, 0.035][n] : [0.147, 0.09][n]; v[1] -= f; v[2] += k === 3 ? [0.022, 0.012][n] : [0.07, 0.08][n]; } };
  tubo('torso', preto, [[0.08, 0.268, 0.226, 0, 0, 0.8], [0.26, 0.288, 0.236], [0.42, 0.332, 0.248], [0.53, 0.322, 0.222, 0, -0.004], [0.607, 0.222, 0.172, 0, -0.008]], { ...B, lados: 12, quina: 2.4, aberto: true, molde: decote });
  tubo('torso', ouro, [[0.075, 0.272, 0.231], [0.105, 0.277, 0.235]], { ...B, lados: 12, quina: 2.4, aberto: true });
  bloco('torso', ouro, 0.3, 0.115, 0.034, { ...B, y: 0.335, z: 0.243, chanfro: 0.015, topo: [1.12, 1] }); bloco('torso', ouro, 0.25, 0.1, 0.034, { ...B, y: 0.212, z: 0.234, rx: -0.08, chanfro: 0.015, topo: [1.16, 1] });
  chapa('torso', preto, 0.016, 0.066, 0.012, { ...B, y: 0.342, z: 0.258 }); chapa('torso', luz, 0.018, 0.02, 0.012, { ...B, y: 0.3, z: 0.259 });
  for (const s of [-1, 1]) {
    chapa('torso', preto, 0.026, 0.085, 0.012, { ...B, x: s * 0.052, y: 0.348, z: 0.257, rz: -s * 1.05, topo: [2, 1] }); chapa('torso', preto, 0.02, 0.06, 0.012, { ...B, x: s * 0.042, y: 0.315, z: 0.257, rz: -s * 1.85, topo: [2, 1] });
    chapa('torso', ouro, 0.07, 0.2, 0.014, { ...B, x: s * 0.1, y: 0.43, z: -0.25, rz: -s * 0.95, topo: [1.9, 1] });
    chapa('torso', ouro, 0.05, 0.15, 0.014, { ...B, x: s * 0.085, y: 0.335, z: -0.246, rz: -s * 1.75, topo: [1.9, 1], tom: 0.85 });
  }
  chapa('torso', ouro, 0.06, 0.2, 0.03, { ...B, y: 0.38, z: -0.248, topo: [0.7, 1] }); chapa('torso', luz, 0.056, 0.075, 0.034, { ...B, y: 0.25, z: -0.244, topo: [1.15, 1] });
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
  /* pele e roupa levam o tom do indivíduo: de longe, de noite, elas escurecem (js/night.js) */
  const pele = { cor: 0x8d9a78, rug: 0.82, tinge: 1 }, ferida = { cor: 0x4f1512, rug: 0.45 }, calca = { cor: 0x353a47, rug: 0.95, tinge: 1 }, camisa = { cor: 0x9a8f7c, rug: 0.95, tinge: 1 };
  const olho = { cor: 0x140a02, brilho: 0xffa21e, forca: 2.0 }, osso = { cor: 0xcdbf98, rug: 0.7 }, cabelo = { cor: 0x211c17, rug: 0.95 }, breu = { cor: 0x120707, rug: 1 }, sapato = { cor: 0x241d18, rug: 0.85 };
  const M = { mancha: 0.42 };
  /* sangue: poça de borda irregular colada na superfície (z para fora) */
  const poca = (o, w, h, op) => tubo(o, ferida, [[-0.006, w * 1.02, h * 1.02], [0.004, w, h], [0.007, w * 0.45, h * 0.5, w * 0.12, -h * 0.2, 0.8]], { lados: 9, quina: 1.6, ...op, rx: Math.PI / 2 + (op.rx || 0) });
  for (const [l, s] of LADOS) {
    const g = l === 'E' ? 1.16 : 1;
    tubo('coxa' + l, calca, [[-0.47, 0.074, 0.083], [-0.3, 0.086, 0.1], [-0.12, 0.106, 0.122], [0.0, 0.114, 0.128], [0.07, 0.09, 0.1, 0, 0, 0.75]], { lados: 10, mancha: 0.22 });
    if (l === 'E') {
      tubo('canela' + l, calca, [[-0.42, 0.086, 0.098, 0, 0.004, 0.6], [-0.33, 0.078, 0.09], [-0.18, 0.078, 0.088, 0, -0.008], [0.05, 0.074, 0.083]], { lados: 10, rasgo: 0.05, mancha: 0.22 });
      tubo('canela' + l, pele, [[-0.02, 0.045, 0.05], [0.008, 0.036, 0.042], [0.014, 0, 0]], { y: -0.01, z: 0.08, rx: Math.PI / 2, lados: 9, quina: 1.7, tom: 0.9 }); poca('canela' + l, 0.024, 0.03, { x: 0.008, y: -0.012, z: 0.094 });
      bloco('pe' + l, sapato, 0.12, 0.1, 0.27, { y: -0.03, z: 0.045, chanfro: 0.036, topo: [0.75, 0.8] }); bloco('pe' + l, breu, 0.125, 0.025, 0.29, { y: -0.0685, z: 0.05, chanfro: 0.008 });
    } else {
      tubo('canela' + l, calca, [[-0.2, 0.094, 0.1, 0, 0, 0.55], [-0.08, 0.082, 0.09], [0.05, 0.074, 0.083]], { lados: 10, rasgo: 0.1, mancha: 0.22 });
      tubo('canela' + l, pele, [[-0.44, 0.042, 0.05], [-0.36, 0.044, 0.05], [-0.23, 0.064, 0.074, 0, -0.016], [-0.1, 0.06, 0.066, 0, -0.006]], { lados: 10, ...M });
      poca('canela' + l, 0.018, 0.07, { x: -0.014, y: -0.29, z: 0.05, rx: -0.1 });
      bloco('pe' + l, pele, 0.09, 0.065, 0.2, { y: -0.045, z: 0.03, chanfro: 0.026, topo: [0.7, 0.75], tom: 0.85 });
      for (let i = 0; i < 4; i++) tubo('pe' + l, pele, [[0, 0.013, 0.012, 0, 0, 0.9], [0.05, 0.012, 0.011, 0, 0, 0.7], [0.062, 0, 0, 0, 0, 0.4]], { x: -0.033 + i * 0.022, y: -0.064, z: 0.115 + (i < 2 ? 0.004 : -0.006), rx: Math.PI / 2, lados: 5, aberto: true });
    }
    /* manga em farrapos sobre um braço seco: ombro ossudo, cotovelo, garra de ponta escura */
    tubo('braco' + l, camisa, [[-0.2, 0.082 * g, 0.088 * g, 0, 0, 0.55], [-0.09, 0.077 * g, 0.084 * g, 0, 0, 0.9], [0.0, 0.079 * g, 0.088 * g], [0.045, 0.064 * g, 0.075 * g, -s * 0.018], [0.075, 0.03, 0.044, -s * 0.042]], { lados: 12, rasgo: 0.1, mancha: 0.25 });
    tubo('braco' + l, pele, [[-0.35, 0.045 * g, 0.049 * g], [-0.29, 0.043 * g, 0.047 * g], [-0.17, 0.059 * g, 0.064 * g], [-0.05, 0.06 * g, 0.064 * g]], { lados: 10, ...M });
    tubo('antebraco' + l, pele, [[-0.3, 0.033 * g, 0.03 * g, 0, 0, 0.8], [-0.22, 0.038 * g, 0.038 * g], [-0.1, 0.055 * g, 0.058 * g, 0, 0.004], [-0.01, 0.05 * g, 0.054 * g], [0.045, 0.04 * g, 0.043 * g]], { lados: 10, ...M });
    bloco('antebraco' + l, pele, 0.09 * g, 0.105, 0.045, { y: -0.345, chanfro: 0.02, topo: [0.72, 1], tom: 0.88 });
    for (const [i, x] of [-0.036, -0.012, 0.012, 0.036].entries()) tubo('antebraco' + l, pele, [[-0.14 + i % 3 * 0.012, 0, 0, 0, 0.036, 0.12], [-0.1, 0.0085, 0.009, 0, 0.02, 0.3], [-0.055, 0.0115, 0.012, 0, 0.002, 0.8], [0, 0.011, 0.013, 0, 0, 0.85]], { x: x * g, y: -0.388, z: 0.008, rx: -0.2, rz: x * 3.2, lados: 6, aberto: true });
    tubo('antebraco' + l, pele, [[-0.1, 0, 0, 0, 0.02, 0.12], [-0.065, 0.01, 0.01, 0, 0.008, 0.4], [0, 0.014, 0.015]], { x: -s * 0.045 * g, y: -0.33, z: 0.016, rx: -0.4, rz: -s * 0.6, lados: 6, aberto: true });
  }
  bloco('antebracoD', ferida, 0.034, 0.15, 0.03, { x: -0.036, y: -0.13, z: 0.034, ry: -0.7, chanfro: 0.013 });
  bloco('antebracoD', osso, 0.014, 0.12, 0.014, { x: -0.044, y: -0.13, z: 0.043, chanfro: 0.005 });
  tubo('pelve', calca, [[-0.1, 0.12, 0.12, 0, 0, 0.7], [-0.02, 0.196, 0.16], [0.1, 0.196, 0.16], [0.15, 0.18, 0.15]], { lados: 10 });
  tubo('pelve', sapato, [[0.075, 0.202, 0.166], [0.11, 0.202, 0.166]], { lados: 10, aberto: true });
  /* tronco: peito nu afundado e barriga solta, e por cima a camisa sem botões, em tiras embaixo */
  tubo('torso', pele, [[0.0, 0.195, 0.166, 0, 0.012, 0.8], [0.09, 0.196, 0.178, 0, 0.022], [0.2, 0.2, 0.17, 0, 0.012], [0.33, 0.236, 0.172, 0, -0.012], [0.45, 0.25, 0.174, 0, -0.032], [0.55, 0.21, 0.14, 0, -0.046], [0.62, 0.095, 0.095, 0, -0.024, 0.75]], { lados: 14, quina: 2.2, ...M });
  tubo('torso', camisa, [[-0.12, 0.25, 0.206, 0, 0.004, 0.5], [0.02, 0.232, 0.198, 0, 0.008, 0.8], [0.12, 0.22, 0.2, 0, 0.018], [0.26, 0.238, 0.192, 0, 0.004], [0.4, 0.27, 0.194, 0, -0.022], [0.5, 0.272, 0.18, 0, -0.036], [0.57, 0.2, 0.14, 0, -0.046], [0.625, 0.112, 0.112, 0, -0.03, 0.85]], { lados: 18, quina: 2.2, aberto: true, abre: 2, rasgo: 0.13, mancha: 0.25 });
  for (const s of [-1, 1]) {                        // as bandas abertas e a gola
    bloco('torso', camisa, 0.034, 0.36, 0.01, { x: s * 0.137, y: 0.38, z: 0.153, ry: s * 0.5, rx: -0.12, rz: -s * 0.02, chanfro: 0.004, topo: [2, 1] });
    bloco('torso', camisa, 0.09, 0.05, 0.016, { x: s * 0.09, y: 0.6, z: 0.052, rz: s * 0.5, ry: s * 0.8, chanfro: 0.006, tom: 1.15 });
    bloco('torso', pele, 0.13, 0.024, 0.03, { x: s * 0.075, y: 0.535, z: 0.088, rz: s * 0.12, ry: s * 0.35, chanfro: 0.01, tom: 1.12 });
  }
  /* mordida no lado: carne e costelas curvas; sangue que escorreu do queixo */
  tubo('torso', ferida, [[-0.02, 0.075, 0.1], [0.008, 0.066, 0.09], [0.011, 0.03, 0.05, 0, 0, 0.6]], { x: 0.075, y: 0.32, z: 0.154, rx: Math.PI / 2 - 0.05, lados: 11, quina: 1.7 });
  for (let i = 0; i < 4; i++) tubo('torso', osso, [[-0.055, 0.0075, 0.009, 0, -0.012], [0, 0.0095, 0.011], [0.055, 0.0075, 0.009, 0, -0.016]], { x: 0.078, y: 0.258 + i * 0.041, z: 0.171 - Math.abs(i - 1) * 0.003, rz: Math.PI / 2 + 0.16, ry: 0.35, lados: 5 });
  for (const [x, y, w, h, z] of [[-0.02, 0.49, 0.05, 0.055, 0.134], [-0.028, 0.41, 0.022, 0.08, 0.149], [0.008, 0.43, 0.013, 0.06, 0.147]]) poca('torso', w, h, { x, y, z, rx: -0.14 });
  poca('torso', 0.05, 0.03, { x: -0.135, y: 0.44, z: 0.166, rx: -0.12 }); poca('pelve', 0.06, 0.045, { x: 0.1, y: -0.02, z: 0.16, rx: 0.1 });
  for (let i = 0; i < 5; i++) bloco('torso', camisa, 0.04, 0.042, 0.03, { y: 0.24 + i * 0.075, z: -0.192 - Math.sin(i / 4 * 3.1) * 0.022, chanfro: 0.012, tom: 0.9 });
  /* cabeça caída: maçã saltada e bochecha funda, órbita escura, queixo solto, cabelo em chumaços */
  tubo('cabeca', pele, [[-0.06, 0.056, 0.06], [0.07, 0.058, 0.066]], { lados: 8, aberto: true, tom: 0.85 });
  tubo('cabeca', pele, [[0.055, 0.07, 0.082, 0, 0.004, 0.7], [0.1, 0.094, 0.112, 0, 0.006, 0.8], [0.145, 0.106, 0.13, 0, 0.004, 0.85], [0.19, 0.134, 0.146, 0, -0.002], [0.26, 0.143, 0.157, 0, -0.01], [0.33, 0.12, 0.137, 0, -0.016], [0.375, 0.066, 0.08, 0, -0.02], [0.39, 0, 0, 0, -0.02]], { lados: 14, mancha: 0.3 });
  for (const s of [-1, 1]) {
    bloco('cabeca', pele, 0.095, 0.036, 0.05, { x: s * 0.055, y: 0.243, z: 0.128, rz: s * 0.2, rx: 0.3, ry: s * 0.3, chanfro: 0.015, tom: 0.92 });
    bloco('cabeca', pele, 0.05, 0.03, 0.07, { x: s * 0.098, y: 0.167, z: 0.082, ry: s * 0.7, rz: -s * 0.15, chanfro: 0.012 });
    bloco('cabeca', breu, 0.066, 0.052, 0.03, { x: s * 0.054, y: 0.203, z: 0.129, ry: s * 0.3, chanfro: 0.016 });
    tubo('cabeca', olho, [[0, 0.0155, 0.0145], [0.012, 0, 0]], { x: s * 0.052, y: 0.203, z: 0.144, rx: Math.PI / 2, lados: 8, aberto: true });
    bloco('cabeca', pele, 0.024, s > 0 ? 0.07 : 0.042, 0.044, { x: s * 0.146, y: s > 0 ? 0.19 : 0.203, z: -0.01, ry: s * 0.3, chanfro: 0.01, tom: 0.85 });
    bloco('cabeca', pele, 0.022, 0.12, 0.05, { x: s * 0.07, y: 0.055, z: 0.045, rx: 0.3, chanfro: 0.009, tom: 0.75 });
  }
  bloco('cabeca', breu, 0.034, 0.042, 0.016, { y: 0.155, z: 0.133, chanfro: 0.006, topo: [0.4, 1] });
  bloco('cabeca', pele, 0.026, 0.05, 0.03, { y: 0.19, z: 0.142, rx: -0.2, chanfro: 0.008, topo: [0.7, 0.7] });
  bloco('cabeca', breu, 0.105, 0.105, 0.07, { y: 0.06, z: 0.078, chanfro: 0.022 });
  for (let i = -3; i <= 3; i++) if (i !== 1) bloco('cabeca', osso, 0.013, i % 2 ? 0.026 : 0.019, 0.012, { x: i * 0.0155, y: 0.109, z: 0.126 - Math.abs(i) * 0.005, rz: i * 0.05, chanfro: 0.004, tom: i % 2 ? 0.85 : 1 });
  for (let i = -2; i <= 2; i++) if (i !== -1) bloco('cabeca', osso, 0.013, 0.02, 0.012, { x: i * 0.018, y: 0.017, z: 0.123 - Math.abs(i) * 0.005, rz: -i * 0.06, chanfro: 0.004, tom: 0.85 });
  bloco('cabeca', pele, 0.125, 0.036, 0.1, { y: -0.008, z: 0.078, rx: 0.3, chanfro: 0.016, topo: [1.05, 1], tom: 0.85 });
  bloco('cabeca', ferida, 0.075, 0.034, 0.014, { x: -0.012, y: -0.012, z: 0.125, rx: 0.3, chanfro: 0.006 });
  poca('cabeca', 0.042, 0.03, { x: -0.062, y: 0.305, z: 0.118, rx: -0.45 });
  tubo('cabeca', cabelo, [[0.16, 0.142, 0.115, 0.004, -0.056, 0.8], [0.27, 0.149, 0.138, 0.006, -0.034], [0.34, 0.122, 0.125, 0.01, -0.03, 1.2], [0.388, 0.06, 0.07, 0.014, -0.03, 1.4], [0.402, 0, 0, 0.014, -0.03]], { lados: 12, rasgo: 0.08, mancha: 0.4 });
  for (const [a, y, c] of [[1.35, 0.3, 0.15], [1.9, 0.28, 0.2], [2.6, 0.27, 0.21], [3.3, 0.27, 0.19], [4.0, 0.28, 0.22], [4.6, 0.3, 0.13], [0.55, 0.355, 0.12]]) tubo('cabeca', cabelo, [[-c, 0, 0, 0, 0.012], [-c * 0.5, 0.02, 0.009, 0, 0.016], [0, 0.026, 0.014]], { x: Math.sin(a) * 0.142, y, z: Math.cos(a) * 0.142 - 0.022, ry: a, lados: 5, aberto: true, tom: 1 + 0.4 * Math.sin(a * 5) });
}

/* ---------------- ROBÔ SENTINELA: bloco sobre pernas, um olho e um canhão ---------------- */
function robo({ tubo, bloco }) {
  const casco = { cor: 0xffffff, rug: 0.55, metal: 0.25, tinge: 1 }, ferro = { cor: 0x32363d, rug: 0.45, metal: 0.7 }, junta = { cor: 0x17191d, rug: 0.75, metal: 0.4 };
  const faixa = { cor: 0xe0a21a, rug: 0.6, metal: 0.1 }, olho = { cor: 0x200404, brilho: 0xff2a10, forca: 1.6 }, tubulacao = { cor: 0x70563a, rug: 0.5, metal: 0.6 };
  for (const [l, s] of LADOS) {
    tubo('coxa' + l, junta, [[-0.09, 0.09, 0.09], [0.09, 0.09, 0.09]], { rz: Math.PI / 2, lados: 9 });
    bloco('coxa' + l, casco, 0.2, 0.37, 0.24, { y: -0.215, chanfro: 0.045, topo: [1.1, 1.15] });
    bloco('coxa' + l, ferro, 0.06, 0.24, 0.16, { x: s * 0.115, y: -0.2, chanfro: 0.02 });
    tubo('canela' + l, junta, [[-0.11, 0.075, 0.075], [0.11, 0.075, 0.075]], { rz: Math.PI / 2, lados: 9 });
    bloco('canela' + l, casco, 0.2, 0.38, 0.24, { y: -0.25, z: -0.01, chanfro: 0.045, topo: [0.75, 0.8] });
    bloco('canela' + l, faixa, 0.15, 0.13, 0.05, { y: -0.03, z: 0.1, chanfro: 0.02 });
    tubo('canela' + l, tubulacao, [[-0.32, 0.018, 0.018], [-0.02, 0.018, 0.018]], { x: s * 0.07, z: -0.13, lados: 6, aberto: true });
    bloco('pe' + l, ferro, 0.24, 0.1, 0.4, { y: -0.07, z: 0.05, chanfro: 0.03, topo: [0.75, 0.75] });
    bloco('pe' + l, casco, 0.18, 0.08, 0.2, { y: 0.0, z: 0.0, chanfro: 0.03 });
    for (const x of [-0.07, 0.07]) bloco('pe' + l, junta, 0.07, 0.06, 0.1, { x, y: -0.09, z: 0.26, chanfro: 0.02 });
    /* ombros largos: a silhueta de longe. O eixo prende o ombro ao tórax (o vão era de 6 cm) */
    tubo('torso', junta, [[-0.09, 0.085, 0.085], [0.09, 0.085, 0.085]], { x: s * 0.37, y: 0.52, rz: Math.PI / 2, lados: 9 });
    bloco('braco' + l, casco, 0.24, 0.26, 0.34, { x: s * 0.03, y: 0.03, chanfro: 0.06, topo: [0.75, 0.8] });
    bloco('braco' + l, faixa, 0.245, 0.045, 0.345, { x: s * 0.03, y: -0.075, chanfro: 0.012 });
    tubo('braco' + l, ferro, [[-0.3, 0.07, 0.07], [-0.08, 0.08, 0.08]], { lados: 8 });
    tubo('antebraco' + l, junta, [[-0.09, 0.075, 0.075], [0.09, 0.075, 0.075]], { rz: Math.PI / 2, lados: 9 });
  }
  bloco('antebracoE', casco, 0.17, 0.27, 0.19, { y: -0.16, chanfro: 0.04, topo: [0.85, 0.85] });
  bloco('antebracoE', ferro, 0.12, 0.08, 0.13, { y: -0.32, chanfro: 0.03 });
  for (const [x, z] of [[-0.04, 0.05], [0.04, 0.05], [0, -0.05]]) bloco('antebracoE', ferro, 0.035, 0.15, 0.04, { x, z, y: -0.41, rx: z > 0 ? -0.2 : 0.25, chanfro: 0.012 });
  /* o canhão é a mão direita, no osso da arma (cano em +Z), e o antebraço curto
     vai do cotovelo até dentro dele: sem esta peça ele flutuava a 11 cm do braço */
  bloco('antebracoD', casco, 0.15, 0.19, 0.16, { y: -0.13, chanfro: 0.035, topo: [0.9, 0.9] });
  tubo('antebracoD', ferro, [[-0.27, 0.06, 0.06], [-0.02, 0.066, 0.066]], { lados: 8 });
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
  tubo('cabeca', junta, [[-0.11, 0.1, 0.1], [0.05, 0.085, 0.085]], { lados: 9 });
  bloco('cabeca', casco, 0.34, 0.24, 0.34, { y: 0.16, chanfro: 0.06, topo: [0.8, 0.85] });
  bloco('cabeca', junta, 0.26, 0.11, 0.05, { y: 0.17, z: 0.165, chanfro: 0.02 });
  tubo('cabeca', olho, [[0, 0.042, 0.042], [0.03, 0.042, 0.042], [0.045, 0.025, 0.025]], { y: 0.17, z: 0.185, rx: Math.PI / 2, lados: 10 });
  bloco('cabeca', ferro, 0.05, 0.12, 0.16, { x: 0.18, y: 0.17, chanfro: 0.018 }); bloco('cabeca', ferro, 0.05, 0.12, 0.16, { x: -0.18, y: 0.17, chanfro: 0.018 });
  tubo('cabeca', junta, [[0, 0.01, 0.01], [0.13, 0.006, 0.006]], { x: -0.14, y: 0.24, z: -0.06, lados: 5 });
}

/* ---------------- FANTASMA: mortalha de capuz, garras à frente, barra que some ----------------
   Dois comandos, como sempre foi: o manto (material básico translúcido, cor e
   transparência por vértice) e os olhos. Nada de esqueleto: ele flutua. */
export function montarFantasma() {
  const { tubo, bloco, fechar } = oficina(), o = 'torso';
  const pano = { cor: 0x8fb4d6 }, breu = { cor: 0x04070d }, osso = { cor: 0xe4f2fb };
  tubo(o, pano, [[0.02, 0.2, 0.16, 0.03, -0.34], [0.38, 0.25, 0.2, 0.01, -0.17, 0.9], [0.8, 0.215, 0.17, 0, -0.05], [1.1, 0.225, 0.165], [1.27, 0.26, 0.155, 0, 0, 1.1], [1.37, 0.2, 0.14], [1.45, 0.12, 0.12, 0, 0, 0.8]], { lados: 18, rasgo: 0.32, mancha: 0.5, aberto: true });
  for (const s of [-1, 1]) {
    tubo(o, pano, [[-0.46, 0.105, 0.15, 0, -0.05, 0.6], [-0.3, 0.09, 0.115, 0, -0.03, 0.85], [-0.12, 0.07, 0.08], [0.05, 0.066, 0.075]], { x: s * 0.225, y: 1.27, z: 0.0, rx: -1.15, rz: s * 0.16, lados: 12, rasgo: 0.14, mancha: 0.45, aberto: true });
    const X = s * 0.288, Y = 1.1, Z = 0.36;                       // punho, palma e garras
    tubo(o, osso, [[-0.09, 0.022, 0.017], [0.08, 0.016, 0.014]], { x: X, y: Y, z: Z, rx: -1.15, lados: 6, tom: 0.8 });
    bloco(o, osso, 0.075, 0.08, 0.028, { x: X, y: Y - 0.03, z: Z + 0.11, rx: -1.2, chanfro: 0.011, topo: [0.6, 1] });
    for (const x of [-0.03, -0.01, 0.01, 0.03]) tubo(o, osso, [[-0.17, 0, 0, 0, -0.055, 0.6], [-0.09, 0.0075, 0.0075, 0, -0.008], [0, 0.0095, 0.01]], { x: X + x, y: Y - 0.042, z: Z + 0.145, rx: -1.25, rz: x * 5, lados: 5, aberto: true });
    tubo(o, osso, [[-0.09, 0, 0, 0, -0.02, 0.6], [0, 0.0095, 0.01]], { x: X - s * 0.04, y: Y - 0.03, z: Z + 0.1, rx: -1.0, rz: -s * 0.7, lados: 5, aberto: true });
  }
  tubo(o, pano, [[1.36, 0.19, 0.155, 0, -0.01, 0.8], [1.48, 0.158, 0.165, 0, -0.015], [1.62, 0.166, 0.182, 0, -0.03, 1.1], [1.74, 0.13, 0.155, 0, -0.055, 1.1], [1.83, 0.055, 0.08, 0, -0.11], [1.88, 0, 0, 0, -0.17]], { lados: 16, mancha: 0.35 });
  /* a boca do capuz: aro de pano, o escuro, e a caveira que mal aparece lá dentro */
  tubo(o, breu, [[0, 0.112, 0.15], [0.022, 0.106, 0.143], [0.024, 0, 0]], { y: 1.585, z: 0.132, rx: Math.PI / 2 - 0.08, lados: 16 });
  tubo(o, pano, [[-0.03, 0.138, 0.178], [0.05, 0.128, 0.168, 0, 0, 1.25], [0.052, 0.106, 0.142, 0, 0, 0.7], [0.02, 0.102, 0.138, 0, 0, 0.3]], { y: 1.585, z: 0.128, rx: Math.PI / 2 - 0.08, lados: 16, aberto: true });
  bloco(o, osso, 0.13, 0.05, 0.02, { y: 1.665, z: 0.152, chanfro: 0.009, topo: [0.75, 1], tom: 0.62 });
  for (const s of [-1, 1]) bloco(o, osso, 0.052, 0.03, 0.02, { x: s * 0.05, y: 1.56, z: 0.156, rz: -s * 0.35, chanfro: 0.008, tom: 0.7 });
  bloco(o, osso, 0.026, 0.05, 0.018, { y: 1.585, z: 0.158, chanfro: 0.006, topo: [0.6, 1], tom: 0.6 });
  bloco(o, breu, 0.05, 0.06, 0.012, { y: 1.497, z: 0.16, chanfro: 0.01 });
  for (let i = -2; i <= 2; i++) bloco(o, osso, 0.011, 0.02, 0.01, { x: i * 0.014, y: 1.53, z: 0.164, chanfro: 0.003, tom: 0.75 });
  bloco(o, osso, 0.066, 0.022, 0.02, { y: 1.46, z: 0.156, chanfro: 0.008, tom: 0.6 });
  const manto = fechar(), P = manto.attributes.position, N = manto.attributes.normal, C = manto.attributes.aCor, cor = new Float32Array(P.count * 4);
  for (let i = 0; i < P.count; i++) {             // sem luz no material: o volume vai na cor, e a barra se desfaz
    const luz = 0.62 + 0.26 * N.getY(i) + 0.2 * Math.abs(N.getX(i)) + 0.12 * N.getZ(i), y = P.getY(i);
    for (let k = 0; k < 3; k++) cor[i * 4 + k] = C.getComponent(i, k) * luz;
    cor[i * 4 + 3] = Math.min(1, Math.max(0, (y - 0.08) / 0.85)) ** 0.8;
  }
  for (const k of ['aPeca', 'aSup', 'aCor', 'aBrilho']) manto.deleteAttribute(k);
  manto.setAttribute('color', new THREE.BufferAttribute(cor, 4));
  const f = oficina();
  for (const s of [-1, 1]) f.bloco(o, pano, 0.042, 0.022, 0.016, { x: s * 0.047, y: 1.612, z: 0.158, rz: s * 0.32, chanfro: 0.007 });
  const olhos = f.fechar(); for (const k of ['aPeca', 'aSup', 'aCor', 'aBrilho']) olhos.deleteAttribute(k);
  const ix = olhos.index.array, nz = olhos.attributes.normal, frente = [];       // só a face da frente: de costas eles não brilham pela nuca
  for (let t = 0; t < ix.length; t += 3) if (nz.getZ(ix[t]) + nz.getZ(ix[t + 1]) + nz.getZ(ix[t + 2]) > 0.5) frente.push(ix[t], ix[t + 1], ix[t + 2]);
  olhos.setIndex(frente);
  return { manto, olhos };
}

/* ---------------- GOLEM da fortaleza: pedra empilhada em volta de um núcleo aceso ---------------- */
function golem({ tubo, bloco }) {
  const pedra = { cor: 0x666b73, rug: 0.95 }, escura = { cor: 0x40444c, rug: 0.95 }, clara = { cor: 0x868a8e, rug: 0.9 }, musgo = { cor: 0x4f7a35, rug: 1 }, fundo = { cor: 0x15110f, rug: 1 };
  const brasa = { cor: 0x2a0c02, brilho: 0xff6a1e, forca: 2.2 }, olho = { cor: 0x2a0c02, brilho: 0xff8a2e, forca: 2.6 };
  const veio = (o, l, op) => bloco(o, brasa, 0.045, l, 0.05, { chanfro: 0.015, ...op });
  /* touceira de musgo: lâminas curtas sobre a pedra */
  const tufo = (o, x, y, z, k = 1) => { for (const [dx, dz, rz, rx] of [[0, 0, 0.1, 0.1], [0.09, 0.05, -0.4, 0.2], [-0.09, 0.04, 0.45, 0.25], [0.02, -0.08, 0.1, -0.4]]) tubo(o, musgo, [[0, 0.055 * k, 0.05 * k, 0, 0, 0.8], [0.2 * k, 0, 0, 0, 0, 1.3]], { x: x + dx * k, y, z: z + dz * k, rx, rz, lados: 4, aberto: true }); };
  for (const [l, s] of LADOS) {
    const g = l === 'E' ? 1 : -1;                  // os dois lados não são espelho: pedra é torta
    bloco('coxa' + l, pedra, 0.8, 1.05, 0.9, { y: -0.4, rz: 0.05 * g, chanfro: 0.17, topo: [1.12, 1.1] });
    bloco('coxa' + l, escura, 0.3, 0.7, 0.62, { x: s * 0.36, y: -0.36, ry: 0.15, chanfro: 0.1, topo: [0.7, 0.8] });
    bloco('canela' + l, pedra, 0.94, 0.84, 1.0, { y: -0.48, rz: -0.04 * g, ry: 0.1 * g, chanfro: 0.18, topo: [0.76, 0.8], tom: 0.93 });
    bloco('canela' + l, clara, 0.56, 0.44, 0.34, { y: 0.02, z: 0.36, rx: 0.1, chanfro: 0.12, topo: [0.8, 0.8] });
    bloco('canela' + l, escura, 0.5, 0.2, 0.3, { x: -s * 0.1, y: -0.62, z: 0.44, rz: 0.12 * g, chanfro: 0.07 });
    veio('canela' + l, 0.42, { x: s * 0.18, y: -0.38, z: 0.445, rz: 0.35 * g });
    bloco('pe' + l, escura, 1.0, 0.4, 1.16, { y: -0.16, z: 0.12, chanfro: 0.13, topo: [0.78, 0.78] });
    for (const [x, z] of [[-0.31, 0.72], [0.02, 0.8], [0.33, 0.7]]) bloco('pe' + l, pedra, 0.3, 0.28, 0.36, { x, y: -0.22, z, ry: x * 0.5, chanfro: 0.09, topo: [0.75, 0.7] });
    /* ombro: um matacão com musgo em cima */
    tubo('braco' + l, pedra, [[-0.46, 0.4, 0.42], [-0.12, 0.62, 0.64], [0.24, 0.58, 0.6, 0, 0, 1.08], [0.5, 0.3, 0.34, 0, 0, 1.15]], { x: s * 0.08, rz: -s * 0.22, lados: 7, quina: 2.7 });
    tubo('braco' + l, musgo, [[0.16, 0.6, 0.61, 0, 0, 0.8], [0.36, 0.52, 0.54], [0.56, 0.27, 0.3, 0, 0, 1.15]], { x: s * 0.08, rz: -s * 0.22, lados: 7, quina: 2.7, rasgo: 0.2 });
    tufo('braco' + l, s * 0.2, 0.52, 0.05, 1.2);
    bloco('braco' + l, escura, 0.56, 0.72, 0.6, { y: -0.72, chanfro: 0.14, topo: [1.1, 1.1] });
    /* antebraço mais grosso que o braço, com um anel talhado, e o punho */
    bloco('antebraco' + l, pedra, 0.94, 0.96, 0.98, { y: -0.44, rz: 0.05 * g, chanfro: 0.18, topo: [0.72, 0.74] });
    bloco('antebraco' + l, clara, 1.0, 0.17, 1.03, { y: -0.72, rz: 0.05 * g, chanfro: 0.07 });
    for (const [x, z, ry] of [[0, 0.51, 0], [-s * 0.49, 0, Math.PI / 2]]) for (const d of [-0.24, 0, 0.24]) bloco('antebraco' + l, brasa, 0.09, 0.09, 0.03, { x: x + (z ? d : 0), z: z + (z ? 0 : d), y: -0.72, ry, rz: 0.785, chanfro: 0.01 });
    bloco('antebraco' + l, escura, 0.86, 0.5, 0.9, { y: -1.1, chanfro: 0.16, topo: [1.05, 1.05] });
    for (const z of [-0.28, 0, 0.28]) bloco('antebraco' + l, pedra, 0.42, 0.34, 0.25, { x: -s * 0.2, y: -1.36, z, rz: s * 0.25, chanfro: 0.08 });
    bloco('antebraco' + l, pedra, 0.26, 0.42, 0.28, { x: -s * 0.14, y: -1.16, z: 0.48, rx: -0.3, chanfro: 0.08 });
  }
  bloco('pelve', escura, 1.36, 0.6, 1.02, { y: 0.04, chanfro: 0.17 });
  bloco('pelve', pedra, 0.66, 0.62, 0.3, { y: -0.14, z: 0.5, rx: 0.1, chanfro: 0.1, topo: [1.35, 1] });
  bloco('pelve', pedra, 0.8, 0.5, 0.3, { y: -0.04, z: -0.48, chanfro: 0.1, topo: [1.2, 1] });
  /* tronco: ventre, duas lajes de peito que se abrem, e o núcleo no vão */
  bloco('torso', escura, 1.3, 0.66, 1.0, { y: 0.4, chanfro: 0.18, topo: [1.15, 1.1] });
  bloco('torso', fundo, 1.0, 1.0, 0.7, { y: 1.0, z: 0.2, chanfro: 0.1 });
  for (const s of [-1, 1]) {
    bloco('torso', pedra, 0.98, 1.3, 1.3, { x: s * 0.72, y: 1.18, z: 0.02, rz: s * 0.1, ry: -s * 0.12, chanfro: 0.22, topo: [1.15, 0.95], tom: s > 0 ? 1 : 0.92 });
    bloco('torso', clara, 0.54, 0.62, 0.24, { x: s * 0.8, y: 1.42, z: 0.62, rz: s * 0.2, ry: -s * 0.1, chanfro: 0.1, topo: [0.8, 0.8] });
    bloco('torso', escura, 0.6, 0.4, 0.3, { x: s * 0.62, y: 0.68, z: 0.5, rz: -s * 0.2, chanfro: 0.11 });
    veio('torso', 0.5, { x: s * 0.62, y: 1.02, z: 0.665, rz: s * 1.05 }); veio('torso', 0.34, { x: s * 0.93, y: 0.99, z: 0.63, rz: -s * 0.5 });
  }
  bloco('torso', pedra, 1.9, 0.62, 1.24, { y: 1.8, z: -0.12, chanfro: 0.2, topo: [0.72, 0.8], tom: 0.95 });
  bloco('torso', pedra, 1.5, 1.0, 0.5, { y: 1.1, z: -0.62, rx: -0.08, chanfro: 0.18, topo: [1.1, 0.9], tom: 0.85 });
  bloco('torso', musgo, 1.62, 0.2, 1.08, { y: 2.06, z: -0.14, chanfro: 0.08, topo: [0.82, 0.8] });
  bloco('torso', musgo, 1.0, 0.5, 0.12, { x: -0.2, y: 1.72, z: -0.76, rx: -0.2, chanfro: 0.05, topo: [1.3, 1], tom: 0.8 });
  for (const [x, z, k] of [[0.55, -0.3, 1.5], [-0.5, -0.45, 1.3], [-0.62, 0.05, 1.1], [0.2, -0.6, 1.2]]) tufo('torso', x, 2.12, z, k);
  /* o núcleo em camadas: borda em brasa, miolo claro, e uma crosta partida por cima */
  const nucleo = { y: 0.96, z: 0.58, rx: Math.PI / 2 };
  tubo('torso', { cor: 0x1c0702, brilho: 0xc02c06, forca: 1.5 }, [[-0.2, 0.34, 0.34], [0.04, 0.42, 0.42], [0.13, 0.36, 0.36]], { ...nucleo, lados: 10 });
  tubo('torso', brasa, [[0.12, 0.36, 0.36], [0.22, 0.25, 0.25]], { ...nucleo, lados: 10, aberto: true });
  tubo('torso', { cor: 0x3a1604, brilho: 0xffa640, forca: 2.6 }, [[0.22, 0.25, 0.25], [0.29, 0.12, 0.12], [0.3, 0, 0]], { ...nucleo, lados: 10, aberto: true });
  for (const [a, r, l] of [[0.5, 0.27, 0.26], [1.9, 0.3, 0.2], [2.9, 0.25, 0.3], [4.2, 0.28, 0.24], [5.4, 0.3, 0.2]]) bloco('torso', fundo, 0.07, l, 0.07, { x: Math.sin(a) * r, y: 0.96 + Math.cos(a) * r, z: 0.75, rz: -a + 0.35, rx: 0.2, chanfro: 0.02 });
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.2; bloco('torso', i % 2 ? clara : pedra, 0.34, 0.2, 0.28, { x: Math.sin(a) * 0.52, y: 0.96 + Math.cos(a) * 0.52, z: 0.66, rz: -a, chanfro: 0.06, topo: [0.8, 0.8] }); }
  /* cabeça: testa pesada, dois olhos no fundo e lascas em cima */
  tubo('cabeca', escura, [[-0.24, 0.46, 0.46], [0.14, 0.4, 0.42]], { lados: 7 });
  bloco('cabeca', pedra, 1.1, 0.8, 1.02, { y: 0.54, chanfro: 0.2, topo: [0.86, 0.88] });
  bloco('cabeca', clara, 1.2, 0.26, 0.42, { y: 0.78, z: 0.42, rx: 0.16, chanfro: 0.09, topo: [0.9, 0.9] });
  bloco('cabeca', fundo, 0.86, 0.2, 0.08, { y: 0.58, z: 0.51, chanfro: 0.03 });
  for (const s of [-1, 1]) {
    bloco('cabeca', olho, 0.25, 0.11, 0.06, { x: s * 0.24, y: 0.58, z: 0.55, rz: s * 0.18, chanfro: 0.025 });
    bloco('cabeca', escura, 0.24, 0.46, 0.5, { x: s * 0.56, y: 0.5, z: 0.02, chanfro: 0.08, topo: [0.7, 0.8] });
  }
  bloco('cabeca', escura, 0.92, 0.32, 0.6, { y: 0.2, z: 0.3, rx: -0.06, chanfro: 0.1, topo: [1.08, 1] });
  veio('cabeca', 0.3, { x: 0.3, y: 0.32, z: 0.61, rz: 0.4 });
  for (const [x, z, a, rz] of [[0.05, -0.02, 0.44, 0.05], [0.34, -0.12, 0.3, -0.3], [-0.3, -0.05, 0.34, 0.28]]) tubo('cabeca', clara, [[0, 0.15, 0.17], [a * 0.6, 0.1, 0.11, 0, 0, 1.08], [a, 0, 0, 0, 0, 1.15]], { x, y: 0.88, z, rz, lados: 5 });
  bloco('cabeca', musgo, 0.84, 0.12, 0.62, { y: 0.94, z: -0.16, chanfro: 0.05, topo: [0.8, 0.8] });
  tufo('cabeca', -0.2, 0.98, -0.3, 1.1);
}

const FORMAS = { soldado: of => { soldado(of); donoDoMorro(of); }, civil, esqueleto, zumbi, robo, golem };
export const ESPECIES = Object.freeze(Object.keys(FORMAS));
export function montarCorpo(especie) {
  const of = oficina({ miudas: especie === 'soldado' });   // é o que se vê em bando; nos outros o osso e o farrapo SÃO o contorno
  FORMAS[especie](of);
  return of.fechar();
}
