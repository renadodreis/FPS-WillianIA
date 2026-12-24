/* MULTIVIEW (js/xr/multiview.js): um comando desenha os dois olhos, atrás de
   `?multiview=1`. A régua é o próprio three: o MESMO instante desenhado pelos dois
   passes dele, comparado pixel a pixel com o que saiu do comando único. */
'use strict';
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');
const { CAMADAS } = require('./helpers/camadas');

const THREE = path.join(__dirname, '..', 'node_modules', 'three-cliente', 'build', 'three.module.js');
const SEM_EXTENSAO = `(() => { const P = WebGL2RenderingContext.prototype, o = P.getExtension; P.getExtension = function (n) { return /multiview/.test(n) ? null : o.call(this, n); }; })();`;
const LUGARES = { inicio: [0, 4], cidade: [-340, 109], castelo: [-153, -257], canhao: [-90, 380] };

describe('Multiview: o remendo', () => {
  test('casa com o three instalado, e se recusa inteiro se uma âncora sumir', async () => {
    const { remendarThree } = await import('../js/xr/multiview.js');
    const fonte = fs.readFileSync(THREE, 'utf8');
    assert.ok(remendarThree(fonte).length > fonte.length);
    assert.throws(() => remendarThree(fonte.replace('if ( camera.isArrayCamera ) {', 'if ( camera.isArrayCamera2 ) {')), /âncora/);
    assert.throws(() => remendarThree(remendarThree(fonte)), /âncora/, 'aplicado duas vezes tem de recusar');
  });
});

describe('Multiview: sem a extensão, ou sem a chave', () => {
  let h;
  before(async () => { h = await bootEmVR(bootGame, { port: 27811, query: '?multiview=1', initScripts: [CAMADAS, SEM_EXTENSAO] }); }, { timeout: 180000 });
  after(async () => { if (h) await h.close(); });

  test('navegador sem OVR_multiview2 segue em dois passes, sem erro', async () => {
    const r = await h.play(() => { const R = window.__MP.renderer; return { olhos: R.xr.doisOlhos, tipo: window.__camadas.tipo, erro: R.getContext().getError(), calls: R.info.render.calls }; });
    assert.deepStrictEqual({ ...r, calls: r.calls > 100 }, { olhos: false, tipo: 'texture', erro: 0, calls: true });
  });

  test('sem a chave o three servido é o original; com ela, outro endereço, imutável', async () => {
    const pega = async u => { const r = await fetch(`http://127.0.0.1:${h.port}${u}`); return { r, t: await r.text() }; };
    const url = t => t.match(/"three": "([^"]+)"/)[1];
    const [sem, com] = [url((await pega('/')).t), url((await pega('/?multiview=1')).t)];
    assert.strictEqual(sem, '/vendor/three@0.184.0/build/three.module.js');
    assert.match(com, /^\/vendor\/three@0\.184\.0-mv\.[0-9a-f]{10}\/build\/three\.module\.js$/);
    assert.strictEqual((await pega(sem)).t, fs.readFileSync(THREE, 'utf8'));
    const { r } = await pega(com);
    assert.match(r.headers.get('cache-control'), /immutable/);
    const velho = await fetch(`http://127.0.0.1:${h.port}${com.replace(/mv\.\w+/, 'mv.0000000000')}`);
    assert.strictEqual(velho.status, 404);
    assert.match(velho.headers.get('cache-control'), /no-store/);
  });
});

