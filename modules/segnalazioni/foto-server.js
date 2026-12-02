// Le foto lette dal server (dalla 0.47.0, specifica 0.47.0 §2 e §3).
//
// Le miniature della scheda, la foto intera al tocco e le «Ultime foto del
// cantiere» passano dalla funzione dell'elenco, con lo stesso indirizzo e lo
// stesso codice delle segnalazioni: niente da rifare sui telefoni.
//
// Niente si salva sul telefono: le miniature arrivano in base64 e diventano
// `data:` nella pagina, la foto intera un `blob:` che si libera alla chiusura.
// Nessuna scrittura in IndexedDB, localStorage o nella cache del Service Worker
// (che non mette in cache le richieste POST). Resta solo la cache normale del
// browser per la sessione.
import { impostazioniSegnalazioni, normalizzaEndpoint, configurato } from './impostazioni.js';
import { fetchConScadenza } from '../../core/coda-invio.js';

// Quanto si aspetta prima di dire «server lento». Le miniature di una scheda
// sono fino a 12 foto da scaricare e ridurre: il primo avvio delle funzioni
// dopo una pausa può prendere qualche secondo in più.
export const SCADENZA_MINIATURE_MS = 30000;
export const SCADENZA_INTERA_MS = 60000;
// Come `llitalia.scadenzaInvioMs` (core/coda-invio.js): si può accorciare da
// localStorage (`llitalia.scadenzaFotoMs`), per il supporto e per i collaudi:
// il «server lento» non si prova aspettando trenta secondi.
function scadenza(predefinita) {
  try {
    const scritta = Number(localStorage.getItem('llitalia.scadenzaFotoMs'));
    if (Number.isFinite(scritta) && scritta >= 500) return scritta;
  } catch {
    // localStorage non disponibile: vale il valore predefinito.
  }
  return predefinita;
}
export const MINIATURE_IN_SCHEDA = 12;
export const FOTO_CANTIERE_PER_VOLTA = 30;
export const GIORNI_FOTO_CANTIERE = 7;

// Una frase per caso (regola di gruppo: un messaggio dice il caso preciso). Le
// prime valgono per tutta la richiesta, le ultime per la singola foto.
export const FRASI_FOTO = {
  non_configurato: 'Le segnalazioni non sono configurate su questo telefono: le foto si leggono da lì.',
  senza_rete: 'Senza rete le foto non si vedono: riprova dove c\'è campo.',
  lento: 'Il server è lento a rispondere: le foto non sono arrivate. Riprova fra poco.',
  server_vecchio: 'Il server non è ancora aggiornato per mostrare le foto: riprova nei prossimi giorni.',
  rifiutato: 'Il server ha rifiutato la lettura delle foto (codice di accesso): chiedi a Francesco.',
  errore_server: 'Il server non è riuscito a leggere le foto: riprova più tardi.',
  risposta_illeggibile: 'Il server ha risposto in un modo che l\'app non capisce: riprova più tardi.',
  segnalazione_sconosciuta: 'Il server non trova questa segnalazione: torna all\'elenco e aggiornalo.',
  // Sulla singola foto.
  allegato_sparito: 'Questa foto non c\'è più sul server.',
  foto_troppo_grande: 'Foto troppo grande per vederla nell\'app.',
  formato_non_leggibile: 'Anteprima non disponibile per questo tipo di file.',
  errore_lettura: 'Il server non è riuscito a leggere questa foto.',
  video: 'È un video: nell\'app compare solo la riga.',
  non_mostrabile: 'Il telefono non sa mostrare questo tipo di foto.',
};

function errore(caso, dettaglio = '') {
  const e = new Error(`${FRASI_FOTO[caso]}${dettaglio ? ` (${dettaglio})` : ''}`);
  e.caso = caso;
  return e;
}

function accesso() {
  if (!configurato()) throw errore('non_configurato');
  const i = impostazioniSegnalazioni();
  return { indirizzo: normalizzaEndpoint(i.endpointElenco), token: i.token };
}

