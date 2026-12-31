/* ================================================================
   C2 — TODO ALVO DE TOQUE TEM ≥ 44 × 44 px CSS (docs/mobile/criterio-aaa.md)
   C3 — nenhum controle cobre HUD essencial nem outro controle.

   Fonte do limiar: Apple HIG, "a button needs a hit region of at least 44x44
   pt"; WCAG 2.2 2.5.5 (AAA), "at least 44 by 44 CSS pixels" (referência
   §4.6). REGIÃO DE TOQUE, não desenho.

   A MEDIDA É A DO VALIDADOR, não a do CSS: para cada controle visível, uma
   grade de 2 px de `elementFromPoint` sobre o retângulo dele, e o maior
   quadrado contido em que o ponto devolve o próprio controle (ou um filho).
   Ler `width`/`min-height` do CSS diria 48 px para o botão de cantos de 14 px
   que o validador mediu com 40 — o raio recorta o hit test, e o CSS não sabe.

   Estados cobertos: partida BR (contextuais acesos, 2º ATIRAR ligado, as 8
   armas destrancadas) com a tela LIMPA, com o LEQUE aberto e com a BANDEJA do
   inventário aberta, em V1–V5 e no retrato liberado; ajustes com a seção de
   toque; lobby do BR. REESCRITO com o HUD novo: as armas e o inventário só
   existem quando o jogador abre, então medir uma tela só deixava 8 + 14 alvos de
   fora; e o ≡, o inventário, o chat e o cartão da arma são `position: fixed`,
   então a caixa do #tcBtns não os cobre mais — a sobreposição é botão a botão. Viewports da régua: V1 667×375, V2
   800×360, V3 844×390, V4 932×430, V5 1180×820, VR 390×844 — todos com
   hasTouch/isMobile (trocar só largura/altura não recria o contexto).

   Porta: 4013.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness.js');
const { sleep, criarDedos, instalarTela, virar } = require('./helpers/toque.js');

const PORT = 4013;
const BASE = { hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const PAISAGEM = {
  V1: { width: 667, height: 375 }, V2: { width: 800, height: 360 }, V3: { width: 844, height: 390 },
  V4: { width: 932, height: 430 }, V5: { width: 1180, height: 820 },
};
const RETRATO = { width: 390, height: 844 };

function instalar() {
  /* maior quadrado (px) em que elementFromPoint devolve `el` ou um filho */
  function quadradoUtil(el) {
    const r = el.getBoundingClientRect();
    const passo = 2;
    const nx = Math.floor(r.width / passo), ny = Math.floor(r.height / passo);
    if (nx <= 0 || ny <= 0) return 0;
    let melhor = 0;
    let ant = new Array(nx).fill(0), cur = new Array(nx).fill(0);
    for (let j = 0; j < ny; j++) {
      const y = r.top + passo * j + passo / 2;
      for (let i = 0; i < nx; i++) {
        const x = r.left + passo * i + passo / 2;
        const hit = document.elementFromPoint(x, y);
        const ok = !!hit && (hit === el || el.contains(hit));
        cur[i] = ok ? 1 + Math.min(i ? cur[i - 1] : 0, ant[i], i ? ant[i - 1] : 0) : 0;
        if (cur[i] > melhor) melhor = cur[i];
      }
      const t = ant; ant = cur; cur = t;
    }
    return melhor * passo;
  }
  const visivel = el => {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    return cs.display !== 'none' && cs.visibility === 'visible' && r.width > 1 && r.height > 1 &&
      !el.closest('[hidden]');
  };
  const nome = el => el.id ? '#' + el.id
    : (el.dataset && (el.dataset.act || el.dataset.slot || el.dataset.p || el.dataset.i))
      ? `${el.tagName.toLowerCase()}.${el.className.split(' ')[0]}[${el.dataset.act || el.dataset.slot || el.dataset.p || el.dataset.i}]`
      : el.tagName.toLowerCase() + '.' + (el.className || '').split(' ')[0];
  window.TQA_alvo = {
    quadradoUtil, visivel, nome,
    /* mede todos os seletores visíveis; `rolar` põe cada um no meio da vista
       antes (menu e lobby rolam) */
    medir(sel, rolar) {
      const out = [];
      for (const el of document.querySelectorAll(sel)) {
        if (rolar) el.scrollIntoView({ block: 'center', inline: 'center' });
        if (!visivel(el)) continue;
        out.push({ nome: nome(el), px: quadradoUtil(el) });
      }
      return out;
    },
  };
}

