/* TRABALHO QUE NÃO PRECISA SAIR NUM QUADRO: um gerador, tocado em tarefas de até `ms` entre um quadro e outro.
   Com `setTimeout`, não com o quadro: no headset o `requestAnimationFrame` da janela para, e em segundo plano
   o trabalho anda devagar em vez de parar. Devolve uma promessa com o valor que o gerador devolve. */
export function aosPoucos(gen, ms = 4) {
  return new Promise((ok, erro) => {
    const vez = () => {
      try {
        for (const t = performance.now(); ;) {
          const r = gen.next();
          if (r.done) { ok(r.value); return; }
          if (performance.now() - t >= ms) break;
        }
        setTimeout(vez, 0);
      } catch (e) { erro(e); }
    };
    setTimeout(vez, 0);
  });
}
