'use strict';
/* REGRAS PRÓPRIAS do lint (plugin local `fps`, ligado no eslint.config.js).
   Cada uma vem de um invariante do CLAUDE.md que, até aqui, só a memória de
   quem mexia protegia. A mensagem diz o PORQUÊ, para quem a vê no editor. */
const path = require('path');
const grafo = require('./grafo.js');

const rel = f => path.relative(grafo.RAIZ, f).split(path.sep).join('/');

/* valor numérico constante: 2000, 2_000, 2 * 1000, '33000' */
function constante(n) {
  if (!n) return null;
  if (n.type === 'Literal') return typeof n.value === 'number' ? n.value : (typeof n.value === 'string' && /^\d+$/.test(n.value) ? +n.value : null);
  if (n.type === 'BinaryExpression' && /^[*+]$/.test(n.operator)) {
    const a = constante(n.left), b = constante(n.right);
    return a === null || b === null ? null : (n.operator === '*' ? a * b : a + b);
  }
  return null;
}

/* ------------------------------------------------------------------------ */
/* 1. o nome importado existe no módulo de lá                               */
const importacaoExiste = {
  meta: {
    type: 'problem',
    docs: { description: 'importação de arquivo ou de nome que não existe (no navegador o módulo do jogo nem roda: o VIGIA do index.html acende)' },
    messages: {
      semArquivo: "'{{spec}}' não existe.",
      semNome: "'{{spec}}' não exporta '{{nome}}'.",
      semMembro: "'{{spec}}' não exporta '{{nome}}' ({{ns}}.{{nome}} é undefined).",
    },
    schema: [],
  },
  create(context) {
    const arquivo = context.filename;
    const lerAlvo = (no, spec) => {
      const alvo = grafo.resolver(arquivo, spec);
      if (!alvo) return null;
      const ex = grafo.exportacoes(alvo);
      if (!ex) {
        // só acusa arquivo inexistente; arquivo que não é ESM (worker clássico) passa
        if (!require('fs').existsSync(alvo)) context.report({ node: no, messageId: 'semArquivo', data: { spec } });
        return null;
      }
      return ex.aberto ? null : ex;
    };
    const conferir = (no, ex, nome, spec) => {
      if (ex && !ex.nomes.has(nome)) context.report({ node: no, messageId: 'semNome', data: { spec, nome } });
    };
    const nomeDe = n => (n.type === 'Literal' ? String(n.value) : n.name);
    const namespaces = [];
    return {
      ImportDeclaration(n) {
        const spec = n.source.value, ex = lerAlvo(n.source, spec);
        for (const s of n.specifiers) {
          if (s.type === 'ImportSpecifier') conferir(s, ex, nomeDe(s.imported), spec);
          else if (s.type === 'ImportDefaultSpecifier') conferir(s, ex, 'default', spec);
          else if (ex) namespaces.push({ s, ex, spec });
        }
      },
      ExportNamedDeclaration(n) {
        if (!n.source) return;
        const spec = n.source.value, ex = lerAlvo(n.source, spec);
        for (const s of n.specifiers) conferir(s, ex, nomeDe(s.local), spec);
      },
      ExportAllDeclaration(n) { lerAlvo(n.source, n.source.value); },
      ImportExpression(n) {
        if (n.source.type !== 'Literal' || typeof n.source.value !== 'string') return;
        const spec = n.source.value, ex = lerAlvo(n.source, spec);
        if (!ex) return;
        // const { a, b } = await import('./x.js')   ·   (await import('./x.js')).a
        const aw = n.parent && n.parent.type === 'AwaitExpression' ? n.parent : null;
        if (!aw) return;
        const p = aw.parent;
        if (p && p.type === 'VariableDeclarator' && p.init === aw && p.id.type === 'ObjectPattern') {
          for (const q of p.id.properties) if (q.type === 'Property' && !q.computed) conferir(q.key, ex, nomeDe(q.key), spec);
        } else if (p && p.type === 'MemberExpression' && p.object === aw && !p.computed) conferir(p.property, ex, p.property.name, spec);
      },
      'Program:exit'() {
        // import * as NS from '...'  →  NS.nome tem de existir
        for (const { s, ex, spec } of namespaces) {
          const v = context.sourceCode.getDeclaredVariables(s)[0];
          if (!v) continue;
          for (const r of v.references) {
            const m = r.identifier.parent;
            if (!m || m.type !== 'MemberExpression' || m.object !== r.identifier || m.computed) continue;
            const nome = m.property.name;
            if (!ex.nomes.has(nome)) context.report({ node: m.property, messageId: 'semMembro', data: { spec, nome, ns: s.local.name } });
          }
        }
      },
    };
  },
};

