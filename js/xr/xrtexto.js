/* ================================================================
   O AVISO DO JOGO, DITO PARA QUEM ESTÁ DE HEADSET. Módulo puro.

   Os avisos nasceram para teclado: "[ESPAÇO] pra pular", "clique na tela pra
   capturar o mouse", "tecla 4 para equipar". O Touch não tem nenhuma dessas
   teclas, e o painel do mundo não entende HTML nem emoji colorido. Aqui a
   mensagem perde a marcação e troca a tecla pelo botão do mapa vigente
   (js/xr/xrinput.js). Texto sem tecla passa intacto.
   ================================================================ */
const TROCAS = [
  // curta porque o aviso tem duas linhas, e diz como SAIR (js/heli.js manda uma das duas)
  [/WASD voa · mouse mira · ESPAÇO\/CTRL altura|ANALÓGICO ESQ\.: voa · A: sobe · ANALÓGICO DIR\. ↓: desce/g,
    'Esquerdo: voa · A: sobe · Direito ↓: desce · X: sai'],
  [/clique na tela pra capturar o mouse/gi, ''],
  [/pointer lock[^·]*/gi, ''],
  [/\[?ESPAÇO\]?/g, 'A'],
  [/WASD/g, 'ANALÓGICO ESQ.'],
  [/\[E\]/g, 'X'],
  [/\s*\(F para comer\)/g, ''],
  [/(?:equipável na tecla|tecla|pressione) \d(?: para equipar)?/g, 'B: trocar de arma'],
];

export function textoVR(html) {
  let t = String(html == null ? '' : html)
    .replace(/<small[^>]*>/gi, ' · ').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  for (const [de, para] of TROCAS) t = t.replace(de, para);
  // o ⚠ fica: desenha em qualquer fonte e já é a marca de perigo do jogo
  return t.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{269F}\u{26A1}-\u{27BF}]|\u{FE0F}/gu, '').replace(/\s+/g, ' ')
    .replace(/^[\s·—-]+|[\s·—-]+$/g, '').trim();
}

/* A mesma mensagem com o contador andando ("auto em 41s", "40s") é UMA
   mensagem: repeti-la a cada quadro refaria o painel no rosto do jogador. */
export const chaveDoAviso = t => String(t).replace(/\d+/g, '#');
