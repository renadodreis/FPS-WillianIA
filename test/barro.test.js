/* ================================================================
   O BARRO NO CARRO E O LAVA-RÁPIDO (js/barro.js).
     - fora da pista suja, na pista não; no molhado, mais depressa e até o teto; o rio tira;
     - quem passa por dentro do lava-rápido sai limpo e recebe pelo que tirou, uma vez;
     - o barro aparece naquele carro, de baixo para cima, e não no vizinho nem no lote dele;
     - no headset, com os carros no lote, aparece igual; e nada compila quando o carro suja.
   ÂNCORA: o pixel da tela, com e sem barro, e a pista e o túnel do jogo.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer.js');
const { importar } = require('./helpers/piso-node.js');

describe('A conta do barro', () => {
  let B, P; before(async () => { B = await importar('barro.js'); P = (await importar('pisos.js')).PISOS; });
  const roda = (piso, vel, molhado, s, tem = 0) => { for (let t = 0; t < s; t += 1 / 60) tem = B.sujar(tem, P[piso], vel, molhado, 1 / 60); return tem; };
  it('terra suja; asfalto, estrada e carro parado, não', () => {
    assert.ok(roda('terra', 15, 0, 20) > 0.2); for (const p of ['asfalto', 'pista']) assert.equal(roda(p, 30, 1, 60), 0, p); assert.equal(roda('terra', 1, 1, 60), 0);
  });
  it('na chuva suja mais, e só ela cobre o carro todo; o rio tira', () => {
    assert.ok(roda('grama', 15, 1, 10) > 2 * roda('grama', 15, 0, 10)); assert.ok(Math.abs(roda('terra', 15, 0, 300) - 0.7) < 1e-6); assert.ok(Math.abs(roda('terra', 15, 1, 300) - 1) < 1e-6);
    assert.equal(roda('terra', 15, 0, 5, 1), 1, 'a poeira seca não limpa o barro'); assert.ok(roda('agua', 8, 0, 6, 1) < 0.55);
  });
  it('a lavagem paga pelo que tirou, e carro quase limpo não paga', () => { assert.equal(B.pagaPor(1), 200); assert.equal(B.pagaPor(0.5), 100); assert.equal(B.pagaPor(0.1), 0); });
});

/* quantos pixels mudam entre o carro limpo e o sujo, com a câmera parada ao lado do carro `i`. `suja`: qual deles recebe o barro */
const mede = () => {
  window.__barro = async () => {
    const G = window.__game, MP = window.__MP, T = MP.THREE, W = MP.renderer, s = MP.scene; await G.Car.ready;
    const LX = 360, LY = 200, rt = new T.WebGLRenderTarget(LX, LY), cam = new T.PerspectiveCamera(40, LX / LY, 0.1, 400), buf = new Uint8Array(LX * LY * 4);
    const foto = v => {
      const p = v.group.position, xr = W.xr.enabled, alvo = W.getRenderTarget(); cam.position.copy(v.group.localToWorld(new T.Vector3(4.2, 1.2, 4.4))); cam.lookAt(p); cam.updateMatrixWorld(true);
      W.xr.enabled = false; W.setRenderTarget(rt); W.clear(); W.render(s, cam); W.readRenderTargetPixels(rt, 0, 0, LX, LY, buf); W.setRenderTarget(alvo); W.xr.enabled = xr; return buf.slice();
    };
    return (i, suja, quanto) => {
      const v = G.Car.vehicles[i], d = G.Car.vehicles[suja], cor = { r: 0.28, g: 0.18, b: 0.09 };
      d.barroCor = new T.Color(cor.r, cor.g, cor.b); d.barro = 0; G.Barro.update(0, cam.position); foto(v); const a = foto(v), antes = W.info.programs.length;
      d.barro = quanto; G.Barro.update(0, cam.position); const b = foto(v); d.barro = 0; G.Barro.update(0, cam.position);
      let n = 0; for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 24) n++;
      return [n, W.info.programs.length - antes];
    };
  };
};

