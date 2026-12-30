// Chi arriva alla pagina «Commessa» (dalla 0.84.0), in un punto solo: lo chiedono i moduli che
// scrivono il codice di un cantiere. Gemella di core/pagina-fornitore.js.
import { registrato, moduloAcceso, statoAccesso } from './accesso.js';
import { codiceValido } from './cantieri.js';

// Dove porta un cantiere in ogni modulo, già filtrato.
const NEL_MODULO = {
  segnalazioni: c => `#/segnalazioni/cantiere?c=${c}`,
  magazzino: c => `#/magazzino/${c}/fornitori`,
  'stato-fatture': c => `#/stato-fatture?cantiere=${c}`,
  sal: c => `#/sal/emessi?cantiere=${c}`,
  foto: c => `#/foto/ultime?c=${c}`,
};
export const moduloDelCantiere = (modulo, codice) => NEL_MODULO[modulo](encodeURIComponent(codice));

// I moduli della pagina che la persona ha. Il server ricontrolla ogni richiesta.
export function moduliCommessa() {
  if (!registrato()) return [];
  return Object.keys(NEL_MODULO).filter(m => (m === 'stato-fatture' ? Boolean(statoAccesso().statoFatture) : moduloAcceso(m)));
}

// L'indirizzo della pagina, o '' se il codice non è fra i cantieri dell'app o se la persona ha meno di
// due moduli (la pagina ripeterebbe il suo): chi chiama tiene allora il collegamento di prima.
export const paginaCommessa = codice => (codiceValido(codice) && moduliCommessa().length >= 2 ? `#/commessa/${encodeURIComponent(codice)}` : '');
