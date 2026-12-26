/* ================================================================
   PRESET DE QUALIDADE DA SESSÃO XR.

   O PROBLEMA, medido em sessão imersiva: 806 draw calls e 2,03 M
   triângulos em estéreo, contra tetos de 180 e 500 k. O headset tem que
   desenhar DUAS vezes por frame, a 72 Hz, num Snapdragon — e o mesmo
   quadro que o desktop entrega folgado não cabe.

   O QUE ESTE MÓDULO NÃO FAZ, e é o mais importante:

   1. **Não corta conteúdo do jogo.** Tudo aqui é aplicado ao ENTRAR na
      sessão e DESFEITO ao sair. Preset que vaza para o desktop é
      regressão de PC, e a versão de PC não pode regredir.

   2. **Não encosta em nada que alimente o `Math.random` seedado.**
      GRASS_TOTAL, GRASS_CHUNKS, TREE_COUNT, ROCK_COUNT, FLOWER_COUNT,
      TERRAIN_SEGS e ENEMY_COUNT são tetos de laços que sorteiam posição:
      mexer neles põe quem está de headset num mundo DIFERENTE do dos
      outros jogadores da mesma partida (js/config.js documenta cada um).

   3. **Não rala grama nem encurta alcance de visão.** Grama mais rala é
      wallhack contra quem está deitado no mato, e há teste travando isso
      (test/render-quality.test.js). Vantagem de quem usa headset não é
      otimização, é defeito de projeto.

      O preset MEXE na grama — e a distinção é exatamente a que o
      `js/config.js` já faz. O que ele troca é o `GRASS_LOD_RING`: o anel a
      partir do qual a LÂMINA passa a ter 2 segmentos de altura em vez de 4.
      Nenhuma lâmina sai do mapa, nenhuma encolhe, o tapete não encurta —
      some a subdivisão intermediária de uma geometria que, àquela distância,
      é sub-pixel. Quantidade, altura e alcance são medidos com e sem o preset
      em test/xr-quality.test.js, dentro da mesma sessão.

   4. **Não inventa condutor.** Tudo aqui é escrito em objetos que o jogo já
      lê por frame (as luzes do CSM, o `CFG`). Nenhum consumidor precisa de
      fiação nova — que é como nasce o andaime-que-vira-produto.

   O QUE SOBRA, e de onde vem cada número (censo por subtração,
   `npm run vr:censo`, mono, pose de spawn):

     frame sem sombra ....... 198 draw calls · 0,65 M tris
     custo das 4 cascatas ... +42 draw calls · +0,16 M tris   ← 17,5%

   A sombra é a maior fatia configurável, e as duas cascatas distantes são
   as que menos aparecem e mais custam: cobrem a maior área com a mesma
   resolução de mapa. Desligá-las é o corte com melhor razão entre o que
   se ganha e o que se perde — e o CSM já nasce com as luzes criadas, então
   dá para religar na saída sem reconstruir nada.

   O framebuffer da sessão é o outro botão: `setFramebufferScaleFactor` é
   o equivalente XR do `setPixelRatio`, que em XR vira no-op com aviso.
   ================================================================ */

/* Política pura: dado o alvo, quais botões e em que valor. Separada da
   aplicação para dar pra testar sem three, sem sessão e sem headset. */
