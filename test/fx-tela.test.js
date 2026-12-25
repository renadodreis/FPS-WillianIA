/* ================================================================
   QA — O TIROTEIO NA TELA: o mesmo quadro, com 1 comando em vez de 88.

   js/fx.js desenhava cada partícula e cada traçante como uma malha. Aqui o MESMO
   instante (câmera, mundo e sorteio congelados) é desenhado três vezes: sem
   efeito, com o de antes (test/helpers/fx-antigo.js) e com o do jogo. O que se
   compara é o PIXEL que saiu na tela, no monitor, no celular e no headset
   emulados, de dia e de noite; quem conta comando e programa é o three.

   O de antes, no mesmo quadro, é a régua dos comandos: se ele não custar 88, o
   caso não mede. `FX_FOTOS=<pasta>` guarda as três imagens de cada caso e a
   diferença entre as duas últimas, multiplicada por 16.
   ================================================================ */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');
const fxAntigo = require('./helpers/fx-antigo.js');

const PERFIS = {
  monitor: { port: 29611, query: '?tier=alto', viewport: { width: 1280, height: 720 } },
  celular: { port: 29612, query: '?mobile=1&tier=mobile', viewport: { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
  headset: { port: 29613, query: '?tier=alto' },
};

async function instalar(textoDoAntigo) {
  const G = window.__game, MP = window.__MP, T = MP.THREE, R = MP.renderer, gl = R.getContext(), FX = MP.FX, P = MP.player;
  const sorteio = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const comSorteio = (s, f) => { const o = Math.random; Math.random = sorteio(s); try { return f(); } finally { Math.random = o; } };
  const espera = ms => new Promise(ok => setTimeout(ok, ms)), xr = G.XR.presenting;
  delete MP.composer.render;                                       // o harness troca por no-op: aqui o que vale é o pixel
  P.invulnUntil = 1e12; if (G.Passos) G.Passos.pular();
  if (xr) window.__xrEmulado.stereoEnabled = true;                 // os dois olhos, lado a lado
  /* o aquecimento do menu acaba antes: é ele que não pode deixar programa para o primeiro tiro */
  for (const t = performance.now(); (!G.prewarm.stats.runs || G.prewarm.stats.queued) && performance.now() - t < 60000;) await espera(50);
  /* na praça do morro, onde o tiroteio pesa: parede, rua e janela atrás, e nenhuma água. A água grava profundidade e é
     ordenada pelo centro do mapa: ela apagava pedaços do traçante de antes, e o de agora passa na frente dela */
  P.pos.set(485, MP.groundAt(485, 30, 999), 30); P.vel.set(0, 0, 0);
  if (xr) window.__xrEmulado.quaternion.set(0, Math.sin(0.6), 0, Math.cos(0.6)); else MP.camera.rotation.set(0.03, 1.2, 0, 'YXZ');
  await espera(1500);
  const render = R.render.bind(R);
  let naVez = null;
  if (xr) R.render = (s, c) => { render(s, c); if (s === MP.scene && naVez) { const f = naVez; naVez = null; f(); } };
  else R.setAnimationLoop(null);
  /* roda `f` com o quadro do jogo recém-desenhado e o mundo parado */
  const noQuadro = f => new Promise((ok, erro) => {
    const g = () => { try { ok(f()); } catch (e) { erro(e); } };
    if (xr) naVez = g; else { G.tick(1 / 60); g(); }
  });
  const desenhar = () => { if (xr) render(MP.scene, MP.camera); else MP.composer.render(); };
  R.info.autoReset = false;
  const foto = () => {
    R.info.reset(); desenhar();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return { w, h, px, comandos: R.info.render.calls };
  };
  const v1 = new T.Vector3(), cam = new T.Vector3(), eixos = [0, 1, 2].map(() => new T.Vector3());
  /* ponto a `d` metros à frente do olho, `x` para a direita e `y` para cima */
  const em = (d, x, y) => cam.clone().addScaledVector(eixos[2], -d).addScaledVector(eixos[0], x).addScaledVector(eixos[1], y);
  const olhar = () => { const m = MP.camera.matrixWorld; cam.setFromMatrixPosition(m); eixos.forEach((e, i) => e.setFromMatrixColumn(m, i)); };
  const grupo = new T.Group(), antigo = (0, eval)(`(${textoDoAntigo})`)(T, { rand: (a, b) => a + Math.random() * (b - a), _v1: v1, scene: grupo, camera: G.olhoMundo });
  MP.scene.add(grupo); grupo.visible = false;
  const doJogo = MP.scene.children.filter(o => o.name === 'efeitos');
  /* desenha só um dos dois efeitos, ou nenhum */
  const so = qual => { grupo.visible = qual === 'antigo'; const v = doJogo.map(o => o.visible); if (qual !== 'novo') for (const o of doJogo) o.visible = false; const f = foto(); doJogo.forEach((o, i) => { o.visible = v[i]; }); grupo.visible = false; return f; };
  const png = (f, px = f.px) => { const c = document.createElement('canvas'); c.width = f.w; c.height = f.h; const x = c.getContext('2d'), im = x.createImageData(f.w, f.h);
    for (let j = 0; j < f.h; j++) im.data.set(px.subarray((f.h - 1 - j) * f.w * 4, (f.h - j) * f.w * 4), j * f.w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; x.putImageData(im, 0, 0); return c.toDataURL('image/png'); };
  /* o tiroteio: poeira, faísca e sangue misturados, confete, fumaça de veículo, e traçantes no meio */
  const tiroteio = E => comSorteio(11, () => {
    const cima = eixos[1].clone(), paraMim = eixos[2].clone();
    E.confetti(em(5, 1.2, 0.3), 12);
    E.burst(em(3, -0.8, -0.2), paraMim, 'dirt'); E.burst(em(3, -0.7, -0.1), paraMim, 'spark');
    E.burst(em(6, 0.4, 0), paraMim, 'blood'); E.burst(em(6, 0.5, 0.1), cima, 'spark');
    for (let i = 0; i < 6; i++) E.spawnParticle(em(8 - i * 0.3, -1.6 + i * 0.25, 0.4), v1.set(0.1 * i, 0.5, 0), i % 2 ? 0x555555 : 0xffa040, 0.5 + i * 0.05, 0.9, -0.4, i % 2 === 0);
    E.burst(em(12, 0, 0.5), cima, 'dirt'); E.burst(em(2, 0.6, -0.4), paraMim, 'blood');
    for (let i = 0; i < 7; i++) E.update(1 / 60);
    E.spawnTracer(em(1, 0.3, -0.3), em(40, 2, 1)); E.spawnTracer(em(4, -2, 0.2), em(5, 2, 0.4), 0x52ffe6); E.spawnTracer(em(30, -6, 2), em(3, 1, 0));
    E.update(1 / 60);
  });
  window.__FXT = {
    /* o primeiro tiro, a primeira faísca, o primeiro sangue e o primeiro confete da sessão */
    async programas() {
      const saida = []; let desenhou = 0; const d = R.renderBufferDirect;
      R.renderBufferDirect = function (c, s, g, m, o) { if (doJogo.includes(o)) desenhou++; return d.apply(this, arguments); };
      await noQuadro(() => 0); olhar();
      for (const [nome, f] of [['tiro', () => FX.spawnTracer(em(1, 0, 0), em(20, 1, 0))], ['faísca', () => FX.burst(em(4, 0, 0), eixos[1], 'spark')], ['sangue', () => FX.burst(em(4, 0, 0), eixos[1], 'blood')], ['confete', () => FX.confetti(em(4, 0, 0))]]) {
        const p0 = R.info.programs.length; desenhou = 0; f(); for (let i = 0; i < 3; i++) await noQuadro(() => 0);
        saida.push({ nome, desenhou, novos: R.info.programs.length - p0 });
      }
      R.renderBufferDirect = d; return saida;
    },
    async comandos() {
      return noQuadro(() => {
        olhar(); FX.update(10); antigo.update(10);
        for (const E of [FX, antigo]) { for (let i = 0; i < 64; i++) E.spawnParticle(em(5, (i % 8 - 4) * 0.2, (i >> 3) * 0.2 - 0.8), v1.set(0, 0, 0), 0xffffff, 0.1, 9, 0, i % 2 === 0); for (let i = 0; i < 24; i++) E.spawnTracer(em(2, 0, 0), em(20, i - 12, 0)); }
        const nada = so('').comandos, antes = so('antigo').comandos, agora = so('novo').comandos; FX.update(10); antigo.update(10);
        return { nada, antes: antes - nada, agora: agora - nada, apagado: so('novo').comandos - nada };
      });
    },
    async igual(tod, fotos) {
      G.Env.weather = 'limpo';
      if (xr) { for (let i = 0; i < 12; i++) { G.Env.tod = tod; await espera(100); } } else for (let i = 0; i < 40; i++) { G.Env.tod = tod; G.tick(1 / 30); }
      return noQuadro(() => {
        olhar(); FX.update(10); antigo.update(10); tiroteio(FX); tiroteio(antigo);
        const nada = so(''), antes = so('antigo'), agora = so('novo'), denovo = so('');
        const olhos = xr ? 2 : 1, r = { tamanho: [nada.w, nada.h], tremor: 0, olhos: [] };
        for (let i = 0; i < nada.px.length; i++) r.tremor = Math.max(r.tremor, Math.abs(nada.px[i] - denovo.px[i]));
        const dif = new Uint8Array(nada.px.length);
        for (let q = 0; q < olhos; q++) {
          const L = nada.w / olhos, o = { pintados: 0, pior: 0, acimaDe2: 0 };
          for (let y = 0; y < nada.h; y++) for (let x = q * L; x < (q + 1) * L; x++) {
            const k = (y * nada.w + x) * 4; let efeito = 0, d = 0;
            for (let c = 0; c < 3; c++) { efeito = Math.max(efeito, Math.abs(antes.px[k + c] - nada.px[k + c])); d = Math.max(d, Math.abs(antes.px[k + c] - agora.px[k + c])); dif[k + c] = Math.min(255, 16 * Math.abs(antes.px[k + c] - agora.px[k + c])); }
            if (efeito > 4) o.pintados++; if (d > o.pior) o.pior = d; if (d > 2) o.acimaDe2++;
          }
          r.olhos.push(o);
        }
        if (fotos) r.fotos = { nada: png(nada), antes: png(antes), agora: png(agora), diferenca: png(nada, dif) };
        FX.update(10); antigo.update(10); return r;
      });
    },
  };
  return { malhas: doJogo.length, xr };
}

describe('o tiroteio custa 1 comando e é a mesma imagem', { skip: !CHROME && 'Chrome não encontrado', timeout: 420000 }, () => {
  let h;
  after(async () => { if (h) await h.close(); });

  for (const [nome, { port, query, viewport }] of Object.entries(PERFIS)) it(nome, async t => {
    if (h) await h.close();
    h = nome === 'headset' ? await bootEmVR(bootGame, { port, query }) : await bootGame({ port, query, viewport });
    const i = await h.page.evaluate(instalar, fxAntigo.toString());
    assert.equal(i.xr, nome === 'headset', 'cenário: a sessão não é a que o caso mede');
    assert.equal(i.malhas, 1, `${i.malhas} malhas de efeito na cena`);

    const programas = await h.page.evaluate(() => window.__FXT.programas());
    for (const p of programas) {
      assert.ok(p.desenhou > 0, `cenário: ${p.nome} não chegou a ser desenhado`);
      assert.equal(p.novos, 0, `o primeiro ${p.nome} compilou ${p.novos} programas no meio da partida`);
    }

    const c = await h.page.evaluate(() => window.__FXT.comandos()), olhos = nome === 'headset' ? 2 : 1;
    t.diagnostic(`comandos com 64 partículas e 24 traçantes: antes ${c.antes}, agora ${c.agora}, apagado ${c.apagado}`);
    assert.equal(c.antes, 88 * olhos, 'cenário: a régua não custou uma malha por efeito');
    assert.equal(c.agora, olhos, `${c.agora} comandos de efeito`);
    assert.equal(c.apagado, 0, 'efeito apagado ainda custa comando');

    for (const [hora, tod] of [['dia', 0.45], ['noite', 0.02]]) {
      const pasta = process.env.FX_FOTOS, r = await h.page.evaluate((a, b) => window.__FXT.igual(a, b), tod, !!pasta);
      if (pasta) { fs.mkdirSync(pasta, { recursive: true }); for (const k in r.fotos) fs.writeFileSync(path.join(pasta, `fx-${nome}-${hora}-${k}.png`), Buffer.from(r.fotos[k].split(',')[1], 'base64')); delete r.fotos; }
      t.diagnostic(`${hora}: ${JSON.stringify(r)}`);
      assert.equal(r.tremor, 0, 'cenário: o mundo mexeu entre um desenho e outro');
      for (const o of r.olhos) {
        assert.ok(o.pintados > 0.005 * r.tamanho[0] * r.tamanho[1] / olhos, `cenário: o efeito só pintou ${o.pintados} pixels`);
        /* a posição agora é multiplicada na placa, em 32 bits: contorno que passa a centésimos de pixel de uma das 4
           amostras cai para o outro lado (medido: até 0,2 % do que o efeito pinta). Ordem trocada dava de 2,2 a 7,5 % */
        assert.ok(o.acimaDe2 <= o.pintados * 0.005, `${hora}: ${o.acimaDe2} pixels diferentes (até ${o.pior} de 255) em ${o.pintados}`);
      }
    }
    assert.deepEqual(h.pageErrors, []);
  });
});
