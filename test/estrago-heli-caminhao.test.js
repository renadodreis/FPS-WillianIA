/* ================================================================
   O ESTRAGO NO HELICÓPTERO E NOS CAMINHÕES DOS EVENTOS (js/estrago.js).
   Os carros já mostravam na lataria a vida perdida; o helicóptero e os caminhões do comboio, da fuga e do bloqueio
   (js/eventosdesenho.js: UMA InstancedMesh para todos) levavam tiro até explodir com cara de novos.
     - o helicóptero: aparece, mais com mais estrago, o vidro trinca, e nada compila;
     - os caminhões: cada um mostra o SEU (a malha é uma só), e de noite o farol e a lanterna quebrados apagam o ponto de
       longe daquele caminhão;
     - a vida cheia, JOGAR DE NOVO e VOLTAR AO MENU devolvem a lataria;
     - no celular (844 × 390) igual; no headset o helicóptero vai para o lote do cenário (js/lotecena.js), e o estrago no
       lote é o das peças soltas.
   ÂNCORA: o pixel da tela com e sem a vida perdida, e as malhas desenhadas (escondidas uma a uma para achar onde ficam na
   foto). Quem refaz o estrago é o QUADRO DO JOGO (o tick com passo zero; no headset o quadro de verdade): o teste só põe a
   vida e fotografa. Os caminhões são os do evento de verdade (`Eventos.comecar('comboio')`, com os itens de vida que o
   js/eventosdesenho.js cria), postos numa reta da pista.
   Porta do sistema (port: 0).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer.js');

/* na página: `window.__EH(LX, LY, fov, quadro)` devolve as ferramentas. `alvo` é quem tem `position` e `quaternion` (o grupo do
   helicóptero, o caminhão da cena dos eventos); `de` e `olha`, pontos no espaço dele */
