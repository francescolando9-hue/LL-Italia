// Lo storico degli invii riletto dal server (dalla 0.46.0, decisione 1b di
// Francesco del 02/12/2026): «il telefono è una copia comoda, non l'unica».
//
// Quando lo storico di bolle o foto è vuoto, o quando l'operatore tocca
// «Ricarica dal server», il modulo chiede qui gli invii confermati di QUESTO
// dispositivo negli ultimi 60 giorni. La strada è quella delle segnalazioni,
// già configurata sui telefoni: lo stesso indirizzo dell'elenco e lo stesso
// codice di accesso, con un campo in più nel corpo (`storico`). Niente da
// rifare sui telefoni (Francesco, 02/12/2026: «non voglio che Paolo e Rosario
// debbano rifare la procedura»).
//
// La shell non importa il modulo Segnalazioni: è lui che, registrandosi, dice
// qui dove si leggono indirizzo e codice (`registraAccessoServer`). Un'app
// senza quel modulo, o un telefono senza segnalazioni configurate, risponde
// «non configurato» e lo storico resta quello del telefono.
//
// La chiave è l'id del dispositivo, quella che viaggia già in ogni invio. Un
// telefono che perde l'id (dati del sito cancellati, telefono nuovo) ne ha uno
// nuovo, e lo storico di prima non torna: accettato nella specifica, e detto
// nel ritorno della 0.46.0.
import { idDispositivo } from './dispositivo.js';
import { fetchConScadenza } from './coda-invio.js';
import { conFirma, rifiutoLettura } from './accesso.js';
import { nascondiTecnico } from './tecnico.js';

let accesso = () => null;
let scriviCollegamento = () => false;

// Il modulo che sa leggere dal server dichiara come: `() => ({ indirizzo,
// token })`, oppure `null` se il telefono non è configurato. Dalla 0.66.2 dice
// anche come salvare chiave e codice ripresi (core/ripresa.js): `scrivi({
// chiave, token })`, che restituisce true se li ha salvati.
export function registraAccessoServer(funzione, scrivi = () => false) {
  accesso = funzione;
  scriviCollegamento = scrivi;
}

// Salva chiave delle funzioni e codice ripresi col `rinnova` (dalla 0.66.2).
export function salvaCollegamentoServer(nuovo) {
  if (!nuovo || typeof nuovo.chiave !== 'string' || !nuovo.chiave || typeof nuovo.token !== 'string' || !nuovo.token) return false;
  try {
    return scriviCollegamento({ chiave: nuovo.chiave, token: nuovo.token }) === true;
  } catch {
    return false;
  }
}

export function storicoServerDisponibile() {
  const a = accesso();
  return Boolean(a && a.indirizzo && a.token);
}

// Indirizzo e codice per leggere dal server, o null (dalla 0.48.0 li usano
// anche le foto dal server, core/foto-server.js, che servono a due moduli).
export function accessoServer() {
  const a = accesso();
  return a && a.indirizzo && a.token ? { indirizzo: a.indirizzo, token: a.token } : null;
}

// Un errore con la frase per l'operatore e il caso, per i collaudi.
function errore(caso, frase) {
  const e = new Error(frase);
  e.caso = caso;
  return e;
}

// Il comando che accompagna la frase, dove il Designer lo chiede (C19,
// 09/12/2026 08:30): «Apri le impostazioni» quando Segnalazioni non è
// collegato, «Aggiorna l'elenco» per una segnalazione che non si trova più.
// Si mette subito dopo l'elemento della frase, una volta sola.
const COMANDI_CASO = {
  non_configurato: ['#/segnalazioni/impostazioni', 'Apri le impostazioni'],
  segnalazione_sconosciuta: ['#/segnalazioni', 'Aggiorna l\'elenco'],
};
export function mettiComandoCaso(esito, caso) {
  if (!esito || !esito.parentNode) return;
  const vecchio = esito.nextElementSibling;
  if (vecchio && vecchio.classList.contains('comando-caso')) vecchio.remove();
  const c = COMANDI_CASO[caso];
  if (!c) return;
  const a = document.createElement('a');
  a.className = 'btn btn-secondario btn-piccolo comando-caso';
  a.href = c[0];
  a.textContent = c[1];
  esito.after(a);
}

