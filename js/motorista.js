//# allFunctionsCalledOnLoad
/* ================================================================
   QUEM DIRIGE: um corpo sentado, com as mãos no volante e o pé no pedal.

   O carro andava vazio. O boneco online some quando o jogador entra num veículo
   (br-game.js), e em VR não havia braço nem perna: uma cabine sem ninguém.

   O corpo é todo por código e serve aos três casos: o MEU em VR (sem a cabeça,
   que é a do jogador), o meu no monitor e no celular (visto pela câmera de trás)
   e o dos OUTROS. Senta no `OLHO` de js/cabines.js e alcança o volante que
   estiver lá; os braços dobram por dois ossos e as mãos giram COM o aro.

   Nove peças rígidas de um material só, com geometria compartilhada: em VR o
   lote (js/lotecena.js) as leva junto com o carro, sem comando próprio. Nascem no
   menu, uma por quadro (`preparar`): na hora em que alguém sentava, até outro
   jogador no meio da partida, eram 33 ms num quadro só.
   ================================================================ */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { noSeed } from './meshutils.js';
import { pularEscondido } from './matrizes.js';
import { OLHO, SOL } from './cabines.js';

const FARDA = 0x59613f, FARDA2 = 0x4a5136, COLETE = 0x33372b, LUVA = 0x24272b, SOLA = 0x1a1816, BOTA = 0x2f2822, CASCO = 0x3f4632, VISEIRA = 0x11151a, PELE = 0xb9835a;
const BRACO = 0.285, ANTE = 0.265;                 // ombro–cotovelo, cotovelo–punho
const RAIO_ARO = 0.017;
/* até onde a mão vai com o aro; daí em diante ela fica e o aro passa por dentro dela. A
   que desce vai longe. A que SOBE para antes do alto do volante, como quem empurra e
   puxa: lá em cima ela ficava na frente do velocímetro, em plena curva */
const MAO_MAX = 1.8, MAO_SOBE = 0.7;

const v3 = (x, y, z) => new THREE.Vector3(x, y, z), CIMA = v3(0, 1, 0);
function pintar(g, hex) {
  if (g.index) g = g.toNonIndexed();
  g.deleteAttribute('uv');
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3), nor = g.attributes.normal;
  // a face de baixo mais escura: é a sombra que o corpo faz em si mesmo
  for (let i = 0; i < n; i++) { const k = 1 - 0.28 * Math.max(0, -nor.getY(i)); a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
/* membro afinado de `a` até `b`, com as pontas redondas */
function membro(a, b, ra, rb, hex) {
  const d = b.clone().sub(a), L = d.length(), pts = [];
  for (let i = 0; i <= 3; i++) { const t = i / 3 * Math.PI / 2; pts.push(new THREE.Vector2(Math.sin(t) * ra, -Math.cos(t) * ra)); }
  for (let i = 0; i <= 3; i++) { const t = i / 3 * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(t) * rb, L + Math.sin(t) * rb)); }
  pts[0].x = pts[7].x = 0;
  const g = new THREE.LatheGeometry(pts, 10);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(CIMA, d.normalize())).translate(a.x, a.y, a.z);
  return pintar(g, hex);
}
const bloco = (x, y, z, sx, sy, sz, hex, rz = 0) => pintar(new RoundedBoxGeometry(sx, sy, sz, 1, Math.min(sx, sy, sz) * 0.32).rotateZ(rz).translate(x, y, z), hex);
const solda = l => mergeGeometries(l, false);
const junta = l => mergeVertices(solda(l));        // 21 mil vértices viram 4 mil: o desenho é o mesmo

/* A mão fechada no aro. Eixos: Y corre pelo aro (polegar para cima), X sai do
   centro do volante, Z vem para o motorista. */
