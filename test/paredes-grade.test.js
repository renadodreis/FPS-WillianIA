'use strict';
/* A grade das paredes (js/paredes.js, `criarConsultaParedes`): a bala, a visada e o corpo do
   jogo, do servidor e dos bots passam por ela. Ela só pode ser mais RÁPIDA que varrer a lista:
   todo número sai igual, bit a bit, ao da varredura simples (test/helpers/varredura.js).

   Com o Morro do Vagalume a lista foi de 1 782 para 4 485 caixas (com os móveis), e a reta
   disparada do outro lado do mapa ficou 55 % mais cara; dentro do morro, 5 a 9 vezes.

   Mutantes (cada um reprova):
     1. a reta para na primeira célula com parede, sem ver se a seguinte tem uma mais perto: 22,62 m em vez de 22,55;
     2. a parede entra só na célula do centro dela, e não em todas que toca: a bala a 2,3 m de uma casa atravessa;
     3. o corpo empurrado para outra célula continua lendo a antiga: para a 25 cm do lugar;
     4. ao mudar de célula o corpo pula a parede seguinte: 8 mm (recomeçar a lista em vez de seguir trava o laço: ele
        fica pingando entre duas paredes para sempre);
     5. grade de uma célula só: longe do morro, de 7,4 para 10,6 µs;
     6. a lista viva sem conferir o último item: a troca de uma parede por outra passa batida;
     7. sem a folga de 1 cm: a reta que corre na divisa de duas células atravessa a parede.
   Rodar isolado: `node --test test/paredes-grade.test.js` (Node puro). */
const { describe, it, before } = require('node:test'), assert = require('node:assert'), Simples = require('./helpers/varredura');
const { importar, mundoReal } = require('./helpers/pve-mundo');
let Par, Fav; before(async () => { [Par, Fav] = [await importar('paredes.js'), await importar('favela.js')]; });
const SEMENTES = [424242, 777, 1174428396];

/* retas onde a grade pode errar: rentes a face e quina, nas divisas dela, paralelas aos eixos, de fora do mapa, de dentro da parede */
function retas(paredes, r, n) {
  const entre = (a, b) => a + (b - a) * r(), umDe = l => l[Math.floor(r() * l.length)], gx = Math.min(...paredes.map(b => b.x0)) - 2.5, gz = Math.min(...paredes.map(b => b.z0)) - 2.5, l = [];
  while (l.length < n) {
    const b = umDe(paredes), jeito = l.length % 8, o = { x: b.x0 + entre(-30, 30), y: b.y0 + entre(-1, 4), z: b.z0 + entre(-30, 30) };
    let alvo = { x: umDe([b.x0, b.x1, entre(b.x0, b.x1)]), y: umDe([b.y0, b.y1, entre(b.y0, b.y1)]), z: umDe([b.z0, b.z1, entre(b.z0, b.z1)]) }, max = umDe([20, 60, 150, 900, Infinity]);
    if (jeito === 1) { o.x = umDe([b.x0, b.x1, gx + 6 * Math.floor(r() * 160)]); alvo.x = o.x; }                // no plano da face, ou na divisa da grade
    if (jeito === 2) { o.z = umDe([b.z0, b.z1, gz + 6 * Math.floor(r() * 160)]); alvo.z = o.z; o.y = alvo.y; }
    if (jeito === 3) { const e = umDe(['x', 'y', 'z']); alvo = { ...o, [e]: o[e] + umDe([-1, 1]) }; }          // paralela a um eixo (a vertical é a do paraquedas e a da chuva)
    if (jeito === 4) o.x += umDe([-1, 1]) * 900;                                                                    // de fora do mapa
    if (jeito === 5) { o.x = entre(b.x0, b.x1); o.y = entre(b.y0, b.y1); o.z = entre(b.z0, b.z1); alvo = { x: o.x + entre(-9, 9), y: o.y + entre(-2, 2), z: o.z + entre(-9, 9) }; }      // nasce dentro da parede
    if (jeito === 6) { alvo.x = o.x + entre(-3e-8, 3e-8); max = 400; }                                              // quase paralela
    const v = { x: alvo.x - o.x, y: alvo.y - o.y, z: alvo.z - o.z }, len = Math.hypot(v.x, v.y, v.z); if (len < 1e-6) continue;
    l.push([o, { x: v.x / len, y: v.y / len, z: v.z / len }, max, alvo]);
  }
  return l;
}

