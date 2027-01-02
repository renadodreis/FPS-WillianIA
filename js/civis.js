//# allFunctionsCalledOnLoad
/* ================================================================
   OS CIVIS: gente comum pelo mapa, que vive a vida e foge do tiro.

   O dono: "Adicione mais personagens civis inofensivos espalhados pela cidade."
   Gente que dá vida ao lugar e que o jogador não deve matar: andam pela calçada,
   conversam em dupla, sentam no banco da praça e no ponto de ônibus, esperam no
   posto, moram no morro. Trabalhador, estudante, idoso, vendedor; homens e
   mulheres de toda cor. Sem arma, sem item, sem caricatura.

   Como em todo mundo aberto que tem pedestre (o "ambient pedestrian" de GTA e de
   Watch Dogs): rotina simples e reação forte. Ouviu tiro a até 40 m, viu explosão,
   um carro vem para cima: SUSTO (mãos na cabeça, meio segundo), FOGE para longe
   do perigo pela calçada, ESCONDE-se de cócoras e, passado o susto, VOLTA para o
   que fazia. Nunca entram no asfalto: a rota é de calçada e a fuga escolhe um
   rumo que não cruza a pista.

   Quem morre cai como todo corpo (js/corpos.js, o tombo), não larga nada e some
   quando ninguém está olhando; volta minutos depois, também fora da vista.
   Abatido pelo jogador — tiro, explosão ou carro — acende o PROCURADO
   (js/procurado.js); a bala ou a granada de inimigo (`causa` 'outro') não acusa
   ninguém, e a tropa do morro não atira em quem mora lá (js/enemies.js só mira o
   jogador).

   Mora em `extraTargets` com `civil: true`: o tiro acerta, mas a retícula
   vermelha, a ajuda de mira do toque, o ímã do headset e o disparo automático
   passam por cima (game.js, `extrasDaMira`).

   Os lugares saem do mapa que já existe (calçadas e bancos da cidade, paradas da
   estrada, pontos de ônibus, as casas do morro), conferidos contra as paredes e o
   asfalto na carga. Sorteio próprio. test/civis.test.js
   ================================================================ */
import { noCaminho } from './buzina.js';
import { CIVIL } from './corpoforma.js';
import { CITY_CENTER, ROADS } from './citylayout.js';
import { OLHO } from './cabines.js';
import { criarPasso, novoPasso } from './passo.js';
import { corposDe, LONGE } from './corpos.js';
import { pularEscondido } from './matrizes.js';
import { criarRotas } from './rota.js';
import { sorteador, anguloCurto } from './mente.js';
import { criarVultos, VULTO } from './vultos.js';
import { FRENTISTA } from './frentista.js';

export const CIVIS = Object.freeze({
  OUVE_M: 40,                    // tiro e explosão a esta distância assustam
  SUSTO_S: [0.5, 1.0],
  FOGE_M: [14, 22], FOGE_S: 9,   // até onde corre, e por quanto tempo no máximo
  ESCONDE_S: [8, 14],
  CARRO_KMH: 12, CARRO_S: 1.6, CARRO_M: 3.2,   // carro que chega em tanto tempo a tanto do corpo
  ANDA: [1.15, 1.45], CORRE: [3.6, 4.4], IDOSO: 0.8,
  VIDA: 100,
  SOME_S: 8,                     // o morto some fora da vista, depois disto
  VOLTA_S: [120, 180], VOLTA_M: 60,
  PERTO_M: 90, MEIO_M: 200,      // todo quadro; um em quatro; daí para fora ninguém se mexe
  ALARME_M: 25,                  // quem viu alguém cair foge junto
  PES_M: 0.3, QUADRIL_M: 0.15,   // quem senta: os pés à frente da beira do banco, o quadril atrás dela
  /* o motorista que o jogador fez parar (js/confronto.js): de mãos ao alto, ou xingando, por tanto tempo; e solta quem se afasta tanto */
  RENDE_S: [9, 15], XINGA_S: [4.5, 7], SOLTA_M: 22,
});

const TAU = Math.PI * 2;
/* quem vai de carona, em metros: do olho do motorista ao do passageiro (frente, altura) e o meio do banco dele (z) */
const BANCO = { ASSENTO: 0.42, RECUA: 0.34, TRONCO: 0.68, 'BUGGY': [-0.05, -0.12, 0.33], 'ESPORTIVO GT': [-0.05, -0.12, 0.33], 'CAMINHÃO MILITAR': [-0.05, 0, 0.4] };
const CAMISAS = [0xc0392b, 0x2e86c1, 0x27ae60, 0xf1c40f, 0xe8e8e8, 0x8e44ad, 0xe67e22, 0x34495e, 0x16a085, 0xd35400, 0xbdc3c7, 0x7f8c8d, 0xf5b7b1, 0x1abc9c];
const GIRO = { S: [1, 0], L: [0, 1], N: [-1, 0], O: [0, -1] };   // o quarto de volta das paradas (js/paradas.js)

/* ================= OS LUGARES =================
   [x, z] locais. `anda`: vai e volta por estes pontos; `fica`: em pé olhando; `conversa`: em
   dupla, de frente um para o outro; `senta`: no banco cujo meio é (x, z), virado para `giro`.
   Na cidade o local é a partir do centro; nas paradas, o canteiro de cada uma (js/paradas.js). */
