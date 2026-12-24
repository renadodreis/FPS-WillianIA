/* ================================================================
   QA — ONBOARDING DE SOBREVIVÊNCIA, SÓ EM SOLO VR (P0 item 5 da missão).

   O PEDIDO: "Crie um perfil de onboarding somente para desenvolvimento/solo
   VR, claramente isolado e desativado fora desse contexto. Garanta proteção
   inicial suficiente, dano recebido reduzido e entrada gradual de inimigos.
   Como aceite inicial: pelo menos 15s sem dano [...] no máximo dois
   atacantes próximos durante o primeiro minuto."

   O teto de dois virou regra do jogo inteiro em 2026-12-23 (js/mente.js,
   test/ritmo-solo). O que sobra daqui é a GRAÇA de 15 s, que só liga quando
   o game.js chama `Skeletons.iniciarOnboarding()` — e isso só pode
   acontecer em solo (`!__MP_active`, `!__BR_active`) dentro de sessão XR.

   POR QUE NÃO USA `G.tick()`: a suíte de esqueletos já documentou a
   armadilha — `tick` acorda os 12 soldados de `js/enemies.js`, que atiram à
   distância e contaminam a medição de dano com uma causa que não é a que
   este teste mede. Segue o mesmo padrão de test/skeletons.test.js: dirige
   `Skeletons.update(dt, t)` DIRETO, e usa `G.forceStart()`/reset manual de
   `state.started` só para o teste de FIAÇÃO (quando o game.js liga o
   onboarding), que não entra em loop nenhum.

   COMO EVITA MEDIR PROXY: em vez de confiar na distância natural de spawn
   (90–460 m, que sozinha já dá ~29 s de folga e esconderia o defeito por
   acidente — família 9 do CLAUDE.md), o setup TELEPORTA os esqueletos para
   2 m do jogador — pior caso, construção de cenário, não medição. A régua
   que decide é sempre `player.health` e o estado real de movimento/ataque,
   nunca a distância de spawn ou uma bandeira que o próprio código inventa.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

async function instalarSondas(h) {
  await h.page.evaluate(() => {
    window.__ONB = {
      empilhar(G) {
        const list = G.Skeletons.list;
        const P = window.QA.MP.player.pos;
        for (let i = 0; i < list.length; i++) {
          const sk = list[i];
          sk.alive = true;
          sk.hp = 90;
          sk.attacking = false;
          sk.attackT = 0;
          sk.attackHit = false;
          sk.hitT = 0;
          sk.respawnT = 0;
          const a = (i / list.length) * Math.PI * 2;
          sk.group.position.set(P.x + Math.cos(a) * 2, P.y, P.z + Math.sin(a) * 2);
        }
      },
      /* Distâncias DIFERENTES e conhecidas (não o mesmo raio pra todos), pra
         a ordem de "quem é o mais próximo" ficar determinística — é essa
         ordem que `ativosPermitidos` usa pra decidir quem persegue. */
      espalharDistancias(G, dists) {
        const list = G.Skeletons.list;
        const P = window.QA.MP.player.pos;
        for (let i = 0; i < list.length; i++) {
          const sk = list[i];
          sk.alive = true;
          sk.hp = 90;
          sk.attacking = false;
          sk.attackT = 0;
          sk.attackHit = false;
          sk.hitT = 0;
          sk.respawnT = 0;
          const a = (i / list.length) * Math.PI * 2;
          const d = dists[i];
          sk.group.position.set(P.x + Math.cos(a) * d, P.y, P.z + Math.sin(a) * d);
        }
      },
      /* "ativo" pelo COMPORTAMENTO real (andou de verdade em direção ao
         jogador), não por uma bandeira interna do módulo sob teste. */
      andou(sk, antesX, antesZ) {
        return Math.hypot(sk.group.position.x - antesX, sk.group.position.z - antesZ) > 0.01;
      },
      /* Roda `passos` chamadas diretas de `Skeletons.update`, colhendo o pior
         caso de "quantos esqueletos ativos ao mesmo tempo" e o instante do
         1º dano. */
      medir(G) {
        const S = G.Skeletons, P = window.QA.MP.player;
        const vidaInicial = P.health;
        let primeiroDanoEm = null;
        let maxAtivosSimultaneos = 0;
        const dt = 1 / 60;
        const passos = Math.round(90 / dt); // 90 s simulados, direto no módulo
        for (let i = 0; i < passos; i++) {
          S.update(dt, i * dt);
          const t = (i + 1) * dt;
          if (primeiroDanoEm === null && P.health < vidaInicial) primeiroDanoEm = t;
          let ativos = 0;
          for (const sk of S.list) {
            if (!sk.alive) continue;
            // "ativo" = perseguindo/engajando de verdade — medido pelo
            // COMPORTAMENTO (ataque em curso ou já dentro do alcance de
            // perigo), nunca por uma bandeira interna que o próprio código
            // sob teste poderia inventar.
            if (sk.attacking || sk.targetDistance < 1.6) ativos++;
          }
          if (ativos > maxAtivosSimultaneos) maxAtivosSimultaneos = ativos;
        }
        return { primeiroDanoEm, maxAtivosSimultaneos };
      },
    };
  });
}

