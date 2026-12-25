/* ================================================================
   A GUARNIÇÃO DO MORRO (js/guarnicao.js), no morro de verdade (js/favela.js), com os
   soldados de js/enemies.js e um jogador que o teste dirige.

   O dono pediu "mais de 30 inimigos armados posicionados em lajes, becos e vielas...
   hostis contra qualquer pessoa ou carro", e no dia anterior: "enxames, já está ficando
   chato". Cada caso mede um dos dois lados: que o morro é cheio e perigoso, e que não
   persegue, não amontoa e não prende ninguém. Relógio de jogo, sorteio por semente.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { morroReal, noMorro, carroNoMorro, subida, andar, aVista, atirar } = require('./helpers/morro-node');
const { importar } = require('./helpers/pve-mundo');

let M, O, posar;
before(async () => { M = await morroReal(); ({ O } = await importar('corpoforma.js')); ({ posar } = await importar('corpos.js')); });
const LONGE = { x: 380, z: 25 }, ASFALTO = [430, 22.5];
const deitar = (P, e) => e.damage(1e4, e.group.position.clone(), new P.THREE.Vector3(1, 0, 0), true);
const papel = (P, q) => P.G.tropa.filter(e => e.guarda.papel === q);
const dano = P => P.golpes.reduce((a, g) => a + g[1], 0);
/* conta a cada quadro quem saiu do morro, quem está no ar e quem tem ordem de andar e, sem
   estar brigando, não sai do lugar há mais de 5 s. No ar é o voo mais comprido, não a soma: descer um degrau de
   0,6 m leva 0,2 s, e quem briga na boca de uma escada desce vários. Parado se mede pelos pés:
   `preso` acende um quadro a cada 2 s, e a soma dele dava 1,6 s para um guarda que passou
   137 s empurrando uma mureta */
function fiscal(P) {
  const F = { fora: new Set(), ar: new Map(), voo: new Map(), ancora: new Map(), parado: new Map(), vindo: 0, atirando: 0 };
  F.olhar = (t, dt) => {
    let vindo = 0, atira = 0;
    for (const e of P.G.tropa) {
      if (!e.alive) continue;
      const p = e.group.position;
      if (!M.dentro(p.x, p.z, 4)) F.fora.add(e.name);
      F.voo.set(e, Math.abs(p.y - P.groundAt(p.x, p.z, p.y + 0.3)) > 0.35 ? (F.voo.get(e) || 0) + dt : 0); F.ar.set(e.name, Math.max(F.ar.get(e.name) || 0, F.voo.get(e)));
      const a = F.ancora.get(e), c = e.passo;
      if (!a || c.fx !== c.fx || c.chegou || e.fsm === 'ATACAR' || Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z) > 0.6) F.ancora.set(e, { x: p.x, y: p.y, z: p.z, t });
      else if (t - a.t > 5) F.parado.set(e.name, `${(t - a.t).toFixed(0)} s em ${p.x.toFixed(1)};${p.y.toFixed(1)};${p.z.toFixed(1)}`);
      if (e.guarda.caca) vindo++;
      if ((e.avisoAte || e.burstLeft) && !e.contem) atira++;
    }
    F.vindo = Math.max(F.vindo, vindo); F.atirando = Math.max(F.atirando, atira);
  };
  F.limpo = () => { assert.deepEqual([...F.fora], [], 'saiu do morro'); assert.deepEqual([...F.ar].filter(a => a[1] > 0.4).map(a => a[0]), [], 'ficou no ar'); assert.deepEqual([...F.parado], [], 'com ordem de andar, não saiu do lugar por mais de 5 s'); };
  return F;
}

