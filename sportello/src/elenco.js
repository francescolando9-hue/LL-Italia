// L'elenco chiuso dello sportello: cosa si può servire e cosa no. Sta nel
// codice, non nella configurazione: cambiarlo vuole una modifica rivista, non
// un file ritoccato sul PC. La configurazione dice DOVE stanno le cartelle
// ammesse; qui si dice COSA ammettono.

// I tipi di documento che l'app può chiedere e le estensioni che ciascuno
// ammette. La richiesta porta il tipo e la chiave del conteggio, mai il nome
// di un file.
export const TIPI = Object.freeze({
  bozza: Object.freeze({ estensioni: Object.freeze(['.xlsx']) }),
  pdf: Object.freeze({ estensioni: Object.freeze(['.pdf']) }),
  conteggio: Object.freeze({ estensioni: Object.freeze(['.xlsx', '.pdf']) }),
});

// Il tetto: oltre, «File troppo grande: aprilo dal PC».
export const MASSIMO_BYTE = 8 * 1024 * 1024;

// Il corpo di una richiesta è piccolo: tipo, chiave, riferimento, sigillo.
export const MASSIMO_CORPO_BYTE = 8 * 1024;

// Le cartelle che non si servono mai, a qualunque profondità del riferimento:
// soci, amministrazione, configurazione, riservato, clienti, cartelle
// personali o private. Si confronta il nome di ogni cartella (non del file),
// senza maiuscole e senza accenti, con o senza il numero d'ordine davanti
// (`06Clienti…`). Non si legge da nessuna configurazione.
export const CARTELLE_ESCLUSE = /^(\d{1,2})?(soci|amministrazion|configurazion|riservat|client|personal|privat)/i;

// La chiave del conteggio: `[Cartella]/[file]|[Commessa]` (la commessa può
// mancare nei conteggi fermi interi). Stessa forma della funzione.
export const CHIAVE_CONTEGGIO = /^[^/\\|\u0000-\u001f]{1,120}\/[^/\\|\u0000-\u001f]{1,120}\|[^|/\\\u0000-\u001f]{0,60}$/;

// Il tipo di un file si stabilisce dai suoi byte, in una funzione sola.
export function tipoDaByte(byte) {
  if (byte.length >= 5 && byte[0] === 0x25 && byte[1] === 0x50 && byte[2] === 0x44 && byte[3] === 0x46 && byte[4] === 0x2d) return 'pdf';
  if (byte.length >= 4 && byte[0] === 0x50 && byte[1] === 0x4b && byte[2] === 0x03 && byte[3] === 0x04) return 'xlsx';
  return null;
}

export const MIME = Object.freeze({
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
});

// Nomi che Windows tratta come dispositivi, con o senza estensione.
export const NOMI_RISERVATI = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
