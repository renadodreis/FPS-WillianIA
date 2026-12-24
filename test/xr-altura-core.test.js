/* A ALTURA DO JOGADOR EM VR, sem navegador: gente sentada, de pé, tremendo,
   agachando, sentando e levantando no meio da partida (js/xr/xraltura.js).

   A régua é a ALTURA DO OLHO NO JOGO = leitura do aparelho + deslocamento, que
   é o que a pessoa vê. Nada aqui compara o módulo com o que ele mesmo calculou. */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

let M;
before(async () => { M = await import('../js/xr/xraltura.js'); });

const DT = 1 / 72;
/* tremor de quem está parado: ±6 mm de respiração e ±4 mm de balanço */
const treme = t => 0.006 * Math.sin(t * 1.7) + 0.004 * Math.sin(t * 5.3);

/* A pessoa no cômodo: altura, frente/trás (`re` = metros para trás de onde estava) e
   lado, olhando para `rumo`. `passo` é a maior mudança da vista num quadro que a
   cabeça não fez: é o salto que o dono não quer ver. */
function sessao(armazem, rumo = 0.7) {
  const A = M.criarAlturaXR({ armazem });
  let t = 0, y = null, re = 0, lado = 0;
  const fx = -Math.sin(rumo), fz = -Math.cos(rumo);
  const S = {
    A, olho: () => y + A.desloc, max: 0, min: 9, saltos: 0, passo: 0, tr: 0,
    ir(alvo, s, sinais, { re: re1 = re, lado: lado1 = lado, balanco = 0 } = {}) {
      const y0 = y === null ? alvo : y - S.tr, r0 = re, l0 = lado, n = Math.max(1, Math.round(s / DT));
      for (let i = 1; i <= n; i++) {
        t += DT; S.tr = treme(t) + balanco * 0.03 * Math.sin(t * 0.9);
        const k = i / n, e = k * k * (3 - 2 * k), antes = y === null ? null : S.olho();
        y = y0 + (alvo - y0) * e + S.tr; re = r0 + (re1 - r0) * e; lado = l0 + (lado1 - l0) * e;
        const b = 0.012 * Math.sin(t * 1.1) + balanco * 0.05 * Math.sin(t * 0.7), c = 0.012 * Math.sin(t * 0.8) + balanco * 0.12 * Math.sin(t * 0.5);
        const tras = re + b, l = lado + c;
        A.medir(DT, y, sinais, { x: 3 - fx * tras - fz * l, z: -2 - fz * tras + fx * l, fx, fz });
        if (A.saltou()) S.saltos++;
        if (antes !== null) S.passo = Math.max(S.passo, Math.abs(S.olho() - antes));
        S.max = Math.max(S.max, S.olho()); S.min = Math.min(S.min, S.olho());
      }
      return S;
    },
    ficar(s, sinais, o) { return S.ir(y - S.tr, s, sinais, o); },
    /* sentar numa cadeira: o tronco vai à frente, o quadril vai para trás e desce */
    sentar(h, sinais) { return S.ir(y - S.tr - 0.08, 0.35, sinais, { re: re - 0.12 }).ir(h, 0.9, sinais, { re: re + 0.46 }); },
    levantar(h, sinais) { return S.ir(y - S.tr - 0.03, 0.3, sinais, { re: re - 0.2 }).ir(h, 0.8, sinais, { re: re - 0.14 }); },
    limpa() { S.max = 0; S.min = 9; S.saltos = 0; S.passo = 0; return S; },
  };
  return S;
}
/* o quadro mais rápido de uma cabeça de verdade (agachar em 0,4 s): 2 m/s */
const PASSO_MAX = 2.0 * DT;
const armazem = () => { const o = {}; return { getItem: k => o[k] ?? null, setItem: (k, v) => { o[k] = v; } }; };
const ANDANDO = { andando: true };

