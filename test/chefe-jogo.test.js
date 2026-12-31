/* ================================================================
   O DONO DO MORRO NO JOGO (solo, no navegador): a FIAÇÃO e a luta de verdade.

   O que ele decide está em test/chefe-luta.test.js, em Node. Aqui é o jogo inteiro: o
   gatilho, a mira e a recarga do game.js contra ele, a barra de vida, o radar, a missão,
   o prêmio no piso e na bolsa, JOGAR DE NOVO e a partida BR, onde ele não existe.

   ÂNCORAS: o que está escrito e pintado na tela (texto, tempo de relógio, pixel do radar),
   os pixels que mudam quando se tira o corpo dele da cena, e a bolsa do jogador.
   Portas 29051 e 29052.
   ================================================================ */
'use strict';
/* global K, Piloto */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');
const { piloto } = require('./helpers/luta-chefe');

const PREPARA = () => {
  const { G, MP } = window.QA, P = MP.player, T = MP.THREE, C = G.Chefe, e = C.e, el = id => document.getElementById(id), texto = id => el(id).textContent;
  const casa = G.Structures.favela.montada.chefe, LADO = 128, tela = new T.WebGLRenderTarget(LADO, LADO), corpos = MP.scene.getObjectByName('inimigos');
  const foto = () => { const b = new Uint8Array(LADO * LADO * 4), r = MP.renderer; r.setRenderTarget(tela); r.clear(); r.render(MP.scene, MP.camera); r.readRenderTargetPixels(tela, 0, 0, LADO, LADO, b); r.setRenderTarget(null); return b; };
  window.K = {
    C, P, e, casa, texto, espera: ms => new Promise(f => setTimeout(f, ms)),
    por(x, y, z) { P.pos.set(x, y + 0.02, z); P.vel.set(0, 0, 0); },
    olha(q = e.group.position, alto = 1.2) { MP.camera.position.set(P.pos.x, P.pos.y + 1.62, P.pos.z); MP.camera.lookAt(q.x, q.y + alto, q.z); MP.camera.updateMatrixWorld(true); },
    ate(s, fim, cada) { for (let i = 0; i < s * 60; i++) { if (cada) cada(); G.tick(1 / 60); if (fim && fim()) return i / 60; } return null; },
    /* só os `n` guardas mais longe da mansão ficam de pé: o morro não está dominado, e ninguém se mete */
    sozinho(n = 3) { const d = g => Math.hypot(g.guarda.x - casa.x, g.guarda.z - casa.z); [...G.Morro.tropa].sort((a, b) => d(b) - d(a)).slice(n).forEach(g => { g.alive = false; g.health = 0; g.deadT = 99; g.respawnT = Infinity; g.group.visible = false; }); },
    ferir(n) { e.damage(n, e.group.position.clone().add(new T.Vector3(0, 1.3, 0)), new T.Vector3(0, 0, 1), false); },
    /* derruba pelas três fases, sem esperar as corridas */
    derrubar() { for (let i = 0; i < 40 && e.alive; i++) { C.estado.indo = null; C.estado.mudou = true; C.estado.desde = -99; K.ferir(200); K.ate(0.1); } },
    async barra() { await K.espera(700); return { aberta: +getComputedStyle(el('bossWrap')).opacity > 0.5, nome: texto('bossName'), cheia: parseFloat(el('bossFill').style.width) }; },      // ela acende e apaga aos poucos
    pontos: () => +texto('scoreVal').replace(/\D/g, ''),
    /* quantos pixels mudam quando se tira o corpo dos soldados da cena: se só ele está ali, é o desenho dele */
    desenho() { const a = foto(), antes = corpos.visible; corpos.visible = false; const b = foto(); corpos.visible = antes; let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n; },
    /* atira nele enquanto ele troca de lugar, e conta por tiro: a vida desceu? a tela mostrou número ou marcador? tocou metal? */
    atirar(s, perto = null) {
      const { SFX, justPressed } = MP, som = SFX.impacto, n = { valeu: 0, mudo: 0, emVao: 0, mentiu: 0 }, marca = el('hitmarker'), numeros = document.getElementsByClassName('dmgnum'); let metal = 0; SFX.impacto = (p, m) => { metal += m === 'metal'; return som(p, m); };
      for (let i = 0; i < s * 60 && C.estado.indo; i++) {
        if (perto) perto(); K.olha(); G.mouse.aiming = !perto; G.mouse.shooting = true; justPressed.add('Mouse0'); for (const d of numeros) d.textContent = ''; marca.classList.remove('show'); metal = 0;
        const antes = e.health; G.tick(1 / 60); const mostrou = marca.classList.contains('show') || [...numeros].some(d => d.textContent);
        if (e.health < antes) n[mostrou ? 'valeu' : 'mudo']++; else if (mostrou) n.mentiu++; else if (metal) n.emVao++;
      }
      G.mouse.shooting = G.mouse.aiming = false; SFX.impacto = som; return n;
    },
    /* sem colete, e correndo para o lugar novo com a vida a `sobra` do limiar em que ela para */
    correndo(sobra) { P.invulnUntil = 1e12; K.por(527.4, 56.48, 22.6); K.ate(1, null, () => K.olha()); K.ferir(300); K.ate(1.5); K.ferir(1400 * 0.41); e.health = 1400 * 0.3 + 1 + sobra; return C.estado.indo; },
    /* o que ficou escrito na tela, e por quanto tempo de relógio cada título */
    async lido(s) { const vistos = {}, t0 = performance.now(); let antes = t0; while (performance.now() - t0 < s * 1000) { await K.espera(40); const t = performance.now(), b = el('banner'); if (b.classList.contains('show')) { const q = b.firstChild.textContent; vistos[q] = (vistos[q] || 0) + (t - antes) / 1000; } antes = t; } return vistos; },
  };
};
/* pixels vermelhos ou laranja (ponto de soldado, losango de chefe) a até 20 px do meio do radar */
async function noRadar(h) {
  await new Promise(f => setTimeout(f, 250));
  const caixa = await h.play(() => { const r = document.getElementById('minimap').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  const png = await h.page.screenshot({ clip: caixa, encoding: 'base64' });
  return h.play(async png => {
    const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), c = new OffscreenCanvas(img.width, img.height).getContext('2d'); c.drawImage(img, 0, 0);
    const p = c.getImageData(0, 0, img.width, img.height).data; let n = 0;
    for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) { const i = (y * img.width + x) * 4; if (Math.hypot(x - img.width / 2, y - img.height / 2) < 20 * img.width / 168 && p[i] > 190 && p[i + 1] > 40 && p[i + 1] < 150 && p[i + 2] < 100) n++; }
    return n;
  }, png);
}

