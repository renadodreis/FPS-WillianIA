/* Quem está a pé na beira da pista se vê de longe na tela do celular (js/vultos.js).
   Medido em f607b4b, 844 × 390 deitado, resolução cheia, de dia: um pedestre a 4,6 m do eixo, visto do volante,
   mudava 17 pixels a 51 m, 9 a 65 m, 3 a 104 m e 4 a 134 m. A 90 km/h, 65 m são 2,6 s. De noite o vulto tem a luz do corpo
   (não brilha), e além do facho do farol os dois somem no asfalto escuro: de noite não há caso aqui.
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
  const medir = (d, lado, tod) => h.play((d, lado, tod) => {
    const { G, MP } = D, S = 1780; delete MP.composer.render; D.Tr.desafiar = () => null; D.Tr.ligado = false; G.Env.tod = tod;
    const c = D.civ ||= G.Civis.list.find(c => c.alive && c.estado !== 'VIAJA');
    if (!D.por(S - d, 1)) return null;
    for (let k = 0, era = -1; k < 900 && (k < 40 || Math.abs((MP.scene.userData.noite || 0) - era) > 1e-3); k++) { if (k % 30 === 0) era = MP.scene.userData.noite || 0; G.Env.tod = tod; D.guia(0); }   // a câmera assenta, e a noite chega aos poucos
    const a = G.Estrada.pontoEm(S), x = a.x - a.tz * lado, z = a.z + a.tx * lado;
    const por = () => { c.group.position.set(x, Math.abs(lado) < 4 ? G.Estrada.em(x, z).y : MP.heightAt(x, z), z); c.group.visible = true; c.estado = 'FICA'; c.ate = 1e9; c.emprestado = true; };
    for (let k = 0; k < 3; k++) { por(); window.QA.tick(1); }
    por();
    const gl = MP.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, A = new Uint8Array(W * H * 4), A0 = new Uint8Array(W * H * 4), B = new Uint8Array(W * H * 4);
    const quadro = buf => { MP.scene.updateMatrixWorld(true); MP.composer.render(); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf); };
    const V = MP.scene.getObjectByName('vultos'), desenha = !!V && V.visible && V.geometry.drawRange.count > 0;
    quadro(A); if (V) V.visible = false; quadro(A0); c.group.visible = false; quadro(B); c.group.visible = true; if (V) V.visible = desenha;
    /* só na janela de 40 px em volta de onde ele está na tela: de noite, o que pisca no céu mudava pixels entre dois desenhos */
    const t = new MP.THREE.Vector3(x, c.group.position.y + 0.9, z).project(MP.camera), cx = (t.x + 1) / 2 * W, cy = (t.y + 1) / 2 * H;
    const contar = (A, B) => { let n = 0; for (let py = Math.max(0, Math.round(cy - 40)); py < Math.min(H, cy + 40); py++) for (let px = Math.max(0, Math.round(cx - 40)); px < Math.min(W, cx + 40); px++) { const i = (py * W + px) * 4; if (Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])) > 24) n++; } return n; };
    return { n: contar(A, B), soCorpo: contar(A0, B), desenha, W, H, noite: +(MP.scene.userData.noite || 0).toFixed(3), uNoite: V && V.material.uniforms.uNoite.value };
  }, d, lado, tod);

  test('de dia, na beira, de 65 a 134 m: pelo menos 12 pixels (eram 9, 3 e 4)', async () => {
    for (const d of [60, 100, 130]) {
      const r = await medir(d, 4.6, 0.5);
      assert.equal(r.W, 844, 'resolução cheia'); assert.equal(r.H, 390);
      assert.ok(r.n >= 12, `a ${d} m do carro o pedestre muda ${r.n} pixels`);
    }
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
