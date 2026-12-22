// L'identità del dispositivo, lato app (dalla 0.57.0, specifica «identità per
// dispositivo e gestionale», §2, §4 e §5).
//
// Decisione di Francesco del 07/12/2026: «la gente la prima volta registra il
// dispositivo creando una qualche chiave. Questo abbinamento persona telefono
// garantisce l'identità della persona e da lì tutto a cascata.»
//
// Cosa c'è qui (la parte senza grafica):
//   - lo STATO dell'accesso sul dispositivo, `llitalia.accesso` in localStorage,
//     sul modello di `llitalia.statoFatture`: registrato?, persona, moduli,
//     ruoli. Non è un permesso: il server ricontrolla a ogni richiesta firmata;
//     serve all'app per sapere cosa mostrare;
//   - `chiamaAccesso(azione, parametri)`: la richiesta firmata (`llitalia-1`)
//     alla funzione `accesso` (stesso indirizzo e codice delle segnalazioni, con
//     `accesso` al posto di `segnalazioni-elenco`);
//   - il RICONTROLLO all'apertura, al ritorno in primo piano e ogni 2 minuti
//     a app aperta (dalla 0.62.1; fino alla 0.62.0 solo all'avvio, al
//     massimo ogni 5 minuti, §5), solo su un
//     dispositivo che ha una chiave (ha chiesto la registrazione o lo Stato
//     fatture): chi non ha mai chiesto niente non tocca la rete;
//   - `moduloAcceso(id)`: su un dispositivo NON registrato risponde sempre sì,
//     cioè come prima della 0.57.0 («Come oggi fino a un tuo ok», Francesco);
//   - `conFirma(corpo, azione)`: la firma del dispositivo dentro un invio
//     (`firmaDispositivo`), solo se registrato. Senza registrazione il corpo
//     parte com'è, come prima.
//
// Sta nella shell e non in un modulo perché è di tutti i moduli: l'autore, i
// moduli visibili e la firma degli invii vengono da qui.
import { accessoServer } from './storico-server.js';
import { chiaveTelefono, chiaveSupportata, firmaConTelefono } from './chiave-telefono.js';
import { firmaRichiesta, testoDaFirmare, nuovoNonce, comeDalServer } from './firma.js';
import { nascondiTecnico } from './tecnico.js';
import { fetchFunzioni } from './ripresa.js';
import { ambienteDispositivo } from './ambiente.js';

const CHIAVE_STATO = 'llitalia.accesso';
// Lo stato dello Stato fatture della 0.50.0: un dispositivo che l'aveva chiesto
// ha già una chiave, e dalla 0.57.0 è nella tabella dei dispositivi.
const CHIAVE_STATO_FATTURE = 'llitalia.statoFatture';
// Ogni quanto si rilegge mentre l'app è aperta e visibile (dalla 0.62.1:
// prima era il limite dell'avvio, vedi avviaRicontrolliAccesso).
export const RICONTROLLO_MS = 2 * 60 * 1000;
const SCADENZA_MS = 20000;

// --- Stato sul dispositivo ----------------------------------------------------------
export function statoAccesso() {
  try {
    const s = JSON.parse(localStorage.getItem(CHIAVE_STATO));
    return s && typeof s === 'object' ? s : null;
  } catch {
    return null;
  }
}

export function salvaStatoAccesso(modifiche) {
  // `controllatoIl: ''` nelle modifiche chiede un ricontrollo al prossimo avvio.
  const dati = { ...(statoAccesso() || {}), controllatoIl: new Date().toISOString(), ...modifiche };
  try {
    localStorage.setItem(CHIAVE_STATO, JSON.stringify(dati));
  } catch { /* memoria piena: si ricontrolla la volta dopo */ }
  return dati;
}

// Registrato = abilitato e con una persona attiva assegnata (lo dice il server).
export function registrato() {
  const s = statoAccesso();
  return Boolean(s && s.registrato === true && s.persona && s.persona.firma);
}

// La persona del dispositivo registrato: { id, nome, ufficio, tipo, firma }, o null.
export function personaDelDispositivo() {
  return registrato() ? statoAccesso().persona : null;
}

export function haRuolo(ruolo) {
  const s = statoAccesso();
  return registrato() && Array.isArray(s.ruoli) && s.ruoli.includes(ruolo);
}

// Un modulo è acceso se la persona ce l'ha; su un dispositivo non registrato
// sempre (come prima della 0.57.0: lo accende o spegne la configurazione).
export function moduloAcceso(id) {
  if (!registrato()) return true;
  const s = statoAccesso();
  return Array.isArray(s.moduli) && s.moduli.includes(id);
}

