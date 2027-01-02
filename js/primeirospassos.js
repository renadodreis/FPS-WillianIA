//# allFunctionsCalledOnLoad
/* ================================================================
   PRIMEIROS PASSOS — o jogo ensina a jogar, um passo por vez.

   O passo só avança quando o jogador FAZ (ou desiste, no teto de tempo). E
   "fez" sai do ESTADO do jogo — andou metros, a munição desceu, a recarga
   começou —, nunca da tecla apertada: tecla remapeada, gesto do headset e
   botão da tela passam pela mesma régua, e quem já sabe jogar risca os passos
   sem nem vê-los.

   Quatro partes, e só a última toca em DOM:
     · PASSOS          os passos, como dados;
     · criarMedidor    o que o jogador já fez, medido quadro a quadro;
     · criarMotor      qual passo está na tela, e por quanto tempo;
     · criarPrimeirosPassos  a tela (aviso do headset ou cartão no DOM).

   A mensagem do jogo manda: `calar(ms)` tira a dica da tela e ela só volta
   depois que a mensagem acabar. Nada nasce no boot nem consome Math.random.
   ================================================================ */

export const CHAVE = 'callofai_passos';
export const TETO_MS = 15000;      // sem fazer nada, o passo desiste e vem o próximo
export const FEITO_MS = 1100;      // o ✓ fica este tempo
export const INICIO_MS = 1200;     // folga depois de nascer: a vista ainda está assentando
export const DESCANSO_MS = 20000;  // entre uma dica de ocasião e a anterior
const VOLTA_MS = 6000;             // passo interrompido volta com pelo menos isto de tela
const GRAU = Math.PI / 180;

/* o botão do Touch que faz cada coisa (js/xr/xrinput.js) */
export const NO_TOUCH = Object.freeze({ jump: 'A', use: 'X', reload: 'Y', trocar: 'B', mover: 'ANALÓGICO ESQ.' });

/* `quest`/`pc`/`toque`: o texto na língua de cada controle (string ou função de
   `c` = { tecla(id), botao(act), e }). Sem texto = o passo não existe ali.
   `[X]` vira tecla desenhada. No headset cabem 2 linhas de ~26 letras.
   `feito(f)`: f é o que o medidor viu. `pode(e)`: dá para fazer agora?
   `info`: passo só de leitura — fica este tempo e sai sem ✓.
   `alvo`: o que acende na tela do celular. */
