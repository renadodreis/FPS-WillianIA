/* ================================================================
   MANOBRAS AO VOLANTE (js/manobras.js): derrapagem, salto e "por um triz" pagam
   pontos e enchem o impulso do tanque. A conta em Node com um carro de mentira;
   no jogo, com a física de verdade: volta comum não paga nada, freio de mão paga,
   passar raspando paga, bater não paga.
   ================================================================ */
/* global D */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame, CHROME } = require('./helpers/harness');
const { importar } = require('./helpers/piso-node.js');

describe('A conta das manobras', () => {
  let Ma;
  before(async () => { Ma = await importar('manobras.js'); });
  function bancada(chuva = 0) {
    const pontos = [], falas = [], corpo = (x, z, vx, vz) => ({ position: { x, y: 0, z }, velocity: { x: vx, y: 0, z: vz } });
    const carro = (x, z, vx, vz) => ({ cfg: { half: [1.9, 0.3, 0.9] }, chassisBody: corpo(x, z, vx, vz), eventos: { batida: 0, pouso: 0 }, din: { cmd: { mao: false }, tele: { deriva: 0, vf: 20, vl: 0, chao: 4 } } });
    const eu = carro(0, 0, 20, 0), Car = { atual: eu, vehicles: [eu] }, state = { driving: true };
    let solo = true;
    const m = Ma.criarManobras({ Car, player: { dead: false }, state, addScore: p => pontos.push(p), avisar: x => falas.push(x), solo: () => solo, molhado: () => chuva });
    const anda = (s, f = () => {}) => { for (let i = 0; i < Math.round(s * 60); i++) { f(i); for (const c of Car.vehicles) { const b = c.chassisBody; b.position.x += b.velocity.x / 60; b.position.z += b.velocity.z / 60; } m.update(1 / 60); eu.eventos.batida = 0; } };
    return { m, eu, T: eu.din.tele, Car, state, pontos, falas, carro, anda, online() { solo = false; } };
  }
  const deriva = (B, s, g) => { B.T.deriva = g; B.anda(s); B.T.deriva = 0; B.anda(0.5); };

  it('derrapagem: paga pelo tempo e pelo ângulo; curta, rasa ou devagar não paga', () => {
    const B = bancada(); deriva(B, 0.5, 0.6); deriva(B, 2, 0.28); B.T.vf = 8; deriva(B, 2, 0.6); assert.deepEqual(B.pontos, []);
    const C = bancada(); deriva(C, 1, 0.4); const D = bancada(); deriva(D, 2, 0.4); const E = bancada(); deriva(E, 1, 0.8);
    assert.ok(C.pontos[0] > 0 && D.pontos[0] > C.pontos[0] && E.pontos[0] > C.pontos[0], `${C.pontos} ${D.pontos} ${E.pontos}`);
    const F = bancada(); deriva(F, 60, 1); assert.equal(F.pontos[0], Ma.MANOBRA.TETO, 'girar no mesmo lugar não pode render sem fim');
  });
  it('na pista molhada o carro escorrega sozinho: só paga a que o freio de mão pediu', () => {
    const vira = (chuva, mao) => { const B = bancada(chuva); B.eu.din.cmd.mao = mao; B.T.deriva = 0.3; B.anda(0.2); B.eu.din.cmd.mao = false; deriva(B, 2, 0.6); return B.pontos.length; };
    assert.deepEqual([vira(0, false), vira(0, true), vira(1, false), vira(1, true)], [1, 1, 0, 1]);
    const B = bancada(1); B.eu.din.cmd.mao = true; B.anda(0.2); B.eu.din.cmd.mao = false; B.anda(5); deriva(B, 2, 0.6); assert.equal(B.pontos.length, 0, 'freio de mão de cinco segundos atrás');
  });
  it('salto: meio segundo no ar; lombada não', () => {
    const B = bancada(); B.T.chao = 0; B.anda(0.3); B.T.chao = 4; B.anda(1); assert.deepEqual(B.pontos, []);
    B.T.chao = 0; B.anda(1); B.T.chao = 4; B.anda(1); assert.equal(B.pontos.length, 1); assert.match(B.falas[0], /^SALTO \+\d+$/);
  });
  it('por um triz: só rente, com o outro andando e sem encostar', () => {
    const cruza = (z, vx, bate) => { const B = bancada(), o = B.carro(30, z, vx, 0); B.Car.vehicles.push(o); B.anda(3, () => { if (bate && Math.abs(o.chassisBody.position.x - B.eu.chassisBody.position.x) < 0.5) B.eu.eventos.batida = 4; }); return B.pontos; };
    assert.equal(cruza(2.4, -15).length, 1, 'a 0,6 m'); assert.deepEqual(cruza(3.8, -15), [], 'cada um na sua faixa'); assert.deepEqual(cruza(2.4, 0), [], 'carro parado');
    assert.deepEqual(cruza(2.4, 15), [], 'devagar, um ao lado do outro'); assert.deepEqual(cruza(2.4, -15, true), [], 'encostou');
  });
  it('sequência multiplica até 3, a batida desfaz, e os pontos enchem o impulso', () => {
    const B = bancada(); for (let i = 0; i < 4; i++) deriva(B, 1, 0.4);
    const [a, b, c, d] = B.pontos; assert.deepEqual([b, c, d], [a * 2, a * 3, a * 3]);
    assert.ok(B.eu.turbo >= Ma.MANOBRA.IMPULSO_S - 3, 'não encheu'); assert.ok(B.falas.some(f => /^IMPULSO!/.test(f)));
    B.eu.eventos.batida = 5; B.anda(0.1); deriva(B, 1, 0.4); assert.equal(B.pontos[4], a, 'a batida não desfez a sequência');
    B.anda(6); deriva(B, 1, 0.4); assert.equal(B.pontos[5], a, 'passado o tempo, começa de novo');
  });
  it('online, a pé ou morto, nada', () => { const B = bancada(); B.online(); deriva(B, 2, 0.8); const C = bancada(); C.state.driving = false; deriva(C, 2, 0.8); assert.deepEqual([...B.pontos, ...C.pontos], []); });
  it('as frases cabem na linha do headset (26 letras)', () => { const B = bancada(); for (let i = 0; i < 6; i++) deriva(B, 9, 1); for (const f of B.falas) assert.ok(f.length <= 26, `${f} (${f.length})`); });
});

