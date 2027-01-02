/* ================================================================
   CLIENTE BATTLE ROYALE — parte 2: lógica da partida.
   Avatares voxel, nave alienígena, paraquedas, zona de gás, baús,
   balística de projétil, boss sincronizado, espectador e vitória.
   Carregado pelo multiplayer-client.js; conversa com o jogo só por
   window.__MP / window.__game (nada do jogo é modificado aqui).
   ================================================================ */
(function () {
  'use strict';

  function start(ctx) {
    const { MP, G, INIT, socket, S, UI, LOBBY, esc } = ctx;
    const THREE = MP.THREE;
    const LIM = MP.CFG.WORLD_SIZE / 2;
    const A = G.arsenal;
    const KNIFE = 5; // índice da faca no arsenal
    // posicional com o arsenal (A): 6=SNIPER "AGULHA", 7=ESCOPETA "RAJADA"
    // (a rajada usa o código ESCOPETA — mesmo alcance de 120m no servidor)
    const WEAPON_CODES = ['FUZIL', 'ESCOPETA', 'DMR', 'BAZUCA', 'PLASMA', 'FACA', 'SNIPER', 'ESCOPETA'];
    const weaponCode = value => {
      const raw = String(value || '').toUpperCase();
      return WEAPON_CODES.find(code => raw === code || raw.startsWith(code + ' ')) || 'FACA';
    };
    const localWeaponCode = () => WEAPON_CODES[A.indexOf(G.gun)] || weaponCode(G.gun && G.gun.name);
    /* A DICA CITA O CONTROLE QUE ESTÁ NA MÃO: a tecla que o jogador escolheu, o
       botão da tela ou o do Touch. Mesma fonte dos primeiros passos
       (js/primeirospassos.js); perguntado na hora, porque dá para remapear e
       para entrar e sair do headset no meio da partida. */
    const aparelho = () => (G.XR && G.XR.presenting ? 'quest' : G.isMobile ? 'toque' : 'pc');
    const nomeDoControle = acao => esc(G.Passos.controle(acao, aparelho()));
    const PULO = () => {
      const n = nomeDoControle('jump'), onde = aparelho();
      return onde === 'pc' ? `[${n}]` : onde === 'toque' ? `botão ${n}` : n;
    };
    // a dica do BR também aparece dentro do headset (o rótulo do baú já é do mundo;
    // a da nave conta os segundos e é legenda fixa lá: game.js, legendaDoEspectador)
    const dicaDaTela = UI.hint;
    UI.hint = (html, ms) => { dicaDaTela(html, ms); if (html && !/ABRIR BAÚ|NA NAVE/.test(html)) G.avisoVR(html, 4500); };
    // Quem entra durante PLAYING recebe apenas `init`, não `matchStart`.
    // Aplicar as flags aqui mantém o mesmo PvE para late join e participantes.
    window.__BR_zumbis = !!(S.flags && S.flags.zumbis);
    window.__BR_alien = !S.flags || S.flags.alien !== false;

    /* encaminha estado do evento da cidade (o script pode bootar depois) */
    function sendCity(c) {
      if (window.__CityDestruction) window.__CityDestruction.sync(c);
      else setTimeout(() => sendCity(c), 200);
    }
    if (INIT.cityDestruction && INIT.cityDestruction.eventId) sendCity(INIT.cityDestruction);
    socket.on('cityDestruction', c => sendCity(c));

    /* =============== avatares voxel dos outros jogadores =============== */
    const remotes = new Map();
    window.__MP_remotePlayers = []; // varrido pelo fire() do jogo (inclui o boss)

    /* corpo, arma, paraquedas e nome de TODOS num comando de desenho cada
       (js/bonecos.js); aqui ficam a pose, as cores e as regras */
    const Bonecos = MP.criarBonecos({ scene: MP.scene });
    /* o molde das armas remotas gastava 216 números do Math.random semeado aqui;
       sem gastá-los, todo sorteio seguinte da partida sai do lugar */
    for (let i = 0; i < 216; i++) Math.random();

    /* ================================================================
       POSTURA DO BONECO REMOTO — agachar de verdade.
       O `crouch` do playerUpdate (0 = em pé, 1 = agachado) já vem limitado
       pelo servidor (server.js crouchFromState: número em [0, 1], só a pé, e
       quem anda rápido demais para estar agachado chega EM PÉ).

       O olho de quem agacha desce 0,58 m (game.js: 1,62 → 1,04). A cabeça do
       boneco desce os MESMOS 0,58 m — o que o outro vê de mim fica onde está
       o meu olho —, o tronco inclina 20° à frente pivotando no quadril, a
       cabeça fica de pé (pivô no pescoço) e as pernas dobram: uma à frente,
       a outra ajoelhada atrás. Topo do capacete: 1,91 → 1,33 m, o topo da
       lâmina mais alta da grama (js/grass.js: 1,4 × 0,95).

       As esferas de acerto saem da MESMA conta (`esferasDoCorpo`), não de
       números soltos: quem agacha fica menor para quem atira, e a esfera não
       sai de dentro da peça desenhada. */
    const AGACHA = (() => {
      const { QUADRIL, PESCOCO } = MP.criarBonecos;  // em pé: topo da perna, topo do tronco
      const CABECA = 1.66 - PESCOCO;                 // centro da cabeça acima do pescoço
      const TRONCO = 1.1 - QUADRIL;                  // centro do tronco acima do quadril
      const QUEDA = 1.62 - 1.04;                     // quanto o olho desce (game.js eyeH)
      const INCLINA = 20 * Math.PI / 180;
      const PERNA = 0.79;                            // quadril → sola da bota
      const quadril = c => 1.66 - QUEDA * c - CABECA - (PESCOCO - QUADRIL) * Math.cos(INCLINA * c);
      // ângulo da perna agachada: a bota chega ao chão com o quadril baixo
      const PERNA_ANG = Math.acos(Math.min(1, quadril(1) / PERNA));
      return { QUADRIL, PESCOCO, CABECA, TRONCO, QUEDA, INCLINA, PERNA_ANG, quadril };
    })();
    /* aplica a postura `c` (e a passada `sw` da caminhada) no boneco */
    function poseAgachado(body, c, sw) {
      const q = AGACHA.quadril(c), inc = AGACHA.INCLINA * c;
      body.upper.position.y = q;
      body.upper.rotation.x = -inc;                 // tronco à frente (frente = -Z)
      body.head.rotation.x = inc;                   // cabeça de pé
      body.legL.position.y = q; body.legR.position.y = q;
      const passo = 1 - 0.6 * c;                    // agachado anda de passo curto
      body.legL.rotation.x = sw * passo + AGACHA.PERNA_ANG * c;    // à frente
      body.legR.rotation.x = -sw * passo - AGACHA.PERNA_ANG * c;   // ajoelhada atrás
    }
    /* centros das esferas de acerto no referencial do boneco (pé = 0):
       cabeça, tronco e pernas, com o avanço `f` (m à frente) da inclinação */
    function esferasDoCorpo(c) {
      const q = AGACHA.quadril(c), inc = AGACHA.INCLINA * c;
      const s = Math.sin(inc), co = Math.cos(inc), nq = AGACHA.PESCOCO - AGACHA.QUADRIL;
      return {
        cabeca: { y: q + nq * co + AGACHA.CABECA, f: nq * s },
        tronco: { y: q + AGACHA.TRONCO * co, f: AGACHA.TRONCO * s },
        pernas: { y: 0.42 - 0.17 * c, f: 0 },
        quadril: q,
      };
    }

    /* silhueta da arma remota por classe. Estado 100% visual — heldWeapon
       continua sanitizado por weaponCode() e nunca vira autoridade de dano. */
    function applyRemoteWeapon(rp) {
      if (rp.body.weapon.userData.weaponClass !== rp.heldWeapon) rp.body.empunhar(rp.heldWeapon);
    }
    /* saque/coldre da arma remota: rampa curta de escala no lugar do pop
       instantâneo (nave/queda/faca). dt clampado ⇒ a transição dura no
       mínimo 3 frames mesmo num frame lento. Zero alocação por frame. */
    const HOLSTER_T = 0.15; // s de escala 0<->1
    function stepHolster(cur, tgt, dt) {
      const step = Math.min(dt, 0.05) / HOLSTER_T;
      return cur < tgt ? Math.min(tgt, cur + step) : Math.max(tgt, cur - step);
    }

    /* boneco voxel low-poly: cabeça, tronco, braços, pernas + visor. `fabrica`:
       a do retrato do lobby é outra cena (multiplayer-client.js) */
    function buildVoxelBody(colors, fabrica = Bonecos) {
      const limpas = c => window.BRColors.sanitizeColors(c);   // hex válido → nunca branco
      const body = fabrica.corpo(limpas(colors));
      // re-tingir o boneco JÁ criado quando as cores mudam (R5 + preview do lobby).
      // Só é chamado na MUDANÇA (guarda por colorsKey).
      const { retint } = body;
      body.retint = c => retint(limpas(c));
      return body;
    }

    function makeRemote(id, nk, colors, pos) {
      const body = buildVoxelBody(colors);
      const group = body.g;
      const nome = Bonecos.entra(body, { nome: (nk || '???').slice(0, 14) });
      if (Array.isArray(pos)) group.position.set(pos[0], pos[1], pos[2]);
      MP.scene.add(group);
      const rp = {
        id, nick: nk || '???', alive: true, isBoss: false,
        group, body, targetPos: group.position.clone(), yaw: 0, targetYaw: 0,
        chute: false, ship: false, fall: false, landed: false, car: -1, heli: false, bot: false,
        heliMotion: { speed: 0, turn: 0, at: 0 },
        carHintIdx: -1, carHintPos: null, carHintYaw: 0, // dica visual das rodas do carro remoto
        shipLocalTgt: null, shipLocalCur: null,
        heldWeapon: 'FACA', wpnScale: 0, fireT: 0, hitT: 0, deadT: 0,
        lastPos: group.position.clone(), speed: 0, walkPh: 0,
        // pacotes de posição no relógio de quem mandou: desenho no passado
        // recente, entre os dois que cercam o instante (js/interp-rede.js)
        interp: MP.InterpRede.criarInterpolador(),
        // postura: `crouchTgt` é a do servidor; `crouch` é a DESENHADA (anda
        // suave até a outra no brTick) — esferas e perna seguem a desenhada
        crouch: 0, crouchTgt: 0, nome,
        sphCache: [
          { c: new THREE.Vector3(), r: 0.28, part: 'head' },
          { c: new THREE.Vector3(), r: 0.42, part: 'body' },
          { c: new THREE.Vector3(), r: 0.34, part: 'body' }, // pernas (dano reduzido via hitPos.y)
        ],
        hitSpheres() {
          const p = this.group.position;
          const e = esferasDoCorpo(this.crouch);
          // frente do boneco = -Z girado por yaw (o mesmo yaw do desenho)
          const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
          this.sphCache[0].c.set(p.x + fx * e.cabeca.f, p.y + e.cabeca.y, p.z + fz * e.cabeca.f);
          this.sphCache[1].c.set(p.x + fx * e.tronco.f, p.y + e.tronco.y, p.z + fz * e.tronco.f);
          this.sphCache[2].c.set(p.x, p.y + e.pernas.y, p.z);
          return this.sphCache;
        },
        /* `opt`: { head } no tiro/faca, { kind, impact, at } no explosivo.
           Nada de feedback de tela aqui — quem desenha é o portão de
           predição (queueHit/queueBlast), depois de confirmar que o
           servidor aceitaria este acerto. */
        damage(dmg, hitPos, opt) {
          // perna dói menos: abaixo do quadril DESENHADO (agachado ele desce)
          if (hitPos && hitPos.y < this.group.position.y + AGACHA.quadril(this.crouch)) dmg *= 0.8;
          // explosivo NÃO viaja pelo shotHit: lá a arma equipada e a posição
          // do atirador seriam validadas (granada com FACA = rejeitada a 4 m)
          if (opt && opt.impact) queueBlast(this.id, dmg, opt.kind, opt.impact, opt.at);
          else queueHit(this.id, Math.round(dmg), opt && opt.head, hitPos);
          return false; // morte confirmada pelo dono/servidor
        },
      };
      remotes.set(id, rp);
      window.__MP_remotePlayers.push(rp);
      return rp;
    }
    /* GPU: geometria e material de drop são só dele — sem dispose, cada um que
       some vazava memória de vídeo pra sempre */
    function disposeGroup(g) {
      g.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
      });
    }
    function removeRemote(id) {
      const rp = remotes.get(id);
      if (!rp) return;
      MP.scene.remove(rp.group);
      Bonecos.sai(rp.body);
      remotes.delete(id);
      const i = window.__MP_remotePlayers.indexOf(rp);
      if (i >= 0) window.__MP_remotePlayers.splice(i, 1);
    }

    /* ================================================================
       PORTÃO DE PREDIÇÃO — o hitmarker não pode mentir.

       O acerto em jogador remoto é 100% predição local: o servidor ainda
       vai validar alcance, imunidade de nave/queda, alvo já morto, teto de
       dano, anti-flood e orçamento — e, quando recusa, recusa em silêncio.
       O cliente mostrava hitmarker e número assim mesmo, ensinando o
       jogador a desconfiar do próprio feedback.

       A correção NÃO inventa evento de rede: aplica as MESMAS regras aqui
       (js/hitfeel-core.js espelha server.js) antes de desenhar qualquer
       coisa. Recusado = nada na tela E nada no fio — o cliente para até de
       gastar mensagem que seria descartada.
       ================================================================ */
    const HitCore = MP.HitCore;
    const hitGate = HitCore.createHitGate();
    const SHIP_IMMUNE_S = 8, FALL_GRACE_S = 30; // espelho de server.js (combatImmune)
    /* posição que o servidor tem de MIM: é a última que o `state` enviou
       (carro/heli reportam o veículo), não a do frame atual. Enquanto nada
       foi enviado ela não pode valer [0,0,0] — isso é o CENTRO do mapa, e
       o portão mediria alcance a partir de lá. */
    const sentPos = [0, 0, 0];
    let sentEver = false;
    function syncSentPos() {
      if (sentEver) return;
      sentPos[0] = MP.player.pos.x; sentPos[1] = MP.player.pos.y; sentPos[2] = MP.player.pos.z;
    }
    const matchRunning = () => S.phase === 'SHIP' || S.phase === 'FALL' || S.phase === 'PLAY';
    function immuneWindow(inShip, falling, landed) {
      if (!S.plan || !S.plan.ship) return false;
      const t = S.matchT(), fly = S.plan.ship.flyTime;
      if (inShip) return t <= fly + SHIP_IMMUNE_S;
      if (falling && !landed) return t < fly + FALL_GRACE_S;
      return false;
    }
    const iAmImmune = () => immuneWindow(S.phase === 'SHIP', S.phase === 'FALL', false);
    const remoteImmune = rp => immuneWindow(rp.ship, rp.fall, rp.landed);
    function dist3(a, bx, by, bz) { return Math.hypot(a[0] - bx, a[1] - by, a[2] - bz); }

    /* acertos agregados por alvo (escopeta = 1 mensagem, não 8) */
    const pendingHits = new Map();
    const _hitPool = [];
    let hitFlush = false, hitPoolN = 0;
    function queueHit(targetId, dmg, head, at) {
      let e = pendingHits.get(targetId);
      if (!e) {
        e = _hitPool[hitPoolN] || (_hitPool[hitPoolN] = { dmg: 0, head: false, x: 0, y: 0, z: 0 });
        hitPoolN++;
        e.dmg = 0; e.head = false;
        pendingHits.set(targetId, e);
      }
      e.dmg += dmg;
      e.head = e.head || !!head;
      if (at) { e.x = at.x; e.y = at.y; e.z = at.z; }
      if (hitFlush) return;
      hitFlush = true;
      queueMicrotask(flushHits);
    }
    const _dmgAt = new THREE.Vector3();
    const _missDe = new THREE.Vector3(); // origem do tiro recusado (replicação)
    // hook de QA: por que o último acerto passou ou não. Objeto REUSADO —
    // nada é alocado por tiro no caminho quente.
    const lastVerdict = { ok: false, reason: null, weapon: null, dist: 0, originDist: 0 };
    /* ORIGEM DO ACERTO — a mesma base que o `state` manda. Voando, o `state`
       leva a posição do HELICÓPTERO e o tiro sai de `Heli.group.position +
       1,6 m` (game.js); `MP.player.pos`, voando, é o CHÃO debaixo dele
       (js/heli.js recentra a grama por ali). Com o chão como origem, acima de
       ~6,5 m de altura a origem ficava a mais de 5 m de onde o servidor põe o
       atirador, e o portão daqui e o `shotHit` de lá recusavam todo acerto
       dado de cima. A pé e no carro (o carro escreve `player.pos`) segue o
       pé + 1,5 m de sempre. */
    function origemDoAcerto() {
      if (G.state.flying) {
        const g = G.Heli.group.position;
        return [g.x, g.y + 1.6, g.z];
      }
      return [MP.player.pos.x, MP.player.pos.y + 1.5, MP.player.pos.z];
    }
    function flushHits() {
      hitFlush = false;
      syncSentPos();
      const now = Date.now();
      const weapon = localWeaponCode();
      const running = matchRunning(), alive = !MP.player.dead, mineImmune = iAmImmune();
      const fromPos = origemDoAcerto();
      const originDist = dist3(sentPos, fromPos[0], fromPos[1], fromPos[2]);
      let head = false, any = false;
      for (const [tid, e] of pendingHits) {
        const rp = remotes.get(tid);
        const tp = rp && rp.targetPos; // posição de REDE: é a que o servidor tem
        const dist = tp ? dist3(sentPos, tp.x, tp.y, tp.z) : Infinity;
        const verdict = hitGate.admitShot(now, {
          weapon, dmg: Math.round(e.dmg), dist, originDist,
          playing: running, shooterAlive: alive,
          victimAlive: !!(rp && rp.alive),
          shooterImmune: mineImmune,
          victimImmune: !!rp && remoteImmune(rp),
        });
        lastVerdict.ok = verdict.ok; lastVerdict.reason = verdict.reason;
        lastVerdict.weapon = weapon; lastVerdict.dist = dist; lastVerdict.originDist = originDist;
        if (!verdict.ok) {
          /* RECUSADO ≠ INEXISTENTE. Sem `shotHit` o servidor não replica
             `playerFired` (é dele que sai o muzzle/tracer dos outros), e o
             game.js já tinha marcado o disparo como "acertou", então também não
             manda o `shotFired` de erro — o tiro sumia da tela e do ouvido de
             TODO MUNDO. Atirar em quem está de paraquedas (imune) ou no limite
             do alcance apagava o próprio disparo: a vítima levava rajada sem
             nenhuma pista audiovisual. Aqui ele volta a existir como o que de
             fato é: um tiro que não entrou. */
          if (tp && window.__BR_shotMiss) {
            _missDe.set(fromPos[0], fromPos[1], fromPos[2]);
            window.__BR_shotMiss(_missDe, tp, weapon);
          }
          continue;
        }
        socket.emit('shotHit', { targetId: tid, dmg: verdict.dmg, weapon, fromPos });
        rp.hitT = 0.3;                        // pisca vermelho no alvo: só em acerto REAL
        _dmgAt.set(e.x, e.y, e.z);
        MP.DmgNums.spawn(_dmgAt, verdict.dmg, e.head);
        any = true; head = head || e.head;
      }
      pendingHits.clear();
      hitPoolN = 0;
      if (any) {
        MP.showHitmarker(head ? 'head' : 'hit');
        if (head) MP.SFX.headshot(); else MP.SFX.hit();
      }
    }

    /* explosivo tem protocolo próprio no servidor, mas divide as MESMAS
       janelas de flood/orçamento — por isso passa pelo mesmo portão */
    const _impactArr = [0, 0, 0]; // scratch: granada acerta vários alvos de uma vez
    function queueBlast(targetId, dmg, kind, impact, at) {
      syncSentPos();
      const rp = remotes.get(targetId);
      const tp = rp && rp.targetPos;
      _impactArr[0] = impact.x; _impactArr[1] = impact.y; _impactArr[2] = impact.z;
      const verdict = hitGate.admitBlast(Date.now(), {
        kind, dmg: Math.round(dmg),
        distShooterToImpact: dist3(sentPos, impact.x, impact.y, impact.z),
        distImpactToVictim: tp ? dist3(_impactArr, tp.x, tp.y, tp.z) : Infinity,
        playing: matchRunning(), shooterAlive: !MP.player.dead,
        victimAlive: !!(rp && rp.alive),
        shooterImmune: iAmImmune(),
        victimImmune: !!rp && remoteImmune(rp),
        impact: _impactArr, victim: targetId,
      });
      if (!verdict.ok) return;
      socket.emit('explosionHit', {
        targetId, dmg: verdict.dmg, kind,
        impactPos: [impact.x, impact.y, impact.z],
      });
      rp.hitT = 0.3;
      if (at) { _dmgAt.copy(at); MP.DmgNums.spawn(_dmgAt, verdict.dmg, false); }
    }

    /* ================================================================
       VEÍCULO COM VIDA — a rede (decisão do dono, 2026-09-28: "carro pode
       segurar tiro, mas não... pra sempre!!"). A vida é do SERVIDOR; aqui
       só se REPORTA o acerto que parou numa lataria (`vehicleHit`, e
       `vehicleBlast` no estilhaço), pelo MESMO portão do tiro em jogador —
       as janelas de cadência/orçamento são as mesmas no servidor. Quem
       desconta, difunde e explode é ele (vehicleHp/Burning/Exploded).
       ================================================================ */
    const VEI = G.Veiculos;
    const VEI_JANELA = [];     // { t, d }: teto de dano EM VEÍCULO por segundo (espelho)
    function veiculoCabe(now, dano) {
      while (VEI_JANELA.length && now - VEI_JANELA[0].t >= 1000) VEI_JANELA.shift();
      let soma = 0;
      for (const e of VEI_JANELA) soma += e.d;
      const teto = VEI.regra.VEICULO_DANO_POR_S;
      if (soma + dano > teto) return false;
      VEI_JANELA.push({ t: now, d: dano });
      return true;
    }
    const distAoVeiculo = (item, x, y, z) => Math.max(0,
      Math.hypot(item.pose.x - x, item.pose.y - y, item.pose.z - z) - VEI.TIPOS[item.tipo].raio);
    /* bala: agregada por veículo (a escopeta vira 1 mensagem, não 8) */
    const pendVei = new Map();
    let veiFlush = false;
    function flushVeiculos() {
      veiFlush = false;
      syncSentPos();
      const now = Date.now();
      const fromPos = origemDoAcerto();
      const originDist = dist3(sentPos, fromPos[0], fromPos[1], fromPos[2]);
      for (const [item, e] of pendVei) {
        const teto = VEI.ARMAS[e.weapon] || 0;   // faca e explosivo não vêm por aqui
        const dano = Math.min(Math.round(e.dmg), teto);
        const verdict = hitGate.admitShot(now, {
          weapon: e.weapon, dmg: dano, dist: distAoVeiculo(item, sentPos[0], sentPos[1], sentPos[2]), originDist,
          playing: matchRunning(), shooterAlive: !MP.player.dead, victimAlive: item.inteiro,
          shooterImmune: iAmImmune(), victimImmune: false,
        });
        if (!teto || !verdict.ok || !veiculoCabe(now, verdict.dmg)) continue;
        socket.emit('vehicleHit', { v: item.id, dmg: verdict.dmg, weapon: e.weapon, fromPos });
      }
      pendVei.clear();
      // a bomba do posto (js/posto.js): o mesmo portão, com `bomba` no lugar de `v`
      for (const [i, e] of pendBomba) {
        const teto = VEI.ARMAS[e.weapon] || 0, b = G.Posto && G.Posto.bombas[i];
        if (!b) continue;
        const dano = Math.min(Math.round(e.dmg), teto);
        const verdict = hitGate.admitShot(now, {
          weapon: e.weapon, dmg: dano, dist: distABomba(b, sentPos[0], sentPos[1], sentPos[2]), originDist,
          playing: matchRunning(), shooterAlive: !MP.player.dead, victimAlive: !b.estourou,
          shooterImmune: iAmImmune(), victimImmune: false,
        });
        if (!teto || !verdict.ok || !veiculoCabe(now, verdict.dmg)) continue;
        socket.emit('vehicleHit', { bomba: i, dmg: verdict.dmg, weapon: e.weapon, fromPos });
      }
      pendBomba.clear();
    }
    const pendBomba = new Map();
    const REGRA_BOMBA = VEI.regra.BOMBA;
    const distABomba = (b, x, y, z) => Math.max(0, Math.hypot(b.x - x, b.y + REGRA_BOMBA.CENTRO_Y - y, b.z - z) - 1);
    function aFila() { if (!veiFlush) { veiFlush = true; queueMicrotask(flushVeiculos); } }
    VEI.rede = {
      /* a bomba do posto e a garagem da oficina: o servidor responde a quem pediu ({ ok, motivo }); sem
         resposta em 3 s (a rede caiu), `semResposta` */
      abastecer(item, responder = () => {}) {
        socket.timeout(3000).emit('abastecer', { v: item.id }, (err, r) => responder(err ? { ok: false, motivo: 'semResposta' } : r && typeof r === 'object' ? r : { ok: false }));
      },
      /* `arma`: o código que a bala carrega (projétil, que pode chegar depois
         da troca de arma) ou o objeto da arma (hitscan, a da mão agora) */
      bala(item, dano, arma) {
        const weapon = typeof arma === 'string' ? arma : localWeaponCode();
        const e = pendVei.get(item) || { dmg: 0, weapon };
        e.dmg += dano;
        pendVei.set(item, e);
        aFila();
      },
      /* a BOMBA DO POSTO: a bala que parou nela (agregada, como no veículo) e o estilhaço da MINHA explosão em volta
         dela. Quem desconta, estoura e fere é o servidor (`bombaEstourou`) */
      bombaBala(i, dano, arma) {
        const weapon = typeof arma === 'string' ? arma : localWeaponCode();
        const e = pendBomba.get(i) || { dmg: 0, weapon };
        e.dmg += dano;
        pendBomba.set(i, e);
        aFila();
      },
      bombaExplosao(i, dano, kind, impacto) {
        const b = G.Posto && G.Posto.bombas[i];
        if (!b) return;
        syncSentPos();
        const now = Date.now();
        const verdict = hitGate.admitBlast(now, {
          kind, dmg: Math.round(dano),
          distShooterToImpact: dist3(sentPos, impacto.x, impacto.y, impacto.z),
          distImpactToVictim: distABomba(b, impacto.x, impacto.y, impacto.z),
          playing: matchRunning(), shooterAlive: !MP.player.dead, victimAlive: !b.estourou,
          shooterImmune: iAmImmune(), victimImmune: false,
          impact: [impacto.x, impacto.y, impacto.z], victim: 'b' + i,
        });
        if (!verdict.ok || !veiculoCabe(now, verdict.dmg * (kind === 'BAZUCA' ? REGRA_BOMBA.FOGUETE : 1))) return;
        socket.emit('vehicleBlast', { bomba: i, dmg: verdict.dmg, kind, impactPos: [impacto.x, impacto.y, impacto.z] });
      },
      explosao(item, dano, kind, impacto) {
        syncSentPos();
        const now = Date.now();
        const verdict = hitGate.admitBlast(now, {
          kind, dmg: Math.round(dano),
          distShooterToImpact: dist3(sentPos, impacto.x, impacto.y, impacto.z),
          distImpactToVictim: distAoVeiculo(item, impacto.x, impacto.y, impacto.z),
          playing: matchRunning(), shooterAlive: !MP.player.dead, victimAlive: item.inteiro,
          shooterImmune: iAmImmune(), victimImmune: false,
          impact: [impacto.x, impacto.y, impacto.z], victim: 'v' + item.id,
        });
        const noVeiculo = VEI.regra.danoExplosivoNoVeiculo(kind, verdict.dmg);
        if (!verdict.ok || !veiculoCabe(now, noVeiculo)) return;
        socket.emit('vehicleBlast', { v: item.id, dmg: verdict.dmg, kind, impactPos: [impacto.x, impacto.y, impacto.z] });
      },
    };
    /* o que o SERVIDOR decidiu: vida, queima (deixa de proteger) e explosão */
    socket.on('vehicleHp', d => { if (!d) return; VEI.aplicarVida(d.v, +d.vida); if (d.tinta) VEI.aplicarTinta(d.v, d.tinta); });
    socket.on('vehicleBurning', d => { if (d) VEI.queimar(d.v); });
    socket.on('vehicleExploded', d => { if (d) VEI.explodir(d.v, Array.isArray(d.pos) ? d.pos : null); });
    /* a bomba do posto estourou, para todos: a queima e a fumaça são de js/posto.js; o clarão e o estrondo, o de
       sempre (`remoteBlast` funde com o `youWereHit` dela, que tem o mesmo ponto) */
    socket.on('bombaEstourou', d => {
      if (!d || !G.Posto || !Number.isInteger(d.b)) return;
      if (Array.isArray(d.pos) && d.pos.length === 3 && d.pos.every(Number.isFinite)) remoteBlast(d.pos[0], d.pos[1], d.pos[2]);
      G.Posto.aplicarEstouro(d.b, 0, false, d.by === socket.id ? 'explosao' : 'outro');   // o bicho e o inimigo desta tela: só ela os conhece
    });
    if (G.Posto && Array.isArray(INIT.bombas)) G.Posto.aplicarLista(INIT.bombas);
    // entrou no meio: o estado de todos, com a idade do `init` (o boot do mundo passou desde que ele chegou)
    if (Array.isArray(INIT.veiculos)) VEI.aplicarLista(INIT.veiculos, INIT.chegouEm > 0 ? (performance.now() - INIT.chegouEm) / 1000 : 0);
    /* o BARRO do carro dos outros (js/barro.js): o motorista manda 0..100 e a cor no `state`, o servidor repassa e guarda */
    function sujar(v, d) {
      if (!v || v.destruido || (G.state.driving && v === G.Car.atual) || !Number.isFinite(d.barro) || !Number.isInteger(d.barroCor)) return;
      v.barro = Math.min(1, Math.max(0, d.barro / 100));
      if (v.barroCor) v.barroCor.setHex(d.barroCor); else v.barroCor = new THREE.Color(d.barroCor);
    }
    if (Array.isArray(INIT.veiculos)) for (const e of INIT.veiculos) if (e && e.barro) sujar(G.Car.vehicles[e.v], e);

    /* =============== balística (projéteis com queda) =============== */
    const bullets = [];
    const _bv = new THREE.Vector3(), _bp = new THREE.Vector3();
    const _yAxis = new THREE.Vector3(0, 1, 0);
    window.__BR_takenCars = new Set();

    /* dano de área (granada/bazuca) nos jogadores remotos e no boss —
       sem isto explosivo era inútil no BR (só feria bots do modo solo) */
    window.__BR_splash = function (p, radius, maxDmg, kind = 'GRANADA', quem = null) {
      /* o dano é o de js/explosivo.js (o mesmo do solo): o jogador pela
         distância ao pé, que é o que o servidor confere; o golem pela
         superfície do corpo, com o acerto direto do foguete. `radius` e
         `maxDmg` ficaram na assinatura por quem já chama assim. */
      const X = G.Grenades.Explosivo, lv = X.linhaDoVeiculo(kind);
      // a lataria também leva o estilhaço (o servidor aplica o multiplicador)
      VEI.explosao(p, kind, lv.raio, lv.max);
      for (const rp of window.__MP_remotePlayers) {
        if (!rp.alive) continue;
        const pe = rp.group.position, direto = !!quem && quem.alvo === rp;
        const d = rp.isBoss && !direto ? X.distanciaAoCorpo(p, pe, rp.hitSpheres ? rp.hitSpheres() : null, true) : pe.distanceTo(p);
        const dmg = X.danoDaExplosao({ kind, d, alvo: rp.isBoss ? 'chefe' : 'jogador', direto, cabecaPropria: true });
        if (dmg <= 0) continue;
        if (!direto) {
          G.Grenades.origemDoEstilhaco(p, _bv);   // js/estilhaco.js
          _bp.copy(pe); _bp.y += 1; _bp.sub(_bv);
          const len = _bp.length();
          if (len > 0.01 && MP.rayBlockedAt(_bv, _bp.multiplyScalar(1 / len), len) < len - 0.15) continue;
        }
        // splash é área: hitPos=null (o teste de perna tirava -20% falso).
        // Contra JOGADOR o número só aparece se o portão aceitar o dano;
        // o GOLEM vai por `bossHit`, que não tem recusa a prever.
        if (rp.isBoss) {
          MP.DmgNums.spawn(pe, dmg, false);
          rp.damage(dmg, null, { kind, impact: p });
        } else rp.damage(dmg, null, { kind, impact: p, at: pe });
      }
    };
    /* O QUE SE VÊ SAI DA BOCA; O QUE ACERTA NASCE NA LINHA DE MIRA.
       O `game.js` entrega aqui, em XR, a origem BALÍSTICA — a que fica sobre a
       linha de mira, de 6 a 20 cm ACIMA do cano (é a "sight height over bore"
       das armas deste jogo). Isso está CERTO para o que acerta: origem no cano
       com direção da alça dá paralaxe constante em toda distância, e é
       exatamente o que o critério B3 existe para impedir.
       O que estava errado era o DESENHO. `b.p` era usado como início do
       traçante, então o risco de luz nascia no ar, acima do cano — medido:
       5,89 cm na AGULHA, 20,00 cm no PLASMA, em XR. O `CLAUDE.md` afirmava que
       "traçante e clarão saem da boca (sempre saíram)": era verdade para o
       hitscan e para o clarão, e falso justamente para este ramo, que é o modo
       em que o jogo é jogado.
       `vis` separa as duas coisas: é o ponto de onde o PRÓXIMO segmento
       desenhado parte. Nasce na BOCA congelada no instante do tiro e, depois
       do primeiro passo, passa a seguir a bala — o desvio é UM só, de um
       frame, e some. A bala (`p`) não é tocada.
       Fora de XR nada muda: lá o `game.js` já passa a própria boca como
       `origin`, e `vis` cai no mesmo ponto. */
    window.__BR_ballistics = function (origin, dir, gun) {
      /* CONGELADA, não viva: `canoPosDoTiro()` é a boca no instante do
         disparo. A viva já viu o coice quando o primeiro passo da bala roda,
         um frame depois. */
      const boca = new THREE.Vector3().fromArray(G.canoPosDoTiro());
      bullets.push({
        p: origin.clone(), v: dir.clone().multiplyScalar(gun.projSpeed),
        drop: gun.projDrop || 6, life: 1.7, dmg: gun.dmg, queda: gun.queda, laser: !!gun.laser,
        vis: boca.clone(),                                // início do desenho
        from: boca, weapon: localWeaponCode(), // p/ replicar o erro (e o traçante remoto)
        ignorar: VEI.meu(),                    // de dentro do heli, a própria lataria não conta
      });
    };

    /* tiro que ERROU também precisa aparecer pros outros (muzzle/tracer) —
       o servidor só replicava playerFired quando havia shotHit. Throttle:
       replicação é efeito visual, 4-5/s por jogador é suficiente. */
    const MISS_RANGE = { ESCOPETA: 110 }; // demais: 310 (teto do servidor é 320)
    let missReplAt = 0;
    window.__BR_shotMiss = function (from, to, weaponName) {
      const nowMs = Date.now();
      if (nowMs - missReplAt < 220) return;
      const weapon = weaponName || localWeaponCode();
      if (!weapon || weapon === 'FACA') return; // faca não tem tracer
      missReplAt = nowMs;
      _bv.copy(to).sub(from);
      const len = _bv.length();
      if (len < 0.01) return;
      const max = MISS_RANGE[weapon] || 310;
      if (len > max) _bv.multiplyScalar(max / len);
      socket.emit('shotFired', {
        weapon,
        fromPos: [from.x, from.y, from.z],
        toPos: [from.x + _bv.x, from.y + _bv.y, from.z + _bv.z],
      });
    };
    function segSphere(p0, seg, segLen, c, r) { // distância ao longo do segmento ou -1
      _bv.copy(c).sub(p0);
      const proj = _bv.dot(seg);
      if (proj < -r || proj > segLen + r) return -1;
      const d2 = _bv.lengthSq() - proj * proj;
      if (d2 > r * r) return -1;
      return Math.max(0, proj - Math.sqrt(r * r - d2));
    }
    /* Lista de alvos do combate. Era montada DENTRO do laço de balas — 1
       array + 1 Set + 1 objeto por alvo POR BALA. Agora reaproveita os três
       (o Set e o array são limpos, os metas viram um pool) e o laço de balas
       chama uma vez por frame. Quem chama não pode guardar o resultado
       através de outra chamada — dentro de stepBullets/melee não guarda. */
    const _ctList = [], _ctSeen = new Set(), _ctPool = [];
    function ctPush(i, target, remote, boss) {
      let m = _ctPool[i];
      if (!m) m = _ctPool[i] = { target: null, remote: false, boss: false };
      m.target = target; m.remote = remote; m.boss = boss;
      _ctList.push(m);
    }
    function combatTargets() {
      _ctList.length = 0;
      _ctSeen.clear();
      for (const target of window.__MP_remotePlayers || []) {
        if (!target || _ctSeen.has(target)) continue;
        _ctSeen.add(target);
        ctPush(_ctList.length, target, true, !!target.isBoss);
      }
      const bosses = G.Bosses || [];
      for (const group of [G.extraTargets || [], bosses, (G.Enemies && G.Enemies.list) || []])
        for (const target of group) {
          if (!target || target.enabled === false || _ctSeen.has(target) ||
              typeof target.hitSpheres !== 'function' || typeof target.damage !== 'function') continue;
          _ctSeen.add(target);
          ctPush(_ctList.length, target, false, bosses.includes(target));
        }
      return _ctList;
    }
    function stepBullets(dt) {
      if (!bullets.length) return;
      // uma vez por frame, não por bala. `target.alive` continua sendo
      // conferido a cada bala, então quem morre no meio do laço segue de fora.
      const targets = combatTargets();
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.life -= dt;
        b.v.y -= b.drop * dt;
        const segLen = b.v.length() * dt;
        _bp.copy(b.v).normalize();
        // alvos: jogadores remotos, boss sincronizado e IAs PvE locais ativas
        let bestD = Infinity, bestMeta = null, bestPart = null;
        for (const meta of targets) {
          const target = meta.target;
          if (!target.alive) continue;
          const pos = target.group && target.group.position;
          if (pos && pos.distanceToSquared(b.p) > 320 * 320) continue;
          // IA local: o corpo desenhado (js/corpo.js); jogador remoto: as esferas que a vítima confere
          for (const s of meta.remote ? target.hitSpheres() : G.Corpo.naReta(target, b.p, _bp, segLen)) {
            const d = segSphere(b.p, _bp, segLen, s.c, s.r);
            if (d >= 0 && d < bestD) { bestD = d; bestMeta = meta; bestPart = s.part; }
          }
        }
        const blockD = MP.rayBlockedAt(b.p, _bp, Math.min(segLen, bestD), b.ignorar);
        if (G.Quebra) G.Quebra.bala(b.p, _bp, Math.min(segLen, bestD, blockD));   // js/quebraveis.js: atravessa o que quebra
        const col = b.laser ? 0x52ffe6 : 0xffe9a8;
        if (blockD < Math.min(segLen, bestD)) { // terreno/parede/veículo inteiro
          _bv.copy(b.p).addScaledVector(_bp, blockD);
          MP.FX.spawnTracer(b.vis, _bv, col);   // DESENHO: parte da boca no 1º passo
          // parou numa lataria: o veículo leva o dano (o servidor desconta)
          const vh = VEI.raio(b.p, _bp, blockD + 1e-3, b.ignorar);
          const lataria = vh && vh.t <= blockD + 1e-6;
          MP.somImpacto(_bv, lataria);
          if (lataria) VEI.acertarBala(vh.alvo, G.HitCore.danoNaDistancia(b, _bv.distanceTo(b.from)), b.weapon, _bv);
          else { if (G.Posto) G.Posto.bala(_bv, G.HitCore.danoNaDistancia(b, _bv.distanceTo(b.from)), b.weapon); MP.FX.burst(_bv, _bp.clone().negate(), 'dirt'); }
          window.__BR_shotMiss(b.from, _bv, b.weapon);
          bullets.splice(i, 1);
          continue;
        }
        if (bestMeta && bestD <= segLen) { // acertou alguém
          _bv.copy(b.p).addScaledVector(_bp, bestD);
          MP.FX.spawnTracer(b.vis, _bv, col);   // DESENHO: parte da boca no 1º passo
          const head = bestPart === 'head' || bestPart === 'core';
          // a queda com a distância é a do hitscan (js/hitfeel-core.js), da boca até o acerto
          const dmg = G.HitCore.danoNaDistancia(b, _bv.distanceTo(b.from)) * (head ? 1.75 : 1);
          MP.FX.burst(_bv, _bp.clone().negate(), bestMeta.boss ? 'spark' : 'blood');
          if (bestMeta.remote && !bestMeta.boss) {
            // jogador remoto = predição: o portão em flushHits decide se o
            // hitmarker e o número aparecem
            bestMeta.target.damage(dmg, _bv, { head });
          } else {
            // GOLEM (bossHit) e IA local: dano sem alcance nem imunidade pra
            // recusar — o acerto é certo, o feedback é imediato
            MP.DmgNums.spawn(_bv, Math.round(dmg), head);
            MP.showHitmarker(head ? 'head' : 'hit');
            if (head) MP.SFX.headshot(); else MP.SFX.hit();
            if (bestMeta.remote) bestMeta.target.damage(dmg, _bv, { head });
            else if (bestMeta.boss) bestMeta.target.damage(dmg, _bv, _bp, bestPart);
            else bestMeta.target.damage(dmg, _bv, _bp, head);
          }
          bullets.splice(i, 1);
          continue;
        }
        _bv.copy(b.p).addScaledVector(_bp, segLen);
        MP.FX.spawnTracer(b.vis, _bv, col);   // DESENHO: parte da boca no 1º passo
        b.p.copy(_bv);
        b.vis.copy(_bv);                      // e passa a seguir a bala daqui em diante
        if (b.life <= 0 || b.p.y < -60) {
          window.__BR_shotMiss(b.from, b.p, b.weapon);
          bullets.splice(i, 1);
        }
      }
    }

    /* =============== faca (melee) =============== */
    /* A LÂMINA NÃO ATRAVESSA PAREDE: do punho até a pele do alvo (o raio dele,
       não a folga de 0,25 m do golpe) o caminho tem de estar livre, com a MESMA
       régua do tiro. O alcance de 2,6 m não muda. */
    const _lamina = new THREE.Vector3();
    function laminaChega(origin, s) {
      const L = _lamina.copy(s.c).sub(origin).length();
      if (L <= s.r) return true;
      return MP.rayBlockedAt(origin, _lamina.multiplyScalar(1 / L), L - s.r) >= L - s.r;
    }
    window.__BR_melee = function (origin, dir, dmg) {
      let bestD = Infinity, bestMeta = null, bestPart = null;
      for (const meta of combatTargets()) {
        const target = meta.target;
        if (!target.alive) continue;
        const pos = target.group && target.group.position;
        if (pos && pos.distanceToSquared(origin) > 5.2 * 5.2) continue;
        for (const s of target.hitSpheres()) {
          const d = segSphere(origin, dir, 2.6, s.c, s.r + 0.25);
          if (d >= 0 && d < bestD && laminaChega(origin, s)) { bestD = d; bestMeta = meta; bestPart = s.part; }
        }
      }
      if (bestMeta) {
        const head = bestPart === 'head' || bestPart === 'core';
        const outRemote = dmg * (head ? 1.75 : 1); // remote damage() não tem lógica de cabeça — aplica aqui (como as balas)
        _bv.copy(origin).addScaledVector(dir, bestD);
        if (bestMeta.remote && !bestMeta.boss) {
          bestMeta.target.damage(outRemote, _bv, { head }); // predição: portão decide
        } else {
          if (bestMeta.remote) bestMeta.target.damage(outRemote, _bv, { head }); // GOLEM: bossHit
          else if (bestMeta.boss) bestMeta.target.damage(dmg, _bv, dir, bestPart);
          else bestMeta.target.damage(dmg, _bv, dir, head);
          if (bestMeta.target.emVao) MP.SFX.impacto(_bv, 'metal');   // no solo, o chefe do morro trocando de lugar: o golpe não tirou vida (js/chefe.js)
          else {
            MP.DmgNums.spawn(_bv, Math.round(bestMeta.remote ? outRemote : dmg), head);
            MP.showHitmarker(head ? 'head' : 'hit');
            if (head) MP.SFX.headshot(); else MP.SFX.hit();
          }
        }
        MP.FX.burst(_bv, dir.clone().negate(), bestMeta.boss || bestMeta.target.emVao ? 'spark' : 'blood');
      }
    };

    /* =============== nave alienígena ===============
       Dimensões, pose, slots e colisão vêm do ship-protocol.js (fonte única
       compartilhada com o servidor). A nave é um REFERENCIAL MÓVEL: durante
       o voo a posição do jogador vive em coordenadas locais (shipLocalPos)
       e só vira mundo na hora de desenhar/enviar. */
    const ShipProto = window.ShipProtocol;
    const SHIP_DIMS = ShipProto.DIMS;
    let ship = null;
    let shipLocalPos = null; // Vector3 LOCAL (y = piso); null fora da fase SHIP
    const _shipPose = { x: 0, y: 0, z: 0, yaw: 0, k: 0 };
    const _swArr = [0, 0, 0]; // scratch local<->mundo (zero alocação por frame)
    const _interp = { x: 0, y: 0, z: 0, yaw: 0 }; // scratch do desenho dos remotos
    function buildShip() {
      const D = SHIP_DIMS;
      const g = new THREE.Group();
      const _im = new THREE.Matrix4(), _iq = new THREE.Quaternion(),
        _ie = new THREE.Euler(), _iv = new THREE.Vector3(), _is = new THREE.Vector3(1, 1, 1);
      const setInst = (mesh, i, x, y, z, rotY) => {
        // culling do InstancedMesh usa a bounding da GEOMETRIA na origem do
        // grupo: com a câmera dentro da cabine ele descartava tudo em bloco
        mesh.frustumCulled = false;
        _ie.set(0, rotY || 0, 0); _iq.setFromEuler(_ie); _iv.set(x, y, z);
        _im.compose(_iv, _iq, _is); mesh.setMatrixAt(i, _im);
      };

      /* ---------- EXTERIOR: casco UFO em camadas ---------- */
      const ext = new THREE.Group(); ext.name = 'shipExterior'; g.add(ext);
      const mHull = new THREE.MeshStandardMaterial({ color: 0x39424f, metalness: 0.75, roughness: 0.35 });
      const mHullDark = new THREE.MeshStandardMaterial({ color: 0x232a34, metalness: 0.7, roughness: 0.45 });
      // cilindros do casco SEM caps (openEnded): os discos de fechamento
      // cortavam a cabine na horizontal (y=-0.3 e y=1.35) e escondiam piso,
      // janela, consoles e teto — o fechamento externo é feito por anéis
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(D.outerRadius, 11, 2.6, 64, 1, true), mHull);
      lower.position.y = -1.6; ext.add(lower);
      const belly = new THREE.Mesh(new THREE.CylinderGeometry(11, 7.2, 1.4, 48, 1, true), mHullDark);
      belly.position.y = -3.5; ext.add(belly);
      const mFundo = new THREE.MeshStandardMaterial({ color: 0x232a34, metalness: 0.7, roughness: 0.45, side: THREE.DoubleSide });
      const fundo = new THREE.Mesh(new THREE.RingGeometry(D.windowRadius + 0.2, 7.4, 48), mFundo);
      fundo.rotation.x = -Math.PI / 2; fundo.position.y = -4.19; ext.add(fundo);
      // poço da janela: liga o piso ao furo do fundo (sem "céu vazando" rasante)
      const poco = new THREE.Mesh(new THREE.CylinderGeometry(D.windowRadius + 0.15, D.windowRadius + 0.15, 2.9, 32, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x1a222c, roughness: 0.7, metalness: 0.4, side: THREE.DoubleSide }));
      poco.position.y = -2.85; ext.add(poco);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(D.outerRadius, D.outerRadius, 1.7, 64, 1, true), mHull);
      rim.position.y = 0.5; ext.add(rim);
      // casco superior: cone suave até a base da cúpula (a 13.2 m o teto de
      // 3.25 fica DENTRO dele — casco envolve piso, parede e teto)
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(10.2, D.outerRadius, 3.9, 64, 1, true), mHull);
      upper.position.y = 3.3; ext.add(upper);
      const topo = new THREE.Mesh(new THREE.RingGeometry(6.9, 10.3, 48), mHull);
      topo.rotation.x = -Math.PI / 2; topo.position.y = 5.24; ext.add(topo);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(7.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x2dd6c4, transparent: true, opacity: 0.5, roughness: 0.15, metalness: 0.4 }));
      dome.position.y = 5.0; dome.scale.y = 0.85; ext.add(dome);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(D.outerRadius + 0.7, 0.55, 10, 64),
        new THREE.MeshStandardMaterial({ color: 0x0a2e28, emissive: 0x2dd6c4, emissiveIntensity: 2.2 }));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.5; ext.add(ring);
      // luzes alaranjadas, placas do casco e emissores: instanciados (1 draw call cada)
      const lites = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0x201000, emissive: 0xffb03c, emissiveIntensity: 3 }), 16);
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2;
        setInst(lites, i, Math.cos(a) * (D.outerRadius - 0.8), -1.35, Math.sin(a) * (D.outerRadius - 0.8), 0);
      }
      ext.add(lites);
      const plates = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 0.9, 0.22), mHullDark, 24);
      for (let i = 0; i < 24; i++) {
        const a = i / 24 * Math.PI * 2;
        setInst(plates, i, Math.cos(a) * (D.outerRadius + 0.05), 0.5, Math.sin(a) * (D.outerRadius + 0.05), -a - Math.PI / 2);
      }
      ext.add(plates);
      const emitters = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.9, 1.3, 0.8, 16),
        new THREE.MeshStandardMaterial({ color: 0x081f1c, emissive: 0x2dd6c4, emissiveIntensity: 1.6 }), 4);
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2 + Math.PI / 8;
        setInst(emitters, i, Math.cos(a) * 4.6, -4.2, Math.sin(a) * 4.6, 0);
      }
      ext.add(emitters);
      // three r184 = luzes FÍSICAS (queda ~1/d²): numa nave de 36 m as
      // intensidades precisam de escala física, não os 1.7/3.2 da nave antiga
      const beam = new THREE.PointLight(0x2dd6c4, 260, 90, 2);
      beam.position.y = -6; ext.add(beam);

      /* ---------- INTERIOR: cabine de transporte (BackSide: só por dentro) ---------- */
      const inter = new THREE.Group(); inter.name = 'shipInterior'; g.add(inter);
      const wallH = D.ceilingY - D.floorY;
      const parede = new THREE.Mesh(new THREE.CylinderGeometry(D.cabinRadius, D.cabinRadius, wallH, 64, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x1a2330, roughness: 0.8, metalness: 0.3, side: THREE.BackSide }));
      parede.name = 'cabineParede';
      parede.position.y = (D.floorY + D.ceilingY) / 2; inter.add(parede);
      const teto = new THREE.Mesh(new THREE.CircleGeometry(D.cabinRadius, 64),
        new THREE.MeshStandardMaterial({ color: 0x18242e, roughness: 0.85, side: THREE.DoubleSide }));
      teto.name = 'cabineTeto';
      teto.rotation.x = Math.PI / 2; teto.position.y = D.ceilingY; inter.add(teto);
      // piso fosco: sol/point lights viravam um BLOB especular branco (GGX largo)
      const mFloor = new THREE.MeshStandardMaterial({ color: 0x232c38, roughness: 0.95, metalness: 0.08, side: THREE.DoubleSide });
      const piso = new THREE.Mesh(new THREE.RingGeometry(D.windowRadius, D.cabinRadius, 64), mFloor);
      piso.name = 'cabinePiso';
      piso.rotation.x = -Math.PI / 2; piso.position.y = D.floorY; inter.add(piso);
      // espessura visual do piso: saia curta na boca da janela
      const pisoBorda = new THREE.Mesh(new THREE.CylinderGeometry(D.windowRadius, D.windowRadius, 0.28, 48, 1, true), mFloor);
      pisoBorda.position.y = D.floorY - 0.14; inter.add(pisoBorda);
      // vidro NA MESMA altura de caminhada do piso (delta mínimo só anti z-fight)
      const janela = new THREE.Mesh(new THREE.CircleGeometry(D.windowRadius, 48),
        new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
      janela.name = 'cabineJanela';
      janela.rotation.x = -Math.PI / 2; janela.position.y = D.floorY - 0.02; inter.add(janela);
      const aro = new THREE.Mesh(new THREE.TorusGeometry(D.windowRadius + 0.12, 0.11, 8, 48),
        new THREE.MeshStandardMaterial({ color: 0x0a2e28, emissive: 0x2dd6c4, emissiveIntensity: 1.1 }));
      aro.rotation.x = Math.PI / 2; aro.position.y = D.floorY + 0.06; inter.add(aro);
      // faixas emissivas (rodapé + cornija) — geometria compartilhada
      const stripGeo = new THREE.TorusGeometry(D.cabinRadius - 0.06, 0.06, 6, 64);
      const mStrip = new THREE.MeshStandardMaterial({ color: 0x08201d, emissive: 0x2dd6c4, emissiveIntensity: 2.4 });
      const strip1 = new THREE.Mesh(stripGeo, mStrip);
      strip1.rotation.x = Math.PI / 2; strip1.position.y = D.floorY + 0.12; inter.add(strip1);
      const strip2 = new THREE.Mesh(stripGeo, mStrip);
      strip2.rotation.x = Math.PI / 2; strip2.position.y = D.ceilingY - 0.12; inter.add(strip2);
      // nervuras: saliência ≤ wallMargin (0.22) → flush com o raio caminhável,
      // não precisam de collider próprio; ângulos fora dos arcos dos consoles
      const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, wallH, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x2b3a49, roughness: 0.55, metalness: 0.5 }), 12);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2 + Math.PI / 12;
        setInst(ribs, i, Math.cos(a) * (D.cabinRadius - 0.11), (D.floorY + D.ceilingY) / 2,
          Math.sin(a) * (D.cabinRadius - 0.11), -a - Math.PI / 2);
      }
      inter.add(ribs);
      // consoles periféricos: alinhados aos arcos do protocolo — o collider
      // correspondente é o clampToCabin (nenhuma parede invisível sem visual).
      // Geometria/material COMPARTILHADOS (6 + 6 meshes, custo mínimo)
      const consoleGeo = new THREE.BoxGeometry(2.6, 1.15, 0.85);
      const mConsole = new THREE.MeshStandardMaterial({ color: 0x1c2836, roughness: 0.45, metalness: 0.55,
        emissive: 0x0a4b44, emissiveIntensity: 0.4 });
      const telaGeo = new THREE.PlaneGeometry(2.1, 0.6);
      const mTela = new THREE.MeshStandardMaterial({ color: 0x03211e, emissive: 0x35f0da, emissiveIntensity: 1.6 });
      for (const c of ShipProto.CONSOLES) {
        const rMid = (c.innerR + D.cabinRadius) / 2;
        const box = new THREE.Mesh(consoleGeo, mConsole);
        box.position.set(Math.cos(c.ang) * rMid, D.floorY + 0.575, Math.sin(c.ang) * rMid);
        box.rotation.y = -c.ang - Math.PI / 2;
        inter.add(box);
        const tela = new THREE.Mesh(telaGeo, mTela);
        tela.position.set(Math.cos(c.ang) * (c.innerR - 0.03), D.floorY + 0.85, Math.sin(c.ang) * (c.innerR - 0.03));
        tela.rotation.y = -c.ang - Math.PI / 2;
        inter.add(tela);
      }
      // marcação no piso (anel de embarque)
      const marks = new THREE.Mesh(new THREE.RingGeometry(8.6, 8.75, 64),
        new THREE.MeshBasicMaterial({ color: 0x2dd6c4, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
      marks.rotation.x = -Math.PI / 2; marks.position.y = D.floorY + 0.01; inter.add(marks);
      // luminária central do teto: detalhe visível ao olhar reto pra cima
      const lampada = new THREE.Mesh(new THREE.CircleGeometry(2.6, 32),
        new THREE.MeshStandardMaterial({ color: 0x0c2a26, emissive: 0x9fffee, emissiveIntensity: 1.1, side: THREE.DoubleSide }));
      lampada.rotation.x = Math.PI / 2; lampada.position.y = D.ceilingY - 0.04; inter.add(lampada);
      const lampAro = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.08, 6, 40), mStrip);
      lampAro.rotation.x = Math.PI / 2; lampAro.position.y = D.ceilingY - 0.06; inter.add(lampAro);
      // iluminação interna em escala FÍSICA, moderada pro tone mapping
      // (exposure 0.58 + bloom: forte demais vira feixe estourado no centro)
      const luzTeto = new THREE.PointLight(0x6fe8d8, 45, 34, 2);
      luzTeto.position.y = D.ceilingY - 0.6; inter.add(luzTeto);
      const luzMeio = new THREE.PointLight(0x7fd8cc, 36, 30, 2);
      luzMeio.position.y = (D.floorY + D.ceilingY) / 2; inter.add(luzMeio);
      const luzJanela = new THREE.PointLight(0x9fd8ff, 3.5, 14, 2);
      luzJanela.position.y = D.floorY + 0.9; inter.add(luzJanela);
      g.traverse(o => { if (o.material) o.userData.soCom = 4; });   // só se desenha com as 4 luzes acima (js/prewarm.js)
      return { g, ring, ext, inter };
    }
    /* É MONTADA NA SALA, fora da cena, e o aquecimento prepara os programas dela enquanto se
       espera: nascida no `matchStart`, eles ligavam nos primeiros quadros da partida (0,9 s de
       tela parada no PC e 1,2 s no celular, com o cache de vídeo frio) */
    function prepararNave() {
      if (ship) return;
      ship = G.noSeed(buildShip);
      G.aquecerForaDaCena(ship.g);   // e, com headset à mão, o lote dela (game.js)
    }

    /* slot inicial: atribuído pelo SERVIDOR no plano; fallback determinístico
       por hash do id (servidor antigo sem shipSlots) */
    function shipSlotIndex() {
      if (S.plan && S.plan.shipSlots && Number.isInteger(S.plan.shipSlots[INIT.id]))
        return S.plan.shipSlots[INIT.id];
      let h = 0;
      for (let i = 0; i < INIT.id.length; i++) h = (h * 31 + INIT.id.charCodeAt(i)) | 0;
      return (h >>> 1) % 32;
    }

    /* controlador cinemático da cabine: WASD em coordenadas LOCAIS, sem
       gravidade/tiro/pulo. Yaw da câmera via Euler YXZ — olhar reto pra
       cima/baixo NÃO zera a direção (normalizar getWorldDirection ali explode). */
    function shipWalk(dt, pose) {
      if (!S.chatOpen && !MP.state.paused && !MP.player.dead) {
        // yaw de MUNDO: em XR o giro artificial mora no rig, e o quaternion da
        // câmera é relativo a ele — andar na nave ia pro lado errado no headset
        const yaw = G.yawDaVista();
        const fx = -Math.sin(yaw), fz = -Math.cos(yaw); // frente (horizontal estável)
        const K = G.keys;
        let mx = 0, mz = 0;
        if (K.KeyW) { mx += fx; mz += fz; }
        if (K.KeyS) { mx -= fx; mz -= fz; }
        if (K.KeyD) { mx += -fz; mz += fx; }
        if (K.KeyA) { mx -= -fz; mz -= fx; }
        const len = Math.hypot(mx, mz);
        if (len > 1e-6) {
          mx /= len; mz /= len; // diagonal não é mais rápida
          const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw); // mundo -> local
          const lx = c * mx - s * mz, lz = s * mx + c * mz;
          const step = Math.min(dt, 0.1) * SHIP_DIMS.walkSpeed;
          shipLocalPos.x += lx * step;
          shipLocalPos.z += lz * step;
        }
      }
      // corpo-a-corpo LOCAL: não atravessa outro jogador na cabine (empate
      // exato desempata por id — sem divisão por zero, sem jitter)
      const minD = SHIP_DIMS.playerRadius * 2 + 0.06;
      for (const rp of remotes.values()) {
        if (!rp.alive || !rp.ship || !rp.shipLocalCur) continue;
        let dx = shipLocalPos.x - rp.shipLocalCur.x, dz = shipLocalPos.z - rp.shipLocalCur.z;
        let d = Math.hypot(dx, dz);
        if (d >= minD) continue;
        if (d < 1e-6) { dx = INIT.id < rp.id ? 1 : -1; dz = 0; d = 1; }
        shipLocalPos.x = rp.shipLocalCur.x + dx / d * minD;
        shipLocalPos.z = rp.shipLocalCur.z + dz / d * minD;
      }
      ShipProto.clampToCabin(shipLocalPos, SHIP_DIMS.playerRadius);
      shipLocalPos.y = SHIP_DIMS.floorY; // pés SEMPRE no piso: sem nado/flutuação
    }
    /* a cabine nasce no `matchStart`, não no 1º quadro: com o app em segundo
       plano não há quadro, e o `state` (setInterval, roda oculto) ia sem
       `shipLocal` — o servidor convertia a posição do LOBBY para a cabine,
       achava fora, somava 1 strike por pacote e recusava (auditoria do
       multiplayer 338d153, MP-3: 23–49 strikes, ninguém o via na nave) */
    function entrarNaCabine() {
      if (!shipLocalPos) {
        const sl = ShipProto.slotLocal(shipSlotIndex());
        shipLocalPos = new THREE.Vector3(sl[0], SHIP_DIMS.floorY, sl[1]);
      }
      if (S.plan) { ShipProto.poseAt(S.plan.ship, S.matchT(), _shipPose); shipProject(_shipPose); }
    }
    /* projeta a posição local no mundo (posição final do frame) */
    function shipProject(pose) {
      _swArr[0] = shipLocalPos.x; _swArr[1] = shipLocalPos.y; _swArr[2] = shipLocalPos.z;
      ShipProto.localToWorld(pose, _swArr, _swArr);
      MP.player.pos.set(_swArr[0], _swArr[1], _swArr[2]);
      MP.player.vel.set(0, 0, 0);
    }

    /* =============== queda + paraquedas =============== */
    /* RUMO COMANDADO NO PLANO — teclado E analógico do toque, relativo à
       vista (`fw` frente, `rt` direita, horizontais e unitários). O analógico
       a pé NÃO emite tecla (só dirigindo: js/touchcontrols.js), e esta função
       lia só W/A/S/D: no celular a queda e o paraquedas andavam 0,00 m nas 8
       direções, com a dica prometendo "analógico pra planar" (laudo
       `7515734`, E3). Mesma soma do `playerUpdate` (game.js): o analógico
       entra com a MAGNITUDE (meio curso plana mais devagar), a direção sai
       exata (zona morta radial, sem quantizar em 8), e o módulo é limitado a
       1 — tecla sozinha ou em diagonal dá exatamente o que dava antes. */
    function rumoComandado(fw, rt, out) {
      const K = G.keys;
      let frente = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0);
      let lado = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0);
      const tm = G.Touch && G.Touch.getMove();
      if (tm && tm.active) { frente += tm.y; lado += tm.x; }
      out.set(fw.x * frente + rt.x * lado, 0, fw.z * frente + rt.z * lado);
      if (out.lengthSq() > 1) out.normalize();
      return out;
    }
    /* A conta da queda é de js/quedalivre.js: o corpo que cai é o de quem anda, com a tela viva e com a aba
       oculta. Aqui moram o rumo do controle, o aviso e a troca de fase. */
    const _mv = new THREE.Vector3(), _fw = new THREE.Vector3(), _rt = new THREE.Vector3();
    const _queda = MP.novaQueda(), _carros = [];
    const queda = MP.criarQueda({ groundAt: MP.groundAt, heightAt: MP.heightAt, obstaclesNear: G.obstaclesNear, collide: G.Structures.collide,
      vulcao: G.Volcano.chao, veiculos: () => _carros, borda: MP.CFG.WORLD_SIZE * 0.49 });
    function fallStep(dt) {
      const P = MP.player;
      /* Deriva horizontal (WASD ou analógico) na direção da VISTA — pelo yaw de mundo, a
         mesma fonte única que a nave, o minimapa e o `rotY` mandado ao servidor
         já usam (game.js, `yawDaVista`). Medido em sessão imersiva: aqui o
         `getWorldDirection` projetado dava o MESMO rumo que o yaw (erro 0,00°
         a 120° de cabeça, e até além da vertical) — a troca não corrige um
         desvio, tira o quarto leitor direto de câmera de dentro deste arquivo,
         que é como os outros três passaram quatro rodadas despercebidos. O que
         ela elimina de concreto é a singularidade: com a cabeça exatamente no
         nadir (olhar o ponto de pouso é o instinto de quem cai de headset) o
         vetor projetado pode zerar, e vetor nulo normalizado trava a deriva. */
      const yawQueda = G.yawDaVista();
      _fw.set(-Math.sin(yawQueda), 0, -Math.cos(yawQueda));
      _rt.set(-_fw.z, 0, _fw.x);
      rumoComandado(_fw, _rt, _mv);
      G.Car.vehicles.forEach((v, i) => {      // o círculo em que quem anda bate (playerUpdate)
        const c = _carros[i] || (_carros[i] = {}), g = v.group.position;
        c.x = g.x; c.y = g.y; c.z = g.z; c.r = Math.max(v.cfg.half[0], v.cfg.half[2]) * 0.9;
      });
      _queda.aberto = S.chuteOpen;
      const pousou = queda.passo(P.pos, _mv.x, _mv.z, dt, _queda);
      if (_queda.aberto && !S.chuteOpen) {
        S.chuteOpen = true;
        window.__FP_pose = 'chute'; // mãos do rig seguram as alças
        UI.hint(`🪂 paraquedas aberto — ${nomeDoControle('mover')} pra planar`, 2500);
      }
      if (pousou) {
        P.vel.set(0, 0, 0);
        S.chuteOpen = false;
        S.phase = 'PLAY';
        window.__BR_freeze = false;
        window.__FP_pose = null;
        UI.hint('');
        MP.centerMsg('Boa sorte. Ache um baú!', 2200);
      }
    }
    function jumpFromShip() {
      if (S.phase !== 'SHIP') return;
      /* salta de onde a nave ESTÁ quando o quadro é VELHO: o salto automático
         vem do watchdog com a aba oculta (sem quadro), e a posição de mundo era
         a de quando a aba sumiu — ~900 m da nave (MP-3). Com a tela viva o
         quadro acabou de projetar: o salto sai da posição desenhada, sem os
         milímetros que a nave andou desde então (test/ship 16.11) */
      if (shipLocalPos && S.plan && performance.now() - lastRaf > 250) {
        ShipProto.poseAt(S.plan.ship, S.matchT(), _shipPose); shipProject(_shipPose);
      }
      S.phase = 'FALL';
      S.jumped = true;
      shipLocalPos = null; // estado da cabine morre aqui; a pos MUNDIAL fica intacta
      Object.assign(_queda, MP.novaQueda());
      window.__FP_pose = 'fall'; // braços abertos na queda livre
      UI.hint(`🌀 caindo — ${PULO()} abre o paraquedas antes`, 3000);
    }

    /* =============== céu sincronizado: dia/noite e clima iguais pra todos ===============
       horário e clima vêm do js/climate.js (função pura de seed + relógio da
       PARTIDA): sem espelho de constantes, sem sorteio local — late join,
       reconexão e aba pausada convergem sozinhos */
    // cabine/casco da nave = telhado climático REAL: testa a coordenada no
    // espaço LOCAL da nave (pose da fase, validada) — antes cobria o mundo
    // inteiro e apagava até a chuva visível pela janela
    if (G.Cover) G.Cover.setDynamicProvider((x, y, z) =>
      (S.phase === 'SHIP' && ShipProto.coversPoint(_shipPose, x, y, z))
        ? { covered: true, sourceId: 'ship' } : null);

    let skyAcc = 9; // força a 1ª sincronização de clima logo de cara
    function skySync(dt) {
      if (!S.plan || !MP.state.started) return;
      const ciclo = S.flags && S.flags.ciclo;
      G.Env.tod = ciclo === 'dia' ? 0.45 : ciclo === 'noite' ? 0.95 : G.Climate.todAt(S.matchT());
      skyAcc += dt;
      if (skyAcc > 1) {
        skyAcc = 0;
        const w = G.Climate.weatherAt(INIT.worldSeed >>> 0, S.matchT()).type;
        if (G.Env.weather !== w) G.Env.weather = w;
      }
    }

    /* =============== zona de gás =============== */
    let zoneWall = null;
    const zc = { x: 0, z: 0, r: 9999, nx: 0, nz: 0, nr: 9999, dps: 0, label: '', closesIn: 0, shrinking: false, started: false };
    function buildZoneWall() {
      const geo = new THREE.CylinderGeometry(1, 1, 300, 72, 1, true);
      const mat = new THREE.MeshBasicMaterial({ color: 0x37e0ff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
      zoneWall = new THREE.Mesh(geo, mat);
      zoneWall.position.y = 130;
      MP.scene.add(zoneWall);
    }
    function updateZone() {
      if (!S.plan) return;
      if (S.plan.gas === 'off' || !S.plan.zone.length) { zc.label = '☮ sem gás nesta partida'; return; }
      const inv = S.plan.gas === 'inversa';
      const t = S.matchT();
      const ph = S.plan.zone;
      const first = ph[0];
      zc.started = t > first.tWaitEnd - 999; // sempre true depois do plano existir
      let cur = null, shrinking = false, k = 0;
      for (const p of ph) {
        if (t < p.tWaitEnd) { cur = p; break; }
        if (t < p.tShrinkEnd) { cur = p; shrinking = true; k = (t - p.tWaitEnd) / (p.tShrinkEnd - p.tWaitEnd); break; }
      }
      if (!cur) { // depois da última fase: círculo final parado
        const last = ph[ph.length - 1];
        zc.x = last.nx; zc.z = last.nz; zc.r = last.r1;
        zc.nx = last.nx; zc.nz = last.nz; zc.nr = last.r1;
        zc.dps = last.dps + 3;
        zc.label = inv ? '☠ GÁS NO MÁXIMO — viva nas bordas' : '☠ ZONA FINAL';
        zc.shrinking = false;
        return;
      }
      if (shrinking) {
        zc.x = cur.cx + (cur.nx - cur.cx) * k;
        zc.z = cur.cz + (cur.nz - cur.cz) * k;
        zc.r = cur.r0 + (cur.r1 - cur.r0) * k;
        zc.label = inv ? '⚠ GÁS CRESCENDO' : '⚠ ZONA FECHANDO';
      } else {
        zc.x = cur.cx; zc.z = cur.cz; zc.r = cur.r0;
        zc.closesIn = Math.max(0, cur.tWaitEnd - t);
        const m = Math.floor(zc.closesIn / 60), s = Math.floor(zc.closesIn % 60);
        zc.label = `⭘ ${inv ? 'gás cresce' : 'zona fecha'} em ${m}:${String(s).padStart(2, '0')}`;
      }
      zc.nx = cur.nx; zc.nz = cur.nz; zc.nr = cur.r1;
      zc.dps = cur.dps;
      zc.shrinking = shrinking;
    }
    function drawZoneMap() {
      const c2 = UI.zoneMapC.getContext('2d');
      const Ssz = UI.zoneMapC.width;
      const W = (v) => (v + LIM) / (2 * LIM) * Ssz;
      const P = MP.player.pos;
      const inv = S.plan && S.plan.gas === 'inversa';
      const semGas = S.plan && (S.plan.gas === 'off' || !S.plan.zone.length);
      const dz = Math.hypot(P.x - zc.x, P.z - zc.z);
      const fora = S.plan && !semGas && (inv ? dz < zc.r : dz > zc.r);
      c2.clearRect(0, 0, Ssz, Ssz);
      // fundo: avermelha quando VOCÊ está no gás
      c2.fillStyle = fora && S.phase === 'PLAY' ? 'rgba(70,18,14,.9)' : 'rgba(20,30,26,.85)';
      c2.fillRect(0, 0, Ssz, Ssz);
      if (S.plan && !semGas) {
        // círculo preenchido: SAFE clara (clássica) ou GÁS vermelho (inversa)
        c2.fillStyle = inv ? 'rgba(255,90,60,.20)' : 'rgba(160,255,190,.14)';
        c2.beginPath(); c2.arc(W(zc.x), W(zc.z), zc.r / (2 * LIM) * Ssz, 0, Math.PI * 2); c2.fill();
        c2.strokeStyle = 'rgba(255,255,255,.9)'; c2.lineWidth = 1.6;
        c2.beginPath(); c2.arc(W(zc.x), W(zc.z), zc.r / (2 * LIM) * Ssz, 0, Math.PI * 2); c2.stroke();
        c2.strokeStyle = 'rgba(126,224,129,.95)'; c2.lineWidth = 1.3;
        c2.beginPath(); c2.arc(W(zc.nx), W(zc.nz), zc.nr / (2 * LIM) * Ssz, 0, Math.PI * 2); c2.stroke();
        if (fora) { // seta VOCÊ → safe (borda radial: vale pra clássica e inversa)
          const ang = Math.atan2(zc.z - P.z, zc.x - P.x);
          const px = W(P.x), pz = W(P.z);
          const bx = W(zc.x + Math.cos(ang + Math.PI) * zc.r), bz = W(zc.z + Math.sin(ang + Math.PI) * zc.r);
          c2.strokeStyle = 'rgba(255,90,70,.95)'; c2.lineWidth = 2;
          c2.setLineDash([4, 3]);
          c2.beginPath(); c2.moveTo(px, pz); c2.lineTo(bx, bz); c2.stroke();
          c2.setLineDash([]);
        }
      }
      if (S.plan && (S.phase === 'SHIP' || S.phase === 'FALL')) { // rota da nave (mesmo sem gás)
        c2.strokeStyle = 'rgba(45,214,196,.7)';
        c2.setLineDash([3, 3]);
        c2.beginPath();
        c2.moveTo(W(S.plan.ship.from[0]), W(S.plan.ship.from[1]));
        c2.lineTo(W(S.plan.ship.to[0]), W(S.plan.ship.to[1]));
        c2.stroke();
        c2.setLineDash([]);
      }
      if (boss && boss.alive) {
        c2.fillStyle = '#ffb03c';
        c2.fillRect(W(boss.group.position.x) - 2.5, W(boss.group.position.z) - 2.5, 5, 5);
      }
      const ouro = Baus.doGolem();
      if (ouro) { // o baú lendário: losango dourado
        const x = W(ouro.x), y = W(ouro.z);
        c2.fillStyle = '#ffd21e'; c2.strokeStyle = 'rgba(0,0,0,.85)'; c2.lineWidth = 1.5;
        c2.beginPath(); c2.moveTo(x, y - 6); c2.lineTo(x + 5, y); c2.lineTo(x, y + 6); c2.lineTo(x - 5, y); c2.closePath();
        c2.fill(); c2.stroke();
      }
      // VOCÊ: triângulo apontando pra onde a câmera olha, com contorno
      const yaw = -G.yawDaVista(); // canvas: +z pra baixo (yaw de MUNDO: ver game.js)
      c2.save();
      c2.translate(W(P.x), W(P.z));
      c2.rotate(yaw);
      c2.fillStyle = fora ? '#ff5f4a' : '#7fffb0';
      c2.strokeStyle = 'rgba(0,0,0,.8)'; c2.lineWidth = 1.5;
      c2.beginPath(); c2.moveTo(0, -6.5); c2.lineTo(4.5, 5); c2.lineTo(0, 2.4); c2.lineTo(-4.5, 5); c2.closePath();
      c2.fill(); c2.stroke();
      c2.restore();
    }

    /* =============== baús ===============
       onde ficam é do servidor (INIT.baus); o desenho, a tampa e a bolsa são de
       js/bausdapartida.js */
    const Baus = G.criarBausDaPartida(), Saque = G.criarSaque(), crates = Baus.lista;
    const aPe = () => !MP.state.driving && !MP.state.flying;
    const nearestCrate = () => (S.semRede ? null : Baus.perto(MP.player.pos));   // sem conexão ninguém abre
    function applyItems(items, sourceLabel) {
      const { cartoes, resumo } = Saque.receber(items);
      for (const c of cartoes) UI.toast(esc(c.txt), c.raridade);
      MP.updateSlotsHUD(); MP.updateAmmoHUD(); MP.updateInvHUD(); MP.updateArmorHUD();
      MP.SFX.pickup();
      if (G.XR.presenting && resumo) MP.centerMsg(resumo, 4000); else if (sourceLabel) MP.centerMsg(sourceLabel, 900);
    }
    let bausMeus = 0;   // os que EU abri: é o que risca o passo do baú (game.js, lerPassos)
    const pedidos = new Set();   // a resposta deles ainda vem: tocar de novo não é outro pedido
    let pediuEm = -Infinity;   // o toque apressado, logo depois, não entra no carro ao lado (js/interact.js, MUDO_S)
    function tryOpenCrate() { const c = nearestCrate(); if (c && !pedidos.has(c.key)) { pediuEm = performance.now(); pedirBau(c, 2); } }
    /* sem resposta em 3 s ela se perdeu, mas o servidor sabe quem abriu e a repete: insiste, esteja o jogador onde estiver */
    function pedirBau(c, vezes) {
      pedidos.add(c.key);
      mandarEstado();   // quem vem andando vê o baú daqui, e o servidor ainda me tinha no passo de trás: recusava, e o baú abria 0,7 s depois
      socket.timeout(3000).emit('openChest', { key: c.key }, (err, res) => {
        if (!err && res && res.opened) { Baus.abrir(c.key); MP.centerMsg('BAÚ JÁ SAQUEADO', 1500, { canal: 'botao' }); return; }
        /* recusado: com a rede engasgada o pedido chega antes da minha posição. Pede mais
           uma vez, como o espólio, em vez de deixar o toque sem resposta */
        if (err || !res || !res.ok) { if (vezes) setTimeout(pedirBau, 700, c, err ? vezes - 1 : 0); else pedidos.delete(c.key); return; }
        Baus.abrir(c.key);
        bausMeus++;
        applyItems(res.items, 'baú aberto');
      });
    }
    /* o do golem espera o corpo cair, e o facho e a marca do mapa dizem onde */
    function bauDoGolem(dado, espera) {
      if (dado) setTimeout(() => { Baus.lendario(dado); Baus.ver(MP.player.pos); }, espera);
    }

    /* =============== drops de morte =============== */
    const drops = new Map();
    function spawnDrop(id, pos) {
      const g = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5),
        new THREE.MeshStandardMaterial({ color: 0x223, emissive: 0x5ab0ff, emissiveIntensity: 1.4 }));
      box.position.y = 0.3; g.add(box);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.4, 26, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x5ab0ff, transparent: true, opacity: 0.35, depthWrite: false }));
      beam.position.y = 13; g.add(beam);
      // groundAt respeita andares/telhados — morrer no 3º andar deixa o loot LÁ
      const y = MP.groundAt(pos[0], pos[2], (pos[1] || 0) + 1);
      g.position.set(pos[0], y, pos[2]);
      MP.scene.add(g);
      drops.set(id, { g, box });
    }
    function removeDrop(id) {
      const d = drops.get(id);
      if (d) { MP.scene.remove(d.g); disposeGroup(d.g); drops.delete(id); }
    }
    /* some da tela só quando o servidor diz de quem é: recusado, ele sumia só para
       quem tentou pegar. E a resposta que a rede ruim perdeu se pede de novo (o
       servidor repete os itens, como no baú): ele sumia do chão e não entrava na bolsa */
    function pedirDrop(id, dr, vezes) {
      dr.pedido = true;
      mandarEstado();
      socket.timeout(2000).emit('takeDrop', { id }, (err, res) => {
        if (!err && res && res.ok) { removeDrop(id); applyItems(res.items, 'loot recuperado'); }
        else if (err && vezes) pedirDrop(id, dr, vezes - 1);
        else setTimeout(() => { dr.pedido = false; }, 600);
      });
    }
    for (const d of INIT.drops || []) spawnDrop(d.id, d.pos);

    /* =============== BOSS — golem sincronizado =============== */
    let boss = null;
    let bossHp = INIT.bossHp || 0, bossMaxHp = INIT.bossMaxHp || 1;
    let bossDeadFlag = !!INIT.bossDead; // resetado a cada matchStart
    let bossDeadAnim = 0, lastAoE = 0, lastRanged = -Infinity, golemShots = 0;
    const golemOrbs = [];
    const golemOrbGeo = new THREE.SphereGeometry(0.28, 10, 7);
    const golemOrbMat = new THREE.MeshStandardMaterial({
      color: 0xff8a3d, emissive: 0xff5a18, emissiveIntensity: 2.8, roughness: 0.35,
    });
    function removeGolemOrb(i, impact) {
      const orb = golemOrbs[i];
      if (impact) MP.FX.burst(impact, _yAxis, 'spark');
      MP.scene.remove(orb.mesh);
      golemOrbs.splice(i, 1);
    }
    function fireGolemOrb() {
      const p = boss.group.position;
      const mesh = new THREE.Mesh(golemOrbGeo, golemOrbMat);
      mesh.position.set(p.x + boss.fw.x * 1.4, p.y + 3.7, p.z + boss.fw.z * 1.4);
      const aim = MP.player.pos.clone();
      aim.y += 1.05;
      const velocity = aim.sub(mesh.position).normalize().multiplyScalar(19);
      MP.scene.add(mesh);
      golemOrbs.push({ mesh, velocity, life: 4 });
      golemShots++;
      if (MP.SFX.bossShot) MP.SFX.bossShot(mesh.position);
    }
    function stepGolemOrbs(dt) {
      for (let i = golemOrbs.length - 1; i >= 0; i--) {
        const orb = golemOrbs[i];
        orb.life -= dt;
        const segLen = orb.velocity.length() * dt;
        _bp.copy(orb.velocity).normalize();
        const blockD = MP.rayBlockedAt(orb.mesh.position, _bp, segLen);
        if (blockD < segLen) {
          _bv.copy(orb.mesh.position).addScaledVector(_bp, blockD);
          removeGolemOrb(i, _bv);
          continue;
        }
        orb.mesh.position.addScaledVector(orb.velocity, dt);
        _bv.copy(MP.player.pos); _bv.y += 1;
        if (S.phase === 'PLAY' && !MP.player.dead && !MP.state.flying && orb.mesh.position.distanceToSquared(_bv) < 1.25 * 1.25) {
          MP.playerDamage(18, orb.mesh.position, { type: 'golem' });
          removeGolemOrb(i, orb.mesh.position);
          continue;
        }
        if (orb.life <= 0 || orb.mesh.position.y < -60) removeGolemOrb(i);
      }
    }
    function buildBoss() {
      if (bossDeadFlag) return;
      const golem = G.criarGolem();                    // o corpo é de js/golem.js; aqui mora a luta
      boss = {
        id: '__boss', nick: 'GOLEM', alive: !bossDeadFlag, isBoss: true,
        group: golem.group, core: golem.core, golem, aimT: 0,
        aimFw: { x: 0, z: -1 },
        hitSpheres: golem.hitSpheres,
        damage(dmg, hitPos, dir) {
          if (dir && dir.isVector3) golem.sentir(hitPos, dir, dmg);
          // explosivo diz o tipo e onde estourou: o foguete tem teto próprio no servidor, por detonação
          const ex = dir && !dir.isVector3 && dir.kind ? dir : null;
          socket.emit('bossHit', ex ? { dmg: Math.round(dmg), kind: ex.kind, impactPos: [ex.impact.x, ex.impact.y, ex.impact.z] } : { dmg: Math.round(dmg) });
          bossHp = Math.max(0, bossHp - dmg); // predição local
          return false;
        },
      };
      window.__MP_remotePlayers.push(boss);
      /* a mesma barra dos outros chefes: a do Visitante caía em cima da dele */
      G.BarraChefe.registrar({ id: 'golem', nome: 'GOLEM DA FORTALEZA', vida: () => bossHp, max: () => bossMaxHp,
        pos: () => boss.group.position, ativo: () => boss.alive && boss.group.position.distanceTo(MP.player.pos) < 75 });
    }
    function faceBoss(fwx, fwz) {
      boss.fw = { x: fwx, z: fwz };
      // O modelo olha para -Z; compensar a rotação alinha corpo, core e muzzle.
      boss.group.rotation.y = Math.atan2(-fwx, -fwz);
    }
    function aimBossAt(x, z, hold) {
      const dx = x - boss.group.position.x, dz = z - boss.group.position.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.01) return;
      boss.aimFw.x = dx / len;
      boss.aimFw.z = dz / len;
      boss.aimT = hold;
      faceBoss(boss.aimFw.x, boss.aimFw.z);
    }
    let golemManual = false, golemManualT = 0;
    function bossStep(dt, forcedT) {
      if (!boss) return;
      stepGolemOrbs(dt);
      const F = G.Structures.FORT_POS;
      if (!boss.alive) { // afundando
        if (bossDeadAnim < 1) {
          bossDeadAnim += dt / 5;
          boss.golem.queda(dt);
          if (bossDeadAnim >= 1) boss.group.visible = false;
        }
        return;
      }
      const t = forcedT === undefined ? S.matchT() : forcedT;
      const a = t * 0.055;
      const guardRadius = (G.Structures.castle && G.Structures.castle.guardRadius) || 30;
      const bx = F.x + Math.cos(a) * guardRadius, bz = F.z + Math.sin(a) * guardRadius;
      const by = MP.heightAt(bx, bz);
      boss.group.position.set(bx, by, bz);
      let fwx = -Math.sin(a), fwz = Math.cos(a); // tangente do círculo
      if (boss.aimT > 0) {
        boss.aimT = Math.max(0, boss.aimT - dt);
        fwx = boss.aimFw.x;
        fwz = boss.aimFw.z;
      }
      faceBoss(fwx, fwz);
      // ataque de área
      const P = MP.player.pos;
      let dxPlayer = P.x - bx, dzPlayer = P.z - bz;
      let d = Math.hypot(dxPlayer, dzPlayer);
      if (S.phase === 'PLAY' && !MP.player.dead && Math.abs(P.y - by) < 4.8 && d < 2) {
        if (d < 0.01) {
          dxPlayer = bx - F.x;
          dzPlayer = bz - F.z;
          d = Math.hypot(dxPlayer, dzPlayer) || 1;
        }
        P.x = bx + dxPlayer / d * 2;
        P.z = bz + dzPlayer / d * 2;
        d = 2;
      }
      _bv.set(bx, by + 1.2, bz);
      _bp.set(P.x, P.y + 1, P.z).sub(_bv);
      const slamLineLen = _bp.length();
      const slamVertical = Math.abs(P.y - by);
      const slamClear = slamLineLen < 0.01 ||
        MP.rayBlockedAt(_bv, _bp.multiplyScalar(1 / slamLineLen), slamLineLen) >= slamLineLen - 0.15;
      if (S.phase === 'PLAY' && !MP.player.dead && !MP.state.flying && d < 8 && slamVertical < 3 && slamClear && t - lastAoE > 2.2) {
        lastAoE = t;
        boss.golem.bater();
        aimBossAt(P.x, P.z, 0.5);
        MP.playerDamage(16, boss.group.position, { type: 'golem' });
      }
      if (S.phase === 'PLAY' && !MP.player.dead && !MP.state.flying && d >= 8 && d < 68 && t - lastRanged > 1.8 && boss.golem.encara(Math.atan2(dxPlayer, dzPlayer))) {
        lastRanged = t;
        aimBossAt(P.x, P.z, 0.55);
        fireGolemOrb();
      }
      const luta = S.phase === 'PLAY' && !MP.player.dead && !MP.state.flying;
      boss.golem.passo(dt, {
        murroEm: luta && d < 8.5 && slamVertical < 3 ? 2.2 - (t - lastAoE) : Infinity,
        orbeEm: luta && d >= 8 && d < 68 ? 1.8 - (t - lastRanged) : Infinity,
        alto: Math.atan2(P.y + 1 - by - 4.6, Math.max(2, d)),
        rumo: luta && d < 68 ? Math.atan2(dxPlayer, dzPlayer) : null,
      });
    }

    /* continua abaixo: espectador, morte, vitória, eventos, loops */
    require2();

    /* =============== espectador =============== */
    let spectIdx = 0;
    let spectDe = null, spectDesvio = 0;   // só no headset: ver spectStep
    function aliveTargets() {
      return [...remotes.values()].filter(r => r.alive && !r.isBoss);
    }
    function enterSpectator() {
      S.phase = 'SPECT';
      spectDe = null;
      window.__BR_freeze = true;
      window.__FP_pose = null;
      const P = MP.player;
      P.dead = false;
      P.health = P.maxHealth;
      P.invulnUntil = Infinity;
      MP.updateHealthHUD();
      // a tela de morte tem dono no jogo (game.js, Morte): tirar o `.show` na
      // mão daqui deixava os botões do solo escondidos e o estado meio-limpo
      G.Morte.esconder();
      MP.setTimeScale(1);
      LOBBY.hide();
      UI.spectBar.style.display = 'block';
      updateSpectBar();
    }
    function updateSpectBar() {
      const list = aliveTargets();
      const cur = list.length ? list[spectIdx % list.length] : null;
      UI.spectBar.innerHTML = cur
        ? `👁 ESPECTANDO <b>${esc(cur.nick)}</b> · ${aparelho() === 'quest' ? `${PULO()}: TROCAR` : `${PULO()} troca`} · ${list.length} vivos`
        : '👁 ESPECTADOR · aguardando o fim da partida';
    }
    function spectStep() {
      const list = aliveTargets();
      const P = MP.player;
      if (!list.length) { // ninguém pra assistir: paira sobre a zona
        P.pos.set(zc.x, Math.max(MP.heightAt(zc.x, zc.z) + 40, 40), zc.z + zc.r * 0.4);
        spectDe = null;
        return;
      }
      const cur = list[spectIdx % list.length];
      /* ÓRBITA DO ESPECTADOR. No monitor a "vista" é o mouse, e olhar para cima
         e para baixo sobe e desce a câmera em torno do alvo — é o feel antigo e
         fica exatamente como está.

         Dentro do headset a vista é a CABEÇA, e isto rodava todo frame: medido
         em sessão imersiva, olhar de −60° a +60° arrastava o jogador 4,16 m em
         altura e 2,75 m no plano, sem ele comandar nada. É A6 puro — a posição
         de mundo da câmera só pode mudar por passo físico ou por locomoção
         comandada — e é o "modifying tracking" que a Meta desaconselha
         (design/head). Em XR a órbita passa a seguir o yaw do RIG, que é o giro
         artificial do analógico: comando do jogador, com a vinheta de conforto
         no caminho. Girar o pescoço deixa de mover o mundo.

         MAS A FRENTE DE QUEM ASSISTE É A CABEÇA, não o rig: quem morreu virado
         para trás ficava de costas para o assistido (a 130° dele). O lado da
         órbita é tirado da cabeça UMA vez, no corte (entrada, troca de quem se
         assiste, ou o botão de trocar); dali em diante só o giro artificial a move. */
      const rigXR = G.XR && G.XR.presenting && G.XR.rig;
      if (rigXR) {
        if (spectDe !== cur) {
          spectDe = cur;
          MP.camera.getWorldDirection(_fw);
          spectDesvio = Math.atan2(-_fw.x, -_fw.z) - rigXR.rotation.y;
        }
        const y = rigXR.rotation.y + spectDesvio;
        _fw.set(-Math.sin(y), 0, -Math.cos(y));
      } else MP.camera.getWorldDirection(_fw);
      P.pos.copy(cur.group.position);
      P.pos.y += 1.1;
      P.pos.addScaledVector(_fw, -5.5);
      const gy = MP.heightAt(P.pos.x, P.pos.z);
      if (P.pos.y < gy + 0.6) P.pos.y = gy + 0.6;
    }

    /* =============== morte → recap → espectador =============== */
    let myDeathInfo = null; // preenchido pelo playerKilled (victim == eu)
    let forceDeath = false; // servidor me matou (zona/AFK): aplica na primeira chance
    let morteReportada = 0; // nº da partida em que o `died` já saiu
    /* chamado pelo jogo NO INSTANTE da morte: o desfecho é do servidor, e ele
       precisa saber agora — não 3,6 s depois, quando a câmera lenta acaba */
    window.__MP_died = function () {
      if (morteReportada === S.matchNum) return;
      morteReportada = S.matchNum;
      S.mortoEm = performance.now();
      const cause = MP.player.lastDamageCause || { type: 'environment' };
      // A causa é gravada apenas quando o dano realmente entra. Tiros que chegam
      // durante a animação de morte não podem substituir o autor do golpe letal.
      const killer = cause.type === 'player' && cause.attackerId && Date.now() - cause.t < 9000
        ? { shooterId: cause.attackerId, weapon: cause.weapon }
        : null;
      // solta o loot no chão pros outros: armas + munição + colete + kit
      const items = [];
      for (let i = 0; i < A.length; i++) if (!A[i].melee && !A[i].locked)
        items.push({ type: 'weapon', weapon: i, ammo: A[i].mag + A[i].reserve, rarity: 'raro' });
      items.push({ type: 'ammo', amount: 60 });
      items.push({ type: 'armor', amount: 50 });
      if (G.inventory.medkits > 0) items.push({ type: 'med' });
      socket.emit('deathDrop', { pos: [MP.player.pos.x, MP.player.pos.y, MP.player.pos.z], items });
      socket.timeout(3000).emit('died',
        {
          killerId: killer ? killer.shooterId : null,
          weapon: killer ? killer.weapon : null,
          byZone: cause.type === 'gas',
          cause: { type: cause.type },
        },
        (err, res) => { if (!err && res && res.placement) S.myPlacement = res.placement; });
    };
    // morreu dirigindo/voando: sai do veículo, senão a câmera fica presa no carro no espectador
    const sairDoVeiculo = () => { try { if (G.state.driving || G.state.flying) G.tryToggleCar(true); } catch (e) {} };
    window.__MP_respawn = function () { // chamado pelo jogo 3.6s após a morte
      if (S.phase === 'SPECT') return;  // já apertou ASSISTIR: nada de resumo por cima
      MP.setTimeScale(1);
      sairDoVeiculo();
      showRecap();
    };
    /* ASSISTIR RESPONDE NA HORA (laudo do revisor 2, defeito 8). O aperto só
       fechava o painel: a pessoa ficava parada, de faca na mão, até o resumo
       (3,6 s) e a espera dele (4,2 s) acabarem. O tombo e o resumo seguem
       iguais para quem não aperta; o servidor já soube da morte no `died`. */
    let verPlacar = null;   // a partida acabou com esta morte: o aperto traz o placar
    window.__BR_assistir = function () {
      if (!window.__BR_active || !MP.player.dead) return false;
      if (S.phase === 'ENDED') { if (!verPlacar) return false; verPlacar(); return true; }
      const resumo = quemMatou();
      sairDoVeiculo();
      enterSpectator();
      // no headset o painel da morte já disse quem foi e a colocação
      if (aparelho() !== 'quest') UI.hint(`${resumo} · #${S.myPlacement || '—'}`, 4000);
      if (aparelho() === 'pc' && !MP.state.pointerLocked) {
        try { document.body.requestPointerLock(); } catch (e) { /* sem mouse preso: o clique na tela prende */ }
      }
      return true;
    };
    // o jogo checa esta flag na morte: sem ela, cairia no location.reload() do solo
    // e a morte nunca seria reportada ao servidor (kill perdida + fantasma na partida)
    window.__MP_active = true;
    let recapShown = false;
    function quemMatou() {
      const di = myDeathInfo;
      return di && di.killerNick
        ? `eliminado por <b style="color:#ffd76a">${esc(di.killerNick)}</b> com <b>${esc(di.weapon)}</b> (${di.killerKills} kills)`
        : (di && di.byZone ? 'o <b style="color:#7ee081">GÁS</b> te pegou' : 'você caiu em combate');
    }
    function showRecap() {
      if (recapShown || S.phase === 'ENDED') return;
      recapShown = true;
      const who = quemMatou();
      LOBBY.overlay(`
        <div class="brTitle" style="color:#ff6b57">☠ VOCÊ FOI ELIMINADO</div>
        <div class="brSub">PARTIDA #${S.matchNum}</div>
        <div style="text-align:center;font-size:17px;margin:14px 0">${who}</div>
        <div style="text-align:center;font-size:15px;opacity:.85">
          colocação <b style="color:#ffd76a">#${S.myPlacement || '—'}</b> · suas kills: <b>${S.myKills}</b></div>
        <div style="text-align:center;font-size:12px;opacity:.6;margin-top:14px">entrando como espectador...</div>
        <button class="brBtn" id="brAssistir">ASSISTIR AGORA</button>`);
      const ja = document.getElementById('brAssistir');
      if (ja) ja.addEventListener('click', window.__BR_assistir);
      G.avisoVR(`${who} · #${S.myPlacement || '—'}`, 4000);
      setTimeout(() => { if (S.phase !== 'ENDED' && S.phase !== 'SPECT') enterSpectator(); }, 4200);
    }

    /* =============== começo de partida =============== */
    function disableSoloAI() {
      try {
        for (const e of G.Enemies.list) { e.alive = false; if (e.group) e.group.visible = false; }
        G.Boss.state.alive = false; G.Boss.pos().set(0, -900, 0);
        G.Alien.state.alive = false; G.Alien.pos().set(0, -900, 0);
      } catch (err) { console.warn('[BR] disableSoloAI', err); }
    }
    function setupLoadout() {
      for (let i = 0; i < A.length; i++) {
        A[i].locked = i !== KNIFE;
        if (!A[i].melee) { A[i].reserve = 0; A[i].mag = A[i].magSize; }
      }
      /* balística BR (projéteis com queda) — fuzil, DMR, plasma e sniper leve.
         As balas de fuzil nasceram a 200–310 m/s: alvo correndo a 50 m pedia
         1,25 m de antecipação, e a 100 m o fuzil caía 81 cm — no dedo isso é
         mira impossível. Faixa do gênero (docs/mobile/referencia-mira-toque.md):
         Apex R-301 736 m/s, PUBG M416 ~880 m/s, fuzis do Fortnite hitscan. A
         queda fica: a 300 m a sniper ainda cai ~35 cm, que é a habilidade que
         sobra de propósito. O plasma é arma de ENERGIA, lento por desenho.
         test/br-mira-projetil.test.js */
      A[0].projSpeed = 720; A[0].projDrop = 6.5;
      A[2].projSpeed = 800; A[2].projDrop = 5;
      A[4].projSpeed = 120; A[4].projDrop = 1.5;
      if (A[6]) { A[6].projSpeed = 850; A[6].projDrop = 5.5; }
      G.switchWeapon(KNIFE);
      const inv = G.inventory;
      inv.medkits = 0; inv.nades = 0; inv.meat = 0;
      MP.player.armor = 0;
      MP.player.health = MP.player.maxHealth;
      MP.updateSlotsHUD(); MP.updateAmmoHUD(); MP.updateInvHUD();
      MP.updateHealthHUD(); MP.updateArmorHUD();
    }
    function beginMatch(asSpectator) {
      window.__BR_active = true;
      LOBBY.hide();
      if (!MP.state.started) G.forceStart();
      disableSoloAI();
      try { G.Animals.setEnabled(!S.flags || S.flags.animais !== false); }
      catch (e) { /* módulo ausente: segue */ }
      if (S.plan && S.plan.gas !== 'off') buildZoneWall(); // sala pode desligar o gás
      Baus.montar(INIT.baus || [], INIT.openedChests);
      bauDoGolem(INIT.bauDoGolem, 0);
      buildBoss();
      prepararNave(); MP.scene.add(ship.g);
      /* NADA DE COMPILAR AQUI: quem prepara os programas é a SALA (`prewarmIfIdle` em game.js), e
         na partida o resto sai um por vez (`aquecerAteOAtaque`). `prewarm.flush()` aqui varre a
         cena inteira de uma vez e trava a tela por segundos (tentado e revertido); e o
         `renderer.compile` de um baú, que morava aqui, ligava o programa da tela, que ninguém
         desenha: o jogo é desenhado no alvo do pós */
      Baus.ver(MP.player.pos); // sem janela inicial com os baús todos no pipeline
      UI.showHud(true);
      if (asSpectator) {
        enterSpectator();
        MP.centerMsg('Partida em andamento — você entra na próxima!', 3200);
      } else {
        setupLoadout();
        S.phase = 'SHIP';
        S.jumped = false; S.chuteOpen = false;
        entrarNaCabine();
        window.__BR_freeze = true;
        MP.player.invulnUntil = MP.state.gameTime + 6;
        UI.hint(`🛸 NA NAVE — ${PULO()} pra pular quando quiser`);
      }
      hintLock();
    }
    function hintLock() {
      // celular não tem pointer lock: o controle é o toque (js/touchcontrols.js)
      // e no headset não há tela nem mouse: a instrução aparecia flutuando no VR
      if (G.isMobile || (G.XR && G.XR.presenting)) return;
      if (!MP.state.pointerLocked) MP.centerMsg('clique na tela pra capturar o mouse', 2600);
    }
    document.addEventListener('click', e => {
      // autoplay do navegador deixa o AudioContext suspenso até um gesto —
      // sem isto a partida (iniciada via socket, sem clique) ficava MUDA.
      // No celular este é o ÚNICO jeito de destravar o áudio: fica FORA do
      // guard de pointer lock abaixo.
      try { MP.SFX.init(); MP.SFX.resume(); } catch (err) {}
      if (S.chatOpen || e.target.closest('.brPanel') || e.target.closest('#brChatInput')) return;
      if (!G.isMobile && window.__BR_active && MP.state.started && !MP.state.paused && !MP.state.pointerLocked) {
        try { document.body.requestPointerLock(); } catch (err) {}
      }
    });

    /* =============== eventos do servidor =============== */
    socket.on('countdown', d => {
      if (S.phase === 'LOBBY' || S.phase === 'COUNTDOWN') { S.phase = 'COUNTDOWN'; LOBBY.countdown(d.n); }
    });
    socket.on('matchStart', d => {
      S.plan = d.plan;
      S.flags = d.plan.flags || { golem: true, animais: true, ciclo: 'auto' };
      S.t0 = d.t0;
      S.clockOffset = d.serverNow - Date.now();
      S.matchNum = d.num;
      S.myKills = 0; S.myPlacement = 0; recapShown = false; myDeathInfo = null;
      bossDeadFlag = !S.flags.golem; // GOLEM desligado pela regra da sala: nem constrói
      window.__BR_zumbis = !!S.flags.zumbis;
      window.__BR_alien = S.flags.alien !== false; // Visitante de volta ao BR (regra da sala)
      sendCity(d.plan.city ? { ...d.plan.city, state: 'intact' } : null);
      bossHp = bossMaxHp = d.plan.boss.hp;
      beginMatch(false);
    });
    socket.on('roster', d => {
      S.hostId = d.hostId;
      S.aliveCount = d.aliveCount;
      LOBBY.setRoster(d.players);
      const alive = d.players.filter(p => p.alive).sort((a, b) => b.kills - a.kills);
      UI.rosterBox.innerHTML = '<div style="opacity:.6;font-size:9.5px;letter-spacing:2px">VIVOS · KILLS</div>' +
        alive.slice(0, 5).map(p =>
          `<div class="${p.id === INIT.id ? 'me' : ''}">${esc(p.nick)} <b style="float:right">☠${p.kills}</b></div>`).join('');
      for (const p of d.players) { // marca avatares de mortos
        const rp = remotes.get(p.id);
        if (rp) {
          if (p.alive && !rp.alive) { rp.deadT = 0; rp.group.rotation.x = 0; } // revive: desfaz o tombo (nada de ressurreição deitada)
          rp.alive = p.alive;
        }
      }
      updateSpectBar();
    });
    socket.on('playerUpdate', d => {
      if (d && d.solto) aplicarRola(d.solto);   // o carro solto vem junto (server.js)
      if (d.id === INIT.id) return;
      if (!Array.isArray(d.pos) || !d.pos.every(Number.isFinite)) return; // NaN quebraria o lerp pra sempre
      let rp = remotes.get(d.id);
      if (!rp) rp = makeRemote(d.id, d.nick, d.colors, d.pos);
      rp.nick = d.nick || rp.nick;
      // trocar de cor re-tinge o boneco JÁ criado (sem recriar) — guarda de igualdade
      // porque playerUpdate é de alta frequência (alocar Color por tick geraria GC).
      const ck = Array.isArray(d.colors) ? d.colors.join('|') : '';
      if (ck && ck !== rp.colorsKey) { rp.colorsKey = ck; rp.body.retint(d.colors); }
      const groundedBot = d.bot && !d.ship && !d.fall && !d.chute && !d.heli && !(d.car >= 0);
      // Atitude pelo deslocamento entre pacotes, não pelos pulsos do lerp
      // de 10 Hz: evita simular aceleração/frenagem a cada pacote recebido.
      const hm = rp.heliMotion, now = performance.now();
      if (d.heli && rp.heli && hm.at) {
        const elapsed = Math.max(0.05, (now - hm.at) / 1000);
        const heading = Number.isFinite(d.rotY) ? d.rotY : rp.targetYaw;
        hm.speed = Math.max(-27, Math.min(27, ((d.pos[0] - rp.targetPos.x) * Math.cos(heading)
          - (d.pos[2] - rp.targetPos.z) * Math.sin(heading)) / elapsed));
        hm.turn = Math.atan2(Math.sin(heading - rp.targetYaw), Math.cos(heading - rp.targetYaw)) / elapsed;
      } else { hm.speed = 0; hm.turn = 0; }
      hm.at = d.heli ? now : 0;
      // o bot anda em laje, escada e telhado: a altura é a que ele manda, nunca abaixo do relevo (posto no relevo, aparecia dentro da casa)
      rp.targetPos.set(d.pos[0], groundedBot ? Math.max(d.pos[1], MP.heightAt(d.pos[0], d.pos[2])) : d.pos[1], d.pos[2]);
      rp.targetYaw = d.rotY || 0;
      MP.InterpRede.receber(rp.interp, d.t, performance.now(),
        rp.targetPos.x, rp.targetPos.y, rp.targetPos.z, rp.targetYaw);
      rp.ship = !!d.ship;
      // posição LOCAL na cabine (já validada pelo servidor): interpola no
      // referencial da nave; sem ela (server antigo) cai no lerp mundial
      if (rp.ship && Array.isArray(d.shipLocal) && d.shipLocal.length === 3 &&
          d.shipLocal.every(Number.isFinite)) {
        if (!rp.shipLocalTgt) {
          rp.shipLocalTgt = new THREE.Vector3();
          rp.shipLocalCur = new THREE.Vector3(d.shipLocal[0], d.shipLocal[1], d.shipLocal[2]);
        }
        rp.shipLocalTgt.set(d.shipLocal[0], d.shipLocal[1], d.shipLocal[2]);
      } else if (!rp.ship && rp.shipLocalTgt) {
        rp.shipLocalTgt = rp.shipLocalCur = null; // pulou: volta ao lerp mundial
      }
      rp.chute = !!d.chute;
      rp.fall = !!d.fall;
      // espelho de server.js: quem tocou o chão fecha a janela de
      // invulnerabilidade da queda e não "despousa" no resto da partida
      if (rp.alive && !rp.ship && !rp.fall) rp.landed = true;
      // só índice INTEIRO dentro da frota (NaN/Infinity/lixo viram "a pé")
      rp.car = Number.isInteger(d.car) && d.car >= 0 && d.car < G.Car.vehicles.length ? d.car : -1;
      rp.buzAte = d.buz && rp.car >= 0 ? performance.now() + 250 : 0;
      if (rp.car >= 0) sujar(G.Car.vehicles[rp.car], d);
      rp.heli = !!d.heli;
      rp.bot = !!d.bot;
      // agachado (0..1), já limitado pelo servidor; lixo ou ausência = em pé
      rp.crouchTgt = typeof d.crouch === 'number' && Number.isFinite(d.crouch) ? Math.min(1, Math.max(0, d.crouch)) : 0;
      rp.heldWeapon = d.heldWeapon ? weaponCode(d.heldWeapon) : rp.heldWeapon;
      applyRemoteWeapon(rp);
      // saque aparece já neste frame (escala pequena crescendo no brTick);
      // o coldre é o brTick quem encolhe — fim do pop de aparecer/sumir
      if (rp.heldWeapon !== 'FACA' && !rp.ship && !rp.fall && !rp.body.weapon.visible) {
        rp.body.weapon.visible = true;
        rp.body.weapon.scale.setScalar(Math.max(rp.wpnScale, 0.02));
      }
    });
    /* ================================================================
       EXPLOSIVO DOS OUTROS — antes, uma bazuca estourando a 30 m não
       produzia nem clarão nem som: o `explosionHit` só é enviado pra
       VÍTIMA e o lançamento não gerava evento nenhum.

       Sem inventar protocolo: o lançamento viaja no `shotFired` que já
       existia (game.js) e o estrondo é reconstruído aqui, cronometrado
       pela velocidade real do foguete. Quem toma o dano recebe a
       explosão pelo próprio `youWereHit`, cujo fromPos JÁ é o ponto de
       impacto. `remoteBlast` funde os dois: um estouro só.
       ================================================================ */
    const _blastAt = new THREE.Vector3(), _lastBlast = new THREE.Vector3();
    let lastBlastT = 0;
    function remoteBlast(x, y, z, kind = 'GRANADA') {
      const now = Date.now();
      if (now - lastBlastT < 700 &&
          Math.hypot(_lastBlast.x - x, _lastBlast.y - y, _lastBlast.z - z) < 10) return;
      lastBlastT = now;
      _lastBlast.set(x, y, z);
      _blastAt.set(x, y, z);
      G.Grenades.explodeFx(_blastAt); // SÓ efeito: o dano é do servidor
      if (G.Quebra) G.Quebra.explosao(_blastAt, kind);   // e o que quebra em volta, nesta tela (js/quebraveis.js)
    }
    function scheduleRemoteBlast(from, to) {
      const ms = Math.min(6000, from.distanceTo(to) / (G.Rockets.speed || 34) * 1000);
      const x = to.x, y = to.y, z = to.z;
      const daPartida = S.matchNum;
      /* O foguete leva até 6 s pra chegar. `__BR_active` sozinho não segura o
         estouro: ele continua true entre partidas, então clarão, estrondo e
         SCREENSHAKE caíam na câmera lenta da vitória, na tabela de resultado ou
         já no lobby seguinte — nas coordenadas da partida velha. */
      setTimeout(() => {
        if (window.__BR_active && S.matchNum === daPartida &&
            (S.phase === 'PLAY' || S.phase === 'SPECT')) remoteBlast(x, y, z, 'BAZUCA');
      }, ms);
    }

    /* timbre do disparo remoto por arma — mesmo catálogo do tiro local */
    const REMOTE_SHOT = { ESCOPETA: 'shotgun', DMR: 'dmr', SNIPER: 'sniper' };
    socket.on('playerFired', d => {
      const rp = remotes.get(d.shooterId);
      if (!rp) return;
      rp.fireT = 0.16;
      rp.heldWeapon = d.weapon ? weaponCode(d.weapon) : rp.heldWeapon;
      applyRemoteWeapon(rp);
      if (rp.heldWeapon !== 'FACA' && Array.isArray(d.fromPos) && Array.isArray(d.toPos)) {
        const from = new THREE.Vector3(d.fromPos[0], d.fromPos[1], d.fromPos[2]);
        const to = new THREE.Vector3(d.toPos[0], d.toPos[1] + 1, d.toPos[2]);
        _bp.copy(to).sub(from);
        const len = _bp.length();
        if (len > 1e-4) {
          _bp.multiplyScalar(1 / len);
          const blockD = MP.rayBlockedAt(from, _bp, len);
          // a bala dele quebra nesta tela o que cruza (js/quebraveis.js: é só efeito, não segura nada); o foguete, no estouro
          if (G.Quebra && rp.heldWeapon !== 'BAZUCA') G.Quebra.bala(from, _bp, Math.min(len, blockD));
          if (blockD < len) {
            to.copy(from).addScaledVector(_bp, blockD);
            if (rp.heldWeapon !== 'BAZUCA') MP.somImpacto(to);
          }
        }
        // ATÉ AQUI TIRO DE OUTRO JOGADOR ERA MUDO: agora sai do cano dele,
        // com distância e oclusão — é assim que se lê um tiroteio.
        if (rp.heldWeapon === 'BAZUCA') {
          // foguete não é hitscan: nada de traçante instantâneo. Sai o assobio
          // do lançamento e o estrondo chega no TEMPO DE VOO — é esse atraso
          // que dá ao alvo a chance de sair de perto.
          MP.SFX.rocket(from);
          scheduleRemoteBlast(from, to);
        } else {
          MP.FX.spawnTracer(from, to, 0xffe9a8);
          if (rp.heldWeapon !== 'PLASMA') MP.SFX.passagem(from, to);
          if (rp.heldWeapon === 'PLASMA') MP.SFX.laser(from);
          else MP.SFX.shot(REMOTE_SHOT[rp.heldWeapon] || 'rifle', from);
        }
      }
    });
    socket.on('playerLeft', d => removeRemote(d.id));
    /* alto da cabeça: dentro do capacete desenhado (topo a 0,25 m do centro
       da esfera de 0,28 m) */
    const ALTO_DA_CABECA = 0.2;
    /* as beiradas do corpo DESENHADO, por dentro dele: [à direita, acima do quadril ao longo do tronco, à
       frente]: ombro, cotovelo, antebraço e mochila; de faca na mão, e armado (o tronco gira 32°). E as canelas */
    const BEIRADAS = [
      [[0.4, 0.33, -0.06], [-0.4, 0.33, -0.06], [0.34, 0.54, 0], [-0.34, 0.54, 0], [0, 0.35, -0.22]],
      [[0.33, 0.31, -0.11], [-0.28, 0.54, 0.18], [0.04, 0.4, 0.38], [0, 0.35, -0.22]],
    ];
    socket.on('youWereHit', d => {
      const f = d.fromPos, estouro = d.weapon === 'GRANADA' || d.weapon === 'BAZUCA' || d.weapon === 'POSTO';
      // granada/bazuca: o fromPos É o ponto de impacto. O estouro acontece
      // mesmo que a cobertura anule o dano — a explosão existiu ali.
      if (estouro) remoteBlast(f[0], f[1], f[2], d.weapon);
      /* cobertura: recusa o dano só se o TRONCO E a CABEÇA estão tampados. Um
         ponto só (pé + 1 m) dentro de um sólido recusava tudo — inclusive o tiro
         na cabeça que a tela do atirador mostrava (laudo afb1ae8, §4.5–6).
         Os pontos são os que o atirador VÊ em mim: os centros das esferas de
         acerto do boneco remoto (`esferasDoCorpo`, a mesma conta, com o avanço
         da inclinação) e o alto do capacete. Com o OLHO (1,62 m) no lugar da
         cabeça, atrás de muro de 1,62–1,94 m a tela dele mostrava o alto da
         cabeça e eu recusava (laudo a9a4ffd, §4.7) */
      const P = MP.player, c = P.crouchT || 0, e = esferasDoCorpo(c);
      const yaw = G.yawDaVista(), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      /* da altura `y` de quem atirou ao ponto do meu corpo (à direita, acima do pé, à frente) */
      const livre = (y, l, h, av, folga = 0.15) => {
        _bv.set(f[0], y, f[2]);
        const len = _bp.set(P.pos.x + fx * av - fz * l, P.pos.y + h, P.pos.z + fz * av + fx * l).sub(_bv).length();
        // veículo INTEIRO no caminho recusa o dano; o MEU veículo não conta
        return len <= 1e-4 || !(MP.rayBlockedAt(_bv, _bp.multiplyScalar(1 / len), len, VEI.meu()) < len - folga);
      };
      const eixo = y => livre(y, 0, e.tronco.y, e.tronco.f) || livre(y, 0, e.cabeca.y, e.cabeca.f) || livre(y, 0, e.cabeca.y + ALTO_DA_CABECA, e.cabeca.f);
      let alcanca = eixo(f[1]);
      /* Encostado numa quina, só o braço e a perna de fora: a tela dele mostrava o número do dano e a minha vida não
         mexia (4 a 5 % dos pares que se veem no morro, 3 % na cidade). O tiro sai do OLHO dele, e não do pé + 1,5 m;
         e como o ponto fica dentro do boneco, a reta livre até ele é corpo que aparece na tela, nunca quem está coberto */
      if (!alcanca && !estouro) {
        const at = remotes.get(d.shooterId), y = f[1] + (at && !at.bot && !at.heli ? 0.12 - AGACHA.QUEDA * at.crouch : 0);
        const q = AGACHA.quadril(c), co = Math.cos(AGACHA.INCLINA * c), se = Math.sin(AGACHA.INCLINA * c);
        alcanca = eixo(y) || livre(y, -0.15, 0.3 - 0.15 * c, 0.33 * c, 0) || livre(y, 0.15, 0.3 - 0.22 * c, 0.06 * c, 0)
          || BEIRADAS[localWeaponCode() === 'FACA' ? 0 : 1].some(([l, h, z]) => livre(y, l, q + h * co - z * se, h * se + z * co, 0));
      }
      /* conta para o log (`diag`): tiro que o atirador viu entrar e a minha
         posição de AGORA tampou — com RTT + atraso de desenho, quem dobra a
         esquina recusa o que acertou na tela do outro */
      if (!alcanca) { Diag.hitTampado++; return; }
      Diag.hitOk++;
      MP.playerDamage(d.dmg, { x: f[0], y: f[1], z: f[2] },
        { type: 'player', attackerId: d.shooterId, weapon: d.weapon });
    });
    socket.on('playerKilled', d => {
      const feed = d.byCity
        ? `☄ <b>${esc(d.victimNick)}</b> morreu no ataque de mísseis à cidade`
        : d.byZone
          ? `☣ <b>${esc(d.victimNick)}</b> morreu pro gás`
          : d.cause && d.cause !== 'player'
            ? `☠ <b>${esc(d.victimNick)}</b> caiu em combate <i style="opacity:.6">${esc(d.cause)}</i>`
          : `<b>${esc(d.killerNick || '???')}</b> ▸ ${esc(d.victimNick)} <i style="opacity:.6">${esc(d.weapon)}</i>`;
      MP.addKillFeed(feed);
      if (d.victimId === INIT.id) {
        myDeathInfo = d;
        S.myPlacement = d.placement || S.myPlacement;
        if (d.byCity) { // morto pelo ataque de mísseis: mensagem oficial da vítima
          const ds = document.getElementById('deathSub');
          if (ds) ds.textContent = 'Você morreu atingido pelo ataque de mísseis próximo à cidade!';
        }
        // servidor me eliminou (zona/AFK/mísseis) mas meu cliente ainda me acha vivo:
        // força a morte local, senão viro fantasma jogando numa partida onde já morri
        if (!MP.player.dead && (S.phase === 'PLAY' || S.phase === 'FALL' || S.phase === 'SHIP')) forceDeath = true;
      }
      if (d.killerId === INIT.id) {
        S.myKills = d.killerKills;
        UI.toast(`☠ você eliminou <b>${esc(d.victimNick)}</b>!`, 'épico');
        MP.SFX.kill();
        // "MATEI?" respondido no centro da tela, no mesmo instante do som.
        // Este é o ÚNICO hitmarker do jogo que não é predição: quem confirma
        // a morte é o servidor, e ele acabou de confirmar.
        MP.showHitmarker('kill');
      }
      const rp = remotes.get(d.victimId);
      if (rp) { rp.alive = false; rp.deadT = 0.001; }
      updateSpectBar();
    });
    socket.on('chestOpened', d => Baus.abrir(d.key));
    socket.on('dropSpawn', d => spawnDrop(d.id, d.pos));
    socket.on('dropTaken', d => removeDrop(d.id));
    socket.on('bossHp', d => { bossHp = d.hp; bossMaxHp = d.max; });
    socket.on('bossDead', d => {
      bossHp = 0;
      bossDeadFlag = true;
      if (boss) {
        boss.alive = false;
        boss.golem.morrer();
        const p = boss.group.position;
        MP.FX.burst(p.clone().setY(p.y + 3), new THREE.Vector3(0, 1, 0), 'spark');
      }
      bauDoGolem(d.bau, 2200);
      if (d.bau) MP.showBanner('GOLEM ELIMINADO<small>o baú lendário está no facho dourado</small>', 4200);
      MP.addKillFeed(`⛰ <b>${esc(d.by)}</b> derrotou o GOLEM`);
    });
    socket.on('chat', d => UI.addChat(d.nick, d.msg, d.sys));
    const VICTORY_BEAT_MS = 1000; // câmera lenta antes da tabela de resultado
    socket.on('matchEnd', d => {
      S.phase = 'ENDED';
      window.__BR_lastGlobalTop = d.globalTop;
      UI.spectBar.style.display = 'none';
      UI.hint('');
      const won = d.winner && d.winner.id === INIT.id;
      // estatísticas pessoais no navegador (espelho do ranking)
      try {
        const st = JSON.parse(localStorage.getItem('br_stats') || '{"wins":0,"kills":0,"matches":0}');
        st.matches++; st.kills += S.myKills; if (won) st.wins++;
        localStorage.setItem('br_stats', JSON.stringify(st));
      } catch (e) {}
      const rows = d.ranking.map(r =>
        `<tr><td>#${r.placement}</td><td>${esc(r.nick)}</td><td>☠ ${r.kills}</td></tr>`).join('');
      /* MOMENTO DA VITÓRIA — o `victory()` já existia no áudio e nunca era
         tocado: ganhar caía direto na tela de resultado, sem um segundo de
         respiro. Agora o último instante da partida roda em câmera lenta
         (mesmo recurso da própria morte) com a fanfarra, e só então vem a
         tabela. Só pro VENCEDOR: quem perdeu já teve a encenação da morte. */
      const showResults = () => LOBBY.overlay(`
        <div class="brTitle" style="${won ? '' : 'color:#e8f1f8'}">${won ? '🏆 VITÓRIA MAGISTRAL!' : '🏆 FIM DE PARTIDA'}</div>
        <div class="brSub">PARTIDA #${S.matchNum}</div>
        <div style="text-align:center;font-size:19px;margin:10px 0">
          vencedor: <b style="color:#ffd76a">${d.winner ? esc(d.winner.nick) : '—'}</b>
          ${d.winner ? `· ${d.winner.kills} kills` : ''}</div>
        <div class="brRow"><div class="brCol">
          <div class="brH">RANKING DA PARTIDA</div>
          <table class="brTable"><tr><th>#</th><th>nick</th><th>kills</th></tr>${rows}</table>
        </div><div class="brCol">
          <div class="brH">🏆 RANKING GLOBAL</div>
          <table class="brTable" id="brGlobalTable"></table>
        </div></div>
        <div style="text-align:center;margin-top:16px;font-size:13px;opacity:.75">
          próxima partida (mapa novo) em <b id="brNextIn">${d.nextIn}</b>s...</div>`);
      const finish = () => {
        MP.setTimeScale(1);
        showResults();
        G.avisoVR(`${won ? 'VITÓRIA' : 'FIM DE PARTIDA'} · venceu ${d.winner ? esc(d.winner.nick) : '—'} · você: #${S.myPlacement || (won ? 1 : '—')}`, 8000);
        LOBBY.renderGlobal(d.globalTop);
      };
      if (won) {
        MP.SFX.victory();
        MP.showBanner('🏆 <b>VITÓRIA</b><small>último de pé</small>', VICTORY_BEAT_MS, { prio: 4 });   // passa na frente do que estiver na tela
        MP.setTimeScale(0.42);
        setTimeout(finish, VICTORY_BEAT_MS);
      } else {
        /* a morte que ENCERRA a partida chega ao servidor na hora (__MP_died):
           o placar espera a câmera lenta do perdedor acabar em vez de cortá-la */
        const resta = MP.player.dead && S.mortoEm ? 3600 - (performance.now() - S.mortoEm) : 0;
        if (resta > 0) {
          const espera = setTimeout(() => verPlacar(), resta);
          verPlacar = () => { verPlacar = null; clearTimeout(espera); finish(); };
        } else finish();
      }
      let n = d.nextIn;
      const iv = setInterval(() => {
        n--;
        const el = document.getElementById('brNextIn');
        if (el) el.textContent = n;
        if (n <= 0) clearInterval(iv);
      }, 1000);
    });
    socket.on('nextMatch', () => location.reload());

    /* =============== teclado / chat =============== */
    const chatInput = UI.chatInput;
    function openChat() {
      /* quem abre o chat PARA de comandar o boneco: solta teclas, mouse e os
         dedos do toque (C10 — o boneco andava 1,275 m em 0,5 s, atirando e
         agachado, enquanto o jogador digitava) */
      if (G.soltarEntrada) G.soltarEntrada();
      S.chatOpen = true;
      chatInput.style.display = 'block';
      chatInput.value = '';
      chatInput.focus();
    }
    function closeChat(send) {
      if (send && chatInput.value.trim()) socket.emit('chat', { msg: chatInput.value.trim() });
      S.chatOpen = false;
      chatInput.style.display = 'none';
      chatInput.blur();
    }
    window.addEventListener('keydown', e => { // roda DEPOIS do listener do jogo
      if (S.chatOpen) {
        G.keys[e.code] = false;               // não deixa o jogo andar/atirar digitando
        if (MP.justPressed) MP.justPressed.delete(e.code);
        if (e.code === 'Enter') closeChat(true);
        if (e.code === 'Escape') closeChat(false);
        return;
      }
      if (e.code === 'Enter' && window.__BR_active && MP.state.started) { openChat(); return; }
      if (e.code === 'Space') {
        if (S.phase === 'SHIP') jumpFromShip();
        else if (S.phase === 'FALL' && !S.chuteOpen) { S.chuteOpen = true; window.__FP_pose = 'chute'; UI.hint('🪂 paraquedas aberto', 1800); }
        else if (G.Morte.naTela || recapShown && MP.player.dead) window.__BR_assistir();
        else if (S.phase === 'SPECT') { spectIdx++; spectDe = null; updateSpectBar(); }   // mesmo sendo o único, volta à frente
      }
      // dirigindo ou voando a tecla é de SAIR (js/interact.js): um aperto, uma coisa
      if (e.code === 'KeyE' && S.phase === 'PLAY' && !MP.player.dead && !MP.state.paused && aPe()) tryOpenCrate();
    });

    /* posse de veículo arbitrada no servidor (mata a corrida do "mesmo carro") */
    let myCarClaim = -1;
    /* carro SOLTO (laudo d381d29, NC-2): o carro segue rolando depois que eu
       saio, e só o MEU cliente o simula. Até ele parar eu continuo dono da
       física dele e mando a pose (o servidor confere e repassa aos outros) —
       senão o servidor e os outros o deixavam onde eu saí, a até 53 m de onde
       ele parou, e quem chegava nele ouvia "Veículo ocupado!". */
    let carroSolto = null;   // { idx, ate, paradoDesde }
    function claimCar(idx) {
      myCarClaim = idx;
      socket.timeout(2500).emit('enterCar', { idx }, (err, res) => {
        if (!err && res && res.ok || myCarClaim !== idx) return;   // já saí dele, ou estou em outro: o `leaveCar` foi
        /* sem resposta a tempo, o servidor pode já ter me dado o carro: sem devolver, ele ficava com dono e sem ninguém dentro */
        if (err) socket.emit('leaveCar', { idx });
        if (G.state.driving) {
          G.tryToggleCar(true);
          MP.centerMsg(err ? 'Sem resposta do servidor' : res && res.ocupado ? 'Veículo ocupado!' : 'Não deu para entrar daqui', 1500, { canal: 'botao' });
        }
        myCarClaim = -1;
      });
    }
    socket.on('carTaken', d => { // outro levou o carro que estou tentando usar
      if (carroSolto && carroSolto.idx === d.idx) carroSolto = null;   // a física passou a ser dele
      if (d.id !== INIT.id && G.state.driving && myCarClaim === d.idx) {
        G.tryToggleCar(true);
        MP.centerMsg('Veículo ocupado!', 1500, { canal: 'botao' });
        myCarClaim = -1;
      }
    });

    /* =============== envio do meu estado (20x/s) ===============
       Era 10/s. Os outros me desenham no passado por um intervalo de envio +
       o tremor da rede (js/interp-rede.js): a 20/s são ~50 ms a menos de
       atraso na tela deles. O servidor conta o anti-teleporte e o teto de
       `state` pelo RELÓGIO, não por pacote — o ritmo não muda regra nenhuma. */
    const ENVIO_MS = 50;
    function mandarEstado() {
      /* no menu o veículo fica onde está (a física não anda na pausa), e o servidor tem de saber disso: calado, ele
         o deixaria rolar ou descer (js/veiculo-vida.js SEM_REDE) e a volta do menu puxava 21 m */
      if (!window.__BR_active || !MP.state.started || (MP.state.paused && !G.state.driving && !G.state.flying)) return;
      if (S.phase === 'SPECT' || S.phase === 'ENDED' || MP.player.dead) return;
      let p = MP.player.pos, rotY, car = -1, heli = false, soltoDoTique = null;
      if (G.state.driving) { // dentro de carro: manda a pose do VEÍCULO, não a do boneco
        car = G.Car.vehicles.findIndex(v => v.group === G.Car.group);
        p = G.Car.group.position;
        _eul.setFromQuaternion(G.Car.group.quaternion);
        rotY = _eul.y;
      } else if (G.state.flying) { // no helicóptero: idem (antes o boneco ficava no chão)
        heli = true;
        p = G.Heli.group.position;
        rotY = G.Heli.group.rotation.y;
      } else {
        /* yaw de MUNDO. Este valor vai PRO SERVIDOR: lido do quaternion local
           da câmera, em XR o avatar aparecia virado pro lado errado pros
           outros jogadores. */
        rotY = G.yawDaVista();
      }
      // transições de posse (só em partida; no solo o servidor recusaria)
      let tomar = -1, largar = -1;
      if (S.phase === 'PLAY') {
        if (car >= 0 && myCarClaim !== car) tomar = car;
        else if (car < 0 && myCarClaim >= 0) {
          largar = myCarClaim;
          carroSolto = { idx: myCarClaim, ate: performance.now() + 10000, paradoDesde: 0 };
          myCarClaim = -1;
        }
        const solto = carroSolto && G.Car.vehicles[carroSolto.idx];
        if (carroSolto && (!solto || solto.destruido || car === carroSolto.idx || performance.now() > carroSolto.ate)) carroSolto = null;
        else if (carroSolto) {
          const b = solto.chassisBody;
          _eulSolto.setFromQuaternion(solto.group.quaternion);
          /* vai DENTRO do `state` (abaixo): um `carSolto` à parte, normal, no
             mesmo tique ocupava o transporte e o socket.io descartava o
             `state` volátil — o ex-motorista sumia para todos enquanto o
             carro rolava (laudo afb1ae8, §4.1) */
          soltoDoTique = { idx: carroSolto.idx, pos: [b.position.x, b.position.y, b.position.z], rotY: _eulSolto.y };
          // parado meio segundo (relógio, não tiques): acabou (a física dos outros assenta dali)
          if (b.velocity.length() >= 0.3) carroSolto.paradoDesde = 0;
          else if (!carroSolto.paradoDesde) carroSolto.paradoDesde = performance.now();
          else if (performance.now() - carroSolto.paradoDesde >= 500) carroSolto = null;
        }
      }
      const st = {
        pos: [p.x, p.y, p.z], rotY, car, heli,
        // meu relógio: os outros me desenham pelo espaçamento de envio (js/interp-rede.js)
        t: Math.round(performance.now()),
        ship: S.phase === 'SHIP', fall: S.phase === 'FALL', chute: S.phase === 'FALL' && S.chuteOpen,
        heldWeapon: localWeaponCode(),
        /* agachado: o `crouchT` do game.js (0..1), só a pé no chão. O servidor
           confere de novo (e derruba para em pé quem anda rápido demais) */
        crouch: S.phase === 'PLAY' && car < 0 && !heli ? Math.round(MP.player.crouchT * 100) / 100 : 0,
      };
      /* a saída vai DENTRO deste `state`, antes do `solto` dele: o servidor
         abre a janela do carro solto e já aceita a pose deste tique (o
         `leaveCar` abaixo segue, para o caso de este volátil cair) */
      if (largar >= 0) st.largar = largar;
      if (soltoDoTique) st.solto = soltoDoTique;
      if (car >= 0 && G.Buzina.tocando) st.buz = 1;
      // o barro do carro (js/barro.js): só quem dirige o conta, e os outros o viam limpo
      if (car >= 0 && G.Car.atual.barro !== undefined && G.Car.atual.barroCor) { st.barro = Math.round(G.Car.atual.barro * 100); st.barroCor = G.Car.atual.barroCor.getHex(); }
      // na nave o servidor valida e reconstrói TUDO pela posição local
      if (S.phase === 'SHIP' && shipLocalPos)
        st.shipLocal = [shipLocalPos.x, shipLocalPos.y, shipLocalPos.z];
      // memória da posição que o SERVIDOR passa a ter de mim: o portão de
      // predição precisa medir alcance com o mesmo número que ele
      sentPos[0] = p.x; sentPos[1] = p.y; sentPos[2] = p.z;
      sentEver = true;
      socket.volatile.emit('state', st);
      /* a posse vai DEPOIS do `state`: emitida antes, ocupava o transporte e
         o socket.io descartava o `state` volátil do mesmo tique — 100 ms
         sumido a cada entrada e saída (laudo a9a4ffd, §4.6). Normal, ela não
         se perde: sai no próximo flush */
      if (tomar >= 0) claimCar(tomar);
      if (largar >= 0) socket.emit('leaveCar', { idx: largar });
    }
    setInterval(mandarEstado, ENVIO_MS);
    const _eul = new THREE.Euler(0, 0, 0, 'YXZ'), _eulSolto = new THREE.Euler(0, 0, 0, 'YXZ');
    /* o carro solto de OUTRO: segue a pose que o servidor repassou, como o
       carro de quem dirige (abaixo), até os pacotes pararem */
    function aplicarRola(d) {
      if (d && d.teu) { G.Veiculos.reencaixar(d); return; }   // de volta da queda: onde o servidor deixou o MEU veículo
      const v = d && Number.isInteger(d.idx) ? G.Car.vehicles[d.idx] : null;
      if (!v || v.destruido || !Array.isArray(d.pos)) return;
      const [x, y, z] = d.pos;
      if (![x, y, z, d.rotY].every(Number.isFinite)) return;
      v.soltoRede = { x, y, z, yaw: d.rotY, ate: performance.now() + 600 };
    }
    socket.on('carRola', aplicarRola);   // o evento à parte (o servidor manda no playerUpdate)

    /* watchdog de aba oculta: o loop de frames congela quando o navegador some
       da tela — sem isto o jogador ficava eterno "na nave"/no ar, imortal fora
       da zona, e a partida nunca terminava. Aqui, em setInterval (roda mesmo
       em segundo plano): pulo automático, queda grosseira até o chão e o dano
       do gás continuam acontecendo. */
    /* DIAGNÓSTICO NO LOG DO SERVIDOR (server.js, `diag`). Em 2026-10-17 a aba
       de um jogador travou/fechou 82 s depois do começo da partida e não havia
       como saber de quê: este resumo sai a cada 20 s e logo depois de um
       quadro > 1 s — o que chega antes de uma queda conta a história dela. */
    const Diag = { desde: performance.now(), n: 0, pior: 0, q100: 0, q500: 0, ctxLost: 0, oculta: 0, err: '', ultimo: 0, hitOk: 0, hitTampado: 0 };
    let maquinaDiag = null;
    function maquina() {
      if (!maquinaDiag) {
        maquinaDiag = { cores: navigator.hardwareConcurrency || 0, mem: navigator.deviceMemory || 0, gpu: '' };
        /* o nome da placa é lido UMA vez, no boot (js/gputier.js): perguntar de novo ao driver espera a fila da placa
           inteira, e a 1ª gravação da caixa-preta caía nos primeiros quadros do jogo (17 a 80 ms no PC) */
        const doBoot = G.gpuTier && G.gpuTier.gpu;
        if (doBoot) maquinaDiag.gpu = String(doBoot);
        else try {
          const gl = MP.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
          maquinaDiag.gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
        } catch (e) { /* sem GL: segue sem GPU */ }
      }
      return maquinaDiag;
    }
    const heapMB = () => (performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null);
    /* shaders compilados (sobe = recompilação, que trava o quadro) e o que
       ocupa a GPU (sobe sem parar = vazamento) */
    function gpuDoQuadro() {
      const info = MP.renderer.info;
      return { prog: info.programs ? info.programs.length : 0, tex: info.memory.textures, geo: info.memory.geometries };
    }
    function diagQuadro(ms) {
      Diag.n++;
      if (ms > Diag.pior) Diag.pior = ms;
      if (ms > 100) Diag.q100++;
      if (ms > 500) Diag.q500++;
      if (ms > 1000) enviarDiag();
    }
    function enviarDiag() {
      const agora = performance.now();
      if (!socket.connected || agora - Diag.ultimo < 5000) return; // o servidor aceita um a cada 4 s
      const seg = Math.max(0.001, (agora - Diag.desde) / 1000);
      socket.emit('diag', {
        fps: Diag.n / seg, pior: Diag.pior, q100: Diag.q100, q500: Diag.q500,
        heap: heapMB(),
        rtt: window.__MP_ping, ctxLost: Diag.ctxLost, oculta: Diag.oculta, err: Diag.err,
        hitOk: Diag.hitOk, hitTampado: Diag.hitTampado,
        ...gpuDoQuadro(), ...maquina(),
      });
      Object.assign(Diag, { desde: agora, n: 0, pior: 0, q100: 0, q500: 0, oculta: 0, err: '', ultimo: agora, hitOk: 0, hitTampado: 0 });
    }
    setInterval(enviarDiag, 20000);
    document.addEventListener('visibilitychange', () => { Diag.trocouVisib = true; if (document.hidden) Diag.oculta++; });
    MP.renderer.domElement.addEventListener('webglcontextlost', () => { Diag.ctxLost++; enviarDiag(); });
    window.addEventListener('error', e => {
      Diag.err = `${e.message || e.type} @${String(e.filename || '').split('/').pop()}:${e.lineno || 0}`;
    });

    /* CAIXA-PRETA (server.js, `caixaPreta`). A aba que MORRE — crash do
       Chrome ("Aw, Snap"), falta de memória, pane de GPU — não se despede:
       nenhum evento, nenhum pacote; o servidor só vê o socket cair. Então o
       resumo vai para o PRÓPRIO navegador a cada 2 s (e na hora em que a aba
       sai de vista) e é apagado no `pagehide`, que toda saída de verdade
       dispara (fechar, recarregar, navegar). Se sobrou, a aba anterior
       morreu: é lido AQUI, antes da 1ª gravação desta, e contado ao
       servidor quando o hello for respondido (`__BR_aoHello`). Oculta no
       último registro = o sistema matou a aba em segundo plano (celular).
       Duas abas do jogo abertas dividem a chave — a que fecha apaga o
       registro da outra até a próxima gravação (2 s); raro e inofensivo. */
    const CAIXA = 'br_caixaPreta';
    const armazem = (() => { try { return window.localStorage; } catch (e) { return null; } })();
    let caixaAnterior = null, caixaLigada = true;
    try {
      caixaAnterior = armazem && JSON.parse(armazem.getItem(CAIXA));
      if (armazem) armazem.removeItem(CAIXA);
    } catch (e) { caixaAnterior = null; }
    function gravarCaixa() {
      if (!armazem || !caixaLigada) return;
      const t = S.matchT();
      try {
        armazem.setItem(CAIXA, JSON.stringify({
          ts: Date.now(), partida: S.matchNum || 0, t: Number.isFinite(t) && t > 0 ? Math.round(t * 10) / 10 : 0,
          fase: S.phase, oculta: document.hidden, heap: heapMB(), pior: Diag.pior, q500: Diag.q500,
          ctxLost: Diag.ctxLost, ...gpuDoQuadro(), gpu: maquina().gpu,
        }));
      } catch (e) { /* cota cheia ou armazém bloqueado: segue sem caixa-preta */ }
    }
    function contarCaixaPreta() {
      const r = caixaAnterior;
      caixaAnterior = null;
      if (r && typeof r === 'object') socket.emit('caixaPreta', { ...r, idade: (Date.now() - (+r.ts || Date.now())) / 1000 });
    }
    setInterval(gravarCaixa, 2000);
    document.addEventListener('visibilitychange', gravarCaixa);
    window.addEventListener('pagehide', () => {
      caixaLigada = false;
      try { if (armazem) armazem.removeItem(CAIXA); } catch (e) { /* idem */ }
    });
    // voltou do bfcache (botão voltar): a aba segue viva, a caixa volta a gravar
    window.addEventListener('pageshow', e => { if (e.persisted) { caixaLigada = true; gravarCaixa(); } });

    let lastRaf = performance.now();
    setInterval(() => {
      if (S.phase === 'SHIP' && S.plan && S.matchT() >= S.plan.ship.flyTime) jumpFromShip();
      const starved = performance.now() - lastRaf > 1500; // rAF morto = aba oculta
      if (!starved || !window.__BR_active) return;
      if (S.phase === 'FALL') fallStep(0.5);              // cai em passos de 0.5s
      if (S.plan && S.phase === 'PLAY' && !MP.player.dead) {
        updateZone();
        const P = MP.player.pos;
        if (Math.hypot(P.x - zc.x, P.z - zc.z) > zc.r) MP.playerDamage(zc.dps * 0.5, null);
      }
    }, 500);

    /* =============== loop principal do BR =============== */
    let lastT = performance.now(), hudAcc = 0, dmgAcc = 0, promptAcc = 0, crateCullAcc = 0, convidava = false;
    function brTick() {
      const nowMs = performance.now();
      const bruto = (nowMs - lastT) / 1000;
      const dt = Math.min(bruto, 0.1);
      /* A QUEDA ANDA NO RELÓGIO, NÃO NO QUADRO. O cap de 0,1 s existe pra um
         engasgo não teleportar a simulação, e está certo pro resto do laço.
         A descida de paraquedas, porém, é cinemática pura (integração + um
         teste de chão no fim) e precisa durar o mesmo tanto que dura no relógio
         do SERVIDOR — que é quem abre o gás e arma o backstop da zona. Com o
         cap, uma máquina a ~1,5 fps estica os ~17 s de descida para quase 2
         minutos (medido: 112 s numa partida de QA) e o jogador é eliminado NO
         AR, com `voando=true` no log do servidor. O watchdog de 500 ms não
         cobre isso: ele só age com o rAF MORTO (aba oculta, >1,5 s sem quadro),
         não com o rAF vivo e lento. Teto de 0,5 s porque acima disso o watchdog
         assume. */
      const dtQueda = Math.min(bruto, 0.5);
      // aba oculta para o rAF: o quadro da volta não é engasgo do jogo
      if (Diag.trocouVisib) Diag.trocouVisib = false;
      else diagQuadro(bruto * 1000);
      lastT = nowMs;
      lastRaf = nowMs; // sinal de "aba visível" pro watchdog de segundo plano
      /* SEM REDE NO VEÍCULO (js/veiculo-vida.js SEM_REDE): com o meu `state` parado (rede caída, o que ficou no
         caminho) o servidor deixa o carro rolar até parar e o helicóptero descer, e os outros
         veem isso. A minha tela faz o mesmo em vez de seguir dirigindo para onde ninguém me viu */
      const mudo = S.phase === 'PLAY' && S.calado();
      G.Car.atual.semRede = mudo && G.state.driving;
      G.Heli.semRede = mudo && G.state.flying;
      /* QUEM É O DONO DE `player.pos` NESTE FRAME — a bandeira que o game.js
         lê para NÃO drenar o passo físico do rig de VR aqui.

         `spectStep()` reescreve `MP.player.pos` INTEIRO todo frame (alvo
         assistido + órbita). O dreno do game.js é guardado por
         `!state.driving && !state.flying`, e o espectador não é nenhum dos
         dois — `enterSpectator()` até devolve `player.dead = false`. Então o
         passo saía do acumulado do rig, entrava em `player.pos` e era apagado
         pela linha abaixo, sem chegar à vista: medido em sessão imersiva,
         0,9600 m de caminhada física → 0,0200 m de vista (2,08 %). É A6 puro,
         e é a MESMA família que a rodada 18 mediu em dirigindo/voando ("ligar
         o dreno num estado cujo dono reescreve `player.pos` depois faz a
         cabeça ser arrastada").

         COM O DRENO DESLIGADO o acumulado do rig fica de pé, e é ELE que a
         cabeça soma sobre o corpo comandado (`place()` em js/xr/xrrig.js põe a
         cabeça em `(x,z) + passo + fora`). O jogador anda pelo quarto e a vista
         anda com ele 1:1, enquanto a órbita continua seguindo o alvo — que é o
         outro lado, e sem ele "congelar player.pos" pareceria conserto.

         É UMA BANDEIRA DE NÍVEL, escrita todo frame a partir da FASE, e não um
         evento de transição: o `brTick` roda no rAF da janela e o tick do jogo
         no do XR — são filas diferentes, e um frame de atraso numa borda é
         inofensivo, enquanto uma transição perdida deixaria o dreno desligado
         para sempre. `S.phase` é lida, nunca escrita, por este trecho.

         E ELA FICA ACIMA DO `return` DE `__BR_active`, com o termo dentro da
         conta: escrita depois, uma partida que terminasse com a fase em SPECT
         deixaria a bandeira ligada PARA SEMPRE — e o jogador voltaria ao solo
         sem dreno, com o colisor parado debaixo de uma cabeça que anda. Hoje
         nada zera `__BR_active` neste cliente, e é exatamente por isso: uma
         bandeira que depende de ninguém nunca mexer numa linha vizinha é falha
         silenciosa por construção. */
      window.__BR_espectador = !!window.__BR_active && S.phase === 'SPECT';
      if (!window.__BR_active) return;

      /* morte decretada pelo servidor: aplica assim que o jogo deixar */
      if (forceDeath && !MP.player.dead) {
        MP.player.invulnUntil = 0;
        window.__BR_freeze = false;
        MP.playerDamage(99999, null, { type: myDeathInfo && myDeathInfo.cause || 'environment' });
        if (MP.player.dead) forceDeath = false;
      }

      /* na nave/queda ninguém pode ser abatido (invulnerabilidade rolante) */
      if ((S.phase === 'SHIP' || S.phase === 'FALL') && !MP.player.dead && !forceDeath)
        MP.player.invulnUntil = MP.state.gameTime + 1;

      /* nave: pose PRIMEIRO — os avatares remotos na cabine convertem a
         posição local com a pose deste frame (ninguém fica pra trás quando
         a nave anda). Caminhada em coordenadas LOCAIS; __BR_freeze mantém
         o playerUpdate global (gravidade/terreno) fora. */
      if (ship && S.plan) {
        const tm = S.matchT();
        ShipProto.poseAt(S.plan.ship, tm, _shipPose);
        ship.g.position.set(_shipPose.x, _shipPose.y, _shipPose.z);
        ship.g.rotation.y = _shipPose.yaw;
        ship.g.visible = _shipPose.k < 1.15;
        ship.ring.rotation.z += dt * 0.8;
        if (S.phase === 'SHIP') {
          if (!shipLocalPos) entrarNaCabine();
          // testes determinísticos pilotam via __BR_debug.shipDebug.step()
          if (!window.__BR_shipManual) shipWalk(dt, _shipPose);
          shipProject(_shipPose);
          if (tm >= S.plan.ship.flyTime) jumpFromShip(); // fim da rota: todo mundo pula
          UI.hint(`🛸 NA NAVE — ${PULO()} pra pular · auto em ${Math.max(0, S.plan.ship.flyTime - tm).toFixed(0)}s`);
        }
      }

      /* avatares: interpolação + animação de corrida + paraquedas + morte */
      const k = 1 - Math.exp(-12 * dt);
      window.__BR_takenCars.clear(); // carros ocupados por remotos (bloqueia tecla E neles)
      window.__BR_heliTaken = false;
      for (const rp of remotes.values()) {
        if (rp.alive && rp.car >= 0) window.__BR_takenCars.add(rp.car);
        if (rp.alive && rp.heli) window.__BR_heliTaken = true;
        if (rp.deadT > 0 && rp.deadT < 1.2) { // tombando
          rp.deadT += dt;
          rp.group.rotation.x = Math.min(rp.deadT * 2, Math.PI / 2);
          if (rp.deadT >= 1.2) rp.group.visible = false;
          continue;
        }
        // visível também na nave (todo mundo viaja na cabine); some dentro de carro/heli
        rp.group.visible = rp.alive && rp.car < 0 && !rp.heli;
        let porInterp = false;
        if (rp.ship && rp.shipLocalCur && ship && S.plan) {
          // na cabine: interpola em coordenadas LOCAIS e converte com a pose
          // ATUAL — sem rastro na translação da nave; pés no piso
          const px = rp.shipLocalCur.x, pz = rp.shipLocalCur.z;
          rp.shipLocalCur.lerp(rp.shipLocalTgt, k);
          _swArr[0] = rp.shipLocalCur.x; _swArr[1] = SHIP_DIMS.floorY; _swArr[2] = rp.shipLocalCur.z;
          ShipProto.localToWorld(_shipPose, _swArr, _swArr);
          rp.group.position.set(_swArr[0], _swArr[1], _swArr[2]);
          // pernas animam pela caminhada LOCAL (não pelos ~40 m/s da nave)
          rp.speed = Math.hypot(rp.shipLocalCur.x - px, rp.shipLocalCur.z - pz) / Math.max(dt, 0.001);
        } else if (MP.InterpRede.amostrar(rp.interp, nowMs, _interp)) {
          /* entre os dois pacotes que cercam (agora − atraso): velocidade
             desenhada = a de quem anda. O lerp atrás do ÚLTIMO pacote
             acelerava e freava a cada um (10 Hz) — MQ-6 */
          rp.group.position.set(_interp.x, _interp.y, _interp.z);
          rp.speed = rp.lastPos.distanceTo(rp.group.position) / Math.max(dt, 0.001);
          porInterp = true;
        } else {
          rp.group.position.lerp(rp.targetPos, k);
          rp.speed = rp.lastPos.distanceTo(rp.group.position) / Math.max(dt, 0.001);
        }
        if (porInterp) rp.yaw = _interp.yaw;
        else {
          let dy = rp.targetYaw - rp.yaw;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          rp.yaw += dy * k;
        }
        rp.group.rotation.y = rp.yaw;
        const pos = rp.group.position;
        MP.somDosPassos(rp, Math.hypot(pos.x - rp.lastPos.x, pos.z - rp.lastPos.z), dt);
        rp.lastPos.copy(pos);
        rp.walkPh += dt * Math.min(rp.speed, 9) * 1.6;
        const sw = Math.sin(rp.walkPh) * Math.min(rp.speed / 5, 1) * 0.7;
        // postura: anda suave até a do servidor (o mesmo `k` da posição)
        rp.crouch += (rp.crouchTgt - rp.crouch) * k;
        if (Math.abs(rp.crouchTgt - rp.crouch) < 1e-3) rp.crouch = rp.crouchTgt;
        poseAgachado(rp.body, rp.crouch, sw);
        /* o nome flutuante desce com a cabeça e APAGA com o agachar: a 1,77 m
           ele ficaria acima da grama e entregaria quem se escondeu nela (os BRs
           de referência nem mostram nome de inimigo) */
        rp.nome.position.y = 2.35 - AGACHA.QUEDA * rp.crouch;
        rp.nome.material.opacity = 1 - rp.crouch;
        rp.nome.visible = rp.crouch < 0.98;
        rp.body.armL.rotation.x = -sw * 0.8;
        rp.body.armR.rotation.x = sw * 0.8;
        rp.body.chute.visible = rp.chute;
        rp.fireT = Math.max(0, rp.fireT - dt);
        if (rp.heldWeapon === 'FACA' && rp.fireT > 0) {
          const strike = 1 - rp.fireT / 0.16;
          rp.body.armR.rotation.x = -0.9 - Math.sin(strike * Math.PI) * 0.9;
        }
        // guarda/saca com transição de escala (alvo 0/1) em vez de pop
        rp.wpnScale = stepHolster(rp.wpnScale,
          rp.heldWeapon !== 'FACA' && !rp.ship && !rp.fall ? 1 : 0, dt);
        rp.body.weapon.scale.setScalar(Math.max(rp.wpnScale, 0.02));
        rp.body.weapon.visible = rp.wpnScale > 0.02;
        rp.body.muzzle.visible = rp.heldWeapon !== 'FACA' && rp.fireT > 0;
        if (rp.hitT > 0) {
          rp.hitT -= dt;
          const gi = Math.max(0, rp.hitT * 3);
          for (const m of rp.body.mats) { m.emissive.setHex(0xff2222); m.emissiveIntensity = gi; }
          // visor pisca vermelho por cima do glow base e RESTAURA ao fim (senão perderia o brilho pra sempre)
          if (rp.hitT > 0) { rp.body.mVisor.emissive.setHex(0xff2222); rp.body.mVisor.emissiveIntensity = 0.7 + gi; }
          else { rp.body.mVisor.emissive.copy(rp.body.cVisor); rp.body.mVisor.emissiveIntensity = 0.7; }
        }
        // dirigindo: o carro correspondente segue o jogador remoto (antes ficava
        // um boneco flutuando e o carro parado no estacionamento)
        if (rp.car >= 0) {
          const v = G.Car.vehicles[rp.car];
          if (v && !v.destruido && !(G.state.driving && v.group === G.Car.group)) {
            v.soltoRede = null;   // tem motorista de novo: vale a pose dele
            const gp = rp.group.position;
            /* Dica VISUAL de giro/esterço das rodas (nunca autoridade — só
               alimenta a animação em js/car.js).

               MEDE-SE A POSE DE REDE, NÃO A INTERPOLADA. `group.position`
               persegue `targetPos` por lerp, e essa perseguição é translação
               pura no sentido do ALVO, não do nariz do carro: quando abria um
               buraco de rede (perda de pacote, re-ancoragem do anti-cheat,
               entrar num carro longe de onde o avatar estava) a dica saía como
               velocidade REVERSA no teto do clamp e as rodas do carro do outro
               giravam de ré a toda durante toda a recuperação.

               Não adianta gatear pelo tamanho do buraco: em regime permanente
               o lerp fica atrasado exatamente `velocidade/12`, então buraco e
               velocidade são a MESMA grandeza escalada — o portão recusaria
               direção legítima rápida junto. O que separa "dirigindo" de
               "convergindo" é a fonte: `targetPos` é a pose que o servidor
               validou; enquanto ela não muda, não houve deslocamento nenhum,
               só o avatar alcançando. Como bônus a conta deixa de depender do
               dt do quadro (10 Hz de estado, dezenas de quadros por pose). */
            if (rp.carHintIdx !== rp.car || !rp.carHintPos) {
              rp.carHintIdx = rp.car;
              rp.carHintPos = rp.carHintPos || new THREE.Vector3();
              rp.carHintPos.copy(rp.targetPos);
              rp.carHintYaw = rp.targetYaw;
              rp.carHintT = 0;
            } else {
              rp.carHintT = (rp.carHintT || 0) + dt;
              const dx = rp.targetPos.x - rp.carHintPos.x, dz = rp.targetPos.z - rp.carHintPos.z;
              const andou = Math.hypot(dx, dz);
              if (andou > 1e-4) { // chegou pose de rede nova
                const dtc = Math.min(Math.max(rp.carHintT, 1 / 240), 0.5);
                if (andou < 8 && Number.isFinite(dx) && Number.isFinite(dz)) {
                  const fwdX = Math.cos(rp.targetYaw), fwdZ = -Math.sin(rp.targetYaw);
                  const vMax = (v.cfg.maxKmh || 100) / 3.6 * 1.3;
                  const vLong = Math.max(-vMax, Math.min(vMax, (dx * fwdX + dz * fwdZ) / dtc));
                  let dyaw = rp.targetYaw - rp.carHintYaw;
                  dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
                  const wheelBase = v.cfg.wheelsVis[0][0] - v.cfg.wheelsVis[2][0];
                  const steerRaw = Math.atan2((dyaw / dtc) * wheelBase, Math.max(Math.abs(vLong), 2) * (vLong < 0 ? -1 : 1));
                  const steer = Math.max(-v.cfg.steer, Math.min(v.cfg.steer, steerRaw));
                  v.remoteHint = v.remoteHint || { speed: 0, steer: 0, ttl: 0 };
                  v.remoteHint.speed = vLong;
                  v.remoteHint.steer = steer;
                  v.remoteHint.ttl = 0.35;
                } else if (v.remoteHint) v.remoteHint.ttl = 0; // salto impossível: sem giro fantasma
                rp.carHintPos.copy(rp.targetPos);
                rp.carHintYaw = rp.targetYaw;
                rp.carHintT = 0;
              }
            }
            if (rp.alive) MP.SFX.motorRemoto(rp.id, gp, v.cfg.engine, v.remoteHint?.ttl > 0 ? v.remoteHint.speed : 0);
            if (rp.alive && rp.buzAte > performance.now()) MP.SFX.buzinaRemota(rp.id, gp, v.cfg.engine);
            G.Car.wake(v); // callback de suspensão + AABB antes da pose direta
            v.chassisBody.position.set(gp.x, gp.y, gp.z);
            v.chassisBody.velocity.set(0, 0, 0);
            v.chassisBody.angularVelocity.set(0, 0, 0);
            v.chassisBody.quaternion.setFromAxisAngle(_yAxis, rp.yaw);
          }
        } else if (rp.carHintIdx >= 0) { // saiu do carro: reinicia o estado visual
          const prev = G.Car.vehicles[rp.carHintIdx];
          if (prev && prev.remoteHint) prev.remoteHint.ttl = 0;
          rp.carHintIdx = -1;
          rp.carHintPos = null;
        }
        // voando: o helicóptero (único no mapa) segue o piloto remoto
        if (rp.heli && !G.state.flying && !G.Heli.destruido) {
          const hm = rp.heliMotion;
          if (nowMs - hm.at > 500) { hm.speed = 0; hm.turn = 0; }
          G.Heli.setRemotePose(rp.group.position, rp.yaw, dt, hm);
          if (rp.alive) MP.SFX.motorRemoto(rp.id, rp.group.position, 'heli', hm.speed);
        }
      }
      // carro solto de outro (carRola): persegue a pose repassada e assenta
      for (const v of G.Car.vehicles) {
        const a = v.soltoRede;
        if (!a) continue;
        if (performance.now() > a.ate || v.destruido || (G.state.driving && v.group === G.Car.group)) { v.soltoRede = null; continue; }
        const b = v.chassisBody.position, k = 1 - Math.exp(-12 * dt);
        G.Car.wake(v);
        b.set(b.x + (a.x - b.x) * k, b.y + (a.y - b.y) * k, b.z + (a.z - b.z) * k);
        v.chassisBody.velocity.set(0, 0, 0);
        v.chassisBody.angularVelocity.set(0, 0, 0);
        v.chassisBody.quaternion.setFromAxisAngle(_yAxis, a.yaw);
      }

      /* corpo a corpo: não dá pra atravessar outro jogador vivo */
      if (S.phase === 'PLAY' && !MP.player.dead && !window.__BR_freeze) {
        const P = MP.player.pos;
        for (const rp of remotes.values()) {
          if (!rp.alive || rp.car >= 0) continue;
          const g = rp.group.position;
          if (Math.abs(P.y - g.y) > 2.2) continue;
          const dx = P.x - g.x, dz = P.z - g.z;
          const d = Math.hypot(dx, dz), min = 0.8;
          if (d < min && d > 1e-4) { P.x = g.x + dx / d * min; P.z = g.z + dz / d * min; }
        }
      }

      stepBullets(dt);
      skySync(dt);

      if (S.phase === 'FALL') fallStep(dtQueda); // relógio, não quadro (ver brTick)
      if (S.phase === 'SPECT') {
        spectStep();
        MP.weaponRoot.visible = false;
      }

      /* zona */
      if (S.plan && S.plan.gas !== 'off' &&
          (S.phase === 'PLAY' || S.phase === 'FALL' || S.phase === 'SHIP' || S.phase === 'SPECT')) {
        updateZone();
        if (zoneWall) {
          zoneWall.position.x = zc.x; zoneWall.position.z = zc.z;
          zoneWall.scale.set(zc.r, 1, zc.r);
          zoneWall.material.color.setHex(zc.shrinking ? 0xff7043 : 0x37e0ff);
          zoneWall.material.opacity = zc.shrinking ? 0.2 : 0.13;
        }
        dmgAcc += dt;
        if (dmgAcc > 0.5) {
          dmgAcc = 0;
          const P = MP.player.pos;
          const dz = Math.hypot(P.x - zc.x, P.z - zc.z);
          // gás mata onde o gás está: fora do círculo (clássica) / dentro (inversa)
          const dentroDoGas = S.plan.gas === 'inversa' ? dz < zc.r : dz > zc.r;
          const fora = S.phase === 'PLAY' && !MP.player.dead && dentroDoGas && !MP.state.cinematic;
          UI.gasTint.style.opacity = fora ? '1' : '0'; // tela avermelha DENTRO do gás
          if (fora)
            MP.playerDamage(zc.dps * 0.5, null, { type: 'gas' });
        }
      } else if (S.plan && S.plan.gas === 'off') {
        zc.label = '☮ sem gás nesta partida';
        if (UI.gasTint.style.opacity !== '0') UI.gasTint.style.opacity = '0';
      }

      if (!golemManual) bossStep(dt);

      /* drops girando + coleta por proximidade */
      for (const [id, dr] of drops) {
        dr.box.rotation.y += dt * 2;
        if (S.phase === 'PLAY' && !MP.player.dead &&
            !dr.pedido && dr.g.position.distanceToSquared(MP.player.pos) < 2.2 * 2.2) pedirDrop(id, dr, 2);
      }

      /* C8 (docs/mobile/criterio-aaa.md): o botão USAR do toque aparece com um
         baú ao alcance — a cada quadro, porque a dica logo abaixo tem folga
         de 0,15 s e o botão não pode esperar por ela. Lido pelo game.js
         (`disponivel` do createTouchControls). */
      const jogando = S.phase === 'PLAY' && !MP.player.dead && aPe(), bau = jogando ? nearestCrate() : null, pediu = jogando && performance.now() - pediuEm < 600;
      window.__BR_bauPerto = !!bau || pediu;
      window.__BR_bauPedido = pediu || (!!bau && pedidos.has(bau.key));   // o botão e a dica saem no toque, sem esperar a resposta
      const convida = window.__BR_bauPerto && !window.__BR_bauPedido;
      /* prompt de baú + HUD (com folga, não a cada frame) */
      promptAcc += dt;
      if (promptAcc > 0.15 || (convidava && !convida)) {
        promptAcc = 0;
        // o `else` vale em toda fase: quem morria ao lado do baú assistia com a dica na tela
        if (convida) UI.hint(`<b style="color:#ffd76a">${nomeDoControle('use')}</b> — ABRIR BAÚ`);
        else if (UI.hintBox.innerHTML.includes('ABRIR BAÚ')) UI.hint('');
      }
      convidava = convida;
      Baus.andar(dt);
      /* PERF: baú a mais de 260 m nem entra no pipeline. Cadência de 0,5 s, a mesma
         em que se vê se a cidade caiu. */
      crateCullAcc += dt;
      if (crateCullAcc > 0.5) {
        crateCullAcc = 0;
        Baus.cidade(G.Structures.city.getState() === 'destroyed');
        Baus.ver(MP.player.pos);
      }
      hudAcc += dt;
      if (hudAcc > 0.25) {
        hudAcc = 0;
        UI.pillAlive.innerHTML = `👥 <b>${S.aliveCount}</b> vivos · ☠ <b>${S.myKills}</b>`;
        UI.pillZone.textContent = zc.label || '—';
        UI.pillZone.className = 'pill' + (zc.shrinking ? ' warn' : '');
        // sem gás, o mapa e a pílula dele são caixas vazias (o CSS do celular os esconde)
        document.documentElement.classList.toggle('semgas', !!S.plan && (S.plan.gas === 'off' || !S.plan.zone.length));
        drawZoneMap();
      }
    }
    /* QUEM MARCA O QUADRO. Em VR a cadência é da SESSÃO (72 Hz, com a pose da
       cabeça junto) e a do rAF da janela é outra coisa: o navegador pode
       desacelerá-la ou parar de chamá-la com a sessão imersiva aberta. Nave,
       queda, espectador, gás, balas do BR e os outros jogadores andavam nela:
       no melhor caso tremendo contra a cabeça, no pior parados. Em VR quem
       chama é o tick do jogo (game.js); fora dela nada muda. */
    window.__BR_quadro = brTick;
    (function brLaco() {
      requestAnimationFrame(brLaco);
      if (!(G.XR && G.XR.presenting)) brTick();
    })();

    /* =============== estado inicial (conforme a fase do servidor) =============== */
    function require2() {} // (âncora de organização; nada a fazer)

    for (const p of INIT.players || []) if (p.pos && p.alive) makeRemote(p.id, p.nick, p.colors, p.pos);

    /* hook de depuração/testes (inofensivo em produção) */
    window.__BR_debug = {
      S, zc, crates, remotes, drops, LOBBY, buildBody: buildVoxelBody, Bonecos, // buildBody: preview 3D do lobby
      Baus, cullCrates: () => Baus.ver(MP.player.pos),
      get ship() { return ship; }, get bausMeus() { return bausMeus; },
      /* nave: dimensões/estado local pros testes (window.__BR_shipManual=true
         desliga o passo automático e step(dt) pilota determinístico) */
      shipDebug: {
        proto: ShipProto,
        get dims() { return SHIP_DIMS; },
        get walkRadius() { return ShipProto.walkRadius(); },
        get local() { return shipLocalPos ? [shipLocalPos.x, shipLocalPos.y, shipLocalPos.z] : null; },
        setLocal(x, z) { if (shipLocalPos) shipLocalPos.set(x, SHIP_DIMS.floorY, z); },
        pose() { return { x: _shipPose.x, y: _shipPose.y, z: _shipPose.z, yaw: _shipPose.yaw, k: _shipPose.k }; },
        step(dt) {
          if (S.phase !== 'SHIP' || !ship || !S.plan || !shipLocalPos) return;
          ShipProto.poseAt(S.plan.ship, S.matchT(), _shipPose);
          shipWalk(dt, _shipPose);
          shipProject(_shipPose);
        },
      },
      /* portão de predição de acerto (js/hitfeel-core.js): por que o último
         acerto virou hitmarker — ou por que não virou */
      hitGate: {
        get sentPos() { return sentPos.slice(); },
        get last() { return lastVerdict; },
        stats(now) { return hitGate.stats(now || Date.now()); },
      },
      jump: jumpFromShip, spect: enterSpectator, openCrate: tryOpenCrate,
      get boss() { return boss; }, get bossHp() { return bossHp; },
      get bullets() { return bullets.length; },
      get golemShots() { return golemShots; }, get golemOrbs() { return golemOrbs.length; },
      golemDebug: {
        get manual() { return golemManual; },
        step(dt = 1 / 60) {
          if (!golemManual) golemManualT = S.matchT();
          golemManual = true;
          const safeDt = Math.max(0, Math.min(Number(dt) || 0, 0.1));
          golemManualT += safeDt;
          bossStep(safeDt, golemManualT);
        },
        resume() { golemManual = false; },
      },
    };

    /* a resposta do `hello` do boot (multiplayer-client.js) traz a fase do
       servidor. Se a partida começou enquanto este cliente carregava, o
       `matchStart` chegou antes do ouvinte e sumiu, e o servidor já o pôs de
       espectador (server.js `participa`, MP-1): recarregar cai no caminho de
       quem entra no meio — o init diz PLAYING. Rodada nova (semente outra):
       o `nextMatch` também se perdeu, e o mundo daqui é o velho. */
    window.__BR_aoHello = r => {
      window.__BR_aoHello = null;
      contarCaixaPreta();   // o servidor já sabe quem somos: a aba anterior morreu?
      if (!r) return;
      const rodadaNova = (r.worldSeed >>> 0) !== (INIT.worldSeed >>> 0);
      const antesDaPartida = INIT.phase === 'LOBBY' || INIT.phase === 'COUNTDOWN';
      const perdeuInicio = antesDaPartida && (r.phase === 'PLAYING' || r.phase === 'ENDED')
        && (S.phase === 'LOBBY' || S.phase === 'COUNTDOWN');
      if (rodadaNova || perdeuInicio) (window.__MP_reload || (() => location.reload()))();
    };

    if (INIT.phase === 'PLAYING') {
      beginMatch(true); // entrou no meio: espectador até a próxima
    } else if (INIT.phase === 'ENDED') {
      window.__BR_active = true;
      LOBBY.overlay(`<div class="brTitle">⏳ PARTIDA ACABANDO</div>
        <div style="text-align:center;margin-top:12px;opacity:.8">a próxima começa em instantes...</div>`);
    } else {
      LOBBY.aoAbrir = prepararNave;
      LOBBY.abertura();
    }
  }

  window.__BR_game = { start };
})();
