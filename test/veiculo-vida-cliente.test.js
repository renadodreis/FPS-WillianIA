/* ================================================================
   VEÍCULO COM VIDA — o lado do CLIENTE (js/veiculos.js), sem navegador.

   O módulo recebe Car/Heli/FX por injeção; aqui eles são dublês MÍNIMOS
   (grupo com posição e quaternion, contadores de chamada). O que se mede
   é o CONTRATO do cliente, que o teste de jogo (veiculo-vida-jogo) mede de
   novo no navegador:
     • a consulta lê a pose VIVA do grupo (nada de pose de um quadro atrás);
     • "meu veículo" é o que eu dirijo/piloto (a vítima não é coberta por ele);
     • no SOLO a regra roda local: 30 tiros de fuzil zeram o buggy, a
       queima tira a cobertura na hora e a explosão (5 s) tira o veículo do
       mundo e mata quem ficou dentro;
     • ONLINE nada é descontado aqui: o acerto vai para a rede;
     • o estilhaço respeita cobertura (a mesma do estilhaço em jogador);
     • quem entra no meio aplica o estado sem refazer a explosão.
   ================================================================ */
'use strict';
const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');

const importar = f => import(url.pathToFileURL(path.join(__dirname, '..', 'js', f)).href);

function grupo(x, y, z, yaw = 0) {
  return { position: { x, y, z }, quaternion: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) } };
}
function montar(opts = {}) {
  const chamadas = { remover: [], restaurar: [], explode: [], explodeFx: [], sair: 0, matar: 0, avisos: [] };
  const vehicles = [
    { cfg: { name: 'BUGGY' }, group: grupo(10, 0, 0) },
    { cfg: { name: 'ESPORTIVO GT' }, group: grupo(40, 0, 0) },
    { cfg: { name: 'CAMINHÃO MILITAR' }, group: grupo(80, 0, 0, Math.PI / 2) },
  ];
  const state = { driving: false, flying: false };
  const Car = { vehicles, group: vehicles[0].group, nearest: p => vehicles.map(v => ({ v, d: Math.hypot(p.x - v.group.position.x, p.y - v.group.position.y, p.z - v.group.position.z) })).sort((a, b) => a.d - b.d)[0],
    remover(v) { chamadas.remover.push(v); }, restaurar(v) { chamadas.restaurar.push(v); } };
  const Heli = { group: grupo(0, 30, 0), tryEnter() { state.flying = true; return true; }, remover() { chamadas.remover.push(Heli); }, restaurar() { chamadas.restaurar.push(Heli); } };
  const FX = { burst() {}, spawnParticle() {} };
  let relogio = 0;
  const Grenades = { explode(p, k) { chamadas.explode.push([p, k]); }, explodeFx(p) { chamadas.explodeFx.push(p); } };
  return { chamadas, vehicles, state, Car, Heli, relogio: { get t() { return relogio; }, set t(v) { relogio = v; } },
    deps: { Car, Heli, FX, rand: () => 0.5, state, getGrenades: () => Grenades,
      sairDoVeiculo: () => { chamadas.sair++; state.driving = false; state.flying = false; },
      matarOcupante: () => { chamadas.matar++; }, avisar: m => chamadas.avisos.push(m),
      codigoDaArma: g => (g && g.codigo) || null, agora: () => relogio, ...opts } };
}
const X = { x: 1, y: 0, z: 0 };
/* o mínimo de página que a barra usa: elementos com estilo e filhos */
function elemento(doc) {
  const style = { set cssText(t) { for (const par of t.split(';')) { const [k, v] = par.split(':'); if (v) this[k.trim()] = v.trim(); } } };
  return { ownerDocument: doc, style, textContent: '', filhos: [], append(...e) { this.filhos.push(...e); }, prepend(...e) { this.filhos.unshift(...e); } };
}
function velocimetro(mobile = false) {
  const doc = { documentElement: { classList: { contains: c => mobile && c === 'mobile' } }, createElement: () => elemento(doc) };
  return elemento(doc);
}

