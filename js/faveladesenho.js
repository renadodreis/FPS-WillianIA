//# allFunctionsCalledOnLoad
/* ================================================================
   A FAVELA DESENHADA. O dado (casas, paredes, pisos, caminhos) é de
   js/favela.js e os móveis, de js/favelamoveis.js; aqui só há malha.

   A REGRA: toda caixa de `pecas` é desenhada exatamente onde está, face por
   face, e a pele sai de onde a face mora (qual casa, qual andar, dentro ou
   fora). Assim o que se vê é o que segura bala, por construção. O que se
   acrescenta por cima (janela, cano, fio, roupa) é rente à parede ou vazado.

   SÃO SEIS COMANDOS DE DESENHO, um material nas malhas:
     - `favelaCasca0/1`: parede, laje, chão, janela e móvel grande, metade norte
       e metade sul. Quem faz sombra vem primeiro no índice.
     - `favelaMiudo0/1`: peitoril, roupa, vergalhão, móvel de dentro. Some além
       de LONGE_MIUDO e não faz sombra.
     - `favelaFios`: a fiação e os alambrados, em linhas.
     - `favelaVagalumes`: o halo de cada lâmpada, só de noite.
   ================================================================ */
import * as THREE from 'three';
import { Obra, E, clamp } from './favelaobra.js';
import { PELE as P, TRACO as T, CIMENTO, pilhaDePeles, mapaDeLuz, peleDaFavela } from './pelefavela.js';
import { atlasDaFavela } from './favelaatlas.js';
import { doEixo } from './favelamoveis.js';
import { degrausDaEscadaria, folgaDaEscadaria, topoDaEscadaria } from './favela.js';
import { SOBE, deQuintal, jeitoDaCasa, paredes } from './favelaparede.js';
import { fachadas } from './favelafachada.js';
import { desenharMoveis } from './favelapecas.js';
import { enfeitar } from './favelaenfeites.js';
import { lugares } from './favelalugares.js';

const LONGE_MIUDO = 75, LONGE_MIUDO_CELULAR = 48; const FOLGA_DA_CAIXA = 15;
/* A TINTA SAI EM OUTRO NÚCLEO (js/favelaoficina.js) enquanto a malha se monta aqui: era quase metade do tempo do morro no
   carregamento. Onde não há worker com tela, ou se ele falhar ou calar por 20 s, `monta` pinta aqui mesmo, como antes. */
function abrirOficina(escala) {
  if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function') return null;
  const o = { falta: true, tinta: null };
  try {
    const w = new Worker(new URL('./favelaoficina.js', import.meta.url), { type: 'module' });
    const fim = tinta => { if (!tinta) console.warn('[favela] a oficina não entregou a tinta: a página pinta o morro'); o.tinta = tinta; o.falta = false; w.terminate(); clearTimeout(prazo); }, prazo = setTimeout(fim, 20000, null);
    w.onmessage = e => fim(e.data); w.onerror = () => fim(null); w.postMessage(escala);
  } catch { return null; }
  return o;
}
/* ================================================================
   Todo objeto do three nasce aqui, dentro do `noSeed` de quem chama; o trabalho
   (malha e textura) é de `monta`, um gerador: cada `next()` são poucos ms, e o menu
   os gasta quadro a quadro (`adiantar`). Quem entra na partida antes do fim leva o
   resto no primeiro `update`. Ele devolve 'malha' quando a geometria está pronta e só
   falta tinta, e 'espera' enquanto a tinta não chega do outro núcleo
   ================================================================ */
