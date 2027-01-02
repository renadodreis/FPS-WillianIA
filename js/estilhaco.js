//# allFunctionsCalledOnLoad
/* DE ONDE O ESTILHAÇO OLHA. A cobertura de uma explosão é medida de um ponto
   0,2 m acima dela, para o desnível do chão não esconder ninguém. Só que subir
   às cegas atravessa o que estiver em cima: numa lataria inclinada 3,3° na
   encosta, com o foguete parado rente a ela, os 0,2 m entravam 1 cm no caminhão
   — e reta que NASCE dentro de uma caixa não é barrada por ela. O anfitrião
   atrás do caminhão inteiro levava 51 de dano. Debaixo de laje fina, o mesmo
   passo saía no andar de cima. Aqui ele sobe só até o que estiver livre.
   `bloqueio(o, d, max, ignorar)` é o `rayBlockedAt` do game.js. */
export const SOBE = 0.2;
const CIMA = Object.freeze({ x: 0, y: 1, z: 0 });
export function origemDoEstilhaco(p, out, bloqueio, ignorar = null) {
  const livre = bloqueio(p, CIMA, SOBE, ignorar);
  out.x = p.x; out.z = p.z;
  out.y = p.y + (livre < SOBE ? livre * 0.5 : SOBE);
  return out;
}
