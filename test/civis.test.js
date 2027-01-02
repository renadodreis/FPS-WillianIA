/* ================================================================
   OS CIVIS (js/civis.js) no mapa de verdade: onde estão, como vivem, como
   reagem ao tiro e ao carro, e o que o abate deles acende.

   O dono: "Adicione mais personagens civis inofensivos espalhados pela cidade.
   [...] se o jogador abater civis, uma patrulha de robôs [...] (mecânica de
   procurado)". Relógio de jogo (test/helpers/cidade-node.js).

   As âncoras são do MAPA, não do módulo: o asfalto é o que js/citylayout.js e
   js/estrada.js dizem que é asfalto, e "dentro da parede" é o que o colisor do
   jogador (Structures.collide) empurra para fora.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { cidadeReal, naCidade } = require('./helpers/cidade-node');
const { importar } = require('./helpers/pve-mundo');

let M, L, E;
before(async () => { M = await cidadeReal(); L = await importar('citylayout.js'); E = M.pista; });

/* o asfalto, pelas fontes do mapa: rua da cidade (pátio da torre incluso) e a pista da estrada */
const asfalto = (x, z) => L.isCityRoad(x, z) || (E && !!E.em(x, z) && E.em(x, z).d < E.PISTA.MEIA);
/* quanto o colisor do corpo empurra quem está em pé ali (0: fora de parede) */
function naParede(P, p) {
  const q = { x: p.x, y: p.y, z: p.z };
  P.S.collide(q, 0.25, 1.6);
  return Math.hypot(q.x - p.x, q.z - p.z);
}

describe('Civis: onde estão', () => {
  it('24 a 30 pelo mapa: cidade, praça, paradas da estrada, ponto de ônibus e morro; homens e mulheres de roupa variada', async () => {
    const P = await naCidade(M);
    /* os do sorteio são 24 a 30; o frentista do posto (js/frentista.js) vem fixo DEPOIS deles, fora do sorteio */
    const fr = P.lista[P.lista.length - 1]; assert.equal(fr.atende, 'bomba', 'o último da lista é o frentista');
    const sorteio = P.lista.slice(0, -1), n = sorteio.length, onde = new Set(sorteio.map(c => c.onde));
    assert.ok(n >= 24 && n <= 30, `${n} civis do sorteio`);
    for (const k of ['cidade', 'posto', 'lanchonete', 'onibus', 'morro']) assert.ok(onde.has(k), `ninguém em ${k}`);
    const mulheres = sorteio.filter(c => c.mulher).length;
    assert.ok(mulheres >= n / 3 && mulheres <= 2 * n / 3, `${mulheres} mulheres de ${n}`);
    assert.ok(new Set(sorteio.map(c => c.tinta)).size >= 8, 'camisas de menos');
    assert.ok(new Set(sorteio.map(c => c.classe)).size >= 8, 'roupas de menos');
    const peles = sorteio.map(c => c.pele).sort((a, b) => a - b);
    assert.ok(peles[0] < 0.25 && peles[n - 1] > 0.75, `peles de ${peles[0].toFixed(2)} a ${peles[n - 1].toFixed(2)}`);
    assert.ok(sorteio.filter(c => c.papel === 'senta').length >= 5, 'sentados de menos');
    assert.ok(sorteio.filter(c => c.papel === 'conversa').length >= 4, 'conversas de menos');
    assert.ok(sorteio.filter(c => c.papel === 'anda').length >= 6, 'quem anda de menos');
  });

  it('ninguém nasce no asfalto nem dentro de parede, e toda rota de quem anda fica fora do asfalto', async () => {
    const P = await naCidade(M), ruins = [];
    for (const c of P.lista) {
      if (c.papel !== 'senta' && asfalto(c.x, c.z)) ruins.push(`${c.onde} ${c.papel} no asfalto em ${c.x.toFixed(1)}, ${c.z.toFixed(1)}`);
      const d = naParede(P, c); if (d > 0.02) ruins.push(`${c.onde} ${c.papel} ${d.toFixed(2)} m dentro de parede`);
      if (c.rota) for (let i = 1; i < c.rota.length; i++) for (let k = 0; k <= 1; k += 0.05) {
        const a = c.rota[i - 1], b = c.rota[i], x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
        if (asfalto(x, z)) { ruins.push(`${c.onde}: a rota cruza o asfalto em ${x.toFixed(1)}, ${z.toFixed(1)}`); break; }
      }
    }
    assert.deepEqual(ruins, []);
  });
});

