// Il collegamento dei moduli «Giro fatture» e «Da pagare» con la funzione
// `giro-fatture` (dalla 0.71.0; decisioni di Francesco del 17/12/2026 22:1x).
//
// Indirizzo e codice: quelli delle segnalazioni, già sui dispositivi col QR di
// configurazione, con `giro-fatture` al posto di `segnalazioni-elenco` e la
// stessa chiave (`code=`). La richiesta porta la firma del dispositivo.
//
// Niente copie: fornitori e importi vivono solo nella vista; niente IndexedDB,
// localStorage o cache del service worker. Nel localStorage resta solo se i
// moduli si vedono (un sì o un no per persona).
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

// Le frasi: una per caso. Il collaudo dell'app controlla che ogni esito che la
// funzione può dare (si legge funzioni/src/giro-fatture.js) abbia la sua.
export const FRASI = {
  ...Object.fromEntries(DA_ACCESSO.map(c => [c, FRASI_ACCESSO[c]])),
  // Quasi sempre è una pagina rimasta aperta da prima di un aggiornamento.
  payload_incompleto: 'La scelta non è stata registrata: ricarica la pagina e ripeti. Se si ripete, avvisa Francesco.',
  chiave_funzione_rifiutata: 'Il giro delle fatture non è configurato bene: avvisa Francesco.',
  funzione_assente: 'Il giro delle fatture non è ancora attivo: avvisa Francesco.',
  errore_identita: 'Il servizio non riconosce i dispositivi: avvisa Francesco.',
  errore_avvio: 'Il giro delle fatture è fermo: avvisa Francesco.',
  persona_non_attiva: 'La tua persona è disattivata: chiedi a Francesco.',
  dispositivo_non_registrato: 'Per lavorare sul giro serve un dispositivo registrato: registralo dalle impostazioni.',
  modulo_spento: 'Il giro delle fatture è spento per te: chiedi a Francesco.',
  non_autorizza: 'Autorizzare lo può fare solo chi supervisiona il giro.',
  fattura_non_trovata: 'Questa fattura non è nel giro: ricarica l\'elenco.',
  giro_chiuso: 'Il giro è chiuso: la scelta non è stata registrata.',
  codifica_incompleta: 'La codifica non è completa: serve su tutte le righe, prima di autorizzare.',
  // Dalla 0.73.0 (Francesco, 22/12/2026): due conferme separate; ciò che è già codificato non si ricodifica.
  due_conferme: 'Codifica e autorizzazione si confermano una per volta: ricarica la pagina.',
  codifica_bloccata: 'Questa fattura è già codificata: da qui si può solo autorizzare.',
  codifica_non_visibile: 'La codifica di questa fattura non è ancora arrivata dal giro: per ora non si autorizza.',
  codifica_rifiutata: 'Il giro ha rifiutato la codifica di questa fattura: codificala di nuovo, poi autorizza.',
  gia_decisa: 'Questa fattura è già autorizzata: la seconda autorizzazione non è stata scritta.',
  gia_autorizzata: 'Questa fattura è già stata autorizzata fuori dall\'app: non si autorizza di nuovo.',
  codifica_autorizzata: 'Correzione non salvata: la fattura è già autorizzata. Prima va rinviata o non autorizzata.',
  decisione_cambiata: 'Intanto la decisione su questa fattura è cambiata: guardala prima di sceglierne un\'altra.',
  codifica_cambiata: 'La codifica di questa fattura è cambiata: guardala e ripeti la scelta.',
  // Designer, 18/12/2026 16:17: la frase dice il campo che il servizio ha rifiutato. Sulla terna (52007 e il
  // controllo della funzione) quella con fase, attività e lavorazione; sulla fase (UFF, fase generale su un
  // cantiere, Acquisto terreno, Extra e Marketing: 52008, 52009, 52010) quella sulla fase. La terza,
  // `codifica_non_accettata`, è solo dell'app: un rifiuto sulla terna per una riga che ha la sola fase
  // (funzioni di prima della 0.71.0), dove mandare a controllare attività e lavorazione sarebbe sbagliato.
  codifica_non_valida: 'Questa codifica non va: controlla fase, attività e lavorazione.',
  fase_non_valida: 'Questa fase non è accettata per questa commessa.',
  codifica_non_accettata: 'Questa codifica non è accettata: ricontrolla la codifica.',
  commessa_non_valida: 'Commessa non valida.',
  // Designer, 19/12/2026 (n. 55); chi tiene `gruppo.Commesse` è Francesco Lando (Fatture, 19/12/2026 19:04).
  commessa_non_trovata: 'Non salvata. Commessa non presente nell\'elenco: avvisa Francesco Lando, ufficio.',
  riga_non_valida: 'Questa riga non c\'è più: ricarica la fattura.',
  motivo_obbligatorio: 'Scrivi il motivo per cui non la autorizzi.',
  nota_obbligatoria: 'Scrivi una nota per il rinvio.',
  motivo_lungo: 'Il motivo è troppo lungo: al massimo 200 caratteri.',
  nota_lunga: 'La nota è troppo lunga: al massimo 500 caratteri.',
  richiesta_in_corso: 'C\'è già una richiesta in corso: aspetta che il giro la prenda.',
  occupato: FRASE_ELENCO_NON_AGGIORNATO,
  errore_lista: FRASE_ELENCO_NON_AGGIORNATO,
  dato_non_disponibile: FRASE_ELENCO_NON_AGGIORNATO,
  lettura_negata: 'Manca il permesso di leggere il giro delle fatture: avvisa Francesco.',
  scrittura_negata: 'Manca il permesso di scrivere le scelte: avvisa Francesco.',
  database_non_configurato: 'Il collegamento del giro al database non è impostato: avvisa Francesco.',
  tabella_non_trovata: 'Il giro delle fatture non si trova nel database: avvisa Francesco.',
  scrittura_rifiutata: 'Il database ha rifiutato la scelta, che non è stata registrata: avvisa Francesco.',
  copia_assente: 'Per questa fattura la copia leggibile non c\'è ancora.',
  copia_non_trovata: 'La copia leggibile non si trova più: avvisa Francesco.',
  copia_troppo_grande: 'La copia leggibile è troppo grande per mostrarla qui.',
  copia_non_pdf: 'La copia leggibile non è un PDF.',
  copia_accesso_negato: 'Manca il permesso di leggere le copie leggibili: avvisa Francesco.',
  errore_copia: 'La copia leggibile non si legge: riprova tra poco.',
  inatteso: 'Risposta inattesa dal servizio: riprova tra poco, e se si ripete avvisa Francesco.',
};
export const DA_RIPROVARE = ['rete', 'scaduta', 'non_raggiungibile', 'occupato', 'errore_lista', 'nonce_ripetuto', 'dato_non_disponibile'];

