//# allFunctionsCalledOnLoad
/* ================================================================
   BARRA DE VIDA DE CHEFE: uma só na tela, a do chefe acordado mais perto.

   Cada chefe escrevia nos mesmos dois elementos. O Visitante não tinha barra
   nenhuma, e com dois acordados o último a escrever ganhava. Quem quer barra se
   registra; aqui se escolhe uma, e só se escreve no DOM o que mudou.
   ================================================================ */
const ATE_M = 140, TROCA_M = 15;   // até onde ela aparece; vantagem de quem já está nela, para não piscar entre dois

export function criarBarraDeChefe({ ui, player }) {
  const chefes = [];
  let atual = null, cheio = -1;
  const longe = c => { const p = c.pos(); return Math.hypot(p.x - player.pos.x, p.y - player.pos.y, p.z - player.pos.z); };

  /* { id, nome, vida: () => n, max: () => n, pos: () => Vector3, ativo: () => bool } */
  function registrar(chefe) { chefes.push(chefe); return chefe; }

  function update() {
    let perto = null, menor = ATE_M;
    for (const c of chefes) {
      if (!c.ativo()) continue;
      const d = longe(c) - (c === atual ? TROCA_M : 0);
      if (d < menor) { menor = d; perto = c; }
    }
    if (perto !== atual) {
      atual = perto; cheio = -1;
      if (perto) ui.bossName.textContent = perto.nome;
      ui.bossWrap.style.opacity = perto ? '1' : '0';
    }
    if (!perto) return;
    const k = Math.round(Math.max(0, Math.min(1, perto.vida() / perto.max())) * 1000) / 10;
    if (k !== cheio) { cheio = k; ui.bossFill.style.width = k + '%'; }
  }
  return { registrar, update, get atual() { return atual && atual.id; }, get chefe() { return atual; } };
}
