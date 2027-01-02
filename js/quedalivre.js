//# allFunctionsCalledOnLoad
/* ================================================================
   A QUEDA TEM CORPO.

   POR QUÊ. O paraquedas só perguntava ao `groundAt` onde estava o chão: parede
   não existia para ele. No morro uma descida em quatro atravessava casa, na
   cidade quatro em dez, e quem parava dentro do sólido era cuspido pelo colisor
   de quem anda, até 6 m num quadro só.

   O QUE É. O corpo que cai é o de quem anda (`playerUpdate`, game.js: raio 0,42 m,
   1,7 m de altura) e encosta no que quem anda encosta, em fatias mais curtas que o
   raio: nada fica no meio de um passo, nem com a aba escondida, que cai de meio em
   meio segundo. Pousa no primeiro piso em que cabe em pé. Em campo aberto a
   trajetória é a de sempre, bit a bit.

   O RESVALO. Muro, guarda-corpo, caixa-d'água, casa de máquinas, caminhão: muita
   coisa sólida não tem piso em cima. Quem desce em cima de uma delas não entra
   nela nem é jogado para o lado: segura a altura e escorrega, na velocidade de
   quem plana, até o ponto mais perto de onde o corpo desce inteiro até um chão em
   que cabe.

   Puro: o jogo (br-game.js), os bots (scripts/bots.js) e os testes entram com o
   mundo deles. Um `novaQueda()` por corpo que cai.
   ================================================================ */
import { dentroDaMalha, retaNaMalha } from './obstaculos.js';

export const RAIO = 0.42, ALTO = 1.7;
export const FATIA = 0.35;             // m por fatia: menos que o raio
const LIVRE = { acel: 34, max: 46, anda: 13 }, ABERTO = { acel: 26, max: 8.5, anda: 10.5 };      // m/s², m/s para baixo, m/s para o lado
const ABRE = 120;                      // m sobre o piso: o paraquedas abre sozinho
const TRONCO = 1, OLHO = 1.62;         // m do pé: as duas alturas em que a malha da pedra empurra quem anda
const SOLTA = 0.4, POUSA = 0.2;        // m sobre o piso: onde o paraquedas solta e onde o pé fica
const QUINA = 0.15, ROCHA = 0.65;      // m acima do pé a partir dos quais o piso e a rocha do vulcão são parede
const RESVALO = 7;                     // m/s de quem escorrega para fora de um sólido
const CASA = 0.2, MEIO = 35, LADO = 2 * MEIO + 1, FRENTE = 0.35;      // busca da saída: m por casa, casas até desistir, desconto de quem segue em frente
const VIZ = [];
for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) VIZ.push({ a, b, d: Math.hypot(a, b) * CASA });

/* O corpo de prova guarda o maior empurrão que levou: entre dois sólidos um desfaz o
   empurrão do outro, e a posição que não muda não diz que ele cabe ali */
class Prova {
  constructor() { this.px = 0; this.y = 0; this.pz = 0; this.levou = 0; }
  em(x, y, z) { this.px = x; this.y = y; this.pz = z; return this; }
  get x() { return this.px; }
  get z() { return this.pz; }
  set x(v) { this.levou = Math.max(this.levou, Math.abs(v - this.px)); this.px = v; }
  set z(v) { this.levou = Math.max(this.levou, Math.abs(v - this.pz)); this.pz = v; }
}

/* `mundo`: { groundAt, heightAt, obstaclesNear, collide, vulcao (x, z) → rocha ou -Infinity,
   veiculos() → [{ x, y, z, r }], borda: até onde se anda } */
