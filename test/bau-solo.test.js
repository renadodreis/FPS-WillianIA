/* ================================================================
   O BAÚ DO SOLO, no jogo de verdade: em cima do chão que a tela mostra, em dois
   comandos de desenho, com o ouro à vista ao abrir, e sem tirar nada da bolsa de
   quem aperta E duas vezes. Porta 29068.

   Réguas: o chão é a MALHA desenhada (raio para baixo em toda a cena, não a
   lista de pavimentos de js/chestmodel.js); os comandos são os que o renderer
   conta; a bolsa é o inventário; o lugar é o de bausDoSolo (test/helpers), que
   test/baus.test.js mede em 400 sementes.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos, bausDoSolo } = require('./helpers/piso-node');

describe('Baú do solo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 29068, online: false });
    await h.play(async () => {
      const G = window.QA.G, Q = window.QA, P = Q.MP.player;
      if (G.Car.ready) await G.Car.ready;
      for (const l of [G.Enemies.list, G.Skeletons.list, G.Night.list]) for (const e of l) { e.alive = false; if (e.group) e.group.visible = false; e.respawnT = 1e9; }
      window.B = {
        tecla: (tipo) => window.dispatchEvent(new KeyboardEvent(tipo, { code: 'KeyE', key: 'e', bubbles: true })),
        bolsa: () => [G.inventory.medkits, G.inventory.nades, G.inventory.meat],
        prompt: () => (document.getElementById('prompt').style.opacity === '1' ? document.getElementById('prompt').textContent.trim() : ''),
        msg: () => document.getElementById('centerMsg').textContent,
        /* ao lado do baú da praça do spawn, longe de carro e de atração */
        ir: (dy = 0) => { const s = window.B.bau; P.pos.set(s.x + 1.1, s.mesh.position.y + dy, s.z + 0.6); P.vel.set(0, 0, 0); },
        /* segura E por `seg` segundos de jogo, sem deixar a física levar o jogador */
        segurar: (seg, dy = 0) => { window.B.tecla('keydown'); for (let i = 0, n = Math.round(seg * 60); i < n; i++) { window.B.ir(dy); Q.tick(1); } window.B.tecla('keyup'); window.B.ir(dy); Q.tick(1); },
      };
      window.B.bau = G.Structures.chestSpots.find(s => Math.hypot(s.x - 5, s.z - 0.5) < 3);
      Q.reset(window.B.bau.x + 1.1, window.B.bau.z + 0.6); Q.tick(30);
    });
  });
  after(async () => { if (h) await h.close(); });

  it('todo baú assenta no chão desenhado: nem enterrado na calçada, nem no ar', async () => {
    const r = await h.play(() => {
      const MP = window.__MP, T = MP.THREE, S = window.QA.G.Structures.chestSpots, baus = new Set(S.map(s => s.mesh)), alvos = [];
      MP.scene.updateMatrixWorld(true);
      MP.scene.traverse(o => {
        if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) return;
        for (let p = o; p; p = p.parent) if (!p.visible || baus.has(p)) return;
        if (o.material.transparent || /facho|agua|sky|ceu/i.test(o.name)) return;
        alvos.push(o);
      });
      const r = new T.Raycaster(), v = new T.Vector3(), out = []; r.far = 3;
      for (const s of S) {
        // as quatro quinas do fundo, levadas ao mundo pela matriz do próprio baú
        const quinas = [[0.44, 0.29], [-0.44, 0.29], [0.44, -0.29], [-0.44, -0.29]].map(([x, z]) => {
          v.set(x, 0, z).applyMatrix4(s.mesh.matrixWorld); const y = v.y;
          r.set(v.clone().setY(y + 1.2), new T.Vector3(0, -1, 0));
          const b = r.intersectObjects(alvos, false)[0]; return b ? +(b.point.y - y).toFixed(3) : null;
        });
        out.push({ x: +s.x.toFixed(0), z: +s.z.toFixed(0), quinas });
      }
      return out;
    });
    const piores = r.map(b => [Math.max(...b.quinas.map(q => Math.abs(q ?? 9))), b]).sort((a, b) => b[0] - a[0]);
    console.log(`      ${r.length} baús; pior quina a ${piores[0][0]} m do chão desenhado (${JSON.stringify(piores[0][1])})`);
    assert.ok(r.length >= 10, 'cenário: poucos baús');
    assert.ok(piores[0][0] <= 0.1, `quina a ${piores[0][0]} m do chão que se vê: ${JSON.stringify(piores.slice(0, 3))}`);
  });

  it('um baú custa dois comandos de desenho (eram oito)', async () => {
    const r = await h.play(() => {
      const MP = window.__MP, T = MP.THREE, R = MP.renderer, cena = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, 0.1, 20);
      const { group, loot, glow } = window.__game.buildChest(); cena.add(group); cam.position.set(1.4, 1.5, 1.8); cam.lookAt(0, 0.3, 0);
      const alvo = new T.WebGLRenderTarget(64, 64), antes = R.getRenderTarget(), auto = R.info.autoReset;
      const conta = () => { R.info.autoReset = false; R.info.reset(); R.setRenderTarget(alvo); R.render(cena, cam); R.setRenderTarget(antes); R.info.autoReset = auto; return [R.info.render.calls, R.info.render.triangles]; };
      const cheio = conta(); loot.visible = false; glow.emissiveIntensity = 0.12; const vazio = conta();
      let sombra = 0; group.traverse(o => { if (o.isMesh && o.castShadow) sombra++; });
      return { cheio, vazio, sombra };
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.cheio[0], 2); assert.equal(r.vazio[0], 2); assert.ok(r.sombra <= 2);
    assert.ok(r.vazio[1] < r.cheio[1], 'a pilha não some do baú saqueado');
  });

  it('ao abrir, a tampa sobe com o ouro dentro, e só depois ele some', async () => {
    const r = await h.play(() => {
      const G = window.QA.G, Q = window.QA, s = window.B.bau, foto = () => [+s.arte.lid.rotation.x.toFixed(2), s.arte.loot.visible];
      G.inventory.medkits = G.inventory.nades = G.inventory.meat = 0;
      window.B.ir(); Q.tick(2); const aviso = window.B.prompt(), fechado = foto();
      window.B.tecla('keydown'); window.B.tecla('keyup');
      const passos = []; for (let i = 0; i < 72; i++) { window.B.ir(); Q.tick(1); passos.push(foto()); }
      return { aviso, fechado, passos };
    });
    const aberto = r.passos.filter(([a, ouro]) => a <= -1 && ouro).length, fim = r.passos[r.passos.length - 1];
    console.log(`      aviso "${r.aviso}"; ${aberto} quadros de tampa aberta com ouro; no fim ${fim}`);
    assert.match(r.aviso, /ABRIR BAÚ/); assert.deepEqual(r.fechado, [0, true]);
    assert.ok(aberto >= 15, `o ouro aparece por ${aberto} quadros com a tampa aberta`);
    assert.deepEqual(fim, [-1.15, false], 'saqueado, ele ainda parece cheio');
  });

  it('quem abre e segura, ou aperta E de novo, não perde nada; guardar é segurar 0,6 s', async () => {
    const r = await h.play(() => {
      const G = window.QA.G, Q = window.QA, I = G.inventory, s = window.B.bau, out = {};
      G.Interact.recomecar();
      I.medkits = I.medkitsMax; I.nades = I.nadesMax; I.meat = 2; window.B.ir(); Q.tick(2);
      const antes = window.B.bolsa();
      window.B.segurar(1.5); out.seguroAbrindo = window.B.bolsa().map((n, i) => n - antes[i]); out.abriu = !s.cheio;
      window.B.ir(); Q.tick(2); out.aviso = window.B.prompt();
      const b0 = window.B.bolsa(); G.Tela.limpar();
      window.B.tecla('keydown'); window.B.tecla('keyup'); window.B.ir(); Q.tick(1); out.toque = window.B.bolsa().map((n, i) => n - b0[i]); out.msg = window.B.msg();
      window.B.segurar(0.3); out.meio = window.B.bolsa().map((n, i) => n - b0[i]);
      window.B.segurar(0.8); out.guardou = window.B.bolsa(); out.b0 = b0;
      window.B.ir(); Q.tick(2); out.aviso2 = window.B.prompt();
      window.B.tecla('keydown'); window.B.tecla('keyup'); window.B.ir(); Q.tick(1); out.voltou = window.B.bolsa();
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.abriu, 'cenário: o baú não abriu');
    for (const [nome, d] of [['abrir segurando E', r.seguroAbrindo], ['o segundo toque', r.toque], ['segurar 0,3 s', r.meio]])
      assert.ok(d.every(n => n >= 0), `${nome} tirou itens da bolsa: ${d}`);
    assert.match(r.aviso, /GUARDAR ITENS/); assert.match(r.msg, /^Baú: segure/);
    assert.deepEqual(r.guardou, [1, 1, 0], 'segurar não guardou o que sobra');
    assert.match(r.aviso2, /PEGAR O QUE GUARDEI/); assert.deepEqual(r.voltou, r.b0, 'o que foi guardado não voltou inteiro');
  });

  it('de um andar acima o baú não responde', async () => {
    const r = await h.play(() => {
      const Q = window.QA; window.QA.G.Interact.recomecar();
      window.B.ir(); Q.tick(1); const perto = window.B.prompt();
      window.B.ir(3.4); Q.tick(1); const alto = window.B.prompt();
      window.B.tecla('keydown'); window.B.tecla('keyup'); window.B.ir(3.4); Q.tick(1);
      return { perto, alto, cheio: window.B.bau.cheio };
    });
    assert.match(r.perto, /ABRIR BAÚ/); assert.ok(!/BAÚ|GUARDAR/.test(r.alto), `3,4 m acima ele oferece "${r.alto}"`); assert.ok(r.cheio, 'abriu de um andar acima');
  });
});

