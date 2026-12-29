// Il percorso unico del SAL (dalla 0.65.1, seconda parte). Schizzi e ritorno
// del Designer dell'11/12/2026 09:15; scelte di Francesco dell'11/12 alle 09:4x
// (consegna AppConsegnaSviluppo0651PercorsoSal…, «Cosa fare»).
//
// Ogni SAL è a uno dei quattro passi: 1 Verifica righe, 2 Approva, 3 Bozza,
// 4 Invia. «Da fare» mostra un SAL per riga finché non è partito; quello che
// non può entrare nel percorso va in «Conteggi da sistemare» (il foglio senza
// cantiere; una riga con la lavorazione non trovata, che sceglie il
// Responsabile delle Fatture prima che il SAL arrivi a chi lo verifica); i
// conteggi superati e i SAL partiti stanno nello «Storico».
//
// Modulo PURO (niente pagina, niente rete): lo usano «Da fare», la pagina del
// SAL, la Home, il numero del menu e le prove delle funzioni
// (funzioni/collaudi/passi-sal.test.js). Per questo qui stanno anche
// `statoInvio` e `quandoParte` (prima in invio.js, che li riesporta).
import { statoApp, daDecidereDi, daRivedereDi, STATI_LAVORABILI } from './stati.js';
import { TESTI_CORREZIONI } from './correzioni.js';
import { statoBozza, STATI_BOZZA, leggiDaGuardare, haDaGuardare } from './motivobozza.js';

