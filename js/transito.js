//# allFunctionsCalledOnLoad
/* ================================================================
   O TRÂNSITO DA ESTRADA (só no solo). Não há carro novo: quem anda são os das
   paradas (js/paradas.js, `vaga`), enquanto ninguém olha para a vaga deles, com a
   MESMA física de quem joga (js/fisicacarro.js) e o motorista que já se
   desenha nos carros dos outros (js/xr/xrveiculo.js).

   O carro nasce na pista fora da vista, a 150–280 m, vindo ao
   encontro do jogador, e volta para a vaga quando fica longe e ninguém vê.
   Anda na mão direita, tira o pé na curva, para atrás do que estiver na faixa
   e buzina se for o jogador. Tiro perto ou lataria furada: acelera. Capotou,
   afogou ou pegou fogo: o motorista desce e corre. Parado, dá para tomar o
   carro, e ele também desce. Batida forte, faixa fechada, tiro no pneu, no motor
   ou no vidro e arma apontada o fazem PARAR (`parar`), e o que ele faz ao descer
   é de js/confronto.js (foge, se rende, xinga ou desce armado).
   ================================================================ */
import { deixaSe } from './racha.js';
import { sorteador } from './mente.js';
import { MOLHADO } from './pisos.js';
import { MOTORISTAS } from './motoristas.js';
import { GUINCHO } from './guincho.js';
import { GUARDA, moveisDe } from './paradas.js';

const PARA = MOTORISTAS.PARA;

export const TRANSITO = Object.freeze({
  CARROS: 2, ESPERA_S: [9, 20], PRIMEIRO_S: 12,
  LADO: 1.9,                       // centro da faixa, do eixo (m)
  NASCE_M: [150, 280], PERTO_DA_PISTA: 150, SOME_M: 240, LONGE_M: 600,
  /* quem dirige (acima de RUMO_MS pela pista): o carro nasce adiante, a tantos m pela pista e a mais de ALEM_PERTO em linha reta,
     onde a névoa (210 a 420 m) já o cobre quase todo. LONGE_M passa do fim de ALEM_M, senão ele volta para a vaga ao nascer */
  ALEM_M: [430, 560], ALEM_PERTO: 400, RUMO_MS: 8,
  VEL: { normal: 13, sport: 17, truck: 12 }, PRESSA: 1.6, PRESSA_S: 9,
  CURVA: 3.2, FREIA: 4, ATE: 45, PARA_A: 5.5,   // m/s² de lado e de freio; quanto olha à frente; onde para
  CHUVA_MS: 11,                    // m/s do jogador: daqui para cima, na chuva, quem chama para o racha nasce adiante
  LIDER: 9,                        // m/s²: o freio que quem corre supõe no carro da frente (o dele é o do racha, 6)
  OUVE_M: 45, TOMA_MS: 3, BLOQUEIO_M: 30, ENCOSTA: 4.1,
  /* encostado AO LADO do guard-rail (GUARDA.LADO, lâmina de 9 cm), e de GUARDA_M antes dele, o lado de fora da lataria fica
     FOLGA_GUARDA m antes: o caminhão em 4,8 m tinha 1 cm de folga, batia de frente na ponta dele e parava atravessado (8 de 9
     trechos). Onde não há guard-rail ele vai até onde der: encostando menos na pista toda, quem vinha na contramão batia em 13
     carros em 8 voltas (5 de frente), e assim em 1 */
  FOLGA_GUARDA: 0.6, GUARDA_M: 40,
  /* quem leva a BATIDA andando (acima de ANDA_MS) encosta antes, em ENCOSTA_S no mínimo: parando na hora, ela o deixava
     atravessado onde estava (na frente da oficina, 7 de 7). Só a batida: com o tiro no vidro também, ele parava a 23–40 m de
     quem atirou, e o armado desistia sem dar um tiro em 3 de 9 */
  ANDA_MS: 3, ENCOSTA_S: 4.5,
  /* e não desce enquanto encosta: só quando chega ao acostamento alinhado (menos de ALINHA graus da pista), quando o prazo acaba ou
     quando fica TRAVA_S sem sair do lugar (o carro do jogador na frente). A batida que o pára na hora conta o que ele andava ANTES
     dela: pela velocidade de depois, a de frente a 14 m/s dava "parado" e ele descia ali, torto. Medido em 215ceaa com 18 batidas fortes
     do carro do jogador (de frente, de lado e na traseira, nos dois sentidos da pista): 15 o deixavam na faixa ou mais de 10° torto,
     descendo a 0,6–1,6 s da batida. Com o que vem abaixo, 2 de 18 (test/carro-largado) */
  ALINHA: 8, TRAVA_S: 1.5,
  /* com o carro do jogador colado na frente (a batida de frente deixa os dois bico com bico), dá ré devagar (até RE_BATIDA_MS, por
     RE_BATIDA_S ou RE_BATIDA_M), virando o bico para o acostamento, até duas vezes, e cada ré dá RE_BATIDA_S a mais ao prazo. Passa
     rente a quem ficou na pista (FOLGA_ENCOSTA do meio da faixa, não os 2,2 de quem anda), que é o que há bico com bico. Com a ré do
     `preso`, no talo, ele chegava a 8 m/s para trás e cruzava a pista. E quem a batida jogou para a outra mão encosta na de lá, em
     vez de cruzar a pista de volta; e encostando ele vai para o acostamento dele, não para o do desvio de quem vem na contramão (o
     carro do jogador que acabou de bater conta como tal, e o puxava de volta para a outra mão) */
  RE_BATIDA: 2, RE_BATIDA_S: 1.8, RE_BATIDA_M: 3.5, RE_BATIDA_MS: 2, FOLGA_ENCOSTA: 1.7,
  /* e quem encosta vai a ENCOSTA_MS mirando PERTO_ENCOSTA m adiante (quem anda, 7): a 2,5 m/s, mirando longe, ele chegava ao
     acostamento devagar demais (o que falta caía pela metade a cada 2,5 s) e o prazo acabava a 0,6–1 m dele, em 4 de 5 batidas de lado */
  ENCOSTA_MS: 4, PERTO_ENCOSTA: 3.5,
  /* já a PASSOU_M para fora da linha de encostar, para ali, torto mesmo: a batida que o deixa atravessado o fazia procurar o
     alinhamento acelerando para fora da pista, até 25 m do eixo (8 de 27 batidas de lado e de quina) */
  PASSOU_M: 1,
  /* o carro que o motorista largou volta para a vaga depois de LARGADO_S, pela regra do guincho (js/guincho.js: longe do
     jogador, fora da vista, a vaga livre). Antes ficava onde parou para sempre. E volta INTEIRO, como o destruído do
     guincho (`consertar`): com o estrago, a vaga não o soltava mais (`livre` pede vida cheia) e era um carro a menos */
  LARGADO_S: 30, CONFERE_S: 1,
  /* s parado fora do posto até o pisca-alerta (`v.alerta`, js/car.js): quem só freou, ou parou e já seguiu, não acende; e
     quem ultrapassa apaga e dá a seta. "em imobilizações ou situações de emergência" (CTB, art. 40, V) */
  ALERTA_S: 2, ALERTA_MS: 0.6,
  /* carro parado na faixa: espera, buzina, dá ré e passa por fora: pela beira, se cabe, ou pela outra faixa, livre até LIVRE_M */
  PASSA_S: 6, LIVRE_M: 130, RE_M: 7, SAI_MS: 3, PASSA_MS: 7, AO_LADO: 3.3, BEIRA: 3.7,
  /* o jogador ao volante vindo de frente no corredor dele: de quantos m, a mais de quantos m/s, a quanto do meio da faixa; e por quantos s fica encostado */
  CONTRA_M: 110, CONTRA_MS: 3, CONTRA_FOLGA: 2.6, DESVIO_S: 1.5,
  /* metade para no posto da mão deles: vê a VE_M, sai da faixa a SAI_M da bomba, enche e volta quando não vem ninguém */
  POSTO: Object.freeze({ VE_M: [55, 95], SAI_M: 36, SETA_M: 75, MS: 5.5, ENCHE_S: 8, VEM_M: 45, DESISTE_S: 8 }),
});
const T = TRANSITO, COS_ALINHA = Math.cos(T.ALINHA * Math.PI / 180);
/* o centro do carro encostado, do eixo: o caminhão mais para fora, e ao lado do guard-rail só até onde ele deixa */
export const encostaDe = (cfg, guarda) => Math.min(T.ENCOSTA + (cfg.engine === 'truck' ? 0.7 : 0), guarda ? GUARDA.LADO - 0.09 - cfg.half[2] - T.FOLGA_GUARDA : Infinity);
/* de 4 em 4 m do circuito, e por lado: há guard-rail dali a GUARDA_M m, no rumo de quem tem aquele lado à direita? */
export function guardasDe(E, heightAt) {
  const n = Math.ceil(E.comprimento / 4), de = { 1: new Uint8Array(n), '-1': new Uint8Array(n) };
  for (const g of moveisDe(E, heightAt).corpos) {
    if (!g.guarda) continue;
    const q = E.em(g.x, g.z); if (!q || q.via !== 0) continue;
    const a = E.pontoEm(q.s), l = -(g.x - a.x) * a.tz + (g.z - a.z) * a.tx > 0 ? 1 : -1;
    for (let m = -T.GUARDA_M; m <= g.hx + 6; m += 2) de[l][Math.floor(((q.s + m * l) % E.comprimento + E.comprimento) % E.comprimento / 4) % n] = 1;
  }
  return (s, lado) => de[lado < 0 ? -1 : 1][Math.floor((s % E.comprimento + E.comprimento) % E.comprimento / 4) % n] === 1;
}