export function desenharFavela({ scene, montada, heightAt, csmMat, celular = false, subir = null }) {
  const mat = csmMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }));
  mat.name = 'favela';
  const casca = [0, 1].map(i => new Obra(`favelaCasca${i}`, mat, true)), miudo = [0, 1].map(i => new Obra(`favelaMiudo${i}`, mat, false)), fios = [], halos = [], lampadas = [];
  for (const o of miudo) o.leve = celular;                    // no telefone, sem peitoril nem bojo de lâmpada: têm 1 ou 2 px
  const zMeio = montada.lugar.z, B = z => (z < zMeio ? 0 : 1);
  const moveis = montada.moveis, pecas = montada.pecas.filter(p => !p.movel), casas = montada.casas;
  const K = { casca, miudo, B, fios, halos, lampadas, heightAt, montada, moveis, pecas, casas, celular, cartazes: 0, reservas: [], usadas: [] };      // `reservas`: pedaço de parede já ocupado, de que a janela desvia; `usadas`: pichação e cartaz, e onde estão
  const rotas = montada.caminhos.arestas.map(([a, b]) => [montada.caminhos.nos[a], montada.caminhos.nos[b]]);
  /* metros até o caminho mais perto, no plano (9 = longe) */
  K.daRota = (x, z) => { let d = 9; for (const [a, b] of rotas) { if (Math.abs(a.x - x) > 9 && Math.abs(b.x - x) > 9) continue; const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); d = Math.min(d, Math.hypot(a.x + dx * t - x, a.z + dz * t - z)); } return d; };

  const cx = montada.lugar, ext = casas.reduce((q, c) => ({ x0: Math.min(q.x0, c.x0), x1: Math.max(q.x1, c.x1), z0: Math.min(q.z0, c.z0), z1: Math.max(q.z1, c.z1), y: Math.min(q.y, c.yBase) }), { x0: cx.x, x1: cx.x, z0: cx.z, z1: cx.z, y: Infinity });
  const luz = mapaDeLuz(THREE, { x0: ext.x0 - 14, x1: ext.x1 + 10, z0: ext.z0 - 10, z1: ext.z1 + 10, y0: ext.y, lampadas, obras: pecas.filter(p => !p.noCollide || p.y1 - p.y0 > 0.5), chao: heightAt });
  const escala = celular ? 0.5 : 1, pilha = pilhaDePeles(THREE), atlas = atlasDaFavela(THREE, escala), oficina = abrirOficina(escala), u = peleDaFavela(THREE, mat, { pilha: pilha.tex, atlas: atlas.tex, luz });
  const obras = [...casca, ...miudo], linhas = malhaDeFios(), brilho = malhaDeHalos(u), malhas = obras.map(o => o.m);
  const quebraveis = [];                                             // o que quebra (js/quebraveis.js), quando a malha estiver pronta

  const monta = (function* () {
    arruma(K); yield;
    yield* paredes(K); yield;
    yield* chao(K); yield;
    escadarias(K); yield;
    longarinas(K); yield;
    yield* enfeitar(K);        // antes das fachadas: a janela desvia do mural
    yield* lugares(K);
    yield* fachadas(K); yield;
    yield* desenharMoveis(K); yield;
    for (const o of obras) { o.fecha(); yield; }
    linhas.enche(fios); brilho.enche(halos); fios.length = halos.length = 0;
    quebraveis.push(...quebraveisDoMorro(obras, brilho.m.geometry)); yield;
    yield 'malha';
    yield* luz.pinta;
    while (oficina && oficina.falta) yield 'espera';
    for (const [i, q] of [pilha, atlas].entries()) {
      const tinta = oficina && oficina.tinta ? oficina.tinta[i] : yield* q.pinta;
      if (q === atlas && subir) yield* subir(q.tex, tinta);          // 16 MB: em faixas, um passo cada (js/subirtextura.js)
      else { q.tex.image.data = tinta; q.tex.needsUpdate = true; }
    }
    scene.add(...malhas, linhas.m, brilho.m);        // só com a tinta seca: textura vazia é casa preta
  })();

  const _p = new THREE.Vector3(), longe = celular ? LONGE_MIUDO_CELULAR : LONGE_MIUDO;
  /* onde o morro pode ser desenhado: as caixas do dado com folga (o chão e o arrimo passam 8 m delas). Quem está a mais
     que o `far` da câmera daqui não vê nada dele (test/solo-sem-compilar confere a malha pronta dentro) */
  const caixa = pecas.reduce((q, p) => q.expandByPoint(_p.set(p.x0, p.y0, p.z0)).expandByPoint(_p.set(p.x1, p.y1, p.z1)), new THREE.Box3()).expandByScalar(FOLGA_DA_CAIXA);
  let falta = true;
  return {
    monta, malhas: [...malhas, linhas.m, brilho.m], uniforms: u, moveis, lampadas, caixa, quebraveis,
    /* até `ms` de montagem; devolve se ainda falta. Esperando a tinta, não insiste: ela chega entre um quadro e outro */
    adiantar(ms = Infinity) {
      for (let t = performance.now(), q; falta && (q = monta.next()).value !== 'espera' && performance.now() - t < ms;) falta = !q.done;
      return falta;
    },
    get falta() { return falta; },
    /* `noite` e `ouro` são o Env.nightK e o Env.goldenK do quadro: como na cidade, as luzes acendem no fim da tarde.
       `leve`: no headset cada malha é desenhada uma vez por olho, e o detalhe miúdo some na distância do celular */
    update(camera, noite, ouro = 0, leve = false, t = performance.now() / 1000) {
      if (falta) this.adiantar();
      noite = Math.max(noite, ouro * 0.4);
      u.uNoite.value = noite; u.uTempo.value = t % 3600;
      brilho.m.visible = noite > 0.03;
      _p.setFromMatrixPosition(camera.matrixWorld);
      brilho.m.material.uniforms.uLonge.value = camera.far;
      const perto = (leve ? LONGE_MIUDO_CELULAR : longe) * Math.max(1, camera.projectionMatrix.elements[5] / 1.3);      // a luneta aproxima
      for (const o of miudo) o.m.visible = o.m.geometry.boundingBox.distanceToPoint(_p) < perto;
      linhas.m.visible = linhas.m.geometry.boundingSphere.distanceToPoint(_p) < 160;
    },
  };
}
/* O QUE QUEBRA NO MORRO, no formato de js/quebraveis.js: cada marca de `quebra` (js/favelapecas.js) é um objeto, e eles se
   juntam por malha em lugares de CELULA m (um lugar só por malha faria toda bala que entra no morro olhar todos). A janela
   acesa leva o halo dela junto (`ecos`: a cor dele vai a zero quando ela apaga; só o tamanho não bastava, o ponto tem piso de 4 px) */