/* Na 242 o baú de uma base caía 17 cm debaixo d'água e na 325 dentro de uma pedra:
   são as duas em que ele sai do lugar marcado */
describe('Baú do solo: o lugar medido em Node é o do jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  for (const semente of [424242, 242, 325]) it(`semente ${semente}`, async () => {
    const espero = await bausDoSolo(await mundoComPisos(semente)), h = await bootGame({ port: 29068, online: false, worldSeed: String(semente) });
    try {
      const tem = await h.play(() => window.__game.Structures.chestSpots.map(s => ({ x: s.x, y: s.mesh.position.y, z: s.z })));
      const erro = espero.map((b, i) => Math.hypot(tem[i].x - b.x, tem[i].z - b.z)), saiu = espero.filter(b => b.andou > 1).map(b => `${b.key} ${b.andou} m`);
      console.log(`      ${tem.length} baús; o mais longe da conta a ${Math.max(...erro).toFixed(3)} m; saíram do lugar marcado: ${saiu.join(', ') || 'nenhum'}`);
      assert.equal(tem.length, espero.length); assert.ok(Math.max(...erro) < 0.05, JSON.stringify(erro));
      if (semente !== 424242) assert.equal(saiu.length, 1, 'cenário: nenhum baú precisou sair do lugar marcado');
    } finally { await h.close(); }
  });
});
