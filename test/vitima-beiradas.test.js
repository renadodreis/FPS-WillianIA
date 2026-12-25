/* ================================================================
   O QUE A TELA DE QUEM ATIRA MOSTRA × O QUE A VÍTIMA ACEITA (online-7).

   A vítima (br-game.js, `youWereHit`) testava três pontos no eixo do corpo, a
   partir do pé + 1,5 m de quem atirou. Encostada numa quina, com o braço e a
   perna de fora, a tela do outro mostrava o número do dano e a vida não mexia.

   Pares sorteados no morro e na cidade, onde se chega a pé, a 4–35 m. Roda o
   tratador de verdade, recortado de br-game.js. ÂNCORA independente dele: a
   superfície do boneco DESENHADO (js/bonecoforma.js), na pose do jogo, vista do
   olho de quem atira (1,62 m; 1,04 agachado) contra as paredes da semente.
     recusa falsa: há corpo à vista dentro de uma esfera de acerto, e ela recusa;
     aceite falso: nada do boneco à vista (1 800 amostras), e ela aceita.

   Medido em 3 sementes, 40 000 sorteios cada, com o atirador em pé: recusa falsa
   4,5–5,4 % → 1,3–1,8 % no morro e 2,6–3,5 % → 0,4–0,8 % na cidade; com 5 % do
   corpo ou mais à vista, 2,1–3,0 % → 0,2–0,3 %. Aceite falso: 1 em 37 255, antes e
   depois. Reinjeções, cada uma vermelha: os números estão em cada caso.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./helpers/piso-node');
const { criarPasseio } = require('./helpers/a-pe');

const SEMENTE = 4163524149, RAIOS = [0.28, 0.42, 0.34];

describe('a vítima aceita o tiro que a tela de quem atira mostra, e só ele', () => {
  let T, F, geo, jogo, W, recebe, pares, semente;
  const estado = { vitima: null, atirador: null, arma: 'FUZIL', dano: 0 };

  before(async () => {
    T = await import('three');
    F = await import('../js/bonecoforma.js');
    geo = F.montarPecas();
    const src = fs.readFileSync(path.join(__dirname, '..', 'br-game.js'), 'utf8');
    const trecho = (de, ate) => { const i = src.indexOf(de), f = src.indexOf(ate, i); assert.ok(i > 0 && f > i, `br-game.js mudou: ${de}`); return src.slice(i, f); };
    jogo = new Function('MP', `${trecho('const AGACHA = (() =>', '/* silhueta da arma remota por classe.')}; return { AGACHA, poseAgachado, esferasDoCorpo };`)({ criarBonecos: F });

    W = await H.mundoComPisos(SEMENTE);
    const paredes = (await H.importar('paredes.js')).criarConsultaParedes(W.S.walls), HH = W.t.heightAt;
    /* parede e relevo, como o `rayBlockedAt` do jogo; obstáculo e veículo ficam fora dos dois lados da comparação */
    const rayBlockedAt = (o, d, L) => { let m = Math.min(L, paredes.raio(o, d, L)); for (let k = 0.5; k < m; k += 0.5) if (HH(o.x + d.x * k, o.z + d.z * k) > o.y + d.y * k) m = k; return m; };
    semente = rayBlockedAt; estado.cena = rayBlockedAt;
    const jogador = { pos: new T.Vector3(), crouchT: 0, dead: false };
    let trata = null;
    new Function('socket', 'MP', 'G', 'VEI', 'remotes', 'Diag', 'AGACHA', 'esferasDoCorpo', 'localWeaponCode', 'remoteBlast', '_bv', '_bp', trecho('const ALTO_DA_CABECA', "socket.on('playerKilled'"))(
      { on: (ev, f) => { trata = f; } }, { player: jogador, rayBlockedAt: (o, d, L) => estado.cena(o, d, L), playerDamage: () => { estado.dano++; } }, { yawDaVista: () => estado.vitima.yaw }, { meu: () => null },
      { get: () => estado.atirador }, { hitOk: 0, hitTampado: 0 }, jogo.AGACHA, jogo.esferasDoCorpo, () => estado.vitima.classe, () => {}, new T.Vector3(), new T.Vector3());
    /* o tiro de A em B: a vítima perdeu vida? */
    recebe = (A, agachadoA, B, weapon = 'FUZIL', de = {}) => {
      estado.vitima = B; estado.atirador = { crouch: agachadoA, ...de }; estado.dano = 0;
      jogador.pos.set(...B.p); jogador.crouchT = B.crouch;
      trata({ fromPos: [A[0], A[1] + 1.5, A[2]], weapon, dmg: 20, shooterId: 'a' });
      return estado.dano > 0;
    };

    /* os pares, e o que se vê do olho */
    let s = 4321; const rng = () => ((s = Math.imul(s, 1664525) + 1013904223 >>> 0) >>> 7) / 33554432;
    const o = new T.Vector3(), d = new T.Vector3();
    const livre = (a, b) => { o.set(...a); const L = d.set(...b).sub(o).length(); return rayBlockedAt(o, d.multiplyScalar(1 / L), L) > L - 0.01; };
    const poses = []; for (const crouch of [0, 1]) for (const classe of ['FUZIL', 'FACA']) for (const sw of [0, 0.6]) poses.push({ crouch, classe, amostra: superficie({ crouch, classe, sw }, 170), densa: superficie({ crouch, classe, sw }, 1800) });
    pares = [];
    for (const [lugar, area, ini] of [['morro', { x0: 446, x1: 540, z0: -40, z1: 90 }, [452, 23]], ['cidade', { x0: -400, x1: -280, z0: 75, z1: 190 }, [-340, 152]]]) {
      const Q = criarPasseio({ t: W.t, paredes: W.S.walls, area, pulo: false }), e = Q.encher([[...ini, HH(...ini)]]), pts = [];
      while (pts.length < 3000) {
        const x = area.x0 + Math.round(rng() * (area.x1 - area.x0) * 4) / 4, z = area.z0 + Math.round(rng() * (area.z1 - area.z0) * 4) / 4, y0 = HH(x, z) + rng() * 14;
        if (e.tempo(x, z, y0, 0) === Infinity) continue;
        const y = W.t.groundAt(x, z, y0 + 0.3); if (!Q.bate(x, y, z)) pts.push([x, y, z]);
      }
      for (let n = 0; n < 3200;) {
        const A = pts[Math.floor(rng() * pts.length)], p = pts[Math.floor(rng() * pts.length)], longe = Math.hypot(p[0] - A[0], p[2] - A[2]); if (longe < 4 || longe > 35) continue;
        n++; const pose = poses[Math.floor(rng() * 8)], yaw = rng() * 6.283, agachadoA = rng() < 0.25 ? 1 : 0, olho = [A[0], A[1] + (agachadoA ? 1.04 : 1.62), A[2]], fx = -Math.sin(yaw), fz = -Math.cos(yaw);
        const vista = l => l.filter(q => livre(olho, [p[0] - fz * q.p[0] + fx * q.p[2], p[1] + q.p[1], p[2] + fx * q.p[0] + fz * q.p[2]]));
        const a = vista(pose.amostra), B = { p, yaw, classe: pose.classe, crouch: pose.crouch };
        pares.push({ lugar, A, agachadoA, B, acertavel: a.filter(q => q.alvo).length / pose.amostra.length, coberto: () => !a.length && !vista(pose.densa).length });
      }
    }
  });

  /* os triângulos do boneco desenhado (sem a arma), no referencial dele: [direita, altura, frente] */
  function triangulos({ crouch, classe, sw = 0 }) {
    const no = (pai, x, y, z) => { const q = new T.Object3D(); q.position.set(x, y, z); if (pai) pai.add(q); return q; };
    const Q = F.QUADRIL, g = no(null, 0, 0, 0), upper = no(g, 0, Q, 0), armR = no(upper, 0.38, 1.36 - Q, 0), weapon = no(armR, ...F.ARMA_NO_BRACO);
    const c = { g, legL: no(g, -0.15, Q, 0), legR: no(g, 0.15, Q, 0), upper, armL: no(upper, -0.38, 1.36 - Q, 0), armR, weapon, head: no(upper, 0, F.PESCOCO - Q, 0), muzzle: no(weapon, 0, 0, -0.9), chute: no(g, 0, 0, 0), classe };
    weapon.visible = classe !== 'FACA'; c.chute.visible = false;
    c.ossos = F.OSSOS.map(k => (['head', 'weapon', 'muzzle', 'chute'].includes(k) ? c[k].matrixWorld : new T.Matrix4()));
    jogo.poseAgachado(c, crouch, sw); c.armL.rotation.x = -sw * 0.8; armR.rotation.x = sw * 0.8;
    g.updateMatrixWorld(true); F.posar(c);
    const a = geo.attributes, ix = geo.index, fora = new Set(['weapon', 'muzzle', 'chute']), l = [];
    for (let t = 0; t < ix.count; t += 3) {
      if (fora.has(F.OSSOS[a.aPeca.getX(ix.getX(t))]) || a.aPeca.getZ(ix.getX(t))) continue;
      l.push([0, 1, 2].map(k => { const i = ix.getX(t + k); return new T.Vector3().fromBufferAttribute(a.position, i).applyMatrix4(c.ossos[a.aPeca.getX(i)]).multiply({ x: 1, y: 1, z: -1 }); }));
    }
    return l;
  }
  /* `quantas` amostras da superfície, as mais longe umas das outras, e se uma esfera de acerto as cobre */
  function superficie(pose, quantas) {
    const meios = triangulos(pose).map(([A, B, C]) => [(A.x + B.x + C.x) / 3, (A.y + B.y + C.y) / 3, (A.z + B.z + C.z) / 3]);
    const sel = [], d = meios.map(() => Infinity); let u = 0;
    while (sel.length < Math.min(quantas, meios.length)) { sel.push(meios[u]); let m = -1, prox = 0; for (let i = 0; i < meios.length; i++) { d[i] = Math.min(d[i], Math.hypot(...meios[i].map((v, k) => v - meios[u][k]))); if (d[i] > m) { m = d[i]; prox = i; } } u = prox; }
    const e = jogo.esferasDoCorpo(pose.crouch), E = [e.cabeca, e.tronco, e.pernas];
    return sel.map(p => ({ p, alvo: E.some((q, i) => Math.hypot(p[0], p[1] - q.y, p[2] - q.f) < RAIOS[i]) }));
  }
  const POSES = [0, 1].flatMap(crouch => ['FUZIL', 'FACA'].map(classe => ({ crouch, classe })));
  const comCena = (cena, f) => { estado.cena = cena; try { return f(); } finally { estado.cena = semente; } };

  /* o que garante que ninguém coberto leva tiro: o ponto é de dentro do boneco, e a reta livre até ele passa pela pele.
     Vermelho com as beiradas a 1,6 vez, com os lados trocados e com a pose de faca em quem está armado */
  it('cada ponto que a vítima confere está dentro do boneco desenhado', () => {
    const fora = []; let n = 0;
    for (const pose of POSES) {
      const tri = triangulos(pose), pontos = [], X = new T.Vector3();
      comCena((o, d, L) => { pontos.push(o.clone().addScaledVector(d, L)); return 0; }, () => recebe([0, 0, 9], 0, { ...pose, p: [0, 0, 0], yaw: 0 }));
      assert.ok(pontos.length >= 10, `só ${pontos.length} pontos conferidos`);
      for (const p of pontos) {      // soma dos ângulos sólidos: 1 volta por peça fechada que contém o ponto
        let volta = 0; const q = new T.Vector3(p.x, p.y, -p.z);
        for (const t of tri) { const [A, B, C] = t.map(v => v.clone().sub(q)), a = A.length(), b = B.length(), c = C.length(); volta += 2 * Math.atan2(A.dot(X.crossVectors(B, C)), a * b * c + A.dot(B) * c + B.dot(C) * a + C.dot(A) * b); }
        n++; if (Math.abs(volta) / (4 * Math.PI) < 0.5) fora.push(`${pose.classe}${pose.crouch ? ' agachado' : ''}: ${[q.x, q.y, q.z].map(v => v.toFixed(2)).join(' ')}`);
      }
    }
    assert.deepEqual(fora, [], `${n} pontos`);
  });

  /* um muro tapa o corpo todo menos uma faixa: quantos centímetros de corpo têm de aparecer para o tiro entrar?
     Era 35 de lado em média (41 no pior rumo) e 77 por baixo (97). Sem as beiradas, 26 e 40; sem as canelas, 76 e 97 por baixo */
  it('basta uma faixa estreita do corpo de fora, de qualquer lado e em qualquer rumo', () => {
    const faixa = { lado: [], pes: [] };
    for (const pose of POSES) {
      const S = superficie(pose, 1800).filter(q => q.alvo).map(q => q.p);
      for (let g = 0; g < 16; g++) {
        const yaw = g * Math.PI / 8, B = { ...pose, p: [0, 0, 0], yaw }, fx = -Math.sin(yaw), fz = -Math.cos(yaw), A = [0, 0, 10], olho = 1.62;
        /* no plano do muro, 50 cm à frente da vítima: por onde passa a reta do olho a cada amostra */
        const M = S.map(([l, h, av]) => { const x = -fz * l + fx * av, z = fx * l + fz * av, k = 9.5 / (10 - z); return [x * k, olho + (h - olho) * k]; });
        const mede = (eixo, sinal) => {
          const v = M.map(m => sinal * m[eixo]).sort((a, b) => b - a), ponta = v[0];
          for (let cm = 1; cm < 200; cm++) {
            const c = ponta - cm / 100, cena = (o, d, L) => { const k = (o.z - 0.5) / -d.z, q = sinal * (eixo ? o.y + d.y * k : o.x + d.x * k); return q < c ? k : L; };
            if (comCena(cena, () => recebe(A, 0, B))) return cm;
          }
          return 200;
        };
        faixa.lado.push(mede(0, 1), mede(0, -1)); faixa.pes.push(mede(1, -1));
      }
    }
    const media = l => l.reduce((a, b) => a + b, 0) / l.length;
    console.log(`  de lado: ${media(faixa.lado).toFixed(1)} cm em média, no pior rumo ${Math.max(...faixa.lado)}; por baixo do muro: ${media(faixa.pes).toFixed(1)} cm, no pior ${Math.max(...faixa.pes)}`);
    assert.ok(media(faixa.lado) <= 14 && Math.max(...faixa.lado) <= 30, `de lado: ${faixa.lado.join(' ')}`);
    assert.ok(Math.max(...faixa.pes) <= 25, `por baixo: ${faixa.pes.join(' ')}`);
  });

  /* com a folga de 15 cm do eixo também nas beiradas, o cotovelo rente à divisória levava o tiro */
  it('encostado numa divisória de 10 cm, em qualquer rumo, quem está do outro lado não acerta', () => {
    const furou = [];
    for (const pose of POSES) for (let g = 0; g < 32; g++) {
      const divisoria = (o, d, L) => { const k = (o.z - 0.52) / -d.z; return k > 0 && k < L ? k : L; };      // a face de lá; a de cá fica a 42 cm do eixo, o raio do corpo
      if (comCena(divisoria, () => recebe([0.3, 0, 6], 0, { ...pose, p: [0, 0, 0], yaw: g * Math.PI / 16 }))) furou.push(`${pose.classe} ${pose.crouch} rumo ${g}`);
    }
    assert.deepEqual(furou, []);
  });

  /* como era: 2,53 e 1,97 % com 5 % ou mais à vista; sem as beiradas, 1,90 e 1,15 % */
  for (const lugar of ['morro', 'cidade']) it(`${lugar}: com 5 % do corpo ou mais à vista, o tiro entra`, () => {
    const L = pares.filter(q => q.lugar === lugar), ve = L.filter(q => q.acertavel > 0), bem = ve.filter(q => q.acertavel >= 0.05), recusa = q => !recebe(q.A, q.agachadoA, q.B);
    const r = ve.filter(recusa), r5 = bem.filter(recusa), pc = (a, b) => 100 * a / b;
    console.log(`  [${lugar}] ${L.length} pares, ${ve.length} se veem: recusa ${r.length} (${pc(r.length, ve.length).toFixed(2)} %); com 5 % ou mais à vista, ${r5.length} de ${bem.length} (${pc(r5.length, bem.length).toFixed(2)} %)`);
    assert.ok(bem.length > 300, `só ${bem.length} pares se veem`);
    assert.ok(pc(r5.length, bem.length) <= 1, `recusou ${r5.length} de ${bem.length} com 5 % do corpo ou mais à vista`);
    assert.ok(pc(r.length, ve.length) <= 2.4, `recusou ${r.length} de ${ve.length}`);
  });

  /* o estouro só usa o eixo a partir do pacote, que é a regra de antes: o que ele também aceita não é novo (atirador agachado,
     de olho a 1,04 m, com o pacote a 1,5 m). Do pé + 1,5 m em vez do olho, as beiradas aceitavam 2 cobertos */
  it('quem está todo coberto na tela não passa a levar tiro', () => {
    const cobertos = pares.filter(q => !q.acertavel), aceitos = cobertos.filter(q => recebe(q.A, q.agachadoA, q.B) && q.coberto()), novos = aceitos.filter(q => !recebe(q.A, q.agachadoA, q.B, 'GRANADA'));
    console.log(`  ${cobertos.length} pares cobertos: aceitou ${aceitos.length}, dos quais ${novos.length} a regra antiga recusava`);
    assert.ok(cobertos.length > 3000);
    assert.equal(novos.length, 0, `passou a aceitar ${novos.length} de ${cobertos.length}: ${JSON.stringify(novos.slice(0, 3).map(q => [q.A, q.B]))}`);
  });

  it('estouro e tiro de helicóptero seguem a regra de sempre: a partir do ponto que veio no pacote', () => {
    const so = pares.filter(q => q.acertavel && recebe(q.A, q.agachadoA, q.B) && !recebe(q.A, q.agachadoA, q.B, 'GRANADA'));
    assert.ok(so.length > 20, `cenário: só ${so.length} pares entram pela beirada ou pelo olho`);
    const doAr = so.filter(q => !recebe([q.A[0], q.A[1] + 0.12 - 0.58 * q.agachadoA, q.A[2]], 0, q.B, 'FUZIL', { heli: true }));
    assert.equal(doAr.length, 0, 'com o ponto do pacote na altura do olho, o piloto acerta as mesmas beiradas');
  });
});
