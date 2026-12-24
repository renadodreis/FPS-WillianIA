/* O SOM E O RASTRO DO CARRO, em Node: um AudioContext de papel guarda para onde
   cada parâmetro foi mandado, e a física é a da pista de provas. A régua do som
   é a conta das explosões (rpm/60 × explosões por volta), não o que o módulo diz. */
'use strict';
const { it, before } = require('node:test');
const assert = require('node:assert/strict');
const { pista } = require('./helpers/pista.js');

function contexto() {
  const nos = [], par = v => ({ value: v, setTargetAtTime(x) { this.value = x; }, setValueAtTime(x) { this.value = x; }, exponentialRampToValueAtTime() {} });
  const no = tipo => { const n = { tipo, gain: par(1), frequency: par(440), Q: par(1), playbackRate: par(1), para: null, connect(d) { this.para = d; return d; }, start() {}, stop() {}, setPeriodicWave() { this.onda = true; } }; nos.push(n); return n; };
  return { nos, currentTime: 0, createOscillator: () => no('osc'), createGain: () => no('gain'), createBiquadFilter: () => no('filtro'), createBufferSource: () => no('ruido'), createPeriodicWave: () => ({}) };
}
let Som;
before(async () => { Som = await import('../js/somcarro.js'); });
const motor = c => c.nos.find(n => n.onda).frequency.value;
const dirigir = async (nome, piso, f, s = 4) => {
  const P = await pista({ pisoFixo: piso }), ctx = contexto(), feitos = { estalo: 0, golpe: 0 };
  const som = Som.criarSomCarro({ ctx, saida: {}, ruido: {}, estalo: () => feitos.estalo++, golpe: () => feitos.golpe++ });
  const v = P.por(nome, { x: -500, z: 120 }), fita = [];
  som.ligar(v.cfg.engine);
  const canto = () => ctx.nos.filter(n => n.tipo === 'osc' && n.frequency.value > 600 && n.para.tipo === 'filtro').map(n => n.para.para.gain.value)[0] || 0;
  for (let i = 0; i < s * 60; i++) {
    const q = P.roda(v, 1 / 60, () => f(i / 60))[0];
    ctx.currentTime = 2 + i / 60;
    som.quadro(v.din.tele, q.kmh);
    fita.push({ hz: motor(ctx), canto: canto(), rpm: v.din.tele.rpm, marcha: v.din.tele.marcha, kmh: q.kmh, po: P.Car.rastro.vivos });
  }
  return { fita, P, som, ctx, feitos, v };
};

it('o tom do motor é o das explosões: sobe na marcha e CAI na troca', async () => {
  const { fita } = await dirigir('ESPORTIVO GT', 'asfalto', () => ({ gas: 1 }), 7);
  const i = fita.findIndex((q, k) => k && q.marcha === 2 && fita[k - 1].marcha === 1);
  assert.ok(i > 0, 'não trocou de marcha');
  assert.ok(fita[i + 25].hz < fita[i - 1].hz * 0.85, `o tom não caiu na troca: ${fita[i - 1].hz.toFixed(0)} → ${fita[i + 25].hz.toFixed(0)} Hz`);
  assert.ok(fita[i + 25].kmh > fita[i - 1].kmh - 2, 'e o carro nem perdeu velocidade');
  // Wankel de dois rotores no corte: 8 000 rpm = 267 explosões por segundo; a onda guarda a meia
  const alto = Math.max(...fita.map(q => q.hz)) * 2;
  assert.ok(alto > 230 && alto < 285, `no corte soa a ${alto.toFixed(0)} Hz (esperado ~267)`);
});

it('pneu canta no asfalto, não na terra, e fica quieto rodando reto', async () => {
  const mao = t => (t < 2 ? { gas: 1 } : { px: 0.9, py: 0, mao: true });
  const a = await dirigir('ESPORTIVO GT', 'asfalto', mao), t = await dirigir('ESPORTIVO GT', 'terra', mao);
  assert.ok(Math.max(...a.fita.slice(130).map(q => q.canto)) > 0.03, 'derrapou no asfalto calado');
  assert.ok(Math.max(...t.fita.map(q => q.canto)) < 0.001, 'pneu cantando na terra');
  const reto = await dirigir('CAMINHÃO MILITAR', 'asfalto', t => ({ gas: t < 3 ? 1 : 0 }), 5);
  assert.ok(Math.max(...reto.fita.slice(200).map(q => q.canto)) < 0.001, 'cantando em linha reta');
});

