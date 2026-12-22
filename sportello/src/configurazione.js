// La configurazione dello sportello sta FUORI dal repository (il repository è
// pubblico): un file JSON il cui indirizzo arriva come parametro o come
// variabile d'ambiente. Nel repository c'è solo `configurazione.esempio.json`,
// con valori finti.
import fs from 'node:fs';
import path from 'node:path';
import { chiaveDaTesto } from './sigillo.js';
import { modelloDa, cartellaEsclusa } from './percorso.js';
import { MASSIMO_BYTE } from './elenco.js';

// Un nome solo per i file delle chiavi, lo stesso dello script di Azure
// (collaudo: pezzi.test.js lo legge dallo script).
export const NOMI_CHIAVI = { sigillo: 'Sigillo.chiave', ascolta: 'RelayAscolta.chiave' };

const SPAZIO = /^[a-z0-9][a-z0-9-]{4,48}[a-z0-9]$/i;
const NOME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/;

function leggiChiave(cartellaSegreti, nomeFile, etichetta) {
  let testo;
  try {
    testo = fs.readFileSync(path.join(cartellaSegreti, nomeFile), 'utf8');
  } catch {
    throw new Error(`manca il file della chiave ${etichetta} nella cartella delle chiavi`);
  }
  const chiave = etichetta === 'sigillo' ? chiaveDaTesto(testo) : (/^[A-Za-z0-9+/=_-]{20,200}$/.test(testo.trim()) ? testo.trim() : null);
  if (!chiave) throw new Error(`la chiave ${etichetta} non ha la forma attesa`);
  return chiave;
}

// Legge e controlla. Lancia un errore con la frase del caso: lo sportello non
// parte con una configurazione dubbia.
// `senzaChiavi` serve alla sola prova di vista (strumenti/prova-vista.mjs), che si fa
// prima che le chiavi esistano: il programma non lo passa mai.
export function leggiConfigurazione(indirizzo, { senzaChiavi = false } = {}) {
  let grezzo;
  try {
    grezzo = JSON.parse(fs.readFileSync(indirizzo, 'utf8'));
  } catch (e) {
    throw new Error(`configurazione non leggibile (${e && e.code ? e.code : 'JSON non valido'})`);
  }
  const c = grezzo;
  if (!c || typeof c !== 'object') throw new Error('configurazione vuota');
  if (!SPAZIO.test(String(c.spazioRelay || ''))) throw new Error('spazioRelay mancante o non valido (solo il nome, senza dominio)');
  if (!NOME.test(String(c.connessione || ''))) throw new Error('connessione mancante o non valida');
  if (!NOME.test(String(c.regolaAscolta || ''))) throw new Error('regolaAscolta mancante o non valida');
  for (const k of ['radice', 'cartellaRegistri', 'cartellaChiavi', 'fileDiFermo']) {
    if (typeof c[k] !== 'string' || c[k].trim() === '') throw new Error(`${k} mancante`);
  }
  if (!Array.isArray(c.cartelleAmmesse) || c.cartelleAmmesse.length === 0) throw new Error('cartelleAmmesse mancante o vuota');
  const modelli = c.cartelleAmmesse.map(modelloDa);
  for (const m of modelli) {
    // Una cartella ammessa che contiene un nome escluso è un errore di
    // configurazione: si ferma qui, non si serve in silenzio.
    if (m.some(p => p !== '*' && cartellaEsclusa(p))) throw new Error('una cartella ammessa contiene un nome escluso dal codice');
  }
  const massimo = c.massimoByte === undefined ? MASSIMO_BYTE : Number(c.massimoByte);
  if (!Number.isInteger(massimo) || massimo !== MASSIMO_BYTE) throw new Error('il tetto è fissato nel codice: massimoByte, se presente, deve essere uguale');
  // Il file di fermo: se la sua cartella non si legge, lo sportello non parte
  // (a partire, non vedrebbe mai un fermo messo davvero).
  try {
    fs.readdirSync(path.dirname(c.fileDiFermo));
  } catch {
    throw new Error('la cartella del file di fermo non è leggibile');
  }
  const chiaveSigillo = senzaChiavi ? null : leggiChiave(c.cartellaChiavi, NOMI_CHIAVI.sigillo, 'sigillo');
  const chiaveAscolta = senzaChiavi ? null : leggiChiave(c.cartellaChiavi, NOMI_CHIAVI.ascolta, 'ascolta');
  return {
    spazioRelay: c.spazioRelay,
    connessione: c.connessione,
    regolaAscolta: c.regolaAscolta,
    radice: c.radice,
    modelli,
    cartellaRegistri: c.cartellaRegistri,
    fileDiFermo: c.fileDiFermo,
    chiaveSigillo,
    chiaveAscolta,
  };
}
