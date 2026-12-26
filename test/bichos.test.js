/* ================================================================
   OS BICHOS — o aceite da frente, medido no js/animals.js DE VERDADE (Node).

   "Corrija a IA, movimentação, colisão e animações dos cachorros e demais
   animais (devem reagir ao jogador e aos tiros naturalmente)" (o dono).

   ÂNCORAS. A pata é medida no VÉRTICE DESENHADO (o centro da tampa de baixo
   do cilindro da perna, pela pele: `getVertexPosition`), nunca pelo ângulo que
   a passada escreve. A colisão, contra as caixas de js/paredes.js e os
   círculos de js/obstaculos.js lidos direto da lista — não pelo `collide` que
   o bicho usa. O lado do tombo, pelo eixo do corpo no mundo. O empacar, pela
   posição no relógio de jogo.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { importar, comEstruturas, randMeio } = require('./helpers/pve-mundo');
const { mundoDosBichos } = require('./helpers/bichos-node');

const DT = 1 / 60;
let THREE, U;
before(async () => { THREE = await import('three'); U = await importar('utils.js'); });

/* um plano (ou rampa) sem ninguém: os bichos que não são do caso ficam estacionados longe */
async function noPlano({ chao = () => 0, inclina = 0, paredes = null, obst = [], estrada = null, carros = [], comboio, paradas = null } = {}) {
  const { createAnimals } = await importar('animals.js');
  const player = { pos: new THREE.Vector3(9999, 0, 9999), dead: false, crouchT: 0, health: 100, armor: 0 };
  const dano = [], lastShotInfo = { pos: new THREE.Vector3(), t: -99 };
  const S = paredes ? await comEstruturas(paredes) : { segBlocked: () => false, collide() {}, walls: [] };
  const A = createAnimals({ clamp: U.clamp, rand: randMeio, TAU: U.TAU, heightAt: chao, slopeAt: () => inclina, WATER_LEVEL: -50,
    CITY: { x: 9999, z: 9999 }, scene: new THREE.Scene(), csmMat: m => m, addScore() {}, player, playerDamage: d => dano.push(d),
    extraTargets: [], Pickups: { spawn() {} }, Structures: S, obstaclesNear: () => obst, SFX: null, state: { flying: false },
    estrada, lastShotInfo, carros, comboio, paradas });
  A.todos.forEach((a, i) => { if (a.bando) return; a.group.position.set(-6000 + i * 40, 0, -6000); a.alive = false; a.deadT = 1e9; a.voltaEm = 1e12; });
  let t = 0;
  const viver = (a, x, z, yaw = 0) => { a.alive = true; a.deadT = 0; a.hp = a.E.vida; a.group.position.set(x, chao(x, z), z); a.yaw = yaw; a.pausa = 0; return a; };
  const rodar = (s, cada) => { for (let i = 0, n = Math.round(s / DT); i < n; i++) { t += DT; A.update(DT, t); if (cada && cada(t) === false) return; } };
  return { A, player, dano, lastShotInfo, S, viver, rodar, get t() { return t; } };
}

/* O PÉ DESENHADO: em cada perna, o vértice do centro da tampa de baixo do cilindro */
function pesDe(a) {
  const malha = []; a.group.traverse(o => { if (o.isSkinnedMesh) malha.push(o); });
  const m = malha[0], si = m.geometry.attributes.skinIndex, pos = m.geometry.attributes.position, ossos = m.skeleton.bones;
  return a.legs.map(l => {
    const b = ossos.indexOf(l), x = l.position.x, z = l.position.z;
    let melhor = -1, y = Infinity;
    for (let i = 0; i < pos.count; i++) {
      if (si.getX(i) !== b) continue;
      if (Math.abs(pos.getX(i) - x) < 1e-4 && Math.abs(pos.getZ(i) - z) < 1e-4 && pos.getY(i) < y) { y = pos.getY(i); melhor = i; }
    }
    return { m, i: melhor };
  });
}
const _v = () => new THREE.Vector3();
function ondeEstao(a, pes) {
  a.group.updateMatrixWorld(true);
  return pes.map(({ m, i }) => m.getVertexPosition(i, _v()).applyMatrix4(m.matrixWorld));
}

