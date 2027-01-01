#!/usr/bin/env node
/* ================================================================
   TESTE DO DESENVOLVIMENTO (npm run test:perto): roda só o que a mudança
   alcança, em até ~3 minutos, e DIZ o que deixou de fora.

   NÃO SUBSTITUI a bateria completa (npm test). O ciclo do dono continua
   deploy → suíte COMPLETA → conserto → redeploy. Isto é a peneira de antes.

   Como escolhe (cada arquivo de teste ganha pontos; maior primeiro):
     1000 o próprio teste mudou
      500 um helper que ele usa mudou (test/helpers/)
      300 ele importa o módulo mudado (grafo estático: require/import, e os
          `import('/js/x.js')` de dentro da página)
      250 o nome dele tem o nome do módulo (transito.js → transito.test.js)
      200 ele cita o arquivo (`js/transito.js`, `'transito.js'`)
     ≤150 ele menciona o nome do módulo, ou as palavras RARAS das linhas
          mudadas num arquivo largo (game.js, br-game.js, server.js,
          index.html, style.css: o grafo não serve neles, porque o game.js
          importa o jogo inteiro e todo teste de navegador o carrega)
      ...  o mapa escrito (scripts/testes-mapa.json), para o que nada acima vê
   O orçamento usa a duração registrada de cada arquivo (o registro do
   run-tests.js) com 2 navegadores e 4 puros ao mesmo tempo.

   Uso:
     npm run test:perto                 o que mudou desde o HEAD (e o não rastreado)
     npm run test:perto -- --desde=dev  o que mudou desde o ramo dev
     ... --mostrar                      só diz o que rodaria
     ... --orcamento=300                outro alvo, em segundos
     ... --prova=12                     confere a escolha nos últimos commits
                                        que mudaram código E teste
   ================================================================ */
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const Grafo = require('./testes-grafo.js');

