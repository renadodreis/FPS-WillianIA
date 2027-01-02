//# allFunctionsCalledOnLoad
/* ================================================================
   O RADAR DE QUEM DIRIGE. A pé ele mostra 95 m; no carro isso são 3 s de pista,
   e as paradas nem apareciam nele. Ao volante (e voando) ele abre, e cada parada
   que serve para alguma coisa tem a placa dela. Com nenhuma dentro do mapa, a
   mais perto fica presa na borda, do lado em que está.

   O carro do jogador faz o mesmo no solo: longe dele, o quadrado azul mostra na
   borda para que lado ele ficou. Online não, que o carro pode estar com outro.

   Uma conta só para as três superfícies: a tela (js/minimap-worker.js), o desenho
   por cima dela e o mapa do pulso. Quem desenha no radar recebe `alcance`.
   ================================================================ */
export const RADAR = Object.freeze({ PE: 95, CARRO: 240, ABRE_S: 0.35, BORDA: 0.8, JUNTO: 0.14 });   // m; s da constante de tempo; frações do raio

/* cor da placa e desenho, em traço cheio numa caixa de -1 a 1 (emoji vira borrão com 15 px);
   `online`: o que também funciona na partida */
const caixa = (c, x0, y0, x1, y1) => c.rect(x0, y0, x1 - x0, y1 - y0);
export const PLACAS = Object.freeze({
  posto: { cor: '#d8342c', online: true, traco: c => {      // a bomba, com o visor vazado e a mangueira
    caixa(c, -0.6, -0.62, 0.2, -0.45); caixa(c, -0.6, -0.45, -0.42, -0.1); caixa(c, 0.02, -0.45, 0.2, -0.1); caixa(c, -0.6, -0.1, 0.2, 0.62);
    caixa(c, 0.32, -0.45, 0.5, 0.4); caixa(c, 0.2, 0.22, 0.5, 0.4);
  } },
  oficina: { cor: '#2f7fd0', online: true, traco: c => {    // a chave de boca, em pé
    c.moveTo(-0.13, 0.7); c.lineTo(-0.13, -0.02); c.arc(0, -0.32, 0.4, 2.2, 4.25); c.lineTo(-0.16, -0.3); c.lineTo(0.16, -0.3); c.arc(0, -0.32, 0.4, 5.17, 7.22); c.lineTo(0.13, 0.7); c.closePath();
  } },
  lanchonete: { cor: '#e08a1e', traco: c => {               // o sanduíche
    c.arc(0, -0.12, 0.62, Math.PI, 0); c.closePath(); caixa(c, -0.68, 0, 0.68, 0.18); c.moveTo(-0.62, 0.3); c.lineTo(0.62, 0.3); c.lineTo(0.5, 0.6); c.lineTo(-0.5, 0.6); c.closePath();
  } },
  celeiro: { cor: '#8a5a2c', traco: c => c.ellipse(0, 0, 0.44, 0.6, 0, 0, Math.PI * 2) },      // o ovo, como o do frete
  mirante: { cor: '#6a4fb0', traco: c => {                  // o binóculo
    for (const l of [-1, 1]) { c.moveTo(l * 0.36 + 0.32, 0.22); c.arc(l * 0.36, 0.22, 0.32, 0, Math.PI * 2); caixa(c, l * 0.36 - 0.2, -0.55, l * 0.36 + 0.2, 0.1); }
  } },
  casas: { cor: '#3f8f5a', traco: c => {                    // a casa
    c.moveTo(0, -0.66); c.lineTo(0.7, 0); c.lineTo(0.46, 0); c.lineTo(0.46, 0.56); c.lineTo(0.14, 0.56); c.lineTo(0.14, 0.14); c.lineTo(-0.14, 0.14); c.lineTo(-0.14, 0.56); c.lineTo(-0.46, 0.56); c.lineTo(-0.46, 0); c.lineTo(-0.7, 0); c.closePath();
  } },
});

/* o ponto no mapa; longe, vem para a borda */
export function naBorda(dx, dz, alcance, max, out = {}) {
  const d = Math.hypot(dx, dz), k = d > alcance * max ? alcance * max / d : 1;
  out.x = dx * k; out.z = dz * k; out.fora = k < 1; return out;
}

export function criarMapaDaPista({ paradas = [], motorizado, solo }) {
  let alcance = RADAR.PE;
  const lugares = paradas.filter(p => PLACAS[p.tipo]), _p = {};
  function passo(dt) {
    const quer = motorizado() ? RADAR.CARRO : RADAR.PE;
    alcance += (quer - alcance) * (1 - Math.exp(-dt / RADAR.ABRE_S));
    if (Math.abs(quer - alcance) < 0.5) alcance = quer;
    return alcance;
  }
  function placa(ctx, x, y, yaw, { cor, traco }, r) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw);
    ctx.fillStyle = cor; ctx.strokeStyle = 'rgba(8,12,18,0.85)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.scale(r * 0.95, r * 0.95); ctx.fillStyle = '#fff'; ctx.beginPath(); traco(ctx); ctx.fill();
    ctx.restore();
  }
  /* o contexto já vem no centro do mapa e girado, como em `Oficina.pintar` */
  function pintar(ctx, C, eu, yaw) {
    const so = solo(), abre = alcance > RADAR.PE;
    let perto = null, dPerto = Infinity;
    for (const l of lugares) {
      if (!so && !PLACAS[l.tipo].online) continue;
      const d = Math.hypot(l.x - eu.x, l.z - eu.z);
      if (d < dPerto) { dPerto = d; perto = l; }
      if (d > alcance * RADAR.BORDA || d < alcance * RADAR.JUNTO) continue;   // quem já está nela não a vê por cima da própria seta
      placa(ctx, (l.x - eu.x) / alcance * C, (l.z - eu.z) / alcance * C, yaw, PLACAS[l.tipo], 9);
    }
    if (!perto || !abre || dPerto <= alcance * RADAR.BORDA) return;
    naBorda(perto.x - eu.x, perto.z - eu.z, alcance, RADAR.BORDA, _p);
    placa(ctx, _p.x / alcance * C, _p.z / alcance * C, yaw, PLACAS[perto.tipo], 7);
  }
  return { passo, pintar, get alcance() { return alcance; } };
}
