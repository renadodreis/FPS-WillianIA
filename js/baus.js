//# allFunctionsCalledOnLoad
/* ================================================================
   OS BAÚS DA PARTIDA, PELA SEMENTE. Puro: sem three, sem DOM.

   Uma lista só: o servidor monta e a manda no `init`, o navegador desenha onde ela
   diz, e os bots montam a mesma. O navegador fazia a conta dele, em
   `Structures.sites` AO VIVO (o mercado e o refúgio entram lá quando o GLB deles
   chega: a ordem das chaves dependia da rede), e os bots só conheciam os 34
   espalhados.

   O lugar só serve se:
   - fica no piso em que se anda: o pátio no castelo, a sala na parada da
     estrada, o relevo a céu aberto no resto (o baú do castelo nascia no relevo
     DEBAIXO do pátio em 400 de 400 sementes);
   - não encosta em parede, balcão, tronco, pedra nem poste, e sobra lugar para
     ficar de pé ao lado dele;
   - é visto de pelo menos 14 das 24 direções a 3 m, da altura do olho (o do
     mercado nascia debaixo do balcão: 4 de 24);
   - na cidade, vale com ela de pé e em ruínas (ela cai no meio da partida).
   E ele abre de frente para quem chega (`frenteDoBau`).

   O baú do heliponto cai com a Torre Nexus: `cai` diz onde ele fica depois
   (`ondeFica`). Ficava no ar, a 34 m do chão.
   ================================================================ */
import { mulberry32, paredesDoJogo, LOTES_ESCOMBROS } from './paredes.js';
import { paredesDasAtracoes } from './maptoys-core.js';
import { pistaDoRelevo } from './estrada.js';
import { isCityRoad, cityCategory } from './citylayout.js';
import { towerPlatforms } from './watchtower.js';
import { montadaDe } from './favela.js';
import { cabeDePe } from './entrega.js';

const TAU = Math.PI * 2;
const SAL_BAUS = 0xC0FFEE, ESPALHADOS = 34;
const RAIO = 0.6, ALTO = 0.9;                       // o baú, com um palmo de folga
const CORPO = 0.42, GENTE = 1.7, DEGRAU = 0.65;     // quem abre (game.js, updatePlayer)
const OLHO = 1.6, LONGE = 3, DIRECOES = 24, VISTO = 14, PES = 5;
const TOCO = 13;                                    // o que sobra da Torre Nexus: lado, em m (js/paredes.js, escombros)
/* NO MORRO vêm prontos os três do lugar (js/favela.js), os mesmos do solo; com só três não valia pular lá. A partida
   espalha mais oito, longe uns dos outros: na rua (beco, campinho), em cima de laje e dentro de casa aberta */
const NO_MORRO = ['rua', 'laje', 'casa', 'rua', 'laje', 'casa', 'rua', 'laje'], SAL_MORRO = 0x3A9F17, ANDAR = 3;      // a diferença de altura em que se abre (js/bausdapartida.js); o braço é de 2,4 m
const TERRACO = [[4.5, 4.5], [4.5, 6.8], [6.8, 4], [2.5, 6.5], [6.5, -4.5], [-4.5, 6.5]];   // ao lado da caixa da bazuca

/* A ronda do golem em volta do castelo, pelo relógio da partida: a mesma conta
   que o desenha (br-game.js, bossStep). Serve para o servidor saber onde ele caiu. */
const RONDA_M = 30;
export const rondaDoGolem = (t, forte) => ({ x: forte.x + Math.cos(t * 0.055) * RONDA_M, z: forte.z + Math.sin(t * 0.055) * RONDA_M });
/* onde o baú está agora: o do heliponto desce quando a cidade cai */
export const ondeFica = (bau, cidadeCaiu) => (cidadeCaiu && bau.cai) || bau;

/* SE VÊ O BAÚ de onde está: basta uma reta livre do corpo (joelho, peito e olho, e o olho 0,3 m
   para cada lado) ao baú (meio, tampo e as duas pontas de quem olha). `bloqueia(a, b)` é a
   consulta das paredes de quem pergunta: o cliente oferece o baú com as dele, e o servidor confere
   com as que tem, de onde o jogador está e de onde esteve há pouco. `pe` é o pé de quem olha, e
   `bau`, o fundo do baú */
