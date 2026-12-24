/* ================================================================
   QA — os jogadores da sala num comando só (js/bonecos.js).

   O que não pode mudar é a IMAGEM. A régua é o pixel, e a âncora é
   independente do desenho junto: cada peça vira aqui uma malha comum, com o
   material do three, na matriz do osso dela. Mesmo quadro, mundo parado, pelos
   dois caminhos. (A FORMA do soldado quem mede é test/boneco-silhueta.)
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer.js');

const FLAGS = { golem: false, ciclo: 'dia', cidade: false, animais: false, alien: false };
const ENV = { COUNTDOWN_S: '1', NEXT_IN_S: '900', GAS_DEFAULT: 'off' };

/* roda na página: uma sala de mentira que entra pelo ouvinte de rede de verdade */
function instalar() {
  const G = window.__game, MP = window.__MP, T = MP.THREE, R = MP.renderer, D = window.__BR_debug;
  G.player.invulnUntil = 1e12;
  for (const e of G.Enemies.list) { e.alive = false; if (e.group) e.group.visible = false; }
  const espera = ms => new Promise(f => setTimeout(f, ms));
  const ARMAS = ['FUZIL', 'ESCOPETA', 'DMR', 'SNIPER', 'BAZUCA', 'PLASMA', 'FACA', 'FUZIL'];
  const hex = n => '#' + (n & 0xffffff).toString(16).padStart(6, '0');
  const cores = i => [hex(i * 2654435 + 0x3366aa), hex(i * 7654321 + 0x884422), hex(i * 1234567 + 0x222831), hex(i * 999331 + 0xffd76a)];
  const casa = MP.player.pos.clone();
  const pacote = (i, extra = {}) => {
    const x = casa.x - 7 + (i % 8) * 2, z = casa.z - 6 - Math.floor(i / 8) * 3;
    const d = { id: 'falso' + i, nick: 'Boneco' + i, colors: cores(i), pos: [x, G.heightAt(x, z), z], rotY: i * 0.7,
      heldWeapon: ARMAS[i % 8], crouch: 0, bot: true, t: performance.now(), ...extra };
    for (const f of MP.socket.listeners('playerUpdate')) f(d);
  };
  const direto = R.renderBufferDirect;
  let conta = null;
  R.renderBufferDirect = function (cam, s, geo, mat, o) {
    const n0 = R.info.render.calls;
    direto.apply(this, arguments);
    if (conta) conta.push([o, R.info.render.calls - n0]);
  };
  const daSala = o => { for (let n = o; n; n = n.parent) { if (n === D.Bonecos.raiz) return true; for (const rp of D.remotes.values()) if (rp.group === n) return true; } return false; };
  window.__b = { G, MP, T, R, D, espera, pacote, cores, ARMAS, daSala,
    sair: i => { for (const f of MP.socket.listeners('playerLeft')) f({ id: 'falso' + i }); },
    contar: async desenha => { conta = []; await desenha(); const l = conta; conta = null; return l.filter(([o]) => daSala(o)).reduce((t, [, n]) => t + n, 0); } };
}