const CIDADE = [
  { papel: 'senta', x: -6.55, z: 12, giro: 0, perfil: 'idoso', par: 1 },
  { papel: 'senta', x: -5.45, z: 12, giro: 0 },
  { papel: 'senta', x: 6, z: 12, giro: 0, perfil: 'estudante' },
  { papel: 'conversa', x: 12, z: 2, giro: -Math.PI / 2, par: 4 },
  { papel: 'conversa', x: 10.9, z: 2, giro: Math.PI / 2 },
  { papel: 'anda', rota: [[-33, 18.8], [-24, 18.8], [-16.4, 18.8]] },
  { papel: 'anda', rota: [[-30, 32.2], [-8, 32.2], [16, 32.2]], perfil: 'trabalhador' },
  { papel: 'anda', rota: [[19.8, -1.5], [19.8, 8], [19.8, 16.4]], perfil: 'estudante' },
  { papel: 'anda', rota: [[35, 32.2], [43, 32.2], [51, 32.2]] },
  { papel: 'fica', x: 4, z: -23.8, giro: Math.PI, perfil: 'vendedor' },
];
const PARADAS = {
  posto: [
    { papel: 'fica', x: -8.4, z: 5.5, giro: -Math.PI / 2, perfil: 'trabalhador' },
    { papel: 'anda', rota: [[14, -2.2], [4, 0.2], [-6.8, 1.0]] },
    { papel: 'fica', x: 9.7, z: -10.95, giro: 0, perfil: 'vendedor', atende: 'loja' },      // no caixa da conveniência (js/loja.js)
  ],
  /* na mesa de fora, em pé na cabeceira: o banco preso nela não deixa os pés debaixo do tampo */
  lanchonete: [
    { papel: 'conversa', x: -14.2, z: -1.05, giro: 0, par: 1 },
    { papel: 'conversa', x: -14.2, z: 0.05, giro: Math.PI },
    { papel: 'fica', x: 1, z: -9.35, giro: 0, perfil: 'vendedor', atende: 'lanche' },   // atrás do balcão: é quem serve (js/lanchonete.js)
  ],
  oficina: [{ papel: 'fica', x: 2.3, z: -5.6, giro: -Math.PI / 2, perfil: 'trabalhador' }],
  casas: [
    { papel: 'conversa', x: -10, z: 3.6, giro: Math.PI / 2, par: 1, so: 0 },
    { papel: 'conversa', x: -8.9, z: 3.6, giro: -Math.PI / 2, so: 0 },
    { papel: 'fica', x: 17.5, z: 0.1, giro: 0, perfil: 'idoso', so: 1 },
  ],
  celeiro: [{ papel: 'fica', x: 0, z: 3, giro: Math.PI, perfil: 'trabalhador', frete: true }],
  mirante: [{ papel: 'senta', x: 2.6, z: -9.2, giro: Math.PI, perfil: 'idoso' }],
  onibus: [{ papel: 'senta', x: -0.6, z: -0.87, giro: 0, so: [0, 1] }],      // quem pede carona (js/carona.js)
};
const MORADORES = 6;

/* o asfalto: a estrada e as ruas da cidade, com o pátio da torre (desenhado de asfalto, js/structures.js) */
export function naPista(x, z, estrada = null, folga = 0.4) {
  const lx = x - CITY_CENTER.x, lz = z - CITY_CENTER.z;
  for (const r of ROADS) if (lx > r.x0 - folga && lx < r.x1 + folga && lz > r.z0 - folga && lz < r.z1 + folga) return true;
  if (!estrada) return false;
  const q = estrada.em(x, z);
  return !!q && q.d < estrada.PISTA.MEIA + folga;
}

/* o banco debaixo de (x, z): a peça baixa e fina mais alta ali, com o topo de 0,35 a 0,85 m acima do chão (o da praça fica no nível do meio dela, e a ponta oeste flutua sobre a encosta) */
const _banco = { topo: -Infinity, base: 0 };
function bancoEm(walls, x, z, chao) {
  _banco.topo = -Infinity;
  for (const w of walls) if (x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && w.y1 - w.y0 < 0.6 && w.y1 - chao > 0.35 && w.y1 - chao < 0.85 && w.y1 > _banco.topo) { _banco.topo = w.y1; _banco.base = w.y0; }
  return _banco.topo;
}
/* em pé ali, com o corpo de r 0,3: nenhuma parede sólida, nem tronco nem pedra */
function cabe(walls, obstaculos, x, y, z, r = 0.3) {
  for (const w of walls) if (!w.noCollide && x > w.x0 - r && x < w.x1 + r && z > w.z0 - r && z < w.z1 + r && w.y1 > y + 0.2 && w.y0 < y + 1.7) return false;
  for (const o of obstaculos(x, z)) if (o.corpo !== false && Math.hypot(x - o.x, z - o.z) < o.r + r) return false;
  return true;
}

/* A LISTA: cada um com casa, rota, banco e roupa. `lugares` são os das paradas (js/paradas.js
   `lugares`: tipo, x, y, z, frente); `morro`, o montado (js/favela.js). Quem não cabe fica de fora */
