//# allFunctionsCalledOnLoad
/* ================================================================
   O FRENTISTA DO POSTO (só no solo). É um civil de verdade (js/civis.js, o último da lista: rotina, susto, fuga,
   morte e volta, como quem serve na loja e na lanchonete), de camisa azul com faixa refletiva e boné, que fica na
   ponta da ilha do lado da loja. Quem para ao volante ao lado de uma bomba (js/posto.js) o chama: ele vem pelo
   caminho em volta das ilhas, fica do lado do carro, põe o bico no tanque (ou, se o tanque já
   encheu, completa) e, com o carro sujo, passa o rodo no para-brisa e tira o barro da lataria. Depois volta. O que o
   jogador ganha: o motor forte dura o dobro (2 × TANQUE.DURA_S) e o barro sai. Encher mais depressa foi medido e saiu:
   ele chega com o tanque quase cheio (com o bico 3× mais rápido: 2,52 → 2,08 s na ilha de perto, N=1; nada
   na outra, onde ele chega depois do tanque cheio).

   NUNCA NA FRENTE DO CARRO. Ele só anda pelo ANEL de cada ilha (LADO_M do meio dela, do lado de fora da ilha
   desenhada, longe da bomba, do balizador e do pilar) e pelas duas travessias entre as ilhas, nas pontas. Um trecho
   só vale se não passa a menos de CORPO_M + FOLGA_M da lataria de nenhum carro e não entra no CORREDOR à frente de
   quem tem motorista (FRENTE_M; atrás, se ele anda de ré). Fechado o trecho, ele espera onde está; sem caminho ou sem
   lugar do lado do carro, não vem, e o posto funciona como sempre funcionou.

   O trânsito que abastece (js/transito.js `c.posto`) também é atendido, de lado e atrás do meio do carro (ali o
   motorista dele não o vê como gente na faixa), só se dá tempo de chegar, e ele se afasta TRANSITO_S antes de o carro sair,
   que sai para a pista, do lado de lá.

   Sem ele (fugiu, morreu, bomba estourada, posto tomado, partida online) nada muda: o mesmo tempo, o motor forte de sempre, sem rodo, sem fala.
   Nenhuma malha, luz ou material novo: o corpo é o dos civis, o bico e o rodo são peças dele (js/corpoforma.js).
   Nada alocado por quadro: as caixas dos carros e o caminho são vetores guardados.
   ================================================================ */
import { TANQUE } from './veiculo-vida.js';

export const FRENTISTA = Object.freeze({
  CASA: [-3.5, 1.95], GIRO: 0,         // local do posto (js/paradas.js): a ponta da ilha do lado da loja, virado para as bombas
  ILHAS: [-10.5, -3.5], LADO_M: 1.05,  // o meio das ilhas e o anel em volta (a ilha tem 0,7 de meia largura; a mangueira, 0,41)
  PONTAS: [1.95, 9.05],                // as pontas do anel (a ilha vai de 2,4 a 8,6; o balizador, a 2,62 e 8,38)
  TINTA: 0x1f3fb8,                     // a camisa do uniforme: azul da Serra Azul, que nenhuma das camisas dos civis tem (js/civis.js CAMISAS)
  CORRE_MS: 3.2, VOLTA_MS: 1.35,       // vem correndo, volta andando
  CORPO_M: 0.3, FOLGA_M: 0.3,          // o corpo, e o que sobra até a lataria (a caixa do carro já tem 10 cm a mais)
  ALCANCE_M: 1.2,                      // da lataria até o corpo, no máximo: o braço com o bico
  FRENTE_M: 5,                         // o corredor à frente de quem tem motorista
  COMPLETA_S: 1.2, LIMPA_S: 1.8, SUJO: 0.04, ESPERA_S: 4,   // com o bico na mão dele (ou completando) o motor forte dura o dobro
  TRANSITO_S: 0.6,                     // sai de perto do carro do trânsito quando falta isto para ele sair (ele sai para o outro lado)
  PERTO_M: 80,                         // o jogador mais longe que isto: ninguém chama, ele fica em casa
  TOCA_M: 0.13,                        // o último passo, fora do anel: o corpo a isto da caixa do carro, e o bico chega à lataria
  APONTA_M: 12, APONTA_S: 0.5, APONTA_RAIO: 0.6,
  REPLANEJA_S: 0.5, DESISTE_S: 6,
});
const F = FRENTISTA, GIRO = { S: [1, 0], L: [0, 1], N: [-1, 0], O: [0, -1] };

