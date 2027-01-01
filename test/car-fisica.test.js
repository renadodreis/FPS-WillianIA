/* A FÍSICA QUE SE SENTE, na pista de provas (test/helpers/pista.js), sem
   navegador. Os números de "antes" são do RaycastVehicle de fábrica, medidos na
   mesma pista: 0–106 km/h em 1,9 s, 70→0 em 8 m, 1,8 g de curva com 0,2° de
   inclinação, mesmo tudo na areia e no asfalto, e a 72 Hz um quadro em seis
   parado. As faixas vêm de carro de verdade (fontes em js/fisicacarro.js). */
'use strict';
const { it, before } = require('node:test');
const assert = require('node:assert/strict');
const { pista } = require('./helpers/pista.js');
const NOMES = ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR'];
const mx = (f, k) => Math.max(...f.map(q => Math.abs(q[k])));
const reta = { x: -500, z: 120 };
let P;
before(async () => { P = await pista({ pisoFixo: 'asfalto' }); });
const no = async (piso, f) => { const Q = await pista({ pisoFixo: piso }); return f(Q); };
const ate = (f, k) => { const q = f.find(q => q.kmh >= k); return q ? q.t : Infinity; };
const para = (Q, n, kmh = 70) => {
  const f = Q.roda(Q.por(n, { x: -300, z: 120, kmh }), 8, () => ({ freio: 1 })), i = f.findIndex(q => q.vf < 0.5);
  assert.ok(i > 0, `${n} não parou em 8 s`);
  return { m: f[i].x + 300, mergulho: Math.min(...f.slice(0, i).map(q => q.arfa)), f: f.slice(0, i) };
};

it('arranque: ninguém passa de 1,1 g, e cada carro tem o seu', () => {
  const t = NOMES.map(n => {
    const v = P.por(n, reta), f = P.roda(v, 14, () => ({ gas: 1 }));
    assert.ok(Math.max(...f.slice(5).map(q => q.ax)) / 9.8 < 1.1, `${n} arranca a ${(mx(f, 'ax') / 9.8).toFixed(2)} g`);
    assert.ok(mx(f, 'kmh') > v.cfg.maxKmh * 0.95, `${n} só chega a ${mx(f, 'kmh').toFixed(0)}`);
    assert.ok(mx(f, 'kmh') < v.cfg.maxKmh * 1.03, `${n} passou da velocidade máxima dele`);
    return { n, t50: ate(f, 50), t100: ate(f, 100), senta: Math.max(...f.map(q => q.arfa)) };
  });
  assert.ok(t[1].t100 > 4.5 && t[1].t100 < 8, `esportivo 0–100 em ${t[1].t100.toFixed(1)} s`);
  assert.ok(t[1].t50 < t[0].t50 && t[0].t50 < t[2].t50, `ordem de arranque: ${JSON.stringify(t)}`);
  for (const q of t) assert.ok(q.senta > 1.2, `${q.n}: a frente não sobe na arrancada (${q.senta.toFixed(2)}°)`);
});

it('freada: distância de carro, frente que mergulha, e areia não é asfalto', async () => {
  const seco = NOMES.map(n => para(P, n));
  seco.forEach((q, i) => {
    assert.ok(q.m > 17 && q.m < 34, `${NOMES[i]}: 70→0 em ${q.m.toFixed(1)} m`);
    assert.ok(q.mergulho < -1.2, `${NOMES[i]}: a frente não mergulha (${q.mergulho.toFixed(2)}°)`);
  });
  const areia = await no('areia', Q => para(Q, 'ESPORTIVO GT'));
  assert.ok(areia.m > seco[1].m * 1.5, `esportivo na areia para em ${areia.m.toFixed(1)} m, no asfalto em ${seco[1].m.toFixed(1)}`);
});

