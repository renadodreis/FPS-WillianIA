/* ================================================================
   O INIMIGO SOB MEDIDA (`Enemies.criar(plano)`, js/enemies.js).

   A guarnição do morro (js/guarnicao.js) e o chefe dela (js/chefe.js) pedem soldado com
   vida, placa, corpo, arma e cabeça próprios. Cada campo é medido pelo que sai dele: a
   bala que o jogador leva, o vértice que vai para a placa de vídeo, o passo dado.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { praca } = require('./helpers/tiroteio-node');
const { importar, mundoReal } = require('./helpers/pve-mundo');

/* uma praça vazia, com o que se ouve anotado: `erguer` a arma e cada `tiro` */
async function vazia(semente = 1) {
  const sons = { erguer: [], tiro: [] }; let P = null;
  const SFX = new Proxy({}, { get: (_, k) => (k === 'enemyShot' ? () => sons.tiro.push(P.t) : k === 'enemyAim' ? () => sons.erguer.push(P.t) : () => {}) });
  P = await praca(1, { semente, planos: [], deps: { SFX } });
  P.sons = sons; P.dir = new P.THREE.Vector3(0, 0, 1); P.CLASSE = (await importar('corpos.js')).CLASSE;
  return P;
}
/* vê o jogador desde já e o encara */
const acordado = (P, e, d) => { e.group.position.set(0, 0, d); e.yaw = e.passo.yaw = Math.PI; e.fsm = 'PERSEGUIR'; e.losT = P.t; e.lastKnown.copy(P.player.pos); e.nextBurst = 0; return e; };
const parado = { decidir(e, dt, o) { o.estado = 'ATACAR'; o.olhar = o.rumo; o.mira = o.ve; } };
/* rajadas: lista de listas de instantes, separadas por mais de `corte` s */
const rajadas = (t, corte) => t.reduce((r, x) => { const u = r[r.length - 1]; if (u && x - u[u.length - 1] < corte) u.push(x); else r.push([x]); return r; }, []);
/* o que vai para a placa de vídeo: a máscara da classe, a tinta e o alto da cabeça */
async function desenhado(P, e) {
  const { corposDe } = await importar('corpos.js'), C = corposDe(e.group.parent), cam = new P.THREE.PerspectiveCamera(70, 1, 0.1, 900), p = e.group.position;
  for (const x of P.E.list) x.group.visible = x === e;
  cam.position.set(p.x, p.y + 1.6, p.z + 9); cam.lookAt(p.x, p.y + 1, p.z); cam.updateMatrixWorld(); C.raiz.update(cam);
  const E = C.especies[e.corpo.especie], D = E.dados, at = E.malha.geometry.attributes, mascara = D[42 * 4 + 3]; let topo = -Infinity;
  for (let i = 0; i < at.position.count; i++) {
    const o = at.aPeca.getX(i), cl = at.aPeca.getY(i);
    if (cl && !(cl & mascara)) continue;
    topo = Math.max(topo, D[o * 12 + 4] * at.position.getX(i) + D[o * 12 + 5] * at.position.getY(i) + D[o * 12 + 6] * at.position.getZ(i) + D[o * 12 + 7]);
  }
  return { mascara, tinta: [D[42 * 4], D[42 * 4 + 1], D[42 * 4 + 2]], topo: topo - p.y };
}

