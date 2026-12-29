// Il collegamento del modulo Stato fatture con la funzione `stato-fatture`
// (dalla 0.50.0, specifica 0.50.0 §3 e §4).
//
// Indirizzo e codice: quelli delle segnalazioni, già sui telefoni col QR di
// configurazione (regola della 0.46.0: il QR resta uno, non si rifà niente).
// La shell li dà con `accessoServer()`; l'indirizzo della funzione è quello
// dell'elenco con `stato-fatture` al posto di `segnalazioni-elenco`, con la
// stessa chiave (`code=`).
//
// Niente copie dei risultati (§4): nessuna risposta va in IndexedDB, in
// localStorage o nella cache del service worker (che le richieste POST non le
// tocca, e quelle verso `stato-fatture` le lascia andare comunque in rete).
// Sul telefono resta solo lo STATO dell'accesso (abilitato, amministratore),
// per sapere se mostrare il modulo in home: non è un dato della lista, e il
// server lo ricontrolla a ogni richiesta.
import { accessoServer } from '../../core/storico-server.js';
import { fetchFunzioni } from '../../core/ripresa.js';
import { chiaveTelefono, firmaConTelefono, chiaveSupportata, inBase64Url } from '../../core/chiave-telefono.js';
import { testoDaFirmare } from './firma.js';
import { nascondiTecnico, FRASE_ELENCO_NON_AGGIORNATO } from '../../core/tecnico.js';
import { aDavanti } from '../../core/parole.js';
import { codiceValido } from '../../core/cantieri.js';
import { scappaHtml } from '../../core/impostazioni.js';

const CHIAVE_STATO = 'llitalia.statoFatture';
const SCADENZA_MS = 20000;

// --- Stato dell'accesso, sul telefono ------------------------------------------
export function statoLocale() {
  try {
    return JSON.parse(localStorage.getItem(CHIAVE_STATO)) || null;
  } catch {
    return null;
  }
}

export function salvaStatoLocale(modifiche) {
  const dati = { ...(statoLocale() || {}), ...modifiche, controllatoIl: new Date().toISOString() };
  try {
    localStorage.setItem(CHIAVE_STATO, JSON.stringify(dati));
  } catch { /* memoria piena: si ricontrolla la volta dopo */ }
  return dati;
}

// --- I collegamenti alla scheda di una fattura --------------------------------------
// La chiave della fattura contiene la partita IVA e non va mai nell'indirizzo (collaudo 53). Un collegamento che si
// apre anche in un'altra scheda del browser ha però bisogno di un indirizzo suo: porta un numero casuale, il
// biglietto, e a quale fattura corrisponde lo sa solo l'app aperta. Una scheda nuova lo chiede a quelle già aperte.
// Il biglietto vive in memoria; quello usato resta nel sessionStorage, dove la chiave aperta sta già, così «indietro»
// e la ricarica ritrovano la fattura. Un biglietto che nessuno conosce porta all'elenco.
const ROTTA_SCHEDA = '#/stato-fatture/scheda';
const CHIAVE_BIGLIETTI = 'llitalia.stato-fatture.biglietti';
const BIGLIETTI_USATI = 30;
const RISPOSTA_MS = 400;
const biglietti = new Map(); // biglietto → { chiave, ricerca, lista }
const perChiave = new Map(); // «ricerca|chiave» → biglietto: la stessa riga ridisegnata tiene il suo
const canale = typeof BroadcastChannel === 'function' ? new BroadcastChannel('llitalia.stato-fatture.biglietti') : null;

// `ricerca`: la scheda si apre sotto «Cerca le fatture», non sotto «Girate». `lista`: i risultati da tenere nella barra.
export function hrefScheda(chiave, { ricerca = true, lista = null } = {}) {
  const voce = `${ricerca}|${chiave}`;
  let id = perChiave.get(voce);
  if (!id) {
    id = crypto.randomUUID();
    perChiave.set(voce, id);
  }
  biglietti.set(id, { chiave, ricerca, lista });
  return `${ROTTA_SCHEDA}?f=${id}`;
}

const usati = () => {
  try { return JSON.parse(sessionStorage.getItem(CHIAVE_BIGLIETTI) || '[]').filter(x => x && x.id && x.chiave); } catch { return []; }
};
export function usaBiglietto(id, { chiave, ricerca }) {
  try {
    sessionStorage.setItem(CHIAVE_BIGLIETTI, JSON.stringify([{ id, chiave, ricerca }, ...usati().filter(x => x.id !== id)].slice(0, BIGLIETTI_USATI)));
  } catch { /* niente sessionStorage: dopo una ricarica si torna all'elenco */ }
}
const conosciuto = id => biglietti.get(id) || usati().find(x => x.id === id) || null;

