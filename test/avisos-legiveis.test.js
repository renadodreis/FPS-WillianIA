/* ================================================================
   O AVISO SE LÊ, no jogo de verdade.

   · a linha do abate no celular diz o que o soldado DEIXOU: "Você ▸ Soldado-42 · na
     cabeça · deixou munição" não cabia nos 240 px dela, e as reticências comiam o item
     (30 de 30 abates na cabeça em 844×390);
   · o aviso grande se lê em cima de qualquer coisa: "FOGUETE NO AR", creme e laranja,
     sumia em cima do néon do pórtico, creme e laranja. A régua é a do texto grande no
     WCAG 1.4.3, contraste de 3:1, com BRANCO atrás, o pior fundo para letra clara.

   Porta 29070.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { CHROME, bootGame } = require('./helpers/harness');
const { sleep, TELAS, celular } = require('./helpers/toque.js');

const lum = (d, i) => [0.2126, 0.7152, 0.0722].reduce((s, k, c) => { const v = d[i + c] / 255; return s + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
/* contraste de cada pixel da letra contra o que se vê no mesmo lugar sem ela. Onde a letra
   está sai da foto com PRETO atrás; o contraste, da foto com BRANCO */
async function contraste(h, aviso) {
  const caixa = await h.play(m => {
    if (!document.getElementById('soAviso')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'soAviso',
      textContent: 'body > * { visibility: hidden !important; } #banner { visibility: visible !important; transition: none !important; } html, body { background: var(--atras) !important; }' }));
    /* o jogo segue andando (parado, no celular ele se pausa e o HUD some): cala-se o que ele disser durante as quatro fotos,
       que uma missão cumprida tomava o lugar deste */
    const T = window.__game.Tela; T.limpar(); T.avisar(m); window.__falas = { banner: T.banner, avisar: T.avisar, centro: T.centro }; T.banner = T.avisar = T.centro = () => {};
    const r = document.getElementById('banner').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height };
  }, aviso);
  const foto = async (cor, letra) => { await h.play((c, l) => { document.documentElement.style.setProperty('--atras', c); const b = document.getElementById('banner'); b.style.backgroundSize = l ? '' : '0 0, auto'; b.lastElementChild.style.opacity = l ? '' : 0; }, cor, letra); await sleep(120); return sharp(await h.page.screenshot({ clip: caixa })).removeAlpha().raw().toBuffer(); };
  const noPreto = await foto('#000', true), pretoSem = await foto('#000', false), noBranco = await foto('#fff', true), brancoSem = await foto('#fff', false);
  await h.play(() => { document.getElementById('soAviso').remove(); Object.assign(window.__game.Tela, window.__falas); window.__game.Tela.limpar(); });
  const c = [];
  for (let i = 0; i < noPreto.length; i += 3) {
    if (lum(noPreto, i) < 0.3 || lum(noPreto, i) - lum(pretoSem, i) < 0.25) continue;
    const a = lum(noBranco, i), b = lum(brancoSem, i); c.push((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
  }
  c.sort((a, b) => a - b);
  return { px: c.length, pior: c[Math.floor(c.length * 0.1)] || 0 };
}
const FOGUETE = { titulo: 'FOGUETE NO AR', sub: 'o morro já sabe de você', cor: '#ff8a3c', ms: 60000 }, MISSAO = { titulo: 'MISSÃO CONCLUÍDA', sub: 'O Colosso · +2000 pts', prio: 'vitoria', ms: 60000 };
const legivel = async (h, t, onde) => {
  for (const m of [FOGUETE, MISSAO]) {
    const r = await contraste(h, m); t.diagnostic(`${onde}, ${m.titulo}: ${r.pior.toFixed(1)}:1 em ${r.px} px de letra`);
    assert.ok(r.px > 800, `cenário: só ${r.px} px de letra na foto`);
    assert.ok(r.pior >= 3, `${onde}: "${m.titulo}" em cima de branco tem contraste ${r.pior.toFixed(2)}:1`);
  }
};

describe('no celular', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29070, query: '?mobile=1', online: false, viewport: celular(TELAS['667x375']) }); await h.play(() => { window.__MP.player.invulnUntil = Infinity; window.__game.Passos.pular(); }); });
  after(async () => { if (h) await h.close(); });

  it('a linha do abate diz o que ele deixou, com tiro na cabeça, nas três telas', async t => {
    let de = 0;
    for (const nome of ['667x375', '844x390', '915x412']) {
      await h.page.setViewport(celular(TELAS[nome])); await sleep(300);
      const r = await h.play(de => {
        const G = window.__game, T = window.__MP.THREE, r = { linhas: 0, sem: [], alta: 0, larga: 0 };
        for (const e of G.Morro.tropa.filter(e => e.alive).slice(0, 12)) {
          for (let i = 0; i < 8 && e.alive; i++) e.damage(1e4, e.group.position.clone(), new T.Vector3(1, 0, 0), true);
          const k = document.querySelector('#killfeed .kf'), item = /deixou (.+)$/.exec(k.textContent), K = k.getBoundingClientRect(); if (!item) continue;
          /* onde estão, na tela, as letras do item: o Range mede o texto, e não quem o embrulha */
          const no = document.createTreeWalker(k, NodeFilter.SHOW_TEXT); let n, f = null; while ((n = no.nextNode())) if (n.data.includes(item[1])) f = n;
          const g = document.createRange(); g.setStart(f, f.data.indexOf(item[1])); g.setEnd(f, f.data.length); const q = g.getBoundingClientRect();
          r.linhas++; if (q.right > K.right + 0.5 || q.width < 1 || q.right > document.getElementById('killfeed').getBoundingClientRect().right + 0.5) r.sem.push(k.textContent);
          r.alta = Math.max(r.alta, K.height); r.larga = Math.max(r.larga, K.width);
        }
        return r;
      }, de); de += 12;
      t.diagnostic(`${nome}: ${r.linhas} abates, ${r.sem.length} sem o item na tela, linha de até ${Math.round(r.larga)} × ${Math.round(r.alta)} px`);
      assert.ok(r.linhas >= 8, `cenário: só ${r.linhas} abates deixaram item`);
      assert.deepEqual(r.sem, [], `${nome}: a linha corta o que ele deixou`);
      assert.ok(r.alta <= 20, `${nome}: a linha cresceu para ${r.alta} px de altura`);
    }
  });

  it('o aviso grande se lê em cima de branco', async t => { await h.page.setViewport(celular(TELAS['844x390'])); await sleep(300); await legivel(h, t, '844×390'); });
  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});

describe('no computador', { skip: !CHROME && 'Chrome não encontrado', timeout: 120000 }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29070, online: false, viewport: { width: 1280, height: 720 } }); });
  after(async () => { if (h) await h.close(); });
  it('o aviso grande se lê em cima de branco, e o título fica numa linha só', async t => {
    await legivel(h, t, '1280×720');
    const alt = await h.play(() => { window.__game.Tela.limpar(); window.__game.Tela.avisar({ titulo: 'TESOURO DO MORRO', sub: 'x', ms: 9000 }); const g = document.createRange(); g.selectNodeContents(document.getElementById('banner').firstChild); return g.getClientRects().length; });
    assert.equal(alt, 1, 'o título quebrou em duas linhas');
  });
  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