const CELULA = 10;
function quebraveisDoMorro(obras, halos) {
  const porLugar = new Map();
  for (const o of obras) for (const q of o.quebras || []) {
    const x = (q.x0 + q.x1) / 2, y = (q.y0 + q.y1) / 2, z = (q.z0 + q.z1) / 2, k = o.m.name + ':' + Math.floor(x / CELULA) + ':' + Math.floor(z / CELULA);
    if (!porLugar.has(k)) porLugar.set(k, { malha: o.m, nome: 'morro', pecas: [] });
    const p = { x, y, z, w: q.x1 - q.x0, h: q.y1 - q.y0, d: q.z1 - q.z0, cor: q.op.cor ?? 0xb9d7df, quebra: { tipo: q.tipo }, tela: !!q.op.tela, vidro: !!q.op.vidro, normal: q.op.normal || null };
    porLugar.get(k).pecas.push({ p, v0: q.v0, n: q.n, morta: q.op.morta || null, ecos: q.op.halo >= 0 ? [{ geo: halos, v0: q.op.halo, n: 1, morta: { aHalo: [0, 0, 0, 0] } }] : null });
  }
  for (const o of obras) o.quebras = null;
  return [...porLugar.values()];
}
/* até onde vai a planta, meia largura e altura: ela passa da caixa de bala do vaso, e tapava a pichação atrás dele */
const COPA = { vaso: [0.3, 0.9], pneu: [0.35, 1.15], vasoLuxo: [0.45, 1.8] };
/* o que os desenhistas perguntam: quem tapa quem, de quem é a parede, onde é o jardim */
function arruma(K) {
  const { pecas, casas, montada } = K;
  /* as caixas por célula: dona da casa, vizinha que tapa, parede ao lado */
  const G = 4, grade = new Map();
  for (const b of pecas) for (let i = Math.floor((b.x0 - 0.1) / G); i <= (b.x1 + 0.1) / G; i++) for (let j = Math.floor((b.z0 - 0.1) / G); j <= (b.z1 + 0.1) / G; j++) { const k = i * 1000 + j; if (!grade.has(k)) grade.set(k, []); grade.get(k).push(b); }
  const perto = (x, z) => grade.get(Math.floor(x / G) * 1000 + Math.floor(z / G)) || [];
  K.pecaEm = (x, y, z) => { for (const b of perto(x, z)) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y > b.y0 && y < b.y1 && !b.noBullet) return b; return null; };
  K.dentroDePeca = (x, y, z) => !!K.pecaEm(x, y, z);
  /* face de móvel a menos de 10 cm da parede ou do chão: do lado de cá ninguém a vê */
  const _q = [0, 0, 0];
  K.colada = (lado, f, u0, u1, v0, v1) => {
    const x = lado === 'L' || lado === 'O', y = lado === 'T' || lado === 'B', s = lado === 'L' || lado === 'S' || lado === 'T' ? 0.1 : -0.1, du = (u1 - u0) * 0.04, dv = (v1 - v0) * 0.04;
    for (let i = 0; i < 5; i++) {
      const u = i === 4 ? (u0 + u1) / 2 : i & 1 ? u1 - du : u0 + du, v = i === 4 ? (v0 + v1) / 2 : i & 2 ? v1 - dv : v0 + dv;
      _q[0] = x ? f + s : u; _q[1] = y ? f + s : v; _q[2] = x ? u : y ? v : f + s;
      if (!K.dentroDePeca(..._q)) return false;
    }
    return true;
  };
  /* o quanto da face está encostado noutras caixas: 2 é tudo (não se desenha), 1 é um pedaço, 0 é nada. Soma as
     vizinhas e a terra: a parede atrás de duas casas, ou de uma casa e do barranco, não some atrás de nenhum sozinho */
  K.tapada = (b, lado, u0, u1, v0, v1) => {
    const x = lado === 'L' || lado === 'O', y = lado === 'T' || lado === 'B', f = lado === 'L' ? b.x1 + 0.015 : lado === 'O' ? b.x0 - 0.015 : lado === 'S' ? b.z1 + 0.015 : lado === 'N' ? b.z0 - 0.015 : lado === 'T' ? b.y1 + 0.015 : b.y0 - 0.015, e = 0.012, R = [];
    const [i0, i1, j0, j1] = (x ? [f, f, u0, u1] : y ? [u0, u1, v0, v1] : [u0, u1, f, f]).map(q => Math.floor(q / G));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const q of grade.get(i * 1000 + j) || []) {
      if (q === b || q.noBullet || !(x ? f > q.x0 && f < q.x1 : y ? f > q.y0 && f < q.y1 : f > q.z0 && f < q.z1)) continue;
      const a0 = (x ? q.z0 : q.x0) - e, a1 = (x ? q.z1 : q.x1) + e, c0 = (y ? q.z0 : q.y0) - e, c1 = (y ? q.z1 : q.y1) + e;
      if (a0 >= u1 || a1 <= u0 || c0 >= v1 || c1 <= v0) continue;
      if (a0 < u0 && a1 > u1 && c0 < v0 && c1 > v1) return 2;
      R.push([a0, a1, c0, c1]);
    }
    if (!R.length) return 0;
    const terra = (a, b_) => { let m = Infinity; for (let i = 0; i <= 8; i++) { const u = a + (b_ - a) * i / 8; m = Math.min(m, x ? K.heightAt(f, u) : K.heightAt(u, f)); } return m - 0.06; };
    const corte = (k, a, b_) => { const l = [a, b_]; for (const r of R) { if (r[k] > a) l.push(r[k]); if (r[k + 1] < b_) l.push(r[k + 1]); } return l.sort((p, q) => p - q); }, us = corte(0, u0, u1), vs = corte(2, v0, v1);
    for (let i = 1; i < us.length; i++) for (let k = 1; k < vs.length; k++) { const u = (us[i - 1] + us[i]) / 2, v = (vs[k - 1] + vs[k]) / 2; if (!R.some(r => u > r[0] && u < r[1] && v > r[2] && v < r[3]) && (y || vs[k] > terra(us[i - 1], us[i]))) return 1; }
    return 2;
  };
  /* outra peça, antes desta na lista, com a face no mesmo plano por cima de um pedaço desta: a desta vai rente, senão as duas tremem */
  const ordem = new Map(pecas.map((b, i) => [b, i])), PLANO = { L: 'x1', O: 'x0', S: 'z1', N: 'z0', T: 'y1', B: 'y0' };
  K.empata = (b, lado, u0, u1, v0, v1) => {
    const x = lado === 'L' || lado === 'O', y = lado === 'T' || lado === 'B', q0 = PLANO[lado], f = b[q0], [i0, i1, j0, j1] = (x ? [f, f, u0, u1] : y ? [u0, u1, v0, v1] : [u0, u1, f, f]).map(q => Math.floor(q / G));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const q of grade.get(i * 1000 + j) || []) {
      if (q === b || q.noBullet || Math.abs(q[q0] - f) > 0.004 || ordem.get(q) > ordem.get(b)) continue;
      if (Math.min(u1, x ? q.z1 : q.x1) - Math.max(u0, x ? q.z0 : q.x0) > 0.01 && Math.min(v1, y ? q.z1 : q.y1) - Math.max(v0, y ? q.z0 : q.y0) > 0.01) return true;
    }
    return false;
  };
  /* parede, móvel, placa ou touceira de pé a menos de 0,9 m deste pedaço de face, por mais de um décimo dele: ali não se escreve nada, ninguém lê */
  const doMovel = new Map(); K.anota = q => { for (let i = Math.floor(q.x0 / G); i <= q.x1 / G; i++) for (let j = Math.floor(q.z0 / G); j <= q.z1 / G; j++) { const k = i * 1000 + j; if (!doMovel.has(k)) doMovel.set(k, []); doMovel.get(k).push(q); } };
  for (const m of K.moveis) { m.caixas.forEach(K.anota); const c = COPA[m.tipo]; if (c) K.anota({ x0: m.x - c[0], x1: m.x + c[0], y0: m.y, y1: m.y + c[1], z0: m.z - c[0], z1: m.z + c[0] }); }
  K.escondido = (lado, f, u0, u1, y0, y1) => {
    const x = lado === 'L' || lado === 'O', s = lado === 'L' || lado === 'S' ? 1 : -1, d0 = Math.min(f + s * 0.02, f + s * 0.9), d1 = Math.max(f + s * 0.02, f + s * 0.9); let n = 0;
    for (let i = 0; i < 10; i++) {
      const u = u0 + (u1 - u0) * (i + 0.5) / 10, tapa = q => (x ? q.x0 < d1 && q.x1 > d0 && u > q.z0 && u < q.z1 : q.z0 < d1 && q.z1 > d0 && u > q.x0 && u < q.x1) && q.y0 < y1 - 0.05 && q.y1 > y0 + 0.05;
      if ([d0, d1].some(d => { const k = Math.floor((x ? d : u) / G) * 1000 + Math.floor((x ? u : d) / G); return (grade.get(k) || []).some(q => !q.noBullet && tapa(q)) || (doMovel.get(k) || []).some(tapa); })) n++;
    }
    return n > 1;
  };
  const porId = new Map(casas.map(c => [c.id, c]));
  K.dona = b => porId.get(b.casa) || null;
  K.jeitos = new Map(casas.map(c => [c, jeitoDaCasa(c)]));
  // o jardim do chefe: o retângulo dentro do muro comprido e dos dois portões
  const longos = pecas.filter(p => p.parte === 'muro' && p.z1 - p.z0 > 30), portoes = montada.portoes || [];
  K.jardim = portoes.length > 1 && longos.length ? { x0: Math.min(...longos.map(p => p.x1)), x1: Math.max(...longos.map(p => p.x0)), z0: Math.min(...portoes.map(p => p.z)), z1: Math.max(...portoes.map(p => p.z)) } : null;
  // o flanco da escada do campinho, que a quadra inteira vê: vira um mural só
  const campo = montada.marcos && montada.marcos.campinho, lances = campo ? pecas.filter(p => p.parte === 'degrau' && Math.abs(p.x0 - campo.x1) < 0.2 && p.z0 > campo.z0) : [];
  if (lances.length > 4) K.flanco = { x: lances[0].x0, z0: Math.min(...lances.map(p => p.z0)), z1: Math.max(...lances.map(p => p.z1)) + 2.6, y0: Math.min(...lances.map(p => p.y0)), y1: Math.max(...lances.map(p => p.y1)) };
}
/* ================================================================
   CHÃO: tira sobre o relevo, nunca grama. Na beira da estrada ele acompanha a
   curva dela (terra batida, meio-fio caiado, calçada); depois é cimento entre as
   casas, terra no barranco, jardim na mansão e quadra pintada no campinho
   ================================================================ */
