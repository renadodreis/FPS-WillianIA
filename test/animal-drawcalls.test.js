/* ================================================================
   QA — FUSÃO DO CORPO DOS ANIMAIS (draw calls)

   O cervo era montado com 12 `new THREE.Mesh` soltos e o lobo com 10, e cada
   um é UMA draw call. Medido no viewport de celular (844×390 @2, `?mobile=1`,
   WORLD_SEED=424242, câmera onde o forceStart deixa), os 13 animais custavam
   44 das 365 draw calls do frame — 12 %. Diferente dos executivos da Torre
   Nexus (0 a 248 conforme o enquadramento), esse custo é PERMANENTE: os
   animais estão espalhados pelo mapa inteiro e sempre há alguns no frustum.

   js/animals.js chama js/meshutils.js:fuseBody, que junta as peças em uma
   malha só (a superfície de cada peça vai no vértice) usando as PERNAS como
   ossos rígidos de peso 1 — mesmo caminho da fusão dos inimigos (d06609f). Este arquivo é a
   rede de proteção do que NÃO pode mudar junto:

     1. draw calls caem de verdade (medição pelo renderer, não contagem de
        malhas por procuração);
     2. a silhueta de CADA material, na pose de caminhada de amplitude máxima,
        é a mesma casa decimal por casa decimal;
     3. a silhueta que projeta sombra é a mesma — e continua sendo UMA peça
        (o corpo), porque o resto do animal nunca projetou;
     4. os materiais continuam todos registrados no CSM;
     5. a esfera delimitadora do SkinnedMesh cobre TODA a faixa de pose que o
        código produz (armadilha do three r185: ela não acompanha os ossos) e
        não sobra muito além dela, senão a fusão engorda o culling;
     6. o acerto continua sendo esfera analítica (hitSpheres), não malha;
     7. o contrato do `Math.random` seedado não andou — fundir cria objetos
        THREE novos e cada UUID come 4 sorteios do stream do worldgen.

   Os dourados abaixo foram colhidos em HEAD (13b3552), WORLD_SEED=424242,
   ANTES de a fusão existir — e recapturados em 2026-09-28, quando o layout
   da seed mudou, validados contra aqueles (ver o comentário do OURO).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { LER_PECAS } = require('./helpers/pecas');
const { contarSorteio } = require('./helpers/sorteio');

/* A pose dos DOURADOS: o balanço antigo das pernas (|sw| <= 0,55 em rotation.x,
   legs[0]=legs[3]=sw, legs[1]=legs[2]=-sw), que é a pose em que eles foram colhidos
   antes da fusão. Ela continua servindo para provar que a fusão não muda a silhueta
   (o osso rígido leva a peça para onde o galho levava, em qualquer pose); a faixa que o
   update produz hoje é a de baixo, e é ela que a esfera tem de cobrir. */
const SW = 0.55;
/* E a faixa que o update produz desde a passada nova (js/bichoforma.js: a perna gira
   em rotation.z, estica até o chão; a cabeça é osso): `ang − nariz do corpo` vai até
   0,644 + 0,7 rad, o tombo descontado até 0,6, o comprimento de 62 % a 128 %, e a
   cabeça vira 1,1 rad e baixa 1 (pastar) ou sobe 0,6 (latir) */
const PERNA_MAX = 1.35, TOMBO_MAX = 0.6, ESTICA = [0.62, 1.28], CABECA = [[0, 0], [1.1, -1], [-1.1, -1], [1.1, 0.6], [-1.1, 0.6]];

/* Teto de draw calls de COR por animal: uma malha (`unir`, js/meshutils.js).
   Eram 4 (cervo) e 2 (lobo) com uma por material. */
const TETO = { cervo: 1, lobo: 1 };
const TETO_TOTAL = 13; // um por animal (146 antes de qualquer fusão)
/* O passe de sombra é medido à parte: só o corpo projeta, antes e depois, e
   é UMA peça — então continua custando 1 draw por cascata que atualizar. */
const TETO_SOMBRA = 1;

