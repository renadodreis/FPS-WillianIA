//# allFunctionsCalledOnLoad
/* Cobertura de céu — fonte central e BARATA de "está debaixo de teto?".
   Retângulos de telhado (prédios da cidade, torre, lajes, estruturas do
   campo) num hash espacial + um provider dinâmico (cabine da nave em
   movimento). Consulta O(1); zero raycast. Só APRESENTAÇÃO e áudio:
   nada aqui muda física, dano ou autoridade do servidor. */

/* A PLANTA do telhado de um modelo (o mercado, o refúgio na árvore), numa grade no eixo dele: em cada casa, o
   topo do que se desenha acima do piso, ou 0 a céu aberto: telha, e também caixote (a gota cai até a tampa e
   some). `livre(x, z)`: a altura, no eixo do modelo, de onde isso começa ali (o chão debaixo dele desce).
   `malhas`: [{ pos }], os triângulos soltos. O triângulo vale em toda casa que ele toca; parede de pé não é telhado. O retângulo do modelo
   inteiro, como era, deixava seco o chão a céu aberto em volta */
export function plantaDoTelhado(malhas, opcoes) { const g = plantaEmFatias(malhas, opcoes); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/* a mesma conta, com um `yield` a cada `FATIA` triângulos: a do refúgio na árvore levava 65 a 75 ms num quadro, num
   processador 4× mais lento (game.js a toca aos poucos, js/aospoucos.js) */
const FATIA = 400;
export function* plantaEmFatias(malhas, { passo = 0.4, livre = () => 0.5 } = {}) {
  const altos = [];
  let n = 0;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const { pos } of malhas) for (let i = 0; i + 8 < pos.length; i += 9) {
    if (++n % FATIA === 0) yield;
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.subarray(i, i + 9);
    if (Math.max(ay, by, cy) < livre((ax + bx + cx) / 3, (az + bz + cz) / 3) - 1) continue;   // o piso; a conta certa é por casa, embaixo
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, ny = uz * vx - ux * vz;
    if (Math.abs(ny) < 0.02 * Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx)) continue;
    altos.push([ax, ay, az, bx, by, bz, cx, cy, cz]);
    x0 = Math.min(x0, ax, bx, cx); x1 = Math.max(x1, ax, bx, cx); z0 = Math.min(z0, az, bz, cz); z1 = Math.max(z1, az, bz, cz);
  }
  const nx = altos.length ? Math.ceil((x1 - x0) / passo) : 0, nz = altos.length ? Math.ceil((z1 - z0) / passo) : 0, topos = new Float32Array(nx * nz), m = passo / 2;
  for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of altos) {
    if (++n % FATIA === 0) yield;
    const D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz), baixo = Math.min(ay, by, cy), alto = Math.max(ay, by, cy);
    const gx = ((bz - cz) * (ay - cy) + (cz - az) * (by - cy)) / D, gz = ((cx - bx) * (ay - cy) + (ax - cx) * (by - cy)) / D, sobe = m * (Math.abs(gx) + Math.abs(gz));
    const casa = (v, a, n) => Math.min(n - 1, Math.max(0, Math.floor((v - a) / passo)));
    const i1 = casa(Math.max(ax, bx, cx), x0, nx), k1 = casa(Math.max(az, bz, cz), z0, nz);
    // o lado p→q separa o triângulo (que fica do lado do vértice r) do quadrado da casa?
    const separa = (x, z, px, pz, qx, qz, rx, rz) => { const a = pz - qz, b = qx - px, s = Math.sign(a * (rx - px) + b * (rz - pz)); return s * (a * (x - px) + b * (z - pz)) + m * (Math.abs(a) + Math.abs(b)) < 0; };
    for (let i = casa(Math.min(ax, bx, cx), x0, nx); i <= i1; i++) for (let k = casa(Math.min(az, bz, cz), z0, nz); k <= k1; k++) {
      const x = x0 + (i + 0.5) * passo, z = z0 + (k + 0.5) * passo;
      if (separa(x, z, ax, az, bx, bz, cx, cz) || separa(x, z, bx, bz, cx, cz, ax, az) || separa(x, z, cx, cz, ax, az, bx, bz)) continue;
      // o ponto mais alto da telha na casa: pelo meio dela, a gota aparecia rente à telha inclinada
      const y = cy + gx * (x - cx) + gz * (z - cz), topo = Math.min(alto, Math.max(baixo, y + sobe));
      if (topo > topos[k * nx + i] && Math.min(alto, Math.max(baixo, y)) >= livre(x, z)) topos[k * nx + i] = topo;
    }
  }
  return { x0, z0, passo, nx, nz, topos };
}

