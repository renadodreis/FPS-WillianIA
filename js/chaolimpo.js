//# allFunctionsCalledOnLoad
/* ================================================================
   CHÃO LIMPO — onde o mato não nasce: a pegada de tudo que é construção.

   A grama só conhecia círculos soltos (vaga de carro, castelo, atração) e a
   máscara da cidade: sobravam ~300 lâminas de pé em cada cabana, 3 400 a
   8 900 em cada base militar, 833 no mercado. Aqui cada construção diz a
   pegada DELA, tirada das mesmas peças que a desenham e que seguram bala
   (js/paredes.js, js/watchtower.js, js/maptoys-core.js) — medida copiada à
   mão envelhece no dia em que a parede muda.

   PURO (sem three, sem DOM, sem sorteio): o cliente, os bots e o servidor
   montam a mesma lista. Quem a lê:
     • a grama (js/grass.js), uma vez por pedaço, no PC, no celular e no
       tapete do VR; nenhum sorteio dela muda, só a altura da lâmina;
     • árvores, pedras e cactos (js/obstaculos.js) e as flores (game.js).

   ANTI-TRAPAÇA: fora da pegada (e da volta de 1 m) nenhuma lâmina muda.
   Mato a menos em campo aberto é wallhack contra quem está deitado nele.
   test/chao-limpo.test.js compara lâmina a lâmina.
   ================================================================ */
import { alturaDaCabana, caixaDaPeca, degrausDaCabana, pecasBase, pecasCabana, pecasRuina } from './paredes.js';
import { towerSurfaces } from './watchtower.js';
import { cabanasDe } from './telhados.js';
import { PAINEL_GALERIA, TOTEM_FOGOS, CANHAO_PECAS } from './maptoys-core.js';
import { paradasDe } from './paradas.js';
import { PLAZA, GREENS } from './citylayout.js';

/* da parede à primeira lâmina: a ponta deita com o vento (~0,3 m no normal,
   até 1 m na tempestade) e entrava pela parede com a raiz do lado de fora */
const MARGEM = 0.45;
const VOLTA = 1;              // e o mato volta à altura cheia em 1 m
const TOCO = 0.4;                    // começando daqui: mais curta, o vento a deita e ela lê como folha picada

/* Pegada: { nome, x0, x1, z0, z1 } — a caixa no MUNDO — e, quando é o caso:
     margem  outra que não a MARGEM;
     raio    a pegada é um disco (a caixa cerca o disco);
     giro    { c, s, a, b }: retângulo girado, meias-medidas a × b no eixo dele;
     menos   retângulos dentro dela em que o mato nasce (os canteiros da praça);
     desde   só o chão a partir desta altura (na margem do lago, mais de 6 m
             debaixo da ponte, o mato cresce);
     terreiro  o chão ali é terra batida (js/biomes.js, pintarTerreiros).
   Um retângulo cru {x0, x1, z0, z1} já vale (os `nus` da favela). */
const centrada = (nome, x, z, a, b, margem) => ({ nome, x0: x - a, x1: x + a, z0: z - b, z1: z + b, margem });
export const disco = (nome, x, z, raio, margem) => ({ ...centrada(nome, x, z, raio, raio, margem), raio });
/* ponto do modelo no mundo; `ry` é o rotation.y do three */
const noMundo = (x, z, ry, lx, lz) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];
/* retângulo [x0, x1, z0, z1] do modelo, girado `ry` em volta de (x, z) */
function girada(nome, x, z, ry, [x0, x1, z0, z1]) {
  const c = Math.cos(ry), s = Math.sin(ry), a = (x1 - x0) / 2, b = (z1 - z0) / 2, A = Math.abs(c), B = Math.abs(s);
  return { ...centrada(nome, ...noMundo(x, z, ry, (x0 + x1) / 2, (z0 + z1) / 2), a * A + b * B, a * B + b * A), giro: { c, s, a, b } };
}
function uniao(nome, caixas, margem) {
  const lado = (f, k) => f(...caixas.map(q => q[k]));
  return { nome, x0: lado(Math.min, 'x0'), x1: lado(Math.max, 'x1'), z0: lado(Math.min, 'z0'), z1: lado(Math.max, 'z1'), margem };
}
const dasPecas = (nome, pecas, margem) => uniao(nome, pecas.map(p => caixaDaPeca(p)), margem);
/* a construção com acabamento (js/mobilia-estrada.js): a pegada do corpo dela e, fora dele, cada
   peça do acabamento que toca o chão por si. A caixa que cerca tudo pelava os cantos onde não há
   nada desenhado */
