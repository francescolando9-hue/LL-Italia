// La stringa che il telefono firma (dalla 0.50.0). È la SECONDA copia di
// `testoDaFirmare` di funzioni/src/stato-fatture.js: le funzioni girano su
// Azure e l'app nel browser, e non condividono file. Il collaudo 42 le
// confronta su più richieste: se divergono, nessuna firma passa più, e il
// collaudo lo dice prima del telefono.
export const VERSIONE_FIRMA = 'llitalia-stato-fatture-1';

// L'alfabeto del codice della richiesta: SECONDA copia di quello delle
// funzioni (senza 0/O, 1/I/L, 8/B, perché il codice si scrive anche a mano).
// Il collaudo 42 le confronta.
export const ALFABETO_CODICE = 'ACDEFGHJKMNPQRSTUVWXYZ2345679';
export const CODICE_VALIDO = new RegExp(`^[${ALFABETO_CODICE}]{6}$`);

export function ordinato(v) {
  if (Array.isArray(v)) return v.map(ordinato);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.keys(v).sort().map(k => [k, ordinato(v[k])]));
  }
  return v;
}

export function testoDaFirmare({ azione, impronta, istante, nonce, parametri }) {
  return `${VERSIONE_FIRMA}\n${JSON.stringify(ordinato({ azione, impronta, istante, nonce, parametri: parametri || {} }))}`;
}
