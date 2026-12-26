/* ================================================================
   O ÍMÃ — a bala que ia raspar no corpo entra nele. Só em VR.

   POR QUÊ. Depois de firmar a arma (js/xr/xrfirmeza.js) ainda sobra o erro de
   quem mira: a mão real nunca põe a massa no lugar exato. Quem faz tiro de VR
   assume isso. O Space Pirate Trainer trava o alvo por 0,06 s e "if after that
   time, your aim is still within 10 degrees of the target, it's a guaranteed
   hit"; e imã de bala invisível em VR acerta mais, quase não se nota e é o
   preferido (Exploring Aim Assistance…, 2025). Aqui o cone é dez vezes mais
   estreito que o de lá: conserta o quase, não mira por ninguém.

   AS REGRAS
   · só quem o jogador VÊ: dentro da vista, com a linha de visada do tiro e o
     que a tela desenha livres (a régua da assistência do toque);
   · nunca puxa para a CABEÇA: tiro na cabeça é de quem mirou nela;
   · tiro que já ia acertar não é tocado; o que só RASPAVA (a menos da margem
     abaixo da pele) entra mais um dedo na MESMA esfera, a que ele já acertava;
   · nada disto chega ao servidor, que confere o dano como sempre.
   A MARGEM. A dispersão da arma entra DEPOIS do ímã (até 5,5 cm a 25 m no
   fuzil). Com a bala posta a 65 % do raio, a esfera grossa do boneco antigo
   deixava 10 cm até a borda; as bolas miúdas do corpo desenhado (js/corpos.js)
   deixam 1 ou 2, e um em cada cinco tiros puxados errava. Por isso a bala entra
   a pelo menos MARGEM da borda, ou no centro de quem é mais fino que isso, e
   entre dois pedaços quase à mesma distância ganha o mais cheio.
   test/ima-corpo.test.js
   ================================================================ */
const GRAU = Math.PI / 180;
export const IMA = Object.freeze({
  CONE: 1.0 * Math.PI / 180,   // folga máxima entre a reta e a pele do alvo
  LADO: 0.45,                  // m: e nunca mais que isto de lado, longe
  /* inimigo com as bolas na PELE desenhada: [cone, m de lado] por espécie. As
     esferas do boneco antigo passavam 10 a 20 cm da pele, e a sentinela virou um
     soldado do tamanho de gente: o mesmo cone contado da pele nova perdoava
     menos. Estes devolvem o perdão de antes, medido lado a lado na página.
     A visada continua sendo a de sempre: quem a tela não mostra não puxa nada */
  FINO: Object.freeze({ soldado: [2.2 * GRAU, 0.77], esqueleto: [2.1 * GRAU, 0.72], zumbi: [2.3 * GRAU, 0.65], robo: [2.0 * GRAU, 0.60] }),
  FUNDO: 0.65,                 // a bala entra a esta fração do raio da esfera
  MARGEM: 0.075,               // m da borda da esfera ao ponto em que a bala entra
  VISTA: Math.cos(50 * Math.PI / 180),
  SEGUE: Math.cos(8 * Math.PI / 180),   // cone em que a velocidade do alvo é medida
  TENTA: 4,
});

/* ================================================================
   POR QUAL OLHO ELE MIRA — a arma aprende, sem perguntar.

   O DEFEITO. Mirar pelo botão põe a arma no olho direito (`prefs.olho`). Um
   terço das pessoas mira com o esquerdo, e com os dois olhos abertos a mira de
   perto aparece DUAS vezes: quem cobre o inimigo com a imagem do outro olho
   atira 4,9° para o lado, 2,7 m a 37 m. Medido: 0 de 42 tiros no corpo contra
   48 de 48 pelo olho certo, com a mesma mão. A opção existe no menu, mas quem
   erra assim não tem como adivinhar que é isso.

   A PROVA É A TELA: no instante do tiro, a reta que sai do OUTRO olho e passa
   na massa de mira entra no corpo, e a do olho usado passa longe dele. Seis
   tiros assim, em dois apertos ou mais, trocam o olho. Um tiro mirado certo pelo olho de
   sempre zera a conta, e cada troca dobra a prova que a próxima exige. Quem
   escolheu no menu manda: `escolheu()` desliga o aprendizado.
   Nada aqui mexe no tiro: ele continua saindo por onde a arma aponta.
   ================================================================ */
