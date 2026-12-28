// strumenti/CaricaFunzioni.ps1 sul Flex (dalla 0.70.0, disegno «Funzioni su
// Flex» §1): con `-Flex` carica con `az functionapp deployment source
// config-zip -g <gruppo> -n <app> --src <zip> --build-remote false`, dopo il
// controllo dell'impronta dello zip contro il file accanto, e dice il commit.
// Il ramo Kudu dell'app di prima non si prova qui (parla con Azure): resta
// com'era. Azure CLI finto (collaudi/finto-az.mjs) in testa al PATH, in una
// cartella col nome che ha uno spazio. Senza pwsh il collaudo si salta.
//
// PREVISIONE, scritta prima di girarlo:
//  (1) -Flex -Gruppo: esce con 0; UNA chiamata ad az, esattamente quella sopra,
//      con `--src` sullo zip (impronta uguale) e nessun token chiesto; a video
//      il commit;
//  (2) -Flex senza -Gruppo: esce con 1, nessuna chiamata ad az;
//  (3) impronta dello zip diversa da quella scritta accanto: esce con 1 prima
//      di az, col Flex e senza;
//  (4) config-zip che fallisce: esce con 1 e lo dice.
//  Sul codice di prima (-Flex non esiste): (1) rosso.
//
// Percorso di rete (dalla 0.74.0 in poi). Con uno zip su una cartella di rete
// `(Resolve-Path …).Path` porta davanti «Microsoft.PowerShell.Core\FileSystem::»
// e az non trova il file. Si prova con lo stesso prefisso scritto a mano (vale
// ovunque ci sia pwsh) e, se il PC la lascia leggere, con la condivisione di
// rete del PC stesso. Az è sempre quello finto.
// PREVISIONE: con `.Path` entrambe le forme arrivano ad az col prefisso (rosso);
// con `.ProviderPath` ad az arriva un percorso senza prefisso, sullo zip con
// l'impronta giusta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipFinto } from './zip-finto.js';

const qui = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(qui, '..', 'strumenti', 'CaricaFunzioni.ps1');
const FINTO_AZ = path.join(qui, 'finto-az.mjs');
const COMMIT = '0123456789abcdef0123456789abcdef01234567';
const pwsh = spawnSync('pwsh', ['-NoProfile', '-Command', '1'], { encoding: 'utf8' });
const senzaPwsh = pwsh.error || pwsh.status !== 0;

function banco() {
  const radice = fs.mkdtempSync(path.join(os.tmpdir(), 'collaudo carica funzioni '));
  const bin = path.join(radice, 'finto az');
  fs.mkdirSync(bin);
  if (process.platform === 'win32') {
    fs.writeFileSync(path.join(bin, 'az.cmd'), `@"${process.execPath}" "${FINTO_AZ}" %*\r\n`);
  } else {
    fs.writeFileSync(path.join(bin, 'az'), `#!/bin/sh\nexec "${process.execPath}" "${FINTO_AZ}" "$@"\n`, { mode: 0o755 });
  }
  const log = path.join(radice, 'chiamate.jsonl');
  const stato = path.join(radice, 'stato.json');
  const zip = path.join(radice, 'PacchettoFunzioni0123456202612180000.zip');
  fs.writeFileSync(zip, zipFinto([{ nome: 'host.json', contenuto: '{}' }, { nome: 'src/index.js', contenuto: '//' }]));
  const impronta = crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
  const scriviManifesto = sha => fs.writeFileSync(zip.replace(/\.zip$/, '.json'), JSON.stringify({ commit: COMMIT, sha256: sha }));
  scriviManifesto(impronta);
  const lancia = (argomenti, altri = {}, comeZip = zip) => {
    fs.writeFileSync(log, '');
    fs.writeFileSync(stato, '{}');
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^path$/i.test(k)));
    Object.assign(env, { PATH: `${bin}${path.delimiter}${process.env.PATH || ''}`, FINTO_AZ_LOG: log, FINTO_AZ_STATO: stato }, altri);
    const r = spawnSync('pwsh', ['-NoProfile', '-File', SCRIPT, '-Zip', comeZip, ...argomenti], { env, encoding: 'utf8' });
    const chiamate = fs.readFileSync(log, 'utf8').split(/\r?\n/).filter(Boolean).map(l => JSON.parse(l));
    return { stato: r.status, schermo: `${r.stdout}${r.stderr}`, chiamate };
  };
  return { zip, impronta, scriviManifesto, lancia, togli: () => fs.rmSync(radice, { recursive: true, force: true }) };
}

