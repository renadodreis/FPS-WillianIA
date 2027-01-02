/* ================================================================
   O FRENTISTA (js/frentista.js) no jogo solo de verdade: o laço do jogo roda
   (`QA.tick`), o jogador para ao volante na vaga da bomba e o teste só OBSERVA.

   - ele vem, segura o bico, passa o rodo e volta à casa; com ele o motor forte
     dura o dobro e o barro sai; o tanque enche no mesmo tempo;
   - nos três carros e nas duas ilhas (e entre elas, onde o caminho curto passa
     pelo carro) o CORPO dele (as esferas de acerto, presas aos ossos) nunca
     entra na lataria DESENHADA (as malhas do carro, não o `cfg.half` que o
     módulo usa) nem na bomba, e os pés nem na laje da ilha nem adiante do carro;
   - morto ou fugido, o posto é o de sempre: mesma fala, mesmo tempo, mesmo
     motor forte, barro intacto;
   - a ponta do bico chega à lataria (menos de 6 cm da SUPERFÍCIE desenhada, os triângulos: a caixa que envolve o carro
     tem as rodas e a lona, e o bico a 14–30 cm dela passava), também com o carro colado ao meio-fio, dos dois lados das
     duas ilhas, nos três carros;
   - o carro que vem depressa para cima dele e a arma apontada (com a mira erguida) o assustam; quem passa ao largo ou vai
     embora, a arma baixa ou apontada para o lado, não;
   - quem desce do carro com ele no bico não desce em cima dele (js/saida-veiculo.js, `gente`), e na volta ele espera o
     jogador a pé sair do caminho: o corpo dele nunca entra no colisor do jogador (0,42 m);
   - as falas cabem no painel do headset (26 letras antes do ` · `).

   REINJEÇÕES (feitas à mão, com número, no relatório da entrega): sem o
   corredor à frente do carro no `lugarAoLado`; sem o dobro do motor no
   `Posto.encheu`; `apontada` sem o `armado()`; `toqueDe` fora do `lugarAoLado` (o bico
   no ar colado ao meio-fio); servir da chegada sem o último passo (o carro que assentou depois do plano); a caixa do `cfg.half` no lugar do perfil desenhado
   (`perfilDe`); a pose do bico de antes (ponta a 0,88 m); sem `gente` na saída do carro; sem o
   `jogadorNoTrecho` e sem a caixa do jogador no `medir`.
   ================================================================ */
/* global FR */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { cabeNoPainel } = require('./helpers/morro-node');
const { LATARIA } = require('./helpers/lataria-pagina');

