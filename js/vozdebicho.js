//# allFunctionsCalledOnLoad
/* ================================================================
   Voz dos bichos — NÚCLEO PURO (sem WebAudio, sem THREE, sem DOM).
   Cada som é uma RECEITA: partes com onda, curva de frequência, envelope,
   filtro, trêmulo (am) e vibrato. js/sfx.js só traduz isto em nós do
   WebAudio; aqui mora o que dá para medir sem placa de som.

   Referência de timbre (bioacústica, ordens de grandeza):
   - latido de cão: 0,1–0,2 s, fundamental 300–900 Hz, rico em harmônico,
     ataque quase instantâneo, muitas vezes em par ("au-au").
   - cacarejo: pulsos curtos de ~50 ms em série e um "có" longo no fim.
   - rosnado: fundamental grave (80–150 Hz) com rugosidade de 20–35 Hz
     (pulsos glotais), o que faz o som "arranhar".
   - uivo de lobo: tom quase puro de 300–1000 Hz, sobe, segura com
     vibrato lento e cai, 1–7 s; é feito para chegar LONGE.
   - ganido: agudo (> 800 Hz), curto, com o pico no meio.
   A variação vem de um LCG próprio: nada aqui toca o Math.random semeado.
   ================================================================ */

/* Teto de vozes de bicho ao mesmo tempo. O pool espacial tem 24 vozes
   para TUDO (tiro, motor, passo); sem teto, seis vira-latas latindo para
   quem passa ocupavam um quarto dele e viravam lama. */
export const TETO_BICHO = 3;

/* Intervalo mínimo entre dois sons do MESMO tipo (s): dois cães podem latir
   juntos, mas o mesmo latido não empilha no mesmo quadro. */
export const INTERVALO = { latido: 0.12, cacarejo: 0.5, rosnado: 0.6, bote: 0.25, uivo: 3.5, ganido: 0.3 };

/* alcance: categoria do js/sfx3d.js. O uivo usa a de motor (some aos 170 m):
   na de criatura ele morria aos 110 m, perto demais para um chamado de matilha. */
export const ALCANCE = { latido: 'creature', cacarejo: 'small', rosnado: 'creature', bote: 'creature', uivo: 'vehicle', ganido: 'creature' };

export function criarPortaria(teto = TETO_BICHO) {
  return { fim: new Float64Array(teto).fill(-1), ultimo: Object.create(null) };
}

/* Admite (true) ou descarta (false) um som de bicho que duraria `dur` s. */
export function admitir(port, agora, tipo, dur) {
  if (agora - (port.ultimo[tipo] ?? -1e9) < (INTERVALO[tipo] || 0)) return false;
  const f = port.fim;
  let livre = -1;
  for (let i = 0; i < f.length; i++) if (f[i] <= agora) { livre = i; break; }
  if (livre < 0) return false;
  f[livre] = agora + dur;
  port.ultimo[tipo] = agora;
  return true;
}

export function ativos(port, agora) {
  let n = 0;
  for (let i = 0; i < port.fim.length; i++) if (port.fim[i] > agora) n++;
  return n;
}

/* Gerador de variação (0..1), LCG de Park–Miller com semente própria. */
export function variador(semente = 0x5EB1C0) {
  let s = semente % 2147483647 || 1;
  return () => (s = s * 16807 % 2147483647) / 2147483647;
}

/* parte: { at, dur, onda ('sawtooth'|'square'|'triangle'|'sine'|'ruido'),
            f: [[t, Hz], ...]  (ruído ignora), env: [[t, 0..1], ...],
            vol, filtro?: { tipo, f, q }, am?: { hz, prof }, vib?: { hz, hz0 } }
   Todo t é relativo a `at`; vib.hz0 é a profundidade do vibrato em Hz. */
const latidoUm = (at, base, k, vol) => [
  { at, dur: 0.15, onda: 'sawtooth', vol,
    f: [[0, base * 1.1], [0.03, base * 1.2], [0.15, base * 0.8]],
    env: [[0, 0], [0.006, 1], [0.05, 0.7], [0.15, 0]],
    filtro: { tipo: 'bandpass', f: 1250 * k, q: 1.1 } },
  { at, dur: 0.15, onda: 'triangle', vol: vol * 0.5,
    f: [[0, base * 0.6], [0.03, base * 0.68], [0.15, base * 0.4]],
    env: [[0, 0], [0.006, 1], [0.06, 0.6], [0.15, 0]] },
  { at, dur: 0.05, onda: 'ruido', vol: vol * 0.55,
    env: [[0, 0], [0.004, 1], [0.05, 0]],
    filtro: { tipo: 'bandpass', f: 2100 * k, q: 0.9 } },
];

/* s: o `size` do bicho em js/animals.js (vira-lata 0,72–0,88, lobo 0,85);
   bicho maior, voz mais grave. MEDIO é o vira-lata do meio. */
