/* ================================================================
   CHÃO LIMPO — o mato não nasce dentro nem atravessa construção.

   Pedido do dono: "A grama nunca deve atravessar ou nascer dentro de casas,
   bares, prédios ou calçadas". Havia ~300 lâminas de pé em cada cabana,
   3 400 a 8 900 em cada base militar, 833 no mercado, e capim furando o
   ladrilho da praça da cidade (o piso cobre os canteiros dela).

   ÂNCORA: a MALHA DESENHADA, nunca a lista de pegadas (js/chaolimpo.js). Em
   toda construção, POI e atração de quatro sementes, com o jogo no Chrome:
     1. lâmina (≥ 5 cm) ou flor com um triângulo opaco por cima, entre −5 cm e
        6 m, nasceu dentro ou debaixo de alguma coisa; lâmina cujo talo cruza
        um triângulo atravessa a parede. Nenhuma das duas;
     2. o contrário, que é o ANTI-TRAPAÇA: a máscara não pode pelar o campo.
        A mesma grama é refeita SEM a lista, e toda lâmina que mudou tem de
        estar a 1,6 m do que está desenhado — do triângulo, ou do contorno
        (casca convexa dos vértices) de quem tem vão no meio — ou no chão
        batido da boca do portão de uma base;
     3. o pátio da base é terra, e não um campo verde pelado.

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
/* até onde vai o desenho de quem tem vão no meio (raio da casca convexa) */
const CASCA = { base: 26, torre: 7, cabana: 5, 'ruína': 4, mercado: 7, cama: 7 };

/* o mundo da semente, pelo caminho dos bots: toda construção, POI e atração,
   o acampamento, a ponte, as paradas e quatro cantos do miolo da cidade */
async function lugaresDe(semente) {
  const [Par, Ob, { CFG }] = await Promise.all(['paredes.js', 'obstaculos.js', 'config.js'].map(importar));
  const t = await Bots.createBotTerrain(semente);
  const base = { worldSeed: semente, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY };
  const sitios = Par.construirMundoSolido(base).plano.sites;
  const ob = Ob.construirObstaculos({ ...base, sitios, biomeAt: t.biomeAt, noise: (x, z) => t.simplex.noise(x, z), VOLCANO: t.VOLCANO,
    WORLD_SIZE: CFG.WORLD_SIZE, TREE_COUNT: CFG.TREE_COUNT, ROCK_COUNT: CFG.ROCK_COUNT });
  const l = sitios.filter(s => s.type !== 'cidade').map(s => [s.type, s.x, s.z]);
  for (const k of ['mercado', 'refugio']) if (ob.pois[k]) l.push([k, ob.pois[k].x, ob.pois[k].z]);
  for (const [k, a] of Object.entries(ob.atracoes)) l.push([k, a.x, a.z]);
  l.push(['acampamento', 3, -3]);
  const e = t.estrada;
  l.push(['ponte', (e.ponte.x0 + e.ponte.x1) / 2, e.ponte.z], ...e.paradas.map(p => [`parada ${p.tipo}`, p.x, p.z]));
  for (const [dx, dz] of [[-36, -14], [-28, 40], [34, -22], [30, 34]]) l.push(['cidade', t.CITY.x + dx, t.CITY.z + dz]);
  return l;
}