describe('a grade das paredes', () => {
  it('60 mil retas e 60 mil segmentos dão o mesmo número que a varredura simples, com a cidade de pé e destruída', async () => {
    let bateu = 0;
    for (const s of SEMENTES) {
      const { mundo } = await mundoReal(s), r = Par.mulberry32(s ^ 5);
      for (const paredes of [Par.paredesDoJogo(mundo), Par.paredesComCidadeDestruida(mundo)]) {
        const q = Par.criarConsultaParedes(paredes);
        for (const [o, d, max, alvo] of retas(paredes, r, 10000)) {
          const quer = Simples.raio(paredes, o, d, max), deu = q.raio(o, d, max);
          if (deu !== quer) assert.fail(`semente ${s}: a grade diz ${deu}, a varredura ${quer} em ${JSON.stringify([o, d, max])}`);
          if (quer < Infinity) bateu++;
          assert.equal(q.segmentoBloqueado(o, alvo), Simples.segmentoBloqueado(paredes, o, alvo), `semente ${s}: segmento ${JSON.stringify([o, alvo])}`);
          assert.equal(q.contem(o), Simples.contem(paredes, o), `semente ${s}: ponto ${JSON.stringify(o)}`);
        }
      }
    }
    assert.ok(bateu > 25000, `só ${bateu} retas batem em parede`);
  });

  it('60 mil corpos são empurrados para o mesmo lugar, do tamanho de um bicho ao de um helicóptero', async () => {
    let mexeu = 0, longe = 0;
    for (const s of SEMENTES) {
      const paredes = Par.paredesDoJogo((await mundoReal(s)).mundo), q = Par.criarConsultaParedes(paredes), r = Par.mulberry32(s ^ 9), solidas = paredes.filter(b => !b.noCollide);
      for (let i = 0; i < 20000; i++) {
        const b = solidas[Math.floor(r() * solidas.length)], raio = [0.25, 0.42, 0.42, 1.5, 2.3][i % 5], f = raio * 1.1;
        const a = { x: b.x0 - f + r() * (b.x1 - b.x0 + 2 * f), y: b.y0 - 1 + r() * (b.y1 - b.y0 + 1.5), z: b.z0 - f + r() * (b.z1 - b.z0 + 2 * f) }, c = { ...a }, x = a.x, z = a.z;
        q.empurrar(a, raio, 1.7); Simples.empurrar(paredes, c, raio, 1.7);
        if (a.x !== c.x || a.z !== c.z) assert.fail(`semente ${s}, raio ${raio}: a grade põe em (${a.x}, ${a.z}), a varredura em (${c.x}, ${c.z}); saiu de (${x}, ${c.y}, ${z})`);
        const d = Math.hypot(a.x - x, a.z - z); if (d) mexeu++; if (d > 6) longe++;
      }
    }
    assert.ok(mexeu > 30000 && longe > 50, `${mexeu} corpos empurrados, ${longe} para mais de 6 m`);
  });

  it('as paredes em volta de quem anda são as mesmas da varredura, cada uma uma vez', async () => {
    let achou = 0, vazio = 0;
    for (const s of SEMENTES) {
      const paredes = Par.paredesDoJogo((await mundoReal(s)).mundo), q = Par.criarConsultaParedes(paredes), r = Par.mulberry32(s ^ 13), id = new Map(paredes.map((b, i) => [b, i]));
      for (let i = 0; i < 4000; i++) {
        const b = paredes[Math.floor(r() * paredes.length)], x = b.x0 + (r() - 0.5) * 60, z = b.z0 + (r() - 0.5) * 60, m = [0, 0.4, 8, 17][i % 4], l = [];
        q.emVolta(x - m, x + m, z - m, z + m, p => l.push(id.get(p)));
        const quer = []; paredes.forEach((p, k) => { if (!p.noCollide && p.x0 <= x + m && p.x1 >= x - m && p.z0 <= z + m && p.z1 >= z - m) quer.push(k); });
        assert.deepEqual(l.sort((a, b) => a - b), quer, `semente ${s}: em volta de (${x}, ${z}), a ${m} m`); achou += quer.length; if (!quer.length) vazio++;
      }
    }
    assert.ok(achou > 100000 && vazio > 500, `${achou} paredes achadas, ${vazio} lugares sem nenhuma`);
  });

  it('corpo maior que o previsto refaz a grade com a folga dele', async () => {
    const paredes = Par.paredesDoJogo((await mundoReal(424242)).mundo), q = Par.criarConsultaParedes(paredes), r = Par.mulberry32(3);
    for (let i = 0; i < 3000; i++) {
      const b = paredes[Math.floor(r() * paredes.length)], a = { x: b.x0 - 6 + r() * 12, y: b.y0, z: b.z0 - 6 + r() * 12 }, c = { ...a };
      q.empurrar(a, 5.5, 3); Simples.empurrar(paredes, c, 5.5, 3); assert.deepEqual(a, c);
    }
  });

  it('a lista é viva: parede que entra, sai ou é trocada vale na consulta seguinte', () => {
    const caixa = (x, extra) => ({ x0: x, x1: x + 1, y0: 0, y1: 3, z0: -5, z1: 5, ...extra }), W = [], q = Par.criarConsultaParedes(W), o = { x: 0, y: 1, z: 0 }, d = { x: 1, y: 0, z: 0 };
    const corpo = x => { const p = { x, y: 0, z: 0 }; q.empurrar(p, 0.42, 1.7); return p.x; };
    assert.equal(q.raio(o, d, 100), Infinity); assert.equal(corpo(8.8), 8.8); assert.equal(q.contem({ x: 9.5, y: 1, z: 0 }), false);
    W.push(caixa(9)); assert.equal(q.raio(o, d, 100), 9); assert.equal(corpo(8.8), 9 - 0.42); assert.equal(q.contem({ x: 9.5, y: 1, z: 0 }), true);
    W[0] = caixa(400); assert.equal(q.raio(o, d, 1000), 400, 'trocou a parede e a grade não viu');
    W[0].x0 = 300; q.invalidar(); assert.equal(q.raio(o, d, 1000), 300);
    W.push(caixa(20, { noBullet: true }), caixa(50, { noCollide: true })); assert.equal(q.raio(o, d, 1000), 50); assert.equal(corpo(19.8), 20 - 0.42); assert.equal(corpo(50.2), 50.2);
    W.length = 0; assert.equal(q.raio(o, d, 1000), Infinity);
  });

  it('o morro não custa nada a quem está longe dele, e dentro dele a reta sai muito mais barata que varrendo', async t => {
    const { t: terreno, mundo } = await mundoReal(424242), com = Par.paredesDoJogo(mundo), m = Fav.montadaDe(terreno.heightAt), doMorro = new Set(m.pecas), sem = com.filter(w => !doMorro.has(w)), r = Par.mulberry32(8), entre = (a, b) => a + (b - a) * r();
    assert.ok(com.length - sem.length > 1000);
    const longe = Array.from({ length: 3000 }, () => { const x = entre(-450, 330), z = entre(-450, 450), a = entre(0, 6.28), d = entre(10, 100), h = terreno.heightAt; return [{ x, y: h(x, z) + 1.6, z }, { x: x + Math.cos(a) * d, y: h(x + Math.cos(a) * d, z + Math.sin(a) * d) + 1.1, z: z + Math.sin(a) * d }]; });
    const N = m.caminhos.nos, dentro = Array.from({ length: 3000 }, () => { const a = N[Math.floor(r() * N.length)], b = N[Math.floor(r() * N.length)]; return [{ x: a.x, y: a.y + 1.6, z: a.z }, { x: b.x, y: b.y + 1.1, z: b.z }]; });
    const qCom = Par.criarConsultaParedes(com), qSem = Par.criarConsultaParedes(sem), menor = {}; let v = 0;
    const cronometra = (nome, f, retas) => { const t0 = process.hrtime.bigint(); for (const [a, b] of retas) v += f(a, b) ? 1 : 0; menor[nome] = Math.min(menor[nome] ?? Infinity, Number(process.hrtime.bigint() - t0) / retas.length / 1000); };
    for (let i = 0; i < 40; i++) {      // intercalado, e vale a melhor volta: a carga da máquina atinge todos
      cronometra('longe com', qCom.segmentoBloqueado, longe); cronometra('longe sem', qSem.segmentoBloqueado, longe); cronometra('dentro', qCom.segmentoBloqueado, dentro);
      if (i < 4) cronometra('varrendo', (a, b) => Simples.segmentoBloqueado(com, a, b), dentro.slice(0, 200));
    }
    t.diagnostic(`µs por reta: longe ${menor['longe sem'].toFixed(2)} sem o morro, ${menor['longe com'].toFixed(2)} com ele; dentro ${menor.dentro.toFixed(2)}, varrendo ${menor.varrendo.toFixed(2)}`);
    assert.ok(menor['longe com'] < menor['longe sem'] * 1.25, `longe do morro a reta foi de ${menor['longe sem'].toFixed(2)} para ${menor['longe com'].toFixed(2)} µs`);
    assert.ok(menor.dentro * 15 < menor.varrendo && v > 0, `dentro do morro: ${menor.dentro.toFixed(2)} µs contra ${menor.varrendo.toFixed(2)} varrendo`);
  });
});