if (canale) {
  canale.addEventListener('message', ev => {
    const d = ev.data || {};
    if (d.tipo !== 'chiedo') return;
    const b = conosciuto(d.id);
    if (b) canale.postMessage({ tipo: 'rispondo', id: d.id, chiave: b.chiave, ricerca: b.ricerca });
  });
}

// La fattura del biglietto: { chiave, ricerca, lista } o null.
export async function risolviBiglietto(id) {
  const mio = conosciuto(id);
  if (mio || !canale) return mio;
  return new Promise(fatto => {
    let timer = 0;
    const ascolta = ev => {
      const d = ev.data || {};
      if (d.tipo !== 'rispondo' || d.id !== id || typeof d.chiave !== 'string') return;
      chiudi({ chiave: d.chiave, ricerca: d.ricerca === true, lista: null });
    };
    function chiudi(esito) {
      clearTimeout(timer);
      canale.removeEventListener('message', ascolta);
      fatto(esito);
    }
    timer = setTimeout(() => chiudi(null), RISPOSTA_MS);
    canale.addEventListener('message', ascolta);
    canale.postMessage({ tipo: 'chiedo', id });
  });
}

// Il clic semplice, che l'app può prendere per sé; con Ctrl, Maiusc o il tasto centrale il browser apre un'altra scheda.
export const clicSemplice = ev => ev.button === 0 && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && !ev.altKey;

// Le commesse di una fattura («BRU, MNG»): ogni codice che l'app conosce porta allo Stato fatture del cantiere.
export function commesseCollegate(testo, classe) {
  return String(testo || '').split(/([A-Za-z0-9.]+)/).map(x => (codiceValido(x)
    ? `<a class="${classe}" href="#/stato-fatture?cantiere=${encodeURIComponent(x)}">${scappaHtml(x)}</a>` : scappaHtml(x))).join('');
}

// --- Le scelte del filtro «Stato» (dalla 0.58.1), in quest'ordine, dopo
// «Tutti gli stati». Francesco, 08/12/2026: «Non avevamo deciso di avere da
// pagare, pagato, autorizzato ma non pagato e scaduto? […] se vogliamo tenere
// anche le note di credito, va bene»; col riquadro «Quattro più note credito».
// «Scaduta» comprende anche «Scaduta, autorizzata»: lo fa il server, in OR.
// Le fatture con gli altri valori della lista si vedono con «Tutti gli stati».
// Il server manda le sue (`stati`); il menù tiene solo queste, nel loro
// ordine, anche se un server non aggiornato manda la lista intera.
export const STATI_FILTRO = ['Da pagare', 'Autorizzata, ancora da pagare', 'Scaduta', 'Pagata', 'Nota di credito'];
export function statiDelMenu(info) {
  const dalServer = Array.isArray(info && info.stati) ? info.stati : [];
  return STATI_FILTRO.filter(s => dalServer.includes(s));
}

