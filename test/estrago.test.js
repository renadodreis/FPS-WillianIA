/* ================================================================
   O CARRO MOSTRA O ESTRAGO (js/estrago.js).
     - a conta: o estrago é a vida que o carro perdeu; cada farol e lanterna quebra num ponto sorteado pelo carro, e
       depois de quebrar não volta enquanto a vida não volta;
     - na tela: aparece naquele carro, cresce com o estrago, não passa para o vizinho, e nada compila;
     - de noite a luz quebrada apaga: o disco, a lanterna de longe, o facho no chão e o clarão de quem dirige; com um
       farol só quebrado, o facho e o clarão saem do lado do que ficou aceso;
     - de dentro, o painel e o assoalho ficam como estão: só a casca e o vidro estragam;
     - batida não mexe na vida (o servidor é quem desconta), e por isso não marca a lataria;
     - oficina, bomba, guincho, JOGAR DE NOVO e VOLTAR AO MENU devolvem a vida, e a lataria volta inteira;
     - online, o tiro de OUTRO jogador chega pelo servidor (vehicleHp) e aparece na tela de quem não atirou;
     - no headset, com os carros no lote, aparece igual ao das peças soltas nos três modelos, o vidro inclusive;
     - a primeira entrada no carro de noite não liga programa para o disco do farol: ele sai do menu.
   ÂNCORA: o pixel da tela, com e sem estrago, a vida que o servidor manda e a física de verdade na batida. Quem refaz o
   estrago e acende o farol é o QUADRO DO JOGO (o tick, com o laço parado; no headset o quadro de verdade): o teste só põe
   a vida, põe o jogador onde ele olharia, e fotografa. Sem a chamada do estrago no tick, tudo aqui fica vermelho.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer.js');
const { importar } = require('./helpers/piso-node.js');

const sleep = ms => new Promise(f => setTimeout(f, ms));

describe('A conta do estrago', () => {
  let E; before(async () => { E = await importar('estrago.js'); });
  it('é a vida perdida; inteiro não tem, e o que não está inteiro está todo estragado', () => {
    assert.equal(E.estragoDe(780, 780), 0); assert.equal(E.estragoDe(780 * 0.995, 780), 0, 'arranhão de 0,5 % não aparece');
    assert.ok(Math.abs(E.estragoDe(390, 780) - 0.5) < 1e-9); assert.equal(E.estragoDe(0, 780, 'queimando'), 1); assert.equal(E.estragoDe(780, 780, 'destruido'), 1);
    let a = 0; for (let v = 780; v >= 0; v -= 13) { const d = E.estragoDe(v, 780); assert.ok(d >= a); a = d; }
  });
  it('a luz quebra de uma vez, num ponto do carro, e só quebra mais com mais estrago', () => {
    for (let id = 0; id < 40; id++) {
      let m = 0;
      for (let d = 0; d <= 1.0001; d += 0.01) { const q = E.luzesQuebradas(id, d); assert.equal(q & m, m, `carro ${id}: a luz voltou em ${d}`); m = q; }
      assert.equal(E.luzesQuebradas(id, ESTRAGO_LEVE), 0, `carro ${id}: quebrou com ${ESTRAGO_LEVE}`);
      assert.equal(m, 15, `carro ${id}: sobrou luz acesa no carro acabado`); assert.equal(E.luzesQuebradas(id, 0.6), E.luzesQuebradas(id, 0.6));
    }
    const um = [0, 1, 2, 3].map(j => E.sorteio(3, j)); assert.ok(new Set(um.map(x => x.toFixed(3))).size > 2, 'as quatro quebram juntas');
    assert.equal(E.acesa(0b0001, -1), false); assert.equal(E.acesa(0b0001, 1), true); assert.equal(E.acesa(0b1000, 1, true), false); assert.equal(E.acesa(0b1000, 1), true);
  });
});
const ESTRAGO_LEVE = 0.3;   // abaixo de ESTRAGO.LUZ_DE (0,32): nenhuma luz quebra
const FRETE_BATE = 3;       // js/frete.js FRETE.BATE: a batida que já quebra ovo (m/s)

/* `quadro`: um quadro do JOGO. Com o laço parado é o tick com passo zero (o vento da grama, as nuvens, a fumaça e a física
   não andam entre duas fotos, e o jogo faz o resto do quadro); no headset, o quadro de verdade. `m(i, quem, nivel, de)`: quantos pixels mudam entre o carro
   `i` inteiro e com a vida de `quem` em `nivel`, com a câmera parada em `de` (local do carro). Devolve [pixels, programas
   compilados, brilho em volta de cada lente inteiro, e estragado, luzes quebradas] */
