// La firma unica dell'app (dalla 0.57.0, specifica identità §4): una sola
// stringa firmata per tutte le richieste del dispositivo.
//
// È la SECONDA copia di `testoDaFirmare` di funzioni/src/identita.js: le
// funzioni girano su Azure e l'app nel browser, e non condividono file. Il
// collaudo 49 le confronta su più richieste: se divergono, nessuna firma passa
// più, e il collaudo lo dice prima del telefono.
//
// Cosa si firma: `"llitalia-1\n"` + JSON con le chiavi in ordine di
// {azione, impronta, istante, nonce, parametri}. `parametri` è il corpo della
// richiesta così come il server lo rilegge dal JSON (senza `undefined`).
import { chiaveTelefono, firmaConTelefono, inBase64Url } from './chiave-telefono.js';

export const VERSIONE_FIRMA = 'llitalia-1';

export function ordinato(v) {
  if (Array.isArray(v)) return v.map(ordinato);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.keys(v).sort().map(k => [k, ordinato(v[k])]));
  }
  return v;
}

// Un parametro solo: usata in un `map`, un secondo parametro riceverebbe
// l'indice e firmerebbe «0\n…» (trovato dal collaudo 42 il 07/12/2026).
export function testoDaFirmare({ azione, impronta, istante, nonce, parametri }) {
  return `${VERSIONE_FIRMA}\n${JSON.stringify(ordinato({ azione, impronta, istante, nonce, parametri: parametri || {} }))}`;
}

export const nuovoNonce = () => inBase64Url(crypto.getRandomValues(new Uint8Array(18)));

// I parametri come li vedrà il server: passati per JSON, così un campo
// `undefined` sparisce da tutte e due le parti e la firma combacia.
export const comeDalServer = v => JSON.parse(JSON.stringify(v === undefined ? {} : v));

// Firma {azione, parametri} con la chiave del dispositivo. Restituisce
// { impronta, istante, nonce, firma }, o null se il dispositivo non ha chiave.
export async function firmaRichiesta(azione, parametri) {
  const chiave = await chiaveTelefono();
  if (!chiave) return null;
  const f = { azione, impronta: chiave.impronta, istante: Date.now(), nonce: nuovoNonce(), parametri: comeDalServer(parametri) };
  return { impronta: f.impronta, istante: f.istante, nonce: f.nonce, firma: await firmaConTelefono(testoDaFirmare(f)) };
}
