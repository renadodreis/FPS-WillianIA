/* ================================================================
   PICKUPS — o que cai do inimigo e o que espera nas construções.
   O QUE cai é js/recompensa.js; aqui é como se vê e como se pega: item maior,
   com um facho e um anel na cor da qualidade, que voa para a mão de quem chega
   perto (em VR ninguém se abaixa para catar) e diz na tela o que deu.
   ================================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fuseBody, noSeed } from './meshutils.js';
import { sorteador } from './mente.js';
import { COLETES, PENTES, coleteDe, escolher } from './recompensa.js';

export function createPickups(deps) {
  const { heightAt, SFX, scene, Structures, showBanner, centerMsg, getGun, updateAmmoHUD, updateInvHUD, updateArmorHUD, player, inventory, worldSeed = 424242 } = deps;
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
  const CASA = 14;                                 // lugares do mapa com item à espera
  const COR_Q = [0xdfe8e4, 0x49b6ff, 0xffb92e];    // comum, boa, rara
  const VIVE_S = 90, PUXA_M = 3.4, PEGA_M = 1.0;
  let fachos = null;
  noSeed(() => {
    const mColete = {};
    for (const [k, c] of Object.entries(COLETES))
      mColete[k] = new THREE.MeshStandardMaterial({ color: c.cor, roughness: 0.62, metalness: 0.15, emissive: c.cor, emissiveIntensity: 0.22 });
    const geo = geometriaDoColete();
    const comColete = p => {
      for (const k in COLETES) { const m = new THREE.Mesh(geo, mColete[k]); m.visible = false; p.models[k] = m; p.root.add(m); }
    };
    for (const p of pool) comColete(p);
    for (let i = 0; i < CASA; i++) {
      const root = new THREE.Group(), models = {};
      for (const k of ['ammo', 'med', 'nade']) root.add(models[k] = pool[0].models[k].clone());
      root.visible = false; scene.add(root);
      const p = { root, models, type: 'ammo', live: false, age: 0, q: 0, fixo: true, y: 0, puxa: 0 };
      comColete(p); pool.push(p);
    }
    for (const p of pool) p.root.scale.setScalar(1.3);
    /* o facho e o anel de TODOS os itens num comando de desenho só */
    fachos = new THREE.InstancedMesh(geometriaDoFacho(), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }), pool.length);
    fachos.name = 'fachos-de-loot'; fachos.frustumCulled = false; fachos.count = 0; fachos.visible = false;
    fachos.setColorAt(0, new THREE.Color());
    scene.add(fachos);
  });
  const _m = new THREE.Matrix4(), _cor = new THREE.Color();

  let idx = 0;
  /* `pos.y` acima do terreno é piso de verdade (o Executivo morre no 3º andar):
     pelo relevo, o item dele caía no térreo e o jogador não via nada */
  function por(p, pos, type, q) {
    p.type = type; p.live = true; p.age = 0; p.q = q; p.puxa = 0;
    for (const k in p.models) p.models[k].visible = k === type;
    const chao = heightAt(pos.x, pos.z);
    p.y = (Number.isFinite(pos.y) && pos.y > chao + 0.4 ? pos.y : chao) + 0.5;
    p.root.position.set(pos.x, p.y, pos.z);
    p.root.visible = true;
    return p;
  }
  function spawn(pos, type, q = coleteDe(type) ? coleteDe(type).nivel - 1 : 0) {
    const casa = pool.findIndex((p, i) => i >= N && casas[i - N] && Math.hypot(casas[i - N].x - pos.x, casas[i - N].z - pos.z) < 0.1);
    if (casa >= 0) return void por(pool[casa], casas[casa - N], type, q);     // JOGAR DE NOVO repõe o item do lugar
    // sobrescreve o mais velho que não seja colete; na dúvida, a fila
    for (let i = 0; i < N && pool[idx].live && coleteDe(pool[idx].type); i++) idx = (idx + 1) % N;
    const p = pool[idx]; idx = (idx + 1) % N;
    por(p, pos, type, q);
  }
  /* um inimigo, um item. `quem` diz o que ele carrega (js/recompensa.js) */
  /* NA PARTIDA ONLINE NÃO HÁ COLETE DAQUI. Lá o escudo é de 50, sai dos baús e
     quem confere o dano é o servidor; um de 150 largado por esqueleto só no
     aparelho de um jogador viraria vantagem que ninguém combinou */
  const naPartida = () => typeof window !== 'undefined' && !!window.__BR_active;
  const VESTIDO = { armor: 1e3 };
  function drop(pos, farto = false, quem = farto ? 'chefe' : 'soldado') {
    const corpo = naPartida() ? { ...VESTIDO, health: player.health, maxHealth: player.maxHealth } : player;
    let { tipo, q } = escolher(quem, { player: corpo, inventory, gun: getGun() }, sorte, farto);
    if (naPartida() && coleteDe(tipo)) tipo = 'ammo';
    spawn(pos, tipo, q);
  }

  /* O QUE ESPERA NO MAPA. Antes nascia no boot e SUMIA em 40 s, como se fosse de
     inimigo: quem chegava à primeira cabana já não achava nada. Agora fica até
     alguém pegar. Colete pesado no forte, tático nas bases, leve nas torres. */
  const casas = [];
  {
    // cabana e ruína sorteavam o item no stream do mundo: o consumo fica, o sorteio não
    for (const s of Structures.sites || []) if (s.type === 'cabana' || s.type === 'ruína') Math.random();
    const S = Structures.sites || [], poe = (x, z, tipo, y) => { if (casas.length < CASA) { casas.push({ x, z, y }); por(pool[N + casas.length - 1], { x, z, y }, tipo, coleteDe(tipo) ? coleteDe(tipo).nivel - 1 : 0); } };
    const de = t => S.filter(s => s.type === t);
    for (const s of de('forte').slice(0, 1)) poe(s.x + 2, s.z + 2, 'colete3', Structures.castle && Structures.castle.floorY);   // o pátio fica 2,7 m acima do relevo
    for (const s of (Structures.baseSites || []).slice(0, 3)) poe(s.x + 3, s.z + 3, 'colete2');
    for (const s of de('torre').slice(0, 2)) poe(s.x + 1.5, s.z + 1.5, 'colete1');
    de('cabana').forEach((s, i) => poe(s.x, s.z, i % 3 === 1 ? 'colete1' : i % 2 ? 'ammo' : 'med'));
    de('ruína').forEach((s, i) => poe(s.x + 1, s.z + 1, i % 2 ? 'nade' : 'ammo'));
  }

  function collect(p) {
    const q = p.q, colete = coleteDe(p.type);
    if (p.type === 'ammo') {
      const arma = getGun();
      if (arma.melee) return false;                 // de faca na mão não há pente para encher: espera
      const n = Math.ceil(arma.magSize * PENTES[q]);
      arma.reserve += n;
      updateAmmoHUD();
      centerMsg(`+${n} munição`, 900);
    } else if (p.type === 'med') {
      const cabem = inventory.medkitsMax - inventory.medkits, vida = [0, 30, 50][q];
      const k = Math.min(cabem, q === 2 ? 2 : 1), cura = vida + (k ? 0 : 30);
      if (!k && player.health >= player.maxHealth) return false;
      inventory.medkits += k; player.healPool += cura;
      centerMsg([k && `+${k} kit médico`, cura && '+ vida'].filter(Boolean).join(' · '), 900);
      updateInvHUD();
    } else if (p.type === 'meat') {
      if (inventory.meat >= inventory.meatMax) { player.healPool += 20; centerMsg('+ vida', 700); }
      else { inventory.meat++; centerMsg('+ carne (F para comer)', 900); }
      updateInvHUD();
    } else if (colete) {
      if (player.armor >= colete.max) return false; // o que está no corpo é melhor
      player.armorMax = Math.max(colete.max, player.armor > 0 ? player.armorMax : 0);
      player.armor = colete.max;
      updateArmorHUD();
      if (p.type === 'armor') showBanner('ARMADURA DO GUARDIÃO<small>segura 150 de dano e absorve 70% de cada golpe</small>', 4000);
      else centerMsg(`${colete.nome} · segura ${colete.max} de dano`, 1600);
    } else {
      if (inventory.nades >= inventory.nadesMax) return false; // sem espaço: fica no chão
      const n = Math.min(inventory.nadesMax - inventory.nades, q + 1);
      inventory.nades += n;
      updateInvHUD();
      centerMsg(n > 1 ? `+${n} granadas` : '+ granada', 900);
    }
    SFX.pickup();
    p.live = false;
    p.root.visible = false;
    return true;
  }
  const ESCUDO = player.armorMax;                  // o escudo de sempre: é o que vale online
  let vestia = 0;
  function update(dt, t) {
    /* o colete acabou: o estalo e os estilhaços são de js/hitfeel.js; a palavra é daqui */
    if (vestia > 0 && player.armor <= 0 && !player.dead) centerMsg('COLETE QUEBROU', 1500);
    vestia = player.armor;
    const online = naPartida(); let n = 0;
    if (online && player.armorMax > ESCUDO) { player.armorMax = ESCUDO; player.armor = Math.min(player.armor, ESCUDO); updateArmorHUD(); }
    for (const p of pool) {
      if (!p.live) continue;
      if (online && coleteDe(p.type)) { p.root.visible = false; continue; }
      if (!p.fixo) p.age += dt;
      const o = p.root.position, dx = player.pos.x - o.x, dy = player.pos.y + 0.9 - o.y, dz = player.pos.z - o.z, d = Math.hypot(dx, dy, dz);
      p.root.rotation.y += dt * 1.6;
      if (p.age > VIVE_S) { p.live = false; p.root.visible = false; continue; }
      /* chegou perto: voa para o corpo. O que não cabe volta a flutuar no lugar */
      if (!player.dead && !(p.recusa > t && p.recusa < t + 5) && d < PUXA_M) {
        p.puxa += dt * 14;
        if (d < PEGA_M + p.puxa * dt) { if (collect(p)) continue; p.recusa = t + 2; p.puxa = 0; o.y = p.y; }
        else { const k = Math.min(1, p.puxa * dt / d); o.x += dx * k; o.y += dy * k; o.z += dz * k; }
      } else { p.puxa = 0; o.y = p.y + Math.sin(t * 2.2 + o.x) * 0.06; }
      p.root.visible = p.age < VIVE_S - 8 || Math.sin(t * 14) > 0; // pisca antes de sumir
      if (p.root.visible && d < 90) {
        const larg = 1 + Math.max(0, d - 12) * 0.05;  // de longe o facho engrossa: continua achável
        _m.makeScale(larg, 1 + p.q * 0.35, larg).setPosition(o.x, p.y - 0.46, o.z);
        fachos.setMatrixAt(n, _m); fachos.setColorAt(n, _cor.setHex(COR_Q[p.q])); n++;
      }
    }
    fachos.count = n; fachos.visible = n > 0;
    if (n) { fachos.instanceMatrix.needsUpdate = true; fachos.instanceColor.needsUpdate = true; }
  }
  function actives() { return pool.filter(p => p.live); }
  return { spawn, drop, update, actives };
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
function geometriaDoFacho() {
  const partes = [new THREE.RingGeometry(0.42, 0.5, 20).rotateX(-Math.PI / 2)];
  for (const a of [0, Math.PI / 2]) partes.push(new THREE.PlaneGeometry(0.035, 1.9).translate(0, 0.95, 0).rotateY(a));
  return juntar(partes);
}
const juntar = partes => mergeGeometries(partes, false);
