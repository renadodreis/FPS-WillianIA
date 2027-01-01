/* ================================================================
   OS EVENTOS DO VOLANTE NO HEADSET EMULADO: o carro de verdade na pista. O que
   se cobra: nenhum programa novo na partida, comandos dentro do teto, a madeira
   que se vê barra a bala e não segura o carro.
   As contas dos eventos estão em test/eventos-volante.test.js. Porta 28517.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR, esperarAquecer } = require('./helpers/iwer.js');

const COMANDOS = 6;   // o teto dos eventos, por olho (test/eventos-vr.test.js)
/* A sombra distante é redesenhada em metade dos quadros, e em mais deles quando a máquina está carregada e a
   vista anda muito de um quadro para o outro: a média da janela ia de 2,95 a 3,33 com o mesmo desenho. Conta o
   que UMA passada desenha, vezes a passada e meia de um quadro */
const cabe = c => c.olho >= 1 && c.olho + c.passada * 1.5 <= COMANDOS;

describe('eventos do volante no VR', { skip: !CHROME && 'Chrome não encontrado', timeout: 250000 }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(o => bootGame({ ...o, online: false }), { port: 28517, emJogo: false });
    await h.page.waitForFunction('window.__game.EventosVista.pronto', { timeout: 60000 });
    await esperarAquecer(h);                                     // o menu é a janela segura do prewarm
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, R = MP.renderer, T = MP.THREE, P = MP.player, E = G.Estrada; await G.Car.ready;
      G.forceStart(); G.Eventos.diretor.passo = () => null; P.invulnUntil = 1e12; G.Env.tod = 0.42; G.Env.weather = 'limpo'; G.Passos.calar(1e9);
      const v = G.Car.vehicles.find(c => c.cfg.name === 'BUGGY'), b = v.chassisBody;
      const D = window.__D = { G, P, T, R, b, s: 300, v: 18, olhos: 0, sombra: 0, passadas: new Map(), pediu: [], quadro: () => new Promise(f => requestAnimationFrame(f)), espera: ms => new Promise(f => setTimeout(f, ms)) };
      D.poe = () => { const q = E.pontoEm(D.s), x = q.x - q.tz * 1.9, z = q.z + q.tx * 1.9; b.position.set(x, G.heightAt(x, z) + 0.75, z); b.velocity.set(q.tx * D.v, 0, q.tz * D.v); b.angularVelocity.setZero(); b.quaternion.setFromAxisAngle(new b.position.constructor(0, 1, 0), Math.atan2(-q.tz, q.tx)); b.wakeUp(); };
      /* pelo trilho da faixa, em tempo de jogo; solto = a física leva */
      D.anda = async (ate, solto = false, max = 5000) => { let t = G.state.gameTime; for (let i = 0; i < max; i++) { const dt = G.state.gameTime - t; t = G.state.gameTime; if (!solto) { D.s += D.v * dt; D.poe(); } await D.quadro(); if (ate()) return true; } return false; };
      const d = R.renderBufferDirect;
      R.renderBufferDirect = function (c, s, g, m, o) {
        if (/^evento-/.test(o.name)) { if (m.isMeshDepthMaterial) { D.sombra++; const k = R.info.render.frame + c.uuid; D.passadas.set(k, (D.passadas.get(k) || 0) + 1); } else D.olhos++; }
        const n = R.info.programs.length, r = d.apply(this, arguments);
        if (R.info.programs.length > n) D.pediu.push(`${m.type}: ${o.name || o.type}`);
        return r;
      };
      D.custo = async () => { const f0 = R.info.render.frame; D.olhos = D.sombra = 0; D.passadas.clear(); let n = 0; await D.anda(() => ++n > 20); const f = R.info.render.frame - f0 || 1; return { olho: +(D.olhos / f / 2).toFixed(2), sombra: +(D.sombra / f).toFixed(2), passada: Math.max(0, ...D.passadas.values()) }; };
      D.abre = async tipo => { G.Eventos.recomecar(); let ev = null; await D.anda(() => (ev = ev || G.Eventos.comecar(tipo))); return ev; };
      D.poe(); await D.espera(300); const q = E.pontoEm(D.s);
      P.pos.set(b.position.x - q.tz * 2.2, b.position.y, b.position.z + q.tx * 2.2); G.tryToggleCar(); await D.espera(1200);
      await D.anda(() => G.state.gameTime > 4);
      /* uma volta de câmera antes, para o que é da pista e do carro já ter sido visto */
      await D.custo(); D.pediu.length = 0;
    });
  });
  after(async () => { if (h) await h.close(); });

  it('bloqueio: a madeira barra a bala, quebra sem segurar o carro e paga na faixa', async t => {
    const r = await h.play(async () => {
      const D = window.__D, { G, T, P, b } = D, M = G.Eventos.cena.barreira, s = { dirige: G.state.driving };
      const ev = await D.abre('bloqueio'); if (!ev) return { nada: true };
      const d = () => Math.hypot(ev.cx - P.pos.x, ev.cz - P.pos.z); s.montou = d();
      await D.anda(() => d() < 60); s.custo = await D.custo();
      const malha = G.EventosVista.malhas[0], raio = new T.Raycaster(); s.bala = [];
      malha.updateWorldMatrix(true, true); malha.computeBoundingSphere(); malha.boundingBox = null;
      for (let i = 0; i < 12; i++) {                                   // reta do carro para as tábuas
        const o = new T.Vector3(ev.cx - ev.tx * 12, M.y + 1.3, ev.cz - ev.tz * 12), l = (i % 6 - 2.5) * 0.6, alvo = new T.Vector3(l, i < 6 ? 0.55 : 0.98, 0).applyQuaternion(M.q).add(new T.Vector3(M.x, M.y, M.z)), dir = alvo.sub(o).normalize();
        raio.set(o, dir); raio.far = 30; const tela = raio.intersectObject(malha, false)[0], bala = G.Structures.rayHit(o, dir, 30);
        s.bala.push(tela ? +(bala - tela.distance).toFixed(3) : 9);
      }
      /* solto, sem gás: o carro perde velocidade sozinho. A madeira não pode tirar mais que isso */
      const v = () => Math.hypot(b.velocity.x, b.velocity.z), solta = async ate => { const t = G.state.gameTime; await D.anda(ate, true, 400); return +((D.v - v()) / (G.state.gameTime - t)).toFixed(2); };
      await D.anda(() => d() < 14); const comMadeira = await solta(() => M.quebrou > 0.25);
      s.quebrou = M.quebrou > 0; s.freio = [comMadeira];
      s.furou = ev.furou; s.itens = G.Pickups.actives().filter(p => !p.fixo).length;
      const q = G.Estrada.em(P.pos.x, P.pos.z); D.s = q.s; await D.anda(() => ev.fim); { const t = G.state.gameTime; s.freio.push(await solta(() => G.state.gameTime - t > 0.8)); } s.fim = ev.fim; s.pediu = D.pediu.slice();
      return s;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(!r.nada && r.dirige, 'cenário'); assert.ok(r.montou > 170);
    for (const x of r.bala) assert.ok(Math.abs(x) < 0.08, `a bala para a ${x} m da tábua`);
    assert.ok(r.quebrou && r.furou && r.freio[0] < r.freio[1] + 1, `a madeira segurou o carro: ${r.freio} m/s² com e sem ela`);
    assert.ok(r.itens >= 3); assert.equal(r.fim, 'ganhou');
    assert.ok(cabe(r.custo), JSON.stringify(r.custo));
    assert.deepEqual(r.pediu, [], 'compilou no meio da partida');
  });

  it('carga em fuga: três caixas pegas do volante, e nada sobra', async t => {
    const r = await h.play(async () => {
      const D = window.__D, { G, P } = D, ev = await D.abre('fuga'), s = {}; if (!ev) return { nada: true };
      P.armor = 0; G.inventory.medkits = 0; D.v = 24; let vao = 1e9;
      await D.anda(() => ev.fase === 'fugindo' && ev.u - ev.eu < 45); s.custo = await D.custo();
      /* o carro de teste anda sobre trilhos: segue a 24 m/s sem nunca frear */
      await D.anda(() => { if (ev.fase === 'fugindo') vao = Math.min(vao, ev.u - ev.eu); return ev.cargas >= 3 || ev.fim; });
      const t = G.state.gameTime; await D.anda(() => G.state.gameTime - t > 3);
      s.vao = +vao.toFixed(1); s.cargas = ev.cargas; s.colete = P.armor; s.kits = G.inventory.medkits;
      await D.anda(() => ev.fim); s.fim = ev.fim; G.Eventos.recomecar(); await D.espera(200); s.depois = await D.custo(); s.frota = G.Veiculos.itens.filter(i => /comboio/.test(i.id || '')).length; s.pediu = D.pediu.slice();
      return s;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(!r.nada); assert.equal(r.cargas, 3); assert.equal(r.fim, 'ganhou');
    assert.ok(r.vao > 6, `vão de ${r.vao} m`); assert.ok(r.colete >= 100 && r.kits >= 1, 'o prêmio não chegou');
    assert.ok(cabe(r.custo), JSON.stringify(r.custo));
    assert.deepEqual([r.depois.olho, r.depois.sombra, r.frota], [0, 0, 0]);
    assert.deepEqual(r.pediu, [], 'compilou no meio da partida');
  });
});
