/* Mede o boneco online pelos VÉRTICES que a placa desenha (js/bonecos.js: todas
   as peças numa geometria, cada uma presa a um osso). Que o desenho é este mesmo
   quem prova é o pixel, em test/br-bonecos.test.js.

   Roda NA PÁGINA: `(0, eval)('(' + LER_BONECO + ')')(THREE)`. Devolve
   `ler(rp, filtro)` → { caixa: Box3 no mundo, vertices }, com
   `filtro({ osso, tinta, classe })`; só entra a arma que está na mão. */
'use strict';
function lerBoneco(THREE) {
  const OSSOS = ['legL', 'legR', 'shinL', 'shinR', 'upper', 'armL', 'armR', 'foreL', 'foreR', 'head', 'weapon', 'muzzle', 'chute'];
  const CLASSES = ['', 'FUZIL', 'ESCOPETA', 'DMR', 'SNIPER', 'BAZUCA', 'PLASMA', 'FACA'];
  return (rp, filtro = () => true, local = null) => {
    const g = window.__BR_debug.Bonecos.malha.geometry, a = g.attributes.aPeca, p = g.attributes.position;
    const caixa = new THREE.Box3(), v = new THREE.Vector3();
    let vertices = 0;
    rp.group.updateMatrixWorld(true);
    rp.body.posar();                         // cotovelo e joelho saem dos nós da cena
    for (let i = 0; i < p.count; i++) {
      const peca = { osso: OSSOS[a.getX(i)], tinta: a.getY(i), classe: CLASSES[a.getZ(i)] };
      if (peca.classe && peca.classe !== rp.body.weapon.userData.weaponClass) continue;
      if (!filtro(peca)) continue;
      v.fromBufferAttribute(p, i);
      caixa.expandByPoint(local ? v : v.applyMatrix4(rp.body.ossos[a.getX(i)]));
      vertices++;
    }
    return { caixa, vertices };
  };
}
module.exports = { LER_BONECO: lerBoneco.toString() };
