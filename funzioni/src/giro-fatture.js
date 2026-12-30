// La funzione del giro di codifica e autorizzazione delle fatture (dalla 0.71.0).
//
//   POST /api/giro-fatture   { token, azione, impronta, istante, nonce, parametri, firma }
//
// Decisioni di Francesco del 17/12/2026 alle 22:1x (riquadro della chat del Responsabile App):
//   - la decisione nasce nell'app e la registra il giro delle Fatture nei CSV su L:
//     («App, il giro la registra»): qui si scrive un evento in fatture.DecisioniApp, che
//     resta «in registrazione» finché il giro non lo segna Registrata (o Rifiutata, col motivo);
//   - autorizza solo lui, con un clic («Solo tu, un clic»): livello Supervisiona del modulo
//     «giro-fatture», che nel gestionale ha solo lui; Lavora codifica e basta;
//   - alla chiusura del giro una notifica a chi ha «Da pagare». La mail alla contabilità è decisa
//     (dal giro sul PC 24/7, dalla casella dell'assistente) ma oggi non parte (28/12/2026);
//   - Roberta vede solo «Da pagare» (modulo «da-pagare», livello Vede), nessuna spunta sua.
// L'ordine delle fatture è quello di arrivo nella cartella «Scaricati» del server (ArrivoIl, a
// parità il nome del file): lo dà il database, qui non si riordina.
//
// Dalla 0.73.0 (Francesco, 22/12/2026 20:5x e 21:00, riquadro del Responsabile App):
//   - il giro serve a dare a Roberta la codifica che non ha ancora: «Solo a codifica completa»;
//   - codifica e autorizzazione sono «Due conferme separate»: due eventi in due chiamate;
//   - ciò che è già registrato in Matrix, o già codificato anche se non ancora registrato («No,
//     bloccata»), non si ricodifica: «lo possiamo solo autorizzare con la codifica che c'è già»;
//   - si autorizza solo ciò di cui si vede la codifica;
// Francesco, 23/12/2026, alla domanda «Tolgo l'attesa del giro fra codifica e autorizzazione?»: «Sì, toglila».
//   - una codifica data nell'app si autorizza subito; «in registrazione» è solo un'informazione. Si rifiuta se la
//     codifica manca o se il giro l'ha rifiutata (`codifica_rifiutata`);
//   - se il giro rifiuta la codifica, l'autorizzazione data su di essa non vale più, nemmeno ricodificando: si
//     autorizza la codifica nuova. Il giro fa lo stesso di là (regola delle Fatture, nello stesso recepimento).
//
// Tre serrature, come Decisioni e SAL: chiave della funzione (`?code=`), codice d'accesso nel
// corpo (TOKEN_SEGNALAZIONI), firma del dispositivo (`llitalia-1`).
//
// Azioni (parametri):
//   conta      {}                                   numeri per la barra e la Home
//   giro       { idGiro? }                          il giro (aperto, o l'ultimo): fatture, richieste
//   scheda     { chiave, idGiro? }                  una fattura: righe con proposta e codifica, storia
//   scelte     {}                                   fasi, attività, lavorazioni (schema codifica), commesse (fatture.VistaCommesse)
//   decidi     { idEvento, chiave, codifica }       la codifica, oppure
//              { idEvento, chiave, decisione, motivo?, nota?, vista, dubbio, decisioneVista? }  la decisione: mai
//              insieme. `vista` e `dubbio` sono la codifica (con le righe di ogni voce) e il dubbio che la persona
//              aveva davanti: obbligatori per autorizzare; con la codifica li manda chi conferma la proposta com'è.
//              `decisioneVista`, solo per autorizzare: la decisione che aveva davanti (vedi `decisioneCambiata`)
//   blocco     { idEvento, cosa, fatture: [{ chiave, codifica, dubbio }] }  cosa: 'codifica' conferma le proposte,
//              'autorizza' autorizza; `codifica` e `dubbio` sono quelli visti a video, obbligatori: se intanto
//              il giro li ha cambiati la fattura si salta (`codifica_cambiata`)
//   richiedi   { idRichiesta, tipo }                GiroStraordinario o ChiudiGiro
//   da-pagare  {}                                   le autorizzate registrate non pagate
//   copia      { chiave }                           il PDF, in binario, senza conservarlo
import crypto from 'node:crypto';
import { tokenValido } from './regole.js';
import { firmaDi } from './identita.js';
import { almeno } from './livelli.js';
import { causaErroreDecisioni } from './liste-decisioni.js';
import { STATO_COPIA } from './copia-fattura.js';
import { DISPOSITIVO_MAX } from './archivio-giro-fatture.js';

export const AZIONI_GIRO_FATTURE = ['conta', 'giro', 'scheda', 'scelte', 'decidi', 'blocco', 'richiedi', 'da-pagare', 'copia'];
export const MODULO_GIRO = 'giro-fatture';
export const MODULO_PAGARE = 'da-pagare';
export const DECISIONI = ['Autorizzata', 'NonAutorizzata', 'Rinviata'];
export const TIPI_RICHIESTA = ['GiroStraordinario', 'ChiudiGiro'];
export const BLOCCHI = ['AAutomatica', 'APreautorizzata', 'ProposteUnivoche', 'SenzaProposta', 'Eccezioni', 'SenzaFamiglia', 'PreautorizzateBCD'];
// I blocchi di cui si conferma la codifica proposta in blocco (runbook delle Fatture, §1 e §2). Le
// automatiche ci stanno perché l'autorizzazione automatica non porta la codifica.
export const BLOCCHI_IN_BLOCCO = ['APreautorizzata', 'ProposteUnivoche', 'AAutomatica'];
export const COSE_IN_BLOCCO = ['codifica', 'autorizza'];
// La fonte che dice sempre una codifica già decisa: Registro, i CSV delle decisioni. `StoriaConsuntivo` lo dice
// solo per le Eccezioni «aperta, fuori dal giro» (già registrate nel consuntivo): su ogni altra fattura è una
// PROPOSTA, presa dalla storia del fornitore, e la fattura resta da codificare (revisione del 22/12/2026).
export const FONTI_DECISE = ['Registro'];
export const FONTE_CONSUNTIVO = 'StoriaConsuntivo';
const APERTA_FUORI_DAL_GIRO = /^aperta, fuori dal giro/i;
const eDecisa = (f, fonte) => FONTI_DECISE.includes(fonte || '')
  || (fonte === FONTE_CONSUNTIVO && f.Blocco === 'Eccezioni' && APERTA_FUORI_DAL_GIRO.test(String(f.MotivoBlocco || '').trim()));
// Le «Eccezioni» già codificate, dal motivo che scrive il giro. È solo un ripiego: a dirlo è la fonte delle
// righe. Serve finché le righe di oggi, scritte dal giro di prima, non portano la fonte (e se si torna
// indietro solo col giro); quando la portano tutte si può togliere.
const ECCEZIONE_CODIFICATA = /^(codificata, autorizzazione da decidere|aperta, fuori dal giro)/i;
export const STATI = ['da-codificare', 'da-autorizzare', 'autorizzata', 'non-autorizzata', 'rinviata'];
export const MOTIVO_MAX = 200;
export const NOTA_MAX = 500;
export const BLOCCO_MAX = 60;
export const SCELTE_VALIDE_MS = 10 * 60 * 1000;
export const ID_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const COMMESSA = /^[A-Z0-9][A-Z0-9.]{1,9}$/;
export const LAVORAZIONE = /^LAV\d{5}$/;
export const CHIAVE = /^[A-Z]{2}[A-Za-z0-9]{2,28}\|TD[0-9A-Z]{2}\|\d{4}\|[^\u0000-\u001f<>]{1,60}$/;
// Testi della notifica a chi ha «Da pagare» quando Francesco chiude il giro.
export const NOTIFICA_CHIUSURA = { titolo: 'Fatture: giro chiuso', testo: 'Le autorizzate arrivano in «Da pagare» appena il giro le registra.', url: '#/da-pagare' };

