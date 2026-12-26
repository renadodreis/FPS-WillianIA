/* ================================================================
   O DISCO DO VISITANTE NO JOGO (solo): segura bala, foguete e corpo, e
   EXPLODE com três foguetes.

   Antes o disco era só desenho: a bala e o foguete passavam por ele, e o
   jogador andava por dentro. ÂNCORAS, nenhuma da conta testada: a vida do
   Visitante posto atrás do disco (a bala do jogo, no laço de verdade), o
   lugar do jogador depois de andar contra o disco, a contagem de luzes da
   cena, os programas do renderer e as entregas de prêmio.
   Porta 4229.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('o disco do Visitante no jogo', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 4229, online: false });
    await h.play(() => {
      const G = window.__game, ent = G.Pickups.entregar;
      window.__premios = [];
      G.Pickups.entregar = o => { window.__premios.push(o.titulo); return ent(o); };
    });
  });
  after(async () => { if (h) await h.close(); });

  /* o jogador a `d` m do centro do disco, no azimute `a`, olhando para `alvo` */
  const posicionar = (a, d, alvo) => h.play((a, d, alvo) => {
    const G = window.__game, QA = window.QA, D = G.Alien.disco.forma;
    QA.reset(D.x + Math.cos(a) * d, D.z + Math.sin(a) * d);
    QA.aimAt(...(alvo || [D.c[0], D.c[1] + 0.6, D.c[2]]));
    return [D.x, D.c[1], D.z];
  }, a, d, alvo);

  it('a bala do fuzil para no disco: o Visitante atrás dele não perde vida; sem o disco no meio, perde', async t => {
    const r = await h.play(async () => {
      const G = window.__game, QA = window.QA, MP = QA.MP, A = G.Alien, D = A.disco.forma;
      const casa = A.group.position.clone();
      const atirar = async (de, alvo) => {
        QA.reset(de[0], de[1]);
        A.state.active = false; A.state.hp = A.state.hpMax;
        A.group.position.set(alvo[0], G.groundAt(alvo[0], alvo[1], 999), alvo[1]);
        QA.aimAt(alvo[0], A.group.position.y + 2.2, alvo[1]);
        const gun = G.arsenal[0]; gun.locked = false; G.switchWeapon(0); QA.tick(60);
        gun.mag = gun.magSize; gun.spreadHip = 0; gun.spreadAds = 0; gun.lastShot = -99;
        QA.aimAt(alvo[0], A.group.position.y + 2.2, alvo[1]);
        G.mouse.clicked = true; G.mouse.shooting = true; QA.tick(1); G.mouse.clicked = false; G.mouse.shooting = false; QA.tick(2);
        return A.state.hpMax - A.state.hp;
      };
      // atrás do disco: o jogador a 14 m de um lado, o Visitante a 9,5 m do outro, a reta pelo casco
      const atras = await atirar([D.x + 14, D.z], [D.x - 9.5, D.z]);
      // a mesma distância, de lado (a reta não cruza o disco)
      const livre = await atirar([D.x + 14, D.z + 16], [D.x - 9.5, D.z + 16]);
      const reta = (() => { const o = new MP.THREE.Vector3(D.x + 14, G.groundAt(D.x + 14, D.z, 999) + 1.62, D.z), d = new MP.THREE.Vector3(-1, 0, 0); return MP.rayBlockedAt(o, d, 30); })();
      A.group.position.copy(casa); A.state.hp = A.state.hpMax; A.state.active = false;
      return { atras, livre, reta };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.livre > 0, `cenário: sem o disco no meio o tiro não acertou (${r.livre})`);
    assert.equal(r.atras, 0, `a bala atravessou o disco: ${r.atras} de dano no Visitante atrás dele`);
    assert.ok(r.reta < 14, `a visada passa pelo disco (${r.reta})`);
  });

  it('andar contra o disco: o corpo não entra nele (sobe no casco onde ele é degrau, para onde é parede)', async t => {
    const r = await h.play(() => {
      const G = window.__game, QA = window.QA, D = G.Alien.disco.forma, P = QA.MP.player.pos, out = [];
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * Math.PI * 2;
        QA.reset(D.x + Math.cos(a) * 11, D.z + Math.sin(a) * 11);
        QA.aimAt(D.c[0], P.y + 1.62, D.c[2]);
        /* o quanto o corpo entrou no disco, quadro a quadro (o pé abaixo do topo desenhado):
           medido só no fim, quem atravessa o disco inteiro já saiu do outro lado */
        let dentro = 0;
        G.keys.KeyW = true;
        for (let q = 0; q < 240; q++) { QA.tick(1); const topo = G.Alien.disco.chao(P.x, P.z); if (topo > P.y + 0.05) dentro = Math.max(dentro, topo - P.y); }
        G.keys.KeyW = false; QA.tick(2);
        out.push({ a: +a.toFixed(2), r: +Math.hypot(P.x - D.x, P.z - D.z).toFixed(2), dentro: +dentro.toFixed(2) });
      }
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    for (const p of r) assert.equal(p.dentro, 0, `azimute ${p.a}: o corpo ficou ${p.dentro} m DENTRO do disco`);
    assert.ok(r.some(p => p.r < 6.5), 'em nenhum azimute o jogador subiu no casco (o caso não exercita o piso)');
  });

  it('três foguetes no casco: o primeiro e o segundo não bastam, o terceiro explode — sem luz nova nem programa novo, prêmio uma vez; JOGAR DE NOVO devolve inteiro', async t => {
    await posicionar(0, 24);
    const r = await h.play(async () => {
      const G = window.__game, QA = window.QA, MP = QA.MP, A = G.Alien, D = A.disco.forma;
      const luzes = () => { let n = 0; MP.scene.traverse(o => { if (o.isLight) n++; }); return n; };
      const gun = G.arsenal[3]; gun.locked = false; G.switchWeapon(3); QA.tick(70);
      const antes = { luzes: luzes(), programas: MP.renderer.info.programs.length };
      const vidas = [];
      for (let k = 0; k < 4; k++) {
        gun.mag = 1; gun.reloading = false; gun.lastShot = -99;
        QA.aimAt(D.c[0], D.c[1] + 0.6, D.c[2]);
        G.mouse.clicked = true; G.mouse.shooting = true; QA.tick(1); G.mouse.clicked = false; G.mouse.shooting = false;
        QA.tick(45);
        vidas.push([+A.disco.vida.toFixed(1), A.disco.inteiro]);
      }
      QA.tick(60);
      const depois = { luzes: luzes(), programas: MP.renderer.info.programs.length };
      const premios = window.__premios.filter(x => x === 'DISCO DESTRUÍDO').length;
      const vivo = QA.MP.player.health > 0;
      G.restart ? G.restart() : A.recomecar();
      return { vidas, antes, depois, premios, vivo, depoisDeRecomecar: [A.disco.vida, A.disco.inteiro] };
    });
    t.diagnostic(JSON.stringify(r));
    assert.deepEqual(r.vidas.map(v => v[1]), [true, true, false, false], `foguetes até explodir: ${JSON.stringify(r.vidas)}`);
    assert.ok(r.vidas[0][0] < 330 && r.vidas[1][0] < r.vidas[0][0], 'o foguete não tirou vida do disco');
    assert.equal(r.depois.luzes, r.antes.luzes, 'a explosão do disco acrescentou luz à cena');
    assert.equal(r.depois.programas, r.antes.programas, 'a explosão (carcaça) ligou programa novo');
    assert.equal(r.premios, 1, `${r.premios} prêmios do disco`);
    assert.ok(r.vivo, 'o jogador a 24 m morreu na explosão do disco');
    assert.deepEqual(r.depoisDeRecomecar, [330, true], 'JOGAR DE NOVO não devolveu o disco inteiro');
  });

  it('rede de segurança: nenhum pageerror', () => {
    assert.deepEqual(h.pageErrors, [], h.pageErrors.join(' | '));
  });
});
