//# allFunctionsCalledOnLoad
/* ================================================================
   A CABINE DE QUEM DIRIGE EM VR.

   No monitor o carro se vê de fora, e os modelos foram feitos para isso: o
   vidro do esportivo e o do caminhão é chapa opaca, nenhum dos dois tem painel
   nem volante, e a fuselagem do helicóptero some vista de dentro (só a face de
   fora é desenhada). Sentado ali, ou não se via a estrada, ou não se via carro.

   Aqui, só para o piloto e só dentro da sessão: o vidro opaco sai da frente e
   entram painel, volante e montantes. A cabine parada em volta do jogador é o
   que a Meta recomenda contra enjoo em veículo ("Incorporate geometry like
   vehicle cabins, cockpits"). O buggy já vem inteiro de fábrica: dele só se
   separa o volante, para girar.

   E o VELOCÍMETRO: o do monitor é DOM, que o headset não desenha. Aqui ele é um
   mostrador no painel do veículo, uma malha só, repintada quando o número muda.

   VEÍCULO OCUPADO SE VÊ POR DENTRO DE FORA TAMBÉM (`ocupar`): com alguém ao
   volante a chapa do vidro vira vidro fumê e o painel aparece, para se ver quem
   dirige (js/motorista.js). O vidro continua lá porque a bala continua parando
   ali: as caixas de js/veiculo-vida.js não sabem que isto existe. Nada nasce no boot: a cabine é
   montada na primeira vez que alguém se senta, sem tocar no sorteio do mundo.
   ================================================================ */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noSeed } from './meshutils.js';
import { pularEscondido } from './matrizes.js';
import { receberLampadas } from './luzassada.js';

/* Onde fica o OLHO de quem dirige, em metros no espaço do grupo do veículo
   (+X é a frente, +Z a direita). Medido nas malhas: teto a 18 cm ou mais da
   cabeça, e a estrada livre à frente. */
export const OLHO = {
  'BUGGY': [0.15, 0.36, -0.33],
  'ESPORTIVO GT': [-0.32, 0.36, -0.33],
  'CAMINHÃO MILITAR': [0.55, 1.32, -0.2],
  'HELI': [1.42, 1.3, 0],
};

/* o vidro: material inteiro (caminhão) ou cores de origem dentro da malha
   fundida (esportivo, ver fuseGroup em js/carwheels.js) */
const VIDRO = {
  'ESPORTIVO GT': { cores: ['9ba3b8', 'b2b8c7', 'c8d0e0'] },
  'CAMINHÃO MILITAR': { material: 'PaletteMaterial002' },
};

const caixa = (cor, x, y, z, sx, sy, sz, rz = 0, r = 0.02) => ({
  g: new RoundedBoxGeometry(sx, sy, sz, 2, Math.min(r, sx / 2.01, sy / 2.01, sz / 2.01)), cor, x, y, z, rz });
const tubo = (cor, x, y, z, r, h, eixo = 'z') => ({ g: new THREE.CylinderGeometry(r, r, h, 14), cor, x, y, z,
  rx: eixo === 'z' ? Math.PI / 2 : 0, rz: eixo === 'x' ? Math.PI / 2 : 0 });

/* mostrador: fundo escuro, aro claro e riscos, de frente para o banco. O ponteiro
   é peça à parte (`PONTEIROS`), porque anda: varre 270° no sentido do relógio */
const GIRO_DO_PONTEIRO = k => (-225 + 270 * Math.max(0, Math.min(1, k))) * Math.PI / 180;
const relogio = (x, y, z, r) => [tubo(FUNDO, x, y, z, r, 0.01, 'x'),
  { g: new THREE.TorusGeometry(r, 0.005, 6, 24).rotateY(Math.PI / 2), cor: MOSTRADOR, x: x - 0.005, y, z },
  ...[0, 1, 2, 3, 4, 5, 6].map(i => ({ g: new THREE.BoxGeometry(0.003, 0.004, r * 0.2).translate(0, 0, r * 0.8).rotateX(GIRO_DO_PONTEIRO(i / 6)),
    cor: i > 4 ? LARANJA : MOSTRADOR, x: x - 0.006, y, z }))];
