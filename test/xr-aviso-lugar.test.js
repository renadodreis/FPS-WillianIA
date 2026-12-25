/* ================================================================
   ONDE O AVISO DO HEADSET POUSA COM UM CHEFE NA VISTA (js/xr/xrhud.js), em Node.

   O DEFEITO, medido por um validador em três lutas com o dono do morro: a barra de
   vida dele ficou mais da metade coberta pelo aviso em 52 %, 18 % e 16 % dos quadros.

   A RÉGUA é o olho: um raio por ponto da barra (0,94 × 0,11 m, 2,3 m acima do pé, como
   js/chefe.js a desenha) contra o retângulo da malha do aviso. A mesma luta, sem dizer ao
   painel onde a barra está, é o controle: se ela não ficar coberta, o caso não mede.
   A luta de verdade, no headset emulado, está em test/xr-avisos-juntos.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path'), url = require('node:url');

const GRAU = Math.PI / 180;
const sorteio = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let T, createXrHud;
before(async () => {
  T = await import('three');
  ({ createXrHud } = await import(url.pathToFileURL(path.join(__dirname, '..', 'js/xr/xrhud.js')).href));
});

/* o painel de verdade, num rig com câmera, e o relógio na mão do teste */
function headset() {
  let ms = 0;
  const papel = new Proxy({ measureText: t => ({ width: String(t).length * 30 }) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true });
  const win = { performance: { now: () => ms }, document: { createElement: () => ({ getContext: () => papel }) } }, d = {};
  const scene = new T.Scene(), rig = new T.Group(), camera = new T.PerspectiveCamera(90, 1, 0.08, 700); scene.add(rig); rig.add(camera);
  const H = createXrHud({ THREE: T, win, ler: () => d }), olho = new T.Vector3(), frente = new T.Vector3();
  const canto = new T.Vector3(), eixoX = new T.Vector3(), eixoY = new T.Vector3(), normal = new T.Vector3(), centro = new T.Vector3();
  /* o raio do olho, na direção `dir`, bate no painel `o`? */
  const bate = (o, dir) => {
    if (!o || !o.visible || !o.parent) return false;
    const { width, height } = o.geometry.parameters;
    o.matrixWorld.extractBasis(eixoX, eixoY, normal); centro.setFromMatrixPosition(o.matrixWorld).sub(olho);
    const k = centro.dot(normal) / dir.dot(normal); if (!(k > 0)) return false;
    canto.copy(dir).multiplyScalar(k).sub(centro);
    return Math.abs(canto.dot(eixoX) / eixoX.lengthSq()) < width / 2 && Math.abs(canto.dot(eixoY) / eixoY.lengthSq()) < height / 2;
  };
  return { H, d, rig, camera, olho,
    passar(dt, barraChefe) { ms += dt * 1000; scene.updateMatrixWorld(true); olho.setFromMatrixPosition(camera.matrixWorld); H.update({ rig, camera, cabeca: olho, dt, barraChefe }); scene.updateMatrixWorld(true); },
    /* quanto da barra está atrás de algum dos dois painéis, de 0 a 1 */
    coberta(b) {
      const a = Math.atan2(olho.x - b.x, olho.z - b.z), p = new T.Vector3(); let n = 0;
      for (let i = 0; i < 11; i++) for (let j = 0; j < 3; j++) { const x = (i / 10 - 0.5) * 0.94, y = (j / 2 - 0.5) * 0.11; p.set(b.x + Math.cos(a) * x, b.y + y, b.z - Math.sin(a) * x).sub(olho); if (bate(H.aviso, p) || bate(H.item, p)) n++; }
      return n / 33;
    },
    mira: () => bate(H.aviso, frente.set(0, 0, -1).transformDirection(camera.matrixWorld)) || bate(H.item, frente),
    /* quantos graus o meio de `o` está acima de onde a cabeça aponta */
    acima(o) { frente.set(0, 0, -1).transformDirection(camera.matrixWorld); centro.setFromMatrixPosition(o.matrixWorld).sub(olho); return (Math.atan2(centro.y, Math.hypot(centro.x, centro.z)) - Math.asin(frente.y)) / GRAU; } };
}
/* a cabeça olha para o ponto `p` do mundo, com um erro de mão; com `gira`, sem passar desse ângulo (cabeça não teleporta) */
const olhar = (X, p, { cima = 0, lado = 0, gira = 9 } = {}) => {
  X.rig.updateWorldMatrix(true, true); const o = new T.Vector3().setFromMatrixPosition(X.camera.matrixWorld), d = p.clone().sub(o);
  X.camera.quaternion.rotateTowards(new T.Quaternion().setFromEuler(new T.Euler(Math.atan2(d.y, Math.hypot(d.x, d.z)) + cima, Math.atan2(-d.x, -d.z) - X.rig.rotation.y + lado, 0, 'YXZ')), gira);
};

