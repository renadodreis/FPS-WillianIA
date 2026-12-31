/* ================================================================
   RAIO VERTICAL NA MALHA DESENHADA, SEM VARRER A MALHA INTEIRA.

   `Raycaster.intersectObjects(malhas, false)` testa TODO triângulo de cada
   malha que passa da esfera envolvente: o relevo tem 108 350, e o vulcão,
   22 402. Medido no test/vulcao-corpo (N=1, carga ~25): de 198 s do caso dos
   12 radiais, 167 s eram raio. Um raio vertical em (x, z) só pode bater em
   triângulo cuja projeção no plano contém (x, z).

   Aqui a lista de índices é cortada em fatias de 128 triângulos, e cada fatia
   guarda a caixa XZ (no MUNDO) dos vértices dela. A consulta põe o
   `drawRange` de cada fatia cuja caixa contém (x, z) e chama o `raycast` do
   PRÓPRIO three, na mesma ordem dos índices: a lista sai igual à da varredura
   inteira (mesma função por triângulo, mesmo raio, mesma ordenação estável).
   O `drawRange` original é devolvido antes de voltar. Malha com morph ou
   esqueleto vira fatia única (a caixa crua não vale para ela).

   Uso na página: `await h.play(instalarRaioVertical)`, e depois
   `const cruzar = window.__raioVertical(malhas)`; `cruzar(rc)` = o
   `rc.intersectObjects(malhas, false)` de um raio de direção (0, ±1, 0).
   ================================================================ */
'use strict';

function instalarRaioVertical() {
  window.__raioVertical = objetos => {
    const T = window.__MP.THREE, v = new T.Vector3(), FATIA = 3 * 128, E = 1e-3;
    const fichas = objetos.map(o => {
      const g = o.geometry, idx = g.index, pos = g.attributes.position, n = idx ? idx.count : pos.count;
      if (o.isSkinnedMesh || (g.morphAttributes && g.morphAttributes.position)) return { o, g, fatias: [[0, n, -Infinity, Infinity, -Infinity, Infinity]] };
      const fatias = [];
      for (let s = 0; s < n; s += FATIA) {
        const e = Math.min(n, s + FATIA);
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (let i = s; i < e; i++) {
          v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(o.matrixWorld);
          if (v.x < x0) x0 = v.x; if (v.x > x1) x1 = v.x; if (v.z < z0) z0 = v.z; if (v.z > z1) z1 = v.z;
        }
        fatias.push([s, e, x0, x1, z0, z1]);
      }
      return { o, g, fatias };
    });
    return rc => {
      const d = rc.ray.direction;
      if (d.x !== 0 || d.z !== 0) throw new Error('raio-vertical: o raio não é vertical');
      const x = rc.ray.origin.x, z = rc.ray.origin.z, out = [];
      for (const { o, g, fatias } of fichas) {
        if (!o.layers.test(rc.layers)) continue;
        const s0 = g.drawRange.start, c0 = g.drawRange.count, e0 = s0 + c0;
        try {
          for (const [s, e, x0, x1, z0, z1] of fatias) {
            if (x < x0 - E || x > x1 + E || z < z0 - E || z > z1 + E) continue;
            const a = Math.max(s, s0), b = Math.min(e, e0);
            if (b > a) { g.setDrawRange(a, b - a); o.raycast(rc, out); }
          }
        } finally { g.setDrawRange(s0, c0); }
      }
      return out.sort((a, b) => a.distance - b.distance);
    };
  };
}

module.exports = { instalarRaioVertical };
