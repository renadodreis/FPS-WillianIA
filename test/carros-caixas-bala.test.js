/* ================================================================
   AS CAIXAS DE BALA DOS CARROS SÃO O DESENHO.

   Buggy, esportivo e caminhão tinham uma caixa só, do para-choque ao teto. A
   do caminhão ia a 2,14 m de altura em cima do capô, que para em 0,4: inimigo
   inteiro à vista, retícula branca e bala parando no ar (reticula-tela, caso
   do caminhão).

   Âncora: os TRIÂNGULOS desenhados no jogo, reta a reta, nas 8 direções, em pé
   e agachado. Reta que passa a 2 cm de tudo segue; reta que bate no desenho é
   barrada. O mesmo tiro, refeito em Node com o módulo que o servidor e os bots
   importam, para no mesmo lugar.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

const PORT = 28204;
const TIPOS = ['buggy', 'esportivo', 'caminhao'];

describe('as caixas de bala dos carros × o desenho', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, VV;
  const medida = {};
  before(async () => {
    VV = await import('../js/veiculo-vida.js');
    h = await bootGame({ port: PORT });
    for (const tipo of TIPOS) medida[tipo] = await h.play(async tipo => {
      const G = window.__game, T = window.__MP.THREE;
      await G.Car.ready;
      const it = G.Veiculos.itens.find(i => i.tipo === tipo), g = it.grupo, chao = -G.Veiculos.TIPOS[tipo].acimaDoChao;
      /* roda na pose calibrada (js/car.js, cfg.wheelsVis): a caixa é fixa no chassi, e a
         suspensão mexe a roda até 5 cm no carro parado em terreno inclinado */
      it.ref.visualWheels.forEach((roda, i) => { const [x, y, z] = it.ref.cfg.wheelsVis[i]; roda.position.set(x, y + it.ref.cfg.comDrop, z); roda.quaternion.identity(); });
      g.updateMatrixWorld(true);
      const M = new T.Matrix4().compose(g.position, g.quaternion, new T.Vector3(1, 1, 1)), inv = M.clone().invert(), v = new T.Vector3();
      const tri = [];
      g.traverse(o => {
        if (!o.isMesh || !o.userData.importedCarModel) return;
        const p = o.geometry.attributes.position, ix = o.geometry.index;
        for (let i = 0; i < (ix ? ix.count : p.count); i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld).applyMatrix4(inv); tri.push(v.x, v.y, v.z); }
      });
      const lo = [9, 9, 9], hi = [-9, -9, -9];
      tri.forEach((q, i) => { lo[i % 3] = Math.min(lo[i % 3], q); hi[i % 3] = Math.max(hi[i % 3], q); });
      const bate = (o, d) => {   // Möller–Trumbore, conta deste teste
        for (let i = 0; i < tri.length; i += 9) {
          const ax = tri[i], ay = tri[i + 1], az = tri[i + 2], ex = tri[i + 3] - ax, ey = tri[i + 4] - ay, ez = tri[i + 5] - az;
          const fx = tri[i + 6] - ax, fy = tri[i + 7] - ay, fz = tri[i + 8] - az;
          const px = d[1] * fz - d[2] * fy, py = d[2] * fx - d[0] * fz, pz = d[0] * fy - d[1] * fx, det = ex * px + ey * py + ez * pz;
          if (Math.abs(det) < 1e-12) continue;
          const tx = o[0] - ax, ty = o[1] - ay, tz = o[2] - az, a = (tx * px + ty * py + tz * pz) / det;
          if (a < 0 || a > 1) continue;
          const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, b = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
          if (b >= 0 && a + b <= 1 && (fx * qx + fy * qy + fz * qz) / det > 0) return true;
        }
        return false;
      };
      const retas = [], LONGE = 11;
      for (let k = 0; k < 8; k++) for (const olho of [1.62, 1.0]) {
        const az = k * Math.PI / 4, o = [Math.cos(az) * LONGE, chao + olho, Math.sin(az) * LONGE];
        const largo = Math.abs(Math.sin(az)) * hi[0] + Math.abs(Math.cos(az)) * hi[2] + 0.15;
        for (let a = -largo; a <= largo; a += 0.17) for (let y = chao + 0.05; y <= hi[1] + 0.25; y += 0.11) {
          const alvo = [-Math.sin(az) * a, y, Math.cos(az) * a], d = alvo.map((q, e) => q - o[e]), len = Math.hypot(...d);
          for (let e = 0; e < 3; e++) d[e] /= len;
          const hz = Math.hypot(d[0], d[2]), lado = [-d[2] / hz, 0, d[0] / hz], cima = [-d[1] * d[0] / hz, hz, -d[1] * d[2] / hz];
          const anel = r => [0, 1, 2, 3, 4, 5, 6, 7].map(q => bate(o.map((c, e) => c + r * (lado[e] * Math.cos(q * Math.PI / 4) + cima[e] * Math.sin(q * Math.PI / 4))), d));
          const batem = bate(o, d), perto = anel(0.02);
          const classe = !batem && !perto.includes(true) ? 'livre' : batem && !perto.includes(false) ? 'dentro' : 'borda';
          const O = new T.Vector3(...o).applyMatrix4(M), D = new T.Vector3(...d).transformDirection(M);
          const max = 2 * LONGE, r = G.Veiculos.raio(O, D, max);
          const parou = r && r.alvo === it ? r.t : null;
          retas.push({ k, olho, classe, alvo: alvo.map(q => +q.toFixed(2)), parou, fundo: batem && parou === null && anel(0.08).every(Boolean), o: O.toArray(), d: D.toArray(), max });
        }
      }
      return { retas, tri: tri.length / 9, pose: { x: g.position.x, y: g.position.y, z: g.position.z, q: g.quaternion.toArray() } };
    }, tipo);
  });
  after(async () => { if (h) await h.close(); });

  for (const tipo of TIPOS) it(`${tipo}: a bala não para no ar, e o que está desenhado barra`, t => {
    const { retas, tri } = medida[tipo];
    const livres = retas.filter(r => r.classe === 'livre'), dentro = retas.filter(r => r.classe === 'dentro');
    const noAr = livres.filter(r => r.parou !== null), furou = dentro.filter(r => r.parou === null), fundo = retas.filter(r => r.fundo);
    t.diagnostic(`${tipo}: ${tri} triângulos · ${livres.length} retas livres, ${noAr.length} param no ar · ${dentro.length} batem no desenho, ${furou.length} passam (${fundo.length} a mais de 8 cm da borda)`);
    for (let k = 0; k < 8; k++) for (const olho of [1.62, 1.0]) for (const l of [livres, dentro]) {
      const n = l.filter(r => r.k === k && r.olho === olho).length;
      assert.ok(n >= 20, `cenário: direção ${k}, olho a ${olho} m, só ${n} retas`);
    }
    assert.equal(noAr.length, 0, `${noAr.length} de ${livres.length} retas livres param no ar, as primeiras mirando ${noAr.slice(0, 12).map(r => `[${r.alvo}] da direção ${r.k}`).join(' ')}`);
    assert.ok(furou.length <= dentro.length * 0.03, `${furou.length} de ${dentro.length} retas atravessam o desenho`);
    assert.ok(fundo.length <= dentro.length * 0.002, `${fundo.length} retas atravessam a mais de 8 cm da borda`);
  });

  it('servidor e bots param a mesma bala no mesmo lugar', () => {
    for (const tipo of TIPOS) {
      const { retas, pose } = medida[tipo], [x, y, z, w] = pose.q;
      let pior = 0;
      for (const r of retas) {
        const [ox, oy, oz] = r.o, [dx, dy, dz] = r.d;
        const n = VV.raioNoVeiculo({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }, r.max, { x: pose.x, y: pose.y, z: pose.z, q: { x, y, z, w } }, tipo);
        assert.equal(Number.isFinite(n), r.parou !== null, `${tipo}: o jogo ${r.parou === null ? 'deixou passar' : 'parou'} e o módulo não`);
        if (r.parou !== null) pior = Math.max(pior, Math.abs(n - r.parou));
      }
      assert.ok(pior < 1e-6, `${tipo}: ${pior} m de diferença`);
    }
  });
});