/* a passada de um bicho que foge em linha reta, quadro a quadro: pés, giro e velocidade */
async function correrMedindo({ especie = 'cervo', chao = () => 0, inclina = 0, segundos = 11 } = {}) {
  const P = await noPlano({ chao, inclina });
  const a = P.viver(P.A.todos.find(b => b.especie === especie), 0, 0, Math.PI / 2);   // olhando para +X
  const pes = pesDe(a);
  /* o tiro atrás dele (a 40 m, para o lado de −X): foge para +X, galope e depois trote */
  P.lastShotInfo.pos.set(-40, 0, 0); P.lastShotInfo.t = 0.01;
  const quadros = [];
  P.rodar(segundos, t => {
    const w = ondeEstao(a, pes);
    quadros.push({ t, pes: w.map(p => ({ x: p.x, y: p.y, z: p.z, chao: chao(p.x, p.z) })), yaw: a.yaw, vel: a.passo.vel, x: a.group.position.x, z: a.group.position.z,
      cima: new THREE.Vector3(0, 1, 0).applyQuaternion(a.group.quaternion) });
  });
  return { a, quadros };
}
/* cada apoio de cada pé: do toque à saída (o pé desenhado a menos de 2 cm do chão) */
function apoios(quadros, n) {
  const out = [];
  for (let k = 0; k < n; k++) {
    let ini = -1;
    for (let i = 0; i < quadros.length; i++) {
      const p = quadros[i].pes[k], baixo = p.y - p.chao < 0.02;
      if (baixo && ini < 0) ini = i;
      if ((!baixo || i === quadros.length - 1) && ini >= 0) { out.push({ k, ini, fim: i - 1 }); ini = -1; }
    }
  }
  return out;
}

/* para onde a cabeça desenhada aponta: do osso da cabeça (o pescoço) ao vértice dela mais à frente no repouso
   (o focinho). Devolve o ângulo, no chão, entre isso e a direção até (x, z) */
function focinho(a) {
  const malha = []; a.group.traverse(o => { if (o.isSkinnedMesh) malha.push(o); });
  const m = malha[0] || (a.bando && a.bando.meshes[0]), si = m.geometry.attributes.skinIndex, pos = m.geometry.attributes.position, b = m.skeleton.bones.indexOf(a.cabeca);
  let melhor = -1, mx = -Infinity;
  for (let i = 0; i < pos.count; i++) if (si.getX(i) === b) { const v = m.skeleton.boneInverses[b] ? new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m.bindMatrix).applyMatrix4(m.skeleton.boneInverses[b]) : null; if (v && v.x > mx) { mx = v.x; melhor = i; } }
  return { m, i: melhor };
}
function anguloDoFocinho(a, F, x, z) {
  a.group.updateMatrixWorld(true);
  if (a.bando) a.bando.grupo.updateMatrixWorld(true);
  F.m.skeleton.update();
  const pe = F.m.getVertexPosition(F.i, _v()).applyMatrix4(F.m.matrixWorld), colo = a.cabeca.getWorldPosition(_v());
  const d = Math.atan2(pe.x - colo.x, pe.z - colo.z) - Math.atan2(x - colo.x, z - colo.z);
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
}

