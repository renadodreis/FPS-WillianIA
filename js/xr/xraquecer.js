/* ================================================================
   O QUE SÓ EXISTE DENTRO DA SESSÃO, para o aquecimento (js/prewarm.js).

   Painel, raio, rótulo, anel e vinheta nascem preguiçosos: o primeiro quadro em VR,
   a primeira mensagem e o primeiro carro por perto compilavam cada um o seu
   programa. Aqui vai uma peça de cada TIPO de material: o programa é achado pela
   chave, então a peça de verdade o encontra pronto. Nada disto entra na cena.

   Material novo em js/xr/ com outra combinação (cor por vértice, névoa, dois lados)
   pede a peça dele aqui: test/entrar-sem-compilar.test.js acusa qual.
   ================================================================ */
import { materialDaVinheta } from './xrcomfort.js';

export function amostrasDaSessao(THREE) {
  const g = new THREE.Group(), quad = new THREE.PlaneGeometry(1, 1), corA = new THREE.PlaneGeometry(1, 1);
  corA.setAttribute('color', new THREE.BufferAttribute(new Float32Array(16), 4));
  corA.deleteAttribute('normal');   // a fita do raio não tem, e ter normal é parte da chave
  const map = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  map.needsUpdate = true;
  const malha = (o, geo = quad) => g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o })));
  const sprite = o => g.add(new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, ...o })));
  malha({ map, toneMapped: false });                                    // painéis e mensagens
  malha({ vertexColors: true, toneMapped: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true }, corA);   // raio
  // anel do alvo: numa chapa de dois lados sem passe único o three desenha costas e frente
  for (const side of [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide]) malha({ side, forceSinglePass: true });
  sprite({});                                                           // rótulo do alvo
  sprite({ fog: false });                                               // menu radial
  g.add(new THREE.Mesh(quad, materialDaVinheta(THREE, {
    abertura: { value: 9 }, escuro: { value: 0 }, parede: { value: 0 }, grade: { value: 0 }, golpe: { value: 0 },
    ladoParede: { value: new THREE.Vector3() },
  })));
  return g;
}
