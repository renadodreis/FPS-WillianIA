//# allFunctionsCalledOnLoad
/* ================================================================
   EXPLOSIVO — a tabela ÚNICA de raio e dano de área, como dado puro.

   Palavras do dono: "Bazuca: amplie raio/dano em área (deve ser altamente
   letal contra humanos, muito eficaz contra robôs e capaz de explodir a
   nave/helicóptero)". Até aqui cada módulo tinha a sua conta solta
   (js/grenades.js, br-game.js, js/veiculos.js), todas lineares e iguais para
   granada e foguete: o foguete na cara deixava colete com 4 a 7 de vida e o
   robô com 45, e o Colosso pedia 26 foguetes (laudo das armas).

   `danoDaExplosao({ kind, d, alvo, direto, parte })`:
     kind   'GRANADA' | 'BAZUCA' | 'VEICULO' | 'POSTO'
     alvo   'humano' | 'robo' | 'chefe' | 'veiculo' | 'bicho' | 'jogador' | 'eu'
     d      metros até o CORPO do alvo (`distanciaAoCorpo`); para 'jogador' e
            'veiculo', até o pé / a lataria, como o servidor confere
     direto a espoleta disparou NESTE alvo (js/rockets.js)
   Curva: `piso + (max − piso)·(1 − u)^exp`, u = (d − perto)/(raio − perto),
   cheia até `perto`, zero a partir do `raio`.

   Sem THREE, sem DOM, sem Math.random: cliente, servidor e testes leem isto.
   ================================================================ */

const c = (max, piso, raio, perto = 0, exp = 1) => Object.freeze({ max, piso, raio, perto, exp });

/* GRANADA: as contas de antes, intactas (linear, sem trecho cheio):
   inimigo 135·(1 − d/7,5) + 25; chefe 110·(1 − d/9,5) + 20; bicho
   120·(1 − d/7,5) + 20; jogador remoto e lataria 110·(1 − d/7,5) + 20;
   em si mesmo 55·(1 − d/6,5). */
const GRANADA = Object.freeze({
  humano: c(160, 25, 7.5), robo: c(160, 25, 7.5), bicho: c(140, 20, 7.5),
  chefe: c(130, 20, 9.5), jogador: c(130, 20, 7.5), veiculo: c(130, 20, 7.5), eu: c(55, 0, 6.5),
});

/* BAZUCA. Inimigo: 250 até 1,2 m do corpo, caindo a 25 na borda de 9 m.
   Medido contra o que a régua cobra (pé a pé do impacto no chão): todo humano
   morre até 4 m (157, e o colete da farda pede 140), o robô de frente até 3 m
   (189 contra 180 de vida) e passa a 3,5 m (173) — de costas o reator dele
   (×1,6) cede. Chefe: o estilhaço é o de inimigo; o acerto DIRETO é o que
   conta (`DIRETO`). Jogador no BR: 20 + 180·(1 − u)^1,5 com u = (d − 1,2)/7,3
   (laudo das armas): mata sem colete até 4,26 m, com colete cheio só de
   perto. Lataria: a reta de sempre, 130 no casco e 20 na borda, agora de 9 m
   (js/veiculos.js a calcula assim: `max·(1 − d/raio) + 20`, `linhaDoVeiculo`);
   o multiplicador de js/veiculo-vida.js faz o resto. Em si mesmo, a conta de sempre: a
   bazuca não vira suicídio em VR nem em lugar fechado. */
const BAZUCA = Object.freeze({
  humano: c(250, 25, 9, 1.2, 1.2), robo: c(250, 25, 9, 1.2, 1.2), bicho: c(250, 25, 9, 1.2, 1.2),
  chefe: c(250, 25, 9.5, 1.2, 1.2), jogador: c(200, 20, 8.5, 1.2, 1.5), veiculo: c(130, 20, 9),
  eu: c(55, 0, 6.5),
});

/* veículo destruído (js/veiculo-vida.js, EXPLOSAO: 120 em cima, 10 na borda de
   8 m) */
const VEICULO = Object.freeze({
  humano: c(120, 10, 8), robo: c(120, 10, 8), bicho: c(120, 10, 8), chefe: c(120, 10, 8),
  jogador: c(120, 10, 8), veiculo: c(130, 20, 8), eu: c(120, 10, 8),
});