describe('Civis: a rotina', () => {
  it('dois minutos de vida, de perto: ninguém pisa o asfalto, entra em parede ou cai; sentado senta e a dupla conversa', async () => {
    const P = await naCidade(M), ruins = new Set(), maxSenta = new Map(), falou = new Set(), andou = new Map(), vel = new Map();
    /* o jogador passa por todos: o perto pensa a cada quadro */
    for (const c of P.Civis.list) {
      const antes = c.group.position.clone();
      P.por(c.L.x + 30, c.L.z);
      P.passo(12, () => {
        const p = c.group.position;
        if (c.L.papel !== 'senta' && asfalto(p.x, p.z)) ruins.add(`${c.L.onde} ${c.L.papel} no asfalto`);
        if (naParede(P, p) > 0.05) ruins.add(`${c.L.onde} ${c.L.papel} na parede`);
        if (Math.abs(p.y - P.groundAt(p.x, p.z, p.y + 0.5)) > 0.3) ruins.add(`${c.L.onde} fora do chão`);
        maxSenta.set(c, Math.max(maxSenta.get(c) || 0, c.corpo.pose.senta));
        if (c.corpo.pose.fala > 0.5) falou.add(c);
        const passo = Math.hypot(p.x - antes.x, p.z - antes.z); antes.copy(p);
        andou.set(c, (andou.get(c) || 0) + passo); vel.set(c, Math.max(vel.get(c) || 0, passo * 60));
      });
    }
    assert.deepEqual([...ruins], []);
    for (const c of P.Civis.list) if (c.L.papel === 'senta') assert.ok(maxSenta.get(c) > 0.95, `${c.L.onde}: sentado só ${maxSenta.get(c).toFixed(2)}`);
    const duplas = P.Civis.list.filter(c => c.par && c.L.papel !== 'anda');
    assert.ok(duplas.filter(c => falou.has(c)).length >= duplas.length / 2, `${duplas.filter(c => falou.has(c)).length} de ${duplas.length} falaram`);
    /* quem anda anda no passo dele (a pausa na ponta da rota é de 2 a 5 s) */
    for (const c of P.Civis.list) if (c.L.papel === 'anda') {
      assert.ok(andou.get(c) > 3, `${c.L.onde}: andou ${andou.get(c).toFixed(1)} m em 12 s`);
      assert.ok(vel.get(c) > 0.85 * c.L.anda && vel.get(c) < 1.3 * c.L.anda, `${c.L.onde}: ${vel.get(c).toFixed(2)} m/s contra ${c.L.anda.toFixed(2)}`);
    }
    for (const c of P.Civis.list) assert.equal(c.estado, 'ROTINA');
  });

  it('quem senta senta num banco de verdade: o tampo fica de 0,38 a 0,58 m acima dos pés (banco de praça e de ponto), e os pés no chão em que o banco está', async () => {
    const P = await naCidade(M), ruins = [];
    for (const c of P.Civis.list.filter(q => q.L.papel === 'senta')) {
      P.por(c.L.x + 20, c.L.z); P.passo(3);
      const p = c.group.position;
      /* o banco é a peça baixa debaixo do quadril (a parede do mapa, não o que o módulo guardou) */
      const q = { x: p.x - Math.sin(c.L.giro) * 0.45, z: p.z - Math.cos(c.L.giro) * 0.45 };
      const b = M.paredes.filter(w => q.x > w.x0 && q.x < w.x1 && q.z > w.z0 && q.z < w.z1 && w.y1 - w.y0 < 0.6 && w.y1 > p.y + 0.3 && w.y1 < p.y + 0.9).sort((u, v) => v.y1 - u.y1)[0];
      if (!b) { ruins.push(`${c.L.onde}: sem banco debaixo do quadril`); continue; }
      const h = b.y1 - p.y, chao = P.groundAt(p.x, p.z, p.y + 0.3);
      if (h < 0.38 || h > 0.58) ruins.push(`${c.L.onde}: o tampo a ${h.toFixed(2)} m dos pés`);
      if (p.y < chao - 0.01 || (p.y > chao + 0.01 && Math.abs(p.y - b.y0) > 0.03)) ruins.push(`${c.L.onde}: pés a ${(p.y - chao).toFixed(2)} m do chão e ${(p.y - b.y0).toFixed(2)} da base do banco`);
      if (c.corpo.pose.senta < 0.95) ruins.push(`${c.L.onde}: sentado só ${c.corpo.pose.senta.toFixed(2)}`);
    }
    assert.deepEqual(ruins, []);
  });

  it('longe do jogador ninguém pensa: o corpo fica onde está', async () => {
    const P = await naCidade(M);
    const c = P.Civis.list.find(q => q.L.papel === 'anda'), p0 = c.group.position.clone();
    P.por(c.L.x + 400, c.L.z);
    P.passo(10);
    assert.equal(c.group.position.distanceTo(p0), 0);
    /* além do alcance do desenho (js/corpos.js LONGE) o grupo sai do grafo visível: o desenho
       já não o pintava, mas o three e js/matrizes.js ainda o visitavam a cada quadro */
    const { LONGE } = await importar('corpos.js');
    assert.ok(400 > LONGE, `pré-condição: LONGE = ${LONGE}`);
    assert.equal(c.group.visible, false, 'a 400 m o grupo segue visível');
    P.por(c.L.x + 30, c.L.z); P.passo(0.2);
    assert.equal(c.group.visible, true, 'a 30 m o grupo não voltou');
  });
});

