/* ================================================================
   O CARRO QUE SE PEGA E A SUCATA QUE NÃO (pergunta do dono: "os carros que estão no posto já são carro?
   já é possível pegá-los?"). São, e dá; mas jogando ele não percebeu.
     Medido antes do conserto, no posto, a pé e olhando para eles: o carro da vaga só dizia algo a menos de
     4,5 m (a 14, 9 e 6 m, nada na tela); a sucata, um sedã largado do mesmo tamanho, a 9, 5 e 3 m também
     nada, e o aperto ali não responde. Nada distinguia um do outro.
     - olhando para o carro livre, de 4,5 a 15 m, a tela diz que ele se dirige (leitura: o aperto não o
       pega de longe, e o botão do celular não acende); perto, o ENTRAR de sempre;
     - olhando para a sucata, a tela diz que ela não anda;
     - sem olhar, varrendo com a vista, atrás da parede ou do muro, no carro explodido: nada (não polui a tela);
     - cada sucata desenhada está na lista que o aviso lê (âncora: os pneus DESENHADOS dela).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos, importar } = require('./helpers/piso-node.js');

describe('A lista das sucatas', () => {
  it('é a dos sedãs desenhados: cada jogo de pneus desenhado tem a sua sucata, e só ele', async () => {
    const W = await mundoComPisos(424242), D = await importar('paradas.js'), m = D.paradasDe(W.pista, W.t.heightAt);
    /* os pneus de cada sucata são UMA malha da cor do pneu (a pilha de pneus e a carroça são caixas) */
    const pneus = m.malhas.filter(q => q.cor === 0x17181a).map(q => {
      let x = 0, z = 0; for (const [a, , b] of q.tris) { x += a; z += b; }
      return { x: x / q.tris.length, z: z / q.tris.length };
    });
    assert.ok(pneus.length >= 10, `${pneus.length} jogos de pneus`);
    assert.equal(m.sucatas.length, pneus.length);
    for (const p of pneus) assert.ok(m.sucatas.some(s => Math.hypot(s.x - p.x, s.z - p.z) < 0.9), `sucata em ${p.x.toFixed(1)}, ${p.z.toFixed(1)} fora da lista`);
  });
});

describe('No jogo, no posto, a pé', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29909, online: false }); });
  after(async () => { if (h) await h.close(); });
  it('olhando para o carro de longe a tela diz que ele se dirige; para a sucata, que não anda; sem olhar, nada', async () => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, Q = window.QA; await G.Car.ready;
      G.player.invulnUntil = 1e12;
      const D = await import('/js/paradas.js'), posto = D.paradasDe(G.Estrada, G.heightAt).lugares.find(l => l.tipo === 'posto');
      const GIRO = { S: [1, 0], L: [0, 1], N: [-1, 0], O: [0, -1] }, [c, s] = GIRO[posto.frente];
      const mundo = (lx, lz) => ({ x: posto.x + lx * c + lz * s, z: posto.z - lx * s + lz * c });
      /* âncoras do desenho do posto (js/paradas.js, MONTAR.posto): a vaga e a sucata, em coordenadas da parada */
      const vaga = mundo(9.8, 0.9), suc = mundo(-13.2, -11.4);
      const carro = G.Car.vehicles.reduce((m, v) => (Math.hypot(v.group.position.x - vaga.x, v.group.position.z - vaga.z) < Math.hypot(m.group.position.x - vaga.x, m.group.position.z - vaga.z) ? v : m));
      const texto = () => { const p = document.getElementById('prompt'); return p.style.opacity === '1' || p.style.opacity === '0.95' ? p.textContent.replace(/\s+/g, ' ').trim() : ''; };
      /* em pé em (lx, lz) da parada, olhando para `alvo` (ou para o lado oposto), por meio segundo */
      const ver = (lx, lz, alvo, costas = false, quadros = 30) => {
        const p = mundo(lx, lz); Q.reset(p.x, p.z); Q.tick(2);
        const t = alvo === 'carro' ? carro.group.position : { x: suc.x, y: posto.y + 0.8, z: suc.z }, P = MP.player.pos;
        const ax = costas ? 2 * P.x - t.x : t.x, az = costas ? 2 * P.z - t.z : t.z;
        Q.aimAt(ax, t.y + 0.3, az); Q.tick(quadros);
        return { d: +Math.hypot(t.x - P.x, t.z - P.z).toFixed(2), txt: texto(), botao: G.Interact.podeUsar() };
      };
      const out = { nome: carro.cfg.name };
      out.longe = ver(9.3, 0.9 + 9, 'carro'); out.longe14 = ver(9.3, 0.9 + 14, 'carro'); out.costas = ver(9.3, 0.9 + 9, 'carro', true);
      G.keys.KeyE = true; MP.justPressed.add('KeyE'); Q.tick(1); G.keys.KeyE = false; Q.tick(2);
      out.apertoNoLongeEntrou = G.state.driving;
      ver(9.3, 0.9 + 9, 'carro'); G.keys.KeyE = true; MP.justPressed.add('KeyE'); Q.tick(1); G.keys.KeyE = false; Q.tick(2);
      out.apertoOlhandoEntrou = G.state.driving;
      out.perto = ver(9.3, 0.9 + 3.2, 'carro');
      out.atras = ver(14.5, -13, 'carro');                    // atrás da loja: a parede do fundo entre os dois
      out.varrendo = ver(9.3, 0.9 + 9, 'carro', false, 6);   // a vista que só passa por ele (0,1 s)
      out.sucataMuro = ver(-13.2, -16.6, 'sucata');           // do lado de fora do muro do pátio
      out.sucata = ver(-13.2, -11.4 + 5, 'sucata'); out.sucata3 = ver(-13.2, -11.4 + 3, 'sucata'); out.sucataCostas = ver(-13.2, -11.4 + 3, 'sucata', true);
      G.keys.KeyE = true; MP.justPressed.add('KeyE'); Q.tick(1); G.keys.KeyE = false; Q.tick(2);
      out.apertoNaSucata = G.state.driving;
      G.Car.remover(carro); out.explodido = ver(9.3, 0.9 + 9, 'carro'); G.Car.restaurar(carro);
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.match(r.longe.txt, new RegExp(`${r.nome}.*DIRIGIR`), `a 9 m: "${r.longe.txt}"`);
    assert.match(r.longe14.txt, new RegExp(`${r.nome}.*DIRIGIR`), `a 14 m: "${r.longe14.txt}"`);
    assert.equal(r.longe.botao, false, 'o botão do celular acendeu de longe');
    assert.equal(r.costas.txt, '', 'de costas para o carro');
    assert.equal(r.apertoNoLongeEntrou, false); assert.equal(r.apertoOlhandoEntrou, false, 'entrou de 9 m');
    assert.match(r.perto.txt, new RegExp(`ENTRAR — ${r.nome}`));
    assert.equal(r.atras.txt, '', 'através da parede da loja');
    assert.equal(r.varrendo.txt, '', 'a vista que passa varrendo acendeu o aviso');
    assert.equal(r.sucataMuro.txt, '', 'a sucata do outro lado do muro');
    assert.match(r.sucata.txt, /SUCATA.*NÃO ANDA/, `a 5 m: "${r.sucata.txt}"`);
    assert.match(r.sucata3.txt, /SUCATA.*NÃO ANDA/);
    assert.equal(r.sucata.botao, false);
    assert.equal(r.sucataCostas.txt, '', 'de costas para a sucata');
    assert.equal(r.apertoNaSucata, false);
    assert.equal(r.explodido.txt, '', 'o carro que explodiu');
    assert.deepEqual(h.pageErrors, []);
  });
});
