/* ================================================================
   QA — OS MENUS DO HEADSET, USADOS COMO UMA PESSOA USA (IWER).

   O dono: "os menus estão quebrados". Os outros arquivos medem cada peça; aqui
   se percorre o caminho inteiro com os controles e se cobra o que só aparece
   no uso: o gatilho que escolhe e também atira, o painel que fica para trás na
   nave e na queda, a mão que treme, o canhoto, o dedo que já estava no gatilho
   quando se morre, quem se senta, e as telas que só existiam no DOM (contagem,
   quem me matou, espectador, fim de partida).

   A âncora é o que se vê: posição de mundo do painel contra o olho, o pente da
   arma, o texto PINTADO no canvas.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const PORT = 3884, PORT_SALA = 3886;

/* mãos e cabeça de um jogador; `S.usar(id)` aponta para a linha e aperta */
function instalar() {
  const G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A, dev = window.__xrEmulado;
  const v3 = a => new T.Vector3(...a);
  const S = window.__S = {
    est: () => G.XRUI.estado(),
    linha: id => S.est().linhas.find(l => l.id === id),
    olho: () => { MP.camera.updateWorldMatrix(true, false); return MP.camera.getWorldPosition(new T.Vector3()); },
    /* `off` a partir do olho, no yaw da cabeça; `alvo` em mundo */
    mao(q, off, alvo) {
      const rig = G.XR.rig, c = dev.controllers[q];
      rig.updateWorldMatrix(true, false);
      const olho = S.olho();
      const f = new T.Vector3(0, 0, -1).applyQuaternion(MP.camera.getWorldQuaternion(new T.Quaternion()));
      const p = v3(off).applyAxisAngle(new T.Vector3(0, 1, 0), Math.atan2(-f.x, -f.z)).add(olho);
      const d = alvo ? v3(alvo).sub(p).normalize() : f;
      const r = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, -1), d)
        .premultiply(rig.getWorldQuaternion(new T.Quaternion()).invert());
      rig.worldToLocal(p);
      c.position.set(p.x, p.y, p.z); c.quaternion.set(r.x, r.y, r.z, r.w);
    },
    cabeca(yaw, pitch) {
      const q = new T.Quaternion().setFromEuler(new T.Euler(pitch * Math.PI / 180, yaw * Math.PI / 180, 0, 'YXZ'));
      dev.quaternion.set(q.x, q.y, q.z, q.w);
    },
    repouso() { S.mao('right', [0.2, -0.35, -0.3]); S.mao('left', [-0.25, -0.6, -0.1]); },
    /* tempo E quadros: com a máquina cheia um quadro passa de 120 ms, e o aperto inteiro
       cabia entre duas leituras do controle. O clique sumia e a falha parecia do menu. */
    async quadros(ms, n) {
      const sessao = MP.renderer.xr.getSession();
      await A.espera(ms);
      for (let i = 0; i < n; i++) await new Promise(f => sessao.requestAnimationFrame(f));
    },
    async toque(id, q = 'right') { A.botao(q, id, 1); await S.quadros(120, 2); A.botao(q, id, 0); await S.quadros(200, 2); },
    async mira(alvo, q = 'right') { S.mao(q, [q === 'left' ? -0.2 : 0.2, -0.35, -0.25], alvo); await S.quadros(200, 2); },
    async usar(id, onde = 'centro', q = 'right') {
      const l = S.linha(id);
      if (!l) throw new Error(`sem a linha ${id}: ${S.est().linhas.map(x => x.id)}`);
      await S.mira(l[onde], q); await S.toque('trigger', q);
    },
    /* onde o painel está em relação ao olho: distância e desvio do olhar */
    painel() {
      const o = S.olho(), p = v3(S.est().pos).sub(o);
      const f = new T.Vector3(0, 0, -1).applyQuaternion(MP.camera.getWorldQuaternion(new T.Quaternion()));
      return { aberto: G.XRUI.aberto, dist: p.length(), graus: p.angleTo(f) * 180 / Math.PI };
    },
  };
}

