// strumenti/ProvaFunzioni.ps1, prova 3 (0.66.2): l'elenco col codice e senza
// firma risponde 200 con l'interruttore «Solo dispositivi registrati» spento e
// 401 `solo_registrati` con l'interruttore acceso; tutti e due sono giusti, e la
// riga dice quale. Lo script gira con pwsh, con l'Azure CLI finto
// (collaudi/finto-az.mjs) in testa al PATH e con `-Base` verso funzioni finte
// su 127.0.0.1. Non tocca Azure. Senza pwsh il collaudo si salta e lo dice.
//
// PREVISIONE, scritta prima di girarlo:
//  (1) interruttore spento: esce con 0; la riga 3 dice «ok» e «spento»; 5 «ok».
//  (2) interruttore acceso: esce con 0; la riga 3 dice «ok» e «acceso»;
//      sul codice di prima (solo 200) usciva con 1 e la riga 3 era DIVERSO.
//  (3) la prova 3 risponde 401 `token_non_valido` o 500: esce con 1, riga 3
//      DIVERSO, senza «spento» né «acceso».
//  In nessun caso la chiave o il codice sono sullo schermo.
//
// Dalla 0.70.0 (funzioni sul Flex, dove il nome host può avere un suffisso):
//  (4) l'indirizzo si legge da `defaultHostName` con `az resource show -g -n
//      --resource-type Microsoft.Web/sites -o json`; la riga «Funzioni:» dice
//      `https://<defaultHostName>/api`; nessuna chiamata ad az con `--query`;
//      chiave e codice letti con `-o json`. Sul codice di prima: rosso (nessun
//      `resource show`, due `--query`).
//  (5) senza `defaultHostName`: esce con 1 prima di ogni prova, e lo dice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const qui = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(qui, '..', 'strumenti', 'ProvaFunzioni.ps1');
const FINTO_AZ = path.join(qui, 'finto-az.mjs');
const CHIAVE = 'Ab0Cd1Ef2Gh3Ij4Kl5Mn6Op7Qr8St9Uv0Wx-collaudo';
const CODICE = 'LLI-SEGN-codice-di-collaudo-prova-funzioni';
const pwsh = spawnSync('pwsh', ['-NoProfile', '-Command', '1'], { encoding: 'utf8' });
const senzaPwsh = pwsh.error || pwsh.status !== 0;

// Le funzioni finte: `modo` decide la risposta della prova 3.
function funzioniFinte() {
  const stato = { modo: 'spento' };
  const server = http.createServer((req, res) => {
    let corpo = '';
    req.on('data', c => { corpo += c; });
    req.on('end', () => {
      const u = new URL(req.url, 'http://127.0.0.1');
      const d = JSON.parse(corpo || '{}');
      const rispondi = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(o === undefined ? '' : JSON.stringify(o)); };
      if (u.searchParams.get('code') !== CHIAVE) return rispondi(401);
      if (d.token !== CODICE) return rispondi(401, { esito: 'token_non_valido' });
      if (u.pathname.endsWith('/sal')) return rispondi(400, { esito: 'payload_incompleto', campo: 'impronta' });
      if (stato.modo === 'acceso') return rispondi(401, { esito: 'solo_registrati' });
      if (stato.modo === 'token') return rispondi(401, { esito: 'token_non_valido' });
      if (stato.modo === 'guasto') return rispondi(500, { esito: 'errore_lettura' });
      return rispondi(200, { esito: 'ok', modalita: 'elenco', segnalazioni: [] });
    });
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({ stato, porta: server.address().port, chiudi: () => server.close() })));
}

function banco(porta) {
  const radice = fs.mkdtempSync(path.join(os.tmpdir(), 'collaudo prova funzioni '));
  const bin = path.join(radice, 'finto az');
  fs.mkdirSync(bin);
  if (process.platform === 'win32') {
    fs.writeFileSync(path.join(bin, 'az.cmd'), `@"${process.execPath}" "${FINTO_AZ}" %*\r\n`);
  } else {
    fs.writeFileSync(path.join(bin, 'az'), `#!/bin/sh\nexec "${process.execPath}" "${FINTO_AZ}" "$@"\n`, { mode: 0o755 });
  }
  const log = path.join(radice, 'chiamate.jsonl');
  const statoAz = path.join(radice, 'stato.json');
  fs.writeFileSync(log, '');
  fs.writeFileSync(statoAz, JSON.stringify({ altre: { TOKEN_SEGNALAZIONI: CODICE } }));
  // Asincrono: le funzioni finte girano in questo stesso processo, e uno
  // spawnSync fermerebbe il server che pwsh deve chiamare.
  const lancia = (altri = {}) => new Promise(ok => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^path$/i.test(k)));
    Object.assign(env, { PATH: `${bin}${path.delimiter}${process.env.PATH || ''}`, FINTO_AZ_LOG: log, FINTO_AZ_STATO: statoAz, FINTO_AZ_CHIAVE: CHIAVE }, altri);
    const p = spawn('pwsh', ['-NoProfile', '-File', SCRIPT, '-App', 'app-collaudo-0662', '-Gruppo', 'rg-collaudo', '-Base', `http://127.0.0.1:${porta}/api`], { env });
    let schermo = '';
    p.stdout.on('data', c => { schermo += c; });
    p.stderr.on('data', c => { schermo += c; });
    p.on('close', stato => ok({ stato, schermo }));
  });
  const chiamate = () => fs.readFileSync(log, 'utf8').split(/\r?\n/).filter(Boolean).map(l => JSON.parse(l).argomenti);
  return { lancia, chiamate, azzeraLog: () => fs.writeFileSync(log, ''), togli: () => fs.rmSync(radice, { recursive: true, force: true }) };
}

