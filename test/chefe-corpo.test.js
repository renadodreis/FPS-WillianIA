/* ================================================================
   O CORPO DO DONO DO MORRO (js/corpoforma.js, js/corpos.js).

   O dono pediu um chefe "com visual diferenciado e destacado para ser reconhecido
   como o alvo principal". Ele mora na malha única dos soldados, então duas contas
   andam juntas: a dele (achado a 60 m, o tiro acerta o que se vê, nada solto no ar)
   e a dos outros, que não podem pagar um triângulo por ele existir.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { criarPalco, folga } = require('./helpers/inimigo-node');
const { CHROME, bootGame } = require('./helpers/harness');

const CLASSE_EM = 42 * 4 + 3, COLUNAS = 44, ESCALA = 1.18 * 0.8333, TINTA = 0x23262d;
const S = 1, X = 2, COLETE = 4, MOCHILA = 16, CHEFE = 32, BLINDAGEM = 64, DONO = CHEFE | BLINDAGEM;

describe('O dono do morro: o corpo', () => {
  let P, E, ix, cl;
  before(async () => { P = await criarPalco(); P.por('soldado'); E = P.C.especies.soldado; ix = E.malha.geometry.index; cl = E.malha.geometry.attributes.aPeca; });
  const por = (roupa, escala = 0.8333, tinta = 0x5f6f45) => { const c = P.por('soldado', { classe: roupa, escala }); c.tinta.setHex(tinta); return c; };
  function cena(quem) {
    for (const c of E.lista) c.group.visible = false;
    P.cam.fov = 70; P.cam.position.set(0, 1.6, 0); P.cam.lookAt(0, 1.6, -100); P.cam.updateProjectionMatrix(); P.cam.updateMatrixWorld();
    quem.forEach(([roupa, d], i) => { const c = por(roupa, roupa & CHEFE ? ESCALA : 0.8333); c.group.position.set((i - quem.length / 2) * 0.5 * d / 8, 0, -d); c.quadro(1 / 60); });
    P.C.raiz.update(P.cam);
  }
  /* o que os comandos mandam: por linha da textura, quantas vezes sai cada triângulo que ela veste */
  const comandos = () => [E.malha, E.miudas, E.chefe].filter(m => m && m.visible && m.geometry.instanceCount);
  const trecho = g => [g.drawRange.start, Math.min(ix.count, g.drawRange.start + g.drawRange.count)];
  const pagos = () => comandos().reduce((s, m) => { const [a, b] = trecho(m.geometry); return s + (b - a) / 3 * m.geometry.instanceCount; }, 0);
  const veste = (t, roupa) => { const c = cl.getY(ix.getX(t)); return !c || (c & roupa) !== 0; };
  function linhas() {
    const L = [];
    for (const m of comandos()) for (let l = 0; l < m.geometry.instanceCount; l++) {
      const roupa = E.dados[l * COLUNAS * 4 + CLASSE_EM], M = L[l] || (L[l] = { roupa, n: new Map() }), [a, b] = trecho(m.geometry);
      for (let t = a; t < b; t += 3) if (veste(t, roupa)) M.n.set(t, (M.n.get(t) || 0) + 1);
    }
    return L;
  }
  const inteiro = roupa => { let n = 0; for (let t = 0; t < ix.count; t += 3) if (veste(t, roupa)) n++; return n; };

  it('os outros não pagam por ele: soldado e Executivo mandam os mesmos triângulos de antes', () => {
    cena([[S, 8], [S | COLETE, 8], [S | MOCHILA, 12]]);
    assert.equal(pagos() / 3, 4054, 'soldado de perto');           // medido antes de o chefe entrar na malha
    assert.equal(comandos().length, 1);
    cena([[S, 90], [S, 90]]);
    assert.equal(pagos() / 2, 2712, 'soldado de longe');
    cena([[X, 8], [S, 8]]);
    assert.equal(pagos() / 2, 7668, 'com um Executivo na tela');
  });
  it('à vista, ele sai inteiro, na primeira linha, com um comando a mais; os guardas seguem inteiros', () => {
    for (const quem of [[[S, 8], [DONO, 8], [S | COLETE, 12]], [[S, 90], [S, 8], [DONO, 14], [S | COLETE, 90]], [[X, 8], [DONO, 8]], [[DONO, 60]]]) {
      cena(quem); const L = linhas(), junta = quem.length > 1 && quem.some(q => q[1] > 45) && quem.some(q => q[1] < 45);
      assert.equal(L.length, quem.length); assert.equal(L[0].roupa, DONO, 'o chefe não está na linha 0');
      assert.equal(comandos().length, junta ? 3 : 2);
      const perto = L.slice(0, junta ? 2 : quem[0][1] > 45 ? 0 : L.length);
      for (const M of perto) { assert.equal(M.n.size, inteiro(M.roupa), `veste ${M.roupa}: ${M.n.size} de ${inteiro(M.roupa)}`); assert.ok([...M.n.values()].every(v => v === 1), 'triângulo desenhado duas vezes'); }
      /* as peças dele saem mesmo de longe */
      let dele = 0; for (const t of L[0].n.keys()) if (cl.getY(ix.getX(t)) & DONO) dele++;
      assert.ok(dele > 2700, `só ${dele} triângulos do chefe`);
    }
  });
  it('custa o que um soldado custa, e o colete sai com a classe', () => {
    const cheio = inteiro(DONO), sem = inteiro(CHEFE), guarda = inteiro(S | COLETE | MOCHILA);
    assert.ok(cheio < guarda * 1.05, `${cheio} triângulos contra ${guarda} do guarda equipado`);
    assert.ok(cheio - sem > 250, 'o colete não é peça à parte');
    const c = por(DONO, ESCALA), largo = () => { const t = P.desenho(c, { ossos: o => o === 1 }).v.filter(v => v.y > 1.15 && v.y < 1.3); return Math.max(...t.map(v => v.z)); };
    c.quadro(1 / 60); const com = largo(); c.classe &= ~BLINDAGEM; c.quadro(1 / 60);
    assert.ok(com - largo() > 0.03, 'sem o colete o peito não recuou');
  });

  it('o tiro que passa pelo desenho acerta, e o que passa ao lado não, com e sem colete', async () => {
    const { criarCorpo } = await import('../js/corpo.js'), Corpo = criarCorpo(P.THREE);
    let fura = 0, sobra = 0, ar = 0;
    for (const roupa of [DONO, CHEFE]) for (const mira of [0, 1]) {
      const c = por(roupa, ESCALA); c.pose.mira = mira;
      for (let i = 0; i < 100; i++) { if (!mira) c.group.position.z += 1.9 / 60; c.quadro(1 / 60); }
      const esf = Corpo.esferas({ corpo: c, group: c.group, hitSpheres: () => c.esferas() }).map(e => ({ c: e.c.clone(), r: e.r, part: e.part }));
      assert.ok(esf.some(e => e.part === 'head') && esf.length > 60);
      const { tri } = P.desenho(c);
      for (let a = 0; a < 8; a++) { const f = folga(tri, esf, a * Math.PI / 4); fura = Math.max(fura, f.fura); sobra = Math.max(sobra, f.sobra); ar = Math.max(ar, f.ar); }
    }
    assert.ok(fura < 0.05, `${(fura * 100).toFixed(1)} % do desenho não acerta`);
    assert.ok(sobra <= 0.16, `acerta ${(sobra * 100).toFixed(0)} cm fora do desenho`);
    assert.ok(ar < 0.4, `acerta o ar em ${(ar * 100).toFixed(0)} % da área do corpo`);
  });

  /* cada pedaço (triângulos ligados por vértice) tem de encostar em outro do mesmo osso ou do vizinho */
  it('nenhuma peça solta no ar: óculos, corrente, relógio e placas encostam no corpo', () => {
    const G = E.malha.geometry.attributes, V = new P.THREE.Vector3(), T = new P.THREE.Triangle(), perto = new P.THREE.Vector3();
    for (const roupa of [DONO, CHEFE]) {
      const c = por(roupa, 1); for (let i = 0; i < 30; i++) c.quadro(1 / 60);
      c.esferas();                                       // a pose só se faz quando alguém a pede: sem isto os ossos estariam todos na origem
      const M = c.ossos, ponto = i => V.set(G.position.getX(i), G.position.getY(i), G.position.getZ(i)).applyMatrix4(M[G.aPeca.getX(i)]).clone();
      const pai = new Map(), raiz = k => { while (pai.get(k) !== k) k = pai.get(k); return k; }, tris = [];
      for (let t = 0; t < ix.count; t += 3) {
        const cl0 = cl.getY(ix.getX(t)); if ((cl0 && !(cl0 & roupa)) || cl0 & 8) continue;
        const p = [0, 1, 2].map(k => ponto(ix.getX(t + k))), k = p.map(q => `${G.aPeca.getX(ix.getX(t))}:${Math.round(q.x * 5e3)},${Math.round(q.y * 5e3)},${Math.round(q.z * 5e3)}`);
        for (const q of k) if (!pai.has(q)) pai.set(q, q);
        pai.set(raiz(k[1]), raiz(k[0])); pai.set(raiz(k[2]), raiz(k[0]));
        tris.push({ p, k: k[0], cl: cl0 });
      }
      const pecas = new Map(); for (const t of tris) { const r = raiz(t.k); if (!pecas.has(r)) pecas.set(r, []); pecas.get(r).push(t); }
      const lista = [...pecas.values()];
      for (const a of lista) {
        if (!(a[0].cl & DONO)) continue;
        let d = Infinity; const pts = a.flatMap(t => [...t.p, t.p[0].clone().add(t.p[1]).add(t.p[2]).divideScalar(3)]);
        busca: for (const b of lista) if (b !== a) for (const t of b) { T.set(...t.p); for (const q of pts) { T.closestPointToPoint(q, perto); const e = perto.distanceTo(q); if (e < d) { d = e; if (d < 0.004) break busca; } } }
        const m = pts.reduce((s, q) => s.add(q), new P.THREE.Vector3()).divideScalar(pts.length);
        assert.ok(d < 0.012, `peça de ${a.length} triângulos solta ${(d * 100).toFixed(1)} cm, em (${m.x.toFixed(2)}, ${m.y.toFixed(2)}, ${m.z.toFixed(2)})`);
      }
    }
  });

  /* 60 m numa tela de 1080 linhas: 8,5 cm por pixel. O corpo vira uma mancha de 24 × 9
     pixels; o que resta é a cor e a altura. A régua é a cor do que se desenha, com
     z-buffer, sem luz: ela muda com a hora, e a diferença entre os dois, não. */
  function mancha(c, az) {
    const { tri } = P.desenho(c), G = E.malha.geometry.attributes, D = E.dados, px = 2 * 60 * Math.tan(75 / 2 * Math.PI / 180) / 1080, tela = new Map(), cos = Math.cos(az), sen = Math.sin(az);
    let i = 0;
    for (let t = 0; t < ix.count; t += 3) {
      const v = ix.getX(t); if (!veste(t, D[CLASSE_EM])) continue;
      const Q = tri[i++].map(p => [(p.x * cos - p.z * sen) / px, p.y / px, p.x * sen + p.z * cos]), [A, B, C] = Q, ar = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      if (Math.abs(ar) < 1e-9) continue;
      const k = G.aPeca.getZ(v), cor = [0, 1, 2].map(j => G.aCor.array[v * 3 + j] * (1 + (D[42 * 4 + j] - 1) * k));
      for (let y = Math.ceil(Math.min(A[1], B[1], C[1]) * 4); y <= Math.max(A[1], B[1], C[1]) * 4; y++) for (let x = Math.ceil(Math.min(A[0], B[0], C[0]) * 4); x <= Math.max(A[0], B[0], C[0]) * 4; x++) {
        const X0 = x / 4, Y0 = y / 4, u = ((B[0] - X0) * (C[1] - Y0) - (B[1] - Y0) * (C[0] - X0)) / ar, w = ((C[0] - X0) * (A[1] - Y0) - (C[1] - Y0) * (A[0] - X0)) / ar;
        if (u < 0 || w < 0 || u + w > 1) continue;
        const z = u * A[2] + w * B[2] + (1 - u - w) * C[2], q = x + ',' + y, tem = tela.get(q);
        if (!tem || tem[0] < z) tela.set(q, [z, cor]);
      }
    }
    const lum = [...tela.values()].map(([, c]) => 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2]);
    return { claro: lum.filter(l => l > 0.45).length / lum.length, alto: (Math.max(...[...tela.keys()].map(k => +k.split(',')[1]))) / 4 };
  }
  it('a 60 m ele é o único de roupa clara, e é um palmo mais alto', () => {
    const guardas = [], dono = [];
    for (let a = 0; a < 6; a++) {
      const az = a * Math.PI / 3;
      for (const [roupa, tinta] of [[S | COLETE, 0xa8926a], [S | MOCHILA, 0x5f6f45], [S, 0x9a8a62]]) { const c = por(roupa, 0.8333, tinta); c.quadro(1 / 60); guardas.push(mancha(c, az)); }
      const c = por(DONO, ESCALA, TINTA); c.quadro(1 / 60); dono.push(mancha(c, az));
    }
    const pior = Math.min(...dono.map(m => m.claro)), melhor = Math.max(...guardas.map(m => m.claro));
    assert.ok(pior > 0.17 && pior > melhor * 4, `claro: chefe ${(pior * 100).toFixed(0)} % no pior lado, guarda até ${(melhor * 100).toFixed(1)} %`);
    assert.ok(dono[0].alto - guardas[0].alto > 2, `só ${(dono[0].alto - guardas[0].alto).toFixed(1)} pixels mais alto a 60 m`);
  });
});

