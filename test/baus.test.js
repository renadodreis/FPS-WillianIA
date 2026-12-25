/* ================================================================
   ONDE FICAM OS BAÚS (js/baus.js), em Node: os da partida online e os do solo,
   semente por semente, no mundo inteiro (relevo, paredes, castelo, torres,
   vulcão, árvores e pedras).

   A RÉGUA NÃO É O MÓDULO: o piso, o corpo e a caminhada são escritos à mão em
   test/helpers/piso-node.js (lendo as listas do mundo), e a visão usa as
   consultas do tiro (criarConsultaParedes / criarConsultaObstaculos).

   T_SEMENTES=400 roda a varredura completa (T_DE escolhe a primeira); sem ela,
   as primeiras e as que já deram errado na varredura (baú na defensa da pista,
   baú debaixo da escada da torre de vigia; no solo, dentro de uma pedra e no
   fundo de um lago);
   T_MUTANTE=relevo repõe o baú do castelo no relevo, como era;
   T_MUTANTE=balcao tira os troncos, pedras e balcões do que o módulo recebe;
   T_MUTANTE=corpo põe o baú do golem onde ele caiu e deixa o do heliponto no ar;
   T_MUTANTE=marcado deixa o do solo onde js/structures.js marcou.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { mundoComPisos, bausDoSolo, importar } = require('./helpers/piso-node.js');
const Bots = require('../scripts/bots.js');

const DE = +process.env.T_DE || 1, MUTANTE = process.env.T_MUTANTE || '';
const SEMENTES = Array.from({ length: +process.env.T_SEMENTES || 10 }, (_, i) => DE + i).concat(process.env.T_SEMENTES ? [] : [19, 252, 268, 363, 242, 325]), N = SEMENTES.length;
const TAU = Math.PI * 2;

describe('Baús da partida pela semente', () => {
  const R = [], S = [], G = [], T_ = [];   // um registro por baú da partida, do solo, por morte do golem e por cidade caída
  let ms = 0;
  before(async () => {
    const [B, P, O, T, { CFG }] = await Promise.all(['baus.js', 'paredes.js', 'obstaculos.js', 'maptoys-core.js', 'config.js'].map(importar));
    for (const semente of SEMENTES) {
      const W = await mundoComPisos(semente), { t, mundo } = W;
      const base = { worldSeed: semente, heightAt: t.heightAt, slopeAt: t.slopeAt, biomeAt: t.biomeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY, VOLCANO: t.VOLCANO };
      const obst = O.construirObstaculos({ ...base, noise: (x, z) => t.simplex.noise(x, z), sitios: mundo.plano.sites, WORLD_SIZE: CFG.WORLD_SIZE, TREE_COUNT: CFG.TREE_COUNT, ROCK_COUNT: CFG.ROCK_COUNT });
      const paredes = P.paredesDoJogo(mundo).concat(T.paredesDasAtracoes(obst.atracoes, t.heightAt));
      const a = performance.now();
      const { lista, doGolem } = B.montarBaus({ ...base, mundo, obstaculos: MUTANTE === 'balcao' ? { ...obst, solidos: [] } : obst });
      ms += performance.now() - a;
      if (MUTANTE === 'relevo') for (const b of lista) if (Math.hypot(b.x - mundo.plano.forte.x, b.z - mundo.plano.forte.z) < 18) b.y = t.heightAt(b.x, b.z);
      const muros = P.criarConsultaParedes(paredes), mato = O.criarConsultaObstaculos(obst.solidos, { heightAt: t.heightAt, grade: t.losGrid || null });
      const ve = (x, y, z, b) => { const de = { x, y: y + 1.6, z }, ate = { x: b.x, y: b.y + 0.5, z: b.z }; return !muros.segmentoBloqueado(de, ate) && !mato.segmentoBloqueado(de, ate); };
      assert.equal(new Set(lista.map(b => b.key)).size, lista.length, `semente ${semente}: chave repetida`);
      /* de tampa aberta o ouro se vê até 105° da frente (a malha: test/helpers/quinas-do-bau.js) */
      const ouro = (b, casas) => +(casas.filter(([x, , z]) => (x - b.x) * Math.sin(b.ry) + (z - b.z) * Math.cos(b.ry) > -0.26 * Math.hypot(x - b.x, z - b.z)).length / (casas.length || 1)).toFixed(2);
      const medir = b => {
        const L = W.perto(b.x, b.z, 16);
        let vistos = 0;
        for (let k = 0; k < 24; k++) { const x = b.x + Math.sin(k * TAU / 24) * 3, z = b.z + Math.cos(k * TAU / 24) * 3; if (ve(x, L.piso(x, z, b.y + 0.3), z, b)) vistos++; }
        /* quem está ao lado dele: por onde anda, a menos de 2,4 m (o raio de abrir), e de quantos desses lugares o vê */
        const { casas } = L.anda(b, 2.4), alto = b.key === 'torre', parada = mundo.plano.sites.some(s => s.bau && Math.hypot(s.bau.x - b.x, s.bau.z - b.z) < 0.05);
        /* o piso é o mais alto da coluna (o que se vê de cima: pátio, laje, relevo); só a sala da parada tem telhado */
        return { semente, ...b, ouro: ouro(b, casas), desnivel: +(L.piso(b.x, b.z, parada ? b.y + 1.3 : 1e4) - b.y).toFixed(3), vistos, casas: casas.length, veem: +(casas.filter(c => ve(...c, b)).length / (casas.length || 1)).toFixed(2),
          sai: alto || L.anda(b, 12).saiu, livre: L.livre(b.x, b.y, b.z, 0.5), agua: b.y - t.WATER_LEVEL, ladeira: t.slopeAt(b.x, b.z),
          forte: Math.hypot(b.x - mundo.plano.forte.x, b.z - mundo.plano.forte.z) < 18, mercado: Math.hypot(b.x - obst.pois.mercado.x, b.z - obst.pois.mercado.z) < 20, parada };
      };
      for (const b of lista) R.push(medir(b));
      for (const b of await bausDoSolo(W, { mutante: MUTANTE === 'marcado' })) if (b.key !== 'morro') S.push(medir(b));      // os do morro ficam dentro de casa: quem os mede é test/favela-sitio.test.js
      /* a cidade caída, como js/structures.js a desenha: doze cotos e o toco da torre (13 m) */
      const { cx, cz } = mundo.cidade, cotos = P.LOTES_ESCOMBROS.map(([ox, oz, w]) => [cx + ox, cz + oz, w / 2]).concat([[cx, cz, 6.5]]);
      const folga = (x, z) => Math.min(...cotos.map(([X, Z, m]) => Math.hypot(Math.max(0, Math.abs(x - X) - m), Math.max(0, Math.abs(z - Z) - m))));
      for (const b of lista) if (Math.hypot(b.x - cx, b.z - cz) < 95) {
        const { x, y, z } = B.ondeFica(b, MUTANTE !== 'corpo');
        T_.push({ semente, key: b.key, folga: +folga(x, z).toFixed(2), alto: +(y - t.heightAt(x, z)).toFixed(2), longe: +Math.hypot(x - cx, z - cz).toFixed(1) });
      }
      /* o golem cai em qualquer ponto da ronda; quem o derrubou está a 12 m, de qualquer lado */
      for (let k = 0; k < 24; k++) {
        const g = B.rondaDoGolem(k * TAU / 24 / 0.055, mundo.plano.forte), a = k * 2.4, de = { x: g.x + Math.sin(a) * 12, z: g.z + Math.cos(a) * 12 };
        const b = MUTANTE === 'corpo' ? { x: g.x, y: t.heightAt(g.x, g.z), z: g.z } : doGolem(g.x, g.z, de), L = W.perto(b.x, b.z, 8), { casas } = L.anda(b, 2.4);
        G.push({ semente, k, ouro: ouro(b, casas), corpo: +Math.hypot(b.x - g.x, b.z - g.z).toFixed(1), desnivel: +(L.piso(b.x, b.z, 1e4) - b.y).toFixed(2), livre: L.livre(b.x, b.y, b.z, 0.5), casas: casas.length,
          lado: Math.hypot(b.x - de.x, b.z - de.z) < 12 });
      }
    }
    const por = {}; for (const b of R) por[b.key[0]] = (por[b.key[0]] || 0) + 1;
    console.log(`      ${N} sementes, ${R.length} baús (${JSON.stringify(por)}), ${(ms / N).toFixed(1)} ms por semente`);
  });
  const mostra = l => JSON.stringify(l.slice(0, 5));

  it('todo baú está no piso em que se anda, fora da água e de ladeira', () => {
    const fora = R.filter(b => Math.abs(b.desnivel) > 0.15), molhado = R.filter(b => b.agua < 1.2), torto = R.filter(b => b.key[0] === 'c' && b.ladeira > 0.51);   // 0,5, medido onde o centímetro arredondou
    console.log(`      ${fora.length} fora do piso (pior ${Math.max(...R.map(b => Math.abs(b.desnivel))).toFixed(2)} m)`);
    assert.equal(fora.length, 0, `fora do piso: ${mostra(fora)}`); assert.equal(molhado.length, 0, mostra(molhado)); assert.equal(torto.length, 0, mostra(torto));
  });

  it('nenhum dentro de parede, balcão, tronco ou pedra, e se chega a pé a todos', () => {
    const preso = R.filter(b => !b.livre), sem = R.filter(b => b.casas < 24), fechado = R.filter(b => !b.sai);
    console.log(`      ${preso.length} dentro de alguma coisa; ${sem.length} com menos de 1,5 m² ao lado (pior ${(Math.min(...R.map(b => b.casas)) / 16).toFixed(1)} m²); ${fechado.length} sem caminho até 12 m`);
    assert.equal(preso.length, 0, `dentro de sólido: ${mostra(preso)}`); assert.equal(sem.length, 0, `sem lugar ao lado: ${mostra(sem)}`); assert.equal(fechado.length, 0, `não se chega: ${mostra(fechado)}`);
  });

  it('cada um se vê: de 12 das 24 direções a 3 m (o do mercado era de 4); em sala, de onde se anda ao lado dele', () => {
    const fora = R.filter(b => !b.parada && b.vistos < 12), dentro = R.filter(b => b.veem < 2 / 3);
    console.log(`      a céu aberto o pior é ${Math.min(...R.filter(b => !b.parada).map(b => b.vistos))} de 24; de quem está ao lado, o pior é visto de ${Math.min(...R.map(b => b.veem)) * 100} % dos lugares`);
    assert.equal(fora.length, 0, `escondidos: ${mostra(fora)}`); assert.equal(dentro.length, 0, `quem está ao lado não vê: ${mostra(dentro)}`);
  });

  /* nas paradas da estrada a frente dava para a parede: quem abria via as costas da tampa */
  it('de tampa aberta, o ouro se vê de metade ou mais dos lugares de onde se abre', { skip: MUTANTE ? 'mutante' : false }, () => {
    const pior = l => Math.min(...l.map(b => b.ouro)), costas = [...R, ...S, ...G].filter(b => b.ouro < 0.5);
    console.log(`      ouro à vista, o pior: partida ${pior(R)}, solo ${pior(S)}, golem ${pior(G)}`);
    assert.equal(costas.length, 0, `${costas.length} de costas para quem abre: ${mostra(costas)}`);
  });

  it('os do solo: no piso, no seco, fora de pedra e parede, à vista e ao alcance', () => {
    const ruim = S.filter(b => Math.abs(b.desnivel) > 0.15 || b.agua < 0.5 || !b.livre || b.casas < 24 || !b.sai || b.veem < 2 / 3 || (!b.parada && b.vistos < 12));
    console.log(`      ${S.length} do solo: ${ruim.length} em lugar ruim; ${S.filter(b => b.andou > 0.05).length} saíram do lugar marcado (até ${Math.max(...S.map(b => b.andou))} m)`);
    assert.equal(S.length, 11 * N, 'o solo tem 11 baús por semente'); assert.equal(ruim.length, 0, mostra(ruim));
  });

  it('o castelo, o mercado, as paradas e o heliponto têm o seu em toda semente', () => {
    for (const [nome, quem] of [['castelo', b => b.forte], ['mercado', b => b.mercado], ['heliponto', b => b.key === 'torre']]) {
      const n = new Set(R.filter(quem).map(b => b.semente)).size;
      assert.equal(n, N, `${nome}: baú em ${n} de ${N} sementes`);
    }
    const paradas = R.filter(b => b.parada).length; assert.equal(paradas, 7 * N, `paradas da estrada: ${paradas} de ${7 * N}`);
    assert.equal(R.filter(b => b.key[0] === 'c').length, 34 * N, 'faltam baús espalhados');
  });

  it('a cidade cai e nenhum fica no ar nem dentro de escombro: o do heliponto desce com a torre', () => {
    const noAr = T_.filter(b => b.alto > 0.3), dentro = T_.filter(b => b.folga < 0.5);
    console.log(`      ${T_.length} baús na cidade; ${noAr.length} no ar, ${dentro.length} em escombro; o do heliponto a ${Math.max(...T_.filter(b => b.key === 'torre').map(b => b.longe))} m do pé da torre`);
    assert.equal(noAr.length, 0, `no ar: ${mostra(noAr)}`); assert.equal(dentro.length, 0, `no escombro: ${mostra(dentro)}`);
  });

  it('o baú do golem nasce fora do corpo dele, no chão, livre e do lado de quem atirou', () => {
    const colado = G.filter(b => b.corpo < 4), ruim = G.filter(b => !b.livre || Math.abs(b.desnivel) > 0.15 || b.casas < 24), lado = G.filter(b => b.lado).length / G.length;
    console.log(`      ${G.length} mortes: de ${Math.min(...G.map(b => b.corpo))} a ${Math.max(...G.map(b => b.corpo))} m do corpo; ${ruim.length} em lugar ruim; ${Math.round(lado * 100)} % entre ele e o jogador`);
    assert.equal(colado.length, 0, `dentro do corpo: ${mostra(colado)}`); assert.equal(ruim.length, 0, mostra(ruim)); assert.ok(lado > 0.8, `só ${Math.round(lado * 100)} % do lado do jogador`);
  });

  /* a favela traz os dela prontos (js/favela.js, montadaDe().baus): entram como vieram, e o
     sorteio do campo não põe mais nenhum no morro (o de mentira fica longe das construções,
     que têm baú de lugar marcado). `laje`: no alto da torre, com a frente para o parapeito */
  it('no morro só entram os baús que a favela trouxe, na altura que ela deu e de costas para a parede', async () => {
    const [B, O, { CFG }] = await Promise.all(['baus.js', 'obstaculos.js', 'config.js'].map(importar)), { t, mundo } = await mundoComPisos(DE);
    const base = { worldSeed: DE, slopeAt: t.slopeAt, biomeAt: t.biomeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY, VOLCANO: t.VOLCANO }, monta = (heightAt, extras) => B.montarBaus({ ...base, heightAt, mundo, obstaculos, extras }).lista;
    const obstaculos = O.construirObstaculos({ ...base, heightAt: t.heightAt, noise: (x, z) => t.simplex.noise(x, z), sitios: mundo.plano.sites, WORLD_SIZE: CFG.WORLD_SIZE, TREE_COUNT: CFG.TREE_COUNT, ROCK_COUNT: CFG.ROCK_COUNT });
    const sem = monta(t.heightAt, []), alvo = sem.find(b => b.key[0] === 'c' && sem.every(o => o.key[0] === 'c' || Math.hypot(o.x - b.x, o.z - b.z) > 75)), dentro = (x, z) => Math.hypot(x - alvo.x, z - alvo.z) < 70, comMorro = Object.assign((x, z) => t.heightAt(x, z), { favela: { dentro } });
    const extras = [{ chave: 'favela-0', x: alvo.x, y: 31.25, z: alvo.z }, { chave: 'favela-1', x: alvo.x + 9, y: 27.5, z: alvo.z - 4, ry: 1.2 }, { chave: 'laje', x: mundo.cidade.cx, y: mundo.cidade.nexus.info.towerTopY, z: mundo.cidade.cz + 7.9 }], com = monta(comMorro, extras), morro = com.filter(b => dentro(b.x, b.z));
    console.log(`      no morro: ${sem.filter(b => dentro(b.x, b.z)).length} do sorteio -> ${morro.map(b => b.key).join(', ')}`);
    assert.deepEqual(morro, [{ key: 'favela-0', x: alvo.x, y: 31.25, z: alvo.z, ry: 0 }, { key: 'favela-1', x: +(alvo.x + 9).toFixed(2), y: 27.5, z: +(alvo.z - 4).toFixed(2), ry: 1.2 }]);
    assert.equal(com.filter(b => b.key[0] === 'c').length, 34, 'o morro comeu baús do campo');
    assert.equal(com.find(b => b.key === 'laje').ry, 3.142, 'o da laje abre para o parapeito');
  });

  it('o bot procura arma nos mesmos baús, chave por chave', { skip: MUTANTE ? 'mutante' : false }, async () => {
    const { baus } = await Bots.createBotWorldGeometry(DE);
    const meus = R.filter(b => b.semente === DE).map(({ key, x, y, z }) => ({ key, x, y, z }));
    assert.deepEqual(baus.map(({ key, x, y, z }) => ({ key, x, y, z })), meus);
  });
});

