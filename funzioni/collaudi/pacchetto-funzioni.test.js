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

// Percorso di rete (28/12/2026): `(Resolve-Path …).Path` porta davanti il prefisso di PowerShell
// («Microsoft.PowerShell.Core\FileSystem::»), che git, .NET e il taglio dei percorsi relativi non capiscono. Si prova come
// per CaricaFunzioni.ps1: con lo stesso prefisso scritto a mano e, se il PC la lascia leggere, con la condivisione di rete
// del PC stesso. Il pacchetto intero si fa su un repository finto, con un npm finto (niente rete) che dichiara l'albero
// di tedious già letto; git, node e Compress-Archive sono quelli veri.
// PREVISIONE, scritta prima: con `.Path` rossi tutti e due i test; con `.ProviderPath` verdi.
const FORME = percorso => {
  const forme = [{ nome: 'prefisso', di: `Microsoft.PowerShell.Core\\FileSystem::${percorso}` }];
  if (process.platform === 'win32') {
    const condiviso = [path.sep, 'localhost', `${percorso[0]}$`, percorso.slice(3)].join(path.sep);
    if (fs.existsSync(condiviso)) forme.push({ nome: 'condivisione', di: condiviso });
  }
  return forme;
};

test('PacchettoFunzioni.ps1 -ControllaZip: con uno zip in rete lo legge lo stesso', { skip: senzaPwsh ? 'pwsh non disponibile' : false }, t => {
  const radice = fs.mkdtempSync(path.join(os.tmpdir(), 'collaudo pacchetto rete '));
  try {
    const zip = path.join(radice, 'buono.zip');
    fs.writeFileSync(zip, zipFinto([{ nome: 'host.json', contenuto: '{}' }, { nome: 'src/index.js', contenuto: '//' }]));
    const forme = FORME(zip);
    t.diagnostic(`forme provate: ${forme.length}`);
    for (const forma of forme) {
      const r = lancia(forma.di);
      assert.equal(r.stato, 0, `${forma.nome}: ${r.schermo}`);
      assert.match(r.schermo, /2 voci, 0 con la barra rovesciata/);
    }
  } finally {
    fs.rmSync(radice, { recursive: true, force: true });
  }
});

test('PacchettoFunzioni.ps1 -Commit: con repository, destinazione e cartella temporanea in rete il pacchetto si fa', { skip: senzaPwsh ? 'pwsh non disponibile' : false }, t => {
  const radice = fs.mkdtempSync(path.join(os.tmpdir(), 'collaudo pacchetto intero '));
  try {
    const letto = JSON.parse(fs.readFileSync(path.join(qui, '..', 'strumenti', 'AlberoTediousLetto.json'), 'utf8'));
    const repository = path.join(radice, 'repository');
    const scrivi = (rel, testo) => {
      const p = path.join(repository, rel);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, testo);
    };
    scrivi('funzioni/host.json', '{}');
    scrivi('funzioni/package.json', '{"name":"finto","version":"1.0.0"}');
    scrivi('funzioni/src/index.js', '//\n');
    scrivi('funzioni/src/sotto/altro.js', '//\n');
    scrivi('funzioni/strumenti/AlberoTediousLetto.json', JSON.stringify(letto));
    const git = (...a) => {
      const r = spawnSync('git', ['-C', repository, '-c', 'user.name=Collaudo', '-c', 'user.email=collaudo@example.invalid', '-c', 'core.hooksPath=', ...a], { encoding: 'utf8' });
      assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`);
    };
    git('init', '-q');
    git('add', '-A');
    git('commit', '-q', '-m', 'finto');

    // npm finto in testa al PATH: `install` non scarica niente, `ls` dice l'albero letto.
    const bin = path.join(radice, 'finto npm');
    fs.mkdirSync(bin);
    const nodo = x => [x.slice(0, x.lastIndexOf('@')), x.slice(x.lastIndexOf('@') + 1)];
    const radiceAlbero = letto.pacchetti.map(nodo).find(([n]) => n === letto.radice);
    const sotto = Object.fromEntries(letto.pacchetti.map(nodo).filter(([n]) => n !== letto.radice).map(([n, v]) => [n, { version: v }]));
    const albero = { dependencies: { [letto.radice]: { version: radiceAlbero[1], dependencies: sotto } } };
    const finto = path.join(bin, 'finto-npm.cjs');
    fs.writeFileSync(finto, `const a = process.argv.slice(2);\nif (a[0] === 'ls') process.stdout.write(${JSON.stringify(JSON.stringify(albero))});\nif (a[0] === '--version') process.stdout.write('0.0.0');\n`);
    if (process.platform === 'win32') fs.writeFileSync(path.join(bin, 'npm.cmd'), `@"${process.execPath}" "${finto}" %*\r\n`);
    else fs.writeFileSync(path.join(bin, 'npm'), `#!/bin/sh\nexec "${process.execPath}" "${finto}" "$@"\n`, { mode: 0o755 });

    const forme = FORME(radice);
    t.diagnostic(`forme provate: ${forme.length}`);
    for (const forma of forme) {
      const destinazione = path.join(radice, `uscita ${forma.nome}`);
      const temporanea = path.join(radice, `temporanea ${forma.nome}`);
      fs.mkdirSync(temporanea);
      const in_ = p => p.replace(radice, forma.di);
      const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(path|temp|tmp)$/i.test(k)));
      // La cartella temporanea in rete (la condivisione): è quella sotto cui si contano i file copiati.
      const tmp = forma.nome === 'condivisione' ? in_(temporanea) : temporanea;
      Object.assign(env, { PATH: `${bin}${path.delimiter}${process.env.PATH || ''}`, TEMP: tmp, TMP: tmp, TMPDIR: tmp });
      // Il repository in rete è di un altro «proprietario» per git: lo si dichiara sicuro solo per questo processo.
      Object.assign(env, { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'safe.directory', GIT_CONFIG_VALUE_0: '*' });
      const r = spawnSync('pwsh', ['-NoProfile', '-File', SCRIPT, '-Commit', 'HEAD', '-Repository', in_(repository), '-Destinazione', in_(destinazione)], { env, encoding: 'utf8' });
      const schermo = `${forma.nome}: ${r.stdout}${r.stderr}`;
      assert.equal(r.status, 0, schermo);
      const manifesto = fs.readdirSync(destinazione).find(n => /^PacchettoFunzioni.*\d{12}\.json$/.test(n));
      assert.ok(manifesto, schermo);
      const dati = JSON.parse(fs.readFileSync(path.join(destinazione, manifesto), 'utf8'));
      assert.deepEqual(Object.keys(dati.sorgenti).sort(), ['funzioni/host.json', 'funzioni/package.json', 'funzioni/src/index.js', 'funzioni/src/sotto/altro.js'], schermo);
      assert.ok(fs.existsSync(path.join(destinazione, dati.zip)), schermo);
    }
  } finally {
    fs.rmSync(radice, { recursive: true, force: true });
  }
});
