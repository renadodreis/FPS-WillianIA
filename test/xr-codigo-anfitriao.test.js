/* ================================================================
   QA — A SALA SEM ANFITRIÃO, USADA DE DENTRO DO HEADSET (IWER).

   Quem entrava em VR sem ter digitado o código na página chegava a uma sala
   sem botão nenhum, que mandava digitar "fora do VR". Aqui a pessoa vira
   anfitriã só com os controles: aponta as teclas, erra, é posta de castigo
   pelo servidor de verdade, espera, acerta e começa a partida.

   O condutor é o jogo: o teste aponta a mão, puxa o gatilho e lê. A âncora de
   "sou o anfitrião" é o `roster` que o SERVIDOR mandou a outro cliente, não o
   painel. `FOTO=<prefixo>` grava o que o headset vê.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const PORT = 27980;
const FOTO = process.env.FOTO;

function instalar() {
  const G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A, dev = window.__xrEmulado;
  const S = window.__S = {
    mao(q, off, alvo) {
      const rig = G.XR.rig, c = dev.controllers[q];
      rig.updateWorldMatrix(true, false); MP.camera.updateWorldMatrix(true, false);
      const p = MP.camera.getWorldPosition(new T.Vector3()).add(new T.Vector3(...off).applyQuaternion(rig.getWorldQuaternion(new T.Quaternion())));
      const d = alvo ? alvo.clone().sub(p).normalize() : new T.Vector3(0, -1, 0);
      const r = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, -1), d).premultiply(rig.getWorldQuaternion(new T.Quaternion()).invert());
      rig.worldToLocal(p); c.position.set(p.x, p.y, p.z); c.quaternion.set(r.x, r.y, r.z, r.w);
    },
    async gatilho() { A.botao('right', 'trigger', 1); await A.espera(110); A.botao('right', 'trigger', 0); await A.espera(130); },
    zonas: () => G.XRUI.social.zonas(),
    /* aponta a zona no mundo, pela matriz do painel, e puxa o gatilho */
    async usar(id) {
      const z = S.zonas().find(x => x.id === id);
      if (!z) throw new Error(`sem ${id} na tela: ${S.zonas().map(x => x.id)}`);
      const p = G.XRUI.painel, g = p.geometry.parameters, c = p.material.map.image;
      p.updateWorldMatrix(true, false);
      const alvo = new T.Vector3(((z.x0 + z.x1) / 2 / c.width - 0.5) * g.width, (0.5 - (z.y0 + z.y1) / 2 / c.height) * g.height, 0).applyMatrix4(p.matrixWorld);
      S.mao('left', [-0.3, -0.7, 0]); S.mao('right', [0.2, -0.35, -0.2], alvo);
      await A.espera(130); await S.gatilho();
    },
    async digitar(txt) { for (const c of txt) await S.usar('tecla:' + c); },
    tela: () => ({ ...G.XRUI.social.estado(), aberto: G.XRUI.aberto, comecou: G.state.started,
      ids: S.zonas().map(z => z.id), notas: S.zonas().filter(z => z.tipo === 'nota').map(z => z.txt), txt: S.zonas().map(z => z.txt).join(' | ') }),
  };
}