// --- Le parole (al Designer: raccolte qui, facili da cambiare) -------------------------
export const PASSI = ['Verifica righe', 'Approva', 'Bozza', 'Invia'];
export const TESTI_PASSI = {
  te: 'Te',
  supervisore: 'Chi supervisiona',
  giro: 'Giro dei SAL',
  // «Da fare», passo 3 con la bozza dal giro (Designer, 19/12/2026 18:16, punto B): niente ripetizione di «Giro dei SAL».
  bozzaInPreparazione: 'Bozza in preparazione',
  // Bozza ferma (Designer, 19/12/2026 19:34, §3): nessun punto dice «in preparazione»; si dice a chi tocca.
  ufficio: 'Ufficio',
  toccaAllUfficio: 'Tocca all\'ufficio',
  bozzaFerma: 'Bozza ferma',
  // La parola del passo nella riga di «Da fare»; il segno ▲ lo mette l'attenzione.
  passo3Ferma: '3 · Bozza ferma',
  apriSal: 'Apri il SAL',
  correggiRiga: n => `Correggi la riga ${n}`,
  ripristinaRiga: n => `Ripristina la riga ${n}`,
  inCodaDal: quando => `In coda ${quando}`,
  // Dopo una correzione fatta a bozza ferma, finché il giro non ripassa (0.72.1; ritorno del SAL del 20/12/2026, §4).
  inCoda: 'In coda',
  correzioneInCoda: 'Correzione salvata: la bozza si rifà da sola.',
  giroDelle7: 'Giro delle 7',
  fatture: 'Fatture',
  // La parola del passo, nella riga di «Da fare»: «1 · Verifica righe: 2 da verificare».
  passo: (n, parola) => `${n} · ${PASSI[n - 1]}${parola ? `: ${parola}` : ''}`,
  daVerificare: n => `${n} da verificare`,
  daConfermare: n => `${n} ${n === 1 ? 'che torna' : 'che tornano'} da confermare`,
  ilGiroControlla: 'le controlla il giro',
  tutteDecise: 'righe tutte decise',
  nessunaDaPagare: 'nessuna riga da pagare',
  bozzaNonPartita: 'la bozza non è partita, approva di nuovo',
  inPreparazione: 'in preparazione',
  // Segnale `bozza` già scritto (19/12/2026): la parola del passo è solo «3 · Bozza», niente ora.
  senzaParola: '',
  bozzaPronta: 'bozza pronta',
  programmato: 'programmato',
  senzaPdf: 'il PDF non c\'è ancora',
  senzaIndirizzo: 'manca l\'indirizzo',
  // Prima di mandarlo (Designer, 22/12/2026): in attenzione, con voci o nota del giro; «manca l'indirizzo» ha la precedenza.
  daGuardare: 'da guardare',
  nonPartito: 'non partito',
  // I pulsanti, uno per riga.
  verifica: 'Verifica le righe',
  approva: importo => `Approva · ${importo}`,
  rivedi: 'Rivedi le righe',
  controllaInvia: 'Controlla e invia',
  // SAL senza indirizzo: non c'è un invio da controllare (Designer, 19/12/2026, n. 63).
  apriSal: 'Apri il SAL',
  scegliCantiere: 'Scegli il cantiere',
  apriDecisione: 'Apri la decisione',
  // Quando tocca ad altri: la parola o l'ora.
  toccaA: chi => `Tocca a ${chi}`,
  toccaAlleFatture: 'Tocca alle Fatture',
  toccaChiSupervisiona: 'Tocca a chi supervisiona',
  ilGiroLeControlla: 'Le controlla il giro',
  pdfColGiro: 'Il PDF arriva col giro',
  parte: quando => `Parte ${quando}`,
  // L'ora del passo 3 (la bozza la fa il giro da solo dopo «Approva»).
  prontaPresto: 'Pronta entro un quarto d\'ora',
  prontaAlle7: 'Pronta alle 7',
  prontaDomani: 'Pronta domani alle 7',
  // Una richiesta che il giro doveva già aver preso e che è ancora lì (0.65.1,
  // prova d'uso N2): niente promesse, si dice quando è stata chiesta. Vale per
  // la bozza e per la mail (al Designer: frase nuova).
  giroInRitardo: (giorno, ora) => `Chiesta il ${giorno} alle ${ora}: il giro non l'ha ancora presa`,
  // «Conteggi da sistemare».
  lavorazioneDaScegliere: righe => `Lavorazione da scegliere: ${righe.length === 1 ? `riga ${righe[0]}` : `righe ${elencoNumeri(righe)}`}`,
  mancaIndirizzo: 'Manca l\'indirizzo email del fornitore',
  // Dove si aggiunge: Francesco, 11/12/2026 13:4x («La lista Fornitori su
  // sharepoint ha una colonna apposita delle email»). Nessuna persona nominata.
  // Dal 19/12/2026 (Designer, n. 63): la frase dice chi e dove. Chi tiene la colonna non è nel codice: «l'ufficio».
  mancaIndirizzoDove: () => 'Manca l\'indirizzo email del fornitore: lo aggiunge l\'ufficio, nella lista Fornitori.',
  inviatoIl: (giorno, ora) => `Inviato il ${giorno} alle ${ora}`,
  inviatoSenzaData: 'Inviato, data non registrata',
};
// «n.» e il numero del SAL non si separano a fine riga (Designer, 29/12/2026). Prende l'HTML già reso innocuo e
// lascia il testo com'è: chi lo legge, lo copia o lo confronta trova lo stesso spazio di prima.
export const numeroUnito = html => String(html).replace(/\bn\. \d+/g, '<span class="sal-numero-unito">$&</span>');
// «Tocca a» per intero, dove non c'è la colonna che lo dice (al telefono:
// Designer, 11/12/2026 12:15, punto E): «Tocca a te», «Tocca alle Fatture».
export function toccaInParole(chi) {
  const T = TESTI_PASSI;
  const fisse = {
    [T.te]: 'Tocca a te', [T.fatture]: T.toccaAlleFatture, [T.supervisore]: T.toccaChiSupervisiona,
    [T.giro]: 'Tocca al giro dei SAL', [T.giroDelle7]: 'Tocca al giro delle 7', [T.ufficio]: T.toccaAllUfficio,
  };
  return fisse[chi] || T.toccaA(chi);
}
// «2 e 3», «2, 3 e 5».
export function elencoNumeri(n) {
  const l = [...n];
  return l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`;
}

// --- Le ore dei giri (all'ora italiana) ------------------------------------------------
// Il lanciatore del SAL passa ogni 15 minuti dalle 7 alle 21: guarda le
// richieste di bozza (PreparaBozza) e d'invio (InviaSal).
const ORA_MINUTI = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
const minutiDelGiorno = adesso => {
  const p = Object.fromEntries(ORA_MINUTI.formatToParts(new Date(adesso)).map(x => [x.type, x.value]));
  return Number(p.hour) * 60 + Number(p.minute);
};
const GIORNO_ROMA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
const GIORNO_CORTO = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit' });
const ORA_CORTA = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
// I minuti «all'ora di Roma» contati da un giorno fisso: servono solo per
// confrontare due istanti (il giorno e l'ora come li legge chi guarda).
const minutiRoma = istante => {
  const [a, m, g] = GIORNO_ROMA.format(new Date(istante)).split('-').map(Number);
  return (Date.UTC(a, m - 1, g) / 60000) + minutiDelGiorno(istante);
};
const istanteDi = v => (typeof v === 'number' ? v : Date.parse(v));
// Il giro passa ogni 15 minuti dalle 7 alle 21. Dopo il primo passaggio utile
// si lascia questo margine (il giro deve leggere e scrivere la richiesta)
// prima di dire che è in ritardo.
export const MARGINE_GIRO_MINUTI = 10;
const PRIMO_GIRO = 7 * 60;
const ULTIMO_GIRO = 21 * 60;
// Dalla 0.65.1 (prova d'uso N2) le frasi sui tempi dipendono anche dall'età
// della richiesta, non solo dall'ora del giorno. Funzione PURA.
//   `chiesta`: quando la richiesta è stata scritta (ISO o millisecondi; senza,
//   vale `adesso`: la richiesta appena fatta); `adesso`: l'ora di chi guarda;
//   `ultimo`: l'ultimo minuto del giorno con la promessa del quarto d'ora (la
//   bozza 20:45, la mail 20:59, come prima).
// Torna 'presto' (entro un quarto d'ora), 'alle7' (oggi alle 7), 'domani'
// (domani alle 7) o 'ritardo': il primo passaggio utile dopo la richiesta,
// col margine, è già passato e la richiesta non è stata presa.
export function casoDelGiro(chiesta, adesso = Date.now(), ultimo = 20 * 60 + 45) {
  const tc = chiesta === undefined || chiesta === null || chiesta === '' ? adesso : istanteDi(chiesta);
  const t = Number.isFinite(tc) && tc <= adesso ? tc : adesso;
  const c = minutiRoma(t);
  const n = minutiRoma(adesso);
  const giornoC = Math.floor(c / 1440);
  const mc = c - giornoC * 1440;
  let primo;
  if (mc < PRIMO_GIRO) primo = giornoC * 1440 + PRIMO_GIRO;
  else if (mc <= ultimo) primo = Math.min(Math.ceil(c / 15) * 15, giornoC * 1440 + ULTIMO_GIRO);
  else primo = (giornoC + 1) * 1440 + PRIMO_GIRO;
  if (n > primo + MARGINE_GIRO_MINUTI) return 'ritardo';
  if (mc >= PRIMO_GIRO && mc <= ultimo) return 'presto';
  return Math.floor(primo / 1440) === Math.floor(n / 1440) ? 'alle7' : 'domani';
}
// «Chiesta il 10/12 alle 18:02: il giro non l'ha ancora presa».
export const fraseRitardo = chiesta => TESTI_PASSI.giroInRitardo(GIORNO_CORTO.format(new Date(istanteDi(chiesta))), ORA_CORTA.format(new Date(istanteDi(chiesta))));
const chiestaValida = r => (r && Number.isFinite(Date.parse(r.richiesta)) ? r.richiesta : null);
// Una richiesta già presa dal giro («Presa») non è in ritardo: la sta facendo.
const quandoChiesta = r => (r && r.stato === 'Presa' ? null : chiestaValida(r));

// Il passo 3: «Pronta entro un quarto d'ora» se la richiesta è fra le 7 e le
// 20:45 (l'ultimo giro delle 21 la prende ancora); prima delle 7 «Pronta alle
// 7»; dopo le 20:45 «Pronta domani alle 7». Dalla prova d'uso N2: una
// richiesta che il giro doveva già aver preso dice quando è stata chiesta.
export function quandoBozza(adesso = Date.now(), chiesta = null) {
  const caso = casoDelGiro(chiesta, adesso);
  if (caso === 'ritardo') return fraseRitardo(chiesta);
  return { presto: TESTI_PASSI.prontaPresto, alle7: TESTI_PASSI.prontaAlle7, domani: TESTI_PASSI.prontaDomani }[caso];
}
// Quando parte la mail (0.63.2, invio.js): dalle 21 «domani alle 7» (Designer);
// da mezzanotte alle 7 «alle 7». Le parole dopo «Parte»; per una richiesta in
// ritardo (N2) la frase intera è `fraseParte`.
const PAROLE_PARTE = { presto: 'entro un quarto d\'ora', alle7: 'alle 7', domani: 'domani alle 7' };
const ULTIMO_INVIO = 20 * 60 + 59;
export function quandoParte(adesso = Date.now(), chiesta = null) {
  return PAROLE_PARTE[casoDelGiro(chiesta, adesso, ULTIMO_INVIO)] || '';
}
// «Parte entro un quarto d'ora», o la frase del ritardo. `richiesta`: quella
// d'invio di `emessi` ({ richiesta, stato }), o null per una appena scritta.
export function fraseParte(adesso = Date.now(), richiesta = null) {
  const chiesta = quandoChiesta(richiesta);
  const caso = casoDelGiro(chiesta, adesso, ULTIMO_INVIO);
  return caso === 'ritardo' ? fraseRitardo(chiesta) : TESTI_PASSI.parte(PAROLE_PARTE[caso]);
}
// Lo stesso per la bozza: la richiesta PreparaBozza del conteggio.
export const fraseBozza = (adesso = Date.now(), richiesta = null) => quandoBozza(adesso, quandoChiesta(richiesta));

// --- L'invio di un SAL emesso (dalla 0.63.2; regole in invio.js) -----------------------
// caso: aperta | senza_indirizzo | senza_pdf | inviato | errore | mai.
export function statoInvio(x) {
  const v = x && x.invio;
  if (!v) return null;
  if (v.richiesta && v.richiesta.aperta) return { caso: 'aperta' };
  // Dalla 0.65.0 (punti 2 e 7): la funzione dice `inviato` anche per i SAL
  // trovati nella posta (`fonte` 'posta') e per quelli della storia (`storico`).
  if (v.esito !== 'Inviato' && (v.inviato || v.storico || v.fonte === 'posta')) return { caso: 'inviato', dallaStoria: true };
  if (!String(v.a || '').trim()) return { caso: 'senza_indirizzo' };
  if (!x.pdf) return { caso: 'senza_pdf' };
  if (v.esito === 'Inviato') return { caso: 'inviato' };
  // «PDF tra 3 e 25 MB: va mandato a mano» (area SAL, 10/12/2026).
  if (v.esito === 'Errore' && /a mano/i.test(v.motivo || '')) return { caso: 'errore', aMano: true, motivo: String(v.motivo).trim() };
  if (v.esito === 'Errore' || v.esito === 'Rifiutato') return { caso: 'errore', tecnico: [v.esito, v.motivo].filter(Boolean).join(': ') };
  return { caso: 'mai' };
}
// Da inviare (0.65.1, punto 8): c'è l'invio e la mail non è partita né programmata.
export function daInviare(x) {
  const s = statoInvio(x);
  return Boolean(s) && s.caso !== 'inviato' && s.caso !== 'aperta';
}

// --- I motivi dei conteggi fermi ---------------------------------------------------------
// I motivi dei Sospeso in una frase corta (Designer, 10/12/2026 11:53): niente
// «commessa», file o voci a video. Un motivo che non si conosce dice di
// guardare il conteggio.
const MOTIVI_SOSPESO = [
  [/senza cantiere|commessa non si ricava|cantiere non (certo|indicato)/i, 'Il foglio non dice il cantiere.', 'cantiere'],
  [/due volte|doppione|duplicat/i, 'Arrivato due volte: si tiene quello buono.', 'doppio'],
];
export const MOTIVO_IGNOTO = 'Motivo da verificare nel conteggio.';
export function motivoSospeso(testo) {
  const t = String(testo || '').trim();
  if (!t) return '';
  const m = MOTIVI_SOSPESO.find(([re]) => re.test(t));
  return m ? m[1] : MOTIVO_IGNOTO;
}
const sospesoSulCantiere = testo => MOTIVI_SOSPESO[0][0].test(String(testo || ''));

// --- Il passo di un SAL -------------------------------------------------------------------
const richiestaBozza = c => (c.richiesta && c.richiesta.tipo !== 'DecisioneSospeso' ? c.richiesta : null);
const aperta = r => Boolean(r) && (r.stato === 'Nuova' || r.stato === 'Presa');
// Il SAL emesso da questo conteggio (il più recente: `emessi` li dà così).
export function emessoDi(c, emessi) {
  const sal = (emessi && emessi.sal) || [];
  return sal.find(x => x.chiaveConteggio && x.chiaveConteggio === c.chiave) || null;
}
// Le righe del conteggio con una lavorazione che il master non ha (servizio.js
// le scrive in `lavorazioniNonTrovate` leggendo l'elenco).
export const lavorazioniDaScegliere = c => (Array.isArray(c.lavorazioniNonTrovate) ? c.lavorazioniNonTrovate : []);
// Tutte le righe decise? Dove la funzione ha letto le righe vale `nonDecise`;
// altrimenti i numeri di prima (validate tutte e nessuna «Da rivedere»).
export const righeTutteDecise = c => (typeof c.nonDecise === 'number' ? c.totale > 0 && c.nonDecise === 0 : Boolean(c.validato) && daRivedereDi(c) === 0);

/**
 * Il passo di un conteggio. `ctx`: { sv (chi guarda supervisiona), idPersona,
 * emessi (la risposta di `emessi`, o null), adesso }.
 * Torna { dove: 'dafare' | 'sistemare' | 'storico', passo (1–4, 0 fuori dal
 * percorso), parola, tocca, toccaATe, azione: { testo, fa } | null, attesa,
 * motivo, avviso, attenzione, mancaIndirizzo, x (il SAL emesso), invio
 * (statoInvio), daPagare }.
 * `azione.fa`: 'scheda' | 'approva' | 'invia'.
 */
// La correzione più recente del conteggio è dopo l'ultimo giro (`ultimaCorrezione` e `ultimoGiro` sono date ISO; se una manca o non si legge: no).
export function correzioneDopoGiro(c) {
  const q = Date.parse(c && c.ultimaCorrezione);
  const g = Date.parse(c && c.ultimoGiro);
  return Number.isFinite(q) && Number.isFinite(g) && q > g;
}

export function passoDi(c, {
  sv = false, idPersona = '', emessi = null, adesso = Date.now(),
} = {}) {
  const x = emessoDi(c, emessi);
  const postaOk = Boolean(emessi && emessi.invioAttivo && !(emessi.posta && emessi.posta.letta === false));
  const invio = x && postaOk ? statoInvio(x) : null;
  const daPagare = typeof c.daPagare === 'number' ? c.daPagare
    : x && typeof x.importo === 'number' ? x.importo : (typeof c.totaleRicalcolato === 'number' ? c.totaleRicalcolato : null);
  const T = TESTI_PASSI;
  const v = (campi) => ({
    x, invio, daPagare, azione: null, attesa: '', motivo: '', avviso: '', ...campi, toccaATe: campi.tocca === T.te,
  });
  const chiTocca = sv ? T.te : T.supervisore;
  // Il motivo del giro al passo 3 (`MotivoStato`), letto col contratto di motivobozza.js: vale solo finché non c'è il PDF
  // e il conteggio non è Emesso (le frasi «SAL n. N pronto…» e le note dopo un SAL pronto non si mostrano).
  const letto3 = c.stato !== 'Sospeso' && c.stato !== 'Emesso' && !(x && x.pdf) ? statoBozza(c.motivoStato) : null;
  // Le frasi «Bozza ferma: …» del contratto. A Validato con righe ancora da decidere sono superate: il generatore rifà
  // il conteggio, e la frase, solo quando sono decise (SAL, 28/12/2026).
  const fermo = Boolean(letto3) && [STATI_BOZZA.correggi, STATI_BOZZA.ripristina, STATI_BOZZA.ufficio].includes(letto3.stato);
  const motivo3 = fermo && c.stato === 'Validato' && c.nonDecise > 0 ? null : letto3;
  // Una correzione scritta dopo l'ultimo giro: la bozza è già in coda, non si chiede di nuovo (solo per «Correggi» e «Ripristina»).
  const inCodaDopoCorrezione = Boolean(motivo3) && (motivo3.stato === STATI_BOZZA.correggi || motivo3.stato === STATI_BOZZA.ripristina) && correzioneDopoGiro(c);
  const daMotivo = () => {
    if (inCodaDopoCorrezione) {
      const dopo = { stato: STATI_BOZZA.coda, frase: T.correzioneInCoda, riga: null, quando: '', dopoCorrezione: true };
      return v({
        dove: 'dafare', passo: 3, bozza3: dopo, fraseBozza: dopo.frase, parola: T.passo(3, T.senzaParola), tocca: T.giro, attesa: T.bozzaInPreparazione, segnale: true, barra: T.inCoda,
      });
    }
    const comune = { dove: 'dafare', passo: 3, bozza3: motivo3, fraseBozza: motivo3.frase };
    switch (motivo3.stato) {
      // Da rifare, già in coda: lo fa il giro, nessuna parola «ferma».
      case STATI_BOZZA.coda: return v({
        ...comune, parola: T.passo(3, T.senzaParola), tocca: T.giro, attesa: T.bozzaInPreparazione, segnale: true, barra: T.inCodaDal(motivo3.quando),
      });
      // Ferma, la correzione la fa chi approva.
      case STATI_BOZZA.correggi: case STATI_BOZZA.ripristina: {
        const riga = motivo3.riga;
        const testo = !riga ? T.apriSal : motivo3.stato === STATI_BOZZA.ripristina ? T.ripristinaRiga(riga) : T.correggiRiga(riga);
        return v({
          ...comune, parola: T.passo3Ferma, attenzione: true, tocca: chiTocca,
          azione: sv ? { testo, fa: 'scheda', ...(riga ? { riga } : {}) } : null, attesa: sv ? '' : T.toccaChiSupervisiona,
          barra: toccaInParole(chiTocca),
        });
      }
      // Ferma e non dipende da chi approva: tocca all'ufficio, nessun pulsante.
      case STATI_BOZZA.ufficio: return v({
        ...comune, parola: T.passo3Ferma, attenzione: true, tocca: T.ufficio, attesa: T.bozzaFerma, barra: T.toccaAllUfficio,
      });
      // Fuori contratto: la frase com'è, nessun pulsante di correzione; si apre il SAL e tocca all'ufficio.
      default: return v({
        ...comune, parola: T.passo3Ferma, attenzione: true, tocca: T.ufficio,
        azione: { testo: T.apriSal, fa: 'scheda' }, barra: T.toccaAllUfficio,
      });
    }
  };
  const conMotivo = base => (motivo3 ? daMotivo() : base);
  // La bozza dal generatore: passo 3 stabile, niente pulsante e niente ora (segnale `bozza` già scritto).
  const daGeneratore = () => conMotivo(v({
    dove: 'dafare', passo: 3, parola: T.passo(3, T.senzaParola), tocca: T.giro, attesa: T.bozzaInPreparazione, segnale: true,
  }));
  const passo4 = () => {
    if (!invio) {
      if (c.stato === 'Emesso') return v({ dove: 'storico', passo: 4 });
      // Con la posta non letta il SAL emesso c'è, e la sua pagina ha il pulsante: la riga avvisa lo stesso.
      const guarda = Boolean(x && x.invio) && haDaGuardare(leggiDaGuardare(c.motivoStato));
      return v({
        dove: 'dafare', passo: 4, parola: T.passo(4, guarda ? T.daGuardare : T.bozzaPronta), attenzione: guarda, tocca: chiTocca,
        azione: sv ? { testo: T.controllaInvia, fa: 'scheda' } : null, attesa: sv ? '' : T.toccaChiSupervisiona,
      });
    }
    switch (invio.caso) {
      case 'inviato': return v({ dove: 'storico', passo: 4 });
      case 'aperta': {
        const r = x.invio.richiesta;
        const caso = casoDelGiro(quandoChiesta(r), adesso, ULTIMO_INVIO);
        return v({
          dove: 'dafare', passo: 4, parola: T.passo(4, T.programmato), tocca: caso === 'alle7' || caso === 'domani' ? T.giroDelle7 : T.giro, attesa: fraseParte(adesso, r),
        });
      }
      // Nell'app non c'è un posto dove aggiungere l'indirizzo: niente
      // «Aggiungi l'indirizzo» (Designer, 11/12/2026 12:15, punto 5). La parola
      // del passo lo dice, in attenzione; la frase lunga, con dove si aggiunge
      // (Francesco, 11/12/2026 13:4x: la colonna delle email della lista
      // Fornitori su SharePoint), sta nel riquadro «Invio» della pagina.
      case 'senza_indirizzo': return v({
        dove: 'dafare', passo: 4, parola: T.passo(4, T.senzaIndirizzo), tocca: T.te, attenzione: true, mancaIndirizzo: true,
        azione: { testo: T.apriSal, fa: 'scheda' },
      });
      case 'senza_pdf': return v({
        dove: 'dafare', passo: 4, parola: T.passo(4, T.senzaPdf), tocca: T.giro, attesa: T.pdfColGiro,
      });
      case 'errore': return v({
        dove: 'dafare', passo: 4, parola: T.passo(4, T.nonPartito), tocca: T.te, azione: { testo: T.controllaInvia, fa: 'scheda' },
      });
      default: {
        const guarda = haDaGuardare(leggiDaGuardare(c.motivoStato));
        return v({
          dove: 'dafare', passo: 4, parola: T.passo(4, guarda ? T.daGuardare : T.bozzaPronta), attenzione: guarda, tocca: T.te, azione: { testo: T.controllaInvia, fa: 'scheda' },
        });
      }
    }
  };
  switch (c.stato) {
    case 'Sostituito': return v({ dove: 'storico', passo: 0 });
    case 'Sospeso': return v({
      dove: 'sistemare', passo: 0, motivo: motivoSospeso(c.motivoStato), tocca: chiTocca,
      azione: sv ? { testo: sospesoSulCantiere(c.motivoStato) ? T.scegliCantiere : T.apriDecisione, fa: 'scheda' } : null,
      attesa: sv ? '' : T.toccaChiSupervisiona,
    });
    case 'Arrivato': return v({
      dove: 'dafare', passo: 1, parola: T.passo(1, T.ilGiroControlla), tocca: T.giro, attesa: T.ilGiroLeControlla,
    });
    case 'Emesso': return passo4();
    case 'Validato': if (c.segnaleBozza === true) return daGeneratore();
      return conMotivo(v({
        dove: 'dafare', passo: 3, parola: T.passo(3, T.inPreparazione), tocca: T.giro, attesa: fraseBozza(adesso, aperta(richiestaBozza(c)) ? richiestaBozza(c) : null),
      }));
    default: break;
  }
  if (!STATI_LAVORABILI.includes(c.stato)) return v({ dove: 'storico', passo: 0 });
  if (c.stato === 'BozzaPronta' && statoApp(c) === 'approvato') return passo4();
  // La bozza dal generatore (segnale `bozza` scritto da «Approva» senza correzioni): passo 3 stabile, niente pulsante,
  // niente ora; la pagina dice «Bozza in preparazione: il PDF compare qui.» (`segnale`).
  if (c.segnaleBozza === true && c.stato !== 'BozzaPronta') return daGeneratore();
  const r = richiestaBozza(c);
  if (c.stato !== 'BozzaPronta' && aperta(r)) {
    return conMotivo(v({
      dove: 'dafare', passo: 3, parola: T.passo(3, T.inPreparazione), tocca: T.giro, attesa: fraseBozza(adesso, r),
    }));
  }
  // Una riga con la lavorazione non trovata: il conteggio non entra nel
  // percorso finché le Fatture non la scelgono e il giro ripassa.
  const nonTrovate = lavorazioniDaScegliere(c);
  if (nonTrovate.length) {
    return v({
      dove: 'sistemare', passo: 0, motivo: T.lavorazioneDaScegliere(nonTrovate), tocca: T.fatture, attesa: T.toccaAlleFatture,
    });
  }
  if (righeTutteDecise(c)) {
    if (c.motivoBozza === 'nessuna_da_pagare') {
      return v({
        dove: 'dafare', passo: 2, parola: T.passo(2, T.nessunaDaPagare), tocca: chiTocca,
        azione: sv ? { testo: T.rivedi, fa: 'scheda' } : null, attesa: sv ? '' : T.toccaChiSupervisiona,
      });
    }
    // Bozza ferma senza il segnale `bozza` in Verificato e Girato, qualunque sia la richiesta, anche nessuna (il giro
    // ferma anche così: SAL, 28/12/2026): si dice il fermo, come a `Validato`, invece di «Approva» o della frase delle
    // correzioni. Solo le frasi di fermo del contratto: «da rifare» o un testo qualunque lasciano il passo com'era.
    // Con righe ancora da decidere non si arriva qui; con una correzione dopo l'ultimo giro lo dice `daMotivo`.
    if (fermo && (c.stato === 'Verificato' || c.stato === 'Girato')) return daMotivo();
    // Righe corrette: la bozza la fa lo script dell'area SAL, il server rifiuta «Approva» al giro di oggi
    // (bozza_da_script): niente pulsante, la frase dice cosa fare.
    if (c.conCorrezioni) {
      return v({
        dove: 'dafare', passo: 2, parola: T.passo(2, T.tutteDecise), tocca: chiTocca, azione: null, attesa: TESTI_CORREZIONI.bozzaDaScript,
      });
    }
    const rifiutata = r && (r.stato === 'Rifiutata' || r.stato === 'Errore');
    return v({
      dove: 'dafare', passo: 2, parola: T.passo(2, rifiutata ? T.bozzaNonPartita : T.tutteDecise), tocca: chiTocca,
      azione: sv ? { testo: T.approva(euroPasso(daPagare)), fa: 'approva' } : null, attesa: sv ? '' : T.toccaChiSupervisiona,
    });
  }
  const n = typeof c.daVerificareRighe === 'number' ? c.daVerificareRighe : daDecidereDi(c);
  const parola = n > 0 ? T.daVerificare(n) : typeof c.nonDecise === 'number' && c.nonDecise > 0 ? T.daConfermare(c.nonDecise) : '';
  // Chi supervisiona e l'ha girato ad altri: tocca a loro.
  const girati = c.girati || [];
  if (sv && girati.length && !girati.some(g => g.idPersona === idPersona)) {
    const nomi = girati.map(g => g.persona).filter(Boolean).join(', ');
    return v({
      dove: 'dafare', passo: 1, parola: T.passo(1, parola), tocca: nomi || T.supervisore, attesa: T.toccaA(nomi || 'chi l\'ha ricevuto'),
    });
  }
  return v({
    dove: 'dafare', passo: 1, parola: T.passo(1, parola), tocca: T.te, azione: { testo: T.verifica, fa: 'scheda' },
  });
}

const EURO = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
export const euroPasso = v => (typeof v === 'number' && Number.isFinite(v) ? EURO.format(v) : '—');

// --- «Tocca a te»: un numero solo -----------------------------------------------------------
// Dalla 0.65.1 (seconda parte) il numero «per te» della Home, del menu e del
// filtro «Tocca a te» di «Da fare» sono la stessa cosa: i SAL di «Da fare» il
// cui passo tocca alla persona. I conteggi da sistemare non contano (come nello
// schizzo: «Tocca a te · 5» con un conteggio da sistemare che tocca a te).
// `emessi`: la risposta di `emessi` (o null: senza, un SAL emesso non si vede).
export function percorso(dati, { idPersona = '', emessi = null, adesso = Date.now() } = {}) {
  const sv = Boolean(dati && dati.supervisiona);
  const conteggi = (dati && dati.conteggi) || [];
  const voci = conteggi.map(c => ({ c, ...passoDi(c, {
    sv, idPersona, emessi, adesso,
  }) }));
  // In «Da fare» prima ciò che tocca a te, poi per passo (dal primo) e dal più
  // vecchio.
  const quando = c => ((c.girati || [])[0] && c.girati[0].giratoIl) || c.giratoIl || c.arrivato || '';
  const ordine = (a, b) => (b.toccaATe - a.toccaATe) || (a.passo - b.passo) || String(quando(a.c)).localeCompare(String(quando(b.c)));
  const daFare = voci.filter(x => x.dove === 'dafare').sort(ordine);
  const sistemare = voci.filter(x => x.dove === 'sistemare');
  const storico = voci.filter(x => x.dove === 'storico');
  const tocca = daFare.filter(x => x.toccaATe);
  return {
    voci, daFare, sistemare, storico, tocca, totale: tocca.length, quando,
  };
}
// Il numero «per te» (Home, menu, filtro): `percorso(...).totale`.
export const perTe = (dati, idPersona = '', emessi = null) => percorso(dati, { idPersona, emessi });
