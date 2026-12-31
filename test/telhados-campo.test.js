/* ================================================================
   TELHADOS DO CAMPO — cabana e torre de vigia (js/telhados.js), no jogo.

   Antes: as duas águas da cabana formavam um V aberto para o céu, com a beira
   furando o forro por dentro da sala; o cone da torre nascia na cintura de quem
   sobe (o olho ficava DENTRO dele: invisível de fora, vendo tudo) e chovia no
   tampo; e a bala atravessava os dois. O feixe do ninho do atirador, subido
   junto com o telhado, não pode aparecer por dentro do forro.

   ÂNCORA: os triângulos DESENHADOS em volta de cada construção; a telha é
   reconhecida pela COR do vértice (a do desenho antigo também), nunca pelo
   dado de js/telhados.js.

   Portas 4216 e 4217.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

/* AUTOCONTIDA: roda na página */
async function medir() {
  const G = window.__game, MP = window.__MP, T = MP.THREE, QA = window.QA, { TOWER } = await import('/js/watchtower.js');
  await G.Structures.castle.ready;
  MP.renderer.setAnimationLoop(null);
  // a mobília como quem está ali a vê (de longe ela some: test/malha-desenhada/recheio-longe.js)
  MP.scene.traverse(o => { if (o.isLOD && o.name === 'recheioDaParada') { o.autoUpdate = false; o.levels.forEach((l, i) => { l.object.visible = i === 0; }); } });
  MP.scene.updateMatrixWorld(true);
  const sitios = G.Structures.sites.filter(s => s.type === 'cabana' || s.type === 'torre');
  const ondas = sitios.map(s => ({ s, tudo: [], telha: [] })), v = [0, 1, 2].map(() => new T.Vector3()), feixe = [];
  MP.scene.traverse(o => {
    const m = o.material;
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry.attributes.position || o === G.terrainMesh) return;
    for (let p = o; p; p = p.parent) if (!p.visible || p.isCamera || p.isBone) return;
    const p = o.geometry.attributes.position, cor = o.geometry.attributes.color, ix = o.geometry.index, n = ix ? ix.count : p.count;
    if (o.name === 'farolSegredo') { for (let i = 0; i < p.count; i++) feixe.push(new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); return; }
    if (Array.isArray(m) || m.transparent || m.isShaderMaterial) return;
    for (let i = 0; i < n; i += 3) {
      const k = [0, 1, 2].map(j => (ix ? ix.getX(i + j) : i + j));
      v.forEach((q, j) => q.fromBufferAttribute(p, k[j]).applyMatrix4(o.matrixWorld));
      for (const w of ondas) if (v.some(q => Math.abs(q.x - w.s.x) < 7 && Math.abs(q.z - w.s.z) < 7)) {
        const vermelho = cor && cor.getX(k[0]) > 0.35 && cor.getY(k[0]) < 0.1;      // 0xa84f35 em linear
        for (const l of vermelho ? [w.tudo, w.telha] : [w.tudo]) l.push(...v.flatMap(q => q.toArray()));
      }
    }
  });
  const malha = l => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(l, 3)); const m = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide })); m.updateMatrixWorld(true); return m; };
  const rc = new T.Raycaster(), o = new T.Vector3(), d = new T.Vector3(), CIMA = new T.Vector3(0, 1, 0), BAIXO = new T.Vector3(0, -1, 0);
  const bate = (m, de, dir, max = 1e3) => { rc.set(de, dir); rc.near = 0; rc.far = max; return rc.intersectObject(m, false)[0] || null; };
  // o ponto está dentro de alguma peça? (saídas menos entradas numa reta para cima)
  const dentro = (m, p) => { rc.set(p, CIMA); rc.near = 0; rc.far = 1e3; return rc.intersectObject(m, false).reduce((n, h) => n + Math.sign(h.face.normal.y), 0) > 0; };
  let semente = 7; const sorte = () => (semente = (semente * 1664525 + 1013904223) >>> 0) / 4294967296;

  /* a bala × o desenho: 500 retas curtas em volta do telhado. A que bate na telha
     desenhada para ali; a que passa por fora do desenho não para na altura dele */
  const balas = ({ tudo, telha }, y0) => {
    const cx = new T.Box3().setFromBufferAttribute(telha.geometry.attributes.position), r = { naTelha: 0, erro: 0, fora: 0, noAr: 0, ex: [] };
    for (let i = 0; i < 500; i++) {
      const alvo = new T.Vector3(...['x', 'y', 'z'].map(e => cx.min[e] - 0.3 + sorte() * (cx.max[e] - cx.min[e] + 0.6)));
      d.set(sorte() - 0.5, sorte() - 0.5, sorte() - 0.5).normalize(); o.copy(alvo).addScaledVector(d, -4);
      if (dentro(tudo, o)) continue;
      const h = bate(tudo, o, d, 8), b = MP.rayBlockedAt(o, d, 8);
      const naTelha = h && (bate(telha, o, d, 8) || { distance: 99 }).distance < h.distance + 1e-4;
      if (naTelha) { r.naTelha++; if (Math.abs(b - h.distance) > 0.05) { r.erro++; r.ex.push([+h.distance.toFixed(2), +b.toFixed(2)]); } }
      else if (!h && o.y + d.y * Math.min(b, 8) > y0) { r.fora++; if (b < 7.99) r.noAr++; }
    }
    return r;
  };

  const out = { cabanas: [], torres: [], feixe: { vertices: feixe.length, sobTeto: 0 } };
  for (const w of ondas) {
    const { s } = w, chao = MP.heightAt(s.x, s.z), tudo = malha(w.tudo), telha = malha(w.telha);
    const topo = (x, z) => { const h = bate(telha, o.set(x, chao + 30, z), BAIXO); return h ? h.point.y : null; };
    if (s.type === 'cabana') {
      const cx = new T.Box3().setFromBufferAttribute(telha.geometry.attributes.position), r = { x: s.x, z: s.z, cai: 99, naSala: 0, salas: 0, pelaPorta: 0, ceu: 0 };
      // a telha cai do meio para as duas beiras (a cumeeira é ao longo de x)
      for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) { const x = cx.min.x + (cx.max.x - cx.min.x) * f, m = topo(x, s.z + 0.2); for (const z of [cx.min.z + 0.05, cx.max.z - 0.05]) r.cai = Math.min(r.cai, m - topo(x, z)); }
      // da sala olha-se para cima: o que se vê é o forro, nunca a telha
      for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
        o.set(s.x + i * 0.25, chao + 1.7, s.z + j * 0.25);
        const a = bate(tudo, o, CIMA, 6), t = bate(telha, o, CIMA, 6);
        if (!a || a.point.y > chao + 4.2) continue;           // fora da sala
        r.salas++; if (t && t.distance < a.distance + 1e-4) r.naSala++;
      }
      // de fora, pela porta (fachada +z), para o alto da parede do fundo: a parede acabava 11 cm abaixo do forro
      const fundo = bate(tudo, o.set(s.x + 0.3, chao + 1.5, s.z), d.set(0, 0, -1), 4).distance;
      for (const L of [3, 4.5, 6, 8]) for (let i = -4; i <= 4; i++) for (let h = 2.6; h < 3.05; h += 0.01) {
        const x = s.x + i * 0.1, z = s.z + fundo + L;
        o.set(x, MP.heightAt(x, z) + 1.62, z); d.set(x, chao + h, s.z - fundo).sub(o);
        if (o.y + d.y * L / (L + 2 * fundo) > chao + 2.4) continue;                 // por cima da verga
        r.pelaPorta++; if (!bate(tudo, o, d.normalize(), 30)) r.ceu++;
      }
      r.balas = balas({ tudo, telha }, chao + 3.5);
      out.cabanas.push(r); continue;
    }
    const tampo = chao + TOWER.H + TOWER.DECK_T / 2, r = { x: s.x, z: s.z, olhares: 0, naTelha: 0, deFora: 0, chove: 0, semTelha: 0, choveEmCima: 0, folga: 99, subiu: 0 };
    // o olho no tampo, à volta e para baixo; e a cabeça de quem está no tampo vista a 25 m, do chão
    for (const [a, c] of [[0, 0], [1.2, 1.2], [-1.2, 1.2], [1.2, -1.2], [-1.2, -1.2]]) for (let k = 0; k < 24; k++) for (const q of [-0.5, -0.2, 0, 0.15]) {
      const g = k * Math.PI / 12; r.olhares++;
      if (bate(telha, o.set(s.x + a, tampo + 1.62, s.z + c), d.set(Math.cos(g), q, Math.sin(g)).normalize(), 9)) r.naTelha++;
    }
    for (let k = 0; k < 24; k++) {
      const g = k * Math.PI / 12 + 0.05, x = s.x + Math.cos(g) * 25, z = s.z + Math.sin(g) * 25;
      o.set(x, MP.heightAt(x, z) + 1.62, z); d.set(s.x, tampo + 1.6, s.z).sub(o); const len = d.length();
      if (!bate(tudo, o, d.normalize(), len)) r.deFora++;
    }
    // chuva: onde há telha por cima não chove no tampo, e em cima da telha chove
    for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
      const x = s.x + i * 0.25, z = s.z + j * 0.25, t = topo(x, z);
      if (!bate(telha, o.set(x, tampo + 1.62, z), CIMA)) r.semTelha++;
      if (!G.Cover.isCovered(x, tampo + 1.62, z)) r.chove++;
      if (t === null || G.Cover.isCovered(x, t + 0.6, z)) r.choveEmCima++;
    }
    // pulo no meio e nos cantos: entre o olho e a telha sobra mais que o plano de corte da câmera
    for (const [a, c] of [[0, 0], [1.4, 1.4], [-1.4, 1.4], [1.4, -1.4], [-1.4, -1.4]]) {
      QA.reset(s.x + a, s.z + c); G.player.pos.set(s.x + a, tampo + 0.02, s.z + c); G.player.vel.set(0, 0, 0); QA.tick(10);
      const de = G.player.pos.y;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      for (let i = 0; i < 60; i++) {
        QA.tick(1); if (i === 2) window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
        o.setFromMatrixPosition(MP.camera.matrixWorld); r.subiu = Math.max(r.subiu, G.player.pos.y - de);
        const h = bate(telha, o, CIMA); r.folga = Math.min(r.folga, h ? h.distance : -1);      // sem telha por cima, passou dela
        for (let k = 0; k < 8; k++) { const l = bate(telha, o, d.set(Math.cos(k * Math.PI / 4), k % 2, Math.sin(k * Math.PI / 4)).normalize()); if (l) r.folga = Math.min(r.folga, l.distance); }
      }
    }
    r.balas = balas({ tudo, telha }, tampo + 2.6);
    if (feixe.length && Math.hypot(feixe[0].x - s.x, feixe[0].z - s.z) < 3) { out.feixe.torre = [s.x, s.z]; for (const q of feixe) if (bate(tudo, q, CIMA)) out.feixe.sobTeto++; }
    out.torres.push(r);
  }
  return out;
}

