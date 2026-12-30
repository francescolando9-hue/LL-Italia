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
import { fetchFunzioni } from '../../core/ripresa.js';
import { chiaveTelefono, firmaConTelefono, chiaveSupportata } from '../../core/chiave-telefono.js';
import { testoDaFirmare, nuovoNonce, comeDalServer } from '../../core/firma.js';
import { effettiRifiutoIdentita, FRASI_ACCESSO } from '../../core/accesso.js';
import { nascondiTecnico, FRASE_ELENCO_NON_AGGIORNATO } from '../../core/tecnico.js';
import { FRASI_FOTO, SCADENZA_INTERA_MS } from '../../core/foto-server.js';

const SCADENZA_MS = 30000;

// I casi della firma e della rete hanno già la loro frase in core/accesso.js:
// si prendono da lì, non si copiano (regola «non duplicare»: due copie
// divergono). Qui solo le frasi che dicono «Magazzino» e quelle delle liste.
const DA_ACCESSO = [
  'rete', 'non_configurato', 'chiave_non_supportata', 'scaduta', 'non_raggiungibile', 'token_non_valido',
  'payload_incompleto', 'istante_fuori_finestra', 'telefono_sconosciuto', 'chiave_non_valida', 'impronta_diversa',
  'firma_non_valida', 'nonce_ripetuto', 'errore_nonce', 'errore_telefoni',
];

// --- Le frasi: una per caso (regola «un messaggio d'errore dice il caso
// preciso»). Il collaudo 57 controlla che ogni esito che la funzione può dare
// abbia la sua. `{lista}` diventa il nome della lista per le persone.
export const FRASI = {
  ...Object.fromEntries(DA_ACCESSO.map(c => [c, FRASI_ACCESSO[c]])),
  chiave_funzione_rifiutata: 'Il Magazzino non è configurato bene: avvisa Francesco.',
  funzione_assente: 'Il Magazzino non è ancora attivo: avvisa Francesco.',
  errore_identita: 'Il servizio non riconosce i dispositivi: avvisa Francesco.',
  dispositivo_non_registrato: 'Dispositivo non più registrato: registralo dalle impostazioni.',
  modulo_spento: 'Il Magazzino è spento per te: chiedi a Francesco.',
  // Le liste (ritorno del server, con `lista`).
  occupato: FRASE_ELENCO_NON_AGGIORNATO,
  lettura_negata: 'Manca il permesso di leggere {lista}: avvisa Francesco.',
  // {elenco} è «l'elenco delle bolle in arrivo», «l'elenco dei carichi»: con
  // {lista} al plurale il verbo al singolare non tornava (09/12/2026).
  lista_non_trovata: '{elenco} non si trova: avvisa Francesco.',
  campi_mancanti: '{elenco} è cambiato e non si legge più: avvisa Francesco.',
  // Oltre le 5.000 righe senza indice su Commessa: niente righe a metà, e si
  // dice che l'elenco non sarebbe completo (Responsabile App, 09/12/2026).
  soglia: '{elenco} di questo cantiere è troppo lungo: non si mostra, perché non sarebbe completo. Avvisa Francesco.',
  // Non un limite di SharePoint ma un guasto (l'identità del server, una
  // risposta 500): riprovare può bastare, ma se si ripete serve Francesco.
  errore_lista: FRASE_ELENCO_NON_AGGIORNATO,
  errore_avvio: 'Il Magazzino è fermo: avvisa Francesco.',
  // I carichi sul database (MAGAZZINO_CARICHI). Un'app che non ha ancora queste due
  // frasi dice «Risposta inattesa dal servizio»: un errore, mai un elenco vuoto.
  carichi_non_copiati: 'Manca dal nuovo archivio: {elenco}; avvisa Francesco.',
  archivio_non_configurato: 'L\'archivio dei carichi non è impostato bene: avvisa Francesco.',
  // L'azione `materiali` coi carichi ancora sulla lista, che non dà la natura.
  materiali_non_disponibili: 'I totali per materiale non sono ancora disponibili. Le singole righe sono in «Per data».',
  // Un fornitore in tutti i cantieri (dalla 0.83.0).
  fornitore_sconosciuto: 'Questo fornitore non è nell\'anagrafica.',
  // La foto della bolla (azione `foto`, dalla 0.66.7). I casi della foto hanno
  // già la loro frase in core/foto-server.js: si prendono da lì.
  bolla_sconosciuta: 'Questa bolla non si trova più: aggiorna l\'elenco.',
  allegato_sparito: FRASI_FOTO.allegato_sparito,
  foto_troppo_grande: FRASI_FOTO.foto_troppo_grande,
  errore_lettura_foto: FRASI_FOTO.errore_lettura_foto,
  inatteso: 'Risposta inattesa dal servizio: riprova tra poco, e se si ripete avvisa Francesco.',
};

