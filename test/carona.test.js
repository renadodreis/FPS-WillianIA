/* ================================================================
   A CARONA (js/carona.js; quem espera, em js/civis.js).
     - quem está no ponto de ônibus só acena para quem chega dirigindo, e quem segue não paga nada;
     - pressa, calma e emoção: cada um perde ou ganha nota pelo que diz que perde ou ganha;
     - paga parado no pátio certo, pela distância e pela nota; carro perdido, morte ou abandono acabam com a viagem;
     - no jogo: levanta, anda até a porta, vai SENTADO no banco do lado, desce no destino e volta ao ponto fora da vista.
   ÂNCORA: a cabeça desenhada do passageiro contra o olho do motorista, o carro da física e a tela, não a conta do módulo.
   Porta 21893.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos, importar } = require('./helpers/piso-node.js');

let Ca, W, lugares, ponto;
before(async () => {
  W = await mundoComPisos(424242);
  Ca = await importar('carona.js');
  const feitas = (await importar('paradas.js')).paradasDe(W.pista, W.t.heightAt).lugares;
  lugares = W.pista.paradas.map((p, i) => ({ ...feitas[i], hx: p.hx, hz: p.hz }));
  ponto = feitas.find(l => l.tipo === 'onibus');
});
const monta = () => {
  const c = { disse: [], tela: null, pago: [], kmh: 0, man: 0, solo: true, pode: true, state: { driving: true }, player: { dead: false, pos: { x: ponto.x + 60, y: ponto.y, z: ponto.z } } };
  const g = { position: { x: ponto.x, y: ponto.y, z: ponto.z } };
  c.civil = { alive: true, estado: 'ROTINA', L: { onde: 'onibus', x: ponto.x, y: ponto.y, z: ponto.z }, group: g };
  c.v = { eventos: { batida: 0, pouso: 0 }, chassisBody: { position: c.player.pos, quaternion: { x: 0, y: 0, z: 0, w: 1 } } }; c.Car = { atual: c.v, speedKmh: () => c.kmh };
  c.Civis = { list: [c.civil], acenar: (q, s) => { q.estado = s ? 'ACENA' : 'ROTINA'; q.chegou = false; }, embarcar: q => { q.estado = 'EMBARCA'; }, viajar: q => { q.estado = 'VIAJA'; }, largar: (q, v, corre) => { q.estado = corre ? 'FOGE' : 'FICA'; } };
  c.C = Ca.criarCarona({ lugares, Estrada: W.pista, player: c.player, state: c.state, Civis: c.Civis, Car: c.Car, manobras: () => c.man, solo: () => c.solo, pode: () => c.pode,
    creditar: (itens, pts) => { c.pago.push({ itens, pts }); return `+${pts} pts`; }, avisar: m => c.disse.push(m), banner: m => c.disse.push(`${m.titulo} ${m.sub}`), mostrar: (n, s) => { c.tela = n < 0 ? null : [n, s]; } });
  c.passa = s => { for (let t = 0; t < s; t += 0.05) c.C.update(0.05); };
  c.vai = (l, dx = 5) => { c.player.pos = { x: l.x + dx, y: l.y, z: l.z }; };
  c.pega = () => { c.civil.estado = 'ROTINA'; c.vai(ponto); c.kmh = 0; c.passa(0.5); assert.equal(c.civil.estado, 'EMBARCA'); c.civil.chegou = true; c.passa(0.1); assert.ok(c.C.viagem, 'não entrou'); return c.C.viagem; };
  c.jeito = j => { while (c.pega().jeito !== j) { c.kmh = 0; c.v.destruido = true; c.passa(0.1); c.v.destruido = false; c.passa(Ca.CARONA.ESPERA_S + 1); } };
  c.bate = (batida, pouso = 0) => { c.v.eventos = { batida, pouso }; c.C.update(0.05); c.v.eventos = { batida: 0, pouso: 0 }; c.passa(1); };
  return c;
};

describe('Quem espera no ponto', () => {
  it('acena para quem chega dirigindo, diz para que serve uma vez, e senta de novo quando o carro segue', () => {
    const c = monta(); c.kmh = 60; c.passa(1);
    assert.equal(c.civil.estado, 'ACENA'); assert.deepEqual(c.disse, ['Carona: pare no ponto']); assert.ok(c.disse[0].length <= 26);
    c.vai(ponto); c.passa(2); assert.equal(c.civil.estado, 'ACENA', 'entrou com o carro andando');
    c.vai(ponto, 200); c.passa(1); assert.equal(c.civil.estado, 'ROTINA'); assert.equal(c.disse.length, 1); assert.equal(c.C.viagem, null);
  });
  /* em 14 min de volta pela estrada o jogo disse a mesma frase 7 vezes */
  it('quem passa direto não ouve a mesma dica a cada volta: ela volta depois de cinco minutos, e a pessoa acena sempre', () => {
    const c = monta(); c.kmh = 60; let acenou = 0;
    for (let i = 0; i < 7; i++) { c.vai(ponto, 60); c.passa(2); if (c.civil.estado === 'ACENA') acenou++; c.vai(ponto, 400); c.passa(118); }
    assert.equal(acenou, 7); assert.equal(c.disse.length, 3, `${c.disse.length} vezes em 14 min`);
  });
  it('a pé, voando, online, com outra coisa na pista ou logo depois de uma viagem, ninguém acena', () => {
    for (const muda of [c => { c.state.driving = false; }, c => { c.state.flying = true; }, c => { c.solo = false; }, c => { c.pode = false; }, c => { c.civil.estado = 'FOGE'; }, c => { c.civil.alive = false; }]) {
      const c = monta(); muda(c); const era = c.civil.estado; c.passa(2); assert.equal(c.civil.estado, era, muda.toString()); assert.deepEqual(c.disse, []);
    }
    const c = monta(); c.pega(); c.vai(c.C.viagem.para); c.passa(0.2); assert.equal(c.C.viagem, null); c.civil.estado = 'ROTINA'; c.vai(ponto); c.passa(20); assert.equal(c.civil.estado, 'ROTINA');
  });
  it('o que começa na pista com a pessoa já acenando não a faz sentar; e da faixa de lá também se chama', () => {
    const c = monta(); c.passa(0.2); c.pode = false; c.passa(1); assert.equal(c.civil.estado, 'ACENA'); c.vai(ponto, 13); c.passa(0.5); assert.equal(c.civil.estado, 'EMBARCA');
  });
  it('parou a até 18 m, ela vem; mais longe, o jogo manda chegar perto, uma vez por parada', () => {
    const a = monta(); a.vai(ponto, 17); a.passa(1); assert.equal(a.civil.estado, 'EMBARCA');
    const c = monta(), perto = () => c.disse.filter(m => m === 'Chegue mais perto do ponto').length; c.vai(ponto, 24); c.passa(1); assert.equal(perto(), 0); c.passa(12);
    assert.equal(c.civil.estado, 'ACENA'); assert.equal(perto(), 1); c.kmh = 30; c.passa(1); c.kmh = 0; c.passa(3); assert.equal(perto(), 2);
    c.kmh = 30; c.passa(1); c.kmh = 0; c.vai(ponto, 70); c.passa(5); assert.equal(perto(), 2, 'parado longe não é parar no ponto');
  });
  it('se o carro sai antes de a pessoa entrar, ela fica', () => {
    const c = monta(); c.vai(ponto); c.passa(0.5); assert.equal(c.civil.estado, 'EMBARCA'); c.kmh = 40; c.passa(0.1); assert.equal(c.civil.estado, 'ACENA'); assert.equal(c.C.viagem, null);
  });
  it('vai para longe pela pista, e cada vez para um lugar', () => {
    const c = monta(), foi = [];
    for (let i = 0; i < 4; i++) { const V = c.pega(); foi.push(V.para.tipo); assert.ok(Math.hypot(V.para.x - ponto.x, V.para.z - ponto.z) > 200, V.para.tipo); c.vai(V.para, 0); c.passa(0.2); assert.equal(c.C.viagem, null); c.passa(Ca.CARONA.ESPERA_S + 1); }
    assert.ok(new Set(foi).size >= 3, foi.join());
  });
});