// Dalla 0.63.0: la persona supervisiona questo modulo? Lo dice il server.
export function supervisiona(modulo) {
  const s = statoAccesso();
  return registrato() && Array.isArray(s.supervisiona) && s.supervisiona.includes(modulo);
}

// Il livello della persona nel modulo ('vede', 'lavora', 'supervisiona'), o ''.
export function livelloNelModulo(modulo) {
  const s = statoAccesso();
  return registrato() && s.livelli && typeof s.livelli === 'object' ? String(s.livelli[modulo] || '') : '';
}

// Chi è «esterno» (dalla 0.73.0, ritocchi della terza prova, n. 44 e 73): una persona registrata che
// non riceve i to do e non amministra. Il gestionale non ha un campo «esterno»: la casella «Riceve i
// to do» (`ruoli` contiene `todo`) è quella che separa chi lavora con Planner, cioè l'ufficio, da
// chi no (operai, idraulici). Un dispositivo non registrato non è esterno: non si sa chi sia.
export function esterno() {
  const s = statoAccesso();
  return registrato() && !haRuolo('todo') && !(s && s.amministra === true);
}

export function amministra() {
  const s = statoAccesso();
  return Boolean(s && s.amministra === true);
}

// «Solo dispositivi registrati» è acceso? Lo dice il server (`stato`), oppure
// un invio rifiutato con `solo_registrati`. Il secondo caso scade: un
// dispositivo che non ha mai chiesto la registrazione non ha una chiave e non
// ricontrolla, e senza scadenza resterebbe chiuso sulla registrazione anche
// dopo che Francesco ha spento l'interruttore. Se è ancora acceso, il prossimo
// invio rifiutato lo riaccende.
export const VALIDITA_RIFIUTO_SOLO_REGISTRATI_MS = 10 * 60 * 1000;
export function soloRegistratiAcceso(adesso = Date.now()) {
  const s = statoAccesso();
  if (!s || s.soloRegistrati !== true) return false;
  if (!s.soloDaRifiuto) return true;
  const quando = Date.parse(s.soloDaRifiuto);
  return Number.isFinite(quando) && adesso - quando < VALIDITA_RIFIUTO_SOLO_REGISTRATI_MS;
}

