/* ================================================================
   OS GUARDAS DA TORRE NEXUS (js/guardasdatorre.js), no jogo de verdade.

   1. Quantos e onde: 10 a 14 entre andares e terraço, 1 a 2 por andar onde há,
      3 a 4 no terraço com o robô. Posto livre (o corpo não é empurrado), na
      laje (fora do poço da escada), e o lugar de tiro vê a chegada da escada
      — a visada medida AQUI, pelos mesmos sólidos da bala, de pé no lugar
      (olho 1,62 m) até o peito de quem chega (1,4 m). O abrigo não vê nenhum
      dos três pontos. Executivos (js/paredes.js) contam: são da torre.
   2. Subidas do piloto, 10 de cada, partida nova a cada uma (JOGAR DE NOVO,
      sem recarregar): quem sobe com cobertura e fuzil (para, agacha, reage em
      0,3 s com erro de mão de ~0,6°, recua para curar abaixo de 50) chega à
      caixa da bazuca vivo em >= 7; quem corre sem parar e sem atirar morre em
      >= 6. Em nenhum quadro há mais de 2 guardas da torre atirando.
   3. Cidade destruída: nenhum guarda da torre fica de pé (nem visível) — a
      torre caiu, ninguém flutua; com a cidade de pé, voltam — menos quem tem o
      posto à vista (o terraço se vê de 280 m): posto não renasce à vista.

   Mutantes (o número que este arquivo deu):
   - sem CONTRA_QUEM_CORRE (o corredor tratado como quem anda): o corredor
     morre 0 de 10 — caso 2 vermelho;
   - postos sem `planejarPostos` (o lugar de tiro é a casa): Segurança-71 e -72
     com 0 pontos da chegada à vista — caso 1 vermelho;
   - `update` sem o ramo da cidade caída: 14 de 14 de pé com a torre no chão
     — caso 3 vermelho.
   Com o produto: o cauteloso chegou 10 de 10, o corredor morreu 10 de 10 (entre
   o 5º e o 8º andar), no máximo 2 atirando juntos.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame } = require('./helpers/harness');

const PORT = 3486;
const CHEGADA = { andar: [[-5.8, -3.3], [-7.8, -3.3], [-6.8, -2.2]], terraco: [[-5.85, -1.8], [-5.0, -0.8], [-6.6, -0.6]] };

describe('Guardas da Torre Nexus', { timeout: 420000 }, () => {
  let h;
  // solo de verdade (o padrão do harness é a partida BR do servidor, onde os guardas não existem)
  before(async () => { h = await bootGame({ port: PORT, worldSeed: '424242', query: '?tier=baixo', online: false }); });
  after(async () => { if (h) await h.close(); });

  /* escolher o posto custa centenas de visadas: os 14 no mesmo quadro eram metade do quadro mais longo da entrada (0,25 s num
     celular lento). Vem primeiro: o caso 1 planeja todos à mão */
  it('0 — cada quadro planeja no máximo um posto, e em 2 s todos têm o seu', async () => {
    const r = await h.play(() => {
      const G = window.__game, T = G.GuardasDaTorre, S = G.Structures, sem = () => T.daTorre.filter(e => !e.torre.lugares).length;
      for (const e of T.daTorre) e.torre.lugares = null;
      window.QA.reset(S.heliSpot.x + 30, S.heliSpot.z + 30);
      const passos = []; let antes = sem();
      for (let i = 0; i < 120; i++) { window.QA.tick(1); const n = sem(); passos.push(antes - n); antes = n; }
      return { total: T.daTorre.length, maior: Math.max(...passos), faltam: antes };
    });
    assert.ok(r.total >= 10, JSON.stringify(r));
    assert.equal(r.maior, 1, `${r.maior} postos planejados num quadro só`);
    assert.equal(r.faltam, 0, `${r.faltam} guardas ficaram sem posto`);
  });

  it('1 — 10 a 14, 1–2 por andar onde há, 3–4 no terraço com o robô; posto livre e lugar de tiro que vê a escada', async () => {
    const r = await h.play((CH) => {
      const G = window.__game, S = G.Structures, T = G.GuardasDaTorre, N = S.NEXUS_INTERIOR, cx = S.heliSpot.x, cz = S.heliSpot.z, V = window.__MP.THREE.Vector3;
      const por = {}, ruins = [];
      const ve = (de, pts, y) => pts.filter(([x, z]) => !S.segBlocked(new V(de.x, y + 1.62, de.z), new V(cx + x, y + 1.4, cz + z))).length;
      for (const e of T.daTorre) {
        T.planejar(e);
        const k = e.torre.k, L = e.torre.lugares, y = e.torre.y, pts = k === N.floors ? CH.terraco : CH.andar;
        por[k] = (por[k] || 0) + 1;
        const p = { x: e.torre.x, y, z: e.torre.z }, q = { ...p };
        S.collide(q, 0.45, 1.9);
        const fora = Math.hypot(q.x - p.x, q.z - p.z);
        const noPoco = e.torre.x - cx <= N.well.x1 && e.torre.z - cz <= N.zBot;
        const vFogo = ve(L.fogo, pts, y), vAbrigo = L.abrigo ? ve(L.abrigo, pts, y) : 0;
        const piso = Math.abs(e.group.position.y - y);
        if (fora > 1e-3 || noPoco || vFogo < 2 || vAbrigo > 0 || piso > 0.05 || !e.alive) ruins.push({ nome: e.name, k, fora: +fora.toFixed(3), noPoco, vFogo, vAbrigo, piso: +piso.toFixed(3), vivo: e.alive });
      }
      const terraco = T.daTorre.filter(e => e.torre.k === N.floors);
      return { total: T.daTorre.length, por, ruins, robo: terraco.some(e => e.heavy), novos: T.tropa.length, execs: T.daTorre.length - T.tropa.length };
    }, CHEGADA);
    assert.ok(r.total >= 10 && r.total <= 14, `total de guardas da torre: ${r.total} (${JSON.stringify(r.por)})`);
    const terraco = r.por[10] || 0;
    assert.ok(terraco >= 3 && terraco <= 4 && r.robo, `terraço: ${terraco}, robô: ${r.robo}`);
    for (const [k, n] of Object.entries(r.por)) if (+k < 10) assert.ok(n >= 1 && n <= 2, `andar ${k}: ${n} guardas`);
    assert.deepEqual(r.ruins, [], `postos ruins: ${JSON.stringify(r.ruins)}`);
  });

  it('2 — subidas reais: o cauteloso chega >= 7 de 10, o corredor morre >= 6 de 10, nunca mais de 2 atirando', async () => {
    const res = [];
    for (const politica of ['cauteloso', 'corredor']) for (let i = 0; i < 10; i++) res.push(await h.play(subir, { politica, i }));
    const c = res.filter(x => x.politica === 'cauteloso'), rr = res.filter(x => x.politica === 'corredor');
    const chegou = c.filter(x => x.fim === 'chegou').length, morreu = rr.filter(x => x.fim === 'morreu').length;
    const resumo = res.map(x => `${x.politica}${x.i}:${x.fim}@${x.andar} v${x.vida} (${x.t}s, ${x.mortos} mortos, máx ${x.maxAtirando})`).join('\n');
    assert.ok(chegou >= 7, `cauteloso chegou ${chegou}/10\n${resumo}`);
    assert.ok(morreu >= 6, `corredor morreu ${morreu}/10\n${resumo}`);
    const max = Math.max(...res.map(x => x.maxAtirando));
    assert.ok(max <= 2, `${max} guardas da torre atirando no mesmo quadro\n${resumo}`);
    assert.ok(c.every(x => x.mortos >= 6), `pré-condição: o cauteloso briga (guardas mortos ${c.map(x => x.mortos)})`);
  });

  it('3 — cidade destruída: nenhum guarda da torre de pé; de pé de novo, voltam', async () => {
    const r = await h.play(() => {
      const G = window.__game, S = G.Structures, T = G.GuardasDaTorre, P = window.__MP.player;
      P.health = 0; P.dead = true; G.restartMatch(); window.QA.reset(30, 30);
      const antes = T.daTorre.filter(e => e.alive).length;
      S.city.destroy(); window.QA.tick(30);
      const caida = T.daTorre.filter(e => e.alive || e.group.visible).map(e => e.name);
      S.city.restore();
      // longe e sem ver a torre: os postos renascem pela regra de sempre (> 75 m, fora da vista)
      window.QA.reset(S.heliSpot.x + 200, S.heliSpot.z + 200); window.QA.tick(60 * 15);
      // quem não voltou tem de ter o posto À VISTA (a regra do posto, js/enemies.js podeRenascer), medido aqui
      const V = window.__MP.THREE.Vector3, olho = new V(P.pos.x, P.pos.y + 1.62, P.pos.z);
      const fora = T.daTorre.filter(e => !e.alive).map(e => ({ nome: e.name, k: e.torre.k, aVista: !S.segBlocked(olho, new V(e.torre.x, e.torre.y + 1.5, e.torre.z)) }));
      return { antes, caida, fora, total: T.daTorre.length };
    });
    assert.equal(r.antes, r.total, 'pré-condição: todos de pé antes');
    assert.deepEqual(r.caida, [], `de pé (ou à vista) com a torre no chão: ${r.caida}`);
    assert.deepEqual(r.fora.filter(f => !f.aVista), [], `não voltaram sem estar à vista: ${JSON.stringify(r.fora)}`);
    assert.ok(r.fora.every(f => f.k === 10), `dentro da torre todos voltam (os andares não se veem de longe): ${JSON.stringify(r.fora)}`);
  });
});

