//# allFunctionsCalledOnLoad
/* ================================================================
   O QUE O INIMIGO SABE, E QUANTOS VÊM DE CADA VEZ.

   O dono, depois de 10 minutos no headset: "eles vêm até mim e vai vindo em
   enxames, já está ficando chato". Medido (test/ritmo-solo.test.js, módulos
   reais no relevo real, jogador parado): 261 chegadas em 10 minutos, 27
   inimigos vindo ao mesmo tempo, alguém a caminho em 600 de 600 segundos. A
   causa não era número de inimigo: todos sabiam onde o jogador estava, de
   qualquer distância, para sempre, e quem morria voltava em segundos.

   Duas peças, e as duas têm fonte:

   · O DIRETOR (um por jogador, dividido por soldado, esqueleto e criatura da
     noite). Michael Booth, "The AI Systems of Left 4 Dead" (Valve, 2009):
     "Constant, unchanging combat is fatiguing. Long periods of inactivity are
     boring." O ritmo é subida, pico e descanso: "Sustain Peak: continue full
     threat population for 3-5 seconds after Survivor Intensity has peaked";
     "Peak Fade won't allow the Relax period to start until a natural break in
     the action occurs"; "Relax: maintain minimal threat population for 30-45
     seconds". A intensidade sobe com dano e com morte por perto ("inversely
     proportional to distance") e não desce com alguém em cima do jogador.
     Quantos atacam juntos é a GRADE de Kingdoms of Amalur (Michael Dawe,
     "Beyond the Kung-Fu Circle", Game AI Pro, cap. 28): cada um pesa um tanto,
     o jogador aguenta um total, e "any creature not assigned a slot must wait
     outside the outer circle".

   · OS SENTIDOS. Ninguém recebe a posição do jogador: vê num campo que afina
     com a distância, em forma de caixão ("clarity of vision in front", com
     "strong peripheral vision" só de perto — Splinter Cell: Blacklist, em T.
     Thompson, "Bringing Balance to Stealth AI", Game Developer, 2020), e leva um tempo para ter certeza ("the longer an object
     stays within the cone the signal becomes stronger"). Ouve tiro e passo.
     Perdeu de vista: vai ao último lugar, procura, desiste e volta para casa.

   Puro (sem THREE) e com sorteio próprio: não toca no Math.random semeado.
   ================================================================ */

/* sorteio próprio: o `rand` do jogo é o stream do worldgen */
export function sorteador(semente) {
  let s = semente >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return (a = 1, b) => (b === undefined ? r() * a : a + r() * (b - a));
}
export const anguloCurto = a => Math.atan2(Math.sin(a), Math.cos(a));

/* ================= DIRETOR ================= */
export const GRADE = 4;                  // o que o jogador aguenta de uma vez
export const PESO = Object.freeze({ esqueleto: 2, zumbi: 2, fantasma: 2, soldado: 2, pesado: 3 });
export const RITMO = Object.freeze({
  PICO_S: 4,                             // Booth: 3 a 5 s
  DESCANSO_S: 38,                        // Booth: 30 a 45 s
  CURIOSOS: 2,                           // quantos um mesmo barulho tira do posto
  DESCANSO_CERCADO_S: 13,                // com gente à espera em volta, o respiro é curto
  COLADO_M: 2.6,                           // no descanso, só briga quem já está em cima
  CONTENCAO_S: [2.6, 4.4],               // no descanso, de quanto em quanto tempo alguém atira para não acertar
});
const diretores = new WeakMap();
/* o quadro do jogo, contado aqui porque todo módulo de inimigo chama o diretor uma
   vez por quadro. js/passo.js usa para dar UMA busca de rota por quadro a todos */
export const turno = { quadro: 0 };

export function diretorDe(player) {
  let d = diretores.get(player);
  if (!d) diretores.set(player, d = criarDiretor(player));
  return d;
}

