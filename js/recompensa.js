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

   qualidade: comum 72 %, boa 22 %, rara 6 % (chefe: nunca comum)
     munição  1,5 / 2,5 / 4 pentes da arma EM USO
     kit      1 kit / 1 kit + 30 de vida na hora / 2 kits + 50
     granada  1 / 2 / 3
     colete   o do inimigo; raro sobe um nível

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
});
export const PENTES = [1.5, 2.5, 4];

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

/* { tipo, q } — `sorte()` devolve 0..1. Um pouco de acaso desempata: com tudo
   sobrando o jogador não recebe sempre a mesma caixa. */
export function escolher(quem, contexto, sorte, farto = false) {
  const lista = CARREGA[quem] || CARREGA.soldado;
  let tipo = lista[0], melhor = -1;
  for (const t of lista) {
    const nota = falta(t, contexto) + sorte() * 0.22;
    if (nota > melhor) { melhor = nota; tipo = t; }
  }
  const r = sorte();
  let q = r < 0.06 ? 2 : r < 0.28 ? 1 : 0;
  if (farto && !q) q = 1;
  if (q === 2 && COLETES[tipo] && tipo !== 'colete3') tipo = `colete${COLETES[tipo].nivel + 1}`;
  return { tipo, q };
}
