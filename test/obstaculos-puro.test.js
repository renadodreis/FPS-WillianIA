/* ================================================================
   OBSTÁCULOS — js/obstaculos.js é PURO e serve ao processo dos bots.

   Sem navegador:
     • o grafo de import só tem módulos relativos do jogo (nem `three`), sem
       DOM e sem Math.random;
     • não encosta no Math.random global (roda com ele ARMADO para explodir);
     • é determinístico por semente, e sementes diferentes dão vegetação
       diferente;
     • o que NÃO podia mudar não mudou: os POIs (mercado, refúgio, barris) e
       a tenda estão EXATAMENTE onde o cliente antigo os punha (números
       capturados do jogo em ed120ed, antes desta entrega);
     • a vegetação respeita as exclusões (cidade, vulcão, rota do castelo,
       sítios das construções e dos POIs, spawn);
     • a consulta segmento × cilindros bate com uma âncora de força bruta
       (marcha de 1 cm, ponto-dentro-de-cilindro com a regra da bala) em
       segmentos sorteados pelo mapa inteiro.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
const Bots = require('../scripts/bots.js');
const { mulberry32 } = require('../server.js');

const JS = path.join(__dirname, '..', 'js');
const importar = f => import(url.pathToFileURL(path.join(JS, f)).href);

async function obstaculosDe(semente) {
  const Ob = await importar('obstaculos.js');
  const Par = await importar('paredes.js');
  const { CFG } = await importar('config.js');
  const t = await Bots.createBotTerrain(semente);
  const mundo = Par.construirMundoSolido({ worldSeed: semente, heightAt: t.heightAt, slopeAt: t.slopeAt,
    WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
  const args = { worldSeed: semente, heightAt: t.heightAt, slopeAt: t.slopeAt, biomeAt: t.biomeAt,
    noise: (x, z) => t.simplex.noise(x, z), WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY, VOLCANO: t.VOLCANO,
    sitios: mundo.plano.sites, WORLD_SIZE: CFG.WORLD_SIZE, TREE_COUNT: CFG.TREE_COUNT, ROCK_COUNT: CFG.ROCK_COUNT };
  return { Ob, t, mundo, args, ob: Ob.construirObstaculos(args), CFG };
}

describe('obstaculos.js é dado puro', () => {
  it('o grafo de import só tem módulos relativos do próprio jogo, nenhum pacote e nenhum DOM', () => {
    const vistos = new Set();
    const pendentes = ['obstaculos.js'];
    while (pendentes.length) {
      const f = pendentes.pop();
      if (vistos.has(f)) continue;
      vistos.add(f);
      const src = fs.readFileSync(path.join(JS, f), 'utf8');
      const codigo = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      for (const m of codigo.matchAll(/^\s*import\s[^'"]*['"]([^'"]+)['"]/gm)) {
        const esp = m[1];
        assert.ok(esp.startsWith('./'), `${f} importa o pacote "${esp}" — o processo dos bots não pode depender disso`);
        pendentes.push(path.normalize(esp));
      }
      for (const proibido of [/\bdocument\s*[.[]/, /\bwindow\s*[.[]/, /\bglobalThis\b/, /\bTHREE\s*\./, /Math\.random\s*\(/])
        assert.ok(!proibido.test(codigo), `${f} usa ${proibido} — não é mais dado puro`);
    }
    assert.ok(vistos.has('paredes.js'), `pré-condição: o grafo é ${[...vistos]}`);
  });

  it('não consome o Math.random global (roda com ele armado para explodir)', async () => {
    const { Ob, args } = await obstaculosDe(424242);
    const R = Math.random;
    let chamadas = 0;
    Math.random = () => { chamadas++; throw new Error('obstaculos.js chamou Math.random'); };
    try {
      const o = Ob.construirObstaculos(args);
      Ob.criarConsultaObstaculos(o.solidos, { heightAt: args.heightAt }).segmentoBloqueado({ x: 0, y: 5, z: 0 }, { x: 300, y: 5, z: 200 });
    } finally { Math.random = R; }
    assert.equal(chamadas, 0);
  });

  it('mesma semente → mesmos obstáculos; semente diferente → vegetação diferente', async () => {
    const a = (await obstaculosDe(424242)).ob, b = (await obstaculosDe(424242)).ob, c = (await obstaculosDe(7)).ob;
    assert.deepEqual(a.solidos, b.solidos);
    // árvores e pedras (a árvore pelo pivô: cada tronco dela tem várias fatias na lista de sólidos)
    const perto = (o, l) => l.some(p => Math.hypot(p.x - o.x, p.z - o.z) < 1);
    const iguais = a.arvores.filter(o => perto(o, c.arvores)).length + a.pedras.filter(o => perto(o, c.pedras)).length;
    assert.ok(iguais < 10, `sementes 424242 e 7 dividem ${iguais} árvores/pedras no mesmo lugar`);
  });

  it('o que não podia mudar não mudou: POIs e tenda onde o cliente antigo (ed120ed) os punha', async () => {
    /* Capturado da grade do `obstaclesNear` do jogo real em ed120ed, semente
       424242, antes desta entrega (scratch probe-obst.js do relatório). */
    const ANTES = [
      { sourceId: 'tent', x: 5.6, z: -4.2, r: 1.3 },
      // barril: a posição é a de sempre; o RAIO passou a ser o do barril desenhado
      // (0,55 era a caixa do modelo girado — js/obstaculos.js, PROPS.barril)
      { sourceId: 'barrel', x: -231, z: 116, r: 0.42 }, { sourceId: 'barrel', x: -242, z: 114, r: 0.42 },
      { sourceId: 'barrel', x: -233, z: 106, r: 0.42 },
      { sourceId: 'barrel', x: 316.37904870065694, z: -159.3925724075108, r: 0.42 },
      { sourceId: 'barrel', x: 309.37904870065694, z: -165.3925724075108, r: 0.42 },
      { sourceId: 'barrel', x: 314.37904870065694, z: -166.3925724075108, r: 0.42 },
    ];
    const { ob } = await obstaculosDe(424242);
    for (const o of ANTES) {
      const n = ob.solidos.find(p => p.sourceId === o.sourceId && Math.hypot(p.x - o.x, p.z - o.z) < 1e-9);
      assert.ok(n, `${o.sourceId} em (${o.x}, ${o.z}) sumiu`);
      assert.ok(Math.abs(n.r - o.r) < 1e-9, `${o.sourceId}: raio ${n.r} × ${o.r}`);
    }
    assert.equal(ob.solidos.filter(o => ['tent', 'barrel'].includes(o.sourceId)).length, ANTES.length);
    // mercado e refúgio seguem no lugar; o que segura neles é o desenho, não mais um cilindro (test/mercado-chao e test/refugio-chao)
    assert.ok(Math.hypot(ob.pois.mercado.x + 236, ob.pois.mercado.z - 112) < 1e-9, 'o mercado mudou de lugar');
    assert.ok(Math.hypot(ob.pois.refugio.x - 312.37904870065694, ob.pois.refugio.z + 161.3925724075108) < 1e-9, 'o refúgio mudou de lugar');
  });

  it('exclusões: nada nasce no distrito urbano, no vulcão, na rota do castelo, no spawn, nem perto de construção/POI', async () => {
    for (const semente of [424242, 1, 987654]) {
      const { Ob, ob, t, mundo } = await obstaculosDe(semente);
      const forte = mundo.plano.sites.find(s => s.type === 'forte');
      // a pedra pelo corpo (o pivô): as fatias de bala seguem o desenho, que já era esse
      const veg = ob.solidos.filter(o => ['tree', 'rock', 'cactus'].includes(o.sourceId) && !(o.sourceId === 'rock' && o.corpo === false));
      const ruim = veg.filter(o => Math.hypot(o.x - t.CITY.x, o.z - t.CITY.z) < Ob.VEGETACAO.CIDADE_LIVRE_M
        || Math.hypot(o.x - t.VOLCANO.x, o.z - t.VOLCANO.z) < t.VOLCANO.r
        || Math.hypot(o.x - forte.x, o.z - forte.z) <= Ob.CASTELO_ROTA_LIVRE_M
        // longe do spawn: árvore a 26 m, pedra a 18 m (cacto nunca excluiu)
        || (o.sourceId === 'tree' && Math.hypot(o.x, o.z) < 26) || (o.sourceId === 'rock' && Math.hypot(o.x, o.z) < 18));
      assert.equal(ruim.length, 0, `semente ${semente}: ${ruim.length} obstáculos em área excluída — ${JSON.stringify(ruim[0])}`);
      const sitios = mundo.plano.sites.concat(ob.pois.sitios);
      const arvoreEmSitio = ob.arvores.filter(a => sitios.some(s => Math.hypot(a.x - s.x, a.z - s.z) < s.r + 4));
      assert.equal(arvoreEmSitio.length, 0, `semente ${semente}: ${arvoreEmSitio.length} árvores dentro de construção/POI`);
      assert.ok(ob.arvores.length > 250 && ob.pedras.length > 150, `semente ${semente}: só ${ob.arvores.length} árvores e ${ob.pedras.length} pedras`);
    }
  });

  it('consulta segmento × cilindros == âncora de força bruta (marcha de 1 cm) em 6 000 segmentos', async (t0) => {
    const { Ob, ob, t } = await obstaculosDe(424242);
    const q = Ob.criarConsultaObstaculos(ob.solidos, { heightAt: t.heightAt, grade: t.losGrid });
    const qSemGrade = Ob.criarConsultaObstaculos(ob.solidos, { heightAt: t.heightAt });
    const dentroDaMalha = (ml, x, y, z) => { let n = 0;
  for (let i = 0; i < ml.length; i += 9) {                 // reta +Y: cruzamentos ímpares = dentro
    const ax = ml[i], az = ml[i + 2], bx = ml[i + 3], bz = ml[i + 5], cx = ml[i + 6], cz = ml[i + 8];
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(d) < 1e-12) continue;
    const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, l3 = 1 - l1 - l2;
    if (l1 < 0 || l2 < 0 || l3 < 0) continue;
    if (l1 * ml[i + 1] + l2 * ml[i + 4] + l3 * ml[i + 7] > y) n++;
  }
  return n % 2 === 1; };
    const ancora = (a, b) => {
      const lx = Math.min(a.x, b.x) - 5, hx = Math.max(a.x, b.x) + 5, lz = Math.min(a.z, b.z) - 5, hz = Math.max(a.z, b.z) + 5;
      const perto = ob.solidos.filter(o => o.x > lx && o.x < hx && o.z > lz && o.z < hz);
      if (!perto.length) return false;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, n = Math.ceil(Math.hypot(dx, dy, dz) / 0.01);
      for (let i = 0; i <= n; i++) {
        const p = { x: a.x + dx * i / n, y: a.y + dy * i / n, z: a.z + dz * i / n };
        // fatia de tronco (y0/y1): só na faixa ABSOLUTA de altura dela
        if (perto.some(o => o.bala !== false && o.malha && dentroDaMalha(o.malha, p.x, p.y, p.z))) return true;
        if (perto.some(o => o.bala !== false && !o.malha && (p.x - o.x) ** 2 + (p.z - o.z) ** 2 < o.r * o.r * 0.8 &&
          (Number.isFinite(o.y1) ? p.y >= o.y0 && p.y < o.y1 : p.y - t.heightAt(p.x, p.z) < 3.4))) return true;
      }
      return false;
    };
    const r = mulberry32(31);
    let n = 0, barra = 0, dif = 0, difSemGrade = 0, ex = null;
    for (let k = 0; k < 6000; k++) {
      // metade mirando a borda de um obstáculo (onde a regra decide), metade solta no mapa
      let ax, az, bx, bz;
      if (k % 2 === 0) {
        const o = ob.solidos[Math.floor(r() * ob.solidos.length)], R = o.r * Math.sqrt(0.8);
        const ang = r() * Math.PI * 2, ux = Math.sin(ang), uz = Math.cos(ang), lat = (r() * 2 - 1) * R * 1.3;
        const cx = o.x - uz * lat, cz = o.z + ux * lat, antes = 1 + r() * 25, depois = 1 + r() * 10;
        ax = cx - ux * antes; az = cz - uz * antes; bx = cx + ux * depois; bz = cz + uz * depois;
      } else {
        ax = (r() * 2 - 1) * 500; az = (r() * 2 - 1) * 500;
        const ang = r() * Math.PI * 2, L = 2 + r() * 40;
        bx = ax + Math.sin(ang) * L; bz = az + Math.cos(ang) * L;
      }
      const a = { x: ax, y: t.heightAt(ax, az) + r() * 5, z: az }, b = { x: bx, y: t.heightAt(bx, bz) + r() * 5, z: bz };
      const esperado = ancora(a, b);
      n++; if (esperado) barra++;
      if (q.segmentoBloqueado(a, b) !== esperado) { dif++; ex ||= { a, b, esperado }; }
      if (qSemGrade.segmentoBloqueado(a, b) !== esperado) difSemGrade++;
    }
    t0.diagnostic(`${n} segmentos, ${barra} barrados pela âncora; a consulta diverge em ${dif} (com a grade do relevo) e ${difSemGrade} (sem)`);
    assert.ok(barra > 800, `pré-condição: só ${barra} de ${n} segmentos passam por obstáculo`);
    // a âncora amostra a cada 1 cm: corda (ou folga sob o teto) menor que isso ela não vê
    assert.ok(dif <= n * 0.002, `${dif} de ${n} segmentos: a consulta diverge da âncora — ex.: ${JSON.stringify(ex)}`);
    assert.ok(difSemGrade <= n * 0.002, `${difSemGrade} de ${n} segmentos: a consulta sem grade diverge da âncora`);
  });

  it('`contem`: olho dentro do cilindro (abaixo do teto) sim; fora do raio ou acima de 3,4 m do chão, não', async () => {
    const { Ob, ob, t } = await obstaculosDe(424242);
    const q = Ob.criarConsultaObstaculos(ob.solidos, { heightAt: t.heightAt });
    // cilindro (cacto): a regra do teto
    const cacto = ob.solidos.find(o => o.sourceId === 'cactus');
    const y = t.heightAt(cacto.x, cacto.z);
    assert.equal(q.contem({ x: cacto.x, y: y + 1.5, z: cacto.z }), true);
    assert.equal(q.contem({ x: cacto.x, y: y + 3.5, z: cacto.z }), false);
    assert.equal(q.contem({ x: cacto.x + cacto.r * Math.sqrt(0.8) + 0.01, y: y + 1.5, z: cacto.z }), false);
  });

  it('`contem` na pedra: dentro da MALHA sim; acima do topo dela ou fora do círculo que a cerca, não', async () => {
    const { Ob, ob, t } = await obstaculosDe(424242);
    const q = Ob.criarConsultaObstaculos(ob.solidos, { heightAt: t.heightAt });
    const pedra = ob.solidos.find(o => o.malha && o.y1 - t.heightAt(o.x, o.z) > 0.8);
    const y = t.heightAt(pedra.x, pedra.z);
    assert.equal(q.contem({ x: pedra.x, y: (y + pedra.y1) / 2, z: pedra.z }), true, 'o meio da pedra, entre o chão e o topo');
    assert.equal(q.contem({ x: pedra.x, y: pedra.y1 + 0.05, z: pedra.z }), false, 'acima do topo da pedra');
    assert.equal(q.contem({ x: pedra.x + pedra.r + 0.05, y: (y + pedra.y1) / 2, z: pedra.z }), false, 'fora do círculo que a cerca');
  });
});