/* ------------------------------------------------------------------------ */
/* 2. o mundo que o servidor e os bots reconstroem pela semente é PURO       */
const mundoPuro = {
  meta: {
    type: 'problem',
    docs: { description: 'Math.random, three ou DOM nos módulos que cliente, servidor e bots reconstroem pela semente' },
    messages: {
      random: '{{arq}} é reconstruído pela semente no cliente, no servidor e nos bots (sorteio PRÓPRIO, entra pelo fecho de {{entradas}}): Math.random aqui quebra a paridade — e no cliente consome o stream semeado. Use o PRNG da semente (mulberry32).',
      three: "{{arq}} roda no servidor e nos bots: importar '{{spec}}' arrasta a dependência e o DOM para lá (o mundo é dado puro).",
    },
    schema: [{ type: 'object', properties: { entradas: { type: 'array', items: { type: 'string' } } }, additionalProperties: false }],
  },
  create(context) {
    const entradas = (context.options[0] && context.options[0].entradas) || [];
    if (!grafo.fecho(entradas).has(path.resolve(context.filename))) return {};
    const arq = rel(context.filename), lista = entradas.join(', ');
    return {
      MemberExpression(n) {
        if (n.computed || n.property.name !== 'random') return;
        const o = n.object;
        const ehMath = (o.type === 'Identifier' && o.name === 'Math') ||
          (o.type === 'MemberExpression' && !o.computed && o.property.name === 'Math');
        if (ehMath) context.report({ node: n, messageId: 'random', data: { arq, entradas: lista } });
      },
      ImportDeclaration(n) {
        const spec = n.source.value;
        if (spec === 'three' || String(spec).startsWith('three/')) context.report({ node: n.source, messageId: 'three', data: { arq, spec } });
      },
    };
  },
};

/* ------------------------------------------------------------------------ */
/* 3. porta fixa de teste fora da faixa efêmera do Linux                    */
const EFEMERA = [32768, 60999];
const portaEfemera = {
  meta: {
    type: 'problem',
    docs: { description: 'porta fixa na faixa efêmera do Linux (32768–60999)' },
    messages: {
      efemera: 'A porta {{p}} está na faixa efêmera do Linux (32768–60999): qualquer conexão de saída da máquina pode estar nela, e o teste vira EADDRINUSE ("regressão" que não existe — já aconteceu no security-regression). Use PORT=0 e leia a porta do log, ou uma porta < 32768.',
    },
    schema: [],
  },
  create(context) {
    const ePorta = s => /port/i.test(s || '');
    const nomeDe = k => (!k ? '' : k.type === 'Identifier' ? k.name : k.type === 'Literal' ? String(k.value) : k.type === 'MemberExpression' && !k.computed ? k.property.name : '');
    const checar = (no, v) => {
      if (v !== null && v >= EFEMERA[0] && v <= EFEMERA[1]) context.report({ node: no, messageId: 'efemera', data: { p: v } });
    };
    const valorDe = n => (n && n.type === 'LogicalExpression' ? valorDe(n.right) : n && n.type === 'UnaryExpression' && n.operator === '+' ? valorDe(n.argument) : n);
    return {
      VariableDeclarator(n) { if (ePorta(nomeDe(n.id))) { const v = valorDe(n.init); checar(v, constante(v)); } },
      AssignmentExpression(n) { if (ePorta(nomeDe(n.left))) { const v = valorDe(n.right); checar(v, constante(v)); } },
      AssignmentPattern(n) { if (ePorta(nomeDe(n.left))) checar(n.right, constante(n.right)); },
      Property(n) { if (ePorta(nomeDe(n.key))) { const v = valorDe(n.value); checar(v, constante(v)); } },
      CallExpression(n) {
        const c = n.callee;
        if (c.type === 'MemberExpression' && !c.computed && c.property.name === 'listen' && n.arguments[0]) checar(n.arguments[0], constante(n.arguments[0]));
      },
      'Literal, TemplateElement'(n) {
        const s = n.type === 'Literal' ? n.value : n.value.cooked;
        if (typeof s !== 'string') return;
        for (const m of s.matchAll(/(?:localhost|127\.0\.0\.1|0\.0\.0\.0):(\d{5})\b/g)) checar(n, +m[1]);
      },
    };
  },
};

