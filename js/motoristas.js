//# allFunctionsCalledOnLoad
/* ================================================================
   O MOTORISTA QUE REAGE (só no solo): a regra, sem THREE nem física.

   O dono: "tentar atingir pedreste, para o carro deles, temos que poder danificar
   alguns saiem aramdos... e te confronta!". Quem anda na estrada é o trânsito (js/transito.js);
   aqui mora o que faz o carro parar, o jeito de cada motorista e o que ele faz
   quando desce. Quem põe isso no jogo é js/confronto.js.

   · O CARRO PARA por coisa que o jogador entende: batida forte, fechar a passagem
     por FECHA_S, tiro no PNEU (manca até o acostamento), no MOTOR (fumaça, ele morre
     rolando) ou no VIDRO (freada), e a arma apontada de perto para quem está parado.
     Tiro na lataria continua sendo o de sempre: ele acelera e some.
   · CADA UM TEM UM JEITO, sorteado quando o carro aparece: medroso, calmo,
     esquentado ou valente. O jeito e o que ele sofreu decidem: a maioria foge a pé
     ou se rende de mãos ao alto, outros xingam, e alguns descem ARMADOS — perto de
     um em quatro, mais se o carro foi batido ou furado, menos de quem tem uma arma
     apontada para a cabeça, e nunca de quem só foi ultrapassado.
   · UM CONFRONTO POR VEZ, com INTERVALO_S entre o fim de um e o começo de outro:
     quem sorteou a arma fora dessa janela desce xingando (ou foge, se é medroso).

   [SEM LASTRO CITADO] a lembrança de jogos de mundo aberto (o pedestre parado por
   batida ou arma apontada foge, se rende ou discute, e uma fração desce armado) não
   tem fonte escrita aqui. As porcentagens são decisão daqui, do pedido do dono
   (alguns saem armados), para ele calibrar jogando.
   test/motoristas.test.js (centenas de encontros semeados)
   ================================================================ */

export const MOTORISTAS = Object.freeze({
  /* o jeito, e o peso dele no sorteio */
  PERFIS: Object.freeze([['medroso', 0.35], ['calmo', 0.3], ['esquentado', 0.2], ['valente', 0.15]]),
  /* a chance de descer armado pelo que ele sofreu, antes do jeito. Os pesos do jeito têm média 1 */
  ARMA: Object.freeze({ batida: 0.4, pneu: 0.45, motor: 0.45, vidro: 0.4, fechado: 0.25, apontado: 0.1 }),
  JEITO: Object.freeze({ medroso: 0.2, calmo: 0.8, esquentado: 1.5, valente: 2.6 }),
  ARMA_MAX: 0.85,
  /* sem arma: [foge, rende, xinga] por jeito; quem tem uma arma na cara quase sempre se rende */
  RESTO: Object.freeze({
    medroso: [0.65, 0.3, 0.05], calmo: [0.4, 0.4, 0.2], esquentado: [0.2, 0.2, 0.6], valente: [0.25, 0.25, 0.5],
    apontado: [0.22, 0.73, 0.05],
  }),
  INTERVALO_S: 90,                 // do fim de um confronto ao começo do outro
  FECHA_S: 14, FECHA_M: 12,        // parado e buzinando para o jogador a pé de pé na frente dele, a até FECHA_M: desce
  BATIDA_MS: 3.2,                  // a velocidade do carro muda tanto num quadro, com o do jogador encostado
  BATIDA_PERTO: 7,
  APONTA_M: 9, APONTA_S: 0.8, APONTA_RAIO: 1.3,   // a arma na cabine, de perto, por tanto tempo, com o carro parado
  /* como cada avaria faz o carro parar: segundos até zero, e se vai para o acostamento */
  PARA: Object.freeze({ batida: { s: 0.7 }, vidro: { s: 0.9 }, pneu: { s: 3.5, encosta: true }, motor: { s: 4.5, encosta: true, semGas: true }, fechado: { s: 0.3 }, apontado: { s: 0.3 } }),
});
const M = MOTORISTAS;
/* o que conta como motivo de parar. "ultrapassado" existe só para dizer que não é */
export const MOTIVOS = Object.freeze(Object.keys(M.ARMA));

export function perfilDe(sorte) {
  let r = sorte(), k = 0;
  for (const [nome, p] of M.PERFIS) { k += p; if (r < k) return nome; }
  return M.PERFIS[M.PERFIS.length - 1][0];
}
/* a chance de descer armado, de 0 a ARMA_MAX */
export const chanceDeArma = (perfil, motivo) => (M.ARMA[motivo] ? Math.min(M.ARMA_MAX, M.ARMA[motivo] * (M.JEITO[perfil] || 1)) : 0);

