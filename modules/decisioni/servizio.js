// Il collegamento del modulo Decisioni con la funzione `decisioni` (dalla
// 0.64.0, consegna 0.64.0 parte A).
//
// Indirizzo e codice: quelli delle segnalazioni, già sui dispositivi col QR di
// configurazione, con `decisioni` al posto di `segnalazioni-elenco` e la stessa
// chiave (`code=`). La richiesta porta la firma del dispositivo (`llitalia-1`).
//
// Niente copie: le decisioni sono di chi decide (anche riservate). Le risposte
// vivono solo nella vista: niente IndexedDB, localStorage o cache del service
// worker. Nel localStorage restano solo se il modulo si vede (un sì o un no) e, per un giorno, l'impronta di una
// risposta mandata e non confermata (core/sospesi.js).
import { accessoServer } from '../../core/storico-server.js';
import { fetchFunzioni } from '../../core/ripresa.js';
import { chiaveTelefono, firmaConTelefono, chiaveSupportata } from '../../core/chiave-telefono.js';
import { testoDaFirmare, nuovoNonce, comeDalServer } from '../../core/firma.js';
import { effettiRifiutoIdentita, FRASI_ACCESSO } from '../../core/accesso.js';
import { nascondiTecnico, FRASE_ELENCO_NON_AGGIORNATO } from '../../core/tecnico.js';

const SCADENZA_MS = 30000;

const DA_ACCESSO = [
  'rete', 'non_configurato', 'chiave_non_supportata', 'scaduta', 'non_raggiungibile', 'token_non_valido',
  'payload_incompleto', 'istante_fuori_finestra', 'telefono_sconosciuto', 'chiave_non_valida', 'impronta_diversa',
  'firma_non_valida', 'nonce_ripetuto', 'errore_nonce', 'errore_telefoni',
];

// Le frasi: una per caso (testi del Designer, §4 e §8 del suo passaggio, dove
// ci sono). Il collaudo 63 controlla che ogni esito che la funzione può dare
// (si legge funzioni/src/decisioni.js) abbia la sua.
export const FRASI = {
  ...Object.fromEntries(DA_ACCESSO.map(c => [c, FRASI_ACCESSO[c]])),
  chiave_funzione_rifiutata: 'Le decisioni non sono configurate bene: avvisa Francesco.',
  funzione_assente: 'Le decisioni non sono ancora attive: avvisa Francesco.',
  errore_identita: 'Il servizio non riconosce i dispositivi: avvisa Francesco.',
  errore_avvio: 'Le decisioni sono ferme: avvisa Francesco.',
  persona_non_attiva: 'La tua persona è disattivata: chiedi a Francesco.',
  dispositivo_non_registrato: 'Per rispondere serve un dispositivo registrato: registralo dalle impostazioni.',
  persona_assente: 'Questo dispositivo non ha una persona: le decisioni sono di una persona.',
  non_amministra: 'Lo può fare solo chi amministra.',
  // Dalla 0.66.7 le Decisioni sono un modulo del gestionale.
  modulo_spento: 'Le decisioni sono spente per te: chiedi a Francesco.',
  decisione_non_trovata: 'Questa decisione non c\'è più. Torna all\'elenco.',
  gia_risposta: 'Ha già risposto {persona}: la tua risposta non è stata registrata.',
  gia_risposta_tu: 'Hai già risposto da un altro dispositivo: questa risposta non è stata registrata.',
  decisione_chiusa: 'Decisione già chiusa: la risposta non è stata registrata.',
  scelta_non_valida: 'Questa scelta non c\'è più: ricarica la decisione.',
  nota_obbligatoria: 'Scrivi la risposta nella nota.',
  nota_lunga: 'La nota è troppo lunga: al massimo 1000 caratteri.',
  solo_gemelle: 'La prova di scrittura si fa solo sulla lista di prova.',
  occupato: FRASE_ELENCO_NON_AGGIORNATO,
  errore_lista: FRASE_ELENCO_NON_AGGIORNATO,
  lettura_negata: 'Manca il permesso di leggere le decisioni: avvisa Francesco.',
  scrittura_negata: 'Manca il permesso di scrivere le risposte: avvisa Francesco.',
  lista_non_trovata: 'L\'elenco delle decisioni non si trova: avvisa Francesco.',
  campi_mancanti: 'L\'elenco delle decisioni è cambiato e non si legge più: avvisa Francesco.',
  soglia: 'L\'elenco delle decisioni è troppo lungo per essere letto tutto: avvisa Francesco.',
  // Dalla 0.68.0, con le decisioni sul database: per il guasto passeggero la stessa frase
  // della lista (stesso effetto: si riprova); per i guasti da correggere una frase propria,
  // che non si confonde con quella della chiave o della lista.
  dato_non_disponibile: FRASE_ELENCO_NON_AGGIORNATO,
  database_non_configurato: 'Il collegamento delle decisioni al database non è impostato: avvisa Francesco.',
  tabella_non_trovata: 'Le decisioni non si trovano nel database: avvisa Francesco.',
  scrittura_rifiutata: 'Il database ha rifiutato la risposta, che non è stata registrata: avvisa Francesco.',
  inatteso: 'Risposta inattesa dal servizio: riprova tra poco, e se si ripete avvisa Francesco.',
};
// Una risposta che non è arrivata (rete): testo del Designer, con «Riprova».
export const FRASE_NON_INVIATA = 'Risposta non inviata: riprova tra poco.';
export const DA_RIPROVARE = ['rete', 'scaduta', 'non_raggiungibile', 'occupato', 'errore_lista', 'nonce_ripetuto', 'dato_non_disponibile'];

