//# allFunctionsCalledOnLoad
/* interação (tecla E): baús, bazuca, veículos — extraído de game.js; deps explícitas */
import { buildChest, assentarBaus, BRILHO, FACHO_M, TAMPA_ABERTA } from './chestmodel.js';
import { lugarDoBau, veOBau } from './baus.js';
import { pintarLista } from './inventario.js';
import { BOTAO } from './avisosdetela.js';
import { pistaDoRelevo } from './estrada.js';
import { paradasDe } from './paradas.js';

/* ================================================================
   DE ONDE SE MEDE O ALCANCE — a régua, e por que ela tem desconto.

   Fora de VR isto não é pergunta: a câmera está em cima do jogador e medir do
   corpo é medir da cabeça. Em VR passou a ser, e por uma mudança de física que
   não se discute: a parede AGORA SEGURA O COLISOR (js/xr/xrrig.js). Antes o
   passo recusado voltava para o colisor e ele atravessava 10,9623 m num pedido
   de 10 m — vetor de trapaça, não desconforto. Com a parede segurando, o corpo
   para e a cabeça segue, porque nada pode arrastar a vista de quem está de
   headset.

   A IDENTIDADE QUE DECIDE TUDO. Lendo `place()` do rig, a pose de mundo da
   cabeça é, literalmente:

       cabeça = player.pos + passoPendente + fora

   `passoPendente` é o passo físico que o jogo ainda não absorveu (drenado todo
   frame ANTES da física, com teto de 0,15 m — a 72 Hz uma caminhada rápida
   gasta ~2 cm por frame). E `fora` é EXATAMENTE o que o mundo recusou: ele só
   cresce em `devolverPasso()`, que só é chamado com a componente do passo que
   a colisão do jogo desfez.

   Ou seja: a diferença entre "medir da cabeça" e "medir do corpo" É, ponto por
   ponto, o que a parede negou ao corpo do jogador. Medido em sessão real:
   caminhada livre de 1,2 m separa **0,0000 m**; 1,8 m contra uma estrutura
   separam **1,1200 m**. Medir da cabeça crua devolveria 1,12 m de alcance
   sobre um raio de baú de 2,4 m, através da parede. A régua do servidor é
   folgada de propósito (12 m, pela posição atrasada da rede): quem segura este
   caso é a daqui.

   ENTÃO A RÉGUA É A CABEÇA, DESCONTADO O QUE O MUNDO RECUSOU. Em jogo normal
   o desconto é zero e a régua É a cabeça, que é o que o critério D2 cobra. Na
   parede o desconto é tudo, e a régua volta a ser o corpo — que é onde o
   jogador realmente está.

   TRÊS DETALHES QUE SÃO CONTRATO:

   · **Só X/Z.** `fora` só existe no plano horizontal (o rig só recusa passo
     horizontal). Levar o Y da cabeça para a conta mudaria em ~1,6 m a esfera
     de 5 m do helicóptero e a banda de 3,5 m da bazuca — retoque de gameplay
     disfarçado de correção de VR.
   · **Teto absoluto.** Fica acima do pico de encosto de parede medido
     (0,133 m). `FORA_MAX` era 0,50 m quando era limiar de CONFORTO, e este
     texto dizia que o teto ficava ABAIXO do ponto de tela preta; desde que os
     limiares da cortina passaram a sair da geometria (colisor r = 0,42 +
     near 0,08 → o outro lado aparece em 0,34 m de separação), `FORA_MAX` é
     **0,32** e o teto de alcance ficou 1 cm ACIMA dele. Isso é mais
     restritivo, não menos: no alcance máximo a tela já fechou. É a trava que
     sobrevive se um dia aparecer separação que o `fora` não explique.
   · **Sem saber a recusa, assume que foi TUDO.** Quem não fia `foraXR` fica
     com a régua no corpo, que é o comportamento de sempre. Errar para o lado
     permissivo aqui seria abrir alcance por parede em silêncio.

   Fontes e a conta do custo em docs/vr/referencia-interacao.md §8.
   ================================================================ */
export const TETO_FORA = 0.35;
export const BAU_CHEIO_S = 300;   // o baú do solo se enche de novo: a segunda volta na pista também paga
/* Guardar é SEGURAR. O segundo aperto tirava itens da bolsa de quem só queria
   pegar tudo depressa (medido: granadas 3 → 1 e kits 2 → 1). */