/* ------------------------------------------------------------------------ */
/* 4. .only esquecido, e .skip sem motivo                                    */
const CHAMADAS_DE_TESTE = new Set(['it', 'describe', 'test', 'suite']);
const soOuPula = {
  meta: {
    type: 'problem',
    docs: { description: '.only esquecido (a suíte roda só aquilo, verde) e .skip/.todo sem motivo escrito' },
    messages: {
      only: "'{{q}}' deixa o resto do arquivo sem rodar — e o runner diz verde.",
      semMotivo: "Pular sem motivo: use { skip: 'o motivo' } (o node:test imprime o motivo no relatório).",
    },
    schema: [],
  },
  create(context) {
    const opcoes = n => n.arguments.find(a => a.type === 'ObjectExpression');
    return {
      CallExpression(n) {
        const c = n.callee;
        let base = null, prop = null;
        if (c.type === 'MemberExpression' && !c.computed && c.object.type === 'Identifier') { base = c.object.name; prop = c.property.name; }
        else if (c.type === 'Identifier') base = c.name;
        if (!CHAMADAS_DE_TESTE.has(base)) return;
        if (prop === 'only') return context.report({ node: c.property, messageId: 'only', data: { q: `${base}.only` } });
        if (prop === 'skip' || prop === 'todo') return context.report({ node: c.property, messageId: 'semMotivo' });
        if (prop) return;
        const o = opcoes(n);
        if (!o) return;
        for (const p of o.properties) {
          if (p.type !== 'Property' || p.computed) continue;
          const k = p.key.name || p.key.value;
          if (k === 'only' && !(p.value.type === 'Literal' && p.value.value === false)) context.report({ node: p, messageId: 'only', data: { q: 'only: …' } });
          if ((k === 'skip' || k === 'todo') && p.value.type === 'Literal' && p.value.value === true) context.report({ node: p, messageId: 'semMotivo' });
        }
      },
    };
  },
};