export const PASSOS = Object.freeze([
  { id: 'olhar', nome: 'Olhar', modos: ['solo', 'br'],
    quest: 'Empurre o analógico direito para virar',
    pc: 'Mova o mouse para olhar em volta',
    toque: 'Arraste o dedo no lado direito da tela para olhar',
    pode: e => e.plataforma !== 'quest' || e.giroLigado,
    feito: f => (f.plataforma === 'quest' ? f.girou >= 20 : f.olhou >= 25) },
  { id: 'andar', nome: 'Andar', modos: ['solo', 'br'], alvo: '#tcMove',
    quest: 'Empurre o analógico esquerdo para andar',
    pc: c => `Ande com [${c.tecla('moveForward')}] [${c.tecla('moveLeft')}] [${c.tecla('moveBack')}] [${c.tecla('moveRight')}]`,
    toque: 'Empurre o analógico da esquerda para andar',
    feito: f => f.andou >= 3 },
  { id: 'bau', nome: 'Baú aberto', modos: ['br'], teto: 30000, alvo: '[data-act="use"]',
    quest: `Ache um baú e aperte ${NO_TOUCH.use} para abrir`,
    pc: c => `Ache um baú e aperte [${c.tecla('use')}] para abrir: é dele que saem as armas`,
    toque: c => `Ache um baú e toque em [${c.botao('use')}]: é dele que saem as armas`,
    feito: f => f.baus > 0 },
  { id: 'gas', nome: 'Gás', modos: ['br'], info: 8000,
    quest: c => (c.e.gasInverso ? 'O gás cresce do centro: fique longe dele' : 'O gás fecha o mapa: fique dentro do círculo'),
    pc: c => (c.e.gasInverso ? 'O gás cresce a partir do centro: fique longe dele' : 'O gás fecha o mapa: fique dentro do círculo'),
    toque: c => (c.e.gasInverso ? 'O gás cresce a partir do centro: fique longe dele' : 'O gás fecha o mapa: fique dentro do círculo'),
    pode: e => e.gas },
  { id: 'atirar', nome: 'Atirar', modos: ['solo', 'br'], alvo: '[data-act="fire"]',
    quest: 'Aperte o gatilho direito para atirar',
    pc: 'Clique com o botão esquerdo do mouse para atirar',
    toque: c => `Toque em [${c.botao('fire')}] para atirar`,
    pode: e => !e.corpoACorpo,
    feito: f => f.tiros > 0 },
  { id: 'mirar', nome: 'Mirar', modos: ['solo', 'br'], alvo: '[data-act="ads"]',
    quest: 'Segure o gatilho esquerdo para mirar',
    pc: 'Segure o botão direito do mouse para mirar',
    toque: c => `Toque em [${c.botao('ads')}] para mirar`,
    pode: e => !e.corpoACorpo,
    feito: f => f.mirou },
  { id: 'recarregar', nome: 'Recarregar', modos: ['solo', 'br'], alvo: '[data-act="reload"]',
    quest: `Aperte ${NO_TOUCH.reload} para recarregar`,
    pc: c => `Aperte [${c.tecla('reload')}] para recarregar`,
    toque: c => `Toque em [${c.botao('reload')}] para recarregar`,
    pode: e => !e.corpoACorpo && e.pente < e.penteMax && e.reserva > 0,
    feito: f => f.recargas > 0 },
  { id: 'trocar', nome: 'Trocar de arma', modos: ['solo', 'br'], alvo: '[data-act="swap"]',
    quest: 'Aperte B para trocar de arma',
    pc: 'Troque de arma com os números ou a roda do mouse',
    toque: 'Toque na arma da sua mão e escolha outra',
    pode: e => e.armas >= 2,
    feito: f => f.trocas > 0 },
  { id: 'correr', nome: 'Correr', modos: ['solo', 'br'], teto: 10000, alvo: '#tcMove',
    quest: 'Clique o analógico esquerdo para correr',
    pc: c => `[${c.tecla('sprint')}] corre · [${c.tecla('jump')}] pula · [${c.tecla('crouch')}] agacha`,
    toque: c => `Analógico até o fim corre · [${c.botao('jump')}] pula · [${c.botao('crouch')}] agacha`,
    feito: f => f.correuMs >= 500 || (f.plataforma !== 'quest' && (f.pulou || f.agachou)) },
  { id: 'pular', nome: 'Pular e agachar', modos: ['solo', 'br'], teto: 10000,
    quest: `${NO_TOUCH.jump} pula · analógico direito para baixo agacha`,
    feito: f => f.pulou || f.agachou },
  { id: 'missao', nome: 'Missão', modos: ['solo'], info: 9000,
    quest: c => `MISSÃO: ${c.e.missao}`,
    pc: c => `MISSÃO: ${c.e.missao}`,
    toque: c => `MISSÃO: ${c.e.missao}`,
    sub: c => (c.e.missaoDist > 0 ? `Siga a estrela dourada no radar, a ${Math.round(c.e.missaoDist / 5) * 5} m` : ''),
    pode: e => !!e.missao },
  { id: 'radar', nome: 'Radar', modos: ['solo'], info: 7000,
    quest: 'Olhe o pulso esquerdo: a estrela no mapa é a missão',
    pode: e => e.missaoDist > 0 },
]);

/* DICAS DE OCASIÃO, só no headset: os gestos que não têm botão nem aparecem em
   lugar nenhum. Cada uma espera a hora em que serve, nunca duas seguidas, e
   nenhuma entra na conta da lição (`falta`): o começo não fica mais longo. A
   ordem é a de quem perde mais por não saber; `urgente` não espera o descanso.
   Quem fez o gesto sozinho nunca vê a dica dele. */
