/* ================================================================
   O TECLADO NO MENU — cinco arquivos, uma subida.

   painel, digitação, teclas reservadas, tecla presa e tecla órfã subiam o
   jogo no MENU (autoStart: false) cada um, para remapear pelo painel e
   apertar tecla de verdade (`page.keyboard`, isTrusted). Agora sobem uma vez,
   no menu SOLO puro que o painel pedia (online:false + /socket.io/
   bloqueado: o #mpPanel do lobby esconde o #ctlBox), e cada um segue no seu
   módulo, em test/controles-menu/, com os casos de antes.

   O que um deixa para o seguinte é o mapa de teclas, a captura pendente, o
   aviso do painel, o campo de texto que ele pôs na página, o foco e o
   tamanho da janela:
   `limpar()` devolve tudo ao padrão no começo de cada um, e CONFERE (mapa
   gravado vazio, nenhum botão esperando tecla, painel fechado e sem aviso,
   rótulos de fábrica). A tecla órfã vai por último: o último caso dela aperta ESPAÇO no
   botão NOVO JOGO, e o jogo começa.

   CONTROLES_ORDEM=a,b roda os módulos nessa ordem (a órfã fica no fim);
   CONTROLES_SO=a,b roda só esses.

   Porta 3400.
   ================================================================ */
'use strict';
const { describe, after, before } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

const PORT = 3400;
const reservadas = require('./controles-menu/reservadas.js');
const MODULOS = {
  panel: require('./controles-menu/panel.js'),
  digitacao: require('./controles-menu/digitacao.js'),
  reservadas: reservadas.navegador,
  'tecla-presa': require('./controles-menu/tecla-presa.js'),
  'orfa-viva': require('./controles-menu/orfa-viva.js'),   // sempre o último
};
const lista = v => (process.env[v] || '').split(',').map(s => s.trim()).filter(Boolean);
const so = lista('CONTROLES_SO'), pedida = lista('CONTROLES_ORDEM');
for (const n of [...so, ...pedida]) if (!MODULOS[n]) throw new Error(`não há módulo ${n} em test/controles-menu/`);
const ordem = [...new Set([...pedida, ...Object.keys(MODULOS)])]
  .filter(n => n !== 'orfa-viva' && (!so.length || so.includes(n)));
if (!so.length || so.includes('orfa-viva')) ordem.push('orfa-viva');

/* o padrão de fábrica que todo módulo encontrava numa página nova */
const PADRAO = { jump: /ESPAÇO|Space/i, reload: /^R$/, grenade: /^G$/, moveForward: /^W$/ };

reservadas.nucleo();

describe('o teclado no menu (uma subida)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  const ctx = {};
  before(async () => {
    ctx.h = await bootGame({ port: PORT, autoStart: false, online: false, blockRequests: ['/socket.io/'] });
    const { page } = ctx.h;
    await page.waitForFunction(
      "window.__game && document.querySelector('#title .ln') && document.getElementById('btnKeyReset')",
      { timeout: 60000, polling: 200 });
    ctx.limpar = async () => {
      await page.setViewport({ width: 800, height: 600, deviceScaleFactor: 1 });   // o padrão do puppeteer
      await page.evaluate(() => {
        for (const id of ['qaCampo', 'qaCampoTexto']) { const el = document.getElementById(id); if (el) el.remove(); }
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      });
      // captura pendente: o ESC a cancela sem gravar nada (é o caso do painel)
      if (await page.evaluate(() => !!document.querySelector('.keyBtn.listening'))) await page.keyboard.press('Escape');
      await page.evaluate(() => {
        if (!document.getElementById('ctlBox').open) document.getElementById('btnCtl').click();
      });
      await page.waitForFunction("document.getElementById('ctlBox').open === true", { timeout: 5000 });
      await page.evaluate(() => {
        document.getElementById('btnKeyReset').click();
        /* o aviso do restaurar fica no painel e o deixa mais alto: numa página
           nova ele está escondido (o layout em 1366x768 reprovou com ele) */
        const st = document.getElementById('keyStatus');
        st.textContent = ''; st.hidden = true;
        document.getElementById('btnCtl').click();
        const G = window.__game;
        for (const k of Object.keys(G.keys)) G.keys[k] = false;
      });
      const e = await page.evaluate(acoes => ({
        gravado: localStorage.getItem('callofai_keys'),
        ouvindo: !!document.querySelector('.keyBtn.listening'),
        aberto: document.getElementById('ctlBox').open,
        aviso: !document.getElementById('keyStatus').hidden,
        rotulos: Object.fromEntries(acoes.map(a => [a, document.querySelector(`.keyBtn[data-act="${a}"]`).textContent.trim()])),
      }), Object.keys(PADRAO));
      assert.equal(e.gravado, null, 'limpar: o mapa de teclas ficou gravado');
      assert.equal(e.ouvindo, false, 'limpar: um botão continua esperando tecla');
      assert.equal(e.aberto, false, 'limpar: o painel ficou aberto');
      assert.equal(e.aviso, false, 'limpar: o aviso do painel ficou à vista');
      for (const [a, re] of Object.entries(PADRAO)) assert.match(e.rotulos[a], re, `limpar: ${a} não voltou ao padrão`);
    };
  });
  after(async () => { if (ctx.h) await ctx.h.close(); });

  for (const n of ordem) MODULOS[n](ctx);
});
