/* ================================================================
   A OFICINA QUE FUNCIONA (js/oficina.js, a garagem de js/paradas.js, BOX e servicosDaPista
   de js/veiculo-vida.js).
     - a garagem está livre para os três modelos, do pátio até o fundo;
     - parado nela 3 s o carro sai inteiro e de outra cor; andando, fora dela ou apanhando, não;
     - procurado que ninguém está vendo sai limpo; com um robô na cola, não;
     - online só pede: quem conserta e conta as demãos é o servidor (test/posto-abastecer), e
       todos chegam à mesma cor, também quem entra no meio da partida;
     - no jogo, dirigindo pela porta, a lataria muda na tela e volta no JOGAR DE NOVO.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame } = require('./helpers/harness');

const SEED = 424242;
let VV, T, W, Of, Pr, lugar;
before(async () => {
  const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const { createTerrain } = await import('../js/terrain.js'), P = await import('../js/paredes.js'), D = await import('../js/paradas.js');
  VV = await import('../js/veiculo-vida.js'); Of = await import('../js/oficina.js'); Pr = await import('../js/procurado.js');
  const antes = Math.random; Math.random = P.mulberry32(SEED);
  try { T = createTerrain({ lerp, clamp }); T.buildHeightGrid(1100, 220); } finally { Math.random = antes; }
  W = P.construirMundoSolido({ worldSeed: SEED, heightAt: T.heightAt, slopeAt: T.slopeAt, WATER_LEVEL: T.WATER_LEVEL, CITY: T.CITY });
  lugar = D.paradasDe(T.estrada, T.heightAt).lugares.find(q => q.tipo === 'oficina');   // frente O: a porta olha para -x
});

describe('A garagem', () => {
  it('está livre para o caminhão, do pátio até o fundo, e o carro da vaga não fecha a porta', () => {
    const frota = VV.frotaDoPlano(W.plano, T.heightAt), bate = [];
    for (let x = -14; x <= 2.9; x += 0.2) for (const z of [-1.3, -0.65, 0, 0.65, 1.3])
      for (const p of W.paredes) if (!p.noCollide && lugar.box.x + x > p.x0 && lugar.box.x + x < p.x1 && lugar.box.z + z > p.z0 && lugar.box.z + z < p.z1 && p.y1 > lugar.y + 0.25 && p.y0 < lugar.y + 2.9) bate.push([x.toFixed(1), z]);
    assert.deepEqual(bate, []);
    for (const v of frota) assert.ok(Math.abs(v.z - lugar.box.z) > 3 || Math.abs(v.x - lugar.box.x) > 25, `${v.tipo} diante da porta`);
  });
  it('é o serviço da garagem que o servidor conhece: dentro sim, no pátio não', () => {
    const s = VV.servicosDaPista(T.heightAt), em = (dx, tipo) => !!VV.bombaAoLado(s, { x: lugar.box.x + dx, y: lugar.y + 0.9, z: lugar.box.z }, tipo);
    assert.equal(s.length, VV.bombasDaPista(T.heightAt).length + 1);
    for (const tipo of ['buggy', 'esportivo', 'caminhao']) { assert.ok(em(0, tipo) && em(-VV.BOX.FUNDO, tipo), tipo); assert.ok(!em(-8, tipo), `${tipo} no pátio`); }
    assert.ok(Math.hypot(VV.BOX.MEIA, VV.BOX.FUNDO) < VV.TANQUE.ALCANCE_M, 'o cliente oferece onde o servidor recusa');
  });
});

describe('O serviço', () => {
  const monta = ({ solo = true, dx = 0, cfg = { name: 'GT', half: [1.9, 0.3, 0.9], bodyTint: 0xe0a21a } } = {}) => {
    const v = { group: { position: { x: lugar.box.x + dx, y: lugar.y + 0.9, z: lugar.box.z } }, cfg }, it = { id: 3, ref: v, inteiro: true, vida: 200, vidaMax: 900 };
    const c = { v, it, kmh: 0, cores: [], pedidos: [], respostas: [], disse: [], proc: Pr.criarProcurado({}) };
    c.of = Of.criarOficina({ lugar, state: { driving: true }, solo: () => solo, vetor: () => ({}), quemProcura: () => c.proc, avisar: m => { c.tela = m; c.disse.push(m); }, calar: m => { if (c.tela === m) c.tela = ''; }, banner: m => c.disse.push(m.titulo),
      Car: { atual: v, speedKmh: () => c.kmh, pintar: (_, cor) => c.cores.push(cor) }, Veiculos: { itens: [it], aplicarVida(id, vida) { it.vida = vida; }, rede: { abastecer: (i, responder) => { c.pedidos.push(i.id); c.respostas.push(responder); } } } });
    c.passa = s => { for (let t = 0; t < s; t += 1 / 60) { c.proc.update(1 / 60); c.of.update(1 / 60); } };
    return c;
  };
  it('três segundos parado: inteiro e de outra cor, uma vez por entrada; saiu e voltou, outra cor', () => {
    const c = monta(); c.passa(2.5); assert.equal(c.it.vida, 200, 'cedo');
    c.passa(1); assert.equal(c.it.vida, 900); assert.equal(c.cores.length, 1); assert.notEqual(c.cores[0], 0xe0a21a);
    c.it.vida = 300; c.passa(8); assert.equal(c.it.vida, 300, 'virou escudo'); assert.equal(c.cores.length, 1);
    c.v.group.position.x -= 9; c.passa(1); c.v.group.position.x += 9; c.passa(4);
    assert.equal(c.cores.length, 2); assert.notEqual(c.cores[1], c.cores[0]);
  });
  it('andou ou saiu antes de pintar: "fique parado" sai da tela na hora', () => {
    for (const sai of [c => { c.kmh = 12; }, c => { c.v.group.position.x -= 9; }]) {
      const c = monta(); c.passa(1); assert.match(c.tela, /fique parado/); sai(c); c.passa(0.05); assert.equal(c.tela, '');
    }
  });
  it('andando, no pátio ou apanhando, nada', () => {
    const a = monta(); a.kmh = 12; a.passa(6); const b = monta({ dx: -6 }); b.passa(6);
    const d = monta(); for (let i = 0; i < 6; i++) { d.passa(1); d.it.vida -= 5; }
    assert.deepEqual([a, b, d].map(c => c.cores.length), [0, 0, 0]); assert.equal(d.it.vida, 170);
  });
  it('procurado: ninguém vendo, sai limpo, mesmo com a patrulha chegando; visto agora, continua', () => {
    const a = monta(); a.proc.abateu('civil', { x: 0, y: 0, z: 0 }); a.passa(2.5); a.proc.chegou(); a.passa(1);
    assert.equal(a.proc.nivel, 0); assert.equal(a.proc.estado.motivo, 'pintura'); assert.ok(a.disse.includes('PINTURA NOVA'));
    const b = monta(); b.proc.abateu('civil', { x: 0, y: 0, z: 0 }); b.passa(2.5); b.proc.visto({ x: 0, y: 0, z: 0 }); b.passa(1);
    assert.equal(b.proc.nivel, 1, 'pintou na cara da patrulha e escapou'); assert.equal(b.cores.length, 1); assert.match(b.disse.at(-1), /despiste/);
  });
  /* o mesmo do posto: o servidor conta o tempo parado dentro de FOLGA_M, e o carro que entra devagar pela garagem
     ouvia "Carro consertado e pintado" sem conserto nem tinta */
  it('entrando devagar pela garagem não pinta nem diz que pintou; parado, pinta', () => {
    for (const solo of [false, true]) {
      const c = monta({ solo, dx: -VV.BOX.FUNDO + 0.3 }), p = c.v.group.position; c.kmh = 0.6 * 3.6;
      for (let t = 0; t < 4.5; t += 1 / 60) { p.x += 0.6 / 60; c.proc.update(1 / 60); c.of.update(1 / 60); }
      assert.deepEqual([c.pedidos, c.cores, c.it.vida], [[], [], 200], `${solo ? 'solo' : 'online'}: pintou andando 2,7 m`);
      assert.ok(!c.disse.some(m => /consertado/.test(m)), `${solo ? 'solo' : 'online'}: disse que consertou`);
      c.kmh = 0; c.passa(3.5);
      assert.ok(solo ? c.cores.length === 1 : c.pedidos.length === 1, `${solo ? 'solo' : 'online'}: parado não pintou`);
    }
  });
  it('online só pede, uma vez por entrada, também com o carro inteiro: pintar é motivo para vir', () => {
    for (const vida of [200, 900]) { const c = monta({ solo: false }); c.it.vida = vida; c.passa(8); assert.deepEqual(c.pedidos, [3]); assert.equal(c.it.vida, vida); assert.deepEqual(c.cores, []); }
  });
  /* o mesmo do posto (test/posto-abastecer): recusado calado, a tela dizia "Carro consertado e pintado" e a vida não
     voltava (medido na partida online, com a rede voltando de uma queda). O servidor responde a quem pediu */
  it('online, "consertado" só com o sim do servidor; "espera" pede de novo, o resto diz por que não consertou', () => {
    const c = monta({ solo: false });
    c.passa(3.5);
    assert.deepEqual(c.pedidos, [3]); assert.ok(!c.disse.some(m => /consertado/.test(m)), 'disse que consertou antes da resposta'); assert.match(c.tela, /fique parado/);
    c.respostas[0]({ ok: false, motivo: 'espera' });
    assert.match(c.tela, /fique parado/); c.passa(0.4); assert.equal(c.pedidos.length, 1, 'pediu de novo antes da hora');
    c.passa(0.2); assert.equal(c.pedidos.length, 2, 'não pediu de novo');
    c.respostas[1]({ ok: true }); assert.match(c.tela, /consertado/);
    c.passa(5); assert.equal(c.pedidos.length, 2, 'pediu de novo depois de consertado');
    for (const [r, tela] of [[{ ok: false, motivo: 'longe' }, /fundo da garagem/], [{ ok: false }, /não atendeu/]]) {
      const d = monta({ solo: false }); d.passa(3.5); d.respostas[0](r);
      assert.match(d.tela, tela); assert.ok(!d.disse.some(m => /consertado/.test(m)), `${JSON.stringify(r)}: disse que consertou`);
      d.passa(5); assert.equal(d.pedidos.length, 1, `${JSON.stringify(r)}: insistiu`);
    }
    const e = monta({ solo: false }); e.passa(3.5); e.respostas[0]({ ok: false, motivo: 'semResposta' });
    e.passa(0.1); assert.match(e.tela, /Sem resposta/); e.passa(2.4); assert.equal(e.pedidos.length, 1); e.passa(1); assert.equal(e.pedidos.length, 2, 'sem resposta, não pediu de novo');
    const f = monta({ solo: false }); f.passa(3.5); f.respostas[0]({ ok: false, motivo: 'semResposta' }); f.passa(0.1); f.kmh = 12; f.passa(0.05); assert.equal(f.tela, '', 'foi embora e o "fique parado" ficou na tela');
  });
  it('a cor pela conta do servidor é a mesma de quem pinta uma vez depois da outra', () => {
    for (const f of [0xe0a21a, 0x2a6de8, undefined]) {
      const l = f === undefined ? Of.TINTAS.textura : Of.TINTAS.lataria; let cor = f;
      assert.equal(Of.tintaDe(f, 0), null);
      for (let n = 1; n < 20; n++) assert.equal(Of.tintaDe(f, n), cor = Of.proximaTinta(l, cor), `${f} ${n}`);
    }
  });
});