// --- Le frasi: una per caso (regola «un messaggio d'errore dice il caso
// preciso»). Il collaudo 49 controlla che ogni esito che la funzione `accesso`
// può dare abbia la sua.
export const FRASI_ACCESSO = {
  rete: 'Nessuna rete: riprova quando c\'è campo.',
  non_configurato: 'L\'app non è ancora collegata su questo dispositivo: chiedi a Francesco il QR per collegarlo.',
  // Da PC (rilievo 7, Designer 09/12 10:09): si parla del link, non del QR (R8).
  non_configurato_pc: 'L\'app non è ancora collegata su questo PC: chiedi a Francesco il link d\'invito.',
  chiave_non_supportata: 'Questo browser non può registrare il dispositivo: apri l\'app con Chrome o Safari aggiornati.',
  scaduta: 'Il servizio non ha risposto in tempo. Riprova tra poco.',
  non_raggiungibile: 'Il servizio non si raggiunge. Riprova tra poco.',
  chiave_funzione_rifiutata: 'La registrazione dei dispositivi non è configurata bene: avvisa Francesco.',
  funzione_assente: 'La registrazione dei dispositivi non è ancora attiva: avvisa Francesco.',
  token_non_valido: 'Dispositivo non autorizzato: chiedi a Francesco il QR per collegarlo.',
  payload_incompleto: 'Richiesta incompleta: avvisa Francesco.',
  istante_fuori_finestra: 'L\'ora del dispositivo è sbagliata: correggila e riprova.',
  telefono_sconosciuto: 'Dispositivo non riconosciuto: registralo dalle impostazioni.',
  chiave_non_valida: 'Registrazione non valida: registra di nuovo il dispositivo dalle impostazioni.',
  impronta_diversa: 'La registrazione del dispositivo non corrisponde: registralo di nuovo dalle impostazioni.',
  firma_non_valida: 'Dispositivo non riconosciuto dal servizio: registralo di nuovo dalle impostazioni.',
  nonce_ripetuto: 'Richiesta mandata due volte: riprova.',
  errore_nonce: 'Il servizio non ha potuto controllare la richiesta. Riprova tra poco.',
  errore_telefoni: 'Il servizio non legge i dispositivi registrati. Riprova tra poco.',
  non_amministratore: 'Solo chi amministra può gestire dispositivi e persone.',
  codice_diverso: 'Il codice non è quello della richiesta: fai mostrare di nuovo il QR a quel dispositivo.',
  non_in_attesa: 'Quel dispositivo non ha una richiesta in attesa: deve registrarsi di nuovo.',
  non_abilitato: 'Quel dispositivo non è abilitato: abilitalo prima di assegnarlo.',
  persona_sconosciuta: 'Quella persona non c\'è più nell\'elenco: aggiorna la pagina.',
  persona_disattivata: 'Quella persona è disattivata: riattivala prima di assegnarle un dispositivo.',
  persona_doppia: 'Esiste già una persona con questo nome e ufficio.',
  non_su_se_stesso: 'Non puoi togliere a te stesso il gestionale né il dispositivo da cui lavori.',
  amministratore_non_revocabile: 'Il dispositivo di scorta di Francesco non si revoca da qui.',
  filtro_non_attivo: 'Il filtro delle fatture non è ancora attivo: riprova nei prossimi giorni.',
  errore_gestione: 'Il servizio non ha salvato. Riprova tra poco.',
  errore_avvio: 'La registrazione dei dispositivi è ferma: avvisa Francesco.',
  // Gli inviti (dalla 0.58.0; testi del Designer del 07/12/2026 19:44).
  invito_scaduto: 'L\'invito è scaduto: chiedine uno nuovo a Francesco.',
  invito_usato: 'L\'invito è già stato usato: chiedine uno nuovo a Francesco.',
  invito_annullato: 'L\'invito è stato annullato: chiedine uno nuovo a Francesco.',
  invito_non_valido: 'L\'invito non è valido: fatti mandare di nuovo il link o il QR.',
  // Decisione di Francesco del 07/12/2026: la persona dell'invito è stata disattivata.
  invito_persona_disattivata: 'La persona non è più attiva: chiedi a Francesco.',
  // Il riscatto senza chiave della funzione (dalla 0.66.0): testi da far
  // vedere al Designer prima del rilascio.
  troppi_tentativi: 'Troppe richieste in questo momento: riprova fra un minuto.',
  // Esce dopo «Non registrato.» (Designer, 12/12/2026 15:57).
  riscatto_non_configurato: 'Il servizio non è ancora pronto: avvisa Francesco.',
  collegamento_mancante: 'Il servizio non ha mandato il collegamento: riprova, e se si ripete avvisa Francesco.',
  // La prova dopo il riscatto (rilettura della 0.66.0, punto 4): la chiave o
  // il codice ricevuti sono rifiutati dalle funzioni. Testo del Responsabile App.
  // Senza «Non registrato.» davanti (Designer, 12/12/2026 15:57: solo se il
  // dispositivo davvero non è registrato): qui il server l'ha già registrato.
  collegamento_rotto: 'Il collegamento non funziona: avvisa Francesco.',
  // La ripresa del collegamento rifiutata (dalla 0.66.2): non va a video,
  // l'app resta com'era; la frase serve se un giorno ci arriva.
  rinnovo_rifiutato: 'Dispositivo non autorizzato: chiedi a Francesco un invito nuovo.',
  inatteso: 'Risposta inattesa dal servizio: riprova tra poco, e se si ripete avvisa Francesco.',
};

// Il motivo tecnico che va fra parentesi: il caso, lo stato HTTP, il campo.
export function tecnicoAccesso(errore) {
  return [errore && errore.caso, errore && errore.stato ? `HTTP ${errore.stato}` : '', errore && errore.campo ? `campo ${errore.campo}` : '']
    .filter(Boolean).join(', ');
}

