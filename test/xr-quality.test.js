/* ================================================================
   QA — PRESET DE QUALIDADE DA SESSÃO XR.

   Medição que motivou o módulo (`npm run vr:censo`, mono, pose de spawn):
   frame sem sombra 198 draw calls · 0,65 M tris; as 4 cascatas CSM custam
   +42 draw calls e +0,16 M tris — 17,5% do quadro. Em estéreo tudo dobra, e
   o alvo do Quest 3 é 72 fps travados com teto de 180 draw calls.

   O QUE ESTE ARQUIVO PROTEGE, e é mais importante que o corte em si:

   1. **Restaurar ao sair.** Preset que vaza para o desktop é regressão de
      PC introduzida por VR — o jogador tira o headset, volta pro monitor e
      fica com duas cascatas de sombra desligadas para sempre.
   2. **Não cortar o que é contrato.** Nada que alimente o `Math.random`
      seedado (grama, árvores, pedras, flores, terreno, inimigos) pode
      mudar: quem está de headset ficaria num mundo DIFERENTE do dos outros
      jogadores da mesma partida.
   3. **Não ralar grama nem encurtar visão.** Isso é wallhack contra quem
      está deitado no mato, e vantagem para quem usa headset não é
      otimização, é defeito de projeto.

   O CORTE DE TRIÂNGULO DA GRAMA entrou depois, e é o item 3 levado a sério:
   o preset mexe no `CFG.GRASS_LOD_RING`, que é o anel a partir do qual a
   LÂMINA cai de 4 para 2 segmentos de altura. Base, meio e ponta continuam
   nos mesmos pontos; some a subdivisão intermediária. Mesma quantidade de
   lâmina, mesma altura, mesmo alcance — medido aqui, não prometido.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const PORT = 3460;

/* O padrão do DESKTOP, lido de js/config.js — e não um literal repetido aqui.
   É o que faz a asserção "o preset corta" ser um contrato entre dois módulos
   em vez de uma comparação entre dois números do mesmo arquivo. */
const ANEL_DESKTOP = (() => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'config.js'), 'utf8');
  const m = /GRASS_LOD_RING:\s*(\d+)\s*,[^\n]*\n?[^\n]*=\s*default histórico/.exec(src) ||
    /GRASS_LOD_RING:\s*(\d+)/.exec(src);
  return +m[1];
})();

describe('política de qualidade (unidade, sem three)', () => {
  let planoDeQualidade;
  before(async () => { ({ planoDeQualidade } = await import('../js/xr/xrquality.js')); });

  it('deixa acesas as cascatas PRÓXIMAS e apaga as distantes', () => {
    const p = planoDeQualidade({ cascatas: 4 });
    assert.equal(p.cascatasLigadas, 2,
      'as cascatas distantes cobrem a maior área com o mesmo mapa: muito custo, pouca sombra visível');
  });

  it('nunca liga mais cascata do que existe', () => {
    assert.equal(planoDeQualidade({ cascatas: 1 }).cascatasLigadas, 1);
    assert.equal(planoDeQualidade({ cascatas: 0 }).cascatasLigadas, 0);
  });

  it('o modo agressivo corta mais, e não ao contrário', () => {
    const n = planoDeQualidade({ cascatas: 4 });
    const a = planoDeQualidade({ cascatas: 4, agressivo: true });
    assert.ok(a.cascatasLigadas <= n.cascatasLigadas);
    assert.ok(a.framebuffer <= n.framebuffer);
    assert.ok(a.maxFar <= n.maxFar);
  });

  it('a foveação fica LONGE do padrão do three (1.0 = periferia borrada)', () => {
    assert.ok(planoDeQualidade({ cascatas: 4 }).foveacao <= 0.25,
      'o three nasce em foveação máxima, e foi assim que o jogo rodou até agora');
    assert.ok(planoDeQualidade({ cascatas: 4, agressivo: true }).foveacao < 1,
      'nem o modo agressivo pode voltar ao borrão do padrão');
  });

  it('o framebuffer não desce ao ponto de matar a legibilidade', () => {
    assert.ok(planoDeQualidade({ cascatas: 4, agressivo: true }).framebuffer >= 0.8,
      'texto ilegível reprova na loja — escala não é lugar de economizar sem limite');
  });

  it('o anel de LOD da grama entra MAIS PERTO do que no desktop', () => {
    const p = planoDeQualidade({ cascatas: 4 });
    assert.ok(Number.isInteger(p.anelGrama),
      `anelGrama tem que ser um anel inteiro de chunk, veio ${p.anelGrama}`);
    assert.ok(p.anelGrama < ANEL_DESKTOP,
      `anelGrama ${p.anelGrama} não corta nada: o desktop já usa ${ANEL_DESKTOP} (js/config.js)`);
  });

  it('a lâmina COMPLETA nunca some do chunk onde o jogador está', () => {
    /* O anel é uma distância de Chebyshev em chunks: 0 já significa "só a
       célula sob os pés". Negativo seria reduzir TUDO, inclusive a grama que
       o jogador encosta a mão — deixa de ser LOD por distância. */
    assert.ok(planoDeQualidade({ cascatas: 4 }).anelGrama >= 0);
    assert.ok(planoDeQualidade({ cascatas: 4, agressivo: true }).anelGrama >= 0,
      'nem o modo agressivo pode reduzir a lâmina debaixo do jogador');
  });

  it('o modo agressivo corta o anel da grama pelo menos tanto quanto o normal', () => {
    assert.ok(planoDeQualidade({ cascatas: 4, agressivo: true }).anelGrama <=
      planoDeQualidade({ cascatas: 4 }).anelGrama);
  });

  it('o degrau MÍNIMO entra DEPOIS do reduzido, nunca antes', () => {
    /* Se o anel da lâmina mínima fosse <= o da reduzida, um chunk PERTO sairia
       com menos detalhe que um chunk LONGE: o LOD deixaria de ser por
       distância. O js/grass.js ainda tem um Math.max de cinto, mas a política
       não pode depender do cinto. */
    for (const ag of [false, true]) {
      const p = planoDeQualidade({ cascatas: 4, agressivo: ag });
      assert.ok(Number.isInteger(p.anelGramaMinima),
        `anelGramaMinima veio ${p.anelGramaMinima}`);
      assert.ok(p.anelGramaMinima > p.anelGrama,
        `agressivo=${ag}: mínima no anel ${p.anelGramaMinima} contra reduzida no ${p.anelGrama}`);
    }
  });

  it('o modo agressivo também adianta o degrau mínimo', () => {
    assert.ok(planoDeQualidade({ cascatas: 4, agressivo: true }).anelGramaMinima <=
      planoDeQualidade({ cascatas: 4 }).anelGramaMinima);
  });
});

/* ================================================================
   O CANAL É O `CFG`, E ELE TEM DONO.

   `js/grass.js` relê `CFG.GRASS_LOD_RING` a cada `atualizarLods()` — o
   mesmo canal que este módulo já usava pro `CFG.CSM_MAX_FAR`. Isso é o que
   faz o corte de grama caber inteiro em dois arquivos, sem fiação nova no
   game.js (e sem o andaime-que-vira-produto que já mordeu esta frente seis
   vezes). Em troca, o round-trip do CFG passa a ser contrato testável.
   ================================================================ */
