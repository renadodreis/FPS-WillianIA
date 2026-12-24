/* AS MÃOS NO VOLANTE E O CORPO AO VOLANTE, em Node. A régua é geometria: onde a
   mão está em volta do aro, e se o punho do braço chega na mão. */
'use strict';
const { it, before } = require('node:test');
const assert = require('node:assert/strict');
const { pista } = require('./helpers/pista.js');
let X, T3, Mot;
before(async () => { X = await import('../js/xr/xrvolante.js'); T3 = await import('three'); Mot = await import('../js/motorista.js'); });
const R = 0.17, no = (ang, aperta, r = R, z = 0) => ({ x: Math.cos(ang) * r, y: Math.sin(ang) * r, z, aperta });

it('fechar a mão no aro pega, girar a mão gira o aro um para um, soltar devolve', () => {
  const V = X.criarVolanteXR(), q = (e, d) => V.quadro([null, e || null], R, 0, 1 / 72);
  assert.equal(q(no(0, false)), null, 'mão aberta não dirige');
  q(no(0, true));
  assert.ok(V.maos[1].pegou && V.seguro);
  let p; for (let k = 1; k <= 30; k++) p = q(no(k * 0.03, true));
  assert.ok(Math.abs(V.giro - 0.9) < 1e-6, `mão girou 0,900 rad e o aro ${V.giro.toFixed(3)}`);
  assert.ok(p > 0.3 && p < 0.6, `pedido ${p}`);
  for (let k = 0; k < 90; k++) p = q(no(0.9, false));
  assert.equal(p, null);
  assert.ok(Math.abs(V.giro) < 0.01, 'solto, o aro volta com a roda');
});

it('duas mãos: vale a média; trocar de mão não dá tranco; passa de ±180° sem pular', () => {
  const V = X.criarVolanteXR(), q = (a, b) => V.quadro([a, b], R, 0, 1 / 72);
  q(no(Math.PI, false), no(0, false)); q(no(Math.PI, true), no(0, true));
  for (let k = 1; k <= 20; k++) q(no(Math.PI + k * 0.04, true), no(k * 0.04, true));
  assert.ok(Math.abs(V.giro - 0.8) < 1e-6, `aro ${V.giro}`);
  q(no(Math.PI + 0.8, false), no(0.8, true));                  // solta a esquerda
  assert.ok(Math.abs(V.giro - 0.8) < 1e-6, 'soltar uma mão mexeu no aro');
  q(no(-0.4, true), no(0.8, true));                            // pega com ela em outro lugar
  assert.ok(Math.abs(V.giro - 0.8) < 1e-6, 'pegar em outro ponto mexeu no aro');
});

it('mão fechada que PASSA pelo aro não agarra, longe não pega, e puxada demais escapa', () => {
  const V = X.criarVolanteXR(), q = e => V.quadro([null, e], R, 0, 1 / 72);
  q(no(0, true, 0.6)); q(no(0, true));
  assert.equal(V.seguro, false, 'agarrou com a mão já fechada');
  q(no(0, false)); q(no(0, true, R, 0.2));
  assert.equal(V.seguro, false, 'agarrou a 20 cm');
  q(no(0, false)); q(no(0, true));
  assert.equal(V.seguro, true);
  q(no(0, true, R + 0.4));
  assert.equal(V.seguro, false, 'a mão a 40 cm continua presa');
});

it('o aro seguro e os gatilhos dirigem de verdade, e largados o analógico manda', async () => {
  const P = await pista({ pisoFixo: 'asfalto' }), v = P.por('BUGGY', { x: -400, z: 120 });
  v.maos = { volante: null, gas: 1, freio: 0 };
  let f = P.roda(v, 2);
  assert.ok(f[119].kmh > 20, `gatilho cheio por 2 s: ${f[119].kmh.toFixed(0)} km/h`);
  v.maos = { volante: 0.6, gas: 0.4, freio: 0 };
  f = P.roda(v, 1.5);
  const g = (f[89].yaw - f[0].yaw) * 57.3;
  assert.ok(g > 25, `aro 60 % à esquerda por 1,5 s virou ${g.toFixed(0)}° (positivo = esquerda)`);
  v.maos = { volante: null, gas: 0, freio: 1 };
  f = P.roda(v, 0.8);
  assert.ok(f[47].kmh < f[0].kmh - 12, 'o gatilho esquerdo não freou');
  v.maos = { volante: null, gas: 0, freio: 0 };
  f = P.roda(v, 2, () => ({ px: 0.9, py: 0.7 }));
  const d = Math.atan2(Math.sin(f[119].yaw - f[0].yaw), Math.cos(f[119].yaw - f[0].yaw)) * 57.3;
  assert.ok(d < -20, `largado o volante, o analógico à direita virou ${d.toFixed(0)}° (${f[0].kmh.toFixed(0)}→${f[119].kmh.toFixed(0)} km/h)`);
});

