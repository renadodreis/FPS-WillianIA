//# allFunctionsCalledOnLoad
/* ================================================================
   VEÍCULO COM VIDA — a regra ÚNICA, como dado puro.

   Decisão do dono (2026-09-28): "carro pode segurar tiro, mas não...
   pra sempre!!". Até aqui o veículo não era cobertura para ninguém: o
   `rayBlockedAt` do cliente não o conhecia, a vítima aceitava dano através
   dele e os bots também não o viam. Agora:

     • veículo INTEIRO é sólido para bala e visada — nos três caminhos do
       tiro do cliente, na vítima (`youWereHit`) e nos bots;
     • ele tem VIDA, autoritativa no SERVIDOR (todos veem o mesmo), que
       bala e explosivo descontam;
     • com a vida em zero ele PARA de proteger na hora, fica 5 s em chamas
       (motor morto, dá tempo de pular fora) e explode: quem ainda está
       dentro morre, quem está perto se fere, e o veículo SOME.

   Referência (fonte + citação literal): docs/mobile/referencia-veiculos.md.
   [LASTRO] = a fonte diz isso; [INFERÊNCIA] = número deste jogo.

   Sem THREE, sem DOM, sem Math.random: o servidor (server.js), os bots
   (scripts/bots.js) e o cliente (js/veiculos.js) importam ESTE arquivo.
   ================================================================ */
import { NEXUS } from './paredes.js';
import { CAIXAS_DOS_CARROS } from './caixas-carros.js';
import { pistaDoRelevo } from './estrada.js';
import { paradasDe } from './paradas.js';

/* ---------------- tipos ----------------
   `caixas`: o casco que segura bala, no referencial do CHASSI — origem na
   origem do grupo do veículo (o centro de massa do cannon, para os carros;
   o pé do trem de pouso, para o helicóptero), +X é a frente, +Y para cima.
   São o DESENHO, em peças: as dos carros saem do modelo
   (scripts/caixas-dos-carros.mjs), as do helicóptero das medidas dele. A 1ª é
   a principal: a fumaça e o alvo do estilhaço (js/veiculos.js) leem só ela.
   `casco`: a caixa que envolve todas; quem não a cruza não testa as peças.
   `planta`: meio comprimento e meia largura do carro para o servidor conferir
   o carro solto contra parede (não é caixa de bala: não acompanha as peças).
   `acimaDoChao`: altura da origem sobre o chão com o veículo parado (a
   conta de spawn do js/car.js: apoio + raio da roda − centro da roda + 3 cm
   − comDrop) — é o que o servidor e os bots usam para quem nunca andou.
   `raio`: raio horizontal que envolve as caixas (folga de alcance).

   VIDA, em "dano de corpo" (o mesmo número que a arma tira de um jogador,
   sem cabeça): o fuzil tira 26.
   [LASTRO] PUBG: "Buggy ~1540, UAZ ~1820, Dacia ~1820" (pubg.wiki.gg) e
   30/45/49 tiros de M416 para buggy/Dacia/UAZ; Fortnite: sedã e esportivo
   800, picape 1 000, caminhão 1 200, Choppa 1 500 (fortnite.fandom.com).
   [INFERÊNCIA] a escala em tiros de fuzil: buggy 30, esportivo 45 (o sedã
   do PUBG), caminhão ×1,5 do esportivo (a razão caminhão/sedã do Fortnite)
   = 68, helicóptero ×1,875 (Choppa/sedã) = 84. */
/* OS CARROS ERAM UMA CAIXA SÓ, do para-choque ao teto: a do caminhão tinha 2,14 m
   de altura até em cima do capô, que para em 0,4. A retícula ficava branca num
   inimigo inteiro à vista e a bala parava no ar (test/malha-desenhada/carros-caixas-bala). */
/* AS CAIXAS DO HELICÓPTERO SÃO AS PEÇAS DESENHADAS (js/heli.js — os números
   são os de lá; test/malha-desenhada/heli-caixas-bala). Eram duas: o leme passava 40 cm da
   caixa da cauda, e mastro, esquis e suportes não tinham caixa — a bala
   atravessava 0,41 m² de desenho por vista (laudo 1ae1a81, §A.3). O rotor e
   o rotor de cauda giram e não seguram bala. Peça fina que não segue um eixo
   vira caixas em fatias: o cone afina (r 0,30 → 0,16) e o suporte do esqui é
   uma haste INCLINADA — numa caixa só, a quina sobrava no ar ("caixa maior
   que o desenho é bala parando no ar"). A 1ª é a fuselagem: a fumaça e o
   alvo do estilhaço (js/veiculos.js) leem `caixas[0]`. */
