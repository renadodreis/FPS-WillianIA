//# allFunctionsCalledOnLoad
/* ================================================================
   OS INIMIGOS DO SOLO, UM COMANDO DE DESENHO POR ESPÉCIE.

   Mesma ideia da sala online (js/bonecos.js): uma geometria instanciada por
   espécie (js/corpoforma.js), e o que é do INDIVÍDUO mora numa linha de textura
   — a matriz de cada osso, a cor e o que ele veste. Eram uma malha com ossos por
   inimigo, com sombra por inimigo; agora doze soldados custam o que custa um.

   A animação sai do que o corpo FEZ, não de um relógio:
   · o pé que pousa fica PREGADO no mundo, na inclinação do chão, até sair de
     novo (perna por cinemática inversa). A passada avança com a distância
     andada e com o giro. Era o "andam patinando";
   · andar de lado e de costas usa o mesmo passo, na direção do deslocamento;
   · mira, golpe e aviso são números que o módulo do bicho escreve em `pose`, e
     a pose é função deles;
   · o tiro que pega (`sentir`) empurra a parte atingida (js/reacao.js), e quem
     morre tomba no rumo da bala até assentar no chão que está debaixo dele.

   Nada aqui sorteia do Math.random semeado, e quem está fora do quadro não
   custa pose nem desenho. ================================================ */
import * as THREE from 'three';
import { noSeed } from './meshutils.js';
import { comLampadas } from './luzassada.js';
import { OSSOS, O, MEDIDAS, CLASSE, CIVIL, ESPECIES, montarCorpo } from './corpoforma.js';
import { VERBA, PERTO, TOMBO, novaDor, esquecer, empurrar, molas, aplicar } from './reacao.js';

export { CLASSE };
const N_OSSOS = OSSOS.length, COR = N_OSSOS * 3, COLUNAS = COR + 2;
export const LONGE = 320;                            // além da névoa
/* daqui em diante as peças miúdas (js/corpoforma.js) não se desenham: o que elas
   tiram do contorno (6 cm) é menos de um pixel. Quem olha por luneta aproxima, e a
   conta segue o que ela mostra. ZOOM: 1 / tan(fov / 2) da vista de sempre */
const MIUDAS_ATE = 45, ZOOM = 1.3;
const TAU = Math.PI * 2;
export const QUEDA_S = Object.freeze({ soldado: 9, civil: 9, esqueleto: 3.4, zumbi: 6, robo: 9, golem: 4.6 });

/* ESFERAS DE ACERTO, presas aos ossos que se desenham: [osso, y, z, raio, parte]
   (x = 0 no osso; escala do corpo por cima). Eram três ou quatro fixas em cima
   dos pés: na passada um quinto do corpo ficava de fora delas e o tiro
   atravessava a perna que se via. A cabeça e o peito vêm primeiro. */
const perna = (c, k, p, b, a) => [['coxaE', ...c], ['coxaD', ...c], ['canelaE', ...k], ['canelaD', ...k], ['peE', ...p], ['peD', ...p], ['bracoE', ...b], ['bracoD', ...b], ['antebracoE', ...a], ['antebracoD', ...a]];
const ACERTO = Object.fromEntries(Object.entries({
  soldado: [['cabeca', 0.23, 0.02, 0.26], ['torso', 0.4, 0.02, 0.29], ['torso', 0.12, 0, 0.26], ...perna([-0.2, 0, 0.18], [-0.2, 0, 0.17], [-0.03, 0.05, 0.15], [-0.15, 0, 0.15], [-0.2, 0, 0.14])],
  civil: [['cabeca', 0.18, 0.01, 0.2], ['torso', 0.4, 0, 0.25], ['torso', 0.12, 0, 0.22], ...perna([-0.2, 0, 0.15], [-0.2, 0, 0.14], [-0.03, 0.05, 0.12], [-0.12, 0, 0.12], [-0.2, 0, 0.11])],
  esqueleto: [['cabeca', 0.17, 0, 0.22], ['torso', 0.36, 0, 0.25], ['torso', 0.08, 0, 0.21], ...perna([-0.22, 0, 0.15], [-0.22, 0, 0.14], [-0.03, 0.06, 0.12], [-0.12, 0, 0.13], [-0.2, 0, 0.12])],
  zumbi: [['cabeca', 0.18, 0, 0.23], ['torso', 0.38, -0.01, 0.29], ['torso', 0.08, 0, 0.26], ...perna([-0.2, 0, 0.18], [-0.2, 0, 0.16], [-0.03, 0.05, 0.13], [-0.15, 0, 0.15], [-0.24, 0, 0.14])],
  robo: [['cabeca', 0.16, 0.02, 0.24], ['torso', 0.48, -0.06, 0.34], ['torso', 0.16, 0, 0.27], ...perna([-0.14, 0, 0.2], [-0.2, 0, 0.19], [-0.04, 0.08, 0.18], [-0.05, 0, 0.21], [-0.2, 0, 0.15]), ['arma', 0, 0.12, 0.17], ['arma', 0, 0.42, 0.14]],
  golem: [['cabeca', 0.55, 0.04, 0.68], ['torso', 1.05, -0.1, 0.93], ['torso', 0.35, 0, 0.74], ['torso', 1.72, -0.1, 0.76], ...perna([-0.38, 0, 0.57], [-0.45, 0, 0.59], [-0.12, 0.25, 0.52], [-0.1, 0, 0.63], [-0.6, 0, 0.66]), ['bracoE', -0.75, 0, 0.46], ['bracoD', -0.75, 0, 0.46], ['antebracoE', -1.15, 0, 0.55], ['antebracoD', -1.15, 0, 0.55], ['peE', -0.14, 0.72, 0.34], ['peD', -0.14, 0.72, 0.34]],
}).map(([k, l]) => [k, l.map(([o, y, z, r]) => ({ o: O[o], y, z, r, part: o === 'cabeca' ? 'head' : 'body' }))]));

/* ---------------- shader: osso, cor e roupa saem da linha do indivíduo ---------------- */
const PARS = /* glsl */`
  attribute vec3 aPeca;               // osso, classe (0 = sempre), tinge
  uniform highp sampler2D uCorpos;
  vec4 _doCorpo(int coluna) { return texelFetch(uCorpos, ivec2(coluna, gl_InstanceID), 0); }
  mat4 _ossoDoCorpo() {
    int classe = int(aPeca.y + 0.5);
    if (classe > 0 && (classe & int(_doCorpo(${COR}).a + 0.5)) == 0) return mat4(0.0);
    int o = int(aPeca.x + 0.5) * 3;
    vec4 a = _doCorpo(o), b = _doCorpo(o + 1), c = _doCorpo(o + 2);
    return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
  }`;
/* o tom da pele e o do cabelo do civil (tinge 2 e 3 em js/corpoforma.js): um número da linha dele,
   de 0 a 1, entre três cores lineares. Quem não é civil não tem peça com esse tinge */
const tres = (...c) => c.map(v => `vec3(${v.join(', ')})`).join(', ');
const PELE = tres([0.871, 0.578, 0.392], [0.392, 0.165, 0.072], [0.068, 0.025, 0.012]), CABELO = tres([0.008, 0.006, 0.004], [0.147, 0.068, 0.03], [0.46, 0.44, 0.41]);
const TOM = /* glsl */`
  vec3 _tom(float k, vec3 a, vec3 b, vec3 c) { return k < 0.5 ? mix(a, b, k * 2.0) : mix(b, c, k * 2.0 - 1.0); }`;
const troca = (sh, onde, de, por) => {
  if (!sh[onde].includes(de)) console.error(`[corpos] o shader do three mudou: falta "${de}"`);
  sh[onde] = sh[onde].replace(de, por);
};
function shaderDoCorpo(sh) {
  troca(sh, 'vertexShader', '#include <common>', `#include <common>${PARS}${TOM}
    attribute vec2 aSup; attribute vec3 aCor; attribute vec3 aBrilho;
    flat varying vec2 vSup; varying vec3 vCorDaPeca; flat varying vec3 vBrilho;`);
  troca(sh, 'vertexShader', '#include <beginnormal_vertex>', `#include <beginnormal_vertex>
    mat4 osso = _ossoDoCorpo();
    objectNormal = mat3(osso) * objectNormal;
    vSup = aSup; vCorDaPeca = aCor * (aPeca.z > 2.5 ? _tom(_doCorpo(${COR + 1}).w, ${CABELO}) : aPeca.z > 1.5 ? _tom(_doCorpo(${COR + 1}).z, ${PELE}) : mix(vec3(1.0), _doCorpo(${COR}).rgb, aPeca.z));
    // o fuzil do chefe é o de todos, com o aço em ouro
    if (aPeca.x > ${O.arma}.0 - 0.5 && aSup.y > 0.5 && (int(_doCorpo(${COR}).a + 0.5) & ${CLASSE.CHEFE}) != 0) { vSup = vec2(0.26, 0.82); vCorDaPeca = vec3(0.87, 0.48, 0.042); }
    vBrilho = aBrilho * _doCorpo(${COR + 1}).x + aCor * _doCorpo(${COR + 1}).y;`);
  troca(sh, 'vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\n    transformed = (osso * vec4(transformed, 1.0)).xyz;');
  troca(sh, 'fragmentShader', '#include <common>', '#include <common>\n  flat varying vec2 vSup; varying vec3 vCorDaPeca; flat varying vec3 vBrilho;');
  troca(sh, 'fragmentShader', '#include <color_fragment>', 'diffuseColor.rgb = vCorDaPeca;');
  troca(sh, 'fragmentShader', '#include <roughnessmap_fragment>', 'float roughnessFactor = vSup.x;');
  troca(sh, 'fragmentShader', '#include <metalnessmap_fragment>', 'float metalnessFactor = vSup.y;');
  troca(sh, 'fragmentShader', '#include <emissivemap_fragment>', 'totalEmissiveRadiance = vBrilho;');
}
function shaderDaSombra(sh) {
  troca(sh, 'vertexShader', '#include <common>', '#include <common>' + PARS);
  troca(sh, 'vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\n  transformed = (_ossoDoCorpo() * vec4(transformed, 1.0)).xyz;');
}

/* ---------------- contas de pose (sem alocar) ---------------- */
const _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3(), _e = new THREE.Euler(), _q = new THREE.Quaternion();
const _um = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _u = new THREE.Vector3(), _k = new THREE.Vector3(), _E = new THREE.Vector3(), _m = new THREE.Matrix4();
const _A = new THREE.Vector3(), _T = new THREE.Vector3(), _polo = new THREE.Vector3(), _fr = new THREE.Vector3(), _g = new THREE.Matrix4();
const suave = x => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
const mistura = (a, b, k) => a + (b - a) * k;

