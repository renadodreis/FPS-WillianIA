/* ================================================================
   ABASTECER AO VOLANTE e os CARROS DA ESTRADA (js/veiculo-vida.js TANQUE, js/posto.js,
   js/paradas.js `vaga`, server.js `abastecer`).
     - parado ao lado da bomba 2,5 s o carro sai inteiro e com o motor mais forte; andando,
       longe da bomba ou apanhando, não;
     - online quem devolve a vida é o SERVIDOR, e ele recusa quem não está lá, quem acabou
       de chegar e quem não é o motorista, e RESPONDE a quem pediu (a tela diz o que ele disse);
     - toda parada com vaga tem carro nela, no fim da frota, com o corpo livre, e os três
       modelos passam por dentro do lava-rápido.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { io } = require('socket.io-client');

const SEED = 424242, sleep = ms => new Promise(r => setTimeout(r, ms));
let VV, T, W, D, Posto, frota, bombas;
before(async () => {
  const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const { createTerrain } = await import('../js/terrain.js'), P = await import('../js/paredes.js');
  VV = await import('../js/veiculo-vida.js'); D = await import('../js/paradas.js'); Posto = await import('../js/posto.js');
  const antes = Math.random; Math.random = P.mulberry32(SEED);   // o relevo do servidor, não um qualquer
  try { T = createTerrain({ lerp, clamp }); T.buildHeightGrid(1100, 220); } finally { Math.random = antes; }
  W = P.construirMundoSolido({ worldSeed: SEED, heightAt: T.heightAt, slopeAt: T.slopeAt, WATER_LEVEL: T.WATER_LEVEL, CITY: T.CITY });
  frota = VV.frotaDoPlano(W.plano, T.heightAt); bombas = VV.bombasDaPista(T.heightAt);
});

describe('Carros da estrada', () => {
  it('posto, lanchonete, oficina e celeiro têm carro, depois dos de sempre', () => {
    const antes = 4 + W.plano.bases.length, novos = frota.slice(antes, -1);
    assert.deepEqual(frota.map(v => v.id), [...frota.keys()].map(i => (i === frota.length - 1 ? 'heli' : i)));
    assert.deepEqual(novos.map(v => v.tipo).sort(), ['buggy', 'caminhao', 'esportivo', 'esportivo']);
    const lugares = D.paradasDe(T.estrada, T.heightAt).lugares;
    const donos = novos.map(v => lugares.reduce((m, l) => (Math.hypot(l.x - v.x, l.z - v.z) < Math.hypot(m.x - v.x, m.z - v.z) ? l : m)).tipo);
    assert.deepEqual(donos.sort(), ['celeiro', 'lanchonete', 'oficina', 'posto']);
  });
  it('nenhum deles nasce dentro de parede, móvel ou sucata, e a frente está livre para um dos lados', () => {
    const batem = (v, dx) => {
      const [hx, hz] = v.tipo === 'caminhao' ? [3.2, 1.3] : [2.1, 1], c = Math.cos(v.ry), s = Math.sin(v.ry), chao = v.y - VV.TIPOS[v.tipo].acimaDoChao, achou = [];
      for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) {
        const lx = dx + hx * i / 4, lz = hz * j / 2, x = v.x + lx * c + lz * s, z = v.z - lx * s + lz * c;
        for (const p of W.paredes) if (!p.noCollide && x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1 && p.y1 > chao + 0.25 && p.y0 < chao + 1.6) achou.push([x.toFixed(1), z.toFixed(1)]);
      }
      return achou;
    };
    for (const v of frota.slice(4 + W.plano.bases.length, -1)) {
      assert.deepEqual(batem(v, 0), [], `${v.tipo} em ${v.x.toFixed(1)}, ${v.z.toFixed(1)}`);
      assert.ok([3, 6].every(d => !batem(v, d).length) || [-3, -6].every(d => !batem(v, d).length), `${v.tipo} preso na vaga`);
    }
  });
  it('os três modelos cabem no lava-rápido', () => {
    const l = D.paradasDe(T.estrada, T.heightAt).lugares.find(q => q.tipo === 'posto');   // frente S: local = mundo
    for (let z = -D.LAVA.FUNDO - 2; z <= D.LAVA.FUNDO + 2; z += 0.25) for (const x of [-1.3, 0, 1.3])
      for (const p of W.paredes) assert.ok(!(l.lava.x + x > p.x0 && l.lava.x + x < p.x1 && l.lava.z + z > p.z0 && l.lava.z + z < p.z1 && p.y1 > l.y + 0.2 && p.y0 < l.y + 3.2), `entalado em ${x}, ${z}`);
  });
});

describe('Abastecer ao volante, no cliente', () => {
  const monta = (solo, pos) => {
    const v = { group: { position: { ...pos } }, cfg: { name: 'BUGGY' } }, it = { id: 0, ref: v, tipo: 'buggy', inteiro: true, vida: 300, vidaMax: 900, pose: pos };
    const pedidos = [], c = { v, it, pedidos, respostas: [], kmh: 0, tela: '' };
    const lugar = D.paradasDe(T.estrada, T.heightAt).lugares.find(q => q.tipo === 'posto');
    c.posto = Posto.criarPosto({ lugar, worldSeed: SEED, state: { driving: true }, solo: () => solo, Car: { vehicles: [v], atual: v, speedKmh: () => c.kmh }, avisar: m => { c.tela = m; }, calar: m => { if (c.tela === m) c.tela = ''; },
      Veiculos: { itens: [it], aplicarVida(id, vida) { it.vida = vida; }, rede: { abastecer: (i, responder) => { pedidos.push(i.id); c.respostas.push(responder); } } } });
    c.passa = s => { for (let t = 0; t < s; t += 1 / 60) c.posto.update(1 / 60); };
    return c;
  };
  const ao = () => ({ x: bombas[0].x - 2.2, y: bombas[0].y + 0.9, z: bombas[0].z + 1 });
  it('enche em 2,5 s, uma vez por parada, e dá força ao motor', () => {
    const c = monta(true, ao());
    c.passa(2); assert.equal(c.it.vida, 300, 'encheu cedo');
    c.passa(1); assert.equal(c.it.vida, 900); assert.equal(c.v.turbo, VV.TANQUE.DURA_S);
    c.it.vida = 500; c.passa(5); assert.equal(c.it.vida, 500, 'virou escudo: encheu de novo sem sair');
  });
  it('saiu antes de encher: "fique parado" sai da tela na hora; cheio, o aviso de cheio fica', () => {
    const c = monta(true, ao()); c.passa(1); assert.match(c.tela, /fique parado/);
    c.kmh = 12; c.passa(0.05); assert.equal(c.tela, '');
    c.kmh = 0; c.passa(3); assert.match(c.tela, /cheio/i); c.kmh = 12; c.passa(0.05); assert.match(c.tela, /cheio/i);
  });
  it('andando, longe da bomba ou apanhando não enche', () => {
    const a = monta(true, ao()); a.kmh = 12; a.passa(5); assert.equal(a.it.vida, 300);
    const b = monta(true, { ...ao(), x: bombas[0].x - 9 }); b.passa(5); assert.equal(b.it.vida, 300);
    const c = monta(true, ao()); for (let i = 0; i < 5; i++) { c.passa(1); c.it.vida -= 10; } assert.equal(c.it.vida, 250);
  });
  /* ARRASTANDO DEVAGAR pela bomba, abaixo dos PARADO_MS, o cliente contava 2,5 s, dizia "Tanque cheio" e pedia; o
     servidor conta o tempo DENTRO de FOLGA_M e recusava calado (medido na partida online: a vida ficou onde estava).
     O cliente conta como o servidor: andou mais que FOLGA_M de onde começou, começa de novo */
  it('arrastando devagar pela bomba não enche nem diz que encheu; parado, enche', () => {
    for (const solo of [false, true]) {
      const c = monta(solo, { ...ao(), x: bombas[0].x - 3.4 }), p = c.v.group.position; c.kmh = 0.6 * 3.6;
      for (let t = 0; t < 4; t += 1 / 60) { p.x += 0.6 / 60; c.posto.update(1 / 60); }
      assert.deepEqual([c.pedidos, c.it.vida], [[], 300], `${solo ? 'solo' : 'online'}: encheu andando 2,4 m`); assert.doesNotMatch(c.tela, /cheio/i);
      c.kmh = 0; c.passa(3);
      assert.ok(solo ? c.it.vida === 900 : c.pedidos.length === 1, `${solo ? 'solo' : 'online'}: parado não encheu`);
    }
  });
  it('online só pede: a vida é do servidor', () => {
    const c = monta(false, ao()); c.passa(4);
    assert.deepEqual(c.pedidos, [0]); assert.equal(c.it.vida, 300);
  });
  /* RECUSADO CALADO, o cliente dizia "Tanque cheio: motor mais forte" e ligava a força do motor, e a vida não voltava
     (medido na partida online: a rede voltando de uma queda manda o pedido antes da pose, e o servidor recusa).
     Agora o servidor responde a quem pediu, e a tela diz o que ele disse */
  it('online, "cheio" e a força do motor só com o sim do servidor; "espera" pede de novo, o resto diz por que não encheu', () => {
    const c = monta(false, ao());
    c.passa(3);
    assert.deepEqual(c.pedidos, [0]); assert.match(c.tela, /fique parado/); assert.equal(c.v.turbo, undefined, 'motor forte antes da resposta');
    c.respostas[0]({ ok: false, motivo: 'espera' });
    assert.match(c.tela, /fique parado/); assert.equal(c.v.turbo, undefined);
    c.passa(0.4); assert.equal(c.pedidos.length, 1, 'pediu de novo antes da hora');
    c.passa(0.2); assert.equal(c.pedidos.length, 2, 'não pediu de novo');
    c.respostas[1]({ ok: true });
    assert.match(c.tela, /Tanque cheio/); assert.equal(c.v.turbo, VV.TANQUE.DURA_S);
    c.passa(5); assert.equal(c.pedidos.length, 2, 'pediu de novo depois de cheio');
    for (const [r, tela] of [[{ ok: false, motivo: 'longe' }, /Encoste na bomba/], [{ ok: false }, /não atendeu/]]) {
      const d = monta(false, ao()); d.passa(3); d.respostas[0](r);
      assert.match(d.tela, tela); assert.doesNotMatch(d.tela, /cheio/i); assert.equal(d.v.turbo, undefined, `${JSON.stringify(r)}: motor forte`);
      d.passa(5); assert.equal(d.pedidos.length, 1, `${JSON.stringify(r)}: insistiu`);
    }
    const e = monta(false, ao()); e.passa(3); e.respostas[0]({ ok: false, motivo: 'semResposta' });
    e.passa(0.1); assert.match(e.tela, /Sem resposta/); e.passa(1.9); assert.equal(e.pedidos.length, 1); e.passa(1); assert.equal(e.pedidos.length, 2, 'sem resposta, não pediu de novo');
    const f = monta(false, ao()); f.passa(3.5); f.respostas[0]({ ok: false, motivo: 'semResposta' }); f.passa(0.1); f.kmh = 12; f.passa(0.05); assert.equal(f.tela, '', 'foi embora e o "fique parado" ficou na tela');
  });
  /* A BOMBA ESTOURADA não abastece: o servidor recusa com o motivo (server.js `abastecer`), e parado ao lado da que a
     tela já sabe estourada o carro nem pede; nos dois casos a tela diz por quê, uma vez por parada */
  it('estourada: o motivo do servidor vai para a tela; parado na que já estourou, não pede e diz', () => {
    const c = monta(false, ao()); c.passa(3); c.respostas[0]({ ok: false, motivo: 'estourada' });
    assert.match(c.tela, /estourada/i); assert.doesNotMatch(c.tela, /cheio/i); assert.equal(c.v.turbo, undefined);
    for (const solo of [false, true]) {
      const d = monta(solo, ao());
      for (const b of d.posto.bombas.slice(0, 2)) b.estourou = true;   // a 1 também alcança quem para ali (3,1 m)
      d.passa(4);
      assert.deepEqual([d.pedidos, d.it.vida], [[], 300], `${solo ? 'solo' : 'online'}: a estourada encheu (ou pediu)`);
      assert.match(d.tela, /estourada/i, `${solo ? 'solo' : 'online'}: a tela não disse`);
      d.tela = ''; d.passa(2); assert.equal(d.tela, '', 'repetiu o aviso parado no mesmo lugar');
    }
  });
});

