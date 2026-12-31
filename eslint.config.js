'use strict';
const js = require('@eslint/js');
const globals = require('globals');
const fps = require('./scripts/eslint/regras.js');
const grafo = require('./scripts/eslint/grafo.js');

/* O cache do ESLint confere a versão dele e a configuração, não o CÓDIGO de um
   plugin local: sem isto, mudar uma regra `fps/*` deixaria os resultados
   antigos valendo. */
const fonteDasRegras = require('crypto').createHash('sha1')
  .update(['regras.js', 'grafo.js'].map(f => require('fs').readFileSync(require('path').join(__dirname, 'scripts', 'eslint', f), 'utf8')).join('\0'))
  .digest('hex');

/* O LINT DESTE REPOSITÓRIO pega DEFEITO, não gosto: cada regra ligada aqui
   foi medida na base inteira (ocorrências e quantas eram defeito de verdade),
   e a que só dava ruído ficou de fora com o motivo escrito no fim do arquivo.
   As regras `fps/*` (scripts/eslint/regras.js) são invariantes do CLAUDE.md
   que antes só a memória de quem mexia protegia.

   `npm run lint` usa cache (.lint-cache/, fora do git) e várias threads;
   `npm run lint:frio` é a mesma coisa sem cache, para conferir o cache. O
   lugar NÃO é o padrão (.eslintcache) de propósito: o ESLint rodado sem
   --cache APAGA o arquivo do lugar padrão, e qualquer `npx eslint arquivo.js`
   no editor ou num agente zeraria o cache de todo mundo.
   As regras que olham OUTRO arquivo (importação, fecho do mundo semeado)
   ficam certas com cache porque a assinatura do grafo dos módulos entra nos
   `settings`: mudou uma exportação ou uma importação em qualquer módulo do
   jogo, a configuração muda e o ESLint relinta tudo. */

/* Globais do navegador que um nome local esquecido vira sem aviso (o
   `globals.browser` os declara, então o no-undef não os vê): `name` é
   window.name (texto), `event` é o evento da vez, `length` é o nº de frames,
   `status`, `parent`, `top`... */
const GLOBAIS_TRAICOEIROS = ['event', 'name', 'length', 'status', 'parent', 'top', 'close', 'open', 'origin',
  'closed', 'frames', 'opener', 'external', 'stop', 'print', 'find', 'focus', 'blur', 'defaultStatus']
  .map(name => ({ name, message: `'${name}' aqui é o global window.${name}, não uma variável sua. Se é mesmo o do navegador, escreva window.${name}.` }));

