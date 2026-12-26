/* ================================================================
   OS BOTS CONHECEM O DISCO DO VISITANTE (js/navecaida.js).

   No cliente o disco segura bala, visada e corpo. O bot que não o conhece vê
   e atira através dele, e a vítima recusa o dano: o bot metralha o casco. A
   régua é a do CLIENTE: o lugar que o js/alien.js calcula e a reta contra os
   triângulos desenhados (`retaNoDisco`, conferida com o Raycaster do three em
   test/navecaida.test.js).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const Bots = require('../scripts/bots.js');

const SEMENTE = 424242;
describe('bots: o disco caído do Visitante', () => {
  let Disco, mundo, T, D;
  before(async () => {
    Disco = await import('../js/navecaida.js');
    mundo = await Bots.createBotWorldGeometry(SEMENTE);
    T = mundo.terrain;
    const sitio = Disco.sitioDoDisco({ worldSeed: SEMENTE, heightAt: T.heightAt, biomeAt: T.biomeAt,
      WATER_LEVEL: T.WATER_LEVEL, CITY: T.CITY, VOLCANO: T.VOLCANO, sitios: mundo.solids.mundo.plano.sites });
    D = Disco.montarDisco(sitio, T.heightAt);
  });

  it('está no lugar em que o cliente o desenha', () => {
    assert.ok(T.disco, 'o terreno do bot não tem o disco');
    assert.deepEqual([T.disco.x, T.disco.z, T.disco.sy], [D.x, D.z, D.sy]);
  });

  it('não se vê através do casco; por cima dele e ao lado, vê', () => {
    let barradas = 0, livres = 0;
    for (let k = 0; k < 72; k++) {
      const a = k / 72 * Math.PI * 2, R = 14, c = Math.cos(a), s = Math.sin(a);
      const olho = (x, z, h) => ({ x, y: Math.max(T.heightAt(x, z), D.sy) + h, z });
      const de = olho(D.x + c * R, D.z + s * R, 1.6), ate = olho(D.x - c * R, D.z - s * R, 1);
      const semDisco = Bots.lineOfSight({ ...T, disco: null }, de, ate);
      const noCasco = Disco.segmentoNoDisco(D, de, ate);
      if (semDisco && noCasco) { barradas++; assert.equal(Bots.lineOfSight(T, de, ate), false, `o bot vê através do disco no rumo ${k * 5}°`); }
      // a mesma reta 9 m para o lado: passa rente e não é barrada
      const dx = -s * 9.5, dz = c * 9.5, p = olho(de.x + dx, de.z + dz, 1.6), q = olho(ate.x + dx, ate.z + dz, 1);
      if (Bots.lineOfSight({ ...T, disco: null }, p, q) && !Disco.segmentoNoDisco(D, p, q)) { livres++; assert.equal(Bots.lineOfSight(T, p, q), true, `o bot ficou cego ao lado do disco no rumo ${k * 5}°`); }
    }
    assert.ok(barradas >= 30 && livres >= 30, `o caso não exercita o disco: ${barradas} retas barradas, ${livres} livres`);
  });

  it('pisa no topo do casco, não no chão por dentro dele', () => {
    let n = 0;
    for (let x = -6; x <= 6; x += 1.013) for (let z = -6; z <= 6; z += 1.013) {
      const topo = Disco.chaoDoDisco(D, D.x + x, D.z + z), chao = T.heightAt(D.x + x, D.z + z);
      if (!(topo > chao + 0.3)) continue;
      n++;
      assert.ok(Math.abs(Bots.chaoDoBot(T, D.x + x, D.z + z) - topo) < 1e-6, `em (${x.toFixed(1)}, ${z.toFixed(1)}) o bot pisa ${(topo - Bots.chaoDoBot(T, D.x + x, D.z + z)).toFixed(2)} m abaixo do casco`);
    }
    assert.ok(n > 40, `só ${n} pontos sobre o casco`);
  });

  it('com o disco no caminho, dá a volta e chega: não trava nem entra no casco', () => {
    const { caminhos } = T, nasce = (x, z) => ({ x, z, y: Math.max(T.heightAt(x, z), Bots.chaoDoBot(T, x, z)), vy: 0 });
    let idas = 0;
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), R = 16;
      const de = nasce(D.x + c * R, D.z + s * R), ate = { x: D.x - c * R, z: D.z - s * R };
      if (!caminhos.alcanca(de) || !caminhos.alcanca({ ...ate, y: T.heightAt(ate.x, ate.z) })) continue;   // pedra ou parede de outra coisa no ponto
      idas++;
      let t = 0, d = 99, fundo = 0;
      for (; t < 20 && d > 1; t += 0.1) {
        caminhos.tique([]);
        caminhos.andar(de, ate, t);
        d = Math.hypot(de.x - ate.x, de.z - ate.z);
        fundo = Math.max(fundo, Disco.chaoDoDisco(D, de.x, de.z) - de.y);
      }
      assert.ok(d <= 1, `rumo ${k * 22.5}°: aos ${t.toFixed(0)} s ainda a ${d.toFixed(1)} m do destino`);
      assert.ok(fundo < 0.66, `rumo ${k * 22.5}°: andou ${fundo.toFixed(2)} m abaixo do topo do casco (por dentro dele)`);
    }
    assert.ok(idas >= 8, `só ${idas} rumos livres em volta do disco`);
  });
});
