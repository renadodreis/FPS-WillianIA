/* ================================================================
   OS EVENTOS DO SOLO EM NODE: dez minutos de jogo por semente, com relevo,
   pista, paredes e soldados de verdade (test/helpers/solo-node.js).

   O dono: "esse mapa está sem graça, falta mais eventos" — e, dos inimigos,
   "eles vêm em enxames, já está chato". Então o que se cobra é as duas coisas:
   acontece bastante, e não acontece em cima dele.
   ================================================================ */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { criarSolo } = require('./helpers/solo-node');
const { importar } = require('./helpers/pve-mundo');

const DT = 1 / 20;
async function montar(semente, { em = null, sorteio = 7, aprendendo = null } = {}) {
  const jogo = await criarSolo({ semente, sorteio });
  const { pistaDoRelevo } = await importar('estrada.js');
  const { paradasDe } = await importar('paradas.js');
  const { criarEventos, RITMO_EVENTO } = await importar('eventos.js');
  const E = pistaDoRelevo(jogo.t.heightAt), P = paradasDe(E, jogo.t.heightAt).lugares;
  const lugares = E.paradas.map((p, i) => ({ ...P[i], hx: p.hx, hz: p.hz }));
  const avisos = [], itens = [], calados = [];
  const frota = { postos: 0, tirados: 0,
    por(i, c, sumiu) { frota.postos++; return { vida: 100, estado: 'inteiro', c, sumiu }; }, tirar() { frota.tirados++; } };
  const atracoes = (await importar('obstaculos.js')).atracoesDaSemente({ worldSeed: semente, heightAt: jogo.t.heightAt, slopeAt: jogo.t.slopeAt, biomeAt: jogo.t.biomeAt, WATER_LEVEL: jogo.t.WATER_LEVEL, CITY: jogo.t.CITY, sitios: jogo.S.sites });
  const deps = { ...jogo.comum, atracoes: Object.values(atracoes), Enemies: jogo.Enemies, Estrada: E, lugares, semente: semente + sorteio * 977, frota, avisar: h => avisos.push(h), calar: h => calados.push({ h, t: jogo.state.gameTime }),
    frente: () => jogo.olhar || { x: 0, z: -1 }, ocupado: () => !!jogo.bloqueio, emLuta: () => !!jogo.luta, aprendendo, Pickups: { spawn: (p, tipo, q) => itens.push({ x: p.x, z: p.z, tipo, q }), drop() {} } };
  const Ev = criarEventos(deps);
  if (em) jogo.player.pos.set(em[0], jogo.t.heightAt(em[0], em[1]), em[1]);
  const passo = dt => { jogo.passo(dt); Ev.update(dt); };
  return { jogo, Ev, E, lugares, atracoes, avisos, calados, itens, frota, passo, RITMO_EVENTO };
}

/* reta própria do teste, contra o relevo cru e as caixas: não usa a visada do módulo */
function enxerga(jogo, x, y, z) {
  const P = jogo.player.pos, o = { x: P.x, y: P.y + 1.6, z: P.z }, L = Math.hypot(x - o.x, y - o.y, z - o.z);
  if (L > 420) return false;
  for (let d = 0.5; d < L; d += 0.4) {
    const k = d / L, px = o.x + (x - o.x) * k, py = o.y + (y - o.y) * k, pz = o.z + (z - o.z) * k;
    if (py < jogo.t.heightAt(px, pz)) return false;
    for (const b of jogo.S.walls) if (px > b.x0 && px < b.x1 && py > b.y0 && py < b.y1 && pz > b.z0 && pz < b.z1) return false;
  }
  return true;
}