const mede = () => {
  window.__estrago = async (LX = 360, LY = 200, fov = 40, quadro = async () => window.QA.tick(1, 0)) => {
    const G = window.__game, MP = window.__MP, T = MP.THREE, W = MP.renderer, s = MP.scene; await G.Car.ready;
    const { LENTE } = await import('/js/facho.js');
    const rt = new T.WebGLRenderTarget(LX, LY), cam = new T.PerspectiveCamera(fov, LX / LY, 0.03, 400), buf = new Uint8Array(LX * LY * 4);
    const item = v => G.Veiculos.itens.find(q => q.ref === v);
    const mirar = (v, de, olha) => {
      cam.position.copy(v.group.localToWorld(new T.Vector3(...de)));
      cam.lookAt(olha ? v.group.localToWorld(new T.Vector3(...olha)) : v.group.position); cam.updateMatrixWorld(true);
    };
    const foto = async (v, de, olha) => {
      await quadro(); mirar(v, de, olha);
      const xr = W.xr.enabled, alvo = W.getRenderTarget();
      W.xr.enabled = false; W.setRenderTarget(rt); W.clear(); W.render(s, cam); W.readRenderTargetPixels(rt, 0, 0, LX, LY, buf); W.setRenderTarget(alvo); W.xr.enabled = xr; return buf.slice();
    };
    const brilho = (v, px) => LENTE[v.cfg.name].flatMap(([z, y, , x], j) => [-1, 1].map(l => {
      const q = v.group.localToWorld(new T.Vector3(x + (j ? -0.02 : 0.02), y, l * z)).project(cam), cx = Math.round((q.x + 1) / 2 * LX), cy = Math.round((q.y + 1) / 2 * LY);
      let m = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const k = ((cy + dy) * LX + cx + dx) * 4; if (k >= 0 && k < px.length) m = Math.max(m, px[k] + px[k + 1] + px[k + 2]); } return m;
    }));
    const mascara = (a, b, linhas = LY) => { const r = new Uint8Array(LX * LY); for (let k = 0; k < LX * linhas; k++) r[k] = Math.abs(a[4 * k] - b[4 * k]) + Math.abs(a[4 * k + 1] - b[4 * k + 1]) + Math.abs(a[4 * k + 2] - b[4 * k + 2]) > 24 ? 1 : 0; return r; };
    const dif = (a, b, linhas = LY) => mascara(a, b, linhas).reduce((n, x) => n + x, 0);
    /* o olho do jogo (de onde ele escolhe os carros estragados que desenha e de que lado acende o disco) fica 3 m atrás da câmera.
       Com o jogador num lugar novo, a grama em volta dele se refaz aos poucos, uns pedaços por quadro (js/grass.js): espera a fila
       dela esvaziar e a foto parar. Duas fotos iguais só não bastam: o pedaço refeito atrás da câmera não muda a foto, e o
       seguinte, à frente, muda (entre o carro inteiro e o estragado, 760 pixels de grama no horizonte). E há quem trabalhe de
       tantos em tantos quadros (o preparo dos veículos, a cada 12): a foto tem de ficar igual por mais que isso. No headset o
       tempo anda (devagar) e 14 fotos seguidas iguais não vêm: lá basta a fila da grama vazia e duas iguais */
    const PARADA = 14;
    const assentar = async (v, de, olha, parada = PARADA) => {
      let a = await foto(v, de, olha), iguais = 0;
      for (let k = 0; k < 150; k++) { const b = await foto(v, de, olha); iguais = !dif(a, b) && !G.Grass.pendentes ? iguais + 1 : 0; if (iguais >= parada) return k; a = b; }
      return -1;
    };
    const olhar = async (v, de, olha) => {
      mirar(v, de, olha); const P = MP.player, d = new T.Vector3(); cam.getWorldDirection(d); d.y = 0; d.normalize();
      const x = cam.position.x - d.x * 3, z = cam.position.z - d.z * 3; P.pos.set(x, MP.groundAt(x, z, cam.position.y + 2), z); P.vel.set(0, 0, 0);
      return assentar(v, de, olha);
    };
    const m = async (i, quem, nivel, de = [4.2, 1.2, 4.4], olha = null, linhas = LY, fica = false) => {
      const v = G.Car.vehicles[i], d = item(G.Car.vehicles[quem]); d.vida = d.vidaMax; if (!fica) await olhar(v, de, olha);
      await foto(v, de, olha); const a = await foto(v, de, olha), la = brilho(v, a), antes = W.info.programs.length;
      d.vida = d.vidaMax * nivel; const b = await foto(v, de, olha), lb = brilho(v, b); const r = [dif(a, b, linhas), W.info.programs.length - antes, la, lb, G.Car.vehicles[quem].luzQuebrada];
      d.vida = d.vidaMax; await quadro(); return r;
    };
    /* alguém ao volante do carro (o trânsito, js/transito.js): é quando o carro dos outros acende de noite (js/xr/xrveiculo.js) */
    const motorista = (v, sim = true) => { const i = G.Car.vehicles.indexOf(v); if (sim) G.Transito.ocupados.add(i); else G.Transito.ocupados.delete(i); };
    /* ao volante do carro `v`, e de volta a pé. A saída leva quadros, e a câmera de perseguição volta para o olho em 2 s de jogo:
       com o passo zero ela ficava no meio do caminho, e o olho do jogo longe do jogador */
    const entrar = v => { const P = MP.player; P.pos.copy(v.group.position); P.pos.x += 2; P.pos.y = MP.groundAt(P.pos.x, P.pos.z, P.pos.y + 1); window.QA.tick(5); G.tryToggleCar();
      for (let k = 0; k < 400 && v.embarque !== null; k++) window.QA.tick(1); return G.state.driving && G.Car.atual === v; };
    const sair = () => { if (G.state.driving) G.tryToggleCar(); for (let k = 0; k < 400 && G.state.driving; k++) window.QA.tick(1); window.QA.tick(120);
      return !G.state.driving && MP.camera.position.distanceTo(MP.player.pos) < 3; };
    return { m, foto, dif, mascara, item, olhar, assentar, brilho, quadro, motorista, entrar, sair };
  };
};
/* o carro levado de uma vez para outro lugar: o corpo da física, com a `previous*` e a `interpolated*` (senão ele volta) */
const pousar = () => {
  window.__pousar = (v, p, q) => {
    const b = v.chassisBody;
    for (const k of ['position', 'previousPosition', 'interpolatedPosition']) b[k].set(p.x, p.y, p.z);
    for (const k of ['quaternion', 'previousQuaternion', 'interpolatedQuaternion']) if (b[k]) b[k].set(q.x, q.y, q.z, q.w);
    b.velocity.setZero(); b.angularVelocity.setZero(); window.__game.Car.wake(v);
  };
};