// --- Le frasi brevi (dalla 0.59.0) -------------------------------------------
// Fuori dal gestionale (registrazione, «Controlla adesso», invito) l'errore è
// un prefisso del momento più la frase breve del caso, in minuscolo, SENZA il
// codice tecnico a video (Designer, 0.57.0: «il codice tecnico non va mai sullo
// schermo»): il caso resta nell'attributo `data-caso` dell'avviso. Le prime
// otto sono quelle del gestionale (core/gestione.js le usa così, col codice
// fra parentesi per scelta del Responsabile App); le altre sono della 0.59.0.
// Testi: Designer della squadra Assistente (passaggio
// GraficaPassaggioTesti0590DaApp202612081452Claude).
export const FRASI_BREVI = {
  non_raggiungibile: 'il servizio non si raggiunge, riprova tra poco.',
  scaduta: 'il servizio non ha risposto in tempo, riprova tra poco.',
  errore_gestione: 'il servizio non ha salvato, riprova tra poco.',
  errore_telefoni: 'il servizio non legge i dispositivi, riprova tra poco.',
  errore_nonce: 'il servizio non ha controllato la richiesta, riprova tra poco.',
  nonce_ripetuto: 'richiesta mandata due volte, riprova.',
  istante_fuori_finestra: 'l\'ora del dispositivo è sbagliata, correggila.',
  inatteso: 'risposta inattesa, riprova tra poco.',
};
const FRASI_BREVI_FUORI = {
  rete: 'nessuna rete, riprova quando c\'è campo.',
  non_configurato: 'l\'app qui non è collegata, chiedi il QR a Francesco.',
  // Da PC il link (rilievo 7, stessa regola R8; confermata dal Designer il 09/12 alle 11:00).
  non_configurato_pc: 'l\'app qui non è collegata, chiedi a Francesco il link d\'invito.',
  chiave_non_supportata: 'questo browser non va bene, usa Chrome o Safari aggiornati.',
  chiave_funzione_rifiutata: 'registrazione non configurata bene, avvisa Francesco.',
  funzione_assente: 'la registrazione non è ancora attiva, avvisa Francesco.',
  token_non_valido: 'dispositivo non autorizzato, chiedi il QR a Francesco.',
  payload_incompleto: 'richiesta incompleta, avvisa Francesco.',
  telefono_sconosciuto: 'dispositivo non riconosciuto, registralo dalle impostazioni.',
  chiave_non_valida: 'registrazione non valida, registralo di nuovo.',
  impronta_diversa: 'registrazione che non corrisponde, registralo di nuovo.',
  firma_non_valida: 'dispositivo non riconosciuto dal servizio, registralo di nuovo.',
  errore_avvio: 'registrazione ferma, avvisa Francesco.',
};
// I casi che possono arrivare a registrazione, «Controlla adesso» e invito
// (il collaudo 52 controlla che abbiano tutti una frase breve, diversa).
export const CASI_FUORI_DAL_GESTIONALE = [...Object.keys(FRASI_BREVI), ...Object.keys(FRASI_BREVI_FUORI).filter(c => c !== 'rete')];
const minuscola = s => s.charAt(0).toLowerCase() + s.slice(1);
export function fraseBreve(errore) {
  let caso = errore && (errore.caso in FRASI_BREVI || errore.caso in FRASI_BREVI_FUORI || errore.caso in FRASI_ACCESSO) ? errore.caso : 'inatteso';
  if (caso === 'non_configurato' && tipoDispositivo() === 'pc') caso = 'non_configurato_pc';
  return FRASI_BREVI[caso] || FRASI_BREVI_FUORI[caso] || minuscola(FRASI_ACCESSO[caso]);
}
// L'avviso d'errore fuori dal gestionale: `<p … data-caso="…">prefisso frase</p>`.
export function avvisoBreve(prefisso, errore, id = '') {
  const caso = String((errore && errore.caso) || 'inatteso').replace(/[^a-z_]/g, '');
  const tecnico = tecnicoAccesso(errore).replace(/[^\w ,.]/g, '');
  // C19 (revisore 0.62.0, punto 9): il codice anche nel title e in console.
  // Un prefisso che chiude col punto («Non registrato. ») è una frase a sé: la
  // frase del caso comincia con la maiuscola (Designer, 0.66.0).
  const breve = fraseBreve(errore);
  const frase = /\.\s*$/.test(prefisso) ? breve.charAt(0).toUpperCase() + breve.slice(1) : breve;
  const testo = nascondiTecnico(`${prefisso}${frase}`, tecnico).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]));
  return `<p class="avviso avviso-errore"${id ? ` id="${id}"` : ''} data-caso="${caso}" data-tecnico="${tecnico}" title="${tecnico}">${testo}</p>`;
}

export function fraseAccesso(errore) {
  let caso = errore && errore.caso in FRASI_ACCESSO ? errore.caso : 'inatteso';
  if (caso === 'non_configurato' && tipoDispositivo() === 'pc') caso = 'non_configurato_pc';
  const tecnico = tecnicoAccesso(errore);
  // C19: il codice tecnico nel title e in console, non a video (core/tecnico.js).
  return caso === 'rete' ? FRASI_ACCESSO.rete : nascondiTecnico(FRASI_ACCESSO[caso], tecnico);
}

function errore(caso, extra = {}) {
  const e = new Error(caso);
  e.caso = caso;
  Object.assign(e, extra);
  return e;
}

// --- Indirizzo --------------------------------------------------------------------
// `server` (dalla 0.58.0, l'invito): { indirizzo, token } dell'elenco delle
// segnalazioni da usare al posto di quello salvato, senza salvarlo.
export function indirizzoAccesso(server = null) {
  const a = server || accessoServer();
  if (!a) return null;
  let url;
  try {
    url = new URL(a.indirizzo);
  } catch {
    return null;
  }
  if (!/\/segnalazioni-elenco\/?$/.test(url.pathname)) return null;
  url.pathname = url.pathname.replace(/segnalazioni-elenco\/?$/, 'accesso');
  return { indirizzo: url.toString(), token: a.token };
}