export const OCASIOES = Object.freeze([
  { id: 'kit', nome: 'Kit médico', urgente: true,
    quest: 'Ferido? Mão esquerda no quadril + GRIP: kit médico',
    pode: e => e.vida < 0.6 && e.kits > 0,
    // a vida sobe sozinha 5 s depois do tiro: pela régua de cima a dica piscava
    segue: e => e.vida < 0.98 && e.kits > 0,
    feito: f => f.kits > 0 },
  { id: 'granada', nome: 'Granada',
    quest: 'Mão esquerda no ombro esquerdo + GRIP: granada',
    pode: e => e.granadas > 0 && e.inimigoDist > 8 && e.inimigoDist < 35,
    feito: f => f.granadas > 0 },
  { id: 'pente', nome: 'Pente na mão',
    quest: 'GRIP esquerdo no peito pega o pente: leve à arma',
    pode: e => !e.corpoACorpo && !e.porCartucho && e.pente < e.penteMax / 2 && e.reserva > 0,
    feito: f => f.pegouPente },
  /* a escopeta não tem pente: o ✓ é do cartucho que ENTROU, porque pegar e não
     levar à arma deixa a recarga parada esperando a mão */
  { id: 'cartucho', nome: 'Cartucho na mão',
    quest: 'GRIP esquerdo no peito, mão à arma: põe cartucho',
    pode: e => !e.corpoACorpo && e.porCartucho && e.pente < e.penteMax / 2 && e.reserva > 0,
    feito: f => f.pusCartucho },
  { id: 'apoio', nome: 'Duas mãos',
    quest: 'GRIP esquerdo no cano segura com as duas mãos',
    pode: e => !e.corpoACorpo && e.duasMaos === false,
    feito: f => f.duasMaos },
  { id: 'comer', nome: 'Comer',
    quest: 'Mão esquerda na boca + GRIP: come a carne',
    pode: e => e.vida < 0.8 && e.carne > 0,
    segue: e => e.vida < 0.98 && e.carne > 0,
    feito: f => f.comidas > 0 },
  { id: 'mira', nome: 'Trocar a mira',
    quest: 'GRIP esquerdo em cima da mira troca a mira',
    pode: e => e.miras > 1,
    feito: f => f.miras > 0 },
]);
const NENHUMA = [];
const ocasioesDe = plataforma => (plataforma === 'quest' ? OCASIOES : NENHUMA);

const listas = {};   // lida a cada quadro: uma por par, montada uma vez
export function passosDe(plataforma, modo) {
  const k = plataforma + modo;
  return listas[k] || (listas[k] = PASSOS.filter(p => p[plataforma] && p.modos.includes(modo)));
}

/* ================================================================
   O QUE O JOGADOR JÁ FEZ. Recebe a leitura do quadro e acumula; a leitura
   anterior só vale se o quadro anterior também era de jogo — senão renascer,
   sair do carro ou voltar da pausa contaria como andar, virar e trocar de arma.
   ================================================================ */
