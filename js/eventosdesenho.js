//# allFunctionsCalledOnLoad
/* ================================================================
   O QUE SE VÊ DOS EVENTOS (js/eventos.js decide, aqui se desenha).

   No Quest cada comando de desenho custa processador, duas vezes por quadro.
   Então tudo sai em QUATRO:
     1. as peças soltas — avião, paraquedas, caixas, bandeira — numa
        malha só, com um osso rígido por peça que se mexe; peça fora de cena tem
        o osso em escala zero;
     2. a lataria dos caminhões, instanciada;
     3. as rodas deles, instanciadas;
     4. a fumaça vermelha, animada na placa: nada sobe por quadro;
     5. as lanternas acesas, em pontos: as do caminhão de noite, as do cavalete também de dia.
   Fora de evento, ou com ele além da névoa, `visible` é falso: zero comandos.
   Nenhuma luz: o que brilha brilha por si. Os materiais nascem no boot e quem
   chama os aquece no menu (js/prewarm.js).

   O caminhão é o do jogo (truck-drifter, que js/car.js já pintou de guerra), com a
   paleta passada para o vértice.

   Chame dentro do `noSeed`: todo Object3D gasta 4 números do sorteio semeado.
   ================================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CALCO } from './eventos.js';
import { BLOQUEIO, TABUAS } from './eventosvolante.js';
import { fuseBody, corpoComSombra, materialDeCorpo } from './meshutils.js';
import { LENTE } from './facho.js';
import { criarLanternas, LANTERNA, setaAcesa, forcaDoAlerta } from './lanternas.js';
import { comEstrago, acesa } from './estrago.js';

const PES_COM_LUZ = [-1.75, 1.75];   // as duas luzes do cavalete
/* m de altura de cada tábua; e de dia a luz do cavalete só acende onde a tábua sai com menos de DIA_PX pixel na tela:
   é lá que ela aparece e some conforme cai ou não no centro de uma linha (no celular, além de 66 m). De perto ela tem
   pixel de sobra, e a luz seria um comando a mais no teto dos eventos do headset (test/eventos-volante-vr) */
const TABUA = 0.26, DIA_PX = 1;
const NEVOA = 425, SOMBRA_M = 75, TAU = Math.PI * 2;
const tinta = (color, roughness = 0.85, metalness = 0, emissive = 0, emissiveIntensity = 1) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });

