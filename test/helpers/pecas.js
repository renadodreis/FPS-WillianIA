/* Lê o corpo fundido como a PLACA o desenha: que cor, rugosidade e metal cada
   vértice leva, e quais vértices o passe de sombra alcança. Não pergunta à
   fusão (`userData.pecas`) — perguntaria ao código sob teste.

   Roda NA PÁGINA: `(0, eval)('(' + LER_PECAS + ')')(THREE)`. Devolve uma
   função `lerPecas(malha, chave)` → [{ chave, indices, sombra:Set|null }]. */
'use strict';

function lerPecas(THREE) {
  const cor = new THREE.Color();
  const n3 = v => +v.toFixed(3);
  // o passe de sombra real chama onBeforeShadow e desenha só o drawRange; o sexto argumento, o material de profundidade, nunca vem vazio
  const sombra = o => {
    const S = new Set();
    if (!o.castShadow) return S;
    const g = o.geometry, ix = g.index, n = ix ? ix.count : g.attributes.position.count;
    const antes = { ...g.drawRange };
    o.onBeforeShadow(null, o, null, null, g, {}, null);
    const ini = g.drawRange.start, fim = Math.min(n, ini + g.drawRange.count);
    for (let i = ini; i < fim; i++) S.add(ix ? ix.getX(i) : i);
    o.onAfterShadow(null, o, null, null, g, {}, null);
    if (g.drawRange.start !== antes.start || g.drawRange.count !== antes.count)
      throw new Error('o passe de sombra deixou o drawRange mexido: a cor perderia peças');
    return S;
  };
  return (o, chave) => {
    const m = Array.isArray(o.material) ? o.material[0] : o.material, g = o.geometry;
    const sup = g.attributes.aSup, c = g.attributes.color, S = sombra(o), P = new Map();
    for (let i = 0; i < g.attributes.position.count; i++) {
      const k = sup
        ? chave(cor.setRGB(c.getX(i), c.getY(i), c.getZ(i)).getHexString(), m.type, n3(sup.getX(i)), n3(sup.getY(i)))
        : chave(m.color.getHexString(), m.type, m.roughness, m.metalness);
      if (!P.has(k)) P.set(k, []);
      P.get(k).push(i);
    }
    return { pecas: [...P].map(([k, indices]) => ({ chave: k, indices })), sombra: S };
  };
}
module.exports = { LER_PECAS: lerPecas.toString() };
