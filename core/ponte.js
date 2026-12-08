// I ponti di Bolle e Foto, lato app (dalla 0.58.0, specifica «identità per
// dispositivo», §4 e §8 punto 2).
//
// Fino alla 0.57.0 Bolle e Foto mandavano diretti al loro flow, con l'URL
// firmato e il token del flow salvati sul telefono. Dalla 0.58.0 mandano alle
// funzioni dell'app (`bolle`, `foto`: stesso indirizzo e stesso codice delle
// segnalazioni, con il nome del ponte al posto di `segnalazioni-elenco`), con
// la firma del dispositivo se è registrato. Il server controlla la firma, mette
// l'operatore dalla persona e il token del flow, e gira l'invio al flow.
//
// Quale strada prende un invio (`destinazione`):
//   - il ponte, se il dispositivo conosce l'indirizzo delle funzioni (cioè ha le
//     segnalazioni configurate, o è registrato: per registrarsi serve);
//   - altrimenti il flow diretto, come prima, se il modulo ha il suo indirizzo:
//     un telefono con le sole bolle configurate non sa dove sono le funzioni;
//   - altrimenti niente: «non configurato».
// Il ponte che risponde «non c'è» (funzioni non ancora aggiornate) o «non ho il
// flow» (impostazioni del server mancanti) fa ripiegare sul flow diretto, se il
// telefono ne ha ancora l'indirizzo: un rilascio fatto nell'ordine sbagliato
// non ferma le bolle. Nessun ripiego per i rifiuti dell'identità: il ponte
// esiste per farli valere.
//
// Gli indirizzi dei flow lasciano il dispositivo registrato al primo invio
// riuscito dal ponte (`dimenticaFlow` del modulo): prima no, perché finché il
// ponte non ha mai risposto bene sono la sola strada sicura.
import { accessoServer } from './storico-server.js';
import { conFirma, registrato, effettiRifiutoIdentita } from './accesso.js';
import { spiegazioneStato } from './errori.js';
import { fetchConScadenza, messaggioScaduto } from './coda-invio.js';

export const SERVIZI_PONTE = ['bolle', 'foto'];

// L'indirizzo del ponte `servizio`, dall'indirizzo dell'elenco delle
// segnalazioni: { indirizzo, token } o null.
export function indirizzoPonte(servizio) {
  const a = accessoServer();
  if (!a || !SERVIZI_PONTE.includes(servizio)) return null;
  let url;
  try {
    url = new URL(a.indirizzo);
  } catch {
    return null;
  }
  if (!/\/segnalazioni-elenco\/?$/.test(url.pathname)) return null;
  url.pathname = url.pathname.replace(/segnalazioni-elenco\/?$/, servizio);
  return { indirizzo: url.toString(), token: a.token };
}

// Dove va un invio: { via: 'ponte', indirizzo, token } | { via: 'flow',
// indirizzo, token } | null.
export function destinazione(servizio, impostazioniModulo) {
  const p = indirizzoPonte(servizio);
  if (p) return { via: 'ponte', ...p };
  if (impostazioniModulo && impostazioniModulo.endpoint) {
    return { via: 'flow', indirizzo: impostazioniModulo.endpoint, token: impostazioniModulo.token };
  }
  return null;
}

// «Collegato all'ufficio» nelle impostazioni del modulo: col ponte o col flow.
export const modoCollegato = (servizio, impostazioniModulo) => Boolean(destinazione(servizio, impostazioniModulo));

// La riga in «Dati tecnici» che dice da dove partono gli invii, o '' se il
// dispositivo non conosce il ponte (allora valgono i campi del flow, come prima).
export function rigaPonte(servizio) {
  if (!indirizzoPonte(servizio)) return '';
  // Un dato, non una spiegazione (proposta del Designer del 07/12/2026).
  return `<p class="aiuto tenue" id="via-ponte">Invio: dal server dell’app, ${registrato() ? 'con la firma di questo dispositivo' : 'senza firma'}</p>`;
}