function junta(M, pai, x, y, z, rx = 0, ry = 0, rz = 0) {
  M.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _um);
  return pai ? M.premultiply(pai) : M;
}
/* osso de `de` até `para`: -Y no comprimento, +Z para a `frente` */
function segmento(M, de, para, frente) {
  _Y.subVectors(de, para); if (_Y.lengthSq() < 1e-10) _Y.set(0, 1, 0); _Y.normalize();
  _Z.copy(frente).addScaledVector(_Y, -frente.dot(_Y)); if (_Z.lengthSq() < 1e-8) _Z.set(0, 0, 1).addScaledVector(_Y, -_Y.z); _Z.normalize();
  _X.crossVectors(_Y, _Z);
  return M.makeBasis(_X, _Y, _Z).setPosition(de);
}
/* cinemática inversa de dois ossos: `polo` é para onde a junta do meio aponta */
function dobrar(M1, M2, A, T, l1, l2, polo, frente) {
  _u.subVectors(T, A); let d = _u.length() || 1e-6; _u.divideScalar(d); d = Math.max(Math.abs(l1 - l2) + 0.02, Math.min((l1 + l2) * 0.998, d));
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  _k.copy(polo).addScaledVector(_u, -polo.dot(_u)); if (_k.lengthSq() < 1e-8) _k.set(0, 0, 1); _k.normalize();
  _E.copy(A).addScaledVector(_u, a).addScaledVector(_k, h);
  _T2.copy(A).addScaledVector(_u, d);
  /* a perna é uma DOBRADIÇA: a frente do osso sai do eixo do joelho. Tirada do
     rumo do corpo, ela virava 180° quando a canela passava da horizontal */
  if (!frente) { _dob.crossVectors(_k, _u); segmento(M1, A, _E, _fr.crossVectors(_dob, _Y.subVectors(A, _E))); segmento(M2, _E, _T2, _fr.crossVectors(_dob, _Y.subVectors(_E, _T2))); return; }
  segmento(M1, A, _E, frente);
  segmento(M2, _E, _T2, frente);
}
const _dob = new THREE.Vector3();
const _T2 = new THREE.Vector3();

const moldes = {}, _bolas = [], _saida = [];
/* pontos da superfície, por osso e peça de vestir, no referencial do osso
   -> [osso, x, y, z, r, classe]. Uma vez por espécie, na carga (game.js).
   A chave junta osso e classe; a roupa do civil passa de 127 (js/corpoforma.js CIVIL) */
const PECA = 1 << 16;
function moldar(especie, g, repartir) {
  const P = g.attributes.position.array, Q = g.attributes.aPeca, ix = g.index.array, grupos = new Map(), L = GRAO_M / 3, q = v => Math.round(v / 0.02) + 256;
  for (let t = 0; t < ix.length; t += 3) {
    const o = Q.getX(ix[t]), cl = Q.getY(ix[t]), chave = o * PECA + cl;
    if ((cl & CLASSE.FOGO) || (o === O.arma && especie !== 'soldado' && especie !== 'robo')) continue;
    let G = grupos.get(chave); if (!G) grupos.set(chave, G = { pts: [], visto: new Set() });
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    const lado = Math.max(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]), Math.hypot(P[c] - P[b], P[c + 1] - P[b + 1], P[c + 2] - P[b + 2]), Math.hypot(P[a] - P[c], P[a + 1] - P[c + 1], P[a + 2] - P[c + 2]));
    const n = Math.min(12, Math.max(1, Math.ceil(lado / L)));
    for (let i = 0; i <= n; i++) for (let k = 0; i + k <= n; k++) {
      const u = i / n, v = k / n, w = 1 - u - v, x = P[a] * u + P[b] * v + P[c] * w, y = P[a + 1] * u + P[b + 1] * v + P[c + 1] * w, z = P[a + 2] * u + P[b + 2] * v + P[c + 2] * w;
      const casa = (q(x) * 512 + q(y)) * 512 + q(z);        // um ponto por cubo de 2 cm: o resto é repetido
      if (!G.visto.has(casa)) { G.visto.add(casa); G.pts.push([x, y, z]); }
    }
  }
  const out = [];
  for (const [chave, { pts }] of grupos) { const de = out.length; repartir(pts, 1, out, Math.floor(chave / PECA), GRAO_M); for (let i = de; i < out.length; i++) out[i].push(chave % PECA); }
  return out;
}
const GRAO_M = 0.16, FOLGA_M = 0.006;      // tamanho do pedaço, e o que a bola passa da pele

/* osso solto ou pedra empilhada: morre desmontando */
const PARTE = OSSOS.map(k => (/^(coxa|canela|pe[ED])/.test(k) ? 'perna' + k.slice(-1) : /braco/.test(k) ? 'braco' + k.slice(-1) : k === 'arma' ? 'bracoD' : k === 'cabeca' ? 'cabeca' : 'peito'));
const desmonta = c => c.especie === 'esqueleto' || c.especie === 'golem';