/* Sobra máxima, EM METROS, entre o raio da esfera delimitadora e o vértice
   mais distante em TODA a varredura de pose. É o custo de culling que o
   boundsFactor compra: cada centímetro é um animal que continua sendo
   desenhado logo depois de sair da tela.

   Em metros de propósito, e não como fator: quem decide o raio de partida é
   js/meshutils.js:fuseBody (arquivo de outro dono, e a receita dele mudou no
   meio desta rodada — já foi meia-diagonal da caixa, hoje é a maior distância
   real a um vértice). O que este teste garante é o RESULTADO, independente da
   receita. A fusão dos inimigos precisou de fator 1,5 porque o braço de mira
   sai muito do repouso; a perna do animal balança ±0,55 rad em torno do
   quadril e mal sai — os números medidos estão no comentário de
   js/animals.js. */
const SOBRA_MAX = 0.30;

/* Dourados por índice de animal (a lista nasce com 8 cervos e depois
   5 lobos; o tamanho de cada cervo é sorteado, por isso as caixas diferem).
   Chave do material = cor|rugosidade|metalicidade; valor = caixa [min, max]
   que os vértices DAQUELE material ocupam com o grupo na origem e as pernas
   na pose acima. `caixaSombra` é a caixa só das peças com castShadow.

   RECAPTURADOS em 2026-09-28: as construções passaram a sortear num PRNG
   próprio (js/paredes.js) e o stream seedado depois delas encurtou — os
   8 cervos nasceram com OUTROS tamanhos, e caixa/esfera escalam com o
   tamanho. Os de HEAD 13b3552 (antes da fusão) estão no histórico deste
   arquivo, e foram eles que validaram os novos SEM passar pelo código atual:
   um modelo afim por coordenada (a + b·tamanho) ajustado nos 8 cervos
   pré-fusão prevê cada caixa nova a ≤ 0,00093 m (a tolerância aqui é
   0,002); as esferas batem com 0,55/0,62/0,24/0,85 × tamanho (os
   coeficientes que os dourados pré-fusão dão) a ≤ 0,00009 m; os 5 lobos
   (tamanho fixo) saíram idênticos aos pré-fusão.
   RECAPTURADO de novo em 2026-09-28: árvores, pedras e cactos passaram a
   sortear num PRNG próprio (js/obstaculos.js) para os bots os enxergarem
   (B7), e o stream seedado depois da vegetação encurtou 7.756 sorteios na
   seed 424242 — tudo aqui é a jusante.
   Validados do mesmo jeito, sem passar pelo código atual: o modelo afim
   ajustado nos 8 cervos da captura anterior prevê cada caixa nova a
   ≤ 0,00077 m e cada esfera a ≤ 0,00007 m; os 5 lobos não mudaram. */
