/* ================================================================
   OS CIVIS E O PROCURADO NO JOGO (solo, no navegador): a FIAÇÃO do game.js.

   O que cada civil e cada robô decide está em test/civis.test.js e
   test/patrulha.test.js, em Node. Aqui é o jogo inteiro: o tiro sai pelo
   `fire()` de verdade (o quadro roda, o gatilho é o do mouse), e se mede o
   que o jogador vê — a cor do traço da cruz, o selo na tela, o placar.

   ÂNCORAS: a vida do civil e o texto/caixa do que está na tela. A cor da
   cruz é a COMPUTADA (getComputedStyle), a mesma régua do reticula-tela.
   REINJEÇÕES: o molde de 7 bits de classe (js/corpos.js) derruba o tiro rente
   ("reading 'elements'"); o civil marcado de combate E fora da exclusão da
   lista da mira avermelha a cruz (um dos dois sozinho não: são duas guardas).
   Portas 29470 e 29471.
   ================================================================ */
'use strict';
/* global K */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');

const PREPARA = () => {
  const { G, MP } = window.QA, P = MP.player, T = MP.THREE, C = G.Civis, el = id => document.getElementById(id);
  for (const e of G.Enemies.list) if (!e.patrulha) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; if (e.group) e.group.visible = false; }
  const traco = el('ch-l'), selo = el('procurado');
  window.K = {
    C, P, T,
    por(x, z) { window.QA.reset(x, z); P.invulnUntil = 1e12; },
    olha(q, alto = 1.15) { MP.camera.position.set(P.pos.x, P.pos.y + 1.62, P.pos.z); MP.camera.lookAt(q.x, q.y + alto, q.z); MP.camera.updateMatrixWorld(true); },
    ate(s, fim, cada) { for (let i = 0; i < s * 60; i++) { if (cada) cada(); G.tick(1 / 60); if (fim && fim()) return i / 60; } return null; },
    vermelha() { const m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(traco).backgroundColor), [r, g, b] = m ? m[1].split(',').map(Number) : [0, 0, 0]; return r > 200 && g < 110 && b < 110; },
    selo() { const r = selo.getBoundingClientRect(); return { aceso: !selo.hidden && r.width * r.height > 0, nivel: selo.dataset.nivel || '', tempo: el('procuradoTempo').textContent }; },
    pontos: () => +el('scoreVal').textContent.replace(/[^\d-]/g, ''),
    feed: () => el('killfeed').textContent,
    /* um civil da conversa da praça, e o jogador a 10 m dele, de onde o olho o vê */
    alvo() {
      const o = new T.Vector3(), q = new T.Vector3();
      for (const c of C.list.filter(c => c.alive && c.L.onde === 'cidade' && c.L.papel === 'conversa')) for (let k = 0; k < 8; k++) {
        const p = c.group.position, x = p.x + Math.sin(k * Math.PI / 4) * 10, z = p.z + Math.cos(k * Math.PI / 4) * 10;
        K.por(x, z);
        if (Math.hypot(P.pos.x - x, P.pos.z - z) > 0.3) continue;            // o corpo foi empurrado: é parede
        o.set(P.pos.x, P.pos.y + 1.62, P.pos.z);
        if (G.Enemies.visada(o, q.copy(p).setY(p.y + 1.2))) return c;
      }
      return null;
    },
    atirar(c, s) {
      G.unlockWeapon(0); G.switchWeapon(0);
      return K.ate(s, () => !c.alive, () => { K.olha(c.group.position); G.mouse.shooting = true; MP.justPressed.add('Mouse0'); });
    },
  };
};