/* a mesma coisa pela placa: ele inteiro na tela, e o fuzil dele em ouro */
describe('O dono do morro: a imagem', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29051 }); });
  after(async () => { if (h) await h.close(); });
  it('sai igual ao índice inteiro, e só o fuzil dele é dourado', async () => {
    const r = await h.play(async ({ DONO, ESCALA, TINTA }) => {
      const G = window.QA.G, MP = window.QA.MP, T = MP.THREE, R = MP.renderer, Z = MP.scene, { corposDe } = await import('/js/corpos.js'), K = corposDe(Z);
      const por = (x, classe, tinta, escala) => { const g = new T.Group(); g.scale.setScalar(escala); g.position.set(x, 0, -3); g.rotation.y = Math.PI / 2; Z.add(g); const c = K.corpo('soldado', g, { classe, tinta }); c.pose.mira = 1; for (let i = 0; i < 60; i++) c.quadro(1 / 60); return c; };
      for (const e of G.Enemies.list) e.group.visible = false;
      const raiz = Z.children.find(o => o.name === 'inimigos'), vis = Z.children.map(c => [c, c.visible]);
      const dono = por(-1, DONO, TINTA, ESCALA), guarda = por(1.1, 5, 0x5f6f45, 0.8333), m = Z.getObjectByName('inimigos:soldado'), chefe = Z.getObjectByName('chefe:soldado'), g = m.geometry;
      for (const [c] of vis) if (c !== raiz) c.visible = false;
      const sol = new T.DirectionalLight(0xffffff, 3), ceu = new T.AmbientLight(0xffffff, 1.6); sol.position.set(1, 5, 8); Z.add(sol, ceu);
      const cam = new T.PerspectiveCamera(50, 16 / 9, 0.1, 100); cam.position.set(0, 1.3, 1); cam.lookAt(0, 1.1, -3); cam.updateMatrixWorld();
      const W = 960, H = 540, alvo = new T.WebGLRenderTarget(W, H), fundo = Z.background, nevoa = Z.fog, sombra = R.shadowMap.enabled;
      Z.background = new T.Color(0x4466aa); Z.fog = null; R.shadowMap.enabled = false;
      const foto = () => { R.setRenderTarget(alvo); R.clear(); R.render(Z, cam); const b = new Uint8Array(W * H * 4); R.readRenderTargetPixels(alvo, 0, 0, W, H, b); return { b, calls: R.info.render.calls }; };
      const difere = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
      /* Duas peças que se cruzam podem empatar na profundidade num pixel, e aí vence a última desenhada: a pose sai da
         ordem de criação dos corpos, e um civil a mais no mapa já fez um pixel empatar. Triângulo que falta muda a
         imagem nas DUAS ordens; empate, só numa */
      const a = foto(), up = raiz.update; raiz.update = () => {}; const ordem = chefe.renderOrder;
      chefe.renderOrder = -1; const antes = foto(); chefe.renderOrder = 1; const depois = foto(); chefe.renderOrder = ordem;
      const nasDuas = c => { let n = 0; for (let i = 0; i < c.length; i += 4) { const outra = b => b[i] !== c[i] || b[i + 1] !== c[i + 1] || b[i + 2] !== c[i + 2]; if (outra(antes.b) && outra(depois.b)) n++; } return n; };
      const dr = { ...g.drawRange }; g.setDrawRange(0, Infinity); chefe.visible = false; const cheio = foto(); g.setDrawRange(dr.start, dr.count); const sem = foto(); chefe.visible = true;
      /* a cor de tela no meio de cada triângulo de aço do fuzil (o que outra peça tapa entra na média, e é pouco) */
      const Q = g.attributes.aPeca, U = g.attributes.aSup, P = g.attributes.position, ix = g.index.array, p = new T.Vector3();
      const aco = c => {
        const s = [0, 0, 0]; let n = 0;
        for (let t = 0; t < ix.length; t += 3) {
          if (Q.getX(ix[t]) !== 13 || U.getY(ix[t]) < 0.5) continue;
          p.set(0, 0, 0); for (let k = 0; k < 3; k++) { p.x += P.getX(ix[t + k]) / 3; p.y += P.getY(ix[t + k]) / 3; p.z += P.getZ(ix[t + k]) / 3; }
          p.applyMatrix4(c.ossos[13]).applyMatrix4(c.group.matrixWorld).project(cam);
          const i = (Math.round((p.y + 1) / 2 * H) * W + Math.round((p.x + 1) / 2 * W)) * 4;
          for (let k = 0; k < 3; k++) s[k] += a.b[i + k]; n++;
        }
        return [...s.map(v => Math.round(v / n)), n];
      };
      const out = { muda: nasDuas(cheio.b), empate: difere(antes.b, depois.b), pinta: difere(a.b, sem.b), calls: a.calls, dono: aco(dono), guarda: aco(guarda) };
      raiz.update = up; R.setRenderTarget(null); Z.remove(sol, ceu, dono.group, guarda.group); Z.background = fundo; Z.fog = nevoa; R.shadowMap.enabled = sombra; for (const [c, v] of vis) c.visible = v;
      return out;
    }, { DONO, ESCALA, TINTA });
    assert.ok(r.pinta > 4000, `pré-condição: as peças dele pintam só ${r.pinta} pixels`);
    assert.equal(r.muda, 0, `${r.muda} pixels diferentes do índice inteiro`);
    assert.ok(r.empate <= 3, `${r.empate} pixels dependem da ordem do desenho`);
    assert.equal(r.calls, 2);
    assert.ok(r.dono[3] > 100 && r.dono[3] === r.guarda[3], `pré-condição: o fuzil é o mesmo ${JSON.stringify(r)}`);
    assert.ok(r.dono[0] > r.dono[2] * 1.6 && r.dono[0] > 60, `aço do chefe ${r.dono}`);
    assert.ok(r.guarda[0] < r.guarda[2] * 1.25, `aço do guarda ${r.guarda}`);
  });
});
