/* ================================================================
   PRIMEIROS PASSOS — a regra, sem navegador (js/primeirospassos.js).

   O contrato: um passo por vez, que só avança quando o ESTADO do jogo mostra
   que o jogador fez, ou no teto de tempo. A tela e os controles de verdade
   estão em primeiros-passos-tela.test.js (PC, celular, BR) e em
   xr-dicas-controles.test.js (headset).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

let M;
before(async () => { M = await import('../js/primeirospassos.js'); });

const memoria = (ini = {}) => { const m = { ...ini }; return {
  m, getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
const base = (extra = {}) => ({ plataforma: 'pc', modo: 'solo', ativo: true, ocupado: false,
  x: 0, z: 0, vel: 0, velY: 0, velCorrer: 8, noChao: true, yaw: 0, giro: 0, giroLigado: true, agachado: 0, mira: 0,
  arma: 0, armas: 3, corpoACorpo: false, pente: 30, penteMax: 30, reserva: 180, recarregando: false, tiroSeco: false,
  baus: 0, gas: false, gasInverso: false, missao: 'Elimine 6 inimigos', missaoDist: 100, ...extra });

/* anda o relógio a 20 quadros por segundo e devolve o último resultado */
function mesa(armazem = memoria()) {
  const motor = M.criarMotor({ armazem }), e = base();
  let t = 0;
  return { motor, e, armazem, get t() { return t; },
    anda(ms, cada) { let v = null; for (const fim = t + ms; t < fim;) { t += 50; if (cada) cada(e); v = motor.quadro(e, t); } return v && { ...v }; },
    pula(ms) { t += ms; } };
}
const FAZER = {
  olhar: (m, e) => m.anda(1000, () => { e.yaw += 0.06; e.giro += 0.06; }),
  andar: (m, e) => { e.vel = 5; m.anda(1000, () => { e.x += 0.25; }); e.vel = 0; },
  atirar: (m, e) => { e.pente--; },
  mirar: (m, e) => { e.mira = 1; m.anda(100); e.mira = 0; },
  recarregar: (m, e) => { e.recarregando = true; m.anda(100); e.recarregando = false; e.pente = 30; },
  trocar: (m, e) => { e.arma = 1; },
  correr: (m, e) => { e.vel = 8; m.anda(700); e.vel = 0; },
  pular: (m, e) => { e.noChao = false; e.velY = 5; m.anda(100); e.noChao = true; e.velY = 0; },
};

