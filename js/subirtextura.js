//# allFunctionsCalledOnLoad
/* ================================================================
   TEXTURA GRANDE SOBE EM FAIXAS. O atlas do morro (2048 × 2048, 16 MB) subia para a placa numa chamada só, no
   aquecimento do menu: num processador 4 vezes mais lento, 77 a 113 ms de `texSubImage2D` num quadro. Aqui a
   memória é reservada de uma vez (todos os níveis, sem dado: `dataReady` falso) e o nível 0 sobe em faixas de
   `linhas`, uma por passo do gerador; os níveis de baixo saem da placa na última faixa, como saíam antes.

   Nada muda no que se vê: é a mesma textura, com os mesmos bytes e os mesmos filtros, e ela só vai para a
   cena depois da última faixa (quem chama espera o gerador acabar). No fim o `image.data` dela é o dado
   inteiro, como seria, e a versão não muda: o three não a manda de novo.
   ================================================================ */
import * as THREE from 'three';
import { noSeed } from './meshutils.js';

export function* subirEmFaixas(renderer, tex, dados, linhas = 256) {
  const { width: L, height: A } = tex.image, faixa = noSeed(() => new THREE.DataTexture(null, L, 0, tex.format, tex.type));
  tex.image = { data: null, width: L, height: A };
  tex.source.dataReady = false; tex.needsUpdate = true;
  renderer.initTexture(tex);                        // reserva os níveis; sem dado, não sobe nada
  const mipmaps = tex.generateMipmaps, onde = new THREE.Vector2(), passo = L * 4;
  for (let y = 0; y < A; y += linhas) {
    yield;
    const h = Math.min(linhas, A - y);
    faixa.image = { data: dados.subarray(y * passo, (y + h) * passo), width: L, height: h };
    tex.generateMipmaps = mipmaps && y + h >= A;    // os níveis de baixo, uma vez, com o nível 0 inteiro
    renderer.copyTextureToTexture(faixa, tex, null, onde.set(0, y));
  }
  tex.generateMipmaps = mipmaps;
  tex.image = { data: dados, width: L, height: A };
  tex.source.dataReady = true;
  faixa.dispose();
}
