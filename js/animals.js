//# allFunctionsCalledOnLoad
/* animais — cervos e lobos no mato, vira-latas e galinhas no morro e nas paradas.
   Corpo e passada: js/bichoforma.js. O que cada um sabe: js/bichomente.js. Anda pelo
   js/passo.js dos inimigos (parede, pedra, água, barranco), e quantos mordem juntos é
   do diretor (js/mente.js). Nada aqui gasta o sorteio semeado depois do boot. */
import * as THREE from 'three';
import { fuseBody, corpoComSombra, noSeed } from './meshutils.js';
import { noHelicoptero } from './aihelpers.js';
import { pularEscondido } from './matrizes.js';
import { criarPasso, novoPasso } from './passo.js';
import { diretorDe, sorteador, anguloCurto } from './mente.js';
import { novaPassada, passada, marchaPara, assentar, pernasNoChao, formaDoCachorro, formaDaGalinha, fundirBando, COLO_CAO, COLO_GALINHA } from './bichoforma.js';
import { BUZINA } from './buzina.js';
import { ESPECIE, OUVE_TIRO_M, MEMORIA_S, ROSNA_S, BOTE, anguloNoCerco, carroQueVem } from './bichomente.js';

const COLO = [0.3, 0.66];                 // o pescoço do cervo e do lobo, em tamanhos: a cabeça gira dali
const QUADRIS = [[0.32, 0.14], [0.32, -0.14], [-0.32, 0.14], [-0.32, -0.14]];
const MUNDO = 505;                        // m: longe da borda
const VOLTA_S = [70, 110], VOLTA_LONGE = 90;   // quem morre no mato volta longe e sem ser visto
const PERTO_M = 70;                       // além disso o bicho de casa (cão, galinha) dorme e o bando some
const GALINHA = 0.43;                     // o "tamanho" da galinha: 0,62 dele é a altura do corpo dela

