//# allFunctionsCalledOnLoad
/* ================================================================
   O GOLEM DA FORTALEZA (sala online): o corpo dele.

   Eram oito caixas e uma bola, nove comandos de desenho por olho, com as pernas
   balançando como tesoura e a sola correndo no chão. Agora é a quinta espécie de
   js/corpos.js: pedra empilhada numa geometria só, com o programa que os outros já
   compilaram; o pé que pisa fica no lugar, e quando morre ele DESMONTA.

   A luta é de br-game.js: rota, alcance, dano e tempo não mudaram, só o orbe
   espera ele se virar (não sai das costas). O que mudou é o AVISO: ele ergue os
   braços antes do murro, e o núcleo carrega antes do orbe.

   `group` é a âncora da partida e olha para -Z, como sempre olhou; o corpo
   desenhado (que olha para +Z, como todos) vira com peso em vez de estalar: em
   luta ele encara o alvo o tempo todo, senão a frente da âncora.
   ================================================================ */
import { corposDe } from './corpos.js';
import { noSeed } from './meshutils.js';

const GIRO = 3.2;                              // rad/s: o tronco de cinco metros não estala
const curto = a => Math.atan2(Math.sin(a), Math.cos(a));

export function criarGolem({ THREE, scene, heightAt, csmMat = null }) {
  return noSeed(() => {
    const group = new THREE.Group(), g = new THREE.Group(), core = new THREE.Object3D();
    group.name = 'golem'; scene.add(group, g);
    const corpo = corposDe(scene, csmMat).corpo('golem', g, { chao: heightAt }), pose = corpo.pose;
    group.add(core);
    let murro = 0, pronto = false;
    const nucleo = { c: new THREE.Vector3(), r: 0.42, part: 'core' }, saida = [nucleo], v = new THREE.Vector3();
    pose.ergue = 0;

    function hitSpheres() {
      g.position.copy(group.position);             // a âncora manda: quem a moveu neste instante já é alvo no lugar novo
      const l = corpo.esferas(), e = corpo.ossos[1].elements, S = Math.sin(g.rotation.y), C = Math.cos(g.rotation.y);
      // o meio do núcleo, no osso do tronco (js/corpoforma.js, `golem`)
      const x = e[4] * 0.96 + e[8] * 0.78 + e[12], y = e[5] * 0.96 + e[9] * 0.78 + e[13], z = e[6] * 0.96 + e[10] * 0.78 + e[14];
      nucleo.c.set(g.position.x + x * C + z * S, g.position.y + y, g.position.z - x * S + z * C);
      for (let i = 0; i < l.length; i++) saida[i + 1] = l[i];
      return saida;
    }
    return {
      group, core, corpo, hitSpheres,
      /* o corpo desenhado já olha para lá? (o orbe não sai das costas dele) */
      encara: rumo => Math.abs(curto(rumo - g.rotation.y)) < 0.5,
      /* o murro caiu agora */
      bater() { murro = 1e-4; pose.ergue = 0; },
      /* um quadro. `murroEm`/`orbeEm`: segundos até o próximo golpe, se o jogador
         está ao alcance dele (Infinity: não está). `alto`: ângulo até o alvo;
         `rumo`: para onde encarar (atan2(x, z)), ou null: a frente da âncora */
      passo(dt, { murroEm = Infinity, orbeEm = Infinity, alto = 0, rumo = null } = {}) {
        g.position.copy(group.position);
        const quer = rumo === null ? group.rotation.y + Math.PI : rumo, falta = curto(quer - g.rotation.y);
        g.rotation.y = pronto ? g.rotation.y + Math.max(-GIRO * dt, Math.min(GIRO * dt, falta)) : quer;
        pronto = true;
        if (murro > 0) { murro += dt / 0.9; if (murro >= 1) murro = 0; }
        pose.golpe = murro > 0 ? murro : -1;
        const k = Math.min(1, dt * 7), ergue = murro > 0 ? 0 : murroEm < 0.6 ? 1 : 0;
        pose.ergue += (ergue - pose.ergue) * k;
        pose.aviso += ((orbeEm < 0.45 || ergue ? 0.8 : 0) - pose.aviso) * k;
        pose.mira += ((orbeEm < 1e9 ? 1 : 0) - pose.mira) * k; pose.alto = alto;
        corpo.quadro(dt);
        hitSpheres(); group.updateMatrixWorld(true); core.position.copy(group.worldToLocal(v.copy(nucleo.c)));
      },
      /* levou um tiro: a pedra atingida cede um pouco, sem o corpo sair do lugar */
      sentir(onde, dir, dano) { corpo.sentir(onde, dir, dano); },
      /* desmonta e afunda; o tempo dele é o de js/corpos.js */
      morrer() { corpo.morrer(Math.sin(g.rotation.y), Math.cos(g.rotation.y)); },
      queda(dt) { corpo.quadro(dt); },
    };
  });
}
