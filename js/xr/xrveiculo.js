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
import { criarCabines, OLHO } from '../cabines.js';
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

export function criarVistaVeiculo({ THREE, camera, XR, carro, heli, state, csmMat, armazem = null }) {
  const cabines = criarCabines({ csmMat });
  const alvo = new THREE.Vector3(), _e = new THREE.Euler();
  let quem = null, cabeca = 0, rumo = 0, seguido = 0, antesT = 0, velocidade = 0;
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
    quem = grupo; cabeca = camera.position.y;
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
    quem = null; velocidade = 0;
    cabines.sair();
  }

  /* onde está o olho de quem se senta: ponto do MUNDO, preso ao chassi */
  function banco(out = alvo) {
    if (state.flying) return heli().assentoXR(out);
    const v = carro();
    return out.fromArray(OLHO[v.cfg.name]).applyQuaternion(v.group.quaternion).add(v.group.position);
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
    if (v) { cabines.volante(v.steerCur); cabines.velocidade(carro().speedKmh()); }
    else { const h = heli(); cabines.velocidade(Math.hypot(h.vel.x, h.vel.z) * 3.6, h.altura()); }
    banco();
    alvo.y -= cabeca;
    const c = Math.cos(seguido), s = Math.sin(seguido);
    if (temP) { alvo.x += lx * c + lz * s - px; alvo.z += -lx * s + lz * c - pz; }
    tx = alvo.x; tz = alvo.z;
    return alvo;
  }

  return {
    quadro, sair, banco,
    /* RECENTRAR: o próximo quadro senta de novo, de frente */
    recentrar() { quem = null; },
    get velocidade() { return velocidade; },   // rad/s, para a vinheta
    get modo() { return modo(); },
    preferir,
    proximo() { preferir(MODOS_VISTA[(MODOS_VISTA.indexOf(modo()) + 1) % MODOS_VISTA.length]); },
  };
}