export function accessoDisponibile() {
  if (!chiaveSupportata()) return 'chiave_non_supportata';
  if (!indirizzoAccesso()) return 'non_configurato';
  return '';
}

// --- La richiesta firmata alla funzione `accesso` ----------------------------------
// `server`: vedi indirizzoAccesso. L'invito parla col server del link e lo
// salva solo dopo l'«ok» (revisore, 0.58.0).
export async function chiamaAccesso(azione, parametri = {}, { server = null } = {}) {
  if (!chiaveSupportata()) throw errore('chiave_non_supportata');
  if (!indirizzoAccesso(server)) throw errore('non_configurato');
  if (navigator.onLine === false) throw errore('rete');
  return richiestaFirmata(indirizzoAccesso(server), azione, parametri);
}

// Il riscatto di un invito (dalla 0.66.0): alla funzione `accesso-invito`
// dell'indirizzo `base` delle funzioni (quello del link, fino a `…/api/`),
// SENZA chiave della funzione e senza codice, che il dispositivo non ha
// ancora. Risponde come `accetta`, e se è riuscito porta `collegamento`
// ({ chiave, token }): la chiave delle funzioni e il codice di accesso.
export async function riscattaInvito(base, parametri) {
  if (!chiaveSupportata()) throw errore('chiave_non_supportata');
  if (navigator.onLine === false) throw errore('rete');
  let indirizzo;
  try {
    indirizzo = new URL('accesso-invito', base).toString();
  } catch {
    throw errore('invito_non_valido');
  }
  return richiestaFirmata({ indirizzo, token: undefined }, 'accetta', { ...parametri, ambiente: await ambienteDispositivo() });
}

// La ripresa del collegamento (dalla 0.66.2, core/ripresa.js): `rinnova` alla
// funzione senza chiave `accesso-invito` dello stesso indirizzo delle
// funzioni, firmata, coi dati tecnici del dispositivo. Restituisce { chiave,
// token } o lancia l'errore col caso. La chiama solo core/ripresa.js.
const FORMA_CHIAVE_FUNZIONI = /^[A-Za-z0-9_\-+/=]{20,200}$/;
export async function rinnovaCollegamento() {
  if (!registrato()) throw errore('telefono_sconosciuto');
  if (!chiaveSupportata()) throw errore('chiave_non_supportata');
  if (navigator.onLine === false) throw errore('rete');
  const a = accessoServer();
  let indirizzo;
  try {
    const u = new URL(a.indirizzo);
    if (!/\/segnalazioni-elenco\/?$/.test(u.pathname)) throw new Error('indirizzo');
    indirizzo = `${u.origin}${u.pathname.replace(/segnalazioni-elenco\/?$/, 'accesso-invito')}`;
  } catch {
    throw errore('non_configurato');
  }
  const r = await richiestaFirmata({ indirizzo, token: undefined }, 'rinnova', { ambiente: await ambienteDispositivo() });
  const c = r && r.collegamento;
  if (!c || typeof c.chiave !== 'string' || !FORMA_CHIAVE_FUNZIONI.test(c.chiave) || typeof c.token !== 'string' || c.token.length < 16) throw errore('collegamento_mancante');
  return { chiave: c.chiave, token: c.token };
}

// La richiesta firmata: `token` undefined non entra nel corpo (il riscatto).
async function richiestaFirmata({ indirizzo, token }, azione, parametri) {
  // Chiedere la registrazione e accettare un invito (dalla 0.58.0) creano la
  // chiave se manca e la mandano al server.
  const nuova = azione === 'chiedi' || azione === 'accetta';
  const chiave = await chiaveTelefono({ crea: nuova });
  if (!chiave) throw errore('telefono_sconosciuto');
  const corpo = {
    ...(token === undefined ? {} : { token }), azione, impronta: chiave.impronta, istante: Date.now(), nonce: nuovoNonce(), parametri: comeDalServer(parametri),
  };
  corpo.firma = await firmaConTelefono(testoDaFirmare(corpo));
  if (nuova) corpo.chiavePubblica = chiave.spki;
  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), SCADENZA_MS);
  let r;
  try {
    // Dalla 0.66.2 con la ripresa del collegamento (core/ripresa.js), che non
    // tocca le richieste ad `accesso-invito` né un dispositivo non registrato.
    r = await fetchFunzioni(indirizzo, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      cache: 'no-store',
      signal: controllo.signal,
    });
  } catch (e) {
    // Senza risposta: «serve la connessione» solo se il dispositivo sa di
    // essere senza rete; altrimenti il server non si raggiunge (revisore).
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
  if (!r.ok || !dati || (dati.esito !== 'ok' && dati.esito !== 'in_attesa' && !String(dati.esito || '').startsWith('gia_'))) {
    throw errore(dati && dati.esito ? dati.esito : 'inatteso', { stato: r.status, campo: dati && dati.campo });
  }
  return dati;
}

