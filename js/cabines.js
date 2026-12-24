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

   Quem está de fora vê o carro de sempre, e as caixas de bala
   (js/veiculo-vida.js) não sabem que isto existe. Nada nasce no boot: a cabine é
   montada na primeira vez que alguém se senta, sem tocar no sorteio do mundo.
   ================================================================ */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noSeed } from './meshutils.js';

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

/* mostrador: fundo escuro, aro claro e ponteiro, de frente para o banco */
const relogio = (x, y, z, r) => [tubo(FUNDO, x, y, z, r, 0.01, 'x'),
  { g: new THREE.TorusGeometry(r, 0.005, 6, 24).rotateY(Math.PI / 2), cor: MOSTRADOR, x: x - 0.005, y, z },
  { g: new THREE.BoxGeometry(0.004, 0.007, r * 0.85).translate(0, 0, r * 0.35).rotateX(0.8), cor: LARANJA, x: x - 0.008, y, z }];

/* o volante que já vem modelado (buggy): a caixa que o contém, no espaço da
   carroceria. Medido nas ilhas da malha: aro, raios e cubo cabem aqui; a coluna,
   o painel e o apoio da porta ficam fora. */
const VOLANTE_DO_MODELO = {
  'BUGGY': { min: [0.42, -0.79, -0.48], max: [0.512, -0.52, -0.18] },
};

/* centro e largura do mostrador, no espaço do grupo. Ele encara o banco. */
export const VELOCIMETRO = {
  'BUGGY': [0.6, 0.14, -0.33, 0.13],
  'ESPORTIVO GT': [0.258, 0.165, -0.33, 0.07],
  'CAMINHÃO MILITAR': [0.92, 1.08, -0.2, 0.13],
  'HELI': [1.76, 1.025, 0, 0.2],
};
const VEL_CV = [256, 102], VEL_MS = 120;   // repinta no máximo ~8 vezes por segundo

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

export function criarCabines({ csmMat = m => m, doc = typeof document === 'undefined' ? null : document } = {}) {
  let material = null, dentro = null;   // { raiz, volante, mostrador, some, entra }
  const prontas = new WeakMap();        // grupo do veículo -> peças montadas

  function montar(nome, grupo, corpo) {
    const receita = RECEITA[nome], vidro = VIDRO[nome];
    const c = { raiz: null, volante: null, some: [], entra: [] };
    if (receita) {
      material ||= csmMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.1 }));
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
      }
      c.raiz.visible = false;
      grupo.add(c.raiz);
    }
    if (vidro && corpo) corpo.traverse(m => {
      if (!m.isMesh) return;
      if (vidro.material) { if (m.material.name === vidro.material) c.some.push(m); return; }
      const g = semVidro(m, vidro.cores);
      if (!g) return;
      const aberta = new THREE.Mesh(g, m.material);
      aberta.name = 'semVidro';
      aberta.visible = false;
      c.some.push(m); c.entra.push(aberta);
    });
    const caixaV = corpo && VOLANTE_DO_MODELO[nome];
    if (caixaV) separarVolante(c, corpo, caixaV);
    for (const m of c.entra) corpo.add(m);
    montarMostrador(c, nome, grupo);
    return c;
  }

  function separarVolante(c, corpo, caixaV) {
    /* o volante é de um material só; o que mais cair na caixa é ponta de coluna */
    let p = null;
    corpo.traverse(m => {
      const s = m.isMesh && separar(m, caixaV);
      if (s && (!p || s.solta.attributes.position.count > p.solta.attributes.position.count)) p = { m, ...s };
    });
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
    coluna.add(c.volante);
    resto.visible = coluna.visible = false;
    c.some.push(p.m); c.entra.push(resto, coluna);
  }

  function montarMostrador(c, nome, grupo) {
    const onde = VELOCIMETRO[nome];
    if (!onde || !doc) return;
    const cv = doc.createElement('canvas');
    [cv.width, cv.height] = VEL_CV;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const [x, y, z, w] = onde;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * VEL_CV[1] / VEL_CV[0]),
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
    c.vel = { ctx: cv.getContext('2d'), tex, texto: '', em: -Infinity };
  }

  function sair() {
    if (!dentro) return;
    if (dentro.raiz) dentro.raiz.visible = false;
    if (dentro.mostrador) dentro.mostrador.visible = false;
    for (const m of dentro.some) m.visible = true;
    for (const m of dentro.entra) m.visible = false;
    dentro = null;
  }

  return {
    /* `corpo` nulo = o modelo ainda não chegou da rede: tenta de novo depois */
    entrar(nome, grupo, corpo) {
      let c = prontas.get(grupo);
      if (!c) {
        if (nome !== 'HELI' && !corpo) { sair(); return; }
        c = noSeed(() => montar(nome, grupo, corpo));
        prontas.set(grupo, c);
      }
      if (c === dentro) return;
      sair();
      dentro = c;
      if (c.raiz) c.raiz.visible = true;
      if (c.mostrador) c.mostrador.visible = true;
      for (const m of c.some) m.visible = false;
      for (const m of c.entra) m.visible = true;
    },
    /* `esterco` em radianos na roda, positivo à esquerda; volante ~6:1 */
    volante(esterco) { if (dentro && dentro.volante) dentro.volante.rotation.z = esterco * 4; },
    /* km/h no mostrador; `altura` (m) só no helicóptero */
    velocidade(kmh, altura = null) {
      const v = dentro && dentro.vel;
      if (!v) return;
      const texto = altura === null ? String(Math.round(kmh)) : `${Math.round(kmh)}|${Math.round(altura)}`;
      const t = performance.now();
      if (texto === v.texto || t - v.em < VEL_MS) return;
      v.texto = texto; v.em = t;
      const { ctx } = v, [w, h] = VEL_CV;
      ctx.fillStyle = '#0b0f14'; ctx.fillRect(0, 0, w, h);
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      texto.split('|').forEach((n, i, l) => {
        const x = w * (i + 0.5) / l.length;
        ctx.fillStyle = '#ffffff'; ctx.font = `bold ${l.length > 1 ? 58 : 74}px system-ui, sans-serif`;
        ctx.fillText(n, x, 40);
        ctx.fillStyle = '#ffb35c'; ctx.font = 'bold 24px system-ui, sans-serif';
        ctx.fillText(i ? 'm de altura' : 'km/h', x, 86, w / l.length - 8);
      });
      v.tex.needsUpdate = true;
    },
    sair,
    get dentro() { return !!dentro; },
  };
}
