/* ================================================================
   O CORPO DO CIVIL (js/corpoforma.js `civil`, js/corpos.js `POSES.civil`).
   O dono: "personagens civis inofensivos espalhados pela cidade". Gente comum
   de 1,62 a 1,77 m que anda, senta, conversa, se assusta e cai. Tudo medido no
   que vai para a placa (test/helpers/inimigo-node.js): os triângulos com a
   matriz de osso de cada um, a mesma conta do shader.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { criarPalco, folga } = require('./helpers/inimigo-node');

const ESCALA = 0.87, PES = [9, 12];

describe('Corpo do civil', () => {
  let P, K;
  before(async () => { P = await criarPalco(); ({ CIVIL: K } = await import('../js/corpoforma.js')); });
  const andar = (c, vx, vz, n = 90) => { for (let i = 0; i < n; i++) { c.group.position.x += vx / 60; c.group.position.z += vz / 60; c.quadro(1 / 60); } };
  const ROUPAS = () => ({ 'de calça': K.CALCA | K.CURTO, 'de bermuda': K.BERMUDA | K.BONE, 'de saia': K.SAIA | K.LONGO, 'de obra': K.CALCA | K.OBRA, 'de bengala': K.CALCA | K.BENGALA | K.CURTO });

  it('gente do tamanho de gente: 1,62 a 1,77 m nas escalas que js/civis.js sorteia, em pé e andando', () => {
    for (const e of [0.85, 0.93]) {
      const c = P.por('civil', { escala: e, classe: K.CALCA | K.CURTO }); andar(c, 0, 0, 30);
      const topo = () => Math.max(...P.desenho(c).v.map(v => v.y)), parado = topo();
      assert.ok(parado > 1.6 && parado < 1.79, `escala ${e}: ${parado.toFixed(2)} m`);
      andar(c, 0, 1.3, 60); let menor = 9; for (let i = 0; i < 40; i++) { andar(c, 0, 1.3, 1); menor = Math.min(menor, topo()); }
      assert.ok(menor > parado * 0.94, `andando a cabeça desce a ${menor.toFixed(2)} m`);
    }
  });

  for (const [vel, modo] of [[1.3, 'andando'], [4.2, 'correndo']]) it(`${modo} (${vel} m/s): o pé pousado não patina e não fura o chão`, () => {
    const c = P.por('civil', { escala: ESCALA, classe: K.CALCA }); andar(c, 0, vel);
    let anda = 0, escorrega = 0, fundo = 0, pousado = 0; const antes = {};
    for (let q = 0; q < 120; q++) {
      andar(c, 0, vel, 1); anda += vel / 60;
      const { v } = P.desenho(c, { ossos: o => PES.includes(o) });
      for (const o of PES) {
        const pe = v.filter(p => p.osso === o), y = Math.min(...pe.map(p => p.y)); fundo = Math.min(fundo, y);
        const sola = pe.reduce((s, p) => { s.x += p.x / pe.length; s.z += p.z / pe.length; return s; }, { x: 0, z: 0, y });
        if (antes[o] && y < 0.012 && antes[o].y < 0.012) { escorrega += Math.hypot(sola.x - antes[o].x, sola.z - antes[o].z); pousado++; }
        antes[o] = sola;
      }
    }
    assert.ok(pousado > 30, `pré-condição: pé pousado em ${pousado} quadros`);
    assert.ok(escorrega / anda < 0.14, `o pé pousado andou ${(escorrega / anda * 100).toFixed(0)} % do que o corpo andou`);
    assert.ok(fundo > -0.025, `pé ${(-fundo * 100).toFixed(1)} cm dentro do chão`);
  });

  /* esfera × desenho, dos dois lados, parado, andando e com as mãos na cabeça */
  for (const roupa of ['de calça', 'de saia', 'de obra']) it(`${roupa}: o tiro no corpo acerta, e fora do corpo não`, () => {
    const c = P.por('civil', { escala: ESCALA, classe: ROUPAS()[roupa] });
    let fura = 0, sobra = 0, n = 0;
    for (const modo of ['parado', 'andando', 'susto']) {
      c.pose.mira = modo === 'susto' ? 1 : 0; andar(c, 0, modo === 'andando' ? 1.3 : 0, 100);
      const esf = c.esferas().map(e => ({ c: e.c.clone(), r: e.r })), { tri } = P.desenho(c);
      for (let a = 0; a < 8; a++) { const f = folga(tri, esf, a * Math.PI / 4); fura += f.fura; sobra = Math.max(sobra, f.sobra); n++; }
    }
    assert.ok(fura / n < 0.17, `${(fura / n * 100).toFixed(0)} % do desenho não acerta`);
    assert.ok(sobra <= 0.16, `acerta ${(sobra * 100).toFixed(0)} cm fora do desenho`);
    assert.equal(c.esferas()[0].part, 'head');
  });

  /* o que o tiro consulta quando a reta passa rente (js/corpo.js `esferas` → `miudas`): as bolas
     são do desenho, roupa por roupa. A roupa do civil usa bits acima de 127, e o molde que os
     guardava numa chave de 7 bits lia o osso errado: a primeira bala rente derrubava o quadro */
  for (const roupa of ['de calça', 'de bermuda', 'de saia', 'de obra', 'de bengala']) it(`${roupa}: a bala rente consulta bolas que estão no desenho e o cobrem`, async () => {
    const { criarCorpo } = await import('../js/corpo.js');
    const c = P.por('civil', { escala: ESCALA, classe: ROUPAS()[roupa] }); andar(c, 0, 1.3, 60);
    const alvo = { corpo: c, group: c.group, hitSpheres: () => c.esferas() };
    const bolas = criarCorpo(P.THREE).esferas(alvo).map(e => ({ c: e.c.clone(), r: e.r })), { v } = P.desenho(c);
    assert.ok(bolas.length > 20, `só ${bolas.length} bolas`);
    let soltas = 0, fora = 0;
    for (const b of bolas) if (!v.some(q => Math.hypot(q.x - b.c.x, q.y - b.c.y, q.z - b.c.z) < b.r + 0.03)) soltas++;
    for (const q of v) if (!bolas.some(b => Math.hypot(q.x - b.c.x, q.y - b.c.y, q.z - b.c.z) < b.r + 0.01)) fora++;
    assert.equal(soltas, 0, `${soltas} de ${bolas.length} bolas longe do desenho`);
    /* o soldado, na mesma conta, deixa 3,2 % sem bola (quina de bota e de mão); o civil, 3,8 a 8,2 % */
    assert.ok(fora / v.length < 0.1, `${(fora / v.length * 100).toFixed(1)} % do desenho sem bola`);
  });

  /* o banco da praça (js/paredes.js): topo a 0,545 m; quem senta para a 0,42 m da beira, de costas para ele */
  it('sentado: o quadril assenta no banco, os pés no chão e a cabeça desce', () => {
    const c = P.por('civil', { escala: ESCALA, classe: K.CALCA | K.CURTO }); andar(c, 0, 0, 30);
    const alto = Math.max(...P.desenho(c).v.map(v => v.y));
    c.pose.senta = 1; c.pose.assento = 0.545 / ESCALA + 0.1; c.pose.recua = 0.42 / ESCALA; andar(c, 0, 0, 30);
    const { v } = P.desenho(c), quadril = v.filter(p => p.osso === 0), pes = v.filter(p => PES.includes(p.osso));
    const fundo = Math.min(...quadril.map(p => p.y)), meio = quadril.reduce((s, p) => s + p.z, 0) / quadril.length;
    assert.ok(Math.abs(fundo - 0.545) < 0.04, `o quadril para a ${fundo.toFixed(3)} m, e o banco está a 0,545`);
    assert.ok(meio < -0.25 && meio > -0.6, `o quadril não foi para cima do banco: z ${meio.toFixed(2)}`);
    assert.ok(Math.abs(Math.min(...pes.map(p => p.y))) < 0.02, `pé a ${Math.min(...pes.map(p => p.y)).toFixed(3)} m do chão`);
    const topo = Math.max(...v.map(p => p.y));
    assert.ok(topo < alto - 0.15 && topo > 1.2, `cabeça sentada a ${topo.toFixed(2)} m (em pé, ${alto.toFixed(2)})`);
  });

  it('escondido de cócoras: metade da altura, pé no chão', () => {
    const c = P.por('civil', { escala: ESCALA, classe: K.CALCA }); c.pose.agacha = 1; c.pose.mira = 1; andar(c, 0, 0, 40);
    const { v } = P.desenho(c), topo = Math.max(...v.map(p => p.y)), pe = Math.min(...v.filter(p => PES.includes(p.osso)).map(p => p.y));
    assert.ok(topo < 1.1, `de cócoras a cabeça fica a ${topo.toFixed(2)} m`);
    assert.ok(Math.abs(pe) < 0.02, `pé a ${pe.toFixed(3)} m`);
  });

  it('a bengala vai da mão ao chão, andando', () => {
    const c = P.por('civil', { escala: ESCALA, classe: K.CALCA | K.BENGALA }); c.pose.idade = 1;
    let baixo = 9, alto = -9;
    for (let i = 0; i < 60; i++) { andar(c, 0, 0.9, 1); const b = P.desenho(c).v.filter(p => p.osso === 13); baixo = Math.min(baixo, ...b.map(p => p.y)); alto = Math.max(alto, ...b.map(p => p.y)); }
    assert.ok(Math.abs(baixo) < 0.02, `a ponta fica a ${baixo.toFixed(3)} m do chão`);
    assert.ok(alto > 0.6 && alto < 1, `o cabo, na mão, a ${alto.toFixed(2)} m`);
  });

  /* a roupa é o bit: com ele a peça aparece, sem ele some (classe 2, 8, 32 e 64 leriam o executivo, o clarão e o chefe) */
  it('cada roupa aparece com o bit dela, e nenhum bit do civil é do soldado', async () => {
    const { CLASSE } = await import('../js/corpoforma.js'), reservado = CLASSE.EXECUTIVO | CLASSE.FOGO | CLASSE.CHEFE | CLASSE.BLINDAGEM;
    for (const [nome, b] of Object.entries(K)) assert.equal(b & reservado, 0, `${nome} usa um bit reservado`);
    const tri = classe => { const c = P.por('civil', { escala: ESCALA, classe }); c.quadro(1 / 60); return P.desenho(c).tri.length; };
    const base = tri(K.CALCA);
    for (const [nome, b] of Object.entries(K)) if (b !== K.CALCA) assert.ok(tri(K.CALCA | b) !== base, `${nome} não mudou o desenho`);
  });

  for (const [dir, nome] of [[[0, 1], 'de frente'], [[0, -1], 'de costas']]) it(`cai ${nome}, fica no chão e não o atravessa`, () => {
    const c = P.por('civil', { escala: ESCALA, classe: K.CALCA }); andar(c, 0, 1);
    c.morrer(...dir);
    let fundo = 0; for (let i = 0; i < 100; i++) { c.quadro(1 / 60); if (i % 5 === 0) for (const v of P.desenho(c).v) fundo = Math.min(fundo, v.y); }
    const topo = Math.max(...P.desenho(c, { ossos: o => o === 2 }).v.map(v => v.y));
    assert.ok(topo < 0.75 * ESCALA, `ainda de pé: cabeça a ${topo.toFixed(2)} m`);
    assert.ok(fundo > -0.14, `corpo ${(-fundo * 100).toFixed(0)} cm dentro do chão`);
  });

  it('vinte civis são um comando de desenho, e nada disso gasta o Math.random semeado', async () => {
    const { THREE } = P, { corposDe } = await import('../js/corpos.js');
    const r = Math.random; let n = 0; Math.random = () => { n++; return r(); };
    try {
      const cena = new THREE.Scene(), antes = n, C = corposDe(cena, null);
      for (let i = 0; i < 20; i++) { const g = new THREE.Group(); g.position.set(i - 10, 0, 0); cena.add(g); C.corpo('civil', g, { classe: K.CALCA, pele: i / 19, cabelo: (i * 7 % 20) / 19 }); }
      const daCena = n - antes - 20 * 4;
      for (let i = 0; i < 5; i++) C.raiz.update(P.cam);
      const visiveis = C.raiz.children.filter(m => m.visible);
      assert.equal(visiveis.length, 1); assert.equal(visiveis[0].geometry.instanceCount, 20);
      assert.equal(daCena, 0, `${daCena} sorteios gastos`);
      /* a pele e o cabelo vão na linha de cada um (coluna 43, z e w), que o shader lê */
      const D = C.especies.civil.dados, z = [];
      for (let l = 0; l < 20; l++) z.push(D[(l * 44 + 43) * 4 + 2]);
      assert.ok(Math.max(...z) - Math.min(...z) > 0.9, `tons de pele de ${Math.min(...z)} a ${Math.max(...z)}`);
    } finally { Math.random = r; }
  });
});