/* régua: anda pela pista, ponto a ponto, para onde o carro aponta e para o outro lado, e vê por onde se chega antes */
describe('Para que lado', () => {
  it('diz para seguir ou dar meia-volta conforme o caminho mais curto pela pista', () => {
    const vistos = new Set(), N = W.pista.comprimento;
    for (const sentido of [1, -1]) for (let i = 0; i < 5; i++) {
      const c = monta(), e = W.pista.em(ponto.x, ponto.z), a = Math.atan2(-e.tz * sentido, e.tx * sentido); Object.assign(c.v.chassisBody.quaternion, { y: Math.sin(a / 2), w: Math.cos(a / 2) });
      for (let k = 0; k < i; k++) { c.pega(); c.v.destruido = true; c.passa(0.1); c.v.destruido = false; c.passa(Ca.CARONA.ESPERA_S + 1); }
      const V = (c.v.chassisBody.position = { x: ponto.x + 5, z: ponto.z }, c.pega()), chega = s => { for (let d = 0; d < N; d += 2) { const p = W.pista.pontoEm(((e.s + s * d) % N + N) % N); if (Math.hypot(p.x - V.para.x, p.z - V.para.z) < 40) return d; } return N; };
      const frente = chega(sentido) < chega(-sentido); vistos.add(frente); assert.match(c.disse.at(-1), frente ? /siga em frente/ : /dê meia-volta/, `${V.para.tipo}, sentido ${sentido}`);
    }
    assert.equal(vistos.size, 2, 'cenário: só um dos lados');
  });
});

