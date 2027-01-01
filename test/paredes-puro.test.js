/* ================================================================
   PAREDES — o construtor do mundo sólido é PURO e serve ao servidor.

   js/paredes.js é importado pelo Node (servidor, bots) só com o que está em
   `dependencies`. Aqui, sem navegador:
     • o grafo de import não tem pacote nenhum (nem `three`), nem DOM;
     • não encosta no Math.random global (roda com ele ARMADO para explodir);
     • é determinístico por semente, e sementes diferentes dão plantas
       diferentes;
     • os espelhos do castelo (medida do sítio e colisores) batem BIT A BIT
       com js/castle.js — que o servidor não pode importar;
     • numa varredura de sementes, a planta nova mantém os invariantes que a
       varredura de 500 sementes do castelo cobrou (rampa ≤ 30°, órbita do
       Golem livre de cidade e de base, 2 bases, tudo construído);
     • a consulta segmento × caixas é a mesma conta do Structures.rayHit.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
const Bots = require('../scripts/bots.js');

const JS = path.join(__dirname, '..', 'js');
const importar = f => import(url.pathToFileURL(path.join(JS, f)).href);

const DA_LOJA = /^lote#\d+\/(bar|mercadinho|barbearia|farmacia)$/;   // js/mobilia-cidade.js
async function mundoDe(semente) {
  const P = await importar('paredes.js');
  const t = await Bots.createBotTerrain(semente);
  const args = { worldSeed: semente, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY };
  return { P, t, args, mundo: P.construirMundoSolido(args) };
}

describe('paredes.js é dado puro', () => {
  it('o grafo de import só tem módulos relativos do próprio jogo, nenhum pacote e nenhum DOM', () => {
    const vistos = new Set();
    const pendentes = ['paredes.js'];
    while (pendentes.length) {
      const f = pendentes.pop();
      if (vistos.has(f)) continue;
      vistos.add(f);
      const src = fs.readFileSync(path.join(JS, f), 'utf8');
      const codigo = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      for (const m of codigo.matchAll(/^\s*import\s[^'"]*['"]([^'"]+)['"]/gm)) {
        const esp = m[1];
        assert.ok(esp.startsWith('./'), `${f} importa o pacote "${esp}" — o servidor não pode depender disso`);
        pendentes.push(path.normalize(esp));
      }
      for (const proibido of [/\bdocument\s*[.[]/, /\bwindow\s*[.[]/, /\bglobalThis\b/, /\bTHREE\s*\./, /Math\.random\s*\(/])
        assert.ok(!proibido.test(codigo), `${f} usa ${proibido} — não é mais dado puro`);
    }
    assert.ok(vistos.size >= 2, `pré-condição: o grafo tem só ${[...vistos]}`);
  });

  it('não consome o Math.random global (roda com ele armado para explodir)', async () => {
    const P = await importar('paredes.js');
    const t = await Bots.createBotTerrain(424242);
    const R = Math.random;
    let chamadas = 0;
    Math.random = () => { chamadas++; throw new Error('paredes.js chamou Math.random'); };
    try {
      P.construirMundoSolido({ worldSeed: 424242, heightAt: t.heightAt, slopeAt: t.slopeAt,
        WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
    } finally { Math.random = R; }
    assert.equal(chamadas, 0);
  });

  it('mesma semente → mesmo mundo; semente diferente → planta diferente, cidade no mesmo desenho', async () => {
    const a = (await mundoDe(424242)).mundo, b = (await mundoDe(424242)).mundo, c = (await mundoDe(7)).mundo;
    assert.deepEqual(a.paredes, b.paredes);
    const rurais = m => m.paredes.filter(w => !w.city).map(w => [w.x0, w.z0]);
    const ra = rurais(a), rc = rurais(c);
    const dif = ra.filter((p, i) => Math.hypot(p[0] - rc[i][0], p[1] - rc[i][1]) > 1).length;
    assert.ok(dif > 100, `sementes 424242 e 7 deram só ${dif} caixas rurais em lugar diferente`);
    // a cidade não sorteia nada: mesmo desenho em planta, e a altura acompanha
    // só o chão do centro (gy), que o platô NÃO fixa por completo (5% do relevo).
    // EXCEÇÃO de propósito: o piso do saguão da Torre Nexus (laje + soleira) e
    // as muretas da rampa da porta acompanham o RELEVO da pegada — o piso fica
    // 3 cm acima do ponto mais alto do terreno ali, e a rampa desce até o
    // terreno de fora (js/paredes.js: pisoDoSaguao; test/torre-tela). Em planta
    // só o comprimento da rampa (z1 das muretas) muda; em altura, essas peças.
    const doSaguao = m => {
      const y = m.cidade.nexus.info.lobbyY;
      return m.paredes.map((w, i) => w.city && (m.origens[i] === 'nexus/mureta' ||
        (m.origens[i] === 'nexus/laje' && Math.abs(w.y1 - y) < 1e-9)));
    };
    // EXCEÇÃO da Fase 3, pelo mesmo motivo: as lojas dos térreos (js/mobilia-cidade.js) têm piso
    // plano 3 cm acima do relevo da sala, degraus na porta até a rua e os móveis em cima do piso;
    // as três coberturas sobem com o piso (em planta, as mesmas). Elas ficam fora da comparação
    // de altura, e as caixas da loja (cujo número de degraus é do relevo), fora da lista;
    const urbana = m => m.paredes.map((w, i) => w.city && !DA_LOJA.test(m.origens[i]));
    const ua = urbana(a), uc = urbana(c);
    const sa = doSaguao(a).filter((_, i) => ua[i]), sc = doSaguao(c).filter((_, i) => uc[i]);
    const mur = a.origens.filter((_, i) => ua[i]).map(o => o === 'nexus/mureta');
    // e o mobiliário da praça pousa no relevo debaixo dele (js/paredes.js, assentarNaPraca)
    const cob = a.origens.filter((_, i) => ua[i]).map(o => /\/cobertura$/.test(o) || o === 'acabamento/praça');
    const ca = a.paredes.filter((_, i) => ua[i]), cc = c.paredes.filter((_, i) => uc[i]);
    assert.equal(ca.length, cc.length);
    assert.equal(sa.filter(Boolean).length, 4, 'pré-condição: saguão = laje + soleira + 2 muretas');
    // o chão da cidade é plano, na mesma altura em todo mapa (js/terrain.js, test/cidade-plana)
    assert.equal(a.cidade.gy, c.cidade.gy, 'a cidade muda de altura com a semente');
    ca.forEach((w, i) => {
      assert.equal(sa[i], sc[i], `cidade #${i}: peça do saguão numa semente e não na outra`);
      const planta = mur[i] ? ['x0', 'x1', 'z0'] : ['x0', 'x1', 'z0', 'z1'];
      for (const k of planta) assert.equal(w[k], cc[i][k], `cidade #${i}.${k}`);
      if (sa[i] || cob[i]) return;
      for (const k of ['y0', 'y1'])
        assert.ok(Math.abs((w[k] - a.cidade.gy) - (cc[i][k] - c.cidade.gy)) < 1e-9, `cidade #${i}.${k} fora do gy`);
    });
  });

  it('semente 0/ausente cai em 424242, como a grama e os POIs do cliente', async () => {
    const P = await importar('paredes.js');
    assert.equal(P.sementeNormalizada(0), 424242);
    assert.equal(P.sementeNormalizada(undefined), 424242);
    assert.equal(P.sementeNormalizada('987654'), 987654);
    assert.equal(P.sementeNormalizada(-1), 4294967295);
  });
});

describe('espelhos do castelo batem com js/castle.js', () => {
  let P, C, terrenos;
  before(async () => {
    P = await importar('paredes.js');
    C = await importar('castle.js');
    terrenos = await Promise.all([424242, 1, 138].map(s => Bots.createBotTerrain(s)));
  });

  it('medirSitioCastelo == measureCastleSite (relevo real, 3 sementes × 12 sítios)', () => {
    let n = 0;
    for (const t of terrenos) for (let k = 0; k < 12; k++) {
      const a = k * 0.5236, r = 290 + k * 10;
      const center = { x: Math.cos(a) * r, z: Math.sin(a) * r };
      assert.deepEqual(P.medirSitioCastelo({ center, heightAt: t.heightAt }),
        C.measureCastleSite({ center, heightAt: t.heightAt }), `sítio ${JSON.stringify(center)}`);
      n++;
    }
    assert.equal(n, 36);
  });

  it('paredesDoCastelo == colisores de createCastle (mesma ordem, mesmos bits, mesmas marcas)', async () => {
    const avisos = console.warn;
    console.warn = () => {};   // o GLB não existe no Node: o castelo cai no fallback e avisa
    try {
      for (const t of terrenos) {
        const center = { x: 320, z: -260 };
        const walls = [];
        const castelo = C.createCastle({ center, heightAt: t.heightAt, scene: { add() {}, remove() {} }, csmMat: m => m,
          noSeed: fn => fn(), walls, platforms: [], fieldRoofs: [], modelUrl: 'file:///nao-existe.glb' });
        await castelo.ready; // o aviso do fallback sai aqui, ainda silenciado
        const nossas = P.paredesDoCastelo(P.medirSitioCastelo({ center, heightAt: t.heightAt }));
        assert.equal(nossas.length, walls.length);
        walls.forEach((w, i) => {
          for (const k of ['x0', 'x1', 'y0', 'y1', 'z0', 'z1'])
            assert.equal(nossas[i][k], w[k], `castelo #${i} (${w.part}).${k}`);
          assert.equal(nossas[i].part, w.part);
          assert.equal(!!nossas[i].noCollide, !!w.noCollide, `castelo #${i} (${w.part}).noCollide`);
        });
      }
    } finally { console.warn = avisos; }
  });
});

describe('planta nova mantém os invariantes (varredura em Node)', () => {
  it('120 sementes: tudo construído, rampa ≤ 30°, órbita do Golem livre de cidade e de base', async () => {
    const P = await importar('paredes.js');
    const falhas = [];
    let ms = 0, contagem = null, daEstrada = 0, doMorro = 0, daTorre = 0, daLoja = 0;
    for (let s = 0; s < 120; s++) {
      const semente = s === 0 ? 424242 : (Math.imul(s, 2654435761) >>> 0);
      const t = await Bots.createBotTerrain(semente);
      const t0 = performance.now();
      const m = P.construirMundoSolido({ worldSeed: semente, heightAt: t.heightAt, slopeAt: t.slopeAt,
        WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
      ms += performance.now() - t0;
      const pl = m.plano;
      const guarda = 30 + 1.5; // órbita + corpo do Golem (castle-layout.test.js)
      const pb = [];
      if (pl.torres.length !== 6 || pl.cabanas.length !== 6 || pl.ruinas.length !== 5 || pl.bases.length !== 2)
        pb.push(`construído ${pl.torres.length}/${pl.cabanas.length}/${pl.ruinas.length}/${pl.bases.length}`);
      if (pl.forte.x === P.FORTE_RESERVA.x && pl.forte.z === P.FORTE_RESERVA.z) pb.push('forte no ponto de reserva');
      else if (m.castelo.rampMaxSlopeDegrees > 30) pb.push(`rampa ${m.castelo.rampMaxSlopeDegrees.toFixed(2)}°`);
      const cidade = Math.hypot(pl.forte.x - t.CITY.x, pl.forte.z - t.CITY.z) - 88 - guarda;
      if (cidade < -1e-6) pb.push(`cidade invade a órbita (${cidade.toFixed(2)} m)`);
      for (const b of pl.bases) {
        const g = Math.hypot(Math.max(0, Math.abs(b.x - pl.forte.x) - 21), Math.max(0, Math.abs(b.z - pl.forte.z) - 15)) - guarda;
        if (g < -1e-6) pb.push(`base invade a órbita (${g.toFixed(2)} m)`);
      }
      for (const st of pl.sites) if (st.type !== 'cidade' && t.heightAt(st.x, st.z) < t.WATER_LEVEL + 1.5)
        pb.push(`${st.type} dentro d'água`);
      if (contagem === null) { contagem = m.paredes.length; daEstrada = m.origens.filter(o => o === 'ponte' || o === 'parada').length; doMorro = m.origens.filter(o => o === 'favela').length;
        daTorre = m.origens.filter(o => o.startsWith('nexus/') || o.startsWith('acabamento/torre')).length; daLoja = m.origens.filter(o => DA_LOJA.test(o)).length; }
      if (pb.length) falhas.push(`${semente}: ${pb.join('; ')}`);
    }
    assert.deepEqual(falhas, []);
    assert.ok(ms / 120 < 200, `construirMundoSolido custou ${(ms / 120).toFixed(1)} ms por semente`);
    // Era 303. O assentamento no terreno (js/paredes.js, test/predios-assentamento)
    // somou 78: o muro das 2 bases virou 25 + 38 trechos que acompanham a
    // encosta (eram 5 + 5 caixas inteiras) e o castelo ganhou a fundação sob
    // o portão + 12 degraus de aterro e 12 lajes de bala sob a rampa.
    // 381 → 581: os 10 degraus de cada um dos 20 lances da Torre Nexus
    // viraram caixas `noCollide` (barram bala, não empurram quem anda) —
    // antes a bala passava pelos degraus desenhados (test/torre-bala-escada).
    // 581 → 585: o saguão da torre ganhou piso (laje) e soleira na porta sul,
    // e a rampa da porta, duas muretas (test/torre-tela) — o jogador andava no
    // terreno, abaixo do chão desenhado.
    // 585 → 1133: o acabamento da cidade virou laje de bala (acabamentoDaCidade:
    // 212 dos prédios, 308 dos 28 postes — haste em 2 metades de 5 caixas +
    // luminária —, 9 da praça, 18 da Torre) e o castelo ganhou a laje do piso
    // do pátio (test/malha-desenhada/acabamento-bala, test/castelo-piso-bala).
    // 1133 → 1144: debaixo dos degraus baixos da escada que nasce do saguão
    // entra um bloqueio só de corpo (`noBullet`, laudo afb1ae8 §4.6) — 11 caixas
    // 1144 → 1143: a 2ª base saiu do caminho da estrada, de (278, −71) para
    // (244, −207), e o muro dela desce a encosta em um trecho a menos
    // 1143 → 1176: a frente dos térreos sem sala (pilares, testeira, toldo: 44
    // lajes) no lugar das 16 da porta, que ficavam DENTRO do pódio e ninguém
    // via, e de 3 marquises; mais 8 testeiras nos 4 térreos que se atravessam
    // 1176 → 1154: dois dos 28 postes nasciam dentro de prédio (um na sala do
    // lote 3, outro no lote 11) e não nascem mais: 11 caixas cada um
    // o Morro do Vagalume (js/favela.js) também entra por cima e tem conta própria em test/favela-sitio.test.js
    // A Torre Nexus (casca, interior e acabamento dela) tem conta própria desde a Fase 2: eram 303 das 1154
    // o acabamento do castelo (pecasDoCastelo: degraus do torreão, ameias, ...) tem conta própria em test/castelo-acabamento.test.js
    // 851 → 1068: as seis cabanas (js/mobilia-estrada.js) ganharam duas janelas de vão de verdade (a lateral
    // direita e o pano esquerdo da frente viram 4 peças cada: +6 por cabana) e o recheio — cama, lareira, mesa, banco,
    // baú, lenha e a varanda: 16 caixas de bala por cabana (+132); as cinco ruínas, o topo quebrado, o capitel, o
    // entulho alto, a coluna caída e a mochila do acampamento: 17 por ruína (+85)
    // 1068 → 1218: as duas bases militares ganharam o que tem dentro (js/base-militar.js), 75 por base: guarita,
    // contêiner, gerador, rádio, caixa-d'água, antena, munição, camas, e 5 paredes só de corpo por barraca (a
    // lona segura a bala pela malha dela, js/telhados.js)
    // 1218 → 1335: na cabana o assoalho, as quatro esquinas, o tablado e os degraus da frente seguram a bala (+38)
    // e cada pilha de lenha virou três fiadas (+24); na ruína toda pedra do entulho, por baixa que seja (+55)
    // As quatro lojas dos térreos (js/mobilia-cidade.js, Fase 3) têm conta própria: piso e 1 ou 2 caixas por
    // móvel (com o chão da cidade plano, a porta não precisa de degrau)
    // 1335 → 1459: a rua viva (árvores em canteiro, carros sob lona, banca, ponto, lixeiras: 102), os postes
    // de base, tubo em dois diâmetros, braço e semáforo (23 postes e 307 caixas, eram 26 e 286: 11 dos 26
    // ficavam no asfalto do pátio, da avenida e da transversal ou colados na parede e na esquina, e entram 4
    // nas esquinas e 4 nas entradas) e a placa do HOTEL NEXUS em cima da marquise do saguão do lote 0 (1)
    assert.equal(daLoja, 44, 'a semente 424242 devia ter 44 paredes nas lojas dos térreos');
    assert.equal(contagem - daEstrada - doMorro - daTorre - daLoja - P.pecasDoCastelo().length, 1459, 'a semente 424242 devia ter 1459 paredes fora da estrada, do morro, da torre, das lojas e do acabamento do castelo (sem o cofre)');
    // 303 → 572: a casa de escada do terraço (6 muros), o guarda-corpo do vão do lance A, a mobília dos
    // dez andares (235 caixas: as de desenho fino e os painéis acesos não viram parede) e o terraço recomposto (casa de
    // máquinas, condensadoras, duto, sacos, caixotes, caixa d'água, rufo e a caixa aberta da bazuca,
    // parede a parede, com o tubo e o estojo dos foguetes: 7 → 33)
    assert.equal(daTorre, 572, 'a Torre Nexus da semente 424242 devia ter 572 paredes');
    assert.ok(doMorro > 0, 'o morro não entrou nas paredes');
    // a estrada (js/paradas.js) entra por cima: tabuleiro da ponte e as sete paradas
    // 605 → 890: a mobília das casas, da loja, da lanchonete e da oficina (js/mobilia-estrada.js):
    // uma ou duas caixas por móvel (mesa e cadeira num volume só), a gôndola cheia num volume só e o detalhe solto que não é chapa
    // rente a um sólido; saíram as 31 caixas da mobília velha (cinco blocos por casa e o balcão do
    // fundo da lanchonete)
    // 884 → 878: os seis travesseiros das casas ficavam a 12 cm EXATOS do colchão e firmavam ou não pelo último
    // bit da cota (cliente × Node, test/paridade-semente/paredes-paridade); com 11 cm de altura são chapa rente e não viram parede
    // 878 → 902: a mesa das seis casas era um volume cheio até o chão; agora a parede é o tampo, e cada um dos
    // 24 pés segura a própria bala (test/movel-corpo.test.js)
    // 902 → 878: o posto novo (balizadores, lixeiras, calibrador e lava-rápido) entra, e o carro largado
    // passou de caixotes a malha (js/obstaculos.js segura a bala): na parede ficam só as duas caixas do corpo
    // 878 → 875: a garagem da oficina ficou vazia para se entrar de carro (js/oficina.js): saiu o carro de enfeite
    // e entraram o letreiro dela, que não é parede, e as latas de tinta
    // 875 → 878: a luneta do mirante ganhou cano, lente e ocular (js/luneta.js)
    // 878 → 884: os postes de luz do celeiro, da lanchonete e do mirante (poste e braço)
    // 884 → 893: vãos em que o carro entrava de ponta e não virava (test/carro-nao-prende): dois fardos no bico do
    // caminhão e o feno debaixo do mezanino do celeiro, e o quarto esteio da varanda das seis casas
    // 893 → 895: os dois fardos e as seis cercas saíram (abriam bolso novo e cerca solta); entraram o bebedouro e um
    // esteio no celeiro, os engradados atrás da oficina, o guarda-corpo do mirante e o volume das mesas da lanchonete
    assert.equal(daEstrada, 895, 'a ponte e as paradas da semente 424242 deviam somar 895 paredes');
  });
});

describe('consulta segmento × caixas (fase 2: visada dos bots)', () => {
  let P;
  before(async () => { P = await importar('paredes.js'); });
  const caixa = { x0: 0, x1: 2, y0: 0, y1: 3, z0: -1, z1: 1 };

  it('distância até a face, erro e raio paralelo — a conta do rayHit', () => {
    const q = P.criarConsultaParedes([caixa]);
    assert.equal(q.raio({ x: -5, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, 100), 5);          // face x0
    assert.equal(q.raio({ x: -5, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, 4), Infinity);     // curto demais
    assert.equal(q.raio({ x: -5, y: 5, z: 0 }, { x: 1, y: 0, z: 0 }, 100), Infinity);   // passa por cima
    assert.equal(q.raio({ x: 1, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, 100), Infinity);    // origem dentro: t0 = 0 não conta
    assert.equal(q.raio({ x: 5, y: 1, z: 0 }, { x: -1, y: 0, z: 0 }, 100), 3);          // de trás pra frente: face x1
  });

  it('segmentoBloqueado: atravessa, termina antes, passa ao lado, degenerado', () => {
    const q = P.criarConsultaParedes([caixa]);
    assert.equal(q.segmentoBloqueado({ x: -5, y: 1, z: 0 }, { x: 5, y: 1, z: 0 }), true);
    assert.equal(q.segmentoBloqueado({ x: -5, y: 1, z: 0 }, { x: -0.01, y: 1, z: 0 }), false);
    assert.equal(q.segmentoBloqueado({ x: -5, y: 1, z: 1.5 }, { x: 5, y: 1, z: 1.5 }), false);
    assert.equal(q.segmentoBloqueado({ x: -5, y: 1, z: 0 }, { x: -5, y: 1, z: 0 }), false);
  });

  it('no mundo: um prédio da cidade barra a reta que o atravessa e deixa passar a que vai por cima', async () => {
    const { P: Par, mundo } = await mundoDe(424242);
    const q = Par.criarConsultaParedes(Par.paredesDoJogo(mundo));
    const L = mundo.cidade.lotes[0], v = L.volume; // maciço: volume = o prédio inteiro
    const y = mundo.cidade.gy + 1.7;
    assert.equal(q.segmentoBloqueado({ x: v.x - v.w, y, z: v.z }, { x: v.x + v.w, y, z: v.z }), true, 'atravessou o prédio');
    const alto = v.y + v.h / 2 + 5;
    assert.equal(q.segmentoBloqueado({ x: v.x - v.w, y: alto, z: v.z }, { x: v.x + v.w, y: alto, z: v.z }), false,
      'a reta por cima do telhado foi barrada');
    // cidade destruída: o prédio some e só o toco/escombros baixos ficam
    const qd = Par.criarConsultaParedes(Par.paredesComCidadeDestruida(mundo));
    assert.equal(Par.paredesComCidadeDestruida(mundo).filter(w => w.city).length, 0);
    assert.equal(qd.segmentoBloqueado({ x: v.x - v.w, y: y + 3, z: v.z }, { x: v.x + v.w, y: y + 3, z: v.z }), false,
      'com a cidade destruída o prédio ainda barrou');
  });
});

/* o cilindro do acabamento (tronco do canteiro, tubos do poste, hidrante, caixas d'água) é
   desenhado como um prisma de N lados (js/structures.js, trimCyl: CylinderGeometry do three
   com o r e o seg da peça). As 5 caixas do CILINDRO cabem no CÍRCULO de raio r: pelo raio do
   vértice, a quina passava da face do prisma e a bala parava no ar (1,78 cm no tronco de 6
   lados). Âncora: a malha do three, não a conta de paredes.js. */
