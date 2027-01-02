//# allFunctionsCalledOnLoad
/* ================================================================
   OS GUARDAS DA TORRE NEXUS

   O dono pediu "mais presença de guardas armados durante a subida do prédio e no
   terraço (devem ser desafiadores, mas não apelões)". Até aqui eram só os oito
   Executivos, dois por andar nos andares 2, 4, 6 e 8, e o terraço da bazuca vazio.
   Agora cada um dos três andares altos que não tinham ninguém (5, 7 e 9) ganha um
   Segurança, e o terraço três: dois soldados e o robô que guarda a caixa da bazuca.
   Catorze no total; quantos atiram juntos continua sendo do diretor (js/mente.js:
   a GRADE dá dois soldados, ou o robô sozinho).

   O QUE OS FAZ DESAFIADORES SEM SEREM APELÕES é o lugar, não o número:
   - cada um mora num ANDAR e não sai dele (a laje do posto, como o Executivo:
     `floorY` em js/enemies.js). Ninguém desce a escada atrás do jogador;
   - de sentinela, olha para onde a escada chega (a vista de js/enemies.js tem campo);
   - na briga, espia: atira de um lugar que vê a chegada da escada e, entre uma
     rajada e outra, volta para trás do móvel que o tapa (o `abrigo`). Quem sobe com
     calma tem a janela de quando ele se esconde; quem corre leva o tiro de todos
     os andares que vê pelo poço;
   - perto do jogador (7 m) para de se esconder e briga.
   Os lugares saem do mundo de verdade (o corpo dele no piso, a visada de bala), na
   primeira vez que ele pensa: móvel novo não deixa guarda dentro de armário.

   Quem morre volta como todo posto: só com o jogador longe e sem ver (js/enemies.js).
   Com a cidade no chão ninguém flutua: a torre caiu, e os guardas dela (os
   Executivos também) somem até ela voltar. Só no solo.
   ================================================================ */
import { sorteador, diretorDe } from './mente.js';

/* os postos, locais ao centro da torre: andar (10 = terraço), x, z, tipo.
   Saem atrás de um móvel que tapa a chegada da escada (js/paredes.js, PLANTA_NEXUS) */
export const POSTOS = Object.freeze([
  { k: 5, x: 5.4, z: 1.2, tipo: 'soldado' },     // servidores: atrás da fileira de racks
  { k: 7, x: 6.0, z: -0.6, tipo: 'soldado' },    // obra: atrás das divisórias
  { k: 9, x: -1.5, z: -0.6, tipo: 'soldado', placa: 40 },   // arsenal: atrás dos sacos, de colete
  { k: 10, x: 5.7, z: 7.1, tipo: 'soldado' },    // terraço: o ninho de sacos a sudeste
  { k: 10, x: 5.6, z: -5.6, tipo: 'soldado' },   // terraço: entre as condensadoras e a casa de máquinas
  { k: 10, x: -3.6, z: 7.2, tipo: 'pesado' },    // terraço: o robô da caixa da bazuca
]);
/* para onde se olha: a chegada da escada em cada andar, e a porta da casa de escada no terraço */
export const CHEGADA = Object.freeze({ andar: [[-5.8, -3.3], [-7.8, -3.3], [-6.8, -2.2]], terraco: [[-5.85, -1.8], [-5.0, -0.8], [-6.6, -0.6]] });
const OLHO = 1.4, OLHO_DELE = 1.62;      // m: o olho do guarda (gente de 1,75 m) e o do jogador
const RAIO = 4.5, PASSO = 0.6;           // m: até onde ele procura lugar, e de quanto em quanto
const PERTO_M = 7;                       // daí para dentro ele não se esconde mais
/* QUEM SOBE CORRENDO: a média da velocidade no chão, com memória de RITMO_S (anda-se a 5,2 m/s e
   corre-se a 8,6, game.js; na escada a corrida dá menos de 8,6 no plano, e a média não zera a cada degrau) */
const CORRE = 6.2, RITMO_S = 1.5;
/* a segurança da torre é treinada: mira melhor que o soldado do mapa (erro 0,045 em js/enemies.js) e
   alcança a escada inteira de onde espera; o dano por bala é o do soldado */