// La registrazione (§5): crea la chiave, chiede col nome di riconoscimento e
// il tipo (telefono o pc) e segna sul dispositivo che ha chiesto, così l'avvio
// ricontrolla da solo finché Francesco non lo abilita. Restituisce la risposta
// della funzione: `in_attesa` col codice, o `gia_abilitato`.
export async function chiediRegistrazione(nome, tipo) {
  const { idDispositivo } = await import('./dispositivo.js');
  const r = await chiamaAccesso('chiedi', { nome: String(nome || '').trim(), tipo, idDispositivo: await idDispositivo(), ambiente: await ambienteDispositivo() });
  salvaStatoAccesso({ chiesto: true, codice: r.codice || '', partizione: r.esito === 'in_attesa' ? 'in-attesa' : '', controllatoIl: '' });
  return r;
}

// Il tipo del dispositivo, dal browser: «telefono» o «pc».
// Dalla 0.62.0 (prova a occhi nuovi, rilievo 12) non basta più l'user agent:
// un telefono che si presenta come «desktop» (Safari dell'iPad, «versione
// desktop» di Chrome, il browser di prova) si riconosce anche dal browser che
// dice `mobile`, o dal dito come puntatore su uno schermo stretto. Un PC con lo
// schermo a tocco resta PC: è largo.
export const tipoDispositivo = () => {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')) return 'telefono';
  if (navigator.userAgentData && navigator.userAgentData.mobile === true) return 'telefono';
  const dito = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const stretto = typeof screen !== 'undefined' && Math.min(screen.width || 0, screen.height || 0) > 0 && Math.min(screen.width, screen.height) < 768;
  return dito && stretto ? 'telefono' : 'pc';
};

// Lo stato come lo dice il server, salvato sul dispositivo.
const daRisposta = s => ({
  chiesto: true,
  registrato: s.registrato === true,
  abilitato: s.abilitato === true,
  amministra: s.amministra === true,
  partizione: s.partizione || '',
  codice: s.codice || '',
  dispositivo: s.dispositivo && typeof s.dispositivo === 'object' ? { nome: String(s.dispositivo.nome || ''), tipo: String(s.dispositivo.tipo || ''), abilitato: String(s.dispositivo.abilitato || '') } : null,
  persona: s.persona && typeof s.persona === 'object' && s.persona.firma ? {
    id: String(s.persona.id || ''), nome: String(s.persona.nome || ''), ufficio: String(s.persona.ufficio || ''), tipo: String(s.persona.tipo || ''), firma: String(s.persona.firma),
  } : null,
  moduli: Array.isArray(s.moduli) ? s.moduli.map(String) : [],
  ruoli: Array.isArray(s.ruoli) ? s.ruoli.map(String) : [],
  // Dalla 0.63.0 (§9 B): il livello per modulo, le caselle a parte e i moduli
  // dove la persona supervisiona. Li decide il server; qui servono a mostrare.
  livelli: s.livelli && typeof s.livelli === 'object' && !Array.isArray(s.livelli)
    ? Object.fromEntries(Object.entries(s.livelli).map(([m, v]) => [String(m), String(v)])) : {},
  caselle: Array.isArray(s.caselle) ? s.caselle.map(String) : [],
  supervisiona: Array.isArray(s.supervisiona) ? s.supervisiona.map(String) : [],
  statoFatture: s.statoFatture === true,
  // Dalla 0.60.0: valida le fatture girate a lui.
  validaFatture: s.validaFatture === true,
  soloRegistrati: s.soloRegistrati === true,
  // Detto dal server: non scade come quello imparato da un rifiuto.
  soloDaRifiuto: '',
});

// Ricontrolla sul server chi è questo dispositivo. Restituisce lo stato salvato,
// o lancia l'errore (con `caso`).
export async function aggiornaAccesso() {
  try {
    return salvaStatoAccesso(daRisposta(await chiamaAccesso('stato')));
  } catch (e) {
    // Il server non conosce o non riconosce più il dispositivo: non è registrato.
    if (['telefono_sconosciuto', 'firma_non_valida', 'impronta_diversa'].includes(e.caso)) {
      salvaStatoAccesso({ registrato: false, abilitato: false, amministra: false, persona: null, moduli: [], ruoli: [], livelli: {}, caselle: [], supervisiona: [], statoFatture: false, validaFatture: false });
    }
    throw e;
  }
}

