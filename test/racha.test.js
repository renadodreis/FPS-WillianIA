/* ================================================================
   O RACHA DA ESTRADA (js/racha.js, o carro em js/transito.js).
     - a chegada é a primeira parada depois de 700 m, no sentido de quem anda; a faixa dele deixa espaço;
     - alcança quem dirige, convida, e quem não buzina segue sossegado;
     - buzinou, vale: quem anda no talo ganha e recebe na bolsa, quem passeia perde e não recebe;
     - sair da pista perde; o carro dele quebrado dá a vitória;
     - não bate no jogador; e na partida online, com procurado ou com ovos no carro, ninguém chama.
   ÂNCORA: o corpo dos dois carros na física e a posição da parada, não a conta do módulo. Quem guia o carro do
   jogador é a tecla.
   REINJEÇÕES (cada uma derruba o caso dela): `faixaLivre` que devolve sempre a direita, bate; `buzinada` ignorada,
   nunca vale; a volta da pista sem o módulo do comprimento, a chegada some; `pode` sempre verdadeiro, chama o procurado.
   Sem `anda` (js/transito.js), a 95 km/h ele fica nos 66 m atrás e não emparelha. Com o código de f607b4b o primeiro convite vem aos
   58–88 s (o caso dos 45 s), e o interrompido a caminho volta aos 62,5 s.
   A corrida em si (ultrapassagem, chegada, prêmio) é de test/racha-corrida.test.js: juntos eram 4 minutos num arquivo só. Porta 29904.
   ================================================================ */
'use strict';
/* global D */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { prepararRacha, naTelaDe } = require('./helpers/racha-pagina.js');
const { mundoComPisos, importar } = require('./helpers/piso-node.js');

