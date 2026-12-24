/* ================================================================
   O BANCO TEM MOLA (só em VR).

   Preso rígido ao chassi, o olho recebia cada ondinha do chão: na grama, 0,13 a
   0,32 g de tremor na vista, e no pouso de um salto a pancada inteira. Banco de
   veículo existe para isso: deixa passar a curva, a ladeira e o mergulho, que são
   lentos, e engole o que é rápido.

   É o oposto de balançar a cabeça do jogador: a mola só TIRA movimento do mundo.
   O preço é a cabine tremer um pouco em volta (1 a 2 mm rodando). O curso é
   curto: 1,4 cm para cada lado. Com 5 cm o olho passeava 6 a 10 cm na cabine em
   chão ondulado, e o tremor na grama era o mesmo (usa menos de 1 cm). Conta pura.
   ================================================================ */
export const CURSO = 0.014;
const W = 2 * Math.PI * 2.2, AMORTECE = 0.75;

export function criarAssento() {
  let x = 0, v = 0, y0 = null, vy0 = 0;
  return {
    zerar() { x = v = vy0 = 0; y0 = null; },
    /* `y`: altura do banco no mundo neste quadro. Devolve quanto somar nela. */
    quadro(y, dt) {
      if (y0 === null || dt <= 0 || Math.abs(y - y0) > 1.5) { y0 = y; vy0 = 0; x = v = 0; return 0; }
      const vy = (y - y0) / dt;
      // mola e amortecedor entre o olho e o banco; o banco empurra pela sua aceleração
      v -= vy - vy0; y0 = y; vy0 = vy;
      const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
      for (let i = 0; i < n; i++) { v += (-W * W * x - 2 * AMORTECE * W * v) * h; x += v * h; }
      if (Math.abs(x) > CURSO) { x = Math.sign(x) * CURSO; if (v * x > 0) v = 0; }
      return x;
    },
  };
}
