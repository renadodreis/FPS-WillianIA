//# allFunctionsCalledOnLoad
/* ================================================================
   SAIR E ENTRAR DE VEÍCULO — a regra única do carro e do helicóptero.

   A saída era um ponto fixo 2,6 m à esquerda do banco, sem olhar o mundo:
   junto de parede fina o jogador saía do OUTRO lado dela (27 de 27 casos no
   laudo de armas: a parede de 0,22 m da loja do posto e as muretas de
   0,30 m), ao lado de parede nascia 0,2 m dentro dela, e o helicóptero
   pousado num telhado largava o jogador fora da borda (2 de 12 telhados,
   quedas de 15,3 e 12,4 m). A entrada media só a distância: embarcava-se no
   carro do lado de fora da loja e, do 10º andar da Torre, no helicóptero do
   terraço, através da laje.

   Agora a saída procura, nesta ordem, a esquerda, a direita, trás e frente
   (perto e um passo mais longe), e aceita o primeiro ponto em que:
     • a reta do banco até ele, nas alturas de canela, cintura e peito, não
       cruza nada que segure o corpo ou a bala (parede, guarda-corpo,
       tronco, outro veículo);
     • o corpo inteiro cabe ali (fora de parede, árvore, pedra, veículo e
       GENTE: o frentista no bico do lado da porta recebia o jogador 0,63 m
       dele, um corpo dentro do outro; `gente` só existe no solo);
     • com o veículo no chão (ou pairando baixo), há chão a até 1,6 m do piso
       dele — sair de um telhado não é cair dele. No ar, sair é pular, como
       sempre foi.
   Nada serve: no aperto o jogador fica sentado ("sem espaço para sair") e só
   o veículo em chamas o põe em cima da lataria. E debaixo da rocha do vulcão
   (o carro roda no relevo, que passa por dentro dela) se sai por cima, na
   rocha desenhada: ali toda reta do banco bate em pedra e ele ficava preso.

   Embarcar pede o pé a até 2,2 m do piso do veículo e a visada livre do
   peito até a lataria. É a mesma conta na tela, no headset (o letreiro do X
   lê o mesmo `current()` de js/interact.js) e no servidor (server.js).

   Puro: sem three, sem DOM. O mundo chega por `criarMundoDaSaida` (cliente)
   ou por funções equivalentes (servidor).
   ================================================================ */
import { TIPOS, distanciaAoVeiculo } from './veiculo-vida.js';

export const CORPO_R = 0.42, CORPO_H = 1.7;     // o colisor do jogador (game.js)
export const DESNIVEL_EMBARQUE = 2.2;           // m entre o pé e o piso do veículo
export const DEGRAU_SAIDA = 1.6;                // chão da saída até 1,6 m do piso do veículo
export const NO_AR_M = 3;                       // o veículo mais alto que isso sobre o chão: sair é pular
const FOLGA = 0.12;                             // da lataria ao corpo
const MAIS_LONGE = 0.7;                         // a segunda tentativa de cada lado
const ALTURAS = [0.35, 0.9, 1.5];               // canela, cintura e peito: as retas do banco até a saída
const PEITO = 1.2;
export const GENTE_R = 0.32;                    // o corpo de quem anda a pé (js/civis.js, `como.r`)

/* o banco de cada tipo, no referencial do chassi: o OLHO de js/cabines.js (que importa three e não
   entra no servidor; test/saida-veiculo confere que são os mesmos números) */
export const BANCO = Object.freeze({ buggy: [0.15, 0.36, -0.33], esportivo: [-0.32, 0.36, -0.33], caminhao: [0.55, 1.32, -0.2], heli: [1.42, 1.3, 0] });

/* a guinada da pose (a frente do chassi é +X, convenção do three e de js/car.js) */
export function yawDe(q) {
  const fx = 1 - 2 * (q.y * q.y + q.z * q.z), fz = 2 * (q.x * q.z - q.w * q.y);
  return Math.atan2(-fz, fx);
}

/* o piso, o meio e o topo do veículo — o que a entrada mede */
export function pontosDoVeiculo(pose, tipo) {
  const T = TIPOS[tipo], cx = T.caixas[0];
  return {
    piso: pose.y + T.casco.min[1],
    centro: { x: pose.x, y: pose.y + (cx.min[1] + cx.max[1]) / 2, z: pose.z },
    topo: { x: pose.x, y: pose.y + cx.max[1] - 0.1, z: pose.z },
  };
}

