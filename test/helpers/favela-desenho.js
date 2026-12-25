/* ================================================================
   A FAVELA DESENHADA, EM NODE: as malhas de verdade de js/faveladesenho.js sobre
   o relevo de verdade da semente. Só a tela de pintar é de mentira: o atlas sai
   em branco, e nada aqui julga cor de textura.
   ================================================================ */
'use strict';
const Bots = require('../../scripts/bots.js');
const { importar } = require('./pve-mundo.js');

const prontas = new Map();
function telaDeMentira() {
  if (globalThis.document) return;
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (t, k, v) => ((t[k] = v), true) });
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
}
/* `tinta` leva a montagem até o fim, com as texturas; `sorteios` conta os `Math.random` dela (os objetos do three nascem antes, no `noSeed` do jogo) */
async function favelaDesenhada(semente = 424242, { celular = false, guarda = true, tinta = false } = {}) {
  const chave = `${semente}|${celular}`;
  if (prontas.has(chave)) return prontas.get(chave);
  telaDeMentira();
  const THREE = await import('three'), F = await importar('favela.js'), D = await importar('faveladesenho.js');
  const t = await Bots.createBotTerrain(semente), m = F.montadaDe(t.heightAt);
  const desenho = D.desenharFavela({ scene: new THREE.Scene(), montada: m, heightAt: t.heightAt, csmMat: x => x, celular });
  const sorteio = Math.random; let sorteios = 0; Math.random = () => { sorteios++; return sorteio(); };
  try { for (let q; !(q = desenho.monta.next()).done;) if (!tinta && q.value === 'malha') break; } finally { Math.random = sorteio; }
  const pronta = { t, m, desenho, THREE, sorteios, malhas: desenho.malhas.filter(q => q.isMesh) };
  if (guarda) prontas.set(chave, pronta);
  return pronta;
}

/* o eixo da pista perto do morro, da polilinha do circuito: [ax, az, bx, bz] por trecho, no sentido dela */
function eixoDaPista(t) {
  const P = t.heightAt.pista.circuito.pontos, l = [];
  P.forEach((p, i) => { const q = P[(i + 1) % P.length]; if (p.x > 400 && p.z > -140 && p.z < 190) l.push([p.x, p.z, q.x, q.z]); });
  return l;
}
/* metros até o eixo; negativo do lado de lá da estrada (o morro fica a leste) */
function doEixo(eixo, x, z) {
  let m = Infinity, lado = 1;
  for (const [ax, az, bx, bz] of eixo) {
    const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), px = ax + dx * k, pz = az + dz * k, d = (px - x) ** 2 + (pz - z) ** 2;
    if (d < m) { m = d; lado = x >= px ? 1 : -1; }
  }
  return Math.sqrt(m) * lado;
}
module.exports = { favelaDesenhada, eixoDaPista, doEixo, importar };
