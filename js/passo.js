//# allFunctionsCalledOnLoad
/* ================================================================
   COMO O INIMIGO ANDA.

   "Andam bugados, lógica ruim" (o dono). Cada módulo tinha o seu passo, e todos
   o mesmo: somar velocidade na direção do jogador e deixar a colisão empurrar.
   Daí o giro seco (a direção troca num quadro), o empurra-empurra contra a
   pedra, o amontoado no mesmo ponto e o que ficava para sempre no canto de dois
   caixotes.

   Aqui o corpo tem massa: a velocidade acelera, o giro tem teto e ele anda PARA
   ONDE ESTÁ VIRADO. O desvio é por contexto ("context steering", Andrew Fray,
   Game AI Pro 2, cap. 18): uma roda de direções, cada uma com quanto anda livre
   antes do sólido, e ganha a melhor — com preferência pelo lado já escolhido,
   que é o que acaba com a tremedeira. Beco e prédio não se resolvem com roda de
   direções: preso, ele traça uma rota numa grade pequena em volta (A*).

   O sólido é o de sempre: `Structures.walls` (js/paredes.js) e a grade de
   árvores e pedras (js/obstaculos.js). Nenhum Object3D, nenhum sorteio.
   ================================================================ */
import { anguloCurto, turno } from './mente.js';

const RODA = [0, 0.3, -0.3, 0.62, -0.62, 0.98, -0.98, 1.38, -1.38, 1.85, -1.85, 2.45, -2.45];
const VISTA_M = 3.2;                         // até onde o desvio olha
const N = 48, CEL = 0.7;                     // grade da rota: 33,6 m de lado
const SUBIDA_MAX = 1.2;                      // tangente do barranco que não se sobe (50°)
const ANDAR_M = 1.2;                         // daí para cima o destino está em outro andar
const BRACO_M = 1.2;                         // até onde um soldado chega de quem ele caça
const PASSADA = 0.35;                        // de quanto em quanto se confere uma reta
const CONFERE_S = 0.25;                      // de quanto em quanto tempo quem está parado olha o chão, a parede e o vizinho
const TRILHO_S = 2, LANCE = 0.8;             // sem chegar mais perto da ponta do lance por este tempo, não sobe por ali (a meia-volta mais lenta, a do robô, leva 1,97 s); e o que um lance sobe por metro, no máximo (o mais íngreme do morro, 0,68)

/* BUSCAR ROTA custa até 4,3 ms, e trinta soldados travados no mesmo beco pediam no
   mesmo quadro. É uma por quadro para o jogo inteiro: quem não levou a vez segue no
   desvio e pede de novo no quadro seguinte. Sem diretor contando (o passo sozinho)
   não há fila. */
let buscouEm = 0;
const podeBuscar = () => !turno.quadro || (buscouEm !== turno.quadro && !!(buscouEm = turno.quadro));

export function novoPasso() {
  return { vx: 0, vz: 0, vy: 0, w: 0, yaw: 0, dx: 0, dz: 1, decide: 0, lado: 0, ladoAte: 0, vel: 0, andou: 0, chegou: false, preso: false,
    paredes: [], pxC: NaN, pzC: NaN, pyC: NaN, nC: -1, ult: null, rota: null, fx: NaN, fz: NaN, mx: NaN, mz: NaN, mt: 0, falhas: 0, melhor: Infinity, melhorEm: 0, relogio: 0, assente: 0, ax: NaN, ay: NaN, az: NaN };
}

