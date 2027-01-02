//# allFunctionsCalledOnLoad
/* ================================================================
   CONSTRUÇÕES — torres de vigia, cabanas, ruínas, cidade e o forte
   Tudo mesclado em UMA malha com vertex colors (1 draw call) +
   AABBs para bala/visão/colisão e corpos estáticos no cannon.

   O MUNDO SÓLIDO É DADO, E NÃO MORA AQUI. js/paredes.js decide onde fica
   cada construção (sorteio PRÓPRIO, derivado só da semente) e quais caixas
   são parede — é o mesmo código que o servidor e os bots rodam em Node.
   Este módulo DESENHA o que aquele descreve e publica `walls` exatamente
   como ele monta (test/paridade-semente/paredes-paridade.js compara caixa a caixa com o
   Node). Parede nova se declara lá; aqui só entra o visual.
   ================================================================ */
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import * as CityLayout from './citylayout.js';
import { createCastle } from './castle.js';
import { towerPlatforms, towerSurfaces, towerSteps } from './watchtower.js';
import { barracasDaBase, climaDaCidade, climaDoCampo, redeDaBase, telhadoDaCabana, telhadoDaTorre } from './telhados.js';
import * as CityInterior from './cityinterior.js';
import * as Paredes from './paredes.js';
import { dePerto } from './mobilia-estrada.js';
import { pistaDoRelevo } from './estrada.js';
import { pisoDaPonte, paradasDe, moveisDe } from './paradas.js';
import { montadaDe } from './favela.js';
import { desenharFavela } from './faveladesenho.js';
import { criarLuzAssada, receberLuzAssada } from './luzassada.js';
import { peleUrbana, mapaVazio, uvDeFachada, manchasDeLuz, U_PISO, U_FOLHA } from './urbano.js';
import { CFG } from './config.js';
import { pularEscondido } from './matrizes.js';

// Altura da porta de FACHADA (moldura/vão recuado/marquise, prédio maciço
// sem interior) — decoração, sem relação com CityInterior.INT.DOOR_H (porta
// de INTERIOR, com contrato de traversal próprio). C4 (docs/vr/criterio-aaa.md)
// exige 2,0-2,1 m; ver test/city-facade-door.test.js.
export const FACADE_DOOR_H = 2.05;
/* a mobília só se desenha a menos disto (m do centro do lugar): onde a névoa começa. Ela segura bala
   a qualquer distância, e com 70 m um em cada 35 tiros de longe parava num móvel que não estava na tela */
const RECHEIO_PERTO = 200;

/* NEUTRALIZAÇÃO DO RNG: THREE.generateUUID() consome Math.random 4× por
   objeto, e Math.random É o PRNG SEEDADO do worldgen (contrato do
   CLAUDE.md). noSeed() troca Math.random por um PRNG privado enquanto `fn`
   roda. createStructures roda INTEIRO dentro de um — as construções não
   consomem NADA do stream seedado, então o que é gerado depois delas não
   anda por causa do CONSUMO delas (a armadilha de
   test/paridade-semente/paredes-paridade.js mede isso). Por DADO ainda anda: árvores e
   atrações evitam `sites`. */
function criarNoSeed() {
  let _us = 0x9E3779B9 >>> 0;
  return (fn) => {
    const _R = Math.random;
    Math.random = () => (_us = (_us * 1664525 + 1013904223) >>> 0) / 4294967296;
    try { return fn(); } finally { Math.random = _R; }
  };
}

export function createStructures(deps) {
  const noSeed = criarNoSeed();
  return noSeed(() => criarEstruturas(deps, noSeed));
}

