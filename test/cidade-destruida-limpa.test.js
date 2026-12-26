/* ================================================================
   PRÉDIO DERRUBADO LEVA A LOJA JUNTO.

   Vitrine, toldo, testeira, parapeito, poste, banca, carro coberto e piso da quadra são dado do
   acabamento da cidade (js/paredes.js). No evento da destruição nada disso pode
   ficar: nem desenho flutuando, nem caixa de bala no ar — no cliente, na consulta
   dos bots e no sólido do servidor.

   ÂNCORA: o lugar de cada peça da cidade DE PÉ. Uma reta curta cruza o miolo de
   cada uma; depois da queda, ela só pode ser barrada pelos escombros.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');
const { CHROME, bootGame } = require('./helpers/harness.js');
const Bots = require('../scripts/bots.js');

const modulo = f => import(url.pathToFileURL(path.join(__dirname, '..', 'js', f)).href);
/* retas de 0,3 m para fora de cada face da peça, pelo centro dela, nos dois eixos do chão */
const retasDaPeca = p => {
  const w = (p.w || 2 * p.r) / 2 + 0.3, d = (p.d || 2 * p.r) / 2 + 0.3;
  return [[{ x: p.x - w, y: p.y, z: p.z }, { x: p.x + w, y: p.y, z: p.z }], [{ x: p.x, y: p.y, z: p.z - d }, { x: p.x, y: p.y, z: p.z + d }]];
};

describe('cidade destruída: bots e servidor', () => {
  for (const semente of [424242, 99, 31337])
    it(`semente ${semente}: onde havia vitrine, toldo e testeira só os escombros barram`, async t => {
      const Par = await modulo('paredes.js');
      const terreno = await Bots.createBotTerrain(semente), solidos = await Bots.createBotSolids(semente, terreno);
      const mundo = Par.construirMundoSolido({ worldSeed: semente, heightAt: terreno.heightAt, slopeAt: terreno.slopeAt, WATER_LEVEL: terreno.WATER_LEVEL, CITY: terreno.CITY });
      const A = mundo.cidade.acabamento, pecas = A.predios.flatMap(p => p.pecas).concat(A.torre, A.praca, A.topo, A.pecasDosPostes, A.rua.filter(p => !p.folha));
      const soEscombros = Par.criarConsultaParedes(mundo.escombros);
      // a mesma lista que o server.js indexa em `montarSolo` (destruida)
      const servidor = Par.criarConsultaParedes(Par.paredesComCidadeDestruida(mundo));
      assert.equal(Par.paredesComCidadeDestruida(mundo).filter(w => w.city || (w.acabamento && !w.atracao)).length, 0, 'sobrou caixa urbana');
      let antes = 0, retas = 0; const noAr = [];
      for (const p of pecas) for (const [a, b] of retasDaPeca(p)) {
        retas++;
        if (solidos.intact.segmentBlocked(a, b)) antes++;
        const pode = soEscombros.segmentoBloqueado(a, b);
        if (solidos.destroyed.segmentBlocked(a, b) !== pode) noAr.push(['bot', a]);
        if (servidor.segmentoBloqueado(a, b) !== pode) noAr.push(['servidor', a]);
      }
      t.diagnostic(`${pecas.length} peças, ${retas} retas: ${antes} barradas de pé, ${noAr.length} no ar depois`);
      assert.ok(antes >= retas * 0.98, `âncora: de pé só ${antes} de ${retas} retas batem na peça`);
      assert.deepEqual(noAr.slice(0, 3), []);
    });
});

