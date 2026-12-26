/* ================================================================
   QA — DRAW CALLS DO MUNDO (porte Quest 3)

   O orçamento do Quest 3 é 180 draw calls POR OLHO; a pose de castelo
   media 702 em estéreo (sessão immersive-vr real, mundo congelado com
   `setTimeScale(0)`, sombra desligada, seed 424242). A atribuição por
   subtração de conjuntos fechou exata — 460 do "mundo", 140 da grama,
   102 de personagens/veículos — e mostrou que o grande bloco do mundo
   NÃO é a cidade nem as estruturas (essas já são meshes mescladas de 1
   call cada): é PROP DE GLB ENTREGUE CRU.

     · 1 barril de madeira  = 20 malhas, UM material  → 20 calls por olho
     · casa da árvore       = 14 malhas, DOIS materiais
     · acampamento do spawn = 3 lenhas + 7 pedras + banco, cada uma solta
     · 15 pássaros          = 15 malhas com a MESMA geometria e material

   Este arquivo é a rede do que não pode mudar junto com o corte:

     1. a contagem de malhas cai de verdade (é o que vira draw call);
     2. a APARÊNCIA não muda — para cada material, a caixa que os
        vértices ocupam NO MUNDO é a mesma casa decimal por casa decimal
        que em HEAD (os dourados abaixo saíram do jogo ANTES da fusão);
     3. os pássaros continuam VOANDO — instanciar não pode congelar
        bicho no céu, então o teste cobra deslocamento das instâncias e
        que eles sigam em bandos separados;
     4. o contrato do `Math.random` seedado não anda: fundir cria objetos
        THREE novos e cada UUID come 4 sorteios do stream do worldgen, por
        isso toda fusão em módulo seedado roda dentro de `noSeed`. O
        retrato do mundo (sítios, vagas de veículo) tem que bater com o
        de test/carregamento-determinismo.test.js.

   Dourados colhidos em HEAD bbe6b48 com WORLD_SEED=424242.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');
const { CHROME, bootGame } = require('./helpers/harness');
const Bots = require('../scripts/bots.js');

const PORTA = 3490;

/* Caixa [min, max] que os vértices DAQUELE material ocupam, com o prop já
   assentado: X e Z no MUNDO, Y em metros ACIMA DO CHÃO DESENHADO debaixo da peça
   (raio contra os triângulos do `terrainMesh`). Fundir só reescreve como se
   desenha: se um número aqui se mexe, a fusão mexeu no que se vê.

   O Y era a cota absoluta, e a estrada (6c3cb81) subiu o relevo debaixo do refúgio:
   três barris e a casa reprovaram sem mudar nada. X e Z são os de HEAD bbe6b48; o Y
   é o de lá menos o chão de lá (o relevo de antes da estrada, refeito da semente:
   barris 7,982 5,776 7,300 -1,325 -0,181 -1,120, casa -1,176, mercado 6,922, spawn
   2,527). Todos dão zero: a peça nasce encostada no chão, antes e agora. */
const OURO = {
  // os 6 barris (`wooden_barrel.glb`), na ordem em que game.js os assenta
  barris: [
    [[-231.387, 0, 115.609], [-230.612, 1.05, 116.409]],
    [[-242.387, 0, 113.609], [-241.611, 1.05, 114.390]],
    [[-233.391, 0, 105.608], [-232.611, 1.05, 106.393]],
    [[315.994, 0, -159.779], [316.767, 1.05, -159.005]],
    [[308.989, 0, -165.802], [309.771, 1.05, -165.002]],
    [[313.992, 0, -166.784], [314.764, 1.05, -166.004]],
  ],
  // casa da árvore: dois materiais, duas caixas. 3 m mais baixa desde 2026-12-26: a ilha de pedra dela
  // ficava no ar, e o gramado agora encosta no chão (test/refugio-chao.test.js)
  casa: {
    'ffffff|map': [[308.200, -3, -167.046], [315.460, 10, -155.746]],
    '7b77c1|-': [[310.959, -2.248, -162.387], [313.297, -0.507, -160.468]],
  },
  // mercado: já vinha com uma malha só — a fusão não pode piorá-lo. Desde 2026-12-26 os caixotes e potes
  // soltos descem até a areia (o mais baixo, 1,31 m) e o estrado tem uma base de pedra (js/mercado.js)
  mercado: {
    'ffffff|map': [[-241.843, -1.305, 105.150], [-230.693, 7, 118.103]],
    '8b857a|-': [[-242.054, -1.565, 106.385], [-231.259, 0.5, 118.105]],
  },
  // acampamento do spawn: união das 3 lenhas + banco (madeira)
  campoMadeira: [[1.350, -0.198, -2.414], [3.050, 0.756, -0.040]],
  /* As 7 pedras: o raio de cada uma é `rand(0.09, 0.15)` do stream seedado, que anda
     toda vez que o relevo muda (o laço das flores sorteia de novo no que é íngreme).
     A caixa da união foi recapturada duas vezes por isso. O que não anda é a RODA:
     o centro de cada pedra e a faixa do raio, medidos na malha fundida. */
  campoPedra: { centro: [2, 0.06, -2], roda: 0.78, raio: [0.09, 0.15], verticesPorPedra: 48 },
  /* Drop de munição, em coordenadas LOCAIS do modelo. Estes dois não vêm de
     captura: saem da geometria escrita em js/pickups.js, e é justamente por
     isso que provam a fusão. A caixa é `RoundedBoxGeometry(0.5, 0.3, 0.34)`
     na origem; as três cápsulas são cilindros de raio 0,045 e altura 0,22,
     centrados em y = 0,22 e x = −0,12 / 0 / 0,12 — e o cilindro de 8 gomos
     tem vértice exatamente em ±raio nos dois eixos (θ = 0°, 90°, 180°, 270°). */
  dropCaixa: [[-0.250, -0.150, -0.170], [0.250, 0.150, 0.170]],
  dropLatao: [[-0.165, 0.110, -0.045], [0.165, 0.330, 0.045]],
};