describe('altura automática', () => {
  for (const h of [0.70, 0.90, 1.05, 1.20, 1.35]) {
    it(`cabeça a ${h.toFixed(2)} m (sentado ou chão errado): o olho vai a 1,62 m`, () => {
      const S = sessao().ir(h, 0.1);
      assert.ok(Math.abs(S.olho() - 1.62) < 0.02, `no primeiro instante o olho estava a ${S.olho().toFixed(3)} m`);
      S.limpa().ficar(120, ANDANDO);
      assert.ok(S.min > 1.60 && S.max < 1.65, `em 2 min o olho andou de ${S.min.toFixed(3)} a ${S.max.toFixed(3)} m com a cabeça parada`);
      assert.equal(S.saltos, 0, 'tremor de cabeça não pode piscar a tela');
      assert.equal(S.A.agachado, false);
    });
  }
  for (const h of [1.60, 1.80, 2.05]) {
    it(`cabeça a ${h.toFixed(2)} m (de pé): a altura é a do aparelho`, () => {
      const S = sessao().ir(h, 0.1).ficar(60);
      assert.ok(Math.abs(S.olho() - h) < 0.02, `olho a ${S.olho().toFixed(3)} m`);
      assert.equal(S.A.desloc, 0);
    });
  }
  it('chão marcado baixo demais (cabeça a 2,20 m) não vira torre de vigia', () => {
    assert.ok(sessao().ir(2.2, 0.1).ficar(5).olho() <= 2.12);
  });
});

describe('trocar de postura no meio da partida, sem menu e sem salto', () => {
  for (const [de, para] of [[1.65, 1.15], [1.80, 1.28], [1.58, 1.02]]) {
    it(`de pé (${de}) → sentou (${para}) → de pé, com a vista contínua`, () => {
      const S = sessao().ir(de, 2).limpa().sentar(para).ficar(8);
      assert.equal(S.A.agachado, false, 'quem sentou ficou agachado');
      assert.ok(Math.abs(S.olho() - 1.62) < 0.03, `sentado, o olho ficou a ${S.olho().toFixed(3)} m`);
      S.levantar(de).ficar(3);
      assert.ok(Math.abs(S.olho() - de) < 0.03, `de pé, o olho ficou a ${S.olho().toFixed(3)} m`);
      assert.ok(S.max <= Math.max(de, 1.62) + 0.17, `no caminho a vista passou por ${S.max.toFixed(2)} m`);
      assert.ok(S.passo < PASSO_MAX, `a vista saltou ${(S.passo * 100).toFixed(1)} cm num quadro`);
      assert.equal(S.saltos, 0, 'piscou a tela numa troca que ninguém pediu');
    });
  }
  it('dez idas e voltas, andando e mirando no caminho', () => {
    const S = sessao().ir(1.65, 2).limpa();
    for (let i = 0; i < 10; i++) {
      S.sentar(1.15, ANDANDO).ficar(3, { ocupado: true }).ficar(7, ANDANDO);
      assert.ok(Math.abs(S.olho() - 1.62) < 0.04, `volta ${i}: sentado a ${S.olho().toFixed(3)} m`);
      S.levantar(1.65, ANDANDO).ficar(4, ANDANDO);
      assert.ok(Math.abs(S.olho() - 1.65) < 0.04, `volta ${i}: de pé a ${S.olho().toFixed(3)} m`);
    }
    assert.ok(S.passo < PASSO_MAX, `a vista saltou ${(S.passo * 100).toFixed(1)} cm num quadro`);
  });
  it('sentou de um jeito que não se vê (sem recuar) e apertou PULAR: levanta na hora', () => {
    const S = sessao().ir(1.65, 1).ir(1.15, 0.8).ficar(1.6);
    assert.equal(S.A.agachado, true);
    S.ficar(0.1, { levanta: true }).ficar(1);
    assert.ok(Math.abs(S.olho() - 1.62) < 0.03, `olho a ${S.olho().toFixed(3)} m`);
  });
  it('sentou sem recuar e apertou o botão ANTES de a cabeça assentar: vale do mesmo jeito', () => {
    const S = sessao().ir(1.65, 1).ir(1.15, 0.4).ficar(0.1, { levanta: true }).ficar(1.9);
    assert.ok(Math.abs(S.olho() - 1.62) < 0.03, `olho a ${S.olho().toFixed(3)} m`);
  });
  it('sentou sem recuar e não fez nada: o visor pergunta uma vez, e no máximo duas por sessão', () => {
    const S = sessao().ir(1.65, 1); let n = 0;
    const conta = s => { for (let i = 0; i < s * 4; i++) { S.ficar(0.25); if (S.A.duvida()) n++; } };
    S.ir(1.15, 0.5); conta(5); assert.equal(n, 0, 'perguntou a quem acabou de se abaixar');
    conta(60); assert.equal(n, 1);
    for (let i = 0; i < 4; i++) { S.ir(1.65, 0.5).ficar(1).ir(1.15, 0.5); conta(8); }
    assert.equal(n, 2);
  });
  it('sentou morto ou fora da partida: 3 s bastam', () => {
    const S = sessao().ir(1.70, 1).ir(1.12, 0.8, { calmo: true }).ficar(4.2, { calmo: true });
    assert.ok(Math.abs(S.olho() - 1.62) < 0.03, `olho a ${S.olho().toFixed(3)} m`);
  });
});