/* ---------------- a geometria, pura ---------------- */
/* a caixa do carro no chão: centro, frente (+X do carro), meias medidas com a folga de 10 cm, e o rumo da velocidade */
export function caixaDe(v, out) {
  const b = v.chassisBody, p = b.position, q = b.quaternion, h = v.cfg.half;
  let fx = 1 - 2 * (q.y * q.y + q.z * q.z), fz = 2 * (q.x * q.z - q.w * q.y); const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
  out.x = p.x; out.z = p.z; out.y = p.y; out.fx = fx; out.fz = fz; out.hl = h[0] + 0.1; out.hw = h[2] + 0.1;
  out.anda = b.velocity.x * fx + b.velocity.z * fz;
  return out;
}
/* do ponto (x, z) à caixa, no chão: 0 dentro */
export function ateACaixa(B, x, z) {
  const dx = x - B.x, dz = z - B.z, u = Math.abs(dx * B.fx + dz * B.fz) - B.hl, w = Math.abs(-dx * B.fz + dz * B.fx) - B.hw;
  return Math.hypot(Math.max(u, 0), Math.max(w, 0));
}
/* o corredor de quem tem motorista: à frente (e atrás, se anda de ré), da largura dele mais o corpo */
export function noCorredor(B, x, z, r = F.CORPO_M) {
  const dx = x - B.x, dz = z - B.z, u = dx * B.fx + dz * B.fz, w = Math.abs(-dx * B.fz + dz * B.fx);
  if (w > B.hw + r + 0.3) return false;
  return (u > B.hl - 0.3 && u < B.hl + F.FRENTE_M) || (B.anda < -0.3 && u < -B.hl + 0.3 && u > -B.hl - F.FRENTE_M);
}
/* o trecho de a a b passa longe de todas as caixas, e fora do corredor de quem tem motorista? Quem já está perto de uma
   lataria (o carro parou rente a ele) pode sair dali: só não chega mais perto */
export function trechoLivre(ax, az, bx, bz, caixas, n) {
  const k = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2)), r = F.CORPO_M + F.FOLGA_M;
  for (let j = 0; j < n; j++) {
    const B = caixas[j], lim = Math.min(r, ateACaixa(B, ax, az) - 0.02), corredor = B.guia && !noCorredor(B, ax, az);
    for (let i = 1; i <= k; i++) { const x = ax + (bx - ax) * i / k, z = az + (bz - az) * i / k; if (ateACaixa(B, x, z) < lim || (corredor && noCorredor(B, x, z))) return false; }
  }
  return true;
}

/* O ANEL: seis pontos por ilha (as quatro quinas e o meio de cada ponta), em volta, e as duas travessias.
   `lugar`: o posto de js/paradas.js. Devolve { nos: [{x, z}], arestas: [[i, j]], lados: [[i, j]] (onde se para ao lado do carro) } */
export function anelDoPosto(lugar) {
  const [c, s] = GIRO[lugar.frente], mundo = (lx, lz) => ({ x: lugar.x + lx * c + lz * s, z: lugar.z - lx * s + lz * c });
  const nos = [], arestas = [], lados = [];
  F.ILHAS.forEach((ix, i) => {
    const [a, b] = F.PONTAS, o = i * 6;
    for (const [lx, lz] of [[ix - F.LADO_M, a], [ix, a], [ix + F.LADO_M, a], [ix + F.LADO_M, b], [ix, b], [ix - F.LADO_M, b]]) nos.push(mundo(lx, lz));
    for (let k = 0; k < 6; k++) { arestas.push([o + k, o + (k + 1) % 6]); lados.push([o + k, o + (k + 1) % 6]); }
  });
  arestas.push([2, 6], [3, 11]); lados.push([2, 6], [3, 11]);   // as travessias: a ponta de lá da ilha oeste com a de cá da leste
  return { nos, arestas, lados, mundo };
}

