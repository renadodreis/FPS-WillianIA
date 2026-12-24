/* ================================================================
   QA — AS CONFIGURAÇÕES DO APP, DENTRO DO HEADSET.

   A tela de CONFIGURAÇÕES é DOM e não existe na sessão imersiva: em VR não
   havia como mexer em volume, sombra, ping, na força da vinheta nem na
   resolução. Aqui o jogador APONTA e APERTA (runtime emulado, sem chamar o
   módulo), e o que se lê é o EFEITO: o ganho gravado, o renderer, a camada que
   o three pediu ao navegador, o texto pintado no pulso.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const PORT = 4180;

/* Antes de qualquer script: o que o canvas escreve, e a escala que o three
   REALMENTE pede ao criar a camada da sessão. */
const ESPIAO = `(() => {
  window.__escrito = [];
  const orig = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (t, ...r) {
    /* só o canvas do PULSO (512 × 384): a aba SALA do menu escreve a mesma palavra */
    if (this.canvas.width === 512 && this.canvas.height === 384) window.__escrito.push(String(t));
    return orig.call(this, t, ...r);
  };
  window.__escalas = [];
  const Real = window.XRWebGLLayer;
  window.XRWebGLLayer = new Proxy(Real, { construct(alvo, args) {
    window.__escalas.push((args[2] || {}).framebufferScaleFactor);
    return Reflect.construct(alvo, args);
  } });
})();`;

