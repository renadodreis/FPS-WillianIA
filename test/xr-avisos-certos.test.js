/* ================================================================
   O QUE O HEADSET DIZ, NA HORA CERTA (laudo do revisor 2, itens 3, 7, 9 e 12).

   · o baú dizia "baú aberto" e o que saiu ficava só na página;
   · com a escopeta na mão a dica falava em pente, e o gesto não dava o ✓;
   · a frase do helicóptero partia em "A:" / "sobe" e não dizia como sair;
   · o nome de quem não escolheu saía do sorteio SEMEADO do mapa: igual em dois
     aparelhos, outro a cada partida.

   ÂNCORAS: o texto DESENHADO no canvas do aviso (linha por linha), o inventário
   antes e depois, o cartucho que entrou na arma, e quantas vezes o sorteio
   semeado foi chamado entre a leitura do nome e a das cores.  Porta 28208.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');
const { instalarMaos } = require('./helpers/maosxr.js');
const { instalarLevar } = require('./helpers/levar.js');

/* Entre `br_nick` e `br_colors` só existe a escolha do nome. Ali o sorteio da
   página responde sempre o mesmo, como em dois aparelhos com a mesma semente. */
function vigiarSorteio() {
  const ler = Storage.prototype.getItem; let real = null;
  window.__sorteios = null;
  Storage.prototype.getItem = function (k) {
    if (k === 'br_nick' && !real && window.__MP) { real = Math.random; window.__sorteios = 0; Math.random = () => { window.__sorteios++; return 0.5; }; }
    if (k === 'br_colors' && real) { Math.random = real; real = null; }
    return ler.call(this, k);
  };
}

