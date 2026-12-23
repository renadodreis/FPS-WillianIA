/* ================================================================
   O COMBATE RESPONDE DENTRO DO HEADSET — acertei? matei? de onde veio?

   As três respostas existiam só em DOM (#hitmarker, .dmgnum, #dmgDir,
   #flash), e a sessão imersiva não desenha DOM: em VR o jogador atirava e
   apanhava sem ver NADA. Aqui elas são geometria.

   - MARCA DE ACERTO e NÚMERO nascem NO PONTO ATINGIDO, na profundidade dele.
     Retícula plana perto do rosto daria visão dupla: o olho converge no alvo.
     O tamanho é ANGULAR (vale a 5 m e a 150 m), e o centro da marca é vazado
     para não tapar o que se mira.
   - ARCO DE DANO aponta a DIREÇÃO de quem bateu, recalculada por quadro: ao
     virar a cabeça para o atacante, o arco sobe para o topo. É a convenção
     que o desktop já usa.
   - A periferia avermelha e some em ~0,4 s (js/xr/xrcomfort.js `golpe`).

   NADA daqui move a vista: o tranco de dano do desktop não existe em VR.
   Tudo nasce preguiçoso, na primeira vez que é preciso e só em sessão —
   objeto criado no boot consumiria o `Math.random` seedado do mundo.
   ================================================================ */
import { hitmarkerDuration } from '../hitfeel-core.js';

const GRAU = Math.PI / 180;
export const MARCA_GRAUS = { hit: 1.9, head: 2.4, kill: 3 };
export const MARCA_COR = { hit: 0xffffff, head: 0xffd23f, kill: 0xff3b30 };
export const NUM_GRAUS = 2.2;      // altura do quadro do número
export const NUM_S = 0.75;
export const ARCO_S = 1.2;
export const ARCO_DIST = 1.0, ARCO_RAIO_GRAUS = 15;
const NUMS = 6, ARCOS = 3;
const FRESCO_S = 1.5;              // a marca usa o último ponto atingido até aqui