// Una richiesta alla funzione: la risposta HTTP, o un errore con la frase.
async function richiedi(corpo, predefinita) {
  const a = accesso();
  if (!navigator.onLine) throw errore('senza_rete');
  const tetto = scadenza(predefinita);
  try {
    return await fetchConScadenza(a.indirizzo, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: a.token, ...corpo }),
    }, tetto);
  } catch (e) {
    if (e && e.name === 'AbortError') throw errore('lento', `nessuna risposta in ${Math.round(tetto / 1000)} s`);
    throw errore('senza_rete');
  }
}

// Una risposta JSON delle funzioni: il corpo, o l'errore del caso.
async function corpoFoto(risposta) {
  let corpo = null;
  try {
    corpo = await risposta.json();
  } catch {
    corpo = null;
  }
  if (risposta.status === 401) throw errore('rifiutato', 'HTTP 401');
  if (corpo && FRASI_FOTO[corpo.esito] && !risposta.ok) throw errore(corpo.esito, `HTTP ${risposta.status}`);
  if (!risposta.ok) throw errore('errore_server', `HTTP ${risposta.status}${corpo && corpo.esito ? `, ${corpo.esito}` : ''}`);
  if (!corpo || typeof corpo !== 'object') throw errore('risposta_illeggibile');
  // Le funzioni di prima della 0.47.0 non conoscono `foto`: rispondono con
  // l'elenco delle segnalazioni o con la storia. Non è «nessuna foto».
  if (corpo.modalita !== 'foto') throw errore('server_vecchio');
  return corpo;
}

// Le miniature della scheda: { totale, nomi, miniature }. Ogni miniatura ha
// `src` (data:) oppure `errore` (un caso di FRASI_FOTO).
export async function miniatureSegnalazione(idSegnalazione) {
  const corpo = await corpoFoto(await richiedi({ foto: 'segnalazione', idSegnalazione, formato: 'miniatura' }, SCADENZA_MINIATURE_MS));
  if (!Array.isArray(corpo.nomi) || !Array.isArray(corpo.miniature)) throw errore('risposta_illeggibile');
  return { totale: Number(corpo.totale) || corpo.nomi.length, nomi: corpo.nomi, miniature: corpo.miniature.map(perPagina) };
}

// Una miniatura sola, per nome (Altre N foto, Ultime foto del cantiere).
export async function unaMiniatura(dove, nome) {
  const corpo = await corpoFoto(await richiedi({ ...dove, formato: 'miniatura', nome }, SCADENZA_MINIATURE_MS));
  const m = Array.isArray(corpo.miniature) ? corpo.miniature[0] : null;
  if (!m) throw errore('risposta_illeggibile');
  return perPagina(m);
}

function perPagina(m) {
  if (m && m.dati && !m.errore) return { nome: m.nome, src: `data:${m.tipo || 'image/jpeg'};base64,${m.dati}`, byte: m.byte || 0 };
  const caso = m && FRASI_FOTO[m.errore] ? m.errore : 'errore_lettura';
  return { nome: m && m.nome, errore: caso };
}

// La foto intera: un Blob dell'originale. Le funzioni nuove rispondono in
// binario; una risposta JSON è un errore (o le funzioni vecchie).
export async function fotoIntera(dove, nome) {
  const risposta = await richiedi({ ...dove, formato: 'intera', nome }, SCADENZA_INTERA_MS);
  const tipo = (risposta.headers.get('Content-Type') || '').toLowerCase();
  if (risposta.ok && !tipo.includes('json')) {
    try {
      return await risposta.blob();
    } catch {
      throw errore('senza_rete');
    }
  }
  await corpoFoto(risposta);
  throw errore('server_vecchio');
}

// Le ultime foto di un cantiere: { totale, righe }, 30 per volta da `da`.
export async function ultimeFotoCantiere(commessa, da = 0) {
  const corpo = await corpoFoto(await richiedi({ foto: 'cantiere', commessa, giorni: GIORNI_FOTO_CANTIERE, da }, SCADENZA_MINIATURE_MS));
  if (!Array.isArray(corpo.righe)) throw errore('risposta_illeggibile');
  return { totale: Number(corpo.totale) || 0, righe: corpo.righe, giorni: Number(corpo.giorni) || GIORNI_FOTO_CANTIERE };
}
