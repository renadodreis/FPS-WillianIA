/* ================================================================
   O MORRO, DITO NA TELA (solo, no celular, com o jogo de verdade).

   Dois validadores jogaram a campanha: o painel mandava "Limpe uma base militar" e a
   estrela apontava para 300 m dali durante o assalto inteiro; "SUPRIMENTO NO AR" cobria a
   luta com o chefe; a lição "troque de arma" também; e quem levava seis tiros pelas costas
   lia "o mundo continua o mesmo — escolha como seguir".

   ÂNCORAS: o texto do painel, os pixels da estrela no radar (o rumo dela contra o rumo do
   lugar, que o teste mede no mundo), o que ficou escrito na tela e o tiro de um guarda de
   verdade. As regras estão em primeiros-passos, eventos-diretor e avisos-tela, em Node.
   Porta 29071.
   ================================================================ */
'use strict';
/* global K */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { TELAS, celular } = require('./helpers/toque.js');

const PREPARA = () => {
  const { G, MP } = window.QA, P = MP.player, M = G.Morro, T = MP.THREE, el = id => document.getElementById(id);
  const casa = G.Structures.favela.montada.chefe, radar = [...el('minimapWrap').querySelectorAll('canvas')].at(-1);
  window.K = {
    G, MP, P, M, casa, el, texto: id => el(id).textContent,
    ate(s, fim = () => false, cada = () => {}) { for (let i = 0; i < s * 60; i++) { cada(); G.tick(1 / 60); if (fim(i / 60)) return i / 60; } return null; },
    por(x, y, z) { window.QA.reset(x, z); P.pos.set(x, y + 0.02, z); P.invulnUntil = 1e12; window.QA.tick(18); },   // 0,3 s: o placar do morro olha a cada 0,25 (js/guarnicao.js)
    noMorro() { K.por(485, MP.groundAt(485, 27.6, 999), 27.6); },
    longe() { K.por(0, MP.groundAt(0, 4, 999), 4); },
    matar(quem) { for (const e of quem) if (e.alive) e.damage(1e4, e.group.position.clone(), new T.Vector3(1, 0, 0), false); },
    semChefe() { const C = G.Chefe; for (let i = 0; C.e.alive && i < 60; i++) { Object.assign(C.estado, { indo: null, mudou: true, desde: -99 }); C.e.damage(200, C.e.group.position.clone(), new T.Vector3(1, 0, 0), false); window.QA.tick(6); } },
    /* a estrela, nos pixels do radar: o rumo dela, com a vista virada para -z (o norte do radar) */
    estrela() {
      MP.camera.rotation.set(0, 0, 0); window.QA.tick(8); const d = radar.getContext('2d').getImageData(0, 0, 168, 168).data; let n = 0, x = 0, y = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 255) < 6 && Math.abs(d[i + 1] - 210) < 6 && Math.abs(d[i + 2] - 60) < 8 && d[i + 3] > 250) { n++; x += (i / 4) % 168; y += (i / 4 / 168) | 0; }
      return n > 20 ? [x / n + 0.5 - 84, y / n + 0.5 - 84] : null;
    },
    /* o erro de rumo, em graus, entre a estrela e um ponto do mundo; e a que distância do meio ela está */
    erro(p) { const e = K.estrela(); if (!e) return 999; const dx = p.x - P.pos.x, dz = p.z - P.pos.z; let a = Math.atan2(e[1], e[0]) - Math.atan2(dz, dx); a = Math.atan2(Math.sin(a), Math.cos(a)); return +(Math.abs(a) * 180 / Math.PI).toFixed(1); },
  };
};

