//# allFunctionsCalledOnLoad
/* ================================================================
   ONDE O PRÊMIO CAI. Puro: sem three, sem DOM, sem sorteio.

   A armadura do Colosso nascia 3 m debaixo do pátio em todas as sementes (altura
   pelo relevo), o colete do comboio dentro do caminhão, e na ponte os cinco itens
   iam para o fundo do rio. Aqui o lugar só vale se dá para IR A PÉ da fonte até
   ele: no mesmo piso, sem degrau além do que o jogador sobe e sem parede, tronco
   ou pedra no caminho. Laje pequena devolve menos lugares do que se pediu: o que
   sobrar vai direto para a bolsa (js/pickups.js, `entregar`).
   ================================================================ */
const ANEIS = [0.9, 1.5, 2.1, 2.7, 3.3, 4.2];   // m da fonte: o prêmio cai junto de quem o largou
const SEPARA = 0.8, PASSO = 0.3, DEGRAU = 0.65, DESNIVEL = 1.2;
const CORPO = 0.42, ALTO = 1.7;                  // o corpo do jogador (game.js)
const NADA = [], _p = { x: 0, y: 0, z: 0 };

/* o jogador fica de pé em (x, y, z) sem ser empurrado? A regra é a dele
   (game.js, updatePlayer): paredes, e o círculo de tronco, pedra e poste na
   faixa de altura de cada um */
export function cabeDePe(mundo, x, y, z) {
  _p.x = x; _p.y = y; _p.z = z;
  mundo.collide(_p, CORPO, ALTO);
  if (Math.hypot(_p.x - x, _p.z - z) > 0.02) return false;
  for (const o of mundo.obstaclesNear ? mundo.obstaclesNear(x, z) : NADA) {
    if (o.corpo === false || Math.hypot(o.x - x, o.z - z) >= o.r + CORPO) continue;
    const topo = Number.isFinite(o.corpoAte) ? o.corpoAte : Number.isFinite(o.y1) ? o.y1 : mundo.heightAt(o.x, o.z) + 3.4;
    if (y <= topo + 1.7 && !(Number.isFinite(o.y0) && y + ALTO < o.y0)) return false;
  }
  return true;
}

/* `fonte` {x,y,z}: os pés de quem morreu, o fundo do caminhão. `para` {x,z}: o
   jogador — os lugares começam pelo lado dele. `evita(x, z)`: onde o ponto não
   serve mesmo livre (dentro do caminhão, em cima de outro item).
   `mundo`: { groundAt, collide, obstaclesNear, heightAt, WATER_LEVEL }. */
export function lugaresDeEntrega({ fonte, para = null, n = 1, mundo, evita = null }) {
  const { x: fx, z: fz } = fonte, piso0 = mundo.groundAt(fx, fz, fonte.y + 0.3), agua = (mundo.WATER_LEVEL ?? -Infinity) - 0.25;
  const base = para ? Math.atan2(para.x - fx, para.z - fz) : 0, lugares = [];
  /* a altura do piso em (x, z) para quem vai andando da fonte; null se não chega */
  const chega = (x, z) => {
    const passos = Math.max(1, Math.ceil(Math.hypot(x - fx, z - fz) / PASSO));
    let y = piso0;
    for (let i = 1; i <= passos; i++) {
      const px = fx + (x - fx) * i / passos, pz = fz + (z - fz) * i / passos, g = mundo.groundAt(px, pz, y);
      if (Math.abs(g - y) > DEGRAU) return null;
      y = g;
      // o 1º passo não conta: a própria fonte pode estar encostada na parede
      if (i > 1 && !cabeDePe(mundo, px, y, pz)) return null;
    }
    /* piso a menos de 2,35 m acima = debaixo de uma escada: andar ali se anda, mas
       o item ficaria dentro do degrau desenhado (a escada da muralha do castelo) */
    return mundo.groundAt(x, z, y + 1.7) <= y + 0.02 && cabeDePe(mundo, x, y, z) ? y : null;
  };
  for (const r of ANEIS) {
    const voltas = Math.max(6, Math.round(2 * Math.PI * r / 0.9));
    for (let i = 0; i < voltas && lugares.length < n; i++) {
      const a = base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 2 * Math.PI / voltas, x = fx + Math.sin(a) * r, z = fz + Math.cos(a) * r;
      if ((evita && evita(x, z)) || lugares.some(q => Math.hypot(q.x - x, q.z - z) < SEPARA)) continue;
      const y = chega(x, z);
      if (y !== null && Math.abs(y - piso0) <= DESNIVEL && y >= agua) lugares.push({ x, y, z });
    }
    if (lugares.length >= n) break;
  }
  return lugares;
}