describe('avisos do jogo no headset', { skip: !CHROME && 'Chrome não encontrado', timeout: 400000 }, () => {
  let h, bot;
  before(async () => {
    const { CHAVE, passosDe, OCASIOES } = await import('../js/primeirospassos.js');
    /* veterano que já viu tudo, menos o que se faz com a munição no peito */
    const vistos = [...passosDe('quest', 'br'), ...passosDe('quest', 'solo'), ...OCASIOES].map(p => p.id).filter(id => id !== 'cartucho' && id !== 'pente');
    h = await bootEmVR(bootGame, { port: 28208, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '2' }, initScripts: [`localStorage.setItem(${JSON.stringify(CHAVE)}, ${JSON.stringify(JSON.stringify({ quest: vistos }))})`] });
    await h.play(() => { window.__game.Passos.pular = () => {}; });   // o ajudante das mãos cala as dicas
    bot = await startBRMatch(h, { flags: { cidade: false } });
    await h.play(instalarMaos); await h.play(instalarLevar);
    await h.play(async () => {
      await window.__game.Car.ready;
      /* as linhas do aviso: as do canvas dele, com a largura do canvas dele */
      window.__linhas = [];
      const ft = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (s, x, y, max) {
        if (this.canvas.width === 896 && this.canvas.height === 256) window.__linhas.push({ s: String(s), sobra: max ? max - this.measureText(s).width : null });
        return ft.apply(this, arguments);
      };
    });
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('o baú diz no headset o que saiu dele', async () => {
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game, P = window.__MP.player, out = [], volta = [P.pos.x, P.pos.y, P.pos.z];
      const foto = () => ({ kits: G.inventory.medkits, armadura: P.armor, armas: G.arsenal.map(a => !a.locked), balas: G.arsenal.map(a => a.reserve) });
      const baus = window.__BR_debug.crates.filter(c => !c.opened).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z));
      for (const c of baus.slice(0, 6)) {
        await V.descanso(); G.inventory.medkits = 0; P.armor = 0; for (const a of G.arsenal) if (!a.melee) a.locked = true;
        // 2026-12: baú se abre de perto, então o jogador vai até ele em vez de saltar
        await window.__levar(c.x + 1.3, G.groundAt(c.x + 1.3, c.z, c.g.position.y + 0.3), c.z); await V.esp(300);
        const a = foto(); window.__linhas.length = 0;
        window.__A.botao('left', 'x-button', 1); await V.esp(160); window.__A.botao('left', 'x-button', 0); await V.esp(900);
        const d = foto(); if (!c.opened) continue;
        out.push({ linhas: window.__linhas.map(l => l.s), sobra: Math.min(...window.__linhas.map(l => l.sobra)), kits: d.kits - a.kits, armadura: d.armadura - a.armadura,
          arma: G.arsenal.filter((x, i) => d.armas[i] && !a.armas[i]).map(x => x.name) });
      }
      await window.__levar(...volta);   // os casos seguintes partem de onde o jogador estava
      return out;
    });
    for (const c of r) console.log('      ' + JSON.stringify(c));
    assert.ok(r.length >= 4, `só ${r.length} baús abriram`);
    assert.ok(r.some(c => c.kits) && r.some(c => c.arma.length), 'nenhum baú com kit ou nenhum com arma: nada exercitado');
    for (const c of r) {
      const t = c.linhas.join(' · ');
      for (const n of c.arma) assert.ok(t.includes(n), `saiu ${n} e o headset disse "${t}"`);
      assert.equal(/kit/.test(t), c.kits > 0, `kits +${c.kits}, e o headset disse "${t}"`);
      assert.equal(/armadura/.test(t), c.armadura > 0, `armadura +${c.armadura}, e o headset disse "${t}"`);
      assert.ok(c.linhas.length <= 2 && c.sobra >= -1, `não cabe no aviso: ${JSON.stringify(c)}`);
    }
  });

  it('a frase do helicóptero diz como sair e não parte um comando no meio', async () => {
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game, P = window.__MP.player, g = G.Heli.group;
      await V.descanso(); P.pos.set(g.position.x + 1.9, G.groundAt(g.position.x + 1.9, g.position.z, 999), g.position.z); await V.esp(400);
      window.__linhas.length = 0; G.tryToggleCar(); await V.esp(700); const voando = G.state.flying, l = window.__linhas.slice();
      window.__A.botao('left', 'x-button', 1); await V.esp(160); window.__A.botao('left', 'x-button', 0); await V.esp(500);
      return { voando, l, saiu: !G.state.flying };
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.voando, true);
    const t = r.l.map(x => x.s);
    assert.match(t.join(' · '), /X: sai/); assert.equal(r.saiu, true, 'a frase diz X, e X não tira do helicóptero');
    for (const x of r.l) { assert.doesNotMatch(x.s, /:$/, `linha termina no meio do comando: "${x.s}"`); assert.ok(x.sobra >= -1, `"${x.s}" passa ${-x.sobra} px da borda`); }
  });

  it('com a escopeta: a dica é do cartucho, e pôr um cartucho com a mão dá o ✓', async () => {
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game, T = window.__MP.THREE, P = window.__MP.player, out = {};
      const mod = await import('/js/xr/xrweapon.js');
      P.pos.set(40, G.groundAt(40, 34, 999), 34); P.health = P.maxHealth;
      await V.descanso(); await V.arma(1); const g = G.gun; out.bomba = !!g.parts.pump; g.mag = 1; g.reserve = 20;
      /* as dicas DO JOGO: entre uma e outra há 20 s de descanso */
      window.__linhas.length = 0;
      for (let i = 0; i < 450 && !/^(cartucho|pente)pede/.test(G.Passos.naTela); i++) { P.lastDamageT = -1e9; g.mag = 1; await V.esp(100); }
      out.dica = G.Passos.naTela; out.txt = window.__linhas.map(l => l.s).join(' ');
      const peito = () => new T.Vector3().fromArray(mod.PEITO_OFF).applyAxisAngle(new T.Vector3(0, 1, 0), G.yawDaVista()).add(V.cabeca());
      for (let i = 0; i < 5; i++) { V.por('left', peito()); await V.esp(60); }
      V.grip(1); await V.esp(500); out.pegou = G.Passos.naTela; out.rec = G.XRArma.recarga().estado;
      const porta = () => g.group.localToWorld(new T.Vector3().fromArray(G.WeaponRig.inspect(1).anchors.ejection));
      const m0 = g.mag; let feito = false;
      for (let i = 0; i < 60 && !feito; i++) { if (g.mag === m0) V.por('left', porta()); await V.esp(40); feito = /feito/.test(G.Passos.naTela); }
      out.entrou = g.mag - m0; out.fim = G.Passos.naTela; V.grip(0);
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.bomba, true);
    assert.match(r.dica, /^cartuchopede/); assert.match(r.txt, /cartucho/); assert.doesNotMatch(r.txt, /pente/);
    assert.match(r.pegou, /^cartuchopede/, 'o ✓ saiu antes de o cartucho entrar');
    assert.ok(r.entrou >= 1, 'nenhum cartucho entrou: gesto não exercitado');
    assert.match(r.fim, /^cartuchofeito/, 'o cartucho entrou e a dica não reconheceu');
  });

  it('sem nome escolhido: dois aparelhos recebem nomes diferentes, o mesmo depois de recarregar, e o sorteio do mapa gasta UM número', async () => {
    /* o campo do nome só existe no LOBBY, então a partida acaba aqui. O caso só passava
       porque os saltos do primeiro faziam o servidor expulsar a página e encerrá-la */
    const lobby = new Promise((ok, nao) => { setTimeout(nao, 30000, new Error('a partida não voltou ao lobby')).unref(); bot.once('nextMatch', ok); });
    bot.emit('died', { cause: { type: 'environment' } }); await lobby;
    const browser = h.page.browser(), abas = [], ler = async pg => {
      await pg.waitForFunction('window.__sorteios !== null && !!document.getElementById("brNick")', { timeout: 90000, polling: 300 });
      return pg.evaluate(() => ({ nome: document.getElementById('brNick').value, sorteios: window.__sorteios }));
    };
    const r = [];
    for (let i = 0; i < 2; i++) {
      const c = await (browser.createBrowserContext ? browser.createBrowserContext() : browser.createIncognitoBrowserContext());
      const pg = await c.newPage(); abas.push(c); await pg.evaluateOnNewDocument(vigiarSorteio);
      await pg.goto(`http://localhost:${h.port}/`, { waitUntil: 'domcontentloaded', timeout: 90000 }); r.push(await ler(pg));
      if (i) break;
      await pg.reload({ waitUntil: 'domcontentloaded' }); r.push({ recarregou: true, ...await ler(pg) });
      await pg.evaluate(() => localStorage.setItem('br_nick', 'Zeca'));
      await pg.reload({ waitUntil: 'domcontentloaded' }); r.push({ escolhido: true, ...await ler(pg) });
      await pg.close();
    }
    for (const c of abas) await c.close();
    console.log('      ' + JSON.stringify(r));
    const [a, a2, zeca, b] = r;
    assert.match(a.nome, /^Recruta\d{4}$/); assert.notEqual(a.nome, b.nome, 'mesma semente, mesmo nome');
    assert.equal(a2.nome, a.nome, 'o nome mudou de uma partida para a outra');
    assert.equal(zeca.nome, 'Zeca');
    assert.deepEqual([a.sorteios, a2.sorteios, zeca.sorteios, b.sorteios], [1, 1, 0, 1], 'o consumo do sorteio semeado mudou');
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
