// Il collegamento con la funzione `riunione`: le foto segnate «Per la riunione».
//
// Sta nella shell perché lo usano due moduli: Foto cantiere segna e toglie,
// «Riunione» legge l'elenco e tocca «Vista». Indirizzo e codice sono quelli
// delle segnalazioni, come per il Magazzino; la richiesta porta la firma del
// dispositivo, quindi serve un dispositivo registrato.
//
// **Il servizio può essere spento, o non esserci.** `spento` (200 a chi legge,
// 503 a chi scrive) e il 404 di una funzione che non c'è dicono la stessa cosa:
// l'app non mostra niente, nemmeno la voce. Finché il server non ha risposto
// «ok» una volta vale lo stesso. L'ultima risposta resta sul dispositivo
// (`llitalia.riunione`), così senza rete chi scatta trova ancora la casella.
import { accessoServer } from './storico-server.js';
import { fetchFunzioni } from './ripresa.js';
import { chiaveTelefono, firmaConTelefono, chiaveSupportata } from './chiave-telefono.js';
import { testoDaFirmare, nuovoNonce, comeDalServer } from './firma.js';
import {
  effettiRifiutoIdentita, FRASI_ACCESSO, registrato, moduloAcceso, personaDelDispositivo,
} from './accesso.js';
import { impostazioniApp } from './impostazioni.js';
import { RIUNIONE } from './operatori.js';
import { nascondiTecnico } from './tecnico.js';
import { FRASI_FOTO, perPagina, SCADENZA_INTERA_MS } from './foto-server.js';

const CHIAVE = 'llitalia.riunione';
const SCADENZA_MS = 30000;
// Cambia l'elenco, o il servizio si accende o si spegne.
export const EVENTO_RIUNIONE = 'llitalia:riunione';
// Quante lettere tiene «Cosa guardare» (RIGA_MASSIMA di funzioni/src/riunione.js).
export const RIGA_MASSIMA = 200;

// --- Chi ----------------------------------------------------------------------------
// Il dispositivo «Riunione» (il PC della sala) vede e tocca «Vista», non segna.
export const inSala = () => {
  const persona = personaDelDispositivo();
  return Boolean(persona && persona.firma === RIUNIONE);
};
const haFoto = () => registrato() && !inSala() && moduloAcceso('foto');
export const puoVedere = () => inSala() || haFoto();
export const puoSegnare = () => haFoto() && Boolean(impostazioniApp.firma) && servizioAcceso();
export const puoTogliere = () => haFoto();

// --- Acceso o spento ------------------------------------------------------------------
export function servizioAcceso() {
  try {
    return JSON.parse(localStorage.getItem(CHIAVE)).acceso === true;
  } catch {
    return false;
  }
}

function segnaAcceso(acceso) {
  const prima = servizioAcceso();
  if (acceso === prima) return;
  try {
    localStorage.setItem(CHIAVE, JSON.stringify({ acceso }));
  } catch { /* memoria piena: si richiede la volta dopo */ }
  if (!acceso) ultimo = null;
  avvisa();
}

function avvisa() {
  window.dispatchEvent(new CustomEvent(EVENTO_RIUNIONE));
}

// --- Le frasi: una per caso; quelle della firma e della rete in core/accesso.js ---------
export const FRASI_RIUNIONE = {
  spento: 'Le foto della riunione non sono attive.',
  funzione_assente: 'Le foto della riunione non sono attive.',
  modulo_spento: 'Foto cantiere è spento per te: chiedi a Francesco.',
  dispositivo_non_registrato: 'Dispositivo non più registrato: registralo dalle impostazioni.',
  errore_lettura_riunione: 'Le foto della riunione non si leggono. Riprova tra poco.',
  errore_scrittura_riunione: 'Il servizio non ha salvato. Riprova tra poco.',
  errore_identita: 'Il servizio della riunione è fermo: avvisa Francesco.',
  errore_avvio: 'Il servizio della riunione è fermo: avvisa Francesco.',
  // La foto intera.
  foto_non_segnata: 'Questa foto non è più fra quelle della riunione.',
  foto_non_arrivata: 'La foto non è ancora arrivata.',
};

export function fraseRiunione(e) {
  const caso = (e && e.caso) || 'inatteso';
  const frase = FRASI_RIUNIONE[caso] || FRASI_FOTO[caso] || FRASI_ACCESSO[caso] || FRASI_ACCESSO.inatteso;
  return caso === 'rete' ? frase : nascondiTecnico(frase, [caso, e && e.stato ? `HTTP ${e.stato}` : ''].filter(Boolean).join(', '));
}

function errore(caso, stato = 0) {
  const e = new Error(caso);
  e.caso = caso;
  e.stato = stato;
  return e;
}

// --- La richiesta firmata ---------------------------------------------------------------
function indirizzoRiunione() {
  const a = accessoServer();
  if (!a) return null;
  try {
    const u = new URL(a.indirizzo);
    if (!/\/segnalazioni-elenco\/?$/.test(u.pathname)) return null;
    u.pathname = u.pathname.replace(/segnalazioni-elenco\/?$/, 'riunione');
    return { indirizzo: u.toString(), token: a.token };
  } catch {
    return null;
  }
}