const PREPARA = () => {
  const { G, MP } = window.QA, Q = window.QA, T = MP.THREE, L = { x: 150, z: 458, y: G.Posto.bombas[0].y }, P = MP.player;
  G.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null;
  for (const e of G.Enemies.list) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; if (e.group) e.group.visible = false; }
  /* o aviso do centro anda no relógio da PAREDE (js/avisosdetela.js): quem lê a fala tica no ritmo dela */
  const el = document.getElementById('centerMsg'), msg = () => (el && el.style.opacity !== '0' ? el.textContent : '');
  const real = () => new Promise(ok => setTimeout(ok, 1000 / 60));
  const inv = new T.Matrix4(), pt = new T.Vector3();
  const tirar = (o, i) => { const q = o.chassisBody.position; q.set(L.x + 40 + i * 6, MP.groundAt(L.x + 40 + i * 6, L.z - 70, L.y + 30) + 1.2, L.z - 70); o.chassisBody.velocity.set(0, 0, 0); o.chassisBody.previousPosition.copy(q); o.chassisBody.interpolatedPosition.copy(q); };
  const lataria = v => window.__lataria(v);   // test/helpers/lataria-pagina.js
  window.FR = {
    G, MP, Q, L, T, msg,
    c: () => G.Frentista.quem(),
    async limpar() {
      for (let k = 0; k < 300 && msg(); k++) { Q.tick(1); await real(); }   // o aviso de antes se apaga
      G.state.driving = false; G.mouse.aiming = false; G.mouse.shooting = false; Q.reset(L.x + 30, L.z - 20); P.invulnUntil = 1e12;
      G.Car.vehicles.forEach((o, i) => { const q = o.chassisBody.position; if (Math.hypot(q.x - L.x + 6, q.z - L.z - 5) < 22) tirar(o, i); });
      Q.tick(5); G.Civis.recomecar(); G.Frentista.recomecar(); Q.tick(5);
    },
    /* para o carro `nome` virado para −z (a frente do carro é +X do chassi) em local (lx, lz), com 40 % de vida e barro */
    parar(nome, lx, lz) {
      const v = G.Car.vehicles.filter(c => c.cfg.name === nome).pop(), it = G.Veiculos.itens.find(i => i.ref === v), b = v.chassisBody;
      const x = L.x + lx, z = L.z + lz;
      b.position.set(x, MP.groundAt(x, z, L.y + 1) + 0.9, z); b.quaternion.set(0, Math.SQRT1_2, 0, Math.SQRT1_2); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.wakeUp();
      b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position);
      Q.tick(30);   // assenta sem ninguém ao volante: quem chega dirigindo para já assentado
      G.Veiculos.aplicarVida(it.id, Math.round(it.vidaMax * 0.4)); v.turbo = 0; v.barro = 0.45; v.barroCor = new T.Color(0x5a4630);
      G.Car.setCur(v); G.state.driving = true;
      return { v, it, t0: G.state.gameTime };   // o tempo do tanque conta daqui: o carro assenta e o posto o vê parado
    },
    /* o atendimento inteiro, até ele voltar para casa (ou 45 s de jogo: entre as ilhas ele volta pelo fundo, andando) */
    async atender(nome, lx, lz, ler = false) {
      const { v, it, t0 } = FR.parar(nome, lx, lz), f = G.Frentista, c = FR.c(), b = v.chassisBody; Q.tick(1); const casco = lataria(v);
      const o = { nome, fases: [], falas: [], cheio: null, turbo: 0, barro: null, lataria: 99, bomba: 99, bico: null, ilha: 0, frente: 0, casa: false, estado: '' };
      let ult = '';
      for (let k = 0; k < 60 * 45; k++) {
        Q.tick(1); if (ler) await real();
        if (f.fase !== ult) { ult = f.fase; o.fases.push(ult); }
        const s = msg(); if (s && o.falas[o.falas.length - 1] !== s) o.falas.push(s);
        if (o.cheio === null && it.vida >= it.vidaMax) { o.cheio = +(G.state.gameTime - t0).toFixed(2); o.turboNoCheio = v.turbo; }
        const p = c.group.position, lx2 = p.x - L.x, lz2 = p.z - L.z;
        /* o CORPO dele (as esferas de acerto, presas aos ossos: js/corpos.js) contra a lataria desenhada, no referencial do
           carro (a frente é +X), e os pés contra o corredor adiante dela */
        v.group.updateWorldMatrix(true, false); inv.copy(v.group.matrixWorld).invert(); const e = v.group.matrixWorld.getMaxScaleOnAxis();
        for (const q of c.corpo.esferas()) {
          o.lataria = Math.min(o.lataria, +casco.esfera(pt.copy(q.c).applyMatrix4(inv), q.r, e).toFixed(3));
          for (const bo of G.Posto.bombas) { const ex = Math.max(Math.abs(q.c.x - bo.x) - 0.41, 0), ez = Math.max(Math.abs(q.c.z - bo.z) - 0.42, 0); o.bomba = Math.min(o.bomba, +(Math.hypot(ex, ez) - q.r).toFixed(3)); }
        }
        /* a PONTA do bico (js/corpoforma.js: 0,58 m abaixo do osso 'arma'), com o gesto pronto, até a SUPERFÍCIE desenhada */
        if (f.fase === 'bico' && c.corpo.pose.bico > 0.9) o.bico = FR.ponta(c, casco, inv, e);
        pt.copy(p).applyMatrix4(inv);
        if (pt.x > casco.max.x && pt.x < casco.max.x + 5 / e && pt.z > casco.min.z - 0.3 / e && pt.z < casco.max.z + 0.3 / e) o.frente++;
        if ([-10.5, -3.5].some(ix => Math.abs(lx2 - ix) < 0.7) && lz2 > 2.4 && lz2 < 8.6) o.ilha++;
        if (f.fase === 'casa' && k > 60) { o.casa = true; break; }
      }
      o.ler = ler; o.turbo = +v.turbo.toFixed(1); o.barro = +(v.barro || 0).toFixed(2); o.estado = c.estado; o.car = [+(b.position.x - L.x).toFixed(2), +(b.position.z - L.z).toFixed(2)];
      G.state.driving = false; return o;
    },
    /* a ponta do bico do civil `c` até a superfície desenhada do carro (`casco`, `inv`, `e`: de `lataria`) */
    ponta(c, casco, inv, e) {
      const a = c.corpo.ossos.at(-1).elements, g = c.group, p = g.position, S = Math.sin(g.rotation.y), C = Math.cos(g.rotation.y), x = a[12] - 0.58 * a[4], y = a[13] - 0.58 * a[5], z = a[14] - 0.58 * a[6], s = g.scale.y;
      return +(casco.ate(pt.set(p.x + (x * C + z * S) * s, p.y + y * s, p.z + (z * C - x * S) * s).applyMatrix4(inv), 1 / e) * e).toFixed(3);
    },
    /* só até o bico: o carro parado em (lx, lz), e o que sai quando ele segura o bico (ou a fase em que parou, em 16 s) */
    async ateOBico(nome, lx, lz) {
      const { v } = FR.parar(nome, lx, lz), f = G.Frentista, c = FR.c(); Q.tick(1); const casco = lataria(v);
      const o = { nome, lx, lz, fases: [], bico: null, lataria: 99, ilha: 0, lugares: 0 };
      let lugar = '';
      for (let k = 0, n = 0; k < 60 * 16 && n < 20; k++) {
        Q.tick(1); if (o.fases[o.fases.length - 1] !== f.fase) o.fases.push(f.fase);
        /* quantos lugares ao lado do carro ele escolheu a caminho (o fim do caminho dele na fase 'vai') */
        const R = c.rumo; if (f.fase === 'vai' && R && R.n) { const q = R.via[R.n - 1], s = `${q.x.toFixed(2)},${q.z.toFixed(2)}`; if (s !== lugar) { lugar = s; o.lugares++; } }
        v.group.updateWorldMatrix(true, false); inv.copy(v.group.matrixWorld).invert(); const e = v.group.matrixWorld.getMaxScaleOnAxis(), p = c.group.position;
        for (const q of c.corpo.esferas()) o.lataria = Math.min(o.lataria, +casco.esfera(pt.copy(q.c).applyMatrix4(inv), q.r, e).toFixed(3));
        if ([-10.5, -3.5].some(ix => Math.abs(p.x - L.x - ix) < 0.7) && p.z - L.z > 2.4 && p.z - L.z < 8.6) o.ilha++;
        if (f.fase === 'bico' && c.corpo.pose.bico > 0.9 && ++n === 20) o.bico = FR.ponta(c, casco, inv, e);
      }
      G.state.driving = false; return o;
    },
    /* o jogador desce do carro com ele no bico e fica 8 s parado onde desceu; depois vai embora. O CORPO dele (as esferas) contra o
       colisor do jogador (o cilindro de 0,42 m do game.js, do pé à cabeça), e quanto tempo ele leva para chegar em casa */
    async descer(nome, lx, lz) {
      FR.parar(nome, lx, lz); const f = G.Frentista, c = FR.c(), o = { nome, lx, fases: [], desceu: null, folga: 99, casa: null };
      let k0 = -1;
      for (let k = 0; k < 60 * 60; k++) {
        Q.tick(1); if (o.fases[o.fases.length - 1] !== f.fase) o.fases.push(f.fase);
        if (k0 < 0 && f.fase === 'bico' && c.corpo.pose.bico > 0.9) { G.tryToggleCar(); k0 = k; o.desceu = G.state.driving ? null : [+(P.pos.x - L.x).toFixed(2), +(P.pos.z - L.z).toFixed(2)]; }
        if (k0 < 0) continue;
        if (k < k0 + 60 * 8) for (const q of c.corpo.esferas()) if (q.c.y > P.pos.y - q.r && q.c.y < P.pos.y + 1.7 + q.r) o.folga = Math.min(o.folga, +(Math.hypot(q.c.x - P.pos.x, q.c.z - P.pos.z) - q.r - 0.42).toFixed(3));
        if (k === k0 + 60 * 8) Q.reset(L.x + 12, L.z + 14);
        if (k > k0 + 60 * 8 && f.fase === 'casa') { o.casa = +((k - k0) / 60 - 8).toFixed(1); break; }
      }
      G.state.driving = false; return o;
    },
    /* só o tempo do tanque, sem esperar por ele */
    async encher(nome, lx, lz) {
      const { v, it, t0 } = FR.parar(nome, lx, lz), o = { cheio: null, falas: [], barro: null, turbo: 0 };
      for (let k = 0; k < 60 * 8 && o.cheio === null; k++) {
        Q.tick(1); await real(); const s = msg(); if (s && o.falas[o.falas.length - 1] !== s) o.falas.push(s);
        if (it.vida >= it.vidaMax) { o.cheio = +(G.state.gameTime - t0).toFixed(2); o.turbo = +v.turbo.toFixed(1); }
      }
      for (let k = 0; k < 180; k++) { Q.tick(1); await real(); const s = msg(); if (s && o.falas[o.falas.length - 1] !== s) o.falas.push(s); }
      o.barro = +(v.barro || 0).toFixed(2); o.fase = G.Frentista.fase; G.state.driving = false; return o;
    },
  };
};

