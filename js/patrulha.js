//# allFunctionsCalledOnLoad
/* ================================================================
   A PATRULHA: os robôs que caçam quem é PROCURADO (js/procurado.js).

   O dono: "uma patrulha de robôs perseguidores passa a caçá-lo e atacá-lo por
   um período determinado". Como a polícia das estrelas de GTA: ela não brota na
   frente de ninguém, chega de onde não se vê, um pouco ADIANTE de para onde o
   jogador vai (é o "cerco" — quem foge corre para ela), e quando a procura
   acaba ela se retira e some longe da vista.

   · Quatro robôs feitos na CARGA (js/enemies.js `criar`, no instantâneo da
     partida), azuis e cinza-claros, guardados: mortos e invisíveis, fora do
     tiro, do minimapa e da mira. Nenhuma malha nova por chamada.
   · 6 a 8 s depois do crime chega o primeiro par; reforço a cada 25 a 30 s até
     2, 3 ou 4 vivos (o nível). Cada robô pesa 3 na GRADE de 4 (js/mente.js):
     um atira por vez, e nem soldado do morro atira junto.
   · Visto, ataca (40 m); fora da vista corre até onde o jogador foi visto pela
     última vez e varre em volta. O que um robô vê, o relógio do procurado sabe.
   · Robô abatido sobe o nível (é crime também); o corpo some fora da vista e o
     robô volta a ser vaga de reforço.
   · Acabou a procura (tempo, morte, JOGAR DE NOVO, fora do solo): quem está
     vivo se afasta e some quando ninguém vê — ou na hora, no recomeço.

   O passo é o dos soldados (js/passo.js, pela lista de inimigos); aqui só a
   mente. Sorteio próprio. test/patrulha.test.js
   ================================================================ */
import { sorteador } from './mente.js';

export const PATRULHA = Object.freeze({
  N: 4,
  TINTAS: Object.freeze([0x1f3d7a, 0xd8dde4, 0x1f3d7a, 0xd8dde4]),
  CHEGA_S: Object.freeze([6, 8]),          // do crime ao primeiro par
  PAR: 2,
  REFORCO_S: Object.freeze([25, 30]),
  NASCE_M: Object.freeze([55, 95]),        // do jogador, adiante dele
  ADIANTE: 1.1,                            // rad para cada lado do rumo
  ALCANCE_M: 40,
  CORRE: 4.4, ANDA: 2.4,                   // m/s de verdade
  /* js/enemies.js multiplica a velocidade do robô por 0,62 ("o robô é lento e não para de
     vir"); quem caça não é lento: a ordem vai dividida por isso */
  LENTO: 0.62,
  VARRE_M: Object.freeze([10, 22]),        // chegou onde ele sumiu: procura em volta
  SOME_M: 90, SOME_PERTO_M: 45, SOME_FORA_S: 6,   // a retirada some longe, ou fora da vista por um tempo
  CORPO_S: 6,
  GUARDA_Y: -60,                           // onde o guardado espera: debaixo do mapa
});

/* `ve(x, y, z)`: o jogador vê o ponto (js/civis.js `criarVista`). `rumo()`: para onde ele vai,
   em rad (vista no mundo, ou o passo). `reto(p, q)`: o corpo vai de um ao outro (Enemies.reto).
   `rua(x, z)`: dá para chegar dali pela rua — fora de prédio e de casa (a sala do térreo oco
   da cidade tem chão e porta, e o robô saía de dentro da loja) */
