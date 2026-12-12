// Lo script strumenti/imposta-chiave-invito.js (rilettura della 0.66.0, punti
// 1 e 2), con un Azure CLI finto (collaudi/finto-az.mjs) in testa al PATH, in
// una cartella col nome che ha uno spazio, e un fetch finto
// (collaudi/finto-fetch-chiave.mjs). Non tocca Azure.
//
// PREVISIONE, scritta prima di girarlo:
//  (1) prima scrittura: esce con 0; `az` riceve la chiave SOLO dentro il file
//      di `--settings @file`, mai fra gli argomenti; nessun argomento con `|`;
//      l'impostazione finta ha la chiave; la cartella temporanea non c'è più;
//      sullo schermo la chiave non c'è. Sul codice di prima, su Windows, cade:
//      la query con `|` spezza la riga in cmd.exe.
//  (2) seconda volta con la chiave già giusta: esce con 0, «niente da fare»,
//      nessuna scrittura.
//  (3) `appsettings set` che fallisce e riporta la chiave su stdout e stderr:
//      esce con 1, sullo schermo lo stato di uscita e una frase nostra, la
//      chiave no; la cartella temporanea non c'è più.
//  (4) `keys list` che fallisce: esce con 1, niente chiave sullo schermo,
//      nessuna altra chiamata.
//  (5) le funzioni non accettano la chiave, o non si raggiungono (con un
//      errore che contiene l'indirizzo con la chiave): esce con 1, nessuna
//      scrittura, niente chiave sullo schermo.
//  (6) un nome di gruppo con `&` o `"`: esce con 1 prima di chiamare `az`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const qui = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(qui, '..', 'strumenti', 'imposta-chiave-invito.js');
const FINTO_AZ = path.join(qui, 'finto-az.mjs');
const FINTO_FETCH = path.join(qui, 'finto-fetch-chiave.mjs');
// Inventata, con i caratteri dell'alfabeto delle chiavi di Azure.
const CHIAVE = 'Ab0+Cd1/Ef2_Gh3-Ij4Kl5Mn6Op7Qr8St9Uv0Wx==';

function banco() {
  const radice = fs.mkdtempSync(path.join(os.tmpdir(), 'collaudo chiave invito '));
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
  fs.writeFileSync(stato, '{}');
  const lancia = ({ gruppo = 'rg-collaudo(1)', app = 'app-collaudo-0660', fallisci = '', esitoFetch = 'token_non_valido' } = {}) => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(path|tmp|temp|tmpdir)$/i.test(k)));
    Object.assign(env, {
      PATH: `${bin}${path.delimiter}${process.env.PATH || ''}`,
      TMP: tmp, TEMP: tmp, TMPDIR: tmp,
      FINTO_AZ_LOG: log, FINTO_AZ_STATO: stato, FINTO_AZ_CHIAVE: CHIAVE, FINTO_AZ_FALLISCI: fallisci, FINTO_FETCH_ESITO: esitoFetch,
    });
    const r = spawnSync(process.execPath, ['--import', pathToFileURL(FINTO_FETCH).href, SCRIPT, '--gruppo', gruppo, '--app', app], { env, encoding: 'utf8' });
    return { stato: r.status, schermo: `${r.stdout}${r.stderr}` };
  };
  const chiamate = () => fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map(r => JSON.parse(r));
  const impostazione = () => JSON.parse(fs.readFileSync(stato, 'utf8'));
  const tmpVuota = () => fs.readdirSync(tmp).length === 0;
  const togli = () => fs.rmSync(radice, { recursive: true, force: true });
  return { lancia, chiamate, impostazione, tmpVuota, togli, stato };
}

// La chiave non c'è, intera o a pezzi lunghi, né in chiaro né codificata.
function senzaChiave(testo, dove) {
  const forme = [CHIAVE, encodeURIComponent(CHIAVE), JSON.stringify(CHIAVE).slice(1, -1), CHIAVE.slice(0, 16), CHIAVE.slice(-16)];
  for (const f of forme) assert.ok(!String(testo).includes(f), `${dove}: c'è la chiave (${f.length} caratteri)`);
}
function argomentiPuliti(chiamate) {
  for (const c of chiamate) {
    senzaChiave(JSON.stringify(c.argomenti), 'argomenti di az');
    assert.ok(!c.argomenti.some(a => a.includes('|')), `argomento con «|»: ${JSON.stringify(c.argomenti)}`);
    assert.ok(!c.sconosciuto && !c.settingsSenzaFile, JSON.stringify(c));
  }
}

