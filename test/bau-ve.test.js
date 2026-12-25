/* ================================================================
   O BAÚ SÓ ABRE DE ONDE SE VÊ (laudo online-13).

   O servidor conferia só a distância (12 m no plano, 5 m de altura), e o
   cliente oferecia o baú a 2,4 m sem olhar a parede. Agora os dois olham a
   mesma conta (js/baus.js `veOBau`): o cliente oferece com as paredes de bala
   dele, e o servidor confere com as que tem, com folga (de onde o jogador
   está ou de onde esteve no último segundo e meio).

   ACEITE: de todo ponto de onde o cliente oferece o baú, o servidor aceita —
   0 recusa — em cinco sementes. Os pontos são os do JOGO: chão que o corpo
   alcança a pé desde o céu aberto (test/helpers/a-pe.js, com o relevo e as
   paredes do cliente), a menos de 2,4 m e 3 m de altura de um baú. Quem
   oferece é o `perto` de js/bausdapartida.js, o do jogo, com os baús
   montados e pousados por ele e as paredes de bala do cliente. Os que ele
   deixou de oferecer (pela parede) são conferidos com uma régua escrita aqui:
   marcha de 3 cm contra as caixas de bala, do corpo ao baú. O servidor é o
   trecho do próprio server.js (test/helpers/solo-do-servidor.js).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { soloDoServidor } = require('./helpers/solo-do-servidor.js');
const H = require('./helpers/piso-node.js');
const { criarPasseio } = require('./helpers/a-pe.js');

const SEMENTES = [424242, 1174428396, 3591341525, 3293651375, 2009336932];
const ABRE_M = 2.4, ANDAR_M = 3;

let Baus, Cliente, THREE;
before(async () => { [Baus, Cliente, THREE] = await Promise.all([H.importar('baus.js'), H.importar('bausdapartida.js'), import('three')]); });

/* os baús do lado de quem joga, como o br-game.js os monta, com as paredes de bala onde o jogo as põe */
function doCliente(W, lista) {
  globalThis.__game = { Structures: { segBlocked: W.S.segBlocked } };
  const B = Cliente.criarBausDaPartida({ scene: new THREE.Scene(), csmMat: m => m, groundAt: W.t.groundAt });
  B.montar(lista, []);
  return B;
}

/* as caixas de bala de perto, e a reta do ponto a ao b marchada de 3 cm: a régua deste arquivo */
function marcha(caixas) {
  const tem = (x, y, z) => caixas.some(b => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && z > b.z0 && z < b.z1);
  return (a, b) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.ceil(L / 0.03);
    for (let i = 1; i < n; i++) { const k = i / n; if (tem(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k)) return false; }
    return true;
  };
}

/* de onde o corpo chega a pé, a menos de 2,4 m do baú: [{x, y, z}] */
function pontosAoAlcance(W, l) {
  const R = 26, area = { x0: l.x - R, x1: l.x + R, z0: l.z - R, z1: l.z + R };
  const paredes = W.S.walls.filter(w => !w.noCollide && w.x1 > area.x0 - 1 && w.x0 < area.x1 + 1 && w.z1 > area.z0 - 1 && w.z0 < area.z1 + 1);
  /* o arco do pulo do passeio procura o chão a cada 0,05 s e, caindo depressa, atravessa piso (a laje do pátio
     do castelo): no arco que desce, o chão é procurado desde a altura do passo anterior */
  let ant = null;
  const t = { ...W.t, groundAt(x, z, y) {
    const ref = ant && y < ant[2] && Math.hypot(x - ant[0], z - ant[1]) < 0.7 ? ant[2] : y; ant = [x, z, y]; return W.t.groundAt(x, z, ref);
  } };
  const P = criarPasseio({ t, paredes, area, pulo: true }), origens = [];
  for (let k = 0; k < 48; k++) {      // do céu aberto: fora de casa, de baixo de laje nenhuma
    const a = k / 48 * 2 * Math.PI, x = l.x + Math.cos(a) * (R - 1), z = l.z + Math.sin(a) * (R - 1), y = W.t.groundAt(x, z, W.t.heightAt(x, z) + 0.3);
    if (!P.bate(x, y, z) && Math.abs(W.t.groundAt(x, z, 2000) - y) < 0.05) origens.push([x, z, y]);
  }
  const e = P.encher(origens), vistos = new Set(), out = [];
  for (let i = -10; i <= 10; i++) for (let k = -10; k <= 10; k++) {
    const x = area.x0 + Math.round((l.x + i / 4 - area.x0) * 4) / 4, z = area.z0 + Math.round((l.z + k / 4 - area.z0) * 4) / 4;
    if ((x - l.x) ** 2 + (z - l.z) ** 2 >= ABRE_M * ABRE_M) continue;
    for (let dy = -3; dy < 3.01; dy += 0.5) {
      if (e.tempo(x, z, l.y + dy, 0) === Infinity) continue;
      const y = W.t.groundAt(x, z, l.y + dy + 0.01), chave = `${x},${z},${y.toFixed(1)}`;
      if (Math.abs(y - l.y) >= ANDAR_M || Math.abs(y - l.y - dy) > 0.5 || vistos.has(chave)) continue;
      vistos.add(chave); out.push({ x, y, z });
    }
  }
  return out;
}

