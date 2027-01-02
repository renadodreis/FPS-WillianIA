//# allFunctionsCalledOnLoad
/* ================================================================
   LOTE DO CENÁRIO — em VR, muitas peças viram UM comando de desenho.

   No Quest quem falta é processador: cada comando custa ~0,027 ms (uniforms,
   troca de geometria, driver), duas vezes por quadro, uma por olho. O cenário
   eram ~250 comandos de peças pequenas: 13 do helicóptero, 15 do canhão, 28
   das atrações, 14 dos segredos, 12 rodas por carro esportivo...

   Aqui as peças de mesma família de material (MeshStandardMaterial opaco,
   mesma textura, mesmas bandeiras) são copiadas para uma geometria só, e o que
   é da PEÇA — matriz, cor, brilho próprio, rugosidade, metal — mora numa
   textura pequena que o vertex shader lê pelo atributo `aParte`. O desenho é um
   multi-draw: só entram as faixas das peças que estão no quadro, então o
   recorte por peça continua valendo e nada é desenhado a mais.

   A PEÇA ORIGINAL CONTINUA NA CENA, visível e com a matriz dela: quem lê a
   cena (oclusão da retícula, colisão, testes) vê o de sempre, e a animação
   segue escrevendo nela. Só a CAMADA (`layers`) muda, e é a camada que o
   renderizador testa. Todo quadro o lote copia o que mudou.

   Só vale dentro da sessão: fora de XR nenhuma peça muda de camada e nada aqui
   desenha. Mas MONTAR custa (23 MB de geometria, ~100 ms, na primeira imagem de
   quem punha o headset): com um headset à mão, o menu do monitor monta antes, aos
   poucos (`preparar`), com os lotes fora da cena até a sessão abrir.

   PEÇA QUE SAI DA CENA SAI DO LOTE. A caixa de quem morre nasce e some a partida
   inteira. O lote guardava a peça removida para sempre, e cada par novo abria
   mais um lote: 10 minutos eram +120 lotes e +240 peças presas, com uma volta por
   todas elas a cada quadro. Na coleta (a cada 10 s) o que saiu é esquecido,
   lote vazio é desfeito e lote pequeno se junta ao que chega da mesma família.
   ================================================================ */
import * as THREE from 'three';
import { noSeed } from './meshutils.js';
import { doCarro } from './luzassada.js';

export const CAMADA_NO_LOTE = 20;          // nenhuma câmera do jogo a liga
const MASCARA = 1 << CAMADA_NO_LOTE;
const TEXEIS = 8, POR_LINHA = 32;          // texels por peça; peças por linha da textura
const FLUTUANTES = TEXEIS * 4;
const MAX_VERTICES_PECA = 60000;
const VERTICES_POR_VEZ = 6000;             // ~1 ms de cópia no headset
const NOS_POR_QUADRO = 500;                // a coleta anda pela cena aos poucos: ~3 900 nós de uma vez são um soluço
const MENOR_NO_OLHO = 0.001;               // raio/distância: abaixo disso a peça tem < 3 px

const TEXTURAS = ['lightMap', 'aoMap', 'emissiveMap', 'bumpMap', 'normalMap', 'displacementMap',
  'roughnessMap', 'metalnessMap', 'alphaMap', 'envMap'];
const IGUAIS = ['side', 'shadowSide', 'flatShading', 'envMapIntensity', 'fog', 'toneMapped', 'dithering',
  'alphaTest', 'depthTest', 'depthWrite', 'colorWrite', 'blending', 'polygonOffset', 'polygonOffsetFactor',
  'polygonOffsetUnits', 'premultipliedAlpha', 'alphaHash', 'alphaToCoverage', 'stencilWrite'];