function caixasDoHeli() {
  const c = [
    { min: [-1.35, 0.40, -0.80], max: [2.05, 1.90, 0.80] },    // fuselagem 3,1 × 1,5 × 1,6 em x 0,2; vidro até 2,05
    { min: [-2.20, 1.15, -0.30], max: [-0.90, 1.75, 0.30] },   // cone da cauda, metade grossa
    { min: [-3.50, 1.22, -0.23], max: [-2.20, 1.68, 0.23] },   // … e a fina
    { min: [-3.65, 1.35, -0.06], max: [-3.15, 2.25, 0.06] },   // leme 0,5 × 0,9 × 0,12 em (−3,4; 1,8)
    { min: [0.08, 1.90, -0.12], max: [0.32, 2.30, 0.12] },     // mastro, acima da fuselagem
  ];
  for (const z of [0.78, -0.78]) c.push({ min: [-0.90, 0.13, z - 0.05], max: [1.70, 0.23, z + 0.05] });   // esquis
  // suportes: haste r 0,04 × 0,65 em (sx; 0,55; ±0,7), inclinada 0,4 rad em x
  const meia = 0.65 / 2, r = 0.04, FATIAS = 3;
  for (const sx of [-0.5, 1.1]) for (const sz of [0.7, -0.7]) {
    const th = sz > 0 ? 0.4 : -0.4, uy = Math.cos(th), uz = Math.sin(th);
    for (let i = 0; i < FATIAS; i++) {
      const a = -meia + 2 * meia * i / FATIAS, b = -meia + 2 * meia * (i + 1) / FATIAS;
      const y0 = 0.55 + a * uy, y1 = 0.55 + b * uy, z0 = sz + a * uz, z1 = sz + b * uz;
      c.push({ min: [sx - r, Math.min(y0, y1) - r * Math.abs(uz), Math.min(z0, z1) - r * uy],
               max: [sx + r, Math.max(y0, y1) + r * Math.abs(uz), Math.max(z0, z1) + r * uy] });
    }
  }
  return c.map(b => Object.freeze({ min: Object.freeze(b.min.map(v => +v.toFixed(4))), max: Object.freeze(b.max.map(v => +v.toFixed(4))) }));
}

function casco(caixas) {
  const lado = (e, f) => [0, 1, 2].map(k => f(...caixas.map(c => c[e][k])));
  return Object.freeze({ min: Object.freeze(lado('min', Math.min)), max: Object.freeze(lado('max', Math.max)) });
}
/* a bola em volta da origem que envolve o casco, ao quadrado, em qualquer giro: quem passa longe dela não gira a reta */
const bola2 = c => [0, 1, 2].reduce((s, k) => s + Math.max(-c.min[k], c.max[k]) ** 2, 0) + 1e-6;
const pecas = caixas => { const c = casco(caixas); return { caixas: Object.freeze(caixas), casco: c, bola2: bola2(c) }; };
const doCarro = tipo => pecas(CAIXAS_DOS_CARROS[tipo].map(c =>
  Object.freeze({ min: Object.freeze(c.slice(0, 3)), max: Object.freeze(c.slice(3)) })));

export const TIPOS = Object.freeze({
  buggy: Object.freeze({
    nome: 'BUGGY', vida: 780, acimaDoChao: 0.58, raio: 1.95,
    planta: Object.freeze([1.73, 0.73]), ...doCarro('buggy'),
  }),
  esportivo: Object.freeze({
    nome: 'ESPORTIVO GT', vida: 1170, acimaDoChao: 0.555, raio: 2.05,
    planta: Object.freeze([1.82, 0.74]), ...doCarro('esportivo'),
  }),
  caminhao: Object.freeze({
    nome: 'CAMINHÃO MILITAR', vida: 1760, acimaDoChao: 0.554, raio: 2.84,
    planta: Object.freeze([2.54, 1.03]), ...doCarro('caminhao'),
  }),
  heli: Object.freeze({
    nome: 'HELICÓPTERO', vida: 2180, acimaDoChao: 0, raio: 3.66,
    planta: Object.freeze([3.65, 0.8634]), ...pecas(caixasDoHeli()),
  }),
});
export const HELI = 'heli';