function punhoFechado(vira) {
  const p = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.TorusGeometry(RAIO_ARO + 0.011, 0.0112 - i * 0.0006, 7, 11, 4.3);
    g.rotateX(Math.PI / 2).rotateY(-0.5).translate(0, 0.031 - i * 0.0205, 0);
    p.push(pintar(g, LUVA));
  }
  p.push(bloco(0.034, 0.002, 0.021, 0.03, 0.086, 0.056, LUVA));                            // dorso
  p.push(membro(v3(0.022, 0.03, 0.03), v3(-0.004, 0.066, 0.024), 0.0145, 0.0115, LUVA));   // polegar sobre o aro
  p.push(membro(v3(0.04, -0.004, 0.032), v3(0.062, -0.012, 0.062), 0.03, 0.031, LUVA));    // punho da luva
  p.push(bloco(0.049, 0.004, 0.036, 0.012, 0.052, 0.036, COLETE, 0));                      // reforço dos nós
  const g = solda(p);
  if (vira) {        // mão esquerda: espelho em Y, com os triângulos virados
    g.scale(1, -1, 1);
    for (const n of ['position', 'normal', 'color']) {
      const a = g.attributes[n].array;
      for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; }
    }
  }
  return mergeVertices(g);
}
const PUNHO_NA_MAO = v3(0.062, -0.012, 0.062);

/* medidas em relação ao OLHO */
const PESCOCO = v3(-0.1, -0.17, 0), OMBRO = v3(-0.1, -0.29, 0.19), QUADRIL = v3(-0.2, -0.7, 0.1);
const manga = (La, r1, r2, hex) => membro(v3(0, 0, 0), v3(0, La, 0), r1, r2, hex);
function tronco() {
  const s = (p, l) => v3(p.x, p.y, p.z * l), corpo = [];
  const peito = v3(-0.15, -0.38, 0), bacia = v3(-0.21, -0.68, 0);
  corpo.push(bloco(peito.x, peito.y, 0, 0.23, 0.36, 0.38, FARDA, -0.1), bloco(bacia.x + 0.02, bacia.y + 0.1, 0, 0.21, 0.26, 0.33, FARDA2, -0.1));
  corpo.push(bloco(peito.x + 0.035, peito.y - 0.03, 0, 0.22, 0.31, 0.31, COLETE, -0.1));
  for (const z of [-0.09, 0, 0.09]) corpo.push(bloco(peito.x + 0.155, peito.y - 0.09, z, 0.05, 0.13, 0.075, FARDA2, -0.1));
  corpo.push(membro(v3(-0.12, -0.25, 0), PESCOCO, 0.066, 0.06, FARDA2));
  for (const l of [-1, 1]) {
    corpo.push(membro(s(v3(-0.12, -0.24, 0.1), l), s(OMBRO, l), 0.07, 0.075, FARDA));
    corpo.push(bloco(-0.09, -0.24, 0.1 * l, 0.17, 0.035, 0.05, COLETE, -0.5));              // alça do colete
    const joelho = s(v3(0.24, -0.6, 0.14), l), pe = s(v3(0.45, -0.88, 0.12), l);
    corpo.push(membro(s(QUADRIL, l), joelho, 0.098, 0.07, FARDA), bloco(joelho.x + 0.025, joelho.y + 0.035, joelho.z, 0.11, 0.09, 0.11, COLETE, -0.7));
    corpo.push(membro(joelho, pe, 0.066, 0.052, FARDA2), membro(v3(joelho.x + 0.12, joelho.y - 0.16, joelho.z), pe, 0.062, 0.056, BOTA));
    if (l < 0) corpo.push(bota(pe));
  }
  return junta(corpo);
}
function cabecaComCapacete() {
  const rosto = new THREE.SphereGeometry(1, 12, 9); rosto.scale(0.098, 0.122, 0.082).translate(-0.072, -0.018, 0);
  const cabeca = [pintar(rosto, PELE), membro(v3(-0.09, -0.2, 0), v3(-0.066, -0.088, 0), 0.075, 0.079, FARDA2)];   // gola de tecido até o queixo
  const cas = new THREE.SphereGeometry(0.142, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.56); cas.scale(1.08, 0.92, 0.96).translate(-0.085, 0.045, 0);
  cabeca.push(pintar(cas, CASCO), bloco(0.014, 0.004, 0, 0.05, 0.066, 0.148, VISEIRA), bloco(-0.08, 0.006, 0, 0.19, 0.026, 0.178, COLETE), bloco(-0.078, 0.045, 0, 0.3, 0.026, 0.278, FARDA2));
  return junta(cabeca);
}
/* cada peça é feita uma vez, e serve a todos os corpos */
const FEITIO = {
  corpo: tronco, cabeca: cabecaComCapacete,
  braco: () => junta([manga(BRACO, 0.058, 0.047, FARDA), bloco(0, 0.1, 0, 0.117, 0.09, 0.117, FARDA2)]),
  ante: () => junta([manga(ANTE, 0.046, 0.034, FARDA), bloco(0, ANTE - 0.03, 0, 0.082, 0.05, 0.082, FARDA2), bloco(0, 0.02, 0, 0.1, 0.075, 0.1, COLETE)]),
  maoD: () => punhoFechado(false), maoE: () => punhoFechado(true), pe: () => mergeVertices(bota(v3(0, 0, 0))),
};
const G = {};
function geometrias() {
  for (const n in FEITIO) G[n] ||= FEITIO[n]();
  return G;
}
function bota(p) {
  return solda([bloco(p.x + 0.055, p.y - 0.035, p.z, 0.25, 0.085, 0.095, BOTA, 0.42), bloco(p.x + 0.065, p.y - 0.078, p.z, 0.265, 0.026, 0.1, SOLA, 0.42)]);
}
const PE = v3(0.45, -0.88, 0.12);
/* teto a 15 cm do olho, capacete com 17,6: sem isto ele furava a lataria */
const BAIXA = { 'ESPORTIVO GT': 0.05 };