describe('O morro dito na tela', { skip: !CHROME && 'Chrome não encontrado', timeout: 280000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 29071, query: '?mobile=1', online: false, viewport: celular(TELAS['667x375']) });
    await h.play(async () => { window.__MP.renderer.setAnimationLoop(null); await window.__game.Car.ready; });
    await h.play(PREPARA);
  });
  after(async () => { if (h) await h.close(); });

  it('no morro o painel e a estrela são dele: o chefe, quem falta, o baú; fora, a missão da vez', async t => {
    const r = await h.play(() => {
      const { G, M, P, casa } = K, out = { alturas: [] }, altura = () => K.el('mission').getBoundingClientRect().height, ler = p => { out.alturas.push(altura()); return [K.texto('missionText'), p ? K.erro(p) : null]; };
      G.restartMatch(); K.longe(); out.primeira = [K.texto('missionText'), altura()]; G.Missions.idx = 1;
      K.longe(); out.fora = ler(); out.alturas = []; K.noMorro(); out.chefe = ler(casa);
      K.semChefe(); K.matar(M.tropa.slice(0, 12)); window.QA.tick(40); K.noMorro();
      const vivos = M.tropa.filter(e => e.alive), d = e => { const p = e.group.position; return Math.hypot(p.x - P.pos.x, (p.y - P.pos.y) * 2, p.z - P.pos.z); };
      vivos.sort((a, b) => d(a) - d(b)); out.caca = ler(vivos[0].group.position); out.restam = vivos.length;
      K.matar(M.tropa); window.QA.tick(40); K.noMorro(); out.bau = ler(M.bau); out.noMorro = [...out.alturas]; out.dominado = M.dominado;
      K.longe(); out.saiu = ler(); K.por(M.bau.x - 1.2, M.bau.y, M.bau.z);
      for (const c of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(c, { code: 'KeyE', key: 'e', bubbles: true })); window.QA.tick(20); out.abriu = !M.bau.cheio; out.depois = ler(); out.erros = G.errors.length;
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.match(r.fora[0], /base militar/, 'cenário: a missão da vez é a da base');
    assert.equal(r.chefe[0], 'Derrube o chefe na mansão'); assert.ok(r.chefe[1] < 6, `a estrela erra a mansão por ${r.chefe[1]}°`);
    assert.equal(r.caca[0], `Cace os ${r.restam} do morro`); assert.ok(r.caca[1] < 15, `a estrela erra o guarda mais perto por ${r.caca[1]}°`);
    assert.ok(r.dominado); assert.equal(r.bau[0], 'Abra o baú da mansão'); assert.ok(r.bau[1] < 6, `a estrela erra o baú por ${r.bau[1]}°`);
    assert.match(r.saiu[0], /base militar/, 'saiu do morro e a missão da vez não voltou');
    assert.ok(r.abriu, 'cenário: o baú não abriu'); assert.match(r.depois[0], /base militar/, 'baú aberto, e a tela ainda manda abrir');
    assert.match(r.primeira[0], /^Elimine/); assert.deepEqual(r.noMorro, [r.primeira[1], r.primeira[1], r.primeira[1]], 'no morro o painel da missão ocupa mais de uma linha'); assert.equal(r.erros, 0);
  });

  it('do alarme até 20 s depois de tomado: nenhum evento novo, nenhum aviso de longe, nenhuma lição na tela', async t => {
    const r = await h.play(async () => {
      const { G, M, P } = K, Ev = G.Eventos, out = {}, vistos = new Set(), cartao = () => { const e = K.el('passos'); return !!e && e.classList.contains('on'); };
      const diz = () => { const e = G.Tela.estado(); for (const x of [e.banner, e.centro, ...e.fila]) if (/SUPRIMENTO|CAIXA NO CHÃO|COMBOIO|INVADID/.test(x || '')) vistos.add(x.replace(/<.*/, '')); };
      G.restartMatch(); G.Passos.rever(); K.longe(); let q = 0; for (; !cartao() && q < 300; q++) { window.QA.tick(2); await new Promise(f => setTimeout(f, 50)); } out.antes = cartao();      // o cartão espera o aviso anterior por tempo de relógio
      /* o avião passa, e ele entra no morro: o que cai longe não fala mais */
      q = 0; while (!Ev.atual && q++ < 4000) Ev.comecar('suprimento') || window.QA.tick(4); out.evento = !!Ev.atual; G.Tela.limpar();
      K.noMorro(); Ev.diretor.relogio = 200; let licao = 0, alarme = 0; const tinha = Ev.historia.length;
      K.ate(60, () => false, () => { diz(); if (M.alarme.ligado) { alarme++; if (cartao()) licao++; } }); out.alarme = +(alarme / 60).toFixed(1); out.licao = +(licao / 60).toFixed(1); out.vistos = [...vistos];
      Ev.atual = null; Ev.diretor.ativo = null; Ev.diretor.proximo = 0; K.ate(30); out.novos = Ev.historia.length - tinha;
      K.semChefe(); K.matar(M.tropa); window.QA.tick(40); K.longe(); G.Enemies.list.forEach(e => { if (!e.plan) { e.fsm = 'PATRULHA'; e.losT = -99; } }); out.dominado = M.dominado; const t0 = Ev.historia.length, falta = Ev.diretor.proximo - Ev.diretor.relogio;
      out.espera = +falta.toFixed(1); out.t0 = t0; out.erros = G.errors.length; P.invulnUntil = 0;
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.antes && r.evento, `cenário: cartão ${r.antes}, evento ${r.evento}`); assert.ok(r.alarme > 20, `cenário: só ${r.alarme} s de alarme`);
    assert.equal(r.licao, 0, `${r.licao} s de lição na tela com o alarme ligado`); assert.deepEqual(r.vistos, [], 'evento de longe falou no meio do assalto');
    assert.equal(r.novos, 0, 'evento novo no meio do assalto'); assert.ok(r.dominado && r.espera > 15 && r.espera <= 20, `tomado o morro, o próximo evento pode vir em ${r.espera} s`);
    assert.equal(r.erros, 0);
  });

  it('quem morre lê quem o acertou, de onde, e quantos faltavam; e a tela não promete o que não faz', async t => {
    const r = await h.play(async () => {
      const { G, MP, M, P } = K, out = {}; G.restartMatch(); K.noMorro();
      /* um guarda só, 15 m atrás dele, e o tiro é o de verdade (js/enemies.js) */
      const y = P.pos.y, e = M.tropa.filter(e => e.alive).sort((a, b) => a.group.position.distanceTo(P.pos) - b.group.position.distanceTo(P.pos))[0];
      const golpe = (dx, dy, dz) => { P.dead = false; P.health = 1; P.armor = 0; P.invulnUntil = 0; MP.camera.rotation.set(0, 0, 0); e.group.position.set(P.pos.x + dx, y + dy, P.pos.z + dz); MP.playerDamage(9, { x: P.pos.x + dx, y: y + dy + 1.4, z: P.pos.z + dz }, { type: 'enemy' }); return P.dead; };
      const ler = async () => { for (let i = 0; i < 60 && !K.el('deathScreen').classList.contains('show'); i++) await new Promise(f => setTimeout(f, 50)); return K.el('deathSub').innerText.split('\n'); };
      out.quem = e.name.replace(/-\d+$/, ''); out.placar = +/FALTAM (\d+)/.exec(K.texto('morroInfo'))[1];
      out.morreu = golpe(0, 0, 15); window.QA.tick(40); out.painel = K.texto('missionText'); out.costas = await ler();                        // a vista está para -z: +z são as costas
      const q = K.el('deathSub').getBoundingClientRect(), b = K.el('btnRetry').getBoundingClientRect(), v = K.el('btnDeathMenu').getBoundingClientRect(); out.cabe = [q.left >= 0, q.right <= innerWidth, q.bottom <= b.top, v.bottom <= innerHeight];
      G.restartMatch(); K.noMorro(); golpe(20, 0, 0); out.direita = (await ler())[0]; G.restartMatch(); K.noMorro(); golpe(0, 9, -20); out.alto = (await ler())[0];
      G.restartMatch(); K.longe(); const a = G.arsenal, bazuca = a[3].locked; a[3].locked = false; K.matar(M.tropa.slice(0, 3)); window.QA.tick(4); out.tinha = [+K.texto('scoreVal'), G.inventory.nades = 5]; P.health = 1; P.invulnUntil = 0; MP.playerDamage(9, null, { type: 'lava' }); out.lava = await ler();
      /* e o que a última linha promete é o que o botão faz */
      K.el('btnRetry').click(); out.volta = { pos: Math.hypot(P.pos.x, P.pos.z - 4), pontos: K.texto('scoreVal'), bazuca: !a[3].locked, granadas: G.inventory.nades }; a[3].locked = bazuca; out.erros = G.errors.length;
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.morreu); assert.equal(r.painel, 'Derrube o chefe na mansão', 'morreu, e o painel atrás da tela já manda para outro lugar'); assert.deepEqual(r.costas, [`${r.quem} te acertou pelas costas, a 15 m`, `Faltavam ${r.placar} no morro`, 'JOGAR DE NOVO recomeça no acampamento · só as armas ficam']);
    assert.match(r.direita, /te acertou pela direita, a 20 m$/); assert.match(r.alto, /te acertou do alto, a 20 m$/);
    assert.deepEqual(r.cabe, [true, true, true, true], 'a frase sai da tela ou encosta no botão');
    assert.deepEqual(r.lava, ['A lava te queimou', 'JOGAR DE NOVO recomeça no acampamento · só as armas ficam'], 'fora do morro não se conta quem falta nele');
    assert.ok(r.tinha[0] > 0, 'cenário: nenhum ponto para perder'); assert.ok(r.volta.pos < 3 && r.volta.pontos === '0' && r.volta.bazuca && r.volta.granadas < 5, JSON.stringify(r.volta)); assert.equal(r.erros, 0);
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
