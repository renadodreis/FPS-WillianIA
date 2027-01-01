/* O facho do farol para na parede (js/facho.js, `medirAte`), em Node: um poste não apaga a pista, e a parede de um lado só
   tira a luz daquele lado. O desenho, no renderizador de verdade, é de test/paradas-noite-luz.test.js. */
'use strict';
const { it } = require('node:test');
const assert = require('node:assert/strict');

/* carro em (0, 0) de frente para +x; `tapa(x, z)` é o sólido, visto de cima; devolve até onde vai cada uma das 4 direções */
async function ate(tapa) {
  const F = await import('../js/facho.js');
  const carro = { aceso: true, destruido: false, cfg: { half: [2, 1, 1] }, group: { position: { x: 0, y: 1, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } } };
  F.apontarFachos([carro], carro, 1, null, (x, y, z, dx, dz, max) => {
    for (let a = 0; a < max; a += 0.02) if (tapa(x + dx * a, z + dz * a)) return a;
    return Infinity;
  });
  const q = F.UNIFORMS_DO_FACHO.uFachoAte.value[0];
  return { q: [q.x, q.y, q.z, q.w], livre: F.FACHO.ALCANCE + 2, leque: F.FACHO.LEQUE };
}

it('um poste, em qualquer das direções medidas, não corta o facho; o muro corta', async () => {
  for (const j of [-1.5, -0.5, 0.5, 1.5]) {
    const { leque } = await ate(() => false), px = 2 + 15 * Math.cos(j * leque), pz = 15 * Math.sin(j * leque);
    const { q, livre } = await ate((x, z) => Math.hypot(x - px, z - pz) < 0.3);
    assert.deepEqual(q, [livre, livre, livre, livre], `um poste a 15 m, na direção ${j}, cortou o facho`);
  }
  const { q } = await ate(x => x > 22 && x < 22.5);
  assert.ok(q.every(m => m > 19.9 && m < 21), `o muro a 20 m não cortou: ${q}`);
});

it('parede de um lado só corta aquele lado', async () => {
  for (const lado of [-1, 1]) {
    const { q, livre } = await ate((x, z) => x > 20 && x < 20.5 && z * lado > 0.6);
    const [deCa, deLa] = lado > 0 ? [q.slice(2), q.slice(0, 2)] : [q.slice(0, 2), q.slice(2)];
    assert.ok(deCa.every(m => m < 20), `lado ${lado}: a parede não cortou (${q})`);
    assert.deepEqual(deLa, [livre, livre], `lado ${lado}: cortou o lado aberto (${q})`);
  }
});

/* medido antes: com a posição tremendo 5 a 15 cm (rede), dois carros à mesma distância trocavam o 3º facho 28 a 30 vezes por segundo */
it('quem dirige tem facho sempre, e dois carros lado a lado não trocam o último a cada quadro; quem chega bem mais perto toma', async () => {
  const F = await import('../js/facho.js'), olho = { x: -8, z: 0 }, U = F.UNIFORMS_DO_FACHO.uFacho.value;
  const em = (x, z) => ({ aceso: true, destruido: false, cfg: { half: [2, 1, 1] }, group: { position: { x, y: 1, z }, quaternion: { x: 0, y: 0, z: 0, w: 1 } } });
  const eu = em(0, 0), perto = em(20, 0), a = em(50, -2), b = em(50, 2), carros = [b, a, perto, eu], tem = v => U.some(u => Math.abs(u.y - v.group.position.z) < 0.5 && Math.abs(u.x - v.group.position.x - 2) < 0.5 && u.z > 0.1);
  let trocas = 0, antes = null, n = 7; const treme = () => ((n = (n * 16807) % 2147483647) / 2147483647 - 0.5) * 0.4;
  for (let i = 0; i < 600; i++) {
    a.group.position.x = 50 + treme(); b.group.position.x = 50 + treme(); F.apontarFachos(carros, eu, 1, olho);
    assert.ok(tem(eu) && tem(perto) && tem(a) !== tem(b), `quadro ${i}`);
    if (antes !== null && tem(a) !== antes) trocas++; antes = tem(a);
  }
  assert.ok(trocas <= 1, `${trocas} trocas em 600 quadros`);
  const fora = tem(a) ? b : a; fora.group.position.x = 44; F.apontarFachos(carros, eu, 1, olho); assert.ok(tem(fora), 'o que está 6 m mais perto ficou sem facho');
  for (const v of [perto, a, b]) v.group.position.x = -7.5;       // três colados no olho: quem dirige não perde o dele
  F.apontarFachos(carros, eu, 1, olho); assert.ok(tem(eu), 'quem dirige perdeu o farol');
});
