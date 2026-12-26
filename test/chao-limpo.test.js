/* ================================================================
   CHÃO LIMPO — o mato não nasce dentro nem atravessa construção.

   Pedido do dono: "A grama nunca deve atravessar ou nascer dentro de casas,
   bares, prédios ou calçadas". Havia ~300 lâminas de pé em cada cabana,
   3 400 a 12 000 em cada base militar, 833 no mercado, capim furando o ladrilho
   da praça da cidade (o piso cobre os canteiros dela) e a rocha do vulcão.

   ÂNCORA: a MALHA DESENHADA, nunca a lista de pegadas (js/chaolimpo.js). Em
   quatro sementes, com o jogo no Chrome, o MAPA INTEIRO: todo pedaço de 10 m
   em que alguma coisa está desenhada (~1 100 por semente) é preenchido, e:
     1. lâmina (≥ 5 cm) ou flor com um triângulo opaco por cima, entre −5 cm e
        6 m, nasceu dentro ou debaixo de alguma coisa; lâmina cujo talo cruza
        um triângulo atravessa a parede. Nenhuma das duas. Conta também o
        asfalto (pista e pátio de parada);
     2. o contrário, que é o ANTI-TRAPAÇA: a máscara não pode pelar o campo.
        O mesmo pedaço é refeito SEM ela, e toda lâmina que perdeu mais de um
        décimo da altura tem de estar a 1,6 m do que está desenhado — do
        triângulo, ou do contorno (casca convexa dos vértices) de quem tem vão
        no meio —, debaixo dele (o avesso do vulcão), ou no chão batido: a boca
        do portão de uma base e, com a favela no mapa, o morro dela (os `nus` e os
        `fundos` do relevo, só do lado de lá da estrada);
     3. o pátio da base é terra, e não um campo verde pelado;
     4. árvore, pedra e cacto, pelos vértices do modelo desenhado: nenhum
        dentro de construção, e nenhuma árvore com um pé a mais de 30 cm no ar;
     5. poste de rua da cidade: nenhum com laje ou telhado de prédio por cima;
     6. a mata que sobe atrás e dos lados do Morro do Vagalume tem chão de mata. Com a cor de rocha das
        encostas, o mesmo capim lia como mato ralo em cima de pedra (30 a 48 vértices de 173 a 183).

   Fora da regra 1 ficam os MÓVEIS da estrada (guarda-corpo, placa e poste da
   rede): o capim cresce no pé deles, como em toda beira de estrada.

   Portas 4210–4213.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');
const { CHROME, bootGame } = require('./helpers/harness.js');
const Bots = require('../scripts/bots.js');

const importar = f => import(url.pathToFileURL(path.join(__dirname, '..', 'js', f)).href);
const SEMENTES = [424242, 777123, 31415, 90210];
const PORTA = 4210;

/* quem tem vão no meio, e até onde vai o desenho dele: [nome, x, z, raio da casca convexa] */
async function vazados(semente) {
  const [Par, Ob, { CFG }] = await Promise.all(['paredes.js', 'obstaculos.js', 'config.js'].map(importar));
  const t = await Bots.createBotTerrain(semente);
  const base = { worldSeed: semente, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY };
  const sitios = Par.construirMundoSolido(base).plano.sites;
  const { pois, atracoes } = Ob.construirObstaculos({ ...base, sitios, biomeAt: t.biomeAt, noise: (x, z) => t.simplex.noise(x, z), VOLCANO: t.VOLCANO,
    WORLD_SIZE: CFG.WORLD_SIZE, TREE_COUNT: CFG.TREE_COUNT, ROCK_COUNT: CFG.ROCK_COUNT });
  const RAIO = { base: 26, torre: 7, cabana: 5, 'ruína': 4 };
  return [...sitios.filter(s => RAIO[s.type]).map(s => [s.type, s.x, s.z, RAIO[s.type]]),
    ['mercado', pois.mercado.x, pois.mercado.z, 7], ['cama', atracoes.cama.x, atracoes.cama.z, 7]];
}

