/* ================================================================
   QA — PEGAR E SOLTAR A ARMA COM A SEGUNDA MÃO NÃO DÁ TRANCO NO CANO.

   O DEFEITO (dono: "segurar a arma está ruim"). A linha entre as mãos mandava
   na arma do aperto ao botão solto. Ninguém aperta parado: com a mão ainda a
   caminho (75 % do gesto) o cano levava 10,3° e ficava torto até largar; com a
   mão saindo 0,10 s antes de o botão largar, 10,8°, a 321°/s.

   O CENÁRIO é o de quem joga sentado: a mão esquerda sai do colo e vai ao
   guarda-mão em 0,40 s, com a curva de velocidade de um gesto humano (jerk
   mínimo), os dedos levam 0,12 s para abrir, e as duas mãos tremem. A mão
   direita aponta sempre para o mesmo lugar: tudo o que o cano sai dali é
   tranco. A ÂNCORA é a mira do modelo desenhado (alça → massa).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

const G = Math.PI / 180, HZ = 72, CAB = [0, 1.2, 0], D0 = [0.17, -0.36, -0.38], COLO = [-0.25, -0.55, -0.15];
const curva = x => { x = Math.max(0, Math.min(1, x)); return x * x * x * (10 - 15 * x + 6 * x * x); };
const mistura = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const guarda = (vao, giro = 0) => { const c = Math.cos(giro * G), s = Math.sin(giro * G); return [D0[0] - 0.03 * c - vao * s, D0[1] + vao * 0.12, D0[2] + 0.03 * s - vao * c]; };

describe('a segunda mão chega e sai sem girar a arma', () => {
  let T, W, WR, criar, rig, dir, esq, grip;
  before(async () => {
    globalThis.self = globalThis.self || globalThis;
    T = await import('three');
    const { createWeapons } = await import('../js/weapons.js'), { createWeaponRig } = await import('../js/weaponrig.js');
    const { createWeaponModels } = await import('../js/weaponmodels.js');
    ({ createXrWeapon: criar } = await import('../js/xr/xrweapon.js'));
    const cena = new T.Scene(), camera = new T.PerspectiveCamera(); rig = new T.Group(); cena.add(rig); rig.add(camera);
    W = createWeapons({ camera }); WR = createWeaponRig({ arsenal: W.arsenal, camera, weaponRoot: W.weaponRoot });
    await createWeaponModels({ arsenal: W.arsenal.map((g, i) => (i ? null : g)) }).ready;
    WR.attachComplements(W.arsenal[0]);
    [dir, esq] = [0, 1].map(() => { const m = { punho: new T.Group(), raio: new T.Group() }; rig.add(m.punho, m.raio); return m; });
    dir.punho.add(W.weaponRoot);
    grip = new T.Matrix4().compose(new T.Vector3(0.004, -0.0159, 0.0496), new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 4, 0, 0)), new T.Vector3(1, 1, 1));
  });

  /* f(t) → { esq, aperta, forca, pulso }: devolve, por quadro, para onde o cano aponta (yaw em °, + = esquerda) e o desvio do rumo do pulso parado */
  function roda(f, seg) {
    const X = criar({ THREE: T, WeaponRig: WR, arsenal: W.arsenal }), gun = W.arsenal[0], cab = new T.Vector3(...CAB), out = [];
    const gq = new T.Quaternion().setFromRotationMatrix(grip), gp = new T.Vector3().setFromMatrixPosition(grip);
    const olhos = [-1, 1].map(s => { const m = new T.Matrix4().setPosition(s * 0.032, 1.2, 0); return { matrix: m, matrixWorld: m }; });
    const trem = (t, k) => [1.3, 2.7, 4.1, 6.7, 8.9].reduce((s, h, i) => s + Math.sin(6.283 * h * t + k * 1.7 + i * i), 0) * 0.63;
    for (let n = -72; n < seg * HZ; n++) {
      const t = n / HZ, c = f(t);
      const q = new T.Quaternion().setFromEuler(new T.Euler(trem(t, 0) * 0.22 * G, ((c.pulso || 0) + trem(t, 1) * 0.22) * G, 0, 'YXZ'));
      dir.punho.position.set(...D0).add(cab); dir.punho.quaternion.copy(q).multiply(gq);
      dir.raio.quaternion.copy(q); dir.raio.position.copy(dir.punho.position).sub(gp.clone().applyQuaternion(q));
      esq.punho.position.set(...c.esq).add(cab).add(new T.Vector3(trem(t, 2), trem(t, 3), trem(t, 4)).multiplyScalar(0.001)); esq.punho.quaternion.copy(gq);
      rig.updateMatrixWorld(true);
      X.aplicar({ gun, weaponRoot: W.weaponRoot, punho: dir.punho, raio: dir.raio, apoio: esq.punho, cabeca: cab, dt: 1 / HZ, t: t + 2, vista: new T.Quaternion(),
        olhos, rig, apoioBotao: !!c.aperta && n > -40, apoioForca: c.forca === undefined ? (c.aperta ? 1 : 0) : c.forca,
        xr: { getSession: () => ({ inputSources: [{ handedness: 'left', gripSpace: 1 }] }), getReferenceSpace: () => 1, getFrame: () => ({ getPose: () => ({ emulatedPosition: !!c.cego }) }) } });
      W.weaponRoot.updateMatrixWorld(true);
      const s = WR.activeSight(gun), u = new T.Vector3(...s.front).applyMatrix4(gun.group.matrixWorld).sub(new T.Vector3(...s.eye).applyMatrix4(gun.group.matrixWorld)).normalize();
      out.push({ t, yaw: Math.atan2(-u.x, -u.z) / G, fora: Math.acos(Math.min(1, -u.z)) / G, duas: X.duasMaos() });
    }
    return out;
  }
  const pico = (o, de) => Math.max(...o.filter(q => q.t >= de).map(q => q.fora));

  for (const vao of [0.18, 0.28]) {
    it(`apertar a 75 % do gesto, com ${vao * 100 | 0} cm entre as mãos: o cano não sai do lugar, e a arma ficou nas duas mãos`, t => {
      const o = roda(s => ({ esq: mistura(COLO, guarda(vao), curva((s - 1) / 0.4)), aperta: s > 1.3 }), 2.4), p = pico(o, 1.3);
      t.diagnostic(`pico ${p.toFixed(2)}°`);
      assert.ok(o[o.length - 1].duas, 'a segunda mão não pegou: nada medido');
      assert.ok(p < 2.5, `pegar levou o cano ${p.toFixed(1)}° para o lado`);
    });
  }
  it('a mão que sai 0,10 s antes de o botão largar não leva o cano junto', t => {
    const o = roda(s => ({ esq: mistura(guarda(0.28), COLO, curva((s - 1.5) / 0.4)), aperta: s < 1.6, forca: Math.max(0, Math.min(1, 1 - (s - 1.48) / 0.15)) }), 2.6), p = pico(o, 1.4);
    t.diagnostic(`pico ${p.toFixed(2)}°`);
    assert.ok(o.find(q => q.t > 1.4).duas && !o[o.length - 1].duas, 'o cenário não pegou ou não soltou');
    assert.ok(p < 2.5, `soltar levou o cano ${p.toFixed(1)}° para o lado`);
  });
  /* o outro lado: a linha continua mandando em quem segura */
  it('virar 30° em 0,35 s com as duas mãos, o pulso só a metade: o cano vira com as mãos', t => {
    const o = roda(s => { const g = 30 * curva((s - 0.8) / 0.35); return { esq: guarda(0.28, g), aperta: true, pulso: g / 2 }; }, 1.8), fim = o[o.length - 1].yaw;
    t.diagnostic(`virou ${fim.toFixed(1)}°`);
    assert.ok(Math.abs(fim - 30) < 2, `as mãos viraram 30° e o cano ${fim.toFixed(1)}°`);
  });
  it('o safanão só da mão esquerda (16° em 0,08 s, pulso parado) vale inteiro', t => {
    const o = roda(s => ({ esq: guarda(0.28, 16 * curva((s - 0.8) / 0.08)), aperta: true }), 1.6), fim = o[o.length - 1].yaw;
    t.diagnostic(`virou ${fim.toFixed(1)}°`);
    assert.ok(Math.abs(fim - 16) < 1.5, `as mãos viraram 16° e o cano ${fim.toFixed(1)}°`);
  });
  /* escorregar a mão pelo guarda-mão não é virar a arma: girava 13,4° até escapar
     com 7 cm entre as mãos, e 6,7° ao recolher as duas ao peito */
  for (const [nome, ate, fica] of [['recolher ao peito, de 28 para 14 cm', 0.14, true], ['escorregar até a arma escapar, a 7 cm', 0.07, false]]) {
    it(`${nome}: o cano não vira`, t => {
      const o = roda(s => ({ esq: guarda(0.28 - (0.28 - ate) * curva((s - 0.8) / 0.5)), aperta: true }), 2.4), p = pico(o, 0.8);
      t.diagnostic(`pico ${p.toFixed(2)}°`);
      assert.equal(o[o.length - 1].duas, fica, 'cenário: a mão devia ter ' + (fica ? 'ficado' : 'escapado'));
      assert.ok(p < 2, `o cano virou ${p.toFixed(1)}° sozinho`);
    });
  }
  for (const giro of [20, -20]) {
    it(`depois de escorregar 8 cm, virar ${giro}° com as mãos vira a arma`, t => {
      const o = roda(s => ({ esq: guarda(0.28 - 0.08 * curva((s - 0.6) / 0.3), giro * curva((s - 1.2) / 0.4)), aperta: true }), 2.2), v = o[o.length - 1].yaw - o.find(q => q.t >= 1.15).yaw;
      t.diagnostic(`virou ${v.toFixed(1)}°`);
      assert.ok(Math.abs(v - giro) < 2.5, `as mãos viraram ${giro}° e o cano ${v.toFixed(1)}°`);
    });
  }
  /* com o pulso parado quem voltava era a arma: 12,1° em quem virou 30° com as duas mãos */
  for (const vira of [20, 30]) {
    it(`soltar depois de virar ${vira}° com as mãos: a arma fica, e o pulso a traz de volta ao se mexer`, t => {
      const o = roda(s => { const g = vira * curva((s - 0.6) / 0.4);
        return { esq: s < 1.5 ? guarda(0.28, g) : COLO, aperta: s < 1.45, pulso: g * 0.6 - 40 * curva((s - 2.4) / 0.6) }; }, 3.6);
      const de = o.find(q => q.t >= 1.4).yaw, ate = o.filter(q => q.t >= 1.4 && q.t < 2.4), p = Math.max(...ate.map(q => Math.abs(q.yaw - de)));
      const sobra = Math.abs(o[o.length - 1].yaw - (vira * 0.6 - 40));
      t.diagnostic(`andou ${p.toFixed(2)}° sozinha; depois de o pulso virar 40°, sobra ${sobra.toFixed(2)}°`);
      assert.ok(Math.abs(de - vira) < 2 && !ate[ate.length - 1].duas, 'cenário: não virou com as mãos, ou não soltou');
      assert.ok(p < 2, `com o pulso parado a arma girou ${p.toFixed(1)}° sozinha`);
      assert.ok(sobra < 1.5, `o pulso virou 40° e a arma ainda está ${sobra.toFixed(1)}° fora dele`);
    });
  }
  /* uma mão tampa a outra das câmeras do headset: o aparelho inventa a posição por
     0,25 s, ela escorrega 3 cm e volta num quadro. O cano levava 5,4° e um tranco a 240°/s */
  it('rastreio perdido por 0,25 s: o cano fica, a arma não sai da mão, e depois a linha volta a mandar', t => {
    const o = roda(s => { const cego = s > 0.8 && s < 1.05, g = guarda(0.28, 20 * curva((s - 1.6) / 0.35));
      return { esq: [g[0] + (cego ? (s - 0.8) / 0.25 * 0.03 : 0), g[1], g[2]], aperta: true, cego }; }, 2.4);
    const p = Math.max(...o.filter(q => q.t >= 0.8 && q.t < 1.6).map(q => q.fora)), fim = o[o.length - 1];
    t.diagnostic(`pico ${p.toFixed(2)}°; depois virou ${fim.yaw.toFixed(1)}°`);
    assert.ok(o.every(q => q.t < 0 || q.duas), 'a arma saiu da mão');
    assert.ok(p < 2, `o rastreio perdido girou o cano ${p.toFixed(1)}°`);
    assert.ok(Math.abs(fim.yaw - 20) < 2.5, `as mãos viraram 20° e o cano ${fim.yaw.toFixed(1)}°`);
  });
  it('a mão volta a ser vista depois de 1,4 s, 3 cm ao lado num quadro só: o cano não pula', t => {
    const o = roda(s => { const cego = s > 0.4 && s < 1.8, g = guarda(0.28); return { esq: [g[0] + (cego ? Math.min(1, (s - 0.4) / 0.25) * 0.03 : 0), g[1], g[2]], aperta: true, cego }; }, 2.4), p = pico(o, 0.4);
    t.diagnostic(`pico ${p.toFixed(2)}°`);
    assert.ok(p < 2, `o cano girou ${p.toFixed(1)}°`);
  });
  for (const [nome, cego, vira] of [['que diz SEMPRE que adivinha (o emulador)', () => true, -0.4], ['que ficou 1 s sem ver a mão', s => s > 0.2, 1.6]]) {
    it(`aparelho ${nome}: as duas mãos continuam virando a arma`, t => {
      const o = roda(s => ({ esq: guarda(0.28, 20 * curva((s - vira) / 0.35)), aperta: true, cego: cego(s) }), 2.4), fim = o[o.length - 1].yaw;
      t.diagnostic(`virou ${fim.toFixed(1)}°`);
      assert.ok(Math.abs(fim - 20) < 2.5, `as mãos viraram 20° e o cano ${fim.toFixed(1)}°`);
    });
  }
  it('a mão que vai embora com o grip apertado leva a arma só até escapar', t => {
    const o = roda(s => ({ esq: mistura(guarda(0.28), [0, -0.45, -0.15], curva((s - 0.8) / 0.4)), aperta: true }), 2.4), u = o[o.length - 1];
    t.diagnostic(`pico ${pico(o, 0.8).toFixed(0)}°, no fim ${u.fora.toFixed(1)}°`);
    assert.equal(u.duas, false, 'a mão está no peito e a arma continua nela');
    assert.ok(u.fora < 1.5, `a arma parou ${u.fora.toFixed(1)}° fora do controle`);
  });
  it('quem só afrouxa o aperto, devagar, continua mandando na arma', t => {
    const o = roda(s => { const g = 10 * curva((s - 1.6) / 0.4); return { esq: guarda(0.28, g), aperta: true, forca: Math.max(0.5, 1 - Math.max(0, s - 0.5) * 0.7) }; }, 2.6), fim = o[o.length - 1].yaw;
    t.diagnostic(`virou ${fim.toFixed(1)}°`);
    assert.ok(Math.abs(fim - 10) < 1.5, `as mãos viraram 10° e o cano ${fim.toFixed(1)}°`);
  });
});
