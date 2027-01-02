//# allFunctionsCalledOnLoad
/* ================================================================
   PREWARM — linkagem antecipada de programas WebGL e upload de textura.

   Por que existe: o three só compila o programa de um material na
   PRIMEIRA vez que ele é renderizado. Com 166 materiais no jogo, a
   primeira granada, o primeiro esqueleto e a primeira explosão da
   cidade linkam shader no meio do frame — 30 a 200 ms de congelamento
   exatamente durante o tiroteio. É o "travamento" que o jogador vê,
   diferente de FPS baixo constante.

   A cura é pagar esse custo em janela segura (boot, lobby, contagem
   regressiva), onde ninguém sente. Este módulo não muda um pixel do
   visual: só antecipa trabalho que aconteceria de qualquer jeito.

   Limite conhecido e honesto DO `flush`: `renderer.compile` não prepara os
   materiais de profundidade do shadow map — ele só chama prepareMaterial
   no material do próprio objeto. Objetos que entram na cena depois ainda
   podem linkar o programa de sombra no primeiro frame em que projetam
   sombra — por isso `schedule`/`flush` existem, pra levar os GLBs
   tardios de volta a uma janela segura. A `fatia` (mais abaixo) prepara, com um
   material igual ao do three: em VR a sombra nasce com outra contagem de luzes.

   POR QUE O `compile` NÃO BASTA, E O QUE SE FAZ (`sombras`, abaixo). A fusão do
   corpo dos inimigos (js/meshutils.js:fuseBody) criou a permutação
   MeshDepthMaterial+USE_SKINNING, que antes não existia: nenhum rig do
   jogo projetava sombra. Ela É de fato invisível pro compile — um
   `flush()` sozinho não acrescenta nenhum programa de profundidade.
   Só que ela JÁ nasce na janela do menu: em boot cru, sem QA e sem
   nenhum clique, `renderer.info.programs` mostra os 2 programas
   `depth`+skinning por volta do frame 40 (3 de 3 execuções), muito antes
   de o jogador conseguir começar a partida — o menu renderiza a cena do
   mundo com as cascatas do CSM, e os inimigos caem na cascata 0.

   No monitor isso bastou por meses. Deixou de bastar no headset, onde a
   contagem de luzes muda com o mundo já de pé e quase tudo está no lote
   (js/lotecena.js): o tipo mais comum de sombra só aparecia no meio da
   partida. Aquecer com sósias e um `shadowMap.render` à parte foi recusado
   por mexer nas entranhas do renderer; `sombras` só tira o corte pela vista
   de um objeto da cena, e o quadro do menu faz o resto.
   ================================================================ */

/* Texturas moram em props variadas (map, normalMap, emissiveMap,
   uniforms de ShaderMaterial...). Varrer por `isTexture` cobre todas
   sem precisar manter uma lista que envelhece. */
function collectTextures(material, out) {
  for (const key in material) {
    const value = material[key];
    if (value && value.isTexture) out.add(value);
  }
  const uniforms = material.uniforms;
  if (uniforms) {
    for (const key in uniforms) {
      const value = uniforms[key] && uniforms[key].value;
      if (value && value.isTexture) out.add(value);
    }
  }
}

/* `palco` (Scene vazia), `olhoDoEnsaio` (câmera), `novaProfundidade` e `alvoDaSombra`
   só servem a `fatia`; sem eles, o módulo faz o de sempre: warm, schedule e flush. */