export const SEGURAR_S = 0.6;
/* USOU, APAGOU ("usar um baú... e o botão usar continua na tela", dono, 26/12). O que se
   acabou de usar sai da tela na hora, e por MUDO_S nada convida: sem isso o segundo toque,
   apressado, entrava no carro ao lado do baú, e dois toques no SAIR punham de volta no carro.
   O baú já usado só volta a convidar quem foi embora (mais longe do que o headset marca) e voltou. */
const MUDO_S = 0.6, FOI_EMBORA_M = 10;
const LER_S = 4;   // no celular, a caixa que ensina a sair do veículo: depois fica só o botão SAIR
/* A régua do baú, uma só: o marcador do headset (js/xr/xrinteract.js) promete o que
   esta aceita. A altura é a do PISO: baú dentro de casa traz a cota dela em `y`. */
export const ALCANCE_BAU = 2.4;
export const pisoDe = (s, heightAt) => s.y ?? heightAt(s.x, s.z);
export const alcancaBau = (P, s, piso) => Math.hypot(P.x - s.x, P.z - s.z) < ALCANCE_BAU && Math.abs(P.y - piso) < 2.2;   // do telhado de cima não se abre
const ABRE_S = 0.28, OURO_S = 0.75;   // a tampa sobe, o ouro aparece, e só então ele some
const RESPOSTA = { canal: BOTAO };

/* O CARRO QUE SE PEGA E A SUCATA QUE NÃO ("os carros que estão no posto já são carro? já é possível
   pegá-los?", dono, 31/12). São, e dá; mas o ENTRAR só aparecia a menos de ENTRA_M, e a sucata, um sedã
   largado do mesmo tamanho, não dizia nada nem respondia ao aperto: de longe os dois eram iguais. Olhando
   para um deles (a reta da vista passa a menos de LARGO_M do centro), de ENTRA_M a ATE_M o carro livre
   diz que se dirige, e a sucata, que não anda. É LEITURA: o aperto não pega carro de longe e o botão do
   celular não acende. Só depois de OLHAR_S no mesmo alvo (a vista que passa varrendo não acende nada), só
   o que se vê (a visada do embarque, a parede da sucata), e nunca por cima de uma ação. */
export const ENTRA_M = 4.5;
export const DICA = Object.freeze({ ATE_M: 15, LARGO_M: 1.4, OLHAR_S: 0.25, SUCATA: 'SUCATA · NÃO ANDA', CARRO: ' · DÁ PARA DIRIGIR', CARRO_CURTO: 'DÁ PARA DIRIGIR' });

/* CAIXA, BAÚ, HELICÓPTERO OU CARRO: perto de mais de um, o aperto é do que se OLHA (o menor ângulo
   entre a vista e o alvo). No empate (até `EMPATE_RAD` de diferença) vence a caixa: quem chega no
   terraço para abrir a caixa da bazuca não decola sem querer. `cands`: [{ x, y, z, caixa }];
   `o`/`d`: o olho e a direção da vista (unitária); sem eles, a primeira caixa, ou o primeiro. */
export const EMPATE_RAD = 8 * Math.PI / 180;
export function escolherPeloOlhar(cands, n, o, d) {
  if (n <= 1) return n ? cands[0] : null;
  let melhor = null, ang = Infinity;
  for (let i = 0; i < n; i++) {
    const c = cands[i];
    c.ang = Infinity;
    if (o && d) {
      const dx = c.x - o.x, dy = c.y - o.y, dz = c.z - o.z, L = Math.hypot(dx, dy, dz);
      c.ang = L > 1e-6 ? Math.acos(Math.max(-1, Math.min(1, (dx * d.x + dy * d.y + dz * d.z) / L))) : 0;
    }
    if (c.ang < ang) { ang = c.ang; melhor = c; }
  }
  let caixa = null;
  for (let i = 0; i < n; i++) { const c = cands[i]; if (c.caixa && c.ang <= ang + EMPATE_RAD && (!caixa || c.ang < caixa.ang)) caixa = c; }
  return caixa || melhor || cands[0];
}

export function pontoDeAlcance(out, corpo, cabeca, foraM) {
  out.copy(corpo);
  if (!cabeca) return out;
  const dx = cabeca.x - corpo.x, dz = cabeca.z - corpo.z;
  const m = Math.hypot(dx, dz);
  if (!(m > 1e-9)) return out;
  /* `foraM` não numérico = "não sei quanto o mundo recusou" → assume tudo */
  const f = Number.isFinite(foraM) ? Math.max(0, foraM) : m;
  const usa = Math.min(Math.max(0, m - f), TETO_FORA);
  out.x = corpo.x + (dx / m) * usa;
  out.z = corpo.z + (dz / m) * usa;
  return out;   // `out.y` continua sendo o do corpo, de propósito
}