const G = 5;                                                        // o passo da grade do relevo
const suave = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/* a quantos metros do eixo o chão do morro começa: no largo ele encosta no asfalto, no resto a beira é da estrada */
const beiraEm = z => 9.4 - 3.8 * suave(z, 1, 7) * (1 - suave(z, 38, 44)), CALCADA = [9.4, 12.3];
/* o pedaço do polígono em que a coordenada `k` passa de `v` (`s` = 1) ou não chega nela (-1) */
function corta(pol, v, s, k) {
  const out = [];
  for (let i = 0; i < pol.length; i++) {
    const p = pol[i], q = pol[(i + 1) % pol.length], f = (p[k] - v) * s, g = (q[k] - v) * s;
    if (f >= 0) out.push(p);
    if ((f > 0 && g < 0) || (f < 0 && g > 0)) { const t = f / (f - g); out.push(p.map((c, j) => c + (q[j] - c) * t)); }
  }
  return out;
}
/* pinta um polígono [x, z] que cabe numa célula do relevo: cortado na diagonal dela, cada metade é plana e assenta exata.
   `pele` é a cara, ou uma função do pedaço (triângulo ou quadrilátero) que a devolve; `peso` vai no uv de cada vértice */
function pinta(K, pol, pele, sobe = SOBE, peso = null) {
  if (pol.length < 3) return;
  const { heightAt } = K, cx = pol.reduce((s, p) => s + p[0], 0) / pol.length, cz = pol.reduce((s, p) => s + p[1], 0) / pol.length, soma = (Math.floor(cx / G) + Math.floor(cz / G) + 1) * G, o = K.casca[K.B(cz)];
  for (const s of [1, -1]) {
    const t = corta(pol.map(([x, z]) => [x, z, x + z]), soma, s, 2), n = o.n; let area = 0;
    for (let i = 2; i < t.length; i++) area += Math.abs((t[i - 1][0] - t[0][0]) * (t[i][1] - t[0][1]) - (t[i][0] - t[0][0]) * (t[i - 1][1] - t[0][1]));
    if (area < 2e-3) continue;
    const e = typeof pele === 'function' ? pele(t) : pele;
    for (const [x, z] of t) { const nx = heightAt(x - 1.5, z) - heightAt(x + 1.5, z), nz = heightAt(x, z - 1.5) - heightAt(x, z + 1.5), l = Math.hypot(nx, 3, nz); o.ponto(x, heightAt(x, z) + sobe, z, nx / l, 3 / l, nz / l, peso ? peso(x, z) : 0, 0, e, e.ao); }
    for (let i = 2; i < t.length; i++) o.tri(n, n + i - 1, n + i, false);
  }
}
const retangulo = (a, b, c, d) => [[a, c], [a, d], [b, d], [b, c]];
/* o que sobra do retângulo [a, b] x [c, d] fora de `f` */
function fora(a, b, c, d, f) {
  if (!f || a >= f.x1 || b <= f.x0 || c >= f.z1 || d <= f.z0) return [[a, b, c, d]];
  const p = Math.max(a, f.x0), q = Math.min(b, f.x1); return [[a, p, c, d], [q, b, c, d], [p, q, c, Math.max(c, f.z0)], [p, q, Math.min(d, f.z1), d]].filter(r => r[1] - r[0] > 0.01 && r[3] - r[2] > 0.01);
}
/* QUANTO DE CIMENTO TEM CADA PONTO DO CHÃO, de 0 (terra) a 1. O largo é todo cimentado; o resto, até 3 m de um caminho e
   da porta de quem mora na rua, em volta das casas e na beira de terraço de cimento. É medida contínua, e quem desenha a
   divisa é o ruído do shader: decidido por ladrilho, o largo saía cortado a faca, metade terra, e na encosta a terra tapava
   o pé das casas */