/* jogadores de mentira: parado; e o que vai a todo evento e o resolve */
function jogador(modo, m) {
  const { jogo, Ev } = m, P = jogo.player.pos;
  let tiro = 0;
  const bichos = [...jogo.Skeletons.list, ...jogo.Night.list];
  return dt => {
    jogo.player.health = 100;                    // mede ritmo, não sobrevivência
    tiro -= dt;
    if (tiro <= 0) for (const b of bichos) {     // quem morde, leva
      const p = b.group.position;
      if (b.alive && Math.hypot(p.x - P.x, p.z - P.z) < 9) { tiro = 0.6; b.damage(60, p, { x: 0, y: 0, z: 1 }, false); break; }
    }
    if (modo !== 'vai') return;
    const ev = Ev.atual, alvo = tiro > 0 ? null : jogo.Enemies.list.find(e => e.alive && (e.fsm !== 'PATRULHA' || (ev && ev.gente.includes(e))) &&
      Math.hypot(e.group.position.x - P.x, e.group.position.z - P.z) < 45);
    if (alvo) { tiro = 1.2; alvo.damage(60, alvo.group.position, { x: 0, y: 0, z: 1 }, false); jogo.lastShotInfo.pos.copy(P); jogo.lastShotInfo.t = jogo.state.gameTime; }
    if (!ev) return;
    const ultimo = Ev.cena.carros[2];
    let a = ev.tipo === 'suprimento' ? ev : ev.tipo === 'invasao' && ev.fase === 'livre' ? Ev.cena.caixas[1]
      : ev.tipo === 'comboio' && ev.limpou ? { x: ultimo.position.x - Math.sin(ultimo.yaw) * 5, z: ultimo.position.z - Math.cos(ultimo.yaw) * 5 } : ev;
    if (ev.limpou) {                             // dá a volta na fila de caminhões, não anda contra ela
      const fx = Math.sin(ultimo.yaw), fz = Math.cos(ultimo.yaw), dx = P.x - ultimo.position.x, dz = P.z - ultimo.position.z;
      if (dx * fx + dz * fz > -3.5) { const l = -dx * fz + dz * fx < 0 ? -1 : 1; a = { x: ultimo.position.x - fx * 5 - fz * l * 4, z: ultimo.position.z - fz * 5 + fx * l * 4 }; if (Math.abs(-dx * fz + dz * fx) < 3) a = { x: P.x - fz * l * 3, z: P.z + fx * l * 3 }; }
    }
    const d = Math.hypot(a.x - P.x, a.z - P.z);
    if (d > 1.2) { const v = Math.min(7 * dt, d); P.x += (a.x - P.x) / d * v; P.z += (a.z - P.z) / d * v; }
    P.y = jogo.t.heightAt(P.x, P.z);
  };
}

async function dezMinutos(semente, modo, opc) {
  const m = await montar(semente, opc), { jogo, Ev } = m, P = jogo.player.pos, age = jogador(modo, m);
  const comuns = jogo.Enemies.list.filter(e => !e.plan);
  const r = { eventos: [], vivosMax: 0, antes: comuns.filter(e => e.alive).length, nasceuVisto: 0, nasceu: 0, carroVisto: 0, respiros: [], juntos: 0, m, atacantesMax: 0 };
  Ev.nasceu = (e, ev) => { r.nasceu++; const p = e.group.position; if (ev.tipo !== 'comboio' && Math.hypot(p.x - P.x, p.z - P.z) < 160 && enxerga(jogo, p.x, p.y + 1.5, p.z)) r.nasceuVisto++; };
  let ev0 = null, fimEm = null;
  const on = [false, false, false];
  for (let q = 0; q < 600 / DT; q++) {
    age(DT); m.passo(DT);
    const t = q * DT, ev = Ev.atual;
    if (ev && ev !== ev0) { r.eventos.push({ tipo: ev.tipo, t, d: Math.hypot(ev.x - P.x, ev.z - P.z), ev }); if (fimEm !== null) r.respiros.push(t - fimEm); if (ev0 && fimEm === null) r.juntos++; fimEm = null; ev0 = ev; }
    if (!ev && ev0 && fimEm === null) fimEm = t;
    Ev.cena.carros.forEach((c, i) => {
      if (c.on !== on[i]) { on[i] = c.on; const p = c.position; if (Math.hypot(p.x - P.x, p.z - P.z) < 300 && enxerga(jogo, p.x, p.y + 1, p.z)) r.carroVisto++; }
    });
    r.vivosMax = Math.max(r.vivosMax, comuns.filter(e => e.alive).length);
    r.atacantesMax = Math.max(r.atacantesMax, comuns.filter(e => e.alive && e.fsm === 'ATACAR' && (e.burstLeft > 0 || e.avisoAte)).length);
  }
  r.resumo = `${semente} ${modo}: ${r.eventos.map(e => `${e.tipo}@${e.t.toFixed(0)}s/${e.d.toFixed(0)}m/${e.ev.fim || 'em curso'}`).join(' ')} | nasceram ${r.nasceu} (vistos ${r.nasceuVisto}) vivos ${r.vivosMax}/${r.antes} atacando ${r.atacantesMax} golpes ${jogo.golpes.length}`;
  return r;
}
module.exports = { montar, dezMinutos };

test('dez minutos parado no começo do mapa: acontece coisa, uma por vez, e ninguém nasce na cara', async t => {
  for (const [semente, sorteio] of [[424242, 7], [777, 21], [1, 35]]) {
    const r = await dezMinutos(semente, 'parado', { sorteio });
    t.diagnostic(r.resumo);
    assert.ok(r.eventos.length >= 2 && r.eventos.length <= 5, r.resumo);
    assert.equal(r.juntos, 0, r.resumo);
    for (const x of r.respiros) assert.ok(x >= 60 - 0.2, `respiro de ${x.toFixed(1)} s — ${r.resumo}`);
    assert.ok(r.eventos[0].t >= 28 && r.eventos.every(e => e.d > 95 && e.d < 700), r.resumo);
    assert.equal(r.nasceuVisto, 0, r.resumo);
    assert.equal(r.carroVisto, 0, r.resumo);
    assert.ok(r.vivosMax <= r.antes, r.resumo);
    assert.equal(r.m.jogo.golpes.filter(g => g.causa === 'enemy').length <= 6, true, `quem ignora não é punido: ${r.resumo}`);
  }
});