describe('preset e o CFG (unidade, renderer de mentira)', () => {
  let createXrQuality;
  before(async () => { ({ createXrQuality } = await import('../js/xr/xrquality.js')); });

  const rendererFalso = () => ({
    xr: {
      escala: 1, fov: 1,
      setFramebufferScaleFactor(v) { this.escala = v; },
      setFoveation(v) { this.fov = v; },
      getFoveation() { return this.fov; },
    },
  });

  it('aplicar escreve o anel da grama no CFG; restaurar devolve o que estava lá', () => {
    const CFG = { CSM_MAX_FAR: 160, GRASS_LOD_RING: ANEL_DESKTOP };
    const q = createXrQuality({ renderer: rendererFalso(), CFG });
    const p = q.aplicar();
    assert.equal(CFG.GRASS_LOD_RING, p.anelGrama,
      'entrou em XR e a grama continuou no anel do desktop');
    assert.ok(q.restaurar());
    assert.equal(CFG.GRASS_LOD_RING, ANEL_DESKTOP,
      'saiu do XR e o desktop herdou o anel do headset');
  });

  it('o segundo anel NASCE com a sessão e MORRE com ela (some do CFG)', () => {
    /* `GRASS_LOD_RING_FAR` não existe no js/config.js: é a AUSÊNCIA dele que
       faz o desktop não ter degrau mínimo. Restaurar tem que APAGAR a chave,
       não reescrevê-la com undefined — campo fantasma no CFG é o tipo de
       resíduo que ninguém encontra depois. */
    const CFG = { CSM_MAX_FAR: 160, GRASS_LOD_RING: ANEL_DESKTOP };
    const q = createXrQuality({ renderer: rendererFalso(), CFG });
    const p = q.aplicar();
    assert.equal(CFG.GRASS_LOD_RING_FAR, p.anelGramaMinima,
      'entrou em XR e o degrau mínimo da grama não foi ligado');
    q.restaurar();
    assert.equal(Object.prototype.hasOwnProperty.call(CFG, 'GRASS_LOD_RING_FAR'), false,
      `saiu do XR e sobrou GRASS_LOD_RING_FAR = ${CFG.GRASS_LOD_RING_FAR} no CFG do desktop`);
  });

  it('se o segundo anel JÁ existia, restaurar devolve o valor de antes', () => {
    const CFG = { CSM_MAX_FAR: 160, GRASS_LOD_RING: 2, GRASS_LOD_RING_FAR: 5 };
    const q = createXrQuality({ renderer: rendererFalso(), CFG });
    q.aplicar();
    q.restaurar();
    assert.equal(CFG.GRASS_LOD_RING_FAR, 5);
  });

  it('devolve o anel do CELULAR quando foi ele que estava valendo', () => {
    /* js/mobile.js aplica MOBILE_CFG ANTES de a grama nascer. Restaurar tem
       que devolver o que estava lá, não o padrão de desktop — senão entrar e
       sair do VR num celular PIORA o quadro de quem ficou no celular. */
    const CFG = { CSM_MAX_FAR: 90, GRASS_LOD_RING: 1 };
    const q = createXrQuality({ renderer: rendererFalso(), CFG });
    q.aplicar();
    q.restaurar();
    assert.equal(CFG.GRASS_LOD_RING, 1);
  });

  it('restaurar duas vezes não reescreve o anel da grama', () => {
    const CFG = { CSM_MAX_FAR: 160, GRASS_LOD_RING: ANEL_DESKTOP };
    const q = createXrQuality({ renderer: rendererFalso(), CFG });
    q.aplicar(); q.restaurar();
    CFG.GRASS_LOD_RING = 2;                 // alguém depois mexeu (menu, celular)
    assert.equal(q.restaurar(), false);
    assert.equal(CFG.GRASS_LOD_RING, 2, 'restaurar sem ter aplicado desfez o que não era seu');
  });

  it('o preset NÃO encosta em nada que alimente o Math.random seedado', () => {
    /* Guarda de fonte, e ela é a rede do invariante mais caro do repo: a
       ordem de consumo do rand seedado é contrato, e GRASS_TOTAL /
       GRASS_CHUNKS / TREE_COUNT / ROCK_COUNT / FLOWER_COUNT / TERRAIN_SEGS /
       ENEMY_COUNT são tetos de laço que sorteiam posição. VIEW_DIST entra
       junto por outro motivo: encurtar alcance de visão é wallhack.
       Comentários são removidos ANTES — este arquivo cita os sete de
       propósito, e um guarda que casasse comentário só saberia mentir. */
    const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'xr', 'xrquality.js'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
    for (const chave of ['GRASS_TOTAL', 'GRASS_CHUNKS', 'GRASS_HEIGHT', 'TREE_COUNT',
      'ROCK_COUNT', 'FLOWER_COUNT', 'TERRAIN_SEGS', 'ENEMY_COUNT', 'VIEW_DIST']) {
      assert.ok(!new RegExp(`${chave}\\s*[=:]`).test(src),
        `xrquality.js escreve em ${chave} — isso muda o MUNDO de quem usa headset`);
    }
  });
});

/* ================================================================
   A PERGUNTA QUE DECIDE SE ISTO É LOD OU WALLHACK, MEDIDA EM PIXEL.

   Contar lâmina e medir altura prova que a GEOMETRIA não mudou. Não prova
   o que o jogador ganha: quantos pixels A MAIS de um adversário deitado no
   mato ficam visíveis com a lâmina reduzida. Este bloco pergunta isso
   direto — alvo opaco do tamanho de um corpo deitado, plantado a 18/25/32 m,
   contado em pixels com o anel do desktop e com o anel do preset.

   A PRIMEIRA VERSÃO DESTE CASO NÃO SERVIA, e o motivo vale registrar: com o
   olho DEITADO (0,35 m) olhando o horizonte, a grama dos primeiros 15 m —
   que o preset não toca — escondia 100% do alvo em todas as configurações.
   Três casas decimais de 100%, e nenhuma capacidade de distinguir nada.
   Teste que não pode falhar não é teste: o olho subiu para 1,6 m olhando
   PARA BAIXO, que é a pose real de quem procura alguém deitado, e aí quem
   esconde é justamente a grama que troca de LOD.

   Roda FORA do XR de propósito: o que se mede aqui é o contrato da grama
   (js/grass.js) sob o valor que o preset escolhe, e ler o framebuffer da
   sessão imersiva seria medir o compositor junto.
   ================================================================ */