const ROOT = Grafo.ROOT;
const rel = a => path.relative(ROOT, a).split(path.sep).join('/');
const opcao = nome => (process.argv.find(a => a.startsWith(`--${nome}=`)) || '').split('=').slice(1).join('=');
const tem = nome => process.argv.includes(`--${nome}`);
const git = (...a) => {
  const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${r.stderr}`);
  return r.stdout;
};

const ORCAMENTO = +(opcao('orcamento') || 180);
const FOLGA = 90;   // s que sobram para os parentes quando os obrigatórios passam do alvo
const NAVEGADORES = Math.max(1, +(opcao('grupos') || 2));
const PUROS = Math.max(1, +(opcao('puros') || 4));
const LARGOS = /^(game|br-game|multiplayer-client|server|city-destruction-client|city-destruction-protocol|ship-protocol)\.js$|^index\.html$|^style\.css$/;

/* ---------- o que mudou ---------- */
function mudancasDoTrabalho(desde) {
  const nomes = new Set([
    ...git('diff', '--name-only', desde || 'HEAD').split('\n'),
    ...git('ls-files', '--others', '--exclude-standard').split('\n'),
  ].filter(n => n && !/^(node_modules|output)(\/|$)/.test(n)));
  return [...nomes].map(n => ({
    arquivo: n,
    diff: () => {
      try {
        const d = git('diff', desde || 'HEAD', '--', n);
        if (d) return d;
        return fs.readFileSync(path.join(ROOT, n), 'utf8').split('\n').map(l => '+' + l).join('\n');   // não rastreado: tudo é novo
      } catch { return ''; }
    },
  }));
}
function mudancasDoCommit(sha) {
  return git('diff-tree', '--no-commit-id', '--name-only', '-r', sha).split('\n').filter(Boolean)
    .map(n => ({ arquivo: n, diff: () => git('show', '--format=', sha, '--', n) }));
}

/* ---------- registro de durações (o do run-tests.js) ---------- */
function duracoes() {
  const arq = process.env.QA_DURACOES ||
    path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'fps-testes', 'duracoes.json');
  const d = {};
  try { Object.assign(d, JSON.parse(fs.readFileSync(path.join(ROOT, 'output', 'test-duracoes.json'), 'utf8'))); } catch { /* sem o velho */ }
  try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(arq, 'utf8')).arquivos || {})) d[k] = v.ms; } catch { /* sem registro */ }
  return d;
}

/* ---------- índice dos testes ---------- */
const testes = Grafo.listarTestes();
const PALAVRA = /[A-Za-z_$À-ÿ][\wÀ-ÿ$]{3,}/g;
const indice = testes.map(t => {
  const src = Grafo.fonte(t);
  const nome = path.basename(t, '.test.js');
  const palavras = new Set(src.match(PALAVRA) || []);
  return { t, nome, src, baixo: src.toLowerCase(), palavras, tokens: nome.split(/[-_.]/), tipo: Grafo.classificar(t).tipo };
});
const df = new Map();   // em quantos testes cada palavra aparece
for (const x of indice) for (const p of x.palavras) df.set(p, (df.get(p) || 0) + 1);
const COMUNS = new Set(['const', 'function', 'return', 'await', 'async', 'window', 'this', 'true', 'false', 'null', 'undefined', 'length', 'push', 'Math', 'else', 'typeof']);

let fechos = null;
function fechoDe(t) {
  fechos = fechos || new Map();
  if (!fechos.has(t)) {
    // não atravessa os arquivos largos: quem os importa alcançaria o jogo inteiro
    fechos.set(t, Grafo.fecho(t, a => LARGOS.test(rel(a))).arquivos);
  }
  return fechos.get(t);
}
let dependentes = null;   // módulo → quem o importa direto (fora dos testes)
function quemImporta(arq) {
  if (!dependentes) {
    dependentes = new Map();
    const todos = [];
    const varrer = d => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        if (/^(node_modules|\.git|output|\.claude|test|tests|assets|docs|\.venv)$/.test(e.name)) continue;
        const c = path.join(d, e.name);
        if (e.isDirectory()) varrer(c); else if (/\.js$/.test(e.name)) todos.push(c);
      }
    };
    varrer(ROOT);
    for (const a of todos) for (const b of Grafo.deps(a).arquivos) {
      if (!dependentes.has(b)) dependentes.set(b, new Set());
      dependentes.get(b).add(a);
    }
  }
  return dependentes.get(arq) || new Set();
}

const MAPA = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'testes-mapa.json'), 'utf8')).regras; } catch { return []; }
})();

/* ---------- a escolha ---------- */
function escolher(mudancas, { semTestes = false } = {}) {
  const pontos = new Map();   // teste → { p, porque: [] }
  const dar = (t, p, porque) => {
    const e = pontos.get(t) || { p: 0, porque: [] };
    e.p = Math.max(e.p, p) + (e.p ? Math.min(p, e.p) * 0.1 : 0);   // a melhor razão manda; as outras desempatam
    if (e.porque.length < 4) e.porque.push(porque);
    pontos.set(t, e);
  };
  const avisos = [];
  for (const { arquivo, diff } of mudancas) {
    const abs = path.join(ROOT, arquivo);
    if (/^test\/[^/]+\.test\.js$/.test(arquivo)) {
      if (!semTestes && fs.existsSync(abs)) dar(abs, 1000, 'mudou');
      continue;
    }
    if (/^test\/helpers\//.test(arquivo)) {
      if (/(harness|navegador)\.js$/.test(arquivo)) avisos.push(`${arquivo} é o motor dos testes de navegador: só a bateria completa cobre`);
      else for (const x of indice) if (fechoDe(x.t).has(abs)) dar(x.t, 500, `usa ${arquivo}`);
    }
    for (const r of MAPA) if (new RegExp(r.se).test(arquivo)) {
      for (const x of indice) if (r.roda.some(re => new RegExp(re).test(x.nome + '.test.js'))) dar(x.t, r.pontos || 150, `mapa: ${r.porque}`);
    }
    if (/^test\//.test(arquivo)) continue;
    const ehJs = /\.(m?js)$/.test(arquivo);
    const stem = path.basename(arquivo).replace(/\.[^.]+$/, '');
    if (ehJs && !LARGOS.test(arquivo)) {
      const baixo = stem.toLowerCase();
      for (const x of indice) {
        if (fechoDe(x.t).has(abs)) dar(x.t, Grafo.deps(x.t).arquivos.has(abs) ? 300 : 220, `importa ${arquivo}`);
        if (x.tokens.includes(baixo) || x.nome === baixo || (baixo.length >= 5 && x.nome.startsWith(baixo))) dar(x.t, 250, `nome ~ ${stem}`);
        if (x.src.includes(`${stem}.js`) || x.src.includes(arquivo)) dar(x.t, 200, `cita ${stem}.js`);
        else if (baixo.length >= 4) {
          const n = x.baixo.split(baixo).length - 1;
          if (n) dar(x.t, Math.min(150, 60 + 10 * n), `menciona ${stem} (${n}x)`);
        }
      }
      // um passo para trás no grafo: quem importa o módulo, citado pelo teste
      for (const d of quemImporta(abs)) {
        if (LARGOS.test(rel(d))) continue;
        const s = path.basename(d, '.js');
        for (const x of indice) if (x.src.includes(`${s}.js`)) dar(x.t, 40, `via ${s}.js`);
      }
    }
    if (LARGOS.test(arquivo) || /\.(css|html)$/.test(arquivo)) {
      /* arquivo largo: as palavras RARAS das linhas mudadas (e os módulos que elas importam) */
      const linhas = diff().split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l)).join('\n');
      const pal = new Set(linhas.match(PALAVRA) || []);
      for (const m of linhas.matchAll(/['"`]\.?\/?((?:js\/)?[\w/-]+\.js)['"`]/g)) {
        const s = path.basename(m[1], '.js');
        for (const x of indice) if (x.tokens.includes(s.toLowerCase()) || x.src.includes(`${s}.js`)) dar(x.t, 160, `${arquivo} mexe em ${s}.js`);
      }
      const raras = [...pal].filter(p => !COMUNS.has(p) && df.has(p) && df.get(p) <= 25);
      for (const x of indice) {
        let soma = 0; const quais = [];
        for (const p of raras) if (x.palavras.has(p)) { soma += Math.log(testes.length / df.get(p)); quais.push(p); }
        // o nome do teste nas linhas mudadas pesa como palavra rara
        for (const tk of x.tokens) if (tk.length >= 4 && linhas.toLowerCase().includes(tk)) { soma += 3; quais.push(tk); }
        if (soma >= 3) dar(x.t, Math.min(150, Math.round(25 * soma)), `${arquivo}: ${quais.slice(0, 3).join(', ')}`);
      }
    }
  }
  return { pontos, avisos };
}

