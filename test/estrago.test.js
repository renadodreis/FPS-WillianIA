/* ================================================================
   O CARRO MOSTRA O ESTRAGO (js/estrago.js).
     - a conta: o estrago é a vida que o carro perdeu; cada farol e lanterna quebra num ponto sorteado pelo carro, e
       depois de quebrar não volta enquanto a vida não volta;
     - na tela: aparece naquele carro, cresce com o estrago, não passa para o vizinho, e nada compila;
     - de noite a luz quebrada apaga: o disco, a lanterna de longe, o facho no chão e o clarão de quem dirige;
     - de dentro, o painel e o assoalho ficam como estão: só a casca e o vidro estragam;
     - batida não mexe na vida (o servidor é quem desconta), e por isso não marca a lataria;
     - oficina, bomba, guincho e JOGAR DE NOVO devolvem a vida, e a lataria volta inteira;
     - online, o tiro de OUTRO jogador chega pelo servidor (vehicleHp) e aparece na tela de quem não atirou;
     - no headset, com os carros no lote, aparece igual.
   ÂNCORA: o pixel da tela, com e sem estrago, a vida que o servidor manda e a física de verdade na batida.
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
const ESTRAGO_LEVE = 0.3;
const FRETE_BATE = 3;       // js/frete.js FRETE.BATE: a batida que já quebra ovo (m/s)   // abaixo de ESTRAGO.LUZ_DE (0,32): nenhuma luz quebra

/* quantos pixels mudam entre o carro `i` inteiro e com a vida em `nivel`, com a câmera parada a `de` (local do carro). `quem`:
   qual carro perde a vida. Devolve [pixels, programas compilados, brilho máximo em volta de cada lente] */
const mede = () => {
  window.__estrago = async (LX = 360, LY = 200, fov = 40) => {
    const G = window.__game, MP = window.__MP, T = MP.THREE, W = MP.renderer, s = MP.scene; await G.Car.ready;
    const { LENTE } = await import('/js/facho.js');
    const rt = new T.WebGLRenderTarget(LX, LY), cam = new T.PerspectiveCamera(fov, LX / LY, 0.03, 400), buf = new Uint8Array(LX * LY * 4);
    const item = v => G.Veiculos.itens.find(q => q.ref === v);
    const foto = (v, de, olha) => {
      const xr = W.xr.enabled, alvo = W.getRenderTarget(); cam.position.copy(v.group.localToWorld(new T.Vector3(...de)));
      cam.lookAt(olha ? v.group.localToWorld(new T.Vector3(...olha)) : v.group.position); cam.updateMatrixWorld(true);
      G.Estrago.update(cam.position); if (G.Env.nightK > 0.1) G.Car.farol(null, G.Env.nightK, cam.position);
      W.xr.enabled = false; W.setRenderTarget(rt); W.clear(); W.render(s, cam); W.readRenderTargetPixels(rt, 0, 0, LX, LY, buf); W.setRenderTarget(alvo); W.xr.enabled = xr; return buf.slice();
    };
    const brilho = (v, px) => LENTE[v.cfg.name].flatMap(([z, y, , x], j) => [-1, 1].map(l => {
      const q = v.group.localToWorld(new T.Vector3(x + (j ? -0.02 : 0.02), y, l * z)).project(cam), cx = Math.round((q.x + 1) / 2 * LX), cy = Math.round((q.y + 1) / 2 * LY);
      let m = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const k = ((cy + dy) * LX + cx + dx) * 4; if (k >= 0 && k < px.length) m = Math.max(m, px[k] + px[k + 1] + px[k + 2]); } return m;
    }));
    const dif = (a, b, linhas = LY) => { let n = 0; for (let k = 0; k < LX * linhas * 4; k += 4) if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 24) n++; return n; };
    const m = (i, quem, nivel, de = [4.2, 1.2, 4.4], olha = null, linhas = LY) => {
      const v = G.Car.vehicles[i], d = item(G.Car.vehicles[quem]); d.vida = d.vidaMax; foto(v, de, olha); const a = foto(v, de, olha), la = brilho(v, a), antes = W.info.programs.length;
      d.vida = d.vidaMax * nivel; const b = foto(v, de, olha), lb = brilho(v, b); const r = [dif(a, b, linhas), W.info.programs.length - antes, la, lb, G.Car.vehicles[quem].luzQuebrada];
      d.vida = d.vidaMax; G.Estrago.update(cam.position); return r;
    };
    return { m, foto, dif, item };
  };
};

