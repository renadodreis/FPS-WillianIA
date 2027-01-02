//# allFunctionsCalledOnLoad
/* ================================================================
   A FÍSICA SÓ ANDA NO QUE ANDA.

   O mundo tem ~1 370 corpos e só os veículos se movem: o resto é parede,
   tronco e pedra. O cannon-es percorre os 1 370 umas oito vezes por passo
   (gravidade, solver, integração, sono, interpolação) para não fazer nada em
   cada um, e zera uma matriz de colisão de N²/2 posições: 940 mil escritas por
   passo, até três passos por quadro. Medido no Quest 3: 1,5 ms por quadro com
   os veículos parados.

   Quatro trocas, todas com a mesma resposta (test/fisica-leve.test.js compara
   número a número com o cannon-es de fábrica):

     - durante o `step`, `world.bodies` é a lista dos que podem se mexer.
       Colisão e raio não passam por ela: usam a lista do broadphase;
     - a matriz de colisão vira o dicionário do próprio cannon-es
       (`ObjectCollisionMatrix`), que só guarda par que encostou;
     - o broadphase só reordena quando alguma caixa saiu do lugar;
     - o raio da roda acha quem está perto numa tabela de números. O cannon-es
       abria os 1 370 corpos, espalhados pela memória, quatro vezes por passo:
       0,95 ms por quadro ao volante no Quest 3.
   ================================================================ */
import * as CANNON from 'cannon-es';

const EIXO = ['x', 'y', 'z'];

export function ordenarSoSeMudou(broadphase) {
  const ordenar = broadphase.sortList;
  let lista = null, n = -1, eixo = -1, ultimo = null;
  /* AS PAREDES em ordem, com o xz da caixa de cada uma: [x0, x1, z0, z1]. O carro que
     passa por elas muda a lista, não a ordem ENTRE elas: a tabela fica. */
  let paredes = [], moveis = [], caixas = new Float64Array(0), velha = true;
  function tabelar(L) {
    paredes = []; moveis = [];
    for (const b of L) (b.type === CANNON.Body.STATIC ? paredes : moveis).push(b);
    if (caixas.length < paredes.length * 4) caixas = new Float64Array(paredes.length * 4 + 256);
    paredes.forEach(({ aabb: { lowerBound: a, upperBound: c } }, i) => caixas.set([a.x, c.x, a.z, c.z], i * 4));
    velha = false; broadphase.tabelas = (broadphase.tabelas || 0) + 1;   // QA
  }
  broadphase.sortList = function sortList() {
    const L = this.axisList, N = L.length, k = EIXO[this.axisIndex];
    let fora = L !== lista || N !== n || this.axisIndex !== eixo || L[N - 1] !== ultimo;
    if (fora) velha = true;                       // entrou ou saiu gente
    for (let i = 0; i !== N; i++) {
      const b = L[i];
      if (b.aabbNeedsUpdate) { b.updateAABB(); if (b.type === CANNON.Body.STATIC) velha = true; }
      else if (b.type === CANNON.Body.STATIC) continue;
      if (fora) continue;
      const v = b.aabb.lowerBound[k];
      if ((i > 0 && L[i - 1].aabb.lowerBound[k] > v)
        || (i < N - 1 && !(v <= L[i + 1].aabb.lowerBound[k]))) fora = true;
    }
    if (fora) ordenar.call(this);
    lista = L; n = N; eixo = this.axisIndex; ultimo = L[N - 1];
  };
  /* a mesma lista de corpos, na mesma ordem, do `aabbQuery` de fábrica. A caixa de
     parede é a do começo do passo: é quando o `sortList` a confere. */
  broadphase.aabbQuery = function aabbQuery(world, aabb, result = []) {
    const L = this.axisList;
    if (this.dirty || L !== lista || L.length !== n || L[n - 1] !== ultimo) { this.sortList(); this.dirty = false; }
    if (velha) tabelar(L);
    const x0 = aabb.lowerBound.x, x1 = aabb.upperBound.x, z0 = aabb.lowerBound.z, z1 = aabb.upperBound.z;
    const N = paredes.length, k = EIXO[this.axisIndex], ini = result.length;
    for (let i = 0, j = 0; i !== N; i++, j += 4) {
      if (caixas[j] > x1 || caixas[j + 1] < x0 || caixas[j + 2] > z1 || caixas[j + 3] < z0) continue;
      if (paredes[i].aabb.overlaps(aabb)) result.push(paredes[i]);
    }
    for (const b of moveis) {
      if (b.aabbNeedsUpdate) b.updateAABB();
      if (!b.aabb.overlaps(aabb)) continue;
      const v = b.aabb.lowerBound[k];
      let i = result.length;
      while (i > ini && result[i - 1].aabb.lowerBound[k] > v) i--;
      result.splice(i, 0, b);
    }
    return result;
  };
  return broadphase;
}

