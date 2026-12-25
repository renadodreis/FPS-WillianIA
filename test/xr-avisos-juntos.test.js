/* ================================================================
   QA — TRÊS AVISOS JUNTOS, DENTRO DO HEADSET (VR emulado, solo).

   O painel tem um lugar só e o último a falar apagava o anterior. Aqui o
   evento é um suprimento de verdade, a munição é um item de verdade no chão e a
   missão é o banner do jogo, tudo no mesmo quadro. Lê-se o que está DESENHADO,
   quadro a quadro. A regra em si: test/xr-avisos-regra.test.js.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

describe('três avisos juntos no headset', { skip: !CHROME && 'Chrome não encontrado', timeout: 170000 }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(o => bootGame({ ...o, online: false }), { port: 28512, emJogo: false });
    await h.play(() => {
      const G = window.__game, P = window.__MP.player; G.forceStart(); P.invulnUntil = 1e9; G.Passos.pular();
      const T = window.__MP.THREE, E = window.__E = { G, P, esp: ms => new Promise(f => setTimeout(f, ms)) };
      const ang = (o, cam) => { const v = o.getWorldPosition(new T.Vector3()).applyMatrix4(cam.matrixWorld.clone().invert()), z = -v.z, g = o.geometry.parameters, k = o.scale.x; return { y0: (v.y - g.height * k / 2) / z, dist: Math.hypot(v.x, v.y, v.z), y1: (v.y + g.height * k / 2) / z }; };
      /* altura da letra DESENHADA: linhas acesas do "N" no canvas, contra o tamanho da malha e a distância */
      const letra = () => {
        const i = G.XRHud.item, cv = i.material.map.image, c = cv.getContext('2d'), w = Math.floor(cv.width / 2), d = c.getImageData(0, 0, cv.width, cv.height).data; let a = 1e9, b = -1;
        const n = Math.round(c.measureText('+75 MU').width), x0 = Math.round(w - c.measureText('+75 MUNIÇÃO').width / 2 + n);
        for (let y = 0; y < cv.height; y++) for (let x = x0 + 4; x < x0 + 18; x++) { const k = (y * cv.width + x) * 4; if (d[k] > 180 && d[k + 1] > 200) { a = Math.min(a, y); b = Math.max(b, y); } }
        return b < 0 ? 0 : (b - a + 1) / cv.height * i.geometry.parameters.height / ang(i, window.__MP.camera).dist * 57.3;
      };
      E.le = () => {
        const a = G.XRHud.aviso, i = G.XRHud.item, cam = window.__MP.camera, e = G.XRHud.estado(G.olhoMundo.position), va = !!(a && a.visible && a.parent), vi = !!(i && i.visible && i.parent);
        return { a: va ? e.aviso.texto : '', i: vi ? e.item.texto : '', cobre: va && vi ? ang(i, cam).y0 < ang(a, cam).y1 + 0.017 : false, graus: vi ? letra() : null };
      };
      /* o que se vê, em trechos: [texto, início, fim] em segundos */
      E.filma = async s => {
        const t0 = performance.now(), r = { painel: [], item: [], cobriu: 0, graus: null };
        for (let t = 0; t < s; t = (performance.now() - t0) / 1000) {
          const q = E.le(); if (q.cobre) r.cobriu++; if (q.graus) r.graus = +q.graus.toFixed(2);
          for (const [l, x] of [[r.painel, q.a], [r.item, q.i]]) { const u = l[l.length - 1]; if (!x) { if (u) u.on = false; } else if (u && u.on && u.t === x) u.fim = +t.toFixed(2); else l.push({ t: x, de: +t.toFixed(2), fim: +t.toFixed(2), on: true }); }
          await E.esp(25);
        }
        return r;
      };
    });
    await new Promise(f => setTimeout(f, 6500));               // a missão da abertura sai da tela
  });
  after(async () => { if (h) await h.close(); });

  it('evento, munição pega e missão no mesmo quadro: os três se leem', async t => {
    const r = await h.play(async () => {
      const { G, P, esp, filma } = window.__E, E = G.Eventos; G.Passos.calar(60000);
      P.pos.set(0, G.groundAt(0, 40, 999), 40); E.recomecar(); await esp(300);
      let ev = null; for (let i = 0; i < 40 && !ev; i++) ev = E.comecar('suprimento');
      G.gun.reserve = 0; G.Pickups.spawn({ x: P.pos.x, y: P.pos.y, z: P.pos.z }, 'ammo', 1);
      window.__MP.showBanner('MISSÃO CONCLUÍDA<small>granadas</small>', 4200);
      const f = await filma(8); E.recomecar(); return { abriu: !!ev, ...f };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.abriu); const [a, b] = r.painel, i = r.item[0];
    assert.match(a.t, /^SUPRIMENTO NO AR/); assert.ok(a.fim - a.de >= 2.2, `o evento ficou ${(a.fim - a.de).toFixed(2)} s na tela`);
    assert.match(b.t, /^MISSÃO CONCLUÍDA/); assert.ok(b.fim - b.de >= 2.2, `a missão ficou ${(b.fim - b.de).toFixed(2)} s`);
    assert.ok(i && /munição/i.test(i.t), 'a munição pega não foi dita'); assert.ok(i.de < a.fim && i.fim - i.de >= 1.2, 'a linha do item não saiu junto');
    assert.equal(r.painel.some(x => /munição/i.test(x.t)), false, 'item no lugar do evento');
    assert.equal(r.cobriu, 0, 'a linha do item a menos de 1 grau do aviso'); assert.ok(r.graus >= 1 && r.graus < 1.6, `letra de ${r.graus}°`);
  });

  it('perigo entra na frente do evento, e a linha do item sozinha também aparece', async t => {
    const r = await h.play(async () => {
      const { G, P, esp, filma } = window.__E, MP = window.__MP; G.Passos.calar(60000);   // o tutorial é outro assunto
      await esp(4500); MP.showBanner('COLOSSO DESPERTOU<small>núcleo no peito</small>', 3400); await esp(200);
      MP.centerMsg('⚠ MÍSSEIS SE APROXIMANDO DA CIDADE', 2000); const f = await filma(1.2); await esp(6000);
      G.gun.reserve = 0; G.Pickups.spawn({ x: P.pos.x, y: P.pos.y, z: P.pos.z }, 'ammo', 1); const so = await filma(1.5);
      return { f, so, cabem: ['+128 munição', '+ kit médico', '+1 kit médico · + vida', '+2 granadas', '+ granada', '+ carne', 'COLETE LEVE +50', 'COLETE TÁTICO +100', 'COLETE PESADO +150', '+75 munição · + granada'].filter(x => !G.XRHud.itemCabe(x)) };
    });
    t.diagnostic(JSON.stringify(r));
    assert.match(r.f.painel[0].t, /^⚠/); assert.equal(r.f.painel.length, 1);
    assert.deepEqual(r.cabem, [], 'item do jogo que não cabe na linha dele');
    assert.ok(r.so.item.length === 1 && /munição/i.test(r.so.item[0].t)); assert.equal(r.so.painel.length, 0);
  });

  /* as duas dizem "+N pts": para o painel eram o mesmo aviso, e a segunda sumia */
  it('duas missões cumpridas no mesmo instante: as duas se leem, cada uma com o nome e o prêmio', async t => {
    const r = await h.play(async () => {
      const { G, esp, filma } = window.__E; G.Passos.calar(60000); await esp(4500);
      G.MFlags.colosso = G.MFlags.alien = true; G.Missions.idx = 3;
      const f = await filma(7); G.Missions.idx = 7; return f.painel;
    });
    t.diagnostic(JSON.stringify(r));
    for (const [nome, pts] of [['Colosso', 600], ['O Visitante', 800]]) {
      const v = r.find(x => /^MISSÃO CONCLUÍDA/.test(x.t) && x.t.includes(nome));
      assert.ok(v, `a missão "${nome}" foi cumprida e o painel não disse`);
      assert.ok(v.t.includes(`+${pts} pts`), v.t); assert.ok(v.fim - v.de >= 2.2, `${nome} ficou ${(v.fim - v.de).toFixed(2)} s`);
    }
  });

  /* na página o contador fica debaixo do radar; o headset não desenha a página */
  it('no morro, o pulso diz quantos faltam, e DOMINADO quando acabou', async t => {
    const r = await h.play(async () => {
      const { G, P, esp } = window.__E, T = window.__MP.THREE, M = G.Morro, cx = new T.Vector3(1, 0, 0), out = { total: M.restam };
      /* o gesto do relógio: a mão erguida diante do rosto, e a cabeça baixa para ela */
      const dev = window.__xrEmulado, q = new T.Quaternion().setFromEuler(new T.Euler(-0.45, 0.25, 0, 'YXZ')), y = dev.position.y;
      dev.quaternion.set(q.x, q.y, q.z, q.w); dev.controllers.right.position.set(0.35, y - 0.7, -0.1);
      dev.controllers.left.position.set(-0.12, y - 0.22, -0.32); dev.controllers.left.quaternion.set(0, 0, 0, 1);
      /* o que o pulso ESCREVE: cada texto com a caixa que ocupa */
      const le = async muda => {
        const c = G.XRHud.pulso.material.map.image.getContext('2d'), pinta = c.fillText; let t = [];
        const limpa = c.clearRect; c.clearRect = function (...a) { t = []; return limpa.apply(this, a); };
        c.fillText = function (s, x, y, max) { const w = Math.min(this.measureText(s).width, max || 1e9); t.push({ s, y, x0: this.textAlign === 'right' ? x - w : x, x1: this.textAlign === 'right' ? x : x + w }); return pinta.apply(this, arguments); };
        await muda(); await esp(900); delete c.fillText; delete c.clearRect; return t;
      };
      const vai = (x, z) => () => { P.pos.set(x, G.groundAt(x, z, 999), z); P.vel.set(0, 0, 0); };
      vai(0, 40)(); await esp(600); out.aceso = G.XRHud.pulso.visible;
      out.dentro = await le(vai(485, 27.6)); out.faltam = M.restam;
      out.menos = await le(() => { for (const e of M.tropa.slice(0, 5)) e.damage(1e4, e.group.position.clone(), cx, false); }); out.depois = M.restam;
      out.fim = await le(async () => {
        for (let i = 0, C = G.Chefe; C.e.alive && i < 60; i++) { Object.assign(C.estado, { indo: null, mudou: true, desde: -99 }); C.e.damage(200, C.e.group.position.clone(), cx, false); await esp(110); }
        for (const e of M.tropa) if (e.alive) e.damage(1e4, e.group.position.clone(), cx, false);
        for (let i = 0; i < 40 && !M.dominado; i++) await esp(100);
      });
      out.longe = await le(vai(0, 40)); return out;
    });
    const diz = l => l.map(x => x.s).join(' | ');
    t.diagnostic(`${r.total} no morro. dentro: ${diz(r.dentro)} // ${diz(r.menos)} // ${diz(r.fim)} // longe: ${diz(r.longe)}`);
    assert.ok(r.aceso, 'cenário: o painel do pulso não acendeu'); assert.ok(r.faltam > 20 && r.depois <= r.faltam - 5, `cenário: ${r.faltam} → ${r.depois}`);
    assert.ok(diz(r.dentro).includes(`FALTAM ${r.faltam}`), diz(r.dentro)); assert.ok(diz(r.menos).includes(`FALTAM ${r.depois}`), diz(r.menos));
    assert.match(diz(r.fim), /MORRO \| DOMINADO/); assert.ok(!/MORRO|FALTAM|DOMINADO/.test(diz(r.longe)), 'fora do morro o contador não interessa');
    const feed = r.menos.filter(x => /^Contenção|^Segurança/.test(x.s));
    assert.ok(feed.length && feed.every(x => /: (munição|kit médico|granada|carne|colete (leve|tático|pesado))$/.test(x.s)), `linha de abate cortada: ${diz(feed)}`);
    for (const l of [r.dentro, r.menos, r.fim]) for (const a of l) {
      assert.ok(a.x0 >= 10 && a.x1 <= 502, `"${a.s}" sai do painel`);
      for (const b of l) assert.ok(a === b || a.y !== b.y || a.x1 + 12 <= b.x0 || b.x1 + 12 <= a.x0, `"${a.s}" e "${b.s}" um em cima do outro`);
    }
  });
});
