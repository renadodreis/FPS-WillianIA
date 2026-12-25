/* ================================================================
   O DONO DO MORRO, o chefe da favela.

   O dono pediu "o Boss dentro da mansão no ponto mais alto, com colete e mais vida", o
   alvo principal. A luta é de cobertura: ele aparece, risca a reta vermelha que diz para
   onde vai atirar, dá a rajada e volta para trás do pilar. A janela em que ele ameaça é a
   mesma em que ele está exposto, e quem anda de lado sai da reta: morrer aqui é ter ficado
   parado. Contra quem não sai do lugar há a granada, com o anel no chão e dois segundos
   para sair dele.

   A 60 % e a 30 % da vida ele troca de lugar pelos caminhos da casa (`chefe.recuos`, de
   js/favela.js), sem cruzar com o jogador, e chama dois seguranças (js/guarnicao.js). Quem
   some ele procura, pela casa e pelo jardim. Não sai da mansão; e de fora dela não se ganha:
   sem ninguém por perto ele sai da vista e sara até o teto da fase.

   Quem percebe, atira e anda é js/enemies.js (a `mente` do plano); o corpo é de
   js/corpoforma.js. Um por partida, nunca no BR.
   ================================================================ */
import * as THREE from 'three';
import { noSeed } from './meshutils.js';
import { CLASSE } from './corpos.js';
import { criarRotas, RUA, ESCADA } from './rota.js';
import { sorteador, diretorDe } from './mente.js';
import { lugaresDeEntrega } from './entrega.js';
import { criarFuzilDeOuro } from './fuzildeouro.js';

export const VIDA = 1400, COLETE = 300, PONTOS = 2500;
/* cada fase começa abaixo de `ate` da vida. A pausa conta do começo da rajada */
const FASES = [
  { ate: 1, granada: 9, arma: { dano: [9, 13], rajada: 7, cadencia: 0.11, pausa: [2.3, 2.9], aviso: 1.1, atraso: 0.42, erro: 0.04, alcance: 34 } },
  { ate: 0.6, granada: 7.5, arma: { dano: [9, 13], rajada: 8, cadencia: 0.11, pausa: [2.1, 2.7], aviso: 1, atraso: 0.37, erro: 0.04, alcance: 34 } },
  { ate: 0.3, granada: 6, arma: { dano: [9, 13], rajada: 10, cadencia: 0.1, pausa: [2, 2.5], aviso: 0.9, atraso: 0.32, erro: 0.045, alcance: 34 } },
];
const ANDA = 3.4, CORRE = 5.6, SOBE = 3.8, BOCA = 1.43;      // m/s (em SOBE, na escada), e a altura de onde o tiro dele sai (js/enemies.js, `enemyFire`)
const REDOR_M = 12, FOLGA_M = 2.4;               // daí para fora da casa ele não briga: some da vista; e a que distância do jogador ele passa quando troca de lugar
const AVISO_M = 28;                              // de onde a tela diz de quem é a casa: a 12 m, quem corria já estava na porta em 1,5 s
const ULTIMO = 150, ATROPELO_S = 8;              // de vida que lhe sobra na última corrida; fase perdida mais depressa que isso é atropelo
const CORRIDA_S = 16, EMPACA_S = 3;              // passou de CORRIDA_S correndo, ele briga onde está; há EMPACA_S sem chegar mais perto, procura outro lugar
const SARA_S = 12, SARA = 40;                    // sem ninguém por perto há tanto tempo, tantos de vida por segundo
const OUVE_M = 75;                               // de até onde ele ouve o tiro, como os soldados
/* sem ver nem ouvir o jogador: tempo de sarar em paz, a granada onde ele sumiu, e aí vai atrás. Quem entrou na casa e ele
   ainda não viu, espera lá no alto por ESPERA_S. De cada canto, enxerga até ESPIA_M */
