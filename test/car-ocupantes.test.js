/* QUEM ESTÁ DE FORA VÊ QUEM DIRIGE. O carro ocupado (por outro jogador, ou por
   mim no monitor) mostra o corpo sentado e troca a chapa do vidro por fumê; vago,
   volta a ser o de sempre. Âncora: a tela. O motorista é achado por raio na malha
   desenhada, do lado de fora, contra tudo o que o carro desenha de opaco.
   De noite: o clarão da arma vira farol, sem mudar o número de luzes. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

describe('motorista visto de fora', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 28490, flags: { cidade: false } });
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE;
      await G.Car.ready; MP.player.invulnUntil = 1e9;
      /* fração dos raios, de fora, que batem no motorista antes de qualquer peça opaca */
      window.__ve = nome => {
        const v = G.Car.vehicles.find(x => x.cfg.name === nome), g = v.group, R = new T.Raycaster(), ms = [];
        g.updateWorldMatrix(true, true);
        const visivel = m => { for (let n = m; n && n !== g.parent; n = n.parent) if (!n.visible) return false; return true; };
        g.traverse(m => { if (m.isMesh && visivel(m) && !m.material.transparent) ms.push(m); });
        const o = G.VistaVeiculo.motoristas.de(v), alvo = new T.Vector3(), de = new T.Vector3(); let bate = 0, n = 0;
        const olho = { 'BUGGY': [0.15, 0.36, -0.33], 'ESPORTIVO GT': [-0.32, 0.36, -0.33], 'CAMINHÃO MILITAR': [0.55, 1.32, -0.2] }[nome];
        for (const [x, z] of [[0.6, -4], [2, -3.6], [4, -1.6], [4.5, -0.4]]) for (let a = -0.12; a <= 0.121; a += 0.06) for (let b = -0.3; b <= 0.05; b += 0.05) {
          de.set(x, olho[1] + 0.35, z).applyMatrix4(g.matrixWorld); alvo.set(olho[0] + a, olho[1] + b, olho[2]).applyMatrix4(g.matrixWorld);
          R.set(de, alvo.sub(de).normalize());
          const k = R.intersectObjects(ms, false)[0]; n++;
          for (let p = k && k.object; p; p = p.parent) if (o && p === o.raiz) { bate++; break; }
        }
        return bate / n;
      };
      window.__estado = nome => {
        const v = G.Car.vehicles.find(x => x.cfg.name === nome), l = [];
        v.group.traverse(m => { if (m.isMesh) { let s = true; for (let n = m; n !== v.group; n = n.parent) s = s && n.visible; if (s) l.push(m.uuid); } });
        return l.sort().join();
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('outro jogador no carro: aparece sentado, com as mãos girando; saiu, o carro volta ao que era', async () => {
    const r = await h.play(() => {
      const G = window.__game, QA = window.QA, o = {};
      window.__BR_takenCars = window.__BR_takenCars || new Set();
      for (const nome of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR']) {
        const v = G.Car.vehicles.find(x => x.cfg.name === nome), i = G.Car.vehicles.indexOf(v);
        QA.tick(5); const vago = window.__estado(nome), vazio = window.__ve(nome);
        window.__BR_takenCars.add(i); QA.tick(10);
        const cheio = window.__ve(nome), c = G.VistaVeiculo.motoristas.de(v), y0 = c && c.lados[1].mao.position.y;
        for (let k = 0; k < 40; k++) { v.remoteHint = { speed: 8, steer: 0.3, ttl: 0.35 }; QA.tick(1); }
        const sobe = c && c.lados[1].mao.position.y - y0, luva = c && c.cabeca.visible;
        window.__BR_takenCars.delete(i); QA.tick(5);
        o[nome] = { vazio, cheio, sobe, luva, volta: window.__estado(nome) === vago };
      }
      return o;
    });
    console.log('      ' + JSON.stringify(r));
    for (const n in r) {
      assert.equal(r[n].vazio, 0, `${n} vago já tinha gente`);
      assert.ok(r[n].cheio > 0.25, `${n}: o motorista aparece em ${(r[n].cheio * 100).toFixed(0)} % dos raios`);
      assert.ok(r[n].luva, `${n}: motorista sem cabeça`);
      assert.ok(r[n].sobe > 0.03, `${n}: virando à esquerda a mão direita subiu ${(r[n].sobe * 100).toFixed(1)} cm`);
      assert.ok(r[n].volta, `${n}: vago de novo, o carro não voltou ao que era`);
    }
  });

  it('eu no monitor: apareço dirigindo, a luz de freio acende e de noite o farol não cria luz', async () => {
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, QA = window.QA, o = {};
      const luzes = () => { let n = 0; MP.scene.traverse(l => { if (l.isLight && l.visible) n++; }); return n; };
      const v = G.Car.vehicles.find(x => x.cfg.name === 'BUGGY'), p = v.group.position;
      MP.player.pos.set(p.x + 2.5, G.groundAt(p.x + 2.5, p.z, 999), p.z); QA.tick(5);
      const antes = luzes();
      G.tryToggleCar(); QA.tick(70);
      o.vejo = window.__ve('BUGGY');
      G.keys.KeyW = true; QA.tick(90); G.keys.KeyW = false;
      o.semFreio = v.lentes && v.lentes.tras && v.lentes.tras.visible;
      G.keys.KeyS = true; QA.tick(3); o.freio = v.lentes && v.lentes.tras && v.lentes.tras.visible; G.keys.KeyS = false;
      const luz = []; MP.scene.traverse(l => { if (l.isPointLight) luz.push(l); });
      const forte = () => { G.Car.farol(luz.find(l => l.color.getHex() === 0xffc274), 1); return luz.find(l => l.color.getHex() === 0xffc274); };
      const f = forte(), alvo = v.group.worldToLocal(f.position.clone());
      o.farol = { forca: f.intensity, x: alvo.x, lente: v.lentes && v.lentes.frente && v.lentes.frente.visible };
      o.luzes = luzes() - antes;
      G.tryToggleCar(); QA.tick(30);
      o.depois = { alcance: f.distance, sentado: G.VistaVeiculo.motoristas.de(v).raiz.visible, luzes: luzes() - antes };
      return o;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.vejo > 0.25, `me vejo em ${(r.vejo * 100).toFixed(0)} % dos raios`);
    assert.equal(r.semFreio, false); assert.equal(r.freio, true, 'freou sem luz de freio');
    assert.ok(r.farol.forca > 10 && r.farol.x > 3 && r.farol.lente, `farol: ${JSON.stringify(r.farol)}`);
    assert.equal(r.luzes, 0, 'nasceu luz'); assert.equal(r.depois.luzes, 0);
    assert.equal(r.depois.alcance, 11, 'o clarão da arma não voltou ao alcance dele');
    assert.equal(r.depois.sentado, false);
  });
  /* comandos = malhas do carro que a câmera desenha, de dia e de noite */
  it('de noite o carro dos outros acende dos dois lados, sem comando a mais e sem luz nova', async () => {
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, QA = window.QA, o = {};
      const S = window.__BR_takenCars = window.__BR_takenCars || new Set(), olho = new T.Vector3();
      const luzes = () => { let n = 0; MP.scene.traverse(l => { if (l.isLight && l.visible) n++; }); return n; };
      for (const nome of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR']) {
        const v = G.Car.vehicles.find(x => x.cfg.name === nome), i = G.Car.vehicles.indexOf(v);
        S.add(i); QA.tick(20);
        const le = (noite, x, vel = 8) => {
          v.remoteHint = { speed: vel, steer: 0, ttl: 0.35 };
          olho.set(x, 1, 0).applyQuaternion(v.group.quaternion).add(v.group.position);
          G.Car.farol(null, noite, olho); G.VistaVeiculo.ocupantes(1 / 60);
          const L = v.lentes || {}, acesa = m => !!m && m.visible;
          return { malhas: window.__estado(nome).split(',').length, frente: acesa(L.frente), tras: acesa(L.tras) };
        };
        const n0 = luzes(); o[nome] = { dia: [le(0, 12), le(0, -12)], noite: [le(1, 12), le(1, -12)], luz: luzes() - n0 };
        S.delete(i); QA.tick(5); const L = v.lentes;
        // o disco fica na ponta do carro, não no meio dele (o do buggy nascia no pé do para-brisa)
        const cx = new T.Box3();
        v.bodyRoot.traverse(m => { if (m.isMesh) { m.geometry.computeBoundingBox(); cx.union(m.geometry.boundingBox); } });
        const ponta = m => { if (!m) return null; m.geometry.computeBoundingBox(); return (m.geometry.boundingBox.min.x + m.geometry.boundingBox.max.x) / 2; };
        const pecas = []; v.bodyRoot.traverse(m => { if (/^(colunaFina|retrovisor)$/.test(m.name)) pecas.push(m.name + (m.visible ? ' à vista' : '')); });
        o[nome].pecas = pecas.sort().join();
        o[nome].ponta = [ponta(L.frente) / cx.max.x, ponta(L.tras) / cx.min.x];
        o[nome].apagou = !!L.frente && !!L.tras && !L.frente.visible && !L.tras.visible;
      }
      return o;
    });
    console.log('      ' + JSON.stringify(r));
    for (const n in r) {
      const { dia, noite, luz, apagou, ponta } = r[n];
      if (n === 'ESPORTIVO GT') assert.equal(r[n].pecas, 'colunaFina,colunaFina,retrovisor,retrovisor', 'as peças do piloto não casaram com o modelo, ou aparecem para quem está de fora');
      assert.ok(ponta.every(k => k > 0.75), `${n}: lanterna fora da ponta do carro: ${ponta}`);
      assert.ok(!dia.some(q => q.frente || q.tras), `${n}: farol aceso de dia`);
      assert.deepEqual(noite.map(q => [q.frente, q.tras]), [[true, false], [false, true]], `${n}: de frente e de trás`);
      noite.forEach((q, i) => assert.ok(q.malhas <= dia[i].malhas, `${n}: ${dia[i].malhas} → ${q.malhas} malhas`));
      assert.equal(luz, 0, 'nasceu luz'); assert.ok(apagou, `${n}: vago e aceso`);
    }
  });

  it('o convite de ENTRAR não aparece em cima de quem já está dirigindo', async () => {
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, QA = window.QA, T = window.__BR_takenCars = window.__BR_takenCars || new Set(), txt = () => (document.querySelector('#prompt').style.opacity === '0' ? '' : document.querySelector('#prompt').textContent);
      const v = G.Car.vehicles.find(x => x.cfg.name === 'BUGGY'), i = G.Car.vehicles.indexOf(v), p = v.group.position;
      MP.player.pos.set(p.x + 2.5, G.groundAt(p.x + 2.5, p.z, 999), p.z); QA.tick(10);
      const vago = txt(); T.add(i); QA.tick(10); const cheio = txt(); T.delete(i); QA.tick(10);
      return { vago, cheio, volta: txt() };
    });
    console.log('      ' + JSON.stringify(r));
    assert.match(r.vago, /BUGGY/); assert.doesNotMatch(r.cheio, /BUGGY/, 'convidou para um carro ocupado'); assert.match(r.volta, /BUGGY/);
  });

  /* Âncora: a grama DESENHADA, vista por uma câmera ortográfica cujo volume é o
     interior do carro. Qualquer pixel aceso é lâmina dentro da cabine. A altura é a
     do carro RODANDO, com a mola no fundo (o centro a 0,45 e 0,38 m do chão, medido
     em ondas a 40 km/h): parado no plano, nem sem o conserto a grama chegava ao piso. */
  for (const [nome, alto, piso] of [['BUGGY', 0.45, -0.32], ['ESPORTIVO GT', 0.38, -0.34]]) it(`${nome} no mato, com a mola no fundo: nenhuma lâmina atravessa o assoalho`, async () => {
    const r = await h.play((nome, alto, piso) => {
      const G = window.__game, MP = window.__MP, QA = window.QA, T = MP.THREE, R = MP.renderer, v = G.Car.vehicles.find(x => x.cfg.name === nome), g = v.group;
      const p = g.position; MP.player.pos.set(p.x + 2.5, G.groundAt(p.x + 2.5, p.z, 999), p.z); QA.tick(5);
      const alvo = new T.WebGLRenderTarget(240, 60), cor = new Uint8Array(240 * 60 * 4), grama = [];
      MP.scene.traverse(m => { if (m.material === G.Grass.material) grama.push(m); });
      /* da porta esquerda à direita (1,1 m), dos pés ao encosto, 45 cm acima do assoalho */
      const conta = () => {
        const cam = new T.OrthographicCamera(-0.8, 0.7, piso + 0.45, piso, 0, 1.1);
        cam.position.set(0, 0, -0.55).applyQuaternion(g.quaternion).add(p); cam.quaternion.copy(g.quaternion).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI)); cam.updateMatrixWorld(true);
        const vis = [], fundo = MP.scene.background, sh = R.shadowMap.autoUpdate;
        MP.scene.traverse(m => { if ((m.isMesh || m.isPoints || m.isLine || m.isSprite) && !grama.includes(m) && m.visible) { vis.push([m, m.layers.mask]); m.layers.disableAll(); } });
        MP.scene.background = null; R.shadowMap.autoUpdate = false;
        const cl = R.getClearColor(new T.Color()), al = R.getClearAlpha(); R.setClearColor(0, 0); R.setRenderTarget(alvo); R.clear(); R.render(MP.scene, cam);
        R.readRenderTargetPixels(alvo, 0, 0, 240, 60, cor); R.setRenderTarget(null); R.setClearColor(cl, al);
        MP.scene.background = fundo; R.shadowMap.autoUpdate = sh; vis.forEach(([m, k]) => { m.layers.mask = k; });
        let n = 0; for (let i = 3; i < cor.length; i += 4) if (cor[i]) n++; return n;
      };
      let fora = 0, dentro = 0, lugares = 0;
      const b = v.chassisBody;
      G.tryToggleCar(); QA.tick(60);
      const dirige = G.state.driving && G.Car.atual === v;
      for (let k = 0; k < 60 && lugares < 8; k++) {
        const a = k * 2.4, x = 30 + 7 * k * Math.cos(a), z = 30 + 7 * k * Math.sin(a);
        if (G.Car.pisos.pisoEm(x, z).nome !== 'grama') continue;
        b.position.set(x, G.heightAt(x, z) + 1.3, z); b.quaternion.set(0, 0, 0, 1); b.velocity.setZero(); b.angularVelocity.setZero(); QA.tick(70);
        lugares++; p.y = G.heightAt(p.x, p.z) + alto;
        G.Grass.update(p, p, 1); dentro += conta();                                          // como o jogo chama com alguém dirigindo
        G.Grass.update(new T.Vector3(p.x, p.y + 0.5, p.z), p, 1); fora += conta();           // e a pé, ao lado: prova que a sonda enxerga
      }
      G.tryToggleCar(); QA.tick(20);
      return { dirige, lugares, dentro, fora };
    }, nome, alto, piso);
    console.log(`      ${nome}, pixels de grama dentro da cabine: ` + JSON.stringify(r));
    assert.ok(r.dirige && r.lugares >= 5 && r.fora > 300, `sonda cega: ${JSON.stringify(r)}`);
    assert.ok(r.dentro < r.fora * 0.02, `${r.dentro} pixels de grama dentro do carro (sem o conserto, ${r.fora})`);
  });

  it('sem erro de página', () => assert.deepEqual(h.pageErrors, []));
});