export function lugaresDosCivis({ lugares = [], morro = null, groundAt, heightAt, walls = [], obstaculos = () => [], estrada = null, WATER_LEVEL = -Infinity, semente = 0xC1715 }) {
  const sorte = sorteador(semente), out = [], recusas = [];
  const chao = (x, z, y = 1e3) => groundAt(x, z, y);
  const ponto = (x, z, y) => ({ x, y: chao(x, z, y), z });
  const bom = (p, por) => {
    const motivo = !(p.y > WATER_LEVEL + 0.3) ? 'água' : naPista(p.x, p.z, estrada) ? 'pista' : !cabe(walls, obstaculos, p.x, p.y, p.z) ? 'parede' : '';
    if (motivo) recusas.push({ ...p, por, motivo });
    return !motivo;
  };
  function poe(spec, mundo, giro0, yRef, por) {
    const c = { papel: spec.papel, perfil: spec.perfil || 'comum', giro: anguloCurto((spec.giro || 0) + giro0), par: -1, rota: null, banco: null, onde: por, atende: spec.atende || '', frete: !!spec.frete };
    if (spec.rota) {
      c.rota = spec.rota.map(([lx, lz]) => { const m = mundo(lx, lz); return ponto(m.x, m.z, yRef); });
      if (!c.rota.every(p => bom(p, por))) return null;
      Object.assign(c, c.rota[0]);
    } else {
      const m = mundo(spec.x, spec.z);
      if (spec.papel === 'senta') {
        /* o meio do banco é (x, z); os pés ficam PES_M à frente da beira, e o quadril QUADRIL_M atrás dela */
        const gy = chao(m.x, m.z, yRef), topo = bancoEm(walls, m.x, m.z, gy), base = _banco.base, dx = Math.sin(c.giro), dz = Math.cos(c.giro);
        if (!(topo > -Infinity)) { recusas.push({ x: m.x, y: gy, z: m.z, por, motivo: 'sem banco' }); return null; }
        let fundo = 0; for (let k = 0.05; k < 1.2; k += 0.05) if (bancoEm(walls, m.x + dx * k, m.z + dz * k, gy) > -Infinity) fundo = k;   // até onde vai o assento
        const p = { x: m.x + dx * (fundo + CIVIS.PES_M), z: m.z + dz * (fundo + CIVIS.PES_M) };
        /* os pés no chão em que o banco está: o da praça fica no piso desenhado dela, até 0,26 m
           acima do chão em que se anda (js/structures.js desenha o piso plano sobre a encosta) */
        p.y = chao(p.x, p.z, gy + 0.3);
        if (base > p.y && base - p.y < 0.35) p.y = base;
        c.banco = { topo, recua: CIVIS.PES_M + CIVIS.QUADRIL_M };
        Object.assign(c, p);
        /* o banco é móvel do mapa: quem senta nele fica onde ele está (os da praça ficam no pátio da torre) */
        if (!(c.y > WATER_LEVEL + 0.3)) { recusas.push({ ...p, por, motivo: 'água' }); return null; }
      } else {
        Object.assign(c, ponto(m.x, m.z, yRef));
        if (!bom(c, por)) return null;
      }
    }
    return c;
  }
  const grupo = (lista, mundo, giro0, yRef, por) => {
    const base = out.length, feitos = lista.map(s => poe(s, mundo, giro0, yRef, por));
    feitos.forEach((c, i) => {
      if (!c) return;
      const s = lista[i];
      if (s.par !== undefined && feitos[s.par]) { c.par = base + feitos.slice(0, s.par).filter(Boolean).length; }
    });
    for (const c of feitos) if (c) out.push(c);
    // o par aponta o índice na lista final
    return feitos;
  };
  /* a cidade */
  const gy0 = chao(CITY_CENTER.x, CITY_CENTER.z);
  grupo(CIDADE, (lx, lz) => ({ x: CITY_CENTER.x + lx, z: CITY_CENTER.z + lz }), 0, gy0 + 1, 'cidade');
  /* as paradas da estrada e os pontos de ônibus */
  const vistas = {};
  for (const L of lugares) {
    const lista = PARADAS[L.tipo]; if (!lista) continue;
    const n = vistas[L.tipo] = (vistas[L.tipo] || 0) + 1;
    const [c, s] = GIRO[L.frente], quais = lista.filter(q => q.so === undefined || (Array.isArray(q.so) ? q.so.includes(n - 1) : q.so === n - 1));
    if (!quais.length) continue;
    const pares = quais.map(q => (q.par === undefined ? q : { ...q, par: quais.indexOf(lista[q.par]) }));
    grupo(pares.map(q => (q.par === -1 ? { ...q, par: undefined } : q)), (lx, lz) => ({ x: L.x + lx * c + lz * s, z: L.z - lx * s + lz * c }), Math.atan2(s, c), L.y + 1, L.tipo);
  }
  /* o morro: quem mora lá anda pela rua da casa dele, nunca pela escada */
  if (morro && morro.moradores && morro.caminhos) {
    const R = criarRotas(morro.caminhos, { chao: 1, escada: 1e4, laje: 1e4 }), { nos } = morro.caminhos, rota = [];
    const ms = morro.moradores.slice().sort((a, b) => a.no - b.no);
    for (let i = 0; i < ms.length && out.filter(c => c.onde === 'morro').length < MORADORES; i++) {
      const m = ms[Math.floor(i * ms.length / Math.min(ms.length, MORADORES * 2)) % ms.length];
      if (out.some(c => c.no === m.no)) continue;
      const c = { papel: 'fica', perfil: 'comum', giro: sorte(TAU), par: -1, rota: null, banco: null, onde: 'morro', x: m.x, y: m.y, z: m.z, no: m.no };
      /* um passeio de 8 a 22 m pela rua, se houver: a ponta é um nó de chão */
      for (let k = 0; k < nos.length; k++) {
        const j = (m.no * 7 + k * 13) % nos.length, q = nos[j], d = Math.hypot(q.x - m.x, q.z - m.z);
        if (d < 8 || d > 22 || Math.abs(q.y - m.y) > 0.5) continue;
        R.rota(m.no, j, rota);
        if (rota.length < 2) continue;
        let soChao = true; for (let a = 1; a < rota.length; a++) if (R.modo(rota[a - 1], rota[a]) !== 0) soChao = false;
        if (!soChao) continue;
        c.papel = 'anda'; c.rota = rota.map(n => ({ x: nos[n].x, y: nos[n].y, z: nos[n].z })); c.rota[0] = { x: m.x, y: m.y, z: m.z };
        break;
      }
      if (c.rota ? c.rota.every(p => bom(p, 'morro')) : bom(c, 'morro')) out.push(c);
    }
  }
  /* a roupa e o jeito de cada um: sorteio próprio, sempre o mesmo para o mesmo mapa */
  out.forEach((c, i) => {
    const mulher = (i * 5 + 2) % 9 < 4, idoso = c.perfil === 'idoso', K = CIVIL;
    let classe = mulher ? (sorte() < 0.45 ? K.SAIA : K.CALCA) | (sorte() < 0.8 ? K.LONGO : K.CURTO) : (sorte() < 0.6 ? K.CALCA : K.BERMUDA) | (idoso && sorte() < 0.4 ? 0 : K.CURTO);
    if (!mulher && !idoso && sorte() < 0.3) classe |= K.BONE;
    if (c.perfil === 'trabalhador') classe = (classe & ~(K.BERMUDA | K.SAIA | K.BONE)) | K.CALCA | (i % 2 ? K.OBRA : K.BONE);
    if (c.perfil === 'vendedor') classe |= K.AVENTAL;
    if (c.perfil === 'estudante') classe |= K.MOCHILA;
    if (idoso) classe |= K.BENGALA;
    c.classe = classe; c.mulher = mulher;
    c.tinta = CAMISAS[Math.floor(sorte(CAMISAS.length))];
    c.pele = sorte();
    c.cabelo = idoso ? 0.85 + sorte(0.15) : sorte(0.45);
    c.escala = (mulher ? 0.85 : 0.88) + sorte(0.05);
    c.anda = idoso ? CIVIS.IDOSO : sorte(...CIVIS.ANDA);
    c.corre = idoso ? 2.2 : sorte(...CIVIS.CORRE);
  });
  /* O FRENTISTA (js/frentista.js): o último da lista, de uniforme fixo. Não tira nada do sorteio dos outros, e quem já
     estava continua com o mesmo lugar, a mesma roupa e o mesmo índice */
  const posto = lugares.find(l => l.tipo === 'posto');
  if (posto) {
    const [gc, gs] = GIRO[posto.frente], [lx, lz] = FRENTISTA.CASA, K = CIVIL;
    const f = { papel: 'fica', perfil: 'frentista', giro: anguloCurto(FRENTISTA.GIRO + Math.atan2(gs, gc)), par: -1, rota: null, banco: null, onde: 'posto', atende: 'bomba', frete: false,
      ...ponto(posto.x + lx * gc + lz * gs, posto.z - lx * gs + lz * gc, posto.y + 1) };
    if (bom(f, 'posto')) out.push(Object.assign(f, { classe: K.CALCA | K.CURTO | K.BONE | K.UNIFORME, mulher: false, tinta: FRENTISTA.TINTA, pele: 0.55, cabelo: 0.12, escala: 0.9, anda: 1.3, corre: 3.9 }));
  }
  return { civis: out, recusas };
}

/* ================= QUEM VÊ =================
   "Fora da vista": longe, fora do campo do olho ou atrás de parede. `olho()` e `frente()` são
   do jogador (em VR, da cabeça no mundo); `livre(a, b)`, a reta sem parede nem relevo */
