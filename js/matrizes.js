//# allFunctionsCalledOnLoad
/* ================================================================
   MATRIZ SÓ DE QUEM SE MEXEU.

   `renderer.render` percorre a cena inteira e, em cada nó, compõe a matriz
   local e multiplica pela do pai, tenha o nó andado ou não. Medido no Quest 3:
   2,5 ms de 29 por quadro em 3 917 nós, e quase todos são pedra, prédio, arma
   guardada e osso de personagem parado.

   Declarar "isto é estático" à mão é como se congela uma porta que abre. Aqui
   ninguém declara nada: o nó guarda a posição, o giro e a escala da última
   varredura, e só recalcula quando um deles muda, quando muda de pai ou quando
   alguém mexeu na matriz dele por fora.

   Vale SÓ na varredura do render (`scene.updateMatrixWorld()` sem força). Quem
   chama `updateMatrixWorld`/`updateWorldMatrix` à mão recebe a conta do three
   (menos dentro do que está escondido, abaixo), e o nó tocado é refeito na varredura seguinte: medir numa pose
   temporária e devolver não deixa matriz velha para trás.

   `pularEscondido(no)`: com `visible = false` a varredura não desce nele (arma
   guardada, personagem morto). `no.dorme = true`: idem, visível ou não. Os dois
   são refeitos por inteiro na volta. É escolha explícita porque a matriz de
   dentro fica velha enquanto isso, e quem a ler direto precisa saber.
   ================================================================ */
import * as THREE from 'three';

let varrendo = false, descendo = 0;
const O = THREE.Object3D.prototype, S = THREE.SkinnedMesh.prototype;

function mudou(o) {
  const p = o.position, q = o.quaternion, s = o.scale;
  let v = o._vista;
  if (v === undefined) v = o._vista = new Float64Array(10).fill(NaN);
  else if (o._tocada === false
    && v[0] === p.x && v[1] === p.y && v[2] === p.z
    && v[3] === q._x && v[4] === q._y && v[5] === q._z && v[6] === q._w
    && v[7] === s.x && v[8] === s.y && v[9] === s.z && o.pivot == null) return false;
  v[0] = p.x; v[1] = p.y; v[2] = p.z;
  v[3] = q._x; v[4] = q._y; v[5] = q._z; v[6] = q._w;
  v[7] = s.x; v[8] = s.y; v[9] = s.z;
  return true;
}

/* Um `getWorldPosition` em qualquer folha refaz a cadeia até a cena, com os
   mesmos números. Só desce refazendo os filhos se o resultado for OUTRO. */
function mundoMudou(o) {
  const e = o.matrixWorld.elements;
  let m = o._mundoVisto, igual = true;
  if (m === undefined) { m = o._mundoVisto = new Float64Array(16); igual = false; }
  for (let i = 0; i < 16; i++) if (m[i] !== e[i]) { igual = false; m[i] = e[i]; }
  return !igual;
}

