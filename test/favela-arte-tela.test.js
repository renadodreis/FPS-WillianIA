/* ================================================================
   MORRO DO VAGALUME NA TELA: a janela aberta é um cômodo, e a noite é só tinta.

   A régua é o PIXEL do quadro desenhado pelo jogo, com o pós: o defeito era a
   janela de dia virar um retângulo branco (o cômodo iluminado como a rua, ou o
   céu passando pela janela do outro lado).

   Os vãos vêm da planta; o olho é o de quem passa: em pé na rua ou no beco, de 3
   a 20 m do vão, e lê o miolo dele e a parede em volta. De baixo o que se vê do cômodo é o
   forro, e era ele que estourava. De noite o morro acende só pelo número `uNoite`: nenhuma
   luz a mais na cena, nenhum programa a mais na placa.

   Estourado é o vão 45 níveis (de 255) acima da parede em volta: 70 de 258
   vistas na primeira versão, 4 de 240 hoje.

   Mutantes, com o número que este arquivo deu:
   1. cômodo iluminado como a rua (`if ( dentro )` desligado, js/pelefavela.js):
      10 de 240 vãos estourados;
   2. sem cortina, veneziana nem persiana (`vestida`, js/favelafachada.js): 11 de
      242, e em dois deles metade do vão é céu branco;
   3. `uNoite` parado em zero (js/faveladesenho.js): de noite 0,7 % da tela acende
      (37 % no lugar);
   4. uma PointLight que acende de noite: 11 luzes contra 10.
   5. sinal da distância trocado, como nasceu (`- vViewPosition.z`, js/pelefavela.js; no three o z dela já é
      positivo à frente): tinta, cômodo e lâmpada saem com 100 % da luz de perto (70 %, 35 % e 179 % no lugar);
   6. sem o teto da parede debaixo da lâmpada (`favLuz += rua`, idem): 3,02 de noite e 1,87 no fim da tarde (0,99 nas duas no lugar);
   7. halo apagando a 420 m e pela profundidade, como nasceu (`malhaDeHalos`, js/faveladesenho.js): com o enxame inteiro além dos 300 m, 0 de frente e 2 938 com a cabeça virada (a 200 m, 6 938); com a cabeça parada ou virada, 0 e 0 no lugar;
   8. o enxame posto na cena só na primeira noite, fora do aquecimento do menu (idem): 83 programas de noite contra 82 de dia;
   9. `mat.uniforms = u` arrancado (js/pelefavela.js): 4,9 milhões de pixels de textura sobem no primeiro quadro com o morro à vista (0,01 no lugar);
   10. o mural da caixa-d'água sem `luz` (js/favelaparede.js): de noite, a 143 m, 1,3 vez a luz do céu (3,0 no lugar); sem a auréola
      (js/favelalugares.js): o céu em volta dela com 0,9 da luz do resto do céu (1,9 no lugar);
   11. um bit trocado a cada mil bytes do atlas no worker (js/favelaoficina.js): 15 205 bytes diferentes (0 no lugar);
   12. a vitrine com a luz antiga (`x * mix( 1.5, 4.6, longe )`, js/pelefavela.js): 9,3 % da tela de quem passa no Salão da Ju
      à noite acima do limiar do bloom (2,3 no lugar); sem o `* 0.72` da janela, 9,0 %. Com as tintas e o desenho de antes a
      janela branca ao sol dava 0,99 %, o leão da mansão 0,78 % e o salão 14 % (0, 0,04 e 2,3 no lugar);
   13. o mutante 6 visto de frente para a capela: 31 % da tela às 0,72 e 43 % à noite (0,7 e 1,2 no lugar);
   14. o caco sem a matriz (`if ( caco ) m = ...`, idem): o desenho muda a cada 5 cm, como o da pedra grande (1,5 no lugar).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

const PORT = 29024;

async function medir() {
  const G = window.__game, MP = window.__MP, T = MP.THREE, R = MP.renderer, gl = R.getContext(), F = G.Structures.favela, D = F.desenho, cam = MP.camera, m = F.montada;
  delete MP.composer.render;                                         // o harness troca por no-op: aqui o que vale é o pixel
  /* A CONTA É EM PIXEL, ENTÃO A RESOLUÇÃO FICA NO TETO. A automática desce quando o quadro demora (máquina cheia, ou o morro
     montando no jogo): a 600 × 450 o mesmo morro dava 278 a 326 pixels brancos por milhão com os halos às 0,9, contra 96 a
     115 a 800 × 600, e o caso do headset reprovava conforme a carga. Desliga pelo controle do jogador, que volta ao teto */
  const autoRes = document.getElementById('setAutoRes'); autoRes.value = '0'; autoRes.onchange();
  for (const o of [MP.weaponRoot, G.FpBody.bodyRoot]) Object.defineProperty(o, 'visible', { get: () => false, set() {} });
  const malhas = D.malhas.filter(q => q.isMesh), rc = new T.Raycaster(); malhas.forEach(q => q.updateWorldMatrix(true, true));
  const bate = (o, d, ate) => { rc.set(o, d); rc.far = ate; const h = rc.intersectObjects(malhas, false)[0]; return h ? h.distance : Infinity; };
  const luzes = () => { let n = 0; MP.scene.traverseVisible(o => { if (o.isLight) n++; }); return n; };
  /* O AQUECIMENTO DO JOGO acaba antes de se medir. Ele começa no primeiro quadro do boot e anda entre um quadro e outro; esta função,
     que não solta a linha, o deixava parado no meio, e o anoitecer "compilava" dois programas (o enxame e o halo) que nenhum jogador
     vê compilar: quem está no menu já os tem prontos quando aperta JOGAR. */
  for (const t = performance.now(); (!G.prewarm.stats.runs || G.prewarm.stats.queued) && performance.now() - t < 60000;) await new Promise(ok => setTimeout(ok, 50));
  /* o quadro visto de `o` para `p` */
  const quadro = (o, p) => {
    G.state.cinematic = false; MP.player.pos.set(o.x, MP.groundAt(o.x, o.z, o.y), o.z); G.tick(0.016); G.state.cinematic = true;
    cam.position.copy(o); cam.lookAt(p); cam.updateMatrixWorld(true); G.tick(0.016); MP.composer.render();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return { w, h, b };
  };
  const hora = tod => { G.Env.tod = tod; G.Env.weather = 'limpo'; G.state.cinematic = false; for (let i = 0; i < 30; i++) G.tick(0.05); };
  const NORMAL = { L: [1, 0], O: [-1, 0], S: [0, 1], N: [0, -1] }, vaos = [];
  for (const c of m.casas) for (const [a, porta] of [...[c.porta, ...(c.portas || [])].map(q => [q, true]), ...c.janelas.map(q => [q, false])]) {
    if (!a) continue;
    if (!c.entravel) continue;
    const [nx, nz] = NORMAL[a.face], x = nx !== 0, plano = { L: c.x1, O: c.x0, S: c.z1, N: c.z0 }[a.face], u0 = x ? a.z0 : a.x0, u1 = x ? a.z1 : a.x1, u = (u0 + u1) / 2, y = (a.y0 + a.y1) / 2, n = new T.Vector3(nx, 0, nz), p = new T.Vector3(x ? plano : u, y, x ? u : plano), l = new T.Vector3(-nz, 0, nx);
    let vistas = 0;
    for (const d of [20, 14, 9, 6, 3.5]) for (const w of [0, 0.35, -0.35]) {
      const o = p.clone().addScaledVector(n, d).addScaledVector(l, d * w); o.y = MP.groundAt(o.x, o.z, y + 1) + 1.62; const v = p.clone().sub(o), L = v.length(); v.multiplyScalar(1 / L);
      if (vistas > 1 || y - o.y > 9 || y - o.y < -2 || bate(o, v, L) < L - 0.3 || [0.25, 0.5, 0.75].some(k => MP.heightAt(o.x + v.x * L * k, o.z + v.z * L * k) > o.y + v.y * L * k)) continue;
      vistas++; vaos.push({ c, a, porta, o, p, x, d, meia: (u1 - u0) / 2, alta: (a.y1 - a.y0) / 2 }); break;
    }
  }
  const ler = v => {
    const q = quadro(v.o, v.p), at = (du, dy) => { const w = v.p.clone(); if (v.x) w.z += du; else w.x += du; w.y += dy; w.project(cam); return [(w.x + 1) / 2 * q.w, (w.y + 1) / 2 * q.h]; };
    const caixa = k => { const A = at(-v.meia * k, -v.alta * k), B = at(v.meia * k, v.alta * k), C = at(-v.meia * k, v.alta * k), D = at(v.meia * k, -v.alta * k), X = [A, B, C, D].map(e => e[0]), Y = [A, B, C, D].map(e => e[1]); return [Math.max(0, Math.floor(Math.min(...X))), Math.min(q.w, Math.ceil(Math.max(...X))), Math.max(0, Math.floor(Math.min(...Y))), Math.min(q.h, Math.ceil(Math.max(...Y)))]; };
    const M = caixa(0.8), V = caixa(1.5), lum = (x, y) => { const i = (y * q.w + x) * 4; return q.b[i] * 0.2126 + q.b[i + 1] * 0.7152 + q.b[i + 2] * 0.0722; }, D = caixa(1.12);
    let n = 0, l = 0, claro = 0, m = 0, r = 0; for (let y = V[2]; y < V[3]; y++) for (let x = V[0]; x < V[1]; x++) { const k = lum(x, y); if (x >= M[0] && x < M[1] && y >= M[2] && y < M[3]) { n++; l += k; if (k > 190) claro++; } else if (x < D[0] || x >= D[1] || y < D[2] || y >= D[3]) { m++; r += k; } }
    return { quem: `${v.c.id} ${v.porta ? 'porta' : 'janela'} ${v.a.face} em ${[v.p.x, v.p.y - MP.heightAt.favela.y0, v.p.z].map(k => k.toFixed(1)).join(' ')} a ${v.d} m`, n, luz: Math.round(l / n), claro: +(claro / n).toFixed(3), parede: Math.round(r / m) };
  };
  /* da boca do morro, olhando para cima: o que chegar lá pela primeira vez põe na placa, o que o morro custa por quadro e o que acende */
  const y0 = MP.heightAt.favela.y0, olho = new T.Vector3(452, MP.heightAt(452, 22.5) + 1.65, 22.5), alto = new T.Vector3(490, y0 + 12, 22.5), grupo = D.malhas;
  hora(0.42); const chegada = primeiraVista(), dia = vaos.map(ler);
  const custo = () => { R.info.autoReset = false; R.info.reset(); MP.composer.render(); const r = { comandos: R.info.render.calls, tri: R.info.render.triangles }; R.info.autoReset = true; return r; };
  const sem = f => { const pai = grupo[0].parent; for (const q of grupo) pai.remove(q); const r = f(); pai.add(...grupo); return r; };
  const acesos = q => { let n = 0; for (let i = 0; i < q.b.length; i += 4) if (q.b[i] * 0.2126 + q.b[i + 1] * 0.7152 + q.b[i + 2] * 0.0722 > 70) n++; return n / (q.w * q.h); };
  /* a caixa-d'água do vagalume, de três pontos do asfalto: a cor dela, a do céu a 9 m dela e a do céu longe, em quadrados de 2 a 3 m */
  const { copa } = m.marcos.torre, centro = new T.Vector3((copa.x0 + copa.x1) / 2, (copa.y0 + copa.y1) / 2, (copa.z0 + copa.z1) / 2), marco = {};
  const daEstrada = () => [[440, 30], [470, -121], [455, 180]].map(([x, z]) => {
    const o = new T.Vector3(x, MP.heightAt(x, z) + 1.65, z), q = quadro(o, centro), d = o.distanceTo(centro), k = q.h / 2 * cam.projectionMatrix.elements[5] / d;
    const cor = (dx, dy, r) => { const c = [0, 0, 0]; let n = 0; for (let y = Math.floor(q.h / 2 + (dy - r) * k); y < q.h / 2 + (dy + r) * k; y++) for (let u = Math.floor(q.w / 2 + (dx - r) * k); u < q.w / 2 + (dx + r) * k; u++, n++) for (let j = 0; j < 3; j++) c[j] += q.b[(y * q.w + u) * 4 + j]; return c.map(v => Math.round(v / n)); };
    return { d: Math.round(d), tanque: cor(0, 0, 1.5), perto: [-9, 9].map(dx => cor(dx, 1, 1)), ceu: cor(0, 42, 2) };
  });
  const noite = {};
  for (const [nome, tod] of [['dia', 0.42], ['noite', 0.97], ['dia2', 0.42], ['noite2', 0.97]]) {
    hora(tod); const q = quadro(olho, alto), com = custo(), semMorro = sem(custo);
    noite[nome] = { luzes: luzes(), luzesSem: sem(luzes), programas: R.info.programs.length, comandos: com.comandos - semMorro.comandos, tri: com.tri - semMorro.tri, acesos: +acesos(q).toFixed(3), acesosSem: sem(() => +acesos(quadro(olho, alto)).toFixed(3)) }; marco[nome] = daEstrada();
  }
  return { tinta: await tinta(), dia, chegada, noite, marco, estouro: await estouro(), semPos: semPos(), cascatas: MP.csm ? MP.csm.lights.length : 1, longe: await distancia(), enxame: enxame() };

  /* quanto da tela passa do limiar do bloom, na luz linear da cena: é o que ganha halo e vira branco. Ao sol, a esquadria e o pedestal
     do leão; no fim da tarde e à noite, a capela e a vitrine do salão, de 2,4 m dela */
  async function estouro() {
    const L = 480, A = 270, alvo = new T.WebGLRenderTarget(L, A, { type: T.FloatType }), b = new Float32Array(L * A * 4), limiar = MP.composer.passes.find(p => p.threshold !== undefined).threshold;
    const passa = (o, p) => { quadro(o, p); R.setRenderTarget(alvo); R.clear(); R.render(MP.scene, cam); R.readRenderTargetPixels(alvo, 0, 0, L, A, b); R.setRenderTarget(null); let n = 0; for (let i = 0; i < b.length; i += 4) if (b[i] * 0.299 + b[i + 1] * 0.587 + b[i + 2] * 0.114 > limiar) n++; return +(100 * n / (L * A)).toFixed(2); };
    const em = (x, z, r) => new T.Vector3(x, y0 + r, z), { uvDaArte } = await import('/js/favelaatlas.js'), [u0, v0, u1, v1] = uvDaArte('vSALAO'), vitrine = new T.Box3(), n = new T.Vector3();
    for (const q of malhas) { const { uv, position, normal } = q.geometry.attributes; for (let i = 0; i < uv.count; i++) if (uv.getX(i) > u0 - 1e-4 && uv.getX(i) < u1 + 1e-4 && uv.getY(i) > v0 - 1e-4 && uv.getY(i) < v1 + 1e-4) { vitrine.expandByPoint(new T.Vector3().fromBufferAttribute(position, i)); n.fromBufferAttribute(normal, i); } }
    const c = vitrine.getCenter(new T.Vector3()), vistas = { esquadria: [em(503.4, 21.6, 19), em(504, 25.4, 20.4)], leao: [em(533.4, -4, 26.8), em(531.6, -1, 26)], capela: [em(486.2, 23.6, 12.1), em(494, 22.5, 13.2)], salao: [c.clone().addScaledVector(n.normalize(), 2.4), c] }, r = { limiar };
    for (const [tod, nomes] of [[0.42, ['esquadria', 'leao']], [0.72, ['capela', 'salao']], [0.9, ['capela', 'salao']]]) { hora(tod); for (const k of nomes) r[`${k} ${tod}`] = passa(...vistas[k]); }
    alvo.dispose(); return r;
  }

  /* o headset não tem pós: a cena vai direto ao quadro final. Quantos pixels do morro, a 200 m, só ficam brancos por causa dos halos */
  function semPos() {
    const o = new T.Vector3(270, MP.groundAt(270, 22, 999) + 1.62, 22), p = new T.Vector3(497, y0 + 14, 25), pts = D.malhas.find(q => q.name === 'favelaVagalumes'), pai = pts.parent, r = {};
    const brancos = () => {
      quadro(o, p); R.setRenderTarget(null); R.clear(); R.render(MP.scene, cam);
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); let n = 0;
      for (let i = 0; i < b.length; i += 4) if (b[i] > 244 && b[i + 1] > 244 && b[i + 2] > 200) n++; return 1e6 * n / (w * h);
    };
    for (const tod of [0.72, 0.9]) { hora(tod); const com = brancos(); pai.remove(pts); const sem = brancos(); pai.add(pts); r[tod] = { com: Math.round(com), sem: Math.round(sem), acesos: pts.visible }; }
    return r;
  }

  /* os bytes que o worker mandou contra os que esta página pinta */
  async function tinta() {
    const { pintaPeles } = await import('/js/favelapeles.js'), { pintaAtlas } = await import('/js/favelaatlas.js'), U = D.uniforms, tudo = g => { for (;;) { const q = g.next(); if (q.done) return q.value; } };
    const dif = (a, b) => { let n = a.length === b.length ? 0 : Infinity; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
    return { respostas: window.__oficina, peles: dif(U.uPeles.value.image.data, tudo(pintaPeles())), atlas: dif(U.uAtlas.value.image.data, tudo(pintaAtlas(1))) };
  }

  /* texturas (em milhões de pixels) e programas que sobem no primeiro quadro que mostra o morro */
  function primeiraVista() {
    const pai = grupo[0].parent, nomes = ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D']; for (const q of grupo) pai.remove(q); quadro(olho, alto); pai.add(...grupo);
    let px = 0; const antes = R.info.programs.length;
    for (const n of nomes) { const f = gl[n], k = n.endsWith('3D') ? 5 : 4; gl[n] = function (...a) { const im = a[a.length - 1]; px += im && im.width ? im.width * im.height : (a[k] || 0) * (a[k + 1] || 0) * (k === 5 ? a[7] || 0 : 1); return f.apply(this, a); }; }
    quadro(olho, alto); for (const n of nomes) delete gl[n];
    return { Mpx: +(px / 1e6).toFixed(3), programas: R.info.programs.length - antes };
  }

  /* as luzes do morro na vista de 300 m do celular e do headset, de frente e com a cabeça virada 40°: luz somada no quadro,
     com todas elas logo depois do fim da vista e com o morro no meio dela */
  function enxame() {
    const pts = D.malhas.find(q => q.name === 'favelaVagalumes'), pai = pts.parent, cena = new T.Scene(), lente = new T.PerspectiveCamera(75, 16 / 9, 0.08, 300), alvo = new T.WebGLRenderTarget(320, 180, { type: T.FloatType }), b = new Float32Array(320 * 180 * 4), { center: c, radius } = pts.geometry.boundingSphere;
    const soma = (d, graus) => {
      lente.position.set(c.x - d, c.y, c.z); lente.lookAt(c); lente.rotateY(graus * Math.PI / 180); lente.updateMatrixWorld(true); D.update(lente, 1, 0); cena.add(pts);
      R.setRenderTarget(alvo); R.setClearColor(0, 0); R.clear(); R.render(cena, lente); R.readRenderTargetPixels(alvo, 0, 0, 320, 180, b); R.setRenderTarget(null);
      let l = 0; for (let i = 0; i < b.length; i += 4) l += b[i] + b[i + 1] + b[i + 2]; return +l.toFixed(1);
    };
    const r = { raio: Math.round(radius), longe: [soma(302 + radius, 0), soma(302 + radius, 40)], perto: [soma(200, 0), soma(200, 40)] };
    pai.add(pts); return r;
  }

  /* a conta de distância do shader: um ladrilho de 2 x 2 m com o material do morro, sempre enchendo o quadro (a lente fecha
     conforme o olho se afasta, então a textura cai na mesma resolução), sem névoa e sem bloom, na luz linear da placa */
  async function distancia() {
    const { PELE, TRACO, LUZ_PASSO } = await import('/js/pelefavela.js'), U = D.uniforms, mat = malhas[0].material, cena = new T.Scene(), ar = new T.AmbientLight(0xffffff, 1.2), alvos = {}, lente = new T.PerspectiveCamera();
    cena.add(ar);                                                    // 1,2 é o que a lua e o céu da noite somam na parede de frente para eles; 2,4, o sol baixo
    const ladrilho = (tipo, cor, forca, bits, em, uv = [0, 0, 1, 1]) => {
      const g = new T.BufferGeometry(), f = (n, k, v) => g.setAttribute(n, new T.Float32BufferAttribute(v, k));
      f('position', 3, [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0].map((v, i) => v + em.getComponent(i % 3))); f('normal', 3, [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
      f('color', 4, Array(4).fill([...cor, 1]).flat()); f('aPele', 4, Array(4).fill([tipo, 60, forca, bits]).flat()); f('uv', 2, [uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]]); g.setIndex([0, 1, 2, 0, 2, 3]);
      const o = new T.Mesh(g, mat); o.frustumCulled = false; return o;
    };
    const brilho = (o, em, d, noite, N = 48) => {
      const alvo = alvos[N] = alvos[N] || new T.WebGLRenderTarget(N, N, { type: T.FloatType });
      lente.position.set(em.x, em.y, em.z + d); lente.lookAt(em); lente.fov = 2 * Math.atan(1 / d) * 180 / Math.PI; lente.near = d / 2; lente.far = d * 2; lente.updateProjectionMatrix(); lente.updateMatrixWorld(true);
      const antes = [U.uNoite.value, cena.fog], b = new Float32Array(N * N * 4); U.uNoite.value = noite; cena.add(o); R.setRenderTarget(alvo); R.clear(); R.render(cena, lente); R.readRenderTargetPixels(alvo, 0, 0, N, N, b); R.setRenderTarget(null); cena.remove(o); U.uNoite.value = antes[0];
      let l = 0, m = 0; for (let i = 0; i < b.length; i += 4) { const k = b[i] * 0.2126 + b[i + 1] * 0.7152 + b[i + 2] * 0.0722; l += k; m = Math.max(m, k); } return { l: l / (N * N), m, b };
    };
    /* o tamanho do desenho: a quantos centímetros um ponto da pele já não se parece com o vizinho (metade da variância) */
    const grao = bits => {
      const N = 400, { b } = brilho(ladrilho(PELE.PEDRA, [0.4, 0.4, 0.4], 0, bits, escuro), escuro, 6, 0, N), f = Float32Array.from({ length: N * N }, (_, i) => b[i * 4 + 1]), media = f.reduce((a, v) => a + v, 0) / f.length, varia = f.reduce((a, v) => a + (v - media) ** 2, 0) / f.length;
      for (let d = 1; d < N / 2; d++) { let s = 0, n = 0; for (let y = 0; y < N; y += 3) for (let x = 0; x + d < N; x++, n++) s += (f[y * N + x + d] - f[y * N + x]) ** 2; if (s / n > varia) return +(d * 200 / N).toFixed(1); }
      return Infinity;
    };
    // longe de toda lâmpada de rua; e, para a parede acesa, o ponto mais claro do mapa de luz
    const escuro = new T.Vector3(U.uLuzO.value.x - 60, y0 + 6, U.uLuzO.value.z - 60), { data, width } = U.uLuzes.value.image; let q = 0; for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > data[q] + data[q + 1] + data[q + 2]) q = i;
    const lampada = new T.Vector3(U.uLuzO.value.x + (q / 4 % width + 0.5) * LUZ_PASSO, U.uLuzO.value.y + data[q + 3] / 4 - 1, U.uLuzO.value.z + (Math.floor(q / 4 / width) + 0.5) * LUZ_PASSO - 0.55);
    const par = (o, em, a, b, n) => [brilho(o, em, a, n).l, brilho(o, em, b, n).l], tijolo = [0.78, 0.45, 0.34];
    const parede = ladrilho(PELE.PINTURA, [1, 1, 1], 0, 0, lampada), rua = [brilho(parede, lampada, 14, 1).m]; ar.intensity = 2.4; rua.push(brilho(parede, lampada, 14, 0.4).m); ar.intensity = 1.2;
    return {
      tinta: par(ladrilho(PELE.PINTURA, tijolo, 0, 0, escuro), escuro, 30, 140, 0), comodo: par(ladrilho(PELE.PINTURA, tijolo, 0, TRACO.DENTRO, escuro), escuro, 3, 18, 0),
      lampada: par(ladrilho(PELE.PINTURA, [1, 0.9, 0.7], 200, 0, escuro), escuro, 8, 72, 1), rua, pedra: grao(0), caco: grao(TRACO.GIRA),
    };
  }
}