test('CaricaFunzioni.ps1 -Flex: config-zip senza costruire, dopo il controllo dell’impronta', { skip: senzaPwsh ? 'pwsh non disponibile' : false }, () => {
  const b = banco();
  try {
    const r1 = b.lancia(['-App', 'app-collaudo-0700', '-Gruppo', 'rg-collaudo', '-Flex']);
    assert.equal(r1.stato, 0, r1.schermo);
    assert.equal(r1.chiamate.length, 1, JSON.stringify(r1.chiamate));
    assert.deepEqual(r1.chiamate[0].argomenti, ['functionapp', 'deployment', 'source', 'config-zip', '-g', 'rg-collaudo', '-n', 'app-collaudo-0700', '--src', b.zip, '--build-remote', 'false', '-o', 'json']);
    assert.equal(r1.chiamate[0].impronta, b.impronta);
    assert.match(r1.schermo, new RegExp(`commit ${COMMIT}`));

    const r2 = b.lancia(['-App', 'app-collaudo-0700', '-Flex']);
    assert.equal(r2.stato, 1, r2.schermo);
    assert.equal(r2.chiamate.length, 0);
    assert.match(r2.schermo, /-Gruppo/);

    b.scriviManifesto('0'.repeat(64));
    for (const argomenti of [['-App', 'app-collaudo-0700', '-Gruppo', 'rg-collaudo', '-Flex'], ['-App', 'app-collaudo-0700']]) {
      const r3 = b.lancia(argomenti);
      assert.equal(r3.stato, 1, r3.schermo);
      assert.equal(r3.chiamate.length, 0, JSON.stringify(r3.chiamate));
      assert.match(r3.schermo, /impronta/);
    }
    b.scriviManifesto(b.impronta);

    const r4 = b.lancia(['-App', 'app-collaudo-0700', '-Gruppo', 'rg-collaudo', '-Flex'], { FINTO_AZ_FALLISCI: 'zip' });
    assert.equal(r4.stato, 1, r4.schermo);
    assert.equal(r4.chiamate.length, 1);
    assert.match(r4.schermo, /Caricamento sul Flex non riuscito/);
  } finally {
    b.togli();
  }
});

// Le forme di un percorso che portano il prefisso di PowerShell.
function formeDiRete(zip) {
  const forme = [`Microsoft.PowerShell.Core\\FileSystem::${zip}`];
  if (process.platform === 'win32') {
    const condiviso = [path.sep, 'localhost', `${zip[0]}$`, zip.slice(3)].join(path.sep);
    if (fs.existsSync(condiviso)) forme.push(condiviso);
  }
  return forme;
}

test('CaricaFunzioni.ps1 -Flex: con uno zip in rete ad az arriva un percorso senza il prefisso di PowerShell', { skip: senzaPwsh ? 'pwsh non disponibile' : false }, t => {
  const b = banco();
  try {
    const forme = formeDiRete(b.zip);
    t.diagnostic(`forme provate: ${forme.length}`);
    for (const forma of forme) {
      const r = b.lancia(['-App', 'app-collaudo-0700', '-Gruppo', 'rg-collaudo', '-Flex'], {}, forma);
      assert.equal(r.stato, 0, r.schermo);
      assert.equal(r.chiamate.length, 1, JSON.stringify(r.chiamate));
      const argomenti = r.chiamate[0].argomenti;
      const src = argomenti[argomenti.indexOf('--src') + 1];
      assert.doesNotMatch(src, /::/, src);
      assert.equal(r.chiamate[0].impronta, b.impronta, src);
    }
  } finally {
    b.togli();
  }
});