/* ================= O INDIVÍDUO ================= */
function criarIndividuo(especie, group, semente) {
  const md = MEDIDAS[especie];
  return {
    especie, group, md, ossos: Array.from({ length: N_OSSOS }, () => new THREE.Matrix4()),
    classe: 0, tinta: new THREE.Color(1, 1, 1), chao: null, pele: 0, cabelo: 0,
    /* o que o módulo do bicho escreve */
    pose: { mira: 0, alto: 0, cabeca: 0, golpe: -1, aviso: 0, impacto: 0, fogo: false, senta: 0, agacha: 0, fala: 0, acena: 0, idade: 0, assento: 0.7, recua: 0, rende: 0, bico: 0, rodo: 0 },
    // o que o corpo fez
    dor: novaDor(), acaso: semente * 0.618 % 1, tombo: TOMBO.peito, parado: false, ax: 0, ay: 0, az: 0,
    px: NaN, pz: NaN, py: 0, vx: 0, vz: 0, w: 0, pe: [novoPe(), novoPe()], fase: semente * 2.4 % TAU, vel: 0, dx: 0, dz: 1, amp: 0, mira: 0, t: semente * 7.3 % 10, brilho: 1,
    morte: -1, sx: 0, sz: 1, sente: false, base: new THREE.Matrix4(), visto: false, longe: false, semPes: false, ritmo: 1, tique: 0, posadoEm: -1, topo: 0, topoEm: -9,
    acerto: ACERTO[especie].map(a => ({ c: new THREE.Vector3(), r: a.r, part: a.part })),
    /* um quadro de jogo: passada, suavizações, queda. Barato: roda para todos */
    quadro(dt) {
      this.t += dt; this.tique++;
      const p = this.group.position, P = this.pose;
      if (this.dor.viva) molas(this.dor, dt);
      if (this.morte >= 0) { this.morte += dt; return; }
      const mx = p.x - this.px, mz = p.z - this.pz, d = Math.hypot(mx, mz), y = this.group.rotation.y, solto = !(d < 1.2);
      const dy = solto ? 0 : Math.atan2(Math.sin(y - this.py), Math.cos(y - this.py));
      this.px = p.x; this.pz = p.z; this.py = y;
      if (dt > 0 && !solto) {
        const v = d / dt, k = Math.min(1, dt * 10);
        this.vel += (v - this.vel) * k; this.vx += (mx / dt - this.vx) * k; this.vz += (mz / dt - this.vz) * k; this.w += (dy / dt - this.w) * k;
        if (d > 1e-4) {                          // direção do passo, no referencial do corpo
          const c = Math.cos(y), s = Math.sin(y), lx = (mx * c - mz * s) / d, lz = (mx * s + mz * c) / d;
          const kd = Math.min(1, dt * 8); this.dx += (lx - this.dx) * kd; this.dz += (lz - this.dz) * kd;
// sem normalizar: de frente para costas ele passa pelo zero, e normalizado nunca virava
        }
        /* o passo anda com a distância; virar no lugar também dá passo, e quem
           parou com um pé no ar ou torto termina de se arrumar */
        const giro = Math.min(2.4 * dt, Math.abs(dy) / 0.85), arruma = v < 0.25 && this.visto && this.torto() ? 1.5 * dt : 0, df = Math.max(d / this.ciclo(), giro, arruma);
        this.fase = (this.fase + df * TAU) % TAU;
        this.ritmo = Math.max(0.8, this.vel / this.ciclo(), Math.min(2.4, Math.abs(this.w) / 0.85));
        /* fora da vista só o relógio do passo anda; os pés se acham quando ele aparece */
        if (this.visto) passos(this, this.ritmo, false); else this.semPes = true;
      } else { this.vel *= 0.8; if (solto) passos(this, 1, true); }
      this.amp += (suave((this.vel - 0.06) / 0.35) - this.amp) * Math.min(1, dt * 9);
      this.mira += (P.mira - this.mira) * Math.min(1, dt * 9);
      P.impacto = Math.max(0, P.impacto - dt * 3.2);
    },
    /* metros por ciclo (dois passos): 1,3 m andando, 2,3 correndo */
    ciclo() { return md.ciclo + 0.42 * Math.min(5, this.vel); },
    apoio() { return 0.62 - 0.27 * suave((this.vel - 1.6) / 2.2); },   // correndo, o pé fica menos tempo no chão
    /* algum pé no ar, ou longe de onde ele descansa? */
    torto() {
      for (let i = 0; i < 2; i++) {
        const q = this.pe[i]; if (q.ar) return true;
        lugar(this, i, this.px, this.pz, this.py, _casa);
        if (Math.hypot(q.x - _casa.x, q.z - _casa.z) > 0.09 * md.tam || Math.abs(Math.atan2(Math.sin(q.f - this.py), Math.cos(q.f - this.py))) > 0.4) return true;
      }
      return false;
    },
    /* levou um tiro em `onde` (mundo), vindo no rumo `dir`. Estouro não tem ponto no
       corpo: quem chama passa o centro dele ou a posição do bicho, e vale o corpo todo */
    sentir(onde, dir, dano = 26) {
      if (this.morte >= 0) return;
      this.pose.impacto = 1;
      const g = this.group, y = g.rotation.y, c = Math.cos(y), s = Math.sin(y); let o = -1, perto = 9; const longe = 0.35 * md.tam * g.scale.y;
      if (onde && onde !== g.position) this.esferas().forEach((q, i) => { const d = q.c.distanceTo(onde); if (d / q.r < perto && d - q.r < longe) { perto = d / q.r; o = ACERTO[especie][i].o; } });
      let x = dir ? dir.x : 0, z = dir ? dir.z : 0; const n = Math.hypot(x, z);
      if (n > 0.05) { x /= n; z /= n; } else { x = -s; z = -c; }
      const lado = o < 0 ? 0 : ((onde.z - g.position.z) * x - (onde.x - g.position.x) * z) / (g.scale.y * md.tam);
      const parte = o < 0 ? 'tudo' : PARTE[o], b = parte === 'bracoE' ? O.bracoE : O.bracoD, A = this.ossos[b].elements;
      _T.set(0, -md.antebraco, 0).applyMatrix4(this.ossos[b + 1]); _T.x -= A[12]; _T.y -= A[13]; _T.z -= A[14]; _T.normalize();
      empurrar(this.dor, especie, parte, x * c - z * s, x * s + z * c, lado, _T, dano, this.t);
    },
    /* morreu: `dx, dz` = para onde o golpe empurra (mundo) */
    morrer(dx = 0, dz = 1) {
      if (this.morte >= 0) return;
      const y = this.group.rotation.y, c = Math.cos(y), s = Math.sin(y), n = Math.hypot(dx, dz) || 1;
      this.sx = (dx * c - dz * s) / n; this.sz = (dx * s + dz * c) / n;
      const D = this.dor, parte = this.t - D.em < 0.05 ? D.parte : 'peito', T = this.tombo = TOMBO[parte] || TOMBO[parte.slice(0, 5)];
      if (T.desvia) { const k = parte === 'pernaE' ? T.desvia : -T.desvia, x = this.sx + k * Math.abs(this.sz), m = Math.hypot(x, this.sz) || 1; this.sx = x / m; this.sz /= m; }
      this.parado = false; posar(this); this.morte = 0; this.pose.golpe = -1; this.pose.fogo = false;
      this.group.updateMatrix(); this.base.copy(this.group.matrix);
      if (!desmonta(this) && temChao(this)) acharLeito(this);
      if (desmonta(this)) this.solta = this.ossos.map((m, i) => {
        /* cada peça cai deitada: o eixo comprido dela termina na horizontal */
        const q0 = new THREE.Quaternion().setFromRotationMatrix(m), eixo = new THREE.Vector3(0, i === O.arma ? 0 : 1, i === O.arma ? 1 : 0).applyQuaternion(q0);
        const deitado = new THREE.Vector3(eixo.x + 0.01, 0, eixo.z + 0.02).normalize(), acaso = k => (i * k) % 7 - 3;
        /* a parte em que a bala pegou voa; o resto desaba */
        const pega = parte === 'tudo' ? 1.8 : PARTE[i] !== parte ? 0.75 : this.md.tam > 1 ? 1.3 : 1.9;
        const S = { x: m.elements[12], y: m.elements[13], z: m.elements[14], q0, q1: new THREE.Quaternion().setFromUnitVectors(eixo, deitado).multiply(q0), w: acaso(17) * 0.55,
          chao: this.md.resto ? this.md.resto[i] : (i === O.torso || i === O.antebracoE ? 0.18 : i === O.cabeca ? 0.15 : i === O.pelve || i === O.bracoD ? 0.13 : i === O.peE || i === O.peD ? 0.16 : 0.06),
          vx: this.sx * (0.8 + (i * 7 % 5) * 0.35) * pega + acaso(13) * 0.16, vy: 1.2 + (i * 5 % 4) * 0.5 + (pega > 1 ? 0.8 : 0), vz: this.sz * (0.8 + (i * 3 % 5) * 0.35) * pega + acaso(11) * 0.16 };
        if (temChao(this)) {                       // e pousa no chão de onde ela vai parar, na inclinação dele
          const c0 = S.chao, r = 0.25 * this.md.tam; let x = 0, z = 0;
          for (let n = 0; n < 6; n++) { const a = pousa(S) + 0.35; x = S.x + S.vx * a; z = S.z + S.vz * a; S.chao = c0 + alturaEm(this, x, z); }
          _nor.set((alturaEm(this, x - r, z) - alturaEm(this, x + r, z)) / (2 * r), 1, (alturaEm(this, x, z - r) - alturaEm(this, x, z + r)) / (2 * r)).normalize();
          S.inc = new THREE.Quaternion().setFromUnitVectors(_cima, _nor);
        }
        return S;
      });
    },
    viver() { this.morte = this.posadoEm = -1; this.px = NaN; this.vel = this.amp = this.vx = this.vz = this.w = 0; this.pose.golpe = -1; this.pose.impacto = 0; this.solta = null; esquecer(this.dor); },
    /* esferas no mundo, na pose de agora (quem foi desenhado neste quadro já a tem). O morto fica
       na pose da queda: assentado, a conta não se refaz, e ele ficava em pé para sempre */
    esferas() {
      if (this.morte < 0 && this.posadoEm !== this.tique) { posar(this); this.posadoEm = this.tique; }
      const g = this.group, k = g.scale.y, S = Math.sin(g.rotation.y) * k, C = Math.cos(g.rotation.y) * k, p = g.position;
      for (let i = 0; i < this.acerto.length; i++) {
        const a = ACERTO[especie][i], e = this.ossos[a.o].elements, q = this.acerto[i];
        const x = e[4] * a.y + e[8] * a.z + e[12], y = e[5] * a.y + e[9] * a.z + e[13], z = e[6] * a.y + e[10] * a.z + e[14];
        q.c.set(p.x + x * C + z * S, p.y + y * k, p.z - x * S + z * C); q.r = a.r * k;
      }
      return this.acerto;
    },
    /* AS MIÚDAS: a superfície desenhada repartida em bolas (js/corpo.js, que as pede
       só quando a reta do tiro passa rente ao bicho). O fuzil do soldado
       e o canhão do robô contam, como contavam; a espada do esqueleto não. O vetor é reaproveitado. */
    miudas(repartir) {
      const lote = moldes[especie] || (moldes[especie] = moldar(especie, this.geometria, repartir));
      this.esferas();                                // garante a pose de agora
      const g = this.group, k = g.scale.y, S = Math.sin(g.rotation.y) * k, C = Math.cos(g.rotation.y) * k, p = g.position;
      let n = 0;
      for (const [o, a, b, c, r, cl] of lote) {
        if (cl && !(cl & this.classe)) continue;
        const e = this.ossos[o].elements, q = _bolas[n] || (_bolas[n] = { c: new THREE.Vector3(), r: 0, part: '' });
        const x = e[0] * a + e[4] * b + e[8] * c + e[12], y = e[1] * a + e[5] * b + e[9] * c + e[13], z = e[2] * a + e[6] * b + e[10] * c + e[14];
        q.c.set(p.x + x * C + z * S, p.y + y * k, p.z - x * S + z * C); q.r = (r + FOLGA_M) * k; q.part = o === O.cabeca ? 'head' : 'body';
        _saida[n++] = q;
      }
      _saida.length = n;
      return _saida;
    },
    get caido() { return this.morte >= 0; },
  };
}

/* ================= OS PÉS =================
   O pé que pousa fica PREGADO no mundo — lugar, rumo e a inclinação do chão —
   até a perna sair de novo, e a que está no ar mira onde o corpo VAI estar. Antes
   a posição do pé era uma conta no referencial do corpo, certa só em linha reta e
   no plano: virando no lugar a sola girava junto (1,6 m de sola arrastada em 9 s),
   subindo ladeira ela escorregava de 18 a 34 cm por passada e entrava até 12 cm
   no chão. Aqui se guarda o estado; `pernas` só desenha. test/pisada.test.js */
const novoPe = () => ({ ar: false, f: 0, x: 0, y: 0, z: 0, gx: 0, gz: 0, de: { x: 0, y: 0, z: 0, f: 0, gx: 0, gz: 0, em: 0 }, k: 0, alto: 0, antes: 0,
  lx: 0, ly: 0, lz: 0, lf: 0, lgx: 0, lgz: 0, bx: 0, by: 0, bz: 0, rx: 0, sobe: 0, M: new THREE.Matrix4(), a: new THREE.Vector3() });
const _casa = { x: 0, z: 0 };
const curto = a => Math.atan2(Math.sin(a), Math.cos(a));
/* onde o pé `i` descansa com o corpo em (x, z) virado para `y` */
function lugar(c, i, x, z, y, out) {
  const e = c.group.scale.y || 1, s = i ? -1 : 1, lx = s * c.md.quadrilX * c.md.casa * e, lz = s * 0.05 * c.md.tam * (1 - c.amp) * e;
  out.x = x + lx * Math.cos(y) + lz * Math.sin(y); out.z = z - lx * Math.sin(y) + lz * Math.cos(y);
  return out;
}
const chaoEm = (c, x, z) => { const y = c.group.position.y; if (!c.relevo) return y; const g = c.chao(x, z) - y; return y + Math.max(-0.6 * c.md.tam, Math.min(0.6 * c.md.tam, g)); };
const inclina = (dy, d) => Math.max(-1, Math.min(1, dy / d));
/* a sola assenta no plano do chão, medido na ponta, no calcanhar e dos lados */
function assenta(c, q) {
  q.y = chaoEm(c, q.x, q.z); q.gx = q.gz = 0;
  if (!c.relevo) return;
  const a = 0.13 * c.md.tam;
  q.gx = inclina(chaoEm(c, q.x + a, q.z) - chaoEm(c, q.x - a, q.z), 2 * a);
  q.gz = inclina(chaoEm(c, q.x, q.z + a) - chaoEm(c, q.x, q.z - a), 2 * a);
}
/* em cima de laje, calçada ou andar o relevo não é o chão dele: piso liso */
const temRelevo = c => { const p = c.group.position; return !!c.chao && c.perto && Math.abs(c.chao(p.x, p.z) - p.y) < 0.25 * c.md.tam; };
/* quem estava fora da vista reaparece no meio do passo em que estaria: o pé de
   apoio onde teria pousado, o do ar a caminho do lugar dele */