export function planoDeQualidade({ cascatas = 4, agressivo = false } = {}) {
  const n = Math.max(0, Math.floor(cascatas));
  return {
    /* As DISTANTES saem: no CSM as cascatas vão da mais próxima para a mais
       longe, e as últimas cobrem a maior área com o mesmo tamanho de mapa —
       muito custo, pouca sombra visível. Duas próximas seguram a sombra que
       o jogador realmente enxerga em volta dele. */
    cascatasLigadas: n <= 2 ? n : (agressivo ? 1 : 2),
    maxFar: agressivo ? 60 : 90,
    /* 0,9 corta ~19% dos pixels e é imperceptível; abaixo disso o texto do
       HUD começa a sofrer, e legibilidade é requisito de loja. */
    framebuffer: agressivo ? 0.8 : 0.9,
    /* Foveação alta borra a periferia inteira (o three nasce em 1.0, o
       máximo, e foi assim que o jogo rodou até agora). 0,2 mantém o centro
       nítido; no modo agressivo 0,4 ainda é bem melhor que o padrão. */
    foveacao: agressivo ? 0.4 : 0.2,
    /* ---- GRAMA: LOD DE LÂMINA, e NADA ALÉM DISSO ------------------------
       Anel (distância de Chebyshev em chunks de 10 m) a partir do qual a
       lâmina troca a geometria de 4 para 2 segmentos de altura. Base, meio e
       ponta caem nos MESMOS pontos; some a subdivisão intermediária, que a
       essa distância é sub-pixel (js/grass.js). É por isso que isto NÃO é o
       vetor de wallhack que o resto do arquivo recusa: a contagem de lâminas,
       a altura sorteada e o raio do tapete não são tocados — e há caso
       medindo os três em test/xr-quality.test.js.

       1, e não um número inventado: é o mesmo anel que o perfil de CELULAR
       (js/config.js, MOBILE_CFG.GRASS_LOD_RING) já leva a hardware real. O
       desktop usa 4.

       Quanto paga, medido em sessão immersive-vr (IWER), mundo congelado com
       `MP.setTimeScale(0)`, sombra desligada, GLB do Guardião carregado, seed
       424242, spread 0 nas 9 amostras, A/B DENTRO da mesma sessão (comparar
       absoluto entre execuções é o erro que já produziu o "não atribuído
       −1144" nesta frente). Triângulos ESTÉREO da grama, por subtração:

         pose      anel 4 (desktop)   anel 1 (preset)      Δ
         spawn        964 800            699 480       −265 320  (−27,5%)
         cidade       546 720            402 000       −144 720  (−26,5%)
         castelo      868 320            619 080       −249 240  (−28,7%)

       ZERO, e o número veio da MEDIÇÃO, não do gosto. A distribuição que
       fechava a pose de CASTELO era 0-1 completa / 2 reduzida / 3+ mínima;
       medida a pose de SPAWN — que é pior, com 78 chunks no frustum contra 70
       e o dobro de chunks no primeiro anel — ela estourava o teto em 11 833
       triângulos por olho. O anel completo teve que descer de 1 para 0.

       É o degrau CERTO para ceder, e por isso: a lâmina de 2 segmentos guarda
       base, MEIO e ponta exatamente sobre a curva (desvio máximo de 1,1 cm em
       y=0,25 e y=0,75), enquanto a de 1 segmento perde o meio. Ceder o limiar
       4→2 custa quase nada; ceder o 2→1 é o que se quis proteger, e ele fica
       onde estava, no anel 3 (~25 m).

       Negativo nunca — aí deixaria de ser LOD por distância e a grama que o
       jogador encosta a mão perderia detalhe. */
    anelGrama: 0,
    /* ---- SEGUNDO ANEL: onde entra a lâmina MÍNIMA (1 segmento, 2 tris) ----
       Um anel só não bastava. Com dois degraus (4 e 2 segmentos) o PISO da
       grama na pose de castelo é 281 400 triângulos por olho, e o orçamento
       que sobra depois do resto do mundo é 197 547: não existia distribuição
       que coubesse — a conta dava 2,8 triângulos por lâmina e o degrau mais
       barato custava 4.

       Com o terceiro degrau a distribuição existe: anel 0 completo, anéis 1-2
       reduzidos, do anel 3 (~25 m) para fora no mínimo. Este 2 é o maior
       (isto é, o mais conservador) que ainda cabe em 500 k na PIOR pose
       medida — spawn, 78 chunks no frustum. Com 3 a pior pose estoura.

       Por que 25 m é seguro para a lâmina reta: a flecha da curvinha
       `z = y²·0,18` é 4,5 cm no meio da lâmina; a 25 m, com o frustum do
       Quest 3, isso é fração de pixel. E o que esconde alguém deitado àquela
       distância é a DENSIDADE de lâminas, não a curvatura de cada uma — está
       medido em pixel contra um alvo do tamanho de um corpo deitado. */
    anelGramaMinima: agressivo ? 1 : 2,
  };
}