describe('agachar de verdade nunca vira sentar', () => {
  /* onde a cabeça vai, medido do lugar onde a pessoa estava em pé */
  const JEITOS = {
    'de cócoras': [1.00, 0.04], 'meio agachado': [1.25, 0.08], 'um joelho no chão': [1.18, -0.15], 'de joelhos': [1.20, -0.25],
  };
  for (const [nome, [h, re]] of Object.entries(JEITOS)) {
    for (const [como, sinais] of [['parado', undefined], ['mirando', { ocupado: true }]]) {
      it(`${nome}, ${como} 30 s atrás da cobertura (e mais 90 s)`, () => {
        const S = sessao().ir(1.65, 2).ir(h, 0.5, sinais, { re }).limpa().ficar(30, sinais, { balanco: 1 });
        assert.ok(S.max < h + 0.06, `em 30 s a vista subiu a ${S.max.toFixed(2)} m e expôs quem estava escondido`);
        S.ficar(90, sinais);
        assert.equal(S.A.agachado, true);
        assert.ok(S.max < h + 0.06, `em 2 min a vista subiu a ${S.max.toFixed(2)} m`);
        S.ir(1.65, 0.5, undefined, { re: 0 }).ficar(0.5);
        assert.equal(S.A.agachado, false);
        assert.ok(Math.abs(S.olho() - 1.65) < 0.03);
      });
    }
  }
  it('agachado, espia por cima e pelos lados e volta: 12 vezes', () => {
    const S = sessao().ir(1.65, 2).ir(1.10, 0.5);
    for (let i = 0; i < 12; i++) S.ir(1.48, 0.4, undefined, { lado: 0.2 }).ficar(0.8).ir(1.10, 0.4, undefined, { lado: 0 }).ficar(3);
    assert.equal(S.A.agachado, true);
    assert.ok(Math.abs(S.olho() - 1.10) < 0.03, `olho a ${S.olho().toFixed(3)} m`);
  });
  it('atravessar o mato agachado, 40 s no analógico', () => {
    const S = sessao().ir(1.65, 2).ir(1.15, 0.5).limpa().ficar(40, ANDANDO, { balanco: 1 });
    assert.ok(S.max < 1.21, `a vista subiu a ${S.max.toFixed(2)} m`);
  });
  it('sentado, debruçar 35 cm agacha pelo tempo que for, e voltar levanta', () => {
    const S = sessao().ir(1.18, 1).ir(0.83, 0.5, undefined, { re: -0.2 }).ficar(60);
    assert.equal(S.A.agachado, true);
    assert.ok(Math.abs(S.olho() - 1.27) < 0.03, `olho a ${S.olho().toFixed(3)} m`);
    S.ir(1.18, 0.5, undefined, { re: 0 }).ficar(1);
    assert.equal(S.A.agachado, false);
    assert.ok(Math.abs(S.olho() - 1.62) < 0.03);
  });
  it('sentado, escorregar 13 cm na cadeira não rouba altura', () => {
    const S = sessao().ir(1.20, 1).ir(1.07, 2).ficar(33);
    assert.ok(Math.abs(S.olho() - 1.62) < 0.03, `olho a ${S.olho().toFixed(3)} m`);
  });
  it('de pé, um pico de rastreio de 0,4 s não deixa ninguém agachado', () => {
    const A = M.criarAlturaXR(), por = (y, seg) => { for (let i = 0; i < seg / DT; i++) A.medir(DT, y); };
    por(1.70, 1); por(2.05, 0.4); por(1.70, 1);      // sem tremor: com ele o candidato começa baixo
    assert.equal(A.agachado, false, `a referência ficou em ${A.ref.toFixed(2)} m`);
  });
  it('um pico de 0,2 s (ajeitar o aparelho) não muda nada depois', () => {
    const S = sessao().ir(1.15, 2).ir(1.60, 0.1).ir(1.15, 0.1).ficar(1);
    assert.ok(Math.abs(S.olho() - 1.62) < 0.03);
    assert.equal(S.A.agachado, false);
  });
});

