//# allFunctionsCalledOnLoad
/* ================================================================
   EVENTOS DO SOLO: suprimento, comboio e posto tomado.

   "Esse mapa está sem graça, falta mais eventos, quero ele mais real" (o dono,
   que também disse dos inimigos: "eles vêm em enxames, já está chato"). Então
   evento aqui é coisa que ACONTECE LONGE e chama: ninguém vem até o jogador, e
   quem ignora só vê o evento acabar.

   · O DIRETOR escolhe quando e qual. Um por vez; intervalo sorteado dentro de
     uma faixa ("not purely random, nor deterministically uniform", Booth,
     2009); nunca durante queda, voo, morte, briga ou a cinemática da cidade.
     Fontes em docs/vr/referencia-eventos.md.
   · NINGUÉM NASCE A MAIS. Os defensores são soldados que já existem, tomados de
     longe e de fora da vista (ou mortos que esperavam voltar): o total de vivos
     não cresce, e valem as regras de sempre — dois atacando, ritmo, recompensa
     por morte (js/mente.js, js/recompensa.js). No fim voltam para a casa deles.
   · NINGUÉM APARECE NA FRENTE DO JOGADOR: gente e caminhão entram e saem de
     cena longe ou atrás de alguma coisa.

   Este arquivo não desenha: escreve em `cena`, que js/eventosdesenho.js lê.
   Sorteio próprio; não toca no Math.random semeado.
   ================================================================ */
import * as THREE from 'three';
import { sorteador, diretorDe } from './mente.js';
import { corpoEmSolido, linhaLivre } from './aihelpers.js';
import { criarEventosDoVolante, VOLANTE, BLOQUEIO } from './eventosvolante.js';
import { TRANSITO } from './transito.js';
import { naFaixa, candidatoDoCarro, candidatoDeGente, bater, alcance } from './frentedocaminhao.js';

export const RITMO_EVENTO = Object.freeze({
  PRIMEIRO_S: [28, 42],    // do começo da partida ao primeiro
  /* quem está nos primeiros passos aprende sem evento: o relógio do primeiro começa
     quando eles acabam. Mas não para sempre: no headset, quem ignora tudo leva 112 s
     para ver os passos passarem, e o de recarregar nem aparece a quem não atira */
  APRENDE_ATE_S: 120,
  RESPIRO_S: [60, 95],     // do fim de um ao começo do outro
  RESPIRO_VOLANTE_S: [20, 35],   // dirigindo não há inimigo nem prédio entre um e outro: o mesmo intervalo rende metade
  LARGA_M: 300, LARGA_S: 6,      // dirigindo, passou longe do evento de quem está a pé: não volta, e o próximo não espera por ele
  VOLTA_S: 18,             // depois de morte, voo, cinemática
  TENTA_S: 5,              // não havia lugar: olha de novo
  CALMA_S: 20,             // do fim do assalto ao morro (ou de tomado) ao próximo
});
export const TIPOS_DE_EVENTO = Object.freeze(['suprimento', 'comboio', 'invasao']);
export const NA_PISTA = Object.freeze([...VOLANTE, 'comboio']);   // os que tomam a estrada: só estes seguram o trânsito
export const SUPRIMENTO = Object.freeze({ PERTO: 105, LONGE: 175, ALTO: 78, AVIAO: 52, DESCE: 6.2, GUARDAS: 3, ESPERA_S: 100, ABRE: 2.7 });
/* O AVIÃO DO SUPRIMENTO CAI COM UM FOGUETE (pedido do dono: a bazuca "capaz de explodir a
   nave/helicóptero"). A forma que segura bala e foguete é a desenhada em js/eventosdesenho.js
   (montarAviao), por dentro dela: o casco em duas cápsulas (o torno de 16 lados tem raio
   inscrito 1,85·cos(π/16)), os motores em cápsulas, e asa, trem, deriva e estabilizadores em
   caixas por dentro das desenhadas (a asa desenhada é reta: ver ASA). ABATE: foguete que
   estoura a até 3 m da forma. A queda: perde a sustentação, embica e rola; a carga que
   ainda estava a bordo cai onde ele cair. No jogo a bala para nos TRIÂNGULOS desenhados
   (`usarFormaDoAviao`, que o game.js liga com o js/eventosdesenho.js); as cápsulas e caixas
   ficam para o estouro (a distância até ele) e para o Node sem o desenho. */
export const AVIAO = Object.freeze({ ABATE_M: 3, ARRASTO: 0.22, PESO: 0.85, ROLA: 0.55 });
const CAPSULAS_DO_AVIAO = [[[0, 0, -3], [0, 0, 5], 1.814], [[0, 0.03, -4], [0, 0.75, -8.3], 0.9],
  // os quatro motores: cano(0,52, 3,4, 10, 0,6) deitado em (x, 1,75, 2,5); raio inscrito do decágono
  ...[-8.1, -4.4, 4.4, 8.1].map(x => [[x, 1.75, 2.5 - 1.7 + 0.5], [x, 1.75, 2.5 + 1.7 - 0.5], 0.52 * Math.cos(Math.PI / 10)])];
/* a asa: o BoxGeometry(27, 0.42, 3.3) do desenho tem vértice só nas pontas, e o afinamento
   do montarAviao (k = |x|/13,5) dá k = 1 em todos eles: ela sai uma caixa reta, com a corda
   e a altura da ponta (meia corda 0,825, centro em y 2,30 e z 0,65) */
const ASA = [{ x0: -13.5, x1: 13.5, y: 2.30, hy: 0.21, z: 0.65, hz: 0.825 },
  // as carenagens do trem de pouso, dos lados da barriga: caixa(0,9, 1,1, 6,4) em (±1,75, −1,25, 0,6)
  { x0: -2.2, x1: -1.3, y: -1.25, hy: 0.55, z: 0.6, hz: 3.2 }, { x0: 1.3, x1: 2.2, y: -1.25, hy: 0.55, z: 0.6, hz: 3.2 },
  /* a deriva: caixa(0,32, 4,6, 3,6) em (0, 3,7, −9,2) com o alto puxado para trás; por dentro, só a
     faixa de z que ela cobre de cima a baixo */
  { x0: -0.16, x1: 0.16, y: 3.7, hy: 2.3, z: -10.105, hz: 0.895 },
  // os estabilizadores: caixa(4,9, 0,24, 2,1) em (±2,4, 2,05, −9,8), a ponta de fora com 60 % da corda
  { x0: -4.85, x1: 0.05, y: 2.05, hy: 0.12, z: -9.8, hz: 0.63 }, { x0: -0.05, x1: 4.85, y: 2.05, hy: 0.12, z: -9.8, hz: 0.63 }];
export const COMBOIO = Object.freeze({ CARROS: 3, VAO: 15, VEL: 9.5, PISTA_ATE: 400, PARADA_S: 75, SOLDADOS: 5, OUVE_TIRO: 60, PERCEBE: 22, NOTA_S: 1, PASSA_S: 5, CARGA: 3.4, FAIXA: 1.9,
  ADIANTE: [200, 500] });                           // m à frente de quem dirige: onde ele para, e até onde vale esperar por uma parada
export const INVASAO = Object.freeze({ PERTO: 120, LONGE: 560, GENTE: 6, ESPERA_S: 150, SEGURO_S: 240, SEGURO_M: 42, TIPOS: ['posto', 'oficina', 'celeiro', 'lanchonete'] });
const NASCE_VISTO_M = 160;   // a mais disto uma pessoa some na paisagem
const NOME_DO_LUGAR = { posto: 'POSTO', oficina: 'OFICINA', celeiro: 'CELEIRO', lanchonete: 'LANCHONETE' };
/* até onde o aviso ainda ajuda, e quanto dura com inimigo à vista */
export const AVISO = Object.freeze({ PERTO: 15, ATRAS: 80, BRIGA: 60, BRIGA_S: 2, LEITURA_S: 1.2 });
const TAU = Math.PI * 2, V3 = THREE.Vector3;
const longe = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const FRENTE = { N: [0, -1], S: [0, 1], L: [1, 0], O: [-1, 0] };

/* ---------------- quando e qual ---------------- */
export function criarDiretorDeEventos(sorte) {
  const primeiro = sorte(...RITMO_EVENTO.PRIMEIRO_S);
  const D = {
    ativo: null, ultimo: null, relogio: 0, proximo: primeiro, feitos: 0, primeiro, esperou: false, cedo: 0,
    /* `tentar(tipo)` monta o evento e diz se deu; `aprendendo()`: ainda há passo do tutorial por mostrar */
    passo(dt, livre, tentar, aprendendo = null, dirige = false) {
      D.relogio += dt;
      if (D.ativo) return null;
      const aprende = !D.feitos && !!aprendendo && aprendendo();
      if (aprende && D.relogio < RITMO_EVENTO.APRENDE_ATE_S) D.esperou = true;
      else if (D.esperou) { D.esperou = false; if (!aprende) D.proximo = Math.max(D.proximo, D.relogio + D.primeiro); }
      if (!livre) { D.adiar(RITMO_EVENTO.VOLTA_S); return null; }
      if (D.esperou || D.relogio < D.proximo - (dirige ? D.cedo : 0)) return null;
      /* o primeiro é o avião, que se vê de qualquer lugar; depois, sorteio sem repetir enquanto der */
      const doVolante = tipo => VOLANTE.includes(tipo);
      if (dirige && D.feitos) {      // ao volante, os da pista primeiro; os outros, só se nenhum couber
        for (const { tipo } of [...VOLANTE, ...TIPOS_DE_EVENTO].map(tipo => ({ tipo, k: tipo === D.ultimo ? 3 : (doVolante(tipo) ? 0 : 1) + sorte() })).sort((a, b) => a.k - b.k))
          if (tentar(tipo)) { D.ativo = D.ultimo = tipo; D.feitos++; return tipo; }
        D.proximo = D.relogio + RITMO_EVENTO.TENTA_S; D.cedo = 0;
        return null;
      }
      const fila = TIPOS_DE_EVENTO.map(tipo => ({ tipo, k: !D.feitos ? (tipo === 'suprimento' ? 0 : 1) : tipo === D.ultimo ? 2 : sorte() })).sort((a, b) => a.k - b.k);
      for (const { tipo } of fila) if (tentar(tipo)) { D.ativo = D.ultimo = tipo; D.feitos++; return tipo; }
      D.proximo = D.relogio + RITMO_EVENTO.TENTA_S; D.cedo = 0;
      return null;
    },
    /* nenhum antes de `s` segundos, nem dirigindo (o `cedo` também encolhe): é a volta da morte e a calma do morro */
    adiar(s) { if (D.proximo - D.cedo < D.relogio + s) { D.proximo = Math.max(D.proximo, D.relogio + s); D.cedo = Math.max(0, D.proximo - D.relogio - s); } },
    acabou() {
      const [a, b] = RITMO_EVENTO.RESPIRO_S, [c, d] = RITMO_EVENTO.RESPIRO_VOLANTE_S, r = sorte(a, b);
      D.ativo = null; D.proximo = D.relogio + r; D.cedo = r - c - (r - a) / (b - a) * (d - c);   // quanto antes sai, se ele estiver dirigindo
    },
  };
  return D;
}