/* a BOMBA DO POSTO (js/posto.js; online quem a estoura é o servidor): cilada para quem estiver ao lado
   dela. [INFERÊNCIA] entre a granada e a bazuca: o soldado sem colete morre até
   5 m, o robô inteiro (180) aguenta a 3; em quem a estourou de perto, a conta
   do veículo que explode (mata encostado, machuca a 5 m). Na lataria, a reta da
   granada com o raio da bazuca */
const POSTO = Object.freeze({
  humano: c(220, 25, 9, 1.2, 1.2), robo: c(220, 25, 9, 1.2, 1.2), bicho: c(220, 25, 9, 1.2, 1.2),
  chefe: c(160, 20, 9.5), jogador: c(120, 10, 8), veiculo: c(130, 20, 9), eu: c(120, 10, 8),
});

export const CURVAS = Object.freeze({ GRANADA, BAZUCA, VEICULO, POSTO });

/* o foguete que ESTOURA NO CORPO do chefe. Visitante (1 200): 2 foguetes;
   Colosso (2 800, o núcleo ×1,5 dele): 4 a 5; Dono do Morro (1 400 + 300 de
   placa): 3 no corpo, 2 na cabeça; golem do BR (4 200): 7. O núcleo e a
   cabeça dos chefes de js/boss.js e js/alien.js já multiplicam lá dentro —
   para eles a parte vai junto e o número é o do corpo. */
export const DIRETO = Object.freeze({ chefe: 600, chefeCabeca: 900 });

/* o raio de cada tipo: até onde alguém é sequer conferido */
export function raioDaExplosao(kind) {
  const t = CURVAS[kind] || GRANADA;
  let r = 0;
  for (const k in t) if (t[k].raio > r) r = t[k].raio;
  return r;
}

/* o que js/veiculos.js `explosao(p, kind, raio, max)` recebe: a reta dele é
   `max·(1 − d/raio) + 20`, a mesma da curva 'veiculo' daqui */
export function linhaDoVeiculo(kind) {
  const k = (CURVAS[kind] || GRANADA).veiculo;
  return { raio: k.raio, max: k.max - k.piso };
}

const fin = v => (typeof v === 'number' && Number.isFinite(v) ? v : Infinity);

export function danoDaExplosao({ kind = 'GRANADA', d, alvo = 'humano', direto = false, parte = null, cabecaPropria = false } = {}) {
  const t = CURVAS[kind] || GRANADA;
  if (direto && kind === 'BAZUCA' && alvo === 'chefe')
    return (parte === 'head' || parte === 'core') && !cabecaPropria ? DIRETO.chefeCabeca : DIRETO.chefe;
  const k = t[alvo] || t.humano;
  const dist = direto ? 0 : Math.max(0, fin(d));
  if (dist >= k.raio) return 0;
  const u = k.raio > k.perto ? Math.min(1, Math.max(0, (dist - k.perto) / (k.raio - k.perto))) : 0;
  return Math.round(k.piso + (k.max - k.piso) * Math.pow(1 - u, k.exp));
}

/* `veste` de js/enemies.js: bits de CLASSE (js/corpoforma.js). 32 = CHEFE,
   conferido contra a fonte em test/explosivo.test.js */
export const CLASSE_CHEFE = 32;
export function alvoDoInimigo(e) {
  if (e && (e.veste & CLASSE_CHEFE)) return 'chefe';
  return e && e.heavy ? 'robo' : 'humano';
}

/* distância do ponto ao CORPO: ao segmento vertical do pé (`pe`) até o alto
   da esfera mais alta, ou à superfície da esfera mais perto quando o alvo é
   grande (chefe). Independe de como cada esfera foi repartida. `esferas`:
   [{ c: {x,y,z}, r }]; sem esferas, a distância ao pé. */
export function distanciaAoCorpo(p, pe, esferas, superficie = false) {
  if (!esferas || !esferas.length) return Math.hypot(p.x - pe.x, p.y - pe.y, p.z - pe.z);
  if (superficie) {
    let m = Infinity;
    for (const s of esferas) {
      const q = Math.hypot(p.x - s.c.x, p.y - s.c.y, p.z - s.c.z) - s.r;
      if (q < m) m = q;
    }
    return Math.max(0, m);
  }
  let topo = pe.y;
  for (const s of esferas) if (s.c.y + s.r > topo) topo = s.c.y + s.r;
  const y = Math.min(topo, Math.max(pe.y, p.y));
  return Math.hypot(p.x - pe.x, p.y - y, p.z - pe.z);
}
