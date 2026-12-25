/* ================================================================
   A GUARNIÇÃO DO MORRO NO JOGO (solo, no navegador): a FIAÇÃO do game.js.

   O que cada soldado decide está em test/guarnicao.test.js, em Node. Aqui é o jogo
   inteiro: o carro e o helicóptero de verdade, a tecla do baú, o placar, o banner, o
   botão JOGAR DE NOVO e a partida BR, onde nada disto pode existir.

   ÂNCORAS: o piso DESENHADO debaixo de cada posto (raio nas malhas, não a lista de
   pisos), a vida do veículo, a vida do jogador e o que está escrito na tela.
   Com o dono do morro no jogo (js/chefe.js) ele conta como mais um e cai primeiro: aqui
   se mede a guarnição.
   Portas 29042 e 29043.
   ================================================================ */
'use strict';
/* global K */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');

const PREPARA = () => {
  const { G, MP } = window.QA, P = MP.player, M = G.Morro;
  /* o lugar do contador é do HUD (index.html); sem ele, o teste põe um igual */
  if (!document.getElementById('morroInfo')) { const d = document.createElement('div'); d.id = 'morroInfo'; d.hidden = true; document.body.append(d); }
  const contador = document.getElementById('morroInfo'), texto = id => document.getElementById(id).textContent;
  window.K = {
    M, P, texto, contador, veiculo: tipo => G.Veiculos.itens.find(i => i.tipo === tipo),
    placar: () => (contador.hidden ? '' : contador.textContent), banner: () => (document.getElementById('banner').classList.contains('show') ? texto('banner') : ''),
    por(x, z, y) { window.QA.reset(x, z); if (y !== undefined) { P.pos.set(x, y + 0.02, z); window.QA.tick(2); } },
    usar() { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyE', key: 'e', bubbles: true })); window.QA.tick(2); },
    ate(s, fim) { for (let i = 0; i < s * 60; i++) { G.tick(1 / 60); if (fim(i / 60)) return i / 60; } return null; },
    deNovo() { P.health = 0; P.dead = true; return G.restartMatch(); },
    semChefe() { const C = G.Chefe; for (let i = 0; C && C.e.alive && i < 60; i++) { Object.assign(C.estado, { indo: null, mudou: true, desde: -99 }); C.e.damage(200, C.e.group.position.clone(), new MP.THREE.Vector3(1, 0, 0), false); window.QA.tick(6); } },
    matar(quem) { for (const e of quem) if (e.alive) e.damage(1e4, e.group.position.clone(), new MP.THREE.Vector3(1, 0, 0), false); },
  };
};

describe('Guarnição do morro no jogo solo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 29042, online: false });
    await h.play(async () => { window.__MP.renderer.setAnimationLoop(null); await window.__game.Car.ready; });
    await h.play(PREPARA);
  });
  after(async () => { if (h) await h.close(); });

  it('mais de 32 homens, todos com o pé no que está desenhado, e o contador só existe lá dentro', async t => {
    const r = await h.play(() => {
      const { MP } = window.QA, { M } = K, T = MP.THREE, raio = new T.Raycaster(), malhas = [], baixo = new T.Vector3(0, -1, 0);
      MP.scene.updateMatrixWorld(true);
      MP.scene.traverseVisible(o => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.geometry.isInstancedBufferGeometry) malhas.push(o); });
      const fora = [];
      for (const e of M.tropa) {
        const p = e.group.position; raio.set(new T.Vector3(p.x, p.y + 1.2, p.z), baixo); raio.far = 60;
        const h = raio.intersectObjects(malhas, false)[0], d = h ? h.distance - 1.2 : 99;
        if (Math.abs(d) > 0.12) fora.push(`${e.name}: piso desenhado a ${d.toFixed(2)} m do pé`);
      }
      const out = { n: M.tropa.length, total: M.total, vivos: M.restam, fora };
      K.por(400, -90); window.QA.tick(20); out.longe = K.placar();
      K.por(485, 27.6); window.QA.tick(20); out.dentro = K.placar();
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.n >= 32 && r.vivos === r.total, `${r.vivos} de ${r.total}`); assert.deepEqual(r.fora, []);
    assert.equal(r.longe, ''); assert.match(r.dentro, new RegExp(`MORRO DO VAGALUME · FALTAM ${r.total}`));
  });

  it('chegou perto, o foguete sobe de verdade, o aviso aparece, e a bala fere', async t => {
    const r = await h.play(() => {
      const { G, MP } = window.QA, { M, P } = K, malha = MP.scene.getObjectByName('rojao'), out = {};
      K.deNovo(); K.por(440, 22.5); out.antes = malha.visible; let quem = null, alto = 0;
      out.t = K.ate(14, () => { quem = M.alarme.quem || quem; return malha.visible; }); out.banner = K.banner();
      const m = new MP.THREE.Matrix4();
      K.ate(2, () => { for (let i = 0; i < malha.count; i++) { malha.getMatrixAt(i, m); alto = Math.max(alto, m.elements[13]); } return false; });
      out.sobe = alto - quem.group.position.y; out.cor = Math.max(...malha.instanceColor.array.slice(0, 60));
      K.por(485, 27.6); out.feriu = K.ate(20, () => P.health < 60); K.ate(8, () => false); out.some = !malha.visible; out.erros = G.errors.length;
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.antes, false); assert.ok(r.t !== null, 'em 14 s ninguém soltou o foguete'); assert.match(r.banner, /FOGUETE NO AR/);
    assert.ok(r.sobe > 20, `subiu ${r.sobe.toFixed(0)} m`); assert.ok(r.cor > 1, 'estouro sem brilho'); assert.ok(r.some, 'o foguete não sai da cena');
    assert.ok(r.feriu !== null, 'vinte segundos na praça e ninguém acertou'); assert.equal(r.erros, 0);
  });

  it('carro na boca do morro: a bala come a lataria até pegar fogo, e só então sobra para quem dirige', async t => {
    const r = await h.play(() => {
      const { G, MP } = window.QA, { P } = K; K.deNovo(); G.Veiculos.restaurar();
      const it = K.veiculo('buggy'), v = G.Car.vehicles.find(c => c.cfg.name === 'BUGGY'), b = v.chassisBody, y = MP.groundAt(452, 22.5, 999);
      K.por(449, 22.5); b.position.set(452, y + 1, 22.5); b.quaternion.set(0, 0, 0, 1); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); window.QA.tick(30);
      G.tryToggleCar(); const out = { dirigindo: G.state.driving, cheia: it.vida };
      out.primeira = K.ate(30, () => it.vida < it.vidaMax); const vida = P.health;
      out.fogo = K.ate(60, () => it.estado !== 'inteiro'); out.estado = it.estado; out.perdeu = vida - P.health; out.erros = G.errors.length;
      /* quem saiu dele em chamas não pode ler "ENTRAR" (nem no letreiro do headset); inteiro, lê */
      const convite = () => { window.QA.tick(2); const p = document.getElementById('prompt'), a = G.XRInterage.update({ fontes: [] }).alvo; return [p.style.opacity === '1' ? p.textContent : '', a ? a.txt : '']; };
      if (G.state.driving) G.tryToggleCar(); P.invulnUntil = 1e12; out.emChamas = convite(); G.Veiculos.restaurar(); out.inteiro = convite(); P.invulnUntil = 0; G.XRInterage.exit();
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.dirigindo, 'cenário: não entrou no carro'); assert.doesNotMatch(r.emChamas.join(), /ENTRAR/, 'convida a entrar no carro que vai explodir'); assert.match(r.inteiro[0], /ENTRAR — BUGGY/); assert.match(r.inteiro[1], /ENTRAR — BUGGY/); assert.ok(r.primeira !== null, 'em 30 s nenhuma bala acertou o carro');
    assert.ok(r.fogo !== null, 'parado um minuto na boca do morro e o carro não pega fogo'); assert.equal(r.estado, 'queimando');
    assert.equal(r.perdeu, 0, 'feriu quem dirige com o carro inteiro'); assert.equal(r.erros, 0);
  });

  /* a regra do dono é de quem só passa voando. De quem atira dali eram 14 mortos em 33 s e
     nenhum tiro de volta; a decisão desta rodada: a lataria apanha, e quem pilota nunca
     (test/morro-heli.test.js mede quanto; aqui se mede a fiação: helicóptero, gatilho e tela) */
  it('helicóptero alto passa; baixo, é alarme, e em quem passa ninguém atira; atirou dali, a lataria apanha e quem pilota não', async t => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, { M, P } = K; await new Promise(f => setTimeout(f, 700)); K.deNovo(); G.Veiculos.restaurar();      // a tela de morte do caso anterior vem 0,6 s depois da morte, e limpava o aviso deste
      const g = G.Heli.group.position, x = 470, z = 26, chao = G.heightAt(x, z); g.set(300, MP.groundAt(300, 20, 999) + 0.05, 20); K.por(302, 20);
      const out = { voando: G.Heli.tryEnter() }, it = G.Veiculos.porId('heli'), cheia = it.vida, vida = P.health, seta = document.getElementById('dmgDir'), painel = document.getElementById('speedo');
      out.alto = K.ate(8, () => { g.set(x, chao + 70, z); return M.alarme.ligado; });
      let px = 420; out.baixo = K.ate(8, () => { px += 14 / 60; g.set(px, G.heightAt(px, z) + 28, z); return M.alarme.ligado; });
      K.ate(6, () => { px += 14 / 60; g.set(px, Math.max(G.heightAt(px, z), 40) + 28, z); return false; });
      Object.assign(out, { foguetes: M.alarme.foguetes, passou: cheia - it.vida });
      /* para em cima da rua do meio e aperta o gatilho */
      out.avisos = new Set(); out.seta = 0; let tiros = 0; const tela = () => { out.seta = Math.max(out.seta, +getComputedStyle(seta).opacity); for (const id of ['banner', 'centerMsg']) { const el = document.getElementById(id); if (el && +getComputedStyle(el).opacity > 0.3) out.avisos.add(el.textContent); } };
      out.apanhou = K.ate(14, s => { g.set(490, 62, 25); G.mouse.shooting = s % 1 < 0.5; tiros = Math.max(tiros, G.gun.magSize - G.gun.mag); tela(); return it.vida < cheia; });
      G.mouse.shooting = false;
      /* o aviso dura 3,2 s do relógio de verdade e surge aos poucos: num laço corrido ele nascia e morria sem um quadro na tela */
      for (let i = 0; i < 60; i++) { for (let k = 0; k < 6; k++) { g.set(490, 62, 25); G.tick(1 / 60); } tela(); await new Promise(f => setTimeout(f, 50)); }
      out.painel = painel.textContent;
      Object.assign(out, { tiros, casco: cheia - it.vida, perdeu: vida - P.health, avisos: [...out.avisos], erros: G.errors.length });
      G.Heli.exit(); K.por(300, 20);
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.voando, 'cenário: não embarcou'); assert.equal(r.alto, null, 'alarme com o helicóptero a 70 m do chão'); assert.ok(r.baixo !== null && r.foguetes === 1, 'passou baixo e ninguém avisou');
    assert.equal(r.passou, 0, 'atiraram em quem só passava');
    assert.ok(r.tiros > 0, 'cenário: o gatilho não disparou'); assert.ok(r.apanhou !== null && r.apanhou < 8, `atirou no morro e o helicóptero só apanhou aos ${r.apanhou} s`); assert.ok(r.casco > 60);
    assert.equal(r.perdeu, 0, 'feriu quem pilota'); assert.ok(r.seta > 0.3, 'nenhuma seta de onde veio'); assert.match(r.painel, /HELIC/i); assert.ok(r.avisos.some(a => /ATIRAM NO HELICÓPTERO/.test(a)), r.avisos.join(' | ')); assert.equal(r.erros, 0);
  });

  it('o baú da mansão só abre com o morro dominado; e JOGAR DE NOVO repõe gente, tranca e placar', async t => {
    const r = await h.play(() => {
      const { G } = window.QA, { M } = K, s = G.Structures.chestSpots.find(b => b.trancado), pontos = () => +K.texto('scoreVal').replace(/\D/g, ''), casa = M.tropa.map(e => [e.guarda.x, e.guarda.y, e.guarda.z]), out = { baus: G.Structures.chestSpots.filter(b => b.trancado).length };
      K.deNovo(); K.por(s.x - 1.2, s.z, M.tropa.find(e => e.guarda.papel === 'portao' && e.guarda.y > 50).guarda.y + 3.4);
      const caixa = document.getElementById('prompt');
      out.noAndar = Math.abs(K.P.pos.y - s.y); K.P.invulnUntil = 1e12; window.QA.tick(2); out.travado = [caixa.style.opacity, caixa.textContent]; K.usar(); out.trancado = [s.cheio, K.texto('centerMsg')];
      K.semChefe(); K.matar(M.tropa.slice(1)); window.QA.tick(40); out.falta = [K.placar(), M.dominado]; const antes = pontos(); K.matar(M.tropa); window.QA.tick(40); out.banner = K.banner(); out.ganhou = pontos() - antes; out.placar = K.placar(); out.dominado = M.dominado;
      window.QA.tick(4); out.convite = [caixa.style.opacity, caixa.textContent];
      const { inventory: I, arsenal: A } = G, tinha = A.map(w => w.reserve); K.usar(); out.abriu = !s.cheio; K.ate(3, () => false);
      out.saque = { colete: K.P.armor, kits: I.medkits, granadas: I.nades, bazuca: !A[3].locked, veio: A.slice(0, 4).map((w, i) => w.reserve - tinha[i]), dito: [G.Tela.estado().banner, ...G.Tela.estado().fila].join() };
      out.deNovo = K.deNovo(); window.QA.tick(20);
      Object.assign(out, { vivos: M.restam, foraDoPosto: M.tropa.filter((e, i) => Math.hypot(e.group.position.x - casa[i][0], e.group.position.y - casa[i][1], e.group.position.z - casa[i][2]) > 2.5).length, livre: M.dominado, alarme: M.alarme.ligado, placarDepois: K.placar(), cheio: s.cheio });
      K.por(s.x - 1.2, s.z, s.y); K.P.invulnUntil = 1e12; K.usar(); out.trancouDeNovo = s.cheio; K.P.invulnUntil = 0; out.erros = G.errors.length;
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.baus, 1, 'só o da mansão tranca'); assert.ok(r.noAndar < 0.6, `cenário: o jogador está a ${r.noAndar.toFixed(1)} m do baú`);
    assert.equal(r.trancado[0], true, 'abriu com o morro de pé'); assert.match(r.trancado[1], /trancado/i);
    assert.match(r.falta[0], /FALTAM 1$/); assert.equal(r.falta[1], false); assert.ok(r.dominado); assert.match(r.banner, /MORRO DOMINADO/); assert.ok(r.ganhou >= 2000, `${r.ganhou} pontos no último`); assert.match(r.placar, /DOMINADO/); assert.ok(r.abriu, 'o morro é seu e o baú não abre');
    /* trancado: lê-se quantos faltam, sem tecla, e o que acende o USAR do celular (opacidade 1) não se acende */
    assert.match(r.travado[1], /^BAÚ TRANCADO · FALTAM \d+$/); assert.notEqual(r.travado[0], '1'); assert.match(r.convite[1], /ABRIR BAÚ/); assert.equal(r.convite[0], '1');
    assert.deepEqual([r.saque.colete, r.saque.kits, r.saque.granadas, r.saque.bazuca], [150, 3, 5, true]); assert.ok(r.saque.veio[0] >= 120 && r.saque.veio[1] >= 24 && r.saque.veio[2] >= 32, `munição ${r.saque.veio}`); assert.match(r.saque.dito, /TESOURO DO MORRO.*BAZUCA/);
    assert.ok(r.deNovo); assert.ok(r.vivos >= 32, `${r.vivos} vivos na segunda partida`); assert.equal(r.foraDoPosto, 0); assert.deepEqual([r.livre, r.alarme, r.placarDepois, r.cheio, r.trancouDeNovo], [false, false, '', true, true]);
    assert.equal(r.erros, 0); assert.deepEqual(h.pageErrors, []);
  });
});

describe('No BR a guarnição não existe', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, bot;
  before(async () => { h = await bootGame({ port: 29043, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300' } }); bot = await startBRMatch(h, { serverPort: h.port, flags: { cidade: false } }); await h.play(PREPARA); });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('dez segundos na praça: ninguém de pé, nenhum alarme, nenhum contador, nenhum ferimento e nenhum erro', async () => {
    const r = await h.play(() => {
      const { G } = window.QA, { M, P } = K, vida = P.health; K.por(485, 27.6); K.ate(10, () => false);
      return { aVista: M.tropa.filter(e => e.group.visible).length, alarme: M.alarme.ligado || !!M.alarme.quem, placar: K.placar(), perdeu: vida - P.health, erros: G.errors.length };
    });
    assert.deepEqual(r, { aVista: 0, alarme: false, placar: '', perdeu: 0, erros: 0 }); assert.deepEqual(h.pageErrors, []);
  });
});
