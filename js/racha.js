//# allFunctionsCalledOnLoad
/* ================================================================
   O RACHA DA ESTRADA (só no solo). Um carro das paradas (js/transito.js) alcança
   quem dirige, emparelha e buzina. Buzinou de volta, está valendo: ganha quem
   chegar primeiro à parada anunciada. Ele corre com a MESMA física de quem joga,
   no máximo com a velocidade do carro do jogador, e não fecha ninguém: muda de
   faixa para passar. Quem não quer correr não faz nada, e ele vai embora.

   O caminho se mede ao longo da pista: cortar pelo mato não encurta, e quem fica
   fora dela perde. Ganhou, paga na bolsa; a cada três vitórias vem um colete.
   Nenhum carro novo, nenhuma malha nova, nenhuma luz nova.
   ================================================================ */
import { BOTAO } from './avisosdetela.js';

export const RACHA = Object.freeze({
  PRIMEIRO_S: 8, ENTRE_S: 150, KMH_MIN: 28,       // s de pista até o primeiro (eram 45, e com a chegada dele o convite vinha aos 58–88 s), e entre um e outro
  RESPIRO_S: 8, IGNORA: 4,                        // s de sossego depois de um evento; quem não responde espera 2 e depois 4 vezes mais
  TENTA_S: 0.5,                                   // s até procurar de novo onde ele nasça escondido. De 3 em 3 s a 80 km/h, 66 m de pista por vez, pulava a curva certa e perdia mais 15 s (54 s até o convite, na chuva)
  ALCANCA_S: 75, CONVIDA_S: 9, LADO_A_LADO: 12,   // até quando ele tenta chegar; quanto espera a resposta; m
  PISTA_M: 9, FORA_S: 5,                          // m do eixo que ainda é pista; s fora dela que perdem
  MIN_M: 700,                                     // a chegada é a primeira parada depois disto
  /* o nível sobe a cada vitória do jogador e desce a cada derrota, de 0 a NIVEIS */
  NIVEIS: 4, RITMO: 0.91, RITMO_N: 0.02,          // da máxima do carro do jogador; mais isto por nível
  ESPERA_M: 25, ESPERA: 0.1, SOLTA: 0.75, ATRAS_M: 20, CORRE: 0.07, SUMIU_M: 60,   // muito à frente ele tira o pé, também na curva, e não some da vista; atrás, aperta
  CURVA: { sport: 4.6, normal: 4, truck: 3 }, CURVA_N: 0.4, PRESSA: { sport: 4, normal: 2, truck: 2 },   // m/s² de lado; mais isto por nível, ou para alcançar (o esportivo com 2, na serra, ficava 25 s a 50 m atrás; os outros não foram medidos com mais)
  FREIA: 6, ATE: 99, FOLGA: 3,                    // m/s²; m que ele olha à frente; m entre os dois lado a lado
  PERTO_M: 45, CARRO_M: 6, LARGO_M: 2.4, NA_FRENTE_M: 14, CEDE: 9,   // m atrás em que já escolhe o lado; m entre os meios em que estão lado a lado, e em que não se tocam; m de vantagem para voltar à frente do outro; m/s a menos para entrar atrás
  VE_S: 5, VEM_MS: 13,                            // s livres que a contramão pede, e a velocidade que ele supõe em quem vem nela: a 94 km/h os 110 m de antes eram menos de 3 s, e ele batia de frente
  PASSA_M: 5, DIZ_S: 4,                           // m de vantagem que contam como ter passado; s entre um aviso e outro
  PTS: 300, PTS_VITORIA: 100, COLETE_A_CADA: 3,
});
const R = RACHA;
const NOME = { posto: 'O POSTO', celeiro: 'O CELEIRO', oficina: 'A OFICINA', lanchonete: 'A LANCHONETE', mirante: 'O MIRANTE' };   // casas há duas: não servem de chegada

/* a primeira parada a pelo menos MIN_M de `s` no sentido `dir`: { tipo, s, falta } */
export function chegadaDe(E, s, dir) {
  let m = null;
  for (const p of E.paradas) {
    if (!NOME[p.tipo]) continue;
    const L = E.comprimento, falta = (((p.s - s) * dir) % L + L) % L;
    if (falta >= R.MIN_M && (!m || falta < m.falta)) m = { tipo: p.tipo, s: p.s, falta };
  }
  return m;
}
/* a faixa (m à direita do eixo, no sentido dele) que deixa FOLGA até quem está em `lado` */
export function faixaLivre(lado, agora) {
  const direita = Math.max(1.9, lado + R.FOLGA), esquerda = Math.min(-1.9, lado - R.FOLGA);
  if (direita > 3.6) return Math.max(-3.6, esquerda);
  if (esquerda < -3.6) return direita;
  return agora < 0 ? esquerda : direita;           // dos dois lados cabe: fica no que está
}
/* o que a vitória `n` paga: [itens, pontos] */
export function premio(n) {
  const itens = [['ammo', 1], ['med', 1]];
  if (n % R.COLETE_A_CADA === 0) itens.push(['colete2']);
  return [itens, R.PTS + R.PTS_VITORIA * Math.min(n, 5)];
}

