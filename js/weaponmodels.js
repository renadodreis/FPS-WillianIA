//# allFunctionsCalledOnLoad
/* Veste o arsenal com as armas da armaria (js/armaria.js): troca o desenho
   procedural de js/weapons.js pela arma forjada, pendura as peças que se mexem
   (carregador, ferrolho, telha, gatilho) nos nós que o jogo já anima e põe a
   boca do cano no lugar.

   Até 2026-12 as armas vinham de GLBs baixados, cada um com escala, eixo e
   luneta maciça próprios, e este arquivo os consertava em tempo de execução.
   Forjada, a arma não depende da rede e nasce com a linha de mira livre. */
import * as THREE from 'three';
import { forjar, temForja } from './armaria.js';
import { noSeed } from './meshutils.js';
import { pularEscondido } from './matrizes.js';

export function createWeaponModels({ arsenal }) {
  /* esconde só a geometria procedural da ARMA — âncoras (mag/pump/bolt) e mãos
     continuam existindo e animando (viram alvos invisíveis do rig FP) */
  function esconderProcedural(gun) {
    const keep = new Set();
    for (const k of ['handL', 'handR']) if (gun.parts[k]) gun.parts[k].traverse(o => keep.add(o));
    gun.group.traverse(o => { if (o.isMesh && !keep.has(o)) pularEscondido(o).visible = false; });
  }

  /* o corpo é uma malha, e cada peça que se mexe entra no nó que o jogo já
     anima (ou ganha um, com o pivô em `eixo`) */
  function vestir(gun, { corpo, pecas, muzzle, maoSolta }) {
    esconderProcedural(gun);
    const root = new THREE.Group();
    root.add(corpo);
    gun.group.add(root);
    gun.group.updateWorldMatrix(true, true);
    // na automática a "bomba" é a alavanca do ferrolho: a mão de apoio não anda com ela
    if (maoSolta && gun.parts.handL) gun.group.attach(gun.parts.handL);
    gun.modelRoot = root;
    gun.modelStatus = 'ready';
    gun.pecas = {};
    for (const [nome, { malha, eixo }] of Object.entries(pecas)) {
      let no = gun.parts[nome];
      if (!no || no.isMesh) {                      // o ferrolho procedural é a própria caixa: vira nó
        const antes = no;
        no = new THREE.Group();
        if (antes) { no.position.copy(antes.position); no.userData = antes.userData; gun.parts[nome] = no; }
        else if (eixo) no.position.fromArray(eixo);
        gun.group.add(no);
      }
      gun.group.add(malha);
      malha.updateWorldMatrix(true, false);
      no.updateWorldMatrix(true, false);
      no.attach(malha);
      gun.pecas[nome] = no;
    }
    gun.muzzleAnchor.position.fromArray(muzzle);
  }

  /* Uma arma por vez, com o laço livre entre elas: forjar as oito num quadro só
     seguraria o boot do celular. A que está na mão vem primeiro. */
  const fila = arsenal.map((gun, idx) => ({ gun, idx })).filter(d => d.gun && temForja(d.idx))
    .sort((a, b) => (b.gun.group.visible - a.gun.group.visible) || (a.gun.locked - b.gun.locked));
  const ready = (async () => {
    for (const { gun, idx } of fila) {
      noSeed(() => vestir(gun, forjar(idx)));
      await new Promise(r => setTimeout(r, 0));
    }
  })();

  const status = () => fila.map(({ gun, idx }) => ({ idx, status: gun.modelStatus || 'fila' })).sort((a, b) => a.idx - b.idx);
  return { ready, status };
}