it('curva: a carroceria inclina para FORA, na medida do carro, e o pneu tem limite', () => {
  const r = NOMES.map(n => {
    const f = P.roda(P.por(n, { x: -300, z: 120, kmh: 60 }), 5, t => ({ gas: t % 0.3 < 0.15 ? 1 : 0, dir: 1 })).slice(180);
    const g = f.reduce((s, q) => s + Math.abs(q.wy) * q.kmh / 3.6, 0) / f.length / 9.8;
    // virando à direita o corpo cai para a ESQUERDA: tombo negativo em torno de +X
    const tomba = f.reduce((s, q) => s + q.tomba, 0) / f.length;
    return { n, g, tomba };
  });
  for (const q of r) {
    assert.ok(q.g > 0.45 && q.g < 1.05, `${q.n}: ${q.g.toFixed(2)} g de curva`);
    assert.ok(q.tomba < -1 && q.tomba > -6, `${q.n} inclina ${q.tomba.toFixed(2)}° (para fora é negativo)`);
  }
  assert.ok(r[1].g > r[0].g && r[0].g > r[2].g, `quem segura mais: ${JSON.stringify(r)}`);
});

it('freio de mão solta a traseira, e o polegar traz de volta', () => {
  for (const n of NOMES) {
    const v = P.por(n, { x: -300, z: 120, kmh: 55 });
    let d = 0; const f = [];
    for (let i = 0; i < 300; i++) {
      const t = i / 60, contra = t > 2.5 ? 0 : -Math.max(-1, Math.min(1, (-d - 15) / 25));
      const c = t < 0.6 ? { px: 0.8, py: 0.2, mao: true } : { px: contra, py: 0.8 };
      f.push(P.roda(v, 1 / 60, () => c)[0]); d = f[i].deriva;
    }
    const pior = mx(f.filter(q => q.kmh > 12), 'deriva');
    assert.ok(pior > 14, `${n}: a traseira não saiu (${pior.toFixed(0)}°)`);
    assert.ok(pior < 65, `${n}: virou pião (${pior.toFixed(0)}°)`);
    assert.ok(mx(f.slice(-30), 'deriva') < 5, `${n}: não voltou (${f[299].deriva.toFixed(0)}°)`);
  }
});

it('ladeira de 16,5° na grama: parado fica, e sobe', async () => {
  const t = Math.tan(16.5 * Math.PI / 180);
  const Q = await pista({ pisoFixo: 'grama', altura: x => Math.max(0, Math.min(60, (x + 100) * t)) });
  for (const n of NOMES) {
    const v = Q.por(n, { x: -60, z: 120 }), p = Q.roda(v, 3), f = Q.roda(v, 6, () => ({ gas: 1 }));
    assert.ok(Math.abs(p[179].x - p[0].x) < 0.4, `${n} escorreu ${(p[179].x - p[0].x).toFixed(2)} m sem pedal`);
    assert.ok(f[359].x - f[0].x > 10, `${n} subiu só ${(f[359].x - f[0].x).toFixed(1)} m`);
  }
});

it('salto: voa, pousa de pé e segue andando', async () => {
  const Q = await pista({ pisoFixo: 'terra', altura: x => (x < 0 || x > 30 ? 0 : x < 25 ? x * 0.16 : 4 * (30 - x) / 5) });
  for (const n of NOMES) {
    const f = Q.roda(Q.por(n, { x: -90, z: 120, kmh: 60 }), 9, () => ({ gas: 1 }));
    assert.ok(f.filter(q => !q.chao).length > 30, `${n} não voou`);
    assert.ok(mx(f, 'tomba') < 35 && mx(f, 'arfa') < 45, `${n} capotou: tomba ${mx(f, 'tomba').toFixed(0)}° arfa ${mx(f, 'arfa').toFixed(0)}°`);
    // o pouso MORRE: caindo de 5 m, o corpo volta 0,11–0,16 m (batente elástico: 0,45–0,62)
    const alto = Math.max(...f.map(q => q.y)), pico = f.findIndex(q => q.y === alto), toca = f.findIndex((q, i) => i > pico && q.chao >= 2);
    const quique = Math.max(...f.slice(toca + 6).map(q => q.y)) - 0.5;
    assert.ok(quique < 0.35, `${n} quicou a ${quique.toFixed(1)} m depois de cair de ${(alto - 0.5).toFixed(1)}`);
    assert.ok(f[f.length - 1].chao >= 3, `${n} não terminou nas rodas`);
  }
});