/* o boneco peça por peça: uma malha e um material do three para cada uma */
function referencia() {
  const { T, D } = window.__b;
  const std = o => new T.MeshStandardMaterial(o);
  const NOMES = ['legL', 'legR', 'shinL', 'shinR', 'upper', 'armL', 'armR', 'foreL', 'foreR', 'head', 'weapon', 'muzzle', 'chute'];
  const CLASSES = ['', 'FUZIL', 'ESCOPETA', 'DMR', 'SNIPER', 'BAZUCA', 'PLASMA', 'FACA'], RUG = [0.72, 0.85, 0.62, 0.3, 0.9];
  // as peças: triângulos de mesmo osso, tinta, classe e superfície
  const g = D.Bonecos.malha.geometry, A = g.attributes, grupos = new Map();
  for (let t = 0; t < g.index.count; t += 3) {
    const i = g.index.getX(t), sup = [A.aSup.getX(i), A.aSup.getY(i)], bri = [A.aBrilho.getX(i), A.aBrilho.getY(i), A.aBrilho.getZ(i)];
    const k = [A.aPeca.getX(i), A.aPeca.getY(i), A.aPeca.getZ(i), sup, bri].join();
    if (!grupos.has(k)) grupos.set(k, { osso: A.aPeca.getX(i), tinta: A.aPeca.getY(i), classe: CLASSES[A.aPeca.getZ(i)], sup, bri, ix: [] });
    grupos.get(k).ix.push(i, g.index.getX(t + 1), g.index.getX(t + 2));
  }
  const pecas = [...grupos.values()].map(q => {
    const pg = new T.BufferGeometry();
    pg.setAttribute('position', A.position); pg.setAttribute('normal', A.normal); pg.setAttribute('color', A.aCor); pg.setIndex(q.ix);
    return { ...q, pg };
  });
  const soltas = [], pende = (no, ...ms) => { for (const m of ms) { no.add(m); soltas.push(m); } };
  for (const [id, rp] of D.remotes) {
    if (!/^falso/.test(id)) continue;
    const i = +id.slice(5), b = rp.body, [a, r, d, v] = window.__b.cores(i), naMao = window.__b.ARMAS[i % 8];
    const bate = rp.batendo || 0, liga = { emissive: 0xff2222, emissiveIntensity: bate };
    const mats = [a, r, d].map((color, k) => std({ color, vertexColors: true, roughness: RUG[k], ...liga }));
    mats.push(std({ color: v, vertexColors: true, emissive: bate ? 0xff2222 : v, emissiveIntensity: 0.7 + bate, roughness: RUG[3] }), std({ color: a, vertexColors: true, roughness: RUG[4] }));
    const no = { weapon: b.weapon, muzzle: b.muzzle, chute: b.chute };
    for (const q of pecas) {
      const osso = NOMES[q.osso];
      if (q.classe && q.classe !== naMao || q.classe === 'FACA' && b.chute.visible) continue;
      const mat = q.tinta >= 0 ? mats[q.tinta] : std({ color: 0xffffff, vertexColors: true, roughness: q.sup[0], metalness: q.sup[1], emissive: new T.Color(...q.bri) });
      const m = new T.Mesh(q.pg, mat);
      if (no[osso]) { pende(no[osso], m); continue; }
      // osso dobrado: a matriz de mundo dele, presa ao grupo (que some e aparece com o boneco)
      m.matrixAutoUpdate = false; m.matrix.copy(rp.group.matrixWorld).invert().multiply(b.ossos[q.osso]);
      m.frustumCulled = false; pende(rp.group, m);
    }
    for (const [x0, z0, x1, z1] of [[0.37, 0.03, 1.36, 0.99], [0.37, 0.03, 0.52, 1.6]]) for (const sx of [-1, 1]) for (const sz of [-1, 1])
      pende(b.chute, new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(sx * x0, 1.83, sz * z0), new T.Vector3(sx * x1, 4.4, sz * z1)]), new T.LineBasicMaterial({ color: 0x222222 })));
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const c2 = cv.getContext('2d');
    c2.font = 'bold 32px system-ui, sans-serif'; c2.textAlign = 'center'; c2.textBaseline = 'middle';
    c2.shadowColor = 'rgba(0,0,0,.9)'; c2.shadowBlur = 8; c2.fillStyle = '#ffffff'; c2.fillText('Boneco' + i, 128, 32);
    const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(cv), depthTest: true, transparent: true, opacity: rp.nome.material.opacity }));
    s.scale.set(2.6, 0.65, 1); s.position.copy(rp.nome.position); s.visible = rp.nome.visible; pende(rp.group, s);
  }
  return { soltas, tirar() { for (const m of soltas) m.removeFromParent(); } };
}

