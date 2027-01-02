/* ================================================================
   QA — o que quebra (js/quebraveis.js): garrafa, TV, vidro, lata, cadeira.

   Anda pelo caminho do jogador: menu (é onde o aquecimento compila), partida,
   a arma na mão e o gatilho do jogo (`mouse.clicked` no laço de sempre). Nada
   de chamar `Quebra.bala` à mão: quem quebra é o tiro. Os dois caminhos da bala
   que atravessam a sala — o hitscan do solo e o projétil do BR
   (`window.__BR_ballistics`, armas com `projSpeed`) — e a granada de verdade
   (`Grenades.explode` → `aoExplodir`).

   O que se mede, e contra o quê:
   • a peça SOME da malha desenhada (os vértices dela, no atributo que vai à
     placa), não uma bandeira de estado;
   • os cacos estão no GRAFO da cena, e depois de 5 s de jogo estão todos
     parados, acima do chão que o corpo pisa e dentro da sala;
   • parado, nada sobe à placa (a versão da matriz das instâncias não muda);
   • a 1ª quebra não compila programa nem sobe textura (o menu já fez);
   • vidro: trinca no 1º tiro e continua na tela, desaba no 2º; as paredes, a
     lista que o servidor e os bots também leem, não mudam;
   • VOLTAR AO MENU devolve cada vértice ao lugar.

   REINJEÇÕES (medidas, cada uma deixa o arquivo vermelho): sem o `Quebra.bala` do hitscan no game.js, a
   garrafa segue inteira; sem o do br-game.js, a vitrine do BR; sem o `Quebra.update` do laço, 0 instâncias
   de caco; sem o `Quebra.recomecar` do `resetarPartida`, o menu fica com coisa quebrada; sem o
   `Rockets.aoPassar`, o foguete atravessa a vitrine inteira; assentando também no apoio de lado, caco
   rolando depois de 5 s; com as caixas só da lista do lugar, ou sem juntar de novo as caixas quando o caco sai
   da região, caco dentro da parede.
   A PARTE DOIS (REINJEÇÕES medidas, cada uma deixa o caso vermelho): sem o `aoBala` do createEnemies no game.js,
   12 tiros do soldado pela vitrine e ela inteira; sem o `Quebra.bala` do `playerFired`, a vitrine do outro jogador
   0 → 0; sem o `Quebra.explosao` do `remoteBlast`, o foguete dele quebra 0; sem o `doMorro` do update, o morro nunca
   registra; sem o `matar`, a pele da TV fica 17 → 17; sem os `ecos`, o halo fica 0,5 → 0,5; sem a volta do `origAtr`,
   a TV e a janela do morro não voltam no menu; sem a cor que atravessa no shader dos cacos, saturação mediana 0,50
   (com ela, 0,75–0,77; antes de tudo, 0,16). Com o `Quebra.explosao` de volta no `Veiculos.aoExplodir`, o estouro de
   carro e o da bomba varrem os lugares 2 vezes.
   Portas 21936 (solo) e 21938 (BR no celular).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');

/* na página: de onde se vê o alvo, o gatilho do jogo e as leituras da malha */
function instalar() {
  const { G, MP } = window.QA, T = MP.THREE, Q = G.Quebra;
  /* de onde se vê o alvo: a DIST dele, com a reta do olho livre e o chão na altura da sala */
  const lugar = nome => Q.lugares.find(L => L.nome === nome);
  const ficar = (o, dist, normal) => {
    const L = o.lugar, cx = (L.x0 + L.x1) / 2, cz = (L.z0 + L.z1) / 2, rumos = [];
    if (normal) rumos.push(Math.atan2(normal[1], normal[0]));
    for (let i = 0; i < 16; i++) rumos.push(Math.atan2(cz - o.cz, cx - o.cx) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8);
    for (const a of rumos) {
      const x = o.cx + Math.cos(a) * dist, z = o.cz + Math.sin(a) * dist, g = MP.groundAt(x, z, o.cy + 0.5);
      const olho = new T.Vector3(x, g + 1.62, z), d = new T.Vector3(o.cx, o.cy, o.cz).sub(olho), len = d.length(); d.normalize();
      if (MP.rayBlockedAt(olho, d, len) >= len - 0.05 && g > o.cy - 2.2 && g < o.cy + 0.3) {
        const P = MP.player; P.pos.set(x, g, z); P.vel.set(0, 0, 0); P.onGround = true;
        window.__qb.alvo = [o.cx, o.cy, o.cz];
        return true;
      }
    }
    return false;
  };
  const mirar = () => { const a = window.__qb.alvo; if (a) { const P = MP.player; MP.camera.position.set(P.pos.x, P.pos.y + 1.62, P.pos.z); MP.camera.lookAt(a[0], a[1], a[2]); } };
  const tick = n => { for (let i = 0; i < n; i++) { mirar(); window.QA.tick(1); } };
  const atirar = () => { G.mouse.clicked = G.mouse.shooting = true; tick(1); G.mouse.clicked = G.mouse.shooting = false; tick(2); };
  /* a peça sumiu da malha desenhada? cada faixa dela com todos os vértices num ponto só */
  const sumiu = o => o.faixas.every(f => { const a = o.geo.attributes.position.array, b = f.v0 * 3; for (let i = 1; i < f.n; i++) for (let k = 0; k < 3; k++) if (a[b + i * 3 + k] !== a[b + k]) return false; return true; });
  const copia = o => o.faixas.map(f => Array.from(o.geo.attributes.position.array.subarray(f.v0 * 3, (f.v0 + f.n) * 3)));
  const noGrafo = m => { for (let p = m; p; p = p.parent) { if (!p.visible) return false; if (p === MP.scene) return true; } return false; };
  /* os cacos que existem: centro de cada instância */
  /* caco com o centro dentro de uma parede (1 cm para dentro de cada face): a lista que segura o corpo e a bala */
  const naParede = cs => cs.filter(c => G.Structures.walls.some(w => w.x0 !== undefined && c[0] > w.x0 + 0.01 && c[0] < w.x1 - 0.01 && c[1] > w.y0 + 0.01 && c[1] < w.y1 - 0.01 && c[2] > w.z0 + 0.01 && c[2] < w.z1 - 0.01)).length;
  /* caco parado NO AR: o apoio dele é o piso que o corpo pisa ou o topo de uma parede ou móvel debaixo do centro (2 cm de folga na borda) */
  const noAr = () => Q.corpos().filter(c => {
    const [x, y, z] = c.p; let g = MP.groundAt(x, z, y - 0.6);
    for (const w of G.Structures.walls) if (w.x0 !== undefined && w.y1 > g && w.y1 <= y + 0.05 && x > w.x0 - 0.02 && x < w.x1 + 0.02 && z > w.z0 - 0.02 && z < w.z1 + 0.02) g = w.y1;
    return y - Math.max(...c.h) - g > 0.15;
  }).length;
  const cacos = () => { const m = Q.malha, a = m.instanceMatrix.array, out = []; for (let i = 0; i < m.count; i++) { const k = i * 16; if (a[k] || a[k + 1] || a[k + 2]) out.push([a[k + 12], a[k + 13], a[k + 14]]); } return out; };
  /* o recheio de cada lugar é um LOD: só o DESENHO diz o que está à vista, e o que não está não quebra. Depois de
     mudar de lugar, dois quadros de verdade (o tique do teste não desenha) */
  const ver = () => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)));
  window.__qb = { lugar, ficar, tick, atirar, sumiu, copia, noGrafo, cacos, naParede, noAr, ver, alvo: null };
}