/* Teto de draw calls da pose de castelo, MONO e com o mundo congelado — a
   mesma medição que o teste faz mais abaixo. Medido em HEAD (bbe6b48): 496.
   Depois da fusão: 406. O teto de 460 pega de volta uma regressão do tamanho
   da que este arquivo fecha e ainda deixa folga pra IA e clima moverem quem
   está no frustum entre execuções. */
const TETO_CASTELO = 460;

const TOL = 2e-3;

function perto(atual, esperado, rotulo) {
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 3; j++) {
      assert.ok(Math.abs(atual[i][j] - esperado[i][j]) <= TOL,
        `${rotulo}: caixa[${i}][${j}] = ${atual[i][j]}, esperado ${esperado[i][j]} (tol ${TOL})`);
    }
  }
}

/* Roda NA PÁGINA: caixa por material, em coordenadas de mundo, lendo vértice
   a vértice. Vale para malha solta e para malha mesclada — é o mesmo
   conjunto de pontos, só reagrupado. */
function sondaNaPagina() {
  const MP = window.__MP;
  const round = v => Math.round(v * 1000) / 1000;
  const T = MP.THREE, terreno = window.__game.terrainMesh, raio = new T.Raycaster();
  terreno.updateWorldMatrix(true, false);
  const chao = (x, z) => { raio.set(new T.Vector3(x, 500, z), new T.Vector3(0, -1, 0)); return raio.intersectObject(terreno, false)[0].point.y; };
  const sobreOChao = (caixa, y) => caixa.map(([a, b, c]) => [a, round(b - y), c]);

  /* `relativo`: mede no espaço da própria raiz em vez do mundo — é o que serve
     pra coisa que anda (o drop gira e flutua; a caixa dele só é comparável
     entre execuções em coordenadas locais). */
  function caixaPorMaterial(raiz, relativo) {
    raiz.updateMatrixWorld(true);
    const inv = relativo ? raiz.matrixWorld.clone().invert() : null;
    const _m = raiz.matrixWorld.clone();
    const porMat = {};
    let meshes = 0;
    raiz.traverse(n => {
      if (!n.isMesh) return;
      meshes++;
      const g = n.geometry, p = g.attributes.position;
      if (!p) return;
      const mats = Array.isArray(n.material) ? n.material : [n.material];
      const grupos = (g.groups && g.groups.length) ? g.groups
        : [{ start: 0, count: -1, materialIndex: 0 }];
      for (const grp of grupos) {
        const m = mats[grp.materialIndex] || mats[0];
        if (!m) continue;
        const chave = (m.color && m.color.getHexString ? m.color.getHexString() : '-') +
          '|' + (m.map ? 'map' : '-');
        if (!porMat[chave]) porMat[chave] = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]];
        const b = porMat[chave];
        const total = g.index ? g.index.count : p.count;
        const ini = grp.start || 0;
        const fim = grp.count === -1 ? total : Math.min(total, ini + grp.count);
        const e = (inv ? _m.multiplyMatrices(inv, n.matrixWorld) : n.matrixWorld).elements;
        for (let i = ini; i < fim; i++) {
          const vi = g.index ? g.index.getX(i) : i;
          const vx = p.getX(vi), vy = p.getY(vi), vz = p.getZ(vi);
          const w = 1 / ((e[3] * vx + e[7] * vy + e[11] * vz + e[15]) || 1);
          const x = (e[0] * vx + e[4] * vy + e[8] * vz + e[12]) * w;
          const y = (e[1] * vx + e[5] * vy + e[9] * vz + e[13]) * w;
          const z = (e[2] * vx + e[6] * vy + e[10] * vz + e[14]) * w;
          if (x < b[0][0]) b[0][0] = x;
          if (y < b[0][1]) b[0][1] = y;
          if (z < b[0][2]) b[0][2] = z;
          if (x > b[1][0]) b[1][0] = x;
          if (y > b[1][1]) b[1][1] = y;
          if (z > b[1][2]) b[1][2] = z;
        }
      }
    });
    for (const k in porMat) porMat[k] = porMat[k].map(a => a.map(round));
    return { meshes, porMat };
  }

  /* Marca do prop: o nome dos nós do GLB sobrevive ao clone e à fusão
     (a malha mesclada herda o nome do primeiro pedaço), então dá para
     achar cada prop sem depender do índice na cena. */
  const marcaDe = raiz => {
    let marca = '';
    raiz.traverse(n => {
      if (marca || !n.name) return;
      if (/wooden_barrel|^base07/i.test(n.name)) marca = 'barril';
      else if (/Mercado/i.test(n.name)) marca = 'mercado';
      else if (/^Island$|^Tree$|tree_house/i.test(n.name)) marca = 'casa';
    });
    return marca;
  };

  const props = { barril: [], mercado: [], casa: [] };
  for (const o of MP.scene.children) {
    const marca = marcaDe(o);
    if (!marca) continue;
    const c = caixaPorMaterial(o), y = chao(o.position.x, o.position.z);
    for (const k in c.porMat) c.porMat[k] = sobreOChao(c.porMat[k], y);
    props[marca].push({ pos: o.position.toArray().map(round), ...c });
  }
  props.barril.sort((a, b) => (a.pos[0] - b.pos[0]) || (a.pos[2] - b.pos[2]));

  /* Acampamento do spawn: filhos diretos da cena, achados pela COR do
     material — é o que sobrevive a qualquer reorganização de malhas. */
  const porCor = hex => {
    const achados = [];
    for (const o of MP.scene.children) {
      if (!o.isMesh || o.isInstancedMesh) continue;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || !m.color || m.color.getHexString() !== hex) continue;
      if (Math.hypot(o.position.x - 2, o.position.z + 2) > 12) continue;
      achados.push(o);
    }
    return achados;
  };
  const uniao = lista => {
    const b = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]];
    for (const o of lista) {
      const c = caixaPorMaterial(o);
      for (const k in c.porMat) {
        const q = c.porMat[k];
        for (let j = 0; j < 3; j++) {
          if (q[0][j] < b[0][j]) b[0][j] = q[0][j];
          if (q[1][j] > b[1][j]) b[1][j] = q[1][j];
        }
      }
    }
    return b.map(a => a.map(round));
  };
  const madeira = porCor('6b4a2e'), pedra = porCor('7e7a73'), campY = chao(2, -2);
  /* cada pedra da malha fundida: centro e raio dos 48 vértices dela */
  const pedras = [];
  for (const o of pedra) {
    o.updateMatrixWorld(true);
    const p = o.geometry.attributes.position, v = new T.Vector3();
    for (let i = 0; i + 48 <= p.count; i += 48) {
      const b = new T.Box3();
      for (let k = i; k < i + 48; k++) b.expandByPoint(v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld));
      const c = b.getCenter(new T.Vector3());
      pedras.push({ c: [round(c.x), round(c.y - campY), round(c.z)], r: round((b.max.y - b.min.y) / 2), vertices: p.count });
    }
  }

  /* Pássaros: 15 planos escuros idênticos. Depois do corte tem que ser UMA
     InstancedMesh — e ela precisa estar VOANDO, não parada no céu. */
  const passarosSoltos = MP.scene.children.filter(o => o.isMesh && !o.isInstancedMesh &&
    o.material && o.material.color && o.material.color.getHexString() === '1d2126');
  const passarosInst = MP.scene.children.filter(o => o.isInstancedMesh &&
    o.material && o.material.color && o.material.color.getHexString() === '1d2126');

  /* Drops de munição/kit: o pool tem 26 raízes com os 5 modelos dentro (só um
     visível por vez). Conta as malhas do modelo de MUNIÇÃO, que era o pior. */
  const pickups = [];
  for (const o of MP.scene.children) {
    let temLatao = false, temCaixa = false;
    o.traverse(n => {
      if (!n.isMesh || !n.material || !n.material.color) return;
      const hex = n.material.color.getHexString();
      if (hex === 'd9b04e') temLatao = true;
      if (hex === '3a4a2e') temCaixa = true;
    });
    if (!temLatao || !temCaixa) continue;
    // o modelo de munição é o filho que carrega os dois materiais
    for (const modelo of o.children) {
      let latao = false;
      modelo.traverse(n => {
        if (n.isMesh && n.material && n.material.color &&
            n.material.color.getHexString() === 'd9b04e') latao = true;
      });
      if (latao) pickups.push(caixaPorMaterial(modelo, true));
    }
  }

  return {
    props,
    pickups,
    campo: {
      madeiraNos: madeira.length, madeiraCaixa: sobreOChao(uniao(madeira), campY),
      pedraNos: pedra.length, pedras,
    },
    passaros: {
      soltos: passarosSoltos.length,
      inst: passarosInst.length,
      instancias: passarosInst.length ? passarosInst[0].count : 0,
    },
  };
}

