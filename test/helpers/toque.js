/* O DEDO E A TELA DO CELULAR, para os testes de toque.

   · criarDedos: `Input.dispatchTouchEvent` do DevTools, um ponto por evento e
     cada dedo com o seu id — o caminho do toque de verdade no Chrome (pointer,
     touch e o `click` do gesto). `PointerEvent` montado à mão não gera `click`.
     `raio` é o do contato: o Chrome dá ao botão vizinho o dedo que encosta até
     essa distância FORA dele (o alvo muda, clientX/Y não) — um ponto sem raio
     não vê os defeitos da borda;
   · instalarTela: o que está desenhado por cima do jogo e o que o dedo encontra,
     lido da TELA (retângulo, opacidade e elementFromPoint), nunca do CSS. */
'use strict';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const TELAS = {
  '667x375': { width: 667, height: 375 }, '800x360': { width: 800, height: 360 },
  '844x390': { width: 844, height: 390 }, '915x412': { width: 915, height: 412 },
  '1180x820': { width: 1180, height: 820 }, '390x844': { width: 390, height: 844 },
};
const celular = vp => ({ ...vp, hasTouch: true, isMobile: true, deviceScaleFactor: 2, isLandscape: vp.width > vp.height });

function criarDedos(cdp, raio = 8) {
  const vivos = new Map();
  const um = (type, p) => cdp.send('Input.dispatchTouchEvent', { type,
    touchPoints: [{ x: Math.round(p.x), y: Math.round(p.y), id: p.id, radiusX: raio, radiusY: raio, force: 1 }] });
  const d = {
    async down(id, x, y) { const p = { id, x, y }; vivos.set(id, p); await um('touchStart', p); },
    async move(id, x, y) { const p = vivos.get(id); p.x = x; p.y = y; await um('touchMove', p); },
    async up(id) { const p = vivos.get(id); if (!p) return; vivos.delete(id); await um('touchEnd', p); },
    async tap(id, x, y, ms = 80) { await d.down(id, x, y); await sleep(ms); await d.up(id); },
    /* leva o dedo de onde está por (dx, dy), sem soltar */
    async puxar(id, dx, dy, passos = 8, ms = 10) {
      const p = vivos.get(id), x = p.x, y = p.y;
      for (let i = 1; i <= passos; i++) { await d.move(id, x + dx * i / passos, y + dy * i / passos); await sleep(ms); }
    },
    async soltarTudo() { for (const id of [...vivos.keys()]) await d.up(id); },
  };
  return d;
}

