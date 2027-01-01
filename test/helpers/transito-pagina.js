/* O palco dos testes do trânsito (test/transito e test/transito-volante): o jogo solo com o trânsito ligado, sem inimigo nem
   evento, e `window.D` com o que os dois usam. */
'use strict';
/* global D */
const { bootGame } = require('./harness');

async function palcoDoTransito(port) {
  const h = await bootGame({ port, online: false, transito: true });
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
      /* a seta: a ordem pedida, e se o disco aceso é o do lado dela (medido na malha: +z é a direita do carro). 'A' é o
         pisca-alerta (`v.alerta`): os dois discos juntos, acesos ou apagados; um só aceso é seta, e conta como trocada */
      setas(v) {
        if (v) { while (G.Car.prepararLentes(v)); const lado = m => { m.geometry.computeBoundingBox(); return Math.sign(m.geometry.boundingBox.min.z + m.geometry.boundingBox.max.z); }; D.sv = [v, v.lentes.seta.map(lado)]; D.st = { ordem: '', acesa: 0, apagada: 0, trocada: 0, alertaAcesa: 0, alertaApagada: 0 }; return; }
        const [c, lados] = D.sv, o = D.st, q = c.alerta ? 'A' : c.seta || 0; if (o.ultima !== q) { o.ordem += (o.ordem && ',') + q; o.ultima = q; }
        let on = 0; c.lentes.seta.forEach((m, i) => { if (m.visible && m.parent) { on++; if (q !== 'A' && lados[i] !== q) o.trocada++; } });
        if (q === 'A') { if (on === 1) o.trocada++; else o[on ? 'alertaAcesa' : 'alertaApagada']++; } else if (q) o[on ? 'acesa' : 'apagada']++; else if (on) o.trocada++;
      },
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
  return h;
}

module.exports = { palcoDoTransito };