// Le frasi, una per caso (regola di gruppo: un messaggio dice il caso preciso).
export const FRASI_STORICO = {
  non_configurato: 'Segnalazioni non è collegato: lo storico non si rilegge.',
  senza_rete: 'Senza rete lo storico non si rilegge: riprova dove c\'è campo.',
  server_vecchio: 'Lo storico non si rilegge ancora: riprova nei prossimi giorni.',
  rifiutato: 'Lettura dello storico non autorizzata: chiedi a Francesco.',
  errore_server: 'Lo storico non si è letto. Riprova tra poco.',
  risposta_illeggibile: 'Lo storico è arrivato illeggibile: riprova tra poco, e se si ripete avvisa Francesco.',
};

// Gli invii confermati di questo telefono, dal server: `{ righe, giorni }`.
// `tipo` è 'bolle' o 'foto'. Lancia un errore con `caso` e la frase giusta.
export async function leggiInviiDalServer(tipo) {
  const a = accesso();
  if (!a || !a.indirizzo || !a.token) throw errore('non_configurato', FRASI_STORICO.non_configurato);
  if (!navigator.onLine) throw errore('senza_rete', FRASI_STORICO.senza_rete);
  let risposta;
  try {
    risposta = await fetchConScadenza(a.indirizzo, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(await conFirma({ token: a.token, storico: tipo, idDispositivo: await idDispositivo() }, 'segnalazioni-elenco')),
    }, 60000);
  } catch {
    throw errore('senza_rete', FRASI_STORICO.senza_rete);
  }
  let corpo = null;
  try {
    corpo = await risposta.json();
  } catch {
    corpo = null;
  }
  // Un rifiuto dell'identità (dalla 0.57.0) arriva anche con HTTP 401: prima del codice di accesso.
  const identita = !risposta.ok && corpo ? rifiutoLettura(corpo.esito, undefined, corpo.modulo) : '';
  // Senza «(HTTP …)» a video dalla 0.59.0: il caso sta in `e.caso`.
  if (identita) throw errore(corpo.esito, identita);
  // C19: il codice tecnico nel title e in console, non a video (core/tecnico.js).
  if (risposta.status === 401) throw errore('rifiutato', nascondiTecnico(FRASI_STORICO.rifiutato, 'HTTP 401'));
  if (!risposta.ok) throw errore('errore_server', nascondiTecnico(FRASI_STORICO.errore_server, `HTTP ${risposta.status}${corpo && corpo.esito ? `, ${corpo.esito}` : ''}`));
  if (!corpo || typeof corpo !== 'object') throw errore('risposta_illeggibile', FRASI_STORICO.risposta_illeggibile);
  // Le funzioni di prima della 0.46.0 non conoscono `storico` e rispondono
  // con l'elenco delle segnalazioni: lo si riconosce, non lo si scambia per
  // uno storico vuoto.
  if (corpo.modalita !== 'storico') throw errore('server_vecchio', FRASI_STORICO.server_vecchio);
  if (!Array.isArray(corpo.righe)) throw errore('risposta_illeggibile', FRASI_STORICO.risposta_illeggibile);
  return { righe: corpo.righe, giorni: Number(corpo.giorni) || 60 };
}

// La data di arrivo in raccolta (ISO, dal server) in millisecondi: serve da
// `inviatoIl` delle righe ricostruite. Se non si legge, adesso.
export function msDa(iso) {
  const t = Date.parse(String(iso || ''));
  return Number.isFinite(t) ? t : Date.now();
}