/* dano por ACERTO agregado (a escopeta junta os chumbos num só), por arma
   — o corpo, sem cabeça: lataria não tem ponto fraco aqui. A faca não fura
   lataria [INFERÊNCIA]; o foguete e a granada vão pelo explosivo. */
export const DANO_BALA_MAX = Object.freeze({ FUZIL: 26, ESCOPETA: 88, DMR: 72, PLASMA: 38, SNIPER: 46 });

/* explosivo contra veículo. [LASTRO] Warzone (mein-mmo): "C4 – 1 Treffer"
   no SUV, "C4 – 2 Pakete" no caminhão; PUBG: a Panzerfaust destrói veículo
   fraco (buggy, moto) num acerto direto e tira mais de 80 % dos outros (resumo
   de busca da namu.wiki — a página recusou a leitura; ver a referência).
   Palavras do dono (fase 2): a bazuca tem de ser "capaz de explodir a
   nave/helicóptero". ×10 na bazuca = 1 300 no casco (a reta do estilhaço,
   js/explosivo.js, dá 130 em cima e 118 a 1 m): buggy e esportivo num
   foguete, caminhão e helicóptero em dois. Granada ×3 (390). O teto do
   pedido é o mesmo do `explosionHit` da granada (130). POSTO é a explosão da
   bomba de gasolina (js/posto.js no solo; online quem a explode é o
   servidor): dos clientes o servidor aceita apenas GRANADA e BAZUCA. */
export const EXPLOSIVO_MAX = 130;
export const MULT_EXPLOSIVO = Object.freeze({ BAZUCA: 10, GRANADA: 3, POSTO: 3 });

/* A BOMBA DE GASOLINA DO POSTO (js/posto.js desenha a queima e a fumaça; a regra é esta, a mesma no
   solo e no servidor). A vida, o que a explosão de perto tira dela (a reta da granada e do foguete
   até RAIO_M do centro, no meio do corpo: `y + CENTRO_Y`; o foguete, carga pesada, tira FOGUETE
   vezes) e a caixa desenhada do corpo, meia largura e meia funda na frente 'S' (js/paradas.js).
   ONLINE ela é do servidor, como a vida do carro: a bala e o estilhaço vão pelo `vehicleHit` e
   pelo `vehicleBlast` (com `bomba` no lugar de `v`), com as mesmas travas e o mesmo orçamento, e
   a explosão dela é a do servidor para veículo (em jogador) e a do solo em lataria ('POSTO').
   [INFERÊNCIA] 160: um foguete perto, ou duas granadas perto. */
export const BOMBA = Object.freeze({ VIDA: 160, FOGUETE: 2, RAIO_M: 5, CENTRO_Y: 1, MEIA_X: 0.32, MEIA_Z: 0.46, Y0: 0.16, Y1: 1.9 });
/* quanto a explosão (`dano` máximo no centro, raio `raio`) tira de uma bomba a `d` m do centro dela */
export function danoNaBomba(d, raio, dano) {
  const R = Math.min(raio, BOMBA.RAIO_M);
  return d >= R ? 0 : Math.round(dano * (1 - d / R) + 20);
}
/* o teto do servidor para o estilhaço numa bomba a `d` m: a reta de todo explosivo (o `max` dela
   é o do casco, EXPLOSIVO_MAX, menos o piso de 20) */
export const tetoNaBomba = d => danoNaBomba(n(d), BOMBA.RAIO_M, EXPLOSIVO_MAX - 20);

/* [LASTRO] PUBG 7.3: "Vehicles no longer explode instantly upon reaching 0
   HP. Instead, engines are now disabled and set on fire, causing the
   vehicle to explode after 5 seconds." */
export const QUEIMA_S = 5;

