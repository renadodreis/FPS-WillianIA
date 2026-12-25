/* ================================================================
   MORRO DO VAGALUME: DÁ PARA ANDAR NELE.

   Quem anda aqui não é um grafo: é o passo REAL dos inimigos (js/passo.js) e o
   corpo do jogador numa grade (test/helpers/a-pe.js), sobre as paredes e o chão
   do jogo. O dado da favela só diz para onde ir.

   Mutantes (js/favela.js), com o número que este arquivo deu:
   1. degrau maciço (sem `noCollide`): 14 rotas de escada o inimigo não completa;
   2. corredor do beco 0,9 m mais estreito: 41 rotas travam;
   3. abertura da escada da mansão 0,6 m menor (a fresta do protótipo): 34 lugares
      sem alcance;
   4. os dois lados da quina encostados (LADO 5,2/7,4 e LARGO 2,4): 27,5 m de visada;
   5. muro da mansão com 1,4 m: pula-se, e a sala do chefe fica a 20,5 s;
   6. muro de trás com as pontas fechadas: 2 000 lugares de onde não se volta;
   7. boca sem frade: o carro entra; frade tapando a viela: a subida norte some; muro de
      divisa só até x 539,6, o limite do jogador: o carro dá a volta e entra em 49 lugares;
      a marca `semCarro` desde a linha da frente: 45 peças que ele alcança sem corpo na física;
   8. folga da rota nos móveis a 0,35 m: com o morro cheio, 52 rotas travam; a 1,2 m:
      a regra recusa 807 caixas que não atrapalham ninguém; sem a chegada do carro
      reservada, o largo não o recebe;
   9. divisa em trechos de 5 m medida só pelo chão rente: 6 pulos da encosta de fora caem
      no campinho, e a sala do chefe fica a 21,8 s;
   10. escada caracol sem a folga dos lados (`solta`, js/favelamoveis.js): 3 bolsos na semente
      424242 e 6 em duas outras; quem cai da laje ali anda até 1,4 m e não sai mais;
   11. móvel de laje sem o piso de cima (`topo`, js/favelamoveis.js): 347 de 37 721 quedas jogam o
      corpo a mais de 1 m, até 2,03; piscina da mansão com piso no bloco inteiro: anda-se por cima da água.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { mundoReal, comEstruturas, importar } = require('./helpers/pve-mundo.js');
const { criarPasseio, bolsos, corpo } = require('./helpers/a-pe.js');
const Bots = require('../scripts/bots.js');

const AREA = { x0: 425, x1: 539, z0: -62, z1: 112 };
const SEMENTES = [424242, 1, 2, 3, 777, 20240611, 99999, 31337, 4096, 65535, 123456789, 3141592653];
const prontos = new Map();
async function morro(semente) {
  if (prontos.has(semente)) return prontos.get(semente);
  const F = await importar('favela.js'), { t, paredes } = await mundoReal(semente), m = F.montadaDe(t.heightAt);
  for (const p of m.pisos) t.platforms.push(p);
  const M = { t, m, y0: t.heightAt.favela.y0, paredes: paredes.filter(b => b.x1 > 420 && b.z1 > -90 && b.z0 < 140) };
  prontos.set(semente, M); return M;
}
/* o asfalto em frente ao morro: de onde se chega */
function asfalto({ t }) {
  const l = [];
  for (let x = AREA.x0; x < AREA.x1; x += 0.5) for (let z = AREA.z0; z < AREA.z1; z += 0.5) { const e = t.heightAt.pista.em(x, z); if (e && e.d < 5) l.push([x, z, t.heightAt(x, z)]); }
  return l;
}
const rel = (M, p) => `(${p.x.toFixed(1)}, ${(p.y - M.y0).toFixed(1)}, ${p.z.toFixed(1)})`;
/* as arestas que o passo real dos inimigos não completa, nos dois sentidos e nas três velocidades */
async function semPasso(Passo, M, paredes) {
  const S = await comEstruturas(paredes), { nos, arestas } = M.m.caminhos, falhas = new Set();
  const P = Passo.criarPasso({ Structures: S, obstaclesNear: () => [], heightAt: M.t.heightAt, groundAt: M.t.groundAt, WATER_LEVEL: M.t.WATER_LEVEL });
  for (const [a, b, tipo] of arestas) for (const [de, para] of [[a, b], [b, a]]) for (const v of [1.9, 2.6, 4.2]) {
    const A = nos[de], B = nos[para], p = { x: A.x, y: A.y, z: A.z }, c = Passo.novoPasso(), D = Math.hypot(B.x - A.x, B.z - A.z), teto = D / v * 2 + 3;
    c.yaw = Math.atan2(B.x - A.x, B.z - A.z); let ok = false;
    for (let T = 0; T < teto && !ok; T += 1 / 60) { P.andar(c, p, { x: B.x, z: B.z }, v, 1 / 60, { r: 0.42, h: 1.9, chega: 0.4 }); ok = Math.hypot(p.x - B.x, p.z - B.z) < (v > 3 ? 0.7 : 0.5) && Math.abs(p.y - B.y) < 1.2; }
    if (!ok) falhas.add(`${tipo} ${rel(M, A)} -> ${rel(M, B)}`);
  }
  return [...falhas];
}
/* aonde um carro de 1,9 m de largura chega a partir do asfalto, por dentro ou dando a volta: até a borda do mapa, que não o segura */
function deCarro(M, paredes) {
  const { t } = M, L = 0.95, P = 0.25, nx = 499, nz = 880, x0 = 425, z0 = -85, visto = new Uint8Array(nx * nz), pilha = [];
  const perto = new Map(); for (const w of paredes) if (!w.noCollide) for (let a = Math.floor((w.x0 - L) / 4); a <= Math.floor((w.x1 + L) / 4); a++) for (let b = Math.floor((w.z0 - L) / 4); b <= Math.floor((w.z1 + L) / 4); b++) { const k = a * 4096 + b; if (!perto.has(k)) perto.set(k, []); perto.get(k).push(w); }
  const cabe = (x, z) => { const y = t.heightAt(x, z); return !(perto.get(Math.floor(x / 4) * 4096 + Math.floor(z / 4)) || []).some(w => w.y0 < y + 1.5 && w.y1 > y + 0.35 && Math.hypot(x - Math.max(w.x0, Math.min(w.x1, x)), z - Math.max(w.z0, Math.min(w.z1, z))) < L); };
  const poe = (i, j) => { if (i < 0 || j < 0 || i >= nx || j >= nz || visto[j * nx + i] || !cabe(x0 + i * P, z0 + j * P)) return; visto[j * nx + i] = 1; pilha.push(i, j); };
  for (const [x, z] of asfalto(M)) poe(Math.round((x - x0) / P), Math.round((z - z0) / P));
  while (pilha.length) { const j = pilha.pop(), i = pilha.pop(), h = t.heightAt(x0 + i * P, z0 + j * P); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if ((t.heightAt(x0 + (i + a) * P, z0 + (j + b) * P) - h) / P < 1.2) poe(i + a, j + b); }
  const chega = p => visto[Math.round((p.z - z0) / P) * nx + Math.round((p.x - x0) / P)] === 1 && Math.abs(p.y - t.heightAt(p.x, p.z)) < 0.6;
  chega.aMenosDe = (d, q) => { for (let j = Math.max(0, Math.ceil((q.z0 - d - z0) / P)); z0 + j * P < q.z1 + d && j < nz; j++) for (let i = Math.max(0, Math.ceil((q.x0 - d - x0) / P)); x0 + i * P < q.x1 + d && i < nx; i++) if (visto[j * nx + i] && aCaixa(q, x0 + i * P, z0 + j * P) < d) return true; return false; };
  return chega;
}
const LARGO = M => ({ x: 457.3, z: 22.5, y: M.t.heightAt(457.3, 22.5) });
/* distância de um ponto à borda de uma caixa, na planta */
const aCaixa = (q, x, z) => Math.hypot(x - Math.max(q.x0, Math.min(q.x1, x)), z - Math.max(q.z0, Math.min(q.z1, z)));

