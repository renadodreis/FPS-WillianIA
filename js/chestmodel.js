//# allFunctionsCalledOnLoad
/* ================================================================
   Modelo de BAÚ compartilhado — solo (js/interact.js) e BR (br-game.js).
   Arca de tábuas com cintas de ferro e friso dourado; corpo OCO: aberto,
   mostra a cavidade e a pilha de ouro. Saqueado, a pilha some e o ouro apaga.

   DUAS malhas por baú (corpo e tampa), as duas com sombra; eram oito comandos
   de desenho. O que separava os materiais eram números, e número vira atributo
   do vértice no MESMO material dos bonecos (`corpoComSombra`, js/meshutils.js):
   nenhum programa novo para compilar no meio da partida.
   O que muda com o baú (pilha, brilho) troca a GEOMETRIA do corpo entre
   variantes em cache; a da tampa é uma só para todos os baús.

   Tudo em noSeed: nunca consome o rand seedado do worldgen (interact.js
   constrói baús na fase seedada).

   buildChest(csmMat) → { group, lid, glow, loot }:
     - group: baú inteiro, origem no chão (assenta em y=0 local)
     - lid  : a tampa (pivô na dobradiça; rotation.x negativo = abre)
     - glow : `emissiveIntensity` do ouro do corpo (cheio ↔ saqueado ↔ de chefe)
     - loot : `visible` da pilha dentro da cavidade (false = saqueado)
   ================================================================ */
import * as THREE from 'three';
import { corpoComSombra, fuseBody, noSeed } from './meshutils.js';

export const TAMPA_ABERTA = -1.15;
export const BRILHO = Object.freeze({ CHEIO: 1, VAZIO: 0.12, CHEFE: 1.4 });
export const FACHO_M = 60;   // de até onde se vê o facho de um baú cheio (js/pickups.js, `farol`)

const W = 0.9, H = 0.44, D = 0.6, T = 0.055, Y = 0.02;   // corpo externo: y 0,02..0,46; parede T
const TINTA = {
  tabua: { color: 0x7d5230, roughness: 0.74 },
  tabuaEscura: { color: 0x5c3a20, roughness: 0.8 },
  dentro: { color: 0x2b1b0f, roughness: 0.9 },
  // ferro FORJADO fosco: metalness alto espelhava o céu em ângulo rasante e
  // vazava um risco branco na ponta da tampa (parecia defeito de mesh)
  ferro: { color: 0x2e2b26, metalness: 0.3, roughness: 0.7 },
  ouro: { color: 0xf2c14e, metalness: 0.7, roughness: 0.3, emissive: 0xf7b93c },
  rubi: { color: 0xc62a34, roughness: 0.35, emissive: 0x8a1018 },
  safira: { color: 0x2f6fd8, roughness: 0.35, emissive: 0x123c94 },
};

/* junta peças num grupo que o fuseBody transforma em UMA malha */
function pincel(g, brilho) {
  const mats = {};
  const mat = t => mats[t] || (mats[t] = new THREE.MeshStandardMaterial({ ...TINTA[t], emissiveIntensity: brilho }));
  const por = (geo, tinta, sombra = false) => {
    const m = new THREE.Mesh(geo, mat(tinta));
    m.castShadow = sombra; m.receiveShadow = true;
    g.add(m); return m;
  };
  return { por, caixa: (w, h, d, x, y, z, tinta, sombra) => por(new THREE.BoxGeometry(w, h, d), tinta, sombra).position.set(x, y, z) };
}