it('nenhum quadro cria nó de áudio, e desligar cala tudo', async () => {
  const { ctx, som, v } = await dirigir('BUGGY', 'grama', () => ({ gas: 1 }), 1), n = ctx.nos.length;
  for (let i = 0; i < 200; i++) som.quadro(v.din.tele, 50);
  assert.equal(ctx.nos.length, n);
  som.desligar();
  assert.equal(ctx.nos[0].gain.value, 0);
});

it('batida: o muro cobra o motor, avisa a força, e raspar no chão não é batida', async () => {
  const P = await pista({ pisoFixo: 'asfalto' }), C = P.CANNON;
  P.world.addBody(new C.Body({ mass: 0, shape: new C.Box(new C.Vec3(1, 4, 20)), position: new C.Vec3(0, 4, 120) }));
  const v = P.por('BUGGY', { x: -40, z: 120, kmh: 50 }); let forte = 0;
  for (let i = 0; i < 240 && !forte; i++) { P.roda(v, 1 / 60, () => ({ gas: 1 })); forte = v.eventos.batida; }
  assert.ok(forte > 8 && forte < 22, `batida a ~60 km/h (16 m/s) deu ${forte.toFixed(1)} m/s`);
  P.roda(v, 1 / 60, () => ({ gas: 1 }));
  assert.ok(v.potencia < 0.5, 'o motor não sentiu');
  P.roda(v, 2, () => ({ freio: 1 }));
  assert.equal(v.potencia, 1, 'o motor não voltou');
  const s = P.por('BUGGY', { x: -400, z: 120 }); let raspa = 0;
  for (let i = 0; i < 300; i++) { P.roda(s, 1 / 60, () => ({ gas: 1 })); raspa = Math.max(raspa, s.eventos.batida); }
  assert.equal(raspa, 0, 'andar no plano virou batida');
  // cair de 14 m bate o assoalho: é POUSO, não parede
  s.chassisBody.position.y += 14; let pouso = 0;
  for (let i = 0; i < 200; i++) { P.roda(s, 1 / 60); raspa = Math.max(raspa, s.eventos.batida); pouso = Math.max(pouso, s.eventos.pouso); }
  assert.ok(pouso > 8, `queda de 14 m pousou a ${pouso.toFixed(1)} m/s`);
  assert.equal(raspa, 0, `o chão virou parede: batida de ${raspa.toFixed(1)} m/s`);
});

it('rastro: borracha só onde canta, poeira onde o piso solta, e o total é fixo', async () => {
  const mao = t => (t < 2 ? { gas: 1 } : { px: 0.9, py: 0, mao: true });
  const reto = await dirigir('CAMINHÃO MILITAR', 'asfalto', t => ({ gas: t < 2 ? 0.6 : 0 }), 3);
  assert.equal(reto.P.Car.rastro.vivos, 0, 'poeira no asfalto rodando reto');
  const der = await dirigir('ESPORTIVO GT', 'asfalto', mao);
  assert.ok(der.P.Car.rastro.marcas > 10, `derrapagem deixou ${der.P.Car.rastro.marcas} pedaços de marca`);
  const areia = await dirigir('BUGGY', 'areia', () => ({ gas: 1 }));
  /* os grãos saem por sorteio: num quadro só há de 2 a 16. Conta a média dos 2 s finais */
  const media = areia.fita.slice(-120).reduce((q, f) => q + f.po, 0) / 120;
  assert.ok(media > 4, `na areia só ${media.toFixed(1)} grãos no ar`);
  assert.ok(areia.P.Car.rastro.vivos <= 40 && areia.P.Car.rastro.marcas <= 360);
  // a fita está rente à RUA desenhada (8 cm acima do chão do pneu) e de face para cima
  const p = der.P.Car.rastro.fita.geometry.attributes.position, n = der.P.Car.rastro.marcas * 4;
  const T3 = await import('three'), ix = der.P.Car.rastro.fita.geometry.index, V = k => new T3.Vector3().fromBufferAttribute(p, ix.getX(k));
  for (let t = 0; t < der.P.Car.rastro.marcas * 6; t += 3) {
    const a = V(t), y = V(t + 1).sub(a).cross(V(t + 2).sub(a)).y;
    assert.ok(y >= 0, 'marca virada para baixo: ninguém vê');
  }
  for (let i = 0; i < n; i++) assert.ok(p.getY(i) > 0.085 && p.getY(i) < 0.12, `marca a ${p.getY(i).toFixed(3)} m`);
});