// Ha senso ricontrollare? Solo su un dispositivo che ha una chiave: ha chiesto
// la registrazione (0.57.0) o lo Stato fatture (0.50.0).
function haChiesto() {
  const s = statoAccesso();
  if (s && s.chiesto) return true;
  try {
    const sf = JSON.parse(localStorage.getItem(CHIAVE_STATO_FATTURE));
    return Boolean(sf && sf.chiesto);
  } catch {
    return false;
  }
}

// L'impronta di ciò che cambia l'aspetto dell'app: se cambia, si ridisegna.
const firmaStato = s => JSON.stringify(s ? [s.registrato, s.amministra, s.persona && s.persona.firma, s.moduli, s.ruoli, s.livelli, s.caselle, s.supervisiona, s.statoFatture, s.validaFatture] : null);

// Quando rileggere (dalla 0.62.1, consegna 0.63.0 §9 A). Fino alla 0.62.0 si
// rileggeva SOLO al caricamento della pagina, e nemmeno sempre: la data
// dell'ultimo controllo stava in localStorage, quindi riaprendo l'app entro 5
// minuti non si chiedeva niente, e un'app installata che torna dal secondo
// piano non ricarica la pagina, quindi non rileggeva mai. Un modulo acceso nel
// gestionale non compariva finché non si reinstallava l'app (caso della
// Riunione col Magazzino, Francesco 09/12/2026); uno spento restava a video.
// La regola adesso: la fonte di moduli e permessi è il server; l'app li
// rilegge a ogni apertura, a ogni ritorno in primo piano e ogni
// RICONTROLLO_MS mentre è aperta e visibile. La copia in localStorage serve
// solo a mostrare qualcosa mentre aspetta. L'ultima richiesta si tiene in
// memoria (si azzera a ogni apertura), mai in localStorage.
// Il limite minimo evita due richieste di fila per eventi vicini (il ritorno
// in primo piano porta insieme `visibilitychange` e `focus`).
export const RICONTROLLO_MINIMO_MS = 10 * 1000;
let ultimaRichiesta = 0;
let richiestaInCorso = null;

// `alCambio` riceve lo stato nuovo e quello di prima quando cambia qualcosa
// che si vede (moduli, persona, ruoli). `forza` salta anche il limite minimo.
export function ricontrollaAccesso({ alCambio = () => {}, forza = false } = {}) {
  if (!haChiesto() || navigator.onLine === false || accessoDisponibile()) return Promise.resolve(null);
  if (richiestaInCorso) return richiestaInCorso;
  if (!forza && Date.now() - ultimaRichiesta < RICONTROLLO_MINIMO_MS) return Promise.resolve(null);
  ultimaRichiesta = Date.now();
  const vecchio = statoAccesso();
  const prima = firmaStato(vecchio);
  richiestaInCorso = aggiornaAccesso().then(n => {
    if (firmaStato(n) !== prima) alCambio(n, vecchio);
    return n;
  }).catch(() => null).finally(() => { richiestaInCorso = null; });
  return richiestaInCorso;
}

// I momenti della rilettura, una volta sola per pagina: subito (l'apertura),
// al ritorno in primo piano (`visibilitychange`, `pageshow` dalla cache del
// browser, `focus` della finestra su PC), al ritorno della rete e ogni
// RICONTROLLO_MS finché la pagina è visibile. Restituisce la funzione che li
// spegne (per i collaudi).
export function avviaRicontrolliAccesso({ alCambio = () => {}, ogniMs = RICONTROLLO_MS } = {}) {
  const ricontrolla = () => ricontrollaAccesso({ alCambio });
  const seVisibile = () => { if (document.visibilityState !== 'hidden') ricontrolla(); };
  ricontrollaAccesso({ alCambio, forza: true });
  document.addEventListener('visibilitychange', seVisibile);
  window.addEventListener('pageshow', seVisibile);
  window.addEventListener('focus', seVisibile);
  window.addEventListener('online', ricontrolla);
  const timer = setInterval(seVisibile, ogniMs);
  return () => {
    document.removeEventListener('visibilitychange', seVisibile);
    window.removeEventListener('pageshow', seVisibile);
    window.removeEventListener('focus', seVisibile);
    window.removeEventListener('online', ricontrolla);
    clearInterval(timer);
  };
}