const ferramentas = () => {
  window.__EH = async (LX = 360, LY = 200, fov = 40, quadro = async () => window.QA.tick(1, 0)) => {
    const G = window.__game, MP = window.__MP, T = MP.THREE, W = MP.renderer, s = MP.scene;
    const rt = new T.WebGLRenderTarget(LX, LY), cam = new T.PerspectiveCamera(fov, LX / LY, 0.03, 400), buf = new Uint8Array(LX * LY * 4);
    const ponto = (alvo, l) => new T.Vector3(...l).applyQuaternion(alvo.quaternion).add(alvo.position);
    const mirar = (alvo, de, olha) => { cam.position.copy(ponto(alvo, de)); cam.lookAt(ponto(alvo, olha || [0, 1, 0])); cam.updateMatrixWorld(true); };
    const foto = async (alvo, de, olha) => {
      await quadro(); mirar(alvo, de, olha);
      const xr = W.xr.enabled, antes = W.getRenderTarget();
      W.xr.enabled = false; W.setRenderTarget(rt); W.clear(); W.render(s, cam); W.readRenderTargetPixels(rt, 0, 0, LX, LY, buf); W.setRenderTarget(antes); W.xr.enabled = xr;
      return buf.slice();
    };
    const mascara = (a, b) => { const r = new Uint8Array(LX * LY); for (let k = 0; k < LX * LY; k++) r[k] = Math.abs(a[4 * k] - b[4 * k]) + Math.abs(a[4 * k + 1] - b[4 * k + 1]) + Math.abs(a[4 * k + 2] - b[4 * k + 2]) > 24 ? 1 : 0; return r; };
    const conta = m => m.reduce((n, x) => n + x, 0), e = (a, b) => a.map((x, k) => x & b[k]), sem = (a, b) => a.map((x, k) => x & (1 - b[k]));
    const dif = (a, b) => conta(mascara(a, b));
    /* o olho do jogo 3 m atrás da câmera (é dele que o jogo escolhe quem desenha estragado), e a foto parada: a grama em volta
       de um lugar novo se refaz aos poucos, e há quem trabalhe de tantos em tantos quadros (o preparo dos veículos, a cada 12) */
    const assentar = async (alvo, de, olha, parada = 14) => {
      let a = await foto(alvo, de, olha), iguais = 0;
      for (let k = 0; k < 150; k++) { const b = await foto(alvo, de, olha); iguais = !dif(a, b) && !G.Grass.pendentes ? iguais + 1 : 0; if (iguais >= parada) return k; a = b; }
      return -1;
    };
    const olhar = async (alvo, de, olha, parada) => {
      mirar(alvo, de, olha); const P = MP.player, d = new T.Vector3(); cam.getWorldDirection(d); d.y = 0; d.normalize();
      const x = cam.position.x - d.x * 3, z = cam.position.z - d.z * 3; P.pos.set(x, MP.groundAt(x, z, cam.position.y + 2), z); P.vel.set(0, 0, 0);
      return assentar(alvo, de, olha, parada);
    };
    /* quantos programas têm os materiais do veículo `alvo`. Só os dele: na página inteira entram a fila do aquecimento, que drena
       no jogo, e a primeira sombra ou pessoa que a câmera do teste vê */
    const programas = alvo => {
      const ms = new Set(); (alvo === G.Heli.group ? [alvo] : G.EventosVista.malhas).forEach(r => r.traverse(o => { if (o.material) [].concat(o.material).forEach(m => ms.add(m)); }));
      let n = 0; for (const m of ms) { const p = W.properties.get(m).programs; if (p) n += p.size; } return n;
    };
    const heli = () => G.Veiculos.itens.find(i => i.tipo === 'heli');
    /* as malhas de `raiz` que `sel` escolhe, escondidas enquanto `f` roda */
    const semAs = async (raiz, sel, f) => { const ms = []; raiz.traverse(o => { if (o.isMesh && o.visible && sel(o)) { ms.push(o); o.visible = false; } }); try { return await f(); } finally { ms.forEach(o => { o.visible = true; }); } };
    /* o COMBOIO de verdade, com os caminhões numa reta da pista, em fila, parados, um a cada 9 m */
    const comboio = async () => {
      const C = G.Eventos.cena, E = G.Estrada;
      let ev = G.Eventos.atual && G.Eventos.atual.tipo === 'comboio' ? G.Eventos.atual : null;
      if (!ev) {
        if (G.Eventos.atual) G.Eventos.recomecar();
        G.Eventos.diretor.passo = () => null;
        for (let k = 0; k < 40 && !ev; k++) { const q = E.pontoEm(300 + k * 37); window.QA.reset(q.x, q.z); window.QA.tick(1, 0); ev = G.Eventos.comecar('comboio'); }
      }
      if (!ev) return null;
      const s0 = 300, Y = new T.Vector3(0, 1, 0);
      C.carros.forEach((c, i) => {
        const p = E.pontoEm(s0 + i * 9), x = p.x - p.tz * 1.9, z = p.z + p.tx * 1.9;
        c.on = true; c.giro = 0; c.aberta = 0; c.alerta = false;
        c.position.set(x, G.heightAt(x, z) + 0.554, z); c.quaternion.setFromAxisAngle(Y, Math.atan2(-p.tz, p.tx));
      });
      return { ev, C, itens: C.carros.map(c => c.item) };
    };
    return { programas, foto, mascara, conta, e, sem, dif, olhar, assentar, heli, semAs, comboio, quadro, W };
  };
};

/* o helicóptero no heliponto: de onde se vê o lado e o vidro (a frente dele é +X) */
const DE_HELI = [4.2, 2.0, 5.0], OLHA_HELI = [-0.5, 1.2, 0];