function planejar(pontos, dur) {
  const est = x => dur[path.basename(x)] ?? (Grafo.classificar(x).tipo === 'puro' ? 3000 : 30000);
  // pontos em faixas de 25: dentro da faixa, o mais curto primeiro (cabe mais coisa no orçamento)
  const faixa = e => Math.floor(e.p / 25);
  const ordem = [...pontos].sort((a, b) => (faixa(b[1]) - faixa(a[1])) || (est(a[0]) - est(b[0])));
  let nav = 0, puro = 0;
  const dentro = [], fora = [];
  const parede = () => Math.max(nav / NAVEGADORES, puro / PUROS) / 1000;
  /* os obrigatórios (o teste que mudou) entram sempre, e numa mudança grande passavam sozinhos do alvo: nem o
     parente de 1 s cabia (13 arquivos, contra 67 da mudança menor da véspera). Os outros têm sempre a folga */
  const doObrigatorio = tipo => ordem.filter(([t, e]) => e.p >= 1000 && (Grafo.classificar(t).tipo === 'puro') === tipo).reduce((n, [t]) => n + est(t), 0);
  const limite = Math.max(ORCAMENTO, Math.max(doObrigatorio(false) / NAVEGADORES, doObrigatorio(true) / PUROS) / 1000 + FOLGA);
  for (const [t, e] of ordem) {
    const ms = est(t), ehPuro = Grafo.classificar(t).tipo === 'puro';
    const depois = ehPuro ? Math.max(nav / NAVEGADORES, (puro + ms) / PUROS) : Math.max((nav + ms) / NAVEGADORES, puro / PUROS);
    if (e.p >= 1000 || depois / 1000 <= limite) {
      dentro.push({ t, ...e, ms });
      if (ehPuro) puro += ms; else nav += ms;
    } else fora.push({ t, ...e, ms });
  }
  return { dentro, fora, parede: parede() };
}

