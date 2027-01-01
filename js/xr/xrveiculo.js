/* ================================================================
   SENTADO NO VEÍCULO, EM VR: onde fica o olho e para onde a vista aponta.

   O OLHO fica no banco (js/cabines.js, `OLHO`) e anda com o chassi INTEIRO, no
   mesmo quadro. Antes, no buggy e no esportivo ele ia para o meio do chassi na
   altura do TERRENO, com um quadro de atraso: 50 cm por cima do teto parado,
   36 cm para trás a 80 km/h, e dentro do assoalho quando o carro saía do chão.
   A altura desconta a cabeça de quem ENTRA (sentado ou em pé, o olho cai no
   mesmo lugar), e só nesse instante: depois o corpo manda, 1:1.

   A VISTA ACOMPANHA A CURVA, e o horizonte não inclina. Três modos:
     acompanha  padrão. Ao sentar, a vista vai para a frente do veículo; daí em
                diante gira com ele. É o padrão do Half-Life 2 VR ("In a vehicle
                the camera can keep a fixed horizon, which is the default"): o
                que se trava é inclinação e balanço, não a curva.
     passos     igual, em saltos com piscada. Vale sozinho para quem escolheu o
                giro em passos: quem enjoa de giro contínuo enjoa deste também.
     fixa       nada gira a vista (a letra de D5): é o que havia, e fazer a
                curva deixava o jogador olhando para a janela do lado.
   Preferência `vistaVeiculo`, na mesma chave das outras de VR; `proximo()` é o
   que a linha do painel chama.

   O giro entra em `XR.giro.yaw`, o MESMO acumulador do analógico: quem lê o
   rumo da vista continua lendo um número só, e ao descer a vista fica onde está.
   ================================================================ */
import { criarCabines, OLHO, espiar } from '../cabines.js';
import { criarMotoristas } from '../motorista.js';
import { criarVolanteXR } from './xrvolante.js';
import { criarAssento } from './xrassento.js';
import { CHAVE } from './xrturn.js';

export const MODOS_VISTA = ['acompanha', 'passos', 'fixa'];
export const ROTULOS_VISTA = { acompanha: 'ACOMPANHA', passos: 'EM PASSOS', fixa: 'FIXA' };
const GIRO_MAX = 3.5;        // rad/s: capotando ou rodopiando, a vista alcança depois
const SALTO = 0.35;          // m num quadro: é recentrar, não é o corpo se mexendo
const arruma = a => Math.atan2(Math.sin(a), Math.cos(a));

/* rumo do nariz (+X) no plano; de nariz para o céu não há rumo: devolve null */
export function rumoDe(q) {
  const x = 1 - 2 * (q.y * q.y + q.z * q.z), z = 2 * (q.x * q.z - q.w * q.y);
  return Math.hypot(x, z) < 0.3 ? null : Math.atan2(-z, x);
}

/* A mão do jogador fica parada no ar e o carro arfa: num morro o aro se afasta até
   14 cm dela. O aro cede até CEDE na direção da mão, a mão desenhada sai até FOLGA
   dele, e só o que passar disso aparece como distância entre ela e o controle. */
const CEDE = 0.04, FOLGA = 0.03;
const GIRO_DO_ARO = 4;       // volta do volante por volta da roda: 4 × 0,5 rad = 115° de ponta a ponta

/* QUANDO A VISTA PISCA NO TRANCO. Pancada de frente e pouso forte param a cabine em dois
   quadros: nenhuma mola disfarça isso, e é a aceleração que enjoa. RASPAR não pisca: o
   carro desliza na parede e quem dirige precisa ver a pista. De frente = mais de 45° com a
   parede (raspando a 7,6 m/s contra ela, a 88 km/h, a tela apagava no meio da curva). Pisca
   UMA vez, e só arma de novo com o carro solto por SOLTO segundos: encostado, quicando na
   barra ou pulando de duna em duna, não repete. */
