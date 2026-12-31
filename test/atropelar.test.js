/* ================================================================
   ATROPELAR (js/atropelar.js) — o único atropelamento do jogo.
   ÂNCORA independente: a planta do casco de cada tipo (js/veiculo-vida.js
   TIPOS[tipo].casco, um dado), girada e medida AQUI à mão; o código sob
   teste usa js/saida-veiculo.js `fundoNoCasco`. O laço é medido com as
   listas de mentira no formato do contrato (`damage(dano, onde, dir,
   cabeca, causa)`).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { importar } = require('./helpers/piso-node.js');

describe('atropelar', () => {
  let AT, VV;
  before(async () => { [AT, VV] = await Promise.all(['atropelar.js', 'veiculo-vida.js'].map(importar)); });

  const quat = yaw => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
  /* distância do ponto (no plano) à planta do casco girada: a conta à mão */
  function foraDaPlanta(p, pose, tipo, yaw) {
    const cs = VV.TIPOS[tipo].casco, c = Math.cos(yaw), s = Math.sin(yaw), dx = p.x - pose.x, dz = p.z - pose.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const ex = Math.max(cs.min[0] - lx, 0, lx - cs.max[0]), ez = Math.max(cs.min[2] - lz, 0, lz - cs.max[2]);
    return Math.hypot(ex, ez);
  }

  it('o dano pela velocidade: nada abaixo de 4 km/h, 15 a 90 até 24, mata dali para cima', () => {
    assert.equal(AT.danoDoAtropelo(3.9), 0);
    assert.equal(AT.danoDoAtropelo(4), 15);
    assert.equal(AT.danoDoAtropelo(14), 53);
    assert.equal(AT.danoDoAtropelo(23.9), 90);
    assert.equal(AT.danoDoAtropelo(24), AT.ATROPELO.MATA);
    for (let k = 4; k < 24; k += 0.5) assert.ok(AT.danoDoAtropelo(k + 0.5) >= AT.danoDoAtropelo(k), `o dano cai entre ${k} e ${k + 0.5} km/h`);
  });

  it('o contato é a lataria, não um círculo: o caminhão pega de frente a 3,5 m, o buggy não pega de lado a 2,3 m', () => {
    let pegos = 0, casos = 0;
    for (const tipo of ['buggy', 'esportivo', 'caminhao']) for (const yaw of [0, 0.7, 2.1, -1.3]) {
      const pose = { x: 10, y: 2, z: -4, q: quat(yaw) };
      for (let a = 0; a < 64; a++) for (const d of [0.5, 1.2, 1.8, 2.3, 2.9, 3.5, 4.2]) {
        const p = { x: pose.x + d * Math.cos(a * Math.PI / 32), y: 2 - VV.TIPOS[tipo].acimaDoChao, z: pose.z + d * Math.sin(a * Math.PI / 32) };
        const conta = foraDaPlanta(p, pose, tipo, yaw) < AT.ATROPELO.R_CORPO;
        const codigo = AT.contato(p, AT.ATROPELO.R_CORPO, pose, tipo) > 0;
        casos++; if (conta) pegos++;
        assert.equal(codigo, conta, `${tipo} giro ${yaw}, ponto a ${d} m no ângulo ${a}: código ${codigo}, conta ${conta}`);
      }
    }
    const frente = { x: 10 + VV.TIPOS.caminhao.casco.max[0] + 0.3, y: 2 - VV.TIPOS.caminhao.acimaDoChao, z: -4 };
    assert.ok(AT.contato(frente, 0.45, { x: 10, y: 2, z: -4, q: quat(0) }, 'caminhao') > 0, 'o para-choque do caminhão não pegou');
    assert.ok(VV.TIPOS.caminhao.casco.max[0] + 0.3 > 2.4, 'cenário: a frente do caminhão está dentro do círculo antigo de 2,4 m');
    const lado = { x: 10, y: 2 - VV.TIPOS.buggy.acimaDoChao, z: -4 + 2.3 };
    assert.equal(AT.contato(lado, 0.45, { x: 10, y: 2, z: -4, q: quat(0) }, 'buggy'), 0, 'a 2,3 m do lado do buggy pegou (era o círculo antigo)');
    console.log(`      ${casos} pontos, ${pegos} dentro da lataria + corpo`);
  });

  /* o laço com listas de mentira no formato do contrato */
  function cena(kmh, alvos = {}) {
    const golpes = [], t = { agora: 0 };
    const vet = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } });
    const g = { position: { x: 0, y: 1, z: 0 }, quaternion: quat(0) };
    const ref = {}, item = { ref, tipo: 'buggy', pose: { get x() { return g.position.x; }, get y() { return g.position.y; }, get z() { return g.position.z; }, q: g.quaternion } };
    const vel = { x: kmh / 3.6, y: 0, z: 0 };
    const alvo = (nome, x, z) => ({ nome, alive: true, group: { position: { x, y: 1 - VV.TIPOS.buggy.acimaDoChao, z } },
      damage(dano, onde, dir, cabeca, causa) { golpes.push({ nome, dano, cabeca, causa, dx: dir.x }); return false; } });
    const inimigos = (alvos.inimigos || []).map(([n, x, z]) => alvo(n, x, z)), extras = (alvos.extras || []).map(([n, x, z]) => alvo(n, x, z));
    const chefes = (alvos.chefes || []).map(([n, x, z]) => ({ alive: true, group: { position: { x, y: 0.4, z } } }));
    for (const ch of alvos.chefeInimigo ? [inimigos[0]] : []) chefes.push({ alive: true, group: ch.group });
    const A = AT.criarAtropelar({ Car: { atual: ref, chassisBody: { velocity: vel } }, Veiculos: { itens: [item] }, Enemies: { list: inimigos },
      extraTargets: extras, Bosses: chefes, state: { driving: true }, vetor: vet });
    const passo = A.update; let ultimo = 0;
    A.update = () => { passo(t.agora - ultimo); ultimo = t.agora; };
    return { A, golpes, t, vel, inimigos, extras };
  }

  it('o laço: inimigo e bicho na frente levam o golpe com causa "carro" e saem da lataria; quem está de lado não', () => {
    const fx = VV.TIPOS.buggy.casco.max[0];
    const c = cena(14, { inimigos: [['soldado', fx + 0.2, 0], ['longe', 0, 3]], extras: [['lobo', fx + 0.1, 0.5]] });
    c.A.update();
    assert.deepEqual(c.golpes.map(g => [g.nome, g.dano, g.causa, g.cabeca]).sort(), [['lobo', 53, 'carro', false], ['soldado', 53, 'carro', false]]);
    assert.ok(c.golpes.every(g => g.dx > 0.99), 'a direção do golpe não é a do carro');
    for (const a of [c.inimigos[0], c.extras[0]]) assert.ok(foraDaPlanta(a.group.position, { x: 0, z: 0 }, 'buggy', 0) >= AT.ATROPELO.R_CORPO - 1e-9, `${a.nome} ficou dentro da lataria`);
  });

  it('meio segundo entre dois golpes no mesmo alvo; a 30 km/h mata; parado, nada', () => {
    const fx = VV.TIPOS.buggy.casco.max[0];
    const c = cena(30, { inimigos: [['soldado', fx + 0.2, 0]] });
    c.A.update(); c.inimigos[0].group.position.x = fx + 0.2; c.t.agora = 0.3; c.A.update();
    assert.equal(c.golpes.length, 1, 'dois golpes em 0,3 s');
    assert.equal(c.golpes[0].dano, AT.ATROPELO.MATA);
    c.inimigos[0].group.position.x = fx + 0.2; c.t.agora = 0.6; c.A.update();
    assert.equal(c.golpes.length, 2, 'depois de 0,5 s não levou o segundo golpe');
    const p = cena(2, { inimigos: [['soldado', fx + 0.2, 0]] }); p.A.update();
    assert.equal(p.golpes.length, 0, 'a 2 km/h feriu');
  });

  it('chefe não é atropelado: para o carro (e o dono do morro, que é inimigo e chefe, não leva golpe)', () => {
    const fx = VV.TIPOS.buggy.casco.max[0];
    const c = cena(40, { chefes: [['golem', fx + 1, 0]] });
    c.A.update();
    assert.ok(c.vel.x <= 0, `o carro seguiu a ${(c.vel.x * 3.6).toFixed(1)} km/h contra o chefe`);
    const d = cena(40, { inimigos: [['dono', fx + 0.2, 0]], chefeInimigo: true });
    d.A.update();
    assert.equal(d.golpes.length, 0, 'o dono do morro foi atropelado');
  });

  /* o chefe do castelo encostava na traseira e o carro não saía: a velocidade era invertida a cada quadro, para onde quer que ele
     fosse. Medido no jogo, com o pedal no fundo e as quatro rodas empurrando: 0,4 a 3,2 km/h */
  it('chefe encostado não segura quem sai: de trás ou do lado, o carro vai embora; e contra ele, para', () => {
    const { min, max } = VV.TIPOS.buggy.casco;
    for (const [onde, x, z] of [['atrás', min[0] - 1, 0], ['do lado', 0, max[2] + 1], ['do outro lado', 0, min[2] - 1]]) {
      const c = cena(20, { chefes: [['golem', x, z]] }), v = c.vel.x;
      for (let i = 0; i < 5; i++) c.A.update();
      assert.ok(Math.abs(c.vel.x - v) < 1e-9, `chefe ${onde}: de ${(v * 3.6).toFixed(0)} para ${(c.vel.x * 3.6).toFixed(1)} km/h`);
    }
    const q = cena(40, { chefes: [['golem', max[0] + 0.9, max[2] + 0.9]] }), v = q.vel.x; q.A.update();   // na quina: raspa e desvia
    assert.ok(q.vel.x < v * 0.8 && q.vel.z < 0, `na quina: ${q.vel.x.toFixed(1)}, ${q.vel.z.toFixed(1)}`);
  });
});
