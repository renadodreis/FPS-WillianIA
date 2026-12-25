/* ================================================================
   OS JOGADORES DA SALA NUM COMANDO SÓ.

   Um boneco eram 11 caixas, mais 3 a 7 peças da arma, o nome e, na queda, 5 do
   paraquedas: cada uma um comando de desenho por olho. Em VR o js/lotecena.js
   até juntava as caixas, mas só na coleta seguinte (até 10 s): quem chegava,
   trocava de arma ou abria o paraquedas saía peça por peça, e cada troca
   deixava mais um lote para trás. Medido com 24 bonecos à vista: +130 comandos
   a cada troca de arma, +190 na queda, 38 de nomes o tempo todo.

   Aqui a sala inteira é uma geometria instanciada: um comando para os corpos
   (com a arma e o velame), um para as cordas dos paraquedas e um para os nomes,
   não importa quantos sejam. O que é do JOGADOR mora numa linha de textura: a
   matriz de cada osso, as cores e a classe da arma.

   O boneco segue sendo os mesmos nós na cena (`g`, `upper`, `armR`, `weapon`...)
   e quem anima escreve neles como antes; cotovelo, joelho e a mão na arma saem
   daí (`posar`, js/bonecoforma.js, que também tem a forma do soldado). Vale a
   regra do three: nó com `visible = false`, ou fora da cena, não é desenhado —
   nem o que pende dele.
   ================================================================ */
import * as THREE from 'three';
import { noSeed } from './meshutils.js';
import { CAMADA_NO_LOTE } from './lotecena.js';
import { montarPecas, montarCordas, posar, QUADRIL, PESCOCO, OSSOS, CLASSES, BOCA_Z, ARMA_NO_BRACO,
  CORPO, DETALHE, VISOR, VELAME, TINTAS } from './bonecoforma.js';

const DOBRADOS = OSSOS.indexOf('head');          // daqui para trás, osso calculado
const FACA = CLASSES.indexOf('FACA') + 1;
const COR = OSSOS.length * 3, BRILHO = COR + TINTAS;                          // colunas da linha
export const COLUNAS = BRILHO + TINTAS;
const RAIO = 2.2, RAIO_VELAME = 5.4;             // do meio do corpo à ponta do que se desenha, em qualquer pose
const NOME_L = 256, NOME_A = 64, NOME_X = 2.6, NOME_Y = 0.65, MAX_NOMES = 128;

function instanciar(g) {
  const i = new THREE.InstancedBufferGeometry();
  for (const k of Object.keys(g.attributes)) i.setAttribute(k, g.attributes[k]);
  i.setIndex(g.index);
  i.instanceCount = 0;
  i.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);   // o recorte é por jogador, em `atualizar`
  return i;
}

/* ---------------- shader: o osso e a cor saem da linha do jogador ---------------- */
const PARS = /* glsl */`
  attribute vec3 aPeca;               // osso, tinta do jogador (-1 = cor fixa), classe da arma (0 = sempre)
  uniform highp sampler2D uBonecos;
  vec4 _doBoneco(int coluna) { return texelFetch(uBonecos, ivec2(coluna, gl_InstanceID), 0); }
  mat4 _ossoDoBoneco() {
    if (aPeca.z > 0.5 && abs(aPeca.z - _doBoneco(${COR}).a) > 0.5) return mat4(0.0);   // arma que não está na mão
    int o = int(aPeca.x + 0.5) * 3;
    vec4 a = _doBoneco(o), b = _doBoneco(o + 1), c = _doBoneco(o + 2);
    return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
  }`;