describe('Abastecer ao volante, no servidor', () => {
  /* a garagem da oficina (js/oficina.js) é o mesmo pedido: o carro da vaga dela, pelo pátio e pela porta */
  const oficina = () => D.paradasDe(T.estrada, T.heightAt).lugares.find(q => q.tipo === 'oficina');
  it('devolve a vida ao motorista parado na bomba, e a mais ninguém', t => noServidor(t, bombas[0], c => [[bombas[3].x + 2.6, c.y, bombas[3].z]], 0));
  it('e ao parado dentro da garagem da oficina, mas não no pátio; ali o carro também troca de cor, e quem entra no meio da partida já a recebe', t => { const b = oficina().box; return noServidor(t, b, c => [[b.x - 13, c.y, b.z], [b.x, c.y, b.z]], 1); });
  async function noServidor(t, perto, rota, demaos) {
    const rank = path.join(os.tmpdir(), `fps-abastecer-${process.pid}-${Math.round(perto.x)}.json`);
    const proc = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { stdio: ['ignore', 'pipe', 'inherit'],
      env: { ...process.env, PORT: '0', HOST_CODE: 'QA123', COUNTDOWN_S: '1', NEXT_IN_S: '60', GAS_DEFAULT: 'classica', WORLD_SEED: String(SEED), RANK_FILE: rank } });
    t.after(() => proc.kill());
    const porta = await new Promise((ok, no) => { let l = ''; proc.stdout.on('data', d => { l += d; const m = /localhost:(\d+)/.exec(l); if (m) ok(+m[1]); }); proc.on('exit', () => no(new Error('servidor caiu'))); });
    const liga = () => new Promise(ok => { const s = io(`http://localhost:${porta}`, { transports: ['websocket'], reconnection: false }); s.once('init', d => { s.inicio = d; ok(s); }); t.after(() => s.disconnect()); });
    const a = await liga(), b = await liga(), ack = (s, ev, d) => new Promise(ok => s.timeout(2000).emit(ev, d, (e, r) => ok(e ? 'sem resposta' : r)));
    for (const s of [a, b]) s.emit('hello', { nick: 'QA' });
    const plano = new Promise(ok => a.once('matchStart', ok));
    await ack(a, 'claimHost', { code: 'QA123' }); a.emit('requestStart');
    await plano; await sleep(200);
    const i = frota.findIndex(v => v.tipo === 'esportivo' && Math.hypot(v.x - perto.x, v.z - perto.z) < 40), carro = frota[i];
    assert.ok(i > 0, 'sem carro ali');
    const vidas = [], tintas = []; b.on('vehicleHp', d => { if (d.v === i) { vidas.push(d.vida); tintas.push(d.tinta || 0); } });
    await prova({ a, b, ack, i, carro, vidas, rota: rota(carro) });
    assert.equal(tintas.at(-1), demaos); assert.ok(tintas.slice(0, -1).every(q => q === 0), 'pintou antes da hora');
    const c = await liga(), dele = c.inicio.veiculos.find(q => q.v === i);
    assert.equal(dele.tinta, demaos, 'quem entrou no meio');
  }
  async function prova({ a, b, ack, i, carro, vidas, rota }) {
    const pes = { [a.id]: [carro.x + 2, carro.y, carro.z], [b.id]: [carro.x + 6, carro.y, carro.z + 6] };
    let dirigindo = -1, calado = false;
    const manda = s => s.emit('state', { pos: pes[s.id], rotY: 0, car: s === a ? dirigindo : -1, heldWeapon: 'FUZIL', t: Date.now() });
    // chega andando: a queda é por conta do caminho do jogo (nave -> chão), aqui em passos que o servidor aceita
    const laco = setInterval(() => { if (!calado) manda(a); manda(b); }, 50);
    /* o pedido, e o que o servidor responde a quem pediu (js/posto.js diz isso na tela) */
    const pede = async (s, resposta, msg) => { assert.deepEqual(await ack(s, 'abastecer', { v: i }), resposta, msg); await sleep(200); };
    try {
      await sleep(600);
      const r = await ack(a, 'enterCar', { idx: i });
      if (!r.ok) return assert.fail('não entrou no carro: ' + JSON.stringify(r));
      dirigindo = i;
      b.emit('vehicleHit', { v: i, dmg: 30, weapon: 'FUZIL', fromPos: null }); await sleep(300);
      assert.ok(vidas.length, 'o tiro não contou'); const ferido = vidas.at(-1);
      // no carro, mas na vaga: longe da bomba
      await sleep(2200); await pede(a, { ok: false, motivo: 'longe' }, 'longe da bomba');
      assert.equal(vidas.at(-1), ferido, 'consertou longe da bomba');
      // até lá, a 20 m/s
      for (const alvo of rota) {
        const de = [...pes[a.id]], n = Math.ceil(Math.hypot(alvo[0] - de[0], alvo[2] - de[2]));
        for (let k = 1; k <= n; k++) { pes[a.id] = de.map((v, e) => v + (alvo[e] - v) * k / n); await sleep(50); }
        if (alvo !== rota.at(-1)) { await sleep(2300); await pede(a, { ok: false, motivo: 'longe' }, 'no caminho'); assert.equal(vidas.at(-1), ferido, 'consertou no caminho'); }
      }
      await sleep(150); await pede(a, { ok: false, motivo: 'espera' }, 'quem acabou de chegar');
      assert.equal(vidas.at(-1), ferido, 'consertou quem acabou de chegar');
      await sleep(2100); await pede(b, { ok: false }, 'quem não dirige');
      assert.equal(vidas.at(-1), ferido, 'consertou a pedido de quem não dirige');
      // a rede do motorista parou (a pose dele não chega há mais de 1 s): ainda não
      calado = true; await sleep(1200); await pede(a, { ok: false, motivo: 'espera' }, 'sem pose há 1,2 s'); calado = false; await sleep(150);
      assert.equal(vidas.at(-1), ferido, 'consertou sem pose');
      await pede(a, { ok: true }, 'parado na bomba');
      assert.equal(vidas.at(-1), VV.TIPOS.esportivo.vida, 'não devolveu a vida');
    } finally { clearInterval(laco); }
  }
});
