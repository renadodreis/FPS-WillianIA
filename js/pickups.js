/* ================================================================
   PICKUPS — o que cai do inimigo e o que espera nas construções.
   O QUE cai é js/recompensa.js e ONDE é js/entrega.js; aqui é como se vê e como
   se pega: um facho na cor do TIPO, com losango na ponta e contorno escuro (sem
   ele o facho sumia na grama e na areia), e um anel na cor da QUALIDADE. O item
   voa para a mão de quem chega perto (em VR ninguém se abaixa para catar) e diz
   na tela o que deu. O que não cabe na bolsa fica quieto no lugar e diz por quê.

   `drop`: um inimigo, um item. `entregar`: o prêmio de um objetivo (chefe,
   comboio, suprimento). Esse tem vaga só dele no pool e não se perde: quem não
   pega em PRAZO_S, ou vai embora, recebe na bolsa. `creditar`: direto na bolsa
   (missão, volta da pista).
   ================================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fuseBody, noSeed } from './meshutils.js';
import { pularEscondido } from './matrizes.js';
import { sorteador } from './mente.js';
import { COLETES, PENTES, coleteDe, escolher } from './recompensa.js';
import { cabeDePe, lugaresDeEntrega } from './entrega.js';

/* cor do facho: o que é, a 60 m. A da qualidade fica no anel, que se lê de perto */
export const COR_DO_TIPO = Object.freeze({ ammo: 0xffd21e, med: 0xff3b3b, nade: 0x7dff3a, meat: 0xff9a5a,
  colete1: 0x2fd0ff, colete2: 0x2fd0ff, colete3: 0x2fd0ff, armor: 0x2fd0ff });
const OURO = 0xffb92e;                             // o facho dos baús
const NOME_DO_TIPO = { ammo: 'munição', med: 'kit médico', nade: 'granada', meat: 'carne', armor: 'armadura' };
const nomeDoTipo = tipo => NOME_DO_TIPO[tipo] || coleteDe(tipo).nome.toLowerCase();
const ESCALA = 1.3, FACHO_H = 1.9, PONTA = 0.24;   // tamanho do item; altura da haste e meia altura do losango, em m
const TROCO = 100;                                 // pontos por item de prêmio que não serve para nada

