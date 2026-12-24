/* ================================================================
   QA — O PAINEL DE SESSÃO DENTRO DO HEADSET (IWER, sessão imersiva real).

   O QUE ESTÁ SENDO COBRADO. O menu, as opções e a pausa deste jogo são DOM, e
   DOM não é desenhado dentro de uma sessão `immersive-vr`. O resultado medido
   no critério F5/I4 do docs/vr/criterio-aaa.md: entrar em VR começava a
   partida à força porque não havia outro estado alcançável, e não existia
   caminho de volta. A preferência de giro existia em API
   (`XR.giro.preferir(...)`) e não tinha tela — só dava pra trocar pelo
   console, o que reprova o critério A2.

   COMO ESTE ARQUIVO EVITA MEDIR A SI MESMO. O módulo ainda não está fiado no
   game.js (o wiring vai no relatório). Então o teste instala UM condutor —
   uma cadeia de `session.requestAnimationFrame` que chama `update()` uma vez
   por frame, exatamente como o wiring vai chamar — e depois **só observa**:
   aperta botão de verdade pelo `window.__A`, espera TEMPO de verdade e LÊ o
   estado. Nenhuma asserção chama a função sob teste, que é como o efeito
   contaria duas vezes.

   E as ações de jogo entram por injeção, como o módulo foi desenhado: PAUSAR
   e RETOMAR são o `setPaused` DE VERDADE do game.js (escritor único de
   `state.paused`), então "pausar pausa mesmo" é medido no produto — em metros
   que o jogador não andou. RECENTRAR e SAIR são contadores, porque o que o
   módulo promete ali é chamar a ação uma vez.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const PORT = 3440;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mediana = xs => {
  const s = xs.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/* Ferramentas na página. `page.evaluate` com string ignora os argumentos, por
   isso tudo é função normal instalada em `window.__U` (mesmo motivo do
   `window.__A` do test/helpers/iwer.js). */
