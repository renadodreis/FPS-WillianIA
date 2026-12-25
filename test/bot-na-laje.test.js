/* ================================================================
   O BOT EM CIMA DA LAJE, VISTO POR OUTRO JOGADOR.

   Os bots andam em laje, escada e telhado (scripts/bots.js) e mandam a altura
   do pé no `state`. O boneco deles era posto no RELEVO (br-game.js,
   `playerUpdate`): quem estava na laje do morro aparecia dentro da casa, um
   andar abaixo do que o servidor diz, e a esfera de acerto, o nome e a
   assistência de mira iam junto — atirava-se num boneco que não estava lá.

   Caminho medido, ponta a ponta, com o servidor real: o BotHost do harness diz
   que é bot (`hello { bot: true }`), anda até debaixo de uma laje do morro e
   sobe nela; a página é o outro jogador.

   ÂNCORA INDEPENDENTE: o topo da laje é o da MALHA desenhada do morro (raio de
   cima para baixo nas malhas de js/faveladesenho.js), não a lista de pisos; o pé
   do boneco são os VÉRTICES que a placa desenha (test/helpers/boneco.js); "está
   na tela" são os pixels que mudam com e sem o boneco no mesmo quadro, de um olho
   que vê a laje e NÃO vê o andar de baixo (o cenário prova as duas coisas antes
   de medir: sem isso o caso não teria como ficar vermelho).

   Mutante (o boneco de volta no relevo, `MP.heightAt` no lugar de `d.pos[1]`):
   VERMELHO — na laje N1.1 da semente do harness a página guarda o bot a 27,74 m
   contra os 40,88 do servidor, 0 px na tela (1 584 no lugar) e a assistência
   não o pega (pega no lugar).

   A oclusão da assistência (js/oclusao.js) monta o morro em fatias de 2 ms por
   quadro e, até montar, a caixa dele tampa tudo: quem chega perto já o tem
   montado, então o caso chama `prontoJa()` (sem isso, 2 de 5 rodadas davam
   "não assiste" com o bot à vista).

   Porta 4176. Celular (?mobile=1, paisagem, DPR 2): é onde o dono joga, e é onde
   a assistência de mira existe.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness.js');
const { LER_BONECO } = require('./helpers/boneco.js');

const PORT = 4176;
const V3 = { width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function instalar() {
  const G = window.QA.G, MP = window.QA.MP, THREE = MP.THREE, cam = MP.camera, renderer = MP.renderer, scene = MP.scene, gl = renderer.getContext();
  for (const e of G.Enemies.list) { e.alive = false; if (e.group) e.group.visible = false; }
  const r0 = window.QA.reset;
  window.QA.reset = function (...a) { r0.apply(this, a); MP.player.invulnUntil = 1e12; };
  const F = G.Structures.favela, malhas = F.desenho.malhas.filter(q => q.isMesh);
  const rc = new THREE.Raycaster();
  const atualiza = () => malhas.forEach(q => q.updateWorldMatrix(true, true));
  /* distância até a malha desenhada do morro, de `o` na direção `d` */
  const bate = (o, d, ate) => { rc.set(o, d); rc.far = ate; const h = rc.intersectObjects(malhas, false)[0]; return h ? h.distance : Infinity; };
  const livre = (a, b) => {
    const d = b.clone().sub(a), L = d.length(); d.multiplyScalar(1 / L);
    const volta = d.clone().negate();
    return bate(a, d, L) >= L - 0.05 && bate(b, volta, L) >= L - 0.05 && MP.rayBlockedAt(a, d, L) >= L - 0.3;
  };
  const alvo = () => (window.__MP_remotePlayers || []).find(r => r.nick === 'BotHost');
  const ler = window.__lerBoneco(THREE);
  const corpo = t => ler(t, p => !['chute', 'weapon', 'muzzle'].includes(p.osso)).caixa;
  const cabeca = t => ler(t, p => p.osso === 'head' && p.tinta === 0).caixa;
  const tronco = t => ler(t, p => p.osso === 'upper' && p.tinta === 0).caixa;
  const casa = { x: MP.player.pos.x, z: MP.player.pos.z };
  const cw = renderer.domElement.width, ch = renderer.domElement.height;
  const buf1 = new Uint8Array(cw * ch * 4), buf2 = new Uint8Array(cw * ch * 4);
  /* põe o olho em `o` olhando para `p`, com o morro desenhado como para quem está perto (o desenho leve escolhe pela posição do jogador) */
  const olhar = (o, p) => {
    window.QA.reset(o.x, o.z); window.QA.tick(20);
    cam.position.copy(o); cam.lookAt(p); cam.updateMatrixWorld(true); atualiza();
  };
  const V = window.LAJE = {
    alvo,
    voltar() { window.QA.reset(casa.x, casa.z); },
    /* uma laje que se pisa, um andar ou mais acima do relevo, e um olho que a vê de cima e não vê o andar de baixo */
    escolher() {
      atualiza();
      const baixo = new THREE.Vector3(0, -1, 0), achadas = [];
      for (const c of F.montada.casas) {
        const x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2;
        const de = new THREE.Vector3(x, c.laje + 8, z), d = bate(de, baixo, 30);
        if (!Number.isFinite(d)) continue;
        const topo = de.y - d, rel = MP.heightAt(x, z);
        if (Math.abs(topo - c.laje) > 0.25 || topo - rel < 2.5) continue;   // o que o raio achou é a laje, e ela fica um andar acima
        if (Math.abs(MP.groundAt(x, z, topo + 0.3) - topo) > 0.1) continue;  // e se pisa nela
        for (const dist of [7, 9, 12]) for (const alto of [2.2, 3.5, 5]) for (let k = 0; k < 12; k++) {
          const a = k * Math.PI / 6, o = new THREE.Vector3(x + dist * Math.sin(a), topo + alto, z + dist * Math.cos(a));
          if (o.y < MP.groundAt(o.x, o.z, o.y) + 1.2) continue;
          const naLaje = [0.3, 1.1, 1.6].every(h => livre(o, new THREE.Vector3(x, topo + h, z)));
          const embaixo = [0.3, 1.1, 1.6].some(h => livre(o, new THREE.Vector3(x, rel + h, z)));
          if (naLaje && !embaixo) { achadas.push({ id: c.id, x, z, topo, rel, olho: o.toArray() }); break; }
        }
        if (achadas.length >= 3) break;
      }
      return achadas;
    },
    /* o que a página mostra do bot: rede, pé desenhado, esferas, nome, pixels e assistência */
    medir(L) {
      const t = alvo(), o = new THREE.Vector3().fromArray(L.olho), mira = new THREE.Vector3(L.x, L.topo + 1.1, L.z);
      olhar(o, mira);
      const arma = MP.weaponRoot.visible; MP.weaponRoot.visible = false;   // a arma na mão de quem olha não tapa o bot
      t.group.updateMatrixWorld(true);
      const pe = t.group.position.y, c = corpo(t), cab = cabeca(t), tro = tronco(t);
      const sph = t.hitSpheres();
      const dentro = (p, b, folga) => p.x >= b.min.x - folga && p.x <= b.max.x + folga && p.y >= b.min.y - folga
        && p.y <= b.max.y + folga && p.z >= b.min.z - folga && p.z <= b.max.z + folga;
      const nome = t.group.children.find(q => q.isSprite);
      const nomeY = nome ? new THREE.Vector3().setFromMatrixPosition(nome.matrixWorld).y : NaN;
      /* pixels que mudam com e sem o boneco, na caixa projetada dele */
      const b = c.clone().expandByScalar(0.3);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < 8; i++) {
        const v = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(cam);
        const px = (v.x + 1) / 2 * cw, py = (v.y + 1) / 2 * ch;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(cw - 1, Math.ceil(x1)); y1 = Math.min(ch - 1, Math.ceil(y1));
      let px = 0;
      if (x1 >= x0 && y1 >= y0) {
        const w = x1 - x0 + 1, hh = y1 - y0 + 1;
        t.group.visible = true; renderer.render(scene, cam); gl.readPixels(x0, y0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, buf1);
        t.group.visible = false; renderer.render(scene, cam); gl.readPixels(x0, y0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, buf2);
        t.group.visible = true;
        for (let i = 0; i < w * hh * 4; i += 4)
          if (Math.abs(buf1[i] - buf2[i]) + Math.abs(buf1[i + 1] - buf2[i + 1]) + Math.abs(buf1[i + 2] - buf2[i + 2]) > 6) px++;
      }
      /* a assistência de mira REAL, cruz no tronco da laje, dedo mexendo (o mesmo veredito de test/postura-avatar) */
      const e = new THREE.Euler(0, 0, 0, 'YXZ').setFromQuaternion(cam.quaternion);
      G.Oclusao.atualizar(); G.Oclusao.prontoJa(); G.AimAssist.reset();   // o jogador que chegou perto já tem o morro montado na oclusão
      const q = { dt: 1 / 60, eye: cam.position.clone(), yaw: e.y, pitch: e.x, fov: cam.fov, aspect: cam.aspect,
        inYaw: 0.001, inPitch: 0, strafe: 0, ads: 0, weapon: 'rifle', assist: true, autoFire: true, canFire: true,
        maxRange: scene.fog ? scene.fog.near + (scene.fog.far - scene.fog.near) * 0.5 : 0, lists: [window.__MP_remotePlayers] };
      G.AimAssist.step(q); G.AimAssist.step(q);
      const A = G.AimAssist.last, assiste = A.target === t, aa = [A.candidates, A.zone, A.losCalls];
      const r = {
        rede: +t.targetPos.y.toFixed(3), desenho: +pe.toFixed(3), sola: +c.min.y.toFixed(3), cabecaTopo: +cab.max.y.toFixed(3),
        cabecaDentro: dentro(sph[0].c, cab, 0.02), corpoDentro: dentro(sph[1].c, tro, 0.02),
        pernaY: +sph[2].c.y.toFixed(3), nomeY: +nomeY.toFixed(3), px, assiste, aa,
      };
      MP.weaponRoot.visible = arma;
      V.voltar();
      return r;
    },
  };
}

