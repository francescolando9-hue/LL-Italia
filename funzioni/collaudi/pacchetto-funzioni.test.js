// strumenti/PacchettoFunzioni.ps1, controllo delle voci GREZZE dello zip
// (dalla 0.70.0, disegno «Funzioni su Flex» §1): Linux non legge `\` come
// separatore di cartella, e fino alla 0.69 lo script scriveva l'elenco delle
// voci dopo aver cambiato `\` in `/`, quindi il difetto non si vedeva. Il
// controllo si lancia anche da solo (`-ControllaZip <zip>`): lo usa il flusso
// di GitHub `funzioni-linux.yml` sullo zip fatto con `zip -r`. Zip costruiti
// a mano (collaudi/zip-finto.js). Senza pwsh il collaudo si salta e lo dice.
//
// PREVISIONE, scritta prima di girarlo:
//  (1) zip con voci a barre normali: esce con 0, «0 voci con la barra rovesciata»;
//  (2) zip con 2 voci su 4 con `\`: esce con 1, dice 2 e le nomina;
//  (3) zip che non c'è: esce con 1.
//  Sul codice di prima (-ControllaZip non esiste): (1) e (2) rossi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipFinto } from './zip-finto.js';

const qui = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(qui, '..', 'strumenti', 'PacchettoFunzioni.ps1');
const pwsh = spawnSync('pwsh', ['-NoProfile', '-Command', '1'], { encoding: 'utf8' });
const senzaPwsh = pwsh.error || pwsh.status !== 0;
const lancia = zip => {
  const r = spawnSync('pwsh', ['-NoProfile', '-File', SCRIPT, '-ControllaZip', zip], { encoding: 'utf8' });
  return { stato: r.status, schermo: `${r.stdout}${r.stderr}` };
};

test('PacchettoFunzioni.ps1 -ControllaZip: barre normali sì, barre rovesciate no', { skip: senzaPwsh ? 'pwsh non disponibile' : false }, () => {
  const radice = fs.mkdtempSync(path.join(os.tmpdir(), 'collaudo pacchetto '));
  try {
    const buono = path.join(radice, 'buono.zip');
    fs.writeFileSync(buono, zipFinto([
      { nome: 'host.json', contenuto: '{}' }, { nome: 'package.json', contenuto: '{}' },
      { nome: 'src/index.js', contenuto: '//' }, { nome: 'node_modules/a/index.js', contenuto: '//' },
    ]));
    const r1 = lancia(buono);
    assert.equal(r1.stato, 0, r1.schermo);
    assert.match(r1.schermo, /4 voci, 0 con la barra rovesciata/);

    const guasto = path.join(radice, 'guasto.zip');
    fs.writeFileSync(guasto, zipFinto([
      { nome: 'host.json', contenuto: '{}' }, { nome: 'src\\index.js', contenuto: '//' },
      { nome: 'src/trasferito.js', contenuto: '//' }, { nome: 'node_modules\\a\\index.js', contenuto: '//' },
    ]));
    const r2 = lancia(guasto);
    assert.equal(r2.stato, 1, r2.schermo);
    assert.match(r2.schermo, /2 voci su 4 con la barra rovesciata/);
    assert.match(r2.schermo, /src\\index\.js/);

    const r3 = lancia(path.join(radice, 'non-c-e.zip'));
    assert.equal(r3.stato, 1, r3.schermo);
  } finally {
    fs.rmSync(radice, { recursive: true, force: true });
  }
});