describe('a sala sem anfitrião, de dentro do headset', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, bot, roster;
  const tela = () => h.play(() => window.__S.tela());
  const foto = async nome => { if (FOTO) { await h.play(() => window.__A.espera(300)); await h.page.screenshot({ path: `${FOTO}-${nome}.png` }); } };
  before(async () => {
    h = await bootEmVR(bootGame, { port: PORT, emJogo: false, extraEnv: { COUNTDOWN_S: '6', FLY_TIME: '60', CLAIM_COOLDOWN_MS: '12000' } });
    await h.play(instalar);
    await h.page.waitForFunction('window.__MP.socket&&window.__MP.socket.connected&&window.__BR_debug', { timeout: 20000 });
    bot = io('http://localhost:' + h.port, { transports: ['websocket'] });
    bot.on('roster', d => { roster = d; });
    await new Promise(r => bot.once('init', r)); bot.emit('hello', { nick: 'Zeca' });
    await h.play(async () => { window.__game.XRUI.social.selecionar('sala'); await window.__A.espera(500); });
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('a sala diz o que falta e oferece o que dá para fazer agora', async () => {
    const r = await tela(); await foto('sala');
    assert.match(r.txt, /SALA SEM ANFITRIÃO/);
    assert.match(r.txt, /Falta o anfitrião/);
    assert.ok(!/fora do VR/.test(r.txt), 'a sala voltou a mandar tirar o aparelho');
    assert.ok(r.ids.includes('codigo') && r.ids.includes('solo'), `botões da sala: ${r.ids}`);
    assert.ok(!r.ids.includes('comecar'), 'COMEÇAR apareceu para quem não é anfitrião');
  });

  it('nenhum texto nem botão passa por cima do outro, na sala e no teclado', async () => {
    const r = await h.play(async () => {
      const out = [], ver = nome => {
        const z = window.__S.zonas();
        for (let i = 0; i < z.length; i++) for (let j = i + 1; j < z.length; j++) {
          const a = z[i], b = z[j];
          if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1) out.push(`${nome}: ${a.id} × ${b.id}`);
        }
      };
      ver('sala'); await window.__S.usar('codigo'); await window.__S.digitar('A'); ver('teclado');
      await window.__S.usar('apagar'); await window.__S.usar('voltar');
      return out;
    });
    assert.deepEqual(r, []);
  });

  it('código errado diz que é errado; apagar e voltar funcionam', async () => {
    const r = await h.play(async () => {
      const S = window.__S, o = {};
      await S.usar('codigo'); o.vazio = S.tela();
      await S.digitar('ABC'); await S.usar('apagar'); o.dois = S.tela();
      await S.usar('confirmar'); await window.__A.espera(500); o.errado = S.tela();
      return o;
    });
    assert.ok(r.vazio.digitando && !r.vazio.ids.includes('confirmar'), 'CONFIRMAR sem nada digitado é botão morto');
    assert.equal(r.dois.codigo, 'AB');
    assert.match(r.errado.notas[0], /Código errado/);
    await foto('errado');
    await h.play(() => window.__S.usar('voltar'));
    assert.equal((await tela()).digitando, false);
  });

  it('depois de cinco erros o servidor manda esperar: a tela conta, e só depois deixa tentar', async t => {
    const r = await h.play(async () => {
      const S = window.__S, o = { contagem: [] };
      await S.usar('codigo');
      for (let i = 0; i < 5 && !S.tela().espera; i++) { await S.usar('confirmar'); await window.__A.espera(250); }
      o.castigo = S.tela();
      for (let i = 0; i < 4; i++) { o.contagem.push(S.tela().espera); await window.__A.espera(1000); }
      return o;
    });
    await foto('espera');
    t.diagnostic(`contagem: ${r.contagem}`);
    assert.ok(r.castigo.espera > 0, `o servidor não pôs de castigo: ${r.castigo.notas}`);
    assert.match(r.castigo.notas[0], /espere \d+ s/);
    assert.ok(!r.castigo.ids.includes('confirmar'), 'CONFIRMAR durante a espera é recusa certa');
    assert.ok(r.contagem[0] - r.contagem[3] >= 2, `a espera não conta: ${r.contagem}`);
    await h.page.waitForFunction('window.__S.tela().ids.includes("confirmar")', { timeout: 20000 });
  });

  it('o código certo faz de quem está no headset o anfitrião, e a partida começa dali', async () => {
    await h.play(async () => {
      while (window.__S.tela().codigo) await window.__S.usar('apagar');
      await window.__S.digitar('QUEDALIVRE');
    });
    await foto('teclado');
    await h.play(async () => { await window.__S.usar('confirmar'); await window.__A.espera(700); });
    const r = await tela(); await foto('anfitriao');
    const eu = await h.play(() => window.__MP.socket.id);
    assert.equal(roster.hostId, eu, 'o servidor não reconheceu quem está no headset como anfitrião');
    assert.ok(!r.digitando && r.ids.includes('comecar') && !r.ids.includes('codigo'), `depois do código: ${r.ids}`);
    assert.equal(await h.play(() => localStorage.getItem('br_hostcode')), 'QUEDALIVRE', 'a recarga da próxima partida perderia o posto');
    await h.play(async () => { await window.__S.usar('comecar'); await window.__A.espera(700); });
    assert.match((await tela()).txt, /COMEÇA EM \d/);
  });
});

describe('sem o código, a sala não é um beco', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  it('JOGAR SOLO, dali mesmo, começa o jogo e fecha o painel', async () => {
    const h = await bootEmVR(bootGame, { port: PORT + 1, emJogo: false });
    try {
      await h.play(instalar);
      await h.page.waitForFunction('window.__MP.socket&&window.__MP.socket.connected', { timeout: 20000 });
      const r = await h.play(async () => {
        window.__game.XRUI.social.selecionar('sala'); await window.__A.espera(500);
        await window.__S.usar('solo'); await window.__A.espera(500);
        return { comecou: window.__game.state.started, pausado: window.__game.state.paused, aberto: window.__game.XRUI.aberto };
      });
      assert.deepEqual(r, { comecou: true, pausado: false, aberto: false });
    } finally { await h.close(); }
  });
});
