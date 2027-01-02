//# allFunctionsCalledOnLoad
/* ================================================================
   O FUZIL DE OURO, o troféu do dono do morro (js/chefe.js).

   É o fuzil do jogador com outra pele: pente de 45 no lugar de 30 e 31 de dano no lugar de
   26. Arma nova no arsenal mexeria em mira, mãos, headset, toque e partida online para dar o
   mesmo: aqui se troca só a cor e o metal, que já são atributos de vértice da malha
   (js/acabamento.js), e nada recompila.

   No chão é uma cópia da mesma malha, com o facho dourado, e voa para a mão de quem chega
   perto. Quem não pega em PRAZO_S, ou vai embora, recebe assim mesmo. Fica no JOGAR DE NOVO,
   como toda arma destrancada; na partida online volta a ser o de sempre: lá o dano de cada
   arma é conta do servidor.
   ================================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noSeed } from './meshutils.js';
import { MATERIAIS } from './acabamento.js';

export const NOME = 'FUZIL DE OURO', PENTE = 45, DANO = 36;   // 1,2 × o fuzil de fábrica (30; era 31 para 26)
const PUXA_M = 3.4, PEGA_M = 1, PRAZO_S = 14, LONGE_M = 40, LONGE_S = 4, ALTURA = 0.95, ESCALA = 1.7, COR = '#ffcf4a';
/* material da armaria -> o dele. Sem fio de aço nas quinas: ouro gasto mostrava cinza */
const OURO = { cor: [0.92, 0.55, 0.13], metal: 0.95, rug: 0.24, gasto: 0 }, OURO_ESCURO = { cor: [0.62, 0.34, 0.06], metal: 0.95, rug: 0.3, gasto: 0 }, PRETO = { cor: [0.014, 0.014, 0.016], metal: 0.1, rug: 0.42, gasto: 0 };
const NO_CHAO = [0.84, 0.66, 0.36];              // fora da mão ela pega o sol inteiro e o ouro embranquecia
const PELE = [[MATERIAIS.aluminio, OURO], [MATERIAIS.aco, OURO_ESCURO], [MATERIAIS.acoClaro, OURO], [MATERIAIS.polimero, PRETO]];

/* a cor e o acabamento de cada vértice, em ouro */
function emOuro(geo) {
  const cor = geo.attributes.color.array.slice(), acab = geo.attributes.aAcab.array.slice(), perto = (a, b) => Math.abs(a - b) < 1e-4;
  for (let i = 0; i < cor.length; i += 3) for (const [de, para] of PELE) {
    if (!perto(cor[i], de.cor[0]) || !perto(cor[i + 1], de.cor[1]) || !perto(acab[i + 1], de.rug)) continue;
    cor.set(para.cor, i); acab[i] = para.metal; acab[i + 1] = para.rug; acab[i + 2] = para.gasto;
    break;
  }
  return { color: cor, aAcab: acab };
}

export function criarFuzilDeOuro({ arma, scene, SFX = {}, farol = () => {}, ganhar = () => {}, avisar = () => {}, atualizar = () => {} }) {
  const DE_FABRICA = { name: arma.name, magSize: arma.magSize, dmg: arma.dmg }, pecas = () => { const m = []; arma.group.traverse(o => { if (o.isMesh && /^forja-/.test(o.name)) m.push(o); }); return m; };
  const peles = new Map();                       // geometria -> { fabrica, ouro }
  let malha = null, tem = false, vestida = false, chao = null;

  function pintar(ouro) {
    for (const { geometry: g } of pecas()) {
      if (!peles.has(g)) peles.set(g, { fabrica: { color: g.attributes.color.array.slice(), aAcab: g.attributes.aAcab.array.slice() }, ouro: emOuro(g) });
      const p = peles.get(g)[ouro ? 'ouro' : 'fabrica'];
      for (const k in p) { g.attributes[k].array.set(p[k]); g.attributes[k].needsUpdate = true; }
    }
  }
  function vestir(ouro) {
    if (vestida === ouro) return;
    vestida = ouro; pintar(ouro);
    Object.assign(arma, ouro ? { name: NOME, magSize: PENTE, dmg: DANO } : DE_FABRICA);
    /* trancada, é o começo da partida online, que enche o pente pela medida de ouro: a sobra não é dele */
    if (!ouro && arma.mag > arma.magSize) { if (!arma.locked) arma.reserve += arma.mag - arma.magSize; arma.mag = arma.magSize; }
    atualizar();
  }
  /* a do chão: as peças da arma do jogador, que já estão no lugar umas das outras, numa
     malha só. Forjar outra levaria 50 ms */
  function preparar() {
    if (malha) return malha;
    const P = pecas(); if (!P.length) return null;
    return noSeed(() => {
      const g = mergeGeometries(P.map(m => { const c = m.geometry.clone(), q = peles.get(m.geometry); if (q) { c.attributes.color.array.set(q.fabrica.color); c.attributes.aAcab.array.set(q.fabrica.aAcab); } return c; })), o = emOuro(g);
      o.color.forEach((v, i) => { g.attributes.color.array[i] = v * NO_CHAO[i % 3]; }); g.attributes.aAcab.array.set(o.aAcab); g.translate(0, 0, -0.02);
      malha = new THREE.Mesh(g, P[0].material); malha.name = 'fuzilDeOuro'; malha.visible = false; malha.scale.setScalar(ESCALA); malha.rotation.set(0, 0, 0.3, 'YXZ');
      scene.add(malha);
      return malha;
    });
  }
  function largar({ x, y, z }) {
    if (!preparar()) { pegar(); return; }
    chao = { x, y, z, t: 0, puxa: 0 };
    malha.position.set(x, y + ALTURA, z); malha.visible = true; farol('ouro', { x, y, z }, 60);
  }
  const recolher = () => { chao = null; if (malha) malha.visible = false; farol('ouro', null); };
  function pegar() {
    recolher();
    const nova = !tem, n = PENTE * 2; tem = true; vestir(true);
    if (nova) arma.mag = PENTE;
    arma.reserve += n; atualizar();
    ganhar([['ouro', 1, () => NOME], ['ammo', n, k => `+${k} munição`]]);
    if (nova) avisar({ titulo: NOME, sub: `pente de ${PENTE} · bate mais forte`, cor: COR });
    if (SFX.unlock) SFX.unlock();
  }
  function update(dt, player, voando = false) {
    if (!chao) return;
    chao.t += dt; malha.rotation.y += dt * 1.4;
    if (player.dead) return;
    const o = malha.position, dx = player.pos.x - o.x, dy = player.pos.y + 0.95 - o.y, dz = player.pos.z - o.z, d = Math.hypot(dx, dy, dz), longe = Math.hypot(dx, dz) > LONGE_M;
    if (chao.t > (longe ? LONGE_S : PRAZO_S)) { pegar(); return; }
    if (d > PUXA_M || voando) { chao.puxa = 0; o.y = chao.y + ALTURA + Math.sin(chao.t * 2.2) * 0.05; return; }
    chao.puxa += dt * 14;
    if (d < PEGA_M + chao.puxa * dt) { pegar(); return; }
    const k = Math.min(1, chao.puxa * dt / d); o.x += dx * k; o.y += dy * k; o.z += dz * k;
  }
  return { preparar, largar, update, vestir: ouro => vestir(ouro && tem), get tem() { return tem; }, get noChao() { return chao; }, get malha() { return malha; },
    recomecar() { recolher(); if (tem) { vestir(true); arma.mag = PENTE; atualizar(); } } };
}