/* deps: { Transito, Estrada, Car, player, state, buzinada (js/buzina.js), creditar (Pickups), avisar, banner, pode () (ninguém atrás, nada acontecendo), solo (): foi para a partida online, acabou sem prêmio,
   mostrar (lugar, metros), som { valendo, ganhou } } */
/* m/s a menos que o jogador, a `g` m à frente dele: devagar de longe (com 9 a menos, de 290 m ele levava 30 s), e já na velocidade dele
   (menos SOBRA) ao ser alcançado. É o que ele ganha acelerando a PEGA m/s² até faltarem JUNTO m: com 0,35·g só, a 112 km/h o jogador chegava a 42 km/h de diferença e batia na traseira dele.
   Quem sai de uma curva acelera a 3 m/s² enquanto ele responde: o que o jogador GANHA em 1 s entra na conta (`acelera`), e a folga vem aos 22 m. Pela velocidade
   de agora, e só aos 12 m, chegava a 27 km/h de diferença na reta dos 1 375 m: 27 batidas em 55 largadas ali, hoje 5 em 51 */
const PEGA = 2, JUNTO = 22, SOBRA = 2.2;   // SOBRA: m/s que seguem a menos, para emparelhar
export const deixaSe = g => Math.min(0.35 * g, SOBRA + Math.sqrt(2 * PEGA * Math.max(0, g - JUNTO)));

