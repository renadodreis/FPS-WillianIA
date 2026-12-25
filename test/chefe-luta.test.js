/* ================================================================
   A LUTA COM O DONO DO MORRO (js/chefe.js), na mansão de verdade (js/favela.js), com os
   soldados de js/enemies.js e a guarnição de js/guarnicao.js.

   O dono pediu "o Boss dentro da mansão no ponto mais alto, com colete e mais vida", e a
   régua da frente é difícil e justo: 25 a 45 s com fuzil, e morrer tem de parecer culpa de
   quem morreu. Por isso a luta é medida dos dois lados: quem desvia da reta vermelha e sai
   do círculo vence; quem fica parado perde. O jogador é o de test/helpers/luta-chefe.js.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { morroReal, subida, andar } = require('./helpers/morro-node');
const { noChefe, lutar } = require('./helpers/luta-chefe');
const { importar } = require('./helpers/pve-mundo');

let M, CLASSE, VIDA, COLETE;
before(async () => { M = await morroReal(); ({ CLASSE } = await importar('corpos.js')); ({ VIDA, COLETE } = await importar('chefe.js')); });
const HALL = { x: 527, y: 53.18, z: 24.8 }, PORTA = { x: 527.4, y: 56.48, z: 22.6 }, JANELA = { x: 531.6, y: 56.48, z: 33.4 }, LONGE = { x: 500, y: 50, z: 29 };
const mediana = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const plano = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const mansao = () => M.morro.casas.find(c => c.id === 'MANSAO');
/* o chefe sozinho (mas o morro ainda tem gente), com um jogador que o teste põe onde quer e que não morre */
async function palco(op = {}) {
  const P = await noChefe(M, { guardas: 0, ...op });
  P.player.health = P.player.maxHealth = 1e9; P.restam = 9;
  P.em = q => P.por(q.x, q.z, q.y);
  P.fere = (n, seg = 0) => { const e = P.C.e; e.damage(n, e.group.position.clone(), new P.THREE.Vector3(1, 0, 0), false); if (seg) P.andar(seg); };
  P.dele = () => P.golpes.filter(g => g[2] === 'chefe').reduce((a, g) => a + g[1], 0);
  P.titulos = () => P.avisos.map(a => a.titulo);
  return P;
}
/* o que está desenhado na malha que acende: o ponto em que a reta bate é a primeira peça, e
   a seguir vêm os trechos dela. `grossa`: em graus, a largura do que passa mais perto do olho */
function reta(P) {
  const luz = P.C.malhas[0], m = new P.THREE.Matrix4(), e = m.elements, olho = P.player.pos.clone(), q = new P.THREE.Vector3(), z = new P.THREE.Vector3(); olho.y += 1.62;
  if (!luz.visible || luz.count < 2) return null;
  let comprida = 0, grossa = 0;
  for (let i = 1; i < luz.count; i++) {
    luz.getMatrixAt(i, m); const L = Math.hypot(e[8], e[9], e[10]), w = Math.hypot(e[0], e[1], e[2]);
    if (Math.abs(w - Math.hypot(e[4], e[5], e[6])) > 1e-4) break;                             // daí em diante é o anel da granada
    q.setFromMatrixPosition(m).sub(olho); z.set(e[8], e[9], e[10]).divideScalar(L); comprida += L;
    q.addScaledVector(z, Math.max(-L / 2, Math.min(L / 2, -q.dot(z)))); grossa = Math.max(grossa, w / q.length() * 180 / Math.PI);
  }
  if (comprida < 0.5) return null;
  luz.getMatrixAt(0, m); return { fim: new P.THREE.Vector3().setFromMatrixPosition(m), comprida, grossa };
}

