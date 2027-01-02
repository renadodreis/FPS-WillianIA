//# allFunctionsCalledOnLoad
/* ================================================================
   O CORPO DOS BICHOS: a passada, a pose e a forma dos que vivem perto
   de gente (vira-lata e galinha).

   "Corrija a IA, movimentação, colisão e animações dos cachorros e demais
   animais" (o dono). A pata balançava de LADO: o modelo olha para +X e a
   perna girava em rotation.x. Medido no laudo: 0 cm de frente para trás,
   18,5 cm de lado, e o pé escorregando a 115 % da velocidade do corpo.

   Aqui a perna gira em rotation.z (frente e trás do modelo) e a FASE vem da
   distância andada, não do relógio: no apoio o pé volta, em relação ao
   quadril, exatamente o que o corpo andou, e por isso fica parado no chão.
   As marchas são as do quadrúpede de verdade (Hildebrand, "Analysis of
   tetrapod gaits", 1965; Alexander, "The gaits of bipedal and quadrupedal
   animals", 1984): o passo em sequência lateral (pata de trás, a da frente
   do mesmo lado, e o outro lado), com três patas no chão; o trote em
   diagonais, meio a meio; o galope transverso, com as de trás quase juntas,
   as da frente quase juntas e o corpo no ar entre elas. Quem decide a marcha
   é a velocidade, como num cão (o trote começa perto de 1,9 m/s num de
   porte médio, o galope perto de 4).

   A perna é de um segmento só: no apoio ela ESTICA ou ENCOLHE até o chão
   debaixo do pé (escala no eixo dela), e no balanço encolhe para o pé subir.
   Na ladeira o corpo inclina pelo chão das quatro patas, de frente e de lado,
   e a perna fica de prumo: o laudo media 17,9 % das patas de apoio fora do
   chão com a inclinação lateral a 60 %.
   ================================================================ */
import * as THREE from 'three';
import { fuseBody, corpoComSombra } from './meshutils.js';

/* fase de cada perna no ciclo (0..1) e quanto do ciclo ela passa no chão.
   Índices do quadrúpede: 0 frente-direita, 1 frente-esquerda, 2 trás-direita,
   3 trás-esquerda (o lado +Z do modelo é a direita). `ang`: meia abertura da
   perna, em radianos, na velocidade de referência `vref` (m/s por metro de perna) */
export const MARCHAS = Object.freeze({
  passo: Object.freeze({ fase: [0.75, 0.25, 0.5, 0], apoio: 0.64, ang: 0.28, vref: 2.6 }),
  trote: Object.freeze({ fase: [0, 0.5, 0.5, 0], apoio: 0.5, ang: 0.4, vref: 6.2 }),
  galope: Object.freeze({ fase: [0.6, 0.5, 0.1, 0], apoio: 0.34, ang: 0.56, vref: 12.5 }),
  ave: Object.freeze({ fase: [0, 0.5], apoio: 0.6, ang: 0.42, vref: 5 }),
  aveCorre: Object.freeze({ fase: [0, 0.5], apoio: 0.42, ang: 0.6, vref: 14 }),
});
/* m/s por metro de perna em que cada marcha começa (número de Froude ~0,5 e ~2,5:
   Alexander 1984; um cão de perna de 0,42 m troca a 1,6 e a 4,2 m/s) */
export const TROCA = Object.freeze({ trote: 3.8, galope: 9.8, aveCorre: 6 });
export function marchaPara(vel, perna, bipede = false) {
  const f = vel / perna;
  if (bipede) return f > TROCA.aveCorre ? MARCHAS.aveCorre : MARCHAS.ave;
  return f > TROCA.galope ? MARCHAS.galope : f > TROCA.trote ? MARCHAS.trote : MARCHAS.passo;
}

const ESTICA = 1.28, ENCOLHE = 0.62, LEVANTA = 0.2;   // a perna vai de 62 % a 128 % do comprimento; no balanço o pé sobe 20 % dela

export function novaPassada(n) {
  return { base: 0, off: new Float32Array(n), apoio: 0.64, amp: 0, ang: new Float32Array(n), lev: new Float32Array(n), noChao: new Uint8Array(n).fill(1),
    s: new Float32Array(n), meia: 0, ciclo: 1, firme: 0, dir: 1,
    pe: new Float32Array(3 * n), plantado: new Uint8Array(n), ini: new Float32Array(3 * n), temIni: new Uint8Array(n) };
}
const frac = u => u - Math.floor(u);
const suave = k => k * k * (3 - 2 * k);