describe('As manobras no jogo', { skip: !CHROME && 'Chrome não encontrado', timeout: 180000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 21878, online: false });
    await h.play(async () => {
      const { G, MP } = window.QA, E = G.Estrada, P = MP.player, M = await import('/js/transito.js'); await G.Car.ready;
      MP.renderer.setAnimationLoop(null); P.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null; G.Env.weather = 'limpo';
      for (const e of G.Enemies.list) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; if (e.group) e.group.visible = false; }
      const v = G.Car.vehicles[6], b = v.chassisBody, q = { s: 0, lado: 0, d: 0 }, cmd = {};
      const pousa = (c, s, dir, lado, vel) => {
        const o = c.chassisBody, a = E.pontoEm(s), x = a.x - a.tz * dir * lado, z = a.z + a.tx * dir * lado, g = Math.atan2(-a.tz * dir, a.tx * dir);
        o.position.set(x, MP.heightAt(x, z) + 0.9, z); o.quaternion.set(0, Math.sin(g / 2), 0, Math.cos(g / 2)); o.velocity.set(a.tx * dir * vel, 0, a.tz * dir * vel); o.angularVelocity.set(0, 0, 0);
        o.previousPosition.copy(o.position); o.interpolatedPosition.copy(o.position); o.previousQuaternion.copy(o.quaternion); o.interpolatedQuaternion.copy(o.quaternion); G.Car.wake(c);
      };
      window.D = { G, MP, E, v, b, q, pousa, pontos: () => Number(document.getElementById('scoreVal').textContent),
        por(s) {
          if (G.state.driving) G.tryToggleCar();
          pousa(v, s, 1, 1.9, 0); q.s = s; delete q.faixa; window.QA.tick(20); const a = E.pontoEm(s);
          P.pos.set(b.position.x + 1.6 * a.tz, b.position.y, b.position.z - 1.6 * a.tx); G.tryToggleCar(); G.Manobras.recomecar(); return G.state.driving && G.Car.atual === v;
        },
        guia(kmh) {
          M.projetar(E, q.s, b.position.x, b.position.z, q); const f = new MP.THREE.Vector3(1, 0, 0).applyQuaternion(b.quaternion), n = Math.hypot(f.x, f.z);
          M.guiar(E, q, 1, b.position.x, b.position.z, f.x / n, f.z / n, Math.hypot(b.velocity.x, b.velocity.z), kmh / 3.6, Infinity, cmd, 5, 6, 99);
          G.keys.KeyW = cmd.gas > 0.05; G.keys.KeyS = cmd.gas < -0.3; G.keys.KeyA = cmd.esterco > 0.08; G.keys.KeyD = cmd.esterco < -0.08;
        } };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('uma volta inteira a 80 km/h, na faixa, não dá nenhuma', async t => {
    const r = await h.play(() => { const ok = D.por(1000); let km = 0, s = 1000; for (let i = 0; i < 60 * 165; i++) { D.guia(80); window.QA.tick(1); km += Math.abs(D.q.s - s) < 5 ? Math.abs(D.q.s - s) : 0; s = D.q.s; } return { ok, km, feitas: D.G.Manobras.feitas }; });
    t.diagnostic(JSON.stringify(r)); assert.ok(r.ok && r.km > 3000, 'cenário: não deu a volta'); assert.equal(r.feitas, 0);
  });
  it('freio de mão com o volante virado: derrapagem, pontos na conta e aviso na tela', async t => {
    const r = await h.play(() => {
      const ok = D.por(1000), p0 = D.pontos(); for (let i = 0; i < 60 * 9; i++) { D.guia(95); window.QA.tick(1); } const antes = D.G.Manobras.feitas; let texto = '';
      for (let i = 0; i < 60 * 4; i++) { D.G.keys.KeyW = i > 40; D.G.keys.KeyS = D.G.keys.KeyD = false; D.G.keys.KeyA = i < 80; D.G.keys.Space = i < 45; if (D.G.Manobras.feitas === antes) D.G.Tela.limpar(); window.QA.tick(1);   // aviso de antes na tela: este esperaria a vez dele no relógio da parede
        const m = document.getElementById('centerMsg').textContent; if (/DERRAPAGEM/.test(m)) texto = m; }
      D.G.keys.Space = false; return { ok, antes, feitas: D.G.Manobras.feitas, pontos: D.pontos() - p0, texto };
    });
    t.diagnostic(JSON.stringify(r)); assert.ok(r.ok && !r.antes, 'cenário'); assert.ok(r.feitas >= 1 && r.pontos > 0); assert.match(r.texto, /DERRAPAGEM \+\d+/);
  });
  it('carro que vem de frente: rente paga, cada um na sua faixa não', async t => {
    const r = await h.play(() => {
      const passa = lado => {
        if (!D.por(1000)) return null; for (let i = 0; i < 60 * 5; i++) { D.guia(70); window.QA.tick(1); }
        const o = D.G.Car.vehicles[9], n0 = D.G.Manobras.feitas; let menor = 99;
        for (let i = 0; i < 60 * 5; i++) {
          const k = D.q.s + 60 - i * 0.5; D.guia(70);
          if (i < 180) { const a = D.E.pontoEm(k); D.pousa(o, k, -1, -(D.q.lado + lado), 15); void a; }
          window.QA.tick(1); menor = Math.min(menor, Math.hypot(o.chassisBody.position.x - D.b.position.x, o.chassisBody.position.z - D.b.position.z));
        }
        D.pousa(o, 2254, 1, 30, 0); return { feitas: D.G.Manobras.feitas - n0, menor: +menor.toFixed(2) };
      };
      return { rente: passa(-2.5), longe: passa(-3.8) };
    });
    t.diagnostic(JSON.stringify(r)); assert.ok(r.rente && r.longe && r.rente.menor < 3.2 && r.longe.menor < 4.6, 'cenário'); assert.equal(r.rente.feitas, 1); assert.equal(r.longe.feitas, 0);
  });
});