function cimentado(K) {
  const visto = new Map(), daRua = K.casas.filter(c => c.x0 < 466), terracos = K.pecas.filter(p => p.parte === 'aterro' && !deQuintal(p));
  const longe = (c, x, z) => Math.max(c.x0 - x, x - c.x1, c.z0 - z, z - c.z1);
  return (x, z) => {
    const k = Math.round(x * 100) * 1e5 + Math.round(z * 100); let w = visto.get(k);
    if (w === undefined) {
      w = Math.max(1 - suave(K.daRota(x, z), 3, 4.8), suave(z, -1, 2) * (1 - suave(z, 43, 46)) * (1 - suave(x, 466, 469)));
      if (w < 1) for (const c of K.casas) w = Math.max(w, 1 - suave(longe(c, x, z), 2.4, 4));
      if (w < 1) for (const c of terracos) w = Math.max(w, 1 - suave(longe(c, x, z), 1, 2.8));
      if (w < 1) for (const c of daRua) if (x < c.x0) w = Math.max(w, 1 - suave(Math.max(c.x0 - x - 4, c.z0 - z, z - c.z1), 2.4, 4));
      visto.set(k, w);
    }
    return w;
  };
}
function* chao(K) {
  const { casca, B, heightAt, montada, casas } = K, M = montada.marcos || {}, nus = montada.nus, jardim = K.jardim, campo = M.campinho ? daQuadra(M.campinho) : null, peso = cimentado(K);
  // a faixa da escada de fora é da casa, mas embaixo dela é chão
  const casa = (x, z) => casas.some(q => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && !(q.escada && x > q.escada.x0 && z > q.escada.z0 && z < q.escada.z1));
  const soCasa = (a, b, c, d) => { if (!casas.some(q => a < q.x1 && b > q.x0 && c < q.z1 && d > q.z0)) return false; for (let i = 0.02; i < 1; i += 0.24) for (let k = 0.02; k < 1; k += 0.24) if (!casa(a + (b - a) * i, c + (d - c) * k)) return false; return true; };
  const x1 = Math.max(...nus.map(n => n.x1)), z0 = Math.min(...nus.map(n => n.z0)), z1 = Math.max(...nus.map(n => n.z1));
  const cara = (p, cor, op = {}) => E(p, cor, { tr: T.RENTE, ...op }), CIM = cara(P.CIMENTO, CIMENTO), TER = cara(P.TERRA, 0x9d6f49), MISTO = cara(P.TERRA, 0x9d6f49, { tr: T.RENTE | T.GIRA }), GRA = cara(P.TERRA, 0x6f9a44), PED = cara(P.PEDRA, 0xc2b8a6), CAL = cara(P.CIMENTO, 0xb4aa99, { sem: 90 }), ROCHA = cara(P.PEDRA, 0x8f8576);
  const caimento = (x, z) => 10 * Math.hypot(heightAt(x + 0.05, z) - heightAt(x - 0.05, z), heightAt(x, z + 0.05) - heightAt(x, z - 0.05)), meio = (t, i) => t.reduce((q, p) => q + p[i], 0) / t.length;
  const solo = t => { const w = t.map(p => peso(p[0], p[1])), a = Math.min(...w), b = Math.max(...w); return b < 0.5 && caimento(meio(t, 0), meio(t, 1)) > 1.15 ? ROCHA : a > 0.999 ? CIM : b < 0.001 ? TER : MISTO; };
  const ponto = (x, z) => { const d = doEixo(heightAt, x, z); return [x, z, d, d - beiraEm(z)]; }, noJardim = (x, z) => jardim && x >= jardim.x0 - 1 && z >= jardim.z0 - 1 && z < jardim.z1 - 1, dePedra = (x, z) => K.daRota((Math.floor(x * 2 / G) + 0.5) * G / 2, (Math.floor(z * 2 / G) + 0.5) * G / 2) < 1.5;
  // na beira e no jardim, ladrilho menor
  const beira = (i, k) => doEixo(heightAt, i + G / 2, k + G / 2) < CALCADA[1] + G, corte = (i, k) => (noJardim(i, k) || beira(i, k) || k < z0 + G || k >= z1 - G ? 2 : 1);
  /* o cimento que se vê no ponto: a tela interpola o peso dos cantos do ladrilho, e o do ponto sozinho dava terra onde já é calçada */
  const visto = (x, z) => { const l = G / corte(Math.floor(x / G) * G, Math.floor(z / G) * G), a = Math.floor(x / l) * l, c = Math.floor(z / l) * l, u = (x - a) / l, v = (z - c) / l; return (peso(a, c) * (1 - u) + peso(a + l, c) * u) * (1 - v) + (peso(a, c + l) * (1 - u) + peso(a + l, c + l) * u) * v; };
  /* onde o mato pode nascer: na terra e na grama do jardim. Na calçada, no cimento e no caminho, nunca */
  K.temTerra = (x, z) => (noJardim(Math.floor(x / G) * G, Math.floor(z / G) * G) ? ![-0.3, 0.3].some(a => dePedra(x + a, z - 0.3) || dePedra(x + a, z + 0.3)) : visto(x, z) < 0.12 && doEixo(heightAt, x, z) > CALCADA[1] + 0.4);
  for (let i = 445, n = 0; i < x1; i += G) for (let k = Math.floor(z0 / G) * G; k < z1; k += G) {
    if (++n % 20 === 0) yield;          // o chão inteiro de uma vez era o passo mais longo do morro (30 a 50 ms no PC)
    const rico = noJardim(i, k), naBeira = beira(i, k), S = corte(i, k), l = G / S;
    for (let u = 0; u < S; u++) for (let v = 0; v < S; v++) for (const [a, b, c, d] of fora(i + u * l, Math.min(i + u * l + l, x1), Math.max(k + v * l, z0), Math.min(k + v * l + l, z1), campo)) {
      if (b - a < 0.01 || d - c < 0.01 || soCasa(a, b, c, d)) continue;
      let pol = retangulo(a, b, c, d);
      if (naBeira) {
        // a distância interpola pela aresta, que é a mesma nos dois ladrilhos: a faixa sai contínua
        pol = corta(pol.map(p => ponto(...p)), 0, 1, 3);
        pinta(K, corta(pol, CALCADA[0], -1, 2), CIM);               // no largo o cimento vai até o asfalto
        pol = corta(pol, CALCADA[0], 1, 2);
        pinta(K, corta(pol, CALCADA[1], -1, 2), CAL);
        pol = corta(pol, CALCADA[1], 1, 2);
      }
      pinta(K, pol, rico ? (dePedra((a + b) / 2, (c + d) / 2) ? PED : GRA) : solo, SOBE, peso);
    }
  }
  meioFio(K, z0, z1);
  // valeta: a água corre no canto do beco, num rasgo escuro e molhado; em um beco de cada três ela já ganhou tampa de concreto
  (montada.vias || []).filter(v => v.z1 - v.z0 > 3).forEach((v, i) => { const x = v.x1 - 0.32, l = i % 3 === 1 ? 0.2 : 0.13; casca[B((v.z0 + v.z1) / 2)].face('T', v.y + SOBE + 0.012, x - l, x + l, v.z0 + 0.6, v.z1 - 0.6, i % 3 === 1 ? E(P.CONCRETO, 0xc4bbab, { tr: T.RENTE }) : E(P.CIMENTO, 0x3f3c34, { tr: T.RENTE | T.POLIDO })); });
  if (M.campinho) quadra(K, M.campinho);
}
/* a cal no meio-fio, seguindo o eixo da pista, e a junta de dilatação da calçada */
function meioFio(K, z0, z1) {
  const { heightAt } = K, eixo = heightAt.pista && heightAt.pista.circuito.pontos, cal = E(P.LISO, 0xd9d5c9, { tr: T.RENTE });
  if (!eixo) return;
  const em = (p, d, sobe) => { const x = p.x - p.tz * d, z = p.z + p.tx * d; return [x, heightAt(x, z) + sobe, z]; };          // `lado` positivo é o do morro
  for (let i = 0; i < eixo.length; i++) {
    const p = eixo[i], q = eixo[(i + 1) % eixo.length], a = em(p, CALCADA[0], 0.055), b = em(q, CALCADA[0], 0.055);
    if (a[0] < 445 || Math.min(a[2], b[2]) < z0 || Math.max(a[2], b[2]) > z1) continue;
    K.casca[K.B(a[2])].quad(a, em(p, CALCADA[0] + 0.16, 0.055), em(q, CALCADA[0] + 0.16, 0.055), b, cal);
    K.fios.push(...em(p, CALCADA[0] + 0.16, 0.06), ...em(p, 11.5, 0.06));
  }
}
/* a quadra: piso verde, área em outra cor e as linhas. Uma tinta ao lado da outra, e não por cima: empilhadas, a de cima
   ficava a 9,5 cm do chão e cobria o pé do baú */
