/* ================================================================
   CLIENTE BATTLE ROYALE — parte 1: interface (CSS, HUD, lobby, chat).
   A lógica de partida mora em br-game.js (carregado daqui).
   Sem servidor, nada disso liga e o jogo segue 100% solo.
   ================================================================ */
(function () {
  'use strict';

  /* ---------------------------------------------------------------
     A PARTE 2 PODE NÃO CHEGAR — E ISSO NÃO PODE TRAVAR O JOGO.
     O <script> era injetado sem `onerror` e o poll não tinha teto: um
     404 (ou rede caindo) deixava o poll girando pra sempre, boot() nunca
     rodava, o lobby nunca aparecia e o menu ficava com o botão travado
     em "ABRINDO LOBBY..." eternamente, sem erro visível.

     Agora há três desfechos, e nenhum deles prende o jogador:
     · FALHA DEFINITIVA (erro do <script>, ou script que carrega sem
       publicar __BR_game): desiste na hora e o menu libera o solo.
     · DEMORA: passado o teto, o menu LIBERA O SOLO mas o poll continua —
       download lento não é motivo pra amputar o online. Se a parte 2
       chegar depois (e o jogador não tiver escolhido solo), o BR boota
       normalmente e o menu volta ao normal (__MP_onlineUp).
     · DESISTÊNCIA: passado o prazo longo, o poll para de vez.
     --------------------------------------------------------------- */
  const ESPERA_BR_MS = 20000;       // libera o menu (contado do RESTO já pronto)
  const DESISTIR_BR_MS = 180000;    // e aqui o poll para de girar de vez
  let poll = null, esperaDesde = 0, liberado = false;

  function viraSolo(motivo, definitivo) {
    if (definitivo && poll) clearInterval(poll);
    if (liberado) return;
    liberado = true;
    console.warn('[BR] modo online fora do ar — o jogo segue solo:', motivo);
    /* bandeira PUXADA pelo menu: este arquivo é script clássico e roda
       ANTES do game.js (módulo, deferido), então o gancho abaixo pode
       nem existir ainda quando a falha acontece. */
    window.__BR_loadFailed = motivo;
    if (typeof window.__MP_onlineDown === 'function') window.__MP_onlineDown(motivo);
  }
  function voltouOnline() { // a parte 2 chegou atrasada, mas chegou
    if (!liberado) return;
    liberado = false;
    window.__BR_loadFailed = null;
    if (typeof window.__MP_onlineUp === 'function') window.__MP_onlineUp();
  }

  /* carrega a parte 2 (lógica da partida) */
  const s2 = document.createElement('script');
  s2.src = 'br-game.js';
  s2.onerror = () => viraSolo('br-game.js não carregou (404 ou rede)', true);
  // script que estoura ANTES de publicar __BR_game dispara `load`, não `error`
  s2.onload = () => {
    if (!window.__BR_game) viraSolo('br-game.js carregou sem publicar __BR_game', true);
  };
  document.body.appendChild(s2);

  let avisouSolo = false;
  poll = setInterval(() => {
    /* JOGADOR EM SOLO: o BR não toma a tela — mas ESPERA, não desiste.
       Antes havia um clearInterval aqui: a escolha de solo era de mão única e
       voltar pro multijogador exigia recarregar a página. Como o SOLO agora é
       reversível (o menu reconecta o socket), cancelar o poll deixaria o
       lobby impossível de subir na volta. O laço custa uma leitura de
       propriedade a cada 120 ms enquanto o solo durar. */
    if (window.__MP_soloOnly) {
      esperaDesde = 0; // o relógio do "br-game.js demorou" não corre no solo
      if (!avisouSolo) {
        avisouSolo = true;
        console.log('[BR] jogo solo escolhido pelo jogador — BR aguarda a volta');
      }
      return;
    }
    avisouSolo = false;
    if (!window.__MP) return;
    if (window.__MP.socket && window.__MP_init) {
      if (!window.__BR_game) { // espera br-game.js carregar — mas com prazo
        // a contagem só começa aqui: em máquina fraca o worldgen sozinho passa
        // fácil de 20 s e não é culpa do download da parte 2.
        if (!esperaDesde) esperaDesde = Date.now();
        const esperando = Date.now() - esperaDesde;
        if (esperando > DESISTIR_BR_MS) viraSolo('br-game.js nunca chegou', true);
        else if (esperando > ESPERA_BR_MS)
          viraSolo(`br-game.js não respondeu em ${ESPERA_BR_MS / 1000}s`, false);
        return;
      }
      clearInterval(poll);
      voltouOnline();
      boot(window.__MP, window.__game, window.__MP_init);
    } else {
      clearInterval(poll);
      console.log('[BR] sem servidor — jogo solo');
    }
  }, 120);

  function boot(MP, G, INIT) {
    const socket = MP.socket;

    /* ---------- helpers ---------- */
    const esc = s => String(s == null ? '' : s).replace(/[<>&"']/g, c =>
      ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
    function seededRng(seed) {
      let s = seed >>> 0;
      return () => {
        s = (s + 0x6D2B79F5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    /* PREFERÊNCIA NÃO DERRUBA NADA. Safari em aba privada (versões antigas),
       cota cheia ou armazenamento bloqueado fazem o localStorage LANÇAR — e
       aqui ele era chamado dentro dos ouvintes do nick e das cores: o nick não
       chegava ao servidor e a prévia não trocava. Ler e gravar passam por
       estes dois; perder a preferência é aceitável, perder o lobby não. */
    const lerPref = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const gravarPref = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sem armazém: vale só nesta sessão */ } };

    /* QUEM NÃO ESCOLHEU NOME. O número saía do `Math.random` SEMEADO do mapa: dois
       aparelhos na mesma sala podiam tirar o mesmo, e a cada partida saía outro.
       Agora vem do sorteio do navegador e fica guardado, numa chave à parte
       (`br_nick` é só o nome digitado). O número semeado continua sendo GASTO, um
       e só um, nos mesmos casos de antes: a ordem do sorteio é contrato. */
    function nomeDeRecruta() {
      Math.random();
      let n = lerPref('br_recruta');
      if (!/^Recruta\d{4}$/.test(n || '')) {
        n = 'Recruta' + (1000 + window.crypto.getRandomValues(new Uint32Array(1))[0] % 9000);
        gravarPref('br_recruta', n);
      }
      return n;
    }

    /* ---------- estado compartilhado com a parte 2 ---------- */
    let nick = (lerPref('br_nick') || '').trim().slice(0, 14) || nomeDeRecruta();
    let myColors;
    try { myColors = JSON.parse(lerPref('br_colors')); } catch (e) { myColors = null; }
    myColors = window.BRColors.sanitizeColors(myColors); // sempre 4 hex válidos (fonte única)

    const S = {
      phase: 'LOBBY',           // LOBBY | COUNTDOWN | SHIP | FALL | PLAY | SPECT | ENDED
      plan: INIT.plan || null,
      matchNum: INIT.matchNum || 0,
      hostId: INIT.hostId,
      flags: INIT.flags || { golem: true, animais: true, ciclo: 'auto' },
      myKills: 0, aliveCount: 0, myPlacement: 0,
      lastHit: null,            // { shooterId, shooterNick, weapon, t }
      chuteOpen: false, jumped: false,
      lateJoin: INIT.phase === 'PLAYING' || INIT.phase === 'ENDED',
      clockOffset: INIT.serverNow - Date.now(),
      t0: INIT.t0 || 0,
      nick, myColors,
      chatOpen: false,
    };
    S.now = () => Date.now() + S.clockOffset + (S.halfRtt || 0); // offset + compensação de latência
    S.matchT = () => (S.now() - S.t0) / 1000;

    /* ---------- CSS ---------- */
    const css = document.createElement('style');
    css.textContent = `
      /* O LOBBY NÃO É MAIS UMA CAMADA DE TELA CHEIA. Ele mora dentro do
         #panel (index.html, #mpPanel), como as configurações: o #overlay é a
         única superfície de menu em tela cheia do jogo. Era o position fixed
         com z-index 300 que cobria o menu base e obrigava a esconder o lobby
         pra devolver o menu ao jogador. */
      .brPanel { display: block; width: 100%; color: #e8f1f8; font-family: system-ui, sans-serif; }
      .brCard { background: rgba(14,20,28,.95); border: 1px solid rgba(255,255,255,.14); border-radius: 14px;
        padding: 20px 24px; min-width: 0; width: 100%; box-sizing: border-box;
        max-height: min(62vh, 640px); overflow: auto; }
      .brTitle { font-size: 26px; font-weight: 800; letter-spacing: 6px; color: #ffd76a; text-align: center; }
      .brSub { text-align: center; opacity: .7; font-size: 12px; letter-spacing: 3px; margin: 4px 0 14px; }
      .brRow { display: flex; gap: 20px; align-items: flex-start; }
      .brCol { flex: 1; min-width: 0; }
      .brH { font-size: 11px; letter-spacing: 3px; opacity: .65; margin: 12px 0 6px; }
      .brBtn { display: block; width: 100%; margin-top: 16px; padding: 12px; text-align: center; cursor: pointer;
        background: #ffd76a; color: #1a1408; font-weight: 800; letter-spacing: 3px; border-radius: 8px; border: 0; font-size: 15px; }
      .brBtn:disabled { background: #3a4250; color: #8a94a3; cursor: default; }
      .brInput { width: 100%; padding: 8px 10px; background: rgba(255,255,255,.08); color: #fff;
        border: 1px solid rgba(255,255,255,.18); border-radius: 6px; font-size: 14px; box-sizing: border-box; }
      select.brInput { background: #131a24; }
      .brInput option { background: #131a24; color: #e8f1f8; }
      /* seletor de cor: o tamanho sai do inline pra cá — o celular cresce o
         alvo para 48 px (style.css, critério C2) e inline venceria a regra */
      .brCol4 { width: 44px; height: 34px; border: 0; padding: 0; background: none; cursor: pointer; }
      /* cores + prévia 3D lado a lado; o celular deixa quebrar de linha
         (style.css) quando a coluna não comporta os dois */
      .brCoresRow { display: flex; gap: 12px; align-items: flex-start; }
      .brCoresCol { flex: 1; min-width: 0; }
      #brFlags label { display: flex; align-items: center; gap: 8px; padding: 2px 0; }
      #brFlags input[type=checkbox] { accent-color: #ffd76a; width: 15px; height: 15px; }
      #brFlags select { width: auto; padding: 4px 8px; }
      .brKeys { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 16px;
        font-size: 11.5px; opacity: .9; line-height: 1.7; }
      .brKeys b { background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.16);
        border-radius: 4px; padding: 0 6px; font-weight: 700; }
      /* a lista certa é a do APARELHO: no celular não existe WASD/SHIFT/ENTER.
         \`html.mobile\` é escrita por js/touchcontrols.js no boot. */
      .brKeysToque, .brKeysVr, html.mobile .brKeysDesk, html.headset .brKeysDesk { display: none; }
      html.headset .brKeysVr { display: grid; }
      html.mobile .brKeysToque { display: grid; }
      #gasTint { position: fixed; inset: 0; pointer-events: none; z-index: 35; opacity: 0;
        transition: opacity .6s; background: radial-gradient(ellipse at center,
        rgba(255,40,20,0) 42%, rgba(220,30,10,.38) 100%); }
      .brPlayers div { padding: 3px 0; font-size: 13px; display: flex; align-items: center; gap: 8px; }
      .brDot { width: 12px; height: 12px; border-radius: 3px; display: inline-block; flex: none; }
      .brCount { font-size: 62px; font-weight: 800; color: #ffd76a; text-align: center; margin: 4px 0; }
      .brTable { width: 100%; border-collapse: collapse; font-size: 12.5px; }
      .brTable td, .brTable th { padding: 4px 8px; text-align: left; border-bottom: 1px solid rgba(255,255,255,.07); }
      .brTable th { opacity: .6; font-size: 10px; letter-spacing: 2px; }
      #brTop { position: fixed; left: 50%; top: 14px; transform: translateX(-50%); z-index: 40; display: none;
        gap: 10px; pointer-events: none; font-family: system-ui, sans-serif; }
      #brTop .pill { background: rgba(8,12,18,.62); border: 1px solid rgba(255,255,255,.14); border-radius: 20px;
        padding: 6px 16px; color: #e8f1f8; font-size: 13px; font-weight: 600; white-space: nowrap; backdrop-filter: blur(4px); }
      #brTop .pill b { color: #ffd76a; }
      #brTop .pill.warn { border-color: #ff7043; color: #ffb59e; }
      /* sem o servidor os contadores mentem: o aviso toma o lugar deles, e por isso não cobre mais nada */
      #brTop #brRede { display: none; background: #a3231a; border-color: #ff9a86; color: #fff; text-align: center;
        font-size: 17px; border-radius: 12px; padding: 8px 22px; }
      #brRede small { display: block; font-size: 12.5px; font-weight: 500; }
      html.mobile #brTop #brRede { font-size: 12.5px; padding: 5px 13px; }
      html.mobile #brRede small { display: none; }
      #brTop.semrede .pill:not(#brRede) { display: none; }
      #brTop.semrede #brRede { display: block; }
      #brZoneMap { position: fixed; left: 22px; top: 202px; z-index: 40; border-radius: 10px; display: none;
        border: 1px solid rgba(255,255,255,.16); background: rgba(8,12,18,.55); pointer-events: none; }
      #brRoster { position: fixed; right: 12px; top: 60px; z-index: 40; background: rgba(8,12,18,.55); display: none;
        border: 1px solid rgba(255,255,255,.12); border-radius: 8px; padding: 6px 10px; min-width: 132px;
        font: 11.5px/1.7 system-ui, sans-serif; color: #dfe9f2; pointer-events: none; max-height: 130px; overflow: hidden; }
      #brRoster .me { color: #7fd4ff; }
      #brChat { position: fixed; left: 26px; bottom: 118px; z-index: 45; width: 330px;
        font: 12.5px/1.45 system-ui, sans-serif; pointer-events: none; }
      #brChatLog div { background: rgba(8,12,18,.55); border-radius: 6px; padding: 3px 9px; margin-top: 3px;
        color: #e8f1f8; max-width: 100%; width: fit-content; word-break: break-word; }
      #brChatLog .sys { color: #9fd8ff; font-style: italic; }
      #brChatLog b { color: #ffd76a; }
      #brChatInput { display: none; margin-top: 5px; pointer-events: auto; }
      html:not(.brsala) #brChat { display: none; }   /* a conversa é da sala: no solo ficava "Fulano saiu" na tela */
      #brSpect { position: fixed; left: 50%; bottom: 13%; transform: translateX(-50%); z-index: 45;
        background: rgba(8,12,18,.7); border: 1px solid rgba(255,255,255,.16); border-radius: 10px;
        padding: 9px 22px; color: #e8f1f8; font: 14px system-ui, sans-serif; display: none; text-align: center; }
      #brSpect b { color: #7fd4ff; }
      #brHint { position: fixed; left: 50%; top: 62%; transform: translateX(-50%); z-index: 45; color: #fff;
        font: 600 15px system-ui, sans-serif; text-shadow: 0 2px 8px #000; display: none; text-align: center;
        background: rgba(8,12,18,.5); padding: 8px 18px; border-radius: 8px; }
      #brToast { position: fixed; right: 30px; bottom: 190px; z-index: 45; display: flex; flex-direction: column;
        gap: 5px; align-items: flex-end; font: 600 13px system-ui, sans-serif; pointer-events: none; }
      #brToast div { background: rgba(8,12,18,.7); border-radius: 6px; padding: 5px 12px; border: 1px solid; }
      .brFadeOut { animation: brFade 5s forwards; }
      @keyframes brFade { 0%,75% { opacity: 1; } 100% { opacity: 0; } }
      .rar-comum { color: #cfd8e3; border-color: #cfd8e3; }
      .rar-incomum { color: #7ee081; border-color: #7ee081; }
      .rar-raro { color: #5ab0ff; border-color: #5ab0ff; }
      .rar-épico { color: #c37eff; border-color: #c37eff; }
      .rar-lendário { color: #ffb03c; border-color: #ffb03c; }
    `;
    document.head.appendChild(css);

    /* ---------- DOM do HUD BR ---------- */
    const div = (id, parent) => { const d = document.createElement('div'); if (id) d.id = id; (parent || document.body).appendChild(d); return d; };
    const topBar = div('brTop');
    topBar.innerHTML = `<div class="pill" id="brAlive">—</div><div class="pill" id="brZonePill">—</div>
      <div class="pill" id="brRede">⚠ CONEXÃO CAIU · reconectando<small>seu lugar na partida fica guardado por 2 minutos</small></div>`;
    const gasTint = div('gasTint');
    const zoneMapC = document.createElement('canvas');
    zoneMapC.id = 'brZoneMap'; zoneMapC.width = 190; zoneMapC.height = 190;
    document.body.appendChild(zoneMapC);
    const rosterBox = div('brRoster');
    const chatBox = div('brChat');
    chatBox.innerHTML = `<div id="brChatLog"></div><input id="brChatInput" class="brInput" maxlength="120">`;
    /* O TEXTO DE AJUDA É DO APARELHO (critério C4): no celular não existe Esc,
       e o "Enter" do teclado virtual nem sempre se chama Enter — quem envia e
       fecha é o botão 💬, o mesmo que abriu. `html.mobile` é escrita pelo
       js/touchcontrols.js no boot do game.js, que pode rodar DEPOIS daqui: por
       isso a escolha é refeita a cada foco, que é quando o texto aparece. */
    const chatAjuda = () => (document.documentElement.classList.contains('mobile')
      ? 'escreva e toque no balão' : 'Enter envia · Esc fecha');
    {
      const campo = chatBox.querySelector('#brChatInput');
      campo.placeholder = chatAjuda();
      campo.addEventListener('focus', () => { campo.placeholder = chatAjuda(); });
    }
    const spectBar = div('brSpect');
    const hintBox = div('brHint');
    const toastBox = div('brToast');
    /* no PC os avisos de prêmio se apoiam no topo da lista de armas (#slots, que cresce para cima da
       base): na altura fixa de 190 px, com 5 ou 6 armas eles cobriam as linhas de cima. No celular a
       regra é a do style.css (no topo, e a lista nem aparece) */
    const slotsEl = document.getElementById('slots');
    const apoiarAvisos = () => {
      const r = slotsEl && !document.documentElement.classList.contains('mobile') ? slotsEl.getBoundingClientRect() : null;
      toastBox.style.bottom = r && r.height ? Math.max(190, Math.round(innerHeight - r.top + 8)) + 'px' : '';
    };
    if (slotsEl && typeof ResizeObserver === 'function') new ResizeObserver(apoiarAvisos).observe(slotsEl);
    addEventListener('resize', apoiarAvisos);

    const UI = {
      topBar, zoneMapC, rosterBox, spectBar, hintBox, gasTint,
      pillAlive: document.getElementById('brAlive'),
      pillZone: document.getElementById('brZonePill'),
      chatLog: document.getElementById('brChatLog'),
      chatInput: document.getElementById('brChatInput'),
      showHud(on) {
        topBar.style.display = on ? 'flex' : 'none';
        zoneMapC.style.display = on ? 'block' : 'none';
        rosterBox.style.display = on ? 'block' : 'none';
      },
      toast(html, rarity) {
        const d = document.createElement('div');
        d.className = 'brFadeOut rar-' + (rarity || 'comum');
        d.innerHTML = html;
        toastBox.appendChild(d);
        apoiarAvisos();
        setTimeout(() => d.remove(), 5200);
        while (toastBox.children.length > 5) toastBox.firstChild.remove();
      },
      hint(html, ms) {
        hintBox.innerHTML = html || '';
        hintBox.style.display = html ? 'block' : 'none';
        if (html && ms) setTimeout(() => { hintBox.style.display = 'none'; }, ms);
      },
      addChat(nickName, msg, sys) {
        const d = document.createElement('div');
        if (sys) { d.className = 'sys'; d.textContent = msg; }
        else d.innerHTML = `<b>${esc(nickName)}</b> ${esc(msg)}`;
        d.classList.add('brFadeOut');
        d.style.animationDuration = '11s';
        UI.chatLog.appendChild(d);
        setTimeout(() => d.remove(), 11200);
        while (UI.chatLog.children.length > 7) UI.chatLog.firstChild.remove();
      },
    };

    /* esconde HUD solo que não faz sentido no BR */
    /* por CLASSE, e não `style`: o inline nunca voltava, e quem ia da sala para o
       SOLO (todo mundo, em produção) jogava sem ver a missão nem os pontos */
    if (!window.__MP_soloOnly) document.documentElement.classList.add('brsala');
    const deathSub = document.getElementById('deathSub');
    if (deathSub) deathSub.textContent = 'calculando colocação...';

    /* ---------- LOBBY ----------
       O nó vem do index.html, DENTRO do #panel (#mpPanel). Ele não é mais
       criado aqui de propósito: quem define onde o lobby mora é a estrutura
       da página, não este arquivo. O fallback cobre um index.html antigo em
       cache — nesse caso o lobby entra no #panel mesmo assim. */
    const lobby = document.getElementById('brLobby') || (() => {
      const d = document.createElement('div');
      d.id = 'brLobby'; d.className = 'brPanel';
      (document.getElementById('mpPanel') || document.getElementById('panel')
        || document.body).appendChild(d);
      return d;
    })();
    lobby.style.display = 'none';

    /* A SALA RESPONDE TRÊS PERGUNTAS, NESTA ORDEM: o que acontece agora, quem está
       aqui e quem sou eu. Todo o resto (código, regras, controles, ranking) é
       consulta e nasce fechado: aberto junto, ninguém achava o que apertar. */
    // o MESMO desenho do botão (index.html): a legenda não cita sinal que não está na tela
    const icone = n => `<svg class="icTxt"><use href="#i-${n}"/></svg>`;
    const dobra = (id, titulo, corpo) =>
      `<details class="brDobra" id="${id}"><summary>${titulo}</summary>${corpo}</details>`;
    function lobbyHtml(extra) {
      return `<div class="brCard">
        <div class="brTitle">SALA DO MULTIJOGADOR</div>
        <div class="brSub">Todos caem da nave no mesmo mapa, só com a faca. Abra baús para achar armas, fuja do gás e seja o último vivo.</div>
        ${extra || ''}
        <div class="brAgora">
          <div id="brEstado" role="status"></div>
          <button class="brBtn" id="brStartBtn" disabled>AGUARDANDO O ANFITRIÃO...</button>
        </div>
        <div class="brRow">
          <div class="brCol">
            <label class="brH" for="brNick">SEU NOME NA PARTIDA</label>
            <input id="brNick" class="brInput" maxlength="14" value="${esc(S.nick)}">
            <div class="brH">SEU PERSONAGEM</div>
            <div class="brCoresRow">
              <div class="brCoresCol">
                <div class="brPresets">
                  ${PRESETS.map((p, i) => `<button class="brPreset" data-p="${i}">${esc(p.n)}</button>`).join('')}
                  <button id="brRandom">🎲 aleatório</button>
                </div>
                ${dobra('brDobraCores', 'Escolher cada cor', `<div style="display:flex;gap:8px;margin-top:8px">
                  ${['corpo', 'roupa', 'detalhe', 'visor'].map((l, i) =>
                    `<label style="font-size:12px;text-align:center">${l}<br>
                     <input type="color" class="brCol4" data-i="${i}" value="${esc(S.myColors[i])}"></label>`).join('')}
                </div>`)}
              </div>
              <canvas id="brPreview" width="132" height="168"></canvas>
            </div>
          </div>
          <div class="brCol">
            <div class="brH">QUEM ESTÁ NA SALA</div>
            <div class="brPlayers" id="brLobbyList">—</div>
            ${dobra('brDobraHost', 'Sou o anfitrião', `<div style="display:flex;gap:6px;margin-top:8px">
              <input id="brHostCode" class="brInput" type="password" maxlength="12" placeholder="código do anfitrião"
                aria-label="Código do anfitrião" autocomplete="new-password" spellcheck="false" style="flex:1">
              <button class="brBtn" id="brHostBtn" style="width:auto;margin-top:0;padding:8px 14px;font-size:12px">OK</button>
            </div>
            <div id="brHostMsg" role="status" style="font-size:12px;margin-top:4px"></div>`)}
            ${dobra('brDobraRegras', 'Regras da partida', `<div id="brFlags" style="font-size:12.5px;line-height:1.9">
              <label><input type="checkbox" id="fgGolem"> GOLEM da fortaleza</label>
              <label><input type="checkbox" id="fgAnimais"> Animais no mapa</label>
              <label><input type="checkbox" id="fgZumbis"> Zumbis à noite ☠</label>
              <label><input type="checkbox" id="fgCidade"> Destruição automática da cidade ☄</label>
              <label><input type="checkbox" id="fgAlien"> Visitante alienígena 👽</label>
              <label>Zona de gás:
                <select id="fgGas" class="brInput">
                  <option value="auto">sorteia o modo</option>
                  <option value="classica">clássica — fecha pro centro</option>
                  <option value="inversa">inversa — cresce do centro</option>
                  <option value="off">desligada</option>
                </select></label>
              <label>Bots na sala:
                <select id="fgBots" class="brInput">
                  <option value="0">nenhum</option>
                  <option value="2">2</option>
                  <option value="4">4</option>
                  <option value="8">8</option>
                </select></label>
              <label>Ciclo:
                <select id="fgCiclo" class="brInput">
                  <option value="auto">dia e noite</option>
                  <option value="dia">sempre dia</option>
                  <option value="noite">sempre noite</option>
                </select></label>
              <label>Tempo da partida:
                <select id="fgTempo" class="brInput">
                  <option value="relampago">Relâmpago (~3 min)</option>
                  <option value="curta">Curta (~5 min)</option>
                  <option value="normal">Normal (~8 min)</option>
                  <option value="longa">Longa (~12 min)</option>
                  <option value="maratona">Maratona (~18 min)</option>
                </select></label>
            </div>`)}
            ${dobra('brDobraTeclas', 'Controles', `<div class="brKeys brKeysDesk">
              <span><b>WASD</b> mover</span><span><b>SHIFT</b> correr</span>
              <span><b>ESPAÇO</b> pular/paraquedas</span><span><b>CTRL</b> agachar/deslizar</span>
              <span><b>🖱</b> atirar · dir. mirar</span><span><b>R</b> recarregar</span>
              <span><b>1-8</b> armas (ou scroll)</span><span><b>G</b> granada</span>
              <span><b>Q</b> kit médico</span><span><b>F</b> comer carne</span>
              <span><b>E</b> veículo / baú</span><span><b>T</b> troca de mira</span>
              <span><b>TAB</b> inventário</span><span><b>ENTER</b> chat da sala</span>
            </div>
            <div class="brKeys brKeysToque">
              <span><b>dedo à esquerda</b> anda · no talo corre</span><span><b>⇈</b> arraste acima: trava a corrida</span>
              <span><b>dedo à direita</b> mira</span><span><b>${icone('fire')}</b> atirar (arrastando, mira)</span>
              <span><b>${icone('ads')} MIRA</b> liga/desliga</span><span><b>arma na mão</b> toque nela: abre as outras</span>
              <span><b>${icone('jump')}</b> pular / paraquedas</span><span><b>${icone('crouch')}</b> agachar (segure)</span>
              <span><b>${icone('reload')}</b> recarregar</span><span><b>${icone('nade')}</b> granada</span>
              <span><b>${icone('med')}</b> kit médico</span><span><b>${icone('eat')}</b> comer carne</span>
              <span><b>${icone('sight')}</b> troca a luneta</span><span><b>${icone('use')} USAR</b> veículo / baú</span>
              <span><b>${icone('inv')} INV</b> inventário</span><span><b>${icone('chat')}</b> chat da sala</span>
            </div>
            <div class="brKeysToque" style="font-size:11px;opacity:.7;margin-top:4px">
              USAR, granada, kit, carne e luneta só aparecem quando há o que usar.</div>
            <div class="brKeys brKeysVr">
              <span><b>analógico esq.</b> andar · clique corre</span><span><b>analógico dir.</b> girar · para baixo agacha</span>
              <span><b>gatilho dir.</b> atirar</span><span><b>gatilho esq.</b> mirar</span>
              <span><b>A</b> pular / paraquedas</span><span><b>B</b> trocar de arma</span>
              <span><b>X</b> usar: baú, veículo</span><span><b>Y</b> recarregar</span>
              <span><b>grip esq.</b> pegar · no cano: duas mãos</span><span><b>grip esq. no peito</b> pente na mão</span>
              <span><b>grip esq. no ombro</b> granada</span><span><b>grip esq. no quadril</b> kit médico</span>
              <span><b>grip esq. na boca</b> comer carne</span><span><b>grip esq. na mira</b> troca a mira</span>
            </div>`)}
            ${dobra('brDobraRank', 'Ranking global', '<table class="brTable" id="brGlobalTable"></table>')}
            <button class="brBtn" id="brCfgBtn">⚙ GRÁFICOS &amp; ÁUDIO</button>
          </div>
        </div>
      </div>`;
    }
    function renderGlobal(top) {
      const t = document.getElementById('brGlobalTable');
      if (!t) return;
      t.innerHTML = '<tr><th>#</th><th>nick</th><th>pts</th><th>V</th><th>K</th></tr>' +
        (top && top.length ? top.map((r, i) =>
          `<tr><td>${i + 1}</td><td>${esc(r.nick)}</td><td>${r.points}</td><td>${r.wins}</td><td>${r.kills}</td></tr>`).join('')
          : '<tr><td colspan="5" style="opacity:.5">ainda sem partidas</td></tr>');
    }
    let lastRosterList = [];
    function refreshLobbyRoster() {
      const el = document.getElementById('brLobbyList');
      if (el) el.innerHTML = lastRosterList.map(p =>
        `<div><span class="brDot" style="background:${esc((p.colors || ['#888'])[0])}"></span>
         ${p.carregando ? '<i style="opacity:.6">⏳ carregando…</i>' : esc(p.nick)}${p.id === S.hostId ? ' 👑' : ''}${p.spectator ? ' <i style="opacity:.5">(espectador)</i>' : ''}</div>`).join('')
        || '<div style="opacity:.5">só você por enquanto — chama a galera!</div>';
      const btn = document.getElementById('brStartBtn');
      const isHost = INIT.id === S.hostId;
      if (btn) {
        btn.disabled = !isHost;
        btn.textContent = isHost ? '▶ COMEÇAR PARTIDA'
          : (S.hostId ? 'AGUARDANDO O ANFITRIÃO...' : 'SALA SEM ANFITRIÃO');
      }
      const n = Math.max(1, lastRosterList.length), gente = n === 1 ? 'Só você na sala.' : `${n} pessoas na sala.`;
      const est = document.getElementById('brEstado');
      if (est) est.textContent = isHost ? `${gente} Você é o anfitrião: comece quando todos estiverem prontos.`
        : S.hostId ? `${gente} O anfitrião começa a partida. Fique nesta tela: ela começa sozinha.`
          : `${gente} Só um anfitrião pode começar a partida, e ele ainda não chegou. Enquanto espera, dá para jogar SOLO.`;
      const agora = document.getElementById('salaAgora');   // tela inicial (index.html)
      if (agora) agora.textContent = n > 1 ? ` ${n} pessoas na sala agora.` : '';
      const dh = document.getElementById('brDobraHost'), dr = document.getElementById('brDobraRegras');
      if (isHost && dr && !dr.dataset.visto) { dr.dataset.visto = '1'; dr.open = true; }
      if (isHost && dh) dh.open = true;
      const hm = document.getElementById('brHostMsg');
      if (hm && isHost) hm.textContent = '👑 você é o anfitrião — só você inicia a partida';
      // virar host depois do render precisa reabilitar as regras da sala
      if (window.__BR_syncFlagsUI) window.__BR_syncFlagsUI();
    }
    /* vira anfitrião com o código impresso no console do servidor;
       fica salvo no navegador e é re-enviado a cada reload (nextMatch recarrega a página) */
    function claimHost(code, silent, aoResponder) {
      code = String(code || '').trim();
      if (!code) return;
      socket.timeout(3000).emit('claimHost', { code }, (err, res) => {
        if (aoResponder) aoResponder(err, res);   // a sala do headset (js/xr/xrsocial.js) lê a mesma resposta
        const hm = document.getElementById('brHostMsg');
        if (!err && res && res.ok) {
          try { localStorage.setItem('br_hostcode', code); } catch (e) {}
          if (hm) hm.textContent = '👑 você é o anfitrião — só você inicia a partida';
        } else if (!err && res && res.esfriando) {
          /* muitas tentativas erradas NESTA rede (o limite é por IP): não é
             "código errado", e o código salvo fica — a re-reivindicação
             silenciosa da rodada seguinte tenta de novo quando passar (MP-7) */
          const s = Math.max(1, +res.faltam || 1);
          if (hm) hm.textContent = `⏳ muitas tentativas erradas nesta rede — tente de novo em ${s}s`;
          if (silent) setTimeout(() => claimHost(code, true), s * 1000 + 300);
        } else if (err || !res) {
          /* sem resposta em 3 s é rede, não recusa: o código salvo fica */
          if (hm && !silent) hm.textContent = '⏳ a sala não respondeu — tente de novo';
        } else {
          try { localStorage.removeItem('br_hostcode'); } catch (e) {}
          if (hm && !silent) hm.textContent = '✖ código errado';
        }
      });
    }
    window.__BR_claimHost = claimHost;
    /* debounce do hello (R2): antes emitia a CADA tecla/arraste e cada hello faz
       broadcastRoster O(N) no servidor. Coalesce em ~250ms mandando o último estado. */
    let _helloT = null;
    function sendHello() {
      clearTimeout(_helloT);
      _helloT = setTimeout(() => socket.emit('hello', { nick: S.nick, colors: S.myColors }), 250);
    }
    /* paletas-preset: seleção "profissional" com um clique (R7). */
    const PRESETS = [
      { n: 'Recruta', c: ['#4da6ff', '#2b3a4d', '#8a5a2b', '#ffd76a'] },
      { n: 'Vulcão', c: ['#e0533d', '#3a1f1a', '#d9b38c', '#ffb03c'] },
      { n: 'Selva', c: ['#3ddc84', '#16321f', '#7a5a2b', '#c8ffdd'] },
      { n: 'Neon', c: ['#b56cff', '#241436', '#c0c0d0', '#ff8ad4'] },
      { n: 'Ártico', c: ['#e8eef5', '#2b3a4d', '#c9a04e', '#9fd8ff'] },
      { n: 'Sombra', c: ['#20242c', '#0e0f13', '#ff5d5d', '#ff5252'] },
    ];
    function randColor() { return '#' + (0x1000000 + Math.floor(Math.random() * 0xffffff)).toString(16).slice(1); }
    /* preview 3D do próprio boneco: reusa buildVoxelBody (fonte única) numa cena
       three mínima. UMA por página, e é o canvas que muda de card: a sala nasce de
       novo a cada abertura, e um desenhista novo por vez ficava preso às peças que
       o boneco divide com o jogo, com a sala anterior inteira atrás (653 nós por ida
       e volta). O laço para quando ela some (offsetParent null). */
    let preview = null;
    /* no headset ninguém vê esta tela: o boneco dela compilava programa num segundo contexto de
       vídeo enquanto a sala se redesenhava. Para com o headset na cara e volta ao tirar */
    const naTela = () => { const r = window.__MP && window.__MP.renderer; return !(r && r.xr && r.xr.isPresenting); };
    let voltaDoVr = false;
    function criarPreview(cv) {
      const THREE = window.__MP && window.__MP.THREE;
      const dbg = window.__BR_debug;
      if (!THREE || !dbg || typeof dbg.buildBody !== 'function') return null;
      let renderer;
      try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); }
      catch (e) { return null; } // sem contexto WebGL extra: preview é opcional
      const w = cv.clientWidth || 132, h = cv.clientHeight || 168;
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(w, h, false);
      const scene = new THREE.Scene();
      const cam = new THREE.PerspectiveCamera(32, w / h, 0.1, 50);
      cam.position.set(0, 1.05, 4.6); cam.lookAt(0, 0.95, 0);
      scene.add(new THREE.HemisphereLight(0xdfefff, 0x2a2f38, 1.15));
      const key = new THREE.DirectionalLight(0xffffff, 1.25); key.position.set(2.5, 4, 3.5); scene.add(key);
      const bonecos = window.__MP.criarBonecos({ scene });   // o MESMO desenho da partida, nesta cena
      const body = dbg.buildBody(S.myColors, bonecos);
      scene.add(body.g);
      bonecos.entra(body);
      let raf = 0, t = 0;
      function loop() {
        raf = 0;
        if (cv.offsetParent === null || !naTela()) return;
        t += 0.016; body.g.rotation.y = 0.5 + t * 0.7;
        renderer.render(scene, cam);
        raf = requestAnimationFrame(loop);
      }
      return { cv, retint(colors) { body.retint(colors); }, girar() { if (!raf) loop(); } };
    }
    function initPreview() {
      const xr = window.__MP && window.__MP.renderer && window.__MP.renderer.xr;
      if (xr && xr.addEventListener && !voltaDoVr) { voltaDoVr = true; xr.addEventListener('sessionend', () => { if (lobby.offsetParent) initPreview(); }); }
      if (!naTela()) return;
      const cv = document.getElementById('brPreview');
      if (!cv || !(preview || (preview = criarPreview(cv)))) return;
      if (cv !== preview.cv) { cv.replaceWith(preview.cv); preview.retint(S.myColors); }
      preview.girar();
    }
    function applyColors(cols) { // aplica 4 cores nos inputs + salva + preview + hello
      S.myColors = window.BRColors.sanitizeColors(cols);
      const inputs = lobby.querySelectorAll('.brCol4');
      inputs.forEach(inp => { inp.value = S.myColors[+inp.dataset.i]; });
      gravarPref('br_colors', JSON.stringify(S.myColors));
      if (preview) preview.retint(S.myColors);
      sendHello();
    }
    function wireLobby() {
      const nickEl = document.getElementById('brNick');
      if (nickEl) nickEl.addEventListener('input', () => {
        S.nick = nickEl.value.trim().slice(0, 14) || S.nick;
        gravarPref('br_nick', S.nick);
        sendHello();
      });
      for (const inp of lobby.querySelectorAll('.brCol4')) {
        inp.addEventListener('input', () => {
          S.myColors[+inp.dataset.i] = inp.value;
          gravarPref('br_colors', JSON.stringify(S.myColors));
          if (preview) preview.retint(S.myColors);
          sendHello();
        });
      }
      for (const b of lobby.querySelectorAll('.brPreset')) b.addEventListener('click', () => applyColors(PRESETS[+b.dataset.p].c));
      const rnd = document.getElementById('brRandom');
      if (rnd) rnd.addEventListener('click', () => applyColors([randColor(), randColor(), randColor(), randColor()]));
      if (lobby.offsetParent) initPreview();
      const btn = document.getElementById('brStartBtn');
      if (btn) btn.addEventListener('click', () => socket.emit('requestStart'));
      const fg = { golem: document.getElementById('fgGolem'),
        animais: document.getElementById('fgAnimais'), zumbis: document.getElementById('fgZumbis'),
        cidade: document.getElementById('fgCidade'), alien: document.getElementById('fgAlien'),
        gas: document.getElementById('fgGas'),
        bots: document.getElementById('fgBots'), ciclo: document.getElementById('fgCiclo'),
        tempo: document.getElementById('fgTempo') };
      const syncFlagsUI = () => {
        const isHost = INIT.id === S.hostId;
        if (fg.golem) { fg.golem.checked = S.flags.golem; fg.golem.disabled = !isHost; }
        if (fg.animais) { fg.animais.checked = S.flags.animais; fg.animais.disabled = !isHost; }
        if (fg.zumbis) { fg.zumbis.checked = !!S.flags.zumbis; fg.zumbis.disabled = !isHost; }
        if (fg.cidade) { fg.cidade.checked = S.flags.cidade !== false; fg.cidade.disabled = !isHost; }
        if (fg.alien) { fg.alien.checked = S.flags.alien !== false; fg.alien.disabled = !isHost; }
        if (fg.gas) { fg.gas.value = S.flags.gas || 'auto'; fg.gas.disabled = !isHost; }
        if (fg.bots) { fg.bots.value = String(S.flags.bots || 0); fg.bots.disabled = !isHost; }
        if (fg.ciclo) { fg.ciclo.value = S.flags.ciclo; fg.ciclo.disabled = !isHost; }
        if (fg.tempo) { fg.tempo.value = S.flags.tempo || 'normal'; fg.tempo.disabled = !isHost; }
      };
      window.__BR_syncFlagsUI = syncFlagsUI;
      syncFlagsUI();
      const sendFlags = () => socket.emit('setFlags',
        { golem: fg.golem.checked, animais: fg.animais.checked, zumbis: fg.zumbis.checked,
          cidade: fg.cidade.checked, alien: fg.alien.checked, gas: fg.gas.value,
          bots: +fg.bots.value, ciclo: fg.ciclo.value, tempo: fg.tempo.value });
      for (const k of ['golem', 'animais', 'zumbis', 'cidade', 'alien', 'gas', 'bots', 'ciclo', 'tempo'])
        if (fg[k]) fg[k].addEventListener('change', sendFlags);
      const hIn = document.getElementById('brHostCode'), hBtn = document.getElementById('brHostBtn');
      if (hBtn) hBtn.addEventListener('click', () => claimHost(hIn.value));
      if (hIn) hIn.addEventListener('keydown', e => { if (e.key === 'Enter') claimHost(hIn.value); });
      /* Configurações de gráfico/áudio direto do lobby. ANTES o nó #settings
         era MOVIDO pra dentro do card e devolvido no VOLTAR — o painel de
         configurações do jogo inteiro morava, por alguns cliques, dentro de
         um elemento que este arquivo reescreve com innerHTML. Agora os dois
         painéis são irmãos dentro do #panel e só se revezam: o menu troca
         qual está aberto, ninguém move nada, e o VOLTAR das configurações
         devolve o lobby (game.js, MENU.voltar). */
      const cfgBtn = document.getElementById('brCfgBtn');
      if (cfgBtn) cfgBtn.addEventListener('click', () => G.MENU.open('settings', 'mp'));
      renderGlobal(window.__BR_lastGlobalTop || INIT.globalTop);
      refreshLobbyRoster();
    }
    /* ÚNICO lugar do arquivo que reescreve o conteúdo do lobby. Antes havia
       dois, e cada um precisava LEMBRAR de resgatar o #settings emprestado —
       esquecer destruía as configurações do jogo sem um erro no console.
       Hoje o #settings é irmão do lobby (nunca filho) e a asserção abaixo é
       só a rede: se algum dia alguém voltar a enfiá-lo aqui dentro, o
       estrago aparece no console em vez de sumir em silêncio. */
    function setLobbyHtml(html) {
      const st = document.getElementById('settings');
      if (st && st.closest('#brLobby'))
        console.error('[BR] #settings está DENTRO do lobby — reescrever aqui destrói o painel do jogo');
      if (preview) preview.cv.remove();   // senão ele segura o card que está saindo
      lobby.innerHTML = html;
    }
    const soltarMouse = () => {
      // painel na tela exige mouse livre: sem isto, quem entrou com o jogo
      // rodando (pointer lock) ficava preso sem conseguir clicar/editar
      try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
    };
    /* O jogador já escolheu jogo SOLO: o BR não pode tomar a tela quando o
       servidor volta ou quando uma partida começa sem ele. */
    const soloEscolhido = () => !!window.__MP_soloOnly;
    /* A página abre na ESCOLHA DE MODO. Direto na sala só para quem já estava
       nela (a partida seguinte recarrega a página) ou veio por um link de
       anfitrião. Vale por aba: visita nova começa pela escolha. */
    const naSala = () => {
      if (new URLSearchParams(location.search).get('host')) return true;
      try { return sessionStorage.getItem('br_sala') === '1'; } catch (e) { return false; }
    };
    const LOBBY = {
      lembrar(sim) { try { if (sim) sessionStorage.setItem('br_sala', '1'); else sessionStorage.removeItem('br_sala'); } catch (e) { /* sem armazenamento: abre na escolha */ } },
      abertura() {
        if (soloEscolhido()) return;
        if (naSala()) { LOBBY.show(); return; }
        setLobbyHtml(lobbyHtml());   // pronta por trás; a prévia 3D nasce quando a sala abre
        lobby.style.display = 'flex';
        wireLobby();
      },
      show(extra) {
        if (soloEscolhido()) return;
        soltarMouse();
        LOBBY.lembrar(true);
        if (LOBBY.aoAbrir) LOBBY.aoAbrir();   // br-game.js: a nave é montada enquanto se espera
        setLobbyHtml(lobbyHtml(extra));
        lobby.style.display = 'flex';
        /* NÃO chama MENU.mostrar(): o lobby nunca interrompe uma partida em
           andamento. Com o jogo rodando ele fica pronto dentro do menu e
           aparece quando o jogador abrir o menu. */
        G.MENU.open('mp');
        wireLobby();
      },
      hide() {
        LOBBY.lembrar(true);   // a partida começou: a próxima recarrega e volta para a sala
        lobby.style.display = 'none';
        if (G.MENU.painel === 'mp') G.MENU.close();
        G.MENU.esconder(); // devolve a tela se a pausa tiver sido do painel
      },
      setRoster(list) { lastRosterList = list; refreshLobbyRoster(); },
      renderGlobal,
      countdown(n) {
        // quem ainda estava na escolha de modo cai junto: a contagem não pode chegar calada
        if (!soloEscolhido() && G.MENU.painel !== 'mp') LOBBY.show();
        const card = lobby.querySelector('.brCard');
        if (!card) return;
        let c = document.getElementById('brCountBig');
        if (!c) { c = document.createElement('div'); c.id = 'brCountBig'; c.className = 'brCount'; card.insertBefore(c, card.children[2]); }
        c.textContent = n > 0 ? n : 'VAI!';
      },
      overlay(html) { // telas de eliminação/fim de partida usam o mesmo painel
        if (soloEscolhido()) return;
        soltarMouse();
        /* A TELA DE MORTE SAI DE CENA SOZINHA. Ela é `position: fixed` no
           z-index 200 e o menu inteiro vive no 100: deixar o "VOCÊ MORREU" no
           ar esconderia justamente o recap que o explica. Isto era tirado aqui
           na mão; agora MORTO e PAUSA são mutuamente exclusivos no setPaused
           (game.js, ver Morte) e o G.MENU.mostrar() logo abaixo já resolve —
           por qualquer caminho que traga o menu pra frente, não só por este. */
        setLobbyHtml(`<div class="brCard">${html}</div>`);
        lobby.style.display = 'flex';
        G.MENU.open('mp');
        /* ...estas SIM interrompem: são o desfecho da partida do jogador e
           precisam ser vistas. Menu na tela = pausa (e em BR a pausa avisa
           que a partida continua). */
        G.MENU.mostrar();
      },
    };
    window.__MP_lobby = LOBBY; // hook de QA/menu: redesenhar o lobby de fora

    socket.on('flags', f => {
      S.flags = f;
      if (window.__BR_syncFlagsUI) window.__BR_syncFlagsUI();
    });
    /* a resposta diz a fase do servidor (MP-1): quem terminou de carregar
       depois do `matchStart` descobre que a partida começou sem ele — o BR
       (br-game.js, `__BR_aoHello`) decide; os ouvintes dele são registrados
       neste mesmo bloco síncrono, antes de qualquer resposta chegar */
    socket.emit('hello', { nick: S.nick, colors: S.myColors },
      r => { if (window.__BR_aoHello) window.__BR_aoHello(r); });

    /* ---------- a sala caiu com o lobby na tela ----------
       Não havia NENHUM tratamento de queda: com o socket morto o lobby seguia
       dizendo "AGUARDANDO O ANFITRIÃO..." pra sempre. Agora o botão conta a
       verdade na hora, e é só isso que precisa acontecer: o lobby divide o
       #panel com o resto do menu, então o SOLO segue na tela e alcançável do
       lado dele. (A etapa 1 precisava ESCONDER o lobby depois de 8 s pra
       devolver o menu ao jogador — escada que o menu único aposentou.) */
    socket.on('disconnect', () => {
      window.__MP_ping = null;   // o último número da sala ficava na tela do solo inteiro
      const btn = document.getElementById('brStartBtn');
      if (btn) { btn.disabled = true; btn.textContent = '⚠ CONEXÃO CAIU — RECONECTANDO...'; }
    });
    socket.on('connect', () => {
      if (window.__MP_soloOnly) return; // o jogador já saiu pro solo: não sequestrar a tela
      refreshLobbyRoster();
    });

    /* ---------- reconexão ----------
       O servidor emite um `init` FRESCO em toda conexão. Uma reconexão ainda
       no LOBBY, com a MESMA seed, não precisa derrubar a página: basta adotar
       o init novo (id/host/roster) e reapresentar o hello. Isso importa em
       máquina fraca: o boot bloqueia a main thread por vários segundos, o
       transporte do engine.io pode cair NO MENU e o reload jogava o jogador
       de volta pro início do carregamento (raiz do cancelamento em cadeia de
       test/br-drops: o id renascia e o __MP_init ficava órfão).
       Durante a partida (ou se a seed mudou — nextMatch no vácuo), o mundo já
       divergiu: recarregar segue sendo o único caminho limpo. */
    /* O servidor SÓ emite `init` no evento de conexão, e o primeiro já foi
       consumido pelo bootstrap do game.js antes deste handler existir. Logo,
       todo `init` visto aqui É uma reconexão — sem depender do listener
       `reconnect` do manager (que o harness de QA remove junto com o reload).
       O listener de socket vive lá no game.js desde o boot do módulo, porque
       br-game.js pode demorar a baixar e a reconexão não espera por ele; aqui
       o BR só ASSUME o posto, que é quem conhece a fase da partida. Preencher
       o slot (em vez de registrar um segundo listener) é a guarda contra
       adotar o mesmo init duas vezes. */
    /* código do anfitrião guardado (URL ou navegador). Função declarada: o
       handler de `init` abaixo é registrado ANTES do bloco de boot que a usa. */
    function savedHostCode() {
      const urlCode = new URLSearchParams(location.search).get('host');
      if (urlCode) return urlCode;
      try { return localStorage.getItem('br_hostcode'); } catch (e) { return null; }
    }

    window.__MP_onInit = d => {
      const preMatch = S.phase === 'LOBBY' || S.phase === 'ENDED';
      if (preMatch && window.__MP_init && d.worldSeed === window.__MP_init.worldSeed) {
        Object.assign(window.__MP_init, d);  // id novo, host/roster atuais
        sendHello();                         // reapresenta nick/cores na sala
        /* O POSTO DE ANFITRIÃO CAIU JUNTO COM O SOCKET ANTIGO: o servidor
           libera hostId no disconnect, e quem re-reivindica pelo código salvo
           é o BOOT — que não roda de novo neste caminho. Sem isto a sala volta
           sem anfitrião, o botão vira "SEM ANFITRIÃO" pra todo mundo e ninguém
           inicia partida até alguém redigitar o código num campo vazio. */
        const code = savedHostCode();
        if (code) claimHost(code, true);
      } else {
        // em partida o mundo já divergiu: recarregar é o caminho limpo.
        // Hookável (padrão __MP_respawn): o harness de QA neutraliza para
        // preservar o contexto da página e inspecionar o estado.
        (window.__MP_reload || (() => location.reload()))();
      }
    };

    /* ---------- ping (mostrado ao lado do FPS quando habilitado) ---------- */
    let relogio = null;   // a melhor amostra do relógio do servidor (menor ida e volta)
    function pingar() {
      // Uma aba suspensa pode retomar enquanto o transporte antigo ainda
      // fecha. Emitir nesse intervalo faz o WebSocket tentar escrever em
      // CLOSING/CLOSED; a reconexão cuidará do próximo ping válido.
      if (!socket.connected) return;
      const t0 = performance.now();
      socket.timeout(4000).emit('pingx', (err, horaServidor) => {
        if (!err) {
          ouviu(); chegouTudo();
          const rtt = performance.now() - t0;
          window.__MP_ping = Math.round(rtt);
          S.halfRtt = rtt / 2; // o serverNow chegou atrasado ~meia viagem
          /* o RELÓGIO da partida pela hora do servidor (algoritmo de Cristian):
             a amostra de MENOR ida e volta dos últimos 30 s, na mesma convenção
             do init e do matchStart (hora do servidor − chegada; o `S.now`
             soma a meia viagem). Antes o offset nascia no boot, com o
             `serverNow` de um init recebido segundos antes — quem entrava no
             meio via a partida 2–6,6 s atrasada (MP-6). */
          if (Number.isFinite(horaServidor)) {
            const agora = performance.now();
            if (!relogio || rtt <= relogio.rtt || agora - relogio.t > 30000) {
              relogio = { rtt, t: agora };
              S.clockOffset = horaServidor - Date.now();
            }
          }
        }
      });
    }
    pingar();   // o 1º já no boot: quem entra no meio não espera 2 s com o relógio velho
    setInterval(pingar, 2000);

    /* ---------- a conexão cai com a partida correndo ----------
       O mundo parava, os tiros não contavam e a tela não dizia nada. Conta-se o
       SILÊNCIO do servidor: a conexão que morre sem fechar (elevador, túnel, troca de
       rede) o transporte só nota até 45 s depois. Com a sala quieta, um `pingx`
       pergunta. Cada volta do relógio soma no máximo meio segundo: página congelada ou
       em segundo plano não é servidor mudo, e o que chegou está na fila dela. */
    const PERGUNTA_MS = 500, SEGURA_MS = 1000, AVISA_MS = 1500, DESISTE_MS = 6000;
    let silencio = 0, voltaEm = performance.now(), semRede = false;
    const jogando = () => !window.__MP_soloOnly && /^(SHIP|FALL|PLAY|SPECT)$/.test(S.phase);
    function ouviu() { silencio = 0; if (semRede) avisarQueda(false); }
    function avisarQueda(caiu) {
      semRede = S.semRede = caiu;
      topBar.classList.toggle('semrede', caiu);
      if (G.XR.presenting && !caiu && painelDiz()) G.XRHud.mensagem(' ', 1);
    }
    /* no headset a tela do computador não existe: o mesmo aviso no painel dele, dito
       de novo se outro perigo o tirou de lá */
    const painelDiz = () => { const a = G.XRHud.estado().aviso; return !!a && a.visivel && /CONEXÃO CAIU/.test(a.texto); };

    /* POSIÇÃO VELHA NÃO SAI. Com a conexão caída a biblioteca guarda até o que é
       volátil, e a muda empilha tudo no caminho: a volta despejava segundos de posições
       de uma vez, e a de agora, metros adiante, virava salto recusado. Sem notícia do
       servidor o `state` não sai. O que já estava no caminho chega antes do próximo
       `pingx`: da resposta dele até a posição de agora caber no tempo, espera. */
    const volatil = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(socket), 'volatile').get;
    let noCaminho = false, soltaEm = 0, saiu = null, quis = null;
    const calado = { emit(ev, d) { if (ev === 'state') quis = d.pos; } };
    Object.defineProperty(socket, 'volatile', { get: () => (
      socket.connected && !noCaminho && performance.now() >= soltaEm ? volatil.call(socket) : calado) });
    socket.onAnyOutgoing((ev, d) => { if (ev === 'state') saiu = d.pos; });
    /* o `state` não está saindo (rede caída, ou esperando o que ficou no caminho): para o servidor quem está no
       veículo ficou sem ninguém, e a tela dele faz a mesma conta (br-game.js `mudo`) */
    S.calado = () => !socket.connected || noCaminho || performance.now() < soltaEm;
    function chegouTudo() {
      if (!noCaminho) return;
      noCaminho = false;
      const m = saiu && quis ? Math.hypot(quis[0] - saiu[0], quis[1] - saiu[1], quis[2] - saiu[2]) : 0;
      soltaEm = performance.now() + Math.min(3000, m / 45 * 1000);
    }
    /* o tiro dado sem rede também não vale na volta: acertaria quem já saiu dali */
    const SO_NA_HORA = /^(shotFired|shotHit|explosionHit|vehicleHit|vehicleBlast|bossHit)$/;

    socket.onAny(ouviu);
    socket.on('connect', () => { ouviu(); chegouTudo(); });
    socket.on('disconnect', motivo => { if (motivo !== 'io client disconnect') silencio = AVISA_MS; vigiar(); });
    function vigiar() {
      const t = performance.now();
      silencio += Math.min(500, t - voltaEm); voltaEm = t;
      if (!jogando()) { if (semRede) avisarQueda(false); return; }
      if (!socket.connected) socket.sendBuffer = socket.sendBuffer.filter(p => !SO_NA_HORA.test(p.data[0]));
      if (silencio >= PERGUNTA_MS || noCaminho) pingar();
      if (socket.connected && silencio >= SEGURA_MS) noCaminho = true;
      if (silencio >= AVISA_MS) {
        if (!semRede) avisarQueda(true);
        if (G.XR.presenting && !painelDiz()) G.avisoVR('⚠ CONEXÃO CAIU<small>reconectando</small>', 10000, { nivel: 3, canal: 'rede' });
      }
      // muda há segundos: a rede nova não ressuscita a conexão velha, e esperar por ela custa até 45 s
      if (socket.connected && silencio >= DESISTE_MS) socket.io.engine.close();
    }
    setInterval(vigiar, 250);

    /* ---------- reivindica anfitrião: código salvo ou ?host=CODIGO na URL ----------
       mesma fonte usada pela reconexão no lobby (ver handler de `init`) */
    { const code = savedHostCode(); if (code) claimHost(code, true); }

    /* entrega tudo pra parte 2 (lógica da partida) */
    window.__BR_game.start({ MP, G, INIT, socket, S, UI, LOBBY, esc, seededRng });
  }
})();