describe('No jogo', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 21884, online: false });
    await h.play(async () => {
      const { G, MP } = window.QA; await G.Car.ready; MP.renderer.setAnimationLoop(null); MP.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null; G.Env.weather = 'limpo'; G.Env.tod = 0.45;
      for (let k = 0; k < 4000 && !G.VistaVeiculo.preparado; k++) window.QA.tick(1, 0);   // cabine, motorista e discos de cada carro, aos poucos
    });
    await h.play(mede); await h.play(pousar);
  });
  after(async () => { if (h) await h.close(); });

  it('aparece naquele carro, nos três modelos, mais com mais estrago, não no vizinho, e nada compila', async t => {
    const r = await h.play(async () => { const { m } = await window.__estrago(), o = {}; for (const i of [6, 7, 9]) o[i] = [await m(i, i, 0.6), await m(i, i, 0.1), await m(i, i === 6 ? 9 : 6, 0.1)].map(x => x.slice(0, 2)); return o; });
    t.diagnostic(JSON.stringify(r));
    for (const [i, [pouco, muito, outro]] of Object.entries(r)) {
      assert.ok(pouco[0] > 40 && muito[0] > pouco[0] * 3, `carro ${i}: ${pouco[0]} e ${muito[0]} pixels`);
      assert.equal(outro[0], 0, `carro ${i}: estragou com a vida do vizinho`); assert.equal(pouco[1] + muito[1] + outro[1], 0, `carro ${i}: compilou`);
    }
  });

  it('a 30 m, de dia, o carro acabado se distingue do inteiro', async t => {
    const r = await h.play(async () => { const { m } = await window.__estrago(320, 180, 10), o = {}; for (const i of [6, 7, 9]) o[i] = (await m(i, i, 0.1, [20, 8, -20]))[0]; return o; });
    t.diagnostic(JSON.stringify(r));
    for (const [i, n] of Object.entries(r)) assert.ok(n > 400, `carro ${i}: ${n} pixels a 30 m`);
  });

  /* com gente ao volante o vidro vira fumê (js/cabines.js), um material à parte, que não trincava: 1 e 0 pixel */
  it('com motorista, o vidro fumê do esportivo e do caminhão se vê de fora, e trinca', async t => {
    const r = await h.play(async () => {
      const { foto, mascara, item, olhar, motorista } = await window.__estrago(), G = window.__game, o = {}, n = x => x.reduce((a, y) => a + y, 0), de = [4.5, 1.6, 4.8];
      for (const i of [6, 7]) {
        const v = G.Car.vehicles[i], d = item(v), fume = []; motorista(v); d.vida = d.vidaMax; await olhar(v, de);
        v.group.traverse(q => { if (q.name === 'vidroFume') fume.push(q); });
        await foto(v, de); const a = await foto(v, de); fume.forEach(q => { q.visible = false; }); const sem = await foto(v, de); fume.forEach(q => { q.visible = true; });
        d.vida = d.vidaMax * 0.1; await foto(v, de); const b = await foto(v, de); d.vida = d.vidaMax; motorista(v, false); await foto(v, de);
        const vidro = mascara(a, sem), mudou = mascara(a, b); o[i] = [n(vidro), n(vidro.map((x, k) => x & mudou[k]))];
      }
      return o;
    });
    t.diagnostic(JSON.stringify(r));
    for (const [i, [vidro, trincou]] of Object.entries(r)) { assert.ok(vidro > 200, `carro ${i}: ${vidro} pixels de vidro com motorista`); assert.ok(trincou > vidro * 0.15, `carro ${i}: ${trincou} de ${vidro} pixels do vidro trincaram`); }
  });

  /* o olho do motorista (js/cabines.js), olhando o painel e o assoalho: abaixo da linha do vidro nada muda */
  it('de dentro, o painel e o assoalho ficam como estão', async t => {
    const r = await h.play(async () => {
      const { m, olhar } = await window.__estrago(360, 240, 80), { OLHO } = await import('/js/cabines.js'), G = window.__game, o = {};
      for (const i of [6, 7, 9]) {
        /* o vidro trinca de propósito: fora da foto. O do buggy e o do caminhão são malhas próprias; o do RX-7, cor de vértice da
           carroceria, não aparece abaixo da linha da janela */
        const v = G.Car.vehicles[i], e = OLHO[v.cfg.name], olha = [e[0] + 1, e[1] - 1.6, e[2] * 0.6], vidros = [];
        await olhar(v, [6, 1.5, 0]);   // o jogador do lado de fora, na frente do carro
        v.group.traverse(q => { if (q.isMesh && q.visible && [].concat(q.material).some(x => x.userData.vidro)) { vidros.push(q); q.visible = false; } });
        o[i] = [(await m(i, i, 0.05, e, olha, 96, true))[0], vidros.length];    // as 96 linhas de baixo da foto (o readPixels começa por baixo)
        vidros.forEach(q => { q.visible = true; });
      }
      return o;
    });
    t.diagnostic(JSON.stringify(r));
    for (const [i, [n]] of Object.entries(r)) assert.ok(n < 60, `carro ${i}: ${n} pixels do painel mudaram`);
    assert.ok(r[7][1] > 0 && r[9][1] > 0, 'cenário: o vidro do buggy e do caminhão não tem a marca');
  });

  /* a luz emprestada para o farol de quem dirige (game.js: o clarão da arma, uma PointLight na cena) */
  const clarao = () => { window.__clarao = () => window.__MP.scene.children.find(o => o.isPointLight && o.color.getHex() === 0xffc274); };

  /* a foto das lentes é fechada (720 × 400, 20°): o brilho em volta de cada uma é dela, e não da lente vizinha, que as lâmpadas da
     parada iluminam (js/luzassada.js) */
  it('de noite a luz quebrada apaga: o disco, a lanterna de longe, o facho e o clarão de quem dirige', async t => {
    await h.play(clarao);
    const r = await h.play(async () => {
      const G = window.__game, F = await import('/js/facho.js'); G.Env.tod = 0; window.QA.tick(2);
      const { m, item, olhar, quadro, motorista, entrar, sair } = await window.__estrago(720, 400, 20), o = { nightK: G.Env.nightK };
      for (const i of [6, 7, 9]) {
        const v = G.Car.vehicles[i], FR = [5.5, 0.9, 0.4], TR = [-5.5, 0.9, -0.4]; motorista(v);
        const frente = await m(i, i, 0.05, FR), tras = await m(i, i, 0.05, TR);
        /* o facho no chão e os pontos de longe, inteiro e acabado, com o jogador 8 m à frente */
        const it = item(v); await olhar(v, [5, 1.5, 0]);
        const passo = async nv => { it.vida = it.vidaMax * nv; await quadro(); return [Math.max(...F.UNIFORMS_DO_FACHO.uFacho.value.map(q => Math.hypot(q.z, q.w))), G.Car.lanternas.geometry.drawRange.count, v.luzQuebrada]; };
        o[i] = { frente, tras, facho: [await passo(1), await passo(0.05)] };
        it.vida = it.vidaMax; motorista(v, false); await quadro();
      }
      /* o clarão de quem dirige: a luz do tiro emprestada, com a intensidade do farol que sobrou */
      const v = G.Car.vehicles[9], driving = entrar(v), it = item(v), L = [], luz = window.__clarao();   // o farol acende com o motorista sentado
      for (const nv of [1, 0.05]) { it.vida = it.vidaMax * nv; await quadro(); await quadro(); L.push(+luz.intensity.toFixed(2)); }
      it.vida = it.vidaMax; const saiu = sair(); G.Env.tod = 0.45; window.QA.tick(2);
      o.dirige = { driving, L, saiu }; return o;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.nightK > 0.5, 'cenário: não é noite');
    for (const i of [6, 7, 9]) {
      const { frente, tras, facho } = r[i];
      assert.equal(frente[4], 15, `carro ${i}: com 5 % de vida nem tudo quebrou`);
      frente[2].slice(0, 2).forEach((a, k) => assert.ok(a > 300 && frente[3][k] < a * 0.45, `carro ${i}: farol ${k} ${a} → ${frente[3][k]}`));
      tras[2].slice(2).forEach((a, k) => assert.ok(a > 200 && tras[3][k + 2] < a * 0.5, `carro ${i}: lanterna ${k} ${a} → ${tras[3][k + 2]}`));
      assert.ok(facho[0][0] > 1 && facho[1][0] === 0, `carro ${i}: facho ${facho[0][0]} → ${facho[1][0]}`);
      assert.ok(facho[0][1] >= 4 && facho[1][1] === 0, `carro ${i}: pontos de longe ${facho[0][1]} → ${facho[1][1]}`);
      assert.equal(frente[1] + tras[1], 0, `carro ${i}: compilou`);
    }
    assert.ok(r.dirige.driving && r.dirige.saiu, 'cenário: não entrou no carro, ou não saiu'); assert.ok(r.dirige.L[0] > 5 && r.dirige.L[1] === 0, `clarão de quem dirige ${r.dirige.L}`);
  });

  /* O LADO. Com um farol só quebrado, o facho no chão e o clarão de quem dirige saem do farol que ficou aceso. A âncora é a
     TELA: qual dos dois discos brilha na foto de frente. O facho e o clarão se leem no espaço do carro (+Z é a direita) */
  it('de noite, com um farol só quebrado, o facho e o clarão saem do lado do que ficou aceso', async t => {
    await h.play(clarao);
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, F = await import('/js/facho.js'), E = await import('/js/estrago.js'); G.Env.tod = 0; window.QA.tick(2);
      const { foto, brilho, item, olhar, quadro, motorista, entrar, sair } = await window.__estrago(720, 400, 20), o = { nightK: G.Env.nightK };
      /* o facho é desenhado no chão: o lado se mede pela direita do carro deitada no plano */
      const ladoNoCarro = (v, x, z) => { const d = new T.Vector3(0, 0, 1).applyQuaternion(v.group.quaternion); d.y = 0; d.normalize(); return (x - v.group.position.x) * d.x + (z - v.group.position.z) * d.z; };
      for (const i of [6, 7, 9]) {
        const v = G.Car.vehicles[i], it = item(v), de = [5.5, 0.9, 0];
        /* a faixa de estrago em que só um dos faróis quebrou (a conta pura do carro), e o meio dela */
        const um = []; for (let k = 0; k <= 400; k++) { const q = E.luzesQuebradas(it.id, k / 400) & 3; if (q === 1 || q === 2) um.push(k / 400); }
        if (!um.length) { o[i] = { erro: 'nenhum estrago quebra um farol só' }; continue; }
        const d = um[Math.floor(um.length / 2)];
        motorista(v); it.vida = it.vidaMax * (1 - d); await olhar(v, de); const px = await foto(v, de), [esq, dir] = brilho(v, px), q = v.luzQuebrada;
        /* o facho desse carro: o mais perto da frente dele */
        const p = v.group.position, u = F.UNIFORMS_DO_FACHO.uFacho.value.filter(f => Math.hypot(f.z, f.w) > 0).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.z) - Math.hypot(b.x - p.x, b.y - p.z))[0];
        const facho = u ? +ladoNoCarro(v, u.x, u.y).toFixed(3) : null;
        motorista(v, false); await quadro();
        /* o clarão, de quem está ao volante dele */
        const dirige = entrar(v); await quadro(); await quadro(); const luz = window.__clarao();
        o[i] = { d, q, esq, dir, facho, dirige, clarao: +v.group.worldToLocal(luz.position.clone()).z.toFixed(3), intensidade: +luz.intensity.toFixed(2), lente: F.LENTE[v.cfg.name][0][0] };
        o[i].saiu = sair(); it.vida = it.vidaMax; await quadro();
      }
      G.Env.tod = 0.45; window.QA.tick(2); return o;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.nightK > 0.5, 'cenário: não é noite');
    const lados = new Set();
    for (const i of [6, 7, 9]) {
      const c = r[i]; assert.equal(c.erro, undefined, `carro ${i}: ${c.erro}`);
      assert.ok((c.q & 3) === 1 || (c.q & 3) === 2, `cenário, carro ${i}: luzes quebradas ${c.q}`);
      const aceso = c.dir > c.esq ? 1 : -1; lados.add(aceso);
      assert.ok(Math.max(c.esq, c.dir) > 300 && Math.min(c.esq, c.dir) < 0.45 * Math.max(c.esq, c.dir), `carro ${i}: na tela os dois faróis brilham parecido (${c.esq}, ${c.dir})`);
      assert.ok(c.facho !== null && Math.sign(c.facho) === aceso && Math.abs(Math.abs(c.facho) - c.lente) < 0.05, `carro ${i}: o facho sai de ${c.facho} m, e o farol aceso na tela é o do lado ${aceso}`);
      assert.ok(c.dirige && c.saiu, `cenário, carro ${i}: não entrou ou não saiu`);
      assert.ok(c.intensidade > 0 && Math.sign(c.clarao) === aceso && Math.abs(Math.abs(c.clarao) - c.lente) < 0.05, `carro ${i}: o clarão sai de ${c.clarao} m, e o farol aceso na tela é o do lado ${aceso}`);
    }
    t.diagnostic('lados acesos: ' + [...lados].join());
  });

  /* quatro carros acesos e três fachos (FACHO.VIVOS): o de faróis quebrados não toma a vaga do facho de outro */
  it('de noite, o carro sem farol não toma o facho de quem tem', async t => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, F = await import('/js/facho.js'), carros = [1, 2, 3, 8].map(i => G.Car.vehicles[i]); G.Env.tod = 0; window.QA.tick(2);
      const { quadro, motorista } = await window.__estrago(), it = G.Veiculos.itens.find(q => q.ref === carros[0]), P = MP.player;
      P.pos.copy(carros[0].group.position); P.pos.x += 3; P.pos.y = MP.groundAt(P.pos.x, P.pos.z, P.pos.y + 2); P.vel.set(0, 0, 0); await quadro();
      const conta = async () => { await quadro(); await quadro(); return F.UNIFORMS_DO_FACHO.uFacho.value.filter(q => Math.hypot(q.z, q.w) > 0.05).length; };
      carros.forEach(v => motorista(v)); const inteiros = await conta(); it.vida = it.vidaMax * 0.05; const sem = await conta(), q = carros[0].luzQuebrada;
      it.vida = it.vidaMax; carros.forEach(v => motorista(v, false)); G.Env.tod = 0.45; window.QA.tick(2); await conta();
      return { inteiros, sem, q, longe: carros.map(v => Math.round(v.group.position.distanceTo(P.pos))) };
    });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.inteiros, 3, 'cenário: não são três fachos'); assert.equal(r.q & 3, 3, 'cenário: os faróis não quebraram'); assert.equal(r.sem, 3, `${r.sem} fachos com o carro de perto sem farol`);
  });

  it('estacionado colado ao estragado, o inteiro continua inteiro; e dois estragados, cada um com o seu', async t => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, { m, foto, dif, item, olhar } = await window.__estrago(), a = G.Car.vehicles[6], b = G.Car.vehicles[9], de = b.group.position.clone(), q = b.group.quaternion.clone();
      const alto = de.y - MP.groundAt(de.x, de.z, de.y), ali = a.group.localToWorld(new MP.THREE.Vector3(0, 0, 1.95)); ali.y = MP.groundAt(ali.x, ali.z, ali.y + 2) + alto;
      window.__pousar(b, ali, a.group.quaternion); window.QA.tick(90);   // assenta na física
      const onde = +b.group.position.distanceTo(a.group.localToWorld(new MP.THREE.Vector3(0, 0, 1.95))).toFixed(2);
      /* o 6 some da foto pelas malhas: com o grupo escondido ele nem entra nas vagas do estrago, e o caso não mediria nada */
      const malhas = []; a.group.traverse(o => { if (o.isMesh && o.visible) { malhas.push(o); o.visible = false; } });
      const colado = (await m(9, 6, 0.05))[0] + (await m(9, 6, 0.05, [1, 3, -3.5]))[0];   // de fora e de cima do lado do 6
      item(a).vida = item(a).vidaMax * 0.05; await olhar(b, [4.2, 1.2, 4.4]); const vagaDo6 = G.Estrago.desenhados.includes(item(a).id); item(a).vida = item(a).vidaMax;
      malhas.forEach(o => { o.visible = true; }); window.__pousar(b, de, q); window.QA.tick(90);
      /* os dois ao mesmo tempo (duas vagas): os esportivos 1 e 2 estão a 21 m; a foto do 2 é a mesma com e sem o 1 estragado */
      const c = G.Car.vehicles[1], e = G.Car.vehicles[2], ia = item(c), ib = item(e), olho = [4.2, 1.2, 4.4]; await olhar(e, olho); ib.vida = ib.vidaMax * 0.5; await foto(e, olho); const so = await foto(e, olho);
      ia.vida = ia.vidaMax * 0.05; const juntos = await foto(e, olho), vagas = G.Estrago.desenhados.length;
      ia.vida = ia.vidaMax; ib.vida = ib.vidaMax; await foto(e, olho); return { onde, colado, vagaDo6, juntos: dif(so, juntos), vagas };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.onde < 0.5, `cenário: o 9 não ficou colado ao 6 (${r.onde} m)`);
    assert.ok(r.vagaDo6, 'cenário: o 6 não entrou nas vagas'); assert.equal(r.colado, 0, 'estragou o vizinho colado'); assert.equal(r.vagas, 2, 'cenário: não são dois estragados'); assert.equal(r.juntos, 0, 'o estrago de um foi para o outro');
  });

  it('batida não desconta vida, e a lataria não marca', async t => {
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, v = G.Car.vehicles[6], b = v.chassisBody, alvo = G.Car.vehicles[9], P = MP.player;
      const it = G.Veiculos.itens.find(q => q.ref === v), outro = G.Veiculos.itens.find(q => q.ref === alvo);
      P.pos.copy(v.group.position); P.pos.x += 2; P.pos.y = MP.groundAt(P.pos.x, P.pos.z, P.pos.y + 1); window.QA.tick(5); G.tryToggleCar(); window.QA.tick(40);
      if (!G.state.driving || G.Car.atual !== v) return { erro: 'não entrou' };
      const o = [];
      for (const ms of [10, 20, 35]) {
        const a = alvo.group.position, x = a.x - 14, z = a.z; b.position.set(x, G.heightAt(x, z) + 0.9, z); b.quaternion.setFromAxisAngle({ x: 0, y: 1, z: 0 }, 0);
        b.velocity.set(ms, 0, 0); b.angularVelocity.setZero(); b.wakeUp(); b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position);
        let bateu = 0; G.keys.KeyW = true; for (let i = 0; i < 120; i++) { window.QA.tick(1); bateu = Math.max(bateu, v.eventos.batida || 0); } G.keys.KeyW = false;
        o.push({ ms, bateu: +bateu.toFixed(1), vida: it.vida / it.vidaMax, outro: outro.vida / outro.vidaMax, estrago: v.estrago + alvo.estrago });
      }
      /* de volta a pé, e com a câmera de volta no olho: ela volta do carro em 2 s de JOGO, e os casos seguintes andam o quadro
         com o passo zero. Com ela parada no meio do caminho, o olho do jogo ficava a 440 m do jogador, e longe assim o estrago
         nem se desenha */
      G.tryToggleCar(); for (let k = 0; k < 400 && G.state.driving; k++) window.QA.tick(1);
      G.Veiculos.restaurar(); window.QA.tick(120);
      return { o, aPe: !G.state.driving && MP.camera.position.distanceTo(P.pos) < 3 };
    });
    t.diagnostic(JSON.stringify(r)); assert.equal(r.erro, undefined); assert.ok(r.aPe, 'cenário: não saiu do carro, ou a câmera não voltou');
    assert.ok(r.o.every(c => c.bateu > 3 * FRETE_BATE), `cenário: batida fraca ${JSON.stringify(r.o.map(c => c.bateu))}`);
    for (const c of r.o) { assert.equal(c.vida, 1); assert.equal(c.outro, 1); assert.equal(c.estrago, 0); }
  });

  it('oficina e bomba (a vida cheia), guincho e JOGAR DE NOVO devolvem a lataria inteira', async t => {
    const r = await h.play(async () => {
      const G = window.__game, { foto, dif, item, olhar } = await window.__estrago(), v = G.Car.vehicles[9], it = item(v), de = [4.2, 1.2, 4.4];
      const o = {};
      /* guincho e JOGAR DE NOVO levam o carro para a vaga: a foto do carro inteiro é a da pose em que ele volta */
      const volta = async (nome, faz) => {
        faz(); await olhar(v, de); await foto(v, de); const limpa = await foto(v, de);
        it.vida = it.vidaMax * 0.1; await foto(v, de); const sujo = dif(limpa, await foto(v, de));
        faz(); o[nome] = [sujo, dif(limpa, await foto(v, de)), v.estrago, v.luzQuebrada];
      };
      await volta('vida cheia', () => G.Veiculos.aplicarVida(it.id, it.vidaMax));
      await volta('guincho', () => G.Veiculos.devolver(it));
      await volta('jogar de novo', () => G.Veiculos.restaurar());
      return o;
    });
    t.diagnostic(JSON.stringify(r));
    for (const [k, [sujo, depois, d, q]] of Object.entries(r)) { assert.ok(sujo > 500, `${k}: cenário, ${sujo} pixels`); assert.equal(depois, 0, `${k}: sobrou estrago`); assert.equal(d + q, 0, k); }
  });

  /* VOLTAR AO MENU: o menu desenha o mundo sem a partida andar (o tick não chega no estrago). Em jogo o carro tem de estar
     estragado NA TELA (o jogador ao lado dele: longe, o estrago nem se desenha, e o menu sairia limpo de qualquer jeito). A
     referência é a mesma foto do menu depois de uma volta ao jogo com o carro inteiro: o mesmo reinício, a mesma hora do menu */
  it('VOLTAR AO MENU com o carro estragado: o menu mostra o carro inteiro', async t => {
    const r = await h.play(async () => {
      const G = window.__game, { foto, dif, item, olhar, assentar } = await window.__estrago(), v = G.Car.vehicles[9], it = item(v), de = [4.2, 1.2, 4.4];
      /* o reinício põe o jogador no começo, e a grama em volta dele se refaz: a foto do menu espera ela assentar */
      const menu = async () => { document.getElementById('btnDeathMenu').click(); G.Env.weather = 'limpo'; await assentar(v, de); return foto(v, de); };
      const jogo = async () => { G.forceStart(); G.Env.weather = 'limpo'; G.Env.tod = 0.45; await olhar(v, de); return foto(v, de); };
      await menu(); const limpo = await jogo();   // o carro na pose do reinício
      it.vida = it.vidaMax * 0.1; await foto(v, de); const emJogo = dif(limpo, await foto(v, de)), antes = [v.estrago, G.state.started];
      const depois = await menu(), noMenu = [G.state.started, it.vida / it.vidaMax];
      await jogo(); await foto(v, de);
      const referencia = await menu();
      await jogo(); window.QA.tick(2);
      return { antes, emJogo, noMenu, px: dif(referencia, depois) };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.antes[0] > 0.8 && r.antes[1] && r.emJogo > 500, `cenário: o carro não estragou na tela do jogo (${r.antes}, ${r.emJogo} pixels)`);
    assert.deepEqual(r.noMenu, [false, 1], 'cenário: não voltou ao menu com a vida devolvida');
    assert.equal(r.px, 0, `${r.px} pixels de estrago no menu`);
  });

  it('nenhum erro de página', async () => { assert.deepEqual(await h.play(() => window.__game.errors.slice(0, 3)), []); assert.deepEqual(h.pageErrors, []); });
});

