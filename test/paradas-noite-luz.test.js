/* AS PARADAS À NOITE (js/luzassada.js): a lâmpada do teto ilumina o pátio, a bomba e a loja.
   Antes ela brilhava e não iluminava: o asfalto debaixo da cobertura do posto era preto.
   Mede a luz que sai do que está desenhado (alvo em ponto flutuante, sem a curva de tom), com o
   que cada vértice guarda e com isso apagado. A diferença é o que a lâmpada põe ali. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('Paradas à noite: a lâmpada ilumina', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, r;
  before(async () => {
    h = await bootGame({ port: 29883, online: false });
    r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, scene = MP.scene, R = MP.renderer, E = G.Estrada;
      const p = E.paradas.find(q => q.tipo === 'posto'), S = p.frente === 'S' ? 1 : -1, y0 = G.heightAt(p.x, p.z);
      window.QA.reset(p.x + S * 8, p.z + S * 20); window.QA.tick(5);
      const alvo = new T.WebGLRenderTarget(16, 16, { type: T.FloatType }), cam = new T.PerspectiveCamera(8, 1, 0.05, 40), px = new Float32Array(16 * 16 * 4);
      // de `de` olhando para `para`, em coordenadas da parada
      const ve = (de, para) => luzEm([p.x + S * de[0], y0 + de[1], p.z + S * de[2]], [p.x + S * para[0], y0 + para[1], p.z + S * para[2]]);
      const luzEm = (de, para) => {
        cam.position.set(...de); cam.up.set(0, 1, 0.001); cam.lookAt(...para); cam.updateMatrixWorld(true);
        const antes = R.getRenderTarget(); R.setRenderTarget(alvo); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(alvo, 0, 0, 16, 16, px); R.setRenderTarget(antes);
        let s = 0; for (let i = 0; i < px.length; i += 4) s += (px[i] + px[i + 1] + px[i + 2]) / 3; return s / 256;
      };
      /* o terreiro do celeiro não tem pátio: o chão é o relevo. Debaixo do poste, e longe dele; em metros do lugar, passados aos do posto */
      const w = E.paradas.find(q => q.tipo === 'celeiro'), [wc, ws] = { S: [1, 0], L: [0, 1], N: [-1, 0], O: [0, -1] }[w.frente];
      const terreiro = (lx, lz) => { const x = w.x + lx * wc + lz * ws, z = w.z - lx * ws + lz * wc, a = [S * (x - p.x), G.heightAt(x, z) - y0, S * (z - p.z)]; return [[a[0], a[1] + 2.5, a[2] + 0.1], a]; };
      const ONDE = {
        terreiro: terreiro(9, 7.5), terreiroLonge: terreiro(-6, 9),
        chao: [[-7, 3, 5.5], [-7, 0, 5.4]],               // o asfalto entre as duas ilhas de bomba
        teto: [[-7, 2, 5.5], [-7, 4.7, 2.5]],             // a face de baixo da cobertura
        paredeDaLoja: [[14, 1.6, -7.5], [19, 1.6, -7.5]], // por dentro
        fora: [[20, 3, 14], [20, 0, 13.9]],               // o pátio longe das lâmpadas
        costas: [[14, 1.5, -13.6], [14, 1.5, -12]],       // a parede do fundo, por fora
      };
      const malhas = []; scene.traverse(o => { if (o.isMesh && o.geometry.attributes.aLuz) malhas.push(o); });
      const hora = tod => { for (let i = 0; i < 20; i++) { G.Env.tod = tod; G.Env.weather = 'limpo'; window.QA.tick(1); } };
      const mede = () => Object.fromEntries(Object.entries(ONDE).map(([k, v]) => [k, ve(...v)]));
      const lampadas = () => {
        const com = mede(), guarda = malhas.map(m => m.geometry.attributes.aLuz.array.slice());
        malhas.forEach(m => { m.geometry.attributes.aLuz.array.fill(0); m.geometry.attributes.aLuz.needsUpdate = true; });
        const sem = mede();
        malhas.forEach((m, i) => { m.geometry.attributes.aLuz.array.set(guarda[i]); m.geometry.attributes.aLuz.needsUpdate = true; });
        return Object.fromEntries(Object.keys(com).map(k => [k, { com: com[k], sem: sem[k], lampada: com[k] - sem[k] }]));
      };
      hora(0.5); const dia = lampadas(); hora(0.0); const noite = lampadas();
      /* quem se mexe: um carro, uma pessoa e a arma na mão, no meio do pátio. A lâmpada viva ligada e
         apagada (longe de tudo), a mesma vista; e o carro a 30 m dali, no escuro */
      await G.Car.ready;
      const em = (x, z) => [p.x + S * x, p.z + S * z], v = G.Car.vehicles.find(c => c.cfg.engine !== 'truck' && c.cfg.name !== 'BUGGY'),  b = v.chassisBody;
      const poe = (x, z) => { const [X, Z] = em(x, z); b.position.set(X, G.heightAt(X, Z) + 0.7, Z); b.velocity.setZero(); b.angularVelocity.setZero(); b.wakeUp(); };
      const vivas = () => {
        const o = {}, L = G.Lampadas, K = L.LONGE_M, corpo = v.group;
        const cena = () => ({ carro: ve([-7, 2.6, 8.5], [-7, 0.9, 5.5]), longe: ve([20, 2.6, 17], [20, 0.9, 14]) });
        const passa = () => { for (const [x, z, k] of [[-7, 5.5, 'carro'], [20, 14, 'longe']]) { poe(x, z); window.QA.tick(20); corpo.updateMatrixWorld(true); const com = cena()[k]; L.LONGE_M = -1; L.update(p.x, p.z); const sem = cena()[k]; L.LONGE_M = K; L.update(p.x, p.z); o[k] = { com, sem }; } };
        passa();
        window.QA.reset(...em(-7, 5.5)); MP.player.pos.y = y0 + 0.1; window.QA.tick(30);   // no chão, e não em cima da cobertura
        /* pessoa e arma cobrem parte do quadro: vale a média dos pixels que a lâmpada mudou */
        const quadro = c => { const era = R.getRenderTarget(); R.setRenderTarget(alvo); R.clear(); R.render(scene, c); R.readRenderTargetPixels(alvo, 0, 0, 16, 16, px); R.setRenderTarget(era); return Array.from({ length: 256 }, (_, i) => (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 3); };
        const compara = (c, vale) => { L.update(p.x, p.z); const com = quadro(c); L.LONGE_M = -1; L.update(p.x, p.z); const sem = quadro(c); L.LONGE_M = K; L.update(p.x, p.z);
          const q = com.map((_, i) => i).filter(i => vale(i) && Math.abs(com[i] - sem[i]) > 0.002), m = a => q.reduce((s, i) => s + a[i], 0) / (q.length || 1); return { com: m(com), sem: m(sem), pixels: q.length, y: MP.player.pos.y - y0 }; };
        MP.camera.updateMatrixWorld(true);                          // sem composer ninguém põe a arma no lugar
        o.arma = compara(MP.camera, i => i % 16 > 7 && i < 128);
        /* quem já anda pelo pátio: o mais perto de uma lâmpada, visto do lado dela */
        const lamp = [[-10.5, 5.5], [-3.5, 5.5], [14, -8.4], [-22.4, -5]].map(l => em(...l)), perto = c => Math.min(...lamp.map(l => Math.hypot(c.group.position.x - l[0], c.group.position.z - l[1])));
        const g = G.Civis.list.filter(c => c.alive).sort((a, c) => perto(a) - perto(c))[0], q = g.group.position, l = lamp.find(l => Math.hypot(q.x - l[0], q.z - l[1]) === perto(g)), a = Math.atan2(l[0] - q.x, l[1] - q.z);
        o.aLampada = perto(g); cam.position.set(q.x + Math.sin(a) * 2.2, q.y + 1.4, q.z + Math.cos(a) * 2.2); cam.lookAt(q.x, q.y + 1, q.z); cam.updateMatrixWorld(true);
        o.gente = compara(cam, () => true);
        return o;
      };
      /* O FAROL (js/facho.js): o asfalto a tantos metros à frente do carro, com o facho e com ele apagado; ao lado, atrás, e o de outro
         motorista. Num trecho da pista longe de lâmpada */
      const F = await import('/js/facho.js'), farois = () => {
        const s0 = 1100, a = E.pontoEm(s0), g = Math.atan2(-a.tz, a.tx), n = [-a.tz, a.tx], [X, Z] = [a.x + n[0] * 1.9, a.z + n[1] * 1.9];
        const poeNaPista = () => { b.position.set(X, G.heightAt(X, Z) + 0.75, Z); b.quaternion.set(0, Math.sin(g / 2), 0, Math.cos(g / 2)); b.velocity.setZero(); b.angularVelocity.setZero(); b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion); };
        const chao = (frente, lado) => { const x = X + a.tx * frente + n[0] * lado, z = Z + a.tz * frente + n[1] * lado, y = G.heightAt(x, z); return luzEm([x + 0.1, y + 3, z], [x, y, z]); };
        const mede = () => { const ler = () => ({ perto: chao(9, 0), longe: chao(28, 0), atras: chao(-12, 0), lado: chao(8, -14) }), com = ler(), U = F.UNIFORMS_DO_FACHO.uFacho.value, era = U.map(u => ({ x: u.x, y: u.y, z: u.z, w: u.w }));
          U.forEach(u => { u.z = u.w = 0; }); const sem = ler(); U.forEach((u, i) => Object.assign(u, era[i]));
          return { ...Object.fromEntries(Object.keys(com).map(k => [k, com[k] - sem[k]])), sem: sem.longe, vivos: era.filter(u => Math.hypot(u.z, u.w) > 0.01).length }; };
        G.Car.wake(v); poeNaPista(); window.QA.reset(X + n[0] * 1.6, Z + n[1] * 1.6); window.QA.tick(20); G.tryToggleCar(); window.QA.tick(70); poeNaPista(); window.QA.tick(2);
        const o = { dentro: G.state.driving && G.Car.atual === v, eu: mede() };
        G.tryToggleCar(); window.QA.tick(40); poeNaPista(); window.QA.tick(2); o.vazio = mede();
        while (G.Car.prepararLentes(v)); const era = v.outro; v.outro = {}; G.Car.farol(null, G.Env.nightK, MP.camera.position); o.outro = mede();
        /* o de outro visto de longe: a LONGE_M ele some de uma vez, e não pode estar aceso por inteiro um passo antes */
        const deLonge = d => { G.Car.farol(null, G.Env.nightK, new T.Vector3(X + a.tx * d, 0, Z + a.tz * d)); return mede().perto; };
        o.longe = { cem: deLonge(100), borda: deLonge(F.FACHO.LONGE_M - 2) }; v.outro = era;
        return o;
      };
      /* E NÃO PASSA DA PAREDE: o carro no pátio, de frente para a construção, a 14 m do meio dela. O chão diante dela e o de trás
         da parede do fundo, que o facho (desenhado no chão, sem altura) alcançava atravessando a construção */
      const paredes = () => {
        const o = {}, U = F.UNIFORMS_DO_FACHO.uFacho.value, sobe = new T.Vector3(), ate = new T.Vector3();
        for (const tipo of ['lanchonete', 'oficina']) {
          const pr = E.paradas.find(q => q.tipo === tipo), q = E.pontoEm(pr.s), n = Math.hypot(pr.x - q.x, pr.z - q.z), ux = (pr.x - q.x) / n, uz = (pr.z - q.z) / n;
          const X = pr.x - ux * 14, Z = pr.z - uz * 14, g = Math.atan2(-uz, ux);
          const poeAli = () => { b.position.set(X, G.heightAt(X, Z) + 0.75, Z); b.quaternion.set(0, Math.sin(g / 2), 0, Math.cos(g / 2)); b.velocity.setZero(); b.angularVelocity.setZero(); b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion); };
          G.Car.wake(v); poeAli();
          if (!G.state.driving) { window.QA.reset(X - uz * 2.4, Z + ux * 2.4); window.QA.tick(20); G.tryToggleCar(); window.QA.tick(70); }
          poeAli(); window.QA.tick(2);
          const fx = X + ux * v.cfg.half[0], fz = Z + uz * v.cfg.half[0], y = b.position.y, parede = G.Structures.rayHit(new T.Vector3(fx, y, fz), new T.Vector3(ux, 0, uz), 55);
          /* o chão a d metros do para-choque que se vê de 1 m acima dele (nada entre o olho e ele), e se a luz o alcança */
          const ponto = d => { const x = fx + ux * d, z = fz + uz * d, h = G.heightAt(x, z) + 0.06; sobe.set(x, h + 1, z); ate.set(x, h, z);
            return { x, h, z, aberto: !G.Structures.segBlocked(sobe, ate), escondido: G.Structures.segBlocked(new T.Vector3(fx, y, fz), ate.set(x, h + 0.15, z)) }; };
          const luz = ({ x, h, z }) => { const com = luzEm([x + 0.1, h + 1, z], [x, h, z]), era = U.map(u => ({ x: u.x, y: u.y, z: u.z, w: u.w })); U.forEach(u => { u.z = u.w = 0; }); const sem = luzEm([x + 0.1, h + 1, z], [x, h, z]); U.forEach((u, i) => Object.assign(u, era[i])); return com - sem; };
          const frente = ponto(8), atras = [];   // o pátio diante da fachada, que é aberta (vitrine, portão) a 15 m
          for (let d = parede + 3; d < 50 && atras.length < 4; d += 1.5) { const p = ponto(d); if (p.aberto && p.escondido) atras.push(p); }
          o[tipo] = { dentro: G.state.driving && G.Car.atual === v, parede, frente: frente.aberto && !frente.escondido ? luz(frente) : null, atras: atras.map(luz), onde: atras.map(p => Math.round(Math.hypot(p.x - fx, p.z - fz))) };
        }
        /* o tabuleiro da ponte é piso, não parede: o relevo debaixo dele é o fundo do lago, e a reta que segue o relevo entrava
           no tabuleiro. No meio da faixa, as duas direções do meio do leque não chegam ao guarda-corpo em 55 m */
        const P = E.ponte, AT = F.UNIFORMS_DO_FACHO.uFachoAte.value[0];
        o.ponte = [];
        for (const [x0, s] of [[-108, 1], [-96, 1], [-84, 1], [-72, 1], [-28, -1], [-40, -1], [-52, -1], [-64, -1]]) {
          const yb = G.groundAt(x0, P.z, 50) + 0.75;
          b.position.set(x0, yb, P.z); b.quaternion.set(0, s > 0 ? 0 : 1, 0, s > 0 ? 1 : 0); b.velocity.setZero(); b.angularVelocity.setZero(); b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
          window.QA.tick(2);
          o.ponte.push({ x: x0, sentido: s, dentro: G.state.driving && G.Car.atual === v, meio: [AT.y, AT.z].map(t => +t.toFixed(1)) });
        }
        G.tryToggleCar(); window.QA.tick(40);
        return o;
      };
      const vivasNoite = vivas(), programas = R.info.programs.filter(q => /vLamp/.test(R.getContext().getShaderSource(q.fragmentShader) || '')).length;
      const farolNoite = farois(), farolParede = paredes();
      hora(0.5); const vivasDia = vivas(), farolDia = farois();   // o farol por último: ele tira o carro do pátio
      const luzes = []; scene.traverse(o => { if (o.isLight && o.visible) luzes.push(o.type); });
      return { dia, noite, farolNoite, farolParede, farolDia, vivasNoite, vivasDia, programas, malhas: malhas.map(m => m.name), luzes: luzes.length };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('debaixo da cobertura e dentro da loja se enxerga', t => {
    t.diagnostic(JSON.stringify(r.noite));
    assert.ok(r.malhas.includes('pistaMesh') && r.malhas.includes('estruturas') && r.malhas.includes('recheio'), r.malhas.join());
    assert.ok(r.noite.chao.com > 5 * r.noite.chao.sem, `asfalto: ${r.noite.chao.sem.toFixed(4)} → ${r.noite.chao.com.toFixed(4)}`);
    assert.ok(r.noite.teto.lampada > 0.02, `teto: ${r.noite.teto.lampada.toFixed(4)}`);
    assert.ok(r.noite.paredeDaLoja.com > 5 * r.noite.paredeDaLoja.sem, `parede da loja: ${r.noite.paredeDaLoja.sem.toFixed(4)} → ${r.noite.paredeDaLoja.com.toFixed(4)}`);
  });
  it('o chão batido, que é o relevo, recebe a luz do poste do celeiro', () => {
    assert.ok(r.noite.terreiro.com > 2 * r.noite.terreiro.sem, `debaixo do poste: ${r.noite.terreiro.sem.toFixed(4)} → ${r.noite.terreiro.com.toFixed(4)}`);
    assert.ok(r.noite.terreiroLonge.lampada < 0.2 * r.noite.terreiro.lampada, `longe dele: ${r.noite.terreiroLonge.lampada.toFixed(4)}`);
  });
  it('a luz não passa da parede nem chega ao pátio de longe', () => {
    for (const k of ['fora', 'costas']) assert.ok(r.noite[k].lampada < 0.1 * r.noite.paredeDaLoja.lampada, `${k}: ${r.noite[k].lampada.toFixed(4)}`);
  });
  it('carro, pessoa e arma recebem a luz do pátio; longe dela, não', t => {
    t.diagnostic(JSON.stringify({ noite: r.vivasNoite, dia: r.vivasDia, programas: r.programas }));
    const { carro, longe, arma, gente } = r.vivasNoite;
    assert.ok(carro.com > 2 * carro.sem, `carro: ${carro.sem.toFixed(4)} → ${carro.com.toFixed(4)}`);
    for (const [k, v] of [['arma', arma], ['pessoa', gente]]) assert.ok(v.pixels > 5 && v.com > 1.5 * v.sem, `${k}: ${JSON.stringify(v)}`);
    assert.ok(Math.abs(longe.com - longe.sem) < 0.1 * (carro.com - carro.sem), `a 30 m: ${longe.sem.toFixed(4)} → ${longe.com.toFixed(4)}`);
  });
  /* antes o farol era só o clarão da arma emprestado, a 4 m do para-choque: a 28 m o asfalto era preto */
  it('o farol mostra a pista à frente, o de quem dirige e o dos outros; carro vazio e de dia, nada', t => {
    t.diagnostic(JSON.stringify([r.farolNoite, r.farolDia]));
    const { dentro, eu, outro, vazio } = r.farolNoite;
    assert.ok(dentro && r.farolDia.dentro, 'cenário: não entrou no carro');
    for (const [k, q] of [['o meu', eu], ['o de outro', outro]]) {
      assert.ok(q.perto > 2 * q.sem && q.longe > q.sem, `${k}: a 28 m somou ${q.longe.toFixed(4)} a ${q.sem.toFixed(4)}`);
      assert.ok(q.atras < 0.05 * q.longe && q.lado < 0.2 * q.longe, `${k} vaza: atrás ${q.atras.toFixed(4)}, de lado ${q.lado.toFixed(4)}`);
    }
    const { longe } = r.farolNoite;
    assert.ok(longe.cem > 0.5 * outro.perto && longe.borda < 0.15 * longe.cem, `a 2 m do LONGE_M o facho de outro ainda está ${(longe.borda / longe.cem * 100).toFixed(0)} % aceso (a 100 m: ${longe.cem.toFixed(4)}): some de uma vez`);
    assert.equal(vazio.vivos, 0, 'carro vazio de farol aceso');
    assert.equal(r.farolDia.eu.vivos, 0, 'farol aceso de dia');
  });
  /* o facho é desenhado no chão: de frente para a lanchonete, metade dele ia parar no relevo atrás da construção (visto de cima, do helicóptero) */
  it('o farol não passa da parede', t => {
    t.diagnostic(JSON.stringify(r.farolParede));
    const { ponte, ...lugares } = r.farolParede;
    for (const q of ponte) assert.ok(q.dentro && q.meio.every(t => t >= 55), `na ponte, em x = ${q.x} (sentido ${q.sentido}), o meio do facho para a ${q.meio.join(' e ')} m`);
    for (const [k, q] of Object.entries(lugares)) {
      assert.ok(q.dentro && q.parede > 6 && q.parede < 30 && q.frente !== null && q.atras.length >= 2, `cenário (${k}): ${JSON.stringify(q)}`);
      assert.ok(q.frente > 0.02, `${k}: o chão diante da parede não acendeu (${q.frente.toFixed(4)})`);
      for (const [i, a] of q.atras.entries()) assert.ok(a < 0.05 * q.frente, `${k}: a ${q.onde[i]} m, atrás da parede (a ${q.parede.toFixed(1)} m), o chão recebeu ${(a / q.frente * 100).toFixed(0)} % do que a frente recebe`);
    }
  });
  it('de dia ela não soma nada', () => {
    for (const [k, v] of Object.entries(r.dia)) assert.ok(Math.abs(v.lampada) < 0.002, `${k}: ${v.lampada}`);
    for (const [k, v] of Object.entries(r.vivasDia).filter(e => e[1].com !== undefined)) assert.ok(Math.abs(v.com - v.sem) < 0.002, `${k}: ${v.com - v.sem}`);
  });
});