describe('ninguém ganha altura no online', () => {
  it('sentado que se ergue para espiar não passa de 1,78 m, nem com o ajuste no máximo de 1,97', () => {
    const S = sessao(armazem()).ir(1.15, 2);
    S.limpa();
    for (let i = 0; i < 20; i++) S.ir(1.60, 0.12).ir(1.15, 0.12).ficar(0.6);
    assert.ok(S.max <= 1.79, `espiou de ${S.max.toFixed(2)} m`);
    S.A.preferir({ ajuste: 9 });
    S.ficar(0.5);
    assert.ok(S.olho() <= 1.85 + 0.02, `o ajuste fino pôs o olho a ${S.olho().toFixed(2)} m`);
  });
  it('modo SENTADO escolhido de pé não ergue ninguém', () => {
    const S = sessao(armazem()).ir(1.70, 1);
    S.A.preferir({ modo: 'sentado' });
    S.ficar(1);
    assert.ok(Math.abs(S.olho() - 1.62) < 0.03, `olho a ${S.olho().toFixed(2)} m`);
  });
});

describe('menu', () => {
  it('EM PÉ respeita o aparelho; a escolha e o ajuste ficam gravados', () => {
    const g = armazem(), S = sessao(g).ir(1.30, 1);
    S.A.preferir({ modo: 'empe' });
    S.ficar(20, ANDANDO);
    assert.ok(Math.abs(S.olho() - 1.30) < 0.02, `olho a ${S.olho().toFixed(2)} m`);
    S.A.ajustar(+1); S.A.ajustar(+1);
    const B = M.criarAlturaXR({ armazem: g });
    assert.equal(B.modo, 'empe');
    assert.ok(Math.abs(B.ajuste - 0.04) < 1e-9);
  });
  it('gravar não apaga as outras preferências de VR', () => {
    const g = armazem(); g.setItem('callofai_vr', JSON.stringify({ modo: 'passos' }));
    M.criarAlturaXR({ armazem: g }).proximo();
    assert.deepEqual(JSON.parse(g.getItem('callofai_vr')), { modo: 'passos', altura: 'sentado' });
  });
  it('RECENTRAR refaz a medida: agachado há um segundo, a postura de agora vira a normal', () => {
    const S = sessao().ir(1.70, 1).ir(1.20, 0.5).ficar(1);
    S.A.calibrar();
    assert.ok(Math.abs(S.olho() - 1.62) < 0.02);
    assert.equal(S.A.agachado, true, 'até o próximo quadro');
    S.ficar(0.1);
    assert.equal(S.A.agachado, false);
  });
});
