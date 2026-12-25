/* ================================================================
   A QUEDA TEM CORPO (js/quedalivre.js): quem desce de paraquedas bate em parede,
   resvala no que não tem piso em cima e pousa em pé onde cabe.

   O DEFEITO (laudo online-1 e online-4): a queda só perguntava ao `groundAt` onde
   era o chão. No morro 25 % das descidas atravessavam casa e na cidade 41 %; quem
   acabava dentro do sólido era cuspido pelo colisor de quem anda, até 6,05 m num
   quadro só, e com a aba escondida (meio segundo por passo) furava o telhado.

   A RÉGUA é daqui: a parede é o segmento do centro do corpo contra as caixas do
   mundo; o que acontece depois do pouso é o `playerUpdate` escrito à mão
   (`quemAnda`: círculo, malha da pedra, parede e carro), e não o módulo. O caso
   "a conta de antes" passa a regra velha pela mesma régua: ela tem de reprovar.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { mundoComPisos, importar, sorteador } = require('./helpers/piso-node.js');

const Q = 1 / 60, MEIA = { buggy: 1.8, esportivo: 1.9, caminhao: 2.7 };
let QL, Obst;
const mundos = new Map();

async function mundo(semente) {
  if (mundos.has(semente)) return mundos.get(semente);
  const W = await mundoComPisos(semente), t = W.t, [Vul, VV, Par] = await Promise.all(['vulcao-solido.js', 'veiculo-vida.js', 'paredes.js'].map(importar)), { empurrar } = Par.criarConsultaParedes(W.S.walls);
  const rocha = (x, z) => Vul.chaoDoVulcao(W.vulcao, x, z, t.heightAt, t.VOLCANO);
  const carros = VV.frotaDoPlano(W.mundo.plano, t.heightAt).filter(v => MEIA[v.tipo]).map(v => ({ x: v.x, y: v.y, z: v.z, r: MEIA[v.tipo] * 0.9 }));
  const M = { W, t, carros, empurrar, queda: QL.criarQueda({ groundAt: t.groundAt, heightAt: t.heightAt, obstaclesNear: t.obstaclesNear, collide: empurrar, vulcao: rocha, veiculos: () => carros, borda: 539 }) };
  /* paredes que seguram corpo, por casa de 4 m */
  const grade = new Map(), ch = (i, j) => (i + 512) * 4096 + j + 512;
  for (const w of W.S.walls) {
    if (w.noCollide) continue;
    for (let i = Math.floor(w.x0 / 4); i <= Math.floor(w.x1 / 4); i++) for (let j = Math.floor(w.z0 / 4); j <= Math.floor(w.z1 / 4); j++) { if (!grade.has(ch(i, j))) grade.set(ch(i, j), []); grade.get(ch(i, j)).push(w); }
  }
  /* o segmento a→b do centro do corpo (0,9 m acima do pé) passa por dentro de uma parede? */
  M.fura = (a, b) => {
    for (let i = Math.floor(Math.min(a[0], b[0]) / 4); i <= Math.floor(Math.max(a[0], b[0]) / 4); i++) for (let j = Math.floor(Math.min(a[2], b[2]) / 4); j <= Math.floor(Math.max(a[2], b[2]) / 4); j++)
      for (const w of grade.get(ch(i, j)) || []) {
        let t0 = 0, t1 = 1;
        for (const [k, u, v] of [[0, w.x0 + 0.01, w.x1 - 0.01], [1, w.y0 - 0.9, w.y1 - 0.9], [2, w.z0 + 0.01, w.z1 - 0.01]]) {
          const d = b[k] - a[k];
          if (Math.abs(d) < 1e-9) { if (a[k] < u || a[k] > v) t1 = -1; continue; }
          t0 = Math.max(t0, Math.min((u - a[k]) / d, (v - a[k]) / d)); t1 = Math.min(t1, Math.max((u - a[k]) / d, (v - a[k]) / d));
        }
        if (t0 <= t1) return w;
      }
    return null;
  };
  /* alguma coisa que segure corpo a 3 m daqui? */
  M.cercado = (x, z) => {
    if (t.obstaclesNear(x, z).some(o => Math.hypot(o.x - x, o.z - z) < o.r + 3) || carros.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 3)) return true;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if ((grade.get(ch(Math.floor(x / 4) + i, Math.floor(z / 4) + j)) || []).some(w => x > w.x0 - 3 && x < w.x1 + 3 && z > w.z0 - 3 && z < w.z1 + 3)) return true;
    return false;
  };
  mundos.set(semente, M);
  return M;
}
/* o que segura quem anda, à mão (game.js, `playerUpdate`) */
function afasta(p, x, z, r) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { p.x = x + dx / d * r; p.z = z + dz / d * r; } }
function encosta({ t, carros, empurrar }, p) {
  const perto = t.obstaclesNear(p.x, p.z);
  for (const o of perto) {
    if (o.corpo === false || (p.x - o.x) ** 2 + (p.z - o.z) ** 2 > (o.r + 0.42) ** 2) continue;
    const topo = o.corpoAte ?? o.y1 ?? t.heightAt(o.x, o.z) + 3.4;
    if (p.y <= topo + 1.7 && !(p.y + 1.7 < o.y0)) afasta(p, o.x, o.z, o.r + 0.42);
  }
  for (const o of perto) {
    if (!o.malha || (p.x - o.x) ** 2 + (p.z - o.z) ** 2 > o.r * o.r) continue;
    for (const h of [1, 1.62]) {
      const y = p.y + h, dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 1;
      if (y < o.y0 || y > o.y1 || !Obst.dentroDaMalha(o.malha, p.x, y, p.z, o.pecas)) continue;
      let k = d; while (k < o.r + 0.05 && Obst.dentroDaMalha(o.malha, o.x + dx / d * k, y, o.z + dz / d * k, o.pecas)) k += 0.01;
      p.x = o.x + dx / d * (k + 0.1); p.z = o.z + dz / d * (k + 0.1);
    }
  }
  empurrar(p, 0.42, 1.7);
  for (const c of carros) if (Math.abs(p.y - c.y) <= 3) afasta(p, c.x, c.z, c.r + 0.42);
}
/* `seg` segundos de quem anda no rumo (dx, dz), pulando ou não: onde fica, até onde foi e o maior empurrão num quadro */
function quemAnda(M, e, dx, dz, seg, pula) {
  const p = { x: e.x, y: e.y, z: e.z }; let vy = e.vy || 0, chao = !!e.chao, longe = 0, empurrao = 0;
  for (let k = 0; k < seg * 60; k++) {
    p.x += dx * 8.6 * Q; p.z += dz * 8.6 * Q;
    if (pula && chao) { vy = 8.4; chao = false; }
    vy -= 22 * Q; p.y += vy * Q;
    const g = M.t.groundAt(p.x, p.z, p.y);
    if (p.y <= g || (chao && vy <= 0 && p.y - g < 0.55)) { p.y = g; vy = 0; chao = true; } else chao = false;
    const x = p.x, z = p.z; encosta(M, p);
    empurrao = Math.max(empurrao, Math.hypot(p.x - x, p.z - z)); longe = Math.max(longe, Math.hypot(p.x - e.x, p.z - e.z));
  }
  return { ...p, vy, chao, longe, empurrao };
}
const RUMOS = Array.from({ length: 16 }, (_, k) => [Math.cos(k * Math.PI / 8), Math.sin(k * Math.PI / 8)]);
/* quem pousou aqui sai andando ou pulando? 1,7 m direto; senão, procura um caminho de 6 m */
function sai(M, e) {
  const c = `${Math.round(e.x * 4)},${Math.round(e.y * 2)},${Math.round(e.z * 4)}`, visto = M.saidas ||= new Map();
  if (!visto.has(c)) visto.set(c, achaSaida(M, e));
  return visto.get(c);
}
function achaSaida(M, e) {
  for (const [a, b] of RUMOS) for (const pula of [false, true]) if (quemAnda(M, e, a, b, 0.6, pula).longe >= 1.7) return true;
  const visto = new Set(), fila = [e];
  while (fila.length && visto.size < 3000) {
    const q = fila.shift();
    for (const [a, b] of RUMOS) for (const pula of [false, true]) {
      const r = quemAnda(M, q, a, b, 0.2, pula), c = `${Math.round(r.x * 5)},${Math.round(r.y * 2)},${Math.round(r.z * 5)},${r.chao},${Math.round(r.vy / 3)}`;
      if (Math.hypot(r.x - e.x, r.z - e.z) >= 6) return true;
      if (!visto.has(c)) { visto.add(c); fila.push(r); }
    }
  }
  return false;
}
/* a queda de antes: integra e pergunta ao groundAt */
const semCorpo = t => (p, rx, rz, dt, e) => {
  e.vy = Math.max(e.vy - (e.aberto ? 26 : 34) * dt, e.aberto ? -8.5 : -46);
  const v = e.aberto ? 10.5 : 13; p.x += rx * v * dt; p.z += rz * v * dt; p.y += e.vy * dt;
  e.chao = t.groundAt(p.x, p.z, p.y);
  if (p.y - e.chao < 120) e.aberto = true;
  if (p.y > e.chao + 0.4) return false;
  p.y = e.chao + 0.2; return true;
};
function lugares({ W, t }) {
  const { x, z } = t.CITY, f = W.mundo.plano.forte, em = (cx, cz, r) => ({ x0: cx - r, x1: cx + r, z0: cz - r, z1: cz + r });
  return { morro: [{ x0: 452, x1: 536, z0: -34, z1: 84 }], cidade: [em(x, z, 52)], base: W.mundo.plano.bases.map(b => em(b.x, b.z, 16)), castelo: [em(f.x, f.z, 26)], nexus: [{ ...em(x, z, 14), alto: 36 }] };
}
/* `n` descidas em `areas`: rumo segurado, mirando um ponto, parado e com a aba escondida (passos de meio segundo) */
function descidas(M, areas, n, passo, r) {
  const { t } = M, topos = areas.map(a => { let y = -99; for (let x = a.x0; x <= a.x1; x++) for (let z = a.z0; z <= a.z1; z++) y = Math.max(y, t.groundAt(x, z, 500)); return y + 12; });
  const R = { n: 0, fura: [], cuspido: [], tranco: [], erguido: [], preso: [], pendurado: [], maior: 0 }, sorte = sorteador(r);
  for (let k = 0; k < n; k++) {
    const a = areas[k % areas.length], topo = topos[k % areas.length], tipo = ['rumo', 'rumo', 'rumo', 'alvo', 'parado', 'escondida'][k % 6], dt = tipo === 'escondida' ? 0.5 : Q;
    const g = sorte() * 2 * Math.PI, ax = a.x0 + sorte() * (a.x1 - a.x0), az = a.z0 + sorte() * (a.z1 - a.z0), T = (topo - t.heightAt(ax, az) - sorte() * (a.alto || 7)) / 8.5, anda = tipo === 'parado' ? 0 : 1;
    /* o próprio corpo guarda por onde passou: a fatia de dentro de um passo de meio segundo também conta */
    const rastro = [], p = { x: ax - Math.cos(g) * 10.5 * T * anda, y: topo, _z: az - Math.sin(g) * 10.5 * T * anda, get z() { return this._z; }, set z(v) { this._z = v; rastro.push([this.x, this.y, v]); } };
    const e = { ...QL.novaQueda(), aberto: true, vy: -8.5 }, onde = () => `${tipo} de (${ax.toFixed(1)}, ${az.toFixed(1)}) a (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`;
    let antes = [p.x, p.y, p.z], furou = null, seg = 0, pousou = false, tranco = 0, erguido = 0;
    for (; seg < T + 6 && !pousou; seg += dt) {
      const de = antes, d = Math.hypot(ax - p.x, az - p.z), rx = tipo === 'alvo' ? (d < 0.6 ? 0 : (ax - p.x) / d) : Math.cos(g) * anda, rz = tipo === 'alvo' ? (d < 0.6 ? 0 : (az - p.z) / d) : Math.sin(g) * anda;
      rastro.length = 0; pousou = passo(p, rx, rz, dt, e); rastro.push([p.x, p.y, p.z]);
      for (const b of rastro) { furou ||= M.fura(antes, b); antes = b; }
      if (dt === Q) { tranco = Math.max(tranco, Math.hypot(p.x - de[0], p.z - de[2]) - Math.hypot(rx, rz) * 10.5 * dt); erguido = Math.max(erguido, p.y - de[1]); }
    }
    if (p.x < a.x0 - 6 || p.x > a.x1 + 6 || p.z < a.z0 - 6 || p.z > a.z1 + 6) continue;
    R.n++;
    if (!pousou) { R.pendurado.push(onde()); continue; }
    const f = quemAnda(M, p, 0, 0, 0.7, false);
    R.maior = Math.max(R.maior, f.empurrao, tranco);
    if (furou) R.fura.push(`${onde()}: ${JSON.stringify(furou)}`);
    if (f.empurrao > 0.5) R.cuspido.push(`${onde()}: ${f.empurrao.toFixed(2)} m`);
    if (tranco > 0.2) R.tranco.push(`${onde()}: ${tranco.toFixed(2)} m`);
    if (erguido > 0.4) R.erguido.push(`${onde()}: ${erguido.toFixed(2)} m`);
    if (!sai(M, f)) R.preso.push(onde());
  }
  return R;
}

