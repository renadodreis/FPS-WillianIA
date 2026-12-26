/* ================================================================
   O PRÊMIO DOS EVENTOS, DA PISTA E DAS SEIS MISSÕES, no solo de verdade: suprimento,
   comboio (na estrada e em cima da ponte), posto tomado, as sete paradas, a volta e
   cada missão. Cada um: aparece no piso e à vista, avisa o bastante para se ler, e a
   bolsa e o HUD mudam do que a tela disse. Porta 29064.

   Antes: a carga do comboio nascia dentro do caminhão, e na ponte os cinco itens iam
   para o fundo do rio; com a bolsa cheia as missões 1, 2 e 6 diziam o que não davam.
   Réguas em helpers/premio-pagina.js.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { instalarPremio } = require('./helpers/premio-pagina');

const tempo = (r, re) => Math.round(Object.entries(r.vistos).filter(([t]) => re.test(t)).reduce((s, [, ms]) => s + ms, 0));
const dizerE = (r, g = r.ganhou) => ({ med: g.kits, nade: g.granadas, meat: g.carne, colete: g.colete, ammo: g.balas });
const soma = d => ({ med: 0, nade: 0, meat: 0, colete: 0, ammo: 0, ...Object.fromEntries(Object.entries(d).filter(([k]) => /med|nade|meat|colete|ammo/.test(k))) });

describe('Prêmio dos eventos do solo', { skip: !CHROME && 'Chrome não encontrado', timeout: 290000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 29064, online: false }); await h.play(instalarPremio);
    await h.play(() => {
      const W = window.__W, { G, P, MP } = W, E = G.Eventos; G.Missions.idx = 6;   // as missões têm a vez delas, mais abaixo
      /* o prêmio é olhado no instante em que cai: o ímã leva o primeiro item em dois quadros */
      let premios = 0, foto = null;
      const olha = () => {
        const olho = [P.pos.x, P.pos.y + 1.62, P.pos.z], M = W.malhas(), carros = E.cena.carros.filter(c => c.on).map(c => ({ x: c.position.x, z: c.position.z, yaw: c.yaw }));
        const itens = W.premios().map(p => W.olhar(p, olho, M));
        /* o jogo começou antes de o modelo do caminhão chegar: é o clique depressa, no 4G */
        const lataria = MP.scene.getObjectByName('evento-lataria');
        foto = { itens, caminhoes: lataria && lataria.visible ? lataria.count : 0, dentro: itens.filter(i => carros.some(c => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), a = i.x - c.x, b = i.z - c.z; return Math.abs(a * s + b * k) < 2.9 && Math.abs(-a * k + b * s) < 1.35; })).length };
      };
      Object.defineProperty(E, 'premios', { get: () => premios, set(v) { if (v > premios) olha(); premios = v; } });
      /* o evento anda no relógio dele; o jogo, no do navegador */
      W.anda = (s, f) => { for (let i = 0; i < s * 20; i++) { E.update(0.05); if (f && f()) return true; } return !f; };
      W.comeca = tipo => { G.Pickups.recomecar(); E.recomecar(); W.dormir(); let ev = null; for (let i = 0; i < 60 && !ev; i++) ev = E.comecar(tipo); return ev; };
      /* cada morto larga um item dele, onde caiu: pisado a caminho da caixa, entrava na conta do evento (4 granadas em vez de 2) */
      W.mata = ev => { for (const e of ev.gente.slice()) e.damage(9999, e.group.position, { x: 1, y: 0, z: 0 }, false); G.Pickups.recomecar(); };
      /* anda até o prêmio aparecer, olha o que caiu, pega e fecha a conta */
      W.receber = async (ev, x, z, cenario = {}) => {
        const antes = premios, parou = await W.andar(x, z, 0.3, 9000, () => premios > antes);
        for (let t0 = performance.now(); premios === antes && performance.now() - t0 < 4000;) await W.quadro();   // a carga leva 0,6 s para abrir
        if (premios === antes) return { nada: true, parou, fase: ev.fase, em: [P.pos.x, P.pos.y, P.pos.z], ...cenario };
        const busca = await W.pegar(); await W.espera(3200); const d = W.bolsa();
        return { ...cenario, ...foto, busca, ganhou: W.ganhou(W.antes, d), dito: W.dito, vistos: W.vistos, hud: W.hud(), fim: ev.fim };
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  const conferir = (r, titulo, quer) => {
    if (r.itens) console.log('      itens ' + r.itens.map(i => `${i.tipo} a ${i.a} m, ${i.acima} m do piso${i.visto ? '' : ', TAPADO por ' + i.tapa}`).join('; '));
    console.log('      ' + JSON.stringify({ ...r, itens: undefined, hud: undefined }));
    assert.ok(!r.nada, 'não pagou'); assert.equal(r.fim, 'ganhou');
    for (const i of r.itens) {
      assert.ok(i.acima !== null && i.acima >= 0.25 && i.acima <= 0.8, `${i.tipo} a ${i.acima} m do piso desenhado`);
      assert.ok(i.visto && i.aVista, `${i.tipo} tapado por ${i.tapa}`);
    }
    assert.equal(r.dentro, 0, 'item dentro do caminhão'); assert.ok(r.itens.length >= quer.itens, `só ${r.itens.length} itens no chão`);
    assert.ok(!r.busca.sobrou, 'sobrou prêmio no chão');
    assert.deepEqual(soma(r.dito), dizerE(r), 'a tela disse uma coisa e a bolsa ganhou outra'); assert.deepEqual(r.hud.tela, r.hud.jogo);
    assert.deepEqual([r.ganhou.kits, r.ganhou.granadas, r.ganhou.colete, r.ganhou.pontos], quer.bolsa); assert.ok(r.ganhou.balas >= quer.balas, `${r.ganhou.balas} balas`);
    assert.ok(tempo(r, titulo) >= 2000, `${titulo}: ${tempo(r, titulo)} ms`);
  };

  it('suprimento: a caixa cai do céu, abre, e os quatro itens ficam em volta dela', async () => {
    const r = await h.play(async () => {
      const W = window.__W, { G } = W; W.por(0, G.groundAt(0, 40, 999), 40); const ev = W.comeca('suprimento'); if (!ev) return { nada: true };
      W.anda(60, () => ev.fase === 'chao'); W.anda(8); W.mata(ev); const C = G.Eventos.cena.caixas[0], x = C.x + 9, z = C.z + 3;
      W.por(x, G.groundAt(x, z, 999), z, [C.x, C.z]); W.limpa(); await W.espera(300); W.zerarTela(); W.antes = W.bolsa();
      return W.receber(ev, C.x, C.z);
    });
    conferir(r, /SUPRIMENTO ABERTO/, { itens: 4, bolsa: [1, 2, 100, 300], balas: 90 });
  });

  const comboio = ponte => h.play(async ponte => {
    const W = window.__W, { G } = W, E = G.Eventos, C = E.cena; W.por(ponte ? -68 : 150, G.groundAt(ponte ? -68 : 150, ponte ? -490 : 400, 999), ponte ? -490 : 400);
    const ev = W.comeca('comboio'); if (!ev) return { nada: true, fase: 'não abriu' };
    if (ponte) {   // o último caminhão no meio do vão; a rota é a dele (7 números a cada 2 m)
      const R = ev.rota; let u = -1; for (let i = 0; i < R.length / 7 && u < 0; i++) if (Math.abs(R[i * 7] + 68) < 8 && Math.abs(R[i * 7 + 2] + 490) < 5) u = i * 2;
      if (u < 0) return { nada: true, fase: 'a rota não passa na ponte' };
      ev.u = u + 24; ev.resta = 6; W.anda(8, () => ev.fase === 'parado');   // os últimos 6 m ele roda
    } else W.anda(90, () => ev.fase === 'parado');
    const u = C.carros[2], cenario = { ponte, vao: !!G.Estrada.em(u.position.x, u.position.z).vao, rio: +(u.position.y - 0.55 - G.heightAt(u.position.x, u.position.z)).toFixed(1) };
    const s = Math.sin(u.yaw), k = Math.cos(u.yaw), x = u.position.x - s * 16, z = u.position.z - k * 16;
    W.por(x, G.groundAt(x, z, 999), z, [u.position.x, u.position.z]); W.limpa();
    G.Veiculos.aplicarVida('comboio0', C.carros[0].item.vida - 15); W.anda(20, () => ev.desceu >= 5 || ev.limpou); W.mata(ev); W.anda(1);
    await W.espera(300); W.zerarTela(); W.antes = W.bolsa();
    return W.receber(ev, u.position.x - s * 3.4, u.position.z - k * 3.4, cenario);
  }, ponte);
  it('comboio parado na estrada: a carga cai atrás do último caminhão, fora da lataria', async () => {
    const r = await comboio(false); conferir(r, /CARGA DO COMBOIO/, { itens: 5, bolsa: [2, 3, 150, 300], balas: 150 }); assert.equal(r.vao, false, 'cenário: está na ponte'); assert.equal(r.caminhoes, 3, `${r.caminhoes} caminhões desenhados: os outros estão ali, sólidos e invisíveis`);
  });
  it('comboio em cima da ponte: a carga fica no tabuleiro, não no rio', async () => {
    const r = await comboio(true); conferir(r, /CARGA DO COMBOIO/, { itens: 3, bolsa: [2, 3, 150, 300], balas: 150 }); assert.ok(r.vao && r.rio > 1.5, `cenário: ${r.rio} m sobre o fundo`);
  });

  /* os caminhões do evento não estão em Car.vehicles, que é a lista de que os bichos fugiam: o
     cervo parado na faixa ficava, e o comboio passava por dentro dele. Quadro inteiro do jogo */
  it('bicho na faixa sai da frente do comboio', async () => {
    const r = await h.play(async () => {
      const W = window.__W, { G, QA } = W, E = G.Eventos, C = E.cena; W.por(150, G.groundAt(150, 400, 999), 400);
      const ev = W.comeca('comboio'), a = G.Animals.todos.find(b => b.especie === 'cervo'); if (!ev) return { nada: true };
      QA.tick(60); const c = C.carros[0], s = Math.sin(c.yaw), k = Math.cos(c.yaw), x = c.position.x + s * 34, z = c.position.z + k * 34;
      a.enabled = a.alive = true; a.group.position.set(x, G.groundAt(x, z, 999), z);   // o harness liga o jogo sem bicho
      a.yaw = c.yaw + Math.PI / 2; a.ir = null; a.pausa = 30;
      let perto = 99, passou = false;
      for (let i = 0; i < 60 * 7 && !passou; i++) { QA.tick(1); const p = a.group.position, u = c.position; perto = Math.min(perto, Math.hypot(p.x - u.x, p.z - u.z)); passou = (p.x - u.x) * Math.sin(c.yaw) + (p.z - u.z) * Math.cos(c.yaw) < -3; }
      return { perto: +perto.toFixed(2), passou, vivo: a.alive, andou: +Math.hypot(a.group.position.x - x, a.group.position.z - z).toFixed(1) };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(!r.nada && r.passou && r.vivo, 'cenário: o comboio não passou pelo cervo'); assert.ok(r.perto > 2.6, `o caminhão passou a ${r.perto} m do cervo`);
  });

  it('posto tomado: caiu o último invasor, a caixa junto da bandeira paga', async () => {
    const r = await h.play(async () => {
      const W = window.__W, { G } = W; W.por(150, G.groundAt(150, 300, 999), 300); const ev = W.comeca('invasao'); if (!ev) return { nada: true };
      W.anda(1); W.mata(ev); W.anda(3); const E = G.Eventos.cena, C = E.caixas[1], B = E.bandeira, d = Math.hypot(B.x - C.x, B.z - C.z), x = C.x + (B.x - C.x) / d * 9 + 1.5, z = C.z + (B.z - C.z) / d * 9;
      W.por(x, G.groundAt(x, z, G.heightAt(x, z) + 0.5), z, [C.x, C.z]); W.limpa(); await W.espera(300); W.zerarTela(); W.antes = W.bolsa();
      return W.receber(ev, C.x, C.z);
    });
    conferir(r, /CAIXA DO INVASOR/, { itens: 4, bolsa: [2, 2, 150, 300], balas: 90 });
  });

  it('a sétima parada dá colete pesado, e a volta fechada paga os pontos', async () => {
    const r = await h.play(async () => {
      const W = window.__W, { G, P } = W, V = G.VoltaDaPista, E = G.Estrada; G.Eventos.recomecar(); V.recomecar(); G.Pickups.recomecar(); W.limpa(); await W.espera(300); W.zerarTela();
      const a = W.bolsa(), dirigia = G.state.driving, ate = async re => { const t0 = performance.now(); while (performance.now() - t0 < 9000 && !Object.keys(W.vistos).some(t => re.test(t))) await W.espera(50); };
      const passar = (x, z) => { G.state.driving = true; P.pos.set(x, E.pontoEm(0).y, z); V.update(0.016); G.state.driving = dirigia; };
      for (const p of E.paradas) passar(p.x, p.z);
      const paradas = V.paradas; await ate(/PISTA COMPLETA/); await W.espera(2600); const meio = W.bolsa();
      for (let s = 0; s <= E.comprimento + 40; s += 20) { const q = E.pontoEm(s); G.state.driving = true; P.pos.set(q.x, q.y, q.z); V.update(0.6); }
      G.state.driving = dirigia; await ate(/VOLTA EM/); await W.espera(2600);
      const d = W.bolsa(); W.por(30, G.groundAt(30, 30, 999), 30); return { paradas, sete: W.ganhou(a, meio), volta: W.ganhou(meio, d), vistos: W.vistos, hud: W.hud() };
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.paradas, 7); assert.deepEqual([r.sete.colete, r.sete.pontos], [150, 800]); assert.equal(r.volta.pontos, 500); assert.deepEqual(r.hud.tela, r.hud.jogo);
    assert.ok(tempo(r, /PISTA COMPLETA/) >= 2000 && tempo(r, /VOLTA EM/) >= 2000, JSON.stringify(r.vistos));
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});

describe('As seis missões pagam o que dizem', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29065, online: false }); await h.play(instalarPremio); });
  after(async () => { if (h) await h.close(); });

  /* cumpre a missão `i` pelo que ela pede no jogo e devolve a bolsa antes e depois */
  const missao = (i, cheia) => h.play(async (i, cheia) => {
    const W = window.__W, { G, P, QA } = W; G.Missions.idx = 6; for (const k in G.MFlags) G.MFlags[k] = false; G.Night.recomecar(); G.Pickups.recomecar();
    W.por(30, G.groundAt(30, 30, 999), 30); W.limpa(cheia); if (i === 2) G.arsenal[3].locked = !cheia; await W.espera(150);
    const derruba = L => { for (const e of L) { e.respawn(); e.damage(9999, e.group.position, { x: 1, y: 0, z: 0 }, false); } };
    const base = G.Structures.baseSites[0], tropa = G.Enemies.list.filter(e => e.plan && e.plan.army), guardas = tropa.filter(e => Math.hypot(e.plan.x - base.x, e.plan.z - base.z) < 30);
    for (const e of tropa) e.respawn();          // base sem guarda vivo conta como limpa
    if (i === 0) derruba(G.Enemies.list.filter(e => !e.plan).slice(0, 6));
    G.Pickups.recomecar(); await W.espera(300); W.zerarTela(); let cedo = false;
    G.Missions.idx = i; if (i) { await W.espera(150); cedo = G.Missions.idx !== i; }
    if (i === 1) { derruba(guardas); G.Pickups.recomecar(); }
    if (i === 2) { const s = G.Structures.heliSpot; W.por(s.x + 4, s.y, s.z); }
    if (i === 3) W.matar(G.Boss, 'core');
    if (i === 4) W.matar(G.Alien, 'head');
    const a = W.bolsa();                         // depois do que o próprio abate já pagou, e antes do quadro em que a missão se cumpre
    if (i === 5) { G.Env.tod = 0; QA.tick(700); G.Env.tod = 0.4; QA.tick(30); }
    const t0 = performance.now(); while (G.Missions.idx === i && performance.now() - t0 < 6000) await W.espera(30);
    /* o que os chefes deixam no chão não é da missão: some antes de alguém pegar */
    for (const e of G.Pickups.entregas) e.bolsa.length = 0; for (const p of W.premios()) { p.live = false; p.root.visible = false; }
    await W.quadro(); const d = W.bolsa(), lida = () => Object.entries(W.vistos).some(([t, ms]) => /MISSÃO CONCLUÍDA/.test(t) && ms > 2050);
    for (const t1 = performance.now(); !lida() && performance.now() - t1 < 12000;) await W.espera(50);
    const r = { cedo, passou: G.Missions.idx === i + 1, ganhou: W.ganhou(a, d), vistos: W.vistos, hud: W.hud(), guardas: guardas.length }; W.dormir(); G.Boss.recomecar(); G.Alien.recomecar(); P.invulnUntil = 1e9; return r;
  }, i, cheia);
  /* "+3 kits médicos · +90 munição · +500 pts" → números, para comparar com a bolsa */
  const lido = txt => { const n = re => { const m = re.exec(txt); return m ? +(m[1] || 1) : 0; };
    return { kits: n(/\+(\d+) kits? médico/), granadas: /\+ granada/.test(txt) ? 1 : n(/\+(\d+) granadas/), carne: /\+ carne/.test(txt) ? 1 : n(/\+(\d+) carnes/), balas: n(/\+(\d+) munição/), pontos: n(/\+(\d+) pts/) }; };
  const QUER = [{ granadas: 2, pontos: 300 }, { kits: 3, balas: 90, pontos: 500 }, { armas: [3], pontos: 800 }, { pontos: 600 }, { pontos: 800 }, { carne: 6, pontos: 1000 }];
  const NOME = ['seis inimigos', 'base limpa', 'topo da Torre Nexus', 'Colosso', 'Visitante', 'uma noite inteira'];

  for (let i = 0; i < 6; i++) it(`missão ${i + 1}, ${NOME[i]}: o aviso diz o que entrou, com a bolsa vazia e com ela cheia`, async () => {
    for (const cheia of [false, true]) {
      const r = await missao(i, cheia), aviso = Object.entries(r.vistos).find(([t]) => /MISSÃO CONCLUÍDA/.test(t)) || ['(nenhum)', 0], diz = lido(aviso[0]);
      const g = r.ganhou;
      console.log(`      ${cheia ? 'cheia' : 'vazia'}: "${aviso[0]}" por ${(aviso[1] / 1000).toFixed(1)} s; ganhou ${JSON.stringify(g)}`);
      assert.ok(!r.cedo, 'cenário: a missão já estava cumprida'); assert.ok(r.passou, 'não concluiu'); assert.ok(aviso[1] >= 2000, `o aviso ficou ${aviso[1]} ms`);
      assert.deepEqual(diz, { kits: g.kits, granadas: g.granadas, carne: g.carne, balas: g.balas, pontos: g.pontos }, 'o aviso diz uma coisa e a bolsa ganhou outra'); assert.deepEqual(r.hud.tela, r.hud.jogo);
      if (!cheia) { const q = { kits: 0, granadas: 0, carne: 0, armas: [], ...QUER[i] }; assert.deepEqual([g.kits, g.granadas, g.carne, g.armas, g.pontos], [q.kits, q.granadas, q.carne, q.armas, q.pontos]); if (q.balas) assert.ok(g.balas >= q.balas); }
      if (i === 2) assert.match(aviso[0], cheia ? /munição/ : /BAZUCA/);
    }
  });

  /* quem mata os dois antes de subir a torre cumpre a 4 e a 5 em quadros seguidos: as
     duas dizem "+N pts", e para a fila da tela eram o mesmo aviso */
  it('duas missões cumpridas juntas: os dois avisos se leem, cada um com o nome dela', async () => {
    const r = await h.play(async () => {
      const W = window.__W, { G } = W; G.Missions.idx = 6; await W.espera(5000); W.limpa(false); W.zerarTela();
      G.Night.recomecar(); for (const k in G.MFlags) G.MFlags[k] = false;   // a noite do caso anterior ainda conta: sem isto a missão 6 se cumpre junto
      G.MFlags.colosso = G.MFlags.alien = true; G.Missions.idx = 3;
      for (const t0 = performance.now(); performance.now() - t0 < 6500;) await W.espera(50);
      const r = { idx: G.Missions.idx, vistos: W.vistos }; G.Missions.idx = 6; for (const k in G.MFlags) G.MFlags[k] = false; return r;
    });
    console.log('      ' + JSON.stringify(r)); assert.equal(r.idx, 5);
    assert.ok(tempo(r, /MISSÃO CONCLUÍDA.*Colosso.*600 pts/) >= 2000, JSON.stringify(r.vistos)); assert.ok(tempo(r, /MISSÃO CONCLUÍDA.*Visitante.*800 pts/) >= 2000, JSON.stringify(r.vistos));
  });

  /* quem abre a página com uma partida andando e joga SOLO recebe a cidade que cai:
     a missão pedia o topo de uma torre no chão, e a 4, a 5 e a 6 nunca vinham */
  it('com a torre no chão, a missão 3 pede as ruínas dela, e quem chega a pé leva a BAZUCA', async () => {
    const r = await h.play(async () => {
      const W = window.__W, { G, P } = W, S = G.Structures, C = S.city.center, texto = () => document.getElementById('missionText').textContent;
      G.Missions.idx = 6; W.por(C.x + 34, G.groundAt(C.x + 34, C.z + 3, 999), C.z + 3); W.limpa(); G.arsenal[3].locked = true; await W.espera(200);
      G.Missions.idx = 2; await W.espera(200); const pe = texto(); S.city.destroy(); await W.espera(300); W.zerarTela(); const chao = texto(), cedo = G.Missions.idx !== 2, a = W.bolsa();
      const parou = await W.andar(C.x + 8, C.z + 3, 1, 14000, () => G.Missions.idx !== 2), onde = Math.hypot(P.pos.x - C.x, P.pos.z - C.z);
      await W.quadro(); const d = W.bolsa(); await W.espera(2600); const r = { pe, chao, cedo, passou: G.Missions.idx === 3, parou, onde: +onde.toFixed(1), y: +(P.pos.y - G.heightAt(P.pos.x, P.pos.z)).toFixed(1), ganhou: W.ganhou(a, d), vistos: W.vistos, hud: W.hud() };
      G.Missions.idx = 6; S.city.restore(); return r;
    });
    console.log('      ' + JSON.stringify(r));
    assert.match(r.pe, /topo da TORRE NEXUS/); assert.match(r.chao, /ruínas da TORRE NEXUS/); assert.ok(!r.cedo, 'cumpriu de longe'); assert.ok(r.passou, `não concluiu a ${r.onde} m do centro`);
    assert.deepEqual([r.ganhou.armas, r.ganhou.pontos], [[3], 800]); assert.ok(tempo(r, /MISSÃO CONCLUÍDA.*BAZUCA/) >= 2000, JSON.stringify(r.vistos)); assert.deepEqual(r.hud.tela, r.hud.jogo);
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