/* ENTRAR: o pé perto do piso e a visada livre do peito ao veículo (ao meio
   OU ao topo: por cima da mureta baixa se alcança o carro).
   `bloqueia(a, b)`: a reta a→b bate em algo (sem contar o próprio veículo). */
export function alcancaVeiculo(pe, pose, tipo, bloqueia) {
  const { piso, centro, topo } = pontosDoVeiculo(pose, tipo);
  if (Math.abs(pe.y - piso) > DESNIVEL_EMBARQUE) return false;
  const peito = { x: pe.x, y: pe.y + PEITO, z: pe.z };
  return !bloqueia(peito, centro) || !bloqueia(peito, topo);
}

/* SAIR. `pose` {x, y, z, q} (a do grupo desenhado), `tipo` de js/veiculo-vida.js.
   `mundo`: { chao(x, z, yRef), ocupado(p), barra(a, b), rocha(x, z) } (ver criarMundoDaSaida).
   Devolve { x, y, z, lado } ou null; `forcar` (veículo em chamas): o teto, se nada serve. */
const LADOS = ['esquerda', 'direita', 'tras', 'frente'];
export function saidaSegura(pose, tipo, mundo, { forcar = false } = {}) {
  const T = TIPOS[tipo], cs = T.casco, b = BANCO[tipo] || [0, 0.4, 0];
  const yaw = yawDe(pose.q), c = Math.cos(yaw), s = Math.sin(yaw);
  const mx = (lx, lz) => pose.x + lx * c + lz * s, mz = (lx, lz) => pose.z - lx * s + lz * c;
  const base = pose.y + cs.min[1];
  const pisoV = mundo.chao(pose.x, pose.z, base + 0.5);
  const noAr = !(base - pisoV < NO_AR_M);
  const banco = { x: mx(b[0], 0), z: mz(b[0], 0) };   // o meio da cabine, na linha do banco
  for (const extra of [0, MAIS_LONGE]) for (const lado of LADOS) {
    const d = CORPO_R + FOLGA + extra;
    const lx = lado === 'tras' ? cs.min[0] - d : lado === 'frente' ? cs.max[0] + d : b[0];
    const lz = lado === 'esquerda' ? cs.min[2] - d : lado === 'direita' ? cs.max[2] + d : 0;
    const p = { x: mx(lx, lz), y: 0, z: mz(lx, lz), lado };
    const g = mundo.chao(p.x, p.z, base + 0.6);
    if (!noAr && Math.abs(g - pisoV) > DEGRAU_SAIDA) continue;    // sair do telhado não é cair dele
    p.y = noAr ? Math.max(g, base - 0.6) : g;
    if (mundo.ocupado(p)) continue;
    /* as retas saem da cabine (na linha do banco) e vão à saída, na altura de quem sai */
    const y0 = noAr ? base : Math.max(pisoV, g);
    let livre = true;
    for (const h of ALTURAS) {
      if (mundo.barra({ x: banco.x, y: y0 + h, z: banco.z }, { x: p.x, y: y0 + h, z: p.z })) { livre = false; break; }
    }
    if (livre) return p;
  }
  const teto = pose.y + cs.max[1] + 0.02, rocha = mundo.rocha ? mundo.rocha(pose.x, pose.z) : -Infinity;
  return forcar || rocha > pose.y ? { x: pose.x, y: Math.max(teto, rocha), z: pose.z, lado: 'teto' } : null;
}

/* O MUNDO DO CLIENTE para a saída: as paredes (corpo e bala), os
   obstáculos (árvore, pedra, cacto) na faixa de altura deles e os outros
   veículos. `frota()` → itens de js/veiculos.js ({ tipo, inteiro, pose });
   `gente()` → os pés de quem está a pé ali ({ x, y, z }); `ignorar` = o item do veículo de que se sai. */