/* ---------------- as peças ---------------- */
const peca = (pai, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true;
  pai.add(m);
  return m;
};
const caixa = (a, b, c) => new THREE.BoxGeometry(a, b, c);
const cano = (r, h, n = 10, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);
function mexer(g, f) {
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { f(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  return g;
}

/* cargueiro de asa alta e quatro hélices; a frente é +Z */
function montarAviao(osso, helices) {
  const lata = tinta(0x6f7a68, 0.6, 0.25), barriga = tinta(0x9aa39a, 0.7, 0.15), escuro = tinta(0x23292a, 0.5, 0.3), faixa = tinta(0xb63a2a, 0.7);
  const perfil = [[0.02, -11], [0.5, -10.6], [0.95, -8.6], [1.55, -5.6], [1.85, -3], [1.85, 5], [1.7, 6.4], [1.25, 7.7], [0.6, 8.6], [0.02, 8.9]];
  const casco = cor => mexer(new THREE.LatheGeometry(perfil.map(([r, z]) => new THREE.Vector2(r, z)), 16).rotateX(Math.PI / 2), v => { if (v.z < -3) v.y += (v.z + 3) ** 2 * 0.026; if (cor) { v.x *= 0.985; v.y = v.y * 0.985 - 0.07; v.z *= 0.985; } });
  peca(osso, casco(false), lata); peca(osso, casco(true), barriga);
  peca(osso, caixa(2.5, 0.62, 1.1), escuro, 0, 0.95, 6.75, 0.5);                 // para-brisa
  peca(osso, mexer(caixa(27, 0.42, 3.3, 1), v => { const k = Math.abs(v.x) / 13.5; v.z = v.z * (1 - 0.5 * k) - 0.35 * k; v.y += k * 0.35; }), lata, 0, 1.95, 1);
  for (const s of [-1, 1]) {
    peca(osso, mexer(caixa(1.6, 0.3, 1.9), v => { v.y *= 1; }), faixa, s * 12.6, 2.27, 0.68);
    peca(osso, mexer(caixa(4.9, 0.24, 2.1), v => { v.z *= 1 - 0.4 * (s * v.x > 0 ? 1 : 0); }), lata, s * 2.4, 2.05, -9.8);
    peca(osso, caixa(0.9, 1.1, 6.4), barriga, s * 1.75, -1.25, 0.6);              // trem de pouso
    peca(osso, new THREE.SphereGeometry(0.17, 6, 5), tinta(0x201010, 0.5, 0, s < 0 ? 0xff2a1a : 0x28ff5a, 2.6), s * 13.5, 2.32, 0.6);
    peca(osso, caixa(0.06, 0.5, 2.2), escuro, s * 1.87, 0.5, 2.4);
  }
  peca(osso, mexer(caixa(0.32, 4.6, 3.6), v => { if (v.y > 0) { v.z = v.z * 0.55 - 1.0; } }), lata, 0, 3.7, -9.2);
  peca(osso, caixa(0.36, 0.9, 1.9), faixa, 0, 5.3, -10.05);
  peca(osso, new THREE.SphereGeometry(0.2, 6, 5), tinta(0x201010, 0.5, 0, 0xff3322, 3), 0, -2.0, 1);
  [-8.1, -4.4, 4.4, 8.1].forEach((x, i) => {
    peca(osso, cano(0.52, 3.4, 10, 0.6).rotateX(Math.PI / 2), lata, x, 1.75, 2.5);
    const h = helices[i];
    h.position.set(x, 1.75, 4.35); osso.add(h);
    peca(h, new THREE.ConeGeometry(0.3, 0.7, 8).rotateX(Math.PI / 2), escuro, 0, 0, 0.1);
    for (let k = 0; k < 4; k++) peca(h, caixa(0.26, 1.75, 0.07).translate(0, 0.95, 0), k % 2 ? escuro : tinta(0x3c4240), 0, 0, 0, 0, 0, k * TAU / 4);
  });
}

/* pano em dezesseis gomos, com o avesso; a origem é a argola da carga */
function montarParaquedas(osso) {
  const G = 16, N = 7, R = 4.4, Y0 = 4.7;
  const ponto = (g, j) => {
    const a = g / G * TAU, t = j / N * 1.42, r = Math.sin(t) * R * (g % 1 ? 1 : 1);
    return new THREE.Vector3(Math.cos(a) * r, Y0 + Math.cos(t) * R * 0.82, Math.sin(a) * r);
  };
  const gomos = par => {
    const v = [];
    for (let g = 0; g < G; g++) if ((g % 2 === 0) === par) for (let j = 0; j < N; j++) for (let m = 0; m < 2; m++) {
      const f = (h, i) => { const p = ponto(g + h, i); if (h === 0.5) { const k = 1 + 0.055 * Math.sin(i / N * 1.42); p.x *= k; p.z *= k; if (i === N) p.y += 0.34; } return p; };
      const h0 = m * 0.5, h1 = h0 + 0.5, a = f(h0, j), b = f(h1, j), c = f(h1, j + 1), d = f(h0, j + 1);
      v.push(a, b, c, a, c, d);
    }
    return v;
  };
  const geo = (pts, avesso) => {
    const g = new THREE.BufferGeometry(), a = [];
    for (let i = 0; i < pts.length; i += 3) for (const k of avesso ? [0, 1, 2] : [0, 2, 1]) a.push(pts[i + k].x, pts[i + k].y, pts[i + k].z);
    g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pts.length * 2), 2));   // a fusão pede os mesmos atributos
    g.computeVertexNormals();
    return g;
  };
  const claro = tinta(0xe9e2cf, 0.95), cor = tinta(0xc4452c, 0.95), claroD = tinta(0xa39c8b, 1), corD = tinta(0x7f2e20, 1);
  for (const [par, fora, dentro] of [[true, claro, claroD], [false, cor, corD]]) { const p = gomos(par); peca(osso, geo(p, false), fora); peca(osso, geo(p, true), dentro); }
  const corda = tinta(0x3a3a34, 1), no = new THREE.Vector3(0, 1.75, 0), eixo = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  for (let g = 0; g < G; g += 2) {
    const p = ponto(g, N), d = p.clone().sub(no), m = peca(osso, cano(0.022, d.length(), 4), corda);
    m.position.copy(no).addScaledVector(d, 0.5); m.quaternion.copy(q.setFromUnitVectors(eixo, d.normalize()));
  }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const p = new THREE.Vector3(x * 0.62, 1.12, z * 0.62), d = no.clone().sub(p), m = peca(osso, cano(0.03, d.length(), 4), corda);
    m.position.copy(p).addScaledVector(d, 0.5); m.quaternion.copy(q.setFromUnitVectors(eixo, d.normalize()));
  }
}

/* caixa militar de 1,56 m, com cantoneira, travessa, patim, etiqueta e tampa */
function montarCaixa(base, tampa, { chapa, moldura, marca, luz, calco = CALCO }) {
  const P = tinta(chapa, 0.72, 0.15), M = tinta(moldura, 0.55, 0.45), F = tinta(marca, 0.7), E = tinta(0x1a1b19, 0.9), B = tinta(0x6d5335, 0.95), C = tinta(0xe6dfc8, 0.9);
  const L = 1.5, H = 0.86, y0 = 0.14, h = L / 2;
  for (const s of [-1, 1]) {
    peca(base, caixa(L - 0.06, H, 0.06), P, 0, y0 + H / 2, s * (h - 0.05));
    peca(base, caixa(0.06, H, L - 0.06), P, s * (h - 0.05), y0 + H / 2, 0);
    peca(base, caixa(0.2, y0 + calco, L), B, s * 0.48, (y0 - calco) / 2, 0);                 // patim, que entra no chão
    for (const t of [-1, 1]) peca(base, caixa(0.12, H + 0.02, 0.12), M, s * (h - 0.03), y0 + H / 2, t * (h - 0.03));
    for (const y of [y0 + 0.05, y0 + H - 0.05]) {
      peca(base, caixa(L, 0.09, 0.07), M, 0, y, s * (h - 0.01));
      peca(base, caixa(0.07, 0.09, L), M, s * (h - 0.01), y, 0);
    }
    /* travessa em X, faixa de cor e etiqueta */
    for (const r of [-1, 1]) peca(base, caixa(1.42, 0.07, 0.035), M, 0, y0 + H / 2, s * (h - 0.01), 0, 0, r * 0.5);
    peca(base, caixa(0.045, 0.3, L - 0.3), F, s * (h - 0.005), y0 + H / 2, 0);
    peca(base, caixa(0.05, 0.14, 0.42), C, s * h, y0 + H / 2, 0.24);
    peca(base, caixa(0.05, 0.14, 0.14), E, s * h, y0 + H / 2, -0.12);
    for (const z of [-0.42, 0.42]) peca(base, caixa(0.1, 0.06, 0.16), E, s * (h + 0.03), y0 + H * 0.78, z);   // alça
  }
  peca(base, caixa(L - 0.12, y0 + calco, L - 0.12), tinta(0x4a3a26, 0.95), 0, (y0 - calco) / 2 - 0.004, 0);   // estrado cheio: por baixo não se vê o céu
  peca(base, caixa(L - 0.14, 0.04, L - 0.14), E, 0, y0 + 0.46, 0);
  /* o que se vê ao abrir: munição, maleta e o brilho */
  peca(base, caixa(0.5, 0.2, 0.34), tinta(0x55603c, 0.7), -0.34, y0 + 0.56, 0.3);
  peca(base, caixa(0.46, 0.16, 0.36), tinta(0xd8d4c8, 0.8), 0.34, y0 + 0.55, 0.3);
  peca(base, caixa(0.2, 0.17, 0.06), tinta(0xc23325, 0.8), 0.34, y0 + 0.56, 0.3);
  peca(base, caixa(1.0, 0.18, 0.4), tinta(0x3f4a34, 0.9), 0, y0 + 0.55, -0.28);
  peca(base, caixa(L - 0.2, 0.02, 0.05), tinta(0x20180a, 0.6, 0, 0xffc45a, 1.7), 0, y0 + 0.66, 0.02);
  // tampa: dobradiça na borda de trás, origem ali
  peca(tampa, caixa(L + 0.04, 0.12, L + 0.04), P, 0, 0.06, h);
  for (const s of [-1, 1]) {
    peca(tampa, caixa(0.1, 0.15, L + 0.08), M, s * (h - 0.02), 0.065, h);
    peca(tampa, caixa(L + 0.08, 0.15, 0.1), M, 0, 0.065, h + s * (h - 0.02));
    peca(tampa, cano(0.06, 0.13, 8), tinta(0x2a1210, 0.4, 0, luz, 2.8), s * 0.55, 0.19, h + s * 0.55);
  }
  peca(tampa, caixa(0.34, 0.14, L), F, 0, 0.062, h);
}

