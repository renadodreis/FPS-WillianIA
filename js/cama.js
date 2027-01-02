//# allFunctionsCalledOnLoad
/* ================================================================
   AS CAMAS DAS CASAS DA ESTRADA (js/mobilia-estrada.js desenha; aqui servem).

   De noite, encostado na cama, USAR dorme até amanhecer: a tela escurece, o
   relógio do céu salta para DESPERTA e quem dormiu acorda com a vida cheia.
   Com inimigo em cima ninguém dorme, e o aviso diz por quê. De dia a cama não
   convida. Só no solo: na partida online a hora é de todos.
   O salto acontece com a tela fechada; no headset quem fecha é a piscada de
   sempre (js/xr/xrcomfort.js), porque lá a página não aparece.
   ================================================================ */
import { ateOBalcao } from './lanchonete.js';

export const CAMA = Object.freeze({
  ALCANCE_M: 1.1,          // o pé até a beira
  NOITE: 0.5,              // quanto de noite já é (Env.nightK) para a cama convidar
  DESPERTA: 0.3,           // a hora de acordar (0,25 = o sol nasce)
  FECHA_S: 0.7, ABRE_S: 0.9,
  CALMA_S: 8,              // sem tiro nem ferida
  GRACA_S: 6,              // ninguém ataca quem acaba de acordar
});

/* deps: { camas ([{ x0, x1, z0, z1, y }], de paradasDe), Env, player, state, combate (o diretor de js/mente.js), tiro (lastShotInfo), avisar, solo (),
   cortina (k 0..1), piscar (s) } */
export function criarCamas({ camas = [], Env, player, state, combate = null, tiro = null, avisar = () => {}, solo = () => true, cortina = () => {}, piscar = () => {} }) {
  let fase = -1, saltou = false, na = 0;
  const dormir = { txt: 'DORMIR ATÉ AMANHECER', fn() { fase = 0; saltou = false; player.invulnUntil = Math.max(player.invulnUntil || 0, state.gameTime + CAMA.FECHA_S + CAMA.GRACA_S); } };
  const nao = { txt: 'INIMIGO POR PERTO', leitura: true, fn() {} };
  const calmo = () => !(combate && combate.atacantes) && state.gameTime - (player.lastDamageT ?? -99) > CAMA.CALMA_S && !(tiro && state.gameTime - tiro.t < CAMA.CALMA_S);
  /* o que o aperto faz em `P` (js/interact.js) */
  function servico(P) {
    if (fase >= 0 || !camas.length || Env.nightK < CAMA.NOITE || !solo() || state.driving || state.flying || state.cinematic) return null;
    for (const c of camas) if (Math.abs(P.y - c.y) < 1 && ateOBalcao(c, P.x, P.z) < CAMA.ALCANCE_M)
      return { x: Math.max(c.x0, Math.min(c.x1, P.x)), y: c.y + 0.55, z: Math.max(c.z0, Math.min(c.z1, P.z)), acao: calmo() ? dormir : nao };
    return null;
  }
  const por = k => { if (k !== na) cortina(na = k); };
  function update(dt = 0) {
    if (fase < 0) return;
    if (player.dead || !solo()) { fase = -1; por(0); return; }
    fase += dt;
    if (fase < CAMA.FECHA_S) { por(fase / CAMA.FECHA_S); return; }
    if (!saltou) {
      saltou = true; por(1); piscar(CAMA.ABRE_S);
      Env.tod = CAMA.DESPERTA;
      player.healPool = Math.max(player.healPool || 0, 100);
      if (combate && combate.graca) combate.graca(CAMA.GRACA_S);
      avisar({ titulo: 'BOM DIA', sub: 'você dormiu até amanhecer', prio: 'nota' });
      return;                                    // um quadro inteiro fechado: é nele que o céu troca
    }
    const k = 1 - (fase - CAMA.FECHA_S) / CAMA.ABRE_S;
    if (k <= 0) { fase = -1; por(0); } else por(k);
  }
  function recomecar() { fase = -1; por(0); }
  return { servico, update, recomecar, get dormindo() { return fase >= 0; } };
}