describe('telhados do campo: a cabana e a torre de vigia desenhadas', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  [['424242', 4216], ['90210', 4217]].forEach(([semente, port]) => describe(`semente ${semente}`, () => {
    let r;
    before(async () => { const h = await bootGame({ port, online: false, worldSeed: semente }); try { r = await h.play(medir); r.erros = h.pageErrors; } finally { await h.close(); } });
    const mostra = (t, l) => t.diagnostic(JSON.stringify(l));

    it('cabana: a telha cai para as beiras, não aparece dentro da sala, e o forro fecha com a parede', t => {
      mostra(t, r.cabanas.map(({ cai, naSala, salas, ceu, pelaPorta }) => ({ cai: +cai.toFixed(2), naSala, salas, ceu, pelaPorta })));
      assert.equal(r.cabanas.length, 6);
      for (const c of r.cabanas) {
        assert.ok(c.salas > 60, `sala mal amostrada: ${JSON.stringify(c)}`);
        assert.ok(c.cai > 0.8, `a cumeeira está ${c.cai.toFixed(2)} m acima da beira em (${c.x}, ${c.z}): telhado virado`);
        assert.equal(c.naSala, 0, `telha dentro da sala em (${c.x}, ${c.z})`);
        assert.ok(c.pelaPorta > 100, `olhares pela porta de menos: ${c.pelaPorta}`);
        assert.equal(c.ceu, 0, `de fora, ${c.ceu} de ${c.pelaPorta} olhares pela porta veem o céu entre a parede e o forro`);
      }
    });
    it('torre: quem está no tampo vê e é visto, e pula sem enfiar o olho na telha', t => {
      mostra(t, r.torres.map(({ naTelha, olhares, deFora, folga, subiu }) => ({ naTelha, olhares, deFora, folga: +folga.toFixed(2), subiu: +subiu.toFixed(2) })));
      assert.equal(r.torres.length, 6);
      for (const c of r.torres) {
        assert.equal(c.naTelha, 0, `${c.naTelha} de ${c.olhares} olhares do tampo batem na telha`);
        assert.ok(c.deFora > 12, `a 25 m só se vê a cabeça de quem está no tampo de ${c.deFora} dos 24 lados`);
        assert.ok(c.subiu > 1.4, `o pulo não saiu (${c.subiu.toFixed(2)} m): o caso não mede`);
        assert.ok(c.folga > 0.08, `no pulo o olho fica a ${c.folga.toFixed(2)} m da telha`);
      }
      assert.deepEqual(r.erros, []);
    });
    it('torre: não chove no tampo, e chove em cima da telha', t => {
      mostra(t, r.torres.map(({ chove, semTelha, choveEmCima }) => ({ chove, semTelha, choveEmCima })));
      for (const c of r.torres) assert.deepEqual([c.semTelha, c.chove, c.choveEmCima], [0, 0, 0]);
    });
    it('a bala para na telha desenhada, e não para no ar ao lado dela', t => {
      const todos = [...r.cabanas, ...r.torres].map(c => c.balas);
      mostra(t, todos.map(({ naTelha, erro, fora, noAr }) => [naTelha, erro, fora, noAr]));
      for (const b of todos) {
        assert.ok(b.naTelha > 60 && b.fora > 20, `amostra pequena: ${JSON.stringify(b)}`);
        assert.deepEqual([b.erro, b.noAr], [0, 0], JSON.stringify(b));
      }
    });
    it('o feixe do ninho do atirador nasce em cima do telhado, e não dentro dele', () => {
      assert.ok(r.feixe.vertices >= 16 && r.feixe.torre, 'o feixe do ninho não foi achado sobre uma torre');
      assert.equal(r.feixe.sobTeto, 0, `${r.feixe.sobTeto} de ${r.feixe.vertices} vértices do feixe têm telhado por cima`);
    });
  }));
});
