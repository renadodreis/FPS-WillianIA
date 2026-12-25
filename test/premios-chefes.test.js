/* ================================================================
   O PRÊMIO DOS CHEFES, no solo de verdade: cai no piso, à vista, avisa o bastante para
   se ler, e a bolsa e o HUD mudam do que a tela disse. Porta 29063.

   O defeito que o dono viu: matou o Colosso e não ganhou nada. A armadura nascia de
   2,2 a 3,7 m DEBAIXO do pátio (nas 400 sementes medidas), "COLOSSO ELIMINADO" ficava 0,02 s na
   tela porque a missão escrevia por cima, e no JOGAR DE NOVO o chefe voltava batendo
   sem corpo. Réguas em helpers/premio-pagina.js.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { instalarPremio } = require('./helpers/premio-pagina');

describe('Prêmio dos chefes no solo', { skip: !CHROME && 'Chrome não encontrado', timeout: 280000 }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29063, online: false }); await h.play(instalarPremio); });
  after(async () => { if (h) await h.close(); });

  /* mata o chefe pelo caminho da bala, olha o que caiu, vai buscar a pé e compara */
  const lutar = (qual, missao, de) => h.play(async (qual, missao, de) => {
    const W = window.__W, { G, P } = W, B = G[qual], c = B.pos(), piso = qual === 'Boss' ? G.Structures.castle.floorY : null;
    const x = c.x + de[0], z = c.z + de[1];
    W.por(x, piso ?? G.groundAt(x, z, 999), z, [c.x, c.z]); W.limpa(); G.Missions.idx = missao; if (qual === 'Alien') { G.arsenal[4].locked = true; } await W.quadro(); await W.quadro();
    /* o que pode tapar é o CENÁRIO, lido antes da luta: a bola de fogo que o Colosso já lançou cruza a vista e segue viagem */
    const M = W.malhas(); await W.espera(400); W.zerarTela();
    const a = W.bolsa(), olho = [P.pos.x, P.pos.y + 1.62, P.pos.z];
    W.matar(B, qual === 'Boss' ? 'core' : 'head'); await W.quadro(); await W.quadro();
    const itens = W.premios().map(p => ({ ...W.olhar(p, olho, M), doCorpo: +Math.hypot(p.root.position.x - B.pos().x, p.root.position.z - B.pos().z).toFixed(1), facho: Math.round(W.facho(p)) }));
    const busca = await W.pegar(); await W.espera(5200);
    const d = W.bolsa();
    return { itens, busca, ganhou: W.ganhou(a, d), dito: W.dito, vistos: W.vistos, hud: W.hud(), missao: G.Missions.idx };
  }, qual, missao, de);
  const tempo = (r, re) => Math.round(Object.entries(r.vistos).filter(([t]) => re.test(t)).reduce((s, [, ms]) => s + ms, 0));
  const conferir = r => {
    console.log('      itens ' + r.itens.map(i => `${i.tipo} a ${i.a} m, ${i.acima} m do piso${i.visto ? '' : ', TAPADO por ' + i.tapa}`).join('; '));
    console.log('      ' + JSON.stringify({ busca: r.busca, ganhou: r.ganhou, dito: r.dito })); console.log('      ' + JSON.stringify(r.vistos));
    for (const i of r.itens) {
      assert.ok(i.acima !== null && i.acima >= 0.3 && i.acima <= 0.75, `${i.tipo} a ${i.acima} m do piso desenhado`);
      assert.ok(i.visto && i.aVista, `${i.tipo} tapado por ${i.tapa}`);
    }
    assert.ok(!r.busca.sobrou && r.busca.passos.every(p => p.faltou < 1), 'sobrou prêmio no chão');
    /* o que a linha de itens disse é o que entrou */
    const { ganhou: g, dito: d } = r;
    assert.deepEqual([d.med || 0, d.nade || 0, d.ammo || 0, d.colete || 0], [g.kits, g.granadas, g.balas, g.colete], 'a tela disse uma coisa e a bolsa ganhou outra');
    assert.deepEqual(r.hud.tela, r.hud.jogo, 'o HUD não acompanhou a bolsa');
  };

  it('Colosso: quatro itens no pátio, dois avisos lidos, e a missão paga junto', async () => {
    const r = await lutar('Boss', 3, [1, 13]); conferir(r);
    assert.equal(r.itens.length, 4); assert.ok(r.itens.every(i => i.facho >= 20), 'facho apagado');
    assert.deepEqual([r.ganhou.kits, r.ganhou.granadas, r.ganhou.colete, r.ganhou.pontos], [2, 3, 150, 3100]); assert.ok(r.ganhou.balas >= 90);
    assert.ok(tempo(r, /COLOSSO ELIMINADO/) >= 2000, `COLOSSO ELIMINADO: ${tempo(r, /COLOSSO ELIMINADO/)} ms`);
    assert.ok(tempo(r, /MISSÃO CONCLUÍDA/) >= 2000, `MISSÃO CONCLUÍDA: ${tempo(r, /MISSÃO CONCLUÍDA/)} ms`); assert.equal(r.missao, 4);
  });

  it('Visitante: a PLASMA abre, quatro itens no chão, dois avisos lidos', async () => {
    const r = await lutar('Alien', 4, [0, 12]); conferir(r);
    assert.equal(r.itens.length, 4);
    assert.deepEqual([r.ganhou.kits, r.ganhou.granadas, r.ganhou.colete, r.ganhou.armas, r.ganhou.pontos], [2, 2, 100, [4], 2800]);
    assert.ok(tempo(r, /VISITANTE ELIMINADO.*PLASMA/) >= 2000, `VISITANTE ELIMINADO: ${tempo(r, /VISITANTE ELIMINADO/)} ms`);
    assert.ok(tempo(r, /MISSÃO CONCLUÍDA/) >= 2000); assert.equal(r.missao, 5);
  });

  it('foi embora sem pegar: quatro segundos depois está tudo na bolsa', async () => {
    const r = await h.play(async () => {
      const W = window.__W, { G } = W, C = G.Structures.castle, B = G.Boss; B.recomecar(); W.dormir();
      W.por(B.pos().x + 1, C.floorY, B.pos().z + 13); W.limpa(); W.zerarTela(); const a = W.bolsa();
      W.matar(B, 'core'); await W.espera(1200); W.por(B.pos().x + 70, G.groundAt(B.pos().x + 70, B.pos().z + 40, 999), B.pos().z + 40);
      const t0 = performance.now(); while (W.premios().length && performance.now() - t0 < 12000) await W.espera(60);
      const s = (performance.now() - t0) / 1000; await W.espera(400); return { s, g: W.ganhou(a, W.bolsa()), dito: W.dito, vistos: W.vistos };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.s < 8, `demorou ${r.s} s`); assert.deepEqual([r.g.kits, r.g.granadas, r.g.colete], [2, 3, 150]); assert.ok(Object.keys(r.vistos).some(t => /PRÊMIO NA SUA BOLSA/.test(t)));
  });

  it('JOGAR DE NOVO com o chefe morto há 1, 2 ou 6 s: ele está de pé, de vida cheia e na tela', async () => {
    const r = await h.play(async () => {
      const W = window.__W, { G } = W, out = [];
      for (const [qual, s] of [['Boss', 1.2], ['Boss', 6], ['Alien', 2], ['Alien', 6]]) {
        const B = G[qual]; if (!B.alive) B.recomecar();
        W.por(30, G.groundAt(30, 30, 999), 30); W.matar(B, 'body'); await W.espera(s * 1000);
        const morto = { alive: B.alive, naTela: W.naTela(B.group) };
        G.state.started = true; W.$('btnRetry').click(); await W.espera(300);
        const p = B.pos(), piso = qual === 'Boss' ? G.Structures.castle.floorY : G.heightAt(p.x, p.z);
        out.push({ qual, s, morto, vivo: B.alive, naTela: W.naTela(B.group), tombo: +Math.abs(B.group.rotation.x).toFixed(2), vida: B.state.hp / B.state.hpMax, doPiso: +(p.y - piso).toFixed(2), noChao: W.premios().length, pontos: W.bolsa().pontos });
        W.dormir(); W.P.invulnUntil = 1e9;
      }
      return out;
    });
    for (const o of r) console.log('      ' + JSON.stringify(o));
    for (const o of r) {
      assert.equal(o.morto.alive, false); assert.ok(o.vivo && o.naTela, `${o.qual}, ${o.s} s: vivo ${o.vivo}, desenhado ${o.naTela}`);
      assert.ok(o.tombo < 0.05 && o.vida === 1 && Math.abs(o.doPiso) < 0.3, `${o.qual}, ${o.s} s: ${JSON.stringify(o)}`); assert.equal(o.noChao, 0); assert.equal(o.pontos, 0);
    }
  });

  it('30 mortes em volta do prêmio não o tiram do chão', async () => {
    const r = await h.play(async () => {
      const W = window.__W, { G } = W, B = G.Boss, C = G.Structures.castle; B.recomecar();
      W.por(B.pos().x + 1, C.floorY, B.pos().z + 13); W.limpa(true); W.matar(B, 'core'); await W.quadro();
      const antes = W.premios().map(p => p.type).sort();
      for (let i = 0; i < 30; i++) G.Pickups.drop({ x: B.pos().x + 9 + i % 6, y: C.floorY, z: B.pos().z - 8 + Math.floor(i / 6) }, false, 'soldado');
      return { antes, depois: W.premios().map(p => p.type).sort(), noChao: G.Pickups.actives().filter(p => !p.premio && !p.fixo).length, casa: G.Pickups.actives().filter(p => p.fixo).length };
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.antes.length, 4); assert.deepEqual(r.depois, r.antes, 'a morte de um soldado apagou o prêmio'); assert.equal(r.noChao, 26);
  });

  it('bolsa cheia: a recusa se diz uma vez, e o item fica no chão', async () => {
    const r = await h.play(async () => {
      const W = window.__W, { G, P } = W; G.Pickups.recomecar(); W.por(60, G.groundAt(60, 60, 999), 60); W.limpa(true); P.armor = 150; await W.espera(200); W.zerarTela();
      /* o segundo e o terceiro aparecem quando a frase do primeiro já saiu da tela */
      const itens = []; let vezes = 0, antes = '';
      const t0 = performance.now(); while (performance.now() - t0 < 8200) { if (performance.now() - t0 > itens.length * 2700 && itens.length < 3) { const a = itens.length * 2.1; itens.push(G.Pickups.spawn({ x: P.pos.x + Math.sin(a) * 1.2, y: P.pos.y, z: P.pos.z + Math.cos(a) * 1.2 }, 'nade', 0)); }
        const c = W.$('centerMsg'), t = c.style.opacity === '1' ? c.textContent : ''; if (/GRANADAS/.test(t) && t !== antes) vezes++; antes = t; await W.quadro(); }
      return { vezes, noChao: itens.filter(p => p.live).length, vistos: W.vistos, granadas: G.inventory.nades };
    });
    console.log('      ' + JSON.stringify(r)); assert.equal(r.vezes, 1); assert.equal(r.noChao, 3);
    assert.ok(Object.entries(r.vistos).some(([t, ms]) => /GRANADAS CHEIAS/.test(t) && ms >= 1800), 'a recusa não se lê');
  });

  /* 7 % da altura da tela em qualquer distância; sem crescer com ela seriam 9 px a 62 m.
     Se ele se destaca do fundo é a foto que diz (grama, areia e laje) */
  it('o facho de um item se acha a 16, 25, 41 e 62 m: 28 px ou mais de altura numa tela de 390', async () => {
    const r = await h.play(async () => {
      const W = window.__W, { G } = W; G.Pickups.recomecar(); const x = 60, z = 60, p = G.Pickups.spawn({ x, y: G.groundAt(x, z, 999), z }, 'ammo', 0), out = {};
      for (const d of [16, 25, 41, 62]) { W.por(x, G.groundAt(x, z + d, 999), z + d, [x, z]); await W.quadro(); await W.quadro(); out[d] = Math.round(W.facho(p)); }
      return out;
    });
    console.log('      ' + JSON.stringify(r)); assert.ok(Object.values(r).every(px => px >= 28), JSON.stringify(r));
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