const OURO = [
  { size: 1.0784, predador: false,
    caixaSombra: [[-0.604, 0.388, -0.267], [0.604, 0.949, 0.267]],
    hitSpheres: [{ r: 0.5931, part: 'body', dy: 0.6686 }, { r: 0.2588, part: 'head', dy: 0.9166 }],
    porMaterial: {
      '9a6b42|r0.8|m0': [[-0.665, 0.057, -0.47], [0.841, 1.154, 0.47]],
      '9a7e54|r0.7|m0': [[0.386, 1.069, -0.171], [0.515, 1.344, 0.173]],
    } },
  { size: 1.094, predador: false,
    caixaSombra: [[-0.613, 0.394, -0.271], [0.613, 0.963, 0.271]],
    hitSpheres: [{ r: 0.6017, part: 'body', dy: 0.6783 }, { r: 0.2626, part: 'head', dy: 0.9299 }],
    porMaterial: {
      '9a6b42|r0.8|m0': [[-0.675, 0.058, -0.476], [0.853, 1.171, 0.476]],
      '9a7e54|r0.7|m0': [[0.392, 1.086, -0.172], [0.522, 1.362, 0.174]],
    } },
  { size: 0.995, predador: false,
    caixaSombra: [[-0.557, 0.358, -0.246], [0.557, 0.876, 0.246]],
    hitSpheres: [{ r: 0.5473, part: 'body', dy: 0.6169 }, { r: 0.2388, part: 'head', dy: 0.8458 }],
    porMaterial: {
      '9a6b42|r0.8|m0': [[-0.613, 0.053, -0.433], [0.776, 1.065, 0.433]],
      '9a7e54|r0.7|m0': [[0.351, 0.975, -0.164], [0.48, 1.251, 0.166]],
    } },
  { size: 1.0415, predador: false,
    caixaSombra: [[-0.583, 0.375, -0.258], [0.583, 0.917, 0.258]],
    hitSpheres: [{ r: 0.5728, part: 'body', dy: 0.6457 }, { r: 0.25, part: 'head', dy: 0.8853 }],
    porMaterial: {
      '9a6b42|r0.8|m0': [[-0.642, 0.055, -0.454], [0.812, 1.114, 0.454]],
      '9a7e54|r0.7|m0': [[0.37, 1.027, -0.168], [0.5, 1.303, 0.17]],
    } },
  { size: 0.9101, predador: false,
    caixaSombra: [[-0.51, 0.328, -0.225], [0.51, 0.801, 0.225]],
    hitSpheres: [{ r: 0.5006, part: 'body', dy: 0.5643 }, { r: 0.2184, part: 'head', dy: 0.7736 }],
    porMaterial: {
      '9a6b42|r0.8|m0': [[-0.561, 0.048, -0.396], [0.71, 0.974, 0.396]],
      '9a7e54|r0.7|m0': [[0.315, 0.88, -0.157], [0.445, 1.156, 0.159]],
    } },
  { size: 1.1069, predador: false,
    caixaSombra: [[-0.62, 0.398, -0.274], [0.62, 0.974, 0.274]],
    hitSpheres: [{ r: 0.6088, part: 'body', dy: 0.6863 }, { r: 0.2656, part: 'head', dy: 0.9408 }],
    porMaterial: {
      '9a6b42|r0.8|m0': [[-0.682, 0.058, -0.482], [0.863, 1.184, 0.482]],
      '9a7e54|r0.7|m0': [[0.398, 1.1, -0.173], [0.527, 1.376, 0.175]],
    } },
  { size: 1.0152, predador: false,
    caixaSombra: [[-0.569, 0.365, -0.251], [0.569, 0.893, 0.251]],
    hitSpheres: [{ r: 0.5584, part: 'body', dy: 0.6294 }, { r: 0.2436, part: 'head', dy: 0.8629 }],
    porMaterial: {
      '9a6b42|r0.8|m0': [[-0.626, 0.054, -0.442], [0.792, 1.086, 0.442]],
      '9a7e54|r0.7|m0': [[0.359, 0.998, -0.166], [0.489, 1.274, 0.167]],
    } },
  { size: 1.0936, predador: false,
    caixaSombra: [[-0.612, 0.394, -0.27], [0.612, 0.962, 0.27]],
    hitSpheres: [{ r: 0.6015, part: 'body', dy: 0.678 }, { r: 0.2625, part: 'head', dy: 0.9295 }],
    porMaterial: {
      '9a6b42|r0.8|m0': [[-0.674, 0.058, -0.476], [0.853, 1.17, 0.476]],
      '9a7e54|r0.7|m0': [[0.392, 1.086, -0.172], [0.522, 1.361, 0.174]],
    } },
  { size: 0.85, predador: true,
    caixaSombra: [[-0.476, 0.306, -0.21], [0.476, 0.748, 0.21]],
    hitSpheres: [{ r: 0.4675, part: 'body', dy: 0.527 }, { r: 0.204, part: 'head', dy: 0.7225 }],
    porMaterial: { '4a4a52|r0.8|m0': [[-0.524, 0.045, -0.37], [0.663, 0.91, 0.37]] } },
  { size: 0.85, predador: true,
    caixaSombra: [[-0.476, 0.306, -0.21], [0.476, 0.748, 0.21]],
    hitSpheres: [{ r: 0.4675, part: 'body', dy: 0.527 }, { r: 0.204, part: 'head', dy: 0.7225 }],
    porMaterial: { '4a4a52|r0.8|m0': [[-0.524, 0.045, -0.37], [0.663, 0.91, 0.37]] } },
  { size: 0.85, predador: true,
    caixaSombra: [[-0.476, 0.306, -0.21], [0.476, 0.748, 0.21]],
    hitSpheres: [{ r: 0.4675, part: 'body', dy: 0.527 }, { r: 0.204, part: 'head', dy: 0.7225 }],
    porMaterial: { '4a4a52|r0.8|m0': [[-0.524, 0.045, -0.37], [0.663, 0.91, 0.37]] } },
  { size: 0.85, predador: true,
    caixaSombra: [[-0.476, 0.306, -0.21], [0.476, 0.748, 0.21]],
    hitSpheres: [{ r: 0.4675, part: 'body', dy: 0.527 }, { r: 0.204, part: 'head', dy: 0.7225 }],
    porMaterial: { '4a4a52|r0.8|m0': [[-0.524, 0.045, -0.37], [0.663, 0.91, 0.37]] } },
  { size: 0.85, predador: true,
    caixaSombra: [[-0.476, 0.306, -0.21], [0.476, 0.748, 0.21]],
    hitSpheres: [{ r: 0.4675, part: 'body', dy: 0.527 }, { r: 0.204, part: 'head', dy: 0.7225 }],
    porMaterial: { '4a4a52|r0.8|m0': [[-0.524, 0.045, -0.37], [0.663, 0.91, 0.37]] } },
];

