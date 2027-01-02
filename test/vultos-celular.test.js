/* Quem está a pé na beira da pista se vê de longe na tela do celular (js/vultos.js).
   Medido em f607b4b, 844 × 390 deitado, resolução cheia, de dia: um pedestre a 4,6 m do eixo, visto do volante,
   mudava 17 pixels a 51 m, 9 a 65 m, 3 a 104 m e 4 a 134 m. A 90 km/h, 65 m são 2,6 s. De noite o vulto tem a luz do corpo
   (não brilha), e além do facho do farol os dois somem no asfalto escuro.
   DE NOITE, A FAIXA REFLETIVA (js/vultos.js, RETRO_M), numa reta (s = 3290), farol aceso: em 792598c, nenhum pixel claro dele
   (150 acima do mesmo pixel sem ele, na soma dos canais) a 80, 100 e 130 m; com ela, 4, 6 e 5. A 60 m o corpo ainda se vê
   (9 a 11 pixels) e a faixa dá 1 a 4. A pé, sem farol, nenhum; e de lado, longe do farol, nenhum (sem a conta do ângulo, 3).
   O MOTORISTA ARMADO (js/confronto.js) entra pelo `incluir`: de dia, a 78 m, mudava 6 a 7 pixels (3 subidas), e com o vulto 12 a 18;
   a 72 m o corpo sozinho dá de 3 a 28, conforme a pose. Ele some a 80 m do jogador.
   A medida é a diferença de pixels entre o quadro com ele e o mesmo quadro sem ele (canal > 24), no laço do jogo:
   o vulto sai do Civis.update, que é o do jogo. E o contrário: longe da pista, ninguém vira vulto, e de perto o
   vulto não desenha (o corpo já basta). */
/* global D */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame } = require('./helpers/harness.js');
const { prepararRacha } = require('./helpers/racha-pagina.js');