function montarCorpo(g, cheio, brilho) {
  const { por, caixa } = pincel(g, brilho);
  // paredes em três tábuas; a do meio entra 6 mm, e a quina entre elas pega luz
  const h = H / 3;
  for (let i = 0; i < 3; i++) {
    const saia = i ? 0 : 0.05;   // a de baixo entra no chão: em piso torto não sobra fresta
    const y = Y + h * (i + 0.5) - saia / 2, e = i === 1 ? 0.006 : 0, t = i === 1 ? 'tabuaEscura' : 'tabua';
    for (const s of [-1, 1]) {
      caixa(W - 2 * e, h + saia, T, 0, y, s * ((D - T) / 2 - e), t, true);
      caixa(T, h + saia, D - 2 * T, s * ((W - T) / 2 - e), y, 0, t, true);
    }
  }
  caixa(W - 2 * T, T, D - 2 * T, 0, Y + T / 2, 0, 'dentro');
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      caixa(0.085, H, 0.014, x * 0.4145, H / 2, z * (D / 2 + 0.005), 'ferro');        // cantoneira
      caixa(0.014, H, 0.085, x * (W / 2 + 0.005), H / 2, z * 0.2645, 'ferro');
      caixa(0.07, H, 0.012, x * 0.24, H / 2, z * (D / 2 + 0.004), 'ferro');           // cinta, no prumo da da tampa
    }
    caixa(0.012, 0.03, 0.2, x * (W / 2 + 0.028), 0.29, 0, 'ferro');                       // alça
    for (const z of [-0.09, 0.09]) caixa(0.03, 0.03, 0.02, x * (W / 2 + 0.013), 0.29, z, 'ferro');
  }
  /* friso da boca em MOLDURA e o espelho da fechadura: é o que se acha de longe.
     Passa 3 mm da borda da madeira (rente, as duas faces piscavam) */
  for (const s of [-1, 1]) {
    caixa(W + 0.04, 0.055, 0.02, 0, 0.4355, s * (D / 2 + 0.008), 'ouro');
    caixa(0.02, 0.055, D + 0.02, s * (W / 2 + 0.01), 0.4355, 0, 'ouro');
  }
  caixa(0.19, 0.2, 0.026, 0, 0.31, D / 2 + 0.014, 'ouro');
  caixa(0.034, 0.06, 0.006, 0, 0.275, D / 2 + 0.028, 'dentro');
  if (!cheio) return;
  // a pilha chega à altura da boca: de pé ao lado dele se vê o ouro
  const monte = por(new THREE.SphereGeometry(0.3, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), 'ouro');
  monte.scale.set(1.22, 1.15, 0.74); monte.position.y = Y + T;
  for (let i = 0; i < 7; i++) {   // moedas espetadas no monte
    const a = i * 2.4, r = 0.09 + 0.2 * ((i * 4) % 7) / 7;
    const m = por(new THREE.CylinderGeometry(0.055, 0.055, 0.016, 7), 'ouro');
    m.position.set(Math.cos(a) * r * 1.2, Y + T + 0.345 * Math.sqrt(1 - (r / 0.31) ** 2) + 0.014, Math.sin(a) * r * 0.72);
    m.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
  }
  for (const [x, z, t, giro] of [[-0.13, 0.07, 'rubi', 0.5], [0.15, -0.03, 'safira', 0.9], [0.03, 0.12, 'rubi', 1.3]]) {
    const m = por(new THREE.OctahedronGeometry(0.045), t);
    m.position.set(x, 0.43 - Math.abs(x) * 0.25 - z * 0.5, z); m.rotation.y = giro;
  }
}

