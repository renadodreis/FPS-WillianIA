//# allFunctionsCalledOnLoad
/* ================================================================
   A GUARNIÇÃO DO MORRO

   O dono pediu "mais de 30 inimigos armados posicionados em lajes, becos e vielas...
   hostis contra qualquer pessoa ou carro que se aproxime da área", e no dia anterior
   reclamara de inimigo "em enxames, já está ficando chato". Cabem os dois pedidos
   quando o número está no LUGAR e não em cima do jogador: todos têm posto, quatro no
   máximo saem atrás dele, quem tem laje fica na laje, quem está na rua fecha as bocas
   dos becos, e ninguém passa da divisa do morro. Quantos atiram ao mesmo tempo segue
   sendo de js/mente.js.

   O ALARME costura tudo. O olheiro vê o jogador, ouve um tiro ou um carro chegando,
   para, aponta para o céu e, 1,3 s depois, solta um rojão (js/rojao.js). Só então quem
   está perto do lugar toma posição. São quatro os que olham para fora, os três do alto e
   o porteiro do largo, e cada um tem de onde ser morto longe do ouvido dos outros
   (test/guarnicao.test.js). Calados os quatro, entra-se em silêncio: só reage quem está
   ao lado, até chegar perto dos portões da mansão, que têm os olheiros deles.

   Quem morre não volta até o fim da partida. Mortos todos, e o chefe (js/chefe.js), o
   morro é do jogador.

   Aqui se decide; quem percebe, atira e anda é js/enemies.js, e por onde ir é
   js/rota.js, no grafo que o morro publica (js/favela.js). Sorteio próprio.
   ================================================================ */
import { criarRotas, RUA, ESCADA } from './rota.js';
import { sorteador, diretorDe } from './mente.js';

const TAU = Math.PI * 2;
const DORME_M = 220;                          // daí para fora ninguém pensa nem se mexe
const CARRO_M = 45, BAIXO_M = 40;             // carro (ou helicóptero baixo) a esta distância da divisa já é alarme
const VIZINHANCA_M = 60;                      // até onde o alarme tira gente do sossego
const OUVE_M = 75;
const CACADORES = 4, ULTIMOS = 3;             // quantos saem atrás dele; e quando sobram poucos, vêm todos
const GESTO_S = 1.3, SOSSEGA_S = 40, FORA_S = 14, ACORDA_S = 12, PERGUNTA_S = 4;
const ALCANCE = { laje: 58, vigia: 62, portao: 44, ronda: 38 };
const NOME = { laje: 'Contenção', vigia: 'Fogueteiro', portao: 'Segurança', ronda: 'Soldado' };
/* cor de roupa por papel, escura contra a parede clara; o olheiro é o de âmbar, para se saber de longe quem solta o foguete */
const PANO = { laje: [0x3c4654, 0x4d4038], ronda: [0x6b3a34, 0x39465a, 0x4f5a42, 0x453f4c], olheiro: [0xd18a2c] };
const OLHA_M = 80, OLHA_PORTAO_M = 30;        // até onde cada olheiro responde pelo que acontece
const RAIO_DO_POSTO = { laje: 6, vigia: 4, portao: 3.5, ronda: 2.2 };
const DEGRAU = 0.35, BEIRA = 1;               // m: o que se sobe andando, e o quanto ninguém desce de uma vez
const FALTAM = [20, 10, 5, 3, 1];
const AVANCO_M = 14;                          // o que se sobe, por rua, antes de acabar o respiro
const CORRE = 6.5, CORRIDA_S = 2;             // m/s, e há quanto tempo sem parar: já não é ir de uma cobertura à outra
/* QUEM ATACA O MORRO DE HELICÓPTERO LEVA TIRO, na lataria e nunca no piloto. Quem só passa
   voando segue fora de alvo (decisão do dono, js/aihelpers.js): isto vale para quem atirou
   no morro, ou parou em cima de alguém. De lá morriam 14 em 33 s sem um tiro de volta.
   `false` desliga tudo isto */
export const CONTRA_HELI = true;
const PAIRA_M = 25, PAIRA_S = 6, CALADO_S = 8;      // tão perto por tanto tempo já é ataque; longe ou calado por tanto, deixam ir
const NO_AR_M = 110, DAO_A_CARA = 6;          // até onde atiram para cima, e quantos se mostram para isso: a vez é de dois (js/mente.js)
const ABRIGO_M = 50, SOME = 4.8;              // até onde se corre, pelo caminho de js/rota.js, para sair da vista dele, e a que velocidade