/* O PILOTO. Roda na página: ninguém fora da torre (os do mapa mortos sem volta), fuzil
   com munição de sobra, partida nova a cada subida. Caminho: a porta do saguão, a escada
   dog-leg (lance A ao norte, patamar, lance B ao sul) dez vezes, a porta da casa de escada
   e a caixa da bazuca. Chegar = a 2 m da caixa e vivo 3 s depois (pegar a bazuca é na
   hora, js/interact.js; os 3 s são o virar e responder ao terraço). */
function subir(a) {
  const G = window.__game, MP = window.__MP, S = G.Structures, P = MP.player, T = MP.THREE, QA = window.QA;
  const cx = S.heliSpot.x, cz = S.heliSpot.z, N = S.NEXUS_INTERIOR, bz = S.bazookaSpot;
  const torre = new Set(G.GuardasDaTorre.daTorre), dt = 1 / 40, keys = G.keys;
  const caminho = [[0, 11], [0, 8.5], [-3.2, -0.5], [-3.6, -3.2], [-7.84, -3.4]];
  for (let k = 1; k <= 10; k++) { caminho.push([-7.84, -7.85], [-5.81, -7.85], [-5.81, -3.5]); if (k < 10) caminho.push([-7.84, -3.4]); }
  caminho.push([-5.85, -2.0], [-5.85, 0.5], [-6.3, 4.6]);
  let semente = (a.i + 1) * 7919;
  const rnd = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
  P.health = 0; P.dead = true; G.restartMatch();
  QA.reset(cx, cz + 11);
  for (const e of G.Enemies.list) if (!torre.has(e)) { e.alive = false; e.respawnT = Infinity; e.deadT = 9; e.group.visible = false; }
  G.switchWeapon(0); G.arsenal[0].reserve = 9999;
  const olho = new T.Vector3(), alvo = new T.Vector3(), mira = new T.Vector3(), viuEm = new Map(), ignora = new Map();
  const mortosAntes = [...torre].filter(e => !e.alive).length;
  let wp = 0, tempo = 0, maxAtirando = 0, erroA = 0, erroB = 0, rajada = 0, recua = -1, chegouEm = -1, mirado = null, miradoEm = 0, vidaDele = 0, fim = 'tempo';
  for (let f = 0; f < 240 / dt; f++) {
    tempo += dt;
    if (P.dead) { fim = 'morreu'; break; }
    if (chegouEm < 0 && Math.hypot(P.pos.x - bz.x, P.pos.z - bz.z) < 2 && P.pos.y > N.towerTopY - 0.5) chegouEm = tempo;
    if (chegouEm >= 0 && tempo - chegouEm > 3) { fim = 'chegou'; break; }
    olho.copy(P.pos); olho.y += 1.62;
    let alvoE = null, dAlvo = 1e9;
    if (a.politica === 'cauteloso') for (const e of torre) {
      if (!e.alive) continue;
      alvo.copy(e.group.position); alvo.y += 1.2 * e.group.scale.y / 0.83;
      const d = olho.distanceTo(alvo);
      if (d > 40 || S.segBlocked(olho, alvo) || (ignora.get(e) || 0) > tempo) { viuEm.delete(e); continue; }
      if (!viuEm.has(e)) viuEm.set(e, tempo);
      if (d < dAlvo) { dAlvo = d; alvoE = e; }
    }
    if (recua >= 0 && !(P.health < 95 || alvoE)) recua = -1;
    if (a.politica === 'cauteloso' && P.health < 50 && recua < 0 && wp > 1) recua = wp - 1;
    if (alvoE && recua < 0) {
      keys.KeyW = keys.ShiftLeft = false;
      // quem não cai em 8 s de mira (tiro parando no móvel) fica de lado por 5 s
      if (alvoE !== mirado) { mirado = alvoE; miradoEm = tempo; vidaDele = alvoE.health + alvoE.colete; }
      if (alvoE.health + alvoE.colete < vidaDele) { vidaDele = alvoE.health + alvoE.colete; miradoEm = tempo; }
      if (tempo - miradoEm > 8) { ignora.set(alvoE, tempo + 5); mirado = null; }
      erroA = erroA * 0.95 + gauss() * 0.0025; erroB = erroB * 0.95 + gauss() * 0.0025;
      mira.copy(alvoE.group.position); mira.y += 1.15 * alvoE.group.scale.y / 0.83;
      MP.camera.position.set(P.pos.x, P.pos.y + 1.62, P.pos.z);
      MP.camera.lookAt(mira); MP.camera.rotateY(erroA); MP.camera.rotateX(erroB);
      rajada += dt;
      G.mouse.shooting = tempo - viuEm.get(alvoE) > 0.3 && rajada % 0.6 < 0.35;
    } else {
      G.mouse.shooting = false; keys.ControlLeft = false;
      const w = recua >= 0 ? caminho[recua] : caminho[wp], x = cx + w[0], z = cz + w[1], d = Math.hypot(P.pos.x - x, P.pos.z - z);
      if (recua >= 0 && d < 0.4) keys.KeyW = false;
      else {
        if (recua < 0 && d < 0.4) wp = Math.min(wp + 1, caminho.length - 1);
        MP.camera.position.set(P.pos.x, P.pos.y + 1.62, P.pos.z);
        MP.camera.lookAt(x, P.pos.y + 1.62, z);
        keys.KeyW = true; keys.ShiftLeft = a.politica === 'corredor';
      }
    }
    G.tick(dt);
    let atirando = 0; for (const e of torre) if (e.alive && e.burstLeft > 0) atirando++;
    maxAtirando = Math.max(maxAtirando, atirando);
  }
  keys.KeyW = keys.ShiftLeft = keys.ControlLeft = false; G.mouse.shooting = false;
  return { politica: a.politica, i: a.i, fim, t: +tempo.toFixed(1), vida: Math.round(P.dead ? 0 : P.health), andar: +((P.pos.y - N.gy) / N.fh).toFixed(1), mortos: [...torre].filter(e => !e.alive).length - mortosAntes, maxAtirando };
}
