/* ================================================================
   QA — A ARMA NA MÃO DE VERDADE (js/xr/xrfirmeza.js e js/xr/xrima.js), em Node.

   O DEFEITO: a mira media 0 m no emulador porque a mão emulada não treme.
   Com o tremor publicado (0,21/0,24° de desvio médio absoluto por eixo, Batmaz
   & Stuerzlinger) e o dedo levantando o controle 0,65° no aperto (Wolf et al.,
   CHI 2020), o tiro saía a ~30 cm do ponto a 25 m.

   As âncoras são externas ao módulo: a mão IDEAL (sem tremor), que só o teste
   conhece, e a cadência de cada arma na tabela do jogo.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

describe('firmeza da arma em VR', () => {
  let T, M, I;
  const FREQ = [4.3, 5.9, 7.4, 9.1, 11.3], GR = Math.PI / 180, DT = 1 / 72;
  before(async () => { T = await import('three'); M = await import('../js/xr/xrfirmeza.js'); I = await import('../js/xr/xrima.js'); });

  let semente = 7;
  const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  /* erro angular médio (graus) entre a arma e a mão ideal no instante do tiro */
  function erroNoTiro({ filtra, duas = false, peso = 1.3, N = 300 }) {
    let soma = 0;
    for (let n = 0; n < N; n++) {
      const f = M.criarFirmeza(T), fase = [0, 1].map(() => FREQ.map(() => sorte() * 6.283));
      const treme = (e, t) => FREQ.reduce((a, hz, i) => a + Math.sin(6.283 * hz * t + fase[e][i]), 0) * Math.sqrt(2 / FREQ.length) * [0.21, 0.24][e] / 0.798;
      const tiro = 1.4 + sorte() * 0.3, q = new T.Quaternion();
      for (let t = 0; t < tiro; t += DT) {
        const dedo = Math.max(0, 1 - (tiro - t) / 0.12);
        q.setFromEuler(new T.Euler((treme(0, t) + dedo * 0.65) * GR, treme(1, t) * GR, 0, 'YXZ'));
        if (filtra) f.passo(q, DT, { duas, peso, gatilho: dedo });
      }
      soma += new T.Vector3(0, 0, -1).applyQuaternion(q).angleTo(new T.Vector3(0, 0, -1)) / GR;
    }
    return soma / N;
  }

  it('com tremor e dedo de gente, o tiro cai a menos de 8 cm do ponto a 25 m', () => {
    const cm = g => Math.tan(g * GR) * 2500;
    const cru = erroNoTiro({ filtra: false }), uma = erroNoTiro({ filtra: true }), duas = erroNoTiro({ filtra: true, duas: true });
    console.log(`      mão crua ${cm(cru).toFixed(1)} cm · firme, uma mão ${cm(uma).toFixed(1)} cm · duas mãos ${cm(duas).toFixed(1)} cm`);
    assert.ok(cm(cru) > 22, 'o tremor do teste é pequeno demais: nada seria exercitado');
    assert.ok(cm(uma) < 8 && cm(duas) < cm(uma) - 0.5, 'a arma não firmou, ou a segunda mão não ajudou');
  });

  it('girando a mão, a arma vem junto: no máximo 2° atrás, e chega quando a mão para', () => {
    for (const p of M.PEGADA) {
      const f = M.criarFirmeza(T), q = new T.Quaternion(), eixo = new T.Vector3(0, 1, 0);
      let pior = 0, fim = 0;
      for (let k = 0; k < 60; k++) {
        q.setFromAxisAngle(eixo, Math.min(k * DT, 0.4) * 100 * GR);
        const mao = q.clone(); f.passo(q, DT, { peso: p.peso });
        pior = Math.max(pior, q.angleTo(mao) / GR); fim = q.angleTo(mao) / GR;
      }
      assert.ok(pior < 2, `peso ${p.peso}: a 100°/s a arma ficou ${pior.toFixed(2)}° atrás da mão`);
      assert.ok(fim < 0.1, `peso ${p.peso}: 0,4 s depois de a mão parar ainda faltam ${fim.toFixed(2)}°`);
    }
    // e a pesada se atrasa MAIS que a leve: é o peso que se sente
    assert.ok(M.PEGADA[3].peso > M.PEGADA[0].peso && M.PEGADA[0].peso > M.PEGADA[5].peso);
  });

  it('o rastreio que volta longe não é alisado: a arma vai direto para a mão', () => {
    const f = M.criarFirmeza(T), q = new T.Quaternion();
    f.passo(q, DT); q.setFromAxisAngle(new T.Vector3(0, 1, 0), 1.2); f.passo(q, DT);
    assert.ok(q.angleTo(new T.Quaternion()) > 1.19);
  });

  it('o coice volta antes do tiro seguinte, em toda arma e na cadência dela', () => {
    const src = fs.readFileSync(path.join(__dirname, '../js/weapons.js'), 'utf8');
    const rpm = [...src.matchAll(/makeWeapon\(\{ name: '[^']+', auto: \w+, rpm: (\d+)/g)].map(m => +m[1]);
    assert.equal(rpm.length, 8);
    rpm.forEach((r, i) => {
      const c = M.criarCoice(), entre = 60 / r;
      let pico = 0, resto = 0, t = 0;
      for (let tiro = 0; tiro < 6; tiro++) {
        resto = Math.max(resto, tiro ? c.k * M.PEGADA[i].sobe : 0);
        c.tiro(i);
        for (; t < entre * (tiro + 1); t += DT) pico = Math.max(pico, c.passo(DT) * M.PEGADA[i].sobe);
      }
      console.log(`      arma ${i}: pico ${pico.toFixed(2)}°, sobra ${resto.toFixed(2)}° no tiro seguinte (${(Math.tan(resto * GR) * 2500).toFixed(0)} cm a 25 m)`);
      assert.ok(resto <= 0.3, `arma ${i}: sobram ${resto.toFixed(2)}° de coice no tiro seguinte`);
      if (i !== 5) assert.ok(pico >= 0.5, `arma ${i}: coice que ninguém vê (${pico.toFixed(2)}°)`);
    });
  });

  describe('o ímã', () => {
    const alvo = (x, r, part = 'body') => ({ alive: true, group: { position: new T.Vector3(x, 0, -25) }, hitSpheres: () => [{ c: new T.Vector3(x, 0, -25), r, part }] });
    const tenta = (a, { visivel = () => true, op = {} } = {}) => {
      const ima = I.criarIma(T, { corpo: null, visivel, combate: () => true, listas: () => [[a]] });
      const o = new T.Vector3(), d = new T.Vector3(0, 0, -1);
      const pego = ima.puxa(o, d, { olho: o, frente: new T.Vector3(0, 0, -1), ...op });
      return { pego: !!pego, passa: new T.Vector3(a.group.position.x, 0, -25).cross(d).length(), d };
    };
    it('raspando a pele (20 cm fora a 25 m) a bala entra; a 1 m, não', () => {
      const perto = tenta(alvo(0.5, 0.3)), longe = tenta(alvo(1.3, 0.3));
      assert.ok(perto.pego && perto.passa < 0.3, `passou a ${perto.passa.toFixed(2)} m do centro`);
      assert.ok(!longe.pego && Math.abs(longe.d.x) < 1e-9, 'puxou um tiro que passava a 1 m do corpo');
    });
    it('quem não aparece na tela não puxa nada', () => {
      const r = tenta(alvo(0.5, 0.3), { visivel: () => false });
      assert.ok(!r.pego && r.d.x === 0);
      const atras = tenta(alvo(0.5, 0.3), { op: { frente: new T.Vector3(1, 0, 0) } });
      assert.ok(!atras.pego, 'puxou para alguém fora da vista');
    });
    it('não dá tiro na cabeça de presente, e não mexe em quem já acertava', () => {
      assert.ok(!tenta(alvo(0.5, 0.3, 'head')).pego);
      const r = tenta(alvo(0.1, 0.3));
      assert.ok(!r.pego && r.d.x === 0);
    });
  });

  it('alvo que só tem posição (sem objeto desenhado) vale o que declara, e o tiro não quebra', async () => {
    const { criarCorpo } = await import('../js/corpo.js');
    const esf = [{ c: new T.Vector3(0, 1, -5), r: 0.4, part: 'body' }];
    const r = criarCorpo(T).naReta({ group: { position: new T.Vector3(0, 0, -5) }, hitSpheres: () => esf }, new T.Vector3(0, 1, 0), new T.Vector3(0, 0, -1), 50);
    assert.equal(r, esf);
  });
});