export function createInteract(deps) {
  const { heightAt, groundAt, obstaclesNear, WATER_LEVEL, SFX, scene, csmMat, Structures, ui, centerMsg, arsenal, unlockWeapon, updateInvHUD, state, keys, justPressed, player, inventory, Car, Heli, tryToggleCar, getCannon, getMapToys, getSecrets, getPosto = () => null, getLanchonete = () => null, getLoja = () => null, getLuneta = () => null, getFrete = () => null, getCamas = () => null,
    /* Pose de MUNDO da cabeça (preenche e devolve o alvo), ou null fora de XR;
       e quanto o mundo recusou, em metros. Sem os dois a régua é `player.pos`,
       que é o que sempre foi. */
    cabecaXR = null, foraXR = null, Pickups = null,
    /* o olho e para onde ele olha (js/xr/xrolho.js: em VR, a cabeça no mundo), e se o pé alcança
       o veículo (desnível e visada, js/veiculos.js `alcanca`). Sem eles: a ordem de sempre, e a distância */
    olho = null, alcancaVeiculo = () => true,
    // como se chama o controle de usar no aparelho que está na mão: a tecla que o jogador escolheu, o botão da tela, o do Touch
    usar = () => 'E', toque = false } = deps;
  const pisoDoBau = s => pisoDe(s, heightAt);
  const mundo = { groundAt, heightAt, collide: Structures.collide, obstaclesNear, WATER_LEVEL };
  for (const s of Structures.chestSpots) {
    // não nasce dentro de parede, pedra nem lago: empurra o spot pra fora de
    // qualquer estrutura (collide não consome rand — seguro na fase seedada).
    // Mantém proximidade e mesh coerentes mutando o próprio spot.
    const p = { x: s.x, y: pisoDoBau(s) + 0.3, z: s.z };
    for (let i = 0; i < 4; i++) Structures.collide(p, 0.5, 0.6);
    s.x = p.x; s.z = p.z;
    const l = lugarDoBau(mundo, s.x, pisoDoBau(s), s.z);
    if (l.x !== s.x || l.z !== s.z) { s.x = l.x; s.z = l.z; if (s.y !== undefined) s.y = l.y; }
    const { group, lid, glow, loot } = buildChest(csmMat);
    group.position.set(s.x, pisoDoBau(s), s.z); group.rotation.y = l.ry;
    scene.add(group);
    /* O mesh fica guardado no próprio spot: em VR o alvo de interação é
       destacado no MUNDO (não há centro de tela onde pendurar dica), e sem a
       referência só dava pra marcar o ponto no chão, não o baú. */
    s.mesh = group; s.arte = { lid, glow, loot };
    s.cheio = true; s.abriuEm = -1; s.usado = false;
  }
  const assentar = () => assentarBaus(scene, Structures.chestSpots.map(s => ({ x: s.x, y: pisoDoBau(s), z: s.z, group: s.mesh })), groundAt);
  assentar();
  /* O BAÚ DO SOLO ENTREGA. Ele só guardava o excedente de quem já tinha: a
     primeira coisa que o jogador via ao abrir o baú do posto era "excedente
     guardado", e saía com menos do que entrou. Agora a primeira abertura dá dois
     itens (o que mais falta, js/recompensa.js) e ele se enche de novo em
     `BAU_CHEIO_S`. Vazio, volta a ser o baú de guardar. */
  let agora = 0;
  /* `s.trancado()`: por que este baú não abre ("BAÚ TRANCADO · FALTAM 12"), ou ''. Só o da mansão tem */
  const tranca = s => (s.trancado ? s.trancado() : '');
  /* o facho de quem está cheio: no capim o baú some a 9 m */
  const acender = s => { if (Pickups && Pickups.farol) Pickups.farol(s, s.cheio && !modoBR && !s.fechado ? s.mesh.position : null, FACHO_M); };
  /* cheio, fechado e aceso; vazio, de tampa aberta e apagado, como o do BR */
  function porCheio(s, cheio) {
    s.cheio = cheio; s.abriuEm = -1; if (cheio) s.usado = false;
    s.arte.lid.rotation.x = cheio ? 0 : TAMPA_ABERTA; s.arte.loot.visible = cheio; s.arte.glow.emissiveIntensity = cheio ? BRILHO.CHEIO : BRILHO.VAZIO;
    acender(s);
  }
  /* a tampa sobe em 0,28 s e o ouro fica à vista antes de sumir: trocando tudo no
     mesmo quadro, ninguém via o que havia dentro */
  function moverTampas() {
    for (const s of Structures.chestSpots) {
      if (s.abriuEm < 0) continue;
      const k = Math.min(1, (agora - s.abriuEm) / ABRE_S);
      s.arte.lid.rotation.x = TAMPA_ABERTA * k * (2 - k);
      if (agora - s.abriuEm >= OURO_S) porCheio(s, false);
    }
  }
  function abrirBau(s) {
    s.cheio = false; s.usado = true; s.abriuEm = agora; s.encheEm = s.saque ? Infinity : agora + BAU_CHEIO_S; acender(s);
    SFX.unlock();
    /* prêmio de quem dominou o morro: um por conquista, e não um a cada cinco minutos */
    if (s.saque) { Pickups.entregar({ fonte: 'bau', x: s.x, y: pisoDoBau(s), z: s.z, ...s.saque() }); return; }
    /* um de cada lado (de quem olha), na altura de quem abriu: o piso da parada é
       mais alto que o relevo, e no mesmo ponto um item escondia o outro */
    const dx = s.x - player.pos.x, dz = s.z - player.pos.z, k = 0.42 / (Math.hypot(dx, dz) || 1), y = player.pos.y + 0.75;
    Pickups.drop({ x: s.x - dz * k, y, z: s.z + dx * k }, true, 'executivo');
    Pickups.drop({ x: s.x + dz * k, y, z: s.z - dx * k }, false, 'esqueleto');
  }
  /* o aperto no baú trancado responde como se abre */
  function dizerTrancado() { SFX.empty(); centerMsg('Baú trancado: domine o morro', 2200, RESPOSTA); }
  function encherBaus() {
    for (const s of Structures.chestSpots) {
      if (!s.cheio && agora >= s.encheEm) porCheio(s, true);
      if (s.usado && Math.hypot(player.pos.x - s.x, player.pos.z - s.z) > FOI_EMBORA_M) s.usado = false;
      const fechado = !!tranca(s);
      if (fechado !== !!s.fechado) { s.fechado = fechado; acender(s); }   // o facho dele acende quando o morro cai
    }
  }
  function recomecar() { for (const s of Structures.chestSpots) porCheio(s, true); chest.medkits = chest.nades = chest.meat = 0; mudoAte = -1; }
  const chest = { medkits: 0, nades: 0, meat: 0 };

  const ITENS = [['medkits', 'medkitsMax', 1], ['nades', 'nadesMax', 1], ['meat', 'meatMax', 0]];   // item, teto da bolsa, quantos ficam nela ao guardar
  const cabe = ([k, max]) => Math.min(inventory[max] - inventory[k], chest[k]), sobra = ([k, , fica]) => Math.max(0, inventory[k] - fica);
  function mover(s, quanto, sinal, txt) {
    for (const i of ITENS) { const n = quanto(i) * sinal; inventory[i[0]] += n; chest[i[0]] -= n; }
    s.usado = true; SFX.pickup(); updateInvHUD(); centerMsg(txt, 1600, RESPOSTA);
  }
  const pegar = s => mover(s, cabe, 1, 'Baú: itens retirados'), guardar = s => mover(s, sobra, -1, 'Baú: excedente guardado (mantém 1 de cada)');
  /* o toque simples não mexe na bolsa: diz como se guarda */
  const comoGuardar = () => centerMsg(`Baú: segure ${usar()} para guardar o que sobra`, 1600, RESPOSTA);
  /* o que o aperto faz neste baú; o letreiro do headset lê daqui. `leitura`: não há o que
     apertar. "ABRIR BAÚ" num baú trancado chamava para ele no meio da luta com o chefe.
     `null`: nada a fazer aqui. Guardar só serve a quem está com a bolsa cheia de alguma coisa */
  function verboDoBau(s) {
    const porque = s.cheio && tranca(s);
    if (porque) return { txt: porque, fn: dizerTrancado, leitura: true };
    if (s.cheio && Pickups) return { txt: 'ABRIR BAÚ', fn: () => abrirBau(s) };
    if (s.usado) return null;
    if (ITENS.some(i => cabe(i) > 0)) return { txt: 'PEGAR O QUE GUARDEI', fn: () => pegar(s) };
    if (ITENS.some(([k, max]) => inventory[k] >= inventory[max])) return { txt: 'GUARDAR ITENS NO BAÚ', fn: () => guardar(s), segurar: SEGURAR_S, toque: comoGuardar };
    return null;
  }
  /* `Vector3` não é `Object3D` nem `BufferGeometry`: clonar aqui não gasta
     número do `Math.random` seedado, e a ordem de consumo do worldgen fica
     intacta. */
  const _ref = player.pos.clone(), _cab = player.pos.clone();
  let _emXR = false;
  function alcanceDe() {
    const c = cabecaXR ? cabecaXR(_cab) : null;
    _emXR = !!c;
    return pontoDeAlcance(_ref, player.pos, c, foraXR ? foraXR() : undefined);
  }

  /* E SE VÊ (js/baus.js `veOBau`, a regra do baú do BR): pela distância só, o baú das paradas, a 1,5–2,4 m
     da parede, abria do lado de fora dela, e o ouro caía do lado de dentro (test/bau-solo-parede) */
  const _fundo = { x: 0, y: 0, z: 0 }, bloqueiaBau = (a, b) => Structures.segBlocked(a, b);
  const veBau = (P, s, y) => !Structures.segBlocked || veOBau(bloqueiaBau, P, (_fundo.x = s.x, _fundo.y = y, _fundo.z = s.z, _fundo));
  /* os candidatos do aperto, reaproveitados de quadro em quadro */
  const cands = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(() => ({ x: 0, y: 0, z: 0, caixa: false, ang: 0, alvo: '', spot: null, acao: null }));
  const _d = player.pos.clone();
  const AC = { bazuca: { txt: 'PEGAR BAZUCA', fn: () => unlockWeapon(3) }, heli: { txt: 'PILOTAR HELICÓPTERO', fn: () => tryToggleCar(), veiculo: true },
    sairHeli: { txt: 'SAIR DO HELICÓPTERO', fn: () => Heli.exit(), veiculo: true, sair: true }, sairCarro: { txt: 'SAIR DO VEÍCULO', fn: () => tryToggleCar(), veiculo: true, sair: true } };
  const entrarNo = new Map();
  const entrar = v => { let a = entrarNo.get(v); if (!a) entrarNo.set(v, a = { txt: 'ENTRAR — ' + v.cfg.name, fn: () => tryToggleCar(), veiculo: true }); return a; };
  let escolhido = null, mudoAte = -1;
  function poe(n, alvo, x, y, z, caixa, acao, spot = null) {
    const c = cands[n];
    c.alvo = alvo; c.x = x; c.y = y; c.z = z; c.caixa = caixa; c.acao = acao; c.spot = spot;
    return n + 1;
  }
  function current() {
    escolhido = null;
    if (state.flying) return AC.sairHeli;
    if (state.driving) return AC.sairCarro;
    if (agora < mudoAte) return null;
    /* UMA leitura da régua por frame, e ela vale para TODOS os alvos: dois
       pontos de medida diferentes fariam o aviso citar um alvo e a ação
       resolver outro. */
    const P = alcanceDe();
    /* UM APERTO, UMA COISA. O baú do BR abre no ouvinte de teclado do br-game.js
       e este módulo não sabia: com um carro a 4,5 m, a mesma tecla abria o baú E
       entrava no carro. Quem está na tela é o baú, então o aperto é dele. */
    if (window.__BR_bauPerto) return null;
    // Canhão de Circo: vale no solo E no BR (a pé, longe de veículo/baú)
    const cannon = getCannon && getCannon();
    if (cannon) { const cp = cannon.prompt(P); if (cp) return cp; }
    const toys = getMapToys && getMapToys();
    if (toys) { const tp = toys.prompt(P); if (tp) return tp; }
    // Segredos (estojo do ninho, cofre lacrado): o próprio módulo já se
    // fecha no BR — desbloqueio de arma é SOLO, igual à bazuca abaixo.
    const secrets = getSecrets && getSecrets();
    if (secrets) { const sp = secrets.prompt(P); if (sp) return sp; }
    let n = 0;
    if (!window.__BR_active) { // BR: sem baú de guardar, sem bazuca grátis (loot vem dos baús BR)
      const bz = Structures.bazookaSpot;
      if (arsenal[3].locked && Math.hypot(P.x - bz.x, P.z - bz.z) < 2.8 && Math.abs(P.y - bz.y) < 3.5)
        n = poe(n, 'bazuca', bz.x, bz.y + 0.5, bz.z, true, AC.bazuca);
      for (const s of Structures.chestSpots) {
        const y = pisoDoBau(s), v = alcancaBau(P, s, y) && veBau(P, s, y) && verboDoBau(s);
        if (v) { n = poe(n, 'bau', s.x, y + 0.4, s.z, true, v, s); break; }
      }
    }
    /* em chamas (5 s até explodir) nenhum dos dois convida: a tela dizia "SAIA!" e, logo embaixo, "ENTRAR".
       E pela laje, pela parede ou do andar de baixo, também não (js/saida-veiculo.js) */
    // a bomba do posto com um carro ferido junto dela (js/posto.js, só no solo): segurar conserta
    const posto = getPosto(), sv = posto && posto.servico(P);
    if (sv) n = poe(n, 'bomba', sv.bomba.x, sv.bomba.y + 1.2, sv.bomba.z, true, sv.acao);
    const lanche = getLanchonete(), pd = lanche && lanche.servico(P);   // o balcão da lanchonete (js/lanchonete.js, só no solo)
    if (pd) n = poe(n, 'balcao', pd.x, pd.y, pd.z, true, pd.acao);
    const loja = getLoja(), lj = loja && loja.servico(P);              // o caixa da conveniência do posto (js/loja.js, só no solo)
    if (lj) n = poe(n, 'loja', lj.x, lj.y, lj.z, true, lj.acao);
    const luneta = getLuneta(), lu = luneta && luneta.servico(P);      // a do mirante (js/luneta.js, só no solo)
    if (lu) n = poe(n, 'luneta', lu.x, lu.y, lu.z, true, lu.acao);
    const frete = getFrete(), fr = frete && frete.servico(P);          // os ovos do celeiro (js/frete.js, só no solo)
    if (fr) n = poe(n, 'frete', fr.x, fr.y, fr.z, true, fr.acao);
    const camas = getCamas(), cm = camas && camas.servico(P);          // as das casas da estrada, de noite (js/cama.js, só no solo)
    if (cm) n = poe(n, 'cama', cm.x, cm.y, cm.z, true, cm.acao);
    const hp = Heli.group.position;
    if (!window.__BR_heliTaken && !Heli.semSustentacao && P.distanceTo(hp) < 5 && alcancaVeiculo(player.pos, Heli))
      n = poe(n, 'heli', hp.x, hp.y + 1.2, hp.z, false, AC.heli);
    const near = Car.nearest(P, true);
    if (near.d < ENTRA_M && !near.v.semMotor && alcancaVeiculo(player.pos, near.v)) {
      const g = near.v.group.position;
      n = poe(n, 'carro', g.x, g.y + 0.3, g.z, false, entrar(near.v), near.v);
    }
    const c = escolherPeloOlhar(cands, n, olho && olho.position, olho && olho.getWorldDirection(_d));
    escolhido = c;
    return c && c.acao;
  }
  /* a leitura de quem olha para um carro de longe ou para uma sucata (ver DICA), ou null */
  let sucatas = null;
  const listaDeSucatas = () => sucatas || (sucatas = (() => { const E = pistaDoRelevo(heightAt); return (E && paradasDe(E, heightAt).sucatas) || []; })());
  const dicaDoCarro = new Map(), DA_SUCATA = { txt: DICA.SUCATA, curto: DICA.SUCATA, leitura: true, em: null, fn() {} }, _dv = player.pos.clone(), _ps = player.pos.clone();
  function dica() {
    if (!olho || state.driving || state.flying || player.dead || agora < mudoAte || window.__BR_bauPerto) return null;
    const o = olho.position, d = olho.getWorldDirection(_dv), P = alcanceDe(), cheios = window.__BR_takenCars;
    let perto = Infinity, alvo = null;
    /* a que distância, AO LONGO da vista, a reta passa a menos de LARGO_M de (x, y, z); false se não passa ou se já há um mais perto */
    const naVista = (x, y, z) => {
      const dx = x - o.x, dy = y - o.y, dz = z - o.z, t = dx * d.x + dy * d.y + dz * d.z;
      return t > 0 && t < perto && dx * dx + dy * dy + dz * dz - t * t < DICA.LARGO_M * DICA.LARGO_M ? t : false;
    };
    for (let i = 0; i < Car.vehicles.length; i++) {
      const v = Car.vehicles[i], g = v.group.position;
      if (v.destruido || v.semMotor || (cheios && cheios.has(i)) || (v.piloto && v.chassisBody.velocity.lengthSquared() > 9)) continue;   // as regras do Car.nearest
      const dist = P.distanceTo(g);
      if (dist < ENTRA_M || dist > DICA.ATE_M) continue;
      const t = naVista(g.x, g.y + 0.3, g.z);
      if (t !== false) { perto = t; alvo = v; }
    }
    for (const s of listaDeSucatas()) {
      if (Math.hypot(s.x - P.x, s.z - P.z) > DICA.ATE_M || Math.abs(s.y - P.y) > 2.2) continue;
      const t = naVista(s.x, s.y + 0.8, s.z);
      if (t !== false) { perto = t; alvo = s; }
    }
    if (!alvo) return null;
    if (alvo.cfg) {
      if (!alcancaVeiculo(player.pos, alvo)) return null;
      let a = dicaDoCarro.get(alvo);
      if (!a) dicaDoCarro.set(alvo, a = { txt: alvo.cfg.name + DICA.CARRO, curto: DICA.CARRO_CURTO, leitura: true, em: alvo.group.position, fn() {} });
      return a;
    }
    return Structures.segBlocked && Structures.segBlocked(o, _ps.set(alvo.x, alvo.y + 0.8, alvo.z)) ? null : (DA_SUCATA.em = alvo, DA_SUCATA);
  }
  /* o que o aperto faz agora, para o letreiro do headset (js/xr/xrinteract.js) não prometer outra coisa.
     `false`: acabou de usar, nada convida */
  const alvoDoUsar = () => (agora < mudoAte ? false : escolhido);
  /* o texto do prompt muda quando o jogador troca de alvo, não a 60 Hz —
     reescrever innerHTML todo frame era um parse de HTML por frame */
  let promptTxt = null, promptNome = '', promptOpacity = null;
  let promptSegura = -1, promptDeSegurar = false;
  function setPrompt(c, segura = 0) {
    const txt = c ? c.txt : null, deSegurar = !!(c && c.segurar), leitura = !!(c && c.leitura);
    // no celular é por esta classe que o dedo sabe segurar a tecla (js/touchcontrols.js)
    if (deSegurar !== promptDeSegurar) { ui.prompt.classList.toggle('segurar', deSegurar); promptDeSegurar = deSegurar; }
    if (segura !== promptSegura) { ui.prompt.style.setProperty('--segura', segura); promptSegura = segura; }
    const nome = txt === null ? promptNome : leitura || (toque && c.sair) ? '' : usar();   // no veículo o botão da tela já se chama SAIR
    if (txt !== null && (txt !== promptTxt || nome !== promptNome)) {
      ui.prompt.innerHTML = nome ? `<b>${nome.replace('<', '&lt;')}</b> &nbsp;${txt}` : txt;   // no ABNT existe a tecla "<"
      promptTxt = txt; promptNome = nome;
    }
    /* no celular a caixa só recebe o dedo com '1' (js/touchcontrols.js): o que é só leitura fica um fio abaixo. O botão lê `podeUsar` */
    const op = txt === null ? '0' : leitura ? '0.95' : '1';
    if (op !== promptOpacity) { ui.prompt.style.opacity = op; promptOpacity = op; }
  }
  /* O BAÚ DE GUARDAR É DO SOLO — E NO BR ELE SAI DA TELA, NÃO SÓ DO USAR.
     `current()` já recusava o baú no BR ("loot vem dos baús BR"), mas o
     MESH continuava desenhado, com o mesmo modelo do baú de saque do BR
     (js/chestmodel.js). Eram 4 baús que não abrem, cada um a 6–11 m de um
     veículo — a praça do spawn, a cidade e as duas bases militares, onde o
     jogador pousa. Medido pelo caminho real do celular
     (test/toque-bau-carro-real.test.js): ao lado do caminhão da base, o baú
     desenhado mais perto era o falso (6,4 m, contra 9,2 m do de verdade);
     a 1,21 m dele o USAR não aparecia e a tampa ficava em 0,00 rad. Foi o
     "os baús não estavam abrindo". Tela que mostra o que não se usa é
     promessa quebrada, a mesma família do HUD que citava tecla.
     Escrito só na TROCA de modo (o BR pode ligar depois do boot), e antes do
     `return` da nave: quem olha o mapa lá de cima também não vê o falso. */
  let modoBR = null;
  function sincronizarBausDoSolo() {
    const br = !!window.__BR_active;
    if (br === modoBR) return;
    modoBR = br;
    for (const s of Structures.chestSpots) if (s.mesh) { s.mesh.visible = !br; acender(s); }
  }
  /* A bazuca do terraço, idem: na caixa só enquanto dá para levar (js/structures.js, porBazuca) */
  let naCaixa = true;
  function acompanharBazuca() {
    const sim = !window.__BR_active && arsenal[3].locked;
    if (sim !== naCaixa) Structures.porBazuca?.(naCaixa = sim);
  }
  /* a cidade cai no meio do jogo: a calçada some e o baú que estava nela ficava 30 cm no ar */
  let cidadeCaiu = false;
  function acompanharCidade() {
    const caiu = Structures.city.getState() === 'destroyed';
    if (caiu === cidadeCaiu) return;
    cidadeCaiu = caiu;
    assentar(); for (const s of Structures.chestSpots) acender(s);
  }
  function fazer(c) { c.fn(); if (!c.leitura && (!c.veiculo || c.sair)) mudoAte = agora + MUDO_S; }
  let segurando = 0;   // s de tecla no alvo de segurar; negativo = já valeu (ou começou em outro alvo): espera soltar
  function agir(c, dt) {
    if (!c || player.dead) { segurando = keys.KeyE ? -1 : 0; return; }
    const apertou = justPressed.has('KeyE');
    if (!c.segurar) { segurando = keys.KeyE ? -1 : 0; if (apertou) fazer(c); return; }
    if (!keys.KeyE) {
      /* a empunhadura do headset chega inteira num quadro, e quem a segurou foi a mão (js/xr/xrinteract.js) */
      if (_emXR && apertou && !segurando) fazer(c);
      else if (segurando > 0 || (apertou && !segurando)) c.toque();
      segurando = 0; return;
    }
    if (apertou) segurando = 0;
    if (segurando < 0) return;   // o aperto que abriu o baú não começa a guardar
    segurando += dt;
    if (segurando >= c.segurar) { segurando = -1; fazer(c); }
  }
  /* o que o aperto faz neste instante: é ele que acende o botão do celular. A caixa do meio
     da tela é outra coisa: dentro do veículo ela ensina a sair e se recolhe */
  let oferta = null, desde = 0, olhada = null, olhadaDesde = 0, acesa = null;
  /* a dica acesa agora: { curto, em }, ou null. No headset ela é o letreiro em cima do carro (js/xr/xrinteract.js) */
  const dicaNaTela = () => acesa;
  const podeUsar = () => !!oferta && !oferta.leitura;
  function update(dt, t) {
    agora = t; encherBaus(); moverTampas();
    sincronizarBausDoSolo(); acompanharBazuca();
    if (!modoBR) acompanharCidade();
    // BR: na nave/queda/espectador (freeze) não existe interação com o mundo
    if (window.__BR_freeze) { oferta = acesa = null; setPrompt(null); return; }
    const c = player.dead ? (escolhido = null) : current();
    agir(c, dt);
    if (c !== oferta) desde = t;
    oferta = c && !c.veiculo && t < mudoAte ? null : c;
    const dc = c ? null : dica();
    if (dc !== olhada) { olhada = dc; olhadaDesde = t; }
    acesa = !oferta && dc && t - olhadaDesde >= DICA.OLHAR_S ? dc : null;
    setPrompt(toque && c && c.sair && t - desde > LER_S ? null : oferta || acesa, c && c.segurar && segurando > 0 ? +(segurando / c.segurar).toFixed(2) : 0);
  }
  const renderInv = () => pintarLista(ui.invList, { inventory, player, arsenal, chest, solo: !window.__BR_active });
  /* leitura pura para QA: DE ONDE este módulo mediu neste instante. Sem isto
     não há como verificar de fora que a fiação de VR chegou — e "o teste mede
     o dublê" foi o defeito mais caro desta base. */
  const alcance = () => alcanceDe().toArray();

  return { update, renderInv, chest, alcance, verboDoBau, veBau, recomecar, alvoDoUsar, dicaNaTela, podeUsar };
}
