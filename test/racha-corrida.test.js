/* ================================================================
   A CORRIDA DO RACHA (js/racha.js, o carro em js/transito.js): quem anda no talo ganha e recebe na bolsa, quem passeia perde;
   a ultrapassagem é dita; e quem ultrapassa pela contramão não bate de frente no trânsito.
   ÂNCORA: o corpo dos carros na física e a tela. O convite e a conta pura são de test/racha.test.js.
   REINJEÇÃO: sem o rival no `deFrente` (js/transito.js) e com 110 m fixos no `livreEm` (js/racha.js), tranco de 5 m/s e ele fica para trás.
   Porta 29960.
   ================================================================ */
'use strict';
/* global D */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { prepararRacha, naTelaDe } = require('./helpers/racha-pagina.js');

describe('A corrida do racha', { skip: !CHROME && 'Chrome não encontrado', timeout: 400000 }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29960, online: false, transito: true }); await prepararRacha(h); });
  after(async () => { if (h) await h.close(); });
  const naTela = re => naTelaDe(h)(re);

  it('buzinou, vale: no talo o jogador chega antes, e o prêmio entra na bolsa', async () => {
    const r = await h.play(() => {
      if (!D.por(2600, -1) || !D.chama()) return { nada: D.Ra.fase };
      const valendo = D.buzina(); D.dele = D.Ra.rival; D.para = D.Ra.alvo.tipo;
      const hud = document.getElementById('invRacha').textContent, antes = D.bolsa(), t = D.ate('', 90, 118, 6.4), fim = D.naChegada(); D.solta(); window.QA.tick(20);
      return { valendo, para: D.para, hud, t, fim, antes, depois: D.bolsa(), vit: D.Ra.vitorias, menor: D.menor, batidas: D.batidas };
    });
    assert.ok(!r.nada && r.valendo, JSON.stringify(r));
    assert.match(r.hud, /[12]º · \d+ m/);
    assert.ok(r.t > 15 && r.fim[0] < r.fim[1] && r.fim[0] < 45, `na chegada: ${JSON.stringify(r)}`);
    await naTela(/VOCÊ GANHOU O RACHA/); assert.equal(r.vit, 1);
    assert.ok(r.depois[0] > r.antes[0] && r.depois[1] >= r.antes[1] + 400, `a bolsa: ${JSON.stringify(r)}`);
    assert.equal(r.batidas, 0);
  });

  /* no headset, ao volante, não há placar: a troca de lugar tem de ser dita */
  it('quando um passa o outro, o jogo diz', async () => {
    /* o aviso fica 1,3 s de relógio na tela, e com a máquina cheia a espera chegava depois dele: anota-se cada texto que entra */
    await h.play(() => { const e = document.getElementById('centerMsg'); D.ditos = []; D.olheiro = new MutationObserver(() => D.ditos.push(e.textContent)); D.olheiro.observe(e, { childList: true, characterData: true, subtree: true }); });
    const lidera = quem => h.page.waitForFunction(f => window.D.ditos.find(d => d.includes(f)), { timeout: 15000 }, `${quem} passou à frente`)
      .then(x => x.jsonValue(), async () => `a tela disse ${JSON.stringify(await h.page.evaluate(() => window.D.ditos))}`);
    /* anda a `kmh` até ficar `m` à frente, e pelo menos `n` quadros: entre dois avisos passam 4 s */
    const passa = (kmh, m, n = 0) => h.play((kmh, m, n) => { const v = () => D.Ra.faltam[1] - D.Ra.faltam[0]; for (let i = 0; i < 1500 && (i < n || v() * Math.sign(m) < Math.abs(m)); i++) D.guia(kmh, 6.4); return [v(), D.Ra.faltam[0], D.Ra.fase]; }, kmh, m, n);
    assert.ok(await h.play(() => D.por(2600, -1) && D.chama() && D.buzina()), 'cenário: não valeu');
    /* a volta à frente é posta: quem guia aqui não olha, e ia grudado na traseira do outro até os dois saírem da pista */
    const pula = m => h.play(m => {
      const a = D.E.pontoEm(D.Ra.rival.q.s + D.dir * m), b = D.b, x = a.x - a.tz * D.dir * 1.9, z = a.z + a.tx * D.dir * 1.9, ang = Math.atan2(-a.tz * D.dir, a.tx * D.dir), v = 24;
      b.position.set(x, D.MP.heightAt(x, z) + 0.9, z); b.quaternion.set(0, Math.sin(ang / 2), 0, Math.cos(ang / 2)); b.velocity.set(a.tx * D.dir * v, 0, a.tz * D.dir * v); b.angularVelocity.set(0, 0, 0);
      b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
    }, m);
    const a = await passa(118, 0, 130), b = await passa(45, -5.5, 260), ele = await lidera('Ele'), c = (await pula(20), await passa(118, 5.5, 260)), eu = await lidera('Você'), tudo = JSON.stringify({ a, b, ele, c, eu });
    assert.ok(b[0] <= -5.5 && c[0] >= 5.5 && c[1] > 330 && c[2] === 'corre', `cenário: ${tudo}`);
    assert.equal(ele, 'Ele passou à frente', tudo); assert.equal(eu, 'Você passou à frente', tudo);
    assert.ok(await h.play(() => { const t = D.ate('', 90, 118, 6.4); D.solta(); window.QA.tick(20); return t; }) > 0, 'a corrida não acabou');
  });

  /* ele ultrapassa pela contramão, e o trânsito vem nela: olhando 110 m à frente, a 94 km/h, batia de frente no caminhão, que só
     desviava do jogador. Medido antes do conserto: com o outro a 90 m, tranco de 5 m/s num quadro, parado, e 173 m atrás no fim */
  it('ultrapassando, com um carro do trânsito vindo de frente, ele não bate nem fica para trás', async () => {
    /* nem toda largada o põe na contramão ao lado do jogador: tenta até duas porem */
    let valeu = 0;
    for (const G of [90, 120, 100, 110, 95, 115, 105]) {
      if (valeu === 2) break;
      const r = await h.play(G => {
        if (!D.por(2600, -1) || !D.chama() || !D.buzina()) return { nada: 'a corrida não começou' };
        const v = () => D.Ra.faltam[1] - D.Ra.faltam[0], c = D.Ra.rival, cb = c.v.chassisBody; D.batidas = 0;
        for (let i = 0; i < 400 && !(c.q.lado * c.dir < -1.2 && Math.abs(v()) < 7); i++) D.guia(118, 6.4);
        const ini = [v(), c.q.lado * c.dir]; if (!(ini[1] < -1 && Math.abs(ini[0]) < 12)) { D.Ra.recomecar(); D.solta(); return { G, fora: ini }; }
        let o = D.Tr.rodando.find(x => x !== c);
        for (let i = 0; i < 60 && !o; i++) { D.Tr.nascer(); o = D.Tr.rodando.find(x => x !== c); }
        if (!o) return { nada: 'ninguém nasceu' };
        /* o outro vai para a mão dele, G m à frente do rival, vindo a 12 m/s */
        o.dir = -c.dir; o.posto = 0; o.foi = true; o.passa = 0; o.q.s = c.q.s + c.dir * G; delete o.q.faixa;
        const a = D.E.pontoEm(o.q.s), d = o.dir, x = a.x - a.tz * d * 1.9, z = a.z + a.tx * d * 1.9, ang = Math.atan2(-a.tz * d, a.tx * d), B = o.v.chassisBody;
        B.position.set(x, D.MP.heightAt(x, z) + 0.95, z); B.quaternion.set(0, Math.sin(ang / 2), 0, Math.cos(ang / 2)); B.velocity.set(a.tx * d * 12, 0, a.tz * d * 12); B.angularVelocity.set(0, 0, 0);
        B.previousPosition.copy(B.position); B.interpolatedPosition.copy(B.position); B.previousQuaternion.copy(B.quaternion); B.interpolatedQuaternion.copy(B.quaternion); D.G.Car.wake(o.v);
        let tranco = 0, antes = cb.velocity.length(), n = 0;
        for (; n < 1200 && D.Ra.fase === 'corre' && !(v() < -5.5 && n > 260); n++) { D.guia(45, 6.4); const u = cb.velocity.length(); tranco = Math.max(tranco, antes - u); antes = u; }
        const o2 = { G, ini: ini.map(k => +k.toFixed(1)), quem: o.v.cfg.name, tranco: +tranco.toFixed(1), v: +v().toFixed(1), n }; D.Ra.recomecar(); D.solta(); return o2;
      }, G);
      console.log('      ' + JSON.stringify(r));
      assert.ok(!r.nada, `cenário: ${JSON.stringify(r)}`); if (r.fora) continue;
      valeu++;
      assert.ok(r.tranco < 2, `bateu: ${JSON.stringify(r)}`); assert.ok(r.v <= -5.5, `ficou para trás: ${JSON.stringify(r)}`);
    }
    assert.equal(valeu, 2, 'cenário: ele quase nunca ficou na contramão ao lado do jogador');
  });

  it('passeando, ele chega antes, e nada é pago', async () => {
    const r = await h.play(() => {
      if (!D.por(1000, 1) || !D.chama() || !D.buzina()) return { nada: D.Ra.fase };
      D.dele = D.Ra.rival; D.para = D.Ra.alvo.tipo; const antes = D.bolsa(), v0 = D.Ra.vitorias, t = D.ate('', 140, 62), fim = D.naChegada(); D.solta(); window.QA.tick(20);
      return { t, fim, antes, depois: D.bolsa(), vit: D.Ra.vitorias - v0, hud: document.getElementById('invRacha').hidden, segue: D.Tr.rodando.includes(D.dele), solto: D.dele.racha };
    });
    assert.ok(!r.nada && r.t > 10, JSON.stringify(r));
    assert.ok(r.fim[1] < r.fim[0] && r.fim[0] < 200, `na chegada: ${JSON.stringify(r)}`);
    await naTela(/VOCÊ PERDEU O RACHA/); assert.equal(r.hud, true);
    /* passar rente a ele é manobra e paga a parte (js/manobras.js, até 150 a cada uma): o prêmio do racha é munição, vitória e 400 pontos */
    assert.equal(r.vit, 0, 'contou vitória'); assert.equal(r.depois[0], r.antes[0]); assert.ok(r.depois[1] - r.antes[1] < 400, JSON.stringify(r));
    assert.ok(r.segue && r.solto === null, `o carro dele não voltou a ser trânsito: ${JSON.stringify(r)}`);
  });
});