export function createCover() {
  const CELL = 16;
  const grid = new Map(); // "gx_gz" -> [{x0,x1,z0,z1,roofY,sourceId,planta?}]
  const bySource = new Map();
  let dynamicProvider = null; // (x,y,z) => {covered,sourceId} | null  (nave)

  /* chave NUMÉRICA: `coverAt` roda uma vez por GOTA de chuva e por FLOCO
     de neve (até 800 consultas por frame) — uma string de template literal
     por consulta era lixo de GC na cadência da chuva. Bias de 4096 células
     de 16 m cobre |coordenada| < 65 km sem dois pontos caírem na mesma
     chave. */
  const BIAS = 4096;
  const key = (x, z) => (Math.floor(x / CELL) + BIAS) * 8192 + (Math.floor(z / CELL) + BIAS);

  function addRoofRect(rect) {
    const r = { x0: rect.x0, x1: rect.x1, z0: rect.z0, z1: rect.z1,
      roofY: rect.roofY, sourceId: rect.sourceId || 'roof', planta: rect.planta || null };
    const list = bySource.get(r.sourceId) || [];
    list.push(r);
    bySource.set(r.sourceId, list);
    for (let gx = Math.floor(r.x0 / CELL); gx <= Math.floor(r.x1 / CELL); gx++)
      for (let gz = Math.floor(r.z0 / CELL); gz <= Math.floor(r.z1 / CELL); gz++) {
        const k = (gx + BIAS) * 8192 + (gz + BIAS);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(r);
      }
  }

  /* telhado de modelo GIRADO (GLB com rotation.y = ry, a base em y): a `plantaDoTelhado` dele. Na grade
     entra a caixa alinhada que a contém; a consulta lê a casa da planta no eixo do modelo */
  function addRoofMask({ x, z, y = 0, ry = 0, sourceId, x0, z0, passo, nx, nz, topos }) {
    if (!topos.length) return;
    const c = Math.cos(ry), s = Math.sin(ry), X = [], Z = [];
    for (const lx of [x0, x0 + nx * passo]) for (const lz of [z0, z0 + nz * passo]) { X.push(x + lx * c + lz * s); Z.push(z - lx * s + lz * c); }
    addRoofRect({ x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z), roofY: y + topos.reduce((a, b) => Math.max(a, b), 0), sourceId, planta: { x, z, y, c, s, x0, z0, passo, nx, nz, topos } });
  }

  /* destruição (cidade caindo) tira o "telhado climático" junto do prédio */
  function removeBySource(sourceId) {
    const list = bySource.get(sourceId);
    if (!list) return;
    bySource.delete(sourceId);
    for (const cell of grid.values()) {
      for (let i = cell.length - 1; i >= 0; i--) if (list.includes(cell[i])) cell.splice(i, 1);
    }
  }

  function setDynamicProvider(fn) { dynamicProvider = fn; }

  /* a altura do teto `r` em (x, z), já dentro da caixa dele. Na planta, o ponto vai para o eixo do modelo
     (three: mundo = (lx·c + lz·s, −lx·s + lz·c) a partir do centro) */
  function topoEm(r, x, z) {
    const p = r.planta; if (!p) return r.roofY;
    const dx = x - p.x, dz = z - p.z, i = Math.floor((dx * p.c - dz * p.s - p.x0) / p.passo), k = Math.floor((dx * p.s + dz * p.c - p.z0) / p.passo);
    const topo = i >= 0 && k >= 0 && i < p.nx && k < p.nz ? p.topos[k * p.nx + i] : 0;
    return topo > 0 ? p.y + topo : -Infinity;
  }

  /* retângulo que cobre o ponto, ou null — parte comum das duas consultas */
  function roofOver(x, y, z) {
    const cell = grid.get(key(x, z));
    if (cell) {
      for (const r of cell) {
        if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1 && y < r.roofY && (!r.planta || y < topoEm(r, x, z))) return r;
      }
    }
    return null;
  }

  /* consulta COMPLETA: aloca o objeto de retorno de propósito — quem chama
     guarda o resultado (QA compara antes/depois da destruição da cidade). */
  function coverAt(x, y, z) {
    if (dynamicProvider) {
      const d = dynamicProvider(x, y, z);
      if (d && d.covered) return { covered: true, exposure: 0, roofY: Infinity, sourceId: d.sourceId || 'dynamic' };
    }
    const r = roofOver(x, y, z);
    return r
      ? { covered: true, exposure: 0, roofY: topoEm(r, x, z), sourceId: r.sourceId }
      : { covered: false, exposure: 1, roofY: null, sourceId: null };
  }

  /* mesma decisão, só o booleano: é ESTA que roda por gota de chuva e por
     floco de neve (até 800 por frame). Devolve primitivo — não há objeto
     nem string pra o GC recolher. */
  function isCovered(x, y, z) {
    if (dynamicProvider) {
      const d = dynamicProvider(x, y, z);
      if (d && d.covered) return true;
    }
    return roofOver(x, y, z) !== null;
  }

  return { addRoofRect, addRoofMask, removeBySource, setDynamicProvider, coverAt, isCovered,
    get sources() { return [...bySource.keys()]; } };
}
