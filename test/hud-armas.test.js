/* ================================================================
   C7 — QUALQUER ARMA EM UM TOQUE (docs/mobile/criterio-aaa.md).

   Antes: o ⇄ só andava pra frente (até 7 toques entre duas das 8 armas). A
   rodada seguinte pôs oito ícones fixos no topo da tela (376 × 44 px sempre
   acesos, longe do polegar), e o dono pediu a tela de volta: "a visão de jogo no
   mobile está comprometida". REESCRITO por esse pedido: parado só aparece o
   CARTÃO da arma na mão; as oito moram num LEQUE que abre em cima dele. A
   exigência é a mesma — a arma sai em UM gesto do dedo, os 56 pares —, e o gesto
   é apertar o cartão, deslizar e soltar em cima dela. Tocar o cartão e depois a
   arma também vale.

   Como mede, e por que a medida não é o próprio produto:
   · o dedo é o do Chrome (test/helpers/toque.js) e cai onde o JOGADOR vê a arma:
     o centro do desenho dela na tela, lido com o leque aberto;
   · o resultado é a ARMA DO JOGO (`arsenal.indexOf(gun)`) e o nome que o HUD
     mostra (#weaponName), estado que a camada de toque não escreve;
   · os 56 pares ordenados das 8 armas saem de um circuito euleriano do grafo
     completo: cada gesto parte da arma que o anterior deixou, e nenhum
     `switchWeapon` do teste arruma o caminho entre dois.

   Porta: 4010 (faixa 4010–4019 desta frente).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { sleep, TELAS, celular, criarDedos, instalarTela } = require('./helpers/toque.js');

const PORT = 4010;

/* circuito euleriano do dígrafo completo K_n (Hierholzer): toda aresta i→j
   (i ≠ j) exatamente uma vez, começando e terminando em `ini` */
function circuitoCompleto(n, ini) {
  const saida = [];
  for (let i = 0; i < n; i++) saida.push([...Array(n).keys()].filter(j => j !== i).reverse());
  const pilha = [ini], caminho = [];
  while (pilha.length) {
    const v = pilha[pilha.length - 1];
    if (saida[v].length) pilha.push(saida[v].pop());
    else caminho.push(pilha.pop());
  }
  return caminho.reverse();
}