function mostrar({ dentro, fora, parede }, avisos) {
  console.log(`test:perto — ${dentro.length} arquivo(s), estimativa ${Math.round(parede)} s (alvo ${ORCAMENTO} s, ${NAVEGADORES} navegadores + ${PUROS} puros)`);
  for (const x of dentro) console.log(`  ${String(Math.round(x.p)).padStart(4)}  ${path.basename(x.t).padEnd(42)} ${(x.ms / 1000).toFixed(0).padStart(4)} s  ${x.porque.join(' · ')}`);
  if (fora.length) {
    console.log(`\nDEIXADOS DE FORA (${fora.length}, ${Math.round(fora.reduce((s, x) => s + x.ms, 0) / 1000)} s somados) — a bateria completa roda:`);
    for (const x of fora.slice(0, 15)) console.log(`  ${String(Math.round(x.p)).padStart(4)}  ${path.basename(x.t).padEnd(42)} ${(x.ms / 1000).toFixed(0).padStart(4)} s  ${x.porque[0]}`);
    if (fora.length > 15) console.log(`  … e mais ${fora.length - 15}`);
  }
  for (const a of avisos) console.log(`\nAVISO: ${a}`);
  console.log('\nlembrete: isto NÃO substitui a bateria completa (npm test).');
}

/* ---------- a prova: os commits recentes que mudaram código e teste ---------- */
function prova(n, pular = 0) {
  const dur = duracoes();
  const linhas = git('log', '--format=%h', '-400').split('\n').filter(Boolean);
  let vistos = 0, pegos = 0, total = 0;
  const tabela = [];
  for (const sha of linhas) {
    if (vistos >= n) break;
    const m = mudancasDoCommit(sha);
    const testesDoCommit = m.map(x => x.arquivo).filter(a => /^test\/[^/]+\.test\.js$/.test(a) && fs.existsSync(path.join(ROOT, a)));
    const codigo = m.filter(x => !/^test\//.test(x.arquivo) && /\.(js|html|css|json)$/.test(x.arquivo));
    if (!testesDoCommit.length || !codigo.length) continue;
    if (pular > 0) { pular--; continue; }
    vistos++;
    const { pontos } = escolher(codigo, { semTestes: true });
    const plano = planejar(pontos, dur);
    const escolhidos = new Set(plano.dentro.map(x => rel(x.t)));
    const achou = testesDoCommit.filter(t => escolhidos.has(t));
    pegos += achou.length; total += testesDoCommit.length;
    tabela.push({ sha, assunto: git('log', '-1', '--format=%s', sha).trim().slice(0, 60), codigo: codigo.map(x => x.arquivo).join(' '),
      testes: testesDoCommit.map(t => `${path.basename(t)}${escolhidos.has(t) ? '' : pontos.has(path.join(ROOT, t)) ? ' (fora do orçamento)' : ' (NÃO ESCOLHIDO)'}`).join(', '),
      escolhidos: plano.dentro.length, estimativa_s: Math.round(plano.parede) });
  }
  for (const r of tabela) console.log(`${r.sha}  ${r.assunto}\n    código: ${r.codigo}\n    testes do commit: ${r.testes}\n    escolheria ${r.escolhidos} arquivo(s), ~${r.estimativa_s} s`);
  console.log(`\nPROVA: ${pegos} de ${total} testes mudados pelos ${vistos} commits seriam rodados (${Math.round(100 * pegos / Math.max(1, total))} %), sem olhar os próprios testes.`);
  return { pegos, total, vistos };
}

if (require.main === module) {
  if (opcao('prova')) { prova(+opcao('prova'), +(opcao('pular') || 0)); process.exit(0); }
  const mudancas = opcao('commit') ? mudancasDoCommit(opcao('commit')) : mudancasDoTrabalho(opcao('desde'));
  if (!mudancas.length) { console.log('nada mudou desde ' + (opcao('desde') || 'o HEAD') + ': nada a rodar'); process.exit(0); }
  const { pontos, avisos } = escolher(mudancas, { semTestes: tem('sem-testes') });
  const plano = planejar(pontos, duracoes());
  console.log(`mudou: ${mudancas.map(x => x.arquivo).join(' ')}\n`);
  mostrar(plano, avisos);
  if (tem('mostrar') || !plano.dentro.length) process.exit(0);
  const lista = path.join(os.tmpdir(), `fps-test-perto-${process.pid}.txt`);
  fs.writeFileSync(lista, plano.dentro.map(x => x.t).join('\n'));
  const r = spawnSync(process.execPath, [path.join(__dirname, 'run-tests.js'), `--lista=${lista}`,
    `--grupos=${NAVEGADORES}`, `--puros=${PUROS}`], { cwd: ROOT, stdio: 'inherit' });
  fs.rmSync(lista, { force: true });
  console.log('\nlembrete: isto NÃO substitui a bateria completa (npm test).');
  process.exit(r.status === null ? 1 : r.status);
}

module.exports = { escolher, planejar, mudancasDoCommit };