export function fraseDi(errore) {
  const caso = errore && Object.prototype.hasOwnProperty.call(FRASI, errore.caso) ? errore.caso : 'inatteso';
  const fatti = [
    caso,
    errore && errore.stato ? `HTTP ${errore.stato}` : '',
    errore && errore.campo ? `campo ${errore.campo}` : '',
  ].filter(Boolean).join(', ');
  return caso === 'rete' ? FRASI[caso] : nascondiTecnico(FRASI[caso], fatti);
}

function errore(caso, extra = {}) {
  const e = new Error(caso);
  e.caso = caso;
  Object.assign(e, extra);
  return e;
}

export function indirizzoGiro() {
  const a = accessoServer();
  if (!a) return null;
  let url;
  try {
    url = new URL(a.indirizzo);
  } catch {
    return null;
  }
  if (!/\/segnalazioni-elenco\/?$/.test(url.pathname)) return null;
  url.pathname = url.pathname.replace(/segnalazioni-elenco\/?$/, 'giro-fatture');
  return { indirizzo: url.toString(), token: a.token };
}

// Una chiamata firmata. Con `binario` (azione `copia`) torna il PDF come Blob.
export async function chiama(azione, parametri = {}, { binario = false } = {}) {
  return invia(await prepara(azione, parametri), { binario });
}

// La richiesta firmata, pronta da mandare: serve alla scelta in attesa con «Annulla», che
// se si chiude o si lascia la pagina deve partire subito, senza aspettare la firma.
export async function prepara(azione, parametri = {}) {
  if (!chiaveSupportata()) throw errore('chiave_non_supportata');
  if (!indirizzoGiro()) throw errore('non_configurato');
  const { indirizzo, token } = indirizzoGiro();
  const chiave = await chiaveTelefono();
  if (!chiave) throw errore('telefono_sconosciuto');
  const corpo = {
    token, azione, impronta: chiave.impronta, istante: Date.now(), nonce: nuovoNonce(), parametri: comeDalServer(parametri),
  };
  corpo.firma = await firmaConTelefono(testoDaFirmare(corpo));
  return { indirizzo, corpo: JSON.stringify(corpo) };
}