describe('configurações do app no painel de VR', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: PORT, initScripts: [ESPIAO] });
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A;
      const estado = () => G.XRUI.estado();
      const linha = id => (estado().linhas || []).find(l => l.id === id) || null;
      const apontar = alvo => {
        const c = window.__xrEmulado.controllers.right, rig = G.XR.rig;
        rig.updateWorldMatrix(true, false); MP.camera.updateWorldMatrix(true, false);
        const mao = MP.camera.getWorldPosition(new T.Vector3()).add(new T.Vector3(0.1, -0.3, 0));
        const q = new T.Quaternion().setFromRotationMatrix(
          new T.Matrix4().lookAt(mao, new T.Vector3(...alvo), new T.Vector3(0, 1, 0)));
        q.premultiply(rig.getWorldQuaternion(new T.Quaternion()).invert());
        rig.worldToLocal(mao);
        c.position.set(mao.x, mao.y, mao.z); c.quaternion.set(q.x, q.y, q.z, q.w);
      };
      const toque = async (botao) => {
        A.botao('right', botao, 1); await A.espera(150);
        A.botao('right', botao, 0); await A.espera(200);
      };
      window.__T = {
        estado, linha,
        usar: async (id, onde = 'centro') => {
          const l = linha(id);
          if (!l) throw new Error(`sem a linha ${id}: ${(estado().linhas || []).map(x => x.id)}`);
          apontar(l[onde]); await A.espera(220); await toque('trigger');
        },
        menu: () => toque('thumbstick'),
        app: () => JSON.parse(localStorage.getItem('callofai_cfg') || '{}'),
        vr: () => JSON.parse(localStorage.getItem('callofai_vr') || '{}'),
      };
      await A.espera(800);
    });
  });
  after(async () => { if (h) await h.close(); });

  it('na SALA o pulso não inventa relógio nem conta "0 VIVOS"', async () => {
    const r = await h.play(async () => {
      /* olhar para o pulso: é só aí que o painel é desenhado */
      const dev = window.__xrEmulado, T = window.__MP.THREE, p = dev.position;
      const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -28 * Math.PI / 180);
      dev.quaternion.set(q.x, q.y, q.z, q.w);
      dev.controllers.left.position.set(p.x - 0.05, p.y - 0.22, p.z - 0.35);
      await window.__A.espera(700);
      dev.quaternion.set(0, 0, 0, 1);
      return {
        fase: window.__BR_debug.S.phase,
        t: window.__escrito.filter(s => /^\d+:\d\d$|VIVOS$|^SALA$|^LOBBY$/.test(s)),
      };
    });
    assert.equal(r.fase, 'LOBBY', 'cenário: a partida já começou, este caso é sobre a espera');
    assert.ok(r.t.includes('SALA'), `o pulso não diz que o jogador está na sala: ${[...new Set(r.t)]}`);
    assert.deepEqual([...new Set(r.t.filter(s => s !== 'SALA'))], [], 'texto sem sentido antes da partida');
  });

  it('a vizinha de SAIR é inofensiva: o toque que escorrega não abre outra tela', async () => {
    const ids = await h.play(async () => {
      const G = window.__game;
      G.XRUI.abrir('pausa'); await window.__A.espera(300);
      const r = G.XRUI.estado().linhas.map(l => l.id);
      G.XRUI.fechar(); await window.__A.espera(200);
      return r;
    });
    assert.equal(ids[ids.indexOf('sair') - 1], 'recentrar', `ordem do painel: ${ids.join(', ')}`);
  });

  it('MAIS AJUSTES abre uma subtela legível, e VOLTAR devolve a lista', async t => {
    const r = await h.play(async () => {
      const T = window.__T;
      await T.menu();
      const antes = T.estado();
      await T.usar('abrirAjustes');
      const dentro = T.estado();
      await T.usar('voltarAjustes');
      return { antes: antes.linhas.map(l => l.id), dentro: dentro.linhas.map(l => l.id),
        graus: [antes.grausLinha, dentro.grausLinha], volta: T.estado().linhas.map(l => l.id) };
    });
    t.diagnostic(`${r.dentro.join(' · ')} · ${r.graus.map(g => g.toFixed(2))}° por linha`);
    for (const id of ['volume', 'sombras', 'ping', 'vinheta', 'forcaVinheta', 'nitidez']) assert.ok(r.dentro.includes(id), `falta ${id}`);
    for (const g of r.graus) assert.ok(g >= 2, `linha de ${g.toFixed(2)}°: pequena demais para o raio da mão`);
    assert.deepEqual(r.volta, r.antes);
  });

  it('volume, sombras e ping mexem no JOGO e ficam gravados no mesmo lugar do app', async () => {
    const r = await h.play(async () => {
      const T = window.__T, R = window.__MP.renderer, el = id => document.getElementById(id).value;
      await T.usar('abrirAjustes');
      const v0 = T.linha('volume').val, s0 = R.shadowMap.enabled;
      await T.usar('volume', 'mais');
      const v1 = T.linha('volume').val, tela = el('setVol');
      await T.usar('sombras');
      const s1 = R.shadowMap.enabled, cfg1 = T.app();
      await T.usar('sombras');
      await T.usar('ping');
      const cfg2 = T.app();
      await T.usar('ping'); await T.usar('volume', 'menos');
      return { v0, v1, tela, s0, s1, s2: R.shadowMap.enabled, cfg1, cfg2, fim: T.linha('volume').val };
    });
    assert.deepEqual([r.v0, r.v1, r.tela, r.cfg1.vol, r.fim], ['50%', '60%', '60', 0.6, '50%']);
    assert.deepEqual([r.s0, r.s1, r.s2], [true, false, true], 'SOMBRAS não chegou no renderer');
    assert.equal(r.cfg1.shadow, 0);
    assert.equal(r.cfg2.ping, 0);
  });

  it('OLHO DA MIRA e SEGUNDA MÃO chegam na arma e ficam gravados', async () => {
    const r = await h.play(async () => {
      const T = window.__T, A = window.__game.XRArma, le = () => [A.prefs.olho, A.prefs.apoio];
      const gravado = () => { for (const k of Object.keys(localStorage)) { const v = localStorage.getItem(k); if (/olhoMira/.test(v)) { const o = JSON.parse(v); return [o.olhoMira, o.segundaMao]; } } return null; };
      const antes = le();   // a subtela já está aberta, do caso anterior
      await T.usar('olhoMira'); await T.usar('segundaMao'); await window.__A.espera(200);
      const depois = le(), disco = gravado();
      await T.usar('olhoMira'); await T.usar('segundaMao'); await window.__A.espera(200);
      return { antes, depois, disco, fim: le() };
    });
    assert.deepEqual(r, { antes: ['direito', 'manter'], depois: ['esquerdo', 'alternar'], disco: ['esquerdo', 'alternar'], fim: ['direito', 'manter'] });
  });

  it('a FORÇA DA VINHETA muda onde o túnel fecha ao andar', async t => {
    const r = await h.play(async () => {
      const T = window.__T, A = window.__A, c = window.__game.XR.conforto;
      const andar = async () => {
        A.stick('left', 0, -1); await A.espera(1500);
        const v = { tunel: c.tunel, graus: c.malha.material.uniforms.abertura.value };
        A.stick('left', 0, 0); await A.espera(1200);
        return v;
      };
      await T.menu();
      const cheia = await andar();
      await T.menu(); await T.usar('abrirAjustes');
      for (let i = 0; i < 5; i++) await T.usar('forcaVinheta', 'menos');
      const val = T.linha('forcaVinheta').val, salvo = T.vr().forcaVinheta;
      await T.menu();
      const fraca = await andar();
      return { cheia, fraca, val, salvo };
    });
    t.diagnostic(JSON.stringify(r));
    assert.deepEqual([r.val, r.salvo], ['20%', 20], 'o piso é 20 %: abaixo disso é DESLIGAR, que tem linha própria');
    assert.ok(r.cheia.tunel > 0.9 && r.fraca.tunel > 0.9, 'cenário: o jogador não chegou a andar');
    assert.ok(r.fraca.graus - r.cheia.graus > 15, `o túnel fechou a ${r.cheia.graus.toFixed(0)}° e a ${r.fraca.graus.toFixed(0)}°`);
  });

  /* a régua é o olho DESENHADO acima do chão do jogador, não o que o módulo diz */
  it('ALTURA: − e + sobem a vista na hora, e o modo troca a altura de quem está sentado', async t => {
    const r = await h.play(async () => {
      const T = window.__T, A = window.__A, G = window.__game, MP = window.__MP, dev = window.__xrEmulado;
      const olho = async () => { await A.espera(1300); return MP.camera.getWorldPosition(new MP.THREE.Vector3()).y - MP.player.pos.y; };
      const y0 = dev.position.y;
      await T.menu(); const pausa = T.estado(); await T.usar('abrirAltura');
      const tela = T.estado(), out = { ids: tela.linhas.map(l => l.id), graus: [pausa.grausLinha, tela.grausLinha], passos: [] };
      /* o painel, em cada quadro DESENHADO: se ele sobe junto com o olho, o ajuste não se vê */
      const R = MP.renderer, desenha = R.render, painel = []; let gravando = false;
      R.render = function (...a) { const v = desenha.apply(this, a); if (gravando && a[1] === MP.camera) painel.push(G.XRUI.painel.getWorldPosition(new MP.THREE.Vector3()).y - MP.player.pos.y); return v; };
      const anota = async () => out.passos.push([T.linha('altura').val, T.linha('alturaAjuste').val, await olho()]);
      await anota();
      gravando = true; for (let i = 0; i < 4; i++) await T.usar('alturaAjuste', 'mais'); gravando = false;
      out.painel = [painel.length, Math.max(...painel) - Math.min(...painel)];
      await anota(); out.salvo = T.vr().alturaAjuste;
      for (let i = 0; i < 6; i++) await T.usar('alturaAjuste', 'menos');
      await anota();
      for (let i = 0; i < 2; i++) await T.usar('alturaAjuste', 'mais');
      dev.position.y = 1.15;            // sentou com o menu aberto, e escolhe a postura
      await A.espera(500);
      for (let i = 0; i < 3; i++) { await T.usar('altura'); await anota(); out.modo = [...(out.modo || []), T.vr().altura]; }
      dev.position.y = y0; await A.espera(1200);
      R.render = desenha; await T.usar('voltarAltura'); out.volta = T.estado().linhas.map(l => l.id);
      await T.menu();
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.deepEqual(r.ids, ['altura', 'notaAltura', 'alturaAjuste', 'vistaVeiculo', 'voltarAltura']);
    assert.ok(r.graus[0] >= 2 && r.graus[1] >= 4, `linhas de ${r.graus.map(g => g.toFixed(2))}°, na pausa e na tela da altura`);
    assert.ok(r.painel[0] > 30 && r.painel[1] < 0.005, `o painel andou ${(r.painel[1] * 100).toFixed(1)} cm no mundo enquanto a vista subia 8: em ${r.painel[0]} quadros`);
    const [base, mais, menos, sentado, empe, auto] = r.passos, perto = (a, b) => Math.abs(a - b) < 0.02;
    assert.deepEqual([base, mais, menos].map(p => p[1]), ['+0 cm', '+8 cm', '−4 cm']);
    assert.ok(perto(mais[2] - base[2], 0.08) && perto(menos[2] - base[2], -0.04), `o olho foi de ${base[2].toFixed(3)} a ${mais[2].toFixed(3)} e ${menos[2].toFixed(3)} m`);
    assert.equal(r.salvo, 0.08);
    assert.deepEqual([sentado, empe, auto].map(p => p[0]), ['SENTADO', 'EM PÉ', 'AUTOMÁTICA']);
    assert.deepEqual(r.modo, ['sentado', 'empe', 'auto']);
    assert.ok(perto(sentado[2], 1.62) && perto(empe[2], 1.15) && perto(auto[2], 1.62), `sentado ${sentado[2].toFixed(3)}, em pé ${empe[2].toFixed(3)}, automática ${auto[2].toFixed(3)} m`);
    assert.ok(r.volta.includes('retomar'), 'VOLTAR não devolveu à pausa');
  });

  it('a NITIDEZ chega na camada que o navegador cria: 0,9 de fábrica e a escolhida na volta', async t => {
    const r = await h.play(async () => {
      const T = window.__T, A = window.__A, XR = window.__game.XR;
      const fabrica = window.__escalas.slice();
      await T.menu(); await T.usar('abrirAjustes');
      await T.usar('nitidez');
      const val = T.linha('nitidez').val;
      await T.menu(); await A.espera(200);
      await XR.exit(); await A.espera(600);
      const e = await XR.enter(); await A.espera(600);
      return { fabrica, val, volta: window.__escalas.slice(fabrica.length), ok: e.ok };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.ok, 'cenário: não voltou para o VR');
    assert.deepEqual(r.fabrica, [0.9], 'o preset da sessão não chegou na camada');
    assert.equal(r.val, 'ALTA');
    assert.deepEqual(r.volta, [1]);
  });
});
