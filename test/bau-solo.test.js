/* ================================================================
   O BAÚ DO SOLO, no jogo de verdade: em cima do chão que a tela mostra, em dois
   comandos de desenho, com o ouro à vista ao abrir, e sem tirar nada da bolsa de
   quem aperta E duas vezes. Porta 29068.

   Réguas: o chão é a MALHA desenhada (helpers/quinas-do-bau.js); os comandos são os que o renderer
   conta; a bolsa é o inventário; o lugar é o de bausDoSolo (test/helpers), que
   test/baus.test.js mede em 400 sementes.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos, bausDoSolo } = require('./helpers/piso-node');
const { quinasDosBaus, pior, vistosNaRuina, ouroAVista } = require('./helpers/quinas-do-bau');

describe('Baú do solo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 29068, online: false });
    await h.play(async () => {
      const G = window.QA.G, Q = window.QA, P = Q.MP.player;
      if (G.Car.ready) await G.Car.ready;
      for (const l of [G.Enemies.list, G.Skeletons.list, G.Night.list]) for (const e of l) { e.alive = false; if (e.group) e.group.visible = false; e.respawnT = 1e9; }
      window.B = {
        tecla: (tipo) => window.dispatchEvent(new KeyboardEvent(tipo, { code: 'KeyE', key: 'e', bubbles: true })),
        bolsa: () => [G.inventory.medkits, G.inventory.nades, G.inventory.meat],
        prompt: () => (document.getElementById('prompt').style.opacity === '1' ? document.getElementById('prompt').textContent.trim() : ''),
        msg: () => document.getElementById('centerMsg').textContent,
        /* ao lado do baú da praça do spawn, longe de carro e de atração */
        embora: () => { const s = window.B.bau; for (let i = 0; i < 3; i++) { P.pos.set(s.x + 14, G.groundAt(s.x + 14, s.z, 999), s.z); P.vel.set(0, 0, 0); Q.tick(1); } for (let i = 0; i < 3; i++) { window.B.ir(); Q.tick(1); } },
        ir: (dy = 0) => { const s = window.B.bau; P.pos.set(s.x + 1.1, s.mesh.position.y + dy, s.z + 0.6); P.vel.set(0, 0, 0); },
        /* segura E por `seg` segundos de jogo, sem deixar a física levar o jogador */
        segurar: (seg, dy = 0) => { window.B.tecla('keydown'); for (let i = 0, n = Math.round(seg * 60); i < n; i++) { window.B.ir(dy); Q.tick(1); } window.B.tecla('keyup'); window.B.ir(dy); Q.tick(1); },
      };
      window.B.bau = G.Structures.chestSpots.find(s => Math.hypot(s.x - 5, s.z - 0.5) < 3);
      Q.reset(window.B.bau.x + 1.1, window.B.bau.z + 0.6); Q.tick(30);
    });
  });
  after(async () => { if (h) await h.close(); });

  /* fundir uma cara do baú leva de 6 a 14 ms no PC, 4 a 5 vezes isso no celular, e caía no primeiro saque da partida.
     Conta as geometrias que nascem (o three as numera). Com `BRILHO.VAZIO` fundido na hora: 80 no primeiro saque */
  it('o primeiro baú saqueado, no solo e na partida, não monta malha no meio do jogo; o do golem também não', async () => {
    const r = await h.play(() => {
      const T = window.__MP.THREE, G = window.__game, conta = f => { const a = new T.BufferGeometry().id; f(); return new T.BufferGeometry().id - a - 1; };
      const [s, q] = G.Structures.chestSpots.map(b => b.arte), dado = key => ({ key, x: 40, y: 0, z: 40, ry: 0 }), B = G.criarBausDaPartida(); B.montar([dado('teste')]);
      const out = { solo: conta(() => { s.glow.emissiveIntensity = 0.12; s.loot.visible = false; }), avesso: conta(() => { q.loot.visible = false; q.glow.emissiveIntensity = 0.12; }), partida: conta(() => { B.abrir('teste'); B.andar(1); }), saqueado: !B.lista[0].loot.visible };
      const novo = conta(() => B.montar([dado('outro')])), lendario = conta(() => B.lendario(dado('boss'))); out.golem = lendario - novo;
      for (const b of B.lista) b.g.removeFromParent(); G.Interact.recomecar(); return out;
    });
    console.log('      ' + JSON.stringify(r)); assert.ok(r.saqueado, 'cenário: o baú da partida não foi saqueado');
    assert.deepEqual([r.solo, r.avesso, r.partida, r.golem], [0, 0, 0, 0], 'geometrias montadas em jogo');
  });

  it('todo baú assenta no chão desenhado: nem enterrado na calçada, nem no ar', async () => {
    const r = await h.play(quinasDosBaus, 'solo');
    const piores = r.map(b => [pior(b), b]).sort((a, b) => b[0] - a[0]);
    console.log(`      ${r.length} baús; pior quina a ${piores[0][0]} m do chão desenhado (${JSON.stringify(piores[0][1])})`);
    assert.ok(r.length >= 10, 'cenário: poucos baús');
    assert.ok(piores[0][0] <= 0.1, `quina a ${piores[0][0]} m do chão que se vê: ${JSON.stringify(piores.slice(0, 3))}`);
  });

  /* nas paradas da estrada a frente dava para a parede: quem abria via as costas da tampa */
  it('aberto, o ouro se vê de metade ou mais dos lugares de pé em volta', async () => {
    const r = await h.play(ouroAVista, 'solo');
    console.log(`      ouro à vista (lugares que o veem / lugares de pé): ${r.map(b => `${b.veem}/${b.lugares}`).join(' ')}`);
    assert.deepEqual(r.filter(b => b.lugares < 5 || b.veem < b.lugares / 2), []);
  });

  it('um baú custa dois comandos de desenho (eram oito)', async () => {
    const r = await h.play(() => {
      const MP = window.__MP, T = MP.THREE, R = MP.renderer, cena = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, 0.1, 20);
      const { group, loot, glow } = window.__game.buildChest(); cena.add(group); cam.position.set(1.4, 1.5, 1.8); cam.lookAt(0, 0.3, 0);
      const alvo = new T.WebGLRenderTarget(64, 64), antes = R.getRenderTarget(), auto = R.info.autoReset;
      const conta = () => { R.info.autoReset = false; R.info.reset(); R.setRenderTarget(alvo); R.render(cena, cam); R.setRenderTarget(antes); R.info.autoReset = auto; return [R.info.render.calls, R.info.render.triangles]; };
      const cheio = conta(); loot.visible = false; glow.emissiveIntensity = 0.12; const vazio = conta();
      let sombra = 0; group.traverse(o => { if (o.isMesh && o.castShadow) sombra++; });
      return { cheio, vazio, sombra };
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.cheio[0], 2); assert.equal(r.vazio[0], 2); assert.ok(r.sombra <= 2);
    assert.ok(r.vazio[1] < r.cheio[1], 'a pilha não some do baú saqueado');
  });

  it('ao abrir, a tampa sobe com o ouro dentro, e só depois ele some', async () => {
    const r = await h.play(() => {
      const G = window.QA.G, Q = window.QA, s = window.B.bau, foto = () => [+s.arte.lid.rotation.x.toFixed(2), s.arte.loot.visible];
      G.inventory.medkits = G.inventory.nades = G.inventory.meat = 0;
      window.B.ir(); Q.tick(2); const aviso = window.B.prompt(), fechado = foto();
      window.B.tecla('keydown'); window.B.tecla('keyup');
      const passos = []; for (let i = 0; i < 72; i++) { window.B.ir(); Q.tick(1); passos.push(foto()); }
      return { aviso, fechado, passos };
    });
    const aberto = r.passos.filter(([a, ouro]) => a <= -1 && ouro).length, fim = r.passos[r.passos.length - 1];
    console.log(`      aviso "${r.aviso}"; ${aberto} quadros de tampa aberta com ouro; no fim ${fim}`);
    assert.match(r.aviso, /ABRIR BAÚ/); assert.deepEqual(r.fechado, [0, true]);
    assert.ok(aberto >= 15, `o ouro aparece por ${aberto} quadros com a tampa aberta`);
    assert.deepEqual(fim, [-1.15, false], 'saqueado, ele ainda parece cheio');
  });

  it('quem abre e segura, ou aperta E de novo, não perde nada e o aviso some; de volta, guardar é segurar 0,6 s', async () => {
    const r = await h.play(() => {
      const G = window.QA.G, Q = window.QA, I = G.inventory, s = window.B.bau, out = {};
      G.Interact.recomecar();
      I.medkits = I.medkitsMax; I.nades = I.nadesMax; I.meat = 2; window.B.ir(); Q.tick(2);
      const antes = window.B.bolsa();
      window.B.segurar(1.5); out.seguroAbrindo = window.B.bolsa().map((n, i) => n - antes[i]); out.abriu = !s.cheio;
      const b0 = window.B.bolsa(), calado = () => { let n = 0; for (let i = 0; i < 90; i++) { window.B.ir(); if (i === 50) { window.B.tecla('keydown'); window.B.tecla('keyup'); } Q.tick(1); if (window.B.prompt()) n++; } return n; };
      out.usado = calado(); out.usadoBolsa = window.B.bolsa().map((n, i) => n - b0[i]);
      window.B.embora(); out.aviso = window.B.prompt(); G.Tela.limpar();
      window.B.tecla('keydown'); window.B.tecla('keyup'); window.B.ir(); Q.tick(1); out.toque = window.B.bolsa().map((n, i) => n - b0[i]); out.msg = window.B.msg();
      window.B.segurar(0.3); out.meio = window.B.bolsa().map((n, i) => n - b0[i]);
      window.B.segurar(0.8); out.guardou = window.B.bolsa(); out.b0 = b0;
      out.guardado = calado(); window.B.embora(); out.aviso2 = window.B.prompt();
      window.B.tecla('keydown'); window.B.tecla('keyup'); window.B.ir(); Q.tick(1); out.voltou = window.B.bolsa();
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.abriu, 'cenário: o baú não abriu');
    /* "o botão usar continua na tela" (dono, 26/12): usado, ele só volta para quem foi embora e voltou */
    assert.deepEqual([r.usado, r.guardado], [0, 0], 'quadros com o aviso na tela depois de abrir, e depois de guardar');
    for (const [nome, d] of [['abrir segurando E', r.seguroAbrindo], ['E no baú já usado', r.usadoBolsa], ['o toque de quem voltou', r.toque], ['segurar 0,3 s', r.meio]])
      assert.ok(d.every(n => n >= 0), `${nome} tirou itens da bolsa: ${d}`);
    assert.match(r.aviso, /GUARDAR ITENS/); assert.match(r.msg, /^Baú: segure/);
    assert.deepEqual(r.guardou, [1, 1, 0], 'segurar não guardou o que sobra');
    assert.match(r.aviso2, /PEGAR O QUE GUARDEI/); assert.deepEqual(r.voltou, r.b0, 'o que foi guardado não voltou inteiro');
  });

  it('de um andar acima o baú não responde', async () => {
    const r = await h.play(() => {
      const Q = window.QA; window.QA.G.Interact.recomecar();
      window.B.ir(); Q.tick(1); const perto = window.B.prompt();
      window.B.ir(3.4); Q.tick(1); const alto = window.B.prompt();
      window.B.tecla('keydown'); window.B.tecla('keyup'); window.B.ir(3.4); Q.tick(1);
      return { perto, alto, cheio: window.B.bau.cheio };
    });
    assert.match(r.perto, /ABRIR BAÚ/); assert.ok(!/BAÚ|GUARDAR/.test(r.alto), `3,4 m acima ele oferece "${r.alto}"`); assert.ok(r.cheio, 'abriu de um andar acima');
  });

  /* a cidade cai no solo de quem abriu a página com uma partida andando: a calçada
     some, e o baú que estava em cima dela ficava no ar */
  it('a cidade cai e o baú da rua desce com a calçada, com o facho; ela volta e ele sobe', async () => {
    const mudar = como => h.play(como => {
      const G = window.QA.G, Q = window.QA, S = G.Structures, C = S.city.center, s = S.chestSpots.find(s => Math.hypot(s.x - C.x, s.z - C.z) < 95), P = Q.MP.player;
      if (como) S.city[como](); P.pos.set(s.x + 6, s.mesh.position.y, s.z); P.vel.set(0, 0, 0); Q.tick(3);
      const f = Q.MP.scene.getObjectByName('fachos-de-loot'), m = f.instanceMatrix.array; let facho = null;
      for (let i = 0; i < f.count; i++) if (Math.hypot(m[i * 16 + 12] - s.x, m[i * 16 + 14] - s.z) < 0.2) facho = +(m[i * 16 + 13] - s.mesh.position.y).toFixed(2);
      return { x: +s.x.toFixed(1), z: +s.z.toFixed(1), y: +s.mesh.position.y.toFixed(3), facho };
    }, como);
    const ler = async como => { const b = await mudar(como), q = (await h.play(quinasDosBaus, 'solo')).find(o => o.x === b.x && o.z === b.z); return { ...b, pior: pior(q) }; };
    const dePe = await ler(''), caida = await ler('destroy'), vistos = (await h.play(vistosNaRuina, 'solo'))[0].vistos, volta = await ler('restore');
    console.log(`      de pé ${JSON.stringify(dePe)}; caída ${JSON.stringify(caida)}, visto de ${vistos}/24; de volta ${JSON.stringify(volta)}`);
    for (const [nome, b] of [['de pé', dePe], ['caída', caida], ['de volta', volta]]) {
      assert.ok(b.pior <= 0.1, `cidade ${nome}: quina a ${b.pior} m do chão que se vê`);
      assert.ok(b.facho !== null && Math.abs(b.facho - dePe.facho) < 0.05, `cidade ${nome}: o facho ficou a ${b.facho} m da base do baú`);
    }
    // o platô da cidade é plano: sobra a altura da laje (11 a 14 cm); era 30 cm com o relevo por baixo
    assert.ok(dePe.y - caida.y > 0.08, 'cenário: a calçada não fazia diferença'); assert.ok(vistos >= 12, `entre as ruínas, visto de ${vistos} de 24 direções`);
  });
});