describe('Guarnição do morro', () => {
  it('são mais de 32, cada um pisando no posto dele: laje, beco, alto e portão', async () => {
    const P = await noMorro(M, { onde: LONGE }), v = { x: 0, y: 0, z: 0 };
    assert.ok(P.G.tropa.length >= 32, `${P.G.tropa.length} homens`);
    assert.ok(papel(P, 'laje').length >= 10 && papel(P, 'ronda').length >= 12 && papel(P, 'vigia').length === 3 && papel(P, 'portao').length === 4);
    assert.equal(P.G.tropa.filter(e => e.heavy).length, 4);
    for (const e of P.G.tropa) {
      const p = e.group.position, chao = P.groundAt(p.x, p.z, p.y + 0.3);
      assert.ok(Math.abs(p.y - chao) < 0.05, `${e.name} a ${(p.y - chao).toFixed(2)} m do piso`);
      if (e.guarda.papel === 'laje') assert.ok(p.y - M.heightAt(p.x, p.z) > 2.5, `${e.name} devia estar na laje`);
      Object.assign(v, { x: p.x, y: p.y + 0.02, z: p.z }); P.S.collide(v, 0.42, 1.7); assert.ok(Math.hypot(v.x - p.x, v.z - p.z) < 0.02, `${e.name} nasceu dentro da parede`);
    }
  });

  it('sossegado, o morro vive e não incomoda: a ronda anda aos pares, ninguém atira nem sai do lugar dele', async () => {
    const olhaFora = new Map(), L = M.morro.lugar, P = await noMorro(M, { onde: { x: 400, z: -90 } }), F = fiscal(P), de = new Map(P.G.tropa.map(e => [e, e.group.position.clone()])), andou = new Map(), junto = new Map();
    P.passo(100, (t, dt) => { F.olhar(t, dt); for (const e of P.G.tropa) if (Math.cos(e.yaw - Math.atan2(e.guarda.x - L.x, e.guarda.z - L.z)) > 0) olhaFora.set(e, (olhaFora.get(e) || 0) + dt); for (const [e, q] of de) andou.set(e, Math.max(andou.get(e) || 0, e.group.position.distanceTo(q))); for (const e of P.G.tropa) if (e.guarda.lider) junto.set(e, (junto.get(e) || 0) + (e.group.position.distanceTo(e.guarda.dupla.group.position) < 7 ? dt : 0)); });
    F.limpo(); assert.equal(P.tracos.length + P.rojoes.length, 0, 'atirou ou deu alarme à toa');
    const lideres = [...junto.keys()]; assert.ok(lideres.length >= 5, `${lideres.length} duplas`);
    for (const e of lideres) { assert.ok(andou.get(e) > 7, `${e.name} fez ronda de ${andou.get(e).toFixed(1)} m`); assert.ok(junto.get(e) > 60, `${e.name} andou sozinho: ${junto.get(e).toFixed(0)} de 100 s com o par`); }
    /* o perigo vem de fora: sentinela de costas para a estrada não vê quem para a 14 m dela */
    const fora = [...papel(P, 'vigia'), ...papel(P, 'portao').filter(e => e.guarda.avisa)].map(e => olhaFora.get(e) || 0);
    assert.ok(Math.min(...fora) > 50, `segundos de 100 virados para fora: ${fora.map(s => s.toFixed(0)).join(' ')}`);
    for (const e of papel(P, 'laje')) assert.ok(andou.get(e) < 9 && Math.abs(e.group.position.y - e.guarda.y) < 0.4, `${e.name} saiu da laje dele`);
  });

  it('o olheiro vê, aponta para o céu e solta o foguete; morto no gesto, o morro não fica sabendo', async () => {
    for (const calar of [false, true]) {
      const P = await noMorro(M, { onde: LONGE }); P.passo(1); P.por(440, 22.5);
      let quem = null, gesto = 0, cano = -1;                      // o quanto o cano desenhado aponta para cima (seno)
      P.passo(12, (t, dt) => { if (P.G.alarme.quem) { quem = P.G.alarme.quem; gesto += dt; posar(quem.corpo); cano = Math.max(cano, quem.corpo.ossos[O.arma].elements[9]); if (calar && gesto > 0.8) { for (const e of P.G.tropa) if (e.guarda.avisa) deitar(P, e); return false; } } return !P.rojoes.length; });
      assert.ok(quem && quem.guarda.avisa, 'ninguém pediu o foguete');
      if (calar) { P.passo(6); assert.equal(P.rojoes.length, 0, 'morreu com o braço para cima e o foguete subiu'); assert.ok(!P.G.alarme.ligado); continue; }
      assert.ok(gesto > 1.1 && gesto < 1.6, `${gesto.toFixed(2)} s de gesto: menos que isso o jogador não reage`); assert.ok(cano > 0.8, `cano a ${(Math.asin(cano) * 57.3).toFixed(0)}°: parece mira, não aviso`);
      const p = quem.group.position; assert.ok(Math.hypot(P.rojoes[0].x - p.x, P.rojoes[0].z - p.z) < 1, 'o foguete saiu de outro lugar'); assert.ok(P.G.alarme.ligado);
      assert.deepEqual(P.avisos.map(a => a.titulo), ['FOGUETE NO AR']);
    }
  });

  /* cada um tem de onde ser morto sem que outro ouça: os pontos são os da sonda (visada livre) */
  it('calados os quatro olheiros de fora, sobe-se o morro sem foguete; falta um, e ele sobe', async () => {
    const DE = [[M.morro.guardas.findIndex(g => g.tipo === 'portao' && g.x < 470), 375, 0], ...M.morro.guardas.map((g, i) => (g.tipo !== 'vigia' ? null : g.z < 0 ? [i, 540, -110] : g.z > 50 ? [i, 495, 165] : [i, 395, -25])).filter(Boolean)];
    for (const quantos of [4, 3]) {
      const P = await noMorro(M, { onde: LONGE, semente: 3 }), rota = (await subida(M, 'escadaria')).slice(0, 7); P.passo(1);
      for (const [i, x, z] of DE.slice(0, quantos)) { P.por(x, z); P.passo(0.4); const e = P.G.tropa[i]; assert.ok(e.guarda.avisa, `${e.name} não é olheiro`); atirar(P, e, 1e4); P.passo(4); }
      assert.equal(P.rojoes.length, 0, 'foi ouvido na hora de calar');
      assert.match(P.avisos[quantos - 1].sub, quantos === 4 ? /ninguém mais avisa/ : /falta 1/);
      P.por(...ASFALTO); let i = 0; P.passo(25, (t, dt) => { if (andar(P, rota[i], 4, dt)) i = Math.min(i + 1, rota.length - 1); });
      assert.equal(P.rojoes.length > 0, quantos === 3, `${quantos} calados: ${P.rojoes.length} foguetes`);
    }
  });

  it('subir correndo pela escadaria mata: em 6 sementes ninguém chega à sala do chefe', async () => {
    const rota = await subida(M, 'escadaria'), fim = [];
    for (let s = 1; s <= 6; s++) {
      const P = await noMorro(M, { semente: s, onde: LONGE }); P.passo(4); P.por(...ASFALTO); let i = 0;
      P.passo(45, (t, dt) => (dano(P) >= 100 ? false : !(andar(P, rota[i], 8.6, dt) && ++i >= rota.length)));
      if (i >= rota.length) fim.push(`semente ${s}: chegou com ${100 - dano(P)} de vida`);
    }
    assert.deepEqual(fim, []);
  });

  it('subir com fuzil e cobertura se vence: chega ao alto com no máximo uma morte, sem mais de dois atirando juntos nem quatro vindo', async () => {
    const rota = await subida(M, 'escadaria');
    for (let s = 1; s <= 2; s++) {
      const P = await noMorro(M, { semente: s, onde: LONGE }), F = fiscal(P); P.passo(4); P.por(...ASFALTO);
      let vida = 100, g = 0, ult = -99, mortes = 0, i = 0, exposto = 0, vitima = null, foge = false, volta = 0;
      P.passo(400, (t, dt) => {
        F.olhar(t, dt);
        while (g < P.golpes.length) { vida -= P.golpes[g++][1]; ult = t; }
        if (vida <= 0) { mortes++; vida = 100; P.por(...ASFALTO); i = 0; foge = false; return true; }
        if (t - ult > 5) vida = Math.min(100, vida + 14 * dt);                                   // game.js: 14 por segundo depois de 5 s
        const m = aVista(P);
        if (vida < 45) foge = true; else if (vida > 90) foge = false;
        if (foge) { if ((m || t - ult < 1) && andar(P, rota[volta], 5, dt)) volta = Math.max(0, volta - 1); return true; }
        if (m) { if (m !== vitima) { vitima = m; exposto = 0; } exposto += dt; if (exposto > 1.4 * (0.6 + m.group.position.distanceTo(P.player.pos) / 45) * (m.heavy ? 1.8 : 1)) { atirar(P, m, 1e4); exposto = 0; } return true; }
        if (andar(P, rota[i], 5, dt)) { volta = i; return ++i < rota.length; }
      });
      assert.ok(i >= rota.length, `semente ${s}: em 400 s só chegou ao trecho ${i} de ${rota.length}`);
      assert.ok(mortes <= 1, `semente ${s}: ${mortes} mortes`); assert.ok(dano(P) > 60, `semente ${s}: passeio, ${dano(P)} de dano`);
      assert.ok(F.atirando <= 2, `${F.atirando} atirando juntos`); assert.ok(F.vindo <= 4, `${F.vindo} vindo juntos`); F.limpo();
    }
  });

  it('carro chegando é alarme, e a bala é na lataria: buggy parado na boca pega fogo, e quem dirige não se fere', async () => {
    const P = await noMorro(M, { semente: 2 }); await carroNoMorro(P, 'buggy', 370, 22.5); P.kmh = 40;
    let x = 370, alarme = null, chegou = null;
    P.passo(90, (t, dt) => { if (x < 452) P.estacionar(x += 11 * dt, 22.5); else { P.kmh = 0; if (chegou === null) chegou = t; } if (P.rojoes.length && alarme === null) alarme = x; return !P.V.queimou; });
    assert.ok(alarme !== null && alarme < 430, `foguete com o carro em x = ${alarme}`);
    assert.ok(P.V.queimou, `${P.V.balas.length} balas na lataria e ${P.V.item.vida} de vida`);
    const s = P.V.queimou - chegou; assert.ok(s > 10 && s < 45, `${s.toFixed(0)} s do freio ao fogo`);
    assert.equal(P.golpes.length, 0, 'feriu quem dirige'); assert.ok(!P.G.tropa.some(e => e.guarda.caca), 'correu atrás de carro');
  });

  /* o traço da bala tem 2,5 cm: rente ao olho vira uma faixa de lado a lado da tela */
  it('o risco da bala para antes do olho, o que passa ao lado continua passando, e ninguém passa por dentro dele', async () => {
    const P = await noMorro(M, { semente: 3, onde: { x: 485, z: 27.6 } }), olho = P.player.pos.clone(), L = new P.THREE.Line3(), q = new P.THREE.Vector3(); olho.y += 1.62; let colado = 9;
    P.passo(25, () => { for (const e of P.G.tropa) { const p = e.group.position; if (e.alive && Math.abs(p.y - P.player.pos.y) < 1.5) colado = Math.min(colado, Math.hypot(p.x - P.player.pos.x, p.z - P.player.pos.z)); } });
    assert.ok(colado > 0.9, `um guarda chegou a ${colado.toFixed(2)} m do meio dele`); assert.ok(P.golpes.length > 5 && P.tracos.length > 20, `cenário: ${P.golpes.length} golpes em ${P.tracos.length} tiros`);
    const perto = P.tracos.map(r => L.set(r.a, r.b).closestPointToPoint(olho, true, q).distanceTo(olho)), passou = P.tracos.filter((r, i) => perto[i] < 2.4 && L.set(r.a, r.b).closestPointToPointParameter(olho, false) < 0.95);
    assert.ok(Math.min(...perto) > 1, `risco a ${Math.min(...perto).toFixed(2)} m do olho`); assert.ok(passou.length > 2, `só ${passou.length} balas passaram ao lado`);
  });

  it('quem foge é deixado em paz: ninguém passa da divisa, e cada um volta ao posto', async () => {
    const P = await noMorro(M, { semente: 4, onde: { x: 485, z: 29 } }), F = fiscal(P);
    P.passo(12, F.olhar); assert.ok(P.G.alarme.ligado); assert.ok(P.G.tropa.some(e => e.guarda.caca), 'ninguém veio');
    P.por(330, 20); const n = P.tracos.length; P.passo(110, F.olhar);
    F.limpo(); assert.ok(!P.G.alarme.ligado, 'o alarme não acaba'); assert.equal(P.tracos.length, n, 'atirou em quem já foi');
    const longe = () => P.G.tropa.filter(e => !e.guarda.volta && !e.guarda.dupla && Math.hypot(e.group.position.x - e.guarda.x, e.group.position.z - e.guarda.z) > 9).map(e => e.name);
    assert.deepEqual(longe(), [], 'não voltou ao posto');
    /* de carro ele some antes de alguém chegar em casa: quem dormiu no meio da rua acorda no posto */
    P.por(457, 26); P.passo(40, () => !longe().length); P.por(200, 20); P.passo(20); assert.ok(longe().length, 'ninguém dormiu no caminho: o caso não mede nada');
    P.por(330, 20); P.passo(1); assert.deepEqual(longe(), [], 'acordou onde tinha dormido');
  });

  /* quatro já viriam por conta própria: o pedido é de seis */
  /* os nós dos degraus ao lado da capela ficam em Z: o guarda descia dois metros, virava de lado,
     andava 4,5 m pelo mesmo degrau e virava de novo (10,4 m a pé para 8,4 em linha reta) */
  it('desce e sobe os degraus ao lado da capela na diagonal, como gente, e não em Z', async () => {
    const C = M.morro.casas.find(c => c.id === 'CAPELA'), beco = { x: C.x0 + 2.3, z: C.z0 - 4.6 }, adro = { x: C.x0 - 2.1, z: C.z0 + 2.5 }, reta = Math.hypot(beco.x - adro.x, beco.z - adro.z);
    for (const [de, ate, longe] of [[beco, adro, { x: 482, z: 31 }], [adro, beco, { x: 491.3, z: 4 }]]) {
      const P = await noMorro(M, {}), e = P.G.tropa.find(k => k.guarda.papel === 'ronda' && !k.heavy), p = e.group.position, y = P.groundAt(de.x, de.z, C.y0 + 2.2);
      for (const k of P.G.tropa) if (k !== e) { k.alive = false; k.health = 0; k.respawnT = Infinity; }
      P.por(longe.x, longe.z, P.groundAt(longe.x, longe.z, C.y0 + 3)); P.D.graca(60); p.set(de.x, y, de.z); P.G.reforco(1, P.player.pos);
      let andou = 0, chegou = false; const antes = p.clone();
      P.passo(12, () => { andou += Math.hypot(p.x - antes.x, p.z - antes.z); antes.copy(p); chegou = Math.hypot(p.x - ate.x, p.z - ate.z) < 0.8; return !chegou; });
      assert.ok(chegou, `não chegou: parou em ${p.x.toFixed(1)}; ${p.z.toFixed(1)}`); assert.ok(andou < reta * 1.15, `andou ${andou.toFixed(1)} m para ${reta.toFixed(1)} em linha reta`);
    }
  });

  /* a destruição da cidade toma a câmera e o comando por 12 s: parado na escadaria ele levava
     de 123 a 193 de dano. E só cegar os guardas não bastava: eles iam procurá-lo onde o tinham
     visto, e cinco já o cercavam quando a vista voltava */
  /* a escada do jardim da mansão é aberta dos lados: quem brigava em cima dela com outro ao lado
     era empurrado para fora e caía de 3 m */
  it('três brigando lado a lado na escada: ninguém é empurrado para fora dela', async () => {
    const lance = M.pisos.find(s => s.ramp && s.axis === 'z' && Math.abs(s.x0 - 522.2) < 0.1 && s.z1 - s.z0 > 4), meio = (lance.x0 + lance.x1) / 2, z = lance.z0 + 1.5, caiu = []; let tiros = 0;
    for (let s = 1; s <= 6; s++) {
      const P = await noMorro(M, { semente: s, onde: { x: meio, y: 52.2, z: lance.z1 + 5 } }), tres = P.G.tropa.filter(e => e.guarda.papel === 'ronda').slice(0, 3); P.passo(0.5);
      P.G.reforco(P.G.tropa.length, P.player.pos); tres.forEach((e, i) => { const x = meio + (i - 1) * 0.35; e.group.position.set(x, P.groundAt(x, z + i * 0.5, 57), z + i * 0.5); });
      const F = fiscal(P); P.passo(6, (t, dt) => { F.olhar(t, dt); for (const e of tres) if (e.burstLeft) tiros++; });
      for (const e of tres) if (F.ar.get(e.name) > 0.25) caiu.push(`semente ${s}: ${e.name}, ${F.ar.get(e.name).toFixed(2)} s no ar`);
    }
    assert.ok(tiros > 90, 'cenário: os três nem brigaram'); assert.deepEqual(caiu, []);
  });

  it('na destruição da cidade, que lhe tira o comando, ninguém atira nem fecha o cerco; depois ele tem 2 s, e a briga volta', async () => {
    for (const semente of [1, 4]) {
      const P = await noMorro(M, { semente }), p = P.player.pos, perto = () => P.E.list.filter(e => e.alive && Math.hypot(e.group.position.x - p.x, e.group.position.z - p.z) < 6).length;
      P.player.health = P.player.maxHealth = 1e6; P.por(484, 22.5);
      for (let k = 0; k < 6; k++) { P.tiro.pos.copy(p); P.tiro.t = P.t; P.passo(1); }
      const golpes = P.golpes.length, riscos = P.tracos.length, cerco = perto(); assert.ok(golpes > 3 && riscos > 10, `cenário: ${golpes} golpes em 6 s`);
      P.state.cinematic = true; P.passo(12);
      assert.deepEqual([P.golpes.length - golpes, P.tracos.length - riscos], [0, 0], 'atiraram em quem estava sem comando'); assert.ok(perto() <= cerco, `de ${cerco} a menos de 6 m dele foram a ${perto()}`);
      P.state.cinematic = false; const t0 = P.t; P.passo(8, () => P.golpes.length === golpes);
      assert.ok(P.t - t0 > 2 && P.golpes.length > golpes, `o primeiro golpe veio ${(P.t - t0).toFixed(1)} s depois de a vista voltar`);
    }
  });

  it('o chefe chama reforço, e quem ele chama chega ao andar dele', async () => {
    const chefe = { vivo: () => true }, P = await noMorro(M, { semente: 1, onde: { x: 527.4, y: 57, z: 26 }, guarnicao: { chefe } }), c = M.morro.chefe;
    P.passo(1); assert.equal(P.G.reforco(6, c), 6); const vem = P.G.tropa.filter(e => e.guarda.escolta); assert.equal(vem.length, 6);
    const perto = new Set(); P.passo(90, () => { for (const e of vem) if (Math.hypot(e.group.position.x - c.x, e.group.position.z - c.z) < 14) perto.add(e); return perto.size < 6; });
    assert.equal(perto.size, 6, `dos seis, chegaram ${perto.size} em 90 s`);
  });

  /* a luta com o chefe segura o respiro até o fim (a intensidade não cai): quem ele chamava
     andava 15 s e parava no beco, com "dois seguranças a caminho" na tela. Em cima, num
     beco, é a menos de 5 m (js/enemies.js) */
  it('quem o chefe chama vem mesmo no respiro, e no respiro só fere quem está em cima dele', async () => {
    let chegaram = 0, chamados = 0, longe = 0, deLonge = 0;
    for (let s = 1; s <= 3; s++) {
      const c = M.morro.chefe, P = await noMorro(M, { semente: s, onde: { x: c.x, y: c.y + 0.5, z: c.z }, guarnicao: { chefe: { vivo: () => true } } }), respira = () => { P.D.fase = 'ESVAI'; P.D.intensidade = 1; };
      P.passo(1, respira); P.G.reforco(4, c); const vem = P.G.tropa.filter(e => e.guarda.escolta), veio = new Set(), d = e => e.group.position.distanceTo(P.player.pos); chamados += vem.length; longe = Math.max(longe, ...vem.map(d));
      let g = 0; P.passo(45, () => { respira(); for (const e of vem) if (d(e) < 14) veio.add(e); for (; g < P.golpes.length; g++) if (Math.min(...P.G.tropa.filter(e => e.alive).map(d)) > 6) deLonge++; }); chegaram += veio.size;
    }
    assert.equal(deLonge, 0, `${deLonge} golpes no respiro sem ninguém a menos de 6 m`);
    assert.ok(longe > 25, `cenário: o mais longe estava a ${longe.toFixed(0)} m`); assert.equal(chegaram, chamados, `dos ${chamados} chamados, ${chegaram} chegaram em 45 s`);
  });

  /* do canto da laje, a um metro do patamar da escada do outro lado da mureta, o guarda entrava
     no caminho por ela: empurrava a mureta até a partida acabar, e "FALTA UM". Noutra laje, o
     nó ficava atrás da mesa, e ele entalava entre a cadeira e a mureta */
  it('chamado para a rua de qualquer beira do posto, ele acha a saída: ninguém fica empurrando mureta', async () => {
    const P = await noMorro(M, { semente: 1, onde: LONGE }), dePosto = P.G.tropa.filter(e => e.guarda.papel !== 'ronda'); P.passo(3); P.por(485, 27.6);
    const beiras = dePosto.map(e => (e.guarda.espias || []).slice()), n = beiras.flat().length; assert.ok(n > 200, `cenário: ${n} beiras medidas em ${dePosto.length} postos`);
    for (let k = 0; k < 12; k++) {
      P.G.recomecar(); P.passo(0.1); const F = fiscal(P);
      dePosto.forEach((e, i) => { const q = beiras[i][k % (beiras[i].length || 1)]; if (q) e.group.position.set(q.x, P.groundAt(q.x, q.z, q.y + 0.1), q.z); });
      P.G.reforco(P.G.tropa.length, P.player.pos); P.passo(12, F.olhar);
      assert.deepEqual([...F.parado], [], `da beira ${k}`);
    }
  });

  /* quem é de posto recua sem escolher abrigo (sai da beira e pronto): chamado para a rua
     no meio do recuo, não tinha para onde ir, e o laço do jogo caía em todo quadro */
  it('ferido no posto e chamado para a rua no mesmo instante, ele vem; e o laço não cai', async () => {
    const P = await noMorro(M, { semente: 5, onde: { x: 485, z: 27.6 } }), D = new P.THREE.Vector3(1, 0, 0), dePosto = P.G.tropa.filter(e => e.guarda.papel !== 'ronda');
    P.passo(1.5); let mediu = 0;
    for (const e of dePosto) e.damage(2, e.group.position.clone(), D, false);
    P.G.reforco(P.G.tropa.length, P.player.pos);
    P.passo(4, t => { for (const e of dePosto) if (t < e.guarda.recua && e.guarda.caca && e.fsm === 'ATACAR' && e.guarda.lugar >= 0) mediu++; });
    assert.ok(mediu > 0, 'pré-condição: nenhum ferido de posto brigou na rua ainda recuando');
  });

  /* quem limpou 38 procurava os três últimos pelo morro: no respiro eles paravam onde
     estavam, e iam para onde ele tinha estado 40 s antes */
  it('os três últimos vêm até ele, sem esperar o respiro, e vão atrás se ele muda de lugar', async () => {
    for (const semente of [1, 3, 6]) {
      const P = await noMorro(M, { semente, onde: { x: 420, z: 25 } }), olho = new P.THREE.Vector3(), alvo = new P.THREE.Vector3(), todos = [...P.G.tropa]; P.passo(1);
      const fica = todos.map((e, i) => [(i + 1) * 7919 * semente % 1009, e]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(q => q[1]);
      for (const e of todos) if (!fica.includes(e)) deitar(P, e);
      for (const [x, z] of [[485, 27.6], [500, -10], [492, 74]]) {                       // da praça a um beco do norte, e dali ao campinho
        P.por(430, 22.5); P.passo(0.5); P.por(x, z);                             // some da vista deles na estrada, e não onde vai aparecer: o que eles sabem é velho
        const t0 = P.t, veio = new Map(), R = P.G.rotas, no = q => R.perto(q.x, q.y, q.z), dist = R.campo(no(P.player.pos)).dist;
        const prazo = new Map(fica.map(e => [e, 12 + dist[no(e.group.position)] / (e.heavy ? 1.9 : 2.8)]));      // o caminho dele a passo de escada, e 12 s de folga: o robô é lento
        P.passo(Math.max(...prazo.values()), () => { olho.copy(P.player.pos).y += 1.62; for (const e of fica) { alvo.copy(e.group.position).y += 1.7 * e.group.scale.y; if (!veio.has(e) && olho.distanceTo(alvo) < 45 && P.linhaLivre(olho, alvo)) veio.set(e, P.t - t0); } return veio.size < 3; });
        for (const e of fica) assert.ok(veio.get(e) <= prazo.get(e), `semente ${semente}, em (${x}; ${z}): ${e.name} ${veio.has(e) ? `levou ${veio.get(e).toFixed(0)} s` : 'não apareceu'}; o caminho pede ${prazo.get(e).toFixed(0)}`);
      }
    }
  });

  /* no headset o painel tem um lugar só e aviso de evento espera a vez: com um por morte, o
     morro já era seu e o painel ainda dizia "FALTA UM" */
  it('quem derruba vários de uma vez lê um aviso só, com o número que falta, e nenhum depois do último', async () => {
    const P = await noMorro(M, { onde: { x: 492, z: 74 } }), T = P.G.tropa, leva = (de, ate) => { const n = P.avisos.length; for (const e of T.slice(de, ate)) deitar(P, e); P.passo(0.6); return P.avisos.slice(n).map(a => a.titulo).filter(x => x !== 'FOGUETE NO AR'); };
    P.passo(0.5); const total = T.length;
    assert.deepEqual(leva(0, total - 21), [], 'avisou antes de faltarem 20'); assert.deepEqual(leva(total - 21, total - 19), ['FALTAM 19']); assert.deepEqual(leva(total - 19, total - 17), [], 'repetiu o mesmo marco');
    assert.deepEqual(leva(total - 17, total - 2), ['FALTAM 2']); assert.match(P.avisos.at(-1).sub, /últimos vêm/); assert.deepEqual(leva(total - 2, total), ['MORRO DOMINADO']);
    assert.deepEqual([...new Set(P.avisos.map(a => a.canal))], ['morro'], 'avisos do morro em mais de um canal: no headset, um espera o outro');
  });

  /* a tela de verdade (js/avisosdetela.js) no relógio do jogo: a vitória corta "FALTA UM", e o
     que é cortado volta para completar a leitura */
  it('depois de "MORRO DOMINADO" nenhum outro aviso do morro volta à tela', async () => {
    const { criarAvisosDeTela } = await importar('avisosdetela.js'), alarmes = new Map(), lido = []; let id = 0, T = null;
    const el = () => { const c = new Set(); return { style: {}, innerHTML: '', classList: { add: x => c.add(x), remove: x => c.delete(x), has: x => c.has(x) }, replaceChildren() {} }; }, banner = el();
    const P = await noMorro(M, { onde: { x: 492, z: 74 }, guarnicao: { avisar: a => T.avisar(a) } }), tropa = P.G.tropa;
    T = criarAvisosDeTela({ banner, centro: el(), itens: el(), criar: el, agora: () => P.t * 1000, marcar: (f, ms) => { alarmes.set(++id, { f, em: P.t * 1000 + ms }); return id; }, desmarcar: i => alarmes.delete(i) });
    const olhar = () => { for (const [i, a] of [...alarmes]) if (a.em <= P.t * 1000) { alarmes.delete(i); a.f(); } const x = banner.classList.has('show') ? banner.innerHTML.split('<')[0] : ''; if (x !== lido.at(-1)) lido.push(x); };
    P.passo(0.5, olhar); for (const e of tropa.slice(1)) deitar(P, e); P.passo(8, () => { olhar(); return lido.at(-1) !== 'FALTA UM'; }); P.passo(0.8, olhar); assert.equal(lido.at(-1), 'FALTA UM');
    deitar(P, tropa[0]); P.passo(20, olhar);
    const i = lido.indexOf('MORRO DOMINADO'); assert.ok(i > 0, lido.join(' | ')); assert.deepEqual(lido.slice(i + 1), [''], `na tela: ${lido.join(' | ')}`);
  });

  it('o último cai e o morro é seu, uma vez só; com o chefe vivo, ainda não; e JOGAR DE NOVO repõe', async () => {
    let vivo = true; const placar = [], bonus = [], P = await noMorro(M, { onde: { x: 492, z: 74 }, guarnicao: { chefe: { vivo: () => vivo }, placar: s => placar.push(s), addScore: (n, abate) => bonus.push([n, !!abate]) } }), casa = P.G.tropa.map(e => e.group.position.clone());
    P.passo(0.5); assert.match(placar[0], /MORRO DO VAGALUME · FALTAM 42/);
    for (const e of P.G.tropa) deitar(P, e);
    P.passo(1); assert.equal(P.G.restam, 1); assert.ok(!P.G.dominado, 'dominado com o chefe de pé');
    vivo = false; P.passo(3);
    assert.ok(P.G.dominado); assert.equal(P.avisos.filter(a => a.titulo === 'MORRO DOMINADO').length, 1); assert.deepEqual(bonus, [[2000, false]], 'o prêmio contou como abate: 41 caídos, 42 no placar'); assert.match(placar.at(-1), /DOMINADO/);
    P.passo(130); assert.ok(P.G.tropa.every(e => !e.alive), 'voltou gente num morro dominado');
    /* o que o game.js repõe por índice, e o resto por `recomecar` */
    P.G.tropa.forEach((e, i) => { e.alive = true; e.health = e.maxHp; e.fsm = 'PATRULHA'; e.group.position.copy(casa[i]); }); P.E.recomecar(); P.G.recomecar(); vivo = true; P.t = 0;
    assert.equal(placar.at(-1), '', 'do solo à partida online, onde o morro não tem mais quadro, o contador ficava na tela'); P.por(250, 20);
    P.passo(2); assert.equal(P.G.restam, 42); assert.ok(!P.G.dominado && !P.G.alarme.ligado); assert.equal(placar.at(-1), '');
    P.por(440, 22.5); P.passo(12, () => !P.rojoes.length); assert.ok(P.rojoes.length, 'na segunda partida o olheiro não avisa');
    for (const e of P.G.tropa.slice(0, 22)) deitar(P, e); P.passo(0.6); assert.equal(P.avisos.at(-1).titulo, 'FALTAM 20', 'na segunda partida ninguém conta quantos faltam');
  });
});
