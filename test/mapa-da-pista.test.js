/* ================================================================
   O RADAR DE QUEM DIRIGE (js/mapadapista.js).
     - a pé o mapa alcança 95 m; ao volante abre para 240, e fecha ao descer;
     - cada parada tem a placa dela no lugar certo; sem nenhuma no mapa, quem dirige vê a mais perto na borda;
     - na partida online só entram as que funcionam lá;
     - o carro deixado longe aparece na borda no solo, nunca online (pode estar com outro).
   ÂNCORA: o pixel do radar e o que o desenhista da tela (js/minimap-worker.js) recebe.
   ================================================================ */
/* global D */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { CHROME, bootGame } = require('./helpers/harness');
const { importar } = require('./helpers/piso-node.js');

/* contexto 2D que guarda onde cada disco caiu, em px a partir do centro e já girado para a tela */
function papel() {
  const P = { discos: [], rets: [] }, pilha = []; let m = [1, 0, 0, 1, 0, 0];
  const vezes = ([a, b, c, d, e, f]) => { const [A, B, C, D, E, F] = m; m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; };
  const onde = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  let arco = null;
  const real = { save: () => pilha.push(m), restore: () => { m = pilha.pop(); }, translate: (x, y) => vezes([1, 0, 0, 1, x, y]), scale: (x, y) => vezes([x, 0, 0, y, 0, 0]),
    rotate: a => vezes([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]), beginPath: () => { arco = null; }, arc: (x, y, r) => { arco = { p: onde(x, y), r: r * Math.hypot(m[0], m[1]) }; },
    fill() { if (arco) P.discos.push({ ...arco, cor: this.fillStyle }); }, fillRect(x, y, w, h) { P.rets.push({ p: onde(x + w / 2, y + h / 2), cor: this.fillStyle }); } };
  P.ctx = new Proxy(real, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  return P;
}

describe('A conta do radar', () => {
  let M; before(async () => { M = await importar('mapadapista.js'); });
  const PAR = [{ tipo: 'posto', x: 200, z: 0 }, { tipo: 'mirante', x: 0, z: 150 }, { tipo: 'oficina', x: -900, z: 0 }, { tipo: 'posto-que-nao-ha', x: 5, z: 5 }];
  const monta = o => { const e = { motor: false, solo: true, ...o }; e.m = M.criarMapaDaPista({ paradas: PAR, motorizado: () => e.motor, solo: () => e.solo }); e.passa = s => { for (let t = 0; t < s; t += 1 / 15) e.m.passo(1 / 15); return e.m.alcance; };
    e.ve = (x, z, yaw = 0) => { const p = papel(); p.ctx.rotate(yaw); e.m.pintar(p.ctx, 84, { x, z }, yaw); return p.discos.filter(d => d.r > 6); }; return e; };

  it('abre em 2 s ao volante, sem salto, e fecha ao descer', () => {
    const e = monta(); assert.equal(e.passa(1), 95);
    e.motor = true; const um = e.m.passo(1 / 15); assert.ok(um > 95 && um < 140, `num quadro foi a ${um}`);
    assert.equal(e.passa(3), 240); e.motor = false; assert.equal(e.passa(3), 95);
  });
  it('a placa cai onde a parada está, na escala de cada hora', () => {
    const e = monta(); e.passa(1); assert.deepEqual(e.ve(0, 0), [], 'a pé, nada a 150 m');
    e.motor = true; e.passa(3); const v = e.ve(0, 0, 0.7), px = 84 / 240;
    assert.equal(v.length, 1, 'o posto a 200 m passa da borda e o mirante a 150 m cabe');
    assert.equal(v[0].cor, M.PLACAS.mirante.cor);
    assert.ok(Math.abs(v[0].p[0] + Math.sin(0.7) * 150 * px) < 0.1 && Math.abs(v[0].p[1] - Math.cos(0.7) * 150 * px) < 0.1, JSON.stringify(v));
  });
  it('sem nenhuma no mapa, quem dirige vê na borda a mais perto; quem anda não vê nada', () => {
    const e = monta({ motor: true }); e.passa(3);
    const v = e.ve(-500, 0); assert.equal(v.length, 1); assert.equal(v[0].cor, M.PLACAS.oficina.cor);
    assert.ok(Math.abs(v[0].p[0] + 84 * M.RADAR.BORDA) < 0.1 && Math.abs(v[0].p[1]) < 0.1, JSON.stringify(v));
    e.motor = false; e.passa(3); assert.deepEqual(e.ve(-500, 0), []);
  });
  it('online o mirante não tem placa, e o posto tem', () => {
    const e = monta({ motor: true, solo: false }); e.passa(3);
    const v = e.ve(60, 30); assert.deepEqual(v.map(d => d.cor), [M.PLACAS.posto.cor]);
  });
  it('o desenhista da tela usa o alcance que recebe', () => {
    const p = papel(), eu = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'minimap-worker.js'), 'utf8') + '\nthis.fala = onmessage;', eu);
    eu.fala({ data: { type: 'init', canvas: { getContext: () => p.ctx }, sites: [], vias: [] } });
    for (const R of [95, 240]) {
      p.rets.length = 0; eu.fala({ data: { type: 'draw', b: new Float32Array([0, 10, 20, 70, 20, R, 1, 10, 60, 0xffffff, 0, 0]) } });
      const carro = p.rets.find(r => r.cor === '#4dd8ff'), item = p.rets.find(r => r.cor === '#ffffff');
      assert.ok(Math.abs(carro.p[0] - 84 - 60 / R * 84) < 0.1, `carro com ${R} m: ${carro.p}`);
      assert.ok(item && Math.abs(item.p[1] - 84 - 40 / R * 84) < 0.1, `item com ${R} m: ${item && item.p}`);
    }
  });
});