function criarDiretor(player) {
  const vagas = new Map(), curiosos = new Map();   // quem -> { peso, ate }
  let t = NaN, relogio = 0, faseEm = 0, esperam = -99, gracaAte = -1, vida = NaN, px = NaN, pz = NaN, contemEm = 0;
  const vence = m => { for (const [k, v] of m) if (v.ate < relogio) m.delete(k); };
  const D = {
    fase: 'SUBIDA', intensidade: 0, velocidade: 0, passos: 0,
    get relogio() { return relogio; },
    get emGraca() { return relogio < gracaAte; },
    get calmo() { return D.fase === 'DESCANSO' || D.fase === 'ESVAI'; },
    get atacantes() { vence(vagas); return vagas.size; },
    /* ninguém percebe nem ataca por `s` segundos (nascer, renascer) */
    graca(s) { gracaAte = relogio + s; vagas.clear(); curiosos.clear(); D.intensidade = 0; D.fase = 'SUBIDA'; faseEm = relogio; },

    /* cada módulo chama uma vez por quadro; o relógio anda na primeira */
    passo(agora) {
      if (agora === t) return;
      turno.quadro++;
      const dt = Number.isFinite(t) ? Math.max(0, Math.min(0.5, agora - t)) : 0;
      t = agora; relogio += dt;
      vence(vagas); vence(curiosos);
      const p = player.pos, passo = Math.hypot(p.x - px, p.z - pz);
      px = p.x; pz = p.z;
      if (dt > 0) D.velocidade += ((passo < 1.5 ? passo / dt : 0) - D.velocidade) * Math.min(1, dt * 6);
      /* passo que se ouve: parado nada, andando ~8–13 m, correndo ~20 m, agachado um terço */
      const v = D.velocidade;
      D.passos = v < 0.6 ? 0 : Math.min(20, 2 + 2.1 * v) * (1 - 0.65 * (player.crouchT || 0));
      const agoraVida = (player.health || 0) + (player.armor || 0);
      if (agoraVida < vida) D.intensidade += (vida - agoraVida) / 55;
      vida = agoraVida;
      // briga em curso também cansa; sem ninguém em cima, a intensidade desce
      D.intensidade += vagas.size ? dt / 45 : -dt / 22;
      D.intensidade = Math.max(0, Math.min(1.4, D.intensidade));
      const na = relogio - faseEm, muda = f => { D.fase = f; faseEm = relogio; };
      if (D.fase === 'SUBIDA') { if (D.intensidade >= 1) muda('PICO'); }
      else if (D.fase === 'PICO') { if (na > RITMO.PICO_S) muda('ESVAI'); }
      else if (D.fase === 'ESVAI') { if (!vagas.size && D.intensidade < 0.75) muda('DESCANSO'); }
      else if (na > (relogio - esperam < 1 ? RITMO.DESCANSO_CERCADO_S : RITMO.DESCANSO_S)) { D.intensidade *= 0.5; muda('SUBIDA'); }
    },
    morreu(quem, dist = 0) { vagas.delete(quem); curiosos.delete(quem); D.intensidade += 0.3 / (1 + dist / 12); },

    /* VAGA PARA ATACAR. Quem tem renova; quem não tem só entra se couber. No
       descanso só entra quem o jogador foi buscar (colado ou provocado). */
    pedir(quem, peso, dist, provocado = false) {
      if (D.emGraca) return false;
      const minha = vagas.get(quem);
      if (minha) { minha.ate = relogio + 0.7; return true; }
      if (D.calmo && !provocado && dist > RITMO.COLADO_M) { if (dist < 25) esperam = relogio; return false; }
      let soma = peso;
      for (const v of vagas.values()) soma += v.peso;
      if (soma > GRADE) return false;
      vagas.set(quem, { peso, ate: relogio + 0.7 });
      return true;
    },
    /* A PAUSA É DA VAGA. Quem acabou a rajada deixa a vaga esfriando `folga`
       segundos: solta na hora, o próximo da fila atirava no mesmo instante, e a
       pausa de cada um não valia nada quando havia muitos (32 em volta: 4,9 s de
       vida e nenhum respiro em 240 s) */
    soltar(quem, folga = 0) { const v = vagas.get(quem); if (v && folga > 0) v.ate = relogio + folga; else vagas.delete(quem); },
    temVaga: quem => vagas.has(quem),
    /* TIRO DE CONTENÇÃO. No descanso ninguém entra, mas cinco soldados de arma
       apontada, calados por vinte segundos, parecem quebrados. Um por vez atira para
       não acertar: a tensão fica, o dano não. */
    conter(dist, sorte) {
      if (!D.calmo || D.emGraca || dist > 45 || relogio < contemEm) return false;
      contemEm = relogio + sorte(...RITMO.CONTENCAO_S);
      return true;
    },
    /* um barulho não esvazia o mapa: dois vão olhar, o resto só vira a cabeça */
    podeInvestigar(quem, dist) {
      if (D.emGraca) return false;
      if (curiosos.has(quem)) { curiosos.get(quem).ate = relogio + 6; return true; }
      if (D.calmo && dist > RITMO.COLADO_M) return false;
      if (curiosos.size >= RITMO.CURIOSOS) return false;
      curiosos.set(quem, { ate: relogio + 6 });
      return true;
    },
  };
  return D;
}