const troca = (sh, onde, de, por) => {
  if (!sh[onde].includes(de)) console.error(`[bonecos] o shader do three mudou: falta "${de}"`);
  sh[onde] = sh[onde].replace(de, por);
};
function shaderDoCorpo(sh) {
  troca(sh, 'vertexShader', '#include <common>', `#include <common>${PARS}
    attribute vec2 aSup; attribute vec3 aCor; attribute vec3 aBrilho;
    flat varying vec2 vSup; varying vec3 vCorDaPeca; flat varying vec3 vBrilho;`);
  troca(sh, 'vertexShader', '#include <beginnormal_vertex>', `#include <beginnormal_vertex>
    mat4 osso = _ossoDoBoneco();
    objectNormal = mat3(osso) * objectNormal;
    vSup = aSup; vCorDaPeca = aCor; vBrilho = aBrilho;
    if (aPeca.y > -0.5) {
      int tinta = int(aPeca.y + 0.5);
      vCorDaPeca *= _doBoneco(${COR} + tinta).rgb; vBrilho = _doBoneco(${BRILHO} + tinta).rgb;
    }`);
  troca(sh, 'vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\n    transformed = (osso * vec4(transformed, 1.0)).xyz;');
  troca(sh, 'fragmentShader', '#include <common>',
    '#include <common>\n  flat varying vec2 vSup; varying vec3 vCorDaPeca; flat varying vec3 vBrilho;');
  troca(sh, 'fragmentShader', '#include <color_fragment>', 'diffuseColor.rgb = vCorDaPeca;');
  troca(sh, 'fragmentShader', '#include <roughnessmap_fragment>', 'float roughnessFactor = vSup.x;');
  troca(sh, 'fragmentShader', '#include <metalnessmap_fragment>', 'float metalnessFactor = vSup.y;');
  troca(sh, 'fragmentShader', '#include <emissivemap_fragment>', 'totalEmissiveRadiance = vBrilho;');
}
function shaderDasCordas(sh) {
  troca(sh, 'vertexShader', '#include <common>', '#include <common>' + PARS);
  troca(sh, 'vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\n  transformed = (_ossoDoBoneco() * vec4(transformed, 1.0)).xyz;');
}
/* o nome é o Sprite do three (mesma conta, mesmo material), lido de uma pilha
   de texturas: cada nome guarda a sua cadeia de mip e nada escorre no vizinho */
function shaderDosNomes(sh) {
  troca(sh, 'vertexShader', '#include <common>', `#include <common>
    attribute vec4 aLugar; attribute float aOpaco;
    varying vec2 vNomeUv; flat varying vec2 vNome;`);
  troca(sh, 'vertexShader', 'vec4 mvPosition = modelViewMatrix[ 3 ];', `vNomeUv = position.xy + 0.5; vNome = vec2(aLugar.w, aOpaco);
    vec4 mvPosition = viewMatrix * vec4(aLugar.xyz, 1.0);`);
  troca(sh, 'vertexShader', 'vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );',
    `vec2 scale = vec2(${NOME_X}, ${NOME_Y});`);
  troca(sh, 'fragmentShader', '#include <common>', `#include <common>
    uniform highp sampler2DArray uNomes; varying vec2 vNomeUv; flat varying vec2 vNome;`);
  troca(sh, 'fragmentShader', '#include <map_fragment>', 'diffuseColor *= texture(uNomes, vec3(vNomeUv, vNome.x)); diffuseColor.a *= vNome.y;');
}

/* ================================================================
   `scene`: onde os bonecos vivem (a do jogo, ou a do retrato do lobby).
   ================================================================ */