describe('O radar no jogo', { skip: !CHROME && 'Chrome não encontrado', timeout: 180000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 21874, online: false, initScripts: ['{ const m = Worker.prototype.postMessage; Worker.prototype.postMessage = function (d, t) { if (d && d.type === "draw") window.__radar = Array.from(d.b.slice(0, 6)); return m.call(this, d, t); }; }'] });
    await h.play(() => {
      const G = window.__game, E = G.Estrada, posto = E.paradas.find(p => p.tipo === 'posto'), v = G.Car.vehicles[0], b = v.chassisBody;
      const D = window.D = { G, posto, v }; G.player.invulnUntil = 1e12;
      D.carro = s => { const a = E.pontoEm(s); if (G.state.driving) G.tryToggleCar(true); b.position.set(a.x, a.y + 1.2, a.z); b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.velocity.set(0, 0, 0); v.group.position.copy(b.position); return a; };
      D.eu = (x, z) => { G.player.pos.set(x, window.__MP.groundAt(x, z, 60), z); G.player.vel.set(0, 0, 0); };
      D.passa = n => window.QA.tick(n);
      /* pixels vermelhos da placa do posto na camada de cima do radar */
      D.vermelho = () => { const c = document.querySelectorAll('#minimapWrap canvas')[1], d = c.getContext('2d').getImageData(0, 0, 168, 168).data; let n = 0, x = 0, y = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] === 0xd8 && d[i + 1] === 0x34 && d[i + 2] === 0x2c) { n++; x += i / 4 % 168; y += Math.floor(i / 4 / 168); }
        return { n, x: x / n - 83.5, y: y / n - 83.5 }; };
      D.esperado = () => { const P = G.player.pos, w = G.MiniMap.ultimoYaw, R = G.MiniMap.alcance, x = (posto.x - P.x) / R * 84, y = (posto.z - P.z) / R * 84; return { x: x * Math.cos(w) - y * Math.sin(w), y: x * Math.sin(w) + y * Math.cos(w), R }; };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('ao volante o mapa abre, e a placa do posto está onde ele fica', async () => {
    const r = await h.play(() => {
      const a = D.carro(560); D.eu(a.x + 2.5, a.z); D.passa(4); const pe = window.__radar[5]; D.G.tryToggleCar(); D.passa(240);
      return { pe, dirige: D.G.state.driving, tela: window.__radar[5], v: D.vermelho(), e: D.esperado() };
    });
    assert.ok(r.dirige && r.pe === 95 && r.tela === 240 && r.e.R === 240, JSON.stringify(r));
    assert.ok(r.v.n > 40 && Math.hypot(r.v.x - r.e.x, r.v.y - r.e.y) < 3, `a placa: ${JSON.stringify(r)}`);
  });
  it('desceu, fecha; longe do carro, o quadrado azul fica na borda, e online não', async () => {
    const r = await h.play(() => {
      D.G.tryToggleCar(true); D.eu(D.posto.x - 60, D.posto.z + 22); D.passa(240);
      const so = window.__radar, P = D.G.player.pos, c = D.v.group.position, o = { alc: so[5], d: Math.hypot(so[3] - so[1], so[4] - so[2]), real: Math.hypot(c.x - P.x, c.z - P.z) };
      o.rumo = ((so[3] - so[1]) * (c.x - P.x) + (so[4] - so[2]) * (c.z - P.z)) / o.d / o.real; o.v = D.vermelho(); o.e = D.esperado();
      window.__BR_active = true; D.passa(10); const on = window.__radar; window.__BR_active = false; o.online = Math.hypot(on[3] - on[1], on[4] - on[2]); return o;
    });
    assert.equal(r.alc, 95); assert.ok(r.real > 95, `cenário: ${JSON.stringify(r)}`);
    assert.ok(r.d > 80 && r.d < 90 && r.rumo > 0.999, `o carro no mapa: ${JSON.stringify(r)}`);
    assert.ok(Math.abs(r.online - r.real) < 2, `online o carro foi puxado para a borda: ${JSON.stringify(r)}`);
    assert.ok(r.v.n > 40 && Math.hypot(r.v.x - r.e.x, r.v.y - r.e.y) < 3, `a placa a pé: ${JSON.stringify(r)}`);
  });
  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
