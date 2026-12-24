/* ================================================================
   O QUE O CARRO DEIXA NO CHÃO E NO AR: marca de pneu, poeira e pedrisco.

   A poeira de antes saía do pool do js/fx.js, uma malha (um comando de desenho)
   por grão. Aqui são DOIS comandos no total, por mais carros que haja: uma fita
   de marcas em anel e uma nuvem instanciada. Bolinha pequena e meio
   transparente: fumaça grande na frente do olho é o que a placa do Quest não
   paga. Nascem no boot sem tocar no sorteio do mundo, e vazias não desenham.
   ================================================================ */
import * as THREE from 'three';
import { noSeed } from './meshutils.js';

const MARCAS = 360, GRAOS = 40, PASSO2 = 0.35 * 0.35;

/* bolinha macia: um borrão redondo que encara cada olho (a conta é no vértice, e
   serve aos dois olhos do headset sem saber qual é) */
function macio() {
  const n = 32, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x - 15.5, y - 15.5) / 15.5, a = Math.max(0, 1 - r), i = (y * n + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = 255 * a * a * (3 - 2 * a);
  }
  const map = new THREE.DataTexture(d, n, n); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.6, depthWrite: false });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
    vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
    mvPosition.xy += position.xy * length(instanceMatrix[0].xyz);
    gl_Position = projectionMatrix * mvPosition;`); };
  m.customProgramCacheKey = () => 'poeiraDoCarro';
  return m;
}
/* a rua da cidade é desenhada por cima do chão em que o pneu pisa (`paveRect`,
   js/structures.js): marca no nível do pneu ficaria debaixo dela */
const NO_CHAO = 0.025, NA_RUA = 0.095;

export function criarRastro({ scene, heightAt }) {
  return noSeed(() => {
    const pos = new Float32Array(MARCAS * 12), cor = new Float32Array(MARCAS * 16), ix = [];
    for (let i = 0; i < MARCAS; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);   // de face para cima
    const g = new THREE.BufferGeometry();
    const aP = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), aC = new THREE.BufferAttribute(cor, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', aP); g.setAttribute('color', aC); g.setIndex(ix); g.setDrawRange(0, 0);
    const fita = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    fita.name = 'marcasDePneu'; fita.frustumCulled = false;
    const nuvem = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.4, 2.4), macio(), GRAOS);
    nuvem.name = 'poeiraDoCarro'; nuvem.frustumCulled = false; nuvem.count = 0;
    nuvem.setColorAt(0, new THREE.Color(1, 1, 1));
    scene.add(fita, nuvem);

    const graos = [], livre = [];
    for (let i = 0; i < GRAOS; i++) { graos.push({ v: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, dura: 1, tam: 1, cai: 0, cor: new THREE.Color() }); livre.push(i); }
    let n = 0, cheio = 0;
    const M = new THREE.Matrix4(), antes = new WeakMap(), acaso = (a, b) => a + (b - a) * Math.random();

    function marca(w, largura, escuro, tom, sobe) {
      const h = w.raycastResult.hitPointWorld, nor = w.raycastResult.hitNormalWorld, p = antes.get(w);
      if (!p || !escuro) { if (escuro) antes.set(w, { x: h.x, y: h.y, z: h.z, a: 0, lx: 0, lz: 0, tem: false }); else antes.delete(w); return; }
      const dx = h.x - p.x, dy = h.y - p.y, dz = h.z - p.z, d2 = dx * dx + dz * dz;
      if (d2 < PASSO2) return;
      if (d2 > 9) { antes.delete(w); return; }
      const d = Math.sqrt(d2), lx = -dz / d * largura, lz = dx / d * largura;
      const o = n * 12, c = n * 16;
      const ax = p.tem ? p.lx : lx, az = p.tem ? p.lz : lz, inc = (x, z) => -(nor.x * x + nor.z * z) / Math.max(0.3, nor.y);
      pos.set([p.x - ax, p.y + sobe + inc(-ax, -az), p.z - az, p.x + ax, p.y + sobe + inc(ax, az), p.z + az,
        h.x - lx, h.y + sobe + inc(-lx, -lz), h.z - lz, h.x + lx, h.y + sobe + inc(lx, lz), h.z + lz], o);
      for (let i = 0; i < 4; i++) cor.set([tom[0], tom[1], tom[2], i < 2 ? p.a : escuro], c + i * 4);
      aP.addUpdateRange(o, 12); aC.addUpdateRange(c, 16); aP.needsUpdate = aC.needsUpdate = true;
      n = (n + 1) % MARCAS; cheio = Math.max(cheio, n || MARCAS);
      g.setDrawRange(0, cheio * 6);
      p.x = h.x; p.y += dy; p.z = h.z; p.a = escuro; p.lx = lx; p.lz = lz; p.tem = true;
    }
    function solta(h, vx, vy, vz, hex, tam, dura, cai) {
      const i = livre.pop();
      if (i === undefined) return;
      const q = graos[i];
      q.v = true; q.x = h.x; q.y = h.y + 0.08; q.z = h.z; q.vx = vx; q.vy = vy; q.vz = vz; q.t = 0; q.dura = dura; q.tam = tam; q.cai = cai;
      q.cor.setHex(hex);
    }

    const BORRACHA = [0.03, 0.03, 0.035], SULCO = [0.16, 0.11, 0.07];
    /* `rodas`: as quatro da dinâmica, uma vez por quadro */
    function rodar(v, dt) {
      const T = v.din.tele, W = v.vehicle.wheelInfos, vel = Math.hypot(T.vf, T.vl);
      for (let i = 0; i < 4; i++) {
        const w = W[i], q = T.rodas[i];
        if (!q.chao) { antes.delete(w); continue; }
        const s = q.piso, h = w.raycastResult.hitPointWorld, larg = Math.min(0.16, w.radius * 0.36);
        const canta = Math.min(1, Math.max(0, q.r - 0.9) / 1.2);
        marca(w, larg, s.nome === 'agua' ? 0 : s.solto > 0.3 ? (vel > 1.5 ? 0.2 + 0.3 * canta : 0) : canta * 0.7, s.solto > 0.3 ? SULCO : BORRACHA, s.nome === 'asfalto' ? NA_RUA : NO_CHAO);
        // poeira: quanto a roda raspa e quanto o piso solta
        const forca = s.po * (Math.min(1, vel / 22) * 0.5 + canta * 0.9) + (s.solto < 0.2 ? canta * 0.7 : 0);
        if (forca > 0.12 && Math.random() < forca * dt * (i > 1 ? 16 : 6)) {
          const fumo = s.solto < 0.2;
          solta(h, acaso(-0.8, 0.8) - q.fwd.x * q.sx * 2, acaso(0.5, 1.4), acaso(-0.8, 0.8) - q.fwd.z * q.sx * 2, fumo ? 0xd6d8dc : s.cor, acaso(0.22, 0.42) * (0.7 + forca), acaso(0.5, 1.1), -0.3);
        }
        if (s.solto > 0.3 && canta > 0.2 && Math.random() < dt * 14 * canta)
          solta(h, acaso(-1.5, 1.5) - q.fwd.x * q.sx * 4, acaso(1.5, 3.6), acaso(-1.5, 1.5) - q.fwd.z * q.sx * 4, 0x5a4a38, acaso(0.02, 0.05), 0.7, 9);
      }
      if (v.eventos.pouso) for (let k = 0; k < 8; k++) {
        const h = W[k & 3].raycastResult.hitPointWorld, s = T.rodas[k & 3].piso;
        solta(h, acaso(-2.4, 2.4), acaso(0.4, 1.6), acaso(-2.4, 2.4), s.po ? s.cor : 0xc9ccd0, acaso(0.3, 0.5), acaso(0.5, 0.9), -0.2);
      }
    }
    function quadro(dt) {
      let k = 0;
      for (let i = 0; i < GRAOS; i++) {
        const q = graos[i];
        if (!q.v) continue;
        q.t += dt;
        if (q.t >= q.dura) { q.v = false; livre.push(i); continue; }
        q.vy -= q.cai * dt; const some = Math.exp(-dt * (q.cai > 1 ? 0.2 : 2.2)); q.vx *= some; q.vz *= some;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        if (q.cai > 1) q.y = Math.max(q.y, heightAt(q.x, q.z));
        const a = q.t / q.dura, r = q.tam * (q.cai > 1 ? 1 : (0.5 + 0.9 * a) * Math.min(1, (1 - a) * 2.5));
        nuvem.setMatrixAt(k, M.makeScale(r, r, r).setPosition(q.x, q.y, q.z));
        nuvem.setColorAt(k++, q.cor);
      }
      if (nuvem.count || k) { nuvem.count = k; nuvem.instanceMatrix.needsUpdate = true; nuvem.instanceColor.needsUpdate = true; }
    }
    return { rodar, quadro, fita, nuvem, get vivos() { return nuvem.count; }, get marcas() { return cheio; } };
  });
}
