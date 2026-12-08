// Le notifiche a chi tocca (dalla 0.48.0, specifica 0.48.0 §3).
//
// Web Push con le chiavi VAPID: le funzioni mandano la notifica a chi diventa
// «a chi tocca», all'apertura e al cambio, purché non sia chi ha fatto il
// passo. Testo: cantiere, titolo, «Tocca a te»; il tocco apre la scheda (il
// service worker, sw.js, gestisce `push` e `notificationclick`).
//
// Il permesso del telefono si chiede SOLO al tocco su «Attiva le notifiche»,
// mai da solo. L'iscrizione va alle funzioni con il nome dell'operatore e
// l'id del dispositivo, per la strada dell'elenco (campo `notifiche`); la
// chiave pubblica la dicono le funzioni (`notifiche: 'chiave'`), così la
// coppia di chiavi si genera al rilascio e il codice non cambia.
//
// Su iPhone le notifiche web arrivano solo all'app aggiunta alla schermata
// Home e aperta da lì: fuori di lì il pulsante non c'è, c'è la frase che
// spiega come aggiungerla.
import { scappaHtml } from '../../core/impostazioni.js';
import { idDispositivo } from '../../core/dispositivo.js';
import { daPc } from '../../core/schermo.js';
import { fetchConScadenza } from '../../core/coda-invio.js';
import { conFirma, rifiutoLettura } from '../../core/accesso.js';
import { impostazioniSegnalazioni, normalizzaEndpoint } from './impostazioni.js';

const CHIAVE = 'llitalia.notifiche';

// Da PC alcune frasi cambiano (fraseDi): il telefono, l'iPhone e Chrome Android non c'entrano.
const FRASI_PC = {
  attive: 'Notifiche attive su questo browser',
  non_supportate: 'Questo browser non sa ricevere notifiche: apri l\'app con Chrome, Edge o Firefox aggiornati.',
  iphone_senza_home: 'Questo browser non sa ricevere notifiche: apri l\'app con Chrome, Edge o Firefox aggiornati.',
  iscrizione_rifiutata: 'Il browser non è riuscito a iscriversi al servizio delle notifiche: riprova più tardi.',
};
export const FRASI_NOTIFICHE = {
  da_attivare: 'Attivale per sapere subito quando una segnalazione tocca a te.',
  attive: 'Notifiche attive su questo telefono',
  iphone_senza_home: 'Su iPhone le notifiche arrivano solo all\'app aggiunta alla schermata Home: in Safari tocca Condividi, poi «Aggiungi alla schermata Home», e apri l\'app da lì.',
  non_supportate: 'Questo browser non sa ricevere notifiche: apri l\'app con Chrome (Android) o dalla schermata Home (iPhone).',
  negate: 'Le notifiche per questa app sono bloccate nelle impostazioni del telefono: riattivale lì (Impostazioni del sito, Notifiche), poi tocca «Attiva le notifiche».',
  rifiutate: 'Non hai dato il permesso: le notifiche restano spente. Puoi riprovare quando vuoi.',
  senza_rete: 'Senza rete le notifiche non si attivano: riprova dove c\'è campo.',
  non_attive_sul_server: 'Il server non ha ancora le notifiche attive: riprova nei prossimi giorni.',
  server_vecchio: 'Il server non è ancora aggiornato per le notifiche: riprova nei prossimi giorni.',
  iscrizione_rifiutata: 'Il telefono non è riuscito a iscriversi al servizio delle notifiche: riprova più tardi.',
  errore_server: 'Il server non ha registrato le notifiche: riprova più tardi.',
  token_non_valido: 'Il server ha rifiutato l\'attivazione (codice di accesso): chiedi a Francesco.',
};

function salvate() {
  try {
    return JSON.parse(localStorage.getItem(CHIAVE)) || null;
  } catch {
    return null;
  }
}