/* AUTOCONTIDA: roda na página */
async function medir(vaos) {
  const G = window.__game, MP = window.__MP, T = MP.THREE, Grama = G.Grass, LIMITE = 1.6, PED = 10;
  const fim = Date.now() + 60000, tem = t => G.Structures.sites.some(s => s.type === t);
  while (!(tem('mercado') && tem('refúgio') && G.Volcano.modelReady) && Date.now() < fim) await new Promise(r => setTimeout(r, 200));
  await G.Structures.castle.ready;
  await new Promise(r => setTimeout(r, 1500));             // os barris, logo depois do refúgio
  MP.renderer.setAnimationLoop(null);
  MP.scene.updateMatrixWorld(true);

  /* todo triângulo opaco desenhado que não é chão, mato, gente nem carro. Da pele do
     chão (a estrada) entra só o asfalto: a beira corre rente e o relevo a cobre */
  const { moveisDe } = await import('/js/paradas.js');
  const chave = p => p.map(Math.fround).join(), movel = new Set(moveisDe(G.Estrada, MP.heightAt).malhas.flatMap(m => m.tris.map(chave)));
  /* o recheio de casa, ruína e loja só se desenha de perto (THREE.LOD): aqui conta como desenhado */
  MP.scene.traverse(o => { if (o.isLOD && /^(recheioDaParada|loja-)/.test(o.name)) { o.autoUpdate = false; o.levels.forEach((l, i) => { l.object.visible = i === 0; }); } });
  /* o gramado do canteiro da cidade é CHÃO: o capim nasce dele */
  const { GREENS, CITY_CENTER: C0 } = await import('/js/citylayout.js'), cota = MP.heightAt(C0.x, C0.z) + 0.135;
  const gramado = w => GREENS.some(g => [0, 3, 6].every(n => w[n + 1] < cota && w[n + 1] > cota - 0.2 && w[n] > C0.x + g.x0 - 0.01 && w[n] < C0.x + g.x1 + 0.01 && w[n + 2] > C0.z + g.z0 - 0.01 && w[n + 2] < C0.z + g.z1 + 0.01));
  /* a copa do refúgio (as folhas mais baixas ficam a 5,3 m) é copa de árvore: o capim cresce debaixo dela como das outras */
  const sR = G.Structures.sites.find(q => q.type === 'refúgio'), refugio = sR && MP.scene.children.find(o => o.isGroup && Math.hypot(o.position.x - sR.x, o.position.z - sR.z) < 0.01);
  const copa = sR ? MP.heightAt(sR.x, sR.z) + 5 : 0, doRefugio = o => { for (let p = o; p; p = p.parent) if (p === refugio) return true; return false; };
  const deCarro = new Set(G.Car.vehicles.map(v => v.group)), a = new T.Vector3(), partes = [], donos = [];
  let flores = null, total = 0;
  MP.scene.traverse(o => {
    if (o.isInstancedMesh) { if (o.geometry.attributes.position.count === 8 && o.count > 500 && !o.geometry.attributes.aPhase) flores = o; return; }
    if (!o.isMesh || o.isSkinnedMesh || !o.geometry.attributes.position) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.transparent || m.isShaderMaterial || o === G.terrainMesh) return;
    for (let p = o; p; p = p.parent) if (!p.visible || deCarro.has(p) || p.isCamera || p.isBone) return;   // osso: a arma na mão do esqueleto
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count, lado = o.userData.peleDoChao && o.geometry.attributes.aPista;
    if (n < 12) return;
    const W = [], comCopa = refugio && doRefugio(o);
    for (let i = 0; i < n; i += 3) {
      const t = [0, 1, 2].map(k => (ix ? ix.getX(i + k) : i + k));
      if (lado && t.some(k => Math.abs(lado.getX(k)) > 4.1)) continue;
      const w = t.flatMap(k => a.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld).toArray());
      if (!gramado(w) && !(comCopa && Math.min(w[1], w[4], w[7]) > copa)) W.push(...w);
    }
    total += W.length;
    let nome = o.name; for (let q = o.parent; q && !nome; q = q.parent) nome = q.name;
    partes.push(W); donos.push([total, nome || o.geometry.type]);
  });
  const W = new Float32Array(total); { let k = 0; for (const p of partes) { W.set(p, k); k += p.length; } }
  const dono = k => donos.find(d => k < d[0])[1];
  const daEstrada = new Uint8Array(total / 9);
  for (let k = 0; k < total; k += 9) if ([0, 3, 6].every(n => movel.has(`${W[k + n]},${W[k + n + 1]},${W[k + n + 2]}`))) daEstrada[k / 9] = 1;

  /* grade de 1 m do mapa inteiro: os triângulos de cada célula em `itens[ini[c] .. ini[c + 1]]` */
  const LADO = 1300, MEIO = LADO / 2, ini = new Uint32Array(LADO * LADO + 1);
  const cel = (x, z) => (Math.floor(x) + MEIO) * LADO + Math.floor(z) + MEIO;
  const min = (k, c) => Math.min(W[k + c], W[k + 3 + c], W[k + 6 + c]), max = (k, c) => Math.max(W[k + c], W[k + 3 + c], W[k + 6 + c]);
  const nasCelulas = (k, f) => {
    const x1 = Math.min(MEIO - 1, Math.floor(max(k, 0))), z1 = Math.min(MEIO - 1, Math.floor(max(k, 2)));
    for (let i = Math.max(-MEIO, Math.floor(min(k, 0))); i <= x1; i++) for (let j = Math.max(-MEIO, Math.floor(min(k, 2))); j <= z1; j++) f(cel(i, j));
  };
  for (let k = 0; k < total; k += 9) nasCelulas(k, c => ini[c + 1]++);
  for (let c = 0; c < LADO * LADO; c++) ini[c + 1] += ini[c];
  const itens = new Uint32Array(ini[LADO * LADO]), vaga = ini.slice();
  for (let k = 0; k < total; k += 9) nasCelulas(k, c => { itens[vaga[c]++] = k; });

  /* o triângulo por cima do ponto, entre `de` e `ate` metros, ou −1 */
  const teto = (px, py, pz, de = -0.05, comMoveis = false, ate = 6) => {
    for (let q = ini[cel(px, pz)], q1 = ini[cel(px, pz) + 1]; q < q1; q++) {
      const k = itens[q], d = (W[k + 5] - W[k + 8]) * (W[k] - W[k + 6]) + (W[k + 6] - W[k + 3]) * (W[k + 2] - W[k + 8]);
      if (Math.abs(d) < 1e-9 || (daEstrada[k / 9] && !comMoveis)) continue;
      const u = ((W[k + 5] - W[k + 8]) * (px - W[k + 6]) + (W[k + 6] - W[k + 3]) * (pz - W[k + 8])) / d;
      const w = ((W[k + 8] - W[k + 2]) * (px - W[k + 6]) + (W[k] - W[k + 6]) * (pz - W[k + 8])) / d;
      if (u < 0 || w < 0 || u + w > 1) continue;
      const h = u * W[k + 1] + w * W[k + 4] + (1 - u - w) * W[k + 7] - py;
      if (h > de && h < ate) return k;
    }
    return -1;
  };
  /* o triângulo que o talo cruza, ou −1. Até 10 cm do pé é a beira do piso: o capim do
     canteiro se deita sobre ela. A rocha do vulcão pende por cima do capim da beira */
  const v = [0, 1, 2].map(() => new T.Vector3()), raio = new T.Ray(), bate = new T.Vector3(), altura = Grama.debugBladeShapes().completa.alturaMax;
  const atravessa = ([px, py, pz, tx, ty, tz]) => {
    const comp = Math.hypot(tx, ty, tz) * altura, c0 = cel(px, pz), c1 = cel(px + tx * altura, pz + tz * altura);
    raio.origin.set(px, py, pz); raio.direction.set(tx, ty, tz).normalize();
    for (const c of c0 === c1 ? [c0] : [c0, c1]) for (let q = ini[c]; q < ini[c + 1]; q++) {
      const k = itens[q];
      if (daEstrada[k / 9]) continue;
      v.forEach((p, n) => p.fromArray(W, k + n * 3));
      if (raio.intersectTriangle(v[0], v[1], v[2], false, bate) && bate.distanceTo(raio.origin) < comp && bate.y > py + 0.1 && dono(k) !== dono(vulcao)) return k;
    }
    return -1;
  };
  let vulcao = 0;
  { let k = 0; const m = []; G.Volcano.group.traverse(o => { if (o.isMesh) m.push(o); }); for (const [ate, nome] of donos) { if (m.some(o => o.name === nome)) vulcao = k; k = ate; } }

  const lado = (px, pz, ax, az, bx, bz) => {                // distância do ponto ao lado a–b
    const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1)));
    return Math.hypot(px - ax - ex * t, pz - az - ez * t);
  };
  const perto = (px, py, pz) => {                          // há desenho a LIMITE na horizontal, entre −1,5 e 6 m do pé?
    for (let i = Math.floor(px - LIMITE); i <= px + LIMITE; i++) for (let j = Math.floor(pz - LIMITE); j <= pz + LIMITE; j++)
      for (let q = ini[cel(i, j)]; q < ini[cel(i, j) + 1]; q++) {
        const k = itens[q];
        if (max(k, 1) < py - 1.5 || min(k, 1) > py + 6) continue;
        for (let n = 0; n < 9; n += 3) if (lado(px, pz, W[k + n], W[k + n + 2], W[k + (n + 3) % 9], W[k + (n + 3) % 9 + 2]) <= LIMITE) return true;
      }
    return teto(px, py, pz, -0.05, false, Infinity) >= 0;
  };
  /* o contorno do desenho de quem tem vão no meio: casca convexa dos vértices até 6,5 m do chão */
  const cascas = vaos.map(([nome, x, z, R]) => {
    const pts = [], c = [], chao = MP.heightAt(x, z);
    for (let k = 0; k < total; k += 3) if (Math.abs(W[k] - x) < R && Math.abs(W[k + 2] - z) < R && Math.abs(W[k + 1] - chao) < 6.5) pts.push([W[k], W[k + 2]]);
    pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    for (const l of [pts, pts.slice().reverse()]) {
      const c0 = c.length;
      for (const p of l) {
        while (c.length - c0 > 1 && (c.at(-1)[0] - c.at(-2)[0]) * (p[1] - c.at(-2)[1]) - (c.at(-1)[1] - c.at(-2)[1]) * (p[0] - c.at(-2)[0]) <= 0) c.pop();
        c.push(p);
      }
      c.pop();
    }
    return { nome, x, z, pontos: c };
  });
  const noContorno = (px, pz) => cascas.some(({ x, z, pontos: c }) => {
    if (c.length < 3 || Math.hypot(px - x, pz - z) > 32) return false;
    let dentro = true;
    for (let i = 0; i < c.length; i++) {
      const p = c[i], q = c[(i + 1) % c.length];
      if (lado(px, pz, ...p, ...q) <= LIMITE) return true;
      if ((q[0] - p[0]) * (pz - p[1]) - (q[1] - p[1]) * (px - p[0]) < 0) dentro = false;
    }
    return dentro;
  });
  /* o morro da favela é chão batido entre as casas; do outro lado da pista, não */
  const { favela, pista } = MP.heightAt, noMorro = (x, z) => !!favela && !((pista.em(x, z) || {}).lado < 0)
    && [...favela.nus, ...favela.fundos].some(q => Math.hypot(Math.max(q.x0 - x, 0, x - q.x1), Math.max(q.z0 - z, 0, z - q.z1)) <= LIMITE);
  /* as bases: os muros, e o verde do chão do pátio (o canal G menos o maior dos outros dois, no vértice mais verde) */
  const P = G.terrainMesh.geometry.attributes.position, K = G.terrainMesh.geometry.attributes.color;
  const bases = cascas.filter(c => c.nome === 'base').map(({ x, z, pontos }) => {
    const lim = (f, i) => f(...pontos.map(p => p[i])), b = { x, z, x0: lim(Math.min, 0), x1: lim(Math.max, 0), z0: lim(Math.min, 1), z1: lim(Math.max, 1), verde: -1 };
    for (let i = 0; i < P.count; i++) if (P.getX(i) > b.x0 + 1 && P.getX(i) < b.x1 - 1 && P.getZ(i) > b.z0 + 1 && P.getZ(i) < b.z1 - 1)
      b.verde = Math.max(b.verde, +(K.getY(i) - Math.max(K.getX(i), K.getZ(i))).toFixed(3));
    return b;
  });
  /* a encosta que o morro mudou, para cima ou para baixo (o vértice ou o do lado: a rampa começa nele), longe da estrada e fora
     do chão pintado: vértice de cor morta é rocha ou neve */
  const mata = { n: 0, pedra: 0 }, mudou = (x, z) => Math.abs(MP.heightAt(x, z) - MP.heightAt.antesDaFavela(x, z)) > 1;
  for (let i = 0; favela && i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), e = pista.em(x, z), [a1, a2, a3] = [K.getX(i), K.getY(i), K.getZ(i)], forte = Math.max(a1, a2, a3);
    if (!(mudou(x, z) || mudou(x + 5, z) || mudou(x, z + 5) || mudou(x, z - 5)) || (e && e.d < 14) || noMorro(x, z)) continue;
    mata.n++; if (forte - Math.min(a1, a2, a3) < forte / 2) mata.pedra++;
  }

  /* ---- a varredura: cada pedaço com alguma coisa desenhada, ou que a máscara alcança ---- */
  const { lista } = Grama.chaoLimpo, alvo = new Set(), pede = (x, z) => alvo.add(`${Math.round(x / PED)},${Math.round(z / PED)}`);
  for (let i = -MEIO; i < MEIO; i++) for (let j = -MEIO; j < MEIO; j++) { const c = cel(i, j); if (ini[c + 1] > ini[c]) pede(i + 0.5, j + 0.5); }
  for (const p of lista) for (let x = p.x0 - 2; x < p.x1 + 12; x += PED) for (let z = p.z0 - 2; z < p.z1 + 12; z += PED) pede(Math.min(x, p.x1 + 2), Math.min(z, p.z1 + 2));
  const r = { triangulos: total / 9, moveis: daEstrada.reduce((s, n) => s + n, 0), pedacos: alvo.size, flores: flores ? flores.count : 0, bases, mata, laminas: 0,
    dentro: 0, dentroSem: 0, fura: 0, furaSem: 0, florDentro: 0, toco: 0, mudou: 0, campo: 0, ex: [] };
  const nota = (q, x, z, k) => { r[q]++; if (r.ex.filter(e => e[0] === q).length < 12) r.ex.push([q, +x.toFixed(1), +z.toFixed(1), k === undefined ? '' : dono(k)]); };
  const vivas = q => { const l = [], A = q.matrizes; for (let e = 0; e < A.length; e += 16) l.push([A[e + 12] + q.x, A[e + 13], A[e + 14] + q.z, A[e + 4], A[e + 5], A[e + 6]]); return l; };
  let n = 0;
  for (const s of alvo) {
    const [i, j] = s.split(',').map(Number), com = vivas(Grama.debugPedaco(i, j)), guarda = lista.splice(0), rocha = Grama.chaoLimpo.rocha;
    Grama.chaoLimpo.rocha = null;
    const sem = vivas(Grama.debugPedaco(i, j));
    lista.push(...guarda); Grama.chaoLimpo.rocha = rocha;
    const alturas = new Map(com.map(l => [l[0] * 4096 + l[2], l[4]]));
    r.laminas += com.length;
    for (const l of com) { const k = teto(l[0], l[1], l[2]); if (k >= 0) nota('dentro', l[0], l[2], k); else { const f = atravessa(l); if (f >= 0) nota('fura', l[0], l[2], f); } }
    for (const l of sem) {
      if (teto(l[0], l[1], l[2]) >= 0) r.dentroSem++; else if (atravessa(l) >= 0) r.furaSem++;
      const ficou = alturas.get(l[0] * 4096 + l[2]) || 0;
      if (ficou > l[4] * 0.9) continue;
      r.mudou++;
      if (ficou > 0 && ficou < l[4] * 0.35) nota('toco', l[0], l[2]);
      if (perto(l[0], l[1], l[2]) || noContorno(l[0], l[2]) || noMorro(l[0], l[2]) || bases.some(b => Math.abs(l[0] - b.x) < 5.2 && l[2] > b.z1 && l[2] < b.z1 + 6)) continue;
      nota('campo', l[0], l[2]);
    }
    if (++n % 50 === 0) await new Promise(f => setTimeout(f, 0));
  }
  if (flores) for (let e = 0, A = flores.instanceMatrix.array; e < flores.count * 16; e += 16) {
    const k = teto(A[e + 12], A[e + 13], A[e + 14]);
    if (k >= 0) nota('florDentro', A[e + 12], A[e + 14], k);
  }

  /* ---- os postes da cidade: o tubo de baixo é a peça fina de 2,8 m; em cima dele vêm o
     tubo fino, o braço e a luminária (até 5,28 m do pé do tubo). O que houver acima disso é
     laje ou telhado ---- */
  r.postes = [];
  const { CITY_CENTER } = await import('/js/citylayout.js');
  for (let k = 0; k < total; k += 9) {
    const alto = max(k, 1) - min(k, 1), x = (W[k] + W[k + 3] + W[k + 6]) / 3, z = (W[k + 2] + W[k + 5] + W[k + 8]) / 3;
    if (alto < 2.79 || alto > 2.81 || Math.hypot(max(k, 0) - min(k, 0), max(k, 2) - min(k, 2)) > 0.2) continue;
    if (Math.hypot(x - CITY_CENTER.x, z - CITY_CENTER.z) > 80 || r.postes.some(p => Math.hypot(p.x - x, p.z - z) < 1)) continue;
    const t = teto(x, min(k, 1), z, 5.35, true, 60);
    r.postes.push({ x: +x.toFixed(1), z: +z.toFixed(1), sob: t < 0 ? null : dono(t), a: t < 0 ? null : +(min(t, 1) - min(k, 1)).toFixed(1) });
  }

  /* ---- árvore, pedra e cacto: os vértices DESENHADOS de cada um ---- */
  for (let i = 0; i < 150 && !G.treeVariantMeshes; i++) await new Promise(f => setTimeout(f, 200));
  const m4 = new T.Matrix4(), eu = new T.Euler(), qt = new T.Quaternion();
  /* algum vértice do modelo debaixo de um triângulo (poste da estrada também), ou o pé entre os muros da base? */
  const dentroDe = pts => bases.some(b => pts[0].x > b.x0 && pts[0].x < b.x1 && pts[0].z > b.z0 && pts[0].z < b.z1) || pts.some(p => teto(p.x, p.y, p.z, 0, true) >= 0);
  const pontos = (geo, ate) => { const l = [], Q = geo.attributes.position; for (let i = 0; i < Q.count; i++) if (Q.getY(i) < ate) l.push(new T.Vector3().fromBufferAttribute(Q, i)); return l; };
  const noLugar = (pts, m) => pts.map(p => p.clone().applyMatrix4(m));
  const veg = r.vegetacao = { arvores: G.treeSpots.length, pedras: 0, cactos: 0, dentro: [], noAr: [] }, vaosDoPe = [];
  MP.scene.traverse(o => {
    const nome = o === G.cactiMesh ? 'cactos' : o.isInstancedMesh && o.geometry.type === 'IcosahedronGeometry' && o.count > 100 ? 'pedras' : null;
    if (!nome) return;
    const pts = pontos(o.geometry, Infinity);
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); veg[nome]++; if (dentroDe(noLugar(pts, m4))) veg.dentro.push([nome, +m4.elements[12].toFixed(1), +m4.elements[14].toFixed(1)]); }
  });
  /* os PÉS do modelo: ilhas da malha (vértices soldados a 1 mm) que chegam à base dele */
  const modelos = G.treeVariantMeshes.map(({ geometry: g }) => {
    const Q = g.attributes.position, ix = g.index, solda = new Map(), pai = [], id = [], raiz = i => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; };
    for (let i = 0; i < Q.count; i++) { const c = [Q.getX(i), Q.getY(i), Q.getZ(i)].map(q => q.toFixed(3)).join(); if (!solda.has(c)) { solda.set(c, pai.length); pai.push(pai.length); } id.push(solda.get(c)); }
    for (let t = 0, m = ix ? ix.count : Q.count; t < m; t += 3) { const [p, q, s] = [0, 1, 2].map(k => id[ix ? ix.getX(t + k) : t + k]); pai[raiz(p)] = raiz(q); pai[raiz(q)] = raiz(s); }
    const ilhas = new Map();
    for (let i = 0; i < Q.count; i++) { const c = raiz(id[i]); if (!ilhas.has(c)) ilhas.set(c, []); ilhas.get(c).push(new T.Vector3().fromBufferAttribute(Q, i)); }
    return { tronco: pontos(g, 1.9), pes: [...ilhas.values()].filter(l => l.some(p => p.y < 0.12)).map(l => l.filter(p => p.y < 0.6)) };
  });
  for (const t of G.treeSpots) {
    m4.compose(a.set(t.x, t.y - 0.15, t.z), qt.setFromEuler(eu.set(0, t.rot, 0)), v[0].setScalar(t.s));   // como o game.js põe a instância
    const { tronco, pes } = modelos[t.variant];
    if (dentroDe(noLugar(tronco, m4))) veg.dentro.push(['árvore', +t.x.toFixed(1), +t.z.toFixed(1)]);
    const vao = Math.max(...pes.map(l => Math.min(...noLugar(l, m4).map(p => p.y - MP.heightAt(p.x, p.z)))));   // do chão ao ponto mais baixo de cada pé
    vaosDoPe.push(vao);
    if (vao > 0.3) veg.noAr.push([t.variant, +t.x.toFixed(1), +t.z.toFixed(1), +vao.toFixed(2)]);
  }
  veg.piorPeNoAr = +Math.max(...vaosDoPe).toFixed(2);
  return r;
}