// L'etichetta del campo dell'indirizzo del flow: col ponte è di riserva.
export function etichettaEndpoint(servizio) {
  return indirizzoPonte(servizio) ? 'Indirizzo di invio (URL), di riserva' : 'Indirizzo di invio (URL)';
}

// La riga d'aiuto sotto l'indirizzo del flow (0.59.0, Designer): col ponte il
// campo è di riserva e la riga dice quando serve; senza, `normale`.
export function aiutoEndpoint(servizio, normale) {
  return indirizzoPonte(servizio) ? 'Serve solo se il server dell\'app non risponde.' : normale;
}

// Il corpo per il ponte: il codice dell'app al posto del token del flow, e la
// firma del dispositivo se è registrato. Va chiamata a OGNI tentativo: la firma
// porta un istante e un nonce che il server accetta una volta sola.
export async function corpoPerPonte(corpo, servizio, token) {
  return conFirma({ ...corpo, token }, servizio);
}

// Un POST JSON con la scadenza degli invii; senza risposta lancia la frase di
// sempre: scaduta e «non parte» sono due cose diverse per chi guarda. `chi` è
// a chi si manda, per la frase: «server dell’app» o «endpoint».
export async function spedisciJson(indirizzo, corpo, chi = 'endpoint') {
  try {
    return await fetchConScadenza(indirizzo, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  } catch (errore) {
    if (errore && errore.name === 'AbortError') throw new Error(messaggioScaduto());
    // fetch fallisce senza status sia con rete assente sia quando il browser
    // blocca la richiesta (CORS): distinguere i due casi aiuta la diagnosi.
    throw new Error(navigator.onLine
      ? `Invio bloccato: nessuna risposta dall’${chi === 'ponte' ? 'indirizzo delle funzioni' : 'endpoint'} (rete assente o CORS)`
      : 'Rete non disponibile');
  }
}

// Il canale di un invio: una funzione `manda(corpo)` che restituisce la
// risposta riuscita (o la risposta non riuscita del flow, come prima), e lancia
// l'errore del caso per i rifiuti del ponte. Il corpo arriva col token del flow
// (com'era); per il ponte si sostituisce e si firma qui, a ogni chiamata.
// `alPonteRiuscito` si chiama dopo una risposta buona del ponte.
export function creaCanale(servizio, impostazioniModulo, { normalizza = x => x, alPonteRiuscito = () => {} } = {}) {
  const dest = destinazione(servizio, impostazioniModulo);
  if (!dest) return null;
  const alFlow = corpo => spedisciJson(normalizza(impostazioniModulo.endpoint), corpo, 'endpoint');
  const manda = async corpo => {
    if (dest.via === 'flow') return alFlow(corpo);
    const firmato = await corpoPerPonte(corpo, servizio, dest.token);
    const r = await spedisciJson(dest.indirizzo, firmato, 'ponte');
    if (r.ok) {
      alPonteRiuscito();
      return r;
    }
    const caso = await casoPonte(r);
    if (ESITI_RIPIEGO.includes(caso) && impostazioniModulo.endpoint) return alFlow(corpo);
    // Il flow ha risposto male attraverso il ponte (nessun esito del ponte):
    // si restituisce la risposta, e il modulo la dice come prima.
    if (!caso) return r;
    throw errorePonte(caso, r.status, servizio, Boolean(firmato.firmaDispositivo));
  };
  return { via: dest.via, manda };
}

// --- Le risposte del ponte -----------------------------------------------------
// Una frase per esito (regola «un messaggio d'errore dice il caso preciso»).
// Il collaudo 50 controlla che ogni esito che funzioni/src/ponte.js e la firma
// possono dare abbia la sua. `cosa`: «bolle» o «foto».
export const FRASI_PONTE = {
  token_non_valido: () => 'Il server ha rifiutato il codice di accesso dell’app: chiedi a Francesco il link o il QR di configurazione.',
  payload_incompleto: () => 'Il server ha scartato un invio incompleto: avvisa Francesco.',
  ponte_non_configurato: cosa => `Il server non ha ancora l’indirizzo del flow delle ${cosa}: avvisa Francesco.`,
  funzione_assente: cosa => `Il server non è ancora aggiornato per ricevere le ${cosa}: avvisa Francesco.`,
  chiave_funzione_rifiutata: () => 'Il server ha rifiutato l’indirizzo delle funzioni: avvisa Francesco.',
  errore_avvio: () => 'Il server non è partito: avvisa Francesco.',
  errore_identita: () => 'Il server non è riuscito a controllare la firma di questo dispositivo: resta in coda e si riprova.',
  modulo_spento: cosa => `Le ${cosa} sono spente per te: chiedi a Francesco.`,
  senza_firma: cosa => `Chi usa questo dispositivo non firma ${cosa}: chiedi a Francesco.`,
  solo_registrati: () => 'Il server accetta solo dispositivi registrati: registra questo dispositivo dalle impostazioni.',
  dispositivo_non_registrato: () => 'Il server non riconosce più questo dispositivo come registrato: resta in coda e si riprova senza la sua firma.',
  telefono_sconosciuto: () => 'Il server non conosce questo dispositivo: resta in coda e si riprova senza la sua firma.',
  firma_non_valida: () => 'Il server non ha riconosciuto la firma di questo dispositivo: resta in coda e si riprova.',
  chiave_non_valida: () => 'Il server non accetta la chiave di questo dispositivo: registralo di nuovo.',
  istante_fuori_finestra: () => 'L’ora di questo dispositivo è sbagliata di più di 10 minuti: correggila, poi l’invio riparte.',
  nonce_ripetuto: () => 'Il server ha scartato un invio doppio: resta in coda e si riprova.',
  errore_nonce: () => 'Il server non è riuscito a controllare l’invio: resta in coda e si riprova.',
  errore_telefoni: () => 'Il server non riesce a leggere i dispositivi registrati: resta in coda e si riprova.',
  flow_rifiuta_token: cosa => `Il flow delle ${cosa} rifiuta il server (token del flow nelle impostazioni del server): avvisa Francesco.`,
  flow_non_trovato: cosa => `Il flow delle ${cosa} non c’è più all’indirizzo che ha il server: avvisa Francesco.`,
  flow_non_raggiungibile: cosa => `Il server non raggiunge il flow delle ${cosa}: resta in coda e si riprova.`,
  flow_scaduto: cosa => `Il flow delle ${cosa} non ha risposto al server in tempo: resta in coda e si riprova.`,
};

// Gli esiti che portano il ripiego sul flow diretto (se il telefono ne ha
// ancora l'indirizzo).
export const ESITI_RIPIEGO = ['funzione_assente', 'ponte_non_configurato'];

// Legge l'esito JSON di una risposta del ponte, senza consumarla.
async function esitoDi(risposta) {
  try {
    const dati = await risposta.clone().json();
    return dati && typeof dati.esito === 'string' ? dati.esito : '';
  } catch {
    return '';
  }
}

// Il caso di una risposta NON riuscita del ponte: l'esito del server, o quello
// che si deduce da un 401/404 senza JSON (li dà Azure davanti alla funzione),
// o '' se è il flow che ha risposto male (si dice come prima).
export async function casoPonte(risposta) {
  const esito = await esitoDi(risposta);
  if (esito) return esito;
  if (risposta.status === 404) return 'funzione_assente';
  if (risposta.status === 401) return 'chiave_funzione_rifiutata';
  return '';
}

// L'errore da lanciare per una risposta non riuscita del ponte, con la frase
// del caso e, fra parentesi, il caso e lo stato. Applica gli effetti di un
// rifiuto dell'identità (dispositivo non più registrato, interruttore acceso).
export function errorePonte(caso, stato, servizio, firmato = registrato()) {
  const cosa = servizio === 'bolle' ? 'bolle' : 'foto';
  if (caso) effettiRifiutoIdentita(caso, firmato);
  const frase = caso && FRASI_PONTE[caso]
    ? `${FRASI_PONTE[caso](cosa)} (${caso}, HTTP ${stato})`
    : `Errore del server: ${stato}${spiegazioneStato(stato)}${caso ? ` (${caso})` : ''}`;
  const e = new Error(frase);
  e.caso = caso || '';
  e.stato = stato;
  return e;
}