describe('Passada: o pé desenhado fica parado no chão', () => {
  let R;
  before(async () => { R = await correrMedindo({ especie: 'cervo' }); });

  it('a pata vai para a frente e para trás (não de lado), e o pé apoiado escorrega no máximo 5 cm', () => {
    const { quadros } = R;
    let frente = 0, lado = 0;
    for (const q of quadros) {
      if (q.vel < 1) continue;
      const fx = Math.sin(q.yaw), fz = Math.cos(q.yaw);
      for (const p of q.pes) {
        const dx = p.x - q.x, dz = p.z - q.z;
        frente = Math.max(frente, Math.abs(dx * fx + dz * fz)); lado = Math.max(lado, Math.abs(-dx * fz + dz * fx));
      }
    }
    /* o pé fica a 0,32 do centro no comprimento e a 0,14 de lado (vezes o tamanho): balançar para a frente
       leva o "frente" bem além dos 0,32; balançar de lado levaria o "lado" além dos 0,14 */
    const s = R.a.size;
    assert.ok(frente > 0.32 * s + 0.15, `a pata não vai para a frente: ${frente.toFixed(3)} m do centro (repouso ${(0.32 * s).toFixed(3)})`);
    assert.ok(lado < 0.14 * s + 0.03, `a pata balança de lado: ${lado.toFixed(3)} m do eixo (repouso ${(0.14 * s).toFixed(3)})`);
    const ap = apoios(quadros, 4).filter(x => x.fim - x.ini >= 3 && quadros[x.ini].vel > 0.5 && Math.abs(U.clamp(quadros[x.fim].yaw - quadros[x.ini].yaw, -9, 9)) < 0.05);
    const esc = ap.map(x => { const a = quadros[x.ini].pes[x.k], b = quadros[x.fim].pes[x.k]; return Math.hypot(b.x - a.x, b.z - a.z); });
    const andou = ap.map(x => Math.hypot(quadros[x.fim].x - quadros[x.ini].x, quadros[x.fim].z - quadros[x.ini].z));
    assert.ok(ap.length > 30, `poucos apoios medidos (${ap.length})`);
    const pior = Math.max(...esc), meio = esc.reduce((s2, v) => s2 + v, 0) / esc.length;
    assert.ok(pior <= 0.05, `o pé apoiado escorregou ${(pior * 100).toFixed(1)} cm (média ${(meio * 100).toFixed(1)} cm; o corpo andou até ${Math.max(...andou).toFixed(2)} m no apoio)`);
  });

  it('o galope e o trote são marchas diferentes no pé desenhado', () => {
    const { quadros } = R, ap = apoios(quadros, 4);
    const marcha = (v0, v1) => {
      const qs = quadros.map((q, i) => i).filter(i => quadros[i].vel > v0 && quadros[i].vel < v1);
      if (qs.length < 40) return null;
      const baixo = (i, k) => quadros[i].pes[k].y - quadros[i].pes[k].chao < 0.02;
      let diag = 0, tras = 0, noChao = 0;
      for (const i of qs) { diag += baixo(i, 0) === baixo(i, 3); tras += baixo(i, 2) === baixo(i, 3); for (let k = 0; k < 4; k++) noChao += baixo(i, k); }
      return { diag: diag / qs.length, tras: tras / qs.length, apoio: noChao / qs.length / 4, n: qs.length };
    };
    const galope = marcha(5.2, 99), trote = marcha(1.9, 3.3);
    assert.ok(ap.length && galope && trote, `faltou marcha: galope ${JSON.stringify(galope)}, trote ${JSON.stringify(trote)}`);
    // trote: as diagonais juntas. Galope: as de trás quase juntas, menos tempo de pé no chão
    assert.ok(trote.diag > 0.85, `no trote a diagonal não anda junta (${trote.diag.toFixed(2)})`);
    assert.ok(galope.diag < 0.7, `no galope a diagonal anda junta como no trote (${galope.diag.toFixed(2)})`);
    assert.ok(galope.tras > trote.tras + 0.2, `no galope as de trás não vão juntas (${galope.tras.toFixed(2)} contra ${trote.tras.toFixed(2)} no trote)`);
    assert.ok(galope.apoio < trote.apoio - 0.08, `o galope fica tanto no chão quanto o trote (${galope.apoio.toFixed(2)} contra ${trote.apoio.toFixed(2)})`);
  });

  it('na ladeira o corpo acompanha o chão e as patas de apoio pisam nele', async () => {
    const inc = 0.45, rampa = x => inc * x;                         // 24°, subindo para +X
    const L = await correrMedindo({ especie: 'cervo', chao: (x) => rampa(x), inclina: inc, segundos: 7 });
    let fora = 0, enterrado = 0, n = 0, nariz = [];
    for (const q of L.quadros) {
      if (q.t < 1) continue;
      const d = q.pes.map(p => p.y - p.chao).sort((a, b) => a - b);
      n++; if (d[1] > 0.05) fora++; if (d[0] < -0.05) enterrado++;
      nariz.push(q.cima);
    }
    // o "para cima" do corpo inclina para trás (−X) na subida: o nariz sobe junto com o chão
    const m = nariz.slice(30).reduce((s2, c) => s2 + Math.atan2(-c.x, c.y), 0) / (nariz.length - 30);
    assert.ok(fora / n < 0.03, `duas patas no chão: só em ${(100 - 100 * fora / n).toFixed(1)} % dos quadros`);
    assert.ok(enterrado / n < 0.03, `pata enterrada mais de 5 cm em ${(100 * enterrado / n).toFixed(1)} % dos quadros`);
    assert.ok(Math.abs(m - Math.atan(inc)) < 0.12, `o corpo não acompanha a ladeira: ${m.toFixed(2)} rad contra ${Math.atan(inc).toFixed(2)} do chão`);
  });

  it('morto, deita de lado para onde a bala empurrou, sem afundar no chão', async () => {
    const P = await noPlano();
    const a = P.viver(P.A.todos.find(b => b.especie === 'cervo'), 0, 0, 0);
    P.player.pos.set(30, 0, 30);
    P.rodar(0.3);
    a.damage(999, a.group.position, new THREE.Vector3(1, 0, 0), false);
    P.rodar(1.2);
    a.group.updateMatrixWorld(true);
    const cima = new THREE.Vector3(0, 1, 0).applyQuaternion(a.group.quaternion);
    const malha = []; a.group.traverse(o => { if (o.isSkinnedMesh) malha.push(o); });
    let baixo = Infinity; const v = _v(), pos = malha[0].geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) { malha[0].getVertexPosition(i, v).applyMatrix4(malha[0].matrixWorld); baixo = Math.min(baixo, v.y); }
    assert.ok(Math.abs(cima.y) < 0.15, `o morto não deitou: o "para cima" do corpo tem ${cima.y.toFixed(2)} de vertical`);
    assert.ok(cima.x > 0.85, `deitou para o lado errado: o tiro empurrava para +X e o corpo deitou para (${cima.x.toFixed(2)}, ${cima.z.toFixed(2)})`);
    assert.ok(baixo > -0.06, `o morto afundou ${(-baixo * 100).toFixed(1)} cm no chão`);
  });
});

