/* ================================================================
   A BASE MILITAR POR DENTRO (js/base-militar.js), em Node puro, 6 sementes.

   O pátio era areia vazia com três pares de tábuas cruzadas. Agora tem barracas,
   contêiner, guarita com cancela, rádio debaixo da rede, mastro, antena, holofote,
   munição e tambores. O que este arquivo cobra é o que o acabamento podia quebrar:

     1. o miolo onde o sorteio põe os guardas e o corredor do caminhão seguem livres;
     2. nada boia: debaixo de toda peça que toca o chão não há vão, em encosta também;
     3. nada sai do cercado, e são poucas caixas (o custo da reta dos bots);
     4. a bala para no que parece sólido (contêiner, guarita, lona) e passa pela boca
        da barraca; o corpo não atravessa a lona.

   Âncora: as peças e os triângulos que js/structures.js DESENHA, contra o relevo e
   contra a consulta de bala do jogo.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');
const Bots = require('../scripts/bots.js');

const importar = f => import(url.pathToFileURL(path.join(__dirname, '..', 'js', f)).href);
const SEMENTES = [424242, 777, 1, 2026, 31337, 99];
let P, T, B;
const mundos = [];
before(async () => {
  [P, T, B] = await Promise.all([importar('paredes.js'), importar('telhados.js'), importar('base-militar.js')]);
  for (const s of SEMENTES) {
    const t = await Bots.createBotTerrain(s);
    mundos.push({ s, H: t.heightAt, m: P.construirMundoSolido({ worldSeed: s, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY }) });
  }
});
const cada = fn => { for (const { s, H, m } of mundos) m.plano.bases.forEach((b, i) => fn({ s, H, m, b, i, pecas: m.pecas.quarteis[i].pecas })); };
const caixa = p => P.caixaDaPeca(p);

describe('A base militar por dentro', () => {
  it('o miolo dos guardas e o corredor do caminhão ficam livres de peça sólida', () => {
    let n = 0;
    cada(({ s, b, i, pecas }) => {
      for (const p of pecas.filter(p => p.solida)) {
        const c = caixa(p); n++;
        const cruza = (x0, x1, z0, z1) => c.x1 - b.x > x0 && c.x0 - b.x < x1 && c.z1 - b.z > z0 && c.z0 - b.z < z1;
        assert.ok(!cruza(-12.5, 12.5, -8.5, 8.5), `semente ${s}, base ${i}: ${p.parte} em cima de onde nasce guarda`);
        assert.ok(!cruza(-3, 3, -8, 16), `semente ${s}, base ${i}: ${p.parte} no corredor do caminhão`);
        assert.ok(!cruza(-6.5, -3.5, -9.5, -6.5), `semente ${s}, base ${i}: ${p.parte} em cima do baú`);
      }
    });
    assert.ok(n > 200, `cenário: só ${n} peças sólidas`);
  });

  it('nada boia: a peça mais baixa de cada coisa desce até o chão em toda a pegada', () => {
    const ruins = [];
    cada(({ s, H, i, pecas }) => {
      const pes = pecas.filter(p => p.pe);
      assert.ok(pes.length >= 15, `cenário: base com só ${pes.length} coisas apoiadas no chão`);
      for (const p of pes) {
        const c = caixa(p);
        for (let u = 0; u <= 4; u++) for (let v = 0; v <= 4; v++) {
          const vao = c.y0 - H(c.x0 + (c.x1 - c.x0) * u / 4, c.z0 + (c.z1 - c.z0) * v / 4);
          if (vao > 0) { ruins.push(`${s}/${i} ${p.parte}: ${vao.toFixed(2)} m`); u = v = 9; }
        }
      }
    });
    assert.deepEqual(ruins, []);
  });

  it('tudo dentro do cercado, e no máximo 75 caixas de bala por base', () => {
    cada(({ s, b, i, pecas }) => {
      for (const p of pecas) {
        const c = caixa(p);
        assert.ok(c.x0 > b.x - 21.5 && c.x1 < b.x + 21.5 && c.z0 > b.z - 15.5 && c.z1 < b.z + 15.6, `semente ${s}, base ${i}: ${p.parte} fora do muro`);
      }
      const n = pecas.filter(p => p.solida).length;
      assert.ok(n <= 75, `semente ${s}, base ${i}: ${n} caixas de bala`);
    });
  });

  it('a bala para no contêiner, na guarita e nos tambores', () => {
    cada(({ s, m, b, i, pecas }) => {
      const C = P.criarConsultaParedes(m.paredes);
      for (const nome of ['conteiner', 'guarita', 'tambores', 'gerador']) {
        const cs = pecas.filter(p => p.parte === nome && !p.recheio).map(caixa); assert.ok(cs.length, `sem ${nome}`);
        const c = cs.reduce((a, q) => ((q.x1 - q.x0) * (q.y1 - q.y0) * (q.z1 - q.z0) > (a.x1 - a.x0) * (a.y1 - a.y0) * (a.z1 - a.z0) ? q : a));
        const y = (c.y0 + c.y1) / 2 + 0.2, z = (c.z0 + c.z1) / 2;
        const d = C.raio({ x: c.x0 - 0.6, y, z }, { x: 1, y: 0, z: 0 }, c.x1 - c.x0 + 1);
        assert.ok(Math.abs(d - 0.6) < 0.13, `semente ${s}, base ${i} (${b.x | 0}, ${b.z | 0}): a bala passou da face de ${nome} (${d})`);
      }
    });
  });

  it('a lona segura a bala e o corpo; pela boca da barraca se entra', () => {
    cada(({ s, H, m, b, i }) => {
      const C = P.criarConsultaParedes(m.paredes);
      for (const q of B.BARRACAS) {
        const tenda = T.barracaMilitar({ ...q, x: b.x + q.x, z: b.z + q.z, heightAt: H });
        const tris = tenda.malhas.flatMap(k => k.tris);
        const bate = (o, d) => { let perto = Infinity; for (let k = 0; k < tris.length; k += 3) { const t = mt(o, d, tris[k], tris[k + 1], tris[k + 2]); if (t < perto) perto = t; } return perto; };
        const x = b.x + q.x, z = b.z + q.z, onde = `semente ${s}, base ${i}, barraca (${q.x}, ${q.z})`;
        // do meio da barraca, à altura do peito, até 0,8 m do chão em cada borda (a reta acompanha a encosta)
        const ate = (dx, dz) => { const o = [x, H(x, z) + 1.2, z], ax = x + dx * (q.comp / 2 + 0.5), az = z + dz * (q.larg / 2 + 0.5), v = [ax - o[0], H(ax, az) + 0.8 - o[1], az - o[2]], L = Math.hypot(...v); return bate(o, v.map(k => k / L)) / L; };
        for (const [dx, dz] of [[0, 1], [0, -1], [-q.boca, 0]]) assert.ok(ate(dx, dz) < 1.05, `${onde}: a lona falta para (${dx}, ${dz})`);
        assert.ok(ate(q.boca, 0) > 1.05, `${onde}: a boca está fechada`);
        // o corpo, empurrado de fora para dentro pelo lado comprido, para na lona; pela boca, passa
        const lado = { x, y: H(x, z + q.larg / 2 + 0.1), z: z + q.larg / 2 + 0.1 }; C.empurrar(lado, 0.42, 1.7);
        assert.ok(lado.z > z + q.larg / 2 + 0.3, `${onde}: o corpo atravessa a lona (${(lado.z - z).toFixed(2)})`);
        const boca = { x: x + q.boca * q.comp / 2, y: H(x + q.boca * q.comp / 2, z), z }, antes = { ...boca }; C.empurrar(boca, 0.42, 1.7);
        assert.ok(Math.hypot(boca.x - antes.x, boca.z - antes.z) < 0.01, `${onde}: algo tapa a boca`);
      }
    });
  });
});

/* de pé (e no pulo rente à lateral) o olho não encosta na lona: a menos de 15 cm a câmera corta o pano (plano
   próximo de 8 cm, na quina da tela) e o jogador via o pátio através da barraca. A lateral barrava o corpo só na
   beira do pano, onde a lona está a 1,40 m do chão e o olho a 1,62 m */