export function createPickups(deps) {
  const { heightAt, groundAt = null, obstaclesNear = null, WATER_LEVEL = -Infinity, SFX, scene, Structures, showBanner, centerMsg, getGun, updateAmmoHUD, updateInvHUD, updateArmorHUD,
    player, inventory, worldSeed = 424242, state = null, arsenal = null, addScore = () => {},
    /* tela: a linha do que se ganhou, o aviso do prêmio e a nota no abate (js/avisosdetela.js) */
    ganhar = lista => centerMsg(lista.map(([, n, diz]) => diz(n)).join(' · '), 900),
    avisar = ({ titulo, sub }) => showBanner(sub ? `${titulo}<small>${sub}</small>` : titulo, 4200),
    liberarArma = () => '', anotarAbate = () => {},
    comoComer = () => '' } = deps;   // " (F para comer)", só onde há tecla
  const sorte = sorteador(worldSeed ^ 0x10075E);
  /* Receita fundida por TIPO de drop: os 26 do pool montam os mesmos 5
     modelos, então a geometria mesclada é a mesma pra todos (`cache` de
     fuseBody) — 5 buffers de vértice em vez de 130 cópias iguais. */
  const FUSAO = new Map();
  const N = 26;
  const pool = [];
  const mAmmoBox = new THREE.MeshStandardMaterial({ color: 0x3a4a2e, roughness: 0.6, metalness: 0.2 });
  const mBrass = new THREE.MeshStandardMaterial({ color: 0xd9b04e, metalness: 0.85, roughness: 0.3, emissive: 0x402800, emissiveIntensity: 0.6 });
  const mMed = new THREE.MeshStandardMaterial({ color: 0xf2f5f7, roughness: 0.4 });
  const mCross = new THREE.MeshStandardMaterial({ color: 0xd23b30, emissive: 0xd23b30, emissiveIntensity: 0.8, roughness: 0.4 });
  const mNadeB = new THREE.MeshStandardMaterial({ color: 0x2c3328, roughness: 0.5 });
  const mNadeR = new THREE.MeshStandardMaterial({ color: 0x201000, emissive: 0xff8a2e, emissiveIntensity: 1.6 });

  function makeModel(type) {
    const g = new THREE.Group();
    if (type === 'ammo') {
      g.add(new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.3, 0.34, 2, 0.06), mAmmoBox));
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 8), mBrass);
        b.position.set(-0.12 + i * 0.12, 0.22, 0);
        g.add(b);
      }
    } else if (type === 'med') {
      g.add(new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.3, 0.34, 2, 0.07), mMed));
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.04), mCross); c1.position.set(0, 0, 0.18); g.add(c1);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.04), mCross); c2.position.set(0, 0, 0.18); g.add(c2);
    } else if (type === 'meat') { // pernil: osso + carne
      const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 6), mMed);
      bone.rotation.z = 0.5; g.add(bone);
      const m1 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 9, 7), new THREE.MeshStandardMaterial({ color: 0xa14b2e, roughness: 0.7 }));
      m1.scale.set(1.25, 0.9, 0.9); m1.position.set(-0.07, -0.05, 0); g.add(m1);
      const m2 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 7, 5), mMed);
      m2.position.set(0.12, 0.1, 0); g.add(m2);
    } else if (type === 'armor') { // peitoral azul brilhante
      const pl = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.42, 0.24, 2, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x10243f, emissive: 0x3d8eff, emissiveIntensity: 1.6, metalness: 0.6, roughness: 0.3 }));
      g.add(pl);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x0a1830, emissive: 0x8fd0ff, emissiveIntensity: 3 }));
      core.position.z = 0.13; g.add(core);
    } else {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mNadeB);
      b.scale.y = 1.25; g.add(b);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 6, 14), mNadeR);
      band.rotation.x = Math.PI / 2; g.add(band);
    }
    /* FUSÃO POR MATERIAL. O drop de munição eram QUATRO malhas (a caixa e as
       três cápsulas de latão) e o kit médico TRÊS (a caixa e os dois braços da
       cruz) — cada uma é uma draw call POR OLHO. Medido em estéreo, os drops
       vivos custavam 34 das 460 draw calls do bloco de mundo na pose de
       castelo. Fundido por material o modelo cai pra duas malhas, com os
       vértices no mesmo ponto e o material EXATAMENTE o mesmo (o balde é a
       identidade do material, então cor, emissivo e registro no CSM não se
       mexem).

       As malhas continuam nascendo uma a uma: cada `new THREE.Mesh` come 4
       sorteios do `Math.random` seedado, e a ordem de consumo é contrato do
       worldgen — `fuseBody` roda dentro de `noSeed` e só reorganiza o que já
       existe. O `cache` por tipo faz os 26 do pool dividirem UM buffer de
       vértices em vez de 26 cópias iguais — e, junto, o material do pernil e
       os dois da armadura (que nascem por chamada) passam a ser um só. Os
       outros 25 de cada continuam sendo CRIADOS, porque é o consumo deles que
       o contrato do rand cobra; só não são mais usados. */
    fuseBody(g, { cache: FUSAO, cacheKey: type });
    return g;
  }
  for (let i = 0; i < N; i++) {
    const root = new THREE.Group();
    const models = { ammo: makeModel('ammo'), med: makeModel('med'), nade: makeModel('nade'), meat: makeModel('meat'), armor: makeModel('armor') };
    root.add(models.ammo, models.med, models.nade, models.meat, models.armor);
    root.visible = false;
    scene.add(root);
    pool.push({ root, models, type: 'ammo', live: false, age: 0, q: 0, fixo: false, y: 0, puxa: 0 });
  }
  /* daqui para baixo tudo nasce em noSeed: as peças de antes seguem consumindo
     o Math.random do mundo na mesma ordem, e as novas não consomem nada */
  const CASA = 14, PREMIO = 8;                     // lugares do mapa com item à espera; vagas só de prêmio
  const COR_Q = [0xdfe8e4, 0x49b6ff, 0xffb92e];    // comum, boa, rara
  const VIVE_S = 90, PUXA_M = 3.4, PEGA_M = 1.0, RECUSA_M = 1.6;
  const PRAZO_S = 12, LONGE_M = 40, LONGE_S = 4, VOO_S = 2;   // o prêmio não pego vem voando; quem foi embora recebe antes do prazo
  const PERTO_M = 40;                              // o que está no chão a esta distância conta como estoque
  const FAROIS = 12;                               // baús à vista ao mesmo tempo (`farol`)
  let fachos = null, qualidade = null;
  noSeed(() => {
    const mColete = {};
    for (const [k, c] of Object.entries(COLETES))
      mColete[k] = new THREE.MeshStandardMaterial({ color: c.cor, roughness: 0.62, metalness: 0.15, emissive: c.cor, emissiveIntensity: 0.22 });
    const geo = geometriaDoColete();
    const comColete = p => {
      for (const k in COLETES) { const m = new THREE.Mesh(geo, mColete[k]); m.visible = false; p.models[k] = m; p.root.add(m); }
    };
    for (const p of pool) comColete(p);
    for (let i = 0; i < CASA + PREMIO; i++) {
      const root = new THREE.Group(), models = {}, premio = i >= CASA;
      for (const k of premio ? ['ammo', 'med', 'nade', 'armor'] : ['ammo', 'med', 'nade']) root.add(models[k] = pool[0].models[k].clone());
      root.visible = false; scene.add(root);
      const p = { root, models, type: 'ammo', live: false, age: 0, q: 0, fixo: !premio, y: 0, puxa: 0 };
      comColete(p); pool.push(p);
    }
    for (const p of pool) {
      p.root.scale.setScalar(ESCALA); p.ordem = 0; p.teto = null; p.premio = null; p.disse = false;
      pularEscondido(p.root); for (const k in p.models) pularEscondido(p.models[k]);   // cada item leva todas as versões dele: 750 nós
    }
    /* o facho e o anel de TODOS os itens num comando de desenho só */
    fachos = new THREE.InstancedMesh(geometriaDoFacho(), materialDoFacho(), pool.length + FAROIS);
    fachos.name = 'fachos-de-loot'; fachos.frustumCulled = false; fachos.count = 0; fachos.visible = false;
    fachos.setColorAt(0, new THREE.Color());
    fachos.geometry.setAttribute('aQualidade', qualidade = new THREE.InstancedBufferAttribute(new Float32Array((pool.length + FAROIS) * 3), 3));
    scene.add(fachos);
  });
  const _m = new THREE.Matrix4(), _cor = new THREE.Color(), CIMA = new THREE.Vector3(0, 1, 0), _o = new THREE.Vector3();

  /* O PISO DE QUEM LARGOU, com a mesma conta de quem anda (`groundAt`). Pelo
     relevo, o item de quem morre num andar, no pátio do castelo ou na ponte
     nascia metros abaixo, dentro da pedra. */
  const chao = groundAt || ((x, z, y) => { const h = heightAt(x, z); return y > h + 0.7 ? y - 0.3 : h; });
  const mundo = { groundAt: chao, heightAt, obstaclesNear, WATER_LEVEL, collide: Structures.collide || (() => {}) };
  const pisoDe = pos => chao(pos.x, pos.z, (Number.isFinite(pos.y) ? pos.y : heightAt(pos.x, pos.z)) + 0.3);

  let contador = 0;
  function por(p, pos, type, q) {
    p.type = type; p.live = true; p.age = 0; p.q = q; p.puxa = 0; p.ordem = ++contador; p.premio = null; p.disse = false;
    for (const k in p.models) p.models[k].visible = k === type;
    p.y = Math.max(pisoDe(pos) + 0.5, WATER_LEVEL + 0.2);     // na água, boia
    p.root.position.set(pos.x, p.y, pos.z);
    p.root.scale.setScalar(ESCALA);
    p.teto = null;                                            // medido quando o facho aparece (`tetoDe`)
    p.root.visible = true;
    return p;
  }
  /* debaixo de laje o facho para nela: por cima, apareceria no andar errado */
  const tetoDe = p => (Structures.rayHit ? Structures.rayHit(_o.set(p.root.position.x, p.y, p.root.position.z), CIMA, 14) : Infinity);
  const some = p => { p.live = false; p.root.visible = false; p.premio = null; };
  /* vaga livre; sem nenhuma, a do item mais antigo que não seja colete. Era uma
     fila cega: na 22ª morte de um tiroteio sumia item que ninguém tinha visto */
  function vaga(de = 0, ate = N) {
    let velho = null;
    for (let i = de; i < ate; i++) {
      const p = pool[i];
      if (!p.live) return p;
      if (!velho || (!coleteDe(p.type) && coleteDe(velho.type)) || (!coleteDe(p.type) === !coleteDe(velho.type) && p.ordem < velho.ordem)) velho = p;
    }
    return velho;
  }
  function spawn(pos, type, q = coleteDe(type) ? coleteDe(type).nivel - 1 : 0) { return por(vaga(), pos, type, q); }
  /* um inimigo, um item. `quem` diz o que ele carrega (js/recompensa.js) */
  /* NA PARTIDA ONLINE NÃO HÁ COLETE DAQUI. Lá o escudo é de 50, sai dos baús e
     quem confere o dano é o servidor; um de 150 largado por esqueleto só no
     aparelho de um jogador viraria vantagem que ninguém combinou */
  const naPartida = () => typeof window !== 'undefined' && !!window.__BR_active;
  const VESTIDO = { armor: 1e3 };
  function drop(pos, farto = false, quem = farto ? 'chefe' : 'soldado') {
    const corpo = naPartida() ? { ...VESTIDO, health: player.health, maxHealth: player.maxHealth } : player;
    const perto = pool.filter(p => p.live && Math.hypot(p.root.position.x - pos.x, p.root.position.z - pos.z) < PERTO_M).map(p => p.type);
    let { tipo, q } = escolher(quem, { player: corpo, inventory, gun: getGun() }, sorte, farto, perto);
    if (naPartida() && coleteDe(tipo)) tipo = 'ammo';
    anotarAbate(`deixou ${nomeDoTipo(tipo)}`);
    return spawn(pos, tipo, q);
  }

  /* ---- PRÊMIO DE OBJETIVO ---- */
  const entregas = [];                             // { fonte, x, z, t, bolsa: [[tipo, q]], chama }: o que ainda não chegou ao jogador
  const temPremio = e => { for (const p of pool) if (p.live && p.premio === e) return true; return false; };
  /* `itens`: [[tipo, qualidade 0..2], ...]. Caem em volta de (x, y, z), no mesmo
     piso, onde o jogador chega; o que não tem lugar vai direto para a bolsa.
     `arma`: índice no arsenal. `pentes`: para cada arma aberta. Um aviso só, com tudo o que entrou. */
  function entregar({ fonte = '', x, y, z, itens = [], arma = null, pentes = 0, pts = 0, titulo = '', sub = '', cor, garantido = true, evita = null }) {
    const e = { fonte, x, z, t: 0, bolsa: [], chama: false };
    const ocupado = (a, b) => (evita && evita(a, b)) || pool.some(p => p.live && Math.hypot(p.root.position.x - a, p.root.position.z - b) < 0.8);
    const lugares = lugaresDeEntrega({ fonte: { x, y, z }, para: player.pos, n: itens.length, mundo, evita: ocupado });
    itens.forEach(([tipo, q = coleteDe(tipo) ? coleteDe(tipo).nivel - 1 : 0], i) => {
      if (naPartida() && coleteDe(tipo)) tipo = 'ammo';
      if (!lugares[i]) return void e.bolsa.push([tipo, q]);
      const p = garantido ? vaga(N + CASA, pool.length) : vaga();
      if (p.live && p.premio) receber(p.premio);   // dois chefes seguidos: o prêmio do primeiro entra já
      por(p, lugares[i], tipo, q);
      if (garantido) p.premio = e;
    });
    entregas.push(e);
    const { nova, veio } = armar(arma);
    if (veio.length) ganhar(veio);
    if (pentes) { for (const w of arsenal) if (!w.locked && !w.melee) w.reserve += Math.ceil(w.magSize * pentes); updateAmmoHUD(); }
    if (naPartida()) pts = 0;                      // lá o placar não existe: anunciar pontos era prometer nada
    if (pts) addScore(pts);
    const linha = [nova, sub, pts && `+${pts} pts`].filter(Boolean).join(' · ');
    if (titulo) avisar({ titulo, sub: linha, cor, prio: 'evento' });
  }
  /* destranca a arma e devolve o que dizer dela; quem já a tinha leva munição para ela */
  function armar(arma) {
    const nova = arma === null ? '' : liberarArma(arma);
    if (arma === null || nova || !arsenal) return { nova, veio: [] };
    const w = arsenal[arma], n = Math.ceil(w.magSize * PENTES[1]);
    w.reserve += n; updateAmmoHUD();
    return { nova, veio: [['ammo', n, FRASE.ammo]] };
  }
  /* tudo o que resta da entrega entra na bolsa agora */
  function receber(e) {
    const veio = e.bolsa.flatMap(([tipo, q]) => dar(tipo, q, true));
    e.bolsa = [];
    for (const p of pool) if (p.live && p.premio === e) { some(p); veio.push(...dar(p.type, p.q, true)); }
    if (veio.length) { ganhar(veio); SFX.pickup(); }
  }
  /* direto na bolsa, sem cair no chão. Devolve o que entrou DE VERDADE, somado:
     "+2 granadas · +300 pts". A missão prometia granada a quem já tinha cinco */
  function creditar(itens, pts = 0, arma = null) {
    const soma = new Map(), { nova, veio } = armar(arma);
    const juntar = l => { for (const [chave, n, diz, nome] of l) soma.set(chave, [(soma.get(chave) || [0])[0] + n, nome ? () => nome : diz]); };
    juntar(veio);
    for (const [tipo, q = 0] of itens) juntar(dar(tipo, q, true));
    if (pts) { addScore(pts); juntar([['pts', pts, FRASE.pts]]); }
    return [nova, ...[...soma.values()].map(([n, diz]) => diz(n))].filter(Boolean).join(' · ');
  }
  /* O PRÊMIO NÃO SE PERDE. Passado o prazo ele voa para quem está perto; quem já
     foi embora (ou está voando) recebe direto na bolsa */
  function andarEntregas(dt) {
    if (player.dead) return;                       // morto não recebe; o prêmio espera
    for (let i = entregas.length - 1; i >= 0; i--) {
      const e = entregas[i];
      e.t += dt;
      if (!temPremio(e)) { receber(e); entregas.splice(i, 1); continue; }
      const longe = Math.hypot(player.pos.x - e.x, player.pos.z - e.z) > LONGE_M;
      if (!e.chama && (e.t > PRAZO_S || (longe && e.t > LONGE_S))) { e.chama = true; e.ate = e.t + (longe ? 0 : VOO_S); centerMsg('PRÊMIO NA SUA BOLSA', 2200); }
      if (e.chama && e.t > e.ate) { receber(e); entregas.splice(i, 1); }
    }
  }

  /* O QUE ESPERA NO MAPA. Antes nascia no boot e SUMIA em 40 s, como se fosse de
     inimigo: quem chegava à primeira cabana já não achava nada. Agora fica até
     alguém pegar. Colete pesado no forte, tático nas bases, leve nas torres. */
  const casas = [];
  {
    // cabana e ruína sorteavam o item no stream do mundo: o consumo fica, o sorteio não
    for (const s of Structures.sites || []) if (s.type === 'cabana' || s.type === 'ruína') Math.random();
    const S = Structures.sites || [], de = t => S.filter(s => s.type === t);
    const poe = (x, z, tipo, y) => {
      if (casas.length >= CASA) return;
      /* tronco, caixote ou pé de torre em cima do lugar: o vizinho mais perto */
      const piso = pisoDe({ x, y, z }), [l] = cabeDePe(mundo, x, piso, z) ? [] : lugaresDeEntrega({ fonte: { x, y: piso, z }, mundo });
      casas.push({ x, y: piso, z, ...l, tipo, q: coleteDe(tipo) ? coleteDe(tipo).nivel - 1 : 0 });
    };
    for (const s of de('forte').slice(0, 1)) poe(s.x + 2, s.z + 2, 'colete3', Structures.castle && Structures.castle.floorY);   // o pátio fica 2,7 m acima do relevo
    for (const s of (Structures.baseSites || []).slice(0, 3)) poe(s.x + 3, s.z + 3, 'colete2');
    for (const s of de('torre').slice(0, 2)) poe(s.x + 0.7, s.z + 0.7, 'colete1');
    de('cabana').forEach((s, i) => poe(s.x, s.z, i % 3 === 1 ? 'colete1' : i % 2 ? 'ammo' : 'med'));
    de('ruína').forEach((s, i) => poe(s.x + 1, s.z + 1, i % 2 ? 'nade' : 'ammo'));
  }
  const reporCasas = () => casas.forEach((c, i) => por(pool[N + i], c, c.tipo, c.q));
  reporCasas();

  /* ---- PEGAR ---- */
  const FRASE = {
    ammo: n => `+${n} munição`, med: n => `+${n} ${n > 1 ? 'kits médicos' : 'kit médico'}`, vida: () => '+ vida', nade: n => (n > 1 ? `+${n} granadas` : '+ granada'),
    meat: n => (n > 1 ? `+${n} carnes` : `+ carne${comoComer()}`), pts: n => `+${n} pts`,
  };
  const ferido = () => player.health < player.maxHealth;
  function cabe(tipo) {
    if (tipo === 'ammo') return !getGun().melee;    // de faca na mão não há pente para encher
    if (tipo === 'med') return inventory.medkits < inventory.medkitsMax || ferido();
    if (tipo === 'meat') return inventory.meat < inventory.meatMax || ferido();
    if (coleteDe(tipo)) return player.armor < coleteDe(tipo).max;
    return inventory.nades < inventory.nadesMax;
  }
  const porque = tipo => (tipo === 'ammo' ? 'MUNIÇÃO: SAQUE UMA ARMA' : tipo === 'med' ? `KITS CHEIOS ${inventory.medkits}/${inventory.medkitsMax}`
    : tipo === 'meat' ? `CARNE CHEIA ${inventory.meat}/${inventory.meatMax}` : coleteDe(tipo) ? 'SEU COLETE É MELHOR' : `GRANADAS CHEIAS ${inventory.nades}/${inventory.nadesMax}`);
  /* põe na bolsa e devolve o que entrou DE VERDADE, [[chave, quanto, diz, nome?]], ou null
     se não coube. `garantido` (prêmio) sempre entra: o que não cabe vira o que
     serve, vida, conserto do colete, munição ou pontos */
  function dar(tipo, q, garantido = false) {
    const colete = coleteDe(tipo), entra = cabe(tipo), disse = [];
    if (!entra && !garantido) return null;
    if (tipo === 'ammo') {
      const arma = entra ? getGun() : (arsenal || []).find(w => !w.melee && !w.locked);
      if (arma) { const n = Math.ceil(arma.magSize * PENTES[q]); arma.reserve += n; disse.push(['ammo', n, FRASE.ammo]); updateAmmoHUD(); }
    } else if (tipo === 'med') {
      const k = Math.min(inventory.medkitsMax - inventory.medkits, q === 2 ? 2 : 1), cura = [0, 30, 50][q] + (k ? 0 : 30);
      inventory.medkits += k;
      if (k) disse.push(['med', k, FRASE.med]);
      if (cura && ferido()) { player.healPool += cura; disse.push(['vida', cura, FRASE.vida]); }
      updateInvHUD();
    } else if (tipo === 'meat') {
      if (inventory.meat < inventory.meatMax) { inventory.meat++; disse.push(['meat', 1, FRASE.meat]); }
      else if (ferido()) { player.healPool += 20; disse.push(['vida', 20, FRASE.vida]); }
      updateInvHUD();
    } else if (colete) {
      if (entra) {
        player.armorMax = Math.max(colete.max, player.armor > 0 ? player.armorMax : 0);
        player.armor = colete.max;
        disse.push([`colete n${colete.nivel}`, colete.max, () => `${tipo === 'armor' ? 'ARMADURA DO GUARDIÃO' : colete.nome} · segura ${colete.max} de dano`, nomeDoTipo(tipo)]);
      } else if (player.armor < player.armorMax) { player.armor = Math.min(player.armorMax, player.armor + colete.max); disse.push(['conserto', 1, () => '+ colete consertado']); }
      updateArmorHUD();
    } else {
      const n = Math.min(inventory.nadesMax - inventory.nades, q + 1);
      inventory.nades += n;
      if (n) disse.push(['nade', n, FRASE.nade]);
      else if ((arsenal || []).some(w => !w.melee && !w.locked)) return dar('ammo', Math.min(q, 1), true);
      updateInvHUD();
    }
    if (!disse.length && naPartida()) return tipo === 'ammo' ? disse : dar('ammo', Math.min(q, 1), true);
    if (!disse.length) { addScore(TROCO); disse.push(['pts', TROCO, FRASE.pts]); }
    return disse;
  }
  /* recolhe a peça do chão; com `garantido`, entra de qualquer jeito (js/voltadapista.js) */
  function recolher(p, garantido = !!p.premio) {
    const veio = dar(p.type, p.q, garantido);
    if (!veio) return false;
    if (veio.length) ganhar(veio);
    SFX.pickup();
    some(p);
    return true;
  }
  /* o motivo, uma vez por item e sem repetir a mesma frase a cada passo */
  let naoDito = '', naoEm = -99;
  function dizerRecusa(p, t) {
    p.disse = true;
    if (p.type === naoDito && t > naoEm && t < naoEm + 20) return;
    naoDito = p.type; naoEm = t;
    centerMsg(porque(p.type), 2000);
  }
  /* O FACHO DE UM BAÚ, no mesmo comando de desenho. No capim ele some a 9 m: sobra
     um brilho entre as lâminas. `farol(chave, { x, y, z }, alcance)`; sem lugar,
     apaga; sem alcance, vê-se do mapa inteiro e com o dobro da altura (o do golem) */
  const farois = [];
  function farol(chave, pos, alcance = Infinity) {
    const i = farois.findIndex(f => f.chave === chave);
    if (i >= 0) farois.splice(i, 1);
    if (!pos) return;
    const f = { chave, x: pos.x, y: pos.y, z: pos.z, alcance, teto: null };
    if (alcance === Infinity) farois.unshift(f); else farois.push(f);   // sem vaga para todos, o do golem é o que fica
  }
  function porFarois(n) {
    for (let i = 0; i < farois.length && n < pool.length + FAROIS; i++) {
      const f = farois[i], d = Math.hypot(player.pos.x - f.x, player.pos.z - f.z), longe = f.alcance === Infinity;
      if (d > f.alcance || d < PERTO_DEMAIS) continue;        // ao lado dele, a haste passava na frente do baú
      if (f.teto === null) f.teto = Structures.rayHit ? Structures.rayHit(_o.set(f.x, f.y + 1, f.z), CIMA, 14) + 1 : Infinity;
      porFacho(n++, f.x, f.y + 0.04, f.z, Math.max(1, d * 0.17), Math.min(Math.max(1.15, d * (longe ? 0.116 : 0.058)), (f.teto - 0.1) / (FACHO_H + PONTA)) * dePerto(d), OURO, OURO);
    }
    return n;
  }
  /* chegando perto, a haste e o losango descem até sumir, e fica o anel no chão. Quem parava
     em cima de uma granada que não cabia na bolsa tinha o facho na frente da mira */
  const PERTO_DEMAIS = 2.4, INTEIRO_M = 4;
  const dePerto = d => Math.min(1, Math.max(0, (d - PERTO_DEMAIS) / (INTEIRO_M - PERTO_DEMAIS)));
  function porFacho(n, x, y, z, larg, alto, cor, anel) {
    _m.makeScale(larg, alto, larg).setPosition(x, y, z);
    fachos.setMatrixAt(n, _m); fachos.setColorAt(n, _cor.setHex(cor));
    _cor.setHex(anel); qualidade.setXYZ(n, _cor.r, _cor.g, _cor.b);
  }
  const ESCUDO = player.armorMax;                  // o escudo de sempre: é o que vale online
  let vestia = 0;
  function update(dt, t) {
    /* o colete acabou: o estalo e os estilhaços são de js/hitfeel.js; a palavra é daqui */
    if (vestia > 0 && player.armor <= 0 && !player.dead) centerMsg('COLETE QUEBROU', 1500);
    vestia = player.armor;
    const online = naPartida(), voando = !!(state && state.flying); let n = 0;
    if (online && player.armorMax > ESCUDO) { player.armorMax = ESCUDO; player.armor = Math.min(player.armor, ESCUDO); updateArmorHUD(); }
    if (entregas.length) andarEntregas(dt);
    for (const p of pool) {
      if (!p.live) continue;
      if (online && coleteDe(p.type)) { p.root.visible = false; continue; }
      if (!p.fixo && !p.premio) p.age += dt;
      const o = p.root.position, dx = player.pos.x - o.x, dy = player.pos.y + 0.9 - o.y, dz = player.pos.z - o.z, d = Math.hypot(dx, dy, dz);
      p.root.rotation.y += dt * 1.6;
      if (p.age > VIVE_S) { some(p); continue; }
      /* chegou perto: voa para o corpo. Voando de helicóptero, `player.pos` é o chão lá embaixo */
      const chama = !!p.premio && p.premio.chama, perto = !player.dead && !voando && (chama || d < PUXA_M);
      if (perto && (p.premio || cabe(p.type))) {
        p.puxa += dt * (chama ? 60 : 14);
        if (d < PEGA_M + p.puxa * dt) { if (recolher(p)) continue; }
        else { const k = Math.min(1, p.puxa * dt / d); o.x += dx * k; o.y += dy * k; o.z += dz * k; }
      } else {
        if (perto && !p.disse && d < RECUSA_M) dizerRecusa(p, t);
        p.puxa = 0; o.y = p.y + Math.sin(t * 2.2 + o.x) * 0.06;
      }
      p.root.visible = p.age < VIVE_S - 8 || Math.sin(t * 14) > 0; // pisca antes de sumir
      if (p.root.visible && d < 90) {
        /* de longe o facho cresce com a distância: 0,34° de largura e 6,3° de altura */
        if (p.teto === null) p.teto = tetoDe(p);
        const leva = !!p.premio || cabe(p.type);            // o que não se leva não chama: baixo e fino, abaixo da mira
        const larg = Math.max(1, d * 0.17) * (leva ? 1 : 0.6), alto = Math.min(Math.max(1, d * 0.058) * (leva ? 1 + p.q * 0.35 : 0.6), (p.teto + 0.4) / (FACHO_H + PONTA)) * dePerto(d);
        porFacho(n++, o.x, p.y - 0.46, o.z, larg, alto, COR_DO_TIPO[p.type], COR_Q[p.q]);
      }
    }
    n = porFarois(n);
    fachos.count = n; fachos.visible = n > 0;
    if (n) { fachos.instanceMatrix.needsUpdate = true; fachos.instanceColor.needsUpdate = true; qualidade.needsUpdate = true; }
  }
  /* o que se vê no mapa. Na partida online os coletes daqui não existem */
  function actives() { const online = naPartida(); return pool.filter(p => p.live && !(online && coleteDe(p.type))); }
  /* JOGAR DE NOVO: chão limpo e o que esperava no mapa de volta, sem gastar sorteio */
  function recomecar() {
    for (const p of pool) some(p);
    entregas.length = 0; naoDito = ''; vestia = 0;
    reporCasas();
  }
  return { spawn, drop, entregar, creditar, recolher, farol, update, actives, recomecar, get entregas() { return entregas; } };
}