describe('Reação: ao jogador e ao tiro', () => {
  it('tiro a 55 m espanta o cervo; a 70 m ele nem levanta a cabeça', async () => {
    const out = {};
    for (const d of [55, 70]) {
      const P = await noPlano();
      const a = P.viver(P.A.todos.find(b => b.especie === 'cervo'), 0, 0, 0);
      P.rodar(0.5);
      P.lastShotInfo.pos.set(d, 0, 0); P.lastShotInfo.t = P.t;
      P.rodar(5);
      out[d] = { fugiu: a.estado === 'FOGE' || a.fleeing > 0, longe: Math.hypot(a.group.position.x - d, a.group.position.z) - d };
    }
    assert.ok(out[55].longe > 15, `a 55 m o cervo não fugiu do tiro (afastou ${out[55].longe.toFixed(1)} m)`);
    assert.ok(!out[70].fugiu && Math.abs(out[70].longe) < 6, `a 70 m o cervo fugiu (${JSON.stringify(out[70])})`);
  });

  it('lobo baleado a 100 m vem atrás de quem atirou; ferido demais, foge', async () => {
    const out = {};
    for (const dano of [20, 52]) {
      const P = await noPlano();
      const a = P.viver(P.A.todos.find(b => b.especie === 'lobo'), 100, 0, Math.PI / 2);    // de costas para o jogador
      P.player.pos.set(0, 0, 0);
      P.rodar(0.5);
      a.damage(dano, a.group.position, new THREE.Vector3(1, 0, 0), false);
      let perto = Infinity;
      P.rodar(30, () => { perto = Math.min(perto, Math.hypot(a.group.position.x, a.group.position.z)); });
      out[dano] = { perto, fim: Math.hypot(a.group.position.x, a.group.position.z), mordidas: P.dano.length };
    }
    /* 100 m a galope (5,6 m/s) são 18 s: em 30 s ele chegou e mordeu */
    assert.ok(out[20].perto < 3 && out[20].mordidas > 0, `o lobo baleado a 100 m não veio: chegou a ${out[20].perto.toFixed(1)} m, ${out[20].mordidas} mordidas`);
    assert.ok(out[52].fim > 115, `o lobo com 18 de vida não fugiu: terminou a ${out[52].fim.toFixed(1)} m`);
  });

  it('a matilha cerca: os lobos se espalham em volta, e no máximo dois entram de cada vez', async () => {
    const P = await noPlano();
    const L = P.A.todos.filter(b => b.especie === 'lobo').slice(0, 4).map((a, i) => P.viver(a, 14 + i * 1.2, i * 1.5, -Math.PI / 2));
    P.player.pos.set(0, 0, 0);
    P.rodar(0.3);
    for (const a of L) a.damage(1, a.group.position, new THREE.Vector3(1, 0, 0), false);       // todos sabem onde ele está
    let pior = 0, juntos = 0, n = 0;
    P.rodar(16, t => {
      const d = L.map(a => Math.hypot(a.group.position.x, a.group.position.z));
      juntos = Math.max(juntos, d.filter(x => x < 3).length);
      if (t < 5) return;
      const ang = L.map(a => Math.atan2(a.group.position.x, a.group.position.z)).sort((x, y) => x - y);
      let gap = 0; for (let i = 0; i < ang.length; i++) gap = Math.max(gap, ((ang[(i + 1) % ang.length] - ang[i]) + 2 * Math.PI) % (2 * Math.PI) || 2 * Math.PI);
      pior += gap; n++;
    });
    const vao = pior / n;
    /* em fila (todos do mesmo lado) o maior vão entre dois vizinhos passa de 300°; espalhados, fica perto de 90° */
    assert.ok(vao < 3.2, `a matilha não cerca: o maior vão em volta do jogador é ${(vao * 180 / Math.PI).toFixed(0)}° em média`);
    assert.ok(juntos <= 2, `${juntos} lobos a menos de 3 m ao mesmo tempo (o diretor dá vaga a dois)`);
    assert.ok(P.dano.length > 0, 'nenhum lobo mordeu: o cerco não exercita o ataque');
  });

  it('só caça quem viu ou ouviu: atrás do muro e calado, o lobo não vem; com um tiro, contorna e procura', async () => {
    /* muro de 12 m entre os dois. A visada é a do teste: o segmento lobo→jogador cruza a caixa do muro no chão? */
    const M = { x0: 7, x1: 7.4, y0: -1, y1: 3, z0: -6, z1: 6 };
    const cruza = (x, z) => { const t = (M.x1 - x) / (0 - x); if (!(t > 0 && t < 1)) return false; const zz = z + (0 - z) * t; return zz > M.z0 && zz < M.z1; };
    const out = {};
    for (const [nome, paredes, tiro] of [['muro', [M], false], ['muro e tiro', [M], true], ['aberto', [], false]]) {
      const P = await noPlano({ paredes });
      const a = P.viver(P.A.todos.find(b => b.especie === 'lobo'), 14, 0, -Math.PI / 2);   // olhando para ele
      P.player.pos.set(0, 0, 0);
      const r = { passou: Infinity, viuEm: Infinity, mordeuEm: Infinity, vemSemVer: 0 };
      P.rodar(0.5);
      if (tiro) { P.lastShotInfo.pos.set(0, 1.5, 0); P.lastShotInfo.t = P.t; }
      let d0 = Math.hypot(a.group.position.x, a.group.position.z), t0 = P.t, semVer = true;
      P.rodar(20, t => {
        const p = a.group.position, d = Math.hypot(p.x, p.z);
        if (p.x < 6 && r.passou === Infinity) r.passou = +t.toFixed(2);
        const ve = !paredes.length || !cruza(p.x, p.z);
        if (ve && r.viuEm === Infinity) r.viuEm = +t.toFixed(2);
        semVer = semVer && !ve;
        if (P.dano.length && r.mordeuEm === Infinity) r.mordeuEm = +t.toFixed(2);
        if (t - t0 >= 0.5) { if (semVer) r.vemSemVer = Math.max(r.vemSemVer, +((d0 - d) / (t - t0)).toFixed(2)); d0 = d; t0 = t; semVer = true; }
      });
      out[nome] = r;
    }
    assert.ok(out.aberto.mordeuEm < 20, `controle: em campo aberto o lobo não mordeu (${JSON.stringify(out.aberto)})`);
    /* com o tiro ele fareja até lá (contornando o muro em ~7 s); sem farejar, só dava a volta passeando, depois de 12 s */
    assert.ok(out['muro e tiro'].passou < 12, `com o tiro a 14 m ele não contornou o muro para procurar (${JSON.stringify(out['muro e tiro'])})`);
    /* sem ver nem ouvir, ele passeia (1,5 m/s): vir correndo atrás do muro é saber onde o jogador está */
    const m = out.muro;
    assert.ok(m.vemSemVer <= 2, `atrás do muro, sem ver, o lobo veio a ${m.vemSemVer} m/s na direção do jogador (${JSON.stringify(m)})`);
    assert.ok(m.mordeuEm === Infinity || m.mordeuEm > m.viuEm + 0.5, `mordeu sem ter visto: ${JSON.stringify(m)}`);
  });
});