const ARMA = { alcance: 34, erro: 0.025, rajada: 5 };
const CONTRA_QUEM_CORRE = { atraso: 0.09, aviso: 0.3, pausa: [0.5, 0.8], rajada: 5 };   // a mira, o aviso e o intervalo de quem espera na escada
const ESQUECE_S = 10, ALERTA_S = 12;     // sem vê-lo por tanto, volta à sentinela; ouvindo tiro, fica atento por tanto
const EXPOE_S = [2.5, 4.5], ESCONDE_S = [1.6, 3];   // quanto fica à mostra, e escondido
const NOME = 'Segurança', TINTA = [0x2b3340, 0x343c44, 0x2a2f38];

/* OS LUGARES DE UM POSTO, puro: `livre(x, y, z)` = o corpo cabe ali; `ve(a, b)` = a bala
   passa de a a b; `passa(a, b)` = anda-se em linha reta de a a b (o joelho não bate).
   Coordenadas do mundo. `fogo` vê pelo menos 2 dos 3 pontos da chegada, o mais perto
   da casa; `abrigo` não vê nenhum, o mais perto do fogo (até 3 m); `vistas`, todo
   lugar livre por perto (para quem o perdeu de vista procurar de onde vê-lo) */
export function planejarPostos(a) {
  const g = planejarPostosAosPoucos(a);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/* a mesma conta, uma fileira da grade por vez (js/aospoucos.js): são centenas de visadas por
   posto, e os 14 postos custavam uns 0,35 s de conta num processador 4× mais lento */
export function* planejarPostosAosPoucos({ casa, y, chegadas, livre, ve, passa, dentro = () => true }) {
  const c = [], olho = { x: 0, y: y + OLHO, z: 0 }, alvo = { x: 0, y: y + OLHO_DELE, z: 0 }, pe = { x: casa.x, y: y + 0.5, z: casa.z }, ali = { x: 0, y: y + 0.5, z: 0 };
  /* quantos pontos da chegada se veem dali; com folga, o pior de cinco olhos (o lugar e 0,3 m
     para cada lado): o corpo para a até 0,3 m do ponto, e numa fresta ele já não veria nada */
  const quantos = (x, z) => { let n = 0; olho.x = x; olho.z = z; for (const [ax, az] of chegadas) { alvo.x = ax; alvo.z = az; if (ve(olho, alvo)) n++; } return n; };
  const firme = (x, z) => Math.min(quantos(x, z), quantos(x + 0.3, z), quantos(x - 0.3, z), quantos(x, z + 0.3), quantos(x, z - 0.3));
  const M = Math.floor(RAIO / PASSO);
  for (let i = -M; i <= M; i++) {
    for (let k = -M; k <= M; k++) {
      const dx = i * PASSO, dz = k * PASSO, x = casa.x + dx, z = casa.z + dz;
      if (dx * dx + dz * dz > RAIO * RAIO || !dentro(x, z) || !livre(x, y, z)) continue;
      ali.x = x; ali.z = z;
      if ((i || k) && !passa(pe, ali)) continue;
      const n = quantos(x, z);
      c.push({ x, y, z, n, f: n ? firme(x, z) : 0, d: Math.hypot(dx, dz) });
    }
    yield;      // uma fileira
  }
  const casaLivre = c.find(p => p.d === 0) || { x: casa.x, y, z: casa.z, n: 0, f: 0, d: 0 };
  const fogo = c.filter(p => p.f >= 2).sort((a, b) => a.d - b.d)[0] || c.filter(p => p.n >= 2).sort((a, b) => a.d - b.d)[0] || casaLivre;
  const longe = p => Math.hypot(p.x - fogo.x, p.z - fogo.z);
  /* o abrigo: nenhum dos três, nem com folga (o corpo que para a 0,3 m dele também fica tapado), o mais
     perto do fogo. Os candidatos em ordem de distância (o `sort` é estável: no empate, a ordem da grade)
     e a folga só de quem chega a vez: o primeiro que passa é o que a lista inteira daria */
  let abrigo = null;
  const perto = c.filter(p => p.n === 0 && longe(p) <= 3 && longe(p) >= 0.9).sort((a, b) => longe(a) - longe(b));
  for (const p of perto) {
    if (Math.max(quantos(p.x + 0.3, p.z), quantos(p.x - 0.3, p.z), quantos(p.x, p.z + 0.3), quantos(p.x, p.z - 0.3)) === 0) { abrigo = p; break; }
    yield;
  }
  return { fogo, abrigo, casa: casaLivre, vistas: c.sort((a, b) => a.d - b.d).slice(0, 40) };
}

export function criarGuardasDaTorre({ Enemies, Structures, player, ativo = () => true, semente = 1 }) {
  const N = Structures.NEXUS_INTERIOR, cx = Structures.heliSpot.x, cz = Structures.heliSpot.z;
  const sorte = sorteador(semente ^ 0x70EE), D = diretorDe(player), tropa = [];
  const pisoDo = k => (k === N.floors ? N.towerTopY : N.gy + k * N.fh);
  const noAndar = (x, z) => x - cx > N.well.x1 || z - cz > N.zBot;          // a laje: tudo menos o poço da escada
  const _p = { x: 0, y: 0, z: 0 }, _a = { x: 0, y: 0, z: 0 }, _b = { x: 0, y: 0, z: 0 };
  const livre = (x, y, z) => { _p.x = x; _p.y = y; _p.z = z; Structures.collide(_p, 0.45, 1.9); return Math.hypot(_p.x - x, _p.z - z) < 1e-3; };
  const ve = (a, b) => !Structures.segBlocked(a, b);
  const mente = { decidir, ferido, ouviu };

  POSTOS.forEach((P, i) => {
    const y = pisoDo(P.k);
    const e = Enemies.criar({ x: cx + P.x, z: cz + P.z, floorY: y, tipo: P.tipo, nome: P.tipo === 'pesado' ? undefined : NOME, grupo: 'torre',
      tinta: P.tipo === 'pesado' ? undefined : TINTA[i % TINTA.length], placa: P.placa || 0, dorme: 160, arma: ARMA, mente });
    e.torre = memoria(P.k, cx + P.x, cz + P.z, y);
    tropa.push(e);
  });
  /* os Executivos dos andares pares (o sorteio das construções, js/paredes.js) são da torre
     também: pensam como os outros (a mente entra no plano deles, que js/enemies.js lê a cada
     pensamento), caem e voltam com ela. A vida e a arma seguem as deles */
  const execs = Enemies.list.filter(e => e.suit && e.plan && e.plan.floorY !== undefined);
  for (const e of execs) { e.plan = { ...e.plan, mente };      // cópia: o plano é o acampamento de Structures.enemyCamps (a assinatura do mundo, test/castle-layout)
    e.torre = memoria(Math.round((e.plan.floorY - N.gy) / N.fh), e.plan.x, e.plan.z, e.plan.floorY); }
  const daTorre = tropa.concat(execs);
  function memoria(k, x, z, y) {
    return { k, x, z, y, lugares: null, lugar: 'casa', desde: 0, expoe: 3, ate: 0, viuEm: -99, alertaAte: -99, procurouEm: -99, vista: null, olharBase: 0, para: 0, vida: null };
  }
  /* O ALARME DA TORRE: quem o vê avisa os outros pelo rádio. Daí em diante todo guarda da
     torre está atento (js/enemies.js: atento, vê sem o tempo de notar e mais longe) e espera
     onde se vê a escada chegar. Quem sobe correndo é visto em todo andar que passa; quem sobe
     com calma ainda tem a janela de quando cada um se esconde */
  const RADIO_S = 25;
  let alarme = -99, ritmo = 0, planejouEm = -1;

  const chegadasDe = G => (G.k === N.floors ? CHEGADA.terraco : CHEGADA.andar).map(([x, z]) => [cx + x, cz + z]);
  const pedido = (G, chegadas) => ({ casa: { x: G.x, z: G.z }, y: G.y, chegadas, livre, ve, passa: ve, dentro: noAndar });
  function assentar(G, lugares, chegadas) {
    G.lugares = lugares;
    const f = lugares.fogo, [ax, az] = chegadas[0];
    G.olharBase = Math.atan2(ax - f.x, az - f.z);
  }
  function planejar(e) { const G = e.torre, ch = chegadasDe(G); assentar(G, planejarPostos(pedido(G, ch)), ch); }
  /* A FILA DOS POSTOS. O posto não depende de quem joga, só da torre: a conta anda com o menu na
     tela (game.js, por js/aospoucos.js) e, se o jogo começa antes do fim, no `decidir`, até
     ORCAMENTO_MS por quadro. Era um guarda inteiro por quadro no primeiro pensamento: 30 a 105 ms
     num quadro, por um segundo e meio, num processador 4× mais lento. Quem espera o posto fica
     de sentinela na casa, como antes ficava até a vez dele. Com a torre no chão não se planeja:
     o mundo sem ela daria lugar de tiro no ar, e um plano que a viu cair no meio é jogado fora */
  const ORCAMENTO_MS = 8;
  const torreCaida = () => !!(Structures.city && Structures.city.getState() === 'destroyed');
  let fila = null;
  function* preparar() {
    for (const e of daTorre) {
      const G = e.torre; if (G.lugares) continue;
      const ch = chegadasDe(G), L = yield* planejarPostosAosPoucos(pedido(G, ch));
      if (!G.lugares && !torreCaida()) { assentar(G, L, ch); yield true; }
    }
  }
  const pronto = () => daTorre.every(e => e.torre.lugares);
  /* anda a fila por até `ms` (0: uma fileira da grade), e para no posto que fica pronto: no
     máximo um por chamada. true = nada a fazer agora: todos têm o seu, ou a torre caiu (quem chama de novo
     é o `decidir`, se ela voltar; a fila do menu, sem isso, rodava em vazio até a partida seguinte) */
  function adiantar(ms = 0) {
    if (torreCaida()) { fila = null; return true; }
    const t0 = performance.now();
    for (;;) {
      if (!fila) { if (pronto()) return true; fila = preparar(); }
      const r = fila.next();
      if (r.done) { fila = null; continue; }
      if (r.value === true || performance.now() - t0 >= ms) return pronto();
    }
  }
  const lugarDe = G => (G.lugar === 'abrigo' && G.lugares.abrigo) || (G.lugar === 'vista' && G.vista) || (G.lugar === 'casa' ? G.lugares.casa : G.lugares.fogo);

  /* ================= O QUE ELE FAZ ================= */
  function decidir(e, dt, o) {
    const G = e.torre, t = o.t, p = e.group.position;
    /* a fila anda uma vez por quadro, e no máximo um posto fica pronto nele: os 14 juntos eram metade
       do quadro mais longo da entrada (0,25 s num celular lento), e um inteiro, até 0,1 s */
    if (!G.lugares) {
      if (planejouEm !== t) { planejouEm = t; adiantar(ORCAMENTO_MS); }
      if (!G.lugares) { o.estado = 'PATRULHA'; return; }
    }
    o.queda = 0.5; o.espaco = 0.6;
    if (!ativo()) { o.estado = 'PATRULHA'; return; }
    if (o.ve) { G.viuEm = t; alarme = t; }
    if (G.vida !== null && e.health + e.colete < G.vida) ferido(e);          // o Executivo leva o golpe sem a mente (js/enemies.js guarda a dele no plano)
    G.vida = e.health + e.colete;
    if (t - alarme < RADIO_S) G.alertaAte = Math.max(G.alertaAte, t + 1);
    /* QUEM SOBE CORRENDO não tem respiro: o descanso do diretor (js/mente.js) é para quem
       briga de um abrigo para o outro, e não para quem atravessa o andar à vista de todos */
    const corre = ritmo > CORRE;
    if (corre) o.insiste = true;
    /* e na escada ele é previsível: quem espera a chegada já tem a mira nela (js/enemies.js:
       `atraso` é quanto a mira demora atrás do corpo; quem anda de lado sai dela) */
    if (G.arma0 === undefined) G.arma0 = { atraso: e.arma.atraso, aviso: e.arma.aviso, pausa: e.arma.pausa, rajada: e.arma.rajada };
    const A = corre ? CONTRA_QUEM_CORRE : G.arma0;
    e.arma.atraso = A.atraso; e.arma.aviso = Math.min(A.aviso, G.arma0.aviso); e.arma.pausa = A.pausa; e.arma.rajada = Math.max(A.rajada, G.arma0.rajada);
    if (t - G.viuEm > ESQUECE_S && t > G.alertaAte) {
      /* sentinela: no lugar de onde se vê a escada, olhando para lá, de vez em quando a casa */
      o.estado = 'PATRULHA';
      if (t > G.para) { G.lugar = G.lugar === 'fogo' ? 'casa' : 'fogo'; G.para = t + sorte(6, 14); }
      o.olhar = G.olharBase + Math.sin(t * 0.5 + e.id) * 0.6;
    } else if (o.ve) {
      o.estado = 'ATACAR'; o.mira = true; o.olhar = o.rumo;
      if (G.lugar === 'casa' || (G.lugar === 'abrigo' && t > G.ate)) { G.lugar = 'fogo'; G.desde = t; G.expoe = sorte(...EXPOE_S); }
      // espia: à mostra por um tempo, e entre uma rajada e outra volta para trás do móvel
      if (G.lugares.abrigo && o.d > PERTO_M && t - G.desde > G.expoe && !e.burstLeft && !e.avisoAte) { G.lugar = 'abrigo'; G.ate = t + sorte(...ESCONDE_S); }
    } else {
      o.estado = 'ALERTA';
      // sem ter visto: olha para onde a escada chega; tendo visto, para onde ele estava
      const L = t - G.viuEm < ESQUECE_S ? e.lastKnown : null;
      o.olhar = L ? Math.atan2(L.x - p.x, L.z - p.z) : G.olharBase;
      if (G.lugar === 'abrigo') { if (t > G.ate) { G.lugar = 'fogo'; G.desde = t; G.expoe = sorte(...EXPOE_S); } }
      else if (L && t - G.viuEm > 3 && t - G.procurouEm > 1.5) procurar(e, L, t);
      else if (!L && G.lugar !== 'fogo') { G.lugar = 'fogo'; G.desde = t; }
    }
    if (G.lugar === 'abrigo' && o.ve && o.d <= PERTO_M) G.lugar = 'fogo';
    const L = lugarDe(G);
    o.alvo = L; o.vel = G.lugar === 'abrigo' ? 3.2 : G.lugar === 'casa' || o.estado === 'PATRULHA' ? 1.4 : 2.4; o.chega = 0.3;
  }
  /* perdeu o jogador de vista: o lugar por perto de onde se vê o último ponto dele */
  function procurar(e, L, t) {
    const G = e.torre; G.procurouEm = t;
    _b.x = L.x; _b.y = L.y + OLHO_DELE; _b.z = L.z;
    for (const v of G.lugares.vistas) {
      _a.x = v.x; _a.y = v.y + OLHO; _a.z = v.z;
      if (ve(_a, _b)) { G.vista = v; G.lugar = 'vista'; return; }
    }
    G.lugar = 'fogo';
  }
  function ferido(e) { const G = e.torre; G.alertaAte = Math.max(G.alertaAte, e.agora + ALERTA_S); alarme = e.agora; }
  function ouviu(e, tiro, t) { const G = e.torre; G.alertaAte = Math.max(G.alertaAte, t + ALERTA_S); }

  /* ================= A TORRE CAIU ================= */
  let caida = false;
  function update(dt = 0) {
    ritmo += (Math.hypot(player.vel.x, player.vel.z) - ritmo) * Math.min(1, dt / RITMO_S);
    const agora = Structures.city && Structures.city.getState() === 'destroyed';
    if (agora === caida) return;
    caida = agora;
    for (const e of daTorre) {
      if (caida) { e.alive = false; e.fsm = 'MORTO'; e.respawnT = Infinity; e.deadT = 9; e.burstLeft = e.avisoAte = 0; D.soltar(e); e.group.visible = false; }
      else { e.group.visible = true; e.respawnT = 0; }      // a torre voltou: renascem como todo posto, fora da vista
    }
  }

  /* JOGAR DE NOVO: o instantâneo da partida (game.js) repõe vida e lugar; aqui, a memória */
  function recomecar() {
    caida = false; alarme = -99;
    for (const e of daTorre) { e.group.visible = true; Object.assign(e.torre, { lugar: 'casa', desde: 0, ate: 0, viuEm: -99, alertaAte: -99, procurouEm: -99, vista: null, para: 0, vida: null }); }
  }

  return { tropa, daTorre, update, recomecar, planejar, adiantar, get caida() { return caida; }, get alarme() { return alarme; }, get ritmo() { return ritmo; } };
}
