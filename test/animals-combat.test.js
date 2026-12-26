'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('Animais — orientação, lifecycle e mordida física',
  { skip: !CHROME && 'Chrome não encontrado' }, () => {
    let h;

    before(async () => { h = await bootGame({ port: 3197 }); });
    after(async () => { if (h) await h.close(); });

    const play = fn => h.play(fn);

    it('alinha frente visual, deslocamento e hitbox da cabeça', async () => {
      const result = await play(async () => {
        const { createAnimals } = await import('/js/animals.js');
        const THREE = window.__MP.THREE;
        const player = { pos: new THREE.Vector3(0, 0, 10), dead: false };
        const scene = new THREE.Scene();
        const rand = (a = 1, b) => b === undefined ? a * 0.5 : (a + b) * 0.5;
        const animals = createAnimals({
          clamp: THREE.MathUtils.clamp, rand, TAU: Math.PI * 2,
          heightAt: () => 0, slopeAt: () => 0, WATER_LEVEL: -10,
          CITY: { x: 9999, z: 9999 }, scene, csmMat: m => m,
          addScore() {}, player, playerDamage() {}, extraTargets: [],
          Pickups: { spawn() {} },
        });
        const wolf = animals.list.find(a => a.predator);
        wolf.group.position.set(0, 0, 0);
        wolf.yaw = 0;
        wolf.biteT = 99;
        const before = wolf.group.position.clone();

        animals.update(0.1, 0.1);
        wolf.group.updateMatrixWorld(true);

        const movement = wolf.group.position.clone().sub(before).setY(0).normalize();
        /* FOCINHO PELA GEOMETRIA, não por índice de filho: a malha é montada
           olhando pra +X do grupo, então o vértice mais avançado nesse eixo é
           a ponta do focinho. Vale com as peças soltas e com o corpo fundido
           (as peças viram 2 malhas e as pernas viram ossos — ver
           js/meshutils.js:fuseBody), que é o ponto: o que se afirma aqui é
           para onde o BICHO aponta, não como ele está montado. */
        const v = new THREE.Vector3(), focinho = new THREE.Vector3();
        let maisAFrente = -Infinity;
        wolf.group.traverse(o => {
          if (!(o.isMesh || o.isSkinnedMesh)) return;
          const pos = o.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            if (o.isSkinnedMesh) o.getVertexPosition(i, v);
            else v.fromBufferAttribute(pos, i);
            wolf.group.worldToLocal(v.applyMatrix4(o.matrixWorld));
            if (v.x > maisAFrente) { maisAFrente = v.x; focinho.copy(v); }
          }
        });
        const visualForward = wolf.group.localToWorld(focinho)
          .sub(wolf.group.position).setY(0).normalize();
        const headSphere = wolf.hitSpheres().find(s => s.part === 'head');
        const hitboxForward = headSphere.c.clone().sub(wolf.group.position).setY(0).normalize();
        return {
          forwardDotMovement: visualForward.dot(movement),
          headDotForward: hitboxForward.dot(visualForward),
        };
      });

      assert.ok(result.forwardDotMovement > 0.99,
        `frente visual não acompanha movimento: dot=${result.forwardDotMovement}`);
      assert.ok(result.headDotForward > 0.99,
        `hitbox da cabeça não acompanha cabeça visual: dot=${result.headDotForward}`);
    });

    /* O osso de bicho fica FORA da varredura de matriz do render (js/animals.js,
       `ossoForaDaVarredura`) e quem refaz a matriz dele é o próprio módulo, logo
       depois de posar. Esquecido isso, a perna desenhada fica na pose do
       nascimento enquanto o bicho anda. Âncora independente do caminho de
       atualização: a matriz de mundo de cada osso REFEITA aqui da pose local de
       toda a cadeia (posição, rotação e escala de cada antepassado até a cena),
       comparada com a que o render usou para a pele. No jogo de verdade (a cena
       com as matrizes leves) e pelo render de verdade, quadro a quadro. */
    it('no jogo, a perna desenhada é a perna posada, quadro a quadro', async () => {
      const r = await play(async () => {
        const G = window.__game, MP = window.__MP, T = MP.THREE, A = G.Animals;
        const todos = A.todos || A.list;
        for (const a of todos) a.alive = true;
        A.setEnabled(true); A.recomecar();
        const P = MP.player;
        const lobo = A.list.find(a => a.predator);
        /* perto e à vista: anda, posa todo quadro e entra no corte de visão */
        const lp = lobo.group.position;
        P.pos.set(lp.x + 12, G.groundAt(lp.x + 12, lp.z, 999) + 0.01, lp.z); P.invulnUntil = 1e12;
        MP.camera.position.set(P.pos.x, P.pos.y + 1.6, P.pos.z); MP.camera.lookAt(lp.x, lp.y, lp.z);
        const m = new T.Matrix4(), l = new T.Matrix4();
        const refeita = o => {
          if (!o) return m.identity();
          refeita(o.parent);
          if (o.matrixAutoUpdate) l.compose(o.position, o.quaternion, o.scale); else l.copy(o.matrix);
          return m.multiply(l);
        };
        const ossos = [];
        for (const a of todos) for (const b of [...(a.legs || a.pernas || []), a.cabeca].filter(Boolean)) ossos.push(b);
        let pior = 0, quadros = 0;
        const pernaAntes = lobo.legs[0].quaternion.clone(); let girou = 0;
        for (let i = 0; i < 90; i++) {
          G.tick(1 / 60); MP.renderer.render(MP.scene, MP.camera); quadros++;
          girou = Math.max(girou, lobo.legs[0].quaternion.angleTo(pernaAntes));
          for (const b of ossos) {
            if (!b.parent) continue;
            const e = refeita(b).elements, w = b.matrixWorld.elements;
            for (let k = 0; k < 16; k++) pior = Math.max(pior, Math.abs(e[k] - w[k]));
          }
        }
        return { pior, quadros, ossos: ossos.length, girou };
      });
      assert.ok(r.ossos > 100 && r.girou > 0.2, `o caso não exercita perna andando: ${JSON.stringify(r)}`);
      assert.ok(r.pior < 1e-4, `matriz de osso desenhada difere da pose em ${r.pior.toFixed(4)} (${JSON.stringify(r)})`);
    });

    it('setEnabled preserva vida e restaura somente animais vivos visíveis', async () => {
      const result = await play(async () => {
        const { createAnimals } = await import('/js/animals.js');
        const THREE = window.__MP.THREE;
        const player = { pos: new THREE.Vector3(999, 0, 999), dead: false };
        const rand = (a = 1, b) => b === undefined ? a * 0.5 : (a + b) * 0.5;
        const animals = createAnimals({
          clamp: THREE.MathUtils.clamp, rand, TAU: Math.PI * 2,
          heightAt: () => 0, slopeAt: () => 0, WATER_LEVEL: -10,
          CITY: { x: 9999, z: 9999 }, scene: new THREE.Scene(), csmMat: m => m,
          addScore() {}, player, playerDamage() {}, extraTargets: [],
          Pickups: { spawn() {} },
        });
        if (typeof animals.setEnabled !== 'function') return { hasApi: false };
        animals.setEnabled(false);
        for (let i = 0; i < 6 * 60; i++) animals.update(1 / 60, i / 60);
        const disabled = animals.list.every(a => a.alive && !a.group.visible);
        animals.setEnabled(true);
        const enabled = animals.list.every(a => a.alive && a.group.visible);
        return { hasApi: true, disabled, enabled };
      });

      assert.deepEqual(result, { hasApi: true, disabled: true, enabled: true });
    });

    it('lobo não morde através de parede nem obstáculo circular', async () => {
      const result = await play(async () => {
        const { createAnimals } = await import('/js/animals.js');
        const THREE = window.__MP.THREE;
        const rand = (a = 1, b) => b === undefined ? a * 0.5 : (a + b) * 0.5;

        async function probe({ wall, circles }) {
          let damage = 0;
          let cause = null;
          const player = { pos: new THREE.Vector3(0, 0, 1.2), dead: false };
          const animals = createAnimals({
            clamp: THREE.MathUtils.clamp, rand, TAU: Math.PI * 2,
            heightAt: () => 0, slopeAt: () => 0, WATER_LEVEL: -10,
            CITY: { x: 9999, z: 9999 }, scene: new THREE.Scene(), csmMat: m => m,
            addScore() {}, player, playerDamage(dmg, from, damageCause) {
              damage += dmg;
              cause = damageCause;
            }, extraTargets: [],
            Pickups: { spawn() {} },
            Structures: { segBlocked: () => wall },
            obstaclesNear: () => circles,
            SFX: { groan() {} },
          });
          const wolf = animals.list.find(a => a.predator);
          wolf.group.position.set(0, 0, 0);
          wolf.biteT = 0;
          /* provocado (levou tiro do jogador): sabe onde ele está mesmo sem vê-lo, então
             quem segura a mordida é o bloqueio, e não o lobo não ter notado ninguém */
          animals.update(1 / 60, 0);
          wolf.damage(1, wolf.group.position, new THREE.Vector3(0, 0, -1), false);
          /* o lobo avisa antes de morder (rosna parado, de 0,55 a 0,85 s): a mordida de
             controle leva até ~1,5 s. Dá 3 s e marca quando ele rosnou */
          let rosnouEm = -1, mordeuEm = -1;
          for (let i = 1; i <= 180 && mordeuEm < 0; i++) {
            animals.update(1 / 60, i / 60);
            if (wolf.estado === 'ROSNA' && rosnouEm < 0) rosnouEm = i / 60;
            if (damage > 0) mordeuEm = i / 60;
          }
          return { damage, cause, rosnouEm, mordeuEm };
        }

        return {
          wall: await probe({ wall: true, circles: [] }),
          tree: await probe({ wall: false, circles: [{ x: 0, z: 0.6, r: 0.28 }] }),
          clear: await probe({ wall: false, circles: [] }),
        };
      });

      assert.equal(result.wall.damage, 0, 'mordeu através de parede');
      assert.equal(result.tree.damage, 0, 'mordeu através de árvore/pedra');
      assert.ok(result.clear.damage > 0, 'linha livre não produziu mordida de controle');
      assert.deepEqual(result.clear.cause, { type: 'animal' });
      assert.ok(result.clear.rosnouEm >= 0 && result.clear.mordeuEm - result.clear.rosnouEm >= 0.5,
        `o lobo mordeu sem avisar: rosnou em ${result.clear.rosnouEm} s, mordeu em ${result.clear.mordeuEm} s`);
    });

    it('animal contorna obstáculo em vez de atravessar o tronco', async () => {
      const result = await play(async () => {
        const { createAnimals } = await import('/js/animals.js');
        const THREE = window.__MP.THREE;
        const player = { pos: new THREE.Vector3(0, 0, 10), dead: false };
        const obstacle = { x: 0, z: 2, r: 1 };
        const rand = (a = 1, b) => b === undefined ? a * 0.5 : (a + b) * 0.5;
        const animals = createAnimals({
          clamp: THREE.MathUtils.clamp, rand, TAU: Math.PI * 2,
          heightAt: () => 0, slopeAt: () => 0, WATER_LEVEL: -10,
          CITY: { x: 9999, z: 9999 }, scene: new THREE.Scene(), csmMat: m => m,
          addScore() {}, player, playerDamage() {}, extraTargets: [], Pickups: { spawn() {} },
          Structures: { segBlocked: () => false, collide() {} },
          obstaclesNear: () => [obstacle], SFX: { groan() {} },
        });
        const wolf = animals.list.find(a => a.predator);
        wolf.group.position.set(0, 0, 0);
        wolf.biteT = 99;
        let minDistance = Infinity;
        let minForwardDot = 1;
        for (let i = 0; i < 120; i++) {
          const before = wolf.group.position.clone();
          animals.update(1 / 60, i / 60);
          minDistance = Math.min(minDistance,
            Math.hypot(wolf.group.position.x - obstacle.x, wolf.group.position.z - obstacle.z));
          const dx = wolf.group.position.x - before.x, dz = wolf.group.position.z - before.z;
          const dl = Math.hypot(dx, dz);
          if (dl > 1e-5) {
            const fwX = Math.cos(wolf.group.rotation.y), fwZ = -Math.sin(wolf.group.rotation.y);
            minForwardDot = Math.min(minForwardDot, (fwX * dx + fwZ * dz) / dl);
          }
        }
        return { minDistance, minForwardDot, x: wolf.group.position.x, z: wolf.group.position.z };
      });
      assert.ok(result.minDistance > 0.8,
        `animal entrou no obstáculo: distância mínima ${result.minDistance.toFixed(2)}m`);
      assert.ok(result.z > 2 || Math.abs(result.x) > 1,
        `animal travou sem contornar: (${result.x.toFixed(2)}, ${result.z.toFixed(2)})`);
      assert.ok(result.minForwardDot > 0.98,
        `animal andou de lado/de costas no desvio: dot mínimo ${result.minForwardDot.toFixed(3)}`);
    });

    it('cervo ameaçado muito perto ataca uma vez, com causa animal, e respeita bloqueio', async () => {
      const result = await play(async () => {
        const { createAnimals } = await import('/js/animals.js');
        const THREE = window.__MP.THREE;
        const rand = (a = 1, b) => b === undefined ? a * 0.5 : (a + b) * 0.5;

        function probe({ wall, circles }) {
          let damage = 0;
          let cause = null;
          const player = { pos: new THREE.Vector3(0, 0, 1.2), dead: false };
          const animals = createAnimals({
            clamp: THREE.MathUtils.clamp, rand, TAU: Math.PI * 2,
            heightAt: () => 0, slopeAt: () => 0, WATER_LEVEL: -10,
            CITY: { x: 9999, z: 9999 }, scene: new THREE.Scene(), csmMat: m => m,
            addScore() {}, player, playerDamage(dmg, from, damageCause) {
              damage += dmg;
              cause = damageCause;
            }, extraTargets: [], Pickups: { spawn() {} },
            Structures: { segBlocked: () => wall },
            obstaclesNear: () => circles,
            SFX: { groan() {} },
          });
          const deer = animals.list.find(a => !a.predator);
          deer.group.position.set(0, 0, 0);
          deer.biteT = 0;
          animals.update(1 / 60, 0);
          const firstDamage = damage;
          animals.update(1 / 60, 1 / 60);
          return { firstDamage, secondDamage: damage, cause };
        }

        return {
          clear: probe({ wall: false, circles: [] }),
          wall: probe({ wall: true, circles: [] }),
          tree: probe({ wall: false, circles: [{ x: 0, z: 0.6, r: 0.28 }] }),
        };
      });

      assert.ok(result.clear.firstDamage > 0, 'cervo encurralado não causou dano');
      assert.equal(result.clear.secondDamage, result.clear.firstDamage,
        'cervo ignorou cooldown e atacou em frames consecutivos');
      assert.deepEqual(result.clear.cause, { type: 'animal' });
      assert.equal(result.wall.firstDamage, 0, 'cervo atacou através de parede');
      assert.equal(result.tree.firstDamage, 0, 'cervo atacou através de árvore/pedra');
    });

    it('cervo deixa de reagir ao player quando a ameaça sai do raio de fuga', async () => {
      const result = await play(async () => {
        const { createAnimals } = await import('/js/animals.js');
        const THREE = window.__MP.THREE;
        const rand = (a = 1, b) => b === undefined ? a * 0.5 : (a + b) * 0.5;
        const player = { pos: new THREE.Vector3(0, 0, 1.2), dead: false };
        const animals = createAnimals({
          clamp: THREE.MathUtils.clamp, rand, TAU: Math.PI * 2,
          heightAt: () => 0, slopeAt: () => 0, WATER_LEVEL: -10,
          CITY: { x: 9999, z: 9999 }, scene: new THREE.Scene(), csmMat: m => m,
          addScore() {}, player, playerDamage() {}, extraTargets: [],
          Pickups: { spawn() {} }, Structures: { segBlocked: () => false },
          obstaclesNear: () => [], SFX: { groan() {} },
        });
        const deer = animals.list.find(a => !a.predator);
        deer.group.position.set(0, 0, 0);
        deer.biteT = 0;
        animals.update(1 / 60, 0); // reage à ameaça curta

        player.pos.set(0, 0, 30);
        deer.group.position.set(0, 0, 0);
        deer.fleeing = 0;
        deer.wander = 4;
        deer.wyaw = Math.PI; // vagueia para -Z, sem mirar no player em +Z
        const before = deer.group.position.distanceTo(player.pos);
        animals.update(0.5, 0.5);
        return { before, after: deer.group.position.distanceTo(player.pos) };
      });

      assert.ok(result.after >= result.before,
        `cervo virou perseguidor permanente: ${result.before} -> ${result.after}`);
    });
  });
