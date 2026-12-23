/* ================================================================
   Runner da suíte: enumera test/*.test.js em JS e repassa pro
   node --test. Por quê: `node --test test/` (diretório) não resolve
   no node do Windows, e o glob "test/*.test.js" só existe no node 21+
   (aqui roda 20). Isto funciona em qualquer node >=18, em qualquer SO.

   Triagem automática de flake (gap 15): arquivo que falhou na suíte
   re-roda ISOLADO até 3x — dois passes consecutivos = FLAKE (protocolo do
   CLAUDE.md: portas fixas + boot >60s sob carga), continua falhando
   = REGRESSÃO REAL (exit 1). Só flakes = suíte VERDE (exit 0).
   O stdout do node passa por pipe (TAP sempre) pra permitir o parse
   das linhas `location:` que atribuem falha a arquivo.
   ================================================================ */
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const dir = process.env.QA_TEST_DIR || path.join(__dirname, '..', 'test');
const files = fs.readdirSync(dir)
  .filter(f => f.endsWith('.test.js'))
  .sort()
  .map(f => path.join(dir, f));

if (!files.length) { console.error('nenhum teste em ' + dir); process.exit(1); }

function runNode(args, tee) {
  return new Promise(resolve => {
    const p = spawn(process.execPath, args, { stdio: ['inherit', 'pipe', 'inherit'] });
    let buf = '';
    p.stdout.on('data', c => { buf += c; if (tee) process.stdout.write(c); });
    p.on('close', code => resolve({ code: code == null ? 1 : code, out: buf }));
  });
}

/* `--grupos=N`: N arquivos ao mesmo tempo, cada um no seu `node --test`.
   A suíte era sequencial por causa das PORTAS FIXAS por arquivo; aqui dois
   arquivos que citam a mesma porta nunca rodam juntos, que é a mesma garantia.
   A triagem abaixo continua um arquivo por vez, depois que todos terminaram:
   flake se julga com a máquina livre. `--so=regex` filtra pelo nome. */
const opcao = nome => (process.argv.find(a => a.startsWith(`--${nome}=`)) || '').split('=')[1];
const grupos = Math.max(1, Math.floor(+opcao('grupos')) || 1);
const extras = process.argv.slice(2).filter(a => !/^--(grupos|so)=/.test(a));
const so = opcao('so');
if (so) files.splice(0, files.length, ...files.filter(f => new RegExp(so).test(path.basename(f))));
if (!files.length) { console.error('nenhum arquivo casa com --so=' + so); process.exit(1); }

function portasDe(arquivo) {
  const src = fs.readFileSync(arquivo, 'utf8');
  const p = new Set([...src.matchAll(/port\w*\s*[:=]\s*(?:process\.env\.\w+\s*\|\|\s*)?(\d{4,5})\b/gi)].map(m => +m[1]));
  const soma = Math.max(0, ...[...src.matchAll(/PORT\w*\s*\+\s*(\d)\b/g)].map(m => +m[1]));
  for (const base of [...p]) for (let i = 1; i <= soma; i++) p.add(base + i);
  /* PORTA QUE ANDA: `4120 + (porta++ % 10)` ocupa a faixa inteira, e
     `nextPort++` sobe um servidor por caso. Só a base reservada dava
     EADDRINUSE com o arquivo vizinho. */
  for (const m of src.matchAll(/(\d{4,5})\s*\+\s*\(\w+\+\+\s*%\s*(\d+)\)/g)) for (let i = 0; i < +m[2]; i++) p.add(+m[1] + i);
  for (const m of src.matchAll(/let\s+(\w*port\w*)\s*=\s*(\d{4,5})\b/gi)) {
    if (src.includes(`${m[1]}++`)) for (let i = 0; i < 80; i++) p.add(+m[2] + i);
  }
  return p;
}