export function criarRacha({ Transito, Estrada: E, Car, player, state, buzinada, creditar = () => '', avisar = () => {}, banner = () => {}, pode = () => true, solo = () => true, mostrar = () => {}, som = {} }) {
  const L = E.comprimento, volta = d => d - Math.round(d / L) * L;
  let espera = R.PRIMEIRO_S, sossego = 0, ignorou = 1, vitorias = 0, nivel = 0, fase = '', c = null, dir = 1, desde = 0, junto = 0, fora = 0, alvo = null, eu = 0, ele = 0, antesEu = 0, antesEle = 0, dito = 0, frente = 0, passou = 0, naTela = '', velAntes = 0, acelera = 0;
  /* quem está na frente: o recado novo toma o lugar do que esperava a vez, e o que deixou de ser verdade não aparece */
  const lugar = (msg, ms) => { const eraEu = eu <= ele; avisar(msg, ms, { canal: 'racha', vale: () => fase === 'corre' && eu <= ele === eraEu }); };
  const zerar = () => { if (c) c.racha = null; c = null; fase = ''; alvo = null; fora = junto = 0; };
  const larga = (s = R.ENTRE_S) => { zerar(); espera = s; };
  /* onde o jogador está na pista: { s, d, lado (no sentido da corrida) }, ou null */
  function naPista() {
    const q = state.driving ? E.em(player.pos.x, player.pos.z) : null;
    if (!q || q.via !== 0 || q.d > R.PISTA_M) return null;
    const a = E.pontoEm(q.s);
    return { s: q.s, lado: (-(player.pos.x - a.x) * a.tz + (player.pos.z - a.z) * a.tx) * dir, frente: a };
  }
  function perdeu(sub) { nivel = Math.max(0, nivel - 1); larga(); banner({ titulo: 'VOCÊ PERDEU O RACHA', sub, prio: 'evento' }); }
  function ganhou(como) {
    vitorias++; nivel = Math.min(R.NIVEIS, nivel + 1); larga();
    const [itens, pts] = premio(vitorias);
    if (som.ganhou) som.ganhou();
    banner({ titulo: 'VOCÊ GANHOU O RACHA', sub: `${creditar(itens, pts)}${como ? ` · ${como}` : ''}`, prio: 'evento' });
  }
  function update(dt, t) {
    passo(dt, t);
    const on = fase === 'corre', m = on ? Math.max(0, Math.ceil(eu / 10) * 10) : 0, chave = on ? `${eu <= ele ? 1 : 2} ${m}` : '';
    if (chave !== naTela) { naTela = chave; mostrar(on ? (eu <= ele ? 1 : 2) : 0, m); }
  }
  function passo(dt, t) {
    if (player.dead || !solo() || !Transito.ligado) { if (fase) larga(); return; }
    const vel = state.driving ? Math.hypot(Car.chassisBody.velocity.x, Car.chassisBody.velocity.z) : 0;
    acelera += (Math.max(0, Math.min(4, (vel - velAntes) / Math.max(dt, 1e-3))) - acelera) * Math.min(1, dt * 4); velAntes = vel;
    const p = naPista();
    if (!fase) {
      if (!p || vel * 3.6 < R.KMH_MIN) return;
      /* o relógio anda também com evento na estrada: ao volante quase sempre há um, e o segundo racha levava 10 minutos */
      espera -= dt; sossego = pode() ? sossego - dt : R.RESPIRO_S;
      if (espera > 0 || sossego > 0) return;
      const b = Car.chassisBody.velocity;
      dir = b.x * p.frente.tx + b.z * p.frente.tz > 0 ? 1 : -1;
      c = Transito.desafiar(p.s, dir, vel);
      if (!c) { espera = R.TENTA_S; return; }
      c.racha = { vel, faixa: 1.9, curva: 0, freia: R.FREIA, ate: R.ATE };
      fase = 'chega'; desde = t; junto = 0;
      return;
    }
    const some = !Transito.rodando.includes(c);
    if (fase !== 'corre') {
      const livre = pode();
      if (some || !p || !livre || (b => (b.x * p.frente.tx + b.z * p.frente.tz) * dir)(Car.chassisBody.velocity) < 0) {
        /* quem saiu da pista ou deu meia-volta não quis: 60 s. Quem foi interrompido (o alarme do morro, a patrulha) não recusou nada: volta depois do respiro */
        if ((fora += dt) > 1.5 || some) larga(some ? 20 : livre ? 60 : 0);
        return;
      }
      fora = 0;
    }
    const D = c && !some ? c.racha : null, meu = Car.cfg.maxKmh / 3.6;
    if (D) {
      const folga = ele < eu - R.ESPERA_M, ritmo = R.RITMO + R.RITMO_N * nivel + (ele > eu + R.ATRAS_M ? R.CORRE : folga ? -R.ESPERA : 0),
        teto = Math.min(c.v.cfg.maxKmh / 3.6, meu * ritmo, ele < eu - R.SUMIU_M ? Math.max(10, vel + 2) : Infinity), g = p ? volta(c.q.s - p.s) * dir : 99;   // g: quanto ele está à frente
      D.curva = R.CURVA[c.v.cfg.engine] + (fase === 'chega' ? R.PRESSA[c.v.cfg.engine] : R.CURVA_N * nivel);
      if (fase === 'corre' && folga) D.curva *= R.SOLTA;
      D.vel = fase === 'corre' ? teto : Math.max(7, Math.min(c.v.cfg.maxKmh / 3.6, g > 0 ? vel + acelera - deixaSe(g) : vel + Math.min(16, -g * 0.35)));
      /* perto do jogador ele escolhe o lado que está livre; a contramão só sem ninguém vindo */
      if (p && g > -R.PERTO_M && g < 9) {
        let f = faixaLivre(p.lado, D.faixa);
        if (f < 0 && !Transito.livreEm(c, f, Math.max(110, (c.v.chassisBody.velocity.length() + R.VEM_MS) * R.VE_S), Car.atual)) f = Math.max(1.9, Math.min(3.6, p.lado + R.FOLGA));
        /* lado a lado, a outra faixa fica do outro lado do jogador, e ir para ela era passar por dentro dele: freia e entra atrás */
        const aoLado = c.q.lado * dir - p.lado, eDireita = aoLado > 0;
        if (Math.abs(g) < R.CARRO_M && Math.abs(aoLado) > 1 && f > p.lado !== eDireita) { f = eDireita ? 3.6 : Math.min(-1.9, p.lado - R.FOLGA); D.vel = Math.min(D.vel, Math.max(6, vel - R.CEDE)); }
        D.faixa = f;
        /* na frente e na mesma faixa: primeiro sai para o lado, depois tira o pé. Freando ali, emparelhava no para-choque de quem vinha atrás */
        if (fase !== 'corre' && g > 0 && Math.abs(aoLado) < R.LARGO_M) D.vel = Math.max(D.vel, vel + 1);
      } else if (g >= R.NA_FRENTE_M || g <= -R.PERTO_M) D.faixa = 1.9;      // ficou para trás no meio da ultrapassagem: volta para a mão. Seguia na contramão até bater de frente
      if (fase === 'chega') {
        junto = Math.abs(g) < R.LADO_A_LADO ? junto + dt : 0;
        if (t - desde > R.ALCANCA_S) { larga(40); return; }
        if (junto < 0.4) return;
        alvo = chegadaDe(E, p.s, dir);
        fase = 'convida'; desde = t; c.buz = t; c.buzS = 0.5;
        const eraDele = c;
        banner({ titulo: `RACHA ATÉ ${NOME[alvo.tipo]}?`, sub: `buzine para aceitar · ${Math.round(alvo.falta / 50) * 50} m`, prio: 'evento', vale: () => fase === 'convida' && c === eraDele });
        return;
      }
      if (fase === 'convida') {
        if (buzinada.t > desde) {
          alvo = chegadaDe(E, p.s, dir); eu = alvo.falta; ele = eu - g; antesEu = p.s; antesEle = c.q.s; dito = 0; ignorou = 1; fora = 0; frente = eu <= ele ? 1 : 2; passou = t;
          fase = 'corre'; desde = t;
          if (som.valendo) som.valendo();
          banner({ titulo: 'VALENDO!', canal: BOTAO, sub: `até ${NOME[alvo.tipo].toLowerCase()} · ${Math.round(eu / 10) * 10} m`, prio: 'evento', vale: () => fase === 'corre' });
        } else if (t - desde > R.CONVIDA_S) { c.pressa = t; ignorou = Math.min(R.IGNORA, ignorou * 2); larga(R.ENTRE_S * ignorou); }
        return;
      }
    }
    /* correndo */
    if (D) { ele -= volta(c.q.s - antesEle) * dir; antesEle = c.q.s; }
    if (p) { eu -= volta(p.s - antesEu) * dir; antesEu = p.s; fora = 0; }
    else if ((fora += dt) > R.FORA_S) { perdeu(state.driving ? 'você saiu da pista' : 'você desceu do carro'); return; }
    if (some) { ganhou('ele ficou pelo caminho'); return; }
    if (eu <= 0) { ganhou(''); return; }
    if (ele <= 0) { perdeu(`por ${Math.max(1, Math.round(eu))} metros`); return; }
    /* quem está na frente muda: no headset, ao volante, é por aqui que se sabe */
    const agora = eu < ele - R.PASSA_M ? 1 : ele < eu - R.PASSA_M ? 2 : frente;
    if (agora !== frente && t - passou > R.DIZ_S && eu > 330) { frente = agora; passou = t; lugar(agora === 1 ? 'Você passou à frente' : 'Ele passou à frente', 1300); }
    if (!dito && eu < 300) { dito = 1; lugar(eu <= ele ? 'Faltam 300 m: você está na frente' : 'Faltam 300 m: ele está na frente', 1800); }
  }
  /* no radar: o outro carro e, na borda, para que lado fica a chegada */
  function pintar(ctx, C, alcance, pos, yaw) {
    if (fase !== 'corre' || !c) return;
    const por = (x, z, f) => {
      let a = (x - pos.x) / alcance * C, b = (z - pos.z) / alcance * C; const d = Math.hypot(a, b), max = C * 0.8;
      if (d > max) { a *= max / d; b *= max / d; }
      ctx.save(); ctx.translate(a, b); ctx.rotate(-yaw); f(); ctx.restore();
    };
    const q = E.pontoEm(alvo.s), b = c.v.chassisBody.position;
    por(q.x, q.z, () => {
      ctx.fillStyle = '#111'; ctx.fillRect(-6.5, -6.5, 13, 13); ctx.fillStyle = '#fff';
      for (let i = 0; i < 9; i++) if (!(i % 2)) ctx.fillRect(-5.4 + (i % 3) * 3.6, -5.4 + Math.floor(i / 3) * 3.6, 3.6, 3.6);
    });
    por(b.x, b.z, () => { ctx.fillStyle = '#ff8a1f'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
  }
  function recomecar() { zerar(); espera = R.PRIMEIRO_S; vitorias = nivel = sossego = 0; ignorou = 1; naTela = ''; mostrar(0, 0); }   // já: no menu o quadro não roda
  return { update, pintar, recomecar, get fase() { return fase; }, get rival() { return c; }, get alvo() { return alvo; }, get vitorias() { return vitorias; }, get faltam() { return [eu, ele]; }, get nivel() { return nivel; }, set nivel(n) { nivel = n; }, chamar() { espera = 0; } };
}
