/* ================================================================
   MORRO DO VAGALUME: O LUGAR DELE NO MAPA.

   O morro muda o relevo ao lado da pista e ocupa um lugar onde antes podia
   nascer de tudo. Aqui se cobra que ele não encoste na pista, que não mexa em
   mais nada do mundo, que nada nasça dentro dele e que o servidor pise no mesmo
   chão que o jogador.

   Âncoras próprias: o eixo da pista é a polilinha do circuito (não o `em`, que é
   quem o produto consulta); o relevo de antes é a grade de `pista.altura`
   interpolada aqui; o chão do servidor é o texto do server.js, rodado.

   Mutantes, com o número que este arquivo deu:
   1. recuo 3 m menor (js/favela.js): peça a 9,50 m do eixo;
   2. PISTA [12.6, 18] → [6, 12]: o asfalto muda 2,53 m de altura;
   3. sem a recusa em `clearOf` (js/paredes.js): 21 coisas dentro;
   4. sem a exclusão em js/obstaculos.js: 1 031 dentro;
   5. árvore decidida pelo relevo novo: 61 em lugar novo;
   6. `antesDaFavela` só até a cerca: erra 20,84 m;
   7. baú com a cota de baixo: a 0,65 m do chão;
   8. sem os pisos em `plataformas` (server.js): 5,69 m entre cliente e servidor;
   9. o morro começando em x = 450 em todo z (`PE_DO_MORRO`): 5,2 m de barranco à mostra;
  10. sem as casas da rua: frente aberta em z -37,7; arrimo na cota fixa, sem seguir a rua
      da semente: frente aberta em z 59,3 na 1174428396;
  11. sem os degraus das bocas (`BOCAS` vazia): 2,01 m de terra dentro do beco N5; com a rampa
      do pé no chão do beco: o pé a 1,01 m do degrau;
  12. a mata subindo já atrás da parede da mansão: 0,65 m de terra dentro da garagem;
  13. a viela da S2 na célula da escadaria (z 28,7): 0,54 m de terra por cima dos degraus;
  14. a torre 10 m mais baixa: só 31 % do asfalto a vê (sem torre, a mansão aparece em 8 a 26 %);
  15. porta na cota do andar, e não no chão em frente: a 0,72 m do beco na S3.6; o térreo da casa da rua pela ponta
      mais alta da calçada: a porta da R12 a 4,24 m dela; janela sem olhar a porta: cruza a da N1.3;
  16. a peça só de bala no chão do servidor (sem `soBala`, js/favela.js): rente à telha o piloto conta como a pé
      nos 1 924 lugares medidos.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const Bots = require('../scripts/bots.js');
const { mundoReal, importar } = require('./helpers/pve-mundo.js');
const { soloDoServidor } = require('./helpers/solo-do-servidor.js');

const semente = k => (Math.imul(k + 11, 0x9E3779B1) ^ 0x5bd1e995) >>> 0;
/* com torre, cabana ou ruína dentro do morro antes de ele existir (varredura de 3000) */
const COM_SITIO = [2009336932, 1732074734, 2577816642, 3608476908];
const Z0 = -38.1, Z1 = 88.4;
/* doze, com as duas em que a pista mais sobe (4,3 m no norte e 5,8 no sul) e mais desce entre a entrada e as pontas */
const BEIRA = [424242, 1174428396, 3591341525, 3293651375, ...Array.from({ length: 8 }, (_, k) => semente(k + 1))];

let Fav, Par, Ob, CFG;
before(async () => { [Fav, Par, Ob, { CFG }] = await Promise.all(['favela.js', 'paredes.js', 'obstaculos.js', 'config.js'].map(importar)); });