function criarEstruturas(deps, noSeed) {
  const { TAU, heightAt, slopeAt, platforms, WATER_LEVEL, CITY, scene, csmMat, paintGeometry } = deps;
  /* A semente que MONTOU este mundo: a mesma leitura que o game.js faz para a
     grama e os POIs (`init` do servidor; solo sem servidor cai em 424242). */
  const worldSeed = deps.worldSeed !== undefined ? deps.worldSeed
    : (globalThis.__MP_init && globalThis.__MP_init.worldSeed);
  const mundo = Paredes.construirMundoSolido({ worldSeed, heightAt, slopeAt, WATER_LEVEL, CITY });
  const plano = mundo.plano;
  const sites = plano.sites; // {x, z, r, type} — o game.js acrescenta mercado/refúgio depois
  const fieldRoofs = []; // telhados do CAMPO p/ o clima (js/cover.js) — metadado puro
  /* AABBs sólidas {x0,x1,y0,y1,z0,z1}, na ordem de js/paredes.js. O castelo
     (último da lista) é empurrado pelo próprio createCastle, mais abaixo. */
  const walls = mundo.paredes.filter(w => !w.castle);
  const geos = [];
  const fortGeos = [];   // fallback legado isolado: não entra na malha mundial
  let buildingFort = false;
  const smokeSpots = []; // topos de chaminé (fumaça ambiente)
  const towerClearings = []; // clareiras de grama sob a escada das torres (game.js)
  const cityInteriors = mundo.cidade.interiores; // térreos ocos {lot,bx,bz,gy,d,gfH,plan}
  const poiMarks = [];      // pontos pro radar do minimapa (game.js: ToysRadar)
  const flags = [];      // bandeiras que tremulam
  const flagGeo = new THREE.PlaneGeometry(1.15, 0.55);
  flagGeo.translate(0.6, 0, 0); // articulada no mastro
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xe8562a, side: THREE.DoubleSide, roughness: 0.7 });
  const _sc = new THREE.Color();

  /* caixa vertex-color da malha mundial. SÓ desenho: a parede correspondente
     (quando a peça é sólida) já está em `walls`, vinda de js/paredes.js —
     e o corpo físico o game.js cria a partir dela. */
  function sbox(w, h, d, x, y, z, color, corta = null) {
    const g = corta ? new THREE.BoxGeometry(w, h, d, corta(w), corta(h), corta(d)) : new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    paintGeometry(g, _sc.setHex(color));
    (buildingFort ? fortGeos : geos).push(g);
  }
  /* triângulos soltos no mundo (telhado de duas águas, guarda-corpo, placa):
     os MESMOS que seguram a bala em js/obstaculos.js */
  function malhaCrua(tris, color) {
    const g = new THREE.BufferGeometry(), n = tris.length;
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    g.setIndex([...Array(n).keys()]);
    g.computeVertexNormals();
    paintGeometry(g, _sc.setHex(color));
    geos.push(g);
  }
  const desenhar = pecas => { for (const p of pecas) sbox(p.w, p.h, p.d, p.x, p.y, p.z, p.cor); };
  function scone(r, h, x, y, z, color) {
    const g = new THREE.ConeGeometry(r, h, 4);
    g.rotateY(Math.PI / 4);
    g.translate(x, y, z);
    paintGeometry(g, _sc.setHex(color));
    (buildingFort ? fortGeos : geos).push(g);
  }

  /* escada dog-leg externa + tampo pisável.
     O contrato geométrico mora em js/watchtower.js (puro, testável em
     node). Aqui só se materializa: `platforms` são objetos puros e a
     escada é só desenho (nenhuma peça dela é parede). */
  function towerAccess(cx, cz, y) {
    for (const p of towerPlatforms(cx, cz, y)) platforms.push(p);
    const s = towerSurfaces(cx, cz, y);
    towerClearings.push({ x: cx + 2.6, z: cz - 0.6, r: 5.2 }); // grama não brota na escada
    const wood = 0x8a6238, dark = 0x6b4a2e;
    // degraus visuais por cima da rampa lógica (padrão flight() da Nexus)
    for (const st of towerSteps(cx, cz, y))
      sbox(st.w, st.h, st.d, st.x, st.y, st.z, wood);
    // patamares: laje visual com a espessura do degrau
    for (const L of [s.landingN, s.landingT])
      sbox(L.x1 - L.x0, 0.22, L.z1 - L.z0, (L.x0 + L.x1) / 2, L.y - 0.11, (L.z0 + L.z1) / 2, wood);
    // longarinas inclinadas (fecham o vão embaixo dos degraus)
    for (const f of [s.flightA, s.flightB]) {
      const dz = f.z1 - f.z0, dy = f.y1 - f.y0, len = Math.hypot(dz, dy);
      for (const sx of [f.x0 + 0.065, f.x1 - 0.065]) {   // 1,5 cm para fora do degrau: no mesmo plano os dois piscavam
        const g = new THREE.BoxGeometry(0.16, 0.42, len);
        g.rotateX(-Math.atan2(dy, dz));
        g.translate(sx, (f.y0 + f.y1) / 2 - 0.34, (f.z0 + f.z1) / 2);
        paintGeometry(g, _sc.setHex(dark)); geos.push(g);
      }
      // corrimão externo acompanhando o lance
      const gh = new THREE.BoxGeometry(0.08, 0.08, len);
      gh.rotateX(-Math.atan2(dy, dz));
      gh.translate(f.x1 - 0.08, (f.y0 + f.y1) / 2 + 0.95, (f.z0 + f.z1) / 2);
      paintGeometry(gh, _sc.setHex(dark)); geos.push(gh);
      for (let i = 0; i <= 3; i++) {
        const t = i / 3, pz = f.z0 + dz * t;
        sbox(0.08, 0.95, 0.08, f.x1 - 0.08, f.y0 + dy * t + 0.48, pz, dark);
      }
    }
    // pés dos patamares apoiados no terreno (nada flutuando)
    for (const [px, pz] of [[s.landingN.x0 + 0.2, s.landingN.z0 + 0.2], [s.landingN.x1 - 0.2, s.landingN.z0 + 0.2]]) {
      const gy2 = heightAt(px, pz);
      const hh = Math.max(0.2, s.midY - gy2); // terreno acidentado não inverte a estaca
      sbox(0.2, hh, 0.2, px, s.midY - hh / 2, pz, dark);
    }
  }

  // o desenho de um telhado de js/telhados.js (o que ele cobre da chuva entra em `climaDoCampo`)
  function telhar({ malhas }) { for (const m of malhas) malhaCrua(m.tris, m.cor); }
  /* torre de vigia: montantes, tampo e guarda-corpos (js/paredes.js:
     pecasTorre) + o telhado e a escada */
  function tower(t, pecas) {
    desenhar(pecas);
    telhar(telhadoDaTorre(t));
    towerAccess(t.x, t.z, t.y);
  }
  // cabana: paredes, forro e chaminé (js/paredes.js: pecasCabana) + o telhado e a fumaça
  function cabin(c, pecas) {
    const telhado = telhadoDaCabana(c);
    desenhar(pecas.filter(p => !p.oculta && !dePerto(p)));   // o recheio e o enfeite têm malha própria, mais abaixo
    recheios.push({ x: c.x, y: c.y, z: c.z, pecas: pecas.filter(dePerto) });
    for (const p of Paredes.pisosDaCabana(c, heightAt)) platforms.push(p);
    telhar(telhado);
    smokeSpots.push(telhado.fumaca);
  }

  const flames = [];
  const recheios = [];   // mobília de perto: { x, y, z, pecas } por lugar (js/mobilia-estrada.js)
  /* O QUE QUEBRA (js/quebraveis.js monta o resto): por malha de recheio, as peças marcadas com o
     primeiro vértice delas na fusão, e os vidros das janelas do lugar. Nada de three novo aqui:
     todo objeto gasta o sorteio semeado no uuid */
  const quebraveis = [];   // { malha, pecas: [{ p, v0, n }], vidros: [{ w, h, d, x, y, z }] }
  /* forte LEGADO: fonte visual oculta (o fallback ativo sai dos colisores do
     castelo). Nenhuma peça dele é parede. */
  function fort(cx, cz) {
    const y = heightAt(cx, cz);
    const S = 17, H = 4.6, T = 0.9;
    sbox(S * 2 + T, H + 2.5, T, cx, y + H / 2 - 0.6, cz - S, 0x9a958c);
    sbox(T, H + 2.5, S * 2, cx - S, y + H / 2 - 0.6, cz, 0x9a958c);
    sbox(T, H + 2.5, S * 2, cx + S, y + H / 2 - 0.6, cz, 0x9a958c);
    const gate = 4.6, seg = (S * 2 - gate) / 2;
    sbox(seg, H + 2.5, T, cx - (gate + seg) / 2, y + H / 2 - 0.6, cz + S, 0x9a958c);
    sbox(seg, H + 2.5, T, cx + (gate + seg) / 2, y + H / 2 - 0.6, cz + S, 0x9a958c);
    sbox(gate + 1.4, 1.1, T + 0.5, cx, y + H + 0.4, cz + S, 0x6e6a63);  // arco do portão
    for (const [ox, oz] of [[-S, -S], [S, -S], [-S, S], [S, S]]) {
      sbox(2.8, H + 4, 2.8, cx + ox, y + (H + 4) / 2 - 0.6, cz + oz, 0x6e6a63);
      // telhado pagode em 2 camadas (estilo oriental)
      scone(2.6, 1.3, cx + ox, y + H + 4.1, cz + oz, 0xb8342a);
      sbox(1.5, 0.5, 1.5, cx + ox, y + H + 4.9, cz + oz, 0x6e2620);
      scone(1.6, 1.1, cx + ox, y + H + 5.6, cz + oz, 0xb8342a);
      // mastro + bandeira tremulante
      sbox(0.09, 1.7, 0.09, cx + ox, y + H + 7.0, cz + oz, 0x6b4a2e);
      const fl = new THREE.Mesh(flagGeo, flagMat);
      fl.position.set(cx + ox, y + H + 7.4, cz + oz);
      fl.userData.ry = Math.random() * TAU; // fase do tremular: RNG privado (noSeed)
      scene.add(fl);
      flags.push(fl);
    }
    // portão torii vermelho + lanternas
    sbox(0.7, 7, 0.7, cx - 3.4, y + 3.2, cz + S + 1.6, 0xb8342a);
    sbox(0.7, 7, 0.7, cx + 3.4, y + 3.2, cz + S + 1.6, 0xb8342a);
    sbox(9.5, 0.55, 1.1, cx, y + 6.6, cz + S + 1.6, 0xb8342a);
    sbox(8, 0.45, 0.9, cx, y + 5.7, cz + S + 1.6, 0x6e2620);
    const lanternMat = new THREE.MeshStandardMaterial({ color: 0x401505, emissive: 0xff9a40, emissiveIntensity: 2.4, roughness: 0.5 });
    for (const lx of [-3.4, 3.4]) {
      const lt = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), lanternMat);
      lt.scale.y = 1.25;
      lt.position.set(cx + lx, y + 5.1, cz + S + 1.6);
      scene.add(lt);
      flames.push(lt);
    }
    // santuário central de teto curvo sobre o estrado
    sbox(0.45, 3.2, 0.45, cx - 2.4, y + 1.7, cz - 2.4, 0xb8342a);
    sbox(0.45, 3.2, 0.45, cx + 2.4, y + 1.7, cz - 2.4, 0xb8342a);
    sbox(0.45, 3.2, 0.45, cx - 2.4, y + 1.7, cz + 2.4, 0xb8342a);
    sbox(0.45, 3.2, 0.45, cx + 2.4, y + 1.7, cz + 2.4, 0xb8342a);
    scone(4.6, 1.6, cx, y + 3.9, cz, 0xb8342a);
    sbox(2.6, 0.5, 2.6, cx, y + 4.8, cz, 0x6e2620);
    scone(2.6, 1.3, cx, y + 5.7, cz, 0xb8342a);
    for (let i = -3; i <= 3; i++) sbox(1, 0.7, 0.5, cx + i * 4.2, y + H + 0.55, cz - S, 0x9a958c);
    sbox(7, 0.34, 7, cx, y + 0.05, cz, 0x6e6a63);                       // estrado central
    // braseiros com chama emissiva (brilham no bloom)
    const flameMat = new THREE.MeshStandardMaterial({ color: 0x331303, emissive: 0xff8a2e, emissiveIntensity: 3.2, roughness: 0.4 });
    for (const [ox, oz] of [[-4, 4], [4, 4], [-4, -4], [4, -4]]) {
      sbox(0.3, 1.3, 0.3, cx + ox, y + 0.75, cz + oz, 0x4b4843);
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), flameMat);
      f.position.set(cx + ox, y + 1.6, cz + oz);
      scene.add(f);
      flames.push(f);
    }
  }

  /* ---- posicionamento: js/paredes.js (planejarEstruturas) já decidiu
     onde fica cada construção; aqui cada uma é desenhada no lugar dela ---- */
  const FORT_POS = plano.forte;
  buildingFort = true;
  try { fort(FORT_POS.x, FORT_POS.z); } finally { buildingFort = false; }
  plano.torres.forEach((t, i) => tower(t, mundo.pecas.torres[i]));
  plano.cabanas.forEach((c, i) => cabin(c, mundo.pecas.cabanas[i]));
  mundo.pecas.ruinas.forEach((pecas, i) => {
    const r = plano.ruinas[i];
    desenhar(pecas.filter(p => !p.oculta && !dePerto(p)));
    recheios.push({ x: r.x, y: r.y, z: r.z, pecas: pecas.filter(dePerto) });
  });

  /* ================= CIDADE + TORRE NEXUS ================= */
  const carSpots = [];      // vagas de veículos {x,z,ry,type}
  const enemyCamps = [];    // spawns planejados {x,z,suit,army,floorY}
  const chestSpots = [];    // baús
  let heliSpot, bazookaSpot, towerTopY, NEXUS_INTERIOR;

  // fachada: a telha (cor + máscara de vidro) e o shader moram em js/urbano.js.
  // vertexColors: tint por prédio multiplica o map (variação de cor, 1 draw call).
  // `emissiveIntensity` é o quanto as janelas acesas brilham (js/env.js).
  const cityGY = mundo.cidade.gy;
  /* a luz dos postes e das vitrines no chão e no pé das paredes: PINTADA (uma
     textura por cima da cidade), acende com as janelas. Nenhuma luz de verdade. */
  manchasDeLuz(THREE, mundo.cidade, () => (cityMesh.visible ? Math.min(1, Math.max(0, (cityMat.emissiveIntensity - 0.12) / 1.6)) : 0));   // derrubada, a cidade apaga
  const cityMat = peleUrbana(THREE, csmMat(new THREE.MeshStandardMaterial({
    map: mapaVazio(THREE), emissive: 0xffffff, emissiveIntensity: 0.25,
    roughness: 0.75, metalness: 0.1, vertexColors: true })), { gy: cityGY, fachada: true });   // metal ≤ 0,1: caminho fosco (js/luzpontual.js)
  const cityGeos = [];
  const cityTrimGeos = [];        // detalhes urbanos vertex-color (some no evento)
  const cityInteriorGeos = [];    // INTERIOR da Torre Nexus (lajes/escada/corrimãos/pilares):
  const bazucaGeos = [];          // o tubo e os foguetes da caixa do terraço (porBazuca)
  const cityInteriorLampGeos = []; // luminárias emissivas do interior (mesh própria)
  const LUZ_FRIA = 0xcfe9ff;
  const cityInteriorSignGeos = []; // numeração dos andares (atlas em CanvasTexture)
  let cityInteriorSignTex;         // textura-atlas dos números (setada na geração da torre)
  /* o atlas das placas tem três faixas: em cima (64 px) os números dos andares, as luzes de
     rack e a baliza; no meio, uma fileira de 48 px por loja dos térreos (js/mobilia-cidade.js);
     embaixo, os letreiros dos outros prédios, dois por fileira de 64 px (até 8) */
  const FAIXA_LOJA = 48, FAIXA_NOMES = 64 + FAIXA_LOJA * CityInterior.HOLLOW_LOTS.length, ATLAS_H = FAIXA_NOMES + 4 * 64;
  const faixaDosNumeros = v => 1 - (1 - v) * 64 / ATLAS_H;
  const LOJAS = mundo.cidade.lojas || [];
  const NORMAL_DA_FACE = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] };
  function letreirosDasLojas(ctx, W) {
    LOJAS.forEach((loja, r) => {
      const face = mundo.cidade.interiores.find(i => i.idx === loja.idx).plan.frontFace, [nx, nz] = NORMAL_DA_FACE[face];
      for (const l of loja.letreiros) {
        const pw = Math.min(W, Math.round(FAIXA_LOJA * l.w / l.h)), y = 64 + FAIXA_LOJA * r;
        ctx.fillStyle = l.fundo; ctx.fillRect(0, y, pw, FAIXA_LOJA);
        ctx.fillStyle = l.cor; ctx.font = 'bold 34px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(l.texto, pw / 2, y + FAIXA_LOJA * 0.54, pw - 16);
        // a ponta `a` fica à esquerda de quem olha da rua: lido certo, de frente para fora
        let [a, b] = [l.a, l.b]; if ((b[0] - a[0]) * nz - (b[2] - a[2]) * nx < 0) [a, b] = [b, a];
        const y0 = a[1] - l.h / 2, y1 = a[1] + l.h / 2, o = 0.005, v0 = 1 - (y + FAIXA_LOJA) / ATLAS_H, v1 = 1 - y / ATLAS_H, u1 = pw / W;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([a[0] + nx * o, y0, a[2] + nz * o, b[0] + nx * o, y0, b[2] + nz * o, b[0] + nx * o, y1, b[2] + nz * o, a[0] + nx * o, y1, a[2] + nz * o], 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute([nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz], 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute([0, v0, u1, v0, u1, v1, 0, v1], 2));
        g.setIndex([0, 1, 2, 0, 2, 3]);
        cityInteriorSignGeos.push(g);
      }
    });
  }
  /* triângulos soltos de uma receita (toldo, xadrez do piso), nas duas faces */
  const _ma = new THREE.Vector3(), _mb = new THREE.Vector3(), _mc = new THREE.Vector3();
  function malhaDaReceita(m, ox = 0, oy = 0, oz = 0) {
    const pos = [], nor = [];
    for (let i = 0; i < m.tris.length; i += 3) for (const ordem of [[0, 1, 2], [0, 2, 1]]) {
      const [p, q, r] = ordem.map(j => m.tris[i + j]);
      _ma.fromArray(p); _mb.fromArray(q).sub(_ma); _mc.fromArray(r).sub(_ma); _mb.cross(_mc).normalize();
      for (const v of [p, q, r]) { pos.push(v[0] - ox, v[1] - oy, v[2] - oz); nor.push(_mb.x, _mb.y, _mb.z); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    g.setIndex([...Array(pos.length / 3).keys()]);
    return paintGeometry(g, _sc.setHex(m.cor)), g;
  }
  const recheiosDasLojas = [];     // { loja, geos }: os móveis de cada loja
  // o detalhe arquitetônico (e o sorteio dele, de semente constante) é DADO
  // em js/paredes.js (acabamentoDaCidade): o que se desenha é o que segura bala
  const _white = new THREE.Color(1, 1, 1);
  /* caixa texturizada (UV em metros, alinhada ao prédio: ox, oz). A parede urbana já está em `walls`
     (js/paredes.js); aqui fica o desenho e o telhado pisável.
     `roof=false`: parede do TÉRREO OCO. `groundAt` varre `platforms`
     inteiro a cada consulta (jogador + todo bicho, por frame), então as
     ~44 paredes internas não podem virar 44 lajes pisáveis — ainda mais
     porque o topo delas fica DENTRO do bloco maciço de cima. */
  function cityBox(b, tint, roof = true, ox = b.x, oz = b.z, pele = 'vidro', frente = null) {
    const { w, h, d, x, y, z } = b;
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    uvDeFachada(g, ox, oz, cityGY, pele, frente);
    paintGeometry(g, tint || _white); // tint por prédio (vertexColors * map)
    cityGeos.push(g);
    // telhado pisável: pousar de paraquedas/pular em prédio da cidade funciona
    if (roof) platforms.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y: y + h / 2, city: true });
  }
  function interiorLamp(w, d, x, y, z) { // mesh emissiva própria (luz de teto/placa)
    const g = new THREE.BoxGeometry(w, 0.1, d);
    g.translate(x, y, z);
    paintGeometry(g, _sc.setHex(LUZ_FRIA));
    cityInteriorLampGeos.push(g);
  }
  // trim urbano vertex-color: some no evento (vai pro cityTrimMesh). Só
  // decorativo — parede urbana nova se declara em js/paredes.js.
  function trimBox(w, h, d, x, y, z, hex) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    paintGeometry(g, _sc.setHex(hex));
    cityTrimGeos.push(g);
  }
  function trimCyl(r, h, x, y, z, hex, seg = 10) {
    const g = new THREE.CylinderGeometry(r, r, h, seg);
    g.translate(x, y, z);
    paintGeometry(g, _sc.setHex(hex));
    cityTrimGeos.push(g);
  }
  {
    const { cx, cz, gy } = mundo.cidade; // o sítio 'cidade' já está em `sites` (plano)
    /* ---------- PAVIMENTO: praça, ruas, calçadas, meio-fio, faixas ----------
       Geometria plana vertex-color no cityTrimMesh (some no evento de destruição,
       revelando o solo escurecido das ruínas). Camadas em alturas ligeiramente
       diferentes (0.03→0.10) evitam z-fighting. */
    const SW = CityLayout.CITY_CONST.SIDEWALK_W;
    /* PAVIMENTO NÃO ENTRA EM SALA. A rua de acesso da torre começa na
       fachada sul: a calçada dela invadia 2,15 m do saguão (3 cm acima do
       piso) e o meio-fio de 18 cm cruzava o vão da porta. A calçada da
       transversal entrava 1,9 m na sala do térreo oco do lote (38, −26).
       Cada retângulo de pavimento sai recortado pela pegada da torre e das
       salas ocas (test/torre-tela.test.js mede o que sobra na tela). */
    const TORRE_R = Paredes.NEXUS.W / 2 + 0.25;
    const buracos = [{ x0: -TORRE_R, x1: TORRE_R, z0: -TORRE_R, z1: TORRE_R }];
    CityInterior.HOLLOW_LOTS.forEach(i => buracos.push(CityLayout.footprintRect(CityLayout.LOTS[i])));
    const menos = (r, b) => {
      if (b.x1 <= r.x0 || b.x0 >= r.x1 || b.z1 <= r.z0 || b.z0 >= r.z1) return [r];
      const out = [], z0 = Math.max(r.z0, b.z0), z1 = Math.min(r.z1, b.z1);
      if (b.z0 > r.z0) out.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: b.z0 });
      if (b.z1 < r.z1) out.push({ x0: r.x0, x1: r.x1, z0: b.z1, z1: r.z1 });
      if (b.x0 > r.x0) out.push({ x0: r.x0, x1: b.x0, z0, z1 });
      if (b.x1 < r.x1) out.push({ x0: b.x1, x1: r.x1, z0, z1 });
      return out;
    };
    const foraDasSalas = r => buracos.reduce((pedacos, b) => pedacos.flatMap(p => menos(p, b)), [r])
      .filter(p => p.x1 - p.x0 > 1e-3 && p.z1 - p.z0 > 1e-3);
    const paveRect = (lx0, lx1, lz0, lz1, dy, hex, h = 0.12) => {
      for (const p of foraDasSalas({ x0: lx0, x1: lx1, z0: lz0, z1: lz1 }))
        trimBox(p.x1 - p.x0, h, p.z1 - p.z0, cx + (p.x0 + p.x1) / 2, gy + dy, cz + (p.z0 + p.z1) / 2, hex);
    };
    { // praça pavimentada (disco) ao redor da torre — acesso desobstruído
      // (dentro da torre fica por baixo do piso do saguão, js/paredes.js).
      // O desenho e o pé seguem a MESMA superfície (js/paredes.js, chaoDaCidade): plana na cota
      // da cidade, ou 4 cm acima do relevo onde ele sobe; debaixo do asfalto e da calçada, por baixo deles
      const R = Paredes.PRACA_R, NA = 48, NR = 12, P = [], N = [], I = [];   // anéis de ~2 m: o relevo é plano por triângulo de 5 m
      const chao = Paredes.chaoDaCidade(heightAt, cx, cz, gy);
      for (let k = 0; k <= NR; k++) for (let j = 0; j < NA; j++) {
        const r = R * k / NR, a = j / NA * Math.PI * 2, x = cx + r * Math.cos(a), z = cz + r * Math.sin(a);
        const c = CityLayout.cityCategory(x, z), rua = c === 'road' || c === 'sidewalk';
        P.push(x, rua ? gy + 0.09 : Math.max(gy + 0.08, heightAt(x, z) + 0.04), z); N.push(0, 1, 0);
      }
      const pisa = r => platforms.push({ x0: cx + r.x0, x1: cx + r.x1, z0: cz + r.z0, z1: cz + r.z1, y: gy, superficie: chao, city: true });
      pisa({ x0: -R, x1: R, z0: -R, z1: R });
      for (const r of CityLayout.ROADS) pisa({ x0: r.x0 - SW, x1: r.x1 + SW, z0: r.z0 - SW, z1: r.z1 + SW });
      CityLayout.GREENS.forEach(pisa);
      for (let k = 0; k < NR; k++) for (let j = 0; j < NA; j++) {
        const a = k * NA + j, b = k * NA + (j + 1) % NA, c = a + NA, d = b + NA;
        I.push(a, b, c, b, d, c);   // de frente para cima
      }
      const pg = new THREE.BufferGeometry(), n = P.length / 3;
      pg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      pg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      pg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(2 * n).fill(U_PISO), 2));
      pg.setIndex(I);
      paintGeometry(pg, _sc.setHex(0x66645f));
      cityTrimGeos.push(pg);
    }
    for (const r of CityLayout.ROADS) {
      paveRect(r.x0 - SW, r.x1 + SW, r.z0 - SW, r.z1 + SW, -0.14, 0x75736d, 0.5); // calçada (a saia desce até o chão)
      paveRect(r.x0, r.x1, r.z0, r.z1, 0.08, 0x2c2c2d);                     // asfalto
      // meio-fio (lip decorativo baixo nas bordas longas; sem física)
      if (r.x1 - r.x0 > r.z1 - r.z0) {
        paveRect(r.x0 - SW, r.x1 + SW, r.z0 - 0.22, r.z0, 0.15, 0x63625e, 0.18);
        paveRect(r.x0 - SW, r.x1 + SW, r.z1, r.z1 + 0.22, 0.15, 0x63625e, 0.18);
      } else {
        paveRect(r.x0 - 0.22, r.x0, r.z0 - SW, r.z1 + SW, 0.15, 0x63625e, 0.18);
        paveRect(r.x1, r.x1 + 0.22, r.z0 - SW, r.z1 + SW, 0.15, 0x63625e, 0.18);
      }
    }
    /* canteiros: gramado (o capim nasce dele, js/grass.js) com guia de concreto em volta. Sem eles o
       chão natural aparecia no meio do calçamento: num mapa de deserto, um quadrado de areia */
    for (const g of CityLayout.GREENS) {
      paveRect(g.x0, g.x1, g.z0, g.z1, 0.07, 0x5b7d3c);
      for (const [x0, x1, z0, z1] of [[g.x0 - 0.2, g.x1 + 0.2, g.z0 - 0.2, g.z0], [g.x0 - 0.2, g.x1 + 0.2, g.z1, g.z1 + 0.2], [g.x0 - 0.2, g.x0, g.z0, g.z1], [g.x1, g.x1 + 0.2, g.z0, g.z1]])
        paveRect(x0, x1, z0, z1, 0.15, 0x8a8880, 0.18);
    }
    /* a QUADRA: da calçada à parede. Segue os triângulos do relevo, 4 cm acima,
       que é onde o pé pisa (js/citylayout.js: ladrilhosDaQuadra) */
    {
      const P = [], N = [], I = [];
      for (const poli of CityLayout.ladrilhosDaQuadra(CFG.WORLD_SIZE / CFG.TERRAIN_SEGS)) {
        const b = P.length / 3;
        for (const [x, z] of poli) { P.push(cx + x, heightAt(cx + x, cz + z) + 0.04, cz + z); N.push(0, 1, 0); }
        for (let k = 2; k < poli.length; k++) I.push(b, b + k - 1, b + k);
      }
      const g = new THREE.BufferGeometry(), n = P.length / 3;
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(2 * n).fill(U_PISO), 2));
      g.setIndex(I);
      paintGeometry(g, _sc.setHex(0x6b675f));
      cityTrimGeos.push(g);
    }
    const av = CityLayout.ROADS[0], cr = CityLayout.ROADS[1];
    const avz = (av.z0 + av.z1) / 2, crx = (cr.x0 + cr.x1) / 2;
    for (let x = av.x0 + 3; x < av.x1 - 2; x += 6) paveRect(x, x + 2.6, avz - 0.22, avz + 0.22, 0.1, 0xcfd3d8);
    for (let z = cr.z0 + 3; z < cr.z1 - 2; z += 6) paveRect(crx - 0.22, crx + 0.22, z, z + 2.6, 0.1, 0xcfd3d8);
    // faixas de pedestres junto do cruzamento
    for (let i = 0; i < 5; i++) { const x = cr.x0 - 5 + i; paveRect(x, x + 0.55, av.z0 + 0.4, av.z1 - 0.4, 0.1, 0xdfe3e8); }
    for (let i = 0; i < 5; i++) { const z = av.z0 - 5 + i; paveRect(cr.x0 + 0.4, cr.x1 - 0.4, z, z + 0.55, 0.1, 0xdfe3e8); }

    /* ---------- PRÉDIOS: arquétipos com térreo, entrada, cobertura ---------- */
    const Acab = mundo.cidade.acabamento;
    /* peça de acabamento (js/paredes.js): caixa ou cilindro, no cityTrimMesh */
    const desenhar = p => (p.forma === 'cilindro'
      ? trimCyl(p.r, p.h, p.x, p.y, p.z, p.cor, p.seg)
      : trimBox(p.w, p.h, p.d, p.x, p.y, p.z, p.cor));
    /* TÉRREO OCO: 4 lotes viram sala de verdade (js/cityinterior.js; as
       caixas sólidas vêm de js/paredes.js: lote().interior). Paredes vão pro
       cityGeos (fachada texturizada, vista de fora continua prédio); o resto é
       a loja de cada um (js/mobilia-cidade.js), que some junto no evento. */
    function hollowGroundFloor(L, tint) {
      const { bx, bz } = L;
      for (const s of L.interior.paredes) cityBox(s, tint, false, bx, bz, 'liso');
      lojaDoTerreo(L, LOJAS.find(l => l.idx === L.idx));
    }

    /* LOJA (js/mobilia-cidade.js): as coberturas viram balcão, engradado, freezer; a casca
       (piso, revestimento, forro, molduras, toldo, degrau) vai pro cityTrimMesh; os móveis, para
       a malha da loja, que só se desenha de perto; o nome, para o atlas das placas */
    function lojaDoTerreo(L, loja) {
      const { plan, cobertura } = L.interior, c0 = cobertura[0], C = loja.centro, geos = [];
      // o balcão central continua pisável (pular nele pra atirar por cima do peitoril)
      platforms.push({ x0: c0.x - c0.w / 2, x1: c0.x + c0.w / 2, z0: c0.z - c0.d / 2, z1: c0.z + c0.d / 2, y: c0.y + c0.h / 2, city: true });
      for (const p of loja.plataformas) platforms.push(p);
      const marcas = [];   // o que quebra (js/quebraveis.js): a peça de cada geometria, na ordem da fusão
      for (const p of loja.pecas) {
        if (p.desenho === false) continue;
        if (p.grupo === 'casca') { trimBox(p.w, p.h, p.d, p.x, p.y, p.z, p.cor); continue; }
        const g = new THREE.BoxGeometry(p.w, p.h, p.d); g.translate(p.x - C.x, p.y - C.y, p.z - C.z);
        paintGeometry(g, _sc.setHex(p.cor)); geos.push(g); marcas.push(p.quebra && !p.solida ? p : null);
      }
      for (const m of loja.malhas) {
        if (m.grupo === 'casca') cityTrimGeos.push(malhaDaReceita(m));
        else { geos.push(malhaDaReceita(m, C.x, C.y, C.z)); marcas.push(null); }
      }
      recheiosDasLojas.push({ loja, geos, marcas });
      for (const lp of plan.lamps) interiorLamp(lp.w, lp.d, L.bx + lp.x, gy + lp.y, L.bz + lp.z);
      const sg = plan.sign, [nx, nz] = NORMAL_DA_FACE[sg.face];
      poiMarks.push({ x: L.bx + sg.x + nx * 1.2, z: L.bz + sg.z + nz * 1.2, color: 0x9fe6ff, kind: 'interior' });
    }

    function building(L, i) {
      const { lot, oco } = L;
      const pr = Acab.predios[i];
      // o tom do prédio é dele (js/citylayout.js); o sorteio só o envelhece
      const tint = new THREE.Color().setHex(lot.cor).multiplyScalar(0.9 + pr.tinta[2]);
      // o térreo OCO é sala e precisa de pé-direito de sala (ver cityinterior.js):
      // sem isso a cabeça de quem pula entra no bloco maciço e collide() cospe
      // o jogador pela fachada. O telhado NÃO se move (segue em gy + h).
      // `L.volume` já é o bloco maciço certo: no oco começa ACIMA do térreo.
      cityBox(L.volume, tint, true, L.bx, L.bz, lot.pele);                          // volume principal (fachada + telhado)
      if (oco) hollowGroundFloor(L, null);
      // pódio, cornija, porta, pilastras, parapeito e telhado: js/paredes.js
      for (const p of pr.pecas) {
        if (p.pele) cityBox(p, _sc.setHex(p.cor), false, L.bx, L.bz, p.pele, p.frente);
        else desenhar(p);
      }
    }
    mundo.cidade.lotes.forEach(building);

    // vagas de carros esportivos na rua
    carSpots.push({ x: cx + 14, z: cz + 26, ry: 0, type: 'sport' });          // de frente pra avenida
    carSpots.push({ x: cx - 8, z: cz + 26, ry: Math.PI, type: 'sport2' });
    carSpots.push({ x: cx + 26, z: cz - 16, ry: -Math.PI / 2, type: 'sport' });
    chestSpots.push({ x: cx + 21.5, z: cz + 18 });

    /* ---------- PROPS urbanos (postes instanciados + mobiliário) ---------- */
    // tudo no acabamento, e as lâmpadas na malha das luminárias: nenhum comando novo
    Acab.pecasDosPostes.forEach(desenhar);
    for (const l of Acab.luzes) {
      const g = new THREE.BoxGeometry(l.w, l.h, l.d);
      g.translate(l.x, l.y, l.z);
      paintGeometry(g, _sc.setHex(l.cor));
      cityInteriorLampGeos.push(g);
    }
    for (const p of Acab.rua) {
      if (p.forma !== 'copa') { desenhar(p); continue; }
      const g = new THREE.SphereGeometry(p.r, 7, 5);
      g.scale(1, 0.82, 1); g.rotateY(p.x); g.translate(p.x, p.y, p.z);
      g.attributes.uv.array.fill(U_FOLHA);
      paintGeometry(g, _sc.setHex(p.cor));
      cityTrimGeos.push(g);
    }
    // mobiliário da praça (trim: some no evento junto com os prédios)
    Acab.praca.forEach(desenhar);   // bancos, floreira, hidrante, lixeira

    /* ---- TORRE NEXUS: 10 andares + escadaria + heliponto ----
       Casca, pilares, lajes, lances e corrimãos são DADO (js/paredes.js:
       cascaNexus / interiorNexus) — as caixas sólidas já estão em `walls`.
       Aqui: fachada, trim, o desenho do interior, placas e o telhado. */
    const { FH: fh, NF } = Paredes.NEXUS;
    const nexus = mundo.cidade.nexus;
    NEXUS_INTERIOR = nexus.info;
    towerTopY = nexus.info.towerTopY;
    for (const b of mundo.cidade.casca) cityBox(b, null, true, cx, cz); // casca externa texturizada (porta ao sul)
    // ---- acabamento externo da torre (pilares de canto, moldura de entrada,
    //      marquise, faixa do térreo): barra bala, não bloqueia porta nem
    //      navegação (lajes noCollide em js/paredes.js) ----
    Acab.torre.forEach(desenhar);
    /* ---------- INTERIOR: escada dog-leg (dois lances em U) + poço + lobby ----------
       O contrato geométrico é `nexus.info` (NEXUS_INTERIOR: test/tower-interior.
       test.js) e `nexus.ops`, a lista ordenada do que existe lá dentro — cada
       op traz a parede/plataforma que gera. Aqui só se DESENHA, e todo o VISUAL
       vai pro cityInteriorMesh (some no evento de destruição, ver cityVisual). */
    const { half: HALF, zMid, zBot, railHeight: RAILH, slabT: SLABT } = nexus.info;
    const _ic = new THREE.Color();
    const iBox = (w, h, d, x, y, z, hex) => { // caixa vertex-color no mesh interior
      const g = new THREE.BoxGeometry(w, h, d); g.translate(cx + x, y, cz + z);
      paintGeometry(g, _ic.setHex(hex)); cityInteriorGeos.push(g);
    };
    const iLamp = (w, d, x, y, z) => { // luminária emissiva (mesh separada)
      const g = new THREE.BoxGeometry(w, 0.1, d); g.translate(cx + x, y, cz + z);
      paintGeometry(g, _sc.setHex(LUZ_FRIA));
      cityInteriorLampGeos.push(g);
    };
    // cilindro deitado no eixo x (o tubo da bazuca, o foguete); `n` lados
    const iTubo = (r, len, x, y, z, hex, n = 10, r1 = r) => {
      const g = new THREE.CylinderGeometry(r1, r, len, n); g.rotateZ(Math.PI / 2); g.translate(cx + x, y, cz + z);
      paintGeometry(g, _ic.setHex(hex)); cityInteriorGeos.push(g);
    };
    const iCilindro = (r, h, x, y, z, hex, n = 10, r1 = r) => {
      const g = new THREE.CylinderGeometry(r1, r, h, n); g.translate(cx + x, y, cz + z);
      paintGeometry(g, _ic.setHex(hex)); cityInteriorGeos.push(g);
    };
    // o que `desenha` põe no interior passa para a malha que sai da caixa com a arma (porBazuca)
    const levavel = desenha => { const n = cityInteriorGeos.length; desenha(); bazucaGeos.push(...cityInteriorGeos.splice(n)); };
    /* o que a caixa da bazuca tem de desenho fino (js/paredes.js, caixaDaBazuca, tem as paredes):
       mira e punho do tubo, a faixa de perigo, as luzes âmbar da tampa, o contorno no piso e os
       foguetes em pé no estojo. Foguetes: os do arsenal (deps.foguetesNaCaixa), até 6 à vista */
    function caixaDaBazuca(bx, bz) {
      const C = Paredes.CAIXA_BAZUCA, E = C.estojo, T = towerTopY, yT = T + C.palete + 0.05 + 0.1 + 0.075, zT = bz - 0.08;
      levavel(() => {
        iTubo(0.09, 0.14, bx + 0.55, yT, zT, 0x1d241c, 14);                       // boca
        iTubo(0.085, 0.1, bx - 0.56, yT, zT, 0x1d241c, 14);                       // culatra
        iBox(0.16, 0.07, 0.05, bx + 0.12, yT + 0.105, zT, 0x15181c);             // mira
        iBox(0.05, 0.13, 0.04, bx - 0.05, yT - 0.11, zT, 0x15181c);              // punho
      });
      for (const [y, hex] of [[T + C.alto - 0.1, 0xd9a21f], [T + C.alto - 0.16, 0x16181b], [T + C.alto - 0.22, 0xd9a21f]])
        iBox(2 * C.meioX + 0.004, 0.05, 0.004, bx, y, bz - C.meioZ - 0.002, hex);  // faixa de perigo na frente
      iBox(0.5, 0.006, 0.24, bx - 0.25, T + C.alto - 0.05 + 0.003, bz - C.meioZ + 0.08, 0xc9ced2);   // etiqueta na borda
      for (const lx of [-0.45, 0.45])                                             // luzes âmbar na face de dentro da tampa
        painelAceso({ x0: bx + lx - 0.16, x1: bx + lx + 0.16, z0: bz + C.meioZ - 0.002, z1: bz + C.meioZ, y0: T + C.alto + 0.36, y1: T + C.alto + 0.5, fora: -1 }, NF + 1);
      painelAceso({ x0: bx - 0.6, x1: bx + 0.6, z0: bz + C.meioZ + 0.04, z1: bz + C.meioZ + 0.042, y0: T + C.alto + C.tampa - 0.06, y1: T + C.alto + C.tampa - 0.02, fora: 1 }, NF + 1);
      // contorno amarelo no piso, em volta do palete
      for (const [w, d, x, z] of [[2.7, 0.08, bx - 0.35, bz - 0.62], [2.7, 0.08, bx - 0.35, bz + 0.62], [0.08, 1.16, bx - 1.66, bz], [0.08, 1.16, bx + 0.96, bz]])
        iBox(w, 0.008, d, x, T + 0.006, z, 0xd9a21f);
      // foguetes em pé no estojo: furo escuro, corpo verde, cinta e ogiva
      const n = Math.max(0, Math.min(6, deps.foguetesNaCaixa ?? 5)), ex = bx + E.dx, yE = T + E.alto;
      for (let i = 0; i < 6; i++) {
        const fx = ex + (i % 3 - 1) * 0.16, fz = bz + (i < 3 ? -0.1 : 0.1);
        iBox(0.1, 0.004, 0.1, fx, yE + 0.002, fz, 0x0d0f12);
        if (i < n) levavel(() => {
          iCilindro(0.042, 0.3, fx, yE + 0.15, fz, 0x46553c, 10);
          iCilindro(0.044, 0.03, fx, yE + 0.25, fz, 0xd9a21f, 10);
          iCilindro(0.004, 0.13, fx, yE + 0.365, fz, 0x5a6066, 10, 0.042);
        });
      }
    }
    // laje/patamar: desenho + plataforma pisável (a parede noCollide já está em walls)
    const iSlab = ({ x0, x1, z0, z1, y, plataforma, cor }, hex = cor || 0x9297a0) => {
      iBox(x1 - x0, SLABT, z1 - z0, (x0 + x1) / 2, y - SLABT / 2, (z0 + z1) / 2, hex);
      platforms.push(plataforma);
    };
    // corrimão horizontal (barra sup+méd + prumos); o colisor fino já está em walls
    const railRun = ({ x0, x1, z0, z1, yb }) => {
      const horiz = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
      const len = horiz ? (x1 - x0) : (z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, hex = 0x9aa1ab;
      if (horiz) { iBox(len, 0.06, 0.06, mx, yb + RAILH, mz, hex); iBox(len, 0.05, 0.05, mx, yb + RAILH * 0.5, mz, hex); }
      else { iBox(0.06, 0.06, len, mx, yb + RAILH, mz, hex); iBox(0.05, 0.05, len, mx, yb + RAILH * 0.5, mz, hex); }
      const n = Math.max(2, Math.round(Math.abs(len) / 1.1));
      for (let i = 0; i <= n; i++) { const f = i / n;
        iBox(0.06, RAILH, 0.06, horiz ? x0 + (x1 - x0) * f : mx, yb + RAILH / 2, horiz ? mz : z0 + (z1 - z0) * f, hex); }
    };
    // corrimão inclinado acompanhando um lance (x fixo; norte->sul: yN->yS)
    const railSlope = ({ x, yN, yS }) => {
      const dz = zBot - zMid, dy = yS - yN, len = Math.hypot(dz, dy), hex = 0x9aa1ab;
      const g = new THREE.BoxGeometry(0.06, 0.06, len);
      g.rotateX(-Math.atan2(dy, dz)); g.translate(cx + x, (yN + yS) / 2 + RAILH, cz + (zMid + zBot) / 2);
      paintGeometry(g, _ic.setHex(hex)); cityInteriorGeos.push(g);
      for (let i = 0; i <= 5; i++) { const t = i / 5; iBox(0.06, RAILH, 0.06, x, yN + dy * t + RAILH / 2, zMid + dz * t, hex); }
    };
    // um lance: a rampa lógica contínua (colisão SUAVE); os degraus vêm a seguir
    const flight = ({ plataforma }) => platforms.push(plataforma);
    // degrau: desenhado com a MESMA caixa que barra a bala (js/paredes.js)
    const degrau = d => iBox(d.x1 - d.x0, d.y1 - d.y0, d.z1 - d.z0, (d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2, (d.z0 + d.z1) / 2, 0x83888f);

    heliSpot = { x: cx, y: towerTopY, z: cz };
    bazookaSpot = { x: cx + Paredes.BAZUCA_NO_TERRACO.x, y: towerTopY, z: cz + Paredes.BAZUCA_NO_TERRACO.z };
    // painéis internos (escondem a fachada externa vista por dentro) — sem colisão
    const panelH = NF * fh, panelY = gy + panelH / 2, panelC = 0x565b64;
    iBox(2 * HALF, panelH, 0.08, 0, panelY, -HALF + 0.08, panelC);   // norte
    iBox(0.08, panelH, 2 * HALF, -HALF + 0.08, panelY, 0, panelC);   // oeste
    iBox(0.08, panelH, 2 * HALF, HALF - 0.08, panelY, 0, panelC);    // leste
    iBox(HALF - 2.4, panelH, 0.08, -(HALF + 2.4) / 2, panelY, HALF - 0.08, panelC); // sul-esq (evita porta)
    iBox(HALF - 2.4, panelH, 0.08, (HALF + 2.4) / 2, panelY, HALF - 0.08, panelC);  // sul-dir
    iBox(4.9, panelH - fh, 0.08, 0, gy + fh + (panelH - fh) / 2, HALF - 0.08, panelC); // sul, acima da porta
    // o piso do saguão e a soleira são lajes das ops (js/paredes.js); os 4 pilares também
    // numeração dos andares: 1 atlas em CanvasTexture (planos mesclados = 1 draw call)
    // e, na faixa de baixo, os letreiros dos prédios sem loja mobiliada (js/paredes.js, frenteDoTerreo)
    const signCv = document.createElement('canvas'); signCv.width = 64 * (NF + 2); signCv.height = ATLAS_H;
    const sctx = signCv.getContext('2d');
    sctx.fillStyle = '#0b0e13'; sctx.fillRect(0, 0, signCv.width, signCv.height);
    sctx.fillStyle = '#8fd8ff'; sctx.font = 'bold 40px sans-serif'; sctx.textAlign = 'center'; sctx.textBaseline = 'middle';
    for (let f = 1; f <= NF; f++) sctx.fillText(String(f), (f - 0.5) * 64, 36);
    { let s = 7; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;      // luzes de rack
      for (let y = 3; y < 62; y += 5) for (let x = 4; x < 60; x += 6) if (r() < 0.55) { sctx.fillStyle = ['#35e07a', '#35e07a', '#4fb8ff', '#ffb23e'][(r() * 4) | 0]; sctx.fillRect(NF * 64 + x, y, 3, 2); }
      sctx.fillStyle = '#ffb23e'; sctx.fillRect((NF + 1) * 64, 0, 64, 64); }              // baliza
    letreirosDasLojas(sctx, signCv.width);
    cityInteriorSignTex = new THREE.CanvasTexture(signCv); cityInteriorSignTex.colorSpace = THREE.SRGBColorSpace; cityInteriorSignTex.anisotropy = 4;
    const floorSign = ({ andar: f, x, y, z }) => {                  // placa do andar f, olhando pro leste (+x)
      const g = new THREE.PlaneGeometry(0.9, 0.9);
      const u = g.attributes.uv, c0 = (f - 1) / (NF + 2), c1 = f / (NF + 2);
      for (let i = 0; i < u.count; i++) u.setXY(i, c0 + u.getX(i) * (c1 - c0), faixaDosNumeros(u.getY(i)));
      g.rotateY(Math.PI / 2); g.translate(cx + x, y, cz + z);
      cityInteriorSignGeos.push(g);
    };
    /* um letreiro ou placa: `q` é o retângulo dele no atlas (px), virado para a face */
    const VIRA = { S: 0, E: Math.PI / 2, N: Math.PI, O: -Math.PI / 2 };
    const cartaz = (q, w, h, x, y, z, face) => {
      const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv;
      for (let i = 0; i < u.count; i++) u.setXY(i, (q.x + u.getX(i) * q.w) / signCv.width, 1 - (q.y + (1 - u.getY(i)) * q.h) / ATLAS_H);
      g.rotateY(VIRA[face]); g.translate(x, y, z);
      cityInteriorSignGeos.push(g);
    };
    const nomesNoAtlas = new Map();
    const letreiroDe = (nome, fundo, tinta) => {
      if (nomesNoAtlas.has(nome)) return nomesNoAtlas.get(nome);
      const i = nomesNoAtlas.size, q = { x: (i % 2) * signCv.width / 2, y: FAIXA_NOMES + (i >> 1) * 64, w: signCv.width / 2, h: 64 };
      sctx.fillStyle = fundo; sctx.fillRect(q.x, q.y, q.w, q.h);
      sctx.fillStyle = tinta; sctx.font = 'bold 46px sans-serif';
      sctx.fillText(nome, q.x + q.w / 2, q.y + 35, q.w - 24);
      nomesNoAtlas.set(nome, q);
      return q;
    };
    for (const pr of Acab.predios) for (const p of pr.pecas) {
      if (!p.letreiro) continue;
      const { nome, face } = p.letreiro, deX = face === 'N' || face === 'S', s = face === 'S' || face === 'E' ? 1 : -1;
      const q = letreiroDe(nome, '#' + p.cor.toString(16).padStart(6, '0'), '#fff4d8');
      const h = p.h - 0.08, w = Math.min((deX ? p.w : p.d) - 0.3, h * q.w / q.h);
      cartaz(q, w, h,
        p.x + (deX ? 0 : s * (p.w / 2 + 0.012)), p.y, p.z + (deX ? s * (p.d / 2 + 0.012) : 0), face);
    }
    // pilares, andares, escada, luzes e numeração — na ordem de js/paredes.js
    const desenhaOp = {
      pilar: op => iBox(0.5, panelH, 0.5, op.px, panelY, op.pz, 0x6b7079), // pilar visual (full-height)
      laje: op => iSlab(op),
      // rampa da porta: pisável (a lerp do groundAt) + a laje inclinada que se vê
      rampaPorta: op => {
        platforms.push(op.plataforma);
        const dz = op.z1 - op.z0, dy = op.y1 - op.y0, len = Math.hypot(dz, dy);
        const g = new THREE.BoxGeometry(op.x1 - op.x0, 0.1, len);
        g.rotateX(-Math.atan2(dy, dz));
        g.translate(cx + (op.x0 + op.x1) / 2, (op.y0 + op.y1) / 2 - 0.05, cz + (op.z0 + op.z1) / 2);
        paintGeometry(g, _ic.setHex(0x3d434c)); cityInteriorGeos.push(g);
      },
      mureta: op => iBox(op.x1 - op.x0, op.y1 - op.y0, op.z1 - op.z0, (op.x0 + op.x1) / 2, (op.y0 + op.y1) / 2, (op.z0 + op.z1) / 2, 0x5a616b),
      corrimao: op => railRun(op),
      lance: op => flight(op),
      degrau: op => degrau(op),
      corrimaoInclinado: op => railSlope(op),
      luminaria: op => iLamp(op.w, op.d, op.x, op.y, op.z),
      placa: op => { floorSign(op); for (const s of [-1, 1]) iBox(0.03, 3.16 - 2.75, 0.03, op.x - 0.02, op.y + 0.45 + 0.205, op.z + s * 0.3, 0x3a4048); },
      muro: op => iBox(op.x1 - op.x0, op.y1 - op.y0, op.z1 - op.z0, (op.x0 + op.x1) / 2, (op.y0 + op.y1) / 2, (op.z0 + op.z1) / 2, op.cor),
      movel: op => {
        if (op.modo === 'l') return painelAceso(op);
        iBox(op.x1 - op.x0, op.y1 - op.y0, op.z1 - op.z0, (op.x0 + op.x1) / 2, (op.y0 + op.y1) / 2, (op.z0 + op.z1) / 2, op.cor);
        if (op.plataforma) platforms.push(op.plataforma);
      },
    };
    // painel aceso (rack, baliza): célula do atlas das placas, plano na face de fora
    function painelAceso(op, celula = NF) {
      const dx = op.x1 - op.x0, dz = op.z1 - op.z0, fino = dx < dz;
      const g = new THREE.PlaneGeometry(fino ? dz : dx, op.y1 - op.y0), u = g.attributes.uv;
      for (let i = 0; i < u.count; i++) u.setXY(i, (celula + 0.03 + u.getX(i) * 0.94) / (NF + 2), faixaDosNumeros(u.getY(i)));
      const fora = op.fora || (fino ? Math.sign((op.x0 + op.x1) / 2 - op.cx0) : Math.sign((op.z0 + op.z1) / 2 - op.cz0)) || 1;
      if (fino) g.rotateY(fora > 0 ? Math.PI / 2 : -Math.PI / 2); else if (fora < 0) g.rotateY(Math.PI);
      g.translate(cx + (op.x0 + op.x1) / 2, (op.y0 + op.y1) / 2, cz + (op.z0 + op.z1) / 2);
      cityInteriorSignGeos.push(g);
    }
    for (const op of nexus.ops) desenhaOp[op.tipo](op);
    // ---- TELHADO: heliponto (o deck e o guarda-corpo do poço são ops) ----
    const padGeo = new THREE.CylinderGeometry(5.2, 5.2, 0.1, 24); padGeo.translate(cx, towerTopY + 0.06, cz);
    paintGeometry(padGeo, _ic.setHex(0x32363d)); cityInteriorGeos.push(padGeo);
    iBox(3.4, 0.06, 0.7, 0, towerTopY + 0.12, 0, 0xe8eef4);         // "H"
    iBox(0.7, 0.06, 2.6, -1.35, towerTopY + 0.12, 0, 0xe8eef4);
    iBox(0.7, 0.06, 2.6, 1.35, towerTopY + 0.12, 0, 0xe8eef4);
    const aro = new THREE.RingGeometry(4.7, 4.95, 40); aro.rotateX(-Math.PI / 2); aro.translate(cx, towerTopY + 0.115, cz);
    paintGeometry(aro, _ic.setHex(0xe0b03a)); cityInteriorGeos.push(aro);
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2, x = Math.cos(a) * 5.5, z = Math.sin(a) * 5.5;
      iBox(0.2, 0.1, 0.2, x, towerTopY + 0.05, z, 0x2b2f36);
      for (const [w, d, ox, oz, f] of [[0.16, 0, 0, 0.101, 1], [0.16, 0, 0, -0.101, -1], [0, 0.16, 0.101, 0, 1], [0, 0.16, -0.101, 0, -1]])
        painelAceso({ x0: x + ox - w / 2, x1: x + ox + w / 2, z0: z + oz - d / 2, z1: z + oz + d / 2, y0: towerTopY + 0.02, y1: towerTopY + 0.08, fora: f }, NF + 1);
      const t = new THREE.PlaneGeometry(0.16, 0.16), u = t.attributes.uv; for (let j = 0; j < 4; j++) u.setXY(j, (NF + 1.5) / (NF + 2), faixaDosNumeros(0.5));
      t.rotateX(-Math.PI / 2); t.translate(cx + x, towerTopY + 0.102, cz + z); cityInteriorSignGeos.push(t); }
    { const C = nexus.info.casa, y0 = gy + panelH, y1 = towerTopY + C.pe, ym = (y0 + y1) / 2, h = y1 - y0;
      iBox(C.x1 - C.e / 2 + HALF, h, 0.08, (C.x1 - C.e / 2 - HALF) / 2, ym, -HALF + 0.08, panelC);   // acaba no miolo da parede, não na face
      iBox(0.08, h, C.z1 - C.e / 2 + HALF, -HALF + 0.08, ym, (C.z1 - C.e / 2 - HALF) / 2, panelC); }
    // parapeitos, caixa da bazuca, antena e casa de máquinas: js/paredes.js
    // (acabamento: barram bala)
    for (const p of Acab.topo) {
      if (p.tubo) levavel(() => iTubo(p.tubo, p.w, p.x - cx, p.y, p.z - cz, p.cor, 14));
      else if (p.malha === 'interior') iBox(p.w, p.h, p.d, p.x - cx, p.y, p.z - cz, p.cor);
      else desenhar(p);
    }
    caixaDaBazuca(bazookaSpot.x - cx, bazookaSpot.z - cz);
    // inimigos de terno em andares alternados (sorteio das construções: variedade por seed)
    for (const c of plano.campsNexus) enemyCamps.push({ ...c });
  }

  /* ================= BASES MILITARES ================= */
  /* muro, sacos de areia e caixotes vêm de js/paredes.js (pecasBase); guardas
     e o giro do caminhão, do mesmo sorteio (plano). */
  const baseSites = [];
  function mbase(b, pecas, quartel) {
    const cx = b.x, cz = b.z;
    baseSites.push({ x: cx, z: cz, cleared: false });
    desenhar(pecas);
    /* o acabamento (js/base-militar.js): barracas, contêiner, guarita, rádio sob a rede... Eram três
       pares de tábuas cruzadas num pátio vazio */
    desenhar(quartel.pecas.filter(p => !p.oculta && !dePerto(p)));
    recheios.push({ x: cx, y: b.y, z: cz, pecas: quartel.pecas.filter(dePerto) });
    for (const t of barracasDaBase(b, heightAt)) telhar(t);
    telhar(redeDaBase(b, heightAt));
    // guardas + caminhão
    for (const g of b.guardas) enemyCamps.push({ x: g.x, z: g.z, army: true });
    carSpots.push({ x: cx, z: cz - 4, ry: b.caminhaoRy, type: 'truck' });
    chestSpots.push({ x: cx - 5, z: cz - 8 });
  }
  plano.bases.forEach((b, i) => mbase(b, mundo.pecas.bases[i], mundo.pecas.quarteis[i]));
  // guarita, holofotes e antena acendem à noite na malha dos letreiros da pista: nenhum comando a mais
  scene.getObjectByName('letreirosDaPista')?.userData.acender(mundo.pecas.quarteis.flatMap(q => q.luzes));
  // a ponte da estrada: desenho e piso (as paredes já vieram do dado)
  const pista = pistaDoRelevo(heightAt), paradas = pista && paradasDe(pista, heightAt);
  const assada = criarLuzAssada(THREE, paradas ? paradas.luzes : []);
  if (pista) {
    desenhar(mundo.pecas.ponte); platforms.push(pisoDaPonte(pista.ponte));
    // as paradas e os móveis da pista entram NESTA malha: nenhum comando a mais
    const moveis = moveisDe(pista, heightAt);
    // carros para dirigir nas paradas, DEPOIS dos caminhões: o índice na frota é a identidade no protocolo
    for (const v of paradas.vagas) carSpots.push({ x: v.x, z: v.z, ry: v.ry, type: { buggy: 'buggy', caminhao: 'truck', esportivo: 'sport2' }[v.tipo], pista: true });
    // o de perto tem malha própria, mais abaixo; o que uma lâmpada alcança é cortado em faces menores (js/luzassada.js)
    for (const p of mundo.pecas.paradas) if (!p.oculta && !dePerto(p)) sbox(p.w, p.h, p.d, p.x, p.y, p.z, p.cor, assada.perto(p.x, p.z, -3) ? assada.partes : null);
    recheios.push(...paradas.recheios.map(r => ({ x: r.x, y: r.y, z: r.z, pecas: r.desenho, vidros: r.vidros })));
    for (const m of [...paradas.malhas, ...moveis.malhas]) malhaCrua(m.tris, m.cor);
    for (const p of paradas.pisos) platforms.push(p);
    for (const l of paradas.lugares) if (l.bau) {
      chestSpots.push({ x: l.bau.x, z: l.bau.z });
      poiMarks.push({ x: l.x, z: l.z, color: 0xffc14d, kind: 'parada' });
    }
  }
  fieldRoofs.push(...climaDoCampo({ plano, pecas: mundo.pecas, paradas, heightAt }));
  /* O MORRO DO VAGALUME (js/favela.js): as paredes já vieram do dado. Aqui entram os
     pisos, as cobertas e o desenho, em malha própria (js/faveladesenho.js) */
  const morro = montadaDe(heightAt), favela = morro && { montada: morro, desenho: desenharFavela({ scene, montada: morro, heightAt, csmMat, celular: deps.celular, subir: deps.subirTextura }) };
  if (morro) {
    for (const p of morro.pisos) platforms.push(p);
    for (const t of morro.telhados) fieldRoofs.push({ x0: t.x0, x1: t.x1, z0: t.z0, z1: t.z1, roofY: t.y });
    for (const b of morro.baus) chestSpots.push({ x: b.x, y: b.y, z: b.z });
    poiMarks.push({ x: morro.lugar.x, z: morro.lugar.z, color: 0xff8f3d, kind: 'favela' });
  }
  chestSpots.push({ x: 5, z: 0.5 });

  const merged = BufferGeometryUtils.mergeGeometries(geos);
  const mesh = new THREE.Mesh(assada.assar(merged), receberLuzAssada(csmMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 })), scene));
  mesh.name = 'estruturas'; // QA: test/predios-desenho.test.js mede o vão nesta malha
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  /* o recheio e o enfeite de cada lugar (js/mobilia-estrada.js, `dePerto`): uma malha
     por lugar, que só se desenha a menos de RECHEIO_PERTO e não faz sombra. Mesmo material
     (e mesmos atributos) da malha das construções: nenhum programa novo no meio da partida */
  for (const r of recheios) {
    const gs = [], q = { malha: null, pecas: [], vidros: r.vidros || [] };
    let v0 = 0;
    for (const p of r.pecas) {
      const g = new THREE.BoxGeometry(p.w, p.h, p.d);
      g.translate(p.x - r.x, p.y - r.y, p.z - r.z);
      paintGeometry(g, _sc.setHex(p.cor));
      gs.push(g);
      if (p.quebra && !p.solida) q.pecas.push({ p, v0, n: g.attributes.position.count });
      v0 += g.attributes.position.count;
    }
    const m = new THREE.Mesh(assada.assar(BufferGeometryUtils.mergeGeometries(gs), r.x, r.y, r.z), mesh.material);
    m.name = 'recheio'; m.castShadow = false; m.receiveShadow = true;
    if (q.pecas.length || q.vidros.length) { q.malha = m; quebraveis.push(q); }
    const lod = new THREE.LOD();
    lod.name = 'recheioDaParada';
    lod.position.set(r.x, r.y, r.z);
    lod.addLevel(pularEscondido(m), 0); lod.addLevel(new THREE.Object3D(), RECHEIO_PERTO);
    scene.add(lod); lod.updateMatrixWorld(true);   // quem o acende é o desenho, depois da varredura: a matriz já nasce certa
  }
  // O forte antigo continua sendo construído acima, numa fonte separada e
  // sempre oculta (castle.js a recebe como `legacyRoot`). O fallback ativo é
  // gerado dos colliders novos em castle.js.
  const fortFallbackMesh = new THREE.Mesh(
    BufferGeometryUtils.mergeGeometries(fortGeos),
    csmMat(new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.85, metalness: 0.02,
    })),
  );
  fortFallbackMesh.name = 'bossCastleLegacySource';
  fortFallbackMesh.castShadow = fortFallbackMesh.receiveShadow = true;
  scene.add(fortFallbackMesh);
  const legacyFortY = heightAt(FORT_POS.x, FORT_POS.z);
  const castle = createCastle({
    center: FORT_POS,
    heightAt,
    scene,
    csmMat,
    noSeed,
    legacyRoot: fortFallbackMesh,
    legacyFlags: flags,
    legacyFlames: flames,
    walls,
    platforms,
    fieldRoofs,
  });
  const fortLift = castle.originY - legacyFortY;
  fortFallbackMesh.position.y = fortLift;
  for (const obj of flags) obj.position.y += fortLift;
  for (const obj of flames) obj.position.y += fortLift;
  /* O QUE TAPA VEM ANTES NA MALHA. O chão é o primeiro da lista; desenhado na ordem
     dela, calçada, asfalto e faixa eram sombreados debaixo do prédio que os cobre, e
     a parede debaixo da loja. Ao contrário, em 16 olhares, cada pixel é sombreado
     1,54 vez em média, não 1,80 (no cruzamento, 1,13 e não 1,92). */
  const deTrasParaAFrente = lista => BufferGeometryUtils.mergeGeometries([...lista].reverse());
  const cityMesh = new THREE.Mesh(deTrasParaAFrente(cityGeos), cityMat);
  cityMesh.name = 'cityMesh'; // QA: fachadas texturizadas
  cityMesh.castShadow = cityMesh.receiveShadow = true;
  scene.add(cityMesh);
  // trim urbano (térreos, entradas, parapeitos, coberturas, mobiliário): mesh
  // vertex-color própria pra sumir junto no evento de destruição.
  const cityTrimMat = peleUrbana(THREE, csmMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 })), { gy: cityGY });
  const cityTrimMesh = new THREE.Mesh(deTrasParaAFrente(cityTrimGeos), cityTrimMat);
  cityTrimMesh.name = 'cityTrimMesh'; // QA: pavimento e detalhe urbano
  cityTrimMesh.castShadow = cityTrimMesh.receiveShadow = true;
  scene.add(cityTrimMesh);
  // INTERIOR intacto da Torre Nexus (lajes, degraus, patamares, corrimãos, pilares,
  // painéis, heliponto): meshes próprias pra sumir junto no evento de destruição
  // (antes o visual ia pro `mesh` global e ficava FLUTUANDO após city.destroy()).
  // emissive baixo de auto-iluminação: o interior fechado quase não recebe luz à
  // noite; sem isto ficava preto. Sutil de dia, legível à noite.
  const cityInteriorMesh = new THREE.Mesh(deTrasParaAFrente(cityInteriorGeos),
    csmMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04,
      emissive: 0x3b4552, emissiveIntensity: 1.5 })));
  cityInteriorMesh.name = 'cityInteriorMesh';
  cityInteriorMesh.castShadow = cityInteriorMesh.receiveShadow = true;
  /* A BAZUCA SAI DA CAIXA QUANDO VAI PARA A MÃO (js/interact.js diz quando). Ela e os foguetes
     continuavam desenhados no terraço, como se ninguém os tivesse pegado. Filha do interior: some
     com ele quando a cidade cai. Sem o tubo, a bala desce até a espuma */
  const bazuca = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(bazucaGeos), cityInteriorMesh.material);
  bazuca.name = 'bazucaNaCaixa';
  bazuca.castShadow = bazuca.receiveShadow = true;
  cityInteriorMesh.add(bazuca);
  const paredeDaBazuca = walls.find(w => w.acabamento === 'torre/bazuca');
  function porBazuca(sim) { bazuca.visible = sim; paredeDaBazuca.noBullet = !sim; invalidateWallCache(); }
  const cityInteriorLampMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(cityInteriorLampGeos),
    new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.4, 2.4, 2.4) }));   // só luz: não paga iluminação
  cityInteriorLampMesh.name = 'cityInteriorLampMesh';
  const cityInteriorSignMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(cityInteriorSignGeos),
    new THREE.MeshBasicMaterial({ map: cityInteriorSignTex, transparent: false }));
  cityInteriorSignMesh.name = 'cityInteriorSignMesh';
  scene.add(cityInteriorMesh, cityInteriorLampMesh, cityInteriorSignMesh);
  /* os móveis das quatro lojas numa malha só, que some quando a cidade fica longe (THREE.LOD: o
     renderer escolhe o nível pela câmera que desenha, também no headset), sem sombra. O emissivo é
     mais fraco e quente que o do interior da Torre (que deixava a madeira escura azulada); o
     programa é o mesmo, então nada compila quando a loja aparece */
  const recheioMat = csmMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04,
    emissive: 0x2a241c, emissiveIntensity: 1.0 }));
  const moveisDasLojas = new THREE.LOD();
  moveisDasLojas.name = 'loja-moveis';
  moveisDasLojas.userData.centros = recheiosDasLojas.map(({ loja }) => loja.centro);   // QA: test/malha-desenhada/recheio-longe.js
  for (const { loja } of recheiosDasLojas) moveisDasLojas.position.addScaledVector(loja.centro, 1 / recheiosDasLojas.length);
  {
    const c = moveisDasLojas.position, longe = Math.max(...recheiosDasLojas.map(({ loja }) => c.distanceTo(loja.centro)));
    const mesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(recheiosDasLojas.flatMap(({ loja, geos }) =>
      geos.map(g => g.translate(loja.centro.x - c.x, loja.centro.y - c.y, loja.centro.z - c.z)))), recheioMat);
    mesh.name = 'recheio-lojas';
    let v0 = 0;   // uma entrada por loja, todas na mesma malha
    for (const { loja, geos, marcas } of recheiosDasLojas) {
      const q = { malha: mesh, pecas: [], vidros: loja.vidros || [], loja: loja.nome };
      geos.forEach((g, i) => { const n = g.attributes.position.count; if (marcas[i]) q.pecas.push({ p: marcas[i], v0, n }); v0 += n; });
      if (q.pecas.length || q.vidros.length) quebraveis.push(q);
    }
    mesh.castShadow = false; mesh.receiveShadow = true;
    moveisDasLojas.addLevel(mesh, 0);
    moveisDasLojas.addLevel(new THREE.Object3D(), RECHEIO_PERTO + longe, 0.1);   // histerese: quem para na borda não vê piscar
    scene.add(moveisDasLojas);
  }
  // visuais urbanos escondidos/mostrados atomicamente no evento
  const cityVisual = [cityMesh, cityTrimMesh,
    cityInteriorMesh, cityInteriorLampMesh, cityInteriorSignMesh, moveisDasLojas];

  /* bala, visada e corpo contra as paredes: a grade de js/paredes.js sobre esta mesma lista,
     que recebe push e splice em jogo (ruínas da cidade, castelo, cofre, QA) */
  const { raio: rayHit, segmentoBloqueado: segBlocked, empurrar: collide, emVolta: paredesEmVolta, invalidar: invalidateWallCache } = Paredes.criarConsultaParedes(walls);

  /* ============ DESTRUIÇÃO DA CIDADE — módulo fundo, interface pequena ============
     Registro de tudo que é urbano (walls/platforms marcados city:true, corpos
     CANNON registrados pelo game.js) + versão destruída construída JÁ NO BOOT
     (invisível). destroy()/restore() trocam visual e colisão do mundo inteiro
     de forma atômica: jogador, bala (rayHit), telhados e física dos veículos. */
  const cityRuins = new THREE.Group();
  cityRuins.name = 'cidadeDestruida';
  pularEscondido(cityRuins).visible = false;
  // colisores simplificados dos escombros (poucos): js/paredes.js, porque o
  // servidor/bots precisam deles quando a cidade cai
  const ruinWalls = mundo.escombros;
  {
    // PRNG PRÓPRIO do DESENHO das ruínas (inclinação, vigas, entulho): nada
    // daqui vira parede, e o stream seedado nem está instalado (noSeed)
    let _rs = 0xC1DADE;
    const _rr = () => (_rs = (_rs * 1664525 + 1013904223) >>> 0) / 4294967296;
    const rand = (a = 1, b) => (b === undefined ? _rr() * a : a + _rr() * (b - a));
    const cx = CITY.x, cz = CITY.z, gy = heightAt(cx, cz);
    const mRuina = csmMat(new THREE.MeshStandardMaterial({ color: 0x2e2c2a, roughness: 0.95 }));
    const mQueim = csmMat(new THREE.MeshStandardMaterial({ color: 0x191715, roughness: 1 }));
    const mViga = new THREE.MeshStandardMaterial({ color: 0x4a3f34, roughness: 0.7, metalness: 0.5 });
    const mFogo = new THREE.MeshStandardMaterial({ color: 0x200800, emissive: 0xff7a2e, emissiveIntensity: 3 });
    /* chão urbano escurecido + "rachaduras" (faixas escuras finas).
       TUDO aqui embaixo pousa no terreno LOCAL, não no gy do centro: o disco
       tem 88 m de raio e só os ~62 m centrais são o platô urbano — do 62 pro 88
       o terreno volta ao natural e uma laje plana em gy chegava a FLUTUAR ~5 m
       (medido em 10 seeds). RingGeometry no lugar de CircleGeometry dá os anéis
       intermediários pra malha seguir o relevo. */
    // 160×26: passo radial ~3,4 m e arco ~3,5 m na borda, ambos MENORES que a
    // célula de 5 m do terreno — sem isso a corda entre dois anéis mergulhava
    // abaixo do relevo e o terreno furava o decalque.
    const chaoGeo = new THREE.RingGeometry(0.6, 88, 160, 26);
    const chao = new THREE.Mesh(chaoGeo,
      new THREE.MeshStandardMaterial({ color: 0x14120f, roughness: 1, transparent: true, opacity: 0.85 }));
    chao.name = 'chaoRuinas';
    chao.rotation.x = -Math.PI / 2;
    chao.position.set(cx, gy + 0.05, cz);
    { // rotação -90° em X manda (x,y,z) local pra (x, z, -y) no mundo
      const p = chaoGeo.attributes.position;
      for (let i = 0; i < p.count; i++)
        p.setZ(i, heightAt(cx + p.getX(i), cz - p.getY(i)) - gy);
      p.needsUpdate = true;
      chaoGeo.computeVertexNormals();
      chaoGeo.computeBoundingSphere();
    }
    cityRuins.add(chao);
    for (let i = 0; i < 10; i++) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(rand(14, 40), rand(0.5, 1.2)),
        new THREE.MeshBasicMaterial({ color: 0x050505 }));
      r.rotation.x = -Math.PI / 2;
      r.rotation.z = rand(TAU);
      const rx = cx + rand(-70, 70), rz = cz + rand(-70, 70); // MESMA ordem de rand
      r.position.set(rx, heightAt(rx, rz) + 0.07, rz);
      cityRuins.add(r);
    }
    // stubs dos prédios: metade inferior, inclinados e chamuscados + vigas
    // (os 6 primeiros têm colisor BAIXO, 1,6 m, em js/paredes.js: dá pra pular
    // por cima e bala passa por cima — mesmo `sy` do desenho abaixo)
    let li = 0;
    for (const [ox, oz, w, hOrig] of Paredes.LOTES_ESCOMBROS) {
      const h = hOrig * rand(0.28, 0.45);
      const sy = heightAt(cx + ox, cz + oz); // pé do escombro no terreno do lote
      const stub = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 0.95), li % 2 ? mRuina : mQueim);
      stub.position.set(cx + ox, sy + h / 2 - 0.4, cz + oz);
      stub.rotation.z = rand(-0.09, 0.09);
      stub.rotation.x = rand(-0.07, 0.07);
      stub.castShadow = true;
      cityRuins.add(stub);
      for (let v = 0; v < 2; v++) {
        const viga = new THREE.Mesh(new THREE.BoxGeometry(0.28, hOrig * rand(0.4, 0.7), 0.28), mViga);
        const vx = cx + ox + rand(-w / 2, w / 2), vz = cz + oz + rand(-w / 2, w / 2); // MESMA ordem
        viga.position.set(vx, heightAt(vx, vz) + viga.geometry.parameters.height / 2 - 0.3, vz);
        viga.rotation.z = rand(-0.35, 0.35);
        cityRuins.add(viga);
      }
      li++;
    }
    // Torre Nexus severamente danificada: toco alto e torto
    const toco = new THREE.Mesh(new THREE.BoxGeometry(13, 14, 13), mQueim);
    toco.position.set(cx, gy + 6.6, cz);
    toco.rotation.z = 0.12;
    cityRuins.add(toco); // o colisor do toco (13 m) também vem de js/paredes.js
    // entulho instanciado (decorativo, sem física — barato)
    const debGeo = new THREE.BoxGeometry(1, 0.7, 1);
    const deb = new THREE.InstancedMesh(debGeo, mRuina, 120);
    const dm = new THREE.Object3D();
    for (let i = 0; i < 120; i++) {
      const a = rand(TAU), r = rand(4, 84);
      const salto = rand(0, 0.5);                 // MESMA ordem: a, r, salto
      const dx = cx + Math.cos(a) * r, dz = cz + Math.sin(a) * r;
      dm.position.set(dx, heightAt(dx, dz) + salto, dz); // r vai até 84: gy fixo voava
      dm.rotation.set(rand(TAU), rand(TAU), rand(TAU));
      dm.scale.setScalar(rand(0.4, 1.8));
      dm.updateMatrix();
      deb.setMatrixAt(i, dm.matrix);
    }
    deb.castShadow = true;
    cityRuins.add(deb);
    // focos de fogo (cones emissive) + 2 luzes dinâmicas SÓ quando visível
    for (const [fx, fz] of [[-30, -24], [18, 30], [40, 6]]) {
      const fogo = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.6, 6), mFogo);
      fogo.position.set(cx + fx, heightAt(cx + fx, cz + fz) + 0.8, cz + fz);
      cityRuins.add(fogo);
    }
    cityRuins.add(new THREE.PointLight(0xff7a2e, 1.6, 40, 1.4)
      .translateX(cx - 30).translateY(heightAt(cx - 30, cz - 24) + 3).translateZ(cz - 24));
    cityRuins.add(new THREE.PointLight(0xff9a4e, 1.2, 34, 1.4)
      .translateX(cx + 40).translateY(heightAt(cx + 40, cz + 6) + 3).translateZ(cz + 6));
    scene.add(cityRuins);
  }

  const city = {
    center: { x: CITY.x, z: CITY.z },
    radius: 95,
    _state: 'intact',
    _bodies: [],          // corpos CANNON das paredes urbanas (registrados pelo game.js)
    _ruinBodies: [],      // corpos CANNON dos ESCOMBROS (idem, mas entram só no destroy)
    _world: null,
    _savedWalls: [], _savedPlatforms: [],
    containsPoint(x, z) { return Math.hypot(x - CITY.x, z - CITY.z) <= this.radius; },
    getState() { return this._state; },
    setState(st) { if (st === 'destroyed') this.destroy(); else if (st === 'intact') this.restore(); },
    registerBody(b) { this._bodies.push(b); },
    /* Visual urbano criado DEPOIS do worldgen — hoje o cofre dos segredos, que
       nasce dentro de um térreo oco. Quem registra parede com `city: true` sem
       registrar o visual perdia o colisor no evento e deixava o mesh de pé:
       objeto atravessável, ainda clicável a bala, no meio dos escombros. É a
       mesma família do bug já registrado ("visual da laje vaza pro mesh
       global") — por isso a porta de entrada existe aqui, e não em cada módulo. */
    registerVisual(obj) {
      if (!obj) return;
      cityVisual.push(obj);
      if (this._state === 'destroyed') obj.visible = false;
    },
    // Escombro é o espelho da parede urbana: a parede sai do mundo no destroy,
    // o escombro entra. Sem isto o entulho barrava jogador e bala (walls[]) mas
    // o CARRO ATRAVESSAVA — o loop de corpos do game.js só roda no boot.
    registerRuinBody(b) { this._ruinBodies.push(b); },
    bindPhysics(world) { this._world = world; },
    destroy() {
      if (this._state === 'destroyed') return;
      this._state = 'destroyed';
      if (this.onStateChange) this.onStateChange('destroyed'); // ex.: cobertura de chuva cai junto
      for (const m of cityVisual) m.visible = false;
      cityRuins.visible = true;
      // colisão: paredes/plataformas urbanas saem dos arrays COMPARTILHADOS
      this._savedWalls = walls.filter(w => w.city);
      this._savedPlatforms = platforms.filter(p => p.city);
      for (let i = walls.length - 1; i >= 0; i--) if (walls[i].city) walls.splice(i, 1);
      for (let i = platforms.length - 1; i >= 0; i--) if (platforms[i].city) platforms.splice(i, 1);
      for (const rw of ruinWalls) walls.push(rw); // escombros: poucos colisores baixos
      invalidateWallCache(); // o espelho empacotado descreve a cidade em pé
      if (this._world) {
        for (const b of this._bodies) this._world.removeBody(b);
        for (const b of this._ruinBodies) this._world.addBody(b);
      }
    },
    restore() {
      if (this._state === 'intact') return;
      this._state = 'intact';
      if (this.onStateChange) this.onStateChange('intact');
      for (const m of cityVisual) m.visible = true;
      cityRuins.visible = false;
      for (let i = walls.length - 1; i >= 0; i--) if (walls[i].cityRuin) walls.splice(i, 1);
      for (const w of this._savedWalls) walls.push(w);
      for (const p of this._savedPlatforms) platforms.push(p);
      this._savedWalls = []; this._savedPlatforms = [];
      invalidateWallCache();
      if (this._world) {
        for (const b of this._ruinBodies) this._world.removeBody(b);
        for (const b of this._bodies) this._world.addBody(b);
      }
    },
  };

  /* `rayHitParedes`: só as paredes. O game.js troca o `rayHit` pela composição da bala (veículo, vulcão, evento, disco);
     o facho do farol (js/car.js) para na parede, não no carro que passa */
  return { sites, walls, ruinWalls, rayHit, rayHitParedes: rayHit, segBlocked, collide, paredesEmVolta, invalidateWallCache, quebraveis,
    FORT_POS, castle, flames, smokeSpots, towerClearings, cityInteriors, poiMarks, flags, city,
    cityMat, carSpots, enemyCamps, chestSpots, baseSites, heliSpot, bazookaSpot, porBazuca, towerTopY, NEXUS_INTERIOR,
    fieldRoofs, cityRoofs: climaDaCidade(mundo.cidade), favela, somDaParede: Paredes.criarSomDaParede(mundo.pecas) };
}
