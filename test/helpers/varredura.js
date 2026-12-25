'use strict';
/* A varredura simples das paredes: uma por uma, na ordem da lista, sem grade nem poda. É a
   referência INDEPENDENTE de `criarConsultaParedes` (js/paredes.js), com a mesma conta por
   parede — os testes cobram igualdade bit a bit, não "quase". */
let t0 = 0, t1 = 0;
function corta(o, d, a, z) {                 // o trecho [t0, t1] da reta entre os planos a e z de um eixo
  if (Math.abs(d) < 1e-8) return o >= a && o <= z;
  const p = (a - o) / d, q = (z - o) / d;
  t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
  return t0 <= t1;
}
function raio(paredes, o, d, max) {
  let best = max;
  for (let i = 0; i < paredes.length; i++) {
    const b = paredes[i]; t0 = 0; t1 = best;
    if (!b.noBullet && corta(o.x, d.x, b.x0, b.x1) && corta(o.y, d.y, b.y0, b.y1) && corta(o.z, d.z, b.z0, b.z1) && t0 > 0 && t0 < best) best = t0;
  }
  return best === max ? Infinity : best;
}
function segmentoBloqueado(paredes, a, b) {
  const v = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, len = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  if (len < 1e-4) return false;
  const k = 1 / len;
  return raio(paredes, a, { x: v.x * k, y: v.y * k, z: v.z * k }, len) < len;
}
function empurrar(paredes, pos, r, altura) {
  for (const b of paredes) {
    if (b.noCollide || pos.y + altura < b.y0 || pos.y >= b.y1 - 0.12) continue;
    const nx = Math.max(b.x0, Math.min(b.x1, pos.x)), nz = Math.max(b.z0, Math.min(b.z1, pos.z)), dx = pos.x - nx, dz = pos.z - nz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-6) { const d = Math.sqrt(d2); pos.x = nx + dx / d * r; pos.z = nz + dz / d * r; continue; }
    const px = Math.min(pos.x - b.x0, b.x1 - pos.x), pz = Math.min(pos.z - b.z0, b.z1 - pos.z);
    if (px < pz) pos.x = (pos.x - b.x0 < b.x1 - pos.x) ? b.x0 - r : b.x1 + r;
    else pos.z = (pos.z - b.z0 < b.z1 - pos.z) ? b.z0 - r : b.z1 + r;
  }
}
const contem = (paredes, p) => paredes.some(b => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1 && p.z > b.z0 && p.z < b.z1);
module.exports = { raio, segmentoBloqueado, empurrar, contem };