/* onde (x, z) cai no CIRCUITO, a partir de um palpite `s`. O `Estrada.em` devolve a via mais perto,
   e no entroncamento ela é o ramal: o carro virava para lá por um instante */
export function projetar(E, s, x, z, out) {
  let a;
  for (let i = 0; i < 4; i++) { a = E.pontoEm(s); const d = (x - a.x) * a.tx + (z - a.z) * a.tz; s += d; if (Math.abs(d) < 0.05) break; }
  a = E.pontoEm(s);
  out.s = s; out.lado = -(x - a.x) * a.tz + (z - a.z) * a.tx; out.d = Math.hypot(x - a.x, z - a.z);
  return out;
}
/* A conta de quem guia, sem three nem física. `q`: `projetar` do carro; `dir`: 1 ou -1 no
   eixo; `fx, fz`: a frente do carro; `livre`: metros até o que está na faixa.
   Devolve pedal e volante nas unidades de js/car.js (+ vira à esquerda) */
export function guiar(E, q, dir, x, z, fx, fz, vel, cruzeiro, livre, out, curva = T.CURVA, freia = T.FREIA, ate = T.ATE) {
  const a = E.pontoEm(q.s + dir * ((q.perto || 7) + vel * 0.75)), l = (q.faixa || T.LADO) + (q.acerto || 0), ax = a.x - a.tz * dir * l - x, az = a.z + a.tx * dir * l - z;
  const erro = Math.atan2(fx * az - fz * ax, fx * ax + fz * az);
  let alvo = cruzeiro;
  for (let d = 0; d <= ate; d += 9) { const k = Math.abs(E.pontoEm(q.s + dir * d).curva); alvo = Math.min(alvo, Math.sqrt(curva / Math.max(k, 1e-4) + 2 * freia * 0.5 * d)); }
  if (livre < ate) alvo = Math.min(alvo, Math.sqrt(2 * freia * Math.max(0, livre - T.PARA_A)));
  if (Math.abs(erro) > 0.5) alvo = Math.min(alvo, 6);
  out.para = alvo < 0.6;
  out.gas = out.para ? (vel > 1.5 ? -1 : 0) : Math.max(vel > 2 ? -1 : 0, Math.min(1, (alvo - vel) * 0.6));
  out.mao = out.para && vel < 1.5;
  out.esterco = Math.max(-1, Math.min(1, -erro * 2.4));
  return out;
}
const _o = { s: 0, lado: 0, d: 0 };
/* quantos metros à frente, na MESMA faixa, está (x, z)? Infinity se não está no caminho */
export function naFrente(E, q, dir, x, z, folga, ate = T.ATE + 10) {
  const a = E.pontoEm(q.s), o = projetar(E, q.s + (x - a.x) * a.tx + (z - a.z) * a.tz, x, z, _o), d = (o.s - q.s) * dir;
  return d > 0.5 && d < ate && o.d < 12 && Math.abs(o.lado * dir - (q.faixa || T.LADO)) < folga ? d : Infinity;
}