describe('vulto de quem está na beira da pista, no celular', { timeout: 600000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 29914, online: false, transito: true, viewport: { width: 844, height: 390 }, query: '?mobile=1' });
    await prepararRacha(h);
    await h.play(() => { const a = document.getElementById('setAutoRes'); a.value = '0'; a.onchange(); });
  });
  after(async () => { if (h) await h.close(); });

  /* o pedestre a `lado` m do eixo em S, o carro `d` m antes; devolve os pixels que ele muda, os que só o corpo muda
     (o vulto fora da cena) e se havia vulto para desenhar */
  const medir = (d, lado, tod, { S = 1780, quem = 'civil', aPe = false, sentado = false, lateral = 0 } = {}) => h.play((d, lado, tod, S, quem, aPe, sentado, lateral) => {
    const { G, MP } = D; delete MP.composer.render; D.Tr.desafiar = () => null; D.Tr.ligado = false; G.Env.tod = tod;
    const K = G.Confronto, civ = D.civ ||= G.Civis.list.find(c => c.alive && c.estado !== 'VIAJA'), c = quem === 'armado' ? K.e : civ;
    if (!D.por(S - d, 1)) return null;
    if (sentado) for (let k = 0; k < 900 && G.Car.atual.embarque !== null; k++) D.guia(0);   // sentado ao volante: antes disso o farol não acende
    if (aPe) { G.tryToggleCar(); window.QA.tick(30); }
    for (let k = 0, era = -1; k < 900 && (k < 40 || Math.abs((MP.scene.userData.noite || 0) - era) > 1e-3); k++) { if (k % 30 === 0) era = MP.scene.userData.noite || 0; G.Env.tod = tod; D.guia(0); }   // a câmera assenta, e a noite chega aos poucos
    const a = G.Estrada.pontoEm(S), x = a.x - a.tz * lado, z = a.z + a.tx * lado, y = Math.abs(lado) < 4 ? G.Estrada.em(x, z).y : MP.heightAt(x, z);
    let por = () => { c.group.position.set(x, y, z); c.group.visible = true; c.estado = 'FICA'; c.ate = 1e9; c.emprestado = true; };
    if (quem === 'armado') {
      /* ele desce de um carro parado por uma batida (o `descer` que o trânsito chama), e o civil sai da frente */
      civ.group.position.set(0, -50, 0); civ.emprestado = false;
      for (let i = 0; i < 30 && K.fase === 'GUARDADO'; i++) { K.portao.fimEm = -1e9; K.descer(x, y, z, MP.player.pos.x, MP.player.pos.z, G.Car.vehicles[9], 'batida', { perfil: 'valente' }); }
      if (K.fase === 'GUARDADO') return { semArmado: 1 };
      por = () => { c.group.position.set(x, y, z); c.group.visible = true; c.plan.x = x; c.plan.z = z; };
    }
    for (let k = 0; k < 3; k++) { por(); window.QA.tick(1); }
    por();
    /* `lateral`: o olho do outro lado da pista, `lateral` m do eixo e 8 m acima do chão (o mato tapa de mais baixo), olhando para ele */
    if (lateral) { const cx = a.x + a.tz * lateral, cz = a.z - a.tx * lateral; MP.camera.position.set(cx, MP.heightAt(cx, cz) + 8, cz); MP.camera.lookAt(x, y + 0.9, z); }
    const gl = MP.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, A = new Uint8Array(W * H * 4), A0 = new Uint8Array(W * H * 4), B = new Uint8Array(W * H * 4);
    const quadro = buf => { MP.scene.updateMatrixWorld(true); MP.camera.updateMatrixWorld(true); MP.composer.render(); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf); };
    const V = MP.scene.getObjectByName('vultos'), desenha = !!V && V.visible && V.geometry.drawRange.count > 0;
    quadro(A); if (V) V.visible = false; quadro(A0); c.group.visible = false; quadro(B); c.group.visible = true; if (V) V.visible = desenha;
    /* só na janela de 40 px em volta de onde ele está na tela: de noite, o que pisca no céu mudava pixels entre dois desenhos */
    const t = new MP.THREE.Vector3(x, c.group.position.y + 0.9, z).project(MP.camera), cx = (t.x + 1) / 2 * W, cy = (t.y + 1) / 2 * H;
    const contar = (A, B) => { let n = 0; for (let py = Math.max(0, Math.round(cy - 40)); py < Math.min(H, cy + 40); py++) for (let px = Math.max(0, Math.round(cx - 40)); px < Math.min(W, cx + 40); px++) { const i = (py * W + px) * 4; if (Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])) > 24) n++; } return n; };
    /* claro: 150 acima do mesmo pixel sem ele, na soma dos três canais (o que brilha, não o que escurece o fundo) */
    const claros = (A, B) => { let n = 0; for (let py = Math.max(0, Math.round(cy - 40)); py < Math.min(H, cy + 40); py++) for (let px = Math.max(0, Math.round(cx - 40)); px < Math.min(W, cx + 40); px++) { const i = (py * W + px) * 4; if (A[i] + A[i + 1] + A[i + 2] - B[i] - B[i + 1] - B[i + 2] > 150) n++; } return n; };
    const out = { n: contar(A, B), soCorpo: contar(A0, B), claros: claros(A, B), desenha, W, H, noite: +(MP.scene.userData.noite || 0).toFixed(3), uNoite: V && V.material.uniforms.uNoite.value, farol: G.state.driving && !!G.Car.atual.aceso, fase: K.fase };
    if (aPe) { G.tryToggleCar(); window.QA.tick(30); }
    return out;
  }, d, lado, tod, S, quem, aPe, sentado, lateral);

  test('de dia, na beira, de 65 a 134 m: pelo menos 12 pixels (eram 9, 3 e 4)', async () => {
    for (const d of [60, 100, 130]) {
      const r = await medir(d, 4.6, 0.5);
      assert.equal(r.W, 844, 'resolução cheia'); assert.equal(r.H, 390);
      assert.ok(r.n >= 12, `a ${d} m do carro o pedestre muda ${r.n} pixels`);
    }
  });

  test('de dia, o motorista ARMADO a pé na beira, a 72 e 78 m (a 80 ele some): pelo menos 12 pixels', async () => {
    for (const d of [72, 78]) {
      const r = await medir(d, 4.6, 0.5, { quem: 'armado' });
      assert.ok(!r.semArmado, 'cenário: ninguém desceu armado');
      assert.ok(r.fase !== 'GUARDADO', `cenário: o armado foi guardado (${r.fase})`);
      console.log(`      armado a ${d} m: ${r.n} pixels (o corpo sozinho, ${r.soCorpo})`);
      assert.ok(r.n >= 12, `a ${d} m o armado muda ${r.n} pixels (o corpo sozinho, ${r.soCorpo})`);
    }
  });

  test('de noite, no facho do farol, a faixa refletiva se vê de 80 a 130 m numa reta; a pé, sem farol, não acende', async () => {
    for (const d of [80, 100, 130]) {   // a 60 m o corpo ainda se vê (9 a 11 pixels), e o vulto está no limite de ceder a ele: 1 a 4 pixels claros
      const S = 3290, r = await medir(d, 4.6, 0, { S, sentado: true });   // numa reta: na curva o leque do farol passa ao lado
      assert.ok(r.noite > 0.9 && r.farol, `cenário: noite ${r.noite}, farol ${r.farol}`);
      console.log(`      ${d} m: ${r.claros} pixels claros, ${r.n} mudados`);
      assert.ok(r.claros >= 2, `em ${S}, a ${d} m: ${r.claros} pixels claros`);
    }
    /* o refletivo devolve a luz para o farol: visto de lado, a 70 m, com o farol a 45 m dele, não acende (sem a conta do ângulo, 3 pixels) */
    const deLado = await medir(45, 4.6, 0, { S: 3290, sentado: true, lateral: 70 });
    assert.ok(deLado.farol && deLado.desenha && deLado.n >= 1, `cenário: ${JSON.stringify(deLado)}`);
    assert.equal(deLado.claros, 0, 'visto de lado, longe do farol, a faixa acendeu');
    const aPe = await medir(100, 4.6, 0, { S: 3290, aPe: true, sentado: true });
    assert.ok(aPe.desenha && aPe.n >= 1, `cenário: o vulto estava na cena e na tela (${aPe.n} pixels)`);
    assert.equal(aPe.claros, 0, 'a pé, sem farol, a faixa acendeu');
  });

  /* a marca `beira` de cada um contra a distância do lugar e da ronda dele até a pista: com VULTO.BEIRA em 900, a praça inteira virava vulto */
  test('só tem vulto quem mora a menos de 9 m do eixo', async () => {
    const r = await h.play(() => { const E = D.G.Estrada, dist = p => { const q = E.em(p.x, p.z); return q ? q.d : 1e9; };
      return D.G.Civis.list.map(c => ({ beira: c.L.beira, d: Math.min(dist(c.L), ...(c.L.rota || []).map(dist)) })); });
    assert.ok(r.some(c => c.beira) && r.some(c => !c.beira && c.d < 60), `cenário: alguém na beira e alguém perto dela (${JSON.stringify(r.map(c => Math.round(Math.min(c.d, 999))))})`);
    for (const c of r) assert.equal(c.beira, c.d < 9, `a ${c.d.toFixed(1)} m do eixo`);
  });

  /* o lobby abre por cima do solo sem recarregar a página: o civil sumia e a figura dele ficava na beira da pista */
  test('na partida online não fica vulto de quem não está lá', async () => {
    assert.ok((await medir(100, 4.6, 0.5)).desenha, 'cenário: havia vulto');
    const r = await h.play(() => { const V = D.MP.scene.getObjectByName('vultos'); window.__BR_active = true; window.QA.tick(3); const on = V.visible; window.__BR_active = false; window.QA.tick(3); return on; });
    assert.equal(r, false);
  });

  test('de perto o vulto não desenha, e longe da pista ninguém vira vulto', async () => {
    const perto = await medir(25, 4.6, 0.5);
    assert.ok(perto.desenha, 'o vulto estava na cena');
    assert.equal(perto.n, perto.soCorpo, 'a 25 m o vulto não muda um pixel: o corpo já basta');
    const longe = await h.play(() => { const { G, MP } = D, c = D.civ; c.emprestado = false; const L = c.L;
      const a = G.Estrada.pontoEm(1780), x = a.x - a.tz * 40, z = a.z + a.tx * 40; const era = L.beira; L.beira = false;
      c.group.position.set(x, MP.heightAt(x, z), z); window.QA.tick(2); c.emprestado = false; window.QA.tick(1);
      const V = MP.scene.getObjectByName('vultos'), r = V.visible && V.geometry.drawRange.count; L.beira = era; return r; });
    assert.equal(longe, false, 'a 40 m do eixo, sem vulto e sem comando');
  });
});