/* ================= VISÃO ================= */
/* o caixão: de perto quase tudo em volta, ao longe só o que está na frente */
export function noCampo(d, desvio, alcance, atento) {
  if (d > alcance) return false;
  if (d < 2.5) return true;                 // encostado: sente
  const a = Math.abs(desvio);
  if (d < 10) return a < (atento ? 2.6 : 1.95);
  if (d < 25) return a < (atento ? 1.9 : 1.1);
  return a < (atento ? 1.3 : 0.65);
}
const ESPACO_M = 2.4;
/* segundos dentro do campo até ter certeza */
export function tempoDeNotar(d, alcance, agachado = 0) {
  return (0.22 + 1.5 * Math.pow(Math.min(1, d / alcance), 1.5)) * (1 + 0.8 * agachado);
}

/* ================= CAÇADOR DE PERTO (esqueleto e zumbi) =================
   POSTO → SUSPEITA → INVESTIGA → CACA → PROCURA → VOLTA → POSTO.
   `pensar` decide para onde ir, a que velocidade e para onde olhar; quem anda é
   js/passo.js e quem bate é o módulo do bicho. */
export function novaMente(sorte) {
  return { estado: 'POSTO', desde: 0, ate: 0, medo: 0, vendo: false, vistoEm: -99, olhoEm: 0, tiroOuvido: -99,
    casa: null, alvo: { x: 0, z: 0 }, destino: null, _d: { x: 0, z: 0 }, vel: 0, olhar: null, vez: false,
    provocadoAte: -99, surdoAte: -99, folgaAte: -99, saindoAte: 0, voltas: 0, base: 0, fase: sorte(6.28), lado: sorte() < 0.5 ? -1 : 1, d: Infinity, px: NaN, pz: NaN };
}
export const LENDO = Object.freeze(['CACA', 'PROCURA', 'INVESTIGA']);   // quem saiu do posto por causa do jogador

export function provocar(m, player, D) {
  m.medo = 1; m.vistoEm = D.relogio; m.provocadoAte = D.relogio + 10; m.surdoAte = -99;
  m.alvo.x = player.pos.x; m.alvo.z = player.pos.z;
  if (m.estado !== 'CACA') mudar(m, 'CACA', D.relogio);
}
function mudar(m, estado, t) { m.estado = estado; m.desde = t; m.ate = 0; m.voltas = 0; }

/* cfg: { alcance, ouve, anda, corre, peso, golpe, cerco, coleira, procura }
   mundo: { player, ve(p, alcance) -> bool, alcancavel, escuro (0..1), tiro } */