describe('Parede: o desenho do bicho não entra nela', () => {
  it('o lobo que caça quem está atrás da parede não enfia nela a cabeça nem a garupa (vértice desenhado)', async () => {
    /* parede fina (20 cm) e comprida; o jogador colado do outro lado. O lobo levou tiro (sabe onde ele
       está), vai, rosna, dá o bote — de frente e de lado para a parede, com a cabeça virada para ele */
    const W = { x0: 3, x1: 3.2, y0: -1, y1: 3, z0: -40, z1: 40 };
    const P = await noPlano({ paredes: [W] });
    const a = P.viver(P.A.todos.find(b => b.especie === 'lobo'), 0, 0, Math.PI / 2);
    P.player.pos.set(4.5, 0, 0);
    const malha = []; a.group.traverse(o => { if (o.isSkinnedMesh) malha.push(o); });
    const m = malha[0], pos = m.geometry.attributes.position, v = _v();
    let pior = 0, perto = Infinity;
    for (const lado of [0, 1.2, -1.2]) {
      a.group.position.set(0, 0, lado); a.hp = a.E.vida;
      a.damage(1, a.group.position, new THREE.Vector3(1, 0, 0), false);
      P.rodar(5, () => {
        a.group.updateMatrixWorld(true);
        perto = Math.min(perto, W.x0 - a.group.position.x);
        for (let i = 0; i < pos.count; i += 3) {
          m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
          if (v.y > W.y0 && v.y < W.y1 && v.z > W.z0 && v.z < W.z1) pior = Math.max(pior, v.x - W.x0);
        }
      });
    }
    assert.ok(perto < 0.6, `cenário: o lobo não chegou na parede (ficou a ${perto.toFixed(2)} m)`);
    assert.ok(pior < 0.02, `o desenho do lobo entrou ${(pior * 100).toFixed(1)} cm na parede`);
  });
});