export const MEDIO = 0.8;
export function latido(v, s = MEDIO) {
  const k = MEDIO / s, base = (420 + 180 * v) * k;
  const partes = latidoUm(0, base, k, 0.17);
  if (v > 0.4) partes.push(...latidoUm(0.2 + 0.06 * v, base * 0.93, k, 0.15));   // "au-au"
  return partes;
}

export function cacarejo(v) {
  const n = 3 + (v * 3 | 0), partes = [];
  for (let i = 0; i < n; i++) {
    const at = i * (0.1 + 0.03 * v), f0 = 740 + 120 * v - 25 * i;
    partes.push({ at, dur: 0.06, onda: 'square', vol: 0.07,
      f: [[0, f0], [0.06, f0 * 0.8]], env: [[0, 0], [0.005, 1], [0.06, 0]],
      filtro: { tipo: 'bandpass', f: 1500, q: 2.2 } });
  }
  const at = n * (0.1 + 0.03 * v) + 0.05;
  partes.push({ at, dur: 0.34, onda: 'sawtooth', vol: 0.06,
    f: [[0, 620], [0.1, 960 + 80 * v], [0.34, 700]], env: [[0, 0], [0.02, 1], [0.26, 0.6], [0.34, 0]],
    filtro: { tipo: 'bandpass', f: 1700, q: 1.8 }, am: { hz: 31, prof: 0.45 } });
  return partes;
}

export function rosnado(v, s = MEDIO) {
  const d = 0.85 + 0.5 * v, f = 105 * MEDIO / s;
  const am = { hz: 23 + 9 * v, prof: 0.75 };
  return [
    { at: 0, dur: d, onda: 'sawtooth', vol: 0.21, am,
      f: [[0, f * 0.9], [d * 0.45, f * 1.08], [d, f * 0.84]], env: [[0, 0], [0.12, 1], [d - 0.15, 0.85], [d, 0]],
      filtro: { tipo: 'lowpass', f: 680, q: 0.9 } },
    { at: 0, dur: d, onda: 'ruido', vol: 0.07, am,
      env: [[0, 0], [0.12, 1], [d - 0.15, 0.8], [d, 0]], filtro: { tipo: 'lowpass', f: 420, q: 0.7 } },
  ];
}

/* o bote: rosnado curto e mais aberto, com estalo de dentes */
export function bote(v, s = MEDIO) {
  const f = 150 * MEDIO / s;
  return [
    { at: 0, dur: 0.34, onda: 'sawtooth', vol: 0.24, am: { hz: 32, prof: 0.8 },
      f: [[0, f * 1.15], [0.1, f * 1.25], [0.34, f * 0.8]], env: [[0, 0], [0.01, 1], [0.22, 0.7], [0.34, 0]],
      filtro: { tipo: 'lowpass', f: 1300 + 300 * v, q: 1 } },
    { at: 0.05, dur: 0.04, onda: 'ruido', vol: 0.12, env: [[0, 0], [0.002, 1], [0.04, 0]],
      filtro: { tipo: 'bandpass', f: 2600, q: 1.2 } },
  ];
}

export function uivo(v, s = MEDIO) {
  const d = 2.6 + 0.9 * v, k = Math.sqrt(MEDIO / s), pico = (640 + 80 * v) * k;
  const f = [[0, 380 * k], [0.55, pico], [d * 0.7, pico * 0.95], [d, 440 * k]];
  const env = [[0, 0], [0.35, 1], [d * 0.75, 0.8], [d, 0]];
  return [
    { at: 0, dur: d, onda: 'triangle', vol: 0.15, f, env, vib: { hz: 5.2, hz0: 9 }, filtro: { tipo: 'lowpass', f: 2400, q: 0.7 } },
    { at: 0, dur: d, onda: 'sawtooth', vol: 0.025, f, env, vib: { hz: 5.2, hz0: 9 }, filtro: { tipo: 'bandpass', f: 1300, q: 1 } },
    { at: 0, dur: d, onda: 'ruido', vol: 0.012, env, filtro: { tipo: 'bandpass', f: 900, q: 0.7 } },
  ];
}

export function ganido(v, s = MEDIO) {
  const n = 2 + (v > 0.6 ? 1 : 0), partes = [];
  for (let i = 0; i < n; i++) {
    const at = i * 0.21, k = (1 - 0.07 * i) * MEDIO / s, f = [[0, 900 * k], [0.045, 1450 * k], [0.17, 780 * k]];
    const env = [[0, 0], [0.01, 1], [0.17, 0]];
    partes.push({ at, dur: 0.17, onda: 'sawtooth', vol: 0.13, f, env, filtro: { tipo: 'bandpass', f: 1600 * MEDIO / s, q: 1.2 } });
    partes.push({ at, dur: 0.17, onda: 'sine', vol: 0.08, f, env });
  }
  return partes;
}

export const RECEITAS = { latido, cacarejo, rosnado, bote, uivo, ganido };

export function duracao(partes) {
  let d = 0;
  for (const p of partes) d = Math.max(d, p.at + p.dur);
  return d;
}
