//# allFunctionsCalledOnLoad
/* TRABALHO QUE NÃO PRECISA SAIR NUM QUADRO: um gerador, tocado em tarefas de até `ms`, com `pausa` ms de folga entre
   uma e outra. Sem a folga, as tarefas vinham uma atrás da outra e enchiam o intervalo entre dois quadros: a conta
   saía do quadro em que o modelo chega e alongava os seguintes (num processador 4× mais lento, era ela a maior conta
   de 11 dos quadros de 100 a 150 ms de sete menus; com a folga, de 2). Com `setTimeout`, não com o quadro: no headset o `requestAnimationFrame` da janela para,
   e em segundo plano o trabalho anda devagar em vez de parar. Devolve uma promessa com o valor que o gerador devolve. */
export function aosPoucos(gen, ms = 4, pausa = 16) {
  return new Promise((ok, erro) => {
    const vez = () => {
      try {
        for (const t = performance.now(); ;) {
          const r = gen.next();
          if (r.done) { ok(r.value); return; }
          if (performance.now() - t >= ms) break;
        }
        setTimeout(vez, pausa);
      } catch (e) { erro(e); }
    };
    setTimeout(vez, 0);
  });
}
