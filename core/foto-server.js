// Le foto lette dal server (dalla 0.47.0, specifica 0.47.0 §2 e §3).
//
// Le miniature della scheda, la foto intera al tocco e le «Ultime foto del
// cantiere» passano dalla funzione dell'elenco, con lo stesso indirizzo e lo
// stesso codice delle segnalazioni: niente da rifare sui telefoni.
//
// Dalla 0.48.0 (specifica 0.48.0 §1) sta nella shell: la usano Segnalazioni
// (foto della scheda) e Foto cantiere («Ultime foto del cantiere»). Indirizzo
// e codice li dice il modulo Segnalazioni registrando l'accesso
// (core/storico-server.js), come per lo storico: la shell non importa il modulo.
//
// Niente si salva sul telefono: le miniature arrivano in base64 e diventano
// `data:` nella pagina, la foto intera un `blob:` che si libera alla chiusura.
// Nessuna scrittura in IndexedDB, localStorage o nella cache del Service Worker
// (che non mette in cache le richieste POST). Resta solo la cache normale del
// browser per la sessione.
import { accessoServer } from './storico-server.js';
import { fetchConScadenza } from './coda-invio.js';
import { conFirma, rifiutoLettura } from './accesso.js';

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
// chiavi sono gli `esito` e gli `errore` che le funzioni restituiscono sulle
// foto, più i casi che vede solo il telefono: il collaudo
// funzioni/collaudi/frasi-foto.test.js diventa rosso se le funzioni ne hanno
// uno senza la sua frase qui. Le prime valgono per tutta la richiesta, le
// ultime per la singola foto.
export const FRASI_FOTO = {
  // Visti dal telefono.
  non_configurato: 'Le segnalazioni non sono configurate su questo telefono: le foto si leggono da lì.',
  senza_rete: 'Senza rete le foto non si vedono: riprova dove c\'è campo.',
  non_raggiungibile: 'Il telefono ha rete, ma il server delle foto non si raggiunge: riprova più tardi.',
  lento: 'Il server è lento a rispondere: le foto non sono arrivate. Riprova fra poco.',
  server_vecchio: 'Il server non è ancora aggiornato per mostrare le foto: riprova nei prossimi giorni.',
  errore_server: 'Il server ha risposto con un errore che l\'app non si aspetta: riprova più tardi.',
  risposta_illeggibile: 'Il server ha risposto in un modo che l\'app non capisce: riprova più tardi.',
  caso_sconosciuto: 'Il server ha risposto con un caso che questa versione dell\'app non conosce: aggiorna l\'app.',
  // Restituiti dalle funzioni per tutta la richiesta.
  token_non_valido: 'Il server ha rifiutato la lettura delle foto (codice di accesso): chiedi a Francesco.',
  payload_incompleto: 'Il server ha scartato la richiesta delle foto (un dato non valido): aggiorna l\'app.',
  errore_lettura_foto: 'Il server non è riuscito a leggere le foto dall\'archivio: riprova più tardi.',
  segnalazione_sconosciuta: 'Il server non trova questa segnalazione: torna all\'elenco e aggiornalo.',
  // Sulla singola foto.
  allegato_sparito: 'Questa foto non c\'è più sul server.',
  foto_troppo_grande: 'Foto troppo grande per vederla nell\'app.',
  formato_non_leggibile: 'Anteprima non disponibile: il file non è un JPEG.',
  jpeg_non_leggibile: 'Anteprima non disponibile: il server non sa leggere questo JPEG.',
  errore_miniatura: 'Il server ha avuto un guasto preparando l\'anteprima di questa foto.',
  errore_lettura: 'Il server non è riuscito a leggere questa foto dall\'archivio.',
  video: 'È un video: nell\'app compare solo la riga.',
  non_mostrabile: 'Il telefono non sa mostrare questo tipo di foto.',
};

// I secondi di attesa come si dicono: 1,5 s e non «2 s».
const secondi = ms => (ms / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 });

function errore(caso, dettaglio = '', frase = FRASI_FOTO[caso]) {
  const e = new Error(`${frase}${dettaglio ? ` (${dettaglio})` : ''}`);
  e.caso = caso;
  return e;
}

// Se il telefono può leggere le foto dal server (segnalazioni configurate).
export const fotoServerDisponibile = () => Boolean(accessoServer());

