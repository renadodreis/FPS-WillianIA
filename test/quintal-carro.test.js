/* ================================================================
   O CARRO NÃO FICA PRESO NOS QUINTAIS DAS CASAS DA ESTRADA (js/paradas.js, `casas`).
   A cerca do quintal corria ao lado da casa, da frente ao fundo, e entre ela e a
   parede sobrava um corredor de 4,2 m (do outro lado, 5,6). O esportivo (3,8 m
   de comprimento, 4,19 m de diagonal) que entrava atravessado não girava mais:
   0,4 m de folga, e cada manobra o deixava rente à parede de novo. Aqui o carro é
   posto atravessado no vão ao lado de cada casa (paredes e cerca saem das PEÇAS
   da parada, não de número copiado) e faz o que uma pessoa faz por 15 s: ré,
   frente e a manobra de três pontos, parando a cada encostada, para um lado e
   para o outro, e sai reto quando fica no rumo. Tem de sair dali.
   ================================================================ */
'use strict';
const { it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame } = require('./helpers/harness');

let h;
before(async () => { h = await bootGame({ port: 0, online: false }); });
after(async () => { if (h) await h.close(); });

it('atravessado no corredor do quintal, o carro sai manobrando', async () => {
  const r = await h.play(async () => {
    const { G, MP } = window.QA; await G.Car.ready; MP.renderer.setAnimationLoop(null);
    MP.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null;
    const PA = await import('/js/paradas.js'), M = PA.paradasDe(G.Estrada, MP.heightAt), K = G.keys, out = [], corredores = [];
    for (const L of M.lugares.filter(l => l.tipo === 'casas')) {
      const [c, s] = { S: [1, 0], L: [0, 1], N: [-1, 0], O: [0, -1] }[L.frente];
      const mundo = (lx, lz) => ({ x: L.x + lx * c + lz * s, z: L.z - lx * s + lz * c });
      const loc = (x, z) => { const dx = x - L.x, dz = z - L.z; return [dx * c - dz * s, dx * s + dz * c]; };
      // as peças em coordenadas da parada: [x0, x1, z0, z1] no chão do corpo (0,3 a 1,5 m)
      const caixas = M.pecas.filter(q => q.solida && !q.laje && q.y + q.h / 2 > L.y + 0.3 && q.y - q.h / 2 < L.y + 1.5 && Math.hypot(q.x - L.x, q.z - L.z) < 40).map(q => {
        const a = loc(q.x - q.w / 2, q.z - q.d / 2), b = loc(q.x + q.w / 2, q.z + q.d / 2);
        return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]), alta: q.y + q.h / 2 > L.y + 2 };
      });
      /* as paredes de lado das casas (altas, finas em x, compridas em z) e o vão entre uma casa e a outra (ou depois da
         última): ali, rente a cada parede, a faixa livre ao longo de x em que o carro fica atravessado */
      const linhas = new Map();                                                  // janela e porta partem a parede em pedaços: junta pelo x
      for (const q of caixas) if (q.alta && q.x1 - q.x0 < 0.4 && q.z1 - q.z0 > 0.3) {
        const k = Math.round((q.x0 + q.x1) * 5), l = linhas.get(k);
        if (l) { l.x0 = Math.min(l.x0, q.x0); l.x1 = Math.max(l.x1, q.x1); l.z0 = Math.min(l.z0, q.z0); l.z1 = Math.max(l.z1, q.z1); } else linhas.set(k, { ...q });
      }
      const paredes = [...linhas.values()].filter(q => q.z1 - q.z0 > 6).sort((p, q) => p.x0 - q.x0);
      for (let i = 0; i < paredes.length; i++) for (const lado of [-1, 1]) {
        const w = paredes[i], viz = paredes[i + lado];
        if (viz && Math.abs(viz.x0 - w.x0) < 8) continue;                       // a parede de dentro da casa, ou o outro lado dela
        for (const z of [w.z0 + 1.5, (w.z0 + w.z1) / 2, w.z1 - 1.5]) {
          const x = lado > 0 ? w.x1 + 2.5 : w.x0 - 2.5, faixa = caixas.filter(q => q.z1 > z - 0.9 && q.z0 < z + 0.9);
          if (faixa.some(q => q.x0 < x && q.x1 > x)) continue;
          const e = Math.max(...faixa.filter(q => q.x1 <= x).map(q => q.x1)), d = Math.min(...faixa.filter(q => q.x0 >= x).map(q => q.x0));
          if (!(d - e < 12)) continue;                                           // aberto de um lado: dali se sai de ré
          if (!corredores.some(c => c.L === L && Math.abs(c.meio - (e + d) / 2) < 0.5 && Math.abs(c.zm - z) < 0.5)) corredores.push({ L, mundo, loc, largura: d - e, meio: (e + d) / 2, zm: z });
        }
      }
    }
    for (const C of corredores) for (const nome of ['ESPORTIVO GT', 'BUGGY']) {
      const v = G.Car.vehicles.find(q => q.cfg.name === nome && !q.piloto && !q.destruido), b = v.chassisBody;
      if (v.cfg.half[0] * 2 + 0.1 > C.largura) continue;      // não cabe atravessado: não há como ficar preso assim
      const casa = { p: b.position.clone(), q: b.quaternion.clone() };
      if (G.state.driving) G.tryToggleCar(true);
      for (const k in K) K[k] = false;
      const p = C.mundo(C.meio, C.zm), fr = C.mundo(C.meio + 1, C.zm), yaw = Math.atan2(-(fr.z - p.z), fr.x - p.x);
      window.QA.reset(p.x + 30, p.z + 30); MP.player.invulnUntil = 1e12;
      v.steerCur = 0; G.Car.wake(v); b.position.set(p.x, MP.heightAt(p.x, p.z) + 1, p.z);   // volante no meio: o caso anterior não decide este
      b.quaternion.setFromAxisAngle(new b.position.constructor(0, 1, 0), yaw);
      b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
      b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
      window.QA.tick(30);
      MP.player.pos.set(b.position.x, b.position.y, b.position.z); G.tryToggleCar(); window.QA.tick(60);
      if (!G.state.driving || G.Car.atual !== v) { out.push({ meio: C.meio, nome, erro: 'não entrou no carro' }); continue; }
      const x0 = b.position.x, z0 = b.position.z, longe = () => Math.hypot(b.position.x - x0, b.position.z - z0) > 3;
      /* O que uma pessoa faz: esterça para um lado e alterna frente e ré até o carro ficar no rumo do corredor, e aí sai
         reto (frente, e se bater, ré). Troca a cada encostada; metade do tempo para cada lado do volante. */
      const T = MP.THREE, q = new T.Quaternion(), f = new T.Vector3();
      const desvio = () => { q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); f.set(1, 0, 0).applyQuaternion(q);
        const a = C.loc(b.position.x, b.position.z), n = C.loc(b.position.x + f.x, b.position.z + f.z);
        return Math.abs(Math.abs(Math.atan2(n[0] - a[0], n[1] - a[1])) - Math.PI / 2); };   // 0 = atravessado, π/2 = no rumo do corredor
      let t = 0, saiu = false;
      const toca = () => MP.world.contacts.some(e => (e.bi === b || e.bj === b) && Math.abs(e.ni.y) < 0.6);
      const anda = (g, st, max) => {
        for (let i = 0; i < max && t < 15 * 60 && !saiu; i++) {
          K.KeyW = g === 'W'; K.KeyS = g === 'S'; K.KeyA = st > 0; K.KeyD = st < 0;
          window.QA.tick(1); t++; saiu = longe();
          if (i > 8 && toca()) break;                                             // encostou: troca, como quem manobra
        } };
      anda('S', 0, 90); anda('W', 0, 90);
      while (!saiu && t < 15 * 60) {
        const lado = t < 7.5 * 60 ? 1 : -1;
        if (desvio() > 1.15) { anda('W', 0, 120); anda('S', 0, 120); }     // no rumo (a menos de 24°): reto
        else { anda('W', lado, 72); anda('S', -lado, 72); }
      }
      for (const k in K) K[k] = false;
      const andou = +Math.hypot(b.position.x - x0, b.position.z - z0).toFixed(1);
      G.tryToggleCar(true);
      b.position.copy(casa.p); b.quaternion.copy(casa.q); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);   // de volta à vaga: não fica no corredor do caso seguinte
      b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
      out.push({ casas: Math.round(C.L.x) + ',' + Math.round(C.L.z), meio: +C.meio.toFixed(1), z: +C.zm.toFixed(1), largura: +C.largura.toFixed(2), nome, saiu, s: +(t / 60).toFixed(1), andou });
    }
    if (G.state.driving) G.tryToggleCar(true);
    return { out, n: corredores.length };
  });
  assert.ok(r.n >= 10, `achou só ${r.n} vãos ao lado das casas`);      // duas paradas de casas, três casas cada
  assert.ok(r.out.length >= 10, `mediu só ${r.out.length} casos`);
  assert.deepEqual(r.out.filter(q => q.erro), [], 'não entrou no carro');
  const presos = r.out.filter(q => !q.saiu);
  assert.deepEqual(presos, [], `ficou preso atravessado no corredor do quintal (15 s manobrando): ${JSON.stringify(presos)}`);
});
