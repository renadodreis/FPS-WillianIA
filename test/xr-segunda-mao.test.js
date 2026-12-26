/* ================================================================
   QA — A SEGUNDA MÃO SÓ PEGA A ARMA QUANDO O JOGADOR APERTA, E SOLTA QUANDO
   ELE SOLTA (sessão imersiva emulada, controles e poses reais do runtime).

   O DEFEITO. O apoio engatava a 0,20 m da linha do cano SEM botão, e a
   distância de soltar era medida contra a arma já girada pela própria mão —
   nunca crescia. Passar a mão esquerda perto do cano e baixá-la levava a arma
   junto: 104° com a mão no peito, 72° olhando o pulso.

   A MEDIDA é o ângulo do cano DESENHADO (nó `muzzle`) contra o raio do
   controle direito: com a mão esquerda sem apertar nada ele tem de ser o
   mesmo de antes, em qualquer lugar por onde ela passe.
   ================================================================ */
'use strict';
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');
const { instalarMaos } = require('./helpers/maosxr');

const PORT = 27960;
const LUGARES = {
  'peito': [0, -0.45, -0.15], 'pulso diante do olho': [-0.08, -0.15, -0.30],
  'ombro da granada': [-0.34, -0.12, -0.05], 'cintura': [-0.25, -0.75, 0],
  'lado do corpo': [-0.35, -0.80, 0.10], 'para o lado': [-0.60, -0.40, -0.30],
};

