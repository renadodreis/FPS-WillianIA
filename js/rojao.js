//# allFunctionsCalledOnLoad
/* ================================================================
   O ROJÃO DO OLHEIRO (js/guarnicao.js decide quando).

   Sobe assobiando, estoura três vezes no alto e deixa a fumaça. É aviso para os dois
   lados: o morro toma posição, e o jogador fica sabendo que foi visto e de onde. Uma
   malha instanciada só, invisível fora do estouro, e nenhuma luz: o clarão é cor acima
   do branco, que o brilho do pós espalha.
   ================================================================ */
import * as THREE from 'three';
import { noSeed } from './meshutils.js';
import { sorteador } from './mente.js';

const N = 128, SOBE_S = 0.95, ALTURA = 27, ESTOUROS = 3, FAISCAS = 26, FUMACAS = 11;
const OURO = [9, 5.2, 1.6], BRANCO = [14, 12, 9], BRASA = [7, 2.2, 0.5], FUMACA = [0.62, 0.62, 0.64];

export function criarRojao({ scene, SFX = {}, semente = 0xF06 }) {
  const sorte = sorteador(semente);
  const malha = noSeed(() => {
    const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), N);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    m.name = 'rojao'; m.frustumCulled = false; m.visible = false; m.count = 0;
    scene.add(m);
    return m;
  });
  /* cada grão: lugar, velocidade, quanto vive, tamanho, cor, peso e o quanto estica no rumo */
  const graos = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), vida: 0, max: 1, tam: 0, cor: OURO, g: 0, freio: 0, estica: 0, cresce: 0 }));
  const fila = [];                                   // os rojões no ar: { x, y, z, t, estourou }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _onde = new THREE.Vector3();
  let prox = 0;
  function grao(p, vx, vy, vz, vida, tam, cor, { g = 0, freio = 0, estica = 0, cresce = 0 } = {}) {
    const q = graos[prox]; prox = (prox + 1) % N;
    q.p.copy(p); q.v.set(vx, vy, vz); q.vida = q.max = vida; q.tam = tam; q.cor = cor; q.g = g; q.freio = freio; q.estica = estica; q.cresce = cresce;
  }
  function estouro(p) {
    grao(p, 0, 0, 0, 0.13, 2.6, BRANCO, { cresce: 0.6 });
    for (let i = 0; i < FAISCAS; i++) {
      const y = 1 - 2 * (i + 0.5) / FAISCAS, r = Math.sqrt(1 - y * y), a = i * 2.39996 + sorte(0.4), v = sorte(13, 19);
      grao(p, Math.cos(a) * r * v, y * v, Math.sin(a) * r * v, sorte(0.55, 0.95), 0.11, i % 4 ? OURO : BRASA, { g: 9, freio: 2.6, estica: 0.05 });
    }
    /* tufos pequenos que se espalham: um grão só, grande, é opaco e vira um pedregulho no céu */
    for (let i = 0; i < FUMACAS; i++) {
      const y = 1 - 2 * (i + 0.5) / FUMACAS, r = Math.sqrt(1 - y * y), a = i * 2.39996 + sorte(0.8), v = sorte(1.4, 4.2);
      grao(p, Math.cos(a) * r * v, y * v * 0.7 + 0.5, Math.sin(a) * r * v, sorte(1.1, 2.3), sorte(0.13, 0.3), FUMACA, { freio: 1.7, cresce: 0.9 });
    }
    if (SFX.explosion) SFX.explosion(p);
  }
  function soltar(pos) {
    fila.push({ x: pos.x, y: pos.y + 1.9, z: pos.z, t: 0, estourou: 0, ax: sorte(-3, 3), az: sorte(-3, 3) });
    if (SFX.cannonWind) SFX.cannonWind(pos);
  }
  function update(dt) {
    if (!fila.length && !malha.visible) return;
    for (let i = fila.length - 1; i >= 0; i--) {
      const f = fila[i]; f.t += dt;
      const k = Math.min(1, f.t / SOBE_S), sobe = 1 - (1 - k) * (1 - k);
      _onde.set(f.x + f.ax * k, f.y + ALTURA * sobe, f.z + f.az * k);
      if (k < 1) { for (let n = 0; n < 2; n++) grao(_onde, sorte(-0.8, 0.8), sorte(-5, -2), sorte(-0.8, 0.8), sorte(0.2, 0.45), 0.09, OURO, { estica: 0.05 }); continue; }
      while (f.estourou < ESTOUROS && f.t > SOBE_S + f.estourou * 0.24) {
        _onde.x += (f.estourou - 1) * 4.5; _onde.y += f.estourou * 2.2; _onde.z += f.estourou ? 3.5 - f.estourou * 3 : 0;
        estouro(_onde); f.estourou++;
      }
      if (f.estourou >= ESTOUROS) fila.splice(i, 1);
    }
    const claro = 1 - 0.82 * ((scene.userData && scene.userData.noite) || 0);      // fumaça não tem luz própria
    let n = 0;
    for (const q of graos) {
      if (q.vida <= 0) continue;
      q.vida -= dt;
      if (q.vida <= 0) continue;
      q.v.multiplyScalar(Math.max(0, 1 - q.freio * dt)); q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt);
      const k = q.vida / q.max, t = q.tam * (q.cresce ? 1 + q.cresce * (1 - k) : 1) * Math.min(1, k * 2.2), v = q.v.length();
      if (q.estica && v > 0.1) _q.setFromUnitVectors(_z, _d.copy(q.v).divideScalar(v)); else _q.identity();
      malha.setMatrixAt(n, _m.compose(q.p, _q, _s.set(t, t, t * (1 + v * q.estica * 6))));
      const k2 = q.cor === FUMACA ? claro : 1;
      malha.instanceColor.setXYZ(n, q.cor[0] * k2, q.cor[1] * k2, q.cor[2] * k2);
      n++;
    }
    malha.count = n; malha.visible = n > 0 || fila.length > 0;
    malha.instanceMatrix.needsUpdate = malha.instanceColor.needsUpdate = true;
  }
  function recomecar() { fila.length = 0; for (const q of graos) q.vida = 0; malha.count = 0; malha.visible = false; }
  return { soltar, update, recomecar, malha, get noAr() { return fila.length; } };
}