export function criarVista({ olho, frente, livre, campo = 1.15, longe = 170 }) {
  const _a = { x: 0, y: 0, z: 0 };
  return function ve(x, y, z) {
    const o = olho(), f = frente(), dx = x - o.x, dy = y - o.y, dz = z - o.z, d = Math.hypot(dx, dy, dz);
    if (d > longe) return false;
    if (d > 2 && (dx * f.x + dy * f.y + dz * f.z) / d < Math.cos(campo)) return false;
    _a.x = x; _a.y = y; _a.z = z;
    return livre(o, _a);
  };
}

/* ================= O MÓDULO NO JOGO =================
   O corpo é o instanciado dos inimigos (js/corpos.js, espécie 'civil': uma chamada de desenho),
   o passo é o deles (js/passo.js), e `ve` é a vista do jogador (criarVista).
   `procurado`: quem recebe o crime. `alvos`: o `extraTargets` do jogo. `ativo()`: só no solo */
export function criarCivis({ THREE, scene, csmMat = null, Structures, obstaclesNear, heightAt, groundAt, WATER_LEVEL, estrada = null, lista, player, state = {}, Car = null, Enemies = null,
  lastShotInfo = null, buzinada = null, alvos = [], procurado = null, ve = () => true, addKillFeed = () => {}, ativo = () => true, semente = 0x5EC1 }) {
  const Corpos = corposDe(scene, csmMat), passo = criarPasso({ Structures, obstaclesNear, heightAt, groundAt, WATER_LEVEL });
  const sorte = sorteador(semente), civis = [], _lado = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), _f = new THREE.Vector3();
  const susto = [];                                  // explosões avisadas de fora (Grenades)
  let relogio = 0, quadro = 0, ligado = true;
  /* de longe, quem está na beira da pista é um vulto com piso em pixel (js/vultos.js) */
  const vultos = estrada ? criarVultos({ THREE, scene, beira: c => c.estado !== 'VIAJA' && (c.emprestado || c.L.beira) }) : null;   // o emprestado desceu de um carro; quem vai de carona está dentro dele
  const naBeira = (x, z) => { const q = estrada && estrada.em(x, z); return !!q && q.d < VULTO.BEIRA; };

  lista.forEach((L, i) => {
    L.beira = naBeira(L.x, L.z) || !!(L.rota && L.rota.some(p => naBeira(p.x, p.z)));
    const g = new THREE.Group();
    g.position.set(L.x, L.y, L.z); g.rotation.y = L.giro; g.scale.setScalar(L.escala);
    scene.add(pularEscondido(g));
    const corpo = Corpos.corpo('civil', g, { classe: L.classe, tinta: L.tinta, pele: L.pele, cabelo: L.cabelo, fica: true, chao: (x, z) => groundAt(x, z, g.position.y + 0.3) });
    corpo.pose.idade = L.perfil === 'idoso' ? 1 : 0;
    const c = {
      civil: true, alive: true, enabled: true, id: i, nome: 'civil', L, group: g, corpo, passo: novoPasso(),
      vida: CIVIS.VIDA, estado: 'ROTINA', ate: 0, i: 0, sentido: 1, para: 0, sentado: 0, fala: 0, falaAte: 0,
      ax: 0, az: 0, via: Array.from({ length: 24 }, () => ({ x: 0, y: 0, z: 0 })), nVia: 0, iVia: 0, carro: false, vai: false, ouviu: -99, buzinou: -99, mortoEm: -1, sumiu: false, volta: 0, deve: 0, ultimo: 0, v: null, chegou: false, chao: corpo.chao,
      pos() { return g.position; },
      hitSpheres() { return corpo.esferas(); },
      /* `causa`: 'tiro' | 'explosao' | 'carro' (do jogador) | 'outro' (de inimigo: não acusa) */
      damage(dano, onde, dir, cabeca, causa = 'tiro') {
        if (!c.alive || !c.enabled) return false;
        c.vida -= cabeca ? dano * 2 : dano;
        corpo.sentir(onde, dir, dano);
        if (c.vida > 0) { assustar(c, onde ? onde.x - (dir ? dir.x * 8 : 0) : player.pos.x, onde ? onde.z - (dir ? dir.z * 8 : 0) : player.pos.z, causa === 'carro'); return false; }
        morrer(c, dir, causa);
        return true;
      },
    };
    civis.push(c); alvos.push(c);
  });
  /* o par de cada um, no objeto */
  for (const c of civis) c.par = c.L.par >= 0 ? civis[c.L.par] : null;
  for (const c of civis) if (c.par && !c.par.par) c.par.par = c;
  for (const c of civis) renascer(c);                // quem senta já nasce sentado: longe, ninguém pensa
  const passos = civis.map(c => c);

  /* O MOTORISTA QUE DESCE DO CARRO (js/transito.js): o corpo é o de um civil que está longe e fora da
     vista. Ele corre, se esconde, e volta à vida dele quando ninguém olha. `modo` (js/confronto.js):
     'foge', 'rende' (mãos ao alto, de frente para quem o parou) ou 'xinga' (e vai embora andando) */
  function descer(x, y, z, deX, deZ, modo = 'foge') {
    let m = null, md = CIVIS.VOLTA_M;
    for (const c of civis) {
      const p = c.group.position, d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
      if (c.alive && c.enabled && !c.emprestado && !c.L.atende && !c.L.frete && c.estado === 'ROTINA' && c.L.perfil !== 'idoso' && !(c.par && c.par.emprestado) && d > md && !ve(p.x, p.y + 1, p.z)) { m = c; md = d; }
    }
    if (!m) return null;
    m.emprestado = true; m.sentado = 0; m.fala = 0; m.deve = 0; m.corpo.pose.senta = 0;
    m.group.position.set(x, groundAt(x, z, y + 0.6), z); m.group.visible = true;
    Object.assign(m.passo, novoPasso());
    m.ouviu = relogio; m.vai = false;                         // o tiro que o fez parar já passou
    if (modo === 'rende' || modo === 'xinga') { m.estado = modo === 'rende' ? 'RENDE' : 'XINGA'; m.ate = relogio + sorte(...(modo === 'rende' ? CIVIS.RENDE_S : CIVIS.XINGA_S)); m.ax = deX; m.az = deZ; }
    else { assustar(m, deX, deZ, false); m.ate = relogio; }  // já sai correndo
    return m;
  }
  function devolver(c) {
    const L = casa(c), p = c.group.position;
    if (!ve(p.x, p.y + 1, p.z) && Math.hypot(player.pos.x - L.x, player.pos.z - L.z) > CIVIS.VOLTA_M && !ve(L.x, L.y + 1, L.z)) renascer(c);
  }

  /* A CARONA (js/carona.js): levanta e acena para o carro; anda até a porta do lado mais perto (`chegou`); vai sentado ao lado
     de quem dirige; e desce, acena e fica por ali até ninguém olhar, quando volta para o ponto dele */
  function acenar(c, sim) {
    if (sim && (c.estado === 'ROTINA' || c.estado === 'EMBARCA')) c.estado = 'ACENA';
    else if (!sim && (c.estado === 'ACENA' || c.estado === 'EMBARCA')) c.estado = 'ROTINA';
    c.chegou = false;
  }
  function embarcar(c, v) { if (c.estado === 'ACENA') { c.estado = 'EMBARCA'; c.v = v; c.chegou = false; c.ate = relogio + 9; } }
  function viajar(c, v) {
    c.estado = 'VIAJA'; c.v = v; c.enabled = false; c.sentado = 1; c.fala = 0; c.corpo.chao = null; c.group.rotation.order = 'YXZ';
    const P = c.corpo.pose; P.mira = P.agacha = P.acena = P.fala = 0; P.senta = 1; P.assento = BANCO.ASSENTO; P.recua = BANCO.RECUA;
  }
  /* o banco do lado: o olho de quem dirige (js/cabines.js), do outro lado do carro, menos o tronco de quem senta */
  function noBanco(c, dt, t) {
    const G = c.v.group, P = c.corpo.pose, k = c.group.scale.y, o = OLHO[c.v.cfg.name], b = BANCO[c.v.cfg.name] || BANCO.BUGGY;
    c.group.position.set(o[0] + b[0] + BANCO.RECUA * k, o[1] + b[1] - (BANCO.ASSENTO + BANCO.TRONCO) * k, b[2]).applyQuaternion(G.quaternion).add(G.position);
    c.group.quaternion.copy(G.quaternion).multiply(_lado);
    const fala = Math.sin(t * 0.5 + c.id) > 0.35;                    // conversa um pouco, olhando para quem dirige
    P.cabeca += ((fala ? 0.75 : Math.sin(t * 0.3) * 0.25) - P.cabeca) * Math.min(1, dt * 2);
    P.fala += ((fala ? 0.5 : 0) - P.fala) * Math.min(1, dt * 3);
    c.corpo.px = NaN;                                                 // vai com o carro: não é passada
    c.corpo.quadro(dt);
  }
  function largar(c, v, corre) {
    if (c.estado !== 'VIAJA') return;
    const G = v.group, q = G.position, f = _f.set(1, 0, 0).applyQuaternion(G.quaternion), n = Math.hypot(f.x, f.z) || 1, fx = f.x / n, fz = f.z / n;
    let x = q.x, y = q.y, z = q.z;
    for (const [frente, lado] of [[0, 1.8], [0, -1.8], [-3.4, 0], [3.4, 0], [0, 3], [0, -3]]) {
      x = q.x + fx * frente - fz * lado; z = q.z + fz * frente + fx * lado; y = groundAt(x, z, q.y + 0.6);
      if (Math.abs(y - q.y) < 2 && cabe(Structures.walls, obstaclesNear, x, y, z)) break;
    }
    descido(c); c.emprestado = true; c.sentado = 0;
    c.group.position.set(x, y, z); c.group.rotation.set(0, Math.atan2(q.x - x, q.z - z), 0);
    Object.assign(c.passo, novoPasso());
    c.estado = 'FICA'; c.ate = relogio + 3.5;
    if (corre) assustar(c, q.x, q.z, false);
  }
  /* o corpo volta a ser de quem anda no chão */
  function descido(c) {
    if (!c.v) return;
    c.v = null; c.enabled = ligado; c.corpo.chao = c.chao; c.group.rotation.set(0, 0, 0, 'XYZ'); c.corpo.px = NaN;
    const P = c.corpo.pose; P.senta = P.fala = P.acena = 0;
  }

  function morrer(c, dir, causa) {
    c.alive = false; c.estado = 'MORTO'; c.mortoEm = relogio; c.sumiu = false;
    const P = c.corpo.pose; P.senta = P.agacha = P.fala = P.mira = 0; c.sentado = 0;
    c.corpo.classe &= ~(CIVIL.BENGALA | CIVIL.BICO | CIVIL.RODO);   // a bengala (e o bico) cai junto, e o osso dela vira braço
    c.corpo.morrer(dir ? dir.x : 0, dir ? dir.z : 1);
    c.volta = relogio + sorte(...CIVIS.VOLTA_S);
    alarmar(c.group.position.x, c.group.position.z, CIVIS.ALARME_M, c);
    if (causa !== 'outro') {
      addKillFeed('<b>Você</b> ▸ civil');
      if (procurado) procurado.abateu('civil', c.group.position);
    }
  }
  function alarmar(x, z, r, menos = null) {
    for (const o of civis) if (o !== menos && o.alive && Math.hypot(o.group.position.x - x, o.group.position.z - z) < r) assustar(o, x, z, false);
  }
  /* perigo em (x, z): susto e fuga. `carro`: só sai da frente, sem esconder */
  function assustar(c, x, z, carro) {
    if (!c.alive || c.estado === 'VIAJA') return;
    c.ax = x; c.az = z; c.carro = carro;
    if (c.estado === 'FOGE' && !carro) return;              // já correndo: segue
    if (c.estado === 'ESCONDE' && Math.hypot(c.group.position.x - x, c.group.position.z - z) > 15) { c.ate = relogio + sorte(...CIVIS.ESCONDE_S); return; }
    c.estado = carro ? 'FOGE' : 'SUSTO'; c.ate = relogio + (carro ? 0 : sorte(...CIVIS.SUSTO_S));
    if (carro) fuga(c, true);
  }

  /* PARA ONDE CORRER: o rumo mais longe do perigo sem pisar no asfalto. Reto, se dá; se a
     frente está tapada (a torre atrás da praça), pela busca da grade (js/passo.js `tracar`),
     que contorna. O caminho fica guardado: a volta é ele ao contrário, e quem fugiu pela
     calçada volta pela calçada */
  const RUMOS = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.6, -2.6];
  const _q = { x: 0, y: 0, z: 0 };
  /* o trecho de a a b entra no asfalto? Quem já está nele (o banco do pátio) pode sair; entrar, não */
  function entraNaPista(ax, az, bx, bz, fora) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 0.5));
    for (let i = 1; i <= n; i++) { const na = naPista(ax + (bx - ax) * i / n, az + (bz - az) * i / n, estrada); if (na && fora) return -1; if (!na) fora = true; }
    return fora ? 1 : 0;
  }
  function poeVia(c, i, x, y, z) { const v = c.via[i]; v.x = x; v.y = y; v.z = z; c.nVia = i + 1; }
  function fuga(c, carro) {
    const p = c.group.position;
    let bx = p.x - c.ax, bz = p.z - c.az;
    if (carro) {   // para o LADO do rumo do carro; parado e buzinando, o rumo é a frente dele
      const v = Car && Car.chassisBody.velocity, n = v ? Math.hypot(v.x, v.z) : 0, k = buzinada && relogio - buzinada.t < 0.5;
      const vx = n > 0.5 ? v.x / n : k ? buzinada.dx : 0, vz = n > 0.5 ? v.z / n : k ? buzinada.dz : 0;
      if (vx || vz) { const s = (bx * vz - bz * vx) >= 0 ? 1 : -1; bx = vz * s; bz = -vx * s; }
    }
    const base = Math.atan2(bx, bz), fora0 = !naPista(p.x, p.z, estrada), longe = carro ? 4.5 : sorte(...CIVIS.FOGE_M);
    c.ate = relogio + (carro ? 2 : CIVIS.FOGE_S); c.iVia = 1;
    poeVia(c, 0, p.x, p.y, p.z);
    for (const o of RUMOS) {
      for (const D of carro ? [4.5, 3] : [longe, 9]) {
        const a = base + o, x = p.x + Math.sin(a) * D, z = p.z + Math.cos(a) * D, y = groundAt(x, z, p.y + 0.6);
        if (!(y > p.y - 3) || entraNaPista(p.x, p.z, x, z, fora0) < 1) continue;
        _q.x = x; _q.y = y; _q.z = z;
        if (passo.reto(p, _q, 0.32, 1.7)) { poeVia(c, 1, x, y, z); return true; }
      }
      if (carro || Math.abs(o) > 1.6) continue;
      /* reto não dá: pela grade, até 15 m, se a rota inteira fica fora do asfalto e chega perto */
      const a = base + o, x = p.x + Math.sin(a) * 15, z = p.z + Math.cos(a) * 15;
      if (naPista(x, z, estrada)) continue;
      const rota = passo.tracar(p, x, z, 0.4, 1.7);
      if (!rota || rota.length > c.via.length - 1) continue;
      const [ux, uz] = rota[rota.length - 1];
      if (Math.hypot(ux - p.x, uz - p.z) < 8) continue;
      let ok = true, qx = p.x, qz = p.z, fora = fora0;
      for (const [rx, rz] of rota) { const e = entraNaPista(qx, qz, rx, rz, fora); if (e < 0) { ok = false; break; } fora = fora || e > 0; qx = rx; qz = rz; }
      if (!ok || !fora) continue;
      let y = p.y;
      rota.forEach(([rx, rz], i) => { y = groundAt(rx, rz, y + 0.6); poeVia(c, i + 1, rx, y, rz); });
      return true;
    }
    /* o motorista que desceu entre dois barrancos corre pela pista mesmo */
    if (c.emprestado) for (const D of [16, 10, 6]) for (const o of RUMOS) {
      const a = base + o, x = p.x + Math.sin(a) * D, z = p.z + Math.cos(a) * D, y = groundAt(x, z, p.y + 0.6);
      _q.x = x; _q.y = y; _q.z = z;
      if (passo.reto(p, _q, 0.32, 1.7)) { poeVia(c, 1, x, y, z); return true; }
    }
    c.ate = relogio;   // não há para onde: esconde ali mesmo
    return false;
  }

  /* explosão avisada de fora (js/grenades.js): fica para o próximo quadro */
  function explodiu(p) { if (susto.length < 8) susto.push(p.x, p.z); }

  /* o que ameaça `c` agora: tiro do jogador, tiro de inimigo, explosão, carro em cima */
  function perigo(c, t) {
    const p = c.group.position, R2 = CIVIS.OUVE_M * CIVIS.OUVE_M;
    if (lastShotInfo && lastShotInfo.t > c.ouviu && t - lastShotInfo.t < 0.5) {
      c.ouviu = lastShotInfo.t;
      const q = lastShotInfo.pos;
      if ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 < R2) { assustar(c, q.x, q.z, false); return; }
    }
    for (let k = 0; k < susto.length; k += 2) if ((susto[k] - p.x) ** 2 + (susto[k + 1] - p.z) ** 2 < R2) { assustar(c, susto[k], susto[k + 1], false); return; }
    if (Enemies) for (const e of Enemies.list) {
      if (!e.alive || !(e.flashT > 0)) continue;
      const q = e.group.position;
      if ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 < R2) { assustar(c, q.x, q.z, false); return; }
    }
    if (buzinada && buzinada.t > c.buzinou && t - buzinada.t < 0.5) {   // buzinaram: quem está na frente do carro sai de lado
      c.buzinou = buzinada.t;
      if (noCaminho(buzinada, p.x, p.z) && Math.abs(p.y - buzinada.pos.y) < 3) { assustar(c, buzinada.pos.x, buzinada.pos.z, true); return; }
    }
    if (Car && state.driving && Car.speedKmh() > CIVIS.CARRO_KMH) {
      const q = Car.group.position, v = Car.chassisBody.velocity, rx = p.x - q.x, rz = p.z - q.z, v2 = v.x * v.x + v.z * v.z;
      const tc = (rx * v.x + rz * v.z) / (v2 || 1), cx = rx - v.x * tc, cz = rz - v.z * tc;
      if (tc > 0 && tc < CIVIS.CARRO_S && cx * cx + cz * cz < CIVIS.CARRO_M * CIVIS.CARRO_M && Math.abs(p.y - q.y) < 3) assustar(c, q.x, q.z, true);
    }
  }

  const como = { olhar: null, r: 0.32, h: 1.7, chega: 0.45, giro: 4, vizinhos: null, eu: null, segue: false, espaco: 1 };
  function andarAte(c, alvo, vel, dt, chega = 0.45, olhar = null, segue = false) {
    como.chega = chega; como.olhar = olhar; como.giro = vel > 2.5 ? 7 : 4; como.vizinhos = passos; como.eu = c; como.segue = segue;
    como.espaco = c.estado === 'ROTINA' ? 0.25 : 1;          // a dupla que conversa não se empurra
    c.passo.yaw = c.group.rotation.y;
    passo.andar(c.passo, c.group.position, alvo, vel, dt, como);
    c.group.rotation.y = c.passo.yaw;
    return c.passo.chegou;
  }
  function parar(c, dt, giro = null) {
    const p = c.group.position;
    /* no banco o passo poria o pé no chão de andar e o empurraria da mesa: aqui só se vira */
    if (c.L.banco && Math.hypot(p.x - c.L.x, p.z - c.L.z) < 0.05) {
      if (giro !== null) c.group.rotation.y = anguloCurto(c.group.rotation.y + Math.max(-4 * dt, Math.min(4 * dt, anguloCurto(giro - c.group.rotation.y))));
      p.y += (c.L.y - p.y) * Math.min(1, dt * 6);
      return;
    }
    c.passo.yaw = c.group.rotation.y;
    como.olhar = giro; como.vizinhos = null;
    passo.andar(c.passo, c.group.position, null, 0, dt, como);
    c.group.rotation.y = c.passo.yaw;
  }
  const casa = c => (c.L.rota ? c.L.rota[c.i] : c.L);

  /* ================= A ROTINA ================= */
  /* o caminho que outro módulo traçou (o frentista, js/frentista.js): ponto a ponto, e no fim vira para `olha`.
     `para`: o trecho fechou (um carro), espera ali */
  function seguir(c, dt) {
    const R = c.rumo;
    if (R.i < R.n && !R.para) { if (andarAte(c, R.via[R.i], R.vel, dt, R.i === R.n - 1 ? R.chega : 0.25)) R.i++; }   // freia em cada quina: quem passa rente a um carro não faz a curva aberta
    else parar(c, dt, R.i < R.n ? null : R.olha);
    c.corpo.pose.cabeca *= 0.9;
  }
  function rotina(c, dt, t) {
    const L = c.L, P = c.corpo.pose;
    if (c.rumo) { seguir(c, dt); return; }
    if (L.papel === 'anda') {
      const alvo = L.rota[c.i];
      if (t < c.para) { parar(c, dt, null); P.cabeca = Math.sin(t * 0.7 + c.id) * 0.7; return; }
      if (andarAte(c, alvo, L.anda, dt, 0.45)) {
        if (c.i + c.sentido < 0 || c.i + c.sentido >= L.rota.length) { c.sentido = -c.sentido; c.para = t + sorte(2, 5); }
        else if (sorte() < 0.25) c.para = t + sorte(1, 3);
        c.i += c.sentido;
      } else if (c.passo.preso) { c.sentido = -c.sentido; c.i = Math.max(0, Math.min(L.rota.length - 1, c.i + c.sentido)); }
      P.cabeca *= 0.95;
      return;
    }
    /* os outros têm UM lugar: chega nele, vira e fica */
    const longe = Math.hypot(c.group.position.x - L.x, c.group.position.z - L.z);
    if (longe > 0.45 && c.sentado <= 0) { andarAte(c, L, L.anda, dt, 0.4); return; }
    if (longe > 0.005) { const k = Math.min(1, dt * 3); c.group.position.x += (L.x - c.group.position.x) * k; c.group.position.z += (L.z - c.group.position.z) * k; }
    const olha = c.par && L.papel === 'conversa' ? Math.atan2(c.par.group.position.x - c.group.position.x, c.par.group.position.z - c.group.position.z) : L.giro;
    parar(c, dt, olha);
    if (L.papel === 'senta' && Math.abs(anguloCurto(c.group.rotation.y - L.giro)) < 0.3) c.sentado = Math.min(1, c.sentado + dt / 0.7);
    /* a conversa: um fala, o outro escuta e responde; o sentado conversa com o do lado */
    if (c.par && c.par.alive && c.par.estado === 'ROTINA') {
      if (t > c.falaAte) { const fala = c.fala < 0.5; c.fala = fala ? 1 : 0; c.falaAte = t + sorte(fala ? 2.5 : 1.5, fala ? 6 : 4); if (fala) { c.par.fala = 0; c.par.falaAte = c.falaAte + 0.5; } }
      const lado = Math.atan2(c.par.group.position.x - c.group.position.x, c.par.group.position.z - c.group.position.z) - c.group.rotation.y;
      P.cabeca += (Math.max(-0.9, Math.min(0.9, anguloCurto(lado))) - P.cabeca) * Math.min(1, dt * 3);
    } else { c.fala = 0; P.cabeca = Math.sin(t * 0.4 + c.id * 1.7) * 0.6; }
  }

  /* ================= UM CIVIL, UM QUADRO ================= */
  function pensar(c, dt, t) {
    const P = c.corpo.pose;
    perigo(c, t);
    switch (c.estado) {
      case 'ROTINA': rotina(c, dt, t); break;
      case 'SUSTO': {
        if (c.sentado > 0) c.sentado = Math.max(0, c.sentado - dt / 0.35);
        parar(c, dt, Math.atan2(c.ax - c.group.position.x, c.az - c.group.position.z));
        if (t > c.ate && c.sentado <= 0) { c.estado = 'FOGE'; fuga(c, false); }
        break;
      }
      case 'FOGE': {
        if (c.sentado > 0) { c.sentado = Math.max(0, c.sentado - dt / 0.3); parar(c, dt, null); break; }
        const fim = c.iVia >= c.nVia - 1, chegou = c.iVia < c.nVia && andarAte(c, c.via[c.iVia], c.carro ? 4.5 : c.vai ? c.L.anda * 1.15 : c.L.corre, dt, fim ? 0.8 : 0.6, null, !fim);
        if (chegou && !fim) { c.iVia++; break; }
        if (c.iVia >= c.nVia || chegou || t > c.ate || c.passo.preso) {
          c.iVia = Math.min(c.iVia, c.nVia - 1);
          if (c.carro) { c.estado = 'VOLTA'; c.carro = false; } else if (c.vai) { c.vai = false; c.estado = 'FICA'; c.ate = t - 10; } else { c.estado = 'ESCONDE'; c.ate = t + sorte(...CIVIS.ESCONDE_S); }   // quem foi embora andando olha para trás 5 s (FICA) e some quando ninguém vê
        }
        break;
      }
      case 'ESCONDE': parar(c, dt, Math.atan2(c.ax - c.group.position.x, c.az - c.group.position.z) + Math.PI); if (t > c.ate) { if (c.emprestado) devolver(c); else c.estado = 'VOLTA'; } break;
      case 'ACENA': case 'EMBARCA': {
        const v = c.estado === 'EMBARCA' ? c.v : Car && Car.atual, q = v ? v.group.position : player.pos, p = c.group.position;
        if (c.sentado > 0) { c.sentado = Math.max(0, c.sentado - dt / 0.6); parar(c, dt, null); break; }
        const rumo = Math.atan2(q.x - p.x, q.z - p.z);
        if (c.estado === 'ACENA') { parar(c, dt, rumo); P.cabeca *= 0.9; break; }
        /* a porta: do lado do carro em que a pessoa já está, a um passo da lataria */
        const f = _f.set(0, 0, 1).applyQuaternion(v.group.quaternion), n = Math.hypot(f.x, f.z) || 1, s = ((p.x - q.x) * f.x + (p.z - q.z) * f.z >= 0 ? 1.5 : -1.5) / n;
        _q.x = q.x + f.x * s; _q.z = q.z + f.z * s; _q.y = groundAt(_q.x, _q.z, q.y + 0.6);
        if (andarAte(c, _q, 2.1, dt, 0.5) || t > c.ate || (c.passo.preso && Math.hypot(p.x - q.x, p.z - q.z) < 4)) c.chegou = true;
        break;
      }
      case 'FICA': parar(c, dt, Math.atan2(player.pos.x - c.group.position.x, player.pos.z - c.group.position.z)); if (t > c.ate + 15) devolver(c); break;
      /* parado por quem o fez descer, de frente para ele: rendido até ele se afastar ou o tempo passar, e aí corre; quem xinga vai embora andando */
      case 'RENDE': case 'XINGA': {
        const p = c.group.position, longe = Math.hypot(player.pos.x - p.x, player.pos.z - p.z) > CIVIS.SOLTA_M;
        parar(c, dt, Math.atan2(player.pos.x - p.x, player.pos.z - p.z));
        if (t > c.ate || longe) { c.vai = c.estado === 'XINGA'; c.ax = player.pos.x; c.az = player.pos.z; c.estado = 'FOGE'; fuga(c, false); }
        break;
      }
      case 'VOLTA': {
        /* pelo caminho da fuga, ao contrário; do começo dele, a rotina leva para casa */
        if (c.iVia > 0) { if (andarAte(c, c.via[c.iVia - 1], c.L.anda * 1.1, dt, c.iVia > 1 ? 0.6 : 0.45, null, c.iVia > 1) || c.passo.preso) c.iVia--; break; }
        c.estado = 'ROTINA'; c.para = 0;
        break;
      }
    }
    /* a pose segue o estado, devagar: ninguém senta nem levanta num quadro */
    const k = Math.min(1, dt * 6), susto = c.estado === 'SUSTO' || c.estado === 'ESCONDE' ? 1 : c.estado === 'FOGE' && !c.carro ? 0.35 : 0;
    P.mira += (susto - P.mira) * k;
    P.agacha += ((c.estado === 'ESCONDE' ? 1 : 0) - P.agacha) * Math.min(1, dt * 4);
    P.senta = c.sentado * c.sentado * (3 - 2 * c.sentado);
    P.fala += ((c.estado === 'ROTINA' ? c.fala : c.estado === 'XINGA' ? 1 : 0) - P.fala) * Math.min(1, dt * 3);
    P.rende += ((c.estado === 'RENDE' ? 1 : 0) - P.rende) * Math.min(1, dt * 5);
    if (c.rumo !== undefined) {   // o frentista: o bico e o rodo na mão só no gesto, e a peça vem junto
      const g = c.estado === 'ROTINA' && c.rumo && c.rumo.i >= c.rumo.n ? c.rumo.gesto : '';
      P.bico += ((g === 'bico' ? 1 : 0) - P.bico) * Math.min(1, dt * 5); P.rodo += ((g === 'rodo' ? 1 : 0) - P.rodo) * Math.min(1, dt * 5);
      c.corpo.classe = c.L.classe | (P.bico > 0.35 ? CIVIL.BICO : 0) | (P.rodo > 0.35 ? CIVIL.RODO : 0);
    }
    P.acena += (((c.estado === 'ACENA' && c.sentado <= 0) || (c.estado === 'FICA' && t < c.ate) || (c.estado === 'XINGA' && Math.sin(t * 3.1 + c.id) > 0.35) ? 1 : 0) - P.acena) * Math.min(1, dt * 5);
  }

  /* o morto some quando ninguém o vê; volta à casa dele, minutos depois, também fora da vista */
  function morto(c, t) {
    const p = c.group.position;
    if (!c.sumiu && t - c.mortoEm > CIVIS.SOME_S && !ve(p.x, p.y + 0.4, p.z)) { c.sumiu = true; c.group.visible = false; }
    if (c.sumiu && t > c.volta) {
      const L = casa(c);
      if (Math.hypot(player.pos.x - L.x, player.pos.z - L.z) > CIVIS.VOLTA_M && !ve(L.x, L.y + 1, L.z)) renascer(c);
      else c.volta = t + 5;
    }
  }
  function renascer(c) {
    const L = c.L, p = L.rota ? L.rota[0] : L;
    descido(c);
    c.alive = true; c.emprestado = false; c.vida = CIVIS.VIDA; c.estado = 'ROTINA'; c.i = 0; c.sentido = 1; c.para = 0; c.sentado = L.papel === 'senta' ? 1 : 0; c.fala = 0; c.falaAte = 0; c.ouviu = relogio;
    c.group.position.set(p.x, p.y, p.z); c.group.rotation.y = L.giro; c.group.visible = ligado; c.sumiu = false;
    Object.assign(c.passo, novoPasso());
    c.corpo.classe = L.classe; c.corpo.viver();
    const P = c.corpo.pose; P.mira = P.agacha = P.fala = P.rende = P.bico = P.rodo = 0; P.senta = c.sentado; P.cabeca = 0; c.vai = false;
    if (L.atende === 'bomba') c.rumo = null;          // quem segue caminho de fora (js/frentista.js) renasce sem ele
    if (L.banco) { P.assento = (L.banco.topo - L.y) / L.escala + 0.1; P.recua = L.banco.recua / L.escala; }
  }

  function update(dt, t) {
    relogio = t; quadro++;
    const liga = ativo();
    if (liga !== ligado) { ligado = liga; if (vultos && !liga) vultos.update([], player.pos, 0); for (const c of civis) { c.enabled = liga; c.group.visible = liga && !c.sumiu; } }
    if (!liga) { susto.length = 0; return; }
    const px = player.pos.x, pz = player.pos.z;
    for (const c of civis) {
      if (!c.alive) { if (!c.sumiu) c.corpo.quadro(dt); morto(c, t); continue; }      // o tombo anda no relógio do corpo
      if (c.estado === 'VIAJA') { c.group.visible = true; noBanco(c, dt, t); continue; }
      const p = c.group.position, d = Math.hypot(p.x - px, p.z - pz);
      c.group.visible = d < LONGE;                                         // além da névoa nem o grafo da cena o visita
      if (d > CIVIS.MEIO_M) { c.deve = 0; if (c.emprestado) devolver(c); continue; }                     // longe: parado onde está
      c.deve += dt;
      if (d > CIVIS.PERTO_M && (quadro + c.id) % 4) continue;            // meio do caminho: um quadro em quatro
      const q = Math.min(0.25, c.deve); c.deve = 0;
      pensar(c, q, t);
      c.corpo.quadro(q);
    }
    susto.length = 0;
    if (vultos) vultos.update(civis, player.pos, scene.userData.noite || 0);
  }

  function recomecar() {
    for (const c of civis) { renascer(c); c.ouviu = -99; c.mortoEm = -1; }
    susto.length = 0;
  }

  /* quem não é civil e anda a pé na pista também vira vulto (o motorista armado, js/confronto.js), pela mesma regra da beira */
  const incluirVulto = c => { if (vultos) vultos.incluir(c, o => naBeira(o.group.position.x, o.group.position.z)); };
  return { list: civis, acenar, embarcar, viajar, largar, update, recomecar, explodiu, descer, alarmar, incluirVulto, assustar: (c, x, z) => assustar(c, x, z, false), estado: () => civis.map(c => c.estado) };
}
