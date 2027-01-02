//# allFunctionsCalledOnLoad
/* ================================================================
   O QUE QUEBRA — garrafa, copo, prato, abajur, lata, lata de tinta, caixa,
   cadeira, TV e monitor, vidro de geladeira e de freezer, espelho e janela.

   DE ONDE SAI. O dado é o de quem desenha: a peça de js/mobilia-cidade.js e
   js/mobilia-estrada.js leva um marcador (`quebra`) e js/structures.js anota,
   por malha de recheio, o primeiro vértice dela na fusão. As janelas são os
   vãos de js/paradas.js e da vitrine das lojas, e o vidro delas só existe aqui.
   Nada é copiado à mão: peça nova marcada já quebra.

   O QUE NÃO MUDA. Só quebra peça que não segura nada (solida false): o que se
   quebra nunca foi parede, e a bala, a visada dos inimigos, os bots e o
   servidor continuam vendo o mesmo mundo, antes e depois. Peça que mora dentro
   de um sólido que fica (a mercadoria da estante cheia, o que `firmarSoltas`
   fez segurar bala) fica inteira: tirá-la deixaria bala parando no ar. O vidro
   da janela também não segura nada, como o vão que sempre foi. Online cada
   aparelho quebra o que vê quebrar, e isso não decide tiro nenhum.

   COMO SE DESENHA. A peça inteira some da malha fundida pelos próprios
   vértices (a faixa dela vira um ponto), sem refazer a malha e sem programa
   novo. Os cacos, a lata que voa, a cadeira que tomba e a trinca do vidro são
   UMA InstancedMesh de caixas, reserva fixa, com física própria: gravidade,
   as caixas de parede perto de onde quebrou (chão, balcão, mesa, estante), o
   relevo, quique, atrito, a face que assenta e o sono. Sem corpo no cannon.
   A faísca e o líquido são as partículas de js/fx.js. Nenhuma luz do three.

   PARADO É ZERO: sem nada acordado o `update` só olha um número, e sem caco na
   cena a malha nem se desenha. O sorteio é próprio (uma LCG): o Math.random
   semeado do mundo não é tocado, nem no boot nem em jogo.
   ================================================================ */
import * as THREE from 'three';
import { comLampadas } from './luzassada.js';
import { origemDoEstilhaco } from './estilhaco.js';

/* ---------- os tipos ---------- */
export const TIPOS = Object.freeze({
  garrafa: { modo: 'estilhaca', cacos: 11, liquido: true },
  copo: { modo: 'estilhaca', cacos: 7 },
  prato: { modo: 'estilhaca', cacos: 6, louca: true },
  lampada: { modo: 'estilhaca', cacos: 9 },
  lata: { modo: 'solta', massa: 0.4, quique: 0.42 },
  tinta: { modo: 'solta', massa: 1.2, quique: 0.22, tinta: true },
  caixa: { modo: 'solta', massa: 1.5, quique: 0.15 },
  cadeira: { modo: 'solta', massa: 4, quique: 0.18, soForte: true },
  tv: { modo: 'tela' },
  vidro: { modo: 'vidro' },
  espelho: { modo: 'vidro' },
  janela: { modo: 'vidro' },
});
/* força do golpe: bala 1; a faca corta como bala; explosão e carro passam de 1 e desabam tudo */
export const CAUSA = Object.freeze({ bala: 1, faca: 1, corpo: 2, carro: 3, foguete: 3, explosao: 3 });
export const RESERVA = 640;            // instâncias (cacos, peças soltas e trincas), fixo
const CORPOS = 300, FILHOS = 5, LUGARES_EV = 64, CAIXAS_EV = 64, RAIO_EV = 3.5;
const G = 9.8, DORME_V2 = 0.03, DORME_S = 0.3, PISO_M = 0.25;
const ALCANCE_EXPLOSAO = { GRANADA: 6.5, BAZUCA: 7.5 };
const VIDRO_COR = 0.38;   // o canal mais forte da cor do caco de vidro, linear
const COR_VIDRO = 0xb9d7df, COR_ESPELHO = 0xcfe2e8, COR_TRINCA = 0xeaf4f6, TELA_MORTA = 0x0e1114;

/* O TAMANHO DO CACO: os `n` cacos somam a área do vidro da peça. Um terço da maior medida (o de antes) dava à garrafa
   cacos com metade do vidro dela, e a 3 m, na tela do celular (844 × 390), eles não se liam: 34 pixels cada, na mediana. A peça oca
   (garrafa, copo, lâmpada) é a casca da caixa, a 80 % (o cilindro dentro dela); a chapa (prato) é uma face só. A placa
   média sai com 0,85 × 0,675 do lado (os sorteios de `cacos`). E nenhum passa da metade da peça: o copo tem poucos cacos, e
   pela área cada um sairia do tamanho dele */
export function tamanhoDoCaco(w, h, d, n) {
  const [a, b, c] = [w, h, d].sort((x, y) => x - y), area = a < 0.03 ? b * c : 0.8 * 2 * (a * b + a * c + b * c);
  return Math.max(0.025, Math.min(0.5 * c, Math.sqrt(area / (0.85 * 0.675 * n))));
}

/* o sorteio do módulo: nunca o Math.random (ele é o contrato do mundo) */
function lcg(semente) { let s = semente >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
/* criar objeto do three gasta 4 números do sorteio no uuid: enquanto monta, o Math.random é o nosso */
const doModulo = lcg(0x5EC0DE);   // uma sequência só: com a semente de novo a cada chamada, os uuids saíam repetidos
function semSorteio(fn) {
  const R = Math.random; Math.random = doModulo;
  try { return fn(); } finally { Math.random = R; }
}

/* ---------- caixa × segmento: [entra, sai] ou null ---------- */
function slab(ox, oy, oz, dx, dy, dz, len, x0, x1, y0, y1, z0, z1) {
  let a = 0, b = len;
  for (let k = 0; k < 3; k++) {
    const o = k === 0 ? ox : k === 1 ? oy : oz, d = k === 0 ? dx : k === 1 ? dy : dz;
    const lo = k === 0 ? x0 : k === 1 ? y0 : z0, hi = k === 0 ? x1 : k === 1 ? y1 : z1;
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return -1; continue; }
    let t0 = (lo - o) / d, t1 = (hi - o) / d;
    if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
    if (t0 > a) a = t0;
    if (t1 < b) b = t1;
    if (a > b) return -1;
  }
  return a;
}