/* O TAMANHO do cervo é sorteado, e o sorteio anda quando o relevo muda (a estrada,
   6c3cb81, trocou os oito). O dourado vale mesmo assim: caixa e esfera são retas no
   tamanho, então a reta ajustada nos 8 cervos da tabela diz a medida de qualquer
   outro. O lobo tem tamanho fixo e é comparado direto. */
const CERVOS = OURO.filter(o => !o.predador);
function previsto(size, ler) {
  const n = CERVOS.length, mx = CERVOS.reduce((a, o) => a + o.size, 0) / n, my = CERVOS.reduce((a, o) => a + ler(o), 0) / n;
  const b = CERVOS.reduce((a, o) => a + (o.size - mx) * (ler(o) - my), 0) / CERVOS.reduce((a, o) => a + (o.size - mx) ** 2, 0);
  return my + b * (size - mx);
}
const esperado = (i, a, ler) => (OURO[i].predador ? ler(OURO[i]) : previsto(a.size, ler));

/* Quantos sorteios semeados a criação dos 13 animais gasta, fora a busca de lugar
   (`spawnPos` tenta de novo na água e na ladeira). O mesmo antes e depois da estrada. Cada objeto do three criado fora
   do `noSeed` são 4 a mais: é a fusão que este número vigia. */
const SORTEIOS = 1591;