/* o eixo da pista perto do morro, de meio em meio metro */
function eixo(t) {
  const P = t.heightAt.pista.circuito.pontos, l = [];
  P.forEach((p, i) => { const q = P[(i + 1) % P.length], n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.5); if (p.x > 400 && p.z > -140 && p.z < 190) for (let k = 0; k < n; k++) l.push([p.x + (q.x - p.x) * k / n, p.z + (q.z - p.z) * k / n]); });
  return l;
}
/* do lado do morro e a mais de `m` metros do eixo */
const noMorro = (E, x, z, m = 11.5) => z > Z0 && z < Z1 && x > 440 && E.every(q => Math.hypot(q[0] - x, q[1] - z) > m) && E.some(q => Math.abs(q[1] - z) < 0.5 && x > q[0]);
/* a grade do relevo de antes, montada aqui */
function relevoDeAntes(t) {
  const cel = CFG.WORLD_SIZE / CFG.TERRAIN_SEGS, M = CFG.WORLD_SIZE / 2, no = new Map();
  const h = (i, j) => { const k = i * 4096 + j; if (!no.has(k)) no.set(k, Math.fround(t.heightAt.pista.altura(-M + i * cel, -M + j * cel))); return no.get(k); };
  return (x, z) => {
    const i = Math.floor((x + M) / cel), j = Math.floor((z + M) / cel), u = (x + M) / cel - i, v = (z + M) / cel - j, a = h(i, j), b = h(i, j + 1), c = h(i + 1, j + 1), d = h(i + 1, j);
    return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
  };
}

