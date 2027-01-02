//# allFunctionsCalledOnLoad
/* ================================================================
   AS PEÇAS DA OFICINA (só no solo): o carro parado na garagem, e a BUZINA compra.

   Ao volante o USAR é sair do carro, e a buzina já responde ao racha: é o mesmo
   gesto nos três aparelhos. Uma de cada vez, a mais barata que falta. A peça é do
   CARRO (`v.pecas`): some se ele for destruído, e no JOGAR DE NOVO.
   A velocidade máxima não muda nunca (é a que o mapa e o servidor conhecem).
   Quem lê: `pneu` em js/fisicacarro.js, `motor` em js/car.js, `blindagem` em js/veiculos.js.
   ================================================================ */
export const PECAS = Object.freeze([
  Object.freeze({ id: 'pneu', nome: 'pneu de terra', preco: 300, faz: 'agarra mais fora do asfalto', vale: 1.3 }),
  Object.freeze({ id: 'motor', nome: 'motor forte', preco: 500, faz: 'arranca e sobe melhor', vale: 1.25 }),
  Object.freeze({ id: 'blindagem', nome: 'blindagem', preco: 800, faz: 'leva 40% menos dano', vale: 0.6 }),
]);
const VALE = Object.fromEntries(PECAS.map(p => [p.id, p.vale]));
/* o que a peça `id` multiplica no carro `v`: 1 para quem não a tem */
export const pecaDe = (v, id) => (v && v.pecas && v.pecas[id] ? VALE[id] : 1);
export const proximaPeca = v => PECAS.find(p => !(v.pecas && v.pecas[p.id])) || null;

const grande = s => s[0].toUpperCase() + s.slice(1);
const ESPERA_S = 2.7, REPETE_S = 9;     // o aviso de antes (consertado, ou a peça comprada) sai da tela primeiro: não se compra sem ler. E a oferta volta a ser dita

/* deps: { pontos (), cobrar (pts), buzinando (), avisar (msg, ms, regra), som () } */
export function criarPecas({ pontos, cobrar, buzinando, avisar = () => {}, som = null }) {
  const com = new Set();
  let oferta = null, solta = false, t = 0, disse = -99;
  function calar() { oferta = null; solta = false; t = 0; disse = -99; }
  function tirar(v) { v.pecas = undefined; com.delete(v); }
  return {
    get oferta() { return oferta; },
    /* um quadro parado na garagem com `v`, depois do serviço */
    update(v, dt) {
      const p = proximaPeca(v);
      if (p !== oferta) { oferta = p; solta = false; t = 0; disse = -99; }
      if (!p || (t += dt) < ESPERA_S) return;
      const falta = p.preco - pontos(), vale = () => oferta === p;
      if (t - disse > REPETE_S) { disse = t; avisar(falta > 0 ? `${grande(p.nome)}: faltam ${falta} pts` : `Buzine: ${p.nome} · ${p.preco} pts`, 5000, { canal: 'peca', vale }); }
      /* o toque começa DEPOIS da oferta: quem já vinha buzinando não compra sem querer */
      if (!buzinando()) solta = true;
      else if (solta) {
        solta = false;
        if (falta > 0) { disse = -99; return; }
        cobrar(p.preco); v.pecas = { ...v.pecas, [p.id]: true }; com.add(v); if (som) som();
        calar(); avisar(`${grande(p.nome)}: ${p.faz}`, 2600, { canal: 'peca' });
      }
    },
    calar, tirar,
    recomecar() { com.forEach(tirar); calar(); },
    get instaladas() { return com.size; },
  };
}
