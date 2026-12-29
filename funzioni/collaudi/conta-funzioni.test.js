// strumenti/conta-funzioni.mjs (dalla 0.70.0): il conteggio delle funzioni che
// il flusso di GitHub `funzioni-linux.yml` fa sul pacchetto, su Linux.
//
// PREVISIONE, scritta prima di girarlo:
//  (1) sulla cartella funzioni del repository, --attese 13: esce con 0 e dice 13 (12 con giro-fatture, dalla 0.71.0; la tredicesima è riunione);
//  (2) --attese 14: esce con 1 e dice 13;
//  (3) senza --attese: esce con 2;
//  (4) con --serve-vero e senza node_modules nella cartella: esce con 1
//      (sul PC di sviluppo le dipendenze delle funzioni non sono installate;
//      se lo sono, il caso si salta e lo dice).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const qui = path.dirname(fileURLToPath(import.meta.url));
const FUNZIONI = path.join(qui, '..');
const SCRIPT = path.join(FUNZIONI, 'strumenti', 'conta-funzioni.mjs');
const lancia = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });

test('13 funzioni attese: esce con 0', () => {
  const r = lancia(FUNZIONI, '--attese', '13');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Funzioni registrate: 13 \(/);
});

test('14 attese: esce con 1 e dice quante sono', () => {
  const r = lancia(FUNZIONI, '--attese', '14');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /Funzioni registrate: 13 .*attese 14/);
});

test('senza --attese: esce con 2', () => {
  assert.equal(lancia(FUNZIONI).status, 2);
});

const conDipendenze = fs.existsSync(path.join(FUNZIONI, 'node_modules', '@azure', 'functions'));
test('--serve-vero senza il vero @azure/functions: esce con 1', { skip: conDipendenze ? 'dipendenze installate qui' : false }, () => {
  const r = lancia(FUNZIONI, '--attese', '13', '--serve-vero');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /non c'è/);
});
