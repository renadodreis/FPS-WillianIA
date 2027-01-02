//# allFunctionsCalledOnLoad
/* ================== áudio WebAudio (bancos de efeitos + reserva procedural) ==================
   Espacialização: sons com origem no MUNDO passam por um PannerNode tirado de
   um POOL reciclado (js/sfx3d.js manda na política); sons que saem da SUA
   cabeça (sua arma, seus passos, HUD) continuam 2D em volume cheio.
   Toda função aceita uma posição OPCIONAL no fim — sem ela, o som é 2D.

   Grafo:
     [weapons]──comp──┐
     [world]───comp───┤
     [ui]─────────────┼─▶ master (SETTINGS.vol) ─▶ limiter ─▶ destination
     [music]──────────┘
   As vozes espaciais desembocam SEMPRE no barramento world: assim um tiroteio
   de 100 jogadores se auto-comprime sem abafar a sua arma nem o seu dano.
   ============================================================================= */
import { criarAcustica } from './acustica.js';
import { criarAmostras } from './amostras.js';
import { CORNETAS, criarSomCarro } from './somcarro.js';
import * as S3 from './sfx3d.js';
import * as VB from './vozdebicho.js';

export function createSFX(deps) {
  const { SETTINGS, rand } = deps;
  let ctx = null, master = null, noiseBuf = null;
  const BUS = { weapons: null, world: null, ui: null, music: null };
  let dest = null;              // destino corrente de blip()/noise()
  let somCarro = null;
  let heliGain = null, heliLfo = null;
  let amostras, acustica, partida, ambiente, rotor;
  let vento = 0, ventoAlvo = 0, chuva, brisa;
  let ultimoHover = -1, ultimoImpacto = -1, ultimaPassagem = -1;
  let mata, grilos, margem, bolhas, filtroAgua, mergulhou = false, noite = 0;
  let folego, cansaco = 0, fogo = null;
  let disparo = 0, passada = 0;
  // Pequenas variações independentes da sequência seedada do mapa.
  const taxas = [1, 0.968, 1.023, 0.988, 1.039, 0.978, 1.012];
  let indice = 0;
  const variar = () => taxas[indice++ % taxas.length];
  // Mixagem da chuva: ganho-teto MUITO abaixo do antigo 0.13 (mascarava passos/
  // tiros) + low-pass por exposição — dentro de prédio/nave vira chuva "lá fora".
  const RAIN_GAIN_BASE = 0.05;  // externo, intensidade máxima
  const RAIN_GAIN_CAP = 0.07;   // teto duro (não subir sem A/B de mix)
  let musicOn = false, rainGain = null, rainLp = null, rainAmt = 0, rainExposure = 1;

  /* ---------------- espacialização: listener + pool de vozes ---------------- */
  let cam = null, occludedFn = null;
  const voices = [];            // { input, lp, panner, cat, dist, dur, t0, freeAt }
  const occlBudget = S3.makeBudget();
  const camPos = { x: 0, y: 0, z: 0 }, camFwd = { x: 0, y: 0, z: -1 }, camUp = { x: 0, y: 1, z: 0 };
  const lastCam = { px: 1e9, py: 1e9, pz: 1e9, fx: 9, fy: 9, fz: 9 };
  let lastClaim = null;         // QA: retrato da última voz entregue
  // bichos: teto próprio de vozes e variação fora do Math.random semeado
  const portaria = VB.criarPortaria(), varBicho = VB.variador();
  let ultimoBicho = null;       // QA: último som de bicho entregue

  /* O GRAFO SE MONTA ANTES DO GESTO (`preparar`, no menu, em tarefas de até 4 ms) e só é ADOTADO no gesto (`init`). No
     celular o primeiro toque é o JOGAR, e o `init` inteiro caía nele: num processador 4× mais lento, 100 ms (57 só do
     construtor do AudioContext, que não precisa de gesto; o que precisa é o `resume`, e ele continua no gesto). Enquanto não
     é adotado, `ctx` segue nulo e todo som é o no-op de antes: nada toca, nada se agenda num contexto suspenso para sair
     de uma vez no destravar. O ruído é preenchido na ADOÇÃO, como sempre foi: ele tira do Math.random, que depois do
     carregamento é o sorteio semeado, e no menu ele comeria do sorteio em outra hora (8 ms). A ordem dos nós é a de antes. */
  let montagem = null, montado = null;
  function* montar() {
    const c = new (window.AudioContext || window.webkitAudioContext)();
    yield;
    const m = { ctx: c, BUS: {} };
    const makeBus = (gain, threshold, ratio) => {
      const g = c.createGain(); g.gain.value = gain;
      if (!ratio) { g.connect(m.master); return g; }
      const k = c.createDynamicsCompressor();
      k.threshold.value = threshold; k.knee.value = 20; k.ratio.value = ratio;
      k.attack.value = 0.004; k.release.value = 0.16;
      g.connect(k); k.connect(m.partida);
      return g;
    };
    m.master = c.createGain(); m.master.gain.value = SETTINGS.vol;
    m.partida = c.createGain();
    m.filtroAgua = c.createBiquadFilter();
    m.filtroAgua.type = 'lowpass'; m.filtroAgua.Q.value = -3;
    m.filtroAgua.frequency.value = Math.min(20000, c.sampleRate / 2);
    m.partida.connect(m.filtroAgua);
    m.ambiente = c.createGain(); m.ambiente.connect(m.partida);
    // rede de proteção final: nada clipa mesmo com 24 vozes + sua arma juntas
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20;
    lim.attack.value = 0.002; lim.release.value = 0.12;
    // O compressor ainda deixa passar o primeiro transiente de disparos
    // simultâneos. A curva só dobra os picos acima de -2 dBFS.
    const teto = c.createWaveShaper();
    teto.curve = Float32Array.from({ length: 1025 }, (_, i) => {
      const x = i / 512 - 1, pico = Math.abs(x);
      return pico <= 0.8 ? x : Math.sign(x) * (0.8 + 0.16 * Math.tanh((pico - 0.8) / 0.16));
    });
    m.master.connect(lim); lim.connect(teto); teto.connect(c.destination);
    yield;
    // weapons: compressão leve, só cola — sua arma mantém o punch.
    // world: herda o -18/6 que era o compressor global; agora ele só age
    //   sobre a MULTIDÃO (é a multidão que abafa a multidão, não você).
    // ui/music: sem compressão — hitmarker e dano em VOCÊ cortam o caos.
    m.BUS.weapons = makeBus(0.82, -11, 3);
    m.acustica = criarAcustica(c, m.BUS.weapons, m.ambiente, m.filtroAgua, m.master);
    m.BUS.world = makeBus(0.74, -18, 6);
    m.BUS.ui = makeBus(0.78, 0, 0);
    m.BUS.music = makeBus(1.0, 0, 0);
    yield;
    m.len = c.sampleRate * 1.2;   // com 44,1 kHz não é inteiro, e o laço do ruído vai até ele: o mesmo número de sorteios de antes
    m.noiseBuf = c.createBuffer(1, m.len, c.sampleRate);
    return m;
  }
  /* avança a montagem até `ate` (performance.now); true = pronta */
  function avancar(ate) {
    if (montado) return true;
    if (!montagem) montagem = montar();
    try {
      for (;;) {
        const r = montagem.next();
        if (r.done) { montado = r.value; montagem = null; return true; }
        if (performance.now() >= ate) return false;
      }
    } catch (e) { montagem = null; throw e; }
  }
  /* no menu, fora de qualquer gesto: o que o `init` faria, menos o destravar. Devolve uma promessa da montagem pronta */
  function preparar(ms = 4, pausa = 16) {
    if (ctx || montado) return Promise.resolve(true);
    return new Promise(ok => {
      const vez = () => {
        if (ctx) { ok(true); return; }
        let pronto;
        try { pronto = avancar(performance.now() + ms); } catch (e) { ok(false); return; }
        if (pronto) ok(true); else setTimeout(vez, pausa);
      };
      setTimeout(vez, 0);
    });
  }
  function init() {
    if (ctx) return amostras.pronto;
    try {
      avancar(Infinity);
      const m = montado;
      montado = null;
      ({ master, partida, filtroAgua, ambiente, acustica, noiseBuf } = m);
      Object.assign(BUS, m.BUS);
      dest = BUS.world;
      const d = noiseBuf.getChannelData(0), len = m.len;
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      ctx = m.ctx;
      amostras = criarAmostras(ctx);
      folego = amostras.camada('folego', partida);
      rotor = amostras.camada('heli', BUS.world);
      return amostras.pronto;
    } catch (e) { ctx = null; }
  }
  function ensure() { // UI do menu pode tocar antes de o jogo começar
    if (!ctx) init();
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* gesto ainda não veio */ } }
    return !!ctx;
  }

  function blip(freq, dur, type = 'sine', vol = 0.2, slide = 0) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g); g.connect(dest); o.start(); o.stop(ctx.currentTime + dur + 0.02);
  }
  function noise(dur, vol, fStart, fEnd, q = 1) {
    if (!ctx) return;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = rand(0.85, 1.15);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q;
    f.frequency.setValueAtTime(fStart, ctx.currentTime);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), ctx.currentTime + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(); s.stop(ctx.currentTime + dur + 0.05);
  }
  /* cauda de som (segundo estalo, eco, etc) continua na MESMA voz espacial:
     sem isto o rabo do tiro remoto vazaria pro barramento em 2D. Se a voz for
     roubada antes da cauda, ela toca na posição nova — é o preço de um pool
     fixo, e o roubo só acontece em tiroteio, onde ninguém percebe. */
  function later(ms, fn) {
    const d = dest;
    setTimeout(() => { const p = dest; dest = d; try { fn(); } finally { dest = p; } }, ms);
  }

  /* ---------------- listener ---------------- */
  /* gira (vx,vy,vz) pelo quaternion — sem depender de THREE nem de
     matrixWorld (que só é recalculada no render: ficaria um frame atrás). */
  function rotQ(q, vx, vy, vz, out) {
    const x = q.x, y = q.y, z = q.z, w = q.w;
    const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
    out.x = vx + w * tx + (y * tz - z * ty);
    out.y = vy + w * ty + (z * tx - x * tz);
    out.z = vz + w * tz + (x * ty - y * tx);
  }
  function readCam() {
    if (!cam) return false;
    const p = cam.position;
    camPos.x = p.x; camPos.y = p.y; camPos.z = p.z;
    if (cam.quaternion) {              // a câmera olha para -Z local
      rotQ(cam.quaternion, 0, 0, -1, camFwd);
      rotQ(cam.quaternion, 0, 1, 0, camUp);
    }
    return true;
  }
  function updateListener() {
    if (!ctx || !cam) return;
    readCam();
    // parado é grátis: sem movimento nem giro, nada é reagendado
    if (Math.abs(camPos.x - lastCam.px) < 1e-3 && Math.abs(camPos.y - lastCam.py) < 1e-3 &&
        Math.abs(camPos.z - lastCam.pz) < 1e-3 && Math.abs(camFwd.x - lastCam.fx) < 1e-4 &&
        Math.abs(camFwd.y - lastCam.fy) < 1e-4 && Math.abs(camFwd.z - lastCam.fz) < 1e-4) return;
    lastCam.px = camPos.x; lastCam.py = camPos.y; lastCam.pz = camPos.z;
    lastCam.fx = camFwd.x; lastCam.fy = camFwd.y; lastCam.fz = camFwd.z;
    const L = ctx.listener, t = ctx.currentTime, tc = 0.015;
    if (L.positionX) {
      L.positionX.setTargetAtTime(camPos.x, t, tc);
      L.positionY.setTargetAtTime(camPos.y, t, tc);
      L.positionZ.setTargetAtTime(camPos.z, t, tc);
      L.forwardX.setTargetAtTime(camFwd.x, t, tc);
      L.forwardY.setTargetAtTime(camFwd.y, t, tc);
      L.forwardZ.setTargetAtTime(camFwd.z, t, tc);
      L.upX.setTargetAtTime(camUp.x, t, tc);
      L.upY.setTargetAtTime(camUp.y, t, tc);
      L.upZ.setTargetAtTime(camUp.z, t, tc);
    } else { // Safari antigo
      L.setPosition(camPos.x, camPos.y, camPos.z);
      L.setOrientation(camFwd.x, camFwd.y, camFwd.z, camUp.x, camUp.y, camUp.z);
    }
  }

  /* ---------------- pool de vozes ---------------- */
  function makeVoice() {
    const input = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = S3.OPEN_LP; lp.Q.value = 0.707;
    const panner = ctx.createPanner();
    // equal-power e não HRTF: HRTF é uma convolução por voz; com 24 vozes numa
    // máquina fraca custa ~10x mais que o pan de ganho. A pista de frente/trás
    // que o HRTF daria vem do corte de agudo em S3.backLowpass (custo ~zero).
    panner.panningModel = 'equalpower';
    panner.distanceModel = 'inverse';
    input.connect(lp); lp.connect(panner); panner.connect(BUS.world);
    return { input, lp, panner, cat: 'small', dist: 0, dur: 0, t0: 0, freeAt: 0 };
  }
  function posicionar(pn, pos) {
    if (pn.positionX) {
      pn.positionX.value = pos.x; pn.positionY.value = pos.y || 0; pn.positionZ.value = pos.z;
    } else pn.setPosition(pos.x, pos.y || 0, pos.z);
  }
  function filtrarVoz(v, pos, agora, continua) {
    // Sem ficha para consultar a parede, mantém o último estado da fonte contínua.
    let bloqueada = continua && v.occluded;
    if (S3.CATS[v.cat]?.occl && occludedFn && v.dist < S3.OCCL_MAX_DIST && S3.takeToken(occlBudget, agora)) {
      try { bloqueada = !!occludedFn(pos); } catch { bloqueada = false; }
    }
    v.occluded = bloqueada;
    const alvo = S3.occlusionTarget(bloqueada ? 1 : 0);
    const dx = pos.x - camPos.x, dy = (pos.y || 0) - camPos.y, dz = pos.z - camPos.z;
    const frente = v.dist > 1e-3 ? (dx * camFwd.x + dy * camFwd.y + dz * camFwd.z) / v.dist : 1;
    const corte = Math.min(alvo.lp, S3.backLowpass(frente), 20000 / (1 + Math.max(0, v.dist - 30) / 42));
    if (continua) {
      v.input.gain.setTargetAtTime(alvo.gain, agora, 0.055);
      v.lp.frequency.setTargetAtTime(corte, agora, 0.055);
    } else {
      v.input.gain.value = alvo.gain;
      v.lp.frequency.value = corte;
    }
  }
  function claim(pos, cat, dur) {
    if (!ctx || !cam || !pos) return null;
    if (!readCam()) return null;
    const dx = pos.x - camPos.x, dy = (pos.y || 0) - camPos.y, dz = pos.z - camPos.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const now = ctx.currentTime;
    const i = S3.acquireVoice(voices, { cat, dist: d, dur }, now);
    if (i < 0) {                            // longe demais ou não vale roubar voz
      lastClaim = { cat, dist: d, dropped: true, gain: 0, lp: 0, occluded: false };
      return null;
    }
    if (i === voices.length) voices.push(makeVoice());
    const v = voices[i], c = S3.CATS[cat] || S3.CATS.small;
    v.cat = cat; v.dist = d; v.dur = dur; v.t0 = now; v.freeAt = now + dur;
    // Uma cauda longa não pode mudar de lugar quando a voz é roubada.
    if (v.fonte) { v.fonte.stop(); v.fonte = null; }
    const pn = v.panner;
    pn.refDistance = c.ref; pn.rolloffFactor = c.roll; pn.maxDistance = c.max;
    v.motor = v.buzina = null;
    posicionar(pn, pos);
    filtrarVoz(v, pos, now, false);
    lastClaim = { cat, dist: d, dropped: false, gain: v.input.gain.value, lp: v.lp.frequency.value, occluded: v.occluded };
    return v;
  }
  /* Toca `fn` no lugar certo: com posição vira voz espacial; sem posição
     (som da sua própria cabeça) vai direto pro barramento, em 2D. */
  function spat(pos, cat, bus, dur, fn) {
    if (!ctx) return;
    const prev = dest;
    let voz = null;
    if (pos && cam) {                       // sem listener ainda: degrada pra 2D
      const v = claim(pos, cat, dur);
      if (!v) return;                       // descartado pela política de vozes
      voz = v; dest = v.input;
    } else dest = bus || BUS.world;
    try { fn(voz); } finally { dest = prev; }
  }
  // Uma voz descartada por distância/prioridade também foi tratada: nunca
  // disparar a reserva 2D por cima. Só a falta do arquivo pede a reserva.
  function efeito(id, volume, pos, cat, bus, taxa = 1, aoTocar) {
    if (!ctx || !amostras.disponivel(id)) return false;
    spat(pos, cat, bus, amostras.duracao(id) / taxa, voz => {
      const fonte = amostras.tocar(id, dest, volume, taxa);
      if (voz) {
        voz.fonte = fonte;
        if (fonte && aoTocar) aoTocar(voz.dist, voz.occluded);
      }
    });
    return true;
  }

  /* Sintetiza uma receita do js/vozdebicho.js no destino corrente. */
  function receita(partes) {
    const t0 = ctx.currentTime + 0.005;
    for (const p of partes) {
      const ini = t0 + p.at, fim = ini + p.dur;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, ini);
      for (const [t, v] of p.env) g.gain.linearRampToValueAtTime(v * p.vol, ini + t);
      let fonte;
      if (p.onda === 'ruido') {
        fonte = ctx.createBufferSource(); fonte.buffer = noiseBuf; fonte.loop = true;
      } else {
        fonte = ctx.createOscillator(); fonte.type = p.onda;
        fonte.frequency.setValueAtTime(p.f[0][1], ini);
        for (let i = 1; i < p.f.length; i++) fonte.frequency.linearRampToValueAtTime(p.f[i][1], ini + p.f[i][0]);
      }
      const extra = [];
      if (p.vib && fonte.frequency) {
        const l = ctx.createOscillator(), lg = ctx.createGain();
        l.frequency.value = p.vib.hz; lg.gain.value = p.vib.hz0;
        l.connect(lg); lg.connect(fonte.frequency); extra.push(l);
      }
      let saida = fonte;
      if (p.filtro) {
        const f = ctx.createBiquadFilter();
        f.type = p.filtro.tipo; f.frequency.value = p.filtro.f; f.Q.value = p.filtro.q;
        saida.connect(f); saida = f;
      }
      if (p.am) {    // trêmulo: ganho oscila entre 1 − prof e 1
        const a = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
        a.gain.value = 1 - p.am.prof / 2; l.frequency.value = p.am.hz; lg.gain.value = p.am.prof / 2;
        l.connect(lg); lg.connect(a.gain); saida.connect(a); saida = a; extra.push(l);
      }
      saida.connect(g); g.connect(dest);
      fonte.start(ini); fonte.stop(fim + 0.02);
      for (const l of extra) { l.start(ini); l.stop(fim + 0.02); }
    }
  }
  /* Som de bicho: posição obrigatória, teto de vozes próprio, volume e
     abafamento pela política espacial de sempre (js/sfx3d.js). */
  function bicho(tipo, pos, s) {
    if (!ctx || !pos || mergulhou || !readCam()) return false;
    // longe demais não gasta vaga do teto (a política de vozes descartaria de qualquer jeito)
    if (!S3.audible(VB.ALCANCE[tipo], Math.hypot(pos.x - camPos.x, (pos.y || 0) - camPos.y, pos.z - camPos.z))) return false;
    const partes = VB.RECEITAS[tipo](varBicho(), s || VB.MEDIO), dur = VB.duracao(partes);
    if (!VB.admitir(portaria, ctx.currentTime, tipo, dur)) return false;
    let tocou = false;
    spat(pos, VB.ALCANCE[tipo], BUS.world, dur, voz => { if (voz) { receita(partes); tocou = true; } });
    if (tocou) ultimoBicho = { tipo, dur, partes: partes.length, dist: lastClaim && lastClaim.dist };
    return tocou;
  }

  function pisar(piso, volume, taxa, pos) {
    const duro = piso === 'asfalto' || piso === 'pedra' || piso === 'rocha';
    const passo = passada++, tom = taxa * variar();
    if (piso === 'areia' || piso === 'cascalho' || piso === 'terra') {
      const id = piso === 'cascalho' ? 'cascalho' + passo % 5 : 'areia' + passo % 6;
      if (efeito(id, volume, pos, 'small', BUS.world, piso === 'terra' ? tom * 0.84 : tom)) return true;
    }
    const id = piso === 'agua' ? 'wet' + passo % 3 : (duro ? 'hard' : 'grass') + passo % 4;
    return efeito(id, volume, pos, 'small', BUS.world, tom);
  }
  /* nível-alvo da chuva: com a trilha do menu no ar ela recua pra soma não estourar */
  function rainLevelNow() {
    return Math.min(RAIN_GAIN_CAP, rainAmt * RAIN_GAIN_BASE) *
      (0.15 + 0.85 * rainExposure) * (menuOn ? 0.4 : 1);
  }

  /* ---------------- trilha do menu (procedural, sem loop curto) ---------------- */
  const MENU_ROOT = 110;                                  // Lá2
  const MENU_CHORDS = [0, -5, -3, -7, 2, -10];            // 6 acordes × 21 s = 126 s
  const MENU_ARP = [0, 7, 3, 10, 5, 12, 3];               // 7 graus (pentatônica menor)
  const MENU_CHORD_T = 21, MENU_GAIN = 0.1;
  let menuOn = false, menuGain = null, menuLp = null, menuTimer = 0;
  let menuNodes = [], menuNext = 0, menuStep = 0, menuT0 = 0;

  function padNote(freq, when, dur, vol, type, target) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + dur * 0.4);   // ataque lento = pad, não bipe
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(target);
    o.start(when); o.stop(when + dur + 0.05);
  }
  function menuPump() {
    if (!ctx || !menuOn || !menuLp) return;
    const now = ctx.currentTime;
    let guard = 0;
    while (menuNext < now + 1.2 && guard++ < 8) {
      const at = Math.max(menuNext, now + 0.05);
      const acorde = MENU_CHORDS[Math.floor((at - menuT0) / MENU_CHORD_T) % MENU_CHORDS.length];
      const grau = MENU_ARP[menuStep % MENU_ARP.length];
      // oitava troca em ciclos de 5 e 7: contra 6 acordes, a combinação exata
      // só volta depois de minutos — nada de "loop de 2 compassos"
      const oitava = menuStep % 7 === 3 ? 12 : menuStep % 5 === 0 ? -12 : 0;
      const f = MENU_ROOT * Math.pow(2, (acorde + grau + oitava) / 12);
      padNote(f, at, 2.6 + (menuStep % 3) * 0.9, 0.055, 'triangle', menuLp);
      if (menuStep % 9 === 4) padNote(f * 4, at + 0.4, 1.6, 0.011, 'sine', menuGain);
      menuNext = at + 1.55 + (menuStep % 4) * 0.35;
      menuStep++;
    }
  }
  function menuMusicStart() {
    try {
      if (!ensure() || menuOn) return;
      menuOn = true;
      menuGain = ctx.createGain(); menuGain.gain.value = 0.0001;
      menuGain.connect(BUS.music);
      menuGain.gain.setTargetAtTime(MENU_GAIN, ctx.currentTime, 1.6);
      menuLp = ctx.createBiquadFilter(); menuLp.type = 'lowpass';
      menuLp.frequency.value = 800; menuLp.Q.value = 0.8;
      menuLp.connect(menuGain);
      // respiração lenta do filtro: ~22 s por ciclo, nunca sincroniza com o arpejo
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.045;
      const lfoG = ctx.createGain(); lfoG.gain.value = 520;
      lfo.connect(lfoG); lfoG.connect(menuLp.frequency); lfo.start();
      // drone: duas ondas dessintonizadas seguram o fundo entre as notas
      for (const [f, det, vol, type] of [[55, 0, 0.05, 'sine'], [82.5, 0.4, 0.03, 'triangle']]) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = f + det;
        const g = ctx.createGain(); g.gain.value = vol;
        o.connect(g); g.connect(menuLp); o.start();
        menuNodes.push(o);
      }
      // véu de ruído: cola tudo e disfarça o começo/fim de cada nota
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.4;
      const sg = ctx.createGain(); sg.gain.value = 0.014;
      s.connect(bp); bp.connect(sg); sg.connect(menuGain); s.start();
      menuNodes.push(s, lfo);
      menuT0 = ctx.currentTime; menuNext = ctx.currentTime + 0.4; menuStep = 0;
      menuPump();
      menuTimer = setInterval(menuPump, 500);
    } catch (e) { menuOn = false; }
  }
  function menuMusicStop() {
    try {
      if (!menuOn) return;
      menuOn = false;
      clearInterval(menuTimer); menuTimer = 0;
      const g = menuGain, nodes = menuNodes;
      menuGain = null; menuLp = null; menuNodes = [];
      if (!ctx || !g) return;
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
      g.gain.linearRampToValueAtTime(0, t + 0.55);
      setTimeout(() => {
        for (const n of nodes) { try { n.stop(); } catch (e) { /* já parado */ } try { n.disconnect(); } catch (e) { /* já solto */ } }
        try { g.disconnect(); } catch (e) { /* já solto */ }
      }, 900);
    } catch (e) { /* menu fechando: nunca pode estourar */ }
  }

  return {
    preparar,
    init,
    resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); },
    /* liga o listener na câmera e o probe de oclusão (game.js passa rayBlockedAt) */
    setSpatial(o) { cam = (o && o.camera) || null; occludedFn = (o && o.occluded) || null; },
    updateListener,

    impacto(pos, material) {
      if (material === 'agua' && !amostras?.disponivel('agua')) material = 'wet0';
      if (!ctx || !cam || !amostras.disponivel(material) || ctx.currentTime - ultimoImpacto < 0.04) return;
      const voz = claim(pos, 'small', amostras.duracao(material) / 0.95);
      if (!voz) return;
      ultimoImpacto = ctx.currentTime;
      voz.fonte = amostras.tocar(material, voz.input, 0.31, variar());
    },
    passagem(de, ate) {
      if (!ctx || !readCam() || ctx.currentTime - ultimaPassagem < 0.09) return;
      const ponto = S3.passagem(de, ate, camPos);
      if (!ponto) return;
      ultimaPassagem = ctx.currentTime;
      efeito('rasante', 0.28, ponto, 'gun', BUS.world, variar());
    },
    shot(kind, pos) {
      const id = kind === 'shotgun' || kind === 'dmr' || kind === 'sniper' ? kind : 'rifle' + disparo++ % 3;
      if (efeito(id, pos ? 0.48 : 0.68, pos, 'gun', acustica?.disparo, variar())) return;
      spat(pos, 'gun', BUS.weapons, 0.55, () => {
        const v = rand(0.94, 1.06); // variação de pitch por disparo: rajada não vira metrônomo
        if (kind === 'shotgun') { noise(0.4, 0.72, 3400 * v, 95, 0.6); blip(84 * v, 0.24, 'square', 0.2, -46); blip(46, 0.32, 'sine', 0.3, -14); }
        else if (kind === 'dmr') { noise(0.22, 0.6, 6800 * v, 170, 0.9); blip(175 * v, 0.12, 'square', 0.14, -120); blip(52, 0.24, 'sine', 0.24, -18); later(70, () => noise(0.4, 0.12, 650, 80, 0.4)); }
        else { noise(0.17, 0.55, 5600 * v, 210, 0.8); blip(140 * v, 0.09, 'square', 0.14, -85); blip(58, 0.18, 'sine', 0.22, -22); }
      });
    },
    melee(pos) {
      if (efeito('melee', 0.44, pos, 'small', BUS.weapons, variar())) return;
      spat(pos, 'small', BUS.weapons, 0.2, () => {
        noise(0.09, 0.2, 2600, 700, 0.7);
        later(60, () => { noise(0.06, 0.18, 900, 240, 1.2); blip(190, 0.05, 'square', 0.08, -60); });
      });
    },
    fogueira(pos) {
      if (!ctx || !readCam() || mergulhou || !amostras.disponivel('fogueira')) return;
      const d = Math.hypot(pos.x - camPos.x, pos.y - camPos.y, pos.z - camPos.z);
      if (d >= 20) return;
      const t = ctx.currentTime;
      // O slot pode ter sido cedido a um tiro entre duas atualizações.
      if (!fogo || fogo.voz.fonte !== fogo.src || fogo.voz.freeAt <= t) {
        const voz = claim(pos, 'small', 0.65);
        if (!voz) return;
        const { src, g } = amostras.repetir('fogueira', voz.input);
        voz.fonte = src;
        fogo = { voz, src, ganho: g.gain, consulta: t + 0.3 };
      }
      const { voz, src, ganho } = fogo;
      voz.dist = d;
      if (t >= fogo.consulta) {
        filtrarVoz(voz, pos, t, true);
        fogo.consulta = t + 0.3;
      }
      ganho.cancelScheduledValues(t);
      ganho.setTargetAtTime(0.13 * S3.clamp01((20 - d) / 6) * (1 - 0.6 * rainAmt), t, 0.06);
      ganho.setTargetAtTime(0, t + 0.27, 0.055);
      voz.freeAt = t + voz.dur;
      src.stop(voz.freeAt);
    },
    chirp(pos) {
      if (!ctx || noite > 0.6 || mergulhou || rainAmt >= 0.9) return;
      const canto = (1 - rainAmt / 0.9) * (0.25 + 0.75 * rainExposure);
      if (efeito('chirp', 0.085 * canto, pos, 'small', BUS.world, variar())) return;
      spat(pos, 'small', BUS.world, 0.55, () => {
        const n = 2 + ((Math.random() * 3) | 0);
        for (let i = 0; i < n; i++)
          later(i * 115 + rand(50), () => blip(rand(2300, 3400), 0.07, 'sine', 0.04 * canto, -rand(300, 900)));
      });
    },
    enemyShot(pos) {
      if (efeito('rifle' + disparo++ % 3, 0.39, pos, 'gun', BUS.world, variar())) return;
      spat(pos, 'gun', BUS.world, 0.2, () => noise(0.14, 0.18, 2600, 200, 0.7));
    },
    reload(cartucho = false) {
      if (efeito(cartucho ? 'shell' : 'reload', cartucho ? 0.22 : 0.32, null, 'small', BUS.weapons, variar())) return;
      spat(null, 'small', BUS.weapons, 0.4, () => { noise(0.05, 0.14, 2400, 800, 1.5); blip(420, 0.05, 'square', 0.09); later(130, () => { noise(0.05, 0.12, 1800, 600, 1.5); blip(620, 0.05, 'square', 0.09); }); later(320, () => { noise(0.06, 0.16, 2800, 900, 1.5); blip(900, 0.06, 'square', 0.11); }); });
    },
    empty() {
      if (efeito('click', 0.18, null, 'small', BUS.weapons, 0.84)) return;
      spat(null, 'small', BUS.weapons, 0.05, () => blip(900, 0.04, 'square', 0.07));
    },
    esforco(dt, corrida, vida) {
      if (!ctx || (!cansaco && !corrida && vida >= 0.35)) return;
      const anterior = cansaco;
      cansaco = S3.esforco(cansaco, dt, corrida, vida);
      if (cansaco < 0.001) cansaco = 0;
      if (cansaco <= 0.35 && anterior <= 0.35) return;
      folego(Math.max(0, cansaco - 0.35) * 0.068, 0.86 + 0.24 * cansaco, vida > 0 ? 0.33 : 0.055);
    },
    armorBreak() {
      if (!efeito('colete', 0.39, null, 'small', BUS.ui, variar())) { this.pop(); this.empty(); }
    },
    hit() {
      if (efeito('acerto', 0.39, null, 'small', BUS.ui, variar())) return;
      spat(null, 'small', BUS.ui, 0.06, () => { blip(1150, 0.055, 'triangle', 0.17); blip(760, 0.045, 'sine', 0.08); });
    },
    headshot() {
      if (efeito('cabeca', 0.47, null, 'small', BUS.ui, variar())) return;
      spat(null, 'small', BUS.ui, 0.11, () => { blip(1500, 0.07, 'triangle', 0.22); blip(2100, 0.1, 'sine', 0.14); blip(980, 0.05, 'sine', 0.08); });
    },
    kill()      { spat(null, 'small', BUS.ui, 0.32, () => { blip(740, 0.09, 'triangle', 0.17); later(70, () => blip(1180, 0.14, 'triangle', 0.19)); later(150, () => blip(1560, 0.16, 'sine', 0.1)); }); },
    hurt() {
      if (efeito('punch', 0.59, null, 'small', BUS.ui, 0.86)) return;
      spat(null, 'small', BUS.ui, 0.26, () => { noise(0.25, 0.4, 700, 90, 0.5); blip(110, 0.18, 'sawtooth', 0.12, -40); });
    },
    step(run, pos, piso) {
      if (pisar(piso, run ? 0.2 : 0.128, run ? 1.07 : 0.99, pos)) return;
      spat(pos, 'small', BUS.world, 0.08, () => noise(0.07, run ? 0.1 : 0.06, rand(750, 1050), 180, 0.4));
    },
    jump(piso) {
      if (pisar(piso, 0.13, 1.18)) return;
      spat(null, 'small', BUS.world, 0.1, () => noise(0.1, 0.08, 1200, 300, 0.5));
    },
    land(piso) {
      if (pisar(piso, 0.29, 0.84)) return;
      spat(null, 'small', BUS.world, 0.17, () => noise(0.16, 0.2, 500, 80, 0.6));
    },
    carDoor(pos) {
      if (efeito('door', 0.38, pos, 'vehicle', BUS.world, variar())) return;
      spat(pos, 'vehicle', BUS.world, 0.2, () => { blip(220, 0.08, 'square', 0.12); later(60, () => noise(0.1, 0.2, 800, 200)); });
    },
    switchW() {
      if (efeito('rack', 0.22, null, 'small', BUS.weapons, 0.85)) return;
      spat(null, 'small', BUS.weapons, 0.15, () => { blip(480, 0.04, 'square', 0.07); later(90, () => blip(760, 0.05, 'square', 0.09)); });
    },
    throwNade(pos) {
      if (efeito('pin', 0.25, pos, 'small', BUS.weapons)) return;
      spat(pos, 'small', BUS.weapons, 0.14, () => noise(0.13, 0.12, 1600, 380, 0.5));
    },
    bounce(pos, velocidade = 8) {
      const volume = 0.075 + 0.145 * S3.clamp01(velocidade / 12);
      if (efeito('quique', volume, pos, 'small', BUS.world, variar())) return;
      if (efeito('click', 0.16, pos, 'small', BUS.world, 0.54 * variar())) return;
      spat(pos, 'small', BUS.world, 0.05, () => blip(290, 0.035, 'square', 0.05));
    },
    /* ---- Canhão de Circo ---- */
    cannonWind(pos)  { spat(pos, 'toy', BUS.world, 0.55, () => blip(300, 0.5, 'square', 0.06, 520)); }, // assobio que sobe carregando (== CHARGE_T)
    cannonFire(pos)  { // FIUUU ascendente + BUM redondo e alegre (nada grave/terror)
      spat(pos, 'toy', BUS.world, 0.6, () => {
        blip(340, 0.34, 'sine', 0.13, 900);
        noise(0.5, 0.55, 520, 130, 0.5);
        blip(150, 0.4, 'triangle', 0.18, -58);
        later(120, () => { blip(680, 0.12, 'triangle', 0.12); blip(1010, 0.14, 'sine', 0.08); });
      });
    },
    cannonLand(pos)  { spat(pos, 'toy', BUS.world, 0.35, () => { noise(0.16, 0.16, 500, 90, 0.6); [784, 1047].forEach((f, i) => later(i * 90, () => blip(f, 0.16, 'triangle', 0.13))); }); },
    /* ---- Atrações do mapa ---- */
    boing(pos)       { spat(pos, 'toy', BUS.world, 0.22, () => { blip(180, 0.2, 'sine', 0.15, 620); blip(320, 0.14, 'triangle', 0.06, 240); }); }, // cama elástica
    ding(pos)        { spat(pos, 'toy', BUS.world, 0.2, () => { blip(1320, 0.12, 'sine', 0.13); later(20, () => blip(1760, 0.14, 'sine', 0.07)); }); }, // aro
    xyloNote(freq, pos) { spat(pos, 'toy', BUS.world, 0.26, () => { blip(freq || 660, 0.24, 'triangle', 0.13); blip((freq || 660) * 2, 0.09, 'sine', 0.04); }); }, // xilofone
    explosion(pos) {
      if (efeito('grenade', 0.69, pos, 'boom', BUS.world, variar(), acustica?.explosao)) return;
      spat(pos, 'boom', BUS.world, 1.0, () => { noise(0.95, 0.75, 320, 38, 0.4); blip(58, 0.55, 'sine', 0.35, -32); blip(120, 0.3, 'sawtooth', 0.15, -70); });
    },
    /* ---- eventos (js/eventos.js): cada chamada é meio segundo de motor, na posição dele ---- */
    aviao(pos) {
      if (efeito('plane', 0.38, pos, 'boom', BUS.world)) return;
      spat(pos, 'boom', BUS.world, 0.62, () => { blip(74, 0.6, 'sawtooth', 0.16, -2); blip(77.5, 0.6, 'sawtooth', 0.14, 2); blip(149, 0.6, 'square', 0.035); noise(0.6, 0.12, 420, 300, 0.7); });
    },
    motorLonge(pos) {
      if (efeito('convoy', 0.33, pos, 'vehicle', BUS.world)) return;
      spat(pos, 'vehicle', BUS.world, 0.55, () => { blip(46, 0.52, 'sawtooth', 0.2, 3); blip(69, 0.52, 'square', 0.06, -3); noise(0.5, 0.1, 260, 180, 0.8); });
    },
    /* o carro fura o cavalete (js/eventosvolante.js): a madeira do banco de impactos, mais grave
       e mais alta que a bala nela, e o estalo das tábuas caindo logo atrás */
    madeira(pos) {
      if (efeito('madeira', 0.62, pos, 'toy', BUS.world, 0.7 * variar())) { later(140, () => efeito('madeira', 0.34, pos, 'toy', BUS.world, 0.88 * variar())); return; }
      spat(pos, 'toy', BUS.world, 0.6, () => { noise(0.09, 0.5, 2400, 300, 0.9); blip(140, 0.12, 'square', 0.14, -70); later(55, () => noise(0.12, 0.34, 1500, 260, 1.1)); later(190, () => { noise(0.08, 0.16, 1900, 500, 1.4); blip(230, 0.06, 'triangle', 0.07); }); });
    },
    /* O QUE QUEBRA (js/quebraveis.js): o vidro é o estalo do metal bem agudo e curto, o chiado alto e os
       cacos tilintando depois, em tempos que não se repetem; a TV leva o estouro da tela e o chiado elétrico;
       lata, caixa e cadeira são as amostras do banco de impactos (nenhuma amostra nova, nada da trilha) */
    quebra(pos, tipo, grande = false) {
      const vidro = tipo === 'garrafa' || tipo === 'copo' || tipo === 'lampada' || tipo === 'prato' || tipo === 'vidro' || tipo === 'espelho' || tipo === 'janela';
      if (tipo === 'lata' || tipo === 'tinta') { if (!efeito('metal', 0.26, pos, 'small', BUS.world, (tipo === 'lata' ? 1.7 : 1.15) * variar())) spat(pos, 'small', BUS.world, 0.2, () => blip(620, 0.08, 'square', 0.06, -200)); return; }
      if (tipo === 'caixa' || tipo === 'cadeira') { if (!efeito('madeira', 0.3, pos, 'small', BUS.world, (tipo === 'caixa' ? 1.35 : 0.95) * variar())) spat(pos, 'small', BUS.world, 0.2, () => noise(0.1, 0.3, 1800, 300, 1)); return; }
      const v = grande ? 1.6 : 1, grave = tipo === 'prato' ? 0.75 : 1;
      spat(pos, 'small', BUS.world, grande ? 1.1 : 0.6, () => {
        if (amostras.disponivel('metal')) amostras.tocar('metal', dest, 0.16 * v, rand(2.1, 2.6) * grave);   // na mesma voz: `efeito` aqui dentro tocaria em 2D
        noise(grande ? 0.42 : 0.2, 0.22 * v, 9500 * grave, 2600, 0.6);
        if (tipo === 'tv') { blip(95, 0.18, 'sawtooth', 0.12, -40); later(40, () => noise(0.5, 0.1, 5200, 900, 3)); }
        const n = vidro ? (grande ? 6 : 4) : 3;
        for (let i = 0; i < n; i++) later(30 + i * rand(25, 70) * v, () => blip(rand(2300, 5600) * grave, rand(0.03, 0.08), i % 2 ? 'triangle' : 'sine', rand(0.02, 0.05) * v));
      });
    },
    caixaAbre(pos) {
      if (efeito('box', 0.35, pos, 'toy', BUS.world)) return;
      spat(pos, 'toy', BUS.world, 0.5, () => { noise(0.07, 0.3, 1800, 500, 1.2); blip(190, 0.1, 'square', 0.08, -60); later(130, () => { noise(0.2, 0.14, 900, 240, 0.8); blip(523, 0.12, 'triangle', 0.09); }); later(260, () => blip(784, 0.18, 'triangle', 0.1)); });
    },
    pickup() {
      if (efeito('gear', 0.24, null, 'small', BUS.ui, variar())) return;
      spat(null, 'small', BUS.ui, 0.18, () => { blip(880, 0.06, 'triangle', 0.11); later(80, () => blip(1320, 0.08, 'triangle', 0.12)); });
    },
    medkit() {
      if (efeito('bandagem', 0.27, null, 'small', BUS.ui, variar())) return;
      if (efeito('gear', 0.21, null, 'small', BUS.ui, 0.64)) return;
      spat(null, 'small', BUS.ui, 0.28, () => { blip(620, 0.08, 'sine', 0.12); later(140, () => blip(930, 0.12, 'sine', 0.12)); });
    },
    roar(pos) {
      if (efeito('roar', 0.52, pos, 'creature', BUS.world, variar())) return;
      spat(pos, 'creature', BUS.world, 0.9, () => { blip(88, 0.85, 'sawtooth', 0.3, -42); noise(0.75, 0.4, 480, 55, 0.6); });
    },
    stomp(pos) {
      if (efeito('stomp', 0.53, pos, 'creature', BUS.world, variar())) return;
      spat(pos, 'creature', BUS.world, 0.45, () => { noise(0.4, 0.55, 220, 45, 0.6); blip(70, 0.3, 'sine', 0.25, -25); });
    },
    slide() {
      if (efeito('slide', 0.19, null, 'small', BUS.world, variar())) return;
      spat(null, 'small', BUS.world, 0.3, () => noise(0.28, 0.13, 850, 220, 0.5));
    },
    bossShot(pos) {
      if (efeito('dmr', 0.55, pos, 'gun', BUS.world, 0.69 * variar())) return;
      spat(pos, 'gun', BUS.world, 0.25, () => { noise(0.2, 0.28, 900, 120, 0.8); blip(220, 0.16, 'sawtooth', 0.12, -120); });
    },
    victory()   { spat(null, 'small', BUS.ui, 0.62, () => [523, 659, 784, 1047].forEach((f, i) => later(i * 130, () => blip(f, 0.22, 'triangle', 0.16)))); },
    thunder() {
      if (efeito('thunder', 0.23 * (0.32 + 0.68 * rainExposure), null, 'boom', BUS.world, 0.92 * variar())) return;
      spat(null, 'boom', BUS.world, 1.6, () => { noise(1.5, 0.5, 220, 28, 0.3); blip(44, 1.1, 'sine', 0.26, -18); });
    },
    laser(pos) {
      if (efeito('plasma', 0.42, pos, 'gun', acustica?.disparo, variar())) return;
      spat(pos, 'gun', BUS.weapons, 0.12, () => { blip(1800, 0.09, 'square', 0.13, -1300); blip(900, 0.05, 'sawtooth', 0.06, -400); });
    },
    rocket(pos) {
      if (efeito('rocket', 0.47, pos, 'gun', acustica?.disparo, variar())) return;
      spat(pos, 'gun', BUS.weapons, 0.95, () => { noise(0.9, 0.32, 900, 180, 0.6); blip(120, 0.4, 'sawtooth', 0.1, 60); });
    },
    pop(pos)       { spat(pos, 'toy', BUS.world, 0.06, () => noise(0.05, 0.3, 1500, 250, 2.2)); }, // 'toy': o estouro do fogo de artifício precisa chegar longe
    groan(pos) {
      if (efeito('groan', 0.23, pos, 'creature', BUS.world, 0.85 * variar())) return;
      spat(pos, 'creature', BUS.world, 0.8, () => blip(rand(68, 105), 0.75, 'sawtooth', 0.13, -22));
    },
    /* ---- bichos (js/animals.js): s = tamanho do bicho ---- */
    latido(pos, s)   { return bicho('latido', pos, s); },
    cacarejo(pos)    { return bicho('cacarejo', pos); },
    rosnado(pos, s)  { return bicho('rosnado', pos, s); },
    bote(pos, s)     { return bicho('bote', pos, s); },
    uivo(pos, s)     { return bicho('uivo', pos, s); },
    ganido(pos, s)   { return bicho('ganido', pos, s); },
    whisper(pos)   { spat(pos, 'creature', BUS.world, 1.05, () => noise(1.0, 0.07, 2200, 500, 0.2)); },
    deathSting(){ spat(null, 'small', BUS.ui, 1.3, () => [220, 174, 146, 110].forEach((f, i) => later(i * 230, () => blip(f, 0.55, 'triangle', 0.15)))); },
    eat() {
      if (efeito('mordida', 0.19, null, 'small', BUS.ui, variar())) return;
      if (efeito('gear', 0.2, null, 'small', BUS.ui, 0.88)) return;
      spat(null, 'small', BUS.ui, 0.14, () => { noise(0.12, 0.16, 1200, 280, 1); blip(300, 0.09, 'sine', 0.1); });
    },
    unlock()    { spat(null, 'small', BUS.ui, 0.4, () => [523, 659, 784].forEach((f, i) => later(i * 105, () => blip(f, 0.16, 'triangle', 0.14)))); },

    /* ---- sons de interface (contrato com o menu; sempre no-op silencioso) ---- */
    // hover não é gesto do usuário: não cria contexto do nada, só toca se já existe
    uiHover() {
      if (!ctx || ctx.currentTime - ultimoHover < 0.085) return;
      ultimoHover = ctx.currentTime;
      efeito('click', 0.042, null, 'small', BUS.ui, 1.55);
    },
    uiClick() {
      if (!ensure() || efeito('click', 0.12, null, 'small', BUS.ui, 1.08)) return;
      spat(null, 'small', BUS.ui, 0.2, () => { blip(660, 0.05, 'triangle', 0.1); noise(0.035, 0.09, 3200, 900, 1.4); later(55, () => blip(990, 0.09, 'triangle', 0.09)); });
    },
    uiBack() {
      if (!ensure() || efeito('click', 0.09, null, 'small', BUS.ui, 0.71)) return;
      spat(null, 'small', BUS.ui, 0.18, () => { blip(620, 0.05, 'triangle', 0.09); later(55, () => blip(415, 0.09, 'triangle', 0.08)); });
    },
    uiToggle() {
      if (!ensure() || efeito('pin', 0.115, null, 'small', BUS.ui, 1.42)) return;
      spat(null, 'small', BUS.ui, 0.07, () => { blip(1180, 0.035, 'square', 0.055); noise(0.025, 0.05, 3000, 1200, 1.8); });
    },
    menuMusicStart, menuMusicStop,

    /* ---- evento de destruição da cidade (2D: cinemática + evento do mapa todo) ---- */
    missileIncoming() { // sirene grave + rasgo de ar
      spat(null, 'boom', BUS.world, 2.2, () => {
        blip(220, 1.6, 'sawtooth', 0.1, -60);
        noise(1.8, 0.16, 2400, 300, 0.4);
        later(700, () => blip(180, 1.4, 'sawtooth', 0.09, -50));
      });
    },
    warheadRelease() { // estalos metálicos + assobios agudos caindo
      spat(null, 'boom', BUS.world, 1.2, () => {
        for (let i = 0; i < 5; i++) later(i * 130, () => {
          blip(1400 - i * 120, 0.5, 'triangle', 0.07, -900);
          noise(0.2, 0.08, 3600, 800, 1.2);
        });
      });
    },
    cityImpact() {
      if (efeito('grenade', 0.84, null, 'boom', BUS.world, 0.66)) {
        efeito('thunder', 0.35, null, 'boom', BUS.world, 0.78);
        return;
      }
      spat(null, 'boom', BUS.world, 3.0, () => {
        blip(38, 1.6, 'sine', 0.5, -20);
        noise(1.6, 0.9, 380, 30, 0.35);
        blip(90, 0.9, 'sawtooth', 0.25, -55);
        later(180, () => noise(1.1, 0.5, 700, 60, 0.5));
        later(500, () => noise(2.4, 0.3, 240, 25, 0.3));
      });
    },
    distantRumble() {
      if (efeito('thunder', 0.12, null, 'boom', BUS.world, 1.24 * variar())) return;
      spat(null, 'boom', BUS.world, 2.9, () => {
        noise(2.8, 0.2, 160, 22, 0.25);
        blip(46, 2.2, 'sine', 0.12, -12);
      });
    },
    setPaused(paused) {
      if (ctx) partida.gain.setTargetAtTime(paused ? 0 : 1, ctx.currentTime, 0.045);
    },
    setVolumes() { if (master) master.gain.setTargetAtTime(SETTINGS.vol, ctx.currentTime, 0.1); },
    /* o carro de quem dirige: js/somcarro.js (nasce na primeira vez, com contexto) */
    carro() {
      if (!ctx) return null;
      return somCarro ||= criarSomCarro({ ctx, saida: BUS.world, ruido: noiseBuf, amostras,
        estalo: (em, dur, vol, de, ate) => setTimeout(() => { dest = BUS.world; noise(dur, vol, de, ate, 0.8); }, em * 1000),
        golpe: (f, dur, vol) => { dest = BUS.world; blip(f, dur, 'sine', vol, -f * 0.5); } });
    },
    engineStart(perfil, quente) { const c = this.carro(); if (c) c.ligar(perfil, quente); },
    engineUpdate(kmh, on, throttle = 0, perfil = 'normal', tele = undefined, chuva = 0) {
      const c = somCarro;
      if (!c) return;
      if (!on) c.desligar();
      else { if (!c.ligado) c.ligar(perfil, true); c.quadro(tele, kmh, chuva); }
    },
    // A posição interpolada dá a direção e o Doppler. O giro vem da
    // velocidade validada que já anima as rodas, sem acelerar em teleporte.
    motorRemoto(id, pos, perfil, velocidade) {
      if (!ctx || !readCam() || !amostras.disponivel(perfil)) return;
      const agora = ctx.currentTime, dx = pos.x - camPos.x, dy = pos.y - camPos.y, dz = pos.z - camPos.z;
      const d = Math.hypot(dx, dy, dz);
      if (!S3.audible('vehicle', d)) return;
      let v = voices.find(v => v.motor?.id === id && v.motor.perfil === perfil && v.freeAt > agora);
      if (v && agora - v.motor.t < 0.03) return;
      if (!v) {
        v = claim(pos, 'vehicle', 0.5);
        if (!v) return;
        const loop = amostras.repetir(perfil, v.input);
        if (!loop) return;
        v.fonte = loop.src;
        v.motor = { id, perfil, ganho: loop.g.gain, t: agora };
      }
      const m = v.motor, giro = S3.clamp01(Math.abs(velocidade) / 32);
      const rotor = perfil === 'heli';
      const tom = (rotor ? 0.94 + 0.09 * giro : 0.76 + 0.7 * giro) * S3.doppler(v.dist, d, agora - m.t);
      const volume = (rotor ? 0.32 : 0.15 + 0.13 * giro) * S3.clamp01((S3.CATS.vehicle.cull - d) / 35);
      const frente = (dx * camFwd.x + dy * camFwd.y + dz * camFwd.z) / Math.max(d, 0.001);
      v.lp.frequency.value = Math.min(S3.backLowpass(frente), 19000 / (1 + d / 33));
      v.dist = d; m.t = agora;
      posicionar(v.panner, pos);
      v.fonte.playbackRate.setTargetAtTime(tom, agora, 0.09);
      // Cada atualização adia o fade e a parada. Vale também em desconexão,
      // morte ou troca de condutor sem um evento explícito de saída.
      m.ganho.cancelScheduledValues(agora);
      m.ganho.setTargetAtTime(volume, agora, 0.045);
      m.ganho.setTargetAtTime(0, agora + 0.23, 0.04);
      v.freeAt = agora + v.dur;
      v.fonte.stop(v.freeAt);
    },
    /* a buzina dos outros: chamada a cada quadro enquanto toca, e se cala sozinha */
    buzinaRemota(id, pos, perfil) {
      if (!ctx || !readCam()) return;
      const agora = ctx.currentTime;
      let v = voices.find(v => v.buzina?.id === id && v.freeAt > agora);
      if (!v) {
        v = claim(pos, 'vehicle', 0.3);
        if (!v) return;
        const g = ctx.createGain(); g.gain.value = 0; g.connect(v.input);
        const c = CORNETAS[perfil] || CORNETAS.normal, f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 2600; f.connect(g);
        const os = c.map(hz => { const o = ctx.createOscillator(), k = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = hz; k.gain.value = 1 / c.length; o.connect(k); k.connect(f); o.start(); return o; });
        v.fonte = { stop: t => { for (const o of os) o.stop(t); } };
        v.buzina = { id, ganho: g.gain };
      }
      posicionar(v.panner, pos);
      const G = v.buzina.ganho;
      G.cancelScheduledValues(agora); G.setTargetAtTime(0.5, agora, 0.012); G.setTargetAtTime(0, agora + 0.15, 0.03);
      v.freeAt = agora + 0.3; v.fonte.stop(v.freeAt);
    },
    heliUpdate(on, lift) {
      if (!ctx) return;
      if (rotor(on ? 0.23 + lift * 0.08 : 0, 0.94 + lift * 0.11, 0.28)) {
        if (heliGain) heliGain.gain.setTargetAtTime(0, ctx.currentTime, 0.18);
        return;
      }
      if (!heliGain && !on) return;
      if (!heliGain) { // whump-whump: ruído modulado por LFO
        const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 120; f.Q.value = 1.3;
        const amp = ctx.createGain(); amp.gain.value = 0.5;
        heliLfo = ctx.createOscillator(); heliLfo.frequency.value = 12;
        const lg = ctx.createGain(); lg.gain.value = 0.5;
        heliLfo.connect(lg); lg.connect(amp.gain);
        heliGain = ctx.createGain(); heliGain.gain.value = 0;
        s.connect(f); f.connect(amp); amp.connect(heliGain); heliGain.connect(BUS.world);
        s.start(); heliLfo.start();
      }
      heliGain.gain.setTargetAtTime(on ? 0.15 + lift * 0.06 : 0, ctx.currentTime, 0.35);
      heliLfo.frequency.setTargetAtTime(on ? 12 + lift * 4 : 8, ctx.currentTime, 0.4);
    },
    musicStart() { // ambiente da partida
      if (!ctx || musicOn) return;
      musicOn = true;
      const r = ctx.createBufferSource(); r.buffer = noiseBuf; r.loop = true;
      const rF = ctx.createBiquadFilter(); rF.type = 'bandpass'; rF.frequency.value = 2800; rF.Q.value = 0.25;
      // low-pass de INTERIOR: aberto (12 kHz) lá fora, ~900 Hz coberto
      rainLp = ctx.createBiquadFilter(); rainLp.type = 'lowpass'; rainLp.frequency.value = 12000;
      rainGain = ctx.createGain(); rainGain.gain.value = 0;
      r.connect(rF); rF.connect(rainGain); rainGain.connect(rainLp); rainLp.connect(ambiente);
      chuva = amostras.camada('rain', rainLp);
      brisa = amostras.camada('wind', rainLp);
      mata = amostras.camada('mata', rainLp);
      grilos = amostras.camada('grilos', rainLp);
      margem = amostras.camada('margem', rainLp);
      bolhas = amostras.camada('submerso', ambiente);
      r.start();
    },
    paisagem(pesos, altura, sobreAgua, escuro) {
      if (!musicOn || !pesos) return;
      noite = escuro;
      acustica.local(rainExposure, pesos.urban || 0);
      const n = S3.natureza(pesos, altura, sobreAgua, noite, rainExposure, rainAmt);
      if (mergulhou !== (sobreAgua < 0)) {
        mergulhou = sobreAgua < 0;
        filtroAgua.frequency.setTargetAtTime(mergulhou ? 670 : Math.min(20000, ctx.sampleRate / 2), ctx.currentTime, 0.042);
      }
      mata(n.mata, 0.96 + 0.1 * vento, 0.72);
      grilos(n.grilos, 1, 0.85);
      margem(n.margem, 0.92 + 0.13 * vento, 0.31);
      bolhas(n.submerso, 1, 0.11);
    },
    musicUpdate() {
      if (!ctx || !musicOn || !rainGain) return;
      // interior: −85% de volume e timbre abafado; transições sem clique
      const nivel = mergulhou ? 0 : rainLevelNow();
      ventoAlvo = mergulhou ? 0 : (0.08 + 0.92 * rainExposure) * vento * vento * 0.037;
      brisa(ventoAlvo, 0.86 + 0.18 * vento, 0.5);
      const comChuva = chuva(nivel, 0.94 + 0.07 * vento, 0.42);
      rainGain.gain.setTargetAtTime(comChuva ? 0 : nivel * 0.45, ctx.currentTime, 0.32);
      rainLp.frequency.setTargetAtTime(900 + 11100 * rainExposure, ctx.currentTime, 0.5);
    },
    // aceita número (compat) OU { intensity, exposure }
    setRain(k) {
      if (typeof k === 'object' && k !== null) {
        vento = S3.clamp01(k.wind || 0);
        rainAmt = S3.clamp01(k.intensity || 0);
        rainExposure = k.exposure === undefined ? 1 : Math.max(0, Math.min(1, k.exposure));
      } else rainAmt = S3.clamp01(k || 0);
    },
    rainLevel: rainLevelNow, // QA: nível-alvo atual da chuva (sem tocar o grafo)
    /* QA: retrato do grafo espacial — nada aqui altera o áudio */
    debugAudio() {
      return {
        ctx: !!ctx,
        samples: amostras?.carregados() || [],
        wind: ventoAlvo,
        ambiente: ambiente?.gain.value,
        voices: voices.length,
        maxVoices: S3.MAX_VOICES,
        panners: voices.length,
        nodes: voices.length * 3,
        hasListener: !!cam,
        hasOccluder: !!occludedFn,
        menuMusic: menuOn,
        active: ctx ? voices.filter(v => v.freeAt > ctx.currentTime).length : 0,
        panningModel: voices.length ? voices[0].panner.panningModel : null,
        distanceModel: voices.length ? voices[0].panner.distanceModel : null,
        lastClaim,
        bichos: ctx ? VB.ativos(portaria, ctx.currentTime) : 0,
        tetoBichos: VB.TETO_BICHO,
        ultimoBicho,
      };
    },
  };
}
