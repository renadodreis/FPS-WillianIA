/* ================================================================
   QA — POLÍTICA DO BOTÃO DE VR (js/xr/xrbutton.js).

   Regra central: botão só aparece pra quem pode usar. Um "ENTRAR EM VR"
   morto num desktop é ruído no menu de 99% dos jogadores.

   A exceção que existe por experiência de campo: num HEADSET servido
   sem contexto seguro (o clássico `npm start` + IP da rede local),
   `navigator.xr` não existe e o botão sumiria calado — o jogador com o
   aparelho na cabeça concluiria que o jogo não tem VR. Nesse caso o
   botão aparece DESABILITADO, dizendo o que fazer.

   A política é pura de propósito: decidir texto e visibilidade não
   precisa de DOM, e é exatamente onde mora o bug chato.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

let xrButtonState;
before(async () => {
  ({ xrButtonState } = await import('../js/xr/xrbutton.js'));
});

const DESKTOP = { device: false, api: true, reason: 'WebXR disponível, mas não é um headset' };
const HEADSET = { device: true, api: true, reason: 'navegador de headset com WebXR' };
const HEADSET_HTTP = { device: true, api: false, reason: 'WebXR exige contexto seguro (HTTPS ou localhost)' };
const SEM_WEBXR = { device: false, api: false, reason: 'navegador sem WebXR (navigator.xr ausente)' };

describe('quando o botão aparece', () => {
  it('não aparece num desktop sem headset plugado', () => {
    assert.equal(xrButtonState({ env: DESKTOP, supported: false }).show, false);
  });

  it('aparece quando existe sessão immersive-vr de verdade', () => {
    const s = xrButtonState({ env: DESKTOP, supported: true });
    assert.equal(s.show, true);
    assert.equal(s.enabled, true);
  });

  it('aparece no headset com suporte', () => {
    assert.equal(xrButtonState({ env: HEADSET, supported: true }).show, true);
  });

  it('não aparece em navegador sem WebXR nenhum', () => {
    assert.equal(xrButtonState({ env: SEM_WEBXR, supported: false }).show, false);
  });
});

describe('headset servido sem contexto seguro', () => {
  it('aparece desabilitado em vez de sumir calado', () => {
    const s = xrButtonState({ env: HEADSET_HTTP, supported: false });
    assert.equal(s.show, true);
    assert.equal(s.enabled, false);
  });

  it('o texto diz o que fazer, não só que falhou', () => {
    const s = xrButtonState({ env: HEADSET_HTTP, supported: false });
    assert.match(`${s.label} ${s.reason}`, /https|localhost/i);
  });
});

describe('texto', () => {
  it('convida a entrar quando está fora', () => {
    assert.match(xrButtonState({ env: HEADSET, supported: true }).label, /entrar|vr/i);
  });

  it('oferece a saída quando está dentro', () => {
    const s = xrButtonState({ env: HEADSET, supported: true, presenting: true });
    assert.match(s.label, /sair/i);
    assert.equal(s.enabled, true);
  });
});

describe('robustez', () => {
  it('não lança sem argumento nenhum', () => {
    const s = xrButtonState();
    assert.equal(s.show, false);
    assert.equal(typeof s.label, 'string');
  });

  it('não lança com ambiente corrompido', () => {
    for (const env of [null, 'lixo', 42, []]) {
      assert.equal(xrButtonState({ env, supported: true }).show, true);
    }
  });
});

/* A partida seguinte recarrega a página. O navegador do headset avisa com
   `sessiongranted`, CEDO, que pode reabrir a sessão sem gesto. */
describe('volta ao VR sozinho depois do recarregamento da partida', () => {
  const doc = () => {
    const el = { classList: { toggle() {}, contains: () => false }, setAttribute() {}, addEventListener() {} };
    return { createElement: () => ({ ...el }), body: { appendChild() {} } };
  };
  const PODE = { show: true, enabled: true };

  it('o recado chega antes do botão e é cumprido uma vez, quando ele pode entrar', async () => {
    const m = await import('../js/xr/xrbutton.js');
    const xr = new EventTarget();
    assert.equal(m.ouvirSessaoConcedida(xr), true);
    xr.dispatchEvent(new Event('sessiongranted'));
    let entrou = 0;
    const b = m.createXrButton({ doc: doc(), onClick: () => { entrou++; } });
    b.apply({ show: false, enabled: false, label: m.XR_LABEL_ENTRAR });
    assert.equal(entrou, 0, 'entrou antes de saber se o aparelho suporta');
    b.apply({ ...PODE, label: m.XR_LABEL_ENTRAR });
    b.apply({ ...PODE, label: m.XR_LABEL_SAIR });
    b.apply({ ...PODE, label: m.XR_LABEL_ENTRAR });
    assert.equal(entrou, 1);
  });

  it('sem o recado o botão nunca entra sozinho', async () => {
    const m = await import('../js/xr/xrbutton.js');
    let entrou = 0;
    m.createXrButton({ doc: doc(), onClick: () => { entrou++; } }).apply({ ...PODE, label: m.XR_LABEL_ENTRAR });
    assert.equal(entrou, 0);
    assert.equal(m.ouvirSessaoConcedida(undefined), false);
  });
});
