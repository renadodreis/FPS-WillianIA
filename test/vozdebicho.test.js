'use strict';
// Núcleo puro da voz dos bichos: receitas com timbre de bicho e teto de vozes.
// O som de verdade (WebAudio renderizado) é medido em test/som-bichos.test.js.
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

let VB;
before(async () => { VB = await import('../js/vozdebicho.js'); });

const tons = partes => partes.filter(p => p.onda !== 'ruido');
const faixa = partes => {
  let lo = Infinity, hi = 0;
  for (const p of tons(partes)) for (const [, f] of p.f) { lo = Math.min(lo, f); hi = Math.max(hi, f); }
  return [lo, hi];
};
const VARS = [0, 0.25, 0.5, 0.75, 0.999];

describe('voz dos bichos: receitas', () => {
  it('cada som é curto ou longo como o bicho de verdade', () => {
    const dur = { latido: [0.12, 0.5], cacarejo: [0.5, 1.2], rosnado: [0.8, 1.5], bote: [0.2, 0.5], uivo: [2.5, 4], ganido: [0.3, 0.7] };
    for (const [tipo, [a, b]] of Object.entries(dur)) for (const v of VARS) {
      const d = VB.duracao(VB.RECEITAS[tipo](v));
      assert.ok(d >= a && d <= b, `${tipo}(${v}) dura ${d.toFixed(3)} s, fora de ${a}–${b}`);
    }
  });

  it('latido do vira-lata: fundamental entre 300 e 900 Hz, ataque em menos de 10 ms', () => {
    for (const v of VARS) for (const s of [0.72, 0.8, 0.88]) {
      const p = VB.latido(v, s), [lo, hi] = faixa(p.filter(x => x.onda === 'sawtooth'));
      assert.ok(lo >= 300 && hi <= 900, `latido ${lo.toFixed(0)}–${hi.toFixed(0)} Hz`);
      for (const x of p) assert.ok(x.env[1][0] <= 0.01, 'ataque lento demais para latido');
    }
  });

  it('cachorro maior late mais grave', () => {
    assert.ok(faixa(VB.latido(0.5, 0.88))[1] < faixa(VB.latido(0.5, 0.72))[1]);
  });

  it('rosnado é grave e áspero (trêmulo de 20–35 Hz)', () => {
    for (const v of VARS) {
      const p = VB.rosnado(v, 0.85), [, hi] = faixa(p);
      assert.ok(hi < 200, `rosnado sobe a ${hi.toFixed(0)} Hz`);
      for (const x of p) assert.ok(x.am && x.am.hz >= 20 && x.am.hz <= 35 && x.am.prof >= 0.5);
    }
  });

  it('uivo sobe, segura e cai, com vibrato, e chega mais longe que o rosnado', () => {
    for (const v of VARS) {
      const t = VB.uivo(v, 0.85)[0], f = t.f.map(([, hz]) => hz);
      assert.ok(f[1] > f[0] * 1.4, 'o uivo não sobe');
      assert.ok(f[f.length - 1] < f[1] * 0.8, 'o uivo não cai');
      assert.ok(t.vib && t.vib.hz >= 4 && t.vib.hz <= 7);
      assert.ok(f[1] >= 300 && f[1] <= 1000);
    }
    assert.equal(VB.ALCANCE.uivo, 'vehicle');
  });

  it('ganido é agudo, com o pico no meio', () => {
    for (const v of VARS) {
      const p = VB.ganido(v)[0], f = p.f.map(([, hz]) => hz);
      assert.ok(f[1] > f[0] && f[1] > f[2] && f[1] > 1000);
    }
  });

  it('cacarejo: série de 3 a 5 pulsos curtos e o "có" longo', () => {
    for (const v of VARS) {
      const p = VB.cacarejo(v), curtos = p.filter(x => x.dur < 0.1), longos = p.filter(x => x.dur > 0.25);
      assert.ok(curtos.length >= 3 && curtos.length <= 5, `${curtos.length} pulsos`);
      assert.equal(longos.length, 1);
      assert.ok(longos[0].at > curtos[curtos.length - 1].at);
    }
  });

  it('variador próprio: determinístico, em [0, 1) e sem tocar o Math.random', () => {
    const r = Math.random, chamadas = [];
    Math.random = () => { chamadas.push(1); return 0.5; };
    try {
      const a = VB.variador(), b = VB.variador(), xa = [a(), a(), a()], xb = [b(), b(), b()];
      assert.deepEqual(xa, xb);
      for (const x of xa) assert.ok(x >= 0 && x < 1);
      for (const t of Object.keys(VB.RECEITAS)) VB.RECEITAS[t](a());
    } finally { Math.random = r; }
    assert.equal(chamadas.length, 0);
  });
});

describe('voz dos bichos: teto de vozes', () => {
  it('seis cães latindo no mesmo instante: só o teto toca', () => {
    const port = VB.criarPortaria();
    let ok = 0;
    for (let i = 0; i < 6; i++) if (VB.admitir(port, 10 + i * 0.13, 'latido', 1)) ok++;
    assert.equal(ok, VB.TETO_BICHO);
    assert.equal(VB.ativos(port, 10.7), VB.TETO_BICHO);
  });

  it('a vaga volta quando o som acaba', () => {
    const port = VB.criarPortaria();
    for (let i = 0; i < VB.TETO_BICHO; i++) assert.ok(VB.admitir(port, i * 4, 'uivo', 10));
    assert.equal(VB.admitir(port, 5, 'rosnado', 1), false);
    assert.ok(VB.admitir(port, 10.5, 'rosnado', 1));
  });

  it('o mesmo tipo não empilha dentro do intervalo mínimo', () => {
    const port = VB.criarPortaria();
    assert.ok(VB.admitir(port, 0, 'ganido', 0.2));
    assert.equal(VB.admitir(port, 0.1, 'ganido', 0.2), false);
    assert.ok(VB.admitir(port, 0.1, 'latido', 0.2));
    assert.ok(VB.admitir(port, 0.4, 'ganido', 0.2));
  });
});
