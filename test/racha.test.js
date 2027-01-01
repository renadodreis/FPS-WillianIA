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
   Sem `anda` (js/transito.js), a 95 km/h ele fica nos 66 m atrás e não emparelha.
   Porta 29904.
   ================================================================ */
'use strict';
/* global D */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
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
    const V = 20, buz = { t: -1 }, vez = [], eu = { x: 0, z: 0 }, vel = { x: 0, z: 0 }, rival = { q: { s: 0, lado: 1.9 }, v: { cfg: { maxKmh: 150, engine: 'sport' } } };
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
    const V = 20, buz = { t: -1 }, eu = { x: 0, z: 0 }, vel = { x: 0, z: 0 }, rival = { q: { s: 0, lado: 1.9 }, v: { cfg: { maxKmh: 150, engine: 'sport' } } }, tela = [];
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
    const V = 25, eu = { x: 0, z: 0 }, vel = { x: 0, z: 0 }, rival = { q: { s: 0, lado: 1.9 }, v: { cfg: { maxKmh: 150, engine: 'sport' } } }; let vem = false, s = 1000, t = 0;
    const R = Ra.criarRacha({ Estrada: E, Transito: { ligado: true, rodando: [rival], desafiar: () => rival, livreEm: () => !vem }, Car: { cfg: { maxKmh: 150 }, chassisBody: { velocity: vel } },
      player: { dead: false, pos: eu }, state: { driving: true }, buzinada: { t: -1 } });
    const passo = (g, lado, v) => { vem = v; s += V / 10; t += 0.1; const a = E.pontoEm(s); eu.x = a.x - a.tz * 1.9; eu.z = a.z + a.tx * 1.9; vel.x = a.tx * V; vel.z = a.tz * V; rival.q.s = s + g; rival.q.lado = lado; R.update(0.1, t); return rival.racha && { faixa: rival.racha.faixa, vel: rival.racha.vel - V }; };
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
  it('quem não responde é chamado cada vez menos; aceitou, volta ao de antes', () => {
    const n = entre(dirige(2400)), R = Ra.RACHA;
    assert.ok(n[0] >= R.ENTRE_S * 2 && n[1] >= R.ENTRE_S * 4 && n[2] < R.ENTRE_S * 4 + 60, `sem resposta: ${n}`);
    const m = entre(dirige(2400, { aceita: k => k === 3 }));
    assert.ok(m[2] < R.ENTRE_S * 2, `depois de aceitar: ${m}`);
  });
});

describe('O racha no jogo', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 29904, online: false, transito: true });
    await h.play(async () => {
      const { G, MP } = window.QA, E = G.Estrada, P = MP.player, Ra = G.Racha, Tr = G.Transito, M = await import('/js/transito.js'); await G.Car.ready;
      MP.renderer.setAnimationLoop(null); P.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null;
      for (const e of G.Enemies.list) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; if (e.group) e.group.visible = false; }
      /* o tempo muda sozinho durante o arquivo, e na chuva o pneu segura menos: cada caso diz o dele */
      for (const [k, f] of [['weather', () => D.tempo], ['weatherK', () => 1]]) Object.defineProperty(G.Env, k, { configurable: true, get: f, set() {} });
      const v = G.Car.vehicles[6], b = v.chassisBody, q = { s: 0, lado: 0, d: 0 }, cmd = {};
      window.D = {
        tempo: 'limpo', G, MP, E, Ra, Tr, v, b, q, dir: 1, lado: 1.9, menor: 99, batidas: 0,
        /* ao volante do esportivo do posto, na faixa, virado para o lado `dir` */
        por(s, dir) {
          D.solta(); Ra.recomecar(); Tr.ligado = false; Tr.ligado = true; D.dir = dir; D.lado = 1.9; D.menor = 99; D.batidas = 0; q.s = s; delete q.faixa;
          const a = E.pontoEm(s), x = a.x - a.tz * dir * 1.9, z = a.z + a.tx * dir * 1.9, ang = Math.atan2(-a.tz * dir, a.tx * dir);
          if (G.state.driving) G.tryToggleCar();
          b.position.set(x, MP.heightAt(x, z) + 1, z); b.quaternion.set(0, Math.sin(ang / 2), 0, Math.cos(ang / 2)); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
          b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
          G.Car.wake(v); window.QA.tick(20); P.pos.set(b.position.x + 1.6 * a.tz * dir, b.position.y, b.position.z - 1.6 * a.tx * dir); G.tryToggleCar();
          return G.state.driving && G.Car.atual === v;
        },
        solta() { for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space']) G.keys[k] = false; },
        /* um quadro guiando pela pista a `kmh` */
        guia(kmh, curva = 5) {
          M.projetar(E, q.s, b.position.x, b.position.z, q);
          const f = new MP.THREE.Vector3(1, 0, 0).applyQuaternion(b.quaternion), n = Math.hypot(f.x, f.z);
          M.guiar(E, q, D.dir, b.position.x, b.position.z, f.x / n, f.z / n, Math.hypot(b.velocity.x, b.velocity.z), kmh / 3.6, Infinity, cmd, curva, 6, 99);
          G.keys.KeyW = cmd.gas > 0.05; G.keys.KeyS = cmd.gas < -0.3; G.keys.KeyA = cmd.esterco > 0.08; G.keys.KeyD = cmd.esterco < -0.08;
          window.QA.tick(1);
          const c = Ra.rival; if (c) { D.menor = Math.min(D.menor, D.dist(c)); if (G.Car.atual.eventos.batida > 1) D.batidas++; }
        },
        dist: c => Math.hypot(c.v.chassisBody.position.x - b.position.x, c.v.chassisBody.position.z - b.position.z),
        ate(fase, s, kmh, curva) { for (let i = 0; i < s * 60; i++) { D.guia(kmh, curva); if (Ra.fase === fase) return i / 60 + 0.01; } return 0; },
        /* ele só nasce onde ninguém vê, e tenta de 3 em 3 s: em 1 de cada 5 largadas passa de 15 s */
        chama() { Ra.chamar(); return D.ate('chega', 60, 75) && D.ate('convida', 76, 75); },
        buzina() { G.mouse.clicked = true; D.guia(75); G.mouse.clicked = false; D.guia(75); return Ra.fase === 'corre'; },
        pontos: () => Number(document.getElementById('scoreVal').textContent),
        bolsa: () => [G.arsenal.reduce((a, g) => a + (g.reserve || 0), 0) + G.inventory.medkits, D.pontos()],
        /* metros em linha reta até a parada da chegada, para os dois */
        naChegada() { const p = E.paradas.find(p => p.tipo === D.para), m = o => Math.hypot(o.x - p.x, o.z - p.z); return [m(b.position), m(D.dele.v.chassisBody.position)]; },
      };
    });
  });
  after(async () => { if (h) await h.close(); });
  /* o aviso espera a vez dele em tempo de relógio; com o laço parado, o jogo espera junto */
  const naTela = re => h.page.waitForFunction(f => new RegExp(f).test(document.getElementById('banner').textContent), { timeout: 20000 }, re.source)
    .catch(async () => assert.fail(`a tela não disse ${re}: ${await h.page.evaluate(() => document.getElementById('banner').textContent)}`));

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
