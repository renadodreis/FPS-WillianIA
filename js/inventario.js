/* ================================================================
   INVENTÁRIO — a lista do desktop (TAB) e a bandeja do celular (INV).

   Os dois moram no mesmo #invPanel e nascem FECHADOS. Aberto = classe `open`;
   quem fecha por fora (pausa, morte, troca de veículo: js/touchcontrols.js,
   resetGame) só tira a classe.

   A BANDEJA. O painel do desktop, no celular, cobria a vida, os itens, o
   minimapa e a missão, não recebia o dedo e sobrevivia a tudo: entrar no
   carro, voar, atirar. A bandeja são 14 células de 48 px sob o minimapa:

       KIT      CARNE    GRANADA  COLETE   ┐
       1        2        3        4        X
       5        6        7        8        MIRA

   · abre só no INV; fecha no X, no INV, ao COMEÇAR a atirar, ao trocar de arma,
     em FECHA_MS sem toque e em toda mudança de situação;
   · a célula age ao SOLTAR sem arrasto. Dedo que arrasta em cima dela é do
     jogo: vira analógico ou olhar ali mesmo (`aoArrastar`);
   · granada e colete são só leitura: quem joga a granada é o botão dela, onde
     a mira está — da bandeja ela sairia sem o jogador esperar.
   Repinta por assinatura numérica: parada, não escreve no DOM nem aloca.
   ================================================================ */
import { rotuloArma, ARRASTO_PX } from './touchcontrols.js';

export const FECHA_MS = 8000;

/* ---- a lista do desktop ---- */
const TECLA = { med: '[Q] usar', nade: '[G] lançar', eat: '[F] comer', sight: '[T] troca mira' };
export function pintarLista(el, { inventory, player, arsenal, chest, solo }) {
  if (el.classList.contains('bandeja')) return;   // no celular quem pinta é a bandeja
  const linha = (txt, dica) => `<div class="invRow"><span>${txt}</span><span class="k">${dica}</span></div>`;
  const tem = arsenal.filter(w => !w.locked);
  el.innerHTML =
    linha(`✚ Kit médico × ${inventory.medkits}`, TECLA.med) +
    linha(`● Granada × ${inventory.nades}`, TECLA.nade) +
    linha(`🍖 Carne × ${inventory.meat}`, TECLA.eat) +
    linha(`🛡 Armadura ${Math.round(player.armor)}/${player.armorMax}`, solo ? 'do COLOSSO' : '') +
    linha(`Arsenal ${tem.length}/${arsenal.length}`, TECLA.sight) +
    linha(tem.map(w => `<b>${arsenal.indexOf(w) + 1}</b> ${rotuloArma(w.name)}`).join(' · '), '') +
    (solo ? linha(`Baú: ${chest.medkits}✚ ${chest.nades}● ${chest.meat}🍖`, 'guarde em baús') : '');
}

const SVG = 'http://www.w3.org/2000/svg';

