/* As MÃOS do jogador na página, para os testes de arma em VR: põe cada
   controle onde um humano poria (offset a partir da cabeça, em metros) e mede
   o cano contra o controle. Âncoras: o nó `muzzle` do modelo desenhado e a
   pose que o runtime entrega — nada aqui lê o que js/xr/xrweapon.js calculou. */
'use strict';

function instalarMaos() {
  const G = window.__game, MP = window.__MP, T = MP.THREE, dev = window.__xrEmulado;
  const esp = ms => new Promise(r => setTimeout(r, ms));
  const V = window.__V = {
    esp,
    quadros: async n => {   // espera n quadros DESENHADOS
      const r0 = MP.renderer.info.render.frame;
      for (let i = 0; i < 400 && MP.renderer.info.render.frame - r0 < n; i++) await esp(5);
    },
    cabeca: () => new T.Vector3().setFromMatrixPosition(MP.camera.matrixWorld),
    /* os olhos de VERDADE da sessão: cada câmera do three, depois do render */
    olho: lado => {
      const cs = MP.renderer.xr.getCamera().cameras;
      const d = new T.Vector3(1, 0, 0).transformDirection(MP.camera.matrixWorld);
      const p = cs.map(c => new T.Vector3().setFromMatrixPosition(c.matrixWorld));
      p.sort((a, b) => a.dot(d) - b.dot(d));
      return lado === 'esquerdo' ? p[0] : p[p.length - 1];
    },
    mundo: qual => {
      const o = G.XR.punho(qual) || G.XR.mao(qual);
      o.updateWorldMatrix(true, false);
      return o.getWorldPosition(new T.Vector3());
    },
    /* leva o PUNHO a um ponto do mundo, por delta (o controle vive no rig) */
    por: (qual, alvo) => {
      const rig = G.XR.rig; rig.updateWorldMatrix(true, false);
      const inv = rig.getWorldQuaternion(new T.Quaternion()).invert();
      const falta = new T.Vector3().copy(alvo).sub(V.mundo(qual)).applyQuaternion(inv);
      const p = dev.controllers[qual].position;
      p.set(p.x + falta.x, p.y + falta.y, p.z + falta.z);
    },
    girar: (qual, x, y, z = 0) => {
      const q = new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'));
      dev.controllers[qual].quaternion.set(q.x, q.y, q.z, q.w);
    },
    /* ponto a partir da cabeça, no referencial do rig: [direita, cima, -frente] */
    dePe: o => new T.Vector3(...o).applyQuaternion(G.XR.rig.getWorldQuaternion(new T.Quaternion())).add(V.cabeca()),
    levar: async (qual, o, n = 12, ms = 25, cada = null) => {
      const a = V.mundo(qual).sub(V.cabeca()).applyQuaternion(G.XR.rig.getWorldQuaternion(new T.Quaternion()).invert());
      const b = new T.Vector3(...o);
      for (let i = 1; i <= n; i++) {
        V.por(qual, V.dePe(a.clone().lerp(b, i / n).toArray()));
        await esp(ms);
        if (cada) cada();
      }
      await V.quadros(2);
    },
    /* ângulo do CANO desenhado contra o raio do controle direito, em graus */
    desvio: () => {
      const r = G.XR.mao('right'); r.updateWorldMatrix(true, false);
      const f = new T.Vector3(0, 0, -1).applyQuaternion(r.getWorldQuaternion(new T.Quaternion()));
      return new T.Vector3(...G.direcaoDoCano()).angleTo(f) * 180 / Math.PI;
    },
    /* o ponto do guarda-mão a `d` m do punho, na linha do cano desenhado */
    guarda: (d = 0.28) => {
      const p = V.mundo('right'), u = new T.Vector3(...G.canoMundo()).sub(p), L = u.length();
      return p.add(u.multiplyScalar(Math.min(d, L * 0.8) / L)).add(new T.Vector3(0, -0.02, 0));
    },
    grip: v => window.__A.botao('left', 'squeeze', v),
    arma: async i => {
      const g = G.arsenal[i];
      g.locked = false; G.switchWeapon(i);
      for (let k = 0; k < 100 && G.gunIndex !== i; k++) await esp(20);
      g.mag = g.magSize; g.reserve = 90; g.reloading = false;
      await esp(250);
      return g.name;
    },
    /* a pose de descanso: arma à frente do quadril, mão esquerda ao lado do corpo */
    descanso: async () => {
      window.__A.solta();
      dev.position.set(0, 1.70, 0); dev.quaternion.set(0, 0, 0, 1);
      /* soltar a segunda mão deixa a arma onde ela estava, e quem a traz de volta ao pulso é o
         pulso andando: sem isto, um caso herdava o desvio do anterior */
      for (const y of [0.5, -0.5, 0.5]) { V.girar('right', 0, y); await esp(60); }
      V.girar('right', 0, 0); V.girar('left', 0, 0);
      await V.quadros(2);
      V.por('left', V.dePe([-0.45, -0.75, 0.05]));
      V.por('right', V.dePe([0.17, -0.36, -0.38]));
      await esp(450);
      V.por('left', V.dePe([-0.45, -0.75, 0.05]));
      V.por('right', V.dePe([0.17, -0.36, -0.38]));
      await esp(150);
    },
  };
  dev.stereoEnabled = true;
  MP.player.invulnUntil = 1e12;
  if (G.Passos && G.Passos.pular) G.Passos.pular();
  return true;
}

module.exports = { instalarMaos };