/* 60 s de luta: ele avança, recua e anda de lado entre 2 e 10 m; quem joga mira no peito com a mão que treme, dá
   passos no quarto, gira o corpo, olha para o chão e para trás. Sempre há um aviso no ar */
function luta(semente, dizOnde) {
  const X = headset(), R = sorteio(semente), dt = 1 / 72, entre = (a, b) => a + R() * (b - a), olhoAlto = entre(1.15, 1.75), degrau = entre(-1.2, 1.2);
  const pe = new T.Vector3(), alvo = new T.Vector3(), b = new T.Vector3(), r = { quadros: 0, coberta: 0, tocada: 0, mira: 0, alto: 0 };
  let longe = 6, ang = 0, vaiLonge = 6, vaiAng = 0, treme = 0, tremeY = 0, desvio = 0;
  for (let q = 0; q < 60 * 72; q++) {
    if (q % 90 === 0) { vaiLonge = entre(2, 10); vaiAng += entre(-0.6, 0.6); }
    if (q % 25 === 0) { treme = entre(-0.03, 0.03); tremeY = entre(-0.03, 0.03); }
    if (q % 400 === 0) desvio = 0; if (q % 400 === 330) desvio = R() < 0.5 ? 1 : 2;                       // 1 s olhando para o chão, ou para o lado
    if (q % 500 === 250) X.rig.rotation.y += Math.PI / 4;
    if (q % 170 === 0) X.H.mensagem(`AVISO ${q}`, 2600 + R() * 1500); if (q % 610 === 300) X.H.itemPego('+45 munição', 1600);
    longe += Math.sign(vaiLonge - longe) * Math.min(3.4 * dt, Math.abs(vaiLonge - longe)); ang += Math.sign(vaiAng - ang) * Math.min(1.1 * dt, Math.abs(vaiAng - ang));
    X.camera.position.set(Math.sin(q / 130) * 0.2, olhoAlto + Math.sin(q / 90) * 0.05, Math.cos(q / 170) * 0.2);
    pe.set(Math.sin(ang) * longe, degrau, Math.cos(ang) * longe); b.copy(pe); b.y += 2.3;
    alvo.copy(pe); alvo.y += 1.15; if (desvio === 1) alvo.y -= longe * 0.8; else if (desvio === 2) alvo.applyAxisAngle(new T.Vector3(0, 1, 0), 0.9);
    olhar(X, alvo, { cima: tremeY, lado: treme, gira: 250 * GRAU * dt });
    X.passar(dt, dizOnde ? b : null);
    if (!X.H.aviso.visible) continue;
    r.quadros++; const c = X.coberta(b); if (c > 0) r.tocada++; if (c > 0.5) r.coberta++; if (X.mira()) r.mira++; if (!desvio && X.acima(X.H.aviso) > 21.5) r.alto++;
  }
  for (const k of ['coberta', 'tocada', 'mira', 'alto']) r[k] = +(r[k] / r.quadros * 100).toFixed(1);
  return r;
}