/* DA FRENTE PARA TRÁS POR FAIXAS, e dentro da faixa POR PROGRAMA.

   A versão anterior era só da frente para trás, para poupar pixel que um prédio
   vai tapar. Medido no Quest 3 de verdade, quem falta é o PROCESSADOR, e aquela
   ordem intercalava materiais: a cada troca de programa o three reenvia as luzes,
   as matrizes de sombra e as cascatas.

   A faixa é quatro vezes maior a cada uma: a arma e a parede da frente continuam
   vindo antes do que tapam. Dentro dela a ordem é programa, material, com/sem cor
   por instância (o mesmo material nas duas formas troca de programa a cada
   objeto) e só então a distância. Trocas de programa por quadro contra a ordem só
   por distância: canhão 162 → 102, spawn 111 → 87, cidade 97 → 87, castelo
   62 → 56. Na placa não perdeu nada (scripts/vr-gpu.js: só por distância custa
   −1 % a +14 % em relação a esta).

   `z` é o do three: profundidade em METROS (sem dividir por w); negativo é centro
   atrás da câmera, de quem cerca o jogador, e sai primeiro. O chão é uma malha
   só, do tamanho do mapa: fica por último (`renderOrder` em game.js).

   A GRAMA VEM DEPOIS DE TUDO QUE É SÓLIDO, antes só do chão. Em VR ela é uma malha
   por detalhe com o centro na ORIGEM DO MUNDO, e era essa distância que valia:
   conforme o lugar e o lado para onde se olha, ela saía antes dos prédios e pagava
   o pixel que eles tapavam em seguida. A imagem é a mesma (test/xr-lote-cena). */
const GRAMA = 'tapeteDeGrama', ordemDe = a => a.renderOrder || (a.object.name === GRAMA ? 0.8 : 0);
/* só por distância: a régua de scripts/vr-gpu.js e dos testes */
export const daFrentePraTras = (a, b) =>
  a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id;
const faixaDe = z => (z < 1 ? 0 : (33 - Math.clz32(z)) >> 1);   // < 1 m, 1–4, 4–16, 16–64, 64–256, 256–1024
export function criarOrdemDeDesenho(programaDoMaterial, faixa = faixaDe, quadro = () => 0) {
  /* id do material → id do programa, perguntado uma vez por quadro: a cada comparação custaria mais que a troca, e
     guardado para sempre a ordem ficava velha quando uma luz acende (cada material passa a usar outro programa) */
  const programa = [], visto = [];
  const de = m => {
    const q = quadro();
    if (visto[m.id] !== q || !programa[m.id]) { visto[m.id] = q; programa[m.id] = programaDoMaterial(m) || 0; }
    return programa[m.id];
  };
  return (a, b) => a.groupOrder - b.groupOrder || ordemDe(a) - ordemDe(b)
    || faixa(a.z) - faixa(b.z)
    || (a.material === b.material ? 0 : de(a.material) - de(b.material) || a.material.id - b.material.id)
    || (a.object.instanceColor ? 1 : 0) - (b.object.instanceColor ? 1 : 0)
    || a.z - b.z || a.id - b.id;
}

/* A CASCATA DISTANTE ESPERA. Com duas cascatas em VR, a segunda (dos ~30 m em
   diante) era refeita em TODO quadro; no monitor, com três distantes em rodízio,
   cada uma é refeita a cada três. Aqui vale a mesma cadência, e virar a cabeça ou
   andar antecipa: a sombra guardada não treme (mapa e matriz são do mesmo
   instante), mas só cobre o que a câmera via, com uma sobra. */
const ESPERA_QUADROS = 3, GIRO_COS = Math.cos(4 * Math.PI / 180), ANDOU_M2 = 0.5 * 0.5;
export function criarEsperaDaCascata() {
  const u = { n: Infinity, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0 };
  return m => {   // m = os 16 números da matriz de mundo da câmera; true = pode esperar
    const girou = m[8] * u.fx + m[9] * u.fy + m[10] * u.fz < GIRO_COS;
    const dx = m[12] - u.x, dy = m[13] - u.y, dz = m[14] - u.z;
    if (++u.n < ESPERA_QUADROS && !girou && dx * dx + dy * dy + dz * dz < ANDOU_M2) return true;
    u.n = 0; u.x = m[12]; u.y = m[13]; u.z = m[14]; u.fx = m[8]; u.fy = m[9]; u.fz = m[10];
    return false;
  };
}