/* coordenadas locais ao pivô da dobradiça: a boca vai de z 0 a D */
const RAIO = 0.315, ALTO = 0.92, TABUAS = 6;
function montarTampa(g) {
  const { por, caixa } = pincel(g, 0.6);
  const abobada = (r, larg, x, tinta, sombra) => {   // meio-cilindro deitado na largura, curva para cima
    const geo = new THREE.CylinderGeometry(r, r, larg, 12, 1, false, 0, Math.PI);
    geo.rotateZ(-Math.PI / 2); geo.rotateX(Math.PI);
    const m = por(geo, tinta, sombra); m.scale.y = ALTO; m.position.set(x, 0, D / 2);
  };
  abobada(RAIO - 0.012, W - 0.02, 0, 'tabuaEscura', true);
  const passo = Math.PI / TABUAS, corda = 2 * RAIO * Math.sin(passo / 2) + 0.004;
  for (let i = 0; i < TABUAS; i++) {
    const a = passo * (i + 0.5), r = RAIO * Math.cos(passo / 2) - 0.012;
    const m = por(new THREE.BoxGeometry(W, 0.024, corda), i % 2 ? 'tabuaEscura' : 'tabua');
    m.position.set(0, Math.sin(a) * r * ALTO, D / 2 + Math.cos(a) * r);
    m.rotation.x = Math.PI / 2 - a;
  }
  for (const x of [-0.24, 0.24]) abobada(RAIO + 0.01, 0.07, x, 'ferro');
  for (const x of [-1, 1]) abobada(RAIO + 0.006, 0.034, x * (W / 2 - 0.01), 'ferro');
  // painel de dentro: fecha o vão do meio-cilindro e cobre a borda das paredes
  caixa(W - 0.03, 0.03, D + 0.01, 0, 0.007, D / 2, 'dentro');
  caixa(W + 0.03, 0.05, 0.018, 0, 0.03, D / 2 + RAIO + 0.006, 'ouro');
  caixa(0.11, 0.15, 0.028, 0, -0.012, D / 2 + RAIO + 0.02, 'ouro');   // o fecho desce sobre o espelho
}

const RECEITAS = new Map();
const fundir = (chave, montar, unir) => noSeed(() => {
  const g = new THREE.Group();
  if (!RECEITAS.has(chave)) montar(g);
  return fuseBody(g, { unir, cache: RECEITAS, cacheKey: chave }).meshes[0];
});

export function buildChest(csmMat) {
  return noSeed(() => {
    const unir = corpoComSombra(csmMat);
    let cheio = true, brilho = BRILHO.CHEIO;
    /* `brilho` VAZIO é o baú sem a pilha: apagar o ouro e tirar a pilha dão na mesma geometria, venha o que vier primeiro */
    const doCorpo = b => fundir(`corpo ${b}`, g => montarCorpo(g, b !== BRILHO.VAZIO, b), unir);
    // as três caras nascem com o primeiro baú, no carregamento: fundir uma leva ~10 ms, e o primeiro saque era o tranco
    for (const b of [BRILHO.VAZIO, BRILHO.CHEFE]) if (!RECEITAS.has(`corpo ${b}`)) doCorpo(b);
    const corpo = doCorpo(brilho), lid = fundir('tampa', montarTampa, unir);
    lid.position.set(0, Y + H, -D / 2);
    const vestir = () => { corpo.geometry = doCorpo(cheio ? brilho : BRILHO.VAZIO).geometry; };
    const group = new THREE.Group();
    group.add(corpo, lid);
    return { group, lid,
      glow: { get emissiveIntensity() { return brilho; }, set emissiveIntensity(v) { if (v !== brilho) { brilho = v; vestir(); } } },
      loot: { get visible() { return cheio; }, set visible(v) { if (v !== cheio) { cheio = v; vestir(); } } } };
  });
}

/* ================================================================
   O BAÚ NO CHÃO QUE A TELA MOSTRA. Laje, calçada, asfalto e pavimento são
   desenhados de 5 a 50 cm acima do relevo em que o pé pisa, e o baú assentado
   no relevo aparecia enterrado (na faixa de pedestres da cidade, 31 dos 46 cm
   do corpo). `chaoDesenhado` lê os triângulos dessas malhas UMA vez, para os
   pontos pedidos, e responde pela superfície mais alta até um degrau (0,65 m)
   acima do piso.
   ================================================================ */
