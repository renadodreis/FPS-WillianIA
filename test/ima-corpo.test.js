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
const ESCALA = { soldado: 1.5 / 1.8, robo: 1.16 };       // js/enemies.js: o tamanho em que cada um está no jogo
const sorteio = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

describe('o ímã de VR no corpo novo', () => {
  let T, palco, corpo, criarIma;
  before(async () => {
    palco = await criarPalco(); T = palco.THREE;
    corpo = (await importar('corpo.js')).criarCorpo(T);
    criarIma = (await importar('xr/xrima.js')).criarIma;
  });

  function atira(especie, graus, n, { dist = 25, dispersao = DISPERSAO, visivel = () => true } = {}) {
    const c = palco.por(especie, { classe: especie === 'soldado' ? palco.CLASSE.SOLDADO : 0, escala: ESCALA[especie] || 1 }), g = c.group, R = sorteio(7);
    g.position.set(0, 0, -dist);
    const alvo = { alive: true, group: g, corpo: c, hitSpheres: () => c.esferas() };
    const ima = criarIma(T, { corpo, visivel, combate: () => true, listas: () => [[], [alvo]] });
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

  /* QUANTO ERRO SE PERDOA. `HOJE` = % de acerto no boneco ANTIGO, medido na
     página com o jogo inteiro e a mão errando de propósito. Nenhuma espécie nova
     pode ficar abaixo dele em nenhum ângulo; com um cone só para todas (1,6° e
     60 cm) a 12 m e 3° o soldado caía de 90 para 53. E a 3° de longe continua
     errando: é perdão, não mira automática. */
  const HOJE = {
    soldado: { 12: { 1.5: 100, 2: 100, 2.5: 96, 3: 92 }, 25: { 1.5: 92, 2: 89, 2.5: 43, 3: 23 } },
    esqueleto: { 12: { 1.5: 100, 2: 98, 2.5: 98, 3: 87 }, 25: { 1.5: 88, 2: 78, 2.5: 50, 3: 27 } },
    zumbi: { 12: { 1.5: 100, 2: 99, 2.5: 98, 3: 97 }, 25: { 1.5: 95, 2: 87, 2.5: 26, 3: 19 } },
    robo: { 12: { 1.5: 100, 2: 99, 2.5: 99, 3: 100 }, 25: { 1.5: 98, 2: 98, 2.5: 87, 3: 64 } } };
  for (const especie of Object.keys(HOJE))
    it(`${especie}: o boneco novo não perdoa menos que o antigo, nem vira mira automática`, () => {
      const L = [], ruim = [];
      for (const dist of [12, 25]) for (const g of [1.5, 2, 2.5, 3]) {
        const v = atira(especie, g, 300, { dist }).acertou / 3, hoje = HOJE[especie][dist][g], teto = dist === 25 && g === 3 ? (especie === 'robo' ? 90 : 48) : 100;
        L.push(`${g}° a ${dist} m: ${v.toFixed(0)} % (antigo ${hoje})`);
        if (v < hoje || v > teto) ruim.push(L.at(-1));
      }
      console.log('      ' + L.join(' · ')); assert.ok(!ruim.length, ruim.join(' · '));
    });

  /* PROJÉTIL LENTO (o plasma do BR: 120 m/s, 1,5 m/s² de queda). A 200 m a mira certa passa 7 m à frente de quem anda e 2 acima:
     longe do corpo de agora, e em cima do que a bala vai encontrar. O corte de quem está longe da reta (js/corpo.js)
     tirava a ajuda daí para cima. A régua é a bala voando e o alvo andando até um chegar ao outro */
  it('quem antecipa certo um alvo que anda, de longe e com projétil lento, segue ajudado', () => {
    const VEL = 4.2, BALA = 120, QUEDA = 1.5, dt = 1 / 72, linhas = [];
    for (const D of [60, 120, 160, 200, 220]) {
      const c = palco.por('soldado', { classe: palco.CLASSE.SOLDADO, escala: ESCALA.soldado }), g = c.group, alvo = { alive: true, group: g, corpo: c, hitSpheres: () => c.esferas() };
      const ima = criarIma(T, { corpo, visivel: () => true, combate: () => true, listas: () => [[], [alvo]] }), o = new T.Vector3(0, 1.6, 0), d = new T.Vector3();
      const passa = d => { let menor = Infinity; for (let t = 0; t < D / BALA + 0.2; t += 0.001) for (const s of c.esferas()) menor = Math.min(menor, Math.hypot(o.x + d.x * BALA * t - s.c.x - VEL * t, o.y + d.y * BALA * t - 0.5 * QUEDA * t * t - s.c.y, o.z + d.z * BALA * t - s.c.z) - s.r); return menor; };
      g.position.set(-5, 0, D);
      for (let k = 0; k < 90; k++) { g.position.x += VEL * dt; d.copy(g.position).sub(o).setY(-0.5).normalize(); ima.quadro(o, d, dt, 240); }
      const t = D / BALA; c.posadoEm = -1; d.set(g.position.x + VEL * t, 1.0 + 0.5 * QUEDA * t * t, D).sub(o).normalize();
      const lado = new T.Vector3(0, 1, 0).cross(d).normalize(); let e = 0; while (passa(d) < 0.12 && e < 40) { e++; d.addScaledVector(lado, 0.05 / D).normalize(); }   // da mira certa, de lado, até a bala passar a um palmo dele
      const antes = passa(d); ima.puxa(o, d, { olho: o, frente: d.clone(), alcance: 240, bala: BALA, queda: QUEDA });
      linhas.push({ D, frente: +(VEL * t).toFixed(1), antes: +antes.toFixed(2), depois: +passa(d).toFixed(2) }); palco.scene.remove(g);
    }
    console.log('      ' + linhas.map(l => `${l.D} m (mira ${l.frente} m à frente): passava a ${l.antes} m dele, agora a ${l.depois}`).join(' · '));
    assert.ok(linhas.every(l => l.antes > 0.1 && l.antes < 0.2), 'cenário: a bala passa rente, sem tocar');
    assert.deepEqual(linhas.filter(l => l.depois > 0), [], 'a ajuda some de longe');
  });

  it('quem a tela não mostra não puxa nada, em nenhuma espécie', () => {
    for (const especie of Object.keys(HOJE)) {
      const ve = atira(especie, 1.5, 120), cego = atira(especie, 1.5, 120, { visivel: () => false });
      assert.ok(ve.puxou > 40, `${especie}: à vista o ímã quase não agiu (${ve.puxou})`);
      assert.equal(cego.puxou, 0, `${especie}: puxou ${cego.puxou} tiros para quem não se vê`);
    }
  });
});