describe('O dono do morro no jogo solo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 29051, online: false });
    await h.play(async () => { window.__MP.renderer.setAnimationLoop(null); await window.__game.Car.ready; });
    await h.play(PREPARA); await h.page.evaluate(piloto());
  });
  after(async () => { if (h) await h.close(); });

  it('a missão manda para lá; quem chega lê de quem é a casa; a barra é de quando ele acorda, e o losango, de quando se viu', async t => {
    const r = await h.play(async () => {
      const { G } = window.QA, { casa, C } = K, out = {}; G.Tela.limpar(); G.Missions.idx = 6; out.missao = K.texto('missionText'); out.alvo = Math.hypot(G.Missions.alvo.x - casa.x, G.Missions.alvo.z - casa.z); G.Missions.idx = 3;      // a estrela da missão fica na borda, no forte, e não em cima dele
      K.sozinho(); const lendo = K.lido(7); K.por(540.5, G.groundAt(540.5, 24, 57), 24); K.ate(1); K.desenho(); out.fora = [C.fase, (await K.barra()).aberta]; out.lido = await lendo;
      K.por(527, 53.18, 24.8); K.ate(1.2, null, () => K.olha()); K.desenho(); K.ate(0.4); out.dentro = [C.fase, await K.barra(), C.estado.visto];
      return out;
    });
    const antes = await noRadar(h);
    const s = await h.play(async () => {
      const { C, e, P } = K; P.invulnUntil = 1e12; K.por(527.4, 56.48, 20.2); K.olha(); const desenho = K.desenho(); K.ate(0.5, null, () => K.olha()); K.ferir(170); K.ate(0.1); P.invulnUntil = 0;
      return { visto: C.estado.visto, ferido: (await K.barra()).cheia, desenho, d: Math.hypot(e.group.position.x - P.pos.x, e.group.position.z - P.pos.z), erros: window.QA.G.errors.length };
    });
    const depois = await noRadar(h);
    t.diagnostic(JSON.stringify({ ...r, ...s, antes, depois }));
    assert.match(r.missao, /Morro do Vagalume.*chefe/); assert.ok(r.alvo < 1);
    assert.deepEqual(r.fora, [0, false]); assert.ok(r.lido['MANSÃO DO CHEFE'] >= 2, 'chegou e nada na tela diz de quem é a casa');
    assert.equal(r.dentro[0], 1); assert.deepEqual(r.dentro[1], { aberta: true, nome: 'DONO DO MORRO', cheia: 100 }); assert.equal(r.dentro[2], false, 'visto através da laje');
    assert.ok(s.visto && s.desenho > 60, `cenário: ${s.desenho} pixels dele na tela`); assert.equal(antes, 0, `${antes} pixels no radar antes de alguém o ver`); assert.ok(depois > 15, `${depois} pixels de losango no radar depois de visto`);
    assert.ok(Math.abs(s.ferido - 90) < 0.5, `perdeu 170 de 1 700 e a barra diz ${s.ferido} %`); assert.equal(s.erros, 0);
  });

  it('com o gatilho, a mira e a recarga do jogo, contra ele e seis seguranças: 20 a 55 s, com dano, e se vence', async t => {
    const L = [];
    for (let s = 1; s <= 12; s++) L.push(await h.play(s => {
      const { G } = window.QA, { casa, e } = K; G.restartMatch(); const P = Piloto.mundo(), d = g => Math.hypot(g.guarda.x - casa.x, g.guarda.z - casa.z); P.deMira = true;
      [...G.Morro.tropa].sort((a, b) => d(a) - d(b)).forEach((g, i) => { if (i >= 6) { g.alive = false; g.health = 0; g.deadT = 99; g.respawnT = Infinity; g.group.visible = false; } });
      const antes = K.pontos(), F = Piloto.lutar(P, { semente: s, comeco: { x: 527, y: 53.18, z: 24.8 } });
      return { venceu: F.venceu, dura: +F.dura.toFixed(1), dano: Math.round(F.dano), tiros: F.tiros, rajadas: F.rajadas, fases: F.fases.length - 1, lugares: F.lugares, pontos: K.pontos() - antes, trofeu: !!(G.Chefe.trofeu.noChao || G.Chefe.trofeu.tem), vivo: e.alive, erros: G.errors.length };
    }, s));
    t.diagnostic(L.map(l => JSON.stringify(l)).join('\n'));
    /* a taxa e a duração se medem com muitas lutas, em Node; aqui, que o jogo de verdade dá a mesma luta. São doze: de 79
       lutas medidas (mediana 24 s, quartis 21 e 27), quatro sorteadas saem da faixa 1 vez em 30, e doze, 1 em 150.
       33 tiros é o mínimo (1 700 de vida e colete, 52 na cabeça); só no corpo são 66, e uma luta boa fecha neles */
    const V = L.filter(l => l.venceu), dura = V.map(l => l.dura).sort((a, b) => a - b), meio = dura[V.length >> 1];
    assert.ok(V.length >= 6, `venceu ${V.length} de 12`); assert.ok(meio >= 20 && meio <= 55, `lutas de ${dura.join(', ')} s`); assert.ok(V.every(l => l.fases === 3 && l.tiros > 33 && l.pontos >= 2600 && l.trofeu && !l.vivo) && V.some(l => l.lugares.length > 1), 'fase pulada, sem mudar de lugar ou sem prêmio');
    /* o perigo é o da luta típica: cobrar dano de TODAS reprovava uma de 11,8 s em que nada pegou (1 em 36 lutas de três
       rodadas; medianas de 77, 104 e 118). Uma limpa em doze é sorte; duas, ou mediana baixa, é o chefe manso */
    const dano = V.map(l => l.dano).sort((a, b) => a - b); assert.ok(dano[V.length >> 1] >= 40 && dano[1] > 0, `dano das lutas: ${dano.join(', ')}`);
    assert.ok(L.every(l => !l.erros)); assert.deepEqual(h.pageErrors, []);
  });

  /* trocando de lugar ele não perde a fase seguinte: a vida para no limiar. A tela dizia que
     cada tiro valia, com número, marcador e som de carne, e a barra parada */
  it('o tiro que não lhe tira vida toca metal e não mostra número nem marcador; o que tira, mostra', async t => {
    const r = await h.play(() => { const { G } = window.QA; G.restartMatch(); K.sozinho(); const indo = K.correndo(80), n = K.atirar(6); K.P.invulnUntil = 0; return { indo, ...n, erros: G.errors.length }; });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.indo && r.valeu >= 2, 'cenário: antes do limiar o tiro vale, e a tela mostra'); assert.equal(r.mudo, 0); assert.equal(r.mentiu, 0, `${r.mentiu} tiros sem efeito com número ou marcador na tela`);
    assert.ok(r.emVao >= 4, `só ${r.emVao} tiros em vão com som de metal`); assert.equal(r.erros, 0);
  });

  it('caiu: o prêmio fica no piso da sala, o aviso se lê, a missão conclui, e tudo entra na bolsa', async t => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, { C, P, e } = K, out = {}, raio = new MP.THREE.Raycaster(), baixo = new MP.THREE.Vector3(0, -1, 0); G.restartMatch(); G.Tela.limpar(); K.sozinho(); G.Missions.idx = 6;
      P.invulnUntil = 1e12; K.por(527.4, 56.48, 22.6); K.ate(1.5); const antes = K.pontos(); K.derrubar(); out.morto = !e.alive; out.pontos = K.pontos() - antes; const pe = e.group.position;
      const fuzil = C.trofeu.noChao, itens = G.Pickups.actives().filter(i => i.premio), piso = [];
      MP.scene.updateMatrixWorld(true); const malhas = []; MP.scene.traverseVisible(o => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.geometry.isInstancedBufferGeometry && o.name !== 'fuzilDeOuro') malhas.push(o); });
      for (const p of [fuzil, ...itens.map(i => i.root.position)]) { raio.set(new MP.THREE.Vector3(p.x, pe.y + 1.4, p.z), baixo); raio.far = 9; const q = raio.intersectObjects(malhas, false).find(q => q.distance > 1.1); piso.push({ corpo: Math.hypot(p.x - pe.x, p.z - pe.z), piso: q ? pe.y + 1.4 - q.distance - pe.y : -9 }); }
      out.piso = piso; out.tipos = itens.map(i => i.type).sort(); out.soltos = G.Pickups.actives().filter(i => !i.premio && Math.hypot(i.root.position.x - pe.x, i.root.position.z - pe.z) < 8).map(i => i.type); out.fuzil = C.trofeu.malha.visible;
      out.lido = await K.lido(9); K.ate(0.5); out.missao = K.texto('missionText');
      const bolsa = () => ({ colete: P.armor, kits: G.inventory.medkits, bala: G.arsenal[0].reserve }), tinha = bolsa();
      for (const p of [...itens.map(i => i.root.position.clone()), { ...fuzil }]) { K.por(p.x, pe.y, p.z); K.ate(0.8); }
      const tem = bolsa(); Object.assign(out, { ganhou: Object.fromEntries(Object.keys(tem).map(k => [k, tem[k] - tinha[k]])), sobrou: G.Pickups.actives().filter(i => i.premio).length, arma: [G.arsenal[0].name, G.arsenal[0].mag, G.arsenal[0].dmg], itens: G.Tela.estado().itens, lista: K.texto('slots').includes('FUZIL DE OURO'), erros: G.errors.length });
      K.por(0, G.groundAt(0, 4, 999), 4); out.calou = K.ate(120, () => !G.Morro.alarme.ligado); K.ate(0.3); out.fora = K.texto('missionText'); P.invulnUntil = 0;
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.morto && r.fuzil); assert.deepEqual(r.tipos, ['ammo', 'colete3', 'med']); assert.deepEqual(r.soltos.filter(t => t !== 'ammo'), [], 'além do prêmio, ele largou item de soldado'); assert.equal(r.pontos, 100 + 2500 + 1500, 'abate, chefe e missão');
    for (const p of r.piso) assert.ok(p.corpo > 1 && p.corpo < 6 && Math.abs(p.piso) < 0.15, `caiu a ${p.corpo.toFixed(1)} m dele, com o piso a ${p.piso.toFixed(2)} m`);
    assert.ok(r.lido['O CHEFE CAIU'] >= 2, `o aviso ficou ${r.lido['O CHEFE CAIU']} s`); assert.ok(r.lido['MISSÃO CONCLUÍDA'] >= 2);
    /* Era 'Mundo livre' já ali dentro. O dono pediu o objetivo do morro no painel enquanto se está nele: faltam os três que `sozinho` deixou */
    assert.equal(r.missao, 'Cace os 3 do morro'); assert.ok(r.calou !== null, 'cenário: o alarme não se calou'); assert.match(r.fora, /Mundo livre/, 'a missão acabou, e fora do morro o painel não diz');
    assert.equal(r.ganhou.colete, 150); assert.equal(r.ganhou.kits, 2); assert.ok(r.ganhou.bala >= 90 + 45 && !r.sobrou); assert.deepEqual(r.arma, ['FUZIL DE OURO', 45, 36]); assert.ok(r.lista, 'a lista de armas não o diz');
    assert.ok(r.itens.includes('FUZIL DE OURO'), r.itens.join(' | ')); assert.equal(r.erros, 0); assert.deepEqual(h.pageErrors, []);
  });

  it('quem morre para ele lê na tela como não morrer assim: a reta, ou o círculo; e quem morre de outra coisa, não', async t => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, { C, P } = K, out = {}, morto = async () => { for (let i = 0; i < 60 && !document.getElementById('deathScreen').classList.contains('show'); i++) await K.espera(50); return K.texto('deathSub'); };
      /* acordado, com um golpe de vida, e só um jeito de morrer: a bala ou a granada */
      const comecar = (bala, granada) => { G.restartMatch(); K.sozinho(); K.por(527.4, 56.48, 22.6); P.invulnUntil = 1e12; K.ate(1); P.invulnUntil = 0; P.armor = 0; P.health = 4;
        C.estado.granadaEm = granada ? 0 : 1e9; C.estado.parado.em = -99; if (!bala) { C.e.avisoAte = C.e.burstLeft = 0; C.e.nextBurst = 1e9; } };
      const cai = () => K.ate(12, () => P.dead, () => { if (!P.dead) P.health = 4; });
      comecar(true, false); out.tRajada = cai(); out.rajada = await morto(); await K.espera(400); out.atras = [...document.querySelectorAll('#banner.show')].map(b => b.textContent).concat(+getComputedStyle(document.getElementById('centerMsg')).opacity > 0.1 ? [K.texto('centerMsg')] : []);
      comecar(false, true); out.tGranada = cai(); out.granada = await morto();
      comecar(false, false); MP.playerDamage(50, null, { type: 'fall' }); out.caiu = P.dead; K.ate(0.3); out.outra = await morto(); G.restartMatch(); out.limpa = C.licao;
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.tRajada !== null && /saia da reta vermelha/.test(r.rajada), r.rajada); assert.deepEqual(r.atras, [], 'aviso atrás do VOCÊ MORREU'); assert.ok(r.tGranada !== null && /saia do círculo/.test(r.granada), r.granada);
    assert.ok(r.caiu, 'cenário: não morreu da queda'); assert.doesNotMatch(r.outra, /DONO DO MORRO/); assert.equal(r.limpa, '');
  });

  it('JOGAR DE NOVO: inteiro, de colete, na sala e à vista; a barra e o losango somem, o troféu fica', async t => {
    const r = await h.play(async () => {
      const { G } = window.QA, { C, P, e, casa } = K, morrer = () => { P.health = 0; P.dead = true; const deu = G.restartMatch(); K.sozinho(); K.ate(0.2); return deu; };
      morrer(); P.invulnUntil = 1e12; K.por(527.4, 56.48, 22.6); K.olha(); K.desenho(); K.ate(1.5, null, () => K.olha()); const antes = [C.fase, C.estado.visto]; K.derrubar(); const f = { ...C.trofeu.noChao }; K.por(f.x, casa.y, f.z); K.ate(1); P.invulnUntil = 0; antes.push(e.alive, C.trofeu.tem);
      const voltou = morrer();
      const out = { antes, voltou, vivo: e.alive, vida: e.health, colete: e.colete, fase: C.fase, longe: Math.hypot(e.group.position.x - casa.x, e.group.position.z - casa.z), alto: e.group.position.y - casa.y, barra: (await K.barra()).aberta, losango: C.estado.visto, missao: G.Missions.idx, trofeu: [G.arsenal[0].name, G.arsenal[0].mag, C.trofeu.malha.visible], premio: G.Pickups.actives().filter(i => i.premio).length };
      P.invulnUntil = 1e12; K.por(527.4, 56.48, 22.6); K.ate(0.3, null, () => K.olha()); out.desenho = K.desenho(); out.roupa = e.corpo.classe & 64; P.invulnUntil = 0; out.erros = G.errors.length;
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.deepEqual(r.antes, [1, true, false, true], 'cenário: visto, derrubado e com o troféu na mão'); assert.deepEqual([r.voltou, r.vivo, r.vida, r.colete, r.fase, r.barra, r.losango, r.premio], [true, true, 1400, 300, 0, false, false, 0]); assert.ok(r.longe < 1 && Math.abs(r.alto) < 0.3, `voltou a ${r.longe.toFixed(1)} m da mesa dele`);
    assert.ok(r.desenho > 60, `${r.desenho} pixels dele na tela`); assert.ok(r.roupa, 'voltou sem o colete no corpo'); assert.equal(r.missao, 0); assert.deepEqual(r.trofeu, ['FUZIL DE OURO', 45, false]); assert.equal(r.erros, 0); assert.deepEqual(h.pageErrors, []);
  });

  it('na destruição da cidade, sem comando, nada o fere; quando a vista volta, volta a valer', async t => {
    const r = await h.play(async comando => {
      const { G } = window.QA, { P, e } = K, mede = new Function('return ' + comando)(), vida = () => P.health + P.armor; G.restartMatch(); K.sozinho(); P.invulnUntil = 0; K.por(527.4, 56.48, 22.6); P.health = 100; P.armor = 0;
      const out = { briga: K.ate(12, () => vida() < 95) }; P.health = 100; out.antes = mede(); P.health = 100;
      window.__CityDestruction.sync({ eventId: 'no-solo', seed: 7, state: 'intact', cinematicStartedAt: Date.now() - 7000, impactAt: Date.now() + 1500 }); G.tick(1 / 60); out.durante = mede();
      const t0 = performance.now(); let quadros = 0; while (G.state.cinematic && performance.now() - t0 < 9000) { G.tick(1 / 60); quadros++; await K.espera(4); }
      Object.assign(out, { quadros, durou: (performance.now() - t0) / 1000, perdeu: 100 - vida(), acabou: !G.state.cinematic, chefe: e.alive }); out.depois = mede(); P.health = 100; out.volta = K.ate(14, () => vida() < 95); G.restartMatch(); out.erros = G.errors.length;
      return out;
    }, comando.toString());
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.briga !== null && r.chefe && r.quadros > 60 && r.acabou, 'cenário: em plena briga, com a cinemática de verdade'); assert.deepEqual(r.antes, [false, 10]);
    assert.deepEqual(r.durante, [true, 0], 'ferido sem comando'); assert.equal(r.perdeu, 0); assert.deepEqual(r.depois, [false, 10]); assert.ok(r.volta > 2, `o primeiro golpe veio ${r.volta} s depois`); assert.equal(r.erros, 0); assert.deepEqual(h.pageErrors, []);
  });
});

