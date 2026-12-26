/* ================================================================
   A VIDA DO VEÍCULO NO HEADSET (achado da fase 1: a página tem a barra, o
   headset não tinha nada). Uma linha curta (js/xr/xrhud.js
   `linhaDoVeiculo`) na linha do item que já existe: até 26 letras, nenhuma
   malha nova por quadro.
   ÂNCORA: a vida do veículo é a de js/veiculos.js (a mesma da barra da
   página); o que se mede é o texto que a linha DESENHADA tem e se ela está
   no grafo da cena, visível.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');
const { importar } = require('./helpers/piso-node.js');

describe('vida do veículo no headset', () => {
  it('a linha: nome, oito blocos e a porcentagem, nunca mais de 26 letras', async () => {
    const H = await importar('xr/xrhud.js');
    assert.equal(H.linhaDoVeiculo('BUGGY', 312, 780), 'BUGGY ▮▮▮▯▯▯▯▯ 40%');
    assert.equal(H.linhaDoVeiculo('HELICÓPTERO', 2180, 2180), 'HELICÓPTERO ▮▮▮▮▮▮▮▮ 100%');
    assert.equal(H.linhaDoVeiculo('ESPORTIVO GT', 0, 1170), 'ESPORTIVO ▯▯▯▯▯▯▯▯ 0%');
    for (const n of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR', 'HELICÓPTERO', 'UM NOME MUITO COMPRIDO DEMAIS'])
      for (const k of [0, 0.37, 1]) assert.ok([...H.linhaDoVeiculo(n, k * 100, 100)].length <= H.VEICULO_LETRAS, `${n} ${k}: longa demais`);
  });

  describe('em sessão imersiva', { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
    let h;
    before(async () => { h = await bootEmVR(bootGame, { port: 29447 }); });
    after(async () => { if (h) await h.close(); });

    it('dirigindo o buggy ferido: a linha diz a vida dele, está na cena e muda quando ele apanha; a pé, some', async () => {
      const r = await h.play(async () => {
        const G = window.__game, MP = window.__MP, A = window.__A;
        await G.Car.ready;
        MP.player.invulnUntil = 1e9;
        const v = G.Car.vehicles.find(c => c.cfg.name === 'BUGGY'), it = G.Veiculos.itens.find(i => i.ref === v), p = v.group.position;
        MP.player.pos.set(p.x + 2.6, G.groundAt(p.x + 2.6, p.z, 999), p.z); MP.player.vel.set(0, 0, 0);
        await A.espera(500);
        G.tryToggleCar();
        await A.espera(500);
        const dirigindo = G.state.driving;
        G.Veiculos.aplicarVida(it.id, it.vidaMax * 0.4);
        await A.espera(300);
        const ler = () => { const e = G.XRHud.estado(); return e.item ? { texto: e.item.texto, visivel: e.item.visivel } : null; };
        const ferido = ler(), malhas = [];
        MP.scene.traverse(o => { if (o.isMesh && /^xrHud/.test(o.name)) malhas.push(o.uuid); });   // a fumaça do carro ferido faz partícula: conta só o HUD
        G.Veiculos.aplicarVida(it.id, it.vidaMax * 0.15);
        await A.espera(300);
        const pior = ler(), malhas2 = [];
        MP.scene.traverse(o => { if (o.isMesh && /^xrHud/.test(o.name)) malhas2.push(o.uuid); });
        G.tryToggleCar(true);
        await A.espera(1600);
        const aPe = ler();
        G.Veiculos.aplicarVida(it.id, it.vidaMax);
        return { dirigindo, ferido, pior, aPe, novas: malhas2.filter(u => !malhas.includes(u)).length };
      });
      console.log(`      ${JSON.stringify(r)}`);
      assert.equal(r.dirigindo, true, 'cenário: não embarcou');
      assert.deepEqual(r.ferido, { texto: 'BUGGY ▮▮▮▯▯▯▯▯ 40%', visivel: true });
      assert.deepEqual(r.pior, { texto: 'BUGGY ▮▯▯▯▯▯▯▯ 15%', visivel: true });
      assert.equal(r.novas, 0, 'a linha criou malha de HUD nova');
      assert.equal(r.aPe.visivel, false, 'a pé a linha do veículo ficou');
    });
  });
});