function acharPes(c) {
  const p = c.group.position, y = c.group.rotation.y, apoio = c.apoio(), anda = c.vel > 0.25; let ar = false;
  c.semPes = false; c.relevo = temRelevo(c);
  for (let i = 0; i < 2; i++) {
    const q = c.pe[i], f = (c.fase / TAU + i * 0.5) % 1, t = !anda ? 0 : (0.5 * apoio - Math.min(f, apoio)) / c.ritmo;
    lugar(c, i, p.x + c.vx * t, p.z + c.vz * t, y, q); q.f = y; q.antes = f; assenta(c, q); q.ar = anda && f >= apoio;
    if (!q.ar) continue;
    // o pé no ar saiu há (f - apoio) de ciclo, de um corpo que estava atrás
    const d = q.de, v = (f - apoio) / c.ritmo; d.x = q.x - c.vx * v; d.z = q.z - c.vz * v; d.y = q.y; d.f = y; d.gx = q.gx; d.gz = q.gz; q.em = apoio; q.k = 0; ar = true;
  }
  if (ar) passos(c, c.ritmo, false);
}
function passos(c, ritmo, solto) {
  const p = c.group.position, y = c.group.rotation.y, apoio = c.apoio();
  c.relevo = temRelevo(c);
  for (let i = 0; i < 2; i++) {
    const q = c.pe[i], f = (c.fase / TAU + i * 0.5) % 1;
    if (solto) { lugar(c, i, p.x, p.z, y, q); q.f = y; q.ar = false; q.antes = f; assenta(c, q); continue; }
    if (q.ar && f < q.antes - 0.5) { q.ar = false; assenta(c, q); }                     // pousou
    else if (!q.ar && f >= apoio && q.antes <= f) {                                   // saiu
      q.ar = true; q.k = 0; q.em = Math.min(f, 0.9);
      const d = q.de; d.x = q.x; d.y = q.y; d.z = q.z; d.f = q.f; d.gx = q.gx; d.gz = q.gz;
    }
    q.antes = f;
    if (!q.ar) continue;
    q.k = Math.max(q.k, Math.min(1, (f - q.em) / (1 - q.em)));
    const d = q.de, falta = (1 - f) / ritmo, t = falta + 0.5 * apoio / ritmo, yf = y + Math.max(-0.8, Math.min(0.8, c.w * t));
    lugar(c, i, p.x + c.vx * t, p.z + c.vz * t, yf, _casa);
    const k = suave(q.k), dx = _casa.x - d.x, dz = _casa.z - d.z, df = curto(yf - d.f);
    q.x = d.x + dx * k; q.z = d.z + dz * k; q.f = d.f + df * k;
    const y1 = d.y + (chaoEm(c, _casa.x, _casa.z) - d.y) * k;
    q.y = y1; q.gx = q.gz = 0;
    if (c.relevo) {                                // acompanha o morro que está debaixo dele
      const a = 0.13 * c.md.tam, g = chaoEm(c, q.x, q.z);
      q.y = Math.max(y1, g); q.gx = inclina(chaoEm(c, q.x + a, q.z) - g, a); q.gz = inclina(chaoEm(c, q.x, q.z + a) - g, a);
    }
    q.alto = Math.min(1, (Math.hypot(dx, dz) + Math.abs(df) * 0.25) / (0.2 * c.md.tam));           // passo curto levanta pouco
  }
}

/* O tornozelo `q.a`, com a sola girada `rx`. O ponto que toca o chão (a ponta ou o
   calcanhar) é o eixo do giro: quem anda é o tornozelo, e a sola não escorrega */
const PONTA_MAX = 1.05;
function pisar(q, md, rx) {
  const zc = rx > 0 ? md.ponta : -md.calcanhar, h = md.tornozelo, sr = Math.sin(rx), cr = Math.cos(rx), e = q.M.elements;
  const ty = h * cr + zc * sr + q.sobe, tz = zc * (1 - cr) + h * sr;
  q.a.set(q.bx + e[4] * ty + e[8] * tz, q.by + e[5] * ty + e[9] * tz, q.bz + e[6] * ty + e[10] * tz);
}
const alcance = (q, x, L) => { const r2 = (q.a.x - x) ** 2 + q.a.z ** 2; return q.a.y + Math.sqrt(Math.max(0.02, L * L - r2)); };

/* ---- pernas: o quadril e a cinemática inversa até os pés ---- */
const _fp = new THREE.Vector3(), _fn = new THREE.Vector3(), _fx = new THREE.Vector3();
function pernas(c, inclina, balanco) {
  const { md, ossos } = c, g = c.group, esc = g.scale.y || 1, apoio = c.apoio(), morto = c.morte >= 0 ? 1 - Math.min(1, c.solto || 0) : 1;
  const alto = md.alto + 0.035 * Math.min(4, c.vel), Lmax = (md.coxa + md.canela) * 0.985, cy = Math.cos(g.rotation.y), sy = Math.sin(g.rotation.y);
  const em_pe = md.coxa + md.canela + md.tornozelo - 0.035 - 0.02 * c.amp;
  let quer = em_pe, teto = em_pe;
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, q = c.pe[i], casaX = s * md.quadrilX * md.casa, casaZ = s * 0.05 * md.tam * (1 - c.amp);
    if (c.morte < 0) {                             // mundo → corpo; quem morreu fica com a última
      const X = q.x - g.position.x, Z = q.z - g.position.z;
      q.lx = (X * cy - Z * sy) / esc; q.lz = (X * sy + Z * cy) / esc; q.ly = (q.y - g.position.y) / esc; q.lf = curto(q.f - g.rotation.y);
      q.lgx = q.gx * cy - q.gz * sy; q.lgz = q.gx * sy + q.gz * cy;
      // o corpo foi posto noutro lugar sem passar por `quadro`: em pé, onde está
      if (!(Math.hypot(q.lx, q.lz) < 1.3 * md.tam)) { q.lx = casaX; q.lz = casaZ; q.ly = q.lf = q.lgx = q.lgz = 0; }
    }
    // rola do calcanhar à ponta
    const f = (c.fase / TAU + i * 0.5) % 1, a = 0.5 - f / apoio;
    const rola = md.rola * (q.ar ? 0.075 + 0.365 * Math.cos(q.k * Math.PI) : a < -0.3 ? (-0.3 - Math.max(-0.5, a)) * 2.2 : a > 0.38 ? -(a - 0.38) * 2.4 : 0);   // a máquina pisa mais chapado
    q.rx = rola * c.amp * Math.max(-1, Math.min(1, c.dz)); q.sobe = q.ar ? Math.sin(q.k * Math.PI) * alto * q.alto : 0;
    q.bx = casaX + (q.lx - casaX) * morto; q.by = q.ly * morto; q.bz = casaZ + (q.lz - casaZ) * morto;
    // o plano do chão, no corpo
    _fn.set(-q.lgx * morto, 1, -q.lgz * morto).normalize();
    _fp.set(Math.sin(q.lf * morto), 0, Math.cos(q.lf * morto)); _fp.addScaledVector(_fn, -_fp.dot(_fn)).normalize();
    _fx.crossVectors(_fn, _fp);
    q.M.makeBasis(_fx, _fn, _fp);
    /* o quadril desce o que a perna esticada precisa para alcançar, até um ponto;
       daí em diante quem cede é o calcanhar, que levanta (como em gente) */
    pisar(q, md, q.rx); const chato = alcance(q, s * md.quadrilX, Lmax); quer = Math.min(quer, chato);
    pisar(q, md, PONTA_MAX); const ponta = alcance(q, s * md.quadrilX, Lmax) - 0.01; q.cede = ponta > chato; teto = Math.min(teto, Math.max(chato, ponta));
  }
  const alvo = Math.min(teto, Math.max(quer, em_pe * 0.9));
  if (c.tique !== c.topoEm) { c.topo = c.topo > 0 && c.tique - c.topoEm < 4 ? c.topo + (alvo - c.topo) * 0.3 : alvo; c.topoEm = c.tique; }
  const topo = c.morte >= 0 ? alvo : Math.min(c.topo, teto);
  const giro = Math.sin(c.fase) * 0.13 * c.amp * c.dz;
  junta(ossos[O.pelve], null, Math.sin(c.fase + Math.PI / 2) * balanco * c.amp, topo, 0, inclina * 0.35, -giro, Math.cos(c.fase) * 0.04 * c.amp);
  c._giro = giro; c._topo = topo;
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, q = c.pe[i], coxa = i ? O.coxaD : O.coxaE, meio = q.lf * 0.5 * morto + s * 0.12;
    _A.set(s * md.quadrilX, 0, 0).applyMatrix4(ossos[O.pelve]);
    let rx = q.rx; pisar(q, md, rx);
    if (q.cede && _A.distanceToSquared(q.a) > Lmax * Lmax) {
      let lo = rx, hi = PONTA_MAX; for (let n = 0; n < 7; n++) { rx = (lo + hi) / 2; pisar(q, md, rx); if (_A.distanceToSquared(q.a) > Lmax * Lmax) lo = rx; else hi = rx; }
      pisar(q, md, rx = hi);
    }
    _polo.set(Math.sin(meio), 0, Math.cos(meio));
    dobrar(ossos[coxa], ossos[coxa + 1], _A, q.a, md.coxa, md.canela, _polo, null);
    ossos[coxa + 2].makeRotationX(rx).premultiply(_g.makeRotationY(s * 0.1)).premultiply(q.M).setPosition(_T2);
  }
}
const ombro = (c, s, out) => out.set(s * c.md.ombroX, c.md.ombroY, 0).applyMatrix4(c.ossos[O.torso]);
function maos(c, punho, guarda) {                 // as duas mãos vão onde a arma está
  const { md, ossos } = c;
  for (const [s, b, alvo] of [[-1, O.bracoD, punho], [1, O.bracoE, guarda]]) {
    if (!alvo) continue;
    ombro(c, s, _A); _T.fromArray(alvo).applyMatrix4(ossos[O.arma]);
    _polo.set(s * 0.65, -1, -0.35); _fr.set(-s * 0.3, 0.6, 1);
    dobrar(ossos[b], ossos[b + 1], _A, _T, md.braco, md.antebraco, _polo, _fr);
  }
}

/* SENTADO (banco) ou DE CÓCORAS (escondido): o quadril desce e recua, os pés ficam à frente dele no
   chão e os joelhos dobram para a frente. `assento` e `recua` (no corpo) vêm de quem senta (js/civis.js):
   a altura do quadril sentado e quanto ele vai para trás, até cima do banco */