/* A favela pendura no relevo os retângulos em que não cresce mato
   (`heightAt.favela.nus`, js/favela.js). O exemplo é o lugar com mais vegetação. */
describe('chão pelado que vem no relevo', () => {
  it('no retângulo não nasce árvore, pedra nem cacto, a grama é zero, e fora dele nada muda', async t0 => {
    const { Ob, args, ob } = await obstaculosDe(424242);
    const { criarChaoLimpo } = await importar('chaolimpo.js');
    const fora = (r, x, z) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
    const tudo = o => [...o.arvores.map(a => ['árvore', a]), ...o.pedras.map(p => ['pedra', p]), ...o.cactos.map(c => ['cacto', c])];
    let r = null, dentro = 0;
    for (const a of ob.arvores) {
      const q = { x0: a.x - 30, x1: a.x + 30, z0: a.z - 20, z1: a.z + 20 }, n = tudo(ob).filter(([, o]) => fora(q, o.x, o.z) === 0).length;
      if (n > dentro) { dentro = n; r = q; }
    }
    const favela = { ...args.heightAt.favela, nus: [...((args.heightAt.favela || {}).nus || []), r] };
    const novo = Ob.construirObstaculos({ ...args, heightAt: Object.assign((x, z) => args.heightAt(x, z), args.heightAt, { favela }) });
    const agora = new Set(tudo(novo).map(o => JSON.stringify(o))), sumiu = tudo(ob).filter(o => !agora.has(JSON.stringify(o)));
    t0.diagnostic(`${dentro} plantas e pedras no retângulo; ${sumiu.length} sumiram ou se ajeitaram, de ${tudo(ob).length}`);
    assert.ok(dentro >= 6, `o exemplo só tem ${dentro} plantas: não mede`);
    assert.deepEqual(tudo(novo).filter(([, o]) => fora(r, o.x, o.z) === 0), []);
    assert.deepEqual(novo.arvores.flatMap(a => Ob.troncosDaArvore(a)).filter(p => fora(r, p.x, p.z) === 0), []);
    // 8 m: o alcance da maior árvore mais a folga dela
    assert.deepEqual(sumiu.filter(([, o]) => fora(r, o.x, o.z) > 8), [], 'mudou coisa longe do retângulo');
    assert.deepEqual(novo.atracoes, ob.atracoes);

    // a grama, ponto a ponto: 0 dentro, a mesma de antes a partir de 1,5 m
    const [antes, depois] = [ob, novo].map(o => criarChaoLimpo(o.pegadas).pedaco((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, 40));
    for (let x = r.x0 - 6; x <= r.x1 + 6; x += 0.5) for (let z = r.z0 - 6; z <= r.z1 + 6; z += 0.5) {
      const d = fora(r, x, z), k = depois(x, z, args.heightAt(x, z)), k0 = antes ? antes(x, z, args.heightAt(x, z)) : 1;
      if (d === 0) assert.equal(k, 0, `mato em (${x}, ${z}), dentro do retângulo`);
      else if (d >= 1.5) assert.equal(k, k0, `o mato mudou em (${x}, ${z}), a ${d.toFixed(2)} m do retângulo`);
    }
  });
});