export function criarMundoDaSaida({ groundAt, collide, segBlocked, obstaclesNear = () => [], frota = () => [], gente = () => [], heightAt = null, rocha = null }) {
  const q = { x: 0, y: 0, z: 0 };
  /* um ponto dentro do que segura o corpo: o empurrão de raio mínimo o move */
  const naParede = (x, y, z, r, h) => {
    q.x = x; q.y = y; q.z = z;
    collide(q, r, h);
    return Math.abs(q.x - x) > 1e-4 || Math.abs(q.z - z) > 1e-4;
  };
  const topoDe = o => (Number.isFinite(o.corpoAte) ? o.corpoAte : Number.isFinite(o.y1) ? o.y1 : (heightAt ? heightAt(o.x, o.z) : 0) + 3.4);
  const naFaixa = (o, y0, y1) => !(y0 > topoDe(o) || (Number.isFinite(o.y0) && y1 < o.y0));
  let ignorar = null;
  const mundo = {
    chao: (x, z, yRef) => groundAt(x, z, yRef), rocha,
    ocupado(p) {
      if (naParede(p.x, p.y + 0.02, p.z, CORPO_R, CORPO_H - 0.02)) return true;
      for (const o of obstaclesNear(p.x, p.z)) {
        if (o.corpo === false || !naFaixa(o, p.y, p.y + CORPO_H)) continue;
        if (Math.hypot(p.x - o.x, p.z - o.z) < o.r + CORPO_R) return true;
      }
      for (const it of frota()) {
        if (!it || !it.inteiro || it === ignorar || !it.pose) continue;
        for (const h of ALTURAS) { q.x = p.x; q.y = p.y + h; q.z = p.z; if (distanciaAoVeiculo(q, it.pose, it.tipo) < CORPO_R) return true; }
      }
      for (const o of gente()) if (Math.abs(o.y - p.y) < CORPO_H && Math.hypot(o.x - p.x, o.z - p.z) < CORPO_R + GENTE_R) return true;
      return false;
    },
    barra(a, b) {
      if (segBlocked(a, b, ignorar)) return true;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz);
      /* o que só segura o corpo (guarda-corpo vazado, `noBullet`): amostrado a 5 cm com raio de 3 cm */
      for (let t = 0; t <= L; t += 0.05) {
        const k = L > 0 ? t / L : 0;
        if (naParede(a.x + dx * k, a.y + dy * k, a.z + dz * k, 0.03, 0.05)) return true;
      }
      for (const o of obstaclesNear((a.x + b.x) / 2, (a.z + b.z) / 2)) {
        if (o.corpo === false || !naFaixa(o, Math.min(a.y, b.y), Math.max(a.y, b.y))) continue;
        if (distanciaPontoReta(o.x, o.z, a.x, a.z, b.x, b.z) < o.r) return true;
      }
      return false;
    },
    /* o item de que se sai não conta como obstáculo */
    sem(item) { ignorar = item; return mundo; },
  };
  return mundo;
}

function distanciaPontoReta(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2)) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

/* O CORPO ENCOSTA NA LATARIA, não num círculo em volta do carro. O círculo de
   0,9 × o maior meio-lado deixava folga invisível de 0,77 / 0,83 / 1,38 m no
   flanco (buggy / esportivo / caminhão) e o bico entrava 0,18 a 0,27 m na
   lataria — e o empurrão do flanco largava quem acabava de sair do carro do
   outro lado da parede. Aqui: o círculo do corpo contra a planta do casco, no
   giro do chassi. Devolve o quanto o corpo está dentro (0 = fora) e, com
   `pos`, o empurra para fora pela face mais perto. Quem está acima do teto
   (pé no topo) ou abaixo do chassi não é empurrado. */
export function fundoNoCasco(x, y, z, r, pose, tipo, pos = null) {
  const cs = TIPOS[tipo].casco;
  if (y + CORPO_H < pose.y + cs.min[1] || y >= pose.y + cs.max[1] - 0.12) return 0;
  const yaw = yawDe(pose.q), c = Math.cos(yaw), s = Math.sin(yaw);
  const dx = x - pose.x, dz = z - pose.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;          // o inverso de mx/mz da saída
  const x0 = cs.min[0], x1 = cs.max[0], z0 = cs.min[2], z1 = cs.max[2];
  const px = Math.max(x0, Math.min(x1, lx)), pz = Math.max(z0, Math.min(z1, lz));
  let ex = lx - px, ez = lz - pz;
  const d = Math.hypot(ex, ez);
  let fundo, nx = lx, nz = lz;
  if (d > 1e-6) {
    if (d >= r) return 0;
    fundo = r - d; ex /= d; ez /= d;
    nx = px + ex * r; nz = pz + ez * r;
  } else {   // o centro dentro da planta: sai pela face mais perto
    const fx0 = lx - x0, fx1 = x1 - lx, fz0 = lz - z0, fz1 = z1 - lz, m = Math.min(fx0, fx1, fz0, fz1);
    fundo = m + r;
    if (m === fx0) nx = x0 - r; else if (m === fx1) nx = x1 + r; else if (m === fz0) nz = z0 - r; else nz = z1 + r;
  }
  if (pos) { pos.x = pose.x + nx * c + nz * s; pos.z = pose.z - nx * s + nz * c; }
  return fundo;
}