describe('Estrago no helicóptero e nos caminhões dos eventos', { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 0, online: false });
    await h.page.waitForFunction('window.__game && window.__game.EventosVista && window.__game.EventosVista.pronto', { timeout: 120000 });
    await h.play(async () => {
      const { G, MP } = window.QA; await G.Car.ready; MP.renderer.setAnimationLoop(null); MP.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null;
      G.Env.weather = 'limpo'; G.Env.tod = 0.45; if (G.Transito) G.Transito.ligado = false; if (G.Passos) G.Passos.calar(1e9);
    });
    await h.play(ferramentas);
  });
  after(async () => { if (h) await h.close(); });

  it('o helicóptero: aparece, mais com mais estrago, o vidro trinca, e nada compila', async t => {
    const r = await h.play(async (de, olha) => {
      const G = window.__game, { programas, foto, mascara, conta, e, olhar, heli, semAs } = await window.__EH(), g = G.Heli.group, it = heli();
      it.vida = it.vidaMax; const parou = await olhar(g, de, olha);
      const a = await foto(g, de, olha), p0 = programas(g);
      it.vida = it.vidaMax * 0.6; const b = await foto(g, de, olha);
      it.vida = it.vidaMax * 0.1; const c = await foto(g, de, olha);
      const compilou = programas(g) - p0;
      it.vida = it.vidaMax; await foto(g, de, olha);
      /* onde fica o vidro na foto: o helicóptero com e sem ele */
      const V = mascara(a, await semAs(g, o => o.material.transparent, () => foto(g, de, olha))), mudou = mascara(a, c);
      return { parou, pouco: conta(mascara(a, b)), muito: conta(mudou), compilou, vidro: conta(V), trincou: conta(e(V, mudou)) };
    }, DE_HELI, OLHA_HELI);
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.parou >= 0, 'cenário: a foto não parou');
    /* a régua dos carros (test/estrago.test.js): 40 % já se vê, e 90 % muito mais */
    assert.ok(r.pouco > 40, `${r.pouco} pixels com 40 % de estrago`);
    assert.ok(r.muito > r.pouco * 3, `mais estrago, mais marca: ${r.pouco} e ${r.muito} pixels`);
    assert.equal(r.compilou, 0, 'compilou programa no meio do jogo');
    /* a trinca é linha, e o vidro segue vidro entre elas: tratado como lataria (fuligem, lasca de tinta), ele muda quase inteiro */
    assert.ok(r.vidro > 200 && r.trincou > r.vidro * 0.15, `o vidro: ${r.trincou} de ${r.vidro} pixels trincaram`);
    assert.ok(r.trincou < r.vidro * 0.5, `o vidro estragou como lataria: ${r.trincou} de ${r.vidro} pixels`);
  });

  it('os caminhões do evento: cada um mostra o seu, e nada compila', async t => {
    const r = await h.play(async () => {
      const { programas, foto, mascara, conta, e, olhar, comboio } = await window.__EH(), cb = await comboio();
      if (!cb) return { erro: 'o comboio não começou' };
      const { C, itens } = cb, de = [3.2, 1.7, -6.2], olha = [0, 1, 0];
      if (itens.some(i => !i)) return { erro: 'caminhão sem item de vida' };
      /* de perto de cada um, com os três na pista: onde ele fica na foto (todos, e sem ele), e o que muda ali quando cada um
         dos três estraga */
      const o = [], tamanhos = [], paradas = []; let p0 = 0;
      for (let k = 0; k < 3; k++) {
        const alvo = C.carros[k];
        itens.forEach(i => { i.vida = i.vidaMax; }); paradas.push(await olhar(alvo, de, olha));
        const a = await foto(alvo, de, olha); if (!k) p0 = programas(alvo); alvo.on = false; const M = mascara(a, await foto(alvo, de, olha)); alvo.on = true; await foto(alvo, de, olha);
        tamanhos.push(conta(M)); o.push([]);
        for (let j = 0; j < 3; j++) { itens[j].vida = itens[j].vidaMax * 0.1; o[k].push(conta(e(M, mascara(a, await foto(alvo, de, olha))))); itens[j].vida = itens[j].vidaMax; }
      }
      const parou = Math.min(...paradas), alvo = C.carros[1];
      await foto(alvo, de, olha);
      return { parou, tamanhos, o, tinha: p0, compilou: programas(alvo) - p0 };
    });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.erro, undefined, r.erro);
    assert.ok(r.parou >= 0, 'cenário: a foto não parou');
    r.tamanhos.forEach((n, i) => assert.ok(n > 400, `cenário: o caminhão ${i} tem ${n} pixels na foto`));
    /* r.o[k][j]: na foto do k, o que mudou nele com o j estragado */
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) {
      if (k === j) assert.ok(r.o[k][j] > 300, `o caminhão ${k} estragado: ${r.o[k][j]} pixels nele`);
      else assert.equal(r.o[k][j], 0, `o caminhão ${j} estragado marcou o ${k}: ${r.o[k][j]} pixels`);
    }
    assert.ok(r.tinha > 0, 'cenário: nenhum programa nos materiais do caminhão');
    assert.equal(r.compilou, 0, 'compilou programa no meio do jogo');
  });

  /* medido com o estrago lido antes de o caminhão andar: 0,27 m de atraso a 16 m/s e 60 quadros por segundo, 0,80 m a 20: o capô saía
     limpo, cortado por uma reta. A âncora é a matriz da instância que a tela desenha */
  it('andando, a marca acompanha a lataria desenhada, com qualquer tempo de quadro', async t => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, { comboio } = await window.__EH(), cb = await comboio();
      if (!cb) return { erro: 'o comboio não começou' };
      const { ev, C, itens } = cb, c = C.carros[0], malha = G.EventosVista.malhas[2], m = new MP.THREE.Matrix4(), a = new MP.THREE.Vector3(), o = [];
      itens.forEach((i, k) => { i.vida = i.vidaMax * (k ? 1 : 0.1); });
      for (const dt of [1 / 60, 1 / 30, 1 / 20]) {
        let anda = 0;
        for (let k = 0; k < 6; k++) {
          MP.player.pos.set(c.position.x + 12, c.position.y, c.position.z); ev.v = 16; ev.resta = 1e4;
          const antes = c.position.clone(); window.QA.tick(1, dt); anda = c.position.distanceTo(antes);
        }
        const vaga = MP.renderer.properties.get(malha.material).uniforms.uEstC.value.find(v => v.w > 0);
        let longe = Infinity;
        for (let k = 0; vaga && k < malha.count; k++) { malha.getMatrixAt(k, m); longe = Math.min(longe, a.setFromMatrixPosition(m).distanceTo(vaga)); }
        o.push({ anda: +anda.toFixed(3), longe: +longe.toFixed(3) });
      }
      itens.forEach(i => { i.vida = i.vidaMax; }); G.Eventos.recomecar();
      return { o };
    });
    t.diagnostic(JSON.stringify(r)); assert.equal(r.erro, undefined, r.erro);
    for (const q of r.o) { assert.ok(q.anda > 0.1, `cenário: o caminhão não andou (${q.anda} m)`); assert.ok(q.longe < 0.01, `a marca ficou a ${q.longe} m da lataria`); }
  });

  it('de noite, o caminhão acabado apaga o farol e a lanterna dele, e só os dele', async t => {
    const r = await h.play(async () => {
      const G = window.__game, { quadro, comboio } = await window.__EH(), cb = await comboio();
      if (!cb) return { erro: 'o comboio não começou' };
      const L = G.EventosVista.lanternas, n = () => (L.visible ? L.geometry.drawRange.count : 0), { C, itens } = cb;
      G.Env.tod = 0; window.QA.tick(2, 0);
      const P = window.__MP.player, p = C.carros[1].position; P.pos.set(p.x + 12, window.__MP.groundAt(p.x + 12, p.z, p.y + 2), p.z);
      itens.forEach(i => { i.vida = i.vidaMax; }); await quadro(); await quadro(); const inteiros = n();
      itens[1].vida = itens[1].vidaMax * 0.05; await quadro(); await quadro(); const um = n(), quebradas = C.carros[1].luzQuebrada;
      itens[1].vida = itens[1].vidaMax; await quadro(); await quadro(); const volta = n();
      const noite = window.__MP.scene.userData.noite;
      G.Env.tod = 0.45; window.QA.tick(2, 0);
      return { noite, inteiros, um, quebradas, volta };
    });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.erro, undefined, r.erro); assert.ok(r.noite > 0.5, 'cenário: não é noite');
    assert.equal(r.inteiros, 12, `cenário: ${r.inteiros} pontos acesos nos três caminhões inteiros (4 cada)`);
    assert.equal(r.quebradas, 15, 'com 5 % de vida nem tudo quebrou');
    assert.equal(r.um, 8, `o acabado apaga os 4 dele, e só os dele: ${r.um} acesos`);
    assert.equal(r.volta, 12, 'com a vida de volta, a luz volta');
  });

  it('a vida cheia e JOGAR DE NOVO devolvem a lataria inteira', async t => {
    const r = await h.play(async (de, olha) => {
      const G = window.__game, { foto, dif, olhar, heli, comboio } = await window.__EH(), o = {};
      const g = G.Heli.group, it = heli();
      const volta = async (nome, alvo, item, d, ol, faz) => {
        item.vida = item.vidaMax; await olhar(alvo, d, ol); const limpa = await foto(alvo, d, ol);
        item.vida = item.vidaMax * 0.1; const suja = dif(limpa, await foto(alvo, d, ol));
        faz(); o[nome] = [suja, dif(limpa, await foto(alvo, d, ol))];
      };
      await volta('heli, vida cheia', g, it, de, olha, () => G.Veiculos.aplicarVida(it.id, it.vidaMax));
      await volta('heli, JOGAR DE NOVO', g, it, de, olha, () => G.Veiculos.restaurar());
      const cb = await comboio();
      if (cb) await volta('caminhão, vida cheia', cb.C.carros[1], cb.itens[1], [0.5, 1.9, -9.5], [0, 1, 0], () => G.Veiculos.aplicarVida(cb.itens[1].id, cb.itens[1].vidaMax));
      else o.erro = 'o comboio não começou';
      return o;
    }, DE_HELI, OLHA_HELI);
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.erro, undefined, r.erro);
    for (const [k, v] of Object.entries(r)) { assert.ok(v[0] > 500, `${k}: cenário, ${v[0]} pixels`); assert.equal(v[1], 0, `${k}: sobrou estrago`); }
  });

  /* VOLTAR AO MENU: o menu desenha o mundo sem a partida andar (o tick não chega no estrago). A referência é a foto do menu
     depois de uma volta ao jogo com o helicóptero inteiro: o mesmo reinício, a mesma hora do menu */
  it('VOLTAR AO MENU com o helicóptero estragado: o menu mostra ele inteiro', async t => {
    const r = await h.play(async (de, olha) => {
      const G = window.__game, { foto, dif, olhar, assentar, heli } = await window.__EH(), g = G.Heli.group, it = heli();
      if (G.Eventos.atual) G.Eventos.recomecar();
      const menu = async () => { document.getElementById('btnDeathMenu').click(); G.Env.weather = 'limpo'; await assentar(g, de, olha); return foto(g, de, olha); };
      const jogo = async () => { G.forceStart(); G.Env.weather = 'limpo'; G.Env.tod = 0.45; G.Eventos.diretor.passo = () => null; await olhar(g, de, olha); return foto(g, de, olha); };
      await menu(); const limpo = await jogo();
      it.vida = it.vidaMax * 0.1; const emJogo = dif(limpo, await foto(g, de, olha)), antes = [G.Heli.estrago, G.state.started];
      const depois = await menu(), noMenu = [G.state.started, it.vida / it.vidaMax];
      await jogo(); const referencia = await menu();
      await jogo(); window.QA.tick(2);
      return { antes, emJogo, noMenu, px: dif(referencia, depois) };
    }, DE_HELI, OLHA_HELI);
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.antes[0] > 0.8 && r.antes[1] && r.emJogo > 500, `cenário: o helicóptero não estragou na tela do jogo (${r.antes}, ${r.emJogo} pixels)`);
    assert.deepEqual(r.noMenu, [false, 1], 'cenário: não voltou ao menu com a vida devolvida');
    assert.equal(r.px, 0, `${r.px} pixels de estrago no menu`);
  });

  it('nenhum erro de página', async () => { assert.deepEqual(await h.play(() => window.__game.errors.slice(0, 3)), []); assert.deepEqual(h.pageErrors, []); });
});