/* estado "tudo na tela": contextuais acesos, 2º ATIRAR ligado, 8 armas */
function tudoNaTela() {
  const QA = window.QA, G = QA.G;
  for (const w of G.arsenal) w.locked = false;
  G.inventory.meat = 2; G.inventory.medkits = 1; G.inventory.nades = 2;
  const fl = document.getElementById('setTFireL');
  if (fl.value !== '1') { fl.value = '1'; fl.dispatchEvent(new Event('change')); }
  G.teleportToCar();
  QA.tick(4);
}

describe('C2/C3 — alvos de toque', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, bot, dedos;
  before(async () => {
    h = await bootGame({ port: PORT, query: '?mobile=1', viewport: { ...PAISAGEM.V3, ...BASE }, extraEnv: { COUNTDOWN_S: '1' } });
    await h.play(instalar);
    await h.play(instalarTela);
    dedos = criarDedos(await h.page.target().createCDPSession());
    bot = await startBRMatch(h);
  });
  after(async () => {
    if (bot) bot.close();
    if (h) await h.close();
  });
  const play = (fn, ...args) => h.play(fn, ...args);
  const tela = async vp => { await h.page.setViewport({ ...vp, ...BASE }); };

  /* a partida na tela pedida, com o que o jogador abriu: nada, o leque de armas
     ou a bandeja do inventário — abertos pelo DEDO, no botão */
  const VISTAS = { limpa: null, leque: '.tcBtn[data-act="swap"]', bandeja: '.tcBtn[data-act="inv"]' };
  const SELETOR = '#tcBtns .tcBtn, #tcBtnsL .tcBtn, #tcArmas .tcArma, #invPanel button.invCel, #prompt.tocavel';
  async function por(vp, vista) {
    await virar(h, dedos, vp);
    await play(tudoSrc => { window.QA.G.Touch.leque(false); window.QA.G.Inventario.fechar(); new Function(`return (${tudoSrc})`)()(); }, tudoNaTela.toString());
    if (!VISTAS[vista]) return;
    const c = await play(sel => window.TELA.centro(sel), VISTAS[vista]);
    await dedos.tap(3, c.x, c.y); await sleep(120);
  }
  const TODAS = { ...PAISAGEM, VR: RETRATO };

  it('dado a partida em cada tela (V1–V5 e retrato), limpa, com o leque e com a bandeja, então todo alvo tem ≥ 44 px úteis', async () => {
    const falhas = [];
    for (const [nomeVp, vp] of Object.entries(TODAS)) {
      const linha = [];
      for (const vista of Object.keys(VISTAS)) {
        await por(vp, vista);
        const r = await play(sel => {
          const A = window.TQA_alvo, v = s => [...document.querySelectorAll(s)].filter(A.visivel).length;
          return { ctx: ['use', 'eat', 'med', 'nade'].map(a => A.visivel(document.querySelector(`.tcBtn[data-act="${a}"]`))), pausado: window.QA.G.state.paused,
            armas: v('#tcArmas .tcArma'), cels: v('#invPanel button.invCel'), aviso: v('#prompt.tocavel'), medidas: A.medir(sel) };
        }, SELETOR);
        assert.equal(r.pausado, false, `${nomeVp}: cenário inválido — o jogo está pausado`);
        assert.equal(r.armas, vista === 'leque' ? 8 : 0, `${nomeVp}/${vista}: ${r.armas} armas do leque na tela`);
        assert.ok(vista === 'bandeja' ? r.cels >= 10 : r.cels === 0, `${nomeVp}/${vista}: ${r.cels} células da bandeja na tela`);
        if (vista === 'limpa') {
          assert.deepEqual(r.ctx, [true, true, true, true], `${nomeVp}: cenário inválido — os contextuais não acenderam`);
          assert.equal(r.aviso, 1, `${nomeVp}: cenário inválido — o aviso do carro não está na tela`);
          assert.ok(r.medidas.length >= 15, `${nomeVp}: só ${r.medidas.length} controles medidos`);
        }
        const min = r.medidas.reduce((m, x) => (x.px < m.px ? x : m));
        linha.push(`${vista} ${r.medidas.length} alvos, menor ${min.px} px (${min.nome})`);
        for (const m of r.medidas) if (m.px < 44) falhas.push(`${nomeVp}/${vista} ${m.nome}: ${m.px} px`);
      }
      console.log(`  [C2] ${nomeVp} ${vp.width}×${vp.height}: ${linha.join(' · ')}`);
    }
    assert.deepEqual(falhas, [], `alvos abaixo de 44 px:\n${falhas.join('\n')}`);
  });

  it('dados os controles, um a um, então nenhum cobre HUD essencial nem outro controle (V1–V5 e retrato, limpa, leque e bandeja)', async () => {
    const falhas = [];
    for (const [nomeVp, vp] of Object.entries(TODAS)) for (const vista of Object.keys(VISTAS)) {
      await por(vp, vista);
      const r = await play(() => {
        const QA = window.QA, A = window.TQA_alvo;
        /* HUD cheio: 5 abates na lista e o chefe na faixa dele */
        for (let i = 0; i < 5; i++) QA.MP.addKillFeed(`<b>Jogador${i}</b> ☠ Alvo${i}`);
        document.getElementById('bossWrap').style.opacity = '1';
        const essenciais = ['#healthWrap', '#inv', '#minimapWrap', '#brTop', '#brZoneMap', '#brRoster', '#bossWrap',
          '#brHint', '#killfeed', '#brChat', '#fps', '#speedo', '#score', '#mission'];
        const ctr = [...document.querySelectorAll('#tcBtns .tcBtn, #tcBtnsL .tcBtn, #tcArmas .tcArma, #invPanel, #prompt, #tcMove')].filter(A.visivel);
        const lidos = essenciais.map(s => document.querySelector(s)).filter(e => e && A.visivel(e) && +getComputedStyle(e).opacity > 0.05);
        const cx = e => e.getBoundingClientRect();
        const area = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        const cobre = [], fora = [];
        ctr.forEach((c, i) => {
          const a = cx(c);
          if (a.left < -0.5 || a.top < -0.5 || a.right > innerWidth + 0.5 || a.bottom > innerHeight + 0.5) fora.push(A.nome(c));
          for (const q of [...lidos, ...ctr.slice(i + 1)]) if (area(a, cx(q)) > 1) cobre.push(`${A.nome(c)} × ${A.nome(q)}: ${Math.round(area(a, cx(q)))} px²`);
        });
        document.getElementById('bossWrap').style.opacity = '';
        return { n: ctr.length, lidos: lidos.length, cobre, fora };
      });
      assert.ok(r.n >= 9 && r.lidos >= 5, `${nomeVp}/${vista}: cenário inválido — ${r.n} controles e ${r.lidos} leituras na tela`);
      for (const c of r.cobre) falhas.push(`${nomeVp}/${vista}: ${c}`);
      for (const f of r.fora) falhas.push(`${nomeVp}/${vista}: ${f} sai da tela`);
    }
    await play(() => { window.QA.G.Orient.revokePortrait(); window.QA.G.Inventario.fechar(); });
    await tela(PAISAGEM.V3);
    assert.deepEqual(falhas, [], falhas.join('\n'));
  });

  it('dados os ajustes (seção de toque, com RESTAURAR), então todo controle tem ≥ 44 px úteis', async () => {
    const falhas = [];
    for (const [nomeVp, vp] of [['V2', PAISAGEM.V2], ['V1', PAISAGEM.V1], ['VR', RETRATO]]) {
      await tela(vp);
      const r = await play(retrato => {
        const G = window.QA.G;
        if (retrato) G.Orient.allowPortrait();
        G.setPaused(true);
        G.MENU.open('settings');
        const m = window.TQA_alvo.medir('#settings select, #settings input, #settings button, #settings .mbtn', true);
        G.MENU.close();
        document.getElementById('overlay').click();
        return { m, reset: m.some(x => x.nome === '#setTReset') };
      }, nomeVp === 'VR');
      assert.equal(r.reset, true, `${nomeVp}: o botão RESTAURAR PADRÃO não está nos ajustes`);
      const min = r.m.reduce((a, x) => (x.px < a.px ? x : a));
      console.log(`  [C2] ajustes ${nomeVp}: ${r.m.length} controles, menor ${min.px} px (${min.nome})`);
      for (const x of r.m) if (x.px < 44) falhas.push(`${nomeVp} ${x.nome}: ${x.px} px`);
    }
    await tela(PAISAGEM.V3);
    await play(() => { window.QA.G.Orient.revokePortrait(); });
    assert.deepEqual(falhas, [], `ajustes abaixo de 44 px:\n${falhas.join('\n')}`);
  });

  it('dado o lobby do BR, então todo alvo (nick, cores, paletas, regras, anfitrião) tem ≥ 44 px úteis', async () => {
    const falhas = [];
    for (const [nomeVp, vp] of [['V2', PAISAGEM.V2], ['V1', PAISAGEM.V1], ['VR', RETRATO]]) {
      await tela(vp);
      const r = await play(retrato => {
        const G = window.QA.G;
        if (retrato) G.Orient.allowPortrait();
        G.setPaused(true);
        window.__MP_lobby.show();
        // cores, regras e código nascem dobrados: o título da dobra é alvo, e o que ela abre também
        const dobras = window.TQA_alvo.medir('#brLobby summary', true);
        for (const d of document.querySelectorAll('#brLobby details')) d.open = true;
        const m = dobras.concat(window.TQA_alvo.medir('#brLobby input, #brLobby select, #brLobby button:not(:disabled), #btnMpBack', true));
        const tipos = {
          preset: m.filter(x => /brPreset/.test(x.nome)).length,
          cor: m.filter(x => /brCol4/.test(x.nome)).length,
          regra: m.filter(x => /^#fg/.test(x.nome)).length,
          dobra: dobras.length,
        };
        G.MENU.close();
        document.getElementById('overlay').click();
        return { m, tipos };
      }, nomeVp === 'VR');
      assert.ok(r.tipos.preset >= 6 && r.tipos.cor === 4 && r.tipos.regra >= 5 && r.tipos.dobra >= 5,
        `${nomeVp}: cenário inválido — lobby sem paletas/cores/regras (${JSON.stringify(r.tipos)})`);
      const min = r.m.reduce((a, x) => (x.px < a.px ? x : a));
      console.log(`  [C2] lobby ${nomeVp}: ${r.m.length} alvos, menor ${min.px} px (${min.nome})`);
      for (const x of r.m) if (x.px < 44) falhas.push(`${nomeVp} ${x.nome}: ${x.px} px`);
    }
    await tela(PAISAGEM.V3);
    await play(() => { window.QA.G.Orient.revokePortrait(); });
    assert.deepEqual(falhas, [], `lobby abaixo de 44 px:\n${falhas.join('\n')}`);
  });

  it('dado o percurso, então nenhum erro de página apareceu', () => {
    assert.deepEqual(h.pageErrors, [], `erros de página: ${h.pageErrors.join(' | ')}`);
  });
});