// Dalla 0.71.0 le scritture passano dalle procedure delle Fatture, che controllano di nuovo e si
// fermano con un THROW 52xxx. Quelli che dicono una cosa che l'app sa già dire (la scelta è
// arrivata mentre il giro si chiudeva, o il dato è cambiato fra la lettura e la scrittura)
// tornano col loro esito; gli altri 52xxx sono «scrittura_rifiutata».
// I rifiuti che riguardano la fase (52008, 52009, 52010, 52013) sono `fase_non_valida`, quello sulla terna
// (52007) `codifica_non_valida`: l'app dice il campo (Designer, 18/12/2026 16:17).
export const RIFIUTI_PROCEDURE = {
  52003: { stato: 409, esito: 'giro_chiuso' },         // ScriviDecisione: giro che non c'è o già chiuso
  52012: { stato: 409, esito: 'giro_chiuso' },         // ScriviRichiesta: giro da chiudere già chiuso
  52004: { stato: 404, esito: 'fattura_non_trovata' }, // la fattura non è nella coda del giro
  52005: { stato: 400, esito: 'riga_non_valida' },     // la fattura non ha quella riga
  52006: { stato: 400, esito: 'commessa_non_trovata' },// commessa non nell'elenco, o un altro nome
  52007: { stato: 400, esito: 'codifica_non_valida' }, // fase, attività e lavorazione non in uso nel master
  52008: { stato: 400, esito: 'fase_non_valida' },     // UFF: fase di ambito generale, senza attività (18/12/2026)
  52009: { stato: 400, esito: 'fase_non_valida' },     // Acquisto terreno, Extra, Marketing: sola fase (18/12/2026 13:11)
  52010: { stato: 400, esito: 'fase_non_valida' },     // fase generale (gen, tec, cespiti) su un cantiere (18/12/2026 16:1x)
  52013: { stato: 400, esito: 'fase_non_valida' },     // fase non ammessa per il tipo di commessa (19/12/2026)
  // Due persone nello stesso istante sulla stessa fattura (Fatture, 23/12/2026 09:06 e 09:07): la procedura blocca la
  // fattura e ricontrolla, perché fra la lettura e la scrittura di qui può essere passata un'altra scelta.
  52014: { stato: 409, esito: 'gia_decisa' },          // c'è già l'autorizzazione di una persona
  52015: { stato: 409, esito: 'codifica_autorizzata' },// codifica su una fattura autorizzata da una persona
  52016: { stato: 409, esito: 'codifica_cambiata' },   // non è più la codifica vista da chi autorizza
  52017: { stato: 503, esito: 'occupato' },            // la fattura è occupata da un'altra scrittura: si riprova
};

const risposta = (stato, corpo) => ({ stato, corpo });
const testoValido = s => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/.test(s);
const testo = (v, max = 400) => String(v === null || v === undefined ? '' : v).trim().slice(0, max);