function salva(valore) {
  try {
    if (valore) localStorage.setItem(CHIAVE, JSON.stringify(valore)); else localStorage.removeItem(CHIAVE);
  } catch {
    // Senza localStorage l'iscrizione resta valida sul server; il pulsante la ripropone.
  }
}

export function eIphone() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function daHome() {
  return navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
}

// Da PC il permesso non sta nelle impostazioni del telefono ma in quelle del
// browser: la frase è un'altra (Designer, 06/12/2026). Il telefono resta com'è.
const FRASE_NEGATE_PC = "Le notifiche per questa app sono bloccate nelle impostazioni del browser: riattivale lì (lucchetto accanto all'indirizzo, Notifiche), poi premi «Attiva le notifiche».";
export function fraseDi(c) {
  if (!daPc()) return FRASI_NOTIFICHE[c];
  if (c === 'negate') return FRASE_NEGATE_PC;
  return FRASI_PC[c] || FRASI_NOTIFICHE[c];
}

// Lo stato del pulsante: una delle chiavi di FRASI_NOTIFICHE (senza chiedere niente).
export function statoNotifiche(operatore) {
  if (eIphone() && !daHome()) return 'iphone_senza_home';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'non_supportate';
  if (Notification.permission === 'denied') return 'negate';
  const s = salvate();
  if (Notification.permission === 'granted' && s && s.operatore === operatore) return 'attive';
  return 'da_attivare';
}

let ultimoEsito = null;

export function sezioneNotifiche(operatore) {
  const stato = statoNotifiche(operatore);
  const pulsante = stato === 'da_attivare' || stato === 'negate'
    ? '<button class="btn btn-secondario" type="button" id="attiva-notifiche">🔔 Attiva le notifiche</button>' : '';
  const frase = stato === 'attive' ? `${fraseDi('attive')} per ${scappaHtml(operatore)}.` : scappaHtml(fraseDi(stato));
  const esito = ultimoEsito && stato !== 'attive'
    ? `<p class="avviso avviso-attenzione" id="notifiche-esito" data-caso="${scappaHtml(ultimoEsito.caso)}">${scappaHtml(ultimoEsito.frase)}</p>` : '';
  return `
    <section class="scheda" id="segn-notifiche" data-stato="${stato}">
      <h2>Notifiche</h2>
      <p class="${stato === 'attive' ? '' : 'tenue'}" id="notifiche-frase">${frase}</p>
      ${esito}
      ${pulsante}
    </section>`;
}

// Una richiesta alla funzione dell'elenco col campo `notifiche`.
async function chiedi(corpo) {
  const i = impostazioniSegnalazioni();
  const risposta = await fetchConScadenza(normalizzaEndpoint(i.endpointElenco), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // Dalla 0.57.0 firmata dal dispositivo registrato: l'iscrizione è della sua persona.
    body: JSON.stringify(await conFirma({ token: i.token, ...corpo }, 'segnalazioni-elenco')),
  }, 30000);
  let dati = null;
  try { dati = await risposta.json(); } catch { dati = null; }
  return { stato: risposta.status, dati };
}

// Un rifiuto dell'identità (dalla 0.57.0): il server lo manda anche con HTTP
// 401, quindi si guarda prima del codice di accesso. Null se non lo è.
function rifiutoDi(r) {
  const esito = r && r.dati && r.dati.esito;
  const frase = rifiutoLettura(esito);
  return frase ? { caso: esito, frase } : null; // senza «(HTTP …)» dalla 0.59.0
}

function caso(c, dettaglio = '') {
  return { caso: c, frase: `${fraseDi(c)}${dettaglio ? ` (${dettaglio})` : ''}` };
}

// Base64url della chiave pubblica → byte, per `applicationServerKey`.
function byteDa(b64url) {
  const b64 = String(b64url).replace(/-/g, '+').replace(/_/g, '/');
  const pieno = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  return Uint8Array.from(atob(pieno), c => c.charCodeAt(0));
}

