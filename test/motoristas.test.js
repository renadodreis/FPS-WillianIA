/* ================================================================
   O MOTORISTA QUE REAGE (js/motoristas.js, js/confronto.js), em Node.

   A regra pura com milhares de sorteios, e o motorista ARMADO com o soldado de
   verdade (js/enemies.js + a mente de js/confronto.js) no relevo e nas paredes de
   verdade (test/helpers/confronto-node.js): centenas de encontros semeados em
   seguida, com o jogador que fica, que vai embora, que atira e que mata quem se
   rendeu. ÂNCORAS: o relógio do teste, a vida do jogador (cada golpe tem hora) e a
   distância medida do motorista ao carro dele — nunca a fase que o módulo diz.
   REINJEÇÕES (cada uma derruba o caso dela): sem o portão (`podeArmar` sempre
   verdadeiro), dois seguidos e sem intervalo; sem AVISA (BRIGA na descida), tiro
   antes do grito; `o.alvo = player.pos` na briga, ele persegue; sem o `LARGA_M`, atira
   em quem foi embora; rendido ainda com `o.mira`, atira de mãos ao alto; `procurado`
   acionado em toda morte, matar em defesa vira crime; GRADE ignorada (peso 0), atira
   com a vez tomada. Porta nenhuma.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { palcoDoConfronto } = require('./helpers/confronto-node');
const { cabeNoPainel } = require('./helpers/morro-node');

let R, MT;
before(async () => { R = await import('../js/motoristas.js'); MT = await import('../js/mente.js'); });

describe('a regra do motorista (js/motoristas.js)', () => {
  it('quem desce armado: perto de um em quatro, mais de quem foi batido ou furado, menos com a arma na cara, nunca de quem só foi ultrapassado', () => {
    const s = MT.sorteador(0xFACE), N = 4000, conta = {};
    for (const m of [...R.MOTIVOS, 'ultrapassado', null]) {
      const c = conta[m] = { foge: 0, rende: 0, xinga: 0, arma: 0, nada: 0 };
      for (let i = 0; i < N; i++) { const r = R.reacaoDe(R.perfilDe(s), m, s); c[r || 'nada']++; }
    }
    const k = (m, r) => conta[m][r] / N;
    console.log('      ' + JSON.stringify(Object.fromEntries(Object.entries(conta).map(([m, c]) => [m, Object.fromEntries(Object.entries(c).map(([r, n]) => [r, +(n / N).toFixed(3)]))]))));
    assert.ok(k('fechado', 'arma') > 0.2 && k('fechado', 'arma') < 0.3, `fechado: ${k('fechado', 'arma')}`);
    for (const m of ['batida', 'pneu', 'motor', 'vidro']) assert.ok(k(m, 'arma') > k('fechado', 'arma') + 0.08 && k(m, 'arma') < 0.5, `${m}: ${k(m, 'arma')}`);
    assert.ok(k('apontado', 'arma') < 0.15 && k('apontado', 'rende') > 0.5, `apontado: ${JSON.stringify(conta.apontado)}`);
    assert.equal(conta.ultrapassado.nada, N, 'ultrapassar não é motivo de descer');
    assert.equal(conta.null.foge, N, 'capotou, afogou, pegou fogo: desce e corre, como sempre');
    /* a maioria foge ou se rende, e todo motivo tem gente que xinga */
    let fr = 0, tudo = 0; for (const m of R.MOTIVOS) { fr += conta[m].foge + conta[m].rende; tudo += N; assert.ok(conta[m].xinga > 0, m); }
    assert.ok(fr / tudo > 0.5, `fogem ou se rendem ${(fr / tudo).toFixed(3)}`);
    /* o portão fechado: quem queria a arma xinga (ou foge, se é medroso), e ninguém desce armado */
    for (let i = 0; i < N; i++) assert.notEqual(R.reacaoDe(R.perfilDe(s), 'batida', s, false), 'arma');
  });

  it('onde o tiro pega: pneu, vidro, motor e lataria, na forma de cada carro', () => {
    const rodas = [[1.1, -0.35, 0.62, 0.33], [1.1, -0.35, -0.62, 0.33], [-1.2, -0.35, 0.62, 0.33], [-1.2, -0.35, -0.62, 0.33]], F = R.FORMA.esportivo;
    const z = (x, y, q) => R.zonaDoTiro(x, y, q, rodas, F).zona;
    assert.equal(z(1.1, -0.35, 0.75), 'pneu'); assert.equal(R.zonaDoTiro(-1.2, -0.2, -0.7, rodas, F).roda, 3);
    assert.equal(z(0, 0.4, 0.5), 'vidro'); assert.equal(z(1.5, 0, 0.2), 'motor'); assert.equal(z(-1.6, 0, 0.3), 'lataria'); assert.equal(z(0, -0.1, 0.74), 'lataria');
    /* o caminhão: pontos no vidro DESENHADO (o PaletteMaterial002 do modelo, no referencial do chassi): para-brisa, lateral, teto e a
       janela da carroceria; a carroceria em volta dela é lataria, e o capô é motor. Em cima do capô, a 1,5 m, não há desenho */
    const T = R.FORMA.caminhao, zt = (x, y, q) => R.zonaDoTiro(x, y, q, [], T).zona;
    for (const p of [[0.95, 0.87, -0.15], [0.82, 1.18, 0.19], [0.38, 0.87, -0.57], [0.25, 1.19, 0.52], [1.03, 0.62, -0.69], [0.41, 1.93, 0.17], [0.07, 1.81, -0.64], [-1.57, 1.59, -0.64], [-1.51, 1.44, 0.64]]) assert.equal(zt(...p), 'vidro', `vidro em ${p}`);
    assert.equal(zt(-1.0, 1.5, 0.6), 'lataria'); assert.equal(zt(-1.55, 1.0, 0.64), 'lataria'); assert.equal(zt(2.3, 0.4, 0), 'motor'); assert.equal(zt(1.6, 0.6, 0), 'motor'); assert.notEqual(zt(1.6, 1.5, 0.3), 'vidro');
  });

  it('o portão: um por vez, e o intervalo conta do fim', () => {
    const g = R.criarPortao(90);
    assert.ok(g.abrir(0)); assert.ok(!g.abrir(1) && !g.pode(1), 'dois juntos');
    g.fechar(30); assert.ok(!g.pode(119) && !g.abrir(119), 'antes do intervalo'); assert.ok(g.pode(120) && g.abrir(120));
  });
});

