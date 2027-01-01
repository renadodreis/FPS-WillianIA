/* ================================================================
   O POSTO DE GASOLINA (js/posto.js): consertar na bomba segurando USAR, a
   bomba que explode uma vez, a loja com itens. Node (a regra) e navegador
   (a fiação no laço real: o aviso de js/interact.js, a tecla segurada, a
   explosão de js/grenades.js).
   ÂNCORAS: as bombas e as prateleiras saem do desenho do posto
   (js/paradas.js, o mesmo dado que desenha as caixas das bombas), conferidas
   contra a caixa desenhada vermelha da bomba; a vida do carro é a de
   js/veiculo-vida.js.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos, importar } = require('./helpers/piso-node.js');

describe('posto de gasolina', () => {
  let W, PO, posto;
  before(async () => {
    W = await mundoComPisos(424242);
    const Par = await importar('paradas.js');
    PO = await importar('posto.js');
    posto = Par.paradasDe(W.pista, W.t.heightAt).lugares.find(l => l.tipo === 'posto');
  });

  it('as quatro bombas são as caixas desenhadas da bomba (paradas.js), e a loja tem três itens de sorteio próprio', () => {
    assert.equal(posto.bombas.length, 4);
    for (const b of posto.bombas) {
      const caixa = W.S.walls.find(w => b.x >= w.x0 && b.x <= w.x1 && b.z >= w.z0 && b.z <= w.z1 && w.y1 - w.y0 > 1.4 && w.y1 - posto.y < 2.1);
      assert.ok(caixa, `não há caixa de bomba desenhada em (${b.x.toFixed(2)}, ${b.z.toFixed(2)})`);
    }
    const antes = Math.random;
    let consumiu = 0;
    Math.random = () => { consumiu++; return antes(); };
    const a = PO.itensDaLoja(posto, 424242), b = PO.itensDaLoja(posto, 424242);
    Math.random = antes;
    assert.equal(consumiu, 0, 'o sorteio da loja gastou o Math.random');
    assert.deepEqual(a, b);
    assert.equal(a.length, 3);
    assert.ok(a.every(i => ['med', 'ammo', 'meat'].includes(i.tipo)));
  });

  it('a explosão perto fere a bomba; longe, não', () => {
    assert.equal(PO.danoNaBomba(6, 7.5, 110), 0);
    assert.equal(PO.danoNaBomba(0, 7.5, 130), 150);
    assert.ok(PO.danoNaBomba(2, 7.5, 110) > PO.danoNaBomba(4, 7.5, 110));
  });

  /* NA PARTIDA ONLINE a bomba não é de ninguém: o servidor não conhece a explosão dela (recusa o estilhaço 'POSTO'), e
     a granada de um jogador a estourava só na tela DELE. Medido com dois navegadores: duas granadas de A ao lado da
     bomba 0 estouraram a 0 e a 1 para A, e as quatro seguiram inteiras para B. Como a bala, a explosão é só do solo */
  /* Online a bomba é do SERVIDOR (server.js `estourarBomba`, test/posto-servidor): a explosão daqui só se reporta
     (`Veiculos.rede.bombaExplosao`, a bomba, o dano da reta e o tipo) e não estoura nada na tela; ela estoura quando ele
     diz (`aplicarEstouro`), sem dano e sem outra explosão de verdade */
  it('online a explosão não estoura a bomba na tela: vai ao servidor, e ela estoura quando ele diz', () => {
    for (const solo of [true, false]) {
      const estouros = [], fx = [], pedidos = [], vetor = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } });
      const rede = { bombaBala() {}, bombaExplosao: (i, dano, kind, p) => pedidos.push([i, dano, kind, p.x]) };
      const P = PO.criarPosto({ lugar: posto, worldSeed: 424242, Veiculos: { itens: [], rede }, Car: { vehicles: [] }, state: {}, solo: () => solo,
        getGrenades: () => ({ explode: (p, k) => estouros.push(k), explodeFx: p => fx.push(p.y) }), vetor });
      const b = P.bombas[0];
      for (let i = 0; i < 2; i++) P.explosao({ x: b.x + 1.2, y: b.y + 0.3, z: b.z }, 7.5, 130, 'GRANADA');
      assert.equal(b.estourou, solo, `${solo ? 'solo' : 'online'}: ${b.estourou ? 'estourou' : 'não estourou'}`);
      assert.equal(estouros.length > 0, solo);
      if (solo) { assert.equal(pedidos.length, 0, 'no solo foi ao servidor'); continue; }
      const d = Math.hypot(1.2, 0.7), tira = PO.danoNaBomba(d, 7.5, 130);
      assert.deepEqual(pedidos.filter(q => q[0] === 0), [[0, tira, 'GRANADA', b.x + 1.2], [0, tira, 'GRANADA', b.x + 1.2]]);
      // a explosão de carro e a da bomba (kind 'VEICULO', 'POSTO') o servidor faz sozinho: nada a pedir
      P.explosao({ x: b.x + 1, y: b.y + 1, z: b.z }, 8, 110, 'VEICULO');
      assert.equal(pedidos.length, 4, 'pediu pela explosão que é do servidor');
      P.aplicarEstouro(0);
      assert.deepEqual([b.estourou, b.vida, estouros.length, fx.length], [true, 0, 0, 1], 'o estouro do servidor não veio (ou veio com dano local)');
      P.aplicarEstouro(0);
      assert.equal(fx.length, 1, 'estourou duas vezes');
      P.aplicarLista([{ b: 1, estourou: false }, { b: 2, estourou: true, haS: 3 }]);
      assert.deepEqual(P.bombas.map(q => q.estourou), [true, false, true, false]);
      assert.ok(Math.abs(P.bombas[0].fumacaAte - P.bombas[2].fumacaAte - 3) < 0.5, 'quem entra no meio vê a fumaça inteira, e para os outros ela já gastou 3 s');
      assert.equal(fx.length, 1, 'quem entra no meio viu o clarão de uma bomba que estourou antes');
    }
  });

  describe('no jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
    let h;
    before(async () => { h = await bootGame({ port: 29446, online: false }); });   // o posto funciona no solo
    after(async () => { if (h) await h.close(); });

    it('a pé na bomba, com o carro ferido ao lado: segurar USAR 3 s conserta; um toque não', async () => {
      const b = posto.bombas[2], L = { bx: b.x, bz: b.z, y: posto.y };
      const r = await h.play(L => {
        const { G, MP } = window.QA, T = MP.THREE;
        const v = G.Car.vehicles.find(c => c.cfg.name === 'BUGGY'), it = G.Veiculos.itens.find(i => i.ref === v), cb = v.chassisBody;
        window.QA.reset(L.bx + 1.5, L.bz);
        cb.position.set(L.bx + 4, MP.groundAt(L.bx + 4, L.bz, L.y + 1) + 0.6, L.bz); cb.quaternion.set(0, 0, 0, 1); cb.velocity.set(0, 0, 0); cb.angularVelocity.set(0, 0, 0); cb.wakeUp();
        window.QA.tick(20);
        G.Veiculos.aplicarVida(it.id, it.vidaMax * 0.4);
        G.player.pos.set(L.bx + 1.2, MP.groundAt(L.bx + 1.2, L.bz, L.y + 1), L.bz);
        G.player.vel.set(0, 0, 0);
        G.camera.lookAt(new T.Vector3(L.bx, L.y + 1, L.bz));
        window.QA.tick(2);
        const aviso = document.getElementById('prompt').textContent, ferido = it.vida;
        // um toque
        G.keys.KeyE = true; MP.justPressed.add('KeyE'); window.QA.tick(1); G.keys.KeyE = false; window.QA.tick(2);
        const aposToque = it.vida;
        // segurar
        G.keys.KeyE = true; MP.justPressed.add('KeyE');
        for (let i = 0; i < 200; i++) { G.player.pos.x = L.bx + 1.2; window.QA.tick(1); }
        G.keys.KeyE = false; window.QA.tick(1);
        return { aviso, ferido, aposToque, fim: it.vida, max: it.vidaMax, dirigindo: G.state.driving };
      }, L);
      console.log(`      aviso "${r.aviso}"; vida ${r.ferido} → toque ${r.aposToque} → segurando ${r.fim}/${r.max}`);
      assert.match(r.aviso, /CONSERTAR/);
      assert.equal(r.aposToque, r.ferido, 'um toque consertou');
      assert.equal(r.fim, r.max, 'segurar 3 s não consertou');
      assert.equal(r.dirigindo, false, 'o aperto entrou no carro');
    });

    it('a bomba que estoura fere quem está em volta dela, nas quatro direções e encostado', async () => {
      const b = posto.bombas[0], L = { bx: b.x, bz: b.z, y: posto.y };
      const r = await h.play(L => {
        const { G, MP } = window.QA, T = MP.THREE, out = [];
        window.QA.reset(L.bx + 40, L.bz);
        const e = G.Enemies.list.find(x => !x.heavy && !x.plan), centro = new T.Vector3(L.bx, L.y + 1, L.bz);
        for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [0, 0.9], [0.8, 0], [4, 3]]) {
          const x = L.bx + dx, z = L.bz + dz;
          e.alive = true; e.health = 1000; e.group.position.set(x, MP.groundAt(x, z, L.y + 1), z);
          G.Grenades.explode(centro.clone(), 'POSTO');
          out.push([dx, dz, 1000 - e.health]);
        }
        e.alive = false; e.group.visible = false;
        for (const q of G.Posto.bombas) { q.estourou = false; q.vida = 160; }   // inteiras para o próximo caso (o recomecar poria os itens da loja outra vez)
        return out;
      }, L);
      console.log('      dano em volta: ' + JSON.stringify(r));
      for (const [dx, dz, dano] of r) assert.ok(dano > 60, `a (${dx}, ${dz}) m da bomba o soldado levou ${dano}`);
    });

    it('um foguete na bomba: estoura uma vez (outra explosão no mesmo lugar não estoura de novo); a loja tem os itens', async () => {
      const b = posto.bombas[0], L = { bx: b.x, bz: b.z, y: posto.y, loja: posto.prateleiras };
      const r = await h.play(L => {
        const { G, MP } = window.QA, T = MP.THREE;
        window.QA.reset(L.bx + 30, L.bz);
        window.QA.tick(2);
        const explode = G.Grenades.explode;
        let estouros = 0, tipo = null, noCarro = 0, medindo = false;
        // o buggy ao lado da bomba: quanto a explosão DELA tira (o foguete, que vem antes, não conta)
        const v = G.Car.vehicles.find(c => c.cfg.name === 'BUGGY'), it = G.Veiculos.itens.find(i => i.ref === v), cb = v.chassisBody;
        cb.position.set(L.bx + 3, MP.groundAt(L.bx + 3, L.bz, L.y + 1) + 0.6, L.bz); cb.quaternion.set(0, 0, 0, 1); cb.velocity.set(0, 0, 0); cb.angularVelocity.set(0, 0, 0); cb.wakeUp();
        window.QA.tick(20);
        G.Veiculos.aplicarVida(it.id, it.vidaMax);
        G.Grenades.explode = (p, k) => {
          if (Math.hypot(p.x - L.bx, p.z - L.bz) >= 0.01) return explode(p, k);
          estouros++; tipo = k;
          if (medindo) return explode(p, k);
          medindo = true;
          const antes = it.vida, r = explode(p, k);
          noCarro = antes - it.vida;
          return r;
        };
        const P = new T.Vector3(L.bx + 0.6, L.y + 0.5, L.bz);
        G.Grenades.explode(P.clone(), 'BAZUCA');
        const depois1 = estouros;
        G.Grenades.explode(P.clone(), 'BAZUCA');
        G.Grenades.explode = explode;
        const itens = G.Pickups.actives ? G.Pickups.actives().filter(p => L.loja.some(q => Math.hypot(p.root.position.x - q.x, p.root.position.z - q.z) < 1)).length : -1;
        return { depois1, estouros, itens, tipo, noCarro };
      }, L);
      assert.equal(r.tipo, 'POSTO', 'a bomba explodiu como granada');
      assert.ok(r.noCarro > 200, `a bomba ao lado do carro tirou só ${r.noCarro} dele`);
      assert.equal(r.depois1, 1, `o foguete não estourou a bomba: ${JSON.stringify(r)}`);
      assert.equal(r.estouros, 1, `a bomba estourou ${r.estouros} vezes`);
      assert.equal(r.itens, 3, `a loja tem ${r.itens} itens nas prateleiras`);
    });
  });
});
