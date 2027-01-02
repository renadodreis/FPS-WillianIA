//# allFunctionsCalledOnLoad
/* ================================================================
   O ATLAS DA FAVELA: tudo o que tem letra ou desenho próprio, numa folha só.

   Janela, porta, letreiro, mural, pichação, cartaz e a frente dos móveis. Cada
   peça se pinta duas vezes ao mesmo tempo: a cor (RGB) e o ALFA, que na janela
   e no letreiro é o que acende à noite, na porta é o que a tinta não colore, e
   na pichação e no mural é o que a tinta cobre da parede.

   Nenhuma marca real. Nada que pareça gente: num jogo de tiro, rosto e corpo
   pintados na parede viram alvo falso.

   O arranjo na folha é puro (`arranjo()`), para o teste conferir em Node que
   nenhuma peça invade a outra; só `pintaAtlas` precisa de canvas. Este arquivo
   NÃO importa nada: roda também no worker de js/favelaoficina.js.
   ================================================================ */

/* pincel de uma peça: coordenadas dela, em pixels, y para baixo */
const pincel = (cor, luz) => {
  const nos = [[cor, 0], [luz, 1]];
  const tom = (k, c, l) => k ? `rgb(${l * 255 | 0},${l * 255 | 0},${l * 255 | 0})` : c;
  const p = {
    ret(c, x, y, w, h, l = 0) { for (const [g, k] of nos) { g.fillStyle = tom(k, c, l); g.fillRect(x, y, w, h); } },
    poli(c, pts, l = 0) { for (const [g, k] of nos) { g.fillStyle = tom(k, c, l); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); } },
    circ(c, x, y, r, l = 0, ry = r, a = 0) { for (const [g, k] of nos) { g.fillStyle = tom(k, c, l); g.beginPath(); g.ellipse(x, y, r, ry, a, 0, 7); g.fill(); } },
    risco(c, pts, larg, l = 0) { for (const [g, k] of nos) { g.strokeStyle = tom(k, c, l); g.lineWidth = larg; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } },
    arco(c, x, y, r, a0, a1, larg, l = 0) { for (const [g, k] of nos) { g.strokeStyle = tom(k, c, l); g.lineWidth = larg; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); } },
    letra(t, x, y, h, c, { l = 0, borda = null, bl = l, larg = h * 0.14, max, gira = 0, fonte = '"Arial Narrow", Arial, sans-serif', peso = 'bold', alinha = 'center' } = {}) {
      for (const [g, k] of nos) {
        g.save(); g.translate(x, y); g.rotate(gira); g.font = `${peso} ${h}px ${fonte}`; g.textAlign = alinha; g.textBaseline = 'middle'; g.lineJoin = 'round';
        if (borda) { g.strokeStyle = tom(k, borda, bl); g.lineWidth = larg; g.strokeText(t, 0, h * 0.04, max); }
        g.fillStyle = tom(k, c, l); g.fillText(t, 0, h * 0.04, max); g.restore();
      }
    },
  };
  return p;
};

/* ---------------- janelas (128 × 112: 1,2 × 1,05 m) ---------------- */
const vidro = (p, x, y, w, h, c = '#1b252d') => { p.ret(c, x, y, w, h, 1); p.poli('#31414d', [[x + w * 0.12, y + h], [x + w * 0.52, y], [x + w * 0.80, y], [x + w * 0.40, y + h]], 1); p.ret('#141c22', x, y, w, 3, 0.8); };
const cortina = (p, c, d, x, y, w, h) => { p.ret(c, x, y, w, h, 0.9); for (let i = 3; i < w - 1; i += 7) p.ret(d, x + i, y, 2, h, 0.75); };
const quadro = (p, c, d, w = 128, h = 112) => { p.ret(d, 0, 0, w, h); p.ret(c, 2, 2, w - 4, h - 4); };
const ripas = (p, c, d, x, y, w, h, passo = 6, l = 0) => { p.ret(c, x, y, w, h); for (let k = passo; k < h - 1; k += passo) p.ret(d, x + 3, y + k, w - 6, 2, l); };

const JANELAS = {
  jAluminio(p) { quadro(p, '#c3c9cc', '#6b7276'); vidro(p, 8, 8, 53, 96); vidro(p, 66, 8, 54, 96); cortina(p, '#cfc2a4', '#a4977a', 8, 8, 24, 96); p.ret('#8b9297', 60, 6, 6, 100); p.ret('#e4e8ea', 60, 6, 2, 100); },
  jAberta(p) { quadro(p, '#c3c9cc', '#6b7276'); p.ret('#10161b', 8, 8, 112, 96, 1); vidro(p, 62, 8, 58, 96); cortina(p, '#b9533f', '#8b392b', 8, 8, 14, 96); p.ret('#8b9297', 60, 6, 5, 100); p.ret('#3a2a20', 24, 70, 30, 34, 0.35); },
  jVenezianaAzul(p) { p.ret('#2d4f66', 0, 0, 128, 112); ripas(p, '#4f86a8', '#2b5470', 3, 4, 34, 104); ripas(p, '#4f86a8', '#2b5470', 91, 4, 34, 104); p.ret('#e9e4d6', 38, 0, 52, 112); vidro(p, 43, 6, 20, 99); vidro(p, 66, 6, 20, 99); p.ret('#e9e4d6', 43, 52, 43, 4); },
  jVenezianaVerde(p) { p.ret('#2c4a34', 0, 0, 128, 112); ripas(p, '#5c8a5e', '#35593a', 4, 4, 58, 104, 6, 0.55); ripas(p, '#5c8a5e', '#35593a', 66, 4, 58, 104, 6, 0.55); p.ret('#223a28', 62, 2, 4, 108); },
  jBasculante(p) { quadro(p, '#5d4a3c', '#2f2620'); for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { const c = ['#8fa3a4', '#1b252d', '#7c9092', '#a9b8b4'][(i * 5 + j * 3) % 4]; p.ret(c, 7 + i * 39, 7 + j * 25, 35, 21, 1); p.ret('#c5d0cc', 7 + i * 39, 7 + j * 25, 35, 3, 1); } },
  jGrade(p) { quadro(p, '#d8d2c4', '#8a8374'); vidro(p, 9, 9, 110, 94); cortina(p, '#d9cfb4', '#b3a88a', 82, 9, 37, 94); for (let i = 0; i < 9; i++) p.ret('#e6e2d8', 11 + i * 13, 4, 3, 104); for (const y of [20, 55, 90]) p.ret('#cfcabd', 5, y, 118, 3); for (let i = 0; i < 4; i++) p.arco('#e6e2d8', 24 + i * 27, 38, 8, 0, 7, 2.5); },
  jVitro(p) { quadro(p, '#efeadd', '#9a927f'); for (let i = 0; i < 4; i++) vidro(p, 7 + i * 29, 32, 26, 73); for (let i = 0; i < 2; i++) vidro(p, 7 + i * 58, 7, 55, 20); cortina(p, '#c98a3a', '#9d6722', 7, 32, 26, 73); cortina(p, '#c98a3a', '#9d6722', 94, 32, 26, 73); },
  jTapume(p) { quadro(p, '#7a7168', '#3b3631'); vidro(p, 8, 8, 52, 96); p.risco('#93a3ad', [[14, 30], [32, 52], [22, 84]], 1.5, 0.7); p.risco('#93a3ad', [[32, 52], [56, 40]], 1.5, 0.7); p.ret('#a07a4a', 62, 6, 60, 100); p.ret('#7d5c34', 62, 54, 60, 3); for (const [x, y] of [[67, 12], [115, 12], [67, 98], [115, 98]]) p.circ('#3b3631', x, y, 2.4); p.letra('OBRA', 92, 32, 20, '#4a3520'); },
  jCobogo(p) { p.ret('#b7a894', 0, 0, 128, 112); for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { const x = 3 + i * 21, y = 3 + j * 22; p.ret('#8d7f6c', x, y, 18, 19); p.ret('#17130f', x + 3, y + 3, 14, 15, 1); p.risco('#a99a85', [[x + 3, y + 3], [x + 17, y + 18]], 3); p.risco('#a99a85', [[x + 17, y + 3], [x + 3, y + 18]], 3); } },
  jMadeira(p) { p.ret('#d9cdb6', 0, 0, 128, 112); for (const x of [2, 96]) { p.ret('#7b3f2a', x, 3, 30, 106); p.ret('#5a2b1b', x + 4, 9, 22, 40); p.ret('#5a2b1b', x + 4, 60, 22, 42); p.ret('#8f4d35', x + 7, 12, 16, 34); p.ret('#8f4d35', x + 7, 63, 16, 36); } vidro(p, 37, 8, 25, 96); vidro(p, 66, 8, 25, 96); cortina(p, '#e6ded0', '#c4b9a4', 37, 8, 25, 44); cortina(p, '#e6ded0', '#c4b9a4', 66, 8, 25, 44); p.ret('#eee6d6', 37, 53, 54, 4); },
  jAr(p) { quadro(p, '#c9cdd0', '#72797e'); vidro(p, 8, 8, 112, 58); p.ret('#8b9297', 62, 8, 4, 58); p.ret('#8a6238', 8, 66, 112, 46); for (const y of [81, 96]) p.ret('#6b4a28', 8, y, 112, 2); p.ret('#dcdad0', 32, 68, 66, 42); p.ret('#98968c', 32, 105, 66, 5); for (let k = 0; k < 6; k++) p.ret('#a9a79d', 36, 73 + k * 5, 40, 2.5); p.ret('#b7b5ab', 80, 73, 14, 29); p.circ('#4c4a45', 87, 80, 3.5); p.circ('#4c4a45', 87, 93, 3.5); },
};

/* ---------------- letreiro ---------------- */
const neon = (t, w, h, fundo, cor, miolo, extra) => [w, h, p => {
  p.ret(fundo, 0, 0, w, h, 0); p.risco(cor, [[7, 7], [w - 7, 7], [w - 7, h - 7], [7, h - 7], [7, 7]], 4, 0.9);
  if (extra) extra(p);
  const m = extra ? w * 0.74 : w * 0.88, cx = extra ? w * 0.58 : w / 2;
  p.letra(t, cx, h / 2, h * 0.58, miolo, { l: 1, borda: cor, larg: h * 0.13, max: m });
}];
const pintado = (linhas, w, h, fundo, cor, borda = null) => [w, h, p => {
  p.ret(fundo, 0, 0, w, h, 0.12); if (borda) p.risco(borda, [[5, 5], [w - 5, 5], [w - 5, h - 5], [5, h - 5], [5, 5]], 4, 0.12);
  linhas.forEach((t, i) => p.letra(t, w / 2, h * (i + 0.5) / linhas.length + (linhas.length > 1 ? (i ? -h * 0.05 : h * 0.05) : 0), h / linhas.length * 0.66, cor, { l: 0.2, max: w - 22 }));
}];

/* ---------------- pichação: o alfa é a tinta ---------------- */
const spray = (t, c1, c2, extra) => [256, 128, p => {
  p.ret(c1, 0, 0, 256, 128, 0);
  if (extra) extra(p);
  p.letra(t, 128, 62, 78, c2, { l: 1, borda: '#14110f', bl: 1, larg: 15, max: 226, gira: -0.06, fonte: 'Impact, "Arial Black", sans-serif', peso: 'italic 900' });
  p.letra(t, 125, 59, 78, c1, { l: 1, max: 226, gira: -0.06, fonte: 'Impact, "Arial Black", sans-serif', peso: 'italic 900' });
  for (const [x, y, d] of [[52, 92, 24], [118, 88, 30], [196, 80, 34]]) p.risco(c1, [[x, y], [x, y + d]], 3, 0.9);   // escorrido
}];

const sprayBaixo = (t, c1, c2) => [208, 104, p => {
  p.ret(c1, 0, 0, 208, 104, 0); const f = { l: 1, max: 184, gira: 0.05, fonte: 'Impact, "Arial Black", sans-serif', peso: '900' };
  p.letra(t, 105, 55, 66, '#14110f', { ...f, borda: '#14110f', bl: 1, larg: 17 }); p.letra(t, 107, 56, 66, c2, f); p.letra(t, 102, 51, 66, c1, f);
}];