it('72 Hz: o carro anda em TODO quadro, e a física não muda com a tela', async () => {
  const fim = [];
  for (const hz of [60, 72, 90]) {
    const Q = await pista({ pisoFixo: 'asfalto', hz }), f = Q.roda(Q.por('ESPORTIVO GT', reta), 6, () => ({ gas: 1 }));
    let pior = 0;
    for (let i = hz * 3; i < f.length; i++) { const e = f[i].kmh / 3.6 / hz; pior = Math.max(pior, Math.abs(f[i].x - f[i - 1].x - e) / e); }
    assert.ok(pior < 0.05, `a ${hz} Hz o passo do quadro erra ${(pior * 100).toFixed(0)} %`);
    fim.push(f[f.length - 1].x);
  }
  assert.ok(Math.max(...fim) - Math.min(...fim) < 1.5, `chegou a lugares diferentes: ${fim.map(x => x.toFixed(1))}`);
});

it('sem motorista a conta é a de fábrica: é a que o servidor confere no carro solto', () => {
  const v = P.por('ESPORTIVO GT', { x: -300, z: 120, kmh: 60 });
  P.state.driving = false;
  P.quadro(1 / 60);
  assert.equal(v.din.dirigido, false);
  const f = P.roda(v, 1), meu = v.vehicle.wheelInfos.map(w => w.brake);
  assert.ok(f[59].kmh < f[0].kmh, 'solto não freou');
  assert.ok(meu.every(b => b > 0), `o freio de estacionamento do carro solto sumiu: ${meu}`);
});

/* O carro que o motorista conseguiu parar na ladeira fica onde ele parou depois que ele desce. O freio de estacionamento
   era o mesmo impulso para os três: o caminhão (680 kg) escorria de 27° para cima e ia embora morro abaixo (1 km em
   5 min a 27°, 100 km/h a 35°), e o buggy (280 kg) tremia e andava de 1 a 4 m por minuto em ladeira de 15° a 35°. */
it('largado na ladeira, fica onde o motorista parou', async () => {
  const fora = [];
  for (const graus of [20, 30]) {
    const g = Math.tan(graus * Math.PI / 180), Q = await pista({ pisoFixo: 'terra', altura: x => g * x });
    for (const n of NOMES) for (const [rumo, yaw] of [['desce', Math.PI], ['de lado', Math.PI / 2], ['em diagonal', Math.PI / 4]]) {
      const v = Q.Car.vehicles.find(c => c.cfg.name === n), b = v.chassisBody;
      Q.Car.vehicles.forEach((o, i) => { if (o !== v) o.chassisBody.position.set(-560 + i * 12, Q.heightAt(-560 + i * 12, -560) + 0.75, -560); });
      Q.Car.setCur(v); Q.state.driving = true;
      b.position.set(0, 0.75, 0); b.quaternion.setFromAxisAngle(new Q.CANNON.Vec3(0, 1, 0), yaw);
      b.quaternion = new Q.CANNON.Quaternion().setFromAxisAngle(new Q.CANNON.Vec3(0, 0, 1), Math.atan(g)).mult(b.quaternion);
      b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.wakeUp();
      const f = Q.roda(v, 4);
      assert.ok(f[239].kmh < 2, `${n} a ${graus}° ${rumo}: nem com o motorista ele para (${f[239].kmh.toFixed(1)} km/h)`);
      const p0 = b.position.clone();
      Q.state.driving = false;
      Q.roda(v, 60);
      const d = Math.hypot(b.position.x - p0.x, b.position.z - p0.z);
      if (d > 0.5) fora.push(`${n} a ${graus}° ${rumo}: ${d.toFixed(1)} m`);
    }
  }
  assert.deepEqual(fora, [], `largado, andou sozinho em 1 min: ${fora.join('; ')}`);
});

