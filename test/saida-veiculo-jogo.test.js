/* ================================================================
   SAIR E ENTRAR DE VEÍCULO NO JOGO (a fiação de js/saida-veiculo.js):
   `tryToggleCar`, `Heli.exit`, `Heli.tryEnter` e o aviso de js/interact.js.

   Os lugares e as âncoras vêm do mundo em Node (test/helpers/piso-node.js),
   com a MESMA semente da página: a face da parede da loja do posto, a pegada
   dos telhados, o andar de baixo do terraço. A página só faz o que o
   jogador faz (entrar, sair, olhar, apertar) e devolve onde o corpo ficou.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos, importar } = require('./helpers/piso-node.js');

/* o aviso na tela: o texto só vale com o prompt aceso (apagado, ele guarda o texto do último alvo) */
const AVISO = 'window.lerAviso = () => { const el = document.getElementById("prompt"); return el.style.opacity === "0" ? "" : el.textContent; }';

describe('sair e entrar de veículo no jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, W, loja, telhados, torre;
  before(async () => {
    W = await mundoComPisos(424242);
    const Par = await importar('paradas.js'), { NEXUS } = await importar('paredes.js');
    const posto = Par.paradasDe(W.pista, W.t.heightAt).lugares.find(l => l.tipo === 'posto');
    /* a parede leste da loja: x da face de fora, z do meio */
    const b = W.S.walls.find(w => !w.noCollide && w.x1 - w.x0 < 0.3 && w.z1 - w.z0 > 7 && w.x0 > posto.loja.x && w.x0 - posto.loja.x < 8);
    loja = { face: b.x1, z: (b.z0 + b.z1) / 2, dentroX: b.x0 - 1.2 };
    telhados = W.mundo.cidade.lotes.map(l => ({ x0: l.volume.x - l.volume.w / 2, x1: l.volume.x + l.volume.w / 2, z0: l.volume.z - l.volume.d / 2, z1: l.volume.z + l.volume.d / 2, y: l.volume.y + l.volume.h / 2 }));
    const { cx, cz, gy } = W.mundo.cidade, terraco = gy + NEXUS.NF * NEXUS.FH + 0.25;
    torre = { cx, cz, terraco, andar10: W.piso(cx + 2, cz + 2, terraco - 1) };
    h = await bootGame({ port: 29441 });
    await h.page.evaluate(AVISO);
  });
  after(async () => { if (h) await h.close(); });

  it('o esportivo encostado na loja (0,15 m): o motorista sai do lado da rua, nunca dentro da loja', async () => {
    const r = await h.play(L => {
      const { G, MP } = window.QA, T = MP.THREE;
      const v = G.Car.vehicles.find(c => c.cfg.name === 'ESPORTIVO GT');
      const out = [];
      for (const folga of [0.15, 0.6, 1.2]) {
        window.QA.reset(L.face + 6, L.z);
        const x = L.face + 0.74 + folga, b = v.chassisBody;
        b.position.set(x, MP.groundAt(x, L.z, 999) + 0.6, L.z);
        b.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2);   // a porta esquerda virada para a loja
        b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.wakeUp();
        window.QA.tick(40);
        G.player.pos.set(x + 2, MP.groundAt(x + 2, L.z, 999), L.z);
        G.tryToggleCar();
        const dirigindo = G.state.driving;
        G.tryToggleCar();
        window.QA.tick(20);   // o corpo assenta: se nasceu dentro da parede, o empurrão mostraria
        out.push({ folga, dirigindo, sai: G.player.pos.x - L.face, aindaDentro: G.state.driving });
      }
      return out;
    }, loja);
    for (const c of r) {
      assert.equal(c.dirigindo, true, `não embarcou: ${JSON.stringify(c)}`);
      assert.equal(c.aindaDentro, false, `não saiu: ${JSON.stringify(c)}`);
      assert.ok(c.sai > 0.3, `saiu do outro lado da parede da loja: ${JSON.stringify(c)}`);
    }
  });

  it('de dentro da loja, com a parede no meio, o carro de fora não embarca nem convida', async () => {
    const r = await h.play(L => {
      const { G, MP } = window.QA, T = MP.THREE;
      const v = G.Car.vehicles.find(c => c.cfg.name === 'ESPORTIVO GT'), x = L.face + 0.89, b = v.chassisBody;
      window.QA.reset(L.dentroX, L.z);
      b.position.set(x, MP.groundAt(x, L.z, 999) + 0.6, L.z);
      b.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2);
      b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.wakeUp();
      window.QA.tick(40);
      G.player.pos.set(L.dentroX, MP.groundAt(L.dentroX, L.z, G.player.pos.y + 1), L.z);
      const d = G.player.pos.distanceTo(v.group.position);
      G.Interact.update(1 / 60, 1);
      const aviso = window.lerAviso();
      G.tryToggleCar();
      return { d, aviso, dirigindo: G.state.driving };
    }, loja);
    assert.ok(r.d < 4.5, `o caso precisa do carro ao alcance da distância: ${r.d}`);
    assert.doesNotMatch(r.aviso, /ENTRAR/, 'convidou a entrar pela parede');
    assert.equal(r.dirigindo, false, 'embarcou pela parede');
  });

  it('helicóptero pousado na beira de cada telhado: quem sai fica no telhado', async () => {
    const r = await h.play(L => {
      const { G } = window.QA, H = G.Heli, out = [];
      for (const t of L) {
        const e = 1.3, x = t.x1 - e, z = (t.z0 + t.z1) / 2;   // a porta esquerda (−Z local) para a borda leste
        window.QA.reset(x - 3, z);
        H.group.position.set(x, t.y + 0.05, z);
        H.group.rotation.set(0, -Math.PI / 2, 0); H.group.updateMatrixWorld(true);
        G.player.pos.set(x - 2.5, t.y, z);
        const entrou = H.tryEnter();
        const saiu = entrou && G.Heli.exit();
        const p = G.player.pos;
        out.push({ entrou, saiu, x: p.x, y: p.y, z: p.z, fora: p.x < t.x0 || p.x > t.x1 || p.z < t.z0 || p.z > t.z1 || Math.abs(p.y - t.y) > 0.7 });
        if (G.state.flying) G.state.flying = false;
      }
      return out;
    }, telhados);
    assert.equal(r.length, 12);
    for (const [i, c] of r.entries()) {
      assert.equal(c.entrou, true, `telhado ${i}: não embarcou ao lado, no mesmo piso`);
      if (c.saiu) assert.equal(c.fora, false, `telhado ${i}: saiu fora do prédio ${JSON.stringify(c)}`);
    }
    assert.ok(r.filter(c => c.saiu).length >= 11, `sem saída em ${r.filter(c => !c.saiu).length} telhados`);
  });

  it('do 10º andar o helicóptero do terraço não embarca nem convida; do terraço, sim', async () => {
    const r = await h.play(T => {
      const { G } = window.QA, H = G.Heli;
      window.QA.reset(T.cx + 2, T.cz + 2);
      H.restaurar(); H.group.position.set(T.cx, T.terraco + 0.05, T.cz); H.group.rotation.set(0, 0, 0);
      G.player.pos.set(T.cx + 2, T.andar10, T.cz + 2);
      const d = G.player.pos.distanceTo(H.group.position);
      G.Interact.update(1 / 60, 1);
      const aviso = window.lerAviso();
      G.tryToggleCar();
      const embaixo = G.state.flying;
      G.state.flying = false;
      G.player.pos.set(T.cx + 2, T.terraco, T.cz + 2);
      G.Interact.update(1 / 60, 2);
      const avisoEmCima = window.lerAviso();
      G.tryToggleCar();
      const emCima = G.state.flying;
      if (G.state.flying) G.Heli.exit(true);
      return { d, aviso, embaixo, avisoEmCima, emCima };
    }, torre);
    assert.ok(r.d < 5, `o caso precisa do helicóptero ao alcance da distância: ${r.d}`);
    assert.doesNotMatch(r.aviso, /PILOTAR/, 'convidou a pilotar através da laje');
    assert.equal(r.embaixo, false, 'embarcou através da laje');
    assert.match(r.avisoEmCima, /PILOTAR/, 'no terraço não convidou');
    assert.equal(r.emCima, true, 'no terraço não embarcou');
  });

  it('caixa da bazuca e helicóptero ao alcance: o aviso e o aperto são do que se olha', async () => {
    const r = await h.play(T => {
      const { G, MP } = window.QA, H = G.Heli, bz = G.Structures.bazookaSpot, out = {};
      const br = window.__BR_active;
      window.__BR_active = false;   // a caixa da bazuca é do solo (o harness nasce com a bandeira do BR ligada)
      window.QA.reset(bz.x, bz.z);
      G.arsenal[3].locked = true;
      H.restaurar(); H.group.position.set(bz.x - 4.2, bz.y + 0.05, bz.z); H.group.rotation.set(0, 0, 0);
      G.player.pos.set(bz.x - 1.4, bz.y, bz.z);
      const olho = { x: bz.x - 1.4, y: bz.y + 1.62, z: bz.z };
      const olhar = (x, y, z) => { MP.camera.position.set(olho.x, olho.y, olho.z); MP.camera.lookAt(x, y, z); MP.camera.updateMatrixWorld(true); };
      const ler = () => { G.Interact.update(1 / 60, 3); return window.lerAviso(); };
      olhar(bz.x, bz.y + 0.5, bz.z); out.caixa = ler();
      olhar(H.group.position.x, H.group.position.y + 1.2, H.group.position.z); out.heli = ler();
      /* apertando USAR olhando a caixa: pega a bazuca, não decola */
      olhar(bz.x, bz.y + 0.5, bz.z); ler();
      MP.justPressed.add('KeyE'); G.Interact.update(1 / 60, 4); MP.justPressed.clear();
      out.pegou = !G.arsenal[3].locked; out.voou = G.state.flying;
      if (G.state.flying) G.Heli.exit(true);
      /* e olhando o helicóptero, decola */
      olhar(H.group.position.x, H.group.position.y + 1.2, H.group.position.z); ler();
      MP.justPressed.add('KeyE'); G.Interact.update(1 / 60, 5); MP.justPressed.clear();
      out.voouOlhando = G.state.flying;
      if (G.state.flying) G.Heli.exit(true);
      window.__BR_active = br;
      return out;
    }, torre);
    assert.match(r.caixa, /BAZUCA/, `olhando a caixa: ${r.caixa}`);
    assert.match(r.heli, /PILOTAR/, `olhando o helicóptero: ${r.heli}`);
    assert.equal(r.pegou, true, 'o aperto olhando a caixa não pegou a bazuca');
    assert.equal(r.voou, false, 'quem quis a caixa decolou');
    assert.equal(r.voouOlhando, true, 'olhando o helicóptero o aperto não decolou');
  });
});