/* mastro com sacos de areia no pé; dois panos, um por dono */
function montarBandeira(mastro, inimigo, livre) {
  const ferro = tinta(0x8d9290, 0.45, 0.6), saco = tinta(0xa08c62, 1), saco2 = tinta(0x8b7850, 1);
  peca(mastro, cano(0.055, 7.2, 8, 0.04), ferro, 0, 3.6, 0);
  peca(mastro, new THREE.SphereGeometry(0.11, 8, 6), tinta(0xc9a24a, 0.4, 0.6), 0, 7.25, 0);
  for (let c = 0; c < 3; c++) for (let i = 0; i < 7 - c; i++) {
    const a = (i + c * 0.5) / (7 - c) * TAU, r = 0.6 - c * 0.13;
    peca(mastro, new THREE.SphereGeometry(0.3, 8, 6).scale(1, 0.46, 0.66), (i + c) % 2 ? saco : saco2, Math.cos(a) * r, 0.12 + c * 0.22, Math.sin(a) * r, 0, -a + Math.PI / 2, 0);
  }
  const onda = v => { const k = v.x / 2.6; v.z += Math.sin(v.x * 2.9) * 0.16 * k; v.y -= k * k * 0.22; };
  const pano = (pai, w, h, x, y, mat, z = 0, rz = 0) => {
    for (const s of [1, -1]) peca(pai, mexer(new THREE.PlaneGeometry(w, h, 10, 1).rotateZ(rz).rotateY(s > 0 ? 0 : Math.PI).translate(x, y, 0), v => { onda(v); v.z += s * (0.008 + z); }), mat);
  };
  const verm = tinta(0xa8241a, 0.95), preto = tinta(0x15120f, 0.95), osso = tinta(0xe8e0cc, 0.95), verde = tinta(0x2f8f4a, 0.95);
  pano(inimigo, 2.6, 1.55, 1.3, 0, verm); pano(inimigo, 2.6, 0.36, 1.3, -0.6, preto, 0.004); pano(inimigo, 2.6, 0.12, 1.3, -0.36, osso, 0.006);
  for (const r of [-1, 1]) pano(inimigo, 0.95, 0.17, 1.2, 0.18, osso, 0.008, r * 0.72);
  pano(livre, 2.6, 1.55, 1.3, 0, verde); pano(livre, 2.6, 0.3, 1.3, 0, osso, 0.004); pano(livre, 0.34, 1.55, 0.7, 0, osso, 0.004);
}

/* O CAVALETE DO BLOQUEIO (js/eventosvolante.js): duas tábuas listradas em três pés,
   partido ao meio. Cada pedaço é um osso com a origem no centro dele: inteiro,
   `voo` não existe; furado, cada um tem para onde ir (m/s de lado e para cima,
   vezes a velocidade do carro) e cai DEITADO. Voa ADIANTE do carro e para os lados:
   mais devagar que ele, atravessava o capô e do volante não se via quebrar. */