it('largou o volante derrapando: a direção se alinha com o rumo e o carro não roda', async () => {
  const Q = await pista({ pisoFixo: 'grama' });
  // sem o retorno da direção o esportivo gira 53° e o caminhão 75°; com ele, 26° e 43°
  for (const [n, teto] of [['ESPORTIVO GT', 40], ['CAMINHÃO MILITAR', 58]]) {
    const f = Q.roda(Q.por(n, { x: -300, z: 120, kmh: 55 }), 4, t => (t < 0.6 ? { px: 0.8, py: 0.2, mao: true } : { px: 0, py: 0.8 }));
    const g = Math.abs(f[239].yaw - f[0].yaw) * 57.3;
    assert.ok(g < teto, `${n} girou ${g.toFixed(0)}° de mãos soltas`);
  }
});

/* Quem dirige por tecla ou polegar é tudo ou nada. O piloto daqui é assim: vira
   cheio para um lado ou para o outro, num S de raio 80 m (a estrada do jogo), na
   velocidade que pede 0,46 g, metade do que o asfalto segura. */
it('no S da estrada, na tecla, o carro não vira pêndulo nem sai da pista', async () => {
  const Q = await pista({ pisoFixo: 'asfalto' }), r = 80, passo = 2, eixo = [];
  let x = -400, z = 0, a = 0;
  for (const [curva, m] of [[0, 150], [1, 125], [-1, 170], [1, 125], [0, 60]])
    for (let s = 0; s < m; s += passo) { a += curva * passo / r; x += Math.cos(a) * passo; z += Math.sin(a) * passo; eixo.push([x, z]); }
  for (const n of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR']) {
    const v = Q.por(n, { x: -400, z: 0, kmh: 60 });
    let k = 0, fora = 0, giro = 0, c = { gas: 1 };
    for (let i = 0; i < 60 * 50 && k < eixo.length - 25; i++) {
      const f = Q.roda(v, 1 / 60, () => c)[0], d = j => Math.hypot(eixo[j][0] - f.x, eixo[j][1] - f.z);
      while (k < eixo.length - 25 && d(k + 1) < d(k)) k++;
      fora = Math.max(fora, d(k)); giro = Math.max(giro, Math.abs(f.wy));
      const vel = f.kmh / 3.6, o = eixo[Math.min(eixo.length - 1, k + Math.round((5 + vel * 0.55) / passo))], g = v.group.quaternion;
      const fx = 1 - 2 * (g.y * g.y + g.z * g.z), fz = 2 * (g.x * g.z - g.w * g.y), dx = o[0] - f.x, dz = o[1] - f.z, erro = Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz);
      c = { gas: vel < 19 ? 1 : 0, freio: vel > 20 ? 1 : 0, dir: erro > 0.025 ? 1 : 0, esq: erro < -0.025 ? 1 : 0 };
      if (fora > 20) break;
    }
    console.log(`      ${n}: ${fora.toFixed(1)} m do eixo, giro máximo ${giro.toFixed(2)} rad/s`);
    assert.ok(k >= eixo.length - 25 && fora < 3.5, `${n} saiu da pista: ${fora.toFixed(1)} m do eixo`);
    assert.ok(giro < 0.9, `${n} balança a ${giro.toFixed(2)} rad/s numa curva que pede 0,24`);
  }
});

it('já entra dirigindo: pedal no fundo ao sentar, e o carro anda em meio segundo', async () => {
  const Q = await pista({ pisoFixo: 'grama' });
  for (const n of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR']) {
    const v = Q.por(n, { x: -300, z: 0 });
    Q.Car.embarcar();
    const f = Q.roda(v, 0.5, () => ({ gas: 1 }));
    assert.ok(f[f.length - 1].kmh > 5, `${n}: ${f[f.length - 1].kmh.toFixed(1)} km/h em 0,5 s`);
  }
});

