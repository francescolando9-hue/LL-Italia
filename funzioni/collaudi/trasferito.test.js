// Il trasferimento delle funzioni (dalla 0.70.0, disegno «Funzioni su Flex»
// §4): con l'impostazione TRASFERITO_A valida ogni funzione registrata da
// src/index.js risponde SUBITO 410 { esito: 'trasferito', funzioni }, prima di
// leggere la richiesta, le liste, il database o le tabelle. Senza
// l'impostazione tutto resta com'era; con un valore non valido si ignora e lo
// dice il log.
//
// index.js si carica con un `@azure/functions` finto (strumenti/funzioni-finte.mjs),
// fatto risolvere da un aggancio di `node:module`: le 13 funzioni registrate (12 con giro-fatture, dalla 0.71.0, più riunione) si
// chiamano davvero, con una richiesta finta che conta le letture del corpo e un
// `fetch` finto che conta ogni uscita verso liste, database e identità.
//
// PREVISIONE, scritta prima di girarlo:
//  (1) index.js registra 13 funzioni, coi nomi di oggi, accesso-invito compresa;
//  (2) con TRASFERITO_A = https://<nuova>.azurewebsites.net/api (senza barra in
//      fondo) tutte e 11 rispondono 410 con `funzioni` normalizzato a `…/api/`;
//      0 letture del corpo, 0 chiamate a fetch;
//  (3) senza TRASFERITO_A nessuna risponde 410 e tutte leggono il corpo (prima
//      cosa che fa ogni handler): il comportamento di prima;
//  (4) valori non validi (http, host che non finisce in .azurewebsites.net,
//      percorso che non finisce in /api/, host finto con il suffisso in mezzo,
//      credenziali nell'indirizzo, testo qualsiasi): nessun 410, un avviso nel
//      log per chiamata, e l'avviso non riporta il valore;
//  (5) conTrasferimento su un `app` finto: lo stesso oggetto di risposta
//      dell'handler di prima, stessi argomenti; l'avvolgimento si fa una volta.
//  Sul codice di prima (index.js senza le due righe) (2) cade: 0 risposte 410.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFile } from 'node:fs/promises';

const qui = path.dirname(fileURLToPath(import.meta.url));
const FINTE = pathToFileURL(path.join(qui, '..', 'strumenti', 'funzioni-finte.mjs')).href;
registerHooks({
  resolve(specificatore, contesto, prossimo) {
    if (specificatore === '@azure/functions') return { url: FINTE, shortCircuit: true };
    return prossimo(specificatore, contesto);
  },
});

const NOMI = ['accesso', 'accesso-invito', 'bolle', 'decisioni', 'foto', 'giri', 'giro-fatture', 'magazzino', 'riunione', 'sal', 'segnalazioni', 'segnalazioni-elenco', 'stato-fatture'];
const NUOVA = 'https://nuova-collaudo-0700.azurewebsites.net/api';

// Ogni uscita verso l'esterno passa da fetch: qui si conta e si rifiuta.
const uscite = [];
globalThis.fetch = async indirizzo => {
  uscite.push(String(indirizzo));
  throw new Error('fetch finto: nessuna rete nel collaudo');
};
for (const nome of ['AzureWebJobsStorage', 'SITO_URL', 'DATI_SQL_SERVER', 'DATI_SQL_DB', 'IDENTITY_ENDPOINT', 'IDENTITY_HEADER', 'TRASFERITO_A']) delete process.env[nome];

const registrate = globalThis.__funzioniRegistrate || (globalThis.__funzioniRegistrate = []);
await import('../src/index.js');
const { conTrasferimento, indirizzoTrasferito } = await import('../src/trasferito.js');

function contestoFinto() {
  const log = [];
  const scrivi = tipo => (...a) => log.push(`${tipo} ${a.join(' ')}`);
  return { log, contesto: { log: scrivi('log'), warn: scrivi('warn'), error: scrivi('error'), info: scrivi('info') } };
}
function richiestaFinta() {
  const r = { letture: 0 };
  r.json = async () => { r.letture += 1; return null; };
  r.text = async () => { r.letture += 1; return ''; };
  return r;
}
async function chiama(nome) {
  const f = registrate.find(x => x.nome === nome);
  const richiesta = richiestaFinta();
  const { log, contesto } = contestoFinto();
  let risposta;
  try {
    risposta = await f.opzioni.handler(richiesta, contesto);
  } catch (e) {
    risposta = { eccezione: e.message };
  }
  return { risposta, letture: richiesta.letture, log };
}

test('index.js registra 13 funzioni, coi nomi di oggi', () => {
  assert.deepEqual(registrate.map(x => x.nome).sort(), NOMI);
});

test('le due righe stanno dopo gli import e prima della prima registrazione', async () => {
  const testo = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  const chiamata = testo.indexOf('conTrasferimento(app);');
  const ultimoImport = testo.lastIndexOf('\nimport ');
  assert.ok(testo.includes("import { conTrasferimento } from './trasferito.js';"));
  assert.ok(chiamata > ultimoImport, 'la chiamata sta dopo gli import');
  assert.ok(chiamata < testo.indexOf('app.http('), 'la chiamata sta prima di ogni app.http');
  assert.equal(testo.split('conTrasferimento(app);').length, 2, 'una chiamata sola');
});