export function criarQueda({ groundAt, heightAt, obstaclesNear, collide, vulcao = () => -Infinity, veiculos = () => [], borda = Infinity }) {
  const c = new Prova(), q = new Prova();
  const custo = new Float32Array(LADO * LADO), veio = new Int16Array(LADO * LADO), fila = new Int16Array(LADO * LADO), casa = new Uint8Array(LADO * LADO);

  /* tira o corpo de dentro do que segura quem anda: as contas e a ordem do `playerUpdate` */
  function encostar(p) {
    const perto = obstaclesNear(p.x, p.z);
    for (const o of perto) {
      if (o.corpo === false) continue;
      const topo = Number.isFinite(o.corpoAte) ? o.corpoAte : Number.isFinite(o.y1) ? o.y1 : heightAt(o.x, o.z) + 3.4;
      if (p.y > topo + 1.7 || (Number.isFinite(o.y0) && p.y + ALTO < o.y0)) continue;
      afastar(p, o.x, o.z, o.r + RAIO);
    }
    for (const o of perto) if (o.malha) { sairDaMalha(p, o, TRONCO); sairDaMalha(p, o, OLHO); }
    collide(p, RAIO, ALTO);
    for (const v of veiculos()) if (Math.abs(p.y - v.y) <= 3) afastar(p, v.x, v.z, v.r + RAIO);
  }
  function afastar(p, x, z, min) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
    if (d < min && d > 1e-4) { p.x = x + dx / d * min; p.z = z + dz / d * min; }
  }
  function sairDaMalha(p, o, alto) {
    const y = p.y + alto, dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz);
    if (y < o.y0 || y > o.y1 || d > o.r || !dentroDaMalha(o.malha, p.x, y, p.z, o.pecas)) return;
    const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0;
    let lo = d, hi = o.r + 0.05;
    for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (dentroDaMalha(o.malha, o.x + ux * m, y, o.z + uz * m, o.pecas)) lo = m; else hi = m; }
    p.x = o.x + ux * (hi + 0.1); p.z = o.z + uz * (hi + 0.1);
  }
  function cabe(x, y, z) {
    c.em(x, y, z).levou = 0;
    encostar(c);
    return c.levou < 1e-3;
  }
  /* telhado é chapa de 16 cm: passa entre uma altura e a outra. A reta de (ax, ay, az) a (bx, by, bz) entra em alguma malha? */
  function fura(ax, ay, az, bx, by, bz) {
    for (const o of obstaclesNear(bx, bz)) {
      if (!o.malha || Math.max(ay, by) < o.y0 || Math.min(ay, by) > o.y1 || Math.hypot(o.x - bx, o.z - bz) > o.r + FATIA) continue;
      const h = retaNaMalha(o.malha, ax, ay, az, bx - ax, by - ay, bz - az);
      if (h && h.entra && h.t <= 1) return true;
    }
    return false;
  }
  const passa = (p, x, y, z) => !fura(p.x, p.y + TRONCO, p.z, x, y + TRONCO, z) && !fura(p.x, p.y + OLHO, p.z, x, y + OLHO, z);
  /* encosta até parar quieto a no máximo `ate` metros de (x, z); falso = ali o corpo não cabe */
  function assentar(p, x, z, ate) {
    for (let k = 0; k < 4; k++) {
      p.levou = 0;
      encostar(p);
      if (p.levou < 1e-3) return Math.hypot(p.x - x, p.z - z) <= ate + 0.02;
    }
    return false;
  }
  /* laje, rampa ou degrau que corta o corpo entre o pé e a cabeça é parede: quem vem de lado não é erguido para cima dele */
  function quina(x, z, y) {
    const g = groundAt(x, z, y + 1);
    return (g > y + QUINA && g > heightAt(x, z)) || vulcao(x, z) > y + ROCHA;
  }
  /* daqui o corpo desce inteiro até o chão, e em pé nele cabe? */
  function desce(x, y, z) {
    const g = groundAt(x, z, y);
    if (!cabe(x, g, z) || fura(x, y + OLHO, z, x, g + TRONCO, z)) return false;
    for (let h = y - 0.2; h > g; h -= 1.5) if (!cabe(x, h, z)) return false;
    return true;
  }
  /* o caminho mais curto, nesta altura, até um ponto de onde se desce: a grade cresce em volta do corpo e para no primeiro que serve */
  function saida(p, rx, rz, rota) {
    custo.fill(Infinity); casa.fill(0);
    let melhor = Infinity, fim = -1, de = 0, ate = 1, n = 1;
    fila[0] = MEIO * LADO + MEIO; custo[fila[0]] = 0; veio[fila[0]] = -1;
    while (n) {
      const i = fila[de], a = i % LADO, b = (i - a) / LADO;
      de = (de + 1) % fila.length; n--; casa[i] &= ~4;
      if (custo[i] >= melhor) continue;
      for (const v of VIZ) {
        const s = a + v.a, t = b + v.b, j = t * LADO + s, novo = custo[i] + v.d - FRENTE * CASA * (v.a * rx + v.b * rz);
        if (s < 0 || t < 0 || s >= LADO || t >= LADO || novo >= melhor || novo >= custo[j] - 1e-6) continue;
        const x = p.x + (s - MEIO) * CASA, z = p.z + (t - MEIO) * CASA;
        if (!casa[j]) casa[j] = quina(x, z, p.y) || !cabe(x, p.y, z) ? 1 : desce(x, p.y, z) ? 3 : 2;      // 1 tampada, 2 passa, 3 desce; + 4 na fila
        if (casa[j] === 1) continue;
        custo[j] = novo; veio[j] = i;
        if ((casa[j] & 3) === 3) { melhor = novo; fim = j; } else if (!(casa[j] & 4)) { casa[j] |= 4; fila[ate] = j; ate = (ate + 1) % fila.length; n++; }
      }
    }
    rota.length = 0;
    for (let i = fim; i >= 0 && veio[i] >= 0; i = veio[i]) rota.push(p.z + ((i - i % LADO) / LADO - MEIO) * CASA, p.x + (i % LADO - MEIO) * CASA);
    return fim >= 0;
  }
  /* anda `passo` metros na rota (pilha de z, x: o fim dela é o começo do caminho) */
  function resvalar(p, passo, rota) {
    while (rota.length) {
      const x = rota[rota.length - 1], z = rota[rota.length - 2], dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d > passo) { p.x += dx / d * passo; p.z += dz / d * passo; return; }
      p.x = x; p.z = z; passo -= d; rota.length -= 2;
    }
  }
  /* anda `dt` segundos na velocidade (vx, vy, vz); verdadeiro = pousou. `e.chao` é o piso debaixo do corpo */
  function cair(p, vx, vy, vz, dt, e) {
    const dx = vx * dt, dy = vy * dt, dz = vz * dt, n = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / FATIA)), { x, y, z } = p, v = Math.hypot(vx, vz) || 1;
    let solto = true;      // nada encostou ainda: a posição sai da reta inteira, sem somar arredondamento
    for (let i = 1; i <= n; i++) {
      const k = i / n, bx = Math.max(borda, Math.abs(p.x) - RESVALO * dt / n), bz = Math.max(borda, Math.abs(p.z) - RESVALO * dt / n);
      const lx = solto ? x + dx * k : p.x + dx / n, lz = solto ? z + dz * k : p.z + dz / n, h = solto ? y + dy * k : p.y + dy / n;
      let sx = Math.max(-bx, Math.min(bx, lx)), sz = Math.max(-bz, Math.min(bz, lz));
      if (quina(sx, sz, h)) { if (!quina(p.x, sz, h)) sx = p.x; else { sz = p.z; if (quina(sx, sz, h)) sx = p.x; } }
      const livre = !e.rota.length && !e.poco;
      if (livre && assentar(q.em(sx, h, sz), p.x, p.z, Math.hypot(sx - p.x, sz - p.z)) && !quina(q.x, q.z, h) && passa(p, q.x, h, q.z)) {
        solto &&= q.x === lx && q.z === lz;
        p.x = q.x; p.y = h; p.z = q.z;
      } else {
        solto = false;
        const anda = RESVALO * dt / n;
        if (livre && cabe(p.x, h, p.z) && passa(p, p.x, h, p.z)) p.y = h;      // no canto entre dois sólidos o rumo não leva a lugar nenhum: desce parado
        else if (e.rota.length || saida(p, vx / v, vz / v, e.rota)) { e.poco = false; resvalar(p, anda, e.rota); }
        else {
          e.poco = cabe(p.x, p.y + anda, p.z);
          if (e.poco) p.y += anda;      // poço que estreita para baixo, sem saída nesta altura: volta por onde entrou
          else { p.x = q.x; p.y = h; p.z = q.z; }      // nem isso: vale o empurrão de quem anda
        }
      }
      e.chao = groundAt(p.x, p.z, p.y);
      if (p.y <= e.chao + SOLTA && cabe(p.x, e.chao, p.z)) { p.y = e.chao + POUSA; e.rota.length = 0; return true; }
    }
    return false;
  }
  /* um passo da queda do jogador no rumo comandado (rx, rz: até 1 de comprimento); verdadeiro = pousou */
  function passo(p, rx, rz, dt, e) {
    const m = e.aberto ? ABERTO : LIVRE;
    e.vy = Math.max(e.vy - m.acel * dt, -m.max);
    const pousou = cair(p, rx * m.anda, e.vy, rz * m.anda, dt, e);
    if (p.y - e.chao < ABRE) e.aberto = true;
    return pousou;
  }
  return { passo, cair, cabe, encostar };
}
/* `vy`: m/s para cima; `aberto`: o paraquedas; `chao`: o piso debaixo do corpo; `rota`: o que falta do resvalo; `poco`: subindo de volta */
export const novaQueda = () => ({ vy: -4, aberto: false, chao: 0, rota: [], poco: false });