/* O HELICÓPTERO SEM PILOTO DESCE E POUSA — a mesma conta no cliente (js/heli.js), no servidor
   (server.js) e nos bots (scripts/bots.js). Antes ele ficava parado no ar onde o piloto saiu, para
   sempre: cobertura flutuante para a bala e a visada de todos.
   Forma FECHADA, para os três concordarem sem trocar mensagem: largado em y0, `s` segundos depois
   está em max(apoio + 0,05, y0 − 6·s) — 0,05 m é como ele nasce no heliponto (esquis 0,18 m acima
   do piso; o piloto o segura a 0,55, js/heli.js, e sem piloto ele assenta) — e o apoio é o chão que
   sustenta, ou a lâmina d'água. Parado na horizontal: o que vinha rápido não
   plana para um lugar que o servidor teria de adivinhar.
   [INFERÊNCIA] 6 m/s: pouso de autorrotação fica em 1–3 m/s na vertical, queda sem rotor passa de
   10; 6 é a descida firme da sustentação vazia (−9 é a sem sustentação, js/heli.js), e de 30 m
   chega ao chão em 5 s.
   [INFERÊNCIA] VINHA RÁPIDO (≥ 14 m/s, 50 km/h, metade da máxima) E NO AR (≥ 3 m sobre o apoio):
   não há quem o nivele, ele bate e explode ao tocar o chão. Devagar ou baixo, pousa. */
export const HELI_SOLTO = Object.freeze({ DESCE_MS: 6, POUSADO_M: 0.05, RAPIDO_MS: 14, NO_AR_M: 3 });
export function apoioDoHeli(chao, nivelDaAgua = -Infinity) { return chao > nivelDaAgua ? chao : nivelDaAgua; }
export function alturaDoHeliSolto(y0, s, apoio) {
  const y = y0 - HELI_SOLTO.DESCE_MS * (s > 0 ? s : 0), pouso = apoio + HELI_SOLTO.POUSADO_M;
  return y > pouso ? y : pouso;
}
/* largado assim, bate ao tocar o chão? (`v` = a velocidade no instante em que ficou sem piloto) */
export function heliSoltoBate(y0, v, apoio) {
  return v >= HELI_SOLTO.RAPIDO_MS && y0 - apoio >= HELI_SOLTO.NO_AR_M;
}
/* já tocou? (com 1 cm de folga do arredondamento) */
export function heliSoltoPousou(y, apoio) { return y <= apoio + HELI_SOLTO.POUSADO_M + 0.01; }

/* QUEM ESTÁ DENTRO CAIU DA REDE (o personagem fica guardado, server.js RECONEXAO_S): `MS` sem pose
   dele é veículo sem ninguém, o mesmo meio segundo do helicóptero largado (bots HELI_SEM_PILOTO_MS).
   O servidor desce o helicóptero pelo HELI_SOLTO e deixa o carro ROLAR até parar, e repassa a pose
   no `playerUpdate` de quem caiu: os outros e os bots seguem o servidor. Antes o carro parava seco
   onde estava e o helicóptero ficava no ar, e na volta os dois saltavam até a tela dele (122 m).
   [MEDIDO] FREIO_MS2: o carro que o motorista larga andando freia a 7,0 m/s² na física do jogo (o
   freio de estacionamento por quilo, js/car.js FREIO_PARADO; solo, os três modelos a 10 m/s, N=4).
   Em linha reta no rumo em que ia, até parar ou até a parede (o casco, como o carro solto).
   ENCAIXE_M: de volta, a pose dele só vale perto da do servidor; longe, o servidor manda onde o
   veículo ficou (`carRola` com `teu`) e ele reencaixa. 2 m é a correção que o desenho dos outros já
   mostra como salto (js/interp-rede.js ENCAIXA_M): acima disso alguém salta, e salta quem caiu.
   CALADO_MS: com a conexão VIVA o silêncio pode ser só a página lenta. Em segundo plano o navegador solta
   um `state` por segundo, e com os 0,5 s o helicóptero de quem minimizou descia até o chão (27,6 m,
   medido); um engasgo de 0,8 s ao volante jogava a tela 10 m para a frente. */
export const SEM_REDE = Object.freeze({ MS: 500, CALADO_MS: 1500, FREIO_MS2: 7, ENCAIXE_M: 2 });
/* metros rolados `s` segundos depois da última pose, saindo a `v` m/s */
export function rolouSemRede(v, s) {
  const a = SEM_REDE.FREIO_MS2, t = Math.min(Math.max(s, 0), Math.max(v, 0) / a);
  return Math.max(v, 0) * t - a * t * t / 2;
}