describe('Barraca: o olho fica debaixo da lona', () => {
  it('em todo lugar de dentro onde o corpo cabe, a lona está a 17 cm ou mais acima do olho', () => {
    const ruins = []; let lugares = 0;
    cada(({ s, H, m, b, i }) => {
      const C = P.criarConsultaParedes(m.paredes);
      for (const q of B.BARRACAS) {
        const tris = T.barracaMilitar({ ...q, x: b.x + q.x, z: b.z + q.z, heightAt: H }).malhas.flatMap(k => k.tris);
        for (let u = -q.comp / 2 + 0.05; u < q.comp / 2; u += 0.15) for (let v = -q.larg / 2 + 0.05; v < q.larg / 2; v += 0.1) for (const pulo of [0, 0.9]) {
          const x = b.x + q.x + u, z = b.z + q.z + v, p = { x, y: H(x, z) + pulo, z }; C.empurrar(p, 0.42, 1.7);
          if (Math.hypot(p.x - x, p.z - z) > 0.01) continue;
          if (pulo) { if (Math.abs(v) > 1.6) ruins.push(`semente ${s}, base ${i}, barraca (${q.x}, ${q.z}): no pulo o corpo passa da lateral em ${v.toFixed(2)}`); continue; }
          lugares++; let alto = Infinity;
          for (let k = 0; k < tris.length; k += 3) alto = Math.min(alto, mt([x, p.y + 1.62, z], [0, 1, 0], tris[k], tris[k + 1], tris[k + 2]));
          if (!(alto >= 0.17 && alto < 2)) ruins.push(`semente ${s}, base ${i}, barraca (${q.x}, ${q.z}): lona a ${alto.toFixed(2)} m do olho em ${u.toFixed(2)}, ${v.toFixed(2)}`);
        }
      }
    });
    assert.ok(lugares > 300, `cenário: só ${lugares} lugares`);
    assert.deepEqual(ruins.slice(0, 6), [], `${ruins.length} de ${lugares}`);
  });
});

function mt(o, d, a, b, c) {        // Möller–Trumbore, sem o do jogo
  const s = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], x = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], e = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const e1 = s(b, a), e2 = s(c, a), h = x(d, e2), det = e(e1, h); if (Math.abs(det) < 1e-9) return Infinity;
  const t = s(o, a), u = e(t, h) / det; if (u < 0 || u > 1) return Infinity;
  const q = x(t, e1), v = e(d, q) / det; if (v < 0 || u + v > 1) return Infinity;
  const k = e(e2, q) / det; return k > 1e-6 ? k : Infinity;
}