describe('menus do headset usados por uma pessoa: solo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: PORT, emJogo: false });
    await h.play(instalar);
    await h.play(async () => { window.__S.repouso(); await window.__A.espera(900); });
  });
  after(async () => { if (h) await h.close(); });

  it('a mão que treme perto da divisa não fica trocando de linha', async t => {
    const trocas = await h.play(async () => {
      const S = window.__S, a = S.linha('andarPerfil').centro, b = S.linha('abrirAjustes').centro;
      const alvo = a.map((v, i) => v + (b[i] - v) * 0.4), r = 0.5 * Math.PI / 180;
      let n = 0, antes = null;
      for (let i = 0; i < 60; i++) {
        S.mao('right', [0.2, -0.35, -0.25],
          [alvo[0] + Math.cos(i * 1.7) * r, alvo[1] + Math.sin(i * 1.3) * r, alvo[2]]);
        await window.__A.espera(33);
        const x = (S.est().item || {}).id || '-';
        if (antes !== null && x !== antes) n++;
        antes = x;
      }
      return n;
    });
    t.diagnostic(`${trocas} trocas de linha em 2 s com ±0,5° de tremor`);
    assert.ok(trocas <= 2, `o realce trocou ${trocas} vezes: não dá para saber o que o gatilho vai escolher`);
  });

  it('a mão esquerda usa o painel com a direita parada em cima dele', async () => {
    const r = await h.play(async () => {
      const S = window.__S, antes = S.linha('andarPerfil').val;
      S.mao('right', [0.2, -0.35, -0.25], S.linha('recentrar').centro);
      await window.__A.espera(200);
      await S.usar('andarPerfil', 'centro', 'left');
      const depois = S.linha('andarPerfil').val, mao = S.est().mao;
      for (let i = 0; i < 6 && S.linha('andarPerfil').val !== antes; i++) await S.usar('andarPerfil', 'centro', 'left');
      return { antes, depois, mao, volta: S.linha('andarPerfil').val };
    });
    assert.notEqual(r.depois, r.antes, 'o canhoto apontou, apertou e nada aconteceu');
    assert.equal(r.mao, 'left');
    assert.equal(r.volta, r.antes);
  });

  it('entre o − e o + não há faixa em que o gatilho não faz nada', async () => {
    const mudos = await h.play(async () => {
      const S = window.__S, l = S.linha('velocidade'), fora = [];
      for (const k of [0, 0.25, 0.45, 0.55, 0.75, 1]) {
        await S.mira(l.menos.map((v, i) => v + (l.mais[i] - v) * k));
        const antes = S.linha('velocidade').val;
        await S.toque('trigger');
        if (S.linha('velocidade').val === antes) fora.push(k);
      }
      return fora;
    });
    assert.deepEqual(mudos, [], 'pontos entre o − (0) e o + (1) em que o clique não mudou o valor');
  });

  it('quem se senta com o painel aberto leva o painel junto', async t => {
    const r = await h.play(async () => {
      const S = window.__S, dev = window.__xrEmulado;
      dev.position.y -= 0.45; await window.__A.espera(1600);
      const p = S.painel();
      dev.position.y += 0.45; await window.__A.espera(1600);
      return p;
    });
    t.diagnostic(`sentado: painel a ${r.dist.toFixed(2)} m, ${r.graus.toFixed(1)}° do olhar`);
    assert.ok(r.graus <= 10, `o painel ficou a ${r.graus.toFixed(1)}° do olhar de quem se sentou`);
  });

  it('o gatilho que escolhe JOGAR SOLO não dispara a arma', async () => {
    const r = await h.play(async () => {
      await window.__S.usar('solo');
      window.__S.repouso(); await window.__A.espera(500);
      const g = window.__game.gun;
      return { comecou: window.__game.state.started, pente: g.mag, cheio: g.magSize };
    });
    assert.equal(r.comecou, true, 'cenário: a partida não começou');
    assert.equal(r.pente, r.cheio, 'a partida começou com um tiro que o jogador não deu');
  });

  it('o painel do pulso só aparece para quem olha para ele, e SEMPRE o devolve', async t => {
    const r = await h.play(async () => {
      const S = window.__S, A = window.__A, G = window.__game;
      const pulso = () => { const e = G.XRHud.estado(); return e.pulso.visivel; };
      const mapa = () => { const e = G.XRHud.estado(); return !!(e.mapa && e.mapa.visivel); };
      const out = {};
      S.cabeca(0, 0); S.repouso(); await A.espera(400);
      out.baixo = pulso();
      S.mao('left', [-0.05, -0.2, -0.35]); await A.espera(400);
      out.naFrente = pulso();                       // a mão subiu, o olhar está no horizonte
      S.cabeca(0, -28); await A.espera(400);
      out.olhando = pulso(); out.mapa = mapa();
      out.arma = G.XRHud.estado().arma.visivel;
      S.cabeca(0, 0); await A.espera(400);
      out.voltou = pulso();
      /* a escolha SEMPRE, feita no painel */
      S.repouso();
      await S.toque('thumbstick'); await S.usar('abrirAjustes');
      out.fabrica = S.linha('pulso').val;
      await S.usar('pulso'); out.escolhido = S.linha('pulso').val;
      out.gravado = JSON.parse(localStorage.getItem('callofai_vr')).pulso;
      await S.toque('thumbstick'); S.repouso(); await A.espera(400);
      out.sempre = pulso();
      await S.toque('thumbstick'); await S.usar('abrirAjustes'); await S.usar('pulso');
      await S.toque('thumbstick'); S.repouso(); await A.espera(300);
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.deepEqual([r.baixo, r.naFrente, r.voltou], [false, false, false], 'o painel do pulso acendeu sem ninguém olhar');
    assert.deepEqual([r.olhando, r.mapa], [true, true], 'olhar para o pulso não mostrou o painel e o mapa');
    assert.deepEqual([r.fabrica, r.escolhido, r.gravado], ['AO OLHAR', 'SEMPRE', 'sempre']);
    assert.equal(r.sempre, true, 'SEMPRE não deixou o painel aceso');
  });

  it('na pausa só existe o painel: nem arma na frente, nem munição, nem dica', async () => {
    const r = await h.play(async () => {
      const S = window.__S, A = window.__A, G = window.__game;
      G.XRHud.mensagem('DICA DE TESTE', 6000, { dica: true });
      await A.espera(300);
      const antes = G.XRHud.estado();
      await S.toque('thumbstick');
      const e = G.XRHud.estado(), arma = window.__MP.weaponRoot.visible;
      await S.toque('thumbstick'); await A.espera(200);
      return { antes: [antes.arma.visivel, antes.aviso.visivel], pausa: [e.arma.visivel, e.aviso.visivel, arma],
        volta: window.__MP.weaponRoot.visible };
    });
    assert.deepEqual(r.antes, [true, true], 'cenário: munição e dica tinham de estar na tela');
    assert.deepEqual(r.pausa, [false, false, false], '[munição, dica, arma] por cima do painel de pausa');
    assert.equal(r.volta, true, 'a arma não voltou ao retomar');
  });

  it('morrer com o dedo no gatilho não escolhe nada, e o botão de menu não some com a tela', async () => {
    const r = await h.play(async () => {
      const S = window.__S, A = window.__A, MP = window.__MP, G = window.__game;
      /* a mão já está apontada para onde o botão da morte vai nascer */
      await S.toque('thumbstick'); const alvo = S.linha('recentrar').centro; await S.toque('thumbstick');
      S.mao('right', [0.2, -0.35, -0.25], alvo);
      A.botao('right', 'trigger', 1); await A.espera(300);
      window.__BR_active = false; window.__MP_active = false;
      MP.player.invulnUntil = 0; MP.playerDamage(9999, null, { type: 'test' });
      const vistos = [];
      /* segura 0,6 s e depois bate o dedo, como quem estava em tiroteio */
      for (let i = 0; i < 12; i++) { await A.espera(50); vistos.push(G.XRUI.aberto ? G.XRUI.modo : '-'); }
      for (let i = 0; i < 4; i++) { A.botao('right', 'trigger', 0); await A.espera(70); A.botao('right', 'trigger', 1); await A.espera(70); vistos.push(G.XRUI.aberto ? G.XRUI.modo : '-'); }
      A.botao('right', 'trigger', 0);
      const morto = MP.player.dead, started = G.state.started;
      await S.toque('thumbstick'); const comBotao = G.XRUI.aberto && G.XRUI.modo;
      await A.espera(500);
      await S.usar('reaparecer');
      return { vistos: [...new Set(vistos)], morto, started, comBotao, vivo: !MP.player.dead };
    });
    assert.deepEqual([r.morto, r.started], [true, true], `o gatilho preso escolheu sozinho: ${r.vistos.join(' → ')}`);
    assert.equal(r.comBotao, 'morte', 'o botão de menu fechou a tela de morte do solo');
    assert.equal(r.vivo, true, 'JOGAR DE NOVO não respondeu depois de soltar o gatilho');
  });

  /* na tela de morte, o "FALTAM 4" que ainda estava no ar tapava a linha MORTE · CONVERSA · PLACAR · SALA */
  it('na pausa e na tela de morte, só o aviso de perigo aparece por cima do painel', async () => {
    const r = await h.play(async () => {
      const S = window.__S, A = window.__A, MP = window.__MP, G = window.__game;
      const ve = async () => { await A.espera(300); const a = G.XRHud.estado().aviso; return [G.XRUI.aberto && G.XRUI.modo, a.visivel ? a.texto : '']; };
      const caso = async (abrir, perigo) => { MP.showBanner('FALTAM 4', 9000); const r = [await ve()]; await abrir(); r.push(await ve()); MP.centerMsg(perigo, 3000); r.push(await ve()); return r; };
      MP.player.invulnUntil = 0;
      const pausa = await caso(() => S.toque('thumbstick'), '⚠ MÍSSEIS SE APROXIMANDO DA CIDADE'); await S.toque('thumbstick'); await A.espera(3200);
      const morte = await caso(() => { MP.playerDamage(9999, null, { type: 'test' }); return A.espera(1500); }, '⚠ GRANADA');
      A.botao('right', 'trigger', 0); await S.usar('reaparecer');
      return { pausa, morte, vivo: !MP.player.dead };
    });
    const [M, D] = ['⚠ MÍSSEIS SE APROXIMANDO DA CIDADE', '⚠ GRANADA'];
    assert.deepEqual(r.pausa, [[false, 'FALTAM 4'], ['pausa', ''], ['pausa', M]]);
    assert.deepEqual(r.morte, [[false, 'FALTAM 4'], ['morte', ''], ['morte', D]]);
    assert.ok(r.vivo);
  });
});