describe('sala num comando só', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  let h, host;
  before(async () => {
    h = await bootGame({ port: 3898, extraEnv: ENV });
    host = await startBRMatch(h, { flags: FLAGS });
    await h.play(instalar);
    await h.play(`window.__referencia = ${referencia}`);
    await h.play(() => {
      const { MP, G, T, R } = window.__b, gl = R.getContext();
      const cam = window.__b.cam = new T.PerspectiveCamera(70, 1.6, 0.08, 1200), P = MP.player.pos;
      cam.position.set(P.x, G.heightAt(P.x, P.z) + 1.7, P.z); cam.lookAt(P.x, cam.position.y - 0.1, P.z - 10);
      const alvo = window.__b.alvo = new T.WebGLRenderTarget(1280, 800, { samples: 0 });
      window.__b.foto = () => {
        const b = new Uint8Array(1280 * 800 * 4), antes = R.getRenderTarget();
        R.setRenderTarget(alvo); R.clear(); R.render(MP.scene, cam);
        gl.readPixels(0, 0, 1280, 800, gl.RGBA, gl.UNSIGNED_BYTE, b); R.setRenderTarget(antes);
        return b;
      };
      window.__b.difere = (p, q, lim) => { let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > lim) n++; return n; };
    });
  });
  after(async () => { if (host) host.close(); if (h) await h.close(); });

  it('entrar, trocar de arma e sair não consome o Math.random do mundo', async () => {
    const n = await h.play(() => {
      const { pacote, sair, foto } = window.__b;
      foto();                                // a 1ª foto prepara o resto da cena, e isso sorteia
      const R = Math.random;
      let n = 0;
      Math.random = () => { n++; return R(); };
      try {
        for (let i = 0; i < 9; i++) pacote(i);
        pacote(0, { heldWeapon: 'BAZUCA' }); foto();
        for (let i = 0; i < 9; i++) sair(i);
      } finally { Math.random = R; }
      return n;
    });
    assert.equal(n, 0, `${n} sorteios do mundo gastos com boneco`);
  });

  it('a imagem é a mesma do boneco caixa por caixa, em toda pose', async () => {
    const r = await h.play(async () => {
      const { D, pacote, espera, foto, difere } = window.__b, saida = {};
      const POSES = {
        emPe: {}, agachado: { crouch: 1 }, paraquedas: { chute: true, fall: true },
        atirando: {}, atingido: {}, morto: {},
      };
      for (const [nome, extra] of Object.entries(POSES)) {
        for (let k = 0; k < 6; k++) { for (let i = 0; i < 8; i++) pacote(i, extra); await espera(150); }
        const meus = [...D.remotes].filter(([id]) => /^falso/.test(id)).map(([, rp]) => rp);
        for (const rp of meus) {
          if (nome === 'atirando') rp.body.muzzle.visible = rp.heldWeapon !== 'FACA';
          if (nome === 'atingido') { rp.batendo = 0.6; for (const m of rp.body.mats) { m.emissive.setHex(0xff2222); m.emissiveIntensity = 0.6; } rp.body.mVisor.emissive.setHex(0xff2222); rp.body.mVisor.emissiveIntensity = 1.3; }
          else rp.batendo = 0;
          if (nome === 'morto') rp.group.rotation.x = 1.1;
        }
        // daqui até o fim não há `await`: o quadro é o mesmo nas quatro fotos
        foto();                              // a 1ª depois da espera ainda acerta a sombra
        const raiz = D.Bonecos.raiz, novo = foto();
        raiz.visible = false;
        const vazio = foto(), ref = window.__referencia(), velho = foto();
        ref.tirar(); raiz.visible = true;
        saida[nome] = { corpo: difere(vazio, velho, 6), muda: difere(novo, velho, 6), repete: difere(novo, foto(), 0) };
        for (const rp of meus) { rp.group.rotation.x = 0; rp.batendo = 0; rp.body.retint(window.__b.cores(+rp.id.slice(5))); for (const m of rp.body.mats) m.emissiveIntensity = 0; rp.body.mVisor.emissiveIntensity = 0.7; }
      }
      return saida;
    });
    console.log('  [pixels]', JSON.stringify(r));
    for (const [pose, m] of Object.entries(r)) {
      assert.ok(m.corpo > 15000, `${pose}: só ${m.corpo} pixels de boneco na foto: o caso não mede`);
      assert.equal(m.repete, 0, `${pose}: o mundo não estava parado`);
      // a quina serrilhada muda de lado por arredondamento da matriz; a peça, não
      assert.ok(m.muda <= m.corpo * 0.002, `${pose}: ${m.muda} de ${m.corpo} pixels mudaram`);
    }
  });

  it('dois comandos com 8 ou 24 à vista, inclusive no quadro da troca de arma', async () => {
    const r = await h.play(async () => {
      const { pacote, contar, foto, espera } = window.__b;
      const oito = await contar(foto);
      for (let i = 0; i < 24; i++) pacote(i);
      const chegando = await contar(foto);
      await espera(400);
      for (let i = 0; i < 24; i++) pacote(i, { heldWeapon: 'SNIPER' });
      const trocando = await contar(foto);
      return { oito, chegando, trocando };
    });
    assert.deepEqual(r, { oito: 2, chegando: 2, trocando: 2 }, 'corpos e nomes: um comando cada');
  });

  it('boneco escondido, no carro ou que saiu da sala não é desenhado', async () => {
    const r = await h.play(async () => {
      const { D, MP, pacote, sair, contar, foto, difere, espera } = window.__b;
      for (let i = 8; i < 24; i++) sair(i);
      for (let i = 0; i < 8; i++) pacote(i);
      await espera(500);
      const meus = [...D.remotes].filter(([id]) => /^falso/.test(id)).map(([, rp]) => rp);
      const outros = [...D.remotes.values()].filter(rp => !meus.includes(rp));
      for (const rp of outros) rp.group.visible = false;
      const raiz = D.Bonecos.raiz, saida = {};
      foto(); raiz.visible = false; const vazio = foto(); raiz.visible = true;
      saida.controle = difere(vazio, foto(), 6);
      for (const rp of meus) rp.group.visible = false;
      saida.escondidos = [difere(vazio, foto(), 0), await contar(foto)];
      for (const rp of meus) { rp.group.visible = true; MP.scene.remove(rp.group); }
      saida.foraDaCena = [difere(vazio, foto(), 0), await contar(foto)];
      for (const rp of meus) MP.scene.add(rp.group);
      const comArma = foto(); for (const rp of meus) rp.body.weapon.visible = false;
      saida.armaGuardada = difere(comArma, foto(), 6);
      for (let i = 0; i < 8; i++) sair(i);
      saida.sairam = [difere(vazio, foto(), 0), await contar(foto), D.Bonecos.presentes.length - outros.length];
      return saida;
    });
    assert.ok(r.controle > 15000, `controle: ${r.controle} pixels`);
    assert.deepEqual(r.escondidos, [0, 0]);
    assert.deepEqual(r.foraDaCena, [0, 0]);
    assert.ok(r.armaGuardada > 300, `guardar a arma mudou só ${r.armaGuardada} pixels`);
    assert.deepEqual(r.sairam, [0, 0, 0]);
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});