export function criarPatrulha({ Enemies, procurado, player, groundAt, heightAt, WATER_LEVEL = -Infinity, ve = () => false, rumo = () => 0, reto = () => true, rua = () => true,
  diretor = null, ativo = () => true, semente = 0xB0B0 }) {
  const P = PATRULHA, sorte = sorteador(semente), robos = [];
  const S = { nivel: 0, chegaEm: Infinity, reforcoEm: Infinity, chamados: 0, agora: 0 };
  const _q = { x: 0, y: 0, z: 0 }, _r = { x: 0, y: 0, z: 0 };

  const mente = { decidir, morreu };
  for (let i = 0; i < P.N; i++) {
    const e = Enemies.criar({ x: player.pos.x, y: P.GUARDA_Y, z: player.pos.z, tipo: 'pesado', nome: 'Patrulha', tinta: P.TINTAS[i], volta: false, saque: false,
      dorme: 1e4, ve: 1.3, peso: 3, arma: { alcance: P.ALCANCE_M }, mente });
    e.patrulha = { fase: 'GUARDADO', morreuEm: -1, foraDesde: -1, vai: { x: 0, y: 0, z: 0 }, varreEm: 0, sai: { x: 0, y: 0, z: 0 } };
    robos.push(e);
    guardar(e);
  }

  /* morto e invisível, debaixo do mapa: nem tiro, nem minimapa, nem mira o acham */
  function guardar(e) {
    e.alive = false; e.fsm = 'MORTO'; e.deadT = 99; e.respawnT = Infinity; e.health = 0;
    e.burstLeft = 0; e.avisoAte = 0; e.flashT = 0; e.socoT = -1;
    e.group.visible = false; e.group.position.y = P.GUARDA_Y;
    if (diretor) diretor.soltar(e);
    e.patrulha.fase = 'GUARDADO';
  }

  /* um lugar que o jogador não vê, a NASCE_M dele, adiante do rumo; sem lugar, em volta */
  function lugar() {
    const px = player.pos.x, pz = player.pos.z, r0 = rumo();
    for (let volta = 0; volta < 2; volta++) for (let k = 0; k < 18; k++) {
      const a = volta ? sorte(Math.PI * 2) : r0 + sorte(-P.ADIANTE, P.ADIANTE), D = sorte(...P.NASCE_M);
      const x = px + Math.sin(a) * D, z = pz + Math.cos(a) * D, y = groundAt(x, z, heightAt(x, z) + 0.6);   // no chão, não no telhado
      if (!(y > WATER_LEVEL + 0.4) || !rua(x, z) || ve(x, y + 1.9, z) || ve(x, y + 1, z)) continue;
      /* cabe ali, e sai andando para o lado do jogador */
      _q.x = x; _q.y = y; _q.z = z; _r.x = x + (px - x) / D * 2; _r.z = z + (pz - z) / D * 2; _r.y = groundAt(_r.x, _r.z, y + 0.6);
      if (!reto(_q, _r)) continue;
      return _q;
    }
    return null;
  }
  function chamar() {
    const e = robos.find(r => r.patrulha.fase === 'GUARDADO');
    if (!e) return false;
    const q = lugar();
    if (!q) return false;
    e.plan.x = q.x; e.plan.y = q.y; e.plan.z = q.z;
    e.respawn();
    e.yaw = Math.atan2(player.pos.x - q.x, player.pos.z - q.z); e.group.rotation.set(0, e.yaw, 0);
    e.group.visible = true;
    const R = e.patrulha; R.fase = 'CACA'; R.morreuEm = -1; R.foraDesde = -1; R.varreEm = 0;
    R.vai.x = procurado.estado.x; R.vai.y = procurado.estado.y; R.vai.z = procurado.estado.z;
    S.chamados++;
    return true;
  }
  const naCaca = () => robos.reduce((n, e) => n + (e.alive && e.patrulha.fase === 'CACA' ? 1 : 0), 0);

  /* ================= A MENTE DE CADA ROBÔ (js/enemies.js `ordem`) ================= */
  function decidir(e, dt, o) {
    const R = e.patrulha, p = e.group.position;
    if (R.fase === 'RECUA') {
      o.estado = 'PATRULHA'; o.alvo = R.sai; o.vel = P.ANDA / P.LENTO; o.chega = 2;
      return;
    }
    o.insiste = true;                                         // a patrulha não espera o descanso do diretor
    if (o.ve) {
      procurado.visto(player.pos);
      R.vai.x = player.pos.x; R.vai.y = player.pos.y; R.vai.z = player.pos.z; R.varreEm = 0;
    }
    if (o.ve && o.d < P.ALCANCE_M) {
      o.estado = 'ATACAR'; o.olhar = o.rumo; o.mira = true;
      if (!e.avisoAte && !e.burstLeft && o.d > 12) { o.alvo = player.pos; o.vel = P.ANDA / P.LENTO; o.chega = 8; }   // entre as rajadas, fecha a distância
      return;
    }
    /* não vê: corre para onde ele foi visto; chegando, varre em volta de onde ele pode estar */
    o.estado = 'PERSEGUIR'; o.alvo = R.vai; o.vel = P.CORRE / P.LENTO; o.chega = 1.5;
    if (Math.hypot(R.vai.x - p.x, R.vai.z - p.z) < 2.5 || e.preso || o.t > R.varreEm + 12) {
      const E = procurado.estado, a = sorte(Math.PI * 2), D = sorte(...P.VARRE_M);
      R.vai.x = E.x + Math.sin(a) * D; R.vai.z = E.z + Math.cos(a) * D; R.vai.y = groundAt(R.vai.x, R.vai.z, heightAt(R.vai.x, R.vai.z) + 0.6); R.varreEm = o.t;
    }
  }
  function morreu(e) {
    e.patrulha.fase = 'CAIDO'; e.patrulha.morreuEm = S.agora;
    procurado.abateu('robo', e.group.position);
  }
  function recuar(e) {
    const R = e.patrulha, p = e.group.position;
    R.fase = 'RECUA'; R.foraDesde = -1;
    let dx = p.x - player.pos.x, dz = p.z - player.pos.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    R.sai.x = p.x + dx * 140; R.sai.z = p.z + dz * 140; R.sai.y = groundAt(R.sai.x, R.sai.z, heightAt(R.sai.x, R.sai.z) + 0.6);
  }

  function update(dt, t) {
    S.agora = t;
    if (!ativo()) { for (const e of robos) if (e.patrulha.fase !== 'GUARDADO') guardar(e); S.nivel = 0; S.chegaEm = S.reforcoEm = Infinity; return; }
    const n = procurado.nivel;
    if (n && !S.nivel) { S.chegaEm = t + sorte(...P.CHEGA_S); S.reforcoEm = Infinity; }
    if (!n && S.nivel) { S.chegaEm = S.reforcoEm = Infinity; for (const e of robos) if (e.alive && e.patrulha.fase === 'CACA') recuar(e); }
    S.nivel = n;
    if (n) {
      if (t >= S.chegaEm) {
        for (let i = 0; i < P.PAR && naCaca() < procurado.robos; i++) chamar();
        procurado.chegou();
        S.chegaEm = Infinity; S.reforcoEm = t + sorte(...P.REFORCO_S);
      } else if (t >= S.reforcoEm) {
        for (let i = 0; i < P.PAR && naCaca() < procurado.robos; i++) chamar();
        S.reforcoEm = t + sorte(...P.REFORCO_S);
      }
    }
    for (const e of robos) {
      const R = e.patrulha, p = e.group.position;
      if (R.fase === 'GUARDADO') continue;
      const visto = ve(p.x, p.y + 1.9, p.z) || ve(p.x, p.y + 1, p.z), d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
      if (R.fase === 'CAIDO') { if (t - R.morreuEm > P.CORPO_S && !visto) guardar(e); continue; }
      if (R.fase !== 'RECUA') continue;
      if (visto) { R.foraDesde = -1; continue; }
      if (R.foraDesde < 0) R.foraDesde = t;
      if (d >= P.SOME_M || (d >= P.SOME_PERTO_M && t - R.foraDesde >= P.SOME_FORA_S)) guardar(e);
    }
  }

  function recomecar() {
    for (const e of robos) { e.corpo.viver(); guardar(e); }
    S.nivel = 0; S.chegaEm = S.reforcoEm = Infinity; S.chamados = 0;
  }

  return { robos, update, recomecar, lugar, estado: S, get vivos() { return naCaca(); } };
}