describe('a queda tem corpo', () => {
  before(async () => { [QL, Obst] = await Promise.all([importar('quedalivre.js'), importar('obstaculos.js')]); });

  it('a régua vê o defeito: a conta de antes atravessa parede e cospe o corpo', async () => {
    const M = await mundo(4163524149), L = lugares(M);
    for (const [nome, min] of [['morro', 0.15], ['cidade', 0.25], ['castelo', 0.2]]) {
      const R = descidas(M, L[nome], 300, semCorpo(M.t), 7);
      console.log(`  [antes] ${nome}: ${R.fura.length} de ${R.n} atravessam, maior empurrão ${R.maior.toFixed(2)} m`);
      assert.ok(R.fura.length > R.n * min, `${nome}: a régua só viu ${R.fura.length} de ${R.n} atravessando`);
      assert.ok(R.maior > 1.5, `${nome}: maior empurrão ${R.maior.toFixed(2)} m`);
    }
  });

  for (const semente of [4163524149, 839298181]) it(`semente ${semente}: ninguém atravessa parede, é cuspido, erguido nem fica preso, em cinco lugares`, async () => {
    const M = await mundo(semente);
    for (const [nome, areas] of Object.entries(lugares(M))) {
      const R = descidas(M, areas, 700, M.queda.passo, 7);
      console.log(`  ${nome}: ${R.n} descidas, maior empurrão ${R.maior.toFixed(3)} m`);
      assert.ok(R.n > 500, `${nome}: só ${R.n} descidas no lugar`);
      for (const c of ['fura', 'cuspido', 'tranco', 'erguido', 'preso', 'pendurado']) assert.deepEqual(R[c].slice(0, 3), [], `${nome}: ${R[c].length} de ${R.n} — ${c}`);
    }
  });

  it('o vão entre duas caixas-d\'água, que estreita embaixo: volta a subir e desce ao lado, sem furar a casa', async () => {
    const M = await mundo(839298181), e = { ...QL.novaQueda(), aberto: true, vy: -8.5 }, rastro = [];
    const p = { x: 519.43, y: 47, _z: 42.421, get z() { return this._z; }, set z(v) { this._z = v; rastro.push([this.x, this.y, v]); } };
    let de = [p.x, p.y, p.z], subiu = 0, pousou = false;
    for (let k = 0; k < 600 && !pousou; k++) { const y = p.y; pousou = M.queda.passo(p, 0, 0, Q, e); subiu += Math.max(0, p.y - y); }
    rastro.push([p.x, p.y, p.z]);
    for (const b of rastro) { assert.equal(M.fura(de, b), null, `furou parede em ${b.map(v => v.toFixed(2))}`); de = b; }
    assert.ok(pousou, 'ficou pendurado');
    assert.ok(subiu > 0, 'cenário inválido: o corpo não entrou no vão');
    assert.ok(quemAnda(M, p, 0, 0, 0.7, false).empurrao < 0.05);
  });

  it('em cima do caminhão: resvala para o lado e pousa fora dele', async () => {
    const M = await mundo(4163524149), c = M.carros.at(-1);
    for (const [dx, dz] of RUMOS) {
      const p = { x: c.x + dx * 0.7, y: c.y + 14, z: c.z + dz * 0.7 }, e = { ...QL.novaQueda(), aberto: true, vy: -8.5 }; let pousou = false, tranco = 0;
      for (let k = 0; k < 600 && !pousou; k++) { const { x, z } = p; pousou = M.queda.passo(p, 0, 0, Q, e); tranco = Math.max(tranco, Math.hypot(p.x - x, p.z - z)); }
      assert.ok(pousou && tranco <= 0.2, `pousou ${pousou}, ${tranco.toFixed(2)} m num quadro`);
      assert.ok(quemAnda(M, p, 0, 0, 0.3, false).empurrao < 0.05, 'pousou em cima do caminhão e foi empurrado por ele');
    }
  });

  /* a chapa do telhado tem 16 cm e cada fatia da queda 35: ou o corpo passava por ela, ou achava saída num ponto em que
     a sonda de 1,5 m não a via, batia nela no passo seguinte e ficava pairando ali para sempre */
  it('telhado de cabana e de torre de vigia: quem cai reto não fura a chapa nem fica pairando', async () => {
    let n = 0; const furou = [], pairou = [];
    for (const semente of [424242, 4163524149]) {
      const M = await mundo(semente), sorte = sorteador(11), telhados = M.W.solidos.filter(o => o.sourceId === 'telhado');
      assert.ok(telhados.length >= 8, `só ${telhados.length} telhados`);
      for (const o of telhados) for (let k = 0; k < 30; k++) {
        const a = sorte() * 6.283, d = Math.sqrt(sorte()) * o.r, p = { x: o.x + Math.cos(a) * d, y: o.y1 + 4 + sorte(), z: o.z + Math.sin(a) * d }, e = QL.novaQueda(), rapido = k % 2; let pousou = false, dentro = null; n++;
        for (let i = 0; i < 400 && !pousou; i++) {
          const y = p.y, { x, z } = p;
          pousou = rapido ? M.queda.cair(p, 0, -42, 0, 0.1, e) : M.queda.passo(p, 0, 0, Q, e);
          /* o tronco e o olho, de 4 em 4 cm, só na descida reta (de lado ele resvala por fora) */
          if (p.x === x && p.z === z) for (const alto of [1, 1.62]) for (let h = y; h > p.y && !dentro; h -= 0.04) if (Obst.dentroDaMalha(o.malha, x, h + alto, z, o.pecas)) dentro = h;
        }
        const onde = `${semente}: ${[p.x, p.y, p.z].map(v => v.toFixed(2))}`;
        if (dentro) furou.push(onde);
        if (!pousou) pairou.push(onde);
      }
    }
    assert.deepEqual(pairou.slice(0, 3), [], `${pairou.length} de ${n} não pousam`);
    assert.deepEqual(furou.slice(0, 3), [], `${furou.length} de ${n} furam o telhado`);
  });

  it('em campo aberto a trajetória é a de sempre, bit a bit', async () => {
    const M = await mundo(4163524149), { t } = M, antes = semCorpo(t), sorte = sorteador(31);
    let iguais = 0, lentas = 0;
    for (let k = 0; k < 4000; k++) {
      const x = (sorte() - 0.5) * 1000, z = (sorte() - 0.5) * 1000, g = sorte() * 6.283, curso = sorte(), dt = [1 / 60, 1 / 72, 1 / 30, 0.1][k % 4];
      const a = { x, y: t.groundAt(x, z, 999) + 60 + sorte() * 120, z }, b = { ...a }, ea = QL.novaQueda(), eb = QL.novaQueda();
      let aberto = true, pousou = false;
      for (let i = 0; i < 2000 && !pousou; i++) {
        pousou = antes(a, Math.cos(g) * curso, Math.sin(g) * curso, dt, ea);
        aberto = !M.cercado(a.x, a.z) && Math.max(Math.abs(a.x), Math.abs(a.z)) < 535 && !(a.y - ea.chao < 6 && t.slopeAt(a.x, a.z) > 1);
        if (!aberto) break;
        const pousouB = M.queda.passo(b, Math.cos(g) * curso, Math.sin(g) * curso, dt, eb);
        /* quadro lento anda em fatias: pousa na que encosta no chão, até um quadro antes. O voo até lá é o mesmo */
        if (dt > Q && (pousou || pousouB)) { lentas++; break; }
        assert.ok(a.x === b.x && a.y === b.y && a.z === b.z && pousou === pousouB, `queda ${k}, passo ${i} (${dt.toFixed(3)} s): ${[a.x, a.y, a.z]} contra ${[b.x, b.y, b.z]}`);
      }
      if (dt <= Q && aberto && pousou) iguais++;
    }
    console.log(`  em campo aberto: ${iguais} quedas iguais até o pouso, ${lentas} em quadro lento iguais até a última fatia`);
    assert.ok(iguais > 400 && lentas > 400, `só ${iguais} e ${lentas} quedas em campo aberto`);
  });
});
