/* ================================================================
   `smoothstep( a, b, x )` COM a > b NÃO TEM VALOR NO GLSL. O resultado é o que o
   fabricante da placa quiser: aqui saía certo, e noutro aparelho a marca de pneu,
   a faixa tracejada e os olhos de gato da estrada podiam sumir. A forma com valor
   em toda placa é `1.0 - smoothstep( menor, maior, x )`.

   As bordas saem do texto do shader; o que é variável vale 1 (fwidth, raio e
   distância são positivos), e é assim que `0.5 * fs, -0.5 * fs` se acusa. A do
   JavaScript, `smoothstep(x, menor, maior)`, começa pela variável e fica de fora.
   ================================================================ */
'use strict';
const { it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const arquivos = d => fs.readdirSync(path.join(RAIZ, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? arquivos(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
/* os dois primeiros argumentos de cada chamada, com as variáveis valendo 1 */
function bordas(texto) {
  const l = [];
  for (const m of texto.matchAll(/smoothstep\(/g)) {
    const partes = ['']; let nivel = 0;
    for (let i = m.index + m[0].length; i < texto.length && nivel >= 0 && partes.length < 3; i++) {
      const c = texto[i]; if (c === '(' || c === '[') nivel++; else if (c === ')' || c === ']') nivel--;
      if (c === ',' && !nivel) partes.push(''); else partes[partes.length - 1] += c;
    }
    const [a, b] = partes.slice(0, 2).map(p => { const conta = p.replace(/[A-Za-z_][\w.]*(\[[^\]]*\])?/g, '1'); return /^[\d\s.+*/()-]+$/.test(conta) ? Number(new Function(`return (${conta});`)()) : NaN; });
    if (a > b && !/^\s*[A-Za-z_][\w.]*\s*$/.test(partes[0])) l.push(`linha ${texto.slice(0, m.index).split('\n').length}: smoothstep(${partes[0]},${partes[1]}`);
  }
  return l;
}

it('nenhum shader do jogo chama smoothstep com as bordas trocadas', () => {
  assert.equal(bordas('smoothstep( 0.5 * fs, -0.5 * fs, x ) + smoothstep( 0.0, raio, d ) + smoothstep( 9.0, 1.0, d ) + smoothstep(x, 0.1, 0.9)').length, 2, 'a régua não vê borda trocada');
  const lista = ['game.js', 'br-game.js', ...arquivos('js')], n = lista.reduce((s, f) => s + (fs.readFileSync(path.join(RAIZ, f), 'utf8').match(/smoothstep\(/g) || []).length, 0);
  assert.ok(n > 100, `cenário: só ${n} chamadas lidas`);
  assert.deepEqual(lista.flatMap(f => bordas(fs.readFileSync(path.join(RAIZ, f), 'utf8')).map(q => `${f} ${q}`)), []);
});
