/* ================================================================
   O QUE FAZER DIRIGINDO (js/voltadapista.js), em Node, com a pista e os itens
   de verdade.

   Medido em 24/12/2026 com um jogador simulado (13 min de solo, 6 a pé e 7
   dirigindo, três sementes): na pista, 1 a 3 inimigos a menos de 40 m em sete
   minutos, e nenhuma coisa para pegar, abrir ou cumprir. O carro era só
   transporte para lugar nenhum.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { mundoReal, importar } = require('./helpers/pve-mundo');

async function montar({ semente = 424242, online = false, recorde = 0, ocupada = () => false } = {}) {
  const THREE = await import('three');
  const { t } = await mundoReal(semente);
  const { pistaDoRelevo } = await importar('estrada.js'), { createPickups } = await importar('pickups.js');
  const { criarVoltaDaPista } = await importar('voltadapista.js');
  const E = pistaDoRelevo(t.heightAt);
  const player = { pos: new THREE.Vector3(), health: 60, maxHealth: 100, armor: 0, armorMax: 50, healPool: 0, dead: false };
  const inventory = { nades: 0, nadesMax: 5, medkits: 0, medkitsMax: 3, meat: 0, meatMax: 6 };
  const arma = { magSize: 30, mag: 30, reserve: 0 }, state = { driving: true }, falas = [], pegos = [], guardado = { v: recorde };
  const Pickups = createPickups({ heightAt: t.heightAt, SFX: { pickup() {} }, scene: new THREE.Scene(), Structures: { sites: [], baseSites: [] }, showBanner() {},
    centerMsg: m => pegos.push(m), getGun: () => arma, updateAmmoHUD() {}, updateInvHUD() {}, updateArmorHUD() {}, player, inventory });
  let pts = 0, relogio = 0;
  const V = criarVoltaDaPista({ Estrada: E, player, state, Pickups, avisar: m => falas.push({ m, t: relogio }), addScore: p => { pts += p; }, sorte: () => 0.5, ativo: () => !online, ocupada: () => ocupada(relogio),
    recorde: { ler: () => guardado.v, gravar: v => { guardado.v = v; } } });
  /* anda na mão direita, `lado` m fora do centro da faixa; `y` como o game.js o põe: o do RELEVO */
  let s = 0;
  const M = { E, V, t, player, state, falas, pegos, Pickups, guardado, get pts() { return pts; }, get s() { return s; }, nasceuA: [],
    ir(metros, kmh, { lado = 1.9, sentido = 1, dt = 1 / 72 } = {}) {
      const v = kmh / 3.6; let vivos = new Set(Pickups.actives());
      for (let d = 0; d < metros; d += v * dt) {
        s += sentido * v * dt; relogio += dt;
        const q = E.pontoEm(s), l = lado * sentido;
        player.pos.set(q.x - q.tz * l, 0, q.z + q.tx * l); player.pos.y = t.heightAt(player.pos.x, player.pos.z);
        V.update(dt);
        for (const p of Pickups.actives()) if (!vivos.has(p) && p.type !== 'colete3') M.nasceuA.push(Math.hypot(p.root.position.x - player.pos.x, p.root.position.z - player.pos.z));
        Pickups.update(dt, relogio); vivos = new Set(Pickups.actives());
      }
    },
    em(p) { s = p; }, esperar(seg) { for (let i = 0; i < seg * 20; i++) { relogio += 1 / 20; V.update(1 / 20); } } };
  return M;
}

describe('Itens na pista', () => {
  it('uma volta a 80 km/h: um item a cada 15 a 45 s, na faixa de quem dirige, e dá para pegar passando', async t => {
    const M = await montar();
    M.ir(M.E.comprimento, 80);
    const seg = M.E.comprimento / (80 / 3.6), cada = seg / M.pegos.length;
    t.diagnostic(`${M.nasceuA.length} nasceram, ${M.pegos.length} pegos em ${seg.toFixed(0)} s, nascem a ${Math.min(...M.nasceuA).toFixed(0)} m ou mais`);
    assert.ok(cada >= 15 && cada <= 45, `um a cada ${cada.toFixed(0)} s`);
    assert.ok(M.pegos.length >= M.nasceuA.length - 1, `${M.nasceuA.length - M.pegos.length} passaram batidos`);
    assert.ok(Math.min(...M.nasceuA) > 95, 'nasceu dentro dos 90 m em que o facho aparece');
  });
  it('a 118 km/h, no sentido contrário, com 36 quadros por segundo: ainda pega', async () => {
    const M = await montar();
    M.ir(2500, 118, { sentido: -1, dt: 1 / 36 });
    assert.ok(M.pegos.length >= 4 && M.pegos.length >= M.nasceuA.length - 1, `${M.pegos.length} de ${M.nasceuA.length}`);
  });
  it('é grande para se ver do volante, e a peça volta ao pool do tamanho que era', async () => {
    const M = await montar(), de = p => p.root.scale.x, normal = 1.3;
    M.ir(200, 80);
    const [p] = M.Pickups.actives().filter(q => !q.fixo && q.live);
    assert.ok(p && de(p) > normal * 2, `escala ${p && de(p)}`);
    M.ir(M.E.comprimento * 3, 90); M.state.driving = false; M.esperar(1);
    for (let i = 0; i < 40; i++) M.Pickups.drop({ x: 0, y: 0, z: 0 });      // a volta inteira do pool, com item da pista ainda vivo nela
    M.esperar(0.05);
    const errados = M.Pickups.actives().filter(q => q.root.position.x === 0 && Math.abs(de(q) - normal) > 1e-6);
    assert.equal(errados.length, 0, 'item de inimigo saiu gigante');
  });
  it('na contramão o item fica para trás: quem não passa por ele não o ganha', async () => {
    const M = await montar();
    M.ir(2500, 80, { lado: -3.4 });
    assert.ok(M.nasceuA.length >= 4, 'pré-condição: nasceram');
    assert.equal(M.pegos.length, 0);
  });
  it('a pé e no online, nada nasce', async () => {
    const A = await montar(); A.state.driving = false; A.ir(2500, 80);
    const B = await montar({ online: true }); B.ir(3000, 80);
    assert.equal(A.nasceuA.length + B.nasceuA.length + B.falas.length, 0);
  });
});