describe('No jogo', () => {
  let h;
  before(async () => { h = await bootGame({ port: 29891, online: false }); });
  after(async () => { if (h) await h.close(); });
  it('os três modelos entram dirigindo, saem inteiros e com a lataria de outra cor, sem programa novo; o vizinho de modelo não muda', async () => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, Q = window.QA, b = G.Oficina.box, out = [];
      await G.Car.ready; G.player.invulnUntil = 1e12;
      /* a fila do aquecimento drena no jogo a partir de 8 s (game.js, `drenarNoSolo`): sem esperar que ela acabe, os
         programas DELA, que saem por tempo, caíam na conta da pintura */
      const fila = () => (G.prewarm.stats.runs ? G.prewarm.stats.queued : 1), fim = performance.now() + 40000;
      while (G.state.gameTime < 8.5 || (fila() && performance.now() < fim)) { Q.tick(12); await new Promise(ok => setTimeout(ok, 0)); }
      const sobrou = fila();
      const cores = v => { const o = []; v.bodyRoot.traverse(m => { if (m.isMesh && m.userData.importedCarModel) o.push(m.material.color.getHex()); }); return o.join(); };
      const nomes = G.Car.vehicles.map(v => v.cfg.name), casos = ['ESPORTIVO GT', 'BUGGY', 'CAMINHÃO MILITAR'].map(n => nomes.lastIndexOf(n));
      for (const i of casos) {
        const v = G.Car.vehicles[i], it = G.Veiculos.itens.find(q => q.ref === v), c = v.chassisBody, par = G.Car.vehicles.find((q, k) => k !== i && q.cfg.name === v.cfg.name), antes = cores(v), dele = cores(par);
        Q.reset(b.x - 16, b.z); c.position.set(b.x - 13, G.heightAt(b.x - 13, b.z) + 1.4, b.z); c.quaternion.set(0, 0, 0, 1); c.velocity.set(0, 0, 0); c.angularVelocity.set(0, 0, 0); c.wakeUp();
        G.Car.setCur(v); G.state.driving = true; Q.tick(40); G.Veiculos.aplicarVida(it.id, Math.round(it.vidaMax * 0.4));
        let k = 0, p0 = -1; const desenha = () => { MP.scene.updateMatrixWorld(true); MP.renderer.render(MP.scene, G.camera); return MP.renderer.info.programs.length; };
        for (; k < 900 && it.vida < it.vidaMax; k++) { const dx = b.x - c.position.x, vx = c.velocity.x; G.keys.KeyW = dx > 1 && vx < Math.min(6, dx * 1.1); G.keys.KeyS = vx > Math.max(0.6, dx * 1.2) && dx < 8; G.keys.Space = dx < 0.8; Q.tick(1); if (p0 < 0 && dx < 1 && vx < 0.1) p0 = desenha(); }
        G.keys.KeyW = G.keys.KeyS = G.keys.Space = false;
        const depois = cores(v);
        out.push({ nome: v.cfg.name, inteiro: it.vida === it.vidaMax, mudou: depois !== antes, vizinho: cores(par) === dele, programas: desenha() - p0, viu: p0 > 0, antes });
        G.state.driving = false; c.position.x -= 30; c.position.z += 20 + i; Q.tick(3);
      }
      G.Oficina.recomecar();
      casos.forEach((i, k) => { out[k].voltou = cores(G.Car.vehicles[i]) === out[k].antes; });
      out.forEach(o => { o.sobrou = sobrou; });
      return out;
    });
    assert.equal(r.length, 3);
    for (const c of r) { assert.ok(c.inteiro, `${c.nome} não entrou`); assert.ok(c.mudou, `${c.nome}: mesma cor`); assert.ok(c.vizinho, `${c.nome}: pintou o vizinho`); assert.ok(c.voltou, `${c.nome}: a cor não voltou`); assert.ok(c.viu); assert.equal(c.sobrou, 0, 'cenário: a fila do aquecimento não acabou'); assert.equal(c.programas, 0, `${c.nome}: compilou`); }
    assert.deepEqual(h.pageErrors, []);
  });
});

