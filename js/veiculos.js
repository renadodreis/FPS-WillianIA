//# allFunctionsCalledOnLoad
/* ================================================================
   VEÍCULOS COM VIDA — o lado do CLIENTE.

   Decisão do dono (2026-09-28): "carro pode segurar tiro, mas não...
   pra sempre!!". A regra (caixas, vida, dano, queima, explosão) é UMA, em
   js/veiculo-vida.js, a mesma do servidor e dos bots. Aqui mora o que só o
   cliente tem: a pose DESENHADA de cada veículo (a do three, com rampa e
   tudo), o encaminhamento do acerto (rede no BR, conta local no solo), a
   fumaça e o fogo, e a explosão que tira o veículo do mundo.

   Quem consulta:
     • game.js compõe o `Structures.rayHit/segBlocked` com `bloqueio`/
       `segmento` — é por ali que a bala do hitscan (`rayBlockedAt`), o
       projétil do BR, o foguete, a granada (quica na lataria), a vítima
       (`youWereHit`) e a visada da IA passam a conhecer o veículo INTEIRO;
     • game.js (hitscan) e br-game.js (projétil, estilhaço) chamam
       `acertarBala`/`explosao` quando a bala para numa lataria;
     • br-game.js pluga a REDE (`rede`) e aplica o que o servidor decide
       (`aplicarVida`, `queimar`, `explodir`, `aplicarLista`).

   Autoridade: no BR online a vida é do SERVIDOR — o cliente só reporta.
   No solo (sem sala) a mesma regra roda aqui, localmente.
   ================================================================ */
import { pecaDe } from './pecas.js';
import * as VV from './veiculo-vida.js';
import { origemDoEstilhaco } from './estilhaco.js';
import { tintaDe } from './oficina.js';
import { alcancaVeiculo, saidaSegura, criarMundoDaSaida, fundoNoCasco } from './saida-veiculo.js';

/* o tipo de vida de cada modelo de js/car.js */
const TIPO_DO_CFG = { BUGGY: 'buggy', 'ESPORTIVO GT': 'esportivo', 'CAMINHÃO MILITAR': 'caminhao' };
const EM_VOLTA_M = VV.EXPLOSAO.raio + 1;      // de quem está a pé perto do que vai explodir
/* bolas chapadas (js/fx.js): em vários cinzas elas leem como fumaça; num preto só, como buraco na tela */
const FUMACA = { queimando: [0x4f4a45, 0x6b645d, 0x867e76], critico: [0x716b64, 0x8a837b], ferido: [0xada8a0, 0xc2beb7] };

/* a vida do veículo em que se está, junto do velocímetro (`painel`): aparece no primeiro golpe.
   No celular ela vai ao lado do número: em cima dele fica o USAR */
function criarBarra(painel) {
  const doc = painel.ownerDocument, novo = css => { const e = doc.createElement('div'); e.style.cssText = css; return e; };
  const onde = doc.documentElement.classList.contains('mobile') ? 'position:absolute;right:calc(100% + 12px);bottom:2px' : 'margin-bottom:8px';
  const caixa = novo(`display:none;font-size:10px;letter-spacing:2px;${onde}`), nome = novo('white-space:nowrap');
  const trilho = novo('width:120px;height:5px;margin:4px 0 0 auto;border-radius:3px;overflow:hidden;background:rgba(0,0,0,.55)'), cheio = novo('height:100%');
  trilho.append(cheio); caixa.append(nome, trilho); painel.prepend(caixa);
  let pintado = -1;
  return it => {
    const k = it && it.vida < it.vidaMax ? Math.ceil(100 * it.vida / it.vidaMax) : -1;
    if (k === pintado) return;
    pintado = k; caixa.style.display = k < 0 ? 'none' : 'block';
    if (k < 0) return;
    nome.textContent = VV.TIPOS[it.tipo].nome; cheio.style.width = `${k}%`;
    cheio.style.background = k <= 25 ? '#ff5a48' : k <= 50 ? '#ffb347' : '#e8eef2';
  };
}