/* loja aberta (2,3 × 2,07 m): o cômodo aceso, o piso e a porta de aço enrolada em cima */
const vitrine = (fundo, pinta) => [160, 144, p => {
  p.ret('#33373a', 0, 0, 160, 144); p.ret(fundo, 6, 14, 148, 126, 0.85); p.ret('#00000022', 6, 14, 148, 8, 0.4); pinta(p);
  for (let k = 0; k < 4; k++) p.ret(k % 2 ? '#7f868a' : '#a4abaf', 0, k * 3.5, 160, 3.5); p.ret('#1d2022', 6, 14, 148, 2, 0.1);
}];

/* ---------------- murais ---------------- */
function muralNoite(p) {                        // o vagalume do morro: o que se vê da estrada
  const w = 640, h = 320;
  p.ret('#10204a', 0, 0, w, h, 1);
  for (let i = 0; i < 8; i++) p.ret(['#10204a', '#152a5c', '#1b3570', '#234284', '#2f5196', '#4a63a4', '#7a74a8', '#b9839a'][i], 0, i * 24, w, 25, 1);
  p.circ('#f3e6b0', 520, 74, 44, 1); p.circ('#e2cf8c', 506, 62, 9, 1); p.circ('#e2cf8c', 534, 88, 12, 1);
  for (let i = 0; i < 46; i++) p.circ('#f7f0d2', (i * 137.5) % w, (i * i * 7.3) % 150, 1.2 + (i % 3) * 0.6, 1);
  p.poli('#0c1533', [[0, 190], [90, 130], [170, 178], [270, 112], [380, 176], [480, 138], [w, 186], [w, h], [0, h]], 1);
  // o morro: blocos com janela acesa
  const tons = ['#b5563b', '#d08a3c', '#3f7f8f', '#8f3f55', '#4f8a5a', '#c9b48a'];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 22; i++) {
    const x = i * 30 + (j % 2) * 14 - 8, y = 168 + j * 27 - 34 * Math.exp(-(((x - 270) / 130) ** 2));
    p.ret(tons[(i * 5 + j * 7) % 6], x, y, 27, 60, 1); p.ret('#0b0f1c', x, y, 27, 3, 1);
    p.ret((i * 3 + j) % 3 ? '#ffd76a' : '#1a2038', x + 6, y + 9, 6, 8, 1); p.ret((i + j * 2) % 4 ? '#1a2038' : '#ffb84a', x + 16, y + 9, 6, 8, 1);
  }
  p.ret('#0b1026', 0, 262, w, 58, 1);
  // o bicho: asas, corpo e a lanterna
  for (const [r, c] of [[74, '#3a5a72'], [56, '#7a8a4a'], [40, '#c9b83a'], [26, '#ffe96a'], [13, '#fffbd8']]) p.circ(c, 214, 150, r, 1);
  p.circ('#cfe6ee', 292, 66, 62, 1, 20, -0.75); p.circ('#a9cfe0', 262, 54, 56, 1, 17, -1.35); p.risco('#5f8aa0', [[250, 112], [326, 28]], 3, 1); p.risco('#5f8aa0', [[246, 108], [272, 6]], 3, 1);
  p.circ('#241a16', 258, 128, 34, 1, 17, -0.45); p.circ('#5a2f22', 292, 110, 17, 1); p.circ('#f2d24a', 298, 105, 5, 1);
  p.risco('#241a16', [[302, 100], [330, 88], [342, 70]], 4, 1); p.risco('#241a16', [[306, 108], [336, 104], [352, 92]], 4, 1);
  p.letra('VAGALUME', 330, 288, 60, '#ffd23f', { l: 1, borda: '#c1272d', bl: 1, larg: 14, max: 600, fonte: 'Impact, "Arial Black", sans-serif', peso: 'italic 900' });
}
function muralCasas(p) {                        // faixas de cor em diagonal, casa por casa
  const tons = ['#e4572e', '#f3a712', '#2e86ab', '#5fa777', '#a23b72', '#f4e285', '#1f4e5f', '#ef798a', '#8cc7d6'];
  p.ret('#f4e285', 0, 0, 512, 256, 1);
  for (let j = 0; j < 4; j++) for (let i = -1; i < 9; i++) {
    const x = i * 60 + (j % 2) * 30, y = j * 64, a = tons[(i * 4 + j * 5 + 9) % 9], b = tons[(i * 7 + j * 2 + 13) % 9];
    p.poli(a, [[x, y], [x + 60, y], [x + 60, y + 64], [x, y + 64]], 1); p.poli(b, [[x, y + 64], [x + 60, y], [x + 60, y + 64]], 1);
    p.poli('#1a1a1e', [[x + 8, y + 34], [x + 20, y + 28], [x + 20, y + 46], [x + 8, y + 52]], 1); p.poli('#fff3d6', [[x + 38, y + 30], [x + 50, y + 24], [x + 50, y + 40], [x + 38, y + 46]], 1);
  }
}
function muralPipa(p) {
  p.ret('#f2b134', 0, 0, 512, 256, 1);
  for (let i = 0; i < 18; i++) { const a = i * Math.PI / 9; p.poli(i % 2 ? '#f2b134' : '#ee8a2b', [[150, 250], [150 + 700 * Math.cos(a), 250 + 700 * Math.sin(a)], [150 + 700 * Math.cos(a + 0.18), 250 + 700 * Math.sin(a + 0.18)]], 1); }
  p.circ('#d8432b', 150, 250, 74, 1);
  const pipa = (x, y, s, a, b, r) => { const q = (u, v) => [x + s * (u * Math.cos(r) - v * Math.sin(r)), y + s * (u * Math.sin(r) + v * Math.cos(r))]; p.poli(a, [q(0, -1), q(0.72, -0.1), q(0, 1), q(-0.72, -0.1)], 1); p.poli(b, [q(0, -1), q(0.72, -0.1), q(0, 1)], 1); p.risco('#2b2320', [q(0, -1), q(0, 1)], 2.5, 1); p.risco('#2b2320', [q(-0.72, -0.1), q(0.72, -0.1)], 2.5, 1); p.risco('#2b2320', [q(0, 1), q(0.3, 1.7), q(-0.2, 2.3), q(0.2, 3)], 3, 1); };
  pipa(300, 70, 46, '#1d6fa5', '#e9e4d4', 0.35); pipa(420, 104, 36, '#2f8f5b', '#f4e285', -0.3); pipa(214, 60, 26, '#a23b72', '#f7c6d0', 0.6);
  p.letra('PAZ NO MORRO', 350, 212, 58, '#fdf6e3', { l: 1, borda: '#1f2d4d', bl: 1, larg: 13, max: 300, fonte: 'Impact, "Arial Black", sans-serif', peso: '900' });
}
function muralAgua(p) {                         // o reservatório da comunidade
  p.ret('#2a8fc0', 0, 0, 512, 160, 1);
  for (let j = 0; j < 5; j++) { const pts = [[0, 160]]; for (let x = 0; x <= 512; x += 16) pts.push([x, 66 + j * 20 + 9 * Math.sin(x * 0.049 + j * 1.9)]); pts.push([512, 160]); p.poli(['#3fa7d6', '#2a8fc0', '#59c3c3', '#1c6e9c', '#144f73'][j], pts, 1); }
  for (const [x, y, c, s] of [[80, 116, '#f3a712', 1], [410, 132, '#ee6c4d', -1], [250, 140, '#f4e285', 1]]) { p.circ(c, x, y, 20, 1, 10); p.poli(c, [[x - 16 * s, y], [x - 34 * s, y - 11], [x - 34 * s, y + 11]], 1); p.circ('#16202c', x + 11 * s, y - 2, 2.5, 1); }
  p.letra('ÁGUA É DO MORRO', 256, 40, 50, '#fdf6e3', { l: 1, borda: '#0f3f63', bl: 1, larg: 11, max: 470, fonte: 'Impact, "Arial Black", sans-serif', peso: '900' });
}
/* os quatro lados da caixa-d'água da mansão, que se vê de quase toda a estrada. De dia o bicho está na frente de um sol;
   à noite o sol é a lanterna dele, e o brilho cai em anéis */
function muralCopa(p) {
  const w = 380, h = 256, cx = 150, cy = 118, sol = (r, l) => { p.circ('#f7ab17', cx, cy, r, l); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + 0.1, b = a + 0.26; p.poli('#e8641c', [[cx, cy], [cx + r * Math.cos(a), cy + r * Math.sin(a)], [cx + r * Math.cos(b), cy + r * Math.sin(b)]], l); } };
  p.ret('#f7ab17', 0, 0, w, h, 0.26); sol(420, 0.26); sol(150, 0.42); sol(104, 0.7);
  const N = '#14213d', bicho = (x, y, r, ry, a, dentro, l) => { p.circ(N, x, y, r + 6, 0, ry + 6, a); p.circ(dentro, x, y, r, l, ry, a); };
  bicho(236, 48, 66, 20, -0.62, '#dff4ff', 0.9); bicho(186, 40, 58, 18, -1.25, '#a9dcf0', 0.9);
  bicho(cx, cy + 4, 60, 42, -0.36, '#c8ff3a', 1); p.circ('#fbffd6', cx - 6, cy + 6, 34, 1, 22, -0.36);
  p.circ(N, 222, 90, 36, 0, 28, -0.4); p.circ(N, 266, 74, 24); p.circ('#ffffff', 273, 68, 7, 1);
  for (const q of [[[272, 54], [288, 28], [310, 24]], [[284, 62], [310, 48], [328, 54]], [[214, 112], [226, 142], [246, 146]], [[240, 106], [256, 134], [276, 134]], [[188, 122], [196, 156], [214, 164]]]) p.risco(N, q, 7);
  p.ret(N, 0, 0, w, 12); p.ret(N, 0, 182, w, 74); p.ret('#c8ff3a', 0, 182, w, 5, 1);
  p.letra('VAGALUME', w / 2, 221, 62, '#fff2c0', { l: 1, max: w - 28, fonte: 'Impact, "Arial Black", sans-serif', peso: 'italic 900' });
}
/* no alto do arrimo de concreto, que vem em três lances recuados: cada lance é um painel inteiro com a palavra dele,
   e se lê de qualquer ponto da curva */
function muralLuz(p) {
  const h = 320, w = 149, letra = { l: 1, bl: 1, borda: '#14213d', fonte: 'Impact, "Arial Black", sans-serif', peso: '900' };
  [['PAZ', ['#1d6fa5', '#2a8fc0', '#59b8d8', '#16527e'], '#fdf6e3'], ['LUZ', ['#14213d', '#1f3566', '#2e4d8f', '#182a52'], '#ffd23f'], ['SOM', ['#c8321f', '#e4572e', '#f3a712', '#a23b72'], '#fdf6e3']].forEach(([t, tons, cor], n) => {
    const x0 = n * w, cx = x0 + w / 2, cy = 122, corta = pts => pts.map(([x, y]) => [Math.max(x0, Math.min(x0 + w, x)), y]);
    p.ret(tons[0], x0, 0, w + 1, h, 1);
    for (let k = 9; k > 0; k--) { const r = k * 26; p.poli(tons[k % 4], corta([[cx, cy - r * 1.25], [cx + r, cy], [cx, cy + r * 1.25], [cx - r, cy]]), 1); }
    p.letra(t, cx, 236, 96, cor, { ...letra, larg: 18, max: 132 });
    for (let i = 0; i < 5; i++) { const x = x0 + i * 30, y = 288 + ((i * 7 + n * 3) % 4) * 5; p.ret(['#b5563b', '#d08a3c', '#3f7f8f', '#8f3f55', '#4f8a5a'][(i * 2 + n) % 5], x, y, 30, h - y, 1); p.ret('#14213d', x, y, 30, 3, 1); p.ret('#ffd76a', x + 6 + (i % 2) * 8, y + 10, 7, 9, 1); }
  });
  // a pipa, o vagalume e o alto-falante
  p.poli('#f2b134', [[74, 50], [112, 98], [74, 172], [36, 98]], 1); p.poli('#d8432b', [[74, 50], [112, 98], [74, 98]], 1); p.poli('#d8432b', [[74, 172], [36, 98], [74, 98]], 1); p.risco('#14213d', [[74, 50], [74, 172]], 3, 1); p.risco('#14213d', [[36, 98], [112, 98]], 3, 1); p.risco('#fdf6e3', [[74, 172], [88, 184], [70, 194], [84, 206]], 3, 1);
  for (const [r, c] of [[54, '#33557a'], [44, '#7a8a4a'], [34, '#c9b83a'], [23, '#ffe96a'], [12, '#fffbd8']]) p.circ(c, 223, 124, r, 1); p.circ('#cfe6ee', 250, 70, 34, 1, 11, -0.9); p.circ('#a9cfe0', 206, 66, 34, 1, 11, -2.1); p.circ('#241a16', 226, 92, 15, 1, 10);
  for (const [x, y] of [[168, 40], [280, 178], [172, 190], [284, 34], [160, 120]]) { p.circ('#e8c83a', x, y, 8, 1); p.circ('#fffbd8', x, y, 4, 1); }
  p.poli('#16181c', [[326, 52], [420, 52], [420, 186], [326, 186]], 1); for (const [y, r] of [[84, 19], [142, 34]]) { p.circ('#fdf6e3', 373, y, r, 1); p.circ('#16181c', 373, y, r * 0.78, 1); p.circ('#f3a712', 373, y, r * 0.36, 1); }
}

