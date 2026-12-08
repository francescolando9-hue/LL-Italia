// Il collegamento del modulo Magazzino con la funzione `magazzino` (dalla
// 0.62.0, consegna §B).
//
// Indirizzo e codice: quelli delle segnalazioni, già sui dispositivi col QR di
// configurazione (regola della 0.46.0: il QR resta uno). L'indirizzo della
// funzione è quello dell'elenco con `magazzino` al posto di
// `segnalazioni-elenco`, con la stessa chiave (`code=`). La richiesta porta la
// firma del dispositivo (`llitalia-1`, core/firma.js): senza un dispositivo
// registrato il Magazzino non si legge.
//
// Niente copie: le risposte vivono solo nella vista. Nessuna va in IndexedDB,
// in localStorage o nella cache del service worker (che le POST non le tocca).
import { accessoServer } from '../../core/storico-server.js';
import { chiaveTelefono, firmaConTelefono, chiaveSupportata } from '../../core/chiave-telefono.js';
import { testoDaFirmare, nuovoNonce, comeDalServer } from '../../core/firma.js';
import { effettiRifiutoIdentita } from '../../core/accesso.js';

const SCADENZA_MS = 30000;

// --- Le frasi: una per caso (regola «un messaggio d'errore dice il caso
// preciso»). Il collaudo 57 controlla che ogni esito che la funzione può dare
// abbia la sua. `{lista}` diventa il nome della lista per le persone.
export const FRASI = {
  rete: 'Serve la connessione.',
  non_configurato: 'Su questo dispositivo l\'app non è ancora configurata: chiedi a Francesco il link o il QR di configurazione.',
  chiave_non_supportata: 'Questo browser non sa custodire la chiave del dispositivo: usa Chrome o Safari aggiornati, dall\'indirizzo dell\'app.',
  scaduta: 'Il server non ha risposto in tempo: riprova.',
  non_raggiungibile: 'Il dispositivo ha rete, ma il server non si raggiunge: riprova fra qualche minuto.',
  chiave_funzione_rifiutata: 'Il server ha rifiutato l\'indirizzo del Magazzino: avvisa Francesco.',
  funzione_assente: 'Il server non ha ancora il Magazzino: avvisa Francesco.',
  token_non_valido: 'Il server ha rifiutato il codice di accesso dell\'app: chiedi a Francesco.',
  payload_incompleto: 'Il server ha scartato una richiesta incompleta.',
  istante_fuori_finestra: 'L\'ora di questo dispositivo è sbagliata di più di 2 minuti: correggila e riprova.',
  telefono_sconosciuto: 'Il server non conosce questo dispositivo: registralo dalle Impostazioni.',
  chiave_non_valida: 'Il server non accetta la chiave di questo dispositivo.',
  impronta_diversa: 'La chiave di questo dispositivo non corrisponde alla sua impronta: registralo di nuovo.',
  firma_non_valida: 'Il server non ha riconosciuto la firma di questo dispositivo: registralo di nuovo.',
  nonce_ripetuto: 'Il server ha scartato una richiesta doppia: riprova.',
  errore_nonce: 'Il server non è riuscito a controllare la richiesta: riprova fra qualche minuto.',
  errore_telefoni: 'Il server non è riuscito a leggere i dispositivi registrati: riprova fra qualche minuto.',
  errore_identita: 'Il server non riesce a riconoscere i dispositivi: avvisa Francesco.',
  dispositivo_non_registrato: 'Il dispositivo non risulta più registrato: registralo dalle Impostazioni.',
  modulo_spento: 'Il Magazzino è spento per te: chiedi a Francesco.',
  // Le liste (ritorno del server, con `lista`).
  occupato: 'Elenco non aggiornato. Riprova tra poco.',
  lettura_negata: 'Il server non ha il permesso di leggere {lista}: avvisa Francesco.',
  lista_non_trovata: 'Il server non trova {lista}: avvisa Francesco.',
  campi_mancanti: 'In {lista} mancano delle colonne: avvisa Francesco.',
  soglia: '{lista} è troppo grande per essere letta così: avvisa Francesco.',
  errore_lista: 'Elenco non aggiornato. Riprova tra poco.',
  errore_avvio: 'Il server del Magazzino non è partito: avvisa Francesco.',
  inatteso: 'Il server ha risposto in un modo che l\'app non capisce: riprova più tardi.',
};