const _pe = new THREE.Vector3();
function abaixar(c, sen, aga, inc) {
  const { ossos, md, pose: P } = c, k = Math.max(sen, aga), senta = sen >= aga;
  const y = mistura(c._topo, senta ? P.assento : 0.5, k), z = senta ? -P.recua * k : -0.04 * k;
  junta(ossos[O.pelve], null, 0, y, z, mistura(inc * 0.35, senta ? -0.08 : 0.5, k), 0, 0);
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, q = c.pe[i], coxa = i ? O.coxaD : O.coxaE;
    _A.set(s * md.quadrilX, 0, 0).applyMatrix4(ossos[O.pelve]);
    _pe.set(s * md.quadrilX * (senta ? 1.25 : 1.6), md.tornozelo, senta ? 0.06 : 0.1); _T.copy(q.a).lerp(_pe, k);
    _polo.set(s * 0.15, senta ? 0.2 : 0.5, 1);
    dobrar(ossos[coxa], ossos[coxa + 1], _A, _T, md.coxa, md.canela, _polo, null);
    ossos[coxa + 2].makeRotationY(s * 0.1).setPosition(_T2);
  }
}
const POSES = {
  /* CIVIL: braço contrário à perna. `mira` = susto (mãos na cabeça, tronco encolhido); `agacha`, escondido;
     `senta`, no banco; `fala`, a mão direita que conversa; `acena`, ela no alto; `idade`, a coluna curva e o braço que quase não balança;
     `rende`, as duas mãos ao alto. A BENGALA mora no osso da arma: na mão, em pé, do comprimento que falta até o chão.
     ARMADO (o motorista que desce para brigar, js/confronto.js): aí `mira` é o revólver à frente, nas duas mãos, subindo com `alto` */
  civil(c) {
    const { ossos, md, pose: P } = c, corre = suave((c.vel - 2.2) / 1.6), armado = (c.classe & CIVIL.ARMADO) !== 0, mi = armado ? c.mira : 0, m = armado ? 0 : c.mira, s = Math.sin(c.fase) * c.amp, resp = Math.sin(c.t * 1.5) * 0.01;
    const sen = P.senta, aga = P.agacha, id = P.idade, baixo = Math.max(sen, aga), bengala = (c.classe & CIVIL.BENGALA) !== 0;
    const inc = 0.03 + 0.2 * corre + 0.22 * m + 0.14 * id + 0.32 * aga - 0.04 * sen;
    pernas(c, inc, 0.02 + 0.1 * m);
    if (baixo > 0.001) abaixar(c, sen, aga, inc);
    junta(ossos[O.torso], ossos[O.pelve], 0, 0, 0, inc * 0.8 + resp + 0.25 * aga, c._giro * 1.9 * (1 - baixo), 0);
    junta(ossos[O.cabeca], ossos[O.torso], 0, md.pescoco, 0.01, -inc * 0.7 + 0.35 * m - 0.12 * id - 0.2 * aga - P.alto * mi * 0.6, P.cabeca * (1 - m) * (1 - mi) - c._giro, 0);
    const balanco = (0.42 + 0.35 * corre) * (1 - 0.6 * id) * (1 - baixo), g = Math.sin(c.t * 2.3 + c.acaso * 6), h = Math.sin(c.t * 3.4 + c.acaso * 3);
    for (const [l, b] of [[1, O.bracoE], [-1, O.bracoD]]) {
      let bx = -l * balanco * s, ax = -0.18 - 1.25 * corre, bz = 0.09;
      if (sen > 0) { bx = mistura(bx, -0.5, sen); ax = mistura(ax, -0.85, sen); }                       // mãos nas coxas
      if (l < 0 && bengala) { bx = mistura(bx, -0.2 + 0.12 * s, 1 - baixo); ax = mistura(ax, -0.4, 1 - baixo); }
      else if (l < 0 && P.fala > 0) { bx = mistura(bx, -0.38 + 0.12 * g, P.fala); ax = mistura(ax, -1.35 + 0.3 * h, P.fala); bz = mistura(bz, 0.22, P.fala); }
      if (l < 0 && P.acena > 0) { bx = mistura(bx, -2.75, P.acena); ax = mistura(ax, -0.35, P.acena); bz = mistura(bz, 0.18 + 0.3 * Math.sin(c.t * 7), P.acena); }   // braço no alto, de um lado ao outro
      bx = mistura(bx, -2.35, m); ax = mistura(ax, -2.0, m); bz = mistura(bz, 0.42, m);
      if (P.rende > 0) { bx = mistura(bx, -2.9, P.rende); ax = mistura(ax, -0.75, P.rende); bz = mistura(bz, 0.36, P.rende); }
      /* o frentista (js/frentista.js): `bico`, o braço direito à frente e para baixo, com o bico no tanque (a ponta a ~0,7 m do chão, a
         altura da lataria dos três carros: mais alto, no esportivo e no buggy ela ficava acima do ombro do carro, no ar; a medida dela
         é `BICO_F/L/Y` de js/frentista.js); `rodo`, ele no alto, indo e
         vindo no para-brisa. O esquerdo acompanha: na cintura com o bico, apoiado no carro com o rodo. Com o rodo nenhuma mão passa
         de 0,46 m à frente do corpo (a ponta do bico encosta a 0,50), e na subida o cotovelo dobra: o braço esticado e deitado à
         frente, no meio do caminho do bico ao rodo, entrava 4,7 cm no caminhão */
      if (P.bico > 0) { bx = mistura(bx, l < 0 ? -0.62 : -0.3, P.bico); ax = mistura(ax, l < 0 ? -0.18 : -0.9, P.bico); bz = mistura(bz, l < 0 ? 0.12 : 0.3, P.bico); }
      if (P.rodo > 0) { const vai = Math.sin(c.t * 4.2); bx = mistura(bx, l < 0 ? -2.15 + 0.15 * vai : -0.75, P.rodo); ax = mistura(ax, l < 0 ? -0.55 : -0.5, P.rodo) - (l < 0 ? 5.6 * P.rodo * (1 - P.rodo) : 0); bz = mistura(bz, l < 0 ? 0.1 + 0.4 * vai : 0.15, P.rodo); }
      if (mi > 0) { bx = mistura(bx, (l < 0 ? -1.52 : -1.38) - P.alto, mi); ax = mistura(ax, l < 0 ? -0.06 : -0.5, mi); bz = mistura(bz, l < 0 ? -0.1 : -0.42, mi); }
      junta(ossos[b], ossos[O.torso], l * md.ombroX, md.ombroY, 0, bx, 0, l * bz);
      junta(ossos[b + 1], ossos[b], 0, -md.braco, 0, ax, 0, -l * 0.55 * m);
    }
    if (bengala) { _T.set(0, -md.antebraco - 0.02, 0.01).applyMatrix4(ossos[O.antebracoD]); ossos[O.arma].makeScale(1, Math.max(0.05, _T.y), 1).setPosition(_T); }
    else ossos[O.arma].copy(ossos[O.antebracoD]);
  },
  soldado(c) {
    const { ossos, md, pose: P } = c, corre = suave((c.vel - 2.4) / 1.6), m = c.mira, resp = Math.sin(c.t * 1.7) * 0.012;
    const inc = 0.07 + 0.2 * corre * Math.max(0, c.dz) + 0.1 * m;
    pernas(c, inc, 0.02);
    junta(ossos[O.torso], ossos[O.pelve], 0, 0, 0, inc * 0.8 + resp, c._giro * 1.9 + m * -0.32, 0);
    junta(ossos[O.cabeca], ossos[O.torso], 0, md.pescoco, 0.015, -inc * 0.95 - P.alto * m * 0.7, P.cabeca * (1 - m) + m * 0.32 - c._giro, m * -0.12);
    /* arma: baixa e cruzada andando; no ombro, na linha do olho, mirando */
    const bal = Math.sin(c.fase * 2) * 0.018 * c.amp, r = P.fogo ? 0.035 : 0;
    junta(ossos[O.arma], ossos[O.torso], mistura(-0.12, -0.13, m), mistura(0.2, 0.47, m) + bal, mistura(0.24, 0.3, m) - r,
      mistura(0.55 - 0.35 * corre, -P.alto - inc, m), mistura(0.75, 0.32, m), mistura(0.25, 0, m));
    if (P.golpe >= 0) {                            // coronhada: recolhe e estica
      const g = P.golpe, k = g < 0.45 ? -suave(g / 0.45) : 1 - 2 * suave((g - 0.45) / 0.16) * -1 - 2 * suave((g - 0.61) / 0.39);
      junta(ossos[O.arma], ossos[O.torso], -0.1, 0.42, 0.24 + 0.2 * k, -0.2, 1.2 - 0.5 * k, 0.4);
    }
    maos(c, [0, -0.03, 0.0], [0.005, 0.03, 0.34]);
  },
  esqueleto(c) {
    const { ossos, md, pose: P } = c, corre = suave((c.vel - 1.8) / 1.4), m = c.mira, g = P.golpe;
    let ergue = 0, desce = 0;                      // a espada sobe devagar e desce de uma vez
    if (g >= 0) { ergue = suave(g / 0.3); desce = suave((g - 0.41) / 0.09); if (g > 0.68) { const v = suave((g - 0.68) / 0.32); ergue *= 1 - v; desce *= 1 - v; } }
    const inc = 0.1 + 0.22 * corre + 0.1 * m - 0.28 * (ergue - desce) + 0.42 * desce * ergue;
    pernas(c, inc, 0.03);
    junta(ossos[O.torso], ossos[O.pelve], 0, 0.02, -0.01, inc, c._giro * 2 - 0.45 * (ergue - desce) + 0.5 * desce * ergue, Math.sin(c.fase) * 0.05 * c.amp);
    // o crânio balança frouxo no pescoço
    junta(ossos[O.cabeca], ossos[O.torso], 0, md.pescoco, 0.02, -inc * 0.8 + Math.sin(c.fase * 2) * 0.05 * c.amp + 0.05, P.cabeca - c._giro * 1.5, Math.sin(c.t * 1.3) * 0.06 + Math.sin(c.fase) * 0.09 * c.amp);
    const s = Math.sin(c.fase) * c.amp;
    let bx = mistura(-0.15 + 0.55 * s, -0.75, m), ax = mistura(-0.35, -0.95, m), bz = -0.14, lx = mistura(0.5, 0.15, m);
    if (ergue > 0) { bx = mistura(mistura(bx, -2.75, ergue), -0.75, desce); ax = mistura(mistura(ax, -1.15, ergue), -0.18, desce); lx = mistura(mistura(lx, -0.6, ergue), 0.45, desce); bz *= 1 - ergue; }
    junta(ossos[O.bracoD], ossos[O.torso], -md.ombroX, md.ombroY, 0, bx, 0.1, bz);
    junta(ossos[O.antebracoD], ossos[O.bracoD], 0, -md.braco, 0, ax, 0, 0);
    junta(ossos[O.arma], ossos[O.antebracoD], 0, -0.34, 0.015, lx, 0, 0);
    junta(ossos[O.bracoE], ossos[O.torso], md.ombroX, md.ombroY, 0, mistura(-0.1 - 0.5 * s, -0.6, m) + 0.5 * desce, -0.1 - 0.5 * m, 0.16);
    junta(ossos[O.antebracoE], ossos[O.bracoE], 0, -md.braco, 0, mistura(-0.35, -1.35, m), 0, 0);
  },
  zumbi(c) {
    const { ossos, md, pose: P } = c, m = c.mira, g = P.golpe, manca = Math.sin(c.fase);
    let ergue = 0, desce = 0;
    if (g >= 0) { ergue = suave(g / 0.42); desce = suave((g - 0.5) / 0.1); if (g > 0.72) { const v = suave((g - 0.72) / 0.28); ergue *= 1 - v; desce *= 1 - v; } }
    const inc = 0.3 + 0.12 * m - 0.35 * (ergue - desce) + 0.35 * desce * ergue;
    pernas(c, inc, 0.06);
    junta(ossos[O.torso], ossos[O.pelve], 0, 0.02, 0, inc, c._giro * 1.6, 0.09 + manca * 0.1 * c.amp);
    junta(ossos[O.cabeca], ossos[O.torso], 0, md.pescoco - 0.02, 0.03, -inc * 0.7 + 0.12, P.cabeca, 0.3 + Math.sin(c.t * 0.9) * 0.1 - manca * 0.08 * c.amp);
    for (const [s, b, a] of [[1, O.bracoE, 1], [-1, O.bracoD, 0]]) {
      const onda = Math.sin(c.t * 1.1 + a * 2) * 0.09;
      let bx = mistura(-0.35 - inc * 0.5 + 0.3 * s * manca * c.amp, -1.35 - 0.2 * a, m) + onda, ax = mistura(-0.25, -0.35 - 0.3 * (1 - a), m);
      bx = mistura(mistura(bx, -2.6, ergue), -1.1, desce); ax = mistura(mistura(ax, -0.7, ergue), -0.15, desce);
      junta(ossos[b], ossos[O.torso], s * md.ombroX, md.ombroY, 0, bx, 0, s * mistura(0.14, 0.02, Math.max(m, ergue)));
      junta(ossos[b + 1], ossos[b], 0, -md.braco, 0, ax, -s * 0.15 * desce, 0);
    }
    ossos[O.arma].copy(ossos[O.antebracoD]);
  },
  robo(c) {
    const { ossos, md, pose: P } = c, m = c.mira, pisa = Math.abs(Math.sin(c.fase)) * c.amp;
    const inc = 0.03;
    pernas(c, inc, 0.05);
    junta(ossos[O.torso], ossos[O.pelve], 0, 0.02 + 0.02 * pisa, 0, inc, c._giro * 0.8, Math.sin(c.fase) * 0.035 * c.amp);
    // a cabeça varre em passos, como máquina
    const varre = Math.round(Math.sin(c.t * 0.8) * 3) / 3 * 0.5 * (1 - m);
    junta(ossos[O.cabeca], ossos[O.torso], 0, md.pescoco - 0.02, 0.04, -P.alto * m * 0.6, P.cabeca * 0.6 + varre, 0);
    const r = P.fogo ? 0.05 : 0, treme = P.aviso > 0 ? Math.sin(c.t * 70) * 0.006 * P.aviso : 0;
    junta(ossos[O.arma], ossos[O.torso], -md.ombroX - 0.02, mistura(-0.02, 0.2, m) + treme, mistura(0.14, 0.24, m) - r, mistura(0.75, -P.alto - inc, m), 0, 0);
    ombro(c, -1, _A); _T.setFromMatrixPosition(ossos[O.arma]); _polo.set(-0.3, -0.5, -1); _fr.set(0, 0.4, 1);
    dobrar(ossos[O.bracoD], ossos[O.antebracoD], _A, _T, md.braco, md.antebraco * 0.75, _polo, _fr);
    const g = P.golpe, soco = g >= 0 ? (g < 0.5 ? -suave(g / 0.5) * 0.8 : -0.8 + 2.6 * suave((g - 0.5) / 0.12) - 1.8 * suave((g - 0.65) / 0.35)) : 0;
    junta(ossos[O.bracoE], ossos[O.torso], md.ombroX, md.ombroY, 0, -0.15 - 0.4 * Math.sin(c.fase) * c.amp - soco * 0.9, 0, 0.12);
    junta(ossos[O.antebracoE], ossos[O.bracoE], 0, -md.braco, 0, -0.55 - 0.3 * m + 0.35 * soco, 0, 0);
  },
  /* O GOLEM: tudo pesa. O corpo balança para o lado do pé que sustenta, os braços
     sobem devagar (`aviso`) e o murro desce de uma vez (`golpe`) */
  golem(c) {
    const { ossos, md, pose: P } = c, g = P.golpe, s = Math.sin(c.fase) * c.amp, resp = Math.sin(c.t * 1.1);
    const desce = g >= 0 ? suave(g / 0.18) * (1 - suave((g - 0.55) / 0.45)) : 0, ergue = suave(P.ergue || 0) * (1 - (g >= 0 ? suave(g / 0.18) : 0));
    const inc = 0.07 + 0.012 * resp - 0.16 * ergue + 0.5 * desce;
    pernas(c, inc, 0.12);
    junta(ossos[O.torso], ossos[O.pelve], 0, 0.02 + 0.01 * resp, 0, inc, c._giro * 1.2, Math.sin(c.fase) * 0.035 * c.amp);
    junta(ossos[O.cabeca], ossos[O.torso], 0, md.pescoco, 0.22, -inc * 0.8 - P.alto * P.mira * 0.5, P.cabeca - c._giro, 0);
    for (const [l, b] of [[1, O.bracoE], [-1, O.bracoD]]) {
      let bx = 0.05 - l * 0.34 * s, ax = -0.22 - 0.12 * Math.abs(s);
      bx = mistura(mistura(bx, -2.55, ergue), -1.0, desce); ax = mistura(mistura(ax, -0.7, ergue), -0.1, desce);
      junta(ossos[b], ossos[O.torso], l * md.ombroX, md.ombroY, 0, bx, 0, l * mistura(0.13, -0.12, Math.max(ergue, desce)));
      junta(ossos[b + 1], ossos[b], 0, -md.braco, 0, ax, 0, -l * 0.1);
    }
    ossos[O.arma].copy(ossos[O.antebracoD]);
  },
};
export function posar(c) { if (c.semPes && c.morte < 0) acharPes(c); POSES[c.especie](c); }