/* Âncora: a conta de Coulomb. Raspando na barra a θ, o carro perde a parte da
   velocidade que ia para dentro dela e, pelo atrito, no máximo µ vezes isso. O
   cannon-es limita o atrito em FORÇA e aplica como IMPULSO: 60 vezes demais. A 8°, de
   80 km/h sobravam 24, em qualquer muro. */
it('raspar no guarda-corpo faz deslizar; bater de frente para; de teto, arrasta', async () => {
  const Q = await pista({ pisoFixo: 'asfalto' }), C = Q.CANNON, MU = 0.3;
  const barra = new C.Body({ mass: 0, shape: new C.Box(new C.Vec3(70, 0.6, 0.09)) }), muro = new C.Body({ mass: 0, shape: new C.Box(new C.Vec3(0.3, 2, 20)) });
  barra.position.set(-240, 0.6, 106); muro.position.set(-240, 1, -100);
  for (const b of [barra, muro]) { b.updateAABB(); Q.world.addBody(b); }
  for (const n of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR']) {
    for (const g of [8, 15, 25]) {
      const t = g / 180 * Math.PI, v = Q.por(n, { x: -297, z: 103, yaw: -t, kmh: 80 }), k = Q.roda(v, 1.5, () => ({ px: 0, py: 0.3 })).map(q => q.kmh);
      const i = k.findIndex((x, j) => j > 1 && k[j - 1] - x > 0.8), sobra = k[i + 12] / k[i - 1], conta = Math.cos(t) - MU * Math.sin(t);
      console.log(`      ${n} a ${g}°: sobra ${(sobra * 100).toFixed(0)} % da velocidade (Coulomb: ${(conta * 100).toFixed(0)} %)`);
      assert.ok(i > 0 && sobra > conta - 0.17 && sobra < conta + 0.08, `${n} a ${g}°: sobra ${sobra}, a conta dá ${conta}`);
    }
    const f = Q.roda(Q.por(n, { x: -252, z: -100, kmh: 60 }), 1.2, () => ({ gas: 1 }));
    assert.ok(f[f.length - 1].x < -240 && f[f.length - 1].kmh < 12, `${n} de frente no muro: ${f[f.length - 1].kmh} km/h em x ${f[f.length - 1].x}`);
    const v = Q.por(n, { x: -300, z: 0 }), b = v.chassisBody; Q.state.driving = false;
    b.position.y += 1; b.quaternion.setFromEuler(Math.PI, 0, 0); b.velocity.set(12, 0, 0); b.angularVelocity.setZero(); b.wakeUp();
    let toque = 0; for (; toque < 60 && !Q.world.contacts.some(c => c.bi === b || c.bj === b); toque++) Q.quadro();
    const v0 = b.velocity.x; for (let i = 0; i < 8; i++) Q.quadro();
    console.log(`      ${n} cai de teto a ${v0.toFixed(1)} m/s: 8 quadros depois do toque, ${b.velocity.x.toFixed(1)}`);
    assert.ok(toque < 60 && b.velocity.x > v0 * 0.6 && b.velocity.x < v0 * 0.98, `${n} de teto: ${v0} → ${b.velocity.x} m/s`);
  }
});

/* A barra do jogo é feita de caixas de 6 m. Régua: a MESMA raspada numa barra inteira, sem
   emenda nenhuma. Em 17 % delas o bico achava a ponta escondida da peça seguinte e o carro
   parava seco no meio da barra lisa. A ponta DE VERDADE continua parando. */
