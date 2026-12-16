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

// Chi apre: dalla 0.63.0 (Responsabile App, 09/12/2026, con la regola della
// consegna §12) nessun elenco di nomi. Apre chi ha il ruolo «apre» nel
// gestionale, su un dispositivo registrato (core/accesso.js); chi non è
// registrato non apre e non cambia la data dei to do. Fino alla 0.62.0 c'era
// l'elenco POSSONO_APRIRE.

// Chi riapre e chi chiude: dalla 0.63.0 (consegna §12) nessun elenco di nomi.
// Lo dice il gestionale, sui dispositivi registrati (core/accesso.js); chi non
// è registrato non coordina.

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

// --- «Cambiata» (dalla 0.66.7, proposta 1A del Designer, 15/12/2026) -------------
// Una segnalazione è «cambiata» quando, fra l'elenco salvato sul dispositivo e
// quello appena letto, è cambiato chi la tiene (`toccaA`) e l'ultimo passo non
// l'ha fatto chi usa il dispositivo. Il confronto è con la copia che il
// dispositivo ha già: nessun dato nuovo dal server. Resta segnata finché non si
// apre la sua scheda.
const CHIAVE_CAMBIATE = 'llitalia.segnalazioni.cambiate';

export function cambiate() {
  const v = leggiJson(CHIAVE_CAMBIATE, []);
  return new Set(Array.isArray(v) ? v.filter(x => typeof x === 'string') : []);
}

// `prima`: le segnalazioni dell'elenco salvato; `dopo`: quelle lette adesso;
// `io`: chi usa il dispositivo. Le segnalazioni che non ci sono più si tolgono.
export function segnaCambiate(prima, dopo, io) {
  const segnate = cambiate();
  const vecchie = new Map((prima || []).map(s => [s.idSegnalazione, s]));
  for (const s of dopo || []) {
    const v = vecchie.get(s.idSegnalazione);
    if (v && (v.toccaA || '') !== (s.toccaA || '') && s.ultimoOperatore !== io) segnate.add(s.idSegnalazione);
  }
  const presenti = new Set((dopo || []).map(s => s.idSegnalazione));
  scriviJson(CHIAVE_CAMBIATE, [...segnate].filter(id => presenti.has(id)));
}

export function togliCambiata(idSegnalazione) {
  const segnate = cambiate();
  if (!segnate.delete(idSegnalazione)) return;
  scriviJson(CHIAVE_CAMBIATE, [...segnate]);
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