/* até onde a lataria vai no eixo k (0 comprimento, 2 largura), na altura y e no
   meio do carro: a face da peça mais saliente que cruza essa linha */
const face = (T, k, lado, y) => {
  const pecas = T.caixas.filter(c => y > c.min[1] && y < c.max[1] && c.min[2 - k] < 0 && c.max[2 - k] > 0);
  return lado === 'max' ? Math.max(...pecas.map(c => c.max[k])) : Math.min(...pecas.map(c => c.min[k]));
};

describe('js/veiculos.js — o cliente da vida do veículo', () => {
  let V, VV;
  beforeEach(async () => {
    V = await importar('veiculos.js');
    VV = await importar('veiculo-vida.js');
    global.window = {};
  });
  afterEach(() => { delete global.window; });

  it('a consulta lê a pose VIVA do grupo, com giro', () => {
    const m = montar();
    const F = V.criarVeiculos(m.deps);
    const o = { x: 0, y: 0.1, z: 0 };
    assert.ok(Math.abs(F.raio(o, X, 100).t - (10 + face(VV.TIPOS.buggy, 0, 'min', 0.1))) < 1e-9);
    m.vehicles[0].group.position.x = 20; // andou depois de criado
    assert.ok(Math.abs(F.raio(o, X, 100).t - (20 + face(VV.TIPOS.buggy, 0, 'min', 0.1))) < 1e-9, 'pose congelada na criação');
    // caminhão girado 90°: pelo lado X ele mostra a LARGURA
    m.vehicles[0].group.position.x = 500; m.vehicles[1].group.position.x = 500;
    const h = F.raio({ x: 60, y: 0.5, z: 0 }, X, 100);
    assert.equal(h.alvo.tipo, 'caminhao');
    assert.ok(Math.abs(h.t - (20 - face(VV.TIPOS.caminhao, 2, 'max', 0.5))) < 1e-9, `giro ignorado: ${h.t}`);
  });

  it('"meu veículo": o que eu dirijo ou piloto — e `ignorar` o tira da conta', () => {
    const m = montar();
    const F = V.criarVeiculos(m.deps);
    assert.equal(F.meu(), null);
    m.state.driving = true;
    assert.equal(F.meu().id, 0);
    assert.ok(Math.abs(F.bloqueio({ x: 0, y: 0.1, z: 0 }, X, 100, F.meu()) - (40 + face(VV.TIPOS.esportivo, 0, 'min', 0.1))) < 1e-9);
    m.state.driving = false; m.state.flying = true;
    assert.equal(F.meu().id, 'heli');
  });

  it('SOLO: 29 tiros de fuzil não zeram o buggy; o 30º zera — para de proteger NA HORA; 5 s depois explode, some e mata quem ficou dentro', () => {
    const m = montar();
    const F = V.criarVeiculos(m.deps);
    const b = F.porId(0), fuzil = { codigo: 'FUZIL' };
    for (let i = 0; i < 29; i++) F.acertarBala(b, 26, fuzil, null);
    assert.equal(b.vida, 26);
    assert.ok(F.raio({ x: 0, y: 0.1, z: 0 }, X, 30), 'com 26 de vida ainda devia proteger');
    m.state.driving = true; // o jogador está dentro
    F.acertarBala(b, 26, fuzil, null);
    assert.equal(b.estado, 'queimando');
    assert.equal(F.raio({ x: 0, y: 0.1, z: 0 }, X, 30), null, 'em chamas e ainda segurando bala');
    assert.ok(m.chamadas.avisos.some(a => /CHAMAS/.test(a)), 'quem está dentro não foi avisado');
    m.relogio.t = VV.QUEIMA_S * 1000 - 1; F.update(0.016, null);
    assert.equal(b.estado, 'queimando', 'explodiu antes da queima acabar');
    m.relogio.t = VV.QUEIMA_S * 1000 + 1; F.update(0.016, null);
    assert.equal(b.estado, 'destruido');
    assert.deepEqual(m.chamadas.remover, [m.vehicles[0]]);
    assert.equal(m.chamadas.sair, 1, 'quem estava dentro não saiu do veículo');
    assert.equal(m.chamadas.matar, 1, 'quem estava dentro não morreu');
    assert.equal(m.chamadas.explode.length, 1);
    assert.equal(m.chamadas.explode[0][1], 'VEICULO');
  });

  it('SOLO: faca não fura lataria; bazuca direta destrói o buggy num foguete', () => {
    const m = montar();
    const F = V.criarVeiculos(m.deps);
    F.acertarBala(F.porId(0), 34, { codigo: 'FACA' }, null);
    assert.equal(F.porId(0).vida, 780);
    F.explosao({ x: 10 + face(VV.TIPOS.buggy, 0, 'min', 0), y: 0, z: 0 }, 'BAZUCA', 7.5, 110);
    assert.equal(F.porId(0).estado, 'queimando');
  });

  it('ONLINE: nada é descontado no cliente — o acerto vai para a rede', () => {
    const m = montar();
    const F = V.criarVeiculos(m.deps);
    const rede = [];
    F.rede = { bala: (it, d, a) => rede.push(['bala', it.id, d, a]), explosao: (it, d, k) => rede.push(['explosao', it.id, d, k]) };
    global.window.__BR_active = true;
    F.acertarBala(F.porId(1), 26, 'FUZIL', null);
    F.explosao({ x: 40, y: 0, z: 0 }, 'GRANADA', 7.5, 110);
    assert.equal(F.porId(1).vida, 1170, 'o cliente descontou vida que é do servidor');
    assert.deepEqual(rede.map(r => r.slice(0, 2)), [['bala', 1], ['explosao', 1]]);
    // e a queima online não tem relógio local: quem manda explodir é o servidor
    F.queimar(1);
    m.relogio.t = 1e9; F.update(0.016, null);
    assert.equal(F.porId(1).estado, 'queimando');
    F.explodir(1, [40, 0, 0]);
    assert.equal(F.porId(1).estado, 'destruido');
    assert.equal(m.chamadas.explode.length, 0, 'online o cliente não aplica o dano da explosão');
    assert.equal(m.chamadas.explodeFx.length, 1, 'online a explosão ainda aparece');
  });

  it('o estilhaço respeita cobertura: com parede no meio, nada; sem, o dano cai com a distância até a LATARIA', () => {
    let bloqueado = true;
    const m = montar({ rayBlockedAt: (o, d, len) => (bloqueado ? len * 0.5 : Infinity) });
    const F = V.criarVeiculos(m.deps);
    const lat = 40 + face(VV.TIPOS.esportivo, 0, 'min', 0);
    F.explosao({ x: lat - 3, y: 0, z: 0 }, 'GRANADA', 7.5, 110);
    assert.equal(F.porId(1).vida, 1170, 'estilhaço atravessou a parede');
    bloqueado = false;
    F.explosao({ x: lat - 3, y: 0, z: 0 }, 'GRANADA', 7.5, 110);
    const dist = VV.distanciaAoVeiculo({ x: lat - 3, y: 0, z: 0 }, { x: 40, y: 0, z: 0, yaw: 0 }, 'esportivo');
    assert.ok(dist > 2.8 && dist <= 3, `a lataria mais perto está a ${dist} m`);
    const esperado = VV.danoExplosivoNoVeiculo('GRANADA', Math.round(110 * (1 - dist / 7.5) + 20));
    assert.ok(Math.abs(1170 - F.porId(1).vida - esperado) < 1e-9, `dano ${1170 - F.porId(1).vida} × ${esperado}`);
  });

  it('quem entra no meio aplica o estado sem refazer a explosão (sem clarão, sem som)', () => {
    const m = montar();
    const F = V.criarVeiculos(m.deps);
    F.aplicarLista([{ v: 0, estado: 'destruido', pos: [10, 0, 0] }, { v: 1, estado: 'queimando' }, { v: 2, vida: 900, estado: 'inteiro' }]);
    assert.equal(F.porId(0).estado, 'destruido');
    assert.equal(m.chamadas.explodeFx.length + m.chamadas.explode.length, 0, 'refez a explosão de quem já tinha explodido');
    assert.equal(F.porId(1).inteiro, false);
    assert.equal(F.porId(2).vida, 900);
  });

  /* QUEM ENTRA NO MEIO recebia a pose de cada carro no `init` e não a usava: medido na partida online, o carro que
     outro jogador dirigiu até a encosta e largou lá aparecia na vaga de fábrica, a 103,65 m de onde o servidor e
     os outros o tinham. O carro inteiro vai para a pose do servidor; o que já está nela (a menos de 1 m) fica */
  it('quem entra no meio vê cada carro onde o servidor o tem', () => {
    const m = montar(), acordou = [];
    const vec = (x = 0, y = 0, z = 0, w) => ({ x, y, z, ...(w === undefined ? {} : { w }), set(a, b, c, d) { this.x = a; this.y = b; this.z = c; if (d !== undefined) this.w = d; return this; }, copy(o) { Object.assign(this, { x: o.x, y: o.y, z: o.z }); if ('w' in o) this.w = o.w; return this; } });
    for (const v of m.vehicles) {
      const p = v.group.position, q = v.group.quaternion;
      v.chassisBody = { position: vec(p.x, p.y, p.z), quaternion: vec(q.x, q.y, q.z, q.w), velocity: vec(1, 0, 0), angularVelocity: vec(0, 1, 0),
        previousPosition: vec(p.x, p.y, p.z), interpolatedPosition: vec(p.x, p.y, p.z), previousQuaternion: vec(0, 0, 0, 1), interpolatedQuaternion: vec(0, 0, 0, 1) };
    }
    m.Car.wake = v => acordou.push(v);
    const F = V.criarVeiculos(m.deps);
    F.aplicarLista([{ v: 0, vida: 780, estado: 'inteiro', pos: [10.4, 0, 0.3], ry: 0 }, { v: 1, vida: 1170, estado: 'inteiro', pos: [120, 3, 7], ry: 1.2 },
      { v: 2, estado: 'destruido', pos: [300, 0, 0] }]);
    const b = m.vehicles[1].chassisBody;
    assert.deepEqual([b.position.x, b.position.y, b.position.z], [120, 3, 7], 'o esportivo ficou na vaga');
    assert.ok(Math.abs(2 * Math.atan2(b.quaternion.y, b.quaternion.w) - 1.2) < 1e-9 && b.quaternion.x === 0 && b.quaternion.z === 0, 'rumo do servidor');
    assert.deepEqual([b.previousPosition.x, b.interpolatedPosition.z, b.interpolatedQuaternion.y], [120, 7, b.quaternion.y], 'o desenho interpola do lugar velho: atravessa o mapa num quadro');
    assert.deepEqual([b.velocity.x, b.angularVelocity.y], [0, 0]);
    assert.deepEqual(acordou, [m.vehicles[1]], 'mexeu no buggy, que já estava no lugar, ou no caminhão, que explodiu');
    assert.equal(m.vehicles[0].chassisBody.position.x, 10);
  });

  /* medido na campanha: 13,6 s parado debaixo de fogo, com 364 dos 780 gastos, sem a tela dizer nada */
  it('no primeiro tiro a tela mostra de onde veio e quanto resta do veículo; a pé, e no veículo dos outros, nada', () => {
    const setas = [], painel = velocimetro(), m = montar({ painel, aoApanhar: de => setas.push(de) }), F = V.criarVeiculos(m.deps), b = F.porId(0), de = { x: 30, y: 1, z: 5 };
    const [caixa] = painel.filhos, [nome, trilho] = caixa.filhos, [cheio] = trilho.filhos, quadro = () => F.update(0.016, null);
    F.acertarBala(b, 16, 'FUZIL', null, de); quadro(); assert.equal(setas.length, 0, 'seta de um carro em que não estou'); assert.equal(caixa.style.display, 'none');
    F.restaurar(); m.state.driving = true; quadro(); assert.equal(caixa.style.display, 'none', 'barra com o carro inteiro');
    F.acertarBala(b, 16, 'FUZIL', null, de); quadro();
    assert.deepEqual(setas, [de]); assert.equal(caixa.style.display, 'block'); assert.equal(nome.textContent, 'BUGGY'); assert.equal(cheio.style.width, '98%');
    const cor = cheio.style.background; F.aplicarVida(0, 350); quadro(); assert.equal(cheio.style.width, '45%'); assert.notEqual(cheio.style.background, cor);
    m.state.driving = false; quadro(); assert.equal(caixa.style.display, 'none', 'barra de quem já saiu');
    m.state.flying = true; F.aplicarVida('heli', 1090); quadro(); assert.equal(nome.textContent, 'HELICÓPTERO'); assert.equal(cheio.style.width, '50%');
  });

  it('em chamas: a quem está dentro, SAIA até o fim; a quem saiu, AFASTE-SE; e ninguém é convidado a entrar', () => {
    const avisos = [], m = montar({ avisar: (texto, ms) => avisos.push([texto, ms]) }), F = V.criarVeiculos(m.deps), eu = { x: 10, y: 1.6, z: 2.6 }, longe = { x: 10, y: 1.6, z: 30 };
    m.state.driving = true; assert.ok(m.Car.nearest(eu).d < 4.5, 'cenário');
    F.queimar(0); F.update(0.016, eu); assert.equal(avisos.length, 1); assert.match(avisos[0][0], /EM CHAMAS — SAIA/); assert.equal(avisos[0][1], VV.QUEIMA_S * 1000, 'o aviso some antes do fogo');
    m.state.driving = false; m.relogio.t = 1500; F.update(0.016, eu); F.update(0.016, eu); assert.equal(avisos.length, 2, 'aviso repetido, ou nenhum'); assert.match(avisos[1][0], /AFASTE-SE/); assert.equal(avisos[1][1], VV.QUEIMA_S * 1000 - 1500);
    assert.ok(m.Car.nearest(eu).d > 4.5, 'convidou a entrar no carro em chamas'); F.restaurar(); m.vehicles[0].semMotor = false; assert.ok(m.Car.nearest(eu).d < 4.5, 'e no inteiro já não deixa');
    F.queimar(1); F.update(0.016, longe); assert.equal(avisos.length, 2, 'aviso a quem está longe');
    F.queimar('heli'); assert.equal(m.Heli.tryEnter(), false, 'entrou no helicóptero em chamas'); m.Heli.semSustentacao = false; assert.equal(m.Heli.tryEnter(), true);
  });

  /* o que o jogador via ao sair do carro em chamas: bolas de 0,5 a 1 m a 2,6 m do olho */
  it('a fumaça e o fogo não tapam a vista de quem está do lado', () => {
    for (const [dist, max] of [[2.6, 8], [8, 8], [1, 13]]) {
      const bolas = [], m = montar({ rand: (a = 0, b = 1) => a + Math.random() * (b - a) }); m.deps.FX.spawnParticle = (p, v, cor, tam) => bolas.push({ x: p.x, y: p.y, z: p.z, tam });
      const F = V.criarVeiculos(m.deps); F.queimar(0); const olho = { x: 10, y: 0.6, z: dist }; for (let i = 0; i < 400; i++) F.update(0.016, olho);
      const graus = bolas.map(b => 2 * Math.atan(0.55 * b.tam / Math.hypot(b.x - olho.x, b.y - olho.y, b.z - olho.z)) * 57.3);      // 0,55: o raio da bola em js/fx.js
      assert.ok(bolas.length > 100, 'cenário'); assert.ok(Math.max(...graus) < max, `a ${dist} m uma bola tapa ${Math.max(...graus).toFixed(0)}° da vista`);
    }
  });

  it('JOGAR DE NOVO (solo) devolve a frota inteira', () => {
    const m = montar();
    const F = V.criarVeiculos(m.deps);
    F.queimar(0); F.explodir(0);
    F.restaurar();
    assert.ok(F.itens.every(i => i.inteiro && i.vida === i.vidaMax));
    assert.equal(m.chamadas.restaurar.length, F.itens.length);
  });
});