/* UM QUADRO DE PASSADA. `d` = metros andados NA DIREÇÃO do corpo neste quadro (com
   sinal), `vel` = velocidade de verdade, `perna` = comprimento da perna em metros.
   Escreve em `P.ang` (giro de cada perna, + = pé para a frente), `P.lev` (0..1, o pé
   subindo) e `P.noChao`. `ladeira`: o nariz do corpo, em rad. Devolve quanto o quadril desce
   (a perna mais em pé no apoio). */
export function passada(P, M, d, vel, perna, dt, ladeira = 0) {
  const k = Math.min(1, dt * 5);
  P.apoio += (M.apoio - P.apoio) * k;
  /* na ladeira o passo encurta (e a cadência sobe): com a passada inteira, o pé de trás no fim do
     apoio fica ladeira abaixo e além do alcance da perna (a 24°, 134 % dela no galope) */
  const curta = Math.max(0.55, 1 - 0.8 * Math.abs(Math.tan(ladeira)));
  const quer = vel > 0.08 ? M.ang * curta * Math.max(0.45, Math.min(1.15, vel / (M.vref * perna))) : 0;
  P.amp += (quer - P.amp) * Math.min(1, dt * 7);
  const meia = perna * Math.sin(Math.max(0.03, P.amp)), ciclo = 2 * meia / P.apoio;
  P.base = frac(P.base + d / ciclo);
  const firme = Math.min(1, P.amp / 0.06);              // parado, a perna volta a prumo sem tremer
  P.meia = meia; P.ciclo = ciclo; P.firme = firme; if (Math.abs(d) > 1e-5) P.dir = d > 0 ? 1 : -1;
  let desce = Infinity;
  for (let i = 0; i < P.off.length; i++) {
    let falta = M.fase[i] - P.off[i]; falta -= Math.round(falta);
    P.off[i] = frac(P.off[i] + falta * Math.min(1, dt * 3));
    const u = frac(P.base + P.off[i]);
    let x, lev = 0;
    let sw = -1;
    if (u < P.apoio) x = 1 - 2 * u / P.apoio;
    else { sw = (u - P.apoio) / (1 - P.apoio); x = -1 + 2 * suave(sw); lev = Math.sin(Math.PI * sw); }
    const a = Math.asin(Math.max(-1, Math.min(1, x * meia / perna))) * firme;
    P.ang[i] = a; P.lev[i] = lev * firme; P.s[i] = sw; P.noChao[i] = firme < 1 ? (lev * firme < 0.05 ? 1 : 0) : sw < 0 ? 1 : 0;
    if (P.noChao[i]) desce = Math.min(desce, perna * (1 - Math.cos(a)));
  }
  return desce === Infinity ? 0 : desce;
}

/* A POSE NO MUNDO: corpo inclinado pelo chão debaixo dos quadris, perna de prumo
   esticando até o chão debaixo do pé. `quadris`: [[x, z], ...] em tamanhos no
   modelo (+X é a frente). `a.group` é o nó do corpo (Group ou osso). */
const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _h = new THREE.Vector3(), _f = new THREE.Vector3();
export function assentar(a, P, quadris, perna, dt, chao) {
  const g = a.group, p = g.position, s = a.size, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
  // o chão debaixo de cada quadril (direita do modelo = (-cos yaw, sin yaw))
  let fr = 0, tr = 0, di = 0, es = 0, nf = 0, nt = 0, nd = 0, ne = 0, soma = 0;
  for (const [hx, hz] of quadris) {
    const x = p.x + fx * hx * s - fz * hz * s, z = p.z + fz * hx * s + fx * hz * s, y = chao(x, z, p.y + 0.6);
    soma += y;
    if (hx > 0) { fr += y; nf++; } else { tr += y; nt++; }
    if (hz > 0) { di += y; nd++; } else if (hz < 0) { es += y; ne++; }
  }
  const lx = Math.abs(quadris[0][0]) * 2 * s, lz = Math.abs(quadris[0][1]) * 2 * s;
  const pz = nf && nt ? Math.atan2(fr / nf - tr / nt, lx) : 0;               // nariz para cima
  const px = nd && ne && lz > 1e-3 ? Math.atan2(di / nd - es / ne, lz) : 0; // lado direito mais alto: o topo pende para a esquerda
  const m = Math.min(1, dt * 10);
  a.pz = (a.pz || 0) + (Math.max(-0.7, Math.min(0.7, pz)) - (a.pz || 0)) * m;
  a.px = (a.px || 0) + (Math.max(-0.6, Math.min(0.6, -px)) - (a.px || 0)) * m;
  return soma / quadris.length;
}
/* depois de `g.position` e `g.rotation` escritos: cada perna até o pé.
   No APOIO o pé é PLANTADO: no quadro em que ele toca, guarda-se o ponto do chão em
   que a perna da passada chega; dali até ele sair, a perna é que vai até o ponto
   (direção e comprimento: IK de um segmento), e o pé desenhado não se mexe — nem
   quando o corpo vira, sobe a ladeira ou muda de marcha no meio do apoio.
   No BALANÇO o pé vai, no MUNDO, do ponto onde saiu ao ponto onde a passada vai
   tocar (a frente do quadril, mais o que o corpo ainda anda até lá), em curva suave
   e subindo no meio: sai e chega parado, como o casco de verdade.
   Antes a perna seguia o ângulo da passada e só esticava até o chão: o pé escorregava
   até 14,5 cm no galope e 39 cm na ladeira, e o do balanço raspava o chão a 17 cm por
   quadro antes de tocar (test/bichos.test.js).
   Se o ponto sai do alcance (a perna passaria de 128 % ou de 1,3 rad), a perna vai o
   que dá na direção dele e o pé sai do chão um pouco antes; parado (sem amplitude), o
   pé solta e a perna fica de prumo.
   `livre`: o corpo está tombando, e nenhum pé fica preso ao chão. */