export function criarVeiculos(deps) {
  const { Car, Heli, FX, rand, state,
    getGrenades = () => null,          // explodeFx/explode (criado depois)
    sairDoVeiculo = () => {},          // tira o jogador do carro/heli (game.js tryToggleCar)
    matarOcupante = () => {},          // solo: quem está dentro morre
    avisar = () => {},                 // centerMsg
    aoApanhar = () => {},              // (de onde) a bala que pegou no MEU veículo: a seta
    painel = null,                     // o velocímetro
    codigoDaArma = () => null,         // índice do arsenal → código (FUZIL, ...)
    rayBlockedAt = null,               // cobertura do estilhaço (game.js)
    agora = null,                      // ms (QA injeta); sem ele, o relógio é o do JOGO (ver `update`)
    /* o mundo da saída e da entrada (js/saida-veiculo.js); sem ele, só a distância, como antes */
    Structures = null, groundAt = null, heightAt = null, obstaclesNear = () => [], player = null,
    gente = () => [],                  // os pés de quem está a pé (os civis, só no solo): ninguém desce em cima deles
    rocha = null,                      // (x, z) → a rocha desenhada do vulcão, que passa por cima do carro
  } = deps;
  /* A QUEIMA CONTA TEMPO DE JOGO. Com o relógio da parede, pausar 6 s com o buggy em chamas
     consumia a queima e ele explodia na volta, com o jogador dentro (laudo de armas, T6) */
  let relogioMs = 0;
  const hora = agora || (() => relogioMs);

  const itens = [];
  function novoItem(id, tipo, grupo, ref) {
    const T = VV.TIPOS[tipo];
    const it = {
      id, tipo, ref, grupo, vida: T.vida, vidaMax: T.vida, estado: 'inteiro', inteiro: true,
      queimaAte: 0, fumacaAcc: 0, avisou: 0,
      /* a pose DESENHADA, lida na hora da consulta (nada de pose de um quadro atrás) */
      pose: {
        get x() { return grupo.position.x; }, get y() { return grupo.position.y; },
        get z() { return grupo.position.z; }, q: grupo.quaternion,
      },
    };
    itens.push(it);
    return it;
  }
  Car.vehicles.forEach((v, i) => {
    const tipo = TIPO_DO_CFG[v.cfg.name];
    if (!tipo) throw new Error(`veículo sem tipo de vida: ${v.cfg.name}`);
    novoItem(i, tipo, v.group, v);
  });
  const heliItem = novoItem(VV.HELI, 'heli', Heli.group, Heli);
  const porId = id => itens.find(it => String(it.id) === String(id)) || null;
  const deCarro = v => itens.find(it => it.ref === v) || null;
  const barra = painel ? criarBarra(painel) : () => {};

  /* no que está em chamas não se entra nem se convida a entrar: os dois leem o `nearest` */
  const perto = Car.nearest, embarcar = Heli.tryEnter;
  Car.nearest = (p, soLivre) => { const c = perto(p, soLivre); return c.v.semMotor ? { v: c.v, d: Infinity } : c; };
  Heli.tryEnter = () => !Heli.semSustentacao && (!player || alcanca(player.pos, Heli)) && embarcar();

  /* ---------------- entrar e sair (js/saida-veiculo.js) ---------------- */
  const mundoDaSaida = Structures && groundAt ? criarMundoDaSaida({ groundAt, heightAt, obstaclesNear, rocha, frota: () => itens, gente,
    collide: (p, r, h) => Structures.collide(p, r, h), segBlocked: (a, b, ig) => Structures.segBlocked(a, b, ig) }) : null;
  const itemDe = ref => (ref === Heli ? heliItem : deCarro(ref));
  /* o pé alcança o veículo: desnível de até 2,2 m e a visada do peito à lataria (o próprio veículo não tapa) */
  function alcanca(pe, ref) {
    const it = itemDe(ref);
    if (!it || !mundoDaSaida) return !!it;
    return alcancaVeiculo(pe, it.pose, it.tipo, (a, b) => Structures.segBlocked(a, b, it));
  }
  /* onde quem sai deste veículo pisa, ou null (sem espaço: fica sentado). Em chamas, sai por cima se preciso */
  function saida(ref, forcar = false) {
    const it = itemDe(ref);
    if (!it || !mundoDaSaida) return null;
    return saidaSegura(it.pose, it.tipo, mundoDaSaida.sem(it), { forcar: forcar || it.estado !== 'inteiro' });
  }
  Heli.ondeSair = forcar => saida(Heli, forcar);
  if (Structures) Heli.teto = (o, d, ate) => Structures.rayHit(o, d, ate, heliItem);   // a laje por cima de quem pilota; o próprio casco não conta
  /* largado rápido no ar, bateu no chão (js/veiculo-vida.js HELI_SOLTO): no solo explode aqui;
     online o servidor faz a mesma conta e manda o `vehicleExploded` */
  Heli.aoBater = () => { if (heliItem && !online()) explodir(heliItem.id); };
  /* o corpo a pé contra a lataria dos carros da frota (o helicóptero tem o empurrão dele, js/heli.js) */
  const carros = () => itens.filter(it => it.ref !== Heli && Car.vehicles.includes(it.ref));
  let _carros = null;
  function empurrarCorpo(pos, r) {
    let empurrou = false;
    for (const it of (_carros || (_carros = carros()))) if (fundoNoCasco(pos.x, pos.y, pos.z, r, it.pose, it.tipo, pos) > 0) empurrou = true;
    return empurrou;
  }
  /* quão fundo um corpo com o pé em (x, y, z) entra no carro mais fundo (o puxão do canhão) */
  function fundoNosCarros(x, y, z, r) {
    let f = 0;
    for (const it of (_carros || (_carros = carros()))) f = Math.max(f, fundoNoCasco(x, y, z, r, it.pose, it.tipo));
    return f;
  }

  /* o veículo em que EU estou (a vítima não é coberta pelo próprio veículo:
     quem atirou já decidiu que a esfera veio antes da lataria) */
  function meu() {
    if (state.flying) return heliItem;
    if (state.driving) return deCarro(Car.vehicles.find(v => v.group === Car.group));
    return null;
  }

  /* ---------------- consultas (bala e visada) ---------------- */
  function raio(o, d, maxDist, ignorar = null) {
    return VV.raioNaFrota(o, d, maxDist, itens, ignorar);
  }
  function bloqueio(o, d, maxDist, ignorar = null) {
    const h = VV.raioNaFrota(o, d, maxDist, itens, ignorar);
    return h ? h.t : Infinity;
  }
  function segmento(a, b, ignorar = null) {
    return !!VV.segmentoNaFrota(a, b, itens, ignorar);
  }

  /* ---------------- acerto ----------------
   `rede` é plugada pelo br-game.js: { bala(item, dano, gun, ponto),
   explosao(item, dano, kind, impacto) }. Com a sala no ar é ela quem
   leva o acerto ao servidor; sem sala, a conta é local. */
  const api = { rede: null, aoExplodir: null, aoBala: null };   // aoBala(item, ponto): o tiro do JOGADOR (sem `de`) numa lataria, antes do dano (js/confronto.js)
  const online = () => !!(api.rede && typeof window !== 'undefined' && window.__BR_active);

  /* `arma`: o código (FUZIL, ...) que o projétil carrega, ou o objeto da
     arma na mão (hitscan). `de`: a boca do cano de quem atirou em mim */
  function acertarBala(item, dano, arma, ponto, de = null) {
    if (!item || !item.inteiro) return;
    if (ponto) FX.burst(ponto, _normalPara(item, ponto), 'spark');
    if (de && item === meu()) aoApanhar(de);
    if (!de && api.aoBala) api.aoBala(item, ponto);
    if (online()) { api.rede.bala(item, dano, arma, ponto); return; }
    danificarLocal(item, VV.danoDeBalaNoVeiculo(typeof arma === 'string' ? arma : codigoDaArma(arma), dano));
  }
  /* estilhaço de uma explosão local (granada/foguete) nos veículos em volta:
     a mesma queda do dano em jogador, medida até a LATARIA */
  function explosao(p, kind, raioEx, danoMax) {
    if (api.aoExplodir) api.aoExplodir(p, raioEx, danoMax, kind);   // as bombas do posto (js/posto.js)
    for (const it of itens) {
      if (!it.inteiro) continue;
      const d = VV.distanciaAoVeiculo(p, it.pose, it.tipo);
      if (d >= raioEx) continue;
      if (!estilhacoAlcanca(p, it, d)) continue; // parede/morro/outro veículo no meio
      empurrar(it, p, 1 - d / raioEx);
      const dano = Math.round(danoMax * (1 - d / raioEx) + 20);
      if (online()) api.rede.explosao(it, dano, kind, p);
      else danificarLocal(it, VV.danoExplosivoNoVeiculo(kind, dano));
    }
  }
  /* A EXPLOSÃO EMPURRA O CARRO — todos: antes só o carro ATUAL (o último dirigido) era empurrado
     (js/grenades.js), e os outros nem acordavam; online, só o meu. Para longe do
     ponto e um pouco para cima, na proporção do que sobra do raio: até 7 m/s ao lado da granada.
     [INFERÊNCIA] o número é daqui: o buggy (o mais leve) sai de lado ~3 m, o caminhão balança. */
  const EMPURRA_MS = 7;
  function empurrar(it, p, k) {
    const b = it.ref && it.ref.chassisBody;
    if (!b || it.ref === Heli || it.ref === Car.atual || k <= 0) return;   // o carro atual o js/grenades.js já empurra
    if (online() && it !== meu()) return;   // online o carro parado é do servidor e dos outros: mexer só aqui separaria as telas
    const dx = it.pose.x - p.x, dz = it.pose.z - p.z, l = Math.hypot(dx, dz) || 1;
    const dv = EMPURRA_MS * k * (420 / Math.max(420, b.mass));   // o esportivo pesa 420: o caminhão, mais pesado, anda menos
    b.velocity.x += dx / l * dv; b.velocity.z += dz / l * dv; b.velocity.y += dv * 0.45;
    if (Car.wake) Car.wake(it.ref);
    if (b.wakeUp) b.wakeUp();
  }
  /* a mesma cobertura do estilhaço em jogador (grenades.js blastClear): do
     ponto 0,2 m acima da explosão até o meio da lataria, sem contar o
     próprio veículo. Encostado nele (d < 0,5 m) não há o que cobrir. */
  function estilhacoAlcanca(p, it, d) {
    if (!rayBlockedAt || d < 0.5) return true;
    const cx = VV.TIPOS[it.tipo].caixas[0];
    const o = origemDoEstilhaco(p, {}, rayBlockedAt, it);
    const alvo = { x: it.pose.x, y: it.pose.y + (cx.min[1] + cx.max[1]) / 2, z: it.pose.z };
    const dx = alvo.x - o.x, dy = alvo.y - o.y, dz = alvo.z - o.z, len = Math.hypot(dx, dy, dz);
    if (len < 0.01) return true;
    return rayBlockedAt(o, { x: dx / len, y: dy / len, z: dz / len }, len, it) >= len - 0.15;
  }
  function danificarLocal(item, dano) {
    if (!item.inteiro || !(dano > 0)) return;
    aplicarVida(item.id, item.vida - dano * pecaDe(item.ref, 'blindagem'));
    if (item.vida <= 0) queimar(item.id);
  }

  /* ---------------- estado (do servidor, ou local no solo) ---------------- */
  function aplicarVida(id, vida) {
    const it = porId(id);
    if (!it || it.estado !== 'inteiro' || !Number.isFinite(vida)) return;
    it.vida = Math.max(0, Math.min(it.vidaMax, vida));
    if (it.vida === it.vidaMax) it.avisou = 0;
    // quem está dentro sente o veículo apanhar (Warzone: "critical damage")
    if (it === meu()) {
      const k = it.vida / it.vidaMax;
      if (k <= 0.25 && it.avisou < 2) { it.avisou = 2; avisar(it.ref === Heli ? '⚠ DANO CRÍTICO — afaste-se ou pouse!' : '⚠ DANO CRÍTICO — saia do veículo!', 1800); }
      else if (k <= 0.5 && it.avisou < 1) { it.avisou = 1; avisar('Veículo danificado', 1400); }
    }
  }
  /* vida zero: PARA DE PROTEGER na hora, motor morto, 5 s em chamas */
  function queimar(id) {
    const it = porId(id);
    if (!it || it.estado !== 'inteiro') return;
    it.vida = 0;
    it.estado = 'queimando';
    it.inteiro = false;
    it.queimaAte = hora() + VV.QUEIMA_S * 1000;
    if (it.ref === Heli) Heli.semSustentacao = true;
    else it.ref.semMotor = true;
    it.disse = null; mandarSair(it, null, hora());
  }
  /* enquanto queima, a tela diz o que fazer a quem está dentro e a quem está em volta. O
     "SAIA!" sumia na metade dos 5 s, e continuava na tela de quem já tinha saído */
  function mandarSair(it, camPos, t) {
    const eu = meu(), diz = it === eu ? '🔥 VEÍCULO EM CHAMAS — SAIA!'
      : !eu && camPos && distancia(camPos, it) < EM_VOLTA_M ? '⚠ VAI EXPLODIR — AFASTE-SE!' : null;
    if (diz && diz !== it.disse) { it.disse = diz; avisar(diz, it.queimaAte - t); }
  }
  const distancia = (p, it) => Math.hypot(p.x - it.pose.x, p.y - it.pose.y, p.z - it.pose.z);
  /* explodiu: o veículo SOME (Fortnite: "be removed"); no solo, a explosão
     fere em volta e mata quem ficou dentro; online, isso é do servidor */
  function explodir(id, pos, silencioso = false) {
    const it = porId(id);
    if (!it || it.estado === 'destruido') return;
    const dentro = it === meu();
    it.vida = 0; it.estado = 'destruido'; it.inteiro = false;
    _v.set(pos ? pos[0] : it.pose.x, pos ? pos[1] : it.pose.y, pos ? pos[2] : it.pose.z);
    if (dentro) sairDoVeiculo();
    const G = getGrenades();
    if (silencioso || !G) { /* já tinha explodido (quem entrou no meio): só some */ }
    else if (!online() && G.explode) G.explode(_v.clone(), 'VEICULO');
    else if (G.explodeFx) G.explodeFx(_v.clone());
    // destroços escuros voando
    if (!silencioso) for (let i = 0; i < 14; i++) {
      _w.set(rand(-1, 1), rand(0.6, 1.6), rand(-1, 1)).normalize().multiplyScalar(rand(5, 11));
      FX.spawnParticle(_v, _w, i % 3 ? 0x2a2b2e : 0x5a3a22, rand(0.12, 0.3), rand(0.9, 1.6), 14);
    }
    if (it.ref.remover) it.ref.remover();       // helicóptero, caminhão de evento
    else Car.remover(it.ref);
    if (dentro && !online()) matarOcupante();
  }
  /* init de quem entra com a partida rodando: [{ v, vida, estado, pos }] */
  /* a pintura da oficina, online: `demaos` é a conta do servidor */
  function aplicarTinta(id, demaos) {
    const it = porId(id);
    if (!it || it.ref === Heli || !Number.isInteger(demaos) || demaos < 0) return;
    const cor = tintaDe(it.ref.cfg.bodyTint, demaos);
    if ((it.ref.tinta ?? null) === cor) return;
    Car.pintar(it.ref, cor); it.ref.tinta = cor === null ? undefined : cor;
  }
  /* `idadeS`: quanto o `init` esperou até aqui (o boot do mundo). O helicóptero no ar descia desde então no servidor */
  function aplicarLista(lista, idadeS = 0) {
    for (const e of Array.isArray(lista) ? lista : []) {
      if (!e) continue;
      if (e.tinta) aplicarTinta(e.v, e.tinta);
      if (e.estado === 'destruido') explodir(e.v, e.pos, true); // já tinha explodido: só some
      else if (e.estado === 'queimando') { assentar(e, idadeS); queimar(e.v); }
      else { assentar(e, idadeS); aplicarVida(e.v, +e.vida); }
    }
  }
  /* e ONDE ele está: a pose que o servidor tem (a do último motorista). Sem isto quem entrava no meio via o carro
     largado na encosta na vaga de fábrica, a 100 m de onde os outros o viam. O helicóptero não tem corpo da física:
     a pose é dele (js/heli.js `assentar`) */
  function assentar(e, idadeS = 0) {
    const it = porId(e.v), p = e.pos;
    if (it && it.ref === Heli) { if (Array.isArray(p) && Heli.assentar) Heli.assentar(+p[0], +p[1], +p[2], +e.ry, idadeS); return; }
    const b = it && it.ref.chassisBody;
    if (!b || !Array.isArray(p) || ![p[0], p[1], p[2], +e.ry].every(Number.isFinite)) return;
    if (Math.hypot(b.position.x - p[0], b.position.z - p[2]) < 1) return;   // já está lá (não andou desde o começo)
    porCarro(it.ref, +p[0], +p[1], +p[2], +e.ry);
  }
  function porCarro(v, x, y, z, ry) {
    const b = v.chassisBody;
    if (Car.wake) Car.wake(v);
    b.position.set(x, y, z); b.quaternion.set(0, Math.sin(ry / 2), 0, Math.cos(ry / 2));
    b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
    // o desenho interpola entre dois passos: sem isto o carro atravessaria o mapa num quadro (js/guincho.js)
    b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
  }
  /* DE VOLTA DA QUEDA (js/veiculo-vida.js SEM_REDE): o servidor diz onde deixou o MEU veículo enquanto eu
     estava sem rede (`carRola` com `teu`) — o carro rolou até parar, o helicóptero desceu. Os outros o viram
     ali; a minha tela segue dali, e não o contrário */
  function reencaixar(d) {
    const p = d && d.pos, it = d && porId(d.idx);
    if (!it || it.estado === 'destruido' || !Array.isArray(p) || ![p[0], p[1], p[2], +d.rotY].every(Number.isFinite)) return false;
    if (it.ref === Heli) return !!(Heli.reencaixar && Heli.reencaixar(+p[0], +p[1], +p[2], +d.rotY));
    /* a velocidade fica: sem rede a tela já o parou (o `mudo` do quadro), e depois de uma travada da página ele
       segue andando de onde o servidor o deixou (zerada, o carro a 17 m/s parava seco: 0,1 m/s, medido) */
    const b = it.ref.chassisBody, vx = b.velocity.x, vy = b.velocity.y, vz = b.velocity.z;
    porCarro(it.ref, +p[0], +p[1], +p[2], +d.rotY);
    b.velocity.set(vx, vy, vz);
    it.ref.group.position.set(+p[0], +p[1], +p[2]);   // o `state` do tique pode sair antes do próximo passo
    return true;
  }
  /* solo: JOGAR DE NOVO devolve a frota inteira */
  function restaurar() { itens.forEach(devolver); }
  /* um só, de volta inteiro ao mundo (js/guincho.js o põe na vaga) */
  function devolver(it) {
    it.vida = it.vidaMax; it.estado = 'inteiro'; it.inteiro = true; it.avisou = 0; it.queimaAte = 0; it.disse = null;
    if (it.ref.restaurar) it.ref.restaurar();
    else { Car.restaurar(it.ref); it.ref.pecas = undefined; }   // carro novo, sem as peças (js/pecas.js)
  }

  /* ---------------- quadro: fumaça, fogo e o relógio do solo ---------------- */
  const _v = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; },
    clone() { return { x: this.x, y: this.y, z: this.z, clone() { return this; } }; } };
  const _w = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; },
    normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; },
    multiplyScalar(k) { this.x *= k; this.y *= k; this.z *= k; return this; } };
  function update(dt, camPos) {
    relogioMs += dt * 1000;
    const t = hora();
    barra(meu());
    for (const it of itens) {
      if (it.estado === 'destruido') continue;
      if (it.estado === 'queimando' && !online() && t >= it.queimaAte) { explodir(it.id); continue; }
      if (it.estado === 'queimando') mandarSair(it, camPos, t);
      const k = it.vida / it.vidaMax;
      if (k > 0.5) continue;
      const longe = camPos ? distancia(camPos, it) : 8;
      if (longe > 160) continue;
      it.fumacaAcc += dt;
      const passo = it.estado === 'queimando' ? 0.05 : k <= 0.25 ? 0.09 : 0.16;
      if (it.fumacaAcc < passo) continue;
      it.fumacaAcc = 0;
      const topo = VV.TIPOS[it.tipo].caixas[0].max[1];
      /* a coluna guarda na tela a largura que tem a 8 m, a distância da câmera de perseguição: para
         quem acabou de sair do carro, a 2,6 m, ela tapava um quarto da vista */
      const p = Math.min(1, Math.max(0.2, longe / 8)), a = 0.4 * p;
      _v.set(it.pose.x + rand(-a, a), it.pose.y + topo, it.pose.z + rand(-a, a));
      _w.set(rand(-a, a), rand(1.2, 2.2), rand(-a, a));
      const cinza = FUMACA[it.estado === 'queimando' ? 'queimando' : k <= 0.25 ? 'critico' : 'ferido'], cor = cinza[Math.floor(rand(0, cinza.length - 1e-3))];
      if (it.estado === 'queimando') {
        FX.spawnParticle(_v, _w, rand() < 0.5 ? 0xff7a22 : 0xffb347, rand(0.3, 0.55) * p, rand(0.35, 0.6), -1.5, true);
        _w.set(rand(-a, a), rand(1.8, 2.8), rand(-a, a));
        FX.spawnParticle(_v, _w, cor, rand(0.5, 0.9) * p, rand(1.2, 1.8), -0.8);
      } else {
        FX.spawnParticle(_v, _w, cor, rand(0.35, 0.65) * p, rand(1.0, 1.6), -0.6);
      }
    }
  }

  /* normal grosseira da faísca: do centro do veículo para o ponto */
  function _normalPara(item, p) {
    const n = { x: p.x - item.pose.x, y: p.y - item.pose.y, z: p.z - item.pose.z };
    const l = Math.hypot(n.x, n.y, n.z) || 1;
    return { x: n.x / l, y: n.y / l, z: n.z / l };
  }

  return Object.assign(api, {
    /* veículo que entra e sai com um evento (js/eventosdesenho.js, solo) */
    acrescentar: novoItem, retirar(it) { const i = itens.indexOf(it); if (i >= 0) itens.splice(i, 1); },
    itens, porId, meu, raio, bloqueio, segmento, acertarBala, explosao, alcanca, saida, empurrarCorpo, fundoNosCarros,
    aplicarVida, aplicarTinta, queimar, explodir, aplicarLista, reencaixar, restaurar, devolver, update,
    TIPOS: VV.TIPOS, ARMAS: VV.DANO_BALA_MAX,
    regra: VV, // br-game.js é script clássico: a regra pura chega por aqui
  });
}