export function createPrewarm({ renderer, scene, camera, alvo = null, palco = null, olhoDoEnsaio = null, novaProfundidade = null, alvoDaSombra = alvo }) {
  const warmed = new Set();          // uuids já linkados
  const queue = [];                  // raízes que chegaram em hora ruim
  let emCurso = 0;                   // as que o flush já tirou da fila e ainda não aqueceu
  const stats = { runs: 0, materials: 0, textures: 0, errors: 0, lastMs: 0, variantes: 0 };

  function collectNew(root) {
    const materials = [];
    const textures = new Set(), novos = new Set(), donos = [];
    if (!root || typeof root.traverse !== 'function') return { materials, textures, donos };
    /* GLB meio carregado ou nó já descartado pode explodir no traverse. O
       loop chama isto SEM await: deixar rejeitar viraria unhandledrejection
       no console do jogador por causa de uma otimização. */
    try {
      root.traverse(object => {
        const material = object && object.material;
        if (!material) return;
        const list = Array.isArray(material) ? material : [material];
        for (const m of list) {
          if (!m || warmed.has(m.uuid)) continue;
          warmed.add(m.uuid);
          materials.push(m); novos.add(m);
          collectTextures(m, textures);
        }
        if (list.some(m => novos.has(m))) donos.push(object);
      });
    } catch (e) {
      stats.errors++;
    }
    return { materials, textures, donos };
  }
  /* Só quem veste material novo vai ao `compile`. Com a raiz inteira, um GLB que
     chegasse com a cidade no chão ligava de novo a cena toda na contagem de luzes
     daquela hora: 25 programas e meio segundo de tela parada no fim da partida. */
  const soEstes = objetos => ({ traverseVisible() {}, traverse(fn) { for (const o of objetos) fn(o); } });

  /* O ALVO entra na chave do programa: tone mapping e espaço de cor saem do
     render target em que se desenha. O jogo desenha a cena no buffer do
     pós-processamento (linear, sem tone mapping); compilado contra a TELA, o
     programa saía com outra chave e o quadro de verdade compilava tudo de
     novo — medido: os programas de "Mercado", "eyes", "02_-_Default"
     relinkando na queda da cidade com a variante já "aquecida". `alvo()`
     devolve o target do desenho real (null = tela). O `compile` roda
     síncrono dentro de `compileAsync`, então o target volta antes da espera. */
  function compilarAgora(root) {
    const anterior = renderer.getRenderTarget ? renderer.getRenderTarget() : null;
    try {
      if (alvo && renderer.setRenderTarget) renderer.setRenderTarget(alvo() || null);
      if (typeof renderer.compileAsync === 'function') return renderer.compileAsync(root, camera, scene);
      if (typeof renderer.compile === 'function') renderer.compile(root, camera, scene);
      return null;
    } finally {
      if (alvo && renderer.setRenderTarget) renderer.setRenderTarget(anterior);
    }
  }

  /* Nunca propaga: prewarm é otimização. Se o contexto GL sumiu ou o
     ambiente é headless, o jogo tem que continuar rodando igual. */
  async function compile(root) {
    if (!renderer) return;
    try {
      await compilarAgora(root);
    } catch (e) {
      stats.errors++;
    }
  }

  function uploadTextures(textures) {
    if (!renderer || typeof renderer.initTexture !== 'function') return 0;
    let done = 0;
    for (const texture of textures) {
      try { renderer.initTexture(texture); done++; } catch (e) { stats.errors++; }
    }
    return done;
  }

  /* O MODELO QUE CHEGA COM O JOGO ANDANDO, UM PROGRAMA POR QUADRO. O `warm` liga todos de uma vez: montar o texto de um
     programa e entregá-lo ao driver são 9 a 28 ms num processador 4× mais lento, e um carro traz até três, fora as
     texturas, que subiam todas juntas depois (no pior quadro da chegada da frota, mediana de 64 ms de programa contra 27
     um por vez, e 29 a 32 de textura contra 12 a 19). Aqui, a cada quadro, UM passo: as peças até a primeira que liga programa novo (as outras dividem programa e
     saem de graça), ou a espera do driver, ou a primeira leitura de um programa pronto (uniformes e atributos: o que o
     primeiro desenho dele faria, com a conferência de erro, esperando a placa), ou uma textura. A chave é a do desenho
     de verdade (o alvo do pós, as luzes da cena), e a promessa só cumpre com tudo pronto: quem chama troca o corpo
     provisório depois. Enquanto o driver liga o de um modelo, o passo do quadro é do modelo seguinte. Sem quadro (segundo
     plano, e o headset, que para os quadros da janela) quem anda é o relógio: depois de
     SEM_QUADRO_MS sem um, a cada 50 ms até o quadro voltar. Mais curto que isso, um quadro de 300 ms ganhava dois passos. */
  const estreias = [], SEM_QUADRO_MS = 1000;
  let semQuadro = false;
  let estreiaNoQuadro = false;
  const programas = () => ((renderer.info && renderer.info.programs) || []).length;
  /* o transparente dos dois lados são DOIS programas (o three o desenha costas e frente, e liga os dois no mesmo
     `compile`): aqui cada lado é uma peça, com o lado que o desenho dele vai pedir */
  function pecasDe(donos, novos) {
    const pecas = [], vistas = new Set();
    for (const o of donos) for (const m of lista(o.material)) {
      const k = m && chaveDe(o, m);
      if (!m || !novos.has(m) || vistas.has(k)) continue;
      vistas.add(k);
      if (m.transparent && m.side === 2 && !m.forceSinglePass) pecas.push([o, m, 1], [o, m, 0]);
      else pecas.push([o, m, m.side]);
    }
    return pecas;
  }
  function compilarPeca1([o, m, lado]) {
    const anterior = renderer.getRenderTarget ? renderer.getRenderTarget() : null, dele = m.side;
    try {
      if (alvo && renderer.setRenderTarget) renderer.setRenderTarget(alvo() || null);
      m.side = lado;
      renderer.compile(folha(o, m), camera, scene);
      return renderer.properties.get(m).currentProgram;
    } finally {
      m.side = dele;
      if (alvo && renderer.setRenderTarget) renderer.setRenderTarget(anterior);
    }
  }
  function passoDaEstreia() {
    estreiaNoQuadro = false;
    const e = estreias.find(e => e.i < e.pecas.length || e.progs.every(p => !p.isReady || p.isReady()));
    if (!estreias.length) {
      // sem estreia, UMA leitura do que o `warm` ligou (o clique chega antes de o menu lê-los todos)
      try { ler(agora() + 2, 1); } catch (x) { stats.errors++; porLer.length = 0; }
      if (porLer.length) agendarEstreia();
      return;
    }
    if (e) try {
      if (e.i < e.pecas.length) {
        const antes = programas(), t = agora();
        while (e.i < e.pecas.length && programas() === antes && agora() - t < 2) {
          const p = compilarPeca1(e.pecas[e.i++]);
          if (p && !e.progs.includes(p)) e.progs.push(p);
        }
      } else if (e.lidos < e.progs.length) {
        const p = e.progs[e.lidos++];
        p.getUniforms(); p.getAttributes();
      } else if (e.texturas.length) {
        renderer.initTexture(e.texturas.shift()); stats.textures++;
      } else { estreias.splice(estreias.indexOf(e), 1); stats.runs++; stats.materials += e.materiais; e.ok(true); }
    } catch (x) {
      stats.errors++; estreias.splice(estreias.indexOf(e), 1); e.ok(false);
    }
    if (estreias.length) agendarEstreia();
  }
  function agendarEstreia() {
    if (estreiaNoQuadro) return;
    estreiaNoQuadro = true;
    let foi = false;
    const passo = doRelogio => { if (foi) return; foi = true; semQuadro = doRelogio; clearTimeout(relogio); passoDaEstreia(); };
    const relogio = setTimeout(passo, semQuadro ? 50 : SEM_QUADRO_MS, true);
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => passo(false));
  }
  /* o material que outra estreia ainda liga: o segundo carro do mesmo modelo divide o material com o primeiro, e entrava
     na cena (o material já conhecido) antes de o programa dele existir, que então ligava no desenho */
  const ligando = new Map();   // material → promessa da estreia dele
  function estrear(root) {
    const esperar = new Set();
    try { root.traverse(o => { for (const m of lista(o.material)) if (m && ligando.has(m)) esperar.add(ligando.get(m)); }); } catch (e) { stats.errors++; }
    const { materials, textures, donos } = collectNew(root);
    if (renderer && materials.length && typeof renderer.compile === 'function') {
      const nova = new Promise(ok => {
        estreias.push({ pecas: pecasDe(donos, new Set(materials)), i: 0, progs: [], lidos: 0, texturas: [...textures].filter(t => t.image && !t.isRenderTargetTexture), materiais: materials.length, ok });
        agendarEstreia();
      });
      for (const m of materials) ligando.set(m, nova);
      nova.then(() => { for (const m of materials) if (ligando.get(m) === nova) ligando.delete(m); });
      esperar.add(nova);
    }
    return esperar.size ? Promise.all(esperar).then(r => r.every(Boolean)) : Promise.resolve(false);
  }

  /* A PRIMEIRA LEITURA DE UM PROGRAMA ESPERA A PLACA. O `compileAsync` espera o programa ficar pronto, mas não o lê: a
     leitura (uniformes, atributos e a conferência de erro, que pergunta ao driver pelo registro do programa e dos dois
     shaders) ficava para o primeiro desenho. A arma, o acabamento dela e o que o menu não mostra eram lidos no primeiro
     quadro do jogo: 3 a 5 leituras, 20 a 92 ms dele num processador 4× mais lento. As fatias do menu (`fatia`) só liam o
     programa que elas mesmas ligavam, e o que o `warm` já tinha ligado vinha pronto para elas, sem leitura. Aqui cada
     programa que o `warm` liga espera numa fila e é lido já pronto: nas fatias do menu (um terço delas), e fora delas um por
     quadro. O `pronto` conta a fila: quem clica cedo espera o menu lê-la (até o teto de 1 s do solo), e o menu lento de um
     celular deixava 30 a 50 por ler. */
  const porLer = [], lidos = new WeakSet();
  function paraLer(materials) {
    const { properties } = renderer;
    if (!properties) return;
    for (const m of materials) {
      const progs = properties.get(m).programs;
      if (progs) for (const p of progs.values()) if (!lidos.has(p)) { lidos.add(p); porLer.push(p); }
    }
    if (porLer.length) agendarEstreia();
  }
  function ler(fim, n = Infinity) {
    for (let i = 0; i < porLer.length && n > 0 && agora() < fim; ) {
      const p = porLer[i];
      if (!p.program) { porLer.splice(i, 1); continue; }        // o three já o descartou
      if (p.isReady && !p.isReady()) { i++; continue; }
      porLer.splice(i, 1); n--;
      p.getUniforms(); p.getAttributes();                       // o que o menu já desenhou está lido: sai de graça
    }
  }

  async function warmRoot(root) { return warmNovos(collectNew(root)); }
  async function warmNovos({ materials, textures, donos }, ate = 0, quadro = 50) {
    const started = (typeof performance !== 'undefined' ? performance : Date).now();
    if (!materials.length) return { materials: 0, textures: 0, ms: 0, skipped: true };
    if (ate > 0 && donos.length > 1) await aosPedacos(donos, materials, ate, quadro);
    else {
      const ligados = compile(soEstes(donos));   // o `compile` do three é síncrono: os programas já existem aqui
      paraLer(materials);                       // na fila antes da espera, senão o `pronto` não os via
      await ligados;
    }
    const uploaded = uploadTextures(textures);
    const ms = (typeof performance !== 'undefined' ? performance : Date).now() - started;
    stats.runs++;
    stats.materials += materials.length;
    stats.textures += uploaded;
    stats.lastMs = ms;
    return { materials: materials.length, textures: uploaded, ms, skipped: false };
  }

  /* O FLUSH COM O CLIQUE ESPERANDO (o solo guarda o clique até 1 s, game.js `pedirSolo`): numa rede lenta o que chegou no
     menu ainda está por ligar, e o `compile` da raiz inteira ligava tudo num quadro só (29 programas, num processador 4×
     mais lento um quadro de 450 ms, o dobro dos vizinhos). Com um prazo, os donos vão em pedaços, um por quadro, do
     tamanho que cabe nos quadros que faltam até ele: a entrada não espera mais por isso, e o que sobrar no prazo (ou no
     clique que entra antes, `acabarJa`) sai de uma vez, como antes. */
  const pedacos = new Set();
  function aosPedacos(donos, materials, ate, quadro0) {
    const p = { i: 0, esperas: [] };
    const passo = n => {
      if (p.i >= donos.length) return;
      const j = Math.min(donos.length, p.i + n);
      p.esperas.push(compile(soEstes(donos.slice(p.i, j)))); p.i = j;
      if (p.i >= donos.length) { pedacos.delete(p); paraLer(materials); }
    };
    p.acabar = () => passo(Infinity);
    pedacos.add(p);
    return new Promise(ok => {
      /* o quadro que falta se mede SEM o pedaço: com ele, pedaço grande alongava o quadro, e o quadro longo pedia pedaço maior */
      /* o 1º pedaço usa o quadro que o jogo mediu antes dele (`quadro0`): com 50 ms de palpite e quadros de 300, ele
         levava 3 de 30 e deixava 27 para o único quadro seguinte */
      let antes = 0, gasto = 0, quadro = Math.max(16, quadro0 || 50);
      const vez = () => {
        const t = agora();
        if (antes) quadro = Math.max(16, t - antes - gasto);
        antes = t;
        /* os quadros que faltam CONTAM este: sem ele, com 450 ms por vir e quadros de 300 ms sobrava um quadro, e 28 de 30 caíam juntos */
        passo(Math.ceil((donos.length - p.i) / (1 + Math.max(0, Math.floor((ate - t) / quadro)))));
        gasto = agora() - t;
        if (p.i < donos.length) { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(vez); else setTimeout(vez, 16); }
        else Promise.all(p.esperas).then(ok, ok);
      };
      vez();
      // sem quadro (aba escondida) o prazo vale pelo relógio
      setTimeout(() => { if (p.i < donos.length) { p.acabar(); Promise.all(p.esperas).then(ok, ok); } }, Math.max(0, ate - agora()));
    });
  }

  /* CONTEXTOS (2026-12-24). O three guarda um programa por material POR situação
     de desenho, e duas situações do jogo trocavam todos de uma vez no quadro
     seguinte:
     • a CONTAGEM DE LUZES: a nave (+4), a cidade caída (+2 ruínas, +1 explosão) —
       14 a 24 programas e 188 a 288 ms por troca (RTX 3050);
     • ENTRAR EM VR: o alvo deixa de ser o buffer do pós, saem duas cascatas de sol
       e o vidro passa a um passe — 68 a 126 programas, até 1,3 s de imagem
       congelada, e a partida do BR em VR começava com as contagens dela só do monitor.
     Cada contexto diz como o quadro dele vai ser desenhado, e as peças são
     compiladas UMA a uma no tempo que o quadro tem de folga. As luzes entram num
     `palco` à parte (a lista, não o objeto): a cena não é tocada, e o three não
     percorre os ~4 000 nós dela a cada peça.
       { id, luzes: [extras], fora: [luzes que saem], alvo: () => target,
         vestir: (material, objeto) => desfazer, miniatura: target 1×1 com a mesma chave,
         familia: nome comum aos que só diferem nas luzes,
         prova: target 1×1 com o formato do desenho, estreiam: () => malhas }
     `miniatura` liga o ENSAIO: o que foi entregue por `schedule` e todo corpo com
     ossos é desenhado uma vez nela: a geometria e a textura de ossos sobem à placa
     ali, não ao sentar.
     `prova`: cada programa pronto é DESENHADO uma vez nela. O driver ainda termina o
     programa no primeiro desenho: na queda da cidade todos trocam de conta juntos, e
     os ~50 de uma vez seguravam a tela do PC por até 400 ms sem nada para ligar.
     `estreiam`: quem só aparece com este contexto (as ruínas): malha por malha, a
     geometria sobe e os atributos ficam ligados. */
  const NOS_POR_VEZ = 1200;        // nós da cena por varredura
  const agora = () => (typeof performance !== 'undefined' ? performance : Date).now();
  const estados = new Map();       // id → { feitos, vistos, espera, fila, resto, grupos, lidas }
  /* UMA PEÇA POR PROGRAMA PRIMEIRO. As ~500 peças da cena dão ~110 programas, e quem
     divide o programa num contexto divide nos outros da mesma família (só muda a
     conta de luzes). O 1º contexto da família diz quem divide com quem; nos outros
     vai um de cada, e as repetidas (`resto`: só o cadastro do material no three, sem
     programa novo) ficam para o fim. Com o processador 4x mais lento, as contagens
     da partida do BR não ficavam prontas em 30 s de menu. */
  const familias = new Map();      // família → Map(chave da peça → programas dela)
  const soltas = new Map();        // chave → { o, m } do que foi entregue (pode estar fora da cena)
  let daCena = new Map();          // o mesmo, da cena, refeito a cada varredura: quem morreu não fica preso
  const raizes = [];               // [raiz, só do headset] entregues e ainda não varridas: podem estar fora da cena
  const ensaios = [];              // malhas a desenhar uma vez, na ordem de chegada
  const depths = new Map(), vestidos = new WeakSet();
  let luzesDaCena = null, pilha = null, novas = null, luzesNovas = null, varrerEm = 0, varreduras = 0, haEnsaio = false, chegou = false;

  /* o programa depende também do OBJETO: instanciado, com cor por instância, com
     ossos, com alfa por vértice; e de projetar sombra, que é outro programa */
  const chaveDe = (o, m) => {
    const a = o.geometry && o.geometry.attributes, cor = a && a.color;
    return m.uuid + (o.isInstancedMesh ? (o.instanceColor ? 'ic' : 'i') : '') + (o.isSkinnedMesh ? 's' : '') + (o.isBatchedMesh ? 'b' : '') +
      (cor && cor.itemSize === 4 ? 'a' : '') + (o.geometry && o.geometry.morphAttributes && o.geometry.morphAttributes.position ? 'm' : '') +
      (temSombra(o) ? 'd' : '') + (m.transparent ? 't' : '');
  };
  /* `userData.sombraDepois`: a malha está no menu sem sombra e a liga no meio da
     partida (a caixa de suprimento, js/eventosdesenho.js) */
  const temSombra = o => o.castShadow || !!(o.userData && o.userData.sombraDepois);
  /* Quem troca de programa com a CONTAGEM de luzes: o iluminado, quem projeta
     sombra e o transparente dos dois lados (2 = DoubleSide), que o three desenha
     em duas passadas e confere a chave em cada uma. O resto fica com o programa em
     que nasceu: ligar céu, partícula e HUD em cada contagem eram ~90 programas na
     memória do celular sem ninguém usar. */
  /* `userData.soCom`: a peça que só se desenha com esta conta de luzes a mais (a nave, com as 4
     dela): nas outras contas era programa que ninguém usa, ligado no meio da partida */
  const serve = (c, peca) => { const n = (c.luzes && c.luzes.length) || 0; return peca.soCom === undefined ? !n || contaLuz(peca) : peca.soCom === n; };
  const contaLuz = ({ m, sombra }) => !!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial || m.isShadowMaterial || m.lights === true)
    || sombra || (m.transparent && m.side === 2 && !m.forceSinglePass);
  const lista = m => (Array.isArray(m) ? m : [m]);
  const desenha = o => o.isMesh || o.isPoints || o.isLine || o.isSprite;

  /* anda pela cena aos poucos; true = a varredura desta rodada terminou */
  function varrer() {
    if (!pilha) {
      if (agora() < varrerEm) return true;
      for (const [g, soVr] of raizes.splice(0)) g.traverse(o => anotar(o, soltas, soVr));
      pilha = [scene]; luzesNovas = []; novas = new Map();
    }
    for (let n = NOS_POR_VEZ; n > 0 && pilha.length; n--) {
      const o = pilha.pop();
      if (o.isLight) { if (acesa(o)) luzesNovas.push(o); }
      else anotar(o, novas);
      for (const f of o.children) pilha.push(f);
    }
    if (pilha.length) return false;
    pilha = null; luzesDaCena = luzesNovas; daCena = novas; varrerEm = agora() + 1000; varreduras++; chegou = raizes.length > 0;
    return true;
  }
  function anotar(o, onde, soVr = false) {
    // peça que já está num lote (js/lotecena.js) não é desenhada: a camada dela não é de câmera nenhuma
    if (o.material && desenha(o) && o.layers.test(camera.layers)) for (const m of lista(o.material)) if (m) {
      const k = chaveDe(o, m);
      /* a sombra fica ANOTADA: a peça dos eventos projeta sombra só no começo do menu, e relida contagem a contagem a
         das outras ficava sem programa: 2 no meio do ataque, um a cada troca de luz */
      if (!onde.has(k)) onde.set(k, { o, m, soVr, sombra: temSombra(o), soCom: o.userData && o.userData.soCom });
    }
    /* cada corpo com ossos tem a textura deles, que só nascia quando ele era visto.
       Sem headset ninguém ensaia: a fila só seguraria quem já morreu */
    if (haEnsaio && o.isSkinnedMesh && !vestidos.has(o)) { vestidos.add(o); ensaios.push(o); }
  }
  function acesa(l) {
    for (let o = l; o; o = o.parent) { if (!o.visible) return false; if (o === scene) return true; }
    return false;
  }

  /* O objeto sozinho, sem os filhos e sempre à vista: uma cópia rasa, com a geometria, as matrizes e os
     ossos do de verdade. NUNCA `Object.create(o)`: quem vira protótipo ganha do V8 uma forma interna só
     dele, e com 290 peças da cena assim a varredura de matriz e a lista de desenho custavam o dobro em
     todo quadro do jogo (+1,2 ms de JS). Os três primeiros não são enumeráveis: vão por nome.
     E ela não atualiza matriz: as que leva são as DA DE VERDADE, e o `render` do palco escrevia nelas a
     pose de quem não tem pai. js/matrizes.js não refaz quem não andou: com 12 s de menu o Mercado, a
     bandeira do castelo e a casa na árvore ficavam desenhados em volta de quem nascia. */
  const nada = () => {};
  const folha = (o, material = o.material) => Object.assign(Object.create(Object.getPrototypeOf(o)), o,
    { id: o.id, modelViewMatrix: o.modelViewMatrix, normalMatrix: o.normalMatrix, children: [], visible: true, frustumCulled: false,
      parent: null, updateMatrixWorld: nada, onBeforeRender: nada, onAfterRender: nada, material, layers: camera.layers });

  const luzesDe = c => luzesDaCena.filter(l => !(c.fora && c.fora.includes(l))).concat(c.luzes || []);
  /* o que a conta de luzes põe na chave do programa */
  const contaDe = c => luzesDe(c).map(l => l.type + (l.castShadow ? '+s' : '')).sort().join();
  /* roda `fn` como se o quadro fosse o do contexto, e devolve tudo ao lugar */
  function noContexto(c, alvoDele, mats, fn, o = null) {
    const anterior = renderer.getRenderTarget();
    const desfazer = c.vestir ? mats.map(m => c.vestir(m, o)) : [];
    palco.children = luzesDe(c);
    palco.fog = scene.fog; palco.environment = scene.environment;
    palco.environmentIntensity = scene.environmentIntensity; palco.environmentRotation = scene.environmentRotation;
    try {
      if (alvoDele !== undefined && alvoDele !== anterior) renderer.setRenderTarget(alvoDele);
      return fn();
    } finally {
      if (renderer.getRenderTarget() !== anterior) renderer.setRenderTarget(anterior);
      for (const d of desfazer) if (d) d();
      palco.children = [];
    }
  }

  /* A SOMBRA TEM PROGRAMA PRÓPRIO, e `compile` não o alcança: o three escolhe o
     material de profundidade lá dentro. O programa é achado pela CHAVE, então um
     material igual ao dele deixa o programa pronto. */
  function materialDaSombra(o, m) {
    const lado = m.shadowSide !== null && m.shadowSide !== undefined ? m.shadowSide : [1, 0, 2][m.side];
    if (o.customDepthMaterial) { o.customDepthMaterial.side = lado; return o.customDepthMaterial; }
    // o three copia textura e recorte para o dele mesmo quando o material é opaco: tudo isso é chave
    const id = [lado, m.wireframe, m.alphaTest, m.alphaToCoverage, m.map && m.map.uuid, m.alphaMap && m.alphaMap.uuid].join();
    if (!depths.has(id)) {
      const d = novaProfundidade();
      d.side = lado; d.wireframe = !!m.wireframe;
      d.map = m.map || null; d.alphaMap = m.alphaMap || null; d.alphaTest = m.alphaToCoverage ? 0.5 : m.alphaTest;
      depths.set(id, d);
    }
    return depths.get(id);
  }

  function compilarPeca(c, e, [k, { o, m, sombra: projeta }]) {
    const usados = [];
    /* o transparente dos dois lados liga DOIS programas (costas e frente) e só o
       segundo fica no material: o outro vem da lista do renderer. Sem ler os dois, o
       anel da explosão parava a tela à espera do driver no meio da cinemática */
    const todos = (renderer.info && renderer.info.programs) || []; let conhecidos = todos.length;
    const guardar = (mat, x, sombra) => {
      const p = renderer.properties.get(mat).currentProgram, novos = [p, ...todos.slice(conhecidos)].filter((q, i, l) => q && !e.vistos.has(q) && l.indexOf(q) === i);
      conhecidos = todos.length;
      usados.push(p ? p.id : k);
      if (!novos.length) return;
      for (const q of novos) e.vistos.add(q);
      e.espera.push({ novos, c: x, o, mat, sombra });
    };
    noContexto(c, c.alvo ? c.alvo() : undefined, [m], () => { renderer.compile(folha(o, m), camera, palco); guardar(m, c, false); }, o);
    /* o `compile` não carimba a versão, e sem o carimbo o PRIMEIRO desenho refaz a
       chave com as luzes daquela hora: a lâmpada de dentro da torre, que nem conta
       luz, ligava outro programa ao ser vista pela primeira vez com a cidade no chão */
    const cadastro = renderer.properties.get(m); if (cadastro.__version === undefined) cadastro.__version = m.version;
    /* e o `flush` não o liga de novo: com o menu aberto no meio do ataque, a placa do míssil ganhava outro
       programa na conta de luzes daquela hora */
    if (!(c.luzes && c.luzes.length)) warmed.add(m.uuid);
    if (projeta && renderer.shadowMap.enabled) {
      const d = materialDaSombra(o, m);
      const sombra = x => noContexto(x, alvoDaSombra ? alvoDaSombra() : undefined, [], () => { palco.fog = palco.environment = null; renderer.compile(folha(o, d), camera, palco); guardar(d, x, true); });
      sombra(c);
      /* a sombra é desenhada ANTES de o three recontar as luzes: no quadro em que duas
         cascatas saem, ela ainda pede a conta de antes */
      if (c.fora && c.fora.some(l => l.isDirectionalLight)) sombra({ luzes: c.luzes });
    }
    if (c.familia && !familias.get(c.familia).has(k)) familias.get(c.familia).set(k, usados.join());
    const texturas = new Set();
    collectTextures(m, texturas);
    for (const t of texturas) if (t.image && !t.isRenderTargetTexture && !subidas.has(t)) { subidas.add(t); renderer.initTexture(t); }
  }
  const subidas = new WeakSet();

  /* desenha UMA malha no alvo de 1×1: sobe geometria, ossos e liga os atributos */
  function ensaiar(c, alvoDele, o, m = o.material, sombra = false) {
    const { info, shadowMap, xr } = renderer, r = info.render;
    const antes = [r.calls, r.triangles, r.points, r.lines, info.autoReset, shadowMap.autoUpdate, shadowMap.needsUpdate, xr.enabled];
    info.autoReset = false; shadowMap.autoUpdate = shadowMap.needsUpdate = xr.enabled = false;
    try { noContexto(c, alvoDele, lista(m), () => { if (sombra) palco.fog = palco.environment = null; palco.children.push(folha(o, m)); renderer.render(palco, olhoDoEnsaio); }, o); }
    finally { [r.calls, r.triangles, r.points, r.lines, info.autoReset, shadowMap.autoUpdate, shadowMap.needsUpdate, xr.enabled] = antes; }
  }

  function fatia(contextos, ms, noAr = 12) {
    if (!renderer || !palco) return false;
    const fim = agora() + ms;
    haEnsaio = contextos.some(c => c.miniatura);
    try {
      ler(Math.min(fim, agora() + Math.max(2, ms / 3)));
      const inteira = varrer();
      if (!luzesDaCena) return true;   // sem a conta das luzes não há chave certa
      for (const c of contextos) {
        let e = estados.get(c.id);
        if (!e) estados.set(c.id, (e = { feitos: new Set(), vistos: new Set(), espera: [], lidas: -1, fila: [], resto: [], grupos: new Set(), estreias: null }));
        if (c.familia && !familias.has(c.familia)) familias.set(c.familia, new Map());
        /* a 1ª leitura dos uniformes é que espera a linkagem: só depois de pronta */
        for (let i = e.espera.length - 1; i >= 0 && agora() < fim; i--) {
          const { novos, c: x, o, mat, sombra } = e.espera[i];
          if (novos.some(p => p.isReady && !p.isReady())) continue;
          e.espera.splice(i, 1);
          for (const p of novos) if (p.program) { p.getUniforms(); p.getAttributes(); }
          if (c.prova) try { ensaiar(x, c.prova, o, mat, sombra); } catch (y) { stats.errors++; }
        }
        if (e.lidas !== varreduras) {
          e.lidas = varreduras;
          // uma luz da cena acendeu ou apagou (modelo que chegou da rede): a chave de tudo mudou
          const conta = contaDe(c);
          if (e.conta !== conta) { e.conta = conta; e.feitos.clear(); e.grupos.clear(); e.fila = []; e.resto = []; e.estreias = null; }
          for (const m of [soltas, daCena]) for (const [k, peca] of m) if (!e.feitos.has(k) && (c.miniatura || !peca.soVr) && serve(c, peca)) {
            e.feitos.add(k);
            const g = c.familia && familias.get(c.familia).get(k), repetida = g && e.grupos.has(g);
            if (g) e.grupos.add(g);
            (repetida ? e.resto : e.fila).push([k, peca]);
          }
        }
        while (e.fila.length && e.espera.length < noAr && agora() < fim) {
          try { compilarPeca(c, e, e.fila.shift()); } catch (x) { stats.errors++; }
          stats.variantes++;
        }
        if (e.fila.length || e.espera.length) return true;
        if (c.estreiam) {
          e.estreias ??= c.estreiam();
          while (e.estreias.length && agora() < fim) try { ensaiar(c, c.prova, e.estreias.pop()); } catch (x) { stats.errors++; }
          if (e.estreias.length) return true;
        }
        if (!c.miniatura || !inteira) continue;
        while (ensaios.length && agora() < fim) try { ensaiar(c, c.miniatura, ensaios.shift()); } catch (x) { stats.errors++; }
        if (ensaios.length) return true;
      }
      for (const c of contextos) {
        const e = estados.get(c.id);
        while (e.resto.length && agora() < fim) try { compilarPeca(c, e, e.resto.shift()); } catch (x) { stats.errors++; }
        if (e.resto.length) return true;
      }
      return !inteira;
    } catch (x) {
      stats.errors++; pilha = null; varrerEm = agora() + 1000;
      return false;
    }
  }

  function entregar(root, soVr = false) {
    if (!root || !palco || typeof root.traverse !== 'function') return;
    raizes.push([root, soVr]); chegou = true; varrerEm = 0;
    try { root.traverse(o => { if (o.material && desenha(o) && !vestidos.has(o)) { vestidos.add(o); ensaios.push(o); } }); } catch (e) { stats.errors++; }
  }

  /* A SOMBRA TEM PROGRAMA PRÓPRIO, que o `compile` não prepara, e a chave dele também conta as luzes: no headset as cascatas do
     sol caem de 4 para 2, e o primeiro baú que projetasse sombra compilava com o jogador andando. Aqui um de cada tipo de quem
     projeta sombra (o mais leve) passa pelo mapa de verdade, no menu: fica sem o corte pela vista até ser desenhado 8 vezes (a
     primeira ainda usa a contagem de luzes do quadro anterior). De fora da vista ele não pinta um pixel. O three não confere o
     programa da sombra quando só as luzes mudam, e sim quando muda o tipo do objeto: daí o `needsUpdate`. */
  const comSombra = new Set();        // tipo + luzes da cena
  let contagem = '', vistos = new Set();
  function sombras() {
    if (!renderer || !renderer.shadowMap || !renderer.shadowMap.enabled) return;
    let luzes = ''; const novos = [];
    try {
      scene.traverseVisible(o => { if (o.isLight) luzes += o.type; else if (o.isMesh && o.castShadow && !vistos.has(o)) novos.push(o); });
      if (luzes !== contagem) { contagem = luzes; vistos = new Set(); return; }      // mudou a conta: tudo de novo, no quadro que vem
      const tipos = new Map();
      for (const o of novos) {
        vistos.add(o); const m = o.material, g = o.geometry; if (!m || !g || Array.isArray(m) || !o.layers.test(camera.layers)) continue;
        const tipo = [luzes, o.customDepthMaterial && o.customDepthMaterial.uuid, !!o.isInstancedMesh, !!o.instanceColor, !!o.isSkinnedMesh, !!o.isBatchedMesh, m.side, m.shadowSide, !!m.map, !!m.alphaMap, m.alphaTest > 0, !!g.morphAttributes.position].join();
        const peso = (g.index || g.attributes.position).count * (o.count || 1), t = tipos.get(tipo);
        if (!comSombra.has(tipo) && (!t || peso < t.peso)) tipos.set(tipo, { o, peso });
      }
      for (const [tipo, { o }] of tipos) {
        const dele = o.onBeforeShadow, corte = o.frustumCulled; let vezes = 0; comSombra.add(tipo); o.frustumCulled = false;
        o.onBeforeShadow = function (...a) { dele.apply(this, a); a[5].needsUpdate = true; if (++vezes > 7) { o.frustumCulled = corte; o.onBeforeShadow = dele; } };
      }
    } catch (e) { stats.errors++; }
    stats.sombras = comSombra.size;
  }

  return {
    /* Trabalha até `ms` nos contextos, na ordem dada; true = ainda há o que fazer
       (chame de novo no próximo quadro). */
    fatia,
    /* O PROGRAMA DE AGORA É UM SÓ POR MATERIAL, e é do último contexto que o usou. O que não conta
       luz (céu, partícula, placa, letreiro) só troca de programa quando muda o alvo do desenho, e aí a
       chave nova sai com as luzes DAQUELA hora: preparado no monitor, o letreiro da torre que aparece
       pela primeira vez no headset com a nave em cena ligava a conta da nave. Entrando ou saindo da
       sessão, cada peça é recadastrada nos contextos de `familia` (sem programa novo: a chave existe). */
    recadastrar(familia) {
      for (const [id, e] of estados) if (id.startsWith(familia)) { e.feitos.clear(); e.grupos.clear(); e.fila = []; e.resto = []; e.lidas = -1; }
      luzesDaCena = null; pilha = null; varrerEm = 0;   // as luzes de antes da troca dariam outra chave: varre de novo antes
    },
    /* os programas de tudo o que se conhece já estão prontos nestes contextos? */
    pronto(ids) {
      return varreduras > 0 && !chegou && !porLer.length && ids.every(id => {
        const e = estados.get(id);
        return !!e && !e.fila.length && !e.espera.length && !(e.estreias && e.estreias.length) && e.lidas === varreduras;
      });
    },

    /* Linka tudo que ainda falta na raiz dada (padrão: a cena toda).
       Chame só em janela segura — boot, lobby, contagem regressiva. */
    warm(root = scene) { return warmRoot(root); },
    /* O clique entrou no teto de 1 s com a fila por ler: lê agora o que o driver já aprontou, ainda com o menu na tela.
       Senão quem lê é o primeiro desenho do jogo. */
    lerJa() { try { ler(Infinity); } catch (e) { stats.errors++; porLer.length = 0; } },
    /* o clique entrou antes do prazo do flush em pedaços: o que faltava liga agora, com o menu na tela */
    acabarJa() { for (const p of [...pedacos]) try { p.acabar(); } catch (e) { stats.errors++; } },
    /* Um modelo chegou com o jogo andando: liga os programas dele UM por quadro, e cumpre com tudo pronto. */
    estrear,

    /* Um GLB terminou de carregar durante a partida: guarda pra depois
       em vez de travar o frame agora. */
    schedule(root) { if (root) { queue.push(root); entregar(root); } },
    /* o que a `fatia` tem de conhecer e pode estar fora da cena; não passa pelo
       `flush`. `soVr`: o monitor não o desenha */
    entregar,

    /* Janela segura chegou: drena a fila e revisa a cena principal. */
    /* `prazo()`: o instante até o qual ligar aos pedaços (0 = de uma vez, como sempre). É perguntado a cada raiz: o flush
       que começou antes do clique espera a placa entre uma raiz e a outra, e a cena caía inteira depois dele.
       `quadro`: quanto dura o quadro agora (ms), para o tamanho do primeiro pedaço */
    async flush({ prazo = () => 0, quadro = 50 } = {}) {
      const totals = { materials: 0, textures: 0, ms: 0, skipped: true };
      const roots = queue.splice(0, queue.length);
      roots.push(scene); emCurso += roots.length;
      while (roots.length) {
        const ate = prazo();
        let r;
        if (ate > 0) {
          /* as que faltam vão juntas: uma depois da outra, a segunda cairia inteira no prazo da primeira */
          const juntas = roots.splice(0, roots.length), novos = { materials: [], textures: new Set(), donos: [] };
          for (const root of juntas) { const n = collectNew(root); novos.materials.push(...n.materials); novos.donos.push(...n.donos); for (const t of n.textures) novos.textures.add(t); }
          try { r = await warmNovos(novos, ate, quadro); } finally { emCurso -= juntas.length; }
        } else { r = await warmRoot(roots.shift()); emCurso--; }
        totals.materials += r.materials;
        totals.textures += r.textures;
        totals.ms += r.ms;
        if (!r.skipped) totals.skipped = false;
      }
      return totals;
    },

    /* NO JOGO SOLO A JANELA SEGURA NÃO VOLTA: o `flush` é do menu e da pausa, e o que chegou à fila depois do clique
       (o carro cujo GLB veio com o jogo andando, a lataria do caminhão dos eventos montada no último segundo do menu)
       ficava nela a partida inteira e compilava no quadro em que aparecia: no primeiro bloqueio, a lataria do caminhão
       da vaga a 253 m e a dos caminhões do evento. Aqui sai UMA raiz por chamada, um programa por quadro (`estrear`: de
       uma vez, a cabine e o motorista que chegam com o carro eram até 3 programas num quadro só); true = havia o que aquecer. */
    async drenar() {
      const root = queue.shift();
      if (!root) return false;
      emCurso++;
      try { await estrear(root); } finally { emCurso--; }
      return true;
    },

    /* Um de cada tipo de quem projeta sombra passa pelo mapa de sombra dos próximos quadros. Chame a cada quadro do menu. */
    sombras,

    /* Trocar sombra/qualidade marca os materiais com needsUpdate, o que
       relinka o programa. Esquecer o que foi aquecido força novo warm. */
    invalidate() { warmed.clear(); estados.clear(); familias.clear(); comSombra.clear(); vistos.clear(); },

    get stats() { return { ...stats, queued: queue.length + emCurso, warmed: warmed.size, porLer: porLer.length }; },
  };
}