describe('No jogo', { skip: !CHROME && 'Chrome não encontrado', timeout: 170000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 21884, online: false });
    await h.play(async () => { const { G, MP } = window.QA; await G.Car.ready; MP.renderer.setAnimationLoop(null); MP.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null; G.Env.weather = 'limpo'; G.Env.tod = 0.45; });
    await h.play(mede);
  });
  after(async () => { if (h) await h.close(); });

  it('aparece naquele carro, nos três modelos, mais com mais estrago, não no vizinho, e nada compila', async t => {
    const r = await h.play(async () => { const { m } = await window.__estrago(), o = {}; for (const i of [6, 7, 9]) o[i] = [m(i, i, 0.6), m(i, i, 0.1), m(i, i === 6 ? 9 : 6, 0.1)].map(x => x.slice(0, 2)); return o; });
    t.diagnostic(JSON.stringify(r));
    for (const [i, [pouco, muito, outro]] of Object.entries(r)) {
      assert.ok(pouco[0] > 40 && muito[0] > pouco[0] * 3, `carro ${i}: ${pouco[0]} e ${muito[0]} pixels`);
      assert.equal(outro[0], 0, `carro ${i}: estragou com a vida do vizinho`); assert.equal(pouco[1] + muito[1] + outro[1], 0, `carro ${i}: compilou`);
    }
  });

  it('a 30 m, de dia, o carro acabado se distingue do inteiro', async t => {
    const r = await h.play(async () => { const { m } = await window.__estrago(320, 180, 10), o = {}; for (const i of [6, 7, 9]) o[i] = m(i, i, 0.1, [20, 8, -20])[0]; return o; });
    t.diagnostic(JSON.stringify(r));
    for (const [i, n] of Object.entries(r)) assert.ok(n > 400, `carro ${i}: ${n} pixels a 30 m`);
  });

  /* o olho do motorista (js/cabines.js), olhando o painel e o assoalho: abaixo da linha do vidro nada muda */
  it('de dentro, o painel e o assoalho ficam como estão', async t => {
    const r = await h.play(async () => {
      const { m } = await window.__estrago(360, 240, 80), { OLHO } = await import('/js/cabines.js'), G = window.__game, o = {};
      for (const i of [6, 7, 9]) {
        /* o vidro trinca de propósito: fora da foto. O do buggy e o do caminhão são malhas próprias; o do RX-7, cor de vértice da
           carroceria, não aparece abaixo da linha da janela */
        const v = G.Car.vehicles[i], e = OLHO[v.cfg.name], olha = [e[0] + 1, e[1] - 1.6, e[2] * 0.6], vidros = [];
        v.group.traverse(q => { if (q.isMesh && q.visible && [].concat(q.material).some(x => x.userData.vidro)) { vidros.push(q); q.visible = false; } });
        o[i] = [m(i, i, 0.05, e, olha, 96)[0], vidros.length];    // as 96 linhas de baixo da foto (o readPixels começa por baixo)
        vidros.forEach(q => { q.visible = true; });
      }
      return o;
    });
    t.diagnostic(JSON.stringify(r));
    for (const [i, [n]] of Object.entries(r)) assert.ok(n < 60, `carro ${i}: ${n} pixels do painel mudaram`);
    assert.ok(r[7][1] > 0 && r[9][1] > 0, 'cenário: o vidro do buggy e do caminhão não tem a marca');
  });

  it('de noite a luz quebrada apaga: o disco, a lanterna de longe, o facho e o clarão de quem dirige', async t => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, F = await import('/js/facho.js'); G.Env.tod = 0; window.QA.tick(2);
      const { m, item } = await window.__estrago(), o = { nightK: G.Env.nightK };
      for (const i of [6, 7, 9]) {
        const v = G.Car.vehicles[i]; while (G.Car.prepararLentes(v)); v.outro = true;
        const frente = m(i, i, 0.05, [5.5, 0.9, 0.4]), tras = m(i, i, 0.05, [-5.5, 0.9, -0.4]);
        /* o facho no chão e os pontos de longe, inteiro, com meio estrago e acabado */
        const it = item(v), olho = v.group.localToWorld(new MP.THREE.Vector3(8, 1.5, 0)), passo = nv => { it.vida = it.vidaMax * nv; G.Estrago.update(olho); G.Car.farol(null, G.Env.nightK, olho); return [Math.max(...F.UNIFORMS_DO_FACHO.uFacho.value.map(q => Math.hypot(q.z, q.w))), G.Car.lanternas.geometry.drawRange.count, v.luzQuebrada]; };
        o[i] = { frente, tras, facho: [passo(1), passo(0.05)] };
        it.vida = it.vidaMax; v.outro = false;
      }
      /* o clarão de quem dirige: a luz do tiro emprestada (game.js passa a dela), com a intensidade e o lado do farol que sobrou */
      const v = G.Car.vehicles[9], P = MP.player; P.pos.copy(v.group.position); P.pos.x += 2; P.pos.y = MP.groundAt(P.pos.x, P.pos.z, P.pos.y + 1); window.QA.tick(5); G.tryToggleCar();
      for (let k = 0; k < 400 && v.embarque !== null; k++) window.QA.tick(1);   // o farol acende com o motorista sentado
      const it = item(v), L = [], driving = G.state.driving && G.Car.atual === v;
      for (const nv of [1, 0.05]) { it.vida = it.vidaMax * nv; G.Estrago.update(v.group.position); const luz = { distance: 0, decay: 2, intensity: 0, position: new MP.THREE.Vector3() }; G.Car.farol(luz, 1, v.group.position); L.push(+luz.intensity.toFixed(2)); }
      it.vida = it.vidaMax; G.tryToggleCar(); window.QA.tick(5); G.Env.tod = 0.45; window.QA.tick(2);
      o.dirige = { driving, L }; return o;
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
    assert.ok(r.dirige.driving, 'cenário: não entrou no carro'); assert.ok(r.dirige.L[0] > 5 && r.dirige.L[1] === 0, `clarão de quem dirige ${r.dirige.L}`);
  });

  /* quatro carros acesos e três fachos (FACHO.VIVOS): o de faróis quebrados não toma a vaga do facho de outro */
  it('de noite, o carro sem farol não toma o facho de quem tem', async t => {
    const r = await h.play(async () => {
      const G = window.__game, F = await import('/js/facho.js'), carros = [1, 2, 3, 8].map(i => G.Car.vehicles[i]); G.Env.tod = 0; window.QA.tick(2);
      const it = G.Veiculos.itens.find(q => q.ref === carros[0]), olho = carros[0].group.position.clone(); olho.x += 3;
      const conta = () => { G.Estrago.update(olho); G.Car.farol(null, 1, olho); return F.UNIFORMS_DO_FACHO.uFacho.value.filter(q => Math.hypot(q.z, q.w) > 0.05).length; };
      carros.forEach(v => { while (G.Car.prepararLentes(v)); v.outro = true; }); const inteiros = conta(); it.vida = it.vidaMax * 0.05; const sem = conta(), q = carros[0].luzQuebrada;
      it.vida = it.vidaMax; carros.forEach(v => { v.outro = false; }); G.Env.tod = 0.45; window.QA.tick(2); conta();
      return { inteiros, sem, q, longe: carros.map(v => Math.round(v.group.position.distanceTo(olho))) };
    });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.inteiros, 3, 'cenário: não são três fachos'); assert.equal(r.q & 3, 3, 'cenário: os faróis não quebraram'); assert.equal(r.sem, 3, `${r.sem} fachos com o carro de perto sem farol`);
  });

  it('estacionado colado ao estragado, o inteiro continua inteiro; e dois estragados, cada um com o seu', async t => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, { m, foto, dif, item } = await window.__estrago(), a = G.Car.vehicles[6], b = G.Car.vehicles[9], de = b.group.position.clone(), q = b.group.quaternion.clone();
      b.group.position.copy(a.group.localToWorld(new MP.THREE.Vector3(0, 0, 1.95))); b.group.quaternion.copy(a.group.quaternion); b.group.updateMatrixWorld(true);
      /* o 6 some da foto pelas malhas: com o grupo escondido ele nem entra nas vagas do estrago, e o caso não mediria nada */
      const malhas = []; a.group.traverse(o => { if (o.isMesh && o.visible) { malhas.push(o); o.visible = false; } });
      const colado = m(9, 6, 0.05)[0] + m(9, 6, 0.05, [1, 3, -3.5])[0];   // de fora e de cima do lado do 6
      item(a).vida = item(a).vidaMax * 0.05; G.Estrago.update(b.group.position); const vagaDo6 = G.Estrago.desenhados.includes(item(a).id); item(a).vida = item(a).vidaMax; malhas.forEach(o => { o.visible = true; }); b.group.position.copy(de); b.group.quaternion.copy(q); b.group.updateMatrixWorld(true);
      /* os dois ao mesmo tempo (duas vagas): os esportivos 1 e 2 estão a 21 m; a foto do 2 é a mesma com e sem o 1 estragado */
      const c = G.Car.vehicles[1], e = G.Car.vehicles[2], ia = item(c), ib = item(e), olho = [4.2, 1.2, 4.4]; ib.vida = ib.vidaMax * 0.5; foto(e, olho); const so = foto(e, olho);
      ia.vida = ia.vidaMax * 0.05; const juntos = foto(e, olho), vagas = G.Estrago.desenhados.length;
      ia.vida = ia.vidaMax; ib.vida = ib.vidaMax; G.Estrago.update(null); return { colado, vagaDo6, juntos: dif(so, juntos), vagas };
    });
    t.diagnostic(JSON.stringify(r));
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
      G.tryToggleCar(); window.QA.tick(5); G.Veiculos.restaurar(); window.QA.tick(5); return { o };
    });
    t.diagnostic(JSON.stringify(r)); assert.equal(r.erro, undefined);
    assert.ok(r.o.every(c => c.bateu > 3 * FRETE_BATE), `cenário: batida fraca ${JSON.stringify(r.o.map(c => c.bateu))}`);
    for (const c of r.o) { assert.equal(c.vida, 1); assert.equal(c.outro, 1); assert.equal(c.estrago, 0); }
  });

  it('oficina e bomba (a vida cheia), guincho e JOGAR DE NOVO devolvem a lataria inteira', async t => {
    const r = await h.play(async () => {
      const G = window.__game, { foto, dif, item } = await window.__estrago(), v = G.Car.vehicles[9], it = item(v), de = [4.2, 1.2, 4.4];
      foto(v, de); const limpa = foto(v, de), o = {};
      const volta = (nome, faz) => { it.vida = it.vidaMax * 0.1; foto(v, de); const sujo = dif(limpa, foto(v, de)); faz(); o[nome] = [sujo, dif(limpa, foto(v, de)), v.estrago, v.luzQuebrada]; };
      volta('vida cheia', () => G.Veiculos.aplicarVida(it.id, it.vidaMax));
      volta('guincho', () => G.Veiculos.devolver(it));
      volta('jogar de novo', () => G.Veiculos.restaurar());
      return o;
    });
    t.diagnostic(JSON.stringify(r));
    for (const [k, [sujo, depois, d, q]] of Object.entries(r)) { assert.ok(sujo > 500, `${k}: cenário, ${sujo} pixels`); assert.equal(depois, 0, `${k}: sobrou estrago`); assert.equal(d + q, 0, k); }
  });

  it('nenhum erro de página', async () => { assert.deepEqual(await h.play(() => window.__game.errors.slice(0, 3)), []); assert.deepEqual(h.pageErrors, []); });
});