const DO_CORPO = [[0, 0.5], [0, 1.1], [0, 1.62], [-0.3, 1.62], [0.3, 1.62]], NO_BAU = [[0, 0.3], [0, 0.6], [-0.3, 0.4], [0.3, 0.4]];
const _olho = { x: 0, y: 0, z: 0 }, _alvo = { x: 0, y: 0, z: 0 };
export function veOBau(bloqueia, pe, bau) {
  const L = Math.hypot(bau.x - pe.x, bau.z - pe.z) || 1, ux = -(bau.z - pe.z) / L, uz = (bau.x - pe.x) / L;   // de lado, para quem olha
  for (const [a, ha] of DO_CORPO) for (const [b, hb] of NO_BAU) {
    _olho.x = pe.x + ux * a; _olho.y = pe.y + ha; _olho.z = pe.z + uz * a;
    _alvo.x = bau.x + ux * b; _alvo.y = bau.y + hb; _alvo.z = bau.z + uz * b;
    if (!bloqueia(_olho, _alvo)) return true;
  }
  return false;
}

/* PARA ONDE ELE ABRE. Com a tampa aberta o ouro se vê até 105° da frente; dali para
   trás ela o tapa inteiro (medido na malha). Nas paradas da estrada a frente dava
   para a parede, e quem abria via as costas da tampa. Fica o giro pedido se quase
   todo lugar de pé em volta vê o ouro; senão, o giro de que mais lugares o veem, e
   mais de frente. `cabe(dx, dz)`: cabe gente ali? `raios`: a que distâncias dele se olha */
const VE_O_OURO = -0.26;   // cos 105°
function frenteDoBau(cabe, ry, raios = [1.2]) {
  const giros = Array.from({ length: DIRECOES }, (_, k) => k * TAU / DIRECOES), pes = raios.flatMap(r => giros.filter(a => cabe(Math.sin(a) * r, Math.cos(a) * r)));
  const veem = giro => pes.reduce((n, a) => { const c = Math.cos(a - giro); return c > VE_O_OURO ? n + 1 + c / 100 : n; }, 0);
  let melhor = ry;
  for (const a of giros) if (veem(a) > veem(melhor)) melhor = a;
  return veem(ry) >= 0.9 * veem(melhor) ? ry : melhor;
}

/* OS DO SOLO têm lugar marcado (js/structures.js). Em 2 de 4.400 ele caía dentro
   de uma pedra ou no fundo de um lago: aí vale o ponto livre mais perto. Devolve
   { x, y, z, ry }.
   `mundo`: { groundAt, heightAt, collide, obstaclesNear, WATER_LEVEL }. */
export function lugarDoBau(mundo, x, y, z) {
  const virado = (px, py, pz) => ({ x: px, y: py, z: pz, ry: frenteDoBau((dx, dz) => {
    const g = mundo.groundAt(px + dx, pz + dz, py + 0.3);
    return Math.abs(g - py) <= DEGRAU && cabeDePe(mundo, px + dx, g, pz + dz);
  }, 0) });
  const serve = (px, py, pz, seco) => py > mundo.WATER_LEVEL + seco && cabeDePe(mundo, px, py, pz);
  if (serve(x, y, z, 0.5)) return virado(x, y, z);
  for (const r of [1.5, 3, 4.5, 6, 8, 10, 13, 16, 20]) for (let k = 0; k < 12; k++) {
    const px = x + Math.sin(k * TAU / 12) * r, pz = z + Math.cos(k * TAU / 12) * r, py = mundo.heightAt(px, pz);
    let pes = 0;
    for (let q = 0; q < 8; q++) {
      const ax = px + Math.sin(q * TAU / 8) * 1.2, az = pz + Math.cos(q * TAU / 8) * 1.2, ay = mundo.heightAt(ax, az);
      if (Math.abs(ay - py) <= DEGRAU && serve(ax, ay, az, 0.5)) pes++;
    }
    if (pes >= PES && serve(px, py, pz, 1.2)) return virado(px, py, pz);
  }
  return virado(x, y, z);
}

/* `mundo`: construirMundoSolido (js/paredes.js). `obstaculos`: construirObstaculos
   (js/obstaculos.js), da mesma semente. `morro`: montadaDe (js/favela.js). Devolve:
     lista     [{ key, x, y, z, ry, cai? }]
     doGolem   (x, z, de) => o baú dele, fora do corpo caído em (x, z) e do lado
               de quem o derrubou
   Leva 0,25 a 0,45 s. `bausEmEtapas` é a mesma conta com um `yield` por lugar: o
   servidor a faz no meio de uma sala cheia, e devolve o laço entre um e outro. */
