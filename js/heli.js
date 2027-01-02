//# allFunctionsCalledOnLoad
/* ================================================================
   HELICÓPTERO — voo arcade no topo da TORRE NEXUS
   ================================================================ */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TIPOS, apoioDoHeli, alturaDoHeliSolto, heliSoltoBate, heliSoltoPousou } from './veiculo-vida.js';
import { OLHO } from './cabines.js';
import { comEstrago } from './estrago.js';

export function createHeli(deps) {
  const { CFG, clamp, damp, _v1, groundAt, SFX, scene, camera, csmMat, Structures, ui, centerMsg, state, keys, mouse, player, chaseCamPos,
    isMobile = false,
    /* o nome do controle que faz `acao` no aparelho em uso, e qual aparelho é
       (js/primeirospassos.js, `controle`): a dica cita a tecla que o jogador
       escolheu, o botão da tela ou o do Touch */
    controle = acao => ({ mover: 'WASD', jump: 'ESPAÇO', crouch: 'CTRL' }[acao] || ''), aparelho = () => (isMobile ? 'toque' : 'pc'),
    getMove = () => null,
    /* chamado a cada ENTRADA e SAÍDA (game.js: solta o toque — C10). Aqui e
       não em quem chama: a saída pelo USAR vem de js/interact.js direto em
       `exit()`, sem passar pelo `tryToggleCar` do game.js. */
    aoTrocar = () => {}, nivelDaAgua = -Infinity,
    /* o que o helicóptero pilotado encontra voando baixo (js/obstaculos.js), e o tranco da batida */
    obstaclesNear = () => [], heightAt = groundAt, tremer = () => {},
    /* na partida online a descida sem piloto é do SERVIDOR, que conta o relógio da parede: o do jogo fica para trás
       abaixo de 20 quadros por segundo (o passo vai a 0,05 s no máximo) */
    online = () => typeof window !== 'undefined' && !!window.__BR_active } = deps;
  const group = new THREE.Group();
  /* O ESTRAGO (js/estrago.js): o que a vida perdeu aparece na lataria e trinca o vidro, pela regra dos carros. No headset as
     peças opacas vão para o lote do cenário (js/lotecena.js), que dá o estrago a toda peça: a marca `loteCsm` as mantém na
     família do CSM, a mesma de antes */
  const comLataria = (m, vidro) => {
    const antes = m.onBeforeCompile;
    m.onBeforeCompile = function (sh, r) { if (antes) antes.call(this, sh, r); comEstrago(sh, vidro); };
    m.customProgramCacheKey = vidro ? () => 'heliVidro' : () => 'heliLataria';
    if (!vidro) m.userData.loteCsm = true;
    return m;
  };
  const body = comLataria(csmMat(new THREE.MeshStandardMaterial({ color: 0x2b5e8c, metalness: 0.5, roughness: 0.3 })), false);
  const dark = comLataria(csmMat(new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.6 })), false);
  const glassH = comLataria(new THREE.MeshStandardMaterial({ color: 0xa8d8f0, metalness: 0.85, roughness: 0.08, transparent: true, opacity: 0.6 }), true);
  function hp(geo, mat, x, y, z, o = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    m.castShadow = true;
    group.add(m); return m;
  }
  hp(new RoundedBoxGeometry(3.1, 1.5, 1.6, 3, 0.5), body, 0.2, 1.15, 0);                   // fuselagem
  hp(new RoundedBoxGeometry(0.9, 1.1, 1.4, 3, 0.4), glassH, 1.6, 1.2, 0);                  // cabine de vidro
  hp(new THREE.CylinderGeometry(0.16, 0.3, 2.6, 10), body, -2.2, 1.45, 0, { rz: Math.PI / 2 }); // cauda
  hp(new RoundedBoxGeometry(0.5, 0.9, 0.12, 2, 0.05), body, -3.4, 1.8, 0);                 // leme
  const trotor = hp(new RoundedBoxGeometry(0.08, 1.1, 0.1, 1, 0.03), dark, -3.45, 1.8, 0.12);
  hp(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8), dark, 0.4, 0.18, 0.78, { rz: Math.PI / 2 }); // esquis
  hp(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8), dark, 0.4, 0.18, -0.78, { rz: Math.PI / 2 });
  for (const sx of [-0.5, 1.1]) for (const sz of [0.7, -0.7])
    hp(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 6), dark, sx, 0.55, sz, { rx: sz > 0 ? 0.4 : -0.4 });
  hp(new THREE.CylinderGeometry(0.09, 0.12, 0.5, 8), dark, 0.2, 2.05, 0);                  // mastro
  const rotor = new THREE.Group();
  rotor.position.set(0.2, 2.3, 0);
  const blade = new RoundedBoxGeometry(5.6, 0.045, 0.32, 1, 0.02);
  const b1 = new THREE.Mesh(blade, dark), b2 = new THREE.Mesh(blade, dark);
  b2.rotation.y = Math.PI / 2;
  rotor.add(b1, b2);
  group.add(rotor);
  const hs = Structures.heliSpot;
  group.position.set(hs.x, hs.y + 0.05, hs.z);
  scene.add(group);

  const vel = new THREE.Vector3();
  let yaw = 0, pitchK = 0, rollK = 0, rotorSpd = 0;
  let remoteReady = false, remoteSpeed = 0, remotePoseT = 0;
  const MAX_PITCH = 32 * Math.PI / 180, MAX_ROLL = 32 * Math.PI / 180;

  function atitude(fwdIn, yawIn, speed, forwardSpeed, dt) {
    // Aceleração baixa o nariz; inércia sem comando produz a arfagem de
    // frenagem. Curva banca conforme velocidade; guinada parada nivela.
    const pitch = clamp(MAX_PITCH * fwdIn - 8 * Math.PI / 180 * forwardSpeed / 27, -MAX_PITCH, MAX_PITCH);
    pitchK = damp(pitchK, pitch, 6, dt);
    rollK = damp(rollK, -MAX_ROLL * yawIn * clamp(speed / 27, 0, 1) * Math.sign(forwardSpeed), 6, dt);
    // Guinada primeiro, depois atitude nos eixos LOCAIS da fuselagem.
    group.rotation.set(rollK, yaw, -pitchK, 'YXZ');
  }

  /* SEM PILOTO, DESCE (js/veiculo-vida.js HELI_SOLTO, a mesma conta do servidor e dos bots):
     `s` conta o tempo de JOGO desde que ficou sem piloto — pausa não desce. Online, o da parede (`online`, acima) */
  const solto = { ativo: false, y0: 0, s: 0, t0: 0, apoio: 0, bate: false, x: 0, y: 0, z: 0 };
  function largar(v, s0) {
    const p = group.position;
    solto.ativo = true; solto.y0 = p.y; solto.s = s0; solto.t0 = performance.now() / 1000 - s0; solto.x = p.x; solto.y = p.y; solto.z = p.z;
    solto.apoio = apoioDoHeli(groundAt(p.x, p.z, p.y), nivelDaAgua);
    solto.bate = heliSoltoBate(p.y, v, solto.apoio);
  }
  function descer(dt) {
    const p = group.position;
    // alguém o pôs em outro lugar (o reinício do solo, o teste): a descida era de lá
    if (p.x !== solto.x || p.z !== solto.z || p.y !== solto.y) { solto.ativo = false; return; }
    solto.s = online() ? performance.now() / 1000 - solto.t0 : solto.s + dt;
    p.y = solto.y = alturaDoHeliSolto(solto.y0, solto.s, solto.apoio);
    if (!heliSoltoPousou(group.position.y, solto.apoio)) return;
    solto.ativo = false;
    if (solto.bate && api.aoBater) api.aoBater();   // js/veiculos.js: no solo explode; online, quem diz é o servidor
  }
  function setRemotePose(pos, heading, dt, motion) {
    if (state.flying || !(dt > 0) || !Number.isFinite(heading)) return;
    solto.ativo = false;
    const dx = pos.x - group.position.x, dz = pos.z - group.position.z;
    const forward = (dx * Math.cos(heading) - dz * Math.sin(heading)) / dt;
    const measured = clamp(motion ? motion.speed : forward, -27, 27);
    const previous = remoteSpeed;
    remoteSpeed = remoteReady ? damp(remoteSpeed, measured, 8, dt) : 0;
    const accel = (remoteSpeed - previous) / dt;
    const input = clamp((remoteSpeed + accel / 1.8) / 27, -1, 1);
    const turn = motion ? motion.turn
      : remoteReady ? Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw)) / dt : 0;
    yaw = heading;
    atitude(input, clamp(turn / 1.4, -1, 1), Math.abs(remoteSpeed), remoteSpeed, dt);
    group.position.copy(pos);
    remoteReady = true;
    remotePoseT = 0.5;
  }

  /* ================================================================
     O ASSENTO DO PILOTO, para o RIG DE VR.

     No monitor quem desenha a cena voando é a câmera de PERSEGUIÇÃO
     (`carCameraUpdate`, em game.js), e `player.pos` é só o ponto que
     recentra grama e chunks — por isso o `update()` abaixo pode escrevê-lo
     na COTA DO TERRENO debaixo do helicóptero sem que ninguém veja.

     Em XR não existe câmera de perseguição: o rig VAI para onde o jogo
     mandar, e mandar `player.pos` põe o jogador de headset NO CHÃO vendo o
     helicóptero subir sem ele. Medido: helicóptero a 22,54 m, olho a
     2,85 m — 20,95 m fora da cabine desenhada, voando.

     ESTE GETTER NÃO TOCA EM `player.pos` DE PROPÓSITO. Aquele número é
     lido por muita coisa que nada tem a ver com a cabeça do jogador — a
     mira dos inimigos, o dano da zona, o estado mandado ao servidor (que
     tem anti-teleporte) — e levá-lo a 130 m de altura mudaria o jogo do
     MONITOR para consertar o headset. O rig ganha uma fonte própria; o
     resto do jogo continua lendo o que sempre leu.

     É O PONTO DO OLHO (`OLHO.HELI`, js/cabines.js), não o piso: parafusado na
     fuselagem, gira com guinada, rolagem e arfagem. Com o piso no assento e a
     cabeça sempre na vertical dele, baixar o nariz 32° tirava o olho 0,7 m de
     dentro da cabine. Quem desconta a altura da cabeça é js/xr/xrveiculo.js. */
  const ASSENTO = new THREE.Vector3().fromArray(OLHO.HELI);
  const _assento = new THREE.Vector3();
  function assentoXR(out) {
    return (out || _assento).copy(ASSENTO)
      .applyQuaternion(group.quaternion).add(group.position);
  }

  function tryEnter() {
    if (api.destruido) return false;
    if (player.pos.distanceTo(group.position) > 5) return false;
    if (window.__BR_heliTaken) { centerMsg('Helicóptero ocupado!', 1400, { canal: 'botao' }); return false; }
    state.flying = true;
    solto.ativo = false;
    vel.set(0, 0, 0);   // a velocidade de quem pilotou antes não volta (12,3 m em 1 s sem comando)
    yaw = group.rotation.y;
    pitchK = -group.rotation.z;
    rollK = group.rotation.x;
    remoteReady = false;
    remotePoseT = 0;
    ui.speedo.style.display = 'block';
    // munição continua visível: dá pra atirar da porta do helicóptero
    mouse.shooting = false; mouse.aiming = false;
    SFX.carDoor();
    chaseCamPos.copy(camera.position);
    // celular: ⇧/⇩ são os botões de pular/agachar, que emitem o mesmo Space/Ctrl
    centerMsg({
      toque: 'Analógico voa · arrasto direito mira · ⇧/⇩ altura',
      quest: `${controle('mover')}: voa · ${controle('jump')}: sobe · ANALÓGICO DIR. ↓: desce`,
    }[aparelho()] || `${controle('mover')} voa · mouse mira · ${controle('jump')}/${controle('crouch')} altura`, 3500);
    aoTrocar(true);   // entrando: o analógico já voa (decisão do dono)
    return true;
  }
  /* SAIR pelo lado que tem espaço (js/saida-veiculo.js, via js/veiculos.js `ondeSair`):
     sem espaço, fica no banco — no telhado, a porta da borda não larga ninguém no ar */
  function exit(forcar = false) {
    const s = api.ondeSair ? api.ondeSair(forcar) : null;
    if (api.ondeSair && !s) { centerMsg('Sem espaço para sair por aqui', 1400, { canal: 'botao' }); return false; }
    state.flying = false;
    if (s) player.pos.set(s.x, s.y, s.z);
    else {
      _v1.set(0, 0, -2.6).applyQuaternion(group.quaternion).add(group.position);
      player.pos.set(_v1.x, Math.max(groundAt(_v1.x, _v1.z, group.position.y + 1), group.position.y - 0.6), _v1.z);
    }
    player.vel.set(0, 0, 0);
    largar(Math.hypot(vel.x, vel.y, vel.z), 0);
    vel.set(0, 0, 0);
    ui.speedo.style.display = 'none';
    ui.ammoWrap.style.display = '';
    SFX.carDoor();
    aoTrocar();
    return true;
  }
  function update(dt, t) {
    /* SEM REDE PILOTANDO (br-game.js `mudo`: o meu `state` parado, rede caída): para o servidor
       e para os outros ninguém o pilota, e ele desce (HELI_SOLTO). A tela do piloto faz a mesma conta: seguir voando
       era voar para um lugar de onde a volta o puxaria (163 m, medido) */
    const mudo = state.flying && api.semRede;
    const on = state.flying && !state.paused && !mudo;
    rotorSpd = damp(rotorSpd, on ? 26 : 1.2, 1.6, dt);
    rotor.rotation.y += rotorSpd * dt;
    trotor.rotation.x += rotorSpd * 3 * dt;
    if (on) {
      const move = getMove();
      const fwdIn = move && move.active ? clamp(move.py, -1, 1)
        : (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
      const yawIn = move && move.active ? -clamp(move.px, -1, 1)
        : (keys['KeyA'] ? 1 : 0) - (keys['KeyD'] ? 1 : 0);
      yaw += yawIn * 1.4 * dt;
      const fx = Math.cos(yaw), fz = -Math.sin(yaw); // nariz = +X girado
      vel.x = damp(vel.x, fx * fwdIn * 27, 1.8, dt);
      vel.z = damp(vel.z, fz * fwdIn * 27, 1.8, dt);
      /* vida em zero (js/veiculos.js): sem sustentação — desce, e o piloto
         ainda manobra na horizontal ("The pilot can still move in any
         horizontal direction when the Choppa is falling", Fortnite) */
      const vyT = api.semSustentacao ? -9
        : keys['Space'] ? 8 : (keys['ControlLeft'] || keys['ControlRight']) ? -7 : 0;
      vel.y = damp(vel.y, vyT, 3, dt);
      group.position.addScaledVector(vel, dt);
      const lim = CFG.WORLD_SIZE * 0.49;
      group.position.x = clamp(group.position.x, -lim, lim);
      group.position.z = clamp(group.position.z, -lim, lim);
      group.position.y = Math.min(group.position.y, 130);
      if (vel.y > 0) baterNoTeto();
      const minY = embaixo() + TREM;   // o chão, o telhado ou a água do lago
      if (group.position.y < minY) { group.position.y = minY; vel.y = Math.max(0, vel.y); }
      const x0 = group.position.x, z0 = group.position.z;
      baterNosObstaculos();
      Structures.collide(group.position, 2.3, 2.2); // prédios/muros barram o heli
      frearNoEmpurrao(group.position.x - x0, group.position.z - z0);
      atitude(fwdIn, yawIn, Math.hypot(vel.x, vel.z), vel.x * fx + vel.z * fz, dt);
      // player acompanha (recentra grama/chunks)
      player.pos.set(group.position.x, groundAt(group.position.x, group.position.z, group.position.y), group.position.z);
      player.vel.set(0, 0, 0);
      ui.speedVal.textContent = Math.round(Math.hypot(vel.x, vel.z) * 3.6);
      SFX.heliUpdate(true, keys['Space'] ? 1 : 0.45);
    } else {
      SFX.heliUpdate(false, 0);
      if (mudo) {
        if (!solto.ativo && !api.destruido && !heliSoltoPousou(group.position.y, embaixo())) largar(Math.hypot(vel.x, vel.y, vel.z), 0);
        vel.set(0, 0, 0);
        if (solto.ativo && !api.destruido) descer(dt);
        player.pos.set(group.position.x, groundAt(group.position.x, group.position.z, group.position.y), group.position.z);
      } else if (!state.paused) {
        remotePoseT = Math.max(0, remotePoseT - dt);
        if (remotePoseT === 0) {
          // o piloto de outra tela parou de mandar a pose: 0,5 s atrás ficou sem piloto (o servidor conta dali)
          if (remoteReady && !api.destruido) largar(Math.abs(remoteSpeed), 0.5);
          remoteReady = false;
          yaw = group.rotation.y;
          atitude(0, 0, 0, 0, dt);
        }
        if (solto.ativo && !api.destruido) descer(dt);
      }
      if (!mudo) empurrarDaFuselagem();
    }
  }
  const embaixo = () => apoioDoHeli(groundAt(group.position.x, group.position.z, group.position.y), nivelDaAgua);
  /* TRONCO, PEDRA, CACTO, TENDA E POSTE SEGURAM O HELICÓPTERO, cada um na altura DESENHADA dele: a
     pedra e o cacto têm a malha; a fatia de tronco, que para a bala só até 3,4 m do chão, aqui segue
     até a copa. Ele só batia em parede, e voando baixo atravessava a mata. Malha comprida que é só da
     bala (telhado, guarda-corpo, placa) fica de fora: o círculo dela seria uma parede no ar. */
  const RAIO = 1.7, ALTURA = 2.35, COPA_M = 3, TREM = 0.55, DEGRAU = 0.7;   // TREM: do esqui à origem do grupo
  function topoDo(o) {
    if (o.sourceId === 'tree') return o.y1 > heightAt(o.x, o.z) + 3 ? o.y1 + COPA_M : o.y1;
    if (o.malha) return o.sourceId === 'rock' || o.sourceId === 'cactus' ? o.y1 : null;
    if (o.corpo === false) return null;
    if (o.bala === false) return o.y1 - o.y0 > 3 ? o.y1 : null;       // o círculo do corpo a pé: só o poste conta
    return Number.isFinite(o.corpoAte) ? o.corpoAte : Number.isFinite(o.y1) ? o.y1 : heightAt(o.x, o.z) + 3.4;
  }
  function baterNosObstaculos() {
    const p = group.position;
    for (const o of obstaclesNear(p.x, p.z)) {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), min = o.r + RAIO;
      if (d >= min) continue;
      const topo = topoDo(o);
      if (topo === null || p.y >= topo + TREM || (Number.isFinite(o.y0) && p.y + ALTURA < o.y0)) continue;
      const fundo = topo + TREM - p.y;
      if (vel.y <= 0 && fundo < DEGRAU && fundo < min - d) { p.y += fundo; vel.y = 0; continue; }   // desceu em cima: pousa
      const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0;
      p.x = o.x + ux * min; p.z = o.z + uz * min;
    }
  }
  /* a laje por cima (a cobertura do posto): o rotor para nela. `api.teto` é a reta para cima, de js/veiculos.js */
  const CIMA = new THREE.Vector3(0, 1, 0);
  function baterNoTeto() {
    if (!api.teto) return;
    const p = group.position, livre = api.teto(p, CIMA, ALTURA);
    if (livre < ALTURA) { p.y -= Math.min(0.3, ALTURA - livre); vel.y = 0; }
  }
  /* o mundo empurrou (dx, dz): a velocidade contra ele morre e o resto desliza. Sem isto o helicóptero
     ficava colado na parede a 97 km/h no velocímetro, e saía disparado quando ela acabava */
  function frearNoEmpurrao(dx, dz) {
    const e = Math.hypot(dx, dz);
    if (e < 1e-4) return;
    const contra = (vel.x * dx + vel.z * dz) / e;
    if (contra >= 0) return;
    vel.x -= dx / e * contra; vel.z -= dz / e * contra;
    if (contra < -4) tremer(Math.min(0.45, -contra * 0.02));
  }
  /* O CORPO NÃO ENTRA NA FUSELAGEM. Desde que o helicóptero inteiro segura
     bala (js/veiculo-vida.js), ficar DENTRO dele seria esconderijo, não
     cobertura: a bala e a visada param na lataria e quem está lá dentro fica
     imune até a vida acabar. O carro já empurra o jogador (game.js, círculo
     do chassi); o helicóptero não tinha colisão nenhuma com o corpo. Aqui ele
     empurra para fora das MESMAS caixas que seguram a bala, pela face mais
     perto, no plano — quem está em cima (pé acima do teto) não é empurrado. */
  const ALTURA_CORPO = 1.7;
  function empurrarDaFuselagem() {
    if (state.flying || api.destruido || !player || !player.pos) return;
    const r = player.radius || 0.42;
    const c = Math.cos(group.rotation.y), s = Math.sin(group.rotation.y);
    for (const cx of TIPOS.heli.caixas) {
      if (player.pos.y + ALTURA_CORPO < group.position.y + cx.min[1] || player.pos.y >= group.position.y + cx.max[1] - 0.12) continue;
      const dx = player.pos.x - group.position.x, dz = player.pos.z - group.position.z;
      let lx = dx * c - dz * s, lz = dx * s + dz * c;
      const x0 = cx.min[0] - r, x1 = cx.max[0] + r, z0 = cx.min[2] - r, z1 = cx.max[2] + r;
      if (lx <= x0 || lx >= x1 || lz <= z0 || lz >= z1) continue;
      const saida = Math.min(lx - x0, x1 - lx, lz - z0, z1 - lz);
      if (saida === lx - x0) lx = x0; else if (saida === x1 - lx) lx = x1;
      else if (saida === lz - z0) lz = z0; else lz = z1;
      player.pos.x = group.position.x + lx * c + lz * s;
      player.pos.z = group.position.z - lx * s + lz * c;
    }
  }
  /* o MESMO teste do empurrão, sem empurrar: quão FUNDO um corpo de raio r
     com o pé em (x, y, z) está na fuselagem — o quanto o empurrão o moveria
     (0 = fora). O puxão do canhão confere o caminho por ela: barra se ENTRA
     mais fundo do que o jogador já está. Dentro/fora não basta: o corpo
     empurrado fica na face exata, e o arredondamento da rotação o deixa
     1 ulp dentro ou fora (laudo 1ae1a81, [NC] 1). */
  function profundidadeNaFuselagem(x, y, z, r = 0.42) {
    if (state.flying || api.destruido) return 0;
    const c = Math.cos(group.rotation.y), s = Math.sin(group.rotation.y);
    const dx = x - group.position.x, dz = z - group.position.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    let fundo = 0;
    for (const cx of TIPOS.heli.caixas) {
      if (y + ALTURA_CORPO < group.position.y + cx.min[1] || y >= group.position.y + cx.max[1] - 0.12) continue;
      const x0 = cx.min[0] - r, x1 = cx.max[0] + r, z0 = cx.min[2] - r, z1 = cx.max[2] + r;
      if (lx <= x0 || lx >= x1 || lz <= z0 || lz >= z1) continue;
      fundo = Math.max(fundo, Math.min(lx - x0, x1 - lx, lz - z0, z1 - lz));
    }
    return fundo;
  }
  /* EXPLODIU: some do mundo. O grupo desce para longe — o prompt de PILOTAR
     (js/interact.js, js/xr/xrinteract.js) mede distância até ele. */
  function remover() {
    api.destruido = true;
    solto.ativo = false;
    api.semSustentacao = true;
    group.visible = false;
    group.position.y = -5000;
    vel.set(0, 0, 0);
  }
  /* QUEM ENTRA NO MEIO da partida online: a pose que o servidor tem (a do último piloto; js/veiculos.js `assentar`).
     Sem ela o helicóptero ficava no heliponto, a 114 m de onde os outros o viam. No ar, desce pela conta de sempre:
     o servidor já o desce a 6 m/s dali (HELI_SOLTO), desde a hora do `init` (`idadeS` atrás: o boot do mundo) */
  function assentar(x, y, z, ry, idadeS = 0) {
    if (state.flying || api.destruido || ![x, y, z, ry].every(Number.isFinite)) return;
    group.position.set(x, y, z);
    yaw = ry; pitchK = 0; rollK = 0;
    group.rotation.set(0, ry, 0, 'YXZ');
    vel.set(0, 0, 0); remoteReady = false; remotePoseT = 0; solto.ativo = false;
    if (!heliSoltoPousou(y, embaixo())) largar(0, Math.max(0, +idadeS || 0));
  }
  /* DE VOLTA DA QUEDA pilotando (js/veiculos.js `reencaixar`): onde o servidor o deixou enquanto a rede estava fora */
  function reencaixar(x, y, z, ry) {
    if (api.destruido || ![x, y, z, ry].every(Number.isFinite)) return false;
    group.position.set(x, y, z); yaw = ry; group.rotation.y = ry;
    vel.set(0, 0, 0); remoteReady = false; remotePoseT = 0; solto.ativo = false;
    return true;
  }
  /* solo, JOGAR DE NOVO: de volta ao heliponto (a pose vem do reset) */
  function restaurar() {
    api.destruido = false;
    solto.ativo = false;
    api.semSustentacao = false;
    group.visible = true;
    if (group.position.y < -1000) group.position.set(hs.x, hs.y + 0.05, hs.z);
  }
  const api = { group, update, tryEnter, exit, assentoXR, remover, restaurar, assentar, reencaixar, profundidadeNaFuselagem, setRemotePose,
    destruido: false, semSustentacao: false, semRede: false, ondeSair: null, aoBater: null, teto: null, get vel() { return vel; },
    get semPilotoDescendo() { return solto.ativo; },
    /* metros do trem de pouso até o que há embaixo (telhado e água inclusive) */
    altura: () => Math.max(0, group.position.y - embaixo() - 0.55) };
  return api;
}
