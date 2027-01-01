/* ================================================================
   O CAMINHÃO DE EVENTO NÃO ATRAVESSA NINGUÉM (js/frentedocaminhao.js), no laço do jogo (QA.tick = o tick do
   game.js: tirar o `Eventos.update` dele deixa tudo vermelho). A medida é a LATARIA: os cascos de
   js/veiculo-vida.js, um contra o outro (SAT no plano), e o corpo a pé contra o casco (`fundoNoCasco`).

   Antes (a8-tmp/col, QA.tick, solo, de dia, N = 1 por caso em reta, curva e descida): com o carro do jogador
   parado na faixa, a 16 m/s a fuga o empurrava 2,8–7 m, e a 25 m/s entrava 1,35 m nele e o largava 12–21 m
   adiante; com um carro largado na faixa e o jogador atrás, o carro saía a 17–47 m/s; a pé, a 25 m/s, o jogador
   ia 15 m na frente da grade sem perder vida; e o comboio que via quem vinha de frente a 20 m/s ainda andava
   7,3 m/s na batida.
   Contra o código de antes, os seis casos ficam vermelhos (16 m/s: carro empurrado 9,75 m; a pé: 25,9 m; largado: 1,63 m
   dentro; batida: 19,2 → 19,6 m/s). REINJEÇÕES (todas vermelhas): a vista cortada em 13 m (`naFaixa`) derruba o parado
   (a 25 m/s, 64,97 m de empurrão) e o a pé (vida 0); `bater` que devolve a velocidade derruba a batida (18,82 → 18,78) e
   o atropelamento (vida 100); `outraLivre` falso derruba o largado (parou: 0 m/s); sem o `ferirJogador` no game.js, o
   atropelamento (vida 100). Porta 29931.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

describe('o caminhão de evento na faixa', { skip: !CHROME && 'Chrome não encontrado', timeout: 420000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 29931, online: false });
    await h.page.waitForFunction('window.__game && window.__game.EventosVista && window.__game.EventosVista.pronto', { timeout: 120000 });
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, P = MP.player, E = G.Estrada, T = MP.THREE; await G.Car.ready;
      MP.renderer.setAnimationLoop(null); G.forceStart && G.forceStart();
      G.Eventos.diretor.passo = () => null; G.Env.tod = 0.5; G.Env.weather = 'limpo'; if (G.Passos) G.Passos.calar(1e9);
      if (G.Transito) G.Transito.ligado = false;
      for (const e of G.Enemies.list) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; if (e.group) e.group.visible = false; }
      const VV = await import('/js/veiculo-vida.js'), SV = await import('/js/saida-veiculo.js'), tick = (n = 1) => window.QA.tick(n);
      /* o casco no plano (4 cantos) e a altura dele; `fundo`: quanto um entra no outro (negativo: a folga) */
      const cantos = (pose, tipo) => {
        const c = VV.TIPOS[tipo].casco, f = new T.Vector3(1, 0, 0).applyQuaternion(pose.q), l = new T.Vector3(0, 0, 1).applyQuaternion(pose.q);
        const nf = Math.hypot(f.x, f.z), nl = Math.hypot(l.x, l.z), a = [f.x / nf, f.z / nf], b = [l.x / nl, l.z / nl];
        return { out: [[c.min[0], c.min[2]], [c.max[0], c.min[2]], [c.max[0], c.max[2]], [c.min[0], c.max[2]]].map(([u, w]) => [pose.x + a[0] * u + b[0] * w, pose.z + a[1] * u + b[1] * w]),
          y0: pose.y + c.min[1], y1: pose.y + c.max[1], eixos: [a, b] };
      };
      const fundo = (A, B) => {
        if (A.y1 < B.y0 || B.y1 < A.y0) return -9;
        let m = Infinity;
        for (const [x, z] of [...A.eixos, ...B.eixos]) { const pa = A.out.map(p => p[0] * x + p[1] * z), pb = B.out.map(p => p[0] * x + p[1] * z); m = Math.min(m, Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb))); }
        return m;
      };
      const itemDe = ref => G.Veiculos.itens.find(i => i.ref === ref);
      const naRota = (R, u) => {
        const n = R.length / 7, k = Math.max(0, Math.min(n - 1.001, u / 2)), i = Math.floor(k), t = k - i, a = i * 7, b = a + 7;
        return { p: new T.Vector3(R[a] + (R[b] - R[a]) * t, R[a + 1] + (R[b + 1] - R[a + 1]) * t, R[a + 2] + (R[b + 2] - R[a + 2]) * t), q: new T.Quaternion().fromArray(R, a + 3).slerp(new T.Quaternion().fromArray(R, b + 3), t) };
      };
      const meia = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI);
      /* o carro `v` em `p`, no giro `q` (`de frente`: ao contrário), a `vel` m/s para a frente dele, `lado` m à direita */
      const assentar = (v, { p, q }, vel = 0, { deFrente = false, lado = 0 } = {}) => {
        const b = v.chassisBody, g = deFrente ? q.clone().multiply(meia) : q, f = new T.Vector3(1, 0, 0).applyQuaternion(g), r = new T.Vector3(0, 0, 1).applyQuaternion(q);
        G.Car.wake(v); b.position.set(p.x + r.x * lado, p.y + 0.05, p.z + r.z * lado); b.quaternion.set(g.x, g.y, g.z, g.w);
        b.velocity.set(f.x * vel, 0, f.z * vel); b.angularVelocity.set(0, 0, 0);
        b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
      };
      const meu = G.Car.vehicles.find(q => q.cfg.name === 'ESPORTIVO GT' && !q.destruido), buggy = G.Car.vehicles.find(q => q.cfg.name === 'BUGGY' && !q.destruido);
      const outroLado = G.Car.vehicles.find(q => q.cfg.name === 'CAMINHÃO MILITAR' && !q.destruido);
      const casa = new Map([meu, buggy, outroLado].map(v => [v, { p: v.chassisBody.position.clone(), q: v.chassisBody.quaternion.clone() }]));
      const guardar = v => { const c = casa.get(v); assentar(v, { p: { x: c.p.x, y: c.p.y - 0.05, z: c.p.z }, q: c.q }); };
      const entrar = () => {
        if (G.state.driving && G.Car.atual === meu) return true;
        if (G.state.driving) { G.tryToggleCar(); tick(30); }
        const b = meu.chassisBody; P.pos.set(b.position.x + 0.5, b.position.y, b.position.z + 0.5); G.tryToggleCar(); tick(30);
        return G.state.driving && G.Car.atual === meu;
      };
      /* abre o evento com o jogador dirigindo na pista, e espera o caminhão na rota */
      const abrir = tipo => {
        G.Eventos.recomecar(); G.Eventos.diretor.passo = () => null;
        const poeNaPista = (s, vel) => { const q = E.pontoEm(s), x = q.x - q.tz * 1.9, z = q.z + q.tx * 1.9, b = meu.chassisBody, g = Math.atan2(-q.tz, q.tx);
          b.position.set(x, G.heightAt(x, z) + 0.9, z); b.velocity.set(q.tx * vel, 0, q.tz * vel); b.angularVelocity.set(0, 0, 0); b.quaternion.set(0, Math.sin(g / 2), 0, Math.cos(g / 2)); b.wakeUp(); };
        let s = 300; poeNaPista(s, 0); tick(5);
        if (!entrar()) return null;
        let ev = null;
        for (let i = 0; i < 60 * 40; i++) {
          s += 18 / 60; poeNaPista(s, 18); tick(1);
          ev = ev || G.Eventos.comecar(tipo);
          if (ev && (tipo === 'comboio' || (ev.fase === 'fugindo' && ev.feito >= ev.n))) break;
        }
        return ev && (tipo === 'comboio' || ev.fase === 'fugindo') ? ev : null;
      };
      /* o trecho reto da rota */
      const reta = R => {
        for (let u = 120; u < R.length / 7 * 2 - 260; u += 10) {
          const a = naRota(R, u), b = naRota(R, u + 90), fa = new T.Vector3(1, 0, 0).applyQuaternion(a.q), fb = new T.Vector3(1, 0, 0).applyQuaternion(b.q);
          if (Math.abs(Math.atan2(fa.x * fb.z - fa.z * fb.x, fa.x * fb.x + fa.z * fb.z)) < 0.05 && Math.abs(b.p.y - a.p.y) < 1.2) return u;
        }
        return null;
      };
      /* UMA CENA da fuga: o caminhão em u0 a `vel`; na faixa dele, a `D` m (centro a centro): `o que`. Devolve o que a lataria mediu */
      const fuga = ({ oque, vel = 16, D = 55, vJ = 22, contra = 0, anda: vB = 0, seg = 10 }) => {
        let ev = G.Eventos.atual;
        const cs = G.Eventos.cena.carros, B = cs[cs.length - 1];
        if (!ev || ev.tipo !== 'fuga' || !B.item) ev = abrir('fuga');
        if (!ev) return { nada: 'a fuga não abriu' };
        const R = ev.rota, u0 = reta(R);
        if (u0 === null) return { nada: 'sem reta' };
        G.keys.KeyW = false;
        ev.u = u0; ev.v = vel; ev.fase = 'fugindo'; ev.t = 0; ev.colado = 0; ev.cargas = 0; ev.aPe = 0; ev.perde = 9999; ev.lado = 0; ev.desvio = null; delete ev.fim; B.on = true;
        const po = naRota(R, u0 + D); let uo = u0 + D;
        let alvo = null, uJ = null, uC = null;
        if (oque === 'parado') { if (!entrar()) return { nada: 'não entrou' }; assentar(meu, po); alvo = meu; }
        else if (oque === 'pula') { if (G.state.driving) { G.tryToggleCar(true); tick(20); } guardar(meu); window.QA.reset(po.p.x + 40, po.p.z + 40); }
        else if (oque === 'pe') { if (G.state.driving) { G.tryToggleCar(true); tick(20); } guardar(meu); window.QA.reset(po.p.x, po.p.z); P.invulnUntil = 0; P.health = P.maxHealth; }
        else {   // 'largado' e 'corta': o buggy na faixa, o jogador atrás do caminhão
          if (!entrar()) return { nada: 'não entrou' };
          uJ = u0 - 22; assentar(meu, naRota(R, uJ), vJ); alvo = buggy;
          if (oque === 'largado') assentar(buggy, po);
          if (contra) { uC = uo + 40; assentar(outroLado, naRota(R, uC), contra, { deFrente: true, lado: -3.8 }); }
        }
        /* o caminhão parte daqui: a saída do carro acima deu 20 quadros de fuga */
        ev.u = u0; ev.v = vel; ev.lado = 0; ev.desvio = null; ev.t = 0; ev.aPe = 0; delete ev.fim;
        tick(1);
        const o = { oque, vel, max: -9, empurrado: 0, vMin: 99, ladoMin: 0, ladoFim: 0, vida: null, contato: null, contra: -9 };
        const de = alvo ? alvo.chassisBody.position.clone() : P.pos.clone();
        for (let i = 0; i < 60 * seg; i++) {
          /* quem persegue no trilho tira o pé a 8 m da traseira dele, como gente */
          if (uJ !== null && G.state.driving) { const anda = uJ + 1.8 < ev.u - 2.5 - 8 ? vJ : 0; uJ += anda / 60; assentar(meu, naRota(R, uJ), anda); }
          if (vB && alvo) { uo += vB / 60; assentar(buggy, naRota(R, uo), vB); }
          if (uC !== null) { uC -= contra / 60; assentar(outroLado, naRota(R, uC), contra, { deFrente: true, lado: -3.8 }); }
          if (oque === 'pula' && i === 30) { const pp = naRota(R, ev.u + 2.5 + 1.2); window.QA.reset(pp.p.x, pp.p.z); P.invulnUntil = 0; P.health = P.maxHealth; de.copy(P.pos); o.v0 = ev.v; }
          if (oque === 'corta' && i === 30) { const pb = naRota(R, ev.u + 2.5 + 2.6); assentar(buggy, pb); de.copy(buggy.chassisBody.position); o.v0 = ev.v; }
          if (oque === 'pe' || oque === 'pula') window.QA.aimAt(B.position.x, B.position.y + 1, B.position.z);
          const vAntes = ev.v;
          tick(1);
          const A = cantos({ x: B.position.x, y: B.position.y, z: B.position.z, q: B.quaternion }, 'caminhao');
          let f;
          /* o buggy que ele já passou sai da pista: quem vem atrás (o jogador, no trilho) não o empurra na conta */
          if (alvo === buggy && oque === 'largado' && ev.u - 2.5 > uo + 2) { guardar(buggy); alvo = null; f = -9; }
          else if (alvo) { const it = itemDe(alvo); f = fundo(A, cantos(it.pose, it.tipo)); o.empurrado = Math.max(o.empurrado, Math.hypot(alvo.chassisBody.position.x - de.x, alvo.chassisBody.position.z - de.z)); }
          else if (oque !== 'pe' && oque !== 'pula') f = -9;
          else if (oque === 'pe' || oque === 'pula') { f = SV.fundoNoCasco(P.pos.x, P.pos.y, P.pos.z, 0.42, { x: B.position.x, y: B.position.y, z: B.position.z, q: B.quaternion }, 'caminhao') || -Infinity; o.empurrado = Math.max(o.empurrado, Math.hypot(P.pos.x - de.x, P.pos.z - de.z)); o.vida = P.health; }
          if (uC !== null) { const it = itemDe(outroLado); o.contra = Math.max(o.contra, fundo(A, cantos(it.pose, it.tipo))); }
          o.max = Math.max(o.max, f);
          if (o.contato === null && (f > -0.25 || (oque === 'corta' && o.empurrado > 0.05))) o.contato = { i, v: +vAntes.toFixed(2) };
          if (o.contato && i === o.contato.i + 3) o.v3 = +ev.v.toFixed(2);
          o.vMin = Math.min(o.vMin, ev.v); o.ladoMin = Math.min(o.ladoMin, ev.lado);
          if (ev.desvio && !o.desviou) o.desviou = { i, u: +ev.u.toFixed(1), v: +ev.v.toFixed(1) };
          if (ev.fim || G.Eventos.atual !== ev) { o.fim = ev.fim; break; }
          if (ev.u > uo + 60 && i > 240) break;
        }
        o.ladoFim = +ev.lado.toFixed(2); o.vMin = +o.vMin.toFixed(2); o.max = +o.max.toFixed(2); o.contra = +o.contra.toFixed(2); o.empurrado = +o.empurrado.toFixed(2);
        o.passou = ev.u > uo + 5;
        G.keys.KeyW = false;
        if (oque !== 'parado' && oque !== 'pe') guardar(buggy);
        if (contra) guardar(outroLado);
        return o;
      };
      window.D = { G, P, T, tick, cantos, fundo, itemDe, naRota, assentar, entrar, abrir, reta, fuga, meu };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('o carro do jogador parado na faixa: a fuga para antes da lataria dele, a 16 e a 25 m/s', async t => {
    for (const vel of [16, 25]) {
      const r = await h.play(vel => window.D.fuga({ oque: 'parado', vel }), vel);
      t.diagnostic(JSON.stringify(r));
      assert.ok(!r.nada, r.nada);
      assert.ok(r.max < -0.5, `a ${vel} m/s a lataria do caminhão chegou a ${r.max} m da do carro (antes: 1,35 m dentro)`);
      assert.ok(r.empurrado < 0.3, `a ${vel} m/s o carro foi empurrado ${r.empurrado} m`);
      assert.ok(r.vMin < 0.5, `não parou (${r.vMin} m/s)`);
    }
  });

  it('encostado no carro da frente, ele fica parado: não vai atrás do próprio empurrão (eram 31 a 41 cm), nem de ré', async t => {
    const r = await h.play(() => {
      const { G, reta, naRota, assentar, tick, meu } = window.D, c = window.D.fuga({ oque: 'parado', seg: 0.1 });
      if (c.nada) return c;
      const ev = G.Eventos.atual, R = ev.rota, u0 = reta(R);
      assentar(meu, naRota(R, u0 + 60)); ev.u = u0; ev.v = 0; tick(3); ev.v = 0;
      const o = { uDe: ev.u, vMin: 9 }, po = naRota(R, ev.u + 2.5 + 1.82 - 0.1);     // a lataria 10 cm dentro da grade
      for (let i = 0; i < 40; i++) { assentar(meu, po); tick(1); o.vMin = Math.min(o.vMin, ev.v); }
      o.andou = ev.u - o.uDe; o.ativo = G.Eventos.atual === ev && !ev.fim;
      return o;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(!r.nada && r.ativo, JSON.stringify(r));
    assert.ok(r.vMin >= 0 && Math.abs(r.andou) < 0.2, `andou ${r.andou} m, a ${r.vMin} m/s`);
  });

  it('a pé na faixa: a fuga a 25 m/s para, e não leva o jogador na grade', async t => {
    const r = await h.play(() => window.D.fuga({ oque: 'pe', vel: 25 }));
    t.diagnostic(JSON.stringify(r));
    assert.ok(!r.nada, r.nada);
    assert.ok(r.empurrado < 0.3 && r.vida === 100, `empurrado ${r.empurrado} m, vida ${r.vida} (antes: 15 m, vida 100)`);
    assert.ok(r.vMin < 0.5, `não parou (${r.vMin} m/s)`);
  });

  /* fuga que para em qualquer coisa não é fuga: ele contorna pela outra faixa, sem tirar o pé, e volta para a dele */
  it('um carro largado na faixa, com o jogador atrás: a fuga contorna sem encostar, sem parar, e volta para a mão dela', async t => {
    const r = await h.play(() => window.D.fuga({ oque: 'largado', vJ: 22 }));
    t.diagnostic(JSON.stringify(r));
    assert.ok(!r.nada, r.nada);
    assert.ok(r.max < -0.5 && r.empurrado < 0.3, `encostou: ${r.max} m, o largado andou ${r.empurrado} m (antes: 17 m)`);
    assert.ok(r.passou && r.vMin > 12, `parou diante do largado (${r.vMin} m/s)`);
    assert.ok(r.ladoMin < -3, `não foi para a outra faixa (${r.ladoMin} m)`);
    assert.ok(Math.abs(r.ladoFim) < 0.2, `não voltou para a mão dele (${r.ladoFim} m)`);
  });

  it('com alguém vindo de frente na outra faixa, ele não sai para ela: freia atrás do largado', async t => {
    const r = await h.play(() => window.D.fuga({ oque: 'largado', vJ: 14, contra: 14, seg: 6 }));
    t.diagnostic(JSON.stringify(r));
    assert.ok(!r.nada, r.nada);
    assert.ok(r.contra < 0 && r.max < -0.5 && r.empurrado < 0.3, `bateu: no que vinha ${r.contra} m, no largado ${r.max} m (empurrado ${r.empurrado} m)`);
  });

  it('um carro devagar na faixa dela, com a outra livre: a fuga ultrapassa em vez de ir atrás', async t => {
    const r = await h.play(() => window.D.fuga({ oque: 'largado', D: 40, vJ: 18, anda: 5, seg: 9 }));
    t.diagnostic(JSON.stringify(r));
    assert.ok(!r.nada, r.nada);
    assert.ok(r.max < -0.3, `encostou no lento: ${r.max} m`);
    assert.ok(r.ladoMin < -3 && r.passou, `não ultrapassou (lado ${r.ladoMin} m, ${r.vMin} m/s)`);
    assert.ok(Math.abs(r.ladoFim) < 0.2, `não voltou para a mão dela (${r.ladoFim} m)`);
  });

  it('o comboio também para antes do carro parado na faixa', async t => {
    const r = await h.play(() => {
      const { G, abrir, reta, naRota, assentar, entrar, tick, cantos, fundo, itemDe, meu } = window.D, ev = abrir('comboio');
      if (!ev) return { nada: 'o comboio não abriu' };
      const A = G.Eventos.cena.carros[0], u0 = reta(ev.rota);
      if (u0 === null || !entrar()) return { nada: `cenário: reta ${u0}` };
      const po = naRota(ev.rota, u0 + 45); assentar(meu, po); const de = meu.chassisBody.position.clone();
      ev.u = u0; ev.v = 12; ev.fase = 'indo'; ev.resta = 400; ev.preso = 0; delete ev.fim;
      const o = { max: -9, empurrado: 0, vMin: 99, v0: ev.v };
      for (let i = 0; i < 60 * 8; i++) {
        ev.visto = 0; tick(1);                                     // não vira briga por ter visto o jogador: aqui se mede a freada
        if (ev.fase !== 'indo') { o.fase = ev.fase; break; }
        const it = itemDe(meu); o.max = Math.max(o.max, fundo(cantos({ x: A.position.x, y: A.position.y, z: A.position.z, q: A.quaternion }, 'caminhao'), cantos(it.pose, it.tipo)));
        o.empurrado = Math.max(o.empurrado, Math.hypot(meu.chassisBody.position.x - de.x, meu.chassisBody.position.z - de.z)); o.vMin = Math.min(o.vMin, ev.v);
        if (ev.v < 0.05) { o.t = i / 60; break; }
      }
      o.andou = ev.u - u0; G.Eventos.recomecar(); G.Eventos.diretor.passo = () => null;
      return o;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(!r.nada && r.andou > 20, `cenário: ${JSON.stringify(r)}`);
    assert.ok(r.vMin < 0.5 && r.max < -0.5 && r.empurrado < 0.3, `a lataria chegou a ${r.max} m, o carro andou ${r.empurrado} m, o caminhão a ${r.vMin} m/s`);
  });

  /* o que não deu para evitar é batida dos DOIS lados: o caminhão perde a velocidade que o choque tira (a massa dele e a do carro) */
  it('o carro que aparece colado no para-choque: a batida tira velocidade do caminhão na hora', async t => {
    const r = await h.play(() => window.D.fuga({ oque: 'corta', vJ: 20, seg: 4 }));
    t.diagnostic(JSON.stringify(r));
    assert.ok(!r.nada && r.contato && r.v3 !== undefined, `cenário: ${JSON.stringify(r)}`);
    assert.ok(r.contato.v - r.v3 > 3, `em 3 quadros da batida o caminhão foi de ${r.contato.v} a ${r.v3} m/s: atravessou o carro como se ele não existisse`);
  });

  /* e quem pula na frente dele, a 1,2 m do para-choque: não dá para parar, e é atropelamento (js/atropelar.js), não empurrão */
  it('quem pula na frente da fuga a 16 m/s é atropelado, com o dano do jogo', async t => {
    const r = await h.play(() => { const o = window.D.fuga({ oque: 'pula', vel: 16, seg: 3 }); const P = window.D.P; o.morreu = !!P.dead; window.QA.reset(30, 30); return o; });
    t.diagnostic(JSON.stringify(r));
    assert.ok(!r.nada && r.v0 > 10, `cenário: ${JSON.stringify(r)}`);
    assert.ok(r.vida < 100 || r.morreu, `o caminhão a ${r.v0} m/s levou o jogador ${r.empurrado} m sem dano (vida ${r.vida})`);
  });
});