const _iq = new THREE.Quaternion(), _v = new THREE.Vector3();
const ABRE = 1.3, ABRE_LADO = 0.6;
/* a perna de quadril `_h` até o ponto do mundo (x, y, z), no limite do que ela alcança */
function pernaAte(l, perna, x, y, z) {
  _v.set(x - _h.x, y - _h.y, z - _h.z);
  const L = _v.length(); _v.applyQuaternion(_iq).divideScalar(L || 1);
  let rz = Math.asin(Math.max(-1, Math.min(1, _v.x))), rx = Math.atan2(-_v.z, -_v.y), esc = L / perna;
  rz = Math.max(-ABRE, Math.min(ABRE, rz)); rx = Math.max(-ABRE_LADO, Math.min(ABRE_LADO, rx)); esc = Math.max(ENCOLHE, Math.min(ESTICA, esc));
  l.rotation.set(rx, 0, rz); l.scale.set(1, esc, 1);
}
export function pernasNoChao(a, P, perna, chao, livre = false) {
  const g = a.group, px = a.px || 0, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
  _e.set(px, a.yaw - Math.PI / 2, a.pz || 0, 'YXZ'); _q.setFromEuler(_e); _iq.copy(_q).invert();
  const planta = !livre && P.firme >= 1;
  for (let i = 0; i < a.legs.length; i++) {
    const l = a.legs[i], j = 3 * i;
    _h.copy(l.position).applyQuaternion(_q).add(g.position);           // o quadril no mundo
    const ang = Math.max(-ABRE, Math.min(ABRE, P.ang[i] - (a.pz || 0)));
    if (planta && P.noChao[i]) {
      /* fora do alcance (o fim do apoio ladeira acima), a perna vai o que dá na direção do
         ponto: o pé sai um pouco antes do chão em vez de escorregar nele */
      if (P.plantado[i]) { pernaAte(l, perna, P.pe[j], P.pe[j + 1], P.pe[j + 2]); continue; }
      /* o toque: onde o balanço deixou o pé (ele já está no chão, parado); sem balanço antes
         (saindo do parado), meia passada à frente do quadril — atrás, andando de ré */
      if (!P.temIni[i]) { const x = _h.x + fx * P.dir * P.meia, z = _h.z + fz * P.dir * P.meia; P.pe[j] = x; P.pe[j + 1] = chao(x, z, _h.y); P.pe[j + 2] = z; }
      P.plantado[i] = 1; P.temIni[i] = 0;
      pernaAte(l, perna, P.pe[j], P.pe[j + 1], P.pe[j + 2]);
      continue;
    } else if (planta && P.s[i] >= 0) {
      /* o balanço, no mundo: de onde saiu até onde vai tocar */
      if (P.plantado[i]) { P.ini[j] = P.pe[j]; P.ini[j + 1] = P.pe[j + 1]; P.ini[j + 2] = P.pe[j + 2]; P.temIni[i] = 1; P.plantado[i] = 0; }
      if (P.temIni[i]) {
        const vai = P.dir > 0, k = vai ? P.s[i] : 1 - P.s[i], falta = (1 - k) * (1 - P.apoio) * P.ciclo * P.dir;
        const alvo = (vai ? P.meia : -P.meia) + falta, tx = _h.x + fx * alvo, tz = _h.z + fz * alvo, ty = chao(tx, tz, _h.y);
        /* o pé chega ao ponto um pouco antes de a fase virar apoio e espera nele (o ponto é fixo no
           mundo: o que falta andar encolhe junto com o quadril que avança) — a 60 quadros por
           segundo o último quadro do balanço cai em até 10 % do fim, e o pé tocava andando */
        const k2 = Math.min(1, k / 0.85), m = suave(k2), sobe = LEVANTA * perna * Math.sin(Math.PI * k2);
        P.pe[j] = P.ini[j] + (tx - P.ini[j]) * m; P.pe[j + 1] = P.ini[j + 1] + (ty - P.ini[j + 1]) * m; P.pe[j + 2] = P.ini[j + 2] + (tz - P.ini[j + 2]) * m;
        pernaAte(l, perna, P.pe[j], P.pe[j + 1] + sobe, P.pe[j + 2]);
        continue;
      }
    } else { P.plantado[i] = 0; P.temIni[i] = 0; }
    /* a passada pura: de prumo, encolhida no balanço, esticada até o chão no apoio */
    l.rotation.set(-px, 0, ang);
    let esc = 1 - LEVANTA * P.lev[i];
    if (P.noChao[i]) {
      _f.set(Math.sin(ang), -Math.cos(ang) * Math.cos(px), Math.cos(ang) * Math.sin(px)).applyQuaternion(_q);
      const pe = chao(_h.x + _f.x * perna, _h.z + _f.z * perna, _h.y);
      if (_f.y < -0.3) esc = Math.max(ENCOLHE, Math.min(ESTICA, (_h.y - pe) / (-_f.y * perna)));
    }
    l.scale.set(1, esc, 1);
  }
}