describe('Animais — corpo fundido sem mudar o que aparece',
  { skip: !CHROME && 'Chrome não encontrado' }, () => {
    let h, r;
    before(async () => {
      h = await bootGame({ port: 3249, protocolTimeout: 600000, initScripts: [contarSorteio] });
      r = await h.play((SW, LER, FAIXA) => {
        const { PERNA_MAX, TOMBO_MAX, ESTICA, CABECA } = FAIXA;
        const G = window.__game, MP = window.__MP, THREE = MP.THREE, R = MP.renderer;
        const ler = (0, eval)('(' + LER + ')')(THREE);
        const rd = v => +v.toFixed(3);

        const pose = (a, sw) => {
          const g = a.group;
          g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.setScalar(1);
          a.legs[0].rotation.set(sw, 0, 0); a.legs[3].rotation.set(sw, 0, 0);
          a.legs[1].rotation.set(-sw, 0, 0); a.legs[2].rotation.set(-sw, 0, 0);
          for (const l of a.legs) l.scale.set(1, 1, 1);
          if (a.cabeca) a.cabeca.rotation.set(0, 0, 0);
          g.updateMatrixWorld(true);
          if (a.skeleton) a.skeleton.update();
          a.group.traverse(o => {
            if (o.isSkinnedMesh && o.skeleton) o.skeleton.update();
          });
        };
        /* a pose nova: perna (x, 0, z) com o comprimento `e`, cabeça (0, cy, cp) */
        const poseNova = (a, x, z, e, cy, cp) => {
          pose(a, 0);
          for (const l of a.legs) { l.rotation.set(x, 0, z); l.scale.set(1, e, 1); }
          a.cabeca.rotation.set(0, cy, cp);
          a.group.updateMatrixWorld(true);
          a.group.traverse(o => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.update(); });
        };
        const vertsLocal = (mesh, cb, indices = null) => {
          const v = new THREE.Vector3();
          const pos = mesh.geometry.attributes.position;
          for (let k = 0; k < (indices ? indices.length : pos.count); k++) {
            const i = indices ? indices[k] : k;
            if (mesh.isSkinnedMesh) mesh.getVertexPosition(i, v);
            else v.fromBufferAttribute(pos, i);
            cb(v, i);
          }
        };

        /* Draw calls REAIS: só este animal visível na cena, renderer.info com
           autoReset desligado (técnica do js/perfhud.js) — é medição, não
           contagem de malhas por procuração. Três renders separam o custo:
           com tudo, com o castShadow do animal desligado e com o animal
           escondido. Assim a conta de COR não fica escondida atrás do passe de
           sombra, e o passe de sombra vira um número próprio. */
        const draws = a => {
          const ocultos = [];
          MP.scene.traverse(o => {
            if (!(o.isMesh || o.isSkinnedMesh || o.isPoints || o.isSprite || o.isLine) || !o.visible) return;
            let p = o, meu = false;
            while (p) { if (p === a.group) { meu = true; break; } p = p.parent; }
            if (!meu) { o.visible = false; ocultos.push(o); }
          });
          MP.camera.position.set(0, 0.9, 3.4);
          MP.camera.lookAt(0, 0.6, 0);
          MP.camera.updateMatrixWorld(true);
          const auto = R.info.autoReset;
          R.info.autoReset = false;
          const conta = () => {
            MP.scene.updateMatrixWorld(true);
            R.setRenderTarget(null);
            R.render(MP.scene, MP.camera); // aquece
            R.info.reset();
            R.render(MP.scene, MP.camera);
            return R.info.render.calls;
          };
          const cheio = conta();              // cor + sombra do animal
          const projetavam = [];
          a.group.traverse(o => { if (o.castShadow) { o.castShadow = false; projetavam.push(o); } });
          const semSombra = conta();          // só cor
          a.group.visible = false;            // fundo do palco (céu) sozinho
          const vazio = conta();
          a.group.visible = true;
          for (const o of projetavam) o.castShadow = true;
          R.info.autoReset = auto;
          for (const o of ocultos) o.visible = true;
          return { cor: semSombra - vazio, sombra: cheio - semSombra };
        };

        const perfis = G.Animals.list.map(a => {
          a.alive = true; a.enabled = true; a.group.visible = true;
          pose(a, SW);
          const porMat = {}, caixaSombra = new THREE.Box3();
          let malhas = 0, sombras = 0, fundidas = 0;
          const semCsm = [];
          const w = new THREE.Vector3();
          a.group.traverse(o => {
            if (!(o.isMesh || o.isSkinnedMesh) || !o.visible) return;
            malhas++;
            if (o.castShadow) sombras++;
            if (o.isSkinnedMesh) fundidas++;
            const m = o.material;
            const { pecas, sombra } = ler(o, (cor, tipo, rug, met) => `${cor}|r${rug}|m${met}`);
            for (const { chave: key, indices } of pecas) {
              const box = porMat[key] ? new THREE.Box3(
                new THREE.Vector3(...porMat[key][0]), new THREE.Vector3(...porMat[key][1])) : new THREE.Box3();
              vertsLocal(o, (v, i) => {
                w.copy(v).applyMatrix4(o.matrixWorld);
                box.expandByPoint(w);
                if (sombra.has(i)) caixaSombra.expandByPoint(w);
              }, indices);
              porMat[key] = [box.min.toArray().map(rd), box.max.toArray().map(rd)];
              if (m.isMeshStandardMaterial && !G.csmDebug.hasMaterial(m)) semCsm.push(key);
            }
          });

          /* ESFERA (r185): fuseBody dá a MESMA esfera às malhas de um animal
             (o bicho é uma unidade de culling só) e a monta como
             "maior distância real a um vértice em repouso × boundsFactor".
             Mede o que decide o fator:
               - `foraDaEsfera`: vértice fora dela em QUALQUER pose que o
                 update produz — se sobrar um, o animal some da tela andando;
               - `raioRepouso`: a distância máxima em REPOUSO, isto é, o raio
                 com fator 1;
               - `maxDist`: a mesma distância varrendo toda a faixa de pose. A
                 razão entre as duas é o fator MÍNIMO que cobre a caminhada;
               - `sobra`: quanto o raio passa de `maxDist`, em metros — o custo
                 de culling que o fator escolhido compra. */
          let foraDaEsfera = 0, raio = 0, maxDist = 0, raioRepouso = 0, semEsfera = 0;
          const fundidasList = [];
          a.group.traverse(o => { if (o.isSkinnedMesh) fundidasList.push(o); });
          for (const o of fundidasList) {
            if (!o.boundingSphere) semEsfera++;
            else raio = Math.max(raio, o.boundingSphere.radius);
          }
          /* a faixa de pose: a de sempre (balanço em rotation.x, que é a dos dourados) e a
             que o update produz HOJE (js/bichoforma.js): perna para a frente e para trás até
             PERNA_MAX (a abertura mais o nariz do corpo na ladeira, que ela desconta para
             ficar de prumo), o tombo de lado descontado, esticada ou encolhida até o chão,
             e a cabeça virada e baixa de pastar ou erguida de latir */
          const poses = [];
          for (let k = 0; k <= 12; k++) poses.push(() => pose(a, -SW + (2 * SW * k) / 12));
          for (const z of [-PERNA_MAX, 0, PERNA_MAX]) for (const x of [-TOMBO_MAX, 0, TOMBO_MAX]) for (const e of ESTICA) for (const [cy, cp] of CABECA)
            poses.push(() => poseNova(a, x, z, e, cy, cp));
          for (const [k, fazer] of poses.entries()) {
            const sw = k <= 12 ? -SW + (2 * SW * k) / 12 : 1;
            fazer();
            for (const o of fundidasList) {
              if (!o.boundingSphere) continue;
              const c = o.boundingSphere.center, rr = o.boundingSphere.radius;
              vertsLocal(o, v => {
                const d = v.distanceTo(c);
                if (d > maxDist) maxDist = d;
                if (Math.abs(sw) < 1e-9 && d > raioRepouso) raioRepouso = d;
                if (d > rr + 1e-4) foraDaEsfera++;
              });
            }
          }
          pose(a, SW);

          return { malhas, sombras, fundidas, semEsfera, foraDaEsfera,
            raio: +raio.toFixed(4), raioRepouso: +raioRepouso.toFixed(4),
            fatorMinimo: +(maxDist / Math.max(raioRepouso, 1e-6)).toFixed(4),
            sobra: +(raio - maxDist).toFixed(4),
            semCsm: [...new Set(semCsm)].sort(),
            caixaSombra: [caixaSombra.min.toArray().map(rd), caixaSombra.max.toArray().map(rd)],
            porMaterial: porMat,
            pernas: a.legs.length,
            pernasGiram: a.legs.map(l => +l.rotation.x.toFixed(3)),
            size: +a.size.toFixed(4), predador: a.predator,
            hitSpheres: a.hitSpheres().map(s => ({ r: +s.r.toFixed(4), part: s.part,
              dy: +(s.c.y - a.group.position.y).toFixed(4) })),
            ...draws(a) };
        });
        return { sorteio: window.__sorteio, perfis };
      }, SW, LER_PECAS, { PERNA_MAX, TOMBO_MAX, ESTICA, CABECA });
    });
    after(async () => { if (h) await h.close(); });

    it('dado cada animal no frame, então gasta draw calls dentro do orçamento', () => {
      const p = r.perfis;
      assert.equal(p.length, OURO.length, 'a lista de animais mudou de tamanho');
      let total = 0;
      for (const [i, a] of p.entries()) {
        const teto = a.predador ? TETO.lobo : TETO.cervo;
        assert.ok(a.cor > 0, `animal ${i} não desenhou nada — teste vazio`);
        assert.ok(a.cor <= teto,
          `animal ${i} (${a.predador ? 'lobo' : 'cervo'}) gastou ${a.cor} draw calls de cor ` +
          `(teto ${teto}, eram ${a.predador ? 10 : 12}); ${a.malhas} malhas`);
        assert.equal(a.malhas, a.cor, `animal ${i}: malha visível que não vira draw call`);
        assert.equal(a.sombra, TETO_SOMBRA,
          `animal ${i}: ${a.sombra} draw calls de sombra (só o corpo projeta, era ${TETO_SOMBRA})`);
        total += a.cor;
      }
      assert.ok(total <= TETO_TOTAL,
        `os 13 animais gastam ${total} draw calls de cor (teto ${TETO_TOTAL}, eram 146)`);
    });

    for (const [i, ouro] of OURO.entries()) {
      it(`animal ${i} (${ouro.predador ? 'lobo' : 'cervo'}): cada material ocupa o MESMO volume na pose animada`, () => {
        const a = r.perfis[i];
        if (ouro.predador) assert.equal(a.size, ouro.size);
        else assert.ok(a.size >= 0.9 && a.size <= 1.15, `cervo de tamanho ${a.size}`);
        assert.deepEqual(Object.keys(a.porMaterial).sort(), Object.keys(ouro.porMaterial).sort(),
          'a fusão perdeu ou inventou um material');
        const dif = [];
        for (const k of Object.keys(ouro.porMaterial)) {
          const agora = a.porMaterial[k];
          for (let x = 0; x < 2; x++) for (let y = 0; y < 3; y++) {
            const cx = esperado(i, a, o => o.porMaterial[k][x][y]);
            if (Math.abs(agora[x][y] - cx) > 0.002)
              dif.push(`${k} [${x}][${y}]: ouro ${cx.toFixed(4)} agora ${agora[x][y]}`);
          }
        }
        assert.deepEqual(dif, [], `silhueta por material mudou:\n${dif.join('\n')}`);
      });
    }

    it('dada a fusão, então a silhueta que projeta sombra é a mesma peça', () => {
      const dif = [];
      for (const [i, a] of r.perfis.entries()) {
        assert.equal(a.sombras, 1,
          `animal ${i}: ${a.sombras} malhas com castShadow (só o corpo projetava)`);
        for (let x = 0; x < 2; x++) for (let y = 0; y < 3; y++) {
          const cx = esperado(i, a, o => o.caixaSombra[x][y]);
          if (Math.abs(a.caixaSombra[x][y] - cx) > 0.002)
            dif.push(`animal ${i} caixa de sombra [${x}][${y}]: ouro ${cx.toFixed(4)} agora ${a.caixaSombra[x][y]}`);
        }
      }
      assert.deepEqual(dif, [], dif.join('\n'));
    });

    it('dados os materiais dos animais, então todos continuam nas cascatas do CSM', () => {
      const maus = r.perfis.flatMap((a, i) => a.semCsm.map(k => `animal ${i}: ${k}`));
      assert.deepEqual(maus, [], `material de animal fora do CSM: ${maus.join(', ')}`);
    });

    it('dada a pose animada, então a esfera delimitadora cobre o animal (r185)', () => {
      const soltos = [];
      for (const [i, a] of r.perfis.entries()) {
        assert.ok(a.fundidas > 0, `animal ${i}: nenhuma malha fundida (SkinnedMesh)`);
        assert.equal(a.semEsfera, 0, `animal ${i}: SkinnedMesh sem boundingSphere própria`);
        if (a.foraDaEsfera) soltos.push(`animal ${i}: ${a.foraDaEsfera} vértices fora (o fator que cobre a pose é ${a.fatorMinimo}× o repouso)`);
      }
      assert.deepEqual(soltos, [],
        `vértice fora da bounding sphere: o animal some da tela ao andar\n${soltos.join('\n')}`);
    });

    it('dado o boundsFactor escolhido, então a esfera não engrossa o culling', () => {
      const folgados = [];
      for (const [i, a] of r.perfis.entries())
        if (a.sobra > SOBRA_MAX)
          folgados.push(`animal ${i}: ${a.sobra} m de sobra (raio ${a.raio} m, ` +
            `mínimo que cobre a pose ${a.fatorMinimo}× o repouso)`);
      assert.deepEqual(folgados, [],
        `sobra acima de ${SOBRA_MAX} m (o inimigo levou 1,6–2,1 m com fator generoso; não repetir):\n${folgados.join('\n')}`);
    });

    it('dada a fusão, então a hitbox analítica e as quatro pernas continuam iguais', () => {
      for (const [i, a] of r.perfis.entries()) {
        assert.equal(a.pernas, 4, `animal ${i} perdeu perna`);
        assert.deepEqual(a.pernasGiram, [SW, -SW, -SW, SW],
          `animal ${i}: a perna não guarda mais a rotação que o update escreve`);
        assert.deepEqual(a.hitSpheres.map(s => s.part), ['body', 'head']);
        a.hitSpheres.forEach((s, n) => ['r', 'dy'].forEach(k => {
          const cx = esperado(i, a, o => o.hitSpheres[n][k]);
          assert.ok(Math.abs(s[k] - cx) <= 2e-4, `animal ${i}: hitbox mudou (${s.part}.${k} ${s[k]}, ouro ${cx.toFixed(4)})`);
        }));
      }
    });

    it('a fusão não gasta sorteio semeado: a conta de quem cria os animais é a de sempre', () => {
      const n = Object.entries(r.sorteio).reduce((a, [k, v]) => a + (/^animals\.js:/.test(k) && !/spawnPos/.test(k) ? v : 0), 0);
      assert.equal(n, SORTEIOS, `criar os animais gastou ${n} sorteios: ${JSON.stringify(Object.fromEntries(Object.entries(r.sorteio).filter(([k]) => /^animals/.test(k))))}`);
      assert.ok(new Set(r.perfis.slice(0, 8).map(a => a.size)).size >= 6, 'os cervos têm tamanhos diferentes');
    });
  });

