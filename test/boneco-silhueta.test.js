/* ================================================================
   QA — a FORMA do soldado online (js/bonecoforma.js) contra as esferas de
   acerto e a pose do jogo.

   Parte visível que não recebe tiro é injustiça com quem atira; esfera sem
   corpo dentro é injustiça com quem leva. A régua é a sombra do boneco em 12
   rumos, em cm², contra a sombra das três esferas. A pose e as esferas são as
   do jogo: o trecho sai de br-game.js e roda aqui, não é cópia.

   O teto é o boneco de caixas que este substituiu, medido com esta mesma conta
   (média dos 12 rumos): fora das esferas 1 395 em pé, 2 258 correndo, 1 856
   agachado; esfera vazia 2 032, 2 184 e 1 533.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CAIXAS = { emPe: [1395, 2032], correndo: [2258, 2184], agachado: [1856, 1533] };

describe('soldado online: forma, pose e esferas de acerto', () => {
  let T, F, geo, jogo, pose;
  before(async () => {
    T = await import('three');
    F = await import('../js/bonecoforma.js');
    geo = F.montarPecas();
    const src = fs.readFileSync(path.join(__dirname, '..', 'br-game.js'), 'utf8');
    const ini = src.indexOf('const AGACHA = (() =>'), fim = src.indexOf('/* silhueta da arma remota por classe.');
    assert.ok(ini > 0 && fim > ini, 'a pose mudou de lugar em br-game.js');
    jogo = new Function('MP', `${src.slice(ini, fim)}; return { poseAgachado, esferasDoCorpo };`)({ criarBonecos: F });
    const raios = [...src.slice(src.indexOf('sphCache: ['), src.indexOf('hitSpheres() {')).matchAll(/r: ([\d.]+)/g)].map(m => +m[1]);
    assert.equal(raios.length, 3);
    jogo.esferas = c => { const e = jogo.esferasDoCorpo(c); return [e.cabeca, e.tronco, e.pernas].map((q, i) => ({ ...q, r: raios[i] })); };
    /* o boneco como js/bonecos.js o monta, na pose que br-game.js escreve */
    pose = ({ classe = 'FUZIL', crouch = 0, sw = 0, golpe = false, chute = false } = {}) => {
      const no = (pai, x, y, z) => { const o = new T.Object3D(); o.position.set(x, y, z); if (pai) pai.add(o); return o; };
      const Q = F.QUADRIL, g = no(null, 0, 0, 0), upper = no(g, 0, Q, 0), armR = no(upper, 0.38, 1.36 - Q, 0), weapon = no(armR, ...F.ARMA_NO_BRACO);
      const c = { g, legL: no(g, -0.15, Q, 0), legR: no(g, 0.15, Q, 0), upper, armL: no(upper, -0.38, 1.36 - Q, 0), armR, weapon,
        head: no(upper, 0, F.PESCOCO - Q, 0), muzzle: no(weapon, 0, 0.01, -0.9), chute: no(g, 0, 0, 0), classe };
      weapon.visible = classe !== 'FACA'; c.chute.visible = chute;
      c.ossos = F.OSSOS.map(k => ['head', 'weapon', 'muzzle', 'chute'].includes(k) ? c[k].matrixWorld : new T.Matrix4());
      jogo.poseAgachado(c, crouch, sw);
      c.armL.rotation.x = -sw * 0.8; armR.rotation.x = golpe ? -1.6 : sw * 0.8;
      g.updateMatrixWorld(true); F.posar(c);
      return c;
    };
  });
  /* os vértices desenhados, no mundo, com o osso de cada um */
  function vertices(c, filtro = () => true) {
    const a = geo.attributes, v = [];
    for (let i = 0; i < a.position.count; i++) {
      const osso = F.OSSOS[a.aPeca.getX(i)], k = a.aPeca.getZ(i);
      v.push((k && F.CLASSES[k - 1] !== c.classe) || !filtro(osso, a.aPeca.getY(i)) ? null
        : new T.Vector3().fromBufferAttribute(a.position, i).applyMatrix4(c.ossos[a.aPeca.getX(i)]));
    }
    return v;
  }
  const corpo = o => !['weapon', 'muzzle', 'chute'].includes(o);
  const mao = (c, lado) => new T.Vector3(0, -0.32, 0).applyMatrix4(c.ossos[F.OSSOS.indexOf('fore' + lado)]);

  function sobra(c, crouch) {
    const N = 200, M = 2.6, v = vertices(c, corpo), ix = geo.index, E = jogo.esferas(crouch), RUMOS = 12;
    let fora = 0, vazia = 0;
    for (let z = 0; z < RUMOS; z++) {
      const az = z / RUMOS * Math.PI * 2, co = Math.cos(az), se = Math.sin(az), m = new Uint8Array(N * N);
      const P = v.map(p => p && [(p.x * co + p.z * se + M / 2) / M * N, (p.y + 0.3) / M * N]);
      for (let t = 0; t < ix.count; t += 3) {
        const [A, B, C] = [P[ix.getX(t)], P[ix.getX(t + 1)], P[ix.getX(t + 2)]];
        if (!A) continue;
        const ar = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
        if (!ar) continue;
        for (let y = Math.floor(Math.min(A[1], B[1], C[1])); y <= Math.max(A[1], B[1], C[1]); y++)
          for (let x = Math.floor(Math.min(A[0], B[0], C[0])); x <= Math.max(A[0], B[0], C[0]); x++) {
            const X = x + 0.5, Y = y + 0.5, u = ((C[0] - B[0]) * (Y - B[1]) - (C[1] - B[1]) * (X - B[0])) / ar;
            const w = ((A[0] - C[0]) * (Y - C[1]) - (A[1] - C[1]) * (X - C[0])) / ar;
            if (u >= 0 && w >= 0 && u + w <= 1) m[y * N + x] = 1;
          }
      }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const X = (x + 0.5) / N * M - M / 2, Y = (y + 0.5) / N * M - 0.3;
        const alvo = E.some(e => (X + e.f * se) ** 2 + (Y - e.y) ** 2 < e.r * e.r), tem = m[y * N + x] && Y > 0;
        if (tem && !alvo) fora++; else if (alvo && !tem) vazia++;
      }
    }
    const cm2 = (M / N) ** 2 * 1e4 / RUMOS;
    return [Math.round(fora * cm2), Math.round(vazia * cm2)];
  }

  it('sobra menos corpo fora das esferas que no boneco de caixas, e o erro somado não cresce', () => {
    for (const [nome, p] of Object.entries({ emPe: {}, correndo: { sw: 0.7 }, agachado: { crouch: 1 } })) {
      const [fora, vazia] = sobra(pose(p), p.crouch || 0), [f0, v0] = CAIXAS[nome];
      console.log(`  [${nome}] fora ${fora} (caixas ${f0}) · esfera vazia ${vazia} (caixas ${v0}) cm²`);
      assert.ok(fora <= f0 * 0.75, `${nome}: ${fora} cm² de corpo que não recebe tiro (caixas: ${f0})`);
      assert.ok(vazia <= v0 * 1.15, `${nome}: ${vazia} cm² de acerto no ar (caixas: ${v0})`);
      assert.ok(fora + vazia <= f0 + v0, `${nome}: o erro somado cresceu`);
    }
  });

  it('com arma, as duas mãos ficam nela em toda a passada; sem arma, pendem ao lado do corpo', () => {
    for (const classe of F.CLASSES.slice(0, 6)) for (const crouch of [0, 1]) for (const sw of [-0.7, 0, 0.7]) {
      const c = pose({ classe, crouch, sw }), arma = vertices(c, o => o === 'weapon').filter(Boolean);
      const local = c.weapon.matrixWorld.clone().invert(), caixa = new T.Box3().setFromPoints(arma.map(p => p.applyMatrix4(local)));
      for (const lado of ['L', 'R']) {
        const d = caixa.distanceToPoint(mao(c, lado).applyMatrix4(local));
        assert.ok(d < 0.05, `${classe} agachado ${crouch} passada ${sw}: mão ${lado} a ${(d * 100).toFixed(1)} cm da arma`);
      }
      const vao = mao(c, 'L').distanceTo(mao(c, 'R'));
      assert.ok(vao > 0.2, `${classe}: as duas mãos no mesmo lugar (${(vao * 100).toFixed(0)} cm)`);   // punho e guarda-mão
    }
    const c = pose({ classe: 'FACA' });
    for (const lado of ['L', 'R']) assert.ok(mao(c, lado).y < 0.95, `mão ${lado} vazia a ${mao(c, lado).y.toFixed(2)} m do chão`);
  });

  it('o golpe de faca vai para a frente', () => {
    const p = mao(pose({ classe: 'FACA', golpe: true }), 'R');
    assert.ok(p.z < -0.4, `a mão do golpe parou em z ${p.z.toFixed(2)} (a frente é −Z)`);
  });

  it('agachado as botas ficam debaixo do corpo e o topo não muda', () => {
    const alto = c => Math.max(...vertices(c, corpo).filter(Boolean).map(p => p.y));
    assert.ok(Math.abs(alto(pose()) - 1.91) < 0.01);
    const c = pose({ crouch: 1 });
    assert.ok(alto(c) <= 1.335, `topo agachado a ${alto(c).toFixed(3)} m`);
    const longe = Math.max(...vertices(c, o => /^(leg|shin)/.test(o)).filter(p => p && p.y > 0).map(p => Math.hypot(p.x, p.z)));
    assert.ok(longe < 0.62, `perna a ${longe.toFixed(2)} m do eixo do corpo (aberta, chegava a 0,85)`);
  });

  it('a cor do jogador manda no desenho, de frente e de costas', () => {
    // área dos triângulos virados para quem olha, por tinta
    const c = pose(), v = vertices(c, corpo), ix = geo.index, ab = new T.Vector3(), ac = new T.Vector3();
    for (const s of [-1, 1]) {
      const area = [0, 0, 0, 0]; let total = 0;
      for (let t = 0; t < ix.count; t += 3) {
        const A = v[ix.getX(t)];
        if (!A) continue;
        const nz = ab.subVectors(v[ix.getX(t + 1)], A).cross(ac.subVectors(v[ix.getX(t + 2)], A)).z * s;
        if (nz <= 0) continue;
        const k = geo.attributes.aPeca.getY(ix.getX(t)); total += nz; if (k >= 0) area[k] += nz;
      }
      for (const k of [F.CORPO, F.ROUPA, F.DETALHE]) assert.ok(area[k] / total > 0.15, `tinta ${k} cobre ${(100 * area[k] / total).toFixed(0)} % do lado ${s}`);
    }
  });

  it('cabe no orçamento: um boneco inteiro, com as seis armas e o velame, em até 3 300 vértices', () => {
    assert.ok(geo.attributes.position.count <= 3300, `${geo.attributes.position.count} vértices`);
    for (const k of Object.keys(geo.attributes)) assert.ok(geo.attributes[k].array.every(Number.isFinite), `${k} com NaN`);
  });
});
