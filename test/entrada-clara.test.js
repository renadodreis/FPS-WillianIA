/* ================================================================
   QA — QUEM CHEGA ENTENDE A ENTRADA.

   Relato do dono (2026-12-23): "o onboarding do jogo é muito confuso". Fotografado:
   a página abria direto na sala do multijogador, com nick, cores, ranking,
   regras e um botão apagado pedindo um código que o visitante não tem; no Quest,
   ENTRAR EM VR era o último botão; e o SOLO jogava sem o painel da missão.

   A âncora é o que tem ÁREA na tela e está por cima no ponto (elementFromPoint),
   nunca `innerText` nem a variável do menu.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { runtimeEmulado } = require('./helpers/iwer');

const VISTO = `window.__visto = sel => {
  const e = typeof sel === 'string' ? document.querySelector(sel) : sel;
  if (!e) return false;
  const r = e.getBoundingClientRect(), s = getComputedStyle(e);
  if (r.width < 4 || r.height < 4 || s.visibility === 'hidden' || +s.opacity < 0.1) return false;
  const x = r.left + Math.min(r.width / 2, 20), y = r.top + r.height / 2;
  const topo = document.elementFromPoint(x, y);
  return !!topo && (e === topo || e.contains(topo) || s.pointerEvents === 'none');
};`;
const pronto = h => h.page.waitForFunction(
  () => { const b = document.getElementById('btnMulti'); return !!document.getElementById('brStartBtn') && b && !b.classList.contains('disabled'); },
  { timeout: 60000, polling: 100 });

describe('entrada no PC', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 4192, autoStart: false, viewport: { width: 1366, height: 768 }, initScripts: [VISTO] });
    await pronto(h);
  });
  after(async () => { if (h) await h.close(); });

  it('abre na escolha de modo, e cada modo diz o que é', async () => {
    const r = await h.play(() => ({
      sala: window.__visto('#brLobby .brCard'), solo: window.__visto('#btnNew'), multi: window.__visto('#btnMulti'),
      descSolo: window.__visto('#descSolo'), descMulti: window.__visto('#descMulti'), codigo: window.__visto('#brHostCode'),
    }));
    assert.deepEqual(r, { sala: false, solo: true, multi: true, descSolo: true, descMulti: true, codigo: false });
  });

  it('a sala diz o que falta para começar, sem botão morto nem código na cara', async () => {
    await h.page.click('#btnMulti');
    const r = await h.play(() => ({
      estado: window.__visto('#brEstado') && document.getElementById('brEstado').textContent,
      botao: window.__visto('#brStartBtn'), codigo: window.__visto('#brHostCode'),
      nome: window.__visto('#brNick'), gente: window.__visto('#brLobbyList'),
    }));
    assert.match(String(r.estado), /anfitrião/, 'a sala não diz quem começa a partida');
    assert.equal(r.botao, false, 'botão apagado na tela para quem não pode começar');
    assert.equal(r.codigo, false, 'o código do anfitrião voltou para a cara de quem chega');
    assert.ok(r.nome && r.gente, 'nome ou lista de gente fora da tela');
  });

  it('quem tem o código acha onde digitar, vira anfitrião e ganha o botão de começar', async () => {
    await h.page.click('#brDobraHost > summary');
    assert.equal(await h.play(() => window.__visto('#brHostCode')), true, 'o campo do código não abriu');
    await h.page.type('#brHostCode', 'QUEDALIVRE');
    await h.page.click('#brHostBtn');
    await h.page.waitForFunction(() => { const b = document.getElementById('brStartBtn'); return b && !b.disabled; }, { timeout: 10000, polling: 100 });
    await h.play(() => { document.querySelector('.brCard').scrollTop = 0; });
    assert.equal(await h.play(() => window.__visto('#brStartBtn')), true, 'o anfitrião não vê COMEÇAR PARTIDA');
  });

  it('a partida seguinte (página recarregada) volta para a sala; VOLTAR devolve a escolha', async () => {
    const abre = () => h.play(() => {
      window.__game.MENU.close(); window.__MP_lobby.abertura();
      return !document.getElementById('mpPanel').hidden;
    });
    assert.equal(await abre(), true, 'quem estava na sala caiu na escolha de modo');
    await h.page.click('#btnMpBack');
    assert.equal(await abre(), false, 'quem saiu da sala foi levado de volta a ela');
  });

  it('a contagem da partida aparece para quem ainda está na escolha', async () => {
    const r = await h.play(() => { window.__game.MENU.close(); window.__MP_lobby.countdown(5); return window.__visto('#brCountBig'); });
    assert.equal(r, true, 'a contagem chegou calada');
  });

  it('da sala para o SOLO, a missão e os pontos aparecem', async () => {
    const naSala = await h.play(() => getComputedStyle(document.getElementById('mission')).display);
    assert.equal(naSala, 'none', 'cenário: a sala deveria esconder a missão');
    await h.page.click('#btnNew');
    await h.page.waitForFunction('window.__game.state.started', { timeout: 10000 });
    const r = await h.play(() => ['mission', 'score'].map(id => { const q = document.getElementById(id).getBoundingClientRect(); return q.width * q.height > 100; }));
    assert.deepEqual(r, [true, true], 'o SOLO manda seguir a missão e não a mostra');
  });
});

describe('entrada no Quest', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  const UA = 'Mozilla/5.0 (X11; Linux x86_64; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/36.0 Chrome/130.0.0.0 VR Safari/537.36';
  before(async () => {
    h = await bootGame({ port: 4194, autoStart: false, viewport: { width: 1280, height: 720 },
      initScripts: [runtimeEmulado(), `Object.defineProperty(navigator, 'userAgent', { get: () => ${JSON.stringify(UA)} });`, VISTO] });
    await pronto(h);
    await h.page.waitForSelector('#btnVR.principal', { timeout: 20000 });
  });
  after(async () => { if (h) await h.close(); });

  it('ENTRAR EM VR é o primeiro botão e o mais forte, e a tela não ensina teclado', async () => {
    const r = await h.play(() => {
      const q = id => document.getElementById(id).getBoundingClientRect();
      const cheio = id => /gradient\(100deg, rgb\(255/.test(getComputedStyle(document.getElementById(id)).backgroundImage);
      return { acima: q('btnVR').bottom <= q('btnNew').top && q('btnNew').bottom <= q('btnMulti').top,
        visto: window.__visto('#btnVR'), explica: window.__visto('#descVR'),
        vrCheio: cheio('btnVR'), soloCheio: cheio('btnNew'), teclado: window.__visto('#btnCtl') };
    });
    assert.deepEqual(r, { acima: true, visto: true, explica: true, vrCheio: true, soloCheio: false, teclado: false });
  });

  it('VR esperando permissão ou recusado: a tela diz, em vez de não fazer nada', async () => {
    await h.play(() => { window.__xrReal = navigator.xr.requestSession;
      navigator.xr.requestSession = () => new Promise((ok, nao) => { window.__recusa = () => nao(new DOMException('The specified session configuration is not supported.', 'NotSupportedError')); }); });
    await h.page.click('#btnVR');
    const le = () => h.play(() => ({ visto: window.__visto('#descVR'), txt: document.getElementById('descVR').textContent }));
    const espera = await le();
    await h.play(async () => { window.__recusa(); await new Promise(r => setTimeout(r, 200)); });
    const recusado = await le();
    // permissão já concedida: o defeito é do navegador, e a tela não culpa a permissão
    await h.play(() => { window.__q = navigator.permissions.query; navigator.permissions.query = async () => ({ state: 'granted' }); });
    await h.page.click('#btnVR');
    await h.play(async () => { window.__recusa(); await new Promise(r => setTimeout(r, 200)); });
    const preso = await le();
    await h.play(() => { navigator.permissions.query = window.__q; navigator.xr.requestSession = window.__xrReal; });
    assert.ok(preso.visto && /Feche o navegador/.test(preso.txt) && !/Libere/.test(preso.txt), `com a permissão concedida, a tela diz: "${preso.txt}"`);
    assert.ok(espera.visto && /PERMITIR/.test(espera.txt), `esperando a permissão, a tela diz: "${espera.txt}"`);
    assert.ok(recusado.visto && /não abriu o VR/.test(recusado.txt), `recusado, a tela diz: "${recusado.txt}"`);
  });

  it('os controles da sala são os do Touch', async () => {
    await h.page.click('#btnMulti');
    await h.play(() => { document.getElementById('brDobraTeclas').open = true; document.getElementById('brDobraTeclas').scrollIntoView(); });
    const r = await h.play(() => ['.brKeysVr', '.brKeysDesk', '.brKeysToque'].map(s => document.querySelector(s).getBoundingClientRect().height > 10));
    assert.deepEqual(r, [true, false, false]);
  });
});