export function createXrGolpe({ THREE, scene, camera, olho, conforto = null, noSeed = f => f(),
  doc = typeof document === 'undefined' ? null : document }) {
  const _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
  const ponto = new THREE.Vector3();
  let relogio = 0, pontoEm = -9;
  let marca = null, nums = null, arcos = null, iNum = 0, iArco = 0;

  function tela(w, h, pinta) {
    const cv = doc.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'); if (pinta) pinta(ctx, w, h);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    return { ctx, tex };
  }
  function sprite(tex, nome) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true,
      depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    s.name = nome; s.renderOrder = 9970; s.visible = false; s.frustumCulled = false;
    scene.add(s);
    return s;
  }
  function montar() {
    if (marca || !doc) return !!marca;
    noSeed(() => {
      marca = { s: sprite(tela(128, 128, (c, w) => {
        for (const [cor, larg] of [['rgba(0,0,0,.65)', 17], ['#fff', 9]]) {
          c.strokeStyle = cor; c.lineWidth = larg; c.lineCap = 'round'; c.beginPath();
          for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            c.moveTo(w / 2 + x * 22, w / 2 + y * 22); c.lineTo(w / 2 + x * 50, w / 2 + y * 50);
          }
          c.stroke();
        }
      }).tex, 'xrMarcaAcerto'), ate: 0, dur: 1, graus: 1 };
      nums = Array.from({ length: NUMS }, () => {
        const t = tela(160, 80);
        return { ...t, s: sprite(t.tex, 'xrNumeroDano'), pos: new THREE.Vector3(), t0: -9 };
      });
      const arcoTex = tela(256, 256, (c, w) => {
        const r = w * 0.42;
        c.lineCap = 'butt';
        for (let i = -14; i < 14; i++) {        // some nas pontas: setor de ±35°
          const k = 1 - Math.abs(i + 0.5) / 14;
          c.strokeStyle = `rgba(255,58,40,${(0.25 + 0.75 * k).toFixed(2)})`;
          c.lineWidth = 6 + 14 * k;
          c.beginPath();
          c.arc(w / 2, w / 2, r, (-90 + i * 2.5) * GRAU, (-90 + (i + 1) * 2.5 + 0.4) * GRAU);
          c.stroke();
        }
      }).tex;
      // o raio desenhado (0,42 do lado) fica a ARCO_RAIO_GRAUS do centro da vista
      const lado = ARCO_DIST * Math.tan(ARCO_RAIO_GRAUS * GRAU) / 0.42;
      const geo = new THREE.PlaneGeometry(lado, lado);
      arcos = Array.from({ length: ARCOS }, () => {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: arcoTex, transparent: true,
          depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
        m.name = 'xrArcoDano'; m.renderOrder = 9975; m.visible = false; m.frustumCulled = false;
        m.position.z = -ARCO_DIST;
        return { m, de: new THREE.Vector3(), t0: -9, forca: 1 };
      });
    });
    return true;
  }

  const tamanho = (pos, graus) => 2 * Math.max(0.3, pos.distanceTo(_c)) * Math.tan(graus * GRAU / 2);

  function numero(pos, valor, cabeca) {
    ponto.copy(pos); pontoEm = relogio;
    if (!montar()) return;
    const n = nums[iNum]; iNum = (iNum + 1) % NUMS;
    n.pos.copy(pos); n.t0 = relogio;
    const c = n.ctx;
    c.clearRect(0, 0, 160, 80);
    c.font = 'bold 60px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 10; c.strokeStyle = 'rgba(0,0,0,.8)'; c.fillStyle = cabeca ? '#ffd23f' : '#fff';
    const txt = String(valor) + (cabeca ? '!' : '');
    c.strokeText(txt, 80, 42, 150); c.fillText(txt, 80, 42, 150);
    n.tex.needsUpdate = true;
  }

  function acerto(sabor) {
    if (!montar()) return;
    const s = MARCA_GRAUS[sabor] ? sabor : 'hit';
    // abate confirmado depois (servidor) sem ponto fresco: à frente da vista
    if (relogio - pontoEm > FRESCO_S) {
      olho.getWorldDirection(_d); ponto.copy(olho.position).addScaledVector(_d, 8); pontoEm = relogio;
    }
    marca.dur = hitmarkerDuration(s) * 1.6 / 1000;   // em VR o olho leva mais para chegar no alvo
    marca.ate = relogio + marca.dur; marca.graus = MARCA_GRAUS[s];
    marca.s.material.color.setHex(MARCA_COR[s]);
  }

  /* `de` sem posição (queda, gás) = só a periferia: não há direção a apontar */
  function dano(de, dmg, letal) {
    if (!montar()) return;
    if (conforto && conforto.golpe) conforto.golpe(letal ? 1 : Math.min(1, 0.45 + (dmg || 0) * 0.012));
    if (!de) return;
    // a rajada do MESMO lado renova o arco dele em vez de gastar os três
    let a = arcos.find(x => relogio - x.t0 < ARCO_S && x.de.distanceTo(_e.set(de.x, de.y || 0, de.z)) < 3);
    if (!a) { a = arcos[iArco]; iArco = (iArco + 1) % ARCOS; }
    a.de.set(de.x, de.y || 0, de.z); a.t0 = relogio; a.forca = letal ? 1.25 : 1;
  }

  /* Ângulo (rad, horário a partir do topo) de `de` visto por esta cabeça. */
  function anguloDe(de) {
    olho.getWorldDirection(_d);
    // olhando reto para baixo/cima o "à frente" degenera: usa o alto da cabeça
    if (Math.hypot(_d.x, _d.z) < 0.2) _d.set(0, _d.y > 0 ? -1 : 1, 0).applyQuaternion(olho.quaternion);
    const h = Math.hypot(_d.x, _d.z) || 1, fx = _d.x / h, fz = _d.z / h;
    const p = olho.position, x = de.x - p.x, z = de.z - p.z;
    return Math.atan2(-x * fz + z * fx, x * fx + z * fz);
  }

  function quadro(dt) {
    relogio += dt > 0 ? dt : 0;
    if (!marca) return;
    _c.copy(olho.position);
    const m = marca.s, resta = marca.ate - relogio;
    m.visible = resta > 0;
    if (m.visible) {
      const k = 1 - resta / marca.dur;
      m.position.copy(ponto); m.scale.setScalar(tamanho(ponto, marca.graus * (1.25 - 0.25 * Math.min(1, k * 4))));
      m.material.opacity = Math.min(1, (1 - k) * 2.5);
    }
    for (const n of nums) {
      const k = (relogio - n.t0) / NUM_S;
      n.s.visible = k < 1;
      if (!n.s.visible) continue;
      const g = tamanho(n.pos, NUM_GRAUS);
      n.s.position.copy(n.pos); n.s.position.y += g * (1.1 + k * 1.2);
      n.s.scale.set(g * 2, g, 1); n.s.material.opacity = Math.min(1, (1 - k) * 2);
    }
    for (const a of arcos) {
      const k = (relogio - a.t0) / ARCO_S;
      a.m.visible = k < 1;
      if (!a.m.visible) continue;
      if (a.m.parent !== camera) camera.add(a.m);
      a.m.rotation.z = -anguloDe(a.de);
      a.m.scale.setScalar(a.forca); a.m.material.opacity = Math.min(1, (1 - k) * 1.8);
    }
  }

  function sair() {
    if (!marca) return;
    marca.ate = 0; marca.s.visible = false;
    for (const n of nums) { n.t0 = -9; n.s.visible = false; }
    for (const a of arcos) { a.t0 = -9; a.m.visible = false; if (a.m.parent) a.m.parent.remove(a.m); }
  }

  /* Monta antes da partida e devolve um de cada para o js/prewarm.js compilar:
     nascendo no primeiro acerto, o shader compilava no meio do tiroteio. */
  const preparar = () => (montar() ? [marca.s, nums[0].s, arcos[0].m] : []);

  return { numero, acerto, dano, quadro, sair, anguloDe, preparar,
    get marca() { return marca && marca.s; }, get numeros() { return nums ? nums.map(n => n.s) : []; },
    get arcos() { return arcos ? arcos.map(a => a.m) : []; } };
}
