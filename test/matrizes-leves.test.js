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
      assert.ok(v.nos > 600, `${k}: só ${v.nos} nós conferidos`);      // eram 2 150 com a reserva escondida dentro
      assert.equal(v.erros, 0, `${k}: ${JSON.stringify(v.fora)}`);
    }
    assert.ok(r.andou > 1, `o carro precisava andar (${r.andou})`);
  });

  /* Cada item no chão leva as oito versões dele, a arma leva as peças de antes do modelo, o carro a cabine e
     o motorista: 1 130 nós escondidos eram conferidos a cada quadro, e 565 dos 2 150 se mexem. Reserva
     escondida se marca com `pularEscondido`; nó vazio de GLB (o barril tinha 25) se poda */
  it('o que está escondido, ou vazio, não entra na varredura', async () => {
    const r = await h.play(async () => {
      const G = window.QA.G, cena = window.QA.MP.scene; for (let i = 0; i < 100 && G.barrisQA.length < 3; i++) await new Promise(f => setTimeout(f, 100)); window.QA.tick(30);
      const pula = o => o.dorme === true || (o._pulaEscondido === true && !o.visible), out = { nos: 0, escondidos: 0, vazios: 0, quem: {} };
      const nome = o => { const l = []; for (let p = o; p && p !== cena; p = p.parent) l.unshift(p.name || p.type); return l.slice(0, 5).join('/'); };
      const temAlgo = o => !o.isGroup && o.type !== 'Object3D' || o.children.some(temAlgo);
      const desce = (o, visivel) => { out.nos++; const v = visivel && o.visible; if (!v) { out.escondidos++; const n = nome(o).replace(/\d+/g, '#'); out.quem[n] = (out.quem[n] || 0) + 1; } else if (o.parent && o.parent.parent && /Sketchfab|RootNode|fbx/i.test(o.parent.name) && !temAlgo(o)) out.vazios++; for (const c of o.children) if (!pula(c)) desce(c, v); };
      desce(cena, true); out.quem = Object.entries(out.quem).sort((a, b) => b[1] - a[1]).slice(0, 8); return out;
    });
    assert.ok(r.nos > 600, `só ${r.nos} nós varridos: não mediu o jogo`);
    assert.ok(r.escondidos <= 260, `${r.escondidos} nós escondidos conferidos por quadro: ${JSON.stringify(r.quem)}`);
    assert.equal(r.vazios, 0, 'nós vazios de modelo');
  });

  it('inimigo fora da tela não custa pose; o que entra na tela aparece onde está', async () => {
    const r = await h.play(() => {
      const G = window.QA.G, MP = window.QA.MP, cam = MP.camera, e = G.Enemies.list.find(x => x.alive), p = e.group.position, raiz = MP.scene.children.find(o => o.name === 'inimigos');
      const olhar = longe => { cam.position.set(p.x, p.y + 1.2, p.z + 4); cam.lookAt(p.x, p.y + 1.2, p.z + (longe ? 40 : 0)); cam.updateMatrixWorld(true); raiz.update(cam); };
      e.group.visible = true; e.corpo.quadro(1 / 60); const antes = e.corpo.posadoEm; olhar(true); const fora = e.corpo.posadoEm === antes && !e.corpo.visto;
      p.x += 0.4; olhar(false);
      return { fora, visto: e.corpo.visto, nos: e.group.children.length };
    });
    assert.deepEqual(r, { fora: true, visto: true, nos: 0 });
  });
});
