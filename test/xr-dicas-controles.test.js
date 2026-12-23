/* ================================================================
   DICAS DE CONTROLE NO HEADSET — "como eu corro? como troco de arma?"

   O dono, no aparelho (2026-08-30): "CADÊ O BOTÃO DE MIRA? COMO EU CORRO?
   CADÊ O BOTÃO DE CORRER? ... COMO TROCAR DE ARMA". Os verbos existiam e
   funcionavam (B troca, batente/clique corre, gatilho/grip mira) — o que não
   existia era qualquer lugar DENTRO da sessão que dissesse isso. O Touch não
   tem teclado impresso: sem dica, o jogador descobre por acidente ou não
   descobre. É o que o gênero faz nos primeiros segundos (Pavlov e Onward
   mostram o mapa de botões na primeira partida).

   O canal é o AVISO CENTRAL que já existe (js/xr/xrhud.js `mensagem`, o
   mesmo dos mísseis): nasce onde o jogador olha, 13,5° ACIMA da linha de
   mira, a 1 m — fora da linha de tiro por construção (H1/I3 já medidos em
   test/xr-aviso.test.js).

   O CONTRATO MUDOU (2026-12-23), a pedido do dono: "o onboarding do jogo é
   muito confuso". As quatro dicas passavam sozinhas, 3,2 s cada, começavam por
   MIRAR e nunca diziam andar, virar nem atirar. Agora é um passo por vez, na
   ordem de quem está aprendendo, e ele SÓ avança quando o jogador faz
   (js/primeirospassos.js). Por isso saíram daqui a lista em ordem de relógio e
   a contagem de dicas agendadas: não há mais agenda. O que era garantia
   continua: as perguntas do dono respondidas, nada repetido em JOGAR DE NOVO,
   e a mensagem do jogo inteira na tela, sem dica por cima.

   O QUE ESTE ARQUIVO MEDE, lendo o painel do mundo e movendo os controles do
   kit emulado:
     · o primeiro passo fica na tela enquanto o jogador não faz;
     · cada verbo feito no controle troca o passo, com o ✓ no meio;
     · TROCAR DE ARMA, CORRER e MIRAR (as perguntas literais do dono) estão lá;
     · JOGAR DE NOVO não repete o que já foi feito;
     · a mensagem do jogo dura o tempo pedido, sozinha, e só depois o passo volta.

   PORTA 3880.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const PORT = 3880;

/* sessão de VR no SOLO: o harness liga as bandeiras da partida online, e online
   os passos esperam o pouso */
async function subir() {
  const h = await bootEmVR(bootGame, { port: PORT, emJogo: false });
  await h.play(async () => {
    await window.__A.espera(600);
    window.__BR_active = false; window.__MP_active = false;
    const G = window.__game;
    G.player.invulnUntil = 1e9;
    window.__aviso = () => { const a = (G.XRHud.estado() || {}).aviso; return a && a.visivel && a.opacidade > 0.5 ? { texto: a.texto, dica: a.dica } : null; };
    // 8 s, menos que o teto de um passo: o próximo só chega a tempo se o anterior foi FEITO
    window.__ate = async (re, ms = 8000) => {
      let a = null;
      for (const t0 = performance.now(); performance.now() - t0 < ms;) { a = window.__aviso(); if (a && re.test(a.texto)) return a; await window.__A.espera(60); }
      throw new Error(`esperava ${re} no painel; está ${JSON.stringify(a)}`);
    };
  });
  return h;
}

