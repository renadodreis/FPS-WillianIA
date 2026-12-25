/* ================================================================
   OS DEDOS NÃO SE ATRAPALHAM — pedido do dono: "Overlays de UI não podem
   bloquear a movimentação da câmera, raycasting ou joystick/controles fora do
   modo menu".

   Antes (medido no 6530f5e, 844×390): o ≡ e o INV moravam no arco do polegar que
   mira e agiam na descida do dedo — arrastar a mira a partir dali pausava ou abria
   o inventário; o aviso "SAIR DO HELICÓPTERO" ficava em cima da cruz, e o arrasto
   que começasse em (470, 196) EJETAVA o piloto; 93 % da metade esquerda não fazia
   nada (polegar em (150, 300), (250, 250) ou (60, 200): 0,00 m andados).

   O dedo é o `Input.dispatchTouchEvent` (test/helpers/toque.js), o laço do jogo
   roda sozinho e as âncoras são do JOGO: rumo da câmera, posição do corpo, bala que
   saiu do pente, arma na mão, `state`.

   Porta 29104.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { sleep, TELAS, celular, criarDedos, instalarTela } = require('./helpers/toque.js');

const V = TELAS['844x390'];

function instalar() {
  const G = window.__game, MP = window.__MP, dir = new MP.THREE.Vector3();
  window.GEST = {
    ler() {
      MP.camera.getWorldDirection(dir);
      const S = G.state, P = MP.player.pos;
      return { rumo: Math.atan2(dir.x, dir.z) * 180 / Math.PI, pausado: !!S.paused, dirige: !!S.driving, voa: !!S.flying,
        bandeja: document.getElementById('invPanel').classList.contains('open'), leque: document.documentElement.classList.contains('leque'),
        arma: G.arsenal.indexOf(G.gun), pente: G.gun.mag, x: P.x, y: P.y, z: P.z, t: performance.now() / 1000 };
    },
    /* devolve a cena ao ponto de partida entre dois gestos */
    arrumar() {
      if (G.state.paused) G.setPaused(false);
      G.Inventario.fechar(); G.Touch.leque(false);
      if (G.mouse.aiming) G.mouse.aiming = false;
    },
  };
}
const grau = (a, b) => Math.abs(((b - a + 540) % 360) - 180);
/* m/s no relógio da PÁGINA: a máquina carregada estica a espera do teste */
const veloz = (a, b) => Math.hypot(b.x - a.x, b.z - a.z) / (b.t - a.t);

