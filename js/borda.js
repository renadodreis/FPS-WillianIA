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