describe('cilindro do acabamento: a caixa de bala cabe no prisma desenhado', () => {
  it('em 3 600 rumos, nenhuma caixa passa da face, e cobrem 83 % do prisma em todo rumo', async () => {
    const T = await import('three'), P = await importar('paredes.js'), L = await importar('citylayout.js');
    const { x: cx, z: cz } = L.CITY_CENTER;
    const A = P.acabamentoDaCidade({ lotes: L.LOTS.map((l, i) => P.lote(l, i, cx, cz, 0)), cx, cz, gy: 0, towerTopY: 34.25 });
    const cilindros = [...A.predios.flatMap(pr => pr.pecas), ...A.rua, ...A.pecasDosPostes, ...A.praca, ...A.torre, ...A.topo].filter(p => p.forma === 'cilindro');
    const formas = new Map();
    for (const p of cilindros) formas.set(`r${p.r} seg${p.seg}`, p);
    assert.ok(formas.size >= 5, `cenário: só ${[...formas.keys()].join(', ')}`);
    const medidas = [];
    for (const [k, p] of formas) {
      const g = new T.CylinderGeometry(p.r, p.r, p.h, p.seg), pos = g.attributes.position, poli = [];
      for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i) - p.h / 2) < 1e-6 && Math.hypot(pos.getX(i), pos.getZ(i)) > 1e-6) poli.push([pos.getX(i), pos.getZ(i)]);
      // o anel de cima repete o 1º vértice no fim (costura do UV): o polígono são os seg primeiros
      const anel = poli.slice(0, p.seg);
      const raioDoPrisma = (dx, dz) => {
        let m = Infinity;
        for (let i = 0; i < anel.length; i++) {
          const [x1, z1] = anel[i], [x2, z2] = anel[(i + 1) % anel.length], ex = x2 - x1, ez = z2 - z1, den = dx * ez - dz * ex;
          if (Math.abs(den) < 1e-12) continue;
          const t = (x1 * ez - z1 * ex) / den, u = (x1 * dz - z1 * dx) / den;
          if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9) m = Math.min(m, t);
        }
        return m;
      };
      const caixas = P.caixasDeBala({ ...p, x: 0, z: 0 });
      const raioDasCaixas = (dx, dz) => Math.max(...caixas.map(b => Math.min(dx ? Math.max(b.x0 / dx, b.x1 / dx) : Infinity, dz ? Math.max(b.z0 / dz, b.z1 / dz) : Infinity)));
      /* cobre: o menor raio das caixas contra o do prisma. As 5 caixas dão 0,838 (10 lados) a 0,90 (8);
         no círculo inscrito davam 0,748 no tronco de 6 lados, e a bala passava pela quina dele */
      let sobra = -Infinity, cobre = Infinity;
      for (let i = 0; i < 3600; i++) {
        const a = i / 3600 * 2 * Math.PI, dx = Math.cos(a), dz = Math.sin(a), rc = raioDasCaixas(dx, dz);
        sobra = Math.max(sobra, rc - raioDoPrisma(dx, dz)); cobre = Math.min(cobre, rc / raioDoPrisma(dx, dz));
      }
      medidas.push({ k, sobra_mm: +(sobra * 1000).toFixed(2), cobre: +cobre.toFixed(3) });
    }
    assert.ok(medidas.every(m => m.sobra_mm <= 0.05), `a caixa passa do desenho: ${JSON.stringify(medidas.filter(m => m.sobra_mm > 0.05))}`);
    assert.ok(medidas.every(m => m.cobre >= 0.83), `a caixa ficou pequena demais: ${JSON.stringify(medidas.filter(m => m.cobre < 0.83))}`);
  });
});

