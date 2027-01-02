//# allFunctionsCalledOnLoad
/* ================================================================
   ATROPELAR — o único atropelamento do jogo (contrato da fase 2: CIDADE e
   BICHOS só implementam `damage(dano, onde, dir, cabeca, 'carro')`).

   Antes era um trecho de js/enemies.js: acima de 24 km/h, quem estivesse a
   menos de 2,4 m do CENTRO do carro morria; abaixo, nada — o carro passava
   por dentro do soldado. E bicho, zumbi, esqueleto e civil (extraTargets)
   nem entravam na conta.

   Agora:
   - o contato é a LATARIA desenhada (a planta do casco, js/veiculo-vida.js)
     contra o círculo do corpo, a mesma conta do corpo do jogador contra o
     carro (js/saida-veiculo.js `fundoNoCasco`) — na frente comprida do
     caminhão pega, na lateral do buggy a 2,3 m do centro não pega;
   - o corpo é EMPURRADO para fora da lataria a partir de 4 km/h;
   - o dano cresce com a velocidade: 15 a 4 km/h até 90 perto de 24; de
     24 km/h para cima, mata (o que já matava continua matando);
   - um golpe por alvo a cada meio segundo (encostado, o carro não tira a
     vida inteira em seis quadros);
   - CHEFE não é atropelado: ele PARA o carro que vai contra ele (e o carro quica de leve); quem sai de perto, sai.

   [INFERÊNCIA] 4 km/h é passo de gente (abaixo disso, o carro encosta e
   empurra, sem dano); 24 km/h é o limiar que o jogo já usava para matar.
   Não achei lastro publicado para a curva de dano entre os dois; linear é
   a escolha mais simples que não tem degrau.

   PURO NA CONTA: `danoDoAtropelo` e `contato` não sabem de three nem de
   cannon. O laço (`criarAtropelar`) lê o carro dirigido e as listas que já
   existem; os vetores vêm de quem monta (`vetor`), criados uma vez.
   ================================================================ */
import { fundoNoCasco } from './saida-veiculo.js';

export const ATROPELO = Object.freeze({
  EMPURRA_KMH: 4, MATA_KMH: 24, DANO_MIN: 15, DANO_MAX: 90, MATA: 9999,
  R_CORPO: 0.45, R_CHEFE: 1.4, INTERVALO_S: 0.5, QUIQUE: 0.2,
});

/* o dano de um atropelamento a `kmh` (a velocidade do carro no plano) */
export function danoDoAtropelo(kmh) {
  const A = ATROPELO;
  if (!(kmh >= A.EMPURRA_KMH)) return 0;
  if (kmh >= A.MATA_KMH) return A.MATA;
  return Math.round(A.DANO_MIN + (A.DANO_MAX - A.DANO_MIN) * (kmh - A.EMPURRA_KMH) / (A.MATA_KMH - A.EMPURRA_KMH));
}

/* quão fundo o corpo de raio r com o pé em p está na lataria (0 = não encosta); `fora`, se dado,
   recebe x/z do corpo empurrado para a borda */
export function contato(p, r, pose, tipo, fora = null) {
  return fundoNoCasco(p.x, p.y, p.z, r, pose, tipo, fora);
}

/* deps: { Car, Veiculos, Enemies, extraTargets, Bosses, state, vetor (), addTrauma }; `update(dt)` a cada quadro (o relógio é de jogo) */
export function criarAtropelar(deps) {
  const { Car, Veiculos, Enemies, extraTargets, Bosses, state, vetor, addTrauma = () => {} } = deps;
  const A = ATROPELO;
  let quando = new WeakMap();
  const _fora = { x: 0, z: 0 }, _onde = vetor(), _dir = vetor();
  let item = null, kmh = 0, vel = null, relogio = 0;

  function meuCarro() {
    const cur = Car.atual;
    if (item && item.ref === cur) return item;
    item = null;
    for (const it of Veiculos.itens) if (it.ref === cur) { item = it; break; }
    return item;
  }
  function golpe(t, p) {
    const f = contato(p, A.R_CORPO, item.pose, item.tipo, _fora);
    if (f <= 0) return;
    p.x = _fora.x; p.z = _fora.z;   // o corpo sai da lataria
    const agora = relogio, antes = quando.get(t);
    if (antes !== undefined && agora - antes < A.INTERVALO_S) return;
    quando.set(t, agora);
    const l = Math.hypot(vel.x, vel.z) || 1;
    _dir.set(vel.x / l, 0, vel.z / l);
    _onde.set(p.x, p.y + 1, p.z);
    const dano = danoDoAtropelo(kmh);
    t.damage(dano, _onde, _dir, false, 'carro');
    addTrauma(dano >= A.MATA ? 0.2 : 0.08);
  }
  function ehChefe(g) { for (const b of Bosses) if (b && b.group === g) return true; return false; }
  function update(dt = 0) {
    relogio += dt;
    if (!state.driving || !Car.atual || !meuCarro()) return;
    vel = Car.chassisBody.velocity;
    kmh = Math.hypot(vel.x, vel.z) * 3.6;
    if (kmh < A.EMPURRA_KMH) return;
    for (const e of Enemies.list) if (e.alive && !ehChefe(e.group)) golpe(e, e.group.position);   // o dono do morro é inimigo E chefe
    for (const a of extraTargets) {
      if (!a.alive || a.enabled === false || !a.group || typeof a.damage !== 'function') continue;
      golpe(a, a.group.position);
    }
    for (const b of Bosses) {
      if (!b || !b.alive || !b.group) continue;
      const p = b.group.position;
      if (contato(p, A.R_CHEFE, item.pose, item.tipo, _fora) <= 0) continue;
      /* o chefe para o carro que vai CONTRA ele: só a parte da velocidade que aponta para ele. Invertendo a velocidade
         inteira, o chefe encostado na traseira segurava o carro no lugar, e o jogador não fugia mais */
      const nx = _fora.x - p.x, nz = _fora.z - p.z, l = Math.hypot(nx, nz) || 1, contra = (vel.x * nx + vel.z * nz) / l;
      if (contra <= 0.1) continue;
      vel.x -= nx / l * contra * (1 + A.QUIQUE); vel.z -= nz / l * contra * (1 + A.QUIQUE);
      if (contra * 3.6 >= A.EMPURRA_KMH) addTrauma(0.3);
    }
  }
  /* JOGAR DE NOVO: ninguém começa com golpe recente */
  function recomecar() { quando = new WeakMap(); item = null; }
  return { update, recomecar };
}