async function emGrupos(base) {
  // os demorados primeiro: um arquivo longo pego por último segura o fim da fila sozinho
  const arqDuracoes = path.join(__dirname, '..', 'output', 'test-duracoes.json');
  let duracoes = {};
  try { duracoes = JSON.parse(fs.readFileSync(arqDuracoes, 'utf8')); } catch { /* 1ª rodada: ordem alfabética */ }
  const dur = f => duracoes[path.basename(f)] ?? Infinity;
  const fila = files.map(f => ({ f, portas: portasDe(f) })).sort((a, b) => (dur(b.f) > dur(a.f) ? 1 : dur(b.f) < dur(a.f) ? -1 : 0));
  const ocupadas = new Set(), placar = { tests: 0, pass: 0, fail: 0, cancelled: 0, skipped: 0 };
  const t0 = Date.now();
  let saida = '', code = 0, feitos = 0, acordar = [];
  const trabalhador = async () => {
    while (fila.length) {
      const i = fila.findIndex(x => ![...x.portas].some(p => ocupadas.has(p)));
      if (i < 0) { await new Promise(r => acordar.push(r)); continue; }
      const { f, portas } = fila.splice(i, 1)[0];
      portas.forEach(p => ocupadas.add(p));
      const inicio = Date.now();
      const r = await runNode([...base, f, ...extras], false);
      duracoes[path.basename(f)] = Date.now() - inicio;
      portas.forEach(p => ocupadas.delete(p));
      acordar.splice(0).forEach(fn => fn());
      for (const k in placar) placar[k] += +((new RegExp(`^# ${k} (\\d+)`, 'm').exec(r.out) || [])[1] || 0);
      feitos++;
      if (r.code) { code = 1; process.stdout.write(r.out); saida += r.out + `\nlocation: '${f}:1:1'\n`; }
      console.log(`[${feitos}/${files.length}] ${r.code ? 'FALHOU' : 'ok'} ${path.basename(f)}`);
    }
  };
  await Promise.all(Array.from({ length: grupos }, trabalhador));
  try {
    fs.mkdirSync(path.dirname(arqDuracoes), { recursive: true });
    fs.writeFileSync(arqDuracoes, JSON.stringify(duracoes, null, 1));
  } catch { /* só a ordem da próxima rodada depende disto */ }
  console.log(`\nPLACAR (${grupos} por vez, ${Math.round((Date.now() - t0) / 1000)} s): ` +
    Object.entries(placar).map(([k, v]) => `${k} ${v}`).join(' · '));
  return { code, out: saida };
}

(async () => {
  const base = ['--test', '--test-concurrency=1'];
  const main = grupos > 1 ? await emGrupos(base) : await runNode([...base, ...files, ...extras], true);
  if (main.code === 0) process.exit(0);

  // atribuição de falha por arquivo: linhas "location: '/abs/x.test.js:l:c'"
  const failed = [...new Set(
    [...main.out.matchAll(/location: '([^']+\.test\.js):\d+/g)].map(m => m[1]),
  )].filter(f => files.includes(f));
  if (!failed.length) process.exit(main.code); // crash sem atribuição — não mascarar

  console.log(`\n=== triagem de flake: ${failed.length} arquivo(s) falharam — re-rodando ISOLADO ===`);
  const regress = [];
  for (const f of failed) {
    let consecutivePasses = 0;
    for (let round = 1; round <= 3 && consecutivePasses < 2; round++) {
      console.log(`  → ${path.basename(f)} (isolado, rodada ${round})`);
      const passed = (await runNode([...base, f], false)).code === 0;
      consecutivePasses = passed ? consecutivePasses + 1 : 0;
    }
    const ok = consecutivePasses >= 2;
    console.log(`  ${ok ? 'FLAKE' : 'REGRESSÃO REAL'}: ${path.basename(f)}`);
    if (!ok) regress.push(f);
  }
  if (regress.length) {
    console.error(`\n${regress.length} regressão(ões) real(is): ${regress.map(f => path.basename(f)).join(', ')}`);
    process.exit(1);
  }
  console.log('\nsó flakes — suíte VERDE (2 passes isolados consecutivos)');
  process.exit(0);
})();
