/* ================================================================
   O CARRO QUE O MOTORISTA LARGA NA PISTA (js/transito.js, só no solo), no laço do jogo.

   Medido em 792598c, com o jogador saindo da garagem da oficina de carro no caminho do caminhão do trânsito:
   em 7 de 7 batidas o caminhão parou onde a batida o jogou, a 5,6–12,7 m do eixo e 4,8° a 66,8° torto, na frente da
   oficina, e com o jogador a 300 m e olhando para o outro lado não andou 1 cm em 40 s: ninguém o tirava dali.
   E o caminhão encostado (desvio de quem vem na contramão, pneu, motor) batia de frente na ponta do guard-rail e
   parava atravessado em 8 de 9 trechos: o centro dele ia a 4,8 m do eixo, a lâmina está a 5,86 m, e ele tem 1,05 m de
   meia largura (1 cm de folga, e o acerto da faixa o jogava 0,5 m além do ponto).

   ÂNCORAS: a pose do corpo na física (projetada na pista) e o contato dele com os corpos da pista no cannon
   (o evento `collide`, com `sourceId: 'pista'`).
   REINJEÇÕES: `c.bateu` falso em `parar`, o carro para na faixa (lado 1,9); sem `devolverLargados`, ele fica onde
   parou; sem a conta da vaga, ele volta com o jogador ao lado dela; sem o teste de vista, ele some à vista de quem
   olha de 110–130 m numa reta (de perto quem o segura é a distância; o lugar de onde se olha sai dos pixels dele na tela); FOLGA_GUARDA em 0 ou o acerto somando a caminho da faixa,
   o caminhão bate no guard-rail; sem o `consertar` em `devolverLargados`, ele volta com 35 % de vida e o pneu murcho, e o
   trânsito não o tira mais da vaga. Porta 29947.
   ================================================================ */
'use strict';
/* global D */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME } = require('./helpers/harness');
const { palcoDoTransito } = require('./helpers/transito-pagina');