/* ---------------- a lista ---------------- */
const ARTE = {
  muralLuz: [448, 320, muralLuz],
  muralNoite: [640, 320, muralNoite], muralCasas: [512, 256, muralCasas], muralPipa: [512, 256, muralPipa], muralAgua: [512, 160, muralAgua], muralCopa: [380, 256, muralCopa],
  // letreiros
  MORRO: [896, 112, p => {
    p.ret('#1c1512', 0, 0, 896, 112); p.risco('#f2b134', [[8, 8], [888, 8], [888, 104], [8, 104], [8, 8]], 5, 1);
    for (let x = 24; x < 880; x += 26) for (const y of [8, 104]) p.circ('#ffe9a8', x, y, 6, 1);
    p.letra('MORRO DO VAGALUME', 448, 57, 72, '#fff2b0', { l: 1, borda: '#d8541f', larg: 13, max: 820, fonte: 'Impact, "Arial Black", sans-serif', peso: '900' });
  }],
  BAR: neon('BAR DA LAJE', 448, 88, '#2a0f12', '#ff3b3b', '#ffe3c4', p => { p.poli('#ffc23a', [[34, 26], [76, 26], [70, 70], [40, 70]], 1); p.ret('#fff6dc', 32, 18, 46, 11, 1); p.arco('#ffc23a', 78, 46, 11, -1.4, 1.4, 5, 1); }),
  MOTOTAXI: neon('MOTOTÁXI 24H', 448, 88, '#0d1a12', '#2bd36b', '#e9ffe0', p => { p.arco('#ffd23f', 36, 58, 13, 0, 7, 5, 1); p.arco('#ffd23f', 88, 58, 13, 0, 7, 5, 1); p.risco('#ffd23f', [[36, 58], [52, 36], [76, 36], [88, 58], [58, 58], [52, 36]], 5, 1); }),
  BARBEARIA: neon('BARBEARIA NA RÉGUA', 512, 88, '#0c1430', '#3f8cff', '#f3f7ff', p => { p.ret('#f5f5f0', 34, 14, 26, 60, 1); for (let k = 0; k < 4; k++) p.poli(k % 2 ? '#2f62d8' : '#e03a3a', [[34, 26 + k * 14], [60, 14 + k * 14], [60, 22 + k * 14], [34, 34 + k * 14]], 1); }),
  IGREJA: neon('LUZ DO MORRO', 448, 80, '#1a1630', '#c9a6ff', '#ffffff'),
  LAN: neon('LAN HOUSE', 320, 72, '#16092a', '#ff3bd0', '#d9fbff'),
  ACAI: neon('AÇAÍ', 224, 80, '#1c0a2c', '#a94bff', '#f7e6ff'),
  BAILE: neon('BAILE DO VAGA', 448, 88, '#120a1e', '#19e0ff', '#ff7bf2'),
  MERCADO: pintado(['MERCADINHO BOA LAJE'], 512, 72, '#c8321f', '#fff1c4', '#f4c430'),
  SALAO: pintado(['SALÃO DA JU', 'escova · unha · trança'], 320, 96, '#e0559a', '#fff4fa', '#fff4fa'),
  DEPOSITO: pintado(['DEPÓSITO DE BEBIDAS'], 448, 64, '#f2b705', '#231a10'),
  PADARIA: pintado(['PADARIA PÃO DA HORA'], 448, 72, '#7a3f1c', '#ffe6b0', '#e8a83a'),
  PASTEL: pintado(['PASTEL E CALDO DE CANA'], 448, 72, '#1f7a4a', '#ffe14a', '#ffe14a'),
  CONSERTO: pintado(['CONSERTO DE CELULAR'], 448, 72, '#1c2b52', '#ffffff', '#38d0e8'),
  BAZAR: pintado(['BAZAR DA CIDA'], 320, 72, '#8a3f8f', '#fff4fa', '#f2b8d8'),
  GAS: pintado(['GÁS E ÁGUA', 'entrega na laje'], 256, 96, '#1f5fa8', '#ffffff', '#ffffff'),
  VENDE: pintado(['VENDE-SE', 'ESTA LAJE'], 192, 96, '#e9e2cf', '#b3261e'),
  ALUGA: pintado(['ALUGA-SE', 'QUITINETE'], 192, 96, '#e9e2cf', '#1d3f8a'),
  GELO: pintado(['TEM', 'SACOLÉ'], 160, 96, '#fdf6e3', '#c2185b', '#2a8fc0'),
  CAO: pintado(['CUIDADO', 'cão bravo'], 160, 80, '#fdf6e3', '#141414', '#c8321f'),
  BECO1: pintado(['BECO DO SOSSEGO'], 288, 48, '#1b3f7a', '#ffffff'),
  BECO2: pintado(['ESCADARIA DAS CORES'], 320, 48, '#1b3f7a', '#ffffff'),
  BECO3: pintado(['VIELA DA PIPA'], 256, 48, '#1b3f7a', '#ffffff'),
  FAIXA: [704, 72, p => { p.ret('#f7f3e6', 0, 0, 704, 72); p.ret('#1f8a4c', 0, 0, 704, 9); p.ret('#1f8a4c', 0, 63, 704, 9); p.letra('VAGALUME F.C. CAMPEÃO DO MORRO', 352, 37, 44, '#c2261c', { max: 670 }); }],
  // pichação e tinta na parede
  pVGL: spray('VGL', '#38d0e8', '#1a5fa0'), pCRIA: spray('CRIA', '#ff5a8a', '#7a1f6a'), pPAZ: spray('PAZ', '#ffd23f', '#d8541f'), pLUZ: spray('LUZ', '#b6f03c', '#2a7a3a'),
  pTAG: [256, 128, p => { p.ret('#20242c', 0, 0, 256, 128, 0); p.risco('#20242c', [[20, 90], [40, 30], [60, 92], [84, 40], [70, 70], [112, 66], [128, 26], [124, 98], [168, 34], [150, 80], [200, 58], [236, 88]], 7, 0.95); p.risco('#20242c', [[16, 108], [240, 100]], 5, 0.9); p.letra('é nóis', 190, 26, 26, '#20242c', { l: 0.9, peso: 'italic bold' }); }],
  pCORACAO: [128, 128, p => { p.ret('#d32f45', 0, 0, 128, 128, 0); p.circ('#d32f45', 44, 48, 26, 1); p.circ('#d32f45', 84, 48, 26, 1); p.poli('#d32f45', [[21, 60], [107, 60], [64, 112]], 1); p.circ('#f28a98', 36, 40, 8, 1); }],
  pAMOR: sprayBaixo('AMOR', '#ff9a2e', '#c2261c'), pVIVE: sprayBaixo('VIVE', '#f4f0e2', '#7a4a9a'),
  pVAGA: [120, 104, p => { p.ret('#c8f03c', 0, 0, 120, 104, 0); p.circ('#c8f03c', 36, 68, 24, 1); p.circ('#f4ffc8', 34, 70, 13, 1); p.poli('#14110f', [[50, 66], [66, 40], [84, 36], [88, 52], [70, 70]], 1); p.circ('#14110f', 92, 38, 11, 1); p.circ('#ffffff', 95, 35, 3.4, 1); for (const q of [[[66, 42], [44, 8], [60, 6], [74, 38]], [[74, 38], [70, 4], [86, 8], [82, 36]]]) p.poli('#8ad6f0', q, 1); p.risco('#14110f', [[98, 30], [110, 16]], 3, 1); p.risco('#14110f', [[101, 36], [116, 28]], 3, 1); }],
  pESTRELA: [104, 104, p => { const e = (R, c) => p.poli(c, Array.from({ length: 10 }, (_, i) => { const a = i * 0.6283, r = i % 2 ? R * 0.42 : R; return [52 + r * Math.sin(a), 52 - r * Math.cos(a)]; }), 1); p.ret('#14110f', 0, 0, 104, 104, 0); e(49, '#14110f'); e(39, '#ffd23f'); e(16, '#fff6c8'); }],
  musgo: [256, 128, p => { p.ret('#3a4a24', 0, 0, 256, 128, 0); for (let i = 0; i < 90; i++) { const x = (i * 61.8) % 256, y = 128 - ((i * i * 3.7) % 100) * (0.4 + 0.6 * Math.abs(Math.sin(x * 0.03))); p.circ(['#3a4a24', '#2c3a1c', '#4a5a2c'][i % 3], x, y, 5 + i % 9, 0.55 + (i % 4) * 0.1); } }],
  hera: [256, 128, p => { p.ret('#35622c', 0, 0, 256, 128, 0); for (let i = 0; i < 210; i++) { const x = (i * 61.8) % 256, d = 34 + 78 * Math.abs(Math.sin(x * 0.045 + 0.6)) * Math.abs(Math.cos(x * 0.019)), y = ((i * 37.7) % 100) / 100 * d; p.circ(['#35622c', '#4c8238', '#2a4f26', '#629a44'][i % 4], x, y, 4 + (i % 4), 1, 3 + (i % 3), i); } }],
  amarelinha: [96, 240, p => {                     // riscada a tinta no chão da laje
    p.ret('#efe6d2', 0, 0, 96, 240, 0); const c = ['#f4ecd8', '#ffd23f', '#6fd0e0'], q = (x, y, n, k) => { p.risco(c[k % 3], [[x, y], [x + 32, y], [x + 32, y + 32], [x, y + 32], [x, y]], 4, 0.9); p.letra(String(n), x + 16, y + 17, 22, c[k % 3], { l: 0.9 }); };
    q(32, 204, 1, 0); q(14, 170, 2, 1); q(50, 170, 3, 1); q(32, 136, 4, 2); q(14, 102, 5, 0); q(50, 102, 6, 0); q(32, 68, 7, 1); p.arco(c[2], 48, 60, 40, Math.PI, 0, 4, 0.9); p.risco(c[2], [[8, 60], [88, 60]], 4, 0.9); p.letra('CÉU', 48, 42, 20, c[2], { l: 0.9 });
  }],
  ferrugem: [128, 192, p => { p.ret('#5a3a22', 0, 0, 128, 192, 0); for (let i = 0; i < 12; i++) { const x = 8 + (i * 47) % 112, c = 60 + (i * 53) % 120; for (let k = 0; k < 10; k++) p.ret('#5a3a22', x + (k % 3) - 1, k * c / 10, 5 - k * 0.35, c / 10 + 1, 0.5 * (1 - k / 11)); } }],
  // o que o muro de arrimo tem de seu: a cano de dreno com o escorrido, e a placa de cortina com os quatro tirantes
  dreno: [48, 192, p => { p.ret('#39422c', 0, 0, 48, 192, 0); for (let k = 0; k < 12; k++) p.ret(k % 3 ? '#39422c' : '#241f1a', 15 + (k * 7) % 5 - k * 0.5, 14 + k * 14, 18 + k, 15, 0.62 - k * 0.045); p.circ('#a59b8b', 24, 14, 11, 1); p.circ('#15120f', 24, 15, 7.5, 1); }],
  cortina: [256, 256, p => {
    p.ret('#6f675c', 0, 0, 256, 256, 0); for (const k of [0, 126]) { p.ret('#5a5248', 0, k, 256, 3, 0.75); p.ret('#5a5248', k, 0, 3, 256, 0.75); p.ret('#d8d0c0', 0, k + 3, 256, 2, 0.4); }
    for (const x of [63, 191]) for (const y of [63, 191]) { for (let k = 0; k < 7; k++) p.ret('#4a4034', x - 15 + k, y + 20 + k * 6, 30 - k * 2, 7, 0.34 - k * 0.045); p.ret('#4a4238', x - 20, y - 18, 46, 46, 0.7); p.ret('#c4bbab', x - 23, y - 23, 46, 46, 1); p.ret('#e2dacb', x - 23, y - 23, 46, 4, 1); p.ret('#a39988', x - 23, y + 19, 46, 4, 1); p.circ('#6d6459', x, y, 11, 1); p.circ('#a89e8e', x - 1, y - 2, 7, 1); }
    p.circ('#15120f', 127, 100, 6, 1); for (let k = 0; k < 9; k++) p.ret('#39422c', 119 + (k % 2) * 2, 106 + k * 12, 15, 13, 0.55 - k * 0.05);
  }],
  // cartazes
  cBAILE: [96, 128, p => { p.ret('#1a0f2e', 0, 0, 96, 128, 0.1); p.circ('#ff4fa3', 48, 44, 26); p.circ('#1a0f2e', 48, 44, 8); p.arco('#19e0ff', 48, 44, 17, 0, 7, 2); p.letra('BAILE', 48, 90, 28, '#ffd23f', { max: 84 }); p.letra('SÁBADO 23H', 48, 113, 15, '#ffffff', { max: 84 }); }],
  cGATO: [96, 128, p => { p.ret('#f4eedc', 0, 0, 96, 128, 0.1); p.letra('PROCURA-SE', 48, 14, 16, '#b3261e', { max: 86 }); p.circ('#3a3330', 48, 66, 24, 0, 20); p.poli('#3a3330', [[27, 58], [30, 34], [46, 48]]); p.poli('#3a3330', [[69, 58], [66, 34], [50, 48]]); p.circ('#e6c93a', 40, 63, 4); p.circ('#e6c93a', 56, 63, 4); p.letra('CHUVISCO', 48, 112, 17, '#1a1a1a', { max: 84 }); }],
  cFRETE: [96, 128, p => { p.ret('#ffe15a', 0, 0, 96, 128, 0.1); p.letra('FRETE', 48, 24, 30, '#141414', { max: 86 }); p.ret('#1f5fa8', 14, 52, 46, 28); p.ret('#1f5fa8', 60, 62, 20, 18); p.circ('#141414', 28, 82, 7); p.circ('#141414', 68, 82, 7); p.letra('sobe o morro!', 48, 110, 15, '#b3261e', { max: 86 }); }],
  cFUTEBOL: [96, 128, p => { p.ret('#1f8a4c', 0, 0, 96, 128, 0.1); p.circ('#f7f7f2', 48, 50, 27); p.poli('#1a1a1a', [[48, 38], [59, 46], [55, 59], [41, 59], [37, 46]]); for (const a of [0, 1.26, 2.51, 3.77, 5.03]) p.risco('#1a1a1a', [[48 + 12 * Math.sin(a), 50 - 12 * Math.cos(a)], [48 + 27 * Math.sin(a), 50 - 27 * Math.cos(a)]], 3); p.letra('FINAL', 48, 94, 24, '#ffe15a', { max: 84 }); p.letra('dom. 16h na quadra', 48, 115, 13, '#ffffff', { max: 88 }); }],
  cPIPA: [78, 104, p => { p.ret('#1f7fc0', 0, 0, 78, 104, 0.1); for (const [x, y, c, d] of [[26, 26, '#ffd23f', '#e8412f'], [55, 40, '#ff5fa8', '#ffffff']]) { p.poli(c, [[x, y - 17], [x + 13, y], [x, y + 17]]); p.poli(d, [[x, y - 17], [x - 13, y], [x, y + 17]]); p.risco('#ffffff', [[x, y + 17], [x + 5, y + 24], [x - 2, y + 30]], 2); } p.letra('PIPA', 39, 80, 24, '#ffffff', { max: 68 }); p.letra('dia 12 no mirante', 39, 96, 10, '#ffe15a', { max: 70 }); }],
  cSAMBA: [78, 104, p => { p.ret('#c8321f', 0, 0, 78, 104, 0.1); p.circ('#f7ead0', 39, 36, 23); p.circ('#e6d3a8', 39, 36, 19); for (let i = 0; i < 8; i++) p.circ('#8f979c', 39 + 23 * Math.sin(i * 0.785), 36 + 23 * Math.cos(i * 0.785), 3); p.letra('SAMBA', 39, 74, 21, '#ffd23f', { max: 68 }); p.letra('sexta na laje', 39, 92, 12, '#ffffff', { max: 68 }); }],
  cRIFA: [78, 104, p => { p.ret('#fdf6e3', 0, 0, 78, 104, 0.1); p.letra('RIFA', 39, 16, 24, '#c8321f', { max: 66 }); for (const x of [23, 55]) p.arco('#1c1d20', x, 58, 11, 0, 7, 3); p.risco('#2f8f5a', [[23, 58], [34, 40], [50, 40], [55, 58], [38, 58], [34, 40]], 4); p.risco('#1c1d20', [[50, 40], [48, 33], [55, 32]], 3); p.risco('#1c1d20', [[30, 36], [38, 36]], 4); p.letra('R$ 5 a bike', 39, 90, 14, '#1f5fa8', { max: 68 }); }],
  cFEIRA: [78, 104, p => { p.ret('#f2a81c', 0, 0, 78, 104, 0.1); p.letra('FEIRA', 39, 17, 24, '#1f5a32', { max: 68 }); p.poli('#7a4a24', [[13, 48], [65, 48], [58, 74], [20, 74]]); for (const [x, y, r, c] of [[24, 42, 8, '#d8392b'], [40, 38, 9, '#3f9a45'], [55, 43, 8, '#e8641c'], [33, 48, 7, '#f7e04a'], [48, 49, 7, '#8a2f7a']]) p.circ(c, x, y, r); p.letra('domingo cedo', 39, 90, 13, '#5a1f14', { max: 68 }); }],
  // frentes de móvel
  tv: [192, 112, p => { p.ret('#101214', 0, 0, 192, 112); p.ret('#2f9a45', 6, 6, 180, 96, 1); for (let i = 0; i < 6; i += 2) p.ret('#38ab50', 6 + i * 30, 6, 30, 96, 1); p.risco('#eafbe8', [[96, 6], [96, 102]], 2, 1); p.arco('#eafbe8', 96, 54, 18, 0, 7, 2, 1); p.ret('#eafbe8', 6, 30, 22, 2, 1); p.ret('#eafbe8', 6, 78, 22, 2, 1); p.ret('#eafbe8', 26, 30, 2, 50, 1); p.circ('#ffffff', 122, 44, 3, 1); p.ret('#10203f', 14, 12, 60, 12, 1); p.letra('VAG 2 x 1 PRA', 44, 18, 10, '#ffffff', { l: 1, max: 56 }); }],
  fogao: [96, 96, p => { p.ret('#dfe1df', 0, 0, 96, 96); p.ret('#a9adac', 0, 20, 96, 3); for (let i = 0; i < 5; i++) p.circ('#26282a', 14 + i * 17, 10, 5); p.ret('#1b1d1f', 12, 34, 72, 42, 0.0); p.ret('#3a3d40', 16, 38, 64, 12); p.ret('#8f9493', 12, 28, 72, 3); }],
  geladeira: [96, 176, p => { p.ret('#d9dcd8', 0, 0, 96, 176); p.ret('#a4a8a4', 0, 54, 96, 4); p.ret('#8c908d', 84, 14, 5, 32); p.ret('#8c908d', 84, 70, 5, 56); for (const [x, y, c] of [[20, 20, '#e4572e'], [40, 30, '#2e86ab'], [28, 84, '#f3a712'], [52, 74, '#5fa777'], [18, 110, '#a23b72']]) p.ret(c, x, y, 11, 9); p.ret('#fdf6e3', 38, 92, 34, 38); p.ret('#7ac0e8', 40, 94, 30, 20); p.circ('#ffc21f', 63, 100, 5); p.ret('#5fae4a', 40, 114, 30, 14); p.poli('#d8392b', [[42, 108], [51, 98], [60, 108]]); p.ret('#f0a030', 44, 108, 14, 12); p.ret('#5a3418', 49, 112, 4, 8); p.circ('#1f6fd0', 55, 91, 3); }],
  freezer: [112, 176, p => { p.ret('#c8321f', 0, 0, 112, 176, 0.2); p.letra('GELADA', 56, 17, 25, '#ffffff', { l: 1, max: 100 }); p.ret('#0f1a20', 8, 34, 96, 128, 0.5); for (let j = 0; j < 4; j++) { p.ret('#8fd3ea', 10, 38 + j * 31, 92, 28, 1); for (let i = 0; i < 9; i++) p.ret(['#7a4a1c', '#2f7a3a', '#c8a02c', '#b3261e'][(i * 2 + j) % 4], 13 + i * 10, 42 + j * 31, 7, 22, 0.55); p.ret('#d7dde0', 10, 65 + j * 31, 92, 2, 0.6); } p.ret('#e9e9e6', 98, 80, 4, 40); }],
  garrafas: [256, 112, p => { p.ret('#4a2f1c', 0, 0, 256, 112); for (let j = 0; j < 2; j++) { p.ret('#1d120a', 5, 5 + j * 53, 246, 49, 0.25); for (let i = 0; i < 19; i++) { const c = ['#2f6b3a', '#8a5a1c', '#c9c2a8', '#7a1f1f', '#b98a2c', '#3a5f8a'][(i * 5 + j * 3) % 6], a = 26 + (i * 7 + j * 5) % 12; p.ret(c, 9 + i * 12.8, 52 + j * 53 - a, 8, a, 0.35); p.ret(c, 11 + i * 12.8, 44 + j * 53 - a, 4, 9, 0.35); p.ret('#e9e2cf', 9 + i * 12.8, 38 + j * 53, 8, 6, 0.3); } p.ret('#7a5230', 0, 51 + j * 53, 256, 5); } }],
  cofre: [128, 128, p => { p.ret('#3c4146', 0, 0, 128, 128); p.ret('#565d63', 8, 8, 112, 112); p.ret('#2b2f33', 14, 14, 100, 100); p.ret('#4b5157', 17, 17, 94, 94); p.circ('#1c1f22', 64, 58, 26); p.circ('#c9a23a', 64, 58, 20); p.circ('#2b2f33', 64, 58, 13); for (let i = 0; i < 12; i++) p.ret('#f2e6b8', 63 + 17 * Math.sin(i * 0.5236), 57 - 17 * Math.cos(i * 0.5236), 2, 2); p.risco('#c9a23a', [[64, 96], [40, 104]], 5); p.risco('#c9a23a', [[64, 96], [88, 104]], 5); p.risco('#c9a23a', [[64, 96], [64, 80]], 5); }],
  tapete: [256, 160, p => { p.ret('#7a1722', 0, 0, 256, 160); p.risco('#d9b04a', [[8, 8], [248, 8], [248, 152], [8, 152], [8, 8]], 5); p.risco('#2a0a10', [[18, 18], [238, 18], [238, 142], [18, 142], [18, 18]], 4); for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) p.poli(['#d9b04a', '#1f3a5f', '#e9dcc0'][(i + j) % 3], [[32 + i * 24, 28 + j * 26], [42 + i * 24, 40 + j * 26], [32 + i * 24, 52 + j * 26], [22 + i * 24, 40 + j * 26]]); p.circ('#d9b04a', 128, 80, 34, 0, 24); p.circ('#7a1722', 128, 80, 26, 0, 17); p.circ('#e9dcc0', 128, 80, 10); }],
  quadro: [160, 112, p => { p.ret('#b98a2c', 0, 0, 160, 112); p.ret('#5a3d12', 7, 7, 146, 98); p.ret('#e79b5a', 10, 10, 140, 60); p.ret('#c9633f', 10, 38, 140, 34); p.circ('#fff0c0', 110, 42, 15); p.poli('#23463f', [[10, 80], [42, 40], [70, 74], [96, 52], [150, 84], [150, 102], [10, 102]]); p.ret('#2a6f8a', 10, 84, 140, 18); }],
  cardapio: [128, 160, p => { p.ret('#5a3d22', 0, 0, 128, 160); p.ret('#1d2a24', 6, 6, 116, 148, 0.1); p.letra('HOJE', 64, 24, 24, '#ffd98a', { l: 0.3 }); ['feijoada', 'torresmo', 'caldo verde', 'pastel', 'gelada'].forEach((t, i) => { p.letra(t, 14, 52 + i * 22, 15, '#eef2e6', { l: 0.3, alinha: 'left', max: 74, peso: 'normal' }); p.letra(['18', '9', '12', '6', '8'][i], 112, 52 + i * 22, 15, '#ffd98a', { l: 0.3 }); }); }],
  som: [112, 176, p => { p.ret('#141416', 0, 0, 112, 176); p.ret('#26262a', 5, 5, 102, 166); for (const [y, r] of [[122, 42], [48, 28]]) { p.circ('#0a0a0b', 56, y, r); p.circ('#3a3a40', 56, y, r * 0.86); p.circ('#17171a', 56, y, r * 0.66); p.circ('#5a5a62', 56, y, r * 0.24); } p.ret('#19e0ff', 14, 12, 84, 5, 1); }],
  som2: [112, 176, p => { p.ret('#141416', 0, 0, 112, 176); p.ret('#26262a', 5, 5, 102, 166); for (const [x, y] of [[32, 34], [80, 34]]) { p.circ('#0a0a0b', x, y, 19); p.circ('#5a5a62', x, y, 6); } p.circ('#ff3bd0', 56, 112, 47, 1); p.circ('#0a0a0b', 56, 112, 43); p.circ('#3a3a40', 56, 112, 37); p.circ('#17171a', 56, 112, 28); p.circ('#ff3bd0', 56, 112, 8, 1); }],
  capitone: [192, 120, p => { p.ret('#7a1420', 0, 0, 192, 120, 1); for (let j = -1; j < 6; j++) for (let i = -1; i < 9; i++) { const x = i * 24 + (j % 2 ? 12 : 0), y = j * 24 + 6; p.poli('#94202e', [[x, y - 20], [x + 11, y], [x, y + 20], [x - 11, y]], 1); p.poli('#a62c3a', [[x, y - 17], [x + 8, y - 2], [x, y + 4], [x - 8, y - 2]], 1); } for (let j = -1; j < 6; j++) for (let i = -1; i < 9; i++) { p.circ('#4a0a12', i * 24 + (j % 2 ? 12 : 0) + 12, j * 24 + 6, 3.4, 1); p.circ('#d9b04a', i * 24 + (j % 2 ? 12 : 0) + 12, j * 24 + 5.4, 1.8, 1); } p.ret('#5a0e18', 0, 0, 192, 7, 1); }],
  cortinao: [96, 192, p => { p.ret('#6a1028', 0, 0, 96, 192, 0.4); for (let i = 0; i < 8; i++) { p.ret('#8f1a38', 2 + i * 12, 0, 5, 192, 0.55); p.ret('#430818', 9 + i * 12, 0, 3, 192, 0.25); } p.ret('#d9b04a', 0, 0, 96, 6, 0.6); p.ret('#d9b04a', 0, 122, 96, 5, 0.6); }],
  emblema: [256, 256, p => {                       // o vagalume do morro em neon, num disco: o chão do baile e a parede do trono
    p.ret('#0b0912', 0, 0, 256, 256); p.circ('#12101c', 128, 128, 112); p.arco('#c8ff3a', 128, 128, 119, 0, 7, 9, 1); p.arco('#ff3bd0', 128, 128, 106, 0, 7, 3, 0.8);
    const asa = (c, f, x, y, a) => { p.circ(c, x, y, 46, 1, 21, a); p.circ(f, x, y, 40, 0.22, 15, a); };
    asa('#8a5cff', '#1c1440', 164, 68, -1.05); asa('#19e0ff', '#0a2c38', 116, 66, -1.95);
    p.circ('#4d5c0e', 80, 142, 47, 0.45, 38, -0.35); p.circ('#b9dc22', 80, 142, 36, 0.95, 28, -0.35); p.circ('#fbffc4', 78, 143, 22, 1, 17, -0.35);
    p.risco('#ff3bd0', [[96, 178], [124, 166], [150, 146], [164, 126], [156, 106], [132, 100], [108, 106]], 6, 1);
    p.arco('#ff3bd0', 180, 104, 17, 0, 7, 6, 1); p.circ('#ffffff', 186, 100, 5, 1); p.risco('#ff3bd0', [[186, 88], [200, 66], [217, 66]], 5, 1); p.risco('#ff3bd0', [[196, 96], [215, 86], [226, 94]], 5, 1);
    for (const x of [126, 144, 160]) p.risco('#ff3bd0', [[x, 164 - (x - 126) * 0.75], [x + 5, 178 - (x - 126) * 0.6], [x + 15, 180 - (x - 126) * 0.6]], 4, 0.9);
    p.letra('VAGALUME', 128, 207, 33, '#fff2c0', { l: 1, borda: '#ff5a1f', larg: 6, bl: 0.9, max: 158 });
  }],
  muralGol: [640, 304, p => {                      // o flanco da escada do campinho: só a metade de baixo da diagonal existe
    p.ret('#123a6b', 0, 0, 640, 304, 1); for (let i = 0; i < 26; i++) { const a = i * 0.2417; p.poli(i % 2 ? '#1a5290' : '#e9b52a', [[520, 196], [520 + 760 * Math.cos(a), 196 + 760 * Math.sin(a)], [520 + 760 * Math.cos(a + 0.15), 196 + 760 * Math.sin(a + 0.15)]], 1); }
    p.poli('#1f8a4c', [[0, 290], [640, 262], [640, 304], [0, 304]], 1); p.circ('#f7f7f2', 520, 196, 84, 1); p.poli('#16181c', [[520, 163], [551, 186], [539, 223], [501, 223], [489, 186]], 1);
    for (const a of [0, 1.2566, 2.5133, 3.7699, 5.0265]) { const e = (r, d = 0) => [520 + r * Math.sin(a + d), 196 - r * Math.cos(a + d)]; p.risco('#16181c', [e(33), e(62)], 6, 1); p.poli('#16181c', [e(62), e(82, -0.3), e(82, 0.3)], 1); }
    p.letra('VAGALUME F.C.', 268, 214, 58, '#fff6dc', { l: 1, borda: '#c1272d', bl: 1, larg: 14, max: 330, gira: -0.44, fonte: 'Impact, "Arial Black", sans-serif', peso: 'italic 900' });
    for (let i = 0; i < 4; i++) { const x = 250 + i * 58, q = []; for (let k = 0; k < 10; k++) { const a = k * 0.6283, r = k % 2 ? 7 : 17; q.push([x + r * Math.sin(a), 268 - i * 3 - r * Math.cos(a)]); } p.poli('#ffd23f', q, 1); }
  }],
  fliper: [96, 176, p => { p.ret('#241240', 0, 0, 96, 176); p.letra('NAVE', 48, 16, 24, '#ffe15a', { l: 1, max: 80 }); p.ret('#0a0a14', 10, 32, 76, 60, 1); for (let i = 0; i < 18; i++) p.ret(['#58f07a', '#ff5a8a', '#38d0e8'][i % 3], 14 + (i * 23) % 66, 36 + (i * 17) % 50, 5, 5, 1); p.ret('#3a1f66', 6, 98, 84, 18); p.circ('#e03a3a', 28, 107, 6); p.circ('#f3c93a', 56, 107, 5); p.circ('#3f8cff', 70, 107, 5); p.poli('#ff4fa3', [[0, 130], [96, 118], [96, 134], [0, 146]]); }],
  armario: [128, 176, p => { p.ret('#6e4a2c', 0, 0, 128, 176); for (const x of [5, 67]) { p.ret('#825a36', x, 6, 56, 164); p.ret('#6e4a2c', x + 6, 14, 44, 70); p.ret('#6e4a2c', x + 6, 94, 44, 68); } p.ret('#d9b04a', 56, 82, 4, 18); p.ret('#d9b04a', 69, 82, 4, 18); }],
  relogio: [64, 80, p => { p.ret('#9aa0a2', 0, 0, 64, 80); p.ret('#7c8386', 4, 4, 56, 72); p.circ('#e9eceb', 32, 30, 17); p.circ('#1f2426', 32, 30, 12); p.ret('#e9eceb', 23, 27, 18, 6); p.ret('#c8321f', 18, 56, 28, 8); }],
  roda: [80, 80, p => { p.ret('#141416', 0, 0, 80, 80); p.circ('#1c1c1f', 40, 40, 39); p.circ('#aab0b4', 40, 40, 31); p.circ('#26282b', 40, 40, 27); for (let i = 0; i < 5; i++) { const a = i * 1.2566; p.risco('#aab0b4', [[40, 40], [40 + 27 * Math.sin(a), 40 - 27 * Math.cos(a)]], 6); } p.circ('#c4c9cc', 40, 40, 7); }],
  condensador: [112, 88, p => { p.ret('#dfe0da', 0, 0, 112, 88); p.ret('#aeb0a9', 0, 80, 112, 8); p.circ('#7e817c', 44, 42, 34); p.circ('#2f3233', 44, 42, 31); for (let i = 0; i < 9; i++) p.arco('#b9bbb4', 44, 42, 4 + i * 3.4, 0, 7, 1.2); for (let k = 0; k < 9; k++) p.ret('#b3b5ae', 86, 10 + k * 7, 20, 3); }],
  // o que serve de barricada: engradado empilhado (4 × 4), caixote de madeira e parede de pneu pintado (3 × 5)
  bEngradado: [168, 104, p => { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * 42, y = j * 26, c = [['#c8321f', '#8f2114'], ['#f0b400', '#b07f00'], ['#2f6da8', '#1f4a78'], ['#2f8f5a', '#1f6340']][(i * 3 + j * 2 + (i > 1 ? 1 : 0)) % 4]; p.ret('#16100c', x, y, 42, 26); p.ret(c[0], x + 1, y + 1, 40, 24); p.ret(c[1], x + 1, y + 20, 40, 5); p.ret('#160f0a', x + 13, y + 5, 16, 6); for (const k of [4, 33]) p.ret(c[1], x + k, y + 5, 5, 11); } }],
  bCaixote: [168, 104, p => { for (let i = 0; i < 6; i++) p.ret(i % 2 ? '#a5794a' : '#b08552', 0, i * 17.4, 168, 17.4); for (let i = 1; i < 6; i++) p.ret('#4a2f18', 0, i * 17.4 - 1, 168, 2); p.poli('#8a6238', [[0, 104], [18, 104], [168, 0], [150, 0]]); for (const [x, y, w, h] of [[0, 0, 168, 13], [0, 91, 168, 13], [0, 0, 14, 104], [154, 0, 14, 104]]) { p.ret('#3f2814', x, y, w, h); p.ret('#8f673a', x + 1, y + 1, w - 2, h - 2); } for (const x of [7, 161]) for (const y of [7, 97]) p.circ('#2a2a2c', x, y, 2.4); p.ret('#e8dfc8', 52, 38, 64, 26); p.letra('FRÁGIL', 84, 52, 18, '#c8321f', { max: 58 }); }],
  bPneu: [168, 104, p => { p.ret('#0c0c0d', 0, 0, 168, 104); for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) { const x = i * 56, y = j * 20.8, c = [['#2f8f4a', '#4fb36a'], ['#e8b820', '#ffdb5a'], ['#e8e4d8', '#ffffff']][(i + j) % 3]; p.ret(c[0], x + 2, y + 2, 52, 17); p.ret(c[1], x + 2, y + 4, 52, 4); for (let k = 0; k < 7; k++) p.ret('#00000033', x + 5 + k * 7.4, y + 10, 3, 8); p.ret('#0c0c0d', x, y + 2, 3, 17); p.ret('#0c0c0d', x + 53, y + 2, 3, 17); } }],
  // a casa do chefe: o aquário, a taça e o tênis na estante, a sinuca, o armário da pia, a mesa posta, a ferramenta e o tapete da porta
  aquario: [208, 80, p => {
    for (let i = 0; i < 8; i++) p.ret(['#0e5f86', '#127aa0', '#1590b4', '#0f6a90'][i % 4], 0, i * 10, 208, 11, 0.85); for (const x of [22, 96, 158]) p.poli('#45c4de', [[x, 0], [x + 24, 0], [x - 6, 66], [x - 26, 66]], 0.9);
    p.poli('#e3c98a', [[0, 67], [48, 62], [120, 69], [208, 63], [208, 80], [0, 80]], 0.6); p.ret('#7a7488', 146, 40, 18, 27, 0.5); p.ret('#8f889c', 164, 48, 13, 18, 0.5); p.poli('#b3445a', [[143, 40], [155, 25], [167, 40]], 0.5); p.ret('#1c1830', 151, 52, 7, 15, 0.5);
    [[14, 40], [24, 26], [34, 46], [118, 34], [128, 44], [196, 28]].forEach(([x, y], i) => p.risco(i % 2 ? '#3fae4a' : '#6fd05a', [[x, 68], [x - 4, (68 + y * 2) / 3], [x + 4, (68 + y) / 2], [x, y]], 4, 0.7)); for (const [x, r] of [[56, 7], [66, 9], [77, 6]]) p.circ('#ef5f9a', x, 66 - r, r, 0.7);
    for (const [x, y, k, c, f] of [[44, 24, 1, '#ff8a1f', '#fff3d6'], [92, 42, -1, '#ffd23f', '#e8641c'], [112, 16, 1, '#f04a5a', '#ffd0d8'], [180, 20, -1, '#ff8a1f', '#fff3d6'], [70, 12, -1, '#e9f6ff', '#7ab8e0']]) { p.poli(f, [[x - 8 * k, y], [x - 19 * k, y - 8], [x - 19 * k, y + 8]], 1); p.circ(c, x, y, 11, 1, 6); p.ret(f, x - 1, y - 6, 3, 12, 1); p.circ('#14181c', x + 7 * k, y - 1, 1.6, 0); }
    for (let i = 0; i < 9; i++) p.circ('#dff6ff', 138 + (i * 7) % 11, 60 - i * 6, 1.4 + i % 2, 1);
  }],
  trofeus: [104, 176, p => {
    p.ret('#3a2114', 0, 0, 104, 176); for (let j = 0; j < 4; j++) { const y = 7 + j * 42; p.ret('#24130b', 6, y, 92, 36, 0.12); p.ret('#ffe2a4', 6, y, 92, 3, 1); p.ret('#80502e', 3, y + 36, 98, 5, 0.1);
      for (let i = 0; i < 3; i++) { const x = 22 + i * 30, b = y + 36, h = 24 + (i * 7 + j * 5) % 9, c = ['#f4c430', '#dfe3e8', '#e8a428'][(i + j) % 3], e = ['#a8761a', '#8d949c', '#9c6614'][(i + j) % 3]; if ((i + j) % 4 === 3) { p.circ('#f4f2ea', x, b - 11, 10, 0.5); p.poli('#16181c', [[x, b - 16], [x + 5, b - 12], [x + 3, b - 6], [x - 3, b - 6], [x - 5, b - 12]], 0.3); continue; } p.ret('#1a0f0a', x - 8, b - 5, 16, 5, 0.1); p.ret(e, x - 2, b - 13, 4, 9, 0.4); p.arco(e, x - 9, b - h + 6, 4, 0, 7, 2, 0.4); p.arco(e, x + 9, b - h + 6, 4, 0, 7, 2, 0.4); p.poli(c, [[x - 9, b - h], [x + 9, b - h], [x + 5, b - 14], [x - 5, b - 14]], 0.5); p.ret('#fffbe2', x - 5, b - h + 2, 3, h - 18, 0.8); } }
  }],
  tenis: [104, 176, p => {
    p.ret('#6e4a2c', 0, 0, 104, 176); for (let j = 0; j < 6; j++) { const y = 4 + j * 29; p.ret('#2c1a10', 5, y, 94, 24, 0.05); for (let i = 0; i < 2; i++) { const x = 9 + i * 46, b = y + 24, [c, f] = [['#e23a2e', '#ffffff'], ['#f4f2ea', '#1f6fd0'], ['#1c1d20', '#c8ff3a'], ['#ffd23f', '#14213d'], ['#ff5fb0', '#ffffff'], ['#28a0b8', '#ffe15a']][(i * 5 + j * 2) % 6]; p.poli(c, [[x, b - 5], [x + 1, b - 18], [x + 12, b - 19], [x + 19, b - 12], [x + 36, b - 9], [x + 39, b - 5]], 0.1); p.ret('#fdfdf8', x - 1, b - 6, 41, 5, 0.2); p.risco(f, [[x + 6, b - 8], [x + 17, b - 11], [x + 27, b - 8]], 2.6, 0.1); p.ret(f, x + 1, b - 17, 9, 3, 0.1); } }
  }],
  sinuca: [192, 108, p => {
    p.ret('#5a2f18', 0, 0, 192, 108); p.ret('#7a4424', 3, 3, 186, 102); p.ret('#0f5a34', 12, 12, 168, 84); p.ret('#1f8a52', 16, 16, 160, 76); p.risco('#48a878', [[56, 17], [56, 91]], 1.2); p.arco('#48a878', 56, 54, 13, 1.57, 4.71, 1.2);
    for (const x of [14, 96, 178]) for (const y of [14, 94]) { p.circ('#c9a23a', x, y, 7.5); p.circ('#0a0a0b', x, y, 6); }
    const bola = (x, y, c) => { p.circ('#0d4a2a', x + 1.4, y + 1.4, 4.2); p.circ(c, x, y, 4); p.circ('#ffffff', x - 1.2, y - 1.2, 1.1); }; ['#f4c430', '#1f5fd0', '#e03a2a', '#7a2fa0', '#e8762c', '#16181c', '#1f8a4c', '#8a1420', '#f4c430', '#e03a2a'].forEach((c, k) => { const r = Math.floor((Math.sqrt(8 * k + 1) - 1) / 2), i = k - r * (r + 1) / 2; bola(124 + r * 7.4, 54 + (i - r / 2) * 8.4, c); }); bola(58, 48, '#fbfaf4'); bola(84, 78, '#1f5fd0');
  }],
  gabinete: [224, 62, p => {
    p.ret('#8a867c', 0, 0, 224, 62); for (let i = 0; i < 6; i++) { const x = 2 + i * 37; p.ret('#efeae0', x, 2, 35, 58); p.ret('#d8d2c4', x + 3, 5, 29, 52); p.ret('#efeae0', x + 4, 6, 28, 51); if (i === 1 || i === 4) { for (const y of [21, 38]) p.ret('#b9b2a2', x + 1, y, 33, 2); for (const y of [12, 29, 48]) p.ret('#c9a23a', x + 11, y, 13, 3); } else p.ret('#c9a23a', i % 2 ? x + 5 : x + 27, 14, 3, 16); } p.ret('#3a3630', 0, 56, 224, 6);
  }],
  mesaPosta: [160, 80, p => {
    for (let k = 0; k < 8; k++) p.ret(k % 2 ? '#7a4a2a' : '#83512f', 0, k * 10, 160, 10); p.ret('#efe6d2', 0, 28, 160, 24); p.ret('#c8452f', 0, 30, 160, 2); p.ret('#c8452f', 0, 48, 160, 2);
    for (const x of [42, 118]) for (const y of [15, 65]) { p.circ('#5a3418', x + 1, y + 1, 12); p.circ('#f7f4ea', x, y, 12); p.circ('#dcd6c6', x, y, 8.4); p.circ('#f7f4ea', x, y, 7.6); p.circ((x + y) % 4 > 1 ? '#c9822f' : '#e8c06a', x, y, 5, 0, 3.6); for (const d of [-16, 15]) p.ret('#d9dde0', x + d, y - 8, 2, 17); p.circ('#2f6da8', x + 22, y - (y - 40) * 0.3, 4.4); p.circ('#3a1c0c', x + 22, y - (y - 40) * 0.3, 3); }
    p.circ('#a0703c', 80, 40, 14, 0, 9); for (const [x, y] of [[73, 38], [81, 36], [87, 41], [78, 43]]) p.circ('#e0a050', x, y, 5, 0, 3.6);
  }],
  ferramentas: [160, 96, p => {
    p.ret('#b08a5a', 0, 0, 160, 96); p.ret('#8a6638', 0, 0, 160, 3); p.ret('#8a6638', 0, 93, 160, 3); for (let i = 0; i < 15; i++) for (let j = 0; j < 8; j++) p.circ('#8a6638', 10 + i * 10, 12 + j * 10.5, 1.3); const M = '#3a4046', C = '#b9c0c4';
    p.ret('#c8321f', 14, 26, 6, 50); p.ret(M, 6, 16, 23, 12); p.poli(M, [[29, 16], [36, 20], [29, 26]]); p.risco(C, [[50, 18], [50, 76]], 7); p.arco(C, 50, 15, 7, 2.2, 7.2, 5); p.arco(C, 50, 80, 6, 0, 7, 5); p.poli(C, [[66, 20], [120, 26], [120, 34], [66, 42]]); for (let k = 0; k < 9; k++) p.poli('#b08a5a', [[66 + k * 6, 42 - k * 0.9], [72 + k * 6, 41 - k * 0.9], [69 + k * 6, 37 - k * 0.9]]); p.ret('#f0b400', 118, 22, 20, 17); p.ret('#b08a5a', 123, 27, 10, 7);
    for (const [x, c] of [[70, '#e0a83a'], [84, '#2f6da8'], [98, '#c8321f']]) { p.ret(c, x, 54, 7, 15); p.ret(C, x + 2, 69, 3, 19); } p.arco('#1c1d20', 136, 66, 17, 0, 7, 6); p.risco('#c8321f', [[136, 49], [142, 40]], 5);
  }],
  capacho: [120, 70, p => { p.ret('#6e4a2a', 0, 0, 120, 70); for (let i = 0; i < 40; i++) p.ret(i % 2 ? '#7c5632' : '#5f3f22', (i * 47) % 120, (i * 29) % 70, 9, 2); p.risco('#20160e', [[5, 5], [115, 5], [115, 65], [5, 65], [5, 5]], 3); p.letra('LAR', 34, 20, 21, '#20160e', { max: 48 }); p.letra('DOCE LAR', 60, 51, 23, '#20160e', { max: 100 }); p.poli('#c8321f', [[72, 21], [87, 8], [102, 21]]); p.ret('#c8321f', 76, 21, 22, 11); p.ret('#20160e', 84, 24, 6, 8); }],
  flamula: [72, 104, p => { p.ret('#5a3d12', 0, 0, 72, 104); p.ret('#e9dfc8', 5, 5, 62, 94); p.poli('#1f8a4c', [[13, 14], [59, 14], [36, 92]]); p.poli('#fdf6e3', [[22, 14], [50, 14], [36, 62]]); p.ret('#c9a23a', 11, 11, 50, 4); p.circ('#c2261c', 36, 31, 13); p.letra('V', 36, 31, 20, '#ffffff'); for (const x of [26, 36, 46]) p.poli('#ffd23f', [[x, 16], [x + 2.5, 19], [x, 22], [x - 2.5, 19]]); }],
  parede10h: [56, 56, p => { p.ret('#c8321f', 0, 0, 56, 56); p.ret('#fdfaf0', 5, 5, 46, 46); for (let i = 0; i < 12; i++) p.circ('#1c1d20', 28 + 19 * Math.sin(i * 0.5236), 28 - 19 * Math.cos(i * 0.5236), i % 3 ? 1.2 : 2.4); p.risco('#1c1d20', [[28, 28], [19, 21]], 3.4); p.risco('#1c1d20', [[28, 28], [37, 13]], 2.2); p.circ('#c8321f', 28, 28, 2.6); }],
  // portas: cinza (a tinta do vértice colore); alfa = fica com a cor dela
  dMadeira: [96, 192, p => { p.ret('#8a8a8a', 0, 0, 96, 192); p.ret('#aaaaaa', 5, 4, 86, 188); for (const [x, y, w, h] of [[14, 14, 30, 46], [52, 14, 30, 46], [14, 72, 30, 46], [52, 72, 30, 46], [14, 130, 68, 50]]) { p.ret('#7d7d7d', x, y, w, h); p.ret('#b4b4b4', x + 4, y + 4, w - 7, h - 7); } p.circ('#c9a23a', 84, 104, 4, 1); }],
  dFerro: [96, 192, p => { p.ret('#777777', 0, 0, 96, 192); p.ret('#a2a2a2', 5, 4, 86, 188); p.ret('#1d272e', 14, 14, 68, 82, 1); p.poli('#33434e', [[22, 96], [48, 14], [66, 14], [40, 96]], 1); for (let i = 0; i < 5; i++) p.ret('#8d8d8d', 20 + i * 13, 12, 4, 86); for (let i = 0; i < 4; i++) p.ret('#8d8d8d', 14, 28 + i * 18, 68, 3); p.ret('#8c8c8c', 14, 110, 68, 70); p.ret('#b0b0b0', 18, 114, 60, 62); p.circ('#e0e0e0', 82, 104, 4, 1); }],
  dGrade: [96, 192, p => { p.ret('#12100e', 0, 0, 96, 192, 1); p.ret('#7a7a7a', 0, 0, 96, 5); p.ret('#7a7a7a', 0, 0, 5, 192); p.ret('#7a7a7a', 91, 0, 5, 192); for (let i = 1; i < 8; i++) p.ret('#9d9d9d', 4 + i * 11, 4, 4, 188); for (const y of [40, 96, 150]) p.ret('#9d9d9d', 4, y, 88, 5); for (let i = 0; i < 3; i++) p.arco('#9d9d9d', 22 + i * 26, 68, 9, 0, 7, 3); }],
  dEnrolar: [256, 208, p => { p.ret('#5f5f5f', 0, 0, 256, 208); p.ret('#8f8f8f', 6, 18, 244, 190); for (let k = 0; k < 24; k++) { p.ret('#b0b0b0', 6, 20 + k * 8, 244, 4); p.ret('#757575', 6, 26 + k * 8, 244, 2); } p.ret('#4a4a4a', 0, 0, 256, 18); p.ret('#c9c9c9', 118, 196, 20, 7, 1); }],
  dGaragem: [256, 192, p => { p.ret('#6a6a6a', 0, 0, 256, 192); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { p.ret('#8b8b8b', 5 + i * 63, 5 + j * 47, 58, 42); p.ret('#a8a8a8', 9 + i * 63, 9 + j * 47, 50, 34); } }],
  dTabua: [96, 192, p => { p.ret('#5a5a5a', 0, 0, 96, 192); for (let i = 0; i < 6; i++) p.ret(['#8f8f8f', '#a6a6a6', '#7d7d7d'][i % 3], 3 + i * 15.4, 3, 13, 189); p.ret('#6f6f6f', 3, 34, 90, 11); p.ret('#6f6f6f', 3, 146, 90, 11); p.poli('#6f6f6f', [[8, 146], [20, 146], [88, 45], [76, 45]]); p.circ('#2a2a2a', 82, 100, 4, 1); }],
  jPorta: [160, 192, p => { p.ret('#e6e8e8', 0, 0, 160, 192, 1); vidro(p, 8, 8, 68, 178); vidro(p, 84, 8, 68, 178); cortina(p, '#d8d2c2', '#b3ac9a', 8, 8, 30, 178); }],
  jVidraca: [192, 176, p => { p.ret('#1c1f22', 0, 0, 192, 176); for (const [x, w] of [[6, 88], [98, 88]]) { p.ret('#26323a', x, 6, w, 164, 0.9); p.poli('#3d4f5b', [[x + w * 0.05, 170], [x + w * 0.62, 6], [x + w * 0.95, 6], [x + w * 0.38, 170]], 1); p.poli('#31414b', [[x, 120], [x + w * 0.3, 6], [x + w * 0.42, 6], [x, 160]], 0.95); } cortina(p, '#e9e2d2', '#cfc5b0', 6, 6, 26, 164); cortina(p, '#e9e2d2', '#cfc5b0', 160, 6, 26, 164); p.ret('#1c1f22', 0, 168, 192, 8); }],
  // painel do guarda-corpo da mansão: vidro fumê, corrimão em cima e a calha de luz embaixo
  guarda: [128, 80, p => { p.ret('#1f2a30', 0, 0, 128, 80, 0.2); p.ret('#38525e', 3, 9, 122, 62, 0.55); p.poli('#5b8190', [[14, 71], [52, 9], [84, 9], [46, 71]], 0.6); p.poli('#4a6b79', [[60, 71], [98, 9], [108, 9], [70, 71]], 0.55); p.ret('#c3cace', 0, 0, 128, 7); p.ret('#8b9398', 0, 7, 128, 2); p.ret('#2b2f33', 0, 71, 128, 9); p.ret('#d9f6ff', 4, 71, 120, 3, 1); }],
  heliponto: [192, 192, p => { p.ret('#f2c21f', 0, 0, 192, 192, 0); p.arco('#f2c21f', 96, 96, 84, 0, 7, 11, 0.95); p.ret('#f4f1e6', 56, 46, 20, 100, 0.95); p.ret('#f4f1e6', 116, 46, 20, 100, 0.95); p.ret('#f4f1e6', 56, 86, 80, 20, 0.95); for (const a of [0.785, 2.356, 3.927, 5.498]) p.circ('#d8392b', 96 + 84 * Math.cos(a), 96 + 84 * Math.sin(a), 8, 1); }],
  // loja aberta: o que se vê da porta, com o aço enrolado em cima
  vLAN: vitrine('#151b40', p => { for (let j = 0; j < 2; j++) { for (let i = 0; i < 3; i++) { const x = 14 + i * 46, y = 24 + j * 56; p.ret('#0a0c16', x, y, 40, 27); p.ret(['#38d0e8', '#58f07a', '#ff5a8a', '#ffd23f', '#7a5cff', '#38d0e8'][i + j * 3], x + 3, y + 3, 34, 20, 1); p.ret('#f2fbff', x + 6, y + 7, 14, 3, 1); p.ret('#0a0c16', x + 17, y + 27, 6, 5); } p.ret('#5a3a2a', 6, 56 + j * 56, 148, 5, 0.2); } for (let i = 0; i < 3; i++) p.ret('#23253a', 22 + i * 46, 118, 24, 22, 0.1); }),
  vACAI: vitrine('#6a3398', p => { p.ret('#1d1030', 14, 22, 62, 46, 0.2); p.letra('AÇAÍ', 45, 33, 14, '#ffd98a', { l: 0.8, max: 54 }); for (let i = 0; i < 3; i++) { p.ret('#f7e6ff', 20, 44 + i * 8, 34 - i * 6, 3, 0.7); p.ret('#ffd98a', 62, 44 + i * 8, 8, 3, 0.7); } p.ret('#e8e2d4', 92, 40, 24, 40, 0.6); p.ret('#6a2a8a', 95, 52, 18, 26, 0.6); p.ret('#2a2a30', 90, 78, 28, 10); p.ret('#f4e9d8', 6, 88, 148, 52, 0.6); p.ret('#2f8f5a', 6, 88, 148, 7, 0.6); for (let i = 0; i < 3; i++) { const x = 32 + i * 48; p.circ('#3a1650', x, 84, 17, 0.6, 9); p.ret('#f7f3e6', x - 14, 84, 28, 11, 0.6); p.circ('#f4d23a', x - 6, 80, 5, 0.7, 3); p.circ('#d8392b', x + 6, 80, 4, 0.7); } }),
  vSALAO: vitrine('#f2b3cd', p => { for (const x of [16, 88]) { p.ret('#b93d78', x, 22, 56, 60, 0.4); p.ret('#7fa3b0', x + 5, 27, 46, 50, 0.4); p.poli('#a5c3cd', [[x + 12, 77], [x + 30, 27], [x + 38, 27], [x + 20, 77]], 0.45); p.poli('#7a2f6a', [[x + 13, 77], [x + 18, 66], [x + 38, 66], [x + 43, 77]], 0.4); p.circ('#2a1510', x + 28, 51, 13, 0.3, 14); p.circ('#8f5a3c', x + 28, 55, 7, 0.45, 9); for (let k = 0; k < 4; k++) p.circ('#fff6d8', x + 7 + k * 14, 25, 3.4, 1); p.ret('#2a2a30', x + 14, 92, 28, 26, 0.2); p.ret('#c2185b', x + 10, 110, 36, 12, 0.3); p.ret('#8d9396', x + 25, 122, 6, 14, 0.2); } p.ret('#f7efe2', 6, 82, 148, 6, 0.6); for (let i = 0; i < 9; i++) p.ret(['#7a4a9a', '#f0c030', '#2f8f5a'][i % 3], 14 + i * 16, 72, 6, 10, 0.5); }),
  vDEPOSITO: vitrine('#d8c08a', p => { for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { const x = 10 + i * 33, y = 28 + j * 28, c = ['#f0b400', '#c8321f', '#2f6da8'][(i + j * 2) % 3]; p.ret(c, x, y, 31, 26, 0.5); p.ret('#1d120a', x + 4, y + 8, 23, 8, 0.2); for (let k = 0; k < 4; k++) p.ret('#5a3a18', x + 5 + k * 6, y - 3, 3, 6, 0.4); } p.ret('#e4e6e4', 112, 26, 40, 112, 0.6); p.ret('#8fd3ea', 116, 34, 32, 76, 1); for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) p.ret(['#7a4a1c', '#2f7a3a', '#c8a02c'][(i + j) % 3], 118 + i * 8, 40 + j * 24, 5, 18, 0.6); p.letra('GELADA', 132, 122, 10, '#b3261e', { max: 34 }); }),
  vGAS: vitrine('#cfdfe8', p => { for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) { const x = 24 + i * 28, y = 54 + j * 50; p.circ('#2f6ea6', x, y, 12, 0.4, 10); p.ret('#2f6ea6', x - 12, y, 24, 26, 0.4); p.ret('#25577f', x - 12, y + 10, 24, 3, 0.4); p.ret('#9aa0a4', x - 6, y - 16, 12, 8, 0.4); } for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) { const x = 112 + i * 24, y = 34 + j * 36; p.ret('#7cc8e6', x - 10, y, 20, 28, 0.8); p.circ('#a8dff2', x, y, 10, 0.8, 5); p.ret('#1f5fa8', x - 4, y - 8, 8, 5, 0.5); } }),
  vMERCADO: vitrine('#efd595', p => { for (let j = 0; j < 2; j++) { for (let i = 0; i < 13; i++) p.ret(['#c8321f', '#1f5fa8', '#f3a712', '#2f8f5b', '#f4f0e2', '#7c3f86'][(i * 5 + j * 2) % 6], 10 + i * 11, 26 + j * 26, 9, 16, 0.6); p.ret('#7a5230', 6, 42 + j * 26, 148, 4, 0.3); } for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) { const x = 8 + i * 49, y = 82 + j * 30, c = ['#f08a24', '#c8321f', '#6fae48', '#f2c21f', '#5c8a3a', '#d86a4a'][i + j * 3]; for (let k = 0; k < 7; k++) p.circ(c, x + 6 + k * 5.6, y + 4 + (k % 2) * 3, 5, 0.6); p.ret('#a0703c', x, y + 9, 45, 16, 0.3); p.ret('#7d5428', x, y + 16, 45, 2, 0.3); p.ret('#fff6dc', x + 14, y + 11, 17, 9, 0.6); } }),
  vBARBEARIA: vitrine('#e2e9ee', p => { p.ret('#5a3a24', 40, 24, 82, 56, 0.3); p.ret('#7f9fab', 45, 29, 72, 46, 0.4); p.poli('#a5c0ca', [[52, 75], [74, 29], [86, 29], [64, 75]], 0.45); p.poli('#e8e4d8', [[70, 75], [75, 66], [101, 66], [106, 75]], 0.4); p.circ('#1c120d', 88, 49, 9, 0.3, 9); p.circ('#a06a48', 88, 55, 8, 0.45, 10); p.ret('#5a3a24', 34, 80, 94, 7, 0.3); for (let i = 0; i < 6; i++) p.ret(['#2f6da8', '#f4f0e2', '#c8321f'][i % 3], 44 + i * 12, 69, 6, 11, 0.5); for (let k = 0; k < 6; k++) p.poli(k % 2 ? '#2f62d8' : '#e03a3a', [[12, 34 + k * 12], [26, 26 + k * 12], [26, 36 + k * 12], [12, 44 + k * 12]], 1); p.ret('#a8202c', 62, 86, 38, 26, 0.3); p.ret('#8a1420', 58, 104, 46, 14, 0.3); p.ret('#9aa0a4', 78, 118, 6, 16, 0.3); for (let i = 0; i < 9; i++) p.ret(i % 2 ? '#20242c' : '#dfe3e6', 6 + i * 16.5, 134, 16.5, 6, 0.3); }),
  vBAILE: vitrine('#1c1034', p => { for (let i = 0; i < 6; i++) p.poli(['#ff3bd0', '#19e0ff', '#ffb82e'][i % 3], [[80, 20], [6 + i * 28, 140], [14 + i * 28, 140]], 0.6); for (const x of [10, 112]) { p.ret('#0a0a0e', x, 62, 38, 76, 0.1); for (const [y, r] of [[80, 11], [114, 16]]) { p.circ('#3a3a44', x + 19, y, r, 0.2); p.circ('#ff3bd0', x + 19, y, r * 0.3, 1); } } p.circ('#dfe9f2', 80, 36, 14, 1); for (let i = 0; i < 4; i++) p.risco('#7a8aa0', [[67, 28 + i * 6], [93, 28 + i * 6]], 1, 0.5); p.risco('#7a8aa0', [[80, 14], [80, 22]], 2, 0.4); p.ret('#0a0a0e', 52, 104, 56, 34, 0.2); p.ret('#19e0ff', 56, 110, 48, 4, 1); }),
  vPADARIA: vitrine('#f0d9a8', p => { p.ret('#5a3418', 14, 20, 60, 14, 0.4); p.letra('PÃO QUENTE', 44, 27, 11, '#ffe6b0', { l: 0.9, max: 54 }); for (let j = 0; j < 3; j++) { for (let i = 0; i < 9; i++) if ((i * 3 + j) % 7) p.circ(['#c9822f', '#e0a050', '#b06a22'][(i + j) % 3], 18 + i * 15.5, 47 + j * 17, 6.6, 0.6, 4.4); p.ret('#7a5230', 8, 52 + j * 17, 144, 3.5, 0.3); } p.ret('#7a3f1c', 6, 104, 148, 36, 0.3); p.ret('#fff3d0', 10, 94, 140, 14, 0.9); for (let i = 0; i < 9; i++) p.circ(['#f2b8d8', '#8a4a22', '#f4e285'][i % 3], 18 + i * 15, 102, 5, 0.7, 3.4); }),
  vPASTEL: vitrine('#f4c86a', p => { p.ret('#1d2a24', 12, 22, 58, 48, 0.25); for (let i = 0; i < 5; i++) { p.ret('#eef2e6', 17, 28 + i * 8, 30 - (i % 3) * 5, 3, 0.7); p.ret('#ffd98a', 56, 28 + i * 8, 9, 3, 0.7); } p.ret('#b9c0c4', 84, 40, 60, 30, 0.5); p.ret('#5a5f63', 88, 44, 52, 9, 0.2); for (let i = 0; i < 4; i++) p.poli('#d8902c', [[90 + i * 13, 52], [101 + i * 13, 52], [95 + i * 13, 43]], 0.7); p.ret('#1f7a4a', 6, 86, 148, 54, 0.35); p.ret('#e8e2d4', 6, 80, 148, 8, 0.8); for (const [x, c] of [[24, '#c8321f'], [34, '#f0b400'], [120, '#6a9a3a'], [131, '#6a9a3a'], [142, '#6a9a3a']]) p.ret(c, x, 68, 6, 13, 0.6); p.letra('PASTEL 5', 80, 112, 22, '#ffe14a', { l: 0.8, max: 130 }); }),
  vCONSERTO: vitrine('#dce4ec', p => { for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) { const x = 12 + i * 15.6, y = 22 + j * 21; p.ret('#15181d', x, y, 10.5, 17, 0.2); p.ret(['#38d0e8', '#ff5a8a', '#58f07a', '#ffd23f', '#7a5cff'][(i * 3 + j) % 5], x + 1.5, y + 2, 7.5, 12, 1); } p.ret('#1c2b52', 6, 100, 148, 40, 0.3); p.ret('#f4f7fa', 6, 92, 148, 9, 0.9); p.ret('#f2c21f', 104, 74, 4, 18, 0.5); p.poli('#f2c21f', [[96, 76], [116, 76], [111, 68], [101, 68]], 1); p.ret('#2a2d31', 30, 82, 26, 10, 0.4); p.letra('CHIP · PELÍCULA', 80, 120, 14, '#38d0e8', { l: 0.9, max: 130 }); }),
  vBAZAR: vitrine('#ead6e8', p => { for (let j = 0; j < 2; j++) { p.ret('#6d7174', 10, 26 + j * 54, 140, 3, 0.4); for (let i = 0; i < 9; i++) { const x = 13 + i * 15.4, y = 29 + j * 54, a = 30 + (i * 7 + j * 5) % 14; p.poli(['#c8321f', '#2f6da8', '#f0c030', '#3f8a5a', '#e0559a', '#f4f0e2', '#7a4a9a'][(i * 3 + j * 2) % 7], [[x + 3, y], [x + 10, y], [x + 14, y + a], [x - 1, y + a]], 0.6); } } p.ret('#8a3f8f', 6, 130, 148, 10, 0.3); }),
  // a barraca do baile: balcão, chapa e o quadro de preço
  barraca: [192, 128, p => { p.ret('#5a2f1c', 0, 0, 192, 128); p.ret('#f2c77a', 8, 26, 176, 52, 1); p.letra('CHURRASQUINHO DA TIA', 96, 13, 15, '#fff1c4', { l: 0.9, max: 178 }); p.ret('#1d2a24', 14, 32, 44, 34, 0.2); for (let i = 0; i < 4; i++) { p.ret('#eef2e6', 18, 37 + i * 7, 20 - (i % 2) * 5, 2.5, 0.6); p.ret('#ffd98a', 46, 37 + i * 7, 8, 2.5, 0.6); } p.ret('#3a3d40', 70, 60, 60, 14, 0.2); for (let i = 0; i < 6; i++) { p.risco('#8a5a2a', [[76 + i * 9, 44], [76 + i * 9, 62]], 1.6, 0.5); p.ret('#8a3a1c', 73 + i * 9, 46, 6, 12, 0.6); } p.ret('#ff7a2a', 74, 66, 52, 3, 1); for (let i = 0; i < 4; i++) p.ret(['#c8321f', '#f0c030', '#2f8f5a', '#f4f0e2'][i], 140 + i * 10, 52, 7, 22, 0.6); p.ret('#c8b48a', 0, 78, 192, 9, 0.3); for (let i = 0; i < 12; i++) p.ret(i % 2 ? '#f4efe2' : '#c8321f', i * 16, 87, 16, 41, 0.1); }],
};
for (const k in JANELAS) ARTE[k] = [128, 112, JANELAS[k]];
/* as janelas de fachada, na ordem em que o desenho as sorteia */
export const JANELAS_COMUNS = Object.keys(JANELAS);