test('dez minutos indo a tudo, perto da pista: os três tipos, com prêmio, sem enxame', async t => {
  const tipos = new Set();
  for (const semente of [424242, 777, 1]) {
    const r = await dezMinutos(semente, 'vai', { em: [150, 400] });
    t.diagnostic(r.resumo);
    for (const e of r.eventos) tipos.add(e.tipo);
    assert.ok(r.eventos.length >= 3, r.resumo);
    assert.ok(r.eventos.filter(e => e.ev.fim === 'ganhou').length >= 2, r.resumo);
    assert.ok(r.atacantesMax <= 2, r.resumo);
    for (const h of r.m.avisos) for (const l of h.replace('</small>', '').split('<small>')) assert.ok(l.length <= (l === l.toUpperCase() ? 19 : 26), `não cabe na linha do headset: "${l}"`);
    assert.ok(r.vivosMax <= r.antes, r.resumo);
    assert.equal(r.nasceuVisto, 0, r.resumo);
    assert.equal(r.m.frota.postos, r.m.frota.tirados + r.m.Ev.cena.carros.filter(c => c.item).length, 'caminhão que entrou e não saiu');
  }
  assert.deepEqual([...tipos].sort(), ['comboio', 'invasao', 'suprimento']);
});

test('de qualquer ponto da pista o comboio abre, e ninguém vê caminhão aparecer', async t => {
  let abriu = 0, tentou = 0, vistos = 0, perto = Infinity, inclina = 0, fora = 0, onde = '', degrau = 0;
  for (const semente of [424242, 777, 1]) {
    const { jogo, Ev, E } = await montar(semente), P = jogo.player.pos;
    for (let k = 0; k < 14; k++) {
      const q = E.pontoEm(E.comprimento * k / 14), l = 26;                 // no campo ao lado, a 26 m do eixo
      P.set(q.x - q.tz * l, 0, q.z + q.tx * l); P.y = jogo.t.heightAt(P.x, P.z);
      for (const e of jogo.Enemies.list) if (e.plan === null) e.fsm = 'PATRULHA';
      Ev.recomecar(); tentou++;
      const ev = Ev.comecar('comboio');
      if (!ev) continue;
      abriu++;
      for (const c of Ev.cena.carros) {
        const p = c.position, d = Math.hypot(p.x - P.x, p.z - P.z);
        perto = Math.min(perto, d);
        if (d < 300 && enxerga(jogo, p.x, p.y + 1.6, p.z)) vistos++;
        /* apoiado na pista, na mão direita e com as rodas no chão */
        const r = E.em(p.x, p.z); if (!r || r.d > 3.4) fora++;
      }
      for (let i = 0, R = ev.rota; i < R.length; i += 7) {       // a rota inteira: sem tombo nem degrau
        const y = 2 * (R[i + 3] ** 2 + R[i + 5] ** 2);           // 1 − (altura do eixo vertical do caminhão)
        if (y > inclina) { inclina = y; onde = `${semente} (${R[i].toFixed(0)}, ${R[i + 2].toFixed(0)})`; }
        if (i) degrau = Math.max(degrau, Math.abs(R[i + 1] - R[i - 6]));
      }
    }
  }
  t.diagnostic(`abriu ${abriu}/${tentou}, caminhões à vista ${vistos}, o mais perto a ${perto.toFixed(0)} m, fora da faixa ${fora}, inclinação ${(Math.acos(1 - inclina) * 57.3).toFixed(1)}° em ${onde}, sobe até ${(degrau * 100).toFixed(0)} cm em 2 m`);
  assert.ok(abriu >= tentou * 0.85, `abriu ${abriu} de ${tentou}`);
  assert.equal(vistos, 0); assert.equal(fora, 0);
  assert.ok(perto > 130 && inclina < 0.03 && degrau < 0.4);
});

