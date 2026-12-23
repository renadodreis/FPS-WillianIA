/* ================================================================
   TEMPO DE GPU DO QUADRO VR, POR SUBTRAÇÃO, SEM APARELHO.

   O Quest mediu GPU% 0,96–0,99 em todas as poses com a CPU folgada: o que
   segura o quadro é PREENCHIMENTO e SHADER, e contagem de draw call não
   enxerga isso. Aqui a sessão imersiva emulada (IWER) roda no tamanho de
   framebuffer do Quest 3 e `EXT_disjoint_timer_query_webgl2` cronometra cada
   `renderer.render`; cada variante desliga UMA coisa e a diferença é o custo
   dela.

   VALE para comparar variantes DENTRO da mesma execução. O milissegundo é
   desta GPU, não do Adreno: fps de verdade só com `vr:baseline --target=quest`.
   Não rode duas ao mesmo tempo: elas disputam a GPU e o número vira lixo.

   Uso: node scripts/vr-gpu.js [--port=3277] [--pose=cidade] [--n=24] [--out=x.json]
   ================================================================ */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { bootGame } = require('../test/helpers/harness.js');
const { bootEmVR } = require('../test/helpers/iwer.js');

const cfg = { port: 3277, pose: '', n: 24, out: '' };
for (const a of process.argv.slice(2)) {
  const m = /^--(port|pose|n|out)=(.*)$/.exec(a);
  if (m) cfg[m[1]] = typeof cfg[m[1]] === 'number' ? +m[2] : m[2];
}
const LARG = 3360, ALT = 1760;   // framebuffer medido no Quest 3 (docs/vr/baseline.md)

(async () => {
  const h = await bootEmVR(bootGame, { port: cfg.port });
  let r;
  try {
    r = await h.play(async ({ LARG, ALT, n, so }) => {
      const G = window.__game, MP = window.__MP, R = MP.renderer, S = MP.scene;
      const gl = R.getContext();
      const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      if (!ext) return { erro: 'sem EXT_disjoint_timer_query_webgl2' };
      const espera = ms => new Promise(f => setTimeout(f, ms));
      for (let i = 0; i < 60 && G.Enemies.list.filter(e => e.hasModel).length < 10; i++) await espera(250);
      R.domElement.width = LARG; R.domElement.height = ALT;

      let coleta = null;
      const orig = R.render.bind(R);
      R.render = (s, c) => {
        if (!coleta || s !== S) return orig(s, c);
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q); orig(s, c); gl.endQuery(ext.TIME_ELAPSED_EXT);
        coleta.push({ q, calls: R.info.render.calls, tris: R.info.render.triangles });
      };
      const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
      async function medir() {
        await espera(350);                       // compila e assenta
        coleta = [];
        const fim = performance.now() + 4000;
        while (coleta.length < n && performance.now() < fim) await espera(15);
        const lote = coleta; coleta = null;
        await espera(80);
        const ms = [];
        for (const a of lote) {
          for (let k = 0; k < 40 && !gl.getQueryParameter(a.q, gl.QUERY_RESULT_AVAILABLE); k++) await espera(5);
          if (gl.getQueryParameter(a.q, gl.QUERY_RESULT_AVAILABLE)) ms.push(gl.getQueryParameter(a.q, gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(a.q);
        }
        return { ms: +med(ms).toFixed(2), n: ms.length, calls: med(lote.map(a => a.calls)), tris: med(lote.map(a => a.tris)) };
      }
      const esconder = f => () => {
        const l = []; S.traverse(o => { if (o.visible && f(o)) { l.push(o); o.visible = false; } });
        return () => l.forEach(o => { o.visible = true; });
      };
      const sois = []; S.traverse(o => { if (o.isDirectionalLight) sois.push(o); });
      const plano = new MP.THREE.MeshBasicMaterial({ color: 0x888888 });
      const variantes = {
        semPontuais: esconder(o => o.isPointLight),
        umSol: esconder(o => o.isDirectionalLight && o !== sois[0]),
        umSolSemPontuais: esconder(o => o.isPointLight || (o.isDirectionalLight && o !== sois[0])),
        semSombra: () => { const e = R.shadowMap.enabled; R.shadowMap.enabled = false; const c = sois.map(l => l.castShadow); sois.forEach(l => { l.castShadow = false; });
          return () => { R.shadowMap.enabled = e; sois.forEach((l, i) => { l.castShadow = c[i]; }); }; },
        semGrama: esconder(o => o.isInstancedMesh && o.geometry && o.geometry.attributes.aTrack),
        semCeu: esconder(o => o.material && o.material.isShaderMaterial && o.geometry && o.geometry.type === 'BoxGeometry'),
        // de que o quadro é feito: PIXEL (cai com o tamanho) ou VÉRTICE (não cai)
        quartoDosPixels: () => { R.domElement.width = LARG / 2; R.domElement.height = ALT / 2;
          return () => { R.domElement.width = LARG; R.domElement.height = ALT; }; },
        materialPlano: () => { S.overrideMaterial = plano; return () => { S.overrideMaterial = null; }; },
        semAmbiente: () => { const e = S.environment; S.environment = null; return () => { S.environment = e; }; },
        semNada: esconder(o => o.isMesh || o.isPoints || o.isSprite || o.isLine),
      };
      const F = G.Structures;
      const poses = { spawn: null, cidade: F.heliSpot, castelo: F.FORT_POS };
      const saida = { gpu: gl.getParameter(gl.RENDERER), luzes: {}, poses: {} };
      const pt = []; S.traverse(o => { if (o.isPointLight) pt.push(+o.intensity.toFixed(1)); });
      saida.luzes = { sois: sois.length, pontuais: pt };
      for (const [nome, p] of Object.entries(poses)) {
        if (so && so !== nome) continue;
        MP.setTimeScale(1);
        if (p) { G.player.pos.set(p.x, G.groundAt(p.x, p.z, 999) + 1, p.z); G.player.vel.set(0, 0, 0); }
        await espera(1200);
        MP.setTimeScale(0);
        const o = saida.poses[nome] = { base: await medir() };
        for (const [v, liga] of Object.entries(variantes)) { const volta = liga(); o[v] = await medir(); volta(); }
        o.baseDeNovo = await medir();
      }
      saida.buffer = [gl.drawingBufferWidth, gl.drawingBufferHeight];
      saida.erros = G.errors.slice(0, 5);
      return saida;
    }, { LARG, ALT, n: cfg.n, so: cfg.pose });
  } finally { await h.close(); }
  if (r.erro) throw new Error(r.erro);
  console.log(`${r.gpu} · buffer ${r.buffer.join('x')} · ${r.luzes.sois} sóis · pontuais [${r.luzes.pontuais}]`);
  for (const [nome, o] of Object.entries(r.poses)) {
    console.log(`\n${nome}`);
    for (const [v, m] of Object.entries(o))
      console.log(`  ${v.padEnd(18)} ${String(m.ms).padStart(7)} ms  ${String(Math.round((m.ms / o.base.ms - 1) * 100)).padStart(4)}%  ${String(m.calls).padStart(5)} calls ${String(m.tris).padStart(9)} tris  n=${m.n}`);
  }
  if (r.erros.length) console.log('erros:', r.erros);
  if (cfg.out) fs.writeFileSync(path.resolve(cfg.out), JSON.stringify(r, null, 2));
})().catch(e => { console.error(e); process.exit(1); });
