//# allFunctionsCalledOnLoad
/* ================================================================
   O POSTO DE GASOLINA da pista (js/paradas.js desenha; aqui ele funciona).

   - CONSERTAR NA BOMBA, segurando USAR (só no solo): a pé, ao lado de uma
     bomba inteira, com um carro da frota danificado parado junto dela. O
     alvo entra no aviso de js/interact.js como os outros (escolhido pelo
     olhar quando o carro também convida), com a barra de segurar. Este jogo
     não tem combustível: "abastecer" é o mesmo serviço, e a mensagem diz.
   - ABASTECER AO VOLANTE, no solo e na partida online: é só parar ao lado da
     bomba. Em TANQUE.ENCHE_S (js/veiculo-vida.js) o carro sai inteiro e com o
     motor mais forte por um minuto. Online quem devolve a vida é o servidor.
   - O FRENTISTA (js/frentista.js, só no solo): quem para ao volante o chama (`frentista().chamar`); com o bico na mão dele
     (ou completando, se chegou depois) o motor forte dura o dobro, e a fala de cheio é dele. Sem ele, tudo como sempre foi.
   - O LAVA-RÁPIDO molha quem passa por dentro dele de carro, e tira o barro (js/barro.js).
   - A BOMBA EXPLODE UMA VEZ: explosão de granada ou foguete perto dela tira
     a vida dela; em zero, ela estoura (`Grenades.explode(p, 'POSTO')`, a curva
     dela em js/explosivo.js) e não serve mais. A regra (vida, reta) é a de
     js/veiculo-vida.js `BOMBA`.
     A explosão dela pega a vizinha — a cadeia é de propósito.
     A BALA do jogador também tira vida dela (`bala`, o ponto em que o tiro
     parou na parede: o hitscan, a balística e o foguete, que explode). A
     estourada fica queimada (as cores dela na malha das construções, só o
     trecho dela sobe) e solta fumaça por FUMACA_S (partícula, nenhuma luz).
   - ONLINE A BOMBA É DO SERVIDOR (server.js `estourarBomba`), como a vida do carro: a bala e o estilhaço
     daqui só se REPORTAM (`Veiculos.rede.bombaBala`/`bombaExplosao`), e ela estoura para todos quando ele
     diz (`aplicarEstouro`), com a fumaça e a queima; quem entra no meio as recebe no `init` (`aplicarLista`).
     Antes ela estourava só na tela de quem jogou a granada, e por isso virou enfeite intocável online.
   - A LOJA TEM ITENS: três, nas prateleiras, de sorteio PRÓPRIO (semente do
     mundo com sal, nunca o Math.random do worldgen), postos de novo a cada
     JOGAR DE NOVO.
   Nenhuma luz nova, nenhuma malha nova (o desenho é o de js/paradas.js).
   ================================================================ */
import { mulberry32 } from './paredes.js';
import { TANQUE, bombaAoLado, BOMBA as REGRA, danoNaBomba } from './veiculo-vida.js';
import { LAVA } from './paradas.js';

export const POSTO = Object.freeze({
  ALCANCE_M: 2.2,      // o pé até o centro da bomba
  CARRO_ATE_M: 7,      // o centro do carro até a bomba (as duas ilhas têm a pista entre elas)
  SEGURAR_S: 3,        // [INFERÊNCIA] o tempo de um "segure para usar" longo (o baú de guardar é 0,6)
  VIDA_BOMBA: REGRA.VIDA,   // um foguete perto (o dobro da granada: o foguete é a carga pesada) ou duas granadas perto
  FOGUETE: REGRA.FOGUETE,
  RAIO_M: REGRA.RAIO_M,     // até onde a explosão alheia fere a bomba
  SAL: 0x9057,
  FUMACA_S: 20,
  FUMACA_CADA_S: 0.12,
});
/* a bomba desenhada (js/paradas.js, MONTAR.posto): meia largura e meia funda na frente 'S', e a altura */
const BOMBA = REGRA;
const QUEIMADO = [0.09, 0.075, 0.065];
const ITENS = ['med', 'ammo', 'meat'];

