/* ================================================================
   QA — os eventos do solo dentro do VR emulado, do começo ao fim.

   O que se cobra: cada evento abre, se resolve e paga; custa pouco (comandos de
   desenho contados pelo próprio three, malha a malha) e NADA quando não está à
   vista; não compila shader no meio da partida (programa novo é quadro parado);
   a bala para na caixa que se vê; e dez eventos seguidos não deixam sobra na
   cena, na física, na frota nem entre os soldados emprestados.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

const COMANDOS = 6;   // o teto do pedido, por olho

describe('eventos do solo no VR', { skip: !CHROME && 'Chrome não encontrado', timeout: 170000 }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(o => bootGame({ ...o, online: false }), { port: 28510, emJogo: false });   // solo de verdade: online, o evento se cancela
    await h.page.waitForFunction('window.__game.EventosVista.pronto', { timeout: 60000 });
    await new Promise(f => setTimeout(f, 4000));                 // o menu é a janela segura do prewarm
    await h.play(() => {
      const G = window.__game, MP = window.__MP, R = MP.renderer, T = MP.THREE, E = G.Eventos, P = MP.player;
      G.forceStart(); P.invulnUntil = 1e9; G.Env.tod = 0.42; G.Env.weather = 'limpo';
      const V = window.__V = { G, E, P, R, T, olhos: 0, sombra: 0, espera: ms => new Promise(f => setTimeout(f, ms)) };
      const d = R.renderBufferDirect;
      R.renderBufferDirect = function (c, s, g, m, o) {
        if (/^evento-/.test(o.name)) { if (m.isMeshDepthMaterial || m.isMeshDistanceMaterial) V.sombra++; else V.olhos++; }
        return d.apply(this, arguments);
      };
      /* de (x, z), olhando para o ponto a (`costas`: para o lado oposto) */
      V.olhar = (x, z, a, costas) => {
        const dev = window.__xrEmulado, q = new T.Quaternion();
        P.pos.set(x, G.groundAt(x, z, 999), z); P.vel.set(0, 0, 0); dev.position.set(0, 1.62, 0);
        q.setFromEuler(new T.Euler(0, Math.atan2(-(a.x - x), -(a.z - z)) + (costas ? Math.PI : 0), 0, 'YXZ')); dev.quaternion.set(q.x, q.y, q.z, q.w);
      };
      /* comandos por quadro, contados em 12 quadros de verdade */
      V.custo = async () => {
        await V.espera(250);
        const f0 = R.info.render.frame; V.olhos = V.sombra = 0;
        const t0 = performance.now(); while (R.info.render.frame - f0 < 12 && performance.now() - t0 < 4000) await V.espera(20);
        const n = R.info.render.frame - f0 || 1;
        return { olho: +(V.olhos / n / 2).toFixed(2), sombra: +(V.sombra / n).toFixed(2) };
      };
      V.anda = (s, f) => { for (let i = 0; i < s * 20; i++) { E.update(0.05); if (f && f()) return true; } return !f; };
      /* do zero, como o JOGAR DE NOVO: soldado solto do evento anterior volta a nascer longe */
      V.comeca = tipo => { E.recomecar(); for (const e of G.Enemies.list) if (!e.plan) e.respawn(); let ev = null; for (let i = 0; i < 40 && !ev; i++) ev = E.comecar(tipo); return ev; };
      V.mata = ev => { for (const e of ev.gente.slice()) e.damage(9999, e.group.position, { x: 1, y: 0, z: 0 }, false); };
      V.programas = () => R.info.programs.map(p => p.name || p.type);
    });
    await new Promise(f => setTimeout(f, 2500));
  });
  after(async () => { if (h) await h.close(); });

  const LUGAR = { suprimento: [0, 40], comboio: [150, 400], invasao: [150, 300] };
  for (const tipo of ['suprimento', 'comboio', 'invasao']) it(tipo, async t => {
    const r = await h.play(async (tipo, x, z) => {
      const V = window.__V, { E, P, G, R } = V, C = E.cena, p0 = R.info.programs.length;
      V.olhar(x, z, { x, z: z - 10 }); E.recomecar();
      const antes = await V.custo(), itens0 = G.Pickups.actives().length;
      const ev = V.comeca(tipo);
      if (!ev) return { nada: true };
      const s = { antes, d: Math.hypot(ev.x - P.pos.x, ev.z - P.pos.z), vivos: G.Enemies.list.filter(e => e.alive).length };
      if (tipo === 'suprimento') {
        V.anda(20, () => ev.fase === 'caindo' && ev.t - ev.desde > 5);
        V.olhar(ev.x + 32, ev.z + 14, ev); s.queda = await V.custo();
        V.anda(40, () => ev.fase === 'chao'); V.anda(4);
        V.olhar(ev.x + 32, ev.z + 14, ev); s.durante = await V.custo();
        V.olhar(ev.x + 32, ev.z + 14, ev, true); s.costas = await V.custo();
        s.gente = ev.gente.length;
        /* a bala para onde a caixa está desenhada */
        const T = V.T, malha = G.EventosVista.malhas[0], raio = new T.Raycaster(), o = new T.Vector3(), d = new T.Vector3(), alvo = new T.Vector3(ev.x, ev.y + 0.6, ev.z);
        malha.computeBoundingSphere(); malha.boundingBox = null; s.bala = [];
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * 6.283 + 0.2; o.set(ev.x + Math.sin(a) * 5, ev.y + 1.3, ev.z + Math.cos(a) * 5); d.copy(alvo).sub(o).normalize(); raio.set(o, d); raio.far = 8;
          const tela = raio.intersectObject(malha, false)[0], bala = G.Structures.rayHit(o, d, 8);
          s.bala.push(tela ? +(bala - tela.distance).toFixed(3) : 9);
        }
        P.pos.set(ev.x + 1.9, ev.y, ev.z + 1); V.anda(3, () => ev.fim);
      }
      if (tipo === 'comboio') {
        const k = C.carros[1].position;
        V.anda(90, () => ev.fase === 'parado');
        V.olhar(k.x + 4, k.z - 34, k); s.durante = await V.custo();
        V.olhar(k.x + 4, k.z - 34, k, true); s.costas = await V.custo();
        s.frota = G.Veiculos.itens.length;
        G.Veiculos.aplicarVida('comboio0', C.carros[0].item.vida - 15);
        V.anda(12, () => ev.desceu >= 5); s.gente = ev.gente.length; s.briga = ev.fase;
        V.mata(ev); V.anda(2);
        const u = C.carros[2]; P.pos.set(u.position.x - Math.sin(u.yaw) * 4.6, u.position.y - 0.5, u.position.z - Math.cos(u.yaw) * 4.6); V.anda(3, () => ev.fim);
      }
      if (tipo === 'invasao') {
        const b = C.bandeira; s.gente = ev.gente.length;
        V.olhar(b.x + 6, b.z + 30, b); s.durante = await V.custo();
        V.olhar(b.x + 6, b.z + 30, b, true); s.costas = await V.custo();
        V.mata(ev); V.anda(3); s.livre = [ev.fase, !!E.seguro, +b.livre.toFixed(1)];
        P.pos.set(C.caixas[1].x + 2, C.caixas[1].y, C.caixas[1].z); V.anda(2, () => ev.fim);
      }
      s.fim = ev.fim; s.premio = G.Pickups.actives().length - itens0;
      s.vivosDepois = Math.max(s.vivos, G.Enemies.list.filter(e => e.alive).length) - s.vivos;
      V.olhar(x, z, { x: ev.x, z: ev.z }); E.recomecar(); s.depois = await V.custo();
      s.programas = V.programas().slice(p0);
      return s;
    }, tipo, ...LUGAR[tipo]);
    t.diagnostic(JSON.stringify(r));
    assert.ok(!r.nada, 'o evento não abriu');
    assert.equal(r.fim, 'ganhou');
    assert.ok(r.gente >= 2 && r.gente <= 6, `${r.gente} defensores`);
    assert.equal(r.vivosDepois, 0, 'nasceu inimigo a mais');
    assert.ok(r.premio >= 3, `prêmio de ${r.premio} itens`);
    assert.deepEqual([r.antes, r.depois, r.costas].map(c => c.olho + c.sombra), [0, 0, 0], 'fora de cena ou de costas o evento não pode desenhar, nem sombra');
    assert.ok(r.durante.olho >= 1, 'cenário: o evento não foi desenhado');
    for (const c of [r.durante, r.queda].filter(Boolean)) assert.ok(c.olho + c.sombra <= COMANDOS, `${c.olho} comandos por olho e ${c.sombra} de sombra`);
    assert.deepEqual(r.programas, [], `compilou ${r.programas.length} programas no meio da partida`);
    if (r.bala) for (const x of r.bala) assert.ok(Math.abs(x) < 0.08, `a bala para a ${x} m do que se vê`);
    if (r.livre) assert.deepEqual(r.livre, ['livre', true, 1]);
  });

  it('dez eventos seguidos não deixam sobra', async t => {
    const r = await h.play(async L => {
      const V = window.__V, { E, G, R } = V, MP = window.__MP;
      const conta = () => { let n = 0; MP.scene.traverse(() => n++); return { nos: n, corpos: MP.world ? MP.world.bodies.length : -1, frota: G.Veiculos.itens.length, geometrias: R.info.memory.geometries, texturas: R.info.memory.textures, emprestados: E.emprestados.size }; };
      E.recomecar(); await V.espera(200);
      const antes = conta(); let abriu = 0, dentro = 0;
      for (let i = 0; i < 10; i++) {
        const tipo = ['suprimento', 'comboio', 'invasao'][i % 3];
        V.olhar(...L[tipo], { x: 0, z: 0 });
        const ev = V.comeca(tipo); if (!ev) continue;
        abriu++; V.anda(22); dentro = Math.max(dentro, conta().frota); await V.espera(60);
      }
      E.recomecar(); await V.espera(300);
      return { abriu, dentro, antes, depois: conta() };
    }, LUGAR);
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.abriu >= 9, `só ${r.abriu} abriram`);
    assert.equal(r.dentro, r.antes.frota + 3, 'cenário: os caminhões não entraram na frota');
    for (const k of ['corpos', 'frota', 'emprestados', 'texturas']) assert.equal(r.depois[k], r.antes[k], `${k}: ${r.antes[k]} → ${r.depois[k]}`);
    assert.ok(r.depois.geometrias - r.antes.geometrias <= 2 && Math.abs(r.depois.nos - r.antes.nos) <= 12, 'sobrou malha na cena');
  });
});
