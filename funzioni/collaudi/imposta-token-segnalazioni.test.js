// Lo script strumenti/imposta-token-segnalazioni.js (0.66.2), con lo stesso
// Azure CLI finto di imposta-chiave-invito (collaudi/finto-az.mjs) in testa al
// PATH, in una cartella col nome che ha uno spazio. Non tocca Azure.
//
// PREVISIONE, scritta prima di girarlo:
//  (1) senza `--conferma`: esce con 1 e non chiama `az`.
//  (2) INVITO_CHIAVE_FUNZIONI assente: esce con 1 dopo una sola lettura delle
//      impostazioni, nessuna scrittura.
//  (3) prima volta: esce con 0; chiamate list, list, set, list; il codice
//      nuovo è `LLI-SEGN-` + 43 caratteri base64url (52 in tutto, ≥ 32),
//      diverso dal vecchio; arriva ad `az` SOLO dentro il file di
//      `--settings @file`; non è sullo schermo (c'è solo «52 caratteri»); il
//      file e la cartella temporanei non ci sono più.
//  (4) di nuovo: esce con 0 e scrive un ALTRO codice (ogni esecuzione è un
//      cambio): 2 esecuzioni, 2 codici diversi, nessuno uguale al vecchio.
//  (5) `appsettings set` che fallisce e riporta il valore su stdout e stderr:
//      esce con 1, sullo schermo lo stato di uscita e una frase nostra, il
//      codice tentato no; cartella temporanea tolta; impostazione invariata.
//  (6) nomi con caratteri da shell: esce con 1 prima di chiamare `az`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const qui = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(qui, '..', 'strumenti', 'imposta-token-segnalazioni.js');
const FINTO_AZ = path.join(qui, 'finto-az.mjs');
// Inventati.
const CHIAVE = 'Ab0+Cd1/Ef2_Gh3-Ij4Kl5Mn6Op7Qr8St9Uv0Wx==';
const VECCHIO = 'LLI-SEGN-codice-vecchio-di-collaudo-0662';
const FORMA = /^LLI-SEGN-[A-Za-z0-9_-]{43}$/;

function banco({ conChiave = true } = {}) {
  const radice = fs.mkdtempSync(path.join(os.tmpdir(), 'collaudo token segnalazioni '));
  const bin = path.join(radice, 'finto az');
  const tmp = path.join(radice, 'tmp');
  fs.mkdirSync(bin);
  fs.mkdirSync(tmp);
  if (process.platform === 'win32') {
    fs.writeFileSync(path.join(bin, 'az.cmd'), `@"${process.execPath}" "${FINTO_AZ}" %*\r\n`);
  } else {
    fs.writeFileSync(path.join(bin, 'az'), `#!/bin/sh\nexec "${process.execPath}" "${FINTO_AZ}" "$@"\n`, { mode: 0o755 });
  }
  const log = path.join(radice, 'chiamate.jsonl');
  const stato = path.join(radice, 'stato.json');
  fs.writeFileSync(log, '');
  fs.writeFileSync(stato, JSON.stringify({ ...(conChiave ? { valore: CHIAVE } : {}), altre: { TOKEN_SEGNALAZIONI: VECCHIO } }));
  const lancia = ({ gruppo = 'rg-collaudo(1)', app = 'app-collaudo-0662', fallisci = '', conferma = true } = {}) => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(path|tmp|temp|tmpdir)$/i.test(k)));
    Object.assign(env, {
      PATH: `${bin}${path.delimiter}${process.env.PATH || ''}`,
      TMP: tmp, TEMP: tmp, TMPDIR: tmp,
      FINTO_AZ_LOG: log, FINTO_AZ_STATO: stato, FINTO_AZ_CHIAVE: CHIAVE, FINTO_AZ_FALLISCI: fallisci,
    });
    const r = spawnSync(process.execPath, [SCRIPT, '--gruppo', gruppo, '--app', app, ...(conferma ? ['--conferma'] : [])], { env, encoding: 'utf8' });
    return { stato: r.status, schermo: `${r.stdout}${r.stderr}` };
  };
  const chiamate = () => fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map(r => JSON.parse(r));
  const impostazione = () => JSON.parse(fs.readFileSync(stato, 'utf8'));
  const tmpVuota = () => fs.readdirSync(tmp).length === 0;
  const togli = () => fs.rmSync(radice, { recursive: true, force: true });
  return { lancia, chiamate, impostazione, tmpVuota, togli };
}

// Il codice non c'è, intero o a pezzi lunghi.
function senzaCodice(testo, codice, dove) {
  for (const f of [codice, codice.slice(0, 20), codice.slice(-16)]) assert.ok(!String(testo).includes(f), `${dove}: c'è il codice (${f.length} caratteri)`);
}