/* AUTOCONTIDA: roda na página */
async function medir(lugares, CASCA) {
  const G = window.__game, MP = window.__MP, T = MP.THREE, Grama = G.Grass, R = 26, LIMITE = 1.6;
  const fim = Date.now() + 60000, tem = t => G.Structures.sites.some(s => s.type === t);
  while (!(tem('mercado') && tem('refúgio')) && Date.now() < fim) await new Promise(r => setTimeout(r, 200));
  await G.Structures.castle.ready;
  await new Promise(r => setTimeout(r, 1500));             // os barris, logo depois do refúgio
  MP.renderer.setAnimationLoop(null);
  MP.scene.updateMatrixWorld(true);

  /* todo triângulo opaco desenhado que não é chão, mato, gente nem carro. A pele
     do chão (a estrada) também não: ela corre rente e o relevo a cobre na beira */
  const deCarro = new Set(G.Car.vehicles.map(v => v.group)), W = [], a = new T.Vector3(), pedacos = [];
  let flores = null;
  MP.scene.traverse(o => {
    if (o.isInstancedMesh) {
      const g = o.geometry;
      if (g.attributes.aPhase && g.attributes.aTint) pedacos.push(o);
      else if (g.attributes.position.count === 8 && o.count > 500) flores = o;
      return;
    }
    if (!o.isMesh || o.isSkinnedMesh || !o.geometry.attributes.position || o.userData.peleDoChao) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.transparent || m.isShaderMaterial || o === G.terrainMesh) return;
    for (let p = o; p; p = p.parent) if (!p.visible || deCarro.has(p) || p.isCamera) return;
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
    if (n < 12) return;
    for (let i = 0; i < n; i++) { a.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld); W.push(a.x, a.y, a.z); }
  });

  const out = { triangulos: W.length / 9, pedacos: pedacos.length, flores: !!flores, lugares: [] };
  const longe = new T.Vector3(0, -999, 0), altura = Grama.debugBladeShapes().completa.alturaMax;
  const v = [0, 1, 2].map(() => new T.Vector3()), raio = new T.Ray(), bate = new T.Vector3();
  const laminas = (x, z) => {                              // raiz → [raiz, talo], a R do lugar
    const m = new Map();
    for (const q of pedacos) {
      if (Math.abs(q.position.x - x) > R + 6 || Math.abs(q.position.z - z) > R + 6) continue;
      const A = q.instanceMatrix.array;
      for (let e = 0; e < q.count * 16; e += 16) {
        const px = A[e + 12] + q.position.x, pz = A[e + 14] + q.position.z;
        if (Math.hypot(px - x, pz - z) < R) m.set(Math.round(px * 1e4) * 33554432 + Math.round(pz * 1e4), [px, A[e + 13], pz, A[e + 4], A[e + 5], A[e + 6]]);
      }
    }
    return m;
  };
  const viva = l => Math.hypot(l[3], l[4], l[5]) >= 0.05;
  const lado = (px, pz, ax, az, bx, bz) => {                // distância do ponto ao lado a–b
    const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1)));
    return Math.hypot(px - ax - ex * t, pz - az - ez * t);
  };
  /* o contorno do desenho de quem tem vão no meio: casca convexa dos vértices até 6,5 m do chão */
  const cascas = lugares.filter(([nome]) => CASCA[nome]).map(([nome, x, z]) => {
    const pts = [], c = [], chao = MP.heightAt(x, z);
    for (let k = 0; k < W.length; k += 3)
      if (Math.abs(W[k] - x) < CASCA[nome] && Math.abs(W[k + 2] - z) < CASCA[nome] && Math.abs(W[k + 1] - chao) < 6.5) pts.push([W[k], W[k + 2]]);
    pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    for (const l of [pts, pts.slice().reverse()]) {
      const c0 = c.length;
      for (const p of l) {
        while (c.length - c0 > 1 && (c.at(-1)[0] - c.at(-2)[0]) * (p[1] - c.at(-2)[1]) - (c.at(-1)[1] - c.at(-2)[1]) * (p[0] - c.at(-2)[0]) <= 0) c.pop();
        c.push(p);
      }
      c.pop();
    }
    return { x, z, pontos: c };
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

  for (const [nome, x, z] of lugares) {
    const cel = new Map(), de = (i, j) => cel.get(i * 4096 + j) || [];
    const min = (k, c) => Math.min(W[k + c], W[k + 3 + c], W[k + 6 + c]), max = (k, c) => Math.max(W[k + c], W[k + 3 + c], W[k + 6 + c]);
    for (let k = 0; k < W.length; k += 9) {
      const x0 = Math.max(x - R - 2, min(k, 0)), x1 = Math.min(x + R + 2, max(k, 0)), z0 = Math.max(z - R - 2, min(k, 2)), z1 = Math.min(z + R + 2, max(k, 2));
      if (x0 > x1 || z0 > z1) continue;
      for (let i = Math.floor(x0); i <= Math.floor(x1); i++) for (let j = Math.floor(z0); j <= Math.floor(z1); j++) {
        const c = i * 4096 + j;
        if (cel.has(c)) cel.get(c).push(k); else cel.set(c, [k]);
      }
    }
    /* altura do triângulo por cima do ponto (−5 cm a 6 m), ou null */
    const teto = (px, py, pz) => {
      for (const k of de(Math.floor(px), Math.floor(pz))) {
        const d = (W[k + 5] - W[k + 8]) * (W[k] - W[k + 6]) + (W[k + 6] - W[k + 3]) * (W[k + 2] - W[k + 8]);
        if (Math.abs(d) < 1e-9) continue;
        const u = ((W[k + 5] - W[k + 8]) * (px - W[k + 6]) + (W[k + 6] - W[k + 3]) * (pz - W[k + 8])) / d;
        const w = ((W[k + 8] - W[k + 2]) * (px - W[k + 6]) + (W[k] - W[k + 6]) * (pz - W[k + 8])) / d;
        if (u < 0 || w < 0 || u + w > 1) continue;
        const y = u * W[k + 1] + w * W[k + 4] + (1 - u - w) * W[k + 7];
        if (y > py - 0.05 && y < py + 6) return y - py;
      }
      return null;
    };
    /* o talo cruza algum triângulo? */
    const atravessa = ([px, py, pz, tx, ty, tz]) => {
      const comp = Math.hypot(tx, ty, tz) * altura;
      raio.origin.set(px, py, pz); raio.direction.set(tx, ty, tz).normalize();
      for (const [i, j] of [[px, pz], [px + tx * altura, pz + tz * altura]].map(q => q.map(Math.floor))) for (const k of de(i, j)) {
        v.forEach((p, n) => p.fromArray(W, k + n * 3));
        // até 10 cm do pé é a beira do piso: o capim do canteiro se deita sobre ela
        if (raio.intersectTriangle(v[0], v[1], v[2], false, bate) && bate.distanceTo(raio.origin) < comp && bate.y > py + 0.1) return true;
      }
      return false;
    };
    const perto = (px, py, pz) => {                          // há desenho a LIMITE na horizontal, entre −1,5 e 6 m do pé?
      for (let i = Math.floor(px - LIMITE); i <= Math.floor(px + LIMITE); i++) for (let j = Math.floor(pz - LIMITE); j <= Math.floor(pz + LIMITE); j++)
        for (const k of de(i, j)) {
          if (max(k, 1) < py - 1.5 || min(k, 1) > py + 6) continue;
          for (let n = 0; n < 9; n += 3) if (lado(px, pz, W[k + n], W[k + n + 2], W[k + (n + 3) % 9], W[k + (n + 3) % 9 + 2]) <= LIMITE) return true;
        }
      return teto(px, py, pz) !== null;
    };
    Grama.update(a.set(x, 0, z), longe, 0); Grama.refreshAll();
    const com = laminas(x, z), lista = Grama.chaoLimpo.lista, guarda = lista.splice(0);
    Grama.refreshAll();
    const sem = laminas(x, z);
    lista.push(...guarda); Grama.refreshAll();

    const r = { nome, x: +x.toFixed(1), z: +z.toFixed(1), laminas: com.size, dentro: 0, dentroSem: 0, fura: 0, furaSem: 0, flores: 0, mudou: 0, campo: 0, ex: [] };
    const nota = (q, l) => { r[q]++; if (r.ex.length < 5) r.ex.push([q, +(l[0] - x).toFixed(1), +(l[2] - z).toFixed(1)]); };
    const muros = nome === 'base' && cascas.find(c => c.x === x && c.z === z).pontos, lim = (f, i) => f(...muros.map(p => p[i]));
    const base = muros && { x0: lim(Math.min, 0), x1: lim(Math.max, 0), z0: lim(Math.min, 1), z1: lim(Math.max, 1) };
    for (const [k, l] of sem) {
      if (!viva(l)) continue;
      if (teto(l[0], l[1], l[2]) !== null) r.dentroSem++; else if (atravessa(l)) r.furaSem++;
      const c = com.get(k);
      if (c && c[4] === l[4]) continue;
      r.mudou++;
      if (perto(l[0], l[1], l[2]) || noContorno(l[0], l[2])) continue;
      if (base && Math.abs(l[0] - x) < 5.2 && l[2] > base.z1 && l[2] < base.z1 + 6) continue;   // a boca do portão
      nota('campo', l);
    }
    for (const l of com.values()) if (viva(l)) { if (teto(l[0], l[1], l[2]) !== null) nota('dentro', l); else if (atravessa(l)) nota('fura', l); }
    if (flores) for (let e = 0, A = flores.instanceMatrix.array; e < flores.count * 16; e += 16)
      if (Math.hypot(A[e + 12] - x, A[e + 14] - z) < R && teto(A[e + 12], A[e + 13], A[e + 14]) !== null) nota('flores', [A[e + 12], 0, A[e + 14]]);
    /* o verde do chão do pátio: o canal G menos o maior dos outros dois, no vértice mais verde */
    if (base) {
      r.muros = base; r.verde = -1;
      const P = G.terrainMesh.geometry.attributes.position, K = G.terrainMesh.geometry.attributes.color;
      for (let i = 0; i < P.count; i++) if (P.getX(i) > base.x0 + 1 && P.getX(i) < base.x1 - 1 && P.getZ(i) > base.z0 + 1 && P.getZ(i) < base.z1 - 1)
        r.verde = Math.max(r.verde, +(K.getY(i) - Math.max(K.getX(i), K.getZ(i))).toFixed(3));
    }
    out.lugares.push(r);
  }

  /* ---- árvore, pedra e cacto: os vértices DESENHADOS de cada um ---- */
  for (let i = 0; i < 150 && !G.treeVariantMeshes; i++) await new Promise(f => setTimeout(f, 200));
  const LADO = 8, grade = new Map(), m4 = new T.Matrix4(), eu = new T.Euler(), qt = new T.Quaternion();
  for (let k = 0; k < W.length; k += 9)
    for (let i = Math.floor(Math.min(W[k], W[k + 3], W[k + 6]) / LADO), i1 = Math.max(W[k], W[k + 3], W[k + 6]) / LADO; i <= i1; i++)
      for (let j = Math.floor(Math.min(W[k + 2], W[k + 5], W[k + 8]) / LADO), j1 = Math.max(W[k + 2], W[k + 5], W[k + 8]) / LADO; j <= j1; j++) {
        const c = i * 4096 + j;
        if (grade.has(c)) grade.get(c).push(k); else grade.set(c, [k]);
      }
  /* algum vértice do modelo debaixo de um triângulo de construção, ou o pé entre os muros da base? */
  const bases = out.lugares.filter(l => l.muros).map(l => l.muros);
  const dentroDe = pts => bases.some(b => pts[0].x > b.x0 && pts[0].x < b.x1 && pts[0].z > b.z0 && pts[0].z < b.z1) || pts.some(p =>
    (grade.get(Math.floor(p.x / LADO) * 4096 + Math.floor(p.z / LADO)) || []).some(k => {
      const d = (W[k + 5] - W[k + 8]) * (W[k] - W[k + 6]) + (W[k + 6] - W[k + 3]) * (W[k + 2] - W[k + 8]);
      if (Math.abs(d) < 1e-9) return false;
      const u = ((W[k + 5] - W[k + 8]) * (p.x - W[k + 6]) + (W[k + 6] - W[k + 3]) * (p.z - W[k + 8])) / d, w = ((W[k + 8] - W[k + 2]) * (p.x - W[k + 6]) + (W[k] - W[k + 6]) * (p.z - W[k + 8])) / d;
      const y = u * W[k + 1] + w * W[k + 4] + (1 - u - w) * W[k + 7];
      return u >= 0 && w >= 0 && u + w <= 1 && y > p.y && y < p.y + 6;
    }));
  const pontos = (geo, ate) => { const l = [], P = geo.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) < ate) l.push(new T.Vector3().fromBufferAttribute(P, i)); return l; };
  const noLugar = (pts, m) => pts.map(p => p.clone().applyMatrix4(m));
  const veg = out.vegetacao = { arvores: G.treeSpots.length, pedras: 0, cactos: 0, dentro: [], noAr: [], vaos: [], fundo: [] };
  MP.scene.traverse(o => {
    const nome = o === G.cactiMesh ? 'cactos' : o.isInstancedMesh && o.geometry.type === 'IcosahedronGeometry' && o.count > 100 ? 'pedras' : null;
    if (!nome) return;
    const pts = pontos(o.geometry, Infinity);
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); veg[nome]++; if (dentroDe(noLugar(pts, m4))) veg.dentro.push([nome, +m4.elements[12].toFixed(1), +m4.elements[14].toFixed(1)]); }
  });
  /* os PÉS do modelo: ilhas da malha (vértices soldados a 1 mm) que chegam à base dele */
  const modelos = G.treeVariantMeshes.map(({ geometry: g }) => {
    const P = g.attributes.position, ix = g.index, chave = new Map(), pai = [], id = [], raiz = i => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; };
    for (let i = 0; i < P.count; i++) { const c = [P.getX(i), P.getY(i), P.getZ(i)].map(n => n.toFixed(3)).join(); if (!chave.has(c)) { chave.set(c, pai.length); pai.push(pai.length); } id.push(chave.get(c)); }
    for (let t = 0, n = ix ? ix.count : P.count; t < n; t += 3) { const [p, q, r] = [0, 1, 2].map(k => id[ix ? ix.getX(t + k) : t + k]); pai[raiz(p)] = raiz(q); pai[raiz(q)] = raiz(r); }
    const ilhas = new Map();
    for (let i = 0; i < P.count; i++) { const r = raiz(id[i]); if (!ilhas.has(r)) ilhas.set(r, []); ilhas.get(r).push(new T.Vector3().fromBufferAttribute(P, i)); }
    return { tronco: pontos(g, 1.9), pes: [...ilhas.values()].filter(l => l.some(p => p.y < 0.12)).map(l => l.filter(p => p.y < 0.6)) };
  });
  for (const t of G.treeSpots) {
    m4.compose(a.set(t.x, t.y - 0.15, t.z), qt.setFromEuler(eu.set(0, t.rot, 0)), v[0].setScalar(t.s));   // como o game.js põe a instância
    const { tronco, pes } = modelos[t.variant];
    if (dentroDe(noLugar(tronco, m4))) veg.dentro.push(['árvore', +t.x.toFixed(1), +t.z.toFixed(1)]);
    const vao = pes.map(l => Math.min(...noLugar(l, m4).map(p => p.y - MP.heightAt(p.x, p.z))));       // do chão ao ponto mais baixo de cada pé
    veg.vaos.push(Math.max(...vao)); veg.fundo.push(-Math.max(...vao));
    if (Math.max(...vao) > 0.3) veg.noAr.push([t.variant, +t.x.toFixed(1), +t.z.toFixed(1), +Math.max(...vao).toFixed(2)]);
  }
  veg.pior = +Math.max(...veg.vaos).toFixed(2); veg.raso = +Math.max(...veg.fundo).toFixed(2);
  veg.p90 = +veg.fundo.sort((p, q) => p - q)[Math.floor(veg.fundo.length * 0.9)].toFixed(2); delete veg.vaos; delete veg.fundo;
  return out;
}