it('na emenda do guarda-corpo o carro não engancha, e não atravessa', async () => {
  const fita = {}, barra = async n => {
    const Q = await pista({ pisoFixo: 'asfalto' }), C = Q.CANNON, L = 144 / n;
    for (let i = 0; i < n; i++) { const b = new C.Body({ mass: 0, shape: new C.Box(new C.Vec3(L / 2 + (n > 1 ? 0.05 : 0), 0.6, 0.09)) }); b.userData = { sourceId: 'pista' }; b.position.set(-303 + L * (i + 0.5), 0.6, 106); b.updateAABB(); Q.world.addBody(b); }
    return Q;
  };
  const pecas = await barra(24);
  for (const [nome, Q] of [['pecas', pecas], ['inteira', await barra(1)]]) {
    fita[nome] = [];
    for (const n of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR']) for (const g of [8, 15, 20, 25]) for (const kmh of [60, 80, 95, 110]) for (const dx of [0, 2, 4]) {
      const f = Q.roda(Q.por(n, { x: -297 + dx, z: 102.5, yaw: -g / 180 * Math.PI, kmh }), 1, () => ({ px: 0.4, py: 0.5 }));
      fita[nome].push({ caso: `${n} a ${g}° e ${kmh} km/h`, min: Math.min(...f.map(q => q.kmh)), z: Math.max(...f.map(q => q.z)) });
    }
  }
  const ruim = fita.pecas.filter((q, i) => q.min < fita.inteira[i].min * 0.6), fora = fita.pecas.filter(q => q.z > 106);
  const pior = fita.pecas.map((q, i) => q.min / fita.inteira[i].min).sort((a, b) => a - b)[0];
  console.log(`      ${fita.pecas.length} raspadas: ${ruim.length} engancharam, ${fora.length} atravessaram; a pior guarda ${(pior * 100).toFixed(0)} % da velocidade da barra inteira`);
  assert.equal(ruim.length, 0, ruim.slice(0, 5).map(q => `${q.caso}: ${q.min.toFixed(0)}`).join('; '));
  assert.equal(fora.length, 0);
  const f = pecas.roda(pecas.por('BUGGY', { x: -318, z: 106, kmh: 60 }), 1.5, () => ({ gas: 1 }));
  assert.ok(f.at(-1).x < -303 && f.at(-1).kmh < 20, `de frente na ponta da barra passou: x ${f.at(-1).x}, ${f.at(-1).kmh} km/h`);
});

/* A tela de quem dirige de headset (js/xr/xrveiculo.js). Uma piscada por toque, com o
   carro deslizando na barra a 80 km/h, é dirigir às cegas. */
it('raspar não apaga a vista; de frente apaga uma vez, e só de novo depois de solto', async () => {
  const { criarPiscaDoTranco } = await import('../js/xr/xrveiculo.js');
  const Q = await pista({ pisoFixo: 'asfalto' }), C = Q.CANNON;
  // a barra do jogo é feita de peças: cada uma é um corpo, e cada corpo avisa o toque
  for (let i = 0; i < 24; i++) { const b = new C.Body({ mass: 0, shape: new C.Box(new C.Vec3(3, 0.6, 0.09)) }); b.userData = { sourceId: 'pista' }; b.position.set(-300 + i * 6, 0.6, 106); b.updateAABB(); Q.world.addBody(b); }
  const muro = new C.Body({ mass: 0, shape: new C.Box(new C.Vec3(0.3, 2, 20)) }); muro.position.set(-240, 1, -100); muro.updateAABB(); Q.world.addBody(muro);
  // a trava: dez pancadas em 3 s sem desgrudar, e dez pousos de duna, são UMA piscada; solto 1 s, arma de novo
  for (const forte of [{ batida: 12, frente: 1, pouso: 0, encosta: true }, { batida: 0, frente: 0, pouso: 9, encosta: false }]) {
    const pisca = criarPiscaDoTranco(), nada = { batida: 0, frente: 0, pouso: 0, encosta: forte.encosta }; let n = 0;
    for (let i = 0; i < 216; i++) if (pisca(i % 21 ? nada : forte, 1 / 72)) n++;
    assert.equal(n, 1, `${n} piscadas em 3 s de pancadas seguidas`);
    for (let i = 0; i < 80; i++) pisca({ ...nada, encosta: false }, 1 / 72);
    assert.ok(pisca(forte, 1 / 72), 'solto por 1,1 s, a pancada nova não piscou');
  }
  const roda = (v, s, f) => { const pisca = criarPiscaDoTranco(); let n = 0, toques = 0, maior = 0;
    for (let i = 0; i < s * 60; i++) { Q.roda(v, 1 / 60, () => f(i / 60)); const E = v.eventos; if (E.batida) toques++; maior = Math.max(maior, E.batida); if (pisca(E, 1 / 60)) n++; }
    return { n, toques, maior }; };
  for (const n of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR']) {
    for (const [g, kmh] of [[8, 110], [15, 110], [25, 80]]) {
      const t = g / 180 * Math.PI, r = roda(Q.por(n, { x: -297, z: 103, yaw: -t, kmh }), 3, () => ({ px: 0.4, py: 0.5 }));
      console.log(`      ${n} raspando a ${g}°: ${r.toques} toques, o maior de ${r.maior.toFixed(1)} m/s, ${r.n} piscadas`);
      assert.ok(r.toques > 0, `${n} a ${g}° não encostou`); assert.equal(r.n, 0, `${n} raspando a ${g}°: ${r.n} piscadas`);
    }
    const f = roda(Q.por(n, { x: -262, z: -100, kmh: 60 }), 3, () => ({ gas: 1 }));
    const dois = roda(Q.por(n, { x: -262, z: -100, kmh: 60 }), 12, s => (s < 1.5 ? { gas: 1 } : s < 5 ? { freio: 1 } : { gas: 1 }));
    console.log(`      ${n} de frente: ${f.n} piscada; dá ré e bate outra vez: ${dois.n}`);
    assert.equal(f.n, 1); assert.equal(dois.n, 2, `${n}: ré e nova pancada piscaram ${dois.n} vezes`);
  }
});

