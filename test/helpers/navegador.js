/* O Chrome dos testes: qual placa, com que bandeiras, e o cache de shader.

   Separado do harness.js porque o runner (scripts/run-tests.js) e as sondas
   também precisam saber que placa a máquina tem, sem subir jogo nenhum.

   QA_GPU escolhe o backend:
     auto (padrão)  o que foi MEDIDO como melhor nesta máquina (docs/testes.md),
                    caindo para o que existir: GL nativo se há /dev/dri/renderD*,
                    senão swiftshader (Windows do Willian, CI sem placa);
     integrada|gl   ANGLE sobre o GL nativo (nesta máquina, a AMD Renoir);
     gpu            nome antigo de `gl`, continua valendo;
     nvidia         ANGLE sobre Vulkan com o ICD da NVIDIA (a RTX 3050). Sem a
                    placa ou sem o ICD, cai para `gl` e diz no stderr;
     swiftshader|sw rasterizador de software.
   O tier gráfico é fixado na URL pelo harness (`tier=baixo`): trocar a placa
   muda a velocidade, não o que o jogo desenha.

   CACHE DE SHADER (só ele). Medido: o perfil novo a cada subida joga fora os
   binários de programa do ANGLE (`Default/GPUCache`), e o jogo os recompila no
   boot. Semear o perfil NOVO com o GPUCache de uma subida anterior tirou
   ~0,29 s de cada subida (N=5 pares, carga 3-4). Cache HTTP e cache de código
   do V8 (`--disk-cache-dir`) mediram ZERO e ficam de fora — e o perfil inteiro
   reaproveitado traria localStorage de um arquivo para outro, que é estado.
   O que muda com o cache: o TEMPO de compilar, não o número de programas. Por
   isso arquivo que mede compilação ou subida (pelo nome ou pelo conteúdo:
   `compil`, `programs`, `prewarm`, boot, menu) sobe FRIO, como sempre subiu.
   QA_CACHE_GPU=0 desliga para todos. */
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const CHROME = [
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium',
  // Windows (máquina do Willian): mesmos testes, mesmo Chrome headless
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  process.env.CHROME_PATH || '',
].find(p => p && fs.existsSync(p));

const VENDOR = { '0x1002': 'amd', '0x10de': 'nvidia', '0x8086': 'intel' };
const ICD_NVIDIA = ['/usr/share/vulkan/icd.d/nvidia_icd.json', '/etc/vulkan/icd.d/nvidia_icd.json']
  .find(p => fs.existsSync(p));

/* As placas com render node, pela ordem do /dev/dri. */
function placasDaMaquina() {
  let nos;
  try { nos = fs.readdirSync('/dev/dri').filter(n => n.startsWith('renderD')).sort(); } catch { return []; }
  return nos.map(n => {
    let v = '';
    try { v = fs.readFileSync(`/sys/class/drm/${n}/device/vendor`, 'utf8').trim(); } catch { /* sem sysfs */ }
    return { no: n, fabricante: VENDOR[v] || v || 'desconhecida' };
  });
}

const GL = ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu'];
const SW = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
/* Vulkan sem superfície: é o caminho do blog do Chrome para headless com GPU
   ("Supercharge Web AI model testing"). O ICD escolhe a placa sem PRIME. */
const VK = ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface',
  '--ignore-gpu-blocklist', '--enable-gpu'];

/* O que `auto` escolhe nesta máquina. Medida em docs/testes.md ("Placa de
   vídeo"): mudar isto pede medir de novo, nas mesmas condições. */
const AUTO = 'gl';

function escolherBackend(pedido = process.env.QA_GPU) {
  const p = String(pedido || 'auto').toLowerCase();
  const placas = placasDaMaquina();
  const temGpu = placas.length > 0;
  const sw = { nome: 'swiftshader', args: SW, env: null, gpu: false, pedido: p };
  if (p === 'swiftshader' || p === 'sw') return sw;
  const gl = temGpu ? { nome: 'gl', args: GL, env: null, gpu: true, pedido: p } : { ...sw, caiu: 'sem /dev/dri/renderD*' };
  if (p === 'nvidia' || p === 'rtx' || (p === 'auto' && AUTO === 'nvidia')) {
    if (placas.some(x => x.fabricante === 'nvidia') && ICD_NVIDIA)
      return { nome: 'nvidia', args: VK, env: { VK_ICD_FILENAMES: ICD_NVIDIA }, gpu: true, pedido: p };
    return { ...gl, caiu: 'sem placa NVIDIA ou sem o ICD Vulkan dela' };
  }
  // auto | gl | integrada | gpu
  return gl;
}