function montarCavalete(base) {
  const branca = tinta(0xe6e0d0, 0.85), verm = tinta(0xb8281c, 0.85), pau = tinta(0x7d5c38, 0.95), luz = tinta(0x2a1a08, 0.4, 0, 0xffa22a, 3), pedacos = [];
  const novo = (x, y, z, voo) => { const b = new THREE.Bone(); b.position.set(x, y, z); base.add(b); pedacos.push({ b, x, y, z, voo }); return b; };
  TABUAS.forEach((y, j) => { for (const s of [-1, 1]) {
    const t = novo(s * BLOQUEIO.LARGO / 4, y, 0, { x: s * (4.6 + 1.5 * j), y: 3.4 + 1.6 * j, z: 1.28 + 0.1 * s * (j ? 1 : -1), giro: Math.PI * (1.5 + j), rumo: s * (0.7 + j) });
    for (let i = 0; i < 4; i++) peca(t, caixa(0.55, TABUA, 0.05), (i + j + (s > 0 ? 0 : 1)) % 2 ? branca : verm, (i - 1.5) * 0.55, 0, 0);
  } });
  for (const x of [-1.75, 0, 1.75]) {
    const p = novo(x, 0.56, 0, { x: x ? x * 3 : 4.2, y: 2.6 + Math.abs(x) * 0.4, z: x ? 1.15 : 1.22, giro: Math.PI / 2, rumo: x + 0.6 });
    for (const s of [-1, 1]) peca(p, caixa(0.08, 1.2, 0.07), pau, 0, -0.02, s * 0.2, s * 0.3);
    peca(p, caixa(0.06, 0.07, 0.5), pau, 0, -0.3, 0);
    if (x) peca(p, cano(0.09, 0.14, 8), luz, 0, 0.66, 0);
  }
  return pedacos;
}
const _eu = new THREE.Euler();
function voar(p, M) {
  const { b, voo } = p, t = M.quebrou;
  if (!t) { b.position.set(p.x, p.y, p.z); b.rotation.set(0, 0, 0); return; }
  const G = 9.8, cai = (voo.y + Math.sqrt(voo.y * voo.y + 2 * G * (p.y - 0.05))) / G, q = Math.min(t, cai), k = q / cai;
  b.position.set(p.x + voo.x * q, p.y + voo.y * q - G * q * q / 2, p.z + voo.z * M.vel * M.vai * q);
  b.quaternion.setFromEuler(_eu.set(voo.giro * k * M.vai, voo.rumo * k, 0, 'YXZ'));
}

/* ---------------- o caminhão do jogo (js/car.js já o pintou de guerra) ---------------- */
const FATIA_MS = 4;
const _c = new THREE.Color();
/* A paleta é lida UMA vez por textura (`lidas`, de um assado), e cada texel convertido para luz linear uma vez: o caminhão
   tem várias malhas com a mesma paleta, e cada uma desenhava a textura numa tela, a lia inteira (`getImageData`) e
   convertia a cor de cada vértice */
function lerPaleta(tex, lidas) {
  const im = tex && tex.image;
  if (!im || !im.width) return null;
  if (lidas.has(im)) return lidas.get(im);
  const cv = document.createElement('canvas');
  cv.width = im.width; cv.height = im.height;
  const x = cv.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, im.width, im.height).data, lin = new Float64Array(im.width * im.height * 3).fill(NaN);
  const le = (u, v) => {
    const k = Math.min(im.height - 1, Math.floor((v - Math.floor(v)) * im.height)) * im.width + Math.min(im.width - 1, Math.floor((u - Math.floor(u)) * im.width));
    if (Number.isNaN(lin[k * 3])) { _c.setRGB(d[k * 4] / 255, d[k * 4 + 1] / 255, d[k * 4 + 2] / 255, THREE.SRGBColorSpace); lin[k * 3] = _c.r; lin[k * 3 + 1] = _c.g; lin[k * 3 + 2] = _c.b; }
    _c.r = lin[k * 3]; _c.g = lin[k * 3 + 1]; _c.b = lin[k * 3 + 2];
    return _c;
  };
  lidas.set(im, le);
  return le;
}
/* junta as malhas de `raiz` no espaço dela, com a cor da paleta no vértice. Uma malha por passo do gerador: de uma vez eram
   50 ms num quadro de um celular lento (a lataria inteira do caminhão). A pose de cada malha é lida no passo dela, junto com a
   da raiz (o caminhão pode andar entre um passo e outro) */
function* assar(raiz, lidas = new Map()) {
  const malhas = [];
  raiz.traverse(o => { if (o.isMesh && o.geometry.attributes.normal) malhas.push(o); });
  const partes = [];
  for (const o of malhas) {
    const out = assarMalha(raiz, o, lidas);
    if (out) partes.push(out);
    yield;
  }
  const g = partes.length ? mergeGeometries(partes) : null;
  for (const p of partes) p.dispose();
  return g;
}
function assarMalha(raiz, o, lidas) {
  raiz.updateWorldMatrix(true, true);
  const g = o.geometry, m = o.material, n = g.attributes.position.count, uv = g.attributes.uv;
  const vidro = m.name === 'PaletteMaterial002';           // com alguém ao volante o vidro do modelo se esconde: aqui ele fica
  if (!vidro && (!o.visible || m.transparent || m.isMeshBasicMaterial)) return null;
  const le = lerPaleta(m.map, lidas);
  const out = new THREE.BufferGeometry(), ler = (a, k) => { const v = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) v[i * k + c] = a.getComponent(i, c); return new THREE.BufferAttribute(v, k); };
  out.setAttribute('position', ler(g.attributes.position, 3)); out.setAttribute('normal', ler(g.attributes.normal, 3));
  const cor = new Float32Array(n * 3), sup = new Float32Array(n * 2), bri = new Float32Array(n * 3), acesa = (m.emissive ? m.emissive.r : 0) * 0.8;   // farol
  const s0 = vidro ? 0.28 : Math.max(0.6, m.roughness), s1 = vidro ? 0.4 : Math.min(0.3, m.metalness);
  bri.fill(acesa);
  for (let i = 0; i < n; i++) {
    const c = (le && uv ? le(uv.getX(i), uv.getY(i)) : _c.setRGB(1, 1, 1)).multiply(m.color);
    cor[i * 3] = c.r; cor[i * 3 + 1] = c.g; cor[i * 3 + 2] = c.b; sup[i * 2] = s0; sup[i * 2 + 1] = s1;
  }
  out.setAttribute('color', new THREE.BufferAttribute(cor, 3)); out.setAttribute('aSup', new THREE.BufferAttribute(sup, 2)); out.setAttribute('aBrilho', new THREE.BufferAttribute(bri, 3));
  const idx = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i);
  out.setIndex(idx);
  return out.applyMatrix4(o.matrixWorld.clone().premultiply(raiz.matrixWorld.clone().invert()));
}