/* Na 242 o baú de uma base caía 17 cm debaixo d'água, e na 1463 em chão torto à beira
   dela: são as duas em que ele sai do lugar marcado. A segunda era a 325, onde caía
   dentro de uma pedra; pedra não nasce mais dentro de base (js/chaolimpo.js), e em 1800
   sementes medidas nenhum baú sai do lugar por causa de uma */
describe('Baú do solo: o lugar medido em Node é o do jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  for (const semente of [424242, 242, 1463]) it(`semente ${semente}`, async () => {
    const espero = await bausDoSolo(await mundoComPisos(semente)), h = await bootGame({ port: 29068, online: false, worldSeed: String(semente) });
    try {
      const tem = await h.play(() => window.__game.Structures.chestSpots.map(s => ({ x: s.x, z: s.z, ry: Math.atan2(s.mesh.matrixWorld.elements[8], s.mesh.matrixWorld.elements[10]) })));
      const erro = espero.map((b, i) => Math.hypot(tem[i].x - b.x, tem[i].z - b.z)), saiu = espero.filter(b => b.andou > 1).map(b => `${b.key} ${b.andou} m`);
      console.log(`      ${tem.length} baús; o mais longe da conta a ${Math.max(...erro).toFixed(3)} m; saíram do lugar marcado: ${saiu.join(', ') || 'nenhum'}`);
      assert.equal(tem.length, espero.length); assert.ok(Math.max(...erro) < 0.05, JSON.stringify(erro));
      assert.deepEqual(espero.filter((b, i) => Math.cos(tem[i].ry - b.ry) < 0.98).map(b => b.key), [], 'virado para outro lado');
      if (semente !== 424242) assert.equal(saiu.length, 1, 'cenário: nenhum baú precisou sair do lugar marcado');
    } finally { await h.close(); }
  });
});