/* ---------------- shader: a peça sai da textura ---------------- */
const PARS = /* glsl */`
  attribute float aParte;
  uniform highp sampler2D batchingTexture;
  ivec2 _lugarDaParte() { int i = int(aParte + 0.5); return ivec2((i & ${POR_LINHA - 1}) * ${TEXEIS}, i / ${POR_LINHA}); }
  mat4 _matrizDaParte() {
    ivec2 p = _lugarDaParte();
    vec4 a = texelFetch(batchingTexture, p, 0), b = texelFetch(batchingTexture, p + ivec2(1, 0), 0),
         c = texelFetch(batchingTexture, p + ivec2(2, 0), 0);
    return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
  }`;
const FRAG_PARS = '#include <common>\n  flat varying vec4 vParteCor;\n  flat varying vec4 vParteLuz;';
/* o opaco leva também o vidro da peça (o 6º texel): o estrago trinca o vidro, e no lote o material é um para muitas peças */
const VIDRO_PARS = '\n  flat varying float vParteVidro;';
function comPartes(sh, comCor, translucido) {
  const vidro = comCor && !translucido;
  sh.vertexShader = sh.vertexShader
    .replace('#include <batching_pars_vertex>', PARS + (comCor
      ? '\n  flat varying vec4 vParteCor;\n  flat varying vec4 vParteLuz;' : '') + (vidro ? VIDRO_PARS : ''))
    .replace('#include <batching_vertex>', 'mat4 batchingMatrix = _matrizDaParte();' + (comCor ? `
      vParteCor = texelFetch(batchingTexture, _lugarDaParte() + ivec2(3, 0), 0);
      vParteLuz = texelFetch(batchingTexture, _lugarDaParte() + ivec2(4, 0), 0);` : '') + (vidro ? `
      vParteVidro = texelFetch(batchingTexture, _lugarDaParte() + ivec2(5, 0), 0).x;` : ''));
  if (!comCor) return;
  if (translucido) {
    /* névoa e fagulha no mesmo comando: a cor sai multiplicada pela opacidade e
       a mistura é UM, UM − alfa; com alfa ZERO a mesma conta vira soma, que é a
       mistura aditiva da fagulha */
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', FRAG_PARS)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vParteLuz.g > 0.5 && !gl_FrontFacing) discard;   // peça de um lado só
        diffuseColor *= vParteCor;`)
      .replace('#include <premultiplied_alpha_fragment>',
        '#include <premultiplied_alpha_fragment>\n  gl_FragColor.a *= 1.0 - vParteLuz.r;');
    return;
  }
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', FRAG_PARS + VIDRO_PARS)
    .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = vParteLuz.rgb;')
    .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vParteCor.rgb;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vParteCor.a;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vParteLuz.a;');
}

/* Uma malha que o three desenha por multi-draw. Não é a THREE.BatchedMesh: ela
   refaz a lista por OLHO e por cascata, com cópia de matriz por peça, e o
   processador pagaria em lista o que ganhou em comando. */
class MalhaDoLote extends THREE.Mesh {
  constructor(geo, mat, n, dados) {
    super(geo, mat);
    this.isBatchedMesh = true;
    this.frustumCulled = false;
    this._matricesTexture = dados;
    this._indirectTexture = null; this._colorsTexture = null; this.colorTexture = null;
    this._multiDrawInstances = null;
    this.vista = { i: new Int32Array(n), c: new Int32Array(n), n: 0 };
    this.sombra = { i: new Int32Array(n), c: new Int32Array(n), n: 0 };
    this.usar(this.vista);
  }
  usar(l) { this._multiDrawStarts = l.i; this._multiDrawCounts = l.c; this._multiDrawCount = l.n; }
}

export function createLoteCena({ scene, csmMat, emXR, fora = () => [] }) {
  const lotes = [];                          // { malha, partes, dados, tex }
  const jaVistos = new WeakSet();
  const chaves = new WeakMap();
  const frustum = new THREE.Frustum(), planosM = new THREE.Matrix4(), frustumSombra = new THREE.Frustum();
  let liberado = true;                       // QA: `debugLote(false)` volta às peças soltas, para o A/B
  let ligado = false, proximaColeta = 0, coletas = 0, assinaturaCsm = null;
  let ronda = null, aMontar = [];            // coleta em andamento; grupos à espera da vez
  let obra = null;                           // lote sendo montado antes da sessão, aos poucos

  /* material igual ao que o CSM entrega, sem retoque por cima: quem tem shader
     próprio (asfalto, pano, solo) fica de fora — a fusão apagaria o retoque */
  function tipoDeShader(m) {
    if (m.userData.lampadas) return 'puro';                   // o lote dos puros recebe a mesma luz e o mesmo barro (js/luzassada.js)
    if (m.userData.loteCsm) return 'csm';                     // o helicóptero (js/heli.js): o CSM e o estrago, que o lote já dá
    if (Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey')) return null;
    if (!Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) return 'puro';
    return String(m.onBeforeCompile) === assinaturaCsm ? 'csm' : null;
  }
  function chaveDoTranslucido(m) {
    if (!m.transparent || m.depthWrite || m.map || m.wireframe || !m.visible || m.premultipliedAlpha) return null;
    if (m.blending !== THREE.NormalBlending && m.blending !== THREE.AdditiveBlending) return null;
    if (tipoDeShader(m) !== 'puro' || TEXTURAS.some(t => m[t])) return null;
    // a mistura e o lado são da peça: névoa, fagulha e chama dividem a MESMA fila de longe para perto
    return `tran|${IGUAIS.filter(p => p !== 'blending' && p !== 'side').map(p => String(m[p])).join(',')}`;
  }
  function chaveDoMaterial(m) {
    if (m && m.type === 'MeshBasicMaterial') return chaveDoTranslucido(m);
    if (!m || m.type !== 'MeshStandardMaterial' || m.transparent || m.opacity < 1 || m.wireframe || !m.visible) return null;
    if (chaves.has(m)) return chaves.get(m);
    let k = tipoDeShader(m);
    if (k && TEXTURAS.some(t => m[t])) k = null;
    if (k && m.clippingPlanes && m.clippingPlanes.length) k = null;
    if (k) k += `|${m.map ? m.map.uuid : ''}|${IGUAIS.map(p => String(m[p])).join(',')}`;
    chaves.set(m, k);
    return k;
  }
  function serve(o) {
    const g = o.geometry;
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || Array.isArray(o.material)) return false;
    if (!g || g.isInstancedBufferGeometry || !g.attributes.position || !g.attributes.normal) return false;
    if (Object.keys(g.morphAttributes).length || g.drawRange.start || g.drawRange.count !== Infinity) return false;
    if (g.attributes.position.count > MAX_VERTICES_PECA || o.renderOrder || o.layers.mask !== 1) return false;
    if (o.customDepthMaterial || o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return false;
    return g.attributes.position.usage === THREE.StaticDrawUsage || !g.attributes.position.usage;
  }

  const naArvore = o => { while (o.parent) o = o.parent; return o === scene; };

  /* solta quem saiu da cena, desfaz o lote que esvaziou e o que ficou com mais
     buraco do que peça (as que restam voltam para a fila da coleta) */
  function recolher() {
    for (const l of lotes.slice()) {
      const n = l.partes.length;
      for (const p of l.partes) if (!p.fora && !naArvore(p.o)) { devolver(p); jaVistos.delete(p.o); }
      l.partes = l.partes.filter(p => !p.fora);
      if (l.partes.length < n && indicesVivos(l) * 2 < l.indices) desmontar(l);
    }
  }
  const indicesVivos = l => l.partes.reduce((s, p) => s + p.n, 0);
  /* devolve as peças que estavam nele; geometria e textura saem da placa. O
     material fica: é um por família e guarda o programa já compilado */
  function desmontar(l) {
    const objs = l.partes.map(p => { devolver(p); jaVistos.delete(p.o); return p.o; });
    raiz.remove(l.malha);
    l.malha.geometry.dispose(); l.tex.dispose();
    lotes.splice(lotes.indexOf(l), 1);
    return objs;
  }

  function coletar(nos) {
    if (!ronda) { recolher(); ronda = { pilha: [scene], grupos: new Map(), pular: new Set(fora()) }; coletas++; }
    const { pilha, grupos, pular } = ronda;
    while (pilha.length && nos-- > 0) {
      const o = pilha.pop();
      if (o.isCamera || o.isLOD || pular.has(o)) continue;
      if (!jaVistos.has(o) && serve(o)) {
        const k = chaveDoMaterial(o.material);
        if (k) {
          const ch = `${k}|${+o.receiveShadow}`;
          if (!grupos.has(ch)) grupos.set(ch, []);
          grupos.get(ch).push(o);
        }
      }
      for (let i = o.children.length - 1; i >= 0; i--) pilha.push(o.children[i]);   // mesma ordem de sempre
    }
    if (pilha.length) return;
    aMontar = [...grupos];
    ronda = null;
  }
  /* junta os que chegaram com os lotes da mesma família que não são muito
     maiores que eles: o número de lotes não cresce com o tempo de partida, e o
     lote grande do cenário nunca é refeito por causa de uma caixa */
  function* montarProximo() {
    const [ch, chegaram] = aMontar.shift();
    let objs = chegaram.filter(o => naArvore(o) && !jaVistos.has(o) && serve(o));
    if (!objs.length) return;
    let ni = objs.reduce((s, o) => s + (o.geometry.index || o.geometry.attributes.position).count, 0);
    for (const l of lotes.filter(l => l.chave === ch).sort((a, b) => a.indices - b.indices)) {
      if (l.indices > ni * 4) break;
      ni += indicesVivos(l);
      objs = desmontar(l).concat(objs);
    }
    if (objs.length > 1) yield* montar(ch, objs);   // uma peça sozinha já é um comando
  }

  function copiar(dst, attr, n, is, ini, normal = 1) {
    if (!attr) { dst.fill(normal, ini * is, (ini + n) * is); return; }
    const k = Math.min(is, attr.itemSize);
    if (attr.array instanceof Float32Array && !attr.isInterleavedBufferAttribute && k === is && attr.itemSize === is) {
      dst.set(attr.array.subarray(0, n * is), ini * is); return;
    }
    for (let i = 0; i < n; i++) for (let c = 0; c < is; c++) dst[(ini + i) * is + c] = c < k ? attr.getComponent(i, c) : 1;
  }

  /* UM material por família, para qualquer número de lotes: o que é da peça vem da
     textura do lote. Refazer um lote não compila nada e não registra nada no CSM. */
  const materiais = new Map();
  let materialDaSombra = null;
  function materialDa(id, chave, base, comCor, translucido) {
    if (!materialDaSombra) {
      materialDaSombra = new THREE.MeshDepthMaterial();
      materialDaSombra.onBeforeCompile = sh => comPartes(sh, false);
      materialDaSombra.customProgramCacheKey = () => 'loteCenaSombra';
    }
    if (!materiais.has(id)) {
      const mat = translucido
        ? new THREE.MeshBasicMaterial({ transparent: true, vertexColors: comCor })
        : new THREE.MeshStandardMaterial({ color: 0xffffff, map: base.map, vertexColors: comCor });
      for (const p of IGUAIS) mat[p] = base[p];
      if (translucido) { mat.blending = THREE.NormalBlending; mat.premultipliedAlpha = true; mat.side = THREE.DoubleSide; mat.forceSinglePass = true; }
      if (chave.startsWith('csm')) csmMat(mat);
      mat.userData.vidroDaPeca = true;   // o estrago (js/estrago.js) lê o vidro da peça, não do material
      const doCsm = mat.onBeforeCompile;
      mat.onBeforeCompile = function (sh, r) { doCsm.call(this, sh, r); comPartes(sh, true, translucido); if (!translucido) doCarro.call(this, sh); };
      mat.customProgramCacheKey = () => `loteCena|${chave.slice(0, 4)}`;
      materiais.set(id, mat);
    }
    return { mat: materiais.get(id), sombra: materialDaSombra };
  }

  const temCor = objs => objs.some(o => !!(o.material.vertexColors && o.geometry.attributes.color));
  /* para depois de cada punhado de vértices: quem chama decide se segue ou espera */
  function* montar(chave, objs) {
    let nv = 0, ni = 0;
    for (const o of objs) {
      const g = o.geometry;
      nv += g.attributes.position.count;
      ni += g.index ? g.index.count : g.attributes.position.count;
    }
    const translucido = chave.startsWith('tran');
    const base = objs[0].material, comMapa = !!base.map;
    const comCor = temCor(objs);
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), parte = new Float32Array(nv);
    const uv = comMapa ? new Float32Array(nv * 2) : null, cor = comCor ? new Float32Array(nv * 3) : null;
    const idx = new Uint32Array(ni);
    const altura = Math.ceil(objs.length / POR_LINHA);
    const dados = new Float32Array(TEXEIS * POR_LINHA * altura * 4);
    const partes = [];
    let v = 0, i0 = 0, p = -1, folego = VERTICES_POR_VEZ;
    for (const o of objs) {
      p++;
      const g = o.geometry, n = g.attributes.position.count;
      copiar(pos, g.attributes.position, n, 3, v);
      copiar(nor, g.attributes.normal, n, 3, v);
      if (uv) copiar(uv, g.attributes.uv, n, 2, v, 0);
      if (cor) copiar(cor, o.material.vertexColors ? g.attributes.color : null, n, 3, v);
      parte.fill(p, v, v + n);
      const c = g.index ? g.index.count : n;
      for (let k = 0; k < c; k++) idx[i0 + k] = v + (g.index ? g.index.getX(k) : k);
      // peça espelhada: o three troca a face por objeto; aqui troca-se a ordem dos vértices
      if (o.matrixWorld.determinant() < 0)
        for (let k = 0; k + 2 < c; k += 3) { const t = idx[i0 + k]; idx[i0 + k] = idx[i0 + k + 2]; idx[i0 + k + 2] = t; }
      if (!g.boundingSphere) g.computeBoundingSphere();
      const e = g.boundingSphere;
      partes.push({
        o, mat: o.material, geo: g, chave, d: p * FLUTUANTES, ini: i0 * 4, n: c,
        cx: e.center.x, cy: e.center.y, cz: e.center.z, r: e.radius,
        wx: 0, wy: 0, wz: 0, wr: 0, pronta: false, longe: 0, vis: false, fora: false, mascara: o.layers.mask,
      });
      jaVistos.add(o);
      v += n; i0 += c;
      if ((folego -= n + c) < 0) { folego = VERTICES_POR_VEZ; yield; }
    }
    noSeed(() => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (cor) geo.setAttribute('color', new THREE.BufferAttribute(cor, 3));
      geo.setAttribute('aParte', new THREE.BufferAttribute(parte, 1));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
      const { mat, sombra } = materialDa(`${chave}|${+comCor}`, chave, base, comCor, translucido);
      const tex = new THREE.DataTexture(dados, TEXEIS * POR_LINHA, altura, THREE.RGBAFormat, THREE.FloatType);
      tex.needsUpdate = true;
      const malha = new MalhaDoLote(geo, mat, partes.length, tex);
      malha.name = 'loteCena';
      malha.receiveShadow = objs[0].receiveShadow;
      malha.castShadow = objs.some(o => o.castShadow);   // `sincronizar` acerta a cada quadro; o aquecimento lê antes
      malha.customDepthMaterial = sombra;
      const lote = { malha, partes, dados, tex, chave, indices: ni, translucido, fila: [] };
      malha.onBeforeShadow = (r, o, cam, camSombra) => {
        planosM.multiplyMatrices(camSombra.projectionMatrix, camSombra.matrixWorldInverse);
        frustumSombra.setFromProjectionMatrix(planosM, camSombra.coordinateSystem, camSombra.reversedDepth);
        listar(lote, malha.sombra, frustumSombra, true);
        malha.usar(malha.sombra);
      };
      malha.onAfterShadow = () => malha.usar(malha.vista);
      malha.updateMatrixWorld(true);
      lotes.push(lote);
      if (ligado) raiz.add(malha);
    });
    if (ligado) for (const p of partes) p.o.layers.mask = MASCARA;
  }
  const deUmaVez = g => { while (!g.next().done); };

  /* a peça deixou de caber (ficou transparente, trocou de geometria): volta a
     se desenhar sozinha, e o lote a esquece */
  function devolver(p) { if (p.fora) return; p.fora = true; p.vis = false; p.o.layers.mask = p.mascara; }

  function naCena(o) {
    for (let n = o; n; n = n.parent) {
      if (n === scene) return true;
      if (!n.visible) return false;
    }
    return false;
  }

  const f = Math.fround;      // f32 da textura contra f64 da matriz: compara o que foi gravado
  function sincronizar(l) {
    const D = l.dados;
    let mudou = false, pai = null, paiNaCena = false, algumaVisivel = false, algumaSombra = false;
    for (const p of l.partes) {
      if (p.fora) continue;
      // peças irmãs vêm em seguida: a subida até a cena é uma por pai, não uma por peça
      if (p.o.parent !== pai) { pai = p.o.parent; paiNaCena = naCena(pai); }
      if (!paiNaCena || !p.o.visible) { p.vis = false; continue; }
      const m = p.o.material;
      if (m !== p.mat || p.o.geometry !== p.geo || !m.visible || m.transparent !== l.translucido ||
          (!l.translucido && m.opacity < 1)) {
        if (p.o.geometry !== p.geo || !p.chave.startsWith(chaveDoMaterial(m) || '?')) { devolver(p); continue; }
        p.mat = m;
      }
      p.vis = algumaVisivel = true;
      if (p.o.castShadow) algumaSombra = true;
      const e = p.o.matrixWorld.elements, d = p.d;
      if (!p.pronta || D[d + 3] !== f(e[12]) || D[d + 7] !== f(e[13]) || D[d + 11] !== f(e[14]) ||
          D[d] !== f(e[0]) || D[d + 4] !== f(e[1]) || D[d + 8] !== f(e[2]) ||
          D[d + 1] !== f(e[4]) || D[d + 5] !== f(e[5]) || D[d + 9] !== f(e[6]) ||
          D[d + 2] !== f(e[8]) || D[d + 6] !== f(e[9]) || D[d + 10] !== f(e[10])) {
        for (let k = 0; k < 3; k++) {
          D[d + k * 4] = e[k]; D[d + k * 4 + 1] = e[4 + k]; D[d + k * 4 + 2] = e[8 + k]; D[d + k * 4 + 3] = e[12 + k];
        }
        p.wx = e[0] * p.cx + e[4] * p.cy + e[8] * p.cz + e[12];
        p.wy = e[1] * p.cx + e[5] * p.cy + e[9] * p.cz + e[13];
        p.wz = e[2] * p.cx + e[6] * p.cy + e[10] * p.cz + e[14];
        p.wr = p.r * Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2],
          e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
        p.pronta = true; mudou = true;
      }
      const c = m.color, q = d + 12;
      if (l.translucido) {
        const soma = m.blending === THREE.AdditiveBlending ? 1 : 0, frente = m.side === THREE.FrontSide ? 1 : 0;
        if (D[q] !== f(c.r) || D[q + 1] !== f(c.g) || D[q + 2] !== f(c.b) || D[q + 3] !== f(m.opacity) || D[q + 4] !== soma || D[q + 5] !== frente) {
          D[q] = c.r; D[q + 1] = c.g; D[q + 2] = c.b; D[q + 3] = m.opacity; D[q + 4] = soma; D[q + 5] = frente;
          mudou = true;
        }
        continue;
      }
      const b = m.emissive, k = m.emissiveIntensity, vidro = m.userData.vidro ? 1 : 0;   // o vidro da peça: o estrago o trinca
      if (D[q] !== f(c.r) || D[q + 1] !== f(c.g) || D[q + 2] !== f(c.b) || D[q + 3] !== f(m.roughness) ||
          D[q + 4] !== f(b.r * k) || D[q + 5] !== f(b.g * k) || D[q + 6] !== f(b.b * k) || D[q + 7] !== f(m.metalness) || D[q + 8] !== vidro) {
        D[q] = c.r; D[q + 1] = c.g; D[q + 2] = c.b; D[q + 3] = m.roughness;
        D[q + 4] = b.r * k; D[q + 5] = b.g * k; D[q + 6] = b.b * k; D[q + 7] = m.metalness; D[q + 8] = vidro;
        mudou = true;
      }
    }
    if (mudou) l.tex.needsUpdate = true;
    l.malha.visible = algumaVisivel;
    l.malha.castShadow = algumaSombra;
  }

  /* faixas das peças dentro do recorte; vizinhas na geometria viram uma só */
  function listar(l, lista, fr, soSombra, ox = 0, oy = 0, oz = 0) {
    const pl = fr.planes, I = lista.i, C = lista.c;
    let n = 0, fim = -1;
    for (const p of l.partes) {
      if (!p.vis || (soSombra && !p.o.castShadow)) continue;
      let dentro = true;
      for (let k = 0; k < 6 && dentro; k++) {
        const q = pl[k], v = q.normal;
        dentro = v.x * p.wx + v.y * p.wy + v.z * p.wz + q.constant >= -p.wr;
      }
      if (!dentro) continue;
      if (!soSombra) {
        const dx = p.wx - ox, dy = p.wy - oy, dz = p.wz - oz;
        p.longe = dx * dx + dy * dy + dz * dz;
        if (p.wr * p.wr < MENOR_NO_OLHO * MENOR_NO_OLHO * p.longe) continue;
        if (l.translucido) { l.fila.push(p); continue; }
      }
      if (fim === p.ini) C[n - 1] += p.n;
      else { I[n] = p.ini; C[n] = p.n; n++; }
      fim = p.ini + p.n * 4;
    }
    if (l.translucido && !soSombra) {        // translúcido mistura: de longe para perto
      l.fila.sort((a, b) => b.longe - a.longe);
      for (const p of l.fila) { I[n] = p.ini; C[n] = p.n; n++; }
      // o lote entra na fila dos translúcidos do three pela peça mais perto
      if (n) { const p = l.fila[n - 1]; l.malha.geometry.boundingSphere.center.set(p.wx, p.wy, p.wz); }
      l.fila.length = 0;
    }
    lista.n = n;
  }

  function lerCsm() {
    if (!assinaturaCsm) noSeed(() => {
      const m = csmMat(new THREE.MeshStandardMaterial());
      assinaturaCsm = String(m.onBeforeCompile);
      if (csmMat.unregister) csmMat.unregister(m);
    });
  }
  const passouDaHora = agora => {
    if (!ronda && agora < proximaColeta) return false;
    proximaColeta = agora + (coletas < 4 ? 2500 : 10000);
    return true;
  };
  /* ANTES DA SESSÃO, no menu do monitor: coleta e monta no máximo `ms` por chamada.
     Devolve as malhas novas, para o aquecimento compilar e subir à placa. */
  function preparar(ms) {
    if (ligado || !liberado) return [];
    const agora = performance.now(), antes = lotes.length ? lotes[lotes.length - 1] : null;
    if (obra) { while (performance.now() - agora < ms) if (obra.next().done) { obra = null; break; } }
    else if (aMontar.length) obra = montarProximo();
    else if (passouDaHora(agora)) { lerCsm(); coletar(NOS_POR_QUADRO); }
    const novo = lotes[lotes.length - 1];
    return novo && novo !== antes ? [novo.malha] : [];
  }
  /* O QUE AINDA VAI NASCER (a nave do BR) forma família nova dentro da sessão, e o
     programa dela compilava no quadro. Devolve uma malha mínima por família de `raiz`:
     o material é o mesmo que o lote vai usar. */
  function familias(raizNova) {
    const g = noSeed(() => new THREE.Group()), grupos = new Map();
    lerCsm();
    raizNova.traverse(o => {
      const k = serve(o) && chaveDoMaterial(o.material);
      if (k) { const ch = `${k}|${+o.receiveShadow}`; grupos.set(ch, [...(grupos.get(ch) || []), o]); }
    });
    noSeed(() => {
      for (const [ch, objs] of grupos) {
        const comCor = temCor(objs), { mat, sombra } = materialDa(`${ch}|${+comCor}`, ch, objs[0].material, comCor, ch.startsWith('tran'));
        const geo = new THREE.BufferGeometry(), is = { position: 3, normal: 3, uv: 2, color: 3, aParte: 1 };
        for (const n in is) geo.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * is[n]), is[n]));
        geo.setIndex([0, 1, 2]);
        const tex = new THREE.DataTexture(new Float32Array(TEXEIS * POR_LINHA * 4), TEXEIS * POR_LINHA, 1, THREE.RGBAFormat, THREE.FloatType);
        tex.needsUpdate = true;
        const m = new MalhaDoLote(geo, mat, 1, tex);
        m.castShadow = objs.some(o => o.castShadow); m.receiveShadow = objs[0].receiveShadow; m.customDepthMaterial = sombra;
        g.add(m);
      }
    });
    return g;
  }
  function ligar() {
    ligado = true;
    lerCsm();
    if (obra) { deUmaVez(obra); obra = null; }
    for (const l of lotes) {
      if (l.malha.parent !== raiz) raiz.add(l.malha);
      l.malha.visible = true; l.malha.layers.mask = 1;
      for (const p of l.partes) if (!p.fora) p.o.layers.mask = MASCARA;
    }
    proximaColeta = 0;
  }
  function desligar() {
    ligado = false;
    for (const l of lotes) { l.malha.visible = false; l.malha.layers.mask = 0; for (const p of l.partes) p.o.layers.mask = p.mascara; }
  }

  /* O three chama `update(câmera)` de todo objeto `isLOD` no meio do
     `projectObject`: as matrizes do mundo já são as deste quadro e a câmera é a
     que envolve os DOIS olhos. Uma conta por quadro, em vez de uma por olho. */
  const raiz = noSeed(() => new THREE.Object3D());
  raiz.name = 'lotesDoCenario';
  raiz.isLOD = true;
  raiz.autoUpdate = true;
  raiz.update = camera => {
    if (!liberado || !emXR()) { if (ligado) desligar(); return; }
    if (!ligado) ligar();
    const agora = performance.now();
    if (passouDaHora(agora)) coletar(coletas ? NOS_POR_QUADRO : Infinity);   // modelo que chegou da rede depois
    // um lote por quadro; na entrada da sessão, todos: a primeira imagem já sai com eles
    for (let n = lotes.length ? 1 : aMontar.length; n > 0 && aMontar.length; n--) deUmaVez(montarProximo());
    planosM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(planosM, camera.coordinateSystem, camera.reversedDepth);
    const c = camera.matrixWorld.elements;
    for (const l of lotes) {
      sincronizar(l);
      listar(l, l.malha.vista, frustum, false, c[12], c[13], c[14]);
      l.malha.usar(l.malha.vista);
    }
  };
  scene.add(raiz);

  return {
    raiz, preparar, familias,
    debugLote(sim) { liberado = sim !== false; },
    get ligado() { return ligado; },
    /* QA: o que cada lote tem e quantas faixas entraram no último quadro */
    estado: () => lotes.map(l => ({ chave: l.chave, partes: l.partes.length, fora: l.partes.filter(p => p.fora).length,
      visiveis: l.partes.filter(p => p.vis).length, faixas: l.malha.vista.n,
      vertices: l.malha.geometry.attributes.position.count })),
    lotes,
  };
}
