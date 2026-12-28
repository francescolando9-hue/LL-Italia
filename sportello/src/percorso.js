// Dal riferimento che arriva nella richiesta al file vero, con tutti i
// controlli. Il riferimento è un testo NON fidato anche se sigillato: lo si
// normalizza, lo si confronta con l'elenco chiuso, lo si risolve sul disco e
// si ricontrolla il risultato.
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  TIPI, MASSIMO_BYTE, CARTELLE_ESCLUSE, NOMI_RISERVATI, tipoDaByte, MIME,
} from './elenco.js';

const MASSIMO_TESTO = 500;
const MASSIMO_SEGMENTI = 12;
const MASSIMO_SEGMENTO = 120;
// Caratteri che in un riferimento non entrano: controllo, e quelli che per
// Windows significano altro (unità, flussi alternativi, caratteri jolly).
const VIETATI = /[\u0000-\u001f:*?"<>|\\]/;

export class Rifiuto extends Error {
  constructor(stato, esito, dettaglio = '') {
    super(esito);
    this.stato = stato;
    this.esito = esito;
    this.dettaglio = dettaglio;
  }
}

// Il riferimento in segmenti, o un rifiuto. Solo barre dritte, relativo,
// senza segmenti vuoti, `.` o `..`, senza nomi che Windows legge come
// dispositivi, senza spazi o punti in coda.
export function segmentiDa(riferimento) {
  if (typeof riferimento !== 'string' || riferimento.length === 0 || riferimento.length > MASSIMO_TESTO) throw new Rifiuto(403, 'percorso_non_ammesso', 'forma');
  if (VIETATI.test(riferimento) || riferimento.startsWith('/')) throw new Rifiuto(403, 'percorso_non_ammesso', 'caratteri');
  const segmenti = riferimento.split('/');
  if (segmenti.length > MASSIMO_SEGMENTI || segmenti.length < 2) throw new Rifiuto(403, 'percorso_non_ammesso', 'profondita');
  for (const s of segmenti) {
    if (s === '' || s === '.' || s === '..' || s.length > MASSIMO_SEGMENTO) throw new Rifiuto(403, 'percorso_non_ammesso', 'segmento');
    if (/[ .]$/.test(s) || NOMI_RISERVATI.test(s)) throw new Rifiuto(403, 'percorso_non_ammesso', 'nome');
  }
  return segmenti;
}

const senzaAccenti = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
export const cartellaEsclusa = nome => CARTELLE_ESCLUSE.test(senzaAccenti(nome));

// Un modello di cartella ammessa: segmenti separati da `/`, `*` = un
// segmento qualunque (il nome del fornitore).
export function modelloDa(testo) {
  const parti = String(testo).split('/');
  if (parti.length < 1 || parti.some(p => p === '' || p === '.' || p === '..' || (p !== '*' && VIETATI.test(p)))) throw new Error(`modello di cartella non valido: ${testo}`);
  return parti.map(p => p.toLowerCase());
}

export function corrisponde(cartelle, modello) {
  if (cartelle.length !== modello.length) return false;
  return modello.every((m, i) => m === '*' || m === cartelle[i].toLowerCase());
}

const permessoNegato = e => Boolean(e) && (e.code === 'EACCES' || e.code === 'EPERM');
const confronto = p => (process.platform === 'win32' ? p.toLowerCase() : p);

// Tutto il percorso: restituisce { byte, nome, mime, tipoFile } o lancia un
// Rifiuto. `radice` è la cartella da cui partono i riferimenti; `modelli` le
// cartelle ammesse (già in forma di modello); `registraReale` è un gancio per i
// collaudi.
export async function leggiDocumento({ tipo, riferimento, radice, modelli }) {
  const regola = TIPI[tipo];
  if (!regola) throw new Rifiuto(400, 'tipo_non_ammesso');
  const segmenti = segmentiDa(riferimento);
  const cartelle = segmenti.slice(0, -1);
  const nome = segmenti[segmenti.length - 1];
  if (cartelle.some(cartellaEsclusa)) throw new Rifiuto(403, 'cartella_esclusa');
  if (!modelli.some(m => corrisponde(cartelle, m))) throw new Rifiuto(403, 'cartella_non_ammessa');
  const estensione = path.extname(nome).toLowerCase();
  if (!regola.estensioni.includes(estensione)) throw new Rifiuto(403, 'estensione_non_ammessa');

  // Risoluzione sul disco: il percorso vero (collegamenti seguiti) deve
  // essere identico a quello scritto. Un collegamento, anche verso un'altra
  // cartella ammessa, si rifiuta.
  // L'account del servizio vuole due permessi: i soli attributi (RA,S,X) sulla radice e su
  // ogni cartella di passaggio, sopra quella ammessa; la lettura sulla cartella ammessa.
  // Quello che non si vede non si dà per buono: senza il primo permesso il rifiuto è
  // `passaggio_negato`, senza il secondo `accesso_negato` (decisione del 28/12/2026).
  let radiceVera;
  try {
    radiceVera = await fs.realpath(radice);
  } catch (e) {
    if (permessoNegato(e)) throw new Rifiuto(403, 'passaggio_negato');
    throw new Rifiuto(503, 'radice_non_raggiungibile');
  }
  // Segmento per segmento dalla radice, prima di seguire il percorso: nessun collegamento
  // simbolico o giunzione, nemmeno uno che il confronto qui sotto non vede (su una
  // condivisione di rete le giunzioni create sul server possono non vedersi: da
  // riscontrare sul sistema vero, README «Cosa non è provato»).
  const atteso = path.join(radiceVera, ...segmenti);
  let cammino = radiceVera;
  for (const [i, segmento] of segmenti.entries()) {
    cammino = path.join(cammino, segmento);
    const diPassaggio = i < segmenti.length - 2;
    let l;
    try {
      l = await fs.lstat(cammino);
    } catch (e) {
      if (e && (e.code === 'ENOENT' || e.code === 'ENOTDIR')) throw new Rifiuto(404, 'file_non_trovato');
      if (permessoNegato(e)) throw new Rifiuto(403, diPassaggio ? 'passaggio_negato' : 'accesso_negato');
      throw new Rifiuto(502, 'errore_lettura');
    }
    if (l.isSymbolicLink()) throw new Rifiuto(403, 'collegamento_fuori');
  }
  let vero;
  try {
    vero = await fs.realpath(atteso);
  } catch (e) {
    if (e && (e.code === 'ENOENT' || e.code === 'ENOTDIR')) throw new Rifiuto(404, 'file_non_trovato');
    if (permessoNegato(e)) throw new Rifiuto(403, 'accesso_negato');
    throw new Rifiuto(502, 'errore_lettura');
  }
  if (confronto(vero) !== confronto(atteso)) throw new Rifiuto(403, 'collegamento_fuori');

  let info;
  try {
    info = await fs.stat(vero);
  } catch {
    throw new Rifiuto(404, 'file_non_trovato');
  }
  if (!info.isFile()) throw new Rifiuto(404, 'file_non_trovato');
  if (info.size > MASSIMO_BYTE) throw new Rifiuto(413, 'file_troppo_grande');
  let byte;
  try {
    byte = await fs.readFile(vero);
  } catch (e) {
    if (permessoNegato(e)) throw new Rifiuto(403, 'accesso_negato');
    throw new Rifiuto(502, 'errore_lettura');
  }
  if (byte.length > MASSIMO_BYTE) throw new Rifiuto(413, 'file_troppo_grande');
  const dalByte = tipoDaByte(byte);
  if (!dalByte || `.${dalByte}` !== estensione) throw new Rifiuto(422, 'contenuto_non_valido');
  return { byte, nome, mime: MIME[dalByte] };
}