// Le liste come le chiamano in cantiere, mai col nome della lista (Designer,
// C19, 09/12/2026 08:30): «le bolle in arrivo», «gli ordini», «i carichi».
export const NOMI_LISTE = {
  ordini: 'gli ordini', righe: 'le righe degli ordini', bolle: 'le bolle in arrivo', carichi: 'i carichi',
};
const ELENCHI = {
  ordini: 'l\'elenco degli ordini', righe: 'l\'elenco delle righe degli ordini', bolle: 'l\'elenco delle bolle in arrivo', carichi: 'l\'elenco dei carichi',
};

// Prima lettera maiuscola, per le frasi che cominciano con la lista.
const maiuscola = s => s.charAt(0).toUpperCase() + s.slice(1);

export function fraseDi(errore) {
  const caso = errore && Object.prototype.hasOwnProperty.call(FRASI, errore.caso) ? errore.caso : 'inatteso';
  const quale = errore && errore.lista;
  const lista = NOMI_LISTE[quale] || 'l\'elenco';
  const elenco = ELENCHI[quale] || 'l\'elenco';
  let testo = FRASI[caso].replace('{lista}', lista).replace('{elenco}', elenco);
  if (testo.startsWith(lista) || testo.startsWith(elenco)) testo = maiuscola(testo);
  // Il motivo tecnico fra parentesi, con i fatti misurati (le colonne che mancano).
  const fatti = [
    caso,
    errore && errore.stato ? `HTTP ${errore.stato}` : '',
    errore && Array.isArray(errore.campi) && errore.campi.length ? errore.campi.join(', ') : '',
    errore && errore.campo ? `campo ${errore.campo}` : '',
  ].filter(Boolean).join(', ');
  // C19: il codice tecnico nel title e in console, non a video (core/tecnico.js).
  return caso === 'rete' ? testo : nascondiTecnico(testo, fatti);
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
// La risposta HTTP, o un errore col caso. `scadenza` in ms.
async function invia(azione, parametri, scadenza) {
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
  const timer = setTimeout(() => controllo.abort(), scadenza);
  try {
    return await fetchFunzioni(indirizzo, {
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

// La foto di una bolla (dalla 0.66.7, decisione di Francesco del 15/12/2026):
// un Blob, che il visore unico (core/foto-vista.js) mostra e libera alla
// chiusura. Niente si salva sul telefono. Una risposta JSON è un errore.
export async function fotoBolla(commessa, id) {
  const r = await invia('foto', { commessa, id }, SCADENZA_INTERA_MS);
  const tipo = (r.headers.get('Content-Type') || '').toLowerCase();
  if (r.ok && tipo && !tipo.includes('json')) {
    try {
      return await r.blob();
    } catch {
      throw errore('rete');
    }
  }
  await esitoDi(r);
  // Un «ok» in JSON al posto della foto: funzioni di prima, o una risposta strana.
  throw errore('inatteso');
}

export async function chiama(azione, parametri = {}) {
  return esitoDi(await invia(azione, parametri, SCADENZA_MS));
}

// Il corpo JSON di una risposta con `esito: 'ok'`, o l'errore del suo caso.
async function esitoDi(r) {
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
