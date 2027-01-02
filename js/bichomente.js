//# allFunctionsCalledOnLoad
/* ================================================================
   O QUE O BICHO SABE E DO QUE ELE FOGE. Puro: sem THREE, sem sorteio.

   Bicho não é soldado. A presa (cervo, galinha) vive de não ser vista:
   levanta a cabeça ao primeiro sinal, encara, e corre antes de o caçador
   chegar perto — a distância de fuga cresce com a ameaça (Ydenberg & Dill,
   "The economics of fleeing from predators", 1986: fugir custa, então ela
   espera até onde o risco passa do custo; quem vem correndo ou atirando
   encurta a conversa). Um tiro assusta tudo o que ouve.
   O lobo caça em grupo e não em fila: os da matilha se espalham em volta da
   presa e só um ou dois entram de cada vez (Muro et al., "Wolf-pack hunting
   strategies emerge from simple rules", Behavioural Processes, 2011: cada
   um vai até a presa e se afasta dos outros lobos — o cerco sai dessas duas
   regras). Antes da mordida ele avisa: baixa a cabeça e rosna. Quem morde
   respeita a GRADE do diretor (js/mente.js), como todo atacante.
   O vira-lata late para quem chega no território dele e mantém distância;
   o bravo, se apanha, morde; o medroso foge ganindo.
   ================================================================ */

/* velocidades em m/s; `vista` em metros; `campo` = meia abertura do olho, em rad; `perto`: daí para dentro
   ele percebe em volta, sem olhar (faro e ouvido: o caixão de js/mente.js, de perto quase tudo) */
export const ESPECIE = Object.freeze({
  cervo: Object.freeze({ vida: 40, presa: true, passeio: 1.2, trote: 2.8, galope: 6.4, vista: 34, campo: 2.6, perto: 8, assusta: 16, pontos: 40, raio: 0.34 }),
  lobo: Object.freeze({ vida: 70, presa: false, passeio: 1.5, trote: 3, galope: 5.6, vista: 30, campo: 2.1, perto: 12, cerco: 6.5, pontos: 40, raio: 0.3 }),
  cachorro: Object.freeze({ vida: 45, presa: false, passeio: 1, trote: 2.2, galope: 5, vista: 16, campo: 2.2, perto: 8, cerco: 5, late: 13, pontos: 0, raio: 0.22 }),
  galinha: Object.freeze({ vida: 10, presa: true, passeio: 0.4, trote: 1.2, galope: 3.2, vista: 9, campo: 2.9, perto: 4, assusta: 3, pontos: 0, raio: 0.14 }),
});
export const OUVE_TIRO_M = 60;              // o briefing: tiro a até 60 m assusta quem é presa
export const MEMORIA_S = 5;                 // quem viu e perdeu de vista ainda sabe onde estava
export const ROSNA_S = [0.55, 0.85];        // o aviso antes do bote
export const BOTE = Object.freeze({ dist: 2.6, vel: 6.6, dura: 0.7, alcance: 1.75 });

/* O CERCO: cada caçador quer um ângulo em volta da presa longe do ângulo dos outros.
   `meu` = ângulo atual (atan2 de x, z a partir da presa), `outros` = os dos demais.
   Devolve o ângulo para onde ir. Sem os outros, fica no seu (e gira devagar). */
export function anguloNoCerco(meu, outros, n, giro) {
  let a = meu + giro;
  for (let i = 0; i < n; i++) {
    let d = a - outros[i]; d = Math.atan2(Math.sin(d), Math.cos(d));
    const quer = 2 * Math.PI / Math.max(3, n + 1);         // o espaço que cabe a cada um
    if (Math.abs(d) < quer) a += Math.sign(d || 1) * (quer - Math.abs(d)) * 0.5;
  }
  return a;
}

/* O CARRO QUE VEM: devolve o lado para onde sair (+1/-1, à esquerda/direita do rumo do
   carro) e grava em `out` a direção de fuga, ou 0 se ninguém vem na direção dele.
   `carros`: [{ x, z, vx, vz }]. Vem = passa a menos de `perto` m nos próximos `s` s */
export function carroQueVem(px, pz, carros, out, { perto = 3.6, s = 3, longe = 40 } = {}) {
  let melhor = Infinity, lado = 0;
  for (let i = 0; i < carros.length; i++) {
    const c = carros[i], v2 = c.vx * c.vx + c.vz * c.vz;
    if (v2 < 16) continue;                                   // abaixo de 4 m/s não ameaça
    const rx = px - c.x, rz = pz - c.z;
    if (rx * rx + rz * rz > longe * longe) continue;
    const tc = (rx * c.vx + rz * c.vz) / v2;
    if (tc < -0.2 || tc > s) continue;
    const mx = rx - c.vx * tc, mz = rz - c.vz * tc, m = Math.hypot(mx, mz);
    if (m > perto || tc >= melhor) continue;
    melhor = tc;
    const v = Math.sqrt(v2), cruz = c.vx * rz - c.vz * rx;   // de que lado do rumo eu estou
    lado = cruz >= 0 ? 1 : -1;
    out.x = -c.vz / v * lado; out.z = c.vx / v * lado;       // perpendicular ao rumo, para o meu lado
  }
  return lado;
}