/* a silhueta que fica no lugar do modelo enquanto o GLB não chega (js/carroprovisorio.js) leva o estrago também */
describe('Na silhueta, antes do modelo chegar', { skip: !CHROME && 'Chrome não encontrado', timeout: 120000 }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 21885, online: false, blockRequests: ['/assets/models/Ve'] }); });
  after(async () => { if (h) await h.close(); });
  it('aparece, e o vidro trinca', async t => {
    await h.play(mede);
    const r = await h.play(async () => {
      const G = window.__game; await new Promise(f => setTimeout(f, 500)); const { m } = await window.__estrago();
      const v = G.Car.vehicles[6]; if (v.bodyRoot) return { erro: 'o modelo chegou' }; const o = {}; for (const i of [6, 7]) o[i] = m(i, i, 0.1).slice(0, 2); return o;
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
    const r = await h.play(async id => {
      const G = window.__game, { foto, dif, item } = await window.__estrago(), v = G.Car.vehicles[6], it = item(v), de = [4.2, 1.2, 4.4];
      const agora = it.vida, com = foto(v, de), d = v.estrago; it.vida = it.vidaMax; const sem = foto(v, de); it.vida = agora; G.Estrago.update(null);
      return { id, vida: agora, vidaMax: it.vidaMax, estrago: d, px: dif(sem, com) };
    }, alvo.id);
    t.diagnostic(JSON.stringify({ vidas, ...r }));
    assert.ok(vidas.length >= 3, `o servidor não descontou: ${JSON.stringify(vidas)}`);
    assert.equal(r.vida, vidas.at(-1), 'a página não recebeu a vida do servidor');
    assert.ok(Math.abs(r.estrago - (1 - r.vida / r.vidaMax)) < 1e-6 && r.estrago > 0.2, `estrago ${r.estrago}`);
    assert.ok(r.px > 100, `${r.px} pixels`);
  });
});