/* Posições de mundo das 15 aves, seja qual for a forma que elas tenham. */
function posDosPassaros() {
  const MP = window.__MP;
  const ehAve = o => o.material && o.material.color && o.material.color.getHexString() === '1d2126';
  const inst = MP.scene.children.find(o => o.isInstancedMesh && ehAve(o));
  if (inst) {
    const out = [];
    const m = new (Object.getPrototypeOf(inst.matrixWorld).constructor)();
    for (let i = 0; i < inst.count; i++) {
      inst.getMatrixAt(i, m);
      out.push([m.elements[12], m.elements[13], m.elements[14]]);
    }
    return out;
  }
  return MP.scene.children.filter(o => o.isMesh && ehAve(o))
    .map(o => [o.position.x, o.position.y, o.position.z]);
}

describe('draw calls do mundo — props de GLB, acampamento e pássaros', { skip: !CHROME }, () => {
  let h, sonda;

  before(async () => {
    h = await bootGame({ port: PORTA, worldSeed: '424242' });
    // os props de POI entram por load assíncrono de GLB: esperar o barril
    await h.page.waitForFunction(() => {
      const MP = window.__MP;
      return MP && MP.scene.children.some(o => {
        let achou = false;
        o.traverse(n => { if (/wooden_barrel|^base07/i.test(n.name || '')) achou = true; });
        return achou;
      });
    }, { timeout: 180000, polling: 500 });
    sonda = await h.play(sondaNaPagina);
  });

  after(async () => { if (h) await h.close(); });

  it('barril de madeira: uma malha por material, silhueta intacta', () => {
    assert.equal(sonda.props.barril.length, 6, 'os 6 barris continuam no mundo');
    const ordenado = OURO.barris.slice().sort((a, b) => (a[0][0] - b[0][0]) || (a[0][2] - b[0][2]));
    sonda.props.barril.forEach((b, i) => {
      assert.ok(b.meshes <= 1, `barril ${i}: ${b.meshes} malhas (era 20, o alvo é 1)`);
      const chaves = Object.keys(b.porMat);
      assert.equal(chaves.length, 1, `barril ${i}: um material só`);
      perto(b.porMat[chaves[0]], ordenado[i], `barril ${i}`);
    });
  });

  it('casa da árvore: uma malha por material, silhueta intacta', () => {
    assert.equal(sonda.props.casa.length, 1);
    const casa = sonda.props.casa[0];
    assert.ok(casa.meshes <= 2, `casa da árvore: ${casa.meshes} malhas (era 14, o alvo é 2)`);
    for (const chave of Object.keys(OURO.casa)) {
      assert.ok(casa.porMat[chave], `casa da árvore: material ${chave} sumiu`);
      perto(casa.porMat[chave], OURO.casa[chave], `casa/${chave}`);
    }
  });

  it('mercado: uma malha para a barraca e uma para a base de pedra, com a mesma silhueta', () => {
    assert.equal(sonda.props.mercado.length, 1);
    const m = sonda.props.mercado[0];
    assert.equal(m.meshes, 2, `mercado: ${m.meshes} malhas (a barraca era 1 depois da fusão, e a base é 1)`);
    assert.deepEqual(Object.keys(m.porMat).sort(), Object.keys(OURO.mercado).sort(), 'mercado: os materiais');
    for (const chave of Object.keys(OURO.mercado)) perto(m.porMat[chave], OURO.mercado[chave], `mercado/${chave}`);
  });

  it('acampamento do spawn: madeira e pedra viram uma malha cada', () => {
    assert.equal(sonda.campo.madeiraNos, 1,
      `madeira do acampamento: ${sonda.campo.madeiraNos} malhas (eram 4)`);
    perto(sonda.campo.madeiraCaixa, OURO.campoMadeira, 'acampamento/madeira');
    assert.equal(sonda.campo.pedraNos, 1,
      `pedras do acampamento: ${sonda.campo.pedraNos} malhas (eram 7)`);
    const P = OURO.campoPedra;
    assert.equal(sonda.campo.pedras.length, 7, 'as 7 pedras continuam na roda');
    assert.equal(sonda.campo.pedras[0].vertices, 7 * P.verticesPorPedra, 'a fusão não perde nem inventa vértice');
    sonda.campo.pedras.forEach(({ c, r }, i) => {
      const a = i / 7 * 2 * Math.PI;
      const alvo = [P.centro[0] + Math.cos(a) * P.roda, P.centro[1], P.centro[2] + Math.sin(a) * P.roda];
      // a esfera de 7 gomos não é simétrica em X: o centro da caixa dela sai até 5 % do raio
      c.forEach((v, j) => assert.ok(Math.abs(v - alvo[j]) <= (j === 1 ? TOL : 0.05 * r + TOL), `pedra ${i}: centro ${c}, esperado ${alvo.map(q => q.toFixed(3))}`));
      assert.ok(r >= P.raio[0] - TOL && r <= P.raio[1] + TOL, `pedra ${i}: raio ${r}`);
    });
    assert.ok(new Set(sonda.campo.pedras.map(q => q.r)).size >= 4, 'as pedras têm tamanhos diferentes');
  });

  it('drop de munição: caixa e latão, duas malhas', () => {
    assert.ok(sonda.pickups.length >= 20, `pool de drops encontrado (${sonda.pickups.length})`);
    for (const p of sonda.pickups) {
      assert.equal(p.meshes, 2, `drop de munição: ${p.meshes} malhas (eram 4)`);
      assert.deepEqual(Object.keys(p.porMat).sort(), ['3a4a2e|-', 'd9b04e|-'],
        'os dois materiais do drop continuam os mesmos');
    }
    // as 3 cápsulas de latão fundidas ocupam exatamente o mesmo espaço
    perto(sonda.pickups[0].porMat['d9b04e|-'], OURO.dropLatao, 'drop/latão');
    perto(sonda.pickups[0].porMat['3a4a2e|-'], OURO.dropCaixa, 'drop/caixa');
  });

  it('orçamento de draw calls do mundo na pose de castelo', async () => {
    const medido = await h.play(() => {
      const G = window.__game, MP = window.__MP, R = MP.renderer;
      const P = G.Structures.FORT_POS;
      G.player.pos.set(P.x, G.groundAt(P.x, P.z, 999) + 1, P.z);
      G.player.vel.set(0, 0, 0);
      const autoSalvo = R.info.autoReset, sombraSalva = R.shadowMap.enabled;
      R.info.autoReset = false;
      R.shadowMap.enabled = false;
      const frame = () => {
        G.tick(0);                        // mundo CONGELADO: a conta é estável
        R.info.reset();
        R.render(MP.scene, MP.camera);
        return R.info.render.calls;
      };
      for (let i = 0; i < 40; i++) frame();   // assenta stream de grama e frustum
      const amostras = [];
      for (let i = 0; i < 7; i++) amostras.push(frame());
      R.info.autoReset = autoSalvo;
      R.shadowMap.enabled = sombraSalva;
      amostras.sort((a, b) => a - b);
      return { mediana: amostras[3], min: amostras[0], max: amostras[6] };
    });
    assert.equal(medido.min, medido.max, 'mundo congelado dá frame estável');
    assert.ok(medido.mediana <= TETO_CASTELO,
      `pose de castelo: ${medido.mediana} draw calls (teto ${TETO_CASTELO}; ` +
      'em HEAD, antes da fusão, eram 496 nesta mesma medição mono)');
  });

  it('pássaros: uma InstancedMesh de 15 — e continuam voando', async () => {
    assert.equal(sonda.passaros.soltos, 0, 'nenhum pássaro solto sobrou');
    assert.equal(sonda.passaros.inst, 1, 'os pássaros viraram UMA InstancedMesh');
    assert.equal(sonda.passaros.instancias, 15, '15 aves, como sempre');

    const antes = await h.play(posDosPassaros);
    await h.play(() => window.QA.tick(60, 1 / 60));   // 1 s de jogo
    const depois = await h.play(posDosPassaros);
    assert.equal(antes.length, 15);
    const andou = antes.map((p, i) => Math.hypot(
      depois[i][0] - p[0], depois[i][1] - p[1], depois[i][2] - p[2]));
    assert.ok(andou.every(d => d > 0.5),
      `toda ave voa em 1 s (mínimo medido ${Math.min(...andou).toFixed(2)} m)`);
    // três bandos: as aves não podem ter colapsado num ponto só
    const espalhamento = Math.max(...depois.map(p => Math.hypot(p[0], p[2]))) -
      Math.min(...depois.map(p => Math.hypot(p[0], p[2])));
    assert.ok(espalhamento > 50, `bandos separados (espalhamento ${espalhamento.toFixed(0)} m)`);
  });

  /* ================================================================
     FEIXES DE FINDABILITY (js/farbeacon.js)

     Os 6 feixes verticais — 5 marcos de atração (js/maptoys.js) e o
     ninho do atirador (js/secrets.js) — existem PARA serem vistos de
     longe: são declarados `fog: false` justamente por isso. Eles são a
     única coisa que impedia encurtar `camera.far` de 1020 m para os
     420 m em que a névoa já satura, um corte medido em −126 draw calls
     estéreo na pose de castelo.

     Duas coisas os prendiam:

     1. `transparent` + `DoubleSide` faz o three desenhar a malha em DOIS
        passes (traseiras, depois frentes). Em mistura ADITIVA com
        `depthWrite: false` a ordem não muda um pixel — o segundo passe
        era draw call jogada fora. Medido: 6 stereo por frame.
     2. Além do plano far a geometria é RECORTADA pela GPU, e o objeto
        ainda é descartado no culling da CPU. O truque é o mesmo que o
        addon `Sky` do three usa há anos: prender o z de clip no far em
        vez de deixar recortar.

     Este bloco é a rede dos dois: se alguém tirar o `forceSinglePass`,
     o passe duplo volta; se alguém tirar o clamp do vertex shader, o
     feixe distante SOME com far curto — e o caso de pixel abaixo é o
     que enxerga isso (foi verificado removendo o clamp: 0 pixels).
     ================================================================ */

  /* Onde cada feixe nasce e o tamanho dele. O LUGAR é da semente: as atrações e o
     ninho procuram o ponto mais vazio do mapa, e toda construção nova os muda (em
     2026-09-28 as construções, agora a estrada). Por isso o esperado sai da planta
     que os bots e o servidor calculam em Node (js/obstaculos.js, js/secrets-core.js),
     mais o afastamento de cada mastro. O tamanho e a base são os das 6 malhas soltas
     de 3cc8eea: 1,9 × 46 × 1,9 m com a base no chão, e 1,6 × 32 × 1,6 m acima do
     telhado da torre (tampo a 6,34 m, mais 4,3: o telhado subiu para cima da cabeça
     de quem está no tampo, e o feixe do ninho subiu junto). */
  const FEIXES = {
    'd7343a': ['canhao', 3.2, 0], '8a3ffb': ['cama', 3.4, 0], 'ffe14a': ['galeria', -6, 0],
    'ff8ad4': ['fogos', 2.2, 2.2], '53c7ff': ['xilofone', 0, -3], 'ff3b30': ['ninho', 0, 0],
  };
  const planta = async () => {
    const mod = f => import(url.pathToFileURL(path.join(__dirname, '..', 'js', f)).href);
    const [P, O, S] = await Promise.all(['paredes.js', 'obstaculos.js', 'secrets-core.js'].map(mod));
    const t = await Bots.createBotTerrain(424242);
    const args = { worldSeed: 424242, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY };
    const { sites: sitios } = P.construirMundoSolido(args).plano;
    return { ...O.atracoesDaSemente({ ...args, biomeAt: t.biomeAt, sitios }), ninho: S.pickNestTower(sitios) };
  };

  /* Roda na página: acha as malhas de farol pelo carimbo do módulo e
     devolve, POR COR DE FEIXE, a caixa de mundo dos vértices daquela cor. */
  function sondaFeixes() {
    const MP = window.__MP, THREE = MP.THREE;
    const round = v => Math.round(v * 1000) / 1000;
    const farois = [], aditivosSoltos = [];
    MP.scene.traverse(o => {
      const m = o.material;
      if (!o.isMesh || !m || Array.isArray(m)) return;
      if (m.userData && m.userData.farbeacon) { farois.push(o); return; }
      // sobra de feixe solto: aditivo + fog:false, o desenho antigo
      if (m.type === 'MeshBasicMaterial' && m.fog === false &&
          m.blending === THREE.AdditiveBlending) aditivosSoltos.push(o);
    });

    const porCor = {};
    let malhas = 0;
    for (const o of farois) {
      malhas++;
      o.updateMatrixWorld(true);
      const g = o.geometry, p = g.attributes.position, cor = g.attributes.color;
      const v = new THREE.Vector3(), c = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        // a cor por vértice está no espaço de trabalho (linear): volta pra sRGB
        // pra bater com o getHexString() do material que existia antes
        c.fromBufferAttribute(cor, i);
        const chave = c.getHexString(THREE.SRGBColorSpace);
        if (!porCor[chave]) porCor[chave] = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]];
        const b = porCor[chave];
        for (let j = 0; j < 3; j++) {
          const q = v.getComponent(j);
          if (q < b[0][j]) b[0][j] = q;
          if (q > b[1][j]) b[1][j] = q;
        }
      }
    }
    for (const k in porCor) porCor[k] = porCor[k].map(a => a.map(round));
    // o chão desenhado debaixo do meio de cada feixe
    const terreno = window.__game.terrainMesh, raio = new THREE.Raycaster(), chao = {};
    terreno.updateWorldMatrix(true, false);
    for (const k in porCor) {
      const [a, b] = porCor[k];
      raio.set(new THREE.Vector3((a[0] + b[0]) / 2, 500, (a[2] + b[2]) / 2), new THREE.Vector3(0, -1, 0));
      chao[k] = raio.intersectObject(terreno, false)[0].point.y;
    }

    return {
      chao, malhas, soltos: aditivosSoltos.length, porCor,
      props: farois.map(o => ({
        nome: o.name,
        forceSinglePass: o.material.forceSinglePass === true,
        fog: o.material.fog,
        aditivo: o.material.blending === THREE.AdditiveBlending,
        depthWrite: o.material.depthWrite,
        vertexColors: o.material.vertexColors === true,
        frustumCulled: o.frustumCulled,
        opacidade: o.material.opacity,
        // o clamp do far tem que estar NO SHADER COMPILADO, não só na fonte
        clampNoPrograma: !!(o.material.program &&
          /gl_Position\.z\s*=\s*min/.test(o.material.program.vertexShader || '')),
      })),
    };
  }

  it('feixes de findability: uma malha por módulo, em passe único', async () => {
    const r = await h.play(sondaFeixes);
    assert.equal(r.soltos, 0,
      `${r.soltos} feixes ainda soltos: cada um paga draw call por conta`);
    assert.equal(r.malhas, 2,
      `os 6 feixes viraram ${r.malhas} malhas (o alvo é 2: atrações + segredo)`);
    for (const p of r.props) {
      assert.equal(p.forceSinglePass, true,
        `${p.nome}: sem forceSinglePass, transparent+DoubleSide paga DOIS passes`);
      assert.equal(p.fog, false, `${p.nome}: o feixe tem que furar a névoa`);
      assert.equal(p.aditivo, true, `${p.nome}: mistura aditiva (é o que torna a ordem irrelevante)`);
      assert.equal(p.depthWrite, false, `${p.nome}: feixe não escreve profundidade`);
      assert.equal(p.vertexColors, true, `${p.nome}: a cor de cada feixe vive no vértice`);
      assert.equal(p.frustumCulled, false,
        `${p.nome}: com far curto o culling da CPU mataria o feixe distante`);
    }
  });

  it('feixes: cada cor está na atração dela, com o tamanho e a base de antes', async () => {
    const r = await h.play(sondaFeixes), P = await planta();
    const cores = Object.keys(r.porCor).sort();
    assert.deepEqual(cores, Object.keys(FEIXES).sort(),
      `as cores dos feixes mudaram: ${cores.join(',')}`);
    for (const cor of cores) {
      const [nome, dx, dz] = FEIXES[cor], { x, z } = P[nome], ninho = nome === 'ninho';
      const meia = ninho ? 0.8 : 0.95, base = ninho ? 10.64 : 0, alto = ninho ? 32 : 46;
      const [a, b] = r.porCor[cor], y = r.chao[cor];
      perto([[a[0], a[1] - y, a[2]], [b[0], b[1] - y, b[2]]],
        [[x + dx - meia, base, z + dz - meia], [x + dx + meia, base + alto, z + dz + meia]], `feixe ${cor} (${nome})`);
    }
  });

  it('feixes: com far = VIEW_DIST o feixe a 600 m ainda pinta pixels', async () => {
    const centros = Object.values((await h.play(sondaFeixes)).porCor).map(([a, b]) => a.map((v, i) => (v + b[i]) / 2));
    const medido = await h.play(centros => {
      const MP = window.__MP, THREE = MP.THREE, R = MP.renderer;
      // o feixe mais a oeste: 600 m para fora dele, todos os outros ficam ainda mais longe
      const alvo = new THREE.Vector3(...centros.reduce((m, c) => (c[0] < m[0] ? c : m)));
      const cam = new THREE.PerspectiveCamera(75,
        R.domElement.width / R.domElement.height, 0.08, MP.CFG.VIEW_DIST);
      // 600 m na horizontal e bem acima do relevo: linha de visada limpa
      cam.position.set(alvo.x - 600, alvo.y + 60, alvo.z);
      cam.lookAt(alvo);
      cam.updateMatrixWorld(true);

      const farois = [];
      MP.scene.traverse(o => {
        if (o.isMesh && o.material && !Array.isArray(o.material) &&
            o.material.userData && o.material.userData.farbeacon) farois.push(o);
      });

      const gl = R.getContext();
      const w = R.domElement.width, hh = R.domElement.height;
      const quadro = () => {
        R.render(MP.scene, cam);
        const buf = new Uint8Array(w * hh * 4);
        gl.readPixels(0, 0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        return buf;
      };
      const com = quadro();
      for (const f of farois) f.visible = false;
      const sem = quadro();
      for (const f of farois) f.visible = true;
      let difs = 0, maxD = 0;
      for (let i = 0; i < com.length; i += 4) {
        const d = Math.max(Math.abs(com[i] - sem[i]), Math.abs(com[i + 1] - sem[i + 1]),
          Math.abs(com[i + 2] - sem[i + 2]));
        if (d > 2) difs++;
        if (d > maxD) maxD = d;
      }
      const dist = Math.min(...centros.map(c => cam.position.distanceTo(new THREE.Vector3(...c))));
      return { difs, maxD, dist: Math.round(dist), far: MP.CFG.VIEW_DIST, pixels: w * hh };
    }, centros);
    assert.ok(medido.dist > medido.far,
      `a câmera do caso precisa estar ALÉM do far (${medido.dist} m contra far ${medido.far})`);
    assert.ok(medido.difs > 100,
      `com far = ${medido.far} m o feixe a ${medido.dist} m pintou só ${medido.difs} pixels ` +
      '(sem o clamp do vertex shader a GPU recorta o feixe e dá 0)');
  });

  it('feixes: os dois faróis juntos custam no máximo 2 draw calls', async () => {
    const medido = await h.play(() => {
      const G = window.__game, MP = window.__MP, R = MP.renderer;
      const farois = [];
      MP.scene.traverse(o => {
        if (o.isMesh && o.material && !Array.isArray(o.material) &&
            o.material.userData && o.material.userData.farbeacon) farois.push(o);
      });
      const autoSalvo = R.info.autoReset, sombraSalva = R.shadowMap.enabled;
      R.info.autoReset = false;
      R.shadowMap.enabled = false;
      const frame = () => {
        G.tick(0);
        R.info.reset();
        R.render(MP.scene, MP.camera);
        return R.info.render.calls;
      };
      for (let i = 0; i < 20; i++) frame();
      const com = frame();
      for (const f of farois) f.visible = false;
      for (let i = 0; i < 3; i++) frame();
      const sem = frame();
      for (const f of farois) f.visible = true;
      R.info.autoReset = autoSalvo;
      R.shadowMap.enabled = sombraSalva;
      return { com, sem, n: farois.length };
    });
    assert.equal(medido.n, 2, 'dois faróis na cena');
    assert.ok(medido.com - medido.sem <= 2,
      `os faróis custaram ${medido.com - medido.sem} draw calls mono (teto 2; ` +
      'em HEAD os 6 feixes soltos custavam 6, dois passes cada)');
  });
});