test('evento acabado vai embora: caminhão, caixa, bandeira e soldado emprestado', async t => {
  const m = await montar(777), { jogo, Ev, frota } = m, P = jogo.player.pos, C = Ev.cena;
  const vai = (x, z) => P.set(x, jogo.t.heightAt(x, z), z);
  const naCena = () => [C.aviao, C.paraquedas, C.bandeira, ...C.caixas, ...C.carros].filter(p => p.on).length;
  const roda = (s, f) => { for (let i = 0; i < s / DT; i++) { jogo.player.health = 100; m.passo(DT); if (f && f()) return true; } return false; };
  const r = {};
  for (const [tipo, x, z] of [['comboio', 150, 400], ['suprimento', 0, 40], ['invasao', 150, 300]]) {
    vai(x, z); Ev.recomecar();
    let ev = null; for (let i = 0; i < 40 && !ev; i++) ev = Ev.comecar(tipo);
    assert.ok(ev, `${tipo} não abriu`);
    roda(tipo === 'suprimento' ? 45 : 10);
    const durante = naCena();
    vai(-x - 150, -z - 100);                                  // larga tudo e vai para o outro lado do mapa
    Ev.diretor.proximo = 1e9;                                 // nenhum evento novo no meio da conta
    const s0 = jogo.state.gameTime, foi = roda(420, () => { Ev.diretor.proximo = 1e9; return !Ev.atual && !naCena() && !Ev.emprestados.size; });
    r[tipo] = { durante, sobrou: naCena(), emprestados: Ev.emprestados.size, s: +(jogo.state.gameTime - s0).toFixed(0), frota: frota.postos - frota.tirados };
    assert.ok(durante >= 1, `cenário: ${tipo} não pôs nada na cena`);
    assert.ok(foi, `${tipo} deixou sobra: ${JSON.stringify(r[tipo])}`);
    assert.equal(frota.postos, frota.tirados, `${tipo}: caminhão preso na frota`);
  }
  t.diagnostic(JSON.stringify(r));
});

test('posto limpo é abrigo até atirar, e por quatro minutos', async t => {
  const m = await montar(777), { jogo, Ev } = m, P = jogo.player.pos, B = Ev.cena.bandeira;
  const roda = s => { for (let i = 0; i < s / DT; i++) { jogo.player.health = 100; Ev.diretor.proximo = 1e9; m.passo(DT); } };
  P.set(150, jogo.t.heightAt(150, 300), 300);
  let ev = null; for (let i = 0; i < 40 && !ev; i++) ev = Ev.comecar('invasao');
  assert.ok(ev, 'não abriu');
  for (const e of ev.gente.slice()) e.damage(9999, e.group.position, { x: 0, y: 0, z: 1 }, false);
  jogo.lastShotInfo.t = jogo.state.gameTime; roda(3);
  const estar = () => P.set(B.x + 6, jogo.t.heightAt(B.x + 6, B.z + 6), B.z + 6);
  estar(); roda(2); const logo = Ev.abrigado;                 // acabou de atirar: ainda denuncia
  estar(); roda(14); const dentro = Ev.abrigado;
  jogo.lastShotInfo.t = jogo.state.gameTime; roda(0.2); const atirou = Ev.abrigado;
  /* protegido, mas o mapa segue vivo: dali o diretor pode chamar para outro evento */
  estar(); roda(14); const convida = Ev.abrigado && Ev.livre;
  estar(); roda(186); const antes = Ev.abrigado;
  roda(60); const venceu = Ev.abrigado;
  t.diagnostic(JSON.stringify({ logo, dentro, atirou, convida, antes, venceu, avisos: m.avisos.length }));
  assert.deepEqual([logo, dentro, atirou, convida, antes, venceu], [false, true, false, true, true, false]);
});

test('a caixa que cai do céu não cai em cima de uma atração', async t => {
  let perto = Infinity, qual = '', n = 0;
  for (const semente of [424242, 777]) {
    const { jogo, Ev, atracoes } = await montar(semente), P = jogo.player.pos;
    for (const [nome, a] of Object.entries(atracoes)) for (let k = 0; k < 60; k++) {
      const g = k / 60 * Math.PI * 2, x = a.x + Math.cos(g) * 140, z = a.z + Math.sin(g) * 140;
      P.set(x, jogo.t.heightAt(x, z), z); jogo.olhar = { x: -Math.cos(g), z: -Math.sin(g) }; Ev.recomecar();
      const ev = Ev.comecar('suprimento'); if (!ev) continue;
      n++;
      for (const [o, b] of Object.entries(atracoes)) { const d = Math.hypot(ev.x - b.x, ev.z - b.z); if (d < perto) { perto = d; qual = `${o} (${semente}, vindo de ${nome})`; } }
    }
  }
  t.diagnostic(`${n} caixas, a mais perto de uma atração a ${perto.toFixed(1)} m: ${qual}`);
  assert.ok(n > 400 && perto >= 18, `a ${perto.toFixed(1)} m de ${qual}`);
});

test('o desenho mede da cabeça NO MUNDO, lida a cada quadro (em VR ela é um getter)', async () => {
  const { jogo, Ev } = await montar(424242), T = jogo.THREE, C = Ev.cena;
  const { criarDesenhoDosEventos } = await importar('eventosdesenho.js');
  /* como o olhoMundo do game.js: fora da sessão um vetor, dentro dela outro */
  const cabeca = new T.Vector3(0, 1.6, 0), mundo = new T.Vector3(480, 5, 480); let vr = false;
  const V = criarDesenhoDosEventos({ scene: new T.Scene(), csmMat: m => m, cena: C, vista: { get position() { return vr ? mundo : cabeca; } } });
  const ve = () => { V.update(0.05, 1, 1); return V.malhas.map(m => m.visible); };
  assert.deepEqual(ve(), [false, false], 'nada em cena e desenhou');
  vr = true;
  Object.assign(C.caixas[0], { on: true, x: 460, y: 4, z: 470 }); Object.assign(C.fumaca, { on: true, x: 460, y: 4, z: 470, forca: 1 });
  assert.deepEqual(ve(), [true, true], 'a 22 m do jogador e não aparece');
  Object.assign(C.caixas[0], { x: -20, z: 10 }); Object.assign(C.fumaca, { x: -20, z: 10 });
  assert.deepEqual(ve(), [false, false], 'a 690 m, além da névoa, e desenhou');
});