describe('Olhar e voltar', () => {
  it('o cervo em alerta vira a cabeça desenhada para quem aparece', async () => {
    const P = await noPlano();
    const a = P.viver(P.A.todos.find(b => b.especie === 'cervo'), 0, 0, 0);       // olhando para +Z
    const F = focinho(a);
    P.rodar(1);
    const antes = anguloDoFocinho(a, F, 25, 0);
    P.player.pos.set(25, 0, 0);                                                     // de lado, a 25 m: vê, não foge
    P.rodar(2.5);
    const depois = anguloDoFocinho(a, F, 25, 0);
    assert.ok(antes > 1.2, `cenário: antes de ele aparecer o focinho já apontava para lá (${antes.toFixed(2)} rad)`);
    assert.ok(depois < 0.3, `o cervo não olhou: o focinho aponta a ${depois.toFixed(2)} rad do jogador`);
    assert.ok(Math.hypot(a.group.position.x, a.group.position.z) < 3, 'cenário: ele fugiu em vez de encarar');
  });

  it('o vira-lata late de longe, olhando para quem chega, e não deixa chegar perto', async () => {
    const P = await noPlano({ paradas: [{ tipo: 'posto', x: 0, z: 0, y: 0, hx: 10, hz: 10 }] });
    const c = P.A.miudos.find(b => b.especie === 'cachorro');
    assert.ok(c, 'cenário: a parada não ganhou cachorro');
    c.bravo = false;
    const F = focinho(c), p = c.group.position, x0 = p.x + 15, z0 = p.z;
    P.player.pos.set(x0, 0, z0);
    P.rodar(1);
    let perto = Infinity, olhou = 0, n = 0;
    /* o jogador anda até onde o cão estava, a 1,3 m/s */
    const alvo = { x: p.x, z: p.z };
    P.rodar(11, () => {
      const P2 = P.player.pos, dx = alvo.x - P2.x, dz = alvo.z - P2.z, d = Math.hypot(dx, dz);
      if (d > 0.5) { P2.x += dx / d * 1.3 * DT; P2.z += dz / d * 1.3 * DT; }
      const e = Math.hypot(P2.x - c.group.position.x, P2.z - c.group.position.z);
      perto = Math.min(perto, e);
      if (e < 12) { n++; if (anguloDoFocinho(c, F, P2.x, P2.z) < 0.45) olhou++; }
    });
    assert.ok(perto > 2.5, `o vira-lata deixou chegar a ${perto.toFixed(2)} m`);
    assert.ok(olhou / n > 0.7, `o vira-lata olhou para quem chegava em só ${(100 * olhou / n).toFixed(0)} % dos quadros a menos de 12 m`);
  });

  it('o morto volta longe e fora da vista: no plano sem nada que tape, a mais de 320 m', async () => {
    const P = await noPlano();
    const a = P.viver(P.A.todos.find(b => b.especie === 'cervo'), 40, 0, 0);
    P.player.pos.set(0, 0, 0);
    P.rodar(0.2);
    a.damage(999, a.group.position, new THREE.Vector3(1, 0, 0), false);
    let voltou = null;
    P.rodar(130, t => { if (a.alive) { voltou = { t, d: Math.hypot(a.group.position.x, a.group.position.z) }; return false; } });
    assert.ok(voltou, 'não voltou em 130 s');
    assert.ok(voltou.d > 320, `voltou a ${voltou.d.toFixed(0)} m de quem está no plano aberto`);
    assert.ok(voltou.t > 60, `voltou cedo, aos ${voltou.t.toFixed(0)} s`);
  });
});