describe('o aviso do headset com um chefe na vista', () => {
  it('em doze lutas de um minuto ele não cobre a barra de vida, não cobre a mira e não sai do campo confortável', t => {
    for (let s = 1; s <= 12; s++) {
      const antes = luta(s, false), agora = luta(s, true);
      t.diagnostic(`luta ${s}: barra tocada ${antes.tocada} → ${agora.tocada} %, mais da metade ${antes.coberta} → ${agora.coberta} %, mira ${antes.mira} → ${agora.mira} %, alto demais ${antes.alto} → ${agora.alto} %`);
      assert.ok(antes.tocada > 5, `cenário: sem desviar, a barra só foi tocada em ${antes.tocada} %`);
      assert.ok(agora.tocada <= 2, `barra tocada em ${agora.tocada} % dos quadros`);
      assert.ok(agora.mira <= Math.max(antes.mira, 0.5), `a mira ficou atrás do aviso em ${agora.mira} % dos quadros (antes ${antes.mira} %)`);
      assert.ok(agora.alto <= 2, `aviso a mais de 21,5° da linha de vista em ${agora.alto} % dos quadros`);
    }
  });

  /* `X` parado diante do chefe a `d` metros, com um aviso de 30 s no ar, até tudo assentar */
  const diante = (d, ms = 30000, item = '') => {
    const X = headset(), b = new T.Vector3(0, 2.3, -d); X.camera.position.set(0, 1.62, 0); olhar(X, new T.Vector3(0, 1.15, -d)); X.passar(1 / 72, b);
    X.H.mensagem('AVISO', ms); X.H.itemPego(item, 30000); for (let i = 0; i < 200; i++) X.passar(1 / 72, b); return X;
  };
  it('de perto ele fica entre a barra e a mira, de longe acima da barra', t => {
    const linhas = [2.5, 3, 3.5, 4.5, 5, 6, 7, 8].map(d => { const X = diante(d); return { d, graus: +X.acima(X.H.aviso).toFixed(1), barra: +((Math.atan(0.68 / d) + Math.atan(0.47 / d)) / GRAU).toFixed(1), coberta: X.coberta(new T.Vector3(0, 2.3, -d)), mira: X.mira() }; });
    t.diagnostic(linhas.map(l => `${l.d} m: aviso a ${l.graus}°, barra a ${l.barra}°`).join(' | '));
    for (const l of linhas) {
      assert.ok(l.coberta === 0 && !l.mira, `a ${l.d} m: ${JSON.stringify(l)}`); assert.equal(l.graus > l.barra, l.d > 4, `a ${l.d} m, do lado errado da barra: ${JSON.stringify(l)}`);
      assert.ok(l.graus < 20.6 && l.graus > 8, `a ${l.d} m o aviso está a ${l.graus}°`);
    }
  });
  it('a linha do item ("+45 munição") também não cobre a barra, sozinha ou em cima do aviso', () => {
    for (let d = 2; d <= 9; d += 0.25) for (const ms of [1, 30000]) {
      const X = diante(d, ms, '+45 munição'); assert.ok(X.H.item.visible && X.H.aviso.visible === (ms > 1), 'cenário');
      assert.ok(X.coberta(new T.Vector3(0, 2.3, -d)) === 0 && !X.mira() && X.acima(X.H.item) < 28, `a ${d} m, ${ms > 1 ? 'com' : 'sem'} aviso: a linha está a ${X.acima(X.H.item).toFixed(1)}°`);
    }
  });
  it('sem barra na vista ele volta ao lugar de sempre', () => {
    const X = diante(4), ver = () => +X.acima(X.H.aviso).toFixed(1), b = new T.Vector3(0, 2.3, -4);
    olhar(X, new T.Vector3(0, 1.62, -4)); for (let i = 0; i < 200; i++) X.passar(1 / 72, null); assert.equal(ver(), 13.5);
    olhar(X, new T.Vector3(0, 1.62, 5)); for (let i = 0; i < 400; i++) X.passar(1 / 72, b); assert.equal(ver(), 13.5, 'o chefe está às costas');
  });
  /* Visitante, Colosso e golem: a barra em cima deles cruza o lugar do aviso de bem mais longe */
  it('a barra de um chefe de 4 a 7 m fica livre em qualquer distância', t => {
    const tapa = (alto, d, dizOnde) => {
      const X = headset(), b = new T.Vector3(0, alto, -d); X.camera.position.set(0, 1.62, 0); olhar(X, new T.Vector3(0, alto * 0.6, -d)); X.passar(1 / 72, null); X.H.mensagem('AVISO', 30000);
      for (let i = 0; i < 200; i++) X.passar(1 / 72, dizOnde ? b : null); return X.coberta(b) > 0 || X.mira() ? 1 : 0;
    };
    let antes = 0, agora = 0; for (const alto of [4.6, 6.3, 7]) for (let d = 5; d <= 40; d++) { antes += tapa(alto, d, false); agora += tapa(alto, d, true); }
    t.diagnostic(`barra ou mira tapada em ${antes} → ${agora} de 108 lugares`); assert.ok(antes > 10, `cenário: sem desviar, só ${antes}`); assert.equal(agora, 0);
  });
  it('olhando para cima, para o chefe alto, a mira fica livre', () => {
    for (let g = 0; g <= 60; g += 5) {
      const X = headset(); X.camera.position.set(0, 1.62, 0); X.camera.rotation.set(g * GRAU, 0, 0); X.passar(1 / 72, null); X.H.mensagem('AVISO', 30000); X.H.itemPego('+45', 30000);
      for (let i = 0; i < 100; i++) X.passar(1 / 72, null);
      assert.ok(X.H.aviso.visible && !X.mira() && X.acima(X.H.aviso) > 3, `a ${g}° para cima o aviso está a ${X.acima(X.H.aviso).toFixed(1)}° da mira`);
    }
  });
  it('com o painel aberto (menu, morte) só o perigo aparece', () => {
    const X = headset(), ve = o => { X.H.mensagem('AVISO', 3000, o); X.passar(1 / 72, null); return X.H.aviso.visible; }, tudo = () => [undefined, { dica: true }, { perigo: true }].map(ve);
    assert.deepEqual(tudo(), [true, true, true]); X.d.painel = true; assert.deepEqual(tudo(), [false, false, true]); X.d.painel = false; assert.deepEqual(tudo(), [true, true, true]);
  });
});