test('(1) senza --conferma non chiama az', () => {
  const b = banco();
  try {
    const r = b.lancia({ conferma: false });
    assert.equal(r.stato, 1, r.schermo);
    assert.match(r.schermo, /con --conferma/);
    assert.equal(b.chiamate().length, 0);
    assert.equal(b.impostazione().altre.TOKEN_SEGNALAZIONI, VECCHIO);
  } finally {
    b.togli();
  }
});

test('(2) senza INVITO_CHIAVE_FUNZIONI non scrive', () => {
  const b = banco({ conChiave: false });
  try {
    const r = b.lancia();
    assert.equal(r.stato, 1, r.schermo);
    assert.match(r.schermo, /manca INVITO_CHIAVE_FUNZIONI/);
    assert.deepEqual(b.chiamate().map(x => x.argomenti.slice(0, 4).join(' ')), ['functionapp config appsettings list']);
    assert.equal(b.impostazione().altre.TOKEN_SEGNALAZIONI, VECCHIO);
  } finally {
    b.togli();
  }
});

test('(3) (4) codice nuovo, casuale, solo nel file di --settings; ogni esecuzione un codice diverso', () => {
  const b = banco();
  try {
    const r = b.lancia();
    assert.equal(r.stato, 0, r.schermo);
    const nuovo = b.impostazione().altre.TOKEN_SEGNALAZIONI;
    assert.match(nuovo, FORMA);
    assert.equal(nuovo.length, 52);
    assert.notEqual(nuovo, VECCHIO);
    senzaCodice(r.schermo, nuovo, 'schermo');
    assert.match(r.schermo, /Impostato un TOKEN_SEGNALAZIONI nuovo su app-collaudo-0662 \(52 caratteri, riletto\)/);
    const c = b.chiamate();
    assert.deepEqual(c.map(x => x.argomenti.slice(0, 4).join(' ')), [
      'functionapp config appsettings list', 'functionapp config appsettings list', 'functionapp config appsettings set', 'functionapp config appsettings list',
    ]);
    for (const x of c) {
      senzaCodice(JSON.stringify(x.argomenti), nuovo, 'argomenti di az');
      assert.ok(!x.sconosciuto && !x.settingsSenzaFile, JSON.stringify(x));
    }
    assert.deepEqual(c[2].argomenti.slice(4, 8), ['-g', 'rg-collaudo(1)', '-n', 'app-collaudo-0662']);
    assert.ok(c[2].file && !fs.existsSync(c[2].file) && !fs.existsSync(path.dirname(c[2].file)), 'file temporaneo tolto');
    assert.ok(b.tmpVuota(), 'cartella temporanea vuota');
    assert.equal(b.impostazione().valore, CHIAVE, 'la chiave delle funzioni non si tocca');

    const r2 = b.lancia();
    assert.equal(r2.stato, 0, r2.schermo);
    const altro = b.impostazione().altre.TOKEN_SEGNALAZIONI;
    assert.match(altro, FORMA);
    assert.notEqual(altro, nuovo);
    senzaCodice(r2.schermo, altro, 'schermo (2)');
    assert.equal(b.impostazione().scritture, 2);
  } finally {
    b.togli();
  }
});

test('(5) appsettings set che fallisce e riporta il valore: a schermo solo stato di uscita e frase nostra', () => {
  const b = banco();
  try {
    const r = b.lancia({ fallisci: 'set' });
    assert.equal(r.stato, 1, r.schermo);
    const [tentato] = b.impostazione().tentati;
    assert.match(tentato, FORMA);
    senzaCodice(r.schermo, tentato, 'schermo');
    assert.match(r.schermo, /non è riuscito a scrivere TOKEN_SEGNALAZIONI \(stato di uscita: 1\)/);
    const c = b.chiamate();
    assert.equal(c.length, 3);
    assert.ok(!fs.existsSync(c[2].file), 'file temporaneo tolto anche col fallimento');
    assert.ok(b.tmpVuota(), 'cartella temporanea vuota');
    assert.equal(b.impostazione().altre.TOKEN_SEGNALAZIONI, VECCHIO);
  } finally {
    b.togli();
  }
});

test('(6) nomi con caratteri da shell: rifiutati prima di chiamare az', () => {
  const b = banco();
  try {
    for (const gruppo of ['rg&calc', 'rg"x', 'rg%PATH%', 'rg|more']) {
      const r = b.lancia({ gruppo });
      assert.equal(r.stato, 1, r.schermo);
      assert.match(r.schermo, /gruppo di risorse ha caratteri/);
    }
    assert.equal(b.chiamate().length, 0);
  } finally {
    b.togli();
  }
});