describe('primeiros passos no headset', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await subir(); });
  after(async () => { if (h) await h.close(); });

  it('o primeiro passo ensina a virar, e fica até o jogador virar', async () => {
    const r = await h.play(async () => {
      window.__game.forceStart();
      const a = await window.__ate(/virar/);
      await window.__A.espera(5000);
      const b = window.__aviso();
      window.__A.stick('right', 1, 0); await window.__A.espera(600); window.__A.stick('right', 0, 0);
      const ok = await window.__ate(/✓/);
      const c = await window.__ate(/andar/);
      return { a, b, ok, c };
    });
    assert.match(r.a.texto, /analógico direito/);
    assert.equal(r.a.dica, true, 'o passo tem de sair como DICA: sobe da linha de mira e cede ao ADS');
    assert.equal(r.b && r.b.texto, r.a.texto, 'o passo avançou sozinho, sem o jogador virar');
    assert.match(r.c.texto, /analógico esquerdo/);
  });

  it('andar, atirar, mirar, recarregar, trocar de arma e correr: cada um pelo controle', async () => {
    const textos = await h.play(async () => {
      const A = window.__A, vistos = [];
      const aperta = async (mao, b, ms = 200) => { A.botao(mao, b, 1); await A.espera(ms); A.botao(mao, b, 0); };
      const passo = async (re, fazer) => { vistos.push((await window.__ate(re)).texto); await fazer(); };
      await passo(/andar/, async () => { A.stick('left', 0, -0.7); await A.espera(2600); A.stick('left', 0, 0); });
      await passo(/atirar/, () => aperta('right', 'trigger'));
      await passo(/mirar/, () => aperta('left', 'trigger', 1000));
      await passo(/recarregar/, () => aperta('left', 'y-button'));
      await passo(/trocar de arma/, () => aperta('right', 'b-button'));
      await passo(/correr/, async () => { A.stick('left', 0, -0.85); await aperta('left', 'thumbstick'); await A.espera(1500); A.stick('left', 0, 0); });
      await passo(/agacha/, () => aperta('right', 'a-button'));
      vistos.push((await window.__ate(/MISSÃO/)).texto);
      return vistos;
    });
    console.log('      ' + textos.join(' | '));
    assert.match(textos[7], /Elimine 6 inimigos/);
  });

  it('JOGAR DE NOVO na mesma sessão não repete os passos', async () => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, P = G.Passos;
      await window.__A.espera(9000 + 7000 + 1500);   // missão e radar saem no tempo de leitura
      const falta = P.falta('quest', 'solo'), antes = P.mostrados;
      MP.player.invulnUntil = 0; MP.player.health = 100; MP.player.armor = 0;
      MP.playerDamage(9999, null, { type: 'test' });
      await window.__A.espera(1000);
      G.restartMatch();
      G.XRUI.fechar();   // o painel da morte, que o botão dele fecharia: aberto, cala toda dica
      await window.__A.espera(3500);
      const a = window.__aviso();
      return { falta, antes, depois: P.mostrados, dead: MP.player.dead, painel: G.XRUI.aberto, dica: !!(a && a.dica) };
    });
    assert.equal(r.falta, false, 'os passos não terminaram: nada foi medido');
    assert.equal(r.dead, false, 'JOGAR DE NOVO não reviveu — o cenário não mediu o reinício');
    assert.equal(r.painel, false, 'com o painel aberto nenhuma dica sairia: nada foi medido');
    assert.equal(r.depois, r.antes, 'JOGAR DE NOVO repetiu os passos');
    assert.equal(r.dica, false);
  });

  /* Os gestos sem botão não eram ditos em lugar nenhum. A dica do kit vem com a
     ferida; e cada gesto, feito com a mão, é reconhecido (a leitura do jogo). */
  it('ferido, a dica diz como usar o kit; e os quatro gestos da mão esquerda são reconhecidos', async t => {
    const r = await h.play(async () => {
      const A = window.__A, G = window.__game, P = G.player, d = window.__xrEmulado, c = d.controllers.left;
      const gesto = async (x, y, z, ms = 250) => {
        c.position.set(d.position.x + x, d.position.y + y, d.position.z + z); await A.espera(250);
        A.botao('left', 'squeeze', 1); await A.espera(ms); A.botao('left', 'squeeze', 0); await A.espera(200);
      };
      d.quaternion.set(0, 0, 0, 1); c.quaternion.set(0, 0, 0, 1);
      G.inventory.medkits = 1; G.inventory.nades = 3;
      P.invulnUntil = 0; P.armor = 0; P.health = 100; window.__MP.playerDamage(65, null, { type: 'test' }); P.invulnUntil = 1e9;
      const pede = await window.__ate(/kit/);
      await gesto(-0.40, -0.72, 0.02);
      const ok = await window.__ate(/✓/, 3000);
      await gesto(-0.34, -0.12, -0.05);                       // ombro: granada
      G.switchWeapon(0); await A.espera(900); G.gun.mag = 5;
      await gesto(0, -0.45, -0.15, 500);                      // peito: pente
      await A.espera(4000);
      const R = d.controllers.right;                          // cano: 35 cm à frente da mão da arma
      R.position.set(d.position.x + 0.12, d.position.y - 0.3, d.position.z - 0.3); R.quaternion.set(0, 0, 0, 1); await A.espera(500);
      await gesto(0.12, -0.27, -0.65, 500);
      return { pede, ok: ok.texto, fatos: { ...G.Passos.fatos }, kits: G.inventory.medkits, nades: G.inventory.nades };
    });
    t.diagnostic(JSON.stringify(r));
    assert.match(r.pede.texto, /quadril \+ GRIP/);
    assert.equal(r.pede.dica, true);
    assert.equal(r.kits, 0, 'cenário: o gesto não gastou o kit');
    const { kits, granadas, pegouPente, duasMaos } = r.fatos;
    assert.deepEqual({ kits, granadas, pegouPente, duasMaos }, { kits: 1, granadas: 1, pegouPente: true, duasMaos: true });
  });
});