describe('O caminho do frentista, na conta', () => {
  it('não cruza à frente de quem tem motorista; cruza à frente do carro vazio, e nunca por dentro dele', async () => {
    const { trechoLivre } = await import('../js/frentista.js');
    const B = { x: 0, z: 0, fx: 1, fz: 0, hl: 2.2, hw: 1, anda: 0, guia: true }, livre = (x, guia) => trechoLivre(x, -4, x, 4, [{ ...B, guia }], 1);
    assert.equal(livre(4, true), false, 'passou à frente de quem dirige');
    assert.equal(livre(4, false), true, 'carro vazio fechou a frente');
    assert.equal(livre(-4, true), true, 'atrás de quem dirige, parado, estava fechado');
    for (const g of [true, false]) assert.equal(livre(0, g), false, 'por dentro do carro');
  });
});

describe('O frentista do posto, no jogo solo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, DURA;
  before(async () => {
    h = await bootGame({ port: 29760, online: false, flags: { cidade: false } });
    await h.play(async () => { await window.QA.G.Car.ready; window.__MP.renderer.setAnimationLoop(null); });
    await h.play(LATARIA); await h.play(PREPARA);
    DURA = await h.play(async () => (await import('/js/veiculo-vida.js')).TANQUE.DURA_S);
  });
  after(async () => { if (h) await h.close(); });

  it('é o último civil, fixo, de uniforme, e nasce na casa dele ao lado da ilha', async () => {
    const r = await h.play(async () => { await FR.limpar(); const c = FR.c(), l = FR.G.Civis.list, p = c.group.position; return { ultimo: l[l.length - 1] === c, atende: c.L.atende, tinta: c.L.tinta, casa: [+(p.x - FR.L.x).toFixed(2), +(p.z - FR.L.z).toFixed(2)], outros: l.filter(o => o !== c && o.L.tinta === c.L.tinta).length }; });
    assert.ok(r.ultimo && r.atende === 'bomba', JSON.stringify(r));
    assert.equal(r.outros, 0, 'outro civil com a camisa do uniforme');
    assert.ok(Math.hypot(r.casa[0] + 3.5, r.casa[1] - 1.95) < 0.3, `a casa dele: ${r.casa}`);
  });

  /* os dois 'rente', colados ao meio-fio da ilha: o lado dele fica DENTRO do carro, e no segundo o trecho dele perto da
     bomba fica adiante da frente, no corredor. Ele atende da quina, de fora do corredor */
  const ATENDE = [['ESPORTIVO GT', -0.3, 4.4], ['ESPORTIVO GT', -13.3, 5.6], ['ESPORTIVO GT', -7.6, 3.9], ['ESPORTIVO GT', -1.85, 4.4, 'rente'], ['ESPORTIVO GT', -1.85, 5.0, 'rente'], ['BUGGY', -0.2, 6.6], ['BUGGY', -13.3, 5.6], ['CAMINHÃO MILITAR', 0.0, 5.6], ['CAMINHÃO MILITAR', -13.45, 5.6],
    /* o caminhão colado por dentro das ilhas: na volta do rodo o braço passava deitado à frente e entrava 4,7 cm na carroceria; e
       entre as ilhas ele parava na quina, para sempre (o trecho da quina ao anel, conferido pela caixa do `cfg.half`, fechava por 3 mm) */
    ['CAMINHÃO MILITAR', -8.6, 5.5, 'rente'], ['CAMINHÃO MILITAR', -5.4, 5.5, 'rente']];
  const com = {};
  for (const [nome, lx, lz, rente] of ATENDE) {
    it(`${nome} ${rente ? `colado à ilha ${lx < -7 ? 'oeste' : 'leste'} (x ${lx}, z ${lz})` : lx > -5 ? 'na ilha leste' : lx > -9 ? 'entre as ilhas' : 'na ilha oeste'}: vem, abastece, passa o rodo e volta sem entrar no carro, na bomba nem na frente`, async () => {
      const r = await h.play(async (n, x, z, ler) => { await FR.limpar(); return FR.atender(n, x, z, ler); }, nome, lx, lz, !Object.keys(com).length);
      console.log('      ' + JSON.stringify(r));
      com[`${nome}${lx}`] = r;
      assert.ok(r.fases.includes('bico') && r.fases.includes('rodo'), `fases: ${r.fases}`);
      assert.ok(r.casa, `não voltou à casa em 45 s: ${r.fases}`);
      assert.ok(r.turbo > DURA * 1.9 - 25, `motor forte ${r.turbo} s (sozinho: ${DURA})`);
      assert.equal(r.barro, 0, 'o barro ficou');
      if (r.ler) assert.ok(r.falas.some(s => s.startsWith('Frentista:')), `falas: ${r.falas}`);
      assert.ok(r.lataria >= 0, `o corpo entrou ${-r.lataria} m na lataria desenhada`);
      assert.ok(r.bomba >= 0, `o corpo entrou ${-r.bomba} m na bomba`);
      assert.ok(r.bico !== null && r.bico < 0.06, `a ponta do bico ficou a ${r.bico} m da lataria${rente ? ' (colado ao meio-fio)' : ''}`);
      assert.equal(r.ilha, 0, `${r.ilha} quadros com os pés na laje da ilha`);
      assert.equal(r.frente, 0, `${r.frente} quadros adiante do carro`);
      assert.equal(r.estado, 'ROTINA');
    });
  }

  /* COLADO AO MEIO-FIO (a parada mais comum: o carro encosta na ilha), dos dois lados das duas ilhas, nos três carros. O lado
     dele fica dentro do carro: ele serve por trás, ou dá a volta pela traseira até o outro lado. Entre o caminhão e o pilar da
     cobertura (as faixas de fora) não há por onde passar, e ele não vem: o posto é o de sempre */
  const MEIA = { 'ESPORTIVO GT': 0.88, BUGGY: 0.85, 'CAMINHÃO MILITAR': 1.05 }, RENTE = [];
  for (const nome of Object.keys(MEIA)) for (const [borda, lado] of [[-2.8, 1], [-4.2, -1], [-9.8, 1], [-11.2, -1]]) RENTE.push([nome, +(borda + lado * (MEIA[nome] + 0.05)).toFixed(2), nome === 'CAMINHÃO MILITAR' ? 5.5 : 5.6]);
  it('colado ao meio-fio, dos dois lados das duas ilhas, nos três carros: a ponta do bico chega à lataria', async () => {
    const r = [];
    for (const [nome, lx, lz] of RENTE) r.push(await h.play(async (n, x, z) => { await FR.limpar(); return FR.ateOBico(n, x, z); }, nome, lx, lz));
    console.log('      ' + JSON.stringify(r));
    for (const o of r) {
      const onde = `${o.nome} em ${o.lx}`, pilar = o.nome === 'CAMINHÃO MILITAR' && (o.lx > -2 || o.lx < -12);
      if (pilar) { assert.deepEqual(o.fases, ['casa'], `${onde}: entre o pilar e o caminhão ele veio (${o.fases})`); continue; }
      assert.ok(o.bico !== null && o.bico < 0.06, `${onde}: a ponta do bico ficou a ${o.bico} m da lataria (${o.fases})`);
      assert.ok(o.lataria >= 0, `${onde}: o corpo entrou ${-o.lataria} m na lataria desenhada`);
      assert.equal(o.ilha, 0, `${onde}: ${o.ilha} quadros com os pés na laje da ilha`);
    }
  });

  /* O CARRO QUE ASSENTA DEPOIS DO PLANO. O caminhão encostado na bomba da ilha leste, por dentro: ele planeja com o carro ainda
     descendo, e na chegada (2,3 cm mais baixo) o último passo dali cai em cima da ilha e não vale. Servia assim mesmo, da ponta
     do anel, atrás do caminhão: a ponta do bico a 1,13–1,16 m da lataria. Agora ele refaz o lugar com a caixa de agora */
  it('o carro que ainda assentava quando ele planejou: ele refaz o lugar, e a ponta do bico chega à lataria', async () => {
    const r = [];
    for (const lx of [-4.9, -4.92, -4.95]) r.push(await h.play(async (n, x, z) => { await FR.limpar(); return FR.ateOBico(n, x, z); }, 'CAMINHÃO MILITAR', lx, 5.6));
    console.log('      ' + JSON.stringify(r));
    for (const o of r) {
      const onde = `${o.nome} em ${o.lx}`;
      assert.ok(o.bico !== null && o.bico < 0.06, `${onde}: a ponta do bico ficou a ${o.bico} m da lataria (${o.fases})`);
      assert.ok(o.lataria >= 0, `${onde}: o corpo entrou ${-o.lataria} m na lataria desenhada`);
      assert.equal(o.ilha, 0, `${onde}: ${o.ilha} quadros com os pés na laje da ilha`);
    }
    assert.ok(r.some(o => o.lugares > 1), `ninguém refez o lugar: o cenário não pega o carro que assentou (${JSON.stringify(r)})`);
  });

  /* o buggy colado do lado de dentro das ilhas: o bico é do lado da porta, e quem descia por ela caía 0,63 m dele (um corpo
     dentro do outro); descendo por trás, no caminho de volta dele, ele passava por dentro do jogador (0,1 m entre os dois) */
  it('quem desce do carro com ele no bico não desce em cima dele, e ele não passa por dentro de quem desceu', async () => {
    const r = [];
    for (const [nome, lx, lz] of [['BUGGY', -5.1, 5.6], ['BUGGY', -12.4, 5.5], ['BUGGY', -8.9, 5.6], ['ESPORTIVO GT', -5.13, 5.6], ['CAMINHÃO MILITAR', -5.3, 5.5]]) {
      r.push(await h.play(async (n, x, z) => { await FR.limpar(); return FR.descer(n, x, z); }, nome, lx, lz));
    }
    console.log('      ' + JSON.stringify(r));
    for (const o of r) {
      const onde = `${o.nome} em ${o.lx}`;
      assert.ok(o.desceu, `${onde}: o jogador não desceu (${o.fases})`);
      assert.ok(o.folga > 0, `${onde}: o corpo dele entrou ${-o.folga} m no do jogador (desceu em ${o.desceu})`);
      assert.ok(o.casa !== null && o.casa < 30, `${onde}: com o jogador longe, ele não voltou para casa (${o.fases})`);
    }
  });

  it('morto ou fugido, o posto é o de sempre; e com ele o tanque enche no mesmo tempo (o ganho é o motor e o barro)', async () => {
    const r = await h.play(async () => {
      await FR.limpar(); const c = FR.c(), o = {};
      o.vivo = await FR.encher('ESPORTIVO GT', -0.3, 4.4);
      await FR.limpar(); FR.G.Civis.assustar(c, c.group.position.x + 2, c.group.position.z); FR.Q.tick(10); o.estadoFugido = c.estado;
      o.fugido = await FR.encher('ESPORTIVO GT', -0.3, 4.4);
      await FR.limpar(); c.damage(999, c.group.position.clone(), new FR.T.Vector3(0, 0, 1), false, 'outro'); o.morto = await FR.encher('ESPORTIVO GT', -0.3, 4.4); o.vivoDepois = c.alive;
      return o;
    });
    console.log('      ' + JSON.stringify(r));
    for (const k of ['fugido', 'morto']) {
      const s = r[k];
      assert.ok(Math.abs(s.cheio - r.morto.cheio) < 0.05 && s.cheio < 3, `${k}: encheu em ${s.cheio} s`);
      assert.ok(s.falas.includes('Tanque cheio: motor mais forte por 1 min') && !s.falas.some(f => /frentista/i.test(f)), `${k}: ${s.falas}`);
      assert.ok(s.turbo <= DURA && s.turbo > DURA - 0.5, `${k}: motor forte ${s.turbo} s no quadro em que encheu`);
      assert.equal(s.barro, 0.45, `${k}: o barro mudou`);
    }
    assert.notEqual(r.estadoFugido, 'ROTINA');
    assert.equal(r.vivoDepois, false);
    assert.ok(Math.abs(r.vivo.cheio - r.fugido.cheio) < 0.05, `com ele ${r.vivo.cheio} s, sem ele ${r.fugido.cheio} s`);
    assert.ok(r.vivo.falas.some(f => /^Frentista: (completou|tanque cheio)/.test(f)), `com ele: ${JSON.stringify(r.vivo)}`);
  });

  /* `dz`: a que distância dele passa a reta do carro. 12 m é quem só passa pelo pátio; a pista fica a 17 m */
  it('vir depressa para cima dele assusta; devagar, ao largo ou indo embora, não', async () => {
    const r = await h.play(async () => {
      const passa = async (kmh, dz, de = -25) => {
        await FR.limpar(); const c = FR.c(), v = FR.G.Car.vehicles.filter(o => o.cfg.name === 'ESPORTIVO GT').pop(), b = v.chassisBody, casa = c.group.position.clone();
        FR.G.Car.setCur(v); FR.G.state.driving = true; let menor = 99, estado = 'ROTINA';
        for (let k = 0; k < 60 * 3; k++) {
          const x = casa.x + de + k / 60 * kmh / 3.6, z = casa.z + dz; if (x > casa.x - 4 && dz < 4 && de < 0) break;   // para antes de bater nele
          b.position.set(x, FR.MP.groundAt(x, z, FR.L.y + 1) + 0.7, z); b.quaternion.set(0, 0, 0, 1); b.velocity.set(kmh / 3.6, 0, 0); b.angularVelocity.set(0, 0, 0); b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position);
          FR.Q.tick(1); const p = c.group.position; menor = Math.min(menor, Math.hypot(p.x - x, p.z - z)); if (c.estado !== 'ROTINA') { estado = c.estado; break; }
        }
        FR.G.state.driving = false; return { kmh, dz, de, estado, menor: +menor.toFixed(1) };
      };
      return [await passa(65, 3), await passa(25, 12), await passa(65, 12), await passa(65, 3, 5)];
    });
    console.log('      ' + JSON.stringify(r));
    assert.notEqual(r[0].estado, 'ROTINA', 'a 65 km/h para cima dele: nada');
    for (const o of r.slice(1)) assert.equal(o.estado, 'ROTINA', `${o.de > 0 ? 'indo embora' : 'passando a ' + o.dz + ' m'}, a ${o.kmh} km/h, ele se assustou a ${o.menor} m`);
  });

  it('a arma apontada para ele com a mira erguida assusta; baixa ou para o lado, não', async () => {
    const r = await h.play(async () => {
      const mira = async (ergue, lado) => {
        await FR.limpar(); const c = FR.c(), p = c.group.position, G = FR.G;
        FR.Q.reset(p.x + 1, p.z - 8); G.unlockWeapon(0); G.switchWeapon(0); FR.Q.tick(30);
        let estado = 'ROTINA', s = null;
        for (let k = 0; k < 60 * 2; k++) { G.mouse.aiming = ergue; FR.Q.aimAt(p.x + lado, p.y + 1.2, p.z); FR.Q.tick(1); if (c.estado !== 'ROTINA') { estado = c.estado; s = +(k / 60).toFixed(2); break; } }
        G.mouse.aiming = false; return { ergue, lado, estado, s };
      };
      return [await mira(true, 0), await mira(false, 0), await mira(true, 2.5)];
    });
    console.log('      ' + JSON.stringify(r));
    assert.notEqual(r[0].estado, 'ROTINA', 'apontada e erguida: nada');
    assert.ok(r[0].s < 1.2, `levou ${r[0].s} s`);
    assert.equal(r[1].estado, 'ROTINA', 'com a arma baixa ele se assustou');
    assert.equal(r[2].estado, 'ROTINA', 'com a arma para o lado ele se assustou');
  });

  it('as falas dele cabem no painel do headset', () => {
    const falas = new Set(Object.values(com).flatMap(r => r.falas).filter(f => /frentista/i.test(f)));
    assert.ok(falas.size >= 3, `falas: ${[...falas]}`);
    for (const f of falas) { const [titulo, ...sub] = f.split(' · '); cabeNoPainel({ titulo, sub: sub.join(' · ') }); assert.ok(sub.join(' · ').length <= 26, f); }
  });
});