describe('menus do headset usados por uma pessoa: da sala ao fim da partida', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, bots = [];
  const ev = (s, e, ms = 9000) => new Promise((r, j) => { s.once(e, r); setTimeout(() => j(new Error('sem ' + e)), ms).unref(); });
  /* guarda o texto que o painel PINTA: é o que o jogador lê */
  const escuta = `window.__pintado=[];const _ft=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(s){const c=this.canvas;if(c.width===1024&&c.height===768)window.__pintado.push(String(s));
    if(c.width===896)window.__pintado.push('aviso:'+s);return _ft.apply(this,arguments);};`;
  const pintado = () => h.play(() => { const p = window.__pintado; window.__pintado = []; return p; });

  before(async () => {
    h = await bootEmVR(bootGame, { port: PORT_SALA, emJogo: false, initScripts: [escuta],
      extraEnv: { COUNTDOWN_S: '4', FLY_TIME: '600', NEXT_IN_S: '30' } });
    await h.play(instalar);
    await h.page.waitForFunction('window.__MP.socket&&window.__MP.socket.connected&&window.__BR_debug', { timeout: 20000 });
    for (const nick of ['Marreta', 'Zeca']) {
      const b = io('http://localhost:' + h.port, { transports: ['websocket'] });
      await ev(b, 'init'); b.emit('hello', { nick }); bots.push(b);
    }
    await new Promise((r, j) => bots[0].timeout(4000).emit('claimHost', { code: 'QUEDALIVRE' }, (e, d) => (e || !d.ok ? j(new Error('host')) : r())));
    await h.play(async () => { window.__S.repouso(); await window.__A.espera(900); });
  });
  after(async () => { bots.forEach(b => b.close()); if (h) await h.close(); });

  it('na sala a contagem aparece, e ninguém está "morto" antes de nascer', async () => {
    await h.play(() => window.__S.usar('multi'));
    await h.play(async () => { window.__game.XRUI.social.selecionar('placar'); await window.__A.espera(300); });
    const placar = await pintado();
    await h.play(() => window.__game.XRUI.social.selecionar('sala'));
    bots[0].emit('requestStart');
    await h.play(() => window.__A.espera(1500));
    const sala = await pintado();
    assert.ok(placar.some(s => /3 NA SALA/.test(s)), `placar: ${placar.slice(-6)}`);
    assert.ok(!placar.some(s => /†|0 VIVOS/.test(s)), 'a sala mostrou jogadores mortos');
    assert.ok(sala.some(s => /COMEÇA EM \d/.test(s)), `a contagem não chegou ao painel: ${[...new Set(sala)].join(' | ')}`);
  });

  it('na nave e em queda livre a pausa fica na frente do jogador, parada', async t => {
    await h.page.waitForFunction('window.__BR_debug.S.phase==="SHIP"', { timeout: 30000 });
    const r = await h.play(async () => {
      const S = window.__S, A = window.__A, out = {};
      S.repouso(); await A.espera(800);
      await S.toque('thumbstick'); await A.espera(700); out.nave = S.painel();
      await S.toque('thumbstick'); await S.toque('a-button'); await A.espera(1500);
      out.fase = window.__BR_debug.S.phase; const y0 = S.olho().y;
      await S.toque('thumbstick'); await A.espera(700); out.queda = S.painel();
      out.caiu = y0 - S.olho().y;
      await S.toque('thumbstick');
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.fase, 'FALL', 'cenário: o jogador não estava em queda');
    assert.ok(r.caiu > 1, `cenário: caiu só ${r.caiu.toFixed(2)} m com a pausa aberta`);
    for (const onde of ['nave', 'queda']) {
      const p = r[onde];
      assert.ok(p.aberto && p.dist < 1.15 && p.graus < 10, `${onde}: painel a ${p.dist.toFixed(2)} m e ${p.graus.toFixed(1)}° do olhar`);
    }
  });

  it('a morte online diz quem matou e a colocação, e deixa ASSISTIR sem reabrir', async () => {
    /* sem posição não há boneco, e a legenda só diria "aguardando o fim da partida" */
    const chao = await h.play(() => window.__MP.heightAt(60, 60));
    for (const b of bots) b.emit('state', { pos: [60, chao, 60], rotY: 0 });
    await h.play(() => window.__A.espera(500));
    await pintado();
    const r = await h.play(async () => {
      const S = window.__S, A = window.__A, MP = window.__MP, G = window.__game;
      window.__BR_debug.S.phase = 'PLAY'; window.__BR_freeze = false;
      MP.player.pos.set(30, G.groundAt(30, 30, 999) + 0.1, 30); MP.player.vel.set(0, 0, 0); await A.espera(600);
      /* o harness troca a morte por um dublê; aqui a de verdade é o assunto */
      window.__MP_died = window.__QA_originalDied; window.__MP_respawn = window.__QA_originalRespawn;
      MP.player.invulnUntil = 0; MP.playerDamage(9999, null, { type: 'gas' }); await A.espera(1500);
      const ids = S.est().linhas.map(l => l.id), arma = MP.weaponRoot.visible;
      await S.usar('assistir'); await A.espera(300);
      const fechou = !G.XRUI.aberto; await A.espera(1200);
      return { ids, arma, fechou, reabriu: G.XRUI.aberto };
    });
    const txt = await pintado();
    assert.deepEqual(r.ids, ['assistir', 'sair']);
    assert.equal(r.arma, false, 'a arma ficou na frente da tela de morte');
    assert.ok(txt.includes('VOCÊ MORREU') && txt.some(s => /º LUGAR/.test(s)), `a morte não conta o que houve: ${[...new Set(txt)].join(' | ')}`);
    assert.deepEqual([r.fechou, r.reabriu], [true, false], 'ASSISTIR não ficou fora da frente');
    /* o aperto passa a assistir NA HORA: a legenda é pintada já aqui, não 7 s depois */
    assert.ok(txt.some(s => /^aviso:.*ESPECTANDO.*(Marreta|Zeca)/.test(s)), `apertou ASSISTIR e a legenda não veio: ${[...new Set(txt)].join(' | ')}`);
  });

  it('assistindo, o fim da partida chega ao headset', async () => {
    assert.equal(await h.play(() => window.__BR_debug.S.phase), 'SPECT', 'cenário: ninguém estava assistindo');
    bots[1].close();
    await h.play(() => window.__A.espera(3000));
    const r = await h.play(() => ({ modo: window.__game.XRUI.aberto && window.__game.XRUI.modo, fase: window.__BR_debug.S.phase }));
    const fim = await pintado();
    assert.equal(r.fase, 'ENDED', 'cenário: a partida não acabou');
    assert.equal(r.modo, 'fim', 'a partida acabou e o headset não mostrou nada');
    assert.ok(fim.some(s => /Vencedor: Marreta/.test(s)) && fim.some(s => /Próxima partida em \d+ s/.test(s)), [...new Set(fim)].join(' | '));
    await h.play(async () => { await window.__A.espera(300); await window.__S.usar('sair'); await window.__A.espera(400); });
    assert.deepEqual(await h.play(() => [window.__game.XRUI.modo, window.__game.XRUI.aberto, window.__game.state.started]),
      ['menu', true, false], 'VOLTAR AO MENU do fim de partida não chegou ao menu');
  });
});