describe('No headset, com os carros no lote', { skip: !CHROME && 'Chrome não encontrado', timeout: 170000 }, () => {
  let h;
  before(async () => { h = await bootEmVR(bootGame, { port: 21891 }); });
  after(async () => { if (h) await h.close(); });
  it('o estrago aparece igual, e nada compila', async t => {
    await h.play(mede);
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, v = G.Car.vehicles[6], p = v.group.position; await G.Car.ready; MP.player.invulnUntil = 1e12;
      const x = p.x + 4, z = p.z + 5; MP.player.pos.set(x, MP.groundAt(x, z, p.y + 1), z);
      const noLote = () => { let n = 0; v.group.traverse(o => { if (o.isMesh && o.visible && o.layers.mask !== 1) n++; }); return n; };
      for (let t0 = performance.now(); !noLote() && performance.now() - t0 < 12000;) await new Promise(f => setTimeout(f, 200));   // o lote se refaz aos poucos
      const { m } = await window.__estrago(); return { r: m(6, 6, 0.1).slice(0, 2), noLote: noLote(), erros: G.errors.length };
    });
    t.diagnostic(JSON.stringify(r)); assert.ok(r.noLote > 0, 'cenário: o carro não está no lote');
    assert.ok(r.r[0] > 300, `${r.r[0]} pixels`); assert.equal(r.r[1], 0, 'compilou'); assert.equal(r.erros, 0); assert.deepEqual(h.pageErrors || [], []);
  });
});
