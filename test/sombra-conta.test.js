/* ================================================================
   O MAPA DO SOL COBRE O QUE AS LENTES MOSTRAM (js/sombra.js).
   No headset a janela do navegador fica atrás, com a proporção dela; o emulador
   copia a janela para a lente, e por isso esta conta é feita aqui, com o CSM do
   three e uma projeção de lente diferente da janela.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

describe('recorte da sombra', () => {
  let T, CSM, assentarSombra;
  before(async () => {
    T = await import('three'); ({ CSM } = await import('three/addons/csm/CSM.js')); ({ assentarSombra } = await import('../js/sombra.js'));
  });
  function montar(emXR) {
    const camera = new T.PerspectiveCamera(75, 16 / 9, 0.08, 900);
    const csm = new CSM({ maxFar: 90, cascades: 2, mode: 'practical', parent: new T.Scene(), shadowMapSize: 1024, lightDirection: new T.Vector3(0, -1, 0), camera });
    csm.fade = true; assentarSombra(csm, { emXR: () => emXR });
    if (emXR) { camera.fov = 96; camera.projectionMatrix.copy(new T.PerspectiveCamera(96, 1.1, 0.08, 900).projectionMatrix); }   // o que o three escreve por quadro
    csm.updateFrustums();
    return { csm, camera, ponto: csm.lights.map(l => (l.shadow.camera.right - l.shadow.camera.left) / 1024) };
  }
  it('no headset, a proporção é a das lentes e a janela fica como estava', () => {
    const { csm, camera, ponto } = montar(true);
    const lente = 2 * csm.breaks[0] * 90 * Math.tan(48 * Math.PI / 180) * Math.hypot(1, 1.1) / 1024;
    assert.ok(Math.abs(ponto[0] / lente - 1) < 0.03, `ponto de ${(ponto[0] * 100).toFixed(1)} cm; as lentes pedem ${(lente * 100).toFixed(1)}`);
    assert.equal(camera.aspect, 16 / 9);
  });
  it('no monitor, a proporção é a da janela', () => {
    const { csm, ponto } = montar(false), janela = 2 * csm.breaks[0] * 90 * Math.tan(37.5 * Math.PI / 180) * Math.hypot(1, 16 / 9) / 1024;
    assert.ok(Math.abs(ponto[0] / janela - 1) < 0.03, `ponto de ${(ponto[0] * 100).toFixed(1)} cm; a janela pede ${(janela * 100).toFixed(1)}`);
  });
  it('o viés de cada cascata é de menos de meio ponto do mapa dela, e nunca o da luz de 2 km', () => {
    for (const emXR of [true, false]) { const { csm, ponto } = montar(emXR); csm.lights.forEach((l, i) => { const c = l.shadow.camera, m = -l.shadow.bias * (c.far - c.near); assert.ok(m > 0.2 * ponto[i] && m < 0.5 * ponto[i], `viés de ${(m * 100).toFixed(0)} cm na cascata ${i}, ponto de ${(ponto[i] * 100).toFixed(0)}`); }); }
  });
});