function daQuadra(q) { const gols = (q.gols || []).map(g => g.z).sort((a, b) => a - b); return { x0: q.x0 + 0.5, x1: q.x1 - 0.5, z0: gols.length > 1 ? gols[0] + 0.35 : q.z0 + 1, z1: gols.length > 1 ? gols[1] - 0.35 : q.z1 - 1 }; }
function quadra(K, q) {
  const { x0, x1, z0, z1 } = daQuadra(q), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = 0.05, RISCO = SOBE + 0.012;
  const cor = c => E(P.CIMENTO, c, { tr: T.RENTE }), b = cor(0xc9c4b6);
  const faixa = (a, b_, c, d, e, sobe) => { for (let i = Math.floor(a / G) * G; i < b_; i += G) for (let k = Math.floor(c / G) * G; k < d; k += G) { const p = Math.max(a, i), r = Math.min(b_, i + G), s = Math.max(c, k), t = Math.min(d, k + G); if (r > p + 1e-3 && t > s + 1e-3) pinta(K, retangulo(p, r, s, t), e, sobe); } };
  const verde = cor(0x2f7f5a), barro = cor(0xc8653a); faixa(x0, x1, z0 + 3.4, z1 - 3.4, verde, SOBE);
  for (const [a, c] of [[z0, z0 + 3.4], [z1 - 3.4, z1]]) { faixa(cx - 3.2, cx + 3.2, a, c, barro, SOBE); faixa(x0, cx - 3.2, a, c, verde, SOBE); faixa(cx + 3.2, x1, a, c, verde, SOBE); }
  for (const [a, b_, c, d] of [[x0, x1, z0, z0 + 2 * L], [x0, x1, z1 - 2 * L, z1], [x0, x0 + 2 * L, z0, z1], [x1 - 2 * L, x1, z0, z1], [x0, x1, cz - L, cz + L], [cx - 3.2, cx + 3.2, z0 + 3.4 - L, z0 + 3.4 + L], [cx - 3.2, cx + 3.2, z1 - 3.4 - L, z1 - 3.4 + L], [cx - 3.2 - L, cx - 3.2 + L, z0, z0 + 3.4], [cx + 3.2 - L, cx + 3.2 + L, z0, z0 + 3.4], [cx - 3.2 - L, cx - 3.2 + L, z1 - 3.4, z1], [cx + 3.2 - L, cx + 3.2 + L, z1 - 3.4, z1]]) faixa(a, b_, c, d, b, RISCO);
  const o = K.casca[K.B(cz)], y = (x, z) => K.heightAt(x, z) + RISCO, R = 2.1, N = 18;
  for (let i = 0; i < N; i++) { const p = (k, r) => { const t = k / N * Math.PI * 2, x = cx + Math.sin(t) * r, z = cz + Math.cos(t) * r; return [x, y(x, z), z]; }; o.quad(p(i, R + L), p(i + 1, R + L), p(i + 1, R - L), p(i, R - L), b); }
}

