/* Duas peças desenhadas com a face no MESMO plano piscam quando a câmera anda (as duas têm a mesma profundidade e a
   placa de vídeo sorteia quem aparece). O espelho do bar piscava inteiro, 5,5 m²: 333 pares no mapa 424242.
   E o contrário: enfeite de parede posto fundo demais some dentro dela (quatro quadros das paradas nunca apareceram).
   A régua é a caixa de cada peça como ela é desenhada. */
const test = require('node:test');
const assert = require('node:assert');
const { mundoComPisos, importar } = require('./helpers/piso-node');

const SEMENTES = [424242, 1, 777, 31337];
const FOLGA = 0.0015;                    // metros: mais perto que isso é o mesmo plano
const MANCHA = 0.03;                     // m² (17 × 17 cm): a ruína assenta pedra por pedra na encosta e uma tora pode empatar por acaso
const LADO = 4;                          // célula da grade de busca

const chave = (x, z) => Math.floor(x / LADO) + ',' + Math.floor(z / LADO);
const guarda = (grade, o, x0, x1, z0, z1) => { for (let x = Math.floor(x0 / LADO); x <= Math.floor(x1 / LADO); x++) for (let z = Math.floor(z0 / LADO); z <= Math.floor(z1 / LADO); z++) { const k = x + ',' + z; (grade.get(k) || grade.set(k, []).get(k)).push(o); } };
const dentro = (q, a, b) => q.every((v, e) => v > a[e] && v < b[e]);

