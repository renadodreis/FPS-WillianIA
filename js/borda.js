//# allFunctionsCalledOnLoad
/* ================================================================
   O MUNDO NÃO ACABA NA BORDA.

   O mapa em que se joga tem 1 100 m, e a malha do relevo acabava junto com
   ele: do heliponto da mansão, do helicóptero ou perto de qualquer um dos
   quatro lados via-se o capim solto sobre um vazio branco. Aqui a MESMA malha
   (nenhum comando de desenho a mais) segue o relevo para fora, até a névoa
   fechar. É só desenho: o jogador não passa da borda, e física, bala, bots e
   servidor não sabem deste pedaço.
   ================================================================ */

/* metros para fora de cada volta. Até 54 m ainda nasce capim, na altura exata do relevo: quanto mais perto, mais fina */
const VOLTAS = [5, 10, 15, 21, 28, 38, 50, 68, 95, 135, 190, 280, 420];
/* até onde vai a última volta (o plano do lago vai junto: js/water.js) */
export const ALEM_DA_BORDA = VOLTAS[VOLTAS.length - 1];
/* nestas a volta nova tem metade dos pontos da de dentro */
const RALEIA = new Set([21, 68, 190]);

/* `g`: o plano do relevo, já deitado, com (segs + 1)² vértices, que continuam os primeiros e na mesma ordem.
   Devolve quantos são eles; a altura dos de fora já sai pronta */
export function continuarRelevo(g, { lado, segs, heightAt }) {
  const n = segs + 1, meio = lado / 2, pos = Array.from(g.attributes.position.array), tri = Array.from(g.index.array), beira = [];
  for (let i = 0; i < segs; i++) beira.push(i);
  for (let j = 0; j < segs; j++) beira.push(j * n + segs);
  for (let i = segs; i > 0; i--) beira.push(segs * n + i);
  for (let j = segs; j > 0; j--) beira.push(j * n);
  let volta = beira, passo = 1;
  for (const d of VOLTAS) {
    const nova = [], raleia = RALEIA.has(d) && volta.length % 2 === 0, e = 1 + d / meio;
    if (raleia) passo *= 2;
    // o morro da favela, que por conta própria seguiria reto para sempre, volta ao relevo natural
    const solta = Math.min(1, Math.max(0, (d - 68) / 122));
    for (let k = 0; k < beira.length; k += passo) {
      const x = pos[beira[k] * 3] * e, z = pos[beira[k] * 3 + 2] * e, h = heightAt(x, z);
      nova.push(pos.length / 3);
      // o lago segue para fora com o plano da água (js/water.js): erguer o fundo aqui fazia
      // uma margem reta, em linha com a borda do mapa
      pos.push(x, solta ? h + (heightAt.antesDaFavela(x, z) - h) * solta : h, z);
    }
    for (let k = 0; k < nova.length; k++) {
      const c = nova[k], q = nova[(k + 1) % nova.length];
      if (raleia) { const a = volta[2 * k], m = volta[2 * k + 1], b = volta[(2 * k + 2) % volta.length]; tri.push(a, m, c, m, q, c, m, b, q); }
      else { const a = volta[k], b = volta[(k + 1) % volta.length]; tri.push(a, b, c, b, q, c); }
    }
    volta = nova;
  }
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g.setAttribute('position', new g.attributes.position.constructor(pos, 3));
  g.setIndex(tri);
  return n * n;
}

/* ================================================================
   A PAREDE INVISÍVEL TEM DE SE EXPLICAR. O jogador para a 0,49 × WORLD_SIZE do
   centro (539 m) com relevo e capim do outro lado: sem aviso, parecia o jogo
   travado. Quem encosta nela lê um aviso curto (no máximo um a cada INTERVALO s)
   e vê uma faixa zebrada no chão, logo depois do limite. A faixa é UMA malha,
   montada no boot (o prewarm a compila junto com o resto), sem sombra, e só
   aparece a menos de PERTO m da borda.
   ================================================================ */
export const LIMITE = 0.49;
export const AVISO_DA_BORDA = 'LIMITE DO MAPA — a área de jogo acaba aqui';
const PERTO = 90, INTERVALO = 6, FAIXA = { de: 0.25, ate: 0.85, passo: 1.25, traco: 2.5, sobe: 0.07 };

