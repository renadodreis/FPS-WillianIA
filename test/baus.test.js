/* ================================================================
   ONDE FICAM OS BAÚS (js/baus.js), em Node: os da partida online e os do solo,
   semente por semente, no mundo inteiro (relevo, paredes, castelo, torres,
   vulcão, árvores e pedras).

   A RÉGUA NÃO É O MÓDULO: o piso, o corpo e a caminhada são escritos à mão em
   test/helpers/piso-node.js (lendo as listas do mundo), e a visão usa as
   consultas do tiro (criarConsultaParedes / criarConsultaObstaculos).

   T_SEMENTES=400 roda a varredura completa (T_DE escolhe a primeira); sem ela,
   as primeiras e as que já deram errado na varredura (baú na defensa da pista,
   baú debaixo da escada da torre de vigia; no solo, no fundo de um lago e em
   chão torto na beira dele);
   T_MUTANTE=relevo repõe o baú do castelo no relevo, como era;
   T_MUTANTE=balcao tira os troncos, pedras e balcões do que o módulo recebe;
   T_MUTANTE=corpo põe o baú do golem onde ele caiu e deixa o do heliponto no ar;
   T_MUTANTE=marcado deixa o do solo onde js/structures.js marcou.
   Os do morro (js/baus.js, `espalharNoMorro`), com o número que este arquivo deu:
   - sem `morro` na lista, como era: 0 baús no morro em toda semente;
   - sem olhar parede e laje em volta: um dos espalhados se abre sem ver de 65,9 % dos lugares;
   - sem ver se ele encosta em alguma coisa: 3 de 33 com parede ou móvel desenhado dentro.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { mundoComPisos, bausDoSolo, importar } = require('./helpers/piso-node.js');
const { favelaDesenhada } = require('./helpers/favela-desenho.js');
const Bots = require('../scripts/bots.js');

const DE = +process.env.T_DE || 1, MUTANTE = process.env.T_MUTANTE || '';
const SEMENTES = Array.from({ length: +process.env.T_SEMENTES || 10 }, (_, i) => DE + i).concat(process.env.T_SEMENTES ? [] : [19, 252, 268, 363, 242, 1463]), N = SEMENTES.length;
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
      /* o que se DESENHA por dentro do baú, nas construções do campo: pedra solta não é corpo, e `livre` não a vê */
      const desenho = [...mundo.pecas.paradas, ...['torres', 'cabanas', 'ruinas', 'bases'].flatMap(k => mundo.pecas[k].flat()), ...mundo.pecas.quarteis.flatMap(q => q.pecas)].filter(p => !p.oculta);
      const porDentro = b => {
        const c = Math.cos(b.ry), s = Math.sin(b.ry), pontos = [-0.44, -0.22, 0, 0.22, 0.44].flatMap(x => [-0.29, 0, 0.29].map(z => [b.x + x * c + z * s, b.z - x * s + z * c]));
        return Math.max(0, ...desenho.filter(p => p.y + p.h / 2 > b.y + 0.1 && p.y - p.h / 2 < b.y + 0.6 && pontos.some(([x, z]) => Math.abs(x - p.x) < p.w / 2 && Math.abs(z - p.z) < p.d / 2)).map(p => +(p.y + p.h / 2 - b.y).toFixed(2)));
      };
      const medir = b => {
        const L = W.perto(b.x, b.z, 16);
        let vistos = 0;
        for (let k = 0; k < 24; k++) { const x = b.x + Math.sin(k * TAU / 24) * 3, z = b.z + Math.cos(k * TAU / 24) * 3; if (ve(x, L.piso(x, z, b.y + 0.3), z, b)) vistos++; }
        /* quem está ao lado dele: por onde anda, a menos de 2,4 m (o raio de abrir), e de quantos desses lugares o vê */
        const { casas } = L.anda(b, 2.4), alto = b.key === 'torre', parada = mundo.plano.sites.some(s => s.bau && Math.hypot(s.bau.x - b.x, s.bau.z - b.z) < 0.05);
        const teto = L.piso(b.x, b.z, 1e4) > b.y + 1.3, morro = !t.heightAt.favela.dentro(b.x, b.z, 2) ? '' : teto ? 'casa' : b.y - t.heightAt(b.x, b.z) > 2.2 ? 'laje' : 'rua';
        /* de pé a um braço dele, em qualquer andar, chegue-se ali ou não: de quantos desses lugares uma parede ou laje o esconde */
        let dePe = 0, cegos = 0;
        if (morro) for (let i = -9; i <= 9; i++) for (let k = -9; k <= 9; k++) {
          const x = b.x + i * 0.25, z = b.z + k * 0.25, cotas = new Set();
          if (Math.hypot(i, k) * 0.25 <= 2.4) for (let h = b.y - 3.6; h < b.y + 3; h += 0.3) cotas.add(L.piso(x, z, h));
          for (const y of cotas) if (Math.abs(y - b.y) < 3 && L.livre(x, y, z)) { dePe++; if (!ve(x, y, z, b)) cegos++; }
        }
        /* o piso é o mais alto da coluna (o que se vê de cima: pátio, laje, relevo); só a sala da parada e as casas do morro têm telhado */
        return { semente, ...b, morro, porDentro: porDentro(b), atraves: cegos / (dePe || 1), ouro: ouro(b, casas), desnivel: +(L.piso(b.x, b.z, parada || morro ? b.y + 1.3 : 1e4) - b.y).toFixed(3), vistos, casas: casas.length, veem: +(casas.filter(c => ve(...c, b)).length / (casas.length || 1)).toFixed(2),
          sai: alto || L.anda(b, 12).saiu,
          livre: L.livre(b.x, b.y, b.z, 0.5), agua: b.y - t.WATER_LEVEL, ladeira: t.slopeAt(b.x, b.z),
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

  it('nenhum tem peça desenhada por dentro (a pedra solta da ruína enterrava uma quina dele 35 cm)', () => {
    const com = [...R, ...S].filter(b => b.porDentro);
    console.log(`      ${com.length} de ${R.length + S.length} com desenho por dentro`);
    assert.equal(com.length, 0, mostra(com));
  });

  it('cada um se vê: de 12 das 24 direções a 3 m (o do mercado era de 4); em sala e no morro, de onde se anda ao lado dele', () => {
    const fora = R.filter(b => !b.parada && !b.morro && b.vistos < 12), dentro = R.filter(b => b.veem < 2 / 3);
    console.log(`      a céu aberto o pior é ${Math.min(...R.filter(b => !b.parada && !b.morro).map(b => b.vistos))} de 24; de quem está ao lado, o pior é visto de ${Math.min(...R.map(b => b.veem)) * 100} % dos lugares`);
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

  /* o morro (js/favela.js) traz três baús, os mesmos do solo; com só três não valia pular lá, e a partida espalha outros */
  it('o morro vale a queda: 9 a 12 baús em toda semente, na rua, em cima de laje e dentro de casa, longe uns dos outros', () => {
    const noMorro = R.filter(b => b.morro), por = {}, lugares = new Set();
    for (const s of SEMENTES) {
      const l = noMorro.filter(b => b.semente === s), tipos = ['rua', 'laje', 'casa'].map(q => l.filter(b => b.morro === q).length), perto = Math.min(...l.flatMap((a, i) => l.slice(i + 1).map(b => Math.hypot(a.x - b.x, a.z - b.z))));
      assert.ok(l.length >= 9 && l.length <= 12, `semente ${s}: ${l.length} baús no morro`); assert.ok(Math.min(...tipos) >= 2, `semente ${s}: rua, laje, casa: ${tipos}`); assert.ok(perto > 6, `semente ${s}: dois baús a ${perto.toFixed(1)} m`);
      for (const b of l) { por[b.morro] = (por[b.morro] || 0) + 1; lugares.add(`${Math.round(b.x / 3)},${Math.round(b.z / 3)}`); }
      assert.deepEqual(l.filter(b => b.key.startsWith('favela-')).map(b => b.key), ['favela-chefe', 'favela-norte', 'favela-sul']);
      assert.deepEqual(l.filter(b => !/^(favela-|m\d)/.test(b.key)), [], `semente ${s}: o sorteio do campo pôs baú no morro`);
    }
    console.log(`      ${noMorro.length} no morro em ${N} sementes: ${JSON.stringify(por)}, em ${lugares.size} lugares diferentes`);
    assert.ok(lugares.size > 40, `a semente não muda o lugar: ${lugares.size} lugares em ${N} partidas`);      // em 16; com a mesma lista toda partida seriam 11
  });

  /* o braço de quem abre é uma distância em linha reta, sem olhar parede (js/bausdapartida.js): 2,4 m e 3 m de altura */
  it('nenhum dos espalhados no morro se abre através de parede ou de laje', () => {
    const cegos = R.filter(b => /^m\d/.test(b.key) && b.atraves > 0.02);
    console.log(`      o pior dos espalhados se abre sem ver de ${(100 * Math.max(...R.filter(b => /^m\d/.test(b.key)).map(b => b.atraves))).toFixed(1)} % dos lugares`);
    assert.deepEqual(cegos.map(b => `${b.semente} ${b.key}: ${(100 * b.atraves).toFixed(0)} %`), []);
  });

  /* contra a malha que se vê, e não contra as caixas que o módulo leu. A tinta do chão passa até 10 cm do piso em que se anda */
  it('nenhum dos do morro está enterrado nem dentro de móvel: nada do que se desenha atravessa a caixa dele', async () => {
    const dentro = []; let n = 0;
    for (const s of [14, 514, 424242]) {
      const { t, malhas, THREE: T } = await favelaDesenhada(s, { guarda: false }), tri = new T.Triangle(), P = ['a', 'b', 'c'].map(k => tri[k]), L = ['a', 'b', 'c'].map(() => new T.Vector3());
      const caixa = new T.Box3(new T.Vector3(-0.44, 0.12, -0.29), new T.Vector3(0.44, 0.6, 0.29));
      const baus = (await Bots.createBotWorldGeometry(s)).baus.filter(b => t.heightAt.favela.dentro(b.x, b.z, 2)).map(b => ({ ...b, volta: new T.Matrix4().makeRotationY(b.ry).setPosition(b.x, b.y, b.z).invert(), quem: 0 })); n += baus.length;
      for (const m of malhas) for (let i = 0, I = m.geometry.index; i < I.count; i += 3) {
        L.forEach((v, k) => v.fromBufferAttribute(m.geometry.attributes.position, I.getX(i + k)));
        for (const b of baus) {
          if (Math.min(L[0].x, L[1].x, L[2].x) > b.x + 0.6 || Math.max(L[0].x, L[1].x, L[2].x) < b.x - 0.6 || Math.min(L[0].z, L[1].z, L[2].z) > b.z + 0.6 || Math.max(L[0].z, L[1].z, L[2].z) < b.z - 0.6) continue;
          P.forEach((v, k) => v.copy(L[k]).applyMatrix4(b.volta)); if (caixa.intersectsTriangle(tri)) b.quem++;
        }
      }
      dentro.push(...baus.filter(b => b.quem).map(b => `semente ${s}, ${b.key} em (${b.x}, ${b.z}): ${b.quem} triângulos`));
    }
    console.log(`      ${n} do morro contra a malha desenhada: ${dentro.length} com desenho dentro`); assert.ok(n >= 27); assert.deepEqual(dentro, []);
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
