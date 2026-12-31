'use strict';
/* GRAFO DOS MÓDULOS para as regras do lint que olham OUTRO arquivo
   (scripts/eslint/regras.js): o que cada módulo exporta e quem ele importa.

   Por que existe: o cache do ESLint (--cache) guarda o resultado POR ARQUIVO.
   Uma regra que confere "o nome importado existe no outro módulo" tem a
   resposta presa ao OUTRO arquivo — se ele muda, o importador seguiria
   aprovado no cache, calado. Por isso `assinatura()` entra nos `settings` do
   eslint.config.js: o ESLint guarda o hash da configuração junto de cada
   resultado, e qualquer mudança de exportação ou de aresta de importação muda
   a configuração e derruba o cache inteiro. Mexer só no CORPO de uma função
   não muda a assinatura, e o cache vale.

   O que já foi lido fica em .lint-cache/grafo.json (fora do git), pela data e
   pelo tamanho do arquivo: ler os 207 módulos do jogo do zero custa ~1 s.

   Resolução: caminho relativo e caminho da raiz do site ('/js/x.js', usado nos
   trechos que os testes rodam no navegador) viram arquivo do repositório; os
   nomes nus seguem o importmap do index.html (o cliente roda three@0.184.0,
   o pacote `three-cliente`). Nome nu desconhecido não é conferido. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
// o espree do PRÓPRIO eslint (dependência dele, sem pacote novo)
const espree = require(require.resolve('espree', { paths: [path.dirname(require.resolve('eslint'))] }));

const RAIZ = path.resolve(__dirname, '..', '..');
const ARQ_CACHE = path.join(RAIZ, '.lint-cache', 'grafo.json');
const VERSAO = 1;
const MODULOS = path.join(RAIZ, 'node_modules');
const NUS = [
  ['three/addons/', path.join(MODULOS, 'three-cliente', 'examples', 'jsm') + path.sep],
  ['three', path.join(MODULOS, 'three-cliente', 'build', 'three.module.js')],
  ['cannon-es', path.join(MODULOS, 'cannon-es', 'dist', 'cannon-es.js')],
];

let cache = null;
let sujo = false;

function carregarCache() {
  if (cache) return cache;
  try {
    const c = JSON.parse(fs.readFileSync(ARQ_CACHE, 'utf8'));
    cache = c && c.versao === VERSAO ? c.arquivos : {};
  } catch { cache = {}; }
  return cache;
}

function gravarCache() {
  if (!sujo) return;
  sujo = false;
  try {
    fs.mkdirSync(path.dirname(ARQ_CACHE), { recursive: true });
    // escrita atômica: com --concurrency, mais de um processo pode gravar
    const tmp = `${ARQ_CACHE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ versao: VERSAO, arquivos: cache }));
    fs.renameSync(tmp, ARQ_CACHE);
  } catch { /* cache é só aceleração */ }
}

function resolver(deArquivo, spec) {
  if (typeof spec !== 'string') return null;
  if (spec.startsWith('./') || spec.startsWith('../')) return path.resolve(path.dirname(deArquivo), spec);
  if (spec.startsWith('/') && !spec.startsWith('/vendor/')) return path.join(RAIZ, spec);
  for (const [nome, alvo] of NUS) {
    if (nome.endsWith('/') ? spec.startsWith(nome) : spec === nome) return nome.endsWith('/') ? alvo + spec.slice(nome.length) : alvo;
  }
  return null;
}

/* O que um módulo ESM declara: nomes exportados, `export *` e importações
   estáticas. `null` se o arquivo não existe ou não é ESM legível. */
