// Carica src/index.js di una cartella di funzioni (il repository o la cartella
// del pacchetto) e conta le funzioni registrate (dalla 0.70.0). Lo usa il
// flusso di GitHub `funzioni-linux.yml`, su Linux, dopo aver preparato il
// pacchetto come PacchettoFunzioni.ps1; si lancia anche a mano.
//
//   node funzioni/strumenti/conta-funzioni.mjs <cartella> --attese 12 [--serve-vero]
//
// 1. Se nella cartella c'è il vero `@azure/functions` (node_modules del
//    pacchetto), lo carica e controlla che src/trasferito.js riesca ad avvolgere
//    il suo `app.http`: è ciò che fa index.js all'avvio su Azure. Con
//    `--serve-vero` la sua assenza è un errore.
// 2. Carica src/index.js con un `@azure/functions` finto
//    (strumenti/funzioni-finte.mjs) e conta le registrazioni: fuori da Azure il
//    vero non registra niente da contare.
// Esce con 1 se il conteggio non è quello atteso, o se un passo fallisce.
import { createRequire, registerHooks } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const argomenti = process.argv.slice(2);
const cartella = path.resolve(argomenti.find(a => !a.startsWith('--')) || '.');
const iAttese = argomenti.indexOf('--attese');
const attese = iAttese >= 0 ? Number(argomenti[iAttese + 1]) : NaN;
const serveVero = argomenti.includes('--serve-vero');

function esci(codice, testo) {
  (codice ? console.error : console.log)(testo);
  process.exit(codice);
}

if (!Number.isInteger(attese) || attese < 1) esci(2, 'Manca --attese <numero>.');
const indice = path.join(cartella, 'src', 'index.js');
if (!fs.existsSync(indice)) esci(2, `Non c'è src/index.js in ${cartella}.`);

// --- 1. Il vero @azure/functions, se c'è ----------------------------------------
let vero = null;
try {
  vero = createRequire(path.join(cartella, 'package.json')).resolve('@azure/functions');
} catch {
  vero = null;
}
if (vero) {
  const { app } = await import(pathToFileURL(vero).href);
  const versione = JSON.parse(fs.readFileSync(path.join(path.dirname(vero), '..', 'package.json'), 'utf8')).version;
  const { conTrasferimento } = await import(pathToFileURL(path.join(cartella, 'src', 'trasferito.js')).href);
  const prima = app.http;
  conTrasferimento(app, { ambiente: {} });
  if (app.http === prima || !app.http[Symbol.for('llitalia.trasferito')]) esci(1, `Il vero @azure/functions ${versione}: app.http NON avvolto.`);
  console.log(`Il vero @azure/functions ${versione}: app.http avvolto.`);
} else if (serveVero) {
  esci(1, `Il vero @azure/functions non c'è in ${cartella}.`);
} else {
  console.log('Il vero @azure/functions non c\'è: controllo dell\'avvolgimento saltato.');
}

// --- 2. Le registrazioni, con quello finto --------------------------------------
const finte = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'funzioni-finte.mjs')).href;
registerHooks({
  resolve(specificatore, contesto, prossimo) {
    if (specificatore === '@azure/functions') return { url: finte, shortCircuit: true };
    return prossimo(specificatore, contesto);
  },
});
const registrate = globalThis.__funzioniRegistrate || (globalThis.__funzioniRegistrate = []);
await import(pathToFileURL(indice).href);
const nomi = registrate.map(x => x.nome).sort();
const riga = `Funzioni registrate: ${nomi.length} (${nomi.join(', ')}); attese ${attese}.`;
if (nomi.length !== attese) esci(1, riga);
esci(0, riga);