/* As peças desenhadas do mapa (caixa reta) e a pergunta "este ponto está dentro de alguma coisa desenhada?" */
async function mapa(semente) {
  const Castelo = await importar('castle.js'), { mundo: m, t } = await mundoComPisos(semente), chao = t.heightAt, P = [];
  const poe = (lista, onde) => { for (const p of lista) if (p && p.w && !p.oculta && p.desenho !== false && !(p.giroX || p.giroZ || p.ry) && (!p.forma || p.forma === 'caixa'))
    P.push({ ...p, onde, min: [p.x - p.w / 2, p.y - p.h / 2, p.z - p.d / 2], max: [p.x + p.w / 2, p.y + p.h / 2, p.z + p.d / 2] }); };
  for (const [nome, lista] of Object.entries(m.pecas)) lista.forEach((q, i) => poe(q.w ? [q] : Array.isArray(q) ? q : [...q.pecas, ...(q.luzes || [])], q.w ? nome : `${nome} ${i}`));
  for (const l of m.cidade.lojas) poe(l.pecas, 'loja ' + l.nome);
  const A = m.cidade.acabamento; A.predios.forEach((p, i) => poe(p.pecas, 'prédio ' + i)); for (const k of ['praca', 'torre', 'topo']) poe(A[k], k);
  const C = m.plano.forte, y = Castelo.castleGeometry({ center: C, heightAt: chao }).placement.originY; assert.ok(Number.isFinite(y));
  poe(Castelo.acabamentoDoCastelo().map(q => ({ ...q, x: q.x + C.x, y: q.y + y, z: q.z + C.z, w: q.sx, h: q.sy, d: q.sz })), 'castelo');
  assert.ok(P.length > 4000, `só ${P.length} peças: a lista encolheu e o teste não mede mais o mapa`);
  const pecas = new Map(), muros = new Map();
  P.forEach((p, i) => guarda(pecas, i, p.min[0], p.max[0], p.min[2], p.max[2]));
  // parede de prédio, muralha e portão também tapam, e não estão nas listas de peças (volume de colisão de móvel não tapa: não é desenhado)
  m.paredes.forEach((w, i) => { if (/^(lote#\d+(\/térreo)?|nexus\/(casca|muro|pilar)|castelo\/(foundation|wall|gate|keep|front).*)$/.test(m.origens[i])) guarda(muros, w, w.x0, w.x1, w.z0, w.z1); });
  const tapado = (q, menos = -1, semVidro = false) => q[1] < chao(q[0], q[2]) || (pecas.get(chave(q[0], q[2])) || []).some(i => i !== menos && !(semVidro && P[i].quebra && P[i].quebra.tipo === 'vidro') && dentro(q, P[i].min, P[i].max))
    || (muros.get(chave(q[0], q[2])) || []).some(w => dentro(q, [w.x0, w.y0, w.z0], [w.x1, w.y1, w.z1]));
  return { P, pecas, tapado, chao };
}
/* quanto da face (de `m0` a `m0 + tam`, na altura `plano`, olhando para `lado`) tem ar na frente: 0 a 1 */
function aVista({ tapado }, e, lado, plano, m0, tam, ar, menos, F = [0.1, 0.3, 0.5, 0.7, 0.9]) {
  const [u, v] = [0, 1, 2].filter(q => q !== e); let livres = 0;
  for (const fu of F) for (const fv of F) { const q = [0, 0, 0]; q[e] = plano + (lado === 'max' ? ar : -ar); q[u] = m0[0] + tam[0] * fu; q[v] = m0[1] + tam[1] * fv; if (!tapado(q, menos)) livres++; }
  return livres / F.length ** 2;
}
const ondeFica = (semente, p) => `semente ${semente}, ${p.onde} em (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}), cor ${p.cor.toString(16)}`;

test('nenhuma peça do mapa divide a face com outra de cor diferente', async () => {
  const achados = [];
  for (const semente of SEMENTES) {
    const M = await mapa(semente), { P } = M, vistos = new Set();
    for (const L of M.pecas.values()) for (let i = 0; i < L.length; i++) for (let k = i + 1; k < L.length; k++) {
      const a = P[L[i]], b = P[L[k]], id = L[i] * 1e6 + L[k]; if (a.cor === b.cor || vistos.has(id)) continue; vistos.add(id);
      for (let e = 0; e < 3; e++) for (const lado of ['min', 'max']) {
        if (Math.abs(a[lado][e] - b[lado][e]) > FOLGA) continue; if (e === 1 && lado === 'min' && a.min[1] < M.chao(a.x, a.z) + 0.6) continue;   // a barriga rente ao chão ninguém vê
        const eixos = [0, 1, 2].filter(q => q !== e), m0 = eixos.map(q => Math.max(a.min[q], b.min[q])), tam = eixos.map((q, j) => Math.min(a.max[q], b.max[q]) - m0[j]); if (Math.min(...tam) < 0.02) continue;
        const area = tam[0] * tam[1] * aVista(M, e, lado, a[lado][e], m0, tam, 0.01); if (area > MANCHA) achados.push(`${area.toFixed(2)} m², ${ondeFica(semente, a)} com ${b.cor.toString(16)}, face ${'xyz'[e]}`);
      }
    }
  }
  assert.strictEqual(achados.length, 0, `${achados.length} pares piscam:\n${achados.slice(0, 12).join('\n')}`);
});

/* o que está atrás do vidro da geladeira (`atras`) só aparece quando ele quebra (js/quebraveis.js): mede-se sem o vidro */
test('quadro, espelho e cartaz aparecem: nenhum fica dentro da parede', async () => {
  const achados = []; let chapas = 0, atras = 0;
  for (const semente of SEMENTES) {
    const T = await mapa(semente), semVidro = { ...T, tapado: (q, menos) => T.tapado(q, menos, true) };
    T.P.forEach((p, i) => {
      const M = p.atras ? semVidro : T; if (p.atras) atras++;
      const fina = p.w <= 0.06 ? 0 : p.d <= 0.06 ? 2 : -1, medida = [p.w, p.h, p.d]; if (fina < 0 || Math.min(...medida.filter((_, q) => q !== fina)) < 0.3) return; chapas++;
      const some = [0, 1, 2].every(e => { const eixos = [0, 1, 2].filter(q => q !== e), m0 = eixos.map(q => p.min[q]), tam = eixos.map(q => medida[q]); return ['min', 'max'].every(lado => aVista(M, e, lado, p[lado][e], m0, tam, 0.001, i, [0.02, 0.26, 0.5, 0.74, 0.98]) === 0); });
      if (some) achados.push(ondeFica(semente, p));   // nem de lado: junta de muro e porta de armário são embutidas, mas a beirada aparece
    });
  }
  assert.ok(atras > 200, `só ${atras} peças atrás de vidro: a marca se perdeu`);
  assert.ok(chapas > 800, `só ${chapas} chapas medidas`);
  assert.strictEqual(achados.length, 0, `${achados.length} chapas que ninguém vê:\n${achados.slice(0, 12).join('\n')}`);
});