describe('A nota', () => {
  it('batida tira de todos, uma vez por batida; raspar não', () => {
    const c = monta(); c.jeito('calma'); assert.equal(c.C.viagem.nota, 5);
    c.bate(2); assert.equal(c.C.viagem.nota, 5); c.v.eventos = { batida: 5, pouso: 0 }; c.passa(0.3); c.v.eventos = {}; c.passa(1); assert.equal(c.C.viagem.nota, 4); c.bate(9); assert.equal(c.C.viagem.nota, 2); c.bate(0, 6); assert.equal(c.C.viagem.nota, 1);
    c.kmh = 40; c.bate(5); assert.ok(c.C.viagem, 'desceu andando'); assert.equal(c.disse.at(-1), 'Pare, eu desço aqui!'); c.kmh = 0; c.passa(0.1); assert.equal(c.C.viagem, null); assert.match(c.disse.at(-1), /CARONA PERDIDA/); assert.equal(c.pago.length, 0);
  });
  it('com pressa, o atraso tira; no prazo, a 61 km/h pela pista, não', () => {
    const c = monta(); c.jeito('pressa'); const V = c.C.viagem, s = c.tela[1]; assert.ok(V.m / (s - 25) > 15 && V.m / (s - 25) < 19, `${V.m} m em ${s} s`);
    c.vai(ponto, 300); c.kmh = 60; c.passa(s - 1); assert.equal(V.nota, 5); c.passa(3); assert.equal(V.nota, 4); c.passa(15); assert.equal(V.nota, 3);
  });
  it('com calma, correr tira, com tempo de tirar o pé; devagar, nada', () => {
    const c = monta(); c.jeito('calma'); const V = c.C.viagem; c.vai(ponto, 300); c.kmh = 80; c.passa(20); assert.equal(V.nota, 5);
    c.kmh = 110; c.passa(1); c.kmh = 80; c.passa(1); c.kmh = 110; assert.equal(V.nota, 5); c.passa(3); assert.equal(V.nota, 4); c.passa(3); assert.equal(V.nota, 4); c.passa(5); assert.equal(V.nota, 3);
  });
  it('quem quer emoção entra com duas estrelas, ganha a cada manobra e não reclama do pulo', () => {
    const c = monta(); c.jeito('emocao'); const V = c.C.viagem; c.kmh = 90; c.vai(ponto, 300); assert.equal(V.nota, 2); c.man++; c.passa(0.1); assert.equal(V.nota, 3); c.bate(0, 8); assert.equal(V.nota, 3); c.man += 9; c.passa(0.1); assert.equal(V.nota, 5); assert.match(c.disse.at(-1), /★★★★★/);
  });
  it('paga só parado no pátio certo, pela distância e pela nota', () => {
    const c = monta(); c.jeito('calma'); const V = c.C.viagem; c.vai(V.para, 0); c.kmh = 30; c.passa(1); assert.equal(c.pago.length, 0); c.vai(lugares.find(l => l !== V.para && l.tipo !== V.para.tipo), 0); c.kmh = 0; c.passa(1); assert.equal(c.pago.length, 0);
    c.vai(V.para, 0); c.passa(0.2); assert.equal(c.pago.length, 1); assert.ok(c.pago[0].pts >= 500 + V.m * 0.15 && c.pago[0].pts <= 500 + V.m * 0.25); assert.ok(c.pago[0].itens.some(i => i[0] === 'med')); assert.equal(c.tela, null);
    assert.ok(Ca.pagamentoDaCarona(2, 1000)[1] < Ca.pagamentoDaCarona(5, 1000)[1]); assert.equal(Ca.pagamentoDaCarona(1, 1000)[0].length, 0);
  });
  it('carro perdido, abandono, morte e JOGAR DE NOVO acabam com a viagem', () => {
    let c = monta(); c.pega(); c.v.destruido = true; c.passa(0.1); assert.equal(c.C.viagem, null); assert.equal(c.civil.estado, 'FOGE');
    c = monta(); c.pega(); c.state.driving = false; c.passa(20); assert.ok(c.C.viagem, 'desistiu cedo'); c.passa(8); assert.equal(c.C.viagem, null);
    c = monta(); c.pega(); c.player.dead = true; c.passa(0.1); assert.equal(c.C.viagem, null); assert.equal(c.tela, null);
    c = monta(); c.pega(); c.C.recomecar(); assert.equal(c.tela, null, 'no menu o quadro não roda: a nota ficava na tela'); c.passa(0.1); assert.equal(c.C.viagem, null); assert.equal(c.tela, null);
  });
});