// --- La firma dentro un invio (Segnalazioni e il loro elenco) ----------------------
// `azione` è il nome della funzione: 'segnalazioni' per i passi, 'segnalazioni-
// elenco' per le letture. La firma copre tutto il corpo tranne `token`. Solo su
// un dispositivo registrato; altrimenti il corpo parte com'è.
export async function conFirma(corpo, azione) {
  if (!registrato()) return corpo;
  const { token, firmaDispositivo, ...parametri } = corpo;
  void firmaDispositivo;
  let f = null;
  try {
    f = await firmaRichiesta(azione, parametri);
  } catch {
    f = null;
  }
  // Chiave sparita (dati del browser cancellati): il dispositivo non è più
  // registrato; si manda senza firma, come prima, e lo si ricontrollerà.
  if (!f) {
    segnaNonRegistrato();
    return corpo;
  }
  return { token, ...parametri, firmaDispositivo: f };
}

// Il server ha detto che il dispositivo non è registrato (revocato, o persona
// disattivata): dal prossimo invio si va senza firma e si ricontrolla.
export function segnaNonRegistrato() {
  if (!statoAccesso()) return;
  salvaStatoAccesso({ registrato: false, abilitato: false, amministra: false, statoFatture: false, validaFatture: false, partizione: '', persona: null, moduli: [], ruoli: [], livelli: {}, caselle: [], supervisiona: [], controllatoIl: '' });
}

// Gli esiti con cui un invio firmato dice «questo dispositivo non è registrato».
export const ESITI_NON_REGISTRATO = ['dispositivo_non_registrato', 'telefono_sconosciuto', 'firma_non_valida'];

// Cosa fa l'app quando il server rifiuta una richiesta per l'identità, uguale
// per invii e letture: un dispositivo che il server non riconosce più si segna
// non registrato (la richiesta dopo parte senza firma); «solo dispositivi
// registrati» lo sa anche la guardia, che porta alla registrazione.
export function effettiRifiutoIdentita(esito, firmato) {
  if (firmato && ESITI_NON_REGISTRATO.includes(esito)) segnaNonRegistrato();
  if (esito === 'solo_registrati') salvaStatoAccesso({ soloRegistrati: true, soloDaRifiuto: new Date().toISOString() });
}

// Le frasi dei rifiuti dell'identità per le LETTURE firmate (foto e storico
// dal server, elenco delle notifiche, scadenza di un to do): una per caso. Il
// server li manda anche con HTTP 401, quindi chi legge guarda l'esito PRIMA
// dello stato, altrimenti li scambierebbe per il codice di accesso sbagliato.
// `modulo_spento` arriva dove il server controlla il modulo: il to do e, dalla
// 0.66.0, ogni lettura firmata (la risposta dice quale modulo: FRASI_MODULO_SPENTO).
export const RIFIUTI_LETTURA = {
  modulo_spento: 'Le segnalazioni sono spente per te: chiedi a Francesco.',
  // Dalla 0.66.0: un dispositivo registrato rilegge solo il SUO storico.
  storico_di_altro_dispositivo: 'Lo storico di un altro dispositivo non si rilegge da qui: chiedi a Francesco.',
  // Dalla 0.59.0 corte e senza «(HTTP …)» a video (Designer, passaggio
  // GraficaPassaggioTesti0590DaApp202612081452Claude, §A2).
  solo_registrati: 'Serve un dispositivo registrato: registralo dalle impostazioni.',
  dispositivo_non_registrato: 'Dispositivo non più registrato: riprova, l\'elenco si legge lo stesso.',
  telefono_sconosciuto: 'Dispositivo non riconosciuto: riprova, l\'elenco si legge lo stesso.',
  firma_non_valida: 'Dispositivo non riconosciuto dal servizio: riprova, l\'elenco si legge lo stesso.',
  istante_fuori_finestra: 'L\'ora di questo dispositivo è sbagliata: correggila, poi riprova.',
  nonce_ripetuto: 'Richiesta mandata due volte: riprova.',
};

// La frase di un rifiuto dell'identità in una lettura, o '' se l'esito non lo
// è; con gli effetti di `effettiRifiutoIdentita`.
export function rifiutoLettura(esito, firmato = registrato(), modulo = '') {
  if (!Object.prototype.hasOwnProperty.call(RIFIUTI_LETTURA, esito)) return '';
  effettiRifiutoIdentita(esito, firmato);
  if (esito === 'modulo_spento' && Object.prototype.hasOwnProperty.call(FRASI_MODULO_SPENTO, modulo)) return FRASI_MODULO_SPENTO[modulo];
  return RIFIUTI_LETTURA[esito];
}

// La lettura rifiutata perché la persona non ha quel modulo (dalla 0.66.0): la
// frase dice quale. Testi da far vedere al Designer prima del rilascio.
export const FRASI_MODULO_SPENTO = {
  segnalazioni: RIFIUTI_LETTURA.modulo_spento,
  bolle: 'Le bolle sono spente per te: chiedi a Francesco.',
  foto: 'Le foto di cantiere sono spente per te: chiedi a Francesco.',
};