const riga = (schermo, n) => schermo.split(/\r?\n/).find(l => l.startsWith(`${n}. `)) || '';
const senzaSegreti = s => { assert.ok(!s.includes(CHIAVE), 'chiave a schermo'); assert.ok(!s.includes(CODICE), 'codice a schermo'); };

test('ProvaFunzioni.ps1, prova 3: interruttore spento o acceso, tutti e due giusti', { skip: senzaPwsh ? 'pwsh non disponibile' : false }, async () => {
  const f = await funzioniFinte();
  const b = banco(f.porta);
  try {
    f.stato.modo = 'spento';
    const spento = await b.lancia();
    assert.equal(spento.stato, 0, spento.schermo);
    assert.match(riga(spento.schermo, 3), /risposto 200 .* ok .*spento\)/);
    assert.equal(spento.schermo.split(/\r?\n/).filter(l => /^\d\. .* ok/.test(l)).length, 5, spento.schermo);
    senzaSegreti(spento.schermo);

    f.stato.modo = 'acceso';
    const acceso = await b.lancia();
    assert.equal(acceso.stato, 0, acceso.schermo);
    assert.match(riga(acceso.schermo, 3), /risposto 401 .*solo_registrati.* ok .*acceso\)/);
    senzaSegreti(acceso.schermo);

    for (const modo of ['token', 'guasto']) {
      f.stato.modo = modo;
      const r = await b.lancia();
      assert.equal(r.stato, 1, `${modo}: ${r.schermo}`);
      assert.match(riga(r.schermo, 3), /DIVERSO/);
      assert.doesNotMatch(riga(r.schermo, 3), /spento|acceso/);
      senzaSegreti(r.schermo);
    }
  } finally {
    b.togli();
    f.chiudi();
  }
});

test('ProvaFunzioni.ps1 (0.70.0): indirizzo da defaultHostName, az senza --query', { skip: senzaPwsh ? 'pwsh non disponibile' : false }, async () => {
  const f = await funzioniFinte();
  const b = banco(f.porta);
  try {
    const host = 'app-collaudo-0700-abc123.italynorth-01.azurewebsites.net';
    b.azzeraLog();
    const r = await b.lancia({ FINTO_AZ_HOST: host });
    assert.equal(r.stato, 0, r.schermo);
    assert.match(r.schermo, new RegExp(`Funzioni: https://${host.replace(/\./g, '\\.')}/api`));
    const c = b.chiamate();
    const show = c.filter(a => a[0] === 'resource' && a[1] === 'show');
    assert.equal(show.length, 1, JSON.stringify(c));
    assert.deepEqual([show[0][show[0].indexOf('-g') + 1], show[0][show[0].indexOf('-n') + 1], show[0][show[0].indexOf('--resource-type') + 1], show[0][show[0].indexOf('-o') + 1]],
      ['rg-collaudo', 'app-collaudo-0662', 'Microsoft.Web/sites', 'json']);
    assert.equal(c.filter(a => a.includes('--query')).length, 0, JSON.stringify(c));
    assert.ok(c.every(a => a.includes('-o') && a[a.indexOf('-o') + 1] === 'json'), JSON.stringify(c));
    senzaSegreti(r.schermo);

    b.azzeraLog();
    const senza = await b.lancia({ FINTO_AZ_HOST: '-' });
    assert.equal(senza.stato, 1, senza.schermo);
    assert.match(senza.schermo, /defaultHostName/);
    assert.equal(riga(senza.schermo, 1), '');
    senzaSegreti(senza.schermo);
  } finally {
    b.togli();
    f.chiudi();
  }
});
