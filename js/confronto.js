//# allFunctionsCalledOnLoad
/* ================================================================
   O MOTORISTA QUE O JOGADOR FEZ PARAR, NO JOGO (só no solo). A regra é de
   js/motoristas.js; aqui ela encontra o trânsito (js/transito.js), o corpo dos
   civis (js/civis.js) e o soldado que já existe (js/enemies.js, js/mente.js).

   · O QUE FAZ PARAR. A cada quadro, só para os carros que rodam (no máximo dois):
     a batida forte do carro do jogador (a velocidade do outro muda BATIDA_MS num
     quadro, com ele encostado), a faixa fechada por FECHA_S (o motorista já buzina
     para isso em js/transito.js) e a arma apontada de perto para a cabine de quem
     está parado. O tiro chega de js/veiculos.js (`aoBala`, só o do jogador): no
     PNEU ele murcha (a roda baixa, o carro manca até o acostamento), no MOTOR sai
     fumaça e o carro morre rolando, no VIDRO ele freia de uma vez. O carro largado
     fica com o pisca-alerta, como sempre.
   · QUEM DESCE. O jeito dele e o que sofreu decidem (`reacaoDe`). Foge, se rende
     ou xinga no corpo de um civil (js/civis.js `descer`). Armado, é UM soldado
     guardado desde a carga (como a patrulha, js/patrulha.js): corpo de civil com o
     revólver, a mira, a reação e a vez da GRADE de todo inimigo (js/mente.js), e
     alvo de verdade — retícula, ajuda do toque e ímã do headset. Vai para trás do
     próprio carro, grita (AVISO_S) e só então atira; abaixa atrás da lataria entre
     uma rajada e outra. Ferido, se rende (larga a arma) ou foge. Quem foi embora ele
     deixa ir: não persegue, desiste e some fora da vista. Derrotado, larga a arma e
     dá pontos; matá-lo armado é defesa, não acende o PROCURADO — rendido e desarmado,
     acende, como qualquer civil.
   · UM POR VEZ, com intervalo (js/motoristas.js `criarPortao`). JOGAR DE NOVO e
     VOLTAR AO MENU guardam tudo e devolvem os pneus.

   Parado, custa um laço de dois carros por quadro. Nada de malha, luz ou textura:
   o corpo e o revólver são do lote dos civis (js/corpos.js), a fumaça é a das
   partículas de sempre (js/fx.js). test/motoristas.test.js, test/confronto-jogo.test.js
   ================================================================ */
import { MOTORISTAS, perfilDe, reacaoDe, criarPortao, zonaDoTiro, FORMA } from './motoristas.js';
import { sorteador } from './mente.js';
import { CIVIL } from './corpoforma.js';

export const CONFRONTO = Object.freeze({
  GUARDA_Y: -60,
  VIDA: 75,
  /* o revólver: mira pior e mais lenta que a do soldado (0,045 e 0,32 s), duas balas e uma pausa longa */
  ARMA: Object.freeze({ dano: [6, 10], rajada: 2, cadencia: 0.32, pausa: [1.9, 3], alcance: 24, erro: 0.065, aviso: 0.7, atraso: 0.45 }),
  PESO: 2,
  ESCALA: 0.9 * 2.1 / 1.75,        // js/enemies.js põe o soldado em 1,75/2,1: o civil tem a escala dele (0,85 a 0,93)
  DESCE_S: 1.6, AVISO_S: 2.4,      // até a lataria, e o grito antes do primeiro tiro
  COBRE: 0.9,                      // m além da lataria, do lado de longe do jogador
  LARGA_M: 40, CEGO_S: 7, BRIGA_S: 50,
  CEGO_ANDA_S: 1.2, DESVIO: 1.7,   // sem ver o jogador por isto, dá a volta no carro, até este ângulo (rad)
  FERIDO: 0.45,                    // da vida: abaixo disso, se rende ou foge
  RENDE_PERFIL: Object.freeze({ medroso: 0.85, calmo: 0.75, esquentado: 0.5, valente: 0.3 }),
  RENDE_S: 16, SOLTA_M: 22, PONTOS_RENDE: 75,
  SOME_M: 80, SOME_PERTO_M: 30, SOME_FORA_S: 3, CORPO_S: 6, VAI_MAX_S: 90,
  MURCHA: 0.62,                    // o raio do pneu furado, do cheio
  FUMACA_S: 0.14, FUMACA_M: 160,
});
const C = CONFRONTO, M = MOTORISTAS;
const CAMISAS = [0x2e86c1, 0x27ae60, 0x8e44ad, 0x34495e, 0xd35400, 0x7f8c8d, 0xc0392b, 0x16a085];
const FALA = { batida: 'bateu no meu carro!', pneu: 'atirou no meu carro!', motor: 'atirou no meu carro!', vidro: 'quase me matou!', fechado: 'sai da minha frente!', apontado: 'abaixa essa arma!' };