/* ---------------- escadaria: degraus sobre a rampa do relevo ---------------- */
const MOSAICO = [0xd8392b, 0xf2b81f, 0x2f8f5a, 0x2466b0, 0xe8762c, 0xf0ead8, 0x8a2f7a, 0x28a0b8];
/* a principal é a das cores; nas vielas, cada morador pintou a sua. Sem cor elas liam como rampa cinza */
const VIELAS = [MOSAICO, [0xd9568f, 0xf0ead8], [0x2466b0, 0xf0ead8], [0xf2b81f, 0x8a2f7a, 0x28a0b8], [0x2f8f5a, 0xf2b81f], [0xd8392b, 0xf0ead8], [0x28a0b8, 0xf0ead8, 0xe8762c], [0x28a0b8, 0x2466b0, 0x8a2f7a], [0x2f8f5a, 0xd8392b, 0xf2b81f], [0xe8762c, 0xf2b81f, 0xd8392b], [0x8a2f7a, 0xf0ead8], [0xf0ead8, 0x2f8f5a]];
function escadarias(K) {
  const { casca, B, heightAt, montada } = K; let v = 0;
  for (const q of montada.escadarias || []) {
    const principal = q.uso === 'principal', cores = principal ? MOSAICO : VIELAS[v++ % VIELAS.length], folga = folgaDaEscadaria(q), z0 = q.z0 + folga, z1 = q.z1 - folga, zc = (z0 + z1) / 2, o = casca[B(zc)];
    const n = degrausDaEscadaria(q), alt = x => topoDaEscadaria(q, x, heightAt), em = i => q.x0 + (q.x1 - q.x0) * i / n;
    let y = alt(q.x0);
    for (let i = 0; i < n; i++) {
      const a = em(i), b = em(i + 1), y1 = Math.max(y, alt(b));
      const esp = E(P.AZULEJO, cores[i % cores.length], { sem: i * 7, tr: T.RENTE }), pis = principal || q.uso === 'alto' ? E(P.AZULEJO, 0xa8402c, { sem: 90 + (i % 3) * 5 }) : E(P.CIMENTO, 0xb8ad9a, { sem: v });
      o.face('O', a, z0, z1, y - 0.05, y1, esp); o.face('T', y1, a, b, z0, z1, pis);
      if (principal) for (const [l, z, d] of [['N', z0, -0.04], ['S', z1, 0.04]]) if (Math.min(heightAt(a, z + d), heightAt(b, z + d)) < y1 - 0.03 && !K.dentroDePeca((a + b) / 2, y1 + 0.3, z + d * 14)) o.face(l, z, a, b, y1 - 0.35, y1, pis);
      y = y1;
    }
  }
}

