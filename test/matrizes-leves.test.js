/* A varredura leve (js/matrizes.js) tem de deixar em cada nó a MESMA matriz que
   o three deixaria recalculando tudo. A âncora é a conta do three refeita aqui,
   do zero, da raiz para baixo, a partir de posição, giro e escala. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

/* roda NA PÁGINA: quantos nós têm matriz diferente da conta de fábrica */
function conferir(T, cena) {
  const M = T.Matrix4, L = new M(), fora = [];
  let nos = 0;
  const desce = (o, pai) => {
    if (o.dorme === true || (o._pulaEscondido && !o.visible)) return;
    nos++;
    const w = new M();
    const l = o.matrixAutoUpdate ? L.compose(o.position, o.quaternion, o.scale) : o.matrix;
    if (pai) w.multiplyMatrices(pai, l); else w.copy(l);
    for (let i = 0; i < 16; i++) if (!(Math.abs(w.elements[i] - o.matrixWorld.elements[i]) < 1e-9)) {
      fora.push([o.name || o.type, o.parent && (o.parent.name || o.parent.type), i, w.elements[i], o.matrixWorld.elements[i]]); break;
    }
    if (o.isSkinnedMesh && o.bindMode === 'attached') {
      const inv = new M().copy(o.matrixWorld).invert();
      for (let i = 0; i < 16; i++) if (!(Math.abs(inv.elements[i] - o.bindMatrixInverse.elements[i]) < 1e-6 * (1 + Math.abs(inv.elements[i])))) { fora.push([o.name, 'inversa', i]); break; }
    }
    for (const c of o.children) desce(c, w);
  };
  desce(cena, null);
  return { nos, erros: fora.length, fora: fora.slice(0, 5) };
}

describe('Matrizes leves — unidade', () => {
  let T, L;
  before(async () => { T = await import('three'); L = await import('../js/matrizes.js'); });
  const montar = () => {
    const cena = new T.Scene(); L.matrizesLeves(cena);
    const a = new T.Group(), b = new T.Group(), c = new T.Mesh(), d = new T.Mesh();
    a.position.set(3, 1, 2); b.rotation.y = 0.4; c.position.x = 2; d.position.y = 5;
    cena.add(a); a.add(b); b.add(c); b.add(d);
    cena.updateMatrixWorld();
    return { cena, a, b, c, d };
  };
  const certo = (cena, o) => { const r = conferir(T, cena); assert.equal(r.erros, 0, o + ' ' + JSON.stringify(r.fora)); };

  it('parado não recalcula; quem anda leva os filhos', () => {
    const { cena, a, c } = montar();
    const orig = T.Matrix4.prototype.multiplyMatrices; let n = 0;
    T.Matrix4.prototype.multiplyMatrices = function (...x) { n++; return orig.apply(this, x); };
    try {
      cena.updateMatrixWorld(); assert.equal(n, 0, 'ninguém andou');
      c.getWorldPosition(new T.Vector3()); n = 0;
      cena.updateMatrixWorld(); assert.equal(n, 3, 'consulta em c refaz só a cadeia dele (a, b, c), não o irmão');
      a.position.x += 1; n = 0; cena.updateMatrixWorld(); assert.equal(n, 4);
    } finally { T.Matrix4.prototype.multiplyMatrices = orig; }
    certo(cena, 'depois de andar');
  });
  it('pose temporária devolvida não deixa matriz velha', () => {
    const { cena, a, b } = montar();
    a.position.x = 90; a.updateMatrixWorld(true); a.position.x = 3;
    cena.updateMatrixWorld(); certo(cena, 'pai');
    b.rotation.y = 2; b.updateWorldMatrix(true, true); b.rotation.y = 0.4;
    cena.updateMatrixWorld(); certo(cena, 'filho');
  });
  it('troca de pai, matriz escrita à mão, escondido e adormecido', () => {
    const { cena, a, b, c, d } = montar();
    a.add(c); cena.updateMatrixWorld(); certo(cena, 'troca de pai');
    d.matrixAutoUpdate = false; d.matrix.makeTranslation(7, 8, 9); cena.updateMatrixWorld(); certo(cena, 'à mão');
    L.pularEscondido(b); b.visible = false; a.position.z = 40; cena.updateMatrixWorld();
    b.visible = true; cena.updateMatrixWorld(); certo(cena, 'voltou a aparecer');
    // descida forçada a partir do pai (é o que o updateCamera do XR faz)
    b.visible = false; a.position.z = 50; const velho = c.matrixWorld.clone(), z = d.matrixWorld.elements[14];
    a.updateMatrixWorld(true); assert.equal(d.matrixWorld.elements[14], z, 'desceu no escondido');
    assert.ok(velho.equals(c.matrixWorld) === false, 'o vizinho visível tinha de andar');
    b.visible = true; a.updateMatrixWorld(true); certo(cena, 'voltou numa descida forçada');
    b.dorme = true; a.position.z = 60; cena.updateMatrixWorld(); b.dorme = false; cena.updateMatrixWorld(); certo(cena, 'acordou');
  });
});