// --- Le frasi: una per caso (regola «un messaggio d'errore dice il caso
// preciso»). Il collaudo 42 controlla che ogni esito che la funzione può dare
// abbia la sua.
export const FRASI = {
  rete: 'Nessuna rete: riprova quando c\'è campo.',
  non_configurato: 'L\'app non è ancora collegata su questo telefono: chiedi a Francesco il QR per collegarlo.',
  chiave_non_supportata: 'Questo browser non può registrare il telefono: apri l\'app con Chrome o Safari aggiornati.',
  scaduta: 'Il servizio non ha risposto in tempo. Riprova tra poco.',
  non_raggiungibile: 'Il servizio non si raggiunge. Riprova tra poco.',
  token_non_valido: 'Telefono non autorizzato: chiedi a Francesco il QR per collegarlo.',
  telefono_sconosciuto: 'Telefono non riconosciuto: chiedi l\'accesso.',
  non_abilitato: 'Questo telefono non è abilitato allo Stato fatture: chiedi l\'accesso.',
  istante_fuori_finestra: 'L\'ora del telefono è sbagliata: correggila nelle impostazioni del telefono e riprova.',
  firma_non_valida: 'Telefono non riconosciuto dal servizio: chiedi di nuovo l\'accesso.',
  nonce_ripetuto: 'Richiesta mandata due volte: riprova.',
  // Dalla 0.57.0 i nonce stanno in tabella: la loro scrittura può non riuscire.
  errore_nonce: 'Il servizio non ha potuto controllare la richiesta. Riprova tra poco.',
  impronta_diversa: 'La registrazione del telefono non corrisponde: chiedi di nuovo l\'accesso.',
  chiave_non_valida: 'Registrazione non valida: chiedi di nuovo l\'accesso.',
  non_amministratore: 'Solo Francesco può abilitare e revocare i telefoni.',
  codice_diverso: 'Il codice non è quello della richiesta: fai mostrare di nuovo il QR a quel telefono.',
  non_in_attesa: 'Quel telefono non ha una richiesta in attesa: deve chiedere di nuovo l\'accesso.',
  amministratore_non_revocabile: 'Il telefono di Francesco non si revoca da qui.',
  filtro_mancante: 'Scegli almeno un cantiere, uno stato o un fornitore.',
  fornitore_corto: 'Per il fornitore scrivi almeno 3 lettere.',
  // Dalla 0.58.1 il filtro Stato ha solo le scelte del menù (STATI_FILTRO).
  stato_non_filtrabile: 'Questo stato non si sceglie più nel filtro: scegli uno stato del menù, o «Tutti gli stati».',
  // Dalla 0.58.0 il fornitore si cerca da qualsiasi parte del nome: il server
  // dice se non ne trova nessuno o ne trova troppi, col testo cercato.
  fornitore_nessuno: 'Nessun fornitore con «{cercato}».',
  fornitore_troppi: 'Troppi fornitori con «{cercato}»: scrivi qualche lettera in più.',
  lista_campi_mancanti: 'L\'elenco delle fatture è cambiato e non si legge più: avvisa Francesco.',
  lista_soglia: 'La ricerca tocca troppe fatture insieme: aggiungi un cantiere o un fornitore.',
  lista_non_trovata: 'L\'elenco delle fatture non si trova: avvisa Francesco.',
  lista_elenco_fornitori: 'L\'elenco dei fornitori non si legge: avvisa Francesco.',
  lista_accesso_negato: 'Manca il permesso di leggere l\'elenco delle fatture: avvisa Francesco.',
  errore_lista: FRASE_ELENCO_NON_AGGIORNATO,
  chiave_funzione_rifiutata: 'Lo Stato fatture non è configurato bene: avvisa Francesco.',
  funzione_assente: 'Lo Stato fatture non è ancora attivo: avvisa Francesco.',
  codice_da_scrivere: 'Scrivi il codice di 6 caratteri che vedi sotto il QR, sullo schermo di chi ha chiesto.',
  database_bloccato: 'L\'app è aperta anche in un\'altra scheda o finestra con una versione vecchia: chiudila e riprova.',
  errore_telefoni: 'Il servizio non legge i telefoni registrati. Riprova tra poco.',
  payload_incompleto: 'Richiesta incompleta: avvisa Francesco.',
  errore_avvio: 'Lo Stato fatture è fermo: avvisa Francesco.',
  // Dalla 0.60.0, la validazione delle fatture (frasi proposte al Designer
  // l'08/12/2026 14:56, da confermare).
  non_girata: 'Questa fattura non è girata a te.',
  validazione_spenta: 'La validazione delle fatture è spenta per te: chiedi a Francesco.',
  persona_non_attiva: 'La tua persona non è attiva: chiedi a Francesco.',
  dispositivo_non_registrato: 'Questo dispositivo non è registrato a una persona: registralo dalle impostazioni.',
  persona_sconosciuta: 'Questa persona non si trova: aggiorna l\'elenco.',
  persona_disattivata: '{persona} non è attiva: scegli un\'altra persona.',
  persona_senza_validazione: '{persona} non ha la validazione delle fatture: scegli un\'altra persona.',
  gia_girata: 'Già girata {a} {persona} il {giratoIl}.',
  fattura_non_trovata: 'Questa fattura non è più nell\'elenco: aggiorna l\'elenco.',
  esito_mancante: 'Scegli Va bene, Da rivedere o Non va bene.',
  nota_lunga: 'La nota è troppo lunga: al massimo 500 caratteri.',
  // R60 (prova a occhi nuovi, 2° giro): «Non va bene» chiede il perché. Testo
  // proposto, da confermare col Designer.
  nota_mancante: 'Scrivi nella nota cosa non va.',
  validazione_non_configurata: 'La validazione delle fatture non è ancora attiva: avvisa Francesco.',
  validazioni_non_trovata: 'L\'elenco delle validazioni non si trova: avvisa Francesco.',
  validazioni_accesso_negato: 'Manca il permesso di leggere le validazioni: avvisa Francesco.',
  validazioni_scrittura_negata: 'Manca il permesso di salvare le validazioni: avvisa Francesco.',
  validazioni_campi_mancanti: 'L\'elenco delle validazioni è cambiato e non si legge più: avvisa Francesco.',
  validazioni_soglia: 'L\'elenco delle validazioni è troppo grande: avvisa Francesco.',
  errore_validazioni: 'Validazioni non aggiornate. Riprova tra poco.',
  // La copia della fattura in pagina (decisione di Francesco del 08/12/2026 15:31).
  // Frasi del Designer (ritorno del 08/12/2026 15:45), da portare a Francesco.
  // Per chi valida, «troppo pesante» e «non PDF» finiscono con «avvisa
  // Francesco» (FRASI_COPIA_CHI_VALIDA in validazione.js): la pagina nuova
  // porterebbe dritto a SharePoint, dove chi valida non ha il permesso.
  copia_assente: 'Questa fattura non ha la copia in PDF.',
  copia_non_trovata: 'La copia della fattura non si trova: avvisa Francesco.',
  copia_troppo_grande: 'La fattura è troppo pesante per vederla qui: aprila in una pagina nuova.',
  copia_non_pdf: 'La copia non è un PDF: aprila in una pagina nuova.',
  copia_accesso_negato: 'Non puoi vedere questa fattura: avvisa Francesco.',
  errore_copia: 'La fattura non si carica: aprila in una pagina nuova.',
  // Per chi valida, quando il salvataggio non va (testo del Designer approvato
  // da Francesco l'08/12/2026 15:29): una frase sola al posto delle validazioni_*.
  validazione_non_salvata: 'La validazione non si è salvata: avvisa Francesco.',
  inatteso: 'Risposta inattesa dal servizio: riprova tra poco, e se si ripete avvisa Francesco.',
};