test('toda malha dos eventos passa pelo recorte do renderizador e tem o que o shader lê', async () => {
  const { jogo, Ev } = await montar(424242), T = jogo.THREE, C = Ev.cena;
  const { criarDesenhoDosEventos } = await importar('eventosdesenho.js');
  const cena = new T.Scene(), V = criarDesenhoDosEventos({ scene: cena, csmMat: m => m, cena: C, vista: { position: new T.Vector3(0, 6, 0) } });
  Object.assign(C.caixas[0], { on: true, x: 0, y: 4, z: -30 }); Object.assign(C.fumaca, { on: true, x: 0, y: 4, z: -30, forca: 1 });
  V.update(0.05, 1, 1); cena.updateMatrixWorld(true);
  const cam = new T.PerspectiveCamera(90, 1, 0.1, 500); cam.position.set(0, 6, 0); cam.updateMatrixWorld();
  const olho = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  for (const m of V.malhas) {
    assert.ok(m.visible, m.name);
    assert.ok(olho.intersectsObject(m), `${m.name}: cortada com o evento na frente`);    // exceção aqui = tela preta no headset
    const vs = m.material.isShaderMaterial ? m.material.vertexShader : '';
    if (/\buv\b/.test(vs)) assert.ok(m.geometry.attributes.uv, `${m.name}: o shader lê uv e a geometria não tem`);
  }
});

test('a sombra se aquece no menu, de novo quando a conta de luzes muda, e nunca sobra ligada', async () => {
  const { jogo, Ev } = await montar(424242), T = jogo.THREE;
  const { criarDesenhoDosEventos } = await importar('eventosdesenho.js');
  const roda = () => new T.Mesh(new T.BoxGeometry(0.2, 0.9, 0.9), new T.MeshStandardMaterial());
  const corpo = new T.Group(); corpo.add(new T.Mesh(new T.BoxGeometry(5, 1, 2), new T.MeshStandardMaterial()));
  const V = criarDesenhoDosEventos({ scene: new T.Scene(), csmMat: m => m, cena: Ev.cena, vista: { position: new T.Vector3() },
    modelo: () => ({ cfg: { wheelsVis: [[1, 0, 1], [1, 0, -1], [-1, 0, 1], [-1, 0, -1]] }, bodyRoot: corpo, visualWheels: [roda(), roda(), roda(), roda()] }) });
  const naSombra = () => V.malhas.filter(m => m.visible && m.castShadow && !m.frustumCulled).length;
  V.aquecer(4); assert.equal(naSombra(), 0, 'sem o caminhão ainda não é hora');
  assert.ok(V.prepararCaminhao());
  let n = 0; for (let i = 0; i < 30; i++) { V.aquecer(4); if (naSombra() === 2) n++; }
  assert.equal(n, 8); assert.equal(naSombra(), 0);
  V.aquecer(2); assert.equal(naSombra(), 2, 'entrou em VR: 4 luzes viraram 2');
  V.update(0.05, 1, 1);                                       // a partida começou no meio
  assert.deepEqual(V.malhas.map(m => [m.visible, m.frustumCulled]), V.malhas.map(() => [false, true]));
});

test('a caixa abre com o lado de dentro para quem a abriu', async () => {
  for (const [dx, dz] of [[0, 1.8], [0, -1.8], [1.8, 0.3], [-1.5, -1]]) {
    const { jogo, Ev } = await montar(777), P = jogo.player.pos, C = Ev.cena.caixas[0];
    P.set(0, jogo.t.heightAt(0, 40), 40);
    let ev = null; for (let i = 0; i < 40 && !ev; i++) ev = Ev.comecar('suprimento');
    for (let i = 0; i < 1200 && ev.fase !== 'chao'; i++) Ev.update(DT);
    P.set(C.x + dx, C.y, C.z + dz);
    for (let i = 0; i < 60 && C.aberta < 1; i++) Ev.update(DT);
    assert.equal(C.aberta, 1, 'cenário: não abriu');
    /* a dobradiça, no mundo: o ponto (0, −0,75) da caixa girado como o three gira */
    const hx = C.x - 0.75 * Math.sin(C.yaw), hz = C.z - 0.75 * Math.cos(C.yaw);
    assert.ok(Math.hypot(hx - P.x, hz - P.z) >= Math.hypot(2 * C.x - hx - P.x, 2 * C.z - hz - P.z) - 0.01, `de (${dx}, ${dz}) a tampa tapa a vista`);
  }
});

