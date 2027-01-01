/* ================================================================
   O MOTORISTA QUE O JOGADOR FAZ PARAR, no jogo solo de verdade (js/confronto.js
   no laço do game.js: `QA.tick` roda o quadro inteiro, nada de update à mão).

   ÂNCORAS: o raio da roda e a velocidade do corpo na física; o tiro sai pelo
   `fire()` do jogo (gatilho e mira da câmera) e a batida pelo carro do jogador
   empurrado pela física; "é alvo" é a cruz VERMELHA na tela (a classe do
   #crosshair); os pontos são o número do placar; o PROCURADO é o nível dele;
   o primeiro disparo do motorista é o SOM do tiro inimigo (SFX.enemyShot) saindo
   de perto dele.
   REINJEÇÕES (cada uma derruba o caso dela): sem `Veiculos.aoBala` ligado, o pneu
   não murcha e o carro segue; `W.radius` intocado, a roda cheia; sem o `c.parar`
   em js/transito.js, o carro não para; `e.enabled = false` no armado, a cruz não
   fica vermelha; `procurado.abateu` em toda morte, a defesa acende o PROCURADO;
   sem `Confronto.recomecar` no resetarPartida, o pneu continua furado e o armado
   de pé depois do VOLTAR AO MENU; `c.aponta` sem o teste do raio, aponta para o
   lado e ele para; sem o limiar de batida, o encosto de leve faz descer.
   Regra pura e centenas de encontros: test/motoristas. Porta 29941.
   ================================================================ */
'use strict';
/* global D */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME } = require('./helpers/harness');
const { palcoDoTransito } = require('./helpers/transito-pagina');