/* roda na página */
function instalarTela() {
  const visivel = el => {
    if (!el) return false;
    let op = 1;
    for (let q = el; q && q.nodeType === 1; q = q.parentElement) {
      const s = getComputedStyle(q);
      if (s.display === 'none') return false;
      op *= +s.opacity;
    }
    const r = el.getBoundingClientRect();
    return op > 0.05 && getComputedStyle(el).visibility === 'visible' && r.width > 1 && r.height > 1;
  };
  const caixa = el => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const area = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
  /* maior quadrado (px) em que o dedo encontra o próprio elemento */
  function quadrado(el) {
    const r = el.getBoundingClientRect(), p = 2, nx = Math.floor(r.width / p), ny = Math.floor(r.height / p);
    let m = 0, ant = new Array(Math.max(0, nx)).fill(0);
    for (let j = 0; j < ny; j++) {
      const cur = new Array(nx).fill(0);
      for (let i = 0; i < nx; i++) {
        const h = document.elementFromPoint(r.left + p * i + 1, r.top + p * j + 1);
        cur[i] = h && (h === el || el.contains(h)) ? 1 + Math.min(i ? cur[i - 1] : 0, ant[i], i ? ant[i - 1] : 0) : 0;
        if (cur[i] > m) m = cur[i];
      }
      ant = cur;
    }
    return m * p;
  }
  const nome = e => (e.dataset && (e.dataset.act || (e.dataset.cel && 'bandeja:' + e.dataset.cel) || (e.dataset.slot && 'leque:' + (+e.dataset.slot + 1))))
    || (e.id ? '#' + e.id : e.className);
  /* tudo o que recebe o dedo em partida, menos a área de mira e a do analógico */
  const CONTROLES = '.tcBtn, .tcArma:not(.tranc), button.invCel, #tcMove, #prompt.tocavel, #brHint.tocavel, #passos button';
  /* tudo o que se lê por cima do jogo, no solo e na partida */
  const LEITURA = ['healthWrap', 'minimapWrap', 'mission', 'morroInfo', 'procurado', 'score', 'fps', 'killfeed', 'bossWrap', 'banner',
    'centerMsg', 'prompt', 'speedo', 'slots', 'inv', 'invPanel', 'passos', 'brTop', 'brZoneMap', 'brRoster', 'brBossBar', 'brHint', 'brSpect',
    'brChat', 'brToast', 'itensGanhos'];
  const centro = sel => {
    const e = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!e || !visivel(e)) return null;
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  };
  window.TELA = {
    visivel, quadrado, caixa, area, centro,
    controles: () => [...document.querySelectorAll(CONTROLES)].filter(visivel),
    embaixo: (x, y) => { const e = document.elementFromPoint(x, y); const c = e && e.closest('.tcBtn, .tcArma, .invCel, #prompt, #brHint, #tcMove, #tcLook, #tcZona, #invPanel'); return c ? nome(c) : e ? e.id || e.tagName : 'nada'; },
    /* alvos pequenos, sobreposições, invasões dos 32 × 32 px da cruz e o que saiu da tela */
    conferir() {
      const ctr = window.TELA.controles();
      const lidos = LEITURA.map(i => document.getElementById(i)).filter(e => e && visivel(e) && !ctr.includes(e));
      const cx = innerWidth / 2, cy = innerHeight / 2, cruz = { l: cx - 16, r: cx + 16, t: cy - 16, b: cy + 16 };
      const todos = [...ctr, ...lidos], r = { alvos: ctr.length, pequenos: [], bate: [], cruz: [], fora: [] };
      for (const e of ctr) { const q = quadrado(e); if (q < 44) r.pequenos.push(`${nome(e)} ${q} px`); }
      for (let i = 0; i < todos.length; i++) {
        const a = caixa(todos[i]), z = Math.round(area(a, cruz));
        if (z > 0) r.cruz.push(`${nome(todos[i])} ${z} px²`);
        if (a.l < -0.5 || a.t < -0.5 || a.r > innerWidth + 0.5 || a.b > innerHeight + 0.5) r.fora.push(nome(todos[i]));
        for (let j = i + 1; j < todos.length; j++) {
          if (todos[i].contains(todos[j]) || todos[j].contains(todos[i])) continue;
          const s = Math.round(area(a, caixa(todos[j])));
          if (s > 1) r.bate.push(`${nome(todos[i])} × ${nome(todos[j])} ${s} px²`);
        }
      }
      /* e o dedo que cai na cruz MIRA */
      for (let y = cy - 14; y <= cy + 14; y += 7) for (let x = cx - 14; x <= cx + 14; x += 7) {
        const q = window.TELA.embaixo(x, y);
        if (q !== '#tcLook' && !r.cruz.includes('dedo em ' + q)) r.cruz.push('dedo em ' + q);
      }
      return r;
    },
  };
}

/* liga o retrato como o jogador: toca JOGAR ASSIM e, pausado, toca a tela */
async function virar(h, dedos, vp) {
  await h.page.setViewport(celular(vp));
  await sleep(350);
  const g = await h.play(() => (getComputedStyle(document.getElementById('rotateGate')).display === 'none' ? null : window.TELA.centro('#rgPlay')));
  if (g) { await dedos.tap(19, g.x, g.y); await sleep(350); }
  for (let i = 0; i < 4 && await h.play(() => window.__game.state.paused); i++) { await dedos.tap(19, 12, 12); await sleep(300); }
}

/* a margem do entalhe e da faixa do sistema (env(safe-area-inset-*)), em px */
const margens = (cdp, m = {}) => cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, right: 0, bottom: 0, left: 0, ...m } });

module.exports = { sleep, TELAS, celular, criarDedos, instalarTela, virar, margens };
