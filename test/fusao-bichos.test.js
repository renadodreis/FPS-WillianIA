/* ================================================================
   FUSÃO DE MALHAS DOS BICHOS E DAS BORBOLETAS — uma subida para as duas.

   animal-drawcalls e butterfly-drawcalls subiam o jogo cada um com o mesmo
   initScripts (contarSorteio, que conta o sorteio semeado de cada função
   ATÉ o boot acabar) e só liam a cena. Agora sobem uma vez, e cada um segue
   no seu módulo, em test/fusao-bichos/, com os casos de antes. As
   borboletas vão primeiro: o bloco dos animais põe cada bicho na origem
   para medir a pose. A conta do sorteio para no fim do boot, então a ordem
   não mexe nela. FUSAO_ORDEM=animais,borboletas inverte; FUSAO_SO=nome roda
   um só.

   O tiro no animal MUDA o mundo (mata os outros alvos, move o lobo) e segue
   com a subida dele. Portas 3249 e 3250.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { contarSorteio } = require('./helpers/sorteio');

const MODULOS = {
  borboletas: require('./fusao-bichos/borboletas.js'),
  animais: require('./fusao-bichos/animais.js'),
};
const lista = v => (process.env[v] || '').split(',').map(s => s.trim()).filter(Boolean);
const so = lista('FUSAO_SO'), pedida = lista('FUSAO_ORDEM');
for (const n of [...so, ...pedida]) if (!MODULOS[n]) throw new Error(`não há módulo ${n} em test/fusao-bichos/`);
const ordem = [...new Set([...pedida, ...Object.keys(MODULOS)])].filter(n => !so.length || so.includes(n));

describe('fusão de malhas dos bichos (uma subida)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  const ctx = {};
  before(async () => {
    ctx.h = await bootGame({ port: 3249, protocolTimeout: 600000, initScripts: [contarSorteio] });
  });
  after(async () => { if (ctx.h) await ctx.h.close(); });
  for (const n of ordem) MODULOS[n](ctx);
});

describe('Animais — tiro depois da fusão', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 3250, protocolTimeout: 600000 }); });
  after(async () => { if (h) await h.close(); });

  it('dado um tiro mirado na esfera da cabeça, então o animal toma dano', async () => {
    const r = await h.play(() => {
      const QA = window.QA, G = QA.G, MP = QA.MP;
      QA.reset(30, 30);
      // esqueletos e demais alvos fora do caminho do raio
      for (const sk of G.Skeletons.list) { sk.alive = false; sk.group.visible = false; }
      for (const a of G.Animals.list) { a.alive = false; a.enabled = false; }
      const alvo = G.Animals.list.find(a => a.predator);
      alvo.alive = true; alvo.enabled = true; alvo.group.visible = true;
      alvo.hp = 70;
      const P = MP.player.pos;
      alvo.group.position.set(P.x, MP.groundAt(P.x, P.z + 8, 999), P.z + 8);
      alvo.yaw = Math.PI; alvo.group.rotation.y = alvo.yaw - Math.PI / 2;
      const cabeca = alvo.hitSpheres().find(s => s.part === 'head');
      const antes = alvo.hp;
      QA.aimAt(cabeca.c.x, cabeca.c.y, cabeca.c.z);
      G.mouse.clicked = true; G.mouse.shooting = true;
      QA.tick(2);
      G.mouse.clicked = false; G.mouse.shooting = false;
      return { antes, depois: alvo.hp };
    });
    assert.ok(r.depois < r.antes,
      `tiro mirado na esfera da cabeça não tirou vida (${r.antes} -> ${r.depois})`);
  });
});
