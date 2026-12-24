/* ================================================================
   CAMADA DE PROJEÇÃO COMO A DO QUEST, NO CHROME DO PC.

   O runtime emulado (IWER) só tem `XRWebGLLayer`: os dois olhos lado a lado no
   canvas. O navegador do Quest entrega `XRProjectionLayer`, e é nela que mora a
   textura-array do multiview. Este script põe a camada em cima do IWER, com as
   DUAS formas (`texture` lado a lado e `texture-array`), e no fim do quadro copia
   os olhos para o canvas: a foto da página é o que o headset veria.

   O contexto diz `antialias: false` porque a extensão do PC (a do Khronos)
   não tem a versão multiamostrada; os dois caminhos ficam sem serrilhado
   tratado, e comparar pixel vira justo. O olho tem o tamanho da janela; quem mede
   pixel do aparelho põe antes `window.__tamanhoDoOlho = [largura, altura]`.

   `__camadas.envios` conta o que NÃO pode acontecer entre o primeiro e o último
   desenho dos olhos: no Quest isso encerra o passe e perde a profundidade.
   ================================================================ */
'use strict';

const CAMADAS = `(() => {
  const Base = globalThis.XRWebGLBinding, C = globalThis.__camadas = { tipo: null, envios: [], desenhos: 0, limpa() { C.envios.length = 0; C.desenhos = 0; } };
  const contexto = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (tipo, a) { return contexto.call(this, tipo, /webgl/.test(tipo) ? { ...a, antialias: false } : a); };
  // memória da textura do olho: só conta o que acontece ENTRE dois desenhos nela
  let ligado = null, noOlho = false, pendente = [];
  const P = WebGL2RenderingContext.prototype;
  const lig = P.bindFramebuffer;
  P.bindFramebuffer = function (alvo, fb) {
    if (fb !== ligado && noOlho && ligado && ligado.__olho) pendente.push('bindFramebuffer');
    ligado = fb; return lig.call(this, alvo, fb);
  };
  for (const n of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'texStorage2D', 'texStorage3D', 'generateMipmap', 'copyTexSubImage2D']) {
    const o = P[n]; P[n] = function (...a) { if (noOlho) pendente.push(n); return o.apply(this, a); };
  }
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const o = P[n]; P[n] = function (...a) {
      if (ligado && ligado.__olho) { C.desenhos++; if (pendente.length) { C.envios.push(...pendente); pendente = []; } noOlho = true; }
      return o.apply(this, a);
    };
  }
  class Camada extends EventTarget {
    constructor(gl, init) {
      super();
      this.gl = gl; C.camada = this; this.array = init.textureType === 'texture-array'; C.tipo = init.textureType || 'texture';
      const [w, h] = globalThis.__tamanhoDoOlho || [innerWidth >> 1, innerHeight], G = gl; this.w = w; this.h = h;
      const faz = fmt => {
        const t = G.createTexture(), alvo = this.array ? G.TEXTURE_2D_ARRAY : G.TEXTURE_2D;
        G.bindTexture(alvo, t);
        if (this.array) G.texStorage3D(alvo, 1, fmt, w, h, 2); else G.texStorage2D(alvo, 1, fmt, w * 2, h);
        for (const p of [G.TEXTURE_MIN_FILTER, G.TEXTURE_MAG_FILTER]) G.texParameteri(alvo, p, G.NEAREST);
        G.bindTexture(alvo, null); return t;
      };
      this.cor = faz(init.colorFormat); this.cor.__olho = true; this.prof = faz(init.depthFormat);
      this.textureWidth = this.array ? w : w * 2; this.textureHeight = h; this.textureArrayLength = this.array ? 2 : 1;
      this.ignoreDepthValues = true; this.fixedFoveation = 0;
      this.le = [0, 1].map(i => {
        const f = G.createFramebuffer(); lig.call(G, G.READ_FRAMEBUFFER, f);
        if (this.array) G.framebufferTextureLayer(G.READ_FRAMEBUFFER, G.COLOR_ATTACHMENT0, this.cor, 0, i);
        else G.framebufferTexture2D(G.READ_FRAMEBUFFER, G.COLOR_ATTACHMENT0, G.TEXTURE_2D, this.cor, 0);
        return f;
      });
      lig.call(G, G.READ_FRAMEBUFFER, null);
    }
    compor() {
      const G = this.gl, { w, h } = this, r = G.getParameter(G.READ_FRAMEBUFFER_BINDING), d = G.getParameter(G.DRAW_FRAMEBUFFER_BINDING);
      const st = G.isEnabled(G.SCISSOR_TEST); G.disable(G.SCISSOR_TEST);
      lig.call(G, G.DRAW_FRAMEBUFFER, null);
      for (let i = 0; i < 2; i++) {
        lig.call(G, G.READ_FRAMEBUFFER, this.le[i]);
        const x = this.array ? 0 : i * w;
        G.blitFramebuffer(x, 0, x + w, h, i * w, 0, i * w + w, h, G.COLOR_BUFFER_BIT, G.NEAREST);
      }
      lig.call(G, G.READ_FRAMEBUFFER, r); lig.call(G, G.DRAW_FRAMEBUFFER, d); if (st) G.enable(G.SCISSOR_TEST);
      noOlho = false; pendente = [];
    }
  }
  globalThis.XRWebGLBinding = class XRWebGLBinding extends Base {
    constructor(s, gl) { super(s, gl); this.s = s; this.gl = gl; }
    createProjectionLayer(init) { return new Camada(this.gl, init); }
    getViewSubImage(c, view) {
      const i = view.eye === 'right' ? 1 : 0;
      return { colorTexture: c.cor, depthStencilTexture: c.prof, imageIndex: c.array ? i : 0,
        viewport: { x: c.array ? 0 : i * c.w, y: 0, width: c.w, height: c.h } };
    }
  };
  /* O MESMO INSTANTE desenhado de dois jeitos: pelo alvo dos dois olhos e pelos
     dois passes do próprio three (a régua), sem passar um quadro no meio. Devolve
     a diferença por olho e os comandos de cada um. */
  const lePixels = (x, W, h) => { const G = C.camada.gl, b = new Uint8Array(W * h * 4); G.readPixels(x, 0, W, h, G.RGBA, G.UNSIGNED_BYTE, b); return b; };
  // desenha a cena AGORA no alvo da sessão e devolve os pixels de cada olho
  C.olhos = () => {
    const MP = globalThis.__MP, R = MP.renderer, k = C.camada, alvo = R.getRenderTarget();
    R.setRenderTarget(alvo); R.render(MP.scene || globalThis.__game.scene, MP.camera);
    const r = k.le.map((f, i) => { lig.call(k.gl, k.gl.READ_FRAMEBUFFER, f); return lePixels(k.array ? 0 : i * k.w, k.w, k.h); });
    lig.call(k.gl, k.gl.READ_FRAMEBUFFER, null); R.resetState(); R.setRenderTarget(alvo);
    return r;
  };
  C.diferenca = (p, q, corte = 8) => { let n = 0; for (let a = 0; a < p.length; a += 4) if (Math.max(Math.abs(p[a] - q[a]), Math.abs(p[a + 1] - q[a + 1]), Math.abs(p[a + 2] - q[a + 2])) > corte) n++; return 400 * n / p.length; };
  /* O LOTE DO CENÁRIO SE MONTA DENTRO DO DESENHO (js/lotecena.js): quatro peças soltas
     viram um comando só. Se isso cai entre os dois lados, são duas cenas, e a conta
     acusa o multiview: mede de novo, com a mesma cena nos dois. */
  const lotesAgora = () => { const L = globalThis.__game && globalThis.__game.LoteCena; return L ? L.lotes.map(l => l.malha.id + ':' + l.partes.length).join() : ''; };
  C.comparar = o => {
    for (let i = 0; ; i++) {
      const antes = lotesAgora(), r = umaComparacao(o);
      if (lotesAgora() === antes || i >= 60) return r;
    }
  };
  const umaComparacao = ({ guarda = false } = {}) => {
    const MP = globalThis.__MP, R = MP.renderer, T = MP.THREE, G = R.getContext(), k = C.camada, { w, h } = k;
    const cena = MP.scene || globalThis.__game.scene, alvo = R.getRenderTarget(), cams = R.xr.getCamera().cameras;
    const le = (x, W) => lePixels(x, W, h);
    R.render(cena, MP.camera); const comandos = R.info.render.calls;
    const mv = k.le.map((f, i) => { lig.call(G, G.READ_FRAMEBUFFER, f); return le(k.array ? 0 : i * w, w); });
    const lado = C.lado || (C.lado = new T.WebGLRenderTarget(w * 2, h, { colorSpace: T.SRGBColorSpace, internalFormat: 'RGBA8' }));
    lado.isXRRenderTarget = true;
    const x = cams[1].viewport.x; cams[1].viewport.x = w;
    R.setRenderTarget(lado); R.render(cena, MP.camera); const comandosTres = R.info.render.calls;
    const todo = le(0, w * 2);
    cams[1].viewport.x = x; R.setRenderTarget(alvo);
    const olhos = mv.map((m, i) => {
      let soma = 0, fora = 0, claro = 0;
      for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) {
        const a = (y * w + q) * 4, b = (y * w * 2 + q + i * w) * 4;
        const d = Math.max(Math.abs(m[a] - todo[b]), Math.abs(m[a + 1] - todo[b + 1]), Math.abs(m[a + 2] - todo[b + 2]));
        soma += d; if (d > 8) fora++; claro += todo[b + 1];
      }
      return { media: soma / (w * h), fora: 100 * fora / (w * h), claro: claro / (w * h) };
    });
    let entre = 0; for (let a = 0; a < mv[0].length; a += 4) if (Math.abs(mv[0][a] - mv[1][a]) > 8) entre++;
    const r = { comandos, comandosTres, olhos, entreOlhos: 100 * entre / (w * h), erro: G.getError() };
    if (guarda) {   // foto: em cima os dois olhos do multiview, embaixo os do three
      const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const g = c.getContext('2d'), im = g.createImageData(w * 2, h * 2);
      for (let y = 0; y < h; y++) for (let q = 0; q < w * 2; q++) {
        const o = q < w ? 0 : 1, a = (y * w + q - o * w) * 4, b = (y * w * 2 + q) * 4, d = ((h - 1 - y) * w * 2 + q) * 4, e = d + h * w * 8;
        for (let z = 0; z < 3; z++) { im.data[d + z] = mv[o][a + z]; im.data[e + z] = todo[b + z]; } im.data[d + 3] = im.data[e + 3] = 255;
      }
      g.putImageData(im, 0, 0); r.foto = c.toDataURL('image/png');
    }
    return r;
  };
  const S = XRSession.prototype, atual = S.updateRenderState, raf = S.requestAnimationFrame;
  S.updateRenderState = function (e) {
    if (!e || !e.layers) return atual.call(this, e);
    this.__camada = e.layers[0];
    return atual.call(this, { baseLayer: new XRWebGLLayer(this, this.__camada.gl) });
  };
  // o laço do three é um pedido só por quadro, e é ele que desenha
  S.requestAnimationFrame = function (f) {
    return raf.call(this, (t, q) => { f(t, q); if (this.__camada && this.__camada.gl.getParameter) this.__camada.compor(); });
  };
  // o framebuffer dos olhos é o que recebe a textura da camada
  const f2d = P.framebufferTexture2D, ext = P.getExtension;
  P.framebufferTexture2D = function (...a) { if (a[3] && a[3].__olho && ligado) ligado.__olho = true; return f2d.apply(this, a); };
  P.getExtension = function (n) {
    const e = ext.call(this, n);
    if (e && /multiview/.test(n) && !e.__vigiada) {
      const o = e.framebufferTextureMultiviewOVR; e.__vigiada = true;
      e.framebufferTextureMultiviewOVR = function (...a) { if (a[2] && a[2].__olho && ligado) ligado.__olho = true; return o.apply(e, a); };
    }
    return e;
  };
})();`;

module.exports = { CAMADAS };