/* ---- contas que mexem numa pose pronta (js/reacao.js e a queda) ---- */
const TRONCO = [O.torso, O.cabeca, O.bracoE, O.antebracoE, O.bracoD, O.antebracoD, O.arma], DE_CIMA = [O.pelve, ...TRONCO];
const _R = new THREE.Matrix4(), _pv = new THREE.Vector3(), _tz = new THREE.Vector3();
const K = {
  TRONCO, CABECA: [O.cabeca], ESQUERDO: [O.bracoE, O.antebracoE], DIREITO: [O.bracoD, O.antebracoD, O.arma],
  /* gira os ossos de `quais` em torno da junta de `osso` */
  girar(os, osso, rx, ry, rz, quais) {
    const e = os[osso].elements; _pv.set(e[12], e[13], e[14]);
    _R.makeRotationFromEuler(_e.set(rx, ry, rz)); _tz.copy(_pv).applyMatrix4(_R); _R.setPosition(_pv.sub(_tz));
    for (const o of quais) os[o].premultiply(_R);
  },
  /* o quadril desce `h` com os pés onde estão: os joelhos dobram */
  agachar(os, md, h) {
    for (const o of DE_CIMA) os[o].elements[13] -= h;
    for (let i = 0; i < 2; i++) {
      const coxa = i ? O.coxaD : O.coxaE, f = os[coxa + 2].elements;
      _A.set((i ? -1 : 1) * md.quadrilX, 0, 0).applyMatrix4(os[O.pelve]); _T.set(f[12], f[13], f[14]);
      _polo.set(f[8] + (i ? -0.25 : 0.25), 0, f[10]);
      dobrar(os[coxa], os[coxa + 1], _A, _T, md.coxa, md.canela, _polo, null);
    }
  },
};
const _des = Array.from({ length: N_OSSOS }, () => new THREE.Matrix4());
/* os ossos que se DESENHAM de quem está vivo: a pose, mais o que o tiro fez */
function sentido(c) {
  for (let i = 0; i < N_OSSOS; i++) _des[i].copy(c.ossos[i]);
  aplicar(c.dor, _des, c.md, O, K);
  return _des;
}

/* ---- o chão debaixo de quem caiu: altura (no corpo) no ponto (x, z) do corpo ---- */
const temChao = c => { const p = c.group.position; return !!c.chao && Math.abs(c.chao(p.x, p.z) - p.y) < 0.25 * c.md.tam; };
function alturaEm(c, x, z) {
  const e = c.base.elements, p = c.group.position, L = 2.5 * c.md.tam;
  return Math.max(-L, Math.min(L, (c.chao(e[0] * x + e[8] * z + p.x, e[2] * x + e[10] * z + p.z) - p.y) / (c.group.scale.y || 1)));
}
/* O LEITO de quem cai no rumo (x, z): o plano do chão, da sola à cabeça e de um ombro ao outro
   (`_ladeira` e `_lado`, de subida por metro), e o que se devolve é o quanto o chão foge dele.
   Ladeira e lance de escada são planos; degrau alto, mureta e vão, não: lido a 1,5 m, o vão da
   escada virava ladeira de 60°, e o corpo ficava atravessado nele, com os pés a 2 m do piso */