describe('A conta do racha', () => {
  let Ra, E;
  before(async () => { Ra = await importar('racha.js'); E = (await mundoComPisos(424242)).pista; });
  it('a chegada é a primeira parada depois de 700 m, nos dois sentidos, também na emenda da volta', () => {
    const casas = E.paradas.filter(p => p.tipo === 'casas').map(p => p.s);
    for (let s = 0; s < E.comprimento; s += 37) for (const dir of [1, -1]) {
      const a = Ra.chegadaDe(E, s, dir); let andou = 0, u = s;
      // a régua anda pela pista até encontrar a parada
      while (andou < 700 || !E.paradas.some(p => !casas.includes(p.s) && Math.abs(((p.s - u) % E.comprimento + E.comprimento * 1.5) % E.comprimento - E.comprimento / 2) < 1)) { andou++; u += dir; assert.ok(andou < E.comprimento, 'sem chegada'); }
      assert.ok(Math.abs(a.falta - andou) < 3, `de ${s} para ${dir}: ${a.falta.toFixed(0)} m, a pé ${andou}`);
    }
  });
  it('a faixa dele fica a 3 m do jogador e dentro do asfalto, esteja ele onde estiver', () => {
    for (let l = -4; l <= 4; l += 0.1) for (const agora of [1.9, -1.9]) {
      const f = Ra.faixaLivre(l, agora);
      assert.ok(Math.abs(f - l) > 2.9 && Math.abs(f) <= 3.61, `jogador em ${l.toFixed(1)}: ele em ${f.toFixed(1)}`);
    }
  });
  it('cada vitória paga mais, e a terceira vem com colete', () => {
    const [a, b, c] = [1, 2, 3].map(Ra.premio);
    assert.ok(b[1] > a[1] && c[1] > b[1]);
    assert.deepEqual([a, b, c].map(p => p[0].some(i => i[0] === 'colete2')), [false, false, true]);
  });
  /* uma hora ao volante: `evento(t)` diz se há um na estrada; devolve quando cada convite chegou */
  function dirige(horaS, { evento = () => false, aceita = () => false } = {}) {
    const V = 20, buz = { t: -1 }, vez = [], eu = { x: 0, z: 0 }, vel = { x: 0, z: 0 }, rival = { q: { s: 0, lado: 1.9 }, v: { cfg: { maxKmh: 150, engine: 'sport' }, chassisBody: { velocity: { length: () => 26 } } } };
    let t = 0, s = 0;
    const R = Ra.criarRacha({ Estrada: E, Transito: { ligado: true, rodando: [rival], desafiar: () => rival, livreEm: () => true }, Car: { cfg: { maxKmh: 150 }, chassisBody: { velocity: vel } },
      player: { dead: false, pos: eu }, state: { driving: true }, buzinada: buz, pode: () => !evento(t) });
    for (let era = ''; t < horaS; t += 0.1) {
      s += V * 0.1; const a = E.pontoEm(s); eu.x = a.x - a.tz * 1.9; eu.z = a.z + a.tx * 1.9; vel.x = a.tx * V; vel.z = a.tz * V; rival.q.s = s;
      R.update(0.1, t);
      if (R.fase === 'convida' && era !== 'convida') { vez.push(t); if (aceita(vez.length)) buz.t = t + 0.5; }
      era = R.fase;
    }
    return vez;
  }
  const entre = v => v.slice(1).map((t, i) => Math.round(t - v[i]));
  /* medido antes: o placar (🏁 1º · 600 m) ficava na tela do menu depois do VOLTAR AO MENU: o `recomecar` esperava o quadro, e lá ele não roda */
  it('o JOGAR DE NOVO e o VOLTAR AO MENU apagam o placar na hora, sem esperar o quadro', () => {
    const V = 20, buz = { t: -1 }, eu = { x: 0, z: 0 }, vel = { x: 0, z: 0 }, rival = { q: { s: 0, lado: 1.9 }, v: { cfg: { maxKmh: 150, engine: 'sport' }, chassisBody: { velocity: { length: () => 26 } } } }, tela = [];
    const R = Ra.criarRacha({ Estrada: E, Transito: { ligado: true, rodando: [rival], desafiar: () => rival, livreEm: () => true }, Car: { cfg: { maxKmh: 150 }, chassisBody: { velocity: vel } },
      player: { dead: false, pos: eu }, state: { driving: true }, buzinada: buz, mostrar: l => tela.push(l) });
    R.chamar(); let s = 1000;
    for (let t = 0; t < 60 && R.fase !== 'corre'; t += 0.1) {
      s += V * 0.1; const a = E.pontoEm(s); eu.x = a.x - a.tz * 1.9; eu.z = a.z + a.tx * 1.9; vel.x = a.tx * V; vel.z = a.tz * V; rival.q.s = s;
      R.update(0.1, t); if (R.fase === 'convida' && buz.t < 0) buz.t = t + 0.5;
    }
    assert.equal(R.fase, 'corre', 'cenário: o racha não começou'); assert.ok(tela.at(-1) > 0, 'cenário: o placar não apareceu');
    R.recomecar(); assert.equal(tela.at(-1), 0, 'o placar ficou na tela');
  });
  /* `onde`: o rival a `g` m do jogador e a `lado` do eixo; `vem`: há carro na contramão. Devolve a faixa e a velocidade que ele quer */
  function alcancando() {
    const V = 25, eu = { x: 0, z: 0 }, vel = { x: 0, z: 0 }, rival = { q: { s: 0, lado: 1.9 }, v: { cfg: { maxKmh: 150, engine: 'sport' }, chassisBody: { velocity: { length: () => 26 } } } }; let vem = false, s = 1000, t = 0, pediu = 0;
    const R = Ra.criarRacha({ Estrada: E, Transito: { ligado: true, rodando: [rival], desafiar: () => rival, livreEm: (c, f, ate) => { pediu = ate; return !vem; } }, Car: { cfg: { maxKmh: 150 }, chassisBody: { velocity: vel } },
      player: { dead: false, pos: eu }, state: { driving: true }, buzinada: { t: -1 } });
    const passo = (g, lado, v) => { vem = v; s += V / 10; t += 0.1; const a = E.pontoEm(s); eu.x = a.x - a.tz * 1.9; eu.z = a.z + a.tx * 1.9; vel.x = a.tx * V; vel.z = a.tz * V; rival.q.s = s + g; rival.q.lado = lado; R.update(0.1, t); return rival.racha && { faixa: rival.racha.faixa, vel: rival.racha.vel - V, pediu }; };
    R.chamar(); passo(-90, 1.9, false); return passo;
  }
  /* medido em 97 largadas: 4 rivais ficaram para trás no meio da ultrapassagem, seguiram na contramão por quilômetros, batendo de frente no trânsito, e nunca chegaram */
  it('ficou para trás no meio da ultrapassagem: volta para a mão dele', () => {
    const passo = alcancando(); assert.equal(passo(-40, 1.9, false).faixa, -1.9, 'cenário: ele não foi para a contramão');
    assert.equal(passo(-50, -1.9, false).faixa, 1.9);
  });
  /* nas mesmas 97, 3 batidas: lado a lado e com alguém vindo, a faixa livre era a do outro lado do jogador, e ele ia para ela por dentro dele */
  it('lado a lado e vem carro na contramão: freia e entra atrás, não por dentro do jogador', () => {
    const passo = alcancando(); passo(-40, 1.9, false);
    for (const g of [5, 2, 0, -3, -5.5]) { const r = passo(g, -1.9, true); assert.ok(r.faixa <= -1.1 && r.vel < -5, `a ${g} m: ${JSON.stringify(r)}`); }
    assert.ok(passo(-7, -1.9, true).faixa >= 1.9, 'já atrás, ele volta para a mão');
    // e cortando pela direita do jogador, o mesmo
    assert.ok(passo(0, 3.6, false).faixa >= 1.9);
  });
  /* a 26 m/s, com o outro vindo a 13, os 110 m de antes eram menos de 3 s: batia de frente */
  it('a contramão só com 5 s livres, contando quem vem por ela', () => {
    const r = alcancando()(-40, 1.9, false); assert.ok(r.pediu >= 5 * (26 + 12) && r.pediu < 250, `pediu ${r.pediu} m livres`);
  });
  it('na frente e na mesma faixa: sai para o lado antes de tirar o pé', () => {
    const passo = alcancando(), a = passo(5, 1.9, false), b = passo(5, -1.9, false);
    assert.ok(a.faixa === -1.9 && a.vel > 0, `na faixa do jogador: ${JSON.stringify(a)}`); assert.ok(b.vel < 0, `já ao lado: ${JSON.stringify(b)}`);
  });
  it('com evento na estrada quase o tempo todo, o próximo racha não some', () => {
    const v = dirige(1500, { evento: t => t % 85 < 60, aceita: () => true }), livre = entre(dirige(1500, { aceita: () => true }));
    assert.ok(v.length >= 5 && Math.max(...entre(v)) < 330, `convites em ${v.map(Math.round)} s`);
    assert.ok(Math.min(...livre) >= Ra.RACHA.ENTRE_S, `sem evento: ${livre}`);
    // acabado o evento, um respiro antes de o outro carro aparecer
    for (const t of v) assert.ok(t % 85 >= 60 + Ra.RACHA.RESPIRO_S, `convite ${(t % 85 - 60).toFixed(1)} s depois do evento`);
  });
  /* o rival a caminho, e algo que não é recusa o interrompe (o alarme do morro, a patrulha): ele voltava só 60 s depois, como se o
     jogador tivesse dado meia-volta. Medido no jogo, com o alarme do morro no caminho: o primeiro convite aos 110 s */
  it('interrompido a caminho, ele volta depois do respiro; quem deu meia-volta espera 60 s', () => {
    const volta = (corta) => {
      const V = 20, eu = { x: 0, z: 0 }, vel = { x: 0, z: 0 }, rival = { q: { s: 0, lado: 1.9 }, v: { cfg: { maxKmh: 150, engine: 'sport' }, chassisBody: { velocity: { length: () => 26 } } } };
      let t = 0, s = 1000, livre = true, sinal = 1, chegou = [];
      const R = Ra.criarRacha({ Estrada: E, Transito: { ligado: true, rodando: [rival], desafiar: () => rival, livreEm: () => true }, Car: { cfg: { maxKmh: 150 }, chassisBody: { velocity: vel } },
        player: { dead: false, pos: eu }, state: { driving: true }, buzinada: { t: -1 }, pode: () => livre });
      R.chamar();
      for (let era = ''; t < 200; t += 0.1) {
        s += V * 0.1 * sinal; const a = E.pontoEm(s); eu.x = a.x - a.tz * 1.9; eu.z = a.z + a.tx * 1.9; vel.x = a.tx * V * sinal; vel.z = a.tz * V * sinal; rival.q.s = s - 90;
        if (chegou.length === 1 && t - chegou[0] > 1 && t - chegou[0] < 4) { if (corta === 'pode') livre = false; else sinal = -1; } else { livre = true; sinal = 1; }
        R.update(0.1, t);
        if (R.fase === 'chega' && era !== 'chega') chegou.push(t);
        era = R.fase;
      }
      return chegou.length > 1 ? chegou[1] - chegou[0] : Infinity;
    };
    const pode = volta('pode'), meia = volta('meia');
    assert.ok(pode < Ra.RACHA.RESPIRO_S + 5, `interrompido, voltou em ${pode.toFixed(1)} s`);
    assert.ok(meia >= 60, `meia-volta, voltou em ${meia.toFixed(1)} s`);
  });
  it('quem não responde é chamado cada vez menos; aceitou, volta ao de antes', () => {
    const n = entre(dirige(2400)), R = Ra.RACHA;
    assert.ok(n[0] >= R.ENTRE_S * 2 && n[1] >= R.ENTRE_S * 4 && n[2] < R.ENTRE_S * 4 + 60, `sem resposta: ${n}`);
    const m = entre(dirige(2400, { aceita: k => k === 3 }));
    assert.ok(m[2] < R.ENTRE_S * 2, `depois de aceitar: ${m}`);
  });
});