describe('Morro do Vagalume na tela', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, r;
  before(async () => {
    h = await bootGame({ port: PORT, query: '?tier=alto', initScripts: ['window.__oficina = 0; window.Worker = class extends Worker { constructor(...a) { super(...a); this.addEventListener("message", () => { window.__oficina++; }); } };'] });
    r = await h.play(medir);
  });
  after(async () => { if (h) await h.close(); });

  it('a tinta do morro chega pronta de outro núcleo, igual à que a página pintaria', t => {
    t.diagnostic(JSON.stringify(r.tinta)); assert.deepEqual(r.tinta, { respostas: 1, peles: 0, atlas: 0 });
  });
  it('de dia, janela e porta abertas mostram cômodo, nunca um retângulo branco', t => {
    const l = [...r.dia].sort((a, b) => b.luz - b.parede - a.luz + a.parede), estoura = l.filter(q => q.luz > q.parede + 45), diz = q => `${q.quem}: ${q.luz} contra ${q.parede} da parede, ${(q.claro * 100).toFixed(0)}% claro`;
    t.diagnostic(`${l.length} vistas; ${estoura.length} com o vão estourado contra a parede; as piores: ${l.slice(0, 3).map(diz).join(' | ')}`);
    assert.ok(l.length > 150, `cenário: só ${l.length} vistas`);
    // sobra o cômodo de parede clara visto de perto, com o sol entrando
    assert.ok(estoura.length <= l.length * 0.03, `${estoura.length} de ${l.length} vãos estourados: ${estoura.slice(0, 6).map(diz).join(' | ')}`);
    assert.ok(l[0].luz - l[0].parede < 80, diz(l[0]));
  });
  /* ele fica a 445 m do nascimento e fora dos planos do menu: sem aquecer, tudo subia com o jogador já andando */
  it('a primeira vista do morro não manda textura nem programa para a placa', t => {
    t.diagnostic(JSON.stringify(r.chegada)); assert.ok(r.chegada.Mpx < 0.5, `${r.chegada.Mpx} milhões de pixels de textura`); assert.equal(r.chegada.programas, 0, 'programas');
  });
  it('de noite o morro acende sem luz nova e sem compilar nada', t => {
    const { dia, noite, dia2, noite2 } = r.noite;
    t.diagnostic(`dia ${JSON.stringify(dia)}; noite ${JSON.stringify(noite)}`);
    for (const [nome, q] of Object.entries(r.noite)) assert.equal(q.luzes, q.luzesSem, `${nome}: ${q.luzes} luzes com o morro, ${q.luzesSem} sem ele`);
    assert.equal(noite.luzes, dia.luzes); assert.deepEqual([noite.programas, dia2.programas, noite2.programas], [dia.programas, dia.programas, dia.programas], 'anoitecer compilou shader');
    assert.ok(noite.acesos > 0.25, `da boca do morro só ${(noite.acesos * 100).toFixed(1)}% da tela acende`); assert.ok(noite.acesosSem < 0.02, `cenário: ${(noite.acesosSem * 100).toFixed(1)}% da tela já era clara sem o morro`);
  });
  it('da estrada, o vagalume da caixa-d\'água se destaca do céu de dia e de noite', t => {
    const luz = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, { dia, noite } = r.marco;
    const deDia = dia.map(v => Math.min(...v.perto.map(c => Math.hypot(...c.map((k, i) => k - v.tanque[i]))))), aceso = noite.map(v => luz(v.tanque) / luz(v.ceu)), clarao = noite.map(v => Math.min(...v.perto.map(luz)) / luz(v.ceu)), diz = l => l.map((k, i) => `${k.toFixed(1)} a ${dia[i].d} m`).join(', ');
    t.diagnostic(`de dia, a cor difere da do céu em ${diz(deDia)}; de noite a luz dela é ${diz(aceso)} vezes a do céu, e a do céu em volta ${diz(clarao)}`);
    assert.ok(Math.min(...deDia) > 100, `de dia: ${diz(deDia)}`); assert.ok(Math.min(...aceso) > 2.5, `de noite: ${diz(aceso)}`); assert.ok(Math.min(...clarao) > 1.4, `o clarão em volta: ${diz(clarao)}`);
  });
  it('de longe o morro muda: a tinta escurece contra a névoa, o cômodo some no escuro e a lâmpada cresce', t => {
    const { tinta, comodo, lampada, rua } = r.longe, x = p => p[1] / p[0]; t.diagnostic(JSON.stringify(r.longe));
    assert.ok(Math.min(...tinta, ...comodo, ...lampada) > 0.005, `cenário: ladrilho apagado ${JSON.stringify(r.longe)}`);
    assert.ok(x(tinta) < 0.8, `a 140 m a tinta sai com ${(x(tinta) * 100).toFixed(0)}% da luz de 30 m: a névoa a deixa pálida`);
    assert.ok(x(comodo) < 0.6, `da rua, a 18 m, o cômodo sai com ${(x(comodo) * 100).toFixed(0)}% da luz de 3 m: vira retângulo claro`);
    assert.ok(x(lampada) > 1.6, `a 72 m a lâmpada sai com ${(x(lampada) * 100).toFixed(0)}% da luz de 8 m: some no morro`);
    assert.ok(Math.max(...rua) < 1, `parede branca debaixo da lâmpada chega a ${rua.map(v => v.toFixed(2)).join(' de noite e ')} no fim da tarde: passa do limiar do bloom (1) e vira clarão`);
  });
  it('o caco das lajes é pedaço de ladrilho, e não laje de 40 cm', t => {
    const { pedra, caco } = r.longe; t.diagnostic(`o desenho muda a cada ${pedra} cm na pedra e ${caco} cm no caco`);
    assert.ok(pedra > 4 && pedra < 40, `cenário: pedra de ${pedra} cm`); assert.ok(caco < pedra * 0.5, `caco de ${caco} cm contra pedra de ${pedra}`);
  });
  it('esquadria e leão ao sol, capela e vitrine à noite: nada vira branco', t => {
    t.diagnostic(JSON.stringify(r.estouro)); const { limiar, ...vistas } = r.estouro;
    // o que pode passar é a própria luz: a cruz, o letreiro e as lâmpadas
    const teto = { esquadria: 0.2, leao: 0.2, capela: 2, salao: 4 }; assert.equal(limiar, 1); assert.deepEqual(Object.entries(vistas).filter(([k, v]) => v > teto[k.split(' ')[0]]).map(([k, v]) => `${k}: ${v} % da tela acima do limiar do bloom`), []);
  });
  it('no headset, de longe e à noite, o morro é um enxame de luzes, e não um borrão branco', t => {
    for (const [tod, q] of Object.entries(r.semPos)) {
      t.diagnostic(`às ${tod}, a 200 m: ${q.com} pixels brancos por milhão com os halos, ${q.sem} sem eles`); assert.ok(q.acesos, 'cenário: halos apagados');
      assert.ok(q.com - q.sem < 200, `às ${tod} os halos deixam ${q.com - q.sem} pixels por milhão brancos`);
    }
  });
  it('no celular e no headset as luzes do morro não acendem quando se vira a cabeça', t => {
    const { longe, perto } = r.enxame; t.diagnostic(JSON.stringify(r.enxame));
    assert.ok(perto[0] > 50, `cenário: enxame apagado a 200 m ${JSON.stringify(r.enxame)}`); assert.ok(perto[1] > perto[0] * 0.5 && perto[1] < perto[0] * 2.5, `a 200 m: ${perto[0]} de frente, ${perto[1]} de lado`);
    assert.ok(Math.max(...longe) < perto[0] * 0.01, `além do fim da vista: ${longe[0]} de frente, ${longe[1]} com o morro a 40° (a 200 m, ${perto[0]})`);
  });
  it('da boca do morro, com tudo à vista, ele custa cinco comandos de dia e seis de noite, fora os da sombra', () => {
    const { dia, noite } = r.noite;
    assert.ok(dia.comandos <= 5 + 2 * r.cascatas, `${dia.comandos} comandos de dia, com ${r.cascatas} cascata(s) de sombra`); assert.ok(noite.comandos <= 6 + 2 * r.cascatas, `${noite.comandos} de noite`);
    assert.ok(dia.tri > 40000, `cenário: só ${dia.tri} triângulos à vista`);
  });
});