describe('No jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 21893, online: false }); });
  after(async () => { if (h) await h.close(); });
  const prepara = V => h.play(async V => {
    const { G } = window.QA, Q = window.QA, D = window.D = {}; await G.Car.ready; D.pele = (await import('/js/corpo.js')).criarCorpo(window.QA.MP.THREE);
    for (const l of [G.Enemies.list, G.Skeletons.list, G.Night.list]) for (const e of l) { e.alive = false; if (e.group) e.group.visible = false; e.respawnT = 1e9; }
    G.Eventos.diretor.passo = () => null;
    D.v = G.Car.vehicles[V]; D.b = D.v.chassisBody; D.c = G.Civis.list.find(c => c.L.onde === 'onibus'); const L = D.c.L;
    /* o carro a `u` m ao longo da pista de quem espera, na faixa do lado do ponto */
    D.poe = (x, z, u, v) => {
      let m = null; for (let s = 0; s < G.Estrada.comprimento; s += 1) { const a = G.Estrada.pontoEm(s), d = Math.hypot(a.x - x, a.z - z); if (!m || d < m.d) m = { s, d }; }
      const a = G.Estrada.pontoEm(m.s + u), lado = Math.sign((x - a.x) * -a.tz + (z - a.z) * a.tx) || 1, px = a.x - a.tz * lado * 2.6, pz = a.z + a.tx * lado * 2.6;
      D.b.wakeUp(); D.b.position.set(px, G.heightAt(px, pz) + 1.2, pz); D.b.quaternion.setFromEuler(0, Math.atan2(-a.tz * lado, a.tx * lado), 0); D.b.velocity.set(a.tx * lado * v, 0, a.tz * lado * v); D.b.angularVelocity.set(0, 0, 0);
    };
    D.poe(L.x, L.z, -60, 0); Q.tick(30); const p = D.v.group.position; G.player.pos.set(p.x, p.y + 0.5, p.z + 2.4); Q.tick(2); G.tryToggleCar(); Q.tick(70);
    D.cabeca = () => { D.c.corpo.esferas(); const q = D.c.corpo.acerto.find(a => a.part === 'head').c, o = q.clone().sub(D.v.group.position).applyQuaternion(D.v.group.quaternion.clone().invert()); return [o.x, o.y, o.z].map(n => +n.toFixed(2)); };
    /* do alto da cabeça desenhada (vértice da pele, na pose) até o teto do carro, em cima dela */
    D.teto = () => {
      const T = window.QA.MP.THREE, v = D.v; v.group.updateWorldMatrix(true, true); D.cabeca();
      const q = D.c.corpo.acerto.find(a => a.part === 'head').c, inv = v.group.matrixWorld.clone().invert(), cima = new T.Vector3(0, 1, 0).transformDirection(v.group.matrixWorld), bolas = D.pele.esferas(D.c);
      let topo = -9; for (const b of bolas) if (b.part === 'head') topo = Math.max(topo, b.c.clone().applyMatrix4(inv).y + b.r);
      const alto = -new T.Raycaster(q.clone().addScaledVector(cima, 3), cima.clone().negate(), 0, 3.2).intersectObject(v.group, true).filter(i => i.object.visible).reduce((m, i) => Math.min(m, i.distance), 99) + 3 + q.clone().applyMatrix4(inv).y;
      return { topo: +topo.toFixed(3), alto: +alto.toFixed(3) };
    };
    return { dirige: G.state.driving && G.Car.atual === D.v, estado: D.c.estado };
  }, V);
  it('levanta, acena, entra pela porta, vai sentada ao lado de quem dirige e desce no destino', async () => {
    const a = await prepara(6); assert.equal(a.dirige, true); assert.equal(a.estado, 'ACENA');
    const r = await h.play(async () => {
      const Q = window.QA, { G } = Q, D = window.D, L = D.c.L, o = {}, cv = [...document.querySelectorAll('#minimapWrap canvas')].pop();
      const amarelo = () => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 255 && d[i + 1] === 216 && d[i + 2] === 77) n++; return n; };
      o.braco = D.c.corpo.pose.acena; o.dePe = D.c.corpo.pose.senta; o.radar = amarelo();
      D.poe(L.x, L.z, 0, 0); let n = 0, passo = 0, antes = D.c.group.position.clone(); while (D.c.estado !== 'VIAJA' && n++ < 60 * 14) { Q.tick(1); if (D.c.estado !== 'VIAJA') { passo = Math.max(passo, D.c.group.position.distanceTo(antes)); antes = D.c.group.position.clone(); } }
      o.s = n / 60; o.passo = passo; o.estado = D.c.estado; Q.tick(40); o.cabeca = D.cabeca(); o.teto = D.teto(); o.enabled = D.c.enabled; o.tela = document.getElementById('invCarona').hidden ? '' : document.getElementById('invCarona').textContent;
      o.para = G.Carona.viagem && G.Carona.viagem.para.tipo; o.jeito = G.Carona.viagem && G.Carona.viagem.jeito;
      G.keys.KeyW = true; const de = D.b.position.clone(); let pior = 0; for (let i = 0; i < 120; i++) { Q.tick(1); const c = D.cabeca(); pior = Math.max(pior, Math.hypot(c[0] - o.cabeca[0], c[1] - o.cabeca[1], c[2] - o.cabeca[2])); } G.keys.KeyW = false;
      o.andou = Math.hypot(D.b.position.x - de.x, D.b.position.z - de.z); o.pior = +pior.toFixed(2);
      return o;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.braco > 0.8 && r.dePe < 0.05, 'não acenou em pé'); assert.ok(r.radar > 15, `${r.radar} pixels no radar`);
    assert.equal(r.estado, 'VIAJA'); assert.ok(r.s < 9, `${r.s} s para entrar`); assert.ok(r.passo < 0.12, `saltou ${r.passo} m andando até a porta`);
    const olho = [-0.32, 0.36, -0.33];   // o do motorista do esportivo (js/cabines.js)
    assert.ok(Math.abs(r.cabeca[0] - olho[0]) < 0.25 && Math.abs(r.cabeca[1] - olho[1]) < 0.15 && r.cabeca[2] > 0.2 && r.cabeca[2] < 0.5, `cabeça em ${r.cabeca}`);
    assert.ok(r.teto.topo > r.cabeca[1] && r.teto.topo < r.teto.alto, `a cabeça fura o teto: ${JSON.stringify(r.teto)}`);
    assert.equal(r.enabled, false); assert.match(r.tela, /5★ · \d:\d\d/); assert.equal(r.jeito, 'pressa'); assert.ok(r.andou > 5); assert.ok(r.pior < 0.12, `a cabeça andou ${r.pior} m dentro do carro`);
    const f = await h.play(() => {
      const Q = window.QA, { G } = Q, D = window.D, V = G.Carona.viagem, p = V.para, o = {}, pts = () => +document.getElementById('scoreVal').textContent, antes = pts();
      D.poe(p.x, p.z, 0, 0); D.b.position.set(p.x + 13, G.heightAt(p.x + 13, p.z) + 1.3, p.z + 13); Q.tick(60);
      o.fim = G.Carona.viagem; o.pts = pts() - antes; o.estado = D.c.estado; o.longe = Math.hypot(D.c.group.position.x - D.b.position.x, D.c.group.position.z - D.b.position.z); o.chao = Math.abs(D.c.group.position.y - G.groundAt(D.c.group.position.x, D.c.group.position.z, D.c.group.position.y + 0.5));
      o.deitado = Math.abs(D.c.group.rotation.x) + Math.abs(D.c.group.rotation.z); Q.tick(90); o.senta = D.c.corpo.pose.senta; o.hud = document.getElementById('invCarona').hidden;
      /* longe dali e do ponto, volta para o banco */
      D.poe(D.c.L.x, D.c.L.z, 700, 0); Q.tick(60 * 22); o.casa = [D.c.estado, +Math.hypot(D.c.group.position.x - D.c.L.x, D.c.group.position.z - D.c.L.z).toFixed(2), D.c.corpo.pose.senta, D.c.enabled]; return o;
    });
    console.log('      ' + JSON.stringify(f));
    assert.equal(f.fim, null); assert.ok(f.pts >= 550, `${f.pts} pontos`); assert.equal(f.estado, 'FICA'); assert.ok(f.longe > 1.2 && f.longe < 4.5, `desceu a ${f.longe} m`); assert.ok(f.chao < 0.1); assert.ok(f.deitado < 0.01); assert.ok(f.senta < 0.05); assert.equal(f.hud, true);
    assert.deepEqual(f.casa, ['ROTINA', 0, 1, true]);
  });
  for (const [V, nome, olho] of [[9, 'buggy', [0.15, 0.36]], [7, 'caminhão', [0.55, 1.32]]]) it(`no ${nome} também senta ao lado, na altura de quem dirige`, async () => {
    const r = await h.play(V => { const Q = window.QA, { G } = Q, D = window.D; if (G.state.driving) G.tryToggleCar(); Q.tick(5); G.Carona.recomecar(); G.Civis.recomecar(); D.v = G.Car.vehicles[V]; D.v.chassisBody.velocity.set(0, 0, 0); const p = D.v.group.position; G.player.pos.set(p.x, p.y + 0.5, p.z + 2.4); Q.tick(2); G.tryToggleCar(); Q.tick(60);
      const era = G.Car.atual === D.v; G.Civis.viajar(D.c, D.v); Q.tick(30); const c = D.cabeca(), teto = D.teto(); G.Civis.recomecar(); return { era, c, teto }; }, V);
    console.log('      ' + JSON.stringify(r)); assert.equal(r.era, true); assert.ok(r.teto.topo > r.c[1] && r.teto.topo < r.teto.alto, `a cabeça fura o teto: ${JSON.stringify(r.teto)}`);
    assert.ok(Math.abs(r.c[0] - olho[0]) < 0.25 && Math.abs(r.c[1] - olho[1]) < 0.15 && r.c[2] > 0.2, `cabeça em ${r.c}`);
  });
  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