const SUMIU_S = 15, PROCURA_S = 20, ESPERA_S = 25, ESPIA_M = 13;
const CELULA = 0.8, DAI = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/* granada: quem não anda PARADO_M em PARADO_S a recebe; do aviso e do anel no chão ao estouro, FUGA_S no mínimo */
const PARADO_M = 2.6, PARADO_S = 5, GESTO_S = 0.7, FUGA_S = 2.8, RAIO = 4.6, DANO = 78, QUEDA = 18;
const ONDE = { cobertura: 'subiu para a cobertura', jardim: 'desceu para o jardim', sacada: 'saiu para a sacada', sala: 'voltou para a sala' };
const FALA = [null, '“ERROU DE CASA!”', '“SEGURA ELE AÍ!”', '“AGORA É SÉRIO!”'];     // até 17 letras: com mais, o aviso quebra em duas linhas
/* na tela de morte: morrer para ele tem de ensinar a não morrer de novo */
const LICAO = { rajada: 'DONO DO MORRO · saia da reta vermelha antes de ela piscar', granada: 'DONO DO MORRO · a granada caiu: saia do círculo' };
const OURO = '#ffcf4a', plano = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function criarChefe({ morro, Enemies, player, state, Structures, groundAt, lastShotInfo, scene, csmMat = m => m, SFX = {}, FX = null, playerDamage, explodir = () => {},
  heli = null, Pickups = null, arma = null, ganhar, atualizarArmas, MFlags = {}, Bosses = [], barra = null, avisar = () => {}, setTimeScale = () => {}, reforco = () => 0, restam = () => 99, ativo = () => true, noHeadset = () => false, semente = 1 }) {
  const { sala, recuos: [sacada, cobertura, jardim], ...casa } = morro.chefe, C = morro.casas.find(c => c.id === 'MANSAO');
  const R = criarRotas(morro.caminhos, undefined, (p, q) => daParaCortar(p, q)), nos = R.nos, D = diretorDe(player), sorte = sorteador(semente ^ 0xC4EFE), cena = criarCena({ scene, csmMat, sorte });
  /* os lugares dele: o nó de cada um, até onde vai, e os pontos em que ele cabe. Ao térreo (e
     à calçada em volta) ele só desce atrás de quem sumiu */
  const naSala = (x, z) => x > sala.x0 && x < sala.x1 && z > sala.z0 && z < sala.z1;
  const LUGAR = {
    sala: { no: casa.no, raio: 9, vale: naSala }, cobertura: { no: cobertura.no, raio: 9 },
    sacada: { no: sacada.no, raio: 14, vale: (x, z) => !naSala(x, z) && x < C.x0 }, jardim: { no: jardim.no, raio: 9 },
    terreo: { no: R.perto((C.x0 + C.x1) / 2, C.y0, (C.porta.z0 + C.porta.z1) / 2), raio: 19, vale: (x, z) => x > C.x0 - 4 && x < C.x1 && z > C.z0 && z < C.z1 + 4 },
  };
  for (const k in LUGAR) Object.assign(LUGAR[k], { meio: nos[LUGAR[k].no], pontos: [], fila: null, feito: null, pronto: false });
  const pontaSul = R.perto(sacada.x, sacada.y, sala.z1 - 3);      // a sacada tem duas pontas

  const e = Enemies.criar({ x: casa.x, y: casa.y, z: casa.z, tipo: 'soldado', nome: 'DONO DO MORRO', vida: VIDA, placa: COLETE, classe: CLASSE.CHEFE | CLASSE.BLINDAGEM, tinta: 0x23262d, escala: 1.18, peso: 3,
    volta: false, saque: false, dorme: 220, arma: FASES[0].arma, mente: { decidir, ferido, morreu } });
  e.name = 'DONO DO MORRO'; e.semPonto = true;      // no minimapa ele é losango (lá embaixo), nunca o ponto dos soldados
  const pe = e.group.position;

  const novo = () => ({ fase: 0, lugar: 'sala', indo: null, mudou: false, desde: 0, presaAte: 0, falta: Infinity, avancou: 0, no: -1, rumo: -1, modo: RUA, cortaEm: 0, posto: null, abrigo: null, porta: null, fartoEm: 0, trocaEm: 0, cobreEm: 0, atirava: false, rajadas: 0, zonzo: 0, lento: 0,
    granadaEm: 0, gesto: 0, jogou: 0, seguraAte: 0, contato: false, procura: false, canto: -1, olhaEm: 0, espiaEm: 0, voltouEm: 0, parado: { x: 0, z: 0, em: 0 }, visto: false, chegou: false, foraEm: 0, passeia: 0, base: 0, matou: null, avisou: false, chamou: false });
  /* o que ele sabe do jogador: onde o viu ou ouviu pela última vez */
  const V = { x: 0, y: 0, z: 0, em: -99 };
  const G = { viva: false, t: 0, voo: 0, fim: 0, de: new THREE.Vector3(), v: new THREE.Vector3(), quica: new THREE.Vector3(), para: new THREE.Vector3(), p: new THREE.Vector3() };
  let S = novo(), agora = 0, olhaEm = 0;
  /* todo aviso dele é do mesmo assunto: o novo toma o lugar do que ainda espera a vez, e morto ele se cala */
  const dizer = a => { if (!player.dead) avisar({ canal: 'chefe', vale: () => e.alive, cor: OURO, ...a }); };
  const Trofeu = arma && criarFuzilDeOuro({ arma, scene, SFX, farol: Pickups.farol, ganhar, avisar, atualizar: atualizarArmas });      // o fuzil dele
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _notas = new Float32Array(600);

  /* ================= O LUGAR ================= */
  /* onde ele cabe de pé, andando do nó, sem degrau: medido uma vez, no mundo de verdade,
     algumas células por quadro enquanto o jogador se aproxima (tudo de uma vez são 38 ms) */
  function medir(L, celulas) {
    const o = L.meio;
    if (!L.fila) { L.fila = [[0, 0, o.y]]; L.feito = new Set([0]); }
    for (; celulas > 0 && L.fila.length; celulas--) {
      const [i, j, y0] = L.fila.shift(), x = o.x + i * CELULA, z = o.z + j * CELULA, y = groundAt(x, z, y0 + 0.4);
      if (Math.abs(y - y0) > 0.35 || Math.hypot(x - o.x, z - o.z) > L.raio || (L.vale && !L.vale(x, z))) continue;
      Structures.collide(_a.set(x, y, z), 0.5, 1.95);
      if (Math.hypot(_a.x - x, _a.z - z) > 0.02) continue;
      L.pontos.push({ x, y, z });
      for (const [a, b] of DAI) { const k = (i + a) * 64 + j + b; if (!L.feito.has(k)) { L.feito.add(k); L.fila.push([i + a, j + b, y]); } }
    }
    if (!L.fila.length) { L.pronto = true; L.fila = L.feito = null; }
    return celulas;
  }
  /* o melhor ponto do lugar: `nota` é barata e sai para todos; `serve` olha paredes, e só
     se pergunta aos primeiros da lista */
  function escolher(nota, serve) {
    const P = LUGAR[S.lugar].pontos;
    if (!LUGAR[S.lugar].pronto) return null;
    for (let i = 0; i < P.length; i++) _notas[i] = nota(P[i]);
    for (let k = 0; k < 14; k++) {
      let m = 0;
      for (let i = 1; i < P.length; i++) if (_notas[i] > _notas[m]) m = i;
      if (!(_notas[m] > -50)) return null;
      if (serve(P[m])) return P[m];
      _notas[m] = -99;
    }
    return null;
  }
  const alveja = q => !Structures.segBlocked(_a.set(q.x, q.y + BOCA, q.z), _b.set(V.x, V.y + 1.2, V.z));
  const coberto = q => { _b.set(V.x, V.y + 1.62, V.z); return Structures.segBlocked(_b, _a.set(q.x, q.y + 1.2, q.z)) && Structures.segBlocked(_b, _a.set(q.x, q.y + 1.85, q.z)); };
  /* os outros são um cômodo só; no térreo o ponto pode estar atrás da parede do vizinho */
  const chego = q => S.lugar !== 'terreo' || Enemies.reto(pe, q);
  const novoPosto = () => { const antes = S.posto; return escolher(q => { const d = plano(q, V); return d < 4.5 ? -99 : sorte(1.4) - Math.abs(d - 9.5) * 0.35 - plano(q, pe) * 0.3 - (q === antes ? 4 : 0); }, q => alveja(q) && chego(q)); };
  const novoAbrigo = () => escolher(q => { const d = plano(q, pe); return d > 6 || plano(q, V) < 3 ? -99 : -d; }, q => coberto(q) && chego(q));
  /* de lugar nenhum daqui se vê o jogador: espera na mira da porta por onde ele vem, que é
     o primeiro ponto do caminho dele que se enxerga daqui. Nunca muito tempo no mesmo: quem
     espia de novo não pode achá-lo já na mira */
  function emboscada() {
    const antes = S.posto, farto = agora > S.fartoEm;
    for (const i of R.rota(R.perto(V.x, V.y, V.z), LUGAR[S.lugar].no, _rota)) {
      const n = nos[i], q = Math.abs(n.y - pe.y) < 1.6 && plano(n, pe) < 16 && escolher(p => { const d = plano(p, n), fica = antes ? plano(p, antes) : 9; return d < 3.5 || (farto && fica < 2) ? -99 : sorte(1.5) - Math.abs(d - 7) - plano(p, pe) * 0.2 + (fica < 0.1 ? 9 : 0); }, p => !Structures.segBlocked(_a.set(p.x, p.y + BOCA, p.z), _b.set(n.x, n.y + 1.2, n.z)) && chego(p));
      if (!q) continue;
      if (q !== antes) S.fartoEm = agora + sorte(3, 5.5);
      S.porta = n; return q;
    }
    return null;
  }

  /* ================= O QUE ELE SABE ================= */
  function sabe(p, t) {
    V.x = p.x; V.y = p.y; V.z = p.z; V.em = t; S.jogou = 0; S.contato = true;
    if (plano(S.parado, V) > PARADO_M) { S.parado.x = V.x; S.parado.z = V.z; S.parado.em = t; }
  }
  const naCasa = folga => { const p = player.pos; return p.x > C.x0 - folga && p.x < C.x1 + folga && p.z > C.z0 - folga && p.z < C.z1 + folga && p.y > C.y0 - 1 - folga * 0.3 && p.y < C.laje + 4; };
  const naSacada = () => { const p = player.pos; return p.x > C.x0 - 3 && p.x <= C.x0 && p.z > C.z0 && p.z < C.z1 && p.y > sala.y - 0.6; };
  const aoAlcance = () => !player.dead && !state.driving && !state.flying && naCasa(REDOR_M);

  /* ================= A CABEÇA ================= */
  function decidir(_, dt, o) {
    const t = o.t;
    if (!S.fase) return dormir(o);
    /* js/enemies.js só avisa do barulho quem está de patrulha: acordado, ele mesmo escuta */
    if (state.flying && heli) { V.x = heli.x; V.y = heli.y - 0.47; V.z = heli.z; V.em = t; }      // o motor diz onde ele está, e é da cabine que ele se esconde: voando, player.pos é o chão lá embaixo
    else if (o.ve || (plano(player.pos, pe) < D.passos && Math.abs(player.pos.y - pe.y) < 2)) sabe(player.pos, t);
    else if (lastShotInfo.t > Math.max(V.em, t - 0.4) && plano(lastShotInfo.pos, pe) < OUVE_M) sabe(lastShotInfo.pos, lastShotInfo.t);
    o.estado = 'ATACAR'; o.insiste = true; o.espaco = 0.4; o.chega = 0.25;
    /* empurrado da sacada, ele ficava lá embaixo tentando pisar num ponto de cima: volta pela escada */
    if (!S.indo && !S.procura && S.lugar !== 'jardim' && Math.abs(LUGAR[S.lugar].meio.y - pe.y) > 1.2) correr(S.lugar);
    if (S.indo) return mudar(o);
    const para = S.porta && t - V.em > 1.5 ? S.porta : V;
    o.olhar = o.ve ? o.rumo : Math.atan2(para.x - pe.x, para.z - pe.z);
    if (t < S.zonzo) return;
    if (D.emGraca) { S.gesto = 0; if (!S.procura) sumir(o); return; }         // acabou a cinemática da cidade: a granada que ele ia lançar não vale mais
    if (S.gesto) return arremessar(o);
    if (!aoAlcance()) { S.voltouEm = t; if (S.procura || S.lugar === 'terreo') desistir(); else sumir(o); return; }
    if (!e.avisoAte && !e.burstLeft && (querGranada(t) || procurar(o))) return;
    lutar(o);
  }
  /* ninguém o incomodou: da janela para a mesa, olhando o morro dele */
  function dormir(o) {
    const t = o.t;
    o.estado = 'PATRULHA'; o.chega = 0.4;
    if (t > S.passeia && LUGAR.sala.pronto) { S.passeia = t + sorte(7, 13); S.base = sorte() < 0.6 ? -Math.PI / 2 : sorte(-3, 3); S.posto = S.posto || sorte() < 0.4 ? null : escolher(q => sorte(4) - Math.abs(plano(q, casa) - 3), () => true); }
    if (!ir(o, S.posto || casa, 1.1)) o.olhar = S.base + Math.sin(t * 0.5) * 0.7;
  }
  function ir(o, q, vel) {
    if (plano(q, pe) <= o.chega + 0.1) return false;
    o.alvo = q; o.vel = vel;
    return true;
  }

  /* sai de trás da cobertura, ameaça, atira, volta */
  function lutar(o) {
    const { ve, t } = o, falta = e.nextBurst - t;
    if (e.avisoAte || e.burstLeft) {                       // de pé onde está; perdeu de vista, ainda sustenta por um instante
      S.atirava = true; o.mira = ve || t - V.em < 0.5;
      if (o.mira) D.pedir(e, e.peso, o.d, true);
      return;
    }
    if (S.atirava) { S.atirava = false; S.abrigo = null; S.cobreEm = S.trocaEm = 0; S.rajadas++; }
    /* na primeira fase, uma pausa sim, outra não, é atrás de alguma coisa (se o jogador
       anda e o descobre, procura outra). Depois ele troca de posto às claras */
    if (falta > 0.25 && S.fase === 1 && S.rajadas % 2) {
      if (t > S.cobreEm && (ve || !S.abrigo)) { S.cobreEm = t + 0.5; S.abrigo = novoAbrigo(); }
      if (S.abrigo && falta > plano(S.abrigo, S.posto || pe) / ANDA) { ir(o, S.abrigo, ANDA); return; }
    }
    /* a vez é pedida ANTES de erguer a arma: com dois seguranças atirando a grade está
       cheia, e ele ficaria de pé na mira do jogador à espera */
    const vez = ve && falta < 0.7 && D.pedir(e, e.peso, o.d, true);
    if (vez && falta <= 0 && o.d < e.arma.alcance) { o.mira = true; return; }
    if (t > S.trocaEm || (S.posto && (e.preso || (ve && falta > 0.4 && plano(S.posto, pe) < 0.4)))) {
      S.porta = null; S.posto = novoPosto() || emboscada(); S.trocaEm = t + (S.porta ? 1.5 : S.posto ? sorte(3, 5) : 0.7);
    }
    if (S.posto) ir(o, S.posto, ANDA);
  }
  /* o jogador está fora do alcance dele: sai da vista e espera */
  function sumir(o) {
    if (S.abrigo && coberto(S.abrigo)) { ir(o, S.abrigo, CORRE); return; }
    if (agora < S.trocaEm) return;
    S.trocaEm = agora + 0.8; S.abrigo = coberto(pe) ? null : escolher(q => -plano(q, pe), coberto);
  }

  /* ================= GRANADA ================= */
  const ACIMA = 1.9, ROLA_M = 5.5, CORPO = 0.1, CORDAS = 8;
  /* o arco livre da mão dele a `G.quica`, do mais alto ao mais raso: dentro de casa o teto está a 3,1 m */
  function arco() {
    for (const voo of [1, 0.85, 0.7, 0.57, 0.45]) {
      G.v.copy(G.quica).sub(G.de).divideScalar(voo); G.v.y += QUEDA * voo / 2; G.voo = voo;
      if (passa(-CORPO) && passa(CORPO)) return true;
    }
    return false;
  }
  /* em cordas, por baixo e por cima dela: medida só pelo meio, raspava por dentro da verga da porta.
     Cada corda começa um pouco ANTES do fim da outra: com a face da parede bem na emenda, uma
     acabava nela, a outra já nascia dentro, e a granada atravessava */
  function passa(sobe) {
    for (let k = 0; k < CORDAS; k++) {
      noArco(G.voo * Math.max(0, k - 0.05) / CORDAS, _a).y += sobe; noArco(G.voo * (k + 1) / CORDAS, _b).y += sobe;
      if (Structures.segBlocked(_a, _b)) return false;
    }
    return true;
  }
  /* direto em cima dele. Em quem sumiu, também pela porta: cai num ponto do caminho que se
     vê dos dois lados e rola até lá, sem que ele tenha de aparecer para quem espera na mira.
     De metro em metro: o nó da porta fica do lado de fora, e com degrau */
  function mirarGranada() {
    const p = G.para.set(S.parado.x, groundAt(S.parado.x, S.parado.z, V.y + 0.4), S.parado.z);
    G.de.set(pe.x, pe.y + ACIMA, pe.z); G.quica.copy(p);
    if (arco()) return true;
    if (agora - V.em < SUMIU_S) return false;
    let a = p;
    for (const i of R.rota(R.perto(p.x, p.y, p.z), R.perto(pe.x, pe.y, pe.z), _rota)) {
      const n = nos[i], k = Math.ceil(plano(a, n));
      for (let s = 1; s <= k; s++) {
        const x = a.x + (n.x - a.x) * s / k, z = a.z + (n.z - a.z) * s / k;
        if (Math.hypot(x - p.x, z - p.z) > ROLA_M || Math.abs(groundAt(x, z, p.y + 0.4) - p.y) > 0.3) return false;
        if (!Structures.segBlocked(_a.set(x, p.y + 0.25, z), _b.set(p.x, p.y + 0.25, p.z)) && arco(G.quica.set(x, p.y, z))) return true;
      }
      a = n;
    }
    return false;
  }
  const noArco = (s, out) => { out.copy(G.de).addScaledVector(G.v, s); out.y += 0.12 - QUEDA * s * s / 2; return out; };      // o meio dela, que no chão fica a 12 cm
  /* onde ele sumiu vai uma; onde estava plantado, e deve estar ainda, três antes de ir ver */
  const quantas = () => (V.em - S.parado.em > PARADO_S ? 3 : 1);
  function querGranada(t) {
    const d = plano(S.parado, pe), some = t - V.em;
    if (t < S.granadaEm || G.viva || t - S.parado.em < PARADO_S || (some > 7 && (some < SUMIU_S || S.jogou >= quantas())) || d < 5 || d > 22) return false;
    if (!mirarGranada()) { S.granadaEm = t + (S.procura ? 0.2 : 1.2); return false; }
    S.gesto = t + GESTO_S; S.granadaEm = t + FASES[S.fase - 1].granada;
    if (SFX.enemyAim) SFX.enemyAim(pe);
    return true;
  }
  /* braço para o alto, e só então solta. O aviso é da granada que saiu da mão: dado no começo
     do gesto, mandava fugir de um círculo que às vezes nunca vinha */
  function arremessar(o) {
    o.ceu = true; o.olhar = Math.atan2(G.para.x - pe.x, G.para.z - pe.z);
    if (o.t < S.gesto) return;
    S.gesto = 0;
    if (!mirarGranada()) { if (o.t - V.em > SUMIU_S) S.granadaEm = o.t + 0.2; return; }      // saiu do lugar no meio do gesto
    S.seguraAte = ++S.jogou < quantas() ? S.granadaEm + 0.1 : 0;
    G.viva = true; G.t = 0; G.fim = Math.max(FUGA_S, G.voo + 1.4);
    if (SFX.throwNade) SFX.throwNade(G.de);
    if (plano(G.para, player.pos) < RAIO + 5 && Math.abs(G.para.y - player.pos.y) < 2.4) dizer({ titulo: '⚠ GRANADA', sub: 'saia do círculo', prio: 'perigo', ms: 1800, vale: () => G.viva });      // ele cai, e ela estoura do mesmo jeito; quem está longe, ou noutro andar, não tem de que fugir
  }
  function granada(dt) {
    if (!G.viva) return;
    const antes = G.t; G.t += dt;
    if (G.t < G.voo) noArco(G.t, G.p); else { G.p.lerpVectors(G.para, G.quica, Math.max(0, 1 - (G.t - G.voo) / 0.9) ** 2); G.p.y += 0.12; }
    if (antes < G.voo && G.t >= G.voo && SFX.bounce) SFX.bounce(G.p);
    cena.granada(G.p, G.para, RAIO, G.t / G.fim, G.t < G.voo || G.p.distanceToSquared(G.para) > 0.02 ? G.t * 9 : 0);
    if (G.t < G.fim) return;
    G.viva = false; explodir(G.p);
    const d = player.pos.distanceTo(G.p);
    if (d >= RAIO || player.dead || state.flying) return;    // voando, player.pos é o chão debaixo do helicóptero
    _a.copy(G.p); _a.y += 0.25;
    if (![0.9, 1.55].some(h => !Structures.segBlocked(_a, _b.set(player.pos.x, player.pos.y + h, player.pos.z)))) return;      // a parede segura
    playerDamage(Math.round(DANO * (1 - 0.8 * d / RAIO)), G.p, { type: 'explosion' });
    if (player.dead) S.matou = LICAO.granada;
  }

  /* ================= ATRÁS DE QUEM SUMIU =================
     Calado numa quina da casa, o jogador ficava em paz o resto da partida: ele o esperava para
     sempre no lugar dele (em 37 de 49 esconderijos, 90 s sem uma granada nem um passo). Sai
     pelos cantos, do mais perto de onde o viu ou ouviu por último para os outros, e cada um que
     ele enxerga está olhado. Onde o jogador ESTÁ, só vendo ou ouvindo: aí para e briga dali */
  const muros = morro.portoes.map(p => p.z), cantos = nos.map((_, i) => i).filter(i => { const q = nos[i]; return q.x > C.x0 - 5 && q.x < C.x1 && q.z > Math.min(...muros) && q.z < Math.max(...muros) && q.y > C.y0 - 1.3 && q.y < C.laje + 1; });
  const olhou = new Uint8Array(nos.length);
  function procurar(o) {
    const { t } = o;
    if (t - Math.max(V.em, S.voltouEm) < (S.contato ? PROCURA_S : ESPERA_S)) {
      if (S.procura) { brigar(maisPerto()); if (o.ve) S.trocaEm = t + 1.5; }      // deu com ele: atira dali mesmo, antes de procurar onde ficar
      return false;
    }
    o.estado = 'ALERTA';
    if (G.viva || (S.jogou && t < S.seguraAte)) { o.olhar = Math.atan2(V.x - pe.x, V.z - pe.z); return true; }      // não entra no próprio círculo, nem na mira de quem estava plantado
    if (!S.procura) {
      S.procura = true; S.canto = -1; S.espiaEm = 0; olhou.fill(0);
      dizer({ titulo: '“CADÊ VOCÊ?”', sub: 'o dono do morro saiu à sua procura' });
    }
    if (t > S.olhaEm) {
      S.olhaEm = t + 0.25; _a.set(pe.x, pe.y + 1.7, pe.z);
      for (const i of cantos) { const q = nos[i]; if (!olhou[i] && plano(q, pe) < ESPIA_M && !Structures.segBlocked(_a, _b.set(q.x, q.y + 1.2, q.z))) olhou[i] = 1; }
    }
    if (S.canto >= 0 && (olhou[S.canto] || empacou(S.canto))) { olhou[S.canto] = 1; S.canto = -1; S.espiaEm = t + 0.9; S.base = e.yaw; }
    if (t < S.espiaEm) { o.olhar = S.base + Math.sin((S.espiaEm - t) * 7) * 0.9; return true; }      // na porta de cada cômodo, olha para os dois lados
    if (S.canto < 0) {
      const { dist } = R.campo(R.perto(pe.x, pe.y, pe.z)); let menor = Infinity;
      for (const i of cantos) { const q = nos[i], n = dist[i] + 2 * plano(q, V) + 6 * Math.abs(q.y - V.y); if (!olhou[i] && n < menor) { menor = n; S.canto = i; } }
      if (S.canto < 0) { desistir(); return true; }
      parar();
    }
    o.olhar = null;
    if (seguir(o, S.canto)) olhou[S.canto] = 1;
    o.vel = Math.min(o.vel, ANDA);
    return true;
  }
  /* olhou tudo, ou o jogador foi embora: volta para onde estava (do térreo, para a sala), e daqui a PROCURA_S recomeça */
  function desistir() { S.procura = false; S.voltouEm = agora; correr(S.lugar === 'terreo' ? 'sala' : S.lugar); }

  /* ================= DE UM LUGAR PARA OUTRO ================= */
  /* o melhor lugar aonde se chega sem passar pelo jogador: a cobertura, o ponto mais alto; se
     ele a corta, a sacada; o jardim, por último. Sem nenhum, ele fica e briga ali */
  const _rota = [], GOSTA = { sala: 0, cobertura: 14, sacada: 0, jardim: -6 };
  /* indo de `a` a `b` ele passa a menos de `raio` m do jogador? */
  function cruza(a, b, raio) {
    const p = player.pos, n = Math.max(1, Math.ceil(plano(a, b)));
    for (let s = 1; s <= n; s++) { const f = s / n; if (Math.hypot(a.x + (b.x - a.x) * f - p.x, a.z + (b.z - a.z) * f - p.z) < raio && Math.abs(a.y + (b.y - a.y) * f - p.y) < FOLGA_M) return true; }
    return false;
  }
  function paraOnde() {
    let melhor = null, nota = -Infinity;
    const rente = Math.abs(pe.y - player.pos.y) < FOLGA_M ? Math.min(FOLGA_M, plano(pe, player.pos)) : FOLGA_M;      // colado nele, serve o caminho que se afasta
    LUGAR.sacada.no = plano(nos[sacada.no], player.pos) > plano(nos[pontaSul], player.pos) ? sacada.no : pontaSul;
    for (const k in GOSTA) {
      if (k === S.lugar) continue;
      const para = LUGAR[k].no, de = entrada(para); let compr = 0, nele = plano(nos[para], player.pos) < 7 && Math.abs(nos[para].y - player.pos.y) < 2, ant = pe;
      for (const i of R.rota(de, para, _rota)) { const q = nos[i]; nele = nele || cruza(ant, q, rente); compr += plano(ant, q); ant = q; }
      if (nele) continue;
      const n = GOSTA[k] - compr * 0.4 + sorte(4);
      if (n > nota) { nota = n; melhor = k; }
    }
    return melhor;
  }
  const parar = () => { S.no = -1; S.falta = Infinity; S.avancou = agora; e.preso = false; };
  const rumar = k => { S.indo = k; parar(); };
  const correr = k => { rumar(k); S.desde = agora; return !!k; };
  /* há EMPACA_S sem chegar mais perto do nó `para`? */
  function empacou(para) {
    const falta = S.no < 0 ? Infinity : R.campo(para).dist[S.no] + plano(nos[S.no], pe);
    if (falta < S.falta - 0.5) { S.falta = falta; S.avancou = agora; }
    return e.preso || agora - S.avancou > EMPACA_S;
  }
  function mudar(o) {
    o.estado = 'PERSEGUIR'; o.olhar = null;
    if (empacou(LUGAR[S.indo].no) || agora - S.desde > CORRIDA_S) { desviar(); if (!S.indo) return; }
    if (o.ve && o.d < 5 && (e.avisoAte || e.burstLeft || o.t >= e.nextBurst) && D.pedir(e, e.peso, o.d, true)) { o.mira = true; o.olhar = o.rumo; }      // colado nele, atira correndo
    /* pisou no lugar novo, já briga dali: não atravessa a laje inteira de costas para o jogador */
    if (seguir(o, LUGAR[S.indo].no) || LUGAR[S.indo].pontos.some(q => plano(q, pe) < 0.9 && Math.abs(q.y - pe.y) < 0.4)) ficar(S.indo);
  }
  function brigar(k) {
    S.lugar = k; S.indo = S.posto = S.abrigo = S.porta = null; S.procura = false; S.trocaEm = 0;
    e.nextBurst = Math.max(e.nextBurst, agora + 0.4);
  }
  const ficar = k => { brigar(k); S.desde = agora; };
  /* de que lugar é o chão em que ele está */
  function maisPerto() {
    let aqui = S.lugar, d = Infinity;
    for (const k in LUGAR) for (const q of LUGAR[k].pontos) { const n = plano(q, pe) + 4 * Math.abs(q.y - pe.y); if (n < d) { d = n; aqui = k; } }
    return aqui;
  }
  /* NÃO PASSA: o jogador tomou a escada, ou o derrubou dela, ou está de pé na passagem. Dali
     mesmo ele escolhe de novo um lugar sem cruzar com o jogador; sem nenhum, ou se já corre há
     tempo demais, briga onde está. Ficava empurrando a parede da escada, sem atirar e com a
     vida presa no limiar */
  function desviar() {
    const para = agora - S.desde < CORRIDA_S ? paraOnde() : null, antes = S.indo;
    rumar(para);
    if (para && para !== antes) dizer({ titulo: 'ELE DEU A VOLTA', sub: `o dono do morro ${ONDE[para]}` });
    if (!para) ficar(maisPerto());
  }
  /* por qual nó ele entra no caminho: o de menos chão até lá entre os que o CORPO alcança em
     reta. `R.entrar` não conhece parede, e ele ia ao canto da sala atrás do qual está a escada;
     e um raio passa na diagonal pela porta da sacada, em que ele não passa: ficava 9 s indo e
     vindo do outro lado da parede */
  function entrada(para) {
    const { dist } = R.campo(para); let m = -1, melhor = Infinity;
    for (let i = 0; i < nos.length; i++) {
      const q = nos[i], n = plano(q, pe) * 1.2 + dist[i];
      if (n >= melhor || Math.abs(q.y - pe.y) > 0.8 || !Enemies.reto(pe, q)) continue;
      melhor = n; m = i;
    }
    if (m < 0) { m = R.entrar(pe.x, pe.y, pe.z, para); S.modo = R.modoDaqui; } else S.modo = RUA;
    return m;
  }
  /* corta a quina sem passar por cima do jogador, e só na curva aberta: embalado a 5,6 m/s ele
     passa 1,7 m do ponto antes de virar, e a curva fechada se faz no nó, que tem freio */
  function daParaCortar(p, q) {
    const v = e.passo, vel = Math.hypot(v.vx, v.vz);
    return (vel < 2 || v.vx * (q.x - p.x) + v.vz * (q.z - p.z) > 0.8 * vel * plano(p, q)) && Enemies.reto(p, q) && !cruza(p, q, FOLGA_M);
  }
  /* pelo grafo do morro, como a guarnição: true quando chegou */
  function seguir(o, para) {
    if (S.rumo !== para || S.no < 0) { S.rumo = para; S.no = entrada(para); }
    if (o.t > S.cortaEm) { S.cortaEm = o.t + 0.3; R.cortar(S, pe, para); }
    let depois = R.campo(para).prox[S.no];
    const livre = () => S.modo === RUA && depois !== S.no && R.modo(S.no, depois) === RUA;
    for (let k = 0; k < 2; k++) {
      const a = nos[S.no];
      if (plano(a, pe) > (livre() ? 0.7 : 0.35) || Math.abs(a.y - pe.y) > 1.2) break;
      if (S.no === para) { S.no = -1; return true; }
      S.modo = R.modo(S.no, depois); S.no = depois; depois = R.campo(para).prox[S.no];
    }
    /* freia na quina: a 5,6 m/s ele passava 1,7 m do ponto antes de virar, para cima do jogador */
    const a = nos[S.no], b = nos[depois], d = plano(a, pe), quina = depois !== S.no && (a.x - pe.x) * (b.x - a.x) + (a.z - pe.z) * (b.z - a.z) < 0.6 * d * plano(a, b);
    o.alvo = a; o.vel = S.modo === ESCADA ? SOBE : quina ? Math.min(CORRE, 2.4 + d * 1.5) : CORRE;
    o.chega = 0.1; o.segue = livre() && !quina; o.trilho = S.modo === ESCADA; o.queda = S.modo === RUA ? 0 : 1;
    return false;
  }

  /* ================= O QUE ACONTECE COM ELE ================= */
  function fase(n, sub) {
    S.fase = n; S.desde = agora; S.presaAte = agora + CORRIDA_S; Object.assign(e.arma, FASES[n - 1].arma);
    const vem = reforco(2, pe), dizVem = vem && !S.chamou; if (dizVem) S.chamou = true;      // vêm a cada fase; repetido nas três falas, tapava a novidade de cada uma
    dizer({ titulo: FALA[n], sub: [sub, dizVem && (vem > 1 ? 'vêm dois seguranças' : 'vem um segurança')].filter(Boolean).join(' · ') });
  }
  /* quem entra pela garagem não o vê: a barra cheia ficava até 25 s na tela sem dizer onde ele está */
  const ondeEsta = () => { const d = pe.y - player.pos.y; return !naCasa(0) && !naSacada() ? 'ele está no alto da mansão' : d > 1.6 ? 'ele está no andar de cima' : d < -1.6 ? 'ele está no andar de baixo' : 'DONO DO MORRO'; };
  function acordar() {
    if (S.fase || !e.alive) return;
    fase(1, ondeEsta() + ' · quebre o colete');
    S.posto = null; S.trocaEm = 0; S.granadaEm = agora + 7; S.parado.em = agora; e.nextBurst = agora + 0.6;
    V.x = S.parado.x = player.pos.x; V.y = player.pos.y; V.z = S.parado.z = player.pos.z; V.em = agora;
    if (SFX.roar) SFX.roar(pe);
  }
  const calar = s => { e.avisoAte = 0; e.burstLeft = 0; S.gesto = 0; S.zonzo = agora + s; e.nextBurst = Math.max(e.nextBurst, S.zonzo + 0.3); D.soltar(e); };
  function ferido() {
    acordar();
    if (e.colete <= 0 && (e.corpo.classe & CLASSE.BLINDAGEM)) {
      e.corpo.classe &= ~CLASSE.BLINDAGEM;
      cena.cacos(pe, e.yaw); calar(1);
      _c.set(pe.x, pe.y + 1.25, pe.z);
      if (FX) FX.burst(_c, _b.set(Math.sin(e.yaw), 0.4, Math.cos(e.yaw)), 'spark');
      if (SFX.impacto) SFX.impacto(_c, 'metal');
      /* a luta gasta uns quatro pentes, e ninguém pode perdê-la por ter ficado sem bala. Ao
         lado dele: na frente, a caixa e o facho dela tapavam o chefe zonzo */
      if (Pickups) Pickups.spawn(livre(1.3, pe.x + pe.z - player.pos.z, pe.z + player.pos.x - pe.x), 'ammo', 1);
      dizer({ titulo: 'COLETE JÁ ERA', sub: 'agora é na carne · caiu munição no chão', ms: 2400 });
    }
    /* O FUZIL TIRA UMA FASE EM 2 S, e quem tem a mão firme o matava em 9, de pé na porta.
       Enquanto ele corre para o lugar novo a vida não passa do limiar seguinte: cada
       fase tem de ser jogada. Nunca por mais tempo do que uma corrida leva */
    if (S.indo && agora < S.presaAte) e.health = Math.max(e.health, S.fase < 3 ? VIDA * FASES[S.fase].ate + 1 : ULTIMO);
    if (e.health <= 0) return;
    const n = e.health <= VIDA * FASES[2].ate ? 3 : e.health <= VIDA * FASES[1].ate ? 2 : 1;
    if (n <= S.fase) return;
    calar(0.8);
    /* muda uma vez só, e a última fase é onde ele está; quem o atropela o faz correr de novo */
    if (!S.mudou || agora - S.desde < ATROPELO_S) S.mudou = correr(paraOnde());
    fase(n, S.indo ? `ele ${ONDE[S.indo]}` : 'ele não corre mais');
  }
  /* onde pôr no chão uma coisa dele: a mais de `folga` m do corpo, do lado de (x, z), aonde se chega andando */
  const livre = (folga, x, z) => lugaresDeEntrega({ fonte: pe, para: { x, z }, mundo: { groundAt, collide: Structures.collide }, evita: (a, b) => Math.hypot(a - pe.x, b - pe.z) < folga })[0] || pe;
  function morreu() {
    MFlags.chefe = true; S.indo = null;
    if (SFX.victory) SFX.victory();
    setTimeScale(0.3); S.lento = 0.3;
    const f = livre(1.1, player.pos.x, player.pos.z);      // o fuzil cai do lado de quem o matou, e o resto em volta, sem nada em cima do corpo
    if (Trofeu) Trofeu.largar(f);
    if (Pickups) Pickups.entregar({ fonte: 'favela', x: pe.x, y: pe.y, z: pe.z, evita: (x, z) => Math.hypot(x - pe.x, z - pe.z) < 1.1 || Math.hypot(x - f.x, z - f.z) < 1, pts: PONTOS, garantido: true,
      itens: [['colete3', 2], ['ammo', 2], ['med', 2]], titulo: 'O CHEFE CAIU', sub: 'pegue o que era dele', cor: OURO });
  }

  /* ================= CADA QUADRO ================= */
  const apontar = () => {
    /* a mesma conta de `enemyFire`: do peito dele ao do jogador, com o atraso da mira */
    _a.set(pe.x, pe.y + BOCA, pe.z); _b.set(player.pos.x, player.pos.y + 1.2 - 0.4 * (player.crouchT || 0), player.pos.z);
    if (Structures.segBlocked(_a, _b)) _b.y = player.pos.y + 1.6 - 0.55 * (player.crouchT || 0);
    _b.sub(_a); _b.x += e.mira.x - player.pos.x; _b.z += e.mira.z - player.pos.z; _b.normalize();
    const ate = Math.min(60, Structures.rayHit(_a, _b, 60));
    _b.multiplyScalar(ate).add(_a);
    e.group.updateMatrixWorld();
    _c.set(player.pos.x, player.pos.y + 1.62 - 0.58 * (player.crouchT || 0), player.pos.z);
    cena.reta(_a.set(0, 0.075, 0.8).applyMatrix4(e.corpo.ossos[13]).applyMatrix4(e.group.matrixWorld), _b, _c, 1 - (e.avisoAte - agora) / e.arma.aviso);
  };
  function vigiar(t) {
    if (!S.avisou && naCasa(AVISO_M)) { S.avisou = true; if (!S.fase) dizer({ titulo: 'MANSÃO DO CHEFE', sub: 'o dono do morro espera no andar de cima, de colete' }); }
    if (!S.chegou && naCasa(REDOR_M)) { S.chegou = true; if (Trofeu) Trofeu.preparar(); }
    if (!S.fase && !player.dead && !state.flying && (naCasa(0) || naSacada() || restam() <= 1)) acordar();
    if (!S.visto && e.corpo.visto && plano(player.pos, pe) < 90) {
      _a.set(player.pos.x, player.pos.y + 1.6, player.pos.z);
      S.visto = !Structures.segBlocked(_a, _b.set(pe.x, pe.y + 1.5, pe.z));
    }
    if (aoAlcance()) S.foraEm = t;
    else if (S.fase && t - S.foraEm > SARA_S) { S.contato = false; e.health = Math.max(e.health, Math.min(VIDA * FASES[S.fase - 1].ate, e.health + SARA * 0.2)); }
  }
  function update(dt, t) {
    cena.limpar();
    if (Trofeu) Trofeu.vestir(ativo());                   // na partida online o fuzil volta a ser o de sempre
    if (ativo()) {
      agora = t;
      if (!player.dead) S.matou = null; else if (S.matou === null) S.matou = e.alive && e.flashT > 0 ? LICAO.rajada : '';      // o tiro que o derrubou saiu neste quadro
      if (Trofeu) Trofeu.update(dt, player, state.flying);
      if (S.lento > 0 && (S.lento -= dt) <= 0 && !player.dead) setTimeScale(1);
      granada(dt);
      if (e.alive) {
        if (t >= olhaEm || olhaEm - t > 1) { olhaEm = t + 0.2; vigiar(t); }
        if (e.avisoAte) apontar();
        if (noHeadset() && S.fase && t - S.foraEm < SARA_S) cena.vida(_a.set(pe.x, pe.y + 2.3, pe.z), player.pos, (e.health + Math.max(0, e.colete)) / (VIDA + COLETE));      // de headset não há a barra da página
        if (S.chegou || S.fase) { let c = 8; for (const k in LUGAR) if (!LUGAR[k].pronto) c = medir(LUGAR[k], c); }
      }
    }
    cena.fechar(dt);
  }
  /* JOGAR DE NOVO: vida, corpo e posição já voltaram (game.js, js/enemies.js) */
  function recomecar() {
    S = novo(); agora = olhaEm = 0; V.em = -99; G.viva = false; MFlags.chefe = false;
    Object.assign(e.arma, FASES[0].arma); cena.recomecar(); if (Trofeu) Trofeu.recomecar();
  }

  if (barra) barra.registrar({ id: 'favela', nome: 'DONO DO MORRO', vida: () => e.health + Math.max(0, e.colete), max: () => VIDA + COLETE, pos: () => pe, ativo: () => ativo() && e.alive && S.fase > 0 && agora - S.foraEm < SARA_S });
  /* na lista dos chefes ele é o losango do minimapa, e só depois de visto. O alvo é o da
     lista de inimigos: aqui não tem corpo nem leva dano, para o mesmo tiro não valer dois */
  const nada = [];
  Bosses.push({ name: 'DONO DO MORRO', group: e.group, semCorpo: true, pos: () => pe, hitSpheres: () => nada, damage: () => false, get alive() { return ativo() && e.alive && S.visto; } });

  return { e, malhas: cena.malhas, update, recomecar, acordar, vivo: () => e.alive, acordado: () => S.fase > 0 && e.alive, get fase() { return S.fase; }, get lugar() { return S.lugar; }, get estado() { return S; }, get licao() { return S.matou || ''; }, granada: G, trofeu: Trofeu, LUGAR, medir };
}

