// La stringa che il dispositivo firma per lo Stato fatture.
//
// Dalla 0.57.0 è la firma unica dell'app, `llitalia-1` (core/firma.js,
// specifica identità §4); la funzione `stato-fatture` accetta ancora anche la
// vecchia `llitalia-stato-fatture-1` della 0.50.0, per i telefoni non
// aggiornati. Il collaudo 42 confronta la stringa di qui con
// `testoDaFirmareUnica` delle funzioni, il 49 quella di core/firma.js con
// funzioni/src/identita.js.
export { VERSIONE_FIRMA, ordinato, testoDaFirmare } from '../../core/firma.js';

// L'alfabeto del codice della richiesta: SECONDA copia di quello delle
// funzioni (senza 0/O, 1/I/L, 8/B, perché il codice si scrive anche a mano).
// Il collaudo 42 le confronta.
export const ALFABETO_CODICE = 'ACDEFGHJKMNPQRSTUVWXYZ2345679';
export const CODICE_VALIDO = new RegExp(`^[${ALFABETO_CODICE}]{6}$`);
