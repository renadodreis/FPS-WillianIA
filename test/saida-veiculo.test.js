/* ================================================================
   SAIR E ENTRAR DE VEÍCULO (js/saida-veiculo.js), no mundo de verdade.

   O relevo, as paredes, os pisos e as árvores são os do jogo (test/helpers/
   piso-node.js). As ÂNCORAS não são a função sob teste:
     • "do outro lado" é o sinal da distância da saída ao PLANO da parede,
       tirado da caixa da parede na lista do mundo;
     • "cabe ali" é o `livre` do piso-node, escrito à mão sobre as listas;
     • "não caiu do telhado" é a saída DENTRO da pegada do prédio (o volume
       do lote), não o chão que a função leu.
   E cada cenário prova que exercita o limiar: a saída antiga (2,6 m à
   esquerda, sem olhar nada) erra em todos eles.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { mundoComPisos, importar } = require('./helpers/piso-node.js');

const quat = yaw => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
/* a esquerda do chassi (−Z local) apontando para (−nx, −nz): a parede */
const yawComEsquerdaPara = (nx, nz) => Math.atan2(nx, nz);
/* a regra antiga: 2,6 m à esquerda do centro */
const saidaAntiga = (pose, yaw) => ({ x: pose.x - 2.6 * Math.sin(yaw), z: pose.z - 2.6 * Math.cos(yaw) });

