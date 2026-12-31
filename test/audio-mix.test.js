'use strict';
// Captura o que chega às fontes WebAudio reais, inclusive com o jogo sem saída de som no CI.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame } = require('./helpers/harness');

describe('Mix da partida', () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 3794 });
    await h.play(async () => {
      const S = window.QA.MP.SFX;
      await S.init();
      window.mixOffline = async segundos => {
        const { createSFX } = await import('/js/sfx.js');
        const hz = 44100, ctx = new OfflineAudioContext(2, hz * segundos, hz);
        const original = window.AudioContext;
        const S = createSFX({ SETTINGS: { vol: 1 }, rand: (a, b) => (a + b) / 2 });
        try {
          window.AudioContext = function () { return ctx; };
          await S.init();
        } finally { window.AudioContext = original; }
        S.setSpatial({ camera: { position: { x: 0, y: 0, z: 0 } } });
        return { S, ctx, hz };
      };
      const buffers = new Map();
      const proto = AudioBufferSourceNode.prototype, start = proto.start;
      window.fontes = [];
      proto.start = function (t, offset, dur) {
        if (!buffers.has(this.buffer)) buffers.set(this.buffer, buffers.size);
        window.fontes.push({ id: buffers.get(this.buffer), offset, dur, loop: this.loop,
          segundos: this.buffer.duration, canais: this.buffer.numberOfChannels });
        return start.apply(this, arguments);
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('disparos usam amostras diferentes por arma e variam dentro da rajada', async () => {
    const tiros = await h.play(() => ['rifle', 'rifle', 'shotgun', 'dmr'].map(tipo => {
      window.fontes.length = 0;
      window.QA.MP.SFX.shot(tipo);
      return window.fontes[0];
    }));
    assert.equal(new Set(tiros.map(t => [t.id, t.offset].join('/'))).size, 4);
    for (const t of tiros) assert.ok(t.dur > 0.2 && t.offset + t.dur <= t.segundos);
  });

  it('uma rajada de chumbos no mesmo quadro produz um impacto e uma passagem', async () => {
    const r = await h.play(() => {
      const S = window.QA.MP.SFX, p = window.QA.MP.camera.position;
      window.fontes.length = 0;
      for (let i = 0; i < 8; i++) {
        S.impacto(p, 'metal');
        S.passagem({ x: p.x + 1, y: p.y, z: p.z - 12 }, { x: p.x + 1, y: p.y, z: p.z + 10 });
      }
      return window.fontes;
    });
    assert.equal(r.length, 2);
    assert.notEqual(r[0].offset, r[1].offset);
  });

  it('plasma, avião e comboio tocam amostras próprias e sem sobrepor recargas de cartucho', async () => {
    const cortes = await h.play(() => {
      const S = window.QA.MP.SFX;
      return ['laser', 'aviao', 'motorLonge', 'reload'].map(acao => {
        window.fontes.length = 0;
        S[acao](acao === 'reload' ? true : undefined);
        return window.fontes[0];
      });
    });
    assert.ok(cortes.every(c => c && Number.isFinite(c.offset)));
    assert.equal(new Set(cortes.map(c => c.id + '/' + c.offset)).size, 4);
    assert.ok(cortes[3].dur < 0.4);
  });

  it('cliques do menu usam o banco e não gastam vozes posicionais', async () => {
    const r = await h.play(() => {
      const S = window.QA.MP.SFX;
      const antes = S.debugAudio().voices;
      window.fontes.length = 0;
      S.uiClick(); S.uiBack(); S.uiToggle();
      return { antes, depois: S.debugAudio().voices, cliques: window.fontes.filter(f => f.offset > 0).length };
    });
    assert.equal(r.antes, r.depois);
    assert.equal(r.cliques, 3);
  });

  it('passar o mouse e focar o mesmo botão não empilha cliques nem bloqueia a confirmação', async () => {
    const eventos = await h.play(() => {
      // O clique tenta retomar o contexto real do menu. Um contexto offline
      // não aceita resume() antes do início da renderização.
      const S = window.QA.MP.SFX;
      window.fontes.length = 0;
      for (let i = 0; i < 10; i++) S.uiHover();
      S.uiClick();
      return window.fontes;
    });
    assert.equal(eventos.length, 2);
    assert.ok(eventos[0].offset > 0 && eventos[1].offset > 0);
  });

  it('um banco truncado só desativa os cortes que ultrapassam os dados decodificados', async () => {
    const r = await h.play(async () => {
      const { criarAmostras } = await import('/js/amostras.js');
      const original = window.fetch;
      try {
        window.fetch = async url => ({ ok: url.endsWith('combate.flac'), arrayBuffer: async () => new ArrayBuffer(0) });
        const banco = criarAmostras({ decodeAudioData: async () => ({ duration: 1 }) });
        await banco.pronto;
        return ['rifle0', 'rifle1', 'sniper', 'grilos'].map(banco.disponivel);
      } finally { window.fetch = original; }
    });
    assert.deepEqual(r, [true, false, false, false]);
  });

  it('o piso muda a pisada e o contato com a água tem cauda própria', async () => {
    const passos = await h.play(() => ['asfalto', 'grama', 'agua'].map(piso => {
      window.fontes.length = 0;
      window.QA.MP.SFX.step(true, null, piso);
      return window.fontes[0];
    }));
    assert.equal(new Set(passos.map(p => [p.id, p.offset].join('/'))).size, 3);
    assert.ok(passos[2].dur > passos[0].dur);
  });

  it('areia e cascalho alternam pisadas próprias, separadas da grama, e o quique não usa o clique', async () => {
    const r = await h.play(async () => {
      const { S } = await window.mixOffline(1);
      const cortes = {};
      for (const piso of ['grama', 'areia', 'cascalho']) {
        window.fontes.length = 0;
        for (let i = 0; i < 6; i++) S.step(false, null, piso);
        cortes[piso] = [...new Set(window.fontes.map(f => f.id + '/' + f.offset))];
      }
      window.fontes.length = 0;
      S.bounce({ x: 2, y: 0, z: 0 });
      S.empty(); // mesma gravação de clique do menu, sem retomar o contexto
      S.impacto({ x: 1, y: 0, z: 0 }, 'agua');
      S.step(false, null, 'agua');
      return { cortes, efeitos: window.fontes.map(f => f.id + '/' + f.offset) };
    });
    const grupos = Object.values(r.cortes);
    for (const grupo of grupos) assert.ok(grupo.length >= 3);
    assert.equal(new Set(grupos.flat()).size, grupos.flat().length);
    assert.equal(new Set(r.efeitos).size, 4);
  });

  it('o pino da granada do chefe respeita a distância, o do jogador continua local', async () => {
    const n = await h.play(async () => {
      const { S } = await window.mixOffline(1);
      window.fontes.length = 0;
      S.throwNade({ x: 200, y: 0, z: 0 });
      const longe = window.fontes.length;
      S.throwNade({ x: -4, y: 0, z: 0 });
      S.throwNade();
      return [longe, window.fontes.length, S.debugAudio().active];
    });
    assert.deepEqual(n, [0, 2, 1]);
  });

  it('o spray dos pneus só entra com roda molhada em movimento e reaproveita a fonte', async () => {
    const n = await h.play(async () => {
      const { S } = await window.mixOffline(1);
      S.engineStart('normal', true);
      const carro = (kmh, chuva, chao) => S.engineUpdate(kmh, true, 1, 'normal', {
        rpm: 0.3, gas: 0.5, piso: { nome: 'asfalto', solto: 0, aspero: 0.001 }, chao, deslize: 0, giraEmFalso: 0,
      }, chuva);
      carro(60, 0, 4);
      window.fontes.length = 0;
      carro(0, 1, 4);
      carro(60, 1, 0);
      const antes = window.fontes.length;
      for (let i = 0; i < 100; i++) carro(60, 1, 4);
      return [antes, window.fontes.filter(f => f.loop).length];
    });
    assert.deepEqual(n, [0, 1]);
  });

  it('a fogueira só usa uma voz próxima e some quando o ouvinte se afasta', async () => {
    const r = await h.play(async () => {
      const { S, ctx, hz } = await window.mixOffline(2);
      const camera = { position: { x: 80, y: 0, z: 0 } }, fogo = { x: -2, y: 0, z: 0 };
      S.setSpatial({ camera });
      window.fontes.length = 0;
      S.fogueira(fogo);
      const longe = window.fontes.length;
      camera.position.x = 0;
      S.fogueira(fogo);
      for (const t of [0.16, 0.32, 0.48, 0.64, 0.8]) ctx.suspend(t).then(() => {
        if (t >= 0.8) camera.position.x = 80;
        S.fogueira(fogo);
        ctx.resume();
      });
      const mix = await ctx.startRendering();
      const pico = (c, t) => mix.getChannelData(c).slice(t * hz).reduce((v, x) => Math.max(v, Math.abs(x)), 0);
      return [longe, window.fontes.length, pico(0, 0.55), pico(1, 0), pico(0, 1.6), S.debugAudio().active];
    });
    assert.deepEqual(r.slice(0, 2), [0, 1]);
    assert.ok(r[2] > 0.001 && r[3] < r[2] * 0.1 && r[4] < 0.00001 && r[5] === 0, JSON.stringify(r));
  });

  it('a parede abafa a fogueira em andamento e sair de trás dela devolve o som', async () => {
    const r = await h.play(async () => {
      async function renderizar(mover) {
        const { S, ctx, hz } = await window.mixOffline(2);
        let consultas = 0;
        S.setSpatial({ camera: { position: { x: 0, y: 0, z: 0 } }, occluded() {
          consultas++;
          return mover && ctx.currentTime >= 0.4 && ctx.currentTime < 1.18;
        } });
        const fogo = { x: 0, y: 0, z: -3 };
        S.fogueira(fogo);
        for (let i = 1; i <= 16; i++) ctx.suspend(i * 0.12).then(() => { S.fogueira(fogo); ctx.resume(); });
        const l = (await ctx.startRendering()).getChannelData(0);
        const energia = t => l.slice(hz * t, hz * (t + 0.24)).reduce((s, x) => s + x * x, 0);
        return { coberto: energia(0.9), livre: energia(1.7), consultas };
      }
      return [await renderizar(false), await renderizar(true)];
    });
    assert.ok(r[1].coberto < r[0].coberto * 0.4 && r[1].livre > r[0].livre * 0.75, JSON.stringify(r));
    assert.ok(r[1].consultas <= 8);
  });

  it('os cantos esparsos recuam com chuva e cobertura e cessam no temporal', async () => {
    const picos = await h.play(async () => {
      const picos = [];
      for (const [intensity, exposure] of [[0, 1], [0.6, 1], [0, 0], [1, 1]]) {
        const { S, ctx } = await window.mixOffline(2);
        S.setRain({ intensity, exposure });
        S.chirp({ x: 0, y: 0, z: -2 });
        const l = (await ctx.startRendering()).getChannelData(0);
        picos.push(l.reduce((p, x) => Math.max(p, Math.abs(x)), 0));
      }
      return picos;
    });
    assert.ok(picos[0] > 0 && picos[1] > 0 && picos[1] < picos[0] * 0.6 && picos[2] < picos[0] * 0.4 && picos[3] === 0, JSON.stringify(picos));
  });

  it('vento acompanha a força e recua sob o telhado mesmo com tempo seco', async () => {
    const [brisa, rajada, dentro] = await h.play(() => {
      const S = window.QA.MP.SFX;
      return [[0.6, 1], [1, 1], [1, 0]].map(([wind, exposure]) => {
        S.setRain({ intensity: 0, wind, exposure });
        S.musicUpdate();
        return S.debugAudio().wind;
      });
    });
    assert.ok(brisa > 0 && rajada > brisa && dentro < brisa * 0.5);
  });

  it('motor usa gravação em loop e não aloca fontes por quadro', async () => {
    const r = await h.play(() => {
      const S = window.QA.MP.SFX;
      window.fontes.length = 0;
      S.engineStart('sport', true);
      S.engineUpdate(20, true);
      const total = window.fontes.length;
      for (let i = 0; i < 150; i++) S.engineUpdate(i, true);
      S.engineUpdate(0, false);
      return { total, fontes: window.fontes };
    });
    assert.ok(r.fontes.some(f => f.loop && f.segundos > 2));
    assert.equal(r.fontes.length, r.total);
  });

  it('a chave só gira na partida a frio', async () => {
    const n = await h.play(() => {
      const S = window.QA.MP.SFX;
      return [false, true].map(quente => {
        window.fontes.length = 0;
        S.engineStart('normal', quente);
        S.engineUpdate(0, false);
        return window.fontes.filter(f => !f.loop && f.offset > 0).length;
      });
    });
    assert.deepEqual(n, [1, 0]);
  });

  it('um motor por piloto audível, com corte por distância e parada sem atualização', async () => {
    const r = await h.play(async () => {
      const { S, ctx } = await window.mixOffline(1);
      window.fontes.length = 0;
      for (let i = 0; i < 100; i++) {
        S.motorRemoto('a', { x: 8, y: 0, z: -1 }, 'truck', 14);
        S.motorRemoto('b', { x: 10, y: 4, z: 0 }, 'heli', 16);
        S.motorRemoto('c', { x: 240, y: 0, z: 0 }, 'normal', 10);
      }
      const fontes = window.fontes.filter(f => f.loop).length, antes = S.debugAudio().active;
      const mix = await ctx.startRendering();
      const pico = (c, t) => mix.getChannelData(c).slice(t * 44100).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      return { fontes, antes, depois: S.debugAudio().active, esq: pico(0, 0), dir: pico(1, 0), fim: pico(1, 0.8) };
    });
    assert.equal(r.fontes, 2);
    assert.equal(r.antes, 2);
    assert.equal(r.depois, 0);
    assert.ok(r.dir > r.esq * 3 && r.dir > 0.005 && r.fim < 0.00001, JSON.stringify(r));
  });

  it('a buzina dos outros vem do lado do carro, não chega de longe e se cala sozinha', async () => {
    const r = await h.play(async () => {
      const { S, ctx } = await window.mixOffline(1);
      for (let i = 0; i < 100; i++) { S.buzinaRemota('a', { x: 8, y: 0, z: -1 }, 'truck'); S.buzinaRemota('c', { x: 240, y: 0, z: 0 }, 'normal'); }
      const vozes = S.debugAudio().active, mix = await ctx.startRendering();
      const pico = (c, t) => mix.getChannelData(c).slice(t * 44100).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      return { vozes, esq: pico(0, 0), dir: pico(1, 0), fim: pico(1, 0.8) };
    });
    assert.equal(r.vozes, 1, 'uma voz por carro audível');
    assert.ok(r.dir > r.esq * 3 && r.dir > 0.01 && r.fim < 0.00001, JSON.stringify(r));
  });

  it('coleta, cura, comida, colete e os dois tipos de acerto têm sons próprios', async () => {
    const r = await h.play(() => {
      const S = window.QA.MP.SFX;
      return ['pickup', 'medkit', 'eat', 'armorBreak', 'hit', 'headshot'].map(nome => {
        window.fontes.length = 0;
        S[nome]();
        return window.fontes[0];
      });
    });
    assert.ok(r.every(f => f?.offset > 0 && !f.loop));
    assert.equal(new Set(r.map(f => f.id + '/' + f.offset)).size, r.length);
  });

  /* o carro fura o cavalete do bloqueio (js/eventosvolante.js): a madeira gravada, a mesma
     que a bala tira dela, mais grave; e as tábuas caindo logo atrás */
  it('o cavalete furado toca a madeira do banco de impactos, duas vezes, mais grave que a bala', async () => {
    const r = await h.play(async () => {
      const S = window.QA.MP.SFX, p = { x: 2, y: 1, z: 2 };
      window.fontes.length = 0; S.impacto(p, 'madeira'); const bala = window.fontes[0];
      window.fontes.length = 0; S.madeira(p); await new Promise(f => setTimeout(f, 400));
      return { bala, cavalete: window.fontes.filter(f => f.id === bala.id) };   // um pio do mato pode cair nos 400 ms
    });
    assert.ok(r.bala && Number.isFinite(r.bala.offset), 'cenário: a bala na madeira não tocou');
    assert.equal(r.cavalete.length, 2, JSON.stringify(r.cavalete));
    for (const f of r.cavalete) assert.equal(f.id + '/' + f.offset, r.bala.id + '/' + r.bala.offset, 'não é a madeira do banco');
  });

  it('a respiração só entra após esforço e usa uma única fonte', async () => {
    const r = await h.play(() => {
      const S = window.QA.MP.SFX;
      window.fontes.length = 0;
      S.esforco(0.12, 1, 1);
      const antes = window.fontes.length;
      for (let i = 0; i < 300; i++) S.esforco(1 / 60, 1, 1);
      S.esforco(1 / 60, 0, 0);
      return { antes, fontes: window.fontes };
    });
    assert.equal(r.antes, 0);
    assert.equal(r.fontes.length, 1);
    assert.ok(r.fontes[0].loop);
  });

  it('a paisagem reutiliza as quatro camadas e não consome vozes de combate', async () => {
    const r = await h.play(async () => {
      const { S } = await window.mixOffline(1);
      S.musicStart();
      const antes = S.debugAudio().voices;
      window.fontes.length = 0;
      for (let i = 0; i < 20; i++) {
        S.paisagem({ forest: 1 }, 1, 5, 0);
        S.paisagem({ forest: 1 }, 1, 5, 1);
        S.paisagem({ water: 1 }, 1, 1, 0);
        S.paisagem({ water: 1 }, 1, -1, 0);
      }
      const fontes = window.fontes.slice();
      S.paisagem({ urban: 1 }, 2, 6, 1);
      window.fontes.length = 0;
      S.chirp();
      return { antes, depois: S.debugAudio().voices, fontes, aves: window.fontes.length };
    });
    assert.equal(r.antes, r.depois);
    assert.equal(r.aves, 0);
    assert.equal(r.fontes.length, 4);
    assert.ok(r.fontes.every(f => f.loop && f.offset > 0));
  });

  it('o mesmo rifle reflete cedo sob teto e mais tarde entre prédios', async () => {
    const [campo, predios, sala] = await h.play(async () => {
      const resultados = [];
      for (const [urban, exposure] of [[0, 1], [1, 1], [1, 0]]) {
        const { S, ctx, hz } = await window.mixOffline(1);
        S.musicStart();
        S.setRain({ exposure });
        S.paisagem({ urban }, 1, 10, 0);
        S.shot('rifle');
        const mix = await ctx.startRendering(), l = mix.getChannelData(0), r = mix.getChannelData(1);
        const largura = (a, b) => {
          let soma = 0;
          for (let i = Math.floor(a * hz); i < b * hz; i++) soma += Math.abs(l[i] - r[i]);
          return soma / ((b - a) * hz);
        };
        resultados.push([largura(0, 0.017), largura(0.03, 0.073), largura(0.09, 0.19)]);
      }
      return resultados;
    });
    assert.ok(sala[0] < 0.00001 && sala[1] > predios[1] + 0.0002, JSON.stringify(sala));
    assert.ok(predios[2] > campo[2] + 0.0002, JSON.stringify({ predios, campo }));
  });

  it('só a explosão próxima abafa o ambiente e o efeito se recupera sozinho', async () => {
    const niveis = await h.play(async () => {
      const { S, ctx } = await window.mixOffline(3);
      const niveis = [];
      S.explosion({ x: 90, y: 0, z: 0 });
      for (const t of [0.15, 0.5, 2.7]) ctx.suspend(t).then(() => {
        niveis.push(S.debugAudio().ambiente);
        if (t === 0.15) S.explosion({ x: 2, y: 0, z: 0 });
        ctx.resume();
      });
      await ctx.startRendering();
      return niveis;
    });
    assert.ok(niveis[0] === 1 && niveis[1] < 0.7 && niveis[2] > 0.98, JSON.stringify(niveis));
  });

  it('renderiza chuva em estéreo, passos, rajada e pausa sem saturar ou vazar som', async () => {
    const r = await h.play(async () => {
      const { S, ctx, hz } = await window.mixOffline(6);
      S.musicStart();
      S.setRain({ intensity: 1, exposure: 1, wind: 1 });
      S.musicUpdate();
      const eventos = [[2, () => S.step(true, null, 'grama')], [3, () => {
        for (let i = 0; i < 24; i++) S.shot('rifle', { x: i % 5, y: 1, z: -10 });
        S.shot('rifle'); S.hurt();
      }], [4.5, () => S.setPaused(true)]];
      for (const [t, tocar] of eventos) ctx.suspend(t).then(() => { tocar(); ctx.resume(); });
      const mix = await ctx.startRendering(), l = mix.getChannelData(0), d = mix.getChannelData(1);
      const rms = (a, b) => Math.sqrt(l.subarray(a * hz, b * hz).reduce((s, x) => s + x * x, 0) / ((b - a) * hz));
      return {
        bancos: S.debugAudio().samples.sort(), clima: rms(1, 2), passo: rms(2, 2.3), tiro: rms(3, 3.3), pausa: rms(5.5, 6),
        estereo: l.subarray(hz, 2 * hz).some((x, i) => Math.abs(x - d[hz + i]) > 0.0001),
        pico: l.reduce((p, x, i) => Math.max(p, Math.abs(x), Math.abs(d[i])), 0),
      };
    });
    assert.deepEqual(r.bancos, ['arranque', 'clima', 'combate', 'corpo', 'exterior', 'impactos', 'mundo', 'natureza', 'passos', 'veiculos']);
    assert.ok(r.estereo && r.clima > 0.001 && r.passo > r.clima * 1.5 && r.tiro > r.passo, JSON.stringify(r));
    assert.ok(r.pico < 1 && r.pausa < 0.0001, JSON.stringify(r));
  });
});
