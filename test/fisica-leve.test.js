/* A física leve (js/fisicaleve.js) tem de dar o MESMO resultado que o cannon-es
   de fábrica, bit a bit: mesmo mundo, mesmos empurrões, 400 quadros. A âncora é
   o cannon-es sem tocar. O evento `collide` só se compara até a primeira remoção
   de corpo: a matriz de fábrica é por ÍNDICE, `removeBody` renumera todos e ela
   anuncia de novo contato que já existia (o jogo não ouve esse evento). */
'use strict';
const { describe, it, before, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

let CANNON, L, SAP;
before(async () => {
  CANNON = await import('cannon-es');
  L = await import('../js/fisicaleve.js');
  SAP = await import('../js/sapbroadphase.js');
});
const sorteio = s => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);

function mundo(semente, leve) {
  const r = sorteio(semente);
  const w = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  w.broadphase = SAP.installFastSAP(new CANNON.SAPBroadphase(w));
  if (leve) L.ordenarSoSeMudou(w.broadphase);
  w.allowSleep = true;
  const add = (massa, forma, x, y, z) => {
    const b = new CANNON.Body({ mass: massa, shape: forma });
    b.position.set(x, y, z);
    b.updateAABB();
    b.allowSleep = true; b.sleepSpeedLimit = 0.15; b.sleepTimeLimit = 0.6;
    w.addBody(b);
    return b;
  };
  const antes = Math.floor(r() * 60);
  for (let i = 0; i < antes; i++) add(0, new CANNON.Box(new CANNON.Vec3(1 + r(), 1 + r(), 1 + r())), (r() - 0.5) * 60, 0.5, (r() - 0.5) * 60);
  if (leve) L.aliviarMundo(w);
  add(0, new CANNON.Box(new CANNON.Vec3(60, 1, 60)), 0, -1, 0);
  const soltos = [];
  for (let i = 0; i < 9; i++) soltos.push(add(5 + r() * 9, i % 2 ? new CANNON.Sphere(0.6) : new CANNON.Box(new CANNON.Vec3(0.7, 0.5, 0.9)), (r() - 0.5) * 24, 2 + r() * 6, (r() - 0.5) * 24));
  for (let i = 0; i < 40; i++) add(0, new CANNON.Box(new CANNON.Vec3(0.8, 1.5, 0.8)), (r() - 0.5) * 60, 1, (r() - 0.5) * 60);
  const contatos = [];
  soltos.forEach((b, i) => b.addEventListener('collide', e => contatos.push(i + ':' + w.stepnumber + ':' + e.body.mass)));
  return { w, soltos, contatos, r };
}

function rodar(semente, leve) {
  const m = mundo(semente, leve), foto = [];
  let removido = null, ate = 0;
  for (let q = 0; q < 400; q++) {
    if (q % 90 === 60) { const b = m.soltos[Math.floor(m.r() * 9)]; b.wakeUp(); b.velocity.set((m.r() - 0.5) * 20, 5, (m.r() - 0.5) * 20); }
    if (q === 150) { ate = m.contatos.length; removido = m.w.bodies.find(b => b.mass === 0 && b.shapes[0].halfExtents.x < 2); m.w.removeBody(removido); }
    if (q === 220) m.w.addBody(removido);
    if (q === 260) { removido.position.x += 7; removido.aabbNeedsUpdate = true; }
    m.w.step(1 / 60, 1 / 60 + (q % 3) * 0.004, 3);
    if (q % 5 === 0) for (const b of m.soltos) foto.push(b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.w, b.velocity.y, b.sleepState, b.interpolatedPosition.x, b.interpolatedQuaternion.y);
  }
  return { foto, contatos: m.contatos.slice(0, ate), passos: m.w.stepnumber, corpos: m.w.bodies.length, moveis: m.w.moveis };
}