/* o que a loja tem, pela semente: [{ x, z, tipo }] — sorteio próprio, não toca o Math.random */
export function itensDaLoja(lugar, worldSeed) {
  const r = mulberry32(((Number(worldSeed) >>> 0) ^ POSTO.SAL) >>> 0);
  return (lugar.prateleiras || []).map(p => ({ x: p.x, z: p.z, tipo: ITENS[Math.floor(r() * ITENS.length)] }));
}
/* quanto a explosão (`dano` máximo no centro, raio `raio`) tira de uma bomba a `d` m (js/veiculo-vida.js) */
export { danoNaBomba };

/* deps: { lugar (o posto de paradasDe), worldSeed, Veiculos, Car, state, Pickups, getGrenades, avisar, solo (), vetor (),
   malha () (a malha 'estruturas', onde a bomba está desenhada), FX, agora () em segundos } */
export function criarPosto(deps) {
  const { lugar, worldSeed, Veiculos, Car, state, Pickups, getGrenades = () => null, avisar = () => {}, calar = () => {}, solo = () => true, vetor = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }) } = deps;
  const { malha = () => null, FX = null, agora = () => performance.now() / 1000, frentista = () => null } = deps;
  /* online: a sala está no ar e a rede dos veículos sabe levar a bomba ao servidor (br-game.js) */
  const rede = () => (!solo() && Veiculos && Veiculos.rede && Veiculos.rede.bombaBala ? Veiculos.rede : null);
  const bombas = (lugar && lugar.bombas ? lugar.bombas : []).map(b => ({ x: b.x, y: lugar.y, z: b.z, vida: POSTO.VIDA_BOMBA, estourou: false, fumacaAte: 0, proxima: 0, cores: null }));
  const deLado = lugar && (lugar.frente === 'L' || lugar.frente === 'O'), MX = deLado ? BOMBA.MEIA_Z : BOMBA.MEIA_X, MZ = deLado ? BOMBA.MEIA_X : BOMBA.MEIA_Z;
  const _fp = vetor(), _fv = vetor();
  let porItens = true, alvo = null;
  const acao = {
    txt: '', segurar: POSTO.SEGURAR_S, leitura: false,
    fn() {
      if (!alvo || !alvo.inteiro) return;
      Veiculos.aplicarVida(alvo.id, alvo.vidaMax);
      alvo.avisou = 0;
      avisar(`${nomeDe(alvo)} consertado e abastecido`, 1600);
    },
    toque() { avisar('Segure para consertar', 1200); },
  };
  const nomeDe = it => (it.ref && it.ref.cfg && it.ref.cfg.name) || 'Carro';

  /* a bomba ao lado de quem está a pé, e o carro danificado junto dela (o mais ferido) */
  function servico(P) {
    if (!solo() || state.driving || state.flying || !bombas.length) return null;
    let b = null;
    for (const q of bombas) if (!q.estourou && Math.hypot(P.x - q.x, P.z - q.z) < POSTO.ALCANCE_M && Math.abs(P.y - q.y) < 2) { b = q; break; }
    if (!b) return null;
    let it = null;
    for (const c of Veiculos.itens) {
      if (!c.inteiro || c.tipo === 'heli' || c.vida >= c.vidaMax || !Car.vehicles.includes(c.ref)) continue;
      if (Math.hypot(c.pose.x - b.x, c.pose.z - b.z) > POSTO.CARRO_ATE_M || Math.abs(c.pose.y - b.y) > 2.5) continue;   // o de cima da cobertura não
      if (!it || c.vida / c.vidaMax < it.vida / it.vidaMax) it = c;
    }
    if (!it) return null;
    alvo = it;
    acao.txt = `SEGURE: CONSERTAR ${nomeDe(it)}`;
    return { bomba: b, acao };
  }
  /* uma explosão no mundo (js/veiculos.js `explosao` chama para cada uma). Online só a do próprio jogador chega aqui
     (granada e foguete DELE: a dos outros é só o espetáculo), e ela vai ao servidor, que desconta e estoura */
  function explosao(p, raio, dano, kind = 'GRANADA') {
    const R = rede();
    if (!R && !solo()) return;
    for (const [i, b] of bombas.entries()) {
      if (b.estourou) continue;
      const d = Math.hypot(p.x - b.x, p.y - (b.y + BOMBA.CENTRO_Y), p.z - b.z), tira = danoNaBomba(d, raio, dano);
      if (tira <= 0) continue;
      if (R) { if (kind === 'GRANADA' || kind === 'BAZUCA') R.bombaExplosao(i, tira, kind, p); continue; }
      b.vida -= tira * (kind === 'BAZUCA' ? POSTO.FOGUETE : 1);
      if (b.vida <= 0) estourar(b);
    }
  }
  /* o tiro do jogador parou em `p` com `dano` (`arma`: o código do projétil ou a arma da mão): se foi numa bomba
     inteira, ela leva; online, o servidor */
  function bala(p, dano, arma) {
    const R = rede();
    if (!R && !solo()) return false;
    for (const [i, b] of bombas.entries()) {
      if (b.estourou || Math.abs(p.x - b.x) > MX + 0.03 || Math.abs(p.z - b.z) > MZ + 0.03 || p.y < b.y + BOMBA.Y0 - 0.03 || p.y > b.y + BOMBA.Y1 + 0.03) continue;
      if (R) { R.bombaBala(i, dano, arma); return true; }
      b.vida -= dano;
      if (b.vida <= 0) estourar(b);
      return true;
    }
    return false;
  }
  /* as cores da bomba na malha das construções: queimada (`sim`) ou de volta. Só o trecho dela sobe */
  function pintar(b, sim) {
    const m = malha(), g = m && m.geometry;
    if (!g || !g.attributes.color) return;
    const pos = g.attributes.position, cor = g.attributes.color;
    if (!b.cores) {
      const ids = [];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (Math.abs(x - b.x) <= MX + 0.1 && Math.abs(z - b.z) <= MZ + 0.1 && y >= b.y + BOMBA.Y0 - 0.01 && y <= b.y + BOMBA.Y1 + 0.01) ids.push(i);
      }
      b.cores = { ids, antes: ids.map(i => [cor.getX(i), cor.getY(i), cor.getZ(i)]) };
    }
    const { ids, antes } = b.cores;
    if (!ids.length) return;
    ids.forEach((i, k) => cor.setXYZ(i, ...(sim ? QUEIMADO : antes[k])));
    if (cor.addUpdateRange) { cor.clearUpdateRanges(); cor.addUpdateRange(ids[0] * 3, (ids[ids.length - 1] - ids[0] + 1) * 3); }
    cor.needsUpdate = true;
  }
  function estourar(b) {
    b.estourou = true; b.vida = 0;
    const G = getGrenades();
    if (G && G.explode) G.explode(vetor().set(b.x, b.y + BOMBA.CENTRO_Y, b.z), 'POSTO');   // vetor novo: a explosão guarda o ponto
    pintar(b, true);
    b.fumacaAte = agora() + POSTO.FUMACA_S; b.proxima = 0;
  }
  /* ONLINE: o servidor disse que a bomba `i` estourou há `haS` segundos. O dano em jogador e veículo é dele; aqui, a
     queima, a fumaça que falta, (com `fx`) o clarão e o estrondo e, com `causa` (o estouro de AGORA, não o do
     `init`), o dano em quem só existe nesta tela: bicho, inimigo e chefe (`ferirLocais`, js/grenades.js) */
  function aplicarEstouro(i, haS = 0, fx = true, causa = null) {
    const b = bombas[i];
    if (!b || b.estourou) return;
    b.estourou = true; b.vida = 0;
    const G = getGrenades();
    if (fx && G && G.explodeFx) G.explodeFx(vetor().set(b.x, b.y + BOMBA.CENTRO_Y, b.z));
    if (causa && G && G.ferirLocais) G.ferirLocais(vetor().set(b.x, b.y + BOMBA.CENTRO_Y, b.z), 'POSTO', null, causa);
    pintar(b, true);
    b.fumacaAte = agora() + POSTO.FUMACA_S - Math.max(0, +haS || 0); b.proxima = 0;
  }
  /* o `init` de quem entra no meio: [{ b, estourou, haS }] */
  function aplicarLista(lista) {
    for (const e of Array.isArray(lista) ? lista : []) if (e && e.estourou) aplicarEstouro(e.b, e.haS, false);
  }
  function fumacar() {
    if (!FX) return;
    const t = agora();
    for (const b of bombas) {
      if (!(b.fumacaAte > t) || t < b.proxima) continue;
      b.proxima = t + POSTO.FUMACA_CADA_S;
      const a = (b.giro = (b.giro || 0) + 2.39996), fim = (b.fumacaAte - t) / POSTO.FUMACA_S;   // ângulo de ouro: sem Math.random
      _fp.set(b.x + Math.cos(a) * 0.18, b.y + BOMBA.Y1, b.z + Math.sin(a) * 0.18);
      _fv.set(Math.cos(a) * 0.35, 1.3 + 0.6 * fim, Math.sin(a) * 0.35);
      FX.spawnParticle(_fp, _fv, 0x2f2c29, 0.7 + 0.5 * fim, 2.4, -1);
    }
  }
  /* parado ao lado da bomba, com o motorista dentro. Só enche se falta alguma coisa. "Parado" é o do servidor
     (server.js `abastecer`): o tempo DENTRO de FOLGA_M de onde parou (`ancora`). Só pela velocidade, quem arrastava
     o carro a menos de PARADO_MS ouvia "Tanque cheio", e o servidor recusava calado.
     ONLINE "Tanque cheio" (e a força do motor) só vem com o SIM do servidor (`responder`): recusado, a tela dizia que
     encheu e a vida não voltava (medido: a rede voltando de uma queda manda o pedido antes da pose). `espera`: pede
     de novo em ESPERA_S; `semResposta`: conta de novo; o resto diz por que não encheu, uma vez por parada */
  const ENCHENDO = 'Abastecendo… fique parado', VEM = 'Abastecendo · o frentista vem', SEM_RESPOSTA = 'Sem resposta do servidor: fique parado', ESPERA_S = 0.5;
  const ESTOURADA = 'Bomba estourada: não abastece';
  let cheio = 0, vidaAntes = 0, noBico = null, pedido = 0, pedidos = 0, disseEstourada = false;
  const ancora = { x: 0, z: 0 };
  function encheu(v) {
    const f = solo() && frentista(), dele = !!f && f.encheu(v);
    v.turbo = TANQUE.DURA_S * (dele ? 2 : 1);
    avisar(dele ? 'Frentista: tanque cheio · motor forte por 2 min' : 'Tanque cheio: motor mais forte por 1 min', 2200);
    if (deps.som) deps.som();
  }
  function resposta(n, v, r) {
    if (r && r.ok) { if (noBico === v) { pedido = 0; cheio = -1; } if (state.driving && Car.atual === v) encheu(v); return; }
    if (n !== pedido || noBico !== v) return;    // já saiu da bomba, ou começou de novo
    pedido = 0;
    const motivo = r && r.motivo;
    if (motivo === 'espera') { cheio = TANQUE.ENCHE_S - ESPERA_S; avisar(ENCHENDO, 1000); return; }
    if (motivo === 'semResposta') { cheio = 0; avisar(SEM_RESPOSTA, TANQUE.ENCHE_S * 1000); return; }
    cheio = -1;
    avisar(motivo === 'longe' ? 'Encoste na bomba para abastecer' : motivo === 'estourada' ? ESTOURADA : 'A bomba não atendeu este carro', 2200);
  }
  function abastecer(dt) {
    const v = state.driving && !state.paused ? Car.atual : null, it = v && Veiculos.itens.find(i => i.ref === v);
    const parado = it && it.inteiro && Car.speedKmh() < TANQUE.PARADO_MS * 3.6, b = parado && bombaAoLado(bombas, v.group.position, it.tipo);
    if (!b) {
      if (noBico && cheio >= 0) { calar(ENCHENDO); calar(VEM); calar(SEM_RESPOSTA); }   // saiu antes: "fique parado" não fica na tela
      noBico = null; cheio = 0; pedido = 0;
      // parado na estourada (ou ela estourou com ele ali): a tela diz por que não enche, uma vez por parada
      const morta = parado && bombaAoLado(bombas, v.group.position, it.tipo, true);
      if (morta && !disseEstourada) avisar(ESTOURADA, 2200);
      disseEstourada = !!morta;
      return;
    }
    disseEstourada = false;
    if (noBico !== v) {
      if (it.vida >= it.vidaMax && (v.turbo || 0) > TANQUE.DURA_S / 2) return;
      noBico = v; cheio = 0; pedido = 0; vidaAntes = it.vida; ancora.x = v.group.position.x; ancora.z = v.group.position.z;
      const f = solo() && frentista();
      avisar(f && f.chamar(v, b) ? VEM : ENCHENDO, TANQUE.ENCHE_S * 1000);
    }
    if (cheio < 0) return;                       // já encheu nesta parada
    const p = v.group.position;
    if (Math.hypot(p.x - ancora.x, p.z - ancora.z) > TANQUE.FOLGA_M) { ancora.x = p.x; ancora.z = p.z; cheio = 0; pedido = 0; avisar(ENCHENDO, TANQUE.ENCHE_S * 1000); }   // andou: recomeça
    if (it.vida < vidaAntes) { cheio = 0; pedido = 0; }   // apanhou: recomeça
    vidaAntes = it.vida;
    if (pedido || (cheio += dt) < TANQUE.ENCHE_S) return;
    if (solo()) { cheio = -1; Veiculos.aplicarVida(it.id, it.vidaMax); encheu(v); return; }
    if (!Veiculos.rede || !Veiculos.rede.abastecer) return;
    const n = pedido = ++pedidos;
    Veiculos.rede.abastecer(it, r => resposta(n, v, r));
  }
  /* a água do lava-rápido: gotas dos canos, só com o carro de quem joga lá dentro */
  let gotas = 0;
  function noLava(p) {
    if (!lugar || !lugar.lava) return false;
    const L = lugar.lava, ax = Math.abs(p.x - L.x), az = Math.abs(p.z - L.z);
    return (deLado ? az : ax) <= LAVA.MEIA && (deLado ? ax : az) <= LAVA.FUNDO + 1 && Math.abs(p.y - lugar.y) <= 2.5;
  }
  function lavar(dt) {
    if (!FX || !state.driving || state.paused || !noLava(Car.atual.group.position)) return;
    const L = lugar.lava;
    for (gotas += dt * 90; gotas >= 1; gotas--) {
      const a = (lavar.k = (lavar.k || 0) + 2.39996), u = Math.cos(a) * (LAVA.MEIA - 0.4), w = Math.sin(a * 1.7) * 1.6;   // ângulo de ouro: sem Math.random
      _fp.set(L.x + (deLado ? w : u), lugar.y + LAVA.ALTO - 0.2, L.z + (deLado ? u : w));
      _fv.set(Math.cos(a) * 0.8, -5, Math.sin(a) * 0.8);
      FX.spawnParticle(_fp, _fv, 0xcfe8f5, 0.09, 0.55, 9);
    }
  }
  function update(dt = 0) {
    fumacar(); abastecer(dt); lavar(dt);
    if (porItens && solo() && Pickups && lugar) {
      porItens = false;
      for (const i of itensDaLoja(lugar, worldSeed)) Pickups.spawn({ x: i.x, y: lugar.y, z: i.z }, i.tipo);
    }
  }
  /* JOGAR DE NOVO: bombas inteiras e a loja cheia (no quadro seguinte: o recomeço dos itens limpa o chão depois deste) */
  function recomecar() {
    for (const b of bombas) { if (b.estourou) pintar(b, false); b.vida = POSTO.VIDA_BOMBA; b.estourou = false; b.fumacaAte = 0; }
    porItens = true; alvo = null;
  }
  return { bombas, servico, explosao, bala, aplicarEstouro, aplicarLista, noLava, update, recomecar, get noBico() { return noBico; } };
}