// Manda una richiesta preparata. Con `keepalive` la richiesta sopravvive alla pagina che si chiude;
// la chiamata a fetch parte subito, prima di qualunque attesa.
export async function invia({ indirizzo, corpo }, { binario = false, keepalive = false } = {}) {
  if (navigator.onLine === false) throw errore('rete');
  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), SCADENZA_MS);
  let r;
  try {
    r = await fetchFunzioni(indirizzo, {
      // Con `keepalive` il tipo è text/plain: una richiesta «semplice», senza il controllo
      // preliminare (preflight) verso l'altra origine, che a pagina chiusa non si fa. La
      // funzione legge il corpo come JSON comunque (corpoJson, request.json()).
      method: 'POST', headers: { 'Content-Type': keepalive ? 'text/plain;charset=UTF-8' : 'application/json' }, body: corpo, cache: 'no-store', signal: controllo.signal, keepalive,
    });
    if (binario && r.ok && /^application\/pdf\b/i.test(r.headers.get('content-type') || '')) return await r.blob();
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
    throw errore(caso, { stato: r.status, campo: dati && dati.campo });
  }
  return dati;
}

export const nuovoId = () => crypto.randomUUID();

// --- Il conteggio per la barra e la Home, comune ai due moduli -------------------------
// Una lettura sola (`conta`) dà il giro e il «Da pagare»; si rilegge all'apertura,
// al ritorno in primo piano e ogni 5 minuti, e solo per chi ha uno dei due moduli.
let conta = { quando: 0, giro: null, daPagare: null, tabelle: true };
let contaInCorso = null;
const ascoltatori = new Set();
export const ascoltaConta = f => { ascoltatori.add(f); return () => ascoltatori.delete(f); };
export const contaAttuale = () => conta;
// Il numero del giro cambia subito, insieme al riepilogo della pagina (Designer, 18/12/2026):
// la barra rilegge con lo stesso evento della lettura dal server.
export function aggiornaDaFare(idGiro, daFare) {
  if (!conta.giro || conta.giro.id !== idGiro || conta.giro.daFare === daFare) return;
  conta = { ...conta, giro: { ...conta.giro, daFare } };
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('llitalia:elenco'));
}
export function rileggiConta(haModuli) {
  if (!haModuli()) return Promise.resolve(null);
  if (!contaInCorso) {
    contaInCorso = chiama('conta').then(d => {
      conta = { quando: Date.now(), giro: d.giro || null, daPagare: Number.isFinite(d.daPagare) ? d.daPagare : null, tabelle: d.tabelle !== false };
      ascoltatori.forEach(f => { try { f(conta); } catch { /* la vista non c'è più */ } });
      // La barra rilegge i numeri (lo stesso evento di Segnalazioni e SAL).
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('llitalia:elenco'));
      return d;
    }).catch(() => null).finally(() => { contaInCorso = null; });
  }
  return contaInCorso;
}

// --- Parole comuni -------------------------------------------------------------------
// Il punto delle migliaia anche a quattro cifre (Designer, 18/12/2026: la regola dell'app, come nel SAL).
const EURO = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const GIORNO = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric' });
const ORA = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const euro = n => (Number.isFinite(Number(n)) && n !== null && n !== '' ? EURO.format(Number(n)) : '—');
// I giorni senza ora (AAAA-MM-GG) si leggono come giorni, non come istanti in UTC.
export const giornoIt = s => {
  if (!s) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return Number.isFinite(Date.parse(s)) ? GIORNO.format(new Date(s)) : '';
};
const GIORNO_ISO = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
// Il giorno AAAA-MM-GG, per confrontare e ordinare: lo stesso che `giornoIt` scrive a video. Senza data, ''.
export const giornoScadenza = s => {
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return Number.isFinite(Date.parse(s)) ? GIORNO_ISO.format(new Date(s)) : '';
};
export const oraIt = s => (Number.isFinite(Date.parse(s)) ? ORA.format(new Date(s)).replace(',', ' alle') : '');