export function montarBaus(args) {
  const etapas = bausEmEtapas(args);
  let r; do r = etapas.next(); while (!r.done);
  return r.value;
}
export function* bausEmEtapas({ worldSeed, worldSize = 1100, heightAt, slopeAt, WATER_LEVEL, VOLCANO, mundo, obstaculos, morro = montadaDe(heightAt) }) {
  const { plano: { sites, forte }, castelo, cidade } = mundo, LIM = worldSize / 2, pista = pistaDoRelevo(heightAt);
  const paredes = paredesDoJogo(mundo).concat(paredesDasAtracoes(obstaculos.atracoes, heightAt));
  const rng = mulberry32((Number(worldSeed) ^ SAL_BAUS) >>> 0), baus = [];

  /* ---------------- o que há em volta ----------------
     as listas têm milhares de peças: numa grade de 16 m */
  const CEL = 16, celulas = new Map();
  function guardar(o, qual, x0, x1, z0, z1) {
    for (let a = Math.floor(x0 / CEL); a <= Math.floor(x1 / CEL); a++) for (let b = Math.floor(z0 / CEL); b <= Math.floor(z1 / CEL); b++) {
      const k = a * 4096 + b;
      if (!celulas.has(k)) celulas.set(k, { caixas: [], troncos: [] });
      celulas.get(k)[qual].push(o);
    }
  }
  for (const w of paredes) guardar(w, 'caixas', w.x0, w.x1, w.z0, w.z1);
  // a escada e o deque da torre de vigia são piso, não parede: debaixo deles não se põe baú
  for (const t of mundo.plano.torres) for (const p of towerPlatforms(t.x, t.z, t.y))
    guardar({ x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, y0: -1e3, y1: p.ramp ? Math.max(p.y0, p.y1) : p.y, noCollide: true, noBullet: true }, 'caixas', p.x0, p.x1, p.z0, p.z1);
  // a malha da pista é uma peça de dezenas de metros: dela conta o círculo de corpo
  for (const o of obstaculos.solidos) if (!(o.pista && o.malha)) guardar(o, 'troncos', o.x - o.r, o.x + o.r, o.z - o.r, o.z + o.r);
  function vizinhos(x, z, R) {
    const v = { caixas: [], troncos: [] };
    for (let a = Math.floor((x - R) / CEL); a <= Math.floor((x + R) / CEL); a++) for (let b = Math.floor((z - R) / CEL); b <= Math.floor((z + R) / CEL); b++) {
      const c = celulas.get(a * 4096 + b);
      if (!c) continue;
      for (const w of c.caixas) if (x + R > w.x0 && x - R < w.x1 && z + R > w.z0 && z - R < w.z1) v.caixas.push(w);
      for (const o of c.troncos) if (Math.hypot(o.x - x, o.z - z) < R + o.r) v.troncos.push(o);
    }
    return v;
  }
  // `corpoAte` é da regra do corpo (na defensa da pista, abaixo do desenho; no mercado, acima do teto da bala): vale o mais alto
  const topoDe = o => Math.max(o.corpoAte ?? -Infinity, o.y1 ?? heightAt(o.x, o.z) + 3.4);
  /* um cilindro de raio r e altura `alto`, em pé em (x, y, z), encosta em algo? */
  const encosta = (v, x, y, z, r, alto, corpo) => v.caixas.some(b => {
    if ((corpo && b.noCollide) || y + alto <= b.y0 || y >= b.y1 - 0.12) return false;
    const dx = Math.max(b.x0 - x, 0, x - b.x1), dz = Math.max(b.z0 - z, 0, z - b.z1);
    return dx * dx + dz * dz < r * r;
  }) || v.troncos.some(o => Math.hypot(o.x - x, o.z - z) < o.r + r && y < topoDe(o) && !(y + alto < o.y0));
  /* laje, telhado, tabuleiro ou pátio por cima: o relevo ali não é onde se anda */
  const coberto = (v, x, y, z) => v.caixas.some(b => b.y1 > y + 0.3 && x > b.x0 - RAIO && x < b.x1 + RAIO && z > b.z0 - RAIO && z < b.z1 + RAIO);
  function barrado(v, ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    for (const b of v.caixas) {
      if (b.noBullet) continue;
      let t0 = 0, t1 = 1;
      for (const [o, d, m, M] of [[ax, dx, b.x0, b.x1], [ay, dy, b.y0, b.y1], [az, dz, b.z0, b.z1]]) {
        if (Math.abs(d) < 1e-9) { if (o < m || o > M) t0 = 2; continue; }
        t0 = Math.max(t0, Math.min((m - o) / d, (M - o) / d)); t1 = Math.min(t1, Math.max((m - o) / d, (M - o) / d));
      }
      if (t0 <= t1) return true;
    }
    for (const o of v.troncos) {
      const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.z - az) * dz) / (dx * dx + dz * dz))), y = ay + dy * t;
      if (Math.hypot(ax + dx * t - o.x, az + dz * t - o.z) < o.r && y < topoDe(o) && !(y < o.y0)) return true;
    }
    for (const t of [0.33, 0.66]) if (heightAt(ax + dx * t, az + dz * t) > ay + dy * t) return true;
    return false;
  }

  /* o que sobra da cidade, como é DESENHADO: metade dos prédios caídos não tem
     parede nenhuma, e os cotos são tortos (daí o metro de folga) */
  const naRuina = (x, z) => Math.max(Math.abs(x - cidade.cx), Math.abs(z - cidade.cz)) < TOCO / 2 + 1.5
    || LOTES_ESCOMBROS.some(([ox, oz, w]) => Math.max(Math.abs(x - cidade.cx - ox), Math.abs(z - cidade.cz - oz)) < w / 2 + 1);

  /* rua, calçada, praça e quadra são lajes de alturas diferentes: na emenda ele
     ficava torto, um lado em cima de cada uma */
  const naEmenda = (x, z) => [-1, 1].some(a => [-1, 1].some(b => cityCategory(x + a * 0.75, z + b * 0.75) !== cityCategory(x, z)));

  /* serve? devolve o lugar */
  function avaliar(x, z, y, ry, naSala = false) {
    if (baus.some(b => Math.hypot(b.x - x, b.z - z) < 4)) return null;
    const v = vizinhos(x, z, LONGE + 1), noPatio = Math.abs(y - castelo.floorY) < 0.01;
    const piso = (px, pz) => (noPatio ? y : heightAt(px, pz));
    if (encosta(v, x, y, z, RAIO, ALTO, false) || (!naSala && coberto(v, x, y, z))) return null;
    let pes = 0, vistos = 0;
    for (let k = 0; k < DIRECOES; k++) {
      const s = Math.sin(k * TAU / DIRECOES), c = Math.cos(k * TAU / DIRECOES), ex = x + s * LONGE, ez = z + c * LONGE;
      if (!barrado(v, x, y + 0.5, z, ex, piso(ex, ez) + OLHO, ez)) vistos++;
      if (k % 3) continue;
      const px = x + s * 1.2, pz = z + c * 1.2, g = piso(px, pz);
      if (Math.abs(g - y) <= DEGRAU && !encosta(v, px, g, pz, CORPO, GENTE, true)) pes++;
    }
    return pes < PES || vistos < VISTO ? null : { x, y, z, ry };
  }
  function noRelevo(x, z, ry) {
    if (Math.abs(x) > LIM - 20 || Math.abs(z) > LIM - 20) return null;
    const y = heightAt(x, z);
    if (y < WATER_LEVEL + 1.2 || slopeAt(x, z) > 0.5) return null;
    if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r) return null;   // a rocha desenhada passa do relevo
    if (isCityRoad(x, z) || naEmenda(x, z) || naRuina(x, z) || (pista && pista.dentro(x, z, 1))) return null;
    if (heightAt.favela && heightAt.favela.dentro(x, z, 2)) return null;     // no morro, só os dele
    return avaliar(x, z, y, ry);
  }
  /* o primeiro ponto que serve, em anéis em volta do lugar */
  function emVolta(s, r, ry) {
    const prop = s.type === 'mercado' || s.type === 'refúgio';   // o GLB passa do círculo que segura o corpo
    for (let rad = prop ? s.r - 2 : Math.max(3, r * 0.4); rad <= r + 10; rad += 3) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + rad * 0.7, c = noRelevo(s.x + Math.cos(a) * rad, s.z + Math.sin(a) * rad, ry);
        if (c) return c;
      }
    }
    return null;
  }
  /* diante da porta da torre do meio, de frente para o portão (no +z): é o que se
     vê ao entrar. A escada dela começa a 2,9 m do centro. Sem lugar ali, em volta
     do pátio */
  function noCastelo() {
    for (const rad of [1.6, 10, 7, 13]) for (let k = 0; k < 8; k++) {
      const a = Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * TAU / 8, dx = Math.sin(a) * rad, dz = Math.cos(a) * rad;
      const c = avaliar(forte.x + dx, forte.z + dz, castelo.floorY, Math.atan2(-dx, 19 - dz));
      if (c) return c;
    }
    return null;
  }

  function curto(key, { x, y, z, ry, cabe }) {
    const v = vizinhos(x, z, 2), giro = cabe ? frenteDoBau(cabe, ry, [1.3, 1.8, 2.2]) : frenteDoBau((dx, dz) => !encosta(v, x + dx, y, z + dz, CORPO, GENTE, true), ry);      // em beco e sala o que está a 1,2 m não diz o resto
    return { key, x: +x.toFixed(2), y: +y.toFixed(3), z: +z.toFixed(2), ry: +giro.toFixed(3) };
  }
  const por = (key, c) => { if (c) baus.push(curto(key, c)); return !!c; };
  /* a ordem dos sorteios é a de sempre: dois por tentativa, e o giro */
  for (let n = 0, vezes = 0; n < ESPALHADOS && vezes < 400; vezes++) {
    const x = (rng() * 2 - 1) * (LIM - 70), z = (rng() * 2 - 1) * (LIM - 70), c = noRelevo(x, z, 0);
    if (c) { por('c' + n++, { ...c, ry: rng() * TAU }); yield; }
  }
  let si = 0;
  for (const s of sites.concat(obstaculos.pois.sitios)) {
    const giro = rng() * TAU, r = s.r || 4;
    const c = s.bau ? avaliar(s.bau.x, s.bau.z, heightAt(s.bau.x, s.bau.z), giro, true) || { ...s.bau, y: heightAt(s.bau.x, s.bau.z), ry: giro }
      : s.type === 'forte' ? noCastelo() : emVolta(s, r, giro);
    if (por('s' + si, c)) si++;
    if (rng() < 0.4 && por('s' + si, emVolta(s, r + 7, rng() * TAU))) si++;
    yield;
  }
  // heliponto da Torre Nexus: a recompensa fixa de quem escala (chave 'torre')
  const topo = cidade.nexus.info.towerTopY;
  por('torre', TERRACO.map(([x, z]) => avaliar(cidade.cx + x, cidade.cz + z, topo, 0, true)).find(Boolean) || { x: cidade.cx + 4.5, y: topo, z: cidade.cz + 4.5, ry: 0 });
  baus[baus.length - 1].cai = aoPeDaTorre();
  if (morro) { for (const b of morro.baus) por(b.chave, { ...b, ry: 0 }); yield* espalharNoMorro(); }

  /* ---------------- o morro ----------------
     cada baú sai de perto de um nó dos caminhos, que o corpo faz a pé (test/favela-caminhos): em piso plano, sem encostar
     em nada, com o nó à vista e a reta até ele livre. E só abre para quem o vê: o jogo mede o braço em linha reta, e
     rente à parede ou logo abaixo da laje se abriria o baú do vizinho */
  function* espalharNoMorro() {
    const sorte = mulberry32((Number(worldSeed) ^ SAL_MORRO) >>> 0), nos = morro.caminhos.nos.map(p => [sorte(), p]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
    const lugar = p => {
      const c = morro.casas.find(q => p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1);
      if (!c) return p.y - heightAt(p.x, p.z) < 0.5 ? 'rua' : '';          // passarela e patamar de escada não: no chão os bots também o acham
      return c.uso === 'mansao' ? '' : c.uso === 'praca' || p.y > c.laje - 0.1 ? 'laje' : 'casa';
    };
    const topo = (q, x, z) => (q.superficie ? q.superficie(x, z) : q.ramp ? q.y0 + (q.y1 - q.y0) * (q.axis === 'x' ? (x - q.x0) / (q.x1 - q.x0) : (z - q.z0) / (q.z1 - q.z0)) : q.y);
    function serve(x, y, z, no) {
      const v = vizinhos(x, z, LONGE + 1), pisos = morro.pisos.filter(q => x + LONGE > q.x0 && x - LONGE < q.x1 && z + LONGE > q.z0 && z - LONGE < q.z1);
      const cotas = (px, pz) => [heightAt(px, pz), ...pisos.filter(q => px >= q.x0 && px <= q.x1 && pz >= q.z0 && pz <= q.z1).map(q => topo(q, px, pz))];
      const chao = (px, pz, de) => Math.max(...cotas(px, pz).filter(h => h <= de + DEGRAU)), dePe = (px, h, pz, r = CORPO) => !encosta(v, px, h, pz, r, GENTE, true);
      if (encosta(v, x, y - 0.1, z, RAIO, ALTO, false) || [-0.5, 0.5].some(a => [-0.5, 0.5].some(b => Math.abs(chao(x + a, z + b, y) - y) > 0.03))) return null;
      const D = Math.hypot(no.x - x, no.z - z);
      for (let d = D, h = no.y; d > 0.7; d -= 0.3) {
        const px = x + (no.x - x) * d / D, pz = z + (no.z - z) * d / D, g = chao(px, pz, h);
        if (Math.abs(g - h) > 0.3 || !dePe(px, g, pz)) return null;
        h = g;
      }
      const cabe = (dx, dz) => { const g = chao(x + dx, z + dz, y); return Math.abs(g - y) <= DEGRAU && dePe(x + dx, g, z + dz); };
      let pes = 0;
      for (let k = 0; k < 8; k++) if (cabe(Math.sin(k * TAU / 8) * 1.2, Math.cos(k * TAU / 8) * 1.2)) pes++;
      if (pes < 3) return null;
      // de 25 em 25 cm, até um palmo além do braço, e com um corpo mais fino: quem está rente ao muro cai entre dois pontos
      for (let i = -10; i <= 10; i++) for (let k = -10; k <= 10; k++) {
        const px = x + i / 4, pz = z + k / 4;
        if (i * i + k * k < 107) for (const h of cotas(px, pz)) if (Math.abs(h - y) < ANDAR && dePe(px, h, pz, CORPO - 0.18) && barrado(v, px, h + OLHO, pz, x, y + 0.5, z)) return null;
      }
      return barrado(v, no.x, no.y + OLHO, no.z, x, y + 0.5, z) ? null : { x, y, z, ry: Math.round(Math.atan2(no.x - x, no.z - z) / (TAU / 4)) * TAU / 4, cabe };
    }
    const achar = (tipo, longe) => {
      for (const p of nos) if (lugar(p) === tipo) for (const r of [1, 1.5, 2.1]) for (let k = 0, a = sorte() * TAU; k < 8; k++, a += TAU / 8) {
        const x = +(p.x + Math.sin(a) * r).toFixed(2), z = +(p.z + Math.cos(a) * r).toFixed(2), c = baus.some(b => Math.hypot(b.x - x, b.z - z) < longe) ? null : serve(x, p.y, z, p);
        if (c) return c;
      }
      return null;
    };
    for (let i = 0; i < NO_MORRO.length; i++) { por('m' + i, achar(NO_MORRO[i], 18) || achar(NO_MORRO[i], 12) || achar(NO_MORRO[i], 6)); yield; }
  }

  /* rua e praça servem: a cidade já não está lá */
  function aoPeDaTorre() {
    for (let r = TOCO / 2 + 3; r < 30; r += 2) for (let k = 0; k < 12; k++) {
      const a = Math.PI / 4 + k * TAU / 12, x = cidade.cx + Math.sin(a) * r, z = cidade.cz + Math.cos(a) * r;
      if (!naRuina(x, z) && !baus.some(b => Math.hypot(b.x - x, b.z - z) < 4)) return { x: +x.toFixed(2), y: +heightAt(x, z).toFixed(3), z: +z.toFixed(2) };
    }
    return { x: cidade.cx + TOCO, y: heightAt(cidade.cx + TOCO, cidade.cz), z: cidade.cz };
  }
  // a ronda passa por dentro d'água: aí o baú fica na margem mais perto
  function doGolem(x, z, de = null) {
    const rumo = de ? Math.atan2(de.x - x, de.z - z) : 0;
    for (const r of [4.5, 6, 8, 11, 14, 18, 22, 28]) for (let k = 0; k < 12; k++) {
      const a = rumo + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * TAU / 12, c = noRelevo(x + Math.sin(a) * r, z + Math.cos(a) * r, a);
      if (c) return curto('boss', c);
    }
    return curto('boss', noCastelo());
  }
  return { lista: baus, doGolem };
}