export function pensar(m, cfg, p, yaw, dt, D, mundo, sorte) {
  const t = D.relogio, P = mundo.player.pos;
  if (!m.casa || Math.hypot(p.x - m.px, p.z - m.pz) > 6) {   // nasceu (ou foi posto) aqui: é a casa dele
    m.casa = { x: p.x, z: p.z }; m.px = p.x; m.pz = p.z;
    if (t >= m.provocadoAte) { m.estado = 'POSTO'; m.desde = t; m.ate = t + sorte(1, 4); m.medo = 0; m.vendo = false; m.base = yaw; }
  }
  m.px = p.x; m.pz = p.z;
  const dx = P.x - p.x, dz = P.z - p.z, d = m.d = Math.hypot(dx, dz), rumo = Math.atan2(dx, dz);
  const cacando = m.estado === 'CACA', atento = cacando || m.estado === 'PROCURA' || m.estado === 'INVESTIGA';
  const alcance = cfg.alcance * (atento ? 1.35 : 1) * (1 - 0.35 * mundo.escuro * (cfg.noturno ? 0 : 1));

  /* olhos: ~7 vezes por segundo, cada um no seu tempo */
  m.olhoEm -= dt;
  if (m.olhoEm <= 0) {
    const passou = 0.15 - m.olhoEm; m.olhoEm = 0.15;
    const surdo = t < m.surdoAte && d > 9;
    const ve = mundo.alcancavel && !D.emGraca && !surdo && noCampo(d, anguloCurto(rumo - yaw), alcance, atento) && mundo.ve(p, d);
    if (ve) m.medo = Math.min(1, m.medo + passou / (tempoDeNotar(d, alcance, mundo.player.crouchT || 0) * (atento ? 0.4 : 1)));
    else m.medo = Math.max(cacando ? 0.5 : 0, m.medo - passou / 3.5);
    m.vendo = ve && (cacando || m.medo >= 1);
    if (m.vendo) m.vistoEm = t;
    if (ve || (cacando && t - m.vistoEm < 0.7)) { m.alvo.x = P.x; m.alvo.z = P.z; }
    /* ouvidos: passo perto, tiro longe */
    if (!cacando && mundo.alcancavel && !D.emGraca && !surdo) {
      if (d < D.passos && Math.abs(P.y - p.y) < 4) {
        m.medo = Math.min(1, m.medo + passou * 0.9);
        m.alvo.x = P.x; m.alvo.z = P.z;
        if (m.medo > 0.6 && m.estado !== 'INVESTIGA' && D.podeInvestigar(m, d)) mudar(m, 'INVESTIGA', t);
      }
      const s = mundo.tiro;
      if (s && s.t !== m.tiroOuvido && mundo.agora - s.t < 0.5) {
        m.tiroOuvido = s.t;
        const ds = Math.hypot(s.pos.x - p.x, s.pos.z - p.z);
        if (ds < cfg.ouve) {
          const erro = 1 + ds * 0.12;     // de longe só se sabe a direção
          m.alvo.x = s.pos.x + sorte(-erro, erro); m.alvo.z = s.pos.z + sorte(-erro, erro);
          if (m.estado !== 'INVESTIGA' && m.estado !== 'PROCURA')
            mudar(m, D.podeInvestigar(m, ds) ? 'INVESTIGA' : 'SUSPEITA', t);
        }
      }
    }
    if (m.medo >= 1 && !cacando && mundo.alcancavel) mudar(m, 'CACA', t);
    else if (m.medo > 0.35 && m.estado === 'POSTO') mudar(m, 'SUSPEITA', t);
  }

  const ir = (x, z, vel) => { m._d.x = x; m._d.z = z; m.destino = m._d; m.vel = vel; };
  m.destino = null; m.vel = 0; m.olhar = null; m.vez = false;
  const dCasa = Math.hypot(m.casa.x - p.x, m.casa.z - p.z), na = t - m.desde;
  const aoAlvo = Math.atan2(m.alvo.x - p.x, m.alvo.z - p.z), dAlvo = Math.hypot(m.alvo.x - p.x, m.alvo.z - p.z);
  switch (m.estado) {
    case 'CACA': {
      if (!mundo.alcancavel) { D.soltar(m); mudar(m, 'VOLTA', t); m.medo = 0; break; }
      if (t - m.vistoEm > 2.5) { D.soltar(m); mudar(m, 'PROCURA', t); break; }
      if (dCasa > cfg.coleira && d > 8 && t > m.provocadoAte) { D.soltar(m); m.medo = 0; m.surdoAte = t + 8; mudar(m, 'VOLTA', t); break; }
      /* bateu: a vaga só abre quando ele saiu de cima, senão o seguinte entra e são três */
      if (t < m.saindoAte && d < ESPACO_M) D.pedir(m, cfg.peso, d, true);
      else { if (m.saindoAte) { m.saindoAte = 0; D.soltar(m); } m.vez = t >= m.folgaAte && D.pedir(m, cfg.peso, d, t < m.provocadoAte); }
      if (m.vez) {
        if (d > cfg.golpe * 0.8) ir(m.alvo.x, m.alvo.z, cfg.corre); else m.olhar = rumo;
        break;
      }
      /* sem vez: fica no círculo de fora, de frente, andando de lado devagar */
      const R = cfg.cerco * (D.calmo ? 1.4 : 1), fora = d - R;
      m.olhar = rumo;
      if (fora > 1.5) { m.olhar = d < R + 5 ? rumo : null; ir(m.alvo.x, m.alvo.z, d > R + 8 ? cfg.corre * 0.8 : cfg.anda * 1.2); }
      else {
        if (Math.sin(t * 0.37 + m.fase) > 0.97) m.lado = -m.lado;
        const a = rumo + Math.PI + m.lado * 0.35;
        ir(P.x + Math.sin(a) * R, P.z + Math.cos(a) * R, fora < -1.5 ? cfg.anda * 1.6 : cfg.anda * 0.7);
      }
      break;
    }
    case 'PROCURA':
      if (na > cfg.procura) { mudar(m, 'VOLTA', t); m.medo = 0; break; }
      if (dAlvo > 1.4 && !m.ate) { ir(m.alvo.x, m.alvo.z, m.voltas ? cfg.anda * 1.3 : cfg.corre * 0.85); if (m.preso) m.ate = t + 1.2; } else {
        if (!m.ate) { m.ate = t + sorte(1.2, 2.2); m.base = yaw; }
        m.olhar = m.base + Math.sin((t - m.ate) * 2.4) * 1.1;
        if (t > m.ate) { const a = sorte(6.28), r = sorte(4, 8); m.alvo.x += Math.sin(a) * r; m.alvo.z += Math.cos(a) * r; m.ate = 0; m.voltas++; }
      }
      break;
    case 'INVESTIGA':
      if (na > 16 || m.preso) { mudar(m, 'VOLTA', t); break; }
      if (na < 0.7) { m.olhar = aoAlvo; break; }        // para, vira e só então vai
      if (dAlvo > 1.6 && !m.ate) ir(m.alvo.x, m.alvo.z, cfg.anda * 1.4); else {
        if (!m.ate) { m.ate = t + 3; m.base = yaw; }
        m.olhar = m.base + Math.sin((m.ate - t) * 2) * 1.2;
        if (t > m.ate) mudar(m, 'VOLTA', t);
      }
      break;
    case 'SUSPEITA':
      m.olhar = aoAlvo;
      if (na > 2.6 && m.medo < 0.35) mudar(m, dCasa > cfg.passeio + 3 ? 'VOLTA' : 'POSTO', t);
      break;
    case 'VOLTA':
      ir(m.casa.x, m.casa.z, cfg.anda);
      if (dCasa < 1.6 || m.preso || na > 90) { mudar(m, 'POSTO', t); m.ate = t + sorte(3, 7); m.base = yaw; m.destino = null; m.vel = 0; }
      break;
    default:                                              // POSTO: mora ali
      if (m.voltas % 2 === 1) {
        ir(m.ponto.x, m.ponto.z, cfg.anda * 0.8);
        if (Math.hypot(m.ponto.x - p.x, m.ponto.z - p.z) < 0.9 || m.preso || t > m.ate) { m.voltas++; m.ate = t + sorte(4, 10); m.base = yaw; }
      } else {
        m.olhar = m.base + Math.sin(t * 0.55 + m.fase) * 0.8;
        if (t > m.ate) {
          const a = sorte(6.28), r = sorte(1.5, cfg.passeio);
          m.ponto = { x: m.casa.x + Math.sin(a) * r, z: m.casa.z + Math.cos(a) * r }; m.voltas++; m.ate = t + 14;
        }
      }
  }
  /* ESPAÇO DO JOGADOR. Só quem está na vez encosta. O posto ficava no caminho e o
     esqueleto passeava por cima do jogador: em VR, por dentro da cabeça dele */
  if (!m.vez && d < ESPACO_M && Math.abs(P.y - p.y) < 2.5) {
    const k = d > 0.05 ? 2 / d : 0;
    if (m.estado === 'CACA') m.olhar = rumo;
    ir(p.x - (k ? dx * k : 2), p.z - dz * k, cfg.anda * 1.6);
  }
  return m;
}