describe('os dedos não se atrapalham (844×390, toque de verdade)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, d;
  before(async () => {
    h = await bootGame({ port: 29104, query: '?mobile=1', online: false, viewport: celular(V) });
    d = criarDedos(await h.page.target().createCDPSession());
    await h.play(instalarTela);
    await h.play(instalar);
    await h.play(() => {
      const G = window.__game, MP = window.__MP;
      MP.player.invulnUntil = Infinity;
      for (const e of G.Enemies.list) { e.alive = false; if (e.group) e.group.visible = false; }
      G.Passos.pular();
      Object.assign(G.inventory, { meat: 2, medkits: 1, nades: 3 }); MP.updateInvHUD();
    });
  });
  after(async () => { if (h) await h.close(); });
  const ler = () => h.play(() => window.GEST.ler());
  const onde = sel => h.play(s => window.TELA.centro(s), sel);

  /* arrasta 90 px para a esquerda a partir de cada ponto; devolve os que falharam */
  async function varrer(pontos, prende) {
    const falhas = [];
    let menor = Infinity;
    for (const [x, y] of pontos) {
      await h.play(() => { window.GEST.arrumar(); window.__MP.camera.rotation.set(0, 0, 0); });
      await sleep(40);
      const a = await ler(), alvo = await h.play((x, y) => window.TELA.embaixo(x, y), x, y);
      await d.down(3, x, y);
      await d.puxar(3, -90, 0);
      await sleep(50);
      const m = await ler();
      await d.up(3);
      await sleep(60);
      const b = await ler(), g = grau(a.rumo, m.rumo), p = [];
      const olha = alvo !== '#tcZona' && alvo !== '#tcMove';   // ali o dedo é do analógico
      if (olha && g < menor) menor = g;
      if (olha && g < 6) p.push(`câmera girou só ${g.toFixed(1)}°`);
      if (b.pausado) p.push('PAUSOU');
      if (b.bandeja) p.push('abriu o inventário');
      if (b.leque) p.push('deixou o leque aberto');
      if (b.arma !== a.arma) p.push('trocou de arma');
      for (const k of prende) if (b[k] !== a[k]) p.push(k === 'voa' ? 'EJETOU do helicóptero' : `mudou ${k}`);
      if (p.length) falhas.push(`(${x}, ${y}) em ${alvo}: ${p.join(', ')}`);
    }
    return { falhas, menor };
  }
  const grade = (x0, x1, y0, y1, px, py) => {
    const out = [];
    for (let y = y0; y <= y1; y += py) for (let x = x0; x <= x1; x += px) out.push([Math.round(x), Math.round(y)]);
    return out;
  };

  it('a pé, ao lado do carro: arrastar a mira de QUALQUER ponto da metade direita só mira', async t => {
    await h.play(() => { window.__game.teleportToCar(); });
    await sleep(400);
    const aviso = await onde('#prompt');
    assert.ok(aviso && await h.play(() => document.getElementById('prompt').classList.contains('tocavel')), 'cenário: o aviso de entrar no carro não acendeu');
    const pontos = grade(V.width / 2 + 12, V.width - 10, 12, V.height - 10, 51, 45).concat([[aviso.x, aviso.y].map(Math.round)]);
    for (const act of ['pause', 'inv', 'swap', 'use']) { const c = await onde(`.tcBtn[data-act="${act}"]`); pontos.push([Math.round(c.x), Math.round(c.y)]); }
    const r = await varrer(pontos, ['dirige', 'voa']);
    t.diagnostic(`${pontos.length} pontos, menor giro ${r.menor.toFixed(1)}°`);
    assert.deepEqual(r.falhas, [], `arrasto de mira que fez outra coisa:\n${r.falhas.join('\n')}`);
  });

  it('voando: nem da metade direita nem a até 120 px da cruz o arrasto ejeta', async t => {
    if ((await ler()).dirige) { await h.play(() => window.__game.tryToggleCar()); await sleep(300); }
    await h.play(() => { const G = window.__game, H = G.Heli.group.position, MP = window.__MP;
      MP.player.pos.set(H.x + 2.5, MP.groundAt(H.x + 2.5, H.z, 999), H.z); MP.player.vel.set(0, 0, 0); G.tryToggleCar(); });
    await sleep(300);
    const sobe = await onde('.tcBtn[data-act="jump"]');
    await d.down(5, sobe.x, sobe.y); await sleep(2200); await d.up(5); await sleep(300);
    assert.equal((await ler()).voa, true, 'cenário: não decolou');
    const cx = V.width / 2, cy = V.height / 2;
    const anel = grade(cx - 120, cx + 120, cy - 120, cy + 120, 40, 40).filter(([x, y]) => Math.hypot(x - cx, y - cy) <= 122);
    const aviso = await onde('#prompt'), usar = await onde('.tcBtn[data-act="use"]');
    assert.ok(aviso && usar, 'cenário: o aviso de sair do helicóptero e o USAR não estão na tela');
    const pontos = anel.concat([[470, 196], ...[aviso, usar].map(c => [Math.round(c.x), Math.round(c.y)])], grade(V.width / 2 + 40, V.width - 10, 20, V.height - 10, 74, 62));
    const r = await varrer(pontos, ['voa']);
    t.diagnostic(`${pontos.length} pontos, menor giro ${r.menor.toFixed(1)}°`);
    assert.deepEqual(r.falhas, [], `arrasto voando que fez outra coisa:\n${r.falhas.join('\n')}`);
    /* o avesso: o mesmo aviso, tocado sem arrastar, tira do helicóptero */
    await h.play(() => window.GEST.arrumar());
    const p = await onde('#prompt');
    await d.tap(6, p.x, p.y); await sleep(500);
    assert.equal((await ler()).voa, false, 'tocar SAIR DO HELICÓPTERO não tirou o piloto');
    await sleep(300);
  });

  it('o analógico vem até o polegar: em qualquer ponto da metade esquerda de baixo ele anda', async t => {
    const L = [];
    for (const [x, y] of [[150, 300], [250, 250], [60, 200], [77, 322], [380, 340]]) {
      await h.play(() => { window.GEST.arrumar(); const MP = window.__MP; MP.player.pos.set(60, MP.groundAt(60, 60, 999), 60); MP.player.vel.set(0, 0, 0); MP.camera.rotation.set(0, 0, 0); });
      await sleep(150);
      const a = await ler();
      await d.down(4, x, y); await d.puxar(4, 0, -60, 5, 10); await sleep(700);
      const b = await ler();
      await d.up(4); await sleep(150);
      L.push([x, y, veloz(a, b)]);
    }
    t.diagnostic(L.map(([x, y, v]) => `(${x},${y}) ${v.toFixed(1)} m/s`).join(' · '));
    for (const [x, y, v] of L) assert.ok(v >= 5, `polegar em (${x}, ${y}): ${v.toFixed(2)} m/s de média (correr são 8,6)`);
  });

  it('três dedos: andar, mirar e atirar ao mesmo tempo', async t => {
    await h.play(() => { window.GEST.arrumar(); const G = window.__game, MP = window.__MP; G.switchWeapon(1); G.switchWeapon(0); G.gun.mag = 30; MP.player.pos.set(60, MP.groundAt(60, 60, 999), 60); MP.player.vel.set(0, 0, 0); });
    await sleep(900);
    const a = await ler(), fogo = await onde('.tcBtn[data-act="fire"]');
    await d.down(1, 110, 300); await d.puxar(1, 0, -50, 4, 8);
    await d.down(2, 700, 150);
    await d.down(3, fogo.x, fogo.y);
    await d.puxar(2, -120, 0, 24, 25);
    const b = await ler();
    await d.soltarTudo(); await sleep(700);
    const c = await ler();
    t.diagnostic(`andou a ${veloz(a, b).toFixed(1)} m/s, girou ${grau(a.rumo, b.rumo).toFixed(0)}°, ${a.pente - b.pente} balas`);
    assert.ok(veloz(a, b) > 3, `andou a ${veloz(a, b).toFixed(1)} m/s enquanto mirava e atirava`);
    assert.ok(grau(a.rumo, b.rumo) > 12, 'não girou enquanto andava e atirava');
    assert.ok(a.pente - b.pente >= 3, `só ${a.pente - b.pente} bala(s) saíram`);
    assert.equal(await h.play(() => window.__game.mouse.shooting), false, 'soltou os três dedos e o gatilho ficou preso');
    await sleep(400);
    const e = await ler();
    assert.ok(veloz(c, e) < 0.6, `soltou os três dedos e seguiu andando a ${veloz(c, e).toFixed(1)} m/s`);
  });

  it('leque com UMA mão (aperta, desliza, solta) e com DUAS (andando, toca e toca)', async t => {
    await h.play(() => { window.GEST.arrumar(); const G = window.__game, MP = window.__MP; for (const w of G.arsenal) w.locked = false; G.switchWeapon(0); MP.player.pos.set(60, MP.groundAt(60, 60, 999), 60); });
    await sleep(300);
    const cartao = await onde('.tcBtn[data-act="swap"]');
    /* uma mão */
    await d.down(7, cartao.x, cartao.y); await sleep(90);
    const casa6 = await onde('.tcArma[data-slot="6"]');
    assert.ok(casa6, 'apertar o cartão não abriu o leque');
    await d.puxar(7, casa6.x - cartao.x, casa6.y - cartao.y, 8, 12); await d.up(7); await sleep(120);
    assert.equal((await ler()).arma, 6, 'apertar, deslizar e soltar não trocou para a arma 7');
    /* duas mãos: o polegar esquerdo anda o tempo todo */
    const a = await ler();
    await d.down(1, 110, 300); await d.puxar(1, 0, -50, 4, 8);
    await d.tap(2, cartao.x, cartao.y); await sleep(120);
    const casa2 = await onde('.tcArma[data-slot="2"]');
    assert.ok(casa2, 'tocar o cartão andando não abriu o leque');
    await d.tap(2, casa2.x, casa2.y); await sleep(400);
    const b = await ler();
    await d.soltarTudo(); await sleep(150);
    t.diagnostic(`duas mãos: arma ${b.arma + 1}, andando a ${veloz(a, b).toFixed(1)} m/s durante a troca`);
    assert.equal(b.arma, 2, 'tocar o cartão e a arma, andando, não trocou');
    assert.ok(veloz(a, b) > 3, `trocar de arma parou o analógico (${veloz(a, b).toFixed(1)} m/s)`);
    assert.equal(b.leque, false, 'o leque ficou aberto depois da escolha');
  });

  it('USAR: ação de toque sai ao SOLTAR; ação de SEGURAR (guardar no baú) desce com o dedo e sobe com ele', async () => {
    /* no baú da praça: usar de novo ali só guarda e devolve o que sobra */
    await h.play(() => { window.GEST.arrumar(); const G = window.__game, P = window.__MP.player, b = G.Structures.chestSpots[G.Structures.chestSpots.length - 1];
      P.pos.set(b.x + 1.4, window.__MP.groundAt(b.x + 1.4, b.z, 999), b.z); P.vel.set(0, 0, 0); window.__tec = [];
      for (const t of ['keydown', 'keyup']) window.addEventListener(t, e => { if (e.code === 'KeyE') window.__tec.push(t); }, true); });
    await sleep(500);
    const a0 = await onde('#prompt'); assert.ok(a0, 'cenário: o aviso do baú não acendeu');
    await d.tap(8, a0.x, a0.y); await sleep(900); await h.play(() => window.__tec.splice(0));   // abre: daqui em diante o aviso não muda
    const tec = () => h.play(() => window.__tec.splice(0));
    const marca = on => h.play(on => document.getElementById('prompt').classList.toggle('segurar', on), on);
    for (const [nome, sel] of [['aviso', '#prompt'], ['botão', '.tcBtn[data-act="use"]']]) {
      const c = await onde(sel);
      await marca(false);
      await d.down(8, c.x, c.y); await sleep(200);
      assert.deepEqual(await tec(), [], `${nome}: a ação de toque saiu na descida do dedo`);
      await d.up(8); await sleep(60);
      assert.deepEqual(await tec(), ['keydown', 'keyup'], `${nome}: o toque não usou`);
      await marca(true);
      await d.down(8, c.x, c.y); await sleep(200);
      assert.deepEqual(await tec(), ['keydown'], `${nome}: segurar não desceu a tecla`);
      await d.up(8); await sleep(60);
      assert.deepEqual(await tec(), ['keyup'], `${nome}: soltar não subiu a tecla (ou usou outra vez)`);
      await d.down(8, c.x, c.y); await d.puxar(8, -60, 0);
      assert.deepEqual(await tec(), ['keydown', 'keyup'], `${nome}: virou mira e a tecla ficou presa`);
      await d.up(8); await sleep(60);
      assert.deepEqual(await tec(), [], `${nome}: soltar depois da mira usou`);
    }
    const u = await onde('.tcBtn[data-act="use"]');
    await d.down(8, u.x, u.y); await sleep(60); await h.play(() => window.__game.Touch.releaseAll()); await sleep(30);
    assert.deepEqual(await tec(), ['keydown', 'keyup'], 'a troca de situação deixou a tecla presa');
    await d.up(8); await marca(false);
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