const DEITA = [0.5, 1, 1.5, 1.9], OMBRO = 0.35, FOGE = 0.3, INGREME = 0.9; let _ladeira = 0, _lado = 0;
function leito(c, x, z) {
  const h = alturaEm(c, 0, 0), em = (s, w) => alturaEm(c, x * s + z * w, z * s - x * w); let foge = 0;
  _ladeira = (em(1.5, 0) - h) / 1.5; _lado = (em(0.8, OMBRO) - em(0.8, -OMBRO)) / (2 * OMBRO);
  if (Math.hypot(_ladeira, _lado) > INGREME) return 9;
  for (const s of DEITA) for (let w = -OMBRO; w <= OMBRO; w += OMBRO) foge = Math.max(foge, Math.abs(em(s, w) - h - _ladeira * s - _lado * w));
  return foge;
}
/* sem piso no rumo da bala ele cai para onde há, no rumo mais perto dela; sem nenhum, no dela mesmo */
const RUMOS = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2, -2, 2.4, -2.4, 2.8, -2.8, Math.PI];
function acharLeito(c) {
  const { sx, sz } = c;
  for (const a of RUMOS) {
    const s = Math.sin(a), k = Math.cos(a), x = sx * k + sz * s, z = sz * k - sx * s;
    if (leito(c, x, z) < FOGE) { c.sx = x; c.sz = z; return; }
  }
}
/* segundos até a peça solta tocar o chão */
const pousa = s => (s.vy + Math.sqrt(s.vy * s.vy + 19.6 * Math.max(0.01, s.y - s.chao))) / 9.8;

/* ---------------- queda: cai inteiro (gente, máquina) ou desmonta (esqueleto) ----------------
   Tudo é função do tempo de morte. Quando o corpo para, a conta para junto
   (`parado`): dali em diante só se copia a pose guardada. */
const _eixo = new THREE.Vector3(), _T3 = new THREE.Matrix4(), _giro = new THREE.Quaternion(), _cima = new THREE.Vector3(0, 1, 0), _nor = new THREE.Vector3();
const BRACOS = [O.bracoE, O.antebracoE, O.bracoD, O.antebracoD, O.arma], _q2 = new THREE.Quaternion(), _p2 = new THREE.Vector3();
/* M = de `antes` (k = 0) até M (k = 1): sem isto a arma pulava da mão no quadro da morte */
function misturar(M, antes, k) {
  M.decompose(_p, _q, _k); antes.decompose(_p2, _q2, _k);
  M.compose(_p2.lerp(_p, k), _q2.slerp(_q, k), _um);    // `_q.slerpQuaternions(_q2, _q, k)` copia _q2 por cima de _q e nunca chega
}
function cair(c) {
  const p = c.group.position;
  if (c.parado && c.ax === p.x && c.ay === p.y && c.az === p.z) return;
  c.ax = p.x; c.ay = p.y; c.az = p.z;
  const t = c.morte, { ossos } = c, G = 9.8;
  if (desmonta(c)) {
    let fim = 0;
    c.solta.forEach((s, i) => {
      const tq = pousa(s), k = Math.min(t, tq), u = Math.max(0, t - tq);
      const pulo = Math.max(0, 0.7 * u - 0.5 * G * u * u), a = Math.min(t, tq + 0.35), f = k / tq;
      _q.slerpQuaternions(s.q0, s.q1, f * f).premultiply(_giro.setFromAxisAngle(_cima, s.w * a * 2));
      if (s.inc) _q.premultiply(_giro.identity().slerp(s.inc, f * f));
      ossos[i].compose(_p.set(s.x + s.vx * a, Math.max(s.chao, s.y + s.vy * k - 0.5 * G * k * k) + pulo, s.z + s.vz * a), _q, _um);
      fim = Math.max(fim, tq + 0.4);
    });
    c.parado = t > fim;
    return;
  }
  const robo = c.especie === 'robo', J = c.tombo, dura = J.dura * (robo ? 1.5 : 1), costas = c.sz < 0;
  /* os joelhos cedem, e o corpo tomba no rumo da bala; quica uma vez de leve */
  const k = Math.max(0, t - J.espera), f = Math.min(1, k / dura), bate = k - dura;
  const ang = (Math.PI / 2 - (!robo ? 0.06 : costas ? 0.14 : -0.04)) * f * f - (bate > 0 && bate < 0.22 ? Math.sin(bate / 0.22 * Math.PI) * 0.09 : 0);
  const solto = suave(t / 0.45), amp = c.amp, v = c.acaso - 0.5;
  c.amp *= 1 - solto; c.solto = solto; posar(c); c.amp = amp;       // as pernas largam a passada em que ele morreu
  const larga = suave(t / 0.22); if (larga < 1) for (const o of BRACOS) _des[o].copy(ossos[o]);       // e as mãos, o que seguravam
  // e a coluna estica: corcunda, o morto ficava apoiado na testa
  _T3.copy(ossos[O.pelve]).invert(); ossos[O.torso].premultiply(_T3).decompose(_p, _q, _k); _q.slerp(_giro.identity(), solto); ossos[O.torso].compose(_p, _q, _um).premultiply(ossos[O.pelve]);
  junta(ossos[O.cabeca], ossos[O.torso], 0, c.md.pescoco, 0.01, 0, 0.5 * solto * (v < 0 ? -1 : 1), 0);
  // os braços ficam para trás do corpo que cai, e terminam abertos no chão, um mais alto que o outro
  const atraso = Math.sin(Math.min(1, t / (J.espera + dura)) * Math.PI) * (robo ? 0.35 : 1.1);
  for (const [b, s] of [[O.bracoE, 1], [O.bracoD, -1]]) {
    junta(ossos[b], ossos[O.torso], s * c.md.ombroX, c.md.ombroY, 0, (costas ? -0.12 : robo ? 0.4 : 0.05) * solto - atraso, 0, s * (robo ? 0.5 : 1.05 + s * v * 1.1) * solto);
    junta(ossos[b + 1], ossos[b], 0, -c.md.braco, 0, -0.3 * solto - 0.4 * atraso, 0, 0);
    if (larga < 1) {                               // o cotovelo segue o braço: misturado à parte, ele soltava
      misturar(ossos[b], _des[b], larga); misturar(ossos[b + 1], _des[b + 1], larga);
      ossos[b + 1].setPosition(_p.set(0, -c.md.braco, 0).applyMatrix4(ossos[b]));
    }
  }
  if (robo) { junta(ossos[O.arma], ossos[O.antebracoD], 0, -0.1, 0, Math.PI / 2, 0, 0); if (larga < 1) misturar(ossos[O.arma], _des[O.arma], larga); }
  else if (c.especie !== 'soldado') ossos[O.arma].copy(ossos[O.antebracoD]);
  // de bruços a ponta do pé estica para trás: em pé nela, o corpo ficava apoiado nos dedos
  if (!costas) for (const o of [O.peE, O.peD]) ossos[o].multiply(_m.makeRotationX(1.25 * f * f));
  if (c.dor.viva) aplicar(c.dor, ossos, c.md, O, K);       // o tranco do último tiro ainda corre
  const resta = robo ? 0 : costas ? 0.1 + 0.08 * v : 0.02, desce = mistura(J.agacha * suave(t / (J.espera + 0.6 * dura)), resta, suave((f - 0.55) / 0.45));
  if (desce > 0.004) K.agachar(ossos, c.md, desce);
  _eixo.set(c.sz, 0, -c.sx).normalize();
  // ninguém tomba de lado como tábua: o corpo vira de peito ou de costas enquanto cai
  _T3.makeRotationAxis(_eixo, ang).multiply(_m.makeRotationY((costas ? Math.atan2(-c.sx, -c.sz) : Math.atan2(c.sx, c.sz)) * suave(t / 0.6) + J.giro * (v < 0 ? -1 : 1) * Math.sin(f * Math.PI)));
  /* deita no plano do chão que está debaixo DELE, não no do pé; onde não há plano, no nível do pé */
  const relevo = temChao(c), { sx: x, sz: z } = c, plano = relevo && leito(c, x, z) < FOGE, d = plano ? _ladeira : 0, l = plano ? _lado : 0, h0 = relevo ? alturaEm(c, 0, 0) : 0;
  if (relevo) {
    _nor.set(-d * x - l * z, 1, -d * z + l * x).normalize();
    _giro.setFromUnitVectors(_cima, _nor); _q.identity().slerp(_giro, f * f); _T3.premultiply(_m.makeRotationFromQuaternion(_q));
  }
  /* assenta: o ponto mais baixo do corpo tombado encosta no chão, sem entrar nele. O degrau ou a
     mureta que sobe acima do plano não conta: um pé em cima dele levantava o corpo inteiro */
  let baixo = 9;
  for (const a of ACERTO[c.especie]) {
    const e = ossos[a.o].elements; _p.set(e[4] * a.y + e[8] * a.z + e[12], e[5] * a.y + e[9] * a.z + e[13], e[6] * a.y + e[10] * a.z + e[14]).applyMatrix4(_T3);
    const no = h0 + d * (_p.x * x + _p.z * z) + l * (_p.x * z - _p.z * x), h = relevo ? alturaEm(c, _p.x, _p.z) : 0;
    baixo = Math.min(baixo, _p.y - a.r * 0.85 - (h > no + FOGE ? no : h));
  }
  _T3.setPosition(0, -baixo * suave(t / 0.28), 0);     // aos poucos: as bolas do pé passam da sola, e quem morria em pé subia 6 cm
  for (let i = 0; i < N_OSSOS; i++) if (i !== O.arma || c.especie !== 'soldado') ossos[i].premultiply(_T3);
  if (c.especie === 'soldado') {                           // o fuzil escapa da mão e cai ao lado
    const x = -0.55 * solto - 0.1 + c.sx * 0.3 * solto, z = 0.35 + c.sz * 0.3 * solto, g = relevo ? alturaEm(c, x, z) : 0;
    junta(ossos[O.arma], null, x, Math.max(0.05 + g, 0.95 - 4.9 * t * t), z, 0.05, 1.1 + t * 2 * (1 - f), 1.3 * solto);
    if (relevo) { const e = ossos[O.arma].elements; _p.set(e[12], e[13], e[14]); ossos[O.arma].premultiply(_m.makeRotationFromQuaternion(_giro)).setPosition(_p); }
    if (larga < 1) misturar(ossos[O.arma], _des[O.arma], larga);
  }
  c.parado = bate > 0.25 && t > 0.7 && !c.dor.viva;
}
/* quanto o corpo já afundou, no fim da queda (m, no corpo) */
const afundou = c => (c.fica ? 0 : desmonta(c) ? Math.max(0, c.morte - (QUEDA_S[c.especie] - 1)) * 0.35 * c.md.tam ** 1.6 : Math.max(0, c.morte - (QUEDA_S[c.especie] - 2)) * 0.3);