function accesso() {
  const a = accessoServer();
  if (!a) throw errore('non_configurato');
  return a;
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
      body: JSON.stringify(await conFirma({ token: a.token, ...corpo }, 'segnalazioni-elenco')),
    }, tetto);
  } catch (e) {
    if (e && e.name === 'AbortError') throw errore('lento', `nessuna risposta in ${secondi(tetto)} s`);
    // La richiesta non è partita: senza rete se il telefono lo sa, altrimenti
    // il server non si raggiunge (indirizzo, server fermo o accesso rifiutato
    // dal browser: il telefono non sa quale dei tre).
    if (!navigator.onLine) throw errore('senza_rete');
    throw errore('non_raggiungibile', e && e.message ? e.message : '');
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
  // Un rifiuto dell'identità (dalla 0.57.0) arriva anche con HTTP 401: prima del codice di accesso.
  const identita = !risposta.ok && corpo ? rifiutoLettura(corpo.esito) : '';
  // Senza «(HTTP …)» a video dalla 0.59.0: il caso sta in `e.caso`.
  if (identita) throw errore(corpo.esito, '', identita);
  if (risposta.status === 401) throw errore('token_non_valido', 'HTTP 401');
  if (!risposta.ok && corpo && typeof corpo.esito === 'string') {
    const dettaglio = `HTTP ${risposta.status}${corpo.campo ? `, campo ${corpo.campo}` : ''}`;
    if (FRASI_FOTO[corpo.esito]) throw errore(corpo.esito, dettaglio);
    throw errore('caso_sconosciuto', `${dettaglio}, ${corpo.esito}`);
  }
  if (!risposta.ok) throw errore('errore_server', `HTTP ${risposta.status}`);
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
  return {
    totale: Number(corpo.totale) || corpo.nomi.length,
    escluse: Number(corpo.escluse) || 0,
    nomi: corpo.nomi,
    miniature: corpo.miniature.map(perPagina),
  };
}

// Una miniatura sola, per nome (Altre N foto, Ultime foto del cantiere).
export async function unaMiniatura(dove, nome) {
  const corpo = await corpoFoto(await richiedi({ ...dove, formato: 'miniatura', nome }, SCADENZA_MINIATURE_MS));
  const m = Array.isArray(corpo.miniature) ? corpo.miniature[0] : null;
  if (!m) throw errore('risposta_illeggibile');
  return perPagina(m);
}

// Il tipo di una miniatura lo fissa l'app: entra in un attributo della pagina,
// e un valore qualsiasi arrivato dal server non ci va.
const TIPI_MINIATURA = ['image/jpeg', 'image/png', 'image/webp'];

function perPagina(m) {
  if (m && m.dati && !m.errore) {
    const tipo = TIPI_MINIATURA.includes(m.tipo) ? m.tipo : 'image/jpeg';
    const dati = String(m.dati).replace(/[^A-Za-z0-9+/=]/g, '');
    return { nome: m.nome, src: `data:${tipo};base64,${dati}`, byte: m.byte || 0 };
  }
  const motivo = m && typeof m.motivo === 'string' ? m.motivo : '';
  if (m && FRASI_FOTO[m.errore]) return { nome: m.nome, errore: m.errore, motivo };
  return { nome: m && m.nome, errore: 'caso_sconosciuto', motivo: m && m.errore ? String(m.errore) : '' };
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
// Con `operatore` (dalla 0.48.0, «Solo le mie») il filtro lo fa il server e lo
// ripete nella risposta: le funzioni di prima lo ignorano e darebbero le foto
// di tutti come se fossero tue, quindi senza la ripetizione è «server vecchio».
export async function ultimeFotoCantiere(commessa, da = 0, operatore = '') {
  const corpo = await corpoFoto(await richiedi({
    foto: 'cantiere', commessa, giorni: GIORNI_FOTO_CANTIERE, da, ...(operatore ? { operatore } : {}),
  }, SCADENZA_MINIATURE_MS));
  if (!Array.isArray(corpo.righe)) throw errore('risposta_illeggibile');
  if (operatore && corpo.operatore !== operatore) throw errore('server_vecchio', '«Solo le mie» non applicato');
  return { totale: Number(corpo.totale) || 0, troncato: corpo.troncato === true, righe: corpo.righe, giorni: Number(corpo.giorni) || GIORNI_FOTO_CANTIERE };
}