export function fraseDi(errore) {
  const caso = errore && errore.caso in FRASI ? errore.caso : 'inatteso';
  const tecnico = [errore && errore.caso, errore && errore.stato ? `HTTP ${errore.stato}` : '', errore && errore.campo ? `campo ${errore.campo}` : '']
    .filter(Boolean).join(', ');
  // Il testo cercato dentro la frase (fornitore_nessuno, fornitore_troppi);
  // quanti nomi ha trovato il server, fra i fatti tecnici.
  // Dalla 0.60.0 anche la persona e il giorno del giro (`gia_girata`).
  const giorno = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : '');
  const testo = FRASI[caso].replace('{cercato}', () => String((errore && errore.cercato) || '').slice(0, 60))
    // «ad» davanti a un nome in «a» (core/parole.js), prima del nome.
    .replace('{a}', () => aDavanti(String((errore && errore.persona) || '')))
    .replace('{persona}', () => String((errore && errore.persona) || 'Questa persona').slice(0, 80))
    .replace('{giratoIl}', () => giorno(errore && errore.giratoIl) || 'un giorno precedente');
  const fatti = [tecnico, errore && errore.quanti ? `${errore.quanti} nomi` : ''].filter(Boolean).join(', ');
  // Nessun fornitore è un risultato vuoto, non un errore: niente motivo tecnico
  // (proposta del Designer del 07/12/2026).
  // C19: il codice tecnico nel title e in console, non a video (core/tecnico.js).
  return caso === 'rete' || caso === 'fornitore_nessuno' ? testo : nascondiTecnico(testo, fatti);
}

// Dalla 0.60.0, per le viste della validazione: la sola frase del caso, senza
// il motivo tecnico a video (regola della 0.59.0: «caso preciso, niente codice
// a vista»). Il codice resta nell'elemento come attributo (`data-caso`).
export function fraseCorta(errore) {
  return fraseDi({ ...errore, caso: errore && errore.caso, stato: 0, campo: '', quanti: 0, cercato: errore && errore.cercato, persona: errore && errore.persona, giratoIl: errore && errore.giratoIl })
    .replace(/ \([a-z_]+\)$/, '');
}

// Come si mostra la frase: «Troppi fornitori» chiede una cosa da fare (giallo,
// come la rete); «Nessun fornitore» è un risultato vuoto (tenue, come
// «Nessuna richiesta.»); il resto è un errore.
export function tipoAvviso(caso) {
  if (caso === 'fornitore_nessuno') return 'tenue';
  return caso === 'rete' || caso === 'fornitore_troppi' ? 'attenzione' : 'errore';
}

