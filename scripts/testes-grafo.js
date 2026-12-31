/* ================================================================
   O que cada arquivo de teste é, e o que ele alcança. Lido pelo runner
   (scripts/run-tests.js) e pela faixa do desenvolvimento
   (scripts/test-perto.js). Só lê fonte: não roda teste nenhum.

   tipo:
     puro       Node sem navegador, sem servidor, sem porta. Pode rodar junto
                com outros puros: o node --test já isola um arquivo por processo.
     servidor   sobe server.js, abre socket ou porta, mas não abre Chrome.
     navegador  sobe o jogo num Chrome (helpers/harness.js ou puppeteer).
   portaLivre: o arquivo só fala com o jogo por `h.port` (a porta que o harness
     devolve), então pode receber porta do sistema (QA_PORTA_LIVRE=1) e sai da
     trava por porta fixa. A conta é conservadora: qualquer `localhost`,
     `io(`, `serverPort` ou `spawn(` no arquivo (ou num helper dele que não seja
     o harness) e ele fica com a porta dele.
   ================================================================ */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const TEST_DIR = path.join(ROOT, 'test');

const fontes = new Map();
function fonte(arq) {
  if (!fontes.has(arq)) {
    let s = '';
    try { s = fs.readFileSync(arq, 'utf8'); } catch { /* sumiu: vazio */ }
    fontes.set(arq, s);
  }
  return fontes.get(arq);
}