/* ---------------- o arranjo: prateleiras, da peça mais alta à mais baixa ---------------- */
const LARG = 2048, FOLGA = 6;
let feito = null;
export function arranjo() {
  if (feito) return feito;
  const nomes = Object.keys(ARTE).sort((a, b) => ARTE[b][1] - ARTE[a][1] || ARTE[b][0] - ARTE[a][0]), pecas = {}, linhas = [];
  let alto = 0;
  for (const n of nomes) {
    const w = ARTE[n][0] + FOLGA, h = ARTE[n][1] + FOLGA;
    let l = linhas.find(q => q.x + w <= LARG && q.h >= h);
    if (!l) { l = { x: 0, y: alto, h }; alto += h; linhas.push(l); }
    pecas[n] = { x: l.x + FOLGA / 2, y: l.y + FOLGA / 2, w: ARTE[n][0], h: ARTE[n][1] };
    l.x += w;
  }
  return (feito = { L: LARG, A: Math.ceil(alto / 64) * 64, pecas });
}
/* [u0, v0, u1, v1] da peça, 1 px para dentro: a borda não mistura com a vizinha */
export function uvDaArte(nome) {
  const { L, A, pecas } = arranjo(), q = pecas[nome];
  return [(q.x + 1) / L, 1 - (q.y + q.h - 1) / A, (q.x + q.w - 1) / L, 1 - (q.y + 1) / A];
}