describe('o motorista armado, com o soldado de verdade (Node)', { timeout: 240000 }, () => {
  /* ENCONTROS SEMEADOS: a cada 4 a 25 s de jogo outro motorista é parado (motivo e jeito sorteados). Quando um desce
     armado, o jogador faz uma das quatro coisas, e a próxima vez que se arma só vem depois do intervalo */
  it('centenas de encontros: nunca dois confrontos, sempre termina, grita antes de atirar, não persegue nem atira em quem foi embora, rendido não atira', async () => {
    const P = await palcoDoConfronto({ semente: 3 }), s = MT.sorteador(0x5EED), K = P.K, e = K.e, C = (await import('../js/confronto.js')).CONFRONTO;
    assert.equal(P.E.list.length, 1, 'a reserva é um soldado só');
    const JEITOS = ['fica', 'sai', 'atira', 'executa'], log = { encontros: 0, armados: 0, recusas: 0, porJeito: {}, fim: {}, maisLongo: 0, primeiroTiro: Infinity, longeDoCarro: 0, golpeLonge: 0, golpeRendido: 0, crimesEsperados: 0, reacoes: {} };
    let prox = 2, conf = null, fimEm = -Infinity;
    const L = P.L, aoLado = () => P.por(L.x - 13 + s(-2, 2), L.z + s(-4, 4));
    aoLado();
    P.passo(3 * 3600, (t, dt) => {
      /* um motorista parado */
      if (t >= prox) {
        prox = t + s(4, 25);
        const guardado = K.fase === 'GUARDADO', motivo = R.MOTIVOS[Math.floor(s(R.MOTIVOS.length))];
        if (!conf) aoLado();
        const r = K.descer(L.x, L.y, L.z - 1.9, P.player.pos.x, P.player.pos.z, P.v, motivo, {}), u = K.estado.ultima;
        log.encontros++; log.reacoes[u.reacao] = (log.reacoes[u.reacao] || 0) + 1;
        if (r === e) {
          assert.ok(guardado && !conf, `dois confrontos juntos em ${t.toFixed(1)} s`);
          assert.ok(t - fimEm >= C.INTERVALO_S || (t - fimEm >= 90), `armado ${(t - fimEm).toFixed(1)} s depois do último`);
          conf = { t0: t, jeito: JEITOS[log.armados % 4], golpes: P.golpes.length, rendeu: false, crimes: P.crimes, tiroEm: 0 }; log.armados++;
          log.porJeito[conf.jeito] = (log.porJeito[conf.jeito] || 0) + 1;
        } else if (!guardado || t - fimEm < 90) log.recusas++;
      }
      if (!conf) return;
      const p = e.group.position, d = Math.hypot(p.x - P.player.pos.x, p.z - P.player.pos.z), fase = K.fase;
      /* cada golpe novo: quando, de que distância e em que fase */
      for (let i = conf.golpes; i < P.golpes.length; i++) {
        if (!conf.tiroEm) log.primeiroTiro = Math.min(log.primeiroTiro, P.golpes[i][0] - conf.t0);   // sem ter levado tiro antes: quem leva, responde
        if (d > C.LARGA_M + 5) log.golpeLonge++;
        if (conf.rendeu) log.golpeRendido++;
      }
      conf.golpes = P.golpes.length;
      if (fase === 'RENDE') { conf.rendeu = true; assert.ok(!e.enabled && e.semPonto, 'rendido, ainda é alvo da mira ou ponto de inimigo no radar'); }
      if (fase === 'DESCE' || fase === 'BRIGA') assert.ok(e.enabled && !e.semPonto, 'armado, fora da mira ou do radar');
      if (fase === 'DESCE' || fase === 'AVISA' || fase === 'BRIGA') log.longeDoCarro = Math.max(log.longeDoCarro, Math.hypot(p.x - L.x, p.z - L.z));
      /* o jogador */
      const J = conf.jeito;
      if (fase === 'CAIDO' || fase === 'VAI' || fase === 'DESISTE' || fase === 'FOGE') conf.acabou ??= t; else conf.acabou = null;
      if ((J === 'sai' && t - conf.t0 > 1) || (conf.acabou && t - conf.acabou > 10)) {
        // quem fica vai embora 10 s depois do fim: o corpo e quem foi embora somem fora da vista
        const q = P.player.pos, a = Math.atan2(q.x - L.x, q.z - L.z); if (Math.hypot(q.x - L.x, q.z - L.z) < 140) P.por(q.x + Math.sin(a) * 5 * dt, q.z + Math.cos(a) * 5 * dt); }
      if ((J === 'atira' || J === 'executa') && e.alive && t - conf.tiroEm > 0.6 && t - conf.t0 > 0.5 && (J === 'executa' || fase !== 'RENDE')) {
        conf.tiroEm = t; const antes = K.estado.rendido, pontos = P.pontos, morreu = P.atirar(14);
        if (morreu && antes) { log.crimesEsperados++; assert.equal(P.pontos, pontos, 'executar quem se rendeu deu pontos de inimigo'); }
        else if (morreu) assert.ok(P.pontos > pontos, 'matar o armado em defesa não deu pontos');
      }
      if (fase === 'GUARDADO') {
        log.maisLongo = Math.max(log.maisLongo, t - conf.t0); log.fim[J + ':' + (conf.rendeu ? 'rendeu' : 'nao')] = (log.fim[J + ':' + (conf.rendeu ? 'rendeu' : 'nao')] || 0) + 1;
        fimEm = t; conf = null;
      } else assert.ok(t - conf.t0 < 240, `o confronto (${conf.jeito}) não terminou em 240 s: fase ${fase}`);
    });
    console.log('      ' + JSON.stringify({ ...log, crimes: P.crimes }));
    assert.ok(log.encontros > 600 && log.armados >= 60, `poucos encontros: ${JSON.stringify(log)}`);
    for (const j of JEITOS) assert.ok(log.porJeito[j] >= 12, `${j}: ${log.porJeito[j]}`);
    assert.ok(log.primeiroTiro >= C.AVISO_S + 0.5 && log.primeiroTiro < 30, `o primeiro tiro (de quem não levou tiro) veio ${log.primeiroTiro.toFixed(2)} s depois de descer`);
    assert.equal(log.golpeLonge, 0, 'atirou em quem já tinha ido embora');
    assert.equal(log.golpeRendido, 0, 'rendido, atirou');
    assert.ok(log.longeDoCarro < 5.5, `saiu de perto do carro (persegue): ${log.longeDoCarro.toFixed(1)} m`);
    assert.ok(log.maisLongo < 200, `o mais longo levou ${log.maisLongo.toFixed(0)} s`);
    assert.ok(log.fim['executa:rendeu'] > 0 && log.fim['atira:rendeu'] > 0, `ninguém se rendeu: ${JSON.stringify(log.fim)}`);
    assert.equal(P.crimes, log.crimesEsperados, 'matar o armado em defesa virou crime, ou matar o rendido não');
    assert.ok(log.crimesEsperados > 0, 'nenhum rendido morreu: o caso do crime não foi exercitado');
    for (const a of P.avisos) cabeNoPainel(a);
  });

  it('com a GRADE tomada (outro atirando), ele espera a vez: nenhum golpe', async () => {
    const P = await palcoDoConfronto({ semente: 5 }), K = P.K, outro = {};
    P.por(P.L.x - 12, P.L.z);
    let r = null; for (let i = 0; i < 80 && r !== K.e; i++) { K.recomecar(); r = P.descer('pneu', { perfil: 'valente' }); }
    assert.equal(r, K.e, 'não desceu armado');
    P.passo(4, () => { P.D.pedir(outro, 3, 20, true); });
    const antes = P.golpes.length;
    P.passo(30, () => { P.D.pedir(outro, 3, 20, true); });
    assert.equal(K.fase, 'BRIGA');
    assert.equal(P.golpes.length - antes, 0, `com a vez tomada, acertou ${P.golpes.length - antes}`);
    P.passo(20);
    assert.ok(P.golpes.length > antes, 'com a vez livre nem atirou: o caso de cima não prova nada');
  });
});
