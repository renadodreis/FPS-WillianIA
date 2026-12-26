/* ================================================================
   O DESCARTE ANTES DAS ESFERAS NÃO MUDA A MIRA (js/aimassist.js), em Node.

   A assistência do toque e a cruz vermelha pediam `hitSpheres()` de todo inimigo vivo do
   mapa, a cada quadro: com os 42 do morro, 0,13 a 0,16 ms. Agora quem está longe da linha
   sai antes, pela posição do grupo.

   A MEDIDA. As duas contas lado a lado, quadro a quadro, com o mesmo alvo dito de dois
   modos: com o lugar dele, e sem (um alvo que não diz onde está nunca é descartado, que é
   a conta inteira). Toda saída tem de sair igual, bit a bit. Os alvos são os do jogo, nas
   poses deles; a mira passa por dentro, rente e longe, no chão, em laje e no ar.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { criarPalco } = require('./helpers/inimigo-node');
const { importar } = require('./helpers/pve-mundo');
const { morroReal, noMorro } = require('./helpers/morro-node');

const GRAU = Math.PI / 180, POSES = 24000;
const sorteio = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

describe('o descarte da mira', () => {
  let T, P, A, U, R;
  const ent = (a, b) => a + R() * (b - a), um = l => l[Math.floor(R() * l.length)];
  before(async () => { P = await criarPalco(); T = P.THREE; A = await importar('aimassist.js'); U = await importar('utils.js'); });

  /* cada bicho: { nome, t: o alvo como o jogo o entrega, mexe(): outra pose, em outro lugar } */
  async function bichos() {
    const nada = () => {}, mudo = new Proxy({}, { get: () => nada }), chao = (x, z) => 0.8 * Math.sin(x * 0.12) + 0.6 * Math.sin(z * 0.15), out = [];
    const player = { pos: new T.Vector3(), vel: new T.Vector3(), dead: false }, state = { gameTime: 0 }, S = { segBlocked: () => false, rayHit: () => Infinity, collide: nada, walls: [], FORT_POS: { x: 0, z: 0 }, castle: null };
    const comum = { clamp: U.clamp, damp: U.damp, lerp: U.lerp, rand: (a = 1, b) => (b === undefined ? a : (a + b) / 2), TAU: U.TAU, _v1: U._v1, _v2: U._v2, heightAt: () => 0, groundAt: () => 0, slopeAt: () => 0, biomeAt: () => -1, WATER_LEVEL: -50, CITY: { x: 9999, z: 9999 },
      SFX: mudo, FX: mudo, scene: P.scene, csmMat: m => m, addScore: nada, addKillFeed: nada, showBanner: nada, player, playerDamage: nada, addTrauma: nada, Bosses: [], Pickups: mudo, MFlags: {}, setTimeScale: nada, Structures: S, state, extraTargets: [], obstaclesNear: () => [], ui: null, Chars: null };
    const corpo = (nome, especie, escala, classe = 0) => {
      const c = P.por(especie, { classe, escala, chao }), g = c.group; let v = 0, rumo = 0;
      out.push({ nome, t: { alive: true, combate: true, group: g, corpo: c, hitSpheres: () => c.esferas() }, mexe() {
        if (R() < 0.3) { v = ent(0, 6); rumo = ent(0, 7); Object.assign(c.pose, { mira: R() < 0.5 ? 1 : 0, alto: ent(-1.2, 1.2), cabeca: ent(-1, 1), golpe: R() < 0.5 ? R() : -1, aviso: R() }); }
        for (let i = 0; i < 3; i++) { g.rotation.y += ent(-0.1, 0.1); g.position.x += Math.sin(rumo) * v / 60; g.position.z += Math.cos(rumo) * v / 60; c.visto = R() < 0.6; c.perto = R() < 0.8; c.quadro(1 / 60); }
      } });
    };
    corpo('soldado', 'soldado', 1.5 / 1.8, P.CLASSE.SOLDADO); corpo('soldado', 'soldado', 1.5 / 1.8, P.CLASSE.SOLDADO); corpo('chefe do morro', 'soldado', 1.04, P.CLASSE.CHEFE); corpo('pesado', 'robo', 1.16); corpo('esqueleto', 'esqueleto', 1); corpo('zumbi', 'zumbi', 1);
    const G = (await importar('golem.js')).criarGolem({ THREE: T, scene: P.scene, heightAt: chao });
    out.push({ nome: 'golem', t: { alive: true, combate: true, group: G.group, hitSpheres: G.hitSpheres }, mexe() { if (R() < 0.1) G.bater(); const caso = um([{}, { orbeEm: 0.2, alto: ent(-1, 1), rumo: ent(-3, 3) }, { murroEm: 0.3, rumo: ent(-3, 3) }]); for (let i = 0; i < 4; i++) G.passo(1 / 30, caso); } });
    const boss = (await importar('boss.js')).createBoss(comum), alien = (await importar('alien.js')).createAlien(comum), bicho = (await importar('animals.js')).createAnimals({ ...comum, rand: (a = 1, b) => (b === undefined ? R() * a : ent(a, b)) }).list;
    for (const [nome, t] of [['Colosso', boss], ['Visitante', alien]]) { t.group.visible = true; out.push({ nome, t, mexe() { t.state.yaw = ent(0, 7); } }); }
    for (const [nome, t] of [['lobo', bicho.find(a => a.predator)], ['cervo', bicho.find(a => !a.predator)]]) { t.group.visible = true; out.push({ nome, t, mexe() { t.yaw = ent(0, 7); } }); }
    /* o jogador remoto de br-game.js: cabeça, tronco e pernas, que descem e avançam agachado */
    const g = new T.Group(), esf = [0.28, 0.42, 0.34].map((r, i) => ({ c: new T.Vector3(), r, part: i ? 'body' : 'head' })); P.scene.add(g); let crouch = 0, yaw = 0;
    out.push({ nome: 'jogador', t: { alive: true, combate: true, ship: false, group: g, hitSpheres() { const f = 0.35 * crouch, p = g.position; esf[0].c.set(p.x - Math.sin(yaw) * f, p.y + 1.6 - 0.55 * crouch, p.z - Math.cos(yaw) * f); esf[1].c.set(p.x - Math.sin(yaw) * f / 2, p.y + 1.1 - 0.4 * crouch, p.z - Math.cos(yaw) * f / 2); esf[2].c.set(p.x, p.y + 0.42 - 0.17 * crouch, p.z); return esf; } }, mexe() { crouch = R(); yaw = ent(0, 7); } });
    const disco = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 0.16), new T.MeshBasicMaterial()); P.scene.add(disco);
    out.push({ nome: 'disco do campo de tiro', t: { alive: true, enabled: true, mesh: disco, hitSpheres: () => [{ c: disco.position, r: 0.62, part: 'body' }] }, mexe: nada });
    return out;
  }

  it(`em ${POSES} poses a assistência e a cruz vermelha saem iguais à conta que pergunta a todos`, async t => {
    R = sorteio(20261225); const lista = await bichos(), conta = { com: 0, sem: 0 }, visto = {}, medida = {};
    for (const b of lista) { b.cego = false; visto[b.nome] = { mirado: 0, vermelha: 0, longe: 0 }; medida[b.nome] = { lado: 0, corpo: 0 }; }
    /* os dois modos de dizer o mesmo alvo; `de` é quem ele é */
    const com = lista.map(b => ({ alive: true, get enabled() { return b.t.enabled; }, combate: true, group: b.t.group, mesh: b.t.mesh, de: b, hitSpheres() { conta.com++; return b.t.hitSpheres(); } }));
    const sem = lista.map(b => ({ alive: true, get enabled() { return b.t.enabled; }, combate: true, group: { visible: true, parent: P.scene }, de: b, hitSpheres() { conta.sem++; return b.t.hitSpheres(); } }));
    const deps = { root: P.scene, heightAt: () => -99, los: (e, c, r, alvo) => !alvo.de.cego, grama: (e, c, r) => (c.x * 7.3 + c.z * 3.1) % 1 > 0.85 };
    const lados = [com, sem].map(l => ({ lista: l, ima: A.createAimAssist(deps), cruz: A.createReticula(deps) }));
    const olho = { x: 0, y: 0, z: 0 }, d = new T.Vector3(), e = new T.Euler(0, 0, 0, 'YXZ'), q = new T.Quaternion(), saida = [{}, {}], erros = [];
    for (let i = 0; i < POSES; i++) {
      const b = lista[i % lista.length]; Object.assign(olho, { x: ent(-60, 60), y: ent(0, 40), z: ent(-60, 60) });
      for (const o of lista) {                       // o alvo da vez, de colado a 140 m, e os outros espalhados
        const D = o === b ? um([ent(0.6, 8), ent(8, 60), ent(8, 60), ent(60, 140)]) : ent(1, 110), az = ent(0, 7), alto = um([0, 0, ent(-25, 25), ent(0, 40)]), p = (o.t.group || o.t.mesh).position;
        if (o === b || i % 3 === 0) p.set(olho.x + Math.sin(az) * D, olho.y - 1.6 + Math.max(-D, Math.min(D, alto)), olho.z + Math.cos(az) * D);
        if (o === b) o.mexe(); o.cego = R() < 0.15; if ('enabled' in o.t) o.t.enabled = R() < 0.97;
      }
      const p = (b.t.group || b.t.mesh).position, esferas = b.t.hitSpheres(), s = um(esferas), m = medida[b.nome];
      for (const x of esferas) { m.lado = Math.max(m.lado, Math.hypot(x.c.x - p.x, x.c.z - p.z) + x.r); m.corpo = Math.max(m.corpo, x.c.distanceTo(p) + x.r); }
      /* a mira: na esfera, rente à borda dela, na borda do cone da assistência, ou em qualquer lugar */
      d.set(s.c.x - olho.x, s.c.y - olho.y, s.c.z - olho.z); const D = d.length(), pele = Math.asin(Math.min(1, s.r / D)) / GRAU, fora = um([ent(0, pele), pele * ent(0.95, 1.05), pele + ent(0, 4.5), pele + ent(0, 4.5), ent(0, 60)]) * GRAU, giro = ent(0, 7);
      d.normalize(); q.setFromUnitVectors(new T.Vector3(0, 0, -1), d); d.set(Math.sin(fora) * Math.cos(giro), Math.sin(fora) * Math.sin(giro), -Math.cos(fora)).applyQuaternion(q);
      if (R() < 0.02) d.set(ent(-0.01, 0.01), um([-1, 1]), ent(-0.01, 0.01)).normalize();           // quase a prumo
      e.set(Math.asin(Math.max(-1, Math.min(1, d.y))), Math.atan2(-d.x, -d.z), 0);
      const f = { eye: olho, fov: um([75, 75, 85, 50, 20, 8]), aspect: um([16 / 9, 2.16, 0.5]), strafe: ent(-1, 1), ads: R(), weapon: um(['rifle', 'shotgun', 'smg', 'dmr', 'sniper']), assist: R() < 0.95, autoFire: R() < 0.6, canFire: true, maxRange: um([0, 40, 90, 200]) };
      const alcance = um([2.6, 40, 60, 120, 240]), dedo = [ent(-0.02, 0.02), ent(-0.02, 0.02)];
      for (let k = 0; k < 2; k++) {
        const w = lados[k], sai = saida[k]; let yaw = e.y, pitch = e.x; const h = []; w.ima.reset(); w.cruz.reset();
        for (let n = 0; n < 3; n++) {                 // três quadros seguidos: a histerese e o puxão têm memória
          const r = w.ima.step({ ...f, dt: 1 / 60, yaw, pitch, inYaw: dedo[0], inPitch: dedo[1], lists: [[], w.lista] }); yaw += r.yaw; pitch += r.pitch;
          h.push(r.yaw, r.pitch, r.fire, r.zone, r.slow, r.pull, r.dist, r.candidates, r.losCalls, r.target ? r.target.de.nome : ''); if (n === 2) sai.alvo = r.target && r.target.de;
          d.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
          const v = w.cruz.step({ dt: 1 / 60, ativa: true, eye: olho, dir: d, range: alcance, lists: [w.lista] }); h.push(v.vermelha, v.dist, v.motivo, v.consultas, v.alvo ? v.alvo.de.nome : ''); if (n === 0) sai.cruz = v.alvo && v.alvo.de;
        }
        sai.h = h;
      }
      const x = saida[0].h, y = saida[1].h, onde = y.findIndex((v, j) => !Object.is(v, x[j])); if (onde >= 0) erros.push(`${b.nome} a ${D.toFixed(1)} m, ${(fora / GRAU).toFixed(1)}° fora, campo ${f.fov}: saída ${onde} era ${y[onde]} e deu ${x[onde]}`);
      const n = visto[b.nome]; if (saida[1].alvo === b) { n.mirado++; if (D < 8) n.perto = (n.perto || 0) + 1; } if (saida[1].cruz === b) n.vermelha++;
    }
    for (const k in visto) t.diagnostic(`${k}: assistido em ${visto[k].mirado} poses (${visto[k].perto || 0} a menos de 8 m), cruz vermelha em ${visto[k].vermelha}; as esferas vão a ${medida[k].lado.toFixed(2)} m na horizontal e ${medida[k].corpo.toFixed(2)} m em qualquer direção`);
    t.diagnostic(`esferas pedidas: ${conta.sem} → ${conta.com} (${(100 - conta.com / conta.sem * 100).toFixed(0)} % a menos); diferenças: ${erros.length}`);
    assert.deepEqual(erros.slice(0, 5), [], `${erros.length} de ${POSES} poses saíram diferentes`);
    for (const k in visto) assert.ok(visto[k].mirado > 150 && visto[k].perto > 20 && visto[k].vermelha > 150, `cenário: ${k} quase não foi mirado: ${JSON.stringify(visto[k])}`);
    for (const k in medida) assert.ok(medida[k].lado < A.LADO - 0.5 && medida[k].corpo < A.CORPO - 1, `${k} é maior do que a folga do descarte supõe: ${JSON.stringify(medida[k])}`);
  });

  /* a bala usa a mesma folga (js/corpo.js, `naReta`): quem está longe da reta nem resolve a pose */
  it('o tiro: quem o descarte dispensa a reta não tocava', async t => {
    R = sorteio(77); const C = (await importar('corpo.js')).criarCorpo(T), lista = (await bichos()).filter(b => b.t.group), o = new T.Vector3(), d = new T.Vector3(), v = new T.Vector3(); let dispensou = 0, tocou = 0;
    for (let i = 0; i < 12000; i++) {
      const b = lista[i % lista.length], p = b.t.group.position; p.set(ent(-60, 60), ent(0, 40), ent(-60, 60)); b.mexe();
      const esf = b.t.hitSpheres().map(s => ({ c: s.c.clone(), r: s.r })), s = um(esf), max = um([0.5, 5, 60, 240]);
      o.set(p.x + ent(-40, 40), p.y + ent(-20, 20), p.z + ent(-40, 40)); d.copy(s.c).sub(o).add(v.set(ent(-1, 1), ent(-1, 1), ent(-1, 1)).multiplyScalar(um([0, 0.5, 4, 14]))).normalize();
      const bate = esf.some(q => { v.copy(q.c).sub(o); const k = v.dot(d); return k >= 0 && k <= max && v.lengthSq() - k * k < q.r * q.r; });
      if (bate) tocou++; if (C.naReta(b.t, o, d, max).length) continue;
      dispensou++; assert.ok(!bate, `${b.nome}: a reta passa por ele e o descarte o dispensou`);
    }
    t.diagnostic(`${dispensou} dispensados, ${tocou} tocados, de 12000 retas`); assert.ok(dispensou > 2000 && tocou > 2000);
  });

  /* a tropa de verdade nos postos dela, de seis lugares e olhando em volta. O tempo é só informação: a máquina tem outras coisas a fazer */
  it('com o morro inteiro vivo, um quadro pergunta a menos de um em cada quatro soldados', async t => {
    const M = await morroReal(), W = await noMorro(M), tropa = W.E.list.filter(x => x.alive), c = M.morro.chefe, conta = { com: 0, sem: 0 }, tempo = { com: 0, sem: 0 }, linhas = [];
    const deps = { root: W.E.list[0].group.parent, los: () => true }, f = { eye: null, fov: 75, aspect: 16 / 9, dt: 1 / 60, inYaw: 0.01, inPitch: 0, strafe: 0, weapon: 'rifle', assist: true, maxRange: 200, yaw: 0, pitch: 0, lists: null }, cruz = { dt: 1 / 60, ativa: true, eye: null, dir: null, range: 60, lists: null };
    const modos = ['com', 'sem'].map(k => ({ k, ima: A.createAimAssist(deps), cruz: A.createReticula(deps), lista: tropa.map(x => ({ alive: true, combate: true, group: k === 'com' ? x.group : { visible: true, parent: deps.root }, hitSpheres() { conta[k]++; return x.hitSpheres(); } })) }));
    for (const [nome, x, z, y] of [['estrada', 430, 22.5], ['pórtico', 449, 22.5], ['escadaria', 471.4, 22.5], ['praça', 485, 30], ['mansão', c.x, c.z, c.y], ['laje alta', c.recuos[1].x, c.recuos[1].z, c.recuos[1].y]]) {
      W.por(x, z, y); W.player.dead = true; const olho = W.player.pos.clone(), antes = { ...conta }; olho.y += 1.62;       // morto: a tropa segue nos postos
      for (let i = 0; i < 128; i++) {
        const m = modos[i % 2], a = (i >> 1) / 64 * 2 * Math.PI, dir = new T.Vector3(-Math.sin(a), 0, -Math.cos(a)); W.passo(1 / 60);     // quadro novo: ninguém tem a pose pronta
        const t0 = performance.now(); m.ima.step({ ...f, eye: olho, yaw: a, lists: [m.lista] }); m.cruz.step({ ...cruz, eye: olho, dir, lists: [m.lista] }); tempo[m.k] += performance.now() - t0;
      }
      linhas.push(`${nome} ${((conta.sem - antes.sem) / 64).toFixed(0)} → ${((conta.com - antes.com) / 64).toFixed(1)}`);
    }
    t.diagnostic(`${tropa.length} vivos; perguntas por quadro: ${linhas.join(', ')}; tempo por quadro ${(tempo.sem / 384).toFixed(3)} → ${(tempo.com / 384).toFixed(3)} ms`);
    assert.ok(tropa.length >= 40, `cenário: só ${tropa.length} vivos`); assert.ok(conta.com < conta.sem / 4, `${conta.com} perguntas contra ${conta.sem}`);
  });
});