describe('chão limpo: a grama e a malha desenhada', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  SEMENTES.forEach((semente, i) => describe(`semente ${semente}`, () => {
    let r;
    before(async () => {
      const h = await bootGame({ port: PORTA + i, worldSeed: String(semente) });
      try { r = await h.play(medir, await vazados(semente)); r.erros = h.pageErrors; } finally { await h.close(); }
    });
    it('o mapa inteiro: nenhuma lâmina nem flor nasce dentro, debaixo ou através do que está desenhado', t => {
      t.diagnostic(`${r.pedacos} pedaços, ${r.triangulos} triângulos desenhados (${r.moveis} de móvel da estrada), ${r.laminas} lâminas. Com a máscara / sem ela: ` +
        `dentro ${r.dentro} / ${r.dentroSem}, atravessando ${r.fura} / ${r.furaSem}, flores ${r.florDentro} de ${r.flores}; tocos ${r.toco}; encurtadas ${r.mudou}, no campo ${r.campo}`);
      assert.ok(r.flores > 1500 && r.pedacos > 900 && r.triangulos > 100000 && r.moveis > 5000, `cenário incompleto: ${JSON.stringify(r)}`);
      assert.ok(r.dentroSem > 10000 && r.furaSem > 100, `sem a máscara só ${r.dentroSem} lâminas dentro e ${r.furaSem} atravessando: a sonda não vê o defeito`);
      assert.deepEqual({ dentro: r.dentro, atravessando: r.fura, flores: r.florDentro }, { dentro: 0, atravessando: 0, flores: 0 }, JSON.stringify(r.ex));
      assert.equal(r.toco, 0, 'na volta da construção sobrou lâmina com menos de 35 % da altura: o vento a deita e ela lê como folha picada no chão');
    });
    it('ANTI-TRAPAÇA: longe do que está desenhado a máscara não tira lâmina nenhuma', () => {
      assert.ok(r.mudou > 10000, `a máscara só mexeu em ${r.mudou} lâminas: o caso não mede`);
      assert.equal(r.campo, 0, `mato a menos em campo aberto: ${JSON.stringify(r.ex.filter(e => e[0] === 'campo'))}`);
    });
    it('o pátio da base militar é terra batida, não campo verde pelado', () => {
      assert.ok(r.bases.length >= 1, 'a semente não tem base');
      for (const b of r.bases) {
        assert.ok(Math.abs(b.x1 - b.x0 - 42.7) < 1 && Math.abs(b.z1 - b.z0 - 30.7) < 1, `o contorno não é o dos muros: ${JSON.stringify(b)}`);
        assert.ok(b.verde <= 0, `chão verde no pátio de (${b.x}, ${b.z}): ${b.verde}`);
      }
      assert.deepEqual(r.erros, []);
    });
    it('a mata em volta do Morro do Vagalume tem chão de mata, não de rocha nem de neve', t => {
      t.diagnostic(`${r.mata.pedra} de ${r.mata.n} vértices da encosta com cor de pedra`);
      assert.ok(r.mata.n >= 100, `só ${r.mata.n} vértices na encosta`);
      assert.equal(r.mata.pedra, 0);
    });
    it('nenhum poste de rua nasce dentro de prédio', t => {
      t.diagnostic(`${r.postes.length} postes`);
      assert.ok(r.postes.length >= 20, `só ${r.postes.length} hastes achadas na malha da cidade`);
      assert.deepEqual(r.postes.filter(p => p.sob), []);
    });
    it('nenhuma pedra, cacto ou tronco dentro de construção, e nenhuma árvore com o pé no ar', t => {
      const { vegetacao: v } = r;
      t.diagnostic(JSON.stringify(v));
      assert.ok(v.arvores > 250 && v.pedras > 150 && v.cactos > 60, 'vegetação incompleta');
      assert.deepEqual(v.dentro, []);
      assert.deepEqual(v.noAr, [], `${v.noAr.length} de ${v.arvores} árvores com um pé a mais de 30 cm no ar`);
    });
  }));
});