describe('O dono do morro', () => {
  it('passeia pela sala do alto, de colete, até alguém entrar na casa dele, feri-lo ou ser o último', async () => {
    const e0 = (await palco()).C.e;
    assert.equal(e0.maxHp, VIDA); assert.equal(e0.colete, COLETE); assert.ok(e0.corpo.classe & CLASSE.BLINDAGEM && e0.corpo.classe & CLASSE.CHEFE);
    const jeitos = { entrar: P => P.em(HALL), 'chegar à sacada': P => P.em({ x: 523.6, y: 56.48, z: 22 }), ferir: P => P.fere(1), sobrar: P => { P.restam = 1; } };
    for (const [nome, faz] of Object.entries(jeitos)) {
      const P = await palco(), s = M.morro.chefe.sala, p = P.C.e.group.position; P.em(LONGE);
      let andou = 0; const casa = p.clone();
      P.andar(40, () => { andou = Math.max(andou, plano(p, casa)); assert.ok(p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1 && Math.abs(p.y - s.y) < 0.1, 'saiu da sala dele'); });
      assert.ok(!P.C.acordado(), 'acordou sozinho'); assert.equal(P.tracos.filter(q => plano(q.a, p) < 1).length, 0, 'atirou dormindo');
      faz(P); P.andar(0.5); assert.ok(P.C.acordado(), `não acordou ao ${nome}`);
      assert.ok(P.avisos.some(a => /ERROU DE CASA/.test(a.titulo) && /quebre o colete/.test(a.sub)), 'acordou sem dizer por onde começar');
    }
  });

  /* a 12 m da casa, "MANSÃO DO CHEFE" dava lugar a "ERROU DE CASA!" em 1,5 a 2,8 s; e quem entrava
     pela garagem via a barra cheia por 25 s sem saber em que andar ele estava */
  it('a tela diz de quem é a casa a tempo de se ler, em que andar ele está, e dos seguranças uma vez só', async () => {
    for (const nome of ['escadaria', 'norte', 'sul', 'campinho']) {
      const P = await palco({ onde: { x: 380, z: 25 }, guardas: 6 }), rota = await subida(M, nome); P.andar(0.2); P.em(rota[0]); let i = 0;
      P.andar(120, (t, dt) => { if (andar(P, rota[i], 8.6, dt)) i++; return i < rota.length && !P.C.acordado(); });
      const mansao = P.avisos.findIndex(a => a.titulo === 'MANSÃO DO CHEFE'), errou = P.avisos.findIndex(a => /ERROU DE CASA/.test(a.titulo)); assert.ok(mansao >= 0 && errou > mansao, `${nome}: ${P.titulos()}`);
      const s = P.avisos[errou].t - P.avisos[mansao].t; assert.ok(s > 3, `${nome}, correndo: "MANSÃO DO CHEFE" teve ${s.toFixed(1)} s`);
    }
    for (const [onde, diz] of [[HALL, /andar de cima/], [{ x: 530, y: 59.8, z: 24 }, /andar de baixo/], [PORTA, /^DONO DO MORRO/], [{ x: 523.6, y: 56.48, z: 22 }, /^DONO DO MORRO/], [LONGE, /alto da mansão/]]) {
      const P = await palco({ guardas: 8 }); P.em(onde); assert.ok(Math.abs(P.player.pos.y - onde.y) < 0.5, `cenário: pisou em ${P.player.pos.y}`); P.andar(1); P.fere(1); P.andar(0.5);      // de longe e de cima da laje quem o acorda é o tiro
      const { sub } = P.avisos.find(a => /ERROU DE CASA/.test(a.titulo)); assert.match(sub, diz); assert.ok(sub.length <= 69, `${sub.length} letras: a faixa quebra em duas linhas no celular`);
      P.fere(COLETE); P.andar(1.5); P.fere(VIDA * 0.41); P.andar(14); P.fere(VIDA * 0.31); assert.equal(P.C.fase, 3);
      assert.equal(P.avisos.filter(a => /segurança/.test(a.sub || '')).length, 1, `dos seguranças a tela falou: ${P.avisos.map(a => a.sub).filter(x => /segurança/.test(x)).join(' | ')}`);
    }
  });

  it('com fuzil a luta dura de 25 a 45 s para quem joga direito, e ele vence; parado ninguém vence, nem com a mão firme e colete cheio', async () => {
    const lutas = async (n, op, mundo) => { const L = []; for (let s = 1; s <= n; s++) L.push(lutar(await noChefe(M, { semente: s, ...mundo }), { semente: s, comeco: HALL, ...op })); return L; };
    const bom = await lutas(8, { erro: 1.7, reacao: 0.25, desvio: 0.25 }), comum = await lutas(12);
    const parado = await lutas(4, { parado: true, ate: 60, comeco: PORTA }, { guardas: 0 }), firme = await lutas(4, { parado: true, ate: 60, comeco: PORTA, erro: 1.1, reacao: 0.2 }, { guardas: 0, armadura: 100 });
    /* de tocaia no hall ele leva 80 s para dar com o jogador; na janela, 45 */
    const hall = await lutas(5, { parado: true, ate: 130 }, { guardas: 0 }), janela = await lutas(5, { parado: true, ate: 100, comeco: JANELA, erro: 1.1, reacao: 0.2 }, { guardas: 0, armadura: 100 });
    const conta = L => L.map(f => `${f.venceu ? 'V' : 'M'}${f.dura.toFixed(0)}s/${f.dano}`).join(' ');
    const dura = L => mediana(L.filter(f => f.venceu).map(f => f.dura));
    assert.ok(bom.filter(f => f.venceu).length >= 6, 'quem atira bem: ' + conta(bom)); assert.ok(comum.filter(f => f.venceu).length >= 8, 'o comum: ' + conta(comum));
    assert.ok(dura(comum) >= 25 && dura(comum) <= 45, `o comum leva ${dura(comum).toFixed(0)} s: ${conta(comum)}`);
    assert.ok(dura(bom) >= 20 && dura(bom) < dura(comum) + 5, `quem atira bem leva ${dura(bom).toFixed(0)} s: ${conta(bom)}`);
    assert.ok(mediana(comum.map(f => f.dano)) > 90, 'passeio: ' + conta(comum));
    /* com 150 de vida ele fugia para o jardim, e quem tinha a mão firme e não saía da porta ficava ali o resto da
       partida, sem vencer nem perder. Agora a granada entra rolando, sem que ele apareça */
    assert.ok(![...parado, ...firme].some(f => f.venceu), `parado venceu: ${conta(parado)} | ${conta(firme)}`); assert.ok([...parado, ...firme].filter(f => f.morreu).length >= 7, `parado sobreviveu 60 s: ${conta(parado)} | ${conta(firme)}`);
    /* saindo à procura, ele dava com quem esperava na mira, e ali morria: 7 de 12 no hall, 12 de 12 na janela com a mão firme */
    assert.ok(hall.filter(f => f.morreu).length >= 4 && janela.filter(f => f.morreu).length >= 4, `de tocaia ele é presa fácil: hall ${conta(hall)} | janela ${conta(janela)}`);
  });

  it('a reta vermelha mostra de onde e para onde ele vai atirar, quase um segundo antes, e quem anda de lado sai dela', async () => {
    const dano = {};
    for (const anda of [false, true]) {
      const P = await palco({ semente: 3 }), p = P.C.e.group.position; P.em(PORTA); let aviso = null, tiros = 0, lado = 1, avisos = 0;
      P.andar(45, (t, dt) => {
        const r = reta(P), novo = P.tracos.length > tiros && P.tracos[tiros];
        if (r) { if (!aviso) aviso = { desde: t }; aviso.fim = r.fim; aviso.em = t; assert.ok(r.grossa < 0.8, `a reta que vem para o olho tem ${r.grossa.toFixed(1)}° de largura na tela`); }
        else if (novo && aviso) {
          avisos++; assert.ok(aviso.em - aviso.desde > 0.85 && t - aviso.em < 0.1, `avisou por ${(aviso.em - aviso.desde).toFixed(2)} s`);
          const graus = novo.b.clone().sub(novo.a).angleTo(aviso.fim.sub(novo.a)) * 180 / Math.PI; assert.ok(graus < 6.5, `a bala saiu a ${graus.toFixed(1)}° da reta`);
          aviso = null;
        } else if (aviso && t - aviso.em > 0.1) aviso = null;
        tiros = P.tracos.length;
        P.C.estado.granadaEm = t + 9;                        // aqui se mede a bala
        if (!anda || !(P.C.e.avisoAte || P.C.e.burstLeft) || P.C.e.avisoAte - t > 0.75) return;
        const d = Math.max(1, plano(p, P.player.pos)), q = P.player.pos, x = q.x, z = q.z; q.x += (p.z - z) / d * lado * 4.6 * dt; q.z -= (p.x - x) / d * lado * 4.6 * dt; P.S.collide(q, 0.42, 1.7);
        if (Math.hypot(q.x - x, q.z - z) < 2 * dt) lado = -lado;
      });
      assert.ok(avisos >= 5, `${avisos} rajadas em 45 s`); dano[anda] = P.dele() / avisos;
    }
    assert.ok(dano[false] > 40, `parado leva ${dano[false].toFixed(0)} por rajada`);
    assert.ok(dano[true] < dano[false] * 0.5, `andando leva ${dano[true].toFixed(0)}, parado ${dano[false].toFixed(0)}`);
  });

  it('quem fica no mesmo lugar recebe a granada: avisa, desenha o círculo, dá mais de 2 s, e a parede segura', async () => {
    const leva = { fica: 0, sai: 0, parede: 0, voa: 0 };
    for (const jeito of Object.keys(leva)) {
      const P = await palco({ semente: 2 }); P.em(PORTA); let visto = null, foge = 0;
      P.andar(40, (t, dt) => {
        const G = P.C.granada;
        if (G.viva && visto === null) { visto = t; assert.ok(P.titulos().some(x => /GRANADA/.test(x)), 'jogou sem avisar'); assert.ok(plano(G.para, P.player.pos) < 1.2, 'mirou em outro lugar'); }
        if (visto !== null && jeito === 'sai' && t - visto > 0.6 && foge < 5) { P.player.pos.z -= 4.5 * dt; foge += 4.5 * dt; P.player.pos.x += (527.4 - P.player.pos.x) * 0.2; }
        if (visto !== null && jeito === 'parede') P.em({ x: 529.4, y: 56.48, z: 19.9 });       // do outro lado da parede da sala, a 3 m
        P.state.flying = visto !== null && jeito === 'voa';                                    // decolou; player.pos fica no chão, debaixo do helicóptero
        return !P.estouros.length;
      });
      assert.ok(P.estouros.length, 'quarenta segundos parado e nenhuma granada'); assert.ok(P.estouros[0].t - visto > 2, `${(P.estouros[0].t - visto).toFixed(2)} s para fugir`);
      leva[jeito] = P.golpes.filter(g => g[2] === 'granada').reduce((a, g) => a + g[1], 0);
      if (jeito === 'parede') assert.ok(plano(P.estouros[0].p, P.player.pos) < 4, 'longe demais: o caso não mede a parede');
    }
    assert.ok(leva.fica > 50 && leva.fica < 100, `quem fica leva ${leva.fica}`); assert.equal(leva.sai, 0); assert.equal(leva.parede, 0, 'atravessou a parede'); assert.equal(leva.voa, 0, 'estourou em quem já tinha decolado');
    /* quem anda não recebe nenhuma */
    const P = await palco({ semente: 2 }); P.em(PORTA); P.andar(30, t => { P.player.pos.x = 529.4 + 3 * Math.sin(t * 0.9); P.player.pos.z = 23; });
    assert.equal(P.estouros.length, 0, 'granada em quem não parou');
  });

  /* "GRANADA · saia do círculo" saía no começo do gesto. Se ele perdia a linha, ou caía no meio
     dele, o jogador fugia de um círculo que não existia, e o aviso ficava embaixo de O CHEFE CAIU */
  it('o aviso de granada é da granada que saiu da mão: gesto largado, ou chefe morto no meio dele, não avisa', async () => {
    const avisos = P => P.avisos.filter(a => /GRANADA/.test(a.titulo)), noGesto = async () => { const P = await palco({ semente: 2 }); P.em(PORTA); P.andar(40, () => !P.C.estado.gesto); assert.ok(P.C.estado.gesto, 'pré-condição: nenhum gesto em 40 s'); return P; };
    const P = await noGesto(), t0 = P.t; assert.equal(avisos(P).length, 0, 'avisou com a granada ainda na mão');
    P.andar(3, () => !P.C.granada.viva); assert.ok(P.C.granada.viva); const [a] = avisos(P); assert.ok(a && Math.abs(a.t - P.t) < 0.02 && a.t - t0 > 0.6, 'a granada saiu e a tela não disse'); assert.ok(a.vale(), 'o aviso já não vale com a granada no ar');
    P.C.e.colete = 0; P.fere(1e5); assert.ok(!P.C.e.alive && a.vale(), 'ele caiu com a granada no ar: ela estoura do mesmo jeito'); P.andar(4, () => !P.estouros.length);
    assert.ok(P.estouros[0].t - a.t > 2.7, `${(P.estouros[0].t - a.t).toFixed(2)} s do aviso ao estouro`); assert.ok(!a.vale(), 'depois do estouro o aviso ainda vale');
    const morto = await noGesto(); morto.C.e.colete = 0; morto.fere(1e5); assert.ok(!morto.C.e.alive); morto.andar(4); assert.deepEqual([avisos(morto).length, morto.estouros.length], [0, 0], 'morreu com o braço para cima e a tela mandou sair do círculo');
    const tapado = await noGesto(); tapado.S.segBlocked = () => true; tapado.andar(3); assert.deepEqual([avisos(tapado).length, tapado.estouros.length], [0, 0], 'perdeu a linha, largou o gesto e a tela mandou sair do círculo');
  });

  /* a destruição da cidade prende o jogador 12 s: diante dele eram de 231 a 290 de dano sem
     defesa. E a granada que já estava na mão saía no quadro em que a vista voltava */
  it('na destruição da cidade ele espera, sem se curar; a granada que ia lançar não sai, e 2 s depois a briga volta', async () => {
    const P = await palco({ semente: 2 }), e = P.C.e, vida = () => e.health + e.colete; P.em(PORTA); P.andar(4); P.fere(500);
    P.C.estado.granadaEm = 0; P.andar(12, () => !P.C.estado.gesto); assert.ok(P.C.estado.gesto && P.golpes.length > 3, 'cenário: em plena briga, com a granada na mão');
    const golpes = P.golpes.length, tinha = vida(), onde = e.group.position.clone(); P.state.cinematic = true; P.andar(12);
    assert.deepEqual([P.golpes.length - golpes, P.estouros.length, P.C.granada.viva], [0, 0, false], 'feriu quem estava sem comando'); assert.ok(plano(e.group.position, onde) < 1, 'andou enquanto ninguém o via');
    P.state.cinematic = false; const t0 = P.t; P.andar(2); assert.deepEqual([P.golpes.length - golpes, P.C.granada.viva], [0, false], 'nem dois segundos para o jogador se achar'); assert.ok(vida() <= tinha, `curou-se ${vida() - tinha} durante a cinemática`);
    P.andar(8, () => P.golpes.length === golpes); assert.ok(P.golpes.length > golpes, `${(P.t - t0).toFixed(0)} s depois e ele não voltou à briga`);
  });

  it('a 60 % ele muda de lugar pelos caminhos da casa, sem cruzar com o jogador nem sair do terreno, e chama gente em cada fase', async () => {
    const foi = new Set(), c = mansao();
    for (const [onde, semente] of [[JANELA, 1], [{ x: 526.4, y: 56.48, z: 31 }, 2], [PORTA, 3], [{ x: 524, y: 56.48, z: 25 }, 4]]) {
      const P = await palco({ semente, guardas: 6 }), p = P.C.e.group.position, antes = p.clone(); let chamou = 0; const G = P.G, chama = G.reforco; G.reforco = (n, q) => { chamou += n; return chama(n, q); };
      P.em(onde); P.andar(1); assert.equal(P.C.fase, 1); P.fere(COLETE); P.andar(1.5); P.fere(VIDA * 0.41);
      assert.equal(P.C.fase, 2); const para = P.C.estado.indo; assert.ok(para, `com o jogador em ${onde.x}, ${onde.z} não achou para onde ir`);
      antes.copy(p); const saiu = P.t; let perto = 99, em = P.t, preso = 0;
      P.andar(20, (t, dt) => {
        assert.ok(p.distanceTo(antes) < 9 * dt, `pulou ${p.distanceTo(antes).toFixed(2)} m num quadro`); antes.copy(p);
        assert.ok(Math.abs(p.y - P.groundAt(p.x, p.z, p.y + 0.3)) < 0.4, 'fora do chão'); assert.ok(p.x > c.x0 - 5 && p.x < c.x1 && p.z > c.z0 - 1 && p.z < c.z1 + 24, `saiu para ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
        if (P.C.estado.indo) { em = t; if (Math.abs(p.y - P.player.pos.y) < 2) perto = Math.min(perto, plano(p, P.player.pos)); if (P.C.e.preso) preso += dt; }
      });
      assert.ok(!P.C.estado.indo, `não chegou a ${para} em 20 s`); assert.equal(P.C.lugar, para); foi.add(para);
      assert.ok(perto > 2.2, `passou a ${perto.toFixed(1)} m do jogador`); assert.ok(preso < 1.5, `${preso.toFixed(1)} s preso indo para ${para}`);
      P.fere(VIDA * 0.31); assert.equal(P.C.fase, 3); assert.equal(chamou, 6, 'dois seguranças por fase');
      assert.ok(P.titulos().filter(t => /^“/.test(t)).length === 3, 'uma fala por fase');
      const leva = em - saiu; assert.ok(leva < (para === 'sacada' ? 4 : 11), `${leva.toFixed(1)} s até ${para}: rodou a casa`);
    }
    assert.ok(foi.has('cobertura') && foi.size >= 2, [...foi].join());
    /* quem o derruba depressa no lugar novo o faz correr de novo; a corrida (8 s até a cobertura) não conta como briga */
    for (const brigou of [1, 10]) {
      const P = await palco({ semente: 3 }); P.em(JANELA); P.andar(1); P.fere(COLETE); P.andar(1.5); P.fere(VIDA * 0.41); assert.equal(P.C.estado.indo, 'cobertura');
      P.andar(15, () => !!P.C.estado.indo); assert.equal(P.C.lugar, 'cobertura'); P.andar(brigou); P.fere(VIDA * 0.31);
      assert.equal(P.C.fase, 3); assert.equal(!!P.C.estado.indo, brigou === 1, `${brigou} s depois de chegar, ${P.C.estado.indo ? 'correu' : 'ficou'}`);
    }
  });

  /* enquanto ele corre para o lugar novo a vida não cai do limiar. Quem ficava 4,5 s na escada
     da cobertura o derrubava ao lado dela, e ali ele empurrava a parede para sempre: 359 tiros
     sem efeito em 40 s, e a luta não tinha fim */
  it('quem lhe toma a escada, ou corre colado nele, não o deixa correndo para sempre: ele dá a volta ou briga onde está, e morre', async () => {
    const grade = (await importar('paredes.js')).criarConsultaParedes(M.paredes).empurrar;
    const naEscada = x => P => { const q = P.player.pos; q.set(x, P.groundAt(x, 13.9, 56.5 + (x - 526.6) * 0.56 + 0.3), 13.9); };
    const colado = (P, dt) => { const p = P.C.e.group.position, q = P.player.pos, d = plano(p, q) || 1, k = Math.min(1, 7 * dt / d), g = P.groundAt(q.x + (p.x - q.x) * k, q.z + (p.z - q.z) * k, q.y + 0.1); if (Math.abs(g - q.y) < 1.3) { q.x += (p.x - q.x) * k; q.z += (p.z - q.z) * k; q.y = g; P.S.collide(q, 0.42, 1.7); } };
    for (const [nome, semente, ate, faz] of [['6 s na escada, e volta para a sala', 3, 8.5, naEscada(530)], ['não sai da escada', 1, 99, naEscada(530)], ['6 s no pé da escada, e some', 3, 8.5, naEscada(528.5)], ['colado nele', 5, 99, colado]]) {
      const P = await palco({ semente }), e = P.C.e; P.S.collide = grade; P.em(JANELA); P.andar(1); P.fere(COLETE); P.andar(1.5); P.fere(VIDA * 0.41);
      assert.equal(P.C.estado.indo, 'cobertura', nome); const t0 = P.t; let desde = P.t, pior = 0, tiro = 0, perdidos = 0, morreu = null;
      P.andar(60, (t, dt) => {
        const s = t - t0; if (!e.alive) { morreu = s; return false; }
        if (P.C.estado.indo) pior = Math.max(pior, t - desde); else desde = t;
        if (s > 2.5 && s < ate) faz(P, dt); else if (s >= ate) P.em(/some/.test(nome) ? LONGE : { x: 527.5, y: 56.48, z: 28 });
        if (s > 2.5 && t > tiro) { tiro = t + 0.1; const antes = e.health; P.fere(26); if (e.health === antes) perdidos++; }
        return true;
      });
      assert.ok(pior < 16.5, `${nome}: ${pior.toFixed(0)} s correndo, ${perdidos} tiros sem efeito`); assert.ok(morreu !== null, `${nome}: não morre em 60 s, com ${perdidos} tiros sem efeito`);
      if (/não sai/.test(nome)) assert.ok(P.titulos().includes('ELE DEU A VOLTA') && P.avisos.some(a => /sacada|jardim/.test(a.sub || '')), 'foi para outro lugar e a tela seguiu dizendo que ele subiu para a cobertura');
    }
  });

  /* e quem só fica de pé na passagem: ele empurrava o jogador, ou a parede ao lado da porta, até
     o fim do prazo */
  it('com o jogador de pé na passagem, em poucos segundos ele acha outro jeito ou volta a brigar', async () => {
    for (const [chefe, jogador, y] of [[[526.6, 30.4], [527.4, 28.8], 56.48], [[528.2, 30.4], [527.4, 28.8], 56.48], [[525.7, 27.8], [528.7, 26.6], 56.48]]) for (const para of ['cobertura', 'sacada', 'jardim']) {
      const P = await palco({ semente: 1 }), e = P.C.e, S = () => P.C.estado; P.em(JANELA); P.andar(1); P.fere(COLETE); P.andar(1.5); P.fere(VIDA * 0.41); assert.ok(S().indo);
      e.group.position.set(chefe[0], y, chefe[1]); P.em({ x: jogador[0], y, z: jogador[1] }); S().indo = para; const t0 = P.t; let livre = null;
      P.andar(14, t => { if (!S().indo) livre = t - t0; return livre === null; });
      assert.ok(livre !== null && livre < 10, `de ${chefe} para ${para}, com o jogador em ${jogador}: ${livre === null ? 'segue correndo há 14 s' : livre.toFixed(1) + ' s'}`);
    }
  });

  it('o colete segura 300 antes da carne, quebra à vista e o deixa zonzo; sem ele o corpo aparece', async () => {
    const P = await palco(), e = P.C.e; P.em(PORTA); P.andar(6); P.C.estado.granadaEm = 1e9;
    P.fere(COLETE - 1); assert.equal(e.health, VIDA); assert.ok(e.corpo.classe & CLASSE.BLINDAGEM); assert.ok(!P.titulos().some(t => /COLETE/.test(t)));
    P.fere(26); assert.ok(e.colete <= 0 && !(e.corpo.classe & CLASSE.BLINDAGEM), 'o colete quebrado continua no corpo'); assert.ok(e.corpo.classe & CLASSE.CHEFE);
    assert.ok(P.titulos().some(t => /COLETE/.test(t)));
    P.andar(1 / 60); const cacos = P.C.malhas[1]; assert.ok(cacos.visible && cacos.count >= 15, 'quebrou sem um caco');
    const tiros = P.tracos.length; P.andar(0.9); assert.equal(P.tracos.length, tiros, 'atirou zonzo');
    /* e deixa munição: perder por ter ficado sem bala não é culpa de quem perdeu */
    const caixa = P.bolsa.actives().filter(i => i.type === 'ammo' && plano(i.root.position, PORTA) > 3); assert.equal(caixa.length, 1); const tinha = P.arma.reserve, q = caixa[0].root.position, pc = e.group.position;
    const fora = Math.abs((q.x - PORTA.x) * (pc.z - PORTA.z) - (q.z - PORTA.z) * (pc.x - PORTA.x)) / plano(pc, PORTA); assert.ok(plano(q, pc) < 3 && fora > 0.8, `a caixa caiu a ${fora.toFixed(1)} m da linha de quem olha para ele: tapa o chefe zonzo`);
    P.em(caixa[0].root.position); P.andar(1); assert.ok(P.arma.reserve >= tinha + 60, `a caixa deu ${P.arma.reserve - tinha} balas`);
    P.andar(9); assert.ok(P.C.malhas[1].count < 5, 'os cacos não somem');
  });

  /* a espera durava a partida toda (o caso media 44 s dela). Com o pedido de que ninguém fique escondido dele por mais de
     25 s, ela tem fim: aí ele desce. A janela encurtou, e as sementes foram de uma para seis */
  it('à espera ele não fica plantado: troca de quina a cada poucos segundos, sem sair do lugar dele; aos 25 s vai ver quem é', async () => {
    let soma = 0; const s = M.morro.chefe.sala, naSala = p => p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1 && Math.abs(p.y - s.y) < 0.4;
    for (let semente = 1; semente <= 6; semente++) {
      const P = await palco({ semente }), p = P.C.e.group.position, quinas = [], fica = p.clone(); P.em(HALL); P.andar(4); let parado = 0, pior = 0, saiu = null;
      P.andar(20.5, (t, dt) => {
        if (p.distanceTo(fica) < 0.3) { parado += dt; pior = Math.max(pior, parado); return; }
        if (parado > 1 && !quinas.some(q => plano(q, fica) < 0.8)) quinas.push(fica.clone());
        fica.copy(p); parado = 0; assert.ok(naSala(p), 'saiu da sala');
      });
      assert.ok(pior < 7, `${pior.toFixed(0)} s no mesmo ponto`); assert.ok(quinas.length >= 2, `só ${quinas.length} pontos em 20 s`); soma += quinas.length;
      P.andar(12, t => { if (!naSala(p)) saiu = t; return saiu === null; }); assert.ok(saiu !== null && saiu < 33, `aos ${P.t.toFixed(0)} s com alguém no térreo ele ainda está na sala`);
      assert.ok(P.avisos.some(a => /CADÊ/.test(a.titulo) && a.t > 24 && a.t < 26), 'desceu sem dizer nada, ou fora da hora');
    }
    assert.ok(soma >= 15, `${soma} pontos nas seis esperas`);
  });

  /* js/enemies.js só avisa do barulho quem está de patrulha: acordado, o chefe não ouvia tiro
     nenhum, e quem dava a volta na casa atirava nas costas dele (132° de erro, em média) */
  it('acordado, ele ouve o tiro de quem sumiu da vista e se vira para lá; calado, ninguém lhe conta onde está', async () => {
    for (const semente of [1, 2]) {
      const P = await palco({ semente }), e = P.C.e, p = e.group.position, erro = () => { const r = Math.atan2(P.player.pos.x - p.x, P.player.pos.z - p.z) - e.yaw; return Math.abs(Math.atan2(Math.sin(r), Math.cos(r))) * 180 / Math.PI; };
      const olhar = atira => { let soma = 0, n = 0, prox = 0; const t0 = P.t; P.andar(5, t => { if (atira && t > prox) { prox = t + 0.5; P.tiro.pos.copy(P.player.pos); P.tiro.t = t; } if (t - t0 > 1) { soma += erro(); n++; assert.ok(e.losT < t0 + 0.3, 'ele o vê: o caso não mede o ouvido'); } }); return soma / n; };
      P.em(PORTA); P.andar(2); P.em({ x: 540, y: 53.2, z: 30 });                       // atrás da casa, um andar abaixo
      const calado = olhar(false), atirando = olhar(true);
      assert.ok(calado > 45, `sem barulho ele já olhava para o lado certo (${calado.toFixed(0)}°): sabe sem ter como`); assert.ok(atirando < 20, `atirou por 5 s e ele olhava ${atirando.toFixed(0)}° para o lado`);
    }
  });

  /* quem se calava numa quina da casa ficava em paz o resto da partida: em 37 de 49 esconderijos, 90 s
     sem uma granada nem um passo dele. `some`: visto na sala, sai pela porta para o corredor (é a última
     coisa que ele vê), e daí em diante está parado e mudo em `onde` */
  const some = async (onde, semente, seg, cada = () => {}) => {
    const P = await palco({ semente }), e = P.C.e, olho = new P.THREE.Vector3(), peito = new P.THREE.Vector3(); P.em(PORTA); P.andar(2); assert.ok(e.losT > P.t - 0.3, 'cenário: ele não viu o jogador na sala');
    P.em({ x: 532.5, y: 56.48, z: 18.3 }); P.andar(0.6); assert.ok(e.losT < P.t - 0.3, 'cenário: o corredor está à vista'); P.em(onde);
    const F = { P, granada: null, chamou: null, saiu: null, achou: null, golpe: null, passos: [] }, t0 = P.t, s0 = M.morro.chefe.sala, ng = P.golpes.length;
    P.andar(seg, (t, dt) => {
      const s = t - t0, p = e.group.position; F.passos.push(p.x, p.y, p.z);
      if (F.granada === null && P.C.granada.viva) F.granada = s;
      if (F.chamou === null && P.avisos.some(a => /CADÊ VOCÊ/.test(a.titulo))) F.chamou = s;
      if (F.saiu === null && (p.x < s0.x0 || p.x > s0.x1 || p.z < s0.z0 || p.z > s0.z1)) F.saiu = s;
      olho.set(p.x, p.y + 1.7 * 1.18, p.z); peito.set(P.player.pos.x, P.player.pos.y + 1.62, P.player.pos.z);
      if (F.achou === null && s > 1 && !P.S.segBlocked(olho, peito) && olho.distanceTo(peito) < 40) F.achou = s;
      if (F.golpe === null && P.golpes.length > ng && P.golpes[P.golpes.length - 1][2] === 'chefe') F.golpe = s;
      return cada(F, s, dt);
    });
    return F;
  };
  const GARAGEM = { x: 530.4, y: 53.18, z: 16 }, QUINTAL = { x: 524.1, y: 53.1, z: 6.5 }, ESCONDE = { garagem: GARAGEM, cozinha: { x: 528.5, y: 53.18, z: 31.6 }, quintal: QUINTAL, corredor: { x: 535.1, y: 56.48, z: 18.2 }, 'canto da laje': { x: 526.4, y: 59.78, z: 34.2 }, 'beco do lado': { x: 521.6, y: 51.7, z: 27 } };
  it('quem some e se cala tem 15 s em paz; depois vem a granada onde ele sumiu, ou ele vem, e acha quem ficou na casa', async () => {
    for (const [nome, onde] of Object.entries(ESCONDE)) for (const semente of [1, 2]) {
      const F = await some(onde, semente, 100, G => G.golpe === null), agiu = Math.min(F.granada ?? 99, F.chamou ?? 99), { P } = F;
      assert.ok(agiu > 13, `${nome}: ${agiu.toFixed(1)} s de sossego: não dá para sarar`); assert.ok(agiu < 25, `${nome}: ${agiu.toFixed(0)} s escondido, sem uma granada nem um passo dele`);
      assert.ok(F.saiu < 32, `${nome}: disse que vinha, e aos ${(F.saiu ?? 100).toFixed(0)} s ainda está na sala`);
      assert.ok(F.achou !== null, `${nome}: 100 s procurando e não achou`); assert.ok(F.golpe !== null && F.golpe - F.achou > 1.2, `${nome}: do primeiro olhar ao primeiro tiro, ${(F.golpe - F.achou).toFixed(1)} s`);
      /* anda, de arma na mão: correndo a 5,6 m/s ele chega junto com o aviso */
      const seg = f => Math.round(f * 60) * 3, vel = []; for (let i = seg(F.chamou + 1); i + 30 * 3 < seg(F.achou); i += 30 * 3) vel.push(Math.hypot(F.passos[i + 90] - F.passos[i], F.passos[i + 92] - F.passos[i + 2]) / 0.5);
      if (vel.length) assert.ok(Math.max(...vel) < 3.9, `${nome}: procurando a ${Math.max(...vel).toFixed(1)} m/s`);
      const chama = P.avisos.find(a => /CADÊ VOCÊ/.test(a.titulo)); assert.ok(chama && chama.titulo.length <= 17 && chama.sub.length <= 69, `${nome}: ele saiu atrás do jogador e a tela não disse, ou não cabe`);
      /* a que cai no corredor, um andar acima de quem está na garagem, não é para ele sair de círculo nenhum */
      for (const a of P.avisos.filter(a => /GRANADA/.test(a.titulo))) { const q = P.estouros.find(q => q.t > a.t); assert.ok(!q || (plano(q.p, P.player.pos) < 10 && Math.abs(q.p.y - P.player.pos.y) < 2.6), `${nome}: "saia do círculo" de uma granada a ${q && q.p.distanceTo(P.player.pos).toFixed(1)} m`); }
    }
  });

  /* quem espera na mira da porta não o vê: a granada cai do lado de dentro e rola até ele. Sem rolar, da sacada e do
     corredor não havia arco que servisse, e ele aparecia para levar tiro. Caindo só nos nós do caminho, no hall e na
     janela também não: ali quem esperava de tocaia vencia sempre. `meia`: a granada tem 19 cm de grossura */
  it('contra quem o espera na mira da porta, a granada entra rolando antes dele, sem atravessar parede', async () => {
    const RUA = { x: 523.4, y: 52.4, z: 39.6 }, PONTA = { x: 522.9, y: 56.48, z: 33.5 }, meia = [-0.09, 0, 0.09];
    for (const [nome, onde, de] of [['do corredor', PORTA, { x: 535.1, y: 56.48, z: 18.2 }], ['da ponta da sacada', PORTA, PONTA], ['da ponta da sacada, na janela', JANELA, PONTA], ['da varanda de baixo, no hall', HALL, RUA]]) {
      const P = await palco({ semente: 2 }), p = P.C.e.group.position, G = P.C.granada, olho = new P.THREE.Vector3(), alvo = new P.THREE.Vector3(), antes = new P.THREE.Vector3(); P.em(onde); P.andar(7); const t0 = P.t; let saiu = null, longe = 0, passo = 0;
      P.andar(24, t => {
        p.set(de.x, de.y, de.z); olho.set(P.player.pos.x, P.player.pos.y + 1.62, P.player.pos.z); for (const h of [1, 1.7, 2]) assert.ok(P.S.segBlocked(olho, alvo.set(p.x, p.y + h, p.z)), 'cenário: dali se vê o jogador');
        if (!G.viva || t - t0 < 3) return !P.estouros.length;
        if (saiu === null) { saiu = t; antes.copy(G.p); }
        for (const m of meia) assert.ok(!P.S.segBlocked(olho.set(antes.x, antes.y + m, antes.z), alvo.set(G.p.x, G.p.y + m, G.p.z)), `${nome}: atravessou a parede em ${G.p.toArray().map(v => v.toFixed(1))}`);
        passo = Math.max(passo, antes.distanceTo(G.p)); if (G.p.y - P.player.pos.y < 0.2) longe = Math.max(longe, plano(G.p, P.player.pos)); antes.copy(G.p); return true;
      });
      assert.ok(saiu !== null, `${nome}: 24 s, e nenhuma granada em quem o espera`); assert.ok(longe > 1, `${nome}: caiu a ${longe.toFixed(1)} m dele: o caso não mede a que rola`); assert.ok(passo < 0.6, `pulou ${passo.toFixed(1)} m num quadro`);
      const [q] = P.estouros; assert.ok(plano(q.p, P.player.pos) < 0.4, `parou a ${plano(q.p, P.player.pos).toFixed(1)} m dele`); assert.ok(q.t - saiu > 2.7, `${(q.t - saiu).toFixed(1)} s para sair do círculo`);
    }
  });

  /* quem entra e se cala antes de aparecer: ele descia direto para a mira de quem o esperava no hall. A granada vai antes,
     para onde ele o ouviu entrar, que é o que ele sabe: não para onde o jogador foi depois */
  it('quem entrou e ele nunca viu também recebe a granada antes de ele chegar, e onde entrou', async () => {
    for (const semente of [1, 2, 3]) for (const depois of [null, GARAGEM]) {
      const P = await palco({ semente }), e = P.C.e, G = P.C.granada; P.em(HALL); P.andar(2); if (depois) P.em(depois); let saiu = null, onde = 99;
      P.andar(58, t => { if (G.viva) { saiu = t; onde = plano(G.para, HALL); } return saiu === null && e.losT < t - 0.1; });
      assert.ok(saiu !== null && saiu > 25, `semente ${semente}: ${saiu === null ? 'chegou sem mandar a granada' : 'granada aos ' + saiu.toFixed(0) + ' s, antes de a espera acabar'}`);
      assert.ok(onde < 0.6, `ela foi para ${onde.toFixed(1)} m de onde o jogador entrou${depois ? ', e ele já não está lá' : ''}`);
    }
  });

  /* sem trapaça: o que ele sabe é onde o viu por último. Com o jogador em dois lugares diferentes, ele tem de dar os
     MESMOS passos até que um dos dois lhe apareça */
  it('procurando, ele não sabe onde o jogador está: anda igual com o jogador em outro canto, até vê-lo', async () => {
    let juntos = 0;
    for (const semente of [1, 2, 3]) for (const [a, b] of [[GARAGEM, QUINTAL], [ESCONDE.cozinha, QUINTAL], [ESCONDE['canto da laje'], GARAGEM]]) {
      const [A, B] = [await some(a, semente, 60, G => G.achou === null), await some(b, semente, 60, G => G.achou === null)], n = Math.min(A.passos.length, B.passos.length) - 3 * 20;      // o olhar dele pega o ombro antes de o teste ver a cabeça
      let igual = 0; while (igual < n && Math.abs(A.passos[igual] - B.passos[igual]) < 1e-9) igual++;
      assert.ok(igual >= n, `aos ${(igual / 3 / 60).toFixed(1)} s (de ${(n / 180).toFixed(1)}) ele foi para outro lado, sem ter visto ninguém`); juntos = Math.max(juntos, n / 180);
    }
    assert.ok(juntos > 28, `só ${juntos.toFixed(0)} s comparados: ele nem saiu da sala`);
  });

  it('o térreo não é o lugar dele: se quem ele procura vai embora, volta para o alto; e quem volta calado tem a espera inteira outra vez', async () => {
    const s = M.morro.chefe.sala, naSala = p => p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1 && Math.abs(p.y - s.y) < 0.4;
    const F = await some(QUINTAL, 1, 90, G => Math.abs(G.P.C.e.group.position.y - 53.18) > 0.3); const { P } = F, p = P.C.e.group.position; assert.ok(Math.abs(p.y - 53.18) < 0.3, 'cenário: ele não desceu'); P.em(LONGE); P.andar(16); assert.ok(naSala(p), `o jogador foi embora e ele ficou em ${p.x.toFixed(0)}, ${p.y.toFixed(1)}, ${p.z.toFixed(0)}`);
    const n = P.avisos.length; P.em(HALL); P.andar(24, () => { assert.ok(naSala(p), 'o jogador voltou, calado, e ele já estava descendo'); }); assert.ok(!P.avisos.slice(n).some(a => /CADÊ/.test(a.titulo)));
    /* e o mesmo depois de brigar lá embaixo */
    const { P: Q } = await some(GARAGEM, 2, 100, G => G.golpe === null), q = Q.C.e.group.position; assert.equal(Q.C.lugar, 'terreo'); Q.em(LONGE); Q.andar(18); assert.ok(naSala(q), `brigou no térreo, o jogador foi embora, e ele ficou em ${q.x.toFixed(0)}, ${q.y.toFixed(1)}, ${q.z.toFixed(0)}`);
  });

  it('não persegue: com o jogador longe ele sai da vista e sara, até o teto da fase', async () => {
    /* ferido das lajes de fora, de onde a sala se vê: não fica servindo de alvo */
    for (const de of [{ x: 527.5, y: 57, z: 52.5 }, { x: 510, y: 57, z: 52.5 }, { x: 512.5, y: 57, z: 72.5 }]) {
      const Q = await palco({ semente: 6 }), pe = Q.C.e.group.position, ve = (q = pe) => !Q.S.segBlocked(new Q.THREE.Vector3(de.x, Q.player.pos.y + 1.62, de.z), new Q.THREE.Vector3(q.x, q.y + 1.3, q.z));
      Q.em(de); Q.andar(1); Q.fere(1); Q.andar(6); let aVista = 0; const sala = Q.C.LUGAR.sala.pontos.filter(ve).length / Q.C.LUGAR.sala.pontos.length;
      assert.ok(sala > 0.3, `dali se vê ${(sala * 100).toFixed(0)}% da sala: o caso não mede nada`); Q.andar(20, (t, dt) => { if (ve()) aVista += dt; });
      assert.ok(Q.C.acordado() && aVista < 1, `${aVista.toFixed(1)} de 20 s na janela para quem atira de ${de.x}, ${de.z}`);
    }
    const P = await palco({ semente: 5 }), e = P.C.e, p = e.group.position, c = mansao(); P.em(PORTA); P.andar(2); P.fere(COLETE); P.andar(1.5); P.fere(VIDA * 0.45); P.andar(12);
    assert.equal(P.C.fase, 2); const feriu = e.health; P.em(LONGE); P.andar(8); assert.ok(e.health <= feriu, 'sarou na hora');
    P.andar(40, () => { assert.ok(p.x > c.x0 - 5 && p.x < c.x1 && p.z > c.z0 - 1 && p.z < c.z1 + 24, 'foi atrás'); });
    assert.equal(e.health, VIDA * 0.6, 'sara até o teto da fase'); assert.equal(P.C.fase, 2);
    const olho = P.player.pos.clone(); olho.y += 1.62; assert.ok(P.S.segBlocked(olho, p.clone().add({ x: 0, y: 1.3, z: 0 })), 'ficou na janela para quem está fora do alcance dele');
  });

  it('cai uma vez só, entrega o prêmio fora do corpo, e JOGAR DE NOVO o devolve inteiro na sala', async () => {
    const P = await palco({ ouro: true }), e = P.C.e, casa = e.group.position.clone(), B = P.registros[0], losango = P.bosses[0]; let lenta = 1; P.setTempo = v => { lenta = v; };
    P.em({ x: LONGE.x - 60, y: 40, z: LONGE.z }); P.andar(1); assert.ok(!B.ativo() && !losango.alive, 'barra ou marcador antes da hora');
    P.em(PORTA); P.andar(3); assert.ok(B.ativo()); assert.equal(B.max(), VIDA + COLETE); assert.equal(B.vida(), VIDA + COLETE); assert.equal(B.nome, 'DONO DO MORRO');
    assert.deepEqual(losango.hitSpheres(), [], 'o mesmo tiro valeria dois');
    P.fere(COLETE + 9); P.andar(2); P.fere(VIDA); assert.ok(!e.alive && P.flags.chefe); assert.equal(lenta, 0.3); P.andar(2); assert.equal(lenta, 1, 'câmera lenta sem fim');
    assert.equal(P.premios.length, 1); const [o] = P.premios; assert.equal(o.pts, 2500); assert.ok(o.garantido); assert.ok(o.evita(e.group.position.x, e.group.position.z) && !o.evita(e.group.position.x + 2, e.group.position.z));
    assert.deepEqual(o.itens.map(i => i[0]).sort(), ['ammo', 'colete3', 'med']); assert.ok(!B.ativo() && !losango.alive);
    /* o fuzil dele: do lado de quem o matou, no mesmo piso, sem corpo nem caixa em cima */
    const f = P.C.trofeu.noChao; assert.ok(f && P.C.trofeu.malha.visible, 'não largou o fuzil'); assert.ok(plano(f, e.group.position) > 1 && Math.abs(f.y - e.group.position.y) < 0.1);
    assert.ok(P.bolsa.actives().filter(i => i.premio).every(i => plano(i.root.position, f) > 0.9), 'uma caixa em cima do fuzil'); assert.ok(plano(f, P.player.pos) < plano(e.group.position, P.player.pos), 'caiu para o outro lado');
    /* o que o game.js repõe por índice, e o resto por `recomecar` */
    P.em(LONGE); e.alive = true; e.health = e.maxHp; e.fsm = 'PATRULHA'; e.group.position.copy(casa); P.E.recomecar(); P.G.recomecar(); P.C.recomecar(); P.t = 0; P.andar(3);
    assert.ok(!P.C.acordado() && !P.flags.chefe && !B.ativo() && P.C.fase === 0 && P.C.lugar === 'sala'); assert.equal(e.colete, COLETE); assert.ok(e.corpo.classe & CLASSE.BLINDAGEM);
    assert.ok(P.C.malhas.every(m => !m.visible) && !P.C.trofeu.malha.visible, 'sobrou efeito da partida anterior');
    P.em(PORTA); P.andar(6); assert.equal(P.C.fase, 1); assert.ok(P.tracos.length, 'na segunda partida ele não briga');
  });

  it('fora do solo ele não existe: nada desenha, nada avisa, a barra e o marcador ficam apagados', async () => {
    const P = await palco(); P.ativo = false; P.em(PORTA); P.andar(3, null);
    assert.ok(!P.C.acordado()); assert.deepEqual(P.avisos.filter(a => a.canal !== 'morro'), []);      // a guarnição, aqui, segue ligada e conta quantos faltam
    assert.ok(!P.registros[0].ativo() && !P.bosses[0].alive && P.C.malhas.every(m => !m.visible));
  });
});
