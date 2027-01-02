//# allFunctionsCalledOnLoad
/* ================================================================
   EVENTOS PARA QUEM ESTÁ DIRIGINDO: bloqueio na pista e carga em fuga.

   Mesmo diretor, mesmos caminhões e mesmos soldados de js/eventos.js, que
   chama isto e empresta as ferramentas (`T`). Regras de quem está de headset
   ao volante, sem arma na mão e sem retrovisor:

   · TUDO ACONTECE À FRENTE. Perseguidor atrás obriga a virar a cabeça a
     90 km/h, e do volante não se responde. Aqui quem persegue é o jogador.
   · NADA PEDE FREADA. O bloqueio se vê da faixa de quem vem em todo o trecho VE_DE, e a
     faixa de quem dirige está tapada com madeira, que quebra sem segurar o
     carro. O caminhão em fuga anda conforme o jogador: a distância de frear
     nunca é necessária (`querNaFuga`).
   · QUEM NÃO QUER PASSA. O acostamento da direita fica livre; o caminhão que
     ninguém segue vai embora.
   Puro de desenho: escreve em `cena`, que js/eventosdesenho.js lê.
   ================================================================ */
import * as THREE from 'three';
import { PISTA } from './estrada.js';
import { TRANSITO } from './transito.js';
import { CAMINHAO, MEDIDAS_DO_CAMINHAO } from './frentedocaminhao.js';

export const VOLANTE = Object.freeze(['bloqueio', 'fuga']);
export const BLOQUEIO = Object.freeze({
  PERTO: 230, LONGE: 460, AVISA: 230,               // m: onde se monta, onde se avisa
  /* m antes dele de onde a madeira se vê, da faixa (1,9 m do eixo, olho a 1,2 m): só de 110 m,
     uma lombada a escondia de 80 a 30 e ela aparecia em cima do carro */
  VE_DE: [110, 80, 55, 30], FAIXA: 1.9, OLHO: 1.2,
  /* raio da curva, em m: no lugar dele e nos 60 m antes. Pedindo 170 em tudo ele só cabia em 5 lugares da volta;
     quem garante que a madeira se vê a tempo é o VE_DE */
  RAIO: 120, RAIO_ANTES: 60,
  /* m de cada peça (madeira, caminhões, gente, desvio) até carro parado, civil, robô, carro
     abandonado ou ponto de ônibus da beira da pista: 22 de 45 nasciam a menos de 20 m de um */
  LIVRE: 20,
  LADO: 2.35, LARGO: 4.4, ALTO: 1.12,                // a madeira: m à direita do eixo, largura e altura
  SOLDADOS: 3, PREMIO: [60, 95, 130], PASSOU: 110, ESPERA_S: 120, CARGA: 3.4,
});
export const TABUAS = Object.freeze([0.55, 0.98]);      // altura do meio de cada tábua
export const FUGA = Object.freeze({
  PERTO: 110, LONGE: 420, METROS: 2700,              // m à frente em que aparece; pista que ele tem para correr
  FOLGA: 14, COLA: 34, SEGUNDOS: 3.5, CARGAS: 3,     // m entre os carros que ele não deixa encurtar; perto o bastante para a carga cair
  CRUZEIRO: 16, ESPERA: 9, MAX: 38, ACELERA: 6, CALMO: 1.6,   // m/s e m/s²
  PERDE: 330, DESISTE_S: 110, A_PE_S: 12,
});

/* A VELOCIDADE DO CAMINHÃO. Longe, anda mais devagar que o jogador e se deixa
   alcançar. Perto, o que manda é a folga: ele vai rápido o bastante para o
   jogador chegar à FOLGA sem tocar no freio (a aproximação nunca pede mais que CALMO,
   que é tirar o pé). */