describe('No jogo', { skip: !CHROME && 'Chrome não encontrado', timeout: 170000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 21886, online: false });
    await h.play(async () => { const { G, MP } = window.QA; await G.Car.ready; MP.renderer.setAnimationLoop(null); MP.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null; G.Env.weather = 'limpo'; G.Env.tod = 0.45; });
  });
  after(async () => { if (h) await h.close(); });
  it('o barro aparece naquele carro, mais com mais sujeira, e não no de outro lugar', async t => {
    await h.play(mede);
    const r = await h.play(async () => { const m = await window.__barro(), o = {}; for (const i of [6, 7, 9]) o[i] = [m(i, i, 0.35), m(i, i, 1), m(i, i === 6 ? 9 : 6, 1)]; return o; });
    t.diagnostic(JSON.stringify(r));
    for (const [i, [pouco, muito, outro]] of Object.entries(r)) { assert.ok(pouco[0] > 60 && muito[0] > pouco[0] * 1.3, `carro ${i}: ${pouco[0]} e ${muito[0]} pixels`); assert.equal(outro[0], 0, 'sujou o vizinho'); assert.equal(pouco[1] + muito[1], 0, 'compilou'); }
  });
  it('estacionado colado ao sujo, o limpo continua limpo', async () => {
    const n = await h.play(async () => {
      const { G, MP } = window.QA, m = await window.__barro(), a = G.Car.vehicles[6], b = G.Car.vehicles[9], de = b.group.position.clone(), q = b.group.quaternion.clone();
      b.group.position.copy(a.group.localToWorld(new MP.THREE.Vector3(0, 0, 1.95))); b.group.quaternion.copy(a.group.quaternion); b.group.updateMatrixWorld(true); a.group.visible = false;
      const r = m(9, 6, 1); a.group.visible = true; b.group.position.copy(de); b.group.quaternion.copy(q); b.group.updateMatrixWorld(true); return r[0];
    });
    assert.equal(n, 0);
  });
  it('o pátio das paradas é asfalto para o pneu, como na tela; o do celeiro é terra', async () => {
    const r = await h.play(async () => {
      const { G } = window.QA, D = await import('/js/paradas.js'), P = D.paradasDe(G.Estrada, G.heightAt), o = {};
      for (const q of P.patios) for (let i = 0.02; i < 1; i += 0.16) for (let j = 0.02; j < 1; j += 0.16) { const n = G.Car.pisos.pisoEm(q.x0 + (q.x1 - q.x0) * i, q.z0 + (q.z1 - q.z0) * j).nome; o[n] = (o[n] || 0) + 1; }
      const c = P.lugares.find(l => l.tipo === 'celeiro'); return { patios: P.patios.length, o, celeiro: G.Car.pisos.pisoEm(c.x, c.z).nome };
    });
    assert.equal(r.patios, 4); assert.deepEqual(Object.keys(r.o), ['asfalto'], JSON.stringify(r)); assert.equal(r.celeiro, 'terra');
  });
  it('onde o chão é pintado de terra batida, o pneu sente terra: casas, celeiro, bases e beira da pista', async t => {
    const r = await h.play(() => {
      const { G, MP } = window.QA, T = MP.THREE, terra = new T.Color(0x9a7e54), o = {}, erros = {}; let malha = null; MP.scene.traverse(m => { if (m.isMesh && m.geometry.attributes.color && m.geometry.attributes.position.count > 40000 && !malha) malha = m; });
      const p = malha.geometry.attributes.position, c = malha.geometry.attributes.color; let n = 0;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i); if (Math.abs(x) > 540 || Math.abs(z) > 540) continue;
        const d = Math.hypot(c.getX(i) - terra.r, c.getY(i) - terra.g, c.getZ(i) - terra.b); if (d > 0.055 || G.surfaceAt(x, z).slopeDegrees > 12) continue;
        const nome = G.Car.pisos.pisoEm(x, z).nome; n++; o[nome] = (o[nome] || 0) + 1; if (nome === 'grama') { const l = (G.Structures.sites || []).map(q => [Math.hypot(q.x - x, q.z - z), q.type || q.tipo]).sort((a, b) => a[0] - b[0])[0]; const k = l && l[0] < 45 ? l[1] : 'pista'; erros[k] = (erros[k] || 0) + 1; }
      }
      return { n, o, erros };
    });
    t.diagnostic(JSON.stringify(r)); assert.ok(r.n > 200, 'cenário: quase nada pintado de terra'); assert.ok((r.o.grama || 0) < r.n * 0.02, JSON.stringify(r));
  });
  it('dirigindo na grama suja; no túnel do posto sai limpo, com os pontos na conta, uma vez; e o JOGAR DE NOVO limpa', async t => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, v = G.Car.vehicles[6], b = v.chassisBody, D = await import('/js/paradas.js'), lugar = D.paradasDe(G.Estrada, G.heightAt).lugares.find(l => l.tipo === 'posto'), L = lugar.lava, P = MP.player;
      const pts = () => Number(document.getElementById('scoreVal').textContent), falas = new Set(), msg = () => { for (const e of document.querySelectorAll('body *')) if (!e.children.length && /Carro limpo|Lava-rápido/.test(e.textContent)) falas.add(e.textContent); };
      P.pos.copy(v.group.position); P.pos.x += 2; P.pos.y = MP.groundAt(P.pos.x, P.pos.z, P.pos.y + 1); P.vel.set(0, 0, 0); window.QA.tick(5); G.tryToggleCar(); window.QA.tick(60); if (!G.state.driving || G.Car.atual !== v) return { erro: 'não entrou' };
      const poe = (x, z, y, dx, dz, ms) => { b.position.set(x, y, z); b.quaternion.setFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.atan2(-dz, dx)); b.velocity.set(dx * ms, 0, dz * ms); b.angularVelocity.setZero(); b.wakeUp(); b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); };
      const limpo = v.barro || 0, plano = (x, z) => [0, 8, 16, 24, 32, 40].every(d => ['grama', 'terra', 'areia'].includes(G.Car.pisos.pisoEm(x + d, z).nome) && Math.abs(G.heightAt(x + d, z) - G.heightAt(x, z)) < 2);
      let livre = null;                                                     // livre é onde o carro anda de verdade: pedra e tronco não estão no relevo
      for (let r = 40; r < 300 && !livre; r += 10) for (let a = 0; a < 6.28 && !livre; a += 0.3) {
        const x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r; if (!plano(x, z)) continue;
        poe(x, z, G.heightAt(x, z) + 0.9, 1, 0, 12); G.keys.KeyW = true; window.QA.tick(150); if (b.position.x - x > 28) livre = { x, z };
      }
      if (!livre) return { erro: 'sem grama livre' };
      v.barro = 0; for (let k = 0; k < 4; k++) { poe(livre.x, livre.z, G.heightAt(livre.x, livre.z) + 0.9, 1, 0, 12); window.QA.tick(150); }
      G.keys.KeyW = false; const sujo = v.barro; v.barro = 0.6;
      const eixo = { S: [0, -1], N: [0, 1], L: [-1, 0], O: [1, 0] }[lugar.frente];      // da pista para dentro
      let naSaida = null;                                                   // o muro do fundo abriu: quem segue reto chega à grama e volta a sujar. Vale a boca de trás do túnel, no asfalto
      const passa = () => { naSaida = null; const p0 = pts(); poe(L.x - eixo[0] * 8, L.z - eixo[1] * 8, lugar.y + 0.9, eixo[0], eixo[1], 4); for (let i = 0; i < 260; i++) { G.keys.KeyW = Math.hypot(b.velocity.x, b.velocity.z) < 4; window.QA.tick(1); if (naSaida === null && (b.position.x - L.x) * eixo[0] + (b.position.z - L.z) * eixo[1] > 6) naSaida = v.barro; if (!(i % 10)) msg(); } G.keys.KeyW = false; return pts() - p0; };
      // o convite do lava-rápido tem o tempo dele na tela (relógio de parede)
      poe(L.x - eixo[0] * 12, L.z - eixo[1] * 12, lugar.y + 0.9, eixo[0], eixo[1], 0); window.QA.tick(20); msg(); await new Promise(f => setTimeout(f, 3200)); window.QA.tick(5);
      const paga1 = passa(), depois = naSaida, paga2 = passa(); v.barro = 0.8; G.Barro.recomecar();
      return { limpo, sujo, paga1, depois, paga2, eixo, novo: v.barro, falas: [...falas], erros: G.errors.length };
    });
    t.diagnostic(JSON.stringify(r)); assert.equal(r.erro, undefined);
    assert.equal(r.limpo, 0); assert.ok(r.sujo > 0.05, `sujou ${r.sujo}`); assert.ok(r.falas.some(f => /Lava-rápido/.test(f)), 'não disse para que serve'); assert.equal(r.depois, 0, 'saiu sujo do lava-rápido'); assert.equal(r.paga1, 120); assert.equal(r.paga2, 0, 'pagou carro limpo'); assert.equal(r.novo, 0); assert.ok(r.falas.some(f => /Carro limpo \+\d+ pts/.test(f)), 'não avisou'); assert.equal(r.erros, 0);
  });
});

describe('No headset, com os carros no lote', { skip: !CHROME && 'Chrome não encontrado', timeout: 170000 }, () => {
  let h;
  before(async () => { h = await bootEmVR(bootGame, { port: 21889 }); });
  after(async () => { if (h) await h.close(); });
  it('o barro aparece igual', async t => {
    await h.play(mede);
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, v = G.Car.vehicles[6], p = v.group.position; await G.Car.ready; MP.player.invulnUntil = 1e12;
      const x = p.x + 4, z = p.z + 5; MP.player.pos.set(x, MP.groundAt(x, z, p.y + 1), z); await new Promise(f => setTimeout(f, 5000));
      let noLote = 0, soltas = 0; v.group.traverse(o => { if (o.isMesh && o.visible) { if (o.layers.mask === 1) soltas++; else noLote++; } });
      const m = await window.__barro(); return { r: m(6, 6, 1), noLote, soltas, erros: G.errors.length };
    });
    t.diagnostic(JSON.stringify(r)); assert.ok(r.r[0] > 100, `${r.r[0]} pixels`); assert.equal(r.erros, 0); assert.deepEqual(h.pageErrors || [], []);
  });
});
