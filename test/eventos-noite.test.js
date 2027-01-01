/* ================================================================
   OS EVENTOS DA PISTA DE NOITE (js/eventosdesenho.js, as lanternas).
   Feitos para serem vistos a 100 m de dia, de noite ninguém tinha medido: dirigindo até eles
   (o carro posto na faixa a cada quadro; o resto é o jogo), o caminhão da carga em fuga, visto
   por trás, só se distinguia da pista escura a 28–55 m (de dia, 120), porque a lataria escura não
   tinha nada aceso e o facho do farol só clareia o chão. A lanterna desenhada tem 10 cm: menos de
   um pixel a 100 m. A régua de "se distingue" é a TELA: o mesmo quadro desenhado com e sem o evento,
   e conta o que mudou (20 pixels com 16 de diferença, ou 2 com 64: um ponto aceso).
   A distância cobrada é a do projeto, 110 m (BLOQUEIO.VE_DE): a que o esportivo precisa a 118 km/h
   para sair 3,8 m de lado, com 1 s de reação, é 73 m; para parar, 92 (medidos na física do jogo).
   E nada disso pode compilar programa no meio da partida, nem acender de dia.
   Cada lanterna também se mede sozinha (pixels que ela acende, e a cor): a carga em fuga mostra as duas vermelhas, o bloqueio
   as duas de obra, e nenhuma atravessa uma parede 5 m antes do evento. VERMELHOS: `MIN: 1`; o rumo trocado; sem as luzes do
   cavalete; o recuo fixo na fundura (a 110 m valia 30 m: a lanterna aparecia através de morro e de casa).
   Medido (tier baixo, 1280 × 720, 80 km/h, a 110 m): a fuga de noite limpa dá 18 pixels com 16 e 10 com 64; com
   chuva, 11 e 10. Sem as lanternas (`o.visible` sempre falso), 11 e 0, e 1 e 0: vermelho. O bloqueio e o comboio já
   se distinguiam no monitor pela silhueta dos caminhões contra o céu (139/37 e 67/40 com elas; ficam verdes sem elas):
   guardam o quadro, e o celular é onde elas fizeram diferença (ver o commit). As lanternas postas na cena só
   quando o evento acende: `lanternas` compilado com o evento na tela, vermelho. Acesas ao meio-dia: vermelho.
   Porta do sistema (port: 0).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

const DISTANCIA = 110;

describe('os eventos da pista à noite', { skip: !CHROME && 'Chrome não encontrado', timeout: 420000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 0, online: false, viewport: { width: 1280, height: 720 } });
    await h.page.waitForFunction('window.__game && window.__game.EventosVista && window.__game.EventosVista.pronto', { timeout: 120000 });
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, P = MP.player, E = G.Estrada, T = MP.THREE; await G.Car.ready;
      MP.renderer.setAnimationLoop(null); P.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null; G.Passos.calar(1e9);
      /* o aquecimento do menu acaba antes de medir: é ele que compila o que o evento desenha */
      for (const t = performance.now(); (!G.prewarm.stats.runs || G.prewarm.stats.queued) && performance.now() - t < 60000;) { window.QA.tick(1); await new Promise(ok => setTimeout(ok, 30)); }
      const semRender = MP.composer.render; delete MP.composer.render; const comRender = MP.composer.render; MP.composer.render = semRender;
      const v = G.Car.vehicles.find(q => q.cfg.name === 'ESPORTIVO GT' && !q.destruido), b = v.chassisBody, Y = new T.Vector3(0, 1, 0), gl = MP.renderer.getContext();
      const poe = (s, dir, vel) => { const q = E.pontoEm(s), tx = q.tx * dir, tz = q.tz * dir, x = q.x - tz * 1.9, z = q.z + tx * 1.9;
        b.position.set(x, G.heightAt(x, z) + 0.9, z); b.velocity.set(tx * vel, 0, tz * vel); b.angularVelocity.setZero(); b.quaternion.setFromAxisAngle(Y, Math.atan2(-tz, tx)); b.wakeUp(); };
      const ler = () => { const w = gl.drawingBufferWidth, hh = gl.drawingBufferHeight, a = new Uint8Array(w * hh * 4); MP.composer.render = comRender; MP.composer.render(); MP.composer.render = semRender; gl.readPixels(0, 0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
      const V = G.EventosVista, lum = (a, i) => a[i] * 0.2126 + a[i + 1] * 0.7152 + a[i + 2] * 0.0722;
      /* o que muda na tela quando o evento some: tudo o que ele desenha, com a gente dele */
      const quadro = ev => {
        const A = ler(), A2 = ler(), malhas = [...V.malhas, ...(V.lanternas ? [V.lanternas] : [])], antes = malhas.map(m => m.visible), gente = (ev.gente || []).filter(e => e.group);
        malhas.forEach(m => { m.visible = false; }); const gv = gente.map(e => e.group.visible); gente.forEach(e => { e.group.visible = false; });
        const B = ler();
        malhas.forEach((m, i) => { m.visible = antes[i]; }); gente.forEach((e, i) => { e.group.visible = gv[i]; });
        let n16 = 0, n64 = 0;
        for (let k = 0; k < A.length; k += 4) {
          if (Math.max(Math.abs(A[k] - A2[k]), Math.abs(A[k + 1] - A2[k + 1]), Math.abs(A[k + 2] - A2[k + 2])) >= 4) continue;   // o que muda sozinho entre dois desenhos
          const dc = Math.max(Math.abs(A[k] - B[k]), Math.abs(A[k + 1] - B[k + 1]), Math.abs(A[k + 2] - B[k + 2]));
          if (Math.abs(lum(A, k) - lum(B, k)) >= 16 || dc >= 24) n16++;
          if (dc >= 64) n64++;
        }
        return { n16, n64 };
      };
      /* cada lanterna sozinha: quantos pixels ela acende e de que cor; e quantos sobram, somadas, com uma parede preta 5 m antes do evento */
      const lanternas = alvo => {
        const L = V.lanternas; if (!L || !L.visible) return { cada: [], atras: 0 };
        const g = L.geometry, n = g.drawRange.count, olho = MP.camera.position, soma = (A, B) => { const s = { px: 0, r: 0, g: 0, b: 0 }; for (let k = 0; k < A.length; k += 4) { const d = [0, 1, 2].map(c => A[k + c] - B[k + c]); if (Math.max(...d) >= 24) { s.px++; s.r += d[0]; s.g += d[1]; s.b += d[2]; } } return s; };
        L.visible = false; const sem = ler(); L.visible = true;
        const cada = Array.from({ length: n }, (_, i) => { g.setDrawRange(i, 1); return soma(ler(), sem); }); g.setDrawRange(0, n);
        const muro = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshBasicMaterial({ color: 0, side: T.DoubleSide, fog: false })), d = Math.hypot(alvo.x - olho.x, alvo.z - olho.z), k = (d - 5) / d;
        muro.position.set(olho.x + (alvo.x - olho.x) * k, olho.y, olho.z + (alvo.z - olho.z) * k); muro.lookAt(olho); MP.scene.add(muro); muro.updateMatrixWorld(true);
        const com = ler(); L.visible = false; const atras = soma(com, ler()).px; L.visible = true; MP.scene.remove(muro);
        return { cada, atras };
      };
      /* dirige a `kmh` em `clima` à hora `tod`, começa `tipo` e desenha quando o evento fica a `marca` m à frente */
      window.__N = async (tipo, tod, clima, kmh, marca) => {
        const vel = kmh / 3.6, amb = () => { G.Env.tod = tod; G.Env.weather = clima; };
        if (G.Eventos.atual) G.Eventos.recomecar();
        for (const e of G.Enemies.list) if (!e.plan && e.respawn) e.respawn();
        let s = 300; const dir = 1;
        poe(s, dir, 0); for (let i = 0; i < 40; i++) { amb(); window.QA.tick(1); }
        if (!G.state.driving) { P.pos.set(b.position.x + 2.2, b.position.y, b.position.z); G.tryToggleCar(); window.QA.tick(10); }
        const passo = () => { amb(); s += dir * vel / 60; poe(s, dir, vel); window.QA.tick(1); };
        for (let i = 0; i < 240; i++) passo();
        let ev = null;
        for (let i = 0; i < 1800 && !ev; i++) { passo(); ev = G.Eventos.comecar(tipo); }
        if (!ev) return { erro: `${tipo} não começou` };
        const C = G.Eventos.cena;
        ler();                                   // o primeiro desenho com o pós de verdade compila o pós, que o harness não desenha
        const programas = new Set(MP.renderer.info.programs);
        const alvo = () => {
          if (tipo === 'bloqueio') return { x: ev.cx, z: ev.cz };
          let m = null, d = Infinity; for (const c of C.carros) if (c.on) { const e = Math.hypot(c.position.x - P.pos.x, c.position.z - P.pos.z); if (e < d) { d = e; m = c; } }
          return m && m.position;
        };
        for (let i = 0; i < 60 * 60; i++) {
          passo();
          if (!G.Eventos.atual) return { erro: `${tipo} acabou antes` };
          const a = alvo(); if (!a) continue;
          const f = G.Eventos.volante, n = Math.hypot(f.vx, f.vz) || 1, u = ((a.x - P.pos.x) * f.vx + (a.z - P.pos.z) * f.vz) / n;
          if (u <= marca) {
            const r = { tipo, u: +u.toFixed(1), ...quadro(ev), acesas: !!(V.lanternas && V.lanternas.visible), novos: MP.renderer.info.programs.filter(q => !programas.has(q)).map(q => q.name) };
            r.luzes = lanternas(a); G.Eventos.recomecar();
            return r;
          }
        }
        return { erro: `${tipo} não chegou a ${marca} m` };
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  const visto = r => r.n16 >= 20 || r.n64 >= 2;
  for (const [tipo, clima] of [['fuga', 'limpo'], ['fuga', 'chuva'], ['bloqueio', 'limpo'], ['comboio', 'limpo']]) {
    it(`${tipo}, de noite ${clima === 'limpo' ? 'limpa' : 'com chuva'}: a ${DISTANCIA} m ele se distingue na tela, sem compilar nada`, async t => {
      const r = await h.play((tipo, clima, m) => window.__N(tipo, 0, clima, 80, m), tipo, clima, DISTANCIA);
      assert.ok(!r.erro, r.erro);
      t.diagnostic(`a ${r.u} m: ${r.n16} pixels com 16, ${r.n64} com 64`);
      assert.ok(visto(r), `${tipo} a ${r.u} m de noite: ${r.n16} pixels com 16 de diferença e ${r.n64} com 64 (pede 20, ou 2 acesos)`);
      const vivas = r.luzes.cada.filter(l => l.px), vermelhas = vivas.filter(l => l.r > 2 * l.g), obra = vivas.filter(l => l.g > 2 * l.b && l.r <= 2 * l.g);
      t.diagnostic(`lanternas: ${vivas.map(l => `${l.px} px (${l.r} ${l.g} ${l.b})`).join(', ')}; atrás da parede ${r.luzes.atras}`);
      if (tipo === 'fuga') assert.ok(vivas.length === 2 && vermelhas.length === 2, `quem persegue vê as duas de trás, vermelhas: ${JSON.stringify(vivas)}`);
      if (tipo === 'bloqueio') assert.equal(obra.length, 2, `as duas luzes do cavalete: ${JSON.stringify(vivas)}`);
      const inteiras = { fuga: vermelhas, bloqueio: obra, comboio: vivas }[tipo].filter(l => l.px >= 4);   // no comboio, um caminhão tapa parte do outro
      assert.ok(inteiras.length >= 2, `lanterna pequena demais (o piso em pixel não valeu): ${JSON.stringify(vivas)}`);
      assert.equal(r.luzes.atras, 0, 'a lanterna aparece através da parede');
      assert.deepEqual(r.novos, [], `programa(s) compilado(s) com o evento na tela: ${r.novos.join(', ')}`);
    });
  }

  it('o comboio parado na faixa, de noite: os três caminhões inteiros acesos, lanternas e pisca-alerta', async t => {
    const r = await h.play(() => {
      const G = window.__game, P = window.__MP.player;
      if (G.Eventos.atual) G.Eventos.recomecar();
      if (G.state.driving) G.tryToggleCar();
      const q = G.Estrada.pontoEm(300); P.pos.set(q.x - q.tz * 7, window.__MP.groundAt(q.x - q.tz * 7, q.z + q.tx * 7, 999), q.z + q.tx * 7); P.vel.set(0, 0, 0);   // a pé, na beira da pista
      let ev = null; for (let i = 0; i < 1800 && !ev; i++) { G.Env.tod = 0; window.QA.tick(1); ev = G.Eventos.comecar('comboio'); }
      if (!ev) return { erro: 'não começou' };
      const C = G.Eventos.cena.carros, L = window.__MP.scene.getObjectByName('evento-lanternas'), conta = () => { const n = L.geometry.drawRange.count, q = L.geometry.attributes.position.array, por = [0, 0, 0]; for (let i = 0; i < n; i++) { let m = 0, d = 1e9; C.forEach((c, k) => { const e = Math.hypot(c.position.x - q[i * 3], c.position.z - q[i * 3 + 2]); if (e < d) { d = e; m = k; } }); por[m]++; } return por; };
      let andando = null, parado = [0, 0, 0];
      for (let i = 0; i < 60 * 120 && !(parado[0] + parado[1] + parado[2] >= 24); i++) {
        G.Env.tod = 0; P.health = 100; window.QA.tick(1); if (!G.Eventos.atual || ev.fim) return { erro: `acabou antes: ${ev.fim}`, andando, parado };
        if (ev.v > 2) andando = conta(); else if (C.every(c => c.alerta)) { const k = conta(); if (k.reduce((a, b) => a + b) > parado.reduce((a, b) => a + b)) parado = k; }
      }
      G.Eventos.recomecar(); return { andando, parado };
    });
    t.diagnostic(JSON.stringify(r)); assert.ok(!r.erro, JSON.stringify(r));
    assert.deepEqual(r.andando, [4, 4, 4], 'andando: o farol e a lanterna de cada um'); assert.deepEqual(r.parado, [8, 8, 8], 'parado: mais as quatro setas de cada um');
  });

  it('de dia as lanternas não se acendem', async () => {
    const r = await h.play(m => window.__N('fuga', 0.5, 'limpo', 80, m), DISTANCIA);
    assert.ok(!r.erro, r.erro);
    assert.equal(r.acesas, false, 'lanternas do evento desenhadas ao meio-dia');
  });
});