it('o corpo: punho chega na mão em toda volta, a mão anda COM o aro, e o pé freia', () => {
  const M = Mot.criarMotoristas();
  for (const [nome, pos, r] of [['BUGGY', [0.466, 0, -0.33], 0.13], ['ESPORTIVO GT', [0.2, 0.1, -0.33], 0.165], ['CAMINHÃO MILITAR', [0.88, 0.96, -0.2], 0.18]]) {
    const group = new T3.Group(), aro = new T3.Group();
    aro.position.set(...pos); aro.rotation.set(0, -Math.PI / 2, 0); aro.rotateX(-0.38); group.add(aro);
    group.position.set(120, 7, -40); group.rotation.set(0.1, 2, 0.05);      // longe da origem e torto
    const v = { cfg: { name: nome }, group };
    let antes = null;
    for (const giro of [-2, -1, 0, 0.7, 1.4]) {
      const c = M.pousar(v, { no: aro, r }, { giro });
      group.updateMatrixWorld(true);
      for (const L of c.lados) {
        const punho = new T3.Vector3(0, 0.265, 0).applyMatrix4(L.ante.matrixWorld), mao = new T3.Vector3().setFromMatrixPosition(L.mao.matrixWorld);
        assert.ok(punho.distanceTo(mao) < 0.1, `${nome} giro ${giro}: antebraço acaba a ${(punho.distanceTo(mao) * 100).toFixed(1)} cm da mão`);
        const l = aro.worldToLocal(mao.clone());
        assert.ok(Math.abs(Math.hypot(l.x, l.y) - r) < 1e-3 && Math.abs(l.z) < 1e-3, `${nome}: mão fora do aro`);
        assert.ok(L.cotovelo > 35 && L.cotovelo < 172, `${nome} giro ${giro}: cotovelo a ${L.cotovelo.toFixed(0)}°`);
      }
      // quem desce acompanha até o fim; quem sobe acompanha e para antes do alto do aro,
      // onde tapava o velocímetro (test/car-vista-painel)
      const [e, d] = c.lados.map(L => L.ang);
      if (antes) {
        if (giro > -1) assert.ok(e > antes[0], 'a mão esquerda não acompanhou o aro');
        if (giro < 1) assert.ok(d > antes[1], 'a mão direita não acompanhou o aro');
      }
      assert.ok(d < 0.9 && e > Math.PI - 0.9, `${nome} giro ${giro}: mão no alto do volante, na frente do visor`);
      antes = [e, d];
    }
    const c = M.de(v), z0 = c.pe.position.z;
    for (let i = 0; i < 60; i++) M.pousar(v, { no: aro, r }, { freio: 1 });
    assert.ok(z0 - c.pe.position.z > 0.1, 'o pé direito não foi para o freio');
    M.levantar(v); assert.equal(c.raiz.visible, false);
    let tris = 0; c.raiz.traverse(m => { if (m.isMesh) tris += m.geometry.attributes.position.count / 3; });
    assert.ok(tris < 7500, `${tris} triângulos por motorista`);
  }
});

it('mão parada, aro parado: a roda puxando não arranca o volante da mão', () => {

  const V = X.criarVolanteXR();
  V.quadro([null, no(0.2, false)], R, 0, 1 / 72); V.quadro([null, no(0.2, true)], R, 0, 1 / 72);
  for (let i = 0; i < 500; i++) V.quadro([null, no(0.2, true)], R, 1, 1 / 72);
  assert.ok(Math.abs(V.giro) < 1e-9, 'o aro andou com a mão parada');
});