// Il tocco su «Attiva le notifiche»: permesso, chiave, iscrizione, registrazione.
// Torna { caso, frase }; `caso` 'attive' se tutto è andato.
export async function attivaNotifiche(operatore) {
  ultimoEsito = null;
  const prima = statoNotifiche(operatore);
  if (prima === 'iphone_senza_home' || prima === 'non_supportate') return (ultimoEsito = caso(prima));
  // Il permesso si chiede qui, al tocco, e solo qui.
  const permesso = await Notification.requestPermission();
  if (permesso !== 'granted') return (ultimoEsito = caso(permesso === 'denied' ? 'negate' : 'rifiutate'));
  if (!navigator.onLine) return (ultimoEsito = caso('senza_rete'));
  let chiave;
  try {
    const r = await chiedi({ notifiche: 'chiave' });
    const rifiuto = rifiutoDi(r);
    if (rifiuto) return (ultimoEsito = rifiuto);
    if (r.stato === 401) return (ultimoEsito = caso('token_non_valido', 'HTTP 401'));
    if (!r.dati || r.dati.modalita !== 'notifiche') return (ultimoEsito = caso('server_vecchio'));
    if (r.dati.esito === 'notifiche_non_attive') return (ultimoEsito = caso('non_attive_sul_server'));
    if (r.dati.esito !== 'ok' || !r.dati.chiave) return (ultimoEsito = caso('errore_server', `HTTP ${r.stato}`));
    chiave = r.dati.chiave;
  } catch {
    return (ultimoEsito = caso('senza_rete'));
  }
  let iscrizione;
  try {
    const registrazione = await navigator.serviceWorker.ready;
    iscrizione = await registrazione.pushManager.getSubscription();
    // Un'iscrizione fatta con un'altra chiave (chiavi rigenerate) non vale più.
    const vecchia = iscrizione && iscrizione.options && iscrizione.options.applicationServerKey;
    if (iscrizione && vecchia && btoa(String.fromCharCode(...new Uint8Array(vecchia))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== chiave) {
      await iscrizione.unsubscribe();
      iscrizione = null;
    }
    if (!iscrizione) iscrizione = await registrazione.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: byteDa(chiave) });
  } catch (e) {
    return (ultimoEsito = caso('iscrizione_rifiutata', e && e.message ? e.message.slice(0, 80) : ''));
  }
  try {
    const dispositivo = await idDispositivo();
    const s = salvate();
    // L'iscrizione è legata al nome: cambiato l'operatore del telefono, quella
    // vecchia si toglie, così le notifiche dell'altro non arrivano qui.
    if (s && s.operatore && s.operatore !== operatore) {
      await chiedi({ notifiche: 'togli', operatore: s.operatore, idDispositivo: dispositivo }).catch(() => {});
    }
    const r = await chiedi({ notifiche: 'iscrivi', operatore, idDispositivo: dispositivo, iscrizione: iscrizione.toJSON() });
    const rifiuto = rifiutoDi(r);
    if (rifiuto) return (ultimoEsito = rifiuto);
    if (r.stato === 401) return (ultimoEsito = caso('token_non_valido', 'HTTP 401'));
    if (!r.dati || r.dati.modalita !== 'notifiche') return (ultimoEsito = caso('server_vecchio'));
    if (r.dati.esito === 'notifiche_non_attive') return (ultimoEsito = caso('non_attive_sul_server'));
    if (r.dati.esito !== 'ok') return (ultimoEsito = caso('errore_server', `HTTP ${r.stato}${r.dati.esito ? `, ${r.dati.esito}` : ''}`));
  } catch {
    return (ultimoEsito = caso('senza_rete'));
  }
  salva({ operatore, endpoint: iscrizione.endpoint, il: Date.now() });
  return { caso: 'attive', frase: `${fraseDi('attive')} per ${operatore}.` };
}