/* (x, y, z) girado por (qx, qy, qz, qw): a conta do Vector3.applyQuaternion do three */
function girarPor(qx, qy, qz, qw, x, y, z, out) {
  const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
  out.x = ix * qw + iw * -qx + iy * -qz - iz * -qy; out.y = iy * qw + iw * -qy + iz * -qx - ix * -qz; out.z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
  return out;
}
const girar = (q, x, y, z, out) => girarPor(q.x, q.y, q.z, q.w, x, y, z, out);
const girarInverso = (q, x, y, z, out) => girarPor(-q.x, -q.y, -q.z, q.w, x, y, z, out);   // do mundo para o referencial do chassi

/* deps: Enemies (js/enemies.js: `criar`), Civis (`descer`), Transito (`rodando`, `parar`, `casas`), Car, Veiculos (`itens`),
   player, state, groundAt, ve(x, y, z) = o jogador vê o ponto; mira() = { o, d }, a linha da arma do jogador (em VR, a do controle);
   armado() = ele MIRA com uma arma de fogo (a mira erguida; no headset, a arma na mão): só olhar o carro não é apontar; lastShotInfo; avisar (a fila única); addScore; Pickups (`drop`);
   procurado (`abateu`); diretor (js/mente.js, a GRADE); SFX (`pop`); FX (`spawnParticle`, `burst`); ativo() = só no solo */