/* O QUE NÃO PASSA DE DOIS PIXELS DE LARGURA NÃO VIRA COMANDO. Roda, farol e parafuso de carro a
   400 m eram desenhados um a um, duas vezes por quadro. O corte mora no teste que
   o three já faz para cada malha (`Frustum.intersectsObject`): nenhum percurso a
   mais no grafo e nada escrito no objeto, então raio, bala e quem lê `visible`
   não percebem. Vale também para a sombra do mesmo objeto.

   Medido no tamanho de olho do Quest 3 (1512 × 1584): canhão 575 → 503 comandos
   por quadro, cidade 314 → 290, spawn 387 → 373, e nenhum pixel diferente.

   GENTE NUNCA ENTRA NO CORTE: quem tem esqueleto na família (jogador, inimigo,
   bicho e a arma na mão deles) é desenhado inteiro a qualquer distância. */
const RAIO_MINIMO_PX = 1;
export function criarCorteDoMiudo({ Frustum, Sphere }, renderer, raioPx = RAIO_MINIMO_PX) {
  const proto = Frustum.prototype, original = proto.intersectsObject, esfera = new Sphere();
  const gente = new WeakMap();   // raiz na cena → { sim, ate }; o modelo chega depois da raiz, então o "não" vence
  let quadro = -1, x = 0, y = 0, z = 0, k2 = 0;
  const raizDe = o => { while (o.parent && o.parent.parent) o = o.parent; return o; };
  function ehGente(o) {
    const raiz = raizDe(o), g = gente.get(raiz);
    if (g && (g.sim || quadro < g.ate)) return g.sim;
    let sim = false; raiz.traverse(f => { if (f.isSkinnedMesh || f.isBone) sim = true; });
    gente.set(raiz, { sim, ate: quadro + 120 });
    return sim;
  }
  function olhar() {
    quadro = renderer.info.render.frame;
    const olho = renderer.xr.getCamera().cameras[0];
    if (!olho || !olho.viewport) { k2 = 0; return; }
    const m = olho.matrixWorld.elements, k = olho.projectionMatrix.elements[5] * olho.viewport.w / 2 / raioPx;
    x = m[12]; y = m[13]; z = m[14]; k2 = k * k;
  }
  proto.intersectsObject = function (objeto) {
    if (objeto.count === 0 && objeto.isInstancedMesh) return false;   // nenhuma instância: preparava o material para desenhar nada
    if (!original.call(this, objeto)) return false;
    if (quadro !== renderer.info.render.frame) olhar();
    if (!k2) return true;
    esfera.copy(objeto.boundingSphere || objeto.geometry.boundingSphere).applyMatrix4(objeto.matrixWorld);
    const c = esfera.center, dx = c.x - x, dy = c.y - y, dz = c.z - z;
    return esfera.radius < 0 || esfera.radius * esfera.radius * k2 >= dx * dx + dy * dy + dz * dz || ehGente(objeto);
  };
  return () => { proto.intersectsObject = original; };
}

