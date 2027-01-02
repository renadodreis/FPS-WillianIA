//# allFunctionsCalledOnLoad
/* ================================================================
   A BUZINA. Ao volante não se atira, e o aperto do tiro estava à toa: clique no
   PC, o botão do ATIRAR (que vira BUZINA) no celular, e no headset o botão de
   recarregar, porque lá o gatilho já é o acelerador.

   Quem ouve: gente da rua à frente do carro sai do caminho, e bicho que foge
   foge. Lobo e soldado não ligam: buzina não é tiro. Na partida online vai
   dentro do `state` (volátil à parte derrubaria o `state` do mesmo tique).
   ================================================================ */
export const BUZINA = {
  TOQUE_S: 0.3,        // o toque mais curto dura isto (e cabe em mais de um `state`)
  DE_NOVO_S: 1,        // segurando, avisa outra vez a cada tanto
  GENTE_M: 24, LADO_M: 5, BICHO_M: 45,
};
/* (x, z) está no caminho de quem buzinou? `dx, dz`: a frente do carro */
export function noCaminho(b, x, z) {
  const rx = x - b.pos.x, rz = z - b.pos.z, f = rx * b.dx + rz * b.dz;
  return f > 0 && f < BUZINA.GENTE_M && Math.abs(rx * b.dz - rz * b.dx) < BUZINA.LADO_M;
}
/* `aviso`: o objeto que gente e bicho leem ({ t, pos: {x, y, z}, dx, dz }) */
export function criarBuzina({ aviso, SFX }) {
  let ate = -1, tocando = false;
  return {
    get tocando() { return tocando; },
    /* `aperta`: o botão neste quadro; `carro`: o que está sendo dirigido, ou null */
    quadro(t, aperta, carro) {
      if (!carro) ate = -1;
      else if (aperta) ate = Math.max(ate, tocando ? t : t + BUZINA.TOQUE_S);
      const on = !!carro && t <= ate, som = on !== tocando && SFX.carro ? SFX.carro() : null;
      if (som) som.buzina(on, carro ? carro.cfg.engine : undefined);
      if (on && (!tocando || t - aviso.t > BUZINA.DE_NOVO_S)) {
        const p = carro.group.position, q = carro.group.quaternion;
        const dx = 1 - 2 * (q.y * q.y + q.z * q.z), dz = 2 * (q.x * q.z - q.w * q.y), n = Math.hypot(dx, dz) || 1;   // +X do carro, no chão
        aviso.t = t; aviso.pos.x = p.x; aviso.pos.y = p.y; aviso.pos.z = p.z; aviso.dx = dx / n; aviso.dz = dz / n;
      }
      tocando = on;
    },
  };
}
