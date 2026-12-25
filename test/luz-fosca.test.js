/* ================================================================
   QA — O ATALHO DO FOSCO E A NUVEM POR TEXTURA NÃO MUDAM O QUADRO.

   js/luzpontual.js tira o especular de quem não reflete, e js/nuvens.js troca
   o ruído calculado por uma textura. Os dois existem para custar menos: a tela
   tem de continuar a mesma. A ÂNCORA é o próprio three: o mesmo quadro é
   desenhado com o shader dele, e a diferença é medida em pixel.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');
const { CHROME, bootGame } = require('./helpers/harness');
const Bots = require('../scripts/bots.js');
const { mulberry32 } = require('../server.js');

const PORT = 4182, SEMENTE = 424242;   // a semente do harness

/* quantos números o Math.random semeado deu até a primeira lâmina de grama sortear */
function contarAteAGrama() {
  const nativo = Math.random;
  let atual = nativo, semeado = false, n = 0;
  Object.defineProperty(Math, 'random', { configurable: true, get: () => atual, set(f) {
    if (f === nativo || semeado) { atual = f; return; }
    semeado = true;
    atual = () => {
      if (window.__ateAGrama === undefined) { if (/legacyConsume/.test(new Error().stack)) window.__ateAGrama = n; n++; }
      return f();
    };
  } });
}