/* [x, y, z, raio, o que marca, fundo de escala]. A ordem é a do painel, da esquerda */
const PONTEIROS = {
  'ESPORTIVO GT': [[0.268, 0.165, -0.41, 0.045, 'kmh', 160], [0.268, 0.165, -0.25, 0.045, 'rpm', 1.1]],
  'CAMINHÃO MILITAR': [[0.922, 0.96, -0.27, 0.045, 'kmh', 120], [0.922, 0.96, -0.13, 0.045, 'rpm', 1.1]],
  'HELI': [[1.744, 0.87, -0.26, 0.055, 'kmh', 160], [1.744, 0.87, 0, 0.055, 'altura', 120], [1.744, 0.87, 0.26, 0.055, 'sobe', 1]],
};
/* DESCENDO O MORRO o carro aponta para baixo e a cabeça do jogador continua
   nivelada: a borda do teto cobria a pista (buggy a 20°: 4° acima do horizonte).
   O olho faz o que qualquer motorista faz, chega à frente e abaixa: metros por
   metro, no espaço do carro, na ladeira cheia. O caminhão tem para-brisa alto. */
const ESPIAR = { 'BUGGY': [0.12, -0.1], 'ESPORTIVO GT': [0.14, -0.1] };
export function espiar(nome, descida, out) {
  const e = ESPIAR[nome], k = e ? Math.max(0, Math.min(1, (descida - 0.07) / 0.24)) : 0;   // de 4° a 18°
  return out.set(e ? e[0] * k : 0, e ? e[1] * k : 0, 0);
}

/* o volante que já vem modelado (buggy): a caixa que o contém, no espaço da
   carroceria. Medido nas ilhas da malha: aro, raios e cubo cabem aqui; a coluna,
   o painel e o apoio da porta ficam fora. */
const VOLANTE_DO_MODELO = {
  'BUGGY': { min: [0.42, -0.79, -0.48], max: [0.512, -0.52, -0.18] },
};

/* A COLUNA DO PARA-BRISA do esportivo foi modelada para ser vista de fora: 12 cm de
   chapa. Do banco ela tapava 9 a 10° em cada olho e, no alto, 5,5° nos dois ao mesmo
   tempo, bem onde a curva à esquerda aparece. Para quem dirige de headset ela afina em
   direção à borda da porta. Cada linha, da base ao teto: quanto sobra da largura e os
   vértices (a borda da porta primeiro), no espaço da carroceria, com |z|. Quem está
   de fora vê o modelo inteiro. */
const COLUNA = {
  'ESPORTIVO GT': [
    [0.4, [0.336, -0.306, 0.58], [0.275, -0.284, 0.569], [0.455, -0.304, 0.568], [0.455, -0.29, 0.542]],
    [0.35, [0.19, -0.176, 0.515], [0.173, -0.193, 0.525], [0.246, -0.15, 0.488], [0.259, -0.147, 0.467]],
    [0.5, [-0.015, -0.048, 0.449], [-0.027, -0.068, 0.46], [0.023, -0.003, 0.393], [0.05, -0.011, 0.378]],
  ],
};
/* a mesma malha com a coluna fina (os outros atributos são os dela), ou null */
export function afinarColuna(g, nome) {
  const p = g.attributes.position, novo = new Float32Array(p.count * 3), perto = (a, b) => Math.abs(a - b) < 0.004;
  let mexeu = 0;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    for (const [k, borda, ...resto] of COLUNA[nome] || []) if (resto.some(q => perto(x, q[0]) && perto(y, q[1]) && perto(Math.abs(z), q[2]))) {
      x = borda[0] + (x - borda[0]) * k; y = borda[1] + (y - borda[1]) * k; z = Math.sign(z) * (borda[2] + (Math.abs(z) - borda[2]) * k);
      mexeu++; break;
    }
    novo[i * 3] = x; novo[i * 3 + 1] = y; novo[i * 3 + 2] = z;
  }
  if (!mexeu) return null;
  const fina = new THREE.BufferGeometry();
  for (const n in g.attributes) fina.setAttribute(n, g.attributes[n]);
  fina.setAttribute('position', new THREE.BufferAttribute(novo, 3));
  fina.setIndex(g.index);
  return fina;
}

/* O RETROVISOR de fora do esportivo tem a cor do vidro das janelas e saía junto com
   elas: sobrava o buraco, com o vermelho do fundo da carcaça. O espelho são aqueles
   mesmos triângulos em metal polido, com horizonte (céu em cima, chão embaixo) e o
   reflexo do céu do ambiente; ninguém desenha a
   cena de novo. A normal é a que o motorista ajustaria (a reta do olho dele sai para
   trás) e abre para as bordas, como no espelho convexo de verdade. */