/* ---------------- o módulo no jogo ---------------- */
/* deps: { lugar (o posto), Civis, Car, state, player, Posto () , Transito () , serve () (bombas inteiras, posto não tomado),
   avisar (msg, ms), ativo () (só no solo), mira () ({ o, d }), armado () (a mira erguida), som () } */
export function criarFrentista({ lugar, Civis, Car, state, player, Posto = () => null, Transito = () => null, serve = () => true, avisar = () => {}, ativo = () => true,
  mira = () => null, armado = () => false, som = null }) {
  const A = lugar ? anelDoPosto(lugar) : null, N = A ? A.nos.length : 0, S = N, G = N + 1;
  let civil = null;
  const quem = () => (civil && civil.L.atende === 'bomba' ? civil : (civil = Civis.list.find(c => c.L.atende === 'bomba') || null));
  /* o caminho que o civil segue (js/civis.js `seguir`) e o que o Dijkstra usa: tudo guardado */
  const via = Array.from({ length: 16 }, () => ({ x: 0, y: lugar ? lugar.y : 0, z: 0 })), rumo = { via, n: 0, i: 0, vel: F.CORRE_MS, olha: 0, gesto: '', para: false, larga: false, chega: 0.15, x0: 0, z0: 0 };
  const caixas = Array.from({ length: 24 }, () => ({ x: 0, y: 0, z: 0, fx: 1, fz: 0, hl: 1, hw: 1, anda: 0, guia: false, v: null })); let nCaixas = 0;
  const dist = new Float64Array(N + 2), de = new Int16Array(N + 2), feito = new Uint8Array(N + 2), px = new Float64Array(N + 2), pz = new Float64Array(N + 2);
  const lig = Array.from({ length: N + 2 }, () => []);
  if (A) { for (const [i, j] of A.arestas) { lig[i].push(j); lig[j].push(i); } A.nos.forEach((q, i) => { px[i] = q.x; pz[i] = q.z; }); }
  const _o = { x: 0, z: 0, lado: -1, t: 0 }, _alvo = { x: 0, z: 0, lado: -1, t: 0 }, _casa = { x: 0, z: 0, lado: -1, t: 0 };
  /* o ponto do anel de onde ele deu o último passo até a lataria: dali para fora ele volta por este ponto, não em reta pela ilha */
  const _anel = { x: 0, z: 0 }, _toque = { x: 0, z: 0 }; let noToque = false;
  let fase = 'casa', alvo = null, bomba = null, doJogador = false, ate = 0, relogio = 0, espera = 0, replaneja = 0, aponta = 0, limpou = null, tanque = '';

  /* as caixas dos carros perto do posto; `guia`: tem motorista (o do jogador, ou um do trânsito) */
  function medir() {
    nCaixas = 0;
    const T = Transito(), rodando = T ? T.rodando : null;
    for (const v of Car.vehicles) {
      if (v.destruido || nCaixas >= caixas.length) continue;
      const p = v.chassisBody.position; if (Math.abs(p.x - lugar.x) > 40 || Math.abs(p.z - lugar.z) > 40) continue;
      const B = caixaDe(v, caixas[nCaixas++]); B.v = v; B.guia = state.driving && Car.atual === v;
      if (rodando) for (const o of rodando) if (o.v === v) B.guia = true;
    }
  }
  const caixaDo = v => { for (let q = 0; q < nCaixas; q++) if (caixas[q].v === v) return caixas[q]; return null; };
  /* o ponto do anel mais perto de (x, z): o lado e onde nele */
  function noAnel(x, z, out) {
    let melhor = Infinity;
    for (let k = 0; k < A.lados.length; k++) {
      const [i, j] = A.lados[k], a = A.nos[i], b = A.nos[j], ux = b.x - a.x, uz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz)));
      const d = Math.hypot(a.x + ux * t - x, a.z + uz * t - z);
      if (d < melhor) { melhor = d; out.lado = k; out.t = t; out.x = a.x + ux * t; out.z = a.z + uz * t; }
    }
    return melhor;
  }
  /* o lugar ao lado do carro `B`: no anel, encostado sem tocar, fora do corredor dele e longe dos outros carros; perto da
     bomba. `atras`: só atrás do meio do carro (o do trânsito não vê ali gente na faixa, js/transito.js `naFrente`) */
  function lugarAoLado(B, b, atras, out) {
    let melhor = Infinity; const r = F.CORPO_M + F.FOLGA_M;
    for (let k = 0; k < A.lados.length; k++) {
      const [i, j] = A.lados[k], a = A.nos[i], e = A.nos[j], n = Math.ceil(Math.hypot(e.x - a.x, e.z - a.z) / 0.25);
      for (let m = 0; m <= n; m++) {
        const x = a.x + (e.x - a.x) * m / n, z = a.z + (e.z - a.z) * m / n, d = ateACaixa(B, x, z);
        if (d < r || d > F.CORPO_M + F.ALCANCE_M || noCorredor(B, x, z) || (atras && (x - B.x) * B.fx + (z - B.z) * B.fz > -0.4)) continue;
        let livre = true; for (let q = 0; q < nCaixas; q++) if (caixas[q] !== B && (ateACaixa(caixas[q], x, z) < r || (caixas[q].guia && noCorredor(caixas[q], x, z)))) livre = false;
        const nota = d + 0.35 * Math.hypot(x - b.x, z - b.z);
        if (livre && nota < melhor) { melhor = nota; out.lado = k; out.t = m / n; out.x = x; out.z = z; }
      }
    }
    return melhor < Infinity;
  }
  /* o último passo: do lugar `P` no anel, reto para a lataria, até TOCA_M dela. Só se não entra no corredor nem perto de outro carro */
  function passoAteOCarro(B, P) {
    const d = ateACaixa(B, P.x, P.z), k = d - F.CORPO_M - F.TOCA_M; if (k < 0.05) return false;
    const r = rumoPara(P.x, P.z, B), x = P.x + Math.sin(r) * k, z = P.z + Math.cos(r) * k;
    if (noCorredor(B, x, z)) return false;
    for (let q = 0; q < nCaixas; q++) if (caixas[q] !== B && (ateACaixa(caixas[q], x, z) < F.CORPO_M + F.FOLGA_M || (caixas[q].guia && noCorredor(caixas[q], x, z)))) return false;
    _anel.x = P.x; _anel.z = P.z; _toque.x = x; _toque.z = z;
    return true;
  }
  /* um trecho só, até `P`: o último passo, e a volta dele para o anel (que só se afasta do carro) */
  function umPasso(c, P, olha, gesto) { const p = c.group.position; via[0].x = P.x; via[0].z = P.z; rumo.n = 1; rumo.i = 0; rumo.vel = F.VOLTA_MS; rumo.olha = olha; rumo.gesto = gesto; rumo.para = false; rumo.larga = P === _anel; rumo.chega = P === _anel ? 0.15 : 0.06; rumo.x0 = p.x; rumo.z0 = p.z; }
  /* quem começa e quem chega se ligam às pontas do lado deles; fora do anel, a todo nó a menos de 6 m */
  function pontas(k, P, lista) {
    lista.length = 0;
    if (P.lado < 0) { for (let i = 0; i < N; i++) if (Math.hypot(px[i] - px[k], pz[i] - pz[k]) < 6) lista.push(i); return; }
    lista.push(A.lados[P.lado][0], A.lados[P.lado][1]);
  }
  /* o caminho de `c` até `P` (um ponto do anel), pelo Dijkstra sobre os trechos livres. Falso: não há */
  function tracar(c, P, vel, olha, gesto) {
    const q = c.group.position, p = noToque ? _anel : q, sai = noToque ? 1 : 0, lS = lig[S], lG = lig[G];   // encostado no carro: o caminho começa no anel
    px[S] = p.x; pz[S] = p.z; px[G] = P.x; pz[G] = P.z;
    noAnel(p.x, p.z, _o); if (Math.hypot(_o.x - p.x, _o.z - p.z) > 0.4) _o.lado = -1;
    pontas(S, _o, lS); pontas(G, P, lG);
    if ((_o.lado >= 0 && _o.lado === P.lado) || Math.hypot(P.x - p.x, P.z - p.z) < 0.5) lS.push(G);
    dist.fill(Infinity); feito.fill(0); de.fill(-1); dist[S] = 0;
    for (;;) {
      let u = -1; for (let i = 0; i < N + 2; i++) if (!feito[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || u === G) break;
      feito[u] = 1;
      const lu = lig[u], chega = u !== S && lG.includes(u);
      for (let k = 0; k <= lu.length; k++) {
        const w = k < lu.length ? lu[k] : chega ? G : -1;
        if (w < 0 || feito[w] || w === S || !trechoLivre(px[u], pz[u], px[w], pz[w], caixas, nCaixas)) continue;
        const d = dist[u] + Math.hypot(px[w] - px[u], pz[w] - pz[u]);
        if (d < dist[w]) { dist[w] = d; de[w] = u; }
      }
    }
    if (!(dist[G] < Infinity)) return false;
    let n = sai; for (let k = G; k !== S; k = de[k]) n++;
    if (n > via.length) return false;
    for (let k = G, m = n - 1; m >= sai; m--, k = de[k]) { via[m].x = px[k]; via[m].z = pz[k]; }
    if (sai) { via[0].x = _anel.x; via[0].z = _anel.z; rumo.larga = true; }
    rumo.chega = 0.15;
    rumo.n = n; rumo.i = 0; rumo.vel = vel; rumo.olha = olha; rumo.gesto = gesto; rumo.para = false; rumo.x0 = q.x; rumo.z0 = q.z;
    c.rumo = rumo;
    return true;
  }
  /* o rumo do ponto (x, z) para o ponto mais perto da lataria */
  const rumoPara = (x, z, B) => {
    const dx = x - B.x, dz = z - B.z, u = Math.max(-B.hl, Math.min(B.hl, dx * B.fx + dz * B.fz)), w = Math.max(-B.hw, Math.min(B.hw, -dx * B.fz + dz * B.fx));
    return Math.atan2(B.x + B.fx * u - B.fz * w - x, B.z + B.fz * u + B.fx * w - z);
  };
  /* vai até o carro `v`, parado ao lado da bomba `b`. Verdadeiro: ele vem */
  function ir(c, v, b, jogador) {
    medir();
    const B = caixaDo(v);
    if (!B || !lugarAoLado(B, b, !jogador, _alvo) || !tracar(c, _alvo, F.CORRE_MS, rumoPara(_alvo.x, _alvo.z, B), 'bico')) return false;
    alvo = v; bomba = b; doJogador = jogador; fase = 'vai'; espera = 0; limpou = null; tanque = '';
    return true;
  }
  /* para casa, pelo anel; sem caminho, espera onde está */
  function casa(c) {
    alvo = null; bomba = null; doJogador = false; espera = 0;
    const L = c.L, p = c.group.position;
    if (Math.hypot(p.x - L.x, p.z - L.z) < 0.3) { c.rumo = null; fase = 'casa'; return; }
    noAnel(L.x, L.z, _casa); _casa.x = L.x; _casa.z = L.z;
    medir();
    if (tracar(c, _casa, F.VOLTA_MS, L.giro, '')) { fase = 'volta'; return; }
    c.rumo = rumo; rumo.n = rumo.i = 0; rumo.olha = c.group.rotation.y; rumo.gesto = ''; rumo.para = false; fase = 'preso';
  }
  const livre = c => !!c && c.alive && c.enabled && !c.emprestado && c.estado === 'ROTINA';
  const chegou = () => rumo.i >= rumo.n;

  /* ---------------- o que o posto pergunta ---------------- */
  /* o jogador parou ao lado da bomba `b` com o carro `v`: ele vem? */
  function chamar(v, b) {
    const c = quem();
    if (!A || !ativo() || !serve() || !livre(c) || (alvo && doJogador)) return false;
    return ir(c, v, b, true);
  }
  const segura = v => fase === 'bico' && doJogador && alvo === v && chegou() && livre(quem());
  /* o tanque encheu: verdadeiro se foi com ele segurando (a fala é dele, e o motor forte dura o dobro). Se ainda vinha,
     chegando ele completa (COMPLETA_S), e o dobro vem aí */
  function encheu(v) {
    if (alvo !== v || !doJogador) return false;
    if (segura(v)) { tanque = 'dele'; depois(); return true; }
    if (fase === 'vai' || fase === 'encosta') tanque = 'cheio';
    return false;
  }
  /* o que vem depois do bico: o rodo, com o carro sujo; senão fica um pouco ao lado e volta */
  function depois() {
    if (alvo && (alvo.barro || 0) > F.SUJO && limpou !== alvo) { fase = 'rodo'; ate = relogio + F.LIMPA_S; rumo.gesto = 'rodo'; }
    else { fase = 'feito'; ate = relogio + F.ESPERA_S; rumo.gesto = ''; }
  }

  /* ---------------- um quadro ---------------- */
  function apontada(c, dt) {
    if (state.driving || state.flying || player.dead || !armado()) return (aponta = 0);
    const p = c.group.position;
    if (Math.hypot(player.pos.x - p.x, player.pos.z - p.z) > F.APONTA_M) return (aponta = 0);
    const r = mira(); if (!r) return (aponta = 0);
    const ox = p.x - r.o.x, oy = p.y + 1.2 - r.o.y, oz = p.z - r.o.z, ao = ox * r.d.x + oy * r.d.y + oz * r.d.z, fora2 = ox * ox + oy * oy + oz * oz - ao * ao;
    aponta = ao > 0 && fora2 < F.APONTA_RAIO * F.APONTA_RAIO ? aponta + dt : 0;
    return aponta > F.APONTA_S;
  }
  function update(dt = 0) {
    relogio += dt;
    const c = quem();
    if (!A || !c) return;
    if (!ativo()) { if (fase !== 'casa') { fase = 'casa'; alvo = null; noToque = false; c.rumo = null; } return; }
    if (!livre(c)) { if (fase !== 'fora') { fase = 'fora'; alvo = null; bomba = null; noToque = false; c.rumo = null; } aponta = 0; return; }   // fugiu, se escondeu, morreu: o serviço acabou
    const p = c.group.position;
    if (noToque && rumo.larga && rumo.i > 0) noToque = false;   // já está no anel
    if (fase === 'casa' && Math.hypot(player.pos.x - p.x, player.pos.z - p.z) > F.PERTO_M) return;
    /* quem aponta a arma para ele o assusta. Do carro que vem para cima dele quem cuida é a rotina de todo civil (CARRO_S, CARRO_M de
       js/civis.js): uma regra daqui, por distância e velocidade, o fazia fugir de quem ia embora e de quem só passava na pista */
    if (apontada(c, dt)) { aponta = 0; Civis.assustar(c, player.pos.x, player.pos.z); return; }
    if (fase === 'fora') casa(c);                        // voltou à rotina, onde a fuga começou: para casa, pelo anel
    const T = Transito(), P = Posto();
    /* o trânsito que para na bomba: vai do lado dele, se o jogador não chamou */
    if (fase === 'casa') {
      if (!T || !serve() || !P) return;
      for (const o of T.rodando) {
        if (o.posto !== 2 || o.enche < F.TRANSITO_S + 1.5 || o.v.destruido) continue;
        const q = o.v.chassisBody.position; let b = null, bd = 8;
        for (const k of P.bombas) { const e = Math.hypot(k.x - q.x, k.z - q.z); if (!k.estourou && e < bd) { bd = e; b = k; } }
        if (!b || !ir(c, o.v, b, false)) continue;
        if (dist[G] / F.CORRE_MS * 1.5 + F.TRANSITO_S + 1.5 < o.enche) break;   // dá tempo de chegar e servir
        alvo = null; bomba = null; c.rumo = null; fase = 'casa';
      }
      return;
    }
    /* o carro foi embora, ou o do trânsito vai sair: ele espera a lataria deixar o lugar, e volta */
    if (alvo) {
      let ficou = !alvo.destruido;
      if (ficou && doJogador) ficou = state.driving && Car.atual === alvo && !!P && P.noBico === alvo;
      else if (ficou) { ficou = false; if (T) for (const o of T.rodando) if (o.v === alvo && o.posto === 2 && o.enche > F.TRANSITO_S) ficou = true; }
      if (!ficou) { alvo = null; bomba = null; fase = 'sai'; espera = 0;
        if (noToque) umPasso(c, _anel, c.group.rotation.y, ''); else { rumo.n = rumo.i; rumo.gesto = ''; rumo.para = false; }
      }
    }
    if (fase === 'sai') {
      espera += dt; medir();
      let perto = false; for (let q = 0; q < nCaixas; q++) if (caixas[q].guia && (ateACaixa(caixas[q], p.x, p.z) < 2.5 || noCorredor(caixas[q], p.x, p.z))) perto = true;
      if ((!perto && chegou()) || espera > F.DESISTE_S) casa(c);
      return;
    }
    if (fase === 'feito') { if (relogio > ate) casa(c); return; }
    if (fase === 'bico' && tanque === 'cheio' && relogio > ate) {   // chegou com o tanque já cheio: completou
      tanque = 'dele'; alvo.turbo = (alvo.turbo || 0) + TANQUE.DURA_S;
      avisar('Frentista: completou · motor forte por 2 min', 2200); if (som) som();
      depois(); return;
    }
    if (fase === 'rodo') {
      if (relogio > ate) {
        if (alvo) { limpou = alvo; alvo.barro = 0; avisar('Frentista: vidro limpo · e a lataria sem barro', 2200); if (som) som(); }
        fase = 'feito'; ate = relogio + F.ESPERA_S / 2; rumo.gesto = '';
      }
      return;
    }
    if (chegou() && fase === 'volta') { c.rumo = null; fase = 'casa'; return; }
    if (chegou() && fase === 'vai') {   // ao lado do carro: o último passo, até o bico tocar a lataria
      medir(); const B = caixaDo(alvo);
      if (B && passoAteOCarro(B, _alvo)) { noToque = true; umPasso(c, _toque, rumoPara(_toque.x, _toque.z, B), 'bico'); }
      fase = 'encosta'; espera = 0; return;
    }
    if (fase === 'encosta') { espera += dt; if (espera > 3) rumo.i = rumo.n; if (chegou()) { fase = 'bico'; espera = 0; ate = relogio + F.COMPLETA_S; } return; }
    if (fase === 'bico') return;
    /* andando (ou preso): o trecho de agora continua livre? Carro que entrou nele: espera ali, e refaz o caminho de tempos em tempos */
    medir();
    /* o trecho planejado (de onde ele começou, ou do ponto anterior), não o de onde ele está: na quina ele passa um pouco
       por fora, e dali a reta até o próximo ponto rasparia a lataria que o trecho de verdade não raspa */
    const i = Math.min(rumo.i, rumo.n - 1), a = via[Math.max(0, i)], ax = i > 0 ? via[i - 1].x : rumo.x0, az = i > 0 ? via[i - 1].z : rumo.z0;
    const ok = fase !== 'preso' && rumo.n > 0 && trechoLivre(ax, az, a.x, a.z, caixas, nCaixas);
    rumo.para = !ok;
    if (ok) { espera = 0; return; }
    espera += dt;
    if (relogio < replaneja) return;
    replaneja = relogio + F.REPLANEJA_S;
    const B = alvo && espera < F.DESISTE_S ? caixaDo(alvo) : null;
    if (B && lugarAoLado(B, bomba, !doJogador, _alvo) && tracar(c, _alvo, rumo.vel, rumoPara(_alvo.x, _alvo.z, B), rumo.gesto)) return;
    casa(c);
  }
  function recomecar() { fase = 'casa'; alvo = null; bomba = null; doJogador = false; limpou = null; tanque = ''; aponta = 0; espera = 0; noToque = false; const c = quem(); if (c) c.rumo = null; }
  return { update, recomecar, chamar, encheu, quem, anel: A, get fase() { return fase; }, get alvo() { return alvo; }, get aponta() { return aponta; } };
}