describe('js/saida-veiculo.js — sair e entrar no mundo de verdade', () => {
  let W, SV, VV, M, posto;
  before(async () => {
    W = await mundoComPisos(424242);
    [SV, VV] = await Promise.all(['saida-veiculo.js', 'veiculo-vida.js'].map(importar));
    M = SV.criarMundoDaSaida({ groundAt: W.piso, collide: W.S.collide, segBlocked: W.S.segBlocked, obstaclesNear: W.t.obstaclesNear, heightAt: W.t.heightAt });
    const Par = await importar('paradas.js');
    posto = Par.paradasDe(W.pista, W.t.heightAt).lugares.find(l => l.tipo === 'posto');
  });

  /* as paredes finas do posto: a frente e o lado da loja (0,22 m, a frente com a
     vitrine de peitoril 0,7 m) e as duas muretas do pátio (0,30 m). `n`: para
     onde fica o carro; `em`: o ponto da face, de onde o carro se afasta */
  function paredesDoPosto() {
    const fino = W.S.walls.filter(b => !b.noCollide && Math.hypot((b.x0 + b.x1) / 2 - posto.x, (b.z0 + b.z1) / 2 - posto.z) < 40
      && b.y1 - b.y0 > 1.5 && Math.min(b.x1 - b.x0, b.z1 - b.z0) < 0.35 && Math.max(b.x1 - b.x0, b.z1 - b.z0) > 7);
    const casos = [];
    for (const b of fino) {
      const emX = b.x1 - b.x0 < b.z1 - b.z0;     // parede ao longo de z: a face é x
      const meio = emX ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2;
      for (const lado of [1, -1]) {
        const n = emX ? [lado, 0] : [0, lado];
        const face = emX ? (lado > 0 ? b.x1 : b.x0) : (lado > 0 ? b.z1 : b.z0);
        casos.push({ b, n, face, emX, meio });
      }
    }
    return casos;
  }
  const ladoDaParede = (c, p) => (c.emX ? (p.x - c.face) * c.n[0] : (p.z - c.face) * c.n[1]);

  it('carro junto de parede fina: nenhuma saída do outro lado, e o corpo cabe onde sai', () => {
    const casos = paredesDoPosto();
    assert.ok(casos.length >= 6, `paredes finas do posto: ${casos.length}`);
    let total = 0, outroLado = 0, semSaida = 0, antigaErrou = 0, naoCabe = 0, ruim = [];
    for (const tipo of ['buggy', 'esportivo', 'caminhao']) {
      const T = VV.TIPOS[tipo], meiaLargura = -T.casco.min[2];
      for (const c of casos) for (const folga of [0.15, 0.6, 1.2]) {
        const d = meiaLargura + folga;
        const x = c.emX ? c.face + c.n[0] * d : c.meio, z = c.emX ? c.meio : c.face + c.n[1] * d;
        const chao = W.piso(x, z, W.t.heightAt(x, z) + 2);
        /* o carro só conta se coube ali, inteiro do lado dele (o outro lado da mureta é ribanceira em alguns pontos) */
        if (!W.livre(x, chao, z, 0.1)) continue;
        const yaw = yawComEsquerdaPara(c.n[0], c.n[1]);
        const pose = { x, y: chao + T.acimaDoChao, z, q: quat(yaw) };
        total++;
        if (ladoDaParede(c, saidaAntiga(pose, yaw)) < 0) antigaErrou++;
        const s = SV.saidaSegura(pose, tipo, M);
        if (!s) { semSaida++; continue; }
        if (ladoDaParede(c, s) < 0) { outroLado++; ruim.push({ tipo, folga, x: +x.toFixed(1), z: +z.toFixed(1), lado: s.lado }); }
        if (!W.livre(s.x, s.y, s.z, 0.4)) naoCabe++;
      }
    }
    console.log(`# carro: ${total} casos, antiga errou ${antigaErrou}, outro lado ${outroLado}, sem saída ${semSaida}`);
    assert.ok(total >= 27, `casos: ${total}`);
    assert.equal(antigaErrou, total, `o cenário não exercita a parede: a saída antiga só errou ${antigaErrou} de ${total}`);
    assert.equal(outroLado, 0, `saíram do outro lado da parede: ${JSON.stringify(ruim)}`);
    assert.equal(naoCabe, 0, `saídas dentro de sólido: ${naoCabe}`);
    assert.ok(semSaida <= total * 0.1, `sem saída em ${semSaida} de ${total}`);
  });

  it('helicóptero pousado nos 12 telhados, perto da borda: ninguém sai fora do prédio', () => {
    const lotes = W.mundo.cidade.lotes;
    assert.equal(lotes.length, 12);
    /* e a cobertura das bombas do posto, que não tem platibanda: lá só a regra do chão segura */
    const cob = W.t.platforms.find(p => Math.hypot((p.x0 + p.x1) / 2 - posto.x, (p.z0 + p.z1) / 2 - posto.z) < 12 && p.y > posto.y + 5);
    assert.ok(cob, 'sem a cobertura do posto');
    const pegadas = lotes.map(l => ({ idx: l.idx, x0: l.volume.x - l.volume.w / 2, x1: l.volume.x + l.volume.w / 2, z0: l.volume.z - l.volume.d / 2, z1: l.volume.z + l.volume.d / 2, topo: l.volume.y + l.volume.h / 2 }))
      .concat({ idx: 'cobertura', x0: cob.x0, x1: cob.x1, z0: cob.z0, z1: cob.z1, topo: cob.y });
    let total = 0, caiu = 0, antigaCaiu = 0, semSaida = 0, naoCabe = 0, naCobertura = 0;
    const ruim = [];
    for (const { idx, x0, x1, z0, z1, topo } of pegadas) {
      const v = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, l = { idx };
      /* nas quatro bordas, a 1,3 e a 2,2 m dela, com a porta esquerda virada para a borda */
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const e of [1.3, 2.2]) {
        const x = nx > 0 ? x1 - e : nx < 0 ? x0 + e : v.x, z = nz > 0 ? z1 - e : nz < 0 ? z0 + e : v.z;
        const yaw = yawComEsquerdaPara(-nx, -nz);
        const pose = { x, y: topo + 0.05, z, q: quat(yaw) };
        total++;
        const a = saidaAntiga(pose, yaw);
        if (a.x < x0 || a.x > x1 || a.z < z0 || a.z > z1) antigaCaiu++;
        const s = SV.saidaSegura(pose, 'heli', M);
        if (idx === 'cobertura') naCobertura++;
        if (!s) { semSaida++; continue; }
        if (s.x < x0 || s.x > x1 || s.z < z0 || s.z > z1 || Math.abs(s.y - topo) > 0.7) { caiu++; ruim.push({ lote: l.idx, e, n: [nx, nz], s }); }
        else if (!W.livre(s.x, s.y, s.z, 0.4)) naoCabe++;
      }
    }
    console.log(`# telhados: ${total} casos, antiga caiu ${antigaCaiu}, caiu ${caiu}, sem saída ${semSaida}`);
    assert.equal(naCobertura, 8);
    assert.ok(antigaCaiu >= total / 4, `o cenário não exercita a borda: a regra antiga caiu ${antigaCaiu} de ${total}`);
    assert.equal(caiu, 0, `saiu fora do telhado: ${JSON.stringify(ruim.slice(0, 4))}`);
    assert.equal(naoCabe, 0, `saída dentro de sólido no telhado: ${naoCabe}`);
    assert.ok(semSaida <= total * 0.1, `sem saída em ${semSaida} de ${total}`);
  });

  /* um mundo de caixas à mão, para cada guarda da saída ter um caso só dele */
  async function mundoDeCaixas(caixas) {
    const P = await importar('paredes.js'), C = P.criarConsultaParedes(caixas);
    return SV.criarMundoDaSaida({ groundAt: () => 0, collide: C.empurrar, segBlocked: C.segmentoBloqueado, heightAt: () => 0 });
  }
  const parede = (x0, x1, z0, z1, extra = {}) => ({ x0, x1, y0: 0, y1: 3, z0, z1, ...extra });

  it('num corredor justo (parede dos dois lados, a 0,15 m) ninguém sai atravessando: fica sentado', async () => {
    const T = VV.TIPOS.esportivo, w = -T.casco.min[2] + 0.15;
    const caixas = [parede(-20, 20, -w - 0.3, -w), parede(-20, 20, w, w + 0.3),
      parede(T.casco.min[0] - 0.4, T.casco.min[0] - 0.1, -w, w), parede(T.casco.max[0] + 0.1, T.casco.max[0] + 0.4, -w, w)];
    const s = SV.saidaSegura({ x: 0, y: T.acimaDoChao, z: 0, q: quat(0) }, 'esportivo', await mundoDeCaixas(caixas));
    assert.equal(s, null, `saiu para ${JSON.stringify(s)}`);
    const f = SV.saidaSegura({ x: 0, y: T.acimaDoChao, z: 0, q: quat(0) }, 'esportivo', await mundoDeCaixas(caixas), { forcar: true });
    assert.equal(f.lado, 'teto', 'em chamas, sai por cima');
  });

  it('o guarda-corpo vazado (só segura o corpo, a bala passa) também não se atravessa', async () => {
    const T = VV.TIPOS.buggy, w = -T.casco.min[2] + 0.15;
    /* grades finas de 4 cm dos dois lados e paredes nas pontas: a bala passa entre as barras, o corpo não */
    const grade = z => parede(-20, 20, z, z + 0.04, { noBullet: true });
    const caixas = [grade(-w - 0.04), grade(w), parede(T.casco.min[0] - 0.4, T.casco.min[0] - 0.1, -w, w), parede(T.casco.max[0] + 0.1, T.casco.max[0] + 0.4, -w, w)];
    const s = SV.saidaSegura({ x: 0, y: T.acimaDoChao, z: 0, q: quat(0) }, 'buggy', await mundoDeCaixas(caixas));
    assert.equal(s, null, `atravessou a grade para ${JSON.stringify(s)}`);
  });

  it('pilar ao lado da porta: a reta passa, o corpo não cabe — sai pelo outro lado', async () => {
    const T = VV.TIPOS.buggy, d = SV.CORPO_R + 0.12, z = T.casco.min[2] - d, x = SV.BANCO.buggy[0];
    const s = SV.saidaSegura({ x: 0, y: T.acimaDoChao, z: 0, q: quat(0) }, 'buggy', await mundoDeCaixas([parede(x + 0.25, x + 0.55, z - 0.15, z + 0.15)]));
    assert.ok(s, 'sem saída');
    assert.equal(s.lado, 'direita');
  });

  it('entrar: debaixo do helicóptero pairando a 3 m, em campo aberto, não embarca (só o desnível segura)', () => {
    const livre = () => false, pose = { x: 0, y: 3, z: 0, q: quat(0) };
    assert.equal(SV.alcancaVeiculo({ x: 1.5, y: 0, z: 1 }, pose, 'heli', livre), false, 'embarcou 3 m abaixo');
    assert.equal(SV.alcancaVeiculo({ x: 1.5, y: 1.2, z: 1 }, pose, 'heli', livre), true, 'no degrau ao lado não embarcou');
  });

  it('o corpo encosta na lataria (flanco, bico e quina), não num círculo; em cima do teto não empurra', () => {
    for (const tipo of ['buggy', 'esportivo', 'caminhao']) {
      const cs = VV.TIPOS[tipo].casco, r = SV.CORPO_R, yaw = 0.7, q = quat(yaw), pose = { x: 10, y: 1, z: -5, q };
      const mundo = (lx, lz) => ({ x: pose.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z: pose.z - lx * Math.sin(yaw) + lz * Math.cos(yaw) });
      for (const [lx, lz, nome] of [[0, cs.min[2] - 0.3, 'flanco'], [cs.max[0] + 0.1, 0, 'bico'], [cs.max[0] + 0.1, cs.max[2] + 0.1, 'quina'], [0.2, 0.05, 'dentro']]) {
        const p = { ...mundo(lx, lz), y: pose.y + cs.min[1] };
        SV.fundoNoCasco(p.x, p.y, p.z, r, pose, tipo, p);
        /* a âncora: a distância do centro do corpo ao retângulo da planta, no referencial do chassi, à mão */
        const dx = p.x - pose.x, dz = p.z - pose.z, ux = dx * Math.cos(yaw) - dz * Math.sin(yaw), uz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
        const ex = Math.max(cs.min[0] - ux, 0, ux - cs.max[0]), ez = Math.max(cs.min[2] - uz, 0, uz - cs.max[2]);
        assert.ok(Math.abs(Math.hypot(ex, ez) - r) < 1e-6, `${tipo} ${nome}: o corpo ficou a ${Math.hypot(ex, ez)} m da lataria`);
      }
      const longe = { ...mundo(0, cs.min[2] - r - 0.01), y: pose.y };
      assert.equal(SV.fundoNoCasco(longe.x, longe.y, longe.z, r, pose, tipo), 0, `${tipo}: empurrou quem não encosta`);
      const emCima = mundo(0, 0);
      assert.equal(SV.fundoNoCasco(emCima.x, pose.y + cs.max[1], emCima.z, r, pose, tipo), 0, `${tipo}: empurrou quem está em cima`);
    }
  });

  it('o banco da saída é o olho da cabine (js/cabines.js)', async () => {
    const { OLHO } = await importar('cabines.js');
    assert.deepEqual({ ...SV.BANCO }, { buggy: OLHO.BUGGY, esportivo: OLHO['ESPORTIVO GT'], caminhao: OLHO['CAMINHÃO MILITAR'], heli: OLHO.HELI });
  });

  it('no ar, sair é pular: a saída fica debaixo da porta, sem chão por perto', () => {
    const x = posto.x + 40, z = posto.z + 40, g = W.t.heightAt(x, z);
    const pose = { x, y: g + 30, z, q: quat(0) };
    const s = SV.saidaSegura(pose, 'heli', M);
    assert.ok(s, 'no ar sem parede tem de sair');
    assert.equal(s.lado, 'esquerda');
    assert.ok(Math.abs(s.y - (pose.y + VV.TIPOS.heli.casco.min[1] - 0.6)) < 1e-9, `y da saída no ar: ${s.y}`);
  });

  /* o carro roda no RELEVO, que passa por dentro da rocha desenhada do vulcão: ali toda reta do banco bate em
     pedra, e a regra deixava o motorista preso ("sem espaço para sair") */
  it('debaixo da rocha do vulcão se sai sempre: por um lado livre ou por cima, na rocha desenhada', async () => {
    const Vul = await importar('vulcao-solido.js'), V = W.t.VOLCANO, H = W.t.heightAt, rocha = (x, z) => Vul.chaoDoVulcao(W.vulcao, x, z, H, V);
    const segBlocked = (a, b, ig) => {
      if (W.S.segBlocked(a, b, ig)) return true;
      const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      return L > 1e-6 && Vul.retaNoVulcao(W.vulcao, a.x, a.y, a.z, (b.x - a.x) / L, (b.y - a.y) / L, (b.z - a.z) / L, L) < L;
    };
    const mundo = SV.criarMundoDaSaida({ groundAt: W.piso, collide: W.S.collide, segBlocked, obstaclesNear: W.t.obstaclesNear, heightAt: H, rocha });
    let casos = 0, porCima = 0;
    for (let i = -110; i <= 110; i += 3) for (let j = -110; j <= 110; j += 3) {
      const x = V.lavaX + i, z = V.lavaZ + j;
      if (Math.hypot(i, j) < 22 || !(rocha(x, z) - H(x, z) > 1.6)) continue;
      for (const tipo of ['buggy', 'esportivo', 'caminhao']) {
        const pose = { x, y: H(x, z) + VV.TIPOS[tipo].acimaDoChao, z, q: quat((i * 7 + j) % 6) }, s = SV.saidaSegura(pose, tipo, mundo);
        casos++;
        assert.ok(s, `${tipo} em ${x}, ${z}: ${(rocha(x, z) - H(x, z)).toFixed(1)} m de rocha por cima, e o motorista ficou preso`);
        if (s.lado !== 'teto') continue;
        porCima++;
        assert.ok(s.y > rocha(s.x, s.z) - 0.65, `${tipo} em ${x}, ${z}: saiu ${(rocha(s.x, s.z) - s.y).toFixed(2)} m dentro da rocha`);
      }
    }
    assert.ok(casos > 300 && porCima > 100, `cenário fraco: ${casos} casos, ${porCima} por cima`);
  });

  it('entrar: do 10º andar o helicóptero do terraço não embarca; do terraço, sim', async () => {
    const { NEXUS } = await importar('paredes.js');
    const { cx, cz, gy } = W.mundo.cidade;
    const terraco = gy + NEXUS.NF * NEXUS.FH + 0.25;
    const pose = { x: cx, y: terraco + 0.05, z: cz, q: quat(0) };
    const bloqueia = (a, b) => W.S.segBlocked(a, b);
    const andar10 = W.piso(cx + 2, cz + 2, terraco - 1);
    assert.ok(terraco - andar10 > 2.5 && terraco - andar10 < 4.5, `o 10º andar fica ${terraco - andar10} m abaixo do terraço`);
    assert.equal(SV.alcancaVeiculo({ x: cx + 2, y: andar10, z: cz + 2 }, pose, 'heli', bloqueia), false, 'embarcou através da laje');
    assert.equal(SV.alcancaVeiculo({ x: cx + 2, y: terraco, z: cz + 2 }, pose, 'heli', bloqueia), true, 'no terraço, ao lado, não embarcou');
  });

  it('entrar: com a parede da loja no meio o carro não embarca; do lado de fora, sim', () => {
    /* a parede leste da loja, o carro do lado de fora (a normal aponta para longe do meio da loja) */
    const c = paredesDoPosto().find(k => k.emX && Math.abs(k.face - posto.loja.x) < 8 && (k.face - posto.loja.x) * k.n[0] > 0 && Math.abs(k.meio - posto.loja.z) < 3);
    assert.ok(c, 'sem a parede da loja');
    const T = VV.TIPOS.esportivo, x = c.face + c.n[0] * (0.15 - T.casco.min[2]), z = c.meio;
    const chao = W.piso(x, z, W.t.heightAt(x, z) + 2);
    const pose = { x, y: chao + T.acimaDoChao, z, q: quat(yawComEsquerdaPara(c.n[0], 0)) };
    const bloqueia = (a, b) => W.S.segBlocked(a, b);
    const xd = c.face - c.n[0] * 1.2, dentro = { x: xd, y: W.piso(xd, z, chao + 1), z };
    const fora = { x: x + c.n[0] * 1.8, y: chao, z: z + 0.5 };
    assert.ok(Math.hypot(dentro.x - x, dentro.z - z) < 4.5, 'o de dentro tem de estar ao alcance do carro');
    assert.equal(SV.alcancaVeiculo(dentro, pose, 'esportivo', bloqueia), false, 'embarcou de dentro da loja, pela parede');
    assert.equal(SV.alcancaVeiculo(fora, pose, 'esportivo', bloqueia), true, 'do lado de fora não embarcou');
  });
});