/* A PRIMEIRA ENTRADA NO CARRO, DE NOITE. O disco do farol (js/car.js, `prepararLentes`) leva o material das lâmpadas e do
   estrago, e esse programa só os discos usam. Os discos nascem com o modelo do carro, que no 4G chega de 2 a 7 s depois: quem sai
   do menu antes dele não tinha disco nenhum no aquecimento, e o programa ligava no quadro da primeira entrada de noite. Aqui os
   modelos só chegam com a partida começada. A página desenha como a do jogador (a bancada desliga o desenho, e com ele o que a
   placa liga), e nada é fotografado antes: quem aquece é o menu. ÂNCORA: o programa que o three dá ao disco na entrada */
describe('A primeira entrada no carro, de noite, com o modelo chegando depois do menu', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  let h, soltar;
  before(async () => {
    const porteira = new Promise(f => { soltar = f; });
    h = await bootGame({ port: 21888, online: false, autoStart: false, delayRequests: [{ fragment: '/assets/models/Ve', ms: 150000, ate: porteira }] });
  });
  after(async () => { if (soltar) soltar(); if (h) await h.close(); });
  it('o disco do farol já tem programa do menu', async t => {
    const menu = await h.play(async () => {
      const G = window.__game, MP = window.__MP, espera = ms => new Promise(f => setTimeout(f, ms));
      delete MP.composer.render;
      let desde = 0; for (const t0 = performance.now(); performance.now() - t0 < 90000;) {
        await espera(200);
        if (!G.prewarm.pronto(['pos0'])) desde = 0; else if (!desde) desde = performance.now(); else if (performance.now() - desde > 1000) break;
      }
      const o = { pronto: G.prewarm.pronto(['pos0']), semModelo: G.Car.vehicles.every(v => !v.bodyRoot) };
      G.forceStart(); MP.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null; G.Env.weather = 'limpo'; G.Env.tod = 0; await espera(500);
      return o;
    });
    soltar();
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, W = MP.renderer, espera = ms => new Promise(f => setTimeout(f, ms)), v = G.Car.vehicles[6], P = MP.player;
      await G.Car.ready;
      for (const t0 = performance.now(); !v.lentes && performance.now() - t0 < 30000;) await espera(100);   // o jogo prepara os discos aos poucos
      await espera(1000);
      const antes = new Set(W.info.programs), noite = G.Env.nightK, comDisco = !!v.lentes;
      P.pos.copy(v.group.position); P.pos.x += 2; P.pos.y = MP.groundAt(P.pos.x, P.pos.z, P.pos.y + 1); await espera(300); G.tryToggleCar();
      for (const t0 = performance.now(); v.embarque !== null && performance.now() - t0 < 15000;) await espera(100);
      await espera(1500);
      const L = v.lentes, discos = L ? [L.frente, L.tras, ...L.seta] : [], vistos = discos.filter(d => d.visible);
      const programa = d => W.properties.get(d.material).currentProgram;
      return { noite, comDisco, dirige: G.state.driving && G.Car.atual === v, vistos: vistos.length, desenhados: vistos.filter(programa).length,
        doDisco: vistos.filter(d => programa(d) && !antes.has(programa(d))).length, novos: W.info.programs.filter(p => !antes.has(p)).map(p => p.name), erros: G.errors.slice(0, 3) };
    });
    t.diagnostic(JSON.stringify({ menu, ...r }));
    assert.ok(menu.pronto && menu.semModelo, `cenário: o aquecimento do menu não acabou, ou o modelo chegou antes (${JSON.stringify(menu)})`);
    assert.ok(r.noite > 0.5 && r.dirige && r.comDisco, 'cenário: não é noite, não entrou, ou o disco não nasceu');
    assert.ok(r.vistos > 0 && r.desenhados === r.vistos, `cenário: ${r.vistos} discos acesos, ${r.desenhados} desenhados`);
    assert.equal(r.doDisco, 0, `o disco do farol ligou programa na entrada: ${JSON.stringify(r.novos)}`);
    assert.deepEqual(r.erros, []);
  });
});