it('o chão nas mãos: grama sacode mais que asfalto, parado cala, e qualquer aviso passa por cima', async () => {
  const { planoDePulso, PRIORIDADE } = await import('../js/xr/xrhaptics.js'), { PISOS } = await import('../js/pisos.js');
  const em = (piso, vel, deslize = 0) => { const p = planoDePulso('estrada', { aspero: PISOS[piso].aspero, vel, rpm: 0.5, deslize }); return p.length ? p[0].intensidade : 0; };
  assert.ok(em('grama', 15) > em('asfalto', 15) * 2, `grama ${em('grama', 15)} × asfalto ${em('asfalto', 15)}`);
  assert.ok(em('grama', 15) > em('grama', 3), 'não cresce com a velocidade');
  assert.ok(em('asfalto', 15, 1.8) > em('asfalto', 15) + 0.1, 'o pneu soltando não chega na mão');
  assert.ok(planoDePulso('estrada', { aspero: 0.02, vel: 40, rpm: 1, deslize: 3 }).every(p => p.ms < 90 && p.intensidade <= 0.55), 'pulso mais longo que o intervalo');
  for (const e of ['dano', 'tiro', 'pegar', 'batida', 'volante', 'coracao', 'ui-foco']) assert.ok(PRIORIDADE[e] > PRIORIDADE.estrada, `${e} não passa por cima da estrada`);
  assert.ok(planoDePulso('batida', { forca: 14 })[0].intensidade > planoDePulso('batida', { forca: 4 })[0].intensidade);
});

it('o banco de VR engole o tremor da grama e devolve curva, freada e ladeira como são', async () => {
  const { criarAssento } = await import('../js/xr/xrassento.js');
  const treme = y => { const v = y.slice(1).map((q, i) => (q - y[i]) * 72), a = v.slice(1).map((q, i) => (q - v[i]) * 72 / 9.8); return Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length); };
  const P = await pista({ pisoFixo: 'grama', hz: 72 });
  for (const [n, olho] of [['BUGGY', [0.15, 0.36, -0.33]], ['ESPORTIVO GT', [-0.32, 0.36, -0.33]], ['CAMINHÃO MILITAR', [0.55, 1.32, -0.2]]]) {
    const A = criarAssento(), y = P.roda(P.por(n, { x: -400, z: 120, kmh: 50 }), 4, () => ({ gas: 1 }), olho).map(q => q.olho.y), d = y.map(q => A.quadro(q, 1 / 72));
    const duro = treme(y), mole = treme(y.map((q, i) => q + d[i]));
    assert.ok(mole < duro * 0.5 && mole < 0.16, `${n}: tremor na vista ${mole.toFixed(3)} g (rígido ${duro.toFixed(3)})`);
    assert.ok(Math.max(...d.slice(36).map(Math.abs)) < 0.015, `${n}: o olho saiu ${(Math.max(...d.slice(36).map(Math.abs)) * 100).toFixed(1)} cm do banco`);
  }
  // subida longa a 3 m/s: assentado, o olho está no lugar; e um tranco nunca passa do curso
  const B = criarAssento(); let x = 0;
  for (let i = 0; i < 300; i++) x = B.quadro(i * 3 / 72, 1 / 72);
  assert.ok(Math.abs(x) < 1e-3, `na ladeira o olho ficou ${(x * 100).toFixed(1)} cm fora`);
  // de ponta a ponta, menos que os 3 cm que o xr-veiculo-banco aceita dentro da cabine
  const t = Array.from({ length: 100 }, (_, i) => B.quadro(12.5 - (i % 2) * 0.4, 1 / 72));
  assert.ok(Math.max(...t) - Math.min(...t) < 0.029, `no tranco o olho andou ${((Math.max(...t) - Math.min(...t)) * 100).toFixed(1)} cm`);
});

/* O JOGADOR SEGURA O AR: não sente o volante arfar, e a mão dele fica parada enquanto
   o carro sobe e desce. A vista do veículo de verdade, com um rig de mentira que faz
   o que o xrrig faz (piso = o que `quadro` devolve, rumo = o giro). Âncora: a pose
   do controle no mundo contra a da mão desenhada, no mesmo quadro. */