describe('atalhos de shader contra o shader do three', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: PORT, viewport: { width: 960, height: 540 },
      query: '?tier=alto', initScripts: [contarAteAGrama] });
    await h.play(async () => {
      const { ORIGINAIS } = await import('/js/luzpontual.js');
      const G = window.__game, MP = window.__MP, R = MP.renderer, S = MP.scene, cam = MP.camera, C = MP.THREE.ShaderChunk;
      const gl = R.getContext();
      const quadro = () => {
        R.setRenderTarget(null); R.render(S, cam);
        const w = gl.drawingBufferWidth, a = gl.drawingBufferHeight, b = new Uint8Array(w * a * 4);
        gl.readPixels(0, 0, w, a, gl.RGBA, gl.UNSIGNED_BYTE, b);
        return { w, a, b };
      };
      window.__F = {
        quadro,
        pose: (x, z, alto, dx = 30) => { window.QA.reset(x, z); window.QA.tick(30); cam.position.y += alto; cam.lookAt(x + dx, cam.position.y - 4, z + 30); cam.updateMatrixWorld(true); MP.setTimeScale(0); },
        /* o shader original: todo trecho que js/luzpontual.js trocou volta ao
           texto do three (com o CSM), de uma vez */
        original: f => {
          const nomes = Object.keys(ORIGINAIS), a = nomes.map(n => C[n]);
          const trocou = nomes.length;
          nomes.forEach(n => { C[n] = ORIGINAIS[n]; });
          const ms = new Set(); S.traverse(o => { for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial) ms.add(m); });
          const k = new Map();
          for (const m of ms) { const o = m.customProgramCacheKey.bind(m); k.set(m, m.customProgramCacheKey); m.customProgramCacheKey = () => o() + '|orig'; m.needsUpdate = true; }
          const r = f();
          nomes.forEach((n, i) => { C[n] = a[i]; });
          for (const m of ms) { m.customProgramCacheKey = k.get(m); m.needsUpdate = true; }
          return { r, trocou, materiais: ms.size };
        },
        acender: () => {
          let luz = null; S.traverseVisible(o => { if (o.isPointLight && o.distance > 0 && !luz) luz = o; });
          const d = new MP.THREE.Vector3(); cam.getWorldDirection(d); d.multiplyScalar(4).add(cam.position);
          luz.parent.worldToLocal(d); luz.position.copy(d); luz.intensity = 60; luz.updateMatrixWorld(true);
        },
        semSombra: f => {
          const l = []; S.traverse(o => { if (o.isMesh && o.receiveShadow) { l.push(o); o.receiveShadow = false; } });
          const r = f(); l.forEach(o => { o.receiveShadow = true; }); return r;
        },
        dif: (p, q) => {
          const d = []; let soma = 0;
          for (let i = 0; i < p.b.length; i += 4) { const x = Math.max(Math.abs(p.b[i] - q.b[i]), Math.abs(p.b[i + 1] - q.b[i + 1]), Math.abs(p.b[i + 2] - q.b[i + 2])); d.push(x); soma += x; }
          d.sort((x, y) => x - y);
          return { media: +(soma / d.length).toFixed(2), p99: d[Math.floor(d.length * 0.99)] };
        },
        cidade: G.Structures.heliSpot,
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  // 'clarão': a luz do tiro acesa a 4 m, que é quando a pontual tem o que somar.
  // 'sombra': na rua, com a sombra da torre atravessada na vista. O sol passou a nascer atrás do morro (js/env.js), e a
  // sombra da manhã trocou de lado: a pose é o espelho da antiga, que ficou com 0,68 nível de sombra onde pede 4
  for (const pose of ['campo', 'cidade', 'clarão', 'sombra']) {
    it(`fosco (${pose}): o quadro é o do three, a menos de 2 níveis em média`, async t => {
      const r = await h.play(pose => {
        const F = window.__F, c = F.cidade;
        if (pose === 'campo') F.pose(30, 30, 0); else if (pose === 'sombra') F.pose(c.x - 6, c.z + 20, 0, -30); else F.pose(c.x, c.z, 0);
        if (pose === 'clarão') F.acender();
        const a = F.quadro(), b = F.quadro();
        const o = F.original(() => F.quadro());
        const claras = F.semSombra(() => F.quadro());
        return { sombra: F.dif(b, claras), ruido: F.dif(a, b), dif: F.dif(b, o.r), trocou: o.trocou, materiais: o.materiais };
      }, pose);
      t.diagnostic(JSON.stringify(r));
      assert.ok(r.trocou === 6 && r.materiais > 20, 'cenário: o shader original não chegou a ser desenhado');
      if (pose === 'sombra') assert.ok(r.sombra.media > 4, 'cenário: não há sombra na vista');
      assert.ok(r.dif.media > r.ruido.media, 'cenário: os dois caminhos deram o mesmo quadro bit a bit, então o atalho não está ligado');
      assert.ok(r.dif.media < 2, `o quadro mudou ${r.dif.media} níveis em média`);
      assert.ok(r.dif.p99 <= 10, `1 % dos pixels mudou mais de ${r.dif.p99} níveis`);
    });
  }

  it('nuvens: a mesma cobertura e o mesmo contraste do ruído calculado', async t => {
    const r = await h.play(() => {
      const F = window.__F, MP = window.__MP, S = MP.scene, cam = MP.camera;
      F.pose(30, 30, 40); cam.rotation.set(0.9, 2.2, 0, 'YXZ'); cam.updateMatrixWorld(true);
      let ceu; S.traverse(o => { if (o.material && o.material.uniforms && o.material.uniforms.cloudCoverage) ceu = o; });
      const m = ceu.material, novo = m.fragmentShader;
      const est = q => { let s = 0, s2 = 0, n = 0; for (let i = 0; i < q.b.length; i += 4) { const l = q.b[i] * 0.2126 + q.b[i + 1] * 0.7152 + q.b[i + 2] * 0.0722; s += l; s2 += l * l; n++; } return { media: s / n, dp: Math.sqrt(s2 / n - (s / n) ** 2) }; };
      const cob = m.uniforms.cloudCoverage.value;
      const pronta = F.quadro(), tex = est(pronta);
      // a pilha assada contra as 10 oitavas somadas por pixel, da mesma grade: o mesmo céu, pixel a pixel
      const oitavas = novo.replace(/pilha\( cloudUV/g, 'fbm( cloudUV');
      m.fragmentShader = oitavas; m.needsUpdate = true;
      const somada = F.quadro(), dif = { mudou: oitavas !== novo, max: 0, media: 0 };
      for (let i = 0; i < somada.b.length; i++) if (i % 4 < 3) { const d = Math.abs(somada.b[i] - pronta.b[i]); dif.max = Math.max(dif.max, d); dif.media += d / (somada.b.length * 0.75); }
      m.uniforms.cloudCoverage.value = 0; const limpo = est(F.quadro()); m.uniforms.cloudCoverage.value = cob;
      m.fragmentShader = oitavas.replace(/return texture2D\( uRuido[^;]*;/, `
        float a = hash( i ), b = hash( i + vec2( 1.0, 0.0 ) ), c = hash( i + vec2( 0.0, 1.0 ) ), d = hash( i + vec2( 1.0, 1.0 ) );
        f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y );`);
      const trocou = m.fragmentShader !== oitavas; m.needsUpdate = true;
      const calc = est(F.quadro());
      m.fragmentShader = novo; m.needsUpdate = true;
      return { tex, calc, limpo, trocou, dif };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.trocou && r.dif.mudou, 'cenário: o ruído calculado não voltou');
    assert.ok(r.dif.max <= 4 && r.dif.media < 0.6, `a nuvem assada mudou o céu: ${JSON.stringify(r.dif)}`);
    assert.ok(Math.abs(r.calc.dp - r.limpo.dp) + Math.abs(r.calc.media - r.limpo.media) > 1, 'cenário: não há nuvem na vista');
    assert.ok(Math.abs(r.tex.media - r.calc.media) < 4, `brilho do céu ${r.tex.media.toFixed(1)} contra ${r.calc.media.toFixed(1)}`);
    assert.ok(Math.abs(r.tex.dp - r.calc.dp) < 4, `contraste ${r.tex.dp.toFixed(1)} contra ${r.calc.dp.toFixed(1)}`);
  });

  it('chão: de perto o verde é sombra de grama com grão; de longe segue a cor da copa', async t => {
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, chao = G.terrainMesh;
      // o vértice de grama mais longe de areia e barranco: 3 x 3 vértices verdes em volta
      const P = chao.geometry.attributes.position, K = chao.geometry.attributes.color, lado = Math.round(Math.sqrt(P.count));
      const verde = i => K.getY(i) - Math.max(K.getX(i), K.getZ(i));
      let onde = -1, melhor = 0;
      for (let i = lado * 2; i < P.count - lado * 2; i++) {
        let v = 1; for (const d of [-lado - 1, -lado, -lado + 1, -1, 0, 1, lado - 1, lado, lado + 1]) v = Math.min(v, verde(i + d));
        if (v > melhor) { melhor = v; onde = i; }
      }
      const px = P.getX(onde), pz = P.getZ(onde);
      MP.setTimeScale(0);
      const l = []; MP.scene.traverse(o => { if (o.visible && o !== chao && (o.isMesh || o.isPoints || o.isSprite)) { l.push(o); o.visible = false; } });
      const c = new T.PerspectiveCamera(20, 1, 0.1, 500);
      const olhar = alto => {
        c.position.set(px, G.heightAt(px, pz) + alto, pz); c.lookAt(px, -50, pz + 0.001); c.updateMatrixWorld(true);
        const R = MP.renderer, gl = R.getContext(); R.setRenderTarget(null); R.render(MP.scene, c);
        const w = gl.drawingBufferWidth, a = gl.drawingBufferHeight, b = new Uint8Array(200 * 200 * 4);
        gl.readPixels((w - 200) >> 1, (a - 200) >> 1, 200, 200, gl.RGBA, gl.UNSIGNED_BYTE, b);
        let s = 0, s2 = 0; const n = b.length / 4;
        for (let i = 0; i < b.length; i += 4) { const v = b[i] * 0.2126 + b[i + 1] * 0.7152 + b[i + 2] * 0.0722; s += v; s2 += v * v; }
        return { luz: +(s / n).toFixed(1), dp: +Math.sqrt(s2 / n - (s / n) ** 2).toFixed(2) };
      };
      const r = { perto: olhar(5), longe: olhar(90) };
      l.forEach(o => { o.visible = true; });
      return { ...r, melhor };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.melhor > 0.1, 'cenário: não achei um pedaço de grama');
    assert.ok(r.perto.luz < r.longe.luz * 0.8, `debaixo da grama devia ser sombra: ${r.perto.luz} contra ${r.longe.luz}`);
    assert.ok(r.perto.dp > r.perto.luz * 0.06, `chão liso de perto: desvio ${r.perto.dp} em ${r.perto.luz}`);
  });

  it('ambiente: o metal reflete céu em cima e chão embaixo, e não um estúdio cinza', async t => {
    const r = await h.play(() => {
      const MP = window.__MP, T = MP.THREE, R = MP.renderer;
      const s = new T.Scene(); s.environment = MP.scene.environment;
      s.add(new T.Mesh(new T.SphereGeometry(1, 32, 16), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 1 })));
      const c = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10); c.position.z = 4;
      const rt = new T.WebGLRenderTarget(64, 64, { type: T.FloatType }), b = new Float32Array(64 * 64 * 4);
      R.setRenderTarget(rt); R.render(s, c); R.readRenderTargetPixels(rt, 0, 0, 64, 64, b); R.setRenderTarget(null);
      const px = y => { const i = (y * 64 + 32) * 4; return [b[i], b[i + 1], b[i + 2]].map(v => +v.toFixed(3)); };
      return { cima: px(58), baixo: px(5) };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.cima[2] > r.cima[0] * 1.2, `em cima devia vir azul do céu: ${r.cima}`);
    assert.ok(r.baixo[0] > r.baixo[2] * 1.2, `embaixo devia vir a cor da terra: ${r.baixo}`);
  });

  /* O estúdio antigo gastava 236 números do sorteio antes da grama, das flores, dos
     inimigos e dos bichos. A régua é a CONTA: a grama começa no número 992, medido com
     o estúdio (48e13fc^) e com o céu.

     As casas dos três primeiros inimigos, sozinhas, não servem. Elas mudam com o RELEVO:
     o laço das flores sorteia de novo na ladeira, e a estrada (6c3cb81) tirou 3.648
     sorteios dele. E não veem um número a menos no ambiente: o laço anda de 2 em 2 ou de
     5 em 5, e duas voltas desencontradas caem na mesma casa em poucos passos (com 235, a
     grama começa em 991 e os inimigos nascem no mesmo lugar). Por isso o lugar esperado
     sai da semente: as flores começam no 1.588.130 e sobram 10.427 até o primeiro
     inimigo. Com o chão de antes da estrada refeito da semente, as mesmas duas contas dão
     as casas que este caso guardava: [282,01; 67,33], [293,88; −40,17], [−28,02; −359,70].

     O MORRO (js/favela.js) subiu o relevo, e as flores e os inimigos passaram a decidir
     pelo de ANTES dele (`heightAt.antesDaFavela`), para a sorte não andar. Este caso refazia a
     conta com o relevo novo e esperava outras casas; o jogo dava as mesmas de antes do
     morro, os 28 e os bichos, nas sementes 424242, 7 e 1234. Agora confere os 28, com a
     ronda de cada um: os doze do mapa e os dezesseis de posto, que gastam conforme o que
     são. A guarnição e o chefe nascem depois deles, sem tirar número nenhum. */
  const ATE_A_GRAMA = 992, ATE_AS_FLORES = 1588130, ATE_O_INIMIGO = 10427, GASTA = { soldado: 372, robo: 380, executivo: 328 };
  it('trocar o ambiente não mudou o mundo: os inimigos nascem onde a semente manda', async t => {
    const { grama, lista } = await h.play(() => { const f = p => [+p.x.toFixed(2), +p.z.toFixed(2)]; return { grama: window.__ateAGrama, lista: window.__game.Enemies.list.map(e => ({ lugar: [f(e.home), ...e.waypoints.map(f)], novo: !!(e.plan && e.plan.mente) })) }; });
    assert.equal(grama, ATE_A_GRAMA, 'o que nasce antes da grama gastou outra quantidade de sorteios: o mundo de toda semente anda');
    const { CFG } = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'config.js')).href);
    const T = await Bots.createBotTerrain(SEMENTE), sorteio = mulberry32(SEMENTE);
    const rand = (a, b) => a + sorteio() * (b - a), gastar = n => { while (n-- > 0) sorteio(); };
    gastar(ATE_AS_FLORES);
    const lim = CFG.WORLD_SIZE * 0.45, antes = T.heightAt.antesDaFavela;
    for (let n = 0, i = 0; n < CFG.FLOWER_COUNT && i < CFG.FLOWER_COUNT * 8; i++) {   // o laço das flores do game.js
      const x = rand(-lim, lim), z = rand(-lim, lim);
      if (T.slopeAt(x, z, antes) > 0.4 || antes(x, z) < 0.9 || T.biomeAt(x, z) < -0.12 || T.simplex.noise(x * 0.01 - 200, z * 0.01 + 140) < 0.18) continue;
      gastar(3); n++;                                                                 // giro, tamanho e cor
    }
    gastar(ATE_O_INIMIGO - GASTA.soldado);
    const { plano } = (await Bots.createBotSolids(SEMENTE, T)).mundo, postos = plano.campsNexus.concat(...plano.bases.map(b => b.guardas));
    const sorteia = () => {
      for (;;) {                                                                      // o randomSpawn do js/enemies.js (o jogador está na origem)
        const a = rand(0, Math.PI * 2), r = rand(70, CFG.WORLD_SIZE * 0.42), x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (T.slopeAt(x, z, antes) < 0.5 && antes(x, z) > T.WATER_LEVEL + 0.8) return { x, z };
      }
    };
    const f = p => [+p.x.toFixed(2), +p.z.toFixed(2)], daSemente = Array.from({ length: CFG.ENEMY_COUNT + postos.length }, (_, i) => {
      const posto = postos[i - CFG.ENEMY_COUNT];
      gastar(posto ? (posto.suit ? GASTA.executivo : GASTA.soldado) : i % 4 === 3 ? GASTA.robo : GASTA.soldado);
      const casa = posto || sorteia(), perto = posto ? [2.5, 5] : [9, 17];
      return [f(casa), ...[0, 1, 2, 3].map(k => { const a = k / 4 * Math.PI * 2 + rand(0, 0.6); return f({ x: casa.x + Math.cos(a) * rand(...perto), z: casa.z + Math.sin(a) * rand(...perto) }); })];
    });
    t.diagnostic(`a grama começa no sorteio ${grama}; ${lista.length} na lista, casas ${JSON.stringify(lista.slice(0, 3).map(e => e.lugar[0]))}`);
    assert.equal(daSemente.length, 28); assert.deepEqual(lista.slice(0, 28).map(e => e.lugar), daSemente);
    assert.ok(lista.length > 28 && lista.slice(28).every(e => e.novo), 'alguém da guarnição entrou na frente dos que já existiam');
  });
});
