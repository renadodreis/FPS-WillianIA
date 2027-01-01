/* ================================================================
   AO VOLANTE SEM REDE, NA TELA DE QUEM CAI — o navegador dirige e pilota pelo laço real, e a rede
   é um túnel TCP de verdade entre a página e o servidor (helpers/tunel.js).

   A queda involuntária guarda o personagem; o servidor deixa o veículo dele rolar até parar ou
   descer (js/veiculo-vida.js SEM_REDE), e a tela de quem caiu faz a mesma conta enquanto o `state`
   dele não sai (br-game.js `mudo`: js/car.js sem pedal, js/heli.js descendo). Antes a tela seguia
   dirigindo para onde ninguém a via, e na volta os outros viam o carro saltar 145–186 m (medido);
   agora a volta reencaixa no veículo que o servidor tem (`carRola` com `teu`).
   No MENU da partida a física não anda: o `state` de quem está num veículo continua saindo, e o
   servidor o deixa onde a tela o deixou (sem isso ele rolava 21 m e a volta do menu puxava).

   ÂNCORAS, nenhuma do código testado: a pose do veículo na tela (o grupo desenhado), o `init` que
   um socket novo recebe (o que o servidor tem), cada `playerUpdate` que o host por socket recebe
   (os outros) e a punição lida no objeto do servidor (helpers/espia-estado.js).
   Portas 4650 (página) e 4651 (servidor), deslocadas por QA_PORTAS.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io } = require('socket.io-client');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness.js');
const { abrirTunel } = require('./helpers/tunel.js');
const { instalarLevar } = require('./helpers/levar.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DESLOCA = +process.env.QA_PORTAS || 0, PP = 4650, PS = 4651, FORA_MS = 6000;

const doServidor = (id) => new Promise((ok, nao) => {
  const s = io(`http://localhost:${PS + DESLOCA}`, { transports: ['websocket'], reconnection: false, forceNew: true });
  const to = setTimeout(() => { s.close(); nao(new Error('sem init')); }, 4000);
  s.once('init', d => { clearTimeout(to); s.close(); ok(d.veiculos.find(v => String(v.v) === String(id))); });
});
const d2 = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);
const d3 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

describe('ao volante sem rede, na tela de quem cai', { skip: !CHROME && 'Chrome não encontrado', timeout: 420000 }, () => {
  let h, host, tunel, id, ler; const ups = [], usados = new Set();
  before(async () => {
    const arq = path.join(os.tmpdir(), `espia-volante-tela-${process.pid}.txt`); fs.writeFileSync(arq, '');
    ler = () => fs.readFileSync(arq, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
    tunel = await abrirTunel({ destino: PS + DESLOCA, porta: PP + DESLOCA });
    h = await bootGame({ port: PP, serverPort: PS, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300', FLY_TIME: '40', ESPIA_ESTADO: arq,
      NODE_OPTIONS: '--require ' + path.join(__dirname, 'helpers', 'espia-estado.js') } });
    host = await startBRMatch(h, { serverPort: PS + DESLOCA, flags: { cidade: false, golem: false, animais: false, ciclo: 'dia' } });
    id = await h.play(() => window.__MP.socket.id);
    host.on('playerUpdate', d => { if (d.id === id) ups.push({ em: Date.now(), pos: d.pos }); });
    await h.play(instalarLevar);
    await h.play(() => { window.__MP.player.invulnUntil = 1e12; });
  });
  after(async () => { if (host) host.close(); if (h) await h.close(); if (tunel) tunel.fecha(); });

  /* a pé até o lado de um veículo que ainda não foi usado, e para dentro */
  async function embarcar(tipo) {
    const alvo = await h.play((tipo, usados) => {
      const G = window.__game;
      if (tipo === 'heli') { const p = G.Heli.group.position; return { i: 'heli', x: p.x + 3, y: p.y, z: p.z + 3 }; }
      const vs = G.Car.vehicles, P = window.__MP.player.pos;
      const livres = vs.map((v, i) => ({ v, i })).filter(({ v, i }) => !usados.includes(i) && !v.destruido && v.cfg && /ESPORTIVO|SED|HATCH|PICAPE|BUGGY/i.test(v.cfg.name));
      livres.sort((a, b) => (b.v.cfg.name === 'ESPORTIVO GT') - (a.v.cfg.name === 'ESPORTIVO GT') || a.v.chassisBody.position.distanceTo(P) - b.v.chassisBody.position.distanceTo(P));
      const { v, i } = livres[0], p = v.chassisBody.position, lado = new window.__MP.THREE.Vector3(0, 0, -2.5).applyQuaternion(v.group.quaternion);
      return { i, x: p.x + lado.x, y: p.y, z: p.z + lado.z, nome: v.cfg.name };
    }, tipo, [...usados]);
    if (alvo.i !== 'heli') usados.add(alvo.i);
    await h.play(async (x, y, z) => { const G = window.__game; await window.__levar(x, G.groundAt(x, z, y + 1), z); }, alvo.x, alvo.y, alvo.z);
    const dentro = await h.play(tipo => new Promise(ok => { const G = window.__game; G.tryToggleCar(); requestAnimationFrame(() => requestAnimationFrame(() => ok(tipo === 'heli' ? G.state.flying : G.state.driving))); }), tipo);
    assert.ok(dentro, `cenário: não entrou em ${alvo.nome || alvo.i}`);
    return alvo;
  }
  const vivo = tipo => h.play(tipo => {
    const G = window.__game, g = tipo === 'heli' ? G.Heli.group.position : G.Car.group.position;
    return { p: [g.x, g.y, g.z], v: tipo === 'heli' ? G.Heli.vel.length() : G.Car.atual.chassisBody.velocity.length(), dentro: tipo === 'heli' ? G.state.flying : G.state.driving };
  }, tipo);
  const teclas = (on) => h.play(on => { const k = window.__game.keys; for (const c of on.split(',')) if (c) k[c] = true; if (!on) { k.KeyW = false; k.Space = false; } }, on);
  async function acelerar(tipo) {
    if (tipo === 'heli') {
      const y0 = (await vivo(tipo)).p[1];
      await teclas('Space');
      for (let k = 0; k < 100 && (await vivo(tipo)).p[1] - y0 < 18; k++) await sleep(100);
      await teclas(''); await teclas('KeyW');
      for (let k = 0; k < 80; k++) { await sleep(100); if ((await vivo(tipo)).v > 20) return; }
      assert.fail(`cenário: o helicóptero não passou de 20 m/s (${(await vivo(tipo)).v.toFixed(1)})`);
    }
    await teclas('KeyW');
    for (let k = 0; k < 80; k++) { await sleep(100); if ((await vivo(tipo)).v > 15) return; }
    assert.fail(`cenário: o carro não passou de 15 m/s (${(await vivo(tipo)).v.toFixed(1)})`);
  }
  const punicao = desde => { const L = ler().filter(x => x.q === 'strikes' && x.id === id), base = (L.filter(x => x.em < desde).at(-1) || { n: 0 }).n; return L.filter(x => x.em >= desde).map(x => x.n - base).filter(n => n > 0); };

  /* a rede cai (`modo` do túnel) com o veículo andando; volta; devolve o que a tela, o servidor e os outros viram */
  async function queda(tipo, modo) {
    const alvo = await embarcar(tipo); await acelerar(tipo);
    const a0 = await vivo(tipo), t0 = Date.now();
    if (modo === 'menu') await h.play(() => window.__MP.setPaused(true));
    else if (modo === 'trava') await h.play(() => { const f = performance.now() + 800; while (performance.now() < f); });   // a página parada: quadro e `state` juntos
    else tunel[modo]();
    const amostras = [];
    while (modo !== 'trava' && Date.now() - t0 < FORA_MS) { await sleep(1000); amostras.push({ tela: await vivo(tipo), sv: (await doServidor(alvo.i)).pos }); }
    if (modo === 'trava') for (let k = 0; k < 20; k++) { await sleep(50); const q = await vivo(tipo); amostras.push({ tela: q, sv: (await doServidor(alvo.i)).pos }); if (k > 6 && amostras.at(-1).tela.v > 0) break; }
    const seguiu = (await vivo(tipo)).v;
    await teclas('');
    const antes = await vivo(tipo), nAntes = ups.length;
    if (modo === 'menu') await h.play(() => window.__MP.setPaused(false)); else tunel.volta();
    await h.page.waitForFunction('window.__MP.socket.connected && !window.__BR_debug.S.semRede', { timeout: 30000, polling: 50 });
    for (let k = 0; k < 60 && ups.length < nAntes + 40; k++) await sleep(100);   // o que os outros recebem na volta
    const depois = await vivo(tipo), sv = (await doServidor(alvo.i)).pos;
    const volta = ups.slice(Math.max(1, nAntes - 1)), saltos = volta.map((u, i) => (i ? d3(u.pos, volta[i - 1].pos) : 0));
    const r = { a0, amostras, antes, depois, sv, seguiu, updates: volta.length, maiorPasso: Math.max(0, ...saltos), punicao: punicao(t0),
      puxou: d2(depois.p, antes.p), servidorDaTela: d3(sv, depois.p) };
    // sai do veículo para o caso seguinte
    await h.play(() => new Promise(ok => { window.__game.tryToggleCar(); requestAnimationFrame(() => requestAnimationFrame(ok)); }));
    await sleep(600);
    return r;
  }
  const diz = r => `a ${r.a0.v.toFixed(1)} m/s; na tela ${r.amostras.map(a => d2(a.tela.p, r.a0.p).toFixed(1)).join(' → ')} m, no servidor ${r.amostras.map(a => d2(a.sv, r.a0.p).toFixed(1)).join(' → ')} m` +
    ` (y ${r.amostras.map(a => a.tela.p[1].toFixed(1) + '/' + a.sv[1].toFixed(1)).join(' ')}); a volta puxou a tela ${r.puxou.toFixed(2)} m; servidor a ${r.servidorDaTela.toFixed(2)} m dela;` +
    ` depois segue a ${r.seguiu.toFixed(1)} m/s; os outros: ${r.updates} updates, maior passo ${r.maiorPasso.toFixed(2)} m; punição ${JSON.stringify(r.punicao)}`;

  it('o carro com a conexão fechada: a tela rola até parar como o servidor, e a volta não puxa nem salta', async t => {
    const r = await queda('carro', 'corta'); t.diagnostic(diz(r));
    assert.ok(r.depois.dentro, 'a volta tirou o jogador do carro');
    assert.ok(r.puxou <= 6, `a volta puxou a tela ${r.puxou.toFixed(2)} m (ela seguiu dirigindo sem rede?)`);
    assert.ok(r.servidorDaTela < 1, `depois da volta o servidor tem o carro a ${r.servidorDaTela.toFixed(2)} m da tela`);
    assert.ok(r.updates > 20 && r.maiorPasso <= 2, `os outros viram o carro saltar ${r.maiorPasso.toFixed(2)} m (${r.updates} updates)`);
    assert.deepEqual(r.punicao, [], 'a queda custou punição do anti-teleporte');
  });

  it('o carro com a rede muda (ninguém fecha): os outros não veem salto, e ninguém é punido', async t => {
    const r = await queda('carro', 'cala'); t.diagnostic(diz(r));
    assert.ok(r.depois.dentro, 'a volta tirou o jogador do carro');
    assert.ok(r.servidorDaTela < 1, `depois da volta o servidor tem o carro a ${r.servidorDaTela.toFixed(2)} m da tela`);
    assert.ok(r.updates > 20 && r.maiorPasso <= 2, `os outros viram o carro saltar ${r.maiorPasso.toFixed(2)} m (${r.updates} updates)`);
    assert.deepEqual(r.punicao, [], 'a queda custou punição do anti-teleporte');
  });

  it('no menu da partida, dirigindo: o servidor deixa o carro onde a tela o deixou', async t => {
    const r = await queda('carro', 'menu'); t.diagnostic(diz(r));
    for (const a of r.amostras) assert.ok(d3(a.sv, a.tela.p) < 1.5, `com o menu aberto o servidor tem o carro a ${d3(a.sv, a.tela.p).toFixed(2)} m da tela`);
    assert.ok(r.updates > 20 && r.maiorPasso <= 2, `os outros viram o carro saltar ${r.maiorPasso.toFixed(2)} m (${r.updates} updates)`);
    assert.deepEqual(r.punicao, [], 'o menu custou punição do anti-teleporte');
  });

  /* A PÁGINA TRAVA 0,8 s (o quadro e o `state` param juntos), com a conexão viva: é engasgo, não queda. Com o meio segundo de
     quem caiu, o servidor rolava o carro e a tela dele pulava ~10 m para a frente num quadro (medido) */
  it('a página trava 0,8 s ao volante: o carro segue de onde estava, os outros não veem salto, e ninguém é punido', async t => {
    const r = await queda('carro', 'trava'); t.diagnostic(diz(r));
    const pulo = d2(r.amostras[0].tela.p, r.a0.p); assert.ok(pulo < 5, `a tela pulou ${pulo.toFixed(1)} m depois da travada`);
    assert.ok(r.seguiu > 8, `depois da travada o carro parou: ${r.seguiu.toFixed(1)} m/s (o reencaixe zerou a velocidade?)`);
    assert.ok(r.updates > 20 && r.maiorPasso <= 2, `os outros viram o carro saltar ${r.maiorPasso.toFixed(2)} m (${r.updates} updates)`);
    assert.deepEqual(r.punicao, [], 'a travada custou punição do anti-teleporte');
  });

  it('o helicóptero no ar com a conexão fechada: a tela desce como o servidor, e a volta não puxa nem salta', async t => {
    const r = await queda('heli', 'corta'); t.diagnostic(diz(r));
    const ultima = r.amostras.at(-1);
    assert.ok(r.a0.p[1] - ultima.tela.p[1] > 15, `a tela ficou no ar: ${r.amostras.map(a => a.tela.p[1].toFixed(1))}`);
    assert.ok(Math.abs(ultima.tela.p[1] - ultima.sv[1]) < 1.5, `a tela a ${ultima.tela.p[1].toFixed(1)} e o servidor a ${ultima.sv[1].toFixed(1)}`);
    assert.ok(r.puxou <= 2, `a volta puxou a tela ${r.puxou.toFixed(2)} m`);
    assert.ok(r.servidorDaTela < 1.5, `depois da volta o servidor tem o helicóptero a ${r.servidorDaTela.toFixed(2)} m da tela`);
    assert.ok(r.updates > 20 && r.maiorPasso <= 2, `os outros viram o helicóptero saltar ${r.maiorPasso.toFixed(2)} m (${r.updates} updates)`);
    assert.deepEqual(r.punicao, [], 'a queda custou punição do anti-teleporte');
  });
});
