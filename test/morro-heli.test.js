/* ================================================================
   O HELICÓPTERO E A TROPA DO MORRO (js/guarnicao.js, js/enemies.js, js/chefe.js).

   Dois pedidos que se cruzam. O dono decidiu que ninguém fere quem pilota
   (test/pve-heli.test.js continua valendo); e de helicóptero se matavam 14 soldados em 33 s
   sem um tiro de volta. A regra: quem só passa está fora de alvo; quem atira no morro, ou
   para em cima de alguém, leva tiro na LATARIA, de dois por vez, e tem de sair antes que
   ela acabe. Aqui o morro, os soldados, as caixas e a vida do helicóptero são os do jogo;
   de fora do código ficam a reta da cabine até o peito de cada um e o relógio.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { morroReal, noMorro, helicopteroNoMorro } = require('./helpers/morro-node');
const { noChefe } = require('./helpers/luta-chefe');

let M;
before(async () => { M = await morroReal(); });
const LUGARES = { meio: [490, 62, 25], porta: [455, 50, 22], sul: [500, 70, 60], baixo: [470, 44, 0], alto: [500, 95, 20] };
async function noAr(onde, { semente = 1, ...o } = {}) {
  const P = await noMorro(M, { semente, ...o }), olho = new P.THREE.Vector3(), alvo = new P.THREE.Vector3();
  P.item = await helicopteroNoMorro(P); if (onde) P.voar(...onde);
  P.gatilho = () => { P.tiro.pos.copy(P.player.pos); P.tiro.t = P.t; };
  P.veDaCabine = e => { const p = e.group.position; olho.copy(P.heli).y += 1.15; return e.alive && p.distanceTo(olho) < 110 && P.linhaLivre(olho, alvo.set(p.x, p.y + 1.2, p.z)); };
  P.deCima = e => e.group.position.distanceTo(P.heli);
  P.matar = () => { const [e] = P.G.tropa.filter(x => P.deCima(x) < 80 && P.veDaCabine(x)).sort((a, b) => P.deCima(a) - P.deCima(b)); if (e) e.damage(500, e.group.position.clone(), new P.THREE.Vector3(0, -1, 0.2), false); return !!e; };
  P.atirando = () => P.G.tropa.filter(e => e.alive && (e.avisoAte || e.burstLeft)).length;
  P.aviso = () => P.avisos.find(a => /HELICÓPTERO/.test(a.titulo));
  return P;
}

describe('Helicóptero sobre o morro', () => {
  it('quem só passa não leva tiro, nem baixo nem devagar; e ninguém corre para debaixo de quem está lá no alto', async () => {
    for (const [vel, alto, z] of [[27, 12, 0], [12, 14, 30], [8, 25, 0]]) {
      const P = await noAr(); let x = 385, y = M.heightAt(x, z) + alto; P.voar(x, y, z);
      P.passo(250 / vel, (t, dt) => { x += vel * dt; y += Math.max(-7 * dt, Math.min(8 * dt, Math.max(M.heightAt(x, z), P.groundAt(x, z, 200)) + alto - y)); P.voar(x, y, z); });
      assert.deepEqual([P.tracos.length, P.item.vida, P.golpes.length], [0, 2180, 0], `a ${vel} m/s e ${alto} m de altura`);
    }
    /* o alarme toca, e o chão debaixo dele é o último lugar onde o morro o soube */
    const P = await noAr(LUGARES.alto), chao = P.player.pos.clone(), longe = P.G.tropa.filter(e => e.group.position.distanceTo(chao) > 14), vieram = new Set();
    P.gatilho(); P.passo(1); P.tiro.t = -99; P.passo(45, () => { for (const e of longe) if (e.group.position.distanceTo(chao) < 9) vieram.add(e.name); });
    assert.ok(P.G.alarme.ligado, 'cenário: sem alarme ninguém iria a lugar nenhum'); assert.ok(vieram.size <= 1, `${vieram.size} foram para debaixo do helicóptero`);      // um guarda a boca de beco que fica ali; vinham seis
  });

  it('parado calado a menos de 25 m de alguém: seis segundos de graça, a tela avisa, e só então atiram, na lataria', async () => {
    const P = await noAr([490, 55, 25], { semente: 2 }); assert.ok(P.G.tropa.filter(e => P.deCima(e) < 25).length >= 4, 'cenário: ninguém perto');
    P.passo(6, () => { assert.ok(!P.atirando() && !P.tracos.length, `apontaram aos ${P.t.toFixed(1)} s`); });
    let n = 0; P.passo(12, () => { for (; n < P.V.balas.length; n++) { const { de, ponto } = P.V.balas[n]; assert.ok(P.G.tropa.some(e => Math.hypot(e.group.position.x - de.x, e.group.position.z - de.z) < 0.3), 'bala sem dono: a seta do golpe apontaria para o nada'); assert.ok(ponto.distanceTo(P.heli) < 7, `parou a ${ponto.distanceTo(P.heli).toFixed(1)} m da lataria`); } });
    const [b] = P.V.balas;
    assert.ok(b && b.t < 9, `primeira bala aos ${b && b.t.toFixed(1)} s`); assert.ok(P.aviso() && b.t - P.aviso().t > 0.4 && P.aviso().prio === 'perigo', 'a tela tinha de dizer antes');
    assert.equal(P.golpes.length, 0, 'feriu quem pilota'); assert.ok(P.item.vida < 2180);
  });

  /* 14 mortos em 33 s, e 2180 de vida em 2180. O piloto comum erra; o da campanha derruba
     um a cada 2,4 s, e o tempo tem de ser quase o mesmo para os dois */
  it('pairar atirando leva ao DANO CRÍTICO em meio minuto, dois por vez e sem ferir o piloto; e dali dá tempo de sair', async () => {
    const tempos = [];
    for (const [onde, mata] of [['meio', 99], ['porta', 3], ['sul', 3], ['baixo', 99]]) {
      const P = await noAr(LUGARES[onde]); let juntos = 0, prox = mata / 2, critico = 0;
      P.passo(50, t => { P.gatilho(); juntos = Math.max(juntos, P.atirando()); if (t > prox) prox = t + (P.matar() ? mata : 0.3); if (P.item.vida <= 2180 / 4) critico = t; return !critico; });
      assert.ok(critico > 22 && critico < 42, `${onde}: crítico aos ${critico.toFixed(0)} s`); assert.ok(juntos <= 2, `${onde}: ${juntos} de cada vez`); tempos.push(critico);
      /* acelera como o do jogo (js/heli.js: 27 m/s, amortecido em 1,8) */
      let v = 0, x = P.heli.x; const [, y, z] = LUGARES[onde]; P.passo(12, (_, dt) => { v += (27 - v) * (1 - Math.exp(-1.8 * dt)); x -= v * dt; P.voar(x, y, z); });
      assert.ok(P.item.vida > 300, `${onde}: saiu com ${P.item.vida.toFixed(0)}`); assert.equal(P.golpes.length, 0, 'feriu quem pilota');
      const n = P.tracos.length; P.passo(4); assert.equal(P.tracos.length, n, 'ainda atiram em quem já foi embora');
    }
    const media = tempos.reduce((a, t) => a + t, 0) / tempos.length; assert.ok(media > 25 && media < 35, `média ${media.toFixed(1)} s: ${tempos.map(t => t.toFixed(0))}`);
  });

  /* o olho passa por cima do parapeito e o cano não: um homem gastava 68 de 102 balas no muro dele */
  it('atrás de um parapeito que só o olho vence, procura de onde o CANO alcança, em vez de atirar no muro', async () => {
    let balas = 0, muro = 0, casos = 0;
    for (const onde of ['sul', 'porta', 'meio']) {
      const base = await noAr(LUGARES[onde]), s = base.G.tropa.find(e => e.guarda.papel === 'ronda').group.scale.y, cabine = base.heli.clone(), a = cabine.clone(), pontos = []; cabine.y += 1.15;
      for (const q of base.G.rotas.nos) for (const dz of [0, 0.4, -0.4]) { const y = base.groundAt(q.x, q.z + dz, q.y + 0.3), ve = h => base.linhaLivre(cabine, a.set(q.x, y + h * s, q.z + dz)); if (Math.abs(y - q.y) < 0.3 && ve(1.7) && !ve(1.45)) { pontos.push([q.x, y, q.z + dz]); break; } }
      for (const ponto of pontos.slice(0, 7)) {
        const P = await noAr(LUGARES[onde]), e = P.G.tropa.find(x => x.guarda.papel === 'ronda'); for (const x of P.G.tropa) if (x !== e) Object.assign(x, { alive: false, health: 0, deadT: 99, respawnT: Infinity });
        e.group.position.set(...ponto); P.passo(10, P.gatilho); casos++; balas += P.tracos.length; muro += P.tracos.filter(q => q.a.distanceTo(q.b) < 9).length;
      }
    }
    assert.ok(casos >= 15, `cenário: só ${casos} pontos assim`); assert.ok(balas > 20 && muro < balas * 0.25, `${muro} de ${balas} balas no muro da frente`);
  });

  it('quem não atira some: dos que se viam da cabine, sobram os que dão a cara', async () => {
    let antes = 0, depois = 0;
    for (const onde of ['meio', 'sul', 'porta']) { const P = await noAr(LUGARES[onde]); antes += P.G.tropa.filter(P.veDaCabine).length; P.passo(14, P.gatilho); depois += P.G.tropa.filter(P.veDaCabine).length; }
    assert.ok(antes >= 45, `cenário: só ${antes} à vista`); assert.ok(depois < antes * 0.55, `de ${antes} à vista, ${depois} continuavam lá 14 s depois`);
  });

  it('calou por oito segundos, longe de todos: param. Pousou: cada um volta ao posto. Desligado, nada disso existe', async () => {
    const P = await noAr(LUGARES.alto); assert.ok(P.G.tropa.every(e => P.deCima(e) > 25), 'cenário: longe de todos');
    P.passo(6, P.gatilho); const n = P.tracos.length; P.passo(22); const ult = P.tracos[P.tracos.length - 1].t;
    assert.ok(P.tracos.length > n && ult > 9 && ult < 16, `a última bala foi aos ${ult.toFixed(1)} s, com o último tiro dele aos 6`);
    const fora = () => P.G.tropa.filter(e => e.guarda.papel !== 'ronda' && (Math.hypot(e.group.position.x - e.guarda.x, e.group.position.z - e.guarda.z) > 8.1 || Math.abs(e.group.position.y - e.guarda.y) > 1.7));
    P.state.flying = false; P.heli.set(1e6, 0, 1e6); P.por(380, 20); P.passo(90, () => fora().length > 0); assert.deepEqual(fora().map(e => e.name), [], 'não voltaram');
    const Q = await noAr(LUGARES.meio, { guarnicao: { contraHeli: false } }); Q.passo(20, Q.gatilho); assert.deepEqual([Q.tracos.length, Q.item.vida], [0, 2180]);
  });

  /* ele se escondia do chão debaixo do helicóptero: da altura da sala, 17 de 60 s à vista, sem reagir */
  it('o chefe se esconde de onde o helicóptero está', async () => {
    const P = await noChefe(M, { semente: 1, guardas: 0 }); await helicopteroNoMorro(P); P.voar(505, 57, 30); P.andar(3);
    const e = P.C.e, olho = P.heli.clone(), alvo = new P.THREE.Vector3(); olho.y += 1.15; let vista = 0, prox = 0;
    P.andar(30, (t, dt) => { const p = e.group.position; if (![1.25, 1.9].some(h => P.linhaLivre(olho, alvo.set(p.x, p.y + h, p.z)))) return; vista += dt; if (t < prox) return; prox = t + 0.35; P.tiro.pos.copy(P.player.pos); P.tiro.t = P.t; e.damage(26, alvo.clone(), new P.THREE.Vector3(1, 0, 0), false); });
    assert.ok(P.C.acordado(), 'cenário: o piloto não o viu'); assert.ok(vista < 4, `${vista.toFixed(1)} de 30 s na mira`);
  });
});
