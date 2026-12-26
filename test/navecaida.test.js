/* ================================================================
   O DISCO CAÍDO DO VISITANTE SEGURA BALA E CORPO (js/navecaida.js).

   ÂNCORA, independente da conta testada: as malhas que o js/alien.js
   desenha, montadas aqui com as MESMAS chamadas do three (SphereGeometry
   7 × 24 × 12 achatada e inclinada, a cúpula, o TorusGeometry), e o
   Raycaster do three nelas. O sólido tem de parar a bala onde o desenho
   para (nem antes — bala parando no ar —, nem depois), e o topo pisado tem
   de ser o topo desenhado. Antes: o disco era só desenho, e toda reta que
   batia nele atravessava.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

describe('o disco caído: sólido = desenho', () => {
  let T, N, D, malhas, ray;
  const S = { x: 37.5, z: -81.25 }, chao = (x, z) => 3 + 0.02 * x - 0.01 * z;
  before(async () => {
    T = await import('three');
    N = await import('../js/navecaida.js');
    D = N.montarDisco(S, chao);
    const sy = chao(S.x, S.z), mat = new T.MeshStandardMaterial();
    // as três malhas, como em js/alien.js
    const casco = new T.Mesh(new T.SphereGeometry(7, 24, 12), mat);
    casco.scale.set(1, 0.22, 1); casco.position.set(S.x, sy + 0.8, S.z); casco.rotation.z = 0.28;
    const cupula = new T.Mesh(new T.SphereGeometry(2.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat);
    cupula.position.set(S.x, sy + 2.0, S.z); cupula.rotation.z = 0.28;
    const anel = new T.Mesh(new T.TorusGeometry(5.6, 0.25, 8, 28), mat);
    anel.rotation.x = Math.PI / 2 + 0.28; anel.position.set(S.x, sy + 1.1, S.z);
    malhas = [casco, cupula, anel];
    for (const m of malhas) m.updateMatrixWorld(true);
    ray = new T.Raycaster();
  });
  const desenho = (o, d, max) => { ray.set(o, d); ray.far = max; const h = ray.intersectObjects(malhas, false); return h.length ? h[0].distance : Infinity; };

  it('3 000 retas de fora, em toda direção e a toda distância: param onde o desenho para (± 1 mm), e as que erram o desenho passam', () => {
    let rng = 12345; const r = () => ((rng = (rng * 1103515245 + 12345) >>> 0) / 4294967296);
    let bateram = 0, pior = 0, sobra = 0, falta = 0;
    for (let k = 0; k < 3000; k++) {
      // origem a 8–60 m, mirando um ponto do volume do disco (muitas raspam a borda)
      const a = r() * Math.PI * 2, el = (r() - 0.3) * 1.2, dist = 8 + r() * 52;
      const o = new T.Vector3(S.x + Math.cos(a) * Math.cos(el) * dist, chao(S.x, S.z) + 1 + Math.sin(el) * dist, S.z + Math.sin(a) * Math.cos(el) * dist);
      const alvo = new T.Vector3(S.x + (r() - 0.5) * 16, chao(S.x, S.z) + (r() - 0.3) * 6, S.z + (r() - 0.5) * 16);
      const d = alvo.clone().sub(o).normalize(), max = 90;
      const tD = desenho(o, d, max), tS = N.retaNoDisco(D, o.x, o.y, o.z, d.x, d.y, d.z, max);
      if (tD < Infinity) { bateram++; if (tS === Infinity) falta++; else pior = Math.max(pior, Math.abs(tS - tD)); }
      else if (tS < Infinity) sobra++;
    }
    assert.ok(bateram > 1000, `só ${bateram} retas bateram no desenho: o caso não exercita o disco`);
    assert.equal(falta, 0, `${falta} retas atravessaram o disco desenhado`);
    assert.equal(sobra, 0, `${sobra} retas pararam no ar (o sólido maior que o desenho)`);
    assert.ok(pior < 0.001, `parou ${pior.toFixed(4)} m longe do desenho`);
  });

  it('o topo pisado é o topo desenhado (casco e cúpula), e fora do disco não há chão dele', () => {
    let pior = 0, n = 0;
    for (let x = -7.987; x <= 8; x += 0.5) for (let z = -7.991; z <= 8; z += 0.5) {   // fora da aresta exata (a reta na aresta é empate)
      const px = S.x + x, pz = S.z + z, c = N.chaoDoDisco(D, px, pz);
      ray.set(new T.Vector3(px, 50, pz), new T.Vector3(0, -1, 0)); ray.far = 100;
      const h = ray.intersectObjects(malhas.slice(0, 2), false), topo = h.length ? 50 - h[0].distance : -Infinity;
      if (topo === -Infinity) { assert.equal(c, -Infinity, `chão do disco em (${x}, ${z}) fora do desenho`); continue; }
      n++; pior = Math.max(pior, Math.abs(c - topo));
    }
    assert.ok(n > 400, `${n} pontos no topo`);
    assert.ok(pior < 0.001, `o topo pisado difere do desenhado em ${pior.toFixed(4)} m`);
  });

  it('a reta que nasce DENTRO sai sem ser barrada (a granada que estoura encostada no casco)', () => {
    const c = D.c, o = { x: c[0], y: c[1], z: c[2] };
    for (const d of [[0, 1, 0], [1, 0, 0], [0.6, 0.8, 0], [0, -1, 0]]) assert.equal(N.retaNoDisco(D, o.x, o.y, o.z, ...d, 30), Infinity, `de dentro para ${d}`);
  });

  it('VIDA: dois foguetes no casco não bastam, três sim (até 1,6 m dele); granada leva 30 %', () => {
    const f = d => N.danoNoDisco('BAZUCA', d);
    assert.ok(2 * f(0) < N.VIDA && 3 * f(0) >= N.VIDA && 3 * f(1.6) >= N.VIDA, `foguete ${f(0)}, ${f(1.6)} contra ${N.VIDA}`);
    const g = N.danoNoDisco('GRANADA', 0);
    assert.ok(Math.ceil(N.VIDA / g) >= 8, `${Math.ceil(N.VIDA / g)} granadas encostadas derrubam o disco`);
    assert.equal(N.distanciaAoDisco(D, D.c[0], D.c[1], D.c[2]), 0);
    // no casco (fora da cúpula), rente ao topo desenhado: ~0; 1 m acima: perto de 1 (a conta vai pelo centro, nunca a menos)
    const x = D.c[0] + 4.5, topo = N.chaoDoDisco(D, x, D.c[2]);
    assert.ok(N.distanciaAoDisco(D, x, topo, D.c[2]) < 0.06, `rente: ${N.distanciaAoDisco(D, x, topo, D.c[2])}`);
    const um = N.distanciaAoDisco(D, x, topo + 1, D.c[2]);
    assert.ok(um > 0.6 && um < 1.05, `1 m acima: ${um}`);
  });

  it('o lugar sai da semente, sem Math.random: duas chamadas, o mesmo lugar; outra semente, outro', () => {
    const terreno = { heightAt: () => 5, biomeAt: () => -0.5, WATER_LEVEL: 0, CITY: { x: 0, z: 0 } };
    const antes = Math.random; let usou = 0; Math.random = () => { usou++; return 0.5; };
    try {
      const a = N.sitioDoDisco({ worldSeed: 424242, ...terreno }), b = N.sitioDoDisco({ worldSeed: 424242, ...terreno }), c = N.sitioDoDisco({ worldSeed: 7, ...terreno });
      assert.deepEqual(a, b);
      assert.notDeepEqual(a, c);
      assert.ok(Math.hypot(a.x, a.z) >= 180 && Math.hypot(a.x, a.z) <= 430);
      N.montarDisco(a, terreno.heightAt);
    } finally { Math.random = antes; }
    assert.equal(usou, 0, 'o disco gastou do Math.random');
  });
});

/* O SERVIDOR pisa no topo do disco: o trecho do server.js que monta o chão da
   semente (test/helpers/solo-do-servidor.js, o texto do arquivo rodado), contra o
   topo DESENHADO montado pelo relevo dos bots no lugar da semente. Sem isso, quem
   sobe no disco ficava, para o servidor, 2 a 4 m no ar. */
