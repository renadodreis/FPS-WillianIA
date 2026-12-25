/* ================================================================
   QA — A BALA VAI PARA ONDE A CRUZ MOSTRAVA.

   O dono: "quando mira a bala não acerta os adversários". Dois defeitos, os
   dois só visíveis com a mão ou a cabeça VIVAS (test/xr-mira-olho.test.js mede
   com tudo parado e dava 0,000 m):

   1. o tiro saía de uma pose que nunca foi desenhada: o punho deste quadro com
      a arma do quadro passado. O tremor que a firmeza tira voltava inteiro no
      instante do disparo.
   2. a cruz da luneta era pintada no tubo: com o olho 5 mm fora do centro ela
      cobria um ponto a 1° (87 cm a 50 m) de onde a bala caía.

   As âncoras são a pose com que a arma foi DESENHADA no último quadro antes do
   tiro, e os PIXELS da cruz. Nenhuma delas é a linha que o tiro lê.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');
const { instalarMaos } = require('./helpers/maosxr');

describe('a cruz e a bala na mesma reta', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 28432, online: false });
    await h.play(instalarMaos);
    await new Promise(r => setTimeout(r, 1500));
  });
  after(async () => { if (h) await h.close(); });

  it('com a mão tremendo, o tiro sai pela arma que estava na tela', async () => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, V = window.__V, out = [];
      MP.player.invulnUntil = 1e12;
      let treme = false, base = null;
      const ctrl = window.__xrEmulado.controllers.right.quaternion;
      const id = setInterval(() => {
        if (!treme) return;
        const t = performance.now() / 1000, g = (f, k) => 0.24 * 1.25 * Math.sin(6.283 * f * t + k) * Math.PI / 180;   // 0,24° em média
        const q = base.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(g(7.4, 0), g(9.1, 2), 0, 'YXZ')));
        ctrl.set(q.x, q.y, q.z, q.w);
      }, 3);
      // o eixo da arma em cada quadro DESENHADO, com a munição daquele quadro
      const rd = MP.renderer, d0 = rd.render; let quadro = null, antes = null, quadros = 0;
      rd.render = function (...a) {
        const z = d0.apply(this, a);
        if (a[0] === MP.scene) { quadros++; quadro = { d: new T.Vector3(0, 0, -1).transformDirection(G.gun.group.matrixWorld), mag: G.gun.mag }; if (antes === null || quadro.mag === antes.mag) antes = quadro; }
        return z;
      };
      for (const i of [2, 6, 0]) {
        await V.descanso(); const nome = await V.arma(i);
        base = new T.Quaternion(ctrl.x, ctrl.y, ctrl.z, ctrl.w); treme = true;
        window.__A.botao('right', 'squeeze', 1); await V.esp(800);
        const e = [], cru = [];
        for (let n = 0; n < 10; n++) {
          const g = G.gun; g.mag = g.magSize; g.reloading = false; await V.esp(Math.max(350, 60000 / g.rpm + 50));   // aperto antes da hora não sai (a DMR leva 400 ms entre tiros)
          antes = null; await V.quadros(2); const m0 = g.mag, q0 = antes;
          window.__A.botao('right', 'trigger', 1);
          for (const ate = quadros + 25; quadros < ate && g.mag === m0;) await V.esp(2);
          window.__A.botao('right', 'trigger', 0);
          if (g.mag === m0 || !q0) continue;
          e.push(antes.d.angleTo(new T.Vector3(...G.miraDoTiro().direcao)) * 57.3);
          cru.push(antes.d.angleTo(q0.d) * 57.3);
        }
        treme = false; window.__A.botao('right', 'squeeze', 0); await V.esp(200);
        const med = l => l.reduce((s, x) => s + x, 0) / l.length;
        out.push({ nome, n: e.length, erro: med(e), pior: Math.max(...e) });
      }
      clearInterval(id); rd.render = d0;
      return out;
    });
    for (const a of r) console.log(`      ${a.nome.padEnd(22)} ${a.n} tiros · tela × bala ${a.erro.toFixed(3)}° em média, ${a.pior.toFixed(3)}° no pior`);
    for (const a of r) {
      assert.ok(a.n >= 9, `${a.nome}: só ${a.n} tiros saíram`);
      assert.ok(a.pior < 0.03, `${a.nome}: a bala saiu a ${a.pior.toFixed(2)}° da arma desenhada`);
    }
  });

  it('com o olho fora do centro da luneta, a cruz continua no ponto de impacto', async () => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, V = window.__V, rd = MP.renderer, out = [];
      const N = 768, rt = new T.WebGLRenderTarget(N, N), px = new Uint8Array(N * N * 4), FOV = 14;
      const cam = new T.PerspectiveCamera(FOV, 1, 0.05, 10);
      for (const i of [2, 6]) {
        await V.descanso(); const nome = await V.arma(i);
        window.__A.botao('right', 'squeeze', 1); await V.esp(900);
        for (const colima of [true, false]) for (const fora of [[0, 0], [0.005, 0], [0, -0.005], [0.008, 0.006]]) {
          const g = G.gun, s = G.WeaponRig.activeSight(g);
          G.WeaponRig.colimar(colima);
          g.group.updateWorldMatrix(true, true);
          // o olho a 20 cm da ocular, `fora` do eixo, olhando paralelo ao cano
          cam.position.set(s.eye[0] + fora[0], s.eye[1] + fora[1], s.eye[2] + 0.2).applyMatrix4(g.group.matrixWorld);
          g.group.getWorldQuaternion(cam.quaternion); cam.updateMatrixWorld(true);
          const fios = []; g.group.traverse(o => { if (o.isMesh && o.userData.sightGlass && o.parent.visible) fios.push(o); });
          const so = new T.Scene(); so.background = new T.Color(1, 1, 1);
          const copias = fios.map(o => { const m = new T.Mesh(o.geometry, o.material); m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); so.add(m); return m; });
          const xr = rd.xr.enabled, alvo = rd.getRenderTarget(), op = copias.map(m => m.material.opacity);
          rd.xr.enabled = false; copias.forEach(m => { m.material.opacity = 1; });
          rd.setRenderTarget(rt); rd.clear(); rd.render(so, cam); rd.readRenderTargetPixels(rt, 0, 0, N, N, px);
          rd.setRenderTarget(alvo); rd.xr.enabled = xr; copias.forEach((m, k) => { m.material.opacity = op[k]; });
          // a coluna e a linha mais escuras são os dois fios
          const col = new Array(N).fill(0), lin = new Array(N).fill(0); let escuros = 0;
          for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (px[(y * N + x) * 4] < 128) { col[x]++; lin[y]++; escuros++; }
          const pico = l => { const m = Math.max(...l), k = l.map((v, j) => (v > m * 0.8 ? j : -1)).filter(j => j >= 0); return k.reduce((a, b) => a + b, 0) / k.length + 0.5; };
          const grau = p => Math.atan((p - N / 2) / (N / 2) * Math.tan(FOV / 2 * Math.PI / 180)) * 57.3;
          out.push({ nome, colima, fora, fios: fios.length, escuros, erro: Math.hypot(grau(pico(col)), grau(pico(lin))) });
        }
        G.WeaponRig.colimar(true);
        window.__A.botao('right', 'squeeze', 0); await V.esp(200);
      }
      rt.dispose();
      return out;
    });
    for (const a of r) console.log(`      ${a.nome.padEnd(18)} ${a.colima ? 'colimada' : 'pintada '} olho ${(Math.hypot(...a.fora) * 1000).toFixed(0).padStart(2)} mm fora · cruz a ${a.erro.toFixed(3)}° do tiro (${(Math.tan(a.erro / 57.3) * 5000).toFixed(0)} cm a 50 m) · ${a.escuros} px`);
    for (const a of r) {
      assert.ok(a.fios === 2 && a.escuros > 300, `${a.nome}: a cruz não foi desenhada (${a.fios} fios, ${a.escuros} px)`);
      if (a.colima) assert.ok(a.erro < 0.04, `${a.nome}: com o olho em ${a.fora} a cruz mostra ${a.erro.toFixed(2)}° fora do tiro`);
      else if (Math.hypot(...a.fora) > 0) assert.ok(a.erro > 0.7, 'controle: sem colimar a cruz tinha de sair do lugar, e a régua não viu');
    }
  });

  /* o ímã (js/xr/xrima.js) só puxa para quem a tela mostra, e a pergunta "está
     tampado?" achava a PRÓPRIA arma no caminho: mirando pela luneta, 9 de cada
     10 candidatos eram recusados. Ao céu não há mais nada que tampe. */
  it('mirando pelo tubo, a própria arma e as mãos não tampam o alvo, e uma parede tampa', async () => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, V = window.__V, out = [], c = window.__xrEmulado.controllers.right.quaternion;
      const q0 = [c.x, c.y, c.z, c.w], alto = new T.Quaternion().setFromEuler(new T.Euler(0.5, 0, 0));
      const conta = () => {
        G.Oclusao.atualizar(1); G.Oclusao.prontoJa();
        const e = V.olho('direito'), m = G.mira(), d = new T.Vector3(...m.direcao), l = new T.Vector3().crossVectors(d, new T.Vector3(0, 1, 0)).normalize(), u = new T.Vector3().crossVectors(l, d);
        let n = 0, tampa = 0, quem = null;
        for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
          const p = e.clone().addScaledVector(d, 50).addScaledVector(l, a * 0.3).addScaledVector(u, b * 0.3); n++;
          if (G.Oclusao.tampa(e, p, 0.15, null)) { tampa++; quem = G.Oclusao.quemTampou(); }
        }
        return { n, tampa, quem, e, d };
      };
      // campo aberto: no ponto de nascer há telhado
      let campo = null;
      for (let x = -300; x <= 300 && !campo; x += 20) for (let z = -300; z <= 300 && !campo; z += 20) {
        const y = G.heightAt(x, z), o = new T.Vector3(x, y + 1.6, z); if (y < 2) continue;
        if ([[0, 0.5], [0.2, 0.5], [-0.2, 0.5], [0, 0.35], [0, 0.65]].every(([a, b]) => {
          const d = new T.Vector3(a, b, -1).normalize(), q = new T.Raycaster(o, d, 0.1, 60); q.camera = MP.camera;   // sem câmera, o raio num Sprite lança erro
          return q.intersectObjects(MP.scene.children.filter(k => k !== G.XR.rig && k.visible), true).length === 0;
        })) campo = [x, z];
      }
      if (!campo) return null;
      MP.player.pos.set(campo[0], G.groundAt(campo[0], campo[1], 999), campo[1]); MP.player.vel.set(0, 0, 0); await V.esp(500);
      for (const i of [2, 6, 0, 1]) {
        await V.descanso(); const nome = await V.arma(i);
        c.set(alto.x, alto.y, alto.z, alto.w);
        window.__A.botao('right', 'squeeze', 1); await V.esp(2600);     // a cena é varrida a cada 2 s
        const livre = conta();
        const parede = new T.Mesh(new T.BoxGeometry(6, 6, 0.3), new T.MeshStandardMaterial());
        parede.position.copy(livre.e).addScaledVector(livre.d, 8); parede.lookAt(livre.e); MP.scene.add(parede); parede.updateMatrixWorld(true);
        await V.esp(2600); const com = conta();
        MP.scene.remove(parede); window.__A.botao('right', 'squeeze', 0); c.set(...q0); await V.esp(200);
        out.push({ nome, n: livre.n, tampa: livre.tampa, quem: livre.quem, parede: com.tampa });
      }
      return out;
    });
    assert.ok(r, 'não há campo aberto no mapa: nada foi medido');
    for (const a of r) console.log(`      ${a.nome.padEnd(20)} ao céu ${a.tampa}/${a.n} tampados ${a.tampa ? JSON.stringify(a.quem) : ''} · com parede ${a.parede}/${a.n}`);
    for (const a of r) {
      assert.equal(a.parede, a.n, `${a.nome}: a parede não tampou, a régua não mede`);
      assert.equal(a.tampa, 0, `${a.nome}: ${a.tampa} de ${a.n} pontos do céu tampados por ${JSON.stringify(a.quem)}`);
    }
  });

  /* O lote do cenário (js/lotecena.js) guarda as peças em coordenada LOCAL e o
     shader as põe no lugar. Lido como malha comum era uma pilha invisível na
     origem do mapa, que é onde a partida solo nasce: ali o ímã não puxava. */
  it('no ponto de nascer, só tampa o que está desenhado: o lote do cenário não é uma pilha invisível na origem', async () => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, V = window.__V;
      MP.player.pos.set(0, G.groundAt(0, 4, 999), 4); MP.player.vel.set(0, 0, 0);
      const lotes = () => { const l = []; MP.scene.traverse(o => { if (o.name === 'loteCena') l.push(o); }); return l; };
      for (let k = 0; k < 60 && !lotes().length; k++) await V.esp(250);
      await V.esp(2600); G.Oclusao.atualizar(1); G.Oclusao.prontoJa();
      let n = 0, fantasma = 0, outros = 0;
      for (let i = 0; i < 24; i++) for (const alto of [0.5, 1.2, 1.8]) {     // de 12 m, através da origem
        const a = i / 24 * 2 * Math.PI, y = G.heightAt(0, 0);
        const o = new T.Vector3(Math.cos(a) * 12, y + 1.6, Math.sin(a) * 12), p = new T.Vector3(-Math.cos(a) * 12, y + alto, -Math.sin(a) * 12);
        n++;
        if (G.Oclusao.tampa(o, p, 0.15, null)) { if (JSON.stringify(G.Oclusao.quemTampou()).includes('loteCena')) fantasma++; else outros++; }
      }
      return { lotes: lotes().length, n, fantasma, outros };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.lotes > 0, 'sem lote na cena: nada foi medido');
    assert.equal(r.fantasma, 0, `${r.fantasma} de ${r.n} retas tampadas por um lote que ali não desenha nada`);
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