describe('Animais — tiro depois da fusão', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 3250, protocolTimeout: 600000 }); });
  after(async () => { if (h) await h.close(); });

  it('dado um tiro mirado na esfera da cabeça, então o animal toma dano', async () => {
    const r = await h.play(() => {
      const QA = window.QA, G = QA.G, MP = QA.MP;
      QA.reset(30, 30);
      // esqueletos e demais alvos fora do caminho do raio
      for (const sk of G.Skeletons.list) { sk.alive = false; sk.group.visible = false; }
      for (const a of G.Animals.list) { a.alive = false; a.enabled = false; }
      const alvo = G.Animals.list.find(a => a.predator);
      alvo.alive = true; alvo.enabled = true; alvo.group.visible = true;
      alvo.hp = 70;
      const P = MP.player.pos;
      alvo.group.position.set(P.x, MP.groundAt(P.x, P.z + 8, 999), P.z + 8);
      alvo.yaw = Math.PI; alvo.group.rotation.y = alvo.yaw - Math.PI / 2;
      const cabeca = alvo.hitSpheres().find(s => s.part === 'head');
      const antes = alvo.hp;
      QA.aimAt(cabeca.c.x, cabeca.c.y, cabeca.c.z);
      G.mouse.clicked = true; G.mouse.shooting = true;
      QA.tick(2);
      G.mouse.clicked = false; G.mouse.shooting = false;
      return { antes, depois: alvo.hp };
    });
    assert.ok(r.depois < r.antes,
      `tiro mirado na esfera da cabeça não tirou vida (${r.antes} -> ${r.depois})`);
  });
});
