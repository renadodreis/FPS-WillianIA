/* ================================================================
   O CARRO NÃO FICA PRESO NUM VÃO DAS PARADAS (js/paradas.js).
   O carro que entra de ponta num vão só um pouco mais comprido que ele (parede de
   um lado, fardo, caminhão estacionado ou esteio do outro) não vira mais: cada ré
   e cada frente encosta, e a manobra de três pontos não ganha ângulo. No celeiro
   eram quatro vãos assim (de 4,2 a 5,6 m): entre o portão e o caminhão na vaga,
   entre a parede de lado e um fardo, entre o caminhão e outro fardo, e debaixo do
   mezanino, atrás do esteio. Nas casas, a varanda (esteios a 4,5 m: o carro
   entrava de lado entre a parede e eles) e o caixote do quintal a 7 m da outra
   casa (o caminhão). No posto, o lava-rápido acabava a 3,8 m do muro do fundo; na
   oficina, duas sucatas a 4 e a 6,8 m do muro, e o elevador a 6 m da parede; no
   mirante, o carro entrava no tablado e parava entre a luneta e os esteios.
   A busca é SISTEMÁTICA: grade de 1 m sobre a parada (58 × 48 m), nos dois
   eixos e nas duas diagonais; vão = trecho livre entre duas peças (ou carros estacionados) de 0,2 a
   2,4 m mais comprido que o carro, num lugar aonde o carro chega (enchente a
   partir da borda, com 0,9 m de folga das peças: dentro de casa, por porta, não).
   Não se conta onde só se entra e sai de ponta: dentro do galpão da oficina (test/oficina
   dirige os três modelos até o fundo e de volta), dentro do túnel do lava-rápido e, para
   o caminhão, entre as duas ilhas de bombas. Atravessado ali ele leva de 7 a 19 s para
   sair, ou não sai: já era assim, e mudar pede outra largura de galpão, túnel e ilha.
   Em cada vão, cada modelo que cabe é posto de ponta a ponta, o motorista entra e
   faz o que uma pessoa faz por 15 s: ré, frente, três pontos para um lado e para
   o outro trocando a cada encostada, e reto quando fica no rumo. Tem de sair 3 m.
   Se demora mais de 8 s, são mais quatro posições vizinhas (30 cm e 10° para os
   lados): PRESO é a maioria não sair. Uma posição só não separava o difícil do
   preso: no fundo do lava-rápido ela saía em 12 s, e 26 das 27 vizinhas não.
   Cada caso começa com o carro inteiro: as batidas de um tiravam a força do outro.
   ================================================================ */
'use strict';
const { it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame } = require('./helpers/harness');

const PARADAS = ['celeiro', 'lanchonete', 'casas', 'posto', 'oficina', 'mirante'], SEG = 15;   // s de manobra
let h;
before(async () => { h = await bootGame({ port: 0, online: false }); });
after(async () => { if (h) await h.close(); });

