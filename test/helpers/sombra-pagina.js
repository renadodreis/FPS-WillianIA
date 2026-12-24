/* Mede, na página, a sombra que o mapa do sol desenha, contra a verdadeira.

   A cena, a luz, o material e o mapa são os do jogo; sai de lado tudo o que não
   é o caso medido. Âncora da sombra verdadeira: o próprio boneco achatado no
   chão pela direção da luz (geometria pura), e não o mapa. Tudo síncrono: nenhum
   quadro do jogo entra no meio, e o seguinte refaz as luzes. */
'use strict';

function instalarSombra() {
  const G = window.__game, MP = window.__MP, T = MP.THREE, R = MP.renderer, S = MP.scene, LADO = 512;
  const alvo = new T.WebGLRenderTarget(LADO, LADO, { type: T.FloatType });
  const luzes = () => S.children.filter(l => l.isDirectionalLight && l.castShadow && l.visible);
  const dirSol = () => { const l = luzes()[0]; return l.position.clone().sub(l.target.position).normalize(); };

  /* só `ficam` aparece; as luzes de sombra vão para cima de `centro` */
  function palco(ficam, centro, fn) {
    const raizes = new Set(ficam.map(o => { while (o.parent && o.parent !== S) o = o.parent; return o; }));
    const antes = S.children.map(o => [o, o.visible]), xr = R.xr.enabled, soltos = ficam.filter(o => !o.parent), d = dirSol(), rt = R.getRenderTarget(), cor = R.getClearColor(new T.Color()), alfa = R.getClearAlpha();
    for (const o of S.children) if (!o.isLight && !raizes.has(o) && !luzes().some(l => l.target === o)) o.visible = false;
    for (const o of soltos) S.add(o);
    for (const l of luzes()) { l.position.copy(centro).addScaledVector(d, 300); l.target.position.copy(centro); l.updateMatrixWorld(); l.target.updateMatrixWorld(); }
    R.xr.enabled = false;
    try { return fn(d); } finally { R.xr.enabled = xr; R.setRenderTarget(rt); R.setClearColor(cor, alfa); for (const o of soltos) S.remove(o); for (const [o, v] of antes) o.visible = v; }
  }
  function foto(cam) {
    for (const l of luzes()) l.shadow.needsUpdate = true;
    R.setRenderTarget(alvo); R.setClearColor(0x000000, 1); R.clear(); R.render(S, cam);
    const px = new Float32Array(LADO * LADO * 4); R.readRenderTargetPixels(alvo, 0, 0, LADO, LADO, px);
    return px;
  }
  /* 0 = no sol, 1 = na sombra: o que a sombra tirou, sobre o máximo que ela tira */
  function escuro(com, sem) {
    const e = new Float32Array(LADO * LADO), v = [];
    for (let i = 0; i < e.length; i++) { const s = sem[i * 4 + 1]; e[i] = s > 1e-4 ? 1 - com[i * 4 + 1] / s : 0; if (e[i] > 0.02) v.push(e[i]); }
    v.sort((a, b) => a - b); const max = v.length ? v[Math.floor(v.length * 0.9)] : 1;
    return { e: e.map(x => Math.min(1, x / max)), max, tocou: v.length };
  }

  /* gente em pé de peças simples, sola em y = 0: pernas de 14 cm, tronco, cabeça */
  function gente() {
    const g = new T.Group(), m = new T.MeshStandardMaterial({ colorWrite: false, depthWrite: false });
    const p = (geo, x, y) => { const o = new T.Mesh(geo, m); o.position.set(x, y, 0); o.castShadow = true; g.add(o); };
    for (const x of [-0.13, 0.13]) p(new T.CylinderGeometry(0.07, 0.07, 0.85, 12), x, 0.425);
    p(new T.BoxGeometry(0.44, 0.65, 0.24), 0, 1.175); p(new T.SphereGeometry(0.12, 16, 12), 0, 1.64);
    return g;
  }

  /* quanto a sombra se solta do pé, num chão plano com o material do terreno */
  function pe(figura = gente()) {
    const geo = new T.PlaneGeometry(30, 30); geo.rotateX(-Math.PI / 2);
    geo.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(12).fill(1), 3));
    const chao = new T.Mesh(geo, G.terrainMesh.material); chao.receiveShadow = true;
    // perto do olho: em VR o que mede menos de um ponto na tela não é desenhado
    const olho = R.xr.isPresenting ? R.xr.getCamera() : G.camera || MP.camera, o = new T.Vector3().setFromMatrixPosition(olho.matrixWorld);
    const raiz = new T.Group(); raiz.position.set(o.x, o.y + 6, o.z); raiz.add(chao, figura);
    return palco([raiz], raiz.position, d => {
      const L = Math.hypot(d.x, d.z), dx = -d.x / L, dz = -d.z / L, cam = new T.PerspectiveCamera(50, 1, 0.1, 50);
      cam.position.copy(raiz.position); cam.position.x += dx * 1.1; cam.position.z += dz * 1.1; cam.up.set(dx, 0, dz);
      const meio = cam.position.clone(); cam.position.y += 3.2; cam.lookAt(meio); cam.updateMatrixWorld();
      raiz.updateMatrixWorld(true);
      const com = foto(cam); figura.traverse(o => { o.castShadow = false; }); const sem = foto(cam);
      const { e } = escuro(com, sem);
      chao.visible = false;
      const branco = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, fog: false }), deita = new T.Matrix4().set(1, -d.x / d.y, 0, 0, 0, 1e-4, 0, 0, 0, -d.z / d.y, 1, 0, 0, 0, 0, 1);
      figura.traverse(o => { if (o.isMesh) o.material = branco; }); figura.matrixAutoUpdate = false; figura.matrix.copy(deita); raiz.updateMatrixWorld(true);
      const fundo = S.background; S.background = null; const real = foto(cam); S.background = fundo;
      const m = 2 * 3.2 * Math.tan(25 * Math.PI / 180) / LADO;        // metros por ponto
      let ini = 99, ini0 = 99, perto = 0, nPerto = 0;
      for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) { const i = y * LADO + x; if (real[i * 4] < 0.5) continue; const s = 1.1 + (y + 0.5 - LADO / 2) * m; ini0 = Math.min(ini0, s); if (e[i] > 0.5) ini = Math.min(ini, s); if (s < 0.5) { nPerto++; perto += e[i]; } }
      return { solta: ini - ini0, perto: perto / nPerto, sol: Math.asin(d.y) * 180 / Math.PI, pontos: nPerto };
    });
  }

  /* listras: quanto da superfície `malha`, vista do lado do sol a `dist` metros,
     escurece por causa dela mesma. `ponto`, no mundo, é o centro do que se olha */
  function listras(malhas, ponto, dist, abre = 40) {
    return palco(malhas, ponto, d => {
      const cam = new T.PerspectiveCamera(abre, 1, 0.5, 600); cam.position.copy(ponto).addScaledVector(d, dist); cam.lookAt(ponto); cam.updateMatrixWorld();
      const fundo = S.background, nevoa = S.fog; S.background = null;
      try {
        const com = foto(cam), quem = []; for (const r of malhas) r.traverse(o => { if (o.castShadow) { quem.push(o); o.castShadow = false; } });
        const sem = foto(cam); for (const o of quem) o.castShadow = true;
        let n = 0, listra = 0; for (let i = 0; i < LADO * LADO; i++) { const s = sem[i * 4 + 1]; if (s < 1e-3) continue; n++; if (com[i * 4 + 1] < s * 0.85) listra++; }
        return { vista: n / LADO / LADO, listra: listra / n };
      } finally { S.background = fundo; S.fog = nevoa; }
    });
  }
  window.__sombra = { pe, gente, listras, luzes, dirSol,
    metros: () => luzes().map(l => ({ vies: -l.shadow.bias * (l.shadow.camera.far - l.shadow.camera.near), ponto: (l.shadow.camera.right - l.shadow.camera.left) / l.shadow.mapSize.width })),
    projetam: () => { const o = []; S.traverse(m => { if (m.isMesh && m.castShadow) for (const x of [].concat(m.material)) o.push([m.name || (m.parent && m.parent.name) || '?', x.side, x.shadowSide, m.receiveShadow, m.visible, m.isInstancedMesh ? m.count : 1].join('|')); }); return [...new Set(o)]; } };
}
module.exports = { instalarSombra };