function errore(caso, extra = {}) {
  const e = new Error(caso);
  e.caso = caso;
  Object.assign(e, extra);
  return e;
}

// --- Indirizzo -------------------------------------------------------------------
export function indirizzoStatoFatture() {
  const a = accessoServer();
  if (!a) return null;
  let url;
  try {
    url = new URL(a.indirizzo);
  } catch {
    return null;
  }
  if (!/\/segnalazioni-elenco\/?$/.test(url.pathname)) return null;
  url.pathname = url.pathname.replace(/segnalazioni-elenco\/?$/, 'stato-fatture');
  return { indirizzo: url.toString(), token: a.token };
}

export function disponibile() {
  if (!chiaveSupportata()) return 'chiave_non_supportata';
  if (!indirizzoStatoFatture()) return 'non_configurato';
  return '';
}

// --- La richiesta firmata -----------------------------------------------------------
// `binario` (dalla 0.60.0, azione `copia`): la risposta buona è un PDF e torna
// come Blob, da mostrare e non da salvare; gli errori restano JSON.
export async function chiama(azione, parametri = {}, { conChiavePubblica = false, binario = false } = {}) {
  const manca = disponibile();
  if (manca) throw errore(manca);
  if (navigator.onLine === false) throw errore('rete');
  const { indirizzo, token } = indirizzoStatoFatture();
  const chiave = await chiaveTelefono({ crea: azione === 'chiedi' });
  if (!chiave) throw errore('telefono_sconosciuto');
  const corpo = {
    token, azione, impronta: chiave.impronta, istante: Date.now(), nonce: inBase64Url(crypto.getRandomValues(new Uint8Array(18))), parametri,
  };
  corpo.firma = await firmaConTelefono(testoDaFirmare(corpo));
  if (conChiavePubblica || azione === 'chiedi') corpo.chiavePubblica = chiave.spki;
  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), SCADENZA_MS);
  let r;
  try {
    r = await fetchFunzioni(indirizzo, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      cache: 'no-store',
      signal: controllo.signal,
    });
  } catch (e) {
    // Senza risposta: «serve la connessione» solo se il telefono sa di essere
    // senza rete; altrimenti il server non si raggiunge (dalla 0.58.0, come
    // `accesso` dalla 0.57.0: seguito del ritorno 0.57.0, §7).
    if (e && e.name === 'AbortError') throw errore('scaduta');
    throw errore(navigator.onLine === false ? 'rete' : 'non_raggiungibile');
  } finally {
    clearTimeout(timer);
  }
  if (binario && r.ok && /^application\/pdf\b/i.test(r.headers.get('content-type') || '')) return r.blob();
  let dati = null;
  try {
    dati = await r.json();
  } catch {
    dati = null;
  }
  // Un 401 o un 404 senza JSON non viene dalla funzione ma da Azure davanti a
  // lei: la chiave `?code=` rifiutata, o la funzione non pubblicata.
  if (!dati && r.status === 401) throw errore('chiave_funzione_rifiutata', { stato: r.status });
  if (!dati && r.status === 404) throw errore('funzione_assente', { stato: r.status });
  if (!r.ok || !dati || (dati.esito !== 'ok' && dati.esito !== 'in_attesa' && !String(dati.esito || '').startsWith('gia_'))) {
    throw errore(dati && dati.esito ? dati.esito : 'inatteso', {
      stato: r.status, campo: dati && dati.campo, cercato: dati && dati.cercato, quanti: dati && dati.quanti, persona: dati && dati.persona, giratoIl: dati && dati.giratoIl,
    });
  }
  return dati;
}

// Ricontrolla l'accesso sul server e aggiorna lo stato sul telefono.
// Restituisce lo stato aggiornato, o lancia l'errore.
export async function aggiornaStato() {
  try {
    const s = await chiama('stato');
    return { ...salvaStatoLocale({ chiesto: true, abilitato: s.abilitato, amministratore: s.amministratore, partizione: s.partizione }), risposta: s };
  } catch (e) {
    // Un telefono che il server non conosce, o non riconosce, non è abilitato.
    if (['telefono_sconosciuto', 'non_abilitato', 'firma_non_valida'].includes(e.caso)) {
      salvaStatoLocale({ abilitato: false, amministratore: false, partizione: '' });
    }
    throw e;
  }
}