async function instalarFerramentas() {
  const G = window.__game, MP = window.__MP, T = MP.THREE;

  /* O PAINEL DO JOGO, não uma cópia. Enquanto o game.js não tinha fiação, este
     arquivo criava a própria instância e a conduzia com um laço próprio — era a
     única forma de haver o que medir. Com a fiação aplicada isso vira defeito:
     passam a existir DOIS painéis na cena reagindo ao mesmo apontar, e o clique
     em "GIRO" alterna o valor duas vezes e volta ao original. O teste mediu a
     briga entre as duas instâncias, não o produto.

     Segunda vez que essa armadilha aparece nesta frente (a primeira foi um
     andaime que conduzia o giro e fazia 60°/s virar 117,9°). Andaime que
     duplica o produto mede a si mesmo. */
  window.__UI = G.XRUI;
  window.__conta = { recentrar: 0, sair: 0, reaparecer: 0 };

  /* Sem condutor: quem chama `update()` uma vez por frame é o game.js. O
     "andou frame?" sai do contador do próprio renderer — encadear
     `requestAnimationFrame` aqui morria em três frames quando outro caminho
     também agendava, e um contador que para vira falso negativo. */
  window.__drv = {
    pausado: false,
    get frames() { return MP.renderer.info.render.frame; },
  };

  const v3 = a => new T.Vector3(a[0], a[1], a[2]);

  window.__U = {
    estado: () => window.__UI.estado(),
    painelNaCena: () => !!MP.scene.getObjectByName('xrUiPainel'),
    olho: () => {
      MP.camera.updateWorldMatrix(true, false);
      return MP.camera.getWorldPosition(new T.Vector3()).toArray();
    },
    /* frente HORIZONTAL da cabeça, em coordenada de MUNDO (em XR o quaternion
       local da câmera é a cabeça relativa ao rig e não serve) */
    frente: () => {
      MP.camera.updateWorldMatrix(true, false);
      const q = MP.camera.getWorldQuaternion(new T.Quaternion());
      const f = new T.Vector3(0, 0, -1).applyQuaternion(q);
      f.y = 0;
      return f.normalize().toArray();
    },
    /* gira a CABEÇA (o headset), que é o que o jogador faz de verdade */
    cabecaYaw: g => {
      const dev = window.__xrEmulado;
      dev.quaternion.set(0, Math.sin(g * Math.PI / 360), 0, Math.cos(g * Math.PI / 360));
    },
    /* põe a mão numa pose confortável e aponta pra um ponto do MUNDO.
       `dev.controllers[*]` vive no espaço de referência = o rig. */
    apontar: (qual, alvoMundo) => {
      const dev = window.__xrEmulado, rig = G.XR.rig;
      rig.updateWorldMatrix(true, false);
      MP.camera.updateWorldMatrix(true, false);
      const cab = MP.camera.getWorldPosition(new T.Vector3());
      const mao = new T.Vector3(cab.x + (qual === 'left' ? -0.22 : 0.22), cab.y - 0.35, cab.z);
      const m = new T.Matrix4().lookAt(mao, v3(alvoMundo), new T.Vector3(0, 1, 0));
      const q = new T.Quaternion().setFromRotationMatrix(m);
      const p = mao.clone();
      rig.worldToLocal(p);
      q.premultiply(rig.getWorldQuaternion(new T.Quaternion()).invert());
      dev.controllers[qual].position.set(p.x, p.y, p.z);
      dev.controllers[qual].quaternion.set(q.x, q.y, q.z, q.w);
    },
    async menu() {
      window.__A.botao('right', 'thumbstick', 1);
      await window.__A.espera(150);
      window.__A.botao('right', 'thumbstick', 0);
      await window.__A.espera(200);
    },
    async clique(qual) {
      window.__A.botao(qual || 'right', 'trigger', 1);
      await window.__A.espera(150);
      window.__A.botao(qual || 'right', 'trigger', 0);
      await window.__A.espera(200);
    },
    linha: id => (window.__UI.estado().linhas || []).find(l => l.id === id) || null,
    pos: () => { const p = MP.player.pos; return [p.x, p.y, p.z]; },
    prefsGiro: () => G.XR.giro.prefs,
    salvo: () => { try { return JSON.parse(window.localStorage.getItem('callofai_vr') || '{}'); } catch { return {}; } },
    pausado: () => G.state.paused,
    /* CUSTO EM DRAW CALLS, POR DIFERENÇA PAREADA. A cena está viva e a
       contagem oscila vários calls entre frames: medir "aberto" e "fechado" em
       janelas separadas por segundos mistura o custo da UI com a deriva do
       mundo. Aqui as duas leituras ficam a ~150 ms uma da outra e o que sai é
       a MEDIANA das diferenças. */
    async custo(n) {
      const dif = [];
      const ver = v => {
        window.__drv.pausado = true;   // senão o condutor reescreve visible
        const p = MP.scene.getObjectByName('xrUiPainel');
        const r = MP.scene.getObjectByName('xrUiRaio');
        if (p) p.visible = v;
        if (r) r.visible = v;
      };
      for (let i = 0; i < n; i++) {
        ver(true); await window.__A.espera(70);
        const com = MP.renderer.info.render.calls;
        ver(false); await window.__A.espera(70);
        dif.push(com - MP.renderer.info.render.calls);
      }
      /* devolve o estado como estava: `update()` do painel só escreve
         `visible` na ABERTURA, então sair daqui com ele apagado deixaria o
         menu invisível para os testes seguintes */
      ver(true);
      window.__drv.pausado = false;
      return dif;
    },
  };
  return true;
}

