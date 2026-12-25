/* LEVAR O JOGADOR ATÉ UM LUGAR, na partida online, com o servidor acompanhando:
   em linha reta a 45 m/s, por cima do que houver. O teleporte é recusado por 1 s e
   custa ~20 das 120 faltas do anti-teleporte: com seis deles a página é expulsa.
   h.play(instalarLevar) uma vez; depois, na página, `await __levar(x, y, z)`.
   Volta depois de o servidor receber a posição. */
'use strict';
const instalarLevar = () => {
  window.__levar = (x, y, z) => new Promise((ok, nao) => {
    const P = window.__MP.player, alto = Math.max(P.pos.y, y) + 3;
    let antes = performance.now(), chegou = 0; const limite = antes + 45000;
    P.invulnUntil = 1e9;
    const id = setInterval(() => {
      const t = performance.now(), dt = Math.min(0.1, (t - antes) / 1000); antes = t;
      const dx = x - P.pos.x, dz = z - P.pos.z, d = Math.hypot(dx, dz), k = d > 1e-3 ? Math.min(1, 45 * dt / d) : 1;
      const dy = (d > 1 ? alto : y) - P.pos.y;
      P.pos.x += dx * k; P.pos.z += dz * k; P.pos.y += Math.sign(dy) * Math.min(Math.abs(dy), 60 * dt); P.vel.set(0, 0, 0);
      if (t > limite) { clearInterval(id); return void nao(new Error(`não se chega a (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}): parou em y ${P.pos.y.toFixed(1)}`)); }
      if (d > 0.05 || Math.abs(P.pos.y - y) > 0.6) { chegou = 0; return; }
      chegou = chegou || t;
      if (t - chegou > 350) { clearInterval(id); ok(); }
    }, 16);
  });
};
module.exports = { instalarLevar };