test('con TRASFERITO_A valida: tutte e 11 rispondono 410 subito, senza leggere niente', async () => {
  process.env.TRASFERITO_A = NUOVA;
  try {
    uscite.length = 0;
    for (const nome of NOMI) {
      const { risposta, letture } = await chiama(nome);
      assert.equal(risposta.status, 410, `${nome}: ${JSON.stringify(risposta)}`);
      assert.deepEqual(risposta.jsonBody, { esito: 'trasferito', funzioni: `${NUOVA}/` }, nome);
      assert.equal(letture, 0, `${nome}: corpo letto`);
    }
    assert.equal(uscite.length, 0, `uscite: ${uscite.length}`);
  } finally {
    delete process.env.TRASFERITO_A;
  }
});

test('senza TRASFERITO_A: nessun 410 e ogni funzione legge il corpo, come prima', async () => {
  for (const nome of NOMI) {
    const { risposta, letture, log } = await chiama(nome);
    assert.notEqual(risposta.status, 410, nome);
    assert.equal(letture, 1, `${nome}: letture del corpo ${letture}`);
    assert.ok(!log.some(l => l.includes('TRASFERITO_A')), `${nome}: avviso senza impostazione`);
  }
});

const NON_VALIDI = [
  'http://nuova-collaudo-0700.azurewebsites.net/api/',
  'https://nuova-collaudo-0700.example.com/api/',
  'https://nuova-collaudo-0700.azurewebsites.net/',
  'https://nuova-collaudo-0700.azurewebsites.net/api/segnalazioni',
  'https://nuova-collaudo-0700.azurewebsites.net.example.com/api/',
  'https://azurewebsites.net/api/',
  'https://utente:segreto@nuova-collaudo-0700.azurewebsites.net/api/',
  'https://nuova-collaudo-0700.azurewebsites.net/api/?code=x',
  'non è un indirizzo',
];

test('valori non validi: si ignorano, con un avviso nel log che non riporta il valore', async () => {
  for (const valore of NON_VALIDI) {
    assert.equal(indirizzoTrasferito(valore), null, valore);
    process.env.TRASFERITO_A = valore;
    try {
      const { risposta, letture, log } = await chiama('segnalazioni-elenco');
      assert.notEqual(risposta.status, 410, valore);
      assert.equal(letture, 1, valore);
      const avvisi = log.filter(l => l.startsWith('warn') && l.includes('TRASFERITO_A'));
      assert.equal(avvisi.length, 1, `${valore}: ${JSON.stringify(log)}`);
      assert.ok(!avvisi[0].includes(valore), 'il valore non va nel log');
    } finally {
      delete process.env.TRASFERITO_A;
    }
  }
});

test('forme valide, normalizzate a …/api/', () => {
  assert.equal(indirizzoTrasferito(`${NUOVA}/`), `${NUOVA}/`);
  assert.equal(indirizzoTrasferito(`  ${NUOVA}  `), `${NUOVA}/`);
  assert.equal(indirizzoTrasferito('https://Nuova-Collaudo-0700.AzureWebsites.net/api'), `${NUOVA}/`);
  assert.equal(indirizzoTrasferito('https://nuova-collaudo-0700-abc123.italynorth-01.azurewebsites.net/api/'), 'https://nuova-collaudo-0700-abc123.italynorth-01.azurewebsites.net/api/');
  assert.equal(indirizzoTrasferito(''), null);
  assert.equal(indirizzoTrasferito(undefined), null);
});

test('conTrasferimento su un app finto: stessa risposta e stessi argomenti senza impostazione', async () => {
  const viste = [];
  const finto = { http(nome, opzioni) { viste.push({ nome, opzioni }); } };
  const ambiente = {};
  conTrasferimento(finto, { ambiente });
  const risposta = { status: 200, jsonBody: { esito: 'ok' } };
  const argomenti = [];
  finto.http('una', { methods: ['POST'], authLevel: 'function', route: 'una', handler: async (...a) => { argomenti.push(a); return risposta; } });
  assert.equal(viste.length, 1);
  assert.deepEqual([viste[0].nome, viste[0].opzioni.methods, viste[0].opzioni.authLevel, viste[0].opzioni.route], ['una', ['POST'], 'function', 'una']);
  const richiesta = {};
  const { contesto } = contestoFinto();
  assert.equal(await viste[0].opzioni.handler(richiesta, contesto), risposta);
  assert.equal(argomenti[0][0], richiesta);
  assert.equal(argomenti[0][1], contesto);
  ambiente.TRASFERITO_A = NUOVA;
  const r = await viste[0].opzioni.handler(richiesta, contesto);
  assert.equal(r.status, 410);
  assert.equal(argomenti.length, 1, 'con l’impostazione l’handler di prima non parte');
  // Una seconda chiamata non avvolge due volte.
  conTrasferimento(finto, { ambiente });
  finto.http('due', { handler: async () => risposta });
  delete ambiente.TRASFERITO_A;
  assert.equal(await viste[1].opzioni.handler(richiesta, contesto), risposta);
});
