//# allFunctionsCalledOnLoad
/* ================================================================
   POR ONDE IR, num lugar que já traz os caminhos prontos.

   A busca de js/passo.js é uma grade plana de 33 m: a escada e a laje em cima dela
   são a mesma célula, e um beco de 2,4 m some no arredondamento. O morro publica o
   grafo dele (js/favela.js, `caminhos`: nós no meio do corredor, cada trecho provado
   com o passo de verdade), e aqui fica só a conta.

   Uma busca por DESTINO, guardada: os quatro que caçam o jogador leem o mesmo campo,
   e quem volta para casa lê o do posto dele. Pronto o campo, o próximo passo é ler um
   vetor. Puro: sem THREE, sem sorteio, e nada se aloca depois da primeira vez que um
   destino é pedido.
   ================================================================ */

/* escada cansa e laje é a casa dos outros: na rua se anda pela rua */
const PESO = { chao: 1, escada: 1.25, laje: 2.5 };
const ANDAR = 3;                      // um metro de altura vale três de chão: o beco de cima não é "perto"
/* COMO se anda em cada trecho. Quem percorre a rota inteira chega em cada nó um pouco
   fora do meio, e no pé da escada de 1,2 m isso basta para ele achar que ela é parede:
   15 de 82 rotas entre o largo e os postos paravam ali. Subida vai em linha reta;
   laje não tem parede do lado, e quem anda nela não pode passar da beira */
export const RUA = 0, LAJE = 1, ESCADA = 2;

const CORTA_M = 12;                   // até onde se procura atalho, e por onde entrar