describe('cidade destruída: a tela e a bala do jogador', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, r;
  before(async () => {
    h = await bootGame({ port: 28464 });
    r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, S = G.Structures;
      const Par = await import('/js/paredes.js');
      const { cx, cz, gy } = { cx: S.city.center.x, cz: S.city.center.z, gy: S.NEXUS_INTERIOR.gy };
      const { LOTS } = await import('/js/citylayout.js');
      const lotes = LOTS.map((l, i) => Par.lote(l, i, cx, cz, gy));
      const A = Par.acabamentoDaCidade({ lotes, cx, cz, gy, towerTopY: S.towerTopY, heightAt: MP.heightAt });   // a praça pousa no relevo
      const pecas = A.predios.flatMap(p => p.pecas).concat(A.torre, A.praca, A.topo, A.pecasDosPostes, A.rua.filter(p => !p.folha));
      const visivel = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
      const varrer = () => {
        MP.scene.updateMatrixWorld(true);
        const alvos = [];
        MP.scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && visivel(o) && o.geometry.attributes.position && !o.material.isShaderMaterial) alvos.push(o); });
        const caixas = alvos.filter(o => { const b = new T.Box3().setFromObject(o); return b.max.x > cx - 60 && b.min.x < cx + 60 && b.max.z > cz - 60 && b.min.z < cz + 60; });
        const rc = new T.Raycaster(), out = { bala: 0, tela: 0, urbanas: {}, balaSemTela: [], retas: 0 };
        for (const p of pecas) for (const eixo of [0, 1]) {
          const m = (eixo ? (p.d || 2 * p.r) : (p.w || 2 * p.r)) / 2 + 0.3;
          const o = new T.Vector3(p.x - (eixo ? 0 : m), p.y, p.z - (eixo ? m : 0)), d = new T.Vector3(eixo ? 0 : 1, 0, eixo ? 1 : 0);
          if (o.y - MP.heightAt(o.x, o.z) < 0.2) continue;
          out.retas++;
          const tB = MP.rayBlockedAt(o, d, 2 * m), bala = tB < 2 * m - 1e-3;
          rc.set(o, d); rc.far = 2 * m;
          const hits = rc.intersectObjects(caixas, false);
          if (bala) out.bala++;
          if (hits.length) { out.tela++; for (const k of hits) if (/^city/.test(k.object.name)) out.urbanas[k.object.name] = (out.urbanas[k.object.name] || 0) + 1; }
          // dentro do escombro a reta não vê face: pergunta de cima também
          if (bala && !hits.length) {
            rc.set(new T.Vector3(p.x, 400, p.z), new T.Vector3(0, -1, 0)); rc.far = 500;
            const topo = rc.intersectObjects(caixas, false)[0];
            if (!topo || topo.point.y < p.y - 0.3) out.balaSemTela.push([+p.x.toFixed(1), +(p.y - gy).toFixed(1), +p.z.toFixed(1), +tB.toFixed(2)]);
          }
        }
        return out;
      };
      const nomes = () => { const l = []; MP.scene.traverse(o => { if (o.isMesh && /^city/.test(o.name) && visivel(o)) l.push(o.name); }); return l; };
      const dePe = varrer(); S.city.destroy();
      const caida = varrer(), sobrou = nomes(), paredes = S.walls.filter(w => w.city || (w.acabamento && !w.atracao)).length, telhados = MP.platforms ? MP.platforms.filter(p => p.city).length : 0;
      S.city.restore();
      return { dePe, caida, sobrou, paredes, telhados, volta: nomes() };
    });
  });
  after(async () => { if (h) await h.close(); });
  it('nada urbano desenhado, e nenhuma bala para onde a tela não mostra escombro', t => {
    t.diagnostic(JSON.stringify({ dePe: { ...r.dePe, balaSemTela: r.dePe.balaSemTela.length }, caida: r.caida, sobrou: r.sobrou, volta: r.volta }));
    assert.ok(r.dePe.bala >= r.dePe.retas * 0.95 && r.dePe.tela >= r.dePe.retas * 0.95, 'âncora: de pé, a bala e a tela têm de achar as peças');
    assert.deepEqual(r.sobrou, []);
    assert.deepEqual(r.caida.urbanas, {});
    assert.equal(r.paredes + r.telhados, 0, 'sobrou caixa ou telhado urbano');
    assert.deepEqual(r.caida.balaSemTela, []);
    assert.ok(r.caida.tela < r.dePe.tela * 0.4, `a tela ainda mostra ${r.caida.tela} de ${r.dePe.tela} peças`);
    assert.ok(r.volta.length >= 5, 'restore() não devolveu a cidade');
  });
});
