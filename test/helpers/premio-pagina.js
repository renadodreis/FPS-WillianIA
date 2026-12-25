/* ================================================================
   LER UM PRÊMIO COMO O JOGADOR O VÊ (roda NA PÁGINA, no solo).

   window.__W: a bolsa antes e depois, os números que estão escritos no HUD, o que a
   linha de itens disse que entrou, quanto tempo cada aviso ficou na tela, se o item
   está em cima do piso DESENHADO e à vista, e andar até ele com a tecla W.
   As réguas são de fora do código do prêmio: DOM, malha desenhada (raycast) e a
   física de quem anda.
   ================================================================ */
'use strict';

const instalarPremio = () => {
  const G = window.__game, MP = window.__MP, QA = window.QA, P = MP.player, T = MP.THREE, $ = id => document.getElementById(id);
  const quadro = () => new Promise(r => requestAnimationFrame(r)), espera = ms => new Promise(r => setTimeout(r, ms));
  P.invulnUntil = 1e9;
  /* ninguém interrompe: quem não é do evento dorme (e serve de soldado emprestado) */
  const dormir = () => { for (const l of [G.Enemies.list, G.Skeletons.list, G.Night.list]) for (const e of l) { e.alive = false; e.deadT = 99; e.respawnT = 1e9; if (e.group) e.group.visible = false; } };
  dormir();

  /* ---- a bolsa e o que está escrito na tela ---- */
  const bolsa = () => ({ kits: G.inventory.medkits, granadas: G.inventory.nades, carne: G.inventory.meat, colete: Math.round(P.armor),
    balas: G.arsenal.reduce((n, a) => n + (a.melee ? 0 : a.reserve), 0), armas: G.arsenal.flatMap((a, i) => (a.locked ? [] : [i])), pontos: +$('scoreVal').textContent });
  /* a barra do colete, no solo, é absoluta: cheia é o pesado, 150 */
  const hud = () => { const n = id => +($(id).textContent.replace(/\D/g, '') || 0), c = $('invCarne'), arma = G.arsenal[G.gunIndex];
    return { tela: [n('medCount'), n('nadeCount'), c.hidden ? 0 : +c.children[1].textContent, Math.round(parseFloat($('armorFill').style.width) || 0), n('ammoReserve')],
      jogo: [G.inventory.medkits, G.inventory.nades, G.inventory.meat, Math.round(P.armor / 150 * 100), arma.melee ? 0 : arma.reserve] }; };
  const limpa = (cheia = false) => {
    const I = G.inventory; I.medkits = cheia ? I.medkitsMax : 0; I.nades = cheia ? I.nadesMax : 0; I.meat = cheia ? I.meatMax : 0;
    P.armor = cheia ? 150 : 0; P.armorMax = cheia ? 150 : 50; P.health = P.maxHealth; P.healPool = 0; P.dead = false;
    for (const a of G.arsenal) if (!a.melee) { a.reserve = 0; a.mag = a.magSize; a.reloading = false; }
    /* a bolsa mudou por fora do jogo: a tela parte do mesmo zero, e só o jogo a muda daqui em diante */
    $('medCount').textContent = I.medkits; $('nadeCount').textContent = I.nades; $('invCarne').hidden = !I.meat; $('invCarne').children[1].textContent = I.meat;
    $('armorFill').style.width = (P.armor / 150 * 100) + '%'; $('ammoReserve').textContent = '| 0';
  };
  const ganhou = (a, d) => ({ kits: d.kits - a.kits, granadas: d.granadas - a.granadas, carne: d.carne - a.carne, colete: d.colete - a.colete, balas: d.balas - a.balas,
    armas: d.armas.filter(i => !a.armas.includes(i)), pontos: d.pontos - a.pontos });

  /* ---- o que a tela disse, e por quanto tempo ---- */
  let vistos = {}, dito = {}, ultimo = {};
  let antes = performance.now();
  setInterval(() => {
    const t = performance.now(), d = t - antes; antes = t;
    const some = (f, txt) => { if (txt) vistos[f + txt] = (vistos[f + txt] || 0) + d; };
    if ($('banner').classList.contains('show')) some('', $('banner').innerText.replace(/\s+/g, ' ').trim());
    if ($('centerMsg').style.opacity === '1') some('centro: ', $('centerMsg').textContent);
  }, 30);
  /* a linha de itens SOMA enquanto está na tela: conta-se o que cada mudança acrescentou */
  const linha = $('itensGanhos');
  const contar = () => {
    if (!linha.classList.contains('show')) { ultimo = {}; return; }
    for (const s of linha.children) {
      const chave = s.className.replace('ganho ', '').split(' ')[0], m = /\+\s?(\d+)/.exec(s.textContent), n = m ? +m[1] : 1;
      dito[chave] = (dito[chave] || 0) + n - (ultimo[chave] || 0); ultimo[chave] = n;
    }
  };
  new MutationObserver(contar).observe(linha, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
  const zerarTela = () => { G.Tela.limpar(); vistos = {}; dito = {}; ultimo = {}; };

  /* ---- o piso desenhado e o que se vê ---- */
  const raio = new T.Raycaster(), BAIXO = new T.Vector3(0, -1, 0), _d = new T.Vector3();
  function malhas(...fora) {
    const pular = new Set([MP.camera, G.Boss.group, G.Alien.group, ...G.Pickups.actives().map(p => p.root), ...fora]), out = [];
    const desce = o => {
      if (!o.visible || pular.has(o)) return;
      if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !(o.material && o.material.depthWrite === false)) out.push(o);
      for (const f of o.children) desce(f);
    };
    MP.scene.updateMatrixWorld(true); desce(MP.scene);
    return out;
  }
  /* o item: altura dele sobre o piso DESENHADO logo abaixo, e se um olho em `de` o vê */
  function olhar(p, de, M = malhas()) {
    const o = p.root.position, c = new T.Vector3(o.x, p.y, o.z);
    raio.set(c, BAIXO); raio.far = 60; raio.near = 0;
    const chao = raio.intersectObjects(M, false)[0];
    const olho = new T.Vector3(de[0], de[1], de[2]), L = _d.copy(c).sub(olho).length();
    raio.set(olho, _d.normalize()); raio.far = L - 0.35;
    const tapa = raio.intersectObjects(M, false)[0];
    return { tipo: p.type, x: +o.x.toFixed(2), z: +o.z.toFixed(2), acima: chao ? +(p.y - chao.point.y).toFixed(2) : null, visto: !tapa, tapa: tapa ? tapa.object.name || tapa.object.parent.name || '?' : '',
      aVista: p.root.visible, a: +L.toFixed(1) };
  }
  /* altura do facho do item em pixels de uma tela de 390 de altura, na câmera do jogo */
  function facho(p) {
    const f = MP.scene.getObjectByName('fachos-de-loot'), m = f.instanceMatrix.array, o = p.root.position;
    for (let i = 0; i < (f.visible ? f.count : 0); i++) if (Math.hypot(m[i * 16 + 12] - o.x, m[i * 16 + 14] - o.z) < 0.1) {
      const y = m[i * 16 + 13], h = m[i * 16 + 5] * 2.14, C = MP.camera; C.updateMatrixWorld(true);
      return Math.abs(new T.Vector3(o.x, y + h, o.z).project(C).y - new T.Vector3(o.x, y, o.z).project(C).y) / 2 * 390;
    }
    return 0;
  }

  /* ---- o corpo do jogador ---- */
  function por(x, y, z, alvo = null) {
    for (const k in G.keys) G.keys[k] = false;
    P.pos.set(x, y, z); P.vel.set(0, 0, 0); P.onGround = true;
    MP.camera.position.set(x, y + 1.62, z);
    if (alvo) MP.camera.lookAt(alvo[0], y + 1.62, alvo[1]);
  }
  /* com a tecla W, virado para lá; devolve a que distância parou */
  async function andar(x, z, perto = 0.8, limite = 9000, ate = () => false) {
    const t0 = performance.now();
    while (performance.now() - t0 < limite && !ate() && Math.hypot(P.pos.x - x, P.pos.z - z) >= perto) {
      MP.camera.lookAt(x, MP.camera.position.y, z); G.keys.KeyW = true; await quadro();
    }
    G.keys.KeyW = false; return +Math.hypot(P.pos.x - x, P.pos.z - z).toFixed(2);
  }
  /* vai a pé buscar o prêmio que está no chão, do mais perto ao mais longe */
  async function pegar() {
    const passos = [], voou = () => G.Pickups.entregas.some(e => e.chama);
    for (let i = 0; i < 8; i++) {
      const L = G.Pickups.actives().filter(p => p.premio).sort((a, b) => a.root.position.distanceTo(P.pos) - b.root.position.distanceTo(P.pos));
      if (!L.length) break;
      const p = L[0], o = p.root.position.clone(), d = await andar(o.x, o.z, 0.7, 6000, () => !p.live);
      await quadro(); passos.push({ tipo: p.type, faltou: p.live ? d : 0 });
      if (p.live) break;
    }
    return { passos, voou: voou(), sobrou: G.Pickups.actives().filter(p => p.premio).length };
  }
  const premios = () => G.Pickups.actives().filter(p => p.premio);
  const matar = (chefe, parte) => { const p = chefe.pos().clone(), v = new T.Vector3(0, 0, 1); for (let i = 0; i < 600 && chefe.alive; i++) chefe.damage(60, p, v, parte); };
  /* está desenhado: visível, e todos acima dele até a cena */
  const naTela = o => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === MP.scene) return true; } return false; };

  window.__W = { G, MP, P, T, QA, $, quadro, espera, dormir, bolsa, hud, limpa, ganhou, zerarTela, malhas, olhar, facho, por, andar, pegar, premios, matar, naTela,
    get vistos() { return vistos; }, get dito() { return dito; } };
  /* com todos dormindo o morro se dá por dominado, com aviso e 2000 pontos, no primeiro quarto de segundo de jogo. Espera
     por isso: com a máquina cheia caía depois de anotada a bolsa, e o suprimento "pagava" 2300 */
  return (async () => { for (let i = 0; i < 600 && !window.__BR_active && !G.Morro.dominado; i++) await quadro(); })();
};

module.exports = { instalarPremio };