describe('LOD de lâmina não abre wallhack (pixels, Chrome headless)',
  { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, medido = null, anelPreset = null;
  before(async () => {
    const { planoDeQualidade } = await import('../js/xr/xrquality.js');
    const plano = planoDeQualidade({ cascatas: 4 });
    /* A CONFIGURAÇÃO QUE VAI PRO HEADSET, não uma aproximação dela: os DOIS
       anéis do plano. Medir só o primeiro deixaria o degrau mais agressivo —
       a lâmina de 1 segmento — fora justamente do guarda de wallhack. */
    anelPreset = { ring: plano.anelGrama, far: plano.anelGramaMinima };
    h = await bootGame({ port: PORT + 1 });
    medido = await h.play(async (configs) => {
      const G = window.__game, MP = window.__MP, R = MP.renderer, THREE = MP.THREE;
      window.QA.reset(0, 0);
      window.QA.tick(300);                       // drena a fila de refill da grama

      const grama = MP.scene.children.filter(o => o.isInstancedMesh && o.material === G.Grass.material);
      const olhoY = G.groundAt(0, 0, 999) + 1.6; // EM PÉ, procurando alguém deitado
      const gl = R.getContext(), w = R.domElement.width, hh = R.domElement.height;
      const sombraSalva = R.shadowMap.enabled;
      R.shadowMap.enabled = false;
      const alvoMat = new THREE.MeshBasicMaterial({ color: 0xff00ff, fog: false, toneMapped: false });

      const casos = [];
      let niveisNoPreset = null;
      for (const d of [18, 25, 32]) for (const yc of [0.3, 0.5]) {
        const alvo = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.55), alvoMat);
        alvo.position.set(d, G.groundAt(d, 0, 999) + yc, 0);
        alvo.rotation.y = -Math.PI / 2;          // de frente pra câmera
        alvo.frustumCulled = false;
        MP.scene.add(alvo);
        const cam = new THREE.PerspectiveCamera(75, w / hh, 0.08, MP.CFG.VIEW_DIST + 600);
        cam.position.set(0, olhoY, 0);
        cam.lookAt(alvo.position);
        cam.updateMatrixWorld(true);
        const conta = () => {
          R.render(MP.scene, cam);
          const buf = new Uint8Array(w * hh * 4);
          gl.readPixels(0, 0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, buf);
          let n = 0;
          for (let i = 0; i < buf.length; i += 4)
            if (buf[i] > 200 && buf[i + 1] < 60 && buf[i + 2] > 200) n++;
          return n;
        };
        for (const g of grama) g.visible = false;
        const semGrama = conta();                // teto: o alvo sem nada na frente
        for (const g of grama) g.visible = true;
        const visivel = {};
        for (const cfg of configs) {
          MP.CFG.GRASS_LOD_RING = cfg.ring;
          if (cfg.far === null) delete MP.CFG.GRASS_LOD_RING_FAR;
          else MP.CFG.GRASS_LOD_RING_FAR = cfg.far;
          window.QA.tick(3);                     // Grass.update propaga os anéis novos
          visivel[cfg.nome] = conta();
          if (cfg.nome === 'headset')
            niveisNoPreset = [...new Set(G.Grass.debugLod().map(l => l.nivel))].sort();
        }
        MP.CFG.GRASS_LOD_RING = configs[0].ring;
        delete MP.CFG.GRASS_LOD_RING_FAR;
        window.QA.tick(3);
        MP.scene.remove(alvo);
        casos.push({ chave: `${d} m @ ${yc} m`, semGrama, visivel });
      }
      R.shadowMap.enabled = sombraSalva;
      return { casos, anelFinal: MP.CFG.GRASS_LOD_RING,
        farFinal: Object.prototype.hasOwnProperty.call(MP.CFG, 'GRASS_LOD_RING_FAR'),
        niveisNoPreset };
    }, [{ nome: 'desktop', ring: ANEL_DESKTOP, far: null },
      { nome: 'headset', ring: anelPreset.ring, far: anelPreset.far }]);
  });
  after(async () => { if (h) await h.close(); });

  it('a sonda ENXERGA o alvo — sem isso o resto não mediria nada', () => {
    for (const c of medido.casos)
      assert.ok(c.semGrama > 40,
        `${c.chave}: o alvo ocupa só ${c.semGrama} pixels sem grama — a sonda perdeu o alvo`);
    const teto = medido.casos.reduce((s, c) => s + c.semGrama, 0);
    const comGrama = medido.casos.reduce((s, c) => s + c.visivel.desktop, 0);
    assert.ok(comGrama < teto * 0.5,
      `a grama do desktop escondeu só ${teto - comGrama} de ${teto} pixels — ` +
      'a sonda está olhando pra um lugar sem grama e não mede ocultamento nenhum');
    assert.ok(comGrama > 0,
      'nenhum pixel de alvo passou nem no desktop: a medição saturou e não distingue nada');
  });

  it('com a lâmina reduzida o adversário deitado NÃO fica mais visível', () => {
    const teto = medido.casos.reduce((s, c) => s + c.semGrama, 0);
    const desk = medido.casos.reduce((s, c) => s + c.visivel.desktop, 0);
    const vr = medido.casos.reduce((s, c) => s + c.visivel.headset, 0);
    const detalhe = medido.casos
      .map(c => `${c.chave}: ${c.visivel.desktop} -> ${c.visivel.headset} de ${c.semGrama}`)
      .join(' | ');
    assert.ok(vr <= desk * 1.5 + 10,
      `a lâmina reduzida abriu visão: ${vr} pixels de alvo contra ${desk} no desktop. ${detalhe}`);
    assert.ok(1 - vr / teto > 0.9,
      `a grama com o preset esconde só ${(100 * (1 - vr / teto)).toFixed(1)}% do alvo. ${detalhe}`);
    console.log(`      alvo visível através da grama: ${desk} px no desktop (anel ${ANEL_DESKTOP}), ` +
      `${vr} px no headset (anéis ${anelPreset.ring}/${anelPreset.far}), de ${teto} px sem grama`);
  });

  it('criar a lâmina MÍNIMA não gasta UM sorteio do fluxo seedado', async () => {
    /* A lâmina de 1 segmento é um `BufferGeometry` novo, e todo
       `BufferGeometry` do three gasta 4 números do `Math.random` no UUID —
       que durante o worldgen É o fluxo SEEDADO. A primeira versão criava as
       três lâminas juntas e reprovou na hora o "CONTRATO DO PRNG" do
       test/grass-decor.test.js, que conta os 22 UUIDs da criação da grama.

       Hoje ela nasce preguiçosa (não existe no boot) E sob um RNG local.
       Aqui as duas metades são medidas numa instância PRÓPRIA de grama, com
       CFG de mentira: criar a grama sem o segundo anel não pode produzir a
       lâmina mínima, e ligá-lo depois não pode gastar um sorteio.

       A primeira versão deste caso comparava duas janelas de `QA.tick` e
       falhou por ruído (13 sorteios numa, 4 na outra): o quadro do jogo
       consome `Math.random` em quantidade variável. Medir a chamada exata,
       sem tick, é a diferença entre uma medida e um palpite. */
    const r = await h.play(async () => {
      const { createGrass } = await import('/js/grass.js');
      const THREE = window.QA.MP.THREE;
      const scene = new THREE.Scene();
      const CFG = { GRASS_CHUNKS: 3, GRASS_TOTAL: 45, GRASS_CHUNK_SIZE: 10,
        GRASS_HEIGHT: 0.95, WIND_STRENGTH: 0.55 };   // sem GRASS_LOD_RING_FAR
      const g = createGrass({
        CFG, rand: (a, b) => (b === undefined ? a * 0.5 : a + (b - a) * 0.5),
        TAU: Math.PI * 2, heightAt: () => 2, biomeAt: () => 0.1, WATER_LEVEL: -5,
        simplex: { noise: () => 0 }, scene, sunDir: new THREE.Vector3(0, 1, 0),
        CITY: null, VOLCANO: null, clearings: [], cityGrassFactor: null, worldSeed: 424242,
      });
      const zero = new THREE.Vector3(0, 0, 0);
      g.update(zero, zero, 0);
      const semMinima = g.debugLod().every(l => l.nivel !== 2);

      CFG.GRASS_LOD_RING = 0;
      CFG.GRASS_LOD_RING_FAR = 0;          // liga o degrau mínimo AGORA
      let n = 0;
      const orig = Math.random;
      Math.random = function () { n++; return orig.apply(this, arguments); };
      try { g.update(zero, zero, 0); } finally { Math.random = orig; }
      const comMinima = g.debugLod().filter(l => l.nivel === 2).length;
      const tris = g.debugBladeShapes();

      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      g.material.dispose();
      return { semMinima, comMinima, sorteios: n, trisMinima: tris.minima.triangulos };
    });
    assert.equal(r.semMinima, true,
      'a grama nasceu já com chunk no degrau mínimo — a lâmina não é preguiçosa e o worldgen andou');
    assert.ok(r.comMinima > 0, 'ligar o segundo anel não pôs chunk nenhum no degrau mínimo');
    assert.equal(r.trisMinima, 2, `a lâmina mínima custa ${r.trisMinima} triângulos`);
    assert.equal(r.sorteios, 0,
      `criar a lâmina mínima gastou ${r.sorteios} sorteios do Math.random compartilhado ` +
      '(4 deles seriam o UUID do BufferGeometry) — isso desloca o mundo da seed');
  });

  it('a sonda devolveu o anel do desktop ao terminar', () => {
    assert.equal(medido.anelFinal, ANEL_DESKTOP);
    assert.equal(medido.farFinal, false, 'a sonda deixou o degrau mínimo ligado no CFG');
  });

  it('o corte do que não pinta pixel não muda UM pixel — e pula chunk de verdade', async () => {
    /* O vertex shader zera `edgeFade` além de 0,97·PATCH_RADIUS da CÂMERA: a
       lâmina colapsa numa linha e o triângulo fica degenerado. Os chunks das
       quinas da grade eram desenhados inteiros para pintar NADA.

       Este caso é o guarda desse corte, e ele tem duas metades porque uma
       sozinha mentiria: comparar framebuffer prova que nada mudou na tela, mas
       passaria trivialmente se o corte nunca tivesse pulado nada. Por isso a
       sonda também cobra `pulados > 0` e a queda de triângulo. */
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, R = MP.renderer, THREE = MP.THREE;
      window.QA.reset(0, 0);
      window.QA.tick(300);
      const cam = new THREE.PerspectiveCamera(75,
        R.domElement.width / R.domElement.height, 0.08, MP.CFG.VIEW_DIST + 600);
      cam.position.set(0, G.groundAt(0, 0, 999) + 1.6, 0);
      cam.lookAt(300, G.groundAt(0, 0, 999) + 1.6, 0);   // horizonte: pega as quinas da grade
      cam.updateMatrixWorld(true);
      const gl = R.getContext(), w = R.domElement.width, hh = R.domElement.height;
      const sombraSalva = R.shadowMap.enabled, autoSalvo = R.info.autoReset;
      R.shadowMap.enabled = false;
      R.info.autoReset = false;
      const quadro = () => {
        R.info.reset();
        R.render(MP.scene, cam);
        const buf = new Uint8Array(w * hh * 4);
        gl.readPixels(0, 0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        return { buf, calls: R.info.render.calls, tris: R.info.render.triangles };
      };
      G.Grass.debugCorteDeFade(true);
      G.Grass.debugCortes();          // zera o contador: o número tem que ser de UM quadro
      const com = quadro();
      const cortes = G.Grass.debugCortes();
      G.Grass.debugCorteDeFade(false);
      const sem = quadro();
      G.Grass.debugCorteDeFade(true);
      R.shadowMap.enabled = sombraSalva;
      R.info.autoReset = autoSalvo;
      let difs = 0, maxD = 0;
      for (let i = 0; i < com.buf.length; i += 4) {
        const d = Math.max(Math.abs(com.buf[i] - sem.buf[i]), Math.abs(com.buf[i + 1] - sem.buf[i + 1]),
          Math.abs(com.buf[i + 2] - sem.buf[i + 2]));
        if (d > 0) difs++;
        if (d > maxD) maxD = d;
      }
      return { difs, maxD, pixels: w * hh, pulados: cortes.pulados, corte: cortes.corte,
        comCalls: com.calls, semCalls: sem.calls, comTris: com.tris, semTris: sem.tris,
        laminas: [...new Set(G.Grass.debugLod().map(l => l.laminas))] };
    });
    assert.ok(r.pulados > 0,
      'o corte não pulou nenhum chunk nesta pose — o A/B comparou duas coisas iguais e não provou nada');
    assert.ok(r.semTris - r.comTris > 0,
      `o corte não tirou triângulo nenhum (${r.comTris} contra ${r.semTris})`);
    assert.equal(r.difs, 0,
      `o corte mudou ${r.difs} pixels de ${r.pixels} (maxΔ ${r.maxD}) — ele está comendo grama VISÍVEL`);
    assert.deepEqual(r.laminas, [1005],
      `fora do desenho os chunks têm ${r.laminas.join('/')} lâminas — o corte vazou pra contagem, ` +
      'e é ela que o vigia anti-trapaça do soak lê');
    console.log(`      corte do fade (${r.corte.toFixed(2)} m): ${r.pulados} chunks pulados, ` +
      `${r.semTris - r.comTris} triângulos e ${r.semCalls - r.comCalls} draw calls a menos, ` +
      `${r.difs} pixels diferentes de ${r.pixels}`);
  });

  it('a sonda mediu MESMO o degrau mínimo — senão ela cobre o degrau errado', () => {
    /* Sem isto, o caso de pixel poderia estar medindo uma configuração em que
       a lâmina de 1 segmento nem aparece, e o guarda de wallhack passaria por
       cima justamente do degrau mais agressivo. */
    assert.deepEqual(medido.niveisNoPreset, [0, 1, 2],
      `com os anéis do headset os níveis presentes foram ${JSON.stringify(medido.niveisNoPreset)}`);
  });
});

