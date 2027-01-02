//# allFunctionsCalledOnLoad
/* ================================================================
   O COLETE NO CORPO DE QUEM JOGA: 50, 100 e 150 de proteção.

   Era só uma barra. Aqui ele é peça sobre o tronco, visto de cima no headset, e
   uma fita por nível no antebraço, que é o que o monitor mostra do corpo.

     leve    alças e placa
     tático  + peitoral e dois bolsos na placa
     pesado  + ombreiras e a borda grossa

   O tecido queima conforme a proteção cai, e bolso e ombreira caem no caminho.
   Zerou, não sobra nada.

   Tudo entra na MESMA malha do corpo: nenhum objeto, material ou comando de
   desenho a mais. Quem mostra e esconde é o shader do pano (js/acabamento.js),
   por dois uniformes; trocar de colete não recompila nada. Não sorteia: atributo
   não tem UUID, então o `Math.random` semeado não anda.
   ================================================================ */
import * as THREE from 'three';
import { NO_CORPO } from './acabamento.js';
import { COLETES } from './recompensa.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const X = v3(1, 0, 0), Y = v3(0, 1, 0), Z = v3(0, 0, 1);
/* A pintura de cada face: malha escura, lona e peça no pano sóbrio do nível, e o friso
   na cor viva da barra — que é onde se lê o nível, com a fita da manga. */
const TECIDO = 0.12, LONA = 0.75, PECA = 1, FRISO = 2;
/* Oliva, azul-marinho e areia. A CLARIDADE separa os três (L* 40, 22 e 60): quem não
   distingue verde de amarelo, e quem olha de noite, lê claro, médio e escuro. */
const PANO = [0, 0x5a6140, 0x27364b, 0xa68d62];

/* arco horizontal em volta do tronco: azimute 0 é a frente (−Z) */
const arco = (y, a0, a1, n, raio) => Array.from({ length: n + 1 }, (_, i) => {
  const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180, r = raio(Math.abs(a) * 180 / Math.PI);
  return v3(Math.sin(a) * r, y, 0.02 - Math.cos(a) * r);
});

/* As peças, em espaço da raiz na pose de descanso (a frente é −Z, o olho está na
   origem). Medidas sobre a malha do tronco: ver `test/fp-colete.test.js`.
     p    caminho pelo meio da peça     lado  para onde vai a largura
     de   um ponto por dentro do corpo: a peça sai para longe dele
     w    meia largura                  e / d quanto sai e quanto entra na roupa
     cai  resto de proteção abaixo do qual a peça já caiu */
function pecas() {
  const l = [];
  const frente = a => 0.195 + 0.03 * Math.min(1, a / 52);
  for (const s of [1, -1]) {
    const alca = [[-0.142, -0.345], [-0.128, -0.296], [-0.06, -0.276], [0.0, -0.245], [0.06, -0.208], [0.1, -0.18], [0.145, -0.183], [0.185, -0.23], [0.2, -0.36]];
    l.push({ nivel: 1, p: alca.map(([z, y]) => v3(s * 0.1, y, z)), de: v3(s * 0.1, -0.42, 0.02), lado: X, w: 0.036, e: 0.014, d: 0.03, meio: LONA, borda: FRISO });
    l.push({ nivel: 3, cai: s > 0 ? 0.5 : 0.25, p: [[0.13, -0.2], [0.17, -0.17], [0.225, -0.172], [0.272, -0.215], [0.297, -0.285]].map(([x, y]) => v3(s * x, y, 0.07)),
      de: v3(s * 0.18, -0.4, 0.07), lado: Z, w: 0.085, e: 0.026, d: 0.03, meio: PECA, borda: TECIDO });
  }
  /* À direita a placa acaba antes e não há bolso: é onde a coronha encosta com a arma
     no quadril, e o colete a tapava. */
  l.push({ nivel: 1, p: arco(-0.42, -52, 30, 5, frente), de: v3(0, -0.42, 0.02), lado: Y, w: 0.1, e: 0.02, d: 0.05, meio: LONA, borda: FRISO });
  l.push({ nivel: 2, p: [-0.062, 0, 0.062].map(x => v3(x, -0.31, -0.09)), de: v3(0, -0.6, -0.1), lado: Z, w: 0.055, e: 0.022, d: 0.03, meio: PECA, borda: TECIDO });
  for (const [az, cai] of [[-40, 0.6], [-10, 0.3]])
    l.push({ nivel: 2, cai, p: arco(-0.405, az - 12, az + 12, 1, a => frente(a) + 0.018), de: v3(0, -0.405, 0.02), lado: Y, w: 0.055, e: 0.05, d: 0.03, meio: PECA, borda: TECIDO });
  l.push({ nivel: 3, p: arco(-0.335, -54, 6, 4, a => frente(a) + 0.006), de: v3(0, -0.335, 0.02), lado: Y, w: 0.024, e: 0.018, d: 0.04, meio: PECA, borda: FRISO });
  return l;
}

/* A fita: cada trecho do caminho é um lombo com chanfro, em faces planas como o
   resto do boneco. Chama `quad(a, b, c, d, pintura)` com a face para fora. */