/* deps: { scene, Structures, csmMat, FX, SFX, groundAt, rayBlockedAt, camera } */
export function criarQuebraveis(deps) {
  const { scene, Structures, FX, SFX } = deps;
  const rnd = lcg(0xB07E1A);
  const r = (a, b) => a + (b - a) * rnd();
  const _c = new THREE.Color();

  /* ================= o registro ================= */
  const objs = [], lugares = [];
  const vidroMat = semSorteio(() => new THREE.MeshStandardMaterial({ color: 0x9cc4d0, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.25, depthWrite: false }));
  vidroMat.name = 'vidro-da-janela';
  const paredes = Structures.walls;
  const emCima = (o, w) => o.x1 - w.x0 > 0.004 && w.x1 - o.x0 > 0.004 && o.y1 - w.y0 > 0.004 && w.y1 - o.y0 > 0.004 && o.z1 - w.z0 > 0.004 && w.z1 - o.z0 > 0.004;
  const caixaDa = p => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, y0: p.y - p.h / 2, y1: p.y + p.h / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 });
  let descartados = 0;
  /* UM LUGAR: as peças marcadas de uma malha (e o vidro das janelas dela). `perto0`: as paredes que podem tocar o lugar
     (a lista toda, ou a que o morro já filtrou) */
  function registrar(q, perto0) {
    if (!q.malha) return null;
    q.malha.updateWorldMatrix(true, false);
    const m = q.malha.matrixWorld.elements, ox = m[12], oy = m[13], oz = m[14];
    const L = { malha: q.malha, nome: q.loja || q.nome || q.malha.name, objs: [], x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity,
      paredes: null, cacos: 0, trincas: 0, vidros: null };
    const porMarca = new Map();
    for (const f of q.pecas) {
      let o = porMarca.get(f.p.quebra);
      if (!o) {
        o = { tipo: f.p.quebra.tipo, lugar: L, geo: q.malha.geometry, faixas: [], x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity, estado: 0 };
        porMarca.set(f.p.quebra, o);
      }
      const b = caixaDa(f.p);
      o.faixas.push({ v0: f.v0, n: f.n, p: f.p, orig: null, morta: f.morta || null, ecos: f.ecos || null });
      o.x0 = Math.min(o.x0, b.x0); o.x1 = Math.max(o.x1, b.x1); o.y0 = Math.min(o.y0, b.y0); o.y1 = Math.max(o.y1, b.y1); o.z0 = Math.min(o.z0, b.z0); o.z1 = Math.max(o.z1, b.z1);
    }
    const vidros = q.vidros || [];
    for (const v of vidros) {
      const b = caixaDa(v);
      L.x0 = Math.min(L.x0, b.x0); L.x1 = Math.max(L.x1, b.x1); L.y0 = Math.min(L.y0, b.y0); L.y1 = Math.max(L.y1, b.y1); L.z0 = Math.min(L.z0, b.z0); L.z1 = Math.max(L.z1, b.z1);
    }
    for (const o of porMarca.values()) { L.x0 = Math.min(L.x0, o.x0); L.x1 = Math.max(L.x1, o.x1); L.y0 = Math.min(L.y0, o.y0); L.y1 = Math.max(L.y1, o.y1); L.z0 = Math.min(L.z0, o.z0); L.z1 = Math.max(L.z1, o.z1); }
    if (!(L.x0 < L.x1)) return null;
    // as paredes do lugar (com folga): onde o caco quica, e o que descarta quem mora dentro de um sólido
    const F = 1.5, perto = [];
    for (const w of perto0) if (!w.noBullet && w.x1 > L.x0 - F && w.x0 < L.x1 + F && w.z1 > L.z0 - F && w.z0 < L.z1 + F && w.y1 > L.y0 - F && w.y0 < L.y1 + F) perto.push(w);
    L.paredes = perto;
    for (const o of porMarca.values()) {
      if (perto.some(w => emCima(o, w))) { descartados++; continue; }
      if (!TIPOS[o.tipo]) continue;
      o.cx = (o.x0 + o.x1) / 2; o.cy = (o.y0 + o.y1) / 2; o.cz = (o.z0 + o.z1) / 2;
      L.objs.push(o); objs.push(o);
    }
    /* o vidro das janelas do lugar: uma malha filha do recheio (se desenha e some com ele) */
    if (vidros.length) {
      const geo = semSorteio(() => {
        const g = new THREE.BufferGeometry(), pos = [], nor = [], idx = [];
        const caixa = new THREE.BoxGeometry(1, 1, 1);
        const P = caixa.attributes.position, N = caixa.attributes.normal, I = caixa.index;
        vidros.forEach((v, k) => {
          const base = pos.length / 3;
          for (let i = 0; i < P.count; i++) { pos.push(P.getX(i) * v.w + v.x - ox, P.getY(i) * v.h + v.y - oy, P.getZ(i) * v.d + v.z - oz); nor.push(N.getX(i), N.getY(i), N.getZ(i)); }
          for (let i = 0; i < I.count; i++) idx.push(I.getX(i) + base);
          const b = caixaDa(v), o = { tipo: 'janela', lugar: L, geo: null, faixas: [{ v0: base, n: P.count, p: v, orig: null, morta: null, vidro: true }], estado: 0, ...b };
          o.cx = v.x; o.cy = v.y; o.cz = v.z; o.janela = k;
          L.objs.push(o); objs.push(o);
        });
        caixa.dispose();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setIndex(idx);
        g.computeBoundingSphere();
        return g;
      });
      const vm = semSorteio(() => new THREE.Mesh(geo, vidroMat));
      vm.name = 'vidros'; vm.castShadow = false; vm.receiveShadow = false; vm.renderOrder = 0;
      q.malha.add(vm); vm.updateMatrixWorld(true);
      L.vidros = vm;
      for (const o of L.objs) if (o.tipo === 'janela') o.geo = geo;
    }
    L.x0 -= 0.2; L.x1 += 0.2; L.y0 -= 0.2; L.y1 += 0.2; L.z0 -= 0.2; L.z1 += 0.2;
    lugares.push(L);
    return L;
  }
  /* o que volta no recomeço: as posições (e a cor e a pele da tela que se apaga) de cada faixa, guardadas uma vez, num
     bloco só por leva de objetos */
  function guardar(os) {
    let n = 0;
    for (const o of os) for (const f of o.faixas) n += f.n * 3;
    const bloco = new Float32Array(n);
    let k = 0;
    for (const o of os) for (const f of o.faixas) {
      bloco.set(o.geo.attributes.position.array.subarray(f.v0 * 3, (f.v0 + f.n) * 3), k); f.orig = bloco.subarray(k, k + f.n * 3); k += f.n * 3;
      if (f.p.tela || f.morta) for (const nome of ['color', 'aPele']) {
        const at = o.geo.attributes[nome];
        if (at) (f.origAtr || (f.origAtr = {}))[nome] = at.array.slice(f.v0 * at.itemSize, (f.v0 + f.n) * at.itemSize);
      }
      if (f.ecos) for (const e of f.ecos) for (const nome in e.morta) { const at = e.geo.attributes[nome]; if (at) (e.origAtr || (e.origAtr = {}))[nome] = at.array.slice(e.v0 * at.itemSize, (e.v0 + e.n) * at.itemSize); }
    }
  }
  for (const q of Structures.quebraveis || []) registrar(q, paredes);
  guardar(objs);

  /* ================= a malha dos cacos ================= */
  const malha = semSorteio(() => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.setAttribute('aBrilho', new THREE.InstancedBufferAttribute(new Float32Array(RESERVA), 1).setUsage(THREE.DynamicDrawUsage));
    const mat = deps.csmMat(new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.04 }));
    const antes = mat.onBeforeCompile, chave = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
    const por = (sh, onde, marca, texto) => { if (!sh[onde].includes(marca)) throw new Error('quebraveis: sem ' + marca); sh[onde] = sh[onde].replace(marca, marca + texto); };
    /* `aBrilho`: 0 fosco (madeira, lata, papelão), 1 vidro (liso e com reflexo), 2 trinca (clara, com brilho
       próprio, para a teia se ler contra a tela apagada e contra o fundo da janela).
       O CACO DE VIDRO é a cor que ATRAVESSA, não a tinta da garrafa: a tinta escura (0x7a4a1c) num caco fosco era uma
       lasca marrom no chão. Ela sobe até o canal mais forte valer VIDRO_COR e ganha saturação (o âmbar e o verde de garrafa, no mesmo tom),
       parte da luz direta passa (o caco não é parede) e a do céu entra pelos dois lados. O vidro se lê pelo BRILHO: cada
       caco tem uma faceta própria (a fração de `aBrilho` em volta de 1) e, quando ela espelha o alto do céu para o olho,
       acende. Com o olho andando, acendem outros, como caco no chão */
    mat.onBeforeCompile = function (sh, rr) {
      if (antes) antes.call(this, sh, rr);
      por(sh, 'vertexShader', '#include <common>', '\nattribute float aBrilho; varying float vBrilho;');
      por(sh, 'vertexShader', '#include <begin_vertex>', '\nvBrilho = aBrilho;');
      por(sh, 'fragmentShader', '#include <common>', '\nvarying float vBrilho;');
      por(sh, 'fragmentShader', '#include <color_fragment>', `\nbool vidroCaco = vBrilho > 0.5 && vBrilho < 1.5;
if ( vidroCaco ) diffuseColor.rgb = ${VIDRO_COR.toFixed(3)} * pow( diffuseColor.rgb / max( max( diffuseColor.r, diffuseColor.g ), max( diffuseColor.b, 0.02 ) ), vec3( 1.6 ) );`);
      por(sh, 'fragmentShader', '#include <roughnessmap_fragment>', '\nroughnessFactor = vidroCaco ? 0.06 : vBrilho > 0.5 ? 0.16 : roughnessFactor;');
      por(sh, 'fragmentShader', '#include <metalnessmap_fragment>', '\nmetalnessFactor = vidroCaco ? 0.0 : metalnessFactor;');
      por(sh, 'fragmentShader', '#include <lights_fragment_end>', `\nif ( vidroCaco ) {
	vec3 olho = normalize( vViewPosition ), cima = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), fase = vec3( 91.0, 57.0, 33.0 ) * ( vBrilho - 1.0 );
	vec3 faceta = normalize( normal + 0.9 * sin( fase ) );
	float ndv = abs( dot( faceta, olho ) ), ceu = dot( irradiance, vec3( 0.3333 ) );
	vec3 tinge = 0.3 + 0.7 * diffuseColor.rgb / ${VIDRO_COR.toFixed(3)};
	reflectedLight.directDiffuse *= 0.6;
	reflectedLight.indirectSpecular *= tinge;   // o reflexo do ambiente no rasante apagava a cor: a luz que volta do caco atravessou o vidro
	reflectedLight.indirectDiffuse += irradiance * diffuseColor.rgb * 0.5;
	reflectedLight.indirectSpecular += ( irradiance * ( 0.02 + 0.1 * pow( 1.0 - ndv, 4.0 ) ) + ceu * 2.5 * pow( max( dot( reflect( - olho, faceta ), cima ), 0.0 ), 12.0 ) ) * tinge;
}`);
      por(sh, 'fragmentShader', '#include <emissivemap_fragment>', '\ntotalEmissiveRadiance += diffuseColor.rgb * ( vBrilho > 1.5 ? 0.45 : 0.07 );');
      comLampadas(sh);
    };
    mat.customProgramCacheKey = () => `${chave()}|quebraveis`;
    const m = new THREE.InstancedMesh(geo, mat, RESERVA);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(RESERVA * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);
    m.instanceMatrix.array.fill(0);
    m.name = 'cacos'; m.count = 0; m.visible = false;
    m.castShadow = false; m.receiveShadow = true;
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
    return m;
  });
  scene.add(malha);
  const MAT = malha.instanceMatrix.array, COR = malha.instanceColor.array, BRILHO = malha.geometry.attributes.aBrilho.array;

  /* ---------- as vagas de instância ---------- */
  const livre = new Int16Array(RESERVA), usada = new Uint8Array(RESERVA);
  let nLivre = RESERVA, maior = -1;
  for (let i = 0; i < RESERVA; i++) livre[i] = RESERVA - 1 - i;
  function pegarVaga() { if (!nLivre) return -1; const s = livre[--nLivre]; usada[s] = 1; if (s > maior) maior = s; return s; }
  function soltarVaga(s) {
    if (s < 0 || !usada[s]) return;
    usada[s] = 0; livre[nLivre++] = s;
    for (let j = 0; j < 16; j++) MAT[s * 16 + j] = 0;
    sujo(s);
    while (maior >= 0 && !usada[maior]) maior--;
  }
  let sujoA = RESERVA, sujoB = -1, corSuja = false;
  const sujo = s => { if (s < sujoA) sujoA = s; if (s > sujoB) sujoB = s; };

  /* ---------- os corpos (cada caco é um; a lata e a cadeira também) ---------- */
  const P = new Float32Array(CORPOS * 3), V = new Float32Array(CORPOS * 3), Q = new Float32Array(CORPOS * 4), W = new Float32Array(CORPOS * 3), H = new Float32Array(CORPOS * 3);
  const QUIQUE = new Float32Array(CORPOS), PARADO = new Float32Array(CORPOS), NASCEU = new Float64Array(CORPOS);
  const CHAO = new Float32Array(CORPOS), CHAO_X = new Float32Array(CORPOS), CHAO_Z = new Float32Array(CORPOS);   // o piso debaixo de cada corpo, e onde foi perguntado
  const ESTADO = new Uint8Array(CORPOS);          // 0 livre, 1 acordado, 2 dormindo
  const EV = new Int16Array(CORPOS), LUG = new Int16Array(CORPOS), NF = new Uint8Array(CORPOS), FILHO = new Int16Array(CORPOS * FILHOS);
  const OFF = new Float32Array(RESERVA * 3), ESC = new Float32Array(RESERVA * 3);     // por vaga: onde fica no corpo, e o tamanho
  const acordados = new Int16Array(CORPOS);
  let nAcordados = 0, relogio = 0;
  const lugarDe = new Map(lugares.map((L, i) => [L, i]));

  /* O MORRO (js/faveladesenho.js): a malha dele fica pronta depois, em fatias, no menu ou já no jogo. Pronta, ele entra
     aos poucos, no update: primeiro as paredes que tocam o morro vão para uma grade de CEL m (até PAREDES_POR_QUADRO
     olhadas e POSTAS_POR_QUADRO postas por quadro), depois um lugar por quadro, cada um olhando só as paredes das casas da grade em que cai. De uma vez eram
     12 ms num quadro com a CPU 4× lenta, e olhando a lista toda, até 3,7 ms por lugar */
  const morro = Structures.favela && Structures.favela.desenho;
  const CEL = 8, PAREDES_POR_QUADRO = 400, POSTAS_POR_QUADRO = 600, FOLGA_M = 1.5;
  let filaMorro = null, lista = null, grade = null, selos = null, gx0 = 0, gz0 = 0, gnx = 0, gnz = 0, cursor = 0, selo = 0;   // a grade guarda o ÍNDICE da parede (marcar a parede mudaria a forma dela no V8)
  // índice numa CÓPIA da lista: a cidade que cai no meio do registro tira paredes da lista viva, e o índice guardado passava a ser de outra, ou de nenhuma
  const casa = (x, z) => Math.max(0, Math.min(gnx - 1, Math.floor((x - gx0) / CEL))) + gnx * Math.max(0, Math.min(gnz - 1, Math.floor((z - gz0) / CEL)));
  function paredesPerto(q) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const { p } of q.pecas) { x0 = Math.min(x0, p.x - p.w / 2); x1 = Math.max(x1, p.x + p.w / 2); z0 = Math.min(z0, p.z - p.d / 2); z1 = Math.max(z1, p.z + p.d / 2); }
    const out = [], a = casa(x0, z0), b = casa(x1, z1), ia = a % gnx, ib = b % gnx, ja = (a - ia) / gnx, jb = (b - ib) / gnx;
    selo++;
    for (let j = ja; j <= jb; j++) for (let i = ia; i <= ib; i++) for (const k of grade[i + j * gnx]) if (selos[k] !== selo) { selos[k] = selo; out.push(lista[k]); }
    return out;
  }
  function doMorro() {
    if (!filaMorro) {
      if (!morro || morro.falta || !morro.quebraveis) return;
      filaMorro = morro.quebraveis.slice();
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const q of filaMorro) for (const { p } of q.pecas) { x0 = Math.min(x0, p.x - p.w / 2); x1 = Math.max(x1, p.x + p.w / 2); z0 = Math.min(z0, p.z - p.d / 2); z1 = Math.max(z1, p.z + p.d / 2); }
      gx0 = x0 - 0.5 - FOLGA_M; gz0 = z0 - 0.5 - FOLGA_M; gnx = Math.max(1, Math.ceil((x1 + 0.5 + FOLGA_M - gx0) / CEL)); gnz = Math.max(1, Math.ceil((z1 + 0.5 + FOLGA_M - gz0) / CEL));
      grade = Array.from({ length: gnx * gnz }, () => []); lista = paredes.slice(); selos = new Uint32Array(lista.length);
      return;
    }
    if (cursor < lista.length) {
      const X1 = gx0 + gnx * CEL, Z1 = gz0 + gnz * CEL;
      let pos = 0;
      for (const fim = Math.min(lista.length, cursor + PAREDES_POR_QUADRO); cursor < fim && pos < POSTAS_POR_QUADRO; cursor++) {
        const w = lista[cursor];
        if (w.noBullet || w.x1 < gx0 - FOLGA_M || w.x0 > X1 + FOLGA_M || w.z1 < gz0 - FOLGA_M || w.z0 > Z1 + FOLGA_M) continue;
        const a = casa(w.x0 - FOLGA_M, w.z0 - FOLGA_M), b = casa(w.x1 + FOLGA_M, w.z1 + FOLGA_M), ia = a % gnx, ib = b % gnx, ja = (a - ia) / gnx, jb = (b - ib) / gnx;
        for (let j = ja; j <= jb; j++) for (let i = ia; i <= ib; i++) { grade[i + j * gnx].push(cursor); pos++; }
      }
      return;
    }
    while (filaMorro.length) {                              // um lugar por quadro (o que não tem nada não conta)
      const q = filaMorro.pop(), L = registrar(q, paredesPerto(q));
      if (L) { lugarDe.set(L, lugares.length - 1); guardar(L.objs); break; }
    }
    if (!filaMorro.length) {
      filaMorro = []; lista = grade = selos = null; morroPronto = true;
      if (lugares.length > inicioDoMorro) {
        MB = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
        for (let i = inicioDoMorro; i < lugares.length; i++) { const L = lugares[i]; MB.x0 = Math.min(MB.x0, L.x0); MB.x1 = Math.max(MB.x1, L.x1); MB.y0 = Math.min(MB.y0, L.y0); MB.y1 = Math.max(MB.y1, L.y1); MB.z0 = Math.min(MB.z0, L.z0); MB.z1 = Math.max(MB.z1, L.z1); }
        M0 = inicioDoMorro; M1 = lugares.length;
      }
    }
  }
  let morroPronto = !morro, M0 = -1, M1 = -1, MB = null;
  const inicioDoMorro = lugares.length;

  /* ---------- os lugares do golpe: as caixas de parede em volta, uma vez por quebra ---------- */
  const EVX = new Float32Array(LUGARES_EV * CAIXAS_EV * 6), EVN = new Uint8Array(LUGARES_EV), EVREF = new Uint16Array(LUGARES_EV), EVC = new Float32Array(LUGARES_EV * 2);
  const emVolta = deps.Structures && deps.Structures.paredesEmVolta;
  let evBase = 0, evN = 0, evY = 0;
  function juntar(w) {
    if (evN >= CAIXAS_EV || w.noBullet || w.y1 < evY - 4 || w.y0 > evY + 2.5) return;
    const k = evBase + evN * 6;
    EVX[k] = w.x0; EVX[k + 1] = w.x1; EVX[k + 2] = w.y0; EVX[k + 3] = w.y1; EVX[k + 4] = w.z0; EVX[k + 5] = w.z1;
    evN++;
  }
  function novoLugarDeGolpe(L, x, y, z) {
    let e = -1;
    for (let i = 0; i < LUGARES_EV; i++) if (!EVREF[i]) { e = i; break; }
    if (e < 0) {
      /* todas as regiões em uso (seis granadas são dezenas de golpes acordados ao mesmo tempo): divide a mais perto.
         Sem região o caco não tem parede nem móvel */
      let d = Infinity;
      for (let i = 0; i < LUGARES_EV; i++) { const di = Math.abs(EVC[i * 2] - x) + Math.abs(EVC[i * 2 + 1] - z); if (di < d) { d = di; e = i; } }
      return e;
    }
    const R = RAIO_EV;
    EVC[e * 2] = x; EVC[e * 2 + 1] = z;
    /* as caixas em volta: as que seguram o CORPO pela grade da lista de paredes (o móvel da sala ao lado também:
       só pela lista do lugar, a prateleira fora dela engolia o caco) e, do lugar, as lajes (`noCollide`: o piso da
       loja é uma), menos o vazado (`noBullet`, o guarda-corpo) */
    evBase = e * CAIXAS_EV * 6; evN = 0; evY = y;
    if (emVolta) emVolta(x - R, x + R, z - R, z + R, juntar);
    if (L) for (const w of L.paredes) if ((!emVolta || w.noCollide) && !(w.x1 < x - R || w.x0 > x + R || w.z1 < z - R || w.z0 > z + R)) juntar(w);
    EVN[e] = evN;
    return e;
  }

  function novoCorpo(ev, L) {
    let c = -1;
    for (let i = 0; i < CORPOS; i++) if (!ESTADO[i]) { c = i; break; }
    if (c < 0) {   // cheio: o que dorme há mais tempo sai
      let t = Infinity;
      for (let i = 0; i < CORPOS; i++) if (ESTADO[i] === 2 && NASCEU[i] < t) { t = NASCEU[i]; c = i; }
      if (c < 0) return -1;
      soltarCorpo(c);
    }
    ESTADO[c] = 1; NF[c] = 0; EV[c] = ev; LUG[c] = L ? lugarDe.get(L) : -1; PARADO[c] = 0; NASCEU[c] = relogio; CHAO_X[c] = NaN;
    if (ev >= 0) EVREF[ev]++;
    if (L) L.cacos++;
    acordados[nAcordados++] = c;
    return c;
  }
  function soltarCorpo(c) {
    if (!ESTADO[c]) return;
    for (let j = 0; j < NF[c]; j++) soltarVaga(FILHO[c * FILHOS + j]);
    NF[c] = 0;
    if (EV[c] >= 0) EVREF[EV[c]]--;
    if (LUG[c] >= 0) lugares[LUG[c]].cacos--;
    if (ESTADO[c] === 1) for (let i = 0; i < nAcordados; i++) if (acordados[i] === c) { acordados[i] = acordados[--nAcordados]; break; }
    ESTADO[c] = 0;
  }
  let corHex = -1, tom = 1;
  const _cf = new THREE.Color();
  function filho(c, ox, oy, oz, sx, sy, sz, cor, brilho) {
    if (NF[c] >= FILHOS) return -1;
    const s = pegarVaga();
    if (s < 0) return -1;
    FILHO[c * FILHOS + NF[c]++] = s;
    OFF[s * 3] = ox; OFF[s * 3 + 1] = oy; OFF[s * 3 + 2] = oz; ESC[s * 3] = sx; ESC[s * 3 + 1] = sy; ESC[s * 3 + 2] = sz;
    if (cor !== corHex) { corHex = cor; _cf.setHex(cor); }   // a conversão de cor (três potências) uma vez por peça, não por caco
    COR[s * 3] = _cf.r * tom; COR[s * 3 + 1] = _cf.g * tom; COR[s * 3 + 2] = _cf.b * tom;
    BRILHO[s] = brilho === 1 ? 1 + 0.9 * (((s * 0.6180339) % 1) - 0.5) : brilho;   // o vidro leva a faceta da vaga na fração (sem sorteio)
    corSuja = true;
    return s;
  }

  /* a matriz de cada filho: R·diag(s) e R·o + p, direto no vetor (nada alocado) */
  function escrever(c) {
    const i3 = c * 3, i4 = c * 4;
    const x = Q[i4], y = Q[i4 + 1], z = Q[i4 + 2], w = Q[i4 + 3];
    const r00 = 1 - 2 * (y * y + z * z), r01 = 2 * (x * y - z * w), r02 = 2 * (x * z + y * w);
    const r10 = 2 * (x * y + z * w), r11 = 1 - 2 * (x * x + z * z), r12 = 2 * (y * z - x * w);
    const r20 = 2 * (x * z - y * w), r21 = 2 * (y * z + x * w), r22 = 1 - 2 * (x * x + y * y);
    for (let j = 0; j < NF[c]; j++) {
      const s = FILHO[c * FILHOS + j], k = s * 16, ox = OFF[s * 3], oy = OFF[s * 3 + 1], oz = OFF[s * 3 + 2], sx = ESC[s * 3], sy = ESC[s * 3 + 1], sz = ESC[s * 3 + 2];
      MAT[k] = r00 * sx; MAT[k + 1] = r10 * sx; MAT[k + 2] = r20 * sx; MAT[k + 3] = 0;
      MAT[k + 4] = r01 * sy; MAT[k + 5] = r11 * sy; MAT[k + 6] = r21 * sy; MAT[k + 7] = 0;
      MAT[k + 8] = r02 * sz; MAT[k + 9] = r12 * sz; MAT[k + 10] = r22 * sz; MAT[k + 11] = 0;
      MAT[k + 12] = P[i3] + r00 * ox + r01 * oy + r02 * oz; MAT[k + 13] = P[i3 + 1] + r10 * ox + r11 * oy + r12 * oz; MAT[k + 14] = P[i3 + 2] + r20 * ox + r21 * oy + r22 * oz; MAT[k + 15] = 1;
      sujo(s);
    }
  }
  function girarAleatorio(c, forte) {
    const i = c * 4; let x = r(-1, 1), y = r(-1, 1), z = r(-1, 1), w = r(-1, 1) + (forte ? 0 : 3);
    const n = Math.hypot(x, y, z, w) || 1; Q[i] = x / n; Q[i + 1] = y / n; Q[i + 2] = z / n; Q[i + 3] = w / n;
  }

  /* ================= a física: um passo de um corpo ================= */
  /* Cada corpo é a caixa que envolve os filhos. Contra o chão e as caixas de parede do lugar ele é a caixa
     do mundo que o envolve (o apoio dele em cada eixo, pela rotação): empurra pelo eixo de menor entrada,
     devolve parte da velocidade e freia o resto. Apoiado e devagar, gira para a face mais perto do apoio
     (a lata deita, o caco fica chato no chão, a cadeira cai de costas), e dorme. */
  /* O PISO É DE CADA CORPO, não do golpe: um plano só, na altura do balcão em que a garrafa estava, segurava no ar o
     que caía da borda (43 de 300 cacos a 1 m do chão). Pergunta de novo a cada PISO_M andado, e ao encostar: dali
     para o lado o piso pode ser outro. O groundAt aceita piso até 0,65 acima de `y`; aqui, só até 5 cm */
  function medirPiso(c, y) {
    const x = P[c * 3], z = P[c * 3 + 2], g = deps.groundAt ? deps.groundAt(x, z, y - 0.6) : 0;
    CHAO[c] = Number.isFinite(g) ? g : y - 30; CHAO_X[c] = x; CHAO_Z[c] = z;
  }
  const andou = (c, m) => !(Math.abs(P[c * 3] - CHAO_X[c]) + Math.abs(P[c * 3 + 2] - CHAO_Z[c]) <= m);   // NaN (acabou de nascer) também
  function passo(c, dt) {
    const i3 = c * 3, i4 = c * 4;
    if (andou(c, PISO_M)) medirPiso(c, P[i3 + 1]);
    V[i3 + 1] -= G * dt;
    P[i3] += V[i3] * dt; P[i3 + 1] += V[i3 + 1] * dt; P[i3 + 2] += V[i3 + 2] * dt;
    // rotação: q += ½·dt·(ω ⊗ q)
    let qx = Q[i4], qy = Q[i4 + 1], qz = Q[i4 + 2], qw = Q[i4 + 3];
    const wx = W[i3], wy = W[i3 + 1], wz = W[i3 + 2], h = dt * 0.5;
    qx += h * (wx * qw + wy * qz - wz * qy); qy += h * (wy * qw + wz * qx - wx * qz); qz += h * (wz * qw + wx * qy - wy * qx); qw += h * (-wx * qx - wy * qy - wz * qz);
    let n = Math.hypot(qx, qy, qz, qw) || 1; qx /= n; qy /= n; qz /= n; qw /= n;
    const r00 = 1 - 2 * (qy * qy + qz * qz), r01 = 2 * (qx * qy - qz * qw), r02 = 2 * (qx * qz + qy * qw);
    const r10 = 2 * (qx * qy + qz * qw), r11 = 1 - 2 * (qx * qx + qz * qz), r12 = 2 * (qy * qz - qx * qw);
    const r20 = 2 * (qx * qz - qy * qw), r21 = 2 * (qy * qz + qx * qw), r22 = 1 - 2 * (qx * qx + qy * qy);
    const hx = H[i3], hy = H[i3 + 1], hz = H[i3 + 2];
    const ax = Math.abs(r00) * hx + Math.abs(r01) * hy + Math.abs(r02) * hz;
    const ay = Math.abs(r10) * hx + Math.abs(r11) * hy + Math.abs(r12) * hz;
    const az = Math.abs(r20) * hx + Math.abs(r21) * hy + Math.abs(r22) * hz;
    let apoio = -1;               // o eixo (0 x, 1 y, 2 z) e o sentido (+3 se negativo) do último contato
    const e = QUIQUE[c], ev = EV[c];
    const bater = (eixo, sinal, fundo) => {
      const k = i3 + eixo;
      P[k] += sinal * fundo;
      if (V[k] * sinal < 0) {
        const vn = -V[k] * sinal;
        if (vn > 2.2 && SFX && SFX.bounce) quique(c, vn);
        V[k] = vn > 0.5 ? sinal * vn * e : 0;   // abaixo de meio metro por segundo não quica: encosta (o limiar de restituição do Box2D)
        const t1 = eixo === 0 ? 1 : 0, t2 = eixo === 2 ? 1 : 2;   // freia o que corre na face
        V[i3 + t1] *= 0.55; V[i3 + t2] *= 0.55;
        W[i3] *= 0.6; W[i3 + 1] *= 0.6; W[i3 + 2] *= 0.6;
      }
      if (apoio !== 1) apoio = eixo + (sinal < 0 ? 3 : 0);   // o apoio de baixo manda: o caco no chão encostado na parede deita no chão
    };
    if (ev >= 0 && Math.abs(P[i3] - EVC[ev * 2]) + Math.abs(P[i3 + 2] - EVC[ev * 2 + 1]) > RAIO_EV - 0.6) {
      // saiu da região em que as caixas foram juntadas: junta de novo onde ele está (a caixa de lá ninguém tinha visto)
      const L = LUG[c] >= 0 ? lugares[LUG[c]] : null, novo = novoLugarDeGolpe(L, P[i3], P[i3 + 1], P[i3 + 2]);
      if (novo >= 0) { EVREF[ev]--; EVREF[novo]++; EV[c] = novo; }
    }
    if (P[i3 + 1] - ay < CHAO[c]) {
      if (andou(c, 0.02)) medirPiso(c, Math.max(P[i3 + 1], CHAO[c]));
      if (P[i3 + 1] - ay < CHAO[c]) bater(1, 1, CHAO[c] - (P[i3 + 1] - ay));
    }
    let beiraX = 0, beiraZ = 0, firme = false;
    if (EV[c] >= 0) {
      const ev = EV[c];
      const base = ev * CAIXAS_EV * 6;
      for (let b = 0, fim = EVN[ev]; b < fim; b++) {
        const k = base + b * 6;
        const px0 = P[i3] + ax - EVX[k], px1 = EVX[k + 1] - (P[i3] - ax);
        if (px0 <= 0 || px1 <= 0) continue;
        const py0 = P[i3 + 1] + ay - EVX[k + 2], py1 = EVX[k + 3] - (P[i3 + 1] - ay);
        if (py0 <= 0 || py1 <= 0) continue;
        const pz0 = P[i3 + 2] + az - EVX[k + 4], pz1 = EVX[k + 5] - (P[i3 + 2] - az);
        if (pz0 <= 0 || pz1 <= 0) continue;
        // o eixo de menor entrada; em cima, a preferência é pousar
        let m = py1 * 0.7, eixo = 1, s = 1;
        if (py0 < m) { m = py0; s = -1; }
        if (px0 < m) { m = px0; eixo = 0; s = -1; }
        if (px1 < m) { m = px1; eixo = 0; s = 1; }
        if (pz0 < m) { m = pz0; eixo = 2; s = -1; }
        if (pz1 < m) { m = pz1; eixo = 2; s = 1; }
        bater(eixo, s, eixo === 1 && s > 0 ? py1 : m);
        if (eixo === 1 && s > 0) {   // em cima da caixa: com o centro para fora da borda dela, ou apoiado de verdade?
          const bx = Math.max(0, P[i3] - EVX[k + 1]) - Math.max(0, EVX[k] - P[i3]), bz = Math.max(0, P[i3 + 2] - EVX[k + 5]) - Math.max(0, EVX[k + 4] - P[i3 + 2]);
          if (bx || bz) { beiraX += bx; beiraZ += bz; } else firme = true;
        }
      }
    }
    /* na beira do balcão ou do peitoril, com o peso para fora, escorrega e cai (num vão entre duas caixas as duas
       bordas se anulam, e ele fica) */
    const beira = Math.hypot(beiraX, beiraZ);
    if (!firme && beira > 1e-3 && P[i3 + 1] - ay > CHAO[c] + 0.08) {
      const v = 0.7 / beira; V[i3] = beiraX * v; V[i3 + 2] = beiraZ * v; PARADO[c] = 0; apoio = -1;
    }
    if (apoio === 1) {
      // só o apoio de BAIXO assenta: encostado de lado, o caco girava para a parede num passo e para o chão no
      // seguinte, e não dormia (29 cacos acordados 5 s depois de seis granadas na barbearia)
      // girar para a face mais perto do apoio: o eixo local mais paralelo à normal vai para ela
      const eixo = apoio % 3, s = apoio >= 3 ? -1 : 1;
      const cx = eixo === 0 ? r00 : eixo === 1 ? r10 : r20, cy = eixo === 0 ? r01 : eixo === 1 ? r11 : r21, cz = eixo === 0 ? r02 : eixo === 1 ? r12 : r22;
      let lx, ly, lz;   // a coluna de R (eixo local no mundo) mais alinhada com a normal
      let A = Math.abs(cx), B = Math.abs(cy), C = Math.abs(cz);
      // chapa (o caco de vidro) não para em pé na quina: a face larga é a que assenta
      const fina = Math.min(hx, hy, hz), meio = hx + hy + hz - fina - Math.max(hx, hy, hz);
      if (fina < 0.35 * meio) { if (fina === hz) { A = 0; B = 0; C = 1; } else if (fina === hy) { A = 0; B = 1; C = 0; } else { A = 1; B = 0; C = 0; } }
      if (A >= B && A >= C) { lx = r00; ly = r10; lz = r20; if (cx * s < 0) { lx = -lx; ly = -ly; lz = -lz; } }
      else if (B >= C) { lx = r01; ly = r11; lz = r21; if (cy * s < 0) { lx = -lx; ly = -ly; lz = -lz; } }
      else { lx = r02; ly = r12; lz = r22; if (cz * s < 0) { lx = -lx; ly = -ly; lz = -lz; } }
      const nx = eixo === 0 ? s : 0, ny = eixo === 1 ? s : 0, nz = eixo === 2 ? s : 0;
      // eixo de giro = l × n, pequeno passo do ângulo
      const gx = ly * nz - lz * ny, gy = lz * nx - lx * nz, gz = lx * ny - ly * nx, sen = Math.hypot(gx, gy, gz);
      const v2 = V[i3] * V[i3] + V[i3 + 1] * V[i3 + 1] + V[i3 + 2] * V[i3 + 2];
      if (sen > 1e-4 && v2 < 4) {
        const ang = Math.asin(Math.min(1, sen)) * Math.min(1, 9 * dt), sh = Math.sin(ang / 2) / sen, ch = Math.cos(ang / 2);
        const dx = gx * sh, dy = gy * sh, dz = gz * sh;   // dq ⊗ q
        const nqx = ch * qx + dx * qw + dy * qz - dz * qy, nqy = ch * qy + dy * qw + dz * qx - dx * qz, nqz = ch * qz + dz * qw + dx * qy - dy * qx, nqw = ch * qw - dx * qx - dy * qy - dz * qz;
        qx = nqx; qy = nqy; qz = nqz; qw = nqw; n = Math.hypot(qx, qy, qz, qw) || 1; qx /= n; qy /= n; qz /= n; qw /= n;
      }
      const f = Math.exp(-7 * dt);
      W[i3] *= f; W[i3 + 1] *= f; W[i3 + 2] *= f;
      if (apoio === 1) { const g = Math.exp(-5 * dt); V[i3] *= g; V[i3 + 2] *= g; }
      const w2 = W[i3] * W[i3] + W[i3 + 1] * W[i3 + 1] + W[i3 + 2] * W[i3 + 2];
      if (v2 < DORME_V2 && w2 < 0.5 && sen < 0.2) PARADO[c] += dt; else PARADO[c] = 0;   // a 11° do apoio já está deitado
    } else if (V[i3] * V[i3] + V[i3 + 1] * V[i3 + 1] + V[i3 + 2] * V[i3 + 2] > DORME_V2) PARADO[c] = 0;   // um quadro no ar, parado, não acorda
    Q[i4] = qx; Q[i4 + 1] = qy; Q[i4 + 2] = qz; Q[i4 + 3] = qw;
  }
  let ultimoQuique = -1;
  function quique(c, v) { if (relogio - ultimoQuique < 0.07 || H[c * 3] + H[c * 3 + 1] + H[c * 3 + 2] < 0.08) return; ultimoQuique = relogio; _pq.set(P[c * 3], P[c * 3 + 1], P[c * 3 + 2]); SFX.bounce(_pq, Math.min(v, 8)); }
  const _pq = new THREE.Vector3();

  /* ================= o que acontece no golpe ================= */
  const _a = new THREE.Vector3();
  /* corpo novo: centro, meia caixa, velocidade e giro; o resto é `filho` */
  function corpo(ev, L, x, y, z, hx, hy, hz, vx, vy, vz, quique) {
    const c = novoCorpo(ev, L);
    if (c < 0) return -1;
    const i = c * 3;
    P[i] = x; P[i + 1] = y; P[i + 2] = z; V[i] = vx; V[i + 1] = vy; V[i + 2] = vz;
    H[i] = hx; H[i + 1] = hy; H[i + 2] = hz; QUIQUE[c] = quique;
    Q[c * 4] = 0; Q[c * 4 + 1] = 0; Q[c * 4 + 2] = 0; Q[c * 4 + 3] = 1;
    W[i] = 0; W[i + 1] = 0; W[i + 2] = 0;
    return c;
  }

  /* cacos de vidro (ou louça) num volume: `n` plaquinhas do tamanho `t`, empurradas pelo golpe */
  function cacos(ev, L, o, n, tam, cor, brilho, dx, dy, dz, forca, px, py, pz) {
    const w = o.x1 - o.x0, hh = o.y1 - o.y0, d = o.z1 - o.z0;
    for (let i = 0; i < n; i++) {
      const x = o.x0 + w * rnd(), y = o.y0 + hh * rnd(), z = o.z0 + d * rnd();
      const a = tam * r(0.45, 1.25), b = tam * r(0.35, 1), e = Math.max(0.004, tam * 0.12);
      const ox = x - px, oy = y - py, oz = z - pz, dist = Math.hypot(ox, oy, oz) || 1;
      const sai = r(0.5, 1.6) / dist * Math.min(dist, 0.3);
      const c = corpo(ev, L, x, y, z, a / 2, b / 2, e / 2,
        dx * forca * r(0.5, 1.2) + ox / dist * sai + r(-0.4, 0.4), dy * forca * r(0.5, 1.2) + oy / dist * sai + r(0.3, 1.6), dz * forca * r(0.5, 1.2) + oz / dist * sai + r(-0.4, 0.4), 0.22);
      if (c < 0) return;
      girarAleatorio(c, true);
      W[c * 3] = r(-18, 18); W[c * 3 + 1] = r(-18, 18); W[c * 3 + 2] = r(-18, 18);
      tom = r(0.88, 1.12);   // um tom a mais ou a menos
      filho(c, 0, 0, 0, a, b, e, cor, brilho);
      tom = 1;
      escrever(c);
    }
  }

  /* a teia da trinca: riscos no plano da peça, do ponto do golpe até perto da borda */
  function trincar(o, f, px, py, pz) {
    const p = f.p, ext = [p.w, p.h, p.d], fino = ext[0] <= ext[1] && ext[0] <= ext[2] ? 0 : ext[1] <= ext[2] ? 1 : 2;
    const u = fino === 0 ? 2 : 0, v = fino === 1 ? 2 : 1;
    const centro = [p.x, p.y, p.z], ponto = [px, py, pz];
    const meiaU = ext[u] / 2, meiaV = ext[v] / 2;
    const cu = Math.max(-meiaU + 0.02, Math.min(meiaU - 0.02, ponto[u] - centro[u])), cv = Math.max(-meiaV + 0.02, Math.min(meiaV - 0.02, ponto[v] - centro[v]));
    const tam = Math.min(0.75, Math.max(ext[u], ext[v]) * 0.55), esp = ext[fino] + 0.004, raios = 8 + (rnd() * 3 | 0);
    if (!o.trincas) o.trincas = [];
    const risco = (u0, v0, u1, v1, larg) => {
      const s = pegarVaga();
      if (s < 0) return;
      o.trincas.push(s);
      o.lugar.trincas++;
      const du = u1 - u0, dv = v1 - v0, L = Math.hypot(du, dv) || 1e-3;
      const X = [0, 0, 0], Z = [0, 0, 0], C = [centro[0], centro[1], centro[2]];
      X[u] = du / L; X[v] = dv / L; Z[fino] = 1;
      const Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]];   // Z × X: base direita, a caixa não vira do avesso
      C[u] += (u0 + u1) / 2; C[v] += (v0 + v1) / 2;
      const k = s * 16;
      MAT[k] = X[0] * L; MAT[k + 1] = X[1] * L; MAT[k + 2] = X[2] * L; MAT[k + 3] = 0;
      MAT[k + 4] = Y[0] * larg; MAT[k + 5] = Y[1] * larg; MAT[k + 6] = Y[2] * larg; MAT[k + 7] = 0;
      MAT[k + 8] = Z[0] * esp; MAT[k + 9] = Z[1] * esp; MAT[k + 10] = Z[2] * esp; MAT[k + 11] = 0;
      MAT[k + 12] = C[0]; MAT[k + 13] = C[1]; MAT[k + 14] = C[2]; MAT[k + 15] = 1;
      _c.setHex(COR_TRINCA); COR[s * 3] = _c.r; COR[s * 3 + 1] = _c.g; COR[s * 3 + 2] = _c.b; BRILHO[s] = 2;
      corSuja = true; sujo(s);
    };
    const a0 = rnd() * Math.PI * 2, pontas = [];
    for (let i = 0; i < raios; i++) {
      const a = a0 + (i + r(-0.3, 0.3)) * Math.PI * 2 / raios, cu1 = Math.cos(a), sv1 = Math.sin(a);
      // até a borda: o risco não passa do vidro
      const lim = Math.min(cu1 > 0 ? (meiaU - cu) / cu1 : cu1 < 0 ? (-meiaU - cu) / cu1 : Infinity, sv1 > 0 ? (meiaV - cv) / sv1 : sv1 < 0 ? (-meiaV - cv) / sv1 : Infinity);
      const L = Math.min(lim - 0.005, tam * r(0.45, 1));
      if (L < 0.02) continue;
      // em dois trechos, com uma dobra: risco reto demais parece fio
      const m = L * r(0.35, 0.6), dob = r(-0.22, 0.22), mu = cu + Math.cos(a + dob) * m, mv = cv + Math.sin(a + dob) * m;
      risco(cu, cv, mu, mv, 0.006); risco(mu, mv, cu + cu1 * L, cv + sv1 * L, 0.004);
      pontas.push([cu + Math.cos(a) * m * 0.55, cv + Math.sin(a) * m * 0.55]);
    }
    for (let i = 0; i < pontas.length; i++) { const A = pontas[i], B = pontas[(i + 1) % pontas.length]; if (rnd() < 0.75) risco(A[0], A[1], B[0], B[1], 0.004); }
  }
  function tirarTrincas(o) {
    if (!o.trincas) return;
    for (const s of o.trincas) soltarVaga(s);
    o.lugar.trincas -= o.trincas.length;
    o.trincas.length = 0;
  }

  /* a faixa vira um ponto (some), ou volta ao que era. A faixa `morta` (o vidro pintado na parede do morro) não some:
     apaga, e a parede atrás dela continua lá */
  function esconder(o, soVidro) {
    const attr = o.geo.attributes.position, a = attr.array;
    for (const f of o.faixas) {
      if (soVidro && !f.p.vidro && !f.vidro) continue;
      if (f.morta) { matar(o.geo, f); continue; }
      const k0 = f.v0 * 3;
      for (let i = 1; i < f.n; i++) { a[k0 + i * 3] = a[k0]; a[k0 + i * 3 + 1] = a[k0 + 1]; a[k0 + i * 3 + 2] = a[k0 + 2]; }
      attr.addUpdateRange(k0, f.n * 3);
    }
    attr.needsUpdate = true;
  }
  /* `morta`: o que cada atributo vira, componente a componente (null fica como está), no formato da malha dela; `ecos`, o
     mesmo noutra malha (o halo da janela acesa) */
  function matar(geo, f) {
    if (f.ecos) for (const e of f.ecos) matar(e.geo, e);
    for (const nome in f.morta) {
      const at = geo.attributes[nome], v = f.morta[nome];
      if (!at) continue;
      const k = at.itemSize, arr = at.array;
      for (let i = 0; i < f.n; i++) for (let c = 0; c < v.length; c++) if (v[c] !== null) arr[(f.v0 + i) * k + c] = v[c];
      at.addUpdateRange(f.v0 * k, f.n * k); at.needsUpdate = true;
    }
  }
  function apagarTela(o) {
    const attr = o.geo.attributes.color;
    if (!attr) return;
    _c.setHex(TELA_MORTA);
    for (const f of o.faixas) {
      if (!f.p.tela) continue;
      if (f.morta) { matar(o.geo, f); continue; }
      for (let i = 0; i < f.n; i++) { const k = (f.v0 + i) * attr.itemSize; attr.array[k] = _c.r; attr.array[k + 1] = _c.g; attr.array[k + 2] = _c.b; }
      attr.addUpdateRange(f.v0 * attr.itemSize, f.n * attr.itemSize);
    }
    attr.needsUpdate = true;
  }
  function restaurar(o) {
    const attr = o.geo.attributes.position;
    for (const f of o.faixas) {
      attr.array.set(f.orig, f.v0 * 3); attr.addUpdateRange(f.v0 * 3, f.n * 3);
      for (const [geo, q] of f.ecos ? [[o.geo, f], ...f.ecos.map(e => [e.geo, e])] : [[o.geo, f]]) if (q.origAtr) for (const nome in q.origAtr) { const at = geo.attributes[nome]; at.array.set(q.origAtr[nome], q.v0 * at.itemSize); at.addUpdateRange(q.v0 * at.itemSize, q.n * at.itemSize); at.needsUpdate = true; }
    }
    attr.needsUpdate = true;
    tirarTrincas(o);
    o.estado = 0;
  }

  /* as faíscas da TV: agora e mais duas, no relógio do jogo */
  const FAISCAS = 8, FX_T = new Float64Array(FAISCAS), FX_P = new Float32Array(FAISCAS * 3), FX_N = new Uint8Array(FAISCAS);
  const _v = new THREE.Vector3(), _w = new THREE.Vector3();
  function faiscas(x, y, z, n) {
    if (!FX) return;
    _w.set(x, y, z);
    for (let i = 0; i < n; i++) {
      _v.set(r(-1.6, 1.6), r(0.4, 2.8), r(-1.6, 1.6));
      FX.spawnParticle(_w, _v, i % 3 ? 0xfff0c2 : 0xbfe4ff, r(0.025, 0.05), r(0.25, 0.55), 9, true);
    }
  }
  function agendarFaiscas(x, y, z) {
    for (let i = 0, t = 0.25; i < FAISCAS && t < 1.6; i++) if (!FX_N[i]) { FX_T[i] = relogio + t; FX_P[i * 3] = x; FX_P[i * 3 + 1] = y; FX_P[i * 3 + 2] = z; FX_N[i] = 3 + (rnd() * 4 | 0); t += r(0.3, 0.7); }
  }

  /* o som: dois por 0,12 s no máximo. Uma granada no bar quebra 14 coisas no mesmo quadro, e cada som é uma
     dúzia de nós de áudio (medido: criá-los era a metade do custo do quadro da explosão); o ouvido não separa mais que isso */
  let somT = -1, somN = 0;
  const som = (o, x, y, z, grande) => {
    if (!SFX || !SFX.quebra) return;
    if (relogio - somT > 0.12) { somT = relogio; somN = 0; }
    if (somN++ >= 2) return;
    _a.set(x, y, z); SFX.quebra(_a, o.tipo, grande);
  };

  /* O GOLPE num objeto: ponto (px, py, pz), rumo (dx, dy, dz) já unitário, `causa` de CAUSA */
  function golpear(o, px, py, pz, dx, dy, dz, causa, forca = 1) {
    if (o.estado === 2) return false;
    const T = TIPOS[o.tipo], F = CAUSA[causa] || 1;
    if (T.soForte && F < 2) return false;
    const L = o.lugar;
    if (T.modo === 'tela') {
      const ev = novoLugarDeGolpe(L, px, py, pz);
      o.estado = 2;
      apagarTela(o);
      const tela = o.faixas.find(f => f.p.tela);
      if (tela) trincar(o, tela, px, py, pz);
      faiscas(px, py, pz, 12); agendarFaiscas(px, py, pz);
      cacos(ev, L, { x0: px - 0.05, x1: px + 0.05, y0: py - 0.05, y1: py + 0.05, z0: pz - 0.05, z1: pz + 0.05 }, 5, 0.03, COR_VIDRO, 1, -dx, -dy, -dz, 0.8, px, py, pz);
      som(o, px, py, pz, false);
      return true;
    }
    if (T.modo === 'vidro') {
      const vid = o.faixas.find(f => f.p.vidro || f.vidro) || o.faixas[0], p = vid.p;
      const area = Math.max(p.w * p.h, p.w * p.d, p.h * p.d);   // a face grande da chapa
      if (o.estado === 0 && F < 2 && area > 0.12) {   // o primeiro tiro trinca; o segundo derruba
        o.estado = 1;
        trincar(o, vid, px, py, pz);
        som(o, px, py, pz, false);
        return true;
      }
      o.estado = 2;
      tirarTrincas(o);
      esconder(o, true);
      const ev = novoLugarDeGolpe(L, px, py, pz), n = Math.max(8, Math.min(64, Math.round(area * 26))), tam = Math.sqrt(area / n) * 0.75;
      /* o vidro pintado na parede (o morro) não tem o outro lado: os cacos nascem 5 cm para fora dela e caem para fora */
      const nv = p.normal, fx = nv ? nv[0] : dx, fy = nv ? nv[1] : dy, fz = nv ? nv[2] : dz, sx = nv ? nv[0] * 0.05 : 0, sz = nv ? nv[2] * 0.05 : 0, s12 = nv ? 0.17 : 0;
      const caixa = { x0: p.x - p.w / 2 + sx, x1: p.x + p.w / 2 + sx, y0: p.y - p.h / 2, y1: p.y + p.h / 2, z0: p.z - p.d / 2 + sz, z1: p.z + p.d / 2 + sz };
      const cor = o.tipo === 'espelho' ? COR_ESPELHO : COR_VIDRO, empurra = F >= 3 ? 4 * forca : 0.9;
      cacos(ev, L, caixa, n, tam, cor, 1, fx, fy, fz, empurra, px, py, pz);
      cacos(ev, L, { x0: px - 0.12 + s12 * fx, x1: px + 0.12 + s12 * fx, y0: py - 0.12, y1: py + 0.12, z0: pz - 0.12 + s12 * fz, z1: pz + 0.12 + s12 * fz }, 12, 0.035, cor, 1, fx, fy, fz, empurra + 1.2, px, py, pz);
      som(o, px, py, pz, area > 0.5);
      return true;
    }
    if (T.modo === 'estilhaca') {
      o.estado = 2;
      esconder(o, false);
      const ev = novoLugarDeGolpe(L, o.cx, o.cy, o.cz);
      let p = o.faixas[0].p;   // a cor e o tamanho dos cacos são os da peça maior (o abajur é a cúpula, não o pé)
      for (const f of o.faixas) if (f.p.w * f.p.h * f.p.d > p.w * p.h * p.d) p = f.p;
      const tam = tamanhoDoCaco(p.w, p.h, p.d, T.cacos), empurra = F >= 3 ? 5 * forca : 2.2;
      cacos(ev, L, o, T.cacos, tam, p.cor, T.louca ? 0 : 1, dx, dy, dz, empurra, px, py, pz);
      if (T.liquido && FX) {
        _w.set(o.cx, o.cy, o.cz); _c.setHex(p.cor).multiplyScalar(0.7);
        for (let i = 0; i < 8; i++) { _v.set(dx * r(1, 3) + r(-1, 1), r(0.5, 2.5), dz * r(1, 3) + r(-1, 1)); FX.spawnParticle(_w, _v, _c.getHex(), r(0.03, 0.07), r(0.4, 0.8), 12); }
      }
      som(o, px, py, pz, false);
      return true;
    }
    // 'solta': a peça inteira vira um corpo, com os filhos no lugar de cada peça
    o.estado = 2;
    esconder(o, false);
    const ev = novoLugarDeGolpe(L, o.cx, o.cy, o.cz);
    const c = corpo(ev, L, o.cx, o.cy, o.cz, (o.x1 - o.x0) / 2, (o.y1 - o.y0) / 2, (o.z1 - o.z0) / 2, 0, 0, 0, T.quique);
    if (c < 0) return true;
    for (const f of o.faixas) { const p = f.p; filho(c, p.x - o.cx, p.y - o.cy, p.z - o.cz, p.w, p.h, p.d, p.cor, 0); }
    // o impulso no ponto do golpe: anda e gira (o braço é o ponto menos o centro)
    const v = (F >= 3 ? 10 * forca : F >= 2 ? 2.5 : 1.6) / Math.sqrt(T.massa);
    V[c * 3] = dx * v; V[c * 3 + 1] = dy * v + (F >= 3 ? 3.5 * forca : 1.1); V[c * 3 + 2] = dz * v;
    const bx = px - o.cx, by = py - o.cy, bz = pz - o.cz, k = v * 9 / Math.max(0.15, (o.x1 - o.x0) + (o.y1 - o.y0) + (o.z1 - o.z0)), gira = F >= 3 ? 6 * forca : 2;
    W[c * 3] = (by * dz - bz * dy) * k + r(-gira, gira); W[c * 3 + 1] = (bz * dx - bx * dz) * k + r(-gira, gira); W[c * 3 + 2] = (bx * dy - by * dx) * k + r(-gira, gira);
    escrever(c);
    if (T.tinta && FX) { _w.set(o.cx, o.cy, o.cz); for (let i = 0; i < 8; i++) { _v.set(dx * r(1, 3) + r(-1, 1), r(0.5, 2.2), dz * r(1, 3) + r(-1, 1)); FX.spawnParticle(_w, _v, o.faixas[0].p.cor, r(0.04, 0.08), r(0.4, 0.8), 12); } }
    som(o, px, py, pz, false);
    return true;
  }

  /* ================= quem chama ================= */
  function desenhado(o) { for (let n = o; n; n = n.parent) { if (!n.visible) return false; if (n === scene) return true; } return false; }
  const lugarVisto = L => desenhado(L.malha);
  let golpes = 0;

  /* A BALA: do ponto `o`, no rumo `d` (unitário), por `len` metros. Ela atravessa o que quebra
     (nada disso segura bala) e quebra tudo o que cruzar; 5 cm além do fim, para o que encosta
     na parede em que ela parou (a TV na parede, a garrafa na prateleira) */
  function bala(o, d, len, causa = 'bala', folga = 0) {
    if (!objs.length || !(len > 0)) return 0;
    const ox = o.x, oy = o.y, oz = o.z, dx = d.x, dy = d.y, dz = d.z, fim = len + 0.05;
    let n = 0;
    for (let i = 0; i < lugares.length; i++) {
      /* os lugares do morro são um bloco só no fim da lista: a reta que não toca a caixa dele pula o bloco inteiro (o
         tiro do soldado é dez vezes mais frequente que o do jogador, e quase nunca passa pelo morro) */
      if (i === M0 && slab(ox, oy, oz, dx, dy, dz, fim, MB.x0 - folga, MB.x1 + folga, MB.y0 - folga, MB.y1 + folga, MB.z0 - folga, MB.z1 + folga) < 0) { i = M1 - 1; continue; }
      const L = lugares[i];
      if (slab(ox, oy, oz, dx, dy, dz, fim, L.x0 - folga, L.x1 + folga, L.y0 - folga, L.y1 + folga, L.z0 - folga, L.z1 + folga) < 0 || !lugarVisto(L)) continue;
      for (const b of L.objs) {
        if (b.estado === 2) continue;
        const t = slab(ox, oy, oz, dx, dy, dz, fim, b.x0 - 0.01 - folga, b.x1 + 0.01 + folga, b.y0 - 0.01 - folga, b.y1 + 0.01 + folga, b.z0 - 0.01 - folga, b.z1 + 0.01 + folga);
        if (t < 0) continue;
        if (golpear(b, ox + dx * t, oy + dy * t, oz + dz * t, dx, dy, dz, causa)) n++;
      }
    }
    golpes += n;
    return n;
  }
  /* O FOGUETE: o trecho que ele andou neste passo (js/rockets.js `aoPassar`) */
  const _sd = new THREE.Vector3();
  function segmento(a, b) {
    _sd.subVectors(b, a); const len = _sd.length();
    return len > 1e-5 ? bala(a, _sd.multiplyScalar(1 / len), len, 'foguete', 0.06) : 0;
  }
  /* A FACA: a lâmina de 2,6 m, mais grossa que a bala, e só até a parede */
  function faca(o, d, alcance = 2.6) {
    const livre = deps.rayBlockedAt ? Math.min(alcance, deps.rayBlockedAt(o, d, alcance)) : alcance;
    return bala(o, d, livre, 'faca', 0.08);
  }
  /* A EXPLOSÃO: tudo a menos do alcance, se a reta do centro até o objeto está livre */
  const _o = new THREE.Vector3(), _d = new THREE.Vector3();
  const _e = new THREE.Vector3();
  function explosao(p0, kind) {
    const R = ALCANCE_EXPLOSAO[kind] || 5;
    // olha de onde o estilhaço olha (js/estilhaco.js): rente ao chão, a reta sairia de dentro do piso
    const p = deps.rayBlockedAt ? origemDoEstilhaco(p0, _e, deps.rayBlockedAt) : p0;
    let n = 0;
    for (let i = 0; i < lugares.length; i++) {
      if (i === M0 && (p.x < MB.x0 - R || p.x > MB.x1 + R || p.z < MB.z0 - R || p.z > MB.z1 + R || p.y < MB.y0 - R || p.y > MB.y1 + R)) { i = M1 - 1; continue; }
      const L = lugares[i];
      if (p.x < L.x0 - R || p.x > L.x1 + R || p.z < L.z0 - R || p.z > L.z1 + R || p.y < L.y0 - R || p.y > L.y1 + R || !lugarVisto(L)) continue;
      for (const b of L.objs) {
        if (b.estado === 2) continue;
        _d.set(b.cx - p.x, b.cy - p.y, b.cz - p.z);
        const dist = _d.length();
        if (dist > R) continue;
        _d.divideScalar(dist || 1);
        _o.copy(p);
        if (deps.rayBlockedAt && dist > 0.3 && deps.rayBlockedAt(_o, _d, dist - 0.15) < dist - 0.2) continue;
        if (golpear(b, b.cx, b.cy, b.cz, _d.x, _d.y, _d.z, 'explosao', Math.max(0.35, 1 - dist / R))) n++;
      }
    }
    golpes += n;
    return n;
  }
  /* O CARRO: a caixa dele (meias medidas `h` no referencial do chassi) passando com velocidade */
  function veiculo(pos, quat, h, vel) {
    const v = Math.hypot(vel.x, vel.y, vel.z);
    if (v < 2 || !objs.length) return 0;
    const raio = Math.hypot(h[0], h[1], h[2]) + 0.3;
    let n = 0;
    // o inverso do giro do chassi, à mão
    const x = -quat.x, y = -quat.y, z = -quat.z, w = quat.w;
    for (let i = 0; i < lugares.length; i++) {
      if (i === M0 && (pos.x < MB.x0 - raio || pos.x > MB.x1 + raio || pos.z < MB.z0 - raio || pos.z > MB.z1 + raio || pos.y < MB.y0 - raio || pos.y > MB.y1 + raio)) { i = M1 - 1; continue; }
      const L = lugares[i];
      if (pos.x < L.x0 - raio || pos.x > L.x1 + raio || pos.z < L.z0 - raio || pos.z > L.z1 + raio || pos.y < L.y0 - raio || pos.y > L.y1 + raio || !lugarVisto(L)) continue;
      for (const b of L.objs) {
        if (b.estado === 2) continue;
        const px = b.cx - pos.x, py = b.cy - pos.y, pz = b.cz - pos.z;
        if (px * px + py * py + pz * pz > (raio + 1) * (raio + 1)) continue;
        // q⁻¹ · p · q
        const tx = 2 * (y * pz - z * py), ty = 2 * (z * px - x * pz), tz = 2 * (x * py - y * px);
        const lx = px + w * tx + (y * tz - z * ty), ly = py + w * ty + (z * tx - x * tz), lz = pz + w * tz + (x * ty - y * tx);
        const ex = (b.x1 - b.x0) / 2 + 0.1, ey = (b.y1 - b.y0) / 2 + 0.1, ez = (b.z1 - b.z0) / 2 + 0.1;
        if (Math.abs(lx) > h[0] + ex || Math.abs(ly) > h[1] + ey || Math.abs(lz) > h[2] + ez) continue;
        if (golpear(b, b.cx, b.cy, b.cz, vel.x / v, vel.y / v, vel.z / v, 'carro', Math.min(1.6, v / 8))) n++;
      }
    }
    golpes += n;
    return n;
  }
  /* O JOGADOR passando pela janela (pulou por ela, ou foi jogado): o corpo de 0,42 m de raio */
  function passante(pe, vel) {
    const v = Math.hypot(vel.x, vel.z);
    if (v < 0.8) return 0;
    let n = 0;
    for (const L of lugares) {
      if (!L.vidros || pe.x < L.x0 - 0.5 || pe.x > L.x1 + 0.5 || pe.z < L.z0 - 0.5 || pe.z > L.z1 + 0.5 || pe.y + 1.8 < L.y0 || pe.y > L.y1) continue;
      if (!lugarVisto(L)) continue;
      for (const b of L.objs) {
        if (b.tipo !== 'janela' || b.estado === 2) continue;
        if (pe.x + 0.42 < b.x0 || pe.x - 0.42 > b.x1 || pe.z + 0.42 < b.z0 || pe.z - 0.42 > b.z1 || pe.y + 1.75 < b.y0 || pe.y + 0.2 > b.y1) continue;
        if (golpear(b, b.cx, Math.min(b.y1, pe.y + 1.2), b.cz, vel.x / v, 0, vel.z / v, 'corpo')) n++;
      }
    }
    golpes += n;
    return n;
  }

  /* ================= o quadro ================= */
  let olharEm = 0;
  function update(dt) {
    relogio += dt;
    if (!morroPronto) doMorro();
    // as faíscas que ainda vêm (TV)
    for (let i = 0; i < FAISCAS; i++) if (FX_N[i] && relogio >= FX_T[i]) { faiscas(FX_P[i * 3], FX_P[i * 3 + 1], FX_P[i * 3 + 2], FX_N[i]); FX_N[i] = 0; }
    if (nAcordados) {
      const h = Math.min(dt, 1 / 20), n = h > 1 / 50 ? 2 : 1, s = h / n;
      for (let i = nAcordados - 1; i >= 0; i--) {
        const c = acordados[i];
        for (let k = 0; k < n && ESTADO[c] === 1; k++) passo(c, s);
        if (ESTADO[c] !== 1) continue;
        escrever(c);
        if (PARADO[c] > DORME_S || relogio - NASCEU[c] > 12) {   // dormiu: sai da lista e não custa mais nada
          ESTADO[c] = 2; V[c * 3] = V[c * 3 + 1] = V[c * 3 + 2] = 0;
          acordados[i] = acordados[--nAcordados];
          if (EV[c] >= 0) { EVREF[EV[c]]--; EV[c] = -1; }
        }
      }
    }
    // o lugar que deixou de ser desenhado (longe, ou a cidade caiu) leva os cacos e a trinca junto
    if (relogio >= olharEm) {
      olharEm = relogio + 0.5;
      for (const L of lugares) if ((L.cacos || L.trincas) && !lugarVisto(L)) limparLugar(L);
    }
    subir();
  }
  function limparLugar(L) {
    const i = lugarDe.get(L);
    for (let c = 0; c < CORPOS; c++) if (ESTADO[c] && LUG[c] === i) soltarCorpo(c);
    for (const o of L.objs) if (o.estado === 1) { tirarTrincas(o); o.estado = 0; } else tirarTrincas(o);   // a teia da TV apagada também: ela ficava no ar, e presa na reserva
  }
  const _s = new THREE.Vector3();
  function subir() {
    if (sujoB >= sujoA) {
      const im = malha.instanceMatrix;
      im.clearUpdateRanges(); im.addUpdateRange(sujoA * 16, (sujoB - sujoA + 1) * 16); im.needsUpdate = true;
      if (corSuja) {
        malha.instanceColor.clearUpdateRanges(); malha.instanceColor.addUpdateRange(sujoA * 3, (sujoB - sujoA + 1) * 3); malha.instanceColor.needsUpdate = true;
        const b = malha.geometry.attributes.aBrilho; b.clearUpdateRanges(); b.addUpdateRange(sujoA, sujoB - sujoA + 1); b.needsUpdate = true;
        corSuja = false;
      }
      sujoA = RESERVA; sujoB = -1;
      malha.count = maior + 1;
      malha.visible = maior >= 0;
      // a esfera do recorte: em volta de todas as vagas em uso
      if (maior >= 0) {
        let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
        for (let s = 0; s <= maior; s++) {
          if (!usada[s]) continue;
          const k = s * 16, x = MAT[k + 12], y = MAT[k + 13], z = MAT[k + 14];
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
        }
        malha.boundingSphere.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        malha.boundingSphere.radius = _s.set(x1 - x0, y1 - y0, z1 - z0).length() / 2 + 1;
      }
    }
  }

  /* RECOMEÇAR e VOLTAR AO MENU: tudo inteiro, nenhum caco, nenhuma faísca por vir */
  function recomecar() {
    for (let c = 0; c < CORPOS; c++) if (ESTADO[c]) soltarCorpo(c);
    for (const o of objs) if (o.estado) restaurar(o);
    FX_N.fill(0); EVREF.fill(0); nAcordados = 0; golpes = 0;
    subir();
  }

  return {
    bala, segmento, faca, explosao, veiculo, passante, update, recomecar, golpear,
    /* QA: o que existe, o que quebrou, o que está acordado */
    get objs() { return objs; }, get lugares() { return lugares; }, malha, vidroMat, TIPOS,
    estado() {
      const porTipo = {};
      for (const o of objs) { const t = porTipo[o.tipo] || (porTipo[o.tipo] = { total: 0, trincados: 0, quebrados: 0 }); t.total++; if (o.estado === 1) t.trincados++; if (o.estado === 2) t.quebrados++; }
      let vivos = 0, dormindo = 0;
      for (let c = 0; c < CORPOS; c++) { if (ESTADO[c] === 1) vivos++; else if (ESTADO[c] === 2) dormindo++; }
      return { objetos: objs.length, descartados, lugares: lugares.length, morro: morroPronto, porTipo, acordados: nAcordados, vivos, dormindo, vagas: RESERVA - nLivre, golpes, instancias: malha.count };
    },
    /* QA: a pose de cada corpo vivo (centro e o eixo local "para cima" no mundo) */
    corpos() {
      const out = [];
      for (let c = 0; c < CORPOS; c++) if (ESTADO[c]) {
        const x = Q[c * 4], y = Q[c * 4 + 1], z = Q[c * 4 + 2], w = Q[c * 4 + 3];
        out.push({ c, estado: ESTADO[c], p: [P[c * 3], P[c * 3 + 1], P[c * 3 + 2]], v: [V[c * 3], V[c * 3 + 1], V[c * 3 + 2]], h: [H[c * 3], H[c * 3 + 1], H[c * 3 + 2]],
          q: [x, y, z, w], w: [W[c * 3], W[c * 3 + 1], W[c * 3 + 2]], parado: PARADO[c], idade: relogio - NASCEU[c],
          up: [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], lugar: LUG[c] >= 0 ? lugares[LUG[c]].nome : null, filhos: NF[c] });
      }
      return out;
    },
  };
}