const RETROVISOR = { 'ESPORTIVO GT': { min: [0.2, -0.35, 0.56], max: [0.36, -0.23, 0.72] } };
const CONVEXO = 2.6;         // rad por metro
const CEU = [[0.62, 0.7, 0.74], [0.3, 0.46, 0.68]], CHAO = [[0.2, 0.2, 0.17], [0.07, 0.075, 0.08]];   // [no horizonte, na borda]
function espelhar(solta, olho) {
  const p = solta.attributes.position, ix = solta.index, tri = [], pos = [], nor = [], cor = [];
  solta.computeBoundingBox();
  const cx = solta.boundingBox, c = cx.getCenter(new THREE.Vector3()), v = new THREE.Vector3(), y0 = c.y + (cx.max.y - c.y) * 0.15;
  const base = new THREE.Vector3(-1, 0.03, 0.1 * Math.sign(c.z)).normalize().sub(v.subVectors(c, olho).normalize()).normalize();
  /* a linha do horizonte: é ela que faz a chapa clara parecer espelho. Cada triângulo é
     cortado nela, e cada metade leva a cor do seu lado */
  for (let i = 0, n = ix ? ix.count : p.count; i < n; i++) tri.push(new THREE.Vector3().fromBufferAttribute(p, ix ? ix.getX(i) : i));
  for (let i = 0; i < tri.length; i += 3) for (const cima of [true, false]) {
    const poli = [];
    for (let k = 0; k < 3; k++) {
      const A = tri[i + k], B = tri[i + (k + 1) % 3], a = A.y - y0, b = B.y - y0;
      if (cima ? a >= 0 : a <= 0) poli.push(A);
      if (a * b < 0) poli.push(A.clone().lerp(B, a / (a - b)));
    }
    for (let k = 1; k + 1 < poli.length; k++) for (const q of [poli[0], poli[k], poli[k + 1]]) {
      const [h, f] = cima ? CEU : CHAO, t = Math.min(1, Math.abs(q.y - y0) / (cima ? cx.max.y - y0 : y0 - cx.min.y));
      pos.push(q.x, q.y, q.z); cor.push(h[0] + (f[0] - h[0]) * t, h[1] + (f[1] - h[1]) * t, h[2] + (f[2] - h[2]) * t);
      v.copy(q).sub(c).multiplyScalar(CONVEXO).add(base).normalize(); nor.push(v.x, v.y, v.z);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [n, l] of [['position', pos], ['normal', nor], ['color', cor]]) g.setAttribute(n, new THREE.Float32BufferAttribute(l, 3));
  return g;
}

/* centro e largura do mostrador, no espaço do grupo. Ele encara o banco. No esportivo
   é uma FAIXA: entre o capô e o aro do volante só sobram 2,4 cm, e o quadro inteiro
   ficava com metade do número atrás do aro. O giro ele já mostra no ponteiro. */
export const VELOCIMETRO = {
  'BUGGY': [0.6, 0.14, -0.33, 0.13],
  'ESPORTIVO GT': [0.3, 0.276, -0.33, 0.13, true],
  'CAMINHÃO MILITAR': [0.92, 1.08, -0.2, 0.13],
  'HELI': [1.76, 1.025, 0, 0.2],
};
/* a faixa fica rente ao aro, e o aro cede para a mão (js/xr/xrveiculo.js): descendo a
   estrada ele subia até 4 cm e a velocidade sumia. Ele sobe só isto, e a faixa junto. */
export const SOBE_COM_FAIXA = 0.012;
const VEL_CV = [256, 102], FAIXA_CV = [256, 44], VEL_MS = 120;   // repinta no máximo ~8 vezes por segundo

const FUNDO = 0x0b0c0e, LARANJA = 0xff7a1a, PRETO = 0x17191c, GRAFITE = 0x2c3036, MOSTRADOR = 0xd9dde2;
const RECEITA = {
  'ESPORTIVO GT': {
    volante: [0.2, 0.1, -0.33, 0.165],
    pecas: () => [
      caixa(PRETO, 0.48, 0.11, 0, 0.4, 0.15, 1.24, 0, 0.05),
      caixa(PRETO, 0.4, 0.185, -0.33, 0.26, 0.07, 0.42, 0, 0.03),
      caixa(GRAFITE, 0.16, -0.12, 0, 0.7, 0.2, 0.22, 0, 0.04),
      ...relogio(0.268, 0.165, -0.41, 0.045), ...relogio(0.268, 0.165, -0.25, 0.045),
      tubo(PRETO, 0.05, 0.03, 0, 0.012, 0.14, 'y'), { g: new THREE.SphereGeometry(0.028, 12, 8), cor: GRAFITE, x: 0.05, y: 0.11, z: 0 },
    ],
  },
  'CAMINHÃO MILITAR': {
    volante: [0.88, 0.96, -0.2, 0.18],
    pecas: () => [
      caixa(PRETO, 1.03, 0.9, 0, 0.2, 0.22, 1.26, 0, 0.04),
      caixa(GRAFITE, 1.0, 1.02, -0.2, 0.18, 0.06, 0.4, 0, 0.02),
      ...relogio(0.922, 0.96, -0.27, 0.045), ...relogio(0.922, 0.96, -0.13, 0.045),
      caixa(GRAFITE, 0.92, 0.92, 0.28, 0.02, 0.12, 0.3, 0, 0.008),
    ],
  },
  'HELI': {
    pecas: () => {
      const p = [
        caixa(PRETO, 1.45, 0.62, 0, 1.1, 0.05, 1.3), // piso
        caixa(PRETO, 1.86, 0.84, 0, 0.22, 0.2, 0.84, 0, 0.05), // painel
        caixa(GRAFITE, 1.84, 0.96, 0, 0.2, 0.05, 0.7, 0, 0.02),
        caixa(GRAFITE, 1.9, 0.72, 0, 0.14, 0.2, 0.24, 0, 0.03),
        caixa(GRAFITE, 1.35, 1.79, 0, 0.9, 0.05, 1.24), // teto
        caixa(GRAFITE, 0.92, 1.2, 0, 0.05, 1.2, 1.3),   // parede de trás
        tubo(GRAFITE, 1.62, 0.8, 0, 0.014, 0.34, 'y'), caixa(PRETO, 1.62, 1.0, 0, 0.045, 0.12, 0.045, 0, 0.02),
      ];
      for (const z of [-0.26, 0, 0.26]) p.push(...relogio(1.744, 0.87, z, 0.055));
      for (const z of [-0.62, 0.62]) {
        p.push(caixa(GRAFITE, 1.88, 1.27, z, 0.05, 1.1, 0.05, 0.16));      // montante da frente
        p.push(caixa(GRAFITE, 1.4, 0.8, z, 0.96, 0.05, 0.05));             // peitoril da porta
      }
      return p;
    },
  },
};

/* junta as peças numa malha só, com a cor no vértice */
function fundir(pecas) {
  const M = new THREE.Matrix4(), c = new THREE.Color(), e = new THREE.Euler();
  const um = new THREE.Vector3(1, 1, 1), q = new THREE.Quaternion(), v = new THREE.Vector3();
  return mergeGeometries(pecas.map(p => {
    const g = p.g.index ? p.g.toNonIndexed() : p.g;
    M.compose(v.set(p.x || 0, p.y || 0, p.z || 0), q.setFromEuler(e.set(p.rx || 0, 0, p.rz || 0)), um);
    g.applyMatrix4(M);
    c.setHex(p.cor);
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  }), false);
}
function geometriaDoVolante(r) {
  return fundir([
    { g: new THREE.TorusGeometry(r, 0.016, 8, 28), cor: PRETO },
    { g: new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16), cor: GRAFITE, rx: Math.PI / 2 },
    { g: new THREE.BoxGeometry(r * 2 - 0.02, 0.03, 0.014), cor: GRAFITE },
    { g: new THREE.BoxGeometry(0.03, r, 0.014), cor: GRAFITE, y: -r / 2 },
  ]);
}
/* os triângulos da malha fundida, menos os do vidro; vértices compartilhados */
function semVidro(malha, cores) {
  const g = malha.geometry, ix = g.index, fica = [];
  let k = 0, tirou = 0;
  for (const f of malha.userData.carFontes || []) {
    const vidro = cores.includes(f.hex);
    if (vidro) tirou += f.tris;
    else for (let i = k * 3; i < (k + f.tris) * 3; i++) fica.push(ix ? ix.getX(i) : i);
    k += f.tris;
  }
  if (!tirou) return null;
  const nova = new THREE.BufferGeometry();
  for (const n in g.attributes) nova.setAttribute(n, g.attributes[n]);
  nova.setIndex(fica);
  return nova;
}