module.exports = [
  { ignores: ['node_modules/**', 'package-lock.json', '.lint-cache/**'] },
  js.configs.recommended,
  {
    linterOptions: {
      // diretiva que não cala nada é mentira escrita no código
      reportUnusedDisableDirectives: 'error',
      reportUnusedInlineConfigs: 'error',
    },
    plugins: { fps },
    settings: { fpsGrafo: grafo.assinatura(), fpsRegras: fonteDasRegras },
    rules: {
      // catch vazio é padrão do projeto (ambientes sem localStorage/pointer lock etc.)
      'no-empty': ['error', { allowEmptyCatch: true }],
      // args não usados são comuns em callbacks (dt, t); variável morta é erro
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],

      // --- defeito de verdade (medido: 0 ocorrência hoje, ou consertadas) ---
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-use-before-define': ['error', { functions: false, classes: false, variables: false, allowNamedExports: true }],
      'no-undef-init': 'error',
      'array-callback-return': 'error',
      'no-implicit-globals': 'error',
      'no-throw-literal': 'error',
      'prefer-promise-reject-errors': 'error',
      'no-unreachable-loop': 'error',
      'no-template-curly-in-string': 'error',
      'no-constructor-return': 'error',
      'no-new-wrappers': 'error',
      'no-object-constructor': 'error',
      'no-array-constructor': 'error',
      'no-caller': 'error',
      'no-proto': 'error',
      'no-extend-native': 'error',
      'no-octal-escape': 'error',
      'no-useless-call': 'error',
      'no-useless-return': 'error',
      'no-duplicate-imports': 'error',
      'no-inner-declarations': 'error',
      'default-case-last': 'error',
      'no-var': 'error',
      radix: 'error',
      'no-unsafe-optional-chaining': ['error', { disallowArithmeticOperators: true }],
      'no-unused-expressions': ['error', { allowShortCircuit: true, allowTernary: true, allowTaggedTemplates: true }],

      // --- regras próprias (scripts/eslint/regras.js) ---
      'fps/importacao-existe': 'error',
      'fps/promessa-solta': 'error',

      // --- mais quatro que a base inteira já passa (docs/testes.md) ---
      'no-script-url': 'error',
      'no-useless-concat': 'error',
      'no-unneeded-ternary': 'error',
      'no-implied-eval': 'error',
    },
  },
  /* AS LIÇÕES DO CLAUDE.md QUE VIRAM REGRA. Cada uma já custou rodadas inteiras;
     cada uma tem zero ocorrência na base hoje e foi conferida com o defeito
     reinjetado (docs/testes.md, "Lint"). */
  {
    files: ['br-game.js', 'city-destruction-client.js'],
    rules: {
      'no-restricted-syntax': ['error',
        { selector: "MemberExpression[object.name='camera'][property.name='quaternion']",
          message: 'Em XR camera.quaternion é a pose da cabeça RELATIVA ao rig (erro de até 180°): use vistaMundo()/yawDaVista().' },
        { selector: "CallExpression[callee.object.name='camera'][callee.property.name='getWorldDirection']",
          message: 'Em XR a direção da câmera sai de vistaMundo()/yawDaVista(), não de camera.getWorldDirection.' },
      ],
    },
  },
  {
    files: ['server.js'],
    rules: {
      'no-restricted-syntax': ['error',
        { selector: "CallExpression[callee.property.name=/^(spawn|fork)$/] Property[key.name='stdio'][value.value='ignore']",
          message: 'stdio: "ignore" no filho do servidor descarta o stderr: falha silenciosa por construção (os bots rodaram sem terreno assim).' },
      ],
    },
  },
  {
    files: ['server.js', 'test/**/*.js', 'eslint.config.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'commonjs',
      // testes de jogabilidade rodam trechos dentro do navegador (page.evaluate)
      globals: { ...globals.node, ...globals.browser },
    },
  },
  {
    files: ['game.js', 'js/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: globals.browser,
    },
    rules: {
      // o mundo que o servidor e os bots reconstroem pela semente é dado puro
      'fps/mundo-puro': ['error', { entradas: ['js/paredes.js', 'js/obstaculos.js'] }],
    },
  },
  {
    files: ['js/minimap-worker.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: globals.worker,
    },
  },
  {
    files: ['multiplayer-client.js', 'br-game.js', 'city-destruction-client.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: globals.browser,
    },
  },
  {
    // UMD: roda no navegador (window) e no node (module.exports)
    files: ['city-destruction-protocol.js', 'ship-protocol.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: { ...globals.node, ...globals.browser },
    },
  },
  {
    files: ['scripts/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'commonjs',
      // stress.js injeta trechos no navegador (page.evaluate), como test/
      globals: { ...globals.node, ...globals.browser },
    },
  },
  {
    // código do jogo e do servidor (não os testes, que rodam trecho extraído de propósito)
    files: ['server.js', 'game.js', 'js/**/*.js', 'multiplayer-client.js', 'br-game.js', 'city-destruction-client.js', 'city-destruction-protocol.js', 'ship-protocol.js'],
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-globals': ['error', ...GLOBAIS_TRAICOEIROS],
    },
  },
  {
    files: ['test/**/*.js', 'scripts/**/*.js'],
    rules: { 'fps/porta-efemera': 'error' },
  },
  {
    files: ['test/**/*.js'],
    rules: {
      'fps/so-ou-pula': 'error',
      'fps/assercao-sem-efeito': 'error',
      /* as 107 que já existiam (59 arquivos) estão em eslint-suppressions.json
         (supressão em lote do ESLint): vale para espera NOVA. Quem TIRA uma
         roda `npm run lint:podar`, senão o lint avisa que sobrou supressão. */
      'fps/espera-fixa-longa': ['error', { limite: 2000 }],
    },
  },
];

/* AVALIADAS E DEIXADAS DE FORA (base de 2026-12-31, a8f9621; contagem na base
   inteira, defeito = o que mudaria o comportamento se consertado):
   - no-await-in-loop: 1 388 (1 258 em test/). Os testes esperam quadro a
     quadro DE PROPÓSITO; no jogo, 3, todos fila sequencial intencional. 0 defeito.
   - no-promise-executor-return: 590, todos `r => setTimeout(r, ms)`. 0 defeito.
   - no-use-before-define com variáveis em escopo de cima: 533 (219 no game.js),
     referências dentro de funções que só rodam depois. A forma ligada acima
     (mesmo escopo, a TDZ que quebra de verdade) dá 0.
   - no-shadow: 388 com hoist 'never' (456 sem). Amostra de 12 fora de test/:
     0 defeito; renomear em massa no game.js/js/ que outras frentes editam é risco.
   - require-atomic-updates: 179, falso positivo conhecido (o ESLint o tirou do
     recommended por isso). Amostra de 11 fora de test/: 0 defeito.
   - no-loop-func: 148 (142 são `it()` dentro de laço lendo variável do before). 0.
   - consistent-return: 71, o `return cb({ ok: false })` de saída cedo. 0.
   - guard-for-in: 60, objetos literais. 0.
   - no-unmodified-loop-condition: 27, todas as condições mudam por callback,
     evento ou await. 0 defeito.
   - no-self-compare: 7, todas `x === x` como teste de NaN (passo.js, oclusao.js
     no caminho quente). 0 defeito.
   - no-sequences (5), no-return-assign (4), no-lone-blocks (1), no-cond-assign
     'always' (43; o 'except-parens' do recommended já vale): estilo.
   - no-unused-vars com args 'after-used' (68, assinaturas de interface) e
     reportUsedIgnorePattern (717: `_v1` é o nome de vetor de rascunho aqui).
   - no-eval / no-new-func em test/: 44, todos extraindo trecho do jogo de
     propósito. Valem no código do jogo (0 lá). */