function fita({ p, de, lado, w, e, d, meio, borda }, quad) {
  const t = new THREE.Vector3(), n = new THREE.Vector3(), f = new THREE.Vector3(), g = new THREE.Vector3();
  const secoes = p.map((c, i) => {
    t.copy(p[Math.min(i + 1, p.length - 1)]).sub(p[Math.max(i - 1, 0)]);
    n.crossVectors(lado, t).normalize();
    if (n.dot(f.copy(c).sub(de)) < 0) n.negate();
    const em = (l, h) => c.clone().addScaledVector(lado, l * w).addScaledVector(n, h);
    return [em(-1, -d), em(-1, e * 0.45), em(-0.72, e), em(0.72, e), em(1, e * 0.45), em(1, -d)];
  });
  const meioDe = l => l.reduce((x, y) => x.add(y), new THREE.Vector3()).divideScalar(l.length);
  /* a seção é convexa: a face olha para longe do miolo do trecho */
  const face = (miolo, a, b, c, dd, cor) => {
    f.crossVectors(b.clone().sub(a), dd.clone().sub(a));
    if (f.dot(g.copy(a).add(b).add(c).add(dd).multiplyScalar(0.25).sub(miolo)) > 0) quad(a, b, c, dd, cor); else quad(dd, c, b, a, cor);
  };
  for (let i = 0; i + 1 < secoes.length; i++) {
    const a = secoes[i], b = secoes[i + 1], miolo = meioDe([...a, ...b]);
    for (let k = 0; k < 5; k++) face(miolo, a[k], b[k], b[k + 1], a[k + 1], k === 2 ? meio : k === 0 || k === 4 ? TECIDO : borda);
    for (const s of [i === 0 && a, i + 2 === secoes.length && b]) if (s) { face(miolo, s[0], s[1], s[4], s[5], borda); face(miolo, s[1], s[2], s[3], s[4], borda); }
  }
}

/** Costura o colete na malha do corpo. Chamar antes de `acabarPano`. */
export function costurarColete({ model, raiz, peito, bracos = [] }) {
  const malhas = [];
  model.traverse(o => { if (o.isSkinnedMesh && o.geometry.index) malhas.push(o); });
  const corpo = malhas.reduce((a, b) => (b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a));
  /* em TODAS: atributo que falta numa malha herda o último valor solto da placa */
  for (const o of malhas) o.geometry.setAttribute('aColete', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 3), 3));

  const m = new THREE.Matrix4(), inv = new THREE.Matrix4();
  for (let k = corpo; k && k !== raiz; k = k.parent) { k.updateMatrix(); m.premultiply(k.matrix); }
  inv.copy(m).invert();
  const pos = [], nor = [], osso = [], col = [], idx = [];
  const base = corpo.geometry.attributes.position.count, n = new THREE.Vector3(), e1 = new THREE.Vector3();
  const vestir = (peca, b) => {
    const iOsso = corpo.skeleton.bones.indexOf(b);
    fita(peca, (a, b2, c, d, cor) => {
      const i = base + pos.length / 3;
      n.crossVectors(e1.copy(b2).sub(a), d.clone().sub(a)).transformDirection(inv);
      for (const q of [a, b2, c, d]) {
        q.clone().applyMatrix4(inv).toArray(pos, pos.length); n.toArray(nor, nor.length);
        osso.push(iOsso, 0, 0, 0); col.push(peca.nivel, peca.cai || 0, cor);
      }
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    });
  };
  for (const p of pecas()) vestir(p, peito);
  for (const b of bracos) for (const p of fitasDoBraco(b)) vestir(p, b.osso);

  const g = corpo.geometry, novos = pos.length / 3;
  const junta = (nome, valores) => {
    const at = g.attributes[nome], it = at.itemSize, r = new at.array.constructor((base + novos) * it);
    const s = new THREE.BufferAttribute(r, it, at.normalized);
    for (let v = 0; v < base; v++) for (let c = 0; c < it; c++) s.setComponent(v, c, at.getComponent(v, c));
    if (valores) for (let v = 0; v < novos; v++) for (let c = 0; c < it; c++) s.setComponent(base + v, c, valores[v * it + c]);
    g.setAttribute(nome, s);
  };
  const dados = { position: pos, normal: nor, skinIndex: osso, skinWeight: osso.map((_, i) => (i % 4 ? 0 : 1)), aColete: col };
  for (const nome of Object.keys(g.attributes)) junta(nome, dados[nome]);
  const velho = g.index.array, todos = new (base + novos > 65535 ? Uint32Array : Uint16Array)(velho.length + idx.length);
  todos.set(velho); todos.set(idx, velho.length);
  g.setIndex(new THREE.BufferAttribute(todos, 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  corpo.boundingBox = null; corpo.boundingSphere = null;
  return novos;
}

/* Uma fita por nível em volta do antebraço (a manga afina do cotovelo ao punho) */
function fitasDoBraco({ cotovelo, punho }) {
  const eixo = punho.clone().sub(cotovelo), comp = eixo.length();
  eixo.normalize();
  const cima = v3(0, 1, 0).addScaledVector(eixo, -eixo.y).normalize(), lado = new THREE.Vector3().crossVectors(eixo, cima);
  return [1, 2, 3].map(nivel => {
    const t = 0.29 + 0.14 * nivel, raio = 0.087 - 0.045 * t, de = cotovelo.clone().addScaledVector(eixo, comp * t);
    return { nivel, de, lado: eixo, w: 0.016, e: 0.008, d: 0.02, meio: FRISO, borda: FRISO,
      p: Array.from({ length: 9 }, (_, i) => de.clone().addScaledVector(cima, Math.cos(i * Math.PI / 4) * raio).addScaledVector(lado, Math.sin(i * Math.PI / 4) * raio)) };
  });
}

/** O que o corpo mostra agora. `armor` e `max` são os da barra. */
export function mostrarColete(armor, max) {
  const c = Object.values(COLETES).find(k => max <= k.max) || COLETES.colete3;
  const resto = Math.min(1, Math.max(0, armor / max || 0));
  NO_CORPO.uColete.value.set(armor > 0 ? c.nivel : 0, resto);
  NO_CORPO.uColeteCor.value.setHex(c.cor);
  NO_CORPO.uColetePano.value.setHex(PANO[c.nivel]);
}