export function criarMedidor() {
  const zero = () => ({ plataforma: '', olhou: 0, girou: 0, andou: 0, tiros: 0, recargas: 0, trocas: 0,
    baus: 0, kits: 0, granadas: 0, comidas: 0, miras: 0, pegouPente: false, pusCartucho: false, duasMaos: false, mirou: false, correuMs: 0, pulou: false, agachou: false });
  let f = zero();
  const a = { ok: false, x: 0, z: 0, yaw: 0, giro: 0, arma: -1, armas: 0, pente: 0, recarregando: false, baus: 0, kits: 0, granadas: 0, carne: 0, miraId: '' };
  const volta = r => Math.abs(Math.atan2(Math.sin(r), Math.cos(r))) / GRAU;
  function ler(e, dtMs) {
    f.plataforma = e.plataforma;
    if (!e.ativo) { a.ok = false; return f; }
    if (a.ok) {
      f.olhou += volta(e.yaw - a.yaw);
      f.girou += volta(e.giro - a.giro);
      const passo = Math.hypot(e.x - a.x, e.z - a.z);
      /* andar é ir a algum lugar PELO COMANDO: empurrar a parede não conta, e o
         passo dado de verdade no quarto (que não mexe em `vel`) também não */
      if (e.noChao && e.vel > 0.5 && passo < 1.5) f.andou += passo;
      if (e.noChao && e.vel > e.velCorrer * 0.8) f.correuMs += dtMs;
      if (!e.noChao && e.velY > 3) f.pulou = true;
      if (e.agachado > 0.8) f.agachou = true;
      if (e.mira > 0.8) f.mirou = true;
      if (e.arma === a.arma) {
        if (e.pente < a.pente) f.tiros++;
        // a recarga que o jogo dispara sozinho no gatilho seco não ensina a recarregar
        if (e.recarregando && !a.recarregando && !e.tiroSeco) f.recargas++;
      } else if (e.armas === a.armas) f.trocas++;   // baú que já põe a arma na mão não é troca
      f.baus += Math.max(0, e.baus - a.baus);
      if (e.kits < a.kits) f.kits++;
      if (e.granadas < a.granadas) f.granadas++;
      if (e.carne < a.carne) f.comidas++;
      if (e.arma === a.arma && e.miraId !== a.miraId) f.miras++;
      if (e.penteNaMao) f.pegouPente = true;
      if (e.pusCartucho) f.pusCartucho = true;
      if (e.duasMaos) f.duasMaos = true;
    }
    a.ok = true;
    a.x = e.x; a.z = e.z; a.yaw = e.yaw; a.giro = e.giro; a.arma = e.arma; a.armas = e.armas;
    a.pente = e.pente; a.recarregando = e.recarregando; a.baus = e.baus;
    a.kits = e.kits; a.granadas = e.granadas; a.carne = e.carne; a.miraId = e.miraId;
    return f;
  }
  return { ler, corta() { a.ok = false; }, zerar() { f = zero(); a.ok = false; }, get fatos() { return f; } };
}

/* ================================================================
   QUAL PASSO ESTÁ NA TELA. `quadro(e, agora)` devolve null (nada) ou
   { id, fase: 'pede' | 'feito', passo, n, total, resta }.
   ================================================================ */