function analisar(texto) {
  const ast = espree.parse(texto, { ecmaVersion: 'latest', sourceType: 'module' });
  const nomes = new Set(), estrelas = [], importa = [];
  const nomesDoPadrao = (p, out) => {
    if (!p) return;
    if (p.type === 'Identifier') out.add(p.name);
    else if (p.type === 'ObjectPattern') for (const q of p.properties) nomesDoPadrao(q.type === 'RestElement' ? q.argument : q.value, out);
    else if (p.type === 'ArrayPattern') for (const q of p.elements) nomesDoPadrao(q && q.type === 'RestElement' ? q.argument : q, out);
    else if (p.type === 'AssignmentPattern') nomesDoPadrao(p.left, out);
  };
  const nomeDe = n => (n.type === 'Literal' ? String(n.value) : n.name);
  for (const n of ast.body) {
    if (n.type === 'ImportDeclaration') importa.push(n.source.value);
    else if (n.type === 'ExportDefaultDeclaration') nomes.add('default');
    else if (n.type === 'ExportAllDeclaration') {
      importa.push(n.source.value);
      if (n.exported) nomes.add(nomeDe(n.exported)); else estrelas.push(n.source.value);
    } else if (n.type === 'ExportNamedDeclaration') {
      if (n.source) importa.push(n.source.value);
      if (n.declaration) {
        const d = n.declaration;
        if (d.type === 'VariableDeclaration') for (const v of d.declarations) nomesDoPadrao(v.id, nomes);
        else if (d.id) nomes.add(d.id.name);
      }
      for (const s of n.specifiers) nomes.add(nomeDe(s.exported));
    }
  }
  return { nomes: [...nomes].sort(), estrelas, importa };
}

function info(abs) {
  const c = carregarCache();
  let st;
  try { st = fs.statSync(abs); } catch { return null; }
  if (!st.isFile()) return null;
  const k = c[abs];
  if (k && k.m === st.mtimeMs && k.t === st.size) return k.i;
  let i;
  try { i = analisar(fs.readFileSync(abs, 'utf8')); } catch { i = null; }
  c[abs] = { m: st.mtimeMs, t: st.size, i };
  sujo = true;
  return i;
}

/* Todos os nomes que um módulo oferece, seguindo `export *`. `aberto: true`
   quando algum `export *` não pôde ser lido: aí não se acusa nome nenhum. */
function exportacoes(abs, vistos = new Set()) {
  const i = info(abs);
  if (!i) return null;
  if (vistos.has(abs)) return { nomes: new Set(), aberto: false };
  vistos.add(abs);
  const nomes = new Set(i.nomes);
  let aberto = false;
  for (const e of i.estrelas) {
    const alvo = resolver(abs, e);
    const sub = alvo && exportacoes(alvo, vistos);
    if (!sub) { aberto = true; continue; }
    if (sub.aberto) aberto = true;
    for (const n of sub.nomes) if (n !== 'default') nomes.add(n);
  }
  return { nomes, aberto };
}

/* Fecho das importações estáticas a partir das entradas (só arquivos do
   repositório: o three e o cannon não entram). */
function fecho(entradas) {
  const vistos = new Set(), fila = entradas.map(e => path.resolve(RAIZ, e));
  while (fila.length) {
    const a = fila.pop();
    if (vistos.has(a) || !a.startsWith(RAIZ) || a.startsWith(MODULOS)) continue;
    const i = info(a);
    if (!i) continue;
    vistos.add(a);
    for (const s of i.importa) { const r = resolver(a, s); if (r) fila.push(r); }
  }
  return vistos;
}

function modulosDoJogo() {
  const out = [path.join(RAIZ, 'game.js')];
  const pasta = path.join(RAIZ, 'js');
  for (const f of fs.readdirSync(pasta, { recursive: true })) if (String(f).endsWith('.js')) out.push(path.join(pasta, String(f)));
  return out.sort();
}

/* Hash de tudo o que as regras de outro arquivo leem: exportações e arestas
   de cada módulo do jogo, mais as do three/cannon que ele importa. */
function assinatura() {
  const h = crypto.createHash('sha1');
  const vistos = new Set();
  const visitar = abs => {
    if (vistos.has(abs)) return;
    vistos.add(abs);
    const i = info(abs);
    h.update(abs.slice(RAIZ.length) + '\0' + JSON.stringify(i) + '\n');
    if (!i) return;
    for (const s of i.importa) { const r = resolver(abs, s); if (r) visitar(r); }
  };
  for (const f of modulosDoJogo()) visitar(f);
  gravarCache();
  return h.digest('hex');
}

module.exports = { RAIZ, resolver, exportacoes, fecho, assinatura };
