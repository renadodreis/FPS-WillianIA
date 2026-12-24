/* QUANTO DA VISTA A ARMA TAPA — em Node, sem navegador e sem GPU.

   Usa os módulos de verdade: js/weapons.js, js/weaponmodels.js, js/weaponrig.js
   e js/xr/xrweapon.js põem a arma na mão e a levam ao olho; aqui só se
   rasteriza (profundidade) a malha DESENHADA, do ponto de cada olho. */
'use strict';
const FOV = [[-1.376, 0.839, -1.11, 0.966], [-0.839, 1.376, -1.11, 0.966]];   // tangentes por olho do Quest 3: [esq, dir, baixo, cima]
const IPD = 0.064;

async function montar(indices) {
  globalThis.self = globalThis.self || globalThis;
  const T = await import('three');
  const { createWeapons } = await import('../../js/weapons.js');
  const { createWeaponRig } = await import('../../js/weaponrig.js');
  const { createWeaponModels } = await import('../../js/weaponmodels.js');
  const { dobra } = await import('../../js/acabamento.js');
  const { createXrWeapon } = await import('../../js/xr/xrweapon.js');
  const cena = new T.Scene(), rig = new T.Group(), camera = new T.PerspectiveCamera(75, 1, 0.08, 500);
  cena.add(rig); rig.add(camera);
  const W = createWeapons({ camera });
  const WeaponRig = createWeaponRig({ arsenal: W.arsenal, camera, weaponRoot: W.weaponRoot });
  const so = W.arsenal.map((g, i) => (indices.includes(i) ? g : null));
  await createWeaponModels({ arsenal: so }).ready;
  for (const i of indices) WeaponRig.attachComplements(W.arsenal[i]);
  const punho = new T.Group(), raio = new T.Group(); rig.add(punho, raio); punho.add(W.weaponRoot);
  const maos = new Set();
  for (const g of W.arsenal) for (const k of ['handL', 'handR']) if (g.parts[k]) g.parts[k].traverse(o => maos.add(o));
  // grip × raio do Touch Plus: 45° e 5 cm
  const grip = new T.Matrix4().compose(new T.Vector3(0.004, -0.0159, 0.0496), new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 4, 0, 0)), new T.Vector3(1, 1, 1));
  const cab = new T.Vector3(0, 1.7, 0), q0 = new T.Quaternion();
  const olhos = [-1, 1].map(s => new T.Vector3(s * IPD / 2, 0, 0).add(cab));
  const cams = olhos.map(p => { const m = new T.Matrix4().setPosition(p); return { matrix: m, matrixWorld: m }; });

  /* a arma `i` na mão direita, no quadril ou levada ao olho pelo botão */
  function pose(i, mirando, mao = [0.17, 1.34, -0.38]) {
    const XR = createXrWeapon({ THREE: T, WeaponRig, arsenal: W.arsenal });
    W.arsenal.forEach((g, k) => { g.group.visible = k === i; });
    punho.position.fromArray(mao); punho.quaternion.setFromRotationMatrix(grip);
    raio.position.fromArray(mao).sub(new T.Vector3().setFromMatrixPosition(grip)); raio.quaternion.identity();
    rig.updateMatrixWorld(true);
    for (let k = 1; k <= 90; k++) XR.aplicar({ gun: W.arsenal[i], weaponRoot: W.weaponRoot, punho, raio, cabeca: cab, dt: 1 / 72, t: k / 72, vista: q0, olhos: cams, rig, mirarBotao: mirando });
    WeaponRig.update(1 / 72, 9, W.arsenal[i], mirando ? 1 : 0);
    W.weaponRoot.updateMatrixWorld(true);
    return triangulos();
  }
  function triangulos() {
    const out = [], v = new T.Vector3();
    W.weaponRoot.traverse(o => {
      if (!o.isMesh || maos.has(o)) return;
      for (let q = o; q; q = q.parent) if (!q.visible) return;
      if (o.material.transparent && o.material.opacity < 0.99) return;
      const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
      for (let k = 0; k < n; k++) {
        const j = ix ? ix.getX(k) : k;
        v.fromBufferAttribute(p, j).applyMatrix4(o.matrixWorld);
        // a coronha desce perto do rosto (`dobra`), como o sombreador faz; a cabeça aqui olha reto
        if (o.material.name === 'acabamentoArma') v.y -= dobra(p.getZ(j), cab.z - v.z);
        out.push(v.x, v.y, v.z);
      }
    });
    return out;
  }
  /* máscara w × h do que a arma cobre, pelo olho `e` e pela janela de tangentes */
  function mascara(tri, e, tan, w, h, prof = null) {
    const O = olhos[e], m = new Uint8Array(w * h), PERTO = 0.08, kx = w / (tan[1] - tan[0]), ky = h / (tan[3] - tan[2]);
    for (let i = 0; i < tri.length; i += 9) {
      const P = [0, 3, 6].map(k => [tri[i + k] - O.x, tri[i + k + 1] - O.y, O.z - tri[i + k + 2]]), poli = [];
      for (let k = 0; k < 3; k++) {
        const A = P[k], B = P[(k + 1) % 3];
        if (A[2] >= PERTO) poli.push(A);
        if ((A[2] >= PERTO) !== (B[2] >= PERTO)) { const f = (PERTO - A[2]) / (B[2] - A[2]); poli.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, PERTO]); }
      }
      const T3 = poli.map(p => p[2]);
      const S = poli.map(p => [(p[0] / p[2] - tan[0]) * kx, (tan[3] - p[1] / p[2]) * ky]);
      for (let f = 1; f + 1 < S.length; f++) {
        const [a, b, c] = [S[0], S[f], S[f + 1]], ar = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (prof ? Math.abs(ar) < 1e-9 : ar > -1e-9) continue;   // de costas não se desenha
        const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
        const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5;
          const u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / ar, v = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / ar;
          if (!(u >= 0 && v >= 0 && u + v <= 1)) continue;
          if (!prof) { m[y * w + x] = 1; continue; }
          // com profundidade, os dois lados: 1 = frente, 2 = o AVESSO é o que está mais perto
          const iz = u / T3[0] + v / T3[f] + (1 - u - v) / T3[f + 1];
          if (iz > prof[y * w + x]) { prof[y * w + x] = iz; m[y * w + x] = ar < 0 ? 1 : 2; }
        }
      }
    }
    return m;
  }
  /* % da vista do olho, e % do círculo central de 20° */
  function cobre(tri, e) {
    const w = 330, h = 311, t = FOV[e], m = mascara(tri, e, t, w, h); let c = 0, n = 0, k = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = m[y * w + x]; c += d;
      if (Math.hypot(t[0] + (x + 0.5) / w * (t[1] - t[0]), t[3] - (y + 0.5) / h * (t[3] - t[2])) < 0.1763) { n++; k += d; }
    }
    return { vista: c / w / h * 100, centro: k / n * 100 };
  }
  /* % da vista em que se olha para DENTRO da arma: malha fechada só mostra o
     avesso onde o plano próximo da câmera a serrou */
  function oca(tri, e) {
    const w = 330, h = 311, m = mascara(tri, e, FOV[e], w, h, new Float32Array(w * h));
    return m.reduce((s, v) => s + (v === 2), 0) / w / h * 100;
  }
  /* % que se vê de uma pessoa de 1,75 m a D m com a mira no peito (1,25 m) do
     olho dominante: { corpo, tronco } (tronco = tudo acima de 0,85 m) */
  function alvo(tri, e, D) {
    const k = 1.05 / D, cx = (olhos[1].x - olhos[e].x) / D, w = 150, h = 158, m = mascara(tri, e, [cx - k, cx + k, -1.35 * k, 0.75 * k], w, h);
    let n = 0, v = 0, tn = 0, tv = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = Math.abs(-k + (x + 0.5) / w * 2 * k) * D, Y = 1.25 + (0.75 * k - (y + 0.5) / h * 2.1 * k) * D;
      if (!(Math.hypot(X / 0.11, (Y - 1.62) / 0.13) < 1 || (Y > 0.85 && Y < 1.5 && X < 0.23) || (Y > 0 && Y <= 0.85 && X > 0.03 && X < 0.17))) continue;
      const livre = !m[y * w + x]; n++; v += livre; if (Y > 0.85) { tn++; tv += livre; }
    }
    return { corpo: v / n * 100, tronco: tv / tn * 100 };
  }
  /* A LUNETA PELO OLHO QUE MIRA: do centro da vista para fora, onde começa a
     parede (`furo`) e onde ela acaba (`fora`), em tangente. Só a metade de
     cima: embaixo o suporte emenda na arma. */
  function luneta(tri, e) {
    const w = 800, k = 0.2, m = mascara(tri, e, [-k, k, -k, k], w, w), furos = [], foras = [];
    for (let g = 10; g <= 170; g += 5) {
      const cx = Math.cos(g * Math.PI / 180), cy = -Math.sin(g * Math.PI / 180), em = r => m[Math.floor(w / 2 + cy * r) * w + Math.floor(w / 2 + cx * r)];
      let r = 0; while (r < w / 2 && !em(r)) r++;
      let f = r; while (f < w / 2 && em(f)) f++;
      furos.push(r / w * 2 * k); foras.push(f / w * 2 * k);
    }
    return { furo: Math.min(...furos), fora: Math.max(...foras) };
  }
  return { T, arsenal: W.arsenal, WeaponRig, pose, cobre, oca, alvo, luneta, olhos };
}
module.exports = { montar };
