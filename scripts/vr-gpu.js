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

   Uso: node scripts/vr-gpu.js [--port=3277] [--pose=cidade] [--var=semCeu,semFosco] [--pares=3] [--n=16] [--out=x.json]
   `--var=some:cityMesh` esconde a malha com esse nome; `--censo=20` lista as 20
   malhas mais caras do quadro (chamadas e triângulos, vista e sombra).
   `--pose=spawn,chuva` compara o mesmo lugar com e sem chuva. Pose `cidade` é o heliponto (a do vr:baseline); `rua` é o cruzamento, na altura
   de quem joga.
   A porcentagem compara o 1º quartil de blocos de 5 quadros alternados (A B B A):
   com janela longa, o clock da GPU variava mais (+83 % numa variante que desliga
   luz) que o efeito. A mediana dos pares e os quartis dizem se dá para acreditar.
   ================================================================ */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
/* `--gpu=amd`: a GPU integrada, quando a máquina tem uma parada ao lado da placa
   de vídeo. É mais fraca (mais perto do Quest) e ninguém disputa o tempo dela.
   O harness escolhe o backend sozinho, então a troca é na porta do navegador. */
if (process.argv.includes('--gpu=amd')) {
  const pup = require('puppeteer-core'), abrir = pup.launch.bind(pup);
  pup.launch = o => abrir({ ...o,
    env: { ...process.env, VK_ICD_FILENAMES: '/usr/share/vulkan/icd.d/radeon_icd.json', VK_DRIVER_FILES: '/usr/share/vulkan/icd.d/radeon_icd.json' },
    args: o.args.map(a => (a === '--use-angle=gl' ? '--use-angle=vulkan' : a)) });
}
const { bootGame } = require('../test/helpers/harness.js');
const { bootEmVR } = require('../test/helpers/iwer.js');

const cfg = { port: 3277, pose: '', n: 16, out: '', var: '', pares: 3, censo: 0 };
for (const a of process.argv.slice(2)) {
  const m = /^--(port|pose|n|out|var|pares|censo)=(.*)$/.exec(a);
  if (m) cfg[m[1]] = typeof cfg[m[1]] === 'number' ? +m[2] : m[2];
}
const LARG = 3360, ALT = 1760;   // framebuffer medido no Quest 3 (docs/vr/baseline.md)