export function criarPasso({ Structures, obstaclesNear = null, heightAt, groundAt = null, WATER_LEVEL = -Infinity }) {
  const chao = typeof groundAt === 'function' ? groundAt : heightAt;
  const nada = [];
  const perto = (x, z) => (typeof obstaclesNear === 'function' ? obstaclesNear(x, z) : nada);
  // o tronco inclinado tem fatias: só a que está na altura do corpo segura
  const noCorpo = (o, y, h) => o.corpo !== false && !(o.y1 !== undefined && o.corpoAte === undefined && (y >= o.y1 || y + h <= o.y0));

  /* as paredes que tocam o retângulo, pela grade de js/paredes.js (sem ela, uma a uma) */
  const emVolta = Structures && typeof Structures.paredesEmVolta === 'function' ? Structures.paredesEmVolta : (x0, x1, z0, z1, f) => {
    for (const b of (Structures && Structures.walls) || nada) if (!b.noCollide && b.x0 <= x1 && b.x1 >= x0 && b.z0 <= z1 && b.z1 >= z0) f(b);
  };
  function paredesPerto(c, p) {
    const W = (Structures && Structures.walls) || nada;
    const ult = W[W.length - 1];
    if (c.nC === W.length && c.ult === ult && Math.abs(p.x - c.pxC) + Math.abs(p.z - c.pzC) < 3 && Math.abs(p.y - c.pyC) < 1.2) return c.paredes;
    c.nC = W.length; c.ult = ult; c.pxC = p.x; c.pzC = p.z; c.pyC = p.y; c.paredes.length = 0;
    emVolta(p.x - 8, p.x + 8, p.z - 8, p.z + 8, b => { if (b.y0 <= p.y + 3.4 && b.y1 >= p.y - 1.4) c.paredes.push(b); });
    return c.paredes;
  }

  /* quantos metros o corpo (raio r) anda nesta direção antes de encostar */
  function livre(c, p, dx, dz, ate, r, h, queda = 0) {
    let m = ate;
    for (const o of perto(p.x, p.z)) {
      if (!noCorpo(o, p.y, h)) continue;
      const ox = o.x - p.x, oz = o.z - p.z, rr = o.r + r, ao = ox * dx + oz * dz, d2 = ox * ox + oz * oz;
      if (d2 < rr * rr) { if (ao > 0.05) return 0; continue; }
      if (ao <= 0) continue;
      const fora = d2 - ao * ao;
      if (fora >= rr * rr) continue;
      const k = ao - Math.sqrt(rr * rr - fora);
      if (k < m) m = k;
    }
    for (const b of c.paredes) {
      if (p.y + h < b.y0 || p.y >= b.y1 - 0.12) continue;
      const x0 = b.x0 - r, x1 = b.x1 + r, z0 = b.z0 - r, z1 = b.z1 + r;
      if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) {      // encostado: só vale sair
        const nx = p.x - Math.max(b.x0, Math.min(b.x1, p.x)), nz = p.z - Math.max(b.z0, Math.min(b.z1, p.z));
        if (nx * dx + nz * dz < -0.02 * r) return 0;
        continue;
      }
      let a = 0, z = m;
      if (Math.abs(dx) < 1e-9) { if (p.x <= x0 || p.x >= x1) continue; }
      else { let u = (x0 - p.x) / dx, v = (x1 - p.x) / dx; if (u > v) [u, v] = [v, u]; a = Math.max(a, u); z = Math.min(z, v); }
      if (Math.abs(dz) < 1e-9) { if (p.z <= z0 || p.z >= z1) continue; }
      else { let u = (z0 - p.z) / dz, v = (z1 - p.z) / dz; if (u > v) [u, v] = [v, u]; a = Math.max(a, u); z = Math.min(z, v); }
      if (a < z && a < m) m = a;
    }
    /* água, barranco e buraco também são parede */
    for (let k = 0.6; k <= m + 0.01; k += k < 1.2 ? 0.6 : 1.2) {
      const g = chao(p.x + dx * k, p.z + dz * k, p.y + 0.4);
      if (g < WATER_LEVEL + 0.35 || g - p.y > 0.35 + SUBIDA_MAX * k || p.y - g > (queda || 1.6 + 1.6 * k)) return Math.min(m, k - 0.6);
    }
    return m;
  }

  /* O CORPO vai em linha reta de `p` a `q`, com chão debaixo do pé o caminho todo? É o que
     deixa quem segue uma rota de nós cortar a quina (`Enemies.reto`): um raio passa na
     diagonal por uma porta em que o corpo não passa */
  const _r = { x: 0, y: 0, z: 0 };
  function reto(p, q, r = 0.42, h = 1.9) {
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), n = Math.ceil(d / PASSADA);
    let y = p.y;
    for (let i = 1; i <= n; i++) {
      const x = _r.x = p.x + dx * i / n, z = _r.z = p.z + dz * i / n, g = _r.y = chao(x, z, y + 0.1);
      if (Math.abs(g - y) > PASSADA * SUBIDA_MAX || g < WATER_LEVEL + 0.35) return false;
      y = g;
      for (const o of perto(x, z)) if (noCorpo(o, y, h) && Math.hypot(x - o.x, z - o.z) < o.r + r) return false;
      Structures.collide(_r, r, h);
      if (Math.hypot(_r.x - x, _r.z - z) > 0.02) return false;
    }
    return Math.abs(q.y - y) < 0.6;
  }

  function escolher(c, p, gx, gz, dist, r, h, queda) {
    const base = Math.atan2(gx, gz), ate = Math.max(0.6, Math.min(VISTA_M, dist));
    let bom = -Infinity, off = 0;
    for (let i = 0; i < RODA.length; i++) {
      const o = RODA[i], a = base + o, dx = Math.sin(a), dz = Math.cos(a), f = livre(c, p, dx, dz, ate, r, h, queda) / ate;
      if (i === 0 && f >= 1) break;                 // caminho livre: vai reto
      const nota = Math.cos(o) + f * 1.7 + (c.lado && Math.sign(o) === c.lado ? 0.45 : 0) + 0.15 * (dx * c.dx + dz * c.dz);
      if (nota > bom) { bom = nota; off = o; }
    }
    if (off) { c.lado = Math.sign(off); c.ladoAte = c.relogio + 0.9; } else if (c.relogio > c.ladoAte) c.lado = 0;
    c.dx = Math.sin(base + off); c.dz = Math.cos(base + off);
  }

  /* ---------------- rota na grade ---------------- */
  const cheio = new Uint8Array(N * N), custo = new Float32Array(N * N), veio = new Int16Array(N * N), pronto = new Uint8Array(N * N), alt = new Float32Array(N * N);
  const fila = [];                            // heap binário de [nota, célula]
  const sobe = v => { fila.push(v); let i = fila.length - 1; while (i) { const q = (i - 1) >> 1; if (fila[q][0] <= fila[i][0]) break; [fila[q], fila[i]] = [fila[i], fila[q]]; i = q; } };
  const tira = () => { const v = fila[0], u = fila.pop(); if (fila.length) { fila[0] = u; let i = 0; for (;;) { let m = i; const a = 2 * i + 1, b = a + 1; if (a < fila.length && fila[a][0] < fila[m][0]) m = a; if (b < fila.length && fila[b][0] < fila[m][0]) m = b; if (m === i) break; [fila[m], fila[i]] = [fila[i], fila[m]]; i = m; } } return v; };
  function tracar(p, ax, az, r, h, queda = 0) {
    const d = Math.hypot(ax - p.x, az - p.z), k = Math.min(1, 15 / (d || 1)), gx = p.x + (ax - p.x) * k, gz = p.z + (az - p.z) * k;
    const x0 = (p.x + gx) / 2 - N * CEL / 2, z0 = (p.z + gz) / 2 - N * CEL / 2;
    cheio.fill(0); pronto.fill(0); alt.fill(NaN); custo.fill(Infinity); fila.length = 0;
    const faixa = (a, b, o) => [Math.max(0, Math.ceil((a - o) / CEL - 0.5)), Math.min(N - 1, Math.floor((b - o) / CEL - 0.5))];
    const alto = Math.abs(p.y - heightAt(p.x, p.z)) > 1.5;
    emVolta(x0 - r, x0 + N * CEL + r, z0 - r, z0 + N * CEL + r, b => {
      const y = alto ? p.y : heightAt(Math.max(b.x0, Math.min(b.x1, p.x)), Math.max(b.z0, Math.min(b.z1, p.z)));
      if (y + h < b.y0 || y >= b.y1 - 0.12) return;
      const [i0, i1] = faixa(b.x0 - r, b.x1 + r, x0), [j0, j1] = faixa(b.z0 - r, b.z1 + r, z0);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cheio[j * N + i] = 1;
    });
    const vistos = new Set();
    for (let a = 4; a < N * CEL; a += 8) for (let b = 4; b < N * CEL; b += 8) for (const o of perto(x0 + a, z0 + b)) vistos.add(o);
    for (const o of vistos) {
      if (!noCorpo(o, heightAt(o.x, o.z), h)) continue;
      const rr = o.r + r, [i0, i1] = faixa(o.x - rr, o.x + rr, x0), [j0, j1] = faixa(o.z - rr, o.z + rr, z0);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++)
        if (Math.hypot(x0 + (i + 0.5) * CEL - o.x, z0 + (j + 0.5) * CEL - o.z) < rr) cheio[j * N + i] = 1;
    }
    // barranco: célula a célula, só onde a busca chega. Na laje, o que se mede é o piso que ela tem ali
    const altura = n => (alt[n] === alt[n] ? alt[n] : (alt[n] = alto && queda ? chao(x0 + (n % N + 0.5) * CEL, z0 + (((n / N) | 0) + 0.5) * CEL, p.y + 0.4) : heightAt(x0 + (n % N + 0.5) * CEL, z0 + (((n / N) | 0) + 0.5) * CEL)));
    const semPiso = n => alto && queda > 0 && p.y - altura(n) > queda;
    const cel = (x, z) => Math.max(0, Math.min(N - 1, Math.floor((z - z0) / CEL))) * N + Math.max(0, Math.min(N - 1, Math.floor((x - x0) / CEL)));
    const ini = cel(p.x, p.z), fim = cel(gx, gz), fi = fim % N, fj = (fim / N) | 0;
    const falta = c => { const a = Math.abs(c % N - fi), b = Math.abs(((c / N) | 0) - fj); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    custo[ini] = 0; veio[ini] = -1; sobe([falta(ini), ini]);
    let melhor = ini, mf = falta(ini);
    while (fila.length) {
      const [, c] = tira();
      if (pronto[c]) continue;
      pronto[c] = 1;
      const f = falta(c); if (f < mf) { mf = f; melhor = c; }
      if (c === fim) break;
      const ci = c % N, cj = (c / N) | 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue;
        const i = ci + a, j = cj + b;
        if (i < 0 || j < 0 || i >= N || j >= N) continue;
        const n = j * N + i;
        if (cheio[n] || pronto[n] || (a && b && (cheio[cj * N + i] || cheio[j * N + ci]))) continue;
        const passo = a && b ? 1.414 : 1;
        if (!alto && (altura(n) - altura(c) > 0.2 + SUBIDA_MAX * CEL * passo || altura(n) < WATER_LEVEL + 0.35)) continue;
        if (semPiso(n)) continue;
        const g = custo[c] + passo;
        if (g >= custo[n]) continue;
        custo[n] = g; veio[n] = c; sobe([g + falta(n), n]);
      }
    }
    if (melhor === ini) return null;
    const pts = [];
    for (let c = melhor; c !== -1; c = veio[c]) pts.push([x0 + (c % N + 0.5) * CEL, z0 + (((c / N) | 0) + 0.5) * CEL]);
    pts.reverse();
    if (melhor === fim) pts[pts.length - 1] = [gx, gz];
    const reta = (a, b) => {
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3);
      for (let i = 1, antes = cel(a[0], a[1]); i < n; i++) {
        const c = cel(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n);
        if (cheio[c] || semPiso(c) || (!alto && altura(c) - altura(antes) > 0.2 + SUBIDA_MAX * CEL * 1.414)) return false;
        antes = c;
      }
      return true;
    };
    const rota = []; let i = 0;
    while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !reta(pts[i], pts[j])) j--; rota.push(pts[j]); i = j; }
    return rota;
  }

  /* ================= UM QUADRO DE PASSO =================
     `destino` null = parar. `olhar` = para onde virar (null: para onde anda).
     Move `p` (os pés) e devolve o próprio `c`: vel (m/s de verdade), andou (m),
     chegou, preso (não há caminho: quem manda escolhe outro ponto).
     `trilho`: reto até o ponto, sem desvio nem busca. É para o lance de escada da
     Torre: o bloqueio que há debaixo dos degraus (js/paredes.js, `vao`) parece
     parede a quem está no pé dele, e ninguém subia. Quem não avança nele diz `preso`.
     `queda`: quantos metros ele aceita descer de uma vez. Quem tem posto em laje não
     pula da beirada, nem empurrado; sem ele vale a regra do barranco.
     `segue`: o ponto é de passagem (nó de rota): não freia para chegar nele.
     `espaco`: quanto do empurrão dos outros ele sente. Quem vem por um beco passa por
     quem está parado na esquina, e é o parado que se encolhe.
     `evita`: os pés de quem ele não atravessa (o jogador). Quem morde não passa isto. */
  function andar(c, p, destino, vel, dt, { olhar = null, r = 0.35, h = 1.8, chega = 0.5, giro = 5, acel = 9, vizinhos = null, eu = null, piso = null, trilho = false, queda = 0, segue = false, espaco = 1, evita = null } = {}) {
    if (dt <= 0) return c;
    c.relogio += dt;
    let quer = 0;
    c.chegou = false; c.preso = false;
    if (destino && vel > 0) {
      const tx = destino.x - p.x, tz = destino.z - p.z, d = Math.hypot(tx, tz), outroAndar = Math.abs(destino.y - p.y) >= ANDAR_M;   // destino sem y: falso
      c.chegou = d <= chega && !outroAndar;
      if (d <= chega) c.preso = outroAndar;               // debaixo (ou em cima) dele: daqui não se chega
      else {
        paredesPerto(c, p);
        if (Math.hypot(destino.x - c.fx, destino.z - c.fz) > (trilho ? 0.1 : 2.5) || !(c.fx === c.fx)) {
          c.fx = destino.x; c.fz = destino.z; c.melhor = d; c.melhorEm = c.relogio; if (c.rota) c.rota = null; c.falhas = 0;
        }
        if (d < c.melhor - 0.4) { c.melhor = d; c.melhorEm = c.relogio; }
        if (!(c.mx === c.mx)) { c.mx = p.x; c.mz = p.z; c.mt = c.relogio; }
        if (!trilho && c.relogio - c.mt > 1.1) {
          const foi = Math.hypot(p.x - c.mx, p.z - c.mz), parado = foi < vel * 1.1 * 0.3, rodando = c.relogio - c.melhorEm > 5;
          if (!(parado || rodando)) { c.mx = p.x; c.mz = p.z; c.mt = c.relogio; }
          else if (podeBuscar()) {
            c.mx = p.x; c.mz = p.z; c.mt = c.relogio;
            c.rota = tracar(p, destino.x, destino.z, r + 0.08, h, queda); c.melhorEm = c.relogio; c.falhas++;
            if (!c.rota || c.falhas > 3) { c.preso = true; c.falhas = 0; c.rota = null; }
          }
        }
        let gx = tx, gz = tz, gd = d;
        while (c.rota) {
          gx = c.rota[0][0] - p.x; gz = c.rota[0][1] - p.z; gd = Math.hypot(gx, gz);
          if (gd > 0.55) break;
          c.rota.shift(); if (!c.rota.length) { c.rota = null; gx = tx; gz = tz; gd = d; }
        }
        if (trilho) {
          c.rota = null; c.dx = tx / d; c.dz = tz / d; c.mx = NaN;
          /* caiu do lance (a ponta está alta demais para o que falta andar), ou alguém o segura
             nele: empurrava a parede da escada para sempre */
          if (Math.abs(destino.y - p.y) > LANCE * d + ANDAR_M || c.relogio - c.melhorEm > TRILHO_S) { c.preso = true; c.melhor = d; c.melhorEm = c.relogio; }
        } else if (c.relogio >= c.decide) { c.decide = c.relogio + 0.1; escolher(c, p, gx, gz, gd, r, h, queda); }
        quer = vel * (d < 1.4 && !segue ? Math.max(0.4, d / 1.4) : 1);
      }
    } else { c.mx = NaN; c.fx = NaN; c.rota = null; }

    /* giro com teto e com inércia: vira, não estala */
    const rumo = olhar !== null ? olhar : quer > 0 ? Math.atan2(c.dx, c.dz) : c.yaw;
    const falta = anguloCurto(rumo - c.yaw), wQuer = Math.max(-giro, Math.min(giro, falta * 7)), dw = giro * 7 * dt;
    c.w += Math.max(-dw, Math.min(dw, wQuer - c.w));
    if (Math.abs(falta) < 0.01 && Math.abs(c.w) < 0.2) c.w = 0;
    c.yaw = anguloCurto(c.yaw + c.w * dt);

    /* de guarda no posto, assentado: nada muda de um quadro para o outro */
    if (!quer && piso === null && c.relogio < c.assente && p.x === c.ax && p.y === c.ay && p.z === c.az) { c.vel *= 0.8; return c; }

    let vx = c.dx, vz = c.dz, k = 1;
    if (olhar === null && quer > 0) {         // anda para onde está virado; de costas, primeiro vira
      const f = Math.abs(falta);
      if (f > 0.2) { vx = Math.sin(c.yaw); vz = Math.cos(c.yaw); }
      k = f > 1.2 ? 0 : 1 - f * 0.6;
    }
    vx *= quer * k; vz *= quer * k;
    /* cada um no seu espaço: empurrão suave, nunca teleporte */
    if (vizinhos) for (const o of vizinhos) {
      if (o === eu || !o.alive) continue;
      const q = o.group.position, ex = p.x - q.x, ez = p.z - q.z, d2 = ex * ex + ez * ez;
      if (d2 > 1.7 * 1.7 || d2 < 1e-6 || Math.abs(p.y - q.y) > 2) continue;
      const d = Math.sqrt(d2), f = (1.7 - d) / 1.7 * 3 * espaco;
      vx += ex / d * f; vz += ez / d * f;
    }
    /* o corpo do jogador é uma quina macia: quanto mais perto, mais devagar se chega, e a
       menos de BRACO_M só se sai ou se contorna */
    if (evita && Math.abs(p.y - evita.y) < 1.8) {
      const ex = p.x - evita.x, ez = p.z - evita.z, d = Math.hypot(ex, ez);
      if (d < BRACO_M + 1 && d > 1e-3) {
        const sai = (BRACO_M - d) * 4 - (vx * ex + vz * ez) / d;
        if (sai > 0) { vx += ex / d * sai; vz += ez / d * sai; }
      }
    }
    const ax = vx - c.vx, az = vz - c.vz, a = Math.hypot(ax, az), am = acel * dt;
    if (a > am) { c.vx += ax / a * am; c.vz += az / a * am; } else { c.vx = vx; c.vz = vz; }
    const x0 = p.x, z0 = p.z;
    if (c.vx || c.vz) {
      p.x += c.vx * dt; p.z += c.vz * dt;
      /* barranco (mais de 55°) não se escala, nem em zigue-zague: perde o que sobe. Só na
         terra: a encosta escondida debaixo de um piso não segura quem anda em cima dele */
      if (piso === null && Math.abs(p.y - heightAt(x0, z0)) < 0.8) {
        const e = 0.25, sx = (heightAt(p.x + e, p.z) - heightAt(p.x - e, p.z)) / (2 * e), sz = (heightAt(p.x, p.z + e) - heightAt(p.x, p.z - e)) / (2 * e);
        const s2 = sx * sx + sz * sz, sobe = (p.x - x0) * sx + (p.z - z0) * sz;
        if (s2 > 2 && sobe > 0 && chao(x0, z0, p.y + 0.1) - heightAt(x0, z0) < 0.05) { p.x -= sx / s2 * sobe; p.z -= sz / s2 * sobe; }
      }
      for (const o of perto(p.x, p.z)) {
        if (!noCorpo(o, p.y, h)) continue;
        const ox = p.x - o.x, oz = p.z - o.z, rr = o.r + r, d2 = ox * ox + oz * oz;
        if (d2 >= rr * rr || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        p.x = o.x + ox / d * rr; p.z = o.z + oz / d * rr;
      }
    }
    if (Structures && typeof Structures.collide === 'function') Structures.collide(p, r, h);
    if (queda && p.y - chao(p.x, p.z, p.y + 0.4) > queda) {       // beirada: desliza no eixo que ainda tem piso
      if (p.y - chao(p.x, z0, p.y + 0.4) <= queda) p.z = z0;
      else { if (p.y - chao(x0, p.z, p.y + 0.4) > queda) p.z = z0; p.x = x0; }
    }
    let mx = p.x - x0, mz = p.z - z0;
    const m = Math.hypot(mx, mz), teto = Math.max(vel, 2.2) * 1.8 * dt + 0.02;
    if (m > teto) { mx *= teto / m; mz *= teto / m; p.x = x0 + mx; p.z = z0 + mz; }   // saído de parede: em passos, não num salto
    const mov = Math.min(m, teto);
    c.vel += (mov / dt - c.vel) * Math.min(1, dt * 14);
    if (mov < 1e-5) c.vel *= 0.8;
    c.andou += mov;
    // a colisão gastou a velocidade: não acumula contra a parede
    if (mov < Math.hypot(c.vx, c.vz) * dt * 0.5) { c.vx = mx / dt; c.vz = mz / dt; }

    /* pés no chão: degrau sobe em rampa, buraco cai com gravidade */
    const g = piso !== null ? piso : chao(p.x, p.z, p.y + 0.1), dy = g - p.y, natural = 0.03 + mov * 1.4;
    if (dy < -0.5) { c.vy -= 18 * dt; p.y = Math.max(g, p.y + c.vy * dt); }
    else { c.vy = 0; p.y = Math.abs(dy) <= natural ? g : p.y + Math.sign(dy) * Math.min(Math.abs(dy), Math.max(natural, 4 * dt)); }
    if (!quer && mov < 1e-5 && p.y === g && !c.vx && !c.vz) { c.assente = c.relogio + CONFERE_S; c.ax = p.x; c.ay = p.y; c.az = p.z; }
    return c;
  }
  return { andar, livre, tracar, chao, reto };
}