describe('Na partida online', () => {
  let h;
  const NO_MEIO = { v: 7, tipo: 'caminhao', vida: 500, vidaMax: 900, estado: 'inteiro', tinta: 2 };
  /* quem entra no meio: a lista chega no `init`, antes de os modelos existirem */
  const comPintado = `(() => { let v; Object.defineProperty(window, '__MP_init', { configurable: true, get: () => v, set: x => { if (x) x.veiculos = [${JSON.stringify(NO_MEIO)}]; v = x; } }); })()`;
  before(async () => { h = await bootGame({ port: 29895, initScripts: [comPintado] }); });
  after(async () => { if (h) await h.close(); });
  it('o carro dos outros aparece da cor que o servidor diz: o que já estava pintado e o pintado agora; tiro na lataria não desbota', async () => {
    const r = await h.play(async () => {
      const G = window.__game, s = window.__MP.socket; await G.Car.ready;
      const cor = i => { const v = G.Car.vehicles[i]; let c = null; v.bodyRoot.traverse(m => { if (m.isMesh && m.material.name === (v.cfg.bodyMaterial || 'PaletteMaterial001')) c = m.material.color.getHex(); }); return c; };
      const diz = d => s.listeners('vehicleHp').forEach(f => f(d)), i = 6, out = { online: !!window.__BR_active, meio: cor(7), antes: cor(i) };
      diz({ v: i, vida: 900, tinta: 1 }); out.uma = cor(i); diz({ v: i, vida: 700 }); out.tiro = cor(i); diz({ v: i, vida: 900, tinta: 2 }); out.duas = cor(i);
      return out;
    });
    assert.ok(r.online); assert.equal(r.meio, Of.tintaDe(undefined, 2), 'quem entrou no meio vê a cor velha');
    assert.equal(r.antes, 0xe0a21a); assert.equal(r.uma, Of.tintaDe(0xe0a21a, 1)); assert.equal(r.tiro, r.uma); assert.equal(r.duas, Of.tintaDe(0xe0a21a, 2)); assert.notEqual(r.uma, r.duas);
    assert.deepEqual(h.pageErrors, []);
  });
  /* a bomba e a garagem só dizem que serviram com o sim do servidor: o pedido tem de voltar com a resposta dele
     (br-game.js `rede.abastecer`). Fora da partida ele recusa */
  it('o pedido da bomba e da garagem vai ao servidor de verdade e volta com a resposta dele', async () => {
    const r = await h.play(() => new Promise(ok => { const V = window.__game.Veiculos; V.rede.abastecer(V.porId(6), ok); }));
    assert.deepEqual(r, { ok: false });
  });
});