/* A BORDA SEGURA O CARRO. A pé e no helicóptero o limite já existia; dirigindo, não: o carro saía pela beira do relevo
   e caía 141 m por baixo do mapa, com o jogador dentro. Freia aos poucos (a velocidade para FORA cabe no que falta até o
   limite), sem parede: parar de uma vez contaria batida. Uma vez por passo da física, para qualquer corpo da frota */
export const BORDA_DO_CARRO = Object.freeze({ ANTES_M: 2.5, FREIO: 14 });
export function segurarNaBorda(corpo, lado) {
  const p = corpo.position, v = corpo.velocity, lim = lado * LIMITE - BORDA_DO_CARRO.ANTES_M;
  for (const e of ['x', 'z']) {
    const s = Math.sign(p[e]), falta = lim - Math.abs(p[e]);
    if (falta > 80) continue;
    const pode = Math.sqrt(2 * BORDA_DO_CARRO.FREIO * Math.max(0, falta));
    if (v[e] * s > pode) v[e] = s * pode;
    if (falta < 0) p[e] = s * lim;
  }
}

/* a faixa dos quatro lados, colada no relevo (heightAt é a altura exata da malha desenhada) */
export function faixaDaBorda(THREE, { lado, segs, heightAt }) {
  const lim = lado * LIMITE, pos = [], cor = [], idx = [];
  const VERM = [0.78, 0.1, 0.08], BRANCO = [0.92, 0.9, 0.85];
  for (const [ex, ez] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    /* os cortes caem onde o chão dobra: nas linhas da grade do relevo e nas duas diagonais possíveis da célula
       (a faixa no meio de um triângulo é plana como ele); o traço da zebra segue a grade */
    const fim = lim + FAIXA.ate, e = lado / segs, X = lim + (FAIXA.de + FAIXA.ate) / 2, fx = ((X + lado / 2) / e) % 1, cortes = [-fim, fim];
    for (let u = Math.ceil((lado / 2 - fim) / FAIXA.traco) * FAIXA.traco - lado / 2; u < fim; u += FAIXA.traco) if (u > -fim) cortes.push(u);
    for (let u = Math.floor((lado / 2 - fim) / e) * e - lado / 2; u < fim; u += e) for (const f of [fx, 1 - fx]) if (u + f * e > -fim && u + f * e < fim) cortes.push(u + f * e);
    cortes.sort((p, q) => p - q);
    for (let k = 0; k + 1 < cortes.length; k++) {
      const s = cortes[k], s1 = cortes[k + 1]; if (s1 - s < 1e-4) continue;
      const c = Math.floor(((s + s1) / 2 + lado / 2) / FAIXA.traco) % 2 ? BRANCO : VERM, b = pos.length / 3;
      for (const [u, w] of [[s, FAIXA.de], [s, FAIXA.ate], [s1, FAIXA.de], [s1, FAIXA.ate]]) {
        const d = lim + w, x = ex ? ex * d : u, z = ez ? ez * d : u;
        pos.push(x, heightAt(x, z) + FAIXA.sobe, z); cor.push(...c);
      }
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.name = 'bordaFaixa'; m.visible = false; m.castShadow = m.receiveShadow = false; m.matrixAutoUpdate = false;
  return m;
}

/* quanto falta até o limite (0 = encostado) */
const ateABorda = (p, lado) => lado * LIMITE - Math.max(Math.abs(p.x), Math.abs(p.z));

/* uma vez por quadro, depois do limite aplicado: liga a faixa por perto e diz se é hora do aviso */
export function criarAvisoDaBorda({ lado, faixa = null }) {
  let ultimo = -Infinity;
  return {
    update(p, agora, folga = 0.05) {
      const d = ateABorda(p, lado);
      if (faixa) faixa.visible = d < PERTO;
      if (d > folga || agora - ultimo < INTERVALO) return false;
      ultimo = agora;
      return true;
    },
    recomecar() { ultimo = -Infinity; if (faixa) faixa.visible = false; },
  };
}