describe('Física leve — a mesma conta do cannon-es', () => {
  /* O `step` do cannon-es larga os passos que faltam quando o relógio de PAREDE
     passa de um passo (cannon-es.js, "Better bail out"). Com a máquina carregada
     ele diverge DELE MESMO: 8 de 8 mundos com um relógio que pula 30 ms. Aqui se
     compara a conta, então o relógio fica parado. */
  const relogio = performance.now;
  beforeEach(() => { performance.now = () => 0; });
  afterEach(() => { performance.now = relogio; });

  it('20 mundos, posição, giro, sono e contato idênticos', () => {
    let dormiu = 0, bateu = 0;
    for (let s = 1; s <= 20; s++) {
      const a = rodar(s * 7919, false), b = rodar(s * 7919, true);
      assert.deepEqual(b.foto, a.foto, `mundo ${s}: a simulação divergiu`);
      assert.deepEqual(b.contatos, a.contatos, `mundo ${s}: contatos diferentes`);
      assert.equal(b.passos, a.passos); assert.equal(b.corpos, a.corpos);
      assert.equal(b.moveis.length, 9);
      bateu += a.contatos.length;
      for (let i = 6; i < a.foto.length; i += 9) if (a.foto[i] === 2) dormiu++;
    }
    assert.ok(bateu > 100 && dormiu > 200, `o mundo do teste precisa bater e dormir (${bateu}, ${dormiu})`);
  });

  it('com todo mundo dormindo a lista não se ordena, e quem acorda bate do mesmo jeito', () => {
    const { w, soltos } = mundo(7919, true), ordenar = w.broadphase.sortList; let n = 0;
    w.broadphase.sortList = function () { n++; return ordenar.call(this); };
    for (let q = 0; q < 240; q++) w.step(1 / 60, 1 / 60, 3);
    assert.ok(n > 30, `cenário: com gente solta ela só se ordenou ${n} vezes`);
    for (const b of soltos) b.sleep();              // a esfera do teste rola sem fim
    n = 0; for (let q = 0; q < 60; q++) w.step(1 / 60, 1 / 60, 3);
    assert.equal(n, 0, `${n} ordenações em 60 passos com tudo parado`);
    const b = soltos[0]; b.wakeUp(); b.position.y += 4; b.velocity.set(0, -3, 0); b.aabbNeedsUpdate = true;
    for (let q = 0; q < 120; q++) w.step(1 / 60, 1 / 60, 3);
    assert.ok(n > 0 && b.position.y > 0.3 && b.position.y < 9, `quem acordou atravessou o chão: está a ${b.position.y.toFixed(2)} m`);
  });

  /* o raio da roda: a mesma lista de corpos, na mesma ordem, com corpo que entra,
     sai, muda de lugar e cai no meio. A âncora é o `aabbQuery` de fábrica. */
  it('quem está perto do raio é o mesmo de fábrica, e quase ninguém é aberto', () => {
    let achou = 0, abertos = 0, corpos = 0;
    for (let s = 1; s <= 12; s++) {
      const { w, r } = mundo(s * 104729, true), fabrica = new CANNON.SAPBroadphase(w);
      const paredes = w.bodies.filter(b => b.mass === 0);
      for (let q = 0; q < 200; q++) {
        if (q === 40) w.removeBody(paredes[3]);
        if (q === 80) w.addBody(paredes[3]);
        if (q === 120) for (const b of paredes.slice(5, 25)) { b.position.z += 11; b.aabbNeedsUpdate = true; }   // fora do eixo da ordenação
        w.step(1 / 60, 1 / 60, 3);
        w.broadphase.dirty = true;                       // o cannon-es levanta isto a cada passo
        fabrica.axisList = w.broadphase.axisList; fabrica.dirty = false;
        for (let k = 0; k < 4; k++) {
          const x = (r() - 0.5) * 62, z = (r() - 0.5) * 62, meio = k ? 0.01 : 4;
          const caixa = new CANNON.AABB({ lowerBound: new CANNON.Vec3(x - meio, -1, z - meio), upperBound: new CANNON.Vec3(x + meio, 3, z + meio) });
          const meu = w.broadphase.aabbQuery(w, caixa, []), dele = fabrica.aabbQuery(w, caixa, []);
          assert.deepEqual(meu.map(b => b.id), dele.map(b => b.id), `mundo ${s}, passo ${q}`);
          achou += dele.length;
          // quantos corpos ele abriu: conta as perguntas à caixa de cada um
          const de = CANNON.AABB.prototype.overlaps; let n = 0;
          CANNON.AABB.prototype.overlaps = function (o) { n++; return de.call(this, o); };
          try { w.broadphase.aabbQuery(w, caixa, []); } finally { CANNON.AABB.prototype.overlaps = de; }
          if (k) { abertos += n; corpos += w.bodies.length; }
        }
      }
      // a parede que saiu, a que voltou e as que andaram: ninguém mais refaz a tabela
      assert.ok(w.broadphase.tabelas <= 5, `mundo ${s}: a tabela se refez ${w.broadphase.tabelas} vezes em 200 passos`);
      // parede que muda de lugar com tudo parado, fora do eixo da ordenação: só a caixa dela conta
      const movida = paredes[9], caixa = new CANNON.AABB();
      w.broadphase.aabbQuery(w, movida.aabb, []);
      movida.position.z += 23; movida.aabbNeedsUpdate = true; w.broadphase.dirty = true;
      caixa.lowerBound.set(movida.position.x - 0.1, 0, movida.position.z - 0.1); caixa.upperBound.set(movida.position.x + 0.1, 2, movida.position.z + 0.1);
      assert.ok(w.broadphase.aabbQuery(w, caixa, []).includes(movida), `mundo ${s}: a parede mudou de lugar e o raio não viu`);
    }
    assert.ok(achou > 5000, `o teste precisa achar gente (${achou})`);
    assert.ok(abertos < corpos * 0.25, `${abertos} caixas abertas de ${corpos}: voltou a percorrer todo mundo`);
  });

  /* O AQUECIMENTO DO MENU (`aquecerMundo`) monta antes o que o primeiro passo montaria: a ordem da lista e os
     prismas do relevo debaixo dos cascos. Âncoras do cannon-es: a ordenação por inserção (quantos vizinhos
     fora de ordem ela recebe) e o guarda-prisma do heightfield. Depois dele, 300 passos idênticos aos de quem
     não aqueceu, com parede EMPATADA no eixo (a ordenação tem de ser estável) e uma que chega depois. */
  function comRelevo(semente, aquece) {
    const r = sorteio(semente), w = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    w.broadphase = L.ordenarSoSeMudou(SAP.installFastSAP(new CANNON.SAPBroadphase(w)));
    L.aliviarMundo(w); w.allowSleep = true;
    const data = []; for (let i = 0; i < 31; i++) { data.push([]); for (let j = 0; j < 31; j++) data[i].push(Math.sin(i * 0.7 + r()) * 0.8 + r() * 0.4); }
    const hf = new CANNON.Body({ mass: 0 }); hf.addShape(new CANNON.Heightfield(data, { elementSize: 2 }));
    hf.quaternion.set(-0.5, -0.5, -0.5, 0.5); hf.position.set(-30, 0, -30); hf.updateAABB(); w.addBody(hf);
    const add = (massa, meio, x, y, z) => { const b = new CANNON.Body({ mass: massa, shape: new CANNON.Box(new CANNON.Vec3(...meio)) }); b.position.set(x, y, z); b.updateAABB(); b.allowSleep = true; b.sleepSpeedLimit = 0.15; b.sleepTimeLimit = 1.2; w.addBody(b); return b; };
    for (let i = 0; i < 70; i++) { const x = (r() - 0.5) * 56, z = (r() - 0.5) * 56; add(0, [0.6, 1.5, 0.6], x, 1.5, z); if (i % 7 === 0) add(0, [0.6, 1.5, 0.6], x, 1.5, z + 9); }
    const cascos = []; for (let i = 0; i < 8; i++) cascos.push(add(900, [2.2, 0.5, 1], (r() - 0.5) * 40, 2.4 + r(), (r() - 0.5) * 40));
    if (aquece) for (const _ of L.aquecerMundo(w)) { /* tudo de uma vez */ }
    add(0, [0.6, 1.5, 0.6], w.bodies[3].position.x, 1.5, -20);   // empata com uma que já está na lista
    const sort = CANNON.SAPBroadphase.insertionSortX, guarda = CANNON.Heightfield.prototype.setCachedConvexTrianglePillar, primeiro = { fora: 0, prismas: 0 };
    let medindo = true;
    CANNON.SAPBroadphase.insertionSortX = function (a) { if (medindo) for (let i = 1; i < a.length; i++) if (a[i - 1].aabb.lowerBound.x > a[i].aabb.lowerBound.x) primeiro.fora++; return sort.call(this, a); };
    CANNON.Heightfield.prototype.setCachedConvexTrianglePillar = function (...a) { if (medindo) primeiro.prismas++; return guarda.apply(this, a); };
    const foto = [];
    try {
      for (let q = 0; q < 300; q++) {
        w.step(1 / 60, 1 / 60 + (q % 3) * 0.004, 3); medindo = false;
        if (q % 5 === 0) for (const b of cascos) foto.push(b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.w, b.velocity.y, b.sleepState);
      }
    } finally { CANNON.SAPBroadphase.insertionSortX = sort; CANNON.Heightfield.prototype.setCachedConvexTrianglePillar = guarda; }
    return { foto, primeiro, ordem: w.broadphase.axisList.map(b => w.bodies.indexOf(b)), dormiram: cascos.filter(b => b.sleepState === 2).length };
  }

  it('aquecida no menu, a física dá o mesmo número e o primeiro passo não monta nada', t => {
    const vistos = [];
    for (let s = 1; s <= 8; s++) {
      const frio = comRelevo(s * 6007, false), quente = comRelevo(s * 6007, true);
      vistos.push({ frio: frio.primeiro, quente: quente.primeiro, dormiram: frio.dormiram });
      assert.deepEqual(quente.foto, frio.foto, `mundo ${s}: aquecido, o mundo andou diferente`);
      assert.deepEqual(quente.ordem, frio.ordem, `mundo ${s}: a lista ficou noutra ordem`);
      assert.ok(frio.primeiro.prismas > 20 && frio.primeiro.fora > 20, `cenário, mundo ${s}: o primeiro passo frio não montava nada (${JSON.stringify(frio.primeiro)})`);
      assert.equal(quente.primeiro.prismas, 0, `mundo ${s}: o primeiro passo ainda montou ${quente.primeiro.prismas} prismas`);
      assert.ok(quente.primeiro.fora <= 1, `mundo ${s}: o primeiro passo recebeu ${quente.primeiro.fora} vizinhos fora de ordem`);
    }
    t.diagnostic(JSON.stringify(vistos));
    assert.ok(vistos.some(v => v.dormiram > 0) && vistos.some(v => v.dormiram < 8), `cenário: os cascos têm de pousar, e nem todos dormir (${vistos.map(v => v.dormiram)})`);
  });
});