/* ------------------------------------------------------------------------ */
/* 5. asserção que não pode falhar (formato 1 da família "passa por acidente") */
const COMPARA = new Set(['equal', 'strictEqual', 'deepEqual', 'deepStrictEqual', 'notEqual', 'notStrictEqual', 'notDeepEqual', 'notDeepStrictEqual']);
const PROMESSA = new Set(['rejects', 'doesNotReject']);
const EFEITO = new Set(['CallExpression', 'NewExpression', 'AwaitExpression', 'UpdateExpression', 'AssignmentExpression', 'YieldExpression', 'TaggedTemplateExpression', 'ImportExpression']);
function temEfeito(n) {
  if (!n || typeof n.type !== 'string') return false;
  if (EFEITO.has(n.type)) return true;
  for (const k of Object.keys(n)) {
    if (k === 'parent') continue;
    const v = n[k];
    if (Array.isArray(v) ? v.some(temEfeito) : v && typeof v.type === 'string' && temEfeito(v)) return true;
  }
  return false;
}
const assercaoSemEfeito = {
  meta: {
    type: 'problem',
    docs: { description: 'asserção que não pode falhar, ou que não é esperada' },
    messages: {
      solta: 'assert.{{m}} devolve promessa: sem await (ou return) a asserção não é esperada e o teste passa antes dela.',
      mesma: 'Compara a expressão com ela mesma: não pode falhar.',
      sempre: 'Esta condição é verdadeira sempre ({{porque}}): a asserção não testa nada.',
      chamada: 'assert.{{m}} recebe o RESULTADO da chamada, não a função: a exceção sai antes do assert.',
    },
    schema: [],
  },
  create(context) {
    const src = context.sourceCode;
    const ehAssert = c => (c.type === 'Identifier' && /^assert$/.test(c.name)) ||
      (c.type === 'MemberExpression' && !c.computed && c.object.type === 'Identifier' && /^assert$/.test(c.object.name));
    const metodo = c => (c.type === 'Identifier' ? 'ok' : c.property.name);
    const sempreVerdade = e => {
      if (!e) return null;
      if (e.type === 'Literal') return e.value ? 'literal verdadeiro' : null;
      if (e.type === 'ArrayExpression' || e.type === 'ObjectExpression' || e.type === 'ArrowFunctionExpression' || e.type === 'FunctionExpression' || e.type === 'NewExpression' || e.type === 'ClassExpression') return 'objeto é sempre verdadeiro';
      if (e.type === 'UnaryExpression' && e.operator === 'typeof') return 'typeof devolve texto não vazio';
      if (e.type === 'LogicalExpression' && e.operator === '||' && sempreVerdade(e.right)) return '`|| algo` sempre verdadeiro';
      if (e.type === 'BinaryExpression' && e.operator === '>=' && constante(e.right) === 0 && e.left.type === 'MemberExpression' && !e.left.computed && /^(length|size|byteLength|count)$/.test(e.left.property.name)) return 'tamanho nunca é negativo';
      if (e.type === 'BinaryExpression' && e.operator === '>=' && constante(e.right) === 0 && e.left.type === 'CallExpression' && src.getText(e.left.callee) === 'Math.abs') return 'Math.abs nunca é negativo';
      return null;
    };
    return {
      CallExpression(n) {
        if (!ehAssert(n.callee)) return;
        const m = metodo(n.callee), [a, b] = n.arguments;
        if (PROMESSA.has(m)) {
          const p = n.parent;
          if (p.type === 'ExpressionStatement') context.report({ node: n, messageId: 'solta', data: { m } });
          return;
        }
        if ((m === 'throws' || m === 'doesNotThrow') && a && a.type === 'CallExpression') return context.report({ node: a, messageId: 'chamada', data: { m } });
        // com chamada dentro, comparar duas avaliações é teste de determinismo (vale)
        if (COMPARA.has(m) && a && b && !temEfeito(a) && src.getText(a) === src.getText(b)) return context.report({ node: n, messageId: 'mesma' });
        if (m === 'ok' && a) { const porque = sempreVerdade(a); if (porque) context.report({ node: a, messageId: 'sempre', data: { porque } }); }
      },
    };
  },
};

/* ------------------------------------------------------------------------ */
/* 6. espera fixa longa em teste                                             */
const NOMES_DE_ESPERA = /^(sleep|esperar?|esp|aguarda[r]?|dorme|dormir|delay|wait|pausa|waitForTimeout)$/;
const esperaFixaLonga = {
  meta: {
    type: 'suggestion',
    docs: { description: 'espera fixa longa em teste (o relógio do teste é o do JOGO; esperar a condição é mais rápido e não flaca sob carga)' },
    messages: {
      longa: 'Espera fixa de {{ms}} ms: espere a CONDIÇÃO (waitForFunction, laço curto com teto) ou o relógio do jogo (state.gameTime). Espera fixa é o tempo que a suíte mais gasta, e sob carga ela ainda erra. Se o relógio de parede É a régua (regra de servidor por velocidade), diga isso num eslint-disable-next-line com motivo.',
    },
    schema: [{ type: 'object', properties: { limite: { type: 'number' } }, additionalProperties: false }],
  },
  create(context) {
    const limite = (context.options[0] && context.options[0].limite) || 2000;
    const checar = (no, v) => { if (v !== null && v >= limite) context.report({ node: no, messageId: 'longa', data: { ms: v } }); };
    return {
      CallExpression(n) {
        const c = n.callee;
        const nome = c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' && !c.computed ? c.property.name : '';
        if (NOMES_DE_ESPERA.test(nome) && n.arguments.length === 1) return checar(n.arguments[0], constante(n.arguments[0]));
        // new Promise(r => setTimeout(r, N)): o 1º argumento é o resolve do executor
        if (nome === 'setTimeout' && n.arguments.length === 2 && n.arguments[0].type === 'Identifier') {
          let f = n.parent;
          while (f && f.type !== 'ArrowFunctionExpression' && f.type !== 'FunctionExpression') f = f.parent;
          const pai = f && f.parent;
          const ehExecutor = pai && pai.type === 'NewExpression' && pai.callee.name === 'Promise' && f.params[0] && f.params[0].name === n.arguments[0].name;
          if (ehExecutor) checar(n.arguments[1], constante(n.arguments[1]));
        }
      },
    };
  },
};