describe('de que é feita a parede: o som da bala nela', () => {
  it('tábua de cabana, torre e estrada soa madeira; reboco, tijolo, pedra, lona e saco de areia, não; contêiner, metal', async () => {
    const { P, mundo } = await mundoDe(424242), som = P.criarSomDaParede(mundo.pecas);
    const naFace = p => ({ x: p.x, y: p.y, z: p.z + p.d / 2 });
    const paredeDeCabana = mundo.pecas.cabanas.flat().filter(p => p.solida && p.cor === 0x8a6238), esteio = mundo.pecas.torres.flat().filter(p => p.solida && p.cor === 0x6b4a2e);
    assert.ok(paredeDeCabana.length > 20 && esteio.length > 20, 'cenário');
    for (const p of [...paredeDeCabana, ...esteio]) assert.equal(som(naFace(p)), 'madeira');
    for (const [nome, cor] of [['tijolo', 0x8f5a48], ['telha', 0x7a3a26], ['reboco', 0xd8d4c8], ['reboco rosado', 0xb98a78], ['pedra', 0x9a958c], ['saco de areia', 0x8c7d59], ['cancela', 0xd9a520], ['pneu', 0x17181a], ['ferrugem', 0x7a4327]])
      assert.equal(P.materialDaPeca({ cor }), null, nome);
    for (const p of mundo.pecas.ruinas.flat().filter(q => q.solida)) assert.equal(som(naFace(p)), null, 'ruína é de pedra');
    const ferro = mundo.pecas.quarteis.flatMap(q => q.pecas).filter(p => p.solida && P.materialDaPeca(p) === 'metal');
    assert.ok(ferro.length >= 4, `cenário: ${ferro.length} peças de ferro`);
  });
});
