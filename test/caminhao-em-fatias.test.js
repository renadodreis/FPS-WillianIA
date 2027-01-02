/* ================================================================
   A LATARIA DO CAMINHÃO DOS EVENTOS SAI EM FATIAS (js/eventosdesenho.js, `prepararCaminhao`).

   O assado juntava todas as malhas do modelo numa chamada só: 50 ms num quadro de um celular lento, no menu (que chama
   todo quadro) ou no jogo (um em cada 12). Hoje cada chamada anda até 4 ms no assado, e só a que termina monta a malha.
   Aqui o relógio é do teste (`performance.now` anda 5 ms a cada leitura): cada chamada faz uma malha. O que se cobra é
   que são várias chamadas, e que o assado sai IGUAL ao de uma chamada só (o relógio parado), vértice por vértice.
   ================================================================ */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { criarSolo } = require('./helpers/solo-node');
const { importar } = require('./helpers/pve-mundo');

async function montar(relogio) {
  const jogo = await criarSolo({ semente: 424242, sorteio: 7 }), T = jogo.THREE;
  const { criarEventos } = await importar('eventos.js');
  const { criarDesenhoDosEventos } = await importar('eventosdesenho.js');
  const { pistaDoRelevo } = await importar('estrada.js');
  const Ev = criarEventos({ ...jogo.comum, Enemies: jogo.Enemies, Estrada: pistaDoRelevo(jogo.t.heightAt), lugares: [], semente: 1,
    frota: { por: () => ({ vida: 100, estado: 'inteiro' }), tirar() {} }, avisar() {}, calar() {}, frente: () => ({ x: 0, z: -1 }),
    ocupado: () => false, emLuta: () => false, Pickups: { spawn() {}, drop() {} } });
  /* um modelo de 12 malhas na lataria, com pose própria cada uma, e uma roda */
  const corpo = new T.Group(); corpo.position.set(3, 1, -2); corpo.rotation.y = 0.7;
  for (let i = 0; i < 12; i++) { const m = new T.Mesh(new T.BoxGeometry(1 + i * 0.1, 0.5, 0.8, 4, 2, 2), new T.MeshStandardMaterial({ color: 0x102030 * (i + 1) }));
    m.position.set(i * 0.4 - 2, 0.3 * (i % 3), i % 2 ? 0.5 : -0.5); m.rotation.set(0.1 * i, 0.2 * i, 0); corpo.add(m); }
  const roda = () => new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 0.3, 12), new T.MeshStandardMaterial());
  const rodas = [roda(), roda(), roda(), roda()];
  const V = criarDesenhoDosEventos({ scene: new T.Scene(), csmMat: m => m, cena: Ev.cena, vista: { position: new T.Vector3() },
    modelo: () => ({ cfg: { name: 'X', wheelsVis: [[1, 0, 1], [1, 0, -1], [-1, 0, 1], [-1, 0, -1]] }, bodyRoot: corpo, visualWheels: rodas }) });
  const pn = performance.now;
  let t = 0, chamadas = 0;
  performance.now = relogio ? () => (t += 5) : () => 0;
  try { while (!V.prepararCaminhao()) if (++chamadas > 100) break; } finally { performance.now = pn; }
  const lat = V.malhas.find(m => m.name === 'evento-lataria'), rod = V.malhas.find(m => m.name === 'evento-rodas');
  return { chamadas, lat: lat && lat.geometry, rod: rod && rod.geometry };
}

test('a lataria sai em várias chamadas, e igual à de uma chamada só', async () => {
  const inteiro = await montar(false), fatiado = await montar(true);
  assert.equal(inteiro.chamadas, 0, 'cenário: com o relógio parado o assado não coube numa chamada');
  assert.ok(fatiado.chamadas >= 12, `o assado de 13 malhas saiu em ${fatiado.chamadas + 1} chamada(s): é uma fatia só`);
  for (const k of ['lat', 'rod']) for (const a of ['position', 'normal', 'color', 'aSup', 'aBrilho']) {
    const x = inteiro[k].attributes[a].array, y = fatiado[k].attributes[a].array;
    assert.equal(y.length, x.length, `${k}.${a}: tamanho`);
    let pior = 0; for (let i = 0; i < x.length; i++) pior = Math.max(pior, Math.abs(x[i] - y[i]));
    assert.equal(pior, 0, `${k}.${a}: o fatiado difere em ${pior}`);
  }
  assert.deepEqual(Array.from(fatiado.lat.index.array), Array.from(inteiro.lat.index.array), 'o índice da lataria mudou');
});