/* ---------------- fumaça ---------------- */
function criarFumaca() {
  const N = 40, quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
  const s = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) s.set([i / N, (i * 0.618034) % 1, (i * 0.754878) % 1], i * 3);
  g.setAttribute('semente', new THREE.InstancedBufferAttribute(s, 3)); g.instanceCount = N;
  const mat = new THREE.ShaderMaterial({
    name: 'fumacaDoSuprimento', transparent: true, depthWrite: false, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), t: { value: 0 }, forca: { value: 0 }, luz: { value: 1 }, vento: { value: new THREE.Vector2(0.9, 0.35) } },
    vertexShader: /* glsl */`
      attribute vec3 semente; uniform float t, forca; uniform vec2 vento;
      varying vec2 vUv; varying float vA; varying float vK; varying float vS;
      #include <fog_pars_vertex>
      void main() {
        float k = fract(semente.x + t / 11.0), a = semente.y * 6.2832 + k * 2.0;
        float sobe = 38.0 * pow(k, 1.3) * (0.35 + 0.65 * forca);   // devagar no pé: os rolos se cobrem
        vec3 c = vec3(cos(a) * (0.1 + 2.6 * k) + vento.x * 9.0 * k * k, 0.35 + sobe, sin(a) * (0.1 + 2.6 * k) + vento.y * 9.0 * k * k);
        vec4 w = modelMatrix * vec4(c, 1.0);
        vec3 ao = cameraPosition - w.xyz; float d = length(ao);
        vec3 r = normalize(vec3(ao.z, 0.0, -ao.x)), u = normalize(cross(ao, r));   // de pe: nao gira com a cabeca
        float tam = (1.3 + 13.0 * pow(k, 0.75)) * (0.8 + 0.4 * semente.z), g = semente.z * 6.2832 + k * 1.4;
        vec2 p = mat2(cos(g), sin(g), -sin(g), cos(g)) * position.xy * tam;
        w.xyz += r * p.x + u * p.y;
        vUv = uv * 2.0 - 1.0; vK = k; vS = semente.z;
        vA = forca * smoothstep(0.0, 0.03, k) * (1.0 - k * k) * smoothstep(1.2, 5.0, d);
        vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float luz; varying vec2 vUv; varying float vA; varying float vK; varying float vS;
      #include <fog_pars_fragment>
      void main() {
        float r = length(vUv), b = atan(vUv.y, vUv.x);
        float borda = 0.86 + 0.07 * sin(b * 2.0 + vS * 19.0) + 0.05 * sin(b * 3.0 - vS * 31.0);   // rolo macio: ponta fina parecia folha
        float a = vA * (1.0 - smoothstep(0.12, borda, r)) * 0.6;
        if (a < 0.004) discard;
        float claro = 0.5 + 0.38 * vUv.y - 0.18 * r;
        vec3 cor = mix(vec3(0.62, 0.035, 0.02), vec3(0.95, 0.24, 0.16), claro) * luz;
        cor = mix(cor + vec3(0.9, 0.16, 0.06) * (1.0 - smoothstep(0.0, 0.09, vK)), mix(cor, vec3(0.52, 0.3, 0.28) * luz, 0.6), smoothstep(0.1, 1.0, vK));
        gl_FragColor = vec4(cor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.name = 'evento-fumaca'; m.renderOrder = 2;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(5, 19, 2), 27);
  return m;
}

/* ================================================================ */
export function criarDesenhoDosEventos({ scene, csmMat, cena, vista, modelo = () => null }) {
  /* `vista.position` é lida a CADA quadro: em XR é um getter (olhoMundo do game.js), e
     guardada na criação virava a cabeça dentro do quarto — só se via evento perto
     da origem do mapa */
  let olho = vista.position;
  const raiz = new THREE.Group(); raiz.name = 'eventos';
  const novo = () => { const b = new THREE.Bone(); raiz.add(b); return b; };
  const O = { aviao: novo(), helices: [0, 1, 2, 3].map(() => new THREE.Bone()), pano: novo(), caixas: [], mastro: novo(), inimigo: new THREE.Bone(), livre: new THREE.Bone(), cavalete: novo() };
  montarAviao(O.aviao, O.helices); montarParaquedas(O.pano);
  O.aviao.rotation.order = 'YXZ';   // rumo, mergulho, giro: a ordem do js/eventos.js
  /* suprimento, posto e a carga do comboio */
  for (const tintas of [{ chapa: 0x56633f, moldura: 0x333d2a, marca: 0xd2582a, luz: 0xff2a18 }, { chapa: 0x8a7a55, moldura: 0x4b4433, marca: 0xd8b13a, luz: 0xffa52a }, { chapa: 0x4a5252, moldura: 0x282d2e, marca: 0xd8b13a, luz: 0xffa52a, calco: 0 }]) {
    const base = novo(), tampa = new THREE.Bone();
    tampa.position.set(0, 1, -0.75); base.add(tampa);
    montarCaixa(base, tampa, tintas); O.caixas.push({ base, tampa });
  }
  O.mastro.add(O.inimigo, O.livre); O.inimigo.position.set(0.05, 6.3, 0); O.livre.position.copy(O.inimigo.position);
  montarBandeira(O.mastro, O.inimigo, O.livre);
  const pedacos = montarCavalete(O.cavalete);
  const ossos = [O.aviao, ...O.helices, O.pano, ...O.caixas.flatMap(c => [c.base, c.tampa]), O.mastro, O.inimigo, O.livre, O.cavalete, ...pedacos.map(p => p.b)];
  const corpo = fuseBody(raiz, { bones: ossos, unir: corpoComSombra(csmMat) });
  const soltas = corpo.meshes[0];
  soltas.name = 'evento-pecas'; soltas.receiveShadow = true;
  soltas.userData.sombraDepois = true;     // a sombra liga no meio da partida: js/prewarm.js a prepara no menu, em cada contexto
  /* os triângulos do AVIÃO (osso 0, sem as hélices, que giram), no espaço do osso: é por
     eles que js/eventos.js para a bala e o foguete — o desenho é a forma */
  const formaDoAviao = (() => {
    const g = soltas.geometry, P = g.attributes.position, S = g.attributes.skinIndex, I = g.index, out = [];
    for (let i = 0; i < I.count; i += 3) {
      const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2);
      if (S.getX(a) !== 0 || S.getX(b) !== 0 || S.getX(c) !== 0) continue;
      for (const v of [a, b, c]) out.push(P.getX(v), P.getY(v), P.getZ(v));
    }
    return new Float32Array(out);
  })();
  const fumaca = criarFumaca(), luzes = criarLanternas({ nome: 'evento-lanternas', N: cena.carros.length * 8 + PES_COM_LUZ.length });   // de noite e com o alerta são 8 por caminhão: com 16, o último, o que se vê de trás, ficava apagado
  raiz.add(luzes.o);                      // depois do fuseBody: fora da malha única, e o aquecimento do menu a acha na raiz
  scene.add(raiz, fumaca);

  /* os caminhões chegam quando o GLB chega; até lá o evento não os mostra */
  const N = cena.carros.length;
  let lataria = null, rodas = null, centros = [], lampadas = [];
  /* O ASSADO EM FATIAS: cada chamada anda até `FATIA_MS` no assado e só a que o termina monta a malha (e devolve true). Quem
     chama é o laço: no menu todo quadro, no jogo um em cada 12 (game.js, `prepararEventos`) */
  let assando = null;
  function prepararCaminhao() {
    const v = modelo();
    if (lataria || !v || !v.bodyRoot || !v.visualWheels || v.visualWheels.length < 4) return !!lataria;
    if (!assando || assando.raiz !== v.bodyRoot) {   // o modelo trocou no meio: recomeça
      const lidas = new Map();
      assando = { raiz: v.bodyRoot, it: (function* () { const g = yield* assar(v.bodyRoot, lidas), r = yield* assar(v.visualWheels[0], lidas); return { g, r }; })() };
    }
    const ate = performance.now() + FATIA_MS;
    let passo;
    do passo = assando.it.next(); while (!passo.done && performance.now() < ate);
    if (!passo.done) return false;
    assando = null;
    const { g, r } = passo.value;
    if (!g || !r) return false;
    g.applyMatrix4(v.bodyRoot.matrix);
    centros = v.visualWheels.map((w, i) => ({ x: w.position.x, y: v.cfg.wheelsVis[i][1] + (v.cfg.comDrop || 0), z: w.position.z }));
    /* as lanternas MODELADAS, 4 cm para fora da lataria (LENTE, js/facho.js) */
    const L = LENTE[v.cfg.name];
    lampadas = L ? L.flatMap(([z, y, raio, x, xs], i) => [-1, 1].map(lado => ({ x: x + (i ? -0.04 : 0.04), y, z: lado * z, sinal: i ? -1 : 1, lado, tras: !!i,
      xs: xs + (i ? -0.04 : 0.04), ys: y - raio - LANTERNA.SETA_M / 2 }))) : [];   // e a seta debaixo dela, onde o js/car.js põe a dos carros
    const mat = materialDeCorpo(csmMat, { side: THREE.DoubleSide });   // a lataria do GLB é folha: por dentro também se vê
    /* O ESTRAGO (js/estrago.js), o do caminhão da frota: cada instância cai só na caixa do seu caminhão, e cada um mostra o dele.
       Antes do corpo único, para o farol quebrado apagar também o brilho do vértice (`vBrilho`); o vidro é o do `aSup` (0,28,
       o resto passa de 0,6: `assar`) */
    const corpo = mat.onBeforeCompile;
    mat.onBeforeCompile = function (sh, r) { comEstrago(sh, 'vSup.x < 0.5'); corpo.call(this, sh, r); };
    mat.customProgramCacheKey = () => 'eventoLataria';
    const faz = (geo, n, nome) => { const m = new THREE.InstancedMesh(geo, mat, n); m.name = nome; m.visible = false; m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(); scene.add(m); return m; };
    lataria = faz(g, N, 'evento-lataria'); rodas = faz(r, N * 4, 'evento-rodas');
    lataria.userData.sombraDepois = true;
    api.malhas.push(lataria, rodas);
    return true;
  }

  const _f = new THREE.Vector3(), _w0 = new THREE.Vector3();
  const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _um = new THREE.Vector3(1, 1, 1), _cx = new THREE.Box3(), _y = new THREE.Vector3(0, 1, 0), _x90 = new THREE.Quaternion().setFromAxisAngle(_y, Math.PI);
  const esconder = b => b.scale.setScalar(1e-6);
  /* às costas e a mais de 12 m a sombra não entra na vista (o mais alto tem 7 m e
     é um mastro): sem isto o evento que não se vê custava até 1,6 comando */
  const _frente = new THREE.Vector3(0, 0, -1);
  const atras = p => (p.x - olho.x) * _frente.x + (p.z - olho.z) * _frente.z < -12;
  let R2 = 0;                                          // quadrado da distância ao mais próximo
  function osso(b, k, raio, alto = 0) {
    if (!k.on) { esconder(b); return false; }
    const d = Math.hypot(k.x - olho.x, k.z - olho.z);
    if (d - raio > NEVOA) { esconder(b); return false; }
    b.scale.setScalar(1); b.position.set(k.x, k.y, k.z); b.rotation.set(0, k.yaw, 0);
    _cx.expandByPoint(_v.set(k.x - raio, k.y - 1, k.z - raio)); _cx.expandByPoint(_v.set(k.x + raio, k.y + Math.max(alto, raio), k.z + raio));
    R2 = Math.min(R2, d);
    return true;
  }

  const api = {
    malhas: [soltas, fumaca], raiz, prepararCaminhao, formaDoAviao, lanternas: luzes.o,
    get pronto() { return !!lataria; },
    update(dt, t, luz = 1, noite = 0) {
      olho = vista.position; if (vista.getWorldDirection) vista.getWorldDirection(_frente);
      _cx.makeEmpty(); R2 = Infinity;
      let ha = false;
      /* a pose inteira é a do js/eventos.js (a mesma que segura bala e foguete): o balanço
         e, abatido, o mergulho e o giro */
      if (osso(O.aviao, cena.aviao, 14, 8)) { ha = true; O.aviao.rotation.x = cena.aviao.pitch || 0; O.aviao.rotation.z = cena.aviao.roll || 0; for (const h of O.helices) h.rotation.z += dt * 23; }
      const Q = cena.paraquedas;
      if (osso(O.pano, Q, 5, 11)) {
        ha = true;
        const a = Math.max(0.02, Q.abre), chao = !cena.caixas[0].on || cena.fumaca.on;
        // enchendo: fino e comprido; murchando no chão: largo e baixo
        if (chao) { O.pano.scale.set(0.6 + 0.6 * a, a * a, 0.6 + 0.6 * a); O.pano.position.x += (1 - a) * 2.4; }
        else O.pano.scale.set(0.12 + 0.88 * a, 1.25 - 0.25 * a, 0.12 + 0.88 * a);
        O.pano.rotation.x = Math.sin(t * 1.3) * 0.06; O.pano.rotation.z = Math.cos(t * 1.1) * 0.06;
      }
      for (let i = 0; i < cena.caixas.length; i++) {       // laço comum: função nova por quadro é lixo por quadro
        const k = cena.caixas[i], c = O.caixas[i];
        if (k.escala !== 1 && !lataria) { esconder(c.base); continue; }      // carga sem caminhão
        if (!osso(c.base, k, 1.2, 2)) continue;
        ha = true; c.tampa.rotation.x = -1.95 * k.aberta * (2 - k.aberta);
        c.base.quaternion.copy(k.q); if (k.escala !== 1) c.base.scale.setScalar(k.escala);
        if (i === 0 && Q.on && !cena.fumaca.on) c.base.quaternion.multiply(_q.setFromEuler(_e.set(Math.sin(t * 1.3) * 0.08, 0, Math.cos(t * 1.1) * 0.08)));
      }
      const M = cena.barreira;
      if (osso(O.cavalete, M, M.quebrou ? 45 : 2.4, 1.3)) {
        ha = true; O.cavalete.quaternion.copy(M.q);
        for (let i = 0; i < pedacos.length; i++) voar(pedacos[i], M);
      }
      const B = cena.bandeira;
      if (osso(O.mastro, B, 3, 8)) {
        ha = true;
        O.mastro.rotation.y = 0.7; O.inimigo.rotation.y = O.livre.rotation.y = Math.sin(t * 0.9) * 0.22 + Math.sin(t * 2.3) * 0.07;
        // desce uma, sobe a outra
        const k = B.livre; O.inimigo.position.y = 6.3 - 4.6 * Math.min(1, k * 2); O.livre.position.y = 1.7 + 4.6 * Math.max(0, k * 2 - 1);
        O.inimigo.scale.setScalar(k < 0.5 ? 1 : 1e-6); O.livre.scale.setScalar(k >= 0.5 ? 1 : 1e-6);
      }

      /* caminhões */
      let n = 0, dMin = Infinity;
      for (let i = 0; i < N; i++) {
        const c = cena.carros[i];
        const d = c.on ? Math.hypot(c.position.x - olho.x, c.position.z - olho.z) : Infinity;
        const mostra = c.on && !!lataria && d < NEVOA;
        if (!mostra) continue;
        dMin = Math.min(dMin, d);
        _m.compose(c.position, c.quaternion, _um);
        lataria.setMatrixAt(n, _m);
        for (let j = 0; j < centros.length; j++) {
          const r = centros[j];
          _q.setFromEuler(_e.set(0, 0, -c.giro)); if (r.z * centros[0].z < 0) { _q.setFromEuler(_e.set(0, 0, c.giro)).premultiply(_x90); }
          rodas.setMatrixAt(n * 4 + j, _w.compose(_v.set(r.x, r.y, r.z), _q, _um).premultiply(_m));
        }
        (n ? lataria.boundingSphere : lataria.boundingSphere.set(c.position, 4)).expandByPoint(c.position); lataria.boundingSphere.radius = Math.max(4, lataria.boundingSphere.radius);
        n++;
      }
      if (lataria) {
        lataria.visible = rodas.visible = n > 0;
        if (n) {
          lataria.count = n; rodas.count = n * 4; lataria.instanceMatrix.needsUpdate = rodas.instanceMatrix.needsUpdate = true;
          lataria.boundingSphere.radius += 3; rodas.boundingSphere.copy(lataria.boundingSphere);
          lataria.castShadow = dMin < SOMBRA_M && !atras(lataria.boundingSphere.center);
        }
      }
      /* as lanternas: as do caminhão (a traseira sempre, o farol na frente), só com a noite, o pisca-alerta do caminhão parado
         na pista (`c.alerta`, js/eventosvolante.js), que acende também de dia onde a lente some (js/lanternas.js), e as duas do
         cavalete em pé, que piscam também de dia (LANTERNA.DIA). A força de cada uma vai no ponto, e o material desenha com 1 */
      luzes.comecar();
      const alerta = setaAcesa(t), escala = luzes.o.material.uniforms.uEscala.value;
      for (let i = 0; i < N && lataria; i++) {
        const c = cena.carros[i], d = Math.hypot(c.position.x - olho.x, c.position.z - olho.z), k = c.alerta && alerta ? forcaDoAlerta(noite, escala, d) : 0;
        if (!c.on || d > NEVOA || (noite <= 0.02 && k <= 0.02)) continue;
        _f.set(1, 0, 0).applyQuaternion(c.quaternion);
        for (const l of lampadas) {
          if (noite > 0.02 && acesa(c.luzQuebrada, l.lado, l.tras)) luzes.por(_v.set(l.x, l.y, l.z).applyQuaternion(c.quaternion).add(c.position), l.sinal > 0 ? LANTERNA.FRENTE : LANTERNA.TRAS, noite, _f.x * l.sinal, _f.y * l.sinal, _f.z * l.sinal);
          if (k > 0.02) luzes.por(_v.set(l.xs, l.ys, l.z).applyQuaternion(c.quaternion).add(c.position), LANTERNA.SETA, k, _f.x * l.sinal, _f.y * l.sinal, _f.z * l.sinal);
        }
      }
      if (M.on && !M.quebrou && Math.hypot(M.x - olho.x, M.z - olho.z) < NEVOA) {
        /* as duas se alternam (escolha nossa, sem lastro): num quadro qualquer uma está acesa, e de dia a apagada some contra o asfalto claro */
        const fase = (t * LANTERNA.PISCA_HZ) % 1 < 0.5 ? 0 : 1, dM = Math.hypot(M.x - olho.x, M.z - olho.z);
        const forca = Math.max(noite, TABUA * luzes.o.material.uniforms.uEscala.value / Math.max(dM, 1) < DIA_PX ? LANTERNA.DIA : 0);
        if (forca > 0.02) PES_COM_LUZ.forEach((x, i) => { _v.set(x, 0.56 + 0.66, 0).applyQuaternion(M.q).add(_w0.set(M.x, M.y, M.z)); luzes.por(_v, LANTERNA.OBRA, (i === fase ? 1 : LANTERNA.APAGADA) * forca); });   // a luz no alto dos pés de fora (montarCavalete)
      }
      luzes.fechar(1);
      soltas.visible = ha;
      if (ha) { _cx.getBoundingSphere(soltas.boundingSphere); soltas.boundingSphere.radius += 2; soltas.castShadow = R2 < SOMBRA_M && !atras(soltas.boundingSphere.center); }

      const F = cena.fumaca, u = fumaca.material.uniforms;
      fumaca.visible = F.on && F.forca > 0.01 && Math.hypot(F.x - olho.x, F.z - olho.z) < NEVOA;
      if (fumaca.visible) { fumaca.position.set(F.x, F.y + 0.8, F.z); u.t.value = t % 1100; u.forca.value = F.forca; u.luz.value = luz; }
    },
  };
  soltas.visible = fumaca.visible = false;
  for (const b of ossos) if (b.parent === raiz) esconder(b);
  return api;
}

/* A VIDA E O CORPO DOS CAMINHÕES: a mesma regra de todo veículo (barra bala,
   queima, explode; js/veiculos.js) e um corpo de cannon para o carro do jogador
   bater. Existem só enquanto o comboio existe. */
export function criarFrota({ Veiculos, CANNON, world }) {
  return {
    por(i, c, sumiu) {
      const corpo = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC });
      corpo.addShape(new CANNON.Box(new CANNON.Vec3(2.7, 0.85, 1.05)), new CANNON.Vec3(0, 0.55, 0));
      corpo.userData = { category: 'rigid', sourceId: 'comboio', hardForVehicle: true };
      corpo.position.copy(c.position); corpo.quaternion.copy(c.quaternion); corpo.updateAABB();
      world.addBody(corpo);
      const it = Veiculos.acrescentar(`comboio${i}`, 'caminhao', c, { semMotor: false, remover: sumiu, restaurar() {} });
      it.corpo = corpo; it.antes = c.position.clone();
      return it;
    },
    tirar(it) { world.removeBody(it.corpo); Veiculos.retirar(it); },
    /* a pose do que está desenhado e a velocidade com que o próximo passo da física o leva */
    seguir(cena, dt) {
      for (const c of cena.carros) {
        if (!c.item) continue;
        const b = c.item.corpo;
        if (!c.on) { b.position.y = -5000; b.velocity.setZero(); continue; }
        const a = c.item.antes;
        if (dt > 0) b.velocity.set((c.position.x - a.x) / dt, (c.position.y - a.y) / dt, (c.position.z - a.z) / dt);
        a.copy(c.position); b.position.copy(c.position); b.quaternion.copy(c.quaternion); b.aabbNeedsUpdate = true;
      }
    },
  };
}