function daConstrucao(nome, pecas) {
  const doCorpo = p => !p.casca && !p.recheio, L = [dasPecas(nome, pecas.filter(p => doCorpo(p) && p.y < 2))];
  const fora = pecas.filter(p => !doCorpo(p)).map(p => caixaDaPeca(p)).filter(c => c.y0 < 0.3).sort((p, q) => (q.x1 - q.x0) * (q.z1 - q.z0) - (p.x1 - p.x0) * (p.z1 - p.z0));
  for (const c of fora) if (!L.some(r => c.x0 >= r.x0 && c.x1 <= r.x1 && c.z0 >= r.z0 && c.z1 <= r.z1)) L.push(uniao(nome + '/fora', [c], 0.1));
  return L;
}

/* metros do ponto à pegada, sem a margem; ≤ 0 dentro */
export function distanciaDaPegada(p, x, z) {
  const dx = x - (p.x0 + p.x1) / 2, dz = z - (p.z0 + p.z1) / 2;
  if (p.raio) return Math.sqrt(dx * dx + dz * dz) - p.raio;
  const g = p.giro;
  const u = (g ? Math.abs(dx * g.c - dz * g.s) - g.a : Math.abs(dx) - (p.x1 - p.x0) / 2);
  const v = (g ? Math.abs(dx * g.s + dz * g.c) - g.b : Math.abs(dz) - (p.z1 - p.z0) / 2);
  return u <= 0 && v <= 0 ? Math.max(u, v) : Math.sqrt(Math.max(u, 0) ** 2 + Math.max(v, 0) ** 2);
}

/* os POIs são GLB: medida da MALHA deles até 6 m do chão. O mercado não é uma
   caixa (as pontas de trás e da frente são recortadas); a ilha do refúgio toca o
   chão no centro e abre até uns 1,8 m de raio */
const MERCADO = [[-4.4, 3.8, -4.65, 4.8], [-2.4, 3.35, -5.55, -4.65], [-1.4, 3.2, -5.9, -5.55], [2, 3, -6.35, -5.9], [-1, 3.4, 4.8, 6.1]];
const REFUGIO = { x: -0.1, z: -0.13, raio: 1.75 };

/* `sitios`: as construções (plano.sites); `pois` e `atracoes`: js/obstaculos.js;
   `pista` e `heightAt`: a estrada e o relevo; `extras`: retângulos de quem chega
   depois. A cidade tem máscara própria (js/citylayout.js, cityGrassFactor), as
   paradas também (js/estrada.js, semMato), e o castelo a clareira dele. */
