//# allFunctionsCalledOnLoad
/* ================================================================
   OS BAÚS DA PARTIDA ONLINE, do lado de quem joga. ONDE eles ficam é do servidor
   (js/baus.js, no `init`): aqui eles são desenhados, abertos, e pousados de novo
   quando a cidade cai. `criarSaque` põe na bolsa o que saiu de um baú ou do
   espólio de um morto.

   br-game.js é script clássico e recebe os dois por window.__game.
   ================================================================ */
import { buildChest, assentarBaus, tirarEntulho, BRILHO, FACHO_M, TAMPA_ABERTA } from './chestmodel.js';
import { ondeFica, veOBau } from './baus.js';
import { CITY_CENTER, CITY_RADIUS } from './citylayout.js';

const VER_M = 260, SOMBRA_M = 90; // além disso o baú nem entra no desenho; e a sombra dele, a 90 m, tem 5 px
const VER_XR_M = 120;             // no headset são dois comandos por baú em cada olho, e a 120 m ele tem 10 px
const ABRE_M = 2.4, ANDAR_M = 3;  // o braço e a diferença de altura, os mesmos de js/xr/xrinteract.js
const ABRE_S = 0.28, OURO_S = 0.9;

/* `farol(chave, pos | null, alcance)`: o facho de um baú (js/pickups.js) */
export function criarBausDaPartida({ scene, csmMat, groundAt, farol = () => {}, emXR = () => false }) {
  const lista = [], movendo = [], saqueados = new Set();
  let caiu = false;

  function pousar(alguns) {
    const onde = alguns.map(b => ({ ...ondeFica(b.dado, caiu), group: b.g }));
    onde.forEach((l, i) => { const b = alguns[i]; b.x = l.x; b.z = l.z; b.g.position.set(l.x, l.y, l.z); });
    assentarBaus(scene, onde, groundAt);
    for (const b of alguns) farol(b.key, saqueados.has(b.key) ? null : b.g.position, b.key === 'boss' ? undefined : FACHO_M);
  }
  function por(dado) {
    const { group: g, lid, glow, loot } = buildChest(csmMat), b = { key: dado.key, dado, g, lid, glow, loot, opened: false, x: dado.x, z: dado.z, t: 0 };
    g.rotation.y = dado.ry; scene.add(g); lista.push(b);
    return b;
  }
  const saquear = b => { b.opened = true; b.lid.rotation.x = TAMPA_ABERTA; b.glow.emissiveIntensity = BRILHO.VAZIO; b.loot.visible = false; };

  function montar(dados, jaAbertos = []) {
    for (const key of jaAbertos) saqueados.add(key);
    for (const d of dados) por(d);
    pousar(lista);
    for (const b of lista) if (saqueados.has(b.key)) saquear(b);
  }
  /* o do golem: maior, mais aceso e com um facho que se vê do mapa inteiro */
  function lendario(dado) {
    const b = por(dado);
    b.g.scale.setScalar(1.3); b.glow.emissiveIntensity = BRILHO.CHEFE;
    pousar([b]);
    if (saqueados.has(b.key)) saquear(b);
  }
  /* a tampa sobe e o ouro fica à vista antes de sumir, como no solo */
  function abrir(key) {
    const b = lista.find(o => o.key === key);
    saqueados.add(key);
    if (!b || b.opened) return;
    b.opened = true; b.t = 0; movendo.push(b); farol(key, null);
  }
  function andar(dt) {
    for (let i = movendo.length - 1; i >= 0; i--) {
      const b = movendo[i], k = Math.min(1, (b.t += dt) / ABRE_S);
      b.lid.rotation.x = TAMPA_ABERTA * k * (2 - k);
      if (b.t >= OURO_S) { saquear(b); movendo.splice(i, 1); }
    }
  }
  /* a cidade caiu: o do heliponto desce com a torre, e os da rua pousam no chão
     que ficou no lugar do asfalto e da calçada. Só eles: fora dali o chão é o mesmo,
     e assentar os 55 lia o pavimento do mapa inteiro num quadro só, no meio do
     ataque (0,3 s de tela parada no celular) */
  const naCidade = b => Math.hypot(b.x - CITY_CENTER.x, b.z - CITY_CENTER.z) < CITY_RADIUS;
  function cidade(destruida) {
    if (destruida === caiu) return;
    caiu = destruida;
    pousar(lista.filter(naCidade));
    if (caiu) tirarEntulho(scene, lista);
  }
  function ver(p) {
    const ate = emXR() ? VER_XR_M : VER_M;
    for (const b of lista) {
      const dx = p.x - b.x, dz = p.z - b.z, d2 = dx * dx + dz * dz, sombra = d2 < SOMBRA_M * SOMBRA_M;
      b.g.visible = d2 < ate * ate;
      if (b.sombra !== sombra) { b.sombra = sombra; for (const m of b.g.children) m.castShadow = sombra; }
    }
  }
  /* o mais perto que se VÊ: pela parede o servidor recusa (server.js `seVe`, a mesma conta com
     folga), então pela parede o botão nem aparece. As paredes são as da bala, que o jogo põe em
     window.__game (sem elas, a distância decide sozinha, como antes) */
  const bloqueia = (a, b) => { const S = globalThis.__game && globalThis.__game.Structures; return !!(S && S.segBlocked && S.segBlocked(a, b)); };
  function perto(p) {
    let melhor = null, d2 = ABRE_M * ABRE_M;
    for (const b of lista) {
      const dx = p.x - b.x, dz = p.z - b.z, d = dx * dx + dz * dz;
      if (!b.opened && d < d2 && Math.abs(p.y - b.g.position.y) < ANDAR_M && veOBau(bloqueia, p, b.g.position)) { d2 = d; melhor = b; }
    }
    return melhor;
  }
  /* onde está o do golem, enquanto ninguém o abre: a marca do mapa */
  const doGolem = () => { const b = lista.find(o => o.key === 'boss'); return b && !b.opened ? b : null; };
  return { lista, montar, lendario, abrir, andar, cidade, ver, perto, doGolem };
}

