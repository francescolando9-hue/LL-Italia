// Ogni caso che le funzioni restituiscono sulle foto ha la sua frase nell'app
// (dalla 0.47.0). Regola di gruppo: «la corrispondenza fra casi e frasi si
// collauda: un caso nuovo senza la sua frase fa fallire il collaudo».
//
// Si leggono i sorgenti come testo: i casi sono gli `esito: '…'` e gli
// `errore: '…'` scritti nella parte delle foto di src/regole.js (da
// MINIATURE_PER_SCHEDA a `export async function leggi`, più il token rifiutato
// in testa a `leggi`); le frasi sono le chiavi di FRASI_FOTO in
// core/foto-server.js (in modules/segnalazioni/ fino alla 0.47.0), che nel
// browser importa moduli che Node non ha.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const qui = path.dirname(fileURLToPath(import.meta.url));
const regole = fs.readFileSync(process.env.COLLAUDO_REGOLE || path.join(qui, '..', 'src', 'regole.js'), 'utf8');
// COLLAUDO_FOTO_SERVER e COLLAUDO_REGOLE: per provare il collaudo su una
// versione vecchia dei due file (deve diventare rosso).
const app = fs.readFileSync(process.env.COLLAUDO_FOTO_SERVER || path.join(qui, '..', '..', 'core', 'foto-server.js'), 'utf8');

function casiDelleFoto() {
  const inizio = regole.indexOf('export const MINIATURE_PER_SCHEDA');
  const leggi = regole.indexOf('export async function leggi(');
  assert.ok(inizio > 0 && leggi > inizio, 'la parte delle foto in regole.js non si trova più: aggiorna il collaudo');
  const fineTesta = regole.indexOf('\n', regole.indexOf('token_non_valido', leggi));
  const parte = regole.slice(inizio, leggi) + regole.slice(leggi, fineTesta);
  const casi = new Set();
  for (const m of parte.matchAll(/\b(?:esito|errore): '([a-z_]+)'/g)) casi.add(m[1]);
  casi.delete('ok');
  return casi;
}

function frasiDellApp() {
  const blocco = /export const FRASI_FOTO = \{([\s\S]*?)\n\};/.exec(app);
  assert.ok(blocco, 'FRASI_FOTO non si trova in foto-server.js');
  const frasi = {};
  for (const m of blocco[1].matchAll(/^\s*([a-z_]+): '((?:[^'\\]|\\.)*)',/gm)) frasi[m[1]] = m[2];
  return frasi;
}

test('ogni esito ed errore delle foto ha la sua frase nell\'app', () => {
  const casi = casiDelleFoto();
  const frasi = frasiDellApp();
  assert.ok(casi.size >= 5, `troppo pochi casi letti (${casi.size}): la lettura del sorgente non funziona più`);
  const senza = [...casi].filter(c => !(c in frasi));
  assert.deepEqual(senza, [], `casi delle funzioni senza frase: ${senza.join(', ')}`);
});

test('una frase per caso: nessuna frase ripetuta per due casi', () => {
  const frasi = frasiDellApp();
  const viste = new Map();
  for (const [caso, frase] of Object.entries(frasi)) {
    assert.ok(!viste.has(frase), `«${frase}» vale per ${viste.get(frase)} e per ${caso}`);
    viste.set(frase, caso);
  }
});

test('il collaudo vede un caso nuovo: lo stesso conteggio su un sorgente con un caso in più fallisce', () => {
  const frasi = frasiDellApp();
  const finto = "return { nome, errore: 'caso_inventato_per_prova' };";
  const casi = [...finto.matchAll(/\b(?:esito|errore): '([a-z_]+)'/g)].map(m => m[1]);
  assert.deepEqual(casi.filter(c => !(c in frasi)), ['caso_inventato_per_prova']);
});