describe('O racha no jogo: o convite', { skip: !CHROME && 'Chrome não encontrado', timeout: 400000 }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29904, online: false, transito: true }); await prepararRacha(h); });
  after(async () => { if (h) await h.close(); });
  const naTela = re => naTelaDe(h)(re);

  it('alcança quem dirige sem encostar, convida pelo nome da parada, e sem buzina vai embora', async () => {
    const a = await h.play(() => {
      if (!D.por(1000, 1)) return { nada: 'não entrou' };
      const em = D.chama(); if (!em) return { nada: D.Ra.fase };
      const c = D.Ra.rival, perto = D.dist(c), antes = D.pontos(); D.antes = antes; D.c = c; return { em, perto, menor: D.menor };
    });
    assert.ok(!a.nada, JSON.stringify(a)); await naTela(/RACHA ATÉ .*buzine para aceitar/);
    const r = await h.play(() => {
      const { c, antes } = D, foi = D.ate('', 14, 75); for (let i = 0; i < 300; i++) D.guia(75);
      return { foi, longe: D.dist(c), menor: D.menor, batidas: D.batidas, hud: document.getElementById('invRacha').hidden, pts: D.pontos() - antes };
    });
    assert.ok(a.em < 60 && a.perto < 16, `convidou a ${a.perto.toFixed(0)} m, em ${a.em.toFixed(0)} s`);
    assert.equal(r.pts, 0);
    assert.ok(r.foi > 5 && r.foi < 12 && r.longe > 20, `sem resposta: ${JSON.stringify(r)}`);
    assert.ok(r.menor > 2.4 && r.batidas === 0, `encostou: ${r.menor.toFixed(1)} m, ${r.batidas} batidas`);
    assert.equal(r.hud, true);
  });

  /* a 95 km/h o rival nasce atrás e via o carro do jogador como coisa PARADA na faixa: a distância de frear (6 m/s²) a 26 m/s
     são 58 m, e ele andava grudado nos 66 m atrás, na mesma velocidade, até desistir aos 75 s. Medido antes do conserto: 2 de 4
     largadas assim; aos 80 km/h passava, porque nas curvas o jogador tirava o pé */
  it('a 95 km/h ele também alcança, emparelha e convida, sem encostar', async () => {
    const r = await h.play(() => {
      const o = [];
      for (const s of [2300, 500, 1400, 3200]) {
        if (!D.por(s, 1)) return { nada: 'não entrou' };
        for (let i = 0; i < 60 * 15; i++) D.guia(95);
        D.Ra.chamar(); const chega = D.ate('chega', 60, 95), c = D.Ra.rival, L = D.E.comprimento, atras = c && ((((c.q.s - D.q.s) * D.dir) % L + L * 1.5) % L - L / 2), em = chega && D.ate('convida', 76, 95);
        o.push({ s, chega: !!chega, atras: atras && Math.round(atras), em: em && Math.round(em), perto: c && +D.dist(c).toFixed(1), menor: +D.menor.toFixed(1), batidas: D.batidas });
        D.Ra.recomecar();
      }
      return o;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(Array.isArray(r) && r.every(x => x.chega), JSON.stringify(r));
    assert.ok(r.filter(x => x.atras < 0).length >= 2, `cenário: ele tem de nascer atrás ${JSON.stringify(r)}`);
    for (const x of r) {
      assert.ok(x.em > 0 && x.em < 60 && x.perto < 16, `não emparelhou: ${JSON.stringify(x)}`);
      assert.ok(x.menor > 2.4 && x.batidas === 0, `encostou: ${JSON.stringify(x)}`);
    }
  });

  /* o PRIMEIRO convite, sem `chamar`: o relógio do jogo desde que o carro pega a pista. Medido antes (80 km/h, 6 largadas):
     71 a 106 s. Eram 45 s de espera, e o rival nascido à frente andava só 9 m/s mais devagar (de 290 m, 30 s para ser
     alcançado); na chuva ele só nascia à frente, e sem curva que o escondesse não nascia. Quem não responde continua sendo
     chamado cada vez menos (o caso de cima, na conta) */
  it('o primeiro convite chega a quem acabou de pegar a pista em menos de 45 s, também na chuva', async () => {
    const r = await h.play(() => {
      const o = [];
      for (const [s, tempo] of [[1000, 'limpo'], [2300, 'limpo'], [500, 'chuva'], [1400, 'limpo'], [1800, 'chuva']]) {
        D.tempo = tempo; if (!D.por(s, 1)) return { nada: s };
        const em = D.ate('convida', 90, 80);
        o.push({ s, tempo, em: Math.round(em), menor: +D.menor.toFixed(1), batidas: D.batidas });
        D.Ra.recomecar();
      }
      D.tempo = 'limpo'; return o;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(Array.isArray(r), JSON.stringify(r));
    for (const x of r) assert.ok(x.em > 0 && x.em < 45 && x.menor > 2.4 && x.batidas === 0, JSON.stringify(x));
  });

  /* sem lugar escondido para nascer, ele procura de novo logo adiante. De 3 em 3 s (66 m de pista a 80 km/h) pulava a curva que servia: em
     s=500, na chuva, 3 de 9 convites vinham aos 55 s; de meio em meio, 12 de 12 em até 42 s */
  it('sem lugar para nascer, procura de novo em menos de 1 s', async () => {
    const r = await h.play(() => {
      D.tempo = 'limpo'; if (!D.por(1000, 1)) return { nada: 1 };
      const de = D.Tr.desafiar, em = []; let i = 0;
      D.Tr.desafiar = () => { em.push(i); return null; };
      for (; i < 60 * 20; i++) D.guia(80);
      D.Tr.desafiar = de; D.Ra.recomecar();
      return { n: em.length, vaos: em.slice(1).map((q, k) => (q - em[k]) / 60) };
    });
    assert.ok(r.n > 3, `cenário: quase não procurou ${JSON.stringify(r)}`);
    assert.ok(Math.max(...r.vaos) < 1, `ficou ${Math.max(...r.vaos)} s sem procurar`);
  });

  /* no talo ele nasce à frente, devagar. Sem o teto de `deixaSe` (js/racha.js) o jogador chegava a 41 km/h de diferença a 15 m e batia na traseira dele */
  it('a 112 km/h, o rival que nasce à frente é alcançado sem batida', async () => {
    const r = await h.play(() => {
      const o = []; D.tempo = 'limpo';
      for (const s of [1800, 1800, 1400]) {
        if (!D.por(s, 1)) return { nada: s };
        D.ate('chega', 60, 112); const g = D.Ra.rival ? Math.round((D.Ra.rival.q.s - D.q.s) * D.dir) : 0;
        const em = D.ate('convida', 60, 112), menor = D.menor;
        /* a batida vinha também logo depois do convite. Dali em diante só ela conta: o piloto do teste não desvia e passa ao lado dele (2,2 a 3,9 m, em 7 largadas iguais) */
        for (let i = 0; i < 60 * 8; i++) D.guia(112);
        o.push({ s, nasceu: g, em: Math.round(em), menor: +menor.toFixed(1), batidas: D.batidas });
        D.Ra.recomecar();
      }
      return o;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(Array.isArray(r) && r.some(x => x.nasceu > 100), `cenário: nenhum nasceu à frente ${JSON.stringify(r)}`);
    for (const x of r) assert.ok(x.em > 0 && x.menor > 2.4 && x.batidas === 0, JSON.stringify(x));
  });

  /* o jogador sai da curva acelerando, e o rival o media pela velocidade de agora: a 10 m dele a diferença era de 6,6 a 7,2 m/s (sempre, nas
     mesmas largadas), e em metade delas havia batida. Com a aceleração na conta, de 1,7 a 4,4. Mede-se a diferença, que não é sorte */
  it('quem sai da curva acelerando não chega ao rival rápido demais para ele', async () => {
    const r = await h.play(() => {
      const o = []; D.tempo = 'limpo';
      for (const s of [1370, 1380, 1390, 1400]) {
        if (!D.por(s, 1)) return { nada: s };
        D.ate('chega', 60, 112); let dv = null, nasceu = null;
        for (let n = 0; n < 2400 && dv === null; n++) {
          D.guia(112); const c = D.Ra.rival; if (!c) break;
          const g = (c.q.s - D.q.s) * D.dir, w = c.v.chassisBody.velocity, v = D.b.velocity; if (nasceu === null) nasceu = Math.round(g);
          if (g < 10) dv = +(Math.hypot(v.x, v.z) - Math.hypot(w.x, w.z)).toFixed(1);
        }
        o.push({ s, nasceu, dv }); D.Ra.recomecar();
      }
      return o;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(Array.isArray(r), JSON.stringify(r));
    const aFrente = r.filter(x => x.nasceu > 100 && x.dv !== null);
    assert.ok(aFrente.length >= 2, `cenário: só ${aFrente.length} nasceram à frente ${JSON.stringify(r)}`);
    for (const x of aFrente) assert.ok(x.dv < 5.5, `a 10 m dele, ${x.dv} m/s a mais: ${JSON.stringify(r)}`);
  });

  /* ele andava no limite do pneu do SECO: na chuva saía 17 m da pista na curva dos 2 170 m e desistia lá fora */
  it('na chuva ele não sai da pista para alcançar, e convida', async () => {
    const r = await h.play(() => {
      D.tempo = 'chuva'; if (!D.por(1400, 1)) return { nada: 'não entrou' };
      for (let i = 0; i < 60 * 15; i++) D.guia(95);
      D.Ra.chamar(); const chega = D.ate('chega', 60, 95), c = D.Ra.rival; let saiu = 0, em = 0;
      for (let n = 1; n < 60 * 76 && !em && D.Ra.rival === c; n++) { D.guia(95); if (n > 60) saiu = Math.max(saiu, Math.abs(c.q.lado)); if (D.Ra.fase === 'convida') em = n / 60; }
      D.Ra.recomecar(); D.tempo = 'limpo'; return { chega: !!chega, em: Math.round(em), saiu: +saiu.toFixed(1), batidas: D.batidas };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.chega && r.em > 0 && r.saiu < 7 && r.batidas === 0, JSON.stringify(r));
  });

  it('na partida online, com a patrulha atrás ou com ovos no carro, ninguém chama', async () => {
    const r = await h.play(() => {
      const o = {}, tenta = () => { D.Ra.chamar(); for (let i = 0; i < 60 * 40 && !(i > 300 && D.Ra.fase); i++) D.guia(75); const f = D.Ra.fase; D.Ra.recomecar(); return f; };
      const G = D.G, P = G.Procurado;
      if (!D.por(1500, 1)) return { nada: 1 };
      window.__BR_active = true; o.online = tenta(); window.__BR_active = false; D.por(1500, 1);
      const eraN = Object.getOwnPropertyDescriptor(P, 'nivel'); Object.defineProperty(P, 'nivel', { configurable: true, get: () => 1 }); o.procurado = tenta(); if (eraN) Object.defineProperty(P, 'nivel', eraN); else delete P.nivel;
      const c = Object.getOwnPropertyDescriptor(G.Frete, 'carga'); D.por(1500, 1); Object.defineProperty(G.Frete, 'carga', { configurable: true, get: () => ({ ovos: 12, para: D.E.paradas[0] }) }); o.ovos = tenta(); Object.defineProperty(G.Frete, 'carga', c);
      D.por(1500, 1); o.livre = tenta(); return o;
    });
    assert.deepEqual(r, { online: '', procurado: '', ovos: '', livre: r.livre });
    assert.ok(r.livre, 'cenário: sem nada disso ele tinha de vir');
  });

  it('foi para a partida online no meio da corrida: acaba, sem prêmio', async () => {
    const r = await h.play(() => {
      if (!D.por(1000, 1) || !D.chama() || !D.buzina()) return { nada: D.Ra.fase };
      for (let i = 0; i < 60; i++) D.guia(75);
      const antes = D.bolsa(), vit = D.Ra.vitorias; window.__BR_active = true; window.QA.tick(10);
      const o = { fase: D.Ra.fase, ganhou: D.Ra.vitorias - vit, igual: String(D.bolsa()) === String(antes), hud: document.getElementById('invRacha').hidden }; window.__BR_active = false; return o;
    });
    assert.deepEqual(r, { fase: '', ganhou: 0, igual: true, hud: true });
  });

  it('fora da pista, perde; com o carro dele quebrado, ganha', async () => {
    const fora = await h.play(() => {
      if (!D.por(1000, 1) || !D.chama() || !D.buzina()) return D.Ra.fase;
      for (let i = 0; i < 120; i++) D.guia(75);
      const a = D.E.pontoEm(D.q.s), x = D.b.position.x - a.tz * 40, z = D.b.position.z + a.tx * 40; let n = 0;
      D.solta(); D.b.position.set(x, D.MP.heightAt(x, z) + 1, z); D.b.previousPosition.copy(D.b.position); D.b.interpolatedPosition.copy(D.b.position); D.b.velocity.set(0, 0, 0);
      while (n < 600 && D.Ra.fase) { window.QA.tick(1); n++; }
      return n;
    });
    assert.ok(fora > 200 && fora < 400, `saiu da pista e perdeu em ${fora} quadros`);
    await naTela(/PERDEU O RACHA.*saiu da pista/);
    const fase = await h.play(() => {
      /* nem todo trecho tem um carro livre fora da vista na hora: vale o primeiro que tiver */
      if (![1000, 1500, 2600].some(s => D.por(s, 1) && D.chama()) || !D.buzina()) return `parou em ${D.Ra.fase}`;
      const it = D.G.Veiculos.itens.find(i => i.ref === D.Ra.rival.v); D.G.Veiculos.aplicarVida(it.id, 0); D.G.Veiculos.queimar(it.id);
      for (let i = 0; i < 60; i++) D.guia(75);
      return D.Ra.fase;
    });
    assert.equal(fase, ''); await naTela(/GANHOU O RACHA.*pelo caminho/);
  });
});