describe('sala num comando só, no headset', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  let h, host;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 3899, extraEnv: ENV });
    host = await startBRMatch(h, { flags: FLAGS });
    await h.play(instalar);
  });
  after(async () => { if (host) host.close(); if (h) await h.close(); });

  it('24 chegando, trocando de arma e caindo: 6 comandos nos dois olhos, e nada disso vai para o lote do cenário', async () => {
    const r = await h.play(async () => {
      const { G, R, D, pacote, contar, espera } = window.__b, saida = {};
      const partes = () => G.LoteCena.estado().reduce((t, l) => t + l.partes, 0);
      const porQuadro = async () => { let f; const n = await contar(async () => { f = R.info.render.frame; await espera(300); f = R.info.render.frame - f; }); return +(n / f).toFixed(1); };
      await espera(500); const antes = partes();
      for (let i = 0; i < 24; i++) pacote(i); await espera(100);
      saida.chegando = await porQuadro();
      for (let i = 0; i < 24; i++) pacote(i, { heldWeapon: 'DMR' }); await espera(100);
      saida.trocando = await porQuadro();
      for (let i = 0; i < 24; i++) pacote(i, { chute: true, fall: true }); await espera(100);
      saida.caindo = await porQuadro();
      await espera(4000);
      const bonecos = new Set([...D.remotes.values()].map(rp => rp.group)); let noLote = 0;
      for (const l of G.LoteCena.lotes) for (const p of l.partes) for (let n = p.o; n; n = n.parent) if (bonecos.has(n) || n === D.Bonecos.raiz) { noLote++; break; }
      return { ...saida, noLote, antes };
    });
    console.log('  [VR]', JSON.stringify(r));
    for (const k of ['chegando', 'trocando', 'caindo']) assert.ok(r[k] >= 2 && r[k] <= 6.2, `${k}: ${r[k]} comandos por quadro`);
    assert.equal(r.noLote, 0, 'peça de boneco foi parar no lote do cenário');
  });
});