(async () => {
  const h = await bootEmVR(bootGame, { port: cfg.port });
  let r;
  try {
    r = await h.play(async ({ LARG, ALT, n, so, soVar, PARES, CENSO }) => {
      const G = window.__game, MP = window.__MP, R = MP.renderer, S = MP.scene;
      const gl = R.getContext();
      const { ORIGINAIS } = await import('/js/luzpontual.js');
      const { daFrentePraTras, criarOrdemDeDesenho } = await import('/js/xr/xrquality.js');
      const doProduto = criarOrdemDeDesenho(m => { const p = R.properties.get(m).currentProgram; return p ? p.id : 0; });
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
      /* p15, e não mediana: outro processo na GPU só SOMA tempo ao quadro. Com
         vizinho pesado as medianas de pares iguais iam de 0,61 a 1,54. */
      const barato = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length * 0.15)];
      const quartil = a => a.slice().sort((x, y) => x - y)[a.length >> 2];
      const quadros = async k => { const f = R.info.render.frame + k, t = performance.now() + 3000; while (R.info.render.frame < f && performance.now() < t) await espera(4); };
      async function medir(junta = [], alvo = n) {
        if (alvo === n) await espera(250);       // compila e assenta
        coleta = [];
        const fim = performance.now() + 4000;
        while (coleta.length < alvo && performance.now() < fim) await espera(4);
        const lote = coleta; coleta = null;
        const ms = [];
        for (const a of lote) {
          for (let k = 0; k < 40 && !gl.getQueryParameter(a.q, gl.QUERY_RESULT_AVAILABLE); k++) await espera(5);
          if (gl.getQueryParameter(a.q, gl.QUERY_RESULT_AVAILABLE)) ms.push(gl.getQueryParameter(a.q, gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(a.q);
        }
        junta.push(...ms);
        return { ms: +barato(ms).toFixed(2), n: ms.length, calls: med(lote.map(a => a.calls)), tris: med(lote.map(a => a.tris)) };
      }
      const esconder = f => () => {
        const l = []; S.traverse(o => { if (o.visible && f(o)) { l.push(o); o.visible = false; } });
        return () => l.forEach(o => { o.visible = true; });
      };
      const sois = []; S.traverse(o => { if (o.isDirectionalLight) sois.push(o); });
      /* recompila os materiais com o chunk trocado. A chave própria é obrigatória:
         o three acha o programa pela receita, e o chunk não entra nela. */
      const antigo = (quais, troca, nome = 'antigo') => {
        const ms = new Set(); S.traverse(o => { for (const m of [].concat(o.material || [])) if (quais(m)) ms.add(m); });
        const desfaz = troca(), chaves = new Map();
        for (const m of ms) { chaves.set(m, m.customProgramCacheKey); const k = m.customProgramCacheKey.bind(m); m.customProgramCacheKey = () => k() + '|' + nome; m.needsUpdate = true; }
        return () => { desfaz(); for (const m of ms) { m.customProgramCacheKey = chaves.get(m); m.needsUpdate = true; } };
      };
      const plano = new MP.THREE.MeshBasicMaterial({ color: 0x888888 });
      const variantes = {
        semPontuais: esconder(o => o.isPointLight),
        umSol: esconder(o => o.isDirectionalLight && o !== sois[0]),
        umSolSemPontuais: esconder(o => o.isPointLight || (o.isDirectionalLight && o !== sois[0])),
        semSombra: () => { const e = R.shadowMap.enabled; R.shadowMap.enabled = false; const c = sois.map(l => l.castShadow); sois.forEach(l => { l.castShadow = false; });
          return () => { R.shadowMap.enabled = e; sois.forEach((l, i) => { l.castShadow = c[i]; }); }; },
        semGrama: esconder(o => o.isInstancedMesh && o.geometry && o.geometry.attributes.aTrack),
        semCeu: esconder(o => o.isSky),
        // a grama na frente da fila, o pior caso da ordem antiga (centro na origem do mundo): a imagem é a mesma
        gramaAntes: () => { const l = []; S.traverse(o => { if (o.isMesh && o.name === 'tapeteDeGrama') l.push(o); });
          l.forEach(o => { o.renderOrder = -1; }); return () => l.forEach(o => { o.renderOrder = 0; }); },
        // a nuvem somando as 10 oitavas por pixel, como era (js/nuvens.js)
        nuvemPorOitava: () => { let m; S.traverse(o => { if (o.isSky) m = o.material; }); const f = m.fragmentShader;
          m.fragmentShader = f.replace(/pilha\( cloudUV/g, 'fbm( cloudUV'); m.needsUpdate = true;
          return () => { m.fragmentShader = f; m.needsUpdate = true; }; },
        semTom: () => { const t = R.toneMapping; R.toneMapping = 0; return () => { R.toneMapping = t; }; },
        // de que o quadro é feito: PIXEL (cai com o tamanho) ou VÉRTICE (não cai)
        quartoDosPixels: () => { R.domElement.width = LARG / 2; R.domElement.height = ALT / 2;
          return () => { R.domElement.width = LARG; R.domElement.height = ALT; }; },
        materialPlano: () => { S.overrideMaterial = plano; return () => { S.overrideMaterial = null; }; },
        // o que o atalho do fosco e a nuvem por textura economizam: liga o caminho antigo
        // cada atalho de js/luzpontual.js de volta ao texto do three (`luz3js` = todos)
        ...Object.fromEntries([['luz3js', null], ['disco3js', ['shadowmap_pars_fragment']], ['ambiente3js', ['envmap_physical_pars_fragment']],
          ['pontual3js', ['lights_pars_begin']], ['sol3js', ['lights_fragment_begin']]].map(([nome, quais]) => [nome, () => antigo(m => m.isMeshStandardMaterial, () => {
          const C = MP.THREE.ShaderChunk, ks = quais || Object.keys(ORIGINAIS), a = ks.map(k => C[k]);
          ks.forEach(k => { C[k] = ORIGINAIS[k]; });
          return () => ks.forEach((k, i) => { C[k] = a[i]; });
        }, nome)])),
        fosco3js: () => antigo(m => m.isMeshStandardMaterial, () => {
          const C = MP.THREE.ShaderChunk, a = { ...C };
          for (const k of ['lights_physical_pars_fragment', 'lights_fragment_maps']) C[k] = C[k].replaceAll('roughness >= 0.7', 'roughness >= 9.7');
          return () => { for (const k of ['lights_physical_pars_fragment', 'lights_fragment_maps']) C[k] = a[k]; };
        }),
        soloLiso: () => {
          const m = G.terrainMesh.material, f = m.onBeforeCompile, k = m.customProgramCacheKey;
          m.onBeforeCompile = function (sh, r) { f.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replace(/float graoSolo[\s\S]*?verdeSolo \* pertoSolo \);/, ''); };
          m.customProgramCacheKey = () => k.call(m) + '|liso'; m.needsUpdate = true;
          return () => { m.onBeforeCompile = f; m.customProgramCacheKey = k; m.needsUpdate = true; };
        },
        nuvem3js: () => {
          let m; S.traverse(o => { if (o.material && o.material.uniforms && o.material.uniforms.uRuido) m = o.material; });
          const novo = m.fragmentShader;
          m.fragmentShader = novo.replace(/return texture2D\( uRuido[^;]*;/, `
            float a = hash( i ), b = hash( i + vec2( 1.0, 0.0 ) ), c = hash( i + vec2( 0.0, 1.0 ) ), d = hash( i + vec2( 1.0, 1.0 ) );
            f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y );`);
          m.needsUpdate = true;
          return () => { m.fragmentShader = novo; m.needsUpdate = true; };
        },
        // a ordem de antes: o three agrupa por material e o chão sai entre os primeiros
        padraoDoThree: () => { const o = G.terrainMesh.renderOrder; G.terrainMesh.renderOrder = 0; R.setOpaqueSort(null);
          return () => { G.terrainMesh.renderOrder = o; R.setOpaqueSort(doProduto); }; },
        soDistancia: () => { R.setOpaqueSort(daFrentePraTras); return () => R.setOpaqueSort(doProduto); },
        semSolo: esconder(o => o === G.terrainMesh),
        semAmbiente: () => { const e = S.environment; S.environment = null; return () => { S.environment = e; }; },
        nada: () => () => {},   // CONTROLE: a variante que não muda nada tem de dar 0 %
        semNada: esconder(o => o.isMesh || o.isPoints || o.isSprite || o.isLine),
      };
      for (const v of soVar || []) if (v.startsWith('some:')) { const nome = v.slice(5); variantes[v] = esconder(o => o.name === nome); }
      const censo = async () => {
        const usa = new Map(), rbd = R.renderBufferDirect;
        let vista = null;
        R.renderBufferDirect = function (cam, cena, geo, mat, obj, grupo) {
          const c0 = R.info.render.calls, t0 = R.info.render.triangles;
          rbd.call(R, cam, cena, geo, mat, obj, grupo);
          let no = obj; while (no && !no.name) no = no.parent;
          const k = `${obj.name || (no && no.name ? no.name + '>' : '') + (geo.type || obj.type)}|${cena === null || mat.isMeshDepthMaterial ? 'sombra' : 'vista'}|${mat.type}${mat.transparent ? ' transp' : ''}${mat.alphaTest ? ' alphaTest' : ''}${mat.side === 2 ? ' dupla' : ''}`;
          const e = usa.get(k) || { k, calls: 0, tris: 0, nos: new Set() };
          e.calls += R.info.render.calls - c0; e.tris += R.info.render.triangles - t0; e.nos.add(obj); usa.set(k, e);
        };
        const f0 = R.info.render.frame;
        while (R.info.render.frame < f0 + 4) await espera(10);
        R.renderBufferDirect = rbd; vista = R.info.render.frame - f0;
        return [...usa.values()].map(e => ({ k: e.k, nos: e.nos.size, calls: +(e.calls / vista).toFixed(1), tris: Math.round(e.tris / vista) }))
          .sort((a, b) => b.tris - a.tris);
      };
      const F = G.Structures;
      const poses = { spawn: null, chuva: null, cidade: F.heliSpot, castelo: F.FORT_POS, rua: { x: F.heliSpot.x + 34, z: F.heliSpot.z + 34, yaw: Math.PI / 4 } };
      const saida = { gpu: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL), luzes: {}, poses: {} };
      const pt = []; S.traverse(o => { if (o.isPointLight) pt.push(+o.intensity.toFixed(1)); });
      saida.luzes = { sois: sois.length, pontuais: pt };
      for (const [nome, p] of Object.entries(poses)) {
        if (so && !so.split(',').includes(nome)) continue;
        MP.setTimeScale(1);
        if (p) { G.player.pos.set(p.x, G.groundAt(p.x, p.z, 999) + 1, p.z); G.player.vel.set(0, 0, 0); }
        const yaw = (p && p.yaw) || 0;
        window.__xrEmulado.quaternion.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
        G.Env.weather = nome === 'chuva' ? 'chuva' : 'limpo';
        await espera(nome === 'chuva' ? 9000 : 1200);
        MP.setTimeScale(0);
        if (CENSO) (saida.censo = saida.censo || {})[nome] = await censo();
        const o = saida.poses[nome] = { base: await medir() };
        for (const [v, liga] of Object.entries(variantes)) {
          if (soVar && !soVar.includes(v)) continue;
          /* blocos CURTOS alternados (A B B A ...): o vizinho de GPU e o clock mudam
             em segundos, e aqui os dois lados pegam a mesma vizinhança. */
          const doBase = [], daVar = [], razoes = [];
          let m, larg = 0;
          { const volta = liga(); await quadros(6); volta(); await quadros(4); }   // compila antes de medir
          for (let k = 0; k < PARES * 4; k++) {
            const par = {};
            for (const lado of k % 2 ? ['v', 'b'] : ['b', 'v']) {
              const volta = lado === 'v' ? liga() : null;
              await quadros(3);
              const q = await medir(lado === 'v' ? daVar : doBase, 5);
              if (volta) { m = q; larg = gl.drawingBufferWidth; volta(); }
              par[lado] = q.ms;
            }
            razoes.push(par.v / par.b);
          }
          const vb = quartil(doBase), vv = quartil(daVar);
          razoes.sort((x, y) => x - y);
          o[v] = { ...m, larg, ms: +vv.toFixed(2), base: +vb.toFixed(2), razao: +(vv / vb).toFixed(3), mediana: +med(razoes).toFixed(3),
            razoes: [razoes[razoes.length >> 2], med(razoes), razoes[(razoes.length * 3) >> 2]].map(x => +x.toFixed(2)) };
        }
        o.baseDeNovo = await medir();
      }
      saida.buffer = [gl.drawingBufferWidth, gl.drawingBufferHeight];
      saida.erros = G.errors.slice(0, 5);
      return saida;
    }, { LARG, ALT, n: cfg.n, so: cfg.pose, soVar: cfg.var ? cfg.var.split(',') : null, PARES: cfg.pares, CENSO: cfg.censo });
  } finally { await h.close(); }
  if (r.erro) throw new Error(r.erro);
  console.log(`${r.gpu} · buffer ${r.buffer.join('x')} · ${r.luzes.sois} sóis · pontuais [${r.luzes.pontuais}]`);
  for (const [nome, o] of Object.entries(r.poses)) {
    console.log(`\n${nome}`);
    for (const [v, m] of Object.entries(o))
      console.log(`  ${v.padEnd(18)} ${String(m.ms).padStart(7)} ms  ${String(Math.round(((m.razao || m.ms / o.base.ms) - 1) * 100)).padStart(4)}%  ${String(m.calls).padStart(5)} calls ${String(m.tris).padStart(9)} tris  ${m.razoes ? `base ${m.base} · mediana dos pares ${Math.round((m.mediana - 1) * 100)}% · quartis ${m.razoes.join(' ')}${m.larg === LARG ? '' : ' · largura ' + m.larg}` : ''}`);
  }
  for (const [nome, l] of Object.entries(r.censo || {})) {
    console.log(`\ncenso ${nome} (por quadro, dois olhos) · ${l.reduce((s, e) => s + e.calls, 0).toFixed(0)} calls`);
    for (const e of l.slice(0, cfg.censo)) console.log(`  ${String(e.tris).padStart(8)} tris ${String(e.calls).padStart(6)} calls ${String(e.nos).padStart(4)} nós  ${e.k}`);
    console.log('  -- por calls'); for (const e of l.slice().sort((a, b) => b.calls - a.calls).slice(0, cfg.censo)) console.log(`  ${String(e.tris).padStart(8)} tris ${String(e.calls).padStart(6)} calls ${String(e.nos).padStart(4)} nós  ${e.k}`);
  }
  if (r.erros.length) console.log('erros:', r.erros);
  if (cfg.out) fs.writeFileSync(path.resolve(cfg.out), JSON.stringify(r, null, 2));
})().catch(e => { console.error(e); process.exit(1); });
