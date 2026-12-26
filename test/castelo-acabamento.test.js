/* ================================================================
   CASTELO — acabamento: o que o jogador PISA e o que a bala ACERTA tem de
   ser o que está desenhado. Node puro, sem navegador.

   1. Torreão: a soleira da porta fica em 1,20 e o piso de dentro em 0,36
      (as duas medidas são do GLB: a peça da fachada começa no vão em 1,20, o
      piso do torreão termina em 0,361). O corpo sobe 0,65 por degrau: quem
      entrava andando só saía pulando (laudo da torre: parado em z −5,97 em
      260 quadros). Aqui o corpo ANDA de dentro para o pátio com a consulta de
      paredes do jogo (criarConsultaParedes, o `collide` do cliente e dos
      bots) e o chão das superfícies do castelo (a regra do groundAt dele).
   2. Bala = desenho. ÂNCORA: os triângulos do GLB do castelo, lidos sem
      three (js/vulcao-solido.js), na posição do jogo (centro, originY), sem
      as folhas do portão (ocultas no jogo). 5 000 retas de fora e de dentro
      para o castelo (a amostra do laudo da torre): a 1ª pedra desenhada e a
      1ª caixa da consulta de paredes têm de concordar a 0,35 m. Antes: 425
      atravessavam pedra (292 nas ameias, 35 no piso do adarve) e 286
      paravam no ar (117 nas torres redondas, de colisor quadrado). Reta
      RENTE: 2 cm fora de um triângulo desenhado, paralela a ele, 0,6 m — a
      caixa nova não pode pará-la (é o que deixa a bala parar no ar com o
      inimigo à vista).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');

const fs = require('node:fs');
const importar = f => import(url.pathToFileURL(path.join(__dirname, '..', 'js', f)).href);

/* a regra do groundAt do castelo (js/castle.js, createCastle): a superfície
   mais alta que não passa de 0,65 m acima dos pés */
function chao(superficies, x, z, y) {
  let g = 0;
  for (const p of superficies) {
    if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
    const top = p.ramp ? (p.heightAt ? p.heightAt(z) : p.y0 + (p.y1 - p.y0) * Math.max(0, Math.min(1, (z - p.z0) / (p.z1 - p.z0)))) : p.y;
    if (top > g && top <= y + 0.65) g = top;
  }
  return g;
}

/* anda em linha reta de (x, z0) para z1, 5 cm por quadro, raio 0,42 e 1,70 de
   altura (o corpo do jogador); devolve onde parou e o maior degrau vencido */
function andar(geo, q, x, y, z0, z1) {
  const O = geo.placement.originY, pos = { x, y: O + y, z: z0 }, passo = Math.sign(z1 - z0) * 0.05;
  let parado = 0, maiorSubida = 0, naSoleira = Infinity;
  for (let i = 0; i < 2000 && parado < 30; i++) {
    const zAntes = pos.z;
    pos.z += passo;
    const g = chao(geo.walkSurfaces, pos.x, pos.z, pos.y);
    maiorSubida = Math.max(maiorSubida, g - pos.y);
    pos.y = g;
    q.empurrar(pos, 0.42, 1.7);
    if (pos.z > -5.5 && pos.z < -4.7) naSoleira = Math.min(naSoleira, pos.y - O);
    parado = Math.abs(pos.z - zAntes) < 0.01 ? parado + 1 : 0;
    if ((z1 - pos.z) * passo <= 0) break;
  }
  return { z: pos.z, y: pos.y - O, maiorSubida, naSoleira };
}