const SOLTO = 1, PISCA = 1.7;    // s; e 1,7 × 80 ms = 0,14 s
export function criarPiscaDoTranco() {
  let presa = false, livre = 0;
  return (E, dt) => {
    const forte = E.pouso > 6 || (E.batida > 7 && E.frente > 0.7);
    if (!presa) { presa = forte; livre = 0; return forte; }
    livre = forte || E.encosta ? 0 : livre + dt;
    if (livre > SOLTO) presa = false;
    return false;
  };
}

export function criarVistaVeiculo({ THREE, camera, XR, carro, heli, state, armazem = null,
  fontes = () => null, tato = null, ocupados = () => null }) {
  const cabines = criarCabines(), motoristas = criarMotoristas(), Volante = criarVolanteXR(), assento = criarAssento(), tranco = criarPiscaDoTranco();
  /* pose do carro no quadro PASSADO: é com ela que casa a pose das mãos, que
     também é do quadro passado. Misturar os dois erra 40 cm a 100 km/h. */
  const antesG = new THREE.Matrix4(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
  const maosV = [0, 1].map(() => ({ ang: NaN, pos: null, fora: new THREE.Vector3(), quat: new THREE.Quaternion(), p: new THREE.Vector3(), w: 0 }));
  const ancora = new THREE.Matrix4(), ancoraI = new THREE.Matrix4(), cede = new THREE.Vector3(), _c = new THREE.Vector3();
  const entrada = [null, null], _e2 = [{}, {}];
  const DA_MAO = [[-1, 0, 0, 0, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, -1, 0, 1, 0]].map(([a, b, c, d, e, f, g, h, i]) =>
    new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(a, b, c), new THREE.Vector3(d, e, f), new THREE.Vector3(g, h, i))));
  let temG = false, ronca = 0, conduzindo = null;
  const alvo = new THREE.Vector3(), _e = new THREE.Euler();
  let quem = null, cabeca = 0, rumo = 0, seguido = 0, antesT = 0, velocidade = 0;
  let antesQ = 0, balanco = 0, descida = 0;        // `descida`: o quanto o nariz aponta para baixo, em rad e sem pressa
  const _d = new THREE.Vector3();
  let lx = 0, lz = 0;                    // o quanto o jogador saiu do banco, no espaço do veículo
  let px = 0, pz = 0, temP = false, tx = 0, tz = 0;

  const guardado = () => { try { return JSON.parse(armazem.getItem(CHAVE)) || {}; } catch { return {}; } };
  let escolhido = guardado().vistaVeiculo;
  function preferir(m) {
    if (!MODOS_VISTA.includes(m)) return;
    escolhido = m;
    try { armazem.setItem(CHAVE, JSON.stringify({ ...guardado(), vistaVeiculo: m })); } catch { /* vale só nesta sessão */ }
  }
  function modo() {
    if (MODOS_VISTA.includes(escolhido)) return escolhido;
    return XR.giro.prefs.modo === 'passos' ? 'passos' : 'acompanha';
  }

  function sentar(grupo, m) {
    quem = grupo; cabeca = camera.position.y; assento.zerar(); balanco = descida = 0;
    lx = lz = seguido = velocidade = 0; temP = false;
    antesT = performance.now();
    const r = rumoDe(grupo.quaternion);
    rumo = r === null ? 0 : r;
    if (m !== 'fixa' && r !== null) {
      const pescoco = _e.setFromQuaternion(camera.quaternion, 'YXZ').y;
      XR.giro.yaw = arruma(r - Math.PI / 2 - pescoco);
    }
    XR.conforto.piscar(3);
  }

  function acompanhar(m) {
    const t = performance.now(), dt = Math.min(0.1, (t - antesT) / 1000);
    if (dt < 1e-3) return;               // segunda chamada do mesmo quadro (recentrar)
    antesT = t;
    const r = rumoDe(quem.quaternion);
    let d = 0;
    if (r !== null) {
      const falta = arruma(r - rumo);
      if (m === 'fixa') rumo = r;
      else if (m === 'passos') {
        const passo = XR.giro.prefs.passo * Math.PI / 180;
        if (Math.abs(falta) >= passo) { d = Math.sign(falta) * passo; XR.conforto.piscar(); }
      } else d = Math.max(-GIRO_MAX * dt, Math.min(GIRO_MAX * dt, falta));
    }
    if (d) { rumo += d; seguido += d; XR.giro.yaw += d; }
    velocidade = m === 'acompanha' ? Math.abs(d) / dt : 0;
  }

  /* O CORPO SENTADO GIRA COM O BANCO. O rig guarda em metros de MUNDO o quanto a
     cabeça saiu do ponto comandado; quem se debruçou para a janela esquerda e fez
     uma curva de 90° ficaria debruçado para o para-brisa. Aqui o mesmo desvio é
     guardado no espaço do veículo. `p` é lido da geometria do rig: onde a cabeça
     está agora, menos o ponto comandado no quadro passado. */
  function debrucar() {
    const g = XR.rig, a = g.rotation.y, c = Math.cos(a), s = Math.sin(a), h = camera.position;
    const nx = g.position.x + h.x * c + h.z * s - tx, nz = g.position.z - h.x * s + h.z * c - tz;
    if (temP && Math.hypot(nx - px, nz - pz) < SALTO) {
      const cs = Math.cos(seguido), sn = Math.sin(seguido), dx = nx - px, dz = nz - pz;
      lx += dx * cs - dz * sn; lz += dx * sn + dz * cs;
    }
    px = nx; pz = nz; temP = true;
  }

  function sair() {
    if (quem) XR.conforto.piscar(3);
    quem = null; velocidade = 0; temG = false;
    if (conduzindo) { motoristas.levantar(conduzindo); conduzindo.maos = null; conduzindo = null; Volante.largar(); }
    cabines.sair();
  }

  /* ---------------- o motorista sou eu, com as minhas mãos ---------------- */
  function conduzir(v, dt) {
    const aro = cabines.aro, F = fontes(), T = v.din.tele;
    if (conduzindo && conduzindo !== v) motoristas.levantar(conduzindo);
    conduzindo = v;
    let gas = 0, freio = 0;
    entrada[0] = entrada[1] = null;
    const c = motoristas.de(v);
    if (temG && c) {
      /* a âncora: o aro no espaço do jogador, que congela enquanto alguém o segura */
      _m2.copy(antesG).invert().multiply(XR.rig.matrixWorld);            // jogador → carro
      if (!Volante.seguro) { ancora.copy(_m2).invert().multiply(c.aro0); ancoraI.copy(ancora).invert(); _c.set(0, 0, 0); }
      else _c.setFromMatrixPosition(ancora).applyMatrix4(_m2).sub(_p.setFromMatrixPosition(c.aro0)).clampLength(0, CEDE);
      cede.lerp(_c, Volante.seguro ? 1 : 1 - Math.exp(-dt * 10));
      motoristas.ceder(v, cabines.ceder(cede));
    }
    for (const f of F ? Array.from(F) : []) {
      const i = f && f.handedness === 'left' ? 0 : f && f.handedness === 'right' ? 1 : -1, g = f && f.gamepad;
      if (i < 0 || !g) continue;
      const gat = g.buttons[0] ? g.buttons[0].value : 0, k = Math.max(0, (gat - 0.06) / 0.94);
      if (i) gas = k; else freio = k;
      const p = XR.punho(f.handedness);
      if (!p || !temG || !c) continue;
      p.updateMatrix();
      _m.copy(antesG).invert().multiply(XR.rig.matrixWorld).multiply(p.matrix).decompose(maosV[i].p, _q, _s);
      maosV[i].quat.copy(_q).multiply(DA_MAO[i]);
      _p.copy(maosV[i].p).applyMatrix4(_m2.copy(c.aroM).invert());
      entrada[i] = Object.assign(_e2[i], { x: _p.x, y: _p.y, z: _p.z, aperta: !!(g.buttons[1] && g.buttons[1].pressed) });
      _p.setFromMatrixPosition(p.matrix).applyMatrix4(ancoraI);
      entrada[i].giro = Math.atan2(_p.y, _p.x);
    }
    const pedido = Volante.quadro(entrada, aro ? aro.r : 0.17, v.steerCur * GIRO_DO_ARO, dt);
    v.maos = { volante: pedido, gas, freio };
    cabines.girar(v.group, Volante.giro);
    Volante.maos.forEach((m, i) => {
      const s = maosV[i];
      s.ang = m.presa ? m.ang : NaN;
      if (m.presa) { const e = entrada[i], r = aro ? aro.r : 0.17; s.fora.set(e.x - Math.cos(m.ang) * r, e.y - Math.sin(m.ang) * r, e.z).clampLength(0, FOLGA); }
      s.pos = entrada[i] && m.perto && !m.presa ? s.p : null;      // chegando perto, a mão desenhada é a sua
      if (m.pegou && tato) tato.emitir('volante', { mao: i ? 'right' : 'left' });
    });
    motoristas.pousar(v, aro, { giro: Volante.giro, gas: T.gas, freio: T.freio, cabeca: false, maos: maosV, dt });
    if (tato) vibrar(v, dt);
  }

  /* O QUE O CARRO DIZ ÀS MÃOS: piso, motor e pneu num pulso curto e fraco por
     vez, e batida e pouso por cima. */
  function vibrar(v, dt) {
    const T = v.din.tele, E = v.eventos;
    if (E.batida) tato.emitir('batida', { forca: E.batida });
    else if (E.pouso) tato.emitir('batida', { forca: E.pouso * 0.7 });
    else if (E.trocou) tato.emitir('marcha', { mao: 'right' });
    if ((ronca -= dt) > 0) return;
    ronca = 0.09;
    tato.emitir('estrada', { aspero: T.chao ? T.piso.aspero : 0, vel: Math.abs(T.vf), rpm: T.rpm, deslize: T.deslize });
  }

  /* OS OUTROS, e eu quando não estou de headset: uma vez por quadro, sempre */
  const sentados = new Set();
  function ocupantes(dt) {
    const C = carro(), fora = ocupados();
    C.vehicles.forEach((v, i) => {
      const eu = state.driving && v === C.atual, tem = !v.destruido && !(eu && XR.presenting) && (eu || !!(fora && fora.has(i)));
      v.outro = tem && !eu;                              // js/car.js inclina e acende o carro dele
      if (!tem) {
        if (sentados.delete(v)) { cabines.ocupar(v.cfg.name, v.group, v.bodyRoot, false); if (v !== conduzindo) motoristas.levantar(v); }
        return;
      }
      const aro = cabines.ocupar(v.cfg.name, v.group, v.bodyRoot, true);
      if (!aro) return;                                  // o modelo ainda não chegou da rede
      sentados.add(v);
      const h = v.remoteHint && v.remoteHint.ttl > 0 ? v.remoteHint : null, T = v.din.tele, vivo = eu || !!v.piloto;   // vivo: a física dele roda aqui
      const alvoG = (vivo ? v.steerCur : h ? h.steer : 0) * GIRO_DO_ARO;
      v.giroVisto = (v.giroVisto || 0) + (alvoG - (v.giroVisto || 0)) * (1 - Math.exp(-dt * 10));
      cabines.girar(v.group, v.giroVisto);
      motoristas.pousar(v, aro, { giro: v.giroVisto, gas: vivo ? T.gas : h && h.speed > 1 ? 0.5 : 0, freio: eu ? T.freio : v.freando ? 1 : 0, pe: !v.aceso, dt });
    });
  }

  /* onde está o olho de quem se senta: ponto do MUNDO, preso ao chassi */
  function banco(out = alvo) {
    if (state.flying) return heli().assentoXR(out);
    const v = carro();
    return out.fromArray(OLHO[v.cfg.name]).add(espiar(v.cfg.name, descida, _d)).applyQuaternion(v.group.quaternion).add(v.group.position);
  }

  /* Uma vez por quadro, DEPOIS da física. Devolve o piso do rig, ou null a pé. */
  function quadro() {
    const voando = state.flying;
    if (!voando && !state.driving) { if (quem) sair(); return null; }
    const v = voando ? null : carro().vehicles.find(x => x.group === carro().group);
    const nome = voando ? 'HELI' : v.cfg.name, grupo = voando ? heli().group : v.group;
    if (!OLHO[nome]) return null;
    const m = modo(), novo = quem !== grupo;
    if (novo) {
      if (!(camera.position.y > 0.4)) return null;      // o aparelho ainda não entregou a pose
      sentar(grupo, m);
    } else { debrucar(); acompanhar(m); }
    cabines.entrar(nome, grupo, v && v.bodyRoot);
    if (v) {
      const t = performance.now(), dq = Math.min(0.05, (t - antesQ) / 1000);
      if (dq > 1e-3) {
        antesQ = t; conduzir(v, dq);
        const q = grupo.quaternion;                       // -y do nariz (+X)
        descida += (Math.asin(Math.max(-1, Math.min(1, -2 * (q.x * q.y + q.w * q.z)))) - descida) * (1 - Math.exp(-dq * 2));
        balanco = assento.quadro(banco().y, dq);
        if (tranco(v.eventos, dq)) XR.conforto.piscar(PISCA);
      }
      cabines.velocidade(carro().speedKmh(), null, v.din.tele);
      antesG.compose(v.group.position, v.group.quaternion, v.group.scale); temG = true;
    }
    else { const h = heli(); cabines.velocidade(Math.hypot(h.vel.x, h.vel.z) * 3.6, h.altura(), null, h.vel.y); }
    banco();
    alvo.y += (v ? balanco : 0) - cabeca;
    const c = Math.cos(seguido), s = Math.sin(seguido);
    if (temP) { alvo.x += lx * c + lz * s - px; alvo.z += -lx * s + lz * c - pz; }
    tx = alvo.x; tz = alvo.z;
    return alvo;
  }

  /* A PRIMEIRA VEZ QUE ALGUÉM SENTA montava corpo, cabine e lentes no mesmo quadro
     (33 + 14 + 39 ms), até quando era outro jogador no meio da partida. Aqui sai
     uma fatia por chamada, com o carro vazio. Devolve o grupo que ficou pronto, para
     o prewarm compilar o material dele. */
  const prontos = new Set();
  let preparado = false;   // os carros; o helicóptero não vem da rede e vai primeiro
  /* a cabine do helicóptero só serve a quem PILOTA, e só se pilota sentado nela no headset: sem headset à
     mão (`doHeadset`) eram 5 malhas, 14 mil vértices e uma textura no menu do celular para ninguém */
  function preparar(doHeadset = false) {
    const H = doHeadset && heli();
    if (H && cabines.preparar('HELI', H.group, null)) return H.group;
    if (preparado || motoristas.feitio()) return null;
    const V = carro().vehicles;
    for (const v of V) {
      if (prontos.has(v) || v.modelStatus !== 'ready' || !v.bodyRoot) continue;
      const n = v.cfg.name;
      if (cabines.preparar(n, v.group, v.bodyRoot) || motoristas.preparar(v, cabines.aroDe(v.group)) || carro().prepararLentes(v)) return null;
      prontos.add(v);
      preparado = prontos.size === V.length;
      return v.group;
    }
    return null;
  }

  return {
    preparar, get preparado() { return preparado; },
    quadro, sair, banco, ocupantes, motoristas, cabines, volante: Volante,
    /* RECENTRAR: o próximo quadro senta de novo, de frente */
    recentrar() { quem = null; },
    get velocidade() { return velocidade; },   // rad/s, para a vinheta
    get modo() { return modo(); },
    preferir,
    proximo() { preferir(MODOS_VISTA[(MODOS_VISTA.indexOf(modo()) + 1) % MODOS_VISTA.length]); },
  };
}
