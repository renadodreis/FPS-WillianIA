/* ================================================================
   TROCA DE LUZES SEM RECOMPILAR NO MEIO DA PARTIDA.
   A chave do programa WebGL do three carrega a CONTAGEM de luzes da
   cena. Cada vez que ela muda para um valor novo, TODO material visível
   relinka no quadro seguinte. Medido numa partida real (RTX 3050, tier
   baixo): 14–24 programas e 188–288 ms de quadro em cada troca —
   pular da nave (o clarão da arma some com a arma), pôr o pé no chão
   (volta), a cidade cair (+2 ruínas +1 explosão), a explosão apagar.
   Com o cache de vídeo frio, 5,5 a 6,8 s de tela parada no impacto.
   A explosão deixou de mudar a conta (2026-12-25): a luz dela entra no
   lugar da luz da granada: de 46 a 53 programas a menos no celular.

   Partida de verdade, do lobby ao fim da explosão da cidade, COM pixels
   (o harness desliga o render; aqui ele volta). A régua é do three: a
   assinatura de luzes é a que o `projectObject` conta (visível na cena,
   camada da câmera), e o programa novo é `renderer.info.programs`.
   O quadro em que a nave APARECE entrou na conta (2026-12-25): ela nasce na
   sala, fora da cena, e os programas dela ficam prontos ali. Nascendo no
   `matchStart` eram 10 a 14 programas nos primeiros quadros da partida: 0,9 s
   de tela parada no PC e 1,2 s no celular, com o cache de vídeo frio.

   O LOBBY É O DE PRODUÇÃO (2026-12-25). A bancada nasce com `__BR_active`
   ligado, e no jogo ele só liga no `matchStart`: o aquecimento perguntava
   por ele, nunca rodou no lobby de verdade, e este arquivo passou verde o
   tempo todo. Aqui a escrita da bancada é recusada até a partida existir.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { CHROME, bootGame } = require('./helpers/harness');

const PORT = 3704;
const CIDADE_MS = 30000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LOBBY_DE_VERDADE = `(() => { let v = false;
  Object.defineProperty(window, '__BR_active', { configurable: true, get: () => v,
    set(x) { const B = window.__BR_debug; if (!x || (B && B.S && B.S.plan)) v = x; } }); })()`;

describe('Luzes — a contagem muda sem recompilar no meio da partida', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, dono;
  before(async () => {
    h = await bootGame({ port: PORT, autoStart: false, initScripts: [LOBBY_DE_VERDADE],
      extraEnv: { HOST_CODE: 'QA123', COUNTDOWN_S: '1', FLY_TIME: '8', NEXT_IN_S: '300',
        CITY_DESTRUCTION_DELAY_MS: String(CIDADE_MS) } });
  });
  after(async () => { if (dono) dono.close(); if (h) await h.close(); });

  it('o lobby liga tudo o que a partida vai pedir, e o ataque à cidade não liga nada nem sobe textura', async t => {
    await h.page.waitForFunction('window.__BR_debug && window.__MP && window.__MP.socket && window.__MP.socket.connected', { timeout: 90000 });
    assert.equal(await h.play(() => !!window.__BR_active), false, 'cenário: no lobby de verdade a partida ainda não está ativa');
    // pixels de volta: o que se mede aqui é o que a GPU compila para desenhar. E a sala aberta: é onde se espera a partida
    await h.play(() => { delete window.__MP.composer.render; window.__MP_lobby.show(); });
    assert.deepEqual(await h.play(() => { const n = window.__BR_debug.ship; return [!!n, !!(n && n.g.parent)]; }), [true, false], 'a nave tem de nascer na sala, fora da cena');
    const t0 = Date.now(), ids = ['pos0', 'pos4', 'pos2'];
    while (!(await h.play(x => window.__game.prewarm.pronto(x), ids)) && Date.now() - t0 < 90000) await sleep(500);
    /* e o número de programas parou de crescer (o que o menu ainda revisa fora das contagens): tempo fixo
       caía com a máquina carregada, e a régua não é a palavra do próprio aquecimento */
    const programas = () => h.play(() => window.__MP.renderer.info.programs.length);
    for (let n = await programas(), quieto = Date.now(); Date.now() - quieto < 2500 && Date.now() - t0 < 110000; await sleep(250)) {
      const m = await programas(); if (m !== n) { n = m; quieto = Date.now(); }
    }
    const lobby = await h.play(x => ({ pronto: window.__game.prewarm.pronto(x), programas: window.__MP.renderer.info.programs.length }), ids);
    t.diagnostic(`lobby pronto em ${((Date.now() - t0) / 1000).toFixed(1)} s, ${lobby.programas} programas`);
    assert.ok(lobby.pronto, `em 90 s de lobby o aquecimento não terminou (${lobby.programas} programas)`);

    await h.play(() => {
      const MP = window.__MP, r = MP.renderer, scene = MP.scene, cam = MP.camera, GL = WebGL2RenderingContext.prototype;
      const out = window.__amostraLuzes = [], sobe = window.__subidas = [];
      const assinatura = () => {
        const c = [0, 0, 0, 0, 0, 0, 0];
        scene.traverseVisible(o => {
          if (!o.isLight || !o.layers.test(cam.layers)) return;
          if (o.isPointLight) { c[0]++; if (o.castShadow) c[5]++; }
          else if (o.isSpotLight) { c[1]++; if (o.castShadow) c[6]++; }
          else if (o.isDirectionalLight) { c[2]++; if (o.castShadow) c[4]++; }
          else if (o.isHemisphereLight) c[3]++;
        });
        return c.join('/');
      };
      /* textura com IMAGEM: o alvo de desenho que muda de tamanho passa `null` */
      for (const n of ['texImage2D', 'texSubImage2D']) {
        const f = GL[n];
        GL[n] = function (...a) {
          const im = a[a.length - 1], naDica = typeof a[a.length - 2] === 'number' && ArrayBuffer.isView(a[a.length - 2]);
          const lado = im && im.width ? im.width * im.height : im || naDica ? (n === 'texImage2D' ? a[3] * a[4] : a[4] * a[5]) : 0;
          if (lado >= 128 * 128) sobe.push([n, lado, !!MP.state.cinematic]);
          return f.apply(this, a);
        };
      }
      /* quem pediu o programa: sem o nome, a falha só diz quantos */
      const tem = new Set(r.info.programs), ligou = window.__ligou = [];
      const dono = p => { let quem = '(fora da cena)'; scene.traverse(o => { for (const m of [].concat(o.material || [])) { const x = r.properties.get(m).programs; if (x && [...x.values()].includes(p)) quem = `${o.name || o.type} < ${o.parent && (o.parent.name || o.parent.type)}`; } }); return `${p.type} de ${quem}`; };
      (function f() {
        requestAnimationFrame(f);
        const cine = !!MP.state.cinematic;
        for (const p of r.info.programs) if (!tem.has(p)) { tem.add(p); if (cine) ligou.push(dono(p)); }
        const b = scene.getObjectByName('cityBoom'), luz = b && b.children.find(o => o.isLight);
        out.push([assinatura(), r.info.programs.length, window.__BR_debug.S.phase, cine, luz ? luz.intensity : -1]);
      })();
    });
    dono = io(`http://localhost:${h.port}`, { transports: ['websocket'] });
    await new Promise(res => dono.once('init', res));
    dono.emit('hello', { nick: 'Dono' });
    await sleep(300);
    await new Promise((res, rej) => dono.timeout(4000).emit('claimHost', { code: 'QA123' },
      (e, d) => (e || !d || !d.ok ? rej(new Error('claimHost')) : res())));
    dono.emit('requestStart');
    /* o que CHEGA com a partida andando (um GLB que baixou tarde) também tem de estar pronto na hora: uma peça com programa
       só dela, no meio da cidade, entra 14 s antes do ataque */
    const fim = Date.now() + CIDADE_MS + 14000, chega = Date.now() + CIDADE_MS - 14000;
    let chegou = false;
    while (Date.now() < fim) {
      dono.emit('state', { pos: [60, 300, 60], rotY: 0, ship: true });
      if (!chegou && Date.now() > chega) {
        chegou = true;
        await h.play(() => {
          const { THREE, scene, heightAt } = window.__MP, m = new THREE.MeshStandardMaterial({ color: 0x8080ff });
          m.customProgramCacheKey = () => 'qa-chegou-tarde';
          const o = new THREE.Mesh(new THREE.BoxGeometry(12, 60, 12), m);
          o.position.set(-300, heightAt(-300, 90) + 30, 90); o.frustumCulled = false; scene.add(o);
        });
      }
      await sleep(1000);
    }

    const { a, sobe, ligou } = await h.play(() => ({ a: window.__amostraLuzes, sobe: window.__subidas, ligou: window.__ligou }));
    const trocas = [];
    let naveVista = false;
    for (let i = 1; i < a.length; i++) {
      if (a[i][0] === a[i - 1][0]) continue;
      // programas que nasceram na troca: o quadro dela e os 2 seguintes
      const novos = a[Math.min(a.length - 1, i + 2)][1] - a[i - 1][1];
      const daNave = !naveVista && a[i][2] === 'SHIP';
      if (daNave) naveVista = true;
      trocas.push({ de: a[i - 1][0], para: a[i][0], fase: a[i][2], novos, daNave });
    }
    t.diagnostic(trocas.map(x => `${x.de} → ${x.para} (${x.fase}): +${x.novos} programas${x.daNave ? ' [a nave aparece]' : ''}`).join('\n'));
    assert.ok(naveVista, 'cenário: a nave nunca apareceu');
    assert.equal(trocas.find(x => x.daNave).novos, 0, 'programas ligados no quadro em que a partida começa');
    const cine = a.findIndex(x => x[3]), volta = a.length - 1 - [...a].reverse().findIndex(x => x[3]);
    const acesa = a.findIndex(x => x[4] > 3), apagou = acesa + a.slice(acesa).findIndex(x => x[4] < 0);
    assert.ok(cine > 0 && acesa > cine && apagou > acesa && apagou < volta, 'cenário: a cidade não caiu, ou a explosão não acendeu e apagou');
    assert.equal(new Set(a.slice(cine, volta).map(x => x[0])).size, 2, 'a explosão mudou a conta de luzes: só a queda da cidade pode');
    assert.deepEqual(ligou, [], 'programas ligados com a cinemática do ataque andando');
    assert.equal(a[volta][1] - a[cine - 1][1], 0, 'a conta de programas mudou no ataque');
    assert.deepEqual(sobe.filter(x => x[2]), [], 'texturas subindo com a cinemática do ataque andando');
    const soma = trocas.reduce((s, x) => s + x.novos, 0);
    assert.ok(soma <= 6, `${soma} programas compilados no meio da partida por troca de luz`);
  });
});