describe('a mensagem DO JOGO manda nos passos — mísseis não perdem pro tutorial',
  { skip: !CHROME && 'Chrome não encontrado' }, () => {
    let h;
    before(async () => { h = await subir(); });
    after(async () => { if (h) await h.close(); });

    it('com um passo na tela, o aviso da cidade entra na hora, dura o pedido e só depois o passo volta', async () => {
      /* Reinjetando (tirar o `calarPassos` de `centerMsg`), o passo volta por
         cima do aviso assim que o tempo dele no painel vence. */
      const AVISO = '⚠ MÍSSEIS SE APROXIMANDO DA CIDADE';
      const r = await h.play(async AVISO => {
        window.__game.forceStart();
        await window.__ate(/virar/);
        const vistos = [], t0 = performance.now();
        window.__MP.centerMsg(AVISO, 2500);
        /* no meio do aviso o jogador vira: o passo está feito, e nem o ✓ pode
           entrar por cima dos mísseis */
        setTimeout(() => window.__A.stick('right', 1, 0), 500);
        setTimeout(() => window.__A.stick('right', 0, 0), 1100);
        let ultimo;
        while (performance.now() - t0 < 5000) {
          await window.__A.espera(80);
          const a = window.__aviso(), txt = a ? a.texto : null;
          if (txt !== ultimo) { vistos.push({ t: Math.round(performance.now() - t0), txt }); ultimo = txt; }
        }
        return vistos;
      }, AVISO);
      console.log('      ' + r.map(v => `${v.t}ms=${v.txt === null ? '(nada)' : JSON.stringify(v.txt)}`).join(' | '));
      assert.equal(r[0].txt, AVISO, 'o aviso da cidade não entrou na hora');
      const some = r[1];
      assert.ok(some && some.txt === null && some.t >= 2100 && some.t <= 3300,
        `o aviso tinha de ficar ~2,5 s, sozinho: ${JSON.stringify(some)}`);
      assert.ok(r.slice(2).some(v => v.txt && /andar/.test(v.txt)), 'o passo seguinte não veio depois do aviso');
    });
  });