export function createBonecos({ scene }) {
  return noSeed(() => {
    const presentes = [];                    // { corpo, nome, camada }
    const uBonecos = { value: null }, uNomes = { value: null };
    let dados = null, linhas = 0;

    const raiz = new THREE.Object3D();
    raiz.name = 'bonecos';
    /* o three chama `update(câmera)` de todo `isLOD` no meio do desenho, com as
       matrizes deste quadro prontas e a câmera que envolve os DOIS olhos */
    raiz.isLOD = true; raiz.autoUpdate = true;

    const matCorpo = new THREE.MeshStandardMaterial();
    matCorpo.onBeforeCompile = sh => { sh.uniforms.uBonecos = uBonecos; shaderDoCorpo(sh); };
    matCorpo.customProgramCacheKey = () => 'bonecos';
    const matCordas = new THREE.LineBasicMaterial({ color: 0x222222 });
    matCordas.onBeforeCompile = sh => { sh.uniforms.uBonecos = uBonecos; shaderDasCordas(sh); };
    matCordas.customProgramCacheKey = () => 'bonecosCordas';
    const matNomes = new THREE.SpriteMaterial({ depthTest: true, transparent: true });
    matNomes.onBeforeCompile = sh => { sh.uniforms.uNomes = uNomes; shaderDosNomes(sh); };
    matNomes.customProgramCacheKey = () => 'bonecosNomes';
    /* é aqui que o aquecimento do menu acha as texturas (js/prewarm.js): sem isto as duas
       eram criadas na placa no quadro em que o primeiro jogador aparecia */
    matCorpo.uniforms = matCordas.uniforms = { uBonecos }; matNomes.uniforms = { uNomes };

    const corpos = new THREE.Mesh(instanciar(montarPecas()), matCorpo);
    const cordas = new THREE.LineSegments(instanciar(montarCordas()), matCordas);
    const quadro = new THREE.BufferGeometry();
    quadro.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    quadro.setIndex([0, 1, 2, 0, 2, 3]);
    const nomes = new THREE.Mesh(instanciar(quadro), matNomes);
    nomes.center = new THREE.Vector2(0.5, 0.5);        // o three lê do objeto quando o material é de Sprite
    const lugares = new THREE.InstancedBufferAttribute(new Float32Array(MAX_NOMES * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const opacos = new THREE.InstancedBufferAttribute(new Float32Array(MAX_NOMES), 1).setUsage(THREE.DynamicDrawUsage);
    nomes.geometry.setAttribute('aLugar', lugares); nomes.geometry.setAttribute('aOpaco', opacos);
    corpos.name = 'bonecosCorpos'; cordas.name = 'bonecosCordas'; nomes.name = 'bonecosNomes';
    for (const m of [corpos, cordas, nomes]) { m.frustumCulled = false; m.visible = false; raiz.add(m); }

    function crescer(n) {
      if (n <= linhas) return;
      linhas = Math.max(n, linhas * 2, 16);
      if (uBonecos.value) uBonecos.value.dispose();
      dados = new Float32Array(COLUNAS * linhas * 4);
      uBonecos.value = noSeed(() => new THREE.DataTexture(dados, COLUNAS, linhas, THREE.RGBAFormat, THREE.FloatType));
      uBonecos.value.needsUpdate = true;
    }

    /* ---------------- nomes: uma camada da pilha por jogador ---------------- */
    const livres = [];
    let camadas = 0, papel = null;
    function maisCamadas() {
      const antes = uNomes.value, n = Math.max(8, camadas * 2);
      const px = new Uint8Array(NOME_L * NOME_A * 4 * n);
      if (antes) { px.set(antes.image.data); antes.dispose(); }
      const escritas = camadas;
      for (let i = n - 1; i >= camadas; i--) livres.push(i);
      camadas = n;
      uNomes.value = noSeed(() => {
        const t = new THREE.DataArrayTexture(px, NOME_L, NOME_A, n);
        t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = t.needsUpdate = true; for (let i = 0; i < escritas; i++) t.addLayerUpdate(i);
        return t;
      });
    }
    function escrever(texto, cor) {
      if (!livres.length) maisCamadas();
      const k = livres.pop();
      if (!papel) {
        const cv = document.createElement('canvas');
        cv.width = NOME_L; cv.height = NOME_A;
        papel = cv.getContext('2d', { willReadFrequently: true });
      }
      papel.clearRect(0, 0, NOME_L, NOME_A);
      papel.font = 'bold 32px system-ui, sans-serif';
      papel.textAlign = 'center'; papel.textBaseline = 'middle';
      papel.shadowColor = 'rgba(0,0,0,.9)'; papel.shadowBlur = 8;
      papel.fillStyle = cor;
      papel.fillText(texto, NOME_L / 2, NOME_A / 2);
      const px = papel.getImageData(0, 0, NOME_L, NOME_A).data, passo = NOME_L * 4;
      const t = uNomes.value, ini = k * passo * NOME_A;
      for (let y = 0; y < NOME_A; y++)       // a textura começa por baixo
        t.image.data.set(px.subarray(y * passo, (y + 1) * passo), ini + (NOME_A - 1 - y) * passo);
      t.addLayerUpdate(k); t.needsUpdate = true;      // sobe só a camada escrita
      return k;
    }

    /* ---------------- o boneco: nós sem malha e as tintas dele ---------------- */
    const tinta = () => ({ color: new THREE.Color(), emissive: new THREE.Color(0), emissiveIntensity: 1 });
    function corpo(cores) {
      return noSeed(() => {
        const no = (pai, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); if (pai) pai.add(o); return o; };
        const g = no(null, 0, 0, 0);
        const legL = no(g, -0.15, QUADRIL, 0), legR = no(g, 0.15, QUADRIL, 0);
        /* tronco para cima pivotando no QUADRIL, cabeça no PESCOÇO: é o que
           deixa o boneco agachar (poseAgachado, br-game.js) */
        const upper = no(g, 0, QUADRIL, 0);
        const armL = no(upper, -0.38, 1.36 - QUADRIL, 0), armR = no(upper, 0.38, 1.36 - QUADRIL, 0);
        const head = no(upper, 0, PESCOCO - QUADRIL, 0);
        const weapon = no(armR, ...ARMA_NO_BRACO), muzzle = no(weapon, 0, 0.01, -0.9);
        const chute = no(g, 0, 0, 0);
        weapon.visible = muzzle.visible = chute.visible = false;
        const tintas = [tinta(), tinta(), tinta(), tinta(), tinta()], cVisor = new THREE.Color();
        tintas[VISOR].emissiveIntensity = 0.7;
        const c = { g, legL, legR, armL, armR, upper, head, chute, weapon, muzzle, tintas, cVisor, classe: 0,
          mats: tintas.slice(CORPO, DETALHE + 1), mVisor: tintas[VISOR], canopy: { material: tintas[VELAME] },
          empunhar(codigo) {
            weapon.userData.weaponClass = codigo;
            c.classe = CLASSES.indexOf(codigo) + 1;
            muzzle.position.z = BOCA_Z[codigo] || -0.9;
          },
          retint(novas) {                    // [corpo, roupa, detalhe, visor], já sanitizadas
            for (let i = 0; i < 4; i++) tintas[i].color.set(novas[i]);
            tintas[VISOR].emissive.set(novas[3]); cVisor.set(novas[3]);
            tintas[VELAME].color.set(novas[0]);
          } };
        /* a matriz de cada osso desenhado, na ordem de OSSOS, e o nó de quem ele
           herda o `visible`. As dos membros quem escreve é `posar` */
        c.nos = OSSOS.map(k => c[k] || c[k.replace('shin', 'leg').replace('fore', 'arm')]);
        c.ossos = OSSOS.map((k, i) => i < DOBRADOS ? new THREE.Matrix4() : c[k].matrixWorld);
        c.posar = () => posar(c);
        c.retint(cores);
        return c;
      });
    }
    /* o nome na cena é um Sprite de verdade (posição, `visible`, opacidade), só
       que numa camada que câmera nenhuma liga: quem desenha é `nomes` */
    function nomeDe(c, texto, cor) {
      const s = noSeed(() => new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: true, transparent: true })));
      s.scale.set(NOME_X, NOME_Y, 1);
      s.position.y = 2.35;
      s.layers.mask = 1 << CAMADA_NO_LOTE;
      s.camadaDoNome = escrever(texto, cor);
      c.g.add(s);
      return s;
    }
    function entra(c, { nome = null, cor = '#ffffff' } = {}) {
      const p = { corpo: c, nome: nome === null ? null : nomeDe(c, nome, cor), longe: 0 };
      presentes.push(p);
      crescer(presentes.length);
      return p.nome;
    }
    function sai(c) {
      const i = presentes.findIndex(p => p.corpo === c);
      if (i < 0) return;
      const { nome } = presentes[i];
      if (nome) { livres.push(nome.camadaDoNome); nome.material.dispose(); }
      presentes.splice(i, 1);
    }

    /* ---------------- quem está no quadro ---------------- */
    const planosM = new THREE.Matrix4(), frustum = new THREE.Frustum(), esfera = new THREE.Sphere(), naTela = [];
    /* de noite o visor baixa junto com o mundo: com o brilho do dia, quem se
       esconde no mato apareceria MAIS no escuro */
    let visorK = 1;
    const naCena = o => {
      for (let n = o; n; n = n.parent) { if (n === scene) return true; if (!n.visible) return false; }
      return false;
    };
    function gravar(c, linha) {
      let d = linha * COLUNAS * 4;
      posar(c);
      for (let i = 0; i < c.ossos.length; i++) {
        let mostra = true;
        for (let n = c.nos[i]; n !== c.g && mostra; n = n.parent) mostra = n.visible;
        if (!mostra) dados.fill(0, d, d + 12);
        else {
          const e = c.ossos[i].elements;
          for (let k = 0; k < 3; k++) { dados[d + k * 4] = e[k]; dados[d + k * 4 + 1] = e[4 + k]; dados[d + k * 4 + 2] = e[8 + k]; dados[d + k * 4 + 3] = e[12 + k]; }
        }
        d += 12;
      }
      const naMao = c.chute.visible && c.classe === FACA ? 0 : c.classe;    // de paraquedas, a mão é das cordas
      for (let i = 0; i < TINTAS; i++) {
        const { color, emissive, emissiveIntensity } = c.tintas[i], f = emissiveIntensity * (i === VISOR ? visorK : 1), a = d + i * 4, b = a + TINTAS * 4;
        dados[a] = color.r; dados[a + 1] = color.g; dados[a + 2] = color.b; dados[a + 3] = naMao;
        dados[b] = emissive.r * f; dados[b + 1] = emissive.g * f; dados[b + 2] = emissive.b * f;
      }
    }
    raiz.update = camera => {
      let n = 0, m = 0, algumVelame = false;
      naTela.length = 0;
      visorK = 1 - 0.7 * (scene.userData.noite || 0);
      if (presentes.length) {
        planosM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(planosM, camera.coordinateSystem, camera.reversedDepth);
        const fundo = planosM.elements;      // profundidade: a mesma régua com que o three ordena
        for (const p of presentes) {
          const c = p.corpo;
          if (!naCena(c.g)) continue;
          esfera.center.set(0, c.chute.visible ? 3 : 1, 0).applyMatrix4(c.g.matrixWorld);
          esfera.radius = c.chute.visible ? RAIO_VELAME : RAIO;
          if (frustum.intersectsSphere(esfera)) { gravar(c, n++); algumVelame = algumVelame || c.chute.visible; }
          const s = p.nome;
          if (!s || !s.visible || s.material.opacity <= 0) continue;
          esfera.center.setFromMatrixPosition(s.matrixWorld); esfera.radius = NOME_X / 2 + 0.1;
          if (!frustum.intersectsSphere(esfera)) continue;
          p.longe = fundo[2] * esfera.center.x + fundo[6] * esfera.center.y + fundo[10] * esfera.center.z + fundo[14];
          naTela.push(p);
        }
      }
      corpos.visible = n > 0; cordas.visible = algumVelame;
      corpos.geometry.instanceCount = cordas.geometry.instanceCount = n;
      if (n) uBonecos.value.needsUpdate = true;
      if (naTela.length) {                   // translúcido mistura: de longe para perto
        naTela.sort((a, b) => b.longe - a.longe);
        for (const p of naTela.length > MAX_NOMES ? naTela.slice(-MAX_NOMES) : naTela) {
          const e = p.nome.matrixWorld.elements;
          lugares.setXYZW(m, e[12], e[13], e[14], p.nome.camadaDoNome); opacos.setX(m++, p.nome.material.opacity);
        }
        lugares.needsUpdate = opacos.needsUpdate = true;
        // na fila dos translúcidos da cena, entram pelo nome mais perto
        nomes.geometry.boundingSphere.center.set(lugares.getX(m - 1), lugares.getY(m - 1), lugares.getZ(m - 1));
      }
      nomes.visible = m > 0; nomes.geometry.instanceCount = m;
    };
    crescer(1); maisCamadas();
    scene.add(raiz);

    return {
      raiz, corpo, entra, sai,
      descartar() {
        raiz.removeFromParent();
        for (const m of [corpos, cordas, nomes]) { m.geometry.dispose(); m.material.dispose(); }
        uBonecos.value.dispose(); uNomes.value.dispose();
        presentes.length = 0;
      },
      /* QA: a malha e as linhas que a placa recebeu no último quadro */
      malha: corpos, get dados() { return dados; }, get presentes() { return presentes.map(p => p.corpo); },
    };
  });
}
createBonecos.QUADRIL = QUADRIL; createBonecos.PESCOCO = PESCOCO;   // o br-game.js é script clássico: não importa constante