describe('Civis: o susto', () => {
  it('tiro a 25 m: susto, corre para longe sem cruzar o asfalto, esconde-se e volta para o lugar dele', async () => {
    const P = await naCidade(M);
    const c = P.Civis.list.find(q => q.L.onde === 'cidade' && q.L.papel === 'conversa'), casa = { x: c.L.x, z: c.L.z };
    const tiro = P.por(c.L.x + 25, c.L.z).clone();
    P.passo(2);
    P.atirar();
    const visto = []; let maisLonge = 0, asf = 0;
    P.passo(70, () => {
      if (visto[visto.length - 1] !== c.estado) visto.push(c.estado);
      maisLonge = Math.max(maisLonge, Math.hypot(c.group.position.x - tiro.x, c.group.position.z - tiro.z) - 25);
      if (asfalto(c.group.position.x, c.group.position.z)) asf++;
    });
    assert.deepEqual(visto.slice(0, 5), ['SUSTO', 'FOGE', 'ESCONDE', 'VOLTA', 'ROTINA']);
    assert.ok(maisLonge > 10, `afastou-se só ${maisLonge.toFixed(1)} m do tiro`);
    assert.equal(asf, 0, 'pisou no asfalto fugindo');
    assert.ok(Math.hypot(c.group.position.x - casa.x, c.group.position.z - casa.z) < 0.5, 'não voltou ao lugar');
  });

  it('tiro a 60 m não assusta; o sentado levanta antes de correr', async () => {
    const P = await naCidade(M);
    const c = P.Civis.list.find(q => q.L.papel === 'senta' && q.L.onde === 'cidade');
    P.por(c.L.x + 60, c.L.z); P.passo(2); P.atirar(); P.passo(1);
    assert.equal(c.estado, 'ROTINA');
    P.por(c.L.x + 20, c.L.z); P.passo(0.2); P.atirar();
    let saiuSentado = Infinity;
    P.passo(3, () => { if (c.estado === 'FOGE' && c.passo.andou > 0) saiuSentado = Math.min(saiuSentado, c.corpo.pose.senta); });
    assert.ok(saiuSentado < 0.05, `andou com ${saiuSentado} de sentado`);
  });

  it('carro a 50 km/h vindo para cima: sai da frente para o lado e não se esconde', async () => {
    const P = await naCidade(M);
    const c = P.Civis.list.find(q => q.L.onde === 'cidade' && q.L.papel === 'anda');
    P.por(c.L.x + 40, c.L.z); P.passo(1);
    P.state.driving = true;
    const v = 50 / 3.6, p = c.group.position;
    P.Car.group.position.set(p.x - 25, p.y, p.z); P.Car.chassisBody.velocity.set(v, 0, 0);
    let lado = 0, estados = new Set();
    P.passo(4, (t, dt) => {
      P.Car.group.position.x += v * dt;
      estados.add(c.estado);
      lado = Math.max(lado, Math.abs(c.group.position.z - P.Car.group.position.z));
      if (P.Car.group.position.x > c.group.position.x + 5) return false;
    });
    assert.ok(estados.has('FOGE'), `estados: ${[...estados]}`);
    assert.ok(!estados.has('ESCONDE'), 'escondeu do carro');
    assert.ok(lado > 2.5, `saiu só ${lado.toFixed(2)} m da linha do carro`);
  });
});