export function fraseDi(errore) {
  let caso = errore && Object.prototype.hasOwnProperty.call(FRASI, errore.caso) ? errore.caso : 'inatteso';
  if (caso === 'gia_risposta' && errore.tu) caso = 'gia_risposta_tu';
  const testo = FRASI[caso].replace('{persona}', (errore && errore.persona) || 'un\'altra persona');
  const fatti = [
    caso,
    errore && errore.stato ? `HTTP ${errore.stato}` : '',
    errore && Array.isArray(errore.campi) && errore.campi.length ? errore.campi.join(', ') : '',
    errore && errore.campo ? `campo ${errore.campo}` : '',
  ].filter(Boolean).join(', ');
  return caso === 'rete' ? testo : nascondiTecnico(testo, fatti);
}

function errore(caso, extra = {}) {
  const e = new Error(caso);
  e.caso = caso;
  Object.assign(e, extra);
  return e;
}

export function indirizzoDecisioni() {
  const a = accessoServer();
  if (!a) return null;
  let url;
  try {
    url = new URL(a.indirizzo);
  } catch {
    return null;
  }
  if (!/\/segnalazioni-elenco\/?$/.test(url.pathname)) return null;
  url.pathname = url.pathname.replace(/segnalazioni-elenco\/?$/, 'decisioni');
  return { indirizzo: url.toString(), token: a.token };
}

export async function chiama(azione, parametri = {}) {
  return invia(await prepara(azione, parametri));
}

// La richiesta firmata, pronta da mandare: serve alla risposta in attesa con «Annulla», che se
// la pagina si chiude deve partire subito, senza aspettare la firma (0.71.2, guasto n. 45).
export async function prepara(azione, parametri = {}) {
  if (!chiaveSupportata()) throw errore('chiave_non_supportata');
  if (!indirizzoDecisioni()) throw errore('non_configurato');
  if (navigator.onLine === false) throw errore('rete');
  const { indirizzo, token } = indirizzoDecisioni();
  const chiave = await chiaveTelefono();
  if (!chiave) throw errore('telefono_sconosciuto');
  const corpo = {
    token, azione, impronta: chiave.impronta, istante: Date.now(), nonce: nuovoNonce(), parametri: comeDalServer(parametri),
  };
  corpo.firma = await firmaConTelefono(testoDaFirmare(corpo));
  return { indirizzo, corpo: JSON.stringify(corpo) };
}

// Manda una richiesta preparata. Con `keepalive` la richiesta sopravvive alla pagina che si
// chiude (tipo text/plain: richiesta «semplice», senza controllo preliminare; la funzione legge
// il corpo come JSON comunque); la chiamata a fetch parte subito, prima di qualunque attesa.
export async function invia({ indirizzo, corpo }, { keepalive = false } = {}) {
  if (navigator.onLine === false) throw errore('rete');
  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), SCADENZA_MS);
  let r;
  try {
    r = await fetchFunzioni(indirizzo, {
      method: 'POST', headers: { 'Content-Type': keepalive ? 'text/plain;charset=UTF-8' : 'application/json' }, body: corpo, cache: 'no-store', signal: controllo.signal, keepalive,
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
  if (!dati && r.status === 401) throw errore('chiave_funzione_rifiutata', { stato: r.status });
  if (!dati && r.status === 404) throw errore('funzione_assente', { stato: r.status });
  if (!r.ok || !dati || dati.esito !== 'ok') {
    const caso = dati && dati.esito ? dati.esito : 'inatteso';
    effettiRifiutoIdentita(caso, true);
    throw errore(caso, {
      stato: r.status, campo: dati && dati.campo, campi: dati && dati.campi, persona: dati && dati.persona, tu: Boolean(dati && dati.tu),
    });
  }
  return dati;
}

export const nuovoIdEvento = () => crypto.randomUUID();