export const OLHO = Object.freeze({ DENTRO: 0.4, FORA: 1.5, TIROS: 6, APERTO_MS: 250 });
export function criarOlhoAprendido({ trocar }) {
  let votos = 0, apertos = 0, ultimo = -1e9, exige = OLHO.TIROS, manual = false;
  const graus = m => (m ? Math.atan2(m.falta, m.d) * 180 / Math.PI : Infinity);
  return {
    /* `usado` e `outro`: o `Ima.mede` da reta de cada olho pela massa de mira */
    tiro(usado, outro, agora) {
      const u = graus(usado), o = graus(outro);
      const peloOutro = o < OLHO.DENTRO && u > OLHO.FORA;
      if (!manual) {
        if (u < OLHO.DENTRO) votos = apertos = 0;
        else if (peloOutro) {
          votos++; if (agora - ultimo > OLHO.APERTO_MS || !apertos) apertos++;
          if (votos >= exige && apertos >= 2) { votos = apertos = 0; exige *= 2; trocar(); }
        }
      }
      ultimo = agora;
      return peloOutro;
    },
    escolheu() { manual = true; votos = apertos = 0; },
    estado: () => ({ votos, apertos, exige, manual }),
  };
}

export function criarIma(THREE, { corpo, visivel, listas, combate }) {
  const v = new THREE.Vector3(), c = new THREE.Vector3(), eixo = new THREE.Vector3();
  const antes = new THREE.Vector3(), vel = new THREE.Vector3();
  let seguido = null, ultimo = null, recusou = false;   // recusou: havia corpo no cone, e a visada disse não
  const cand = [];
  const entra = r => Math.max(0, Math.min(r * IMA.FUNDO, r - IMA.MARGEM));   // a esta distância do centro
  const gira = (d, D, r, ang) => { eixo.crossVectors(d, v); if (eixo.lengthSq() < 1e-14) return false; d.applyAxisAngle(eixo.normalize(), ang - Math.asin(Math.min(1, entra(r) / D))).normalize(); return true; };

  const vale = a => a && a.alive && a.enabled !== false && a.group && combate(a);

  /* uma vez por quadro: a velocidade de quem está perto da linha de mira */
  function quadro(o, d, dt, alcance) {
    let melhor = IMA.SEGUE, alvo = null;
    for (const l of listas()) for (const a of l) {
      if (!vale(a)) continue;
      v.copy(a.group.position).sub(o); v.y += 0.9;
      const D = v.length();
      if (D > alcance || D < 0.5) continue;
      const k = v.dot(d) / D;
      if (k > melhor) { melhor = k; alvo = a; }
    }
    if (alvo && alvo === seguido && dt > 0) {
      v.copy(alvo.group.position).sub(antes).divideScalar(dt);
      if (v.lengthSq() < 400) vel.lerp(v, 1 - Math.exp(-dt / 0.12)); else vel.set(0, 0, 0);
    } else vel.set(0, 0, 0);
    seguido = alvo;
    if (alvo) antes.copy(alvo.group.position);
  }

  /* gira o versor `d` para dentro do corpo, se faltava pouco. `bala` = m/s do
     projétil (0 = instantâneo) e `queda` = m/s²: a esfera é a do instante em
     que a bala chega. Devolve o alvo, ou null se o tiro ficou como estava. */
  function puxa(o, d, { olho, frente, alcance = 200, bala = 0, queda = 0 }) {
    recusou = false;
    ultimo = null;
    cand.length = 0;
    let fundo = -1, fx = 0, fy = 0, fz = 0, fr = 0, fD = 0, fAng = 0;   // a esfera em que a reta já entra mais
    const L = listas();                       // L[0] = jogadores remotos: só as esferas que a vítima confere
    for (const l of L) for (const a of l) {
      if (!vale(a)) continue;
      v.copy(a.group.position).sub(o);
      const voo = bala > 0 ? v.length() / bala : 0;
      if (v.length() > alcance) continue;
      const fino = l !== L[0] && a.corpo && IMA.FINO[a.corpo.especie], cone = fino ? fino[0] : IMA.CONE, lado = fino ? fino[1] : IMA.LADO;
      /* a mira certa passa onde ele VAI estar: a 200 m, com o plasma, 7 m à frente de quem anda e 2 m acima */
      const lista = l === L[0] ? a.hitSpheres() : corpo.naReta(a, o, d, alcance, (a === seguido ? vel.length() * voo : 0) + 0.5 * queda * voo * voo);
      for (const s of lista) {
        c.copy(s.c);
        if (bala > 0) {
          const t = s.c.distanceTo(o) / bala;
          if (a === seguido) c.addScaledVector(vel, t);
          c.y += 0.5 * queda * t * t;
        }
        v.copy(c).sub(o);
        const D = v.length();
        if (D < 0.6) continue;
        const ang = v.angleTo(d), pele = Math.asin(Math.min(1, s.r / D)), falta = ang - pele;
        if (falta <= 0) {                                  // já acertava
          const f = -falta * D;
          if (l === L[0] || f >= IMA.MARGEM) return null;  // jogador remoto: como sempre foi
          if (f > fundo) { fundo = f; fx = v.x; fy = v.y; fz = v.z; fr = s.r; fD = D; fAng = ang; }
          continue;
        }
        if (s.part === 'head' || falta > cone || falta * D > lado) continue;
        cand.push({ a, x: c.x, y: c.y, z: c.z, s: { x: s.c.x, y: s.c.y, z: s.c.z }, r: s.r, D, ang, falta });
      }
    }
    if (fundo >= 0) {                                      // raspava: mais fundo na mesma
      if (Math.sin(fAng) * fD > entra(fr)) { v.set(fx, fy, fz).normalize(); gira(d, fD, fr, fAng); }
      return null;
    }
    for (const k of cand) k.custo = k.falta * k.D + 2 * Math.max(0, IMA.MARGEM - k.r);
    cand.sort((p, q) => p.custo - q.custo);
    for (let i = 0; i < cand.length && i < IMA.TENTA; i++) {
      const k = cand[i];
      v.set(k.s.x - olho.x, k.s.y - olho.y, k.s.z - olho.z);
      if (v.dot(frente) < IMA.VISTA * v.length() || !visivel(olho, k.s, k.r, k.a)) continue;
      v.set(k.x - o.x, k.y - o.y, k.z - o.z).normalize();
      if (!gira(d, k.D, k.r, k.ang)) return null;
      ultimo = { alvo: k.a, graus: k.falta * 180 / Math.PI };
      return k.a;
    }
    recusou = cand.length > 0;
    return null;
  }
  /* PARA O DIÁRIO: por onde a linha de mira passou, medido do inimigo mais perto
     dela. `d` = distância; `falta` = m entre a reta e a pele (0 = dentro);
     `lado`/`alto` = ° da mira à direita/acima do MEIO do corpo. Erro que se
     repete para um lado é defeito (o olho errado na mira, o cano torto); espalhado
     é mão. null = ninguém a menos de 15° */
  function mede(o, d, alcance = 200) {
    let menor = 15 * Math.PI / 180, r = null;
    for (const l of listas()) for (const a of l) {
      if (!vale(a)) continue;
      const base = a.hitSpheres();
      if (!base.length) continue;
      let pe = Infinity, topo = -Infinity;
      for (const s of base) { pe = Math.min(pe, s.c.y - s.r); topo = Math.max(topo, s.c.y + s.r); }
      const meio = (Math.min(pe, a.group.position.y) + topo) / 2;
      v.set(a.group.position.x, meio, a.group.position.z).sub(o);
      const D = v.length(), ang = v.angleTo(d);
      if (D > alcance || D < 0.5 || ang >= menor) continue;
      menor = ang;
      const plano = Math.hypot(d.x, d.z) || 1e-6, V = Math.hypot(v.x, v.z) || 1e-6;
      r = { a, d: D, lado: Math.asin((d.z * v.x - d.x * v.z) / (plano * V)), alto: Math.atan2(d.y, plano) - Math.atan2(v.y, V) };
    }
    if (!r) return null;
    let falta = Infinity;
    for (const s of listas()[0].includes(r.a) ? r.a.hitSpheres() : corpo.naReta(r.a, o, d, alcance, Infinity)) {
      v.copy(s.c).sub(o);
      falta = Math.min(falta, v.addScaledVector(d, -Math.max(0, v.dot(d))).length() - s.r);
    }
    return { d: r.d, falta: Math.max(0, falta), lado: r.lado * 180 / Math.PI, alto: r.alto * 180 / Math.PI };
  }
  return { quadro, puxa, mede, get ultimo() { return ultimo; }, get recusou() { return recusou; }, get seguido() { return seguido; }, vel };
}