/* a explosão do veículo destruído. [LASTRO] PUBG Mobile: "all people inside
   and around the vehicle can get killed"; Warzone: "killing any passengers
   and bystanders in the vicinity". [INFERÊNCIA] raio 8 m (o da granada é
   7,5), 120 em cima e 10 na borda. */
export const EXPLOSAO = Object.freeze({ raio: 8, max: 110, piso: 10 });

/* teto de dano EM VEÍCULO por atirador por segundo (já com o multiplicador
   do explosivo). O legítimo mais alto: foguete direto (1 300, com o ×10 da
   bazuca) + fuzil no mesmo segundo (~300) = 1 600. Era 1 300 com o ×7,5: com o
   foguete novo, uma bala no segundo anterior fazia o foguete inteiro ser
   recusado (medido em test/veiculo-vida-jogo). */
export const VEICULO_DANO_POR_S = 1600;

const n = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function danoDeBalaNoVeiculo(arma, dano) {
  const teto = DANO_BALA_MAX[arma];
  if (!teto) return 0;
  return Math.min(Math.max(n(dano), 0), teto);
}
export function danoExplosivoNoVeiculo(tipo, dano) {
  const mult = MULT_EXPLOSIVO[tipo];
  if (!mult) return 0;
  return Math.min(Math.max(n(dano), 0), EXPLOSIVO_MAX) * mult;
}
export function danoDaExplosaoDoVeiculo(dist) {
  const d = Math.max(0, n(dist));
  if (d >= EXPLOSAO.raio) return 0;
  return Math.round(EXPLOSAO.piso + EXPLOSAO.max * (1 - d / EXPLOSAO.raio));
}

/* ---------------- frota por semente ----------------
   A MESMA ordem de `Car.vehicles` (js/car.js): o buggy do spawn, depois
   `Structures.carSpots` na ordem do js/structures.js — as três vagas da
   cidade e um caminhão por base militar que coube no mapa. O helicóptero
   (único) fica à parte, com id HELI, no topo da Torre Nexus
   (`Structures.heliSpot` + 5 cm, js/heli.js). `plano` é o de
   `planejarEstruturas` (js/paredes.js). Com `heightAt`, a altura dos
   carros sai do chão + `acimaDoChao`. As três vagas da cidade ficam NA RUA,
   e a rua tem laje física acima do relevo (game.js, "lajes FÍSICAS do
   pavimento urbano": topo do asfalto em gy + 0,14) — sem ela o servidor
   punha os esportivos 0,24–0,37 m abaixo de onde o cliente os assenta. */
export const TOPO_DO_ASFALTO = 0.14;
const paradasDoRelevo = heightAt => { const E = heightAt && pistaDoRelevo(heightAt); return E ? paradasDe(E, heightAt) : null; };
/* os carros deixados nas paradas da estrada (js/paradas.js, `vaga`), sempre no FIM da frota */
export const vagasDaPista = heightAt => (paradasDoRelevo(heightAt)?.vagas || []).map(({ tipo, x, z, ry }) => ({ tipo, x, z, ry }));

/* ABASTECER AO VOLANTE: parado ao lado de uma bomba do posto por ENCHE_S, o carro sai inteiro e, por
   DURA_S, com FORCA vezes o motor (a velocidade máxima não muda). O cliente pede, o servidor confere a
   posse, o lugar e o tempo parado; levar dano recomeça a conta. */
export const TANQUE = Object.freeze({ ENCHE_S: 2.5, CONFERE_S: 2, DURA_S: 60, FORCA: 1.3, ALCANCE_M: 3.9, CAMINHAO_M: 1.2, PARADO_MS: 0.8, FOLGA_M: 1 });
export const bombasDaPista = heightAt => { const l = (paradasDoRelevo(heightAt)?.lugares || []).find(q => q.tipo === 'posto'); return l ? l.bombas.map(b => ({ x: b.x, y: l.y, z: b.z })) : []; };
/* a garagem da OFICINA em que se entra de carro (js/oficina.js): meia largura e meia funda, dentro do alcance da
   bomba. O servidor conserta nela com o mesmo pedido, por isso ela entra na lista dele; `pinta`: ali o carro também troca de cor */