function feitio() {
  for (const n in FEITIO) if (!G[n]) { G[n] = noSeed(FEITIO[n]); return true; }
  return false;
}

export function criarMotoristas() {
  let material = null;
  const gente = new WeakMap();           // veículo -> corpo montado
  const S = v3(), H = v3(), D = v3(), P = v3(), C = v3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), Z = v3(0, 0, 1);

  function montar(v, aro) {
    return noSeed(() => {
      material ||= new THREE.MeshStandardMaterial({ color: new THREE.Color(SOL, SOL, SOL), vertexColors: true, roughness: 0.86, metalness: 0.02 });
      const g = geometrias(), raiz = new THREE.Group(), olho = v3(...OLHO[v.cfg.name]);
      raiz.name = 'motorista';
      const malha = (geo, nome) => { const m = new THREE.Mesh(geo, material); m.name = nome; m.castShadow = m.receiveShadow = false; raiz.add(m); return m; };
      const c = { raiz, olho, aro, corpo: malha(g.corpo, 'corpoSentado'), cabeca: malha(g.cabeca, 'cabecaDoMotorista'), pe: malha(g.pe, 'peDireito'), lados: [], gas: 0, freio: 0, giro: 0 };
      c.corpo.position.copy(olho); c.cabeca.position.copy(olho); c.cabeca.position.y -= BAIXA[v.cfg.name] || 0; c.pe.position.copy(olho).add(PE);
      for (const l of [-1, 1]) c.lados.push({ l, ombro: v3(OMBRO.x, OMBRO.y, OMBRO.z * l).add(olho), braco: malha(g.braco, 'braco'), ante: malha(g.ante, 'antebraco'),
        mao: malha(l < 0 ? g.maoE : g.maoD, l < 0 ? 'maoEsquerda' : 'maoDireita'), base: l < 0 ? Math.PI - 0.12 : 0.12, livre: null });
      // o aro no espaço do veículo: quem gira é a malha dentro dele, e ele só cede (`ceder`)
      v.group.updateWorldMatrix(true, false); aro.no.updateWorldMatrix(true, false);
      c.aroM = new THREE.Matrix4().copy(v.group.matrixWorld).invert().multiply(aro.no.matrixWorld);
      c.aroQ = new THREE.Quaternion().setFromRotationMatrix(M.extractRotation(c.aroM));
      c.aro0 = c.aroM.clone(); c.noP = aro.no.position.clone();
      c.paraNo = new THREE.Matrix3().setFromMatrix4(M.copy(v.group.matrixWorld).invert().multiply(aro.no.parent.matrixWorld)).invert();
      pularEscondido(raiz).visible = false;
      v.group.add(raiz);
      return c;
    });
  }

  /* dois ossos: do ombro ao punho, cotovelo para baixo e para fora */
  function dobrar(c, L) {
    const alvo = H.copy(PUNHO_NA_MAO); if (L.l < 0) alvo.y = -alvo.y;
    alvo.applyQuaternion(L.mao.quaternion).add(L.mao.position);
    S.copy(L.ombro);
    D.subVectors(alvo, S); let d = D.length(); D.divideScalar(d);
    const max = (BRACO + ANTE) * 0.985;
    if (d > max) { S.addScaledVector(D, d - max); d = max; }      // longe: o ombro vai junto
    const a = (BRACO * BRACO - ANTE * ANTE + d * d) / (2 * d), h = Math.sqrt(Math.max(0, BRACO * BRACO - a * a));
    P.set(-0.25, -1, 0.55 * L.l); P.addScaledVector(D, -P.dot(D)).normalize();
    C.copy(S).addScaledVector(D, a).addScaledVector(P, h);
    L.braco.position.copy(S); L.braco.quaternion.setFromUnitVectors(CIMA, P.subVectors(C, S).normalize());
    L.ante.position.copy(C); L.ante.quaternion.setFromUnitVectors(CIMA, P.subVectors(alvo, C).normalize());
    L.cotovelo = Math.acos(Math.max(-1, Math.min(1, (BRACO * BRACO + ANTE * ANTE - d * d) / (2 * BRACO * ANTE)))) * 180 / Math.PI;
  }

  return {
    /* uma peça do corpo que falta; false = todas prontas. Não dependem do carro: saem no menu antes de modelo
       nenhum chegar. Esperando o primeiro carro, quem clicava cedo levava as sete no jogo, 12 a 47 ms cada num
       processador 4× mais lento, no mesmo quadro em que o caminhão do comboio era assado */
    feitio,
    /* uma fatia do que falta para `v` ter motorista; false = nada a fazer */
    preparar(v, aro) {
      if (feitio()) return true;
      if (gente.has(v) || !aro || !OLHO[v.cfg.name]) return false;
      gente.set(v, montar(v, aro));
      return true;
    },
    /* `giro`: quanto o ARO girou (rad, + à esquerda). `maos` (VR): por lado,
       { ang } segura o aro naquele ângulo, com `fora` (m, no espaço do aro) de folga
       da mão para ele; { pos, quat } é a mão solta no ar */
    pousar(v, aro, { giro = 0, gas = 0, freio = 0, cabeca = true, pe = true, maos = null, dt = 1 / 60 } = {}) {
      let c = gente.get(v);
      if (!c) { if (!aro || !OLHO[v.cfg.name]) return null; gente.set(v, c = montar(v, aro)); }
      c.raiz.visible = true; c.cabeca.visible = cabeca; c.pe.visible = pe;
      const k = 1 - Math.exp(-14 * dt);
      c.gas += (gas - c.gas) * k; c.freio += (freio - c.freio) * k; c.giro = giro;
      // o pé: roda no calcanhar para acelerar, e atravessa para o freio
      c.pe.position.copy(c.olho).add(PE); c.pe.position.z -= 0.13 * Math.min(1, c.freio * 3); c.pe.position.x += 0.02 * (c.gas + c.freio);
      c.pe.rotation.z = -0.3 * Math.max(c.gas, c.freio);
      for (const L of c.lados) {
        const m = maos && maos[L.l < 0 ? 0 : 1];
        if (m && m.pos) { L.mao.position.copy(m.pos); L.mao.quaternion.copy(m.quat); }
        else {
          const ang = m && Number.isFinite(m.ang) ? m.ang : L.base + (L.l < 0 ? Math.max(-MAO_SOBE, Math.min(MAO_MAX, giro)) : Math.max(-MAO_MAX, Math.min(MAO_SOBE, giro)));
          L.ang = ang;
          L.mao.position.set(Math.cos(ang) * c.aro.r, Math.sin(ang) * c.aro.r, 0);
          if (m && m.fora && Number.isFinite(m.ang)) L.mao.position.add(m.fora);
          L.mao.position.applyMatrix4(c.aroM);
          L.mao.quaternion.copy(c.aroQ).multiply(Q.setFromAxisAngle(Z, ang));
        }
        dobrar(c, L);
      }
      return c;
    },
    /* o volante sai do lugar por `d` (m, no espaço do veículo) */
    ceder(v, d) {
      const c = gente.get(v); if (!c) return;
      c.aroM.copy(c.aro0); c.aroM.elements[12] += d.x; c.aroM.elements[13] += d.y; c.aroM.elements[14] += d.z;
      c.aro.no.position.copy(P.copy(d).applyMatrix3(c.paraNo)).add(c.noP);
    },
    levantar(v) { const c = gente.get(v); if (c) { c.raiz.visible = false; this.ceder(v, D.set(0, 0, 0)); } },
    de: v => gente.get(v) || null,
  };
}