describe('chão limpo: a grama e a malha desenhada', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  SEMENTES.forEach((semente, i) => describe(`semente ${semente}`, () => {
    let r;
    const soma = k => r.lugares.reduce((s, l) => s + l[k], 0);
    before(async () => {
      const h = await bootGame({ port: PORTA + i, worldSeed: String(semente) });
      try { r = await h.play(medir, await lugaresDe(semente), CASCA); r.erros = h.pageErrors; } finally { await h.close(); }
    });
    it('nenhuma lâmina nem flor nasce dentro, debaixo ou através de construção', t => {
      t.diagnostic(`${r.lugares.length} lugares, ${r.triangulos} triângulos desenhados, ${soma('laminas')} lâminas. Com a máscara / sem ela: ` +
        `dentro ${soma('dentro')} / ${soma('dentroSem')}, atravessando ${soma('fura')} / ${soma('furaSem')}, flores ${soma('flores')}; mudaram ${soma('mudou')}, no campo ${soma('campo')}`);
      for (const l of r.lugares) if (l.dentro + l.fura + l.flores + l.campo) t.diagnostic(JSON.stringify(l));
      assert.ok(r.flores && r.pedacos === 169 && r.triangulos > 20000, `cenário incompleto: ${JSON.stringify({ ...r, lugares: 0 })}`);
      assert.ok(soma('dentroSem') > 2000, `sem a máscara só ${soma('dentroSem')} lâminas dentro: a sonda não vê o defeito`);
      assert.deepEqual({ dentro: soma('dentro'), atravessando: soma('fura'), flores: soma('flores') }, { dentro: 0, atravessando: 0, flores: 0 });
    });
    it('ANTI-TRAPAÇA: longe do que está desenhado a máscara não tira lâmina nenhuma', () => {
      assert.ok(soma('mudou') > 2000, `a máscara só mexeu em ${soma('mudou')} lâminas: o caso não mede`);
      assert.deepEqual(r.lugares.filter(l => l.campo), [], 'mato a menos em campo aberto');
    });
    it('o pátio da base militar é terra batida, não campo verde pelado', () => {
      const bases = r.lugares.filter(l => l.nome === 'base');
      assert.ok(bases.length >= 1, 'a semente não tem base');
      for (const b of bases) {
        assert.ok(Math.abs(b.muros.x1 - b.muros.x0 - 42.7) < 1 && Math.abs(b.muros.z1 - b.muros.z0 - 30.7) < 1, `o contorno não é o dos muros: ${JSON.stringify(b.muros)}`);
        assert.ok(b.verde <= 0, `chão verde no pátio de (${b.x}, ${b.z}): ${b.verde}`);
      }
      assert.deepEqual(r.erros, []);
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