describe('Carro: sai da frente, e o atropelado toma empurrão e tombo', () => {
  const estrada = { PISTA: { MEIA: 3.5 }, em: (x, z) => ({ d: Math.abs(z) }), dentro: (x, z, f = 0) => Math.abs(z) < 3.5 + f };
  it('cervo na pista sai dela antes de o carro chegar', async () => {
    const carro = { group: { position: new THREE.Vector3(-50, 0, 0.5) }, chassisBody: { velocity: { x: 15, y: 0, z: 0 } } };
    const P = await noPlano({ estrada, carros: [carro] });
    const a = P.viver(P.A.todos.find(b => b.especie === 'cervo'), 0, 0.8, 0);
    let perto = Infinity;
    P.rodar(5, () => { carro.group.position.x += 15 * DT; perto = Math.min(perto, Math.hypot(carro.group.position.x - a.group.position.x, carro.group.position.z - a.group.position.z)); });
    assert.ok(perto > 3, `o carro passou a ${perto.toFixed(2)} m do cervo`);
  });
  /* os caminhões do comboio (js/eventos.js) não estão em Car.vehicles: são corpos da frota do
     evento, e passavam por cima do bicho parado na pista. A frota aqui é a do jogo (criarFrota):
     a velocidade é a que ela põe no corpo, não uma escrita pelo teste */
  it('cervo na pista sai dela antes de o caminhão do comboio chegar', async () => {
    const { criarFrota } = await importar('eventosdesenho.js'), CANNON = await import('cannon-es');
    const F = criarFrota({ CANNON, world: new CANNON.World(), Veiculos: { acrescentar: () => ({}), retirar() {} } });
    const novo = (x, on) => ({ on, position: new THREE.Vector3(x, 0, 0.5), quaternion: new THREE.Quaternion(), item: null });
    const cena = { carros: [novo(-50, true), novo(3, false)] };       // o segundo ainda não entrou: está desligado em cima do cervo
    cena.carros.forEach((c, i) => { c.item = F.por(i, c, () => {}); });
    const P = await noPlano({ estrada, comboio: () => cena.carros });
    const a = P.viver(P.A.todos.find(b => b.especie === 'cervo'), 0, 0.8, 0), c = cena.carros[0];
    let perto = Infinity, saiu = 0;
    P.rodar(5, t => {
      c.position.x += 11 * DT; F.seguir(cena, DT);
      const d = Math.hypot(c.position.x - a.group.position.x, c.position.z - a.group.position.z);
      perto = Math.min(perto, d); if (!saiu && Math.abs(a.group.position.z) > 1.6) saiu = t;
    });
    assert.ok(perto > 3, `o caminhão passou a ${perto.toFixed(2)} m do cervo`);
    assert.ok(saiu > 0.3, `saiu aos ${saiu.toFixed(2)} s: quem ainda não entrou na pista não espanta ninguém`);
  });
  it('damage(…, "carro"): empurra na direção do carro, tomba de lado e levanta', async () => {
    const P = await noPlano();
    const a = P.viver(P.A.todos.find(b => b.especie === 'lobo'), 0, 0, 0);
    P.player.pos.set(60, 0, 60);
    P.rodar(0.2);
    a.damage(20, a.group.position, new THREE.Vector3(1, 0, 0), false, 'carro');
    let deitou = 1;
    P.rodar(1, () => { deitou = Math.min(deitou, new THREE.Vector3(0, 1, 0).applyQuaternion(a.group.quaternion).y); });
    const x = a.group.position.x;
    P.rodar(2.5);
    const depois = new THREE.Vector3(0, 1, 0).applyQuaternion(a.group.quaternion).y;
    assert.ok(x > 1, `o empurrão do carro levou o lobo só ${x.toFixed(2)} m`);
    assert.ok(deitou < 0.4, `o atropelado não tombou (vertical mínima ${deitou.toFixed(2)})`);
    assert.ok(a.alive && depois > 0.9, `não levantou: vivo ${a.alive}, vertical ${depois.toFixed(2)}`);
  });
});

