//# allFunctionsCalledOnLoad
/* ================================================================
   A OFICINA (worker): pinta as peles e o atlas do morro em outro núcleo,
   enquanto a página monta a malha. No telefone era 0,75 s de tela parada no
   carregamento. Quem pede, e o que faz sem ela, é js/faveladesenho.js.
   ================================================================ */
import { pintaPeles } from './favelapeles.js';
import { pintaAtlas } from './favelaatlas.js';

const tudo = g => { for (;;) { const q = g.next(); if (q.done) return q.value; } };
self.onmessage = ({ data: escala }) => { const t = [tudo(pintaPeles()), tudo(pintaAtlas(escala))]; self.postMessage(t, t.map(d => d.buffer)); };