/* O QUE SAIU, NA BOLSA. Cada cartão diz só o que ENTROU: "+100 armadura" era dito
   a quem recebia 50, e "granada" a quem já tinha cinco. E a munição de quem só tem
   faca, que sumia, espera a primeira arma.
   São no máximo cinco cartões, as armas primeiro: a tela guarda cinco (o celular
   mostra três), e do espólio de quem tinha tudo as armas saíam antes de serem lidas.
   `receber(itens)` devolve { cartoes: [{ txt, raridade }], resumo }: o resumo é a
   linha do headset, onde o cartão (página) não existe. */
const PADRAO = { ammo: 30, armor: 50, med: 1, nade: 1 }, CURA = 30;
export function criarSaque({ arsenal, inventory: bolsa, player, armaNaMao, equipar }) {
  let guardada = 0;
  const soma = { ammo: 0, armor: 0, med: 0, nade: 0 };
  function receber(itens) {
    const cartoes = [], novas = [], curto = [];
    const disse = (txt, raridade, resumo) => { cartoes.push({ txt, raridade }); if (resumo) curto.push(resumo); };
    let balas = 0, repetidas = [];
    soma.ammo = guardada; soma.armor = soma.med = soma.nade = 0;
    for (const it of itens) {
      const w = it.type === 'weapon' ? arsenal[it.weapon] : null, n = Math.max(0, it.ammo || 0);
      if (!w) { if (it.type in soma) soma[it.type] += it.amount || PADRAO[it.type]; continue; }
      w.reserve += n;
      if (w.locked) { w.locked = false; w.mag = w.magSize; novas.push({ nome: w.name, raridade: it.rarity || 'comum' }); }
      else if (n) { balas += n; repetidas.push(w.name); }
      if (armaNaMao().melee) equipar(it.weapon);
    }
    if (novas.length > 2) disse(`🔫 ${[...new Set(novas.map(a => a.nome.split(' "')[0]))].join(' · ')}`, 'lendário', `${novas.length} armas`);
    else for (const a of novas) disse(`🔫 ${a.nome} · ${a.raridade}`, a.raridade, a.nome);
    if (soma.armor) {
      const antes = player.armor;
      player.armor = Math.min(player.armorMax, antes + soma.armor);
      const n = Math.round(player.armor - antes);
      if (n) disse(`🛡 +${n} armadura`, 'raro', `+${n} armadura`); else disse('🛡 armadura cheia', 'comum');
    }
    if (soma.med) {
      const k = Math.min(soma.med, bolsa.medkitsMax - bolsa.medkits), resto = soma.med - k, cura = resto > 0 && player.health < player.maxHealth;
      bolsa.medkits += k;
      if (cura) player.healPool += resto * CURA;
      if (k || cura) disse('✚ ' + [k > 1 ? `${k} kits médicos` : k && 'kit médico', cura && '+ vida'].filter(Boolean).join(' '), 'incomum', k > 1 ? `${k} kits` : k ? 'kit médico' : '+ vida');
      else disse(`✚ kits cheios ${bolsa.medkits}/${bolsa.medkitsMax}`, 'comum');
    }
    if (soma.ammo) {
      const w = armaNaMao().melee ? arsenal.find(a => !a.locked && !a.melee) : armaNaMao(), chegou = soma.ammo - guardada;
      guardada = w ? 0 : soma.ammo;
      if (w) { w.reserve += soma.ammo; balas += soma.ammo; repetidas = []; }
      else if (chegou) disse(`📦 +${chegou} munição para a primeira arma`, 'comum', `+${chegou} munição`);
    }
    if (balas) disse(`📦 +${balas} munição${repetidas.length === 1 ? ` · ${repetidas[0]}` : ''}`, 'comum', `+${balas} munição`);
    if (soma.nade) {
      const k = Math.min(soma.nade, bolsa.nadesMax - bolsa.nades);
      bolsa.nades += k;
      if (k) disse(k > 1 ? `● +${k} granadas` : '● + granada', 'incomum', k > 1 ? `${k} granadas` : 'granada'); else disse(`● granadas cheias ${bolsa.nades}/${bolsa.nadesMax}`, 'comum');
    }
    return { cartoes, resumo: curto.join(' · ') };
  }
  return { receber, get guardada() { return guardada; } };
}