describe('Multiview: a cena real, nos dois olhos', () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 27812, query: '?multiview=1', initScripts: [CAMADAS], extraEnv: { COUNTDOWN_S: '1', FLY_TIME: '45' } });
    if (!await h.play(() => window.__MP.renderer.xr.doisOlhos)) throw new Error('o Chrome daqui não tem OVR_multiview2');
  }, { timeout: 180000 });
  after(async () => { if (h) await h.close(); });

  for (const [nome, lugar] of Object.entries(LUGARES)) {
    test(`${nome}: metade dos comandos, mesma imagem, nenhum envio no meio do passe`, { timeout: 60000 }, async t => {
      const r = await h.play(async ([x, z]) => {
        const G = window.__game, C = window.__camadas;
        G.player.invulnUntil = Infinity; G.player.pos.set(x, G.groundAt(x, z, 999) + 1, z); G.player.vel.set(0, 0, 0);
        await new Promise(ok => setTimeout(ok, 2000));
        C.limpa(); await new Promise(ok => setTimeout(ok, 500));
        const envios = C.envios.length, desenhos = C.desenhos;
        return { envios, desenhos, ...C.comparar() };
      }, lugar);
      t.diagnostic(JSON.stringify(r));
      assert.ok(r.desenhos > 100 && r.olhos.every(o => o.claro > 20), 'cenário vazio');
      assert.ok(r.entreOlhos > 5, `os dois olhos saíram iguais (${r.entreOlhos} %): não há estéreo`);
      assert.strictEqual(r.comandos * 2, r.comandosTres);
      assert.strictEqual(r.envios, 0, 'textura enviada ou alvo trocado no meio do passe: no Quest isso perde a profundidade');
      assert.strictEqual(r.erro, 0);
      for (const [i, o] of r.olhos.entries()) assert.ok(o.fora <= 0.1 && o.media <= 0.1, `olho ${i}: ${o.fora} % dos pixels, média ${o.media}`);
    });
  }

  test('sair e entrar de novo: monitor no caminho do three, sessão nova outra vez em par', { timeout: 60000 }, async () => {
    const r = await h.play(async () => {
      const G = window.__game, R = window.__MP.renderer, ms = n => new Promise(ok => setTimeout(ok, n));
      await G.XR.exit(); await ms(700);
      const fora = { olhos: R.xr.doisOlhos, erro: R.getContext().getError() };
      await G.XR.enter(); await ms(1500);
      return { fora, dentro: { olhos: R.xr.doisOlhos, erro: R.getContext().getError(), iguais: window.__camadas.comparar().olhos.every(o => o.fora <= 0.1) } };
    });
    assert.deepStrictEqual(r, { fora: { olhos: false, erro: 0 }, dentro: { olhos: true, erro: 0, iguais: true } });
  });

  /* Na nave a suíte leu 53 comandos contra 100: quatro peças soltas viraram um lote
     do cenário entre os dois desenhos. Aqui o lote nasce DENTRO das comparações, uma
     vez em cada metade delas (a coleta anda um tanto por desenho). */
  test('lote que se monta no meio da medida não vira diferença entre os dois caminhos', { timeout: 60000 }, async t => {
    const r = await h.play(async () => {
      const G = window.__game, { scene: S, camera, THREE: T } = window.__MP, L = G.LoteCena, C = window.__camadas, voltas = [];
      for (const adianta of [0, 1]) {
        const p = camera.getWorldPosition(new T.Vector3()), f = camera.getWorldDirection(new T.Vector3());
        const pecas = [-1, 0, 1, 2].map(i => { const m = new T.Mesh(new T.BoxGeometry(0.3, 0.3, 0.3), new T.MeshStandardMaterial({ roughness: 0.123 + adianta / 10 }));
          m.position.copy(p).addScaledVector(f, 5); m.position.x += i * 0.5; S.add(m); return m; });
        const noLote = () => L.lotes.some(l => l.partes.some(q => q.o === pecas[0]));
        L.debugLote(false); await window.__A.espera(200); L.debugLote(true);   // a coleta recomeça no próximo desenho
        if (adianta) C.olhos();
        const ruins = [], soltas = !noLote(); let n = 0;
        for (; n < 60 && !noLote(); n++) { const c = C.comparar(); if (c.comandos * 2 !== c.comandosTres) ruins.push([c.comandos, c.comandosTres]); }
        voltas.push({ n, montou: soltas && noLote(), ruins });
        for (const m of pecas) S.remove(m);
      }
      return voltas;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.every(v => v.montou), 'cenário: o lote não nasceu durante as comparações');
    assert.deepStrictEqual(r.flatMap(v => v.ruins), []);
  });

  /* A VINHETA tira a direção de `modelViewMatrix`, que no comando único é a do olho
     esquerdo para os dois: correndo, apanhando e na nave o escuro e o vermelho saíam
     tortos SÓ no olho direito. O cenário só vale com o efeito aceso. */
  const EFEITOS = {
    'correndo (túnel)': async () => { window.__A.stick('left', 0, -1); await window.__A.espera(1200); return window.__game.XR.conforto.tunel; },
    'levando dano (vermelho)': async () => {
      const P = window.__MP.player; window.__A.solta(); await window.__A.espera(1500);
      P.invulnUntil = 0; window.__MP.playerDamage(30, { x: P.pos.x + 10, y: P.pos.y + 1, z: P.pos.z }, { type: 'enemy' });
      await window.__A.espera(60); P.invulnUntil = Infinity; return window.__game.XR.conforto.golpeAtual;
    },
    'na nave (transporte)': async () => {
      const s = window.__MP.socket, B = window.__BR_debug; window.__A.solta();
      await new Promise(r => s.emit('claimHost', { code: 'QUEDALIVRE' }, r)); s.emit('requestStart');
      for (let i = 0; i < 100 && B.S.phase !== 'SHIP'; i++) await window.__A.espera(100);
      await window.__A.espera(2500); return B.S.phase === 'SHIP' ? window.__game.XR.conforto.tunel : -1;
    },
  };
  for (const [nome, preparar] of Object.entries(EFEITOS)) {
    test(`${nome}: o escuro cai no mesmo lugar nos dois olhos`, { timeout: 60000 }, async t => {
      const aceso = await h.play(preparar);
      const r = await h.play(() => window.__camadas.comparar());
      await h.play(() => window.__A.solta());
      t.diagnostic(JSON.stringify({ aceso, ...r }));
      assert.ok(aceso > 0.3, `cenário: o efeito não estava aceso (${aceso})`);
      assert.strictEqual(r.comandos * 2, r.comandosTres);
      for (const [i, o] of r.olhos.entries()) assert.ok(o.fora <= 0.1 && o.media <= 0.1, `olho ${i}: ${o.fora.toFixed(2)} % dos pixels, média ${o.media.toFixed(2)}`);
    });
  }
});