describe('primeiros passos — a regra', () => {
  for (const plataforma of ['pc', 'toque', 'quest']) {
    it(`${plataforma}: cada passo espera o jogador fazer, na ordem, e termina na missão`, () => {
      const m = mesa(); m.e.plataforma = plataforma;
      const ordem = M.passosDe(plataforma, 'solo').map(p => p.id);
      assert.deepEqual(ordem.slice(0, 7), ['olhar', 'andar', 'atirar', 'mirar', 'recarregar', 'trocar', 'correr']);
      let v = m.anda(1500);
      for (const id of ordem) {
        assert.equal(v.id, id);
        assert.equal(v.fase, 'pede');
        if (!FAZER[id]) { v = m.anda(9500); continue; }   // passo de leitura: sai no tempo dele
        v = m.anda(5000);
        assert.equal(v.id, id, `${id} avançou sozinho, sem o jogador fazer`);
        FAZER[id](m, m.e);
        v = m.anda(50);
        assert.deepEqual([v.id, v.fase], [id, 'feito'], `${id} foi feito e não foi reconhecido`);
        v = m.anda(1200);
      }
      assert.equal(v, null, 'terminou e ainda há dica na tela');
      assert.equal(m.motor.falta(plataforma, 'solo'), false);
    });
  }

  it('quem não faz nada não fica preso: o passo desiste no teto', () => {
    const m = mesa();
    assert.equal(m.anda(1500).id, 'olhar');
    assert.equal(m.anda(14000).id, 'olhar');
    assert.equal(m.anda(1500).id, 'andar');
  });

  it('o que não é ação do jogador não conta', () => {
    const m = mesa(), { e, motor } = m;
    m.anda(500);
    e.x += 80; m.anda(50);                                   // teleporte (renascer)
    e.vel = 5; m.anda(1000); e.vel = 0;                       // empurrando a parede
    m.anda(1000, () => { e.x += 0.1; });                      // passo dado no quarto: não mexe em vel
    e.pente = 0; e.tiroSeco = e.recarregando = true; m.anda(50);   // gatilho seco recarrega sozinho
    e.recarregando = e.tiroSeco = false; m.anda(50);
    e.armas = 4; e.arma = 3; m.anda(50);                      // o baú pôs a arma na mão
    e.ativo = false; m.anda(50); e.arma = 0; e.yaw = 3; e.pente = 5; m.anda(50); e.ativo = true; m.anda(50);   // renasceu
    const f = motor.fatos;
    assert.deepEqual([f.andou, f.recargas, f.trocas, f.olhou], [0, 0, 0, 0]);
    assert.equal(f.tiros, 1, 'só a descida do pente em jogo é tiro');
  });

  it('a mensagem do jogo cala a dica pelo tempo dela, e o passo volta', () => {
    const m = mesa();
    assert.equal(m.anda(1500).id, 'olhar');
    m.motor.calar(m.t, 3000);
    assert.equal(m.anda(3000), null, 'a dica falou por cima da mensagem do jogo');
    assert.equal(m.anda(600).id, 'olhar', 'a dica não voltou depois da mensagem');
    m.e.ocupado = true;
    assert.equal(m.anda(100), null, 'levando tiro, a dica tem de sair');
  });

  it('só na primeira vez; pular encerra; rever recomeça; memória estragada não quebra', () => {
    const arm = memoria(), m = mesa(arm);
    m.anda(1500); FAZER.andar(m, m.e); m.anda(100);
    assert.deepEqual(M.criarMotor({ armazem: arm }).vistos.pc, ['andar'], 'o que foi feito não ficou guardado');
    m.motor.pular('pc');
    assert.equal(m.anda(2000), null);
    const depois = M.criarMotor({ armazem: arm });
    assert.equal(depois.falta('pc', 'solo'), false);
    assert.equal(depois.falta('quest', 'solo'), true, 'quem aprendeu no PC não conhece o controle do headset');
    m.motor.rever();
    assert.equal(m.anda(1500).id, 'olhar');
    for (const ruim of ['{', 'null', '{"pc":7}', '[]']) M.criarMotor({ armazem: memoria({ [M.CHAVE]: ruim }) });
    M.criarMotor({ armazem: null }).pular('pc');
  });

  it('partida online: nada na nave; em terra, baú e gás; atirar só com arma na mão', () => {
    const m = mesa(), { e } = m;
    e.modo = null;
    assert.equal(m.anda(4000), null, 'a dica falou por cima da nave');
    Object.assign(e, { modo: 'br', corpoACorpo: true, armas: 1, gas: true, missao: '' });
    m.anda(1300); FAZER.olhar(m, e); m.anda(1200); FAZER.andar(m, e);
    assert.equal(m.anda(1300).id, 'bau');
    e.baus = 1; m.anda(50);
    assert.equal(m.anda(1200).id, 'gas');
    assert.equal(m.anda(8100).id, 'correr', 'com a faca na mão não se ensina a atirar nem a recarregar');
    Object.assign(e, { corpoACorpo: false, armas: 2, arma: 1 });
    FAZER.correr(m, e);
    assert.equal(m.anda(1300).id, 'atirar', 'a arma do baú chegou e o passo de atirar não veio');
  });

  /* os gestos sem botão do headset: na hora em que servem, um por vez, com folga */
  const veterano = extra => {
    const m = mesa(memoria({ [M.CHAVE]: JSON.stringify({ quest: M.passosDe('quest', 'solo').map(p => p.id) }) }));
    Object.assign(m.e, { plataforma: 'quest', vida: 1, kits: 1, granadas: 3, duasMaos: false, penteNaMao: false, inimigoDist: 90, ...extra });
    return m;
  };
  it('dica de ocasião: só depois da lição, na hora certa, e não segura a missão', () => {
    const m = veterano({ inimigoDist: 20 });
    assert.equal(m.motor.falta('quest', 'solo'), false, 'dica de ocasião não pode contar como lição pendente');
    assert.equal(m.anda(M.DESCANSO_MS - 1000), null, 'falou logo ao nascer');
    assert.equal(m.anda(2000).id, 'granada', 'inimigo a 20 m e três granadas');
    m.e.granadas = 2; assert.equal(m.anda(50).fase, 'feito');
    m.e.pente = 6;
    assert.equal(m.anda(M.DESCANSO_MS - 1000), null, 'duas dicas de ocasião seguidas');
    assert.equal(m.anda(2500).id, 'pente');
    m.e.penteNaMao = true; assert.equal(m.anda(50).fase, 'feito'); m.e.penteNaMao = false; m.e.pente = 30;
    assert.equal(m.anda(M.DESCANSO_MS + 1500).id, 'apoio');
    m.e.duasMaos = true; assert.equal(m.anda(50).fase, 'feito');
    m.e.duasMaos = false; assert.equal(m.anda(60000), null, 'tudo ensinado e ainda há dica');
  });
  it('com a escopeta a dica é do cartucho, e o ✓ é do cartucho que entrou', () => {
    const m = veterano({ porCartucho: true, pente: 1, penteMax: 8, reserva: 20, duasMaos: true });
    const v = m.anda(M.DESCANSO_MS + 1500);
    assert.equal(v.id, 'cartucho'); assert.doesNotMatch(v.passo.quest, /pente/);
    assert.equal(m.anda(3000).fase, 'pede', 'o ✓ saiu sem cartucho nenhum');
    m.e.pusCartucho = true; assert.equal(m.anda(50).fase, 'feito');
  });
  it('ferido, a dica do kit não espera; quem já usou o kit sozinho não a vê', () => {
    const m = veterano({ vida: 0.4 });
    assert.equal(m.anda(1500).id, 'kit');
    m.e.vida = 0.7; assert.equal(m.anda(1000).id, 'kit', 'a vida subiu sozinha e a dica piscou');
    m.e.kits = 0; assert.equal(m.anda(50).fase, 'feito');
    const n = veterano({ vida: 0.9 });
    n.anda(1500); n.e.kits = 0; n.anda(100); Object.assign(n.e, { kits: 1, vida: 0.3 });
    assert.equal(n.anda(5000), null);
    const novato = mesa(); Object.assign(novato.e, { plataforma: 'quest', vida: 0.4, kits: 0 });
    assert.equal(novato.anda(1500).id, 'olhar', 'sem kit na mochila não há o que ensinar');
    novato.e.kits = 1;
    assert.equal(novato.anda(100).id, 'kit', 'ferido no meio da lição, o kit espera a vez');
    novato.e.kits = 0; novato.anda(50);
    assert.equal(novato.anda(1300).id, 'olhar', 'o passo interrompido não voltou');
    const pc = mesa(); Object.assign(pc.e, { vida: 0.4, kits: 1 });
    assert.equal(pc.anda(1500).id, 'olhar', 'gesto do headset ensinado no monitor');
  });

  /* "Troque de arma com os números ou a roda do mouse" cobria o alto da tela com o chefe
     do morro atirando: 24 a 46 s de cartão depois do alarme, conforme a corrida */
  it('assaltando o morro a lição some, e volta inteira depois; a dica que serve à luta fica', () => {
    for (const plataforma of ['pc', 'toque']) {
      const m = mesa(); m.e.plataforma = plataforma;
      assert.equal(m.anda(1500).id, 'olhar'); m.anda(8000);
      m.e.combate = true; let naTela = 0; m.anda(60000, () => { if (m.motor.quadro(m.e, m.t)) naTela++; });
      assert.equal(naTela, 0, `${plataforma}: lição na tela no meio do tiroteio`);
      m.e.combate = false; const v = m.anda(100);
      assert.equal(v.id, 'olhar'); assert.ok(v.resta > M.TETO_MS - 300, `${plataforma}: voltou com ${v.resta} ms de tela`);
      /* o que ele fez na luta está feito: ninguém ensina a atirar quem acabou de atirar */
      m.e.combate = true; m.anda(500, e => { e.pente = 12; }); m.e.combate = false;
      assert.ok(m.motor.vistos[plataforma].includes('atirar'));
    }
    const q = mesa(); Object.assign(q.e, { plataforma: 'quest', combate: true, vida: 1, kits: 1 });
    assert.equal(q.anda(3000), null, 'lição no headset no meio do tiroteio');
    q.e.vida = 0.4; assert.equal(q.anda(100).id, 'kit', 'ferido no assalto, e o headset não diz como se curar');
  });

  it('o giro desligado no headset tira o passo de virar', () => {
    const m = mesa(); Object.assign(m.e, { plataforma: 'quest', giroLigado: false });
    assert.equal(m.anda(1500).id, 'andar');
  });

  it('os textos usam a tecla do jogador e cabem no painel do headset', () => {
    const c = { tecla: id => ({ moveForward: 'I', reload: 'P' })[id] || '?', botao: a => a, e: base() };
    const p = id => M.PASSOS.find(x => x.id === id);
    assert.match(p('andar').pc(c), /\[I\]/);
    assert.match(p('recarregar').pc(c), /\[P\]/);
    for (const x of [...M.PASSOS, ...M.OCASIOES]) if (x.quest) {
      const t = typeof x.quest === 'function' ? x.quest(c) : x.quest;
      assert.ok(t.length <= 52, `"${t}" tem ${t.length} letras: não cabe em duas linhas`);
      assert.doesNotMatch(t, /mouse|tecla|\[/i);
    }
  });
});

describe('onde fica a missão', () => {
  const m = () => ({ eu: { x: 0, z: 0 }, inimigos: [{ x: 50, z: 0 }, { x: 0, z: 40 }], bases: [{ x: 300, z: 0 }, { x: 90, z: 0 }],
    torre: { x: 1, z: 1 }, colosso: { x: 2, z: 2 }, visitante: { x: 3, z: 3 } });
  it('aponta o alvo de cada missão, e nenhum quando não há lugar', () => {
    const k = m();
    assert.equal(M.alvoDaMissao(0, k), k.inimigos[1]);
    assert.equal(M.alvoDaMissao(1, k), k.bases[1]);
    assert.deepEqual([2, 3, 4].map(i => M.alvoDaMissao(i, k)), [k.torre, k.colosso, k.visitante]);
    assert.equal(M.alvoDaMissao(5, k), null);
    assert.equal(M.alvoDaMissao(0, { ...k, inimigos: [] }), null);
  });
  it('não troca de inimigo por um pouco mais perto, e larga o que morreu', () => {
    const k = m();
    assert.equal(M.alvoDaMissao(0, k, k.inimigos[0]), k.inimigos[0]);
    k.inimigos[1].z = 20;
    assert.equal(M.alvoDaMissao(0, k, k.inimigos[0]), k.inimigos[1]);
    assert.equal(M.alvoDaMissao(0, k, { x: 1, z: 0 }), k.inimigos[1]);
  });
  it('no morro, ou com o alarme dele ligado, o objetivo é o dele: o chefe, quem falta, o baú; fora dele, a missão da vez', () => {
    const soldado = (x, y, z) => ({ alive: true, group: { position: { x, y, z } } }), chefe = { vai: true, acorda: false, e: soldado(7, 0, 7), vivo() { return this.vai; }, acordado() { return this.vai && this.acorda; } };
    const morro = { dominado: false, tropa: [soldado(30, 0, 0), soldado(0, 12, 20), soldado(0, 0, 90)], bau: { x: 5, z: 6, cheio: true }, get restam() { return this.tropa.filter(e => e.alive).length + (chefe.vai ? 1 : 0); } };
    const eu = { x: 0, y: 0, z: 0 }, casa = { x: 1, z: 2 }, objetivo = M.criarObjetivoDoMorro(), ler = (dentro, alarme) => { const o = objetivo({ eu, dentro, alarme, morro, chefe, casa }); return o && [o.etapa, o.texto, o.alvo]; };
    assert.equal(ler(false, false), null, 'longe dali, a missão é a da vez');
    assert.deepEqual(ler(true, false), ['chefe', 'Suba até a mansão e derrube o chefe', casa]);
    assert.deepEqual(ler(false, true)[0], 'chefe', 'fugindo com o alarme ligado ainda é o assalto');
    chefe.acorda = true; assert.equal(ler(true, true)[2], chefe.e.group.position, 'acordado ele sai da sala, e a estrela vai com ele');
    chefe.vai = false; assert.deepEqual(ler(true, true), ['caca', 'Cace os 3 que faltam no morro', morro.tropa[0].group.position]);
    /* o de cima da laje está a 20 m no mapa, e não é o mais perto; e a estrela não pula por pouco */
    eu.z = 8; assert.equal(ler(true, true)[2], morro.tropa[0].group.position, 'trocou de guarda por um pouco mais perto');
    morro.tropa[0].alive = false; assert.deepEqual(ler(true, true), ['caca', 'Cace os 2 que faltam no morro', morro.tropa[1].group.position]);
    morro.tropa[1].alive = false; assert.equal(ler(true, true)[1], 'Cace o último que falta no morro');
    morro.tropa[2].alive = false; morro.dominado = true; assert.deepEqual(ler(true, false), ['bau', 'Abra o baú da mansão', morro.bau]);
    assert.equal(ler(false, false), null, 'saiu do morro dominado e a missão não voltou');
    morro.bau.cheio = false; assert.equal(ler(true, false), null, 'baú aberto, e a tela ainda manda abrir');
  });
  it('a estrela encosta na borda quando está longe, na direção certa', () => {
    const onde = alvo => { let p; const nada = () => {}; M.pintarEstrela({ save: nada, restore: nada, rotate: nada, beginPath: nada, lineTo: nada,
      closePath: nada, stroke: nada, fill: nada, translate: (x, y) => { p = [x, y]; } }, 84, 95, { x: 0, z: 0 }, alvo, 0); return p; };
    assert.deepEqual(onde({ x: 47.5, z: 0 }), [42, 0]);
    const [x, y] = onde({ x: 0, z: -400 });
    assert.ok(Math.abs(x) < 1e-9 && Math.abs(y + 84 * 0.8) < 1e-9, `${x}, ${y}`);
  });
  it('chefe já visto: a estrela não tapa o losango dele nem sai do radar, de qualquer lado e em qualquer giro', () => {
    let piorSobra = 99, maisFora = 0;
    for (let yaw = -3; yaw <= 3; yaw += 0.5) for (let a = 0; a < 6.28; a += 0.26) for (const d of [0, 20, 50, 60, 95, 300]) {
      /* só as contas do ctx: onde caiu o centro da estrela, na tela */
      let px = 0, py = 0, g = yaw; const nada = () => {}, alvo = { x: Math.cos(a) * d, z: Math.sin(a) * d };
      M.pintarEstrela({ save: nada, restore: nada, beginPath: nada, lineTo: nada, closePath: nada, stroke: nada, fill: nada, rotate: r => { g += r; },
        translate: (x, y) => { px += x * Math.cos(g) - y * Math.sin(g); py += x * Math.sin(g) + y * Math.cos(g); } }, 84, 95, { x: 0, z: 0 }, alvo, yaw, true);
      const ly = Math.min(d / 95 * 84, 84 * 0.84) * Math.sin(a + yaw);      // o losango: 11 × 14 px (game.js, MiniMap)
      const estrela = py > ly ? [py - 8.5, ly + 7] : [ly - 7, py + 6.9]; piorSobra = Math.min(piorSobra, estrela[0] - estrela[1]); maisFora = Math.max(maisFora, Math.abs(py) + 8.5, Math.abs(px) + 8.5);
    }
    assert.ok(piorSobra >= 0, `a estrela cobre ${(-piorSobra).toFixed(1)} px do losango`); assert.ok(maisFora <= 84, `a estrela passa ${(maisFora - 84).toFixed(1)} px da borda do radar`);
  });
});