/* escada solta na parede (degrau de 20 cm sem nada embaixo): a viga dos dois lados que segura os degraus */
function longarinas(K) {
  const rua = E(P.CONCRETO, 0xa39a8c, { ao0: 0.8 }), casa = E(P.LISO, 0x4a4d50, { tr: T.DENTRO, luz: 0.5 });
  for (const r of K.montada.pisos) {
    if (!r.ramp || !K.pecas.some(p => p.parte === 'degrau' && p.y1 - p.y0 < 0.25 && p.x0 > r.x0 - 0.1 && p.x1 < r.x1 + 0.1 && p.z0 > r.z0 - 0.1 && p.z1 < r.z1 + 0.1)) continue;
    // a da cobertura do chefe sobe em x, e as outras em z: trocar os eixos espelha a face, então a ordem dos cantos inverte
    const o = K.casca[K.B(r.z0)], X = r.axis === 'x', [l0, l1] = X ? [r.z0, r.z1] : [r.x0, r.x1], corre = X ? [r.x0, r.x1] : [r.z0, r.z1], y = [r.y0, r.y1], p = (u, i, d) => (X ? [corre[i], y[i] - d, u] : [u, y[i] - d, corre[i]]);
    const e = K.casas.some(c => c.entravel && r.x0 > c.x0 && r.x1 < c.x1 && r.z0 > c.z0 && r.z1 < c.z1) ? casa : rua, face = (l, sombra) => o.quad(...(X ? l.reverse() : l), e, null, sombra);
    for (const [a, b] of [[l0 + 0.03, l0 + 0.13], [l1 - 0.13, l1 - 0.03]]) { face([p(a, 0, 0.36), p(a, 1, 0.36), p(a, 1, 0.14), p(a, 0, 0.14)], true); face([p(b, 1, 0.36), p(b, 0, 0.36), p(b, 0, 0.14), p(b, 1, 0.14)], true); face([p(a, 0, 0.36), p(b, 0, 0.36), p(b, 1, 0.36), p(a, 1, 0.36)], false); }
  }
}

/* ================================================================
   FIOS E HALOS
   ================================================================ */
function malhaDeFios() {
  const g = new THREE.BufferGeometry();
  // fio de 2,5 cm: a partir de ~14 m ele é mais fino que o pixel, e some aos poucos em vez de virar rabisco preto
  const mat = new THREE.LineBasicMaterial({ color: 0x17181a, transparent: true, depthWrite: false });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFio;').replace('#include <project_vertex>', '#include <project_vertex>\nvFio = clamp( 15.0 / max( gl_Position.w, 0.1 ), 0.16, 1.0 );');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFio;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFio;');
  };
  const l = new THREE.LineSegments(g, mat);
  l.name = 'favelaFios'; l.matrixAutoUpdate = false;
  return { m: l, enche(fios) { g.setAttribute('position', new THREE.Float32BufferAttribute(fios, 3)); g.computeBoundingSphere(); } };
}
/* o halo de cada lâmpada e janela acesa: de longe, é ele que faz o morro virar um
   enxame. Cresce de perto e nunca passa de um borrão. Apaga até o fim da vista da câmera (420 m no PC, 300 no
   celular e no headset), e pela distância: pela profundidade, a luz cortada de frente acendia no canto da tela */
function malhaDeHalos(u) {
  const g = new THREE.BufferGeometry();
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uNoite: u.uNoite, uTempo: u.uTempo, uLonge: { value: 420 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aHalo; varying vec3 vCor; varying float vMiolo; uniform float uNoite; uniform float uTempo; uniform float uLonge;
      void main() {
        vec4 v = modelViewMatrix * vec4( position, 1.0 );
        gl_Position = projectionMatrix * v;
        float d = - v.z, treme = 0.86 + 0.14 * sin( uTempo * 1.7 + position.x * 5.1 + position.z * 3.7 );
        gl_PointSize = clamp( aHalo.w * 620.0 / max( d, 1.0 ), 4.0, max( 46.0, aHalo.w * 12.0 ) );
        vMiolo = step( aHalo.w, 12.0 );                   // a auréola do marco nasce dentro da caixa-d'água, sem miolo
        gl_Position.z -= vMiolo * 0.00002 * gl_Position.w;
        vCor = aHalo.rgb * uNoite * treme * ( 1.0 - smoothstep( min( 200.0, uLonge * 0.75 ), uLonge, length( v.xyz ) ) ) * mix( 0.22, 1.5, smoothstep( 10.0, 70.0, d ) );
      }`,
    fragmentShader: `varying vec3 vCor; varying float vMiolo;
      void main() {
        float r = length( gl_PointCoord - 0.5 ) * 2.0, k = max( 0.0, 1.0 - r );
        // sem a conversão para sRGB: no headset não há pós, os halos se somam já no quadro final, e convertidos estouravam o morro num borrão branco
        gl_FragColor = vec4( vCor * ( k * k * 0.55 + vMiolo * 1.5 * ( 1.0 - smoothstep( 0.0, 0.35, r ) ) ), 1.0 );
      }`,
  }));
  m.name = 'favelaVagalumes'; m.visible = false; m.renderOrder = 2; m.matrixAutoUpdate = false;
  return { m, enche(halos) {                                           // sete números por halo: onde, cor e tamanho
    const n = halos.length / 7, pos = new Float32Array(n * 3), cor = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = halos[i * 7 + k]; for (let k = 0; k < 4; k++) cor[i * 4 + k] = halos[i * 7 + 3 + k]; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aHalo', new THREE.BufferAttribute(cor, 4)); g.computeBoundingSphere();
  } };
}