/* ================= OS BICHOS DE PERTO DE GENTE =================
   Vira-lata e galinha moram no morro e nas paradas: vários juntos num lugar só.
   Cada LUGAR é UMA malha (fuseBody com todos os ossos de todos os bichos dele): um
   comando de cor e um de sombra para o bando inteiro, e só quando o lugar está à
   vista. Cada bicho é um osso-raiz com a cabeça e as pernas como ossos filhos.
   Tudo aqui roda dentro do `noSeed` de quem chama (fuseBody já é). */
const COR_CAO = [0xb07a3c, 0x2e2925, 0xd9cfbd, 0x6b4a2e, 0x8c6a48];
const COR_GALINHA = [0xece6da, 0x9a4a22, 0x6e6258, 0x2c2826, 0xc79a5a];
const mats = new Map();
const mat = (cor, rug = 0.85) => { const k = cor + '|' + rug; if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: cor, roughness: rug })); return mats.get(k); };
const peca = (pai, geo, m, x, y, z, rz = 0, rx = 0, sombra = false) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = sombra; pai.add(o); return o; };

/* vira-lata: o lobo, menor, de orelha caída e rabo para cima. Cabeça com pivô no
   ombro (`COLO`), como o do cervo e do lobo */
export const COLO_CAO = [0.3, 0.64];
export function formaDoCachorro(size, ci) {
  const s = size, raiz = new THREE.Bone(), cor = mat(COR_CAO[ci % COR_CAO.length]), escuro = mat(0x3a2f27);
  const mancha = mat(COR_CAO[(ci + 2) % COR_CAO.length]);
  peca(raiz, new THREE.CapsuleGeometry(0.21 * s, 0.5 * s, 4, 9), cor, 0, 0.6 * s, 0, Math.PI / 2, 0, true);
  peca(raiz, new THREE.SphereGeometry(0.12 * s, 8, 6), mancha, -0.12 * s, 0.72 * s, 0.1 * s);
  const cabeca = new THREE.Bone(); cabeca.position.set(COLO_CAO[0] * s, COLO_CAO[1] * s, 0); raiz.add(cabeca);
  peca(cabeca, new THREE.SphereGeometry(0.15 * s, 9, 7), cor, 0.16 * s, 0.18 * s, 0);
  peca(cabeca, new THREE.CapsuleGeometry(0.065 * s, 0.13 * s, 3, 7), cor, 0.31 * s, 0.13 * s, 0, Math.PI / 2);
  peca(cabeca, new THREE.SphereGeometry(0.035 * s, 6, 4), escuro, 0.41 * s, 0.14 * s, 0);
  for (const l of [-1, 1]) peca(cabeca, new THREE.BoxGeometry(0.05 * s, 0.15 * s, 0.09 * s), escuro, 0.12 * s, 0.25 * s, l * 0.12 * s, 0.25, l * 0.6);
  peca(raiz, new THREE.CylinderGeometry(0.025 * s, 0.04 * s, 0.34 * s, 5), cor, -0.5 * s, 0.82 * s, 0, 0.75);
  const pernas = [];
  for (const [lx, lz] of [[0.28, 0.12], [0.28, -0.12], [-0.28, 0.12], [-0.28, -0.12]]) {
    const o = new THREE.Bone(); o.position.set(lx * s, 0.46 * s, lz * s); raiz.add(o);
    peca(o, new THREE.CylinderGeometry(0.042 * s, 0.035 * s, 0.46 * s, 6), cor, 0, -0.23 * s, 0);
    pernas.push(o);
  }
  return { raiz, cabeca, pernas, size: s, perna: 0.46 * s, quadris: [[0.28, 0.12], [0.28, -0.12], [-0.28, 0.12], [-0.28, -0.12]], ossos: [raiz, cabeca, ...pernas] };
}
export const COLO_GALINHA = [0.08, 0.3];
export function formaDaGalinha(ci) {
  const raiz = new THREE.Bone(), cor = mat(COR_GALINHA[ci % COR_GALINHA.length]), bico = mat(0xd9a032, 0.6), crista = mat(0xc0281e, 0.7);
  const corpo = peca(raiz, new THREE.SphereGeometry(0.15, 9, 7), cor, -0.01, 0.27, 0, 0, 0, true); corpo.scale.set(1.25, 0.95, 0.9);
  peca(raiz, new THREE.ConeGeometry(0.08, 0.17, 6), cor, -0.18, 0.36, 0, 0.9);       // o rabo
  for (const l of [-1, 1]) { const asa = peca(raiz, new THREE.SphereGeometry(0.09, 7, 5), cor, 0.0, 0.28, l * 0.12); asa.scale.set(1.3, 0.75, 0.35); }
  const cabeca = new THREE.Bone(); cabeca.position.set(COLO_GALINHA[0], COLO_GALINHA[1], 0); raiz.add(cabeca);
  peca(cabeca, new THREE.SphereGeometry(0.06, 8, 6), cor, 0.06, 0.12, 0);
  peca(cabeca, new THREE.ConeGeometry(0.022, 0.06, 5), bico, 0.13, 0.11, 0, -Math.PI / 2);
  peca(cabeca, new THREE.BoxGeometry(0.06, 0.05, 0.015), crista, 0.06, 0.19, 0);
  peca(cabeca, new THREE.SphereGeometry(0.016, 5, 3), crista, 0.1, 0.07, 0);
  const pernas = [];
  for (const lz of [0.05, -0.05]) {
    const o = new THREE.Bone(); o.position.set(0.0, 0.16, lz); raiz.add(o);
    peca(o, new THREE.CylinderGeometry(0.011, 0.011, 0.16, 4), bico, 0, -0.08, 0);
    peca(o, new THREE.BoxGeometry(0.07, 0.012, 0.04), bico, 0.02, -0.155, 0);
    pernas.push(o);
  }
  return { raiz, cabeca, pernas, perna: 0.16, quadris: [[0.08, 0.05], [-0.08, -0.05]], ossos: [raiz, cabeca, ...pernas] };
}

/* UM BANDO, UMA MALHA. `corpos`: as formas acima já postas em casa. A esfera de corte
   é a do lugar (`centro`, `raio`): o bando anda dentro dela, e o three não a refaz */
export function fundirBando(corpos, csmMat, centro, raio) {
  const raizes = new THREE.Group();
  for (const c of corpos) raizes.add(c.raiz);
  const ossos = corpos.flatMap(c => c.ossos);
  const { meshes, skeleton } = fuseBody(raizes, { bones: ossos, boundsFactor: 1, unir: corpoComSombra(csmMat) });
  /* sem sombra: a esfera de corte é a do LUGAR inteiro, então cada cascata do CSM desenhava o
     bando de novo (+4 comandos no PC, +2 no celular, parado no morro). A sombra de uma galinha
     de 30 cm ao sol do meio-dia some na foto (fotos-pc vs fotos-pc-semsombra, 03-morro-galinhas) */
  for (const m of meshes) { m.boundingSphere.center.set(centro.x, centro.y, centro.z); m.boundingSphere.radius = raio; m.castShadow = false; }
  return { grupo: raizes, meshes, skeleton };
}