// L'id di ogni riga scritta nasce dall'id dell'azione (dato dall'app): la stessa azione
// ripetuta (rete che cade, «Riprova») non scrive due volte.
export function idDerivato(idAzione, ...parti) {
  const h = crypto.createHash('sha256').update([idAzione, ...parti].join('|')).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${(8 + (parseInt(h[16], 16) & 3)).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// Le spese generali (Francesco, 18/12/2026 12:5x: «Sempre sui cantieri, UFF esclusa»): su UFF la
// codifica è commessa e fase, senza attività né lavorazione (skill, codifica-costi.md); su ogni
// commessa di cantiere fase, attività e lavorazione sono obbligatorie. Stessa regola in
// modules/giro-fatture/index.js (l'app) e nelle procedure delle Fatture.
// Le fasi di UFF sono quelle di ambito «generale» del master (oggi gen, tec, cespiti), lette da
// codifica.Fasi (`scelte().fasiGenerali`), non scritte qui; sui cantieri non si scelgono
// (Francesco, 23/11/2026, «fase cespiti in UFF»; ritorno delle Fatture del 18/12/2026 15:18).
export const SPESE_GENERALI = 'UFF';
const speseGenerali = c => c.commessa === SPESE_GENERALI;
// Le fasi di cantiere senza attività (Francesco, 18/12/2026 13:11, alle Fatture: «Solo la fase
// (Consigliato)»): Acquisto terreno, Extra e Marketing, su qualunque commessa di cantiere, hanno
// la sola fase, senza attività né lavorazione, come UFF (skill, codifica-costi.md, punto Attività;
// nel master non hanno attività). Stessa regola nell'app e nelle procedure delle Fatture.
export const FASI_SENZA_ATTIVITA = Object.freeze(['Acquisto terreno', 'Extra', 'Marketing']);
const soloFase = c => speseGenerali(c) || FASI_SENZA_ATTIVITA.includes(c.fase);

const proposta = r => ({ commessa: r.Commessa || '', fase: r.Fase || '', attivita: r.Attivita || '', lavorazione: (r.Lavorazione || '').trim() });
const completa = c => Boolean(c && c.commessa && c.fase && (soloFase(c) || (c.attivita && c.lavorazione)));
// Una codifica buona per le scelte del master (`sc`: chiavi fase|attività|lavorazione, fasi in uso
// e fasi di ambito generale; `ammesse`: chiavi commessa|fase, dove il database le dà).
export function codificaBuona(c, sc) {
  if (!completa(c) || !COMMESSA.test(c.commessa) || faseNonAmmessa(c, sc)) return false;
  const generali = sc.generali || new Set();
  if (speseGenerali(c)) return generali.has(c.fase) && sc.fasi.has(c.fase) && !c.attivita && !c.lavorazione;
  if (generali.has(c.fase)) return false;
  if (FASI_SENZA_ATTIVITA.includes(c.fase)) return sc.fasi.has(c.fase) && !c.attivita && !c.lavorazione;
  return LAVORAZIONE.test(c.lavorazione) && sc.chiavi.has(`${c.fase}|${c.attivita}|${c.lavorazione}`);
}
// La fase non è fra quelle ammesse per il tipo di quella commessa (fatture.VistaFasiAmmesse, la stessa regola della
// procedura, 52013). UFF ha la sua regola; senza l'elenco decide la procedura.
function faseNonAmmessa(c, sc) {
  return Boolean(sc.ammesse) && !speseGenerali(c) && sc.fasi.has(c.fase) && !(sc.generali || new Set()).has(c.fase) && !sc.ammesse.has(`${c.commessa}|${c.fase}`);
}
// Il rifiuto di una codifica non buona, con lo stesso criterio delle procedure: sulla fase (UFF, fase generale su
// un cantiere, fasi con la sola fase, fase non ammessa: come 52008, 52010, 52009, 52013) o sulla terna (52007).
const esitoCodifica = (c, sc) => (c.fase && (faseNonAmmessa(c, sc) || speseGenerali(c) || (sc.generali || new Set()).has(c.fase) || FASI_SENZA_ATTIVITA.includes(c.fase))
  ? 'fase_non_valida' : 'codifica_non_valida');
const uguali = (a, b) => completa(a) && completa(b) && a.commessa === b.commessa && a.fase === b.fase && a.attivita === b.attivita && a.lavorazione === b.lavorazione;
const codificaDi = e => ({ commessa: e.Commessa || '', fase: e.Fase || '', attivita: e.Attivita || '', lavorazione: (e.Lavorazione || '').trim() });

// Gli eventi che contano per le fatture del giro: quelli del giro e, prima, l'ULTIMA autorizzazione
// registrata in un giro di prima per ciascuna fattura (archivio.quadro, insieme «precedente»). Una
// fattura autorizzata o non autorizzata e registrata non torna «da fare» nel giro dopo; rinviata sì
// (il giro dopo la ripropone). Responsabile App, 21/12/2026 ~17:25 (B2, punto 4): «come
// VistaDaPagare», nessuna rotta, colonna o vista nuova, nessuna scrittura.
export function eventiDelGiro(q) {
  const ultima = new Map();
  for (const e of q.precedenti || []) ultima.set(e.Chiave, e);
  const prima = [...ultima.values()].filter(e => e.Decisione !== 'Rinviata').map(e => ({ ...e, DaGiroPrima: true }));
  return [...prima, ...(q.decisioni || [])];
}

// Le righe che portano una codifica già decisa. Ne basta una perché la fattura sia già codificata: le altre
// (di solito a importo zero: descrizioni, riferimenti) il giro le lascia senza fonte e non contano.
const conDecisa = (f, sintesi) => sintesi.filter(g => eDecisa(f, g.FonteProposta));
// La codifica già decisa si vede quando tutte le righe che la portano hanno la commessa, o sono divise (il
// giro scrive nel dubbio fra cosa).
const decisaVisibile = g => Boolean(g.Commessa || /codifica divisa/i.test(g.Dubbio || ''));

// L'evento di codifica rifiutato dal giro sotto un'autorizzazione, o null: quando fu data (`fino`: il suo posto fra
// gli eventi della fattura, in ordine di tempo) la codifica dell'app in vigore lo comprendeva. Quell'autorizzazione
// non vale più, nemmeno dopo una codifica nuova: chi autorizza non l'aveva vista.
function rifiutataSotto(miei, fino, righe) {
  let vigore = new Map();
  for (const e of miei.slice(0, fino)) {
    if (e.Tipo !== 'Codifica') continue;
    if (e.NumeroLinea === 0) vigore = new Map();
    vigore.set(e.NumeroLinea, e);
  }
  // Corretta riga per riga su tutte le righe: quella di tutta la fattura non conta più.
  if (vigore.has(0) && righe > 0 && vigore.size - 1 >= righe) vigore.delete(0);
  return [...vigore.values()].find(e => e.Recepimento === 'Rifiutata') || null;
}

// «Già autorizzata» (Responsabile App, 28/12/2026): autorizzata fuori dall'app (in chat), senza eventi qui. La dice
// `StatoFattura`, che scrive solo il giro, con gli stessi due valori di VistaDaPagare. Vale se l'ultima autorizzazione
// dell'app non è un'«Autorizzata» (quella resta la sua, con chi l'ha data) e non è più recente: scritta dopo
// l'aggiornamento della fattura (`AggiornataIl`), o non ancora letta dal giro, prevale. Senza `AggiornataIl` resta già
// autorizzata. Non si autorizza una seconda volta: il giro la rimanderebbe alla contabilità.
const STATI_GIA_AUTORIZZATA = ['autorizzata, ancora da pagare', 'scaduta, autorizzata'];
function autorizzataFuori(f, aut) {
  if (!STATI_GIA_AUTORIZZATA.includes(String(f.StatoFattura || '').trim().toLowerCase())) return false;
  if (!aut) return true;
  return aut.Decisione !== 'Autorizzata' && aut.Recepimento !== 'Nuova' && !(Date.parse(aut.Quando) > Date.parse(f.AggiornataIl));
}

// Lo stato di una fattura nel giro, dagli eventi dell'app (in ordine di tempo) e dalle righe in breve
// (`sintesi`: archivio.quadro, le voci di quella fattura).
//   decisione      l'ultima autorizzazione valida (non rifiutata dal giro, né decaduta con la sua codifica), o null
//   giaAutorizzata autorizzata fuori dall'app (autorizzataFuori): `decisione` è «Autorizzata», senza persona né evento
//   decaduta       l'ultima decisione era un'autorizzazione e il giro ha rifiutato la codifica che c'era sotto
//                  (mai per le registrate in Matrix)
//   codifica       per riga (0 = tutta) l'ultima codifica valida data nell'app
//   bloccata       la codifica non si cambia più: registrata in Matrix, già data al giro, o data
//                  nell'app e già recepita dal giro. Finché l'evento è «Nuova» si può correggere
//   aspettaGiro    la codifica data nell'app non è ancora tutta «Registrata»: è un'informazione, si autorizza lo stesso
//   codificaRifiutata  il giro ha rifiutato l'ultima codifica dell'app e non ce n'è una nuova: si codifica di nuovo prima
//                  di autorizzare, anche se ce n'era una buona registrata prima (Fatture, 23/12/2026 00:36: il giro
//                  rifiuterebbe l'autorizzazione). Non vale per le registrate in Matrix, che non si ricodificano
//   visibile       la codifica che c'è si vede: senza, non si autorizza
//   stato          uno solo per fattura (STATI): la somma torna sempre
//   registrazione  'in-registrazione' se un evento aspetta il giro; 'rifiutata' se l'ultimo
//                  è stato rifiutato, o decaduto; 'registrata' se tutti sono registrati; null senza eventi
export function statoFattura(f, eventi, sintesi = []) {
  const righe = sintesi.reduce((n, g) => n + g.Righe, 0);
  const miei = eventi.filter(e => e.Chiave === f.Chiave);
  const validi = miei.filter(e => e.Recepimento !== 'Rifiutata');
  // Registrata in Matrix la codifica dell'app non conta più: rifiutata, non fa cadere l'autorizzazione (Fatture, 23/12/2026
  // 09:39). Se no la fattura tornerebbe da autorizzare e la procedura, che l'autorizzazione la conta, darebbe sempre 52014.
  // Decaduta l'ultima autorizzazione non si torna a una decisione di prima: era già stata cambiata.
  const iUltima = miei.map(e => e.Tipo).lastIndexOf('Autorizzazione');
  const sotto = !f.RegistrataMatrix && iUltima >= 0 && miei[iUltima].Decisione === 'Autorizzata' && !miei[iUltima].DaGiroPrima ? rifiutataSotto(miei, iUltima, righe) : null;
  const aut = sotto ? null : validi.filter(e => e.Tipo === 'Autorizzazione').pop() || null;
  const codifica = {};
  for (const e of validi) {
    if (e.Tipo !== 'Codifica') continue;
    // Una codifica di tutta la fattura prende il posto di quelle per riga; una per riga vale
    // per la sua riga, e le altre restano con quella di tutta la fattura (vale l'ultima).
    if (e.NumeroLinea === 0) for (const k of Object.keys(codifica)) delete codifica[k];
    codifica[e.NumeroLinea] = codificaDi(e);
  }
  const rifiutata = f.RegistrataMatrix ? null : rifiutataSotto(miei, miei.length, righe);
  const coperte = codifica[0] ? righe : Object.keys(codifica).length;
  const daApp = !rifiutata && righe > 0 && coperte >= righe;
  const recepita = daApp && validi.some(e => e.Tipo === 'Codifica' && e.Recepimento === 'Registrata');
  const aspettaGiro = daApp && validi.some(e => e.Tipo === 'Codifica' && e.Recepimento !== 'Registrata');
  const decise = conDecisa(f, sintesi);
  const giaData = Boolean(f.RegistrataMatrix) || (!rifiutata && (f.Blocco === 'PreautorizzateBCD' || decise.length > 0
    || (f.Blocco === 'Eccezioni' && ECCEZIONE_CODIFICATA.test(String(f.MotivoBlocco || '').trim()))));
  const bloccata = giaData || recepita;
  const codificata = daApp || giaData;
  const ultimo = miei[miei.length - 1] || null;
  const appenaDecaduta = Boolean(sotto) && iUltima === miei.length - 1;
  let registrazione = null;
  if (appenaDecaduta) registrazione = 'rifiutata';
  else if (miei.some((e, i) => e.Recepimento === 'Nuova' && !(sotto && i === iUltima))) registrazione = 'in-registrazione';
  else if (ultimo && ultimo.Recepimento === 'Rifiutata') registrazione = 'rifiutata';
  else if (ultimo) registrazione = 'registrata';
  const giaAutorizzata = autorizzataFuori(f, aut);
  // La decisione dell'app che vale: nessuna, se la fattura è stata autorizzata fuori dopo.
  const sua = giaAutorizzata ? null : aut;
  const automatica = !giaAutorizzata && !aut && f.Blocco === 'AAutomatica';
  const decisione = giaAutorizzata ? 'Autorizzata' : sua ? sua.Decisione : (automatica ? 'AutorizzataAutomatica' : null);
  // Una fattura senza codifica resta da codificare anche se è già autorizzata o non autorizzata: la
  // codifica serve alla contabilità per registrarla. Solo «Rinvia» la toglie dal giro di oggi.
  const stato = decisione === 'Rinviata' ? 'rinviata' : !codificata ? 'da-codificare'
    : !decisione ? 'da-autorizzare' : decisione === 'NonAutorizzata' ? 'non-autorizzata' : 'autorizzata';
  return {
    decisione,
    giaAutorizzata,
    motivo: sua ? testo(sua.Motivo, MOTIVO_MAX) : '',
    nota: sua ? testo(sua.Nota, NOTA_MAX) : '',
    decisaDa: sua ? testo(sua.Persona, 120) : '',
    decisaIl: sua ? sua.Quando : '',
    decisioneEvento: sua ? sua.IdEvento : '',
    righe,
    codifica,
    daApp,
    codificata,
    bloccata,
    aspettaGiro,
    decaduta: Boolean(sotto),
    codificaRifiutata: Boolean(rifiutata),
    visibile: daApp || (decise.length > 0 && decise.every(decisaVisibile)),
    stato,
    registrazione,
    motivoRifiuto: appenaDecaduta ? testo(sotto.MotivoRifiuto, 400) : ultimo && ultimo.Recepimento === 'Rifiutata' ? testo(ultimo.MotivoRifiuto, 400) : '',
    daFare: stato === 'da-codificare' || stato === 'da-autorizzare',
  };
}

// I numeri delle righe di una voce della sintesi (`Linee`: «1,2,5»).
const lineeDi = g => String(g.Linee || '').split(',').filter(Boolean).map(Number);

// La codifica in breve per l'elenco: quella data nell'app se c'è, se no quella delle righe (già
// decisa o proposta; se una riga porta quella già decisa, contano solo le righe che la portano). Una voce
// per ogni codifica diversa, con quante righe la portano e quali (`linee`). Con una codifica di tutta la fattura e correzioni per
// riga, quella generale vale solo per le righe non corrette.
function codificaInBreve(f, s, sintesi) {
  const voci = [];
  const metti = (c, linee) => {
    if (!linee.length || (!c.commessa && !c.fase && !c.attivita && !c.lavorazione)) return;
    const v = voci.find(x => ['commessa', 'fase', 'attivita', 'lavorazione'].every(k => x[k] === c[k]));
    if (v) v.linee.push(...linee); else voci.push({ ...c, linee: [...linee] });
  };
  const altre = sintesi.flatMap(lineeDi).filter(n => !s.codifica[n]);
  if (s.daApp) for (const [n, c] of Object.entries(s.codifica)) metti(c, n === '0' ? altre : [Number(n)]);
  else {
    const decise = conDecisa(f, sintesi);
    for (const g of decise.length ? decise : sintesi) metti(proposta(g), lineeDi(g));
  }
  return voci.map(({ linee, ...c }) => ({ ...c, righe: linee.length, linee: linee.sort((a, b) => a - b) }));
}
// La codifica in breve e il suo dubbio come testo solo, per dire se ciò che si è visto a video è ancora quello di
// adesso; null se manca un pezzo (una pagina di prima, che non manda le righe o il dubbio). Contano anche le righe di
// ogni voce: le stesse codifiche scambiate fra due righe spostano gli importi. Il dubbio porta le codifiche divise.
const VOCI_MAX = 500;
const DUBBIO_MAX = 4000;
function improntaCodifica(voci, dubbio) {
  if (!Array.isArray(voci) || voci.length > VOCI_MAX || voci.some(v => !v || typeof v !== 'object' || !Array.isArray(v.linee))) return null;
  if (typeof dubbio !== 'string') return null;
  return [...voci.map(v => [...['commessa', 'fase', 'attivita', 'lavorazione'].map(k => testo(v[k])), Number(v.righe) || 0, v.linee.map(Number).sort((a, b) => a - b).join(',')].join('|')).sort(), testo(dubbio, DUBBIO_MAX)].join('\n');
}
// Il dubbio che il giro scrive sulla codifica («dubbio: … | motivo del colore»), senza la parola «dubbio».
const dubbioDi = sintesi => [...new Set(sintesi.map(g => testo(g.Dubbio, 400).replace(/^dubbio:\s*/i, '').split(' | ')[0]).filter(Boolean))].join('; ');
const dubbioVisto = (s, sintesi) => (s.daApp ? '' : dubbioDi(sintesi));
// L'evento della codifica dell'app che si vede adesso (`CodificaVista` della procedura): l'ultimo del giro, recepito o no;
// testo vuoto se la codifica viene dal giro. Viene dalla stessa lettura dell'impronta confrontata con ciò che la persona ha
// visto. Conta l'ordine della lettura (`ORDER BY Quando`), non l'ora riletta qui, che è troncata al secondo. Le codifiche
// dei giri di prima non contano: la procedura guarda solo questo giro.
export function codificaVista(q, chiave) {
  const ultima = (q.decisioni || []).filter(x => x.Chiave === chiave && x.Tipo === 'Codifica').pop();
  return ultima ? ultima.IdEvento : '';
}
// La decisione di adesso non è fra quelle che chi autorizza conosce: un altro ha rinviato o rifiutato intanto (Responsabile
// App, 23/12/2026). `viste`: l'evento che aveva davanti (`decisioneEvento`, '' se nessuno) e gli idEvento dei propri
// rinvii e rifiuti dati da quella pagina. Si confronta l'evento e non la parola: un secondo rinvio, con un'altra nota, è una
// decisione nuova. Fra la lettura e la scrittura resta scoperto: la procedura ferma solo una seconda autorizzazione.
const VISTE_MAX = 100;
const visteValide = v => Array.isArray(v) && v.length > 0 && v.length <= VISTE_MAX && v.every(x => x === '' || (typeof x === 'string' && ID_UUID.test(x)));
const decisioneCambiata = (viste, adesso, chiave) => !viste.some(x => x === adesso || (x !== '' && idDerivato(x, chiave, 'Autorizzazione') === adesso));
const improntaDiAdesso = (f, s, sintesi) => improntaCodifica(codificaInBreve(f, s, sintesi), dubbioVisto(s, sintesi));

// Una fattura è pagata se StatoFattura (letto da VistaCoda) vale «Pagata»; senza il dato non si dice pagata.
export const pagataDi = f => String((f && f.StatoFattura) || '').trim().toLowerCase() === 'pagata';

// Nota di credito: non ha un termine, la sua «scadenza» è la data del documento (risposta delle Fatture, 28/12/2026). Il
// tipo è il secondo pezzo della chiave (IdFiscale|TipoDocumento|Anno|Numero), perché VistaCoda non porta TipoDocumento;
// in più vale StatoFattura «Nota di credito», che copre i TD01 negativi trattati così. Il segno dell'importo non si guarda.
const TIPI_NOTA_CREDITO = ['TD04', 'TD08'];
export const notaCreditoDi = f => {
  const pezzi = String((f && f.Chiave) || '').split('|');
  return (pezzi.length >= 4 && TIPI_NOTA_CREDITO.includes(pezzi[1].trim().toUpperCase()))
    || String((f && f.StatoFattura) || '').trim().toLowerCase() === 'nota di credito';
};

export function vistaFattura(f, eventi, sintesi) {
  const s = statoFattura(f, eventi, sintesi);
  return {
    chiave: f.Chiave,
    societa: f.Societa,
    fornitore: f.Fornitore,
    partitaIva: f.PartitaIva,
    numero: f.Numero,
    data: f.DataFattura,
    imponibile: f.Imponibile,
    totale: f.Totale,
    scadenza: f.Scadenza,
    arrivoIl: f.ArrivoIl,
    fonteArrivo: f.FonteArrivo,
    famiglia: f.Famiglia || '',
    blocco: f.Blocco,
    motivoBlocco: testo(f.MotivoBlocco, 400),
    daGuardare: testo(f.DaGuardare, 400),
    protocollo: f.Protocollo || '',
    statoPagamento: f.StatoPagamento || '',
    // «Pagata»: lo dice StatoFattura (comprende «pagata» e «pagata all'origine» di StatoPagamento); se la vista non lo porta, tutto come prima.
    pagata: pagataDi(f),
    // La sua data non è un termine: l'app non la dice scaduta; se il campo manca, tutto come prima.
    notaCredito: notaCreditoDi(f),
    registrataMatrix: Boolean(f.RegistrataMatrix),
    copia: Boolean(f.CopiaLeggibile),
    righe: s.righe,
    stato: s.stato,
    bloccata: s.bloccata,
    codificaVisibile: s.visibile,
    aspettaGiro: s.aspettaGiro,
    codifica: codificaInBreve(f, s, sintesi),
    // La proposta ha tutto ciò che serve per confermarla (il master lo ricontrolla la scrittura).
    propostaCompleta: !s.codificata && s.righe > 0 && sintesi.every(g => completa(proposta(g))),
    dubbio: dubbioVisto(s, sintesi),
    rosse: sintesi.reduce((n, g) => n + g.Rosse, 0),
    gialle: sintesi.reduce((n, g) => n + g.Gialle, 0),
    decisione: s.decisione,
    giaAutorizzata: s.giaAutorizzata,
    motivo: s.motivo,
    nota: s.nota,
    decisaDa: s.decisaDa,
    decisaIl: s.decisaIl,
    decisioneEvento: s.decisioneEvento,
    codificata: s.codificata,
    registrazione: s.registrazione,
    motivoRifiuto: s.motivoRifiuto,
    decaduta: s.decaduta,
    daFare: s.daFare,
  };
}

const vistaGiro = g => (g ? {
  id: g.IdGiro, codice: g.CodiceGiro || '', tipo: g.Tipo, apertoIl: g.ApertoIl, aggiornatoIl: g.AggiornatoIl, chiusoIl: g.ChiusoIl, aperto: !g.ChiusoIl, esitoChiusura: testo(g.EsitoChiusura, 400),
} : null);
const vistaRichiesta = r => ({
  id: r.IdRichiesta, tipo: r.Tipo, idGiro: r.IdGiro, persona: testo(r.Persona, 120), quando: r.Quando, stato: r.Stato, esito: testo(r.Esito, 400), aggiornataIl: r.AggiornataIl,
});
const vistaEvento = e => ({
  quando: e.Quando, persona: testo(e.Persona, 120), tipo: e.Tipo, numeroLinea: e.NumeroLinea, decisione: e.Decisione || '', motivo: testo(e.Motivo, MOTIVO_MAX),
  nota: testo(e.Nota, NOTA_MAX), commessa: e.Commessa || '', fase: e.Fase || '', attivita: e.Attivita || '', lavorazione: (e.Lavorazione || '').trim(),
  origine: e.Origine || '', recepimento: e.Recepimento, motivoRifiuto: testo(e.MotivoRifiuto, 400),
  giroPrima: Boolean(e.DaGiroPrima),
});

export function numeriDelGiro(fatture) {
  const quante = stato => fatture.filter(f => f.stato === stato).length;
  return {
    fatture: fatture.length,
    daFare: quante('da-codificare') + quante('da-autorizzare'),
    daCodificare: quante('da-codificare'),
    daAutorizzare: quante('da-autorizzare'),
    autorizzate: quante('autorizzata'),
    nonAutorizzate: quante('non-autorizzata'),
    rinviate: quante('rinviata'),
    inRegistrazione: fatture.filter(f => f.registrazione === 'in-registrazione').length,
    rifiutate: fatture.filter(f => f.registrazione === 'rifiutata').length,
  };
}

// Il riepilogo per società che si mostra prima di chiudere il giro.
export function riepilogoPerSocieta(fatture) {
  const per = new Map();
  const CAMPO = { 'da-codificare': 'daCodificare', 'da-autorizzare': 'daAutorizzare', autorizzata: 'autorizzate', 'non-autorizzata': 'nonAutorizzate', rinviata: 'rinviate' };
  for (const f of fatture) {
    if (!per.has(f.societa)) per.set(f.societa, { societa: f.societa, fatture: 0, daCodificare: 0, daAutorizzare: 0, autorizzate: 0, nonAutorizzate: 0, rinviate: 0, daFare: 0, daPagare: 0 });
    const s = per.get(f.societa);
    s.fatture += 1;
    s[CAMPO[f.stato]] += 1;
    if (f.stato === 'autorizzata' && !f.pagata) s.daPagare = Math.round((s.daPagare + Number(f.totale || 0)) * 100) / 100;
    if (f.daFare) s.daFare += 1;
  }
  return [...per.values()].sort((a, b) => a.societa.localeCompare(b.societa, 'it'));
}
// Le fatture del giro come le vede l'app, dalla lettura dell'archivio.
const sintesiDi = (q, chiave) => (q.sintesi || []).filter(g => g.Chiave === chiave);
function fattureDi(q) {
  const eventi = eventiDelGiro(q);
  const per = new Map();
  for (const g of q.sintesi || []) { if (!per.has(g.Chiave)) per.set(g.Chiave, []); per.get(g.Chiave).push(g); }
  return q.coda.map(f => vistaFattura(f, eventi, per.get(f.Chiave) || []));
}

const NUMERI_MS = 3000;
export function creaGiroFatture({
  identita, archivio, copie = null, notifiche = null, token, ora = () => Date.now(), statoFatture = null,
}) {
  // Il numero di riga delle fatture nello Stato fatture, per il collegamento alla loro scheda: Map chiave → numero.
  // `statoFatture(chiavi)` le legge dove le legge già lo Stato fatture. Solo per chi quella scheda la può aprire. Se non
  // risponde, o ci mette troppo, la schermata arriva lo stesso, senza collegamento.
  async function numeriDiRiga(c, chiavi, log) {
    if (!statoFatture || chiavi.length === 0 || !(c.supervisiona || []).includes('validazione-fatture')) return new Map();
    let timer;
    try {
      const righe = await Promise.race([
        statoFatture(chiavi),
        new Promise((_, no) => { timer = setTimeout(() => no(new Error(`nessuna risposta in ${NUMERI_MS} ms`)), NUMERI_MS); }),
      ]);
      return new Map(righe.filter(r => r.id).map(r => [r.chiave, r.id]));
    } catch (e) {
      log.registra('numeri di riga', e);
      return new Map();
    } finally {
      clearTimeout(timer);
    }
  }
  let sceltePronte = null;

  async function chi(d, log) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'corpo' }) };
    if (!tokenValido(token, d.token)) return { rifiuto: risposta(401, { esito: 'token_non_valido' }) };
    if (!AZIONI_GIRO_FATTURE.includes(d.azione)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'azione' }) };
    if (!identita) return { rifiuto: risposta(500, { esito: 'errore_identita' }) };
    const v = await identita.verifica(d, { log });
    if (v.rifiuto) return v;
    let c;
    try {
      c = await identita.contestoDi(v.riga);
    } catch (e) {
      log.registra('persone_lettura', e);
      return { rifiuto: risposta(500, { esito: 'errore_telefoni' }) };
    }
    if (c.persona && !c.persona.attiva) return { rifiuto: risposta(403, { esito: 'persona_non_attiva' }) };
    // Solo dispositivi registrati con una persona: ogni decisione si firma col nome.
    if (!c.registrato) return { rifiuto: risposta(403, { esito: 'dispositivo_non_registrato' }) };
    const livelli = c.livelli || {};
    const giro = almeno(livelli, MODULO_GIRO, 'lavora');
    const autorizza = almeno(livelli, MODULO_GIRO, 'supervisiona');
    const pagare = almeno(livelli, MODULO_PAGARE, 'vede');
    if (!giro && !pagare) return { rifiuto: risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO }) };
    await identita.ultimoUso(v.riga, log);
    return { contesto: { ...c, giro, autorizza, pagare } };
  }

  // Lo stato e l'esito di un errore dell'archivio, della chiamata intera o di una fattura sola nel blocco.
  const esitoErrore = (e, log, passo) => {
    log.registra(passo, e);
    const rifiuto = e && RIFIUTI_PROCEDURE[e.number];
    // Un rifiuto sulla codifica che qui era passata: le scelte lette prima sono cambiate, si rileggono.
    if (rifiuto && rifiuto.stato === 400) sceltePronte = null;
    if (rifiuto) return rifiuto;
    const caso = causaErroreDecisioni(e);
    return { stato: caso === 'occupato' || caso === 'dato_non_disponibile' ? 503 : 502, esito: caso === 'errore_lista' ? 'dato_non_disponibile' : caso };
  };
  const guasto = (e, log, passo) => {
    const { stato, esito } = esitoErrore(e, log, passo);
    return risposta(stato, { esito });
  };

  async function leggiScelte() {
    if (!sceltePronte || ora() - sceltePronte.quando > SCELTE_VALIDE_MS) {
      const s = await archivio.scelte();
      const chiavi = new Set(s.lavorazioni.map(l => `${l.fase}|${l.attivita}|${l.codice}`));
      const commesse = new Set((s.commesse || []).map(x => String(x).toUpperCase()));
      const fasi = new Set(s.fasi || []);
      const generali = new Set(s.fasiGenerali || []);
      // Le fasi ammesse per commessa servono solo al controllo; all'app non si mandano.
      const { fasiAmmesse = null, ...perApp } = s;
      const ammesse = fasiAmmesse && fasiAmmesse.length ? new Set(fasiAmmesse.map(x => `${x.commessa}|${x.fase}`)) : null;
      sceltePronte = { quando: ora(), scelte: perApp, chiavi, commesse, fasi, generali, ammesse };
    }
    return sceltePronte;
  }

  async function conta(c, log) {
    const fuori = { esito: 'ok', giro: null, daPagare: null };
    try {
      if (c.giro) {
        const q = await archivio.quadro();
        const n = q.giro && !q.giro.ChiusoIl ? numeriDelGiro(fattureDi(q)) : { daFare: 0, daCodificare: 0 };
        // Chi codifica soltanto conta le sue: quelle senza codifica.
        fuori.giro = { aperto: Boolean(q.giro && !q.giro.ChiusoIl), id: q.giro ? q.giro.IdGiro : null, daFare: c.autorizza ? n.daFare : n.daCodificare };
      }
      if (c.pagare) fuori.daPagare = (await archivio.daPagare()).righe.length;
    } catch (e) {
      if (causaErroreDecisioni(e) === 'tabella_non_trovata') {
        // Le tabelle che non ci sono ancora (prima che le crei Francesco): il modulo non si
        // vede e nessun errore a video, come per le Decisioni.
        log.registra('conta', e);
        return risposta(200, { esito: 'ok', giro: null, daPagare: null, tabelle: false });
      }
      return guasto(e, log, 'conta');
    }
    return risposta(200, fuori);
  }

  async function giro(c, p, log) {
    if (!c.giro) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO });
    let q;
    try {
      q = await archivio.quadro({ idGiro: Number.isSafeInteger(Number(p.idGiro)) && Number(p.idGiro) > 0 ? Number(p.idGiro) : null });
    } catch (e) {
      return guasto(e, log, 'giro');
    }
    const fatture = fattureDi(q);
    log.accesso(`giro persona=${c.persona.id} giro=${q.giro ? q.giro.IdGiro : '-'} fatture=${fatture.length}`);
    return risposta(200, {
      esito: 'ok',
      giro: vistaGiro(q.giro),
      fatture,
      numeri: numeriDelGiro(fatture),
      perSocieta: riepilogoPerSocieta(fatture),
      richieste: q.richieste.map(vistaRichiesta),
      autorizza: c.autorizza,
      persona: { id: c.persona.id, firma: firmaDi(c.persona) },
    });
  }

  async function scheda(c, p, log) {
    if (!c.giro) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO });
    const chiave = testo(p.chiave, 200);
    if (!CHIAVE.test(chiave)) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    let q;
    let numeri;
    try {
      [q, numeri] = await Promise.all([
        archivio.quadro({ idGiro: Number(p.idGiro) > 0 ? Number(p.idGiro) : null, conRighe: true, chiave }),
        numeriDiRiga(c, [chiave], log),
      ]);
    } catch (e) {
      return guasto(e, log, 'scheda');
    }
    const f = q.coda.find(x => x.Chiave === chiave);
    if (!f) return risposta(404, { esito: 'fattura_non_trovata' });
    const righe = q.righe.filter(r => r.Chiave === chiave);
    const s = statoFattura(f, eventiDelGiro(q), sintesiDi(q, chiave));
    return risposta(200, {
      esito: 'ok',
      giro: vistaGiro(q.giro),
      fattura: vistaFattura(f, eventiDelGiro(q), sintesiDi(q, chiave)),
      ...(numeri.has(chiave) ? { idStatoFatture: numeri.get(chiave) } : {}),
      righe: righe.map(r => ({
        numeroLinea: r.NumeroLinea,
        descrizione: testo(r.Descrizione, 1000),
        quantita: r.Quantita,
        um: r.UM || '',
        importo: r.Importo,
        proposta: { ...proposta(r), fonte: r.FonteProposta || '' },
        codifica: s.codifica[r.NumeroLinea] || s.codifica[0] || null,
        decisa: eDecisa(f, r.FonteProposta), // la «proposta» di questa riga è una codifica già decisa
        colore: r.Colore || '',
        motivo: testo(r.Motivo, 400),
      })),
      storia: eventiDelGiro(q).filter(e => e.Chiave === chiave).map(vistaEvento),
      autorizza: c.autorizza,
    });
  }

  async function scelte(c, log) {
    if (!c.giro) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO });
    try {
      const { scelte: s } = await leggiScelte();
      return risposta(200, { esito: 'ok', ...s });
    } catch (e) {
      return guasto(e, log, 'scelte');
    }
  }

  // Gli eventi di codifica di una fattura dalle righe codificate a video. Se tutte le righe
  // hanno la stessa codifica diventa una riga sola, NumeroLinea 0 (come Codifica2026.csv).
  function eventiCodifica(idAzione, f, righe, codifica, comune) {
    const perLinea = new Map(codifica.map(x => [x.numeroLinea, x]));
    const tutte = perLinea.has(0) ? righe.map(r => ({ ...perLinea.get(0), numeroLinea: r.NumeroLinea })) : [...perLinea.values()];
    const unica = perLinea.has(0) || (tutte.length === righe.length && righe.length > 0 && tutte.every(x => uguali(x, tutte[0])));
    if (unica && tutte.length === 0) tutte.push({ ...perLinea.get(0) });
    const origineDi = (val, rr) => {
      const prop = rr.map(proposta);
      if (prop.every(x => !completa(x))) return 'Scritta';
      return prop.every(x => uguali(x, val)) ? 'Confermata' : 'Corretta';
    };
    if (unica) {
      const v = tutte[0];
      return [{
        ...comune, IdEvento: idDerivato(idAzione, f.Chiave, 'Codifica', 0), Chiave: f.Chiave, NumeroLinea: 0, Tipo: 'Codifica',
        Commessa: v.commessa, Fase: v.fase, Attivita: v.attivita, Lavorazione: v.lavorazione, Importo: f.Imponibile.toFixed(2), Origine: origineDi(v, righe),
      }];
    }
    return tutte.map(v => {
      const r = righe.find(x => x.NumeroLinea === v.numeroLinea);
      return {
        ...comune, IdEvento: idDerivato(idAzione, f.Chiave, 'Codifica', v.numeroLinea), Chiave: f.Chiave, NumeroLinea: v.numeroLinea, Tipo: 'Codifica',
        Commessa: v.commessa, Fase: v.fase, Attivita: v.attivita, Lavorazione: v.lavorazione, Importo: Number(r.Importo).toFixed(2), Origine: origineDi(v, [r]),
      };
    });
  }

  // Controlla una codifica arrivata dall'app; restituisce { codifica } o { rifiuto }.
  // Dal 18/12/2026 (decisione del Responsabile App): la commessa deve essere fra quelle del gruppo;
  // un codice scritto a mano e inventato non entra (dato unico: nessuna commessa nasce nell'app).
  // Dalla 0.71.0 l'elenco è quello del database (`scelte().commesse`, fatture.VistaCommesse con
  // SceltaInCodifica = 1), l'unico: anche le proposte del giro ci stanno (le righe hanno la commessa
  // legata a gruppo.Commesse), e un «altro nome» (SNZ) non si sceglie, come nella procedura.
  // Dal 18/12/2026 (Francesco): UFF senza attività né lavorazione, fase di ambito generale del master (codificaBuona).
  function codificaValida(lista, righe, { chiavi = new Set(), fasi = new Set(), generali = new Set(), commesse = new Set(), ammesse = null } = {}) {
    if (!Array.isArray(lista) || lista.length === 0) return { codifica: [] };
    if (lista.length > Math.max(1, righe.length)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'codifica' }) };
    const viste = new Set();
    const fuori = [];
    for (const x of lista) {
      if (!x || typeof x !== 'object') return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'codifica' }) };
      const n = Number(x.numeroLinea);
      if (!Number.isSafeInteger(n) || n < 0 || viste.has(n) || (n > 0 && !righe.some(r => r.NumeroLinea === n))) {
        return { rifiuto: risposta(400, { esito: 'riga_non_valida', numeroLinea: x.numeroLinea }) };
      }
      viste.add(n);
      const v = {
        numeroLinea: n, commessa: testo(x.commessa, 20).toUpperCase(), fase: testo(x.fase, 60), attivita: testo(x.attivita, 120), lavorazione: testo(x.lavorazione, 8).toUpperCase(),
      };
      if (!COMMESSA.test(v.commessa)) return { rifiuto: risposta(400, { esito: 'commessa_non_valida', numeroLinea: n }) };
      if (!commesse.has(v.commessa)) {
        return { rifiuto: risposta(400, { esito: 'commessa_non_trovata', numeroLinea: n }) };
      }
      if (!codificaBuona(v, { chiavi, fasi, generali, ammesse })) {
        return { rifiuto: risposta(400, { esito: esitoCodifica(v, { fasi, generali, ammesse }), numeroLinea: n }) };
      }
      fuori.push(v);
    }
    if (viste.has(0) && viste.size > 1) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'codifica' }) };
    return { codifica: fuori };
  }

  const comuneDi = (c, d, idGiro) => ({
    IdGiro: idGiro, Persona: firmaDi(c.persona), IdPersona: c.persona.id, Dispositivo: testo(d.impronta, DISPOSITIVO_MAX),
    Commessa: null, Fase: null, Attivita: null, Lavorazione: null, Importo: null, Origine: null, Decisione: null, Motivo: null, Nota: null,
  });

  // Gli eventi di questa stessa azione già scritti (risposta persa e «Riprova»): l'id nasce dall'azione.
  const giaScritti = (q, idAzione, chiave, tipo) => (q.decisioni || []).filter(x => x.Chiave === chiave && x.Tipo === tipo
    && x.IdEvento === idDerivato(idAzione, chiave, tipo, ...(tipo === 'Codifica' ? [x.NumeroLinea] : [])));

  async function decidi(c, d, p, log) {
    if (!c.giro) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO });
    if (!ID_UUID.test(String(p.idEvento || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idEvento' });
    const chiave = testo(p.chiave, 200);
    if (!CHIAVE.test(chiave)) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    const decisione = p.decisione === undefined || p.decisione === null || p.decisione === '' ? null : String(p.decisione);
    if (decisione !== null && !DECISIONI.includes(decisione)) return risposta(400, { esito: 'payload_incompleto', campo: 'decisione' });
    if (decisione !== null && !c.autorizza) return risposta(403, { esito: 'non_autorizza' });
    const motivo = testo(p.motivo, MOTIVO_MAX + 1);
    const nota = testo(p.nota, NOTA_MAX + 1);
    if (motivo.length > MOTIVO_MAX) return risposta(400, { esito: 'motivo_lungo', massimo: MOTIVO_MAX });
    if (nota.length > NOTA_MAX) return risposta(400, { esito: 'nota_lunga', massimo: NOTA_MAX });
    if (!testoValido(motivo) || !testoValido(nota)) return risposta(400, { esito: 'payload_incompleto', campo: 'testo' });
    if (decisione === 'NonAutorizzata' && !motivo) return risposta(400, { esito: 'motivo_obbligatorio' });
    if (decisione === 'Rinviata' && !nota) return risposta(400, { esito: 'nota_obbligatoria' });
    if (decisione === null && !(Array.isArray(p.codifica) && p.codifica.length)) return risposta(400, { esito: 'payload_incompleto', campo: 'codifica' });
    // «Due conferme separate» (Francesco, 22/12/2026): la codifica e la decisione non viaggiano insieme.
    if (decisione !== null && Array.isArray(p.codifica) && p.codifica.length) return risposta(400, { esito: 'due_conferme' });
    // Si scrive solo ciò che si è visto: chi autorizza manda la codifica che aveva davanti.
    const conVista = p.vista !== undefined && p.vista !== null;
    const vista = conVista ? improntaCodifica(p.vista, p.dubbio) : null;
    if ((conVista || decisione === 'Autorizzata') && vista === null) return risposta(400, { esito: 'payload_incompleto', campo: 'vista' });
    // E la decisione che aveva davanti. Un'app di prima non la manda: si fa come prima.
    const conDecisione = decisione === 'Autorizzata' && p.decisioneVista !== undefined && p.decisioneVista !== null;
    if (conDecisione && !visteValide(p.decisioneVista)) return risposta(400, { esito: 'payload_incompleto', campo: 'decisioneVista' });

    let q;
    let sc;
    try {
      q = await archivio.quadro({ conRighe: true, chiave });
      if (Array.isArray(p.codifica) && p.codifica.length) sc = await leggiScelte();
    } catch (e) {
      return guasto(e, log, 'decidi lettura');
    }
    if (!q.giro || q.giro.ChiusoIl) return risposta(409, { esito: 'giro_chiuso' });
    const f = q.coda.find(x => x.Chiave === chiave);
    if (!f) return risposta(404, { esito: 'fattura_non_trovata' });
    const righe = q.righe.filter(r => r.Chiave === chiave);
    const sintesi = sintesiDi(q, chiave);
    const prima = statoFattura(f, eventiDelGiro(q), sintesi);
    if (giaScritti(q, p.idEvento, chiave, decisione ? 'Autorizzazione' : 'Codifica').length) {
      return risposta(200, { esito: 'ok', scritte: 0, gia: true, fattura: vistaFattura(f, eventiDelGiro(q), sintesi) });
    }
    if (decisione === null && prima.bloccata) return risposta(409, { esito: 'codifica_bloccata' });
    // L'autorizzazione di una persona vale sulla codifica che ha visto: finché è attiva la codifica non si corregge,
    // prima si rinvia o non si autorizza (scelta A del Responsabile App, 23/12/2026). Il giro non guarda quale codifica
    // c'era sotto (Fatture, 23/12/2026 00:36). L'autorizzazione automatica del giro non ferma niente.
    if (decisione === null && prima.codificata && prima.decisione === 'Autorizzata') return risposta(409, { esito: 'codifica_autorizzata' });
    // Autorizzata fuori dall'app: un caso suo, prima di guardare la codifica.
    if (decisione === 'Autorizzata' && prima.giaAutorizzata) return risposta(409, { esito: 'gia_autorizzata' });
    if (decisione === 'Autorizzata' && !prima.codificata) return risposta(409, { esito: prima.codificaRifiutata ? 'codifica_rifiutata' : 'codifica_incompleta' });
    if (decisione === 'Autorizzata' && !prima.visibile) return risposta(409, { esito: 'codifica_non_visibile' });
    // Già autorizzata da una persona: un secondo clic, o un altro dispositivo con la pagina di prima, non scrive un altro
    // evento. Lo stesso invio ripetuto è già uscito sopra (`gia`); l'automatica del giro si può confermare a mano.
    if (decisione === 'Autorizzata' && prima.decisione === 'Autorizzata') return risposta(409, { esito: 'gia_decisa' });
    if (conDecisione && decisioneCambiata(p.decisioneVista, prima.decisioneEvento, chiave)) return risposta(409, { esito: 'decisione_cambiata' });
    if (conVista && vista !== improntaDiAdesso(f, prima, sintesi)) return risposta(409, { esito: 'codifica_cambiata' });
    const v = decisione === null ? codificaValida(p.codifica, righe, sc) : { codifica: [] };
    if (v.rifiuto) return v.rifiuto;
    // «Solo a codifica completa»: tutta la fattura, o tutte le sue righe.
    if (decisione === null && !v.codifica.some(x => x.numeroLinea === 0) && v.codifica.length < righe.length) return risposta(409, { esito: 'codifica_incompleta' });
    const comune = comuneDi(c, d, q.giro.IdGiro);
    const eventi = v.codifica.length ? eventiCodifica(p.idEvento, f, righe, v.codifica, comune) : [];
    if (decisione) {
      eventi.push({
        ...comune, IdEvento: idDerivato(p.idEvento, chiave, 'Autorizzazione'), Chiave: chiave, NumeroLinea: 0, Tipo: 'Autorizzazione',
        Decisione: decisione, Motivo: motivo || null, Nota: nota || null,
        ...(decisione === 'Autorizzata' ? { CodificaVista: codificaVista(q, chiave) } : {}),
      });
    }
    let scritte;
    try {
      const r = await archivio.scriviDecisioni(eventi);
      if (r.errori.length) return guasto(r.errori[0].errore, log, 'decidi scrittura');
      scritte = r.scritte;
    } catch (e) {
      return guasto(e, log, 'decidi scrittura');
    }
    log.accesso(`decidi persona=${c.persona.id} giro=${q.giro.IdGiro} eventi=${eventi.length} scritte=${scritte} decisione=${decisione || '-'}`);
    const dopo = [...eventiDelGiro(q), ...eventi.map(e => ({ ...e, Quando: new Date(ora()).toISOString(), Recepimento: 'Nuova' }))];
    return risposta(200, { esito: 'ok', scritte, gia: scritte === 0, fattura: vistaFattura(f, dopo, sintesi) });
  }

  // In blocco, una conferma per volta (`cosa`, obbligatorio: un'app di prima della 0.73.0, che non lo
  // manda, scriverebbe codifica e autorizzazione insieme):
  //   codifica   la codifica proposta dal giro, solo se ogni riga l'ha completa e valida;
  //   autorizza  le fatture già codificate di cui si vede la codifica, con quella codifica: anche quelle
  //              codificate nell'app che il giro non ha ancora registrato.
  // Ogni fattura arriva con la codifica vista a video: se intanto il giro l'ha cambiata si salta, perché si scrive
  // solo ciò che la persona ha guardato.
  // Quelle che non si possono fare si dicono, col motivo; le altre si scrivono, una transazione per fattura: se il
  // database ne rifiuta una si ferma solo quella, e finisce fra le saltate col suo motivo. Quelle già scritte da
  // questa stessa azione (la risposta si era persa) contano come fatte.
  async function blocco(c, d, p, log) {
    if (!c.giro) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO });
    if (!COSE_IN_BLOCCO.includes(p.cosa)) return risposta(400, { esito: 'payload_incompleto', campo: 'cosa' });
    const autorizza = p.cosa === 'autorizza';
    if (autorizza && !c.autorizza) return risposta(403, { esito: 'non_autorizza' });
    if (!ID_UUID.test(String(p.idEvento || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idEvento' });
    const viste = new Map((Array.isArray(p.fatture) ? p.fatture : []).map(x => [testo(x && x.chiave, 200), improntaCodifica(x && x.codifica, x && x.dubbio)]));
    const chiaviFatture = [...viste.keys()];
    if (chiaviFatture.length === 0 || chiaviFatture.length > BLOCCO_MAX || chiaviFatture.some(x => !CHIAVE.test(x))) {
      return risposta(400, { esito: 'payload_incompleto', campo: 'fatture', massimo: BLOCCO_MAX });
    }
    if ([...viste.values()].includes(null)) return risposta(400, { esito: 'payload_incompleto', campo: 'codifica' });
    let q;
    let sc;
    try {
      q = await archivio.quadro({ conRighe: !autorizza });
      if (!autorizza) sc = await leggiScelte();
    } catch (e) {
      return guasto(e, log, 'blocco lettura');
    }
    if (!q.giro || q.giro.ChiusoIl) return risposta(409, { esito: 'giro_chiuso' });
    const comune = comuneDi(c, d, q.giro.IdGiro);
    const eventiPrima = eventiDelGiro(q);
    const eventi = [];
    const saltate = [];
    const fatte = [];
    for (const chiave of chiaviFatture) {
      const f = q.coda.find(x => x.Chiave === chiave);
      if (!f) { saltate.push({ chiave, motivo: 'fattura_non_trovata' }); continue; }
      const sintesi = sintesiDi(q, chiave);
      const s = statoFattura(f, eventiPrima, sintesi);
      const cambiata = viste.get(chiave) !== improntaDiAdesso(f, s, sintesi);
      const scritti = giaScritti(q, p.idEvento, chiave, autorizza ? 'Autorizzazione' : 'Codifica').length > 0;
      if (scritti && (autorizza ? s.decisione === 'Autorizzata' && !s.giaAutorizzata : s.daApp)) { fatte.push(chiave); continue; }
      // Già scritta da questa azione, e il giro intanto l'ha rifiutata: non è fatta e non si riscrive.
      if (scritti && s.daFare) { saltate.push({ chiave, motivo: s.codificaRifiutata ? 'codifica_rifiutata' : 'gia_decisa' }); continue; }
      if (autorizza) {
        if (s.giaAutorizzata) { saltate.push({ chiave, motivo: 'gia_autorizzata' }); continue; }
        // Il blocco parte da fatture senza decisione: una rinviata o non autorizzata è stata decisa intanto (Designer, 23/12/2026 12:55).
        if (s.stato === 'rinviata' || s.stato === 'non-autorizzata') { saltate.push({ chiave, motivo: 'decisione_cambiata' }); continue; }
        if (s.stato !== 'da-autorizzare') { saltate.push({ chiave, motivo: s.stato !== 'da-codificare' ? 'gia_decisa' : s.codificaRifiutata ? 'codifica_rifiutata' : 'da_codificare' }); continue; }
        if (!s.visibile) { saltate.push({ chiave, motivo: 'codifica_non_visibile' }); continue; }
        if (cambiata) { saltate.push({ chiave, motivo: 'codifica_cambiata' }); continue; }
        eventi.push({ ...comune, IdEvento: idDerivato(p.idEvento, chiave, 'Autorizzazione'), Chiave: chiave, NumeroLinea: 0, Tipo: 'Autorizzazione', Decisione: 'Autorizzata', CodificaVista: codificaVista(q, chiave) });
      } else {
        if (s.stato !== 'da-codificare') { saltate.push({ chiave, motivo: 'gia_codificata' }); continue; }
        if (!BLOCCHI_IN_BLOCCO.includes(f.Blocco)) { saltate.push({ chiave, motivo: 'blocco_non_ammesso' }); continue; }
        if (cambiata) { saltate.push({ chiave, motivo: 'codifica_cambiata' }); continue; }
        const righe = q.righe.filter(r => r.Chiave === chiave);
        const prop = righe.map(r => ({ numeroLinea: r.NumeroLinea, ...proposta(r) }));
        if (prop.some(x => completa(x) && faseNonAmmessa(x, sc))) { saltate.push({ chiave, motivo: 'fase_non_valida' }); continue; }
        if (prop.length === 0 || !prop.every(x => codificaBuona(x, sc))) { saltate.push({ chiave, motivo: 'proposta_incompleta' }); continue; }
        eventi.push(...eventiCodifica(p.idEvento, f, righe, prop, comune));
      }
      fatte.push(chiave);
    }
    let scritte = 0;
    if (eventi.length) {
      try {
        const r = await archivio.scriviDecisioni(eventi);
        scritte = r.scritte;
        // Le rifiutate dal database: ferme solo loro, ognuna col suo motivo.
        for (const x of r.errori) {
          fatte.splice(fatte.indexOf(x.chiave), 1);
          saltate.push({ chiave: x.chiave, motivo: esitoErrore(x.errore, log, 'blocco scrittura').esito });
        }
      } catch (e) {
        return guasto(e, log, 'blocco scrittura');
      }
    }
    log.accesso(`blocco persona=${c.persona.id} cosa=${p.cosa} giro=${q.giro.IdGiro} fatte=${fatte.length} saltate=${saltate.length} scritte=${scritte}`);
    return risposta(200, { esito: 'ok', fatte, saltate, scritte });
  }

  async function richiedi(c, d, p, log) {
    if (!c.giro) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO });
    if (!c.autorizza) return risposta(403, { esito: 'non_autorizza' });
    if (!ID_UUID.test(String(p.idRichiesta || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idRichiesta' });
    if (!TIPI_RICHIESTA.includes(p.tipo)) return risposta(400, { esito: 'payload_incompleto', campo: 'tipo' });
    let q;
    try {
      q = await archivio.quadro();
    } catch (e) {
      return guasto(e, log, 'richiedi lettura');
    }
    const id = String(p.idRichiesta);
    const gia = q.richieste.find(r => r.IdRichiesta === id);
    if (gia) return risposta(200, { esito: 'ok', gia: true, richiesta: vistaRichiesta(gia) });
    const inCorso = r => r.Tipo === p.tipo && ['Nuova', 'Presa'].includes(r.Stato);
    if (p.tipo === 'GiroStraordinario' && q.richieste.some(inCorso)) return risposta(409, { esito: 'richiesta_in_corso' });
    let idGiro = null;
    if (p.tipo === 'ChiudiGiro') {
      if (!q.giro || q.giro.ChiusoIl) return risposta(409, { esito: 'giro_chiuso' });
      idGiro = q.giro.IdGiro;
      if (q.richieste.some(r => inCorso(r) && r.IdGiro === idGiro)) return risposta(409, { esito: 'richiesta_in_corso' });
    }
    const riga = { IdRichiesta: id, Tipo: p.tipo, IdGiro: idGiro, Persona: firmaDi(c.persona), IdPersona: c.persona.id };
    try {
      await archivio.scriviRichiesta(riga);
    } catch (e) {
      return guasto(e, log, 'richiedi scrittura');
    }
    let avvisate = null;
    if (p.tipo === 'ChiudiGiro' && notifiche && typeof identita.elencoPersone === 'function') {
      // La notifica non ferma mai il passo: un guasto finisce nel registro.
      try {
        const chi = (await identita.elencoPersone()).filter(x => x.attiva && x.tipo === 'persona' && almeno(x.livelli, MODULO_PAGARE, 'vede'));
        avvisate = 0;
        for (const x of chi) {
          const conti = await notifiche.avvisa(firmaDi(x), { ...NOTIFICA_CHIUSURA, tag: `giro-fatture-${idGiro}` });
          avvisate += conti && conti.mandate ? 1 : 0;
        }
      } catch (e) {
        log.registra('notifica chiusura', e);
      }
    }
    log.accesso(`richiedi persona=${c.persona.id} tipo=${p.tipo} giro=${idGiro || '-'} avvisate=${avvisate === null ? '-' : avvisate}`);
    return risposta(200, { esito: 'ok', richiesta: vistaRichiesta({ ...riga, Quando: new Date(ora()).toISOString(), Stato: 'Nuova', Esito: null, AggiornataIl: null }), avvisate });
  }

  async function daPagare(c, log) {
    if (!c.pagare && !c.autorizza) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_PAGARE });
    let r;
    try {
      r = await archivio.daPagare();
    } catch (e) {
      return guasto(e, log, 'da-pagare');
    }
    const numeri = await numeriDiRiga(c, r.righe.map(x => x.Chiave), log);
    const righe = r.righe.map(x => ({
      ...(numeri.has(x.Chiave) ? { idStatoFatture: numeri.get(x.Chiave) } : {}),
      chiave: x.Chiave, societa: x.Societa, fornitore: x.Fornitore, numero: x.Numero, data: x.DataFattura, scadenza: x.Scadenza, totale: x.Totale,
      protocollo: x.Protocollo || '', registrataMatrix: Boolean(x.RegistrataMatrix), autorizzataIl: x.AutorizzataIl, idGiro: x.IdGiro, commesse: x.Commesse || '',
      copia: Boolean(x.CopiaLeggibile),
    }));
    const perSocieta = [];
    for (const x of righe) {
      let s = perSocieta.find(y => y.societa === x.societa);
      if (!s) { s = { societa: x.societa, fatture: 0, totale: 0 }; perSocieta.push(s); }
      s.fatture += 1;
      s.totale = Math.round((s.totale + Number(x.totale || 0)) * 100) / 100;
    }
    log.accesso(`da-pagare persona=${c.persona.id} righe=${righe.length}`);
    return risposta(200, { esito: 'ok', righe, perSocieta, inRegistrazione: r.inRegistrazione });
  }

  async function copia(c, p, log) {
    const chiave = testo(p.chiave, 200);
    if (!CHIAVE.test(chiave)) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    if (!copie) return risposta(502, { esito: 'errore_copia' });
    let dove;
    try {
      dove = await archivio.copiaDi(chiave);
    } catch (e) {
      return guasto(e, log, 'copia lettura');
    }
    // Chi codifica legge le fatture dei giri; chi ha solo «Da pagare» solo quelle.
    if (!dove || (!c.giro && !dove.daPagare)) return risposta(404, { esito: 'fattura_non_trovata' });
    try {
      const byte = await copie.leggi(dove.collegamento);
      log.accesso(`copia persona=${c.persona.id} byte=${byte.length}`);
      return { stato: 200, binario: byte, tipo: 'application/pdf' };
    } catch (e) {
      log.registra('copia', e);
      const caso = e && e.caso in STATO_COPIA ? e.caso : 'errore_copia';
      return risposta(STATO_COPIA[caso], { esito: caso });
    }
  }

  async function gestisci(d, log = {}) {
    const l = { registra: log.registra || (() => {}), accesso: log.accesso || (() => {}) };
    const a = await chi(d, l);
    if (a.rifiuto) return a.rifiuto;
    const c = a.contesto;
    const p = (d.parametri && typeof d.parametri === 'object' && !Array.isArray(d.parametri)) ? d.parametri : {};
    switch (d.azione) {
      case 'conta': return conta(c, l);
      case 'giro': return giro(c, p, l);
      case 'scheda': return scheda(c, p, l);
      case 'scelte': return scelte(c, l);
      case 'decidi': return decidi(c, d, p, l);
      case 'blocco': return blocco(c, d, p, l);
      case 'richiedi': return richiedi(c, d, p, l);
      case 'da-pagare': return daPagare(c, l);
      default: return copia(c, p, l);
    }
  }

  return { gestisci };
}
