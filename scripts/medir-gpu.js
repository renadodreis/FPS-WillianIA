#!/usr/bin/env node
/* ================================================================
   MEDIR A PLACA (npm run test:gpu): integrada contra RTX, sozinhas e com
   dois navegadores ao mesmo tempo (as duas iguais, e uma em cada placa).

   Cada "navegador" roda, em sequência: uma sonda de subida + 600 passos +
   60 quadros desenhados com readPixels, e os arquivos de teste pedidos
   (padrão: um de pixel do VR e um de pixel do celular). As rodadas giram a
   ordem das configurações (pares alternados), porque a máquina é dividida.
   Diz a condição: carga e o que mais ocupa a RTX (nvidia-smi).

   Uso: npm run test:gpu -- [--n=5] [--arquivos=test/a.test.js,test/b.test.js]
   O resultado decide o `AUTO` de test/helpers/navegador.js: mudar o padrão
   pede esta medida com N >= 5 e a máquina declarada.
   ================================================================ */
'use strict';
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const opcao = nome => (process.argv.find(a => a.startsWith(`--${nome}=`)) || '').split('=').slice(1).join('=');
const N = Math.max(1, +(opcao('n') || 5));
const ARQS = (opcao('arquivos') || 'test/xr-vinheta-pixel.test.js,test/postura-avatar.test.js').split(',').filter(Boolean);
const LOGS = fs.mkdtempSync(path.join(os.tmpdir(), 'fps-medir-gpu-'));
const CONFIGS = [['integrada'], ['nvidia'], ['integrada', 'integrada'], ['nvidia', 'nvidia'], ['integrada', 'nvidia']];

const SONDA = `
const { bootGame } = require(${JSON.stringify(path.join(ROOT, 'test', 'helpers', 'harness.js'))});
(async () => { const t0 = Date.now(), h = await bootGame({ port: 0, online: false }), boot = Date.now() - t0;
  const r = await h.play(() => { const { G, MP } = window.QA; MP.renderer.setAnimationLoop(null); const g = MP.renderer.getContext();
    let a = performance.now(); window.QA.tick(600); const passos = performance.now() - a; const px = new Uint8Array(4); a = performance.now();
    for (let i = 0; i < 60; i++) { MP.renderer.setRenderTarget(null); MP.renderer.render(MP.scene || G.scene, MP.camera); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); }
    return { passos: Math.round(passos), quadros60: Math.round(performance.now() - a) }; });
  console.log(JSON.stringify({ boot, ...r, placa: h.placa })); await h.close(); })().catch(e => { console.log(JSON.stringify({ erro: e.message })); });`;

const roda = (args, gpu, log) => new Promise(res => {
  const t0 = Date.now();
  const p = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, QA_GPU: gpu, QA_PORTA_LIVRE: '1' } });
  let out = '';
  p.stdout.on('data', d => { out += d; });
  p.stderr.on('data', d => { out += d; });
  p.on('close', code => { fs.writeFileSync(log, out); res({ code, ms: Date.now() - t0, out }); });
});

let seq = 0;
async function navegador(gpu) {
  const id = `${++seq}-${gpu}`;
  const q = await roda(['-e', SONDA], gpu, path.join(LOGS, `${id}-sonda.log`));
  let sonda;
  try { sonda = JSON.parse(q.out.trim().split('\n').pop()); } catch { sonda = { erro: q.out.slice(-200) }; }
  const t = await roda(['--test', '--test-concurrency=1', ...ARQS], gpu, path.join(LOGS, `${id}-testes.log`));
  const n = k => +((new RegExp(`^# ${k} (\\d+)`, 'm').exec(t.out) || [])[1] || 0);
  const falhas = [...t.out.matchAll(/^not ok \d+ - (.*)$/gm)].map(m => m[1]);
  return { gpu, sonda, testes_s: +(t.ms / 1000).toFixed(1), pass: n('pass'), fail: n('fail'), falhas, log: `${id}-testes.log` };
}

const mediana = v => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : NaN; };

(async () => {
  const smi = spawnSync('nvidia-smi', ['--query-gpu=name,memory.used,memory.total,utilization.gpu', '--format=csv,noheader'], { encoding: 'utf8' });
  const procs = spawnSync('nvidia-smi', ['--query-compute-apps=pid,process_name,used_memory', '--format=csv,noheader'], { encoding: 'utf8' });
  console.log(`condição: carga ${os.loadavg().map(x => x.toFixed(1)).join(' ')} · ${os.cpus().length} núcleos · RTX: ${(smi.stdout || 'sem nvidia-smi').trim()}`);
  console.log(`  processos de computação na RTX: ${(procs.stdout || '').trim().replace(/\n/g, '; ') || 'nenhum'}`);
  console.log(`  arquivos: ${ARQS.join(' ')} · N=${N} · logs em ${LOGS}\n`);
  const linhas = [];
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < CONFIGS.length; k++) {
      const c = CONFIGS[(k + i) % CONFIGS.length];   // gira a ordem a cada rodada
      const carga = +os.loadavg()[0].toFixed(1), t0 = Date.now();
      const r = await Promise.all(c.map(navegador));
      const l = { rodada: i, config: c.join('+'), parede_s: +((Date.now() - t0) / 1000).toFixed(1), carga, r };
      linhas.push(l);
      console.log(JSON.stringify(l));
    }
  }
  console.log('\nRESUMO (medianas; parede = as duas metades juntas):');
  for (const c of CONFIGS.map(x => x.join('+'))) {
    const ls = linhas.filter(l => l.config === c), rs = ls.flatMap(l => l.r);
    const s = k => mediana(rs.map(r => r.sonda[k]).filter(Number.isFinite));
    console.log(`  ${c.padEnd(20)} parede ${mediana(ls.map(l => l.parede_s))} s · testes ${mediana(rs.map(r => r.testes_s))} s · subida ${s('boot')} ms · ` +
      `600 passos ${s('passos')} ms · 60 quadros ${s('quadros60')} ms · falhas ${rs.reduce((a, r) => a + r.fail, 0)}/${rs.reduce((a, r) => a + r.fail + r.pass, 0)} ` +
      `${[...new Set(rs.flatMap(r => r.falhas))].join(' | ')}`);
  }
})();