/* ---------- cache de shader ---------- */

const raizCache = () => process.env.QA_CACHE_DIR ||
  path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'fps-testes');

/* O que sobe frio: o arquivo de teste que mede compilação ou a própria subida. */
const FRIO_NOME = /compil|prewarm|no-menu|boot|carregamento|caixa-preta|primeiros-passos|textura|sombra|luzes/i;
const FRIO_TEXTO = /compil|\.programs\b|info\.programs|prewarm/i;
let frioDoArquivo = null;
function arquivoPedeFrio() {
  if (frioDoArquivo !== null) return frioDoArquivo;
  const arq = process.argv[1] || '';
  frioDoArquivo = false;
  if (!/\.test\.js$/.test(arq)) return frioDoArquivo;   // sonda solta: segue a regra geral
  if (FRIO_NOME.test(path.basename(arq))) return (frioDoArquivo = true);
  try { frioDoArquivo = FRIO_TEXTO.test(fs.readFileSync(arq, 'utf8')); } catch { /* sem fonte: quente */ }
  return frioDoArquivo;
}

function chaveDoCache(backend) {
  let st = { size: 0, mtimeMs: 0 };
  try { st = fs.statSync(fs.realpathSync(CHROME)); } catch { /* sem Chrome: o launch falha alto depois */ }
  // a semana entra na chave: a semente envelhece com os shaders do jogo, e o ANGLE só erra para menos (recompila)
  const semana = Math.floor(Date.now() / (7 * 86400e3));
  return crypto.createHash('sha1').update(`${CHROME}|${st.size}|${st.mtimeMs}|${backend.nome}|${semana}`).digest('hex').slice(0, 12);
}

const PARTES = [path.join('Default', 'GPUCache'), 'GPUPersistentCache'];

/* Perfil novo por subida, semeado com o cache de shader quando vale. Sem
   cache (frio, swiftshader, QA_CACHE_GPU=0) devolve null: o perfil fica com o
   puppeteer, exatamente como era. */
function prepararPerfil(backend, { frio = false } = {}) {
  if (frio || !backend.gpu || process.env.QA_CACHE_GPU === '0' || arquivoPedeFrio()) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fps-qa-perfil-'));
  const semente = path.join(raizCache(), 'gpucache', chaveDoCache(backend));
  let semeado = false;
  if (fs.existsSync(semente)) {
    try {
      for (const p of PARTES) {
        const o = path.join(semente, p);
        if (fs.existsSync(o)) fs.cpSync(o, path.join(dir, p), { recursive: true });
      }
      semeado = true;
    } catch { /* semente pela metade: sobe frio */ }
  }
  return { dir, semeado, semente };
}

/* Depois do browser.close(): a 1ª subida quente guarda a semente (troca atômica
   por rename; quem chegar junto perde a corrida e só limpa a dele) e o perfil
   da subida vai embora, como o puppeteer faz com o perfil temporário dele. */
function encerrarPerfil(perfil) {
  if (!perfil) return;
  if (!perfil.semeado && !fs.existsSync(perfil.semente)) {
    const tmp = `${perfil.semente}.${process.pid}.${Date.now()}`;
    try {
      fs.mkdirSync(path.dirname(perfil.semente), { recursive: true });
      for (const p of PARTES) {
        const o = path.join(perfil.dir, p);
        if (fs.existsSync(o)) fs.cpSync(o, path.join(tmp, p), { recursive: true });
      }
      if (fs.existsSync(tmp)) fs.renameSync(tmp, perfil.semente);
    } catch { /* outro processo semeou antes */ }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  fs.rmSync(perfil.dir, { recursive: true, force: true });
}

/* A placa que o WebGL do JOGO diz usar (o contexto do renderer: abrir outro
   contexto na página mudaria o que alguns testes contam). */
const PLACA_NA_PAGINA = () => {
  try {
    const c = window.__MP && window.__MP.renderer && window.__MP.renderer.getContext();
    if (!c) return 'sem renderer';
    const x = c.getExtension('WEBGL_debug_renderer_info');
    return String(x ? c.getParameter(x.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER));
  } catch (e) { return 'sem WebGL: ' + e.message; }
};

module.exports = { CHROME, placasDaMaquina, escolherBackend, prepararPerfil, encerrarPerfil, arquivoPedeFrio, PLACA_NA_PAGINA, raizCache };
