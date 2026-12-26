/* ================================================================
   O SOM DOS BICHOS NO js/sfx.js DE VERDADE, com um AudioContext de mentira
   que só ANOTA: que nó nasceu, com que onda e frequência, em que horário
   toca, para onde liga. Mede o caminho que o jogo usa (bicho → receita →
   voz espacial → panner na posição do bicho), sem placa de som.

   O que este arquivo não mede: o som renderizado (o timbre no ouvido).
   As receitas são medidas em test/vozdebicho.test.js; quem chama, em
   test/som-bichos-jogo.test.js.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');

function param(v = 0) {
  const p = { value: v, eventos: [] };
  for (const f of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime'])
    p[f] = (x, t) => { p.eventos.push([f, x, t]); return p; };
  return p;
}
function contexto() {
  const nos = [];
  const no = (tipo, extra = {}) => {
    const n = { tipo, saidas: [], connect(d) { n.saidas.push(d); return d; }, disconnect() {}, ...extra };
    nos.push(n); return n;
  };
  const ctx = {
    currentTime: 10, sampleRate: 48000, state: 'running', nos, destination: no('destino'),
    listener: { positionX: param(), positionY: param(), positionZ: param(), forwardX: param(), forwardY: param(), forwardZ: param(-1), upX: param(), upY: param(1), upZ: param() },
    createGain: () => no('gain', { gain: param(1) }),
    createBiquadFilter: () => no('filtro', { type: 'lowpass', frequency: param(350), Q: param(1), gain: param() }),
    createDynamicsCompressor: () => no('comp', { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    createWaveShaper: () => no('shaper'),
    createDelay: () => no('delay', { delayTime: param() }),
    createStereoPanner: () => no('pan', { pan: param() }),
    createPanner: () => no('panner', { positionX: param(), positionY: param(), positionZ: param() }),
    createOscillator: () => no('osc', { type: 'sine', frequency: param(440), detune: param(), start(t) { this.ini = t; }, stop(t) { this.fim = t; } }),
    createBufferSource: () => no('fonte', { playbackRate: param(1), start(t) { this.ini = t; }, stop(t) { this.fim = t; } }),
    createBuffer: (c, n) => ({ numberOfChannels: c, length: n, duration: n / 48000, getChannelData: () => new Float32Array(n) }),
    createPeriodicWave: () => ({}),
    createConvolver: () => no('conv'),
    decodeAudioData: () => Promise.reject(new Error('sem áudio')),
    resume() {},
  };
  return ctx;
}
/* até onde a saída deste nó chega: o panner espacial (e a posição dele) */
function pannerDe(n, visto = new Set()) {
  if (visto.has(n)) return null; visto.add(n);
  if (n.tipo === 'panner') return n;
  for (const d of n.saidas) { const p = d && pannerDe(d, visto); if (p) return p; }
  return null;
}

let createSFX, ctx, S;
const fetchAntes = global.fetch;
before(async () => {
  global.fetch = () => Promise.reject(new Error('offline'));
  global.window = { AudioContext: function () { ctx = contexto(); return ctx; } };
  ({ createSFX } = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'sfx.js')).href));
  S = createSFX({ SETTINGS: { vol: 1 }, rand: (a, b = 0) => (a + b) / 2 });
  S.init();
  S.setSpatial({ camera: { position: { x: 0, y: 1.6, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } } });
});
after(() => { global.fetch = fetchAntes; delete global.window; });

describe('som dos bichos no sfx.js', () => {
  it('o latido sai em osciladores de 300 a 900 Hz, na posição do cão, e toca agora', () => {
    const antes = ctx.nos.length, cao = { x: 4, y: 0.4, z: -6 };
    assert.equal(S.latido(cao, 0.8), true);
    const novos = ctx.nos.slice(antes), osc = novos.filter(n => n.tipo === 'osc' && n.type === 'sawtooth');
    assert.ok(osc.length >= 1, 'o latido não criou oscilador');
    for (const o of osc) {
      const f = o.frequency.eventos.map(e => e[1]);
      assert.ok(Math.min(...f) >= 300 && Math.max(...f) <= 900, `latido em ${f.map(x => x.toFixed(0))} Hz`);
      assert.ok(o.ini >= ctx.currentTime && o.ini < ctx.currentTime + 0.6 && o.fim > o.ini, 'o latido não toca agora');
      const pn = pannerDe(o);
      assert.ok(pn, 'o latido não passa pela voz espacial');
      assert.deepEqual([pn.positionX.value, pn.positionY.value, pn.positionZ.value], [4, 0.4, -6]);
    }
    /* o envelope sobe: algum ganho da cadeia chega ao volume da receita */
    const picos = novos.filter(n => n.tipo === 'gain').map(n => Math.max(0, ...n.gain.eventos.map(e => e[1])));
    assert.ok(Math.max(...picos) > 0.1, `o latido sai mudo (pico ${Math.max(...picos)})`);
  });

  it('cacarejo, rosnado, bote, uivo e ganido também tocam', () => {
    let t = ctx.currentTime;
    for (const tipo of ['cacarejo', 'rosnado', 'bote', 'uivo', 'ganido']) {
      ctx.currentTime = (t += 10);
      const antes = ctx.nos.length;
      assert.equal(S[tipo]({ x: 3, y: 0, z: 3 }, 0.85), true, `${tipo} não tocou`);
      assert.ok(ctx.nos.slice(antes).some(n => n.tipo === 'osc' && n.ini !== undefined), `${tipo} sem oscilador`);
      assert.equal(S.debugAudio().ultimoBicho.tipo, tipo);
    }
  });

  it('seis bichos no mesmo quadro: só o teto de vozes de bicho toca', () => {
    ctx.currentTime += 60;
    let ok = 0;
    for (const [i, tipo] of ['uivo', 'rosnado', 'latido', 'ganido', 'bote', 'cacarejo'].entries()) if (S[tipo]({ x: i * 2, y: 0, z: -5 }, 0.8)) ok++;
    assert.equal(ok, S.debugAudio().tetoBichos);
    assert.equal(S.debugAudio().bichos, S.debugAudio().tetoBichos);
  });

  it('longe demais nem gasta vaga, e o uivo vai mais longe que o latido', () => {
    ctx.currentTime += 60;
    assert.equal(S.latido({ x: 0, y: 0, z: -150 }, 0.8), false);
    assert.equal(S.debugAudio().bichos, 0, 'o latido inaudível ocupou vaga');
    assert.equal(S.uivo({ x: 0, y: 0, z: -150 }, 0.85), true, 'o uivo a 150 m não chegou');
  });
});