describe('a segunda mão na arma é intenção do jogador', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: PORT });
    await h.play(instalarMaos);
    await h.play(async () => { await window.__V.esp(1200); });
  });
  after(async () => { if (h) await h.close(); });
  beforeEach(async () => { await h.play(async () => {
    window.__game.XRArma.prefs && (window.__game.XRArma.prefs.apoio = 'manter');
    const g = window.__game.gun; g.reloading = false; g.mag = g.magSize; g.reserve = 90;
    window.__game.inventory.nades = 3;
    await window.__V.descanso(); }); });

  it('sem apertar, a mão passa pelo cano e vai a seis lugares: a arma não sente', async () => {
    const r = await h.play(async lugares => {
      const V = window.__V, G = window.__game, out = {};
      for (const [nome, o] of Object.entries(lugares)) {
        await V.descanso();
        const base = V.desvio(); let pior = 0, duas = false, perto = 9;
        const ver = () => { pior = Math.max(pior, Math.abs(V.desvio() - base)); duas = duas || G.XRArma.duasMaos();
          perto = Math.min(perto, G.XRArma.gripEsquerdo().dApoio); };
        const g = V.guarda(0.30).sub(V.cabeca()).toArray();
        await V.levar('left', g, 12, 25, ver); await V.levar('left', o, 16, 25, ver); ver();
        out[nome] = { pior: +pior.toFixed(2), duas, perto: +perto.toFixed(3) };
      }
      return out;
    }, LUGARES);
    console.log('      ' + JSON.stringify(r));
    for (const [nome, v] of Object.entries(r)) {
      assert.ok(v.perto < 0.10, `${nome}: a mão nem chegou ao cano (${v.perto} m) — nada foi exercitado`);
      assert.ok(v.pior < 1, `${nome}: sem apertar nada, a mão esquerda girou a arma ${v.pior}°`);
      assert.equal(v.duas, false, `${nome}: a arma engatou na mão esquerda sem botão`);
    }
  });

  /* SOLTAR NÃO DEVOLVE MAIS SOZINHO (2026-12-24). Este caso cobrava a arma no rumo do
     pulso 0,42 s depois do botão, com o pulso PARADO — ou seja, cobrava o tranco: quem
     vira 30° com as duas mãos e solta via o cano voltar 12° sem ter mexido a mão. Hoje
     a arma fica onde estava e o próprio pulso, ao se mexer, a traz de volta. */
  it('apertar no guarda-mão pega sem salto; a mão aponta 1:1; soltar deixa a arma lá e o pulso a traz de volta', async () => {
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game, T = window.__MP.THREE;
      const cano = () => new T.Vector3(...G.direcaoDoCano());
      const graus = (a, b) => a.angleTo(b) * 180 / Math.PI;
      /* a mão PÁRA no guarda-mão antes do aperto: `por` a põe lá num quadro só (dezenas de m/s),
         e mão ainda chegando não gira a arma, de propósito (test/xr-arma-segura.test.js) */
      V.por('left', V.guarda(0.32)); await V.quadros(3); await V.esp(300);
      const antes = cano(), semBotao = G.XRArma.duasMaos();
      V.grip(1); await V.quadros(4);
      const pegou = G.XRArma.duasMaos(), salto = graus(antes, cano());
      const p = V.mundo('right'), m0 = V.mundo('left').sub(p), c0 = cano();
      V.por('left', V.mundo('left').add(new T.Vector3(-0.09, 0.03, 0))); await V.quadros(4);
      const pedido = graus(m0, V.mundo('left').sub(p)), girou = graus(c0, cano());
      V.grip(0); await V.quadros(3);
      const soltou = !G.XRArma.duasMaos();
      const c1 = cano(); await V.esp(420);
      const ficou = graus(c1, cano());
      for (let k = 1; k <= 48; k++) { V.girar('right', 0, 0.5 * Math.sin(k / 48 * 2 * Math.PI)); await V.esp(25); }
      V.girar('right', 0, 0); await V.esp(420);
      return { semBotao, pegou, salto, pedido, girou, soltou, ficou, resto: graus(antes, cano()) };
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.semBotao, false, 'engatou antes do aperto');
    assert.equal(r.pegou, true, 'a mão está no guarda-mão, o jogador apertou e a arma não pegou');
    assert.ok(r.salto < 0.5, `pegar com a segunda mão deu ${r.salto.toFixed(2)}° de salto na mira`);
    assert.ok(r.pedido > 10, `a mão só girou ${r.pedido.toFixed(1)}°: nada exercitado`);
    assert.ok(Math.abs(r.girou - r.pedido) < 1, `a mão girou ${r.pedido.toFixed(1)}° e o cano ${r.girou.toFixed(1)}°`);
    assert.equal(r.soltou, true, 'soltou o botão e a arma continuou na mão esquerda');
    assert.ok(r.ficou < 1, `com o pulso parado, soltar girou o cano ${r.ficou.toFixed(2)}°`);
    assert.ok(r.resto < 1, `o pulso foi e voltou 29° para cada lado e a arma ainda está ${r.resto.toFixed(2)}° fora do controle`);
  });

  it('segurando e levando a mão embora, a arma solta — e não fica apontada para trás', async () => {
    const r = await h.play(async lugares => {
      const V = window.__V, G = window.__game, out = {};
      for (const nome of ['peito', 'lado do corpo', 'ombro da granada']) {
        await V.descanso();
        const base = V.desvio();
        V.por('left', V.guarda(0.30)); await V.quadros(3); V.grip(1); await V.quadros(3);
        const pegou = G.XRArma.duasMaos(), nades = G.inventory.nades; let pior = 0;
        await V.levar('left', lugares[nome], 20, 25, () => { pior = Math.max(pior, Math.abs(V.desvio() - base)); });
        await V.esp(400);
        out[nome] = { pegou, pior: +pior.toFixed(1), fim: +Math.abs(V.desvio() - base).toFixed(2),
          duas: G.XRArma.duasMaos(), nades: nades - G.inventory.nades, recarga: G.gun.reloading };
      }
      return out;
    }, LUGARES);
    console.log('      ' + JSON.stringify(r));
    for (const [nome, v] of Object.entries(r)) {
      assert.equal(v.pegou, true, `${nome}: o cenário não pegou a arma`);
      assert.equal(v.duas, false, `${nome}: a mão foi embora e a arma continuou nela`);
      assert.ok(v.pior < 60, `${nome}: a arma foi arrastada ${v.pior}° antes de soltar`);
      assert.ok(v.fim < 1, `${nome}: a arma parou ${v.fim}° fora do controle`);
      assert.equal(v.nades, 0, `${nome}: o aperto de apoio virou granada no caminho`);
      assert.equal(v.recarga, false, `${nome}: o aperto de apoio virou recarga no caminho`);
    }
  });

  it('recolher a arma ao peito com as duas mãos não recarrega; apertar LÁ recarrega', async () => {
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game;
      G.gun.mag = 20;
      V.por('left', V.guarda(0.30)); await V.quadros(3); V.grip(1); await V.quadros(4);
      const pegou = G.XRArma.duasMaos(); let recarregou = false, soltou = false, dMin = 9;
      // as duas mãos recuam JUNTAS até a esquerda entrar na zona do peito
      const d0 = V.mundo('right').sub(V.cabeca()), e0 = V.mundo('left').sub(V.cabeca());
      for (let i = 1; i <= 24; i++) {
        const k = i / 24, f = [-0.06 * k, -0.06 * k, 0.40 * k];
        V.por('right', V.dePe([d0.x + f[0], d0.y + f[1], d0.z + f[2]]));
        V.por('left', V.dePe([e0.x + f[0], e0.y + f[1], e0.z + f[2]]));
        await V.esp(25);
        dMin = Math.min(dMin, G.XRArma.gripEsquerdo().dPeito);
        recarregou = recarregou || G.gun.reloading; soltou = soltou || !G.XRArma.duasMaos();
      }
      await V.esp(300); recarregou = recarregou || G.gun.reloading;
      V.grip(0); await V.descanso(); G.gun.mag = 20;
      V.por('left', V.dePe([0, -0.45, -0.15])); await V.quadros(4);
      V.grip(1); await V.esp(150); V.grip(0);
      return { pegou, dMin, recarregou, soltou, la: G.gun.reloading };
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.pegou, true);
    assert.ok(r.dMin < 0.22, `a mão não entrou na zona do peito (${r.dMin.toFixed(3)} m): nada exercitado`);
    assert.equal(r.recarregou, false, 'recolher a arma ao peito, com o grip que já vinha apertado, recarregou');
    assert.equal(r.soltou, false, 'recolher a arma ao peito soltou a segunda mão');
    assert.equal(r.la, true, 'o complementar: apertar DENTRO da zona do peito tinha de recarregar');
  });

  it('o mesmo aperto não vira granada: chegar ao ombro já apertado não gasta nada; apertar lá gasta uma', async () => {
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game, n0 = G.inventory.nades;
      V.por('left', V.dePe([-0.60, -0.40, -0.30])); await V.quadros(3); V.grip(1); await V.quadros(3);
      await V.levar('left', [-0.34, -0.12, -0.05], 12); await V.esp(200);
      const chegando = n0 - G.inventory.nades;
      V.grip(0); await V.esp(150); V.grip(1); await V.esp(150); V.grip(0); await V.esp(150);
      return { chegando, la: n0 - G.inventory.nades };
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.chegando, 0, 'o grip que já vinha apertado gastou uma granada ao passar pelo ombro');
    assert.equal(r.la, 1, 'apertar no ombro tinha de gastar UMA granada');
  });

  it('a mão no guarda-mão fecha a porta do agarre ANTES do aperto (o direto dispara no 1º quadro)', async () => {
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game;
      const longe = G.XRArma.gripOcupado();
      V.por('left', V.guarda(0.30)); await V.quadros(3);
      const args = []; const u = G.XRInterage.update;
      G.XRInterage.update = a => { const g = Array.from(a.fontes).find(f => f.handedness === 'left');
        args.push([!!g.gamepad.buttons[1].pressed, a.apoiando]); return u(a); };
      V.grip(1); await V.quadros(5); V.grip(0); G.XRInterage.update = u;
      return { longe, primeiro: args.find(a => a[0]) };
    });
    assert.equal(r.longe, false, 'longe de tudo a porta tem de estar aberta');
    assert.ok(r.primeiro, 'o aperto não chegou à interação');
    assert.equal(r.primeiro[1], true, 'no 1º quadro do aperto a mão que ia segurar a arma podia abrir um baú');
  });

  /* aqui se prova a fiação: `emulatedPosition` sai do XRFrame da sessão. O emulador diz
     sempre `true`: o caso lhe faz dizer que vê as mãos, e deixa assim, porque aparelho que
     já viu e passa a adivinhar é o próprio defeito, e valeria nos casos seguintes */
  it('o aparelho perde a mão de vista e adivinha 6 cm errado: o cano não vai junto', async () => {
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game, T = window.__MP.THREE, out = {};
      const cano = () => new T.Vector3(...G.direcaoDoCano()), P = window.XRFrame.prototype, pega = P.getPose;
      let adivinha = false;
      P.getPose = function (...a) { const p = pega.apply(this, a); return p && { transform: p.transform, emulatedPosition: adivinha }; };
      for (const cego of [false, true]) {
        await V.descanso();
        V.por('left', V.guarda(0.30)); await V.quadros(3); await V.esp(300); V.grip(1); await V.quadros(4); await V.esp(300);
        const c0 = cano(), p0 = V.mundo('left'); let pior = 0;
        adivinha = cego; await V.quadros(2);
        for (let k = 1; k <= 10; k++) { V.por('left', p0.clone().add(new T.Vector3(-0.006 * k, 0, 0))); await V.esp(25); pior = Math.max(pior, c0.angleTo(cano()) * 180 / Math.PI); }
        const duas = G.XRArma.duasMaos();
        adivinha = false; V.grip(0); await V.quadros(3);
        out[cego ? 'cego' : 'vendo'] = { pior: +pior.toFixed(2), duas };
      }
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.vendo.duas && r.cego.duas, 'o cenário não segurou com as duas mãos');
    assert.ok(r.vendo.pior > 6, `vendo a mão, o cano só girou ${r.vendo.pior}°: nada exercitado`);
    assert.ok(r.cego.pior < 1, `sem ver a mão, o cano girou ${r.cego.pior}°`);
  });

  it('olhar o pulso acende o painel, venha a mão de onde vier (4 de 4)', async () => {
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game, T = window.__MP.THREE, dev = window.__xrEmulado, out = [];
      for (const de of ['cano', 'lado', 'cano', 'lado']) {
        await V.descanso();
        if (de === 'cano') await V.levar('left', V.guarda(0.30).sub(V.cabeca()).toArray(), 10);
        await V.levar('left', [-0.10, -0.22, -0.34], 12);
        // a cabeça desce até o painel, como quem consulta um relógio
        const alvo = V.mundo('left').sub(V.cabeca()).normalize();
        const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, -1), alvo);
        dev.quaternion.set(q.x, q.y, q.z, q.w);
        await V.esp(900);
        out.push([de, G.XRHud.estado().visivel.pulso, G.XRArma.duasMaos()]);
      }
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.deepEqual(r.map(x => x[1]), [true, true, true, true], 'o painel do pulso não acendeu: ' + JSON.stringify(r));
  });

  it('ALTERNAR: um toque pega, a mão solta o dedo, outro toque larga', async () => {
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game, E = G.XRArma;
      E.prefs.apoio = 'alternar';
      const toque = async () => { V.grip(1); await V.quadros(4); V.grip(0); await V.quadros(4); };
      V.por('left', V.guarda(0.30)); await V.quadros(3);
      await toque(); const pegou = E.duasMaos(), porta = E.gripOcupado();
      await V.esp(500); const segue = E.duasMaos();
      await toque(); const largou = !E.duasMaos();
      await toque(); const denovo = E.duasMaos();
      const base = V.desvio();
      await V.levar('left', [-0.35, -0.80, 0.10], 16); await V.esp(400);
      const saiu = !E.duasMaos(), fim = Math.abs(V.desvio() - base);
      E.prefs.apoio = 'manter';
      return { pegou, porta, segue, largou, denovo, saiu, fim };
    });
    console.log('      ' + JSON.stringify(r));
    assert.deepEqual([r.pegou, r.porta, r.segue, r.largou, r.denovo, r.saiu], Array(6).fill(true), JSON.stringify(r));
    assert.ok(r.fim < 1.5, `largando pela distância a arma parou ${r.fim.toFixed(2)}° fora`);
  });
});
