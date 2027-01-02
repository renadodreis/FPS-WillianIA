//# allFunctionsCalledOnLoad
/* ================================================================
   O GUINCHO (só no solo): veículo que explodiu, ou carro que ficou debaixo
   d'água, volta inteiro à vaga dele depois de VOLTA_S. Antes não voltava até a
   morte do jogador, e uma partida longa acabava sem carro nenhum nos postos.

   Nada aparece nem some à vista: a vaga tem de estar longe e fora do campo de
   quem joga, sem outro carro em cima. Volta de fábrica, com a cor de fábrica.
   Na partida online a frota é do servidor, e veículo destruído não volta.
   Caminhão de evento não entra: não é de vaga nenhuma.
   ================================================================ */
export const GUINCHO = Object.freeze({
  VOLTA_S: 150,      // de quebrado até poder voltar
  LONGE_M: 90,       // da vaga ao jogador
  VAGA_M: 5,         // outro carro mais perto que isto: a vaga está tomada
  CONFERE_S: 1,
});

/* deps: { Car, Heli, Veiculos, player, vagas () (as poses de fábrica: { veiculos: [{ pos, quat }], heli: [x, y, z] }), visto (x, y, z), solo (),
   dirigindo () (o carro com o jogador ao volante, ou null: `Car.atual` é o ÚLTIMO dirigido, também depois de sair dele) } */
export function criarGuincho({ Car, Heli = null, Veiculos, player, vagas, visto = () => false, solo = () => true, dirigindo = () => Car.atual }) {
  const quebrou = new Map();       // o item da frota -> quando quebrou
  let t = 0, confere = 0;
  const longe = (x, z) => Math.hypot(player.pos.x - x, player.pos.z - z) > GUINCHO.LONGE_M;
  const foraDaVista = (x, y, z) => longe(x, z) && !visto(x, y + 0.6, z);
  const naAgua = it => it.ref !== Heli && it.ref.afogado && it.ref !== dirigindo() && !it.ref.piloto;
  const tomada = (v, x, z) => Car.vehicles.some(o => o !== v && !o.destruido && Math.hypot(o.chassisBody.position.x - x, o.chassisBody.position.z - z) < GUINCHO.VAGA_M);
  function porNaVaga(v, { pos, quat }) {
    const b = v.chassisBody;
    Car.wake(v);
    b.position.set(...pos); b.quaternion.set(...quat); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.force.set(0, 0, 0); b.torque.set(0, 0, 0);
    // o desenho interpola entre dois passos: sem isto o carro atravessaria o mapa num quadro
    b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
    v.steerCur = 0; v.alerta = false;   // na vaga de novo, sem o pisca-alerta de quando o trânsito o largou
    if (v.tinta !== undefined) { Car.pintar(v, null); v.tinta = undefined; }
  }
  /* devolve o veículo, se der agora */
  function trazer(it) {
    const F = vagas(), v = it.ref, heli = v === Heli, i = heli ? -1 : Car.vehicles.indexOf(v), casa = heli ? { pos: F.heli } : F && F.veiculos[i];
    if (!casa) return false;
    const [x, y, z] = casa.pos;
    if (!foraDaVista(x, y, z) || (!heli && tomada(v, x, z))) return false;
    if (it.estado !== 'destruido' && !foraDaVista(it.pose.x, it.pose.y, it.pose.z)) return false;   // afogado, ainda na tela
    Veiculos.devolver(it);
    if (!heli) porNaVaga(v, casa);
    return true;
  }
  function update(dt = 0) {
    t += dt;
    if (t < confere) return;
    confere = t + GUINCHO.CONFERE_S;
    if (!solo() || player.dead || !vagas()) { quebrou.clear(); return; }
    for (const it of Veiculos.itens) {
      if (it.ref !== Heli && !Car.vehicles.includes(it.ref)) continue;
      if (it.estado !== 'destruido' && !naAgua(it)) { quebrou.delete(it); continue; }
      if (!quebrou.has(it)) quebrou.set(it, t);
      else if (t - quebrou.get(it) >= GUINCHO.VOLTA_S && trazer(it)) quebrou.delete(it);
    }
  }
  function recomecar() { quebrou.clear(); }
  return { update, recomecar, get esperando() { return quebrou.size; } };
}