/* A DESTRUIÇÃO DA CIDADE de verdade (city-destruction-client.js) no meio da luta. O comando
   some, e com ele a defesa: no solo nada fere; na partida online a regra é a de sempre */
const comando = () => { const { G, MP } = window.QA, P = K.P, vida = () => P.health + P.armor, tinha = vida(); MP.playerDamage(10, null, { type: 'enemy' }); return [!!G.state.cinematic, Math.round(tinha - vida())]; };

describe('No BR o dono do morro não existe', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, bot, faca;
  before(async () => {
    h = await bootGame({ port: 29052, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300' } }); await h.play(PREPARA);
    /* antes da partida ainda é solo, e é só com o servidor no ar que a faca golpeia (br-game.js) */
    faca = await h.play(() => {
      const { G, MP } = window.QA, { C, P, e } = K, arma = G.gunIndex; K.sozinho(); const indo = K.correndo(80); G.switchWeapon(5); K.ate(0.6);
      const n = K.atirar(6, () => { const p = e.group.position; K.por(p.x, p.y, p.z - 1.1); }); G.switchWeapon(arma); C.recomecar(); e.respawn(); P.invulnUntil = 0; MP.player.vel.set(0, 0, 0); return { indo, ...n };
    });
    /* ganhou o troféu no solo, antes de a partida começar */
    await h.play(() => { K.C.trofeu.largar({ x: K.P.pos.x, y: K.P.pos.y, z: K.P.pos.z }); for (let i = 0; i < 90 && !K.C.trofeu.tem; i++) K.C.trofeu.update(1 / 60, K.P, false); });
    bot = await startBRMatch(h, { serverPort: h.port, flags: { cidade: false } });
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('a faca também: em vão, toca metal e não mostra número', t => {
    t.diagnostic(JSON.stringify(faca));
    assert.ok(faca.indo && faca.valeu >= 1, 'cenário'); assert.equal(faca.mentiu, 0, `${faca.mentiu} golpes sem efeito com número na tela`); assert.ok(faca.emVao >= 3, `só ${faca.emVao} golpes em vão com som de metal`);
  });

  it('na sala dele: ninguém, nenhuma barra, nenhum losango, nenhum erro; e o fuzil é o de todos', async t => {
    const r = await h.play(async () => {
      const { G } = window.QA, { C, P, e, casa } = K, vida = P.health, tinha = C.trofeu.tem; K.por(527.4, 56.48, 22.6); K.ate(6, null, () => K.olha(casa));
      return { tinha, br: !!window.__BR_active, fase: C.fase, desenho: K.desenho(), barra: (await K.barra()).aberta, losango: G.Bosses.filter(b => b.name === 'DONO DO MORRO' && b.alive).length, perdeu: vida - P.health, avisou: G.Tela.estado().banner, malhas: C.malhas.filter(m => m.visible).length, arma: [G.arsenal[0].magSize, G.arsenal[0].dmg, /OURO/.test(G.arsenal[0].name)], perto: Math.hypot(e.group.position.x - P.pos.x, e.group.position.z - P.pos.z), erros: G.errors.length };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.br && r.tinha, 'cenário'); assert.deepEqual([r.fase, r.desenho, r.barra, r.losango, r.perdeu, r.malhas, r.erros], [0, 0, false, 0, 0, 0, 0]); assert.doesNotMatch(r.avisou || '', /CHEFE|MANSÃO/);
    assert.deepEqual(r.arma, [30, 30, false], 'entrou na partida com o fuzil de ouro'); assert.deepEqual(h.pageErrors, []);
  });

  it('na partida, a destruição da cidade não protege ninguém: o dano continua valendo', async () => {
    const r = await h.play(comando => { const { G } = window.QA, P = K.P; P.invulnUntil = 0; P.health = 100; P.armor = 0; G.state.cinematic = true; const n = new Function('return ' + comando)()(); G.state.cinematic = false; P.health = 100; return n; }, comando.toString());
    assert.deepEqual(r, [true, 10], 'virou imunidade no meio da partida');
  });
});