describe('O carro que o motorista larga na pista', { skip: !CHROME && 'Chrome não encontrado', timeout: 420000 }, () => {
  let h;
  before(async () => {
    h = await palcoDoTransito(29947);
    await h.play(async () => {
      const { E } = D, T = D.MP.THREE, { projetar } = await import('/js/transito.js');
      { const r = document.getElementById('setAutoRes'); r.value = '0'; r.onchange(); }   // com a máquina cheia a resolução caía, e o carro a 120 m sumia da conta de pixels
      /* a pose na pista: o lado do eixo na mão do carro e o quanto ele está torto (0 alinhado, 90 atravessado) */
      D.naPista = c => {
        const b = c.v.chassisBody, p = b.position, q = projetar(E, c.q.s, p.x, p.z, {}), a = E.pontoEm(q.s);
        const f = new T.Vector3(1, 0, 0).applyQuaternion(b.quaternion); let e = Math.abs(Math.atan2(f.z, f.x) - Math.atan2(a.tz, a.tx)) % (2 * Math.PI);
        if (e > Math.PI) e = 2 * Math.PI - e;
        return { lado: q.lado * c.dir, torto: (e > Math.PI / 2 ? Math.PI - e : e) * 180 / Math.PI, vel: b.velocity.length() };
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('batido ANDANDO: encosta antes de descer, alinhado; e volta para a vaga só longe e fora da vista', async () => {
    const r = await h.play(async () => {
      const { G, MP, E, Tr } = D, QA = window.QA;
      /* o caminhão fica na vaga: o que ele sofre está no outro caso */
      const trucks = [...Tr.casas.keys(), ...G.Car.vehicles].filter(v => v.cfg.engine === 'truck'); for (const v of trucks) v.modelStatus = 'hold';
      D.por(1500, 6); const c = D.carro(); for (const v of trucks) v.modelStatus = 'ready';
      if (!c) return { semCarro: 1 };
      c.perfil = 'medroso'; for (let i = 0; i < 200; i++) QA.tick(1);
      /* a batida é a porta que o confronto usa (`Transito.parar(v, 'batida')`; quem a mede é test/confronto-jogo): aqui o tranco é dado no corpo */
      const b = c.v.chassisBody, antes = D.naPista(c); b.angularVelocity.y += 0.6;
      const out = { antes, parou: Tr.parar(c.v, 'batida'), parar: c.parar };
      let k = 0; for (; k < 60 * 12 && Tr.rodando.includes(c); k++) QA.tick(1);
      out.desceuEm = k / 60; out.parado = D.naPista(c); out.alerta = !!c.v.alerta;
      const casa = Tr.casas.get(c.v), naCasa = () => Math.hypot(b.position.x - casa.x, b.position.z - casa.z);
      /* perto, olhando para ele: não some, mesmo passado o prazo */
      { const e = E.pontoEm(c.q.s); QA.reset(b.position.x + e.tz * c.dir * 14, b.position.z - e.tx * c.dir * 14); MP.player.invulnUntil = 1e12; out.aoLado = Math.hypot(MP.player.pos.x - b.position.x, MP.player.pos.z - b.position.z); }
      for (let i = 0; i < 45 * 30; i++) { QA.aimAt(b.position.x, b.position.y + 1, b.position.z); QA.tick(1, 1 / 30); }
      out.vistoNaCasa = naCasa();
      /* longe dos dois (o guincho pede LONGE_M), olhando para ele: é a vista que o segura, não a distância. O lugar se escolhe pela
         TELA (pixels que o carro muda), não pela visada do jogo: de um lugar escolhido a esmo, a curva ou o morro o tapavam */
      const { GUINCHO } = await import('/js/guincho.js'), plano = (a, o) => Math.hypot(a.x - o.x, a.z - o.z);
      const gl = MP.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, A = new Uint8Array(W * H * 4), B = new Uint8Array(W * H * 4);
      const foto = buf => { MP.scene.updateMatrixWorld(true); delete MP.composer.render; MP.composer.render(); MP.composer.render = () => {}; gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf); };
      const malhas = []; c.v.group.traverse(o => { if (o.isMesh && o.visible) malhas.push(o); });   // as MALHAS: com o grupo escondido o carro sai da vaga do estrago
      const naTela = () => { foto(A); for (const o of malhas) o.visible = false; foto(B); for (const o of malhas) o.visible = true; let n = 0; for (let i = 0; i < A.length; i += 4) if (Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])) > 24) n++; return n; };
      /* o carro largado vai para uma reta (2170–2665 do circuito), no acostamento (na altura da pista, que pode passar acima do
         relevo): longe da vaga de todos, e nela nada tapa a vista */
      const r0 = E.pontoEm(2400), ang = Math.atan2(-r0.tz * c.dir, r0.tx * c.dir), rx = r0.x - r0.tz * c.dir * 3.8, rz = r0.z + r0.tx * c.dir * 3.8;
      b.position.set(rx, Math.max(MP.heightAt(rx, rz), E.em(rx, rz).y) + 1, rz); b.quaternion.set(0, Math.sin(ang / 2), 0, Math.cos(ang / 2)); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
      b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
      c.q.s = 2400; c.v.group.position.set(b.position.x, b.position.y, b.position.z); c.v.group.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);   // o desenho segue o corpo no quadro, e aqui não há quadro
      /* sem quadro no meio: longe do jogador e fora da vista, ele voltaria no quadro seguinte. A câmera vai a cada lugar só para a foto */
      let ve = null;
      for (const m of [-130, -110, 130, 110]) {
        const l = E.pontoEm(2400 + m * c.dir);
        if (plano(l, b.position) < GUINCHO.LONGE_M + 5 || plano(l, casa) < GUINCHO.LONGE_M + 5) continue;
        MP.camera.position.set(l.x, Math.max(MP.heightAt(l.x, l.z), E.em(l.x, l.z).y) + 1.62, l.z); MP.camera.lookAt(b.position.x, b.position.y, b.position.z); MP.camera.updateMatrixWorld(true);
        const n = naTela(); if (!ve || n > ve.n) ve = { n, x: l.x, z: l.z };
      }
      out.naLista = Tr.largados.some(l => l.v === c.v);
      QA.reset(ve.x, ve.z); MP.player.invulnUntil = 1e12;
      out.longe = [plano(MP.player.pos, b.position), plano(MP.player.pos, casa)].map(m => +m.toFixed(1)); out.guincho = GUINCHO.LONGE_M; out.pixels = ve.n;
      for (let i = 0; i < 30; i++) { QA.aimAt(b.position.x, b.position.y + 1, b.position.z); QA.tick(1, 1 / 30); }
      out.naReta = D.naPista(c);
      /* `QA.aimAt` vira o JOGADOR (a vista de quem vê, js/transito.js `visto`, é a dele); o `D.olhar` só a câmera daquele quadro */
      for (let i = 0; i < 45 * 30; i++) { QA.aimAt(b.position.x, b.position.y + 1, b.position.z); QA.tick(1, 1 / 30); }
      out.vistoDeLonge = naCasa();
      /* o jogador perto da VAGA e longe do carro: não volta, senão o carro nasce na frente dele */
      QA.reset(casa.x + 30, casa.z); MP.player.invulnUntil = 1e12; out.daVaga = plano(MP.player.pos, casa); out.doCarro = plano(MP.player.pos, b.position);
      for (let i = 0; i < 8 * 30; i++) { QA.aimAt(casa.x + 300, MP.player.pos.y + 1.6, casa.z); QA.tick(1, 1 / 30); }
      out.pertoDaVaga = naCasa();
      /* longe e de costas: volta */
      const p = E.pontoEm(2400 + 320 * c.dir), atras = E.pontoEm(2400 + 700 * c.dir);
      QA.reset(p.x, p.z); MP.player.invulnUntil = 1e12;
      let j = 0; for (; j < 60 * 30 && naCasa() > 1.5; j++) { QA.aimAt(atras.x, MP.player.pos.y + 1.6, atras.z); QA.tick(1, 1 / 30); }
      out.voltouEm = naCasa() <= 1.5 ? j / 30 : null; out.alertaNaCasa = !!c.v.alerta; out.naCasa = naCasa();
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(!r.semCarro, 'nenhum carro nasceu');
    assert.ok(r.parou); assert.equal(r.parar, 'batida');
    assert.ok(r.antes.vel > 6 && r.antes.lado > 0 && r.antes.lado < 3, `cenário: andando na mão dele (${JSON.stringify(r.antes)})`);
    assert.ok(r.desceuEm < 10, `não parou em 10 s (${r.desceuEm})`);
    assert.ok(r.parado.lado > 3.6, `parou na faixa, a ${r.parado.lado.toFixed(2)} m do eixo: encostado, o meio do carro passa de 3,6 m`);
    assert.ok(r.parado.torto < 10, `parou ${r.parado.torto.toFixed(1)}° torto`);
    assert.ok(r.alerta, 'largado sem o pisca-alerta');
    assert.ok(r.aoLado < 30, `cenário: o jogador a ${r.aoLado} m do carro`);
    assert.ok(r.vistoNaCasa > 50, `sumiu debaixo do olho do jogador (a ${r.vistoNaCasa.toFixed(1)} m da vaga)`);
    assert.ok(r.naLista, 'cenário: o carro não estava entre os largados');
    assert.ok(r.longe[0] > r.guincho && r.longe[1] > r.guincho, `cenário: o jogador perto demais para o guincho (${r.longe})`);
    assert.ok(r.pixels >= 8, `cenário: de nenhum lugar a 110–130 m o carro aparecia na tela (${r.pixels} pixels)`);
    assert.ok(r.vistoDeLonge > 50, `sumiu à vista do jogador a ${r.longe[0]} m (a ${r.vistoDeLonge.toFixed(1)} m da vaga)`);
    assert.ok(r.daVaga < 60 && r.doCarro > r.guincho, `cenário: ${r.daVaga} m da vaga, ${r.doCarro} do carro`);
    assert.ok(r.pertoDaVaga > 50, 'voltou para a vaga com o jogador a 30 m dela');
    assert.ok(r.voltouEm !== null, `longe e fora da vista, não voltou para a vaga em 60 s (a ${r.naCasa.toFixed(1)} m dela)`);
    assert.ok(!r.alertaNaCasa, 'na vaga com o pisca-alerta');
  });

  /* A BATIDA DE VERDADE: o carro do jogador, pela física, de frente (a 8 e a 14 m/s, e fica ali, bico com bico) e de lado (a 12 m/s,
     no meio dele). Medido em 215ceaa com 18 batidas assim (sonda com a mesma conta, nos dois sentidos da pista): 15 paravam na faixa
     ou mais de 10° tortos, a 0,6–1,6 s da batida. A de frente que o parava contava "não andava" (a velocidade de DEPOIS da batida);
     a parada da batida o fazia descer antes de sair do lugar; o carro do jogador colado na frente não o deixava encostar; e a de lado
     o jogava para a outra mão, de onde ele cruzava a pista de volta. Depois, 2 de 18: as duas de lado, com o carro do jogador
     prensado na lateral dele. A 14 m/s de frente o carro do jogador fica colado no bico dele: sem a ré, 2 de 3 desciam na faixa
     (contra 0 de 11 com ela). A 14 m/s de lado e de quina ele
     fica atravessado: para fora da pista, e ali para.
     ÂNCORA: a pose do corpo na física quando o motorista desce */
  it('batido com força pelo carro do jogador, de frente e de lado: encosta alinhado antes de descer', async () => {
    const r = await h.play(async () => {
      const { G, MP, E, Tr } = D, QA = window.QA, T = MP.THREE, Car = G.Car, out = [];
      for (const [cen, S, lad] of [['frente14', 2580, 9], ['frente', 900, -9], ['lado', 3300, 9], ['frente14', 1500, -9], ['frente14', 600, 9], ['lado', 2000, -9], ['lado14', 1800, 9], ['quina14', 2800, 9], ['quina14', 2000, -9]]) {
        G.restartMatch(); for (const e of G.Enemies.list) if (e !== G.Confronto.e) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; if (e.group) e.group.visible = false; }
        MP.player.invulnUntil = 1e12; QA.tick(2);
        const meu = Car.vehicles.find(v => !v.destruido && v.cfg.name === 'ESPORTIVO GT' && !Tr.rodando.some(q => q.v === v));
        const pb = meu.chassisBody.position; QA.reset(pb.x + 2.5, pb.z); G.tryToggleCar(); QA.tick(2);
        if (!G.state.driving) { out.push({ cen, naoEntrou: 1 }); continue; }
        const mb = Car.atual.chassisBody, pousar = (x, z, q, vx, vz) => {
          mb.position.set(x, MP.groundAt(x, z, 999) + 0.7, z); mb.quaternion.set(q.x, q.y, q.z, q.w); mb.velocity.set(vx, 0, vz); mb.angularVelocity.set(0, 0, 0);
          for (const n of ['previousPosition', 'interpolatedPosition']) mb[n].copy(mb.position);
          for (const n of ['previousQuaternion', 'interpolatedQuaternion']) mb[n].copy(mb.quaternion);
        };
        const a = E.pontoEm(S); pousar(a.x - a.tz * lad, a.z + a.tx * lad, mb.quaternion, 0, 0); QA.tick(30);
        const trucks = [...Tr.casas.keys(), ...Car.vehicles].filter(v => v.cfg.engine === 'truck' && v !== Car.atual); for (const v of trucks) v.modelStatus = 'hold';
        while (Tr.rodando.length) { Tr.ligado = false; Tr.ligado = true; }
        let c = null; for (let i = 0; i < 2700 && !c; i++) { QA.tick(1); c = Tr.rodando[0]; }
        for (const v of trucks) v.modelStatus = 'ready';
        if (!c) { out.push({ cen, semCarro: 1 }); G.tryToggleCar(); QA.tick(2); continue; }
        c.perfil = 'medroso'; for (let i = 0; i < 150; i++) QA.tick(1);
        const b = c.v.chassisBody, w = new T.Vector3(1, 0, 0).applyQuaternion(b.quaternion).setY(0).normalize(), V = D.vel(c), antes = D.naPista(c);
        const giro = ang => new T.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ang));
        if (cen === 'frente') pousar(b.position.x + w.x * 6.5, b.position.z + w.z * 6.5, giro(Math.PI), -w.x * 8, -w.z * 8);
        else if (cen === 'frente14') pousar(b.position.x + w.x * 8, b.position.z + w.z * 8, giro(Math.PI), -w.x * 14, -w.z * 14);
        else if (cen === 'quina14') { const n = new T.Vector3(-w.z, 0, w.x), x = b.position.x + w.x * (2 + V * 0.4), z = b.position.z + w.z * (2 + V * 0.4), d = n.clone().add(w).multiplyScalar(-Math.SQRT1_2); pousar(x - d.x * 5, z - d.z * 5, giro(Math.PI * 0.75), d.x * 14, d.z * 14); }
        else { const n = new T.Vector3(-w.z, 0, w.x), k = cen === 'lado14' ? 14 : 12, x = b.position.x + w.x * V * 0.45, z = b.position.z + w.z * V * 0.45; pousar(x + n.x * 5.5, z + n.z * 5.5, giro(-Math.PI / 2), -n.x * k, -n.z * k); }
        let i = 0, longe = 0, pedalFora = 0;
        for (; i < 60 * 16 && Tr.rodando.includes(c); i++) { QA.tick(1); const l = Math.abs(D.naPista(c).lado); if (c.parar && l > longe) longe = l; if (c.parar && l > 6.5 && c.cmd.gas > 0) pedalFora++; }
        out.push({ cen, S, V: +V.toFixed(1), antes, motivo: c.parar, desceuEm: Tr.rodando.includes(c) ? null : +(i / 60).toFixed(2), fim: D.naPista(c), longe: +longe.toFixed(1), pedalFora });
        G.tryToggleCar(); QA.tick(2);
      }
      return out;
    });
    for (const o of r) console.log('      ' + JSON.stringify(o));
    /* o lugar em que o trânsito nasce é sorteado: uma ou outra batida passa raspando e não conta. Das que contam, a régua é do conjunto:
       em 215ceaa 26 de 30 ficavam na faixa ou tortas; hoje, perto de 1 em 9 */
    const v = r.filter(o => o.motivo === 'batida' && o.antes.vel > 6);
    assert.ok(v.length >= 6, `cenário: só ${v.length} de ${r.length} batidas fortes com o carro andando (${JSON.stringify(r)})`);
    assert.ok(v.every(o => o.desceuEm !== null), 'bateu e o motorista não desceu em 16 s');
    /* encostado e alinhado (o meio do carro a mais de 3,6 m do eixo, de qualquer lado) ou fora da pista */
    const bem = o => (Math.abs(o.fim.lado) > 3.6 && o.fim.torto < 10) || Math.abs(o.fim.lado) > 5, mal = v.filter(o => !bem(o)).map(o => [o.cen, o.S, o.fim]);
    assert.ok(mal.length <= v.length / 3, `parou na faixa ou torto em ${mal.length} de ${v.length}: ${JSON.stringify(mal)}`);
    /* atravessado pela batida e já fora da pista, ele seguia acelerando atrás do alinhamento: 8 de 27, até 25 m do eixo */
    assert.ok(r.every(o => o.pedalFora === 0 && o.longe < 13), `saiu dirigindo para fora da pista: ${JSON.stringify(r.filter(o => o.pedalFora || o.longe >= 13))}`);
  });

  it('o caminhão encostado passa rente ao guard-rail sem bater nele nem parar', async () => {
    const r = await h.play(async () => {
      const { G, MP, E, Tr } = D, QA = window.QA, { projetar } = await import('/js/transito.js'), { moveisDaPista } = await import('/js/paradas.js');
      if (Tr.casas.size < 4) D.carro();   // a vaga de cada um é guardada no primeiro nascer
      const cam = [...Tr.casas.keys()].find(v => v.cfg.engine === 'truck');
      if (!cam) return { semCaminhao: 1 };
      /* os trechos de guard-rail do circuito, do dado (js/paradas.js): [de, até, lado] */
      const trechos = [];
      for (const g of moveisDaPista(E, MP.heightAt).corpos.filter(o => o.hy === 0.6)) {
        const q = E.em(g.x, g.z); if (!q || q.via !== 0) continue;
        const a = E.pontoEm(q.s), l = Math.sign(-(g.x - a.x) * a.tz + (g.z - a.z) * a.tx), t = trechos.find(t => t[2] === l && q.s > t[0] - 15 && q.s < t[1] + 15);
        if (t) { t[0] = Math.min(t[0], q.s); t[1] = Math.max(t[1], q.s); } else trechos.push([q.s, q.s, l]);
      }
      const longos = trechos.filter(t => t[1] - t[0] > 5 && t[0] > 60 && t[1] < E.comprimento - 60);
      let bate = 0; cam.chassisBody.addEventListener('collide', ev => { if (ev.body && ev.body.userData && ev.body.userData.sourceId === 'pista' && ev.body.shapes[0].halfExtents.y === 0.6) bate++; });
      const out = [];
      /* de 40 m antes (ainda indo para o acostamento) e de 90 (já encostado, onde não há guard-rail, mais para fora) */
      for (const [a, b, l, antes] of longos.flatMap(t => [[...t, 40], [...t, 90]])) {
        const outros = [...Tr.casas.keys()].filter(v => v !== cam); for (const o of outros) o.modelStatus = 'hold';
        let c = null; Tr.ligado = false; Tr.ligado = true;
        const p0 = E.pontoEm((a + E.comprimento / 2) % E.comprimento); QA.reset(p0.x + p0.tz * l * 20, p0.z - p0.tx * l * 20); MP.player.invulnUntil = 1e12;   // longe da vaga dele: perto, ele não sai
        for (let i = 0; i < 3000 && !c; i++) { QA.tick(1); c = Tr.rodando.find(r => r.v === cam); }
        for (const o of outros) o.modelStatus = 'ready';
        if (!c) { out.push({ a, semCarro: 1 }); continue; }
        /* antes do trecho, no meio da mão de quem tem o guard-rail à direita, a 7 m/s */
        const dir = l, s0 = dir > 0 ? Math.max(5, a - antes) : Math.min(E.comprimento - 5, b + antes), q = E.pontoEm(s0), x = q.x - q.tz * dir * 1.9, z = q.z + q.tx * dir * 1.9, ang = Math.atan2(-q.tz * dir, q.tx * dir), bo = cam.chassisBody;
        G.Car.wake(cam); bo.position.set(x, MP.heightAt(x, z) + 1, z); bo.quaternion.set(0, Math.sin(ang / 2), 0, Math.cos(ang / 2)); bo.velocity.set(q.tx * dir * 7, 0, q.tz * dir * 7); bo.angularVelocity.set(0, 0, 0);
        bo.previousPosition.copy(bo.position); bo.interpolatedPosition.copy(bo.position); bo.previousQuaternion.copy(bo.quaternion); bo.interpolatedQuaternion.copy(bo.quaternion);
        c.dir = dir; c.q.s = s0; c.q.faixa = 1.9; c.q.acerto = 0; c.ladoAntes = NaN;
        bate = 0; let minV = 99, k = 0;
        for (; k < 60 * 40; k++) {
          c.desvio = G.state.gameTime;    // quem vem de frente na contramão (js/transito.js `deFrente`): encosta
          if (k % 30 === 0) { const p = bo.position; QA.reset(p.x + q.tz * dir * 20, p.z - q.tx * dir * 20); MP.player.invulnUntil = 1e12; }
          QA.tick(1);
          if (!Tr.rodando.includes(c)) break;
          const pr = projetar(E, c.q.s, bo.position.x, bo.position.z, {});
          if (k > 60 && pr.s > a - 10 && pr.s < b + 10) minV = Math.min(minV, bo.velocity.length());
          if ((pr.s - (dir > 0 ? b : a)) * dir > 20) break;
        }
        out.push({ a: Math.round(a), b: Math.round(b), l, antes, bate, minV: +minV.toFixed(2), faixa: +c.q.faixa.toFixed(2), rodando: Tr.rodando.includes(c) });
      }
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(!r.semCaminhao, 'sem caminhão na frota da estrada');
    assert.ok(r.length >= 12 && r.every(t => !t.semCarro && t.rodando), `cenário: o caminhão passou pelos trechos (${JSON.stringify(r)})`);
    assert.ok(r.every(t => t.faixa > 3.9), 'cenário: ele estava encostado');
    const bateram = r.filter(t => t.bate > 0), pararam = r.filter(t => t.minV < 3);
    assert.equal(bateram.length, 0, `bateu no guard-rail em ${bateram.length} de ${r.length} trechos: ${JSON.stringify(bateram)}`);
    assert.equal(pararam.length, 0, `parou em ${pararam.length} de ${r.length} trechos`);
  });

  /* O LARGADO VOLTA INTEIRO, como o destruído do guincho: quem o largou o levou embora e o consertou. Medido em 215ceaa: com o pneu
     furado pelo tiro e a vida em 35 %, ele voltava à vaga com os 35 % e o pneu murcho, e o trânsito nunca mais o tirava de lá (a
     vaga só solta carro de vida cheia, js/transito.js `livre`): cada carro assim era um a menos na estrada até o JOGAR DE NOVO.
     ÂNCORAS: a vida do item (a que o servidor e a oficina escrevem), o raio da roda na física e o carro andando de novo na pista */
  it('largado com estrago (pneu furado e vida baixa) volta inteiro para a vaga, e o trânsito o usa de novo', async () => {
    const r = await h.play(async () => {
      const { G, MP, E, Tr } = D, QA = window.QA, T = MP.THREE, plano = (a, o) => Math.hypot(a.x - o.x, a.z - o.z);
      const trucks = [...Tr.casas.keys(), ...G.Car.vehicles].filter(v => v.cfg.engine === 'truck'); for (const v of trucks) v.modelStatus = 'hold';
      D.por(1500, 6); const c = D.carro(); for (const v of trucks) v.modelStatus = 'ready';
      if (!c) return { semCarro: 1 };
      c.perfil = 'medroso'; for (let i = 0; i < 200; i++) QA.tick(1);
      const v = c.v, b = v.chassisBody, W = v.vehicle.wheelInfos, it = G.Veiculos.itens.find(i => i.ref === v), raios = W.map(w => w.radius), casa = Tr.casas.get(v);
      /* o tiro no pneu pelo fire(), de lado e à frente dele, quando a roda do lado do jogador passa a menos de 11 m */
      const w = new T.Vector3(1, 0, 0).applyQuaternion(b.quaternion).setY(0).normalize();
      QA.reset(b.position.x - w.z * 9 + w.x * 14, b.position.z + w.x * 9 + w.z * 14); MP.player.invulnUntil = 1e12; G.switchWeapon(0); QA.tick(30);
      let furou = false;
      for (let i = 0; i < 400 && !furou; i++) {
        let k = -1, bd = 1e9; W.forEach((q, j) => { const p = q.worldTransform.position, d = Math.hypot(p.x - MP.player.pos.x, p.z - MP.player.pos.z); if (d < bd) { bd = d; k = j; } });
        if (bd < 11) { const p = W[k].worldTransform.position; QA.aimAt(p.x, p.y, p.z); G.gun.mag = 30; G.gun.reloading = false; G.gun.lastShot = -99; G.mouse.clicked = G.mouse.shooting = true; QA.tick(1); G.mouse.clicked = G.mouse.shooting = false; furou = true; }
        else QA.tick(1);
      }
      for (let i = 0; i < 60 * 12 && Tr.rodando.includes(c); i++) QA.tick(1);
      const out = { furou, largado: !Tr.rodando.includes(c), motivo: c.parar };
      G.Veiculos.aplicarVida(it.id, it.vidaMax * 0.35);   // mais tiros na lataria, sem que ele reaja a eles: já desceu
      QA.tick(2);
      out.antes = { vida: +(it.vida / it.vidaMax).toFixed(3), murcha: Math.min(...W.map((q, j) => q.radius / raios[j])), estrago: +(v.estrago || 0).toFixed(3) };
      /* longe dos dois e de costas: volta */
      let lugar = null;
      for (const m of [320, -320, 500, -500, 700, -700]) { const p = E.pontoEm(c.q.s + m), atras = E.pontoEm(c.q.s + m * 2.2); if (plano(p, b.position) > 150 && plano(p, casa) > 150) { lugar = [p, atras]; break; } }
      if (!lugar) return { ...out, semLugar: 1 };
      QA.reset(lugar[0].x, lugar[0].z); MP.player.invulnUntil = 1e12;
      const naCasa = () => plano(b.position, casa);
      let j = 0; for (; j < 90 * 30 && naCasa() > 1.5; j++) { QA.aimAt(lugar[1].x, MP.player.pos.y + 1.6, lugar[1].z); QA.tick(1, 1 / 30); }
      out.voltouEm = naCasa() <= 1.5 ? j / 30 : null;
      for (let i = 0; i < 60; i++) QA.tick(1);
      out.depois = { vida: +(it.vida / it.vidaMax).toFixed(3), murcha: Math.min(...W.map((q, k) => q.radius / raios[k])), estrago: +(v.estrago || 0).toFixed(3), luz: v.luzQuebrada || 0 };
      /* o trânsito o tira da vaga de novo: os outros seguros, e o jogador na pista longe da vaga dele */
      const outros = [...Tr.casas.keys()].filter(q => q !== v); for (const q of outros) q.modelStatus = 'hold';
      let p0 = null; for (let s = 0; s < E.comprimento && !p0; s += 50) { const a = E.pontoEm(s); if (plano(a, casa) > 250) p0 = a; }
      Tr.ligado = false; Tr.ligado = true; QA.reset(p0.x - p0.tz * 8, p0.z + p0.tx * 8); MP.player.invulnUntil = 1e12;
      let de = null; for (let i = 0; i < 3000 && !de; i++) { QA.tick(1); de = Tr.rodando.find(q => q.v === v); }
      for (const q of outros) q.modelStatus = 'ready';
      out.rodaDeNovo = !!de;
      if (de) { for (let i = 0; i < 180; i++) QA.tick(1); out.velDeNovo = +D.vel(de).toFixed(2); }
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(!r.semCarro && !r.semLugar && r.furou && r.largado && r.motivo === 'pneu', `cenário: ${JSON.stringify(r)}`);
    assert.ok(r.antes.vida < 0.4 && r.antes.murcha < 0.8 && r.antes.estrago > 0, `cenário: largado sem estrago ${JSON.stringify(r.antes)}`);
    assert.ok(r.voltouEm !== null, 'longe e fora da vista, não voltou para a vaga');
    assert.ok(r.depois.vida === 1 && r.depois.murcha > 0.999 && r.depois.estrago === 0 && r.depois.luz === 0, `voltou para a vaga estragado: ${JSON.stringify(r.depois)}`);
    assert.ok(r.rodaDeNovo && r.velDeNovo > 4, `o trânsito não o usou de novo (${JSON.stringify(r)})`);
  });
});