export function criarMotor({ armazem = null } = {}) {
  const medidor = criarMedidor();
  let vistos = carregar();       // plataforma -> Set de ids
  let atual = null, fase = 'pede', gasto = 0, feitoEm = 0;
  let chave = '', ultimo = NaN, vivo = 0, caladoAte = -Infinity, saiu = -Infinity;
  const saida = { id: '', fase: 'pede', passo: null, n: 0, total: 0, resta: 0 };

  function carregar() {
    const out = { quest: new Set(), pc: new Set(), toque: new Set() };
    try {
      const j = JSON.parse(armazem.getItem(CHAVE));
      for (const k in out) if (Array.isArray(j[k])) out[k] = new Set(j[k].filter(x => typeof x === 'string'));
    } catch { /* primeira vez, guardado à mão ou navegador sem armazenamento */ }
    return out;
  }
  function salvar() {
    try {
      armazem.setItem(CHAVE, JSON.stringify({ quest: [...vistos.quest], pc: [...vistos.pc], toque: [...vistos.toque] }));
    } catch { /* sem armazenamento: vale só nesta visita */ }
  }
  const falta = (plataforma, modo) => passosDe(plataforma, modo).some(p => !vistos[plataforma].has(p.id));
  const pendente = (plataforma, modo) => falta(plataforma, modo) || ocasioesDe(plataforma).some(p => !vistos[plataforma].has(p.id));
  function ver(e, p) { vistos[e.plataforma].add(p.id); salvar(); }
  const interrompe = () => { if (atual) gasto = Math.min(gasto, (atual.info || atual.teto || TETO_MS) - VOLTA_MS); };

  function quadro(e, agora) {
    const dt = Number.isFinite(ultimo) ? Math.min(250, Math.max(0, agora - ultimo)) : 0;
    if (agora - ultimo > 1500) medidor.corta();   // pausa ou menu no meio: a leitura velha não vale
    ultimo = agora;
    const k = e.plataforma + '/' + e.modo;
    if (k !== chave) { chave = k; atual = null; vivo = 0; }
    const f = medidor.ler(e, dt);
    if (!e.ativo || !e.modo) { interrompe(); if (fase === 'feito') { atual = null; fase = 'pede'; } return null; }
    const lista = passosDe(e.plataforma, e.modo), ocasioes = ocasioesDe(e.plataforma), v = vistos[e.plataforma];
    for (const l of [lista, ocasioes]) for (const p of l) {
      if (v.has(p.id) || !p.feito || !p.feito(f)) continue;
      ver(e, p);
      if (p === atual) { fase = 'feito'; feitoEm = agora; }
    }
    if (atual) saiu = agora;
    vivo += dt;
    if (vivo < INICIO_MS) return null;
    if (agora < caladoAte || e.ocupado) { interrompe(); if (fase === 'feito') { atual = null; fase = 'pede'; } return null; }
    if (fase === 'feito' && agora - feitoEm >= FEITO_MS) { atual = null; fase = 'pede'; }
    /* no tiroteio do morro a lição espera, e volta inteira depois. A dica de ocasião do
       headset (kit, granada, pente) serve à luta, e fica */
    if (e.combate && lista.includes(atual)) { atual = null; fase = 'pede'; }
    if (atual && fase === 'pede') {
      gasto += dt;
      const vale = atual.segue || atual.pode;
      const some = v.has(atual.id) || (vale && !vale(e));
      const teto = gasto >= (atual.info || atual.teto || TETO_MS);
      if (teto && !some) ver(e, atual);
      if (teto || some) atual = null;
    }
    const cabe = p => !v.has(p.id) && (!p.pode || p.pode(e));
    const urgente = fase === 'pede' && ocasioes.find(p => p.urgente && cabe(p));
    if (urgente && atual !== urgente) atual = null;   // o passo que estava na tela volta depois
    if (!atual) {
      atual = urgente || (e.combate ? null : lista.find(cabe))
        || (Math.min(vivo, agora - saiu) >= DESCANSO_MS && ocasioes.find(cabe)) || null;
      gasto = 0;
      if (!atual) return null;
    }
    saida.id = atual.id; saida.fase = fase; saida.passo = atual;
    saida.n = lista.indexOf(atual) + 1; saida.total = lista.length;
    saida.resta = fase === 'feito' ? FEITO_MS - (agora - feitoEm) : (atual.info || atual.teto || TETO_MS) - gasto;
    return saida;
  }
  return {
    quadro, falta, pendente,
    calar(agora, ms) { caladoAte = Math.max(caladoAte, agora + ms + 300); },
    pular(plataforma) { for (const l of [PASSOS, ocasioesDe(plataforma)]) for (const p of l) vistos[plataforma].add(p.id); atual = null; fase = 'pede'; salvar(); },
    rever() {
      for (const k in vistos) vistos[k].clear();
      medidor.zerar(); atual = null; fase = 'pede'; vivo = 0; caladoAte = -Infinity;
      try { armazem.removeItem(CHAVE); } catch { /* idem */ }
    },
    get fatos() { return medidor.fatos; },
    get vistos() { return { quest: [...vistos.quest], pc: [...vistos.pc], toque: [...vistos.toque] }; },
  };
}

/* ================================================================
   ONDE FICA A MISSÃO. `m` = { eu, inimigos, bases, torre, colosso, visitante },
   cada um com x/z. Devolve o ponto, ou null (sobreviver à noite não tem lugar).
   O inimigo escolhido só muda por outro bem mais perto: a estrela não pula.
   ================================================================ */
export function alvoDaMissao(idx, m, antes = null) {
  const d = p => Math.hypot(p.x - m.eu.x, p.z - m.eu.z);
  const perto = l => l.reduce((b, p) => (!b || d(p) < d(b) ? p : b), null);
  if (idx === 0) {
    const novo = perto(m.inimigos);
    return antes && m.inimigos.includes(antes) && novo && d(novo) > d(antes) * 0.7 ? antes : novo;
  }
  if (idx === 1) return perto(m.bases);
  return [null, null, m.torre, m.colosso, m.visitante][idx] || null;
}