export function criarInventario(deps) {
  const { painel, lista, isMobile, pintarDesktop, state, mouse, player, inventory, arsenal,
    armaAtiva, trocarArma, miras, aoArrastar, win = window } = deps;
  const doc = win.document, html = doc.documentElement;
  const aberto = () => painel.classList.contains('open');

  if (!isMobile) {
    const abrir = () => { painel.classList.add('open'); pintarDesktop(); };
    const fechar = () => painel.classList.remove('open');
    return { abrir, fechar, alternar: () => (aberto() ? fechar() : abrir()), quadro() {}, get aberto() { return aberto(); } };
  }

  const agora = () => win.performance.now();
  let fim = 0, situacaoAoAbrir = 0, ligada = false, sigA = -1, sigB = -1;
  let atirava = false;             // quem abre com o gatilho já apertado fica com ela

  /* ---- as células, uma vez ---- */
  const celulas = {};
  function celula(id, icone, nome, acao, silhueta) {
    const c = doc.createElement(acao ? 'button' : 'div');
    if (acao) c.type = 'button';
    c.className = `invCel ${id}`;
    c.dataset.cel = id;
    c.setAttribute('aria-label', nome);
    const s = doc.createElementNS(SVG, 'svg'), u = doc.createElementNS(SVG, 'use');
    u.setAttribute('href', `#${icone}`);
    if (silhueta) s.setAttribute('class', 'sil');
    s.appendChild(u);
    const q = doc.createElement('span');
    q.className = 'qt';
    const t = doc.createElement('small');
    t.textContent = nome;
    c.append(s, q, t);
    lista.appendChild(c);
    celulas[id] = { el: c, qt: q, acao };
  }
  const tecla = code => {
    for (const tipo of ['keydown', 'keyup'])
      win.dispatchEvent(new win.KeyboardEvent(tipo, { code, key: code, bubbles: true, cancelable: true }));
  };
  const arma = i => {
    if (i < arsenal.length)
      celula(`arma${i}`, `arma-${i}`, rotuloArma(arsenal[i].name), () => { trocarArma(i); fechar(); }, true);
  };
  lista.classList.add('bandeja');
  celula('kit', 'i-med', 'KIT', () => tecla('KeyQ'));
  celula('carne', 'i-eat', 'CARNE', () => tecla('KeyF'));
  celula('granada', 'i-nade', 'GRANADA', null);
  celula('colete', 'i-escudo', 'COLETE', null);
  celula('fecha', 'i-fecha', 'FECHAR', () => fechar());
  for (let i = 0; i < 8; i++) arma(i);
  celula('mira', 'i-sight', 'MIRA', () => tecla('KeyT'));

  /* ---- pintura ---- */
  function pintar() {
    const ativa = armaAtiva();
    let mask = 0;
    for (let i = 0; i < arsenal.length; i++) if (arsenal[i].locked) mask |= 1 << i;
    const a = inventory.medkits | inventory.nades << 8 | inventory.meat << 16;
    const b = mask | (ativa + 1) << 10 | Math.round(player.armor) << 14 | (miras() > 1 ? 1 : 0) << 22 | (state.driving ? 1 : 0) << 23;
    if (a === sigA && b === sigB) return;
    sigA = a; sigB = b;
    const num = (id, n) => {
      celulas[id].qt.textContent = String(n);
      celulas[id].el.classList.toggle('vazia', !(n > 0));
    };
    num('kit', inventory.medkits);
    num('carne', inventory.meat);
    num('granada', inventory.nades);
    num('colete', Math.round(player.armor));
    celulas.mira.el.classList.toggle('vazia', !(miras() > 1));
    for (let i = 0; i < arsenal.length; i++) {
      const c = celulas[`arma${i}`];
      if (!c) continue;
      const tranc = !!arsenal[i].locked;
      c.qt.textContent = String(i + 1);
      c.el.classList.toggle('ativa', i === ativa);
      c.el.classList.toggle('tranc', tranc);
      c.el.classList.toggle('vazia', !!state.driving);   // no volante não se troca de arma
      c.el.setAttribute('aria-disabled', tranc || state.driving ? 'true' : 'false');
    }
  }

  /* ---- abrir e fechar ---- */
  const naoAbre = () => !state.started || state.paused || state.cinematic || player.dead ||
    !!win.__BR_espectador || !!(win.__BR_active && win.__BR_freeze);
  const situacao = () => (state.driving ? 1 : 0) | (state.flying ? 2 : 0) | (naoAbre() ? 4 : 0);
  function marcar(on) {
    if (on === ligada) return;
    ligada = on;
    html.classList.toggle('bandeja', on);
  }
  function abrir() {
    if (naoAbre()) return;
    situacaoAoAbrir = situacao();
    atirava = mouse.shooting;
    fim = agora() + FECHA_MS;
    pintar();
    painel.classList.add('open');
    marcar(true);
  }
  function fechar() {
    soltar();
    painel.classList.remove('open');
    marcar(false);
  }
  /* uma vez por quadro */
  function quadro() {
    const on = aberto();
    marcar(on);
    if (!on) return;
    if (situacao() !== situacaoAoAbrir || (mouse.shooting && !atirava) || agora() > fim) { fechar(); return; }
    atirava = mouse.shooting;
    pintar();
  }
  // virar o aparelho muda a bandeja de lugar debaixo do dedo
  win.addEventListener('resize', () => { if (aberto()) fechar(); });

  /* ---- o dedo ---- */
  let dedo = null;   // { id, x, y, cel }
  function soltar() {
    if (dedo && dedo.cel) dedo.cel.el.classList.remove('on');
    dedo = null;
  }
  painel.addEventListener('pointerdown', e => {
    e.preventDefault();               // sem isto vem mousedown de compatibilidade
    fim = agora() + FECHA_MS;
    if (dedo) return;
    const el = e.target.closest('.invCel'), c = el ? celulas[el.dataset.cel] : null;
    dedo = { id: e.pointerId, x: e.clientX, y: e.clientY,
      cel: c && c.acao && !el.classList.contains('tranc') && !el.classList.contains('vazia') ? c : null };
    if (dedo.cel) dedo.cel.el.classList.add('on');
  });
  win.addEventListener('pointermove', e => {
    if (!dedo || e.pointerId !== dedo.id) return;
    if (Math.hypot(e.clientX - dedo.x, e.clientY - dedo.y) <= ARRASTO_PX) return;
    soltar();
    aoArrastar(e);
  });
  win.addEventListener('pointerup', e => {
    if (!dedo || e.pointerId !== dedo.id) return;
    const c = dedo.cel;
    soltar();
    if (c && aberto()) c.acao();
  });
  win.addEventListener('pointercancel', e => { if (dedo && e.pointerId === dedo.id) soltar(); });

  return { abrir, fechar, alternar: () => (aberto() ? fechar() : abrir()), quadro, get aberto() { return aberto(); } };
}