export function createAnimals(deps) {
  const { clamp, rand, TAU, heightAt, slopeAt, WATER_LEVEL, CITY, scene, csmMat, addScore, player, playerDamage, extraTargets, Pickups,
    Structures = null, obstaclesNear = null, SFX = null, state = null, groundAt = null, estrada = null, lastShotInfo = null, buzinada = null, carros = null,
    comboio = () => [], morro = null, paradas = null } = deps;   // comboio: os caminhões do evento, que não estão em `carros`
  const list = [], miudos = [], todos = [], bandos = [];
  const _biteFrom = new THREE.Vector3(), _biteTo = new THREE.Vector3();
  const sorte = sorteador(0xB1C40), D = diretorDe(player);
  const chao = typeof groundAt === 'function' ? groundAt : heightAt;
  const passo = criarPasso({ Structures, obstaclesNear, heightAt, groundAt, WATER_LEVEL });
  let agora = 0;

  function biteBlocked(a) {
    _biteFrom.copy(a.group.position); _biteFrom.y += 0.55 * a.size;
    _biteTo.copy(player.pos); _biteTo.y += 0.7;
    if (Structures && typeof Structures.segBlocked === 'function' && Structures.segBlocked(_biteFrom, _biteTo)) return true;
    if (typeof obstaclesNear !== 'function') return false;

    const dx = _biteTo.x - _biteFrom.x, dz = _biteTo.z - _biteFrom.z;
    const len2 = dx * dx + dz * dz;
    if (len2 < 1e-6) return false;
    const mx = (_biteFrom.x + _biteTo.x) * 0.5, mz = (_biteFrom.z + _biteTo.z) * 0.5;
    for (const o of obstaclesNear(mx, mz)) {
      if (o.corpo === false) continue;             // fatia de bala: o golpe usa o corpo da pedra
      const k = clamp(((o.x - _biteFrom.x) * dx + (o.z - _biteFrom.z) * dz) / len2, 0, 1);
      const nx = _biteFrom.x + dx * k, nz = _biteFrom.z + dz * k;
      const ox = nx - o.x, oz = nz - o.z;
      if (ox * ox + oz * oz < o.r * o.r) return true;
    }
    return false;
  }
  function quadruped(color, size, predator) {
    const g = new THREE.Group();
    const mat = csmMat(new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26 * size, 0.6 * size, 5, 10), mat);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.62 * size;
    body.castShadow = true;
    g.add(body);
    const daCabeca = [];
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17 * size, 10, 8), mat);
    head.position.set(0.48 * size, 0.85 * size, 0);
    g.add(head); daCabeca.push(head);
    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.07 * size, 0.14 * size, 4, 8), mat);
    snout.rotation.z = Math.PI / 2;
    snout.position.set(0.64 * size, 0.8 * size, 0);
    g.add(snout); daCabeca.push(snout);
    for (const se of [-1, 1]) { // orelhas
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045 * size, 0.14 * size, 6), mat);
      ear.position.set(0.42 * size, 1.0 * size, se * 0.1 * size);
      g.add(ear); daCabeca.push(ear);
    }
    if (!predator) { // chifres do cervo
      for (const se of [-1, 1]) {
        const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.3, 5), csmMat(new THREE.MeshStandardMaterial({ color: 0x9a7e54, roughness: 0.7 })));
        h1.position.set(0.42 * size, 1.12 * size, se * 0.08 * size);
        h1.rotation.z = -0.3; h1.rotation.x = se * 0.5;
        g.add(h1); daCabeca.push(h1);
      }
    }
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.07 * size, 6, 5), mat);
    tail.position.set(-0.55 * size, 0.72 * size, 0);
    g.add(tail);
    const legs = [];
    for (const [lx, lz] of QUADRIS) {
      /* A perna era Group e virou Bone: mesmo Object3D, mesmo consumo de UUID
         (4 sorteios — contrato do `Math.random` seedado intacto). Gira em
         rotation.z (frente e trás do modelo, que olha para +X) e estica no eixo dela. */
      const lg = new THREE.Bone();
      lg.position.set(lx * size, 0.5 * size, lz * size);
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * size, 0.04 * size, 0.5 * size, 6), mat);
      l.position.y = -0.25 * size;
      lg.add(l);
      g.add(lg);
      legs.push(lg);
    }
    /* A CABEÇA vira osso (olhar, pastar, rosnar). Nasce no `noSeed`: o osso é um
       Object3D a mais, e o UUID dele comeria 4 sorteios do worldgen. Em repouso cada
       peça fica onde estava: a silhueta fundida não muda. */
    const cabeca = noSeed(() => new THREE.Bone());
    cabeca.position.set(COLO[0] * size, COLO[1] * size, 0);
    g.add(cabeca);
    for (const m of daCabeca) { m.position.x -= COLO[0] * size; m.position.y -= COLO[1] * size; cabeca.add(m); }
    /* PERF: até aqui o bicho são 12 (cervo) ou 10 (lobo) meshes soltos, uma
       draw call cada. fuseBody junta tudo em UMA malha (`unir`), usando as
       PERNAS e a CABEÇA como ossos rígidos de peso 1.
       Material, cor, sombra e pose ficam idênticos; o corpo continua sendo a
       única peça com castShadow, então o passe de sombra não muda de tamanho.
       Cada chifre do cervo nasce com material PRÓPRIO (o `new` está dentro do
       laço): tirar um mudaria o consumo do `Math.random` seedado, que é contrato.
       O corpo tem que estar na origem e em repouso aqui, que é onde o
       esqueleto tira as inversas.
       boundsFactor medido, não chutado (test/fusao-bichos/animais.js varre a
       pose que o update produz: pata a 1,35 rad do corpo — a abertura mais o nariz
       dele na ladeira mais íngreme, que ela desconta para ficar de prumo —, esticada
       a 128 %, de lado, e a cabeça virada e baixa de pastar): a pata esticada quase
       na horizontal é o vértice mais longe, 1,38–1,42× o raio de repouso (era 1,04
       com a perna que balançava de lado). Cada centímetro a mais é bicho desenhado
       depois de sair da tela: a esfera vai de 0,69 a 0,98 m no lobo. */
    const { skeleton } = fuseBody(g, { bones: [g, ...legs, cabeca], boundsFactor: 1.43, unir: corpoComSombra(csmMat) });
    ossoForaDaVarredura(legs, cabeca);
    return { g, legs, skeleton, cabeca };
  }
  /* OSSO FORA DA VARREDURA. O osso não se desenha, mas o render visitava cada um (projectObject) e a
     varredura de matriz também, em todo quadro: 166 nós dos bichos, +0,05 ms de projectObject no
     celular na praça (perfil.js). Quem muda a pose é este módulo, então é ele que refaz a matriz dos
     ossos, logo depois de posar (`matrizDe`); `visible = false` no osso só tira a visita (a pele
     se desenha pelo esqueleto) e `dorme` tira o osso da varredura (js/matrizes.js). */
  function ossoForaDaVarredura(...nos) { for (const o of nos.flat()) { o.dorme = true; o.visible = false; } }
  const matrizDe = a => a.group.updateMatrixWorld(true);
  function spawnPos() {
    for (let i = 0; i < 30; i++) {
      const a = rand(TAU), r = rand(60, 420);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (heightAt(x, z) > WATER_LEVEL + 1 && slopeAt(x, z) < 0.4 && Math.hypot(x - CITY.x, z - CITY.z) > 100) return { x, z };
    }
    return { x: 120, z: 60 };
  }
  /* chão bom para bicho do mato: seco, sem barranco, fora da pista e dentro do mapa */
  const serve = (x, z) => Math.abs(x) < MUNDO && Math.abs(z) < MUNDO && heightAt(x, z) > WATER_LEVEL + 0.7 && slopeAt(x, z) < 0.7 && !(estrada && estrada.dentro(x, z, 2.5));
  const naPista = (x, z, folga) => { if (!estrada || !estrada.em) return false; const q = estrada.em(x, z); return !!(q && q.d < estrada.PISTA.MEIA + folga); };

  /* o bicho: o mesmo objeto para as quatro espécies (o tiro, a explosão e o carro leem
     `extraTargets`, que espera alive, enabled, pos, hitSpheres, group e damage) */
  function novoBicho(especie, size, g, legs, cabeca, skeleton, extra) {
    const E = ESPECIE[especie];
    const a = {
      especie, E, predator: especie === 'lobo', size, group: g, legs, cabeca, skeleton,
      alive: true, enabled: true, hp: E.vida, yaw: 0, phase: 0, side: todos.length % 2 ? 1 : -1,
      wander: 0, biteT: 0, deadT: 0, fleeing: 0,
      perna: 0.5 * size, quadris: QUADRIS, colo: COLO, cabecaR: 0.24 * size, cabecaDe: [0.18, 0.19],
      passo: novoPasso(), passada: novaPassada(4), visto: 0, estado: 'CALMO',
      sabe: { x: 0, z: 0, t: -99 }, ameaca: { x: 0, z: 0 }, tiroVisto: -99, ouviuEm: -99, passoEm: -99, provocadoAte: -99, largaAte: -99, feridoEm: -99,
      ve: false, dP: Infinity, olho: 0, ir: null, irAte: 0, pausa: sorte(3, 8), fugaAte: 0, rosnaAte: 0, boteAte: 0, recuaAte: 0, lateEm: 0, latido: 0, uivaEm: 25 + todos.length * 9,
      cabYaw: 0, cabPitch: 0, querYaw: 0, querPitch: 0, px: 0, pz: 0, tomba: 1, tomboAte: -99, levantou: 0, empX: 0, empZ: 0,
      desvioAte: -99, dvX: 0, dvZ: 0, carroOlho: 0, voltaEm: 0, combate: false, presoN: 0, lider: null, lugar: null,
      rota: { pts: null, i: 0, ax: NaN, az: NaN, ate: 0, wp: { x: 0, y: 0, z: 0 } }, semAndar: 0, quieto: 0, melhorD: Infinity, alvoX: 0, alvoZ: 0, tmp: { x: 0, z: 0 }, idx: todos.length,
      sph: [{ c: new THREE.Vector3(), r: 0.55 * size, part: 'body' }, { c: new THREE.Vector3(), r: 0.24 * size, part: 'head' }],
      pos() { return g.position; },
      hitSpheres() {
        const p = g.position, fs = Math.sin(this.yaw), fc = Math.cos(this.yaw);
        this.sph[0].c.set(p.x, p.y + 0.62 * size, p.z);
        // a cabeça desenhada: o pescoço mais o giro do osso dela (baixa para pastar, vira para olhar)
        const [ox, oy] = this.cabecaDe, r = this.cabeca.rotation, cp = Math.cos(r.z), sp = Math.sin(r.z);
        const lx = ox * cp - oy * sp, ly = ox * sp + oy * cp, cy = Math.cos(r.y), sy = Math.sin(r.y);
        const fx = (this.colo[0] + lx * cy) * size, fy = (this.colo[1] + ly) * size, fz = -lx * sy * size;   // no modelo: +X frente, +Z direita
        this.sph[1].c.set(p.x + fs * fx - fc * fz, p.y + fy, p.z + fc * fx + fs * fz);
        return this.sph;
      },
      damage(dmg, hitPos, dir, head, causa) { return ferir(this, dmg, hitPos, dir, causa); },
      ...extra,
    };
    g.rotation.order = 'YXZ';
    todos.push(a);
    extraTargets.push(a);
    return a;
  }
  function makeAnimal(predator) {
    const size = predator ? 0.85 : rand(0.9, 1.15);
    const { g, legs, skeleton, cabeca } = quadruped(predator ? 0x4a4a52 : 0x9a6b42, size, predator);
    scene.add(pularEscondido(g));
    const s = spawnPos();
    g.position.set(s.x, heightAt(s.x, s.z), s.z);
    const yaw = rand(TAU), phase = rand(TAU), wander = rand(3, 8);   // os sorteios de sempre, na ordem de sempre
    const a = novoBicho(predator ? 'lobo' : 'cervo', size, g, legs, cabeca, skeleton, {});
    a.yaw = a.passo.yaw = yaw; a.phase = phase; a.wander = wander;
    list.push(a);
    return a;
  }
  for (let i = 0; i < 8; i++) makeAnimal(false);
  for (let i = 0; i < 5; i++) makeAnimal(true);

  /* MANADA E MATILHA. Os lugares sorteados acima ficam (são contrato do sorteio);
     quem não é o primeiro do grupo nasce perto dele, com o sorteio próprio. Cervo em
     três manadas (3, 3, 2) e lobo em duas matilhas (3, 2). */
  function juntar(grupo) {
    const l = grupo[0], p = l.group.position;
    for (let i = 1; i < grupo.length; i++) {
      const a = grupo[i];
      for (let k = 0; k < 16; k++) {
        const w = sorte(TAU), r = sorte(3, 8), x = p.x + Math.sin(w) * r, z = p.z + Math.cos(w) * r;
        if (!serve(x, z)) continue;
        a.group.position.set(x, heightAt(x, z), z); break;
      }
      a.lider = l;
    }
  }
  juntar(list.slice(0, 3)); juntar(list.slice(3, 6)); juntar(list.slice(6, 8));
  juntar(list.slice(8, 11)); juntar(list.slice(11, 13));

  /* ================= VIRA-LATAS E GALINHAS (sorteio próprio, tudo no noSeed) ================= */
  const lugares = noSeed(() => montarLugares());
  function lugarLivre(x, y, z, r) {
    if (!Structures || !Structures.collide) return true;
    _biteFrom.set(x, y, z); Structures.collide(_biteFrom, r, 0.5);
    return Math.hypot(_biteFrom.x - x, _biteFrom.z - z) < 0.01;
  }
  /* pontos para ciscar em volta de um lugar: o mesmo piso, sem parede no caminho */
  function roda(x, y, z, raio, n, r) {
    const out = [{ x, y, z }];
    for (let i = 0; i < n; i++) {
      const w = (i / n) * TAU + sorte(-0.3, 0.3), d = sorte(raio * 0.4, raio), qx = x + Math.sin(w) * d, qz = z + Math.cos(w) * d, qy = chao(qx, qz, y + 0.3);
      if (Math.abs(qy - y) > 0.12 || qy < WATER_LEVEL + 0.5 || !lugarLivre(qx, qy, qz, r)) continue;
      if (Structures && Structures.collide && !passo.reto({ x, y, z }, { x: qx, y: qy, z: qz }, r, 0.5)) continue;
      out.push({ x: qx, y: qy, z: qz });
    }
    return out;
  }
  function montarLugares() {
    const out = [];
    if (morro && morro.caminhos && Structures && Structures.collide) {
      const { nos, arestas } = morro.caminhos, viz = nos.map(() => []);
      const dentroDeCasa = (x, y, z) => morro.casas.some(c => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && y < c.laje - 0.4);
      /* o cão anda na RUA: trecho de chão, plano, com as duas pontas fora de casa */
      const naRua = nos.map(n => !dentroDeCasa(n.x, n.y, n.z));
      for (const [i, j, tipo] of arestas) if (tipo === 'chao' && Math.abs(nos[i].y - nos[j].y) < 0.6 && naRua[i] && naRua[j]) { viz[i].push(j); viz[j].push(i); }
      /* a rota da tropa: trechos do grafo. A galinha fica a mais de 1,6 m deles */
      const longeDaTropa = (x, y, z) => {
        for (const [i, j] of arestas) {
          const A = nos[i], B = nos[j];
          if (Math.min(A.y, B.y) > y + 1.5 || Math.max(A.y, B.y) < y - 1.5) continue;
          const dx = B.x - A.x, dz = B.z - A.z, L2 = dx * dx + dz * dz, k = L2 > 0 ? Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / L2)) : 0;
          if (Math.hypot(A.x + dx * k - x, A.z + dz * k - z) < 1.6) return false;
        }
        return true;
      };
      /* GALINHAS perto de onde mora gente (`moradores`): no chão de fora ou na laje */
      const casas = morro.moradores.filter((_, i) => i % 4 === 1).slice(0, 5);
      for (const m of casas) {
        let achou = null;
        for (let k = 0; k < 60 && !achou; k++) {
          const w = sorte(TAU), d = sorte(2, 8), x = m.x + Math.sin(w) * d, z = m.z + Math.cos(w) * d;
          const casa = morro.casas.find(c => x > c.x0 + 0.6 && x < c.x1 - 0.6 && z > c.z0 + 0.6 && z < c.z1 - 0.6 && Math.abs(c.laje - m.y) < 5);
          const y = casa && k % 2 ? casa.laje : chao(x, z, m.y + 0.4);
          if (Math.abs(chao(x, z, y + 0.3) - y) > 0.05 || dentroDeCasa(x, y, z) || !longeDaTropa(x, y, z) || !lugarLivre(x, y, z, 0.3)) continue;
          const pontos = roda(x, y, z, 1.8, 8, 0.16);
          if (pontos.length >= 4 && pontos.every(q => longeDaTropa(q.x, q.y, q.z))) achou = { x, y, z, pontos };
        }
        if (achou) out.push({ tipo: 'galinhas', n: 2 + (out.length % 2), ...achou });
      }
      /* VIRA-LATAS na rua do morro: um nó de beco com saída para dois lados, longe um do outro */
      const bons = nos.map((n, i) => i).filter(i => viz[i].length >= 2);
      const cachorros = [];
      for (let k = 0; k < 40 && cachorros.length < 4; k++) {
        const i = bons[Math.floor(sorte(bons.length))], n = nos[i];
        if (cachorros.some(c => Math.hypot(c.x - n.x, c.z - n.z) < 22)) continue;
        /* o território: os nós do beco a até 24 m de casa, andando pela rua */
        const terr = [i], visto = new Set(terr);
        for (let k2 = 0; k2 < terr.length; k2++) for (const j of viz[terr[k2]]) if (!visto.has(j) && Math.hypot(nos[j].x - n.x, nos[j].z - n.z) < 24) { visto.add(j); terr.push(j); }
        cachorros.push({ tipo: 'cao', x: n.x, y: n.y, z: n.z, no: i, viz, terr });
      }
      out.push(...cachorros);
    }
    /* nas paradas: galinhas no celeiro e nas casas, cachorro no posto, na oficina e nas casas */
    for (const p of paradas || []) {
      const quer = p.tipo === 'celeiro' || p.tipo === 'casas' ? ['galinhas', 'cao'] : p.tipo === 'posto' || p.tipo === 'oficina' || p.tipo === 'lanchonete' ? ['cao'] : [];
      for (const tipo of quer) for (let k = 0; k < 40; k++) {
        const x = p.x + sorte(-p.hx + 2.5, p.hx - 2.5), z = p.z + sorte(-p.hz + 2.5, p.hz - 2.5), y = chao(x, z, (p.y || heightAt(x, z)) + 0.4);
        if (naPista(x, z, 3) || !lugarLivre(x, y, z, 0.35)) continue;
        const pontos = roda(x, y, z, tipo === 'cao' ? 7 : 2.2, 10, tipo === 'cao' ? 0.26 : 0.16).filter(q => !naPista(q.x, q.z, 2.5));
        if (pontos.length < 4) continue;
        out.push(tipo === 'cao' ? { tipo, x, y, z, pontos } : { tipo, n: 3, x, y, z, pontos });
        break;
      }
    }
    return out;
  }
  /* cada lugar (o morro inteiro conta como um, cada parada como outro) vira um bando */
  noSeed(() => {
    const zonas = new Map();
    for (const L of lugares) {
      const chave = morro && morro.lugar && Math.hypot(L.x - morro.lugar.x, L.z - morro.lugar.z) < morro.lugar.r + 20 ? 'morro' : `${Math.round(L.x / 60)}|${Math.round(L.z / 60)}`;
      if (!zonas.has(chave)) zonas.set(chave, []);
      zonas.get(chave).push(L);
    }
    let ci = 0;
    for (const lugaresDaZona of zonas.values()) {
      const corpos = [], bichos = [];
      for (const L of lugaresDaZona) {
        const n = L.tipo === 'cao' ? 1 : L.n;
        for (let k = 0; k < n; k++) {
          const q = L.pontos ? L.pontos[k % L.pontos.length] : L, cao = L.tipo === 'cao';
          const f = cao ? formaDoCachorro(sorte(0.72, 0.88), ci++) : formaDaGalinha(ci++);
          f.raiz.position.set(q.x, q.y, q.z); f.raiz.rotation.order = 'YXZ'; f.raiz.rotation.y = sorte(TAU);
          corpos.push(f); bichos.push({ f, L, cao });
        }
      }
      if (!corpos.length) continue;
      let cx = 0, cz = 0, cy = 0; for (const L of lugaresDaZona) { cx += L.x; cz += L.z; cy += L.y; }
      cx /= lugaresDaZona.length; cz /= lugaresDaZona.length; cy /= lugaresDaZona.length;
      let raio = 0; for (const L of lugaresDaZona) raio = Math.max(raio, Math.hypot(L.x - cx, L.z - cz) + (L.tipo === 'cao' ? 30 : 6));
      const B = fundirBando(corpos, csmMat, { x: cx, y: cy, z: cz }, raio + 4);
      const bando = { ...B, x: cx, z: cz, raio, bichos: [] };
      scene.add(pularEscondido(B.grupo));
      for (const { f, L, cao } of bichos) {
        const a = novoBicho(cao ? 'cachorro' : 'galinha', cao ? f.size : GALINHA, f.raiz, f.pernas, f.cabeca, B.skeleton, {});
        a.perna = f.perna; a.quadris = cao ? f.quadris : f.quadris.map(([x, z]) => [x / GALINHA, z / GALINHA]); a.passada = novaPassada(f.pernas.length); a.bando = bando; a.lugar = L;
        ossoForaDaVarredura(f.raiz);
        a.casa = { x: f.raiz.position.x, y: f.raiz.position.y, z: f.raiz.position.z };
        a.yaw = a.passo.yaw = f.raiz.rotation.y + Math.PI / 2;
        a.bravo = cao && sorte() < 0.5;
        if (cao) { a.colo = COLO_CAO; a.cabecaDe = [0.16, 0.18]; a.sph[0].r = 0.45 * a.size; a.sph[1].r = 0.2 * a.size; }
        else { a.colo = [COLO_GALINHA[0] / GALINHA, COLO_GALINHA[1] / GALINHA]; a.cabecaDe = [0.06 / GALINHA, 0.12 / GALINHA]; a.sph[0].r = 0.18; a.sph[1].r = 0.08; }
        bando.bichos.push(a); miudos.push(a);
      }
      bandos.push(bando);
    }
  });

  /* ================= SENTIR ================= */
  const _o = new THREE.Vector3(), _d = new THREE.Vector3();
  const vePonto = (a, x, y, z) => { _o.copy(a.group.position); _o.y += 0.7 * a.size + 0.1; _d.set(x, y, z); return !(Structures && Structures.segBlocked && Structures.segBlocked(_o, _d)); };
  function sentir(a, t, alcancavel) {
    const p = a.group.position, P = player.pos, E = a.E;
    const dx = P.x - p.x, dz = P.z - p.z, d = Math.hypot(dx, dz), dy = P.y - p.y;
    a.ve = false;
    if (alcancavel && Math.abs(dy) < 8 && d < E.vista * (1 - 0.4 * (player.crouchT || 0))) {
      const desvio = Math.abs(anguloCurto(Math.atan2(dx, dz) - a.yaw));
      if ((d < E.perto || desvio < E.campo) && vePonto(a, P.x, P.y + 1.1, P.z)) a.ve = true;
    }
    if (a.ve) { a.sabe.x = P.x; a.sabe.z = P.z; a.sabe.t = t; }
    if (lastShotInfo && lastShotInfo.t > a.tiroVisto && t - lastShotInfo.t < 0.6) {
      a.tiroVisto = lastShotInfo.t;
      const s = lastShotInfo.pos;
      if (Math.hypot(s.x - p.x, s.z - p.z) < OUVE_TIRO_M) { a.ouviuEm = t; a.ameaca.x = s.x; a.ameaca.z = s.z; }
    }
    /* buzina: quem foge, foge; lobo e cão bravo não ligam */
    if (buzinada && t - buzinada.t < 0.6 && (a.E.presa || (a.especie === 'cachorro' && !a.bravo)) && Math.hypot(buzinada.pos.x - p.x, buzinada.pos.z - p.z) < BUZINA.BICHO_M) {
      a.ouviuEm = t; a.ameaca.x = buzinada.pos.x; a.ameaca.z = buzinada.pos.z;
    }
    if (alcancavel && d < D.passos) a.passoEm = t;
  }

  /* ================= QUERER ================= */
  function passear(a, raio) {
    const p = a.group.position;
    if (a.lugar && a.lugar.pontos) { const q = a.lugar.pontos[Math.floor(sorte(a.lugar.pontos.length))]; return { x: q.x + sorte(-0.3, 0.3), z: q.z + sorte(-0.3, 0.3) }; }
    if (a.lugar && a.lugar.viz) {                       // cão do morro: de nó em nó pelo beco, sem sair do território
      const nos = morro.caminhos.nos, v = a.lugar.viz;
      let i = a.no ?? a.lugar.no;
      const opcoes = v[i].filter(j => Math.hypot(nos[j].x - a.casa.x, nos[j].z - a.casa.z) < 24);
      if (opcoes.length) { i = opcoes[Math.floor(sorte(opcoes.length))]; a.no = i; return nos[i]; }
      a.no = a.lugar.no; return nos[a.lugar.no];
    }
    for (let i = 0; i < 8; i++) {
      const g = a.passo.yaw + sorte(-1.3, 1.3) * (1 + i * 0.35), r = sorte(raio * 0.45, raio), dx = Math.sin(g), dz = Math.cos(g);
      let ok = true; for (let k = 2; k <= r && ok; k += 2) ok = serve(p.x + dx * k, p.z + dz * k);
      if (ok) return { x: p.x + dx * r, z: p.z + dz * r };
    }
    return null;
  }
  /* para longe de (x, z): o primeiro rumo, a partir do contrário, com chão bom no caminho */
  function fugaDe(a, x, z, longe) {
    if (a.lugar && a.lugar.terr) {                  // o cão do morro foge pelo beco dele, de nó em nó, para longe da ameaça
      const nos = morro.caminhos.nos, aqui = a.no ?? a.lugar.no;
      let m = aqui, md = Math.hypot(nos[aqui].x - x, nos[aqui].z - z);
      for (const j of a.lugar.viz[aqui]) { const d = Math.hypot(nos[j].x - x, nos[j].z - z); if (d > md && a.lugar.terr.includes(j)) { md = d; m = j; } }
      a.no = m; return nos[m];
    }
    const p = a.group.position, base = Math.atan2(p.x - x, p.z - z), casa = a.lugar && !a.lugar.viz;
    for (let i = 0; i < 9; i++) {
      const g = base + (i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.45 : 0), dx = Math.sin(g), dz = Math.cos(g);
      let ok = true;
      for (let k = 2; k <= longe && ok; k += 2) {
        const qx = p.x + dx * k, qz = p.z + dz * k;
        ok = casa || a.lugar ? !naPista(qx, qz, 2) && chao(qx, qz, p.y + 0.5) > WATER_LEVEL + 0.5 : serve(qx, qz);
      }
      if (ok) return { x: p.x + dx * longe, z: p.z + dz * longe };
    }
    return { x: p.x + Math.sin(base) * longe, z: p.z + Math.cos(base) * longe };
  }
  function assustar(a, x, z, s, t, eco = true) {
    if (!a.alive) return;
    const novo = a.fleeing <= 0;
    a.fleeing = Math.max(a.fleeing, s); a.ameaca.x = x; a.ameaca.z = z;
    if (novo) a.fugaAte = 0;
    /* a manada corre junto: quem está perto e é da mesma espécie foge também */
    if (eco) for (const b of todos) if (b !== a && b.alive && b.enabled && b.especie === a.especie && b.fleeing <= 0 && b.group.position.distanceTo(a.group.position) < 25) assustar(b, x, z, s * 0.85, t, false);
    if (novo && a.especie === 'galinha' && SFX && SFX.cacarejo) SFX.cacarejo(a.group.position);
  }

  const _cerco = new Float32Array(16), MORDIDA = Object.freeze({ type: 'animal' });
  /* o ângulo do anel em volta do jogador que cabe a este caçador: longe dos outros da caça */
  function lugarNoCerco(a, P, dt) {
    const p = a.group.position, meu = Math.atan2(p.x - P.x, p.z - P.z);
    let n = 0;
    for (const b of todos) if (b !== a && b.alive && b.combate && n < 16 && Math.hypot(b.group.position.x - P.x, b.group.position.z - P.z) < 18) _cerco[n++] = Math.atan2(b.group.position.x - P.x, b.group.position.z - P.z);
    return anguloNoCerco(meu, _cerco, n, a.side * 0.35 * dt * 4);
  }
  /* CAÇAR (lobo, e o vira-lata bravo que apanhou): cerco, rosnado, bote, recuo.
     Os da caça se espalham em volta (cada um longe dos outros), e quem tem vaga do
     diretor só fecha DEPOIS de chegar no ângulo dele: vindo todos do mesmo lado, eles
     entravam em fila (test/bichos.test.js mede o maior vão em volta do jogador) */
  function cacar(a, t, dt, q) {
    const p = a.group.position, P = player.pos, dH = Math.hypot(P.x - p.x, P.z - p.z), dy = Math.abs(P.y - p.y), E = a.E;
    const paraMim = Math.atan2(P.x - p.x, P.z - p.z), meu = paraMim + Math.PI;
    a.combate = true;
    if (a.passo.preso) a.presoN++;
    if (a.presoN >= 2) { a.largaAte = t + 9; a.presoN = 0; D.soltar(a); a.estado = 'CALMO'; return; }       // sem caminho: larga
    const R = D.calmo ? E.cerco + 4 : E.cerco, w = lugarNoCerco(a, P, dt), falta = Math.abs(anguloCurto(w - meu));
    const anel = vel => { a.tmp.x = P.x + Math.sin(w) * R; a.tmp.z = P.z + Math.cos(w) * R; q.destino = a.tmp; q.vel = vel; q.olharCabeca = paraMim; };
    if (a.estado === 'RECUA') {
      if (t > a.recuaAte) a.estado = 'CERCA';
      else { anel(E.trote); q.pitch = -0.2; if (dH < 2.5) q.olhar = paraMim; return; }   // recua para o lugar dele no anel
    }
    const vez = D.pedir(a, 2, dH, t < a.provocadoAte);
    if (!vez) {
      /* sem vaga: fica no anel, no lugar dele, de olho */
      a.estado = 'CERCA';
      anel(dH > R + 6 ? E.galope : falta > 0.15 || Math.abs(dH - R) > 1.2 ? E.trote : 0.9); q.pitch = -0.25;
      return;
    }
    if (a.estado !== 'VAI' && a.estado !== 'ROSNA' && a.estado !== 'BOTE') a.estado = 'VAI';   // do cerco, do faro, da procura
    if (a.estado === 'VAI') {
      if (dH > R - 0.5 && falta > 0.35) { anel(dH > R + 6 ? E.galope : E.trote); q.pitch = -0.15; return; }   // primeiro o ângulo dele
      q.destino = P; q.vel = dH > 9 ? E.galope : E.trote * 1.1; q.olharCabeca = paraMim; q.pitch = -0.15;
      if (dH < BOTE.dist && dy < 1.2) { a.estado = 'ROSNA'; a.rosnaAte = t + sorte(ROSNA_S[0], ROSNA_S[1]); if (SFX && SFX.rosnado) SFX.rosnado(p, a.size); }
    } else if (a.estado === 'ROSNA') {
      q.olhar = paraMim; q.pitch = -0.4; q.rosna = true;
      if (dH > BOTE.dist + 1.6) a.estado = 'VAI';
      else if (t > a.rosnaAte) { a.estado = 'BOTE'; a.boteAte = t + BOTE.dura; }
    } else if (a.estado === 'BOTE') {
      q.destino = P; q.vel = BOTE.vel; q.acel = 30; q.pitch = 0.1; q.olharCabeca = paraMim;
      if (dH < BOTE.alcance) { q.destino = null; q.olhar = paraMim; }
      if (dH < BOTE.alcance + 0.05 && dy < 1.2 && a.biteT <= 0 && Math.abs(anguloCurto(paraMim - a.passo.yaw)) < 0.8 && !biteBlocked(a)) {
        a.biteT = 1.2; playerDamage(8 + (sorte() * 5 | 0), p, MORDIDA); if (SFX && SFX.bote) SFX.bote(p, a.size);
        fimDoBote(a, t);
      } else if (t > a.boteAte) fimDoBote(a, t);
    }
  }
  function fimDoBote(a, t) { a.estado = 'RECUA'; a.recuaAte = t + sorte(1.6, 2.4); D.soltar(a, 1.2); }
  function soltarCaca(a) { if (a.combate) { a.combate = false; D.soltar(a); if (a.estado !== 'CALMO') a.estado = 'CALMO'; } }

  const intencao = { destino: null, vel: 0, olhar: null, olharCabeca: null, pitch: 0, acel: 0, rosna: false };
  function decidir(a, t, dt, alcancavel) {
    const q = intencao, p = a.group.position, P = player.pos, E = a.E;
    q.destino = null; q.vel = 0; q.olhar = null; q.olharCabeca = null; q.pitch = 0.08; q.acel = 0; q.rosna = false;
    const dP = a.dP, paraMim = Math.atan2(P.x - p.x, P.z - p.z);
    /* o carro que vem passa na frente de tudo */
    if (t < a.desvioAte) { a.tmp.x = p.x + a.dvX * 7; a.tmp.z = p.z + a.dvZ * 7; q.destino = a.tmp; q.vel = E.galope; q.pitch = 0.2; soltarCaca(a); return q; }
    if (!alcancavel) { soltarCaca(a); a.sabe.t = -99; }
    const conhece = alcancavel && t - a.sabe.t < MEMORIA_S;
    if (a.especie === 'lobo' || (a.especie === 'cachorro' && a.bravo && t < a.provocadoAte)) {
      const ferido = a.hp < 0.35 * E.vida && t - a.feridoEm < 20;
      if (ferido && a.fleeing <= 0) assustar(a, P.x, P.z, sorte(9, 13), t, false);
      if (a.fleeing <= 0 && conhece && t > a.largaAte && Math.abs(P.y - p.y) < 3.7) { cacar(a, t, dt, q); return q; }
      /* quem levou tiro e não vê quem atirou vai até onde o tiro saiu, de qualquer distância,
         e procura ali: não segue o jogador por onde ele for (isso é só para quem vê ou ouve) */
      if (a.fleeing <= 0 && alcancavel && t < a.provocadoAte && t > a.largaAte) {
        soltarCaca(a);
        a.estado = 'PROCURA'; q.destino = a.sabe; q.vel = E.galope; q.pitch = -0.1;
        if (a.passo.chegou || Math.hypot(a.sabe.x - p.x, a.sabe.z - p.z) < 2) { a.provocadoAte = t; a.ouviuEm = t; a.ameaca.x = a.sabe.x; a.ameaca.z = a.sabe.z; }
        return q;
      }
      soltarCaca(a);
    }
    if (a.fleeing > 0) {
      if (t > a.fugaAte || a.passo.chegou || a.passo.preso || a.semAndar > 1.5) { a.fuga = fugaDe(a, a.ameaca.x, a.ameaca.z, a.especie === 'galinha' ? 4 : 22); a.fugaAte = t + (a.especie === 'galinha' ? 0.8 : 1.6); a.semAndar = 0; }
      q.destino = a.fuga; q.vel = a.fleeing > 2 || a.especie === 'galinha' ? E.galope : E.trote; q.pitch = 0.25;
      a.estado = 'FOGE';
      return q;
    }
    if (a.estado === 'FOGE') { a.estado = 'CALMO'; a.pausa = sorte(0.5, 2); a.ir = null; }
    /* presa: levanta a cabeça, encara, e corre quando a ameaça passa da conta */
    if (E.presa) {
      if (alcancavel && dP < 1.6 && a.biteT <= 0 && a.especie === 'cervo' && !biteBlocked(a)) {   // encurralado: cabeçada/chifrada defensiva
        a.biteT = 1.5; playerDamage(6 + (sorte() * 4 | 0), p, MORDIDA); if (SFX && SFX.groan) SFX.groan(p);
      }
      const corre = D.velocidade > 3.5 ? 1.7 : 1;
      if (alcancavel && ((a.ve && dP < E.assusta * corre) || dP < E.assusta * 0.3)) { assustar(a, P.x, P.z, a.especie === 'galinha' ? sorte(1.5, 3) : sorte(8, 12), t); return decidir(a, t, dt, alcancavel); }
      if (t - a.ouviuEm < 0.7) { assustar(a, a.ameaca.x, a.ameaca.z, a.especie === 'galinha' ? sorte(2.5, 4) : sorte(8, 12), t); return decidir(a, t, dt, alcancavel); }
      if (a.ve || t - a.passoEm < 1.5) {                 // alerta: para e encara
        a.estado = 'ALERTA'; q.olharCabeca = paraMim; q.pitch = 0.28;
        if (Math.abs(anguloCurto(paraMim - a.yaw)) > 1.3) q.olhar = paraMim;
        return q;
      }
    } else if (a.especie === 'lobo') {
      if (t - a.ouviuEm < 12 && a.ouviuEm > -90 && Math.hypot(a.ameaca.x - p.x, a.ameaca.z - p.z) < 45) {   // fareja de onde veio o tiro
        a.estado = 'FAREJA'; q.destino = a.ameaca; q.vel = E.trote * 0.8; q.pitch = -0.45;
        if (a.passo.chegou) a.ouviuEm = -99;
        return q;
      }
      /* em paz, quem puxa a matilha uiva de tempos em tempos (sem sorteio: o intervalo sai do índice) */
      if (!a.lider && t > a.uivaEm) { a.uivaEm = t + 45 + (a.idx * 17) % 30; if (SFX && SFX.uivo) SFX.uivo(p, a.size); }
    } else if (a.especie === 'cachorro') {
      if (t - a.ouviuEm < 0.7) { assustar(a, a.ameaca.x, a.ameaca.z, sorte(5, 8), t, false); return decidir(a, t, dt, alcancavel); }
      if (alcancavel && a.ve && dP < E.late) {           // late para quem chega, de longe
        a.estado = 'LATE'; q.olharCabeca = paraMim; q.pitch = 0.3;
        if (dP < 3.5) { const w = paraMim + Math.PI; a.tmp.x = p.x + Math.sin(w) * 3; a.tmp.z = p.z + Math.cos(w) * 3; q.destino = a.tmp; q.vel = E.trote; q.olhar = paraMim; }
        else if (Math.abs(anguloCurto(paraMim - a.yaw)) > 0.6) q.olhar = paraMim;
        if (t > a.lateEm) { a.lateEm = t + sorte(0.45, 1.1); a.latido = t; if (SFX && SFX.latido) SFX.latido(p, a.size); }
        return q;
      }
    }
    a.estado = 'CALMO';
    /* em paz: anda um pouco, para (pasta, cisca, fareja) */
    if (a.lider && a.lider.alive && a.lider.estado === 'CALMO') {
      const l = a.lider.group.position, w = a.lider.yaw + Math.PI + a.side * (0.6 + (a.idx % 3) * 0.3), r = 4 + (a.idx % 3) * 1.5;
      const x = l.x + Math.sin(w) * r, z = l.z + Math.cos(w) * r;
      if (Math.hypot(x - p.x, z - p.z) > 2.5 && serve(x, z)) { a.tmp.x = x; a.tmp.z = z; q.destino = a.tmp; q.vel = Math.hypot(x - p.x, z - p.z) > 9 ? E.trote : E.passeio; return q; }
      if (a.lider.passo.vel < 0.2) q.pitch = -0.95;
      return q;
    }
    if (a.pausa > 0) { a.pausa -= dt; q.pitch = a.especie === 'galinha' ? -0.9 + 0.5 * Math.max(0, Math.sin(t * 9 + a.side)) : a.especie === 'cachorro' ? -0.3 : -0.95; return q; }
    if (!a.ir || a.passo.chegou || a.passo.preso || a.semAndar > 2.5 || (a.irAte -= dt) < 0) {
      a.semAndar = 0;
      if (a.ir) { a.pausa = a.especie === 'galinha' ? sorte(1, 4) : sorte(2, 7); a.ir = null; return q; }
      a.ir = passear(a, a.especie === 'cervo' ? 18 : 16); a.irAte = 14;
      if (!a.ir) { a.pausa = 1; a.passo.yaw += 0.6; return q; }
    }
    q.destino = a.ir; q.vel = E.passeio;
    return q;
  }

  /* ================= MOVER ================= */
  const _carros = [];
  function carrosAgora() {
    _carros.length = 0;
    for (const v of carros || []) {
      if (!v || v.destruido || !v.group) continue;
      const b = v.chassisBody, vel = b ? b.velocity : null;
      if (!vel) continue;
      _carros.push({ x: v.group.position.x, z: v.group.position.z, vx: vel.x, vz: vel.z });
    }
    for (const c of comboio()) if (c.on && c.item) _carros.push({ x: c.position.x, z: c.position.z, vx: c.item.corpo.velocity.x, vz: c.item.corpo.velocity.z });
    return _carros;
  }
  const _dv = { x: 0, z: 0 };
  function olharCarros(a, t, cs) {
    if (!cs.length || t < a.carroOlho) return;
    a.carroOlho = t + 0.2;
    const p = a.group.position;
    if (carroQueVem(p.x, p.z, cs, _dv)) { a.desvioAte = t + 1.4; a.dvX = _dv.x; a.dvZ = _dv.z; return; }
    /* na pista com carro vindo (a até 60 m): sai dela */
    if (naPista(p.x, p.z, 1) && carroQueVem(p.x, p.z, cs, _dv, { perto: 14, s: 8, longe: 60 })) { a.desvioAte = t + 2; a.dvX = _dv.x; a.dvZ = _dv.z; }
  }
  function andarBicho(a, q, dt) {
    const p = a.group.position, c = a.passo, s = a.size, x0 = p.x, z0 = p.z, r = a.E.raio * (a.especie === 'galinha' ? 1 : s);
    const rapido = q.vel > 3 || q.olhar !== null;
    a.querAndar = !!(q.destino && q.vel > 0);
    passo.andar(c, p, q.destino, q.vel, dt, { olhar: q.olhar, r, h: a.especie === 'galinha' ? 0.45 : 1.05 * s, chega: a.especie === 'galinha' ? 0.25 : 0.8,
      giro: rapido ? 6 : 2.6, acel: q.acel || (q.vel > 3 ? 16 : 5), queda: a.lugar ? 0.45 : 0 });
    /* a segunda e a terceira bola, na cabeça (onde ela ESTÁ: virada para o jogador, ela sai do eixo do
       corpo) e na garupa: com uma só no meio o focinho saía do outro lado da parede, e com a da cabeça
       no eixo, o lobo de lado para a parede enfiava nela a cabeça virada (9,1 cm; test/bichos.test.js) */
    if (a.especie !== 'galinha' && Structures && Structures.collide) for (let b = 0; b < 2; b++) {
      if (b === 0) { const hc = a.hitSpheres()[1].c; _o.set(hc.x, p.y, hc.z); }
      else _o.set(p.x - Math.sin(c.yaw) * 0.3 * s, p.y, p.z - Math.cos(c.yaw) * 0.3 * s);
      const ox = _o.x, oz = _o.z;
      Structures.collide(_o, (b ? 0.3 : 0.36) * s, 1.05 * s); const ex = _o.x - ox, ez = _o.z - oz, m = Math.hypot(ex, ez), teto = (c.vel + 2) * dt;
      if (m > 1e-6) { const f = Math.min(1, teto / m); p.x += ex * f; p.z += ez * f; }
    }
    /* empurrão (o carro): desliza e perde força; a parede segura */
    if (a.empX || a.empZ) {
      p.x += a.empX * dt; p.z += a.empZ * dt;
      const f = Math.max(0, 1 - dt * 5); a.empX *= f; a.empZ *= f;
      if (Math.abs(a.empX) + Math.abs(a.empZ) < 0.05) a.empX = a.empZ = 0;
      if (Structures && Structures.collide) Structures.collide(p, r, 1.05 * s);
    }
    /* um bicho não entra no outro */
    for (const b of todos) {
      if (b === a || !b.alive || !b.enabled) continue;
      const o = b.group.position, ex = p.x - o.x, ez = p.z - o.z, rr = r + b.E.raio * (b.especie === 'galinha' ? 1 : b.size), d2 = ex * ex + ez * ez;
      if (d2 >= rr * rr || d2 < 1e-8 || Math.abs(p.y - o.y) > 1.5) continue;
      const d = Math.sqrt(d2), f = Math.min((rr - d) * 0.5, 2 * dt);
      p.x += ex / d * f; p.z += ez / d * f;
    }
    a.andou = Math.hypot(p.x - x0, p.z - z0);
    return a.andou * Math.sign((p.x - x0) * Math.sin(c.yaw) + (p.z - z0) * Math.cos(c.yaw) || 1);   // a pata não mente: o passo é o que andou NA DIREÇÃO do corpo
  }

  /* A ROTA ATÉ O PONTO. O desvio do js/passo.js olha 3,2 m à frente: atrás de um muro de
     12 m o lobo que farejava um tiro ia e voltava ao longo dele (de z = −3,8 a +4,4, de lado
     a lado, por 12 s) e desistia sem dar a volta. Se a reta até o ponto não passa (o corpo
     na reta, `passo.reto`), traça-se a rota na grade (`passo.tracar`, uma por quadro para os
     bichos todos) e o ponto vira o próximo nó dela. Confere de 1,5 em 1,5 s. */
  let rotaNoQuadro = -1;
  function rumo(a, alvo, t) {
    const R = a.rota, p = a.group.position;
    if (!Structures || !Structures.collide || Math.hypot(alvo.x - p.x, alvo.z - p.z) < 3) { R.pts = null; return alvo; }
    if (!(Math.hypot(R.ax - alvo.x, R.az - alvo.z) < 2.5) || t > R.ate) {
      if (rotaNoQuadro === quadro) return R.pts ? noRumo(R, p) || alvo : alvo;            // a vez de traçar é de outro
      R.ax = alvo.x; R.az = alvo.z; R.ate = t + 1.5; R.pts = null; R.i = 0;
      const r = a.E.raio * (a.especie === 'galinha' ? 1 : a.size), h = a.especie === 'galinha' ? 0.45 : 1.05 * a.size;
      R.wp.x = alvo.x; R.wp.z = alvo.z; R.wp.y = chao(alvo.x, alvo.z, p.y + 0.6);
      if (!passo.reto(p, R.wp, r, h)) { rotaNoQuadro = quadro; R.pts = passo.tracar(p, alvo.x, alvo.z, r + 0.08, h, a.lugar ? 0.45 : 0); }
    }
    return R.pts ? noRumo(R, p) || alvo : alvo;
  }
  function noRumo(R, p) {
    while (R.i < R.pts.length && Math.hypot(R.pts[R.i][0] - p.x, R.pts[R.i][1] - p.z) < 0.7) R.i++;
    if (R.i >= R.pts.length) return null;
    R.wp.x = R.pts[R.i][0]; R.wp.z = R.pts[R.i][1]; R.wp.y = undefined;
    return R.wp;
  }

  /* ================= POSE ================= */
  const chaoPerto = { y: 0, f: (x, z, yr) => { const g = chao(x, z, yr); return Math.max(chaoPerto.y - 0.5, Math.min(chaoPerto.y + 0.5, g)); } };
  const chaoDaPose = (x, z, yr) => chaoPerto.f(x, z, yr);
  function cabecaPara(a, q, dt) {
    let yaw = 0;
    if (q.olharCabeca !== null) yaw = Math.max(-1.1, Math.min(1.1, anguloCurto(q.olharCabeca - a.yaw)));
    let pitch = q.pitch;
    if (a.estado === 'LATE' && agora - a.latido < 0.16) pitch += 0.25;      // o latido sacode a cabeça
    if (q.rosna) pitch += 0.04 * Math.sin(agora * 40);
    const m = Math.min(1, dt * 7), lim = 5 * dt;
    a.cabYaw += Math.max(-lim, Math.min(lim, (yaw - a.cabYaw) * m * 3));
    a.cabPitch += Math.max(-lim, Math.min(lim, (pitch - a.cabPitch) * m * 3));
    a.cabPitch = Math.max(-1, Math.min(0.6, a.cabPitch));
    a.cabeca.rotation.set(0, a.cabYaw, a.cabPitch);
  }
  function posar(a, d, q, dt) {
    const g = a.group, p = g.position, bipede = a.legs.length === 2;
    const M = marchaPara(a.passo.vel, a.perna, bipede);
    const desce = passada(a.passada, M, d, a.passo.vel, a.perna, dt, a.pz);
    chaoPerto.y = p.y;
    const media = assentar(a, a.passada, a.quadris, a.perna, dt, chaoDaPose);
    const tomb = agora < a.tomboAte ? Math.min(1, (a.tomboAte - agora) * 2.5, (agora - a.tomboAte + 1.2) * 4) : 0;
    g.rotation.set(a.px + a.tomba * Math.PI / 2 * tomb, a.yaw - Math.PI / 2, a.pz, 'YXZ');
    if (Math.abs(p.y - heightAt(p.x, p.z)) < 0.3) p.y = media;
    p.y += 0.26 * a.size * tomb - desce * (1 - tomb);
    pernasNoChao(a, a.passada, a.perna, chaoDaPose, tomb > 0);
    cabecaPara(a, q, dt);
  }

  /* ================= FERIR ================= */
  function ferir(a, dmg, hitPos, dir, causa) {
    if (!a.alive || !a.enabled) return false;
    a.hp -= dmg;
    a.feridoEm = agora;
    // o ganido sai do tiro, uma vez por ferida (no laço de fuga ele repetia a cada quadro)
    if ((a.especie === 'cachorro' || a.especie === 'lobo') && SFX && SFX.ganido) SFX.ganido(a.group.position, a.size);
    const doJogador = causa !== 'outro', P = player.pos, p = a.group.position;
    const de = doJogador ? P : { x: p.x - (dir ? dir.x : 0) * 10, z: p.z - (dir ? dir.z : 0) * 10 };
    /* quem leva tiro sabe de onde veio, de qualquer distância: o lobo vai até lá (o tempo de
       chegar a galope, com folga); o vira-lata bravo, só por perto */
    if (doJogador) { a.sabe.x = P.x; a.sabe.z = P.z; a.sabe.t = agora; a.provocadoAte = agora + (a.especie === 'lobo' ? 8 + Math.hypot(P.x - p.x, P.z - p.z) / a.E.galope * 1.6 : 10); }
    /* o carro: empurrão na direção dele e tombo de lado */
    if (causa === 'carro' && dir) {
      const k = 3.5 + Math.min(6, dmg / 12), L = Math.hypot(dir.x, dir.z) || 1;
      a.empX = dir.x / L * k; a.empZ = dir.z / L * k; a.tomboAte = agora + 1.3;
      a.tomba = (dir.x * -Math.cos(a.yaw) + dir.z * Math.sin(a.yaw)) >= 0 ? 1 : -1;
    }
    if (a.hp <= 0) {
      a.alive = false; a.deadT = 0; a.combate = false; D.soltar(a);
      /* tomba para o lado de onde a bala empurra: a direita do modelo é (-cos yaw, sen yaw) e rotation.x > 0 deita o lado de cima nela */
      if (dir) a.tomba = (dir.x * -Math.cos(a.yaw) + dir.z * Math.sin(a.yaw)) >= 0 ? 1 : -1;
      if (a.E.pontos) addScore(a.E.pontos, false);
      if (a.especie === 'cervo' || a.especie === 'lobo' || (a.especie === 'galinha' && sorte() < 0.35)) Pickups.spawn({ x: p.x, y: p.y, z: p.z }, 'meat');
      return true;
    }
    if (a.E.presa) assustar(a, de.x, de.z, a.especie === 'galinha' ? sorte(3, 5) : sorte(9, 13), agora);
    else if (a.especie === 'cachorro' && !(a.bravo && doJogador)) assustar(a, de.x, de.z, sorte(8, 12), agora, false);
    else if (!doJogador) assustar(a, de.x, de.z, sorte(4, 7), agora, false);
    return false;
  }

  /* ================= MORTE E VOLTA ================= */
  function morto(a, dt) {
    const g = a.group, p = g.position;
    a.deadT += dt; const k = Math.min(1, a.deadT / 0.45);
    if (a.deadT === dt) a.voltaEm = sorte(VOLTA_S[0], VOLTA_S[1]) * (a.lugar ? 0.7 : 1);
    g.rotation.set(a.px + a.tomba * Math.PI / 2 * k * k, a.yaw - Math.PI / 2, a.pz, 'YXZ');
    const solo = chao(p.x, p.z, p.y + 0.4);
    p.y = solo + 0.26 * a.size * k;
    for (const l of a.legs) { l.rotation.z *= 0.9; l.scale.y += (1 - l.scale.y) * 0.1; }
    if (a.deadT > 9) esconder(a, true);
    if (a.deadT > a.voltaEm) voltar(a);
  }
  /* o bicho de casa (cão, galinha) é um osso do bando: esconder é encolher o osso */
  function esconder(a, sim) {
    if (a.bando) a.group.scale.setScalar(sim ? 1e-4 : 1);
    else a.group.visible = !sim;
  }
  function voltar(a) {
    const P = player.pos;
    for (let i = 0; i < 12; i++) {
      let x, z, y;
      if (a.lugar) { x = a.casa.x; z = a.casa.z; y = a.casa.y; }
      else { const w = sorte(TAU), r = sorte(60, 420); x = Math.cos(w) * r; z = Math.sin(w) * r; if (!serve(x, z) || Math.hypot(x - CITY.x, z - CITY.z) < 100) continue; y = heightAt(x, z); }
      const longe = Math.hypot(x - P.x, z - P.z);
      _o.set(x, y + 0.8, z); _d.copy(P); _d.y += 1.62;
      if (longe < (a.lugar ? 45 : VOLTA_LONGE) || (longe < 320 && !(Structures && Structures.segBlocked && Structures.segBlocked(_o, _d)))) { if (a.lugar) return; continue; }
      a.group.position.set(x, y, z);
      reiniciar(a, true);
      return;
    }
  }
  function reiniciar(a, vivo) {
    a.alive = vivo; a.hp = a.E.vida; a.deadT = 0; a.fleeing = 0; a.biteT = 0; a.estado = 'CALMO'; a.combate = false;
    a.sabe.t = -99; a.ouviuEm = a.passoEm = a.provocadoAte = a.largaAte = a.feridoEm = a.desvioAte = a.tomboAte = -99; a.tiroVisto = lastShotInfo ? lastShotInfo.t : -99;
    a.ir = null; a.pausa = sorte(0.5, 3); a.presoN = 0; a.empX = a.empZ = 0; a.quieto = 0; a.cabYaw = a.cabPitch = 0; a.px = a.pz = 0;
    a.passo = novoPasso(); a.passo.yaw = a.yaw; a.passada = novaPassada(a.legs.length);
    a.group.rotation.set(0, a.yaw - Math.PI / 2, 0, 'YXZ');
    if (a.enabled) esconder(a, !vivo);
    matrizDe(a);
  }

  /* ================= UM QUADRO ================= */
  let quadro = 0;
  function update(dt, t) {
    // no helicóptero o bicho não alcança ninguém (js/aihelpers.js:noHelicoptero)
    const alcancavel = !player.dead && !noHelicoptero(state);
    agora = t;
    if (dt > 0) D.passo(t);
    quadro++;
    const cs = carrosAgora(), P = player.pos;
    for (const B of bandos) {                              // o bando longe do jogador dorme e não se desenha
      const perto = Math.hypot(B.x - P.x, B.z - P.z) < B.raio + PERTO_M;
      if (B.grupo.visible !== perto) B.grupo.visible = perto && bandos.ligados !== false;
      B.perto = perto;
    }
    for (let i = 0; i < todos.length; i++) {
      const a = todos[i], g = a.group;
      if (!a.enabled || (a.bando && !a.bando.perto)) continue;
      if (a.yaw !== a.passo.yaw) a.passo.yaw = a.yaw;       // quem escreveu `yaw` por fora (o reinício, o QA) manda
      if (!a.alive) { morto(a, dt); if (a.deadT < 10) matrizDe(a); continue; }
      const p = g.position;
      a.dP = Math.hypot(P.x - p.x, P.z - p.z, P.y - p.y);
      a.fleeing = Math.max(0, a.fleeing - dt); a.biteT = Math.max(0, a.biteT - dt);
      if ((a.olho -= dt) <= 0) { a.olho = 0.2; sentir(a, t, alcancavel); }
      olharCarros(a, t, cs);
      /* longe e calmo: pensa e anda de quatro em quatro quadros (ninguém vê o passo a 150 m). O bicho
         de casa é miúdo (a galinha a 20 m tem 8 px no celular) e mora no morro, onde cada consulta de
         chão e parede custa mais: de dois em dois a 20 m, de quatro em quatro a 45 m. Na praça, com
         16 deles, o JS por quadro subia 0,5 ms (perfil.js, celular) */
      const calmo = !a.combate && a.fleeing <= 0 && agora > a.tomboAte;
      const cada = !calmo ? 1 : a.dP > 150 || (a.bando && a.dP > 45) ? 4 : a.bando && a.dP > 20 ? 2 : 1;
      if (cada > 1 && (quadro + i) % cada) continue;
      const passo4 = dt * cada;
      let q;
      if (agora < a.tomboAte) { q = intencao; q.destino = null; q.vel = 0; q.olhar = null; q.olharCabeca = null; q.pitch = 0; q.acel = 0; q.rosna = false; }
      else q = decidir(a, t, passo4, alcancavel);
      const alvo = q.destino;
      if (alvo) q.destino = rumo(a, alvo, t);
      /* QUIETO (pastando, ciscando, deitado de olho): parado, sem virar e sem ninguém empurrando, o
         corpo não se mexe — passo, colisão, chão e pernas ficam como estão e só a cabeça anda. Na
         escadaria do morro eram 16 bichos refazendo tudo isso parados (perfil.js: +0,56 ms por quadro) */
      const quieto = !q.destino && q.olhar === null && a.passo.vel < 0.02 && !a.empX && !a.empZ && agora > a.tomboAte;
      a.quieto = quieto ? a.quieto + passo4 : 0;
      let d = 0;
      if (a.quieto < 0.6) { d = andarBicho(a, q, passo4); a.yaw = a.passo.yaw; } else { a.andou = 0; a.querAndar = false; }
      if (q.destino !== alvo) a.passo.chegou = false;          // chegou no nó da rota, não no ponto
      /* quis andar e não chegou mais perto do ponto (parado, ou rodando em volta dele, que é o que a
         galinha faz quando outra está em cima do ponto dela): quem decide troca o ponto (o passeio, a fuga) */
      if (!alvo || !a.querAndar) { a.semAndar = 0; a.melhorD = Infinity; }
      else {
        const dA = Math.hypot(alvo.x - p.x, alvo.z - p.z);
        if (Math.abs(alvo.x - a.alvoX) + Math.abs(alvo.z - a.alvoZ) > 1 || dA < a.melhorD - 0.15) { a.melhorD = dA; a.alvoX = alvo.x; a.alvoZ = alvo.z; a.semAndar = 0; }
        else a.semAndar += passo4;
      }
      if (a.quieto < 1.5) { posar(a, d, q, passo4); matrizDe(a); } else { cabecaPara(a, q, passo4); a.cabeca.updateMatrixWorld(true); }
      a.phase = a.passada.base;
    }
  }
  function setEnabled(enabled) {
    const on = !!enabled;
    for (const a of todos) {
      a.enabled = on;
      if (a.bando) esconder(a, !(on && a.alive));
      else a.group.visible = on && a.alive;
      matrizDe(a);
    }
    bandos.ligados = on;
    for (const B of bandos) B.grupo.visible = on && !!B.perto;
  }
  /* JOGAR DE NOVO: o game.js já repôs vida, lugar e giro dos do mato; aqui some a memória
     e o bicho de casa volta para casa */
  function recomecar() {
    for (const a of todos) {
      if (a.bando) { a.group.position.set(a.casa.x, a.casa.y, a.casa.z); reiniciar(a, true); }
      else reiniciar(a, a.alive);
    }
  }
  return { update, list, miudos, todos, bandos, setEnabled, recomecar };
}