describe('Civis: o abate', () => {
  it('atropelado pelo jogador (causa carro), morto por explosão ou tiro: conta e acende o procurado; bala de inimigo não acusa', async () => {
    const P = await naCidade(M);
    const [a, b, c, d] = P.Civis.list;
    P.por(a.L.x + 10, a.L.z);
    d.damage(500, d.group.position, null, false, 'outro');
    assert.equal(d.alive, false); assert.equal(P.W.nivel, 0, 'bala de inimigo acusou o jogador');
    a.damage(500, a.group.position, { x: 1, y: 0, z: 0 }, false, 'carro');
    assert.equal(a.alive, false); assert.equal(P.W.nivel, 1);
    b.damage(500, b.group.position, null, false, 'explosao');
    assert.equal(P.W.nivel, 2);
    c.damage(30, c.group.position, null, false);                        // sem causa: tiro do jogador
    assert.ok(c.alive); assert.equal(c.estado, 'SUSTO', 'ferido não se assustou');
    c.damage(40, c.group.position, null, true);                          // cabeça: dobro
    assert.equal(c.alive, false); assert.equal(P.W.nivel, 3);
    assert.equal(P.pontos, -300);
  });

  it('o morto cai e some só fora da vista; volta para casa minutos depois, também fora da vista e longe', async () => {
    const P = await naCidade(M);
    /* quem tem a casa à vista de algum ponto a 90 m (a vista é a do jogo: campo do olho, parede e relevo) */
    const de90 = q => Array.from({ length: 16 }, (_, k) => [q.L.x + 90 * Math.cos(k * Math.PI / 8), q.L.z + 90 * Math.sin(k * Math.PI / 8)])
      .find(([x, z]) => { P.por(x, z); P.olhar(q.L.x, q.L.y + 1, q.L.z); return P.ve(q.L.x, q.L.y + 1, q.L.z); });
    const c = P.Civis.list.find(q => q.L.papel === 'fica' && de90(q));
    assert.ok(c, 'nenhum civil parado tem a casa à vista de 90 m');
    // de 15 m, por um lado em que nada tapa o corpo no chão (no posto há a lixeira entre as bombas)
    const de15 = Array.from({ length: 16 }, (_, k) => [c.L.x + 15 * Math.cos(k * Math.PI / 8), c.L.z + 15 * Math.sin(k * Math.PI / 8)])
      .find(([x, z]) => { P.por(x, z); P.olhar(c.L.x, c.L.y + 0.5, c.L.z); return P.ve(c.L.x, c.L.y + 0.5, c.L.z); });
    assert.ok(de15 && P.ve(c.L.x, c.L.y + 0.5, c.L.z), 'de 15 m não se vê o corpo');
    c.damage(500, c.group.position, null, false);
    P.passo(3);
    assert.ok(c.corpo.morte > 2.9, `o tombo andou só ${c.corpo.morte.toFixed(2)} s em 3 s`);
    P.passo(27);
    assert.equal(c.group.visible, true, 'sumiu na frente do jogador');
    P.olhar(c.L.x + 100, c.L.y, c.L.z);                                // de costas
    P.passo(0.2);
    assert.equal(c.group.visible, false, 'de costas, o corpo não sumiu');
    P.passo(200);
    assert.equal(c.alive, false, 'voltou com o jogador a 15 m');
    de90(c);
    P.passo(30);
    assert.equal(c.alive, false, 'voltou na frente do jogador');
    P.olhar(2 * P.olho.x - c.L.x, P.olho.y, 2 * P.olho.z - c.L.z);       // de costas para a casa
    P.passo(6);
    assert.equal(c.alive, true); assert.equal(c.group.visible, true);
    assert.ok(Math.hypot(c.group.position.x - c.L.x, c.group.position.z - c.L.z) < 0.01);
  });

  it('quem viu alguém cair foge junto', async () => {
    const P = await naCidade(M);
    const a = P.Civis.list.find(q => q.L.papel === 'conversa' && q.L.onde === 'cidade'), b = a.par;
    P.por(a.L.x + 70, a.L.z); P.passo(1);
    a.damage(500, a.group.position, null, false, 'outro');
    P.passo(0.1);
    assert.equal(b.estado, 'SUSTO');
  });
});