describe('No mapa de verdade: 3 minutos, 5 sementes', () => {
  const SEMENTES = [424242, 1, 7, 99, 555];
  const R = {};
  before(async () => {
    for (const semente of SEMENTES) {
      const M = await mundoDosBichos(semente), A = M.A, W = M.t.WATER_LEVEL;
      const solidas = M.paredes.filter(b => !b.noCollide);
      const perto = new Map();
      const naCaixa = (x, y, z) => { const k = Math.floor(x / 8) * 4096 + Math.floor(z / 8); for (const b of perto.get(k) || []) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y > b.y0 && y < b.y1) return b; return null; };
      for (const b of solidas) for (let i = Math.floor(b.x0 / 8); i <= Math.floor(b.x1 / 8); i++) for (let j = Math.floor(b.z0 / 8); j <= Math.floor(b.z1 / 8); j++) { const k = i * 4096 + j; if (!perto.has(k)) perto.set(k, []); perto.get(k).push(b); }
      const r = { semente, agua: 0, parede: [], pedra: 0, junto: 0, empacou: [], quadros: 0, miudos: A.miudos.length, caes: A.miudos.filter(a => a.especie === 'cachorro').length,
        galinhas: A.miudos.filter(a => a.especie === 'galinha').length, giro: 0, galinhaNaRota: 0, galinhaQ: 0 };
      const hist = A.todos.map(() => []);
      const { nos, arestas } = M.morro.caminhos;
      const naRota = (x, y, z) => arestas.some(([i, j]) => { const P = nos[i], Q = nos[j]; if (Math.min(P.y, Q.y) > y + 1.5 || Math.max(P.y, Q.y) < y - 1.5) return false; const dx = Q.x - P.x, dz = Q.z - P.z, L2 = dx * dx + dz * dz, k = L2 ? Math.max(0, Math.min(1, ((x - P.x) * dx + (z - P.z) * dz) / L2)) : 0; return Math.hypot(P.x + dx * k - x, P.z + dz * k - z) < 1; });
      /* o jogador: metade do tempo no meio do mapa, metade no morro (os bichos de lá dormem sem ele) */
      const ant = A.todos.map(a => a.yaw);
      for (let k = 0, N = 180 * 60; k < N; k++) {
        if (k === 0) M.player.pos.set(0, M.t.heightAt(0, 0), 0);
        if (k === N / 2) M.player.pos.set(M.morro.lugar.x, M.groundAt(M.morro.lugar.x, M.morro.lugar.z, 999), M.morro.lugar.z);
        A.update(DT, k * DT);
        A.todos.forEach((a, i) => {
          if (!a.alive || !a.enabled || (a.bando && !a.bando.perto)) { hist[i].length = 0; return; }
          const p = a.group.position, s = a.size;
          r.quadros++;
          /* o giro em janelas de 4 quadros: longe do jogador o bicho pensa de 4 em 4 (com o passo de
             4 quadros), e o quadro sozinho mostraria o giro de 4 num só */
          if (k % 4 === 0) { let g = a.yaw - ant[i]; g = Math.atan2(Math.sin(g), Math.cos(g)); ant[i] = a.yaw; if (hist[i].length > 8) r.giro = Math.max(r.giro, Math.abs(g) / (4 * DT)); }
          if (p.y < W - 0.3) r.agua++;
          const meio = a.especie === 'galinha' ? 0.27 : 0.62 * s;
          const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
          for (const [nome, k2, h] of [['corpo', 0, meio], ['cabeça', 0.48, 0.85], ['garupa', -0.45, 0.62]]) {
            const b = naCaixa(p.x + fx * k2 * s, p.y + (k2 ? h * s : h), p.z + fz * k2 * s);
            if (b && a.especie !== 'galinha') r.parede.push(`${a.especie} ${nome} em ${b.origem || '?'} (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
            if (b && a.especie === 'galinha' && k2 === 0) r.parede.push(`galinha em ${b.origem || '?'} (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
          }
          for (const o of M.t.obstaclesNear(p.x, p.z)) if (o.corpo !== false && o.y1 === undefined && Math.hypot(o.x - p.x, o.z - p.z) < o.r * 0.85) r.pedra++;
          for (let j = i + 1; j < A.todos.length; j++) {
            const b = A.todos[j]; if (!b.alive || !b.enabled || (b.bando && !b.bando.perto)) continue;
            const q = b.group.position, rr = 0.5 * (a.E.raio * (a.especie === 'galinha' ? 1 : s) + b.E.raio * (b.especie === 'galinha' ? 1 : b.size));
            if (Math.hypot(q.x - p.x, q.z - p.z) < rr && Math.abs(q.y - p.y) < 1) r.junto++;
          }
          if (a.especie === 'galinha' && a.bando === A.bandos[0]) { r.galinhaQ++; if (naRota(p.x, p.y, p.z)) r.galinhaNaRota++; }
          /* empacou: quis andar os últimos 8 s inteiros e saiu menos de 0,5 m do lugar */
          const h = hist[i]; h.push(a.querAndar ? p.x : NaN, p.z);
          if (h.length > 2 * 8 * 60) h.splice(0, 2);
          if (h.length === 2 * 8 * 60 && k % 30 === 0) {
            let quis = true; for (let n = 0; n < h.length; n += 2) if (h[n] !== h[n]) { quis = false; break; }
            if (quis && Math.hypot(h[0] - p.x, h[1] - p.z) < 0.5) { r.empacou.push(`${a.especie} ${a.estado} em (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`); h.length = 0; }
          }
        });
      }
      R[semente] = r;
    }
  });
  it('ninguém empaca: 0 bichos querendo andar parados por mais de 8 s', () => {
    const maus = SEMENTES.flatMap(s => R[s].empacou.map(e => `${s}: ${e}`));
    assert.deepEqual(maus, [], maus.slice(0, 12).join('\n'));
  });
  it('nem parede, nem pedra, nem água funda, nem outro bicho', () => {
    for (const s of SEMENTES) {
      const r = R[s];
      assert.deepEqual(r.parede.slice(0, 8), [], `semente ${s}: dentro de parede em ${r.parede.length} de ${r.quadros} quadros-bicho`);
      assert.equal(r.agua, 0, `semente ${s}: ${r.agua} quadros-bicho com o pé 30 cm debaixo d'água`);
      assert.equal(r.pedra, 0, `semente ${s}: ${r.pedra} quadros-bicho dentro de tronco ou pedra`);
      assert.ok(r.junto / r.quadros < 0.002, `semente ${s}: um bicho dentro do outro em ${r.junto} de ${r.quadros} quadros-bicho`);
    }
  });
  it('vira no máximo 6 rad/s', () => {
    for (const s of SEMENTES) assert.ok(R[s].giro <= 6.05, `semente ${s}: virou ${R[s].giro.toFixed(2)} rad/s`);
  });
  it('vira-latas e galinhas no morro e nas paradas; a galinha do morro fica fora da rota da tropa', () => {
    for (const s of SEMENTES) {
      const r = R[s];
      assert.ok(r.caes >= 6 && r.galinhas >= 10, `semente ${s}: ${r.caes} cães e ${r.galinhas} galinhas`);
      assert.ok(r.galinhaQ > 0 && r.galinhaNaRota / r.galinhaQ < 0.03, `semente ${s}: galinha do morro na rota da tropa em ${r.galinhaNaRota} de ${r.galinhaQ} quadros`);
    }
  });
});
