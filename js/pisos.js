//# allFunctionsCalledOnLoad
/* ================================================================
   O PISO DEBAIXO DA RODA: `pisoEm(x, z)`.

   Quanto o pneu segura, quanto a roda pesa para rolar, o que ela levanta e que
   som faz. Quem anda (js/fisicacarro.js), quem ouve (js/somcarro.js) e quem
   desenha a poeira (js/rastrocarro.js) perguntam aqui.

   LIGAR UMA ESTRADA: `Pisos.ligar((x, z) => 'asfalto' | 'terra' | ... | null)`.
   A primeira consulta ligada que responder vence; `null` = não é comigo.

   `pico`/`desliza` são coeficientes de atrito (parado no limite / escorregando).
   [LASTRO] J. Y. Wong, Theory of Ground Vehicles, p. 26 (hpwizard.com/
   tire-friction-coefficient.html): asfalto seco 0,80–0,90 / 0,75, cascalho
   0,60 / 0,55, terra seca 0,68 / 0,65. Areia solta 0,3–0,4 de tração
   (engineeringtoolbox.com/tractive-effort-d_1783.html). Grama seca 0,35
   (Physics Fundamentals, eCampusOntario, apêndice A).
   `rola`: Bosch Automotive Handbook, p. 330 (mesma página): asfalto 0,013,
   cascalho 0,02, estrada de terra 0,05, campo 0,10–0,35.
   [INFERÊNCIA] a grama daqui é 0,45, entre a tabela e a terra: o mapa é quase
   todo grama em ladeira de até 20° e com 0,35 nenhum carro de tração em duas
   rodas sobe. `cede`: em piso solto o pneu atinge o pico com mais deslize, e
   por isso avisa antes de soltar. `aspero`: altura da ondulação miúda, em m.
   ================================================================ */
const ASFALTO = { nome: 'asfalto', pico: 0.85, desliza: 0.75, rola: 0.013, cede: 1.0, aspero: 0.0015, solto: 0, po: 0, cor: 0x8d8f94 };
/* `capa`: quanto o pavimento DESENHADO fica acima do chão em que o pneu pisa. A
   marca do pneu nasce por cima dele. Rua da cidade: `paveRect` (js/structures.js);
   estrada: `malhaDaPista` (js/estrada.js) */
export const PISOS = Object.freeze({
  asfalto:  Object.freeze({ ...ASFALTO, capa: 0.08 }),
  pista:    Object.freeze({ ...ASFALTO, capa: 0.055 }),
  pedra:    Object.freeze({ nome: 'pedra',    pico: 0.80, desliza: 0.70, rola: 0.015, cede: 1.0, aspero: 0.004,  solto: 0,    po: 0.1,  cor: 0x9a958c }),
  terra:    Object.freeze({ nome: 'terra',    pico: 0.68, desliza: 0.65, rola: 0.05,  cede: 1.6, aspero: 0.012,  solto: 0.7,  po: 0.8,  cor: 0xa98a5e }),
  cascalho: Object.freeze({ nome: 'cascalho', pico: 0.60, desliza: 0.55, rola: 0.03,  cede: 1.8, aspero: 0.010,  solto: 1,    po: 0.7,  cor: 0xa39a8a }),
  grama:    Object.freeze({ nome: 'grama',    pico: 0.45, desliza: 0.40, rola: 0.06,  cede: 1.5, aspero: 0.016,  solto: 0.35, po: 0.25, cor: 0x7d7a4a }),
  areia:    Object.freeze({ nome: 'areia',    pico: 0.40, desliza: 0.38, rola: 0.14,  cede: 2.2, aspero: 0.010,  solto: 0.6,  po: 1,    cor: 0xcdb27c }),
  rocha:    Object.freeze({ nome: 'rocha',    pico: 0.70, desliza: 0.62, rola: 0.03,  cede: 1.2, aspero: 0.018,  solto: 0.5,  po: 0.35, cor: 0x4a423d }),
  agua:     Object.freeze({ nome: 'agua',     pico: 0.35, desliza: 0.30, rola: 0.30,  cede: 1.6, aspero: 0.004,  solto: 0,    po: 0,    cor: 0xbfd8e6 }),
});

/* pneu em pista molhada: 0,50–0,70 contra 0,80–0,90 (Wong, idem) */
export const MOLHADO = 0.7;

export function criarPisos({ surfaceAt = null, cidade = null } = {}) {
  const ligadas = [];
  /* uma célula de 1 m por consulta: quatro rodas a 60 passos por segundo caem
     quase sempre na mesma, e classificar o bioma custa ruído e inclinação */
  let cache = new Map();

  function doMundo(x, z) {
    const naCidade = cidade && cidade(x, z);
    if (naCidade === 'road' || naCidade === 'sidewalk' || naCidade === 'plaza' || naCidade === 'footprint') return 'asfalto';
    const s = surfaceAt && surfaceAt(x, z);
    if (!s) return 'terra';
    if (s.surfaceType === 'asfalto') return 'pista';     // a estrada, e a ponte por cima do rio
    if (s.waterDepth > 0.15) return 'agua';
    if (s.surfaceType === 'street' || s.surfaceType === 'building') return 'asfalto';
    if (s.beiraK > 0.5) return 'terra';                  // onde o relevo é pintado de chão batido (js/biomes.js)
    const w = s.biomeWeights || {};
    if (s.surfaceType === 'rock' || w.volcanic > 0.5 || w.alpine > 0.5) return 'rocha';
    if (w.desert > 0.5 || w.shore > 0.5) return 'areia';
    if (s.slopeDegrees > 26 || w.urban > 0.5) return 'terra';
    return 'grama';
  }

  function pisoEm(x, z) {
    const k = Math.floor(x) * 65536 + Math.floor(z);
    let p = cache.get(k);
    if (p) return p;
    let nome = null;
    for (const f of ligadas) { nome = f(x, z); if (nome) break; }
    p = PISOS[nome] || PISOS[doMundo(x, z)];
    if (cache.size > 4096) cache.clear();
    cache.set(k, p);
    return p;
  }

  return { pisoEm, ligar(f) { ligadas.push(f); cache = new Map(); } };
}

/* a ondulação miúda do piso, em metros (−1..1 vezes `aspero`): sempre a mesma no
   mesmo lugar. O relevo é plano por triângulo de 5 m; sem isto a suspensão não
   tem o que fazer entre uma aresta e outra. */
export const ondulacao = (x, z) =>
  (Math.sin(x * 2.1 + z * 1.3) + Math.sin(z * 2.7 - x * 0.9) + 0.6 * Math.sin(x * 5.3 + z * 4.1)) / 2.6;