/* TODO comando que chega à placa, sombra inclusive. `renderer.info.render.calls`
   não serve para o preset: o three o zera DEPOIS do passe de sombra, que é onde
   as cascatas tiradas custavam. */
const CONTA_COMANDOS = `(() => {
  const P = WebGL2RenderingContext.prototype; window.__comandos = 0;
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const o = P[n]; P[n] = function (...a) { window.__comandos++; return o.apply(this, a); };
  }
  /* Mundo parado de verdade: \`setTimeScale(0)\` não para o aviso do visor, que
     vence em tempo de RELÓGIO. Um quad nos dois olhos = 4 triângulos e 2 comandos
     no meio da medição, conforme a carga da máquina. */
  window.__calaOVisor = async () => {
    const H = window.__game.XRHud, fala = H.mensagem, cena = window.__MP.scene;
    H.mensagem = () => false;
    const a = () => cena.getObjectByName('xrHudAviso');
    for (let i = 0; i < 400 && a() && a().visible; i++) await new Promise(f => setTimeout(f, 25));
    if (a() && a().visible) throw new Error('o aviso do visor não saiu: a medição não seria estável');
    return () => { H.mensagem = fala; };
  };
})();`;

describe('preset aplicado na sessão de verdade', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootEmVR(bootGame, { port: PORT, initScripts: [CONTA_COMANDOS] }); });
  after(async () => { if (h) await h.close(); });

  it('entrar na sessão APAGA as cascatas distantes', async () => {
    /* DUAS CORREÇÕES NESTE CASO, e as duas são de método.

       1. Ele ESPERA FRAMES antes de ler. `bootEmVR` volta quando
          `XR.presenting` fica true, mas quem aplica o preset é o `sync()` do
          `js/xr/xrboot.js`, que roda no frame SEGUINTE. Ler no mesmo instante é
          corrida — e ela perdeu, sob carga, depois de dezenas de execuções
          verdes. A espera é limitada: se o preset nunca for aplicado, o laço
          esgota e a asserção falha do mesmo jeito.
       2. Ele agora OLHA AS CASCATAS. A versão anterior tinha
          `sombras: G.csmDebug ? null : null` — os dois lados do ternário são o
          mesmo literal — e asseverava `dentro` duas vezes com nomes
          diferentes. O título prometia cascata apagada e nada no arquivo
          verificava cascata nenhuma. */
    const r = await h.play(async () => {
      const G = window.__game, R = window.__MP.renderer;
      const limite = R.info.render.frame + 120;
      while (!G.XR.qualidade.dentro && R.info.render.frame < limite)
        await new Promise(res => setTimeout(res, 16));
      return {
        dentro: G.XR.qualidade.dentro,
        cascatas: G.csmDebug.castShadow,
        presenting: G.XR.presenting,
      };
    });
    assert.equal(r.presenting, true, 'a sessão nem estava de pé — o caso não mediu o preset');
    assert.equal(r.dentro, true, 'o preset não foi aplicado ao entrar na sessão');
    /* Este caso cobrava `[true, true, false, false]`, e era o DEFEITO: luz sem
       sombra o shader do CSM soma como um sol a mais (o sol entrava 2,25× no
       headset, test/xr-luz-do-quadro.test.js). As distantes saem da lista. */
    assert.deepEqual(r.cascatas, [true, true],
      `dentro da sessão as cascatas ficaram ${JSON.stringify(r.cascatas)} — só as duas PRÓXIMAS existem`);
  });

  it('o quadro fica MAIS BARATO com o preset — medido, não suposto', { timeout: 120000 }, async t => {
    /* A CONDIÇÃO MUDOU EM 24/12/2026, OS 5 % NÃO. A conta peça por peça desligava
       também o tapete de grama, e ele ligado é como o jogo roda. Eram uns 140
       comandos de grama solta nos dois lados, em que o preset não mexe, afogando o
       que ele corta. No spawn, f9151ea dava 363,3 contra 385,0 (5,6 %) e c74f8f6,
       354,7 contra 370,3 (4,2 %), sem ninguém tocar no preset: dois kits médicos,
       a 180 e a 380 m, viraram coletes, que não existem online, e levaram 6 dos
       comandos cortáveis. Por isso:
         · o tapete fica ligado nos dois lados. Com o preset ele custa 6 comandos e
           sem, 4 (a terceira lâmina): entra na conta CONTRA o preset;
         · item de chão é contado à parte e fica fora: loot distante não decide;
         · peça e sombra são cobradas uma a uma. Com o corte do miúdo desligado o total
           ainda dava 5,6 % no spawn e 10,2 % na cidade: a sombra pagava por ele. A
           peça se conta por OBJETO desenhado, porque o vidro do carro num passe só
           tira comando sem tirar objeto. */
    /* A versão anterior comparava duas medianas do contador do three com o mundo
       ANDANDO: 372 contra 374–380, oscilando ±4 — passava e caía na mesma versão.
       Aqui nada anda (mundo, visor) e a janela é o ciclo inteiro das sombras:
       seis quadros contêm duas voltas de três (as cascatas distantes, com e sem
       o preset). O olho tem o tamanho do Quest 3: o corte do que não chega a um
       pixel depende dele. */
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, R = MP.renderer, s = R.xr.getSession(), tela = R.domElement;
      const quadros = n => new Promise(ok => { const q = () => (--n > 0 ? s.requestAnimationFrame(q) : ok()); s.requestAnimationFrame(q); });
      const falar = await window.__calaOVisor(), tam = [tela.width, tela.height], voltar = G.player.pos.clone(), sai = {};
      tela.width = 3024; tela.height = 1584;
      /* de quem é cada comando: sombra, grama, item de chão ou peça */
      let conta = null, chao = new Set(); const vistas = new Set();
      const desenhar = R.renderBufferDirect;
      R.renderBufferDirect = function (cam, cena, geo, mat, obj, grupo) {
        const antes = window.__comandos; desenhar.call(this, cam, cena, geo, mat, obj, grupo);
        if (!conta) return;
        let raiz = obj; while (raiz.parent && raiz.parent.parent) raiz = raiz.parent;
        const tipo = chao.has(raiz) || raiz.name === 'fachos-de-loot' ? 'chao' : mat.isMeshDepthMaterial || mat.isMeshDistanceMaterial ? 'sombra'
          : mat === G.Grass.material || raiz.name === 'tapeteDeGrama' ? 'grama' : 'peca';
        conta[tipo] += window.__comandos - antes;
        if (tipo === 'peca') vistas.add(obj.id);
      };
      const ciclos = async () => {
        const c = []; await quadros(4);
        chao = new Set(G.Pickups.actives().map(p => p.root));
        for (let i = 0; i < 3; i++) {
          const a = window.__comandos, f = R.info.render.frame; conta = { peca: 0, sombra: 0, grama: 0, chao: 0 }; vistas.clear(); await quadros(6);
          const n = R.info.render.frame - f, total = window.__comandos - a, m = conta; conta = null;
          for (const k in m) m[k] /= n;
          c.push({ ...m, total: (total - m.chao * n) / n, vistas: vistas.size, tapete: G.Grass.tapete.ligado });
        }
        return c;
      };
      try {
        for (const [nome, x, z] of [['spawn', 0, 4], ['canhao', -90, 380], ['cidade', -340, 109]]) {
          MP.setTimeScale(1); G.player.pos.set(x, G.groundAt(x, z, 999) + 1, z); G.player.vel.set(0, 0, 0); await quadros(90);
          MP.setTimeScale(0); await quadros(60);
          const par = async () => {
            const com = await ciclos();
            G.XR.qualidade.restaurar(); await quadros(20);
            const sem = await ciclos();
            G.XR.qualidade.aplicar(); await quadros(20);
            return { com, sem };
          };
          /* O corte é medido peça por peça, a cena para a qual ele existe; com os
             lotes (js/lotecena.js) quase toda peça miúda já saiu junta, e o que se
             cobra do jogo inteiro é que o preset nunca aumente a conta. */
          const jogo = await par();
          G.LoteCena.debugLote(false); await quadros(20);
          const { com, sem } = await par();
          G.LoteCena.debugLote(true); await quadros(20);
          sai[nome] = { com, sem, jogo, altura: R.xr.getCamera().cameras[0].viewport.w };
        }
      } finally {
        R.renderBufferDirect = desenhar;
        [tela.width, tela.height] = tam; MP.setTimeScale(1); G.player.pos.copy(voltar); G.player.vel.set(0, 0, 0); falar();
      }
      return sai;
    });
    const linha = c => ['total', 'peca', 'vistas', 'sombra', 'grama', 'chao'].map(k => `${k} ${c[k].toFixed(1)}`).join(' ');
    for (const [nome, { com, sem, jogo }] of Object.entries(r)) {
      t.diagnostic(`${nome}: corte ${(100 * (1 - com[0].total / sem[0].total)).toFixed(1)} % | com ${linha(com[0])} | sem ${linha(sem[0])} | lotes ${jogo.com[0].total.toFixed(1)} contra ${jogo.sem[0].total.toFixed(1)}`);
    }
    for (const [nome, { com, sem, jogo, altura }] of Object.entries(r)) {
      assert.equal(altura, 1584, 'o olho não ficou do tamanho do Quest');
      for (const c of [com, sem]) assert.equal(new Set(c.map(x => x.total.toFixed(3))).size, 1, `${nome}: o mundo não estava parado (${c.map(x => x.total)})`);
      const [a, b] = [com[0], sem[0]];
      assert.ok(com.concat(sem).every(c => c.tapete), `${nome}: o tapete não estava ligado nos dois lados`);
      assert.ok(a.grama >= b.grama, `${nome}: o tapete passou por ganho do preset (${a.grama} contra ${b.grama})`);
      assert.ok(jogo.com[0].total < jogo.sem[0].total && jogo.sem[0].total < b.total * 0.6, `${nome}: com os lotes, ${jogo.com[0].total} com o preset, ${jogo.sem[0].total} sem; peça por peça ${b.total}`);
      assert.ok(a.total <= b.total * 0.95, `${nome}: o preset não baixou o custo: ${a.total} comandos por quadro contra ${b.total} sem ele`);
      assert.ok(a.vistas < b.vistas, `${nome}: o corte do miúdo não tirou peça nenhuma (${a.vistas} objetos contra ${b.vistas})`);
      assert.ok(a.sombra <= b.sombra * 0.95, `${nome}: a sombra não ficou mais barata (${a.sombra} contra ${b.sombra})`);
    }
  });

  /* ================================================================
     GRAMA — A ÚNICA ALAVANCA DE TRIÂNGULO QUE SOBROU, E A CERCA DELA.

     Medido em sessão imersiva (IWER), mundo congelado, sombra desligada,
     seed 424242, spread 0 nas 9 amostras: a grama sozinha custa 434 k
     triângulos POR OLHO na pose de castelo, contra teto de 500 k pro
     frame inteiro. Apagando todo o resto do mundo o frame ainda estouraria.

     E é exatamente por ser a maior alavanca que ela é a mais perigosa:
     lâmina a menos, mais baixa ou com menos alcance é WALLHACK contra quem
     está deitado no mato. Por isso os três casos abaixo vêm em par — um
     mede o corte, os outros dois provam que ele é só SUBDIVISÃO.
     ================================================================ */
  const sondaGrama = async () => {
    /* Roda NA PÁGINA. Devolve, DENTRO DA MESMA SESSÃO, o custo de triângulo
       da grama com e sem o preset, mais o retrato do conteúdo dos chunks nos
       dois estados. Comparar absoluto entre execuções é o erro que já
       produziu o "não atribuído −1144" nesta frente. */
    const G = window.__game, MP = window.__MP, R = MP.renderer;
    const esperaFrames = n => new Promise(res => {
      const alvo = R.info.render.frame + n;
      const olha = () => (R.info.render.frame >= alvo ? res() : setTimeout(olha, 6));
      olha();
    });
    const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1] || 0;
    const spread = a => Math.max(...a) - Math.min(...a);
    const amostra = async (n = 9) => {
      const t = [];
      for (let i = 0; i < n; i++) { await esperaFrames(1); t.push(R.info.render.triangles); }
      return { tris: med(t), spread: spread(t) };
    };

    /* Os chunks são filhos DIRETOS da cena (js/grass.js faz `scene.add(mesh)`)
       e o que os identifica é o material compartilhado da grama. */
    const gramaMeshes = MP.scene.children.filter(o => o.isInstancedMesh && o.material === G.Grass.material);
    /* Esconder no ÚLTIMO instante antes do culling: escrever `visible` uma vez
       só não segura quem reescreve `visible` todo frame, e esse falso zero
       atribuiria à grama um custo que não é dela. */
    let esconder = false;
    const antesDaCena = MP.scene.onBeforeRender;
    MP.scene.onBeforeRender = function (...a) {
      if (esconder) for (const m of gramaMeshes) m.visible = false;
      if (antesDaCena) antesDaCena.apply(this, a);
    };
    const mostrar = () => { for (const m of gramaMeshes) m.visible = true; };

    const sombraSalva = R.shadowMap.enabled;
    R.shadowMap.enabled = false;      // o CSM escalona uma cascata por frame
    MP.setTimeScale(0);               // MUNDO CONGELADO: sem isso o stream anda entre amostras
    const falar = await window.__calaOVisor();
    await esperaFrames(60);

    const trisDaGrama = async () => {
      esconder = false; mostrar();
      await esperaFrames(6);
      const com = await amostra();
      esconder = true;
      await esperaFrames(6);
      const sem = await amostra();
      esconder = false; mostrar();
      await esperaFrames(6);
      return { tris: com.tris - sem.tris, spread: Math.max(com.spread, sem.spread) };
    };

    /* CONSUMO DO `Math.random`. Em produção ele É o fluxo seedado (game.js
       troca a função e nunca devolve), então contar chamadas é a leitura
       direta do invariante. Duas janelas do MESMO tamanho, mundo congelado:
       uma com a troca de anel no meio, outra sem nada. */
    const contarNumaJanela = async (acao) => {
      const orig = Math.random;
      let n = 0;
      Math.random = function () { n++; return orig.apply(this, arguments); };
      try { if (acao) acao(); await esperaFrames(40); } finally { Math.random = orig; }
      return n;
    };

    const retrato = () => {
      const lods = G.Grass.debugLod();
      const bytes = lods.slice(0, 12).map(l => {
        const b = G.Grass.debugChunkBytes(l.cx, l.cz);
        return b ? `${l.cx},${l.cz}|${b.m.join(',')}|${b.ph.join(',')}|${b.ti.join(',')}` : null;
      });
      return {
        anel: MP.CFG.GRASS_LOD_RING,
        aneis: (() => { const a = G.Grass.debugAneis();
          return { anel: a.anel, anelMin: a.anelMin, temMinima: Number.isFinite(a.anelMin) }; })(),
        temFar: Object.prototype.hasOwnProperty.call(MP.CFG, 'GRASS_LOD_RING_FAR'),
        niveis: [...new Set(lods.map(l => l.nivel))].sort(),
        trisPorNivel: Object.fromEntries(lods.map(l => [l.nivel, l.triangulosPorLamina])),
        chunks: lods.length,
        laminasPorChunk: [...new Set(lods.map(l => l.laminas))],
        laminasTotal: lods.reduce((s, l) => s + l.laminas, 0),
        reduzidos: lods.filter(l => l.reduzida).length,
        noMinimo: lods.filter(l => l.nivel === 2).length,
        alcance: G.Grass.PATCH_RADIUS,
        /* o mapa (anel de Chebyshev -> reduzida?) é o que prova que a grama
           OBEDECE o número novo, e não que alguém só trocou um campo */
        mapa: lods.map(l => ({
          anel: Math.max(Math.abs(l.cx - Math.round(G.player.pos.x / MP.CFG.GRASS_CHUNK_SIZE)),
            Math.abs(l.cz - Math.round(G.player.pos.z / MP.CFG.GRASS_CHUNK_SIZE))),
          reduzida: l.reduzida,
          nivel: l.nivel,
        })),
        bytes,
      };
    };

    const comPreset = await trisDaGrama();
    const retratoDentro = retrato();

    /* ---- O CORTE DO `edgeFade`, MEDIDO LONGE DA ORIGEM ------------------
       E o "longe da origem" é a parte que importa. A primeira versão deste
       guarda media aqui mesmo, no spawn — e o mutante que devolve
       `camera.getWorldPosition()` SOBREVIVEU a ele. Motivo: com
       `getWorldPosition` a sub-câmera de olho do XR colapsa para a ORIGEM, e o
       spawn É a origem, então a distância dava quase certo por coincidência.
       Na pose de castelo o mesmo defeito apaga a grama inteira
       (196 980 -> 0 triângulos por olho). Guarda que só mede onde o defeito
       não aparece é guarda de enfeite. */
    const voltar = { x: G.player.pos.x, y: G.player.pos.y, z: G.player.pos.z };
    const P = G.Structures.FORT_POS;
    G.player.pos.set(P.x, G.groundAt(P.x, P.z, 999) + 1, P.z);
    G.player.vel.set(0, 0, 0);
    await esperaFrames(90);                       // deixa o stream de grama assentar
    const longeDaOrigem = Math.hypot(G.player.pos.x, G.player.pos.z);
    G.Grass.debugCorteDeFade(true);
    await esperaFrames(10);
    const comCorte = await trisDaGrama();
    G.Grass.debugCorteDeFade(false);
    await esperaFrames(10);
    const semCorte = await trisDaGrama();
    G.Grass.debugCorteDeFade(true);
    await esperaFrames(10);
    G.player.pos.set(voltar.x, voltar.y, voltar.z);
    G.player.vel.set(0, 0, 0);
    await esperaFrames(90);

    const randSemTroca = await contarNumaJanela(null);
    const randComTroca = await contarNumaJanela(() => G.XR.qualidade.restaurar());
    await esperaFrames(20);
    const semPreset = await trisDaGrama();
    const retratoSem = retrato();

    G.XR.qualidade.aplicar();
    await esperaFrames(20);
    const retratoDeVolta = retrato();

    /* ANEL ZERO É UM VALOR LEGÍTIMO, e é o do modo agressivo. Fica aqui
       porque `CFG.GRASS_LOD_RING || 4` — o jeito natural de escrever a
       leitura — transformaria o 0 em 4 CALADO: o modo agressivo não faria
       nada e nenhum outro caso perceberia. */
    G.XR.qualidade.restaurar();
    await esperaFrames(10);
    G.XR.qualidade.aplicar({ agressivo: true });
    await esperaFrames(20);
    const retratoAgressivo = retrato();
    G.XR.qualidade.restaurar();
    await esperaFrames(10);
    G.XR.qualidade.aplicar();
    await esperaFrames(20);

    R.shadowMap.enabled = sombraSalva;
    MP.setTimeScale(1);
    falar();
    MP.scene.onBeforeRender = antesDaCena;
    mostrar();

    return {
      comPreset, semPreset, comCorte, semCorte, longeDaOrigem,
      retratoDentro, retratoSem, retratoDeVolta, retratoAgressivo,
      randSemTroca, randComTroca,
      formas: G.Grass.debugBladeShapes(),
      chunksMedidos: gramaMeshes.length,
    };
  };

  let grama = null;
  it('a grama custa MENOS TRIÂNGULO com o preset — medido por subtração, na mesma sessão', async () => {
    grama = await h.play(sondaGrama);
    assert.equal(grama.comPreset.spread, 0,
      `mundo não estava congelado: spread ${grama.comPreset.spread} triângulos entre amostras`);
    assert.equal(grama.semPreset.spread, 0);
    assert.ok(grama.comPreset.tris > 0, 'a subtração não achou grama nenhuma — a sonda mediu o vazio');
    assert.ok(grama.comPreset.tris <= grama.semPreset.tris * 0.85,
      `o preset mal mexeu na grama: ${grama.comPreset.tris} triângulos estéreo contra ` +
      `${grama.semPreset.tris} sem ele (esperado ao menos −15%)`);
  });

  it('o corte do fade DENTRO do headset pula as quinas — e não a grama inteira', () => {
    /* ESTE CASO NASCEU DE UM DEFEITO REAL, e ele só aparecia em XR. O corte
       lia a câmera com `getWorldPosition()`, que RECALCULA a `matrixWorld` a
       partir do transform local — e a sub-câmera de olho do XR tem a
       `matrixWorld` escrita direto pelo WebXRManager. A câmera ia parar na
       origem, todo chunk virava "longe" e a grama sumia inteira dentro do
       headset: 196 980 -> 0 triângulos por olho na pose de castelo. O A/B de
       pixel no monitor continuou verde o tempo todo, porque em mono o
       recálculo dá o mesmo resultado.

       As duas cercas: o corte tem que tirar ALGUMA coisa (senão não paga) e
       tem que tirar uma MINORIA (senão está comendo grama visível). */
    assert.ok(grama.longeDaOrigem > 200,
      `a medição ficou a ${grama.longeDaOrigem.toFixed(0)} m da origem — perto demais para o defeito aparecer`);
    assert.ok(grama.comCorte.tris > 0,
      'com o corte ligado a grama sumiu inteira dentro da sessão, longe da origem');
    const tirado = grama.semCorte.tris - grama.comCorte.tris;
    assert.ok(tirado > 0,
      `o corte do fade não tirou triângulo nenhum em XR (${grama.comCorte.tris} contra ${grama.semCorte.tris})`);
    assert.ok(grama.comCorte.tris >= grama.semCorte.tris * 0.7,
      `o corte tirou ${tirado} de ${grama.semCorte.tris} triângulos de grama (${(100 * tirado / grama.semCorte.tris).toFixed(0)}%) — ` +
      'ele só pode pular as quinas da grade, que ficam além do fade; isso é a grama visível indo embora');
    console.log(`      corte do fade em XR, a ${grama.longeDaOrigem.toFixed(0)} m da origem: ` +
      `${grama.semCorte.tris} -> ${grama.comCorte.tris} triângulos estéreo de grama`);
  });

  it('ANTI-TRAPAÇA: mesma quantidade de lâmina, mesma altura, mesmo alcance', () => {
    const d = grama.retratoDentro, s = grama.retratoSem;
    assert.ok(d.anel < s.anel, `o anel não mudou (${d.anel} dentro, ${s.anel} fora) — nada foi medido`);
    assert.equal(d.chunks, s.chunks, 'o preset tirou ou pôs CHUNK de grama');
    assert.deepEqual(d.laminasPorChunk, s.laminasPorChunk,
      'contagem de lâmina por chunk mudou entre os dois estados — densidade variável é wallhack');
    assert.equal(d.laminasPorChunk.length, 1,
      `chunks com contagens diferentes de lâmina: ${d.laminasPorChunk.join(', ')}`);
    assert.equal(d.laminasTotal, s.laminasTotal,
      `total de lâminas ${d.laminasTotal} com preset contra ${s.laminasTotal} sem ele`);
    assert.equal(d.alcance, s.alcance, 'o raio do tapete de grama mudou — encurtar alcance é wallhack');
    /* ALTURA e SILHUETA: as duas lâminas têm que ter a mesma extensão. É o que
       separa LOD (some a subdivisão) de grama rala (some a grama). */
    const f = grama.formas;
    assert.ok(f.completa.segmentos > f.reduzida.segmentos, 'as duas lâminas são a mesma');
    assert.ok(f.reduzida.triangulos < f.completa.triangulos);
    assert.equal(f.completa.alturaMax, f.reduzida.alturaMax, 'a lâmina reduzida ficou mais baixa');
    assert.equal(f.completa.larguraBase, f.reduzida.larguraBase);
    assert.equal(f.completa.larguraTopo, f.reduzida.larguraTopo);
    /* E o conteúdo do chunk — matriz de instância (posição, giro, ALTURA),
       fase do vento e tint — byte por byte igual nos dois estados. */
    assert.ok(d.bytes.length >= 12 && d.bytes.every(b => typeof b === 'string' && b.length > 40),
      'a sonda de bytes não leu chunk nenhum');
    assert.deepEqual(d.bytes, s.bytes,
      'o preset moveu/redimensionou lâmina: os bytes do chunk não batem');
  });

  it('a grama OBEDECE o anel novo — e volta ao anel do desktop quando ele sai', () => {
    /* Agora são DOIS limiares, então conformidade é o nível inteiro, não um
       booleano: 0 até `anel`, 1 até `anelMin`, 2 depois.

       `temMinima` e não `anelMin` direto: fora da sessão o anel mínimo é
       `Infinity`, e `Infinity` vira `null` ao atravessar o JSON do
       `page.evaluate` — comparar contra ele daria `anel > 0`, ou seja, o teste
       exigiria a lâmina mínima no desktop inteiro. Custou uma execução. */
    const conforme = r => r.mapa.every(c =>
      c.nivel === (r.aneis.temMinima && c.anel > r.aneis.anelMin ? 2
        : c.anel > r.aneis.anel ? 1 : 0));
    assert.ok(conforme(grama.retratoDentro),
      'com o preset, os chunks não seguem o anel que está no CFG: alguém trocou o número e ninguém leu');
    assert.ok(conforme(grama.retratoSem), 'sem o preset, os chunks não seguem o anel do desktop');
    assert.ok(grama.retratoDentro.reduzidos > grama.retratoSem.reduzidos,
      `o preset não reduziu chunk nenhum a mais (${grama.retratoDentro.reduzidos} contra ` +
      `${grama.retratoSem.reduzidos})`);
    assert.equal(grama.retratoDeVolta.anel, grama.retratoDentro.anel,
      'reaplicar o preset não devolveu o anel do headset');
    /* ANEL ZERO tem que chegar na grama como ZERO. `|| 4` o engoliria calado. */
    const ag = grama.retratoAgressivo;
    assert.equal(ag.anel, 0, `o modo agressivo pediu anel ${ag.anel}, não 0`);
    assert.ok(conforme(ag),
      'com anel 0 a grama não obedeceu: o chunk sob os pés é o único que fica com a lâmina completa');
    assert.ok(ag.noMinimo > grama.retratoDentro.noMinimo,
      `o modo agressivo pôs ${ag.noMinimo} chunks na lâmina mínima e o normal ${grama.retratoDentro.noMinimo} ` +
      '— o anel do agressivo não chegou na grama');
  });

  it('o TERCEIRO DEGRAU existe na sessão e some no desktop', () => {
    const d = grama.retratoDentro, s2 = grama.retratoSem;
    /* Dentro da sessão os três níveis convivem: é o que faz a distribuição
       0-1 completa / 2 reduzida / 3+ mínima ser real e não um enum morto. */
    assert.deepEqual(d.niveis, [0, 1, 2],
      `dentro da sessão os níveis de lâmina presentes são ${JSON.stringify(d.niveis)} — ` +
      'sem os três degraus a distribuição que cabe em 500 k não existe');
    assert.deepEqual(d.trisPorNivel, { 0: 8, 1: 4, 2: 2 },
      `triângulos por lâmina em cada degrau: ${JSON.stringify(d.trisPorNivel)} (esperado 8/4/2)`);
    assert.equal(d.temFar, true, 'a sessão não escreveu GRASS_LOD_RING_FAR no CFG');
    /* No desktop o degrau mínimo NÃO EXISTE: a chave some e o anel vira
       Infinity. Um chunk em nível 2 fora da sessão é regressão de PC. */
    assert.equal(s2.temFar, false,
      'GRASS_LOD_RING_FAR sobrou no CFG com o preset desfeito');
    assert.equal(d.aneis.temMinima, true, 'dentro da sessão o anel da lâmina mínima é inalcançável');
    assert.equal(s2.aneis.temMinima, false,
      `sem preset o anel da lâmina mínima é ${s2.aneis.anelMin}, e devia ser inalcançável`);
    assert.ok(!s2.niveis.includes(2),
      `sem o preset ainda há chunk na lâmina mínima: níveis ${JSON.stringify(s2.niveis)}`);
  });

  it('ANTI-TRAPAÇA: a lâmina MÍNIMA tem a mesma altura, base e ponta', () => {
    const f = grama.formas;
    assert.equal(f.minima.segmentos, 1, `a lâmina mínima tem ${f.minima.segmentos} segmentos`);
    assert.equal(f.minima.triangulos, 2,
      `a lâmina mínima custa ${f.minima.triangulos} triângulos (o piso de um quad é 2)`);
    assert.equal(f.completa.alturaMax, f.minima.alturaMax,
      `a lâmina mínima ficou com ${f.minima.alturaMax} de altura contra ${f.completa.alturaMax}`);
    assert.equal(f.completa.larguraBase, f.minima.larguraBase, 'a base da lâmina mínima mudou');
    assert.equal(f.completa.larguraTopo, f.minima.larguraTopo, 'a ponta da lâmina mínima mudou');
  });

  it('trocar o anel não consome UM sorteio do Math.random', () => {
    /* Duas janelas de 40 frames com o mundo congelado: a segunda tem a troca
       de anel no meio. A ordem de consumo do rand seedado é contrato — um
       sorteio a mais aqui é um mundo diferente pra quem está de headset. */
    assert.ok(grama.randSemTroca >= 0);
    assert.equal(grama.randComTroca, grama.randSemTroca,
      `a janela com a troca de anel consumiu ${grama.randComTroca} sorteios contra ` +
      `${grama.randSemTroca} da janela igual sem troca`);
  });

  it('SAIR DA SESSÃO restaura tudo — preset que vaza pro desktop é regressão de PC', async () => {
    /* ESTE TESTE JÁ FOI FALSO, e é a lição mais cara desta rodada. A versão
       anterior chamava `restaurar()` na mão sem NUNCA sair da sessão, então
       não provava que a saída restaura — provava que a função existe. Pior:
       asseverava `getFramebufferScaleFactor() === 1`, e esse getter NÃO EXISTE
       no three r185, então a expressão caía num literal e a asserção não podia
       falhar. Enquanto isso, em produção, `restaurar()` tinha ZERO chamadas: o
       jogador tirava o headset e ficava com as sombras cortadas no monitor.

       Agora o teste sai da sessão de verdade e lê o ESTADO DO JOGO — cascatas,
       alcance de sombra e o LOD DE LÂMINA DA GRAMA — que é o que o jogador
       enxerga no monitor. A grama entrou aqui porque o vazamento dela é o mais
       silencioso dos três: o desktop ficaria com a lâmina de 2 segmentos a
       partir do primeiro anel, para sempre, e ninguém veria erro nenhum. */
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP;
      const estado = () => {
        const lods = G.Grass.debugLod();
        const cx0 = Math.round(G.player.pos.x / MP.CFG.GRASS_CHUNK_SIZE);
        const cz0 = Math.round(G.player.pos.z / MP.CFG.GRASS_CHUNK_SIZE);
        return {
          cascatas: G.csmDebug.castShadow,
          maxFar: G.csmDebug.maxFar,
          cfgFar: G.csmDebug.cfgMaxFar,
          anelGrama: MP.CFG.GRASS_LOD_RING,
          temFarGrama: Object.prototype.hasOwnProperty.call(MP.CFG, 'GRASS_LOD_RING_FAR'),
          noMinimo: lods.filter(l => l.nivel === 2).length,
          // chunks do 2º ao 4º anel: cheios no desktop, reduzidos no preset
          reduzidosNoMeio: lods.filter(l => {
            const a = Math.max(Math.abs(l.cx - cx0), Math.abs(l.cz - cz0));
            return a >= 2 && a <= 4 && l.reduzida;
          }).length,
          laminas: lods.reduce((s, l) => s + l.laminas, 0),
          dentro: G.XR.qualidade.dentro,
          presenting: G.XR.presenting,
        };
      };
      const dentro = estado();
      await G.XR.exit();                              // SAI DE VERDADE
      for (let i = 0; i < 30 && G.XR.presenting; i++) await new Promise(r2 => setTimeout(r2, 50));
      await new Promise(r2 => setTimeout(r2, 300));   // deixa o sync reconciliar
      const fora = estado();
      return { dentro, fora };
    });
    assert.equal(r.dentro.dentro, true, 'o preset não estava aplicado dentro da sessão');
    assert.equal(r.fora.presenting, false, 'a sessão não terminou — o teste não mediu a saída');
    assert.equal(r.fora.dentro, false,
      'saiu da sessão e o preset continua marcado como aplicado');
    assert.deepEqual(r.fora.cascatas, [true, true, true, true],
      `as cascatas de sombra ficaram ${JSON.stringify(r.fora.cascatas)} no monitor depois de sair do VR`);
    assert.equal(r.fora.cfgFar, 160,
      `CFG.CSM_MAX_FAR ficou em ${r.fora.cfgFar} fora da sessão — o desktop herdou o corte do headset`);
    assert.equal(r.fora.anelGrama, ANEL_DESKTOP,
      `CFG.GRASS_LOD_RING ficou em ${r.fora.anelGrama} fora da sessão — o desktop herdou o LOD do headset`);
    assert.equal(r.fora.temFarGrama, false,
      'GRASS_LOD_RING_FAR sobrou no CFG depois de sair do VR — o desktop herdou o degrau mínimo');
    assert.ok(r.dentro.noMinimo > 0,
      'dentro da sessão nenhum chunk estava na lâmina mínima: não havia o que vazar');
    assert.equal(r.fora.noMinimo, 0,
      `${r.fora.noMinimo} chunks continuaram na lâmina MÍNIMA no monitor depois de sair do VR`);
    assert.ok(r.dentro.reduzidosNoMeio > 0,
      'dentro da sessão nenhum chunk do 2º ao 4º anel estava reduzido: não havia o que vazar');
    assert.equal(r.fora.reduzidosNoMeio, 0,
      `${r.fora.reduzidosNoMeio} chunks continuaram com a lâmina reduzida no MONITOR depois de sair do VR`);
    assert.equal(r.fora.laminas, r.dentro.laminas,
      'entrar e sair do VR mudou a quantidade de lâminas de grama do mundo');
  });

  it('restaurar duas vezes não quebra nem desfaz o que não é seu', async () => {
    /* Roda DEPOIS do caso que sai da sessão, então o preset já está desfeito:
       a primeira chamada tem que ser no-op e não pode estragar o estado do
       monitor. Sem isto, um `restaurar()` extra vindo de qualquer caminho
       (saída dupla, sessão perdida por fora) desfaria o que não é seu. */
    const r = await h.play(() => {
      const G = window.__game;
      const antes = G.csmDebug.castShadow.slice();
      const a = G.XR.qualidade.restaurar();
      const b = G.XR.qualidade.restaurar();
      return { a, b, antes, depois: G.csmDebug.castShadow };
    });
    assert.equal(r.a, false, 'fora da sessão o preset já tinha sido desfeito — restaurar de novo é no-op');
    assert.equal(r.b, false);
    assert.deepEqual(r.depois, r.antes, 'restaurar sem ter aplicado mexeu na sombra do monitor');
  });
});