/* no celular: a mesma foto, na resolução e no modo do celular */
describe('No celular (844 × 390)', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 0, online: false, viewport: { width: 844, height: 390 }, query: '?mobile=1' });
    await h.page.waitForFunction('window.__game && window.__game.EventosVista && window.__game.EventosVista.pronto', { timeout: 120000 });
    await h.play(async () => {
      const { G, MP } = window.QA; await G.Car.ready; MP.renderer.setAnimationLoop(null); MP.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null;
      G.Env.weather = 'limpo'; G.Env.tod = 0.45; if (G.Transito) G.Transito.ligado = false; if (G.Passos) G.Passos.calar(1e9);
    });
    await h.play(ferramentas);
  });
  after(async () => { if (h) await h.close(); });
  it('o helicóptero e o caminhão do evento mostram o estrago, e nada compila', async t => {
    const r = await h.play(async (de, olha) => {
      const G = window.__game, { programas, foto, dif, olhar, heli, comboio } = await window.__EH(422, 195, 55), o = { mobile: document.documentElement.classList.contains('mobile') };
      const par = async (nome, alvo, item, d, ol) => {
        item.vida = item.vidaMax; await olhar(alvo, d, ol); const a = await foto(alvo, d, ol), p0 = programas(alvo);
        item.vida = item.vidaMax * 0.1; o[nome] = [dif(a, await foto(alvo, d, ol)), programas(alvo) - p0]; item.vida = item.vidaMax; await foto(alvo, d, ol);
      };
      await par('heli', G.Heli.group, heli(), de, olha);
      const cb = await comboio();
      if (cb) await par('caminhão', cb.C.carros[1], cb.itens[1], [0.5, 1.9, -9.5], [0, 1, 0]); else o.erro = 'o comboio não começou';
      return o;
    }, DE_HELI, OLHA_HELI);
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.erro, undefined, r.erro); assert.ok(r.mobile, 'cenário: a página não está no modo do celular');
    for (const k of ['heli', 'caminhão']) { assert.ok(r[k][0] > 300, `${k}: ${r[k][0]} pixels`); assert.equal(r[k][1], 0, `${k}: compilou`); }
    assert.deepEqual(await h.play(() => window.__game.errors.slice(0, 3)), []);
  });
});

