/* ================================================================
   A RUA À NOITE: A LUZ PINTADA DOS POSTES (js/urbano.js, manchasDeLuz).

   O chão da avenida ficava a 3 de 255. A luz é uma textura por cima da cidade, e o
   asfalto que se pisa são DUAS malhas: a rua da cidade e a estrada que entra nela.
   A mancha tem de atravessar a emenda, e tem de apagar quando a cidade cai — a
   estrada continua lá, os postes não. Mede a luz que sai do chão desenhado
   (alvo em ponto flutuante, sem a curva de tom da tela).
   ================================================================ */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

const SKIP = !CHROME && 'Chrome não encontrado';

describe('cidade à noite: a luz dos postes no chão', { skip: SKIP }, () => {
  let h, r;
  before(async () => {
    h = await bootGame({ port: 28466 });
    r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, S = G.Structures, scene = MP.scene, R = MP.renderer;
      const { CITY_CENTER: C } = await import('/js/citylayout.js');
      window.QA.reset(C.x + 26, C.z + 50);
      const hora = tod => { for (let i = 0; i < 20; i++) { G.Env.tod = tod; G.Env.weather = 'limpo'; window.QA.tick(1); } };
      const alvo = new T.WebGLRenderTarget(16, 16, { type: T.FloatType });
      const cam = new T.PerspectiveCamera(4, 1, 0.1, 60), ray = new T.Raycaster(), px = new Float32Array(16 * 16 * 4);
      // de cima, a 12 m: média da luz num quadrado de 0,8 m, e a malha que está ali
      const chao = (lx, lz) => {
        const x = C.x + lx, z = C.z + lz, y = G.heightAt(x, z);
        cam.position.set(x, y + 12, z); cam.up.set(0, 0, -1); cam.lookAt(x, y, z); cam.updateMatrixWorld(true);
        ray.set(cam.position, new T.Vector3(0, -1, 0)); ray.far = 14;
        const malhas = []; scene.traverse(o => { if (o.isMesh && ['pistaMesh', 'cityTrimMesh'].includes(o.name) && o.visible) malhas.push(o); });
        const hit = ray.intersectObjects(malhas, false)[0], antes = R.getRenderTarget();
        R.setRenderTarget(alvo); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(alvo, 0, 0, 16, 16, px); R.setRenderTarget(antes);
        let s = 0; for (let i = 0; i < px.length; i += 4) s += (px[i] + px[i + 1] + px[i + 2]) / 3;
        return { luz: s / 256, malha: hit && hit.object.name };
      };
      const eixo = () => { const o = []; for (let lz = 44; lz <= 57; lz += 0.5) o.push({ lz, ...chao(24.4, lz) }); return o; };
      const entradas = () => [62, -45].map(lz => ({ lz, ...chao(24.4, lz) }));   // onde se está ao chegar pelo sul e pelo norte
      // a mesma cena com o mapa de luz preto: a diferença é o que os postes põem no chão
      /* os quatro materiais que recebem a luz levam o MESMO uniform em `mat.uniforms` (o
         aquecimento do menu acha a textura ali) e uma chave de programa que diz que o shader mudou */
      const mats = { relevo: G.terrainMesh.material, estrada: scene.getObjectByName('pistaMesh').material,
        fachada: scene.getObjectByName('cityMesh').material, acabamento: scene.getObjectByName('cityTrimMesh').material };
      const uniforms = Object.fromEntries(Object.entries(mats).map(([k, m]) => [k, { mesmo: !!(m.uniforms && m.uniforms.uMancha === mats.estrada.uniforms.uMancha),
        textura: !!(m.uniforms && m.uniforms.uMancha && m.uniforms.uMancha.value && m.uniforms.uMancha.value.isDataTexture), chave: m.customProgramCacheKey() }]));
      const mapa = mats.estrada.uniforms.uMancha, cheio = mapa.value, preto = new T.DataTexture(new Uint8Array(4), 1, 1);
      preto.needsUpdate = true;
      const postes = (onde = eixo) => { const com = onde(); mapa.value = preto; const sem = onde(); mapa.value = cheio; return com.map((p, i) => ({ ...p, luz: p.luz - sem[i].luz })); };
      // do eixo da estrada para fora, nas duas entradas: asfalto, beira e relevo
      const beira = () => [62, -46].flatMap(lz => { const o = []; for (let lx = 26; lx <= 39; lx += 0.5) o.push({ lx, lz, ...chao(lx, lz) }); return o; });
      /* as quatro lojas mobiliadas (js/mobilia-cidade.js): a calçada a 1 e a 2,5 m da porta da
         frente. A frente é a da sala (js/cityinterior.js, plan.frontFace), não a do lote */
      const { LOJAS } = await import('/js/mobilia-cidade.js');
      const N = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] };
      const vitrines = () => S.cityInteriors.filter(i => LOJAS[i.idx]).flatMap(i => {
        const [nx, nz] = N[i.plan.frontFace], m = nx ? i.plan.w / 2 : i.plan.d / 2;
        return [1, 2.5].map(d => ({ idx: i.idx, d, ...chao(i.bx - C.x + nx * (m + d), i.bz - C.z + nz * (m + d)) }));
      });
      hora(0.5); const dia = postes();
      // o saguão da Torre é de vidro e aceso: o chão da praça a 1,5 e a 4 m de cada uma das quatro fachadas
      const praca = () => [[0, 1], [0, -1], [1, 0], [-1, 0]].flatMap(([a, b]) => [1.5, 4].map(d => ({ lado: `${a},${b}`, d, ...chao(a * (9 + d) + b * 5, b * (9 + d) + a * 5) })));
      hora(0.95); const noite = eixo(), soPostes = postes(), naBeira = postes(beira), chegada = entradas(), lojas = postes(vitrines), daTorre = postes(praca);
      S.city.destroy(); hora(0.95); const caida = eixo(), semPoste = entradas();
      S.city.restore(); hora(0.95); const volta = eixo();
      alvo.dispose();
      return { dia, noite, soPostes, naBeira, caida, volta, chegada, semPoste, uniforms, lojas, daTorre };
    });
  });
  after(async () => { if (h) await h.close(); });

  const da = (lista, malha) => lista.filter(p => p.malha === malha);
  const media = l => l.reduce((s, p) => s + p.luz, 0) / l.length;
  /* a 1 m da porta, 0,093 a 0,458 com a vitrine; sem ela, 0 no bar e 0,008 na barbearia (o que
     sobra é poste). A 2,5 m vale um terço */
  const LIMIAR_VITRINE = 0.04;

  it('relevo, estrada, fachada e acabamento levam a mesma textura em mat.uniforms, e a chave do programa diz quem a pinta', () => {
    for (const [k, u] of Object.entries(r.uniforms)) {
      assert.ok(u.mesmo && u.textura, `${k}: ${JSON.stringify(u)}`);
      assert.match(u.chave, k === 'relevo' || k === 'estrada' ? /mancha/ : /urbano[FR]/, `${k}: chave ${u.chave.slice(-40)}`);
    }
  });

  it('a sonda vê as duas malhas do asfalto, dos dois lados da emenda', () => {
    assert.ok(da(r.noite, 'cityTrimMesh').length >= 4 && da(r.noite, 'pistaMesh').length >= 4, JSON.stringify(r.noite));
  });

  it('a mancha atravessa a emenda: a luz dos postes não é cortada onde a malha muda', () => {
    const l = r.soPostes, i = l.findIndex((p, k) => k && p.malha === 'pistaMesh' && l[k - 1].malha === 'cityTrimMesh');
    assert.ok(i > 2, 'emenda não encontrada');
    const rua = media(l.slice(i - 3, i)), estrada = media(l.slice(i, i + 3));
    assert.ok(rua > 0.005, `sonda cega: os postes põem só ${rua.toFixed(4)} na rua`);
    assert.ok(estrada > rua * 0.5 && estrada < rua * 2, `na emenda a luz dos postes pula de ${rua.toFixed(4)} para ${estrada.toFixed(4)}`);
  });

  it('na beira da estrada a luz segue pelo relevo, sem faixa preta', () => {
    assert.ok(r.naBeira.some(p => p.malha === 'pistaMesh') && r.naBeira.some(p => !p.malha), 'a sonda não cruzou do asfalto para o relevo');
    const preto = r.naBeira.filter(p => p.luz < 0.003);
    assert.deepEqual(preto, [], 'chão sem luz de poste ao lado de chão iluminado');
  });

  it('as duas entradas têm luz no asfalto da estrada', () => r.chegada.forEach((p, i) => {
    assert.equal(p.malha, 'pistaMesh');
    assert.ok(p.luz > r.semPoste[i].luz * 2, `z ${p.lz}: ${p.luz.toFixed(4)} com poste, ${r.semPoste[i].luz.toFixed(4)} sem`);
  }));

  /* a vitrine da loja mobiliada fica acesa (e20d864): a mancha só olhava `terreo: 'loja'`, e a frente
     das quatro lojas da missão era a calçada mais escura da cidade */
  it('a vitrine das quatro lojas mobiliadas clareia a calçada da frente, e menos longe da porta', t => {
    t.diagnostic(r.lojas.map(p => `${p.idx}@${p.d}: ${p.luz.toFixed(4)} ${p.malha}`).join(' · '));
    assert.equal(new Set(r.lojas.map(p => p.idx)).size, 4, `a sonda achou ${JSON.stringify(r.lojas.map(p => p.idx))}`);
    const escuro = r.lojas.filter(p => p.luz < (p.d < 2 ? LIMIAR_VITRINE : LIMIAR_VITRINE / 3));
    assert.deepEqual(escuro, [], 'loja mobiliada sem luz na calçada da frente');
    for (let i = 0; i < r.lojas.length; i += 2) assert.ok(r.lojas[i].luz > r.lojas[i + 1].luz, `lote ${r.lojas[i].idx}: a luz não cai com a distância`);
  });

  it('o saguão aceso da Torre clareia a praça nos quatro lados, e menos longe do vidro', () => {
    const escuro = r.daTorre.filter(p => p.luz < (p.d < 2 ? 0.006 : 0.0015));
    assert.deepEqual(escuro, [], 'praça preta ao lado do saguão aceso');
    for (let i = 0; i < r.daTorre.length; i += 2) assert.ok(r.daTorre[i].luz > r.daTorre[i + 1].luz, `${r.daTorre[i].lado}: a luz não cai com a distância`);
  });

  it('cidade derrubada apaga: a estrada não fica iluminada por poste que caiu', () => {
    const l = lista => media(da(lista, 'pistaMesh').filter(p => p.lz <= 55));
    assert.ok(l(r.noite) > l(r.caida) * 2, `de pé ${l(r.noite).toFixed(4)}, derrubada ${l(r.caida).toFixed(4)}`);
    assert.ok(Math.abs(l(r.volta) / l(r.noite) - 1) < 0.1, `restaurada ${l(r.volta).toFixed(4)}, antes ${l(r.noite).toFixed(4)}`);
  });

  it('de dia a mancha não existe', () => {
    assert.ok(r.dia.every(p => p.luz === 0), `os postes acendem ao meio-dia: ${JSON.stringify(r.dia.filter(p => p.luz).slice(0, 3))}`);
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors || [], []));
});