/* A estrada do jogo (relevo da semente), 1 km de curvas e descida, com o volante nas
   mãos: piloto que reage 0,2 s depois e gira o braço a 4,5 rad/s, como gente. Sem força
   de retorno, o buggy e o caminhão serpenteavam até escapar. */
it('com as mãos no volante, o carro fica na estrada; e o freio de mão ainda faz derrapar', async () => {
  const { mundoReal } = require('./helpers/pve-mundo');
  const { t } = await mundoReal(424242), E = t.estrada, V = E.circuito, L = E.comprimento, P = s => E.pontoEm(((s % L) + L) % L, V), HZ = 72;
  const Q = await pista({ altura: (x, z) => (Math.abs(x) > 550 || Math.abs(z) > 550 ? 0 : t.heightAt(x, z)), hz: HZ });
  Q.Car.pisos.ligar((x, z) => { const q = E.em(x, z); return q && q.d <= E.PISTA.MEIA ? 'pista' : 'grama'; });
  for (const n of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR']) {
    let s = 1000, giro = 0, pior = 0, soma = 0, k = 0, vmax = 0; const fila = [], a = P(s), v = Q.por(n, { x: a.x, z: a.z, yaw: Math.atan2(-a.tz, a.tx), kmh: 30 }), b = v.chassisBody;
    for (; s < 2150 && k < HZ * 120; k++) {
      const q = E.em(b.position.x, b.position.z);
      if (!q || q.d > 12) { pior = 99; break; }
      if (q.via === 0) s = q.s;
      pior = Math.max(pior, q.d); soma += q.d * q.d;
      const vel = Math.hypot(b.velocity.x, b.velocity.z), o = P(s + 5 + vel * 0.55), g = b.quaternion; vmax = Math.max(vmax, vel * 3.6);
      let lim = 80 / 3.6; for (let d = 0; d < 170; d += 6) lim = Math.min(lim, Math.sqrt(4.5 / Math.max(Math.abs(P(s + d).curva), 1e-4) + 6 * Math.max(0, d - 8)));
      const fx = 1 - 2 * (g.y * g.y + g.z * g.z), fz = 2 * (g.x * g.z - g.w * g.y), dx = o.x - b.position.x, dz = o.z - b.position.z;
      fila.push(-Math.atan(5.72 * Math.sin(Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz)) / Math.hypot(dx, dz)) / Math.min(v.cfg.steer, 18.4 / (vel * vel) + 0.12));
      const quer = fila.length > 0.2 * HZ ? fila.shift() : 0;
      giro = Math.max(-1, Math.min(1, giro + Math.max(-2.25 / HZ, Math.min(2.25 / HZ, quer - giro))));
      v.maos = { volante: giro, gas: vel < lim ? Math.min(1, 0.35 + (lim - vel) * 0.4) : 0, freio: vel > lim * 1.05 ? Math.min(1, (vel - lim) * 0.35) : 0 };
      Q.roda(v, 1 / HZ);
    }
    console.log(`      ${n}: até ${vmax.toFixed(0)} km/h, ${Math.sqrt(soma / k).toFixed(2)} m do eixo em média, pior ${pior.toFixed(1)} m`);
    assert.ok(pior < 3.5 && Math.sqrt(soma / k) < 0.9, `${n}: ${pior} m do eixo`);
    v.maos = null;
  }
  const R = await pista({ pisoFixo: 'asfalto' }), v = R.por('BUGGY', { x: -300, z: 0, kmh: 60 });
  let deriva = 0;
  for (let i = 0; i < 90; i++) { v.maos = { volante: 1, gas: 0, freio: 0 }; deriva = Math.max(deriva, Math.abs(R.roda(v, 1 / 60, () => ({ mao: 1 }))[0].deriva)); }
  v.maos = null;
  console.log(`      freio de mão no talo do volante: ${deriva.toFixed(0)}° de deriva`);
  assert.ok(deriva > 20, `não derrapa: ${deriva}°`);
});

