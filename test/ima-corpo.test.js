/* ================================================================
   QA — O TIRO QUE O ÍMÃ PEGOU TEM DE ACERTAR O CORPO NOVO (Node puro).

   O DEFEITO. O ímã de VR punha a bala a 65 % do raio da esfera que ela ia
   raspar. Nas esferas grossas do boneco antigo sobravam 10 cm até a borda; nas
   bolas miúdas do corpo desenhado sobram 1 a 2 cm, e a DISPERSÃO da arma, que
   entra depois, jogava a bala para fora. No emulador, a 25 m: 89 de 90 tiros no
   boneco antigo, 95 de 108 no esqueleto novo.

   A MEDIDA. Código de verdade: a pose e as bolas de js/corpos.js, a reta de
   js/corpo.js, o ímã de js/xr/xrima.js e a dispersão do fuzil mirando (game.js).
   O que conta é a reta FINAL bater nas bolas que a bala consulta.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { criarPalco } = require('./helpers/inimigo-node');
const { importar } = require('./helpers/pve-mundo');

const GRAU = Math.PI / 180, DISPERSAO = 0.0022;      // js/weapons.js: spreadAds do fuzil
const sorteio = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

describe('o ímã de VR no corpo novo', () => {
  let T, palco, corpo, criarIma;
  before(async () => {
    palco = await criarPalco(); T = palco.THREE;
    corpo = (await importar('corpo.js')).criarCorpo(T);
    criarIma = (await importar('xr/xrima.js')).criarIma;
  });

  function atira(especie, graus, n, { dist = 25, dispersao = DISPERSAO } = {}) {
    const c = palco.por(especie, { classe: especie === 'soldado' ? palco.CLASSE.SOLDADO : 0 }), g = c.group, R = sorteio(7);
    g.position.set(0, 0, -dist);
    const alvo = { alive: true, group: g, corpo: c, hitSpheres: () => c.esferas() };
    const ima = criarIma(T, { corpo, visivel: () => true, combate: () => true, listas: () => [[], [alvo]] });
    const o = new T.Vector3(0, 1.5, 0), peito = new T.Vector3(0, 1.2, -dist).sub(o).normalize(), frente = new T.Vector3(0, 0, -1), v = new T.Vector3();
    const r = { puxou: 0, acertou: 0, puxouEErrou: 0, raspouEErrou: 0, raspou: 0, cabeca: 0 };
    const bate = d => corpo.naReta(alvo, o, d, 200).some(s => { v.copy(s.c).sub(o); const p = v.dot(d); return v.lengthSq() - p * p <= s.r * s.r; });
    for (let i = 0; i < n; i++) {
      c.posadoEm = -1; Object.assign(c, { t: 1 + i * 0.13, fase: i * 0.4, vel: i % 2 ? 1.2 : 0, amp: i % 2 }); g.rotation.y = i % 4 * 0.6;
      const giro = R() * 2 * Math.PI, d = peito.clone();
      const x = new T.Vector3(1, 0, 0), y = new T.Vector3().crossVectors(x, d).normalize();
      d.addScaledVector(x, Math.cos(giro) * Math.tan(graus * GRAU)).addScaledVector(y, Math.sin(giro) * Math.tan(graus * GRAU)).normalize();
      const antes = bate(d), pegou = ima.puxa(o, d, { olho: o, frente });
      d.add(new T.Vector3(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize().multiplyScalar(dispersao * Math.sqrt(R()))).normalize();
      const ok = bate(d);
      if (ok) r.acertou++;
      if (pegou) { r.puxou++; if (!ok) r.puxouEErrou++; } else if (antes) { r.raspou++; if (!ok) r.raspouEErrou++; }
    }
    palco.scene.remove(g);
    return r;
  }

  for (const especie of ['soldado', 'esqueleto', 'zumbi', 'robo'])
    it(`${especie} a 25 m: quem o ímã pega, a bala acerta`, () => {
      const linhas = [0.3, 0.6, 0.9, 1.2, 1.5, 2.5].map(g => [g, atira(especie, g, 400)]);
      console.log(`      ${especie.padEnd(10)} ` + linhas.map(([g, r]) => `${g}°: ${(r.acertou / 4).toFixed(0)} % (puxou ${r.puxou}, errou ${r.puxouEErrou}; já ia ${r.raspou}, errou ${r.raspouEErrou})`).join(' · '));
      const soma = k => linhas.slice(0, 5).reduce((s, [, r]) => s + r[k], 0);
      assert.ok(soma('puxou') > 200, 'o ímã quase não agiu: nada foi medido');
      assert.ok(soma('puxouEErrou') / soma('puxou') < 0.02, `${soma('puxouEErrou')} de ${soma('puxou')} tiros puxados erraram o corpo`);
      assert.ok(soma('raspouEErrou') / soma('raspou') < 0.02, `${soma('raspouEErrou')} de ${soma('raspou')} tiros que já iam acertar erraram`);
    });

  /* QUANTO ERRO SE PERDOA. Medido na página com o MESMO sorteio, no boneco antigo
     (171744b): a 25 m e 2° de erro, 78 % no esqueleto e 87 % no zumbi; a 12 m e
     3°, 87 % e 97 %. Com o cone contado da pele nova caía para 50, 57, 60 e 62. */
  it('o boneco novo perdoa o que o antigo perdoava, e não vira mira automática', () => {
    const p = (e, g, dist) => atira(e, g, 300, { dist }).acertou / 3, L = [];
    for (const [e, g, dist, min, max] of [['esqueleto', 2, 25, 70, 95], ['zumbi', 2, 25, 75, 95], ['esqueleto', 3, 12, 75, 95], ['zumbi', 3, 12, 78, 97], ['esqueleto', 3, 25, 0, 35], ['zumbi', 3, 25, 0, 38]]) {
      const v = p(e, g, dist); L.push(`${e} ${g}° a ${dist} m: ${v.toFixed(0)} % (de ${min} a ${max})`);
      if (v < min || v > max) L.ruim = true;
    }
    console.log('      ' + L.join(' · ')); assert.ok(!L.ruim, L.join(' · '));
  });
});
