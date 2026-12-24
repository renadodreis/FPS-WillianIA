/* A VOLTA INTEIRA, DIRIGIDA. Um piloto automático leva o carro pela pista do
   js/estrada.js com as teclas do jogo e a física de verdade (cannon): o carro
   não pode sair do asfalto, decolar, bater nem travar, e a ponte e o ramal da
   cidade têm de se deixar atravessar. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const { CHROME, bootGame } = require('./helpers/harness.js');

describe('Dirigir a estrada (Chrome headless)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 28460 });
    await h.play(() => {
      const G = window.QA.G, MP = window.QA.MP, THREE = MP.THREE, E = G.Estrada;
      /* `via`: 0 = circuito; 1, 2 = ramais. Anda de s0 até s0 + metros. */
      window.__dirigir = (nome, via, s0, metros, vmaxKmh) => {
        const v = G.Car.vehicles.find(c => c.cfg.name.includes(nome)) || G.Car.vehicles[0], cb = v.chassisBody;
        const V = E.vias[via], a = E.pontoEm(s0, V);
        G.player.pos.set(a.x, a.y + 1, a.z);
        G.Car.setCur(v);
        cb.position.set(a.x, a.y + 1.1, a.z);
        cb.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-a.tz, a.tx));
        cb.velocity.set(0, 0, 0); cb.angularVelocity.set(0, 0, 0); cb.wakeUp();
        G.state.driving = true;
        window.QA.clearInput();
        window.QA.tick(60);
        const f = new THREE.Vector3(), r = { nome: v.cfg.name, andou: 0, t: 0, fora: 0, noAr: 0, pulo: 0, vmax: 0, parado: 0, onde: null, tombo: 0 };
        let s = s0, ar = 0, par = 0, voltas = 0, antes = s0;
        for (; r.t < 330 && r.andou < metros; r.t += 1 / 60) {
          const p = cb.position, q = E.em(p.x, p.z);
          f.set(1, 0, 0).applyQuaternion(cb.quaternion);
          const vel = Math.hypot(cb.velocity.x, cb.velocity.z);
          if (q && q.via === via) {
            if (V.fechado && q.s < antes - V.comprimento / 2) voltas++;
            if (V.fechado && q.s > antes + V.comprimento / 2) voltas--;
            antes = q.s; s = q.s; r.andou = s + voltas * V.comprimento - s0;
          }
          const desvio = q ? q.d : 99;
          if (desvio > r.fora) { r.fora = desvio; r.onde = [Math.round(p.x), Math.round(p.z), Math.round(vel * 3.6)]; }
          let rodas = 0; for (const w of v.vehicle.wheelInfos) if (w.raycastResult.hasHit) rodas++;
          ar = rodas ? 0 : ar + 1 / 60; r.noAr = Math.max(r.noAr, ar);
          par = vel < 0.5 && r.t > 3 ? par + 1 / 60 : 0; r.parado = Math.max(r.parado, par);
          f.set(0, 1, 0).applyQuaternion(cb.quaternion); r.tombo = Math.max(r.tombo, Math.acos(Math.min(1, f.y)) * 57.3);
          f.set(1, 0, 0).applyQuaternion(cb.quaternion);
          r.vmax = Math.max(r.vmax, vel * 3.6);
          if (desvio > 14 || par > 4 || r.tombo > 70) break;
          // olha adiante; freia pela curva mais fechada do trecho que vai precisar
          const alvo = E.pontoEm(V.fechado ? s + 5 + vel * 0.55 : Math.min(V.comprimento - 0.1, s + 5 + vel * 0.55), V);
          let lim = vmaxKmh / 3.6;   // 4,5 m/s² de lado na curva e 3 m/s² de freio até ela
          for (let d = 0; d < 170; d += 6) {
            const k = Math.abs(E.pontoEm(V.fechado ? s + d : Math.min(V.comprimento - 0.1, s + d), V).curva);
            lim = Math.min(lim, Math.sqrt(4.5 / Math.max(k, 1e-4) + 6 * Math.max(0, d - 8)));
          }
          const dx = alvo.x - p.x, dz = alvo.z - p.z, erro = Math.atan2(f.x * dz - f.z * dx, f.x * dx + f.z * dz);   // > 0: à direita
          const K = G.keys; K.KeyW = vel < lim; K.KeyS = vel > lim * 1.05;
          // toques na tecla, como quem joga: segura até a roda chegar no ângulo da curva
          const pede = Math.atan(1.3 * 2.6 * 2 * Math.sin(erro) / Math.hypot(dx, dz)), roda = -v.steerCur;
          K.KeyD = roda < pede - 0.008; K.KeyA = roda > pede + 0.008;
          window.QA.tick(1);
        }
        window.QA.clearInput(); G.state.driving = false;
        for (const k of ['andou', 't', 'fora', 'noAr', 'vmax', 'parado', 'tombo']) r[k] = +r[k].toFixed(2);
        return r;
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  const conferir = (r, metros) => {
    console.log('   ', JSON.stringify(r));
    assert.ok(r.andou >= metros, `${r.nome} andou ${r.andou} de ${metros} m: parou em ${r.onde}`);
    assert.ok(r.fora < 5, `${r.nome} saiu do asfalto: ${r.fora} m do eixo em ${r.onde}`);
    assert.ok(r.noAr < 0.25, `${r.nome} decolou: ${r.noAr} s sem roda no chão`);
    assert.ok(r.parado < 1.5, `${r.nome} travou ${r.parado} s`);
  };
  /* as flores são sorteadas no game.js, fora das listas que o teste em Node lê */
  it('nenhuma planta desenhada nasce no asfalto nem dentro das paradas', async () => {
    const r = await h.play(() => {
      const G = window.QA.G, MP = window.QA.MP, T = MP.THREE, E = G.Estrada, M = new T.Matrix4(), p = new T.Vector3(), q = new T.Quaternion(), e = new T.Vector3();
      // seguem o jogador, não o mapa
      const AMBIENTE = new Set(['borboletas', 'rainFx', 'snowFx']);
      const o = { vistas: 0, escondidas: 0, ruins: [] };
      MP.scene.updateMatrixWorld(true);
      MP.scene.traverse(m => {
        if (!m.isInstancedMesh || m.material === G.Grass.material || AMBIENTE.has(m.name) || m.name === 'olhosDeGato') return;
        for (let g = m; g; g = g.parent) if (!g.visible) return;   // os escombros esperam escondidos a destruição da cidade
        for (let i = 0; i < m.count; i++) {
          m.getMatrixAt(i, M); M.premultiply(m.matrixWorld).decompose(p, q, e);
          const k = E.em(p.x, p.z), dentro = (k && k.d < E.PISTA.MEIA) || E.naParada(p.x, p.z);
          if (!dentro) continue;
          // pela coluna da matriz: o decompose do three devolve escala 1 em matriz singular
          if (p.y < -50 || Math.hypot(M.elements[4], M.elements[5], M.elements[6]) < 0.001) { o.escondidas++; continue; }
          o.vistas++; if (o.ruins.length < 6) o.ruins.push([m.name || m.geometry.type, m.count, +p.x.toFixed(1), +p.z.toFixed(1)]);
        }
      });
      return o;
    });
    assert.equal(r.vistas, 0, `${r.vistas} plantas no asfalto: ${JSON.stringify(r.ruins)}`);
    assert.ok(r.escondidas > 0, 'nenhuma planta caiu na estrada: o caso não mede nada');
  });

  it('o esportivo dá a volta inteira', async () => {
    const L = await h.play(() => Math.floor(window.QA.G.Estrada.comprimento));
    const r = await h.play(l => window.__dirigir('GT', 0, 20, l, 110), L);
    conferir(r, L);
  });
  it('o buggy sobe a serra saindo parado do ponto mais inclinado', async () => {
    const s = await h.play(() => {
      const P = window.QA.G.Estrada.circuito.pontos; let m = 0, k = 0;
      P.forEach((p, i) => { const b = P[(i + 1) % P.length]; if (b.y - p.y > m) { m = b.y - p.y; k = i; } });
      return P[k].s;
    });
    conferir(await h.play(x => window.__dirigir('BUGGY', 0, x - 15, 500, 70), s), 500);
  });
  it('o caminhão atravessa a ponte e os dois ramais ligam a cidade ao circuito', async () => {
    const s = await h.play(() => window.QA.G.Estrada.em(0, -490).s);
    conferir(await h.play(x => window.__dirigir('CAMINH', 0, x - 20, 180, 80), s), 180);
    for (const v of [1, 2]) {
      const L = await h.play(k => window.QA.G.Estrada.vias[k].comprimento, v);
      conferir(await h.play((k, l) => window.__dirigir('GT', k, 1, l - 14, 60), v, L), L - 14);
    }
  });
});