describe('onboarding de inimigos — comportamento (Skeletons.update direto)',
  { skip: !CHROME && 'Chrome não encontrado' }, () => {
    let h;
    before(async () => { h = await bootGame({ port: 3864 }); await instalarSondas(h); });
    after(async () => { if (h) await h.close(); });

    it('com onboarding ligado: 15s sem dano e no máx 2 esqueletos ativos no 1º minuto', async () => {
      const r = await h.play(() => {
        const G = window.__game;
        window.QA.reset(30, 30);
        G.Skeletons.iniciarOnboarding();
        window.__ONB.empilhar(G);
        return window.__ONB.medir(G);
      });
      assert.ok(r.primeiroDanoEm === null || r.primeiroDanoEm >= 15,
        `tomou dano em ${r.primeiroDanoEm}s — o pedido é pelo menos 15s de graça no onboarding`);
      assert.ok(r.maxAtivosSimultaneos <= 2,
        `${r.maxAtivosSimultaneos} esqueletos ativos ao mesmo tempo — o teto pedido é 2`);
    });

    /* ATÉ 2026-12-23 este caso cobrava o contrário ("sem onboarding mais de 2
       devem perseguir juntos"): o teto era só do primeiro minuto em VR. O dono
       jogou e disse "vai vindo em enxames, já está ficando chato", e o teto
       virou regra do jogo inteiro (js/mente.js). O que o onboarding dá a mais é
       a graça de 15 s. */
    it('sem onboarding: não há graça, mas o teto de 2 continua', async () => {
      const r = await h.play(() => {
        const G = window.__game;
        window.QA.reset(30, 30);
        for (let i = 0; i < 20 * 60; i++) G.Skeletons.update(1 / 60, i / 60); // gasta a graça do caso anterior
        window.__ONB.empilhar(G);
        window.QA.MP.player.health = 100;
        return window.__ONB.medir(G);
      });
      assert.ok(r.primeiroDanoEm !== null && r.primeiroDanoEm < 15, `sem graça, o 1º golpe saiu em ${r.primeiroDanoEm} s`);
      assert.ok(r.maxAtivosSimultaneos <= 2, `${r.maxAtivosSimultaneos} esqueletos ativos ao mesmo tempo`);
    });

    it('matar os 2 da vez abre a vaga: outro entra, e nunca são três', async () => {
      const r = await h.play(() => {
        const G = window.__game, S = G.Skeletons, P = window.QA.MP.player, dt = 1 / 60;
        window.QA.reset(30, 30);
        window.__ONB.espalharDistancias(G, [5, 6, 7, 8, 9, 10, 11]);
        for (const sk of S.list) sk.damage(1);            // todos sabem do jogador
        let t = 0, max = 0;
        const naVez = () => S.list.filter(sk => sk.alive && (sk.attacking || sk.mente.vez));
        const ate = (s, fim) => { for (let i = 0; i < s / dt; i++) { P.health = 100; S.update(dt, t += dt); max = Math.max(max, naVez().length); if (fim()) return i * dt; } return -1; };
        const passos = [];
        for (let k = 0; k < 3; k++) {
          const em = ate(20, () => S.list.some(sk => sk.attacking));
          const v = naVez(); for (const sk of v) sk.damage(999);
          passos.push({ em, mortos: v.length, visiveis: v.filter(sk => sk.alive || sk.group.visible).length });
        }
        return { max, passos };
      });
      assert.ok(r.max <= 2, `${r.max} na vez ao mesmo tempo`);
      for (const p of r.passos) {
        assert.ok(p.em >= 0 && p.mortos >= 1, `a vaga abriu e ninguém entrou em 20 s: ${JSON.stringify(r.passos)}`);
        assert.equal(p.visiveis, 0, 'morto continua em pé');
      }
    });
  });