/* NO HEADSET as peças do helicóptero entram no lote do cenário (js/lotecena.js): um material por família, que dá o estrago a
   toda peça. A âncora é o mesmo helicóptero com o lote desligado (`debugLote(false)`, as peças soltas, o caminho do monitor).
   O tempo do jogo anda devagar para o vento não entrar na conta */
describe('No headset, com o helicóptero no lote', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h;
  before(async () => { h = await bootEmVR(bootGame, { port: 0 }); });
  after(async () => { if (h) await h.close(); });
  it('o estrago aparece igual ao das peças soltas, e nada compila', async t => {
    await h.play(ferramentas);
    const r = await h.play(async (de, olha) => {
      const G = window.__game, MP = window.__MP, Lote = G.LoteCena; await G.Car.ready; MP.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null; G.Env.weather = 'limpo'; G.Env.tod = 0.45; MP.setTimeScale(0.001);
      const quadro = async () => { const t = G.state.gameTime; for (let k = 0; k < 100 && G.state.gameTime === t; k++) await new Promise(f => setTimeout(f, 20)); };
      const { foto, mascara, conta, sem, assentar, heli, W } = await window.__EH(360, 200, 40, quadro), g = G.Heli.group, it = heli(), p = g.position;
      const x = p.x + 4, z = p.z + 5; MP.player.pos.set(x, MP.groundAt(x, z, p.y + 1), z);
      const noLote = () => { let n = 0; g.traverse(q => { if (q.isMesh && q.visible && q.layers.mask !== 1) n++; }); return n; };
      let opacas = 0; g.traverse(q => { if (q.isMesh && q.visible && !q.material.transparent) opacas++; });
      for (let t0 = performance.now(); !noLote() && performance.now() - t0 < 15000;) await new Promise(f => setTimeout(f, 200));
      const parou = await assentar(g, de, olha, 1);
      const par = async () => { it.vida = it.vidaMax; await foto(g, de, olha); const a = await foto(g, de, olha), n = W.info.programs.length; it.vida = it.vidaMax * 0.1; const b = await foto(g, de, olha); it.vida = it.vidaMax; await quadro(); return [mascara(a, b), W.info.programs.length - n]; };
      const lotes = noLote(), [L, compilou] = await par();
      Lote.debugLote(false); const parouSoltas = await assentar(g, de, olha, 1), soltas = noLote(), [S] = await par(); Lote.debugLote(true);
      MP.setTimeScale(1);
      return { parou, parouSoltas, opacas, lotes, soltas, compilou, lote: conta(L), pecas: conta(S), faltam: conta(sem(S, L)), erros: G.errors.slice(0, 3) };
    }, DE_HELI, OLHA_HELI);
    t.diagnostic(JSON.stringify(r));
    /* toda peça opaca no lote, como antes do estrago (o material com chave própria saía dele: 13 desenhos a mais no headset) */
    assert.equal(r.lotes, r.opacas, `${r.lotes} das ${r.opacas} peças opacas do helicóptero no lote`);
    assert.equal(r.soltas, 0, `cenário: ${r.soltas} peças no lote com ele desligado`);
    assert.ok(r.parou >= 0 && r.parouSoltas >= 0, `cenário: a foto não parou (${r.parou}, ${r.parouSoltas})`);
    assert.ok(r.lote > 300, `${r.lote} pixels no lote`); assert.equal(r.compilou, 0, 'compilou');
    assert.ok(r.faltam <= r.pecas * 0.1, `${r.faltam} dos ${r.pecas} pixels que estragam nas peças soltas não estragam no lote`);
    assert.deepEqual(r.erros, []); assert.deepEqual(h.pageErrors || [], []);
  });
});
