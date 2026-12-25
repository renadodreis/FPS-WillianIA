/* ================================================================
   QUEM DIRIGE ESTÁ DENTRO DA LATARIA (js/enemies.js), seja quem for que atira.

   A regra nasceu na tropa do morro e valia só para ela. Ao lado de uma base militar, em
   (246; -191), a mesma cena acabava em 6,4 s: motorista morto, carro com 780 de 780. O
   mesmo jogo ensinava duas coisas opostas sobre ficar no carro. Aqui: o relevo, as paredes,
   as caixas e a vida do buggy de verdade, e os três soldados que existem fora do morro.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { morroReal, noMorro, carroNoMorro } = require('./helpers/morro-node');

let M;
before(async () => { M = await morroReal(); });
const BASE = { x: 246.1, z: -191 };
/* `quantos` soldados em volta do carro, a `raio` m, de frente para ele */
async function cerco(plano, raio, quantos = 3) {
  const P = await noMorro(M, { semente: 2, onde: BASE }); await carroNoMorro(P, 'buggy', BASE.x, BASE.z, 0.6);
  P.quem = Array.from({ length: quantos }, (_, i) => {
    const a = 0.9 + i * 0.5, x = BASE.x + Math.sin(a) * raio, z = BASE.z + Math.cos(a) * raio, e = P.E.criar({ x, z, ...plano });
    e.yaw = e.passo.yaw = a + Math.PI; e.medo = 1; return e;
  });
  return P;
}

describe('Soldado contra quem dirige', () => {
  for (const [nome, plano] of [['guarda da base', { army: true }], ['robô', { army: true, tipo: 'pesado' }]]) {
    it(`${nome}: a bala é da lataria, o carro parado pega fogo, e quem está dentro sai ileso`, async () => {
      const P = await cerco(plano, 14); let juntos = 0, n = 0, semDono = 0;
      P.passo(90, () => {
        for (; n < P.V.balas.length; n++) { const { de } = P.V.balas[n]; if (!P.quem.some(e => Math.hypot(e.group.position.x - de.x, e.group.position.z - de.z) < 0.4)) semDono++; }
        juntos = Math.max(juntos, P.quem.filter(e => (e.avisoAte || e.burstLeft) && !e.contem).length); return !P.V.queimou;
      });
      const levou = P.golpes.reduce((a, g) => a + g[1], 0);
      assert.equal(levou, 0, `${levou} de dano no motorista em ${P.t.toFixed(0)} s, com ${P.V.item.vida} de ${P.V.item.vidaMax} de vida no carro`);
      assert.ok(P.V.queimou, `em 90 s só ${P.V.balas.length} balas na lataria`); assert.ok(P.V.queimou > 8, `queimou em ${P.V.queimou.toFixed(1)} s: não dá tempo de sair`);
      assert.ok(juntos <= 4, `${juntos} atirando juntos`);
      assert.equal(semDono, 0, 'a bala não diz de quem veio, e a seta do golpe aponta para o nada');
      /* a pé, os mesmos três ferem: sem isto o zero de cima não prova nada */
      P.state.driving = false; P.player.pos.x += 3; P.passo(20, () => !P.golpes.length); assert.ok(P.golpes.length, 'a pé também não o ferem');
    });
  }

  it('colado na porta ele atira no carro: a coronhada não atravessa a lataria', async () => {
    const P = await cerco({ army: true }, 1.7, 1), e = P.quem[0]; e.fsm = 'ATACAR'; e.lastKnown.copy(P.player.pos); e.nextBurst = 99;
    P.S.segBlocked = () => false;                                   // o carro é aberto em cima: a regra não pode depender de a haste cruzar uma caixa dele
    P.passo(4); assert.deepEqual([P.golpes.length, e.socou], [0, false], 'coronhada em quem está dentro do carro');
    P.state.driving = false; P.passo(4); assert.ok(P.golpes.length, 'a pé, colado, ele não bate: o caso não mede nada');
    /* e quem entra no carro com a coronhada já no ar não a leva */
    e.nextMelee = 0; P.passo(6, () => e.socoT < 0); assert.ok(e.socoT >= 0 && !e.socou, 'pré-condição: nenhum golpe armado');
    const antes = P.golpes.length; P.state.driving = true; P.passo(1); assert.deepEqual([P.golpes.length, e.socou], [antes, true], 'o golpe armado a pé chegou a quem já estava no carro');
  });
});
