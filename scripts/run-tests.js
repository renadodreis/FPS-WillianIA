/* ================================================================
   Runner da suíte: enumera test/*.test.js em JS e roda cada arquivo no
   seu `node --test`. Por quê: `node --test test/` (diretório) não resolve
   no node do Windows, e o glob "test/*.test.js" só existe no node 21+
   (aqui roda 20). Isto funciona em qualquer node >=18, em qualquer SO.

   Triagem automática de flake (gap 15): arquivo que falhou na suíte
   re-roda ISOLADO até 3x — dois passes consecutivos = FLAKE (protocolo do
   CLAUDE.md: portas fixas + boot >60s sob carga), continua falhando
   = REGRESSÃO REAL (exit 1). Só flakes = suíte VERDE (exit 0).

   O REGISTRO (docs/testes.md): cada arquivo que roda grava a duração dele, a
   de cada caso de primeiro nível (o `duration_ms` do TAP), a carga da
   máquina e se falhou, em ~/.cache/fps-testes/duracoes.json (QA_DURACOES
   troca o caminho). Fica fora da árvore de propósito: as rodadas completas
   rodam em cópias e worktrees, e cada uma escrevia o seu output/ e o perdia.
   A fila sai dele: o que falhou na última rodada DESTA árvore primeiro, depois
   o mais longo primeiro. A rodada termina com os dez arquivos mais caros.

   Opções (todas opcionais; sem nenhuma, é a suíte de sempre, um por vez):
     --grupos=N    N arquivos de navegador/servidor ao mesmo tempo
     --puros=K     arquivos sem navegador, servidor nem porta numa faixa
                   própria, K ao mesmo tempo (só com --grupos > 1; padrão
                   abaixo, em PUROS_PADRAO)
     --so=regex    só os arquivos cujo nome casa
     --so-falhas   só o que falhou na última rodada desta árvore
     --lista=arq   só os arquivos listados (um por linha; usado pelo test:perto)
     --gpu=dividir os grupos alternam integrada e RTX (QA_GPU por grupo)
   Variáveis: QA_PORTAS (desloca as portas fixas, como sempre), QA_PORTA_LIVRE=0
   (desliga a porta do sistema), QA_GPU, QA_CACHE_GPU=0, QA_DURACOES.
   ================================================================ */
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Grafo = require('./testes-grafo.js');

const ROOT = path.join(__dirname, '..');
const dir = process.env.QA_TEST_DIR || path.join(ROOT, 'test');
const files = fs.readdirSync(dir)
  .filter(f => f.endsWith('.test.js'))
  .sort()
  .map(f => path.join(dir, f));

if (!files.length) { console.error('nenhum teste em ' + dir); process.exit(1); }

const opcao = nome => (process.argv.find(a => a.startsWith(`--${nome}=`)) || '').split('=').slice(1).join('=');
const tem = nome => process.argv.includes(`--${nome}`);
const grupos = Math.max(1, Math.floor(+opcao('grupos')) || 1);
/* Medido em docs/testes.md ("Mais em paralelo"): a faixa dos puros com 4 ao
   mesmo tempo, ao lado de 2 navegadores, não criou falha de tempo. */
const PUROS_PADRAO = 4;
const puros = grupos > 1 ? Math.max(0, Math.floor(+(opcao('puros') || PUROS_PADRAO))) : 0;
const extras = process.argv.slice(2).filter(a => !/^--(grupos|so|puros|lista|gpu)=/.test(a) && a !== '--so-falhas');

/* ---------- registro ---------- */
const ARQ_REGISTRO = process.env.QA_DURACOES ||
  path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'fps-testes', 'duracoes.json');