function chaoDesenhado(malhas, pontos, raio = 0.75) {
  const perto = pontos.map(() => []);
  for (const { geometry: { attributes: { position: p }, index } } of malhas) {
    const n = index ? index.count : p.count, a = p.array;
    for (let t = 0; t < n; t += 3) {
      const i = 3 * (index ? index.array[t] : t), j = 3 * (index ? index.array[t + 1] : t + 1), k = 3 * (index ? index.array[t + 2] : t + 2);
      const x0 = Math.min(a[i], a[j], a[k]) - raio, x1 = Math.max(a[i], a[j], a[k]) + raio;
      const z0 = Math.min(a[i + 2], a[j + 2], a[k + 2]) - raio, z1 = Math.max(a[i + 2], a[j + 2], a[k + 2]) + raio;
      for (let q = 0; q < pontos.length; q++) {
        const o = pontos[q];
        if (o.x > x0 && o.x < x1 && o.z > z0 && o.z < z1) perto[q].push([a[i], a[i + 1], a[i + 2], a[j], a[j + 1], a[j + 2], a[k], a[k + 1], a[k + 2]]);
      }
    }
  }
  return (q, x, z, piso) => {
    let alto = piso;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of perto[q]) {
      const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(det) < 1e-9) continue;   // parede: não se pisa
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const y = u * ay + v * by + (1 - u - v) * cy;
      if (y > alto && y <= piso + 0.65) alto = y;
    }
    return alto;
  };
}

/* Deita o baú na encosta: reto numa ladeira, um lado entrava no chão e o outro
   ficava no ar. `chao(x, z)` é a altura do que se vê. Degrau não é ladeira: nele o
   baú fica reto, apoiado no lado alto (inclinava 22° num meio-fio de 20 cm).
   Chamar com `position.x/z` e `rotation.y` já postos. */
const PONTOS = [-1, -0.5, 0, 0.5, 1];
export function assentarBau(group, chao) {
  const { x, z } = group.position, a = group.rotation.y, c = Math.cos(a), s = Math.sin(a), ex = 0.4, ez = 0.25;
  const em = (lx, lz) => chao(x + lx * c + lz * s, z - lx * s + lz * c);
  const lado = PONTOS.map(k => em(k * ex, 0)), fundo = PONTOS.map(k => em(0, k * ez)), meio = lado[2];
  // de um ponto ao seguinte, mais de 35°: nenhum lugar de baú é tão íngreme
  const degrau = (v, passo) => v.some((y, i) => i > 0 && Math.abs(y - v[i - 1]) > passo * 0.7);
  const reto = degrau(lado, ex / 2) || degrau(fundo, ez / 2);
  group.rotation.order = 'YXZ';
  group.rotation.x = reto ? 0 : Math.atan2(fundo[0] - fundo[4], 2 * ez);
  group.rotation.z = reto ? 0 : Math.atan2(lado[4] - lado[0], 2 * ex);
  group.position.y = reto ? Math.max(...lado.concat(fundo).filter(y => y <= meio + 0.3)) : (fundo[0] + fundo[4] + lado[0] + lado[4]) / 4;
}

const PAVIMENTOS = new Set(['estruturas', 'cityTrimMesh', 'pistaMesh']);
/* a lista toda de uma vez: `baus` = [{ x, y (piso), z, group }] */
export function assentarBaus(scene, baus, groundAt) {
  const chao = chaoDesenhado(scene.children.filter(o => PAVIMENTOS.has(o.name) && o.visible), baus);
  baus.forEach((b, q) => assentarBau(b.group, (x, z) => chao(q, x, z, groundAt(x, z, b.y))));
}

/* A cidade caída espalha 120 blocos de entulho, nos mesmos lugares em toda semente
   (js/structures.js), e eles são só desenho: nenhum lugar de baú os conhece. O baú do
   heliponto descia para DENTRO de um. Os que encostam num baú saem do desenho. */
const LIVRE_M = 1.6, _bloco = new THREE.Matrix4();
export function tirarEntulho(scene, baus) {
  const ruina = scene.getObjectByName('cidadeDestruida'), blocos = ruina && ruina.children.find(o => o.isInstancedMesh);
  if (!blocos) return;
  for (let i = blocos.count - 1; i >= 0; i--) {
    blocos.getMatrixAt(i, _bloco);
    const e = _bloco.elements, meia = 0.8 * Math.hypot(e[0], e[1], e[2]);
    if (!baus.some(b => Math.hypot(b.x - e[12], b.z - e[14]) < LIVRE_M + meia)) continue;
    blocos.getMatrixAt(--blocos.count, _bloco); blocos.setMatrixAt(i, _bloco);   // o último toma o lugar dele
  }
  blocos.instanceMatrix.needsUpdate = true;
}