describe('castelo: acabamento', () => {
  let geo, q, P;
  before(async () => {
    const C = await importar('castle.js');
    P = await importar('paredes.js');
    geo = C.castleGeometry({ center: { x: 0, z: 0 }, heightAt: () => 0 });
    q = P.criarConsultaParedes(geo.colliders);
  });

  it('torreão: quem entra andando sai andando, pelo vão inteiro da porta', t => {
    for (const x of [0, -0.7, 0.7]) {
      const sai = andar(geo, q, x, 0.36, -9, 1);
      const entra = andar(geo, q, x, 0.16, 1, -9);
      t.diagnostic(`x ${x}: sai até z ${sai.z.toFixed(2)} (maior degrau ${sai.maiorSubida.toFixed(2)} m), entra até z ${entra.z.toFixed(2)} y ${entra.y.toFixed(2)}`);
      assert.ok(sai.z > 0.9, `x ${x}: quem sai do torreão andando para em z ${sai.z.toFixed(2)}`);
      // a soleira desenhada (GLB) tem topo em 1,20: os pés passam POR CIMA dela, não por dentro
      assert.ok(Math.abs(sai.naSoleira - 1.2) < 0.01, `x ${x}: pés a ${sai.naSoleira.toFixed(2)} m na soleira (desenho: 1,20)`);
      assert.ok(sai.maiorSubida <= 0.25, `x ${x}: degrau de ${sai.maiorSubida.toFixed(2)} m na saída`);
      assert.ok(entra.z < -8.9 && Math.abs(entra.y - 0.36) < 0.01, `x ${x}: quem entra para em z ${entra.z.toFixed(2)}, y ${entra.y.toFixed(2)}`);
    }
  });

  it('torreão: a soleira continua barrando quem anda rente ao chão fora do vão da porta', () => {
    // bicho baixo (0,6 m) no pátio, ao lado dos degraus de fora (x 1,5..5), indo para o torreão
    const O = geo.placement.originY, pos = { x: 3, y: O + 0.16, z: -4 };
    for (let i = 0; i < 60; i++) { pos.z -= 0.05; q.empurrar(pos, 0.3, 0.6); }
    assert.ok(pos.z > -4.66, `o bicho entrou na parede do torreão até z ${pos.z.toFixed(2)}`);
  });

  /* 2. Escada da muralha. ÂNCORA dos degraus: o GLB (35 caixas de 0,18 m,
     topo 0,19·(i+1)); quem sobe pisa nelas, e não numa rampa que deixava o
     pé até 17 cm acima ou 19 cm dentro do degrau. */
  it('escada: sobe do pátio ao adarve com o pé a menos de 5 cm do degrau desenhado', t => {
    const O = geo.placement.originY, x = -14.55;
    let y = O + 0.16, pior = 0, onde = null;
    for (let z = 7.6; z >= -3.5; z -= 0.02) {
      y = chao(geo.walkSurfaces, x, z, y);
      // degrau desenhado sob o pé (GLB): o mais alto cujo piso cobre z
      let topo = null;
      for (let i = 0; i < 35; i++) {
        const zc = 7 - 0.28 * i;
        if (Math.abs(z - zc) <= 0.1575) topo = 0.19 * (i + 1);
      }
      if (topo === null) continue;
      const e = Math.abs(y - O - topo);
      if (e > pior) { pior = e; onde = z; }
    }
    t.diagnostic(`pior distância pé-degrau: ${pior.toFixed(3)} m em z ${onde && onde.toFixed(2)}; chegou a y ${(y - O).toFixed(2)}`);
    assert.ok(pior <= 0.05, `pé a ${pior.toFixed(3)} m do degrau desenhado em z ${onde && onde.toFixed(2)}`);
    // e do patamar para o adarve
    const fim = andar(geo, q, -15.85, 6.86, -3.3, -12);
    assert.ok(fim.z < -11.9 && Math.abs(fim.y - 6.96) < 0.01, `do patamar o corpo para em z ${fim.z.toFixed(2)} y ${fim.y.toFixed(2)}`);
  });

  it('escada: maciça por baixo e com guarda-corpo do lado do pátio', t => {
    const O = geo.placement.originY;
    // quem anda no pátio em direção à escada, debaixo dela, não entra na pedra
    let fundo = -99;
    for (const z of [5, 3, 1, -1, -2.2]) {
      const pos = { x: -12, y: O + 0.16, z };
      for (let i = 0; i < 120; i++) { pos.x -= 0.05; pos.y = chao(geo.walkSurfaces, pos.x, pos.z, pos.y); q.empurrar(pos, 0.42, 1.7); }
      fundo = Math.max(fundo, -13.75 - pos.x);
    }
    // quem está NA escada e anda para o lado do pátio não cai dela
    let fora = -99;
    for (let i = 3; i < 35; i += 4) {
      const zc = 7 - 0.28 * i, pos = { x: -14.55, y: O + 0.19 * (i + 1), z: zc };
      for (let k = 0; k < 80; k++) { pos.x += 0.05; q.empurrar(pos, 0.42, 1.7); }
      fora = Math.max(fora, pos.x - -13.75);
    }
    t.diagnostic(`do pátio o corpo entra ${fundo.toFixed(2)} m na pedra da escada; da escada o centro do corpo passa ${fora.toFixed(2)} m da borda`);
    assert.ok(fundo <= -0.4, `o corpo entrou ${(fundo + 0.42).toFixed(2)} m debaixo da escada`);
    assert.ok(fora <= -0.4, `quem anda para o pátio sai da escada (${fora.toFixed(2)} m)`);
  });

  /* 3. Móvel novo não fecha rota: do portão, a pé, o jogador (r 0,42) e o
     Golem (r 1,5) chegam aos mesmos lugares do pátio de antes. Antes das
     peças novas: jogador 14 392 células de 0,25 m, Golem 11 840. */
  it('pátio: do portão se chega à porta do torreão, ao pé da escada e aos quatro cantos', t => {
    const O = geo.placement.originY, st = 0.25, H = 18.3, n = Math.round(2 * H / st);
    const alcance = r => {
      const vis = new Set([`${Math.round(H / st)},${Math.round((H + 17) / st)}`]), fila = [[Math.round(H / st), Math.round((H + 17) / st)]];
      while (fila.length) {
        const [i, j] = fila.pop();
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const i2 = i + a, j2 = j + b, k = `${i2},${j2}`;
          if (i2 < 0 || j2 < 0 || i2 > n || j2 > n || vis.has(k)) continue;
          const x = -H + i2 * st, z = -H + j2 * st, p = { x, y: O + 0.16, z };
          q.empurrar(p, r, 1.7);
          if (Math.hypot(p.x - x, p.z - z) > 0.02) continue;
          vis.add(k); fila.push([i2, j2]);
        }
      }
      return { n: vis.size, ve: (x, z) => vis.has(`${Math.round((x + H) / st)},${Math.round((z + H) / st)}`) };
    };
    const jog = alcance(0.42), golem = alcance(1.5);
    t.diagnostic(`células alcançáveis: jogador ${jog.n}, Golem ${golem.n}`);
    for (const [nome, x, z] of [['porta do torreão', 0, -2], ['pé da escada', -14.55, 7.6], ['canto do fundo à direita', 14, -14], ['canto do fundo à esquerda', -12.5, -14],
      ['entre a carroça e o portão', -10, 9.5], ['atrás do poço', 13.5, -13.5], ['entre o feno e o torreão', 6, -13]])
      assert.ok(jog.ve(x, z), `o jogador não chega ${nome}`);
    for (const [nome, x, z] of [['à frente do torreão', 0, -2], ['ao canto do fundo à direita', 13, -13], ['ao canto do fundo à esquerda', -12, -13], ['ao lado do poço', 7.5, -8]])
      assert.ok(golem.ve(x, z), `o Golem não chega ${nome}`);
    assert.ok(jog.n >= 14392, `o jogador perdeu pátio: ${jog.n} células`);
    assert.ok(golem.n >= 10000, `o Golem perdeu pátio demais: ${golem.n} células (eram 11 840; o vão debaixo da escada e a volta dos móveis custam ~1 350)`);
  });

  describe('bala = desenho', () => {
    let V, T, g, todas, O;
    before(async () => {
      V = await importar('vulcao-solido.js');
      const m = P.medirSitioCastelo({ center: { x: 0, z: 0 }, heightAt: () => 0 });
      O = m.originY;
      const { tris } = V.lerTriangulosDoGLB(fs.readFileSync(path.join(__dirname, '..', 'assets', 'models', 'boss-castle.v2.optimized.glb')));
      const fica = [];
      for (let t = 0; t < tris.length; t += 9) {
        let porta = true;   // folhas do portão: ocultas no jogo (prepareModel)
        for (let c = 0; c < 3; c++) if (!(Math.abs(tris[t + c * 3]) < 2.31 && tris[t + c * 3 + 2] > 16.2 && tris[t + c * 3 + 1] < 7.05)) porta = false;
        if (!porta) for (let k = 0; k < 9; k++) fica.push(tris[t + k] + (k % 3 === 1 ? O : 0));
      }
      // + o que a malha da fundação desenha (escada maciça), menos o vazado (guarda-corpo)
      const C = await importar('castle.js');
      for (const b of C.acabamentoDoCastelo()) {
        if (b.vazado) continue;
        const c = Math.cos(b.giroX || 0), sn = Math.sin(b.giroX || 0), cz = Math.cos(b.giroZ || 0), sz = Math.sin(b.giroZ || 0);
        const v = (i, j, k) => {
          const x = i * b.sx / 2, y0 = j * b.sy / 2, z0 = k * b.sz / 2, y = y0 * c - z0 * sn, z = y0 * sn + z0 * c;   // giro em x, depois em z
          return [b.x + x * cz - y * sz, O + b.y + x * sz + y * cz, b.z + z];
        };
        for (const [eixo, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
          const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, bb]) => (eixo === 0 ? v(s, a, bb) : eixo === 1 ? v(a, s, bb) : v(a, bb, s)));
          fica.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
        }
      }
      T = Float64Array.from(fica);
      g = V.gradeDeTriangulos(T, 1);
      todas = P.paredesDoCastelo(m);
    });

    it('5 000 retas: a bala para onde a pedra está desenhada', t => {
      const q = P.criarConsultaParedes(todas);
      let s = 12345; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
      let n = 0, passa = 0, ar = 0;
      const ex = { passa: [], ar: [] }, ponto = (o, dx, dy, dz, t) => [o.x + dx * t, o.y + dy * t - O, o.z + dz * t].map(v => +v.toFixed(2)).join(' ');
      for (let i = 0; i < 5000; i++) {
        const a = r() * 6.283, d = i % 2 ? 24 + r() * 14 : r() * 13;
        const o = { x: Math.cos(a) * d, y: O + 1.2 + r() * 9, z: Math.sin(a) * d };
        const al = { x: (r() * 2 - 1) * 18, y: O + 0.3 + r() * 10, z: (r() * 2 - 1) * 18 };
        let dx = al.x - o.x, dy = al.y - o.y, dz = al.z - o.z; const L = Math.hypot(dx, dy, dz); dx /= L; dy /= L; dz /= L;
        if (q.contem(o)) continue;   // atirador dentro da parede
        const far = L + 6, td = V.retaNoVulcao(g, o.x, o.y, o.z, dx, dy, dz, far), tw = q.raio(o, { x: dx, y: dy, z: dz }, far);
        if (td < 0.4 || tw < 0.05 || (!Number.isFinite(td) && !(tw < far))) continue;
        n++;
        const tt = tw < far ? tw : Infinity;
        if (Math.abs(tt - td) < 0.35) continue;
        if (tt > td) { passa++; if (ex.passa.length < 4) ex.passa.push(ponto(o, dx, dy, dz, td)); } else { ar++; if (ex.ar.length < 4) ex.ar.push(ponto(o, dx, dy, dz, tt)); }
      }
      t.diagnostic(`${n} retas: ${passa} atravessam pedra desenhada (ex. ${ex.passa.join(' | ')}), ${ar} param no ar (ex. ${ex.ar.join(' | ')})`);
      assert.ok(n > 3500, `cenário: só ${n} retas`);
      assert.ok(passa / n <= 0.02, `${passa} de ${n} retas atravessam pedra desenhada`);
      assert.ok(ar / n <= 0.01, `${ar} de ${n} retas param no ar`);
    });

    it('reta rente (2 cm) à pedra desenhada não para nas caixas novas', t => {
      const novas = new Set(P.pecasDoCastelo().map(p => p.part).concat(['front-tower-left', 'front-tower-right']));
      const q = P.criarConsultaParedes(todas), qn = P.criarConsultaParedes(todas.filter(w => novas.has(w.part)));
      // dentro do desenho: paridade das faces acima do ponto
      const dentro = o => {
        let k = 0;
        for (let i = 0; i < T.length; i += 9) {
          const ax = T[i], az = T[i + 2], bx = T[i + 3], bz = T[i + 5], cx = T[i + 6], cz = T[i + 8];
          const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-12) continue;
          const l0 = ((bz - cz) * (o.x - cx) + (cx - bx) * (o.z - cz)) / d, l1 = ((cz - az) * (o.x - cx) + (ax - cx) * (o.z - cz)) / d, l2 = 1 - l0 - l1;
          if (l0 >= 0 && l1 >= 0 && l2 >= 0 && l0 * T[i + 1] + l1 * T[i + 4] + l2 * T[i + 7] > o.y) k++;
        }
        return k % 2 === 1;
      };
      let s = 777; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
      const nt = T.length / 9; let n = 0, ar = 0; const ex = [];
      for (let k = 0; k < 40000 && n < 6000; k++) {
        const i = Math.floor(r() * nt) * 9;
        const e1 = [T[i + 3] - T[i], T[i + 4] - T[i + 1], T[i + 5] - T[i + 2]], e2 = [T[i + 6] - T[i], T[i + 7] - T[i + 1], T[i + 8] - T[i + 2]];
        const nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const L = Math.hypot(...nn); if (L < 0.02) continue;
        const nv = nn.map(v => v / L);
        let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const p = [0, 1, 2].map(c => T[i + c] + e1[c] * u + e2[c] * v);
        if (p[1] - O < 0.2) continue;   // chão do pátio
        let tg = [nv[1], -nv[0], 0]; if (Math.hypot(...tg) < 0.3) tg = [0, nv[2], -nv[1]];
        const tl = Math.hypot(...tg); tg = tg.map(x => x / tl);
        const ang = r() * Math.PI * 2, bt = [nv[1] * tg[2] - nv[2] * tg[1], nv[2] * tg[0] - nv[0] * tg[2], nv[0] * tg[1] - nv[1] * tg[0]];
        const d = tg.map((x, c) => x * Math.cos(ang) + bt[c] * Math.sin(ang));
        for (const lado of [1, -1]) {
          const o = { x: p[0] + nv[0] * 0.02 * lado - d[0] * 0.3, y: p[1] + nv[1] * 0.02 * lado - d[1] * 0.3, z: p[2] + nv[2] * 0.02 * lado - d[2] * 0.3 };
          if (q.contem(o) || dentro(o) || V.retaNoVulcao(g, o.x, o.y, o.z, d[0], d[1], d[2], 0.6) <= 0.6) continue;
          n++;
          if (qn.raio(o, { x: d[0], y: d[1], z: d[2] }, 0.6) <= 0.6) { ar++; if (ex.length < 6) ex.push([o.x, o.y - O, o.z].map(v => +v.toFixed(2)).join(' ')); }
        }
      }
      t.diagnostic(`${n} retas rentes: ${ar} param nas caixas novas (ex. ${ex.join(' | ')})`);
      assert.ok(n > 5000, `cenário: só ${n} retas rentes`);
      assert.ok(ar / n <= 0.02, `${ar} de ${n} retas rentes param no ar nas caixas novas`);
    });
  });
});