/* peitoral com ombreiras, gola e três bolsos: um volume só, que se lê como
   colete a 20 m */
export function geometriaDoColete() {
  const partes = [];
  const caixa = (w, h, d, x, y, z, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); g.translate(x, y, z); partes.push(g); };
  caixa(0.44, 0.4, 0.09, 0, 0, 0.09); caixa(0.44, 0.4, 0.09, 0, 0, -0.09);
  caixa(0.07, 0.26, 0.2, 0.2, -0.05, 0); caixa(0.07, 0.26, 0.2, -0.2, -0.05, 0);
  caixa(0.1, 0.06, 0.24, 0.14, 0.22, 0, -0.25); caixa(0.1, 0.06, 0.24, -0.14, 0.22, 0, 0.25);
  for (const x of [-0.14, 0, 0.14]) caixa(0.11, 0.13, 0.05, x, -0.1, 0.155);
  return juntar(partes);
}
/* Anel no chão, haste com contorno escuro e losango na ponta, em cruz: 104
   triângulos. O contorno é o que se vê na grama clara e na areia; a cor é a do
   tipo (instância) e a do anel, a da qualidade (`aQualidade`). */
function geometriaDoFacho() {
  const pos = [], cor = [], anel = [];
  const tri = (a, b, c, k, r = 0) => { for (const p of [a, b, c]) { pos.push(...p); cor.push(k, k, k); anel.push(r); } };
  const quad = (a, b, c, d, k, r) => { tri(a, b, c, k, r); tri(a, c, d, k, r); };
  const W = 0.035, m = W / 2, e = m + W * 0.45, ESCURO = 0.03;
  for (const eixo of [0, 1]) {
    const P = (u, y, s = 0) => (eixo ? [s, y, u] : [u, y, s]);
    quad(P(-m, 0), P(m, 0), P(m, FACHO_H), P(-m, FACHO_H), 1);
    for (const l of [-1, 1]) quad(P(l * m, 0), P(l * e, 0), P(l * e, FACHO_H), P(l * m, FACHO_H), ESCURO);
    /* o losango claro fica 4 mm à frente do escuro, dos dois lados */
    for (const [r, h, k, s] of [[W * 3.1, PONTA, ESCURO, 0], [W * 2.2, PONTA * 0.7, 1, 0.004], [W * 2.2, PONTA * 0.7, 1, -0.004]])
      for (const c of [h, -h]) tri(P(-r, FACHO_H, s), P(r, FACHO_H, s), P(0, FACHO_H + c, s), k);
  }
  const L = 20, p = (r, i) => [Math.cos(i / L * Math.PI * 2) * r, 0, Math.sin(i / L * Math.PI * 2) * r];
  for (let i = 0; i < L; i++) { quad(p(0.42, i), p(0.5, i), p(0.5, i + 1), p(0.42, i + 1), 1, 1); quad(p(0.5, i), p(0.54, i), p(0.54, i + 1), p(0.5, i + 1), ESCURO, 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  g.setAttribute('aAnel', new THREE.Float32BufferAttribute(anel, 1));
  return g;
}
/* o anel não engorda com a distância e tem cor própria */
function materialDoFacho() {
  const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, vertexColors: true, fog: false });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAnel; attribute vec3 aQualidade;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nif (aAnel > 0.5) vColor.rgb = color * aQualidade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aAnel > 0.5) transformed.xz /= instanceMatrix[0][0];');
  };
  return m;
}
const juntar = partes => mergeGeometries(partes, false);
