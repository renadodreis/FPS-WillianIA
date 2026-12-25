/* ================================================================
   A PATRULHA (js/patrulha.js) com js/enemies.js de verdade, no mapa de
   verdade (test/helpers/cidade-node.js): chega de onde não se vê, caça, um
   atira por vez, e some longe da vista quando a procura acaba.

   A régua de "fora da vista" é a mesma reta do jogo (paredes e relevo) com o
   campo do olho do jogador; o tiro de cada robô é o `burstLeft`/`avisoAte` do
   js/enemies.js, que é o que dispara `enemyFire`.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { cidadeReal, naCidade } = require('./helpers/cidade-node');
const { importar } = require('./helpers/pve-mundo');

let M, L;
before(async () => { M = await cidadeReal(); L = await importar('citylayout.js'); });

const vivos = P => P.Patrulha.robos.filter(e => e.alive);
const visto = (P, e) => { const p = e.group.position; return P.ve(p.x, p.y + 1.9, p.z) || P.ve(p.x, p.y + 1, p.z); };
/* `cidade`: o jogador perto da praça, olhando para a torre e andando para lá (há onde se
   esconder adiante dele). `campo`: no descampado ao sul da cidade, olhando para longe dela
   (87 % do chão em volta, de 40 a 100 m, está à vista — a sonda que escolheu o lugar) */
const LUGAR = { cidade: [-300, 190, -340, 130], campo: [-300, 225, -300, 400] };
async function crime({ onde = 'cidade', ...opcoes } = {}) {
  const P = await naCidade(M, { inimigos: true, ...opcoes }), [x, z, ax, az] = LUGAR[onde];
  P.por(x, z); P.olhar(ax, P.groundAt(ax, az) + 1.6, az); P.rumo = Math.atan2(P.frente.x, P.frente.z);
  P.passo(0.5);
  const c = P.Civis.list[0];
  c.damage(500, c.group.position, null, false);
  return P;
}

