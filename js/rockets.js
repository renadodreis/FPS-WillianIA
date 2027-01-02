//# allFunctionsCalledOnLoad
/* ================================================================
   FOGUETES da bazuca — projétil físico com rastro de fumaça
   ================================================================ */
import * as THREE from 'three';
import { pularEscondido } from './matrizes.js';

/* 60 m/s (era 34): a 34 m/s, com a gravidade de 2,5, o foguete mirado num
   helicóptero a 27 m/s errava por 30 a 78 m e caía 15 m em 120 m de voo.
   O BR usa este número para cronometrar a explosão remota. */
export const ROCKET_SPEED = 60;
/* folga da espoleta sobre a esfera de acerto: o foguete tem 0,1 m de
   diâmetro e a ogiva estoura de raspão (laudo das armas) */
export const ESPOLETA = 0.35;

export function createRockets(deps) {
  const { rand, _v1, _v2, heightAt, FX, scene, Structures, player, Enemies, Grenades, Boss, Bosses = [], extraTargets = [], Corpo = null } = deps;
  const pool = [];
  const _prevR = new THREE.Vector3(); // posição anterior do foguete (temp exclusivo)
  const _segR = new THREE.Vector3();
  const _dirR = new THREE.Vector3(), _toqueR = new THREE.Vector3(), _vR = new THREE.Vector3();
  const direto = { alvo: null, parte: null, lista: null };
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3a3f3a, roughness: 0.5 });
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 8), bodyMat);
    body.rotation.x = Math.PI / 2; m.add(body);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.13, 8), new THREE.MeshStandardMaterial({ color: 0xc8581e, roughness: 0.4 }));
    tip.rotation.x = -Math.PI / 2; tip.position.z = -0.22; m.add(tip);
    pularEscondido(m).visible = false;
    m.userData.__rocket = true; // marcador de leitura p/ QA (trajetória nos testes)
    scene.add(m);
    pool.push({ m, vel: new THREE.Vector3(), live: false, smokeAcc: 0 });
  }
  function fire(from, dir) {
    const r = pool.find(p => !p.live);
    if (!r) return;
    r.live = true; r.m.visible = true;
    r.m.position.copy(from);
    r.vel.copy(dir).multiplyScalar(ROCKET_SPEED);
    r.andou = false;
    r.smokeAcc = 0;            // RESET: item reutilizado do pool não herda o acumulador
    r.m.lookAt(_v1.copy(from).add(dir));
  }
  function detonate(r, quem = null) {
    r.live = false; r.m.visible = false;
    Grenades.explode(r.m.position, 'BAZUCA', quem); // UMA explosão por foguete (live=false já feito)
  }
  /* ESPOLETA NO CORPO DESENHADO. Ela media a distância até os PÉS (1,52 m do
     pé, 2,6 m no chefe): mirado no peito, o foguete atravessava robô, Colosso
     e Visitante e estourava 38 a 241 m atrás. Agora o passo do foguete é um
     segmento varrido contra as esferas de acerto de cada alvo (as mesmas da
     bala: js/corpo.js), com a folga da ogiva. Alvo sem esferas cai na conta
     antiga, pela posição. Devolve o 1º toque ao longo do passo, ou -1. */
  let toqueT = Infinity;
  function contraEsferas(esferas, a, len, alvo, lista) {
    for (const s of esferas) {
      const R = s.r + ESPOLETA;
      _vR.copy(s.c).sub(a);
      const proj = _vR.dot(_dirR);
      const perp2 = _vR.lengthSq() - proj * proj;
      if (perp2 > R * R) continue;
      const t = Math.max(0, proj - Math.sqrt(R * R - perp2));
      if (t > len || t >= toqueT) continue;
      toqueT = t; direto.alvo = alvo; direto.parte = s.part || null; direto.lista = lista;
    }
  }
  function perto(c, a, len, raio) {    // o alvo está a menos de `raio` do passo? (poupa as esferas dos longe)
    _vR.copy(c).sub(a);
    const proj = Math.min(len, Math.max(0, _vR.dot(_dirR)));
    return _vR.addScaledVector(_dirR, -proj).lengthSq() < raio * raio;
  }
  function esferasDe(alvo, a, len) {
    if (Corpo && alvo.group) return Corpo.naReta(alvo, a, _dirR, len);
    return typeof alvo.hitSpheres === 'function' ? alvo.hitSpheres() : null;
  }
  function varrer(alvo, c, a, len, raio, lista, legado) {
    if (!perto(c, a, len, raio)) return;
    const esf = esferasDe(alvo, a, len);
    if (esf && esf.length) { contraEsferas(esf, a, len, alvo, lista); return; }
    // sem corpo declarado: a regra de antes, na ponta do passo
    _vR.copy(a).addScaledVector(_dirR, len);
    if (c.distanceToSquared(_vR) < legado && len < toqueT) { toqueT = len; direto.alvo = alvo; direto.parte = null; direto.lista = lista; }
  }
  function toqueNoCorpo(a, b) {
    _dirR.copy(b).sub(a);
    const len = _dirR.length();
    toqueT = Infinity; direto.alvo = null; direto.parte = null; direto.lista = null;
    if (len < 1e-6) return -1;
    _dirR.multiplyScalar(1 / len);
    for (const e of Enemies.list) if (e.alive) varrer(e, e.group.position, a, len, 5, 'inimigo', 2.3);
    if (Boss.alive && !Bosses.includes(Boss)) varrer(Boss, Boss.pos(), a, len, 14, 'chefe', 6.76);
    for (const B of Bosses) if (B.alive) varrer(B, B.pos(), a, len, 14, 'chefe', 6.76);
    for (const x of extraTargets) if (x.alive && x.enabled !== false) varrer(x, x.pos(), a, len, 5, 'extra', 2.3);
    const rps = typeof window !== 'undefined' && window.__MP_remotePlayers;
    if (rps) for (const rp of rps) if (rp.alive) varrer(rp, rp.group.position, a, len, rp.isBoss ? 14 : 5, rp.isBoss ? 'chefe' : 'remoto', 4);
    return toqueT === Infinity ? -1 : toqueT;
  }
  // integra UM passo de tempo pequeno: gravidade + varredura de segmento contra
  // terreno/estruturas (sem atravessar parede) + espoletas. Explode no 1º impacto.
  function stepRocket(r, h) {
    r.vel.y -= 2.5 * h;
    _prevR.copy(r.m.position);                 // posição anterior (checa parede no caminho)
    r.m.position.addScaledVector(r.vel, h);
    r.smokeAcc += h;
    if (r.smokeAcc > 0.03) {
      r.smokeAcc = 0;
      FX.spawnParticle(r.m.position, _v2.set(rand(-0.5, 0.5), rand(0.2, 0.8), rand(-0.5, 0.5)), 0x9b958c, 0.16, 0.5, -0.3);
    }
    if (api.aoPassar) api.aoPassar(_prevR, r.m.position);
    let boom = r.m.position.y < heightAt(r.m.position.x, r.m.position.z) + 0.2; // terreno
    /* a ponta da ogiva vai 3 cm à frente do passo: a 60 m/s o passo é de 0,5 m,
       e o passo que termina EXATAMENTE na face não a conta (t = comprimento), e o
       seguinte, que nasce nela, também não (t = 0) */
    _segR.copy(r.vel).normalize();
    _toqueR.copy(r.m.position).addScaledVector(_segR, 0.03);
    if (!boom && Structures.segBlocked(_prevR, _toqueR)) {                       // parede/telhado/laje
      _segR.copy(_toqueR).sub(_prevR);
      const segLen = _segR.length();
      if (segLen > 1e-5 && typeof Structures.rayHit === 'function') {
        _segR.multiplyScalar(1 / segLen);
        const hitD = Structures.rayHit(_prevR, _segR, segLen);
        /* 4 cm antes da face, SEMPRE: se o passo anterior já parou rente a ela, o
           recuo volta pelo caminho que o foguete acabou de fazer (no 1º passo
           não há caminho: fica na boca) */
        if (Number.isFinite(hitD)) r.m.position.copy(_prevR).addScaledVector(_segR, Math.max(r.andou ? -0.04 : 0, Math.min(segLen, hitD) - 0.04));
        else r.m.position.copy(_prevR);       // exatamente no ponto de impacto
      } else r.m.position.copy(_prevR);
      boom = true;
    }
    r.andou = true;
    // o corpo antes da parede: a parede já recuou a ponta do passo até a face dela
    const t = toqueNoCorpo(_prevR, r.m.position);
    if (t >= 0) {
      _toqueR.copy(_prevR).addScaledVector(_dirR, t);
      r.m.position.copy(_toqueR);
      detonate(r, direto);
      return;
    }
    if (boom || r.m.position.distanceTo(player.pos) > 340) detonate(r);
  }
  function update(dt) {
    const STEP = 1 / 120; // passo fixo: resultado estável entre 30/60/120 FPS e sem tunneling
    for (const r of pool) {
      if (!r.live) continue;
      let remaining = Math.min(dt, 0.25); // clamp anti-“spiral of death” em travadas
      while (remaining > 1e-6 && r.live) {
        const h = Math.min(STEP, remaining);
        remaining -= h;
        stepRocket(r, h);
      }
      if (r.live) r.m.lookAt(_v1.copy(r.m.position).add(r.vel)); // aponta na direção da velocidade
    }
  }
  /* Tira do ar sem detonar — reinício de partida (ver createGrenades.clear).
     Detonar aqui aplicaria dano de área no jogador que acabou de reaparecer. */
  function clear() {
    for (const r of pool) { r.live = false; r.m.visible = false; r.vel.set(0, 0, 0); r.smokeAcc = 0; }
  }
  /* `aoPassar(de, ate)`: cada passo do foguete, para quem atravessa o que não segura nada (js/quebraveis.js: o vidro) */
  const api = { fire, update, clear, speed: ROCKET_SPEED, aoPassar: null };
  return api;
}