/* só os triângulos do vidro, com os mesmos vértices */
function soVidro(malha, cores) {
  const g = malha.geometry, ix = g.index, sai = [];
  let k = 0;
  for (const f of malha.userData.carFontes || []) {
    if (cores.includes(f.hex)) for (let i = k * 3; i < (k + f.tris) * 3; i++) sai.push(ix ? ix.getX(i) : i);
    k += f.tris;
  }
  if (!sai.length) return null;
  const nova = new THREE.BufferGeometry();
  for (const n of ['position', 'normal']) nova.setAttribute(n, g.attributes[n]);
  nova.setIndex(sai);
  return nova;
}

/* Separa da malha os triângulos inteiros dentro da caixa. Devolve o que fica (os
   mesmos vértices) e o que sai (vértices próprios), ou null se nada cabe nela. */
function separar(malha, { min, max }) {
  const g = malha.geometry, p = g.attributes.position, ix = g.index, fica = [], sai = [];
  const dentro = i => {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    return x > min[0] && x < max[0] && y > min[1] && y < max[1] && z > min[2] && z < max[2];
  };
  for (let t = 0, n = ix ? ix.count : p.count; t < n; t += 3) {
    const v = ix ? [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)] : [t, t + 1, t + 2];
    (v.every(dentro) ? sai : fica).push(...v);
  }
  if (!sai.length) return null;
  const resto = new THREE.BufferGeometry(), solta = new THREE.BufferGeometry();
  for (const n in g.attributes) {
    const a = g.attributes[n], dado = new Float32Array(sai.length * a.itemSize);
    sai.forEach((i, k) => { for (let c = 0; c < a.itemSize; c++) dado[k * a.itemSize + c] = a.getComponent(i, c); });
    resto.setAttribute(n, a);
    solta.setAttribute(n, new THREE.BufferAttribute(dado, a.itemSize));
  }
  resto.setIndex(fica);
  return { resto, solta };
}
/* Centro do aro e eixo dele, virado para o motorista: o aro é quase vertical e
   só tomba em X, então a inclinação é a reta x(y) dos vértices. */