describe('C7 — o cartão da arma e o leque', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, d, cartao, casas;
  const play = (fn, ...args) => h.play(fn, ...args);
  const arma = () => play(() => window.__game.arsenal.indexOf(window.__game.gun));
  const travar = tr => play(tr => { window.__game.arsenal.forEach((w, i) => { w.locked = tr.includes(i); }); }, tr);

  before(async () => {
    h = await bootGame({ port: PORT, query: '?mobile=1', viewport: celular(TELAS['844x390']) });
    d = criarDedos(await h.page.target().createCDPSession());
    await play(instalarTela);
    await play(() => {
      for (const e of window.__game.Enemies.list) { e.alive = false; if (e.group) e.group.visible = false; }
      window.__MP.player.invulnUntil = Infinity;
      window.__game.Passos.pular();
      /* o que o jogo mostra NO FIM do mesmo evento em que o dedo subiu */
      window.__solto = null;
      window.addEventListener('pointerup', () => {
        const G = window.__game, a = document.querySelector('#tcArmas .tcArma.ativa');
        window.__solto = { arma: G.arsenal.indexOf(G.gun), acesa: a ? Number(a.dataset.slot) : -1,
          nome: document.getElementById('weaponName').textContent.trim(), leque: document.documentElement.classList.contains('leque') };
      });
    });
    await sleep(300);
    cartao = await play(() => window.TELA.centro('.tcBtn[data-act="swap"]'));
  });
  after(async () => { if (h) await h.close(); });

  it('dado o celular em partida, então parado só o CARTÃO aparece; o leque tem uma casa por arma, na ordem, e substitui o #slots', async () => {
    const ler = () => play(() => {
      const G = window.__game, T = window.TELA, chips = [...document.querySelectorAll('#tcArmas .tcArma')];
      return {
        classe: document.documentElement.classList.contains('armas'),
        cartao: T.visivel(document.querySelector('.tcBtn[data-act="swap"]')) && document.getElementById('weaponName').textContent.trim(),
        pente: T.visivel(document.getElementById('ammoMag')) && document.getElementById('ammoMag').textContent.trim(),
        naTela: chips.filter(T.visivel).length, slots: chips.map(c => Number(c.dataset.slot)), slotsHud: T.visivel(document.getElementById('slots')),
        numeros: chips.map(c => c.querySelector('b').textContent), rotulos: chips.map(c => c.querySelector('small').textContent),
        cadeado: chips.map(c => T.visivel(c.querySelector('.cad'))), dita: chips.map(c => c.getAttribute('aria-label')),
        nomes: G.arsenal.map(w => w.name), trancadas: G.arsenal.map(w => !!w.locked), naMao: G.gun.name.trim(), mag: G.gun.mag,
      };
    });
    const f = await ler();
    assert.equal(f.classe, true, 'a fiação do game.js não chegou (falta html.armas): sem arsenal, sem leque');
    assert.equal(f.cartao, f.naMao, 'o cartão não diz a arma que está na mão');
    assert.equal(f.pente, String(f.mag), 'o pente não está no cartão');
    assert.equal(f.naTela, 0, `parado, ${f.naTela} arma(s) do leque ocupam a tela`);
    assert.equal(f.slotsHud, false, 'o #slots do HUD continua na tela junto com o cartão (dois arsenais)');
    await d.tap(1, cartao.x, cartao.y); await sleep(120);
    const a = await ler();
    assert.equal(a.naTela, a.nomes.length, `${a.naTela} casas para ${a.nomes.length} armas`);
    assert.deepEqual(a.slots, [...Array(a.nomes.length).keys()], 'casas fora da ordem do arsenal');
    assert.deepEqual(a.numeros, a.slots.map(i => String(i + 1)));
    assert.ok(a.trancadas.some(Boolean) && a.trancadas.some(v => !v), 'cenário: o arsenal precisa de arma aberta e de trancada');
    for (let i = 0; i < a.slots.length; i++) {
      assert.ok(a.nomes[i].startsWith(a.rotulos[i]) && a.rotulos[i].length > 1, `rótulo "${a.rotulos[i]}" não é de ${a.nomes[i]}`);
      assert.equal(a.cadeado[i], a.trancadas[i], `${a.nomes[i]}: cadeado ${a.cadeado[i]}, trancada ${a.trancadas[i]}`);
      assert.equal(/trancada/.test(a.dita[i]), a.trancadas[i], `${a.nomes[i]}: quem lê a tela ouve "${a.dita[i]}"`);
    }
    await sleep(2800);
    assert.equal((await ler()).naTela, 0, 'o leque aberto e esquecido não fechou sozinho');
  });

  it('dadas as 8 armas destrancadas, então QUALQUER arma sai em UM gesto — os 56 pares', async t => {
    await travar([]);
    const seq = circuitoCompleto(8, 0);
    assert.equal(seq.length, 57, 'cenário inválido: o circuito tem de cobrir 56 arestas');
    await play(() => { window.__game.switchWeapon(1); window.__game.switchWeapon(0); });
    await sleep(200);
    await d.down(1, cartao.x, cartao.y); await sleep(80);
    casas = await play(() => [...document.querySelectorAll('#tcArmas .tcArma')].map(c => window.TELA.centro(c)));
    await d.up(1); await d.tap(1, cartao.x, cartao.y); await sleep(80);
    assert.ok(casas.every(Boolean), 'cenário: apertar o cartão não abriu o leque');
    const nomes = await play(() => window.__game.arsenal.map(w => w.name.trim()));
    const falhas = [];
    for (let k = 1; k < seq.length; k++) {
      const de = await arma(), para = seq[k], c = casas[para];
      await d.down(1, cartao.x, cartao.y);
      await d.puxar(1, c.x - cartao.x, c.y - cartao.y, 4, 4);
      await d.up(1);
      const s = await play(() => window.__solto);
      const p = [];
      if (s.arma !== para) p.push(`foi pra ${s.arma + 1}`);
      if (s.acesa !== para) p.push(`o destaque ficou na ${s.acesa + 1}`);
      if (s.nome !== nomes[para]) p.push(`o cartão mostra "${s.nome}"`);
      if (s.leque) p.push('o leque ficou aberto');
      if (de !== seq[k - 1]) p.push(`saiu da ${de + 1}, não da ${seq[k - 1] + 1}`);
      if (p.length) falhas.push(`${seq[k - 1] + 1}→${para + 1}: ${p.join(', ')}`);
    }
    t.diagnostic(`${seq.length - 1} pares ordenados, ${falhas.length} falha(s), um gesto cada (antes do leque, 7 toques no pior par do ⇄)`);
    assert.deepEqual(falhas, [], falhas.join('\n'));
  });

  it('dado o cartão TOCADO, então a arma sai no segundo toque, na descida do dedo, e o mesmo dedo já mira', async () => {
    await travar([]);
    const rumo = () => play(() => { const v = new window.__MP.THREE.Vector3(); window.__MP.camera.getWorldDirection(v); return Math.atan2(v.x, v.z) * 180 / Math.PI; });
    for (const i of [3, 0, 7]) {
      await d.tap(1, cartao.x, cartao.y); await sleep(60);
      const r0 = await rumo();
      await d.down(1, casas[i].x, casas[i].y); await sleep(50);
      assert.equal(await arma(), i, `tocar a arma ${i + 1} no leque não trocou na descida do dedo`);
      await d.puxar(1, -60, 0, 5, 12); await sleep(40);
      const girou = Math.abs(((await rumo()) - r0 + 540) % 360 - 180);
      await d.up(1); await sleep(40);
      assert.ok(girou > 5, `depois da arma ${i + 1} o dedo ficou morto: girou ${girou.toFixed(1)}°`);
      assert.equal(await arma(), i, 'mirar com o mesmo dedo trocou a arma outra vez');
    }
  });

  it('dada uma arma TRANCADA, então nem o deslize nem o toque a escolhem, e o dedo ali é mira', async () => {
    await travar([3]);
    await play(() => window.__game.switchWeapon(0)); await sleep(60);
    const c = casas[3];
    await d.down(1, cartao.x, cartao.y); await d.puxar(1, c.x - cartao.x, c.y - cartao.y, 5, 6); await sleep(30);
    const alvo = await play(() => document.querySelectorAll('#tcArmas .tcArma.alvo').length);
    await d.up(1); await sleep(60);
    assert.equal(alvo, 0, 'a trancada acende como se fosse sair');
    assert.equal(await arma(), 0, 'soltar em cima da trancada trocou de arma');
    await play(() => window.__game.Touch.leque(false));
    await d.tap(1, cartao.x, cartao.y); await sleep(60);
    const r = await play((x, y) => {
      const e = document.querySelector('#tcArmas .tcArma[data-slot="3"]');
      const o = { pointerId: 401, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true };
      const embaixo = document.elementFromPoint(x, y);
      /* e mesmo despachado DIRETO nela (dublê), ela recusa */
      e.dispatchEvent(new PointerEvent('pointerdown', o)); e.dispatchEvent(new PointerEvent('pointerup', o));
      return { embaixo: embaixo.id, classe: e.className, arma: window.__game.arsenal.indexOf(window.__game.gun),
        acesas: document.querySelectorAll('#tcArmas .tcArma.ativa').length };
    }, c.x, c.y);
    assert.equal(r.embaixo, 'tcLook', `a trancada ainda recebe o dedo (caiu em ${r.embaixo})`);
    assert.equal(r.arma, 0, 'a trancada trocou de arma');
    assert.match(r.classe, /\btranc\b/);
    assert.equal(r.acesas, 1, `${r.acesas} armas acesas ao mesmo tempo`);
    await play(() => window.__game.Touch.leque(false));
  });

  it('dada uma arma que DESTRANCA com o leque aberto, então ela acende sem nada mudar de lugar', async () => {
    await travar([4]);
    await play(() => window.__game.switchWeapon(0)); await sleep(60);
    await d.down(1, cartao.x, cartao.y); await sleep(80);
    const caixas = () => play(() => [...document.querySelectorAll('#tcArmas .tcArma')].map(c => { const b = c.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round); }));
    const antes = await caixas();
    await travar([]);                       // o loot do BR faz exatamente isto (br-game.js applyItems)
    await sleep(80);
    const depois = await caixas();
    await d.puxar(1, casas[4].x - cartao.x, casas[4].y - cartao.y, 5, 6); await d.up(1); await sleep(40);
    assert.deepEqual(depois, antes, 'destrancar uma arma mexeu a posição das outras');
    assert.equal(await arma(), 4, 'a arma recém-destrancada não saiu no gesto');
    assert.equal(await play(() => document.querySelector('#tcArmas .tcArma[data-slot="4"] small').textContent), 'PLASMA');
  });

  /* REESCRITO: este caso exigia que o #slots VOLTASSE à tela na pausa. Era efeito de
     o #touchUI sair, não desejo: com o HUD novo a lista de teclas "1 FUZIL 2
     ESCOPETA" aparecia no topo da pausa e em cima da tela de morte. Agora a
     exigência é a tela limpa. */
  it('dado o jogo PAUSADO, então nada do arsenal fica na tela nem troca a arma', async () => {
    await play(() => window.__game.switchWeapon(0)); await sleep(60);
    await d.tap(1, cartao.x, cartao.y); await sleep(60);
    const r = await play(() => {
      const G = window.__game, T = window.TELA;
      G.setPaused(true);
      const chip = document.querySelector('#tcArmas .tcArma[data-slot="1"]');
      const o = { pointerId: 470, pointerType: 'touch', clientX: 1, clientY: 1, bubbles: true, cancelable: true };
      chip.dispatchEvent(new PointerEvent('pointerdown', o)); chip.dispatchEvent(new PointerEvent('pointerup', o));
      return { arma: G.arsenal.indexOf(G.gun), leque: document.documentElement.classList.contains('leque'),
        vistos: ['slots', 'tcArmas', 'ammoWrap'].filter(i => T.visivel(document.getElementById(i))) };
    });
    assert.equal(r.arma, 0, 'tocar a arma com o jogo pausado trocou de arma');
    assert.equal(r.leque, false, 'pausar não fechou o leque');
    assert.deepEqual(r.vistos, [], `por cima da pausa: ${r.vistos}`);
    await play(() => document.getElementById('overlay').click()); await sleep(200);
    assert.equal(await play(() => window.__game.state.paused), false, 'cenário inválido: não retomou');
    assert.equal(await play(() => window.TELA.visivel(document.getElementById('tcArmas'))), false, 'o leque voltou aberto da pausa');
  });

  it('dado o celular, então nenhum erro de página apareceu', () => {
    assert.deepEqual(h.pageErrors, [], `erros de página: ${h.pageErrors.join(' | ')}`);
  });
});