/* `reto(p, q)`: o corpo vai em linha reta de um ao outro? (js/passo.js) */
export function criarRotas({ nos, arestas }, peso = PESO, reto = () => false) {
  const n = nos.length, M = arestas.length;
  const ini = new Int32Array(n + 1), viz = new Int16Array(2 * M), custo = new Float32Array(2 * M), qual = new Int16Array(2 * M);
  const modos = Uint8Array.from(arestas, ([a, b, tipo]) => (tipo === 'escada' || Math.abs(nos[a].y - nos[b].y) > 0.6 ? ESCADA : tipo === 'laje' ? LAJE : RUA));
  for (const [a, b] of arestas) { ini[a + 1]++; ini[b + 1]++; }
  for (let i = 0; i < n; i++) ini[i + 1] += ini[i];
  const cabe = ini.slice();
  arestas.forEach(([a, b, tipo], k) => {
    const A = nos[a], B = nos[b], c = Math.hypot(A.x - B.x, A.y - B.y, A.z - B.z) * (peso[tipo] || 1);
    for (const [de, para] of [[a, b], [b, a]]) { const i = cabe[de]++; viz[i] = para; custo[i] = c; qual[i] = k; }
  });

  /* o trecho mais perto do ponto, e a que altura dele (0 no nó a, 1 no b). É trecho e
     não nó: no meio de um beco de 10 m o nó mais perto pode ser o do beco vizinho.
     `alem`: o seguinte, na ordem de perto para longe */
  const T = { aresta: -1, k: 0, d: Infinity };
  function trecho(x, y, z, alem = -1) {
    T.aresta = -1; T.k = 0; T.d = Infinity;
    for (let i = 0; i < M; i++) {
      const A = nos[arestas[i][0]], B = nos[arestas[i][1]], ux = B.x - A.x, uz = B.z - A.z, l = ux * ux + uz * uz;
      const k = l > 0 ? Math.max(0, Math.min(1, ((x - A.x) * ux + (z - A.z) * uz) / l)) : 0;
      const ex = x - A.x - ux * k, ez = z - A.z - uz * k, d = Math.sqrt(ex * ex + ez * ez) + ANDAR * Math.abs(y - A.y - (B.y - A.y) * k);
      if (d < T.d && d > alem) { T.d = d; T.k = k; T.aresta = i; }
    }
    return T;
  }
  /* o nó mais perto */
  function perto(x, y, z) { trecho(x, y, z); return T.aresta < 0 ? -1 : arestas[T.aresta][T.k > 0.5 ? 1 : 0]; }

  const campos = new Map();
  /* { prox, dist }: de cada nó, o próximo rumo a `para` e quanto falta */
  function campo(para) {
    let c = campos.get(para);
    if (c) return c;
    const prox = new Int16Array(n).fill(-1), dist = new Float32Array(n).fill(Infinity), feito = new Uint8Array(n);
    dist[para] = 0; prox[para] = para;
    for (;;) {
      let u = -1, m = Infinity;
      for (let i = 0; i < n; i++) if (!feito[i] && dist[i] < m) { m = dist[i]; u = i; }
      if (u < 0) break;
      feito[u] = 1;
      for (let e = ini[u]; e < ini[u + 1]; e++) { const v = viz[e], d = m + custo[e]; if (d < dist[v]) { dist[v] = d; prox[v] = u; } }
    }
    campos.set(para, c = { prox, dist });
    return c;
  }
  /* de um ponto qualquer, a ponta do trecho por onde se chega antes: quem está no meio
     do beco não volta ao começo dele para depois ir. O trecho é o mais perto a que o CORPO
     chega: do canto de uma laje, o mais perto era a escada do outro lado da mureta, e
     o guarda chamado para a rua empurrava a mureta até a partida acabar. E se dali ao nó não
     há reta (a mesa da laje no meio), `porta` é por onde se passa antes de ir a ele */
  const _p = { x: 0, y: 0, z: 0 }, _q = { x: 0, y: 0, z: 0 }; let porta = null;
  function chega() {
    const A = nos[arestas[T.aresta][0]], B = nos[arestas[T.aresta][1]];
    _q.x = A.x + (B.x - A.x) * T.k; _q.y = A.y + (B.y - A.y) * T.k; _q.z = A.z + (B.z - A.z) * T.k;
    return reto(_p, _q);
  }
  function entrar(x, y, z, para) {
    _p.x = x; _p.y = y; _p.z = z;
    trecho(x, y, z);
    while (T.aresta >= 0 && T.d < CORTA_M && !chega()) trecho(x, y, z, T.d);
    if (T.aresta < 0 || T.d >= CORTA_M) trecho(x, y, z);                    // a nenhum: o mais perto, e o desvio que se vire
    if (T.aresta < 0) return -1;
    const [a, b] = arestas[T.aresta], c = campo(para).dist, A = nos[a], B = nos[b], l = Math.hypot(B.x - A.x, B.z - A.z), no = c[a] + l * T.k <= c[b] + l * (1 - T.k) ? a : b;
    porta = !reto(_p, nos[no]) && chega() ? _q : null;
    return no;
  }
  /* o mesmo para quem está ENTRE dois nós vizinhos, a e b, e já sabe disso. Perguntar à
     geometria, na escada, dava a laje encostada nela: o par da ronda saía por cima das
     casas e dava a volta no morro para chegar a 10 m dali */
  function sair(p, a, b, para) {
    const c = campo(para).dist, A = nos[a], B = nos[b];
    return c[a] + Math.hypot(p.x - A.x, p.z - A.z) <= c[b] + Math.hypot(p.x - B.x, p.z - B.z) ? a : b;
  }
  /* ATALHO: enquanto o corpo já vai em reta ao nó seguinte, é para ele que se anda. Os nós
     ficam no meio do corredor, e de nó em nó o guarda descia em Z os degraus ao lado da
     capela. `G` é { no, antes, modo }. Só entre trechos do mesmo jeito (o pé da escada se
     pega de frente), e nunca na laje, que tem beira */
  function cortar(G, p, para) {
    const { prox } = campo(para);
    for (let d = prox[G.no]; d >= 0 && d !== G.no && G.modo !== LAJE && modo(G.no, d) === G.modo && Math.hypot(nos[d].x - p.x, nos[d].z - p.z) < CORTA_M && reto(p, nos[d]); d = prox[G.no]) { G.antes = G.no; G.no = d; }
  }
  /* como se anda do nó i ao vizinho j */
  const modo = (i, j) => { for (let e = ini[i]; e < ini[i + 1]; e++) if (viz[e] === j) return modos[qual[e]]; return RUA; };
  /* a lista de nós, de ponta a ponta; vazia se não há caminho */
  function rota(de, para, saida = []) {
    const { prox } = campo(para);
    saida.length = 0;
    if (prox[de] < 0) return saida;
    for (let i = de; ; i = prox[i]) { saida.push(i); if (i === para) return saida; }
  }
  return {
    nos, perto, entrar, sair, cortar, campo, rota, modo,
    get porta() { return porta; },
    /* ... e no trecho em que `perto` e `entrar` puseram o ponto; e a outra ponta dele */
    get modoDaqui() { return T.aresta < 0 ? RUA : modos[T.aresta]; },
    outraPonta: i => (T.aresta < 0 ? i : arestas[T.aresta][0] === i ? arestas[T.aresta][1] : arestas[T.aresta][0]),
    /* o trecho entre o nó e o k-ésimo vizinho passa por laje? */
    porLaje: (i, k) => arestas[qual[ini[i] + k]][2] === 'laje',
    grau: i => ini[i + 1] - ini[i],
    vizinho: (i, k) => viz[ini[i] + k],
  };
}