/* ------------------------------------------------------------------------ */
/* 7. promessa solta: chamada assíncrona cujo resultado ninguém espera        */
/* Sem tipos, o lint só sabe que algo é assíncrono quando a função está no
   MESMO arquivo (`async function f` / `const f = async () =>`) ou é um método
   do puppeteer. Disparo intencional se escreve `void f()`: diz que é de
   propósito e não muda nada. */
const DO_PUPPETEER = new Set(['evaluate', 'evaluateHandle', 'evaluateOnNewDocument', 'goto', 'reload', 'click', 'tap', 'type', 'press', 'down', 'up',
  'move', 'wheel', 'focus', 'hover', 'select', 'screenshot', 'setViewport', 'setContent', 'waitForFunction', 'waitForSelector', 'waitForNetworkIdle',
  'waitForNavigation', 'waitForTimeout', 'bringToFront', 'emulate', 'emulateMediaFeatures', 'setUserAgent', 'exposeFunction', 'addScriptTag', 'close',
  'dispatchTouchEvent', 'dispatchKeyEvent', 'dispatchMouseEvent', 'send', 'newPage', 'setRequestInterception', 'setCacheEnabled', 'setBypassCSP', 'setOfflineMode']);
const OBJ_PUPPETEER = /^(page|pagina|p[0-9]?|browser|navegador|frame|cdp|sessao)$/;
const promessaSolta = {
  meta: {
    type: 'problem',
    docs: { description: 'promessa solta: a chamada assíncrona não é esperada (await/return/.then/.catch) nem marcada como disparo (void)' },
    messages: {
      solta: "'{{q}}' é assíncrona e ninguém espera o resultado: a linha seguinte corre na frente dela e a rejeição some. Use await — ou `void` se o disparo é de propósito.",
    },
    schema: [],
  },
  create(context) {
    const ehAsync = f => f && (f.type === 'FunctionDeclaration' || f.type === 'FunctionExpression' || f.type === 'ArrowFunctionExpression') && f.async;
    const local = (id, no) => {
      let sc = context.sourceCode.getScope(no);
      for (; sc; sc = sc.upper) {
        const v = sc.set.get(id.name);
        if (!v) continue;
        if (v.defs.length !== 1) return false;
        const d = v.defs[0];
        if (d.type === 'FunctionName') return ehAsync(d.node);
        if (d.type === 'Variable' && d.parent.kind === 'const') return ehAsync(d.node.init);
        return false;
      }
      return false;
    };
    const doPuppeteer = c => {
      if (c.type !== 'MemberExpression' || c.computed || !DO_PUPPETEER.has(c.property.name)) return false;
      let o = c.object;
      if (o.type === 'MemberExpression' && !o.computed && /^(keyboard|mouse|touchscreen)$/.test(o.property.name)) o = o.object;
      return o.type === 'Identifier' && OBJ_PUPPETEER.test(o.name);
    };
    return {
      'ExpressionStatement > CallExpression'(n) {
        const c = n.callee;
        const q = c.type === 'Identifier' && local(c, n) ? c.name : doPuppeteer(c) ? context.sourceCode.getText(c) : null;
        if (q) context.report({ node: n, messageId: 'solta', data: { q } });
      },
    };
  },
};

module.exports = {
  meta: { name: 'fps' },
  rules: {
    'importacao-existe': importacaoExiste,
    'mundo-puro': mundoPuro,
    'porta-efemera': portaEfemera,
    'so-ou-pula': soOuPula,
    'assercao-sem-efeito': assercaoSemEfeito,
    'espera-fixa-longa': esperaFixaLonga,
    'promessa-solta': promessaSolta,
  },
};
