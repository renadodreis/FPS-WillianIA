/* ================================================================
   PEGAR O VOLANTE COM AS MÃOS.

   Fechar a mão (grip) perto do aro o segura, e virar a mão em torno do cubo
   vira o carro, um para um; com as duas, vale a média, e dá para trocar de mão.
   Soltou, o volante volta sozinho e o analógico manda: os dois caminhos ficam
   sempre abertos, sem escolher em menu. É o arranjo dos jogos do gênero:
   UnderCoVR ("you can seamlessly swap between driving with your controller
   touchpad/thumbstick or with the virtual wheel") e o transformador de duas mãos
   do SDK da Meta ("two-handed wheels, steering controls").
   Gatilho direito acelera e o esquerdo freia, com a mão no volante ou não: com o
   grip fechado o polegar não alcança o analógico direito.

   Tudo no espaço do VOLANTE (aro no plano XY, Z para o motorista), que anda com
   o carro: a 100 km/h, comparar mão e aro em metros de mundo de quadros
   diferentes erraria meio metro. Sem three.js: é conta pura.

   O QUE GIRA O ARO É A MÃO, NUNCA O CARRO. O jogador segura o ar: não sente o
   volante arfar, e a mão dele fica parada enquanto o carro sobe e desce. Medindo o
   ângulo em volta do aro de AGORA, a mão parada mudava de ângulo sozinha: com uma
   mão só, até 56° de volante no morro. Por isso o giro se mede em volta da ÂNCORA,
   o aro como estava, no espaço do jogador, quando a mão pegou (`giro` na entrada).
   ================================================================ */
export const ALCANCE = 0.1;          // m do aro em que o grip pega
const LARGA = 0.3;                   // m do aro em que a mão escapa, mesmo fechada
export const VOLTA = 1.75;           // rad de volante para o esterço cheio (100°)
const FIM = 2.1;                     // batente do aro
const CURVA = 1.25;                  // mais fino no centro
const volta = a => Math.atan2(Math.sin(a), Math.cos(a));

export const distanciaDoAro = (x, y, z, r) => Math.hypot(Math.hypot(x, y) - r, z);
export function pedidoDe(giro) {
  const k = Math.max(-1, Math.min(1, giro / VOLTA));
  return Math.sign(k) * Math.abs(k) ** CURVA;
}

export function criarVolanteXR() {
  const maos = [0, 1].map(() => ({ presa: false, antes: false, ang: 0, ultimo: 0, soma: 0, pegou: false, perto: false }));
  let giro = 0, seguro = false;
  return {
    maos,
    get giro() { return giro; },
    get seguro() { return seguro; },
    largar() { for (const m of maos) m.presa = m.antes = m.pegou = m.perto = false; seguro = false; giro = 0; },
    /* `entrada`: por mão, { x, y, z, aperta } no espaço do volante, ou null; `giro` é
       o ângulo da mão em volta da âncora (sem ele, vale o do próprio volante).
       `solto`: para onde o aro vai quando ninguém o segura. */
    quadro(entrada, r, solto, dt) {
      let n = 0, anda = 0;
      maos.forEach((m, i) => {
        const e = entrada[i];
        m.pegou = false;
        if (!e) { m.presa = m.antes = m.perto = false; return; }
        const d = distanciaDoAro(e.x, e.y, e.z, r), ang = Math.atan2(e.y, e.x), mede = e.giro ?? ang;
        m.perto = d < ALCANCE * 1.4;
        if (m.presa && (!e.aperta || d > LARGA)) m.presa = false;
        // pega na DESCIDA do grip: mão já fechada que passa pelo aro não agarra
        else if (!m.presa && e.aperta && !m.antes && d < ALCANCE) { m.presa = m.pegou = true; m.ultimo = mede; }
        m.antes = e.aperta;
        if (m.presa) { anda += volta(mede - m.ultimo); m.ultimo = mede; m.ang = ang; n++; }
      });
      seguro = n > 0;
      if (seguro) giro = Math.max(-FIM, Math.min(FIM, giro + anda / n));
      else giro += (solto - giro) * (1 - Math.exp(-dt * 14));
      return seguro ? pedidoDe(giro) : null;
    },
  };
}
