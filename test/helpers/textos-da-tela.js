/* Todo texto que CHEGA à tela, com a situação em que apareceu: o DOM que tem área visível, o rótulo posto
   por CSS e tudo o que alguém escreve num canvas (o headset só tem canvas). `COLETOR` entra na página antes
   dela; `doComputador` diz se um texto cita controle que o aparelho não tem. */
'use strict';

function coletor() {
  const V = window.__TX = { onde: 'boot', dom: new Map(), tela: new Map(), vezes: 0 };
  const guarda = (m, s) => { const t = String(s).replace(/\s+/g, ' ').trim(), k = t.replace(/\d+([.,]\d+)?/g, '#'); if (t && !m.has(k)) m.set(k, { t, onde: V.onde }); };
  for (const f of ['fillText', 'strokeText']) {
    const o = CanvasRenderingContext2D.prototype[f];
    CanvasRenderingContext2D.prototype[f] = function (s) { guarda(V.tela, s); return o.apply(this, arguments); };
  }
  const naTela = r => r.width > 1 && r.height > 1 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  const visivel = el => {
    let op = 1;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = getComputedStyle(e); op *= +c.opacity; if (c.display === 'none' || c.visibility === 'hidden' || op < 0.06) return false; }
    return true;
  };
  const R = document.createRange();
  V.ler = () => {
    if (!document.body) return;
    V.vezes++;
    const blocos = new Map(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      const p = n.parentElement;
      if (!n.nodeValue.trim() || !p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|OPTION)$/.test(p.tagName)) continue;
      R.selectNodeContents(n);
      if (![...R.getClientRects()].some(naTela) || !visivel(p)) continue;
      let b = p; while (/^inline|^contents/.test(getComputedStyle(b).display) && b.parentElement !== document.body) b = b.parentElement;
      blocos.set(b, (blocos.get(b) || '') + ' ' + n.nodeValue);
    }
    for (const t of blocos.values()) guarda(V.dom, t);
    for (const el of document.querySelectorAll('select, input[placeholder], [title], .tcBtn *, #hud *')) {
      if (!naTela(el.getBoundingClientRect()) || !visivel(el)) continue;
      if (el.tagName === 'SELECT' && el.selectedOptions[0]) guarda(V.dom, el.selectedOptions[0].textContent);
      if (el.placeholder || el.title) guarda(V.dom, el.placeholder || el.title);
      for (const ps of ['::before', '::after']) { const c = getComputedStyle(el, ps).content; if (/^"./.test(c) && c !== '""') guarda(V.dom, c.slice(1, -1)); }
    }
  };
  const laco = () => { V.ler(); setTimeout(laco, 80); };
  document.addEventListener('DOMContentLoaded', laco);
  V.tudo = () => ({ dom: [...V.dom.values()], tela: [...V.tela.values()], vezes: V.vezes });
}

const PALAVRAS = /\b(WASD|ESPAÇO|SHIFT|CTRL|TAB|ESC|ENTER|CAPS)\b|\b(mouse|teclado|teclas?|clicar|clica|scroll|pointer lock|roda do)\b|\bclique (na|no|com|aqui|para)\b|\bbotão (direito|esquerdo)\b/i;
/* uma letra sozinha onde vai o nome do controle: "E — ENTRAR", "[F] comer", "aperte G", "segure E", "R: recarregar" */
const LETRA = /\[([A-Z0-9])\]|^([A-Z])(?=\s+(?:—|–|[A-ZÀ-Ú]{3}))|(?:aperte|segure|pressione|tecle|use)\s+([A-Z0-9])(?![\wÀ-ú])|(?<![\wÀ-ú"“])([B-DF-NP-Z])(?=\s*(?:—|–|:|\)|para\b|pra\b))/gi;
const DO_HEADSET = 'ABXY';
function doComputador(texto, aparelho) {
  if (PALAVRAS.test(texto)) return true;
  for (const m of texto.matchAll(LETRA)) {
    const l = m[1] || m[2] || m[3] || m[4];
    if (l !== l.toUpperCase() || (aparelho === 'quest' && DO_HEADSET.includes(l)) || (m[2] && /^[AO]$/.test(l))) continue;   // "A MELODIA CERTA" é artigo
    return true;
  }
  return false;
}

module.exports = { COLETOR: `(${coletor})()`, doComputador };
