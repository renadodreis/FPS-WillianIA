//# allFunctionsCalledOnLoad
/* ================================================================
   O ALTO DO CORPO EM PRIMEIRA PESSOA: gola e ombros baixados, tronco FECHADO.

   O modelo é estilizado: do topo do crânio ao ombro há 0,22 m, e gente tem 0,36.
   A gola ficava a 0,11 m da câmera, e o critério I3 proíbe malha a menos de
   0,15 m do olho. A saída era APAGAR o que caía nessa bolha, e o que sobrava era
   um tronco sem tampa: olhando para baixo em VR via-se o avesso do peito, oco, com
   as pernas lá dentro.

   Aqui o mesmo trecho DESCE na vertical até a parte de baixo da bolha, em vez de
   sair. A superfície continua inteira, então não há buraco; e o pescoço, que era a
   única abertura, ganha uma tampa feita com os vértices dele.

   Não cria geometria, material nem objeto: mexe nos atributos que existem. Nada
   aqui consome `Math.random` (o sorteio do mundo é contrato).
   ================================================================ */
import * as THREE from 'three';

/* Camadas: o que veste por fora fica por cima. Sem a folga, colete e corpo caem na
   mesma superfície e piscam um através do outro. */
const FOLGA_CORPO = 0.03;
/* ...e dentro da mesma peça quem era mais alto continua por cima */
const FOLGA_ALTURA = 0.012;

/** @param {{model:THREE.Object3D, raiz:THREE.Object3D, cabeca:THREE.Bone, peito:THREE.Bone,
 *   olho:THREE.Vector3, raio:number, mudou?:(antes:THREE.Vector3, depois:THREE.Vector3, pescoco:boolean)=>void}} o
 *  `olho` e `raio` no espaço da raiz. Devolve quantos vértices desceram. */
export function fecharGola({ model, raiz, cabeca, peito, olho, raio, mudou = null }) {
  const p = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3();
  const m = new THREE.Matrix4(), inv = new THREE.Matrix4();
  let desceram = 0;
  model.traverse(o => {
    if (!o.isSkinnedMesh || !o.geometry.index) return;
    const g = o.geometry, { position: pos, normal: nor, skinIndex: si, skinWeight: sw } = g.attributes;
    const iCab = o.skeleton.bones.indexOf(cabeca), iPeito = o.skeleton.bones.indexOf(peito);
    /* Na pose de descanso o skinning é a identidade: o vértice cru já é a posição
       no espaço da malha, e dali à raiz vão só matrizes LOCAIS (as de mundo ainda
       não estão prontas quando o GLB chega). */
    m.identity();
    for (let k = o; k && k !== raiz; k = k.parent) { k.updateMatrix(); m.premultiply(k.matrix); }
    inv.copy(m).invert();
    /* só o que é MAIS da cabeça que do resto: a gola do colete tem um pouco do peso
       dela, e tampada como pescoço virava um retalho colorido no meio do peito */
    const doPescoco = v => {
      for (let c = 0; c < 4; c++) if (si.getComponent(v, c) === iCab && sw.getComponent(v, c) > 0.5) return true;
      return false;
    };
    const pescoco = new Uint8Array(pos.count);
    let temPescoco = false;
    for (let v = 0; v < pos.count; v++) if (iCab >= 0 && doPescoco(v)) { pescoco[v] = 1; temPescoco = true; }
    if (temPescoco) { tampar(g, pescoco); vestirPescoco(g, pescoco, si, iPeito); }
    const R = raio + (temPescoco ? FOLGA_CORPO : 0);
    for (let v = 0; v < pos.count; v++) {
      p.fromBufferAttribute(pos, v).applyMatrix4(m);
      if (p.distanceTo(olho) >= R) continue;
      const rho2 = (p.x - olho.x) ** 2 + (p.z - olho.z) ** 2;
      const alto = Math.min(1, Math.max(0, (p.y - olho.y + R) / R));       // 1 = na altura do olho
      const r = R + FOLGA_ALTURA * (1 - alto);
      q.set(p.x, olho.y - Math.sqrt(Math.max(0, r * r - rho2)), p.z);
      if (mudou) mudou(p, q, !!pescoco[v]);
      n.copy(olho).sub(q).applyMatrix4(m2dir(inv)).normalize();
      nor.setXYZ(v, n.x, n.y, n.z);
      q.applyMatrix4(inv);
      pos.setXYZ(v, q.x, q.y, q.z);
      /* só o peito manda: preso à clavícula, o ombro que avança levaria a malha de
         volta para a bolha; preso à cabeça (que é encolhida), sumiria */
      si.setXYZW(v, iPeito, 0, 0, 0);
      sw.setXYZW(v, 1, 0, 0, 0);
      desceram++;
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
    o.boundingBox = null;
    o.boundingSphere = null;
  });
  return desceram;
}

/* a parte que gira uma direção: a matriz sem a translação */
const _dir = new THREE.Matrix4();
function m2dir(inv) { return _dir.copy(inv).setPosition(0, 0, 0); }

/* A boca do pescoço: as arestas de um triângulo só entre vértices do pescoço, em
   leque a partir de um deles. A malha é de faces soltas (vértice repetido por
   face), então a aresta se reconhece pela POSIÇÃO. */
function tampar(g, pescoco) {
  const pos = g.attributes.position, idx = g.index.array, soltas = new Map();
  const chave = v => `${pos.getX(v).toFixed(4)},${pos.getY(v).toFixed(4)},${pos.getZ(v).toFixed(4)}`;
  for (let t = 0; t < idx.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = idx[t + k], b = idx[t + (k + 1) % 3];
      if (!pescoco[a] || !pescoco[b]) continue;
      const ka = chave(a), kb = chave(b), volta = `${kb}|${ka}`;
      if (soltas.has(volta)) soltas.delete(volta); else soltas.set(`${ka}|${kb}`, [a, b, ka, kb]);
    }
  }
  const boca = [...soltas.values()];
  if (boca.length < 3) return;
  const [eixo, , kEixo] = boca[0], novos = [];
  for (const [a, b, ka, kb] of boca) if (ka !== kEixo && kb !== kEixo) novos.push(b, a, eixo);
  const todos = new idx.constructor(idx.length + novos.length);
  todos.set(idx); todos.set(novos, idx.length);
  g.setIndex(new THREE.BufferAttribute(todos, 1));
}

/* O pescoço é pintado com as marcas do capacete, que esticadas no peito viram faixa
   branca. Fica com a cor do ombro do mesmo tecido. */
function vestirPescoco(g, pescoco, si, iPeito) {
  const uv = g.attributes.uv;
  if (!uv) return;
  let de = -1;
  for (let v = 0; v < pescoco.length && de < 0; v++) if (!pescoco[v] && si.getX(v) === iPeito) de = v;
  if (de < 0) return;
  for (let v = 0; v < pescoco.length; v++) if (pescoco[v]) uv.setXY(v, uv.getX(de), uv.getY(de));
}