function eixoDoAro(g) {
  const centro = new THREE.Vector3(), p = g.attributes.position;
  g.computeBoundingBox(); g.boundingBox.getCenter(centro);
  let sxy = 0, syy = 0;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) - centro.y;
    sxy += (p.getX(i) - centro.x) * y; syy += y * y;
  }
  return { centro, eixo: new THREE.Vector3(-1, sxy / syy, 0).normalize() };
}

/* Fora das cascatas de sombra, como o resto do carro (test/car-drawcalls): cada material
   lá dentro é uniforme a mais por quadro. Fora delas o sol soma uma vez por cascata;
   `SOL` devolve o tom que a peça teria. */
export const SOL = 0.5;
const PASSO_MS = 2;
export function criarCabines({ doc = typeof document === 'undefined' ? null : document } = {}) {
  let material = null, fume = null, prata = null, antesP = 0, dentro = null;   // { raiz, volante, mostrador, some, entra, vidros }
  const prontas = new WeakMap();        // grupo do veículo -> peças montadas
  const obras = new WeakMap();          // grupo do veículo -> a montagem pela metade (gerador)

  /* UMA PEÇA POR PASSO (`yield`): a cabine inteira de uma vez era um quadro de 11 a 44 ms num processador 4× mais lento, e
     com o jogo andando o quadro dela passava de 120 ms. `preparar` dá um passo por chamada; `pronta` (quem senta) termina o
     que faltar na hora, como antes. */
  function* montar(nome, grupo, corpo) {
    const receita = RECEITA[nome], vidro = VIDRO[nome];
    const c = { raiz: null, volante: null, aro: null, some: [], entra: [], vidros: [], troca: [], soPiloto: [], ponteiros: [], pedidos: new Set() };
    if (receita) {
      material ||= new THREE.MeshStandardMaterial({ color: new THREE.Color(SOL, SOL, SOL), vertexColors: true, roughness: 0.75, metalness: 0.1 });
      c.raiz = new THREE.Group();
      c.raiz.name = 'cabineDoPiloto';
      c.raiz.add(new THREE.Mesh(fundir(receita.pecas()), material));
      if (receita.volante) {
        const [x, y, z, r] = receita.volante;
        const coluna = new THREE.Group();
        coluna.position.set(x, y, z);
        coluna.rotation.set(0, -Math.PI / 2, 0);   // o aro de frente para o motorista
        coluna.rotateX(-0.38);
        c.volante = new THREE.Mesh(geometriaDoVolante(r), material);
        coluna.add(c.volante);
        c.raiz.add(coluna);
        c.aro = { no: coluna, r };
      }
      c.raiz.visible = false;
      grupo.add(c.raiz);
      yield;
    }
    const malhas = [];
    if (vidro && corpo) corpo.traverse(m => { if (m.isMesh) malhas.push(m); });
    for (const m of malhas) {
      if (vidro.material) { if (m.material.name === vidro.material) { c.some.push(m); vidracar(c, m, m.geometry); } continue; }
      const g = semVidro(m, vidro.cores);
      let aberta = m;
      if (g) {
        aberta = new THREE.Mesh(g, m.material);
        aberta.name = 'semVidro';
        aberta.visible = false;
        c.some.push(m); c.entra.push(aberta);
        const chapa = soVidro(m, vidro.cores);
        vidracar(c, m, chapa);
        yield;
        if (RETROVISOR[nome]) { pratear(c, chapa, RETROVISOR[nome], corpo, nome); yield; }
      }
      const fina = afinarColuna(g || m.geometry, nome);
      if (fina) {
        const magra = new THREE.Mesh(fina, m.material);
        magra.name = 'colunaFina'; magra.visible = false;
        c.troca.push([aberta, magra]);
      }
      if (g || fina) yield;
    }
    const caixaV = corpo && VOLANTE_DO_MODELO[nome];
    if (caixaV) yield* separarVolante(c, corpo, caixaV);
    for (const m of c.entra) corpo.add(m);
    for (const m of [...c.vidros, ...c.troca.map(t => t[1]), ...c.soPiloto]) corpo.add(m);
    montarMostrador(c, nome, grupo);
    c.ponteiros = (PONTEIROS[nome] || []).map(([x, y, z, r, mede, cheio]) => {
      const m = new THREE.Mesh(fundir([{ g: new THREE.BoxGeometry(0.004, 0.007, r * 0.95).translate(0, 0, r * 0.32), cor: LARANJA }]), material);
      m.name = 'ponteiro'; m.position.set(x - 0.009, y, z); m.rotation.x = GIRO_DO_PONTEIRO(0);
      c.raiz.add(m);
      return { m, mede, cheio, k: 0 };
    });
    for (const m of [c.raiz, c.mostrador, ...c.entra, ...c.vidros, ...c.troca.map(t => t[1]), ...c.soPiloto]) if (m) pularEscondido(m);
    return c;
  }

  function pratear(c, chapa, { min, max }, corpo, nome) {
    const olho = new THREE.Vector3().fromArray(OLHO[nome]).sub(corpo.position);
    for (const l of [-1, 1]) {
      const s = chapa && separar({ geometry: chapa }, l > 0 ? { min, max } : { min: [min[0], min[1], -max[2]], max: [max[0], max[1], -min[2]] });
      if (!s) continue;
      prata ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.04, metalness: 1 });
      const m = new THREE.Mesh(espelhar(s.solta, olho), prata);
      m.name = 'retrovisor'; m.visible = false;
      c.soPiloto.push(m);
    }
  }

  /* o vidro visto de fora com gente dentro: fumê, na mesma chapa. Trinca como o outro (js/estrago.js): sem isto, o carro com
     motorista perdia quase todo o estrago que se vê de longe */
  function vidracar(c, m, geo) {
    if (!geo) return;
    if (!fume) {
      fume = receberLampadas(new THREE.MeshStandardMaterial({ color: 0x1b242b, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.38, depthWrite: false }));
      fume.userData.vidro = true;
    }
    const w = new THREE.Mesh(geo, fume);
    w.name = 'vidroFume'; w.position.copy(m.position); w.quaternion.copy(m.quaternion); w.scale.copy(m.scale);
    w.visible = false;
    c.vidros.push(w);
  }

  function* separarVolante(c, corpo, caixaV) {
    /* o volante é de um material só; o que mais cair na caixa é ponta de coluna. Uma malha por passo */
    let p = null;
    const malhas = [];
    corpo.traverse(m => { if (m.isMesh) malhas.push(m); });
    for (const m of malhas) {
      const s = separar(m, caixaV);
      if (s && (!p || s.solta.attributes.position.count > p.solta.attributes.position.count)) p = { m, ...s };
      yield;
    }
    if (!p) return;
    const { centro, eixo } = eixoDoAro(p.solta);
    const coluna = new THREE.Group();
    coluna.name = 'volanteDoModelo';
    coluna.position.copy(centro);
    coluna.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), eixo);
    coluna.updateMatrix();
    const volta = coluna.matrix.clone().invert();
    const resto = new THREE.Mesh(p.resto, p.m.material);
    c.volante = new THREE.Mesh(p.solta.applyMatrix4(volta), p.m.material);
    c.volante.geometry.computeBoundingBox();
    const bb = c.volante.geometry.boundingBox;
    c.aro = { no: coluna, r: (bb.max.x - bb.min.x) / 2 - 0.012 };
    coluna.add(c.volante);
    resto.visible = coluna.visible = false;
    c.some.push(p.m); c.entra.push(resto, coluna);
  }

  function montarMostrador(c, nome, grupo) {
    const onde = VELOCIMETRO[nome];
    if (!onde || !doc) return;
    const cv = doc.createElement('canvas');
    const [x, y, z, w, faixa] = onde, tam = faixa ? FAIXA_CV : VEL_CV;
    [cv.width, cv.height] = tam;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * tam[1] / tam[0]),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    m.name = 'velocimetroDaCabine';
    m.position.set(x, y, z);
    /* de frente para o olho do motorista, no espaço do próprio veículo */
    const olho = new THREE.Vector3().fromArray(OLHO[nome]).sub(m.position).normalize();
    const lado = new THREE.Vector3(0, 1, 0).cross(olho).normalize();
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(lado, new THREE.Vector3().crossVectors(olho, lado), olho));
    m.visible = false;
    grupo.add(m);
    c.mostrador = m;
    c.vel = { ctx: cv.getContext('2d'), tex, faixa, y, texto: '', em: -Infinity };
  }

  /* quem pediu a cabine aberta: 'piloto' (VR, sem vidro e com mostrador) ou 'fora' */
  function aplicar(c) {
    const on = c.pedidos.size > 0, piloto = c.pedidos.has('piloto');
    if (c.raiz) c.raiz.visible = on;
    if (c.mostrador) c.mostrador.visible = piloto;
    for (const m of c.some) m.visible = !on;
    for (const m of c.entra) m.visible = on;
    for (const m of c.vidros) m.visible = on && !piloto;
    for (const m of c.soPiloto) m.visible = piloto;
    for (const p of c.ponteiros) p.m.visible = piloto;       // de fora ninguém lê ponteiro
    for (const [grossa, magra] of c.troca) { magra.visible = piloto; if (piloto) grossa.visible = false; else if (!c.entra.includes(grossa)) grossa.visible = true; }
  }
  function pedir(c, quem, sim) {
    if (c.pedidos.has(quem) === sim) return;
    if (sim) c.pedidos.add(quem); else c.pedidos.delete(quem);
    aplicar(c);
  }
  function sair() {
    if (dentro) pedir(dentro, 'piloto', false);
    dentro = null;
  }
  /* um passo da obra deste grupo; a cabine, quando acabou */
  function passo(nome, grupo, corpo) {
    let obra = obras.get(grupo);
    if (!obra) obras.set(grupo, obra = montar(nome, grupo, corpo));
    const r = noSeed(() => obra.next());
    if (!r.done) return null;
    obras.delete(grupo);
    prontas.set(grupo, r.value);
    return r.value;
  }
  function pronta(nome, grupo, corpo) {
    let c = prontas.get(grupo);
    if (c || (nome !== 'HELI' && !corpo)) return c || null;
    while (!(c = passo(nome, grupo, corpo)));
    return c;
  }

  return {
    /* monta antes da hora, um passo por chamada; false = já estava, ou não dá ainda */
    preparar(nome, grupo, corpo) {
      if (prontas.has(grupo) || (nome !== 'HELI' && !corpo)) return false;
      for (const t = performance.now(); !passo(nome, grupo, corpo) && performance.now() - t < PASSO_MS;);   // os passos miúdos (malha sem volante) vão juntos
      return true;
    },
    aroDe(grupo) { const c = prontas.get(grupo); return c ? c.aro : null; },
    /* `corpo` nulo = o modelo ainda não chegou da rede: tenta de novo depois */
    entrar(nome, grupo, corpo) {
      const c = pronta(nome, grupo, corpo);
      if (!c) { sair(); return; }
      if (c === dentro) return;
      sair();
      dentro = c;
      pedir(c, 'piloto', true);
    },
    /* alguém dirige este veículo (eu no monitor, ou outro jogador): devolve o aro */
    ocupar(nome, grupo, corpo, sim) {
      const c = sim ? pronta(nome, grupo, corpo) : prontas.get(grupo);
      if (c) pedir(c, 'fora', sim);
      return c ? c.aro : null;
    },
    girar(grupo, ang) { const c = prontas.get(grupo); if (c && c.volante) c.volante.rotation.z = ang; },
    /* km/h no mostrador; `altura` (m) só no helicóptero; `T` (carro) traz rotação
       e marcha: a barra enche com o giro e fica vermelha na hora de trocar */
    velocidade(kmh, altura = null, T = null, sobe = 0) {
      const agora = performance.now();
      if (dentro) {
        const segue = 1 - Math.exp(-Math.min(0.1, (agora - antesP) / 1000) * 9), le = { kmh, altura: altura || 0, rpm: T ? T.rpm : 0, sobe: 0.5 + sobe / 16 };
        for (const p of dentro.ponteiros) { p.k += (le[p.mede] / p.cheio - p.k) * segue; p.m.rotation.x = GIRO_DO_PONTEIRO(p.k); }
        antesP = agora;
      }
      const v = dentro && dentro.vel;
      if (!v) return;
      const barra = T ? Math.round(Math.min(1, T.rpm) * 20) : 0, marcha = T ? (T.vf < -0.5 ? 'R' : String(T.marcha)) : '';
      const texto = altura === null ? String(Math.round(kmh)) : `${Math.round(kmh)}|${Math.round(altura)}`;
      const chave = texto + '/' + barra + marcha, t = performance.now();
      if (chave === v.texto || t - v.em < VEL_MS) return;
      v.texto = chave; v.em = t;
      const { ctx } = v, [w, h] = v.faixa ? FAIXA_CV : VEL_CV;
      ctx.fillStyle = '#0b0f14'; ctx.fillRect(0, 0, w, h);
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      if (v.faixa) {                                     // número, unidade e marcha numa linha só
        for (const [n, x, px, cor] of [[texto, 62, 50, '#ffffff'], ['km/h', 146, 26, '#ffb35c'], [marcha, 226, 46, barra > 17 ? '#ff4a3a' : '#7fd4ff']]) {
          ctx.fillStyle = cor; ctx.font = `bold ${px}px system-ui, sans-serif`; ctx.fillText(n, x, h / 2 + 2);
        }
        v.tex.needsUpdate = true;
        return;
      }
      const lado = T ? 64 : 0;                           // a marcha mora à direita
      texto.split('|').forEach((n, i, l) => {
        const x = (w - lado) * (i + 0.5) / l.length;
        ctx.fillStyle = '#ffffff'; ctx.font = `bold ${l.length > 1 ? 58 : T ? 64 : 74}px system-ui, sans-serif`;
        ctx.fillText(n, x, T ? 33 : 36);
        ctx.fillStyle = '#ffb35c'; ctx.font = 'bold 28px system-ui, sans-serif';
        ctx.fillText(i ? 'm de altura' : 'km/h', x, T ? 73 : 84, w / l.length - 8);
      });
      if (T) {
        ctx.fillStyle = '#7fd4ff'; ctx.font = 'bold 56px system-ui, sans-serif'; ctx.fillText(marcha, w - 38, 42);
        for (let i = 0; i < 20; i++) {
          ctx.fillStyle = i < barra ? (i > 16 ? '#ff4a3a' : '#ffb35c') : '#26303a';
          ctx.fillRect(8 + i * 12, h - 13, 9, 9);
        }
      }
      v.tex.needsUpdate = true;
    },
    sair,
    /* `d` (m, no espaço do veículo): quanto o aro quer ceder. Apara e leva a faixa junto */
    ceder(d) {
      if (!dentro || !dentro.vel || !dentro.vel.faixa) return d;
      d.y = Math.min(d.y, SOBE_COM_FAIXA);
      dentro.mostrador.position.y = dentro.vel.y + Math.max(0, d.y);
      return d;
    },
    get aro() { return dentro ? dentro.aro : null; },
    get dentro() { return !!dentro; },
  };
}