describe('Inimigo sob medida', () => {
  it('vida e placa: a placa segura o golpe inteiro antes da vida, e sai do corpo quando quebra', async () => {
    const P = await vazia(), { COLETE, SOLDADO } = P.CLASSE;
    const e = P.E.criar({ x: 0, y: 0, z: 20, tipo: 'soldado', vida: 1400, placa: 300 });
    assert.equal(e.health, 1400); assert.ok((await desenhado(P, e)).mascara & COLETE, 'nasceu sem o colete no corpo');
    const golpe = n => e.damage(n, null, P.dir, false);
    for (let i = 0; i < 2; i++) golpe(100);
    assert.equal(e.health, 1400, `a vida caiu com 100 de placa sobrando`);
    golpe(130);                                             // quebra a placa, e os 30 que passam ferem
    assert.equal(e.health, 1370); assert.equal((await desenhado(P, e)).mascara, SOLDADO, 'a placa quebrou e continua desenhada');
    let n = 0; while (!golpe(100) && n < 99) n++;
    assert.equal(n, 13, 'morreu fora da conta: 1 370 de vida são 14 tiros de 100');
  });
  it('a placa da farda continua segurando metade', async () => {
    const P = await vazia(), e = P.E.criar({ x: 0, y: 0, z: 20, tipo: 'soldado' }), f = P.E.criar({ x: 4, y: 0, z: 20, tipo: 'soldado' });
    assert.deepEqual([e.colete, f.colete], [0, 40]);
    f.damage(60, null, P.dir, false); assert.deepEqual([f.colete, f.health], [10, 70]);
  });
  it('escala, classe e tinta chegam à malha, e o alvo cresce junto', async () => {
    const P = await vazia(), { SOLDADO, MOCHILA } = P.CLASSE;
    const a = P.E.criar({ x: 0, y: 0, z: 20, tipo: 'soldado', classe: SOLDADO }), b = P.E.criar({ x: 3, y: 0, z: 20, tipo: 'soldado', classe: SOLDADO | MOCHILA, escala: 1.2, tinta: 0xff0000 });
    const A = await desenhado(P, a), B = await desenhado(P, b);
    assert.ok(Math.abs(B.topo / A.topo - 1.2) < 0.01, `no desenho ele tem ${(B.topo / A.topo).toFixed(2)} da altura do outro`);
    assert.equal(B.mascara, SOLDADO | MOCHILA); assert.ok(B.tinta[0] > 0.9 && B.tinta[1] < 0.01, `tinta ${B.tinta}`);
    const alto = e => Math.max(...e.hitSpheres().map(s => s.c.y + s.r));
    assert.ok(Math.abs(alto(b) / alto(a) - 1.2) < 0.02, 'a altura do alvo não acompanhou a do corpo');
    assert.ok(Math.abs(alto(a) - 1.75) < 0.12, `escala 1 é gente de 1,75 m (${alto(a).toFixed(2)})`);
  });
  it('arma: dano, balas por rajada, cadência, aviso e abertura são os do plano', async () => {
    const mede = async arma => {
      const P = await vazia(3); acordado(P, P.E.criar({ x: 0, y: 0, z: 20, tipo: 'soldado', arma, mente: parado }), 20); P.passo(40);
      const r = rajadas(P.sons.tiro, 0.6).slice(0, -1), pausas = r.flatMap(v => v.slice(1).map((t, i) => t - v[i]));
      return { P, r, cad: pausas.reduce((a, b) => a + b, 0) / pausas.length, aviso: r.map(v => v[0] - Math.max(...P.sons.erguer.filter(t => t < v[0]))), no: P.golpes.length / P.sons.tiro.length };
    };
    const a = await mede({ dano: 22, rajada: 7, cadencia: 0.3, aviso: 1.4, erro: 0 }), b = await mede({ erro: 0.4 });
    assert.ok(a.r.length >= 4 && a.r.every(v => v.length === 7), `rajadas de ${a.r.map(v => v.length)}`);
    assert.ok(Math.abs(a.cad - 0.3) < 0.02, `uma bala a cada ${a.cad.toFixed(3)} s`);
    assert.ok(a.aviso.every(s => s > 1.38 && s < 1.45), `avisou ${a.aviso.map(s => s.toFixed(2))} s antes`);
    assert.ok(a.P.golpes.length > 10 && a.P.golpes.every(g => g[1] === 22), `danos ${[...new Set(a.P.golpes.map(g => g[1]))]}`);
    assert.ok(a.no > 0.9 && b.no < 0.25, `sem abertura acertou ${(100 * a.no).toFixed(0)} %, com 0,4 acertou ${(100 * b.no).toFixed(0)} %`);
    assert.ok(b.r.every(v => v.length === 3), 'o que o plano não diz é o da farda: rajada de 3');
  });
  it('arma.alcance: briga até onde o plano diz', async () => {
    const mede = async (d, arma) => { const P = await vazia(2); acordado(P, P.E.criar({ x: 0, y: 0, z: d, tipo: 'soldado', arma }), d); P.passo(2.2); return P.sons.tiro.length; };
    assert.ok(await mede(48, { alcance: 55 }) > 0, 'a 48 m, com alcance de 55, não atirou');
    assert.equal(await mede(48, {}), 0, 'o da farda atirou a 48 m: ele briga a 26');
  });
  it('volta: false não renasce; os outros seguem o ciclo deles', async () => {
    const P = await vazia(), a = P.E.criar({ x: 0, y: 0, z: 20, tipo: 'soldado', volta: false }), b = P.E.criar({ x: 5, y: 0, z: 20, tipo: 'soldado' });
    P.player.pos.set(600, 0, 0);                            // fora da vista: o posto não renasce na cara do jogador
    for (const e of [a, b]) e.damage(999, null, P.dir, false);
    P.passo(300, null, 0.1);
    assert.deepEqual([a.alive, b.alive], [false, true]);
  });
  it('mente: percebe pela `ordem`, anda e atira só quando manda, e fica sabendo de tiro, ferida e morte', async () => {
    const P = await vazia(4), soube = []; let vista = null, manda = false;
    const mente = {
      decidir(e, dt, o) { vista = { ve: o.ve, d: o.d, rumo: o.rumo, t: o.t, dt }; o.estado = 'PATRULHA'; o.alvo = { x: 12, y: 0, z: 18 }; o.vel = 2; o.olhar = o.rumo; o.mira = manda; },
      ferido(e, dano) { soube.push('ferido ' + dano); }, ouviu(e, tiro) { soube.push(tiro ? 'tiro' : 'passo'); }, morreu() { soube.push('morreu'); },
    };
    const lastShotInfo = { pos: new P.THREE.Vector3(30, 0, 0), t: -99 };
    const Q = await praca(1, { semente: 4, planos: [], deps: { lastShotInfo } }), e = Q.E.criar({ x: 0, y: 0, z: 18, tipo: 'soldado', mente });
    e.yaw = e.passo.yaw = 0;                                  // de costas
    Q.passo(0.5); lastShotInfo.t = Q.t; Q.passo(0.5);
    assert.deepEqual([soube[0], vista.ve], ['tiro', false]); assert.ok(Math.abs(vista.dt - 1 / 60) < 1e-6 && Math.abs(vista.t - Q.t) < 0.02);
    Q.passo(8);
    const p = e.group.position; assert.ok(Math.hypot(p.x - 12, p.z - 18) < 0.8, `foi mandado para (12, 18) e está em (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    assert.ok(vista.ve && Math.abs(vista.d - Math.hypot(p.x, p.z)) < 0.1 && Math.abs(vista.rumo - Math.atan2(-p.x, -p.z)) < 0.05, JSON.stringify(vista));
    assert.equal(Q.tiros.length, 0, 'atirou sem ordem'); manda = true; Q.passo(3); assert.ok(Q.tiros.length > 0, 'mandado atirar, não atirou');
    e.damage(30, null, P.dir, false); e.damage(999, null, P.dir, false);
    assert.deepEqual(soube.slice(-3), ['ferido 30', 'ferido 999', 'morreu']);
  });
  it('ordem.insiste: no respiro do jogador só ele continua', async () => {
    const mede = async insiste => {
      const P = await vazia(5); P.D.fase = 'DESCANSO';
      acordado(P, P.E.criar({ x: 0, y: 0, z: 20, tipo: 'soldado', arma: { erro: 0 }, mente: { decidir(e, dt, o) { parado.decidir(e, dt, o); o.insiste = insiste; } } }), 20);
      P.passo(12); return P.golpes.length;
    };
    assert.ok(await mede(true) >= 6); assert.equal(await mede(false), 0);
  });
  /* a beira do morro entra 1 m no anel em que os doze do mapa são sorteados (até 462 m do meio) */
  it('o morro não mexe na sorte de quem já existia: o lugar do soldado do mapa se decide pelo relevo de antes dele', async () => {
    const { t } = await mundoReal(424242), beira = { x: 461.5, z: 19.25 }, bom = (p, h) => t.slopeAt(p.x, p.z, h) < 0.5 && h(p.x, p.z) > t.WATER_LEVEL + 0.8;
    const outro = [100, 150, 200, 250, 300].map(z => ({ x: 0, z })).find(p => bom(p, t.heightAt));
    assert.ok(bom(beira, t.heightAt.antesDaFavela) && !bom(beira, t.heightAt), 'cenário: um lugar que servia e que o morro inclinou');
    const fila = [beira, outro]; let n = 0;
    const rand = (a = 1, b) => { if (a === 70) { n++; const q = fila.length > 1 ? fila.shift() : fila[0]; return Math.hypot(q.x, q.z); } return b === undefined ? (a > 6 ? Math.atan2(fila[0].z, fila[0].x) : a / 2) : (a + b) / 2; };
    await praca(1, { sabem: false, deps: { rand, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL } });
    assert.equal(n, 1, `sorteou ${n} vezes: dali em diante o mundo dessa semente é outro`);
  });
  it('partida nova devolve a placa e o corpo; e criar não gasta o sorteio do mundo', async () => {
    const P = await vazia(), { SOLDADO, COLETE } = P.CLASSE, orig = Math.random; let n = 0; Math.random = () => { n++; return orig(); };
    let e; try { e = P.E.criar({ x: 0, y: 0, z: 20, tipo: 'soldado', placa: 300 }); } finally { Math.random = orig; }
    assert.equal(n, 0, `criar tirou ${n} números do sorteio semeado`);
    e.damage(400, null, P.dir, false); assert.equal(e.colete, 0);
    P.E.recomecar(); assert.equal(e.colete, 300); assert.equal(e.corpo.classe, SOLDADO | COLETE);
  });
});
