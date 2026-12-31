/* ================================================================
   O SOM DA BALA É O DO QUE ELA ACERTOU.

   `somImpacto` perguntava só se o ponto caía no CÍRCULO de algum obstáculo e dizia "madeira". Com a malha no lugar do cilindro o
   círculo é o que envolve a peça inteira: pedra e placa soavam como tábua, e o asfalto ao lado do guarda-corpo (6 m de
   barra, 3 m de raio) também. Aqui se atira na coisa e no chão ao lado dela, e se lê o material que o jogo pediu para tocar.
   A âncora é o que a coisa é: a família do obstáculo e, na estrada, a forma da peça (poste de 6 lados; barra e placa, caixas).

   Subida dividida: test/malha-desenhada.test.js (`ctx.h`).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

module.exports = ctx => describe('impacto: o som é o do que a bala acertou', () => {
  let r;
  before(async () => {
    await ctx.h.page.waitForFunction(() => window.__game.barrisQA.length > 0, { timeout: 60000 });   // o barril só existe depois do modelo dele
    r = await ctx.h.play(() => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, S = MP.SFX, era = S.impacto, conta = {}, vistos = new Set();
      let tocou = null; S.impacto = (_, m) => { tocou = m; };
      const olho = MP.player.pos.clone(), soa = p => { tocou = null; MP.somImpacto(p); return tocou; };
      const anota = (que, m) => { const c = conta[que] = conta[que] || {}; c[m] = (c[m] || 0) + 1; };
      const familia = o => (o.sourceId !== 'pista' ? o.sourceId : !o.pecas ? null : o.pecas[0] > 12 ? 'poste' : 'barra ou placa');
      const todos = [];
      for (let x = -480; x <= 480; x += 12) for (let z = -480; z <= 480; z += 12) for (const o of G.obstaclesNear(x, z)) if (!vistos.has(o)) { vistos.add(o); todos.push(o); }
      const d = new T.Vector3(), a = new T.Vector3(), p = new T.Vector3(), quantos = {};
      for (const o of todos) {
        const f = familia(o);
        if (!f || o.bala === false || o.seixo || !['rock', 'tree', 'barrel', 'cactus', 'poste', 'barra ou placa'].includes(f) || (quantos[f] || 0) >= 10) continue;
        const chao = MP.heightAt(o.x, o.z), y = f === 'tree' ? chao + 1.2 : o.malha ? Math.max(chao + 0.35, Math.min((Math.max(o.y0, chao) + o.y1) / 2, chao + 1)) : (chao + o.y1) / 2;
        if (y > o.y1 || y < o.y0) continue;
        window.QA.reset(o.x + 5, o.z + 5); window.QA.tick(2);
        let acertou = 0;
        for (let k = 0; k < 8; k++) {
          const g = k / 8 * Math.PI * 2, longe = o.r + 2;
          a.set(o.x + Math.cos(g) * longe, y, o.z + Math.sin(g) * longe); d.set(-Math.cos(g), 0, -Math.sin(g));
          if (a.y < MP.heightAt(a.x, a.z) + 0.2) continue;
          const t = MP.rayBlockedAt(a, d, longe); if (!(t < longe - 0.01)) continue;
          p.copy(a).addScaledVector(d, t); if (p.y < MP.heightAt(p.x, p.z) + 0.05) continue;   // parou no morro
          anota(f, soa(p)); acertou++;
        }
        /* o chão dentro do círculo dela, mas fora dela: a bala que desce ali acerta o chão */
        for (let k = 0; k < 8 && o.malha; k++) {
          const g = k / 8 * Math.PI * 2 + 0.2; a.set(o.x + Math.cos(g) * o.r * 0.8, 0, o.z + Math.sin(g) * o.r * 0.8); a.y = MP.heightAt(a.x, a.z) + 3; d.set(0, -1, 0);
          const t = MP.rayBlockedAt(a, d, 5); p.copy(a).addScaledVector(d, t);
          if (Math.abs(p.y - MP.heightAt(p.x, p.z)) < 0.02) anota('chão', soa(p));
        }
        if (acertou) quantos[f] = (quantos[f] || 0) + 1;
      }
      /* parede de casa: a tábua da cabana (de fora, no pano do fundo) e a pedra da ruína, atirando nelas */
      for (const s of G.Structures.sites) {
        const cabana = s.type === 'cabana'; if (!cabana && s.type !== 'ruína') continue;
        window.QA.reset(s.x + 9, s.z + 9); window.QA.tick(2);
        for (let k = 0; k < 24; k++) {
          const g = k / 24 * Math.PI * 2; a.set(s.x + Math.cos(g) * 9, 0, s.z + Math.sin(g) * 9); d.set(-Math.cos(g), 0, -Math.sin(g)); a.y = MP.heightAt(s.x, s.z) + 1.7;
          if (a.y < MP.heightAt(a.x, a.z) + 0.2) continue;
          const t = MP.rayBlockedAt(a, d, 9); if (!(t < 8.9)) continue;
          p.copy(a).addScaledVector(d, t); if (p.y < MP.heightAt(p.x, p.z) + 0.6 || G.obstaclesNear(p.x, p.z).some(o => o.sourceId !== 'telhado' && Math.hypot(o.x - p.x, o.z - p.z) < o.r + 0.05)) continue;
          anota(cabana ? 'cabana' : 'ruína', soa(p));
        }
      }
      S.impacto = era; window.QA.reset(olho.x, olho.z); window.QA.tick(2);
      return conta;
    });
    console.log('      ' + JSON.stringify(r));
  });
  const so = (que, m, min) => {
    const c = r[que] || {}, total = Object.values(c).reduce((s, n) => s + n, 0);
    assert.ok(total >= min, `cenário: ${total} tiros em ${que}`); assert.deepEqual(Object.keys(c), [m], `${que}: ${JSON.stringify(c)}`);
  };
  it('pedra soa pedra; tronco, poste e barril, madeira; barra e placa, metal', () => {
    so('rock', 'pedra', 40); so('tree', 'madeira', 20); so('poste', 'madeira', 20); so('barra ou placa', 'metal', 20); so('barrel', 'madeira', 8);
  });
  it('a parede de tábua da cabana soa madeira, e a de pedra da ruína, pedra', () => { so('cabana', 'madeira', 20); so('ruína', 'pedra', 20); });
  it('o chão ao lado delas soa chão', () => {
    const c = r['chão'] || {}; assert.ok(Object.values(c).reduce((s, n) => s + n, 0) >= 60, `cenário: ${JSON.stringify(c)}`);
    assert.ok(!c.madeira && !c.metal, JSON.stringify(c));
  });
});