/* o que ele faz ao descer: 'foge' | 'rende' | 'xinga' | 'arma', ou null (não é motivo de descer).
   `podeArmar`: o portão do confronto (um por vez, com intervalo). Motivo nulo é o de sempre: capotou,
   afogou, pegou fogo, tomaram o carro — desce e corre */
export function reacaoDe(perfil, motivo, sorte, podeArmar = true) {
  if (motivo === null || motivo === undefined) return 'foge';
  if (!M.ARMA[motivo]) return null;
  const arma = sorte() < chanceDeArma(perfil, motivo);
  if (arma && podeArmar) return 'arma';
  if (arma) return perfil === 'medroso' ? 'foge' : 'xinga';      // quem queria brigar e não pode: grita
  const [f, r] = M.RESTO[motivo === 'apontado' ? 'apontado' : perfil] || M.RESTO.calmo, q = sorte();
  return q < f ? 'foge' : q < f + r ? 'rende' : 'xinga';
}

/* UM POR VEZ. `abrir` quando alguém desce armado, `fechar` quando ele sai do mundo (guardado) */
export function criarPortao(intervalo = M.INTERVALO_S) {
  const S = { aberto: false, fimEm: -Infinity, n: 0 };
  return {
    estado: S,
    pode: t => !S.aberto && t - S.fimEm >= intervalo,
    abrir(t) { if (S.aberto || t - S.fimEm < intervalo) return false; S.aberto = true; S.n++; return true; },
    fechar(t) { if (S.aberto) { S.aberto = false; S.fimEm = t; } },
    recomecar() { S.aberto = false; S.fimEm = -Infinity; },
  };
}

/* A FORMA DE CADA CARRO para saber onde o tiro pegou, no referencial do chassi (olham +X, y a partir do
   centro do chassi; js/caixas-carros.js): `L`, meio comprimento (a planta de js/veiculo-vida.js);
   `cintura`, a linha das janelas; a cabine vai de `cab[0]·L` a `cab[1]·L`; o motor, de `motor·L` para a
   frente, abaixo da cintura (ou do `capo`, se ele sobe mais). `janelas`: vidro fora da cabine, [x0, x1, y0, y1] em metros.
   O caminhão tem a cabine no meio, o motor na frente e a carroceria atrás. Os números dele são os do VIDRO DESENHADO
   (o material PaletteMaterial002 do truck-drifter, no referencial do chassi): para-brisa e laterais de x −0,02 a 1,09 e
   y 0,51 a 2,03, e duas janelas da carroceria em x −1,64 a −1,45. A forma antiga punha a cabine de 0,76 a 2,59 m e acima
   de 1 m, em cima do capô, onde não há desenho: 4 de 54 tiros no vidro contavam (test/confronto-jogo) */
export const FORMA = Object.freeze({
  buggy: Object.freeze({ L: 1.73, cintura: 0.12, cab: [-0.55, 0.42], motor: 0.45 }),
  esportivo: Object.freeze({ L: 1.82, cintura: 0.17, cab: [-0.55, 0.42], motor: 0.45 }),
  caminhao: Object.freeze({ L: 2.54, cintura: 0.5, capo: 0.7, cab: [-0.03, 0.445], motor: 0.445, janelas: Object.freeze([Object.freeze([-1.67, -1.42, 1.25, 1.78])]) }),
});
/* ONDE O TIRO PEGOU: (x, y, z) no referencial do chassi; `rodas`: [x, y, z, raio] de cada roda, no mesmo
   referencial; `F`: a FORMA do carro. Devolve 'pneu' (e `roda`), 'vidro', 'motor' ou 'lataria' */
export function zonaDoTiro(x, y, z, rodas, F, out = { zona: '', roda: -1 }) {
  out.roda = -1;
  for (let i = 0; i < rodas.length; i++) {
    const r = rodas[i];
    if (Math.hypot(x - r[0], y - r[1], z - r[2]) < r[3] + 0.06) { out.zona = 'pneu'; out.roda = i; return out; }
  }
  const u = x / F.L;
  out.zona = y > F.cintura && u > F.cab[0] && u < F.cab[1] ? 'vidro' : u > F.motor && y <= (F.capo || F.cintura) ? 'motor' : 'lataria';
  if (out.zona === 'lataria' && F.janelas) for (const j of F.janelas) if (x > j[0] && x < j[1] && y > j[2] && y < j[3]) out.zona = 'vidro';
  return out;
}