describe('Morro do Vagalume: os caminhos', () => {
  let Passo;
  before(async () => { Passo = await importar('passo.js'); });

  it('o grafo é um só, e cada nó está no chão', async () => {
    for (const s of SEMENTES) {
      const M = await morro(s), { nos, arestas } = M.m.caminhos, viz = nos.map(() => []);
      for (const [a, b, tipo] of arestas) { viz[a].push(b); viz[b].push(a); assert.ok(['chao', 'escada', 'laje'].includes(tipo)); }
      const visto = new Set([0]), pilha = [0]; while (pilha.length) for (const q of viz[pilha.pop()]) if (!visto.has(q)) { visto.add(q); pilha.push(q); }
      assert.deepEqual(nos.filter((_, i) => !visto.has(i)).map(p => rel(M, p)), [], `semente ${s}: nós soltos`);
      const noAr = nos.filter(p => Math.abs(M.t.groundAt(p.x, p.z, p.y) - p.y) > 0.35);
      assert.deepEqual(noAr.map(p => rel(M, p)), [], `semente ${s}: nós fora do chão`);
    }
  });

  it('o passo real dos inimigos faz toda aresta, nos dois sentidos, andando e correndo', async () => {
    for (const s of SEMENTES.slice(0, 3)) {
      const M = await morro(s);
      assert.deepEqual(await semPasso(Passo, M, M.paredes), [], `semente ${s}: rotas que o inimigo não completa`);
    }
  });

  it('o jogador chega a pé, sem pular, a tudo que o morro oferece, em 13 sementes', async () => {
    for (const s of [533, ...SEMENTES]) {        // na 533 a rua desce em frente ao bar, e a porta ficava a 0,67 m dela: só pulando
      const M = await morro(s), m = M.m, r = criarPasseio({ t: M.t, paredes: M.paredes, area: AREA, pulo: false }).encher(asfalto(M));
      const lajes = m.casas.filter(c => c.pisavel && c.uso === 'casa').map(c => ({ x: (c.x0 + c.x1) / 2, y: c.laje, z: (c.z0 + c.z1) / 2 }));
      assert.ok(lajes.length >= 20, `só ${lajes.length} lajes de pisar`);
      /* os da partida online, os três do solo entre eles: em frente a cada um */
      const baus = (await Bots.createBotWorldGeometry(s)).baus.filter(b => M.t.heightAt.favela.dentro(b.x, b.z, 2)).map(b => ({ x: b.x + Math.sin(b.ry) * 0.9, y: b.y, z: b.z + Math.cos(b.ry) * 0.9 }));
      assert.ok(baus.length >= 9, `semente ${s}: ${baus.length} baús no morro`);
      const lugares = [...m.caminhos.nos, ...lajes, ...m.guardas, ...m.moradores, m.chefe, ...m.chefe.recuos, ...baus, ...m.baus.map(b => ({ x: b.x, y: b.y, z: b.z + 0.9 }))];
      const sem = lugares.filter(p => !Number.isFinite(r.tempo(p.x, p.z, p.y, 0.75)));
      assert.deepEqual(sem.map(p => rel(M, p)), [], `semente ${s}: ${sem.length} lugares sem alcance`);
    }
  });

  it('correndo e pulando, são 22 s ou mais do asfalto à sala do chefe, e não há onde ficar preso', async () => {
    for (const s of SEMENTES.slice(0, 4)) {
      const M = await morro(s), r = criarPasseio({ t: M.t, paredes: M.paredes, area: AREA }).encher(asfalto(M)), S = M.m.chefe.sala;
      let melhor = Infinity; for (let x = S.x0 + 0.5; x < S.x1; x += 0.5) for (let z = S.z0 + 0.5; z < S.z1; z += 0.5) melhor = Math.min(melhor, r.tempo(x, z, S.y, 0.25));
      assert.ok(melhor >= 22, `semente ${s}: chega à sala em ${melhor.toFixed(1)} s`);
      assert.ok(melhor < 32, `semente ${s}: ${melhor.toFixed(1)} s, longe demais`);
      const presos = r.presos();
      assert.equal(presos.length, 0, `semente ${s}: sem volta em ${presos.slice(0, 5).map(p => rel(M, { x: p[0], y: p[2], z: p[1] })).join(' ')}`);
    }
  });

  it('quem cai de uma laje sai andando, e em cima do puxadinho, do tanque e da torre de som fica em pé', async () => {
    const { criarConsultaParedes } = await importar('paredes.js');
    for (const s of [424242, 1, 3, 1174428396, 3293651375]) {
      const M = await morro(s), { quedas, presos, jogados } = bolsos({ t: M.t, empurrar: criarConsultaParedes(M.paredes).empurrar, area: { x0: 455, x1: 538.4, z0: -37, z1: 87.5 }, dentro: (x, z) => M.t.heightAt.favela.dentro(x, z, 0) });
      assert.ok(quedas > 35000, `só ${quedas} quedas`);
      assert.deepEqual(presos.map(([x, z, y, d]) => `${rel(M, { x, y, z })} anda ${d.toFixed(2)} m`), [], `semente ${s}: ${presos.length} bolsos de onde não se sai`);
      /* sobra quem cai na quina de duas caixas: o colisor empurra duas vezes */
      assert.ok(jogados.length < quedas * 0.005, `semente ${s}: ${jogados.length} de ${quedas} quedas jogam o corpo a mais de 1 m, a pior a ${Math.max(...jogados.map(q => q[3])).toFixed(2)} m`);
    }
  });

  it('a piscina da mansão: a bala para na água, e o corpo pisa na borda, desce até o fundo e sai pelo outro lado sem pular', async () => {
    const { criarConsultaParedes } = await importar('paredes.js');
    for (const s of SEMENTES.slice(0, 4)) {
      const M = await morro(s), Q = criarConsultaParedes(M.paredes), anda = corpo({ t: M.t, empurrar: Q.empurrar }), p = M.m.pecas.find(q => q.parte === 'piscina'), xm = (p.x0 + p.x1) / 2, zm = (p.z0 + p.z1) / 2, L = 1.2;
      const agua = 60 - Q.raio({ x: xm, y: 60, z: zm }, { x: 0, y: -1, z: 0 }, 60), cai = anda({ x: xm, y: agua + 2, z: zm }, 0, 0, 1);
      assert.ok(Math.abs(agua - p.y1) < 0.01, `semente ${s}: a bala para a ${(p.y1 - agua).toFixed(2)} m da água`);
      assert.ok(cai.chao && agua - cai.y > 0.5, `semente ${s}: na piscina o pé fica a ${(agua - cai.y).toFixed(2)} m da água`);
      for (const [x, z, dx, dz, longe] of [[p.x0 - L, zm, 1, 0, p.x1 - p.x0], [p.x1 + L, zm, -1, 0, p.x1 - p.x0], [xm, p.z0 - L, 0, 1, p.z1 - p.z0], [xm, p.z1 + L, 0, -1, p.z1 - p.z0]]) {
        let e = anda({ x, y: M.t.groundAt(x, z, p.y0 + 1), z }, 0, 0, 0.1), topo = -1e9, fundo = 1e9;
        for (let k = 0; k < 30; k++) { e = anda(e, dx, dz, 0.05); topo = Math.max(topo, e.y); fundo = Math.min(fundo, e.y); if (Math.hypot(e.x - x, e.z - z) > longe + 1.5 * L) break; }
        assert.ok(topo > agua - 0.05 && fundo < agua - 0.5 && Math.hypot(e.x - x, e.z - z) > longe + 1.2 * L, `semente ${s}: de ${rel(M, { x, y: e.y, z })} o corpo vai a ${rel(M, e)}, do alto ${(topo - agua).toFixed(2)} ao fundo ${(fundo - agua).toFixed(2)} m da água`);
      }
    }
  });

  it('são quatro subidas de verdade: cada uma leva à sala com as outras fechadas', async () => {
    const M = await morro(424242), fecha = lista => (x, z) => lista.some(q => x > q[0] && x < q[1] && z > q[2] && z < q[3]);
    const NORTE = [519, 538, -14, 12], SUL = [519, 538, 44, 62], ESCADARIA = [461, 473, 19, 26], VIELA_N = [460, 472, -1, 9], VIELA_S = [459, 468, 36, 46], MEIO = [499, 512, 20, 60];
    const c = M.m.chefe, de = asfalto(M), rota = fechado => criarPasseio({ t: M.t, paredes: M.paredes, area: AREA, fechado: fecha(fechado) }).encher(de).tempo(c.x, c.z, c.y);
    const T = { 'viela norte': rota([ESCADARIA, VIELA_S, SUL]), 'escadaria e becos do sul': rota([VIELA_N, VIELA_S, NORTE]), 'viela sul': rota([ESCADARIA, VIELA_N, NORTE]), 'campinho e paredão': rota([VIELA_N, NORTE, MEIO]) };
    for (const [nome, s] of Object.entries(T)) assert.ok(s >= 22 && s < 34, `${nome}: ${s.toFixed(1)} s`);
    assert.equal(rota([VIELA_N, ESCADARIA, VIELA_S]), Infinity, 'as três bocas fechadas ainda deixam entrar: há uma quarta que ninguém planejou');
  });

  it('por cima da divisa ninguém entra: de fora, correndo e pulando em 48 rumos, não se pousa dentro do morro', async () => {
    for (const s of SEMENTES.slice(0, 6)) {
      const M = await morro(s), { bate } = criarPasseio({ t: M.t, paredes: M.paredes, area: AREA }), dentro = [];
      /* a oeste de x 486 o que há por trás dela é o telhado da casa da frente, que não leva a lugar nenhum (o caso acima) */
      for (const [borda, lado] of [[88.4, 1], [-38.1, -1]]) for (let x = 486; x <= 539; x += 0.5) for (let k = 0.45; k < 8; k += 0.35) {
        const z = borda + lado * k, y = M.t.heightAt(x, z); if (bate(x, y, z)) continue;
        for (let r = 0; r < 48; r++) {
          const dx = Math.cos(r * Math.PI / 24), dz = Math.sin(r * Math.PI / 24); if (dz * lado > -0.05) continue;
          for (let T = 0.03; T < 2.4; T += 0.03) {
            const X = x + dx * 8.6 * T, Z = z + dz * 8.6 * T, Y = y + 8.4 * T - 11 * T * T;
            if (X < 486 || X > 539 || bate(X, Y, Z)) break;
            if (T < 0.1 || M.t.groundAt(X, Z, Y - 0.5) < Y) continue;
            if ((Z - borda) * lado < -0.7) dentro.push(`${rel(M, { x, y, z })} -> ${rel(M, { x: X, y: Y, z: Z })}`); break;
          }
        }
      }
      assert.equal(dentro.length, 0, `semente ${s}: ${dentro.length} pulos passam por cima do muro: ${dentro.slice(0, 3).join('  ')}`);
    }
  });

  it('nenhum beco deixa ver mais de 25 m em linha reta', async () => {
    const M = await morro(424242), S = await comEstruturas(M.paredes), { t, m } = M, becos = {};
    for (const v of m.vias) for (let x = v.x0 + 0.5; x < v.x1 - 0.2; x += 0.6) for (let z = v.z0 + 0.3; z < v.z1; z += 1) {
      const p = { x, y: t.groundAt(x, z, t.heightAt(x, z) + 0.5), z }, q = { ...p, y: p.y + 0.02 }; S.collide(q, 0.42, 1.7);
      if (Math.hypot(q.x - x, q.z - z) < 0.02) (becos[v.id] || (becos[v.id] = [])).push(p);
    }
    for (const [id, l] of Object.entries(becos)) {
      let pior = 0;
      for (const a of l) for (const b of l) {
        const o = { x: a.x, y: a.y + 1.5, z: a.z }, q = { x: b.x, y: b.y + 1.1, z: b.z }, d = Math.hypot(q.x - o.x, q.y - o.y, q.z - o.z);
        if (d <= pior || S.segBlocked(o, q)) continue;
        if (t.retaNoRelevo(o, { x: (q.x - o.x) / d, y: (q.y - o.y) / d, z: (q.z - o.z) / d }, d) >= d - 0.3) pior = d;
      }
      assert.ok(pior <= 25.5, `beco ${id}: ${pior.toFixed(1)} m de visada`);
    }
  });

  it('carro não passa das bocas nem dá a volta pelos fundos; o largo e a rua em frente recebem carro', async () => {
    for (const s of SEMENTES.slice(0, 4)) {
      const M = await morro(s), chega = deCarro(M, M.paredes);
      assert.deepEqual(M.m.caminhos.nos.filter(p => p.x > 466 && chega(p)).map(p => rel(M, p)), [], `semente ${s}: o carro entrou no morro`);
      assert.ok(chega(LARGO(M)), `semente ${s}: o largo não recebe carro`);
      /* a peça que não vira corpo da física dos veículos (`semCarro`) tem de estar longe de todos eles */
      const semCorpo = M.m.pecas.filter(p => p.semCarro && !p.noCollide), erro = semCorpo.filter(p => chega.aMenosDe(3.5, p));
      assert.ok(semCorpo.length > 500, `só ${semCorpo.length} peças fora da física`);
      assert.deepEqual(erro.map(p => `${p.parte} ${p.casa || ''} ${rel(M, { x: p.x0, y: p.y0, z: p.z0 })}`), [], `semente ${s}: ${erro.length} peças que um carro alcança não têm corpo`);
    }
  });

  it('a regra dos móveis é justa: o que ela aceita não fecha nada, e longe da passagem ela aceita tudo', async () => {
    const Fav = await importar('favela.js'), { mulberry32 } = await importar('paredes.js');
    for (const s of SEMENTES.slice(0, 4)) {
      const M = await morro(s), fora = M.m.moveis.map(q => [q, q.caixas.map(c => Fav.estorvoDoMovel(M.m, c)).find(Boolean)]).filter(q => q[1]);
      assert.deepEqual(fora.map(([q, r]) => `${q.tipo} (${r}) ${rel(M, q)}`), [], `semente ${s}: ${fora.length} móveis postos onde fecham passagem`);
    }
    for (const s of [424242, 777]) {
      const M = await morro(s), { t, m } = M, { nos, arestas } = m.caminhos, rnd = mulberry32(s ^ 0x77), minhas = m.pecas.filter(p => !p.movel && !p.noCollide), postas = [], recusou = [];
      const segs = arestas.map(([a, b]) => { const A = nos[a], B = nos[b], n = Math.ceil(Math.hypot(B.x - A.x, B.z - A.z) / 0.25) || 1; return Array.from({ length: n + 1 }, (_, k) => [A.x + (B.x - A.x) * k / n, A.z + (B.z - A.z) * k / n]); }).flat();
      const reservado = [...m.guardas, ...m.moradores, m.chefe, ...m.chefe.recuos, ...m.entradas].map(p => [p.x, p.z, 1.8]).concat(m.baus.map(p => [p.x, p.z, 4]));
      const vaos = [...m.pisos.filter(q => q.ramp), ...m.casas.filter(c => c.entravel).flatMap(c => [c.porta, ...c.portas].filter(Boolean).map(v => (v.z0 !== undefined ? { x0: v.face === 'L' ? c.x1 : c.x0, x1: v.face === 'L' ? c.x1 : c.x0, z0: v.z0, z1: v.z1 } : { x0: v.x0, x1: v.x1, z0: v.face === 'S' ? c.z1 : c.z0, z1: v.face === 'S' ? c.z1 : c.z0 })))];
      const folgado = q => { const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, r = Math.hypot(q.x1 - q.x0, q.z1 - q.z0) / 2, e = t.heightAt.pista.em(cx, cz);
        return cx > 463 && cz > -37 && cz < 87 && (!e || e.d > 12.5 + r) && segs.every(p => aCaixa(q, p[0], p[1]) > 0.8) && reservado.every(p => aCaixa(q, p[0], p[1]) > p[2]) && vaos.every(v => Math.hypot(Math.max(0, v.x0 - q.x1, q.x0 - v.x1), Math.max(0, v.z0 - q.z1, q.z0 - v.z1)) > 1.6); };
      let longe = 0;
      while (postas.length < 4000) {
        const [a, b] = arestas[Math.floor(rnd() * arestas.length)], A = nos[a], B = nos[b], k = rnd(), x = A.x + (B.x - A.x) * k + (rnd() - 0.5) * 7, z = A.z + (B.z - A.z) * k + (rnd() - 0.5) * 7;
        const y = t.groundAt(x, z, A.y + (B.y - A.y) * k + 0.3), hx = 0.12 + rnd() * 0.8, hz = 0.12 + rnd() * 0.8, alto = rnd() < 0.2 ? rnd() * 2.2 : 0, q = { x0: x - hx, x1: x + hx, y0: y + alto - 0.05, y1: y + alto + 0.3 + rnd() * 1.8, z0: z - hz, z1: z + hz };
        if (minhas.some(w => w.x0 < q.x1 && w.x1 > q.x0 && w.z0 < q.z1 && w.z1 > q.z0 && w.y0 < q.y1 && w.y1 > q.y0 + 0.15)) continue;
        const livre = Fav.livreParaMovel(m, q); if (folgado(q)) { longe++; if (!livre) recusou.push(rel(M, { x, y, z }) + ' ' + Fav.estorvoDoMovel(m, q)); }
        if (livre) postas.push(q);
      }
      assert.ok(longe > 400, `só ${longe} caixas longe de tudo`); assert.deepEqual(recusou, [], `semente ${s}: recusou ${recusou.length} caixas longe de toda passagem`);
      const meio = arestas.filter(([a, b]) => { const p = { x: (nos[a].x + nos[b].x) / 2, z: (nos[a].z + nos[b].z) / 2 }, y = t.groundAt(p.x, p.z, Math.max(nos[a].y, nos[b].y)); return Fav.livreParaMovel(m, { x0: p.x - 0.2, x1: p.x + 0.2, z0: p.z - 0.2, z1: p.z + 0.2, y0: y, y1: y + 0.8 }); });
      assert.equal(meio.length, 0, `semente ${s}: aceitou caixa no meio de ${meio.length} rotas`);
      const cheio = [...M.paredes.filter(w => !w.movel), ...postas];
      const travam = await semPasso(Passo, M, cheio); assert.deepEqual(travam, [], `semente ${s}: com o morro cheio, ${travam.length} rotas que o inimigo não completa`);
      const r = criarPasseio({ t, paredes: cheio, area: AREA, pulo: false }).encher(asfalto(M)), sem = [...nos, ...m.baus.map(b => ({ x: b.x, y: b.y, z: b.z + 0.9 }))].filter(p => !Number.isFinite(r.tempo(p.x, p.z, p.y, 0.75)));
      assert.deepEqual(sem.map(p => rel(M, p)), [], `semente ${s}: com o morro cheio, ${sem.length} lugares sem alcance`);
      assert.ok(deCarro(M, cheio)(LARGO(M)), `semente ${s}: com o morro cheio, o largo não recebe carro`);
    }
  });
});