/* ---------------- o que a luta põe na tela ----------------
   A reta da mira, a granada com o anel dela e os cacos do colete. Duas malhas instanciadas,
   invisíveis fora de uso: a que acende (cor acima do branco, que o brilho do pós espalha;
   nenhuma luz) e a que pega a luz do dia. */
const GOMOS = 30, PONTEIRO = 18, CACOS = 22, CORTES = [-99, -10, -4.5, -2, -0.8, 0.8, 2, 4.5, 10, 99];      // m, ao longo da reta, a partir de onde ela passa mais perto do olho
function criarCena({ scene, csmMat, sorte }) {
  const criar = (nome, geo, mat, n) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    m.name = nome; m.frustumCulled = false; m.visible = false; m.count = 0; scene.add(m);
    return m;
  };
  const [luz, solido] = noSeed(() => {
    const lataria = new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.7 }); csmMat(lataria);
    const s = criar('chefe:solido', new THREE.IcosahedronGeometry(1, 0), lataria, CACOS + 1); s.castShadow = true;
    return [criar('chefe:luz', new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), GOMOS + PONTEIRO + 1 + CORTES.length + 2), s];
  });
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _y = new THREE.Vector3(0, 1, 0), _e = new THREE.Euler(), _d = new THREE.Vector3();
  const caco = Array.from({ length: CACOS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), g: new THREE.Vector3(), w: 0, vida: 0, ouro: true, tam: 0, chao: 0 }));
  let vivos = 0;
  function por(m, r, g, b) { const i = m.count++; m.setMatrixAt(i, _m.compose(_p, _q, _s)); m.instanceColor.setXYZ(i, r, g, b); }
  function limpar() { luz.count = solido.count = 0; }
  /* k: 0 quando ele ergue a arma, 1 quando atira. Engrossa, e pisca no fim. Em trechos que
     afinam perto do `olho`: inteira, a que vem para o jogador era uma faixa de 70 px na tela.
     O ponto em que ela bate é a primeira peça */
  function reta(a, b, olho, k) {
    const f = k > 0.7 && Math.sin(k * 90) < 0 ? 0.35 : 1, L = _d.copy(b).sub(a).length(); if (L < 0.1) return;
    _p.copy(b); _q.identity(); _s.setScalar(0.05 + 0.05 * k); por(luz, 9 * f, 0.6 * f, 0.3 * f);
    _q.setFromUnitVectors(_z, _d.divideScalar(L));
    const ao = _p.copy(olho).sub(a).dot(_d), fora = Math.sqrt(Math.max(0, _p.lengthSq() - ao * ao)), g = 0.012 + 0.016 * k;
    for (let i = 0; i < CORTES.length - 1; i++) {
      const de = Math.max(0, ao + CORTES[i]), ate = Math.min(L, ao + CORTES[i + 1]); if (ate - de < 0.01) continue;
      const w = g * Math.min(1, Math.max(0.15, Math.hypot(fora, (de + ate) / 2 - ao) / 6));
      _p.copy(a).addScaledVector(_d, (de + ate) / 2); _s.set(w, w, ate - de); por(luz, (3 + 9 * k) * f, 0.25 * f, 0.12 * f);
    }
  }
  /* a barra de vida no mundo, de frente para `olho`: o fundo e, colado à esquerda, o que resta */
  function vida(p, olho, k) {
    const a = Math.atan2(olho.x - p.x, olho.z - p.z); _q.setFromAxisAngle(_y, a);
    _p.copy(p); _s.set(0.94, 0.11, 0.02); por(luz, 0.012, 0.012, 0.015);
    _d.set(Math.cos(a), 0, -Math.sin(a)); _p.addScaledVector(_d, (k - 1) * 0.45); _p.x += Math.sin(a) * 0.012; _p.z += Math.cos(a) * 0.012; _s.set(0.9 * k, 0.07, 0.02); por(luz, 1.5, 0.36, 0.06);
  }
  /* anel no raio do estouro, e por dentro o que fecha com o tempo que falta */
  function granada(p, para, raio, k, giro) {
    const pisca = Math.sin(k * k * 60) > 0 ? 1 : 0.35;
    _p.copy(p); _q.setFromEuler(_e.set(giro, giro * 0.6, 0)); _s.set(0.095, 0.125, 0.095); por(solido, 0.06, 0.07, 0.05);
    _s.set(0.2, 0.045, 0.2); por(luz, 10 * pisca, 1.2 * pisca, 0.3 * pisca);
    for (const [n, r, cor] of [[GOMOS, raio, 1], [PONTEIRO, raio * (1 - k), 0.55]]) for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2; _p.set(para.x + Math.sin(a) * r, para.y + 0.05, para.z + Math.cos(a) * r);
      _q.setFromAxisAngle(_y, a); _s.set(Math.PI * 2 * r / n * 0.62, 0.03, 0.09); por(luz, (4 + 6 * k) * cor, (1.5 - k) * cor, 0.12 * cor);
    }
  }
  /* o colete se parte: placas de ouro e tiras pretas, para a frente e para os lados */
  function cacos(pe, yaw) {
    vivos = CACOS;
    caco.forEach((c, i) => {
      const a = yaw + (i % 5 === 4 ? Math.PI : 0) + sorte(-1.1, 1.1);
      c.p.set(pe.x + Math.sin(a) * 0.28, pe.y + sorte(0.95, 1.45), pe.z + Math.cos(a) * 0.28); c.v.set(Math.sin(a) * sorte(1.2, 3.6), sorte(1.2, 3.8), Math.cos(a) * sorte(1.2, 3.6));
      c.g.set(sorte(-1, 1), sorte(-1, 1), sorte(-1, 1)).normalize(); c.w = sorte(5, 14); c.vida = sorte(5, 7); c.ouro = i % 3 !== 2; c.tam = sorte(0.035, 0.085); c.chao = pe.y + 0.015; c.a = 0;
    });
  }
  function fechar(dt) {
    if (vivos) {
      vivos = 0;
      for (const c of caco) {
        if ((c.vida -= dt) <= 0) continue;
        vivos++; c.v.y -= 14 * dt; c.p.addScaledVector(c.v, dt); c.a += c.w * dt;
        if (c.p.y < c.chao) { c.p.y = c.chao; c.v.y *= -0.32; c.v.x *= 0.5; c.v.z *= 0.5; c.w *= 0.45; }
        _p.copy(c.p); _q.setFromAxisAngle(c.g, c.a); const t = c.tam * Math.min(1, c.vida * 2); _s.set(t, t * 0.28, t * 0.8);
        if (c.ouro) por(solido, 0.87, 0.5, 0.06); else por(solido, 0.03, 0.03, 0.035);
      }
    }
    for (const m of [luz, solido]) { m.visible = m.count > 0; if (m.visible) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
  }
  return { malhas: [luz, solido], limpar, reta, vida, granada, cacos, fechar, recomecar() { vivos = 0; limpar(); luz.visible = solido.visible = false; } };
}
