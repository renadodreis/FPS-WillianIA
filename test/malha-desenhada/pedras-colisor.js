/* ================================================================
   PEDRA — o colisor é a pedra que se VÊ.

   A pedra é um icosaedro deformado (ruído ±28 %, achatado em y), escalado
   (s·scX, s, s·scZ) com scX/scZ entre 0,8 e 1,3, inclinado até ±0,3 rad e
   afundado 0,3·s no chão (game.js / js/obstaculos.js). O colisor era um
   círculo de 0,8·s no centro — a bala parava a 0,72·s, e a pedra desenhada
   vai de ~0,6·s a 1,66·s conforme o eixo: a borda que se vê não segurava
   bala, e o bot via e atirava através dela. No campo aberto, a pedra é A
   cobertura.

   ÂNCORA independente do colisor: a MALHA desenhada (a InstancedMesh das
   pedras). Para cada pedra sólida, varreduras de retas horizontais
   paralelas (5 cm) de oito lados, em alturas do chão até o topo; o
   `Raycaster` dá a silhueta da pedra em cada varredura e o `rayBlockedAt`
   do produto (o do tiro) dá a do que barra a bala. Mede-se trecho a trecho:
   pedra sem colisor, colisor sem pedra, erro do centro e da largura.

   A pedra BAIXA (escala y ≤ 1,1: até ~0,6 m do chão e 1,6 m de raio, mais
   da metade das pedras do mapa) não tinha nada: a bala, a visada do bot, o pé
   do jogador e a roda do carro passavam por dentro dela (medido no jogo, semente
   424242: 1 530 de 1 533 retas, sola até 0,70 m e roda até 0,60 m dentro da
   pedra desenhada). Agora a bala para na malha dela, o pé pisa na superfície
   de cima e a roda sobe nela. As mesmas varreduras na pedra baixa, e o pé e a
   roda medidos contra a MALHA desenhada (o `Raycaster` de cima para baixo).

   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

const PASSO = 0.05;
const PEDRAS = 16;
const BAIXAS = 16;
const ALTA_DO_CHAO = 0.35;   // pedra baixa que conta: o topo desenhado a mais de 35 cm do chão

/* A subida é a de test/malha-desenhada.test.js: `ctx.h`, a página dividida. */
module.exports = ctx => describe('pedra: o colisor é a pedra desenhada', () => {
  let h, r, rb, corpo;
  /* AUTOCONTIDA: as varreduras de silhueta. `baixas`: as pedras sem corpo de antes (escala y ≤ 1,1) */
  const varrer = (nPedras, passo, baixas, altaDoChao) => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, QA = window.QA, scene = MP.scene;
      let rochas = null;
      scene.traverse(o => { if (o.isInstancedMesh && o.geometry.type === 'IcosahedronGeometry' && o.count > 100) rochas = o; });   // são 209; os cacos do chefe e a poeira do rojão têm a mesma forma
      const vizinhos = (x, z, raio) => {
        const out = [];
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
          for (const o of G.obstaclesNear(x + i * 16, z + j * 16)) if (Math.hypot(o.x - x, o.z - z) < raio && !out.includes(o)) out.push(o);
        }
        return out;
      };
      /* pedras SÓLIDAS (escala y > 1,1) — ou as baixas —, longe de construção e de outro obstáculo */
      const m4 = new T.Matrix4(), pos = new T.Vector3(), q = new T.Quaternion(), esc = new T.Vector3();
      rochas.computeBoundingSphere();
      const rcT = new T.Raycaster(), oT = new T.Vector3(), BAIXO = new T.Vector3(0, -1, 0);
      const topoEm = (i, x, z) => {   // o topo da pedra DESENHADA i em (x, z)
        oT.set(x, 300, z); rcT.set(oT, BAIXO); rcT.near = 0; rcT.far = 600;
        const hs = rcT.intersectObject(rochas, false).filter(hh => hh.instanceId === i);
        return hs.length ? hs[0].point.y : -Infinity;
      };
      const escolhidas = [];
      for (let i = 0; i < rochas.count && escolhidas.length < nPedras; i++) {
        rochas.getMatrixAt(i, m4); m4.decompose(pos, q, esc);
        if (baixas ? esc.y > 1.1 : esc.y <= 1.1) continue;
        const raio = Math.max(esc.x, esc.z) * 1.5;
        if (G.Structures.sites.some(s => Math.hypot(s.x - pos.x, s.z - pos.z) < s.r + 12)) continue;
        if (vizinhos(pos.x, pos.z, raio + 8).some(o => o.sourceId !== 'rock' || Math.hypot(o.x - pos.x, o.z - pos.z) > raio + 1)) continue;
        let alto = -Infinity;
        if (baixas) for (let a = -raio; a <= raio; a += 0.1) for (let b = -raio; b <= raio; b += 0.1) alto = Math.max(alto, topoEm(i, pos.x + a, pos.z + b));
        if (baixas && !(alto - MP.heightAt(pos.x, pos.z) > altaDoChao)) continue;
        escolhidas.push({ i, x: pos.x, y: pos.y, z: pos.z, s: esc.y, raio, alto });
      }
      const rc = new T.Raycaster(), o = new T.Vector3(), d = new T.Vector3();
      const res = { pedras: escolhidas.length, escolhidas, varreduras: 0, trechosMalha: 0, semColisor: [], semPedra: [], erroCentro: [], erroLargura: [] };
      for (const p of escolhidas) {
        QA.reset(p.x + p.raio + 6, p.z + 2);
        QA.tick(5);
        rochas.computeBoundingSphere();                    // a esfera da InstancedMesh fica em cache (ver arvores-colisor)
        const chao = MP.heightAt(p.x, p.z), topo = baixas ? p.alto : p.y + p.s * 0.95;
        const alcance = p.raio + 3, meia = p.raio + 0.5;
        for (let k = 0; k < 8; k++) {
          const a = k * Math.PI / 4 + 0.21, ux = Math.cos(a), uz = Math.sin(a);
          for (let ya = chao + (baixas ? 0.12 : 0.25); ya < topo - (baixas ? 0.05 : 0.1); ya += baixas ? 0.1 : 0.3) {
            const linha = [];
            for (let lat = -meia; lat <= meia + 1e-9; lat += passo) {
              const ax = p.x - ux * alcance - uz * lat, az = p.z - uz * alcance + ux * lat;
              const bx = p.x + ux * alcance - uz * lat, bz = p.z + uz * alcance + ux * lat;
              o.set(ax, ya, az); d.set(bx - ax, 0, bz - az);
              const len = d.length(); d.multiplyScalar(1 / len);
              let ok = true;
              for (let s = 0; s <= len && ok; s += 0.2) if (ya - MP.heightAt(ax + d.x * s, az + d.z * s) < 0.05) ok = false;
              if (ok && G.Structures.rayHit(o, d, len) < len) ok = false;
              if (!ok) { linha.push(null); continue; }
              rc.set(o, d); rc.near = 0; rc.far = len;
              const hs = rc.intersectObject(rochas, false).filter(hh => hh.instanceId === p.i);
              const tM = hs.length ? hs[0].distance : Infinity;
              const rb = MP.rayBlockedAt(o, d, len);
              linha.push({ lat, tM, tB: rb < len - 1e-6 ? rb : Infinity });
            }
            res.varreduras++;
            const trechos = chave => {
              const out = [];
              let cur = null;
              for (const pt of linha) {
                const tt = pt && pt[chave];
                if (pt && Number.isFinite(tt) && cur && Math.abs(tt - cur.t) < 0.6) { cur.l1 = pt.lat; cur.t = tt; continue; }
                if (cur) out.push(cur);
                cur = pt && Number.isFinite(tt) ? { l0: pt.lat, l1: pt.lat, t: tt } : null;
              }
              if (cur) out.push(cur);
              return out;
            };
            const tm = trechos('tM'), tb = trechos('tB');
            res.trechosMalha += tm.length;
            /* uma faixa de bala pode cobrir mais de uma silhueta (pedra com
               reentrância vira dois trechos na malha): o par não é exclusivo */
            const usados = new Set();
            for (const m of tm) {
              let par = -1;
              for (let i = 0; i < tb.length; i++) {
                if (tb[i].l1 >= m.l0 - 1e-9 && tb[i].l0 <= m.l1 + 1e-9 && Math.abs(tb[i].t - m.t) < 0.8) { par = i; break; }
              }
              const larg = m.l1 - m.l0 + passo;
              if (par < 0) { if (larg > 0.1 + 1e-9) res.semColisor.push({ larg: +larg.toFixed(2), s: +p.s.toFixed(2), alt: +(ya - chao).toFixed(2) }); continue; }
              usados.add(par);
              const b = tb[par];
              res.erroCentro.push(Math.abs((b.l0 + b.l1) / 2 - (m.l0 + m.l1) / 2));
              res.erroLargura.push((m.l1 - m.l0) - (b.l1 - b.l0));   // > 0: a pedra desenhada é mais LARGA que o que barra
            }
            tb.forEach((b, i) => {
              const larg = b.l1 - b.l0 + passo;
              if (!usados.has(i) && larg > 0.1 + 1e-9) res.semPedra.push({ larg: +larg.toFixed(2), s: +p.s.toFixed(2), alt: +(ya - chao).toFixed(2) });
            });
          }
        }
      }
      return res;
  };
  /* AUTOCONTIDA: o PÉ e a RODA nas pedras baixas. O jogador anda por cima (W, olhando para +X) e,
     a cada quadro, mede-se quanto a pedra desenhada passa acima da sola; o buggy cruza a 30 km/h
     com a roda esquerda na linha do centro e mede-se o ponto onde o raio de cada roda tocou contra
     a pedra desenhada naquele (x, z) */
  const andarPorCima = (lista) => {
    const G = window.__game, MP = window.__MP, T = MP.THREE, QA = window.QA;
    let rochas = null;
    MP.scene.traverse(o => { if (o.isInstancedMesh && o.geometry.type === 'IcosahedronGeometry' && o.count > 100) rochas = o; });
    rochas.computeBoundingSphere();
    const rc = new T.Raycaster(), o = new T.Vector3(), BAIXO = new T.Vector3(0, -1, 0);
    const topoEm = (i, x, z) => {
      o.set(x, 300, z); rc.set(o, BAIXO); rc.near = 0; rc.far = 600;
      const hs = rc.intersectObject(rochas, false).filter(hh => hh.instanceId === i);
      return hs.length ? hs[0].point.y : -Infinity;
    };
    const pe = [], roda = [];
    for (const p of lista.slice(0, 6)) {
      const L = p.raio + 3;
      QA.reset(p.x - L, p.z);
      QA.tick(5);
      let fundo = 0, sobre = 0, subiu = 0;
      for (let f = 0; f < 300 && MP.player.pos.x < p.x + L; f++) {
        MP.camera.position.set(MP.player.pos.x, MP.player.pos.y + 1.62, MP.player.pos.z);
        MP.camera.lookAt(MP.player.pos.x + 50, MP.player.pos.y + 1.62, MP.player.pos.z);
        G.keys.KeyW = true;
        QA.tick(1);
        const P = MP.player.pos, topo = topoEm(p.i, P.x, P.z);
        if (topo > -Infinity) { sobre++; fundo = Math.max(fundo, topo - P.y); }
        subiu = Math.max(subiu, P.y - MP.heightAt(P.x, P.z));
      }
      QA.clearInput();
      pe.push({ x: +p.x.toFixed(1), z: +p.z.toFixed(1), alto: +(p.alto - MP.heightAt(p.x, p.z)).toFixed(2), sobre, fundo: +fundo.toFixed(3), subiu: +subiu.toFixed(2), passou: MP.player.pos.x > p.x + p.raio });
    }
    /* o carro: de um rumo com pista DIRIGÍVEL e livre (a pedra no meio de uma encosta de 25° segura
       o carro como seguraria sem ela: aqui se mede a pedra, não o morro) */
    const v = G.Car.vehicles.find(c => c.cfg.name === 'BUGGY'), cb = v.chassisBody, meia = Math.abs(v.vehicle.wheelInfos[0].chassisConnectionPointLocal.z);
    const antes = { p: cb.position.clone(), q: cb.quaternion.clone(), atual: G.Car.atual };   // a página é dividida: o carro volta para onde estava
    for (const p of lista) {
      if (roda.length >= 6) break;
      let rumo = null;
      for (let k = 0; k < 8 && !rumo; k++) {
        const a = k * Math.PI / 4, fx = Math.cos(a), fz = -Math.sin(a), lx = -fz, lz = fx;   // o carro olha +X: rumo a é (cos a, −sen a)
        let ok = true;
        for (let d = -16; d <= p.raio + 6 && ok; d += 1) for (const l of [-2.2, 0, 2.2]) {
          const px = p.x + fx * d + lx * (l + meia), pz = p.z + fz * d + lz * (l + meia), su = G.surfaceAt(px, pz);
          ok = su.driveable && su.height > MP.WATER_LEVEL + 1
            && !G.obstaclesNear(px, pz).some(q => Math.hypot(q.x - p.x, q.z - p.z) > 0.01 && Math.hypot(q.x - px, q.z - pz) < q.r + 1.6)
            && !G.Structures.walls.some(w => !w.noCollide && px > w.x0 - 2 && px < w.x1 + 2 && pz > w.z0 - 2 && pz < w.z1 + 2);
          if (!ok) break;
        }
        if (ok) rumo = { a, fx, fz, lx, lz };
      }
      if (!rumo) continue;
      const x0 = p.x - rumo.fx * 16 + rumo.lx * meia, z0 = p.z - rumo.fz * 16 + rumo.lz * meia, kmh = 30;
      QA.reset(x0 - rumo.lx * 6, z0 - rumo.lz * 6);
      G.Car.setCur(v);
      cb.position.set(x0, MP.heightAt(x0, z0) + 1.3, z0);   // a roda esquerda na linha do centro da pedra
      cb.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), rumo.a);
      cb.velocity.set(0, 0, 0); cb.angularVelocity.set(0, 0, 0); cb.wakeUp();
      for (let i = 0; i < 60; i++) QA.tick(1);
      cb.velocity.set(rumo.fx * kmh / 3.6, 0, rumo.fz * kmh / 3.6);
      G.state.driving = true;
      let fundo = 0, naPedra = 0, avan = -Infinity;
      for (let f = 0; f < 360 && avan < p.raio + 5; f++) {
        G.keys.KeyW = cb.velocity.x * rumo.fx + cb.velocity.z * rumo.fz < kmh / 3.6;
        QA.tick(1);
        avan = (cb.position.x - p.x) * rumo.fx + (cb.position.z - p.z) * rumo.fz;
        for (const w of v.vehicle.wheelInfos) {
          if (!w.raycastResult.hasHit) continue;
          const hp = w.raycastResult.hitPointWorld, topo = topoEm(p.i, hp.x, hp.z);
          if (topo === -Infinity) continue;
          naPedra++;
          fundo = Math.max(fundo, topo - hp.y);
        }
      }
      G.keys.KeyW = false; G.state.driving = false;
      roda.push({ x: +p.x.toFixed(1), z: +p.z.toFixed(1), naPedra, fundo: +fundo.toFixed(3), passou: avan > p.raio + 2 });
    }
    cb.position.copy(antes.p); cb.quaternion.copy(antes.q); cb.velocity.set(0, 0, 0); cb.angularVelocity.set(0, 0, 0);
    if (antes.atual) G.Car.setCur(antes.atual);
    QA.clearInput(); QA.tick(30);
    if (Math.hypot(cb.position.x - antes.p.x, cb.position.z - antes.p.z) > 0.5) throw new Error('o carro não voltou para a vaga');
    /* a caixa de cada corpo de pedra baixa (o heightfield do cannon-es vem com o espaço inteiro):
       quanto ela passa da pedra que ele representa, no pior caso */
    let caixaSobra = 0, corpos = 0;
    for (const b of MP.world.bodies) {
      if (!b.userData || b.userData.sourceId !== 'rock-seixo') continue;
      corpos++;
      const lo = b.aabb.lowerBound, hi = b.aabb.upperBound;
      caixaSobra = Math.max(caixaSobra, hi.x - lo.x, hi.z - lo.z, hi.y - lo.y);
    }
    return { pe, roda, corpos, caixaSobra: String(caixaSobra) };   // Infinity não atravessa o JSON
  };
  before(async () => {
    h = ctx.h;
    r = await h.play(varrer, PEDRAS, PASSO, false, 0);
    rb = await h.play(varrer, BAIXAS, PASSO, true, ALTA_DO_CHAO);
    corpo = await h.play(andarPorCima, rb.escolhidas);
  });

  const pct = (l, q) => { if (!l.length) return 0; const s = l.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };

  it('onde a pedra aparece a bala para, e onde não aparece ela passa (silhueta por fatia)', t => {
    const ec = pct(r.erroCentro, 0.9), elMais = pct(r.erroLargura, 0.9), elMenos = -pct(r.erroLargura.map(v => -v), 0.9);
    t.diagnostic(`${r.pedras} pedras, ${r.varreduras} varreduras, ${r.trechosMalha} silhuetas; pedra sem colisor ${r.semColisor.length}, ` +
      `colisor sem pedra ${r.semPedra.length}; erro p90 do centro ${ec.toFixed(3)} m; largura desenhada − barrada: p90 ${elMais.toFixed(3)} m, p10 ${elMenos.toFixed(3)} m` +
      (r.semColisor[0] ? ` — ex. sem colisor ${JSON.stringify(r.semColisor[0])}` : '') + (r.semPedra[0] ? ` — ex. sem pedra ${JSON.stringify(r.semPedra[0])}` : ''));
    assert.ok(r.pedras >= 8 && r.trechosMalha >= 150, `cenário: ${r.pedras} pedras, ${r.trechosMalha} silhuetas`);
    assert.ok(r.semColisor.length <= r.trechosMalha * 0.03, `pedra desenhada sem colisor em ${r.semColisor.length} de ${r.trechosMalha} silhuetas`);
    assert.ok(r.semPedra.length <= r.trechosMalha * 0.03, `colisor sem pedra desenhada em ${r.semPedra.length} silhuetas`);
    assert.ok(ec <= 0.15, `o colisor está deslocado da pedra: erro p90 do centro ${ec.toFixed(3)} m`);
    assert.ok(elMais <= 0.3, `a pedra desenhada é mais larga que o que barra: p90 ${elMais.toFixed(3)} m`);
    assert.ok(elMenos >= -0.1, `o que barra é mais largo que a pedra desenhada: p10 ${elMenos.toFixed(3)} m`);
  });

  it('a pedra BAIXA (sem corpo antes) segura a bala onde aparece, e só onde aparece', t => {
    const ec = pct(rb.erroCentro, 0.9), elMais = pct(rb.erroLargura, 0.9), elMenos = -pct(rb.erroLargura.map(v => -v), 0.9);
    t.diagnostic(`${rb.pedras} pedras baixas, ${rb.varreduras} varreduras, ${rb.trechosMalha} silhuetas; pedra sem colisor ${rb.semColisor.length}, ` +
      `colisor sem pedra ${rb.semPedra.length}; erro p90 do centro ${ec.toFixed(3)} m; largura desenhada − barrada: p90 ${elMais.toFixed(3)} m, p10 ${elMenos.toFixed(3)} m` +
      (rb.semColisor[0] ? ` — ex. sem colisor ${JSON.stringify(rb.semColisor[0])}` : ''));
    assert.ok(rb.pedras >= 6 && rb.trechosMalha >= 60, `cenário: ${rb.pedras} pedras baixas, ${rb.trechosMalha} silhuetas`);
    assert.ok(rb.semColisor.length <= rb.trechosMalha * 0.03, `pedra baixa desenhada sem colisor em ${rb.semColisor.length} de ${rb.trechosMalha} silhuetas`);
    assert.ok(rb.semPedra.length <= rb.trechosMalha * 0.03, `colisor sem pedra desenhada em ${rb.semPedra.length} silhuetas`);
    assert.ok(ec <= 0.15, `o colisor está deslocado da pedra: erro p90 do centro ${ec.toFixed(3)} m`);
    assert.ok(elMais <= 0.3 && elMenos >= -0.1, `largura desenhada − barrada: p90 ${elMais.toFixed(3)} m, p10 ${elMenos.toFixed(3)} m`);
  });

  it('o pé PISA na pedra baixa: a sola não entra na pedra desenhada', t => {
    t.diagnostic(JSON.stringify(corpo.pe));
    assert.ok(corpo.pe.length >= 4 && corpo.pe.every(p => p.sobre >= 10), `cenário: ${JSON.stringify(corpo.pe)}`);
    for (const p of corpo.pe) {
      assert.ok(p.fundo <= 0.03, `a sola entrou ${p.fundo} m na pedra de ${p.alto} m em (${p.x}, ${p.z})`);
      assert.ok(p.passou, `o jogador não passou pela pedra baixa em (${p.x}, ${p.z}): ela não é parede`);
    }
  });

  it('a roda SOBE na pedra baixa: o ponto de apoio não entra na pedra desenhada, e o carro passa', t => {
    t.diagnostic(JSON.stringify(corpo.roda));
    assert.ok(corpo.roda.length >= 4 && corpo.roda.every(p => p.naPedra >= 4), `cenário: ${JSON.stringify(corpo.roda)}`);
    for (const p of corpo.roda) {
      assert.ok(p.fundo <= 0.03, `a roda apoiou ${p.fundo} m dentro da pedra em (${p.x}, ${p.z})`);
      assert.ok(p.passou, `o carro parou na pedra baixa em (${p.x}, ${p.z})`);
    }
  });

  it('o corpo da roda na pedra baixa tem a caixa da pedra, não o espaço inteiro (todo raio do mundo o abriria)', t => {
    const lado = Number(corpo.caixaSobra);
    t.diagnostic(`${corpo.corpos} corpos; maior lado da caixa ${lado.toFixed(2)} m`);
    assert.ok(corpo.corpos >= 50, `cenário: ${corpo.corpos} corpos de pedra baixa`);
    assert.ok(lado < 10, `a caixa de um corpo de pedra baixa tem ${lado} m de lado`);
  });
});
