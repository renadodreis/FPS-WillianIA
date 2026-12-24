/* O colete costurado na malha do corpo (js/fpcolete.js), sem navegador. */
'use strict';
const { it, before } = require('node:test');
const assert = require('node:assert/strict');
const { montarCorpo } = require('./helpers/corpo-node');

let T, C, sorteios, novos;
before(async () => {
  C = await montarCorpo(); T = C.T;
  const { costurarColete } = await import('../js/fpcolete.js');
  const p = n => C.osso(n).getWorldPosition(new T.Vector3()), r = Math.random;
  sorteios = 0; Math.random = () => { sorteios++; return r(); };
  novos = costurarColete({ model: C.model, raiz: C.raiz, peito: C.osso('Chest'),
    bracos: ['R', 'L'].map(l => ({ osso: C.osso('Arm_2' + l), cotovelo: p('Arm_2' + l), punho: p('Hand' + l) })) });
  Math.random = r;
});

const doColete = () => {
  const l = [];
  C.raiz.updateMatrixWorld(true);
  C.model.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const a = o.geometry.attributes.aColete, P = o.geometry.attributes.position, s = o.geometry.attributes.skinIndex;
    assert.equal(a.count, P.count, `${o.name}: atributo do colete não cobre a malha`);
    for (let i = 0; i < a.count; i++) if (a.getX(i)) l.push({ p: new T.Vector3().fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld), nivel: a.getX(i), osso: o.skeleton.bones[s.getX(i)].name });
  });
  return l;
};

it('não gasta o sorteio do mundo', () => assert.equal(sorteios, 0));

it('nenhuma peça chega a menos de 0,15 m do olho (I3)', () => {
  const l = doColete();
  assert.equal(l.length, novos);
  const min = Math.min(...l.map(v => v.p.length()));
  assert.ok(min * 0.8 > 0.15, `peça a ${min.toFixed(3)} da raiz (o menor boneco em VR tem escala 0,8)`);
});

it('as peças do tronco ficam fora da vista do monitor', () => {
  const tan = Math.tan(75 * Math.PI / 360);
  const v = doColete().filter(q => q.osso.startsWith('Chest') && -q.p.z > 0.08 && Math.abs(q.p.y) <= tan * -q.p.z);
  assert.equal(v.length, 0, `${v.length} vértices na frente da câmera do monitor`);
});

/* L* do CIE: a claridade é o que sobra para quem não separa verde de amarelo */
const claridade = c => { const y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y; };
it('o pano é sóbrio e a claridade separa os três; a cor viva é do friso', async () => {
  const { mostrarColete } = await import('../js/fpcolete.js');
  const { NO_CORPO } = await import('../js/acabamento.js');
  const sat = c => { const h = {}; c.getHSL(h); return h.s; };
  const n = [50, 100, 150].map(m => { mostrarColete(m, m); const p = NO_CORPO.uColetePano.value, f = NO_CORPO.uColeteCor.value; return { L: claridade(p), pano: sat(p), friso: sat(f), Lf: claridade(f) }; });
  const [verde, azul, areia] = n;
  assert.ok(verde.L - azul.L > 15 && areia.L - verde.L > 15, `claridades juntas: ${n.map(x => x.L.toFixed(0))}`);
  for (const x of [azul, areia]) assert.ok(x.pano < x.friso * 0.75, `pano vivo demais: ${x.pano.toFixed(2)} contra ${x.friso.toFixed(2)} do friso`);
});

it('o nível sai do tamanho do colete, e zerado não há nenhum', async () => {
  const { mostrarColete } = await import('../js/fpcolete.js');
  const { NO_CORPO } = await import('../js/acabamento.js');
  const v = (a, m) => { mostrarColete(a, m); return NO_CORPO.uColete.value.toArray(); };
  assert.deepEqual([v(50, 50), v(75, 100), v(30, 150), v(0, 150), v(undefined, undefined)], [[1, 1], [2, 0.75], [3, 0.2], [0, 0], [0, 0]]);
});