/* a seta que o carro dá: 1 direita, -1 esquerda (a mão dele é a da direita) */
export const setaDe = (c, bomba = Infinity) => (c.posto === 1 ? (bomba < T.POSTO.SETA_M ? 1 : 0) : c.posto === 2 ? (c.enche < 2 ? -1 : 0) : c.posto === 3 ? -1
  : c.passa ? (c.passa < T.LADO ? -1 : 1) : c.volta);

/* por onde passar um carro parado a `l` do eixo (+ é a mão de quem passa): à direita dele se cabe no asfalto, senão pela outra
   faixa. A direita primeiro: com o carro parado no meio, quem vinha dos dois lados saía para o mesmo */
export const desvioDe = l => (l + T.AO_LADO <= T.BEIRA ? Math.max(T.LADO, l + T.AO_LADO) : Math.min(-T.LADO, l - T.AO_LADO));

/* onde a fila das bombas mais perto da pista pede que o carro pare: { s, lado, dir }, `lado` na mão de quem vai por `dir`.
   É a última ilha no sentido dele, para caber a saída da faixa depois da placa dos preços */
export function vagaDaBomba(E, bombas, folga = 3.6) {
  if (!bombas || !bombas.length) return null;
  const l = bombas.map(b => projetar(E, E.em(b.x, b.z).s, b.x, b.z, {})), dir = Math.sign(l[0].lado), perto = Math.min(...l.map(q => Math.abs(q.lado)));
  const fila = l.filter(q => Math.abs(q.lado) < perto + 1).sort((a, b) => (b.s - a.s) * dir);
  return { s: fila[0].s - dir * 1.5, lado: perto - folga, dir };
}

/* deps: vagas = os carros das paradas; posto = vagaDaBomba(...), ou null; serve() = o posto atende (bombas inteiras, ninguém armado nele); visto(x, y, z) = o jogador vê o ponto?; gente() = as listas de
   quem anda a pé e não deve ser atropelado; comboio() = os caminhões dos eventos; barreira() = a madeira do bloqueio; ocupada() = evento NA ESTRADA (com qualquer um, ninguém ultrapassava);
   descer(x, z, deX, deZ) = o motorista a pé (js/civis.js); consertar(v) = a vida cheia de novo (o largado que volta para a vaga) */