test('(1) prima scrittura: chiave solo nel file di --settings, mai negli argomenti né a schermo', () => {
  const b = banco();
  try {
    const r = b.lancia();
    assert.equal(r.stato, 0, r.schermo);
    senzaChiave(r.schermo, 'schermo');
    assert.match(r.schermo, /Impostata INVITO_CHIAVE_FUNZIONI su app-collaudo-0660 \(\d+ caratteri/);
    const c = b.chiamate();
    assert.deepEqual(c.map(x => x.argomenti.slice(0, 4).join(' ')), [
      'functionapp keys list -g', 'functionapp config appsettings list', 'functionapp config appsettings set', 'functionapp config appsettings list',
    ]);
    // Gli argomenti arrivano interi, parentesi del gruppo comprese.
    assert.deepEqual(c[0].argomenti, ['functionapp', 'keys', 'list', '-g', 'rg-collaudo(1)', '-n', 'app-collaudo-0660', '--query', 'functionKeys.default', '-o', 'tsv']);
    argomentiPuliti(c);
    assert.equal(b.impostazione().valore, CHIAVE);
    assert.equal(b.impostazione().scritture, 1);
    assert.ok(c[2].file && !fs.existsSync(c[2].file) && !fs.existsSync(path.dirname(c[2].file)), 'file temporaneo tolto');
    assert.ok(b.tmpVuota(), 'cartella temporanea vuota');

    // (2) Di nuovo: niente da fare.
    const r2 = b.lancia();
    assert.equal(r2.stato, 0, r2.schermo);
    assert.match(r2.schermo, /niente da fare/);
    senzaChiave(r2.schermo, 'schermo (2)');
    assert.equal(b.impostazione().scritture, 1);
  } finally {
    b.togli();
  }
});

test('(3) appsettings set che fallisce e riporta la chiave: a schermo solo stato di uscita e frase nostra', () => {
  const b = banco();
  try {
    const r = b.lancia({ fallisci: 'set' });
    assert.equal(r.stato, 1, r.schermo);
    senzaChiave(r.schermo, 'schermo');
    assert.match(r.schermo, /non è riuscito a scrivere INVITO_CHIAVE_FUNZIONI \(stato di uscita: 1\)/);
    const c = b.chiamate();
    argomentiPuliti(c);
    assert.equal(c.length, 3);
    assert.ok(!fs.existsSync(c[2].file), 'file temporaneo tolto anche col fallimento');
    assert.ok(b.tmpVuota(), 'cartella temporanea vuota');
    assert.equal(b.impostazione().valore, undefined);
  } finally {
    b.togli();
  }
});

test('(4) keys list che fallisce: esce subito, niente a schermo della chiave', () => {
  const b = banco();
  try {
    const r = b.lancia({ fallisci: 'keys' });
    assert.equal(r.stato, 1, r.schermo);
    senzaChiave(r.schermo, 'schermo');
    assert.match(r.schermo, /leggere la chiave predefinita delle funzioni \(stato di uscita: 1\)/);
    assert.equal(b.chiamate().length, 1);
  } finally {
    b.togli();
  }
});

test('(5) funzioni che rifiutano la chiave o non si raggiungono: nessuna scrittura', () => {
  const b = banco();
  try {
    const rifiuto = b.lancia({ esitoFetch: 'modulo_spento' });
    assert.equal(rifiuto.stato, 1, rifiuto.schermo);
    assert.match(rifiuto.schermo, /non accettano questa chiave \(HTTP 401\)/);
    senzaChiave(rifiuto.schermo, 'schermo (rifiuto)');
    const rete = b.lancia({ esitoFetch: 'rete' });
    assert.equal(rete.stato, 1, rete.schermo);
    assert.match(rete.schermo, /non si raggiungono/);
    senzaChiave(rete.schermo, 'schermo (rete)');
    assert.equal(b.chiamate().length, 2, 'solo le due letture della chiave');
    assert.equal(b.impostazione().valore, undefined);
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
    const r = b.lancia({ app: 'app collaudo' });
    assert.equal(r.stato, 1, r.schermo);
    assert.equal(b.chiamate().length, 0);
  } finally {
    b.togli();
  }
});