for (const tipo of PARADAS) it(`nos vãos: ${tipo}, o carro sai manobrando`, async () => {
  const r = await h.play(async ([tipo, seg]) => {
    const { G, MP } = window.QA; await G.Car.ready; MP.renderer.setAnimationLoop(null);
    MP.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null;
    const PA = await import('/js/paradas.js'), M = PA.paradasDe(G.Estrada, MP.heightAt), K = G.keys, out = [], achados = {};
    const frota = G.Car.vehicles.map(v => ({ v, p: v.chassisBody.position.clone(), q: v.chassisBody.quaternion.clone() }));
    const volta = ({ v: { chassisBody: b }, p, q }) => {
      b.position.copy(p); b.quaternion.copy(q); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
      b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
    };
    const T = MP.THREE, q = new T.Quaternion(), f = new T.Vector3();
    for (const L of M.lugares.filter(l => l.tipo === tipo)) {
      const [c, s] = { S: [1, 0], L: [0, 1], N: [-1, 0], O: [0, -1] }[L.frente];
      const mundo = (lx, lz) => ({ x: L.x + lx * c + lz * s, z: L.z - lx * s + lz * c });
      const loc = (x, z) => { const dx = x - L.x, dz = z - L.z; return [dx * c - dz * s, dx * s + dz * c]; };
      // o que segura o casco: peça sólida na faixa de 0,3 a 1,5 m do chão, e os carros estacionados
      const caixas = M.pecas.filter(p => p.solida && !p.laje && !p.noCollide && p.y + p.h / 2 > L.y + 0.3 && p.y - p.h / 2 < L.y + 1.5 && Math.hypot(p.x - L.x, p.z - L.z) < 60).map(p => {
        const a = loc(p.x - p.w / 2, p.z - p.d / 2), b = loc(p.x + p.w / 2, p.z + p.d / 2);
        return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) };
      });
      for (const o of frota) {
        const he = o.v.cfg.half, ax = new T.Vector3(1, 0, 0).applyQuaternion(q.set(o.q.x, o.q.y, o.q.z, o.q.w)), cx = loc(o.p.x, o.p.z);
        if (Math.hypot(cx[0], cx[1]) > 60) continue;
        const ca = Math.abs(ax.x * c - ax.z * s), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), ex = he[0] * ca + he[2] * sa, ez = he[0] * sa + he[2] * ca;
        caixas.push({ x0: cx[0] - ex, x1: cx[0] + ex, z0: cx[1] - ez, z1: cx[1] + ez, carro: true });
      }
      // aonde um carro chega (carro estacionado sai do caminho, então não fecha a passagem)
      const hx = 29, hz = 24, P = 0.5, nx = Math.round(2 * hx / P) + 1, nz = Math.round(2 * hz / P) + 1, chega = new Uint8Array(nx * nz), livre = new Uint8Array(nx * nz);
      const dist = (p, x, z) => Math.hypot(Math.max(p.x0 - x, 0, x - p.x1), Math.max(p.z0 - z, 0, z - p.z1));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) livre[i * nz + j] = caixas.every(p => p.carro || dist(p, -hx + i * P, -hz + j * P) > 0.9) ? 1 : 0;
      const fila = [];
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if ((i === 0 || j === 0 || i === nx - 1 || j === nz - 1) && livre[i * nz + j]) { chega[i * nz + j] = 1; fila.push(i * nz + j); }
      while (fila.length) {
        const k = fila.pop(), i = (k / nz) | 0, j = k % nz;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b, kk = ii * nz + jj; if (ii >= 0 && jj >= 0 && ii < nx && jj < nz && livre[kk] && !chega[kk]) { chega[kk] = 1; fila.push(kk); } }
      }
      const alcanca = (x, z) => { const i = Math.round((x + hx) / P), j = Math.round((z + hz) / P); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (i + a >= 0 && i + a < nx && j + b >= 0 && j + b < nz && chega[(i + a) * nz + j + b]) return true; return false; };
      const vaos = [];
      for (let gx = -hx; gx <= hx; gx++) for (let gz = -hz; gz <= hz; gz++) for (const eixo of ['x', 'z']) {
        const u = eixo === 'x' ? gx : gz, w = eixo === 'x' ? gz : gx, [A0, A1, B0, B1] = eixo === 'x' ? ['x0', 'x1', 'z0', 'z1'] : ['z0', 'z1', 'x0', 'x1'];
        const faixa = caixas.filter(p => p[B1] > w - 0.9 && p[B0] < w + 0.9);
        if (faixa.some(p => p[A0] < u && p[A1] > u)) continue;
        const e = Math.max(...faixa.filter(p => p[A1] <= u).map(p => p[A1])), d = Math.min(...faixa.filter(p => p[A0] >= u).map(p => p[A0])), meio = (e + d) / 2;
        if (!(d - e < 7.8) || !alcanca(eixo === 'x' ? meio : w, eixo === 'x' ? w : meio)) continue;
        if (!vaos.some(v => v.eixo === eixo && Math.abs(v.meio - meio) < 0.6 && Math.abs(v.w - w) < 1.6)) vaos.push({ eixo, meio, w, comp: d - e });
      }
      // e os bolsos em DIAGONAL: o vão ao longo de 45° e de 135°, com a mesma largura (o do celeiro, entre um fardo, o poste e o caminhão, nenhum eixo via)
      const tapado = (x, z, ux, uz) => { for (let k = -0.9; k <= 0.91; k += 0.15) { const a = x - uz * k, b = z + ux * k; if (caixas.some(p => a > p.x0 && a < p.x1 && b > p.z0 && b < p.z1)) return true; } return false; };
      for (let gx = -hx; gx <= hx; gx++) for (let gz = -hz; gz <= hz; gz++) for (const ang of [Math.PI / 4, -Math.PI / 4]) {
        const ux = Math.cos(ang), uz = Math.sin(ang); if (tapado(gx, gz, ux, uz)) continue;
        const vai = k => { let d = 0; while (d < 8 && !tapado(gx + ux * (d + 0.04) * k, gz + uz * (d + 0.04) * k, ux, uz)) d += 0.04; return d; };
        const a = vai(-1), b = vai(1), m = (b - a) / 2, lx = gx + ux * m, lz = gz + uz * m;
        if (!(a + b < 7.8) || !alcanca(lx, lz)) continue;
        const o = { diag: true, eixo: ang > 0 ? '45°' : '-45°', ang, lx, lz, comp: a + b }, par = vaos.find(v => v.ang === ang && Math.hypot(v.lx - lx, v.lz - lz) < 1.2);
        if (!par) vaos.push(o); else if (o.comp < par.comp) Object.assign(par, o);   // dos vizinhos fica o mais apertado
      }
      for (const V of vaos) if (V.ang === undefined) Object.assign(V, V.eixo === 'x' ? { ang: 0, lx: V.meio, lz: V.w } : { ang: Math.PI / 2, lx: V.w, lz: V.meio });
      if (tipo === 'celeiro') vaos.push({ eixo: 'revisor', ang: Math.PI / 4, lx: 8.4, lz: 4.7, comp: 4.4 });   // o bolso que um conserto abriu entre fardo, poste e caminhão: o buggy prendia em 23 de 27 posições
      const DENTRO = { oficina: [[-9, 7, -13, -2]], posto: [[-25, -19.8, -9.9, -0.9]] }[tipo] || [], ILHAS = [-10.5, -3.5, 2, 9.5];
      const dentro = (V, [x0, x1, z0, z1]) => V.lx > x0 && V.lx < x1 && V.lz > z0 && V.lz < z1;
      for (let i = vaos.length; i--;) if (DENTRO.some(R => dentro(vaos[i], R))) vaos.splice(i, 1);
      achados[L.tipo] = achados[L.tipo] || 0;
      for (const V of vaos) for (const nome of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR']) {
        const { v } = frota.find(o => o.v.cfg.name === nome && !o.v.destruido), b = v.chassisBody;
        if (V.comp < v.cfg.half[0] * 2 + (V.diag ? 0 : 0.2) || V.comp > v.cfg.half[0] * 2 + 2.4) continue;
        if (tipo === 'posto' && nome === 'CAMINHÃO MILITAR' && dentro(V, ILHAS)) continue;
        achados[L.tipo]++;
        const tenta = (dx, dz, dr) => {
        if (G.state.driving) G.tryToggleCar(true);
        for (const k in K) K[k] = false;
        frota.forEach(volta); for (const it of G.Veiculos.itens) if (it.inteiro) G.Veiculos.aplicarVida(it.id, it.vidaMax); v.engasga = 0;   // inteiro: as batidas de um caso não tiram a força do seguinte
        const lx = V.lx + dx, lz = V.lz + dz, p = mundo(lx, lz), fr = mundo(lx + Math.cos(V.ang + dr), lz + Math.sin(V.ang + dr));
        window.QA.reset(p.x + 30, p.z + 30); MP.player.invulnUntil = 1e12;
        v.steerCur = 0; G.Car.wake(v); b.position.set(p.x, MP.heightAt(p.x, p.z) + 1, p.z);   // volante no meio: o caso anterior não decide este
        b.quaternion.setFromAxisAngle(new b.position.constructor(0, 1, 0), Math.atan2(-(fr.z - p.z), fr.x - p.x));
        volta({ v, p: b.position.clone(), q: b.quaternion.clone() });
        window.QA.tick(30);
        MP.player.pos.set(b.position.x, b.position.y, b.position.z); G.tryToggleCar(); window.QA.tick(60);
        if (!G.state.driving || G.Car.atual !== v) return { erro: 'não entrou no carro' };
        const x0 = b.position.x, z0 = b.position.z, longe = () => Math.hypot(b.position.x - x0, b.position.z - z0) > 3;
        // 0 = de ponta no vão, como foi posto; π/2 = de lado, no rumo em que o vão abre
        const desvio = () => { q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); f.set(1, 0, 0).applyQuaternion(q);
          const a = loc(b.position.x, b.position.z), n = loc(b.position.x + f.x, b.position.z + f.z), d = Math.atan2(n[1] - a[1], n[0] - a[0]) - V.ang;
          return Math.atan2(Math.abs(Math.sin(d)), Math.abs(Math.cos(d))); };
        const toca = () => MP.world.contacts.some(e => (e.bi === b || e.bj === b) && Math.abs(e.ni.y) < 0.6);
        let t = 0, saiu = false;
        const anda = (g, st, max) => {
          for (let i = 0; i < max && t < seg * 60 && !saiu; i++) {
            K.KeyW = g === 'W'; K.KeyS = g === 'S'; K.KeyA = st > 0; K.KeyD = st < 0;
            window.QA.tick(1); t++; saiu = longe();
            if (i > 8 && toca()) break;                                             // encostou: troca, como quem manobra
          } };
        anda('S', 0, 90); anda('W', 0, 90);
        while (!saiu && t < seg * 60) {
          const lado = t < seg * 30 ? 1 : -1;
          if (desvio() > 1.15) { anda('W', 0, 120); anda('S', 0, 120); }     // no rumo (a menos de 24°): reto
          else { anda('W', lado, 72); anda('S', -lado, 72); }
        }
        for (const k in K) K[k] = false;
        const andou = +Math.hypot(b.position.x - x0, b.position.z - z0).toFixed(1);
        G.tryToggleCar(true);
        return { saiu, s: +(t / 60).toFixed(1), andou };
        };
        const r = [tenta(0, 0, 0)];
        if (r[0].erro || !r[0].saiu || r[0].s > 8) r.push(tenta(0.3, 0, 0.17), tenta(-0.3, 0, -0.17), tenta(0, 0.3, -0.17), tenta(0, -0.3, 0.17));
        out.push({ tipo: L.tipo, eixo: V.eixo, lx: +V.lx.toFixed(1), lz: +V.lz.toFixed(1), comp: +V.comp.toFixed(2), nome, saiu: r.filter(o => !o.saiu).length * 2 < r.length, s: r.map(o => o.s), andou: r.map(o => o.andou), erro: r.find(o => o.erro)?.erro });
      }
    }
    if (G.state.driving) G.tryToggleCar(true);
    frota.forEach(volta);
    return { out, achados };
  }, [tipo, SEG]);
  assert.ok(r.achados[tipo] >= 4, `achou só ${r.achados[tipo]} vãos em que o carro cabe de ponta`);
  assert.deepEqual(r.out.filter(o => o.erro), [], 'não entrou no carro');
  const presos = r.out.filter(o => !o.saiu);
  assert.deepEqual(presos, [], `de ponta num vão, ${SEG} s manobrando e não saiu (de ${r.out.length}): ${JSON.stringify(presos)}`);
});