/* ================================================================
   O OBJETIVO DO MORRO, para quem está nele ou com o alarme dele ligado. O painel dizia
   "Limpe uma base militar" e a estrela mandava para 300 m dali durante o assalto inteiro,
   com o chefe de pé, com ele no chão e com o morro dominado.
   A função que sai daqui recebe { eu, dentro, alarme, morro, chefe, casa } (`morro` e
   `chefe` são os de js/guarnicao.js e js/chefe.js) e devolve { etapa, texto, alvo }, sempre
   o mesmo objeto, ou null: aí vale a missão da vez. Cada texto cabe em UMA linha do painel
   no celular de 667 px: no morro ele não pode crescer em cima da vista.
   ================================================================ */
export function criarObjetivoDoMorro() {
  const O = { etapa: '', texto: '', alvo: null };
  let quem = null, contou = -1, cacem = '';
  /* o guarda vivo mais perto; andar de cima ou de baixo pesa em dobro. Só troca por um bem mais perto */
  function maisPerto(eu, tropa) {
    const d = e => { const p = e.group.position; return Math.hypot(p.x - eu.x, (p.y - eu.y) * 2, p.z - eu.z); };
    let novo = null, dn = Infinity;
    for (const e of tropa) if (e.alive) { const k = d(e); if (k < dn) { dn = k; novo = e; } }
    if (!quem || !quem.alive || dn < d(quem) * 0.7) quem = novo;
    return quem && quem.group.position;
  }
  return ({ eu, dentro, alarme, morro, chefe, casa }) => {
    if (morro.dominado ? !dentro || !morro.bau.cheio : !dentro && !alarme) return null;
    if (morro.dominado) { O.etapa = 'bau'; O.texto = 'Abra o baú da mansão'; O.alvo = morro.bau; }
    else if (chefe.vivo()) { O.etapa = 'chefe'; O.texto = 'Derrube o chefe na mansão'; O.alvo = chefe.acordado() ? chefe.e.group.position : casa; }
    else {
      const n = morro.restam;
      if (n !== contou) { contou = n; cacem = n > 1 ? `Cace os ${n} do morro` : 'Cace o último do morro'; }
      O.etapa = 'caca'; O.texto = cacem; O.alvo = maisPerto(eu, morro.tropa);
    }
    return O;
  };
}

/* A estrela no radar (raio C, centro no jogador, `yaw` já aplicado ao ctx).
   Fora do alcance ela encosta na borda, como as atrações. `noLosango`: o alvo é um chefe,
   que já tem o losango dele ali; ela fica acima (abaixo, no alto do radar), e os dois se leem */
export function pintarEstrela(ctx, C, alcance, eu, alvo, yaw, noLosango = false) {
  let x = (alvo.x - eu.x) / alcance * C, y = (alvo.z - eu.z) / alcance * C;
  const d = Math.hypot(x, y), max = C * 0.8;
  if (d > max) { x *= max / d; y *= max / d; }
  ctx.save();
  ctx.translate(x, y); ctx.rotate(-yaw);
  if (noLosango) ctx.translate(0, x * Math.sin(yaw) + y * Math.cos(yaw) < -C * 0.6 ? 17 : -17);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 3.6 : 8.5, a = -Math.PI / 2 + i * Math.PI / 5;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffd23c'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 1.6;
  ctx.stroke(); ctx.fill();
  ctx.restore();
}

/* ================================================================
   A TELA. No headset, o aviso do mundo (`vr.mensagem`, sempre como dica); fora
   dele, um cartão no alto do centro, longe da mira, que nasce no 1º passo.
   ================================================================ */