describe('O motorista que reage, no jogo', { skip: !CHROME && 'Chrome não encontrado', timeout: 420000 }, () => {
  let h;
  before(async () => {
    h = await palcoDoTransito(29941);
    await h.play(() => {
      const { G, MP } = D, QA = window.QA, T = MP.THREE;
      D.tiros = []; const s = MP.SFX, es = s.enemyShot; s.enemyShot = function (p, ...a) { D.tiros.push({ t: G.state.gameTime, x: p.x, z: p.z }); return es.call(this, p, ...a); };
      D.mirou = []; const ea = s.enemyAim; s.enemyAim = function (p, ...a) { D.mirou.push({ t: G.state.gameTime, x: p.x, z: p.z }); return ea ? ea.call(this, p, ...a) : undefined; };
      /* um carro andando, e o jogador a `lado` m do lado dele e `frente` m à frente */
      D.novo = (perfil = null, lado = 9, frente = 14) => {
        D.por(1500, 6); const c = D.carro(); if (!c) return null;
        for (let i = 0; i < 200; i++) QA.tick(1);
        if (perfil) c.perfil = perfil;
        const b = c.v.chassisBody, w = new T.Vector3(1, 0, 0).applyQuaternion(b.quaternion).setY(0).normalize();
        QA.reset(b.position.x - w.z * lado + w.x * frente, b.position.z + w.x * lado + w.z * frente); MP.player.invulnUntil = 1e12;
        G.switchWeapon(0); QA.tick(30);
        return c;
      };
      D.atirar = (x, y, z) => { QA.aimAt(x, y, z); G.gun.mag = 30; G.gun.reloading = false; G.gun.lastShot = -99; G.mouse.clicked = G.mouse.shooting = true; QA.tick(1); G.mouse.clicked = G.mouse.shooting = false; };
      D.rodaPerto = c => { let best = null, bd = 1e9, k = -1; c.v.vehicle.wheelInfos.forEach((wi, i) => { const p = wi.worldTransform.position, d = Math.hypot(p.x - MP.player.pos.x, p.z - MP.player.pos.z); if (d < bd) { bd = d; best = p; k = i; } }); return { p: best, d: bd, i: k }; };
      /* fura o pneu quando a roda do lado do jogador passa a menos de 11 m */
      D.furar = c => { for (let i = 0; i < 400; i++) { const r = D.rodaPerto(c); if (r.d < 11) { const raio = c.v.vehicle.wheelInfos[r.i].radius; D.atirar(r.p.x, r.p.y, r.p.z); return { roda: r.i, raio, depois: c.v.vehicle.wheelInfos[r.i].radius, zona: G.Confronto.estado.zona }; } QA.tick(1); } return null; };
      D.limpo = () => { for (const e of G.Enemies.list) if (e !== G.Confronto.e) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; if (e.group) e.group.visible = false; } };
      D.deNovo = () => { G.restartMatch(); D.limpo(); MP.player.invulnUntil = 1e12; QA.tick(2); };
      D.naCena = o => { for (; o; o = o.parent) if (o === MP.scene) return true; return false; };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('o tiro no pneu: a roda murcha, o carro manca até parar com o pisca-alerta, e o motorista desce', async () => {
    const r = await h.play(() => {
      const c = D.novo('medroso'); if (!c) return { nada: 1 };
      const f = D.furar(c); if (!f) return { semTiro: 1 };
      const v0 = D.vel(c), t0 = D.G.state.gameTime; let parouEm = null, v1 = null;
      for (let i = 0; i < 60 * 9 && D.Tr.rodando.includes(c); i++) { window.QA.tick(1); if (i === 60) v1 = D.vel(c); }
      if (!D.Tr.rodando.includes(c)) parouEm = D.G.state.gameTime - t0;
      return { ...f, v0, v1, parouEm, vFim: D.vel(c), alerta: !!c.v.alerta, ultima: D.G.Confronto.estado.ultima, civis: D.G.Civis.estado().filter(s => s === 'FOGE' || s === 'RENDE' || s === 'XINGA').length + (D.G.Confronto.fase === 'GUARDADO' ? 0 : 1) };   // o medroso desce armado em 9 %: também é descer
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.zona, 'pneu', `o tiro pegou em ${r.zona}`);
    assert.ok(r.depois < r.raio * 0.7, `a roda não murchou: ${r.raio} → ${r.depois}`);
    assert.ok(r.v0 > 4, `o carro não andava: ${r.v0}`);
    assert.ok(r.parouEm !== null && r.parouEm < 7, `não parou em 9 s (${r.parouEm})`);
    assert.ok(r.vFim < 0.8 && r.alerta, `parado ${r.vFim} m/s, alerta ${r.alerta}`);
    assert.equal(r.ultima && r.ultima.motivo, 'pneu');
    assert.ok(r.civis >= 1, 'ninguém desceu do carro');
  });

  it('armado: desce, grita antes do primeiro tiro, fica atrás do carro, é alvo, e matá-lo em defesa não acende o PROCURADO', async () => {
    const r = await h.play(() => {
      const { G, MP } = D, QA = window.QA, K = G.Confronto;
      let c = null, tent = 0;
      for (; tent < 8; tent++) {
        D.deNovo(); c = D.novo('valente'); if (!c) return { nada: 1 };
        D.furar(c);
        for (let i = 0; i < 60 * 9 && D.Tr.rodando.includes(c); i++) QA.tick(1);
        if (K.fase !== 'GUARDADO') break;
      }
      if (K.fase === 'GUARDADO') return { nuncaArmou: tent };
      const e = K.e, t0 = G.state.gameTime, car = c.v.chassisBody.position;
      D.tiros.length = 0; D.mirou.length = 0;
      const out = { tent, fases: [K.fase], visivel: e.group.visible && D.naCena(e.group), atras: 0, amostras: 0, primeiroTiro: null, mirouAntes: null };
      for (let i = 0; i < 60 * 12; i++) {
        QA.tick(1);
        if (out.fases[out.fases.length - 1] !== K.fase) out.fases.push(K.fase);
        const meu = D.tiros.find(q => Math.hypot(q.x - e.group.position.x, q.z - e.group.position.z) < 3);
        if (meu && out.primeiroTiro === null) { out.primeiroTiro = meu.t - t0; out.mirouAntes = D.mirou.some(q => q.t <= meu.t && Math.hypot(q.x - e.group.position.x, q.z - e.group.position.z) < 3); }
        if (K.fase === 'BRIGA') {
          /* o carro entre os dois: mais longe do jogador que o carro, e o carro perto da reta jogador → motorista */
          const P = MP.player.pos, p = e.group.position, dx = p.x - P.x, dz = p.z - P.z, L = Math.hypot(dx, dz), u = ((car.x - P.x) * dx + (car.z - P.z) * dz) / L;
          const fora = Math.abs((car.x - P.x) * dz - (car.z - P.z) * dx) / L;
          out.amostras++; if (u > 0 && u < L && fora < 2.2) out.atras++;
        }
        if (out.primeiroTiro !== null && i > 60 * 8) break;
      }
      out.longeDoCarro = Math.hypot(e.group.position.x - car.x, e.group.position.z - car.z);
      /* a cruz na tela: mirando na cabeça dele quando ele se levanta de trás da lataria para atirar, fica vermelha
         (agachado atrás do carro, não: a lataria o tapa — js/oclusao.js) */
      const p = e.group.position, cruz = () => document.getElementById('crosshair').classList.contains('inimigo');
      out.cruz = false; out.cruzAgachado = 0;
      for (let i = 0; i < 60 * 8 && !out.cruz; i++) {
        const ag = e.corpo.pose.agacha; QA.aimAt(p.x, p.y + (ag < 0.15 ? 1.5 : 0.95), p.z); QA.tick(1);
        if (ag < 0.15) out.cruz = cruz(); else if (cruz()) out.cruzAgachado++;
      }
      /* em defesa: vida baixa e um tiro no peito */
      const placar = +document.getElementById('scoreVal').textContent, itens = G.Pickups.actives ? G.Pickups.actives().length : -1;
      e.health = 1; for (let k = 0; k < 20 && e.alive; k++) { D.atirar(p.x, p.y + 1.2, p.z); QA.tick(8); }
      out.morreu = !e.alive; out.procurado = G.Procurado.nivel; out.pontos = +document.getElementById('scoreVal').textContent - placar;
      QA.tick(30); out.itens = (G.Pickups.actives ? G.Pickups.actives().length : -1) - itens; out.fase = K.fase;
      out.armaNaMao = (e.corpo.classe & 16384) !== 0;
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(!r.nuncaArmou && !r.nada, `não desceu armado: ${JSON.stringify(r)}`);
    assert.ok(r.visivel, 'armado e fora da cena');
    assert.ok(r.primeiroTiro !== null && r.primeiroTiro > 2.4, `o primeiro tiro veio ${r.primeiroTiro} s depois de descer`);
    assert.ok(r.mirouAntes, 'atirou sem levantar a arma antes (o aviso)');
    assert.ok(r.amostras > 60 && r.atras / r.amostras > 0.6, `atrás do carro em ${r.atras} de ${r.amostras} quadros`);
    assert.ok(r.longeDoCarro < 4, `saiu de perto do carro: ${r.longeDoCarro.toFixed(1)} m`);
    assert.ok(r.cruz, 'a cruz não ficou vermelha mirando nele');
    assert.ok(r.morreu, 'não morreu');
    assert.equal(r.procurado, 0, 'matar o armado em defesa acendeu o PROCURADO');
    assert.ok(r.pontos > 0 && r.itens >= 1, `pontos ${r.pontos}, itens ${r.itens}`);
    assert.ok(!r.armaNaMao, 'caído, ainda com a arma na mão');
  });

  it('em qualquer carro ele consegue atirar: atrás do caminhão, mais alto que ele, dá a volta até ver o jogador', async () => {
    const r = await h.play(() => {
      const { G, MP } = D, QA = window.QA, K = G.Confronto, a = D.E.pontoEm(1500), out = {};
      for (const nome of ['ESPORTIVO GT', 'BUGGY', 'CAMINHÃO MILITAR']) for (const lado of [1, -1, 0]) {
        D.deNovo(); D.Tr.ligado = false; D.Tr.ligado = true; D.por(1500, 8);
        const v = G.Car.vehicles.find(q => q.cfg.name === nome && !q.destruido), b = v.chassisBody;
        b.position.set(a.x, MP.groundAt(a.x, a.z, 999) + 0.9, a.z); b.quaternion.setFromAxisAngle(b.position.clone().set(0, 1, 0), Math.atan2(-a.tz, a.tx)); b.velocity.setZero(); b.angularVelocity.setZero();
        for (const k of ['previousPosition', 'interpolatedPosition']) b[k].copy(b.position);
        for (const k of ['previousQuaternion', 'interpolatedQuaternion']) b[k].copy(b.quaternion);
        /* o jogador de um lado, do outro, e de frente para o bico */
        const x = a.x + (lado ? -a.tz * lado * 12 : a.tx * 13), z = a.z + (lado ? a.tx * lado * 12 : a.tz * 13);
        QA.reset(x, z); MP.player.invulnUntil = 1e12; QA.tick(40); G.switchWeapon(0);
        let e = null; for (let i = 0; i < 80 && e !== K.e; i++) { K.recomecar(); e = K.descer(a.x - a.tz * 2, b.position.y, a.z + a.tx * 2, x, z, v, 'pneu', { perfil: 'valente' }); }
        if (e !== K.e) { out[nome + lado] = 'não se armou'; continue; }
        D.tiros.length = 0; const t0 = G.state.gameTime; let tiro = null, longe = 0;
        for (let i = 0; i < 60 * 13 && tiro === null; i++) { QA.tick(1); longe = Math.max(longe, Math.hypot(e.group.position.x - b.position.x, e.group.position.z - b.position.z)); if (D.tiros.length) tiro = D.tiros[0].t - t0; }
        out[nome + lado] = { tiro, longe: +longe.toFixed(1), fase: K.fase, desvio: +K.estado.desvio.toFixed(2) };
      }
      D.deNovo();
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    for (const k in r) assert.ok(r[k].tiro !== null && r[k].tiro > 2.4 && r[k].tiro < 12 && r[k].longe < 5, `${k}: ${JSON.stringify(r[k])}`);
  });

  it('VOLTAR AO MENU e JOGAR DE NOVO guardam o armado e enchem o pneu', async () => {
    const r = await h.play(() => {
      const { G } = D, QA = window.QA, K = G.Confronto;
      let c = null, f = null, tent = 0;
      for (; tent < 8; tent++) { D.deNovo(); c = D.novo('valente'); f = D.furar(c); for (let i = 0; i < 60 * 9 && D.Tr.rodando.includes(c); i++) QA.tick(1); if (K.fase !== 'GUARDADO') break; }
      const antes = { fase: K.fase, raio: c.v.vehicle.wheelInfos[f.roda].radius, vivo: K.e.alive };
      G.voltarAoMenu(); QA.tick(2);
      const menu = { fase: K.fase, vivo: K.e.alive, visivel: K.e.group.visible, raio: c.v.vehicle.wheelInfos[f.roda].radius, cheio: f.raio, rodando: D.Tr.rodando.length };
      D.deNovo();
      return { tent, antes, menu, depois: { fase: K.fase, vivo: K.e.alive } };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.antes.vivo && r.antes.raio < r.menu.cheio * 0.7, `cenário: ${JSON.stringify(r.antes)}`);
    assert.ok(r.menu.fase === 'GUARDADO' && !r.menu.vivo && !r.menu.visivel, `no menu: ${JSON.stringify(r.menu)}`);
    assert.ok(Math.abs(r.menu.raio - r.menu.cheio) < 1e-6, `o pneu continua furado: ${r.menu.raio} de ${r.menu.cheio}`);
    assert.ok(r.depois.fase === 'GUARDADO' && !r.depois.vivo);
  });

  it('a faixa fechada com a arma para o lado: só desce depois de FECHA_S; apontada para a cabine, desce logo', async () => {
    const r = await h.play(() => {
      const { G, MP } = D, QA = window.QA;
      /* o jogador de pé na faixa de quem vem, em s = 1500 (como test/transito), e o carro para diante dele */
      const um = (apontar, mirar = apontar) => {
        D.deNovo(); D.por(1500, 6); const c = D.carro(); if (!c) return { nada: 1 };
        G.switchWeapon(0); MP.player.invulnUntil = 1e12;
        const a = D.E.pontoEm(1500), x = a.x - a.tz * c.dir * 1.9, z = a.z + a.tx * c.dir * 1.9;
        let parouEm = null, motivo = null; const t0 = G.state.gameTime;
        for (let i = 0; i < 60 * 45 && D.Tr.rodando.includes(c); i++) {
          D.P.pos.set(x, MP.groundAt(x, z, a.y + 1), z); D.P.vel.set(0, 0, 0);
          const b = c.v.chassisBody.position;
          if (parouEm === null && D.vel(c) < 0.3 && D.longe(c) < 9) parouEm = G.state.gameTime - t0;
          G.mouse.aiming = mirar && parouEm !== null;
          if (apontar && parouEm !== null) QA.aimAt(b.x, b.y + 0.6, b.z);
          else { const P = MP.player.pos, g = Math.atan2(b.x - P.x, b.z - P.z) + 1.6; QA.aimAt(P.x + Math.sin(g) * 20, P.y + 1.6, P.z + Math.cos(g) * 20); }   // 90° para o lado
          if (c.parar && !motivo) motivo = c.parar;
          QA.tick(1);
        }
        G.mouse.aiming = false;
        return { parouEm, motivo, desceuEm: D.Tr.rodando.includes(c) ? null : G.state.gameTime - t0 };
      };
      return { lado: um(false), cabine: um(true), olhou: um(true, false) };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.lado.parouEm !== null && r.cabine.parouEm !== null, `cenário: o carro não parou diante do jogador ${JSON.stringify(r)}`);
    assert.equal(r.lado.motivo, 'fechado', 'com a arma para o lado, desceu por outro motivo');
    assert.ok(r.lado.desceuEm - r.lado.parouEm > 13, `desceu ${(r.lado.desceuEm - r.lado.parouEm).toFixed(1)} s depois de parar`);
    assert.equal(r.cabine.motivo, 'apontado');
    assert.equal(r.olhou.motivo, 'fechado', 'só olhou para o carro, sem erguer a mira, e ele desceu por arma apontada');
    assert.ok(r.cabine.desceuEm - r.cabine.parouEm < 4, `apontada, desceu ${(r.cabine.desceuEm - r.cabine.parouEm).toFixed(1)} s depois de parar`);
  });

  it('a batida forte do carro do jogador faz descer; encostar devagar, não', async () => {
    const r = await h.play(() => {
      const { G, MP } = D, QA = window.QA, T = MP.THREE, Car = G.Car;
      /* o jogador ao volante de um carro parado da estrada, posto na pista; o trânsito nasce vindo na outra mão */
      const um = (forte) => {
        D.deNovo(); window.QA.tick(2);
        const meu = Car.vehicles.find(v => !v.destruido && v.cfg.name === 'ESPORTIVO GT' && !D.Tr.rodando.some(q => q.v === v));
        if (!meu) return { semCarro: 1 };
        const pb = meu.chassisBody.position; QA.reset(pb.x + 2.5, pb.z); G.tryToggleCar(); QA.tick(2);
        if (!G.state.driving) return { naoEntrou: 1 };
        const mb = Car.atual.chassisBody, pousar = (x, z, q, vx, vz) => {
          mb.position.set(x, MP.groundAt(x, z, 999) + 0.7, z); mb.quaternion.set(q.x, q.y, q.z, q.w); mb.velocity.set(vx, 0, vz); mb.angularVelocity.set(0, 0, 0);
          for (const k of ['previousPosition', 'interpolatedPosition']) if (mb[k]) mb[k].copy(mb.position);
          for (const k of ['previousQuaternion', 'interpolatedQuaternion']) if (mb[k]) mb[k].copy(mb.quaternion);
        };
        const a = D.E.pontoEm(1500); pousar(a.x - a.tz * 9, a.z + a.tx * 9, mb.quaternion, 0, 0); QA.tick(30);
        while (D.Tr.rodando.length) { D.Tr.ligado = false; D.Tr.ligado = true; }
        let c = null; for (let i = 0; i < 2700 && !c; i++) { QA.tick(1); c = D.Tr.rodando[0]; }
        if (!c) return { nada: 1 };
        for (let i = 0; i < 120; i++) QA.tick(1);
        const b = c.v.chassisBody, w = new T.Vector3(1, 0, 0).applyQuaternion(b.quaternion).setY(0).normalize(), V = D.vel(c);
        /* forte: de frente, a 6,5 m e a 8 m/s contra ele; leve: encostado atrás, 2 m/s mais rápido que ele */
        if (forte) { const q = new T.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI)); pousar(b.position.x + w.x * 6.5, b.position.z + w.z * 6.5, q, -w.x * 8, -w.z * 8); }
        else pousar(b.position.x - w.x * 3.95, b.position.z - w.z * 3.95, b.quaternion, w.x * (V + 2), w.z * (V + 2));
        let motivo = null, dvMax = 0, perto = 1e9; const w0 = new T.Vector3().copy(b.velocity);
        for (let i = 0; i < 60 * 8 && D.Tr.rodando.includes(c); i++) {
          QA.tick(1); if (c.parar && !motivo) motivo = c.parar;
          if (i < 90) { dvMax = Math.max(dvMax, Math.hypot(b.velocity.x - w0.x, b.velocity.z - w0.z)); perto = Math.min(perto, Math.hypot(mb.position.x - b.position.x, mb.position.z - b.position.z)); }
          w0.copy(b.velocity);
        }
        const out = { motivo, desceu: !D.Tr.rodando.includes(c) && !!D.G.Confronto.estado.ultima, V, dvMax, perto, ultima: D.G.Confronto.estado.ultima };
        G.tryToggleCar(); QA.tick(2);
        return out;
      };
      return { forte: um(true), leve: um(false) };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(!r.forte.nada && !r.forte.semCarro && !r.forte.naoEntrou, `cenário: ${JSON.stringify(r)}`);
    assert.equal(r.forte.motivo, 'batida');
    assert.ok(r.forte.desceu, 'bateu forte e ele não desceu');
    assert.ok(r.leve.perto < 4.4 && r.leve.dvMax > 0.15, `cenário: o de leve nem encostou (${r.leve.perto.toFixed(2)} m, ${r.leve.dvMax.toFixed(2)} m/s)`);
    assert.notEqual(r.leve.motivo, 'batida', 'encostou de leve e ele desceu por batida');
  });
});