export function criarTransito({ Car, vagas, Estrada: E, heightAt, player, state, SFX, visto, gente = () => [], comboio = () => [], barreira = () => null, ocupada = () => false,
  vidaDe = () => 1, consertar = () => {}, lastShotInfo = null, descer = () => {}, posto = null, serve = () => true, ativo = () => true, molhado = () => 0, semente = 1 }) {
  const sorte = sorteador(semente), rodando = [], ocupados = new Set(), casas = new Map(), largados = [], temGuarda = guardasDe(E, heightAt);
  let proximo = T.PRIMEIRO_S, relogio = 0, ligado = true, confere = 0;
  const f = { x: 1, z: 0, cima: 1 };
  function frente(b) {
    const q = b.quaternion; f.x = 1 - 2 * (q.y * q.y + q.z * q.z); f.z = 2 * (q.x * q.z - q.w * q.y); f.cima = 1 - 2 * (q.x * q.x + q.z * q.z);
    const n = Math.hypot(f.x, f.z) || 1; f.x /= n; f.z /= n;
    return f;
  }
  const plano = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  function pose(v, x, y, z, qy, qw, vx = 0, vz = 0) {
    Car.wake(v);
    const b = v.chassisBody;
    b.position.set(x, y, z); b.quaternion.set(0, qy, 0, qw); b.velocity.set(vx, 0, vz); b.angularVelocity.set(0, 0, 0);
    b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
    v.steerCur = 0; v.alerta = false;
  }
  function soltar(c) {
    const i = rodando.indexOf(c); if (i >= 0) rodando.splice(i, 1);
    ocupados.delete(Car.vehicles.indexOf(c.v)); c.v.piloto = null;
  }
  function recolher(c) {
    const h = casas.get(c.v); soltar(c);
    if (!c.v.destruido) pose(c.v, h.x, h.y, h.z, h.qy, h.qw);
  }
  /* o carro fica onde está, sem ninguém, com o pisca-alerta (menos no fundo do lago); o motorista desce do lado de quem dirige */
  function largar(c, corre = true, motivo = null) {
    const b = c.v.chassisBody; frente(b); soltar(c); c.v.alerta = !c.v.afogado;
    if (!largados.some(l => l.v === c.v)) largados.push({ v: c.v, em: relogio });
    if (corre) descer(b.position.x + f.z * 1.9, b.position.y, b.position.z - f.x * 1.9, player.pos.x, player.pos.z, c.v, motivo, c);
  }
  /* o carro largado volta para a vaga quando ninguém vê nem um lugar nem o outro. Sai da lista quem o jogador dirigiu, quem o
     trânsito tomou de novo, e o destruído e o afogado (esses são do guincho) */
  function devolverLargados() {
    for (let i = largados.length - 1; i >= 0; i--) {
      const { v, em } = largados[i], h = casas.get(v);
      if (!h || v.destruido || v.afogado || v.piloto || v === Car.atual) { largados.splice(i, 1); continue; }
      if (relogio - em < T.LARGADO_S) continue;
      const p = v.chassisBody.position;
      if (plano(p, player.pos) < GUINCHO.LONGE_M || plano(h, player.pos) < GUINCHO.LONGE_M || visto(p.x, p.y + 0.8, p.z) || visto(h.x, h.y + 0.6, h.z)) continue;
      if (Car.vehicles.some(o => o !== v && !o.destruido && plano(o.chassisBody.position, h) < GUINCHO.VAGA_M)) continue;
      pose(v, h.x, h.y, h.z, h.qy, h.qw); consertar(v);
      largados.splice(i, 1);
    }
  }
  /* parado na vaga dele, inteiro, e sem ninguém olhando */
  function livre(v) {
    if (v.destruido || v.semMotor || v === Car.atual || v.piloto || v.modelStatus !== 'ready' || vidaDe(v) < 1) return false;
    const p = v.chassisBody.position, h = casas.get(v);
    if (!h) { if (v.chassisBody.velocity.length() < 0.2) { const q = v.chassisBody.quaternion, a = 2 * Math.atan2(q.y, q.w); casas.set(v, { x: p.x, y: p.y + 0.05, z: p.z, qy: Math.sin(a / 2), qw: Math.cos(a / 2) }); } return false; }
    return plano(p, h) < 1.5 && plano(p, player.pos) > 90 && !visto(p.x, p.y + 0.6, p.z);
  }
  function nascer() {
    const eu = E.em(player.pos.x, player.pos.z) || perto();
    if (!eu || eu.via !== 0 || eu.d > T.PERTO_DA_PISTA || ocupada()) return false;
    const v = vagas.filter(livre); if (!v.length) return false;
    const vai = rumo(eu);
    for (let k = 0; k < 6; k++) {
      /* quem dirige encontra quem vem de frente: o que nasce atrás dele, na mesma mão, nunca o alcança (eram 14 de 18 a 75 km/h,
         porque a vista dele recusa a frente e a de trás sempre serve). Adiante ele nasce na névoa (a mais de ALEM_PERTO em linha
         reta): mais perto, um tronco junto do olho tapa as três retas da vista num quadro, e no outro o carro está ali */
      const lado = vai || (sorte() < 0.5 ? 1 : -1), [a, b] = vai ? T.ALEM_M : T.NASCE_M, s = eu.s + lado * (a + sorte() * (b - a));
      const onde = lugarEm(s, -lado, vai ? T.ALEM_PERTO : 110);
      if (onde) { colocar(v[Math.floor(sorte() * v.length)], onde, 0); return true; }
    }
    return false;
  }
  /* para que lado da pista o jogador vai ao volante (1 ou -1 em `s`); 0 a pé, devagar ou atravessando */
  function rumo(eu) {
    if (!state.driving || !Car.chassisBody) return 0;
    const a = E.pontoEm(eu.s), w = Car.chassisBody.velocity, u = w.x * a.tx + w.z * a.tz;
    return Math.abs(u) > T.RUMO_MS ? Math.sign(u) : 0;
  }
  /* a faixa no ponto `s`, para um carro aparecer; ou null, se alguém veria ou o lugar está ocupado */
  function lugarEm(s, dir, perto) {
    const a = E.pontoEm(s), x = a.x - a.tz * dir * T.LADO, z = a.z + a.tx * dir * T.LADO, q = E.em(x, z);
    if (!q || q.vao || q.via !== 0 || Math.hypot(x - player.pos.x, z - player.pos.z) < perto || visto(x, a.y + 0.8, z)) return null;
    if (Car.vehicles.some(o => !o.destruido && plano(o.chassisBody.position, { x, z }) < 25) || comboio().some(o => o.on && plano(o.position, { x, z }) < 60)) return null;
    return { s, dir, a, x, z, y: q.y };
  }
  /* o carro `v` ali, já andando com motorista */
  function colocar(v, { s, dir, a, x, z, y }, vel) {
    const c = { v, dir, q: { s, lado: 0, d: 0 }, parado: 0, pressa: -99, preso: 0, re: 0, vira: 0, buz: -1, dePara: 0, vida: 1, em: relogio, racha: null, atras: 0, passa: 0, volta: 0, reS: 0, posto: 0, foi: false, enche: 0, espera: 0, desvio: -99, parar: null, pararEm: 0, pararV: 0, perfil: '', vx0: NaN, vz0: 0, aponta: 0, fecha: 0, encosta: 0, bateu: false, pararS: 1, encostando: false, trava: 0, vAntes: 0, reBat: 0, reB: 0, passou: false, ladoAntes: NaN, cmd: { gas: 0, esterco: 0, mao: false, para: false } };
    const tx = a.tx * dir, tz = a.tz * dir, ang = Math.atan2(-tz, tx), base = casas.get(c.v).y - heightAt(casas.get(c.v).x, casas.get(c.v).z);
    vel = vel || T.VEL[c.v.cfg.engine] * 0.8;
    pose(c.v, x, Math.max(heightAt(x, z), y) + base, z, Math.sin(ang / 2), Math.cos(ang / 2), tx * vel, tz * vel);
    c.v.piloto = c.cmd; rodando.push(c); ocupados.add(Car.vehicles.indexOf(c.v));
    return c;
  }
  /* quem chama para o racha (js/racha.js): vem no MESMO sentido do jogador. Quem vai devagar ele alcança por
     trás; quem vai no talo é que o alcança. O mais rápido dos que estão na vaga ou rodando sem ninguém ver, se
     aguenta o ritmo do carro do jogador: o caminhão nunca chegava no esportivo */
  function desafiar(s, dir, vel) {
    if (ocupada()) return null;
    const some = c => { const p = c.v.chassisBody.position; return plano(p, player.pos) > 75 && !visto(p.x, p.y + 0.8, p.z); };
    const v = vagas.filter(v => v.cfg.maxKmh >= Car.cfg.maxKmh * 0.95 && (livre(v) || rodando.some(c => c.v === v && some(c)))).sort((a, b) => b.cfg.maxKmh - a.cfg.maxKmh)[0];
    if (!v) return null;
    const atras = [-80, -95, -110, -130, -150], adiante = [130, 170, 210, 250, 290];
    /* na chuva, só adiante: sem sair da pista, por trás ele não alcança quem anda a 95 km/h. Sem lugar escondido, tenta daqui a pouco.
       Os outros: logo adiante, se uma curva o esconde (na serra, por trás, ele levava 40 s para alcançar), senão por trás */
    const corre = vel > v.cfg.maxKmh / 3.6 - 6, chove = molhado() > 0.3 && vel > T.CHUVA_MS;
    for (const d of chove ? adiante : corre ? adiante.concat(atras) : adiante.slice(0, 2).concat(atras, adiante.slice(2))) {
      const onde = lugarEm(s + dir * d, dir, 75), era = rodando.find(c => c.v === v);
      if (!onde) continue;
      if (era) soltar(era);
      return colocar(v, onde, Math.max(8, d < 0 ? vel : vel - deixaSe(d)));   // à frente, já devagar: é como js/racha.js o quer até ser alcançado
    }
    return null;
  }
  /* a pista fica longe demais para `em`: o ponto do circuito mais perto, de 20 em 20 m */
  function perto() {
    let m = null;
    for (let s = 0; s < E.comprimento; s += 20) { const a = E.pontoEm(s), d = Math.hypot(a.x - player.pos.x, a.z - player.pos.z); if (!m || d < m.d) m = { s, d, via: 0 }; }
    return m;
  }
  /* dá para sair de trás do parado agora? A faixa `l` livre à frente, nada colado atrás (a ré) e ninguém passando ao lado */
  function daParaPassar(c, l) {
    const q = c.q, tras = { s: q.s, faixa: -(q.faixa || T.LADO) }, p = c.v.chassisBody.position;
    return api.livreEm(c, l, T.LIVRE_M) && !Car.vehicles.some(o => {
      if (o === c.v || o.destruido) return false;
      const k = o.chassisBody.position;
      return naFrente(E, tras, -c.dir, k.x, k.z, 2.2, 16) < 16 || (o.chassisBody.velocity.length() > 0.6 && plano(k, p) < 18);
    });
  }
  /* a mão dele está livre do lado e logo adiante: pode voltar */
  const podeVoltar = c => !Car.vehicles.some(o => o !== c.v && !o.destruido && naFrente(E, { s: c.q.s - c.dir * (c.cmd.para ? 8 : 11), faixa: T.LADO }, c.dir, o.chassisBody.position.x, o.chassisBody.position.z, 2.4, 28) < 28);
  /* metros pela pista até a bomba, na mão de `c` (negativo: já passou) */
  const ateABomba = c => { const n = E.comprimento, d = ((posto.s - c.q.s) * c.dir % n + n) % n; return d > n / 2 ? d - n : d; };
  const alguemEm = (faixa, de, ate, c, folga = 2.2) => Car.vehicles.some(o => o !== c.v && !o.destruido && naFrente(E, { s: de, faixa }, c.dir, o.chassisBody.position.x, o.chassisBody.position.z, folga, ate) < ate);
  /* a parada no posto: 0 não vai, 1 indo, 2 enchendo, 3 voltando para a faixa. Devolve metros até onde tem de parar */
  function noPosto(c, dt, vel, bloqueado) {
    const P = T.POSTO; if (!posto || c.dir !== posto.dir) return Infinity;
    const f = ateABomba(c);
    if (c.posto === 0) {
      if (c.foi || f < P.VE_M[0] || f > P.VE_M[1]) { if (f < -200) c.foi = false; return Infinity; }
      c.foi = true;
      if (!c.racha && !c.passa && relogio - c.pressa > T.PRESSA_S && !ocupada() && serve() && sorte() < 0.5 && !alguemEm(posto.lado, posto.s - c.dir * 12, 24, c)) { c.posto = 1; c.espera = 0; }
      return Infinity;
    }
    if (c.racha || relogio - c.pressa < T.PRESSA_S || (c.posto < 3 && !serve())) { c.posto = f > P.SAI_M || Math.abs(c.q.lado * c.dir - T.LADO) < 1 ? 0 : 3; }
    if (c.posto === 1) {
      c.espera = bloqueado ? c.espera + dt : 0;
      if (c.espera > P.DESISTE_S || f < -4) c.posto = 3;
      else if (f < 1.2 && vel < 0.5) { c.posto = 2; c.enche = P.ENCHE_S; }
      return f;
    }
    if (c.posto === 2) { if ((c.enche -= dt) <= 0 && !alguemEm(T.LADO, c.q.s - c.dir * P.VEM_M, P.VEM_M + 25, c)) c.posto = 3; return 0; }
    if (Math.abs(c.q.lado * c.dir - T.LADO) < 1) c.posto = 0;
    return Infinity;
  }
  function dirigir(c, dt, t) {
    const v = c.v, b = v.chassisBody, p = b.position, q = projetar(E, c.q.s, p.x, p.z, c.q), vel = Math.hypot(b.velocity.x, b.velocity.z), d = plano(p, player.pos);
    frente(b);
    const vida = vidaDe(v);
    if (vida < c.vida - 0.001) c.pressa = t;
    c.vida = vida;
    c.vira = f.cima < 0.35 ? c.vira + dt : 0;
    if (v.destruido) { soltar(c); return; }
    if (vida <= 0 || v.semMotor || v.afogado || c.vira > 1.5) { largar(c); return; }
    /* foi embora (longe e se afastando) ou caiu da pista: volta para a vaga, se ninguém vê nem um lugar nem o outro */
    const foge = (p.x - player.pos.x) * b.velocity.x + (p.z - player.pos.z) * b.velocity.z > 0;
    const R = c.racha;
    if (!R && ((d > T.SOME_M && (foge || d > T.LONGE_M)) || (q.d > 9 && d > 60 && !c.posto))) {
      const h = casas.get(v);
      if (!visto(p.x, p.y + 0.8, p.z) && !visto(h.x, h.y + 0.6, h.z)) { recolher(c); return; }
    }
    if (q.d > 25) { largar(c); return; }
    /* o jogador o fez parar (js/confronto.js: batida, faixa fechada, tiro no pneu, no motor ou no vidro, arma apontada): parado, desce */
    /* encostando e sem sair do lugar (o carro do jogador colado nele): ré, até RE_BATIDA vezes; depois de TRAVA_S, desce ali */
    if (c.encostando && vel < 0.6 && c.reB <= 0 && t - c.pararEm > 0.4 && (c.trava += dt) > 0.5 && c.reBat < T.RE_BATIDA) { c.reB = T.RE_BATIDA_S; c.reBat++; c.trava = 0; c.pararS += T.RE_BATIDA_S; c.reDe = c.q.s; }
    if (vel >= 0.6) c.trava = 0;
    if (c.parar && vel < 0.6 && t - c.pararEm > 0.4 && c.reB <= 0 && !(c.encostando && c.trava < T.TRAVA_S)) { largar(c, true, c.parar); return; }
    c.vAntes = vel;   // a de antes do passo da física: é a que `parar` conta numa batida (js/confronto.js a vê depois do passo)
    if (lastShotInfo && t - lastShotInfo.t < 0.4 && plano(lastShotInfo.pos, p) < T.OUVE_M) c.pressa = t;
    /* o que está na faixa: carro, caminhão de evento, gente e o jogador */
    let livreM = Infinity, dele = false, tranca = null; const raio = R ? R.ate + 11 : 56;
    const ve = (o, folga, tira, meu) => { if (Math.abs(o.x - p.x) > raio || Math.abs(o.z - p.z) > raio || Math.abs(o.y - p.y) > 4) return; const m = naFrente(E, q, c.dir, o.x, o.z, folga, R ? R.ate + 10 : undefined) - tira; if (m < livreM) { livreM = m; dele = meu; } };
    /* quem corre (o racha) conta que o carro da frente também anda e freia a LIDER m/s², não para na hora: sem isso, a 95 km/h
       ele via o jogador como coisa parada, andava nos 66 m atrás dele na mesma velocidade e desistia sem emparelhar */
    const anda = w => { if (!R) return 0; const u = w.x * f.x + w.z * f.z; return u > 0 ? u * u / (2 * T.LIDER) : 0; };
    const folga = c.encostando ? T.FOLGA_ENCOSTA : 2.2;
    for (const o of Car.vehicles) if (o !== v && !o.destruido) { const era = livreM; ve(o.chassisBody.position, folga, 2.4 - anda(o.chassisBody.velocity), o === Car.atual && state.driving); if (livreM < era) tranca = o; }
    const doCarro = livreM;
    for (const o of comboio()) if (o.on) ve(o.position, 2.4, 4, false);
    /* a madeira do bloqueio: para bem antes, encostado, e quem vem atrás tem a faixa livre */
    const M = barreira(), m = M && M.on && !M.quebrou ? naFrente(E, q, c.dir, M.x, M.z, 4, 95) - T.BLOQUEIO_M : Infinity;
    if (m < livreM) { livreM = m; dele = false; }
    const bomba = noPosto(c, dt, vel, c.cmd.para && tranca), naBomba = c.posto === 2 || (c.posto === 1 && bomba < T.POSTO.SAI_M);
    /* quem vem na contramão (o jogador ao volante, de frente, a menos de CONTRA_FOLGA de onde ele ESTÁ, não do meio da faixa: na
       curva ele corta por dentro): buzina, tira o pé e encosta, como diante da madeira. Freando na faixa, ele esperava a batida:
       a 80 km/h na contramão eram 7 em 9 carros, de frente */
    const deFrente = B => B.velocity.x * f.x + B.velocity.z * f.z < -T.CONTRA_MS && naFrente(E, { s: q.s, faixa: q.lado * c.dir }, c.dir, B.position.x, B.position.z, T.CONTRA_FOLGA + (t - c.desvio < T.DESVIO_S ? T.ENCOSTA - T.LADO : 0), T.CONTRA_M) < T.CONTRA_M;   // já encostado, espera passar: pela folga da faixa ele voltava na frente do outro
    /* e quem corre o racha ultrapassando o jogador pela mão dele: os dois batiam de frente, e o rival ficava para trás (2 de 36 largadas) */
    if (!R && !c.passa && c.posto !== 2 && ((state.driving && Car.atual && Car.atual !== v && deFrente(Car.atual.chassisBody)) || rodando.some(o => o.racha && o !== c && deFrente(o.v.chassisBody)))) {
      if (t - c.desvio > T.DESVIO_S) { c.buz = t; c.buzS = 0.6; }
      c.desvio = t;
    }
    const desvia = t - c.desvio < T.DESVIO_S, guarda = encostaDe(v.cfg, true) < encostaDe(v.cfg) && temGuarda(q.s, c.dir);   // só o caminhão: o carro encostado não alcança a lâmina
    q.faixa = (q.faixa || T.LADO) + Math.max(-(R ? 3 : c.posto ? 2.4 : 1.5) * dt, Math.min((R ? 3 : 2.4) * dt, (R && m >= 60 ? R.faixa : c.encostando ? c.encosta : m < 60 || (desvia && !naBomba) ? encostaDe(v.cfg, guarda) : c.encosta ? c.encosta : naBomba ? posto.lado : c.passa || T.LADO) - (q.faixa || T.LADO)));
    if (!state.driving && !state.flying) ve(player.pos, 1.7, 0.4, true);
    for (const lista of gente()) for (const g of lista) if (g.alive) ve(g.group.position, 1.6, 0.4, false);
    /* atrás de um carro parado: espera, e passa por fora quando dá */
    const parado = !R && !c.posto && m === Infinity && tranca && livreM === doCarro && c.cmd.para && tranca.chassisBody.velocity.length() < 0.6;
    if (c.passa) { c.atras = c.cmd.para ? c.atras + dt : 0; const cheio = c.atras > 6; if (m < 60 || R || cheio || (c.reS === 0 && podeVoltar(c))) { c.volta = c.passa < T.LADO ? 1 : -1; c.passa = 0; c.atras = 0; c.reS = cheio ? 5 : 0; c.reDe = q.s; } }
    else if ((c.atras = parado ? c.atras + dt : 0) > T.PASSA_S && !ocupada()) {
      const k = tranca.chassisBody.position, l = desvioDe(projetar(E, q.s, k.x, k.z, {}).lado * c.dir);
      if (daParaPassar(c, l)) { c.passa = l; c.reS = 5; c.reDe = q.s; c.atras = 0; }
    }
    let cruzeiro = desvia ? T.PASSA_MS : c.passa ? (Math.abs(q.lado * c.dir - c.passa) > 0.7 ? T.SAI_MS : T.PASSA_MS) : c.posto ? (c.posto === 1 && bomba > 45 ? 9 : T.POSTO.MS) : R ? R.vel : T.VEL[v.cfg.engine] * (t - c.pressa < T.PRESSA_S ? T.PRESSA : 1);
    /* manca até parar, ou freia e encosta; quem encosta e ainda não chegou ao acostamento vai devagar até ele (ENCOSTA_S a mais, no máximo) */
    /* "chegou": do lado de fora da linha de encostar (jogado além dela, fica onde parou) e alinhado com a pista, nos dois sentidos dela */
    if (c.bateu) {
      /* o lado vira com o carro; a faixa que ele persegue recomeça de onde ele está (andando 2,4 m/s até a do outro lado, ela o
         trazia de volta para o meio da pista) */
      const l = q.lado * c.dir, lado = l < -T.LADO ? -1 : l > T.LADO ? 1 : Math.sign(c.encosta);
      if (lado !== Math.sign(c.encosta)) { c.encosta = -c.encosta; q.faixa = l; }
      const a = E.pontoEm(q.s), ali = Math.abs(f.x * a.tx + f.z * a.tz), falta = (c.encosta - l) * Math.sign(c.encosta);
      c.passou = falta <= -T.PASSOU_M; c.encostando = t - c.pararEm < c.pararS + T.ENCOSTA_S && !c.passou && (falta > 0.3 || ali < COS_ALINHA);
    }
    if (c.parar) cruzeiro = Math.max(0, c.pararV * (1 - (t - c.pararEm) / c.pararS), c.encostando ? T.ENCOSTA_MS : 0);
    q.perto = c.encostando ? T.PERTO_ENCOSTA : 0;
    if (bomba + T.PARA_A < livreM) livreM = Math.max(0, bomba) + T.PARA_A - (c.posto === 2 ? 1 : 0.4);
    if (c.volta && Math.abs(q.lado * c.dir - T.LADO) < 0.8) c.volta = 0;
    v.seta = R ? 0 : setaDe(c, bomba);
    /* parado na pista, fora do posto, do racha e da ultrapassagem: o pisca-alerta */
    c.parado = vel < T.ALERTA_MS && !c.posto && !R && !c.passa && !c.reS ? c.parado + dt : 0;
    v.alerta = c.parado > T.ALERTA_S;
    /* quem mira adiante corta a curva por dentro (até 1 m): o acerto o traz para o meio da faixa em que ele quer estar */
    const erro = q.faixa - q.lado * c.dir;
    /* só na faixa, não a caminho dela: somando o erro de quem ainda vai para o acostamento, ele passava 0,5 m do ponto e o caminhão
       batia no guard-rail. "A caminho": o erro fecha a mais de 0,25 m/s. Só ali e em quem encosta para descer: na bomba ele para
       antes de o acerto juntar, a 0,9 m a mais dela, e longe do guard-rail quem desvia precisa do lugar todo */
    const lado = q.lado * c.dir, fecha = c.ladoAntes === c.ladoAntes ? (lado - c.ladoAntes) / Math.max(dt, 1e-3) * Math.sign(erro) : 0; c.ladoAntes = lado;
    if (R) q.acerto = 0; else if (vel > 1 && c.reS === 0 && Math.abs(erro) < 1.8 && (fecha < 0.25 || c.posto || !(guarda || c.encosta))) q.acerto = Math.max(-1.4, Math.min(1.4, (q.acerto || 0) + erro * dt * 0.9));
    /* quem corre anda no limite do pneu, e na chuva o limite é outro: com o do seco ele saía 17 m da pista na mesma curva */
    const pega = 1 - (1 - MOLHADO) * molhado();
    guiar(E, q, c.dir, p.x, p.z, f.x, f.z, vel, cruzeiro, livreM, c.cmd, R ? R.curva * pega : undefined, R ? R.freia * pega : undefined, R ? R.ate : undefined);
    if (c.parar && PARA[c.parar].semGas) c.cmd.gas = Math.min(0, c.cmd.gas);   // o motor morreu: só rola e freia
    /* indo para trás (empurrado, ou no fim da ré): `vel` não tem sinal, e o freio de `guiar` é a ré, que acelerava mais ainda para trás */
    const paraTras = -(b.velocity.x * f.x + b.velocity.z * f.z);
    if (paraTras > 0.5) { c.cmd.gas = c.cmd.para ? 0 : 1; c.cmd.mao = true; }
    /* a ré de quem vai passar: do para-choque do outro não há espaço para o volante */
    if (c.reS > 0) {
      c.reS = (c.reDe - q.s) * c.dir > T.RE_M ? 0 : Math.max(0, c.reS - dt);
      c.cmd.gas = c.reS > 0 && paraTras < 2.5 ? -0.7 : 0; c.cmd.mao = c.reS === 0; c.cmd.para = false; c.cmd.esterco = 0; c.preso = 0;
    }
    /* preso sem nada na frente: um pouco de ré, com o volante ao contrário */
    c.preso = !c.cmd.para && vel < 0.6 ? c.preso + dt : vel > 2 ? 0 : c.preso;
    if (c.preso > 2.5) { c.re = 1.3; c.preso = 0; }
    if (c.re > 0) { c.re -= dt; c.cmd.gas = -1; c.cmd.mao = false; c.cmd.esterco *= -1; }
    if (c.reB > 0) {
      c.reB = (c.reDe - q.s) * c.dir > T.RE_BATIDA_M ? 0 : Math.max(0, c.reB - dt);
      c.cmd.gas = c.reB > 0 && paraTras < T.RE_BATIDA_MS ? -0.6 : 0; c.cmd.mao = c.reB === 0; c.cmd.para = false; c.cmd.esterco *= -1; c.preso = 0; c.re = 0;
    } else if (c.passou) { c.cmd.gas = 0; c.cmd.mao = true; }   // só com o pé no freio ele ainda deslizava 3 m
    /* quem fecha a pista ouve: um toque depressa, e outros mais compridos enquanto não sai */
    c.dePara = c.cmd.para && dele ? c.dePara + dt : 0;
    if (dele && livreM < 14 && t > c.buz + (c.dePara > 0 ? 3.5 : 6)) { c.buz = t; c.buzS = c.dePara > 4 ? 0.9 : 0.35; }
    if (d < 170) {
      SFX.motorRemoto(c, p, v.cfg.engine, vel);
      if (t - c.buz < c.buzS) SFX.buzinaRemota(c, p, v.cfg.engine);
    }
  }
  const api = {
    rodando, ocupados, casas, posto, largados,
    get ligado() { return ligado; }, set ligado(s) { ligado = s; if (!s) while (rodando.length) recolher(rodando[0]); },
    nascer, desafiar,
    /* o jogador o fez parar: `motivo` é uma chave de MOTORISTAS.PARA. Quem corre o racha não para; quem já está parando, segue parando */
    parar(v, motivo) {
      const c = rodando.find(c => c.v === v);
      if (!c || c.racha || c.parar || !PARA[motivo]) return false;
      const w = v.chassisBody.velocity; c.parar = motivo; c.pararEm = relogio; c.pararV = Math.hypot(w.x, w.z); c.passa = 0; c.reS = 0; c.re = 0; c.trava = 0;
      /* batido andando (o que andava antes do passo da batida), encosta antes de descer: do lado em que está (jogado para a outra mão
         pela batida, encosta na de lá) */
      const l = c.q.lado * c.dir; c.bateu = motivo === 'batida' && Math.max(c.pararV, c.vAntes) > T.ANDA_MS; c.encostando = c.bateu;
      c.encosta = PARA[motivo].encosta || c.bateu ? encostaDe(v.cfg, true) * (l < -T.LADO ? -1 : 1) : 0;
      c.pararS = c.bateu ? T.ENCOSTA_S : PARA[motivo].s;
      if (motivo !== 'pneu' && motivo !== 'motor' && motivo !== 'apontado') { c.buz = relogio; c.buzS = 1.1; }   // a buzina comprida de quem levou o susto
      return true;
    },
    /* ninguém vindo nem parado na faixa `faixa` de `c`, até `ate` metros à frente. `menos`: o carro que não conta (o racha tira o do jogador, que ele desvia).
       Tirado sempre, quem ultrapassava ia de frente no carro que o jogador largou na outra faixa */
    livreEm(c, faixa, ate, menos = null) {
      const q = { s: c.q.s, faixa };
      return !Car.vehicles.some(o => o !== c.v && o !== menos && !o.destruido && naFrente(E, q, c.dir, o.chassisBody.position.x, o.chassisBody.position.z, 2.2, ate) < ate)
        && !comboio().some(o => o.on && naFrente(E, q, c.dir, o.position.x, o.position.z, 2.4, ate) < ate);
    },
    update(dt, t) {
      relogio = t;
      if (!ligado || !ativo()) { while (rodando.length) recolher(rodando[0]); proximo = T.PRIMEIRO_S; return; }
      for (let i = rodando.length - 1; i >= 0; i--) dirigir(rodando[i], dt, t);
      if (largados.length && (confere -= dt) <= 0) { confere = T.CONFERE_S; devolverLargados(); }
      if ((proximo -= dt) > 0) return;
      proximo = 2;
      for (const v of vagas) if (!casas.has(v)) livre(v);   // guarda a pose da vaga
      if (rodando.length < T.CARROS && nascer()) proximo = T.ESPERA_S[0] + sorte() * (T.ESPERA_S[1] - T.ESPERA_S[0]);
    },
    /* o jogador quer entrar em `v`: 'andando' (não dá), ou o motorista sai e o carro é dele */
    tomar(v) {
      const c = rodando.find(c => c.v === v);
      if (!c) return true;
      if (v.chassisBody.velocity.length() > T.TOMA_MS) return false;
      largar(c);
      return true;
    },
    /* JOGAR DE NOVO: a frota já foi posta no lugar por quem chama */
    recomecar() { while (rodando.length) soltar(rodando[0]); largados.length = 0; for (const v of vagas) v.alerta = false; proximo = T.PRIMEIRO_S; },
  };
  return api;
}