describe('O bot na laje do morro aparece na laje para quem o vê', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, host, L;
  before(async () => {
    h = await bootGame({ port: PORT, query: '?mobile=1', viewport: V3,
      extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '900', GAS_DEFAULT: 'off' } });
    host = await startBRMatch(h, { flags: { golem: false, ciclo: 'dia', cidade: false } });
    host.emit('hello', { nick: 'BotHost', bot: true });
    await h.play(async () => {
      await window.QA.G.WeaponModels.ready;
      for (let i = 0; i < 100 && !(window.__MP_remotePlayers || []).some(r => r.nick === 'BotHost'); i++) await new Promise(r => setTimeout(r, 100));
    });
    await h.play(`window.__lerBoneco = ${LER_BONECO}`);
    await h.fixarResolucao();
    await h.play(instalar);
    const lajes = await h.play(() => window.LAJE.escolher());
    assert.ok(lajes.length > 0, 'nenhuma laje do morro com um olho que a veja e não veja o andar de baixo');
    L = lajes[0];
    /* o BotHost vai ANDANDO até debaixo da laje (≤ 45 m/s, abaixo do anti-teleporte) e sobe nela: é o servidor quem diz onde ele está */
    const ini = await h.play(() => { const t = window.LAJE.alvo(); return { x: t.targetPos.x, z: t.targetPos.z }; });
    const passos = Math.ceil(Math.hypot(L.x - ini.x, L.z - ini.z) / 4.5);
    const alturas = await h.play((ini, L, n) => Array.from({ length: n + 1 }, (_, i) => {
      const k = i / n; return window.QA.MP.heightAt(ini.x + (L.x - ini.x) * k, ini.z + (L.z - ini.z) * k);
    }), ini, L, passos);
    for (let i = 0; i <= passos; i++) {
      const k = i / passos;
      host.emit('state', { pos: [ini.x + (L.x - ini.x) * k, alturas[i], ini.z + (L.z - ini.z) * k], rotY: 0, heldWeapon: 'FUZIL' });
      await sleep(100);
    }
    for (let i = 0; i < 10; i++) { host.emit('state', { pos: [L.x, L.topo, L.z], rotY: 0, heldWeapon: 'FUZIL' }); await sleep(100); }
    await h.page.waitForFunction(L => {
      const t = (window.__MP_remotePlayers || []).find(r => r.nick === 'BotHost');
      return t && t.bot && Math.hypot(t.group.position.x - L.x, t.group.position.z - L.z) < 0.05;
    }, { timeout: 20000 }, L);
    await sleep(800);
    console.log(`  [laje] ${L.id} em (${L.x.toFixed(1)}, ${L.z.toFixed(1)}): topo desenhado ${L.topo.toFixed(2)}, relevo ${L.rel.toFixed(2)}, olho ${L.olho.map(v => v.toFixed(1)).join(' ')}`);
  });
  after(async () => { if (host) host.close(); if (h) await h.close(); });

  it('o boneco, a esfera de acerto, o nome e a assistência ficam na laje, onde o servidor diz que ele está', async () => {
    const m = await h.play(L => window.LAJE.medir(L), L);
    console.log(`  [bot] ${JSON.stringify(m)}`);
    assert.ok(Math.abs(m.rede - L.topo) < 0.05, `a página guardou o bot a ${m.rede} m, o servidor diz ${L.topo.toFixed(3)}`);
    // o pé desenhado no topo desenhado da laje (o boneco de pé tem a sola a poucos cm do pé)
    assert.ok(Math.abs(m.sola - L.topo) < 0.15, `a sola do boneco está a ${m.sola} m e a laje desenhada a ${L.topo.toFixed(2)} (relevo ${L.rel.toFixed(2)})`);
    // e na tela: o olho vê a laje e não vê o andar de baixo
    assert.ok(m.px >= 150, `só ${m.px} px do bot na tela, de um olho que vê a laje inteira`);
    // quem atira acerta o que vê: as esferas estão dentro do boneco desenhado
    assert.ok(m.cabecaDentro && m.corpoDentro, `esferas de acerto fora do boneco desenhado: ${JSON.stringify(m)}`);
    assert.ok(m.pernaY > L.topo && m.pernaY < m.cabecaTopo, `esfera das pernas a ${m.pernaY} m, fora do boneco (${L.topo.toFixed(2)} a ${m.cabecaTopo})`);
    // o nome flutua logo acima da cabeça desenhada
    assert.ok(m.nomeY > m.cabecaTopo && m.nomeY < m.cabecaTopo + 1, `nome a ${m.nomeY} m, cabeça até ${m.cabecaTopo}`);
    assert.equal(m.assiste, true, 'a assistência de mira não pega o bot que está à vista na laje');
  });

  it('boot limpo: sem erro de página', () => {
    assert.deepEqual(h.pageErrors, []);
  });
});