export function createXrQuality({ renderer, getCsm = () => null, CFG = null, scene = null, THREE = null, foveacao = null }) {
  let devolverMiudo = null;
  const cascataEspera = criarEsperaDaCascata();
  let salvo = null;
  let nitidez = null;   // escala escolhida pelo jogador; null = a do preset
  /* PREGUIÇOSO de propósito: o CSM do jogo nasce depois desta fábrica, e
     receber o objeto pronto cairia na zona morta do `const`. */
  const oCsm = () => (typeof getCsm === 'function' ? getCsm() : null);

  /* CASCATA A MENOS É SOL A MENOS, não sol sem sombra. Apagar só o
     `castShadow` das distantes fazia o shader do CSM tratá-las como luz
     direcional comum: iluminavam o mundo inteiro, sem sombra, e o sol do
     headset valia 2,25× (test/xr-luz-do-quadro.test.js). A lista encurta de
     verdade, e `CSM_CASCADES` junto: é ele que diz ao shader qual cascata é a
     ÚLTIMA, a que ilumina dali até o fim do mundo. */
  let foraDaSessao = [];
  function recontarCascatas(csm) {
    if (typeof csm.updateFrustums !== 'function') return;   // dublê de teste
    csm.cascades = csm.lights.length;
    for (const m of csm.shaders.keys()) {
      m.defines.CSM_CASCADES = csm.cascades;
      m.needsUpdate = true;
    }
    csm.updateFrustums();
  }
  function tirarCascatas(csm, luzes, n) {
    if (!csm || luzes.length <= n) return;
    foraDaSessao = luzes.splice(Math.max(1, n));
    for (const l of foraDaSessao) l.visible = false;
    recontarCascatas(csm);
  }
  function devolverCascatas(csm) {
    if (!csm || !foraDaSessao.length) return;
    for (const l of foraDaSessao) { l.visible = true; csm.lights.push(l); }
    foraDaSessao = [];
    recontarCascatas(csm);
  }

  /* VIDRO DOS DOIS LADOS, UM PASSE. Transparente com as duas faces, o three
     desenha duas vezes (costas e frente) e marca o material como NOVO a cada uma:
     a chave do programa é remontada quatro vezes por quadro em VR, por objeto. Só
     o vidro do carro cai nisso. */
  let vidros = [];
  function vidroNumPasseSo(liga) {
    if (!liga) { for (const m of vidros) m.forceSinglePass = false; vidros = []; return; }
    if (!scene) return;
    scene.traverse(o => {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m && m.transparent && m.side === 2 && m.forceSinglePass === false) { m.forceSinglePass = true; vidros.push(m); }
      }
    });
  }

  /* A ESCALA DO FRAMEBUFFER vale para a sessão que VAI abrir: o three a lê
     dentro do `setSession`. Ela era escrita em `aplicar()`, com a sessão já no
     ar, e nunca valeu — o headset desenhava em 1,0 e o preset dizia 0,9. */
  function prepararSessao() {
    if (!renderer.xr.setFramebufferScaleFactor) return null;
    const f = nitidez || planoDeQualidade().framebuffer;
    renderer.xr.setFramebufferScaleFactor(f);
    return f;
  }

  /* O QUE `aplicar` MUDA NA CHAVE DO PROGRAMA, para o aquecimento (js/prewarm.js)
     compilar ainda no monitor o que a sessão vai pedir: as cascatas que saem, a
     contagem que o shader lê e o vidro num passe — só o que está na cena: o que entra
     depois (a nave, o gás) é desenhado nos dois passes. Dentro da sessão já está aplicado. */
  const naCena = o => { while (o && o.parent) o = o.parent; return !!o && o === scene; };
  function naSessao() {
    if (salvo) return { fora: [], vestir: null };
    const csm = oCsm(), luzes = (csm && csm.lights) || [];
    const n = Math.max(1, planoDeQualidade({ cascatas: luzes.length }).cascatasLigadas);
    return {
      fora: luzes.slice(n),
      vestir(m, o = null) {
        const d = m.defines, tem = d && d.CSM_CASCADES, vidro = m.transparent && m.side === 2 && m.forceSinglePass === false && (!o || naCena(o));
        if (tem) d.CSM_CASCADES = Math.min(n, luzes.length);
        if (vidro) m.forceSinglePass = true;
        return () => { if (tem) d.CSM_CASCADES = tem; if (vidro) m.forceSinglePass = false; };
      },
    };
  }

  function aplicar(opts = {}) {
    if (salvo) return salvo;                      // já dentro: não empilha
    const csm = oCsm();
    const luzes = (csm && csm.lights) || [];
    salvo = {
      castShadow: luzes.map(l => l.castShadow),
      maxFar: csm ? csm.maxFar : null,
      csmMaxFarCfg: CFG ? CFG.CSM_MAX_FAR : null,
      foveacao: renderer.xr.getFoveation ? renderer.xr.getFoveation() : null,
      /* O QUE ESTAVA VALENDO, não o padrão de desktop: num celular o
         `applyMobileCfg` já deixou 1 aqui antes de a grama nascer, e devolver
         4 na saída PIORARIA o quadro de quem ficou no celular. */
      grassLodRingCfg: CFG ? CFG.GRASS_LOD_RING : null,
      /* O segundo anel NÃO MORA no js/config.js: fora da sessão ele não
         existe, e é a AUSÊNCIA dele que faz o desktop não ter degrau mínimo.
         Por isso restaurar precisa saber se a chave existia — reescrevê-la
         com `undefined` deixaria um campo fantasma no CFG para sempre. */
      grassLodFarTinha: CFG ? Object.prototype.hasOwnProperty.call(CFG, 'GRASS_LOD_RING_FAR') : false,
      grassLodFarCfg: CFG ? CFG.GRASS_LOD_RING_FAR : undefined,
    };
    const p = planoDeQualidade({ cascatas: luzes.length, ...opts });
    if (csm) csm.maxFar = p.maxFar;               // antes: os frustums saem dele
    tirarCascatas(csm, luzes, p.cascatasLigadas);
    if (CFG) CFG.CSM_MAX_FAR = p.maxFar;          // quem recalcula lê daqui
    /* GRAMA: sem fiação nova. `js/grass.js` relê `CFG.GRASS_LOD_RING` a cada
       `atualizarLods()`, que roda dentro do `Grass.update()` que o game.js já
       chama uma vez por frame — o mesmo canal do CSM_MAX_FAR logo acima.
       Preset de sessão que precisa de condutor novo é como nasce o
       andaime-que-vira-produto; aqui não há condutor nenhum a inventar. */
    if (CFG) {
      CFG.GRASS_LOD_RING = p.anelGrama;
      CFG.GRASS_LOD_RING_FAR = p.anelGramaMinima;
    }
    if (renderer.xr.setFoveation) renderer.xr.setFoveation(foveacao || p.foveacao);
    if (renderer.setOpaqueSort) {
      const doThree = m => { const p = renderer.properties && renderer.properties.get(m).currentProgram; return p ? p.id : 0; };
      renderer.setOpaqueSort(criarOrdemDeDesenho(doThree, undefined, () => renderer.info.render.frame));
    }
    vidroNumPasseSo(true);
    if (THREE) devolverMiudo = criarCorteDoMiudo(THREE, renderer);
    return { ...p, aplicado: true };
  }

  /* RESTAURAR NÃO É OPCIONAL. Sair da sessão e continuar jogando no monitor
     com duas cascatas desligadas é regressão de PC introduzida por VR. */
  function restaurar() {
    if (!salvo) return false;
    const csm = oCsm();
    if (csm && salvo.maxFar !== null) csm.maxFar = salvo.maxFar;
    devolverCascatas(csm);
    const luzes = (csm && csm.lights) || [];
    for (let i = 0; i < luzes.length; i++) {
      if (salvo.castShadow[i] !== undefined) luzes[i].castShadow = salvo.castShadow[i];
    }
    if (CFG && salvo.csmMaxFarCfg !== null) CFG.CSM_MAX_FAR = salvo.csmMaxFarCfg;
    /* O vazamento da grama é o mais silencioso dos três: o monitor ficaria com
       a lâmina de 2 segmentos a partir do primeiro anel PARA SEMPRE, e nada no
       console diria nada. Há caso saindo da sessão de verdade (`XR.exit()`)
       e lendo o LOD de cada chunk depois. */
    if (CFG && salvo.grassLodRingCfg !== null) CFG.GRASS_LOD_RING = salvo.grassLodRingCfg;
    if (CFG) {
      if (salvo.grassLodFarTinha) CFG.GRASS_LOD_RING_FAR = salvo.grassLodFarCfg;
      else delete CFG.GRASS_LOD_RING_FAR;   // volta a NÃO EXISTIR, que é o desktop
    }
    if (renderer.xr.setFoveation && salvo.foveacao !== null) renderer.xr.setFoveation(salvo.foveacao);
    if (renderer.setOpaqueSort) renderer.setOpaqueSort(null);   // a do three
    vidroNumPasseSo(false);
    if (devolverMiudo) { devolverMiudo(); devolverMiudo = null; }
    salvo = null;
    return true;
  }

  return {
    aplicar, restaurar, prepararSessao, naSessao,
    /* só vale na PRÓXIMA entrada, e o painel diz isso ao jogador */
    preferirNitidez(v) { nitidez = Number.isFinite(v) && v >= 0.7 && v <= 1.3 ? v : null; },
    get dentro() { return !!salvo; },
    /* game.js pergunta antes de refazer a cascata distante; fora da sessão, nunca espera */
    cascataPodeEsperar: camera => !!salvo && cascataEspera(camera.matrixWorld.elements),
  };
}
