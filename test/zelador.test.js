/* ================================================================
   O ZELADOR (test/helpers/zelador.js): o teste morre de repente, e o servidor e o navegador dele vão junto.
   ÂNCORA: o sistema (`/proc/<pid>`), não a lista do módulo. Quem morre é um processo à parte, com `kill -9`, que não
   deixa rodar nada. Reinjeção: sem o `cuidar` do navegador ou do servidor, o caso 1 acusa o que ficou.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { CHROME } = require('./helpers/harness');

const HARNESS = path.join(__dirname, 'helpers', 'harness.js');
const QUEM = `const { bootGame } = require(${JSON.stringify(HARNESS)});
  bootGame({ port: 0 }).then(async h => { console.log('PRONTO ' + JSON.stringify([h.srv.pid, h.browser.process().pid]));
    if (process.argv[1] === 'fecha') { await h.close(); console.log('FECHOU'); } });`;
/* de pé = existe e não é zumbi */
const vivo = pid => { try { return !/^\d+ \(.*\) Z/.test(fs.readFileSync(`/proc/${pid}/stat`, 'utf8')); } catch { return false; } };
const espera = async (cond, ms) => { const fim = Date.now() + ms; while (!cond() && Date.now() < fim) await new Promise(f => setTimeout(f, 50)); return cond(); };

function sobe(t, modo) {
  const p = spawn(process.execPath, ['-e', QUEM, modo], { stdio: ['ignore', 'pipe', 'inherit'] }); let log = '';
  p.stdout.on('data', d => { log += d; }); t.after(() => p.kill('SIGKILL'));
  return { p, pids: () => { const m = /PRONTO (.*)/.exec(log); return m && JSON.parse(m[1]); }, diz: re => re.test(log) };
}

describe('o zelador dos testes', { skip: (!CHROME && 'Chrome não encontrado') || (!fs.existsSync('/proc/self/stat') && 'sem /proc'), timeout: 200000 }, () => {
  it('o teste morto de repente não deixa servidor nem navegador', async t => {
    const q = sobe(t, 'morre');
    assert.ok(await espera(() => q.pids(), 100000), 'cenário: o jogo não subiu');
    const pids = q.pids(); t.after(() => { for (const x of pids) if (vivo(x)) process.kill(x, 'SIGKILL'); });
    assert.ok(pids.every(vivo), `cenário: ${pids} não estavam de pé`);
    q.p.kill('SIGKILL');
    await espera(() => !pids.some(vivo), 8000);
    assert.deepEqual(pids.map(vivo), [false, false], '[servidor, navegador] ainda de pé 8 s depois');
  });

  it('o teste que fecha direito acaba na hora: o zelador não o segura', async t => {
    const q = sobe(t, 'fecha');
    assert.ok(await espera(() => q.diz(/FECHOU/), 100000), 'cenário: não fechou');
    const t0 = Date.now(); assert.ok(await espera(() => q.p.exitCode !== null, 5000), 'o processo do teste continuou aberto 5 s depois de fechar');
    t.diagnostic(`saiu ${Date.now() - t0} ms depois`);
  });
});