/* ================= DESENHO ================= */
const porCena = new WeakMap();
export function corposDe(scene, csmMat = null) {
  if (!porCena.has(scene)) porCena.set(scene, criar(scene, csmMat));
  return porCena.get(scene);
}

function criar(scene, csmMat) {
  return noSeed(() => {
    const raiz = new THREE.Object3D();
    raiz.name = 'inimigos';
    /* o three chama `update(câmera)` de todo `isLOD` no meio do desenho, antes
       da sombra e com a câmera que envolve os DOIS olhos (como js/bonecos.js) */
    raiz.isLOD = true; raiz.autoUpdate = true;
    const especies = {};
    function abrir(especie) {
      if (especies[especie]) return especies[especie];
      return noSeed(() => {
        const base = montarCorpo(especie), g = instanciada(base);
        const E = { lista: [], uCorpos: { value: null }, dados: null, linhas: 0, malha: null, miudas: null, chefe: null, trechos: base.userData.trechos, inicio: 0, fim: 0, naTela: 0, comSombra: 0 };
        const mat = new THREE.MeshStandardMaterial();
        mat.name = 'corpoDeInimigo';
        if (csmMat) csmMat(mat);
        const doCsm = mat.onBeforeCompile;
        mat.onBeforeCompile = function (sh, r) { doCsm.call(this, sh, r); sh.uniforms.uCorpos = E.uCorpos; shaderDoCorpo(sh); comLampadas(sh); };
        mat.customProgramCacheKey = () => 'inimigos';
        const sombra = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        sombra.onBeforeCompile = sh => { sh.uniforms.uCorpos = E.uCorpos; shaderDaSombra(sh); };
        sombra.customProgramCacheKey = () => 'inimigosSombra';
        /* é aqui que o aquecimento do menu acha a textura (js/prewarm.js), como em js/bonecos.js: sem isto a de cada
           espécie era criada na placa no quadro em que o primeiro bicho dela aparecia */
        mat.uniforms = sombra.uniforms = { uCorpos: E.uCorpos }; crescer(E, 1);
        const m = E.malha = new THREE.Mesh(g, mat);
        m.name = 'inimigos:' + especie; m.frustumCulled = false; m.visible = false; m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = sombra;
        /* a sombra é do contorno, e só de quem está perto (as primeiras linhas): fivela e
           dedo não chegam a um texel dela, e a de um homem a 45 m são dois pixels. Com a
           guarnição do morro à vista eram 111 mil triângulos por cascata */
        m.onBeforeShadow = () => { g.setDrawRange(E.inicio, E.trechos.contorno - E.inicio); g.instanceCount = E.comSombra; };
        m.onAfterShadow = () => { g.setDrawRange(E.inicio, E.fim - E.inicio); g.instanceCount = E.naTela; };
        if (E.trechos.miuda > E.trechos.contorno) {     // o segundo comando, só quando há gente de perto E de longe
          E.miudas = new THREE.Mesh(instanciada(base), mat);
          E.miudas.name = 'miudas:' + especie; E.miudas.frustumCulled = false; E.miudas.visible = false; E.miudas.receiveShadow = true;
          E.miudas.geometry.setDrawRange(E.trechos.contorno, E.trechos.miuda - E.trechos.contorno);
          m.add(E.miudas);
        }
        if (E.trechos.chefe) {                          // o chefe é UM: as peças dele num comando só dele, e só com ele à vista
          const q = E.chefe = new THREE.Mesh(instanciada(base), mat);
          q.name = 'chefe:' + especie; q.frustumCulled = false; q.visible = false; q.castShadow = q.receiveShadow = true; q.customDepthMaterial = sombra;
          q.geometry.instanceCount = 1;
          m.add(q);
        }
        raiz.add(m); aquecer = 4;                      // espécie que chega depois (o golem, na partida) aquece ainda na cabine
        return especies[especie] = E;
      });
    }
    /* mesmos vértices, mesmo índice: o que muda é o trecho e quantos */
    function instanciada(base) {
      const g = new THREE.InstancedBufferGeometry();
      for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
      g.setIndex(base.index); g.instanceCount = 0;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
      return g;
    }
    /* UM COMANDO POR ESPÉCIE, só com o trecho que alguém na tela usa. Todos perto, ou
       todos longe: um comando. Misturados: o contorno de todos, e as miúdas num
       segundo comando para as primeiras linhas, que são as de quem está perto. O chefe
       fica na linha 0, antes de todos (`n` e `pertos` não o contam). */
    function trechos(E, n, pertos, executivo, chefe) {
      const T = E.trechos, juntas = pertos === n, g = E.malha.geometry;
      E.inicio = executivo ? T.chefe : T.executivo; E.fim = juntas ? T.miuda : T.contorno;
      E.comSombra = pertos + chefe; g.instanceCount = E.naTela = n + chefe; g.setDrawRange(E.inicio, E.fim - E.inicio);
      if (E.miudas) { E.miudas.visible = pertos > 0 && !juntas; E.miudas.geometry.instanceCount = pertos + chefe; }
      if (E.chefe) { E.chefe.visible = chefe > 0; E.chefe.geometry.setDrawRange(0, executivo ? T.chefe : T.gente); }      // com Executivo à vista, o rosto e as mãos já vão no comando de todos
    }
    function crescer(E, n = E.lista.length) {
      if (n <= E.linhas) return;
      E.linhas = Math.max(n, E.linhas * 2, 8);
      if (E.uCorpos.value) E.uCorpos.value.dispose();
      E.dados = new Float32Array(COLUNAS * E.linhas * 4);
      E.uCorpos.value = noSeed(() => new THREE.DataTexture(E.dados, COLUNAS, E.linhas, THREE.RGBAFormat, THREE.FloatType));
      E.uCorpos.value.needsUpdate = true;
    }
    /* os primeiros quadros (menu) desenham as quatro espécies com zero instâncias:
       é o que linka o programa da SOMBRA, que o prewarm não alcança — senão ele
       compilaria no quadro em que o primeiro inimigo aparece */
    let n = 0, aquecer = 4;
    function corpo(especie, group, { classe = 0, tinta = 0xffffff, chao = null, fica = false, pele = 0, cabelo = 0 } = {}) {
      return noSeed(() => {
        const E = abrir(especie), c = criarIndividuo(especie, group, ++n);
        c.geometria = E.malha.geometry; c.classe = classe; c.tinta.setHex(tinta); c.chao = chao; c.fica = fica; c.pele = pele; c.cabelo = cabelo;
        E.lista.push(c); crescer(E);
        return c;
      });
    }
    /* desenha quem está vivo e visível, e quem acabou de cair */
    const aparece = c => (c.morte >= 0 ? c.fica && c.group.visible || c.morte < QUEDA_S[c.especie] : c.group.visible && c.group.parent === scene);
    const planos = new THREE.Matrix4(), frustum = new THREE.Frustum(), esfera = new THREE.Sphere(), olho = new THREE.Vector3();
    function gravar(E, c, linha) {
      if (c.morte >= 0) cair(c); else { posar(c); c.posadoEm = c.tique; }
      if (c.morte < 0) { c.group.updateMatrix(); _g.copy(c.group.matrix); }
      else { _g.copy(c.base); if (c.fica || !desmonta(c)) _g.setPosition(c.group.position); _g.elements[13] -= afundou(c) * c.group.scale.y; }
      const os = c.morte < 0 && c.dor.viva && c.sente ? sentido(c) : c.ossos;
      let d = linha * COLUNAS * 4; const D = E.dados;
      for (let i = 0; i < N_OSSOS; i++) {
        const e = _m.multiplyMatrices(_g, os[i]).elements;
        for (let k = 0; k < 3; k++) { D[d++] = e[k]; D[d++] = e[4 + k]; D[d++] = e[8 + k]; D[d++] = e[12 + k]; }
      }
      const P = c.pose, vivo = c.morte < 0, brilho = vivo ? 0.75 + P.aviso * 3.2 + (P.mira > 0.5 ? 0.5 : 0) : Math.max(0, 1 - c.morte * 2.5);
      D[d++] = c.tinta.r; D[d++] = c.tinta.g; D[d++] = c.tinta.b; D[d++] = P.fogo ? c.classe | CLASSE.FOGO : c.classe;
      D[d++] = brilho; D[d++] = vivo ? P.impacto * P.impacto * 0.55 : 0; D[d++] = c.pele; D[d] = c.cabelo;   // o acerto acende o corpo por um instante
    }
    raiz.update = camera => {
      planos.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(planos, camera.coordinateSystem, camera.reversedDepth);
      olho.setFromMatrixPosition(camera.matrixWorld);
      const miudasAte = MIUDAS_ATE * Math.max(1, camera.projectionMatrix.elements[5] / ZOOM);
      let verba = VERBA;
      for (const k in especies) {
        const E = especies[k]; let n = 0, pertos = 0, executivo = false, chefe = null;
        for (const c of E.lista) {
          c.visto = false;
          if (!aparece(c)) continue;
          const p = c.group.position, s = Math.max(1, c.group.scale.y), d = olho.distanceTo(p);
          if (d > LONGE) continue;
          esfera.center.set(p.x, p.y + 1.05 * s * c.md.tam, p.z); esfera.radius = 2.4 * s * Math.sqrt(c.md.tam);
          if (!frustum.intersectsSphere(esfera)) continue;
          c.perto = d < 32 * c.md.tam; c.visto = true; c.sente = c.dor.viva && d < PERTO * c.md.tam && verba-- > 0;
          c.longe = d > (c.longe ? miudasAte - 2 : miudasAte);        // a folga: quem para na divisa não fica piscando
          if (c.classe & CLASSE.CHEFE && !chefe) { chefe = c; continue; }
          n++; if (!c.longe) pertos++;
          if (c.classe & CLASSE.EXECUTIVO) executivo = true;
        }
        const um = chefe ? 1 : 0; let perto = um, longe = um + pertos;
        if (chefe) gravar(E, chefe, 0);
        for (const c of E.lista) if (c.visto && c !== chefe) gravar(E, c, c.longe ? longe++ : perto++);
        E.malha.visible = n + um > 0 || aquecer > 0; trechos(E, n, pertos, executivo, um);
        if (n + um) E.uCorpos.value.needsUpdate = true;
      }
      if (aquecer) aquecer--;
    };
    scene.add(raiz);
    return { raiz, corpo, especies, ESPECIES };
  });
}
