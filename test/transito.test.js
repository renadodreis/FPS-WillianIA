/* ================================================================
   O TRÂNSITO DA ESTRADA (js/transito.js) no jogo solo, no navegador.

   ÂNCORAS: o corpo do carro na física e o do jogador; a faixa sai do eixo desenhado
   (`Estrada.pontoEm`); "à vista" é conferido com o relevo e as paredes amostrados a
   cada metro, não com a visada que o trânsito usa.
   REINJEÇÕES (cada uma derruba o caso dela): sem a gente na lista do que está na
   faixa, atropela; `visto` sempre falso, some na cara do jogador; `tomar` que não
   solta, dois motoristas no mesmo carro; `ativo` ignorado, roda na partida online; `barreira` que devolve nulo, fura a madeira;
   sem `c.passa`, fica atrás do carro parado para sempre; sem `paraTras`, quem é empurrado para trás acelera de ré.
   Porta 29889.
   ================================================================ */
'use strict';
/* global D */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('Trânsito da estrada', { skip: !CHROME && 'Chrome não encontrado', timeout: 280000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 29889, online: false, transito: true });
    await h.play(async () => {
      const { G, MP } = window.QA, E = G.Estrada, P = MP.player, Tr = G.Transito; await G.Car.ready;
      MP.renderer.setAnimationLoop(null); P.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null;
      for (const e of G.Enemies.list) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; if (e.group) e.group.visible = false; }
      window.D = {
        G, MP, E, P, Tr, buz: 0,
        /* a `lado` metros do eixo, no ponto s; olhando para o horizonte ou para `olha` */
        por(s, lado) { const q = E.pontoEm(s); window.QA.reset(q.x - q.tz * lado, q.z + q.tx * lado); return q; },
        olhar(x, z) { MP.camera.lookAt(x, MP.camera.position.y, z); MP.camera.updateMatrixWorld(true); },
        carro() { while (Tr.rodando.length) { Tr.ligado = false; Tr.ligado = true; } for (let i = 0; i < 2700 && !Tr.rodando.length; i++) window.QA.tick(1); return Tr.rodando[0]; },
        longe: c => Math.hypot(c.v.chassisBody.position.x - P.pos.x, c.v.chassisBody.position.z - P.pos.z),
        vel: c => c.v.chassisBody.velocity.length(),
        /* a seta: a ordem pedida, e se o disco aceso é o do lado dela (medido na malha: +z é a direita do carro) */
        setas(v) {
          if (v) { while (G.Car.prepararLentes(v)); const lado = m => { m.geometry.computeBoundingBox(); return Math.sign(m.geometry.boundingBox.min.z + m.geometry.boundingBox.max.z); }; D.sv = [v, v.lentes.seta.map(lado)]; D.st = { ordem: '', acesa: 0, apagada: 0, trocada: 0 }; return; }
          const [c, lados] = D.sv, o = D.st, q = c.seta || 0; if (o.ultima !== q) { o.ordem += (o.ordem && ',') + q; o.ultima = q; }
          let on = 0; c.lentes.seta.forEach((m, i) => { if (m.visible && m.parent) { on++; if (lados[i] !== q) o.trocada++; } }); if (q) o[on ? 'acesa' : 'apagada']++; else if (on) o.trocada++;
        },
        /* reta amostrada: relevo e parede entre o olho e o teto do carro */
        aVista(p) {
          const o = MP.camera.position, f = MP.camera.getWorldDirection(new MP.THREE.Vector3()), x = p.x - o.x, y = p.y + 1 - o.y, z = p.z - o.z, d = Math.hypot(x, y, z);
          if (d > 400 || (x * f.x + y * f.y + z * f.z) / d < 0.62) return false;      // fora da tela (52° do centro)
          for (let i = 2; i < d - 3; i++) { const a = o.x + x * i / d, b = o.y + y * i / d, c = o.z + z * i / d; if (b < MP.heightAt(a, c) || G.Structures.walls.some(w => a > w.x0 && a < w.x1 && c > w.z0 && c < w.z1 && b > w.y0 && b < w.y1)) return false; }
          return true;
        },
      };
      const S = MP.SFX, b = S.buzinaRemota; S.buzinaRemota = function (...a) { D.buz++; return b.apply(this, a); };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('com o jogador na faixa, para antes dele, buzina, e segue quando ele sai', async () => {
    const r = await h.play(() => {
      const q = D.por(1500, 6); void q; const c = D.carro(); if (!c) return { nada: 1 };
      const s0 = 1500, a = D.E.pontoEm(s0), x = a.x - a.tz * c.dir * 1.9, z = a.z + a.tx * c.dir * 1.9;
      D.buz = 0; let min = 1e9, parado = 0, vmax = 0;
      for (let i = 0; i < 60 * 45 && parado < 240; i++) { D.P.pos.set(x, D.MP.groundAt(x, z, a.y + 1), z); D.P.vel.set(0, 0, 0); window.QA.tick(1); if (!D.Tr.rodando.includes(c)) return { sumiu: i }; min = Math.min(min, D.longe(c)); vmax = Math.max(vmax, D.vel(c)); if (D.vel(c) < 0.3) parado++; }
      const buz = D.buz, de = c.v.chassisBody.position.clone();
      D.por(1500, 12); for (let i = 0; i < 300; i++) window.QA.tick(1);
      return { min, parado, vmax, buz, seguiu: de.distanceTo(c.v.chassisBody.position), motorista: D.Tr.ocupados.size };
    });
    assert.ok(!r.nada && !r.sumiu, JSON.stringify(r));
    assert.ok(r.vmax > 8 && r.parado >= 240, `não parou: ${JSON.stringify(r)}`);
    assert.ok(r.min > 2.8 && r.min < 9, `parou a ${r.min.toFixed(1)} m do jogador`);   // 2,7 = meio caminhão
    assert.ok(r.buz > 15, `buzinou ${r.buz} quadros`);
    assert.ok(r.seguiu > 25, `com a pista livre andou só ${r.seguiu.toFixed(1)} m em 5 s`);
  });

  /* o carro do jogador parado na pista, a `lado` do eixo no sentido de quem vem; `tampa`: outro carro na faixa contrária */
  it('atrás de um carro parado, espera, buzina e ultrapassa sem encostar; com a outra faixa ocupada, fica', async () => {
    const roda = (Q, V, lado, tampa) => h.play((Q, V, lado, tampa) => {
      const G = D.G, v = G.Car.vehicles[V], b = v.chassisBody, u = G.Car.vehicles[1 - V], era = [v, u].map(o => [o, o.chassisBody.position.clone(), o.chassisBody.quaternion.clone()]);
      const por = (o, s, l, dir) => { const a = D.E.pontoEm(s), g = Math.atan2(-a.tz * dir, a.tx * dir), k = o.chassisBody; G.Car.wake(o); k.position.set(a.x - a.tz * dir * l, a.y + 1, a.z + a.tx * dir * l); k.quaternion.set(0, Math.sin(g / 2), 0, Math.cos(g / 2)); k.velocity.set(0, 0, 0); k.angularVelocity.set(0, 0, 0); k.previousPosition.copy(k.position); k.interpolatedPosition.copy(k.position); k.previousQuaternion.copy(k.quaternion); k.interpolatedQuaternion.copy(k.quaternion); return a; };
      G.Eventos.diretor.ativo = 'suprimento';   // evento longe da estrada não segura ninguém
      D.por(1500, 9); const fora = G.Car.vehicles.filter((o, i) => i > 5 && i !== Q); for (const o of fora) o.modelStatus = 'fora';   // só ele sai da vaga
      const c = D.carro(); if (!c) return { nada: 1 };
      const s = 1500, dir = c.dir; por(v, s, lado, dir); if (tampa) por(u, s + dir * 25, -1.9, dir);
      G.keys.Space = true; window.QA.tick(90); const a = D.E.pontoEm(s); D.P.pos.set(b.position.x - 2.2 * a.tz, b.position.y, b.position.z + 2.2 * a.tx); G.tryToggleCar();
      const dentro = G.state.driving && G.Car.atual === v, de = b.position.clone(), o = { dentro, toque: 0, parado: 0, espera: 0, menor: 99, passou: false, volta: null }; D.buz = 0;
      /* os cantos da lataria de um dentro da do outro, vistos de cima */
      const canto = (p, q) => { const T = D.MP.THREE, i = q.chassisBody.quaternion.clone().inverse(), L = o.L; let m = 99; for (const x of [-1, 0, 1]) for (const z of [-1, 1]) { const r = new T.Vector3(x * L[0], 0, z * L[1]).applyQuaternion(p.chassisBody.quaternion); const e = new T.Vector3(p.chassisBody.position.x + r.x - q.chassisBody.position.x, 0, p.chassisBody.position.z + r.z - q.chassisBody.position.z).applyQuaternion(new T.Quaternion(i.x, i.y, i.z, i.w)); m = Math.min(m, Math.max(Math.abs(e.x) - o.M[0], Math.abs(e.z) - o.M[1])); } return m; };
      const meia = p => { let x = 0, z = 0; for (const [i, f] of p.chassisBody.shapes.entries()) if (f.halfExtents) { const k = p.chassisBody.shapeOffsets[i]; x = Math.max(x, Math.abs(k.x) + f.halfExtents.x); z = Math.max(z, Math.abs(k.z) + f.halfExtents.z); } return [x, z]; };
      o.L = meia(c.v); o.M = meia(v); D.setas(c.v);
      for (let i = 0; i < 60 * 60; i++) {
        G.keys.Space = true; window.QA.tick(1); if (!D.Tr.rodando.includes(c)) { o.sumiu = i; break; }
        D.setas(); const f = (c.q.s - s) * dir; if (Math.abs(f) < 1) o.por = Math.sign(c.q.lado * dir - lado); if (Math.abs(f) < 20) o.menor = Math.min(o.menor, canto(c.v, v)); if (D.vel(c) < 0.3) o.parado++; if (f < 0) o.espera = i;
        if (f > 75) { o.passou = true; o.volta = +(c.q.lado * dir).toFixed(1); break; }
      }
      for (const o of fora) o.modelStatus = 'ready'; G.Eventos.diretor.ativo = null; o.andei = de.distanceTo(b.position); o.buz = D.buz; o.seta = D.st; o.nome = c.v.cfg.name; G.keys.Space = false; if (G.state.driving) G.tryToggleCar();
      for (const [k, p, q] of era) { k.chassisBody.position.copy(p); k.chassisBody.quaternion.copy(q); k.chassisBody.velocity.set(0, 0, 0); } window.QA.tick(5);
      return o;
    }, Q, V, lado, tampa);
    for (const [Q, V, lado] of [[7, 0, 1.9], [7, 1, 0.4], [6, 0, 0.4], [9, 1, 1.9], [6, 1, -1]]) {   // caminhão, esportivo e buggy
      const r = await roda(Q, V, lado, false); console.log('      ' + JSON.stringify(r));
      assert.ok(!r.nada && r.dentro, JSON.stringify(r));
      assert.ok(r.passou && !r.sumiu, `ficou atrás para sempre: ${JSON.stringify(r)}`);
      if (lado > 0) assert.ok(r.parado > 120 && r.buz > 10, `nem esperou nem buzinou: ${JSON.stringify(r)}`);
      assert.ok(r.menor > 0 && r.andei < 0.6, `encostou no carro do jogador: ${JSON.stringify(r)}`);
      assert.ok(Math.abs(r.volta - 1.9) < 1.2, `não voltou para a faixa: ${r.volta}`);
      const S = r.seta; assert.equal(S.ordem, lado <= 0 ? '0' : r.por < 0 ? '0,-1,1,0' : '0,1,-1,0', `seta: ${JSON.stringify(S)}`); assert.ok((lado <= 0 || (S.acesa > 5 && S.apagada > 5)) && !S.trocada, `pisca: ${JSON.stringify(S)}`);
    }
    const r = await roda(6, 0, 1.9, true); console.log('      ' + JSON.stringify(r));
    assert.ok(r.dentro && !r.passou && r.menor > 0.1, `com a outra faixa ocupada: ${JSON.stringify(r)}`);
  });

  it('no posto: sai da faixa, para rente à bomba, enche e volta; com um carro na vaga ou uma bomba explodida, segue viagem', async () => {
    const vai = (tampa, quebra) => h.play((tampa, quebra) => {
      const G = D.G, B = D.Tr.posto, E = D.E; D.por(B.s, 24 * B.dir * -1); let c = null;
      for (let k = 0; k < 14 && (!c || c.dir !== B.dir); k++) c = D.carro(); if (!c || c.dir !== B.dir) return { nada: 1 };
      const u = G.Car.vehicles[0], era = [u.chassisBody.position.clone(), u.chassisBody.quaternion.clone()];
      const pousa = (v, s, l, vel) => { const o = v.chassisBody, a = E.pontoEm(s), g = Math.atan2(-a.tz * B.dir, a.tx * B.dir), x = a.x - a.tz * B.dir * l, z = a.z + a.tx * B.dir * l; G.Car.wake(v); o.position.set(x, D.MP.heightAt(x, z) + 0.9, z); o.quaternion.set(0, Math.sin(g / 2), 0, Math.cos(g / 2)); o.velocity.set(a.tx * B.dir * vel, 0, a.tz * B.dir * vel); o.angularVelocity.set(0, 0, 0); o.previousPosition.copy(o.position); o.interpolatedPosition.copy(o.position); o.previousQuaternion.copy(o.quaternion); o.interpolatedQuaternion.copy(o.quaternion); };
      if (tampa) pousa(u, B.s, B.lado, 0);
      G.Posto.bombas[0].estourou = !!quebra;
      const o = { nome: c.v.cfg.name, parou: 0, bomba: 99, batida: 0, volta: null, foi: 0 }; D.setas(c.v);
      for (let k = 0; k < (tampa || quebra ? 7 : 12) && !o.foi; k++) {   // cada passagem é um cara ou coroa: insiste até ele ir (tampado, nunca)
        c.foi = false; c.posto = 0; c.q.s = B.s - B.dir * 120; pousa(c.v, c.q.s, 1.9, 9); c.q.faixa = 1.9; c.q.acerto = 0;
        for (let i = 0; i < 60 * 45; i++) {
          window.QA.tick(1); if (!D.Tr.rodando.includes(c)) { o.sumiu = i; break; }
          D.setas(); const p = c.v.chassisBody.position; if (c.posto) o.foi++; o.batida = Math.max(o.batida, (c.v.eventos && c.v.eventos.batida) || 0);
          if (D.vel(c) < 0.3) { o.parou++; o.bomba = Math.min(o.bomba, ...D.bombas.map(b => Math.hypot(b.x - p.x, b.z - p.z))); }
          const f = (c.q.s - B.s) * B.dir; if (f > 60) { o.volta = +(c.q.lado * c.dir).toFixed(1); break; }
        }
      }
      o.seta = D.st; G.Posto.bombas[0].estourou = false; u.chassisBody.position.copy(era[0]); u.chassisBody.quaternion.copy(era[1]); u.chassisBody.velocity.set(0, 0, 0); window.QA.tick(5); return o;
    }, tampa, quebra);
    await h.play(async () => { const P = await import('/js/paradas.js'); D.bombas = P.paradasDe(D.E, D.MP.heightAt).lugares.find(l => l.tipo === 'posto').bombas; });
    for (let k = 0; k < 2; k++) {
      const r = await vai(false); console.log('      ' + JSON.stringify(r)); assert.ok(!r.nada && !r.sumiu && r.foi, JSON.stringify(r));
      assert.ok(r.parou > 60 * 7 && r.parou < 60 * 20 && r.bomba > 2 && r.bomba < 4.6, `na bomba: ${JSON.stringify(r)}`);
      assert.ok(Math.abs(r.volta - 1.9) < 1.2 && r.batida < 1, `na saída: ${JSON.stringify(r)}`);
      assert.equal(r.seta.ordem, '0,1,0,-1,0', `seta: ${JSON.stringify(r.seta)}`); assert.ok(r.seta.acesa > 5 && !r.seta.trocada, `pisca: ${JSON.stringify(r.seta)}`);
    }
    for (const [oque, ...q] of [['com a vaga tomada', true, false], ['com a bomba explodida', false, true]]) { const r = await vai(...q); assert.ok(!r.nada && !r.foi && r.parou < 60, `${oque}: ${JSON.stringify(r)}`); }
  });

  it('empurrado para trás depressa, freia e volta a andar para a frente', async () => {
    const r = await h.play(() => {
      /* na reta mais longa: de ré numa curva, a 72 km/h, qualquer carro sai pela tangente, e onde ele está é sorteio */
      const reta = q => { for (let k = -50; k <= 20; k += 10) if (Math.abs(D.E.pontoEm(q + k).curva) > 1 / 900) return false; return true; };
      let meio = 0, melhor = 0; for (let q = 0, n = 0; q < D.E.comprimento; q += 10) { n = Math.abs(D.E.pontoEm(q).curva) < 1 / 900 ? n + 10 : 0; if (n > melhor) { melhor = n; meio = q - n / 2; } }
      D.por(meio, 9); const c = D.carro(); if (!c) return { nada: 1 };
      for (let i = 0; i < 200 || (i < 1500 && !(reta(c.q.s) && reta(c.q.s + 30) && D.longe(c) < 110)); i++) window.QA.tick(1);
      if (!reta(c.q.s) || c.posto) return { curva: c.q.s, posto: c.posto };
      const b = c.v.chassisBody, f = new D.MP.THREE.Vector3(1, 0, 0).applyQuaternion(b.quaternion), s = c.q.s;
      b.velocity.set(-f.x * 20, b.velocity.y, -f.z * 20); let tras = 0, fora = 0;
      for (let i = 0; i < 480; i++) { window.QA.tick(1); tras = Math.min(tras, (c.q.s - s) * c.dir); fora = Math.max(fora, c.q.d); }
      return { tras, fora, andou: (c.q.s - s) * c.dir, dirige: D.Tr.rodando.includes(c) };
    });
    assert.ok(r.dirige && r.tras < -8 && r.andou > r.tras + 15 && r.fora < 6, JSON.stringify(r));
  });

  it('andando não se toma; parado, o motorista desce correndo e o carro é do jogador', async () => {
    const r = await h.play(() => {
      D.por(2400, 6); const c = D.carro(); if (!c) return { nada: 1 };
      const a = D.E.pontoEm(2400), v = c.v, b = v.chassisBody; let andando = null;
      for (let i = 0; i < 2700; i++) {
        window.QA.tick(1); if (!D.Tr.rodando.includes(c)) return { sumiu: i };
        if (andando === null && D.longe(c) < 60 && D.vel(c) > 6) { const p = D.P.pos.clone(); D.P.pos.set(b.position.x, b.position.y, b.position.z); D.G.tryToggleCar(); andando = D.G.state.driving; D.P.pos.copy(p); }
        const x = a.x - a.tz * c.dir * 1.9, z = a.z + a.tx * c.dir * 1.9; D.P.pos.set(x, D.MP.groundAt(x, z, a.y + 1), z);
        if (andando !== null && D.vel(c) < 0.2 && D.longe(c) < 12) break;
      }
      const antes = D.G.Civis.list.filter(g => g.alive && Math.hypot(g.group.position.x - b.position.x, g.group.position.z - b.position.z) < 12).length;
      const f = new D.MP.THREE.Vector3(0, 0, 1).applyQuaternion(v.group.quaternion);
      D.P.pos.set(b.position.x + f.x * 2.2, D.P.pos.y, b.position.z + f.z * 2.2); D.G.tryToggleCar();
      const meu = D.G.state.driving && D.G.Car.atual === v, g = D.G.Civis.list.find(g => g.emprestado), desceu = g && Math.hypot(g.group.position.x - b.position.x, g.group.position.z - b.position.z);
      for (let i = 0; i < 180; i++) window.QA.tick(1);
      const correu = g && Math.hypot(g.group.position.x - b.position.x, g.group.position.z - b.position.z), dois = D.Tr.ocupados.size && D.Tr.rodando.some(o => o.v === v);
      D.G.keys.KeyW = true; const de = b.position.clone(); for (let i = 0; i < 120; i++) window.QA.tick(1); D.G.keys.KeyW = false;
      const andei = de.distanceTo(b.position); for (let i = 0; i < 300 && D.vel(c) > 0.5; i++) { D.G.keys.Space = true; window.QA.tick(1); } D.G.keys.Space = false; D.G.tryToggleCar(); window.QA.tick(5);
      return { andando, antes, meu, desceu, correu, dois, andei };
    });
    assert.ok(!r.nada && !r.sumiu, JSON.stringify(r));
    assert.equal(r.andando, false, 'entrou no carro andando');
    assert.ok(r.meu, 'parado, o jogador não entrou');
    assert.ok(r.desceu < 4 && r.correu > 7, `o motorista: ${JSON.stringify(r)}`);
    assert.ok(!r.dois && r.andei > 4, `o carro ainda é do outro: ${JSON.stringify(r)}`);
  });

  it('madeira do bloqueio: para bem antes, encostado, e segue quando ela quebra', async () => {
    const r = await h.play(() => {
      D.por(600, 12); const c = D.carro(); if (!c) return { nada: 1 };
      const M = D.G.Eventos.cena.barreira, b = c.v.chassisBody.position, era = { ...M }, s = c.q.s + c.dir * 90, a = D.E.pontoEm(s);
      /* na faixa de quem vem, como o evento a arma */
      M.on = true; M.quebrou = 0; M.x = a.x - a.tz * c.dir * 2.4; M.z = a.z + a.tx * c.dir * 2.4; M.y = D.MP.heightAt(M.x, M.z);
      let min = 1e9, parado = 0;
      for (let i = 0; i < 1500 && parado < 120; i++) { M.on = true; M.quebrou = 0; window.QA.tick(1);   /* sem evento o jogo a desarma */
        if (!D.Tr.rodando.includes(c)) { Object.assign(M, era); return { sumiu: i }; } min = Math.min(min, Math.hypot(b.x - M.x, b.z - M.z)); if (D.vel(c) < 0.3) parado++; }
      const q = D.E.pontoEm(c.q.s), lado = (-(b.x - q.x) * q.tz + (b.z - q.z) * q.tx) * c.dir, de = b.clone();
      M.quebrou = 1e-3; M.on = false; for (let i = 0; i < 360; i++) window.QA.tick(1);
      Object.assign(M, era);
      return { min, parado, lado, seguiu: de.distanceTo(b) };
    });
    assert.ok(!r.nada && !r.sumiu, JSON.stringify(r));
    assert.ok(r.parado >= 120 && r.min > 20, `diante da madeira: ${JSON.stringify(r)}`);
    assert.ok(r.lado > 3.2 && r.lado < 5.6, `parou a ${r.lado.toFixed(1)} m do eixo: a faixa ficou fechada`);
    assert.ok(r.seguiu > 25, `com a pista livre andou só ${r.seguiu.toFixed(1)} m em 6 s`);
  });

  it('tiro perto: acelera; lataria em fogo: o motorista desce', async () => {
    const r = await h.play(() => {
      D.por(600, 9); const c = D.carro(); if (!c) return { nada: 1 };
      /* numa reta: na curva ele freia, com tiro ou sem */
      const reta = () => { for (let d = 0; d < 170; d += 10) if (Math.abs(D.E.pontoEm(c.q.s + c.dir * d).curva) > 1 / 250) return false; return true; };
      for (let i = 0; i < 2400 && D.Tr.rodando.includes(c) && (i < 240 || !reta() || D.vel(c) < 7); i++) { if (i > 240 && D.longe(c) > 120) { const p = c.v.chassisBody.position; D.P.pos.set(p.x + 60, D.MP.heightAt(p.x + 60, p.z + 60), p.z + 60); } window.QA.tick(1); }
      const calmo = c.cmd.gas !== undefined && D.vel(c), i0 = D.Tr.rodando.includes(c), p = c.v.chassisBody.position;
      D.G.Transito.rodando[0].pressa = -99;
      /* o tiro: do jogador, a 20 m dele */
      { const a = D.E.pontoEm(c.q.s), x = p.x + a.tz * c.dir * 20, z = p.z - a.tx * c.dir * 20; D.P.pos.set(x, D.MP.heightAt(x, z), z); } D.G.unlockWeapon(0); D.G.switchWeapon(0); D.MP.camera.lookAt(D.P.pos.x, 900, D.P.pos.z + 1);
      for (let i = 0; i < 40; i++) window.QA.tick(1); D.G.mouse.shooting = D.G.mouse.clicked = true; for (let i = 0; i < 4; i++) window.QA.tick(1); D.G.mouse.shooting = false;
      let vmax = 0; for (let i = 0; i < 300; i++) { window.QA.tick(1); vmax = Math.max(vmax, D.vel(c)); }
      const it = D.G.Veiculos.itens.find(i => i.ref === c.v), antes = D.G.Civis.list.filter(g => g.emprestado).length;
      D.G.Veiculos.aplicarVida(it.id, 0); D.G.Veiculos.queimar(it.id); window.QA.tick(3);
      return { i0, calmo, vmax, solto: !D.Tr.rodando.includes(c), desceram: D.G.Civis.list.filter(g => g.emprestado).length - antes };
    });
    assert.ok(!r.nada && r.i0, JSON.stringify(r));
    assert.ok(r.vmax > r.calmo * 1.25, `com tiro foi de ${r.calmo.toFixed(1)} a ${r.vmax.toFixed(1)} m/s`);
    assert.ok(r.solto && r.desceram === 1, `em chamas: ${JSON.stringify(r)}`);
  });

  /* `min` minutos ao volante a 75 km/h, com o carro a `faixa` m do eixo (1,9: a mão dele; 0: no meio; -1,9: na contramão).
     Devolve quantos carros nasceram, a que distância passaram (o mais perto, centro a centro), e as batidas com eles (o evento da
     física e o carro a menos de 8 m), com o lugar dele na pista naquela hora (m do eixo, na mão dele) */
  const aoVolante = (min, faixa) => h.play(async (min, faixa) => {
    const G = D.G, E = D.E, M = await import('/js/transito.js'), v = G.Car.vehicles[0], b = v.chassisBody, T = D.MP.THREE, era = [b.position.clone(), b.quaternion.clone()];
    const racha = G.Racha.update; G.Racha.update = () => {};   // o racha tiraria um deles da conta
    while (D.Tr.rodando.length) { D.Tr.ligado = false; D.Tr.ligado = true; }
    /* o carro que os casos de antes deixaram na pista (o tomado do motorista fica onde parou) volta para a vaga: quem guia aqui não ultrapassa */
    for (const [k, c] of D.Tr.casas) if (!k.destruido && k !== v) { const o = k.chassisBody; o.position.set(c.x, c.y, c.z); o.quaternion.set(0, c.qy, 0, c.qw); o.velocity.set(0, 0, 0); o.angularVelocity.set(0, 0, 0); o.previousPosition.copy(o.position); o.interpolatedPosition.copy(o.position); o.previousQuaternion.copy(o.quaternion); o.interpolatedQuaternion.copy(o.quaternion); }
    const dir = 1, s0 = 500, a = E.pontoEm(s0), g = Math.atan2(-a.tz * dir, a.tx * dir), q = { s: s0, lado: 0, d: 0, faixa }, cmd = {};
    D.por(s0, 6); G.Car.wake(v); b.position.set(a.x - a.tz * dir * 1.9, D.MP.heightAt(a.x - a.tz * dir * 1.9, a.z + a.tx * dir * 1.9) + 1, a.z + a.tx * dir * 1.9);
    b.quaternion.set(0, Math.sin(g / 2), 0, Math.cos(g / 2)); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
    b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
    window.QA.tick(20); D.P.pos.set(b.position.x + 1.6 * a.tz * dir, b.position.y, b.position.z - 1.6 * a.tx * dir); G.tryToggleCar();
    const it = G.Veiculos.itens.find(i => i.ref === v), vel = [];
    const o = { vida: it && +(it.vida / it.vidaMax).toFixed(2), semMotor: !!v.semMotor, dentro: G.state.driving && G.Car.atual === v, carros: 0, viu: 0, aVista: [], m: 0, batidas: [], buz: 0 }, vis = new Map(); D.buz = 0; let ultima = -99;
    for (let i = 0; i < 60 * 60 * min && G.state.driving; i++) {
      M.projetar(E, q.s, b.position.x, b.position.z, q);
      let livre = Infinity; if (faixa > 1) for (const k of G.Car.vehicles) if (k !== v && !k.destruido) livre = Math.min(livre, M.naFrente(E, q, dir, k.chassisBody.position.x, k.chassisBody.position.z, 2.4, 99) - 2.4);   // fora da mão, quem dirige não tira o pé
      const f = new T.Vector3(1, 0, 0).applyQuaternion(b.quaternion), n = Math.hypot(f.x, f.z);
      M.guiar(E, q, dir, b.position.x, b.position.z, f.x / n, f.z / n, Math.hypot(b.velocity.x, b.velocity.z), 75 / 3.6, livre, cmd, 5, 6, 99);
      G.keys.KeyW = cmd.gas > 0.05; G.keys.KeyS = cmd.gas < -0.3; G.keys.KeyA = cmd.esterco > 0.08; G.keys.KeyD = cmd.esterco < -0.08;
      const x0 = b.position.x, z0 = b.position.z; window.QA.tick(1); o.m += Math.hypot(b.position.x - x0, b.position.z - z0);
      if (i % 600 === 0) vel.push(Math.round(b.velocity.length() * 3.6));
      for (const c of D.Tr.rodando) {
        const p = c.v.chassisBody.position, d = Math.hypot(p.x - b.position.x, p.z - b.position.z);
        if (!vis.has(c)) { vis.set(c, d); o.carros++; if (D.aVista(p)) o.aVista.push(d.toFixed(0)); }
        vis.set(c, Math.min(vis.get(c), d));
        const e = v.eventos; if (e && e.batida > 1 && d < 8 && i - ultima > 30) { ultima = i; o.batidas.push([+(i / 60).toFixed(1), +e.batida.toFixed(1), c.v.cfg.name, +(c.q.lado * c.dir).toFixed(1)]); }
      }
    }
    o.min = [...vis.values()].map(d => +d.toFixed(1)); o.viu = o.min.filter(d => d < 40).length; o.km = +(o.m / 1000).toFixed(1); o.buz = D.buz; o.vel = vel.join(',');
    for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) G.keys[k] = false;
    G.keys.Space = true; for (let i = 0; i < 300 && b.velocity.length() > 0.5; i++) window.QA.tick(1); G.keys.Space = false;
    if (G.state.driving) G.tryToggleCar();
    G.Racha.update = racha; b.position.copy(era[0]); b.quaternion.copy(era[1]); b.velocity.set(0, 0, 0); window.QA.tick(5);
    return o;
  }, min, faixa);

  /* quem dirige a 75 km/h: o carro que nasce atrás dele, na mesma mão, anda a 47–61 km/h e nunca o alcança. Medido antes do conserto:
     14 de 18 nasciam assim (a vista do jogador recusava a frente, e a de trás sempre servia), e só 4 cruzaram com ele em 6 minutos */
  it('ao volante, o trânsito vem ao encontro de quem dirige, e não nasce à vista', async () => {
    const r = await aoVolante(4, 1.9);
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.dentro && r.km > 4, `não dirigiu: ${JSON.stringify(r)}`);
    assert.deepEqual(r.aVista, [], 'nasceu na cara de quem dirige');
    assert.ok(r.carros >= 6 && r.viu / r.carros >= 0.7, `cruzaram com quem dirige ${r.viu} de ${r.carros}: ${JSON.stringify(r)}`);
  });

  /* quem dirige no meio da pista ou na contramão: o motorista que vem freava na faixa dele e esperava a batida. Medido antes, a 80 km/h
     em 4 minutos: no meio, 4 batidas em 13 carros (2 a 27–29 m/s); na contramão, 7 em 9 (6 de frente, a 27–28 m/s). Quem guia aqui
     não tira o pé e, na curva, sai do lugar até 3 m: a batida que conta é a de quem ficou NA FAIXA (no acostamento, foi o jogador
     que foi buscá-lo). Depois do conserto, em 6 voltas de 3 min: uma batida assim, de um caminhão (vira devagar) com quem saiu da
     mão de repente na curva; antes, de 3 a 8 por volta. A distância em que passam é centro a centro: na mão de cada um, 3,8 m */
  it('quem vem na contramão: o motorista buzina e encosta, e ninguém bate nele de frente', async () => {
    /* no meio, ele sai do lado e passa longe (antes: 2,2 m, raspando); na contramão o acostamento só deixa 2,2 m entre os centros */
    for (const [faixa, longe] of [[-1.9, 2], [0.01, 3.5]]) {
      const r = await aoVolante(3, faixa), perto = r.min.filter(d => d < 15).sort((a, b) => a - b), meio = perto[perto.length >> 1];
      console.log('      ' + JSON.stringify({ faixa, ...r, aVista: undefined, meio }));
      assert.ok(r.dentro, 'não entrou no carro');
      const naFaixa = r.batidas.filter(b => Math.abs(b[3] - 1.9) < 1.2);
      assert.ok(naFaixa.length <= 1, `com o carro a ${faixa} m do eixo, batidas em quem estava na faixa: ${JSON.stringify(naFaixa)}`);
      assert.ok(r.dentro && r.km > 2.5 && perto.length >= 5, `cenário: ${JSON.stringify(r)}`);
      assert.ok(meio >= longe, `com o carro a ${faixa} m do eixo, passaram a ${perto} m`);
      assert.ok(r.buz > perto.length * 10, `não buzinou: ${r.buz} quadros para ${perto.length} carros`);
    }
  });

  it('nasce e some fora da vista, e na partida online a frota está na vaga', async () => {
    const r = await h.play(() => {
      const casas = new Map([...D.Tr.casas].map(([v, c]) => [v, { x: c.x, z: c.z }])), o = { nasceu: 0, sumiu: 0, aVista: [], fora: 0, quadros: 0 }; let antes = new Map();
      for (let k = 0; k < 3 || (k < 7 && (o.nasceu < 4 || !o.sumiu)); k++) {   // quantos nascem em 40 s varia; o que se cobra é onde
        const q = D.por(3000 + k * 330, 7); let giro = 0;
        for (let i = 0; i < 60 * 40; i++) {
          if (i % 90 === 0) { giro += 1.3; D.olhar(q.x + Math.cos(giro) * 50, q.z + Math.sin(giro) * 50); }
          window.QA.tick(1);
          const agora = new Map(D.Tr.rodando.map(c => [c, c.v.chassisBody.position.clone()]));
          for (const [c, p] of agora) if (!antes.has(c)) { o.nasceu++; if (i > 2 && D.aVista(p)) o.aVista.push(['nasceu', D.longe(c).toFixed(0)]); }
          for (const [c, p] of antes) if (!agora.has(c)) {
            const la = c.v.chassisBody.position, foi = Math.hypot(la.x - p.x, la.z - p.z) > 5;   // largado pelo motorista, o carro continua ali: não sumiu
            if (foi) o.sumiu++;
            if (foi && i > 2 && D.aVista(p)) o.aVista.push(['sumiu', Math.hypot(p.x - D.P.pos.x, p.z - D.P.pos.z).toFixed(0), 'câmera', ...D.MP.camera.position.toArray().map(Math.round), 'carro', ...p.toArray().map(Math.round), 'da pista', c.q.d.toFixed(1)]);
          }
          for (const c of D.Tr.rodando) { o.quadros++; const a = D.E.pontoEm(c.q.s), p = c.v.chassisBody.position, lado = (-(p.x - a.x) * a.tz + (p.z - a.z) * a.tx) * c.dir; if (Math.abs(lado - 1.9) > 1.8) o.fora++; }
          antes = agora;
        }
      }
      window.__BR_active = true; window.QA.tick(30);
      o.online = D.Tr.rodando.length; o.longeDaVaga = [...casas].filter(([v, c]) => !v.destruido && D.Tr.casas.has(v) && v.piloto && Math.hypot(v.chassisBody.position.x - c.x, v.chassisBody.position.z - c.z) > 2).length;
      window.__BR_active = false;
      return o;
    });
    assert.ok(r.nasceu >= 4 && r.sumiu >= 1, `cenário: ${JSON.stringify(r)}`);
    assert.deepEqual(r.aVista, [], 'carro apareceu ou sumiu na cara do jogador');
    assert.ok(r.fora / r.quadros < 0.01, `fora da faixa em ${r.fora} de ${r.quadros} quadros`);
    assert.equal(r.online + r.longeDaVaga, 0, 'na partida online o trânsito tem de parar');
  });
});
