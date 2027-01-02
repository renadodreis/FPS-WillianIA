//# allFunctionsCalledOnLoad
/* ================================================================
   O QUE CADA INIMIGO ENTREGA.

   "Morrem e não entregam nada, ou às vezes entregam" (o dono). Era sorteio sobre
   sorteio: 30 % no esqueleto, 40 % no zumbi, zero no fantasma, e o tipo do item
   não olhava para o que faltava. Agora TODO inimigo entrega UM item, do que ele
   carrega, escolhido pelo que mais falta ao jogador. O que é raro é a
   QUALIDADE, não a existência — como em Resident Evil 4, em que o item que cai
   segue o estoque do jogador (relato de jogadores, não documento da Capcom), e
   como a cor do item em Borderlands/Destiny, que diz o valor antes de pegar.

   | inimigo                    | carrega                                  |
   |----------------------------|------------------------------------------|
   | esqueleto                  | munição, kit, granada                    |
   | zumbi                      | kit, munição                             |
   | fantasma                   | kit, granada                             |
   | soldado / guarda da base   | munição, granada, kit, colete leve       |
   | Brutamontes                | munição, granada, colete tático          |
   | Executivo da Torre         | munição, kit, colete tático              |
   | chefes                     | os quatro (e o COLOSSO, o colete pesado) |
   | motorista armado           | munição, kit                             |

   qualidade: comum 72 %, boa 22 %, rara 6 % (chefe: nunca comum)
     munição  1,5 / 2,5 / 4 pentes da arma EM USO
     kit      1 kit / 1 kit + 30 de vida na hora / 2 kits + 50
     granada  1 / 2 / 3
     colete   o do inimigo; raro sobe um nível

   Só que a conta era feita morte a morte: os seis soldados de uma base deixavam
   cinco granadas para um jogador em que cabiam duas. Agora o que já está no chão
   perto também conta como estoque.

   E com a bolsa cheia o acaso escolhia entre três itens que ninguém podia pegar: em
   3 de 4 baús sobrava no chão um "GRANADAS CHEIAS 5/5". O que não cabe não cai; não
   cabendo nada do que o inimigo carrega, cai munição, que sempre serve.

   Puro: sem THREE e sem o Math.random semeado.
   ================================================================ */
export const COLETES = Object.freeze({
  colete1: { nivel: 1, max: 50, nome: 'COLETE LEVE', cor: 0x6f8f5a },
  colete2: { nivel: 2, max: 100, nome: 'COLETE TÁTICO', cor: 0x3d8eff },
  colete3: { nivel: 3, max: 150, nome: 'COLETE PESADO', cor: 0xffb02e },
});
/* o do COLOSSO tem modelo e nome próprios e vale o nível 3 */
export const coleteDe = tipo => (tipo === 'armor' ? COLETES.colete3 : COLETES[tipo] || null);

export const CARREGA = Object.freeze({
  esqueleto: ['ammo', 'med', 'nade'],
  zumbi: ['med', 'ammo'],
  fantasma: ['med', 'nade'],
  soldado: ['ammo', 'nade', 'med', 'colete1'],
  pesado: ['ammo', 'nade', 'colete2'],
  executivo: ['ammo', 'med', 'colete2'],
  chefe: ['ammo', 'med', 'nade', 'colete2'],
  motorista: ['ammo', 'med'],       // o que desce armado do carro (js/confronto.js): o revólver vira munição
});
export const PENTES = [1.5, 2.5, 4];

/* O BAÚ DA MANSÃO. Só abre para quem dominou o morro, e dava o mesmo que um baú de
   estrada: +100 de colete e +68 de munição a quem tinha derrubado 42. Agora enche a
   bolsa, abastece TODAS as armas e abre a BAZUCA; quem já a tem leva o dobro da
   munição. A SNIPER, a RAJADA e a FACA continuam de quem acha os segredos do mapa. */