export function aliviarMundo(world) {
  const parado = b => b.type === CANNON.Body.STATIC;
  const moveis = world.bodies.filter(b => !parado(b));
  world.addEventListener('addBody', e => { if (!parado(e.body)) moveis.push(e.body); });
  world.addEventListener('removeBody', e => {
    const i = moveis.indexOf(e.body);
    if (i !== -1) moveis.splice(i, 1);
  });
  world.collisionMatrix = new CANNON.ObjectCollisionMatrix();
  world.collisionMatrixPrevious = new CANNON.ObjectCollisionMatrix();

  const passo = world.step;
  world.step = function step(...a) {
    const todos = this.bodies;
    this.bodies = moveis;
    try { return passo.apply(this, a); } finally { this.bodies = todos; }
  };
  world.moveis = moveis;   // QA
  return world;
}

/* O PRIMEIRO PASSO MONTAVA O QUE É FIXO. No menu a física não anda, e o primeiro `step` do jogo era o
   primeiro a consultar o broadphase: ordenava os ~1 370 corpos de uma lista fora de ordem (ordenação por
   inserção, quadrática) e tabelava as paredes; e o casco de cada carro parado sobre o relevo montava os
   prismas das células debaixo dele (o heightfield do cannon-es guarda cada um na primeira vez). Num
   processador 4× mais lento o primeiro passo (um subpasso só) levava 59 a 69 ms, contra 20 a 27 dos seguintes;
   aquecido, 39 a 59 (4 pares medidos juntos). O resto é o JIT do código do passo, que roda ali pela primeira vez.

   Aqui sai o mesmo, com o menu na tela: um `aabbQuery` vazio (ordena e tabela, nada mais) e, par a par, o
   teste de contato do casco com o relevo em modo `justTest`, que não cria contato nenhum. A lista fica
   na mesma ordem (a ordenação é estável) e o prisma é função só da célula: o passo dá o mesmo número.
   Um passo do gerador por par; `parar()` verdadeiro encerra (o jogo começou e o passo faz o resto). */
export function* aquecerMundo(world, parar = () => false) {
  const caixa = new CANNON.AABB();
  world.broadphase.aabbQuery(world, caixa, []);
  yield;
  const { BOX, HEIGHTFIELD } = CANNON.Shape.types, fase = world.narrowphase;
  const relevos = world.bodies.filter(b => b.shapes.some(s => s.type === HEIGHTFIELD));
  const xi = new CANNON.Vec3(), xj = new CANNON.Vec3(), qi = new CANNON.Quaternion(), qj = new CANNON.Quaternion();
  const filtra = (a, b) => (a.collisionFilterGroup & b.collisionFilterMask) && (b.collisionFilterGroup & a.collisionFilterMask);
  for (const bi of world.moveis || world.bodies.filter(b => b.type !== CANNON.Body.STATIC)) {
    for (const bj of relevos) {
      if (parar()) return;
      if (!filtra(bi, bj) || !bi.aabb.overlaps(bj.aabb)) continue;
      bi.shapes.forEach((si, a) => {
        if (si.type !== BOX) return;
        bi.quaternion.vmult(bi.shapeOffsets[a], xi).vadd(bi.position, xi); bi.quaternion.mult(bi.shapeOrientations[a], qi);
        bj.shapes.forEach((sj, b) => {
          if (sj.type !== HEIGHTFIELD || !filtra(si, sj)) return;
          bj.quaternion.vmult(bj.shapeOffsets[b], xj).vadd(bj.position, xj); bj.quaternion.mult(bj.shapeOrientations[b], qj);
          fase.boxHeightfield(si, sj, xi, xj, qi, qj, bi, bj, si, sj, true);
        });
      });
      yield;
    }
  }
}

/* O RAIO DAS RODAS, ENSAIADO COM O MENU NA TELA. Parado, cada carro lança o raio das quatro rodas a cada
   subpasso, e no primeiro quadro do jogo esse código (raio no mundo, consulta ao broadphase, raio no relevo e
   nas caixas) rodava pela primeira vez. Aqui sai o MESMO raio (o do `castRay` do cannon-es: do ponto de
   ligação da roda até o fim da suspensão em repouso, com o chassi fora da conta) num resultado à parte: a roda
   não fica sabendo de nada, nenhum corpo se mexe e a ordem do broadphase é a que o passo faria (a ordenação é
   estável). A primeira vez deixa o código compilado; as seguintes, de tempos em tempos no menu, só conferem a
   ordem da lista (corpo que chegou depois) e mantêm o código em uso. A ordem primeiro, sozinha, e depois um raio por passo do
   gerador: um carro inteiro com a ordenação era uma tarefa de 34 a 72 ms (processador 4× mais lento). */