describe('painel de sessão em VR (IWER, sessão imersiva real)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: PORT });
    await h.play(instalarFerramentas);
    await h.play(() => window.__A.espera(400));
  });
  after(async () => { if (h) await h.close(); });

  it('o painel não abre sozinho por cima do jogo', async () => {
    const r = await h.play(() => ({
      naCena: window.__U.painelNaCena(),
      frames: window.__drv.frames,
      estado: window.__U.estado(),
    }));
    assert.ok(r.frames > 5, `o condutor não rodou (${r.frames} frames) — sem frame não há medida`);
    /* A MALHA PODE JÁ EXISTIR, E ISSO NÃO É DEFEITO: o MENU PRINCIPAL
       (js/xr/xrmenu.js) é este mesmo painel, e entrar na sessão abre o menu
       antes de a partida começar. Se ela existe ou não quando o harness já
       entrou em jogo depende de quantos frames correram no meio — asserção em
       cima disso seria corrida, não medida. O contrato do rand continua
       coberto onde ele mora: nada é criado no BOOT (test/xr-rig.test.js conta
       o consumo de `Math.random`), e a montagem acontece dentro da sessão,
       muito depois do worldgen. O que não pode é o painel abrir sozinho. */
    assert.equal(r.estado.aberto, false, 'o painel abriu sem o jogador pedir');
    console.log(`      malha do painel na cena ao entrar em jogo: ${r.naCena}`);
  });

  it('o clique do analógico direito abre o painel — e é o único botão livre do mapa', async () => {
    const r = await h.play(async () => {
      await window.__U.menu();
      await window.__A.espera(300);
      return { naCena: window.__U.painelNaCena(), e: window.__U.estado(), pausado: window.__U.pausado() };
    });
    assert.equal(r.naCena, true, 'o botão de menu não criou o painel');
    assert.equal(r.e.aberto, true, 'o painel não abriu');
    assert.equal(r.e.visivel, true, 'o painel abriu invisível');
    assert.equal(r.pausado, true, 'abrir o painel não pausou o jogo (VRC.Quest.Functional.2)');
  });

  it('abre a ~1,0 m e ocupa um ângulo confortável, com texto acima de 1°', async () => {
    const e = await h.play(() => window.__U.estado());
    console.log(`      distância ${e.distancia.toFixed(3)} m · painel ${e.grausH.toFixed(1)}° × ${e.grausV.toFixed(1)}°` +
      ` · linha ${e.grausLinha.toFixed(2)}° · texto ${e.grausTexto.toFixed(2)}°`);
    assert.ok(e.distancia >= 0.75 && e.distancia <= 1.25,
      `painel a ${e.distancia.toFixed(3)} m — fora da faixa de leitura (Oculus BP: nada abaixo de 0,75 m)`);
    /* Oculus BP: a UI deve caber "no terço central da área de visão" — com os
       110° horizontais do Quest 3 isso é ~36,7°; o Android XR dá 41° pelo
       mesmo raciocínio. Ver docs/vr/referencia-ui.md §3. */
    assert.ok(e.grausH >= 20 && e.grausH <= 36.7,
      `o painel ocupa ${e.grausH.toFixed(1)}° na horizontal — fora do terço central da vista`);
    assert.ok(e.grausTexto >= 0.7,
      `texto com ${e.grausTexto.toFixed(2)}° de altura angular — abaixo do alvo de 0,7°`);
  });

  it('girar a cabeça 20° NÃO leva o painel junto (não é colado na cara)', async () => {
    const r = await h.play(async () => {
      window.__U.cabecaYaw(0);
      await window.__A.espera(500);
      const antes = window.__U.estado().pos;
      window.__U.cabecaYaw(20);
      await window.__A.espera(600);
      return { antes, depois: window.__U.estado().pos };
    });
    const d = dist(r.antes, r.depois);
    console.log(`      o painel andou ${(d * 1000).toFixed(1)} mm com a cabeça girando 20°` +
      ` (colado na cara andaria ~${(2 * 1.0 * Math.sin(10 * Math.PI / 180) * 1000).toFixed(0)} mm)`);
    assert.ok(d <= 0.03, `o painel acompanhou a cabeça (${d.toFixed(3)} m) — é menu head-locked`);
  });

  it('girar 150° traz o painel de volta — nenhum estado sem saída (I4)', async () => {
    const r = await h.play(async () => {
      window.__U.cabecaYaw(0);
      await window.__A.espera(600);
      window.__U.cabecaYaw(150);
      await window.__A.espera(1400);
      const e = window.__U.estado(), olho = window.__U.olho(), f = window.__U.frente();
      const dx = e.pos[0] - olho[0], dz = e.pos[2] - olho[2];
      const n = Math.hypot(dx, dz) || 1;
      const cos = (dx / n) * f[0] + (dz / n) * f[2];
      return { graus: Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI, dist: e.distancia };
    });
    console.log(`      depois de girar 150°, o painel voltou a ${r.graus.toFixed(1)}° da vista, a ${r.dist.toFixed(2)} m`);
    assert.ok(r.graus <= 35, `o painel ficou a ${r.graus.toFixed(1)}° da vista — o jogador perdeu o menu de vez`);
    assert.ok(r.dist >= 0.75 && r.dist <= 1.25,
      `o painel reposicionado parou a ${r.dist.toFixed(2)} m — reposicionar não pode encurtar a distância de leitura`);
    await h.play(async () => { window.__U.cabecaYaw(0); await window.__A.espera(1200); });
  });

  it('apontar com a mão escolhe a linha apontada, e não outra', async () => {
    const r = await h.play(async () => {
      const linhas = window.__U.estado().linhas;
      const fora = [];
      for (const l of linhas) {
        window.__U.apontar('right', l.centro);
        await window.__A.espera(220);
        const e = window.__U.estado();
        fora.push({ pedido: l.id, lido: e.item && e.item.id, mao: e.mao });
      }
      return fora;
    });
    for (const x of r) {
      assert.equal(x.lido, x.pedido, `apontei para "${x.pedido}" e o painel marcou "${x.lido}"`);
      assert.equal(x.mao, 'right', 'a mão que aponta não foi reconhecida');
    }
    console.log(`      ${r.length} linhas apontadas, ${r.length} acertos`);
  });

  it('a preferência de giro tem TELA: o gatilho troca suave↔passos e o valor persiste', async () => {
    const r = await h.play(async () => {
      const antes = window.__U.prefsGiro().modo;
      window.__U.apontar('right', window.__U.linha('giroModo').centro);
      await window.__A.espera(220);
      await window.__U.clique('right');
      await window.__A.espera(250);
      return { antes, depois: window.__U.prefsGiro().modo, salvo: window.__U.salvo().modo };
    });
    assert.notEqual(r.depois, r.antes, `o modo de giro não mudou (continua "${r.antes}")`);
    assert.equal(r.salvo, r.depois, 'a escolha não foi persistida em localStorage');
    console.log(`      modo de giro: ${r.antes} → ${r.depois} (persistido)`);
  });

  it('o + e o − do slider mexem no valor, dentro dos limites do módulo de giro', async () => {
    const r = await h.play(async () => {
      // garante o modo em PASSOS, onde a linha do slider é o ÂNGULO do passo
      if (window.__U.prefsGiro().modo !== 'passos') {
        window.__U.apontar('right', window.__U.linha('giroModo').centro);
        await window.__A.espera(220);
        await window.__U.clique('right');
        await window.__A.espera(250);
      }
      const l = window.__U.linha('passo');
      const antes = window.__U.prefsGiro().passo;
      window.__U.apontar('right', l.mais);
      await window.__A.espera(220);
      const zonaMais = (window.__U.estado().item || {}).zona;
      await window.__U.clique('right');
      await window.__A.espera(250);
      const maior = window.__U.prefsGiro().passo;
      window.__U.apontar('right', window.__U.linha('passo').menos);
      await window.__A.espera(220);
      const zonaMenos = (window.__U.estado().item || {}).zona;
      await window.__U.clique('right');
      await window.__A.espera(250);
      return { antes, maior, menor: window.__U.prefsGiro().passo, zonaMais, zonaMenos };
    });
    assert.equal(r.zonaMais, 'mais', 'apontar no + não foi reconhecido como +');
    assert.equal(r.zonaMenos, 'menos', 'apontar no − não foi reconhecido como −');
    assert.ok(r.maior > r.antes || r.antes >= 90,
      `o + não aumentou o passo (${r.antes}° → ${r.maior}°)`);
    assert.ok(r.menor < r.maior, `o − não diminuiu o passo (${r.maior}° → ${r.menor}°)`);
    console.log(`      passo do giro: ${r.antes}° → ${r.maior}° → ${r.menor}°`);
  });

  it('a vinheta de conforto é desligável pela tela e a escolha fica salva', async () => {
    const r = await h.play(async () => {
      const antes = window.__UI.prefs.vinheta;
      if (!window.__U.linha('vinheta')) {   // com a altura na primeira tela, a vinheta mora em MAIS AJUSTES
        window.__U.apontar('right', window.__U.linha('abrirAjustes').centro);
        await window.__A.espera(220); await window.__U.clique('right'); await window.__A.espera(250);
      }
      window.__U.apontar('right', window.__U.linha('vinheta').centro);
      await window.__A.espera(220);
      await window.__U.clique('right');
      await window.__A.espera(250);
      const depois = window.__UI.prefs.vinheta;
      if (window.__U.linha('voltarAjustes')) {
        window.__U.apontar('right', window.__U.linha('voltarAjustes').centro);
        await window.__A.espera(220); await window.__U.clique('right'); await window.__A.espera(250);
      }
      return { antes, depois, salvo: window.__U.salvo().vinheta };
    });
    assert.notEqual(r.depois, r.antes, 'a vinheta não alternou');
    assert.equal(r.salvo, r.depois, 'a escolha da vinheta não foi persistida');
    console.log(`      vinheta: ${r.antes} → ${r.depois} (persistido)`);
  });

  it('RECENTRAR zera o giro SEM mover o jogador no mundo', async () => {
    /* O contador virou medição de EFEITO quando o painel passou a ser o do
       jogo. É melhor assim: recentrar tem que zerar o giro artificial e NÃO
       deslocar o jogador — a origem muda, o jogador não anda. Já houve o
       defeito oposto aqui (recentrar deslocava até 0,72 m no mundo). */
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP;
      G.XR.giro.preferir({ modo: 'suave', velocidade: 180 });
      /* Gira com o painel FECHADO: aberto, ele captura a entrada de propósito
         (senão o analógico do menu andaria com o jogador no mundo). */
      window.__UI.fechar();
      await window.__A.espera(250);
      window.__A.stick('right', 1, 0);
      await window.__A.espera(500);
      window.__A.solta();
      await window.__A.espera(200);
      const yawAntes = G.XR.giro.yaw;
      window.__UI.abrir('pausa');
      await window.__A.espera(350);
      const p0 = [MP.player.pos.x, MP.player.pos.z];
      window.__U.apontar('right', window.__U.linha('recentrar').centro);
      await window.__A.espera(220);
      await window.__U.clique('right');
      await window.__A.espera(300);
      return {
        yawAntes, yawDepois: G.XR.giro.yaw,
        andou: Math.hypot(MP.player.pos.x - p0[0], MP.player.pos.z - p0[1]),
        aberto: window.__U.estado().aberto,
      };
    });
    assert.ok(Math.abs(r.yawAntes) > 0.3, `o giro não acumulou antes do teste (${r.yawAntes})`);
    assert.equal(+r.yawDepois.toFixed(4), 0, `recentrar deixou o giro em ${r.yawDepois} rad`);
    assert.ok(r.andou < 0.02,
      `recentrar deslocou o jogador ${r.andou.toFixed(3)} m no mundo — mudar a origem não é andar`);
    assert.equal(r.aberto, true, 'recentrar fechou o painel');
  });

  it('pausado é pausado: o analógico não move o jogador um metro sequer', async () => {
    const r = await h.play(async () => {
      const antes = window.__U.pos();
      window.__A.stick('left', 0, -1);
      await window.__A.espera(1200);
      window.__A.solta();
      await window.__A.espera(200);
      return { antes, depois: window.__U.pos(), pausado: window.__U.pausado() };
    });
    const d = Math.hypot(r.depois[0] - r.antes[0], r.depois[2] - r.antes[2]);
    assert.equal(r.pausado, true, 'o painel abriu e o jogo não estava pausado');
    assert.ok(d <= 0.10, `o jogador andou ${d.toFixed(3)} m com o painel de pausa aberto`);
    console.log(`      1,2 s de analógico no talo com a pausa aberta: ${(d * 1000).toFixed(0)} mm`);
  });

  it('o painel aberto custa poucas draw calls, e fechado custa ZERO', async () => {
    const r = await h.play(async () => {
      const MP = window.__MP;
      const vis = () => ['xrUiPainel', 'xrUiRaio']
        .map(n => { const o = MP.scene.getObjectByName(n); return o ? !!o.visible : null; });
      const dif = await window.__U.custo(9);
      await window.__A.espera(250);
      const visAberto = vis();
      await window.__U.menu();          // fecha
      await window.__A.espera(300);
      return { dif, visAberto, visFechado: vis(), estado: window.__U.estado() };
    });
    const custo = mediana(r.dif);
    console.log(`      custo do painel em draw calls (estéreo, diferença pareada): ${custo}  [${r.dif.join(' ')}]`);
    assert.equal(r.estado.aberto, false, 'o botão de menu não fechou o painel');
    /* 4 = (painel + raio) × 2 olhos. A banda existe porque a diferença
       pareada tem ±2 de ruído; o TETO em 4 é o que pega a regressão que já
       aconteceu aqui: com `side: DoubleSide` o three desenha material
       transparente em dois passes e o custo vai a 6. */
    assert.ok(custo >= 2 && custo <= 4,
      `o painel custou ${custo} draw calls — o esperado é 4 (painel + raio, × 2 olhos)`);
    /* e o "fechado custa ZERO" é determinístico: os dois objetos existem e
       estão invisíveis, e o three nem visita objeto invisível */
    assert.deepEqual(r.visAberto, [true, true], 'o painel aberto não tinha malha visível — teste cego');
    assert.deepEqual(r.visFechado, [false, false], 'fechado, o painel continuou sendo desenhado');
  });

  it('fechar devolve o jogo: despausa e o analógico anda de novo', async () => {
    const r = await h.play(async () => {
      const pausado = window.__U.pausado();
      const antes = window.__U.pos();
      window.__A.stick('left', 0, -1);
      await window.__A.espera(1200);
      window.__A.solta();
      await window.__A.espera(200);
      return { pausado, antes, depois: window.__U.pos() };
    });
    const d = Math.hypot(r.depois[0] - r.antes[0], r.depois[2] - r.antes[2]);
    assert.equal(r.pausado, false, 'fechar o painel não despausou');
    assert.ok(d > 0.3, `o jogador andou só ${d.toFixed(3)} m depois de fechar o painel — a pausa ficou presa`);
    console.log(`      1,2 s de analógico com o painel fechado: ${d.toFixed(2)} m`);
  });

  it('no SOLO a tela de morte oferece JOGAR DE NOVO', async () => {
    const r = await h.play(async () => {
      const antes = window.__BR_active;
      window.__BR_active = false;                 // solo
      window.__UI.fechar();
      await window.__A.espera(150);
      window.__UI.abrir('morte');
      await window.__A.espera(350);
      const ids = window.__U.estado().linhas.map(l => l.id);
      window.__BR_active = antes;
      return ids;
    });
    assert.ok(r.includes('reaparecer'),
      `no solo a tela de morte não ofereceu jogar de novo: ${r.join(', ')}`);
  });

  it('clicar em JOGAR DE NOVO reinicia a partida de verdade, não só mostra o botão', async () => {
    /* As três provas do caso anterior/seguinte medem o PAINEL (oferece
       "reaparecer", é o mesmo painel de sempre) — nenhuma clica de verdade e
       confere que a partida volta. É exatamente o item do roteiro da missão
       ("morrer de forma controlada e escolher JOGAR DE NOVO"). Mata o
       jogador pelo caminho REAL (`playerDamage`, não `player.dead = true` na
       mão — puxar na mão pula o timeout de 600ms de `Morte.mostrar()` e não
       prova que o painel abre SOZINHO como game.js:3748 promete a quem está
       de headset).

       DE PROPÓSITO antes de "SAIR DA PARTIDA acaba a partida": aquele caso
       termina a partida (`state.started = false`), e sem a partida rodando
       `playerDamage` nem processa dano (`state.paused` fica true com o menu
       na tela) — o painel de morte nunca abriria sozinho. Achado assim: a
       primeira versão deste teste, posicionada DEPOIS do fim de partida,
       morria com `modo: "menu"` em vez de `"morte"`.

       `window.__MP_active` TAMBÉM precisa ir a `false`, não só `__BR_active`:
       o harness nasce com `online: true` (armadilha conhecida deste arquivo
       de ajuda) e ISSO liga `__MP_active` direto — sem tocar em `__BR_active`.
       O painel oferece "reaparecer" olhando só `!__BR_active`
       (`podeReaparecer`, game.js), mas `restartMatch()` recusa em
       `__MP_active || __BR_active` — com só um dos dois zerado o botão
       aparece e não faz nada (achado assim: `dead` continuava `true` depois
       do clique). Em produção os dois nascem e morrem juntos, sempre pelo
       mesmo br-game.js — é o harness que os desacopla. */
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP;
      const antesBR = window.__BR_active, antesMP = window.__MP_active;
      window.__BR_active = false; window.__MP_active = false;   // solo de verdade
      window.__UI.fechar();
      await window.__A.espera(150);
      MP.player.health = 100; MP.player.dead = false; MP.player.armor = 0;
      MP.playerDamage(9999, null, { type: 'test' });
      // 600 ms do timeout de Morte.mostrar() + folga para o tick abrir o painel
      await window.__A.espera(950);
      const antes = window.__U.estado();
      window.__U.apontar('right', window.__U.linha('reaparecer').centro);
      await window.__A.espera(220);
      await window.__U.clique('right');
      await window.__A.espera(500);
      const depois = window.__U.estado();
      const out = {
        modoAntes: antes.modo, idsAntes: antes.linhas.map(l => l.id),
        started: G.state.started, dead: MP.player.dead, vida: MP.player.health,
        modoDepois: depois.modo, abertoDepois: depois.aberto,
      };
      window.__BR_active = antesBR; window.__MP_active = antesMP;
      return out;
    });
    assert.equal(r.modoAntes, 'morte', 'a morte de verdade não abriu o painel sozinha (game.js:3748)');
    assert.ok(r.idsAntes.includes('reaparecer'), `painel de morte sem reaparecer: ${r.idsAntes.join(', ')}`);
    assert.equal(r.started, true, 'clicar em JOGAR DE NOVO não reiniciou a partida (state.started)');
    assert.equal(r.dead, false, 'clicar em JOGAR DE NOVO não reviveu o jogador');
    assert.ok(r.vida > 0, `vida não foi restaurada depois de reaparecer: ${r.vida}`);
    assert.equal(r.abertoDepois, false,
      `o painel continuou aberto em modo "${r.modoDepois}" depois de reaparecer — beco sem saída`);
  });

  it('SAIR DA PARTIDA acaba a partida e devolve o MENU dentro do mundo', async () => {
    /* ÚLTIMO da bateria de propósito: a ação é a do jogo e acaba a partida.
       Ela encerrava a SESSÃO junto (`XR.exit()`), porque o menu principal só
       existia no DOM e ficar de pé no mundo sem menu era o beco do I4. Com o
       menu dentro do mundo (js/xr/xrmenu.js) a saída da partida é o MENU: quem
       sai do VR é a linha SAIR DO VR de lá (test/xr-menu.test.js). Medir com
       contador provaria só que a função foi chamada. */
    const r = await h.play(async () => {
      // o caso anterior deixa o painel em modo morte: volta pra pausa antes
      window.__UI.fechar();
      await window.__A.espera(200);
      window.__UI.abrir('pausa');
      await window.__A.espera(350);
      const tinhaLinha = !!window.__U.linha('sair');
      window.__U.apontar('right', window.__U.linha('sair').centro);
      await window.__A.espera(220);
      await window.__U.clique('right');
      await window.__A.espera(700);
      const e = window.__U.estado();
      return {
        tinhaLinha, presenting: window.__game.XR.presenting,
        started: window.__game.state.started, modo: e.modo, aberto: e.aberto,
      };
    });
    assert.equal(r.tinhaLinha, true, 'o painel de pausa não oferece saída da partida');
    assert.equal(r.started, false, 'acionar SAIR não acabou a partida');
    assert.equal(r.presenting, true,
      'SAIR DA PARTIDA encerrou a sessão imersiva — a saída da partida é o menu no mundo, não o desktop');
    assert.equal(r.aberto, true, 'saiu da partida e ficou sem tela nenhuma — o beco do I4');
    assert.equal(r.modo, 'menu', `saiu da partida e o painel ficou em "${r.modo}"`);
  });

  it('a tela de MORTE é o mesmo painel, com as saídas da morte', async () => {
    /* Sem isto, morrer no headset é beco sem saída: a tela de morte é DOM e
       não é desenhada dentro da sessão. Aqui se mede o painel, não o contador
       — a ação de reaparecer é do jogo e reinicia a partida de verdade. */
    const r = await h.play(async () => {
      window.__UI.abrir('morte');
      await window.__A.espera(350);
      const e = window.__U.estado();
      return { ids: e.linhas.map(l => l.id), modo: e.modo, dist: e.distancia, aberto: e.aberto };
    });
    assert.equal(r.modo, 'morte');
    assert.ok(r.ids.includes('sair'), `a tela de morte não oferece sair: ${r.ids.join(', ')}`);
    /* JOGAR DE NOVO só no SOLO: em partida online o morto fica morto até a
       rodada acabar. O harness nasce ONLINE (`online: true` no bootGame, que
       liga `__BR_active`) — armadilha conhecida deste arquivo de ajuda —, então
       aqui a ausência é o comportamento certo, e o caso seguinte cobre o solo. */
    assert.ok(!r.ids.includes('reaparecer'),
      `em partida online a tela de morte ofereceu "jogar de novo": ${r.ids.join(', ')} — ` +
      'a ação recusa e o painel se reabre sozinho, ou seja, botão morto');
    assert.ok(r.dist > 0.75 && r.dist < 1.25, `painel de morte a ${r.dist.toFixed(2)} m`);
    assert.equal(r.aberto, true);
  });

  it('a cadeia morte→JOGAR DE NOVO→morte→VOLTAR AO MENU não vaza estado entre as duas mortes', async () => {
    /* As duas metades do roteiro da missão ("morrer... escolher JOGAR DE
       NOVO" e "morrer novamente e escolher VOLTAR AO MENU, ainda dentro do
       VR") já têm prova isolada: o caso "clicar em JOGAR DE NOVO..." acima, e
       "SAIR DA PARTIDA acaba a partida..." antes dele. Nenhum dos dois prova
       a SEQUÊNCIA — e é exatamente aí que mora o tipo de bug que teste
       isolado não pega: timer de `Morte.mostrar()` da primeira morte ainda
       armado quando a segunda chega, índice de linha do painel preso na
       posição da primeira escolha, ou a flag de solo não sobrevivendo ao
       primeiro ciclo de reaparição. Duas mortes reais (`playerDamage`, não
       `player.dead = true` na mão) na mesma sessão, sem sair da página entre
       elas — se alguma delas fizesse `location.reload()` ou derrubasse a
       sessão XR, `h.play` na chamada seguinte teria estourado (o script
       injetado não sobreviveria à navegação). */
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP;
      const antesBR = window.__BR_active, antesMP = window.__MP_active;
      window.__BR_active = false; window.__MP_active = false;   // solo de verdade
      // o caso anterior ("SAIR DA PARTIDA") pode ter deixado started=false
      G.state.started = true; G.state.paused = false;
      window.__UI.fechar();
      await window.__A.espera(150);

      // MORTE 1
      MP.player.health = 100; MP.player.dead = false; MP.player.armor = 0;
      MP.playerDamage(9999, null, { type: 'test' });
      await window.__A.espera(950);
      const morte1 = window.__U.estado();

      // JOGAR DE NOVO
      window.__U.apontar('right', window.__U.linha('reaparecer').centro);
      await window.__A.espera(220);
      await window.__U.clique('right');
      await window.__A.espera(500);
      const depois1 = window.__U.estado();
      const pos1 = { started: G.state.started, dead: MP.player.dead, vida: MP.player.health,
        modo: depois1.modo, aberto: depois1.aberto };

      // MORTE 2 — na mesma sessão, sem reboot de nada entre as duas
      MP.playerDamage(9999, null, { type: 'test' });
      await window.__A.espera(950);
      const morte2 = window.__U.estado();

      // VOLTAR AO MENU pela linha "sair" DO PAINEL DE MORTE (não da pausa)
      window.__U.apontar('right', window.__U.linha('sair').centro);
      await window.__A.espera(220);
      await window.__U.clique('right');
      await window.__A.espera(700);
      const pos2 = window.__U.estado();

      const out = {
        modoMorte1: morte1.modo, idsMorte1: morte1.linhas.map(l => l.id),
        started1: pos1.started, dead1: pos1.dead, vida1: pos1.vida,
        modoDepois1: pos1.modo, abertoDepois1: pos1.aberto,
        modoMorte2: morte2.modo, idsMorte2: morte2.linhas.map(l => l.id),
        startedFinal: G.state.started, presentingFinal: G.XR.presenting,
        modoFinal: pos2.modo, abertoFinal: pos2.aberto,
      };
      window.__BR_active = antesBR; window.__MP_active = antesMP;
      return out;
    });

    assert.equal(r.modoMorte1, 'morte', 'a 1ª morte não abriu o painel sozinha');
    assert.ok(r.idsMorte1.includes('reaparecer'), `1ª morte sem reaparecer: ${r.idsMorte1.join(', ')}`);
    assert.equal(r.started1, true, '1º JOGAR DE NOVO não reiniciou a partida');
    assert.equal(r.dead1, false, '1º JOGAR DE NOVO não reviveu o jogador');
    assert.ok(r.vida1 > 0, `vida não restaurada na 1ª reaparição: ${r.vida1}`);
    assert.equal(r.abertoDepois1, false,
      `painel continuou aberto (modo "${r.modoDepois1}") depois da 1ª reaparição`);

    /* A PARTE QUE NENHUM TESTE ISOLADO PODE PEGAR: a segunda morte, em
       cadeia, tem que se comportar EXATAMENTE como a primeira — nada do
       primeiro ciclo pode ter ficado preso. */
    assert.equal(r.modoMorte2, 'morte',
      'a 2ª morte não abriu o painel sozinha — estado vazou do 1º ciclo (timer/listener preso)');
    assert.ok(r.idsMorte2.includes('reaparecer'),
      `2ª morte sem reaparecer: ${r.idsMorte2.join(', ')} — a flag de solo não sobreviveu ao 1º ciclo`);
    assert.ok(r.idsMorte2.includes('sair'), `2ª morte sem sair: ${r.idsMorte2.join(', ')}`);

    assert.equal(r.startedFinal, false, 'VOLTAR AO MENU não encerrou a partida');
    assert.equal(r.presentingFinal, true,
      'VOLTAR AO MENU encerrou a sessão imersiva — a saída é o menu no mundo, não tirar do VR');
    assert.equal(r.abertoFinal, true, 'voltou ao menu e ficou sem tela nenhuma — o beco do I4');
    assert.equal(r.modoFinal, 'menu', `voltar ao menu terminou em modo "${r.modoFinal}"`);
  });

  it('sem erro de console durante a sessão inteira (I2)', async () => {
    assert.deepEqual(h.pageErrors, [], 'erro de página durante a sessão');
    assert.deepEqual(h.consoleErrors, [], 'erro de console durante a sessão');
  });
});