/* js/chestmodel.js, `assentarBau`: as quinas levadas ao mundo pela matriz do three,
   contra o chão dado */
describe('O baú assenta no que está debaixo dele', () => {
  const assenta = async (chao, giro) => {
    const [{ assentarBau }, T] = await Promise.all([importar('chestmodel.js'), import('three')]), g = new T.Object3D();
    g.position.set(3, 0, -2); g.rotation.y = giro; assentarBau(g, chao); g.updateMatrixWorld(true);
    const quinas = [[0.44, 0.29], [-0.44, 0.29], [0.44, -0.29], [-0.44, -0.29]].map(([x, z]) => { const v = new T.Vector3(x, 0, z).applyMatrix4(g.matrixWorld); return v.y - chao(v.x, v.z); });
    return { quinas, torto: Math.acos(Math.min(1, new T.Vector3(0, 1, 0).applyQuaternion(g.quaternion).y)) * 180 / Math.PI };
  };

  it('na ladeira ele deita junto, com as quatro quinas no chão', async () => {
    let pior = 0;
    for (let k = 0; k < 12; k++) pior = Math.max(pior, ...(await assenta((x, z) => 0.4 * x - 0.25 * z, k * TAU / 12)).quinas.map(Math.abs));
    console.log(`      quina a ${(pior * 100).toFixed(1)} cm do chão numa ladeira de 25°`); assert.ok(pior < 0.03);
  });

  it('no meio-fio ele fica reto, em cima do lado alto, e não tombado', async () => {
    for (let k = 0; k < 12; k++) for (const beira of [2.75, 3, 3.2]) {
      const r = await assenta(x => (x > beira ? 0.2 : 0), k * TAU / 12), baixo = Math.min(...r.quinas);
      assert.ok(r.torto < 0.01, `tombado ${r.torto.toFixed(0)}° num degrau de 20 cm`); assert.ok(baixo > -0.01, `enterrado ${(-baixo * 100).toFixed(0)} cm no lado alto`);
    }
  });
});
