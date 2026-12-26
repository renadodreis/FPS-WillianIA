/* ================================================================
   GUARDAR NO BAÚ É SEGURAR — NO CELULAR TAMBÉM.

   A junção de duas frentes: o baú vazio do solo passou a guardar só com a tecla
   segurada por 0,6 s (js/interact.js), e o toque do celular age ao SOLTAR
   (js/touchcontrols.js), com a tecla descendo e subindo no mesmo instante — sozinho,
   o jogador do celular nunca guardaria nada. O aviso marcado com a classe `segurar`
   faz a tecla descer com o dedo e subir com ele.

   O dedo é o do Chrome (test/helpers/toque.js) e a âncora é a BOLSA do jogador.

   Porta 29106.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { sleep, TELAS, celular, criarDedos, instalarTela } = require('./helpers/toque.js');

describe('guardar no baú com o dedo (844×390)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, d;
  const play = (fn, ...a) => h.play(fn, ...a);
  before(async () => {
    h = await bootGame({ port: 29106, query: '?mobile=1', online: false, viewport: celular(TELAS['844x390']) });
    d = criarDedos(await h.page.target().createCDPSession());
    await play(instalarTela);
    await play(() => {
      const G = window.__game, MP = window.__MP, s = G.Structures.chestSpots[0];
      MP.player.invulnUntil = Infinity;
      for (const e of G.Enemies.list) { e.alive = false; if (e.group) e.group.visible = false; }
      G.Passos.pular();
      window.BAU = {
        por() {
          s.cheio = s.usado = false; s.encheEm = Infinity;   // vazio, e quem chega vem de longe
          const c = G.Interact.chest; c.medkits = c.nades = c.meat = 0;
          Object.assign(G.inventory, { medkits: 3, nades: 3, meat: 2 }); MP.updateInvHUD();
          MP.player.pos.set(s.x + 1.4, MP.groundAt(s.x + 1.4, s.z, 999), s.z); MP.player.vel.set(0, 0, 0); MP.camera.rotation.set(0, 0, 0);
        },
        voltar() { s.usado = false; },   // ir embora e voltar é de test/usar-apaga.test.js
        ler() {
          const i = G.inventory, p = document.getElementById('prompt'), v = new MP.THREE.Vector3(); MP.camera.getWorldDirection(v);
          return { bolsa: [i.medkits, i.nades, i.meat], aviso: p.style.opacity === '1' ? p.innerText : '', msg: document.getElementById('centerMsg').innerText,
            tecla: !!G.keys.KeyE,
            // o que está PINTADO: um fundo por cima do degradê deixava a conta andando e o aviso parado
            enche: +(/gradient\([^%]*?\) ([\d.]+)%/.exec(getComputedStyle(p).backgroundImage) || [])[1] / 100 || 0, rumo: Math.atan2(v.x, v.z) * 180 / Math.PI };
        },
      };
    });
  });
  after(async () => { if (h) await h.close(); });
  const ler = () => play(() => window.BAU.ler());

  for (const [nome, sel] of [['aviso', '#prompt'], ['botão USAR', '.tcBtn[data-act="use"]']]) {
    it(`no ${nome}: toque curto só diz como; arrasto é mira; segurar guarda; e o toque devolve`, async () => {
      await play(() => window.BAU.por()); await sleep(400);
      /* as mensagens fazem fila (js/avisosdetela.js): espera a do caso anterior sair */
      for (let i = 0; i < 60 && await play(() => window.TELA.visivel(document.getElementById('centerMsg'))); i++) await sleep(100);
      const a = await ler();
      assert.match(a.aviso, /GUARDAR ITENS/, 'cenário: o aviso de guardar não acendeu');
      const c = await play(s => window.TELA.centro(s), sel);
      await d.tap(1, c.x, c.y); await sleep(250);
      const b = await ler();
      assert.deepEqual(b.bolsa, [3, 3, 2], 'o toque curto mexeu na bolsa');
      assert.match(b.msg, /segure USAR/i, `o toque curto não disse como guardar: "${b.msg}"`);

      await d.down(1, c.x, c.y); await sleep(120); await d.puxar(1, -90, 0, 8, 12); await sleep(800);
      const m = await ler();
      await d.up(1); await sleep(150);
      assert.deepEqual((await ler()).bolsa, [3, 3, 2], 'arrastar a mira a partir dali guardou os itens');
      assert.ok(Math.abs((m.rumo - b.rumo + 540) % 360 - 180) > 6, 'arrastar a partir dali não girou a câmera');
      assert.equal(m.tecla, false, 'o dedo virou mira e a tecla ficou embaixo');

      await play(() => { window.__MP.camera.rotation.set(0, 0, 0); });
      await d.down(1, c.x, c.y); await sleep(300);
      const meio = await ler(); await sleep(700);
      const g = await ler();
      await d.up(1); await sleep(250);
      const f = await ler();
      assert.ok(meio.enche > 0.1 && meio.enche < 1, `o aviso não se enche enquanto se segura (${meio.enche})`);
      assert.deepEqual(g.bolsa, [1, 1, 0], 'segurar não guardou o excedente');
      assert.deepEqual(f.bolsa, [1, 1, 0], 'soltar o dedo pegou de volta o que acabou de guardar');
      assert.equal(f.tecla, false, 'o dedo saiu e a tecla ficou embaixo');
      assert.equal(f.aviso, '', 'guardou e o aviso continua na tela');
      await play(() => window.BAU.voltar()); await sleep(400); assert.match((await ler()).aviso, /PEGAR O QUE GUARDEI/);
      const p = await play(s => window.TELA.centro(s), sel);
      await d.tap(1, p.x, p.y); await sleep(250);
      assert.deepEqual((await ler()).bolsa, [3, 3, 2], 'o toque não devolveu o que estava guardado');
    });
  }

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