describe('Civis e procurado no jogo solo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 29470, online: false });
    await h.play(() => { window.__MP.renderer.setAnimationLoop(null); });
    await h.play(PREPARA);
  });
  after(async () => { if (h) await h.close(); });

  it('na praça há civis, e a cruz não avermelha sobre quem não é inimigo', async () => {
    const r = await h.play(() => {
      const c = K.alvo(); if (!c) return { semAlvo: true };
      let vermelha = 0; K.ate(1, null, () => { K.olha(c.group.position); if (K.vermelha()) vermelha++; });
      return { civis: K.C.list.filter(o => o.L.atende !== 'bomba').length, vermelha, vivo: c.alive };   // o frentista (js/frentista.js) vem fixo, fora do sorteio
    });
    assert.ok(!r.semAlvo, 'nenhum civil da conversa à vista a 10 m');
    assert.ok(r.civis >= 24 && r.civis <= 30, `${r.civis} civis`);
    assert.equal(r.vermelha, 0, `cruz vermelha em ${r.vermelha} quadros sobre o civil`);
    assert.equal(r.vivo, true);
  });

  it('explosão a uns 18 m: ninguém se machuca, mas quem está perto leva susto e corre', async () => {
    const r = await h.play(() => {
      const { G, MP } = window.QA, c = K.alvo(); if (!c) return { semAlvo: true };
      const p = c.group.position; let onde = null;
      for (let k = 0; k < 16 && !onde; k++) {
        const x = p.x + Math.sin(k * Math.PI / 8) * 18, z = p.z + Math.cos(k * Math.PI / 8) * 18;
        if (K.C.list.every(o => !o.alive || Math.hypot(o.group.position.x - x, o.group.position.z - z) > 11)) onde = { x, z };
      }
      if (!onde) return { semAlvo: true };
      K.ate(0.5); const antes = c.estado, vivos = K.C.list.filter(o => o.alive).length;
      G.Grenades.explode(new K.T.Vector3(onde.x, MP.groundAt(onde.x, onde.z, 999) + 0.3, onde.z));
      const s = K.ate(1.5, () => c.estado === 'FOGE');
      return { antes, estado: c.estado, s, morreram: vivos - K.C.list.filter(o => o.alive).length, procurado: K.selo().aceso };
    });
    assert.ok(!r.semAlvo, 'nenhum ponto livre para a explosão');
    assert.equal(r.antes, 'ROTINA');
    assert.ok(r.s !== null, `1,5 s depois da explosão o civil está em ${r.estado}`);
    assert.equal(r.morreram, 0);
    assert.equal(r.procurado, false, 'ficou procurado sem ferir ninguém');
  });

  it('o tiro do jogador mata o civil e acende o PROCURADO: selo, tempo, placar, a linha do abate e a patrulha em 6 a 8 s', async () => {
    const r = await h.play(() => {
      const { G } = window.QA;
      const c = K.alvo(); if (!c) return { semAlvo: true };
      const pontos = K.pontos(), antes = K.selo(), t = K.atirar(c, 3);
      G.mouse.shooting = false;
      const depois = K.selo(), feed = K.feed();
      const chega = K.ate(9, () => G.Patrulha.vivos >= 2);
      return { antes, t, vivo: c.alive, estado: c.estado, depois, perdeu: pontos - K.pontos(), feed, chega, vivos: G.Patrulha.vivos, erros: G.errors.length };
    });
    assert.ok(!r.semAlvo, 'nenhum civil da conversa à vista a 10 m');
    assert.equal(r.antes.aceso, false, 'o selo aceso antes do crime');
    assert.ok(r.t !== null, 'três segundos de fuzil e o civil de pé');
    assert.equal(r.vivo, false); assert.equal(r.estado, 'MORTO');
    assert.equal(r.depois.aceso, true, 'o selo não acendeu');
    assert.equal(r.depois.nivel, '1');
    assert.match(r.depois.tempo, /^1:(30|29|28)$/);
    assert.equal(r.perdeu, 100);
    assert.match(r.feed, /civil/);
    assert.ok(r.chega !== null && r.chega >= 5.5 && r.chega <= 8.2, `a patrulha chegou em ${r.chega} s`);
    assert.equal(r.erros, 0); assert.deepEqual(h.pageErrors, []);
  });

  it('JOGAR DE NOVO apaga o selo, recolhe a patrulha e devolve os civis', async () => {
    const r = await h.play(async () => {
      const { G } = window.QA;
      K.P.health = 0; K.P.dead = true; await G.restartMatch(); K.ate(0.5);
      return { selo: K.selo(), vivos: G.Patrulha.vivos, mortos: K.C.list.filter(c => !c.alive).length, nivel: G.Procurado.nivel };
    });
    assert.equal(r.selo.aceso, false); assert.equal(r.vivos, 0); assert.equal(r.mortos, 0); assert.equal(r.nivel, 0);
    assert.deepEqual(h.pageErrors, []);
  });
});

describe('No BR não há civil nem procurado', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, bot;
  before(async () => { h = await bootGame({ port: 29471, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300' } }); bot = await startBRMatch(h, { serverPort: h.port, flags: { cidade: false } }); await h.play(PREPARA); });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('cinco segundos na praça: nenhum civil desenhado ou alvejável, nenhum robô, selo apagado', async () => {
    const r = await h.play(() => {
      const { G } = window.QA;
      K.por(-340, 130); K.ate(5);
      return { aVista: K.C.list.filter(c => c.group.visible).length, alvos: K.C.list.filter(c => c.enabled !== false).length, robos: G.Patrulha.vivos, selo: K.selo().aceso, erros: G.errors.length };
    });
    assert.deepEqual(r, { aVista: 0, alvos: 0, robos: 0, selo: false, erros: 0 }); assert.deepEqual(h.pageErrors, []);
  });
});
