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

function sessao(armazem) {
  const A = M.criarAlturaXR({ armazem });
  let t = 0, y = null;
  const S = {
    A, olho: () => y + A.desloc, max: 0, min: 9, saltos: 0,
    /* leva a cabeça até `alvo` em `s` segundos e segue por quadros de 72 Hz */
    ir(alvo, s, sinais) {
      const y0 = y === null ? alvo : y - S.tr, n = Math.max(1, Math.round(s / DT));
      for (let i = 1; i <= n; i++) {
        t += DT; S.tr = treme(t);
        y = y0 + (alvo - y0) * i / n + S.tr;
        A.medir(DT, y, sinais);
        if (A.saltou()) S.saltos++;
        S.max = Math.max(S.max, S.olho()); S.min = Math.min(S.min, S.olho());
      }
      return S;
    },
    ficar(s, sinais) { return S.ir(y - S.tr, s, sinais); },
    limpa() { S.max = 0; S.min = 9; S.saltos = 0; return S; },
    tr: 0,
  };
  return S;
}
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
  for (const h of [1.60, 1.80]) {
    it(`cabeça a ${h.toFixed(2)} m (de pé): a altura é a do aparelho`, () => {
      const S = sessao().ir(h, 0.1).ficar(60);
      assert.ok(Math.abs(S.olho() - h) < 0.02, `olho a ${S.olho().toFixed(3)} m`);
      assert.equal(S.A.desloc, 0);
    });
  }
  it('chão marcado baixo demais (cabeça a 2,20 m) não vira torre de vigia', () => {
    assert.ok(sessao().ir(2.2, 0.1).ficar(5).olho() <= 1.87);
  });
});

describe('agachar e sentar são coisas diferentes', () => {
  it('de pé, agachar baixa a vista o mesmo tanto e agacha no jogo', () => {
    const S = sessao().ir(1.65, 1).ir(1.15, 0.5).ficar(8);
    assert.ok(Math.abs(S.olho() - 1.15) < 0.02, `agachado o olho estava a ${S.olho().toFixed(3)} m`);
    assert.equal(S.A.agachado, true);
    S.ir(1.65, 0.5).ficar(0.5);
    assert.equal(S.A.agachado, false);
    assert.ok(Math.abs(S.olho() - 1.65) < 0.02);
  });
  it('parado atrás da cobertura e mirando, 60 s de cócoras continuam agachados', () => {
    const S = sessao().ir(1.65, 1).ir(1.10, 0.5).ficar(60, { ocupado: true });
    assert.equal(S.A.agachado, true, 'a vista subiu e expôs quem estava escondido');
    assert.ok(S.olho() < 1.13);
  });
  it('sentou no meio da partida e saiu andando: em pé no jogo em até 10 s', () => {
    const S = sessao().ir(1.65, 1).ir(1.15, 0.8).ficar(10, ANDANDO);
    assert.equal(S.A.agachado, false, 'quem sentou ficou agachado');
    assert.ok(Math.abs(S.olho() - 1.62) < 0.03, `olho a ${S.olho().toFixed(3)} m`);
    assert.equal(S.saltos, 1, 'a troca grande acontece uma vez, no escuro');
  });
  it('sentou e apertou PULAR: em pé na hora', () => {
    const S = sessao().ir(1.65, 1).ir(1.15, 0.8).ficar(1.6);
    assert.equal(S.A.agachado, true);
    S.ficar(0.1, { levanta: true });
    assert.ok(Math.abs(S.olho() - 1.62) < 0.03, `olho a ${S.olho().toFixed(3)} m`);
  });
  it('sentou com o menu aberto: 3 s bastam', () => {
    const S = sessao().ir(1.70, 1).ir(1.12, 0.8, { calmo: true }).ficar(3.2, { calmo: true });
    assert.ok(Math.abs(S.olho() - 1.62) < 0.03, `olho a ${S.olho().toFixed(3)} m`);
  });
  it('sentado, debruçar 35 cm agacha e voltar levanta, sem trocar a referência', () => {
    const S = sessao().ir(1.18, 1).ir(0.83, 0.5).ficar(2);
    assert.equal(S.A.agachado, true);
    assert.ok(Math.abs(S.olho() - 1.27) < 0.03, `olho a ${S.olho().toFixed(3)} m`);
    S.ir(1.18, 0.5).ficar(1);
    assert.equal(S.A.agachado, false);
    assert.ok(Math.abs(S.olho() - 1.62) < 0.03);
  });
  it('sentado, levantar da cadeira devolve a altura real', () => {
    const S = sessao().ir(1.15, 2).limpa().ir(1.68, 0.9).ficar(1.2);
    assert.ok(Math.abs(S.olho() - 1.68) < 0.03, `de pé o olho ficou a ${S.olho().toFixed(3)} m`);
    assert.ok(S.max <= 1.80, `no caminho a vista passou por ${S.max.toFixed(2)} m`);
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