describe('o servidor conhece o topo do disco', () => {
  it('nas sementes 424242 e 777: o chão do servidor é o topo do disco, ponto a ponto', async () => {
    const { soloDoServidor } = require('./helpers/solo-do-servidor.js');
    const { mundoReal } = require('./helpers/pve-mundo.js');
    const N = await import('../js/navecaida.js');
    for (const s of [424242, 777]) {
      const S = await soloDoServidor(s), { t, mundo } = await mundoReal(s);
      const D = N.montarDisco(N.sitioDoDisco({ worldSeed: s, heightAt: t.heightAt, biomeAt: t.biomeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY, VOLCANO: t.VOLCANO, sitios: mundo.plano.sites }), t.heightAt);
      let n = 0, pior = 0;
      for (let x = -6.5; x <= 6.5; x += 0.73) for (let z = -6.5; z <= 6.5; z += 0.71) {
        const px = D.x + x, pz = D.z + z, topo = N.chaoDoDisco(D, px, pz);
        if (!(topo > t.heightAt(px, pz) + 0.05)) continue;
        n++; pior = Math.max(pior, Math.abs(S.superficieSob(px, pz, topo + 0.02) - topo));
      }
      assert.ok(n > 150, `semente ${s}: ${n} pontos do topo acima do relevo`);
      assert.ok(pior < 0.001, `semente ${s}: o servidor pisa ${pior.toFixed(3)} m fora do topo do disco`);
    }
  });
});

/* NADA NASCE ATRAVESSADO NO CASCO: o disco virou sólido, e a vegetação não sabia dele (na semente do solo um cacto
   saía pela lataria). A régua é o círculo do casco desenhado. */
describe('vegetação e disco', () => {
  it('em 24 sementes: nenhuma árvore, pedra ou cacto dentro do casco', async () => {
    const Bots = require('../scripts/bots.js'), N = await import('../js/navecaida.js');
    const dentro = [];
    let perto = 0;
    for (let k = 0; k < 24; k++) {
      const s = k ? 1000 + k * 7919 : 424242, t = await Bots.createBotTerrain(s), { mundo } = await Bots.createBotSolids(s, t);
      const { solidos } = await Bots.createBotObstacles(s, t, mundo.plano);
      const D = N.sitioDoDisco({ worldSeed: s, heightAt: t.heightAt, biomeAt: t.biomeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY, VOLCANO: t.VOLCANO, sitios: mundo.plano.sites });
      for (const o of solidos) {
        if (!['tree', 'rock', 'cactus'].includes(o.sourceId)) continue;
        const d = Math.hypot(o.x - D.x, o.z - D.z);
        if (d < N.CASCO.r + 20) perto++;
        if (d < N.CASCO.r) dentro.push(`${s}: ${o.sourceId} a ${d.toFixed(1)} m do meio`);
      }
    }
    assert.ok(perto > 20, `cenário vazio: ${perto} plantas e pedras perto do disco`);
    assert.deepEqual(dentro, []);
  });
});