function instalarNoThree() {
  if (O._matrizLeve) return;
  O._matrizLeve = true;
  const matriz = O.updateMatrix, mundo = O.updateMatrixWorld, mundoPele = S.updateMatrixWorld;

  O.updateMatrix = function updateMatrix() { matriz.call(this); this._tocada = true; };

  O.updateMatrixWorld = function updateMatrixWorld(force) {
    if (!varrendo) {
      /* a câmera leva o arsenal inteiro, e em XR o three desce nela com força a
         cada `updateCamera`, várias vezes por quadro: ~740 nós guardados. Quem
         chama direto no nó escondido está medindo, e recebe a conta. */
      if (descendo > 0 && this._pulaEscondido === true && this.visible === false) { this._pulada = true; return; }
      if (this._pulada === true) { this._pulada = false; force = true; }
      descendo++;
      try { mundo.call(this, force); } finally { descendo--; }
      return;
    }
    if (this._pulada === true) { this._pulada = false; force = true; }
    if (this.matrixAutoUpdate) {
      if (mudou(this)) { this.updateMatrix(); this._tocada = false; }
    } else this.matrixWorldNeedsUpdate = true;   // quem escreve a própria matriz não avisa
    if (this.parent !== this._paiVisto) { this._paiVisto = this.parent; force = true; }
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.matrixWorldAutoUpdate === true) {
        if (this.parent === null) this.matrixWorld.copy(this.matrix);
        else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      }
      this.matrixWorldNeedsUpdate = false;
      this._mundoNovo = true;
      if (this.children.length !== 0 && mundoMudou(this)) force = true;
    }
    const filhos = this.children;
    for (let i = 0, l = filhos.length; i < l; i++) {
      const c = filhos[i];
      if (c.dorme === true || (c._pulaEscondido === true && c.visible === false)) c._pulada = true;
      else c.updateMatrixWorld(force);
    }
  };

  // a inversa do SkinnedMesh é um 4×4 por malha por quadro: só com matriz nova
  S.updateMatrixWorld = function updateMatrixWorld(force) {
    if (!varrendo) return mundoPele.call(this, force);
    this._mundoNovo = false;
    O.updateMatrixWorld.call(this, force);
    if (this._mundoNovo === false && this._inversaFeita === true) return;
    if (this.bindMode === THREE.AttachedBindMode) this.bindMatrixInverse.copy(this.matrixWorld).invert();
    else this.bindMatrixInverse.copy(this.bindMatrix).invert();
    this._inversaFeita = true;
  };
}

export function matrizesLeves(cena) {
  instalarNoThree();
  cena.updateMatrixWorld = function updateMatrixWorld(force) {
    if (force === true || varrendo) return O.updateMatrixWorld.call(this, force);
    varrendo = true;
    try { O.updateMatrixWorld.call(this); } finally { varrendo = false; }
  };
}

export function pularEscondido(no) {
  no._pulaEscondido = true;
  /* descida que veio do pai (`false, true`) também não entra no escondido; quem
     chama nele, com `true`, está medindo e recebe tudo */
  no.updateWorldMatrix = function updateWorldMatrix(pais, filhos) {
    O.updateWorldMatrix.call(this, pais, filhos && (pais || this.visible));
  };
  return no;
}

/* ================================================================
   OSSO SÓ SE MEXE PARA QUEM VAI SER DESENHADO.

   Um guardião são 50 nós e a animação de cada um; são 20, quase sempre atrás
   do jogador ou de um morro. O three chama `skeleton.update()` exatamente uma
   vez por quadro e só para a malha que passou no corte de visão (câmera ou
   sombra). Então é ali, no mesmo quadro, que a pose é feita: `posar()` avança a
   animação que ficou esperando e os ossos ganham matriz. Quem ninguém vê custa
   zero, e quem entra na tela já entra na pose certa.

   A esfera de corte é da malha, que segue andando com o grupo: não depende dos
   ossos. Quem lê osso por fora usa `getWorldPosition`, que refaz a cadeia.
   Devolve `false` e não mexe em nada se houver malha solta pendurada nos ossos
   (ela ficaria para trás).
   ================================================================ */
export function ossosSoNoDesenho(modelo, posar = null) {
  const peles = new Set();
  modelo.traverse(o => { if (o.isSkinnedMesh) peles.add(o.skeleton); });
  const ossos = new Set();
  for (const s of peles) for (const b of s.bones) ossos.add(b);
  const raizes = [...ossos].filter(b => !ossos.has(b.parent));
  let solta = !raizes.length;
  for (const r of raizes) r.traverse(o => { if (o.isMesh || o.isLight) solta = true; });
  if (solta) return false;
  /* invisível de propósito: osso não se desenha, e assim o render e a sombra
     (uma vez por cascata) também não descem nos 50 nós de cada um */
  for (const r of raizes) { r.dorme = true; r.visible = false; }
  for (const s of peles) {
    const atualizar = s.update;
    s.update = function update() {
      if (posar) posar();
      for (const r of raizes) r.updateMatrixWorld(true);
      atualizar.call(this);
    };
  }
  return true;
}