/* "à esquerda", para quem está olhando para `frente`. Aviso no headset são duas
   linhas de uns 25 caracteres: título e onde */
export function ladoDe(frente, dx, dz) {
  return setorDe(Math.atan2(frente.x * dz - frente.z * dx, frente.x * dx + frente.z * dz));
}
/* `folga` estreita a frente e o atrás (ou alarga, negativa): é a histerese do aviso */
const setorDe = (a, folga = 0) => Math.abs(a) < 0.6 - folga ? 'à frente' : Math.abs(a) > 2.5 + folga ? 'atrás' : a > 0 ? 'à direita' : 'à esquerda';

/* COMO A CAIXA ASSENTA EM (x, z): inclinada com o terreno e enterrada 3 cm no
   ponto mais alto da pegada. Nivelada, na encosta, o lado de baixo aparecia no
   ar. `folga` é o que ainda sobra debaixo dela no ponto mais baixo; o calço
   desce CALCO abaixo da base e a cobre. A roda de pontos vale para todo giro. */
export const CALCO = 0.12, TOMBO_MAX = Math.tan(15 * Math.PI / 180);
export function apoioDaCaixa(heightAt, x, z, out = {}) {
  const R = 1.06, N = 8;                       // até a quina
  let h = heightAt(x, z), gx = 0, gz = 0;
  for (let i = 0; i < N; i++) { const s = Math.sin(i / N * TAU), c = Math.cos(i / N * TAU), y = heightAt(x + s * R, z + c * R); h += y; gx += y * s; gz += y * c; }
  h /= N + 1; gx *= 2 / (N * R); gz *= 2 / (N * R);
  const g = Math.hypot(gx, gz), k = g > TOMBO_MAX ? TOMBO_MAX / g : 1; gx *= k; gz *= k;
  let hi = -Infinity, lo = Infinity;
  for (let i = 0; i <= N * 2; i++) {           // quinas, e a meia distância
    const r = i === N * 2 ? 0 : i < N ? R : R * 0.55, a = i / N * TAU, dx = Math.sin(a) * r, dz = Math.cos(a) * r, e = heightAt(x + dx, z + dz) - h - gx * dx - gz * dz;
    if (e > hi) hi = e; if (e < lo) lo = e;
  }
  const n = 1 / Math.hypot(gx, 1, gz);
  out.y = h + hi - 0.03; out.nx = -gx * n; out.nz = -gz * n; out.folga = hi - 0.03 - lo; out.tombo = g;
  return out;
}

