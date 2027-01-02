/* ================================================================
   O FRENTISTA E O TRÂNSITO QUE ABASTECE, no jogo solo com o trânsito ligado. O carro é guiado pelo motorista de verdade
   (js/transito.js) desde 120 m antes do posto, e o teste só OBSERVA:

   - ele serve de lado e ATRÁS do meio do carro (adiante dele o motorista o veria como gente na faixa e não sairia);
   - quando o carro sai da bomba ele já largou o bico, e a lataria nunca encosta no corpo dele;
   - o carro volta para a faixa no tempo de sempre (com o frentista e sem ele).
   REINJEÇÕES: `atras` ignorado no `lugarAoLado`; `o.enche > F.TRANSITO_S` sempre verdadeiro no `update`.
   ================================================================ */
/* global D */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME } = require('./helpers/harness');
const { palcoDoTransito } = require('./helpers/transito-pagina');

describe('O frentista atende o trânsito', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h; const r = {};
  before(async () => {
    h = await palcoDoTransito(29761);
    await h.play(async () => {
      D.upd = D.G.Frentista.update;
      /* um carro do trânsito sai de 120 m antes do posto e para na bomba; 45 s de jogo por tentativa (metade deles não quer abastecer) */
      D.abastecer = com => {
        const G = D.G, B = D.Tr.posto, E = D.E, F = G.Frentista, fc = F.quem(); F.update = com ? D.upd : () => {}; G.Civis.recomecar(); F.recomecar();
        const eixo = D.por(B.s, 24 * B.dir * -1); let c = null; D.olhar(eixo.x, eixo.z);
        for (let k = 0; k < 14 && (!c || c.dir !== B.dir); k++) c = D.carro();
        if (!c || c.dir !== B.dir) return { nada: 'nenhum carro na mão do posto' };
        const vem = E.pontoEm(B.s - B.dir * 60); D.olhar(vem.x, vem.z);
        const pousa = s => { const v = c.v, o = v.chassisBody, a = E.pontoEm(s), g = Math.atan2(-a.tz * B.dir, a.tx * B.dir), x = a.x - a.tz * B.dir * 1.9, z = a.z + a.tx * B.dir * 1.9; G.Car.wake(v); o.position.set(x, D.MP.heightAt(x, z) + 0.9, z); o.quaternion.set(0, Math.sin(g / 2), 0, Math.cos(g / 2)); o.velocity.set(a.tx * B.dir * 9, 0, a.tz * B.dir * 9); o.angularVelocity.set(0, 0, 0); o.previousPosition.copy(o.position); o.interpolatedPosition.copy(o.position); o.previousQuaternion.copy(o.quaternion); o.interpolatedQuaternion.copy(o.quaternion); };
        const o = { com, nome: c.v.cfg.name, fases: [], folga: 99, servindo: 0, adiante: 0, comOBico: 0, saiu: null, volta: null };
        for (let k = 0; k < 12 && o.saiu === null; k++) {
          c.foi = false; c.posto = 0; c.q.s = B.s - B.dir * 120; pousa(c.q.s); c.q.faixa = 1.9; c.q.acerto = 0; let foi = false;
          for (let i = 0; i < 60 * 45; i++) {
            window.QA.tick(1); if (!D.Tr.rodando.includes(c)) return { ...o, nada: 'o carro sumiu da lista' };
            if (c.posto) foi = true; if (!foi && (c.q.s - B.s) * B.dir > 5) break;
            if (o.fases[o.fases.length - 1] !== F.fase) o.fases.push(F.fase);
            const p = fc.group.position, b = c.v.chassisBody, q = b.quaternion, fx = 1 - 2 * (q.y * q.y + q.z * q.z), fz = 2 * (q.x * q.z - q.w * q.y), n = Math.hypot(fx, fz), dx = p.x - b.position.x, dz = p.z - b.position.z;
            const u = (dx * fx + dz * fz) / n, w = (-dx * fz + dz * fx) / n;
            o.folga = Math.min(o.folga, +(Math.hypot(Math.max(Math.abs(u) - c.v.cfg.half[0], 0), Math.max(Math.abs(w) - c.v.cfg.half[2], 0)) - 0.3).toFixed(2));
            if (F.fase === 'bico' || F.fase === 'rodo' || F.fase === 'encosta') { o.servindo++; if (u > 0) o.adiante++; if (c.posto === 3) o.comOBico++; }
            if ((c.q.s - B.s) * B.dir > 60) { if (foi) { o.saiu = +(i / 60).toFixed(1); o.volta = +(c.q.lado * c.dir).toFixed(1); } break; }
          }
        }
        return o;
      };
    });
    r.com = await h.play(() => D.abastecer(true)); r.sem = await h.play(() => D.abastecer(false));
    console.log('      ' + JSON.stringify(r));
  });
  after(async () => { if (h) await h.close(); });

  it('serve de lado e atrás do meio do carro, sem a lataria encostar nele', () => {
    assert.ok(!r.com.nada, r.com.nada); assert.ok(r.com.servindo > 60, `serviu ${r.com.servindo} quadros: ${r.com.fases}`);
    assert.equal(r.com.adiante, 0, `${r.com.adiante} quadros servindo adiante do meio do carro`);
    assert.ok(r.com.folga > 0.05, `a lataria chegou a ${r.com.folga} m do corpo dele`);
  });
  it('quando o carro sai da bomba ele já largou o bico', () => assert.equal(r.com.comOBico, 0, `${r.com.comOBico} quadros de bico na mão com o carro saindo`));
  it('o carro volta para a faixa no tempo de sempre', () => {
    assert.ok(!r.sem.nada, r.sem.nada); assert.ok(r.com.saiu !== null && r.sem.saiu !== null, 'não passou do posto');
    assert.ok(Math.abs(r.com.saiu - r.sem.saiu) < 8, `com ele ${r.com.saiu} s, sem ele ${r.sem.saiu} s`);
    assert.ok(r.com.volta > 0.3, `voltou a ${r.com.volta} m do eixo`);
  });
});