describe('onboarding de inimigos — fiação (quando o game.js liga)',
  { skip: !CHROME && 'Chrome não encontrado' }, () => {
    let h;
    before(async () => { h = await bootGame({ port: 3866, autoStart: false, online: false }); });
    after(async () => { if (h) await h.close(); });

    it('só chama Skeletons.iniciarOnboarding em solo VR — nunca em desktop nem em multiplayer', async () => {
      const r = await h.play(() => {
        const G = window.__game, R = window.__MP.renderer;
        R.setAnimationLoop(null);
        let chamou = 0;
        const original = G.Skeletons.iniciarOnboarding;
        G.Skeletons.iniciarOnboarding = (...a) => { chamou++; return original.apply(G.Skeletons, a); };

        function cenario(xrPresente, mpAtivo) {
          G.state.started = false;
          window.__MP_active = mpAtivo;
          R.xr.isPresenting = xrPresente;
          chamou = 0;
          G.forceStart();
          return chamou;
        }

        const desktop = cenario(false, false);
        const multiplayerVR = cenario(true, true);
        const soloVR = cenario(true, false);

        G.Skeletons.iniciarOnboarding = original;
        R.xr.isPresenting = false;
        window.__MP_active = false;
        R.setAnimationLoop(() => G.tick());
        return { desktop, multiplayerVR, soloVR };
      });
      assert.equal(r.desktop, 0, 'chamou iniciarOnboarding fora de VR — vazou pro desktop');
      assert.equal(r.multiplayerVR, 0, 'chamou iniciarOnboarding em multiplayer — vazou pro modo online');
      assert.equal(r.soloVR, 1, 'não chamou iniciarOnboarding em solo VR — o caso que deveria ligar');
    });

    /* RELATO DO DONO NO APARELHO, 2026-08-30, verbatim: "quando renasço
       continuo cercado de inimigos... mesmos problemas ao entrar no modo
       VR" — depois de morrer e clicar JOGAR DE NOVO, a graça nunca mais
       volta. Causa: `restartMatch()` (game.js) chama `resetarPartida()` e
       liga `state.started` direto — NUNCA passa por `startGame()`, que é o
       ÚNICO call site de `iniciarOnboarding()`. O caso acima só prova a
       PRIMEIRA entrada; este prova a RETOMADA, que é o caminho que o IWER
       nunca exercitou (nenhum teste desta sessão clicava JOGAR DE NOVO em
       solo VR e conferia o onboarding). */
    it('JOGAR DE NOVO em solo VR rearma a graça — a segunda entrada não pode ficar sem proteção',
      async () => {
        const r = await h.play(() => {
          const G = window.__game, R = window.__MP.renderer;
          R.setAnimationLoop(null);
          let chamou = 0;
          const original = G.Skeletons.iniciarOnboarding;
          G.Skeletons.iniciarOnboarding = (...a) => { chamou++; return original.apply(G.Skeletons, a); };

          window.__MP_active = false;
          R.xr.isPresenting = true;
          G.state.started = false;
          chamou = 0;
          G.forceStart();
          const naPrimeiraEntrada = chamou;

          // morre e clica JOGAR DE NOVO — sem sair da sessão, sem voltar ao menu
          window.QA.MP.player.health = 0;
          chamou = 0;
          G.restartMatch();
          const noRetry = chamou;

          G.Skeletons.iniciarOnboarding = original;
          R.xr.isPresenting = false;
          window.__MP_active = false;
          R.setAnimationLoop(() => G.tick());
          return { naPrimeiraEntrada, noRetry };
        });
        assert.equal(r.naPrimeiraEntrada, 1, 'a primeira entrada não ligou a graça — pré-condição do caso quebrada');
        assert.equal(r.noRetry, 1,
          'JOGAR DE NOVO não rearmou a graça — depois da 1ª morte o jogador nunca mais tem proteção inicial');
      });
  });