/* O caminhão subiu o bico num canteiro da cidade e não saía mais, nem de ré: a roda da frente, sem peso, disparava a 35 rad/s,
   a média das quatro dizia ao motor que ele estava no corte, e as de trás, no chão e com carga, não recebiam força nenhuma. */
it('com a barriga num degrau e a frente suspensa, as rodas de trás tiram o carro dali', async () => {
  const Q = await pista({ pisoFixo: 'asfalto' }), C = Q.CANNON;
  for (const n of NOMES) for (const [onde, pedal, sinal] of [['a frente suspensa, de ré', { freio: 1 }, -1], ['a frente suspensa, para a frente', { gas: 1 }, 1]]) {
    const v = Q.por(n, { x: -300, z: 120 }), b = v.chassisBody, y0 = b.position.y, fundo = b.shapes[0].halfExtents.y - b.shapeOffsets[0].y, eixo = v.cfg.wheelsVis[0][0];
    const topo = y0 - fundo + 0.22, degrau = new C.Body({ mass: 0, shape: new C.Box(new C.Vec3(0.35, topo / 2, 1.2)) });
    degrau.position.set(-300 + eixo * 0.55, topo / 2, 120); degrau.updateAABB(); Q.world.addBody(degrau);
    b.position.y += 0.4; b.wakeUp(); Q.roda(v, 1.5);
    const W = v.din.tele.rodas, peso = W.map(q => q.N), x = b.position.x, f = Q.roda(v, 2.5, () => pedal), anda = (f[f.length - 1].x - x) * sinal;
    console.log(`      ${n}, ${onde}: ${anda.toFixed(1)} m em 2,5 s (peso ${peso.map(p => p | 0)} de ${b.mass * 9.82 | 0})`);
    Q.world.removeBody(degrau);
    assert.ok(peso[0] + peso[1] < (peso[2] + peso[3]) * 0.2, `cenário: ${peso}`);
    if (sinal > 0 && n === 'CAMINHÃO MILITAR') continue;   // a caixa baixa do caminhão bate de face no degrau: para a frente não é encalhe, é parede
    assert.ok(anda > 1.5, `${n}, ${onde}: andou ${anda.toFixed(2)} m`);
  }
});