export const proporcao = nome => { const q = arranjo().pecas[nome]; return [q.w, q.h]; };

/* `escala` 0,5 no celular: um quarto da memória. Devolve { tex, pinta }, como `pilhaDePeles` */
export function atlasDaFavela(THREE, escala = 1) {
  const { L, A } = arranjo(), t = new THREE.DataTexture(null, L * escala, A * escala, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8;
  return { tex: t, pinta: pintaAtlas(escala) };
}
export function* pintaAtlas(escala) {
  const { L, A, pecas } = arranjo(), W = L * escala, H = A * escala;
  const tela = () => { const c = globalThis.document ? document.createElement('canvas') : new OffscreenCanvas(W, H); c.width = W; c.height = H; return c.getContext('2d', { willReadFrequently: true }); };
  const cor = tela(); cor.getImageData(0, 0, 1, 1); yield;
  const luz = tela(), p = pincel(cor, luz);
  luz.fillStyle = '#000'; luz.fillRect(0, 0, W, H);
  let area = 0;
  for (const n in pecas) {
    const q = pecas[n];
    for (const g of [cor, luz]) {
      g.setTransform(escala, 0, 0, escala, q.x * escala, q.y * escala);
      g.save(); g.beginPath(); g.rect(-FOLGA / 2, -FOLGA / 2, q.w + FOLGA, q.h + FOLGA); g.clip();
    }
    ARTE[n][2](p);
    for (const g of [cor, luz]) g.restore();
    if ((area += q.w * q.h) > 130000) { area = 0; cor.getImageData(0, 0, 1, 1); luz.getImageData(0, 0, 1, 1); yield; }          // ler um pixel obriga a tela a pintar já o que recebeu: senão tudo cai na última leitura
  }
  // um pixel por vez, em 32 bits: RGB de uma tela, o vermelho da outra no alfa; a textura começa embaixo
  const D = new Uint32Array(W * H), T = 256;
  for (let y0 = 0; y0 < H; y0 += T) {
    yield;
    const h = Math.min(T, H - y0), [a, b] = [cor, luz].map(g => new Uint32Array(g.getImageData(0, y0, W, h).data.buffer));
    for (let y = 0; y < h; y++) for (let i = y * W, para = (H - 1 - y0 - y) * W, fim = i + W; i < fim; i++, para++) D[para] = (a[i] & 0xffffff) | (b[i] << 24);
  }
  return new Uint8Array(D.buffer);
}