/* quem espera embaixo abre a caixa 0,7 s depois do pouso, e o evento acaba com o pano ainda aberto */
test('aberta a caixa logo no pouso, o pano do paraquedas murcha e sai de cena', async () => {
  const { jogo, Ev } = await montar(777), P = jogo.player.pos, Q = Ev.cena.paraquedas;
  P.set(0, jogo.t.heightAt(0, 40), 40);
  let ev = null; for (let i = 0; i < 40 && !ev; i++) ev = Ev.comecar('suprimento');
  for (let i = 0; i < 1200 && ev.fase !== 'caindo'; i++) Ev.update(DT);
  P.set(ev.x + 1.5, ev.y, ev.z);
  for (let i = 0; i < 1200 && !ev.fim; i++) Ev.update(DT);
  assert.equal(ev.fim, 'ganhou'); assert.ok(Q.on, 'cenário: o pano já tinha saído');
  Ev.diretor.proximo = 1e9; for (let i = 0; i < 3 / DT; i++) Ev.update(DT);
  assert.equal(Q.on, false, `3 s depois do fim o pano está parado no ar, com abertura ${Q.abre.toFixed(2)}`);
});

test('caixa é de quem vai até ela: voando por cima, nenhuma abre', async () => {
  for (const [tipo, x, z, i] of [['suprimento', 0, 40, 0], ['invasao', 150, 300, 1]]) {
    const { jogo, Ev } = await montar(777), P = jogo.player.pos, C = Ev.cena.caixas[i];
    P.set(x, jogo.t.heightAt(x, z), z);
    let ev = null; for (let k = 0; k < 40 && !ev; k++) ev = Ev.comecar(tipo);
    for (let k = 0; k < 1200 && !/chao|livre/.test(ev.fase); k++) { for (const e of ev.gente) if (e.alive) e.damage(9999, e.group.position, { x: 0, y: 0, z: 1 }, false); Ev.update(DT); }
    assert.match(ev.fase, /chao|livre/, `cenário: ${tipo} não chegou na caixa`);
    /* voando, `player.pos` é o chão debaixo do helicóptero */
    jogo.state.flying = true; for (let k = 0; k < 5 / DT; k++) { P.set(C.x + 1, C.y, C.z); Ev.update(DT); }
    assert.ok(!ev.fim, `${tipo}: a caixa abriu para quem passou de helicóptero`);
    jogo.state.flying = false; P.y = C.y + 6; for (let k = 0; k < 1 / DT; k++) Ev.update(DT);
    assert.ok(!ev.fim, `${tipo}: abriu para quem estava 6 m acima`);
    for (let k = 0; k < 5 / DT && !ev.fim; k++) { P.set(C.x + 1, C.y, C.z); Ev.update(DT); }
    assert.equal(ev.fim, 'ganhou', `${tipo}: a pé não abriu`);
  }
});

