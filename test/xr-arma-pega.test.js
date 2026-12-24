/* ================================================================
   QA — SEGURAR A ARMA: a mão fecha no cabo DESENHADO.

   O dono, no Quest 3: "segurar a arma é ruim". Fotografado arma por arma no kit
   emulado, o que se via:
     · DMR, bazuca e plasma montadas DE TRÁS PARA A FRENTE: a coronha apontava
       para o alvo e a mão fechava no cano;
     · as âncoras das mãos calibradas para as armas de caixinhas de antes dos
       GLBs: a palma fechava no ar, ou no carregador;
     · os dedos dobravam DE LADO, no eixo errado do osso;
     · cada tiro girava a arma em torno da origem do modelo, a 21 cm do punho;
     · luneta maciça: olho na ocular, disco preto.

   A âncora de tudo aqui é a MALHA que vai para a tela (vértice e raio contra os
   triângulos), nunca o perfil comparado consigo mesmo. A suíte que existia lia o
   perfil dos dois lados e ficou verde com a arma ao contrário.

   PORTA 27250.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const ARMAS = [0, 1, 2, 3, 4, 6, 7];

function instalar() {
  const G = window.__game, MP = window.__MP, T = MP.THREE;
  const V = (...a) => new T.Vector3(...a);
  const espera = ms => new Promise(r => setTimeout(r, ms));
  /* malhas do MODELO, no espaço da arma; fora dali (retículo, clarão, nó de
     mão com malha encolhida a um ponto) não é cabo */
  const doModelo = () => {
    const g = G.gun.group, { handR, handL } = G.gun.parts, inv = g.matrixWorld.clone().invert(), l = [];
    g.updateWorldMatrix(true, true);
    g.traverse(o => {
      if (!o.isMesh || !o.geometry.attributes.position || (o.material && o.material.transparent)) return;
      for (let p = o; p && p !== g; p = p.parent) if (!p.visible || p === handR || p === handL) return;
      l.push([o, inv.clone().multiply(o.matrixWorld)]);
    });
    return l;
  };
  window.__Q = {
    G, T, V, espera, doModelo,
    async trocar(i) {
      const a = G.arsenal[i];
      a.locked = false; a.mag = a.magSize;
      (G.switchWeapon || MP.switchWeapon)(i);
      for (let k = 0; k < 80 && !(G.gun === a && a.modelStatus !== 'loading'); k++) await espera(50);
      await espera(500);
      return `${a.name} (${a.modelStatus})`;
    },
    ancora(n) { return V().fromArray(G.WeaponRig.inspect(G.gunIndex).anchors[n]); },
    aoRender(fn) {
      return new Promise(res => {
        const R = MP.renderer, o = R.render;
        R.render = function (...a) {
          const x = o.apply(this, a);
          if (a[0] === MP.scene) { R.render = o; res(fn()); }
          return x;
        };
      });
    },
  };
}

