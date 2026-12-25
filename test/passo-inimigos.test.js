/* ================================================================
   COMO O INIMIGO ANDA (js/passo.js), medido no corpo e não na constante.

   "Andam bugados, lógica ruim" (o dono). Cada caso é um defeito que se via: o
   giro num quadro só, preso na parede em U, dentro do tronco, subindo no ar,
   dois no mesmo lugar, tremendo parado, pé patinando.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { comEstruturas, mundoReal, importar } = require('./helpers/pve-mundo');
const { criarSolo } = require('./helpers/solo-node');

const DT = 1 / 60;
const parede = (x0, x1, z0, z1, y1 = 3) => ({ x0, x1, y0: 0, y1, z0, z1 });
async function pista({ paredes = [], troncos = [], heightAt = () => 0 } = {}) {
  const { criarPasso, novoPasso } = await importar('passo.js');
  const S = await comEstruturas(paredes);
  const P = criarPasso({ Structures: S, heightAt, obstaclesNear: () => troncos, WATER_LEVEL: -50 });
  return { P, c: novoPasso() };
}
/* anda até o destino e devolve o que se viu no caminho */
function correr({ P, c }, p, alvo, { s = 12, vel = 3.3, o = {}, aCada = () => {} } = {}) {
  const r = { chegou: -1, giro: 0, trocas: 0, presos: 0 };
  let yaw = c.yaw, w0 = 0;
  for (let i = 0; i < s * 60; i++) {
    P.andar(c, p, alvo, vel, DT, o);
    const w = Math.atan2(Math.sin(c.yaw - yaw), Math.cos(c.yaw - yaw)) / DT; yaw = c.yaw;
    r.giro = Math.max(r.giro, Math.abs(w));
    if (Math.abs(w) > 1.5) { if (w0 && Math.sign(w) !== Math.sign(w0)) r.trocas++; w0 = w; }
    if (c.preso) r.presos++;
    aCada(p, i);
    if (r.chegou < 0 && c.chegou) { r.chegou = i * DT; break; }
  }
  return r;
}

