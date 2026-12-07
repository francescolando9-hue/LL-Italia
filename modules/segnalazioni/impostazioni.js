// Impostazioni del modulo Segnalazioni, persistite in localStorage del dispositivo.
//
// Il modulo parla con DUE funzioni (Azure Functions, decisione di Francesco del
// 20/11/2026 al posto dei flow): `segnalazioni`, che riceve
// aperture, passaggi, chiusure e riaperture, e `segnalazioni-elenco`, che
// restituisce l'elenco. È il primo modulo che LEGGE dal server: Foto e Bolle
// mandano soltanto. Gli indirizzi contengono la chiave della funzione (`code=`):
// non stanno MAI nel repo, arrivano col QR o si scrivono nelle impostazioni.
// Il token è uno solo, uguale nelle due funzioni.
import { normalizzaEndpoint } from '../../core/endpoint.js';

export { normalizzaEndpoint };

const CHIAVE = 'llitalia.segnalazioni';
const CHIAVE_ELENCO = 'llitalia.segnalazioni.elenco';
const CHIAVE_STORIE = 'llitalia.segnalazioni.storie';
const STORIE_DA_TENERE = 50;

// Chi apre una segnalazione: decisione di Francesco del 20/11/2026, i cinque
// che passano negli alloggi e parlano coi clienti; corretta da lui la sera
// stessa (0.43.1): «No le segnalazioni devo poterle aprire anche io» e
// «Aggiungi anche Florin e Roberto Borinschi a quelli che possono aprire
// segnalazioni». Otto. I clienti no. Il server rifiuta comunque un'apertura da
// un altro nome (403): l'elenco sta qui per non mostrare un pulsante che porta
// a un rifiuto, e deve restare uguale a quello di funzioni/src/regole.js (il
// collaudo 29 li confronta). Dalla 0.55.0 anche la «Riunione» (regola 3 di
// Francesco del 06/12/2026: «può aprire segnalazioni anche riunione»); non
// coordina. Chi può aprire può anche cambiare la data di un to do, Riunione
// compresa: decisione di Francesco del 06/12/2026, «si può cambiare la data del
// to do e assegnarli è corretto» (assegnare = passare le segnalazioni).
// Dalla 0.57.0 anche Roberta (Contabilità) e Alessia (Segreteria) («Aprire e
// ricevere», Francesco, 07/12/2026); sui dispositivi registrati vale il ruolo
// «apre» della persona (core/accesso.js).
export const POSSONO_APRIRE = [
  'Alessia (Segreteria)', 'Andrea Gondos', 'Domenico Caminiti', 'Enzo Santovito', 'Florin Zaharia',
  'Francesco Lando', 'Paolo Sanzarello', 'Riunione', 'Roberta (Contabilità)', 'Roberto Borinschi', 'Rosario Incarbone',
];

// Chi riapre una segnalazione chiusa, e chi può agire su tutte anche quando
// non l'ha in mano: Francesco e Paolo (decisione 8 del 20/11/2026).
export const COORDINANO = ['Francesco Lando', 'Paolo Sanzarello'];

// Le foto non hanno più un massimo (dalla 0.44.0; Francesco, 20/11/2026: «le
// foto non devono essere massimo 3, numero libero»).

const PREDEFINITE = {
  endpoint: '',
  endpointElenco: '',
  token: '',
  conservaUltime: 20,
};

function leggiJson(chiave, ripiego) {
  try {
    return JSON.parse(localStorage.getItem(chiave)) || ripiego;
  } catch {
    return ripiego;
  }
}

// localStorage pieno non deve far perdere niente: l'elenco è una copia di
// quello che sta sul server, e se non si salva lo si rilegge la volta dopo.
function scriviJson(chiave, valore) {
  try {
    localStorage.setItem(chiave, JSON.stringify(valore));
    return true;
  } catch {
    return false;
  }
}

export function impostazioniSegnalazioni() {
  return { ...PREDEFINITE, ...leggiJson(CHIAVE, {}) };
}

export function salvaImpostazioniSegnalazioni(modifiche) {
  const dati = { ...impostazioniSegnalazioni(), ...modifiche };
  if (dati.endpoint) dati.endpoint = normalizzaEndpoint(dati.endpoint);
  if (dati.endpointElenco) dati.endpointElenco = normalizzaEndpoint(dati.endpointElenco);
  scriviJson(CHIAVE, dati);
  return dati;
}

export function configurato() {
  const i = impostazioniSegnalazioni();
  return Boolean(i.endpoint && i.endpointElenco && i.token);
}

// --- La copia dell'elenco ------------------------------------------------------
// L'ultimo elenco letto resta sul telefono: senza rete la home mostra quello,
// con l'ora della lettura, invece di niente.

export function elencoSalvato() {
  const dati = leggiJson(CHIAVE_ELENCO, null);
  if (!dati || !Array.isArray(dati.segnalazioni)) return { lettoIl: 0, segnalazioni: [] };
  return dati;
}

export function salvaElenco(segnalazioni, lettoIl = Date.now()) {
  scriviJson(CHIAVE_ELENCO, { lettoIl, segnalazioni });
}

export function storiaSalvata(idSegnalazione) {
  const storie = leggiJson(CHIAVE_STORIE, {});
  return storie[idSegnalazione] || null;
}

// Dalla 0.48.0 la storia porta anche i to do della segnalazione (`todo`, null
// se non letti): la scheda li mostra anche senza rete, com'erano all'ultima
// lettura.
export function salvaStoria(idSegnalazione, interventi, lettoIl = Date.now(), todo = null) {
  const storie = leggiJson(CHIAVE_STORIE, {});
  storie[idSegnalazione] = { lettoIl, interventi, todo };
  const chiavi = Object.keys(storie).sort((a, b) => storie[b].lettoIl - storie[a].lettoIl);
  for (const vecchia of chiavi.slice(STORIE_DA_TENERE)) delete storie[vecchia];
  scriviJson(CHIAVE_STORIE, storie);
}
