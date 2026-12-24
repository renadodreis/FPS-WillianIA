/* ================================================================
   QA — o cenário em poucos comandos, SÓ em VR (js/lotecena.js e o tapete do
   js/grass.js).

   No Quest quem falta é processador: ~0,027 ms por comando de desenho, e o
   cenário eram 200 a 380 por quadro nos dois olhos. O que não pode mudar é a
   IMAGEM. A régua daqui é o pixel: o mesmo quadro, com o mundo parado, pelos
   dois caminhos — peças soltas (o de sempre) e lote — na MESMA sessão. A
   âncora é independente: quem desenha as peças soltas é o three, sem uma linha
   dos dois módulos.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

describe('cenário em poucos comandos (VR)', { timeout: 300000 }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 27720 });
    await h.play(() => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, R = MP.renderer, S = MP.scene || G.scene;
      const espera = ms => new Promise(f => setTimeout(f, ms));
      G.player.invulnUntil = Infinity;
      const gl = R.getContext(), orig = R.render.bind(R), direto = R.renderBufferDirect;
      let pedido = null, conta = null;
      R.render = (s, c) => {
        orig(s, c);
        if (!pedido || s !== S) return;
        const w = gl.drawingBufferWidth, a = gl.drawingBufferHeight, b = new Uint8Array(w * a * 4);
        gl.readPixels(0, 0, w, a, gl.RGBA, gl.UNSIGNED_BYTE, b);
        const f = pedido; pedido = null; f({ w, a, b });
      };
      R.renderBufferDirect = function (cam, s, geo, mat, o) {
        const n0 = R.info.render.calls;
        direto.apply(this, arguments);
        if (conta) conta.push([o, R.info.render.calls - n0]);
      };
      const quadro = async () => { await espera(400); return new Promise(f => { pedido = f; }); };
      const difere = (p, q, lim = 8) => {       // fração de pixels que mudou, e o viés
        let n = 0, vies = 0;
        for (let i = 0; i < p.b.length; i += 4) {
          let m = 0;
          for (let k = 0; k < 3; k++) { const d = q.b[i + k] - p.b[i + k]; vies += d; m = Math.max(m, Math.abs(d)); }
          if (m > lim) n++;
        }
        return { fracao: n / (p.b.length / 4), vies: vies / (p.b.length / 4 * 3) };
      };
      const vai = async (x, z, yaw = 0) => {
        MP.setTimeScale(1);
        G.player.pos.set(x, G.groundAt(x, z, 999) + 1, z); G.player.vel.set(0, 0, 0);
        const q = new T.Quaternion().setFromEuler(new T.Euler(-0.05, yaw, 0, 'YXZ'));
        window.__xrEmulado.quaternion.set(q.x, q.y, q.z, q.w);
        await espera(1500);
        for (let i = 0; i < 200 && G.Grass.pendentes; i++) await espera(50);
        await espera(300);
      };
      /* comandos do quadro que NÃO são de personagem nem do que está preso ao jogador */
      const comandos = async () => {
        conta = []; await quadro(); conta = []; const n0 = R.info.render.frame; await quadro();
        const l = conta, quadros = R.info.render.frame - n0; conta = null;
        const doJogador = o => { for (let n = o; n; n = n.parent) if (n === G.XR.rig || n.isCamera) return true; return false; };
        const pesa = f => l.filter(([o]) => f(o)).reduce((t, [, c]) => t + c, 0) / quadros;
        const pessoa = o => o.isSkinnedMesh || doJogador(o);
        return { cenario: pesa(o => !pessoa(o)), grama: pesa(o => o.material && o.material.uniforms && o.material.uniforms.uPatchRadius) };
      };
      const lados = (grama, lote) => { G.Grass.debugTapete(grama); G.LoteCena.debugLote(lote); };
      window.__c = { G, MP, T, S, R, quadro, difere, vai, comandos, lados, espera };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('a imagem é a mesma: grama e peças, pixel a pixel, com o mundo parado', async () => {
    const r = await h.play(async () => {
      const { G, MP, quadro, difere, vai, lados, espera } = window.__c, saida = {};
      for (const [nome, p] of Object.entries({ inicio: [0, 4, 0], canhao: [-250, 352, 0], cama: [-13, 182, 0], castelo: [262, -215, -0.4] })) {
        await vai(...p); MP.setTimeScale(0);
        G.XR.rig.traverse(o => { if (/^xrHud/.test(o.name)) o.layers.mask = 1 << 25; });
        await espera(300);   // sem o HUD: o aviso muda sozinho
        lados(false, false); const solto = await quadro(), nulo = await quadro();
        lados(true, false); const grama = await quadro();
        lados(false, true); const lote = await quadro();
        lados(true, true);
        saida[nome] = { nulo: difere(solto, nulo), grama: difere(solto, grama), lote: difere(solto, lote) };
      }
      MP.setTimeScale(1);
      return saida;
    });
    for (const [pose, m] of Object.entries(r)) {
      assert.ok(m.nulo.fracao < 0.003, `${pose}: o mundo não parou (${JSON.stringify(m.nulo)}) — o A/B não vale`);
      // a borda serrilhada da lâmina muda de lado por arredondamento; o desenho, não
      assert.ok(m.grama.fracao < 0.012, `${pose}: a grama mudou em ${(m.grama.fracao * 100).toFixed(2)} % dos pixels`);
      assert.ok(Math.abs(m.grama.vies) < 0.05, `${pose}: a grama ficou mais clara ou mais escura: ${m.grama.vies}`);
      assert.ok(m.lote.fracao < 0.003, `${pose}: as peças mudaram em ${(m.lote.fracao * 100).toFixed(2)} % dos pixels`);
    }
  });

  it('ANTI-WALLHACK: a grama cobre um corpo agachado igual, pelos dois caminhos', async () => {
    const r = await h.play(async () => {
      const { G, MP, T, S, quadro, vai, lados, espera } = window.__c, saida = [];
      await vai(-90, 380, 0); MP.setTimeScale(0);
      const alvo = new T.Mesh(new T.BoxGeometry(0.6, 1.0, 0.4), new T.MeshBasicMaterial({ color: 0xff00ff, fog: false, toneMapped: false }));
      S.add(alvo);
      const magenta = q => { let n = 0; for (let i = 0; i < q.b.length; i += 4) if (q.b[i] > 200 && q.b[i + 1] < 60 && q.b[i + 2] > 200) n++; return n; };
      for (const d of [5, 8, 12]) {
        const x = G.player.pos.x, z = G.player.pos.z - d;
        alvo.position.set(x, G.groundAt(x, z, 999) + 0.5, z);
        lados(false, true); await espera(200); const solto = magenta(await quadro());
        lados(true, true); await espera(200); const tapete = magenta(await quadro());
        G.Grass.material.visible = false; lados(false, true); const nu = magenta(await quadro());
        G.Grass.material.visible = true; lados(true, true);
        saida.push({ d, solto, tapete, nu });
      }
      S.remove(alvo); MP.setTimeScale(1);
      return saida;
    });
    for (const c of r) {
      assert.ok(c.nu > 60 && c.solto < c.nu * 0.97, `a ${c.d} m a grama não cobre nada, o caso não mede: ${JSON.stringify(c)}`);
      assert.ok(Math.abs(c.tapete - c.solto) <= Math.max(6, c.nu * 0.02), `a ${c.d} m a cobertura mudou: ${JSON.stringify(c)}`);
    }
  });

  it('comandos: a grama cabe em 6 nos dois olhos, e o cenário em 150, nas quatro direções', async () => {
    const r = await h.play(async () => {
      const { vai, comandos, lados } = window.__c, saida = [];
      for (const [lugar, x, z] of [['inicio', 0, 4], ['canhao', -90, 380]])
        for (let k = 0; k < 4; k++) { await vai(x, z, k * Math.PI / 2); saida.push({ lugar, k, ...await comandos() }); }
      lados(false, false); saida.push({ lugar: 'solto', ...await comandos() }); lados(true, true);
      return saida;
    });
    const solto = r.pop();
    assert.ok(solto.grama > 90, `a contagem não vê a grama solta (${solto.grama})`);
    for (const c of r) {
      assert.ok(c.grama > 0 && c.grama <= 6, `${c.lugar}/${c.k}: grama em ${c.grama} comandos`);
      assert.ok(c.cenario <= 150, `${c.lugar}/${c.k}: cenário em ${c.cenario} comandos`);
    }
  });

  it('a grama entra na fila depois de todo sólido e antes do chão, esteja a origem do mundo onde estiver', async t => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, R = MP.renderer, { vai } = window.__c, F = G.Structures.heliSpot, saida = [];
      for (const [x, z] of [[F.x + 34, F.z + 34], [0, 4]]) for (let k = 0; k < 4; k++) {
        await vai(x, z, k * Math.PI / 2 + Math.PI / 4);
        const fila = [], d = R.renderBufferDirect, f0 = R.info.render.frame;
        let olho = null;
        R.renderBufferDirect = function (cam, cena, geo, mat, o) {
          if (R.info.render.frame === f0 + 1 && cena && !mat.isMeshDepthMaterial && !mat.transparent) { olho ||= cam; if (cam === olho) fila.push(o === G.terrainMesh ? 'chao' : o.name === 'tapeteDeGrama' ? 'grama' : o.isSky ? 'ceu' : 'solido'); }
          return d.apply(this, arguments);
        };
        while (R.info.render.frame < f0 + 3) await new Promise(f => setTimeout(f, 5));
        R.renderBufferDirect = d;
        const g = fila.indexOf('grama');
        saida.push({ solidos: fila.filter(n => n === 'solido').length, depois: g < 0 ? -1 : fila.slice(g).filter(n => n === 'solido').length, chaoAntes: fila.indexOf('chao') < g });
      }
      return saida;
    });
    t.diagnostic(JSON.stringify(r));
    for (const c of r) {
      assert.ok(c.solidos > 10 && c.depois >= 0, 'sem sólido ou sem grama no quadro: o caso não mede');
      assert.equal(c.depois, 0, `${c.depois} de ${c.solidos} sólidos desenhados DEPOIS da grama que eles tapam`);
      assert.equal(c.chaoAntes, false, 'o chão saiu antes da grama que o tapa');
    }
  });

  it('a peça viva continua viva: brilho, movimento e sumiço chegam ao lote no quadro seguinte', async () => {
    const r = await h.play(async () => {
      const { G, S, vai, espera } = window.__c;
      await vai(-250, 352, 0);
      const acha = f => { for (const l of G.LoteCena.lotes) for (const p of l.partes) if (f(p.o)) return { l, p }; return null; };
      const le = ({ l, p }) => ({ cor: [...l.dados.slice(p.d + 12, p.d + 20)], x: l.dados[p.d + 3], vis: p.vis, fora: p.fora, camada: p.o.layers.mask });
      const aro = acha(o => o.geometry.type === 'TorusGeometry' && o.parent === S && o.geometry.parameters.radius === 2.6);
      const antes = le(aro), m = aro.p.o.material, i0 = m.emissiveIntensity;
      m.emissiveIntensity = i0 + 1; aro.p.o.position.x += 3; await espera(200); const mexido = le(aro);
      aro.p.o.visible = false; await espera(200); const sumido = le(aro);
      aro.p.o.visible = true; m.transparent = true; await espera(200); const solto = le(aro);
      m.transparent = false; m.emissiveIntensity = i0; aro.p.o.position.x -= 3;
      return { antes, mexido, sumido, solto };
    });
    assert.ok(r.antes.vis && !r.antes.fora && r.antes.camada !== 1, `o aro não está no lote: ${JSON.stringify(r.antes)}`);
    assert.ok(r.mexido.cor[4] > r.antes.cor[4] + 0.05, 'o brilho do aro não chegou');
    assert.ok(Math.abs(r.mexido.x - r.antes.x - 3) < 1e-3, 'o movimento não chegou');
    assert.equal(r.sumido.vis, false, 'peça escondida continuou desenhada');
    assert.ok(r.solto.fora && r.solto.camada === 1, 'peça que ficou transparente não voltou a se desenhar sozinha');
  });

  it('sair do headset devolve tudo: nenhuma peça fora da camada 0, nenhum lote na tela', async () => {
    const r = await h.play(async () => {
      const { G, MP, R, S, espera } = window.__c;
      const presas = () => { let n = 0; S.traverse(o => { if (o.layers.mask === 1 << 20) n++; }); return n; };
      const dentro = presas();
      await G.XR.exit(); await espera(1500);
      R.setRenderTarget(null); R.render(S, MP.camera);   // no harness o pós não desenha: um quadro de monitor à mão
      let lotes = 0; S.traverseVisible(o => { if (o.isMesh && /loteCena|tapeteDeGrama/.test(o.name)) lotes++; });
      return { dentro, fora: presas(), lotes, presenting: G.XR.presenting };
    });
    assert.equal(r.presenting, false);
    assert.ok(r.dentro > 200, `a sessão não pôs as peças no lote (${r.dentro})`);
    assert.deepEqual({ fora: r.fora, lotes: r.lotes }, { fora: 0, lotes: 0 });
  });
});