const ARQ_ANTIGO = path.join(ROOT, 'output', 'test-duracoes.json');   // o formato velho: { arquivo: ms }
const lerJson = arq => { try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { return null; } };
function lerRegistro() {
  const r = lerJson(ARQ_REGISTRO);
  return r && r.versao === 2 ? r : { versao: 2, arquivos: {}, falhas: {} };
}
const registro = lerRegistro();
const antigo = lerJson(ARQ_ANTIGO) || {};
const novos = {};   // o que ESTA rodada mediu: só isso é escrito por cima
let falhasDaRodada = null;
function gravarRegistro() {
  try {
    const atual = lerRegistro();   // outra árvore pode ter gravado no meio: junta
    Object.assign(atual.arquivos, novos);
    if (falhasDaRodada) atual.falhas[ROOT] = falhasDaRodada;
    fs.mkdirSync(path.dirname(ARQ_REGISTRO), { recursive: true });
    const tmp = `${ARQ_REGISTRO}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(atual));
    fs.renameSync(tmp, ARQ_REGISTRO);
  } catch (e) { console.error(`(registro de durações não gravado: ${e.message})`); }
  try {
    const plano = { ...antigo };
    for (const [k, v] of Object.entries(novos)) plano[k] = v.ms;
    fs.mkdirSync(path.dirname(ARQ_ANTIGO), { recursive: true });
    fs.writeFileSync(ARQ_ANTIGO, JSON.stringify(plano, null, 1));
  } catch { /* o formato velho é só compatibilidade */ }
}
const duracao = f => {
  const b = path.basename(f);
  return (registro.arquivos[b] && registro.arquivos[b].ms) ?? antigo[b] ?? Infinity;
};
const falhouAntes = new Set((registro.falhas[ROOT] || []));

/* ---------- filtros ---------- */
const so = opcao('so');
if (so) files.splice(0, files.length, ...files.filter(f => new RegExp(so).test(path.basename(f))));
const lista = opcao('lista');
if (lista) {
  const quer = new Set(fs.readFileSync(lista, 'utf8').split('\n').map(l => path.basename(l.trim())).filter(Boolean));
  files.splice(0, files.length, ...files.filter(f => quer.has(path.basename(f))));
}
if (tem('so-falhas')) {
  files.splice(0, files.length, ...files.filter(f => falhouAntes.has(path.basename(f))));
  if (!files.length) { console.log('nenhuma falha registrada na última rodada desta árvore'); process.exit(0); }
}
if (!files.length) { console.error('nenhum arquivo casa com ' + (so ? '--so=' + so : '--lista=' + lista)); process.exit(1); }

/* ---------- um arquivo ---------- */
function casosDoTap(out) {
  /* casos de primeiro nível: "ok N - nome" sem recuo, e o duration_ms logo abaixo */
  const casos = {};
  const re = /^(not )?ok \d+ - (.*)\n {2}---\n {2}duration_ms: ([\d.]+)/gm;
  for (const m of out.matchAll(re)) casos[m[2].replace(/ # (SKIP|TODO).*$/, '')] = Math.round(+m[3]);
  return casos;
}

function runNode(args, tee, env = {}) {
  return new Promise(resolve => {
    const p = spawn(process.execPath, args, { stdio: ['inherit', 'pipe', 'inherit'], env: { ...process.env, ...env } });
    let buf = '';
    p.stdout.on('data', c => { buf += c; if (tee) process.stdout.write(c); });
    p.on('close', code => resolve({ code: code == null ? 1 : code, out: buf }));
  });
}

const base = ['--test', '--test-concurrency=1'];
const placar = { tests: 0, pass: 0, fail: 0, cancelled: 0, skipped: 0 };
const custos = [];   // [ms, arquivo, casos]

/* O ambiente de cada arquivo. Porta do sistema para quem só usa `h.port`;
   GPU por grupo quando `--gpu=dividir`. */
function ambiente(f, grupo) {
  const env = {};
  const c = Grafo.classificar(f);
  if (c.portaLivre && process.env.QA_PORTA_LIVRE !== '0') env.QA_PORTA_LIVRE = '1';
  if (opcao('gpu') === 'dividir' && c.tipo === 'navegador') env.QA_GPU = grupo % 2 ? 'nvidia' : 'integrada';
  return env;
}

async function rodarArquivo(f, { tee, grupo, faixa }) {
  const env = ambiente(f, grupo);
  const inicio = Date.now(), carga = +os.loadavg()[0].toFixed(1);
  const r = await runNode([...base, f, ...extras], tee, env);
  const ms = Date.now() - inicio;
  const casos = casosDoTap(r.out);
  const b = path.basename(f);
  const ant = registro.arquivos[b] || {};
  novos[b] = {
    ms, quando: new Date().toISOString(), carga, falhou: !!r.code, faixa,
    casos, historico: [...(ant.historico || []), { quando: new Date().toISOString(), ms, carga, ok: !r.code }].slice(-10),
  };
  custos.push([ms, b, casos]);
  for (const k in placar) placar[k] += +((new RegExp(`^# ${k} (\\d+)`, 'm').exec(r.out) || [])[1] || 0);
  return { ...r, env };
}

/* ---------- a fila ---------- */
async function rodarTudo() {
  // falhou na última rodada desta árvore primeiro; depois o mais longo (desconhecido conta como longo)
  const ordem = (a, b) => (falhouAntes.has(path.basename(b.f)) - falhouAntes.has(path.basename(a.f))) ||
    (duracao(b.f) > duracao(a.f) ? 1 : duracao(b.f) < duracao(a.f) ? -1 : 0);
  const todos = files.map(f => {
    const c = Grafo.classificar(f);
    // porta do sistema não trava nada; o resto trava as portas fixas dele, como antes
    const livre = c.portaLivre && process.env.QA_PORTA_LIVRE !== '0';
    return { f, portas: livre ? new Set() : c.portas, puro: c.tipo === 'puro' };
  }).sort(ordem);
  const filaPuros = puros ? todos.filter(x => x.puro) : [];
  const fila = puros ? todos.filter(x => !x.puro) : todos;
  const ocupadas = new Set(), falhas = [];
  const t0 = Date.now();
  let feitos = 0;
  const acordar = [];
  const tee = grupos === 1;
  const concluir = (f, r) => {
    feitos++;
    if (r.code) {
      falhas.push({ f, env: r.env });
      if (!tee) process.stdout.write(r.out);
    }
    console.log(`[${feitos}/${files.length}] ${r.code ? 'FALHOU' : 'ok'} ${path.basename(f)} (${(novos[path.basename(f)].ms / 1000).toFixed(1)} s)`);
    gravarRegistro();   // rodada interrompida não perde o que já mediu
  };
  const trabalhador = async grupo => {
    while (fila.length) {
      const i = fila.findIndex(x => ![...x.portas].some(p => ocupadas.has(p)));
      if (i < 0) { await new Promise(r => acordar.push(r)); continue; }
      const { f, portas } = fila.splice(i, 1)[0];
      portas.forEach(p => ocupadas.add(p));
      const r = await rodarArquivo(f, { tee, grupo, faixa: 'grupos' });
      portas.forEach(p => ocupadas.delete(p));
      acordar.splice(0).forEach(fn => fn());
      concluir(f, r);
    }
  };
  const trabalhadorPuro = async () => {
    while (filaPuros.length) {
      const { f } = filaPuros.shift();
      concluir(f, await rodarArquivo(f, { tee: false, grupo: 0, faixa: 'puros' }));
    }
  };
  await Promise.all([
    ...Array.from({ length: grupos }, (_, g) => trabalhador(g)),
    ...Array.from({ length: puros }, trabalhadorPuro),
  ]);
  const seg = Math.round((Date.now() - t0) / 1000);
  console.log(`\nPLACAR (${grupos} por vez${puros ? ` + ${puros} puros` : ''}, ${seg} s): ` +
    Object.entries(placar).map(([k, v]) => `${k} ${v}`).join(' · '));
  return falhas;
}

function maisCaros() {
  if (custos.length < 2) return;
  custos.sort((a, b) => b[0] - a[0]);
  console.log('\nOS DEZ MAIS CAROS desta rodada (arquivo · s · caso mais longo):');
  for (const [ms, b, casos] of custos.slice(0, 10)) {
    const [nome, cms] = Object.entries(casos).sort((x, y) => y[1] - x[1])[0] || ['', 0];
    console.log(`  ${(ms / 1000).toFixed(1).padStart(7)} s  ${b}${nome ? `  ·  ${(cms / 1000).toFixed(1)} s em "${nome.slice(0, 70)}"` : ''}`);
  }
  console.log(`  (registro: ${ARQ_REGISTRO})`);
}

(async () => {
  const falhas = await rodarTudo();
  maisCaros();
  /* rodada parcial (--so, --lista) não apaga a falha de quem ela não rodou */
  const rodados = new Set(files.map(f => path.basename(f)));
  falhasDaRodada = [...[...falhouAntes].filter(b => !rodados.has(b)), ...falhas.map(x => path.basename(x.f))];
  if (!falhas.length) { gravarRegistro(); process.exit(0); }

  console.log(`\n=== triagem de flake: ${falhas.length} arquivo(s) falharam — re-rodando ISOLADO ===`);
  const regress = [];
  for (const { f, env } of falhas) {
    let consecutivePasses = 0;
    for (let round = 1; round <= 3 && consecutivePasses < 2; round++) {
      console.log(`  → ${path.basename(f)} (isolado, rodada ${round})`);
      const passed = (await runNode([...base, f], false, env)).code === 0;
      consecutivePasses = passed ? consecutivePasses + 1 : 0;
    }
    const ok = consecutivePasses >= 2;
    console.log(`  ${ok ? 'FLAKE' : 'REGRESSÃO REAL'}: ${path.basename(f)}`);
    const b = path.basename(f);
    if (novos[b]) novos[b].triagem = ok ? 'flake' : 'regressao';
    if (!ok) regress.push(f);
  }
  /* --so-falhas da próxima vez roda o que falhou de verdade e o flake também:
     flake que se repete em rodadas diferentes vai para conserto (historico) */
  gravarRegistro();
  if (regress.length) {
    console.error(`\n${regress.length} regressão(ões) real(is): ${regress.map(f => path.basename(f)).join(', ')}`);
    process.exit(1);
  }
  console.log('\nsó flakes — suíte VERDE (2 passes isolados consecutivos)');
  process.exit(0);
})();