/* ---------- portas (a regra antiga do runner, igual) ---------- */
function portasDe(arquivo) {
  const src = fonte(arquivo);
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

/* ---------- grafo de importação ---------- */
const ESPEC = [
  /\brequire\(\s*['"`]([^'"`]+)['"`]\s*\)/g,
  /\bimport\s*\(\s*['"`]([^'"`$]+)['"`]\s*\)/g,
  /\bfrom\s+['"]([^'"]+)['"]/g,
  /^\s*import\s+['"]([^'"]+)['"]/gm,
];
/* `path.join(__dirname, '..', 'js', 'paredes.js')` e listas `['a.js', 'b.js']`
   usadas com `path.join(JS, f)`: o nome solto também conta. */
const NOME_JS = /['"`]((?:[\w.-]+\/)*[\w.-]+\.js)['"`]/g;

function resolver(de, esp) {
  if (!esp || /^node:/.test(esp)) return null;
  const tentativas = [];
  if (esp.startsWith('.')) tentativas.push(path.resolve(path.dirname(de), esp));
  else if (esp.startsWith('/')) tentativas.push(path.join(ROOT, esp));   // import('/js/x.js') dentro da página
  else return { pacote: esp.split('/')[0].startsWith('@') ? esp.split('/').slice(0, 2).join('/') : esp.split('/')[0] };
  for (const t of tentativas) for (const c of [t, t + '.js', path.join(t, 'index.js')]) {
    try { if (fs.statSync(c).isFile()) return { arquivo: c }; } catch { /* tenta o próximo */ }
  }
  return null;
}

/* `path.join(__dirname, '..', 'js', 'x.js')` com segmentos literais: é como
   o servidor e os bots importam o jogo (import(pathToFileURL(...))). */
const JUNTA = /path\.(?:join|resolve)\(\s*__dirname\s*((?:,\s*['"][^'"]+['"]\s*)+)\)/g;

const depsCache = new Map();
/* `amplo` (padrão): também os nomes soltos de módulo ('paredes.js' numa lista)
   — serve à escolha de testes. `amplo: false` fica só com import de verdade —
   serve à guarda das dependências do servidor, que não pode alarmar à toa. */
function deps(arq, { amplo = true } = {}) {
  const chave = arq + (amplo ? '' : '|estrito');
  if (depsCache.has(chave)) return depsCache.get(chave);
  const src = fonte(arq), out = new Set(), pacotes = new Set();
  for (const re of ESPEC) for (const m of src.matchAll(re)) {
    const r = resolver(arq, m[1]);
    if (r && r.arquivo) out.add(r.arquivo);
    else if (r && r.pacote) pacotes.add(r.pacote);
  }
  for (const m of src.matchAll(JUNTA)) {
    const partes = [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map(x => x[1]);
    if (!/\.m?js$/.test(partes[partes.length - 1] || '')) continue;
    const c = path.join(path.dirname(arq), ...partes);
    try { if (fs.statSync(c).isFile()) out.add(c); } catch { /* caminho que não existe */ }
  }
  // import(url('terrain.js')): o ajudante que monta o caminho a partir de js/
  for (const m of src.matchAll(/import\(\s*\w+\(\s*['"]([\w./-]+\.m?js)['"]\s*\)\s*\)/g)) {
    for (const c of [path.join(path.dirname(arq), 'js', m[1]), path.join(ROOT, 'js', m[1]), path.join(path.dirname(arq), m[1])]) {
      try { if (fs.statSync(c).isFile()) { out.add(c); break; } } catch { /* tenta o próximo */ }
    }
  }
  // nomes soltos de módulo do jogo ('paredes.js' numa lista)
  if (amplo) for (const m of src.matchAll(NOME_JS)) {
    const nome = m[1];
    if (/\.test\.js$/.test(nome)) continue;
    for (const c of [path.join(ROOT, 'js', nome), path.join(ROOT, nome)]) {
      try { if (fs.statSync(c).isFile()) { out.add(c); break; } } catch { /* não é do jogo */ }
    }
  }
  out.delete(arq);
  const r = { arquivos: out, pacotes };
  depsCache.set(chave, r);
  return r;
}

/* Fecho do que um arquivo alcança pelo grafo estático. `parar` corta a
   descida (ex.: não atravessar o game.js, que importa o jogo inteiro). */
function fecho(arq, parar = () => false, opcoes = {}) {
  const visto = new Set([arq]), fila = [arq], pacotes = new Set();
  while (fila.length) {
    const a = fila.pop();
    const d = deps(a, opcoes);
    d.pacotes.forEach(p => pacotes.add(p));
    if (a !== arq && parar(a)) continue;
    for (const b of d.arquivos) if (!visto.has(b)) { visto.add(b); fila.push(b); }
  }
  visto.delete(arq);
  return { arquivos: visto, pacotes };
}

/* ---------- classificação ---------- */
const NAVEGADOR = /helpers\/harness|puppeteer/;
const SERVIDOR = /socket\.io|server\.js|child_process|['"]node:(?:http|net|dgram)['"]|['"](?:http|net)['"]|createServer|\.listen\(/;
const PORTA_PROPRIA = /localhost|127\.0\.0\.1|serverPort|socket\.io-client|QA_PORTAS|\bio\(|spawn\(|\.listen\(|createServer|['"]node:net['"]/;

const classes = new Map();
function classificar(arquivo) {
  if (classes.has(arquivo)) return classes.get(arquivo);
  const helpers = [...fecho(arquivo, a => !a.startsWith(TEST_DIR)).arquivos].filter(a => a.startsWith(TEST_DIR));
  const texto = [arquivo, ...helpers].map(fonte).join('\n');
  const portas = portasDe(arquivo);
  const tipo = NAVEGADOR.test(texto) ? 'navegador' : (SERVIDOR.test(texto) || portas.size) ? 'servidor' : 'puro';
  let portaLivre = false;
  if (tipo === 'navegador') {
    /* o que fala pela porta que o harness devolve não conta contra */
    const limpa = s => s.replace(/serverPort\s*:\s*\w+\.port\b/g, '')
      .replace(/(?:https?:\/\/)?(?:localhost|127\.0\.0\.1):\$\{\s*\w+\.port\s*\}/g, '')
      .replace(/\$\{\s*\w+\.port\s*\}/g, '');
    const proprio = [arquivo, ...helpers.filter(h => !/helpers\/(harness|navegador|iwer)\.js$/.test(h))];
    portaLivre = !proprio.some(a => PORTA_PROPRIA.test(limpa(fonte(a))));
  }
  const c = { tipo, portas, portaLivre };
  classes.set(arquivo, c);
  return c;
}

function listarTestes(dir = TEST_DIR) {
  return fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).sort().map(f => path.join(dir, f));
}

module.exports = { ROOT, TEST_DIR, fonte, portasDe, deps, fecho, classificar, listarTestes, resolver };

if (require.main === module) {
  const conta = {}, livres = [];
  for (const f of listarTestes()) {
    const c = classificar(f);
    conta[c.tipo] = (conta[c.tipo] || 0) + 1;
    if (c.portaLivre) livres.push(path.basename(f));
  }
  console.log(JSON.stringify({ ...conta, portaLivre: livres.length }));
  if (process.argv.includes('--livres')) console.log(livres.join('\n'));
  if (process.argv.includes('--puros')) console.log(listarTestes().filter(f => classificar(f).tipo === 'puro').map(f => path.basename(f)).join('\n'));
}
