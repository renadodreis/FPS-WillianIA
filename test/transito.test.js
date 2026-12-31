/* ================================================================
   O TRÂNSITO DA ESTRADA (js/transito.js) no jogo solo, no navegador.

   ÂNCORAS: o corpo do carro na física e o do jogador; a faixa sai do eixo desenhado
   (`Estrada.pontoEm`); "à vista" é conferido com o relevo e as paredes amostrados a
   cada metro, não com a visada que o trânsito usa.
   REINJEÇÕES (cada uma derruba o caso dela): sem a gente na lista do que está na
   faixa, atropela; `visto` sempre falso, some na cara do jogador; `tomar` que não
   solta, dois motoristas no mesmo carro; `ativo` ignorado, roda na partida online; `barreira` que devolve nulo, fura a madeira.
   Porta 29889.
   ================================================================ */
'use strict';
/* global D */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('Trânsito da estrada', { skip: !CHROME && 'Chrome não encontrado', timeout: 170000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 29889, online: false, transito: true });
    await h.play(async () => {
      const { G, MP } = window.QA, E = G.Estrada, P = MP.player, Tr = G.Transito; await G.Car.ready;
      MP.renderer.setAnimationLoop(null); P.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null;
      for (const e of G.Enemies.list) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; if (e.group) e.group.visible = false; }
      window.D = {
        G, MP, E, P, Tr, buz: 0,
        /* a `lado` metros do eixo, no ponto s; olhando para o horizonte ou para `olha` */
        por(s, lado) { const q = E.pontoEm(s); window.QA.reset(q.x - q.tz * lado, q.z + q.tx * lado); return q; },
        olhar(x, z) { MP.camera.lookAt(x, MP.camera.position.y, z); MP.camera.updateMatrixWorld(true); },
        carro() { while (Tr.rodando.length) { Tr.ligado = false; Tr.ligado = true; } for (let i = 0; i < 2700 && !Tr.rodando.length; i++) window.QA.tick(1); return Tr.rodando[0]; },
        longe: c => Math.hypot(c.v.chassisBody.position.x - P.pos.x, c.v.chassisBody.position.z - P.pos.z),
        vel: c => c.v.chassisBody.velocity.length(),
        /* reta amostrada: relevo e parede entre o olho e o teto do carro */
        aVista(p) {
          const o = MP.camera.position, f = MP.camera.getWorldDirection(new MP.THREE.Vector3()), x = p.x - o.x, y = p.y + 1 - o.y, z = p.z - o.z, d = Math.hypot(x, y, z);
          if (d > 400 || (x * f.x + y * f.y + z * f.z) / d < 0.62) return false;      // fora da tela (52° do centro)
          for (let i = 2; i < d - 3; i++) { const a = o.x + x * i / d, b = o.y + y * i / d, c = o.z + z * i / d; if (b < MP.heightAt(a, c) || G.Structures.walls.some(w => a > w.x0 && a < w.x1 && c > w.z0 && c < w.z1 && b > w.y0 && b < w.y1)) return false; }
          return true;
        },
      };
      const S = MP.SFX, b = S.buzinaRemota; S.buzinaRemota = function (...a) { D.buz++; return b.apply(this, a); };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('com o jogador na faixa, para antes dele, buzina, e segue quando ele sai', async () => {
    const r = await h.play(() => {
      const q = D.por(1500, 6); void q; const c = D.carro(); if (!c) return { nada: 1 };
      const s0 = 1500, a = D.E.pontoEm(s0), x = a.x - a.tz * c.dir * 1.9, z = a.z + a.tx * c.dir * 1.9;
      D.buz = 0; let min = 1e9, parado = 0, vmax = 0;
      for (let i = 0; i < 60 * 45 && parado < 240; i++) { D.P.pos.set(x, D.MP.groundAt(x, z, a.y + 1), z); D.P.vel.set(0, 0, 0); window.QA.tick(1); if (!D.Tr.rodando.includes(c)) return { sumiu: i }; min = Math.min(min, D.longe(c)); vmax = Math.max(vmax, D.vel(c)); if (D.vel(c) < 0.3) parado++; }
      const buz = D.buz, de = c.v.chassisBody.position.clone();
      D.por(1500, 12); for (let i = 0; i < 300; i++) window.QA.tick(1);
      return { min, parado, vmax, buz, seguiu: de.distanceTo(c.v.chassisBody.position), motorista: D.Tr.ocupados.size };
    });
    assert.ok(!r.nada && !r.sumiu, JSON.stringify(r));
    assert.ok(r.vmax > 8 && r.parado >= 240, `não parou: ${JSON.stringify(r)}`);
    assert.ok(r.min > 2.8 && r.min < 9, `parou a ${r.min.toFixed(1)} m do jogador`);   // 2,7 = meio caminhão
    assert.ok(r.buz > 15, `buzinou ${r.buz} quadros`);
    assert.ok(r.seguiu > 25, `com a pista livre andou só ${r.seguiu.toFixed(1)} m em 5 s`);
  });

  it('andando não se toma; parado, o motorista desce correndo e o carro é do jogador', async () => {
    const r = await h.play(() => {
      D.por(2400, 6); const c = D.carro(); if (!c) return { nada: 1 };
      const a = D.E.pontoEm(2400), v = c.v, b = v.chassisBody; let andando = null;
      for (let i = 0; i < 2700; i++) {
        window.QA.tick(1); if (!D.Tr.rodando.includes(c)) return { sumiu: i };
        if (andando === null && D.longe(c) < 60 && D.vel(c) > 6) { const p = D.P.pos.clone(); D.P.pos.set(b.position.x, b.position.y, b.position.z); D.G.tryToggleCar(); andando = D.G.state.driving; D.P.pos.copy(p); }
        const x = a.x - a.tz * c.dir * 1.9, z = a.z + a.tx * c.dir * 1.9; D.P.pos.set(x, D.MP.groundAt(x, z, a.y + 1), z);
        if (andando !== null && D.vel(c) < 0.2 && D.longe(c) < 12) break;
      }
      const antes = D.G.Civis.list.filter(g => g.alive && Math.hypot(g.group.position.x - b.position.x, g.group.position.z - b.position.z) < 12).length;
      const f = new D.MP.THREE.Vector3(0, 0, 1).applyQuaternion(v.group.quaternion);
      D.P.pos.set(b.position.x + f.x * 2.2, D.P.pos.y, b.position.z + f.z * 2.2); D.G.tryToggleCar();
      const meu = D.G.state.driving && D.G.Car.atual === v, g = D.G.Civis.list.find(g => g.emprestado), desceu = g && Math.hypot(g.group.position.x - b.position.x, g.group.position.z - b.position.z);
      for (let i = 0; i < 180; i++) window.QA.tick(1);
      const correu = g && Math.hypot(g.group.position.x - b.position.x, g.group.position.z - b.position.z), dois = D.Tr.ocupados.size && D.Tr.rodando.some(o => o.v === v);
      D.G.keys.KeyW = true; const de = b.position.clone(); for (let i = 0; i < 120; i++) window.QA.tick(1); D.G.keys.KeyW = false;
      const andei = de.distanceTo(b.position); for (let i = 0; i < 300 && D.vel(c) > 0.5; i++) { D.G.keys.Space = true; window.QA.tick(1); } D.G.keys.Space = false; D.G.tryToggleCar(); window.QA.tick(5);
      return { andando, antes, meu, desceu, correu, dois, andei };
    });
    assert.ok(!r.nada && !r.sumiu, JSON.stringify(r));
    assert.equal(r.andando, false, 'entrou no carro andando');
    assert.ok(r.meu, 'parado, o jogador não entrou');
    assert.ok(r.desceu < 4 && r.correu > 7, `o motorista: ${JSON.stringify(r)}`);
    assert.ok(!r.dois && r.andei > 4, `o carro ainda é do outro: ${JSON.stringify(r)}`);
  });

  it('madeira do bloqueio: para bem antes, encostado, e segue quando ela quebra', async () => {
    const r = await h.play(() => {
      D.por(600, 12); const c = D.carro(); if (!c) return { nada: 1 };
      const M = D.G.Eventos.cena.barreira, b = c.v.chassisBody.position, era = { ...M }, s = c.q.s + c.dir * 90, a = D.E.pontoEm(s);
      /* na faixa de quem vem, como o evento a arma */
      M.on = true; M.quebrou = 0; M.x = a.x - a.tz * c.dir * 2.4; M.z = a.z + a.tx * c.dir * 2.4; M.y = D.MP.heightAt(M.x, M.z);
      let min = 1e9, parado = 0;
      for (let i = 0; i < 1500 && parado < 120; i++) { M.on = true; M.quebrou = 0; window.QA.tick(1);   /* sem evento o jogo a desarma */
        if (!D.Tr.rodando.includes(c)) { Object.assign(M, era); return { sumiu: i }; } min = Math.min(min, Math.hypot(b.x - M.x, b.z - M.z)); if (D.vel(c) < 0.3) parado++; }
      const q = D.E.pontoEm(c.q.s), lado = (-(b.x - q.x) * q.tz + (b.z - q.z) * q.tx) * c.dir, de = b.clone();
      M.quebrou = 1e-3; M.on = false; for (let i = 0; i < 360; i++) window.QA.tick(1);
      Object.assign(M, era);
      return { min, parado, lado, seguiu: de.distanceTo(b) };
    });
    assert.ok(!r.nada && !r.sumiu, JSON.stringify(r));
    assert.ok(r.parado >= 120 && r.min > 20, `diante da madeira: ${JSON.stringify(r)}`);
    assert.ok(r.lado > 3.2 && r.lado < 5.6, `parou a ${r.lado.toFixed(1)} m do eixo: a faixa ficou fechada`);
    assert.ok(r.seguiu > 25, `com a pista livre andou só ${r.seguiu.toFixed(1)} m em 6 s`);
  });

  it('tiro perto: acelera; lataria em fogo: o motorista desce', async () => {
    const r = await h.play(() => {
      D.por(600, 9); const c = D.carro(); if (!c) return { nada: 1 };
      /* numa reta: na curva ele freia, com tiro ou sem */
      const reta = () => { for (let d = 0; d < 170; d += 10) if (Math.abs(D.E.pontoEm(c.q.s + c.dir * d).curva) > 1 / 250) return false; return true; };
      for (let i = 0; i < 2400 && D.Tr.rodando.includes(c) && (i < 240 || !reta() || D.vel(c) < 7); i++) { if (i > 240 && D.longe(c) > 120) { const p = c.v.chassisBody.position; D.P.pos.set(p.x + 60, D.MP.heightAt(p.x + 60, p.z + 60), p.z + 60); } window.QA.tick(1); }
      const calmo = c.cmd.gas !== undefined && D.vel(c), i0 = D.Tr.rodando.includes(c), p = c.v.chassisBody.position;
      D.G.Transito.rodando[0].pressa = -99;
      /* o tiro: do jogador, a 20 m dele */
      { const a = D.E.pontoEm(c.q.s), x = p.x + a.tz * c.dir * 20, z = p.z - a.tx * c.dir * 20; D.P.pos.set(x, D.MP.heightAt(x, z), z); } D.G.unlockWeapon(0); D.G.switchWeapon(0); D.MP.camera.lookAt(D.P.pos.x, 900, D.P.pos.z + 1);
      for (let i = 0; i < 40; i++) window.QA.tick(1); D.G.mouse.shooting = D.G.mouse.clicked = true; for (let i = 0; i < 4; i++) window.QA.tick(1); D.G.mouse.shooting = false;
      let vmax = 0; for (let i = 0; i < 300; i++) { window.QA.tick(1); vmax = Math.max(vmax, D.vel(c)); }
      const it = D.G.Veiculos.itens.find(i => i.ref === c.v), antes = D.G.Civis.list.filter(g => g.emprestado).length;
      D.G.Veiculos.aplicarVida(it.id, 0); D.G.Veiculos.queimar(it.id); window.QA.tick(3);
      return { i0, calmo, vmax, solto: !D.Tr.rodando.includes(c), desceram: D.G.Civis.list.filter(g => g.emprestado).length - antes };
    });
    assert.ok(!r.nada && r.i0, JSON.stringify(r));
    assert.ok(r.vmax > r.calmo * 1.25, `com tiro foi de ${r.calmo.toFixed(1)} a ${r.vmax.toFixed(1)} m/s`);
    assert.ok(r.solto && r.desceram === 1, `em chamas: ${JSON.stringify(r)}`);
  });

  it('nasce e some fora da vista, e na partida online a frota está na vaga', async () => {
    const r = await h.play(() => {
      const casas = new Map([...D.Tr.casas].map(([v, c]) => [v, { x: c.x, z: c.z }])), o = { nasceu: 0, sumiu: 0, aVista: [], fora: 0, quadros: 0 }; let antes = new Map();
      for (let k = 0; k < 3 || (k < 7 && (o.nasceu < 4 || !o.sumiu)); k++) {   // quantos nascem em 40 s varia; o que se cobra é onde
        const q = D.por(3000 + k * 330, 7); let giro = 0;
        for (let i = 0; i < 60 * 40; i++) {
          if (i % 90 === 0) { giro += 1.3; D.olhar(q.x + Math.cos(giro) * 50, q.z + Math.sin(giro) * 50); }
          window.QA.tick(1);
          const agora = new Map(D.Tr.rodando.map(c => [c, c.v.chassisBody.position.clone()]));
          for (const [c, p] of agora) if (!antes.has(c)) { o.nasceu++; if (i > 2 && D.aVista(p)) o.aVista.push(['nasceu', D.longe(c).toFixed(0)]); }
          for (const [c, p] of antes) if (!agora.has(c)) {
            const la = c.v.chassisBody.position, foi = Math.hypot(la.x - p.x, la.z - p.z) > 5;   // largado pelo motorista, o carro continua ali: não sumiu
            if (foi) o.sumiu++;
            if (foi && i > 2 && D.aVista(p)) o.aVista.push(['sumiu', Math.hypot(p.x - D.P.pos.x, p.z - D.P.pos.z).toFixed(0), 'câmera', ...D.MP.camera.position.toArray().map(Math.round), 'carro', ...p.toArray().map(Math.round), 'da pista', c.q.d.toFixed(1)]);
          }
          for (const c of D.Tr.rodando) { o.quadros++; const a = D.E.pontoEm(c.q.s), p = c.v.chassisBody.position, lado = (-(p.x - a.x) * a.tz + (p.z - a.z) * a.tx) * c.dir; if (Math.abs(lado - 1.9) > 1.8) o.fora++; }
          antes = agora;
        }
      }
      window.__BR_active = true; window.QA.tick(30);
      o.online = D.Tr.rodando.length; o.longeDaVaga = [...casas].filter(([v, c]) => !v.destruido && D.Tr.casas.has(v) && v.piloto && Math.hypot(v.chassisBody.position.x - c.x, v.chassisBody.position.z - c.z) > 2).length;
      window.__BR_active = false;
      return o;
    });
    assert.ok(r.nasceu >= 4 && r.sumiu >= 1, `cenário: ${JSON.stringify(r)}`);
    assert.deepEqual(r.aVista, [], 'carro apareceu ou sumiu na cara do jogador');
    assert.ok(r.fora / r.quadros < 0.01, `fora da faixa em ${r.fora} de ${r.quadros} quadros`);
    assert.equal(r.online + r.longeDaVaga, 0, 'na partida online o trânsito tem de parar');
  });
});
