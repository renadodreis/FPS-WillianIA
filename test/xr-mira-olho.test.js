/* ================================================================
   QA — MIRAR PELO BOTÃO PÕE A MIRA NUM OLHO, NÃO NO MEIO DO NARIZ.

   O DEFEITO. O botão levava a linha de mira ao centro da cabeça. Ninguém vê
   dali: cada olho via a mira traseira 10,6° fora do ponto de impacto, e quem
   cobria o alvo com a massa da frente errava 0,89 a 1,31 m a 25 m.

   A MEDIDA é a que o jogador faz: do OLHO (a posição de cada câmera da sessão,
   depois do render) passa-se uma reta pela massa da frente DESENHADA; a 25 m,
   quanto ela dista do ponto onde o tiro disparado passa. O outro olho é o
   controle: se os dois dessem zero, a régua não separaria nada.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');
const { instalarMaos } = require('./helpers/maosxr');

const PORT = 27961;

describe('mirar pelo botão cai no olho dominante', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: PORT });
    await h.play(instalarMaos);
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, V = window.__V;
      V.miraDesenhada = () => {
        const g = G.gun, s = G.WeaponRig.activeSight(g); if (!s) return null;
        const c = (g.modelStatus === 'fallback' && s.fb) ? s.fb : s;
        g.group.updateWorldMatrix(true, false);
        return { eye: new T.Vector3(...c.eye).applyMatrix4(g.group.matrixWorld),
          front: new T.Vector3(...c.front).applyMatrix4(g.group.matrixWorld) };
      };
      /* erro em metros a D m, na reta olho→massa, contra a reta do TIRO */
      V.erro = (olho, M, D = 25) => {
        const O = new T.Vector3(...G.origemDoTiro()), d = new T.Vector3(...G.direcaoDoTiro());
        const r = M.front.clone().sub(olho).normalize();
        const P = O.clone().addScaledVector(d, D);
        return P.sub(olho).cross(r).length();
      };
      V.atirar = async () => {
        const g = G.gun, m0 = g.mag; g.reloading = false;
        // a mira e os olhos do quadro que o jogador via ao puxar o gatilho
        const M = V.miraDesenhada(), e = V.olho('esquerdo'), d = V.olho('direito');
        window.__A.botao('right', 'trigger', 1);
        for (let i = 0; i < 80 && g.mag === m0; i++) await V.esp(4);
        window.__A.botao('right', 'trigger', 0);
        if (g.mag === m0) return null;
        return { esquerdo: V.erro(e, M), direito: V.erro(d, M), ipd: e.distanceTo(d) };
      };
      await V.esp(1000);
    });
  });
  after(async () => { if (h) await h.close(); });

  for (const olho of ['direito', 'esquerdo']) {
    it(`olho ${olho}: nas armas com mira, a massa da frente cobre o ponto de impacto a 25 m`, async () => {
      const r = await h.play(async lado => {
        const V = window.__V, G = window.__game, out = [];
        if (G.XRArma.prefs) G.XRArma.prefs.olho = lado;
        for (let i = 0; i < G.arsenal.length; i++) {
          const g = G.arsenal[i]; if (g.melee) continue;
          await V.descanso(); const nome = await V.arma(i);
          window.__A.botao('right', 'squeeze', 1); await V.esp(900);
          const t = await V.atirar();
          window.__A.botao('right', 'squeeze', 0); await V.esp(250);
          out.push({ nome, rocket: !!g.rocket, ...t });
        }
        if (G.XRArma.prefs) G.XRArma.prefs.olho = 'direito';
        return out;
      }, olho);
      const outro = olho === 'direito' ? 'esquerdo' : 'direito';
      for (const t of r) console.log(`      ${t.nome.padEnd(22)} ${olho} ${(t[olho] ?? NaN).toFixed(3)} m · ${outro} ${(t[outro] ?? NaN).toFixed(3)} m`);
      assert.ok(r.length >= 7, `só ${r.length} armas medidas`);
      for (const t of r) {
        assert.ok(t.ipd > 0.055, `${t.nome}: os dois olhos estão a ${t.ipd} m — sem estéreo não há o que medir`);
        /* a bazuca nasce na boca do tubo, paralela à mira: o desvio dela é a altura da alça */
        const teto = t.rocket ? 0.25 : 0.05;
        assert.ok(t[olho] < teto, `${t.nome}: pelo olho ${olho} o tiro passa a ${t[olho].toFixed(2)} m de onde a mira mostra`);
        assert.ok(t[outro] > 0.5, `${t.nome}: o olho ${outro} também deu ${t[outro].toFixed(2)} m — a régua não separa os olhos`);
      }
    });
  }

  it('trazendo a arma ao olho COM A MÃO, a mira engata por inteiro em qualquer dos olhos', async () => {
    /* o desvio era medido do centro da cabeça: com o olho EXATAMENTE na linha
       de mira sobravam 3,2 cm, e o ADS parava em ~0,6 */
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game, T = window.__MP.THREE, out = {};
      await V.descanso(); await V.arma(0);
      for (const lado of ['direito', 'esquerdo']) {
        for (let i = 0; i < 25; i++) {
          const M = V.miraDesenhada(), alvo = V.olho(lado).add(new T.Vector3(0, 0, -0.24).applyQuaternion(G.XR.rig.quaternion));
          V.por('right', V.mundo('right').add(alvo.sub(M.eye).multiplyScalar(0.5))); await V.esp(30);
        }
        await V.esp(500); out[lado] = G.XRArma.ads();
      }
      await V.descanso(); out.longe = G.XRArma.ads();
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.direito > 0.9 && r.esquerdo > 0.9, `com o olho na linha de mira o ADS parou em ${JSON.stringify(r)}`);
    assert.ok(r.longe < 0.05, 'com a arma no quadril o ADS tinha de ser zero');
  });
});
