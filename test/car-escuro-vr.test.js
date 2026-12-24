/* ================================================================
   DIRIGINDO DE HEADSET, QUANTO TEMPO A TELA FICA PRETA.

   Desde que o carro DESLIZA no guarda-corpo em vez de parar, quem raspa continua a
   80 km/h, e uma piscada por toque é dirigir às cegas. Raspar não escurece; pancada de
   frente pisca uma vez, até 0,15 s, e não repete enquanto o carro está encostado.

   ÂNCORA: a opacidade é lida no uniforme da malha que cobre a vista, DEPOIS do render
   (pega a piscada e a cortina de parede, venha de quem vier), na pista e no guarda-corpo
   do jogo. O toque é o dos contatos do cannon-es, não o evento que decide a piscada.
   Porta 27960.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

const CASOS = {
  raspa: 'chega na barra a 22° e segue de mão virada contra ela por 3 s',
  serra: 'chega a 22° e fica encostando e soltando por 3 s',
  frente: 'de frente na barra a 58 km/h, acelerando por 3 s',
};

describe('a tela preta de quem dirige em VR', { skip: !CHROME && 'Chrome não encontrado', timeout: 280000 }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 27960 });
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A, dev = window.__xrEmulado, E = G.Estrada, C = E.circuito;
      await G.Car.ready; MP.player.invulnUntil = 1e9;
      // o maior trecho reto com guarda-corpo dos dois
      const M = await import('/js/paradas.js'), por = [new Set(), new Set()];
      for (const c of M.moveisDe(E, G.heightAt).corpos) { const q = E.em(c.x, c.z); if (q && q.via === 0) por[q.lado > 0 ? 1 : 0].add(Math.round(q.s / 6) * 6); }
      let guarda = null;
      for (const i of [0, 1]) for (const s of por[i]) {
        let n = 0; while (por[i].has(s + n * 6)) n++;
        const k = Math.max(...[0, 30, 60, 90].map(d => Math.abs(E.pontoEm(s + d, C).curva)));
        if (n >= 14 && (!guarda || k < guarda.k)) guarda = { s, lado: i ? 1 : -1, k, n };
      }
      const conf = G.XR.conforto, desenha = MP.renderer.render.bind(MP.renderer); let quadro = null;
      MP.renderer.render = (s, cam) => { desenha(s, cam); if (s === MP.scene && quadro) quadro(); };
      window.__esc = async (nome, caso) => {
        const v = G.Car.vehicles.find(c => c.cfg.name === nome), b = v.chassisBody, g = v.group, VV = G.VistaVeiculo;
        const p = E.pontoEm(guarda.s + 8, C), lado = [-1, 1].find(k => E.em(p.x - p.tz * k * 2, p.z + p.tx * k * 2).lado * guarda.lado > 0);
        const nx = -p.tz * lado, nz = p.tx * lado;                      // da pista para a barra
        const poe = (rx, rz, fora, kmh) => {
          b.position.set(p.x + nx * fora, p.y + 0.8, p.z + nz * fora);
          b.quaternion.setFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.atan2(-rz, rx));
          b.velocity.set(rx * kmh / 3.6, 0, rz * kmh / 3.6); b.angularVelocity.setZero(); b.wakeUp();
        };
        A.solta(); dev.position.set(0, 1.6, 0); dev.quaternion.set(-0.06, 0, 0, 0.998);
        for (const [m, l] of [['left', -1], ['right', 1]]) dev.controllers[m].position.set(l * 0.2, 1, -0.2);
        poe(p.tx, p.tz, 0, 0); await A.espera(700);
        MP.player.pos.set(b.position.x + nx * 2.4, b.position.y + 0.3, b.position.z + nz * 2.4); MP.player.vel.set(0, 0, 0);
        await A.espera(400); G.tryToggleCar(); await A.espera(1500);
        if (!G.state.driving || G.Car.group !== g) return null;
        const c = VV.motoristas.de(v), fixo = new T.Matrix4(), w = new T.Vector3();
        const mao = (m, a) => { w.set(Math.cos(a) * c.aro.r, Math.sin(a) * c.aro.r, 0).applyMatrix4(fixo); dev.controllers[m].position.set(w.x, w.y, w.z); };
        const maos = a => { mao('left', Math.PI + a); mao('right', a); };
        fixo.copy(G.XR.rig.matrixWorld).invert().multiply(g.matrixWorld).multiply(c.aroM); maos(0);
        await A.espera(200); A.botao('left', 'squeeze', 1); A.botao('right', 'squeeze', 1); await A.espera(250);
        const seguro = VV.volante.seguro, fita = [];
        if (caso === 'frente') poe(nx, nz, -3, 58); else poe(p.tx * 0.927 + nx * 0.375, p.tz * 0.927 + nz * 0.375, 0, { BUGGY: 70, 'ESPORTIVO GT': 95 }[nome] || 75);
        A.botao('right', 'trigger', 1);
        await A.espera(60);
        const t0 = performance.now(); let toque = 0, giro = 0, antes = t0, livre = 0;
        await new Promise(fim => {
          quadro = () => {
            const t = performance.now(), dt = (t - antes) / 1000; if (dt < 0.002) return; antes = t;
            const m = conf.malha, u = m && m.material.uniforms, escuro = m && m.visible && m.parent ? Math.max(u.escuro.value, u.parede.value) : 0;
            const toca = b.world.contacts.some(k => (k.bi === b || k.bj === b) && Math.abs(k.ni.y) <= 0.7);
            if (toca && !toque) toque = t;
            livre = toca ? 0 : livre + dt;
            if (toque) fita.push({ t: t - toque, dt, escuro, toca, kmh: Math.hypot(b.velocity.x, b.velocity.z) * 3.6 });
            if (caso !== 'frente') {
              const quer = -lado * (caso === 'raspa' || !toque || (t - toque) % 700 > 350 ? 0.8 : -0.8);
              giro += Math.max(-dt * 4.5, Math.min(dt * 4.5, quer - giro)); maos(giro);
            }
            if (toque && t - toque > 3000 || t - t0 > 9000) { quadro = null; fim(); }
          };
        });
        A.solta(); for (const m of ['left', 'right']) A.botao(m, 'squeeze', 0);
        b.velocity.setZero(); poe(p.tx, p.tz, 0, 0); await A.espera(300); G.tryToggleCar(); await A.espera(500);
        if (G.state.driving) return null;
        // sai do caminho: o próximo carro nasce neste ponto
        const o = E.pontoEm(guarda.s - 60 - 12 * G.Car.vehicles.indexOf(v), C); b.position.set(o.x, o.y + 0.8, o.z); b.velocity.setZero(); b.wakeUp();
        const E2 = []; let ini = null, cego = 0, toques = 0, ant = false;
        for (const q of fita) {
          if (q.escuro > 0.5) { ini ??= q.t; cego += q.dt; } else if (ini !== null) { E2.push(q.t - ini); ini = null; }
          if (q.toca && !ant) toques++; ant = q.toca;
        }
        if (ini !== null) E2.push(3000 - ini);
        return { seguro, n: fita.length, toques, encostado: fita.filter(q => q.toca).length / fita.length, escuros: E2.map(Math.round), cego: cego / 3, quadro: Math.max(...fita.map(q => q.dt)) * 1000,
          pico: Math.max(...fita.map(q => q.escuro)), kmh0: fita[0]?.kmh, kmh: fita.at(-1)?.kmh };
      };
    });
  });
  after(async () => { await h?.close(); });

  for (const caso of Object.keys(CASOS)) it(CASOS[caso], async () => {
    const tudo = [];
    for (const nome of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR']) {
      const r = await h.play((n, c) => window.__esc(n, c), nome, caso); tudo.push([nome, r]);
      console.log(`      ${nome}: ` + (r ? `${r.n} quadros, ${r.toques} toques, encostado ${(r.encostado * 100).toFixed(0)} %, ${r.kmh0?.toFixed(0)} → ${r.kmh?.toFixed(0)} km/h; escuros [${r.escuros}] ms, cego ${(r.cego * 100).toFixed(1)} % dos 3 s, pico ${r.pico.toFixed(2)}` : 'não entrou'));
    }
    for (const [nome, r] of tudo) {
      assert.ok(r && r.seguro && r.n > 15 && r.toques > 0, `${nome}: sonda cega ${JSON.stringify(r)}`);
      if (caso === 'frente') {
        assert.equal(r.escuros.length, 1, `${nome}: a pancada de frente piscou ${r.escuros.length} vezes`);
        // a máquina carregada desenha de 50 em 50 ms: a duração só se lê com um quadro de erro
        assert.ok(r.escuros[0] <= 150 + r.quadro, `${nome}: ficou preto por ${r.escuros[0]} ms, com quadros de até ${r.quadro.toFixed(0)}`);
      } else assert.equal(r.pico, 0, `${nome} raspando a ${r.kmh0.toFixed(0)} km/h: escuros de [${r.escuros}] ms, cego ${(r.cego * 100).toFixed(1)} % do tempo`);
    }
  });
});