describe('o céu noturno cabe no campo de visão', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  /* O DOMO DE ESTRELAS MORAVA FORA DO ALCANCE DA CÂMERA. Ele era montado a
     1500 m e colado na câmera todo frame, contra um `far` de 1020: a GPU
     recortava quase tudo, e o jogador via um céu noturno 96% vazio sem que
     ninguém tivesse decidido isso. Medido em pixels de estrela pintados: 46
     com far 1020 contra 1082 com far 4000.

     Não é detalhe estético: enquanto o domo dependesse de um `far` longo, a
     maior alavanca de desempenho do porte VR ficava travada — encurtar o far
     acabaria com o céu. Trazer o domo para dentro do campo destrava as duas
     coisas de uma vez.

     Aqui se mede GEOMETRIA, não pixel: contagem de pixels de estrela é frágil
     (depende de exposição, de bloom, do horário e de onde a câmera está
     olhando) e já me devolveu zero nos dois lados de uma comparação em que o
     efeito existia. O que não é frágil é a distância do domo comparada ao
     alcance da câmera. */
  let h;
  before(async () => { h = await bootGame({ port: 3496 }); });
  after(async () => { if (h) await h.close(); });

  it('todas as estrelas ficam DENTRO do alcance da câmera', async () => {
    const r = await h.play(() => {
      const MP = window.__MP;
      let pontos = null;
      MP.scene.traverse(o => {
        // o domo, e não os olhos de gato da pista, que também são muitos pontos (js/estradadesenho.js)
        if (!pontos && o.isPoints && o.material.isPointsMaterial && !o.material.sizeAttenuation
            && o.geometry.attributes.position.count > 300) pontos = o;
      });
      if (!pontos) return { achou: false };
      const p = pontos.geometry.attributes.position;
      let maxR = 0, minR = Infinity;
      for (let i = 0; i < p.count; i++) {
        const r2 = Math.hypot(p.getX(i), p.getY(i), p.getZ(i));
        if (r2 > maxR) maxR = r2;
        if (r2 < minR) minR = r2;
      }
      return {
        achou: true, n: p.count, maxR: +maxR.toFixed(1), minR: +minR.toFixed(1),
        far: MP.camera.far, temFog: pontos.material.fog !== false,
      };
    });
    assert.equal(r.achou, true, 'não achei o domo de estrelas na cena');
    assert.ok(r.maxR < r.far,
      `a estrela mais distante está a ${r.maxR} m e a câmera enxerga até ${r.far} m: ` +
      'o céu noturno é recortado pela GPU antes de chegar na tela');
    assert.equal(r.temFog, false,
      'as estrelas recebem névoa: dentro do alcance da câmera elas sairiam LAVADAS, ' +
      'o que troca "recortadas" por "apagadas"');
    assert.ok(r.n >= 500, `o domo tem ${r.n} estrelas`);
  });

  it('e ficam FORA da névoa mais densa, para não virarem borrão', async () => {
    const r = await h.play(() => {
      const MP = window.__MP;
      return { fogFar: MP.scene.fog ? MP.scene.fog.far : null, far: MP.camera.far };
    });
    assert.ok(r.fogFar !== null, 'a cena perdeu a névoa');
    assert.ok(r.far <= r.fogFar + 1,
      `a câmera enxerga até ${r.far} m mas a névoa satura em ${r.fogFar}: ` +
      'tudo entre os dois é desenhado 100% da cor da névoa — pixel que não muda nada e custa draw call');
  });
});

/* O bloco dos esqueletos (quatro submalhas do GLB numa só, com atlas) saiu em
   2026-12-23 com o próprio GLB: os sete custavam 7 comandos e custam 1, medido em
   test/enemy-drawcalls.test.js. */
