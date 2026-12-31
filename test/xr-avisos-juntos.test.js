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

describe('três avisos juntos no headset', { skip: !CHROME && 'Chrome não encontrado', timeout: 230000 }, () => {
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
      /* no plano da vista: a caixa de uns pontos do mundo, a de um painel, e quanto da área de `l` está atrás de `a` */
      const v = new T.Vector3(), cam = window.__MP.camera;
      E.caixa = ps => { const l = ps.map(p => { v.copy(p).applyMatrix4(cam.matrixWorldInverse); return [v.x / -v.z, v.y / -v.z]; }); return { x0: Math.min(...l.map(p => p[0])), x1: Math.max(...l.map(p => p[0])), y0: Math.min(...l.map(p => p[1])), y1: Math.max(...l.map(p => p[1])) }; };
      E.painel = o => { if (!o || !o.visible || !o.parent) return null; const g = o.geometry.parameters, w = g.width / 2, a = g.height / 2; o.updateWorldMatrix(true, false); return E.caixa([[-w, -a], [w, -a], [w, a], [-w, a]].map(([x, y]) => new T.Vector3(x, y, 0).applyMatrix4(o.matrixWorld))); };
      E.tapa = (a, l) => (a ? Math.max(0, Math.min(a.x1, l.x1) - Math.max(a.x0, l.x0)) * Math.max(0, Math.min(a.y1, l.y1) - Math.max(a.y0, l.y0)) / ((l.x1 - l.x0) * (l.y1 - l.y0)) : 0);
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

  /* quem abre um baú olha para baixo, e o aviso desce com a vista: parava em cima do "X ABRIR BAÚ" do
     baú seguinte. Mede-se o DESENHADO, no plano da vista: os cantos do painel, os da linha do item e a
     faixa pintada no canvas do letreiro */
  it('olhando para o baú, de perto ou de longe, nem o aviso nem a linha do prêmio cobrem o letreiro dele', async t => {
    const { r, solto, deLado } = await h.play(async () => {
      const { G, P, esp, caixa, painel, tapa } = window.__E, MP = window.__MP, T = MP.THREE, cam = MP.camera, dev = window.__xrEmulado, q = new T.Quaternion(), out = [];
      G.Passos.calar(60000); G.Eventos.recomecar(); const b = G.Structures.chestSpots.find(b => !b.trancado && Math.hypot(b.x, b.z) > 60); b.cheio = true;
      const faixa = s => { const cv = s.material.map.image, d = cv.getContext('2d').getImageData(cv.width / 2, 0, 1, cv.height).data; let a = -1, z = -1; for (let y = 0; y < cv.height; y++) if (d[y * 4 + 3] > 100) { if (a < 0) a = y; z = y; } return [0.5 - (z + 1) / cv.height, 0.5 - a / cv.height]; };
      const letreiro = () => {
        const m = MP.scene.getObjectByName('xrInteracaoMarcador'), s = m && m.visible && m.children.find(o => o.isSprite); if (!s) return null;
        const c = s.getWorldPosition(new T.Vector3()), dir = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), cima = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), [y0, y1] = faixa(s), w = s.scale.x / 2;
        return caixa([[-w, y0], [w, y0], [w, y1], [-w, y1]].map(([x, y]) => c.clone().addScaledVector(dir, x).addScaledVector(cima, y * s.scale.y)));
      };
      /* o aviso persegue a vista amortecido, e com a máquina cheia ele demora mais: mede-se parado */
      const parou = async () => { for (let i = 0, antes = 1e9; i < 60; i++) { await esp(100); const p = G.XRHud.item.position, agora = p.x + 3 * p.y + 7 * p.z; if (i > 8 && Math.abs(agora - antes) < 1e-3) return; antes = agora; } };
      const olhar = async (d, graus, giro = 0, soItem = false) => {
        P.pos.set(b.x, G.groundAt(b.x, b.z + d, 999), b.z + d); P.vel.set(0, 0, 0); dev.position.set(0, 1.62, 0); q.setFromEuler(new T.Euler(graus * Math.PI / 180, giro * Math.PI / 180, 0, 'YXZ')); dev.quaternion.set(q.x, q.y, q.z, q.w);
        G.XRHud.mensagem(soItem ? '.' : 'MISSÃO CONCLUÍDA · Baú · +2 granadas', soItem ? 1 : 30000); G.XRHud.itemPego('+45 munição', 30000); await parou();
        cam.updateMatrixWorld(true); const l = letreiro(), a = painel(G.XRHud.aviso), i = painel(G.XRHud.item), acima = a && +(Math.atan(a.y0) * 57.3).toFixed(1);
        return l && i && !a === soItem ? { d, graus, soItem, aviso: +tapa(a, l).toFixed(2), item: +tapa(i, l).toFixed(2), acima } : { d, graus, falta: [!l, !a, !i], acima };
      };
      for (const d of [1.2, 2.2, 5]) { for (const graus of [0, -10, -20, -28, -35, -45]) out.push(await olhar(d, graus)); for (const graus of [-28, -35]) out.push(await olhar(d, graus, 0, true)); }
      const solto = await olhar(30, -20), deLado = await olhar(2.2, -20, 60);
      dev.quaternion.set(0, 0, 0, 1); G.XRHud.mensagem('.', 1); G.XRHud.itemPego('.', 1); return { r: out, solto, deLado };
    });
    t.diagnostic(r.map(x => `${x.d} m ${x.graus}°: ${x.falta ? 'FALTA ' + x.falta : x.soItem ? `só o item ${x.item}` : `aviso ${x.aviso} item ${x.item} a ${x.acima}°`}`).join(' | ') + ` | sem baú: a ${solto.acima}° | baú 60° ao lado: a ${deLado.acima}°`);
    assert.equal(r.filter(x => x.falta).length, 0, 'cenário: letreiro, aviso ou linha do item fora da tela');
    assert.deepEqual(r.filter(x => x.aviso > 0 || x.item > 0), [], 'um pedaço do letreiro ficou coberto (fração da área dele)');
    /* e continua à vista: a borda de baixo a menos de 36° do centro da vista */
    assert.ok(r.every(x => x.acima < 36), `o aviso foi parar a ${Math.max(...r.map(x => x.acima))}° acima de onde se olha`);
    assert.ok(solto.falta && solto.falta[0] && !deLado.falta, 'cenário: a 30 m não há letreiro, e o do baú ao lado segue aceso');
    assert.ok(Math.abs(deLado.acima - solto.acima) < 1, `o baú está 60° ao lado e o aviso subiu de ${solto.acima}° para ${deLado.acima}° sem precisar`);
  });

  /* com o dono do morro perto, a barra de vida dele subia por trás do aviso (52 % dos quadros de uma luta). A barra é a
     que js/chefe.js desenhou naquele quadro, com a mira no peito dele; "livre" é onde o aviso ficaria sem ela */
  it('lutando com o dono do morro, de longe ou de perto, nem o aviso nem a linha do item cobrem a barra de vida dele', async t => {
    const r = await h.play(async () => {
      const { G, P, esp, caixa, painel, tapa } = window.__E, T = window.__MP.THREE, dev = window.__xrEmulado, C = G.Chefe, pe = C.e.group.position, luz = C.malhas[0], out = [];
      const M = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), o = new T.Vector3(), e = new T.Euler();
      const barra = () => { for (let i = 0; luz.visible && i < luz.count; i++) { luz.getMatrixAt(i, M); M.decompose(p, q, s); if (Math.abs(s.x - 0.94) < 0.001 && Math.abs(s.y - 0.11) < 0.001) return caixa([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]) => new T.Vector3(x, y, 0).applyMatrix4(M))); } return null; };
      G.Passos.calar(60000); G.Eventos.recomecar(); P.pos.set(527.4, 56.5, 22.6); await esp(400); C.acordar(); await esp(400);
      for (const d of [8, 6.5, 5.5, 4.8, 4.2, 3.4, 2.6]) {
        const x = { d, n: 0, livre: 0, aviso: 0, item: 0, mira: 0, alto: 0 }; out.push(x);
        for (let i = 0; i < 70; i++) {
          P.pos.set(pe.x, pe.y + 0.02, pe.z - d); P.vel.set(0, 0, 0); G.XRHud.mensagem('MISSÃO CONCLUÍDA · Baú · +2 granadas', 30000); G.XRHud.itemPego('+45 munição', 30000);
          G.XR.rig.getWorldQuaternion(q); const giro = e.setFromQuaternion(q, 'YXZ').y; o.setFromMatrixPosition(window.__MP.camera.matrixWorld);
          q.setFromEuler(e.set(Math.atan2(pe.y + 1.15 - o.y, Math.hypot(pe.x - o.x, pe.z - o.z)), Math.atan2(o.x - pe.x, o.z - pe.z) - giro, 0, 'YXZ')); dev.position.set(0, 1.62, 0); dev.quaternion.set(q.x, q.y, q.z, q.w);
          await esp(25); if (i < 24) continue;
          const b = barra(), a = painel(G.XRHud.aviso), l = painel(G.XRHud.item); if (!b || !a || !l) continue;
          x.n++; if (b.y1 > 0.24 - 0.0714 && b.y0 < 0.24 + 0.0714) x.livre++; if (tapa(a, b) > 0) x.aviso++; if (tapa(l, b) > 0) x.item++; if (a.y0 < 0.03) x.mira++; x.alto = Math.max(x.alto, +(Math.atan((a.y0 + a.y1) / 2) * 57.3).toFixed(1));
        }
      }
      C.recomecar(); dev.quaternion.set(0, 0, 0, 1); G.XRHud.mensagem('.', 1); G.XRHud.itemPego('.', 1); return out;
    });
    t.diagnostic(r.map(x => `${x.d} m: ${x.n} quadros, no lugar livre cobriria ${x.livre}, aviso ${x.aviso}, item ${x.item}, na mira ${x.mira}, até ${x.alto}°`).join(' | '));
    const soma = k => r.reduce((a, x) => a + x[k], 0), n = soma('n');
    assert.ok(r.every(x => x.n > 20) && soma('livre') > n * 0.3, 'cenário: sem barra na tela, ou ela nunca chegou ao lugar do aviso');
    assert.ok(soma('aviso') <= n * 0.02, `o aviso cobriu a barra em ${soma('aviso')} de ${n} quadros`); assert.ok(soma('item') <= n * 0.02, `a linha do item cobriu a barra em ${soma('item')} de ${n} quadros`);
    assert.ok(soma('mira') <= n * 0.02, `o aviso desceu até a mira em ${soma('mira')} de ${n} quadros`); assert.ok(r.every(x => x.alto < 23), `o aviso subiu a ${Math.max(...r.map(x => x.alto))}°`);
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
      out.longe = await le(vai(0, 40));
      /* os tempos da estrada (js/frete.js, js/lanchonete.js): na página, #invOvos e #invLanche */
      const poe = (id, x) => () => { const e = document.getElementById(id); e.hidden = !x; if (x) e.children[1].textContent = x; };
      out.lanche = await le(poe('invLanche', '2:41')); out.ovos = await le(poe('invOvos', '12 · 1:20')); poe('invOvos')(); out.semNada = await le(poe('invLanche')); return out;
    });
    const diz = l => l.map(x => x.s).join(' | ');
    t.diagnostic(`${r.total} no morro. dentro: ${diz(r.dentro)} // ${diz(r.menos)} // ${diz(r.fim)} // longe: ${diz(r.longe)}`);
    assert.ok(r.aceso, 'cenário: o painel do pulso não acendeu'); assert.ok(r.faltam > 20 && r.depois <= r.faltam - 5, `cenário: ${r.faltam} → ${r.depois}`);
    assert.ok(diz(r.dentro).includes(`FALTAM ${r.faltam}`), diz(r.dentro)); assert.ok(diz(r.menos).includes(`FALTAM ${r.depois}`), diz(r.menos));
    assert.match(diz(r.fim), /MORRO \| DOMINADO/); assert.ok(!/MORRO|FALTAM|DOMINADO/.test(diz(r.longe)), 'fora do morro o contador não interessa');
    const feed = r.menos.filter(x => /^Contenção|^Segurança/.test(x.s));
    assert.ok(feed.length && feed.every(x => /: (munição|kit médico|granada|carne|colete (leve|tático|pesado))$/.test(x.s)), `linha de abate cortada: ${diz(feed)}`);
    assert.match(diz(r.lanche), /LANCHE \| 2:41/); assert.match(diz(r.ovos), /OVOS \| 12 · 1:20/); assert.ok(!/OVOS|LANCHE/.test(diz(r.semNada)), diz(r.semNada));
    for (const l of [r.dentro, r.menos, r.fim, r.lanche, r.ovos]) for (const a of l) {
      assert.ok(a.x0 >= 10 && a.x1 <= 502, `"${a.s}" sai do painel`);
      for (const b of l) assert.ok(a === b || a.y !== b.y || a.x1 + 12 <= b.x0 || b.x1 + 12 <= a.x0, `"${a.s}" e "${b.s}" um em cima do outro`);
    }
  });
});