export function saqueDaMansao({ arsenal, inventory }) {
  const bazuca = arsenal.findIndex(w => w.rocket), nova = arsenal[bazuca].locked, pentes = nova ? 4 : 8;
  const itens = [['colete3', 2], ['ammo', 2]];
  for (let n = Math.max(1, inventory.medkitsMax - inventory.medkits); n > 0; n -= 2) itens.push(['med', 2]);
  for (let n = Math.max(1, inventory.nadesMax - inventory.nades); n > 0; n -= 3) itens.push(['nade', 2]);
  return { titulo: 'TESOURO DO MORRO', cor: '#ffc93c', itens, pentes, arma: nova ? bazuca : null, pts: nova ? 1000 : 3000,
    sub: nova ? '' : `+${arsenal[bazuca].magSize * pentes} foguetes · munição em todas as armas` };
}

/* quanto FALTA de cada coisa: 0 = sobra, 1 = acabou */
export function falta(tipo, { player, inventory, gun }) {
  const colete = coleteDe(tipo);
  if (colete) {
    const tem = player.armor || 0;
    return tem >= colete.max ? 0 : 0.85 * (1 - tem / colete.max);
  }
  if (tipo === 'ammo') {
    if (!gun || gun.melee) return 0.3;
    return Math.max(0, 1 - ((gun.mag || 0) + (gun.reserve || 0)) / (gun.magSize * 5));
  }
  if (tipo === 'med') {
    const ferido = 1 - (player.health || 0) / (player.maxHealth || 100);
    return Math.max(ferido * 1.1 - 0.2 * inventory.medkits, 0.75 * (1 - inventory.medkits / inventory.medkitsMax));
  }
  if (tipo === 'nade') return 0.6 * (1 - inventory.nades / inventory.nadesMax);
  return 0;
}

/* a bolsa aceita mais um? `esperando`: quantos iguais a ele já estão no chão. Colete só serve um, o melhor */
export function cabe(tipo, { player, inventory, gun }, esperando = 0) {
  const colete = coleteDe(tipo), ferido = player.health < player.maxHealth;
  if (tipo === 'ammo') return !gun.melee;    // de faca na mão não há pente para encher
  if (tipo === 'med') return inventory.medkits + esperando < inventory.medkitsMax || ferido;
  if (tipo === 'meat') return inventory.meat + esperando < inventory.meatMax || ferido;
  if (colete) return !esperando && (player.armor || 0) < colete.max;
  return inventory.nades + esperando < inventory.nadesMax;
}
const esperando = (tipo, chao) => { const colete = coleteDe(tipo); return chao.filter(c => c === tipo || (colete && coleteDe(c) && coleteDe(c).nivel >= colete.nivel)).length; };
/* cada item igual à espera no chão corta a nota para menos da metade */
const faltaCom = (tipo, contexto, chao) => falta(tipo, contexto) * Math.pow(0.45, esperando(tipo, chao));

/* { tipo, q } — `sorte()` devolve 0..1. Um pouco de acaso desempata: com tudo
   sobrando o jogador não recebe sempre a mesma caixa. `chao`: os tipos que já
   esperam por perto (js/pickups.js). */
export function escolher(quem, contexto, sorte, farto = false, chao = []) {
  const lista = (CARREGA[quem] || CARREGA.soldado).filter(t => t === 'ammo' || cabe(t, contexto, esperando(t, chao)));
  let tipo = 'ammo', melhor = -1;
  for (const t of lista) {
    const nota = faltaCom(t, contexto, chao) + sorte() * 0.22;
    if (nota > melhor) { melhor = nota; tipo = t; }
  }
  const r = sorte();
  let q = r < 0.06 ? 2 : r < 0.28 ? 1 : 0;
  if (farto && !q) q = 1;
  if (q === 2 && COLETES[tipo] && tipo !== 'colete3') tipo = `colete${COLETES[tipo].nivel + 1}`;
  return { tipo, q };
}