describe('Morro do Vagalume: o sítio', () => {
  it('nada construído a menos de 11,5 m do eixo, e o asfalto na altura de sempre, em 120 sementes', async () => {
    let perto = Infinity, onde = '', muda = 0;
    for (let k = 0; k < 120; k++) {
      const s = k ? semente(k) : 424242, t = await Bots.createBotTerrain(s), m = Fav.montadaDe(t.heightAt), E = eixo(t), antes = relevoDeAntes(t);
      for (const p of m.pecas) for (const q of E) {
        const d = Math.hypot(q[0] - Math.max(p.x0, Math.min(p.x1, q[0])), q[1] - Math.max(p.z0, Math.min(p.z1, q[1])));
        if (d < perto) { perto = d; onde = `semente ${s}: ${p.parte} ${p.casa || ''} em (${p.x0.toFixed(1)}, ${p.z0.toFixed(1)})`; }
      }
      for (let i = 1; i < E.length; i += 3) {
        const [x, z] = E[i], dx = E[i][0] - E[i - 1][0], dz = E[i][1] - E[i - 1][1], L = Math.hypot(dx, dz) || 1;
        for (const l of [-5.5, -3, 0, 3, 5.5]) muda = Math.max(muda, Math.abs(t.heightAt(x - dz / L * l, z + dx / L * l) - antes(x - dz / L * l, z + dx / L * l)));
      }
    }
    assert.ok(perto >= 11.5, `${perto.toFixed(2)} m do eixo — ${onde}`);
    assert.ok(muda < 1e-6, `o asfalto mudou ${(muda * 100).toFixed(1)} cm de altura`);
  });

  it('fora do morro o relevo é o de antes, e `antesDaFavela` o devolve também dentro', async () => {
    for (const s of [424242, 1, 777]) {
      const t = await Bots.createBotTerrain(s), antes = relevoDeAntes(t); let fora = 0, dentro = 0, subiu = 0;
      for (let x = -547; x < 548; x += 3.7) for (let z = -547; z < 548; z += 3.7) {
        const a = antes(x, z), longe = x < 440 || z < Z0 - 32 || z > Z1 + 32;
        if (longe) fora = Math.max(fora, Math.abs(t.heightAt(x, z) - a)); else subiu = Math.max(subiu, t.heightAt(x, z) - a);
        dentro = Math.max(dentro, Math.abs(t.heightAt.antesDaFavela(x, z) - a));
      }
      assert.ok(fora < 1e-6 && dentro < 1e-6, `semente ${s}: mexeu ${fora.toFixed(3)} m fora do morro; antesDaFavela erra ${dentro.toFixed(3)} m`);
      assert.ok(subiu > 10, `semente ${s}: o morro só subiu ${subiu.toFixed(1)} m`);
    }
  });

  it('a beira da estrada não tem barranco: onde o morro sobe, quem segura é casa ou muro de arrimo', async () => {
    const segura = p => p.parte === 'arrimo' || p.parte === 'casa' || p.parte === 'fundacao';
    for (const s of BEIRA) {
      const t = await Bots.createBotTerrain(s), m = Fav.montadaDe(t.heightAt), E = eixo(t), antes = relevoDeAntes(t), solidas = m.pecas.filter(p => !p.movel && p.x0 < 492 && p.parte !== 'contraforte'); let pior = 0, onde = '';
      for (let z = Z0 + 0.4; z < Z1 - 0.3; z += 0.5) {
        const aqui = E.filter(q => Math.abs(q[1] - z) < 0.5), borda = aqui.reduce((a, q) => a + q[0], 0) / aqui.length + 5.4, rua = t.heightAt(borda, z), noLargo = z > -0.5 && z < 42.4;
        const entrada = z > -3 && z < 45 ? t.heightAt.favela.y0 : -Infinity, posto = x => t.heightAt(x, z) - Math.max(rua, antes(x, z), entrada);      // quanta terra o morro pôs ali; o largo é plano, na cota da entrada, e desce para a pista com 3 m de sobra dos lados
        /* do asfalto até 4 m para dentro da linha das casas (no largo, até o pé da escada), ou até a primeira parede; fora do largo tem de haver uma */
        let fechada = noLargo;
        for (let x = borda; x < (noLargo ? 470 : Fav.frenteEm(z) + 4) && !m.escadarias.some(q => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1); x += 0.25) {
          const h = t.heightAt(x, z), muro = solidas.find(p => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 && p.y0 < h + 0.3 && p.y1 > h + 1.2);
          if (!muro) { if (posto(x) > pior) { pior = posto(x); onde = `(${x.toFixed(1)}, ${z.toFixed(1)})`; } continue; }
          fechada = true; let atras = -Infinity; for (let u = 0; u <= 1.5; u += 0.25) atras = Math.max(atras, posto(x + u));
          if (atras > 1.2) assert.ok(segura(muro) && muro.y1 >= t.heightAt(Math.min(muro.x1, x + 1.5), z), `semente ${s}: ${muro.parte} não segura o morro em (${x.toFixed(1)}, ${z.toFixed(1)})`);
          break;
        }
        assert.ok(fechada, `semente ${s}: a frente está aberta em z ${z.toFixed(1)}`);
      }
      assert.ok(pior <= 1.2, `semente ${s}: ${pior.toFixed(1)} m de barranco à mostra em ${onde}`);
      assert.ok(m.arrimos.length >= 8 && m.arrimos.every(a => a.y1 - a.y0 > 1.2 && m.pecas.some(p => p.parte === 'contraforte' && p.x0 < a.x - 0.2 && p.x1 >= a.x - 0.02 && p.z0 >= a.z0 - 0.02 && p.z1 <= a.z1 + 0.02)), `semente ${s}: arrimo sem contraforte ou enterrado`);
    }
  });

  it('em beco, viela, escada, largo, adro e casa a terra fica debaixo do piso: de 0,5 em 0,5 m, na largura toda', async () => {
    for (const s of BEIRA) {
      const t = await Bots.createBotTerrain(s), m = Fav.montadaDe(t.heightAt), y0 = t.heightAt.favela.y0; let n = 0, pior = 0, erro = '';
      const acusa = (v, txt) => { if (v > pior) { pior = v; erro = `semente ${s}, ${txt}`; } };
      const cobertura = m.pecas.filter(p => (p.parte === 'degrau' || p.parte === 'aterro') && !p.movel), pecaEm = (x, z) => cobertura.reduce((y, p) => (!p.casa && x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 ? Math.max(y, p.y1) : y), -Infinity);
      /* `folga`: quanto a terra pode passar do piso; `vazio`: quanto o piso pode ficar acima dela sem peça embaixo */
      const passa = (nome, q, piso, folga = 0.05, vazio = 0.1) => {
        const nx = Math.ceil((q.x1 - q.x0) / 0.5), nz = Math.ceil((q.z1 - q.z0) / 0.5), e = 0.01;
        for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
          const x = q.x0 + e + (q.x1 - q.x0 - 2 * e) * i / nx, z = q.z0 + e + (q.z1 - q.z0 - 2 * e) * j / nz, h = t.heightAt(x, z), p = pecaEm(x, z), y = Math.max(piso(x, z), p); n++;
          if (h - y > folga) acusa(h - y, `${nome}: a terra passa ${(h - y).toFixed(2)} m do piso em (${x.toFixed(1)}, ${z.toFixed(1)})`);
          if (p === -Infinity && y - h > vazio) acusa(y - h, `${nome}: o piso está ${(y - h).toFixed(2)} m no ar em (${x.toFixed(1)}, ${z.toFixed(1)})`);
        }
      };
      const reta = (q, eixo) => (x, z) => q.y0 + (q.y1 - q.y0) * (eixo === 'x' ? (x - q.x0) / (q.x1 - q.x0) : (z - q.z0) / (q.z1 - q.z0));
      for (const v of m.vias) passa(`beco ${v.id}`, v, () => v.y);
      for (const q of m.escadarias) { const naRua = q.uso === 'viela' && q.x0 < 466; passa(`escada ${q.uso} de z ${q.z0}`, q, reta(q, 'x'), naRua ? 0.3 : 0.05, naRua ? 0.7 : 0.1); }      // as duas vielas da rua acompanham a calçada, que tem caimento
      for (const q of m.ladeiras) passa(`ladeira do ${q.id}`, q, reta(q, 'z'));
      for (const q of cobertura) passa(`${q.parte} ${q.casa || ''}`, q, () => q.y1, 0.02, Infinity);
      for (const c of m.casas) if (c.entravel) passa(`casa ${c.id}`, c, () => c.y0, 0, Infinity);
      passa('adro', { x0: 485.7, x1: 489, z0: 20, z1: 35.6 }, () => y0 + 10.5); passa('campinho', m.marcos.campinho, () => m.marcos.campinho.y);
      /* o largo: do ponto em que o morro começa a mexer no relevo ao pé da escadaria, 10 m sem lombada (0,23 m na pior de 44 sementes) */
      for (let z = 5; z <= 40; z += 0.5) { const teto = Math.max(t.heightAt(450, z), t.heightAt(460, z)); passa('largo', { x0: 450, x1: 460, z0: z, z1: z + 0.03 }, () => teto, 0.25, Infinity); }
      /* nas bocas o pé fica no degrau: a rampa em que ele sobe passa no meio deles */
      for (const b of m.bocas) for (let z = b.z0 + 0.1; z < b.z1; z += 0.25) for (let x = b.x0 + 0.4; x < b.x1 - 0.3; x += 0.4) {
        const degrau = pecaEm(x, z); let pe = t.heightAt(x, z);
        for (const q of m.pisos) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) { const h = q.ramp ? reta(q, q.axis)(x, z) : q.y; if (h < degrau + 0.5) pe = Math.max(pe, h); }
        if (Math.abs(degrau - pe) > 0.36) acusa(Math.abs(degrau - pe), `boca do ${b.id}: o pé a ${(degrau - pe).toFixed(2)} m do degrau em (${x.toFixed(1)}, ${z.toFixed(1)})`);
      }
      assert.equal(erro, ''); assert.ok(n > 6000, `só ${n} amostras`);
    }
  });

  it('da estrada se sabe onde é o morro: a torre da mansão aparece em mais da metade do asfalto a até 190 m', async () => {
    for (const s of BEIRA) {
      const { t, paredes } = await mundoReal(s), m = Fav.montadaDe(t.heightAt), C = m.marcos.torre.copa, q = Par.criarConsultaParedes(paredes);
      const pontos = t.heightAt.pista.circuito.pontos.filter(p => Math.hypot(p.x - 497, p.z - 25) <= 190).map(p => ({ x: p.x, y: t.heightAt(p.x, p.z) + 1.5, z: p.z }));      // o olho de quem dirige
      const ve = (o, x, y, z) => { const d = Math.hypot(x - o.x, y - o.y, z - o.z), v = { x: (x - o.x) / d, y: (y - o.y) / d, z: (z - o.z) / d }; return q.raio(o, v, d) >= d - 0.05 && t.retaNoRelevo(o, v, d) >= d - 0.05; };
      const partes = [0.1, 0.5, 0.9], copa = o => partes.some(a => partes.some(b => { const y = C.y0 + (C.y1 - C.y0) * a; return ve(o, C.x0 - 0.02, y, C.z0 + (C.z1 - C.z0) * b) || ve(o, C.x0 + (C.x1 - C.x0) * b, y, o.z < C.z0 ? C.z0 - 0.02 : C.z1 + 0.02); }));
      const n = pontos.filter(copa).length / pontos.length;
      assert.ok(pontos.length > 100 && n > 0.5, `semente ${s}: a torre só aparece em ${(100 * n).toFixed(0)} % de ${pontos.length} pontos da estrada`);
      const base = m.pecas.find(p => p.parte === 'torre'); assert.ok(base.x1 - base.x0 > 3 && base.y0 < t.heightAt(m.marcos.torre.x, m.marcos.torre.z), `semente ${s}: a torre não está apoiada`);
    }
  });

  it('nada nasce dentro do morro em 304 sementes', async () => {
    const achou = [];
    for (let k = 0; k < 304; k++) {
      const s = k < 4 ? COM_SITIO[k] : semente(k), t = await Bots.createBotTerrain(s), E = eixo(t);
      const { plano } = Par.construirMundoSolido({ worldSeed: s, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
      const o = Ob.construirObstaculos({ worldSeed: s, heightAt: t.heightAt, slopeAt: t.slopeAt, biomeAt: t.biomeAt, noise: (x, z) => t.simplex.noise(x, z), WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY, VOLCANO: t.VOLCANO,
        sitios: plano.sites, WORLD_SIZE: CFG.WORLD_SIZE, TREE_COUNT: CFG.TREE_COUNT, ROCK_COUNT: CFG.ROCK_COUNT });
      const coisas = [...plano.sites.map(q => [q.type, q.x, q.z]), ...plano.bases.flatMap(b => b.guardas.map(g => ['guarda de base', g.x, g.z])), ...o.arvores.map(q => ['árvore', q.x, q.z]),
        ...o.pedras.map(q => ['pedra', q.x, q.z]), ...o.cactos.map(q => ['cacto', q.x, q.z]), ...Object.values(o.atracoes).filter(Boolean).map(q => ['atração', q.x, q.z])];
      for (const [nome, x, z] of coisas) if (noMorro(E, x, z)) achou.push(`${s}: ${nome} (${x.toFixed(0)}, ${z.toFixed(0)})`);
    }
    assert.deepEqual(achou.slice(0, 8), [], `${achou.length} coisas dentro do morro`);
  });

  it('o sorteio do mundo não anda: o morro só tira o que cairia nele', async () => {
    for (const s of [424242, 1, 2, 777, 20240611]) {
      const t = await Bots.createBotTerrain(s), semMorro = relevoDeAntes(t); semMorro.pista = t.heightAt.pista;
      const incl = (x, z, h = semMorro) => Math.hypot(h(x + 0.6, z) - h(x - 0.6, z), h(x, z + 0.6) - h(x, z - 0.6)) / 1.2;
      const gerar = (heightAt, slopeAt) => {
        const { plano } = Par.construirMundoSolido({ worldSeed: s, heightAt, slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
        const o = Ob.construirObstaculos({ worldSeed: s, heightAt, slopeAt, biomeAt: t.biomeAt, noise: (x, z) => t.simplex.noise(x, z), WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY, VOLCANO: t.VOLCANO,
          sitios: plano.sites, WORLD_SIZE: CFG.WORLD_SIZE, TREE_COUNT: CFG.TREE_COUNT, ROCK_COUNT: CFG.ROCK_COUNT });
        const nome = q => `${q.x.toFixed(3)},${q.z.toFixed(3)},${(q.s || q.r || 0).toFixed(3)}`;
        return { sitios: plano.sites.map(nome), arvores: o.arvores.map(nome), pedras: o.pedras.map(nome), cactos: o.cactos.map(nome), atracoes: Object.values(o.atracoes).filter(Boolean).map(nome) };
      };
      const com = gerar(t.heightAt, t.slopeAt), sem = gerar(semMorro, incl);
      for (const tipo of Object.keys(sem)) {
        const A = new Set(com[tipo]), B = new Set(sem[tipo]), novos = com[tipo].filter(q => !B.has(q)), sumiu = sem[tipo].filter(q => !A.has(q));
        assert.deepEqual(novos, [], `semente ${s}: ${novos.length} de ${tipo} em lugar novo`);
        const longe = sumiu.filter(q => { const [x, z] = q.split(',').map(Number); return !(x > 440 && z > Z0 - 30 && z < Z1 + 30); });
        assert.deepEqual(longe, [], `semente ${s}: ${longe.length} de ${tipo} sumiram longe do morro`);
      }
    }
  });

  it('o orçamento, os postos e os baús: cada um no chão do seu andar e fora de parede', async () => {
    for (const s of [424242, 3, 99999]) {
      const { t } = await mundoReal(s), m = Fav.montadaDe(t.heightAt), chao = (p, folga = 0.05) => { let y = t.heightAt(p.x, p.z); for (const q of m.pisos) if (p.x >= q.x0 && p.x <= q.x1 && p.z >= q.z0 && p.z <= q.z1) { const k = q.ramp ? q.y0 + (q.y1 - q.y0) * (q.axis === 'x' ? (p.x - q.x0) / (q.x1 - q.x0) : (p.z - q.z0) / (q.z1 - q.z0)) : q.y; if (k <= p.y + folga && k > y) y = k; } return y; };
      /* o piso de cima do móvel (`topo`, js/favelamoveis.js) conta à parte, como a caixa dele: são 22 a 28 quadrados, e
         pela grade de 8 m do `groundAt` não custam (medido com 113 deles: 124 ns por consulta, contra 130 sem nenhum). A rampa de
         cada escadaria larga (`escadaria`) também: uma por escadaria, nem mais nem menos */
      const proprias = m.pecas.filter(p => !p.movel), pisos = m.pisos.filter(p => !p.movel && !p.escadaria), topos = m.pisos.filter(p => p.movel).length, rampas = m.pisos.length - pisos.length - topos;
      assert.ok(proprias.length <= 1100 && pisos.length <= 200 && topos > 15 && topos <= 40 && rampas === m.escadarias.length, `${proprias.length} peças, ${pisos.length} pisos, ${topos} de móvel e ${rampas} de escadaria`);
      const tipos = m.guardas.reduce((g, q) => { g[q.tipo] = (g[q.tipo] || 0) + 1; return g; }, {});
      assert.ok(m.guardas.length >= 32 && tipos.laje >= 12 && tipos.ronda >= 16 && tipos.vigia + tipos.portao >= 4, JSON.stringify(tipos));
      for (const [i, a] of m.guardas.entries()) for (const b of m.guardas.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > 3, `dois guardas a menos de 3 m: ${JSON.stringify([a, b])}`);
      assert.ok(m.moradores.length >= 10 && m.chefe.recuos.length >= 2 && m.baus.length === 3 && new Set(m.baus.map(b => b.chave)).size === 3);
      for (const p of [...m.guardas, ...m.moradores, m.chefe, ...m.chefe.recuos]) { const n = m.caminhos.nos[p.no]; assert.ok(n && Math.hypot(n.x - p.x, n.y - p.y, n.z - p.z) < 0.01, 'posto fora do nó dele'); }
      const S = m.chefe.sala; assert.ok(m.chefe.x > S.x0 && m.chefe.x < S.x1 && m.chefe.z > S.z0 && m.chefe.z < S.z1 && Math.abs(m.chefe.y - S.y) < 0.05);
      for (const [nome, l, r] of [['posto', [...m.guardas, ...m.moradores, m.chefe, ...m.chefe.recuos], 0.4], ['baú', m.baus, 0.45]]) for (const p of l) {
        assert.ok(Math.abs(chao(p) - p.y) < 0.1, `semente ${s}: ${nome} a ${(p.y - chao(p)).toFixed(2)} m do chão`);
        const w = m.pecas.find(b => !b.noCollide && p.y + 0.9 > b.y0 && p.y + 0.15 < b.y1 && Math.hypot(p.x - Math.max(b.x0, Math.min(b.x1, p.x)), p.z - Math.max(b.z0, Math.min(b.z1, p.z))) < r);
        assert.equal(w, undefined, `semente ${s}: ${nome} dentro de ${w && w.parte}`);
      }
      /* a sala do chefe é o piso habitado mais alto do morro, no meio da frente dele */
      assert.ok(m.casas.every(c => c.uso === 'mansao' || c.andares.every(q => q.y0 < S.y)), 'há casa com andar acima da sala do chefe');
      assert.ok(Math.abs((S.z0 + S.z1) / 2 - (Z0 + Z1) / 2) < 12, 'a mansão saiu do meio');
    }
  });

  it('porta de casa é no chão em frente dela, na rua e nos becos, e nenhuma janela atravessa porta', async () => {
    let portas = 0;
    for (const s of BEIRA) {
      const { t } = await mundoReal(s), m = Fav.montadaDe(t.heightAt);
      const alto = (x, z, y) => { let g = t.heightAt(x, z); for (const q of m.pisos) if (!q.superficie && !q.movel && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) { const h = q.ramp ? q.y0 + (q.y1 - q.y0) * (q.axis === 'x' ? (x - q.x0) / (q.x1 - q.x0) : (z - q.z0) / (q.z1 - q.z0)) : q.y; if (h > g && h < y + 0.3) g = h; } return g; };
      for (const c of m.casas) for (const p of c.portas) {
        const cruza = c.janelas.find(j => j.face === p.face && j.y0 < p.y1 && j.y1 > p.y0 && (p.z0 === undefined ? j.x0 < p.x1 && j.x1 > p.x0 : j.z0 < p.z1 && j.z1 > p.z0));
        assert.equal(cruza, undefined, `semente ${s}: janela por cima da porta ${p.face} da ${c.id}`);
        const pt = (k, d) => (p.z0 === undefined ? [p.x0 + (p.x1 - p.x0) * k, p.face === 'N' ? c.z0 - d : c.z1 + d] : [p.face === 'O' ? c.x0 - d : c.x1 + d, p.z0 + (p.z1 - p.z0) * k]);
        /* a praça não tem fachada, e a porta que dá no vazio o desenho faz janela (js/favelafachada.js) */
        if (c.uso === 'praca' || (c.id[0] !== 'R' && t.heightAt(...pt(0.5, 0.4)) < p.y0 - 1.2)) continue;
        const d = p.y0 - Math.max(...[0.05, 0.25, 0.5, 0.75, 0.95].map(k => alto(...pt(k, 0.25), p.y0))); portas++;
        assert.ok(d < 0.65 && d > -0.25, `semente ${s}: a porta ${p.face} da ${c.id} fica a ${d.toFixed(2)} m do chão em frente`);
      }
    }
    assert.ok(portas > 1000, `só ${portas} portas`);
  });

  it('o servidor pisa em cada piso do morro na mesma altura que o cliente, e não dá por a pé o piloto rente à telha', async () => {
    for (const s of [424242, 777]) {
      const S = await soloDoServidor(s), t = await Bots.createBotTerrain(s), m = Fav.montadaDe(t.heightAt); t.platforms.push(...m.pisos);
      let pior = 0, onde = '', n = 0;
      for (const q of m.pisos) for (const u of [0.04, 0.3, 0.5, 0.7, 0.96]) for (const v of [0.1, 0.5, 0.9]) {
        const x = q.x0 + (q.x1 - q.x0) * u, z = q.z0 + (q.z1 - q.z0) * v, y = q.superficie ? Math.max(t.heightAt(x, z), q.superficie(x, z)) : q.ramp ? q.y0 + (q.y1 - q.y0) * (q.axis === 'x' ? u : v) : q.y;
        const cliente = t.groundAt(x, z, y - 0.6), dele = S.superficieSob(x, z, Math.max(y, cliente) + 0.02), d = Math.abs(dele - Math.max(y, cliente)); n++;
        if (d > pior) { pior = d; onde = `(${x.toFixed(1)}, ${z.toFixed(1)}) cliente ${Math.max(y, cliente).toFixed(2)} servidor ${dele.toFixed(2)}`; }
      }
      assert.ok(n > 2000 && pior < 0.13, `semente ${s}: ${pior.toFixed(2)} m de diferença em ${onde}`);
      /* o helicóptero atravessa o que só segura bala: a 20 cm da telha ele não está pisando em nada. O servidor tira a posse
         de quem está a menos de 0,4 m de um chão dele */
      const telhas = m.pecas.filter(w => w.noCollide), aPe = {}; let pontos = 0;
      for (const w of telhas) for (let x = w.x0 + 0.1; x < w.x1; x += 0.5) for (let z = w.z0 + 0.1; z < w.z1; z += 0.5) {
        const y = w.y1 + 0.2; if (t.groundAt(x, z, y) > y - 0.45 || m.pecas.some(b => !b.noCollide && b.y1 > y - 0.45 && b.y0 < y + 2.2 && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1)) continue;
        pontos++; if (y - S.superficieSob(x, z, y) < 0.4) aPe[w.parte] = (aPe[w.parte] || 0) + 1;
      }
      assert.ok(pontos > 300, `só ${pontos} pontos rentes a telha`); assert.deepEqual(aPe, {}, `semente ${s}: de ${pontos} pontos rentes a telha, o piloto conta como a pé nestes`);
    }
  });
});