export function* ensaiarRodas(world, veiculos, parar = () => false) {
  const de = new CANNON.Vec3(), dir = new CANNON.Vec3(), ate = new CANNON.Vec3(), res = new CANNON.RaycastResult();
  world.broadphase.aabbQuery(world, new CANNON.AABB(), []);
  yield;
  for (const rv of veiculos()) {
    const b = rv && rv.chassisBody;
    if (!b) continue;
    for (const w of rv.wheelInfos) {
      if (parar()) return;
      if (b.world !== world) break;
      b.pointToWorldFrame(w.chassisConnectionPointLocal, de);
      b.vectorToWorldFrame(w.directionLocal, dir);
      dir.scale(w.suspensionRestLength + w.radius, dir);
      de.vadd(dir, ate);
      res.reset();
      const resp = b.collisionResponse;
      b.collisionResponse = false;
      try { world.rayTest(de, ate, res); } finally { b.collisionResponse = resp; }
      yield;
    }
  }
}

/* O PASSO ENSAIADO NUM MUNDO À PARTE. O que o primeiro passo do jogo roda pela primeira vez (o passo do mundo, o solver,
   o contato, o carro parado com as quatro rodas) é código do cannon-es, que a dica de compilação dos nossos módulos não
   alcança: 41 funções compiladas no primeiro quadro. Aqui elas rodam com o menu na tela, num mundo de cinco corpos montado
   como o do jogo (`montar`, que devolve a lista das latarias): chão de relevo, uma parede, um carro e uma caixa que cai nele. Nada disso encosta no mundo
   do jogo. O único estado que os dois dividem são os contadores de número de corpo, forma, material e equação do
   cannon-es: cada fatia devolve os que pegou, e o corpo que o jogo criar depois sai com o número de sempre.
   Um passo do mundo por passo do gerador; `parar()` verdadeiro encerra (o jogo começou). */
const CONTADORES = [CANNON.Body, CANNON.Shape, CANNON.Material, CANNON.ContactMaterial, CANNON.Equation, CANNON.Constraint];
export function* ensaiarPasso(montar, parar = () => false, passos = 12) {
  let w = null, b = null;
  const fatia = f => { const antes = CONTADORES.map(C => C.idCounter); try { f(); } finally { CONTADORES.forEach((C, i) => { C.idCounter = antes[i]; }); } };
  fatia(() => {
    w = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    const latarias = montar(w);
    const relevo = new CANNON.Body({ mass: 0 });
    relevo.addShape(new CANNON.Heightfield([[0, 0.1, 0, 0.2], [0.1, 0, 0.1, 0], [0, 0.2, 0, 0.1], [0.1, 0, 0.1, 0]], { elementSize: 5 }));
    relevo.quaternion.setFromEuler(-Math.PI / 2, 0, 0); relevo.position.set(-7.5, 0, 7.5);
    const parede = new CANNON.Body({ mass: 0, position: new CANNON.Vec3(2.4, 1, 0) });
    parede.addShape(new CANNON.Box(new CANNON.Vec3(0.2, 1, 2)));
    b = new CANNON.Body({ mass: 1200, position: new CANNON.Vec3(0, 0.9, 0) });
    b.addShape(new CANNON.Box(new CANNON.Vec3(2, 0.5, 0.9)));
    const carro = new CANNON.RaycastVehicle({ chassisBody: b, indexRightAxis: 2, indexForwardAxis: 0, indexUpAxis: 1 });
    for (const [x, z] of [[1.4, 0.8], [1.4, -0.8], [-1.4, 0.8], [-1.4, -0.8]])
      carro.addWheel({ radius: 0.35, directionLocal: new CANNON.Vec3(0, -1, 0), suspensionStiffness: 22, suspensionRestLength: 0.5,
        frictionSlip: 1.4, dampingRelaxation: 3.5, dampingCompression: 4.4, maxSuspensionForce: 100000, rollInfluence: 0.01,
        axleLocal: new CANNON.Vec3(0, 0, 1), chassisConnectionPointLocal: new CANNON.Vec3(x, 0, z), maxSuspensionTravel: 0.3, customSlidingRotationalSpeed: -30 });
    const caixa = new CANNON.Body({ mass: 30, position: new CANNON.Vec3(0.5, 1.72, 0) });
    caixa.addShape(new CANNON.Box(new CANNON.Vec3(0.3, 0.3, 0.3)));
    for (const c of [relevo, parede, b, caixa]) w.addBody(c);
    carro.addToWorld(w);
    if (latarias) latarias.add(b);
  });
  yield;
  for (let i = 0; i < passos && !parar(); i++) {
    fatia(() => { b.velocity.x = i < passos / 2 ? 3 : -3; w.step(1 / 60, 1 / 60, 1); });
    yield;
  }
}