describe('Patrulha', () => {
  it('na carga: quatro robôs azuis e cinza-claros, guardados (mortos, invisíveis, fora do minimapa)', async () => {
    const P = await naCidade(M, { inimigos: true });
    const R = P.Patrulha.robos;
    assert.equal(R.length, 4);
    assert.deepEqual(R.map(e => e.corpo.tinta.getHex()), [0x1f3d7a, 0xd8dde4, 0x1f3d7a, 0xd8dde4]);
    for (const e of R) { assert.equal(e.alive, false); assert.equal(e.group.visible, false); assert.equal(e.heavy, true); assert.equal(e.peso, 3); }
    P.passo(30);
    assert.equal(vivos(P).length, 0, 'robô saiu sem crime');
  });

  it('6 a 8 s depois do crime chega o par, longe e de onde o jogador não vê, adiante do rumo dele', async () => {
    const P = await crime(); let chegou = -1;
    P.passo(10, t => {
      const v = vivos(P);
      if (v.length && chegou < 0) {
        chegou = t;
        for (const e of v) {
          const p = e.group.position, d = Math.hypot(p.x - P.player.pos.x, p.z - P.player.pos.z);
          assert.ok(!visto(P, e), `${e.name} nasceu à vista`);
          assert.ok(!L.isCityFootprint(p.x, p.z), `${e.name} nasceu dentro de prédio`);
          assert.ok(d >= 55 && d <= 95, `${e.name} nasceu a ${d.toFixed(1)} m`);
          const desvio = Math.abs(Math.atan2(Math.sin(Math.atan2(p.x - P.player.pos.x, p.z - P.player.pos.z) - P.rumo), Math.cos(Math.atan2(p.x - P.player.pos.x, p.z - P.player.pos.z) - P.rumo)));
          assert.ok(desvio <= 1.11, `${e.name} nasceu a ${(desvio * 57.3).toFixed(0)}° do rumo`);
        }
      }
    });
    assert.ok(chegou - 0.5 >= 6 && chegou - 0.5 <= 8.05, `chegou ${(chegou - 0.5).toFixed(2)} s depois do crime`);
    assert.equal(vivos(P).length, 2);
  });

  it('no descampado, com o chão adiante à vista, o par nasce onde o jogador não vê', async () => {
    const P = await crime({ onde: 'campo' });
    let chegou = false;
    P.passo(10, () => {
      for (const e of vivos(P)) if (!chegou) { assert.ok(!visto(P, e), `${e.name} nasceu à vista`); }
      if (vivos(P).length) chegou = true;
    });
    assert.ok(chegou);
  });

  it('ninguém nasce dentro de prédio da cidade nem de casa do morro: cem chamadas em volta da praça', async () => {
    const P = await crime(), ruins = [];
    for (let k = 0; k < 100; k++) {
      const a = k * 2.399, x = -340 + Math.sin(a) * 30, z = 130 + Math.cos(a) * 30;
      P.por(x, z); P.olhar(-340, 3, 130); P.rumo = a + Math.PI;
      const q = P.Patrulha.lugar();
      if (q && L.isCityFootprint(q.x, q.z)) ruins.push(`${q.x.toFixed(1)}, ${q.z.toFixed(1)}`);
    }
    assert.deepEqual(ruins, []);
  });

  it('caça: chega perto, acha o jogador e ataca — e nunca dois atiram ao mesmo tempo', async () => {
    const P = await crime(); let juntos = 0, dMin = Infinity, quadros = 0, corre = 0;
    const onde = new Map();
    P.passo(60, (t, dt) => {
      /* quem persegue CORRE: a velocidade de verdade do corpo, medida no chão, em janelas de 1 s */
      for (const e of vivos(P)) {
        const a = onde.get(e), p = e.group.position;
        if (!a || t - a.t >= 1) { if (a && a.fsm === 'PERSEGUIR' && e.fsm === 'PERSEGUIR') corre = Math.max(corre, Math.hypot(p.x - a.x, p.z - a.z) / (t - a.t)); onde.set(e, { x: p.x, z: p.z, t, fsm: e.fsm }); }
        else if (e.fsm !== 'PERSEGUIR') a.fsm = e.fsm;
      }
      const at = vivos(P).filter(e => e.burstLeft > 0 || e.avisoAte > 0).length;
      if (at > 1) juntos++;
      if (at) quadros++;
      for (const e of vivos(P)) dMin = Math.min(dMin, e.group.position.distanceTo(P.player.pos));
    });
    assert.equal(juntos, 0, `${juntos} quadros com dois robôs atirando`);
    assert.ok(corre > 3.8, `quem persegue anda a ${corre.toFixed(2)} m/s`);
    assert.ok(dMin < 40, `o mais perto ficou a ${dMin.toFixed(1)} m`);
    assert.ok(P.golpes.length > 5, `${P.golpes.length} tiros acertaram`);
    assert.ok(quadros > 60, 'quase não atiraram');
    assert.ok(P.W.estado.vistoEm > 10, 'nenhum robô o viu');
  });

  it('o nível sobe o tamanho da patrulha: 3 robôs no nível 2 e 4 no nível 3, pelos reforços', async () => {
    const P = await crime();
    P.passo(9);
    P.Civis.list[1].damage(500, P.Civis.list[1].group.position, null, false);
    P.Civis.list[2].damage(500, P.Civis.list[2].group.position, null, false);
    assert.equal(P.W.nivel, 3);
    let max = 0;
    P.passo(35, () => { max = Math.max(max, vivos(P).length); });
    assert.equal(max, 4);
  });

  it('robô abatido é crime também, e o corpo fica enquanto o jogador olha; some quando ele vira', async () => {
    const P = await crime({ onde: 'campo' });
    let e = null;
    P.passo(40, () => { e = vivos(P).find(r => visto(P, r) || r.group.position.distanceTo(P.player.pos) < 30); if (e) return false; });
    assert.ok(e, 'nenhum robô chegou');
    const olhar = () => P.olhar(e.group.position.x, e.group.position.y + 0.4, e.group.position.z);
    olhar();
    assert.ok(visto(P, e), 'o robô do teste não está à vista');
    e.damage(1e4, e.group.position.clone(), new P.THREE.Vector3(1, 0, 0), false);
    assert.equal(P.W.nivel, 2);
    let some = 0;
    P.passo(15, () => { olhar(); if (!e.group.visible) some++; });
    assert.equal(some, 0, 'o corpo sumiu à vista');
    P.olhar(2 * P.olho.x - e.group.position.x, P.olho.y, 2 * P.olho.z - e.group.position.z);
    P.passo(0.2);
    assert.equal(e.group.visible, false);
    assert.equal(e.patrulha.fase, 'GUARDADO');
  });

  it('acabou o tempo: quem está vivo se retira, não some enquanto o jogador olha, e some quando ele vira', async () => {
    const P = await crime({ onde: 'campo' });
    P.passo(25);
    const R = vivos(P);
    assert.ok(R.length >= 1);
    P.W.estado.resta = 0.05;
    let sumiuAVista = 0, longe = 0, vistoLonge = 0;
    /* o jogador acompanha o primeiro: em campo aberto ele se afasta à vista. Guardado, o robô vai
       para debaixo do mapa: quem estava à vista é o do quadro ANTERIOR */
    const e = R[0], antes = new Map(R.map(r => [r, visto(P, r)]));
    P.passo(45, () => {
      if (e.alive) { P.olhar(e.group.position.x, e.group.position.y + 1.5, e.group.position.z); longe = Math.max(longe, e.group.position.distanceTo(P.player.pos)); }
      for (const r of R) {
        if (r.alive) { const v = visto(P, r); antes.set(r, v); if (v && r.group.position.distanceTo(P.player.pos) > 90) vistoLonge++; } else if (antes.get(r)) { sumiuAVista++; antes.set(r, false); }
      }
    });
    assert.equal(P.W.nivel, 0);
    assert.ok(longe > 90, `afastou-se só ${longe.toFixed(1)} m`);
    assert.ok(vistoLonge > 30, `só ${vistoLonge} quadros à vista a mais de 90 m: o caso não testa nada`);
    assert.equal(sumiuAVista, 0, 'sumiu à vista');
    P.olhar(2 * P.olho.x - e.group.position.x, P.olho.y, 2 * P.olho.z - e.group.position.z);
    P.passo(10);
    assert.equal(vivos(P).length, 0, `${vivos(P).length} ainda no mapa`);
  });

  it('a morte do jogador e o JOGAR DE NOVO acabam com a caça; o recomeço guarda todos na hora', async () => {
    const P = await crime();
    P.passo(12);
    P.player.dead = true; P.passo(0.1);
    assert.equal(P.W.nivel, 0);
    for (const e of vivos(P)) assert.equal(e.patrulha.fase, 'RECUA');
    P.player.dead = false;
    P.Patrulha.recomecar(); P.W.recomecar();
    for (const e of P.Patrulha.robos) { assert.equal(e.alive, false); assert.equal(e.group.visible, false); }
    P.passo(20);
    assert.equal(vivos(P).length, 0);
  });

  it('fora do solo não há patrulha', async () => {
    const P = await crime();
    P.passo(9); assert.ok(vivos(P).length);
    P.solo = false; P.passo(0.1);
    assert.equal(vivos(P).length, 0);
    for (const e of P.Patrulha.robos) assert.equal(e.group.visible, false);
  });

  it('a tropa do morro briga com o jogador e não mata morador', async () => {
    const P = await naCidade(M, { inimigos: true, tropa: true });
    const moradores = P.Civis.list.filter(c => c.L.onde === 'morro');
    assert.ok(moradores.length >= 4);
    const m = moradores[0];
    P.por(m.L.x - 6, m.L.z); P.olhar(m.L.x, m.L.y + 1, m.L.z);
    P.atirar();
    P.passo(40, t => { if (Math.floor(t * 2) % 2) P.atirar(); });
    assert.ok(P.golpes.length > 0, 'a tropa não atirou no jogador');
    for (const c of moradores) assert.equal(c.alive, true);
    assert.equal(P.W.nivel, 0);
  });
});