async function manda(azione, parametri, scadenza) {
  if (!chiaveSupportata()) throw errore('chiave_non_supportata');
  const dove = indirizzoRiunione();
  if (!dove) throw errore('non_configurato');
  if (navigator.onLine === false) throw errore('rete');
  const chiave = await chiaveTelefono();
  if (!chiave) throw errore('telefono_sconosciuto');
  // La firma è nuova a ogni tentativo; `idRichiesta`, dentro i parametri, no.
  const corpo = {
    token: dove.token, azione, impronta: chiave.impronta, istante: Date.now(), nonce: nuovoNonce(), parametri: comeDalServer(parametri),
  };
  corpo.firma = await firmaConTelefono(testoDaFirmare(corpo));
  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), scadenza);
  try {
    return await fetchFunzioni(dove.indirizzo, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      cache: 'no-store',
      signal: controllo.signal,
    });
  } catch (e) {
    if (e && e.name === 'AbortError') throw errore('scaduta');
    throw errore(navigator.onLine === false ? 'rete' : 'non_raggiungibile');
  } finally {
    clearTimeout(timer);
  }
}

// La risposta letta: `{ stato, corpo }` con un `esito` che il servizio ha detto, qualunque sia.
// Lancia un errore col caso quando il servizio non ha risposto, è spento o non c'è.
async function letta(r) {
  let corpo = null;
  try {
    corpo = await r.json();
  } catch {
    corpo = null;
  }
  const esito = corpo && typeof corpo.esito === 'string' ? corpo.esito : '';
  if (esito === 'spento' || (r.status === 404 && !esito)) {
    segnaAcceso(false);
    throw errore(esito || 'funzione_assente', r.status);
  }
  if (!esito) throw errore(r.status === 401 ? 'chiave_funzione_rifiutata' : 'inatteso', r.status);
  if (r.status === 401 || r.status === 403) effettiRifiutoIdentita(esito, true);
  return { stato: r.status, corpo };
}

export async function chiama(azione, parametri = {}) {
  return letta(await manda(azione, parametri, SCADENZA_MS));
}

const buona = ({ stato, corpo }) => {
  if (stato !== 200 || corpo.esito !== 'ok') throw errore(corpo.esito, stato);
  return corpo;
};

// --- L'elenco da vedere --------------------------------------------------------------------
// L'ultimo letto, di tutti i cantieri: ne vengono il numero della barra e ciò che Foto
// cantiere sa dei segni messi da altri. `quando` è l'inizio della richiesta: ciò che è
// stato confermato dopo, qui dentro può non esserci.
let ultimo = null;
let inCorso = null;

export const elencoInMemoria = () => ultimo;
export const numeroDaVedere = () => (ultimo ? ultimo.corpo.totale : 0);

function ricorda(corpo, quando) {
  const perId = new Map();
  for (const c of corpo.cantieri) for (const f of c.foto) perId.set(f.idFoto, f);
  ultimo = { quando, corpo, perId };
}

export async function leggiElenco(commessa = '') {
  const quando = Date.now();
  const corpo = buona(await chiama('elenco', commessa ? { commessa } : {}));
  if (!Array.isArray(corpo.cantieri)) throw errore('inatteso', 200);
  corpo.totale = Number(corpo.totale) || 0;
  segnaAcceso(true);
  if (!commessa) {
    ricorda(corpo, quando);
    avvisa();
  }
  return corpo;
}

export async function leggiStorico(commessa = '') {
  const corpo = buona(await chiama('storico', commessa ? { commessa } : {}));
  if (!Array.isArray(corpo.giorni)) throw errore('inatteso', 200);
  return corpo;
}

// Rilegge in silenzio: una lettura alla volta, e un guasto lascia tutto com'era.
export function aggiorna() {
  if (!puoVedere() || !accessoServer()) return Promise.resolve(null);
  if (!inCorso) inCorso = leggiElenco().catch(() => null).finally(() => { inCorso = null; });
  return inCorso;
}

// Una foto segnata vista esce subito dal numero, senza aspettare la lettura dopo.
export function togliDallElenco(idFoto) {
  if (!ultimo || !ultimo.perId.has(idFoto)) return;
  const cantieri = ultimo.corpo.cantieri
    .map(c => ({ ...c, foto: c.foto.filter(f => f.idFoto !== idFoto) })).filter(c => c.foto.length > 0);
  ricorda({ ...ultimo.corpo, cantieri, totale: Math.max(0, ultimo.corpo.totale - 1) }, ultimo.quando);
  avvisa();
}

// --- Le foto ----------------------------------------------------------------------------------
// Una miniatura, nella forma di core/foto-server.js: `src` oppure `errore` (un caso).
export async function miniaturaRiunione(idFoto) {
  try {
    const corpo = buona(await chiama('foto', { idFoto, formato: 'miniatura' }));
    if (!Array.isArray(corpo.miniature) || !corpo.miniature[0]) throw errore('inatteso', 200);
    return perPagina(corpo.miniature[0]);
  } catch (e) {
    return { nome: idFoto, errore: e.caso || 'inatteso' };
  }
}

// La foto intera, un Blob. L'errore porta la frase, per il visore.
export async function interaRiunione(idFoto) {
  try {
    const r = await manda('foto', { idFoto, formato: 'intera' }, SCADENZA_INTERA_MS);
    const tipo = (r.headers.get('Content-Type') || '').toLowerCase();
    if (r.ok && tipo && !tipo.includes('json')) return await r.blob();
    buona(await letta(r));
    throw errore('inatteso', r.status);
  } catch (e) {
    e.caso = e.caso || 'rete';
    e.message = fraseRiunione(e);
    throw e;
  }
}
