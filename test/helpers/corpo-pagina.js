/* O corpo DESENHADO de um inimigo, para raycast, dentro da página.

   Os inimigos são uma malha instanciada por espécie (js/corpos.js), fora do
   grupo do bicho: percorrer `alvo.group` não acha nada, e um teste que conta
   "a reta passou pelo desenho" ficava sem desenho e não podia falhar. Aqui saem
   os triângulos daquele indivíduo — geometria da malha que ESTÁ NA CENA, na
   matriz dos ossos dele, com o que ele veste —, um THREE.Mesh por osso. */
'use strict';

function instalarCorpo() {
  const T = window.__MP.THREE, scene = window.__MP.scene || window.__game.scene, ARMA = 13, FOGO = 8;
  window.__malhasDoCorpo = alvo => {
    const c = alvo.corpo, malha = scene.getObjectByName('inimigos:' + c.especie);
    if (!malha || malha.geometry !== c.geometria) throw new Error('a malha de ' + c.especie + ' não está na cena');
    c.esferas();                                       // pose de agora
    alvo.group.updateMatrixWorld(true);
    const G = malha.geometry, P = G.attributes.position, Q = G.attributes.aPeca, ix = G.index.array, por = new Map();
    for (let t = 0; t < ix.length; t += 3) {
      const o = Q.getX(ix[t]), cl = Q.getY(ix[t]);
      if ((cl & FOGO) || (cl && !(cl & c.classe))) continue;
      if (!por.has(o)) por.set(o, []);
      for (let k = 0; k < 3; k++) por.get(o).push(P.getX(ix[t + k]), P.getY(ix[t + k]), P.getZ(ix[t + k]));
    }
    return [...por].map(([o, v]) => {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
      const m = new T.Mesh(g, new T.MeshBasicMaterial());
      m.matrixWorld.multiplyMatrices(alvo.group.matrixWorld, c.ossos[o]); m.userData.espada = o === ARMA && c.especie === 'esqueleto';
      return m;
    });
  };
}
module.exports = { instalarCorpo };
