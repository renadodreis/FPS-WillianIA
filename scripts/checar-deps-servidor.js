#!/usr/bin/env node
/* ================================================================
   GUARDA: o servidor e os filhos dele só têm `dependencies`.

   O Dockerfile roda `npm ci --omit=dev`. Com `three` em devDependencies,
   js/terrain.js (importado pelo servidor e pelos bots) não carregava em
   produção, e os bots rodaram SEM TERRENO, calados (CLAUDE.md). Isto percorre
   o grafo de importação de verdade (require, import, import(pathToFileURL(
   path.join(__dirname, ...))) e o filho que o server.js sobe) e falha ALTO se
   um pacote alcançado não estiver em `dependencies`. Roda no `npm run lint`.

   Limite declarado: import com caminho calculado (`n + '.js'`) não entra.
   --package=arq lê outro package.json (é como a reinjeção do defeito prova
   que a guarda pega).
   ================================================================ */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { builtinModules } = require('node:module');
const Grafo = require('./testes-grafo.js');

const ENTRADAS = ['server.js'];
const pkgArq = (process.argv.find(a => a.startsWith('--package=')) || '').slice(10) || path.join(Grafo.ROOT, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgArq, 'utf8'));
const deps = new Set(Object.keys(pkg.dependencies || {}));
const nativos = new Set(builtinModules.map(m => m.replace(/^node:/, '')));

const quem = new Map();   // pacote → primeiro arquivo que o importa
for (const e of ENTRADAS) {
  const abs = path.join(Grafo.ROOT, e);
  const { arquivos } = Grafo.fecho(abs, () => false, { amplo: false });
  for (const a of [abs, ...arquivos]) for (const p of Grafo.deps(a, { amplo: false }).pacotes) {
    if (!quem.has(p)) quem.set(p, path.relative(Grafo.ROOT, a));
  }
}
const faltam = [...quem].filter(([p]) => !nativos.has(p) && !deps.has(p));
if (faltam.length) {
  console.error('O SERVIDOR (ou um filho dele) importa pacote que não está em dependencies — em produção (npm ci --omit=dev) ele não existe:');
  for (const [p, a] of faltam) console.error(`  ${p}  (importado por ${a})`);
  process.exit(1);
}
console.log(`dependências do servidor: ok (${[...quem.keys()].filter(p => !nativos.has(p)).sort().join(', ')})`);
