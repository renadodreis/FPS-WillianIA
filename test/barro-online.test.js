/* ================================================================
   O BARRO DO CARRO NA PARTIDA ONLINE (js/barro.js). Só quem dirige conta o
   barro, e os outros viam o carro limpo: medido com dois navegadores, o carro
   com 63 % de barro na tela do motorista estava com 0 na do outro jogador, e
   com 0 para quem entrava no meio da partida.

   O barro vai DENTRO do `state` de quem dirige (0..100 e a cor), o servidor o
   limita, o repassa no `playerUpdate` e o guarda para o `init`. É desenho: o
   servidor só repassa o de quem ele sabe que dirige.
   ÂNCORA: o número que a página do motorista tem, lido no `playerUpdate` que
   um socket de verdade recebe e no `init` de uma conexão nova.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');
const { instalarLevar } = require('./helpers/levar');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const COR = 0x5a4630;

describe('o barro do carro na partida online', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, host;
  const doServidor = () => new Promise(ok => { const s = io(`http://localhost:${h.port}`, { transports: ['websocket'] }); s.once('init', d => { s.close(); ok(d); }); });
  before(async () => {
    h = await bootGame({ port: 29458, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300', FLY_TIME: '40' } });
    host = await startBRMatch(h, { serverPort: h.port, flags: { cidade: false } });
    await h.play(() => window.__game.Car.ready);
    await h.page.evaluate(instalarLevar);
  });
  after(async () => { if (host) host.close(); if (h) await h.close(); });

  it('quem dirige manda o barro; o outro jogador o recebe, e quem entra no meio também', async () => {
    const eu = await h.play(() => window.__MP.socket.id), vistos = [];
    host.on('playerUpdate', d => { if (d.id === eu && d.car === 6) vistos.push(d); });
    const car = await h.play(() => { const p = window.__game.Car.vehicles[6].group.position; return { x: p.x, y: p.y, z: p.z }; });
    await h.page.evaluate((x, z) => window.__levar(x, window.__MP.groundAt(x, z, 999), z), car.x, car.z + 3.5);
    await h.play(() => window.__game.tryToggleCar());
    // o servidor deu o carro: ele repassa o motorista como ocupante do 6
    for (const fim = Date.now() + 10000; !vistos.length && Date.now() < fim;) await sleep(100);
    assert.equal(await h.play(() => window.__game.state.driving && window.__game.Car.atual === window.__game.Car.vehicles[6]) && vistos.length > 0, true, 'cenário: não entrou no carro 6');
    /* suja como js/barro.js suja: o número e a cor do piso, no carro de quem dirige */
    await h.play(cor => { const v = window.__game.Car.atual; v.barro = 0.63; v.barroCor = new window.__MP.THREE.Color(cor); }, COR);
    await sleep(1200);
    const d = vistos.at(-1);
    assert.ok(d, 'o outro não recebeu nada do motorista');
    assert.deepEqual([d.barro, d.barroCor], [63, COR], 'o outro jogador vê o carro limpo');
    const ini = await doServidor(), e = ini.veiculos.find(q => q.v === 6);
    assert.deepEqual([e.barro, e.barroCor], [63, COR], 'quem entra no meio vê o carro limpo');
  });

  it('o carro dos outros aparece com o barro do pacote; o de quem não dirige não suja', async () => {
    const r = await h.play(id => new Promise(ok => {
      const M = window.__MP, G = window.__game, v = G.Car.vehicles[1], p = v.group.position;
      const pac = x => ({ id, pos: [p.x, p.y, p.z], rotY: 0, car: 1, heli: false, ship: false, fall: false, heldWeapon: 'FUZIL', crouch: 0, ...x });
      M.socket.listeners('playerUpdate').forEach(f => f(pac({ barro: 30, barroCor: 0x806040 })));
      setTimeout(() => ok({ barro: v.barro, cor: v.barroCor && v.barroCor.getHex() }), 200);
    }), host.id);
    assert.deepEqual(r, { barro: 0.3, cor: 0x806040 });
    /* e pelo servidor de verdade: quem está a pé dizendo que dirige o carro 2 não o suja na tela de ninguém */
    const spawn = await h.play(() => { const p = window.__game.Car.vehicles[2].group.position; return [p.x, p.y, p.z]; });
    const ouvinte = io(`http://localhost:${h.port}`, { transports: ['websocket'] }), doHost = [];
    await new Promise(ok => ouvinte.once('init', ok));
    ouvinte.on('playerUpdate', d => { if (d.id === host.id) doHost.push(d); });
    for (let i = 0; i < 6; i++) { host.emit('state', { pos: [60, 2, 60], rotY: 0, car: 2, heli: false, barro: 90, barroCor: 0x112233, heldWeapon: 'FUZIL' }); await sleep(60); }
    await sleep(300);
    ouvinte.close();
    assert.ok(doHost.length > 0, 'o ouvinte não recebeu o pacote do host');
    assert.ok(doHost.every(d => d.barro === undefined), `o servidor repassou o barro de quem não dirige: ${JSON.stringify(doHost.at(-1))}`);
    assert.equal(await h.play(() => window.__game.Car.vehicles[2].barro), undefined, `sujou o carro 2 (em ${spawn.map(n => n.toFixed(0))}) pelo pacote de quem não o dirige`);
  });

  it('quem recarrega no meio da partida vê o carro sujo que o motorista largou', async () => {
    await h.play(() => { if (window.__game.state.driving) window.__game.tryToggleCar(true); });
    await sleep(1500);
    await h.page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
    await h.page.waitForFunction('window.__BR_debug && window.__BR_debug.S.lateJoin && window.__game && window.__game.Car', { timeout: 90000, polling: 100 });
    const r = await h.play(() => { const v = window.__game.Car.vehicles[6]; return { barro: v.barro, cor: v.barroCor && v.barroCor.getHex() }; });
    assert.deepEqual(r, { barro: 0.63, cor: COR }, 'quem entrou no meio vê o carro limpo');
  });
});
