/* ================================================================
   DIRIGIR EM VR: o olho no banco e a vista acompanhando a curva.

   O que havia, medido em sessão imersiva: no buggy e no esportivo o olho 15 a
   50 cm acima do teto, até 57 cm atrás do lugar a 119 km/h (um quadro de
   atraso) e DENTRO do assoalho com o carro no ar; e o carro virava 47° (o
   helicóptero 115°) com a vista parada, olhando para o lado.

   ÂNCORAS, nenhuma sai do módulo sob teste: a malha DESENHADA do veículo (raio
   para cima acha o teto dele; raios à frente acham o que tapa a estrada; o vidro
   do helicóptero) e a `matrixWorld` da câmera lida DEPOIS do render.  Porta 27905.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

const CARROS = ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR'];

describe('dentro do veículo em VR', { skip: !CHROME && 'Chrome não encontrado', timeout: 400000 }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 27905 });
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A, dev = window.__xrEmulado;
      await G.Car.ready;
      MP.player.invulnUntil = 1e9;
      const graus = r => r * 180 / Math.PI, volta = a => Math.atan2(Math.sin(a), Math.cos(a));
      const grupo = n => (n === 'HELI' ? G.Heli.group : G.Car.vehicles.find(v => v.cfg.name === n).group);
      let g = null, fita = null;
      const pouso = G.Heli.group.position.clone();
      const orig = MP.renderer.render.bind(MP.renderer), c = new T.Vector3(), d = new T.Vector3();
      MP.renderer.render = (s, cam) => {
        orig(s, cam);
        if (!fita || s !== MP.scene) return;
        c.setFromMatrixPosition(MP.camera.matrixWorld);
        const e = MP.camera.matrixWorld.elements, vista = Math.atan2(-e[8], -e[10]);   // rumo de −Z
        d.set(1, 0, 0).applyQuaternion(g.quaternion);
        const l = g.worldToLocal(c.clone()), r = G.XR.rig.rotation;
        fita.push({ x: l.x, y: l.y, z: l.z, vista, carro: Math.atan2(d.x, d.z), tomba: Math.abs(r.x) + Math.abs(r.z),
          rig: r.y, t: performance.now(), bateu: g !== G.Heli.group && G.Car.atual.eventos.batida > 0, vel: (g === G.Heli.group ? G.Heli.vel.length() : G.Car.speedKmh() / 3.6) });
      };
      window.__v = {
        grupo, graus, volta,
        gravar() { fita = []; }, parar() { const f = fita; fita = null; return f; },
        async entrar(n, cabeca = 1.6, giro = 0.7) {
          A.solta();
          dev.position.set(0, cabeca, 0);
          dev.quaternion.set(0, Math.sin(giro / 2), 0, Math.cos(giro / 2));   // o pescoço virado de propósito
          g = grupo(n);
          if (n === 'HELI') { g.position.copy(pouso); g.rotation.set(0, 0, 0); G.Heli.vel.set(0, 0, 0); }
          const v = g.position;
          MP.player.pos.set(v.x + 2.6, n === 'HELI' ? v.y + 0.5 : G.groundAt(v.x + 2.6, v.z, 999), v.z);
          MP.player.vel.set(0, 0, 0);
          await A.espera(700);
          G.tryToggleCar();
          await A.espera(700);
          return G.state.driving || G.state.flying;
        },
        async sair() { A.solta(); await A.espera(150); G.tryToggleCar(); await A.espera(500); },
        /* o que o olho vê do próprio veículo, por raio na malha desenhada */
        cabine() {
          g.updateWorldMatrix(true, true);
          const o = new T.Vector3().setFromMatrixPosition(MP.camera.matrixWorld), R = new T.Raycaster(), ms = [];
          R.layers.enableAll();      // dentro da sessão as peças moram na camada do lote (js/lotecena.js)
          g.traverse(m => { if (m.isMesh && m.visible && !m.material.transparent) ms.push(m); });
          const raio = (x, y, z) => {
            R.set(o, new T.Vector3(x, y, z).normalize().applyQuaternion(g.quaternion));
            const k = R.intersectObjects(ms, false).find(i => i.object.visible); return k ? k.distance : 99;
          };
          let livre = 0, n = 0;
          for (let a = -30; a <= 30; a += 5) for (let b = -5; b <= 5; b += 5) {
            const A1 = a * Math.PI / 180, B = b * Math.PI / 180; n++;
            if (raio(Math.cos(A1) * Math.cos(B), Math.sin(B), Math.sin(A1) * Math.cos(B)) > 4) livre++;
          }
          return { teto: raio(0, 1, 0), painel: raio(1, -0.55, 0), livre: livre / n };
        },
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  for (const nome of CARROS) {
    it(`${nome}: sentado sob o teto, de frente, vendo o painel e a estrada`, async () => {
      for (const altura of [1.65, 1.2]) {
        const r = await h.play(async (nome, altura) => {
          const v = window.__v;
          if (!await v.entrar(nome, altura)) return null;
          v.gravar(); await window.__A.espera(200);
          const f = v.parar().pop(), c = v.cabine();
          await v.sair();
          return { ...c, desvio: v.graus(v.volta(f.vista - f.carro)) };
        }, nome, altura);
        assert.ok(r, `não entrou no ${nome}`);
        assert.ok(r.teto > 0.12 && r.teto < 0.5, `cabeça a ${altura} m: o teto está a ${r.teto.toFixed(2)} m acima do olho`);
        assert.ok(r.painel < 1.2, `nada do carro à frente e abaixo do olho (${r.painel.toFixed(2)} m)`);
        assert.ok(r.livre > 0.7, `só ${(r.livre * 100).toFixed(0)} % da estrada aparece`);
        assert.ok(Math.abs(r.desvio) < 3, `sentou olhando ${r.desvio.toFixed(1)}° para fora da frente`);
      }
    });
  }

  for (const nome of [...CARROS, 'HELI']) {
    it(`${nome} andando e virando: o olho não sai do banco e a vista faz a curva`, async () => {
      const r = await h.play(async nome => {
        const v = window.__v, A = window.__A;
        if (!await v.entrar(nome)) return null;
        if (nome === 'HELI') { A.botao('right', 'a-button', 1); await A.espera(1500); A.botao('right', 'a-button', 0); }
        await A.espera(500);
        const cam = window.__MP.camera, refaz = cam.updateProjectionMatrix; let lentes = 0;
        cam.updateProjectionMatrix = function () { lentes++; return refaz.call(this); };
        v.gravar();
        A.stick('left', 0, -1); await A.espera(1100);
        A.stick('left', 0.8, -0.8); await A.espera(1500);
        const f = v.parar(); cam.updateProjectionMatrix = refaz;
        await v.sair();
        const faixa = k => Math.max(...f.map(q => q[k])) - Math.min(...f.map(q => q[k]));
        let curva = 0, sobra = 0, muro = -1e9, naPancada = 0;
        for (let i = 1; i < f.length; i++) curva += v.volta(f[i].carro - f[i - 1].carro);
        /* o esportivo acaba a curva de frente num muro, e a pancada o roda a 4,5 rad/s num
           quadro só; a vista tem teto (3,5) de propósito. Tem 150 ms para alcançar. */
        for (const q of f) {
          if (q.bateu) muro = q.t;
          const falta = Math.abs(v.volta(q.vista - q.carro));
          if (q.t - muro > 150) sobra = Math.max(sobra, falta); else naPancada = Math.max(naPancada, falta);
        }
        return { n: f.length, lentes, vel: Math.max(...f.map(q => q.vel)), dx: faixa('x'), dy: faixa('y'), dz: faixa('z'),
          curva: Math.abs(v.graus(curva)), sobra: v.graus(sobra), naPancada: v.graus(naPancada), tomba: Math.max(...f.map(q => q.tomba)) };
      }, nome);
      assert.ok(r && r.n > 30, `sonda cega: ${JSON.stringify(r)}`);
      console.log(`      ${nome}: ${(r.vel * 3.6).toFixed(0)} km/h, curva ${r.curva.toFixed(0)}°, vista fora da frente ${r.sobra.toFixed(2)}° (na pancada ${r.naPancada.toFixed(1)}°), olho andou ${(Math.hypot(r.dx, r.dy, r.dz) * 100).toFixed(1)} cm`);
      assert.ok(r.vel > 6, `o veículo não andou (${r.vel.toFixed(1)} m/s)`);
      assert.ok(Math.hypot(r.dx, r.dy, r.dz) < 0.03, `o olho andou ${JSON.stringify(r)} dentro do veículo`);
      assert.ok(r.naPancada < 25, `na pancada a vista ficou ${r.naPancada.toFixed(1)}° para trás`);
      assert.ok(r.sobra < 3, `a vista ficou ${r.sobra.toFixed(1)}° para trás da frente do veículo`);
      assert.equal(r.tomba, 0, 'o horizonte do jogador inclinou');
      if (nome !== 'HELI') assert.equal(r.lentes, 0, `acelerando de headset o campo de visão mudou ${r.lentes} vezes em ${r.n} quadros (cada uma refaz as sombras)`);
      if (nome === 'HELI' || nome === 'BUGGY') assert.ok(r.curva > 25, `a curva foi de ${r.curva.toFixed(0)}°: não prova nada`);
    });
  }

  it('o analógico é volante: meio curso vira pouco, a diagonal cheia vira e acelera tudo', async () => {
    const r = await h.play(async () => {
      const v = window.__v, A = window.__A, G = window.__game, saida = {};
      await v.entrar('ESPORTIVO GT');
      const carro = G.Car.vehicles.find(c => c.group === G.Car.group);
      const info = () => ({ esterco: carro.steerCur * (1 + G.Car.speedKmh() / 75) / carro.cfg.steer, forca: carro.vehicle.wheelInfos[2].engineForce / (carro.cfg.force * 0.5) });
      for (const [n, x, y] of [['meio', 0.5, 0], ['lado', 1, 0], ['ladoCaido', 0.98, 0.17], ['diagonal', 0.71, -0.71]]) {
        A.stick('left', x, y); await A.espera(900); saida[n] = info();
        A.solta(); await A.espera(900);
      }
      await v.sair();
      return saida;
    });
    const e = n => Math.abs(r[n].esterco);
    assert.ok(e('lado') > 0.9, `talo de lado: ${JSON.stringify(r)}`);
    assert.ok(e('meio') > 0.05 && e('meio') < 0.5, `meio curso virou ${(e('meio') * 100).toFixed(0)} % do esterço`);
    assert.ok(e('diagonal') > 0.9 && Math.abs(r.diagonal.forca) > 0.9, `diagonal: ${JSON.stringify(r.diagonal)}`);
    assert.ok(Math.abs(r.ladoCaido.forca) < 0.01, `virar de lado com o polegar caído deu ré: ${r.ladoCaido.forca}`);
  });

  it('debruçado para a esquerda, continua debruçado para a esquerda depois da curva', async () => {
    const r = await h.play(async () => {
      const v = window.__v, A = window.__A, dev = window.__xrEmulado, G = window.__game;
      if (!await v.entrar('HELI')) return null;
      A.botao('right', 'a-button', 1); await A.espera(1500); A.botao('right', 'a-button', 0);
      const olho = () => { v.gravar(); return A.espera(120).then(() => v.parar().pop()); };
      const a = await olho();
      // 0,3 m para a esquerda de quem está sentado: a direção sai da vista, em passos de gente
      const y = 0.7, dx = -Math.cos(y) * 0.3, dz = Math.sin(y) * 0.3;
      for (let i = 1; i <= 15; i++) { dev.position.set(dx * i / 15, 1.6, dz * i / 15); await A.espera(30); }
      await A.espera(150);
      const b = await olho();
      A.stick('left', 1, 0); await A.espera(1500); A.solta(); await A.espera(700);
      const c = await olho();
      await v.sair();
      const p = q => [q.x - a.x, q.z - a.z];
      return { b: p(b), c: p(c), curva: Math.abs(v.graus(v.volta(c.carro - b.carro))), voa: G.state.flying };
    });
    assert.ok(r && r.curva > 60, `sem curva o caso não mede: ${JSON.stringify(r)}`);
    assert.ok(Math.abs(r.b[1] + 0.3) < 0.03 && Math.abs(r.b[0]) < 0.03, `debruçar não foi 1:1 para a esquerda: ${r.b}`);
    assert.ok(Math.hypot(r.c[0] - r.b[0], r.c[1] - r.b[1]) < 0.03, `depois de ${r.curva.toFixed(0)}° o corpo foi parar em ${r.c}`);
  });

  it('FIXA não gira nada, EM PASSOS gira em degraus, e a escolha fica gravada', async () => {
    const r = await h.play(async () => {
      const v = window.__v, A = window.__A, G = window.__game, V = G.VistaVeiculo, saida = {};
      for (const m of ['fixa', 'passos']) {
        V.preferir(m);
        const antes = G.XR.rig.rotation.y;
        await v.entrar('HELI');
        v.gravar();
        A.botao('right', 'a-button', 1); await A.espera(900); A.botao('right', 'a-button', 0);
        A.stick('left', 1, 0); await A.espera(1700); A.solta(); await A.espera(300);
        const f = v.parar(); await v.sair();
        const saltos = [];
        for (let i = 1; i < f.length; i++) { const d = v.volta(f[i].rig - f[i - 1].rig); if (Math.abs(d) > 1e-4) saltos.push(v.graus(d)); }
        saida[m] = { antes, depois: G.XR.rig.rotation.y, saltos, curva: Math.abs(v.graus(v.volta(f[f.length - 1].carro - f[0].carro))) };
      }
      saida.gravado = JSON.parse(localStorage.getItem('callofai_vr')).vistaVeiculo;
      V.preferir('acompanha');
      return saida;
    });
    assert.ok(r.fixa.curva > 60 && r.passos.curva > 60, `sem curva o caso não mede: ${JSON.stringify(r)}`);
    assert.equal(r.fixa.saltos.length, 0, 'no modo FIXA a vista girou');
    assert.ok(Math.abs(r.fixa.antes - r.fixa.depois) < 1e-6, 'no modo FIXA entrar ou sair girou a vista');
    assert.ok(r.passos.saltos.length >= 1 && r.passos.saltos.every(s => Math.abs(Math.abs(s) - 45) < 0.1), `degraus: ${r.passos.saltos}`);
    assert.equal(r.gravado, 'passos');
  });

  it('quem desce devolve o carro como era: vidro no lugar e cabine guardada', async () => {
    const r = await h.play(async () => {
      const v = window.__v;
      const vista = (m, g) => { for (let n = m; n !== g; n = n.parent) if (!n.visible) return false; return true; };
      const foto = g => { const o = []; g.traverse(m => { if (m.isMesh) o.push([m.uuid, vista(m, g)]); }); return o; };
      const saida = {};
      for (const n of ['ESPORTIVO GT', 'CAMINHÃO MILITAR', 'HELI']) {
        await v.entrar(n); const dentro = foto(v.grupo(n));
        await v.sair(); const fora = foto(v.grupo(n));
        saida[n] = { some: dentro.filter(([u, s]) => !s && fora.find(f => f[0] === u)[1]).length,
          entra: dentro.filter(([u, s]) => s && !fora.find(f => f[0] === u)[1]).length };
      }
      return saida;
    });
    /* painel, volante, vidro aberto e velocímetro (4, 3 e 2), mais os ponteiros
       (2, 2 e 3); nos carros senta ainda o corpo do motorista: 8 peças (sem a cabeça, que é a do jogador).
       No esportivo a carroceria (pintura e resto: 2 malhas) sai inteira e entra com a coluna fina, mais os 2 espelhos */
    assert.deepEqual(r, { 'ESPORTIVO GT': { some: 2, entra: 17 }, 'CAMINHÃO MILITAR': { some: 1, entra: 13 }, 'HELI': { some: 0, entra: 5 } });
  });

  it('pilotando o helicóptero o gatilho não gasta bala às cegas; a pé, gasta', async () => {
    const r = await h.play(async () => {
      const v = window.__v, G = window.__game, A = window.__A, conta = async () => {
        const g = G.gun, antes = g.mag; A.botao('right', 'trigger', 1); await A.espera(700); A.botao('right', 'trigger', 0); await A.espera(200);
        return antes - g.mag;
      };
      await A.espera(300); const pe = await conta();
      await v.entrar('HELI'); const voando = G.state.flying, heli = await conta();
      await v.sair();
      return { pe, voando, heli };
    });
    console.log('      gatilho: ' + JSON.stringify(r));
    assert.ok(r.voando && r.pe > 0, `sonda cega: ${JSON.stringify(r)}`);
    assert.equal(r.heli, 0, `gastou ${r.heli} balas sem arma nem mira na tela`);
  });

  /* AS MÃOS. Âncora: a PALMA do controle emulado levada ao mundo pelo rig do quadro
     desenhado. A pose que o emulador aceita é a do raio de mira, e a palma (`gripSpace`,
     "the centroid of the user's fist", MDN) fica a 5,2 cm dela: `PALMA` é o deslocamento
     do Touch Plus na tabela do IWER, sem passar pelo jogo. Contra a mão desenhada (matriz
     de mundo da malha), lidas depois do render. A 60 km/h um quadro de defasagem entre as duas já são 23 cm. */
  it('com a mão no volante e o carro correndo, a mão desenhada está onde está o controle, e o carro vira', async () => {
    const r = await h.play(async () => {
      const v = window.__v, G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A, dev = window.__xrEmulado, V = G.VistaVeiculo;
      if (!await v.entrar('BUGGY')) return null;
      const carro = G.Car.atual, c = V.motoristas.de(carro), M = new T.Matrix4(), p = new T.Vector3();
      const PALMA = { left: [-0.00398, -0.01586, 0.04964], right: [0.00398, -0.01586, 0.04964] };
      const palma = (m, out) => out.fromArray(PALMA[m]).applyQuaternion(dev.controllers[m].quaternion);
      const mao = (m, ang, grip) => {     // leva a palma ao aro, no espaço do rig
        M.copy(G.XR.rig.matrixWorld).invert().multiply(carro.group.matrixWorld).multiply(c.aroM);
        p.set(Math.cos(ang) * c.aro.r, Math.sin(ang) * c.aro.r, 0).applyMatrix4(M);
        p.sub(palma(m, new T.Vector3())); dev.controllers[m].position.set(p.x, p.y, p.z); A.botao(m, 'squeeze', grip);
      };
      A.botao('right', 'trigger', 1); await A.espera(2600);
      mao('left', Math.PI, 0); mao('right', 0, 0); await A.espera(200);
      mao('left', Math.PI, 1); mao('right', 0, 1); await A.espera(150);
      const seguro = V.volante.seguro, rumo = () => { const d = new T.Vector3(1, 0, 0).applyQuaternion(carro.group.quaternion); return Math.atan2(-d.z, d.x); };
      const orig = MP.renderer.render, parada = [], junto = [], w = new T.Vector3(), q = new T.Vector3();
      const a0 = rumo();
      let kmh = 0, erros = parada;
      MP.renderer.render = (s, cam) => {
        orig.call(MP.renderer, s, cam);
        if (s !== MP.scene) return;
        kmh = Math.max(kmh, G.Car.speedKmh());
        c.lados.forEach((L, i) => {
          w.setFromMatrixPosition(L.mao.matrixWorld);
          palma(i ? 'right' : 'left', q).add(dev.controllers[i ? 'right' : 'left'].position).applyMatrix4(G.XR.rig.matrixWorld);
          erros.push(w.distanceTo(q));
        });
      };
      for (let k = 0; k <= 30; k++) { mao('left', Math.PI + k * 0.03, 1); mao('right', k * 0.03, 1); await A.espera(30); }
      const giro = V.volante.giro;
      await A.espera(500);                                  // a mão PARADA no ar, o carro arfando: é o que o jogador vive
      erros = junto;                                        // extra: a mão que acompanha o aro com os olhos
      for (const t = performance.now(); performance.now() - t < 500;) { mao('left', Math.PI + 0.9, 1); mao('right', 0.9, 1); await A.espera(16); }
      MP.renderer.render = orig;
      const virou = v.volta(rumo() - a0) * 57.3;
      for (const m of ['left', 'right']) A.botao(m, 'squeeze', 0);
      A.botao('right', 'trigger', 0); await A.espera(400);
      const solto = V.volante.seguro;
      await v.sair();
      const pc = (l, k) => l.sort((x, y) => x - y)[Math.floor(l.length * k)];
      return { seguro, solto, giro, virou, kmh, n: parada.length, meio: pc(parada, 0.5), p90: pc(parada, 0.9), junto: pc(junto, 0.9) };
    });
    console.log('      mãos no volante: ' + JSON.stringify(r));
    assert.ok(r && r.n > 40, `sonda cega: ${JSON.stringify(r)}`);
    assert.ok(r.seguro && !r.solto, 'o grip não segurou ou não soltou o aro');
    assert.ok(r.kmh > 30, `só ${r.kmh.toFixed(0)} km/h no gatilho`);
    assert.ok(r.giro > 0.75 && r.giro < 1.05, `a mão andou 0,90 rad e o aro ${r.giro.toFixed(2)}`);
    assert.ok(r.virou > 10, `o carro virou ${r.virou.toFixed(0)}° (positivo = esquerda)`);
    assert.ok(r.p90 < 0.045, `mão desenhada a ${(r.p90 * 100).toFixed(1)} cm do controle a ${r.kmh.toFixed(0)} km/h`);
    assert.ok(r.junto < 0.045, `acompanhando o aro, a mão desenhada ficou a ${(r.junto * 100).toFixed(1)} cm do controle`);
  });
});