export const BOX = Object.freeze({ MEIA: 1.6, FUNDO: 3.2 });
export const servicosDaPista = heightAt => { const l = (paradasDoRelevo(heightAt)?.lugares || []).find(q => q.tipo === 'oficina'); return [...bombasDaPista(heightAt), ...(l ? [{ x: l.box.x, y: l.y, z: l.box.z, pinta: true }] : [])]; };
/* a bomba inteira (ou, com `estouradas`, qualquer uma) ao lado de um carro do `tipo` em `pos` */
export function bombaAoLado(bombas, pos, tipo, estouradas = false) {
  const R = TANQUE.ALCANCE_M + (tipo === 'caminhao' ? TANQUE.CAMINHAO_M : 0);
  let melhor = null, d0 = R;
  for (const b of bombas) { const d = Math.hypot(pos.x - b.x, pos.z - b.z); if ((estouradas || !b.estourou) && d < d0 && Math.abs(pos.y - b.y) < 2.5) { d0 = d; melhor = b; } }
  return melhor;
}
export function frotaDoPlano(plano, heightAt = null) {
  const { x: cx, z: cz, gy } = plano.cidade;
  const chao = (x, z, naRua) => Math.max(heightAt(x, z), naRua ? gy + TOPO_DO_ASFALTO : -Infinity);
  const lista = [
    { tipo: 'buggy', x: 7.5, z: -6, ry: 0 },
    { tipo: 'esportivo', x: cx + 14, z: cz + 26, ry: 0, rua: true },
    { tipo: 'esportivo', x: cx - 8, z: cz + 26, ry: Math.PI, rua: true },
    { tipo: 'esportivo', x: cx + 26, z: cz - 16, ry: -Math.PI / 2, rua: true },
    ...(plano.bases || []).map(b => ({ tipo: 'caminhao', x: b.x, z: b.z - 4, ry: b.caminhaoRy })),
    ...vagasDaPista(heightAt),
  ].map(({ rua, ...v }, id) => ({ id, ...v, y: heightAt ? chao(v.x, v.z, rua) + TIPOS[v.tipo].acimaDoChao : null }));
  lista.push({ id: HELI, tipo: 'heli', x: cx, z: cz, ry: 0, y: gy + NEXUS.NF * NEXUS.FH + 0.25 + 0.05 });
  return lista;
}

/* ---------------- geometria ----------------
   pose: { x, y, z } + `yaw` (giro em Y, convenção do three/js/car.js) OU
   `q` ({x,y,z,w}, a pose inteira — o cliente, com inclinação de rampa).
   Leva um vetor do MUNDO para o referencial do chassi (a inversa da pose). */
function paraLocal(vx, vy, vz, pose, out) {
  const q = pose.q;
  if (q) {
    // v' = q⁻¹ · v · q — rotação pelo conjugado (quaternion unitário)
    const qx = -q.x, qy = -q.y, qz = -q.z, qw = q.w;
    const ix = qw * vx + qy * vz - qz * vy, iy = qw * vy + qz * vx - qx * vz;
    const iz = qw * vz + qx * vy - qy * vx, iw = -qx * vx - qy * vy - qz * vz;
    out[0] = ix * qw + iw * -qx + iy * -qz - iz * -qy;
    out[1] = iy * qw + iw * -qy + iz * -qx - ix * -qz;
    out[2] = iz * qw + iw * -qz + ix * -qy - iy * -qx;
    return out;
  }
  const c = Math.cos(pose.yaw || 0), s = Math.sin(pose.yaw || 0);
  out[0] = vx * c - vz * s;
  out[1] = vy;
  out[2] = vx * s + vz * c;
  return out;
}
const _o = [0, 0, 0], _d = [0, 0, 0];