const CSS = `
#passos { position: fixed; left: 50%; top: clamp(84px, 13vh, 130px); transform: translateX(-50%); z-index: 61;
  display: none; align-items: center; gap: 14px; max-width: min(620px, 60vw); padding: 9px 16px; color: #fff;
  font: 600 17px/1.35 system-ui, sans-serif; background: rgba(8,12,18,0.82); border: 1px solid rgba(255,215,106,0.5);
  border-radius: 10px; pointer-events: none; }
#passos.on { display: flex; }
#passos .pn { flex: none; font-size: 12px; font-weight: 700; color: #ffd76a; }
#passos .ps { display: block; font-size: 13px; font-weight: 500; color: #ffe9b8; }
#passos .ps:empty { display: none; }
#passos kbd { display: inline-block; min-width: 1.5em; padding: 0 6px; text-align: center; font: inherit; color: #ffd76a;
  background: rgba(255,215,106,0.12); border: 1px solid rgba(255,215,106,0.55); border-radius: 5px; }
#passos button { flex: none; font: 600 12px system-ui, sans-serif; color: #cfd8e6; background: none; border: 0;
  border-left: 1px solid rgba(255,255,255,0.2); padding: 4px 0 4px 14px; white-space: nowrap; }
#passos.feito { border-color: #7dff8a; }
#passos.feito .pn { color: #7dff8a; font-size: 18px; }
#passos.feito button { visibility: hidden; }
html.mobile #passos { top: var(--dicaT); box-sizing: border-box; width: max-content; max-width: var(--dicaW); padding: 5px 14px 5px 6px; gap: 9px; font-size: 13.5px; }
html.mobile #passos .ps { font-size: 11.5px; }
/* PULAR à esquerda: a metade direita é a de olhar, e o dedo que começa no botão não gira a vista */
html.mobile #passos button { order: -1; pointer-events: auto; touch-action: manipulation; min-width: 44px; min-height: 44px; padding: 0 10px 0 4px;
  border-left: 0; border-right: 1px solid rgba(255,255,255,0.2); }
html.mobile .passoAlvo { outline: 3px solid #ffd23c; outline-offset: 2px; border-radius: 14px; }
html.mobile #tcMove.passoAlvo, html.mobile .tcBtn[data-act="fire"].passoAlvo { border-radius: 50%; }
`;

/* tecla de pular: a primeira que o jogador não usa para jogar */
const TECLAS_PULAR = [['KeyH', 'H'], ['KeyJ', 'J'], ['KeyK', 'K'], ['KeyN', 'N']];

