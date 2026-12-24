/* QUANTOS sorteios do `Math.random` semeado cada função gasta no boot.

   O valor sorteado não serve de vigia: o laço das flores (game.js) sorteia de novo
   onde o relevo é íngreme, então QUALQUER mudança de relevo empurra tudo o que vem
   depois. O que uma fusão não pode mudar é a CONTA de quem cria: um objeto do three
   a mais fora do `noSeed` são 4 sorteios a mais (o UUID). A chave é
   `arquivo.js:função` do primeiro quadro da pilha que não é do three nem o `rand`.
   Passe em `initScripts` e leia `window.__sorteio` depois do boot. */
function contarSorteio() {
  const nativo = Math.random, conta = window.__sorteio = {};
  let atual = nativo, vigia = null, acabou = false, jogo;
  const quem = () => {
    for (const l of new Error().stack.split('\n').slice(3)) {
      if (/\/vendor\/|\/utils\.js/.test(l)) continue;
      const m = l.match(/at (?:new )?(?:([\w$.]+) )?.*?([\w-]+\.js)/);
      return m ? `${m[2]}:${m[1] || '(raiz)'}` : l.trim();
    }
    return '?';
  };
  Object.defineProperty(Math, 'random', { configurable: true, get: () => atual, set(f) {
    if (f !== nativo && !vigia) {
      Error.stackTraceLimit = 20;
      vigia = () => { if (!acabou) { const k = quem(); conta[k] = (conta[k] || 0) + 1; } return f(); };
      atual = vigia;
    } else atual = f;      // o `noSeed` tira e devolve o mesmo
  } });
  // o boot termina quando o game.js publica o gancho dele
  Object.defineProperty(window, '__game', { configurable: true, get: () => jogo, set(v) { jogo = v; acabou = true; } });
}
module.exports = { contarSorteio };