// Le liste come le chiamano le persone.
export const NOMI_LISTE = {
  ordini: 'gli ordini', righe: 'le righe degli ordini', bolle: 'le bolle', carichi: 'l\'arrivato in cantiere',
};

// Prima lettera maiuscola, per le frasi che cominciano con la lista.
const maiuscola = s => s.charAt(0).toUpperCase() + s.slice(1);

export function fraseDi(errore) {
  const caso = errore && Object.prototype.hasOwnProperty.call(FRASI, errore.caso) ? errore.caso : 'inatteso';
  const lista = NOMI_LISTE[errore && errore.lista] || 'la lista';
  let testo = FRASI[caso].replace('{lista}', lista);
  if (testo.startsWith(lista)) testo = maiuscola(testo);
  // Il motivo tecnico fra parentesi, con i fatti misurati (le colonne che mancano).
  const fatti = [
    caso,
    errore && errore.stato ? `HTTP ${errore.stato}` : '',
    errore && Array.isArray(errore.campi) && errore.campi.length ? errore.campi.join(', ') : '',
    errore && errore.campo ? `campo ${errore.campo}` : '',
  ].filter(Boolean).join(', ');
  return caso === 'rete' ? testo : `${testo} (${fatti})`;
}

// I casi che chiedono solo di riprovare (giallo, con «Riprova»); il resto è un errore.
export const DA_RIPROVARE = ['rete', 'scaduta', 'non_raggiungibile', 'occupato', 'errore_lista', 'nonce_ripetuto'];

function errore(caso, extra = {}) {
  const e = new Error(caso);
  e.caso = caso;
  Object.assign(e, extra);
  return e;
}

// --- Indirizzo -------------------------------------------------------------------
export function indirizzoMagazzino() {
  const a = accessoServer();
  if (!a) return null;
  let url;
  try {
    url = new URL(a.indirizzo);
  } catch {
    return null;
  }
  if (!/\/segnalazioni-elenco\/?$/.test(url.pathname)) return null;
  url.pathname = url.pathname.replace(/segnalazioni-elenco\/?$/, 'magazzino');
  return { indirizzo: url.toString(), token: a.token };
}

// --- La richiesta firmata -----------------------------------------------------------
export async function chiama(azione, parametri = {}) {
  if (!chiaveSupportata()) throw errore('chiave_non_supportata');
  if (!indirizzoMagazzino()) throw errore('non_configurato');
  if (navigator.onLine === false) throw errore('rete');
  const { indirizzo, token } = indirizzoMagazzino();
  const chiave = await chiaveTelefono();
  if (!chiave) throw errore('telefono_sconosciuto');
  const corpo = {
    token, azione, impronta: chiave.impronta, istante: Date.now(), nonce: nuovoNonce(), parametri: comeDalServer(parametri),
  };
  corpo.firma = await firmaConTelefono(testoDaFirmare(corpo));
  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), SCADENZA_MS);
  let r;
  try {
    r = await fetch(indirizzo, {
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
  let dati = null;
  try {
    dati = await r.json();
  } catch {
    dati = null;
  }
  // Un 401 o un 404 senza JSON viene da Azure davanti alla funzione.
  if (!dati && r.status === 401) throw errore('chiave_funzione_rifiutata', { stato: r.status });
  if (!dati && r.status === 404) throw errore('funzione_assente', { stato: r.status });
  if (!r.ok || !dati || dati.esito !== 'ok') {
    const caso = dati && dati.esito ? dati.esito : 'inatteso';
    // Un dispositivo che il server non riconosce più si segna non registrato.
    effettiRifiutoIdentita(caso, true);
    throw errore(caso, {
      stato: r.status, campo: dati && dati.campo, lista: dati && dati.lista, campi: dati && dati.campi,
    });
  }
  return dati;
}