export function criarGuarnicao({ morro, Enemies, player, state, Car, Structures, groundAt, lastShotInfo, dentro, rojao, chefe = null,
  voo = () => 0, heli = null, contraHeli = CONTRA_HELI, avisar = () => {}, placar = () => {}, addScore = () => {}, ativo = () => true, semente = 1 }) {
  const R = criarRotas(morro.caminhos, undefined, Enemies.reto), nos = R.nos, sorte = sorteador(semente ^ 0x6A110), D = diretorDe(player);
  const A = { ligado: false, x: 0, y: 0, z: 0, no: -1, novo: false, vistoEm: -99, suspeita: 0, quem: null, gestoAte: 0, foguetes: 0 };
  const tropa = [], _p = { x: 0, y: 0, z: 0 }, _a = { x: 0, y: 0, z: 0 }, _b = { x: 0, y: 0, z: 0 };
  let avancou = false, faltava = -1, corrida = 0, poucos = false, marco = 99;
  let agora = 0, olhaEm = 0, mediuEm = -1, tiroVisto = -99, dominado = false, escrito = '';
  let noAr = false, atacouEm = -99, avisouEm = -99, buscouEm = -1;
  const plano = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const olheiro = e => e.alive && e.guarda.avisa > 0;

  /* ================= QUEM É QUEM ================= */
  const mente = { decidir, ferido, ouviu, morreu };
  const memoria = () => ({ no: -1, antes: -1, rumo: -1, modo: RUA, espia: null, lugar: -1, abrigo: -1, boca: -1, alvo: -1, caca: false, escolta: false, i: 0,
    ate: 0, base: 0, cortaEm: 0, trocaEm: 0, recua: 0, avisado: 0, gritou: -99, pensou: -99, rajada: false, longe: 0, paira: 0, atira: false, vai: -1, cego: 0 });
  const noAltoDoMorro = p => Math.hypot(p.x - morro.chefe.x, p.z - morro.chefe.z);
  const doHall = morro.guardas.filter(p => p.tipo === 'ronda').sort((a, b) => noAltoDoMorro(a) - noAltoDoMorro(b))[0];
  for (const p of morro.guardas) {
    const pesado = p.tipo === 'portao' || p === doHall, papel = pesado ? 'portao' : p.tipo;
    /* o do hall está debaixo da laje da mansão: dali não sai foguete */
    const avisa = papel === 'vigia' ? OLHA_M : p.tipo === 'portao' ? (noAltoDoMorro(p) > 50 ? OLHA_M : OLHA_PORTAO_M) : 0;
    const pano = avisa === OLHA_M ? PANO.olheiro : PANO[papel];                      // sem cor daqui, a do robô
    const e = Enemies.criar({ x: p.x, y: p.y, z: p.z, tipo: pesado ? 'pesado' : 'soldado', nome: NOME[p.tipo], tinta: pano && pano[tropa.length % pano.length], dorme: DORME_M, ve: papel === 'vigia' ? 1.35 : 1, volta: false, arma: { alcance: ALCANCE[papel] }, mente });
    e.guarda = Object.assign({ papel, avisa, casa: p.no, x: p.x, y: p.y, z: p.z, espias: null, dupla: null, lider: false, volta: null }, memoria());
    tropa.push(e);
  }
  /* RONDA AOS PARES: os que moram mais perto um do outro, pela rua, andam juntos; os
     que sobram guardam a esquina deles */
  {
    const rua = tropa.filter(e => e.guarda.papel === 'ronda'), pares = [];
    for (let i = 0; i < rua.length; i++) for (let k = i + 1; k < rua.length; k++) pares.push([R.campo(rua[i].guarda.casa).dist[rua[k].guarda.casa], rua[i], rua[k]]);
    pares.sort((a, b) => a[0] - b[0]);
    let faltam = Math.round(rua.length / 3);
    for (const [d, a, b] of pares) {
      if (!faltam || d > 34 || a.guarda.dupla || b.guarda.dupla) continue;
      a.guarda.dupla = b; b.guarda.dupla = a; a.guarda.lider = true; a.guarda.volta = circuito(a.guarda.casa); faltam--;
    }
  }
  /* três lugares longe um do outro, a menos de 34 m de rua do posto, sem passar em laje */
  function circuito(casa) {
    const { dist } = R.campo(casa), bons = [], r = [];
    for (let i = 0; i < nos.length; i++) {
      if (!(dist[i] > 8 && dist[i] < 34)) continue;
      R.rota(i, casa, r);
      let rua = true;
      for (let j = 0; j + 1 < r.length && rua; j++) for (let k = 0; k < R.grau(r[j]); k++) if (R.vizinho(r[j], k) === r[j + 1] && R.porLaje(r[j], k)) rua = false;
      if (rua) bons.push(i);
    }
    const volta = [casa];
    while (volta.length < 4 && bons.length) {
      let m = 0, md = -1;
      bons.forEach((i, k) => { const d = Math.min(...volta.map(v => plano(nos[v], nos[i]))); if (d > md) { md = d; m = k; } });
      if (md < 5) break;
      volta.push(bons.splice(m, 1)[0]);
    }
    return volta;
  }

  /* DE ONDE SE OLHA: a beira do que ele tem em volta, medida no mundo de verdade em 12
     rumos, com o corpo dele. Custa ~1 ms: uma por quadro, no primeiro pensamento */
  function medir(e) {
    if (mediuEm === agora) return false;
    mediuEm = agora;
    const G = e.guarda; G.espias = [];
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU, dx = Math.sin(a), dz = Math.cos(a); let r = 0, y = G.y;
      for (let k = 0.3; k <= RAIO_DO_POSTO[G.papel]; k += 0.3) {
        const x = _p.x = G.x + dx * k, z = _p.z = G.z + dz * k, g = groundAt(x, z, y + 0.1);
        if (Math.abs(g - y) > DEGRAU) break;
        _p.y = g; Structures.collide(_p, 0.42, 1.7);
        if (Math.hypot(_p.x - x, _p.z - z) > 0.02) break;
        r = k; y = g;
      }
      if (r >= 0.6) G.espias.push({ x: G.x + dx * r, y, z: G.z + dz * r, a, r });
    }
    return true;
  }

  /* ================= ANDAR ================= */
  /* pelo grafo até o nó `para`; true quando chegou */
  function seguir(e, o, para, vel) {
    const G = e.guarda, p = e.group.position;
    if (G.no < 0 || e.preso) { G.no = R.entrar(p.x, p.y, p.z, para); G.antes = R.outraPonta(G.no); G.modo = R.modoDaqui; G.porta = R.porta && { ...R.porta }; }
    else if (G.rumo !== para) { const b = G.no; G.no = R.sair(p, G.antes, b, para); if (G.no !== b) G.antes = b; }
    G.rumo = para;
    if (G.porta && plano(G.porta, p) > 0.35) { o.alvo = G.porta; o.vel = vel; o.chega = 0.1; o.espaco = 0.4; return false; }
    G.porta = null;
    if (o.t > G.cortaEm) { G.cortaEm = o.t + 0.5; R.cortar(G, p, para); }
    let depois = R.campo(para).prox[G.no];
    for (let k = 0; k < 2; k++) {
      const a = nos[G.no];
      if (plano(a, p) > (livre(G, depois) ? 0.7 : 0.35) || Math.abs(a.y - p.y) > 1.2) break;
      if (G.no === para) return true;
      G.modo = R.modo(G.no, depois); G.antes = G.no; G.no = depois; depois = R.campo(para).prox[G.no];
    }
    o.alvo = nos[G.no]; o.vel = G.modo === ESCADA ? Math.min(vel, 2.8) : vel;
    o.chega = 0.1; o.segue = livre(G, depois); o.trilho = G.modo === ESCADA; o.espaco = 0.4;
    return false;
  }
  /* rua antes e rua depois: passa pelo nó sem parar nele */
  const livre = (G, depois) => G.modo === RUA && depois !== G.no && R.modo(G.no, depois) === RUA;
  const voltarAoPosto = e => { const G = e.guarda; e.group.position.set(G.x, G.y, G.z); Object.assign(G, memoria()); };

  /* ================= O QUE CADA UM FAZ ================= */
  function decidir(e, dt, o) {
    const G = e.guarda, p = e.group.position, { ve: sees, d, rumo, t } = o;
    if (t - G.pensou > ACORDA_S && !A.ligado) voltarAoPosto(e);       // dormiu, e ninguém estava olhando
    G.pensou = t;
    if (sees) viu(e, t);
    if (A.quem === e) { o.estado = 'ALERTA'; o.ceu = true; o.olhar = Math.atan2(A.x - p.x, A.z - p.z); return; }
    if (e.noAr && state.flying) return noCeu(e, o, t);
    /* acabou a rajada: sai da mira por um instante, ou troca de lugar */
    if (G.rajada && !e.burstLeft && !e.heavy) { if (sorte() < 0.45) recuar(e, sorte(1.2, 2.2)); else G.trocaEm = Math.min(G.trocaEm, t + 0.4); }
    G.rajada = e.burstLeft > 0;
    const papel = A.ligado && G.caca ? 'ronda' : G.papel;
    o.queda = papel === 'ronda' && G.modo === RUA ? 0 : BEIRA;       // da laje e da escada ninguém cai de lado, nem empurrado por quem briga junto dele
    const alerta = t < G.avisado || (A.ligado && (G.caca || plano(A, p) < VIZINHANCA_M)), briga = sees && d < e.arma.alcance;
    o.estado = briga ? 'ATACAR' : alerta ? (G.caca ? 'PERSEGUIR' : 'ALERTA') : 'PATRULHA';
    if (briga) { o.olhar = rumo; o.mira = t >= G.recua; o.insiste = avancou; o.cruzado = corrida > CORRIDA_S; if (e.avisoAte || e.burstLeft) return; }      // atirando, fica parado
    if (papel === 'ronda') naRua(e, o, briga, alerta, d, t); else noPosto(e, o, briga, alerta, t);
  }

  /* contra o helicóptero. Quem dá a cara para onde o vê e atira na vez dele; quem não dá sai
     da vista: em pé na laje à espera, morria um atrás do outro */
  function noCeu(e, o, t) {
    const G = e.guarda;
    o.estado = G.atira ? 'ATACAR' : 'ALERTA'; o.olhar = o.rumo;
    if (G.papel !== 'ronda' || G.modo !== RUA) o.queda = BEIRA;
    if (e.avisoAte || e.burstLeft || (G.atira && o.ve)) {
      o.mira = o.insiste = true; G.vai = -1;
      if (!e.avisoAte && !e.burstLeft && G.papel !== 'ronda' && noPostoDele(e)) noPosto(e, o, true, true, t);      // à espera da vez, anda de uma beira à outra
      return;
    }
    if (G.vai < 0 && o.ve !== G.atira && t > G.trocaEm) procurar(e, G.atira, t);
    if (G.vai < 0) return;
    const fim = nos[G.vai], p = e.group.position;
    if (t > G.trocaEm || (plano(fim, p) < 0.7 && Math.abs(fim.y - p.y) < 0.6) || seguir(e, o, G.vai, SOME)) G.vai = -1; else o.olhar = null;
  }
  /* o nó mais perto, por caminho, de onde se atira nele (`visto`) ou onde ele não acha ninguém: nem
     a cabeça nem o peito. Uma busca por quadro, e no pior caso trinta retas */
  const _nos = []; let _dist = null;
  const porCaminho = (a, b) => _dist[a] - _dist[b];
  const daCabine = (q, h) => { _b.x = q.x; _b.y = q.y + h; _b.z = q.z; return Enemies.visada(_h, _b); };
  function tomado(e, i) { for (const x of tropa) if (x !== e && x.alive && x.guarda.vai === i) return true; return false; }
  function procurar(e, visto, t) {
    if (buscouEm === agora) return;
    buscouEm = agora; e.guarda.trocaEm = t + 1.5;
    const p = e.group.position; _dist = R.campo(R.perto(p.x, p.y, p.z)).dist;
    _nos.length = 0;
    for (let i = 0; i < nos.length; i++) if (_dist[i] < ABRIGO_M && !tomado(e, i)) _nos.push(i);
    _nos.sort(porCaminho).length = Math.min(_nos.length, 16);
    for (const i of _nos) {
      if (visto ? !daCabine(nos[i], 1.3) : daCabine(nos[i], 1.7) || daCabine(nos[i], 1.2)) continue;
      e.guarda.vai = i; e.guarda.trocaEm = t + 10; return;
    }
    if (visto) e.guarda.cego = t + 8;                        // daqui de perto não se vê: a cara é de outro
  }

  /* laje, torre e portão: de uma beira à outra, sem sair do lugar */
  const noPostoDele = e => { const G = e.guarda, p = e.group.position; return Math.abs(p.y - G.y) <= 1.6 && plano(p, G) <= RAIO_DO_POSTO[G.papel] + 2; };
  function noPosto(e, o, briga, alerta, t) {
    const G = e.guarda, p = e.group.position;
    if (!G.espias && !medir(e)) return;
    if (!noPostoDele(e)) { seguir(e, o, G.casa, alerta ? 3.4 : 1.9); return; }
    G.no = -1; o.chega = 0.35;
    if (!briga && !alerta) return sossegado(e, o, t);
    if (!briga) o.olhar = Math.atan2(A.x - p.x, A.z - p.z);
    if (!G.espias.length) return;
    if (!G.espia || t > G.trocaEm) {
      const quer = briga ? o.olhar : Math.atan2(A.x - G.x, A.z - G.z); let nota = -9;
      for (const q of G.espias) { const n = Math.cos(q.a - quer) + sorte(0.5) - (q === G.espia ? 0.5 : 0); if (n > nota) { nota = n; G.espia = q; } }
      G.trocaEm = t + sorte(4, 8);
    }
    const q = G.espia, k = t < G.recua ? Math.max(0.1, 1 - 2.6 / q.r) : 1;
    _alvo(e, G.x + (q.x - G.x) * k, q.y, G.z + (q.z - G.z) * k);
    if (plano(e.guarda.ponto, p) > 0.4) { o.alvo = G.ponto; o.vel = t < G.recua ? 3.4 : 2.2; }
  }
  function _alvo(e, x, y, z) { const q = e.guarda.ponto || (e.guarda.ponto = { x: 0, y: 0, z: 0 }); q.x = x; q.y = y; q.z = z; }
  /* sentinela olha para FORA do morro, e de vez em quando para trás: com a beira
     sorteada por igual, o porteiro dava as costas para a estrada por até 28 s com o
     jogador parado a 27 m dele */
  function beiraDeFora(G) {
    const fora = Math.atan2(G.x - morro.chefe.x, G.z - morro.chefe.z); let m = null, nota = -9;
    for (const q of G.espias) { const n = 1.2 * Math.cos(q.a - fora) + sorte(2); if (n > nota) { nota = n; m = q; } }
    return m;
  }
  /* ninguém à vista: passeia devagar entre as beiras */
  function sossegado(e, o, t) {
    const G = e.guarda, p = e.group.position;
    if (desconfiado(e, o, t)) return;
    if (t < G.ate || !G.espias.length) { o.olhar = G.base + Math.sin(t * 0.5 + e.id) * 0.8; return; }
    if (!G.espia) G.espia = beiraDeFora(G);
    if (plano(G.espia, p) < 0.5 || e.preso) { G.ate = t + sorte(4, 11); G.base = G.espia.a; G.espia = null; return; }
    o.alvo = G.espia; o.vel = 1.2;
  }
  /* viu um vulto ou ouviu alguma coisa: para e encara o lado */
  function desconfiado(e, o, t) {
    if (e.olharPara === null || e.olharPara === undefined) return false;
    o.olhar = e.olharPara;
    if (e.medo <= 0.3 && t > e.paradoAte) e.olharPara = null;
    return true;
  }

  /* beco e viela: ronda, caça, boca fechada e briga de esquina */
  function naRua(e, o, briga, alerta, d, t) {
    const G = e.guarda, p = e.group.position;
    if (briga) {
      if (t > G.trocaEm || G.lugar < 0) { G.lugar = lugarDeTiro(e); G.trocaEm = t + sorte(2.5, 5); }
      const foge = t < G.recua && G.abrigo >= 0;
      seguir(e, o, foge ? G.abrigo : G.lugar, foge ? 3.6 : 1.9);
      return;
    }
    G.lugar = -1;
    if (!alerta) return rondar(e, o, t);
    const aoAlvo = Math.atan2(A.x - p.x, A.z - p.z);
    if (t < G.recua && G.abrigo >= 0) { if (seguir(e, o, G.abrigo, 3.6)) o.olhar = aoAlvo; return; }
    if (G.caca) {
      /* o respiro é de todos: no descanso do diretor quem vem para onde está. Menos os
         últimos (quem limpou o morro não procura três homens parados num beco) e quem o
         chefe chamou: a luta com ele é um descanso só, do diretor, e ninguém chegava */
      if ((D.calmo && d > 12 && !poucos && !G.escolta) || t < G.ate) { o.olhar = aoAlvo + Math.sin(t * 1.3 + e.id) * 0.6; return; }
      if (G.alvo < 0) G.alvo = A.no;
      if (seguir(e, o, G.alvo, G.escolta && d > 14 ? 5 : 3.8)) { G.ate = t + sorte(0.8, 1.8); G.alvo = R.vizinho(G.alvo, Math.floor(sorte(R.grau(G.alvo)))); }   // procura por perto
      return;
    }
    if (G.boca < 0) { o.olhar = aoAlvo; return; }
    if (seguir(e, o, G.boca, 3)) { const q = nos[R.campo(A.no).prox[G.boca]]; o.olhar = Math.atan2(q.x - p.x, q.z - p.z) + Math.sin(t * 0.9 + e.id) * 0.3; }
  }
  /* entre 9 e 20 m do jogador, num nó encostado no dele e que ninguém tomou */
  function lugarDeTiro(e) {
    const p = e.group.position, aqui = R.perto(p.x, p.y, p.z), longe = D.calmo ? 13 : 9; let melhor = aqui, nota = -Infinity;
    for (let k = -1; k < R.grau(aqui); k++) {
      const i = k < 0 ? aqui : R.vizinho(aqui, k), q = nos[i];
      if (k >= 0 && (R.porLaje(aqui, k) || plano(q, p) > 9)) continue;
      const d = plano(q, player.pos);
      let n = sorte(1.5) - 0.5 * Math.max(0, longe - d, d - 20);
      for (const x of tropa) if (x !== e && x.alive && x.guarda.lugar === i) n -= 3;
      if (n > nota) { nota = n; melhor = i; }
    }
    return melhor;
  }
  /* sai da mira: na laje, para longe da beira; na rua, para o nó vizinho que o jogador não vê */
  function recuar(e, s) {
    const G = e.guarda, p = e.group.position;
    G.recua = agora + s; G.trocaEm = 0; G.abrigo = -1;
    if (G.papel !== 'ronda' && !G.caca) return;                        // no posto não há abrigo; e ele pode ser chamado para a rua antes de `recua`
    const aqui = R.perto(p.x, p.y, p.z);
    G.abrigo = aqui;
    _a.x = player.pos.x; _a.y = player.pos.y + 1.6; _a.z = player.pos.z;
    for (let k = 0; k < R.grau(aqui); k++) {
      const q = nos[R.vizinho(aqui, k)]; _b.x = q.x; _b.y = q.y + 1.3; _b.z = q.z;
      if (plano(q, p) < 9 && plano(q, player.pos) > 5 && Structures.segBlocked(_a, _b)) { G.abrigo = R.vizinho(aqui, k); return; }
    }
  }
  function rondar(e, o, t) {
    const G = e.guarda, x = G.dupla;
    if (desconfiado(e, o, t)) return;
    if (x && x.alive && !G.lider) return acompanhar(e, o, x, t);
    if (!G.volta && x) G.volta = x.guarda.volta;                       // o da frente caiu: a ronda é dele agora
    if (!G.volta) {                                                    // guarda a esquina
      if (plano(e.group.position, G) > 3.5) seguir(e, o, G.casa, 1.7); else if (G.espias || medir(e)) sossegado(e, o, t);
      return;
    }
    if (t < G.ate) { o.olhar = G.base + Math.sin(t * 0.7 + e.id) * 0.9; return; }
    if (seguir(e, o, G.volta[G.i], 1.6)) { G.i = (G.i + 1) % G.volta.length; G.ate = t + sorte(2.5, 7); G.base = e.yaw; }
  }
  function acompanhar(e, o, x, t) {
    const p = e.group.position, q = x.group.position, d = plano(p, q);
    if (d > 6 || Math.abs(p.y - q.y) > 1.8) { seguir(e, o, x.guarda.no >= 0 ? x.guarda.no : x.guarda.casa, 2.5); return; }
    e.guarda.no = -1;
    if (d > 2.3) { o.alvo = q; o.vel = d > 3.5 ? 2.3 : 1.6; o.chega = 1.9; } else o.olhar = x.yaw + 2.4 + Math.sin(t * 0.6 + e.id) * 0.7;   // cobre as costas do outro
  }

  /* ================= O QUE ELES SABEM ================= */
  const esta = (x, z, t) => { A.x = x; A.y = player.pos.y; A.z = z; A.vistoEm = t; A.novo = true; };
  function viu(e, t) {
    esta(player.pos.x, player.pos.z, t);
    if (A.ligado) return;
    if (olheiro(e)) { pedirRojao(e, t); return; }
    if (!A.suspeita) A.suspeita = t;
    const G = e.guarda;
    if (t - G.gritou < 6) return;
    G.gritou = t;                                                      // sem rojão, só quem está ao lado
    for (const x of tropa) if (x !== e && x.alive && plano(x.group.position, e.group.position) < 22 && Math.abs(x.group.position.y - e.group.position.y) < 7) x.guarda.avisado = t + 14;
  }
  function ouviu(e, tiro, t) {
    const p = e.group.position;
    e.olharPara = Math.atan2(e.lastKnown.x - p.x, e.lastKnown.z - p.z); e.paradoAte = t + 2.5;
    if (!tiro || !olheiro(e) || A.ligado || plano(e.lastKnown, p) > e.guarda.avisa) return;
    esta(e.lastKnown.x, e.lastKnown.z, t);
    pedirRojao(e, t);
  }
  /* quem cai de uma vez cai calado: dá o alarme quem ficou de pé, ou quem viu */
  function ferido(e) {
    const G = e.guarda, t = agora;
    if (e.health <= 0) return;
    G.avisado = t + 14; suspeitar(t);
    if (olheiro(e)) pedirRojao(e, t);
    if (state.flying) atacouEm = t;
    // não sabe de onde veio: fica abaixado mais tempo, em vez de voltar para a mira de quem está longe
    if (!e.heavy && t > G.recua) recuar(e, t - e.losT > 1.5 ? sorte(5, 9) : sorte(1.8, 3));
  }
  const suspeitar = t => { if (!A.ligado && !A.suspeita) { A.suspeita = t; esta(player.pos.x, player.pos.z, t); } };
  function viramCair(e) {
    const p = e.group.position;
    _a.x = p.x; _a.y = p.y + 1; _a.z = p.z;
    for (const x of tropa) {
      const q = x.group.position;
      if (!x.alive || plano(q, p) > 18 || Math.abs(q.y - p.y) > 6) continue;
      _b.x = q.x; _b.y = q.y + 1.4; _b.z = q.z;
      if (!Structures.segBlocked(_b, _a)) { x.guarda.avisado = agora + 14; suspeitar(agora); }
    }
  }
  /* 1,3 s de braço para cima: dá tempo de ver quem é, e de calar */
  function pedirRojao(e, t) { if (!A.quem && !A.ligado) { A.quem = e; A.gestoAte = t + GESTO_S; } }
  function olheiroPerto(p, ate) {
    let m = null, md = ate;
    for (const e of tropa) { if (!olheiro(e)) continue; const d = plano(e.group.position, p); if (d < md && (e.guarda.avisa === OLHA_M || d < e.guarda.avisa)) { md = d; m = e; } }
    return m;
  }

  function soltarRojao(e) {
    ligar(); A.quem = null; A.suspeita = 0; A.foguetes++;
    rojao.soltar(e.group.position);
    if (A.foguetes === 1) dizer({ titulo: 'FOGUETE NO AR', sub: 'o morro já sabe de você', cor: '#ff8a3c' });
  }
  function ligar() { A.ligado = true; A.novo = false; A.no = R.perto(A.x, A.y, A.z); }
  function sossegar() {
    A.ligado = false; A.quem = null; A.suspeita = 0;
    for (const e of tropa) { const G = e.guarda; G.caca = G.escolta = false; G.boca = G.alvo = G.lugar = -1; G.no = -1; G.ate = 0; G.espia = null; }
  }

  /* ================= QUEM ATACA DO AR ================= */
  const _h = { x: 0, y: 0, z: 0 }, _ceu = [], porNota = (a, b) => a.guarda.nota - b.guarda.nota;      // o meio da cabine
  function vigiarCeu(t) {
    if (!contraHeli || !heli || !state.flying || player.dead) { for (const e of tropa) e.guarda.paira = 0; tregua(); return; }
    _h.x = heli.x; _h.y = heli.y + 1.15; _h.z = heli.z;
    if (t - lastShotInfo.t < 0.5 && dentro(_h.x, _h.z, CARRO_M)) atacouEm = lastShotInfo.t;
    for (const e of tropa) {
      const G = e.guarda, p = e.group.position;
      G.longe = Math.hypot(p.x - _h.x, p.y + 1.4 - _h.y, p.z - _h.z);
      G.paira = e.alive && G.longe < PAIRA_M ? G.paira + 0.25 : 0;
      if (G.paira > PAIRA_S) atacouEm = t;
    }
    if (t - atacouEm > CALADO_S) { tregua(); return; }
    /* dão a cara os mais perto que o veem; faltando quem veja, os mais perto */
    _ceu.length = 0;
    for (const e of tropa) {
      const G = e.guarda; e.noAr = e.alive && G.longe < NO_AR_M;
      if (e.noAr && t >= G.recua) { G.nota = G.longe - (G.atira ? 20 : 0) + (t - e.losT < 0.6 ? 0 : 35) + (t < G.cego ? 90 : 0); _ceu.push(e); } else if (G.atira) { G.atira = false; G.vai = -1; }
    }
    _ceu.sort(porNota);
    _ceu.forEach((e, i) => { const G = e.guarda, a = i < DAO_A_CARA; if (a !== G.atira) { G.atira = a; G.vai = -1; G.trocaEm = 0; } });
    if (!noAr && _ceu.length) { noAr = true; if (t - avisouEm > 30) { avisouEm = t; dizer({ titulo: '⚠ ATIRAM NO HELICÓPTERO', sub: 'afaste-se', prio: 'perigo', ms: 3200 }); } }
  }
  function tregua() {
    if (!noAr) return;
    noAr = false;
    for (const e of tropa) { e.noAr = false; Object.assign(e.guarda, { atira: false, vai: -1, no: -1 }); }
  }

  /* QUEM VEM E QUEM FECHA. Vêm os quatro mais perto por rua; os outros ficam nas bocas
     dos becos, um em cada, entre 12 e 36 m de caminho do lugar */
  const _rua = [], porFalta = (a, b) => a.guarda.falta - b.guarda.falta;
  function distribuir() {
    const dist = R.campo(A.no).dist, todos = poucos;
    _rua.length = 0;
    for (const e of tropa) {
      const G = e.guarda;
      if (!e.alive || !(todos || G.escolta || (G.papel === 'ronda' && plano(A, e.group.position) < VIZINHANCA_M))) { G.caca = false; G.boca = -1; continue; }
      const p = e.group.position;
      G.falta = dist[G.no >= 0 ? G.no : R.perto(p.x, p.y, p.z)] - (G.caca ? 12 : 0);
      _rua.push(e);
    }
    _rua.sort(porFalta);
    const quantos = state.flying ? 0 : todos ? ULTIMOS : state.driving ? 0 : CACADORES;       // ninguém corre atrás de carro, nem para debaixo do helicóptero
    let n = 0;
    _rua.forEach(e => {
      const G = e.guarda, vem = G.escolta || (n < quantos && (todos || G.falta < 90) && ++n > 0);
      if (vem) { if (!G.caca || G.alvoDe !== A.no) { G.alvo = A.no; G.alvoDe = A.no; G.ate = 0; } G.caca = true; G.boca = -1; return; }
      G.caca = false;
      if (G.boca >= 0 && dist[G.boca] > 8 && dist[G.boca] < 44) return;
      let nota = Infinity; G.boca = -1;
      for (let k = 0; k < nos.length; k++) {
        if (R.grau(k) < 3 || dist[k] < 12 || dist[k] > 36) continue;
        const n = plano(nos[k], e.group.position) + 3 * Math.abs(nos[k].y - e.group.position.y);
        if (n < nota && n < 40 && !_rua.some(x => x !== e && x.guarda.boca === k)) { nota = n; G.boca = k; }
      }
    });
  }

  /* o chefe chama `n` homens: os que chegam antes em `onde`, venham de onde vierem. Devolve
     quantos vão */
  function reforco(n, onde) {
    const { dist } = R.campo(R.perto(onde.x, onde.y, onde.z)), bons = tropa.filter(e => e.alive && !e.guarda.escolta);
    for (const e of bons) { const p = e.group.position; e.guarda.falta = dist[R.perto(p.x, p.y, p.z)]; }
    bons.sort(porFalta).length = Math.min(n, bons.length);
    for (const e of bons) Object.assign(e.guarda, { escolta: true, no: -1 });
    esta(player.pos.x, player.pos.z, agora);
    if (!A.ligado) ligar();
    return bons.length;
  }

  /* ================= O MORRO TODO ================= */
  /* o morro é um assunto só: o aviso novo toma o lugar do velho, no banner e no headset. O
     que a vitória corta volta depois para acabar de ser lido, e "FALTA UM" aparecia num morro
     já dominado: depois dela nenhum outro vale */
  const dizer = a => avisar({ canal: 'morro', vale: () => !dominado, ...a });
  const vivos = () => { let n = 0; for (const e of tropa) if (e.alive) n++; return n; };
  const restam = () => vivos() + (chefe && chefe.vivo() ? 1 : 0);
  function morreu(e) {
    if (!A.ligado) {
      viramCair(e);
      if (e.guarda.avisa === OLHA_M && !A.foguetes) {
        let f = 0; for (const x of tropa) if (x.alive && x.guarda.avisa === OLHA_M) f++;
        dizer({ titulo: 'OLHEIRO CALADO', sub: f ? `${f > 1 ? 'faltam' : 'falta'} ${f} · depois, sem foguete` : 'ninguém mais avisa', cor: '#9fe8c0', prio: 'nota' });
      }
    }
  }
  /* um aviso por marco, no tique e não na morte: bazuca que leva quatro não faz fila no headset */
  function marcar(n) {
    const m = FALTAM.findLast(f => n <= f);
    if (!m || m >= marco) return;
    marco = m;
    dizer({ titulo: n === 1 ? 'FALTA UM' : `FALTAM ${n}`, sub: n > 1 && n <= ULTIMOS ? 'eles vêm atrás de você' : '', cor: '#ffd76a', vale: () => marco === m && !dominado });
  }
  function dominar() {
    if (dominado) return;
    dominado = true; sossegar(); tregua();
    addScore(2000);                                                    // prêmio, não abate: o último homem já contou o dele
    dizer({ titulo: 'MORRO DOMINADO', sub: 'o baú da mansão abriu · +2000 pts', cor: '#7ee081', prio: 'vitoria', vale: () => dominado });
  }
  /* SÓ CORRER NÃO LEVA À MANSÃO. Quem corria do asfalto à sala do chefe, sem dar um tiro,
     chegava em 23 de 32 vezes: na escadaria 9 a 11 guardas o viam e 8 esperavam a vez,
     porque só dois atiram juntos. Duas regras, só no morro:
     · correndo há mais de CORRIDA_S sem parar, o fogo é cruzado: até quatro juntos, e a
       mira acompanha quem vai reto (acertavam 25 %, porque ela chega 0,32 s atrasada). De
       uma cobertura à outra seguem valendo dois;
     · o respiro é de quem fica. Left 4 Dead: o descanso dura "30-45 seconds, or until
       Survivors have traveled far enough toward the next safe room" (Booth, Valve, 2009).
       Só conta subir: quem recua para se curar segue em paz */
  const ateOChefe = R.campo(morro.chefe.no).dist;
  function folego(p) {
    if (!D.calmo) { avancou = false; faltava = -1; return; }
    const falta = ateOChefe[R.perto(p.x, p.y, p.z)];
    if (faltava < 0 || falta > faltava) faltava = falta;
    avancou = faltava - falta > AVANCO_M;
  }
  /* quantos faltam, só para quem está no morro. Uma palavra do nome: com ele inteiro, no telefone deitado ia a duas linhas */
  function contar(n) {
    const p = player.pos, txt = ativo() && !player.dead && dentro(p.x, p.z, escrito ? 10 : 2) ? `${morro.lugar.nome.split(' ')[0]} · ${n ? 'FALTAM ' + n : 'DOMINADO'}` : '';
    if (txt !== escrito) placar(escrito = txt);
  }

  function update(dt, t) {
    agora = t; rojao.update(dt);
    corrida = A.ligado && D.velocidade > CORRE && !state.driving && !state.flying ? corrida + dt : 0;
    if (A.quem) { if (!A.quem.alive) A.quem = null; else if (t >= A.gestoAte) soltarRojao(A.quem); }
    if (t < olhaEm && olhaEm - t < 1) return;                          // o relógio volta a zero numa partida nova
    olhaEm = t + 0.25;
    const faltam = restam();
    contar(faltam); poucos = vivos() <= ULTIMOS;
    if (!ativo() || dominado) return;
    if (!faltam) { dominar(); return; }
    vigiarCeu(t);
    marcar(faltam);
    const p = player.pos, chegando = !player.dead && dentro(p.x, p.z, CARRO_M);
    if (chegando) folego(p);
    if (!A.ligado && !A.quem) {
      /* carro chegando, e helicóptero baixo: em quem só passa ninguém atira, mas o morro avisa */
      const motor = chegando && (state.driving ? Car.speedKmh() > 6 : state.flying && voo() < BAIXO_M);
      const quem = motor ? olheiroPerto(p, 130) : A.suspeita && t - A.suspeita > 2.5 ? olheiroPerto(A, 80) : null;
      if (quem) { if (motor) esta(p.x, p.z, t); pedirRojao(quem, t); }
      if (A.suspeita && t - A.vistoEm > 10) A.suspeita = 0;
      if (!chegando || !poucos || !dentro(p.x, p.z, 0)) return;
      esta(p.x, p.z, t); ligar();                                      // os últimos não esperam ser achados
    }
    if (poucos && chegando && t - A.vistoEm > PERGUNTA_S && dentro(p.x, p.z, 0)) esta(p.x, p.z, t);
    /* tiro do jogador no meio do alarme diz onde ele está */
    if (lastShotInfo.t > tiroVisto) {
      tiroVisto = lastShotInfo.t;
      if (t - tiroVisto < 1 && dentro(lastShotInfo.pos.x, lastShotInfo.pos.z, CARRO_M) && tropa.some(e => e.alive && plano(e.group.position, lastShotInfo.pos) < OUVE_M)) {
        esta(lastShotInfo.pos.x, lastShotInfo.pos.z, t);
      }
    }
    if (t - A.vistoEm > (chegando ? SOSSEGA_S : FORA_S)) { sossegar(); return; }
    if (A.novo) { A.novo = false; A.no = R.perto(A.x, A.y, A.z); }
    distribuir();
  }
  /* JOGAR DE NOVO: vida, posto e posição o instantâneo do game.js repõe; daqui sai a memória.
     O contador também: quem vai do solo à sala chega à partida online sem mais nenhum
     `update`, e "FALTAM 41" ficava na tela até o fim dela */
  function recomecar() {
    if (escrito) placar(escrito = '');
    sossegar(); tregua(); atacouEm = avisouEm = -99; A.vistoEm = -99; A.foguetes = 0; A.no = -1; dominado = false; poucos = false; marco = 99; olhaEm = 0; tiroVisto = -99; agora = 0;
    for (const e of tropa) Object.assign(e.guarda, memoria());
    rojao.recomecar();
  }
  return { tropa, alarme: A, rotas: R, update, recomecar, reforco, get dominado() { return dominado; }, get restam() { return restam(); }, total: tropa.length + (chefe ? 1 : 0) };
}
