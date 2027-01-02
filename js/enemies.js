//# allFunctionsCalledOnLoad
/* SOLDADOS: patrulham um lugar, percebem por visão e som, investigam, chamam
   quem está ao lado, brigam de uma distância que dá para responder e voltam ao
   posto. Quem sabe o quê e quantos atiram juntos é js/mente.js; o passo é
   js/passo.js. deps explícitas. */
import * as THREE from 'three';
import { pularEscondido } from './matrizes.js';
import { corposDe, CLASSE, LONGE } from './corpos.js';
import { meleeBlocked, noHelicoptero, primeiroObstaculo, linhaLivre } from './aihelpers.js';
import { diretorDe, sorteador, noCampo, tempoDeNotar, anguloCurto, PESO } from './mente.js';
import { criarPasso, novoPasso } from './passo.js';
import { noSeed } from './meshutils.js';

export function createEnemies(deps) {
  const { state = null } = deps;
  const { CFG, clamp, lerp, rand, TAU, _v1, heightAt, groundAt = null, retaNoRelevo = null, slopeAt, terrainNormal, WATER_LEVEL, obstaclesNear, SFX, FX, scene, csmMat, Structures, addScore, addKillFeed, player, playerDamage, Pickups, lastShotInfo, Veiculos = null, worldSeed = 424242 } = deps;
  const D = diretorDe(player), sorte = sorteador(worldSeed ^ 0x501DAD);
  const passo = criarPasso({ Structures, obstaclesNear, heightAt, groundAt, WATER_LEVEL });
  /* O CORPO é de js/corpos.js: soldado, Executivo e robô, um comando de desenho
     por espécie. Aqui moravam 12 materiais e ~37 malhas por boneco, e o GLB do
     Guardião por cima. O Math.random semeado que aquela montagem consumia
     continua sendo gasto, na mesma conta: bichos e alien nascem depois. */
  const gastar = n => { while (n-- > 0) Math.random(); };
  gastar(48);
  const Corpos = corposDe(scene, csmMat);
  // farda do guarda da base, e as dos que patrulham o mapa
  const AREIA = 0x9a8a62, FARDAS = [0x5f6f45, 0x4c5a4e, 0x6b6243];

  /* LINHA DE VISÃO e LINHA DE TIRO são a mesma regra da bala do jogador:
     parede, chão e tronco (js/aihelpers.js:primeiroObstaculo). Antes a visão
     só olhava parede + 11 amostras de chão, e o TIRO não olhava nada: saía
     sempre que o soldado "via" — e ele via o OLHO de quem estava em pé (1,5 m)
     mesmo com o jogador agachado atrás de um caixote de 1,4 m, e mandava a
     bala no PEITO agachado (0,95 m), através do caixote (80 de dano medido,
     test/pve-parede.test.js). */
  const mundo = { Structures, heightAt, retaNoRelevo, obstaclesNear };
  /* QUEM DIRIGE ESTÁ DENTRO DA LATARIA: todo soldado atira no CARRO. A visada passa pela
     lataria de quem ele procura, a bala para nela, e quem está dentro sai quando pega fogo.
     Valia só para a tropa do morro: ao lado de uma base, 6,4 s matavam o motorista e
     deixavam o carro inteiro. O HELICÓPTERO está fora de alvo (js/aihelpers.js), menos para
     quem a mente manda atirar nele: `e.noAr` (js/guarnicao.js) */
  const carroDoAlvo = () => (Veiculos && state && state.driving ? Veiculos.meu() : null);
  const heliDoAlvo = e => (Veiculos && e.noAr && state && state.flying ? Veiculos.meu() : null);
  const meioDe = (v, out) => out.set(v.pose.x, v.pose.y + (v.tipo === 'heli' ? 1.15 : 0.35), v.pose.z);
  const semCarro = { Structures: { rayHit: (o, d, max) => Structures.rayHit(o, d, max, Veiculos.meu()) }, heightAt, retaNoRelevo, obstaclesNear };
  const hasLOS = (from, to) => linhaLivre(from, to, mundo);
  // o jogador está ao alcance do PvE? (morto não; no helicóptero não — ver aihelpers)
  const alcancavel = () => !player.dead && !noHelicoptero(state);
  /* onde fica a CABEÇA e o PEITO de verdade: o olho segue a câmera de
     game.js (lerp(1,62; 1,04; agachar)); o peito é o alvo de sempre do tiro */
  const olhoDoJogador = out => { out.copy(player.pos); out.y += lerp(1.62, 1.04, player.crouchT || 0); return out; };
  const peitoDoJogador = out => { out.copy(player.pos); out.y += lerp(1.5, 0.95, player.crouchT || 0); return out; };
  // temporários PRÓPRIOS: o `_v3` de game.js era o olho do jogador E o fim do
  // traçante de um tiro errado — o erro de um soldado virava a "visão" do
  // próximo da lista (o de trás da parede passava a ver o jogador)
  const _pOlho = new THREE.Vector3(), _eOlho = new THREE.Vector3(), _eFim = new THREE.Vector3(), _noAlto = new THREE.Vector3(),
    _eV = new THREE.Vector3(), _eN = new THREE.Vector3();

  /* raio em que o soldado OUVE o tiro do jogador (sentidos, lá embaixo) — e
     por isso também o raio da briga: posto não renasce dentro dele */
  const OUVIDO = 75;
  /* até onde o tiro TIRA do posto; daí até OUVIDO ele só vira a cabeça. Todo
     mundo a 75 m largando o posto a cada disparo era metade do enxame */
  const VEM_OLHAR = 45;
  const VE = 50, VE_ATENTO = 78;          // m: patrulhando, e já sabendo do jogador
  const COLEIRA = 85;                     // até onde persegue antes de voltar ao posto
  /* A ARMA DE CADA UM. A rajada se anuncia: ergue a arma, trava a mira e só `aviso` s
     depois atira. A mira segue o jogador com `atraso` s, então quem anda de lado sai dela.
     dano: por bala; rajada: balas; cadencia: s entre elas; pausa: s entre rajadas; alcance:
     m até onde entra na briga; erro: o quanto a bala abre para os lados */
  const ARMAS = {
    soldado: { dano: [6, 11], rajada: 3, cadencia: 0.13, pausa: [1.4, 2.4], alcance: 26, erro: 0.045, aviso: 0.55, atraso: 0.32 },
    pesado: { dano: [5, 9], rajada: 5, cadencia: 0.11, pausa: [1.4, 2.4], alcance: 26, erro: 0.045, aviso: 1.1, atraso: 0.576 },
  };
  const PLACA = 40;                       // o colete da farda, que segura metade do golpe até quebrar
  const CENA_S = 2;                       // acabou a cinemática, ninguém o percebe por este tempo: é o de achar de novo onde se está
  /* IA POR DISTÂNCIA. Até 60 m pensa todo quadro; até 120 m, 15 vezes por segundo;
     além, 5. Cada um no seu quadro, e entre dois pensamentos o corpo desliza até onde
     o último o pôs: quem está na tela não dá pulo. Antes, além de 160 m, a lista
     inteira pensava no mesmo quadro (65 de 65, picos de 3 ms). */
  const PERTO = 60, MEIO = 120, MEIO_S = 1 / 15, LONGE_S = 1 / 5;
  const BALA_NO_CARRO = 16, BALA_NO_HELI = 22, ALCANCE_NO_CARRO = 120;
  /* A MENTE DE FORA (`plano.mente`, js/guarnicao.js e js/chefe.js) recebe em `ordem` o que
     ele percebe e escreve ali o que ele faz neste pensamento.
     Percebe: ve (o jogador, agora), d (m até ele), rumo (o ângulo até ele), t.
     Faz: estado (o que `fsm` vai dizer), alvo {x, y, z} e vel (m/s), olhar (ângulo; null =
     para onde anda), mira (briga: ergue a arma e atira quando tiver a vez), insiste (a vez
     vale mesmo no respiro do jogador), cruzado (fogo cruzado: até quatro atiram juntos, a
     vez não esfria e a mira atrasa menos), ceu (arma para o alto: o rojão). E o andar de
     js/passo.js: chega, segue, trilho, queda, espaco */
  const ordem = { ve: false, d: 0, rumo: 0, t: 0, estado: '', alvo: null, vel: 0, olhar: null, mira: false, insiste: false, cruzado: false, ceu: false, chega: 0, segue: false, trilho: false, queda: 0, espaco: 1 };

  /* ================================================================
     O ANDAR DO POSTO É A LAJE DELE (executivos da Torre Nexus).
     O executivo não usa escada: anda no piso `plan.floorY`. Antes a
     altura era `max(terreno, floorY)` e o x/z era livre — perseguindo
     quem estava na escada ele saía da laje e entrava no POÇO, parado no
     ar sobre o lance que desce ou enterrado no que sobe (medido: 844
     quadros fora da laje em 5 sorteios, test/torre-seguranca.test.js), e
     de lá atirava para baixo por entre os degraus. As lajes do andar são
     as caixas `noCollide` de js/paredes.js com topo no piso do posto; sem
     nenhuma (a cidade caiu), vale o terreno.
     ================================================================ */
  /* UMA LISTA POR ANDAR, não uma por executivo: cada um varria as ~1 130 paredes no primeiro quadro do jogo
     (de 20 a 26 ms dele num processador 4× mais lento), e os do mesmo andar achavam as mesmas lajes */
  const lajesPorAndar = new Map();
  let lajesN = -1, lajesU = null;
  function lajesDoPosto(e) {
    if (!e.plan || e.plan.floorY === undefined) return null;
    const walls = Structures.walls;
    if (!walls) return null;
    if (lajesN !== walls.length || lajesU !== walls[walls.length - 1]) { lajesPorAndar.clear(); lajesN = walls.length; lajesU = walls[walls.length - 1]; }
    const y = e.plan.floorY;
    let lajes = lajesPorAndar.get(y);
    if (!lajes) lajesPorAndar.set(y, lajes = walls.filter(b => b.noCollide && Math.abs(b.y1 - y) < 1e-3));
    return lajes;
  }
  const sobre = (lajes, x, z) => {
    for (let i = 0; i < lajes.length; i++) {
      const b = lajes[i];
      if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return true;
    }
    return false;
  };
  /* devolve o corpo à laje se o passo deste quadro o tirou dela (desliza
     no eixo que ainda cabe); `true` = ele está na laje do posto. Quem já
     estava fora dela (a cidade caiu, ou um cenário sem a laje dele) não é
     preso: segue a regra antiga, `pisoDe` abaixo. */
  function prenderNaLaje(e, px, pz) {
    const lajes = lajesDoPosto(e);
    if (!lajes || !lajes.length) return false;
    const p = e.group.position;
    if (sobre(lajes, p.x, p.z)) return true;
    if (!sobre(lajes, px, pz)) return false;
    if (sobre(lajes, px, p.z)) { p.x = px; e.ragVel.x = 0; }
    else if (sobre(lajes, p.x, pz)) { p.z = pz; e.ragVel.z = 0; }
    else { p.x = px; p.z = pz; e.ragVel.x = 0; e.ragVel.z = 0; }
    return true;
  }
  // piso sob o corpo: a laje do posto (se está nela); fora dela, o de sempre
  function pisoDe(e, naLaje) {
    const p = e.group.position;
    if (e.plan && e.plan.y !== undefined) return groundAt(p.x, p.z, p.y + 0.3);
    const h = heightAt(p.x, p.z);
    if (!e.plan || e.plan.floorY === undefined) return h;
    return naLaje ? e.plan.floorY : Math.max(h, e.plan.floorY);
  }

  /* ================================================================
     POSTO NÃO RENASCE À VISTA. O inimigo de posto (executivo da torre,
     guarda da base) voltava em 7–12 s NO MESMO PONTO — medido no jogo: a
     9,18 m do jogador, com a linha de visada livre. Para quem estava ali
     isso é "ele não morre". A regra é a do diretor do Left 4 Dead
     (Michael Booth, "The AI Systems of Left 4 Dead", Valve, 2009): o
     nascimento procura "a spot near the Survivors, not visible to any of
     them" e os especiais usam "valid area in the AAS not visible by the
     Survivor team". Aqui: o relógio de 7–12 s continua, mas só vale com
     o posto E o corpo fora da vista do jogador e ele fora do raio da briga
     (OUVIDO). Até lá o corpo fica onde caiu. O soldado sem posto nasce
     sorteado a mais de 45 m e segue o ciclo de sempre.
     ================================================================ */
  const _post = new THREE.Vector3(), _corpo = new THREE.Vector3();
  const VISTA = CFG.VIEW_DIST || Infinity; // além da névoa nada é desenhado
  const avista = (olho, p) => olho.distanceTo(p) < VISTA && hasLOS(olho, p);
  function podeRenascer(e) {
    if (!e.plan) return true;
    const olho = olhoDoJogador(_pOlho);
    const py = e.plan.floorY !== undefined ? e.plan.floorY : heightAt(e.plan.x, e.plan.z);
    _post.set(e.plan.x, py + 1.5, e.plan.z);
    if (olho.distanceTo(_post) < OUVIDO) return false;
    if (avista(olho, _post)) return false;
    _corpo.copy(e.group.position); _corpo.y += 0.4;
    return !avista(olho, _corpo);
  }

  const NAMES = ['Sentinela', 'Vigia', 'Caçador', 'Lâmina', 'Falcão', 'Batedor'];
  const list = [];

  /* o soldado sem posto patrulhava o mapa e voltava em 7–12 s, a 45 m: matar não
     adiantava. Agora o lugar limpo fica limpo, e ele volta longe e sem ser visto */
  const VOLTA_S = [70, 110], NASCE_LONGE = 130;
  /* na criação do mundo decide o relevo de antes do morro, como nas flores: um lugar recusado
     por causa dele gastaria mais dois números, e os postos, os bichos e o visitante sairiam do lugar */
  const deAntes = heightAt.antesDaFavela || heightAt;
  function randomSpawn(relevo) {
    for (let i = 0; i < 40; i++) {
      const a = rand(TAU), r = rand(70, CFG.WORLD_SIZE * 0.42);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x - player.pos.x, z - player.pos.z) > 45 && slopeAt(x, z, relevo) < 0.5 && relevo(x, z) > WATER_LEVEL + 0.8) return { x, z };
    }
    return { x: 90, z: 90 };
  }

  /* C4 do critério AAA (docs/vr/criterio-aaa.md): humano ≈1,75 m, tolerância
     5%. O soldado comum/executivo nascia em scale 1, e `hitSpheres()` (mais
     abaixo) publica o topo da cabeça em 1,8+0,3 = 2,10 m nesse scale — 20%
     acima do alvo, sem justificativa de design escrita (diferente do
     `heavy`, que é grande de propósito — "Brutamontes"). `hitSpheres()` já
     multiplica tudo por `group.scale.y`, então corrigir o scale corrige
     malha e hitbox JUNTAS, sem dessincronizar uma da outra. 1,75/2,10 dá
     1,7500 m exato. */
  const HUMAN_SCALE = 1.75 / 2.1;

  /* `plan`: quem tem lugar marcado. Os campos estão em `criar`, no fim do arquivo */
  function makeEnemy(idx, plan) {
    const heavy = plan ? plan.tipo === 'pesado' : idx % 4 === 3, M = (plan && plan.mente) || null;
    const suit = !!(plan && plan.suit);
    const g = new THREE.Group();
    gastar(suit ? 320 : heavy ? 372 : 364);
    const placa = plan && plan.placa !== undefined ? plan.placa : !suit && !heavy && idx % 3 === 1 ? PLACA : 0;
    const veste = plan && plan.classe !== undefined ? plan.classe : suit ? CLASSE.EXECUTIVO : CLASSE.SOLDADO | (placa ? CLASSE.COLETE : idx % 2 ? CLASSE.MOCHILA : 0);   // a mochila tapava a faixa das costas
    const arma = { ...ARMAS[heavy ? 'pesado' : 'soldado'], ...(plan && plan.arma) };
    if (!Array.isArray(arma.dano)) arma.dano = [arma.dano, arma.dano];
    scene.add(pularEscondido(g));
    const e = {
      id: idx,
      heavy, suit, plan: plan || null, arma, veste, placa,
      peso: plan && plan.peso !== undefined ? plan.peso : heavy ? PESO.pesado : PESO.soldado,   // o quanto ocupa da GRADE (js/mente.js)
      maxHp: (plan && plan.vida) || (heavy ? 180 : suit ? 120 : 100),
      flinchT: 0,
      name: (suit ? 'Executivo' : plan && plan.nome ? plan.nome : plan && plan.army ? 'Soldado' : heavy ? 'Robô' : NAMES[idx % NAMES.length]) + '-' + String(idx + 1).padStart(2, '0'),
      group: g,
      corpo: Corpos.corpo((plan && plan.especie) || (heavy ? 'robo' : 'soldado'), g, { fica: !!plan, classe: veste, pele: (plan && plan.pele) || 0, cabelo: (plan && plan.cabelo) || 0,
        chao: plan && plan.y !== undefined ? (x, z) => groundAt(x, z, g.position.y + 0.3) : plan && plan.floorY !== undefined ? null : heightAt,
        tinta: plan && plan.tinta !== undefined ? plan.tinta : heavy ? 0x7d8791 : plan ? AREIA : FARDAS[idx % 3] }),
      colete: placa, socoT: -1, socou: false, nextMelee: 0,
      alive: true, health: 100,
      fsm: 'PATRULHA',
      home: { x: 0, z: 0 }, waypoints: [], wpIdx: 0,
      yaw: rand(TAU), walkPhase: rand(TAU), speedF: 0,
      lastKnown: new THREE.Vector3(),
      // losT -99: com 0 o soldado "via" o jogador nos 0,25 s iniciais do relógio
      senseAcc: rand(0.15), losT: -99, alertT: 0, agora: 0,
      burstLeft: 0, nextBurst: rand(1, 2), nextShot: 0, flashT: 0,
      ragVel: new THREE.Vector3(), deadT: 0, respawnT: 0,
      noAr: false, passo: novoPasso(), medo: 0, avisoAte: 0, provocadoAte: -99, posto: null, postoAte: 0, olharBase: 0, paradoAte: 0, chegouEm: 0, tiroOuvido: -99,
      mira: new THREE.Vector3(), miraEm: -99, preso: false, contem: 0,
      // o trecho entre dois pensamentos: de onde, até onde, onde o corpo está, quanto dura, quanto já passou e o tempo que se deve ao corpo
      de: new THREE.Vector3(), para: new THREE.Vector3(), onde: new THREE.Vector3(), deYaw: 0, dura: 0, espera: 0, deve: 0,
      hitSpheres() { return this.corpo.esferas(); },
      damage(dmg, hitPos, dir, head) {
        if (!this.alive) return false;
        const tinha = this.health + this.colete;
        if (this.colete > 0) {                    // placa: a da farda segura metade, a do plano o golpe todo; quebrada, some do corpo
          const seg = Math.min(this.colete, plan && plan.placa ? dmg : dmg * 0.5); this.colete -= seg; dmg -= seg;
          if (this.colete <= 0) { this.corpo.classe &= ~CLASSE.COLETE; if (SFX.pop) SFX.pop(); }
        }
        // o robô tem o reator nas costas: vale a pena dar a volta
        if (this.heavy && dir && dir.x * Math.sin(this.yaw) + dir.z * Math.cos(this.yaw) > 0.5) dmg *= 1.6;
        this.health -= dmg;
        this.flinchT = 1; this.corpo.sentir(hitPos, dir, dmg); // a parte atingida reage (js/reacao.js)
        // levar tiro acorda o inimigo
        if (M) M.ferido?.(this, dmg);
        this.emVao = this.health + this.colete >= tinha;      // a mente segurou a vida (o chefe do morro trocando de lugar): a tela não diz que o golpe valeu
        this.lastKnown.copy(player.pos); this.medo = 1; this.provocadoAte = D.relogio + 10; this.losT = this.agora;
        if (!M && (this.fsm === 'PATRULHA' || this.fsm === 'ALERTA')) this.fsm = 'PERSEGUIR';
        if (this.health <= 0) { this.die(dir, head ? 'na cabeça' : null); return true; }
        return false;
      },
      die(dir, headTag) {
        this.alive = false; this.dura = 0;
        this.fsm = 'MORTO';
        this.deadT = 0;
        this.corpo.morrer(dir.x, dir.z);
        this.respawnT = this.plan ? (this.plan.volta === false ? Infinity : rand(7, 12)) : sorte(...VOLTA_S);
        D.morreu(this, this.group.position.distanceTo(player.pos));
        // empurrão de tiro, não de explosão: voava 7 m
        this.ragVel.set(dir.x, 0, dir.z).normalize().multiplyScalar((this.heavy ? 0.4 : 1) * sorte(1.2, 2.4));
        this.ragVel.y = this.heavy ? 0 : sorte(0.4, 1.2);
        /* quem se rendeu (js/confronto.js) é civil: nem ponto nem abate, e a pena é a de js/procurado.js */
        if (this.desarmado) addKillFeed('<b>Você</b> ▸ civil');
        else { addKillFeed(`<b>Você</b> ▸ ${this.name}${headTag ? ' <b>· ' + headTag + '</b>' : ''}`); addScore(headTag ? 150 : 100, true); }
        if (!plan || plan.saque !== false) Pickups.drop(this.group.position, false, this.suit ? 'executivo' : this.heavy ? 'pesado' : 'soldado');   // todo inimigo entrega (js/recompensa.js); o chefe tem prêmio próprio
        if (M) M.morreu?.(this);
      },
      respawn() {
        let s = this.plan ? { x: this.plan.x, z: this.plan.z } : randomSpawn(this.jaNasceu ? heightAt : deAntes);
        for (let i = 0; this.jaNasceu && !this.plan && i < 8 && Math.hypot(s.x - player.pos.x, s.z - player.pos.z) < NASCE_LONGE; i++) s = randomSpawn(heightAt);
        this.jaNasceu = true; this.dura = 0; this.medo = 0; this.avisoAte = 0; this.paradoAte = 0; Object.assign(this.passo, novoPasso());
        this.home = s;
        this.waypoints = [];
        const wr = this.plan ? [2.5, 5] : [9, 17];
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + rand(0.6);
          this.waypoints.push({ x: s.x + Math.cos(a) * rand(wr[0], wr[1]), z: s.z + Math.sin(a) * rand(wr[0], wr[1]) });
        }
        const gy = plan && plan.floorY !== undefined ? plan.floorY : plan && plan.y !== undefined ? plan.y : heightAt(s.x, s.z);
        this.group.position.set(s.x, gy, s.z);
        this.group.rotation.set(0, this.yaw, 0);
        this.group.scale.setScalar((this.heavy ? 1.16 : HUMAN_SCALE) * ((plan && plan.escala) || 1));
        this.health = this.maxHp;
        this.alive = true;
        this.fsm = 'PATRULHA';
        this.colete = this.placa; this.corpo.classe = this.veste;
        this.corpo.viver(); this.socoT = -1;
      },
    };
    e.respawn();
    list.push(e);
    return e;
  }
  for (let i = 0; i < CFG.ENEMY_COUNT; i++) makeEnemy(i);
  for (const c of Structures.enemyCamps) makeEnemy(list.length, c); // torre + bases militares

  /* tiro do inimigo: hitscan com spread, tracer e chance de errar */
  const _eFrom = new THREE.Vector3(), _eTo = new THREE.Vector3(), _eDir = new THREE.Vector3();
  const canoDe = e => (e.heavy ? 1.2 : 1.45) * e.group.scale.y;      // a altura do cano desenhado
  /* O RISCO DA BALA para antes do olho. Ele tem 2,5 cm: a meio metro da câmera era uma
     faixa laranja atravessando a tela, em todo tiro que vinha de frente. O que passa ao
     lado (a contenção, a 1,2 m) continua passando inteiro. À queima-roupa fica só o clarão */
  const RENTE = 1.1, PARA_A = 2.2, _eR = new THREE.Vector3(), _eRumo = new THREE.Vector3();
  function risco(de, ate, heli = null) {
    _eRumo.copy(ate).sub(de); let L = _eRumo.length(); _eRumo.divideScalar(L || 1);
    /* a bala voou até `ate` (o corpo, a parede, o chão): o que quebra no caminho quebra (js/quebraveis.js). É a reta
       inteira do traçante, antes de ele ser encurtado perto do olho */
    if (deps.aoBala && L > 0) deps.aoBala(de, _eRumo, L);
    _eR.copy(heli ? meioDe(heli, _pOlho) : olhoDoJogador(_pOlho)).sub(de);
    const ao = _eR.dot(_eRumo), fora2 = _eR.lengthSq() - ao * ao;
    if (ao > 0 && fora2 < RENTE * RENTE) L = Math.min(L, ao - Math.sqrt(PARA_A * PARA_A - fora2));
    if (L > 0.4) FX.spawnTracer(de, _eR.copy(de).addScaledVector(_eRumo, L), 0xff8866);
  }
  function enemyFire(e) {
    e.flashT = 0.06;
    _eFrom.copy(e.group.position); _eFrom.y += canoDe(e);
    SFX.enemyShot(_eFrom); // som sai do cano: dá pra achar de onde levou tiro
    // mira no peito; se o peito está coberto e a cabeça não (quem espia por
    // cima da cobertura), mira na cabeça
    const heli = heliDoAlvo(e), carro = heli || carroDoAlvo();
    if (carro) meioDe(carro, _eTo);
    else { peitoDoJogador(_eTo); if (!hasLOS(_eFrom, _eTo)) olhoDoJogador(_eTo); }
    // atira para onde a MIRA está; ela persegue o corpo com atraso (ARMAS)
    _eDir.copy(_eTo).sub(_eFrom);
    if (e.miraEm > -99) { _eDir.x += e.mira.x - player.pos.x; _eDir.z += e.mira.z - player.pos.z; }
    _eDir.normalize();
    if (e.contem) {                    // contenção: passa de 1,2 a 2 m ao lado, à vista e ao ouvido, e não fere
      const lado = e.contem * sorte(1.2, 2) / Math.max(4, _eFrom.distanceTo(_eTo)), dx = _eDir.x;
      _eDir.x += _eDir.z * lado; _eDir.z -= dx * lado; _eDir.y += sorte(0, 0.02);
    } else { const abre = heli ? Math.min(e.arma.erro, 1 / _eFrom.distanceTo(_eTo)) : e.arma.erro; _eDir.x += rand(-abre, abre); _eDir.y += rand(-abre / 1.5, abre / 1.5); _eDir.z += rand(-abre, abre); }
    _eDir.normalize();
    if (carro) return tiroNoCarro(carro);
    // aproximação mais próxima do raio ao alvo
    _eV.copy(_eTo).sub(_eFrom);
    const proj = Math.max(0, _eV.dot(_eDir));
    _eFim.copy(_eFrom).addScaledVector(_eDir, proj);
    const miss = _eFim.distanceTo(_eTo);
    const range = _eFrom.distanceTo(_eTo);
    const acerta = miss < 0.5 && !e.contem && alcancavel();
    const ate = acerta ? proj : range + rand(2, 8);
    // a bala voa pela reta SORTEADA: parede, chão ou tronco no caminho param ela ali
    let bate = primeiroObstaculo(_eFrom, _eDir, ate, mundo);
    /* ...e o ACERTO vai para o corpo (_eTo), que é por onde o traçante passa
       e onde o dano cai. A reta sorteada só chega a 0,5 m dele: ela pode
       passar ao lado de um obstáculo que a reta até o corpo atravessa —
       medido no jogo real, 6 acertos com o traçante 1,0–1,3 cm dentro de um
       degrau da escada da Torre Nexus. Acerto exige as DUAS livres. */
    if (bate >= ate && acerta) {
      _eV.copy(_eTo).sub(_eFrom).normalize();
      const bateNoCorpo = primeiroObstaculo(_eFrom, _eV, range, mundo);
      if (bateNoCorpo < range) { _eDir.copy(_eV); bate = bateNoCorpo; }
    }
    if (bate < ate || (acerta && bate < range)) {
      _eFim.copy(_eFrom).addScaledVector(_eDir, bate);
      risco(_eFrom, _eFim);
      SFX.passagem?.(_eFrom, _eFim);
      deps.somImpacto?.(_eFim);
      FX.burst(_eFim, _eN.copy(_eDir).negate(), 'spark');
      return;
    }
    if (acerta) {
      risco(_eFrom, _eTo);
      playerDamage(rand(...e.arma.dano) | 0, _eFrom, { type: 'enemy' });
    } else {
      _eFim.copy(_eFrom).addScaledVector(_eDir, ate);
      _eFim.y = Math.max(_eFim.y, heightAt(_eFim.x, _eFim.z));
      risco(_eFrom, _eFim);
      SFX.passagem?.(_eFrom, _eFim);
      if (_eFim.y <= heightAt(_eFim.x, _eFim.z) + 0.1) {
        deps.somImpacto?.(_eFim);
        terrainNormal(_eFim.x, _eFim.z, _eN); FX.burst(_eFim, _eN, 'dirt');
      }
    }
  }

  /* o dano é da LATARIA (js/veiculo-vida.js): quem dirige não se fere, vê o carro
     soltar fumaça, pegar fogo e tem 5 s para pular fora */
  function tiroNoCarro(carro) {
    const h = Veiculos.raio(_eFrom, _eDir, ALCANCE_NO_CARRO), ate = h ? h.t : ALCANCE_NO_CARRO, bate = primeiroObstaculo(_eFrom, _eDir, ate, semCarro);
    _eFim.copy(_eFrom).addScaledVector(_eDir, Math.min(bate, ate));
    const noHeli = carro.tipo === 'heli';
    risco(_eFrom, _eFim, noHeli ? carro : null); SFX.passagem?.(_eFrom, _eFim);
    if (bate < ate) { deps.somImpacto?.(_eFim); FX.burst(_eFim, _eN.copy(_eDir).negate(), 'spark'); }
    else if (h && h.alvo === carro) { SFX.impacto?.(_eFim, 'metal'); Veiculos.acertarBala(carro, noHeli ? BALA_NO_HELI : BALA_NO_CARRO, 'FUZIL', _eFim, _eFrom); }
  }

  /* quem viu avisa quem está ao lado: os dois mais próximos, não o mapa */
  function chamar(e, t) {
    let n = 0;
    for (const o of list) {
      if (o === e || !o.alive || o.fsm !== 'PATRULHA' || n >= 2) continue;
      if (o.group.position.distanceTo(e.group.position) > 20 || Math.abs(o.group.position.y - e.group.position.y) > 2.5) continue;
      o.fsm = 'ALERTA'; o.alertT = t; o.chegouEm = 0; o.lastKnown.copy(e.lastKnown); n++;
    }
  }

  function deslizar(e, dt) {
    const k = Math.min(1, e.espera / e.dura);
    e.group.position.lerpVectors(e.de, e.para, k);
    e.group.rotation.y = e.deYaw + anguloCurto(e.yaw - e.deYaw) * k;
    e.onde.copy(e.group.position); e.corpo.quadro(dt + e.deve); e.deve = 0;
  }

  function update(dt, t) {
    D.passo(t);
    /* A DESTRUIÇÃO DA CIDADE toma a câmera e o comando por 12 s, e parado no meio do morro o
       jogador levava de 123 a 290 de dano sem poder fazer nada. Enquanto ela dura cada um
       espera onde está: só cegos, cinco já o cercavam quando a vista voltava (no BR isto não roda) */
    const cena = !!(state && state.cinematic);
    if (cena) D.graca(CENA_S);
    for (const e of list) {
      const g = e.group;

      /* ---------- morto: ragdoll falso ----------
         O corpo cai no chão EM QUE MORREU e bate em parede: antes ele só
         conhecia o terreno — o executivo do 3º andar voava 7,6 m, passava
         pela fachada e caía 6,8 m até a rua. O tombo é de js/corpos.js; o de
         posto fica caído até poder renascer fora da vista (podeRenascer). */
      if (!e.alive) {
        e.deadT += dt; if (!e.corpo.caido) e.corpo.morrer(0, 1); e.corpo.quadro(dt);
        if (e.deadT < 1.5) {
          const px = g.position.x, pz = g.position.z;
          e.ragVel.y -= 18 * dt;
          g.position.addScaledVector(e.ragVel, dt);
          Structures.collide(g.position, 0.3, 0.6);
          const naLaje = prenderNaLaje(e, px, pz);
          const gy = pisoDe(e, naLaje);
          if (g.position.y < gy) { g.position.y = gy; e.ragVel.multiplyScalar(0.6); e.ragVel.y = 0; }
        } else {
          e.respawnT -= dt;
          if (e.respawnT <= 0) {
            if (podeRenascer(e)) { g.rotation.set(0, 0, 0); e.respawn(); }
            else e.respawnT = 0.5; // olha de novo daqui a meio segundo
          }
        }
        continue;
      }

      const dPlayer = g.position.distanceTo(player.pos), M = e.plan && e.plan.mente;
      e.agora = t;

      /* atropelamento: js/atropelar.js (a lataria contra o corpo, dano pela velocidade) */
      /* guarda de lugar distante dorme: não pensa nem anda, só termina o passo que estava dando */
      if (e.plan && dPlayer > e.plan.dorme) { e.dura = 0; if (dPlayer < LONGE) e.corpo.quadro(dt); continue; }
      if (e.dura && (g.position.x !== e.onde.x || g.position.z !== e.onde.z)) { e.dura = 0; Object.assign(e.passo, novoPasso()); }   // alguém o pôs em outro lugar: sem embalo nem rota de lá
      if (e.dura) {
        e.espera += dt;
        if (e.espera < e.dura) { if (e.corpo.visto) deslizar(e, dt); else e.deve += dt; continue; }   // fora da tela não há o que deslizar
        g.position.copy(e.para);
      }
      /* q é o tempo que este pensamento resolve: até o próximo, e não desde o anterior.
         O primeiro dura uma fração própria de cada um, para não pensarem juntos */
      const faixa = dPlayer > MEIO ? LONGE_S : dPlayer > PERTO ? MEIO_S : 0, sobra = e.dura ? Math.min(e.espera - e.dura, faixa * 0.9) : 0;
      const q = !faixa ? dt : e.dura ? faixa : faixa * (0.1 + 0.9 * (e.id * 0.618 % 1));
      if (faixa) { e.de.copy(g.position); e.deYaw = e.yaw; }

      /* ---------- sentidos (escalonado p/ performance) ---------- */
      e.senseAcc += q;
      const rumoP = Math.atan2(player.pos.x - g.position.x, player.pos.z - g.position.z), heli = heliDoAlvo(e), podeVer = (heli ? !player.dead : alcancavel()) && !D.emGraca;
      const dAlvo = heli ? meioDe(heli, _noAlto).distanceTo(g.position) : dPlayer;      // voando, player.pos é o chão debaixo dele
      let sees;
      if (e.senseAcc > 0.16) {
        const passou = Math.min(0.4, e.senseAcc), sabe = e.fsm !== 'PATRULHA';
        e.senseAcc = 0;
        const alcance = (sabe ? VE_ATENTO : VE) * ((e.plan && e.plan.ve) || 1) * (1 - 0.35 * ((scene.userData && scene.userData.noite) || 0));
        // vê a CABEÇA (olho da câmera), não um olho fixo de quem está em pé
        // e o helicóptero, do CANO: atrás do parapeito o olho passava por cima e a rajada inteira parava no muro
        const ve = podeVer && (heli || (dPlayer < alcance && (sabe || noCampo(dPlayer, anguloCurto(rumoP - e.yaw), alcance, false)))) &&
          linhaLivre(_eOlho.set(g.position.x, g.position.y + (heli ? canoDe(e) : 1.7 * g.scale.y), g.position.z), heli ? _noAlto : olhoDoJogador(_pOlho), heli || carroDoAlvo() ? semCarro : mundo);
        e.medo = ve ? Math.min(1, e.medo + passou / tempoDeNotar(dPlayer, alcance, player.crouchT || 0)) : Math.max(0, e.medo - passou / 3.5);
        sees = ve && (sabe || e.medo >= 1);
        if (ve && !sees && e.medo > 0.3) e.olharPara = rumoP;            // desconfiou: para e encara
        else if (e.medo <= 0.3) e.olharPara = null;
        if (sees) { e.lastKnown.copy(player.pos); e.losT = t; }
        if (podeVer && !sabe) {
          /* passo perto e tiro por perto. Dois vão ver (D.podeInvestigar), o resto encara o lado do barulho */
          const passos = dPlayer < D.passos, tiro = lastShotInfo.t > t - 0.4 && lastShotInfo.t !== e.tiroOuvido;
          const dTiro = tiro ? g.position.distanceTo(lastShotInfo.pos) : Infinity;
          if (passos) e.medo = Math.min(1, e.medo + passou * 1.1);
          if ((passos && e.medo > 0.6) || dTiro < OUVIDO) {
            if (tiro) e.tiroOuvido = lastShotInfo.t;
            const erro = Math.min(dPlayer, dTiro) * 0.1;
            e.lastKnown.copy(tiro ? lastShotInfo.pos : player.pos);
            e.lastKnown.x += sorte(-erro, erro); e.lastKnown.z += sorte(-erro, erro);
            if (M) M.ouviu?.(e, tiro, t);
            else if ((passos || dTiro < VEM_OLHAR) && D.podeInvestigar(e, Math.min(dPlayer, dTiro))) { e.fsm = 'ALERTA'; e.alertT = t; e.chegouEm = 0; }
            else { e.olharPara = Math.atan2(e.lastKnown.x - g.position.x, e.lastKnown.z - g.position.z); e.paradoAte = t + 2.5; }
          }
        }
      } else {
        sees = t - e.losT < 0.25;
      }

      /* ---------- FSM ---------- */
      let moveTarget = null, moveSpeed = 0, aiming = false, olhar = null;
      if (e.fsm !== 'PATRULHA') { e.wpMelhor = undefined; e.olharPara = null; } // volta à patrulha com o relógio zerado
      if (cena) e.burstLeft = 0;
      else if (M) {
        ordem.ve = sees; ordem.d = dAlvo; ordem.rumo = rumoP; ordem.t = t;
        ordem.estado = e.fsm; ordem.alvo = ordem.olhar = null; ordem.vel = ordem.queda = 0; ordem.chega = 0.6; ordem.espaco = 1; ordem.mira = ordem.insiste = ordem.cruzado = ordem.segue = ordem.trilho = ordem.ceu = false;
        M.decidir(e, q, ordem);
        e.fsm = ordem.estado; moveTarget = ordem.alvo; moveSpeed = ordem.vel; aiming = ordem.mira; olhar = ordem.olhar;
        if (!aiming && (e.burstLeft || e.avisoAte)) { e.burstLeft = e.avisoAte = 0; D.soltar(e); }
      } else switch (e.fsm) {
        case 'PATRULHA': {
          const wp = e.waypoints[e.wpIdx];
          const dWp = Math.hypot(wp.x - g.position.x, wp.z - g.position.z);
          /* PRESO: o ponto sorteado pode ficar atrás de uma parede ou no bolso
             entre dois caixotes (semente 1: guarda da base 103 s parado em
             120 s — test/pve-predios.test.js). js/passo.js contorna; se nem ele
             chega 0,5 m mais perto em 6 s, desiste do ponto e vai ao próximo. */
          if (e.wpMelhor === undefined || dWp < e.wpMelhor - 0.5) { e.wpMelhor = dWp; e.wpDesde = t; }
          if (sees) { e.fsm = 'PERSEGUIR'; chamar(e, t); break; }
          if (e.olharPara !== null && e.olharPara !== undefined) { olhar = e.olharPara; e.wpDesde = t; if (e.medo <= 0.3 && t > e.paradoAte) e.olharPara = null; break; }
          if (t < e.paradoAte) { olhar = e.olharBase + Math.sin(t * 0.8 + e.id) * 0.9; e.wpDesde = t; break; }
          if (dWp < 1.6 || e.preso || t - e.wpDesde > 6) {
            e.wpIdx = (e.wpIdx + 1) % e.waypoints.length;
            e.wpMelhor = undefined;
            // chegou: para, olha em volta e só então segue
            if (dWp < 1.6) { e.paradoAte = t + sorte(1.5, 5); e.olharBase = e.yaw; }
          }
          moveTarget = wp; moveSpeed = Math.hypot(e.home.x - g.position.x, e.home.z - g.position.z) > 30 ? 2.6 : 1.9;
          break;
        }
        case 'ALERTA': {
          if (sees) { e.fsm = 'PERSEGUIR'; chamar(e, t); break; }
          const dL = Math.hypot(e.lastKnown.x - g.position.x, e.lastKnown.z - g.position.z);
          if (t - e.alertT < 0.6) olhar = Math.atan2(e.lastKnown.x - g.position.x, e.lastKnown.z - g.position.z);   // para, vira, vai
          else if (dL > 2 && !e.preso && !e.chegouEm) { moveTarget = e.lastKnown; moveSpeed = 2.6; }
          else { if (!e.chegouEm) { e.chegouEm = t; e.olharBase = e.yaw; } olhar = e.olharBase + Math.sin((t - e.chegouEm) * 1.6) * 1.2; }
          if ((e.chegouEm && t - e.chegouEm > 5) || t - e.alertT > 18) { e.fsm = 'PATRULHA'; e.chegouEm = 0; e.medo = 0; }
          break;
        }
        case 'PERSEGUIR': {
          e.miraEm = -99;
          const dCasa = Math.hypot(e.home.x - g.position.x, e.home.z - g.position.z);
          if (sees && dPlayer < e.arma.alcance) { e.fsm = 'ATACAR'; e.posto = null; break; }
          if (dCasa > COLEIRA && dPlayer > e.arma.alcance && D.relogio > e.provocadoAte) { e.fsm = 'PATRULHA'; e.medo = 0; break; }
          if (!sees && t - e.losT > 4) { e.fsm = 'ALERTA'; e.alertT = t; e.chegouEm = 0; break; }
          moveTarget = sees ? player.pos : e.lastKnown; moveSpeed = 4.2;
          break;
        }
        case 'ATACAR': {
          aiming = true; olhar = rumoP;
          if (!sees || dPlayer > e.arma.alcance + 8) { e.fsm = 'PERSEGUIR'; e.burstLeft = 0; e.avisoAte = 0; D.soltar(e); break; }
          /* não fica plantado nem cola: troca de lugar entre uma rajada e outra,
             a uma distância que dá para responder. Atirando, fica parado */
          if (!e.burstLeft && !e.avisoAte && dPlayer > 3) {
            if (!e.posto || t > e.postoAte || e.preso) {
              // no descanso, quem está perto abre
              const R = clamp(dPlayer, D.calmo ? 13 : 9, 20), a = rumoP + Math.PI + sorte(0.25, 0.6) * (sorte() < 0.5 ? -1 : 1);
              e.posto = { x: player.pos.x + Math.sin(a) * R, z: player.pos.z + Math.cos(a) * R }; e.postoAte = t + sorte(2.5, 5);
            }
            moveTarget = e.posto; moveSpeed = 1.8;
          }
          break;
        }
      }

      /* ---------- locomoção ---------- */
      moveSpeed *= e.heavy ? 0.62 : 1;           // o robô é lento e não para de vir
      const px = g.position.x, pz = g.position.z, py = g.position.y, naLaje0 = !!(e.plan && e.plan.floorY !== undefined);
      e.passo.yaw = e.yaw;
      const como = { olhar: aiming || (sees && !M) ? rumoP : olhar, r: 0.42, h: 1.9, giro: e.heavy ? 1.9 : e.fsm === 'PATRULHA' ? 3 : 6,
        chega: M ? ordem.chega : e.fsm === 'PATRULHA' ? 1 : 0.6, vizinhos: list, eu: e, piso: naLaje0 ? py : null, queda: M ? ordem.queda : 0, segue: !!M && ordem.segue, trilho: !!M && ordem.trilho, espaco: M ? ordem.espaco : 1, evita: alcancavel() ? player.pos : null };
      // o pensamento de longe vale 0,2 s: em passos de 0,1, senão o corpo salta para o outro lado da parede fina
      for (let s = q; s > 1e-6; s -= 0.1) passo.andar(e.passo, g.position, moveTarget, moveSpeed, Math.min(s, 0.1), como);
      e.preso = e.passo.preso;
      if (naLaje0) g.position.y = pisoDe(e, prenderNaLaje(e, px, pz));
      e.yaw = e.passo.yaw;
      if (dPlayer <= 45) deps.somDosPassos?.(e, Math.hypot(g.position.x - px, g.position.z - pz), q);
      const cruzado = !!M && ordem.cruzado;
      if (aiming) {     // a mira persegue o corpo com atraso
        if (e.miraEm < t - 0.5) e.mira.copy(player.pos); else e.mira.lerp(player.pos, 1 - Math.exp(-q / (e.arma.atraso * (cruzado ? 0.45 : 1))));
        e.miraEm = t;
      }

      /* ---------- orientação + animação procedural ---------- */
      e.speedF = clamp(e.passo.vel / 4.2, 0, 1);
      e.flinchT = Math.max(0, e.flinchT - dt * 3.2);
      e.passo.andou = 0;
      g.rotation.set(0, e.yaw, 0);
      const C = e.corpo, pose = C.pose, atirando = e.avisoAte || e.burstLeft > 0;
      const ceu = !!M && ordem.ceu;
      pose.mira = ceu ? 1 : aiming ? (atirando ? 1 : 0.7) : e.fsm === 'ALERTA' ? 0.35 : 0;
      pose.alto = ceu ? 1.15 : aiming ? clamp(Math.atan2((heli ? _noAlto.y : player.pos.y + 1.3) - (g.position.y + 1.45 * g.scale.y), Math.max(1, dPlayer)), -0.6, heli ? 1.15 : 0.6) : 0;
      const desvio = e.fsm === 'PATRULHA' ? Math.sin(t * 0.6 + e.id) * 0.35 : clamp(anguloCurto(rumoP - e.yaw), -0.9, 0.9);
      pose.cabeca += (desvio - pose.cabeca) * Math.min(1, q * 5);
      pose.aviso = e.avisoAte ? clamp(1 - (e.avisoAte - t) / e.arma.aviso, 0, 1) : 0;
      e.dura = faixa ? q : 0;
      if (faixa) { e.para.copy(g.position); e.espera = Math.min(sobra, q * 0.9); deslizar(e, dt); } else { C.quadro(q); e.deve = 0; }

      /* ---------- colou nele: coronhada (o robô, o punho) ----------
         recolhe por meio segundo e só então estica. Era um setTimeout de
         380 ms: corria com o jogo pausado. */
      if (e.socoT >= 0) {
        e.socoT += q / 0.95; pose.golpe = e.socoT;
        if (!e.socou && e.socoT > 0.55) {
          e.socou = true;
          if (alcancavel() && !carroDoAlvo() && dPlayer < 2.5 && Math.abs(anguloCurto(rumoP - e.yaw)) < 0.8 && !meleeBlocked(g, player.pos, Structures, obstaclesNear))
            playerDamage(e.heavy ? 16 : 9, g.position, { type: 'enemy' });
        }
        if (e.socoT >= 1) { e.socoT = pose.golpe = -1; }
      } else if (aiming && !e.suit && !(e.plan && e.plan.soco === false) && dPlayer < 2.2 && t >= e.nextMelee && !atirando && alcancavel() && !carroDoAlvo() && !meleeBlocked(g, player.pos, Structures, obstaclesNear)) {
        e.nextMelee = t + 2.4; e.socoT = 0; e.socou = false;
      }

      /* ---------- ataque em rajadas ----------
         contra a lataria valem quatro de cada vez, e não dois: quem está dentro não se fere */
      const peso = cruzado || carroDoAlvo() ? 1 : e.peso, A = e.arma;
      if (aiming && e.socoT < 0) {
        if (e.burstLeft > 0) {
          if (t >= e.nextShot) { e.burstLeft--; e.nextShot = t + A.cadencia; enemyFire(e); if (!e.burstLeft) D.soltar(e, cruzado ? 0 : sorte(0.8, 1.2)); }
        } else if (e.avisoAte) {
          if (!e.contem) D.pedir(e, peso, dAlvo, true);
          if (t >= e.avisoAte) { e.avisoAte = 0; e.burstLeft = A.rajada; e.nextShot = t; e.nextBurst = t + rand(...A.pausa); }
        } else if (t >= e.nextBurst) {
          // só ergue a arma quem tem a vez; os outros se mexem e esperam
          const vez = D.pedir(e, peso, dAlvo, D.relogio < e.provocadoAte || dPlayer < (M ? 5 : 9) || (!!M && ordem.insiste));   // no beco todo mundo está a 9 m
          e.contem = vez || heli || e.heavy || !D.conter(dPlayer, sorte) ? 0 : sorte() < 0.5 ? -1 : 1;
          if (vez || e.contem) { e.avisoAte = t + A.aviso; if (SFX.enemyAim) SFX.enemyAim(g.position); }
          else e.nextBurst = t + 0.35;
        }
      } else e.avisoAte = 0;
      e.flashT = Math.max(0, e.flashT - dt);
      pose.fogo = e.flashT > 0;
    }
  }

  /* partida nova sem recarregar a página (game.js): o instantâneo repõe vida,
     posto e posição; isto repõe o que é daqui — memória, golpe, placa e corpo */
  function recomecar() {
    for (const e of list) {
      Object.assign(e.passo, novoPasso()); e.corpo.viver(); e.dura = 0;
      e.medo = e.avisoAte = e.paradoAte = e.nextMelee = e.miraEm = e.contem = 0; e.provocadoAte = e.tiroOuvido = e.losT = -99; e.socoT = -1; e.posto = null;
      e.colete = e.placa; e.corpo.classe = e.veste; e.noAr = false;
    }
  }

  /* SOLDADO A MAIS, pedido por quem guarda um lugar (js/guarnicao.js, js/chefe.js). Antes
     do instantâneo da partida (game.js), que repõe a lista por ÍNDICE. O plano:
       x, y, z   o posto, no piso dele        tipo    'soldado' ou 'pesado' (o robô)
       nome, tinta (0xrrggbb)                 vida    (100; pesado 180)
       escala    1 = gente de 1,75 m          classe  bits de CLASSE, no lugar dos da farda
       placa     segura o golpe INTEIRO antes da vida, e quebrada tira o bit COLETE
       arma      o que mudar de ARMAS         peso    na GRADE de js/mente.js (2; pesado 3)
       volta     false: morto, não renasce    dorme   m: mais longe que isso não pensa
       ve        multiplica a vista (50 m; 78 já sabendo do jogador)
       saque     false: não larga item ao morrer (o prêmio dele é outro)
       especie   o corpo de js/corpos.js ('civil': o motorista armado, js/confronto.js), com `pele` e `cabelo`
       soco      false: não dá coronhada (o corpo dele não tem o golpe)
       mente     { decidir(e, dt, ordem), ferido?(e, dano), ouviu?(e, tiro, t), morreu?(e) }
                 no lugar da patrulha; `ordem` está lá em cima */
  const criar = plano => noSeed(() => makeEnemy(list.length, plano));

  /* a linha de tiro de um ponto a outro, pela regra de quem atira; o veículo do jogador não conta */
  const visada = (a, b) => linhaLivre(a, b, semCarro);

  return { list, update, recomecar, criar, reto: passo.reto, visada };
}