/* a base DESENHADA contra o relevo: vértices da malha, na pose do osso */
test('na encosta mais íngreme que o sorteio aceita, a caixa encosta no chão em toda a volta', async t => {
  const { apoioDaCaixa } = await importar('eventos.js'), { criarDesenhoDosEventos } = await importar('eventosdesenho.js');
  const r = { caixas: 0, tombo: 0, noAr: -9, chapa: 0, entra: 0 };
  for (const semente of [424242, 777, 1]) {
    const { jogo, Ev } = await montar(semente), T = jogo.THREE, P = jogo.player.pos, H = jogo.t.heightAt, cena = new T.Scene();
    const V = criarDesenhoDosEventos({ scene: cena, csmMat: m => m, cena: Ev.cena, vista: { position: P } }), malha = V.malhas[0], v = new T.Vector3();
    /* onde o sorteio põe: 150 quedas em cada mapa; ficam as 12 mais tombadas, e todo posto */
    const quedas = [];
    for (let i = 0; i < 150; i++) {
      const x = ((i * 137) % 700) - 350, z = ((i * 211) % 700) - 350;
      P.set(x, H(x, z), z); Ev.recomecar(); const ev = Ev.comecar('suprimento'); if (ev) quedas.push({ x: ev.x, z: ev.z, px: x, pz: z, g: apoioDaCaixa(H, ev.x, ev.z).tombo });
    }
    quedas.sort((a, b) => b.g - a.g);
    const medir = C => {
      P.set(C.x + 8, H(C.x + 8, C.z), C.z); V.update(0.05, 1, 1); cena.updateMatrixWorld(true);
      r.caixas++; r.tombo = Math.max(r.tombo, Math.hypot(C.nx, C.nz));
      const p = malha.geometry.attributes.position, qual = new T.Vector3(), inv = C.q.clone().invert();
      for (let i = 0; i < p.count; i++) {
        malha.getVertexPosition(i, v).applyMatrix4(malha.matrixWorld);
        if (Math.abs(v.x - C.x) > 1.2 || Math.abs(v.z - C.z) > 1.2 || Math.abs(v.y - C.y) > 1.6) continue;
        qual.set(v.x - C.x, v.y - C.y, v.z - C.z).applyQuaternion(inv);
        const ar = v.y - H(v.x, v.z);
        if (qual.y < 0) r.noAr = Math.max(r.noAr, ar);                               // sola do calço
        else if (qual.y < 0.16) { r.chapa = Math.max(r.chapa, ar); r.entra = Math.max(r.entra, -ar); }  // borda de baixo da chapa
      }
    };
    for (const q of quedas.slice(0, 12)) {
      const C = Ev.cena.caixas[0]; Ev.recomecar(); P.set(q.px, H(q.px, q.pz), q.pz);
      let ev = null; for (let i = 0; i < 40 && !ev; i++) ev = Ev.comecar('suprimento'); if (!ev) continue;
      ev.x = q.x; ev.z = q.z; ev.y = H(q.x, q.z); ev.alto = ev.y + 78;              // a mesma queda, até o chão
      for (let i = 0; i < 1200 && ev.fase !== 'chao'; i++) Ev.update(DT);
      assert.equal(ev.fase, 'chao'); medir(C);
    }
    Ev.recomecar(); P.set(150, H(150, 300), 300); if (Ev.comecar('invasao')) medir(Ev.cena.caixas[1]);
  }
  t.diagnostic(`${r.caixas} caixas, tombo até ${(Math.asin(r.tombo) * 57.3).toFixed(1)}°, sola do calço a ${(r.noAr * 100).toFixed(1)} cm do chão (negativo = enterrada), borda da chapa até ${(r.chapa * 100).toFixed(1)} cm, enterra ${(r.entra * 100).toFixed(1)} cm`);
  assert.ok(r.noAr <= 0, `calço a ${(r.noAr * 100).toFixed(1)} cm do chão`);
  assert.ok(r.caixas >= 36 && r.tombo > Math.sin(9 / 57.3), 'cenário: faltou encosta');
  assert.ok(r.chapa < 0.26 && r.entra < 0.05);
});

test('o aviso sai quando deixa de valer, e não tapa a briga', async t => {
  const m = await montar(777), { jogo, Ev, avisos, calados } = m, P = jogo.player.pos, H = jogo.t.heightAt, G = Ev.diretor;
  const vai = (x, z) => P.set(x, H(x, z), z), olha = p => { const d = Math.hypot(p.x - P.x, p.z - P.z); jogo.olhar = { x: (p.x - P.x) / d, z: (p.z - P.z) / d }; };
  const roda = s => { for (let i = 0; i < Math.round(s / DT); i++) Ev.update(DT); };
  const abre = tipo => { Ev.recomecar(); calados.length = 0; let ev = null; for (let i = 0; i < 40 && !ev; i++) ev = Ev.comecar(tipo); assert.ok(ev, tipo); return ev; };
  const r = {};
  vai(0, 40); let ev = abre('suprimento'); olha(ev); ev = abre('suprimento');
  /* o texto nasceu para onde ele olhava; fica se nada muda */
  roda(1.5); r.quieto = calados.length;
  vai(ev.x + 14, ev.z); roda(DT); r.perto = calados.length;                               // chegou a 14 m
  vai(0, 40); ev = abre('suprimento'); olha(ev); vai(0, 40);
  const lado = /à frente|atrás|à direita|à esquerda/.exec(avisos[avisos.length - 1])[0];
  const vira = { 'à frente': 1.4, 'atrás': 0, 'à direita': 0, 'à esquerda': 0 }[lado], a0 = Math.atan2(ev.z - P.z, ev.x - P.x);
  jogo.olhar = { x: Math.cos(a0 + vira), z: Math.sin(a0 + vira) }; roda(1); r.lendo = calados.length;
  roda(0.4); r.virou = calados.length;
  /* briga: 2 s com guarda à vista */
  vai(150, 400); ev = abre('comboio'); for (let i = 0; i < 2400 && ev.fase !== 'parado'; i++) Ev.update(DT);
  const k = Ev.cena.carros[1]; vai(k.position.x + Math.cos(k.yaw) * 20, k.position.z - Math.sin(k.yaw) * 20); calados.length = 0;
  k.item.vida -= 15; Ev.update(DT); assert.match(avisos[avisos.length - 1], /COMBOIO PAROU/);
  const t0 = G.relogio; while (!calados.length && G.relogio - t0 < 6) Ev.update(DT);
  r.briga = +(G.relogio - t0).toFixed(2);
  t.diagnostic(JSON.stringify({ ...r, lado }));
  assert.deepEqual([r.quieto, r.perto, r.lendo, r.virou], [0, 1, 0, 1]);
  assert.ok(r.briga <= 2.05 && r.briga > 1.5, `COMBOIO PAROU ficou ${r.briga} s`);
  /* e nenhum texto se lê como direção ou estoura a linha */
  for (const h of avisos) assert.doesNotMatch(h, />para a /);
});