export function criarPrimeirosPassos({
  ler, vr, tecla = () => '', teclaLivre = () => true, aoFazer = () => {},
  armazem = null, doc = document, agora = () => performance.now(),
}) {
  const motor = criarMotor({ armazem });
  let el = null, naTela = '', missaoDita = '', emVR = false, vrAte = 0, aceso = [], plataforma = 'pc', mostrados = 0;
  const rotuloDe = act => { const b = doc.querySelector(`#touchUI [data-act="${act}"]`); return b && (b.querySelector('.nm, .rt') || b); };
  const botao = act => { const r = rotuloDe(act); return r ? r.textContent.trim() : ''; };
  /* COMO SE CHAMA o controle que faz `acao` no aparelho que está na mão: a tecla
     que o jogador escolheu, o botão da tela ou o do Touch. É daqui que saem as
     dicas da partida (br-game.js). `mover` são as quatro direções juntas.
     Guardado por meio segundo: a dica da nave pergunta a cada quadro. */
  const nomes = {};
  function controle(acao, qual = plataforma) {
    const k = qual + acao, t = agora(), n = nomes[k] || (nomes[k] = { ate: -Infinity, nome: '' });
    if (t < n.ate) return n.nome;
    n.ate = t + 500;
    if (qual === 'quest') n.nome = NO_TOUCH[acao] || '';
    else if (acao === 'mover') {
      const q = qual === 'toque' ? ['analógico'] : ['moveForward', 'moveLeft', 'moveBack', 'moveRight'].map(tecla);
      n.nome = q.join(q.some(x => x.length > 1) ? ' ' : '');
    } else n.nome = qual === 'toque' ? botao(acao) : tecla(acao);
    return n.nome;
  }
  const teclaPular = () => TECLAS_PULAR.find(([code]) => teclaLivre(code)) || TECLAS_PULAR[0];

  function criarCartao() {
    const st = doc.createElement('style');
    st.textContent = CSS;
    doc.head.appendChild(st);
    el = doc.createElement('div');
    el.id = 'passos';
    el.setAttribute('role', 'status');
    el.innerHTML = '<span class="pn"></span><span class="pt"><span class="px"></span><small class="ps"></small></span><button type="button" tabindex="-1"></button>';
    el.querySelector('button').addEventListener('click', ev => { ev.stopPropagation(); pular(); });
    doc.body.appendChild(el);
  }
  /* "[W]" vira tecla desenhada — por nó de texto, nunca por HTML. No celular a
     tecla é o BOTÃO: leva o desenho dele, e o nome fica para quem ouve a tela */
  function escrever(alvo, txt, toque) {
    alvo.textContent = '';
    txt.split(/\[(.+?)\]/).forEach((t, i) => {
      if (!t) return;
      if (i % 2 === 0) { alvo.appendChild(doc.createTextNode(t)); return; }
      const k = doc.createElement('kbd');
      const b = toque && [...doc.querySelectorAll('#touchUI [data-act]')].find(x => botao(x.dataset.act) === t);
      const ic = b && b.querySelector('.ic'), nome = b && rotuloDe(b.dataset.act);
      if (ic) k.append(ic.cloneNode(true), nome.cloneNode(true));
      else k.textContent = t;
      alvo.appendChild(k);
    });
  }
  function acender(sel) {
    for (const x of aceso) x.classList.remove('passoAlvo');
    aceso = sel ? [...doc.querySelectorAll('#touchUI ' + sel)] : [];
    for (const x of aceso) x.classList.add('passoAlvo');
  }
  function esconder() {
    if (!naTela) return;
    naTela = '';
    acender(null);
    if (el) el.classList.remove('on');
    if (emVR) vr.calarDica();
  }
  function mostrar(v, e) {
    const chave = v.id + v.fase + e.plataforma, t = agora();
    if (chave === naTela && e.missao === missaoDita && (!emVR || t < vrAte)) return;   // a missão muda com o cartão dela na tela
    const nova = chave !== naTela;
    naTela = chave; missaoDita = e.missao;
    const c = { tecla, botao, e }, p = v.passo, feito = v.fase === 'feito';
    const dizer = x => (typeof x === 'function' ? x(c) : x || '');
    const texto = feito ? p.nome : dizer(p[e.plataforma]);
    emVR = e.plataforma === 'quest';
    if (emVR) {
      if (el) el.classList.remove('on');
      vrAte = t + v.resta;
      vr.mensagem((feito ? '✓ ' : '') + texto, v.resta + 400);
    } else {
      if (!el) criarCartao();
      el.classList.toggle('feito', feito);
      el.querySelector('.pn').textContent = feito ? '✓' : `${v.n}/${v.total}`;
      escrever(el.querySelector('.px'), texto, e.plataforma === 'toque');
      el.querySelector('.ps').textContent = feito ? '' : dizer(p.sub);
      const b = el.querySelector('button');
      b.textContent = e.plataforma === 'pc' ? `${teclaPular()[1]} pula as dicas` : 'PULAR';
      b.setAttribute('aria-label', 'Pular as dicas');
      el.classList.add('on');
      acender(e.plataforma === 'toque' && !feito ? p.alvo : null);
    }
    if (nova && !feito) mostrados++;
    if (nova && feito) aoFazer(p.id);
  }
  function pular() { motor.pular(plataforma); esconder(); }

  if (doc.defaultView) doc.defaultView.addEventListener('keydown', ev => {
    if (!naTela || emVR || plataforma !== 'pc' || ev.code !== teclaPular()[0]) return;
    if (ev.target && /^(INPUT|TEXTAREA)$/.test(ev.target.tagName)) return;
    pular();
  });

  return {
    quadro(qual, modo) {
      plataforma = qual;
      // lição completa: só segue enquanto o último ✓ está na tela
      if ((!modo || !motor.pendente(qual, modo)) && !naTela) return;
      const e = ler(qual, modo), v = motor.quadro(e, agora());
      if (v) mostrar(v, e); else esconder();
    },
    esconder, pular, controle,
    calar(ms) { motor.calar(agora(), ms); esconder(); },
    rever() { esconder(); motor.rever(); },
    falta: motor.falta,
    // leitura para QA
    get naTela() { return naTela; },
    get mostrados() { return mostrados; },
    get vistos() { return motor.vistos; },
    get fatos() { return motor.fatos; },
  };
}
