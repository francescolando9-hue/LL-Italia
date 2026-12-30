// Chi arriva alla pagina «Fornitore» (dalla 0.83.0), in un punto solo: lo chiedono i moduli che
// scrivono il nome di un fornitore. Il numero è quello dell'anagrafica (funzioni/src/anagrafica-fornitori.js);
// la partita IVA non va mai in un indirizzo.
import { registrato, moduloAcceso, statoAccesso } from './accesso.js';

// Il SAL ha il suo riquadro, ma non conta fra i «due moduli» finché i SAL emessi non portano la
// partita IVA del fornitore: chi ha solo quello e un altro troverebbe un riquadro vuoto.
const SAL_COLLEGATI = false;

// I moduli della pagina che la persona ha: ognuno è un riquadro (due per il Magazzino). Il server
// ricontrolla ogni richiesta.
export function moduliFornitore() {
  if (!registrato()) return [];
  return [
    moduloAcceso('magazzino') && 'magazzino',
    statoAccesso().statoFatture && 'stato-fatture',
    moduloAcceso('sal') && 'sal',
  ].filter(Boolean);
}

// L'indirizzo della pagina, o '' se non c'è il numero o se la persona ha meno di due moduli: chi
// chiama tiene allora il collegamento di prima, o il testo.
export function paginaFornitore(id) {
  if (!id) return '';
  return moduliFornitore().filter(m => m !== 'sal' || SAL_COLLEGATI).length >= 2 ? `#/fornitore/${id}` : '';
}