/* a silhueta que fica no lugar do modelo enquanto o GLB não chega (js/carroprovisorio.js) leva o estrago também */
describe('Na silhueta, antes do modelo chegar', { skip: !CHROME && 'Chrome não encontrado', timeout: 120000 }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 21885, online: false, blockRequests: ['/assets/models/Ve'] }); });
  after(async () => { if (h) await h.close(); });
  it('aparece, e o vidro trinca', async t => {
    await h.play(mede);
    const r = await h.play(async () => {
      const G = window.__game; window.__MP.renderer.setAnimationLoop(null); window.__MP.player.invulnUntil = 1e12; await new Promise(f => setTimeout(f, 500)); const { m } = await window.__estrago();
      const v = G.Car.vehicles[6]; if (v.bodyRoot) return { erro: 'o modelo chegou' }; const o = {}; for (const i of [6, 7]) o[i] = (await m(i, i, 0.1)).slice(0, 2); return o;
    });
    t.diagnostic(JSON.stringify(r)); assert.equal(r.erro, undefined);
    for (const i of [6, 7]) { assert.ok(r[i][0] > 300, `carro ${i}: ${r[i][0]} pixels`); assert.equal(r[i][1], 0, 'compilou'); }
  });
});

describe('Online: o tiro de outro jogador aparece na tela de quem não atirou', { skip: !CHROME && 'Chrome não encontrado', timeout: 170000 }, () => {
  let h, host;
  before(async () => {
    h = await bootGame({ port: 21887, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300', FLY_TIME: '40' } });
    host = await startBRMatch(h, { serverPort: h.port, flags: { cidade: false } });
    await h.play(() => window.__game.Car.ready);
  });
  after(async () => { if (host) host.close(); if (h) await h.close(); });
  it('o servidor desconta, manda a vida a todos, e a lataria marca', async t => {
    await h.play(mede);
    const alvo = await h.play(() => { const G = window.__game, v = G.Car.vehicles[6], it = G.Veiculos.itens.find(q => q.ref === v), p = v.group.position; return { id: it.id, pos: [p.x + 9, p.y + 0.5, p.z + 3] }; });
    const vidas = []; host.on('vehicleHp', d => { if (d.v === alvo.id) vidas.push(d.vida); });
    /* o anti-teleporte re-ancora depois de 1 s de recusas: o host chega perto do carro como um cliente a 20 Hz */
    const t0 = Date.now(); while (Date.now() - t0 < 1500) { host.emit('state', { pos: alvo.pos, rotY: 0, heldWeapon: 'FUZIL' }); await sleep(50); }
    for (let k = 0; k < 50 && vidas.length < 24; k++) { host.emit('state', { pos: alvo.pos, rotY: 0, heldWeapon: 'FUZIL' }); host.emit('vehicleHit', { v: alvo.id, weapon: 'FUZIL', dmg: 30, fromPos: [alvo.pos[0], alvo.pos[1] + 1.5, alvo.pos[2]] }); await sleep(150); }
    await sleep(400);
    /* o laço do jogo segue rodando (a partida online): o quadro é o de verdade */
    const r = await h.play(async id => {
      const G = window.__game, quadro = async () => { const t = G.state.gameTime; for (let k = 0; k < 100 && G.state.gameTime === t; k++) await new Promise(f => setTimeout(f, 20)); };
      const { foto, dif, item } = await window.__estrago(360, 200, 40, quadro), v = G.Car.vehicles[6], it = item(v), de = [4.2, 1.2, 4.4], P = window.__MP.player;
      /* o olho do jogo perto do carro: é dele que o jogo escolhe quem desenha estragado (um teleporte só: o anti-teleporte tolera) */
      const x = v.group.position.x + 6, z = v.group.position.z + 6; P.pos.set(x, window.__MP.groundAt(x, z, v.group.position.y + 2), z); P.vel.set(0, 0, 0); await quadro(); await quadro();
      const agora = it.vida, d = v.estrago, com = await foto(v, de); it.vida = it.vidaMax; await quadro(); const sem = await foto(v, de); it.vida = agora; await quadro();
      return { id, vida: agora, vidaMax: it.vidaMax, estrago: d, px: dif(sem, com) };
    }, alvo.id);
    t.diagnostic(JSON.stringify({ vidas, ...r }));
    assert.ok(vidas.length >= 3, `o servidor não descontou: ${JSON.stringify(vidas)}`);
    assert.equal(r.vida, vidas.at(-1), 'a página não recebeu a vida do servidor');
    assert.ok(Math.abs(r.estrago - (1 - r.vida / r.vidaMax)) < 1e-6 && r.estrago > 0.2, `estrago ${r.estrago}`);
    assert.ok(r.px > 100, `${r.px} pixels`);
  });
});

/* NO HEADSET os carros entram no lote do cenário (js/lotecena.js): um material por família, e o que é da peça vem de uma
   textura. A âncora é o mesmo carro com o lote desligado (`debugLote(false)`, as peças soltas, o caminho do monitor): o que
   estraga nas peças soltas estraga no lote, e o vidro (as malhas marcadas como vidro, escondidas para achar onde ele fica na
   foto) trinca nos dois. O tempo do jogo anda devagar para o vento da grama não entrar na conta */
describe('No headset, com os carros no lote', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h;
  before(async () => { h = await bootEmVR(bootGame, { port: 21891 }); });
  after(async () => { if (h) await h.close(); });
  it('o estrago aparece igual ao das peças soltas nos três modelos, o vidro trinca, e nada compila', async t => {
    await h.play(mede);
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, Lote = G.LoteCena; await G.Car.ready; MP.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null; G.Env.weather = 'limpo'; G.Env.tod = 0.45; MP.setTimeScale(0.001);
      const quadro = async () => { const t = G.state.gameTime; for (let k = 0; k < 100 && G.state.gameTime === t; k++) await new Promise(f => setTimeout(f, 20)); };
      const { foto, mascara, item, assentar } = await window.__estrago(360, 200, 40, quadro), o = {}, W = MP.renderer;
      const conta = x => x.reduce((n, y) => n + y, 0), e = (a, b) => a.map((x, k) => x & b[k]), sem = (a, b) => a.map((x, k) => x & (1 - b[k]));
      for (const [i, de] of [[6, [4.2, 1.2, 4.4]], [7, [4.5, 1.6, 4.8]], [9, [4.2, 1.6, 4.4]]]) {
        const v = G.Car.vehicles[i], p = v.group.position, it = item(v), x = p.x + 4, z = p.z + 5; MP.player.pos.set(x, MP.groundAt(x, z, p.y + 1), z);
        const noLote = () => { let n = 0; v.group.traverse(q => { if (q.isMesh && q.visible && q.layers.mask !== 1) n++; }); return n; };
        for (let t0 = performance.now(); !noLote() && performance.now() - t0 < 12000;) await new Promise(f => setTimeout(f, 200));   // o lote se refaz aos poucos
        /* a grama em volta do lugar novo se refaz aos poucos: espera a fila dela e a foto pararem (com a máquina cheia, duas fotos
           iguais só deixaram a grama entrar na conta de um dos dois caminhos: 2274 contra 1866 pixels no mesmo carro) */
        const parou = await assentar(v, de, null, 1);
        const vidros = []; v.group.traverse(q => { if (q.isMesh && q.visible && [].concat(q.material).some(y => y.userData.vidro)) vidros.push(q); });
        /* a foto do carro inteiro e estragado, e quantos programas ligaram quando ele estragou */
        const par = async () => { it.vida = it.vidaMax; await foto(v, de); const a = await foto(v, de), n = W.info.programs.length; it.vida = it.vidaMax * 0.1; const b = await foto(v, de); it.vida = it.vidaMax; await quadro(); return [mascara(a, b), W.info.programs.length - n]; };
        const lotes = noLote(), [L, compilou] = await par();
        /* onde o vidro está na foto: o carro inteiro com e sem as malhas do vidro */
        const a = await foto(v, de); vidros.forEach(q => { q.visible = false; }); const g = await foto(v, de); vidros.forEach(q => { q.visible = true; }); const V = mascara(a, g);
        Lote.debugLote(false); const parouSoltas = await assentar(v, de, null, 1), soltas = noLote(), [S] = await par(); Lote.debugLote(true);
        o[i] = { parou, parouSoltas, lotes, soltas, compilou, lote: conta(L), pecas: conta(S), faltam: conta(sem(S, L)), vidro: conta(V), vidroLote: conta(e(L, V)), vidroPecas: conta(e(S, V)), malhasDeVidro: vidros.length };
      }
      MP.setTimeScale(1); return { o, erros: G.errors.slice(0, 3) };
    });
    t.diagnostic(JSON.stringify(r));
    for (const i of [6, 7, 9]) {
      const c = r.o[i];
      assert.ok(c.lotes > 0 && c.soltas === 0, `cenário, carro ${i}: ${c.lotes} malhas no lote, ${c.soltas} no lote com ele desligado`);
      assert.ok(c.parou >= 0 && c.parouSoltas >= 0, `cenário, carro ${i}: a foto não parou (${c.parou}, ${c.parouSoltas})`);
      assert.ok(c.lote > 300, `carro ${i}: ${c.lote} pixels`); assert.equal(c.compilou, 0, `carro ${i}: compilou`);
      assert.ok(c.faltam <= c.pecas * 0.1, `carro ${i}: ${c.faltam} dos ${c.pecas} pixels que estragam nas peças soltas não estragam no lote`);
      if (c.malhasDeVidro) {
        assert.ok(c.vidroPecas > 100, `cenário, carro ${i}: o vidro não trinca nas peças soltas (${c.vidroPecas} de ${c.vidro} pixels)`);
        assert.ok(c.vidroLote >= c.vidroPecas * 0.8, `carro ${i}: o vidro trinca em ${c.vidroLote} pixels no lote e ${c.vidroPecas} nas peças soltas`);
      }
    }
    assert.ok(r.o[7].malhasDeVidro > 0 && r.o[9].malhasDeVidro > 0, 'cenário: o vidro do buggy e do caminhão não tem a marca');
    assert.deepEqual(r.erros, []); assert.deepEqual(h.pageErrors || [], []);
  });
});
