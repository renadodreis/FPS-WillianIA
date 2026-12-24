/* ================================================================
   NO HEADSET, UM APERTO FAZ UMA COISA — e tudo o que o teclado faz tem lugar.

   O que havia, medido no runtime emulado: o kit no quadril, ao lado do carro,
   curava E entrava no carro; comer e trocar a mira não tinham gesto nenhum; o
   painel do pulso acendia com a mão parada perto do cano; dirigindo não havia
   velocímetro e o volante do buggy não girava.

   ÂNCORAS: o inventário, `driving`/`flying` e a vida (o efeito, não o pulso do
   módulo); a ocular da mira no modelo da arma; os números escritos no canvas; os
   vértices do volante DESENHADO.  Porta 28200.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

describe('um aperto, uma coisa (sessão imersiva)', { skip: !CHROME && 'Chrome não encontrado', timeout: 400000 }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 28200 });
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A, dev = window.__xrEmulado, P = MP.player;
      await G.Car.ready;
      P.invulnUntil = 1e9;
      const mod = await import('/js/xr/xrweapon.js');
      const Y = new T.Vector3(0, 1, 0), mundo = o => { o.updateWorldMatrix(true, false); return o.getWorldPosition(new T.Vector3()); };
      const pouso = G.Heli.group.position.clone();
      window.__pulsos = [];
      const emitir = G.XRTato.emitir;
      G.XRTato.emitir = function (ev, c) { window.__pulsos.push([ev, c && c.mao]); return emitir.apply(this, arguments); };
      window.__escrito = [];
      const ft = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (s) { window.__escrito.push(String(s)); return ft.apply(this, arguments); };
      const V = window.__U = {
        cabeca: () => mundo(MP.camera),
        olhar(p, y) { const q = new T.Quaternion().setFromEuler(new T.Euler(p, y, 0, 'YXZ')); dev.quaternion.set(q.x, q.y, q.z, q.w); },
        /* leva a mão a um ponto do MUNDO em passos, como um braço */
        async mao(lado, alvo, passos = 6) {
          for (let i = 0; i < passos; i++) {
            const f = alvo().sub(mundo(G.XR.punho(lado))).applyQuaternion(G.XR.rig.getWorldQuaternion(new T.Quaternion()).invert());
            const p = dev.controllers[lado].position; p.set(p.x + f.x * 0.8, p.y + f.y * 0.8, p.z + f.z * 0.8);
            await A.espera(70);
          }
          return mundo(G.XR.punho(lado)).distanceTo(alvo());
        },
        zona: nome => () => new T.Vector3().fromArray(mod[nome]).applyAxisAngle(Y, G.yawDaVista()).add(V.cabeca()),
        async descanso() {
          A.solta(); dev.position.set(0, 1.65, 0); V.olhar(0, 0);
          dev.controllers.right.position.set(0.12, 1.40, -0.38); dev.controllers.right.quaternion.set(0, 0, 0, 1);
          dev.controllers.left.position.set(-0.25, 1.25, -0.5); dev.controllers.left.quaternion.set(0, 0, 0, 1);
          await A.espera(250);
        },
        async aperto(ms = 450) { A.botao('left', 'squeeze', 1); await A.espera(ms); A.botao('left', 'squeeze', 0); await A.espera(150); },
        inv: () => ({ kits: G.inventory.medkits, granadas: G.inventory.nades, carne: G.inventory.meat,
          dentro: !!(G.state.driving || G.state.flying), mira: G.WeaponRig.activeSight(G.arsenal[0]).id }),
        encher(vida) { Object.assign(G.inventory, { medkits: 3, nades: 3, meat: 3 }); P.health = vida; P.healPool = 0; P.lastDamageT = G.state.gameTime; },
        longe() { P.pos.set(120, G.groundAt(120, 60, 999), 60); P.vel.set(0, 0, 0); },
        veiculo: n => (n === 'HELI' ? G.Heli.group : G.Car.vehicles.find(v => v.cfg.name === n).group),
        /* em pé, encostado no veículo, com o lado ESQUERDO do corpo para ele */
        async encostar(n) {
          const g = V.veiculo(n);
          if (n === 'HELI') { g.position.copy(pouso); g.rotation.set(0, 0, 0); G.Heli.vel.set(0, 0, 0); }
          const d = n === 'HELI' ? 1.9 : 1.32, x = g.position.x, z = g.position.z;
          const l = new T.Vector3(0, 0, d).applyQuaternion(g.quaternion);
          P.pos.set(x + l.x, G.groundAt(x + l.x, z + l.z, 999), z + l.z); P.vel.set(0, 0, 0);
          V.olhar(0, 0); await A.espera(200);
          const quer = Math.atan2(-(x - P.pos.x), -(z - P.pos.z)) - Math.PI / 2;   // o carro a 90° à esquerda
          V.olhar(0, quer - G.yawDaVista()); await A.espera(300);
        },
        async largar() { A.solta(); if (G.state.driving || G.state.flying) { G.tryToggleCar(); await A.espera(400); } },
      };
      V.longe(); await V.descanso();
    });
  });
  after(async () => { if (h) await h.close(); });

  it('kit e granada ao lado de QUALQUER veículo: gasta o item e não entra', async () => {
    const r = await h.play(async () => {
      const V = window.__U, out = [];
      for (const n of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR', 'HELI']) for (const z of ['QUADRIL_OFF', 'OMBRO_OFF']) {
        await V.descanso(); await V.encostar(n); V.encher(40);
        await V.mao('left', V.zona(z));
        const a = V.inv(), casca = window.__game.XR.punho('left').getWorldPosition(new window.__MP.THREE.Vector3()).distanceTo(V.veiculo(n).position);
        await V.aperto(); const d = V.inv();
        out.push({ n, z, casca: +casca.toFixed(2), kits: a.kits - d.kits, granadas: a.granadas - d.granadas, entrou: d.dentro });
        await V.largar();
      }
      return out;
    });
    for (const c of r) console.log('      ' + JSON.stringify(c));
    /* o alcance do agarre direto: casca + 7,5 cm. Em pé, a lataria dos carros
       segura o corpo a 1,72 m do centro e a mão no quadril não chega; no
       helicóptero chega, e era lá que o kit também embarcava. */
    assert.ok(r.filter(c => c.n === 'HELI' && c.casca < 2.575).length === 2, 'a mão não encostou no helicóptero: nada exercitado');
    for (const c of r) {
      assert.equal(c.entrou, false, `${c.n}: o aperto de ${c.z} também ENTROU no veículo`);
      assert.deepEqual([c.kits, c.granadas], c.z === 'QUADRIL_OFF' ? [1, 0] : [0, 1], `${c.n} / ${c.z}`);
    }
  });

  it('sem nada a fazer no quadril (vida cheia), o mesmo aperto agarra o carro', async () => {
    const r = await h.play(async () => {
      const V = window.__U; await V.descanso(); await V.encostar('BUGGY'); V.encher(100); window.__MP.player.health = window.__MP.player.maxHealth;
      await V.mao('left', V.zona('QUADRIL_OFF')); const a = V.inv(); await V.aperto(); const d = V.inv(); await V.largar(); return { a, d };
    });
    assert.equal(r.d.kits, r.a.kits, 'gastou kit com a vida cheia');
    assert.equal(r.d.dentro, true, 'o agarre do carro sumiu junto com o defeito');
  });

  it('comer: mão na boca com o grip come UMA carne e cura; sem grip, sem carne ou com a vida cheia, nada', async () => {
    const r = await h.play(async () => {
      const V = window.__U, G = window.__game, P = window.__MP.player; V.longe(); await V.descanso(); V.encher(40);
      window.__pulsos.length = 0;
      const boca = () => V.cabeca().add(new window.__MP.THREE.Vector3(0, -0.08, -0.09));   // a boca, contada da cabeça
      await V.mao('left', boca);
      const chegou = window.__pulsos.filter(p => p[0] === 'zona').length;
      await window.__A.espera(300);
      const parado = V.inv(); await V.aperto(700); const comeu = V.inv(), cura = P.healPool + P.health;
      P.health = P.maxHealth; P.healPool = 0; await window.__A.espera(80); await V.aperto(); const cheio = V.inv();
      G.inventory.meat = 0; P.health = 40; await window.__A.espera(80); await V.aperto(); const semCarne = V.inv();
      return { chegou, parado, comeu, cheio, semCarne, cura };
    });
    assert.equal(r.parado.carne, 3, 'a mão parada na boca comeu sozinha');
    assert.equal(r.comeu.carne, 2, `um aperto na boca: carne ${r.comeu.carne}`);
    assert.ok(r.cura > 60, `comeu e não curou (${r.cura})`);
    assert.equal(r.chegou, 1, 'a mão chegou à boca sem o tique que diz "é aqui"');
    assert.equal(r.cheio.carne, 2, 'comeu com a vida cheia');
    assert.deepEqual([r.semCarne.kits, r.semCarne.granadas], [3, 3], 'sem carne, o aperto na boca gastou outra coisa');
  });

  it('trocar a mira: a mão esquerda NELA com o grip; no guarda-mão o grip segue segurando a arma', async () => {
    const r = await h.play(async () => {
      const V = window.__U, G = window.__game, T = window.__MP.THREE, A = window.__A; V.longe(); await V.descanso(); G.switchWeapon(0); await A.espera(700);
      const eye = () => window.__MP.weaponRoot.localToWorld(new T.Vector3().fromArray(G.WeaponRig.activeSight(G.arsenal[0]).eye));
      const ids = [V.inv().mira];
      for (let i = 0; i < 3; i++) { await V.mao('left', eye); await V.aperto(); ids.push(V.inv().mira); }
      const cano = new T.Vector3(...G.canoMundo());
      await V.mao('left', () => mistura(G, T)); function mistura(G, T) {
        const m = new T.Vector3(...G.canoMundo()), p = G.XR.punho('right').getWorldPosition(new T.Vector3()); return p.lerp(m, 0.6); }
      A.botao('left', 'squeeze', 1); await A.espera(400);
      const duas = G.XRArma.duasMaos(), mira = V.inv().mira; A.botao('left', 'squeeze', 0); await A.espera(150);
      return { ids, duas, mira, cano: cano.toArray() };
    });
    console.log('      miras: ' + r.ids.join(' → '));
    assert.equal(new Set(r.ids.slice(0, 3)).size, 3, `três miras no fuzil, e a mão passou por ${r.ids}`);
    assert.equal(r.ids[3], r.ids[0], 'o quarto aperto não deu a volta');
    assert.equal(r.duas, true, 'o grip no guarda-mão deixou de segurar a arma');
    assert.equal(r.mira, r.ids[3], 'segurar a arma trocou a mira');
  });

  it('o painel do pulso: apagado com a mão esperando perto do cano; aceso com o gesto do relógio', async () => {
    const r = await h.play(async () => {
      const V = window.__U, G = window.__game, T = window.__MP.THREE, A = window.__A, dev = window.__xrEmulado, out = {};
      V.longe(); await V.descanso(); V.olhar(-0.12, 0);
      const junto = (x, y) => () => { const m = new T.Vector3(...G.canoMundo()), p = G.XR.punho('right').getWorldPosition(new T.Vector3()); p.lerp(m, 0.5); p.x += x; p.y += y; return p; };
      const girar = (x, y, z) => { const q = new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ')); dev.controllers.left.quaternion.set(q.x, q.y, q.z, q.w); };
      const ler = async () => { await A.espera(500); return { aceso: G.XRHud.pulso.visible, d: +G.XRArma.gripEsquerdo().dApoio.toFixed(2) }; };
      girar(0.5, -0.35, 1.2); await V.mao('left', junto(0, -0.06)); out.noCano = await ler();   // palma para cima, como se segura
      girar(0, 0, 0);
      await V.mao('left', junto(-0.12, -0.02)); out.aoLado = await ler();
      /* o relógio: o dorso (−X) virado para o olho, ali mesmo */
      const olho = V.cabeca().sub(G.XR.punho('left').getWorldPosition(new T.Vector3())).normalize();
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(-1, 0, 0), olho); dev.controllers.left.quaternion.set(q.x, q.y, q.z, q.w);
      await V.mao('left', junto(-0.12, -0.02)); out.relogio = await ler();
      /* longe da arma, erguer a mão continua bastando */
      girar(0, 0, 0); dev.controllers.right.position.set(0.35, 0.95, -0.1); V.olhar(-0.45, 0.25);
      await V.mao('left', () => V.cabeca().add(new T.Vector3(-0.12, -0.22, -0.32))); out.erguida = await ler();
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.noCano.d < 0.2 && r.aoLado.d < 0.24, 'a mão não está perto do cano: nada exercitado');
    assert.equal(r.noCano.aceso, false, 'painel aceso com a mão no guarda-mão');
    assert.equal(r.aoLado.aceso, false, 'painel aceso com a mão parada ao lado do cano');
    assert.equal(r.relogio.aceso, true, 'virar o relógio para o olho não acendeu o painel');
    assert.ok(r.erguida.d > 0.24 && r.erguida.aceso, 'longe da arma, erguer o pulso deixou de acender');
  });

  it('dirigindo e voando há velocímetro à vista, com o número certo; o volante do buggy gira para o lado da curva', async () => {
    const r = await h.play(async () => {
      const V = window.__U, G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A, out = [];
      for (const n of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR', 'HELI']) {
        await V.descanso(); await V.encostar(n); V.olhar(0, 0); G.tryToggleCar(); await A.espera(600);
        const g = V.veiculo(n);
        if (n === 'HELI') { A.botao('right', 'a-button', 1); await A.espera(1200); A.botao('right', 'a-button', 0); }
        let m = null; g.traverse(o => { if (o.name === 'velocimetroDaCabine') m = o; });
        const R = new T.Raycaster(), malhas = []; R.layers.enableAll();
        const alto = (() => { let v = null; g.traverse(o => { if (o.name === 'volanteDoModelo') v = o; }); return v; })();
        const topo = () => { const w = alto.children[0], b = new T.Box3(), p = new T.Vector3();
          w.geometry.computeBoundingBox(); b.copy(w.geometry.boundingBox); const hi = new T.Vector3(0, b.max.y, 0);
          alto.updateWorldMatrix(true, true); p.copy(w.localToWorld(hi)); return g.worldToLocal(p); };
        const reto = alto && topo();
        window.__escrito.length = 0;
        A.stick('left', 0, -1); await A.espera(900); A.stick('left', -0.7, -0.7); await A.espera(900);
        const kmh = n === 'HELI' ? Math.hypot(G.Heli.vel.x, G.Heli.vel.z) * 3.6 : G.Car.speedKmh();
        const lidos = window.__escrito.filter(s => /^\d+$/.test(s)).map(Number), virado = alto && topo();
        let vista = null;
        if (m) {
          g.updateWorldMatrix(true, true); g.traverse(o => { if (o.isMesh && o.visible && !o.material.transparent && visivel(o)) malhas.push(o); });
          const o = V.cabeca(), alvo = m.getWorldPosition(new T.Vector3());
          R.set(o, alvo.sub(o).normalize()); const k = R.intersectObjects(malhas, false)[0]; vista = k && k.object.name;
        }
        function visivel(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }
        const nums = n === 'HELI' ? lidos.filter((_, i) => i % 2 === 0) : lidos;
        out.push({ n, kmh: Math.round(kmh), mostra: nums.slice(-2), vista, fora: !!m && m.visible,
          volante: alto ? { dz: +(virado.z - reto.z).toFixed(3), dy: +(virado.y - reto.y).toFixed(3) } : null });
        await V.largar(); await A.espera(150);
        if (m) out[out.length - 1].depois = m.visible;
      }
      return out;
    });
    for (const c of r) console.log('      ' + JSON.stringify(c));
    for (const c of r) {
      assert.ok(c.kmh > 8, `${c.n} não andou (${c.kmh} km/h)`);
      assert.ok(c.mostra.length, `${c.n}: nenhum número de velocidade foi desenhado no headset`);
      assert.ok(Math.min(...c.mostra.map(x => Math.abs(x - c.kmh))) <= 6, `${c.n}: mostra ${c.mostra}, anda a ${c.kmh}`);
      assert.equal(c.vista, 'velocimetroDaCabine', `${c.n}: olhando para o mostrador, o que se vê é ${c.vista}`);
      assert.equal(c.depois, false, `${c.n}: o mostrador ficou aceso para quem está de fora`);
    }
    const b = r[0].volante;
    assert.ok(b, 'o volante do buggy não gira: é um pedaço da carroceria');
    assert.ok(b.dz < -0.03, `curva para a esquerda, e o alto do aro andou ${b.dz} m para a direita`);
  });

  it('gatilho seco sem reserva AVISA; vida baixa bate na mão, e para quando a vida volta', async () => {
    const r = await h.play(async () => {
      const V = window.__U, G = window.__game, A = window.__A, P = window.__MP.player, g = G.gun; V.longe(); await V.descanso(); V.encher(100);
      const antes = [g.mag, g.reserve]; g.mag = 0; g.reserve = 0; await A.espera(300);
      A.botao('right', 'trigger', 1); await A.espera(250); const e = G.XRHud.estado(V.cabeca()).aviso; A.botao('right', 'trigger', 0);
      [g.mag, g.reserve] = antes;
      window.__pulsos.length = 0; P.lastDamageT = 1e9; P.health = 25; await A.espera(2600);
      const fraco = window.__pulsos.filter(p => p[0] === 'coracao').length; P.health = P.maxHealth; await A.espera(150);
      window.__pulsos.length = 0; await A.espera(1500); P.lastDamageT = G.state.gameTime;
      return { aviso: e && e.texto, visivel: e && e.visivel, fraco, bom: window.__pulsos.filter(p => p[0] === 'coracao').length };
    });
    console.log('      ' + JSON.stringify(r));
    assert.match(r.aviso || '', /SEM MUNIÇÃO.*B/); assert.equal(r.visivel, true);
    assert.ok(r.fraco >= 2 && r.fraco <= 5, `${r.fraco} batimentos em 2,6 s com 25 de vida`);
    assert.equal(r.bom, 0, 'o coração continuou batendo com a vida cheia');
  });

  /* GUARDA, não conserto: duas camadas trocam a tecla pelo botão (a frase já sai
     certa do módulo, e js/xr/xrtexto.js traduz o que passar), e este caso só cai se
     as duas falharem. O painel não repinta texto igual: por isso vem depois do
     aviso de munição, que troca o texto. */
  it('entrar no helicóptero e abrir o cofre citam o botão do Touch, e não a tecla, no texto DESENHADO no headset', async () => {
    const r = await h.play(async () => {
      const V = window.__U, G = window.__game, A = window.__A, out = {};
      const lido = async f => { window.__escrito.length = 0; await f(); await A.espera(500); return window.__escrito.join(' '); };
      await V.descanso(); await V.encostar('HELI');
      out.heli = await lido(() => G.tryToggleCar()); await V.largar(); V.longe(); await A.espera(300);
      out.cofre = await lido(() => G.Secrets.breakLock());
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.match(r.heli, /Esquerdo: voa.*A: sobe.*X: sai/); assert.doesNotMatch(r.heli, /WASD|ESPAÇO|CTRL|mouse/);
    assert.match(r.cofre, /cofre abriu — X para/); assert.doesNotMatch(r.cofre, /\[E\]|USAR/);
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