describe('As sete paradas', () => {
  it('cada uma conta uma vez, a última paga, e o texto cabe no headset', async () => {
    const M = await montar();
    M.ir(M.E.comprimento * 2, 90);
    const p = M.falas.filter(f => /^PARADA|^PISTA/.test(f.m)).map(f => f.m);
    assert.equal(p.length, 7, p.join('\n'));
    assert.match(p[0], /^PARADA 1 DE 7<small>/); assert.match(p[6], /^PISTA COMPLETA/);
    assert.equal(M.player.armor, 150, 'o colete pesado não chegou no corpo');
    for (const { m } of M.falas) for (const l of m.replace('</small>', '').split('<small>')) assert.ok(l.length <= (l === l.toUpperCase() ? 19 : 26), `não cabe na linha do headset: "${l}"`);
  });
  it('de helicóptero não conta; pousado, conta de novo', async () => {
    const M = await montar(), n = () => M.V.paradas;
    while (!n()) M.ir(20, 90);
    M.state.driving = false; M.state.flying = true; M.ir(M.E.comprimento, 200); assert.equal(n(), 1, `voando ele contou ${n()} paradas`);
    M.state.flying = false; M.ir(M.E.comprimento, 90); assert.equal(n(), 7);
  });
  it('JOGAR DE NOVO zera a conta', async () => {
    const M = await montar(); M.ir(M.E.comprimento, 90); M.V.recomecar(); M.falas.length = 0;
    M.ir(M.E.comprimento, 90);
    assert.ok(M.falas.some(f => /^PARADA 1 DE 7/.test(f.m)));
  });
});

describe('A volta cronometrada', () => {
  it('uma volta inteira marca o tempo e guarda o recorde; a mais lenta não o apaga', async () => {
    const M = await montar(), certo = M.E.comprimento / (90 / 3.6);
    M.ir(M.E.comprimento + 30, 90);
    assert.ok(Math.abs(M.guardado.v - certo) < 1.5, `gravou ${M.guardado.v.toFixed(1)} s para uma volta de ${certo.toFixed(1)}`);
    const f = M.falas.filter(x => /^VOLTA EM/.test(x.m)); assert.equal(f.length, 1); assert.match(f[0].m, /recorde/);
    const antes = M.guardado.v; M.ir(M.E.comprimento, 60);
    assert.equal(M.guardado.v, antes);
    assert.equal(M.falas.filter(x => /^VOLTA EM/.test(x.m)).length, 2);
  });
  it('parar 20 s numa parada não cancela; cortar caminho pelo mapa não vale volta', async () => {
    const M = await montar(); M.ir(1500, 90);
    M.state.driving = false; M.esperar(20); M.state.driving = true;
    M.ir(M.E.comprimento - 1480, 90);
    assert.equal(M.falas.filter(x => /^VOLTA EM/.test(x.m)).length, 1);
    const C = await montar(); C.ir(900, 90); C.em(2700); C.ir(950, 90);
    assert.equal(C.guardado.v, 0, 'cortou 1,8 km e ganhou a volta');
  });
  it('ir e voltar no mesmo trecho não soma volta', async () => {
    const M = await montar();
    for (let i = 0; i < 4; i++) { M.ir(1000, 100); M.ir(1000, 100, { sentido: -1 }); }
    assert.equal(M.guardado.v, 0);
  });
});

describe('A tela tem um lugar só', () => {
  it('com o aviso de um evento na tela, o da pista espera; passado o tempo dele, desiste', async () => {
    const parada = m => /^PARADA 1/.test(m);
    const L = await montar(); L.ir(L.E.comprimento, 90); const t0 = L.falas.find(f => parada(f.m)).t;     // quando sairia
    const espera = 4; const A = await montar({ ocupada: t => t > t0 - 1 && t < t0 + espera }); A.ir(L.E.comprimento, 90);
    const a = A.falas.find(f => parada(f.m)); assert.ok(a && a.t >= t0 + espera && a.t < t0 + espera + 0.5, `saiu em ${a && (a.t - t0).toFixed(1)} s`);
    const B = await montar({ ocupada: t => t > t0 - 1 && t < t0 + 12 }); B.ir(L.E.comprimento, 90);
    assert.ok(!B.falas.some(f => parada(f.m)), 'falou de uma parada que ficou 12 s para trás');
    assert.ok(B.falas.some(f => /^PARADA 2/.test(f.m)), 'a contagem parou');
  });
});
