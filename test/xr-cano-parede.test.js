/* ================================================================
   QA — O TIRO NÃO ATRAVESSA A PAREDE QUE A BOCA DO CANO ATRAVESSOU.

   O DEFEITO. Em VR nada segura a arma: a 0,5 m de uma parede de 26 cm a boca
   fica do outro lado, e o tiro nascia na boca — quem estava atrás morria.

   Partida BR de verdade, porque os TRÊS caminhos do tiro existem nela: o
   projétil (`__BR_ballistics`), o hitscan (o mesmo fuzil com o gancho
   desligado) e o foguete. Quem mede é um alvo do jogo (`extraTargets`) atrás
   da parede: quanto dano ele levou. E, para cada bloqueio, a outra ponta:
   sem parede, por cima da mureta, pela janela, pela fresta e pela quina o
   mesmo tiro ACERTA.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');
const { instalarMaos } = require('./helpers/maosxr');

const PORT = 27962;

describe('cano na parede: o tiro fica do lado de quem atira', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, bot;
  before(async () => {
    h = await bootEmVR(bootGame, { port: PORT, extraEnv: { COUNTDOWN_S: '1' } });
    bot = await startBRMatch(h, { hostCode: 'QUEDALIVRE', flags: { cidade: false } });
    await h.play(instalarMaos);
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, V = window.__V, W = G.Structures.walls;
      const F = new T.Vector3(), D = new T.Vector3();
      const alvo = { alive: true, enabled: true, combate: true, levou: 0, c: new T.Vector3(), group: { position: new T.Vector3() },
        hitSpheres() { return [{ c: this.c, r: 0.45, part: 'body' }]; }, pos() { return this.c; },
        damage(d) { this.levou += d; return false; } };
      G.extraTargets.push(alvo);
      let minhas = [], boom = null;
      const splash = window.__BR_splash;
      window.__BR_splash = (p, ...r) => { boom = p.clone ? p.clone() : new T.Vector3(p.x, p.y, p.z); return splash(p, ...r); };
      const bal = window.__BR_ballistics;
      const tirar = () => { for (const w of minhas) W.splice(W.indexOf(w), 1); minhas = []; G.Structures.invalidateWallCache(); };
      /* caixas em metros a partir da CABEÇA: x direita, y altura, z para a frente */
      V.parede = caixas => {
        tirar(); const c = V.cabeca();
        for (const [x0, x1, y0, y1, z0, z1] of caixas)
          minhas.push({ x0: c.x + x0, x1: c.x + x1, y0: c.y + y0, y1: c.y + y1, z0: c.z - z1, z1: c.z - z0 });
        W.push(...minhas); G.Structures.invalidateWallCache();
      };
      V.preparar = async () => {
        tirar(); await V.descanso(); G.XR.rig.updateWorldMatrix(true, false);
        for (const g of G.arsenal) { g.spread = g.spreadHip = g.spreadAds = 0; }
      };
      V.tiro = async (via, dist = 3) => {
        const g = G.gun; g.mag = g.magSize; g.reloading = false; await V.quadros(2);
        const m = G.mira(); F.fromArray(m.origem); D.fromArray(m.direcao);
        alvo.c.copy(F).addScaledVector(D, dist); alvo.group.position.copy(alvo.c); alvo.levou = 0; boom = null;
        window.__BR_ballistics = via === 'projetil' ? bal : via === 'hitscan' ? null : bal;
        const c = V.cabeca(), boca = new T.Vector3(...G.canoMundo()), m0 = g.mag;
        window.__A.botao('right', 'trigger', 1);
        for (let i = 0; i < 80 && g.mag === m0; i++) await V.esp(4);
        window.__A.botao('right', 'trigger', 0);
        await V.esp(via === 'foguete' ? 700 : 350);
        window.__BR_ballistics = bal;
        const w = minhas[0], alem = p => (w ? +(w.z1 - p.z).toFixed(2) : null);   // > 0 = passou da face de cá
        /* a reta cabeça → ocular cruza a 1ª caixa? (conta própria, na face de cá) */
        const k = w ? (c.z - w.z1) / (c.z - F.z) : 9, xk = c.x + (F.x - c.x) * k;
        const tapa = !!w && k > 0 && k < 1 && xk > w.x0 && xk < w.x1;
        return { tapa, via, gastou: m0 - g.mag, levou: Math.round(alvo.levou), boca: +(c.z - boca.z).toFixed(2),
          oculoAlem: alem(F), cabecaAlem: alem(c), boomAlem: boom && alem(boom),
          boom: boom && +(c.z - boom.z).toFixed(2) };
      };
      V.tres = async caixas => {
        const out = [];
        for (const via of ['projetil', 'hitscan', 'foguete']) {
          await V.arma(via === 'foguete' ? 3 : 0);
          if (caixas) V.parede(caixas); else V.parede([]);
          out.push(await V.tiro(via, via === 'foguete' ? 9 : 3));
        }
        return out;
      };
      const P = MP.player; P.pos.set(120, G.groundAt(120, 60, 999), 60); P.vel.set(0, 0, 0);
      await V.esp(900);
    });
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  const PAREDE = [[-3, 3, -2, 2, 0.5, 0.76]];
  it('parede de 26 cm a 0,5 m: a boca atravessa, o tiro não — nos três caminhos', async () => {
    const livre = await h.play(async () => { await window.__V.preparar(); return window.__V.tres(null); });
    const r = await h.play(async p => { await window.__V.preparar(); return window.__V.tres(p); }, PAREDE);
    console.log('      sem parede ' + JSON.stringify(livre)); console.log('      com parede ' + JSON.stringify(r));
    for (const t of livre) assert.ok(t.gastou >= 1 && (t.via === 'foguete' ? t.boom > 3 : t.levou > 0), `${t.via}: sem parede o tiro nem chegou ao alvo — nada exercitado`);
    for (const t of r) {
      assert.ok(t.gastou >= 1, `${t.via}: não atirou`);
      assert.ok(t.boca > 0.76, `${t.via}: a boca (${t.boca} m) não passou da parede — nada exercitado`);
      if (t.via === 'foguete') assert.ok(t.boom !== null && t.boom <= 0.52, `o foguete explodiu a ${t.boom} m, do outro lado da parede`);
      else assert.equal(t.levou, 0, `${t.via}: quem estava ATRÁS da parede levou ${t.levou} de dano`);
    }
  });

  it('com o BRAÇO inteiro do outro lado também não', async () => {
    const r = await h.play(async () => {
      const V = window.__V; await V.preparar();
      V.por('right', V.dePe([0.15, -0.20, -0.74])); await V.quadros(4);
      return V.tres([[-3, 3, -2, 2, 0.43, 0.49]]);
    });
    console.log('      ' + JSON.stringify(r));
    for (const t of r) {
      if (t.via !== 'foguete') assert.ok(t.oculoAlem > 0.06, `${t.via}: a mira (${t.oculoAlem} m) não passou da parede — nada exercitado`);
      if (t.via === 'foguete') assert.ok(t.boomAlem !== null && t.boomAlem <= 0.02, `o foguete explodiu ${t.boomAlem} m além da face da parede`);
      else assert.equal(t.levou, 0, `${t.via}: atirou com o braço enfiado na parede (${t.levou})`);
    }
  });

  it('nem com a CABEÇA enfiada na parede: o corpo ficou do lado de cá', async () => {
    const r = await h.play(async () => {
      const V = window.__V, dev = window.__xrEmulado, out = [];
      for (const via of ['projetil', 'hitscan', 'foguete']) {
        await V.preparar(); await V.arma(via === 'foguete' ? 3 : 0);
        V.parede([[-3, 3, -2, 2, 0.45, 0.60]]);
        for (let i = 1; i <= 12; i++) { dev.position.z = -0.85 * i / 12; dev.controllers.right.position.z -= 0.85 / 12; await V.esp(30); }
        await V.quadros(3);
        out.push(await V.tiro(via, via === 'foguete' ? 9 : 3));
      }
      await V.preparar();
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    for (const t of r) {
      assert.ok(t.cabecaAlem > 0.15, `${t.via}: a cabeça (${t.cabecaAlem} m) não passou da parede — nada exercitado`);
      if (t.via === 'foguete') assert.ok(t.boomAlem !== null && t.boomAlem <= 0.02, `o foguete explodiu ${t.boomAlem} m além da face`);
      else assert.equal(t.levou, 0, `${t.via}: atirou do outro lado com a cabeça na parede (${t.levou})`);
    }
  });

  const ABERTOS = {
    /* o topo da mureta passa ENTRE o cano e a linha de mira: a vista está livre */
    'por cima da mureta, com o cano roçando nela': { caixas: [[-3, 3, -2, -0.30, 0.55, 0.81]], mao: [0.12, -0.33, -0.30] },
    'pela janela': { caixas: [[-3, 3, -2, -0.55, 0.45, 0.71], [-3, 3, 0.35, 2, 0.45, 0.71], [-3, -0.4, -2, 2, 0.45, 0.71], [0.6, 3, -2, 2, 0.45, 0.71]], mao: [0.17, -0.30, -0.38] },
    'pela fresta de 30 cm': { caixas: [[-3, 0.02, -2, 2, 0.45, 0.71], [0.32, 3, -2, 2, 0.45, 0.71]], mao: [0.17, -0.30, -0.38] },
    'pela quina, com a cabeça atrás da parede': { caixas: [[-3, 0.20, -2, 2, 0.25, 0.51]], mao: [0.42, -0.25, -0.42] },
    /* a ocular está TAPADA para a cabeça; quem está à vista é a culatra */
    'pela quina, de braço estendido': { caixas: [[-3, 0.28, -2, 2, 0.44, 0.60]], mao: [0.42, -0.25, -0.70], tapada: true },
    'às cegas por cima, com a cabeça abaixo do topo': { caixas: [[-3, 3, -2, 0.12, 0.18, 0.44]], mao: [0.12, 0.22, -0.34] },
  };
  for (const [nome, { caixas, mao, tapada }] of Object.entries(ABERTOS)) {
    it(`${nome}: continua atirando, nos três caminhos`, async () => {
      const r = await h.play(async (c, m) => {
        const V = window.__V; await V.preparar();
        V.por('right', V.dePe(m)); await V.quadros(4);
        return V.tres(c);
      }, caixas, mao);
      console.log('      ' + JSON.stringify(r));
      for (const t of r) {
        if (tapada && t.via !== 'foguete') assert.ok(t.tapa, 'a cabeça via a ocular: a culatra não foi exercitada');
        if (t.via === 'foguete') assert.ok(t.boom > 3, `o foguete explodiu a ${t.boom} m`);
        else assert.ok(t.levou > 0, `${t.via}: o tiro com caminho livre foi barrado`);
      }
    });
  }
});