const RELEVO = { ondas: (x, z) => 0.5 * Math.sin(x / 7) + 0.25 * Math.sin(x / 3.1 + z / 5), morro: x => 6 * Math.sin(x / 22) };
async function maoParada(nome, altura, maos) {
  const { criarVistaVeiculo } = await import('../js/xr/xrveiculo.js');
  const P = await pista({ pisoFixo: 'grama', hz: 72, altura }), T = P.THREE, v = P.por(nome, { x: -400, z: 120, kmh: 45 });
  v.bodyRoot = new T.Group(); v.group.add(v.bodyRoot);
  const rig = new T.Object3D(), camera = new T.Object3D(), punhos = { left: new T.Object3D(), right: new T.Object3D() };
  camera.position.set(0, 1.6, 0); rig.add(camera, punhos.left, punhos.right);
  const XR = { rig, presenting: true, giro: { yaw: 0, prefs: { modo: 'suave', passo: 30 } }, conforto: { piscar() {} }, punho: m => punhos[m] };
  const botoes = { left: 0, right: 0 }, fontes = ['left', 'right'].map(handedness => ({ handedness, gamepad: { get buttons() { return [{ value: handedness === 'right' ? 1 : 0 }, { pressed: !!botoes[handedness] }]; } } }));
  const agora = performance.now; let t = 1000; performance.now = () => t;
  try {
    const V = criarVistaVeiculo({ THREE: T, camera, XR, carro: () => ({ vehicles: P.Car.vehicles, group: v.group, cfg: v.cfg, atual: v, speedKmh: () => P.Car.speedKmh() }), heli: () => null, state: P.state, fontes: () => fontes });
    const quadro = () => { P.roda(v, 1 / 72); t += 1000 / 72; const a = V.quadro(); rig.position.copy(a); rig.rotation.y = XR.giro.yaw; rig.updateMatrixWorld(true); v.group.updateMatrixWorld(true); };
    for (let i = 0; i < 30; i++) quadro();
    const c = V.motoristas.de(v), noAro = (m, ang) => { const M = new T.Matrix4().copy(rig.matrixWorld).invert().multiply(v.group.matrixWorld).multiply(c.aroM); punhos[m].position.set(Math.cos(ang) * c.aro.r, Math.sin(ang) * c.aro.r, 0).applyMatrix4(M); };
    const pega = () => { for (const m of maos) noAro(m, m === 'left' ? Math.PI : 0); quadro(); for (const m of maos) botoes[m] = 1; quadro(); };
    pega();
    const erros = [], giros = [], aros = [], w = new T.Vector3(), q = new T.Vector3(), base = V.cabines.aro.no.position.clone(), g0 = V.volante.giro;
    for (let i = 0; i < 72 * 8; i++) {
      quadro();
      for (const m of maos) { w.setFromMatrixPosition(c.lados[m === 'left' ? 0 : 1].mao.matrixWorld); q.setFromMatrixPosition(punhos[m].matrixWorld); erros.push(w.distanceTo(q)); }
      giros.push(Math.abs(V.volante.giro - g0) * 57.3); aros.push(V.cabines.aro.no.position.distanceTo(base));
    }
    const pc = (l, k) => [...l].sort((a, b) => a - b)[Math.floor(l.length * k)];
    return { seguro: V.volante.seguro, p90: pc(erros, 0.9), max: Math.max(...erros), fantasma: Math.max(...giros), aro: Math.max(...aros), giro: V.volante.giro - g0 };
  } finally { performance.now = agora; }
}
it('mão parada no ar, carro arfando: o carro não vira sozinho e a mão desenhada fica com o controle', async () => {
  for (const nome of ['ESPORTIVO GT', 'CAMINHÃO MILITAR']) for (const rel in RELEVO) for (const maos of [['right'], ['left', 'right']]) {
    const r = await maoParada(nome, RELEVO[rel], maos), n = `${nome}, ${rel}, ${maos.length} mão(s)`;
    console.log(`      ${n}: mão a ${(r.p90 * 100).toFixed(1)} cm (p90; máx. ${(r.max * 100).toFixed(1)}), volante fantasma ${r.fantasma.toFixed(1)}°, aro cedeu ${(r.aro * 100).toFixed(1)} cm`);
    assert.ok(r.seguro, `${n}: a mão escapou do aro`);
    assert.ok(r.fantasma < 1, `${n}: o volante girou ${r.fantasma.toFixed(1)}° com a mão parada`);
    assert.ok(r.p90 < (rel === 'ondas' ? 0.045 : 0.09), `${n}: mão desenhada a ${(r.p90 * 100).toFixed(1)} cm do controle`);
  }
});