export function criarConfronto({ Enemies, Civis, Transito, Car, Veiculos = null, player, state, groundAt, ve = () => false, mira = () => null, armado = () => false,
  lastShotInfo = null, avisar = () => {}, addScore = () => {}, Pickups = null, procurado = null, diretor = null, SFX = {}, FX = null, ativo = () => true, semente = 0xC0F1 }) {
  const sorte = sorteador(semente), portao = criarPortao();
  const K = { solta: C.SOLTA_M, forma: FORMA.esportivo, fase: 'GUARDADO', desde: 0, v: null, motivo: '', perfil: '', vistoEm: -99, provocado: false, decidiu: false, largou: false, rendido: false, caiuEm: 0, foraDesde: -1, olhadoEm: -99,
    cobre: { x: 0, y: 0, z: 0 }, sai: { x: 0, y: 0, z: 0 }, conta: { foge: 0, rende: 0, xinga: 0, arma: 0 }, confrontos: 0, agora: 0, zona: '', ultima: null };
  let relogio = 0;
  const _l = { x: 0, y: 0, z: 0 }, _w = { x: 0, y: 0, z: 0 }, _z = { zona: '', roda: -1 }, _v = { x: 0, y: 0, z: 0 }, _u = { x: 0, y: 0, z: 0 };
  const rodas = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];

  const mente = { decidir, ferido, morreu };
  const e = Enemies.criar({ x: player.pos.x, y: C.GUARDA_Y, z: player.pos.z, tipo: 'soldado', especie: 'civil', nome: 'Motorista', classe: CIVIL.CALCA | CIVIL.CURTO | CIVIL.ARMADO,
    tinta: CAMISAS[0], pele: 0.4, cabelo: 0.2, escala: C.ESCALA, vida: C.VIDA, placa: 0, peso: C.PESO, volta: false, saque: false, soco: false, dorme: 1e4, arma: C.ARMA, mente });
  guardar();
  if (Civis.incluirVulto) Civis.incluirVulto(e);   // a pé na pista, de longe, um vulto como o do civil (js/vultos.js)

  /* ================= O QUE ESTRAGA O CARRO ================= */
  /* um registro por carro da frota avariado: raios de fábrica, rodas murchas, motor. Nasce na primeira avaria e fica */
  const avarias = [];
  let nAvariados = 0;
  function avariaDe(v, criar) {
    for (const a of avarias) if (a.v === v) return a;
    if (!criar) return null;
    const a = { v, item: Veiculos ? Veiculos.itens.find(i => i.ref === v) : null, raios: v.vehicle.wheelInfos.map(w => w.radius), furado: v.vehicle.wheelInfos.map(() => false), motor: false, ativa: false, em: 0, fumaca: 0 };
    avarias.push(a);
    return a;
  }
  const vidaDe = a => (a.item ? a.item.vida / a.item.vidaMax : 1);
  function marcar(a) { if (!a.ativa) { a.ativa = true; nAvariados++; } a.em = relogio; }
  function consertar(a) {
    if (!a.ativa) return;
    a.ativa = false; a.motor = false; nAvariados--;
    a.v.vehicle.wheelInfos.forEach((w, i) => { w.radius = a.raios[i]; a.furado[i] = false; });
  }
  /* o carro é da frota da estrada (as paradas): é só dele que o trânsito sai */
  const daEstrada = v => !!v && Transito.casas.has(v);

  /* O TIRO DO JOGADOR NUMA LATARIA (js/veiculos.js `aoBala`, antes do dano): onde pegou, e o que isso faz */
  function bala(item, ponto) {
    if (!ativo() || !item || !ponto) return;
    const v = item.ref, F = FORMA[item.tipo];
    if (!F || !daEstrada(v) || !v.chassisBody || !v.vehicle) return;
    const b = v.chassisBody, q = b.quaternion, W = v.vehicle.wheelInfos, a = avariaDe(v, false);
    girarInverso(q, ponto.x - b.position.x, ponto.y - b.position.y, ponto.z - b.position.z, _l);
    const n = Math.min(W.length, rodas.length);
    for (let i = 0; i < n; i++) {
      const p = W[i].worldTransform.position;
      girarInverso(q, p.x - b.position.x, p.y - b.position.y, p.z - b.position.z, _w);
      const r = rodas[i]; r[0] = _w.x; r[1] = _w.y; r[2] = _w.z; r[3] = a ? a.raios[i] : W[i].radius;
    }
    rodas.length = n;
    const z = zonaDoTiro(_l.x, _l.y, _l.z, rodas, F, _z).zona;
    rodas.length = 6;
    K.zona = z;
    if (z === 'lataria') return;            // o de sempre (js/transito.js): ele acelera
    const A = avariaDe(v, true);
    if (z === 'pneu' && !A.furado[_z.roda]) { A.furado[_z.roda] = true; W[_z.roda].radius = A.raios[_z.roda] * C.MURCHA; if (Car.wake) Car.wake(v); if (SFX.pop) SFX.pop(ponto); marcar(A); }
    if (z === 'motor') { A.motor = true; marcar(A); }
    if (z === 'vidro' && FX && FX.burst) FX.burst(ponto, { x: 0, y: 1, z: 0 }, 'spark');
    Transito.parar(v, z);
  }
  /* a fumaça do motor furado, e o conserto: vida cheia de novo (oficina, guincho, JOGAR DE NOVO) devolve o pneu */
  function cuidarDasAvarias(dt) {
    for (let i = 0; i < avarias.length; i++) {
      const a = avarias[i];
      if (!a.ativa) continue;
      if (a.v.destruido || (vidaDe(a) >= 0.999 && relogio - a.em > 0.5)) { consertar(a); continue; }
      if (!a.motor || a.v.destruido) continue;
      const b = a.v.chassisBody, p = b.position, o = state && state.driving && Car.chassisBody ? Car.chassisBody.position : player.pos;
      if (Math.hypot(p.x - o.x, p.z - o.z) > C.FUMACA_M || (a.fumaca += dt) < C.FUMACA_S) continue;
      a.fumaca = 0;
      const F = FORMA[a.item ? a.item.tipo : 'esportivo'] || FORMA.esportivo;
      girar(b.quaternion, F.L * (F.motor + 0.25), F.cintura + 0.1, 0, _v); _v.x += p.x; _v.y += p.y; _v.z += p.z;
      _u.x = (sorte() - 0.5) * 0.4; _u.y = 1.1 + sorte(0.8); _u.z = (sorte() - 0.5) * 0.4;
      if (FX && FX.spawnParticle) FX.spawnParticle(_v, _u, sorte() < 0.5 ? 0x5a5a5a : 0x7a7772, 0.35 + sorte(0.3), 1.1 + sorte(0.5), -0.6);
    }
  }

  /* ================= O QUE O TRÂNSITO SOFRE ================= */
  function vigiar(c, dt) {
    const v = c.v, w = v.chassisBody.velocity, p = v.chassisBody.position;
    if (c.vx0 !== c.vx0) { c.vx0 = w.x; c.vz0 = w.z; c.aponta = 0; return; }   // NaN: o primeiro quadro dele (js/transito.js `colocar`)
    const dv = Math.hypot(w.x - c.vx0, w.z - c.vz0); c.vx0 = w.x; c.vz0 = w.z;
    if (c.parar || c.racha) { c.aponta = 0; return; }
    const meu = state.driving && Car.atual && Car.atual !== v ? Car.atual.chassisBody.position : null;
    if (meu && dv > M.BATIDA_MS && Math.hypot(meu.x - p.x, meu.z - p.z) < M.BATIDA_PERTO) { Transito.parar(v, 'batida'); return; }
    /* a faixa fechada pelo JOGADOR a pé, de pé na frente dele: parado há FECHA_S seguidos (o relógio de js/transito.js,
       `dePara`, conta também o carro largado pelo jogador, e a freada; atrás de um carro, ele ultrapassa) */
    const P = player.pos, vel = Math.hypot(w.x, w.z), f = v.chassisBody.quaternion, fx = 1 - 2 * (f.y * f.y + f.z * f.z), fz = 2 * (f.x * f.z - f.w * f.y);
    const ax = P.x - p.x, az = P.z - p.z, frente = ax * fx + az * fz, lado = Math.abs(ax * fz - az * fx) / (Math.hypot(fx, fz) || 1);
    const naFrente = !state.driving && !state.flying && !player.dead && frente > 0 && frente < M.FECHA_M && lado < 2.5;
    c.fecha = c.dePara > 0 && vel < 0.3 && naFrente && !c.posto && !c.passa ? c.fecha + dt : 0;
    if (c.fecha > M.FECHA_S) { Transito.parar(v, 'fechado'); return; }
    /* a arma na cabine de quem está parado, de perto */
    if (vel > 1 || state.driving || state.flying || player.dead || Math.hypot(P.x - p.x, P.z - p.z) > M.APONTA_M || !armado()) { c.aponta = 0; return; }
    const r = mira();
    if (!r) { c.aponta = 0; return; }
    const ox = p.x - r.o.x, oy = p.y + 0.55 - r.o.y, oz = p.z - r.o.z, ao = ox * r.d.x + oy * r.d.y + oz * r.d.z, fora2 = ox * ox + oy * oy + oz * oz - ao * ao;
    c.aponta = ao > 0 && fora2 < M.APONTA_RAIO * M.APONTA_RAIO ? c.aponta + dt : 0;
    if (c.aponta > M.APONTA_S) Transito.parar(v, 'apontado');
  }

  /* ================= QUEM DESCE =================
     js/transito.js `largar`, do lado de quem dirige. `motivo`: a chave de MOTORISTAS.PARA, ou null (capotou, afogou,
     pegou fogo, tomaram o carro: desce e corre, como sempre) */
  function descer(x, y, z, deX, deZ, v = null, motivo = null, c = null) {
    if (!ativo() || !motivo) return Civis.descer(x, y, z, deX, deZ);
    const perfil = c ? (c.perfil || (c.perfil = perfilDe(sorte))) : perfilDe(sorte);
    const r = reacaoDe(perfil, motivo, sorte, portao.pode(relogio)) || 'foge';
    K.ultima = { perfil, motivo, reacao: r }; K.conta[r]++;
    if (r === 'arma' && armar(x, y, z, v, motivo, perfil)) return e;
    const m = Civis.descer(x, y, z, deX, deZ, r === 'arma' ? 'xinga' : r);
    if (m && r === 'rende') avisar({ titulo: 'MÃOS AO ALTO', sub: '"não atira, por favor!" · deixe ele ir', prio: 'nota' });
    else if (m && r !== 'foge') avisar({ titulo: 'O MOTORISTA XINGA', sub: `"${FALA[motivo]}"`, prio: 'nota' });
    return m;
  }

  /* ================= O MOTORISTA ARMADO ================= */
  function guardar() {
    e.alive = false; e.fsm = 'MORTO'; e.deadT = 99; e.respawnT = Infinity; e.health = 0; e.enabled = true; e.desarmado = e.semPonto = false;
    e.burstLeft = 0; e.avisoAte = 0; e.flashT = 0; e.socoT = -1;
    e.group.visible = false; e.group.position.y = C.GUARDA_Y;
    e.corpo.pose.rende = 0; e.corpo.pose.agacha = 0;
    if (diretor) diretor.soltar(e);
    if (K.fase !== 'GUARDADO') portao.fechar(relogio);
    K.fase = 'GUARDADO'; K.v = null;
  }
  function armar(x, y, z, v, motivo, perfil) {
    if (!portao.abrir(relogio)) return false;
    let roupa = CIVIL.ARMADO | (sorte() < 0.7 ? CIVIL.CALCA : CIVIL.BERMUDA) | (sorte() < 0.8 ? CIVIL.CURTO : 0);
    if (sorte() < 0.3) roupa |= CIVIL.BONE;
    e.veste = roupa; e.corpo.tinta.setHex(CAMISAS[Math.floor(sorte(CAMISAS.length))]); e.corpo.pele = sorte(); e.corpo.cabelo = sorte(0.45);
    e.plan.x = x; e.plan.y = groundAt(x, z, y + 0.6); e.plan.z = z;
    e.respawn();
    e.yaw = Math.atan2(player.pos.x - x, player.pos.z - z); e.group.rotation.set(0, e.yaw, 0);
    e.group.visible = true; e.enabled = true; e.desarmado = e.semPonto = false;
    const it = v && Veiculos ? Veiculos.itens.find(i => i.ref === v) : null;
    K.forma = (it && FORMA[it.tipo]) || FORMA.esportivo;
    Object.assign(K, { fase: 'DESCE', desde: relogio, v, motivo, perfil, vistoEm: relogio, provocado: false, decidiu: false, largou: false, rendido: false, foraDesde: -1, olhadoEm: relogio, desvio: 0, lado: 0 });
    K.confrontos++;
    avisar({ titulo: 'MOTORISTA ARMADO', sub: `"${FALA[motivo] || 'sai daqui!'}" · ele vai atirar`, prio: 'perigo', vale: () => e.alive && (K.fase === 'DESCE' || K.fase === 'AVISA') });
    return true;
  }
  /* atrás do carro dele, do lado de longe do jogador: o contorno da planta na direção do jogador, e mais COBRE.
     `desvio` (rad) o leva pelo contorno até a ponta mais perto: atrás do caminhão, mais alto que ele, não se vê nada */
  function cobertura() {
    const v = K.v, o = K.cobre;
    if (!v || v.destruido || (state.driving && Car.atual === v)) return null;
    const b = v.chassisBody, p = b.position, F = K.forma;
    let ux = p.x - player.pos.x, uz = p.z - player.pos.z; const n = Math.hypot(ux, uz) || 1; ux /= n; uz /= n;
    girarInverso(b.quaternion, ux, 0, uz, _w);
    if (!K.lado) K.lado = _w.x * _w.z > 0 ? -1 : 1;
    if (K.desvio) {
      const s = Math.sin(K.desvio * K.lado), c = Math.cos(K.desvio * K.lado);
      girar(b.quaternion, _w.x * c - _w.z * s, 0, _w.x * s + _w.z * c, _v); const m = Math.hypot(_v.x, _v.z) || 1; ux = _v.x / m; uz = _v.z / m;
      girarInverso(b.quaternion, ux, 0, uz, _w);
    }
    const L = F.L, W = F.L * 0.42, ext = 1 / Math.sqrt((_w.x / L) ** 2 + (_w.z / W) ** 2);
    o.x = p.x + ux * (ext + C.COBRE); o.z = p.z + uz * (ext + C.COBRE); o.y = groundAt(o.x, o.z, p.y + 0.5);
    return o;
  }
  function irEmbora(fase, t) {
    const p = e.group.position;
    let dx = p.x - player.pos.x, dz = p.z - player.pos.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    K.sai.x = p.x + dx * 70; K.sai.z = p.z + dz * 70; K.sai.y = groundAt(K.sai.x, K.sai.z, p.y + 0.6);
    K.fase = fase; K.desde = t; K.foraDesde = -1;
    e.burstLeft = e.avisoAte = 0; if (diretor) diretor.soltar(e);
  }
  /* largou a arma: rendido ou caído. Uma vez só: o item e, de quem se rende, os pontos */
  function largarArma(pontos) {
    e.corpo.classe &= ~CIVIL.ARMADO; e.veste &= ~CIVIL.ARMADO;
    if (K.largou) return;
    K.largou = true;
    /* a 1,2 m dele, para o lado do jogador: nos pés, a coluna do item atravessava quem está de mãos ao alto */
    if (Pickups) {
      const p = e.group.position, dx = player.pos.x - p.x, dz = player.pos.z - p.z, d = Math.hypot(dx, dz) || 1, q = p.clone();
      q.x += dx / d * 1.2; q.z += dz / d * 1.2; q.y = groundAt(q.x, q.z, p.y + 0.6); Pickups.drop(q, false, 'motorista');
    }
    if (pontos) addScore(pontos);
  }

  /* A MENTE (js/enemies.js `ordem`) */
  function decidir(e, dt, o) {
    const t = o.t, P = e.corpo.pose, p = e.group.position;
    if (o.ve) K.vistoEm = t;
    if (lastShotInfo && t - lastShotInfo.t < 0.4 && lastShotInfo.t > K.desde && Math.hypot(lastShotInfo.pos.x - p.x, lastShotInfo.pos.z - p.z) < 45) K.provocado = true;
    let agacha = 0;
    o.chega = 0.5;
    switch (K.fase) {
      case 'DESCE': case 'AVISA': case 'BRIGA': {
        if (o.d > C.LARGA_M || (K.fase === 'BRIGA' && (t - K.vistoEm > C.CEGO_S || t - K.desde > C.BRIGA_S))) { irEmbora('DESISTE', t); avisar({ titulo: 'ELE DESISTIU', sub: 'o motorista foi embora', prio: 'nota' }); break; }
        if (K.fase !== 'DESCE' && t - K.vistoEm > C.CEGO_ANDA_S && K.desvio < C.DESVIO) K.desvio += dt * 0.9;
        const q = cobertura(), longe = q ? Math.hypot(q.x - p.x, q.z - p.z) : 0;
        if (q && longe > 0.6) { o.alvo = q; o.vel = K.fase === 'BRIGA' ? 3.6 : 3; }
        if (K.fase === 'DESCE') {
          o.estado = 'ALERTA'; o.olhar = longe > 1.5 ? null : o.rumo;
          if (longe <= 0.6 || t - K.desde > C.DESCE_S || K.provocado) { K.fase = 'AVISA'; K.desde = t; }
          break;
        }
        if (K.fase === 'AVISA') {
          o.estado = 'ALERTA'; o.olhar = o.rumo;                            // a arma meio erguida, e o grito
          if (t - K.desde > C.AVISO_S || K.provocado) { K.fase = 'BRIGA'; K.desde = K.vistoEm = t; }
          break;
        }
        o.estado = 'ATACAR'; o.insiste = true; o.olhar = o.rumo; o.mira = o.ve;
        /* entre uma rajada e outra, abaixa atrás da lataria */
        agacha = q && longe < 1 && !e.avisoAte && !e.burstLeft && (!o.ve || e.nextBurst - t > 0.6) ? 0.8 : 0;
        break;
      }
      case 'RENDE':
        o.estado = 'PATRULHA'; o.olhar = o.rumo;
        if (t - K.desde > C.RENDE_S || o.d > K.solta) irEmbora('VAI', t);   // o jogador foi embora: ele também
        break;
      default:                                                             // DESISTE, FOGE, VAI: sai andando (ou correndo) para longe, e segue
        if (Math.hypot(K.sai.x - p.x, K.sai.z - p.z) < 4) irEmbora(K.fase, K.desde);
        o.estado = 'PATRULHA'; o.alvo = K.sai; o.vel = K.fase === 'FOGE' ? 4.2 : 1.6; o.chega = 2;
    }
    P.agacha += (agacha - P.agacha) * Math.min(1, dt * 5);
    P.rende += ((K.fase === 'RENDE' ? 1 : 0) - P.rende) * Math.min(1, dt * 5);
  }
  function ferido(e) {
    if (K.fase === 'AVISA' || K.fase === 'DESCE') { K.fase = 'BRIGA'; K.desde = relogio; }
    K.provocado = true;
    if (K.decidiu || e.health <= 0 || e.health > e.maxHp * C.FERIDO || (K.fase !== 'BRIGA')) return;
    K.decidiu = true;
    if (sorte() < (C.RENDE_PERFIL[K.perfil] ?? 0.6)) {
      K.fase = 'RENDE'; K.desde = relogio; K.rendido = true; e.enabled = false; e.desarmado = e.semPonto = true;   // sem arma não é alvo de mira, nem inimigo no radar, nem abate
      K.solta = Math.max(C.SOLTA_M, Math.hypot(player.pos.x - e.group.position.x, player.pos.z - e.group.position.z) + 6);
      e.burstLeft = e.avisoAte = 0; if (diretor) diretor.soltar(e);
      largarArma(C.PONTOS_RENDE);
      avisar({ titulo: 'ELE SE RENDEU', sub: `largou a arma · +${C.PONTOS_RENDE}`, prio: 'nota' });
    } else irEmbora('FOGE', relogio);
  }
  function morreu(e) {
    const rendido = K.rendido;
    largarArma(0);
    K.fase = 'CAIDO'; K.caiuEm = relogio; e.enabled = true;
    /* desarmado e de mãos ao alto não é defesa: é o crime do civil (js/procurado.js) */
    if (rendido && procurado) procurado.abateu('civil', e.group.position);
  }

  /* ================= O QUADRO ================= */
  function update(dt, t) {
    relogio = t; K.agora = t;
    if (!ativo()) { if (K.fase !== 'GUARDADO') guardar(); if (nAvariados) for (let i = 0; i < avarias.length; i++) consertar(avarias[i]); return; }
    const R = Transito.rodando;
    for (let i = 0; i < R.length; i++) vigiar(R[i], dt);
    if (nAvariados) cuidarDasAvarias(dt);
    if (K.fase === 'GUARDADO') return;
    /* some quando ninguém vê: caído, rendido que foi embora, quem desistiu ou fugiu */
    const p = e.group.position, d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
    if (K.fase === 'CAIDO' || K.fase === 'DESISTE' || K.fase === 'FOGE' || K.fase === 'VAI') {
      const visto = ve(p.x, p.y + 1.6, p.z) || ve(p.x, p.y + 0.6, p.z);
      if (visto) { K.foraDesde = -1; K.olhadoEm = t; } else if (K.foraDesde < 0) K.foraDesde = t;
      const fora = K.foraDesde >= 0 && t - K.foraDesde >= C.SOME_FORA_S;
      if (K.fase === 'CAIDO' ? t - K.caiuEm > C.CORPO_S && fora : d > C.SOME_M || (fora && d > C.SOME_PERTO_M) || (t - K.desde > C.VAI_MAX_S && !visto)) guardar();
    }
  }

  function recomecar() {
    e.corpo.viver(); guardar(); portao.recomecar();
    for (const a of avarias) consertar(a);
    for (const k in K.conta) K.conta[k] = 0;
    K.confrontos = 0; K.zona = ''; K.ultima = null;
  }

  return { e, estado: K, portao: portao.estado, avarias, update, recomecar, descer, bala, get fase() { return K.fase; } };
}