export function querNaFuga(vao, vJogador) {
  const livre = Math.max(0, vao - FUGA.FOLGA);
  const seguro = vJogador - Math.sqrt(2 * FUGA.CALMO * livre) + (vao < FUGA.FOLGA ? 4 : 0);
  const passeio = vao > 50 ? Math.max(FUGA.ESPERA, Math.min(FUGA.CRUZEIRO, vJogador * 0.75)) : FUGA.CRUZEIRO;
  return Math.min(FUGA.MAX, Math.max(passeio, seguro));
}

export function criarEventosDoVolante(T) {
  const { cena, player, state, Estrada, heightAt, frota, SFX, novo, mudar, dizer, livres, andavel, some, linhaDeVista, porSoldado, pousar, tracarEm, porNaRota, traseira, premiar, adiante, bater, addScore, naPista, volante, alcanca, alturaNaPista,
    quieto, estorvo } = T;
  const A = cena.carros[0], B = cena.carros[cena.carros.length - 1], M = cena.barreira;   // o do estrado cheio é o último
  const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _m = new THREE.Matrix4();
  const lugar = (s, dir, lado) => { const q = Estrada.pontoEm(s), x = q.tx * dir, z = q.tz * dir; return { x: q.x - z * lado, z: q.z + x * lado, tx: x, tz: z, curva: q.curva }; };
  const naVia = P => { const q = Estrada && Estrada.em(P.x, P.z); return q && q.via === Estrada.circuito.id && q.d < PISTA.MEIA + 3 ? q : null; };
  const ligar = (c, i) => { c.on = true; c.giro = 0; c.aberta = 0; c.parado = 0; c.alerta = false; c.item = frota.por(i, c, () => { c.on = false; }); };
  /* quem está na pista, dirigindo, e para onde vai. Procurado, a patrulha já é o evento dele */
  function saida() {
    if (!state.driving || quieto() || cena.carros.some(c => c.on)) return null;
    const q = naVia(player.pos), v = volante.vx * (q ? q.tx : 0) + volante.vz * (q ? q.tz : 0);
    return q && Math.abs(v) > 5 ? { s: q.s, dir: Math.sign(v) } : null;
  }

  /* ================= BLOQUEIO ================= */
  const bloqueio = {
    iniciar() {
      const eu = saida();
      if (!eu || M.on || livres().length < BLOQUEIO.SOLDADOS) return null;
      for (let r = BLOQUEIO.PERTO; r <= BLOQUEIO.LONGE; r += 20) {
        const s = eu.s + eu.dir * r, em = (u, lado) => lugar(s + eu.dir * u, eu.dir, lado), c = em(0, 0);
        const reto = [-60, -30, 0, 15].every(u => Math.abs(em(u, 0).curva) < 1 / (u < 0 ? BLOQUEIO.RAIO_ANTES : BLOQUEIO.RAIO));
        if (!reto || [-20, 0, 20].some(u => { const p = em(u, 0), q = Estrada.em(p.x, p.z); return !q || q.vao; }) || Estrada.naParada(c.x, c.z, 25)) continue;
        if (Estrada.serra(c.x, c.z) >= 3 || (heightAt.favela && heightAt.favela.dentro(c.x, c.z, 60))) continue;      // na serra e no pé do morro, não
        /* o desvio pela direita é chão de verdade, e o caminhão de trás e a gente têm onde ficar */
        if (![-16, -8, 0, 8, 16].every(u => { const p = em(u, 7.4); return andavel(p.x, p.z, 1.3); })) continue;
        const atras = em(9, -8), postos = [em(4, -10.5), em(15, -5), em(16, -10)];
        if (![atras, em(6, -8), em(12, -8), ...postos].every(p => andavel(p.x, p.z, 1))) continue;
        const alvo = em(0, BLOQUEIO.LADO), ya = heightAt(alvo.x, alvo.z) + 0.9;
        if (!BLOQUEIO.VE_DE.every(u => { const de = em(-u, BLOQUEIO.FAIXA); return linhaDeVista(de.x, heightAt(de.x, de.z) + BLOQUEIO.OLHO, de.z, alvo.x, ya, alvo.z); })) continue;
        const pecas = [alvo, em(0, BLOQUEIO.LADO + BLOQUEIO.LARGO / 2), em(0, -3.3), atras, ...postos, em(-16, 7.4), em(16, 7.4)];
        if (pecas.some(p => estorvo(p.x, p.z, BLOQUEIO.LIVRE) || Estrada.avulsos.some(a => Math.hypot(a.x - p.x, a.z - p.z) < BLOQUEIO.LIVRE))) continue;
        if (![em(0, -3.3), atras, alvo, ...postos].every(p => some(p.x, heightAt(p.x, p.z), p.z, 2.2, 130))) continue;
        const ev = novo('bloqueio', atras.x, atras.z, { cx: alvo.x, cz: alvo.z, tx: c.tx, tz: c.tz, s, dir: eu.dir, furou: false, passou: false, limpou: false, avisou: false });
        const cruz = em(0, -3.3), g = 0.2;                      // atravessado, com a frente um pouco virada para quem vem
        pousar(A, cruz.x, cruz.z, c.tz * Math.cos(g) - c.tx * Math.sin(g), -c.tx * Math.cos(g) - c.tz * Math.sin(g)); ligar(A, 0);
        pousar(B, atras.x, atras.z, c.tx, c.tz); ligar(B, cena.carros.length - 1);
        armar(alvo, c);
        const gente = livres();
        postos.forEach((p, i) => { if (gente[i]) porSoldado(ev, gente[i], p, Math.atan2(-c.tx, -c.tz), [3, 6]); });
        mudar(ev, 'armado');
        return ev;
      }
      return null;
    },
    passo(ev, dt) {
      const P = player.pos, dx = P.x - ev.cx, dz = P.z - ev.cz, u = dx * ev.tx + dz * ev.tz, w = -dx * ev.tz + dz * ev.tx, d = Math.hypot(dx, dz);
      if (!ev.avisou && state.driving && u < 0 && d < BLOQUEIO.AVISA) { ev.avisou = true; dizer('BLOQUEIO NA PISTA<small>fure a madeira, à direita</small>', 4500, { x: ev.cx, z: ev.cz }); }
      if (state.driving && !M.quebrou && Math.abs(u) < 2.6 && Math.abs(w) < BLOQUEIO.LARGO / 2 + 0.7) {
        M.quebrou = 1e-3; M.vel = Math.min(26, Math.hypot(volante.vx, volante.vz)); M.vai = u <= 0 ? 1 : -1;
        if (SFX.madeira) SFX.madeira(P);
        ev.furou = true; addScore(300, false);
        [['ammo', 2], ['med', 2], ['nade', 1]].forEach(([tipo, q], i) => { const p = lugar(ev.s + ev.dir * M.vai * BLOQUEIO.PREMIO[i], ev.dir * M.vai, 1.9); naPista(p.x, p.z, tipo, q); });
        dizer('BLOQUEIO FURADO<small>prêmio na sua faixa</small>', 3000);
      }
      if (u > 0) ev.passou = true;
      if (!ev.limpou && ev.nasceram && !ev.gente.length && ev.mortos === ev.nasceram) { ev.limpou = true; dizer('BLOQUEIO DOMINADO<small>carga no caminhão</small>', 3500, B.position); }
      const q = traseira(B);
      if (alcanca(q, BLOQUEIO.CARGA) || !B.on || B.aberta > 0) {
        B.aberta = Math.min(1, B.aberta + dt / 0.6);
        if (B.aberta >= 1) {
          const x = q.x - Math.sin(B.yaw) * 1.4, z = q.z - Math.cos(B.yaw) * 1.4;      // atrás do para-choque, como a do comboio
          premiar('CARGA DO BLOQUEIO', x, alturaNaPista(x, z), z, [['colete3'], ['ammo', 2], ['med', 2], ['nade', 2]]); ev.fim = 'ganhou'; return;
        }
      }
      if (d > BLOQUEIO.PASSOU && (ev.passou || ev.furou)) ev.fim = ev.furou ? 'ganhou' : 'contornou';
      else if (d > BLOQUEIO.LONGE + 60 || (ev.t > BLOQUEIO.ESPERA_S && d > 60)) ev.fim = 'ignorado';
    },
  };
  function armar(p, c) {
    /* no plano da pista, que é inclinada nas curvas; −X é a direita de quem vem */
    const y = l => heightAt(p.x - c.tz * l, p.z + c.tx * l), a = l => heightAt(p.x + c.tx * l, p.z + c.tz * l);
    _f.set(c.tx * 2, a(1) - a(-1), c.tz * 2).normalize(); _r.set(c.tz * 4, y(-2) - y(2), -c.tx * 4).normalize();
    _u.crossVectors(_f, _r).normalize(); _r.crossVectors(_u, _f);
    M.on = true; M.quebrou = 0; M.vel = 0; M.vai = 1; M.x = p.x; M.z = p.z; M.y = heightAt(p.x, p.z); M.yaw = Math.atan2(c.tx, c.tz);
    M.q.setFromRotationMatrix(_m.makeBasis(_r, _u, _f));
  }

  /* ================= CARGA EM FUGA ================= */
  const PASSO = 2, POR_QUADRO = 14;                            // a rota é assentada aos poucos: inteira, custava um quadro
  const fuga = {
    iniciar() {
      const eu = saida();
      if (!eu) return null;
      const n = Math.ceil(FUGA.METROS / PASSO) + 1, ev = novo('fuga', player.pos.x, player.pos.z, { rota: new Float32Array(n * 7), n, feito: 0, s0: eu.s, dir: eu.dir, u: 0, v: FUGA.ESPERA, eu: 0, vEu: 0, colado: 0, cargas: 0, aPe: 0, lado: 0, desvio: null });
      mudar(ev, 'saindo');
      return ev;
    },
    passo(ev, dt) {
      if (ev.feito < ev.n) { for (let i = 0; i < POR_QUADRO && ev.feito < ev.n; i++, ev.feito++) tracarEm(ev.rota, ev.feito, ev.s0 + ev.dir * ev.feito * PASSO, ev.dir); }
      const antes = ev.eu, P = player.pos;
      ev.eu = naRota(ev, P, antes);
      ev.vEu += ((dt > 0 ? (ev.eu - antes) / dt : 0) - ev.vEu) * Math.min(1, dt * 5);
      if (ev.fase === 'saindo') {
        ev.x = P.x; ev.z = P.z;
        if (ev.t > 25 || !state.driving) { ev.fim = 'ignorado'; return; }
        if ((ev.olhar = (ev.olhar || 0) - dt) > 0) return;
        ev.olhar = 0.3;
        for (let u = ev.eu + FUGA.PERTO; u <= ev.eu + FUGA.LONGE && u < (ev.feito - 2) * PASSO; u += 20) {
          const k = Math.floor(u / PASSO) * 7, R = ev.rota;
          if (!some(R[k], R[k + 1], R[k + 2], 1.6, FUGA.PERTO)) continue;
          ev.u = u; ev.perde = Math.max(FUGA.PERDE, u - ev.eu + 60);        // ele pode nascer além do PERDE
          ev.v = Math.max(FUGA.ESPERA, ev.vEu * 0.7); porNaRota(B, ev.rota, u); ligar(B, cena.carros.length - 1); ev.x = B.position.x; ev.z = B.position.z;
          mudar(ev, 'fugindo'); dizer('CARGA EM FUGA<small>alcance o caminhão</small>', 4500);
          return;
        }
        return;
      }
      const vao = ev.u - ev.eu;
      if (!B.on) {                                             // explodiram o caminhão: a carga toda ficou ali
        premiar('CARGA EM FUGA', B.position.x, heightAt(B.position.x, B.position.z), B.position.z, [['colete3'], ['ammo', 2], ['med', 2], ['nade', 2]]);
        ev.fim = 'ganhou'; return;
      }
      ev.aPe = state.driving ? 0 : ev.aPe + dt;
      let quer = querNaFuga(vao, ev.vEu);
      if (ev.fase === 'fugindo') {
        const perto = state.driving && !player.dead && vao > 4 && vao < FUGA.COLA;
        ev.colado = perto ? ev.colado + dt : Math.max(0, ev.colado - dt * 0.5);
        if (perto && !ev.viu) { ev.viu = true; dizer('FIQUE COLADO NELE<small>a carga vai cair</small>', 2600); }
        if (ev.colado >= FUGA.SEGUNDOS) {
          ev.colado = 0; ev.cargas++;
          const q = traseira(B), fim = ev.cargas >= FUGA.CARGAS;
          naPista(q.x, q.z, ...(fim ? [(player.armor || 0) >= 100 ? 'colete3' : 'colete2'] : ev.cargas === 1 ? ['ammo', 2] : ['med', 2]), 1);
          if (SFX.caixaAbre) SFX.caixaAbre(q);
          addScore(fim ? 300 : 100, false);
          dizer(fim ? 'CARGA TOMADA<small>colete na sua faixa</small>' : `CAIXA ${ev.cargas} DE ${FUGA.CARGAS}<small>passe por cima</small>`, 2400);
          if (fim) { ev.ganhou = true; mudar(ev, 'embora'); }
        } else if (vao > ev.perde || vao < -15 || ev.aPe > FUGA.A_PE_S || ev.t > FUGA.DESISTE_S) {
          if (vao > 0 && state.driving) dizer('O CAMINHÃO ESCAPOU<small>outro ainda vem</small>', 2600);
          mudar(ev, 'embora');
        }
      } else {
        quer = vao > 0 ? Math.min(FUGA.MAX, Math.max(quer, ev.vEu + 9, 20)) : FUGA.ESPERA;
        if (some(B.position.x, B.position.y, B.position.z, 1.6, 150)) { B.on = false; ev.fim = ev.ganhou ? 'ganhou' : 'ignorado'; return; }
      }
      quer = naFrente(ev, quer, dt);
      ev.v += Math.max(-(ev.freia ? CAMINHAO.FREIO : 4) * dt, Math.min(FUGA.ACELERA * dt, quer - ev.v));
      ev.u += ev.v * dt; B.giro += ev.v * dt / 0.46;
      /* parado na pista (ultrapassado, ou no fim da rota): o pisca-alerta, como o do trânsito (js/eventosdesenho.js o desenha) */
      B.parado = ev.v < TRANSITO.ALERTA_MS ? B.parado + dt : 0; B.alerta = B.parado > TRANSITO.ALERTA_S;
      if (ev.u >= Math.min(ev.feito, ev.n) * PASSO - 4) { ev.u = Math.min(ev.feito, ev.n) * PASSO - 4; ev.v = 0; ev.fim = ev.ganhou ? 'ganhou' : 'ignorado'; }
      porNaRota(B, ev.rota, ev.u, ev.lado); ev.x = B.position.x; ev.z = B.position.z;
      if ((ev.som = (ev.som || 0) - dt) <= 0 && ev.v > 1 && SFX.motorLonge) { ev.som = 0.45; SFX.motorLonge(B.position); }
    },
  };
  /* O QUE ESTÁ NA FAIXA DO CAMINHÃO EM FUGA (js/frentedocaminhao.js). Fuga que para em qualquer coisa não é fuga: carro
     parado, largado ou lento na faixa ele contorna pela outra, se ela está livre até depois dele (quem vem de frente conta o que
     anda enquanto isso); sem ela, freia e vai atrás. O jogador que o fecha faz parar (e acende o pisca-alerta); o que vem de frente faz encostar
     e parar. Só freia o que o desvio não tira da frente a tempo, e a batida que sobra é dos dois lados (`bater`) */
  const { FRENTE, TRAS } = MEDIDAS_DO_CAMINHAO, _volta = {}, _outra = {};
  function naFrente(ev, quer, dt) {
    const v = ev.v, R = ev.rota;
    if (ev.desvio && ev.u - TRAS > ev.desvio.ate && !adiante(R, ev.u, 0, v, FRENTE + 8 + v, _volta)) ev.desvio = null;
    let alvo = ev.desvio ? CAMINHAO.OUTRA : 0;
    const d = adiante(R, ev.u, ev.lado, v);
    ev.freia = false;
    if (d) {
      const meu = d.quem !== 'carro';
      if (!meu && !ev.desvio && quer - d.vo > CAMINHAO.PASSA_MS && outraLivre(ev, Math.max(v, quer), d)) { ev.desvio = { ate: ev.u + FRENTE + d.m + 2 * d.L + 3 }; alvo = CAMINHAO.OUTRA; }
      else if (d.quem === 'jogador' && d.vo < -2) alvo = CAMINHAO.ENCOSTA;
      /* indo para o alvo, ele sai da frente a tempo? Senão, freia pelo que falta */
      const sep = MEDIDAS_DO_CAMINHAO.MEIA + d.deLado + CAMINHAO.MARGEM, anda = sep - Math.abs(d.w - ev.lado);
      const aTempo = Math.abs(d.w - alvo) >= sep && (v - d.vo) * (anda / CAMINHAO.LADO_MS) < d.m - 1;
      if (!aTempo) { quer = Math.min(quer, d.lim); ev.freia = d.lim < v; }
      ev.v = bater(ev.v, d);
    }
    ev.lado += Math.max(-CAMINHAO.LADO_MS * dt, Math.min(CAMINHAO.LADO_MS * dt, alvo - ev.lado));
    return quer;
  }
  /* a outra faixa livre de um caminhão e meio atrás da traseira (quem está ao lado ou vem ultrapassando) até depois dele,
     com quem vem de frente andando enquanto ele passa */
  const ATRAS = 2 * (FRENTE + TRAS) + 6;
  function outraLivre(ev, v, d) {
    /* quem anda no mesmo sentido estica a ultrapassagem: o que se ganha dele é a diferença */
    const de = Math.max(0, ev.u - ATRAS + FRENTE), janela = (d.m + 2 * d.L + ATRAS + 10) * v / (v - Math.max(0, d.vo)), o = adiante(ev.rota, de, CAMINHAO.OUTRA, v, janela + 90, _outra);
    return !o || o.m > janela + Math.max(0, -o.vo) * (janela / Math.max(v, 4));
  }
  /* onde `p` está ao longo da rota: anda do ponto anterior para o vizinho mais perto */
  function naRota(ev, p, u) {
    const R = ev.rota, d = i => (R[i * 7] - p.x) ** 2 + (R[i * 7 + 2] - p.z) ** 2, fim = ev.feito - 2;
    let i = Math.max(0, Math.min(fim, Math.round(u / PASSO)));
    while (i < fim && d(i + 1) < d(i)) i++;
    while (i > 0 && d(i - 1) < d(i)) i--;
    const j = Math.min(i, fim - 1), ax = R[j * 7 + 7] - R[j * 7], az = R[j * 7 + 9] - R[j * 7 + 2];
    return (j + ((p.x - R[j * 7]) * ax + (p.z - R[j * 7 + 2]) * az) / (ax * ax + az * az || 1)) * PASSO;
  }

  /* bala na madeira em pé: as duas tábuas, na pose do desenho */
  const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
  function raio(o, d, max) {
    if (!M.on || M.quebrou) return Infinity;
    _q.copy(M.q).invert(); _o.set(o.x - M.x, o.y - M.y, o.z - M.z).applyQuaternion(_q); _d.copy(d).applyQuaternion(_q);
    if (Math.abs(_d.z) < 1e-9) return Infinity;
    const t = (-Math.sign(_d.z) * 0.03 - _o.z) / _d.z;
    if (t < 0 || t >= max || Math.abs(_o.x + _d.x * t) > BLOQUEIO.LARGO / 2) return Infinity;
    const y = _o.y + _d.y * t;
    return TABUAS.some(h => Math.abs(y - h) < 0.14) ? t : Infinity;
  }
  return { eventos: { bloqueio, fuga }, raio };
}
