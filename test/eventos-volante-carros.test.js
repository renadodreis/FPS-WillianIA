/* ================================================================
   O BLOQUEIO DA PISTA NO MONITOR, com a física de verdade: os quatro
   veículos furam o cavalete sem perder mais velocidade que soltos no mesmo
   trecho sem ele, sem pular e sem girar; a pé ele é parede (o corpo para antes da
   tábua DESENHADA) e a bala para nela; e a missão do morro cala os dois. Porta 28519.
   As contas do evento estão em test/eventos-volante.test.js; o headset, em
   test/eventos-volante-vr.test.js.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

describe('o bloqueio da pista no monitor', { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 28519, online: false });
    await h.page.waitForFunction('window.__game && window.__game.EventosVista && window.__game.EventosVista.pronto', { timeout: 90000 });
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, P = MP.player, E = G.Estrada; await G.Car.ready;
      G.forceStart(); G.Eventos.diretor.passo = () => null; P.invulnUntil = 1e12; G.Env.tod = 0.42; G.Env.weather = 'limpo'; G.Passos.calar(1e9);
      const Y = new MP.THREE.Vector3(0, 1, 0);
      const D = window.__D = { G, P, E, quadro: () => new Promise(f => requestAnimationFrame(f)), espera: ms => new Promise(f => setTimeout(f, ms)) };
      /* o carro `v` na faixa da direita em `s`, no sentido `dir`, a `vel` m/s */
      D.poe = (v, s, dir, vel) => {
        const b = v.chassisBody, q = E.pontoEm(s), tx = q.tx * dir, tz = q.tz * dir, x = q.x - tz * 1.9, z = q.z + tx * 1.9;
        b.position.set(x, G.heightAt(x, z) + 0.9, z); b.velocity.set(tx * vel, 0, tz * vel); b.angularVelocity.setZero();
        b.quaternion.setFromAxisAngle(Y, Math.atan2(-tz, tx)); b.wakeUp();
      };
      /* pelo trilho até `ate()`, em tempo de jogo */
      D.trilho = async (v, s, dir, vel, ate, max = 3000) => {
        let t = G.state.gameTime;
        for (let i = 0; i < max; i++) { s += dir * vel * (G.state.gameTime - t); t = G.state.gameTime; D.poe(v, s, dir, vel); await D.quadro(); if (ate()) return s; }
        return null;
      };
      /* a volta anterior deixa os do campo atrás do jogador, e o bloqueio só pega emprestado quem está em patrulha */
      D.emPaz = () => { for (const e of G.Enemies.list) if (!e.plan) e.respawn(); };
      D.entrar = async v => {
        if (G.state.driving) { G.tryToggleCar(); await D.espera(500); }
        const b = v.chassisBody; P.pos.set(b.position.x + 2.2, b.position.y, b.position.z); G.tryToggleCar(); await D.espera(600);
        return G.state.driving;
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  /* a régua é o mesmo carro no mesmo trecho sem a madeira */
  it('nos cinco veículos o carro fura a madeira acelerando como no mesmo trecho sem ela, sem pular nem girar', async t => {
    const r = await h.play(async () => {
      const D = window.__D, { G, P, E } = D, M = G.Eventos.cena.barreira, out = [];
      const nomes = new Set(), carros = G.Car.vehicles.filter(v => { const k = v.cfg.name + v.cfg.bodyTint; if (nomes.has(k) || v.destruido) return false; nomes.add(k); return true; });
      /* solto 50 m antes, com o pé no acelerador e o volante firme (sem deriva de lado: tira só a
         velocidade de lado e o giro em torno do eixo vertical); mede de 15 m antes da
         madeira a 12 m depois dela. Solto direto em cima dela, o pouso do carro dava 1 m/s² de diferença */
      const solto = async (v, ev) => {
        D.poe(v, ev.s - ev.dir * 50, ev.dir, 18);
        const b = v.chassisBody, q0 = { x: b.quaternion.x, y: b.quaternion.y, z: b.quaternion.z, w: b.quaternion.w };
        const u = () => (b.position.x - ev.cx) * ev.tx + (b.position.z - ev.cz) * ev.tz;
        let a = null, z = null, sobe = 0, vy = 0, y0 = null, gira = 0;
        G.keys.KeyW = true;
        for (let i = 0; i < 900 && !z; i++) {
          await D.quadro();
          const q = E.pontoEm(E.em(b.position.x, b.position.z).s), tx = q.tx * ev.dir, tz = q.tz * ev.dir, va = b.velocity.x * tx + b.velocity.z * tz;
          b.velocity.set(tx * va, b.velocity.y, tz * va); b.angularVelocity.y = 0;
          const k = u(), alto = b.position.y - G.heightAt(b.position.x, b.position.z);
          if (!a && k > -15) { a = { t: G.state.gameTime, v: va }; y0 = alto; }
          if (a) { sobe = Math.max(sobe, alto - y0); vy = Math.max(vy, Math.abs(b.velocity.y)); gira = Math.max(gira, 2 * Math.acos(Math.min(1, Math.abs(q0.x * b.quaternion.x + q0.y * b.quaternion.y + q0.z * b.quaternion.z + q0.w * b.quaternion.w))) * 180 / Math.PI); }
          if (a && k > 12) z = { t: G.state.gameTime, v: va };
        }
        G.keys.KeyW = false;
        if (!z) return { nada: true };
        return { v0: +a.v.toFixed(2), freio: +((a.v - z.v) / (z.t - a.t)).toFixed(2), v1: +z.v.toFixed(2), sobe: +sobe.toFixed(2), vy: +vy.toFixed(2), gira: +gira.toFixed(1) };
      };
      for (const v of carros) {
        const nome = v.cfg.name + (v.cfg.bodyTint ? ' #' + v.cfg.bodyTint.toString(16) : '');
        if (!(await D.entrar(v))) { out.push({ nome, nada: 'não entrou' }); continue; }
        G.Eventos.recomecar(); D.emPaz(); let ev = null;
        const s = await D.trilho(v, 300, 1, 18, () => (ev = ev || G.Eventos.comecar('bloqueio')));
        if (!ev) { out.push({ nome, nada: 'não montou', s }); continue; }
        const com = await solto(v, ev);
        const furou = ev.furou, quebrou = M.quebrou > 0;
        G.Eventos.recomecar();                                   // a régua: o mesmo trecho, sem a madeira
        const sem = await solto(v, ev);
        out.push({ nome, furou, quebrou, com, sem, dirige: G.state.driving && G.Car.atual === v, longe: +Math.hypot(P.pos.x - v.chassisBody.position.x, P.pos.z - v.chassisBody.position.z).toFixed(1) });
      }
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.length, 5, 'os cinco: o sedã, os três esportivos e o caminhão');
    for (const c of r) {
      assert.ok(!c.nada && !c.com.nada && !c.sem.nada, `${c.nome}: ${c.nada || 'não chegou'}`);
      assert.ok(c.dirige, `${c.nome}: quem dirigia era outro`);
      assert.ok(c.furou && c.quebrou, `${c.nome}: passou e a madeira ficou em pé`);
      assert.ok(c.com.freio < c.sem.freio + 1, `${c.nome}: a madeira segurou o carro (${c.com.freio} contra ${c.sem.freio} m/s²)`);
      assert.ok(c.com.sobe < c.sem.sobe + 0.15 && c.com.vy < c.sem.vy + 0.5, `${c.nome}: o carro pulou na madeira (${c.com.sobe} m, ${c.com.vy} m/s)`);
      assert.ok(c.com.gira < c.sem.gira + 3, `${c.nome}: o carro girou ${c.com.gira}° contra ${c.sem.gira}°`);
    }
  });

  it('a pé a madeira é parede: o corpo para antes da tábua desenhada, e a bala para nela', async t => {
    const r = await h.play(async () => {
      const D = window.__D, { G, P } = D, T = window.__MP.THREE, QA = window.QA, M = G.Eventos.cena.barreira, v = G.Car.vehicles.find(c => c.cfg.name === 'BUGGY');
      await D.entrar(v); G.Eventos.recomecar(); D.emPaz(); let ev = null;
      await D.trilho(v, 300, 1, 18, () => (ev = ev || G.Eventos.comecar('bloqueio')));
      if (!ev) return { nada: true };
      G.tryToggleCar(); await D.espera(1500);
      const malha = G.EventosVista.malhas[0], raio = new T.Raycaster(), s = { dirige: G.state.driving, corpo: [], bala: [], onde: [] };
      const frente = new T.Vector3(Math.sin(M.yaw), 0, Math.cos(M.yaw)), lado = new T.Vector3(frente.z, 0, -frente.x);
      for (const [sinal, l] of [[-1, -1.2], [-1, 0.6], [1, 0.3], [1, -1.6]]) {        // dos dois lados, contra as tábuas
        const de = new T.Vector3(M.x, 0, M.z).addScaledVector(frente, sinal * 3).addScaledVector(lado, l);
        QA.reset(de.x, de.z); QA.aimAt(M.x + lado.x * l, M.y + 0.7, M.z + lado.z * l);
        QA.G.keys.KeyW = true; for (let i = 0; i < 90; i++) { QA.aimAt(M.x + lado.x * l, M.y + 0.7, M.z + lado.z * l); await D.quadro(); } QA.G.keys.KeyW = false;
        /* no QA o composer não desenha: quem põe os ossos no lugar é isto (js/matrizes.js) */
        G.EventosVista.raiz.updateWorldMatrix(true, true); malha.computeBoundingSphere(); malha.boundingBox = null;
        /* do centro do corpo para a tábua, nas duas alturas delas: o que sobra até o desenho */
        let folga = Infinity;
        for (const y of [0.55, 0.98]) {
          const o = new T.Vector3(P.pos.x, M.y + y, P.pos.z); raio.set(o, frente.clone().multiplyScalar(-sinal)); raio.far = 3;
          const hit = raio.intersectObject(malha, false)[0]; if (hit) folga = Math.min(folga, hit.distance);
        }
        s.corpo.push(+folga.toFixed(3));
        const dx = P.pos.x - M.x, dz = P.pos.z - M.z; s.onde.push([+(dx * frente.x + dz * frente.z).toFixed(2), +(dx * lado.x + dz * lado.z).toFixed(2)]);
      }
      for (let i = 0; i < 12; i++) {                                  // a bala de quem está a pé, de 8 m
        const l = (i % 6 - 2.5) * 0.6, alvo = new T.Vector3(l, i < 6 ? 0.55 : 0.98, 0).applyQuaternion(M.q).add(new T.Vector3(M.x, M.y, M.z));
        const o = new T.Vector3(M.x, M.y + 1.5, M.z).addScaledVector(frente, -8), dir = alvo.sub(o).normalize();
        raio.set(o, dir); raio.far = 30; const tela = raio.intersectObject(malha, false)[0], bala = G.Structures.rayHit(o, dir, 30);
        s.bala.push(tela ? +(bala - tela.distance).toFixed(3) : 9);
      }
      s.emPe = M.on && !M.quebrou;
      return s;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(!r.nada && !r.dirige && r.emPe, 'cenário');
    for (const [u, w] of r.onde) assert.ok(Math.abs(u) < 1.2 && Math.abs(w) < 2.2, `cenário: o corpo não andou até a madeira (${u}, ${w})`);
    for (const f of r.corpo) assert.ok(f >= 0.42 - 0.03 && f < 1.2, `o corpo parou a ${f} m da tábua desenhada (raio 0,42)`);
    for (const x of r.bala) assert.ok(Math.abs(x) < 0.08, `a bala para a ${x} m da tábua`);
  });

  /* A MISSÃO DO MORRO CALA OS DA PISTA pelo caminho do jogo: o alarme liga, o mirarMissao põe o
     objetivo em Missions.noMorro, e o js/eventos.js o lê. Só com o setter, a leitura dava
     undefined e a fuga abria com "Derrube o chefe na mansão" na tela. O comecar() não passa
     pelo diretor: o que segura aqui é o emMissao, não o emLuta */
  it('com a missão do morro na tela, ao volante, nem bloqueio nem caminhão em fuga', async t => {
    const r = await h.play(async () => {
      const D = window.__D, { G } = D, M = G.Morro, v = G.Car.vehicles.find(c => c.cfg.name === 'BUGGY');
      if (!(await D.entrar(v))) return { nada: 'não entrou' };
      /* `naTela`: só tenta no quadro em que a missão está na tela (o getter `texto` lê o objetivo por
         dentro). Longe dele o morro sossega o alarme sozinho, e o laço o religa no quadro seguinte */
      const tenta = async (naTela = () => true) => {
        const o = { vezes: 0 };
        for (const tipo of ['fuga', 'bloqueio']) {
          G.Eventos.recomecar(); let ev = null;
          // sempre do mesmo ponto: emendado no fim do outro, caía num trecho de curva onde nenhum bloqueio cabe
          await D.trilho(v, 300, 1, 18, () => { if (!naTela()) return false; o.vezes++; return (ev = ev || G.Eventos.comecar(tipo)); }, 200);
          o[tipo] = !!ev;
        }
        G.Eventos.recomecar();
        return o;
      };
      D.emPaz();
      const livre = await tenta();
      let forca = true; const laco = () => { if (forca) { M.alarme.ligado = true; requestAnimationFrame(laco); } }; laco();
      await D.trilho(v, 300, 1, 18, () => false, 20);
      let texto = '';   // o de um quadro em que ela estava na tela: lido solto, caía no quadro em que o morro tinha sossegado
      D.emPaz();
      const missao = { ...(await tenta(() => { const q = G.Missions.texto, sim = /chefe/.test(q); if (sim) texto = q; return sim; })), texto };
      forca = false; M.alarme.ligado = false;
      return { livre, missao, dirige: G.state.driving };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(!r.nada && r.dirige, `cenário: ${r.nada}`);
    assert.ok(r.livre.fuga && r.livre.bloqueio, 'cenário: livre, nada abriu');
    assert.match(r.missao.texto, /chefe/, 'cenário: a missão do morro não entrou na tela');
    assert.deepEqual([r.missao.fuga, r.missao.bloqueio], [false, false], `com "${r.missao.texto}" na tela, abriu ${JSON.stringify(r.missao)}`);
    assert.ok(r.missao.vezes >= 40, `cenário: só ${r.missao.vezes} quadros com a missão na tela`);
  });
});
