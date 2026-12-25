/* ================================================================
   O RITMO DO TIROTEIO (js/mente.js, js/enemies.js).

   A favela tem mais de trinta soldados, e o dono já tinha dito dos inimigos: "em
   enxames, já está ficando chato". Atirando juntos nunca foram mais que dois; mas a
   vaga de tiro voltava à fila no fim de cada rajada e o próximo atirava na hora.
   Medido parado, com 100 de vida, do primeiro tiro à morte (16 sorteios, 14 a 23 m):
   4,9 s com 32 em volta, e em 240 s nem um intervalo de 8 s sem levar tiro.

   Agora a pausa é da vaga, e o descanso do diretor acontece também com soldado: só
   quem está a menos de 9 m, ou levou tiro, briga fora da vez. Nele alguém atira para
   não acertar, senão a praça inteira de arma apontada parece quebrada.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { praca, resumo } = require('./helpers/tiroteio-node');

const vida = async (N, semente, op) => {
  const P = await praca(N, { semente, ...op }); let soma = 0, n = 0;
  P.passo(90, () => { for (; n < P.golpes.length; n++) soma += P.golpes[n][1]; return soma < 100; });
  return P.t - P.tiros[0];
};
/* intervalos de 8 s ou mais sem dano */
const respiros = P => { const t = [P.tiros[0], ...P.golpes.map(g => g[0]), P.t], v = []; for (let i = 1; i < t.length; i++) if (t[i] - t[i - 1] >= 8) v.push(t[i] - t[i - 1]); return v; };

describe('Ritmo do tiroteio', () => {
  it('parado, com 32 soldados em volta: dá tempo de reagir', async t => {
    const v = []; for (let s = 0; s < 12; s++) v.push(await vida(32, s));
    const r = resumo(v); t.diagnostic(JSON.stringify(r));
    assert.ok(r.med >= 6, `metade das vezes durou menos de ${r.med.toFixed(1)} s (eram 4,9)`);
    assert.ok(r.min >= 3.5, `na pior durou ${r.min.toFixed(1)} s (eram 3,2)`);
  });

  for (const N of [8, 32]) it(`com ${N} em volta a briga respira: em 240 s há intervalo sem dano, e não é silêncio`, async t => {
    const P = await praca(N, { semente: 5 }); let calados = 0, maiorCalado = 0, nT = 0;
    P.passo(240, () => { if (P.tiros.length === nT) maiorCalado = Math.max(maiorCalado, calados += 1 / 60); else { calados = 0; nT = P.tiros.length; } });
    const v = respiros(P); t.diagnostic(JSON.stringify({ respiros: v.map(x => +x.toFixed(0)), maiorCalado, golpes: P.golpes.length, tiros: P.tiros.length }));
    assert.ok(P.golpes.length > 60, `pré-condição: o jogador apanha (${P.golpes.length} acertos)`);
    assert.ok(v.length >= 1, 'nenhum respiro em 240 s');
    assert.ok(Math.max(...v) <= 32, `um respiro de ${Math.max(...v).toFixed(0)} s é inimigo desligado`);
    assert.ok(maiorCalado <= 9, `${maiorCalado.toFixed(1)} s sem um tiro, com ${N} soldados de arma apontada`);
  });

  it('o tiro de contenção passa perto e não fere', async () => {
    let n = 0, menor = 9, maior = 0;
    for (let s = 0; s < 3; s++) {
      const P = await praca(12, { semente: s }); let k = 0;
      P.passo(120, () => {
        const antes = P.golpes.length;
        for (; k < P.tracos.length; k++) {
          const T = P.tracos[k], quem = P.E.list.find(e => e.contem && e.burstLeft >= 0 && Math.hypot(e.group.position.x - T.a.x, e.group.position.z - T.a.z) < 0.2);
          if (!quem || !P.D.calmo) continue;
          // quanto a reta passa do eixo do corpo, no plano
          const dx = T.b.x - T.a.x, dz = T.b.z - T.a.z, L = Math.hypot(dx, dz), fora = Math.abs((P.player.pos.x - T.a.x) * dz - (P.player.pos.z - T.a.z) * dx) / L;
          n++; menor = Math.min(menor, fora); maior = Math.max(maior, fora);
          assert.equal(P.golpes.length, antes);
        }
      });
    }
    assert.ok(n >= 30, `pré-condição: ${n} tiros de contenção`);
    assert.ok(menor > 0.7, `um passou a ${menor.toFixed(2)} m do corpo: parece acerto que não contou`);
    assert.ok(maior < 3, `passou a ${maior.toFixed(1)} m: não assusta ninguém`);
  });

  it('um guarda sozinho continua perigoso: a 12 m, fere em menos de 1 s do primeiro tiro', async t => {
    const v = [], em6 = [];
    for (let s = 0; s < 12; s++) { const P = await praca(1, { semente: s, raio: [12, 12] }); P.passo(P.tiros.length ? 0 : 6.6); v.push(P.golpes[0][0] - P.tiros[0]); em6.push(P.golpes.reduce((q, g) => q + g[1], 0)); }
    t.diagnostic(JSON.stringify({ primeiro: resumo(v), em6: resumo(em6) }));
    assert.ok(resumo(v).med <= 1, `primeiro dano ${resumo(v).med.toFixed(2)} s depois do primeiro tiro`);
    assert.ok(resumo(em6).med >= 40, `${resumo(em6).med} de dano em 6 s`);
  });

  it('levou tiro, responde: o atingido briga mesmo no descanso', async () => {
    const P = await praca(8, { semente: 2 });
    P.passo(240, () => P.D.fase !== 'DESCANSO');
    assert.equal(P.D.fase, 'DESCANSO', 'pré-condição: chegou ao descanso');
    const e = P.E.list.find(x => x.alive && !x.heavy && x.group.position.distanceTo(P.player.pos) > 10), n = P.golpes.length;
    e.damage(10, e.group.position, { x: 0, y: 0, z: 1 }, false);
    P.passo(6, () => { if (!P.D.temVaga(e)) return true; return P.golpes.length === n; });
    assert.ok(P.golpes.length > n, 'quem levou tiro ficou esperando a vez');
  });
});