const por = {};
async function medir(semente) {
  if (por[semente]) return por[semente];
  const S = await soloDoServidor(semente), W = await H.mundoComPisos(semente), balas = W.S.walls.filter(w => !w.noBullet);
  const r = { semente, baus: 0, ofertas: 0, recusas: [], pelaParede: 0, pelaParedeVisto: [], recusadoPelaParede: 0, cego: null, S };
  const B = doCliente(W, S.bausDaPartida().lista);
  for (const bau of S.bausDaPartida().lista) {
    const l = Baus.ondeFica(bau, false);
    /* só os que têm parede a menos de 3 m: longe de parede, não há o que conferir */
    const perto = balas.filter(w => w.x1 > l.x - 13 && w.x0 < l.x + 13 && w.z1 > l.z - 13 && w.z0 < l.z + 13);
    if (!perto.some(w => w.y1 > l.y - 3 && w.y0 < l.y + 4 && Math.max(w.x0 - l.x, 0, l.x - w.x1) < 3 && Math.max(w.z0 - l.z, 0, l.z - w.z1) < 3)) continue;
    r.baus++;
    const livre = marcha(perto);
    for (const q of pontosAoAlcance(W, l)) {
      const c = B.perto(q);
      if (c) {                                             // o cliente oferece (este ou outro ainda mais perto)
        r.ofertas++;
        if (!S.bauAoAlcance({ pos: [q.x, q.y, q.z] }, c.key)) r.recusas.push(`${c.key} (${q.x.toFixed(2)}, ${q.y.toFixed(2)}, ${q.z.toFixed(2)})`);
        continue;
      }
      const aceita = S.bauAoAlcance({ pos: [q.x, q.y, q.z] }, bau.key);
      r.pelaParede++;
      if ([0.5, 1.1, 1.62].some(a => [0.3, 0.6].some(c => livre([q.x, q.y + a, q.z], [l.x, l.y + c, l.z]))))
        r.pelaParedeVisto.push(`${bau.key} (${q.x.toFixed(2)}, ${q.y.toFixed(2)}, ${q.z.toFixed(2)})`);
      if (!aceita) { r.recusadoPelaParede++; if (!r.cego) r.cego = { key: bau.key, q }; }
    }
  }
  return (por[semente] = r);
}

describe('o baú só abre de onde se vê', () => {
  for (const semente of SEMENTES) {
    it(`semente ${semente}: o servidor aceita todo ponto de onde o cliente oferece o baú`, { timeout: 120000 }, async t => {
      const r = await medir(semente);
      t.diagnostic(`${r.baus} baús com parede perto; ${r.ofertas} pontos oferecidos, ${r.recusas.length} recusados; ` +
        `${r.pelaParede} pontos a 2,4 m pela parede (o cliente não oferece), o servidor recusa ${r.recusadoPelaParede} deles`);
      assert.ok(r.baus >= 10 && r.ofertas > 1000, `cenário: ${r.baus} baús, ${r.ofertas} pontos`);
      assert.deepEqual(r.recusas.slice(0, 8), [], `${r.recusas.length} recusas de onde o cliente oferece`);
      /* o que o cliente deixou de oferecer é mesmo pela parede, pela régua daqui */
      assert.deepEqual(r.pelaParedeVisto.slice(0, 8), [], `${r.pelaParedeVisto.length} pontos que se veem e o cliente não oferece`);
    });
  }

  it('pela parede o servidor recusa, nas cinco sementes', async t => {
    let pela = 0, recusa = 0;
    for (const s of SEMENTES) { const r = await medir(s); pela += r.pelaParede; recusa += r.recusadoPelaParede; }
    t.diagnostic(`${pela} pontos pela parede a menos de 2,4 m, ${recusa} recusados`);
    assert.ok(pela > 200, `cenário: só ${pela} pontos pela parede`);
    assert.ok(recusa >= pela * 0.5, `o servidor recusou só ${recusa} de ${pela} pontos pela parede`);
  });

  it('a folga: quem esteve há menos de 1,5 s onde via o baú abre; há mais, não', async () => {
    let caso = null;
    for (const s of SEMENTES) { const r = await medir(s); if (r.cego) { caso = r; break; } }
    assert.ok(caso, 'cenário: nenhum ponto pela parede recusado');
    const { S, cego } = caso, bau = S.bausDaPartida().porChave.get(cego.key), l = Baus.ondeFica(bau, false);
    /* de onde se vê: em cima do próprio baú */
    const visto = [l.x, l.y + 0.05, l.z], agora = Date.now(), p = q => ({ pos: [cego.q.x, cego.q.y, cego.q.z], rastro: [[...visto, q]] });
    assert.equal(S.bauAoAlcance({ pos: [cego.q.x, cego.q.y, cego.q.z] }, cego.key), false, 'pela parede, sem rastro');
    assert.equal(S.bauAoAlcance(p(agora - 1000), cego.key), true, 'esteve onde via há 1 s');
    assert.equal(S.bauAoAlcance(p(agora - 2000), cego.key), false, 'esteve onde via há 2 s');
  });
});