/* "SUPRIMENTO NO AR, 110 a 170 m" era o maior texto da tela com o chefe do morro atirando,
   e entrou um segundo antes de o baú final abrir: em cinco corridas gravadas */
test('no assalto ao morro evento novo não começa, o que já ia fica mudo, e o próximo vem 20 s depois de tomado', async t => {
  const correr = async assalta => {
    const m = await montar(424242), { jogo, Ev, avisos } = m, r = { mudo: 0, novos: 0, depois: null };
    const anda = (s, cada = () => {}) => { for (let i = 0; i < s / DT; i++) { jogo.player.health = 100; m.passo(DT); cada(); if (r.fim) return; } };
    while (!Ev.atual) m.passo(DT);
    const avisosAntes = avisos.length; r.primeiro = Ev.atual.tipo;
    jogo.luta = assalta;                                         // entrou no morro com o avião no ar
    anda(420); r.mudo = avisos.length - avisosAntes; r.novos = Ev.historia.length - 1;
    jogo.luta = false; const tomado = Ev.diretor.relogio, tinha = Ev.historia.length;
    anda(200, () => { if (Ev.historia.length > tinha && r.depois === null) r.depois = Ev.diretor.relogio - tomado; });
    return r;
  };
  const com = await correr(true), sem = await correr(false);
  t.diagnostic(JSON.stringify({ com, sem }));
  assert.ok(sem.mudo >= 2 && sem.novos >= 1, 'cenário: sem assalto o evento fala e vem outro');
  assert.equal(com.novos, 0, `${com.novos} eventos começaram no meio do assalto`);
  assert.equal(com.mudo, 0, `${com.mudo} avisos de coisa longe no meio do assalto`);
  assert.ok(com.depois >= 20 - 2 * DT && com.depois < 60, `o próximo evento veio ${com.depois} s depois`);
});

/* O dono: "o onboarding do jogo é muito confuso". O aviso do primeiro evento (28 a
   42 s) caía no meio dos passos. Os passos são os de verdade (js/primeirospassos.js) */
test('primeiro evento espera os primeiros passos, no headset, no PC e no celular; quem já fez não muda', async t => {
  const { criarMotor } = await importar('primeirospassos.js');
  /* passa `ate` segundos; `pulaEm`: quando o jogador aperta "pular as dicas" */
  const partida = async (plataforma, { pulaEm = Infinity, veterano = false, regra = true } = {}) => {
    const motor = criarMotor({}), e = { plataforma, modo: 'solo', ativo: true, ocupado: false, x: 0, z: 0, velY: 0, noChao: true, vel: 0, velCorrer: 3, yaw: 0, giro: 0, giroLigado: true, agachado: 0, mira: 0,
      arma: 0, armas: 3, corpoACorpo: false, pente: 12, penteMax: 12, reserva: 60, baus: 0, vida: 1, kits: 1, granadas: 0, carne: 0, miras: 1, duasMaos: true, inimigoDist: 99, missao: 'Elimine 6 inimigos', missaoDist: 80 };
    if (veterano) motor.pular(plataforma);
    const m = await montar(424242, { aprendendo: regra ? () => motor.falta(plataforma, 'solo') : null });
    let fim = null;
    for (let s = 0; s < 170; s += DT) {
      if (s >= pulaEm && fim === null) motor.pular(plataforma);
      motor.quadro(e, s * 1000);
      if (fim === null && !motor.falta(plataforma, 'solo')) fim = s;
      m.jogo.player.health = 100; m.passo(DT);
      if (m.Ev.atual) return { s, fim };
    }
    return { s: Infinity, fim };
  };
  for (const p of ['quest', 'pc', 'toque']) {
    const antes = await partida(p, { regra: false }), feito = await partida(p, { veterano: true }), pula = await partida(p, { pulaEm: 50 }), ignora = await partida(p);
    t.diagnostic(`${p}: sem a regra ${antes.s.toFixed(1)} s; já fez ${feito.s.toFixed(1)}; pulou aos 50 ${pula.s.toFixed(1)}; ignorou tudo ${ignora.s.toFixed(1)} (passos ${ignora.fim === null ? 'sem fim' : 'até ' + ignora.fim.toFixed(0)})`);
    assert.ok(antes.s < 43 && antes.s === feito.s, `${p}: quem já fez os passos mudou de ritmo`);
    assert.ok(pula.s >= 78 - DT && pula.s <= 97, `${p}: pulou aos 50 s e o evento veio aos ${pula.s.toFixed(1)}`);
    assert.ok(ignora.s >= (ignora.fim === null ? 120 - DT : ignora.fim + 28 - DT) && ignora.s <= 167, `${p}: ignorou os passos e o evento veio aos ${ignora.s.toFixed(1)}`);
  }
});