describe('o que quebra', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 21936, online: false, autoStart: false });
    await h.play(() => { delete window.__MP.composer.render; });   // o desenho é parte do que se mede (programa novo só sai desenhando)
    // o menu é a janela do aquecimento: espera ele dizer que os programas da tela estão prontos
    await h.page.waitForFunction('window.__game.prewarm.pronto(["pos0"])', { timeout: 90000, polling: 200 });
    await h.play(() => {
      const G = window.__game; G.forceStart(); G.player.invulnUntil = Infinity;
      if (G.Eventos) G.Eventos.diretor.passo = () => null;         // nenhum evento cai no meio da medida
    });
    await h.page.waitForFunction('window.__game.state.started && window.__game.state.gameTime > 1 && !window.__game.prewarm.stats.queued', { timeout: 30000, polling: 100 });
    await h.play(instalar);
  });
  after(async () => { if (h) await h.close(); });

  it('garrafa no tiro do solo (hitscan): some da malha, os cacos caem e param, e nada compila', async () => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, Q = G.Quebra, R = MP.renderer, q = window.__qb;
      const L = q.lugar('bar'), o = L.objs.filter(b => b.tipo === 'garrafa' && b.estado === 0).sort((a, b) => Math.hypot(a.cx - (L.x0 + L.x1) / 2, a.cz - (L.z0 + L.z1) / 2) - Math.hypot(b.cx - (L.x0 + L.x1) / 2, b.cz - (L.z0 + L.z1) / 2))[0];
      window.__qb.garrafa = { o, antes: q.copia(o) };
      const lugarOk = q.ficar(o, 1.8); await q.ver();
      G.mouse.aiming = true; q.tick(40);                                 // a mira no olho: o tiro sai sem espalhar
      const arma = { nome: G.gun.name, hitscan: !G.gun.projSpeed };
      const p0 = R.info.programs.length, t0 = R.info.memory.textures;
      q.atirar();
      const quebrou = o.estado === 2, sumiu = q.sumiu(o), inst = Q.malha.count, grafo = q.noGrafo(Q.malha);
      q.tick(300);                                                        // 5 s de jogo
      const e = Q.estado(), cs = q.cacos();
      const abaixo = cs.filter(c => c[1] < MP.groundAt(c[0], c[2], c[1] + 0.05) - 0.03).length;
      const fora = cs.filter(c => c[0] < L.x0 - 0.6 || c[0] > L.x1 + 0.6 || c[2] < L.z0 - 0.6 || c[2] > L.z1 + 0.6).length, parede = q.naParede(cs);
      const v0 = Q.malha.instanceMatrix.version; q.tick(60); const subiu = Q.malha.instanceMatrix.version - v0;
      G.mouse.aiming = false;
      return { lugarOk, arma, quebrou, sumiu, inst, grafo, acordados: e.acordados, n: cs.length, abaixo, fora, parede, subiu, programas: R.info.programs.length - p0, texturas: R.info.memory.textures - t0 };
    });
    console.log(`      ${r.arma.nome}: ${r.inst} instâncias no quadro do tiro, ${r.n} cacos depois de 5 s, ${r.abaixo} abaixo do chão, ${r.fora} fora da sala`);
    assert.ok(r.lugarOk, 'cenário: nenhum lugar de onde se vê a garrafa');
    assert.ok(r.arma.hitscan, `cenário: ${r.arma.nome} não é hitscan`);
    assert.ok(r.quebrou, 'a garrafa não quebrou com o tiro');
    assert.ok(r.sumiu, 'a garrafa quebrou e continua desenhada');
    assert.ok(r.inst > 0 && r.grafo, `cacos: ${r.inst} instâncias, no grafo ${r.grafo}`);
    assert.equal(r.acordados, 0, 'cacos ainda rolando depois de 5 s');
    assert.ok(r.n > 0, 'os cacos sumiram');
    assert.equal(r.abaixo, 0, 'caco abaixo do chão');
    assert.equal(r.fora, 0, 'caco atravessou a parede');
    assert.equal(r.parede, 0, 'caco dentro da parede');
    assert.equal(r.subiu, 0, 'parado, a malha dos cacos continua subindo à placa');
    assert.equal(r.programas, 0, 'a 1ª quebra compilou programa');
    assert.equal(r.texturas, 0, 'a 1ª quebra subiu textura');
  });

  it('vitrine: trinca no 1º tiro, desaba no 2º, e as paredes não mudam', async () => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, T = MP.THREE, Q = G.Quebra, q = window.__qb, S = G.Structures;
      const L = q.lugar('barbearia'), o = L.objs.find(b => b.tipo === 'janela');
      const p = o.faixas[0].p, normal = p.w < p.d ? [1, 0] : [0, 1];
      let lugarOk = q.ficar(o, 4, normal); if (!lugarOk) lugarOk = q.ficar(o, 4, [-normal[0], -normal[1]]);
      await q.ver();
      const olho = new T.Vector3(MP.player.pos.x, MP.player.pos.y + 1.62, MP.player.pos.z), d = new T.Vector3(o.cx, o.cy, o.cz).sub(olho).normalize();
      const paredes = S.walls.length, visada = MP.rayBlockedAt(olho, d, 30);
      G.mouse.aiming = true; q.tick(40);
      q.atirar(); q.tick(6);
      const um = { estado: o.estado, sumiu: q.sumiu(o), trinca: Q.malha.count };
      q.atirar(); q.tick(6);
      const dois = { estado: o.estado, sumiu: q.sumiu(o) };
      q.tick(300);
      const e = Q.estado(), rolando = Q.corpos().filter(c => c.estado === 1).map(c => { const f = []; for (let k = 0; k < 4; k++) { q.tick(1); const d = Q.corpos().find(x => x.c === c.c); f.push({ p: d.p.map(v => +v.toFixed(4)), q: d.q.map(v => +v.toFixed(4)), w: d.w.map(v => +v.toFixed(3)), parado: d.parado }); } return { h: c.h, f }; });
      G.mouse.aiming = false;
      return { rolando, parede: q.naParede(q.cacos()), n: q.cacos().length, lugarOk, um, dois, acordados: e.acordados, paredes: S.walls.length - paredes, visada: [visada, MP.rayBlockedAt(olho, d, 30)] };
    });
    assert.ok(r.lugarOk, 'cenário: nenhum lugar de onde se vê a vitrine');
    assert.equal(r.um.estado, 1, '1º tiro não trincou');
    assert.ok(!r.um.sumiu && r.um.trinca > 0, 'trincado, o vidro tem de continuar na tela, com a teia');
    assert.equal(r.dois.estado, 2, '2º tiro não derrubou');
    assert.ok(r.dois.sumiu, 'caiu e continua desenhado');
    assert.equal(r.acordados, 0, 'caco rolando depois de 5 s: ' + JSON.stringify(r.rolando));
    assert.ok(r.n > 20, `cenário: ${r.n} cacos`);
    assert.equal(r.parede, 0, `${r.parede} de ${r.n} cacos dentro da parede`);
    assert.equal(r.paredes, 0, 'a lista de paredes mudou');
    assert.equal(r.visada[1], r.visada[0], 'a visada pela janela mudou');
  });

  it('foguete: passa pela vitrine e a leva junto, antes de explodir', async () => {
    const r = await h.play(async () => {
      const { G } = window.QA, q = window.__qb, baz = G.arsenal[3];
      const L = q.lugar('mercadinho'), o = L.objs.find(b => b.tipo === 'janela'), p = o.faixas[0].p, normal = p.w < p.d ? [1, 0] : [0, 1];
      const ok = q.ficar(o, 6, normal) || q.ficar(o, 6, [-normal[0], -normal[1]]);
      await q.ver();
      baz.locked = false; G.switchWeapon(3); baz.mag = baz.magSize; baz.reloading = false; q.tick(50);
      let explodiu = null; const ex = G.Grenades.explode;
      G.Grenades.explode = function (pos, kind, ...resto) { if (explodiu === null) explodiu = o.estado; return ex.call(this, pos, kind, ...resto); };
      q.atirar(); for (let i = 0; i < 90 && explodiu === null; i++) q.tick(1);
      G.Grenades.explode = ex;
      const fim = o.estado; G.switchWeapon(0); q.tick(30);
      return { ok, arma: baz.name, explodiu, fim };
    });
    assert.ok(r.ok, 'cenário: nenhum lugar de onde se vê a vitrine');
    assert.notEqual(r.explodiu, null, `${r.arma}: o foguete não explodiu`);
    assert.equal(r.explodiu, 2, 'o foguete atravessou a vitrine inteira e só a explosão a derrubou');
  });

  /* o piso do golpe era um plano só, na altura do balcão ou do peitoril: 43 de 300 cacos ficavam no ar, a 1 m do chão */
  it('o caco que cai do balcão ou do peitoril vai até o chão', async () => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, T = MP.THREE, Q = G.Quebra, q = window.__qb, out = {};
      Q.recomecar();
      const parar = () => { for (let t = 0; t < 900 && Q.estado().acordados; t++) window.QA.tick(1); return { n: Q.corpos().length, noAr: q.noAr(), acordados: Q.estado().acordados, baixo: 0 }; };
      const L = q.lugar('bar'), o = L.objs.filter(b => b.tipo === 'garrafa' && b.estado === 0 && MP.groundAt(b.cx, b.cz, b.cy) > L.y0 + 0.6).sort((a, b) => Math.hypot(a.cx - (L.x0 + L.x1) / 2, a.cz - (L.z0 + L.z1) / 2) - Math.hypot(b.cx - (L.x0 + L.x1) / 2, b.cz - (L.z0 + L.z1) / 2))[0];
      if (!o) return { semBalcao: 1 };
      q.ficar(o, 2.5); await q.ver();
      G.Grenades.explode(new T.Vector3(o.cx, o.y0 + 0.05, o.cz), 'GRANADA'); out.balcao = parar(); out.balcao.baixo = Q.corpos().filter(c => c.p[1] < o.y0 - 0.5).length;
      Q.recomecar();
      const J = Q.lugares.flatMap(l => l.objs).find(b => b.tipo === 'janela' && !['bar', 'barbearia', 'mercadinho', 'farmacia'].includes(b.lugar.nome)), K = J.lugar, f = J.faixas[0].p;
      const dx = f.w < f.d ? Math.sign(J.cx - (K.x0 + K.x1) / 2) : 0, dz = f.w < f.d ? 0 : Math.sign(J.cz - (K.z0 + K.z1) / 2);
      q.ficar(J, 2, [-dx, -dz]); await q.ver(); q.atirar(); q.tick(20); q.atirar();
      out.janela = parar(); out.janela.baixo = Q.corpos().filter(c => c.p[1] < J.y0 - 0.3).length; out.estado = J.estado;
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(!r.semBalcao && r.estado === 2, `cenário: ${JSON.stringify(r)}`);
    for (const k of ['balcao', 'janela']) {
      assert.ok(r[k].n > 20 && r[k].baixo > 5 && !r[k].acordados, `${k}, cenário: ${JSON.stringify(r[k])}`);
      assert.ok(r[k].noAr <= r[k].n * 0.02, `${k}: ${r[k].noAr} de ${r[k].n} cacos parados no ar`);
    }
  });

  it('o tiro que para na parede não quebra a garrafa do outro lado', async () => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, T = MP.THREE, Q = G.Quebra, q = window.__qb, P = MP.player;
      Q.recomecar(); let tiros = 0, quebrou = 0;
      for (const o of q.lugar('bar').objs.filter(b => b.tipo === 'garrafa')) for (let i = 0; i < 12 && tiros < 6; i++) {
        const a = i * Math.PI / 6, x = o.cx + Math.cos(a) * 9, z = o.cz + Math.sin(a) * 9, g = MP.groundAt(x, z, o.cy);
        const olho = new T.Vector3(x, g + 1.62, z), d = new T.Vector3(o.cx, o.cy, o.cz).sub(olho), len = d.length(); d.normalize();
        if (Math.abs(g - o.cy) > 2.5 || MP.rayBlockedAt(olho, d, len) > len - 0.4) continue;
        P.pos.set(x, g, z); P.vel.set(0, 0, 0); P.onGround = true; window.__qb.alvo = [o.cx, o.cy, o.cz];
        G.mouse.aiming = true; await q.ver(); q.tick(40); const mag = G.gun.mag = G.gun.magSize; q.atirar(); G.mouse.aiming = false;
        if (G.gun.mag < mag) { tiros++; if (o.estado) quebrou++; }
        break;
      }
      return { tiros, quebrou };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.tiros >= 4, `cenário: só ${r.tiros} tiros contra a parede`);
    assert.equal(r.quebrou, 0, `${r.quebrou} de ${r.tiros} garrafas quebraram atrás da parede`);
  });

  it('longe da TV quebrada, a teia dela sai da cena e da reserva; uma granada varre os lugares uma vez', async () => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, Q = G.Quebra, q = window.__qb, P = MP.player;
      Q.recomecar(); let o = null, visto = false;
      for (const b of Q.lugares.flatMap(l => l.objs).filter(b => b.tipo === 'tv')) for (const d of [2, 2.6, 3.4, 1.4]) if (!visto && q.ficar(b, d)) { visto = true; o = b; }
      if (!visto) return { semTv: 1 };
      await q.ver(); G.mouse.aiming = true; q.tick(40); q.atirar(); G.mouse.aiming = false; q.tick(60);
      const perto = Q.estado().vagas, estado = o.estado;
      P.pos.set(o.cx + 500, MP.groundAt(o.cx + 500, o.cz, 999), o.cz); window.__qb.alvo = null; window.QA.tick(2); MP.camera.position.set(P.pos.x, P.pos.y + 1.62, P.pos.z); await q.ver(); window.QA.tick(60); await q.ver(); window.QA.tick(60);
      const longe = Q.estado().vagas, ex = Q.explosao; let varreu = 0; Q.explosao = function (...a) { varreu++; return ex.apply(this, a); };
      G.Grenades.explode(P.pos.clone().setY(P.pos.y + 5), 'GRANADA'); Q.explosao = ex;
      return { estado, perto, longe, varreu };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.estado === 2 && r.perto > 5, `cenário: ${JSON.stringify(r)}`);
    assert.equal(r.longe, 0, 'a teia da TV ficou no ar, e presa na reserva');
    assert.equal(r.varreu, 1, 'a mesma granada varreu os lugares mais de uma vez');
  });

  /* a explosão de carro e a da bomba do posto passam pelo Grenades, que as leva ao que quebra, e pelo estilhaço nos
     veículos (js/veiculos.js), que também as levava: duas varreduras por estouro, custo e cacos em dobro. Âncora: quantos
     estouros o Grenades fez */
  it('cada estouro varre os lugares uma vez, de qualquer tipo', async () => {
    const r = await h.play(() => {
      const { G, MP } = window.QA, Q = G.Quebra, P = MP.player, out = {}, ex = Q.explosao, gx = G.Grenades.explode;
      let varreu = 0, estouros = 0; Q.explosao = function (...a) { varreu++; return ex.apply(this, a); };
      try { for (const k of ['GRANADA', 'BAZUCA', 'VEICULO', 'POSTO']) { varreu = 0; estouros = 0; G.Grenades.explode = function (...a) { estouros++; return gx.apply(this, a); };
        G.Grenades.explode(P.pos.clone().setY(P.pos.y + 40), k); G.Grenades.explode = gx; out[k] = [estouros, varreu]; } } finally { Q.explosao = ex; G.Grenades.explode = gx; }
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    for (const [k, [estouros, varreu]] of Object.entries(r)) assert.equal(varreu, estouros, `${k}: ${varreu} varreduras para ${estouros} estouro(s)`);
  });

  it('granada: a cadeira voa, tomba e para no chão; seis granadas por sala não passam da reserva nem deixam caco na parede', async () => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, T = MP.THREE, Q = G.Quebra, q = window.__qb;
      const L = q.lugar('bar'), cad = L.objs.filter(b => b.tipo === 'cadeira' && b.estado === 0);
      const o = cad[0]; q.ficar(o, 2.5); await q.ver();
      q.tick(2);
      G.Grenades.explode(new T.Vector3(o.cx + 0.7, o.y0 + 0.1, o.cz + 0.2), 'GRANADA');
      q.tick(2);
      const voou = Q.corpos().filter(c => c.filhos > 1).map(c => Math.hypot(...c.v));
      q.tick(420);                                                        // 7 s
      const fim = Q.corpos().filter(c => c.filhos > 1).map(c => {
        const chao = MP.groundAt(c.p[0], c.p[2], c.p[1]);
        const baixo = c.p[1] - (Math.abs(c.up[1]) * c.h[1] + Math.sqrt(1 - c.up[1] * c.up[1]) * Math.max(c.h[0], c.h[2]));
        return { estado: c.estado, folga: +(baixo - chao).toFixed(3) };
      });
      // a reserva: seis granadas em fila em cada sala, e o que voou tem de parar fora das paredes
      const salas = [];
      for (const nome of ['bar', 'barbearia', 'mercadinho']) {
        const S = q.lugar(nome), z = (S.z0 + S.z1) / 2;
        q.ficar(S.objs[0], 2.5); await q.ver();
        for (let i = 0; i < 6; i++) G.Grenades.explode(new T.Vector3(S.x0 + (S.x1 - S.x0) * (i + 0.5) / 6, S.y0 + 0.3, z), 'GRANADA');
        const e = Q.estado(); let t = 0;
        for (; t < 1200 && Q.estado().acordados; t++) q.tick(1);
        const cs = q.cacos();
        const det = cs.map(c => [c, G.Structures.walls.find(w => w.x0 !== undefined && c[0] > w.x0 + 0.01 && c[0] < w.x1 - 0.01 && c[1] > w.y0 + 0.01 && c[1] < w.y1 - 0.01 && c[2] > w.z0 + 0.01 && c[2] < w.z1 - 0.01)]).filter(x => x[1]).map(([c, w]) => ({ c: c.map(v => +v.toFixed(3)), w: [w.x0, w.x1, w.y0, w.y1, w.z0, w.z1].map(v => +v.toFixed(3)), chaves: Object.keys(w).filter(k => !/^[xyz][01]$/.test(k)).join(','), naLista: S.paredes.includes(w), nParedes: S.paredes.length }));
        salas.push({ det, nome, vagas: e.vagas, instancias: Q.malha.count, acordados: Q.estado().acordados, segundos: +(t / 60).toFixed(1), parede: q.naParede(cs), n: cs.length });
      }
      return { cadeiras: o.estado, voou, fim, salas, RESERVA: Q.malha.instanceMatrix.count };
    });
    console.log(`      cadeiras soltas ${r.voou.map(v => v.toFixed(1)).join(' ')} m/s, folga final ${r.fim.map(f => f.folga).join(' ')} m; ` + r.salas.map(x => `${x.nome}: ${x.n} cacos, ${x.vagas}/${r.RESERVA} vagas, parados em ${x.segundos} s`).join(' · '));
    assert.equal(r.cadeiras, 2, 'a granada não soltou a cadeira');
    assert.ok(r.voou.length && Math.max(...r.voou) > 1, 'a cadeira não voou');
    for (const f of r.fim) { assert.equal(f.estado, 2, 'cadeira ainda rolando'); assert.ok(f.folga > -0.05 && f.folga < 0.5, `cadeira parada a ${f.folga} m do chão`); }
    for (const x of r.salas) {
      assert.ok(x.vagas <= r.RESERVA && x.instancias <= r.RESERVA, `${x.nome}: ${x.vagas} vagas numa reserva de ${r.RESERVA}`);
      // parado em ~2–3 s; o teto de 8 s fica abaixo dos 12 s em que a idade faz dormir à força
      assert.ok(x.acordados === 0 && x.segundos < 8, `${x.nome}: ${x.acordados} cacos rolando, ${x.segundos} s até parar`);
      assert.ok(x.n > 50, `cenário: ${x.nome} com ${x.n} cacos`);
      assert.equal(x.parede, 0, `${x.nome}: ${x.parede} de ${x.n} cacos dentro da parede ${JSON.stringify(x.det)}`);
    }
  });

  /* O TIRO DO SOLDADO (js/enemies.js `risco`): o jogador 1,6 m para dentro de uma vitrine, o soldado 9 m para fora, em
     ATACAR. A bala dele cruza o vidro e o quebra pelo caminho, no laço de sempre. O que quebrou tem de estar na reta
     do cano dele ao jogador (medida aqui, pela posição dos dois), não em outro lugar da sala */
  it('o tiro do soldado quebra a vitrine que cruza, e só o que está na reta dele', async () => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, T = MP.THREE, Q = G.Quebra, q = window.__qb, P = MP.player, E = G.Enemies;
      const jaQuebrados = new Set(Q.objs.filter(x => x.estado));          // o que os casos de antes quebraram fica fora da conta
      let o = null, fora = null;
      for (const b of Q.lugares.flatMap(l => l.objs).filter(b => b.tipo === 'janela' && b.estado === 0 && b.lugar.nome !== 'morro')) {
        const L = b.lugar, p = b.faixas[0].p, nx = p.w < p.d ? Math.sign(b.cx - (L.x0 + L.x1) / 2) : 0, nz = p.w < p.d ? 0 : Math.sign(b.cz - (L.z0 + L.z1) / 2);
        if (!q.ficar(b, 1.6, [-nx, -nz]) || (P.pos.x - b.cx) * nx + (P.pos.z - b.cz) * nz > 0) continue;     // dentro
        const x = b.cx + nx * 9, z = b.cz + nz * 9, g = MP.groundAt(x, z, b.cy + 0.5);
        const cano = new T.Vector3(x, g + 1.45, z), peito = new T.Vector3(P.pos.x, P.pos.y + 1.2, P.pos.z), d = peito.clone().sub(cano), len = d.length(); d.normalize();
        if (Math.abs(g - P.pos.y) > 0.6 || MP.rayBlockedAt(cano, d, len) < len - 0.1) continue;
        o = b; fora = [x, g, z]; break;
      }
      if (!o) return { semLugar: 1 };
      const e = E.list.find(x => x.alive && !x.heavy && !x.plan);
      e.group.position.set(fora[0], fora[1], fora[2]); e.home = { x: fora[0], z: fora[2] }; e.waypoints = [{ x: fora[0], z: fora[2] }];
      e.yaw = Math.atan2(P.pos.x - fora[0], P.pos.z - fora[2]);
      e.fsm = 'ATACAR'; e.losT = 0; e.lastKnown.copy(P.pos); e.senseAcc = 0; e.burstLeft = 3; e.nextShot = 0; e.nextBurst = 0;
      window.__qb.alvo = [fora[0], fora[1] + 1.5, fora[2]];
      await q.ver();
      const p0 = MP.renderer.info.programs.length;
      let tiros = 0, fl = 0, t = 0;
      for (; t < 600 && o.estado < 2; t++) { q.tick(1); if (e.flashT > fl) tiros++; fl = e.flashT; }
      /* a reta do cano (onde o soldado ficou) ao peito do jogador; o que quebrou está a até 1,2 m dela */
      const c = e.group.position, a = new T.Vector3(c.x, c.y + 1.45, c.z), b = new T.Vector3(P.pos.x, P.pos.y + 1.2, P.pos.z), seg = new T.Line3(a, b), pt = new T.Vector3();
      const quebrados = Q.objs.filter(x => x.estado && !jaQuebrados.has(x)).map(x => ({ tipo: x.tipo, lugar: x.lugar.nome, longe: +seg.closestPointToPoint(new T.Vector3(x.cx, x.cy, x.cz), true, pt).distanceTo(new T.Vector3(x.cx, x.cy, x.cz)).toFixed(2) }));
      return { lugar: o.lugar.nome, estado: o.estado, tiros, segundos: +(t / 60).toFixed(2), quebrados, programas: MP.renderer.info.programs.length - p0 };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(!r.semLugar && r.tiros > 0, `cenário: ${JSON.stringify(r)}`);
    assert.equal(r.estado, 2, `${r.tiros} tiros do soldado através da vitrine e ela seguiu ${r.estado ? 'só trincada' : 'inteira'}`);
    for (const x of r.quebrados) assert.ok(x.longe < 1.2, `quebrou ${x.tipo} (${x.lugar}) a ${x.longe} m da reta do tiro`);
    assert.equal(r.programas, 0, 'o tiro do soldado compilou programa');
  });

  /* O MORRO DO VAGALUME: garrafa, copo, TV e a janela pintada na parede são marcas de `quebra` no dado
     (js/favelapecas.js, js/favelafachada.js), registradas quando a malha do morro fica pronta, aos poucos. A TV
     apaga e a janela pintada vira parede escura: o atributo que vai à placa muda (pele LISO, luz zero). Nada compila
     e nada sobe de textura: é a mesma malha */
  it('o morro: a garrafa estoura, a TV apaga e a janela pintada trinca e cai, com o halo dela', async () => {
    await h.page.waitForFunction('window.__game.Quebra.estado().morro', { timeout: 120000, polling: 250 });
    const r = await h.play(async () => {
      const { G, MP } = window.QA, R = MP.renderer, Q = G.Quebra, q = window.__qb, out = { lugares: Q.lugares.filter(L => L.nome === 'morro').length, tipos: {} };
      const doMorro = Q.lugares.filter(L => L.nome === 'morro').flatMap(L => L.objs);
      for (const o of doMorro) out.tipos[o.tipo] = (out.tipos[o.tipo] || 0) + 1;
      const pegar = (tipo, filtro = () => true) => { for (const o of doMorro.filter(b => b.tipo === tipo && b.estado === 0 && filtro(b))) for (const d of [2, 2.6, 1.5, 3.4]) { const n = o.faixas[0].p.normal; if (q.ficar(o, d, n ? [n[0], n[2]] : null)) return o; } return null; };
      /* cópia própria do que vai à placa (pele, cor; o halo, à parte), tirada ANTES do tiro: o VOLTAR AO MENU compara com ela */
      const atr = o => o.faixas.map(f => ['aPele', 'color'].map(k => { const a = o.geo.attributes[k]; return Array.from(a.array.subarray(f.v0 * a.itemSize, (f.v0 + f.n) * a.itemSize)); }));
      const guardado = [];
      const pele = (o, k) => o.faixas.map(f => { const a = o.geo.attributes.aPele.array, v = []; for (let i = 0; i < f.n; i++) v.push(a[(f.v0 + i) * 4 + k]); return v; }).flat();
      const p0 = R.info.programs.length, t0 = R.info.memory.textures;
      G.mouse.aiming = true;
      const garrafa = pegar('garrafa');
      if (garrafa) { await q.ver(); q.tick(40); q.atirar(); q.tick(4); out.garrafa = { estado: garrafa.estado, sumiu: q.sumiu(garrafa), cacos: Q.malha.count }; }
      const tv = pegar('tv');
      if (tv) { await q.ver(); q.tick(40); guardado.push({ o: tv, atr: atr(tv) }); const antes = pele(tv, 0); q.atirar(); q.tick(4); out.tv = { estado: tv.estado, peleAntes: [...new Set(antes)], peleDepois: [...new Set(pele(tv, 0))] }; }
      const jan = pegar('vidro', b => b.faixas[0].ecos);
      if (jan) {
        await q.ver(); q.tick(40);
        const eco = jan.faixas[0].ecos[0], halo = () => Math.max(...eco.geo.attributes.aHalo.array.slice(eco.v0 * 4, eco.v0 * 4 + 3));   // a cor, não o tamanho: o ponto tem piso de 4 px
        out.janela = { luzAntes: Math.max(...pele(jan, 2)), haloAntes: halo() }; guardado.push({ o: jan, atr: atr(jan), halo: halo() });
        q.atirar(); q.tick(4); out.janela.um = jan.estado;
        q.atirar(); q.tick(4); out.janela.dois = jan.estado;
        out.janela.pele = [...new Set(pele(jan, 0))]; out.janela.luz = Math.max(...pele(jan, 2)); out.janela.halo = halo(); out.janela.sumiu = q.sumiu(jan);
        q.tick(300); out.janela.parede = q.naParede(q.cacos()); out.janela.acordados = Q.estado().acordados;
      }
      G.mouse.aiming = false;
      window.__qb.morro = { guardado, atr };
      out.programas = R.info.programs.length - p0; out.texturas = R.info.memory.textures - t0;
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.lugares > 20 && r.tipos.garrafa > 10 && r.tipos.tv > 3 && r.tipos.vidro > 100, `o morro registrou pouco: ${JSON.stringify(r.tipos)} em ${r.lugares} lugares`);
    assert.ok(r.garrafa && r.tv && r.janela, 'cenário: sem lugar de onde ver a garrafa, a TV ou a janela acesa');
    assert.ok(r.garrafa.estado === 2 && r.garrafa.sumiu && r.garrafa.cacos > 0, `garrafa: ${JSON.stringify(r.garrafa)}`);
    assert.equal(r.tv.estado, 2, 'a TV não quebrou');
    assert.ok(!r.tv.peleAntes.includes(0) && r.tv.peleDepois.length === 1 && r.tv.peleDepois[0] === 0, `a tela não apagou: pele ${r.tv.peleAntes} → ${r.tv.peleDepois}`);
    assert.equal(r.janela.um, 1, 'o 1º tiro não trincou a janela pintada');
    assert.equal(r.janela.dois, 2, 'o 2º tiro não a derrubou');
    assert.ok(r.janela.pele.length === 1 && r.janela.pele[0] === 0 && r.janela.luz === 0 && !r.janela.sumiu, `a janela caiu e não virou parede escura: ${JSON.stringify(r.janela)}`);
    assert.ok(r.janela.haloAntes > 0 && r.janela.halo === 0, `o halo da janela acesa não apagou: ${r.janela.haloAntes} → ${r.janela.halo}`);
    assert.equal(r.janela.parede, 0, 'caco da janela dentro da parede');
    assert.equal(r.janela.acordados, 0, 'caco da janela rolando depois de 5 s');
    assert.equal(r.programas, 0, 'quebrar no morro compilou programa');
    assert.equal(r.texturas, 0, 'quebrar no morro subiu textura');
  });

  it('VOLTAR AO MENU devolve tudo inteiro, vértice a vértice', async () => {
    const r = await h.play(() => {
      const G = window.__game, Q = G.Quebra, q = window.__qb, g = q.garrafa, M = q.morro || { guardado: [] };
      const quebrados = Q.objs.filter(o => o.estado).length;
      G.voltarAoMenu();
      /* o morro: a pele e a cor da TV e da janela, e o halo, de volta ao que eram antes do tiro (cópia do teste) */
      const morroVolta = M.guardado.map(x => JSON.stringify(M.atr(x.o)) === JSON.stringify(x.atr) && (x.halo === undefined || Math.max(...x.o.faixas[0].ecos[0].geo.attributes.aHalo.array.slice(x.o.faixas[0].ecos[0].v0 * 4, x.o.faixas[0].ecos[0].v0 * 4 + 3)) === x.halo));
      const depois = q.copia(g.o);
      let difere = 0; depois.forEach((f, i) => f.forEach((v, k) => { if (v !== g.antes[i][k]) difere++; }));
      return { quebrados, restam: Q.objs.filter(o => o.estado).length, difere, instancias: Q.malha.count, visivel: Q.malha.visible, vivos: Q.estado().vivos + Q.estado().dormindo, morroVolta };
    });
    assert.deepEqual(r.morroVolta, [true, true], 'a TV ou a janela do morro (ou o halo dela) não voltou ao que era');
    assert.ok(r.quebrados > 3, `cenário: só ${r.quebrados} quebrados`);
    assert.equal(r.restam, 0, 'ficou coisa quebrada');
    assert.equal(r.difere, 0, 'vértice da garrafa fora do lugar');
    assert.ok(r.instancias === 0 && !r.visivel && r.vivos === 0, 'sobrou caco');
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});

/* O PROJÉTIL DO BR, no CELULAR (844 × 390, toque): a bala que voa (br-game.js `stepBullets`) atravessa o que quebra
   e quebra pelo caminho. Cada tela quebra o que vê: a bala e o foguete dos OUTROS também quebram aqui, pelo que o
   servidor já repassa (é só efeito: nada disso segura bala, visada ou corpo). Porta 21938. */
describe('o que quebra: o projétil do BR no celular', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h, host;
  before(async () => {
    h = await bootGame({ port: 21938, query: '?mobile=1', viewport: { width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
      extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300' } });
    host = await startBRMatch(h, { serverPort: h.port, flags: { golem: false, alien: false, animais: false, cidade: false, gas: 'off' } });
    await h.play(async () => {
      const G = window.QA.G;
      delete window.__MP.composer.render;        // o recheio só se acende desenhando (LOD): sem desenho, nada está à vista
      await G.WeaponModels.ready;
      for (const e of G.Enemies.list) { e.alive = false; if (e.group) e.group.visible = false; }
      G.Skeletons.setEnabled(false);
      G.player.invulnUntil = Infinity;
    });
    await h.play(instalar);
  });
  after(async () => { if (host) host.close(); if (h) await h.close(); });

  /* a bala do BR anda no quadro do BR (`brTick`, no rAF da janela), não no tique do jogo: depois do gatilho, quadros de verdade */
  it('a bala que voa trinca a vitrine e estoura a garrafa', async () => {
    const r = await h.play(async () => {
      const { G } = window.QA, Q = G.Quebra, q = window.__qb, fuzil = G.arsenal[0];
      const quadros = n => new Promise(f => { const um = () => (n-- > 0 ? requestAnimationFrame(um) : f()); um(); });
      fuzil.locked = false; G.switchWeapon(0); fuzil.mag = fuzil.magSize; fuzil.reloading = false; q.tick(40);
      const arma = { nome: G.gun.name, projSpeed: G.gun.projSpeed, br: !!window.__BR_ballistics };
      const L = q.lugar('barbearia'), o = L.objs.find(b => b.tipo === 'janela'), p = o.faixas[0].p, normal = p.w < p.d ? [1, 0] : [0, 1];
      const vitrineOk = q.ficar(o, 4, normal) || q.ficar(o, 4, [-normal[0], -normal[1]]);
      await q.ver();
      G.mouse.aiming = true; q.tick(40); q.atirar(); await quadros(20);
      const vitrine = { estado: o.estado, sumiu: q.sumiu(o) };
      const B = q.lugar('bar'), g = B.objs.find(b => b.tipo === 'garrafa' && b.estado === 0 && q.ficar(b, 1.8));
      await q.ver(); q.tick(40); q.atirar(); await quadros(20);
      const garrafa = g && { estado: g.estado, sumiu: q.sumiu(g) };
      G.mouse.aiming = false;
      return { arma, vitrineOk, vitrine, garrafa, inst: Q.malha.count };
    });
    console.log(`      ${r.arma.nome} a ${r.arma.projSpeed} m/s: vitrine ${r.vitrine.estado}, garrafa ${r.garrafa && r.garrafa.estado}, ${r.inst} instâncias`);
    assert.ok(r.arma.br && r.arma.projSpeed > 0, `cenário: ${r.arma.nome} não sai pelo projétil do BR`);
    assert.ok(r.vitrineOk && r.garrafa, 'cenário: sem lugar de onde ver o alvo');
    assert.equal(r.vitrine.estado, 1, 'a bala do BR não trincou a vitrine');
    assert.ok(!r.vitrine.sumiu);
    assert.equal(r.garrafa.estado, 2, 'a bala do BR não estourou a garrafa');
    assert.ok(r.garrafa.sumiu);
  });

  /* O TIRO E O FOGUETE DE OUTRO JOGADOR: o servidor repassa o `shotFired` dele (`playerFired`), e nesta tela a bala
     quebra o que cruza e o foguete, no estouro (`remoteBlast`), o que está em volta. Nada de pacote novo, e só efeito:
     as paredes e a visada não mudam. O outro fica 7 m fora de uma vitrine e este jogador, 3 m dentro */
  it('o tiro e o foguete de outro jogador quebram o que cruzam, nesta tela', async () => {
    const wait = ms => new Promise(f => setTimeout(f, ms));
    const c = await h.play(async () => {
      const { G, MP } = window.QA, T = MP.THREE, Q = G.Quebra, q = window.__qb, P = MP.player;
      for (const b of Q.lugares.flatMap(l => l.objs).filter(b => b.tipo === 'janela' && b.estado === 0 && b.lugar.nome !== 'morro')) {
        const L = b.lugar, p = b.faixas[0].p, nx = p.w < p.d ? Math.sign(b.cx - (L.x0 + L.x1) / 2) : 0, nz = p.w < p.d ? 0 : Math.sign(b.cz - (L.z0 + L.z1) / 2);
        const perto = L.objs.filter(x => x !== b && x.tipo !== 'janela' && Math.hypot(x.cx - b.cx, x.cz - b.cz) < 5).length;
        if (perto < 3 || !q.ficar(b, 3, [-nx, -nz]) || (P.pos.x - b.cx) * nx + (P.pos.z - b.cz) * nz > 0) continue;
        const x = b.cx + nx * 7, z = b.cz + nz * 7, g = MP.groundAt(x, z, b.cy + 0.5);
        const de = new T.Vector3(x, g + 1.5, z), d = new T.Vector3(b.cx, b.cy, b.cz).sub(de), len = d.length(); d.normalize();
        if (Math.abs(g - P.pos.y) > 0.6 || MP.rayBlockedAt(de, d, len + 1.5) < len + 1.4) continue;
        window.__qb.alvo = [x, g + 1.5, z]; await q.ver(); q.tick(2);
        window.__qb.remoto = b;
        const alem = [b.cx + d.x * 1.5, b.cy + d.y * 1.5, b.cz + d.z * 1.5];
        return { de: [x, g, z], tiro: [alem[0], alem[1] - 1, alem[2]], foguete: [b.cx - nx * 1.5, MP.groundAt(b.cx - nx * 1.5, b.cz - nz * 1.5, b.cy) + 0.4 - 1, b.cz - nz * 1.5], lugar: L.nome, perto, paredes: G.Structures.walls.length };
      }
      return null;
    });
    assert.ok(c, 'cenário: nenhuma vitrine de onde os dois se vejam');
    /* o outro ANDA até lá (o anti-teleporte recusa o salto): passos de 4,2 m a cada 60 ms, pelo chão, a partir de onde o
       servidor o tem (a pose de rede que chega a esta tela) */
    const rede = () => h.play(id => { const rp = window.__BR_debug.remotes.get(id); return rp && [rp.targetPos.x, rp.targetPos.y, rp.targetPos.z]; }, host.id);
    let pos = await rede();
    for (let i = 0; i < 24 && !pos; i++) { await wait(500); pos = await rede(); }       // a pose dele chega pelo pulso de 5 s do harness
    assert.ok(pos, 'cenário: o outro jogador não está nesta tela');
    const caminho = await h.play((de, ate) => { const MP = window.QA.MP, n = Math.ceil(Math.hypot(ate[0] - de[0], ate[2] - de[2]) / 4.2), out = []; for (let i = 1; i <= n; i++) { const x = de[0] + (ate[0] - de[0]) * i / n, z = de[2] + (ate[2] - de[2]) * i / n; out.push([x, i === n ? ate[1] : MP.groundAt(x, z, 999), z]); } return out; }, pos, c.de);
    for (const p of caminho) { host.emit('state', { pos: p, rotY: 0, heldWeapon: 'FUZIL', ship: false, fall: false }); await wait(60); }
    await wait(700);
    pos = await rede();
    assert.ok(Math.hypot(pos[0] - c.de[0], pos[2] - c.de[2]) < 1, `cenário: o outro não chegou à vitrine (${pos.map(v => v.toFixed(1))})`);
    const ler = () => h.play(nome => { const Q = window.QA.G.Quebra, b = window.__qb.remoto; return { janela: b.estado, lugar: Q.lugares.filter(L => L.nome === nome).flatMap(L => L.objs).filter(x => x.estado).length, paredes: window.QA.G.Structures.walls.length }; }, c.lugar);
    const antes = await ler();
    const um = [];
    for (let i = 0; i < 2; i++) {
      host.emit('shotFired', { weapon: 'FUZIL', fromPos: [c.de[0], c.de[1] + 1.5, c.de[2]], toPos: c.tiro });
      await wait(500); um.push((await ler()).janela);
    }
    const depoisDoTiro = await ler();
    host.emit('state', { pos: c.de, rotY: 0, heldWeapon: 'BAZUCA', ship: false, fall: false });
    await wait(300);
    await h.play(() => { const Q = window.QA.G.Quebra, ex = Q.__ex = Q.explosao; window.__varreu = 0; Q.explosao = function (...a) { window.__varreu++; return ex.apply(this, a); }; });
    host.emit('shotFired', { weapon: 'BAZUCA', fromPos: [c.de[0], c.de[1] + 1.5, c.de[2]], toPos: c.foguete });
    await wait(1500);
    const varreu = await h.play(() => { const Q = window.QA.G.Quebra; Q.explosao = Q.__ex; return window.__varreu; });
    const fim = await ler();
    console.log(`      ${c.lugar}: vitrine ${um.join(' → ')}; o foguete quebrou ${fim.lugar - depoisDoTiro.lugar} de ${c.perto} peças perto dela`);
    assert.equal(antes.janela, 0, 'cenário: a vitrine já estava quebrada');
    assert.deepEqual(um, [1, 2], 'o tiro do outro jogador não trincou e derrubou a vitrine nesta tela');
    assert.ok(fim.lugar > depoisDoTiro.lugar, 'o foguete do outro jogador estourou e não quebrou nada em volta');
    assert.equal(varreu, 1, `o foguete do outro varreu os lugares ${varreu} vez(es)`);
    assert.equal(fim.paredes, c.paredes, 'a lista de paredes mudou');
  });

  /* O CACO DE GARRAFA NA TELA DO CELULAR, A 3 m: era uma lasca marrom acinzentada (saturação mediana 0,17 na garrafa
     0x6b3d1a); vidro se lê pela cor que atravessa. Mede os pixels que os cacos mudam na tela (a mesma foto com e sem a
     malha deles), de dia, com a resolução fixa */
  it('o caco da garrafa marrom tem cor de vidro na tela do celular, a 3 m', async () => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, T = MP.THREE, Q = G.Quebra, q = window.__qb, P = MP.player;
      const ar = document.getElementById('setAutoRes'); if (ar) { ar.value = '0'; ar.onchange(); }
      G.Env.tod = 0.5; G.Env.weather = 'limpo';
      const L = q.lugar('bar'), o = L.objs.filter(b => b.tipo === 'garrafa' && b.estado === 0 && b.faixas[0].p.cor === 0x6b3d1a && q.ficar(b, 1.8))[0];
      if (!o) return { semGarrafa: 1 };
      q.ficar(o, 1.8); await q.ver(); G.mouse.aiming = true; q.tick(40);
      for (let i = 0; i < 3 && o.estado < 2; i++) { G.gun.mag = G.gun.magSize; G.gun.reloading = false; q.atirar(); await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))); q.tick(20); }
      q.tick(240); G.mouse.aiming = false;
      const m = Q.malha, a = m.instanceMatrix.array, c = new T.Vector3(); let n = 0;
      for (let s = 0; s < m.count; s++) { const b = s * 16; if (!(a[b] || a[b + 1] || a[b + 2]) || Math.hypot(a[b + 12] - o.cx, a[b + 14] - o.cz) > 1.5) continue; c.x += a[b + 12]; c.y += a[b + 13]; c.z += a[b + 14]; n++; }
      if (!n) return { estado: o.estado, semCacos: 1 };
      c.multiplyScalar(1 / n);
      let x = 0, z = 0, g = 0, achou = false;
      for (let t = 0; t < 72 && !achou; t++) {            // a 3 m (e 2,6 e 3,4), no chão da sala ou com os cacos no balcão
        const an = t / 24 * Math.PI * 2, r = [3, 2.6, 3.4][Math.floor(t / 24)]; x = c.x + Math.cos(an) * r; z = c.z + Math.sin(an) * r; g = MP.groundAt(x, z, c.y + 1);
        const ol = new T.Vector3(x, g + 1.62, z), d = c.clone().sub(ol), len = d.length(); d.normalize();
        achou = g > c.y - 1.3 && g < c.y + 0.3 && MP.rayBlockedAt(ol, d, len) >= len - 0.1;
      }
      if (!achou) return { semVisada: 1 };
      P.pos.set(x, g, z); window.__qb.alvo = null;
      const cam = MP.camera, filhos = cam.children.map(f => [f, f.visible]); filhos.forEach(([f]) => { f.visible = false; });
      const quadro = () => { cam.position.set(x, g + 1.62, z); cam.lookAt(c); cam.updateMatrixWorld(true); MP.scene.updateMatrixWorld(true); MP.composer.render(); };
      for (let t = 0; t < 2; t++) { window.QA.tick(1, 0); quadro(); }
      const gl = MP.renderer.getContext(), ler = () => { quadro(); const w = gl.drawingBufferWidth, hh = gl.drawingBufferHeight, b = new Uint8Array(w * hh * 4); gl.readPixels(0, 0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
      const A = ler(); m.visible = false; const B = ler(); m.visible = true; ler();
      filhos.forEach(([f, v]) => { f.visible = v; });
      const sat = [];
      for (let t = 0; t < A.length; t += 4) if (Math.max(Math.abs(A[t] - B[t]), Math.abs(A[t + 1] - B[t + 1]), Math.abs(A[t + 2] - B[t + 2])) >= 24) { const mx = Math.max(A[t], A[t + 1], A[t + 2]); sat.push(mx ? (mx - Math.min(A[t], A[t + 1], A[t + 2])) / mx : 0); }
      sat.sort((p, k) => p - k);
      return { n, px: sat.length, satMed: sat.length ? +sat[sat.length >> 1].toFixed(2) : 0 };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.px > 80, `cenário: ${JSON.stringify(r)}`);
    assert.ok(r.satMed >= 0.65, `o caco da garrafa marrom saiu lasca acinzentada na tela: saturação mediana ${r.satMed} em ${r.px} pixels`);
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