function cruza(o, d, best, cx) {   // passa pela caixa antes de `best` (nascer dentro conta)
  let t0 = 0, t1 = best;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-12) { if (o[k] < cx.min[k] || o[k] > cx.max[k]) return false; continue; }
    const a = (cx.min[k] - o[k]) / d[k], b = (cx.max[k] - o[k]) / d[k];
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    if (t0 > t1) return false;
  }
  return true;
}
const contem = (cx, o) => o[0] > cx.min[0] && o[0] < cx.max[0] && o[1] > cx.min[1] && o[1] < cx.max[1] && o[2] > cx.min[2] && o[2] < cx.max[2];
/* slab test no referencial local; a mesma regra do `Structures.rayHit`:
   origem DENTRO da caixa não conta (t0 fica em 0) */
function slabLocal(o, d, best, cx) {
  let t0 = 0, t1 = best;
  for (let k = 0; k < 3; k++) {
    const lo = cx.min[k], hi = cx.max[k];
    if (Math.abs(d[k]) < 1e-12) { if (o[k] < lo || o[k] > hi) return best; continue; }
    let ta = (lo - o[k]) / d[k], tb = (hi - o[k]) / d[k];
    if (ta > tb) { const m = ta; ta = tb; tb = m; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return best;
  }
  return t0 > 0 && t0 < best ? t0 : best;
}

/* distância ao longo do raio (d unitário) até a lataria do veículo, ou Infinity */
export function raioNoVeiculo(o, d, maxDist, pose, tipo) {
  const T = TIPOS[tipo];
  if (!T) return Infinity;
  const x = o.x - pose.x, y = o.y - pose.y, z = o.z - pose.z;
  const t = Math.max(0, Math.min(maxDist, -(x * d.x + y * d.y + z * d.z) / (d.x * d.x + d.y * d.y + d.z * d.z)));
  if ((x + d.x * t) ** 2 + (y + d.y * t) ** 2 + (z + d.z * t) ** 2 > T.bola2) return Infinity;
  paraLocal(x, y, z, pose, _o);
  paraLocal(d.x, d.y, d.z, pose, _d);
  if (!cruza(_o, _d, maxDist, T.casco)) return Infinity;
  // nascer dentro do veículo não conta, e as peças se sobrepõem: dentro de uma, nenhuma barra
  for (const cx of T.caixas) if (contem(cx, _o)) return Infinity;
  let best = maxDist;
  for (const cx of T.caixas) best = slabLocal(_o, _d, best, cx);
  return best < maxDist ? best : Infinity;
}

/* o veículo INTEIRO mais perto no raio: { t, alvo } ou null.
   `lista`: [{ tipo, inteiro, pose }]; `ignorar`: um item (ou null). */
const _hit = { t: 0, alvo: null };
export function raioNaFrota(o, d, maxDist, lista, ignorar = null) {
  let best = maxDist, alvo = null;
  for (const v of lista) {
    if (!v || !v.inteiro || v === ignorar || !v.pose) continue;
    const t = raioNoVeiculo(o, d, best, v.pose, v.tipo);
    if (t < best) { best = t; alvo = v; }
  }
  if (!alvo) return null;
  _hit.t = best; _hit.alvo = alvo;
  return _hit;
}

/* a reta a→b bate num veículo inteiro antes de chegar em b: o item ou null */
export function segmentoNaFrota(a, b, lista, ignorar = null) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (len < 1e-4) return null;
  const h = raioNaFrota(a, { x: dx / len, y: dy / len, z: dz / len }, len, lista, ignorar);
  return h ? h.alvo : null;
}

/* distância do ponto à caixa mais próxima do veículo (0 dentro) */
export function distanciaAoVeiculo(p, pose, tipo) {
  const T = TIPOS[tipo];
  if (!T) return Infinity;
  paraLocal(p.x - pose.x, p.y - pose.y, p.z - pose.z, pose, _o);
  let best = Infinity;
  for (const cx of T.caixas) {
    let s = 0;
    for (let k = 0; k < 3; k++) {
      const e = Math.max(cx.min[k] - _o[k], 0, _o[k] - cx.max[k]);
      s += e * e;
    }
    best = Math.min(best, Math.sqrt(s));
  }
  return best;
}

/* o ponto está dentro de algum veículo inteiro da lista (bot que atravessou
   um andando — de dentro ele não enxerga nem atira, como na parede) */
export function dentroDaFrota(p, lista) {
  for (const v of lista) if (v && v.inteiro && v.pose && distanciaAoVeiculo(p, v.pose, v.tipo) === 0) return v;
  return null;
}
