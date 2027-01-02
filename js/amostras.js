//# allFunctionsCalledOnLoad
/* Efeitos originais do Sound. Cada banco é um FLAC com 50 ms de guarda entre
   cortes. Início e duração em segundos no PCM, independentes do sampleRate do
   aparelho. Nos loops a emenda já tem crossfade no arquivo. */
export const CORTES = {
  areia0: ['exterior', 0.05, 0.382],
  areia1: ['exterior', 0.482, 0.478],
  areia2: ['exterior', 1.01, 0.433],
  areia3: ['exterior', 1.493, 0.42],
  areia4: ['exterior', 1.963, 0.485],
  areia5: ['exterior', 2.498, 0.39],
  cascalho0: ['exterior', 2.938, 0.472],
  cascalho1: ['exterior', 3.46, 0.515],
  cascalho2: ['exterior', 4.025, 0.53],
  cascalho3: ['exterior', 4.605, 0.505],
  cascalho4: ['exterior', 5.16, 0.586],
  agua: ['exterior', 5.796, 0.627625],
  quique: ['exterior', 6.473625, 0.440375],
  spray: ['exterior', 6.964, 3.29],
  fogueira: ['exterior', 10.304, 7.93],
  grilos: ['natureza', 0.05, 8.74],
  mata: ['natureza', 8.84, 7.65],
  margem: ['natureza', 16.54, 5.41],
  submerso: ['natureza', 22.0, 5.2],
  bandagem: ['corpo', 0.05, 1.082542],
  mordida: ['corpo', 1.182542, 0.9],
  colete: ['corpo', 2.132542, 0.715917],
  acerto: ['corpo', 2.898458, 0.161042],
  cabeca: ['corpo', 3.1095, 0.262],
  folego: ['corpo', 3.4215, 5.083],
  starter: ['arranque', 0.05, 0.7725],
  metal: ['impactos', 0.05, 0.616313],
  madeira: ['impactos', 0.716313, 0.461719],
  pedra: ['impactos', 1.228031, 0.786937],
  terra: ['impactos', 2.064969, 0.736],
  rasante: ['impactos', 2.850969, 0.308688],
  rifle0: ['combate', 0.05, 0.63],
  rifle1: ['combate', 0.73, 0.63],
  rifle2: ['combate', 1.41, 0.63],
  shotgun: ['combate', 2.09, 1.13],
  dmr: ['combate', 3.27, 1.07],
  sniper: ['combate', 4.39, 2.36],
  plasma: ['combate', 6.8, 1.212],
  reload: ['combate', 8.062, 1.175],
  rack: ['combate', 9.287, 0.31],
  click: ['combate', 9.647, 0.189],
  pin: ['combate', 9.886, 0.333],
  punch: ['combate', 10.269, 0.39],
  shell: ['combate', 10.709, 0.312],
  melee: ['combate', 11.071, 0.47],
  gear: ['combate', 11.591, 0.344],
  box: ['combate', 11.985, 0.9475],
  grass0: ['passos', 0.05, 0.315833],
  grass1: ['passos', 0.415833, 0.32],
  grass2: ['passos', 0.785833, 0.32],
  grass3: ['passos', 1.155833, 0.32],
  hard0: ['passos', 1.525833, 0.34],
  hard1: ['passos', 1.915833, 0.34],
  hard2: ['passos', 2.305833, 0.34],
  hard3: ['passos', 2.695833, 0.34],
  wet0: ['passos', 3.085833, 0.68],
  wet1: ['passos', 3.815833, 0.68],
  wet2: ['passos', 4.545833, 0.68],
  slide: ['passos', 5.275833, 0.5],
  grenade: ['mundo', 0.05, 1.97],
  thunder: ['mundo', 2.07, 3.73],
  rocket: ['mundo', 5.85, 2.27],
  stomp: ['mundo', 8.17, 1.33],
  roar: ['mundo', 9.55, 2.52],
  groan: ['mundo', 12.12, 0.88],
  chirp: ['mundo', 13.05, 1.29],
  door: ['mundo', 14.39, 0.9345],
  crash: ['mundo', 15.3745, 2.084],
  normal: ['veiculos', 0.05, 4.98],
  truck: ['veiculos', 5.08, 5.01],
  sport: ['veiculos', 10.14, 2.11],
  skid: ['veiculos', 12.3, 2.23],
  road: ['veiculos', 14.58, 2.9],
  heli: ['veiculos', 17.53, 5.56],
  plane: ['veiculos', 23.14, 0.63],
  convoy: ['veiculos', 23.82, 0.575],
  rain: ['clima', 0.05, 12.37],
  wind: ['clima', 12.47, 10.47],
};

/* A ORDEM DE BAIXAR. Os dez juntos dividiam a rede: no 4G o clima (1,7 MB) atrasava o tiro, e quem
   começava atirando ouvia o efeito de reserva. Primeiro o que a mão e o pé do jogador fazem; por último
   o fundo. Três por vez, para um pedido travado não segurar a fila. */
export const ORDEM = Object.freeze(['combate', 'passos', 'corpo', 'impactos', 'arranque', 'mundo', 'veiculos', 'exterior', 'natureza', 'clima']);
export const POR_VEZ = 3;

export function criarAmostras(ctx) {
  const bancos = new Map();
  // A partida não espera pela rede. Um banco ausente mantém apenas seus
  // próprios efeitos no caminho de reserva, sem atrasar os outros.
  const fila = [...ORDEM];
  const baixar = async nome => {
    try {
      const r = await fetch('/assets/audio/v1/' + nome + '.flac');
      if (!r.ok) return;
      const pcm = await ctx.decodeAudioData(await r.arrayBuffer());
      bancos.set(nome, pcm);
    } catch { /* offline ou formato indisponível */ }
  };
  const pronto = Promise.all(Array.from({ length: POR_VEZ }, async () => { while (fila.length) await baixar(fila.shift()); }));

  function disponivel(id) {
    const corte = CORTES[id];
    if (!corte) return false;
    const [nome, inicio, dur] = corte;
    const buffer = bancos.get(nome);
    return !!buffer && buffer.duration + 0.001 >= inicio + dur;
  }

  function fonte(id, saida, volume, taxa, repetir) {
    if (!disponivel(id)) return null;
    const [nome, inicio, dur] = CORTES[id];
    const buffer = bancos.get(nome);
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = taxa;
    g.gain.value = volume;
    src.connect(g);
    g.connect(saida);
    if (repetir) {
      src.loop = true;
      src.loopStart = inicio;
      src.loopEnd = inicio + dur;
      src.start(0, inicio);
    } else src.start(0, inicio, dur);
    return { src, g };
  }

  // Uma fonte por camada contínua, inclusive se o download terminar no
  // meio da partida. A física só atualiza parâmetros, nunca recria o grafo.
  function camada(id, saida) {
    let voz = null;
    return (volume, taxa = 1, tempo = 0.08) => {
      if (!voz && volume > 0) voz = fonte(id, saida, 0, taxa, true);
      if (!voz) return false;
      voz.g.gain.setTargetAtTime(volume, ctx.currentTime, tempo);
      voz.src.playbackRate.setTargetAtTime(taxa, ctx.currentTime, tempo);
      return true;
    };
  }

  return {
    pronto, camada,
    repetir: (id, saida) => fonte(id, saida, 0, 1, true),
    disponivel,
    duracao: id => CORTES[id][2],
    tocar: (id, saida, volume, taxa = 1) => fonte(id, saida, volume, taxa, false)?.src,
    carregados: () => [...bancos.keys()],
  };
}