describe('Civis: o jogo', () => {
  it('fora do solo (BR, multijogador) não há civil: some, não pensa e o tiro não acha', async () => {
    const P = await naCidade(M);
    P.solo = false; P.passo(0.1);
    for (const c of P.Civis.list) { assert.equal(c.group.visible, false); assert.equal(c.enabled, false); }
    const c = P.Civis.list[0];
    assert.equal(c.damage(500, c.group.position, null, false), false);
    assert.equal(c.alive, true); assert.equal(P.W.nivel, 0);
    P.por(c.L.x + 20, c.L.z); P.solo = true; P.passo(0.1);             // perto dele: longe, o grupo fica fora do grafo visível
    assert.equal(c.group.visible, true); assert.equal(c.enabled, true);
  });

  it('JOGAR DE NOVO devolve todo mundo vivo ao lugar, na rotina', async () => {
    const P = await naCidade(M);
    const [a, b] = P.Civis.list;
    P.por(a.L.x + 10, a.L.z);
    a.damage(500, a.group.position, null, false); P.atirar(); P.passo(3);
    P.Civis.recomecar();
    for (const c of [a, b]) {
      assert.equal(c.alive, true); assert.equal(c.estado, 'ROTINA');
      const casa = c.L.rota ? c.L.rota[0] : c.L;
      assert.ok(Math.hypot(c.group.position.x - casa.x, c.group.position.z - casa.z) < 0.01);
    }
  });

  it('cada um é alvo do tiro com `civil: true` e esferas de acerto no corpo', async () => {
    const P = await naCidade(M);
    assert.equal(P.alvos.length, P.Civis.list.length);
    for (const c of P.alvos) {
      assert.equal(c.civil, true);
      const s = c.hitSpheres(); assert.ok(s.length >= 5);
      for (const q of s) assert.ok(q.c.distanceTo(c.group.position) < 2);
    }
  });
});