describe('Passo do inimigo', () => {
  it('vira, não estala: o giro tem teto mesmo quando o alvo salta para as costas', async () => {
    const A = await pista(), p = { x: 0, y: 0, z: 0 };
    correr(A, p, { x: 0, z: 40 }, { s: 2 });
    const r = correr(A, p, { x: 0, z: -40 }, { s: 3 });
    assert.ok(r.giro <= 5.2, `girou a ${r.giro.toFixed(1)} rad/s (era meia-volta num quadro: 188 rad/s)`);
    assert.ok(p.z < 4, `não deu meia-volta: z ${p.z.toFixed(1)}`);
  });

  it('sai da parede em U e chega do outro lado', async () => {
    const A = await pista({ paredes: [parede(-4, 4, 6, 6.4), parede(-4.4, -4, 0, 6.4), parede(4, 4.4, 0, 6.4)] });
    const p = { x: 0, y: 0, z: 1 }, r = correr(A, p, { x: 0, z: 14 }, { s: 25 });
    assert.ok(r.chegou > 0, `ficou em (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) atrás da parede`);
  });

  it('contorna árvores sem entrar nelas nem tremer', async () => {
    const troncos = []; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 40; i++) troncos.push({ x: r() * 16 - 8, z: 4 + r() * 32, r: 0.35 + r() * 0.5 });
    let fundo = 0;
    const A = await pista({ troncos }), p = { x: 0, y: 0, z: 0 };
    const v = correr(A, p, { x: 0, z: 40 }, { s: 40, aCada: q => { for (const t of troncos) fundo = Math.max(fundo, t.r - Math.hypot(q.x - t.x, q.z - t.z)); } });
    assert.ok(v.chegou > 0, `não chegou: (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    assert.ok(fundo <= 0, `entrou ${fundo.toFixed(2)} m num tronco`);
    assert.ok(v.trocas <= 12, `trocou o lado do giro ${v.trocas} vezes em 40 m de mata`);
  });

  it('não sobe parede de pedra nem pula de barranco: dá a volta', async () => {
    // muralha de relevo de 6 m, com passagem em x > 9
    const alt = (x, z) => (x < 9 ? Math.max(0, 6 - Math.abs(z - 10) * 3) : 0);
    const A = await pista({ heightAt: alt }), p = { x: 0, y: 0, z: 0 }; let alto = 0;
    const v = correr(A, p, { x: 0, z: 20 }, { s: 40, aCada: q => { alto = Math.max(alto, q.y); } });
    assert.ok(alto < 1.6, `escalou ${alto.toFixed(1)} m de barranco a 72°`);
    assert.ok(v.chegou > 0 || v.presos > 0, 'nem chegou nem avisou que não há caminho');
  });

  it('parado fica parado', async () => {
    const A = await pista(), p = { x: 0, y: 0, z: 0 };
    correr(A, p, { x: 0, z: 5 }, { s: 6 });
    for (let i = 0; i < 60; i++) A.P.andar(A.c, p, null, 0, DT);
    const x = p.x, z = p.z, y = A.c.yaw; let andou = 0, girou = 0;
    for (let i = 0; i < 120; i++) { A.P.andar(A.c, p, null, 0, DT); andou = Math.max(andou, Math.hypot(p.x - x, p.z - z)); girou = Math.max(girou, Math.abs(A.c.yaw - y)); }
    assert.ok(andou < 0.01 && girou < 0.01, `parado, andou ${andou.toFixed(3)} m e girou ${girou.toFixed(3)} rad`);
  });

  /* trinta de guarda no posto pagavam colisão e chão em todo quadro sem sair do lugar */
  it('de guarda no posto quase não custa, e mesmo assim se encolhe, cai e sai da parede', async () => {
    const S = await comEstruturas([]), { criarPasso, novoPasso } = await importar('passo.js'); let consultas = 0, piso = 2;
    const de = S.collide; S.collide = (...a) => { consultas++; return de.apply(S, a); };
    const P = criarPasso({ Structures: S, heightAt: () => 0, groundAt: (x, z, y = 999) => (y >= piso - 0.65 ? piso : 0), obstaclesNear: () => [], WATER_LEVEL: -50 });
    const c = novoPasso(), p = { x: 0, y: 2, z: 0 }, outro = { alive: true, group: { position: { x: 9, y: 2, z: 0 } } }, passa = (s, o = {}) => { for (let i = 0; i < s * 60; i++) P.andar(c, p, null, 0, DT, { vizinhos: [outro], olhar: Math.sin(c.relogio), ...o }); };
    passa(1); consultas = 0; const y0 = c.yaw; passa(5);
    assert.ok(consultas <= 25, `${consultas} consultas de parede em 5 s parado`); assert.notEqual(c.yaw, y0, 'parou de olhar em volta');
    outro.group.position.x = 0.4; passa(0.6); assert.ok(p.x < -0.15, `um colega encostou e ele não se mexeu: ${p.x.toFixed(2)}`);
    outro.group.position.x = 9; passa(1); S.walls.push(parede(p.x - 2, p.x + 0.2, -3, 3)); passa(1); assert.ok(p.x >= S.walls[0].x1 + 0.3, `ficou dentro da parede: ${p.x.toFixed(2)}`);
    piso = 0; passa(0.9); assert.ok(p.y < 0.01, `o andar sumiu e ele ficou no ar, a ${p.y.toFixed(2)} m`);
    p.x = 5; p.y = 3; P.andar(c, p, null, 0, DT); assert.ok(p.y < 3, 'posto noutro lugar, não olhou o chão na hora');
  });

  /* o guarda da praça passava por dentro de quem parava no posto dele: a 25 cm da câmera */
  it('contorna o jogador a um braço dele, e se afasta quando é ele quem chega', async () => {
    const A = await pista(), p = { x: 0, y: 0, z: 0 }, eu = { x: 0.05, y: 0, z: 5 }; let perto = 9;
    const r = correr(A, p, { x: 0, z: 10 }, { s: 12, vel: 2.6, o: { evita: eu }, aCada: q => { perto = Math.min(perto, Math.hypot(q.x - eu.x, q.z - eu.z)); } });
    assert.ok(perto > 1, `passou a ${perto.toFixed(2)} m`); assert.ok(r.chegou > 0, `não passou por ele: parou em (${p.x.toFixed(1)}; ${p.z.toFixed(1)})`);
    for (let i = 0; i < 60; i++) A.P.andar(A.c, p, null, 0, DT, { evita: eu });
    eu.x = p.x + 0.3; eu.z = p.z; for (let i = 0; i < 90; i++) A.P.andar(A.c, p, null, 0, DT, { evita: eu });
    const d = Math.hypot(p.x - eu.x, p.z - eu.z); assert.ok(d > 1, `o jogador encostou e ele ficou a ${d.toFixed(2)} m`);
    eu.y = 3.4; p.x = eu.x; p.z = eu.z; const x = p.x; for (let i = 0; i < 60; i++) A.P.andar(A.c, p, null, 0, DT, { evita: eu }); assert.equal(p.x, x, 'fugiu de quem está no andar de cima');
  });

  it('dois indo ao mesmo ponto não viram um só', async () => {
    const A = await pista(), B = await pista(); const mk = (x) => ({ alive: true, group: { position: { x, y: 0, z: 0 } } });
    const a = mk(-0.3), b = mk(0.3), v = [a, b];
    for (let i = 0; i < 600; i++) {
      A.P.andar(A.c, a.group.position, { x: 0, z: 12 }, 3, DT, { vizinhos: v, eu: a });
      B.P.andar(B.c, b.group.position, { x: 0, z: 12 }, 3, DT, { vizinhos: v, eu: b });
    }
    const d = Math.hypot(a.group.position.x - b.group.position.x, a.group.position.z - b.group.position.z);
    assert.ok(d > 0.8, `pararam a ${d.toFixed(2)} m um do outro`);
  });

  it('a passada é do chão andado: o que o corpo anda é o que `andou` conta', async () => {
    const A = await pista(), p = { x: 0, y: 0, z: 0 }; let real = 0, x = 0, z = 0;
    correr(A, p, { x: 12, z: 30 }, { s: 20, aCada: q => { real += Math.hypot(q.x - x, q.z - z); x = q.x; z = q.z; } });
    assert.ok(real > 25 && Math.abs(A.c.andou - real) < 0.02 * real, `andou ${real.toFixed(2)} m, contou ${A.c.andou.toFixed(2)} m`);
  });
});

describe('No mapa de verdade', () => {
  it('esqueletos, zumbis e soldados andam 3 min sem entrar em sólido, sem flutuar e sem girar seco', async () => {
    const W = await criarSolo({ semente: 424242, noite: 1 }), P = W.player;
    const { t } = await mundoReal(424242);
    const casa = [...W.S.sites].find(s => s.type === 'ruína');
    P.pos.set(casa.x + 25, t.heightAt(casa.x + 25, casa.z), casa.z); P.health = P.maxHealth = 1e9;
    W.Enemies.list.forEach(e => { e.corpo.visto = true; });      // aqui não há câmera e se olha a volta inteira: todos na tela (fora dela o soldado de longe não desliza)
    let dentro = 0, solto = 0, giro = 0, quem = '', n = 0; const yaw = new Map();
    for (let i = 0; i < 180 * 60; i++) {
      W.passo(DT);
      if (i < 5) continue;
      for (const e of [...W.Enemies.list, ...W.Skeletons.list, ...W.Night.list]) {
        if (!e.alive || e.ghost || (e.brota !== undefined && e.brota < 1)) { yaw.delete(e); continue; }
        if (Math.hypot(e.group.position.x - P.pos.x, e.group.position.z - P.pos.z) > 130) { yaw.delete(e); continue; }
        n++;
        const p = e.group.position, y = e.group.rotation.y;
        if (yaw.has(e)) { const w = Math.abs(Math.atan2(Math.sin(y - yaw.get(e)), Math.cos(y - yaw.get(e)))) / DT; if (w > giro) { giro = w; quem = e.name || (e.mente && e.mente.estado); } }
        yaw.set(e, y);
        for (const o of W.obst.perto(p.x, p.z)) if (o.corpo !== false && (o.y1 === undefined || o.corpoAte !== undefined || (p.y < o.y1 && p.y + 1.7 > o.y0)) && Math.hypot(o.x - p.x, o.z - p.z) < o.r * 0.95) { dentro++; break; }
        if (e.plan && e.plan.floorY !== undefined) continue;
        const g = t.heightAt(p.x, p.z);
        if (p.y - g > 0.7 && !W.S.walls.some(b => p.x > b.x0 - 0.5 && p.x < b.x1 + 0.5 && p.z > b.z0 - 0.5 && p.z < b.z1 + 0.5) || p.y - g < -0.35) solto++;
      }
    }
    assert.ok(n > 5000, `pré-condição: gente por perto (${n} amostras)`);
    assert.equal(dentro, 0, `${dentro} amostras dentro de tronco ou pedra`);
    assert.ok(solto <= n * 0.001, `${solto} de ${n} amostras fora do chão`);
    assert.ok(giro <= 8, `giro de ${giro.toFixed(1)} rad/s (${quem})`);
  });
});