export function criarEventos(deps) {
  const { player, state, Enemies, heightAt, slopeAt, WATER_LEVEL, Structures, obstaclesNear, retaNoRelevo = null, Estrada = null, lugares = [], atracoes = [],
    Pickups, SFX = {}, lastShotInfo = { t: -99, pos: { x: 0, z: 0 } }, carros = [], semente = 1, avisar = () => {}, calar = () => {}, addScore = () => {},
    frente = () => ({ x: 0, z: -1 }), ocupado = () => false, aprendendo = null, altoDoOlho = 1.6,
    emLuta = () => false,                               // no assalto ao Morro do Vagalume
    /* os da pista: nenhum com a patrulha atrás dele (js/procurado.js) ou com a missão do morro em curso;
       `gente()`: civis e robôs, que o bloqueio não pode tapar */
    procurado = () => false, emMissao = () => false, gente = () => [],
    explodir = null, rastro = null,                     // o avião abatido: o estouro no chão e a fumaça da queda
    naPista = (x, z, tipo, q) => Pickups.spawn({ x, y: heightAt(x, z), z }, tipo, q),   // item grande na faixa (js/voltadapista.js)
    frota = { por: () => null, tirar() {} },           // frota: vida e corpo dos caminhões (js/veiculos.js + cannon)
    ferirJogador = () => {},                            // (dano): o caminhão de evento atropelou quem estava a pé
    meuCarro = null } = deps;                           // () → o carro que o jogador dirige; sem ele, o que está no lugar dele
  const sorte = sorteador(semente ^ 0xE7E9705), combate = diretorDe(player);
  const diretor = criarDiretorDeEventos(sorte);
  /* tronco não conta: atrás de uma árvore sobra ombro dos dois lados */
  const mundo = { Structures, heightAt, retaNoRelevo };

  const pose = () => ({ on: false, x: 0, y: 0, z: 0, yaw: 0 });
  const cena = {
    aviao: { ...pose(), pitch: 0, roll: 0, q: new THREE.Quaternion() }, paraquedas: { ...pose(), abre: 0 }, fumaca: { ...pose(), forca: 0 },
    /* 0 suprimento, 1 posto, 2 carga do comboio. `q` é a pose inteira, a mesma para o desenho e para a bala */
    caixas: [1, 1, 0.78].map(escala => ({ ...pose(), aberta: 0, escala, q: new THREE.Quaternion() })),
    bandeira: { ...pose(), livre: 0 },
    /* a madeira do bloqueio; `quebrou`: segundos desde a batida (0: em pé) */
    barreira: { ...pose(), q: new THREE.Quaternion(), quebrou: 0, vel: 0, vai: 1 },
    carros: Array.from({ length: COMBOIO.CARROS }, () => ({ on: false, position: new V3(), quaternion: new THREE.Quaternion(), giro: 0, aberta: 0, yaw: 0, item: null })),
  };

  const _cima = new V3(0, 1, 0), _n = new V3(), _qy = new THREE.Quaternion(), _apoio = {};
  /* giro em torno do prumo da própria caixa, já tombada para (nx, nz) */
  const girar = (C, nx = 0, nz = 0) => C.q.setFromUnitVectors(_cima, _n.set(nx, Math.sqrt(1 - nx * nx - nz * nz), nz)).multiply(_qy.setFromAxisAngle(_cima, C.yaw));
  const assenta = (x, z) => { apoioDaCaixa(heightAt, x, z, _apoio); return _apoio.tombo <= TOMBO_MAX && _apoio.folga <= CALCO - 0.02; };
  function assentarCaixa(C) { apoioDaCaixa(heightAt, C.x, C.z, _apoio); C.y = _apoio.y; girar(C, C.nx = _apoio.nx, C.nz = _apoio.nz); }

  /* ---------------- o que o jogador vê ---------------- */
  const _olho = new V3(), _p = new V3();
  const olho = () => _olho.set(player.pos.x, player.pos.y + altoDoOlho, player.pos.z);
  const avista = (x, y, z) => { _p.set(x, y, z); return olho().distanceTo(_p) < 420 && linhaLivre(_olho, _p, mundo); };
  const some = (x, y, z, alto = 1.5, minimo = 90) => { const d = Math.hypot(x - player.pos.x, z - player.pos.z); return d > 300 || (d > minimo && !avista(x, y + alto, z)); };
  /* a mão chega lá? Voando, `player.pos` é o chão debaixo do helicóptero, e o prêmio é de quem VAI até o lugar */
  const alcanca = (q, r) => !player.dead && !state.flying && longe(q, player.pos) < r && Math.abs(player.pos.y - q.y) < 3;
  const onde = p => `${Math.max(10, Math.round(longe(p, player.pos) / 10) * 10)} m ${ladoDe(frente(), p.x - player.pos.x, p.z - player.pos.z)}`;

  /* O AVISO NÃO ENVELHECE NA TELA. "40 m à frente" sai quando a frase deixa de ser
     verdade: chegou perto, ou o lugar mudou de lado (quem se vira para olhar já
     leu; o mínimo é para quem estava girando a cabeça quando ele nasceu). E com
     inimigo à vista a menos de 60 m qualquer aviso daqui dura no máximo 2 s.
     No assalto ao morro, o que acontece longe se cala: "CAIXA NO CHÃO, fumaça a 170 m"
     era o maior texto da tela com o chefe atirando e em cima do baú final. */
  let av = null, calma = 0;
  function dizer(html, ms, alvo = null, comLado = false) {
    const d = alvo ? longe(alvo, player.pos) : 0;
    if ((comLado && d < AVISO.PERTO) || (calma && d > AVISO.BRIGA)) return;
    if (alvo && d > AVISO.ATRAS && aFrente(alvo.x, alvo.z) < 0) return;          // quem dirige já passou por ali
    const a = comLado ? angulo(alvo) : 0;
    const este = av = { html, t: 0, fim: ms / 1000, alvo: alvo && { x: alvo.x, z: alvo.z }, chega: d >= AVISO.PERTO, setor: comLado ? setorDe(a) : null, olhar: 0, briga: false };
    avisar(html, ms, { canal: 'evento', vale: () => av === este });   // se esperou a vez, só entra se ainda for verdade
  }
  const angulo = p => { const f = frente(), dx = p.x - player.pos.x, dz = p.z - player.pos.z; return Math.atan2(f.x * dz - f.z * dx, f.x * dx + f.z * dz); };
  function calarAviso() { if (av) { calar(av.html); av = null; } }
  function vigiarAviso(dt, ev) {
    if (!av) return;
    if ((av.t += dt) >= av.fim) { calarAviso(); return; }     // o painel do headset segura no mínimo 2,5 s sozinho
    if ((ev && ev.fim) || (av.chega && longe(av.alvo, player.pos) < AVISO.PERTO)) { calarAviso(); return; }
    if (av.setor && av.t > AVISO.LEITURA_S) { const a = angulo(av.alvo); if (setorDe(a) !== av.setor && setorDe(a, 0.2) !== av.setor && setorDe(a, -0.2) !== av.setor) { calarAviso(); return; } }
    if (!av.briga && ev && (av.olhar -= dt) <= 0) {
      av.olhar = 0.2;
      for (const e of ev.gente) { const p = e.group.position; if (e.alive && longe(p, player.pos) < AVISO.BRIGA && avista(p.x, p.y + 1.4, p.z)) { av.briga = true; break; } }
    }
    if (av.briga && av.t >= AVISO.BRIGA_S) calarAviso();
  }

  /* ---------------- chão que serve ---------------- */
  function andavel(x, z, folga = 0.6) {
    if (Math.abs(x) > 500 || Math.abs(z) > 500) return false;
    if (heightAt.favela && heightAt.favela.dentro(x, z, 8)) return false;      // o morro tem dono
    const y = heightAt(x, z);
    if (y < WATER_LEVEL + 0.6 || slopeAt(x, z) > 0.45) return false;
    for (const o of obstaclesNear(x, z)) if (Math.hypot(o.x - x, o.z - z) < o.r + folga) return false;
    return !corpoEmSolido(_p.set(x, y, z), folga, 1.9, Structures);
  }
  const _abaixo = new V3(0, -1, 0);
  /* nenhum tronco nem pedra na reta: em curva ela corta a beira da pista, e o que tapa de longe é árvore */
  function semTronco(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dz = bz - az, d2 = dx * dx + dz * dz, n = Math.ceil(Math.sqrt(d2) / 2);
    for (let i = 0; i <= n; i++) for (const o of obstaclesNear(ax + dx * i / n, az + dz * i / n)) {
      if (o.bala === false) continue;
      const k = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.z - az) * dz) / d2)), y = ay + (by - ay) * k;
      if (Math.hypot(ax + dx * k - o.x, az + dz * k - o.z) < o.r && !(y < o.y0) && y < (Number.isFinite(o.y1) ? o.y1 : heightAt(o.x, o.z) + 3.4)) return false;
    }
    return true;
  }
  function limpo(x, z) {        // caixa que cai do céu: plano, aberto, sem teto, fora da pista e das construções
    if (!andavel(x, z, 5.5) || !assenta(x, z)) return false;
    const y = heightAt(x, z);
    for (let i = 0; i < 6; i++) if (Math.abs(heightAt(x + Math.cos(i) * 3.5, z + Math.sin(i) * 3.5) - y) > 0.9) return false;
    if (Estrada && Estrada.dentro(x, z, 4)) return false;
    for (const a of atracoes) if (Math.hypot(a.x - x, a.z - z) < 20) return false;      // canhão, cama elástica...: quase tudo sem colisor
    for (const s of Structures.sites || []) if (Math.hypot(s.x - x, s.z - z) < s.r + 9) return false;
    return !(Structures.rayHit(_p.set(x, y + 70, z), _abaixo, 69) < 69);
  }

  /* ---------------- gente emprestada ---------------- */
  const emprestados = new Map();   // soldado → { home, waypoints, ev }
  const livres = () => Enemies.list.filter(e => {
    if (e.plan || emprestados.has(e)) return false;
    const p = e.group.position;
    return !e.alive ? e.deadT > 3 : e.fsm === 'PATRULHA' && longe(p, player.pos) > 110 && some(p.x, p.y, p.z);
  }).sort((a, b) => a.alive - b.alive || longe(b.group.position, player.pos) - longe(a.group.position, player.pos));

  function por(ev, e, p, rumo, ronda) {
    let casa = e.alive ? { home: e.home, waypoints: e.waypoints } : null;
    e.respawn();
    casa = casa || { home: e.home, waypoints: e.waypoints };
    emprestados.set(e, { ...casa, ev });
    e.home = { x: ev.x, z: ev.z };
    e.waypoints = Array.from({ length: 4 }, (_, i) => pontoEmVolta(ev, i / 4 * TAU + e.id, ronda) || { x: p.x, z: p.z });
    e.wpIdx = e.id % 4; e.wpMelhor = undefined; e.olharPara = null; e.burstLeft = 0; e.avisoAte = 0;
    e.group.position.set(p.x, heightAt(p.x, p.z), p.z);
    e.yaw = e.passo.yaw = rumo; e.group.rotation.set(0, rumo, 0);
    ev.gente.push(e);
    ev.nasceram++;
    if (api.nasceu) api.nasceu(e, ev);
  }
  function pontoEmVolta(c, a, [r0, r1]) {
    for (let i = 0; i < 8; i++) {
      const r = sorte(r0, r1), b = a + sorte(-0.5, 0.5), x = c.x + Math.sin(b) * r, z = c.z + Math.cos(b) * r;
      if (andavel(x, z)) return { x, z };
    }
    return null;
  }
  /* um ponto em volta de `c` que o jogador não está vendo (null: agora não há) */
  function escondido(c, r0, r1) {
    for (let i = 0; i < 30; i++) {
      const a = sorte(TAU), r = sorte(r0, r1), x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, d = Math.hypot(x - player.pos.x, z - player.pos.z);
      if (d < 70 || !andavel(x, z)) continue;
      if (d > NASCE_VISTO_M || !avista(x, heightAt(x, z) + 1.5, z)) return { x, z };
    }
    return null;
  }
  /* baixa quem morreu (ou fugiu para longe) e devolve quem sobrou de evento velho */
  let devolverEm = 0;
  function cuidarDaGente(dt) {
    const ev = api.atual;
    if (ev) for (let i = ev.gente.length - 1; i >= 0; i--) {
      const e = ev.gente[i];
      if (e.alive && longe(e.group.position, ev) < 130) continue;
      ev.gente.splice(i, 1); if (!e.alive) ev.mortos++;
    }
    if ((devolverEm -= dt) > 0) return;
    devolverEm = 1;
    for (const [e, a] of emprestados) {
      if (!e.alive) { emprestados.delete(e); continue; }   // renasce sozinho, longe (js/enemies.js)
      if (a.ev === ev || e.fsm !== 'PATRULHA') continue;
      const p = e.group.position;
      if (longe(p, player.pos) < 110 || !some(p.x, p.y, p.z) || longe(a.home, player.pos) < 110) continue;
      e.home = a.home; e.waypoints = a.waypoints; e.wpIdx = 0; e.wpMelhor = undefined;
      p.set(a.home.x, heightAt(a.home.x, a.home.z), a.home.z);
      emprestados.delete(e);
    }
  }

  /* ---------------- prêmio ----------------
     Cai fora da caixa e do caminhão (`evita`), no piso de quem está ali: os itens
     do comboio nasciam dentro da lataria, e na ponte iam todos para o rio. O que
     não for pego entra na bolsa (js/pickups.js, `entregar`). */
  const PTS = 300;
  const entregar = Pickups.entregar || (({ x, y, z, itens, pts }) => { for (const [tipo, q] of itens) Pickups.spawn({ x, y, z }, tipo, q); addScore(pts, false); });   // chão de teste, sem a entrega
  function premiar(titulo, x, y, z, itens) {
    entregar({ fonte: 'evento', x, y, z, itens, pts: PTS, titulo, sub: 'pegue os itens', evita: emCima });
    if (SFX.caixaAbre) SFX.caixaAbre(_p.set(x, y, z));
    api.premios++;
  }
  /* (x, z) está na pegada de alguma coisa do evento, com folga para o item se ver inteiro? */
  function emCima(x, z) {
    for (const C of cena.caixas) if (C.on && Math.hypot(C.x - x, C.z - z) < 1.1 * C.escala + 0.45) return true;
    if (cena.bandeira.on && Math.hypot(cena.bandeira.x - x, cena.bandeira.z - z) < 1.3) return true;
    for (const c of cena.carros) {
      if (!c.on) continue;
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), dx = x - c.position.x, dz = z - c.position.z;
      if (Math.abs(dx * fx + dz * fz) < 3.1 && Math.abs(-dx * fz + dz * fx) < 1.55) return true;
    }
    return false;
  }

  const novo = (tipo, x, z, extra) => ({ tipo, x, z, fase: '', t: 0, desde: 0, gente: [], mortos: 0, nasceram: 0, semJogador: 0, fim: null, d0: Math.hypot(x - player.pos.x, z - player.pos.z), ...extra });
  /* andou para lá: o prazo de quem ignora não vale para quem está a caminho */
  const vemVindo = ev => longe(ev, player.pos) < ev.d0 - 60;
  const mudar = (ev, fase) => { ev.fase = fase; ev.desde = ev.t; };

  /* a tampa abre PARA o jogador ver dentro. A caixa é igual dos dois lados: virar
     180° antes de a tampa subir não se nota (a dobradiça fica em −z dela) */
  function abrir(C, k) {
    if (!C.aberta && (player.pos.x - C.x) * Math.sin(C.yaw) + (player.pos.z - C.z) * Math.cos(C.yaw) < 0) { C.yaw += Math.PI; girar(C, C.nx, C.nz); }
    C.aberta = Math.min(1, C.aberta + k);
  }

  /* ================= O AVIÃO ABATIDO ================= */
  const _eA = new THREE.Euler(0, 0, 0, 'YXZ'), _qa = new THREE.Quaternion(), _oa = new V3(), _da = new V3();
  const poseDoAviao = () => { const A = cena.aviao; A.q.setFromEuler(_eA.set(A.pitch, A.yaw, A.roll, 'YXZ')); };
  /* para o espaço do avião (a frente é +Z, como no desenho) */
  function noAviao(p, out) { _qa.copy(cena.aviao.q).invert(); return out.set(p.x - cena.aviao.x, p.y - cena.aviao.y, p.z - cena.aviao.z).applyQuaternion(_qa); }
  /* reta (d unitário, no espaço do avião) contra a cápsula [a, b] de raio r (Quilez) */
  function retaNaCapsula(o, d, a, b, r) {
    const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2], oax = o.x - a[0], oay = o.y - a[1], oaz = o.z - a[2];
    const baba = bax * bax + bay * bay + baz * baz, bard = bax * d.x + bay * d.y + baz * d.z, baoa = bax * oax + bay * oay + baz * oaz;
    const rdoa = d.x * oax + d.y * oay + d.z * oaz, oaoa = oax * oax + oay * oay + oaz * oaz;
    const A = baba - bard * bard, B = baba * rdoa - baoa * bard, Cc = baba * oaoa - baoa * baoa - r * r * baba;
    let h = B * B - A * Cc;
    if (h < 0 || A < 1e-12) return Infinity;
    let t = (-B - Math.sqrt(h)) / A;
    const y = baoa + t * bard;
    if (!(y > 0 && y < baba)) {
      const cx = y <= 0 ? oax : o.x - b[0], cy = y <= 0 ? oay : o.y - b[1], cz = y <= 0 ? oaz : o.z - b[2];
      const bb = d.x * cx + d.y * cy + d.z * cz, cc = cx * cx + cy * cy + cz * cz - r * r;
      h = bb * bb - cc;
      if (h <= 0) return Infinity;
      t = -bb - Math.sqrt(h);
    }
    return t >= 0 ? t : Infinity;
  }
  const _fx = [0, 0];
  function laje(O, V, lo, hi) {
    if (Math.abs(V) < 1e-9) return O >= lo && O <= hi;
    const t0 = (lo - O) / V, t1 = (hi - O) / V;
    _fx[0] = Math.max(_fx[0], Math.min(t0, t1)); _fx[1] = Math.min(_fx[1], Math.max(t0, t1));
    return _fx[0] <= _fx[1];
  }
  function retaNaFatia(o, d, F) {
    _fx[0] = 0; _fx[1] = Infinity;
    return laje(o.x, d.x, F.x0, F.x1) && laje(o.y, d.y, F.y - F.hy, F.y + F.hy) && laje(o.z, d.z, F.z - F.hz, F.z + F.hz) ? _fx[0] : Infinity;
  }
  /* com o desenho (js/eventosdesenho.js, formaDoAviao): os triângulos dele, dos dois lados */
  let triangulos = null;
  function retaNosTriangulos(T, o, d, max) {
    let best = max;
    for (let i = 0; i < T.length; i += 9) {
      const e1x = T[i + 3] - T[i], e1y = T[i + 4] - T[i + 1], e1z = T[i + 5] - T[i + 2], e2x = T[i + 6] - T[i], e2y = T[i + 7] - T[i + 1], e2z = T[i + 8] - T[i + 2];
      const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) continue;
      const inv = 1 / det, sx = o.x - T[i], sy = o.y - T[i + 1], sz = o.z - T[i + 2], u = (sx * px + sy * py + sz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d.x * qx + d.y * qy + d.z * qz) * inv;
      if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (t >= 0 && t < best) best = t;
    }
    return best < max ? best : Infinity;
  }
  function raioNoAviao(o, d, max) {
    const A = cena.aviao, cx = A.x - o.x, cy = A.y - o.y, cz = A.z - o.z, tc = cx * d.x + cy * d.y + cz * d.z;
    if (cx * cx + cy * cy + cz * cz - tc * tc > 16 * 16 || tc < -16 || tc > max + 16) return Infinity;   // longe da reta
    noAviao(o, _oa); _qa.copy(A.q).invert(); _da.copy(d).applyQuaternion(_qa);
    if (triangulos) return retaNosTriangulos(triangulos, _oa, _da, max);
    let t = Infinity;
    for (const [a, b, r] of CAPSULAS_DO_AVIAO) t = Math.min(t, retaNaCapsula(_oa, _da, a, b, r));
    for (const F of ASA) t = Math.min(t, retaNaFatia(_oa, _da, F));
    return t <= max ? t : Infinity;
  }
  function distanciaAoAviao(p) {
    noAviao(p, _oa);
    let m = Infinity;
    for (const [a, b, r] of CAPSULAS_DO_AVIAO) {
      const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], px = _oa.x - a[0], py = _oa.y - a[1], pz = _oa.z - a[2];
      const u = Math.max(0, Math.min(1, (px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez)));
      m = Math.min(m, Math.hypot(px - ex * u, py - ey * u, pz - ez * u) - r);
    }
    for (const F of ASA) {
      const dx = Math.max(F.x0 - _oa.x, 0, _oa.x - F.x1), dy = Math.max(Math.abs(_oa.y - F.y) - F.hy, 0), dz = Math.max(Math.abs(_oa.z - F.z) - F.hz, 0);
      m = Math.min(m, Math.hypot(dx, dy, dz));
    }
    return Math.max(0, m);
  }
  /* o foguete que estoura perto dele (js/grenades.js, `aoExplodir` no game.js) */
  function explosao(p, kind) {
    const ev = api.atual, A = cena.aviao;
    if (!ev || ev.tipo !== 'suprimento' || !A.on || ev.abatido || ev.caiu || kind !== 'BAZUCA') return false;
    if (distanciaAoAviao(p) > AVIAO.ABATE_M) return false;
    const v = SUPRIMENTO.AVIAO;
    ev.abatido = { vx: ev.dx * v, vz: ev.dz * v, vy: 0, lado: sorte() < 0.5 ? -1 : 1, fumo: 0 };
    ev.carga = ev.fase === 'aviao';                 // a caixa ainda não tinha saído
    return true;
  }
  /* a queda: a caixa que estava a bordo cai onde ele cair (perto dali, num chão que a receba) */
  function ondeCaiACarga(x, z) {
    for (const r of [0, 6, 12, 18, 24]) for (let i = 0; i < (r ? 10 : 1); i++) {
      const a = i / 10 * TAU, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (limpo(px, pz)) return { x: px, z: pz };
    }
    for (const r of [0, 6, 12, 18, 24]) for (let i = 0; i < (r ? 10 : 1); i++) {
      const a = i / 10 * TAU, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (andavel(px, pz, 1.5) && assenta(px, pz)) return { x: px, z: pz };
    }
    return null;
  }
  function cair(ev, dt) {
    const A = cena.aviao, B = ev.abatido, k = Math.exp(-AVIAO.ARRASTO * dt);
    B.vx *= k; B.vz *= k; B.vy -= 9.8 * AVIAO.PESO * dt;
    A.x += B.vx * dt; A.y += B.vy * dt; A.z += B.vz * dt;
    A.pitch = Math.atan2(-B.vy, Math.hypot(B.vx, B.vz)); A.roll += AVIAO.ROLA * B.lado * dt; poseDoAviao();
    if ((B.fumo -= dt) <= 0 && rastro) { B.fumo = 0.05; rastro(_p.set(A.x, A.y + 0.8, A.z)); }
    const chao = heightAt(A.x, A.z);
    if (A.y - 1.2 > Math.max(chao, WATER_LEVEL)) return;
    /* no chão: o estouro, e a caixa de bordo assenta onde ele caiu */
    A.on = false; ev.abatido = null; ev.caiu = true;
    if (explodir) explodir(_p.set(A.x, Math.max(chao, WATER_LEVEL) + 0.6, A.z), 'VEICULO');
    if (!ev.carga) return;
    ev.carga = false;
    const C = cena.caixas[0], F = cena.fumaca, lugar = ondeCaiACarga(A.x, A.z);
    if (!lugar) { ev.fim = 'perdido'; dizer('AVIÃO ABATIDO<small>a carga se perdeu</small>', 3500); return; }
    ev.x = lugar.x; ev.z = lugar.z; ev.y = heightAt(lugar.x, lugar.z);
    C.on = true; C.aberta = 0; C.x = ev.x; C.z = ev.z; C.yaw = A.yaw; assentarCaixa(C);
    F.on = true; F.forca = 0; F.x = ev.x; F.z = ev.z; F.y = ev.y;
    mudar(ev, 'chao'); ev.faltam = SUPRIMENTO.GUARDAS;
    dizer(`AVIÃO ABATIDO<small>a carga caiu a ${onde(ev)}</small>`, 4500, ev, true);
  }

  /* ================= SUPRIMENTO ================= */
  const suprimento = {
    iniciar() {
      const gente = livres();
      if (gente.length < 2) return null;
      const P = player.pos, f = frente(), pista = Estrada ? pistaPerto(P) : null;
      let melhor = null, nota = -9;
      for (let i = 0, bons = 0; i < 70 && bons < 8; i++) {       // oito lugares que servem já dão escolha; os 70 custavam um quadro do headset
        const a = sorte(TAU), r = sorte(SUPRIMENTO.PERTO, SUPRIMENTO.LONGE), x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
        if (!(aFrente(x, z) > 40) || !limpo(x, z)) continue;
        bons++;
        let n = sorte(0.4) + 0.3 * (Math.sin(a) * f.x + Math.cos(a) * f.z);
        if (avista(x, heightAt(x, z) + 9, z)) n += 1;                                  // a fumaça se vê daqui
        if (pista) n += 0.5 * (longe(P, pista) - Math.hypot(x - pista.x, z - pista.z)) / r;   // puxa para a pista
        if (n > nota) { nota = n; melhor = { x, z }; }
      }
      if (!melhor) return null;
      const ev = novo('suprimento', melhor.x, melhor.z, { y: heightAt(melhor.x, melhor.z) });
      /* o avião cruza de lado, para se ver passar, e entra e sai além da névoa */
      const l = longe(ev, P), sx = (ev.x - P.x) / l, sz = (ev.z - P.z) / l, m = sorte() < 0.5 ? 1 : -1;
      ev.dx = -sz * m; ev.dz = sx * m; ev.yaw = Math.atan2(ev.dx, ev.dz); ev.alto = ev.y + SUPRIMENTO.ALTO;
      ev.u = -430;
      mudar(ev, 'aviao');
      dizer(`SUPRIMENTO NO AR<small>${onde(ev)}</small>`, 4500, ev, true);
      return ev;
    },
    passo(ev, dt) {
      const { aviao: A, paraquedas: Q, fumaca: F } = cena, C = cena.caixas[0], P = player.pos;
      if (ev.abatido) cair(ev, dt);
      else if (ev.u < 470 && !ev.caiu) {
        ev.u += SUPRIMENTO.AVIAO * dt;
        A.on = true; A.x = ev.x + ev.dx * ev.u; A.z = ev.z + ev.dz * ev.u; A.y = ev.alto; A.yaw = ev.yaw;
        A.pitch = 0; A.roll = Math.sin(ev.t * 0.7) * 0.03; poseDoAviao();
        ev.som = (ev.som || 0) - dt;
        if (ev.som <= 0 && SFX.aviao) { ev.som = 0.5; SFX.aviao(_p.set(A.x, A.y, A.z)); }
      } else A.on = false;
      if (ev.fase === 'aviao' && !ev.abatido && !ev.caiu && ev.u >= -16) {
        mudar(ev, 'caindo');
        ev.faltam = SUPRIMENTO.GUARDAS;
      }
      /* os guardas vêm a pé de algum canto que não se vê daqui; se não há canto, tentam de novo */
      if (ev.faltam > 0 && ev.fase !== 'aviao' && !ev.fim && (ev.procura = (ev.procura || 0) - dt) <= 0) {
        ev.procura = 0.4;
        const e = livres()[0], p = e && escondido(ev, 24, 60 + (ev.t - ev.desde) * 3);
        if (p) { por(ev, e, p, Math.atan2(ev.x - p.x, ev.z - p.z), [3.5, 8]); ev.faltam--; }
      }
      if (ev.fase === 'caindo') {
        const q = ev.t - ev.desde, solta = Math.min(q, 1.1), y = ev.alto - 2.5 - 4.2 * solta * solta - Math.max(0, q - 1.1) * SUPRIMENTO.DESCE, k = 16 * Math.exp(-q * 1.4);
        C.on = true; C.aberta = 0; C.x = ev.x - ev.dx * k; C.z = ev.z - ev.dz * k; C.y = Math.max(ev.y, y); C.yaw = ev.yaw; girar(C);
        Q.on = q > 0.5; Q.abre = Math.min(1, Math.max(0, (q - 0.5) / 0.9)); Q.x = C.x; Q.y = C.y; Q.z = C.z; Q.yaw = ev.yaw;
        if (y <= ev.y) {
          C.x = ev.x; C.z = ev.z; assentarCaixa(C); mudar(ev, 'chao');
          F.on = true; F.forca = 0; F.x = ev.x; F.z = ev.z; F.y = ev.y;
          dizer(`CAIXA NO CHÃO<small>fumaça a ${onde(ev)}</small>`, 4500, ev, true);
        }
      }
      if (ev.fase === 'chao') {
        F.forca = Math.min(1, F.forca + dt / 3);
        if (alcanca(ev, SUPRIMENTO.ABRE)) { mudar(ev, 'abrindo'); if (SFX.uiToggle) SFX.uiToggle(); }
        else if (ev.t - ev.desde > SUPRIMENTO.ESPERA_S * (vemVindo(ev) ? 2 : 1) && longe(ev, P) > 45) ev.fim = 'ignorado';
      }
      if (ev.fase === 'abrindo') {
        abrir(C, dt / 0.7);
        if (C.aberta >= 1) {
          premiar('SUPRIMENTO ABERTO', ev.x, ev.y, ev.z, [[(player.armor || 0) >= 100 ? 'colete3' : 'colete2'], ['ammo', 2], ['med', 1], ['nade', 1]]);
          ev.fim = 'ganhou';
        }
      }
      if (ev.fim) C.sobra = true;
    },
  };

  /* ================= COMBOIO ================= */
  const _f = new V3(), _u = new V3(), _r = new V3(), _m = new THREE.Matrix4();
  /* QUEM DIRIGE NÃO VOLTA: o que nasce para trás dele avisa e some. Metros à frente (negativo: ficou
     para trás); a pé, ou com o carro quase parado, tudo está à frente */
  const correndo = () => state.driving && Math.hypot(volante.vx, volante.vz) > 5;
  const aFrente = (x, z) => correndo() ? ((x - player.pos.x) * volante.vx + (z - player.pos.z) * volante.vz) / Math.hypot(volante.vx, volante.vz) : Infinity;
  function pistaPerto(P) {
    let melhor = null, d = Infinity;
    for (let s = 0; s < Estrada.comprimento; s += 25) { const q = Estrada.pontoEm(s), e = longe(q, P); if (e < d) { d = e; melhor = q; q.s = s; q.d = e; } }
    return melhor;
  }
  /* centro da faixa a `s` metros, indo para `dir` (mão direita) */
  function faixa(s, dir) {
    const q = Estrada.pontoEm(s), tx = q.tx * dir, tz = q.tz * dir;
    return { x: q.x - tz * COMBOIO.FAIXA, z: q.z + tx * COMBOIO.FAIXA, tx, tz, y: q.y };
  }
  /* em cima da ponte vale o tabuleiro; no resto, o chão que a roda pisa */
  const alturaNaPista = (x, z) => { const h = heightAt(x, z), q = Estrada.em(x, z); return q && q.vao ? Math.max(h, q.y) : h; };
  function assentar(c, s, dir) {
    const a = faixa(s + 1.5 * dir, dir), b = faixa(s - 1.5 * dir, dir), m = faixa(s, dir);
    apoiar(c, m.x, m.z, m.tx, m.tz, a, b);
  }
  /* parado em (x, z), de frente para (fx, fz), fora ou dentro da pista */
  const pousar = (c, x, z, fx, fz) => { apoiar(c, x, z, fx, fz, { x: x + fx * 1.5, z: z + fz * 1.5 }, { x: x - fx * 1.5, z: z - fz * 1.5 }); c.yaw = Math.atan2(fx, fz); };
  function apoiar(c, x, z, tx, tz, a, b) {
    _f.set(a.x - b.x, alturaNaPista(a.x, a.z) - alturaNaPista(b.x, b.z), a.z - b.z).normalize();
    const e = alturaNaPista(x - tz * 0.8, z + tx * 0.8), d = alturaNaPista(x + tz * 0.8, z - tx * 0.8);
    _r.set(-tz * 1.6, e - d, tx * 1.6).normalize();     // direita de quem dirige
    _u.crossVectors(_r, _f).normalize(); _r.crossVectors(_f, _u);
    c.position.set(x, alturaNaPista(x, z) + 0.554, z);
    c.quaternion.setFromRotationMatrix(_m.makeBasis(_f, _u, _r));
  }
  /* a rota inteira é assentada uma vez, na saída: andando, só se interpola (a
     consulta da pista cria objeto, e por quadro nada pode ser criado) */
  const PASSO_ROTA = 2;
  function tracar(s0, dir, metros) {
    const n = Math.ceil(metros / PASSO_ROTA) + 1, R = new Float32Array(n * 7);
    for (let i = 0; i < n; i++) tracarEm(R, i, s0 + dir * i * PASSO_ROTA, dir);
    return R;
  }
  const _c = { position: new V3(), quaternion: new THREE.Quaternion() };
  function tracarEm(R, i, s, dir) { assentar(_c, s, dir); _c.position.toArray(R, i * 7); _c.quaternion.toArray(R, i * 7 + 3); }
  const _q2 = new THREE.Quaternion();
  /* `lado`: m para a direita da faixa (o desvio da fuga); a altura segue o relevo de lá, menos na ponte */
  function porNaRota(c, R, u, lado = 0) {
    const n = R.length / 7, k = Math.max(0, Math.min(n - 1.001, u / PASSO_ROTA)), i = Math.floor(k), t = k - i, a = i * 7, b = a + 7;
    c.position.set(R[a] + (R[b] - R[a]) * t, R[a + 1] + (R[b + 1] - R[a + 1]) * t, R[a + 2] + (R[b + 2] - R[a + 2]) * t);
    c.quaternion.fromArray(R, a + 3).slerp(_q2.fromArray(R, b + 3), t);
    _f.set(1, 0, 0).applyQuaternion(c.quaternion); c.yaw = Math.atan2(_f.x, _f.z);
    if (lado) {
      const x = c.position.x, z = c.position.z, rx = -Math.cos(c.yaw) * lado, rz = Math.sin(c.yaw) * lado, dy = heightAt(x + rx, z + rz) - heightAt(x, z);
      c.position.x += rx; c.position.z += rz; if (Math.abs(dy) < 0.4) c.position.y += dy;
    }
  }
  /* o para-choque de trás do último caminhão, onde fica a carga */
  const traseira = c => _p.set(c.position.x - Math.sin(c.yaw) * 3.3, c.position.y - 0.5, c.position.z - Math.cos(c.yaw) * 3.3);
  /* a carga vai no estrado do último: a pose é daqui, e o desenho e a bala a leem */
  const _noEstrado = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), -Math.PI / 2);
  function porCarga() {
    const c = cena.carros[cena.carros.length - 1], G = cena.caixas[2];
    G.on = c.on; if (!c.on) return;
    _f.set(-3.02, 0.12, 0).applyQuaternion(c.quaternion).add(c.position);
    G.x = _f.x; G.y = _f.y; G.z = _f.z; G.q.copy(c.quaternion).multiply(_noEstrado); G.aberta = c.aberta;
  }
  const FILA = (COMBOIO.CARROS - 1) * COMBOIO.VAO;
  const comboio = {
    iniciar() {
      if (!Estrada || cena.carros.some(c => c.on)) return null;
      const perto = pistaPerto(player.pos);
      if (perto.d > COMBOIO.PISTA_ATE || livres().length < 3) return null;
      const L = Estrada.comprimento, dif = (a, b) => ((a - b + L * 1.5) % L) - L / 2;
      const vai = correndo() ? Math.sign(volante.vx * perto.tx + volante.vz * perto.tz) || 1 : 0;
      const parada = Estrada.paradas.filter(p => p.tipo !== 'mirante').map(p => ({ s: p.s, d: Math.abs(dif(p.s, perto.s)), u: dif(p.s, perto.s) }))
        .filter(p => !vai || (p.u * vai > COMBOIO.ADIANTE[0] && aFrente(faixa(p.s, 1).x, faixa(p.s, 1).z) > 0)).sort((a, b) => a.d - b.d)[0];
      const alvo = parada && parada.d < (vai ? COMBOIO.ADIANTE[1] : 260) ? parada.s : perto.s + vai * COMBOIO.ADIANTE[0];
      { const q = faixa(alvo, 1); if (!(aFrente(q.x, q.z) > 0)) return null; }
      const acaso = sorte() < 0.5 ? 1 : -1, de = vai ? -vai : acaso;          // para quem dirige ele vem de frente, na outra mão
      for (const dir of [de, -de]) for (let r = 180; r <= 700; r += 40) {
        const s = alvo - dir * r;
        if (Math.abs(dif(s, perto.s)) < 60) continue;
        const oculto = cena.carros.every((_, i) => { const q = faixa(s - dir * i * COMBOIO.VAO, dir); return some(q.x, q.y, q.z, 2.2, 130); });
        if (!oculto) continue;
        const q = faixa(alvo, dir), ev = novo('comboio', q.x, q.z, { rota: tracar(s - dir * FILA, dir, FILA + r + 520), u: FILA, v: COMBOIO.VEL, resta: r, preso: 0, visto: 0, desceu: 0, tiroVisto: lastShotInfo.t });
        cena.carros.forEach((c, i) => {
          c.on = true; c.giro = 0; c.aberta = 0; c.alerta = false;
          porNaRota(c, ev.rota, ev.u - i * COMBOIO.VAO);
          c.item = frota.por(i, c, () => { c.on = false; });
          c.vida0 = c.item ? c.item.vida : 0;
        });
        mudar(ev, 'indo');
        /* "vai parar a 160 m à esquerda" não cabe na linha do headset (859 px de 824): o verbo vai no título */
        if (longe(ev, player.pos) < 60) dizer('COMBOIO NA PISTA<small>vem para cá</small>', 4500);
        else dizer(`COMBOIO VAI PARAR<small>a ${onde(ev)}</small>`, 4500, ev, true);
        return ev;
      }
      return null;
    },
    passo(ev, dt) {
      const cs = cena.carros, P = player.pos, ultimo = cs[cs.length - 1];
      let vivos = 0, d = Infinity, feriu = false, tiro = false, todosSomem = ev.fase === 'embora', primeiro = null;
      const novoTiro = lastShotInfo.t > ev.tiroVisto;
      for (const c of cs) {
        if (!c.on) { feriu = true; continue; }
        vivos++; primeiro = primeiro || c; d = Math.min(d, longe(c.position, P));
        if (c.item && c.item.vida < c.vida0) feriu = true;
        if (novoTiro && longe(c.position, lastShotInfo.pos) < COMBOIO.OUVE_TIRO) tiro = true;
        if (todosSomem && !some(c.position.x, c.position.y, c.position.z, 1.6, 150)) todosSomem = false;
      }
      if (ev.fase !== 'briga') {
        const freio = ev.fase === 'indo' ? Math.max(0, ev.resta) : Infinity;
        let quer = ev.fase === 'parado' ? 0 : Math.min(COMBOIO.VEL, Math.sqrt(2 * 2.2 * freio));
        /* quem está na faixa do primeiro, pela rota e de lataria a lataria (js/frentedocaminhao.js): para a tempo, e a batida que
           não deu para evitar tira velocidade dele também */
        const na = cs[0].on ? adiante(ev.rota, ev.u, 0, ev.v) : null, barra = na && na.lim < 0.5;
        if (na) { quer = Math.min(quer, na.lim); ev.v = bater(ev.v, na, state.gameTime, batidas, atropelou); }
        if (barra) { quer = 0; ev.preso += dt; } else ev.preso = 0;
        ev.v += Math.max(-7 * dt, Math.min(2.4 * dt, quer - ev.v));
        if (ev.fase === 'indo' && (ev.resta < 0.4 || (ev.v < 0.15 && ev.resta < 2))) { mudar(ev, 'parado'); ev.v = 0; }
        if (ev.fase === 'parado' && ev.t - ev.desde > COMBOIO.PARADA_S) mudar(ev, 'embora');
        /* atacado? */
        ev.tiroVisto = lastShotInfo.t;
        ev.visto = d < COMBOIO.PERCEBE && !player.dead && !state.flying && !combate.emGraca ? ev.visto + dt : 0;
        /* quem só cruza com ele fica até 3,2 s a menos de 22 m a 50 km/h; quem passa por ele parado, 4,4 s a 60 */
        if (feriu || tiro || ev.visto > (correndo() ? COMBOIO.PASSA_S : COMBOIO.NOTA_S) || (ev.preso > 4 && d < 60)) {
          mudar(ev, 'briga');
          dizer('COMBOIO PAROU<small>carga no último carro</small>', d < AVISO.BRIGA ? AVISO.BRIGA_S * 1000 : 3500, ultimo.position);
        } else if (todosSomem) ev.fim = 'ignorado';
        else if (ev.preso > 60) ev.fim = 'ignorado';
      } else {
        ev.v = Math.max(0, ev.v - 6 * dt);
        /* descem um a um, pelo lado que o caminhão esconde do jogador */
        if (ev.v === 0 && ev.desceu < COMBOIO.SOLDADOS && ev.t - (ev.ultimaDescida || 0) > 0.45 && vivos) {
          ev.ultimaDescida = ev.t;
          const e = livres()[0], de = cs.filter(k => k.on), c = de[ev.desceu % de.length];
          ev.x = c.position.x; ev.z = c.position.z;
          const p = e && ladoCoberto(c, ev.desceu);
          ev.desceu = e ? ev.desceu + 1 : COMBOIO.SOLDADOS;
          if (p) {
            por(ev, e, p, Math.atan2(P.x - p.x, P.z - p.z), [4, 9]);
            e.fsm = 'ALERTA'; e.lastKnown.copy(P); e.alertT = state.gameTime; e.chegouEm = 0;
          }
        }
        if (!ev.limpou && ev.desceu >= COMBOIO.SOLDADOS && !ev.gente.length) {
          ev.limpou = true; mudar(ev, 'briga');
          dizer('COMBOIO DOMINADO<small>carga no último carro</small>', 4000, ultimo.position);
        }
        for (const e of ev.gente) d = Math.min(d, longe(e.group.position, P) + 50);
        ev.semJogador = d > 170 ? ev.semJogador + dt : 0;
        if (ev.semJogador > 30 || (ev.limpou && ev.t - ev.desde > 120 && longe(ev, P) > 60)) ev.fim = 'largado';
      }
      if (ev.v > 0) {
        ev.u += ev.v * dt; ev.resta -= ev.v * dt;
        for (let i = 0; i < cs.length; i++) if (cs[i].on) { porNaRota(cs[i], ev.rota, ev.u - i * COMBOIO.VAO); cs[i].giro += ev.v * dt / 0.46; }
        const m = primeiro || cs[0]; ev.x = m.position.x; ev.z = m.position.z;
        if (ev.u > (ev.rota.length / 7 - 2) * PASSO_ROTA) ev.fim = 'ignorado';
      } else { ev.x = ultimo.position.x; ev.z = ultimo.position.z; }
      /* parado na faixa (a parada dele, a briga, ou preso atrás de alguém): os três com o pisca-alerta, na regra do trânsito */
      ev.quieto = ev.v < TRANSITO.ALERTA_MS ? (ev.quieto || 0) + dt : 0;
      for (const c of cs) c.alerta = c.on && ev.quieto > TRANSITO.ALERTA_S;
      ev.som = (ev.som || 0) - dt;
      if (ev.som <= 0 && ev.v > 1 && SFX.motorLonge) { ev.som = 0.45; SFX.motorLonge(cs[1].position); }
      /* a carga: chegar atrás do último, ou explodi-lo */
      if (ev.v < 0.2 && !ev.pagou) {
        const q = traseira(ultimo);
        if (!ultimo.on || alcanca(q, COMBOIO.CARGA) || ultimo.aberta > 0) {
          if (ultimo.on && ev.fase !== 'briga') { mudar(ev, 'briga'); return; }
          ultimo.aberta = Math.min(1, ultimo.aberta + dt / 0.6);
          if (ultimo.aberta >= 1) {
            ev.pagou = true;
            /* 1,4 m atrás do para-choque: ali já é chão livre */
            const x = q.x - Math.sin(ultimo.yaw) * 1.4, z = q.z - Math.cos(ultimo.yaw) * 1.4;
            premiar('CARGA DO COMBOIO', x, alturaNaPista(x, z), z, [['colete3'], ['ammo', 2], ['ammo', 1], ['med', 2], ['nade', 2]]);
            ev.fim = 'ganhou';
          }
        }
      }
    },
  };
  /* QUEM ESTÁ NA FAIXA DO CAMINHÃO que está em `u` da rota `R`, `lado` m à direita dela, a `v` m/s: o jogador a pé e os
     carros (o do jogador conta como dele), pela rota, de lataria a lataria (js/frentedocaminhao.js). Olhava 13 m em linha
     reta: na curva a reta sai da pista, e a 16 m/s a freada pede 21 m */
  const _cands = Array.from({ length: 64 }, () => ({})), _naFaixa = {}, batidas = new Map();
  function adiante(R, u, lado, v, ate = Math.min(120, alcance(v, -30)), out = _naFaixa) {
    let n = 0;
    if (!state.flying && !state.driving && !player.dead) candidatoDeGente(_cands[n++], player.pos, player.radius || 0.42, player.vel, 'pe', player);
    for (const k of carros) {
      if (k.destruido || n >= _cands.length) continue;
      const p = k.group.position, dele = state.driving && (meuCarro ? k === meuCarro() : Math.abs(p.x - player.pos.x) + Math.abs(p.z - player.pos.z) < 1);
      candidatoDoCarro(_cands[n++], k, dele ? 'jogador' : 'carro');
    }
    return naFaixa(R, u, lado, ate, _cands, n, v, out);
  }
  const atropelou = (dano, d) => { if (d.ref === player) ferirJogador(dano); };
  function ladoCoberto(c, i) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), dx = player.pos.x - c.position.x, dz = player.pos.z - c.position.z;
    const m = dx * -fz + dz * fx > 0 ? -1 : 1;           // o lado oposto ao jogador
    for (const l of [m, -m]) for (const u of [i % 2 ? -1.2 : 1, -3.4, 0, 3.2]) for (const r of [2, 2.8, 3.8]) {
      const x = c.position.x + fx * u - fz * l * r, z = c.position.z + fz * u + fx * l * r;
      if (Math.abs(heightAt(x, z) - c.position.y) < 1.8 && andavel(x, z, 0.45)) return { x, z };
    }
    return null;
  }

  /* ================= POSTO TOMADO ================= */
  const invasao = {
    iniciar() {
      if (cena.bandeira.on) return null;
      const gente = livres();
      if (gente.length < 3) return null;
      const P = player.pos;
      const ops = lugares.filter(l => INVASAO.TIPOS.includes(l.tipo)).map(l => ({ l, d: longe(l, P) + (l === api.ultimoPosto ? 200 : 0) }))
        .filter(({ l, d }) => d > INVASAO.PERTO && d < INVASAO.LONGE && aFrente(l.x, l.z) > 0).sort((a, b) => a.d - b.d);
      for (const { l } of ops) {
        const [fx, fz] = FRENTE[l.frente] || FRENTE.S, prof = fx ? l.hx : l.hz, larg = fx ? l.hz : l.hx;
        let mastro = null;
        for (let i = 0; i < 40 && !mastro; i++) {       // no pátio, à vista da pista
          const u = prof - 2 - (i % 5) * 1.2, w = (i % 2 ? 1 : -1) * Math.floor(i / 10 + 1) * larg * 0.22, x = l.x + fx * u - fz * w, z = l.z + fz * u + fx * w;
          if (andavel(x, z, 1.6) && andavel(x - fx * 2.4, z - fz * 2.4, 1.3) && assenta(x - fx * 2.4, z - fz * 2.4)) mastro = { x, z };
        }
        if (!mastro) continue;
        const ev = novo('invasao', l.x, l.z, { lugar: l, nome: NOME_DO_LUGAR[l.tipo] });
        const area = [2, Math.max(l.hx, l.hz) * 0.8];
        for (const e of gente) {
          if (ev.gente.length >= INVASAO.GENTE) break;
          let p = null;
          for (let i = 0; i < 12 && !p; i++) {
            const x = l.x + sorte(-1, 1) * (l.hx - 2), z = l.z + sorte(-1, 1) * (l.hz - 2);
            if (andavel(x, z) && some(x, heightAt(x, z), z, 1.5, 80) || (longe({ x, z }, P) > NASCE_VISTO_M && andavel(x, z))) p = { x, z };
          }
          if (p) por(ev, e, p, sorte(TAU), area);
        }
        if (ev.gente.length < 3) { for (const e of ev.gente) emprestados.get(e).ev = null; continue; }
        const B = cena.bandeira, C = cena.caixas[1];
        B.on = true; B.livre = 0; B.x = mastro.x; B.z = mastro.z; B.y = heightAt(B.x, B.z); B.yaw = Math.atan2(fx, fz);
        C.on = true; C.aberta = 0; C.sobra = false; C.x = mastro.x - fx * 2.4; C.z = mastro.z - fz * 2.4; C.yaw = B.yaw; assentarCaixa(C);
        api.ultimoPosto = l;
        mudar(ev, 'tomado');
        dizer(`${ev.nome} INVADID${/A$|E$/.test(ev.nome) ? 'A' : 'O'}<small>${onde(l)}</small>`, 4500, l, true);
        return ev;
      }
      return null;
    },
    passo(ev, dt) {
      const P = player.pos, d = longe(ev, P), B = cena.bandeira, C = cena.caixas[1];
      if (d < 70 || vemVindo(ev)) ev.chegou = true;
      if (ev.fase === 'tomado') {
        if (!ev.gente.length) {
          if (!ev.mortos) { ev.fim = 'ignorado'; return; }
          mudar(ev, 'livre');
          api.seguro = { x: ev.x, z: ev.z, ate: diretor.relogio + INVASAO.SEGURO_S, avisou: false };
          dizer(`${ev.nome} LIVRE<small>caixa junto da bandeira</small>`, 5000, C);
        } else {
          ev.semJogador = d > 200 ? ev.semJogador + dt : 0;
          if (!ev.chegou ? ev.t > INVASAO.ESPERA_S : ev.semJogador > 40) ev.fim = 'ignorado';
        }
        return;
      }
      B.livre = Math.min(1, B.livre + dt / 1.5); abrir(C, dt / 0.8);
      if (alcanca(C, 3.2)) {
        premiar('CAIXA DO INVASOR', C.x, C.y, C.z, [['colete3'], ['ammo', 2], ['med', 2], ['nade', 1]]);
        ev.fim = 'ganhou';
      } else if (ev.t - ev.desde > 120 && d > 60) ev.fim = 'largado';
    },
  };

  /* ---------------- lugar seguro ----------------
     Quem limpou fica com o lugar: ali dentro ninguém o percebe por um tempo (a
     mesma graça de quem acaba de nascer, js/mente.js). Atirar de dentro
     denuncia: é abrigo, não guarita. */
  function abrigo() {
    const S = api.seguro;
    if (!S) return;
    if (diretor.relogio > S.ate) { api.seguro = null; api.abrigado = false; return; }
    api.abrigado = longe(S, player.pos) < INVASAO.SEGURO_M && !combate.atacantes && state.gameTime - lastShotInfo.t > 12;
    if (api.abrigado) combate.graca(0.5);
    if (api.abrigado && !api.atual && !S.avisou) { S.avisou = true; dizer('LUGAR SEGURO<small>até você atirar</small>', 3500); }
  }

  /* ---------------- sobras: só saem de cena sem ninguém ver ---------------- */
  const tentar = tipo => !!api.comecar(tipo);
  let sobraEm = 0;
  function varrer(dt) {
    if ((sobraEm -= dt) > 0) return;
    sobraEm = 0.7;
    const ev = api.atual, tipo = ev && ev.tipo;
    if (tipo !== 'suprimento') {
      const C = cena.caixas[0], F = cena.fumaca;
      cena.aviao.on = false;
      if (C.on && some(C.x, C.y, C.z, 0.8, 60)) C.on = false;
      if (F.on && (!C.on || F.forca <= 0)) F.on = false;
    }
    const M = cena.barreira;
    if (tipo !== 'bloqueio' && M.on && some(M.x, M.y, M.z, 1, 60)) M.on = false;
    if (tipo !== 'comboio' && !VOLANTE.includes(tipo)) for (const c of cena.carros) if (c.on && some(c.position.x, c.position.y, c.position.z, 1.2, 80)) c.on = false;
    for (const c of cena.carros) if (!c.on && c.item) { frota.tirar(c.item); c.item = null; }
    if (tipo !== 'invasao' && !api.seguro) for (const k of [cena.bandeira, cena.caixas[1]]) if (k.on && some(k.x, k.y, k.z, 2, 60)) k.on = false;
  }

  /* o corpo não entra em caixa nem em caminhão */
  function empurrar(p, r) {
    for (let i = 0; i < 2; i++) {
      const C = cena.caixas[i];
      if (!C.on || Math.abs(p.y - C.y) >= 1.2) continue;
      const dx = p.x - C.x, dz = p.z - C.z, d = Math.hypot(dx, dz), m = 0.95 + r;
      if (d < m && d > 1e-4) { p.x = C.x + dx / d * m; p.z = C.z + dz / d * m; }
    }
    for (const c of cena.carros) if (c.on && Math.abs(p.y - c.position.y) <= 2.6) foraDaCaixa(p, c.position.x, c.position.z, c.yaw, 2.5 + r, 1.05 + r);
    const M = cena.barreira;
    if (M.on && !M.quebrou && Math.abs(p.y - M.y) < BLOQUEIO.ALTO) foraDaCaixa(p, M.x, M.z, M.yaw, 0.12 + r, BLOQUEIO.LARGO / 2 + r);
  }
  function foraDaCaixa(p, x, z, yaw, a, b) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), dx = p.x - x, dz = p.z - z, u = dx * fx + dz * fz, w = -dx * fz + dz * fx;
    if (Math.abs(u) >= a || Math.abs(w) >= b) return;
    if (a - Math.abs(u) < b - Math.abs(w)) { const k = Math.sign(u || 1) * a - u; p.x += fx * k; p.z += fz * k; }
    else { const k = Math.sign(w || 1) * b - w; p.x -= fz * k; p.z += fx * k; }
  }

  /* bala e visada: as caixas do chão e a carga (os caminhões entram pela frota),
     na pose do desenho: alinhada aos eixos, a bala parava a 20 cm da chapa */
  const MEIO = 0.77, ALTO = 1.13, _ol = new V3(), _dl = new V3(), _qi = new THREE.Quaternion();
  function raio(o, d, max) {
    let best = Math.min(max, doVolante.raio(o, d, max));
    for (const C of cena.caixas) {
      if (!C.on) continue;
      let a = 0, b = best;
      _qi.copy(C.q).invert(); _ol.set(o.x - C.x, o.y - C.y, o.z - C.z).applyQuaternion(_qi); _dl.copy(d).applyQuaternion(_qi);
      for (let k = 0; k < 3 && a <= b; k++) {
        const O = _ol.getComponent(k), V = _dl.getComponent(k), lo = (k === 1 ? 0 : -MEIO) * C.escala, hi = (k === 1 ? ALTO : MEIO) * C.escala;
        if (Math.abs(V) < 1e-9) { if (O < lo || O > hi) a = Infinity; continue; }
        const t0 = (lo - O) / V, t1 = (hi - O) / V;
        a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1));
      }
      if (a <= b && a < best) best = a;
    }
    if (cena.aviao.on) best = Math.min(best, raioNoAviao(o, d, best));
    return best < max ? best : Infinity;
  }

  const _a = new V3();
  function segmento(a, b) {
    _a.set(b.x - a.x, b.y - a.y, b.z - a.z);
    const L = _a.length();
    return L > 1e-4 && raio(a, _a.multiplyScalar(1 / L), L) < L;
  }

  /* a marca do evento no radar: losango vermelho que pulsa; verde quando é só buscar */
  function pintar(ctx, C, alcance, yaw, t) {
    const ev = api.atual;
    if (!ev || ev.fase === 'aviao' || ev.fase === 'saindo') return;   // ainda sem lugar: o losango saía em cima do jogador
    let x = (ev.x - player.pos.x) / alcance * C, y = (ev.z - player.pos.z) / alcance * C;
    const d = Math.hypot(x, y), max = C * 0.8;
    if (d > max) { x *= max / d; y *= max / d; }
    const r = 7 + 1.6 * Math.sin(t * 5);
    ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw);
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.8, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.8, 0); ctx.closePath();
    ctx.fillStyle = ev.fase === 'livre' || ev.limpou ? '#46e07a' : '#ff4a36'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 1.6;
    ctx.fill(); ctx.stroke(); ctx.restore();
  }

  /* carro parado (o de quem dirige está longe), civil ou robô a menos de `r` de (x, z) */
  function estorvo(x, z, r) {
    for (const v of carros) if (!v.destruido && Math.hypot(v.group.position.x - x, v.group.position.z - z) < r) return true;
    for (const e of gente()) if (e.alive && !e.sumiu && Math.hypot(e.group.position.x - x, e.group.position.z - z) < r) return true;
    return false;
  }
  /* o carro do jogador, medido na posição: serve a carro e a qualquer veículo */
  const volante = { x: 0, z: 0, vx: 0, vz: 0, on: false };
  function medirVolante(dt) {
    const P = player.pos, V = volante, k = Math.min(1, dt * 6);
    if (state.driving && V.on && Math.hypot(P.x - V.x, P.z - V.z) < 60 * dt + 0.5) { V.vx += ((P.x - V.x) / dt - V.vx) * k; V.vz += ((P.z - V.z) / dt - V.vz) * k; } else V.vx = V.vz = 0;
    V.on = !!state.driving; V.x = P.x; V.z = P.z;
  }
  const quieto = () => procurado() || emMissao();
  const doVolante = criarEventosDoVolante({ cena, player, state, Estrada, heightAt, frota, SFX, novo, mudar, dizer, livres, andavel, some, porSoldado: por, pousar, tracarEm, porNaRota, traseira, premiar, adiante, bater: (v, d) => bater(v, d, state.gameTime, batidas, atropelou), addScore, naPista, volante, alcanca, alturaNaPista,
    quieto, estorvo,
    linhaDeVista: (ax, ay, az, bx, by, bz) => linhaLivre(_olho.set(ax, ay, az), _p.set(bx, by, bz), mundo) && semTronco(ax, ay, az, bx, by, bz) });
  const EVENTOS = { suprimento, comboio, invasao, ...doVolante.eventos };
  const api = {
    cena, diretor, volante, atual: null, premios: 0, seguro: null, abrigado: false, ultimoPosto: null, historia: [], emprestados, raio, segmento, pintar, nasceu: null, livre: false,
    explosao, distanciaAoAviao,
    /* a forma DESENHADA do avião (sem ela, as cápsulas e caixas por dentro dele) */
    usarFormaDoAviao(T) { triangulos = T && T.length ? T : null; },
    /* QA e menu: começa já um evento */
    comecar(tipo) {
      if (api.atual) return null;
      const ev = EVENTOS[tipo].iniciar();
      if (ev) { api.atual = ev; diretor.ativo = diretor.ultimo = tipo; api.historia.push(ev); if (api.historia.length > 30) api.historia.shift(); }
      return ev;
    },
    update(dt) {
      if (!state.started || !(dt > 0)) return;
      const ev = api.atual, luta = emLuta();
      medirVolante(dt);
      if (cena.barreira.quebrou) cena.barreira.quebrou += dt;
      calma = luta ? RITMO_EVENTO.CALMA_S : Math.max(0, calma - dt);
      if (calma) diretor.adiar(calma);
      api.livre = !luta && !ocupado() && !player.dead && !state.flying && !state.cinematic && (!combate.emGraca || api.abrigado) && combate.atacantes === 0 && combate.intensidade < 0.7;   // o abrigo protege, não cala o mapa
      /* calados os da pista (procurado, missão do morro), quem dirige tem o ritmo de quem anda a pé:
         com o respiro encolhido, o diretor caía nos comuns a cada 27 a 66 s */
      const aoVolante = !!state.driving && !quieto();
      diretor.passo(dt, api.livre, tentar, aprendendo, aoVolante);
      if (ev) {
        ev.t += dt;
        cuidarDaGente(dt);
        EVENTOS[ev.tipo].passo(ev, dt);
        ev.largando = aoVolante && !VOLANTE.includes(ev.tipo) && longe(ev, player.pos) > RITMO_EVENTO.LARGA_M && volante.vx * (ev.x - player.pos.x) + volante.vz * (ev.z - player.pos.z) < 0 ? (ev.largando || 0) + dt : 0;
        if (!ev.fim && ev.largando > RITMO_EVENTO.LARGA_S) ev.fim = 'ignorado';
        if (ev.fim) { api.atual = null; diretor.acabou(); }
      } else cuidarDaGente(dt);
      vigiarAviso(dt, ev);
      const F = cena.fumaca, Q = cena.paraquedas;
      if (F.on && !(api.atual && api.atual.tipo === 'suprimento')) F.forca = Math.max(0, F.forca - dt / 8);
      /* o pano murcha aqui, e não no passo: aberta a caixa logo no pouso, o evento acaba antes e ele ficava parado no ar */
      if (Q.on && !(ev && ev.fase === 'caindo') && (Q.abre -= dt / 1.6) <= 0) Q.on = false;
      if (!state.driving && !state.flying) empurrar(player.pos, player.radius || 0.42);
      for (const e of emprestados.keys()) if (e.alive) empurrar(e.group.position, 0.4);
      abrigo();
      varrer(dt);
      porCarga();
    },
    /* JOGAR DE NOVO: tudo sai de cena; a casa de cada soldado volta pelo instantâneo do game.js */
    recomecar() {
      api.atual = api.seguro = api.ultimoPosto = null; api.abrigado = false; av = null; calma = 0; api.premios = 0; api.historia.length = 0;
      emprestados.clear();
      for (const k of [cena.aviao, cena.paraquedas, cena.fumaca, cena.bandeira, cena.barreira, ...cena.caixas, ...cena.carros]) k.on = false;
      cena.aviao.pitch = cena.aviao.roll = 0;
      for (const c of cena.carros) if (c.item) { frota.tirar(c.item); c.item = null; }
      Object.assign(diretor, criarDiretorDeEventos(sorte), { passo: diretor.passo, adiar: diretor.adiar, acabou: diretor.acabou });
    },
  };
  return api;
}