describe('segurar a arma: a mão fecha no cabo desenhado', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 27250 });
    await h.play(async () => {
      for (let i = 0; i < 300 && !window.__game.FpBody.ready; i++) await new Promise(r => setTimeout(r, 100));
    });
    await h.play(instalar);
    await h.play(async () => {
      const d = window.__xrEmulado;
      d.controllers.right.position.set(0.17, 1.2, -0.3); d.controllers.right.quaternion.set(0, 0, 0, 1);
      d.controllers.left.position.set(-0.4, 0.9, 0); d.controllers.left.quaternion.set(0, 0, 0, 1);
      await window.__Q.espera(1500);
    });
  });
  after(async () => { if (h) await h.close(); });

  it('o centro da palma está DENTRO do cabo, e o cano aponta para a frente', async () => {
    const erros = [];
    for (const i of ARMAS) {
      const m = await h.play(async k => {
        const Q = window.__Q, { T, V } = Q;
        const nome = await Q.trocar(k);
        const grip = Q.ancora('gripR'), boca = Q.ancora('muzzle');
        /* CABO: saindo da palma para os lados, a superfície desenhada aparece a
           menos de 3,5 cm; para a frente e para trás, a menos de 5. Um raio por direção, cada um só com as faces do SEU lado: medir o acerto mais
           perto nos dois sentidos juntos dava o mesmo número duas vezes, e a
           palma no ar passava */
        const a = V(), b = V(), c = V(), hit = V();
        const malhas = Q.doModelo();
        const ate = dir => {
          /* 9 m = nada: `Infinity` vira null ao sair do navegador, e null < 0,035 */
          const r = new T.Ray(grip, V(...dir)); let d = 9;
          for (const [o, M] of malhas) {
            const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
            for (let t = 0; t < n; t += 3) {
              [a, b, c].forEach((q, e) => q.fromBufferAttribute(p, ix ? ix.getX(t + e) : t + e).applyMatrix4(M));
              if (r.intersectTriangle(a, b, c, false, hit)) d = Math.min(d, hit.distanceTo(grip));
            }
          }
          return d;
        };
        const cabo = { lados: [ate([1, 0, 0]), ate([-1, 0, 0])], fundo: [ate([0, 0, 1]), ate([0, 0, -1])] };
        /* O CANO É A PONTA FINA. Altura da malha nos 5 cm de cada extremidade:
           coronha é alta, cano é fino. Não depende de perfil nenhum — e é o que
           fica do avesso quando o modelo entra virado */
        const v = V(), zs = [];
        for (const [o, M] of malhas) {
          const p = o.geometry.attributes.position;
          for (let t = 0; t < p.count; t++) { v.fromBufferAttribute(p, t).applyMatrix4(M); zs.push([v.z, v.y]); }
        }
        const z0 = Math.min(...zs.map(q => q[0])), z1 = Math.max(...zs.map(q => q[0]));
        const altura = f => { const y = zs.filter(f).map(q => q[1]); return Math.max(...y) - Math.min(...y); };
        return { nome, cabo, frente: altura(q => q[0] < z0 + 0.05), tras: altura(q => q[0] > z1 - 0.05), boca: boca.z, ponta: z0 };
      }, i);
      const cm = l => l.map(d => (d * 100).toFixed(1)).join(' / ');
      console.log(`    ${m.nome}: cabo ${cm(m.cabo.lados)} cm de lado, ${cm(m.cabo.fundo)} atrás/frente · altura da ponta ${(m.frente * 100).toFixed(1)} cm, da traseira ${(m.tras * 100).toFixed(1)} cm · boca ${m.boca.toFixed(3)}, malha ${m.ponta.toFixed(3)}`);
      if (!m.cabo.lados.every(d => d < 0.035) || !m.cabo.fundo.every(d => d < 0.05))
        erros.push(`${m.nome}: a palma não está no cabo (${cm(m.cabo.lados)} / ${cm(m.cabo.fundo)} cm)`);
      if (m.frente >= m.tras) erros.push(`${m.nome}: a ponta da frente (${(m.frente * 100).toFixed(1)} cm) é mais grossa que a de trás (${(m.tras * 100).toFixed(1)} cm): arma ao contrário`);
      if (Math.abs(m.boca - m.ponta) > 0.12) erros.push(`${m.nome}: a boca (${m.boca.toFixed(3)}) não é a ponta da malha (${m.ponta.toFixed(3)})`);
    }
    assert.deepEqual(erros, []);
  });

  it('os dedos fecham para a PALMA, e o indicador vai para o gatilho', async () => {
    const m = await h.play(async () => {
      const Q = window.__Q, { G, V } = Q;
      await Q.trocar(0);
      return Q.aoRender(() => {
        const B = G.FpBody.bones, w = b => V().setFromMatrixPosition(b.matrixWorld);
        const g = G.gun.group.matrixWorld, cabo = Q.ancora('gripR').applyMatrix4(g);
        /* o que se segue é o VÉRTICE mais distante do pulso em cada dedo: a
           ponta desenhada, e não o osso, que para na falange */
        const pontas = {}, v = V();
        G.FpBody.bodyRoot.traverse(o => {
          if (!o.isSkinnedMesh) return;
          const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
          for (let i = 0; i < si.count; i++) {
            let k = 0; for (let j = 1; j < 4; j++) if (sw.getComponent(i, j) > sw.getComponent(i, k)) k = j;
            const osso = o.skeleton.bones[si.getComponent(i, k)];
            if (!B.fingersR.includes(osso)) continue;
            const pp = osso.parent === B.haR ? osso : osso.parent;
            o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
            const d = v.distanceTo(w(pp));
            if (!pontas[pp.name] || d > pontas[pp.name].d) pontas[pp.name] = { d, p: v.clone(), base: w(pp) };
          }
        });
        /* ...e se compara com o lado da palma: do nó do dedo, a ponta andou
           para o cabo ou para fora dele? */
        const saida = {};
        for (const [n, x] of Object.entries(pontas))
          saida[n] = { aoCabo: x.p.distanceTo(cabo), noAoCabo: x.base.distanceTo(cabo) };
        return saida;
      });
    });
    console.log('    ' + Object.entries(m).map(([n, x]) => `${n}: ponta a ${(x.aoCabo * 100).toFixed(1)} cm do cabo`).join(' · '));
    const longe = Object.entries(m).filter(([, x]) => x.aoCabo > 0.085).map(([n, x]) => `${n} ${x.aoCabo.toFixed(3)} m`);
    assert.ok(Object.keys(m).length >= 4, 'não achei os dedos da mão direita');
    assert.ok(longe.length <= 1, `dedos abertos com a arma na mão (só o indicador pode): ${longe.join(', ')}`);
  });

  it('o polegar passa pelo FURO da coronha da DMR, e não pela madeira', async () => {
    /* o furo ficava 3 cm atrás do polegar, que saía do outro lado da coronha
       maciça. A conta: pontos dos triângulos do polegar DESENHADO que caem
       dentro da malha da arma (cruzamentos com sinal: as peças se sobrepõem) */
    const m = await h.play(async () => {
      const Q = window.__Q, { G, T, V } = Q;
      await Q.trocar(2);
      return Q.aoRender(() => {
        const tri = [], hit = V(), n = V(), u = V(), d = V(0.013, 0.0071, 1).normalize(), inv = G.gun.group.matrixWorld.clone().invert();
        for (const [o, M] of Q.doModelo()) {
          const p = o.geometry.attributes.position, ix = o.geometry.index, N = ix ? ix.count : p.count;
          for (let t = 0; t < N; t += 3) tri.push([0, 1, 2].map(e => V().fromBufferAttribute(p, ix ? ix.getX(t + e) : t + e).applyMatrix4(M)));
        }
        const dentro = q => {
          const r = new T.Ray(q, d); let s = 0;
          for (const [a, b, c] of tri) if (r.intersectTriangle(a, b, c, false, hit)) s += Math.sign(n.crossVectors(u.subVectors(b, a), hit.clone().subVectors(c, a)).dot(d));
          return s > 0;
        };
        const conta = dy => {
          let total = 0, na = 0;
          G.FpBody.bodyRoot.traverse(o => {
            if (!o.isSkinnedMesh) return;
            const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, ix = o.geometry.index, N = ix ? ix.count : si.count;
            const polegar = k => { let b = 0; for (let j = 1; j < 4; j++) if (sw.getComponent(k, j) > sw.getComponent(k, b)) b = j; return /^Finger_2R/.test(o.skeleton.bones[si.getComponent(k, b)].name); };
            for (let t = 0; t < N; t += 3) {
              const I = [0, 1, 2].map(e => (ix ? ix.getX(t + e) : t + e));
              if (!I.every(polegar)) continue;
              const [a, b, c] = I.map(k => o.getVertexPosition(k, V()).applyMatrix4(o.matrixWorld).applyMatrix4(inv));
              for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.34, 0.33, 0.33]]) {
                const q = V().addScaledVector(a, x).addScaledVector(b, y).addScaledVector(c, z); q.y += dy;
                total++; if (dentro(q)) na++;
              }
            }
          });
          return { total, pc: na / total * 100 };
        };
        return { aqui: conta(0), madeira: conta(-0.03) };   // 3 cm abaixo é o cabo, maciço: prova que a conta enxerga
      });
    });
    console.log(`    polegar dentro da coronha: ${m.aqui.pc.toFixed(0)} % de ${m.aqui.total} pontos (3 cm abaixo, no cabo: ${m.madeira.pc.toFixed(0)} %)`);
    assert.ok(m.aqui.total >= 20, 'não achei o polegar desenhado');
    assert.ok(m.madeira.pc > 12, 'a conta não enxerga a coronha: o caso não mede nada');
    assert.ok(m.aqui.pc <= 5, `${m.aqui.pc.toFixed(0)} % do polegar está dentro da coronha`);
  });

  it('o coice gira a arma EM TORNO da palma: o cabo não sai da mão', async () => {
    const m = await h.play(async () => {
      const Q = window.__Q, { G, V } = Q;
      await Q.trocar(0);
      const ler = () => Q.aoRender(() => Q.ancora('gripR').applyMatrix4(G.gun.group.matrixWorld)
        .distanceTo(V().setFromMatrixPosition(G.XR.punho('right').matrixWorld)));
      const parado = await ler();
      /* o coice de VR nasce em js/xr/xrfirmeza.js (`disparou`), não mais no
         `weaponKick` que o game.js escreve para o monitor. Com a escopeta, o
         mais forte das armas longas (7,5°); a distância é congelada no quadro
         em que o cano está mais alto */
      await Q.trocar(1);
      const kick = G.gun.group.parent;
      let giro = 0, pior = 0;
      G.XRArma.disparou(G.gun);
      for (let k = 0; k < 14; k++) { pior = Math.max(pior, await ler()); giro = Math.max(giro, Math.abs(kick.rotation.x)); }
      return { parado, pior, giro };
    });
    console.log(`    parado ${(m.parado * 100).toFixed(2)} cm · com coice ${(m.pior * 100).toFixed(2)} cm · giro ${(m.giro * 57.3).toFixed(1)}°`);
    assert.ok(m.giro > 0.04, `o coice não aconteceu (${m.giro.toFixed(3)} rad): não há o que medir`);
    assert.ok(m.pior < 0.035, `o coice arrancou o cabo ${m.pior.toFixed(3)} m da mão`);
  });

  it('a bazuca no OMBRO continua na mão, e só some com a cabeça dentro do tubo', async () => {
    const m = await h.play(async () => {
      const Q = window.__Q, { G, T, V } = Q, d = window.__xrEmulado;
      await Q.trocar(3);
      const visivelCom = async alvo => {           // alvo da palma, a partir do olho
        for (let k = 0; k < 6; k++) {
          const rig = G.XR.rig.getWorldQuaternion(new T.Quaternion()), c = d.controllers.right;
          const palma = V().setFromMatrixPosition(G.XR.punho('right').matrixWorld);
          const olho = V().setFromMatrixPosition(G.camera.matrixWorld);
          const falta = palma.sub(olho).applyQuaternion(rig.invert()).sub(V(...alvo));
          c.quaternion.set(0, 0, 0, 1);
          c.position.set(c.position.x - falta.x, c.position.y - falta.y, c.position.z - falta.z);
          await Q.espera(90);
        }
        return window.__MP.weaponRoot.visible;
      };
      const ombro = [];
      for (const z of [-0.2, -0.25, -0.3, -0.35]) ombro.push(await visivelCom([0.12, -0.2, z]));
      const g = Q.ancora('gripR'), b = Q.ancora('muzzle');
      /* 5 cm para DENTRO da culatra do tubo. Era "palma a 25 cm": valia para o
         lançador de 95 cm; o de agora tem 64, e ali a cabeça já está atrás dele */
      const tras = G.WeaponRig.inspect(3).anchors.tubo[3];
      const dentro = await visivelCom([g.x - b.x, g.y - b.y, g.z - (tras - 0.05)]);
      return { ombro, dentro };
    });
    assert.deepEqual(m.ombro, [true, true, true, true], 'a bazuca sumiu com a mão a 20/25/30/35 cm do rosto');
    assert.equal(m.dentro, false, 'cabeça dentro do tubo e o interior do modelo na tela');
  });

  it('dá para ver o alvo POR DENTRO da luneta da DMR e da AGULHA', async () => {
    for (const i of [2, 6]) {
      const m = await h.play(async k => {
        const Q = window.__Q, { G, T, V } = Q;
        const nome = await Q.trocar(k);
        const s = G.WeaponRig.activeSight(G.gun);
        const conta = () => {
          const a = V(), b = V(), c = V(), hit = V();
          let tapados = 0;
          const malhas = Q.doModelo().filter(([o]) => !(o.material && o.material.opacity === 0));
          /* cinco retas do olho, 6 cm atrás da ocular, por dentro do tubo */
          for (const [dx, dy] of [[0, 0], [0.004, 0], [-0.004, 0], [0, 0.004], [0, -0.004]]) {
            const r = new T.Ray(V(s.eye[0] + dx, s.eye[1] + dy, s.eye[2] + 0.06), V(0, 0, -1));
            const tapa = malhas.some(([o, M]) => {
              const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
              const lado = o.material.side === T.FrontSide;
              for (let t = 0; t < n; t += 3) {
                [a, b, c].forEach((q, e) => q.fromBufferAttribute(p, ix ? ix.getX(t + e) : t + e).applyMatrix4(M));
                if (r.intersectTriangle(a, b, c, lado, hit)) return true;
              }
              return false;
            });
            if (tapa) tapados++;
          }
          return tapados;
        };
        /* o tubo é oco desde o desenho (js/armaria.js): não há mais luneta
           "fechada" para abrir. O que prova que a conta enxerga a arma é a
           mesma reta, 3 cm mais baixa: ela tem de bater na parede do tubo */
        const aberta = conta();
        s.eye[1] -= 0.03; const parede = conta(); s.eye[1] += 0.03;
        return { nome, parede, aberta };
      }, i);
      console.log(`    ${m.nome}: retas tapadas ${m.aberta}/5 pela luneta · ${m.parede}/5 três cm abaixo`);
      assert.equal(m.parede, 5, 'a conta não enxerga o tubo: o caso não mede nada');
      assert.equal(m.aberta, 0, `${m.nome}: ${m.aberta} de 5 retas do olho param na luneta`);
    }
  });
});