export function pegadasDoMundo({ sitios, pois, atracoes, pista = null, heightAt, extras = [] }) {
  const L = [], noLugar = s => `${s.type}@${Math.round(s.x)},${Math.round(s.z)}`;
  for (const { x, z, flip } of cabanasDe(sitios)) {
    const nome = noLugar({ type: 'cabana', x, z }), lados = flip === null ? [true, false] : [flip];   // sem saber o lado comprido, a pegada cobre os dois
    L.push(...daConstrucao(nome, lados.flatMap(f => pecasCabana(x, z, 0, f))));
    for (const f of lados) {
      const escada = degrausDaCabana({ x, z, flip: f, y: alturaDaCabana(x, z, f, heightAt) }, heightAt);   // onde o terreno cai na frente
      if (escada.length) L.push(uniao(nome + '/escada', escada, 0.1));
    }
  }
  for (const s of sitios) {
    const nome = noLugar(s);
    if (s.type === 'ruína') {
      L.push(...daConstrucao(nome, pecasRuina(s.x, s.z, 0, [1, 1, 1, 1])));
    } else if (s.type === 'base') {
      L.push({ ...dasPecas(nome, pecasBase(s.x, s.z, 0)), terreiro: true });
      L.push({ ...centrada(nome + '/portão', s.x, s.z + 17.5, 4.2, 2.5, 0), terreiro: true });
    } else if (s.type === 'torre') {
      const t = towerSurfaces(s.x, s.z, 0);
      for (const k of ['deck', 'flightA', 'landingN', 'flightB']) L.push(uniao(`${nome}/${k}`, [t[k]], 0.3));
    } else if (s.type === 'cidade') {   // o capim furava o ladrilho da praça; nos canteiros dela ele nasce (cityGrassFactor)
      L.push({ ...disco('praça', s.x, s.z, PLAZA.r, 0.1), menos: GREENS.map(g => ({ x0: s.x + g.x0, x1: s.x + g.x1, z0: s.z + g.z0, z1: s.z + g.z1 })) });
    }
  }
  const { mercado, refugio, barris } = pois;
  for (const r of MERCADO) L.push(girada('mercado', mercado.x, mercado.z, mercado.ry, r));
  if (refugio) L.push(disco('refúgio', ...noMundo(refugio.x, refugio.z, refugio.ry, REFUGIO.x, REFUGIO.z), REFUGIO.raio));
  for (const b of barris) L.push(disco('barril', b.x, b.z, 0.42, 0.1));
  // acampamento inicial (js/amb.js)
  L.push(disco('fogueira', 2, -2, 0.85), centrada('banco', 2.2, -0.2, 0.85, 0.16), girada('tenda', 5.6, -4.2, 0.5, [-0.87, 0.87, -1.15, 1.15]));
  const { canhao, cama, galeria, fogos, xilofone } = atracoes, G = PAINEL_GALERIA;
  L.push(disco('canhão', canhao.x, canhao.z, CANHAO_PECAS.carreta.rBase));
  for (const dx of [-2.4, 2.4]) for (const dz of [-2.4, 2.4]) L.push(disco('cama elástica', cama.x + dx, cama.z + dz, 2.35));
  // do painel à alavanca (js/maptoys.js), e a tábua da melodia ao lado do xilofone (js/secrets.js)
  L.push({ nome: 'campo de tiro', x0: galeria.x - 4.9, x1: galeria.x + G.larg / 2, z0: galeria.z - G.atras - G.esp / 2, z1: galeria.z + 1.7 });
  L.push(centrada('fogos', fogos.x, fogos.z, TOTEM_FOGOS.lado / 2, TOTEM_FOGOS.lado / 2));
  // as placas encurtam para a direita: metade comprida, metade curta
  L.push(centrada('xilofone', xilofone.x - 3.45, xilofone.z, 3.45, 1.5, 0.25), centrada('xilofone', xilofone.x + 3.45, xilofone.z, 3.45, 1.26, 0.25),
    centrada('melodia', xilofone.x - 8.2, xilofone.z + 2.6, 1.5, 0.2));
  if (pista) {
    const p = pista.ponte;           // a barreira da ponte passa 6 m das cabeceiras
    L.push({ nome: 'ponte', x0: p.x0 - 6, x1: p.x1 + 6, z0: p.z - p.MEIA, z1: p.z + p.MEIA, margem: 0.1, desde: p.y - p.ESPESSURA - 6 });
    /* o muro de parada que fica na beira do chão batido: do outro lado é campo */
    for (const q of paradasDe(pista, heightAt).pecas) {
      const w = caixaDaPeca(q), m = 0.3;
      if (!q.solida || w.y0 > heightAt(q.x, q.z) + 1.4) continue;   // letreiro e cobertura não tocam no mato
      if ([w.x0 - m, w.x1 + m].some(x => [w.z0 - m, w.z1 + m].some(z => !pista.semMato(x, z)))) L.push(uniao('parada', [w], m));
    }
  }
  return L.concat(extras);
}

/* `lista` fica por REFERÊNCIA: a grama nasce antes das construções (a ordem do
   sorteio do mundo) e a lista se enche depois, antes do refazer do fim do boot */
export function criarChaoLimpo(lista = []) {
  const margemDe = p => p.margem ?? MARGEM;
  return {
    lista,
    /* o vulcão desenhado ({ VOLCANO, topo(x, z) }, js/volcano.js), posto depois:
       a saia da rocha passa do relevo, e o capim da beira a furava */
    rocha: null,
    /* o que alcança o pedaço de centro (cx, cz) e meia-largura `meia`: null, ou
       (x, z, y do chão) → fator da altura da lâmina: 0 na pegada (e no TOCO em volta
       dela), 1 a partir da VOLTA */
    pedaco(cx, cz, meia) {
      const V = this.rocha && this.rocha.VOLCANO;
      const rocha = V && Math.abs(cx - V.x) < V.r + meia && Math.abs(cz - V.z) < V.r + meia ? this.rocha : null;
      const perto = lista.filter(p => {
        const f = meia + margemDe(p) + VOLTA;
        return p.x0 - f < cx && p.x1 + f > cx && p.z0 - f < cz && p.z1 + f > cz;
      });
      if (!perto.length && !rocha) return null;
      return (x, z, y) => {
        if (rocha && rocha.topo(x, z) > y - 0.05) return 0;
        let k = 1;
        for (const p of perto) {
          if (y < p.desde || (p.menos && p.menos.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1))) continue;
          const d = distanciaDaPegada(p, x, z) - margemDe(p);
          if (d <= TOCO) return 0;
          if (d < k * VOLTA) k = d / VOLTA;
        }
        return k;
      };
    },
    /* o disco de raio r encosta em alguma construção? (árvore, pedra, flor) */
    toca: (x, z, r = 0) => lista.some(p => x > p.x0 - r && x < p.x1 + r && z > p.z0 - r && z < p.z1 + r && distanciaDaPegada(p, x, z) < r),      // a caixa antes da conta: eram 50 ms do boot
  };
}