describe('Matrizes leves — o jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 27760 }); });
  after(async () => { if (h) await h.close(); });

  it('andando, dirigindo, cada peça mexida, trocando de arma e com a cidade no chão: zero nó fora do lugar', async () => {
    const r = await h.play(async src => {
      const conferir = (0, eval)('(' + src + ')');
      const Q = window.QA, G = Q.G, MP = Q.MP, T = MP.THREE, cena = MP.scene, out = {};
      let andou;
      const passo = (nome, n, fn) => {
        const v = { nos: 0, erros: 0, fora: [] };
        for (let i = 0; i < n; i++) {
          if (fn) fn(i);
          Q.tick(1);
          cena.updateMatrixWorld();
          const c = conferir(T, cena);
          v.nos = c.nos; v.erros += c.erros; if (c.erros && v.fora.length < 6) v.fora.push([i, ...c.fora]);
        }
        out[nome] = v;
      };
      for (let i = 0; i < 40 && !G.Skeletons.modelReady; i++) await new Promise(r => setTimeout(r, 250));
      passo('andando', 20, () => { G.keys.KeyW = true; });
      G.keys.KeyW = false;
      for (let k = 0; k < G.arsenal.length; k++) { G.arsenal[k].locked = false; if (G.switchWeapon) G.switchWeapon(k); passo('arma' + k, 4); }
      const car = G.Car.group, x0 = car.position.x, z0 = car.position.z;
      G.state.driving = true;
      passo('dirigindo', 60, () => { G.keys.KeyW = true; });
      andou = Math.hypot(car.position.x - x0, car.position.z - z0);
      G.keys.KeyW = false; G.state.driving = false;
      // tudo o que se mexe às vezes: portas, tampas, canhão, alvos. Gira cada nó do mundo uma vez.
      const nos = []; cena.traverse(o => { if (o !== cena && !o.isCamera && !o.isLight) nos.push(o); });
      passo('cada nó mexido', 12, i => { for (let k = i; k < nos.length; k += 12) nos[k].rotation.y += 0.3; });
      passo('e devolvido', 12, i => { for (let k = i; k < nos.length; k += 12) nos[k].rotation.y -= 0.3; });
      G.Structures.city.destroy(); passo('cidade destruída', 3);
      return { out, andou };
    }, conferir.toString());
    for (const [k, v] of Object.entries(r.out)) {
      assert.ok(v.nos > 1000, `${k}: só ${v.nos} nós conferidos`);
      assert.equal(v.erros, 0, `${k}: ${JSON.stringify(v.fora)}`);
    }
    assert.ok(r.andou > 1, `o carro precisava andar (${r.andou})`);
  });

  it('osso de guardião e de esqueleto só anda para quem é desenhado, e entra na tela na pose certa', async () => {
    const r = await h.play(async () => {
      const Q = window.QA, G = Q.G, MP = Q.MP, T = MP.THREE, R = MP.renderer, cena = MP.scene, cam = MP.camera;
      const espera = f => new Promise(ok => { let n = 0; const t = setInterval(() => { if (f() || ++n > 60) { clearInterval(t); ok(); } }, 250); });
      await espera(() => G.Enemies.list.some(e => e.animLeve) && G.Skeletons.modelReady);
      const e = G.Enemies.list.find(x => x.animLeve); if (!e) return { semGlb: true };
      let pele = null; e.group.traverse(o => { if (o.isSkinnedMesh && o.visible) pele = o; });
      const olhar = longe => {
        const p = e.group.position;
        cam.position.set(p.x, p.y + 1.2, p.z + 4); cam.lookAt(p.x, p.y + 1.2, p.z + (longe ? 40 : 0));
        cam.updateMatrixWorld(true); R.setRenderTarget(null); R.render(cena, cam);
      };
      // quanto a matriz de osso enviada à placa erra da conta refeita do zero
      const erro = () => {
        const s = pele.skeleton, m = new T.Matrix4(); let pior = 0;
        const mundo = o => { const w = new T.Matrix4().compose(o.position, o.quaternion, o.scale); return o.parent ? w.premultiply(mundo(o.parent)) : w; };
        s.bones.forEach((b, i) => { m.multiplyMatrices(mundo(b), s.boneInverses[i]); for (let k = 0; k < 16; k++) pior = Math.max(pior, Math.abs(m.elements[k] - s.boneMatrices[i * 16 + k])); });
        return pior;
      };
      const tempo = () => e.mixer.time;
      e.alive = true; e.group.visible = true; e.group.scale.setScalar(1);
      cena.traverse(o => { if (o.isLight && o.castShadow) o.castShadow = false; });
      olhar(false);
      const t0 = tempo(); let chamadas = 0; const u = pele.skeleton.update; pele.skeleton.update = function () { chamadas++; return u.call(this); };
      let pedido = 0;
      for (let i = 0; i < 30; i++) { const a = e.animT; G.Enemies.update(1 / 60, i / 60); pedido += e.animT - a; e.group.position.x += 0.05; olhar(true); }
      const escondido = { chamadas, andou: tempo() - t0 };
      olhar(false);
      const visto = { chamadas, andou: tempo() - t0, pedido, erro: erro() };
      G.Enemies.update(1 / 60, 1); e.group.position.x += 0.2; olhar(false);
      return { escondido, visto, seguinte: erro() };
    });
    assert.ok(!r.semGlb, 'o guardião não carregou: nada foi medido');
    assert.deepEqual(r.escondido, { chamadas: 0, andou: 0 }, 'fora da tela não pode andar osso nem animação');
    assert.equal(r.visto.chamadas, 1);
    assert.ok(r.visto.pedido > 0.1, `a animação precisava ter tempo a cobrar (${r.visto.pedido})`);
    assert.ok(Math.abs(r.visto.andou - r.visto.pedido) < 1e-6, `voltou com ${r.visto.andou} s de animação e deviam ser ${r.visto.pedido}`);
    assert.ok(r.visto.erro < 1e-3, `pose errada ao entrar na tela: ${r.visto.erro} m`);
    assert.ok(r.seguinte < 1e-3, `pose errada no quadro seguinte: ${r.seguinte} m`);
  });
});
