// Il motore della coda di invio, uno per tutti i moduli.
//
// Sposta gli elementi da «in coda» a «inviata», uno per volta, e li lascia
// dov'erano se qualcosa va storto: un elemento esce dalla coda SOLO a conferma
// del server. È il cuore della promessa «lo scatto non si perde», e per questo
// non deve esistere in due copie.
//
// Fino a ieri esisteva in due: quella delle bolle e quella delle foto, nate
// uguali e già divergenti nei dettagli — una scriveva `else` su una riga,
// l'altra su tre, ma soprattutto le spiegazioni degli errori si erano
// separate senza che nessuno se ne accorgesse. Una correzione fatta su una
// copia e non sull'altra, in un pezzo di codice che decide se una bolla di
// consegna si perde, è un difetto che non si vede finché non costa.
//
// Quello che cambia da modulo a modulo lo porta il descrittore: come si
// spedisce un elemento, cosa si fa dopo un invio riuscito, quali elementi
// vanno sistemati prima di partire. Il motore non sa, e non deve sapere, che
// le bolle hanno uno storico e le foto no.
import { fetchFunzioni } from './ripresa.js';
import { memoriaPiena } from './memoria-persistente.js';

// La risposta del flow quando l'elemento c'è già: la guardia sui duplicati
// risponde 200 con `gia_presente` nel corpo. Serve a «Rimanda» senza
// modifiche, che riusa lo stesso idClient proprio per farsi dire questo.
//
// Si riconosce dal CONTENUTO e non dal nome del campo, perché **il nome del
// campo non è documentato**: il briefing del ricevente dice «200
// `gia_presente`» e si ferma lì. Inventare `{ esito: … }` sarebbe dare per
// certo un dato che nessuno ha verificato, e sbagliarlo qui significa dire
// all'operatore «è un invio nuovo» quando era un doppione. Da stringere
// quando il ricevente conferma la forma esatta del corpo.
//
// Non riconoscerlo non fa danni: la foto è arrivata comunque e il flow non ha
// creato doppioni. Si perde solo la frase all'operatore.
export async function eGiaPresente(risposta) {
  try {
    const testo = await risposta.clone().text();
    return /gia_presente/i.test(testo);
  } catch {
    return false;
  }
}

// Il tetto oltre il quale una richiesta si considera appesa, non lenta.
//
// Non è un obiettivo di prestazione: è la differenza fra «ci mette tanto» e
// «non finirà mai». Senza, una `fetch` che non risponde più resta pendente
// finché la pagina vive, il record resta su «Invio in corso», e il motore —
// che lavora un elemento per volta — non va avanti. Il difetto misurato il
// 29/09/2026: un elemento fermo su «Invio in corso» per sette giorni.
//
// Otto minuti è largo di proposito. Un video di 27 MB su una linea da
// 2 Mbit/s ci mette un minuto e mezzo di solo caricamento, e in cantiere la
// linea è peggio; il flow ha comunque una finestra di 120 secondi, quindi una
// richiesta che passa gli otto minuti non aveva nessuna possibilità di
// riuscire. Meglio un tetto che non taglia mai un invio buono e taglia
// sicuramente quelli morti.
//
// Si può accorciare da `localStorage` (`llitalia.scadenzaInvioMs`): serve al
// supporto su un telefono che si comporta male, e serve ai collaudi — un
// tetto di otto minuti non si prova aspettando otto minuti.
export const SCADENZA_INVIO_MS = 8 * 60 * 1000;

export function scadenzaInvioMs() {
  try {
    const scritta = Number(localStorage.getItem('llitalia.scadenzaInvioMs'));
    if (Number.isFinite(scritta) && scritta >= 1000) return scritta;
  } catch {
    // localStorage non disponibile: vale il valore predefinito.
  }
  return SCADENZA_INVIO_MS;
}

// `fetch` con un tetto di tempo. L'errore che ne esce ha `name` `AbortError`,
// e chi chiama lo distingue da «rete assente» perché all'operatore sono due
// cose diverse: una si risolve spostandosi, l'altra no.
// Dalla 0.66.2 passa da fetchFunzioni (core/ripresa.js): verso le funzioni,
// dopo un cambio di chiave o di codice, riprende il collegamento e ripete una
// volta; verso ogni altro indirizzo è `fetch` e basta.
export function fetchConScadenza(indirizzo, opzioni = {}, scadenza = scadenzaInvioMs()) {
  if (typeof AbortController !== 'function') return fetchFunzioni(indirizzo, opzioni);
  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), scadenza);
  return fetchFunzioni(indirizzo, { ...opzioni, signal: controllo.signal })
    .finally(() => clearTimeout(timer));
}

// Il messaggio per un invio scaduto: dice quanto si è aspettato, perché
// «non ha risposto» senza un tempo non aiuta chi deve decidere se riprovare.
export function messaggioScaduto(scadenza = scadenzaInvioMs()) {
  const minuti = Math.round(scadenza / 60000);
  return minuti >= 1
    ? `Invio interrotto: nessuna risposta dopo ${minuti} ${minuti === 1 ? 'minuto' : 'minuti'}. Resta in coda e si riprova.`
    : `Invio interrotto: nessuna risposta dopo ${Math.round(scadenza / 1000)} secondi. Resta in coda e si riprova.`;
}

// --- Il momento in cui un elemento entra in coda (dalla 0.41.0) -------------
// `accodatoIl` è il momento in cui l'elemento è entrato in coda: quando
// l'operatore preme Invia (da bozza a coda), con «Rimanda» (la stessa o
// corretta) e con «Cantiere sbagliato?». È il riferimento dell'avviso in cima
// alla schermata: un elemento non arrivato 10 minuti dopo esserci entrato.
// Non è `creatoIl`, che è il momento in cui la foto è entrata fra le bozze: una
// foto fatta mezz'ora prima e mandata adesso non è in ritardo.
//
// **Non si sposta** con i ritentativi automatici, con la ripresa di un invio
// interrotto e con «Riprova» (decisione di Francesco del 26/10/2026): è lo
// stesso elemento, e non è arrivato. Spostarlo nasconderebbe il problema per
// altri dieci minuti a ogni tocco.
//
// Resta sul telefono: non entra nel payload, il contratto col flow non cambia.
export function segnaIngressoInCoda(record, ora = Date.now()) {
  record.accodatoIl = ora;
  return record;
}

// Per un elemento salvato da una versione che il campo non lo scriveva
// (0.40.0 e prima) vale `creatoIl`: è un'approssimazione per eccesso del
// ritardo, che al peggio accende l'avviso su un elemento davvero fermo.
export function ingressoInCoda(record) {
  return Number.isFinite(record.accodatoIl) ? record.accodatoIl : record.creatoIl;
}

// --- L'avviso in cima alla schermata (dalla 0.41.0) -------------------------
// I contatori del giorno stanno in fondo; in cima compare un avviso SOLO quando
// c'è un problema: un elemento della coda non ancora arrivato 10 minuti dopo
// esserci entrato (decisione di Francesco del 26/10/2026). Le bozze non
// contano. Con la soglia, un errore passeggero che il motore risolve da solo al
// tentativo dopo — e «Errore» va e viene a ogni tentativo fallito — non
// accende niente. Una costante sola per i due moduli.
export const SOGLIA_RITARDO_MS = 10 * 60 * 1000;

// Ogni quanto la vista ricontrolla da sola, anche senza altri eventi: l'avviso
// deve comparire entro un minuto dal superamento della soglia. Trenta secondi
// stanno dentro con margine e non pesano: si legge la coda, non si ridisegna.
export const CONTROLLO_RITARDO_MS = 30 * 1000;

// Quanti elementi sono in ritardo, per caso: `attesa` (In coda o Invio in
// corso, come il contatore «In attesa») ed `errore`. I nomi dei casi sono le
// chiavi delle frasi in `core/errori.js`, e il collaudo li confronta.
export function elementiInRitardo(record, ora = Date.now()) {
  const conti = { attesa: 0, errore: 0 };
  for (const r of record) {
    const caso = r.stato === 'errore' ? 'errore'
      : (r.stato === 'in_coda' || r.stato === 'invio') ? 'attesa' : '';
    if (!caso) continue;
    const ingresso = ingressoInCoda(r);
    if (Number.isFinite(ingresso) && ora - ingresso > SOGLIA_RITARDO_MS) conti[caso] += 1;
  }
  return conti;
}

const RITARDO_MINIMO_MS = 5000;
const RITARDO_MASSIMO_MS = 5 * 60 * 1000;
// L'attesa più lunga che `partireDopo` può chiedere: oltre, l'orologio è stato
// spostato e l'elemento parte subito.
export const ATTESA_MASSIMA_MS = 10 * 1000;

// Le parole di un elemento in coda. «Si invia appena c’è rete» (Designer, n. 73) vale solo senza rete: con la rete un
// elemento sta in coda perché aspetta il suo turno, il suo passaggio o i secondi di «Annulla», e lì la frase sarebbe
// falsa. Il segnale è lo stesso con cui il motore si ferma.
export const paroleInCoda = () => (navigator.onLine === false ? 'Si invia appena c’è rete' : 'In coda');

export function creaMotore(descrittore) {
  const {
    coda,             // il modulo coda: elenca, aggiorna, incrementaInviate, potaInviate
    conservaUltime,   // () => quante inviate tenere sul telefono
    inviaRecord,      // async (record) => risposta ({ id } o niente)
    preparaRecord,    // async (record) => void — facoltativo: sistemazioni prima dell'invio
    segnaInviato,     // async (record, risposta) => void — facoltativo: storico, id del server
    filaDi,           // (record) => chiave — facoltativo: gli elementi della stessa fila partono in ordine
  } = descrittore;

  let inCorso = false;
  // Perché ci possono essere elementi rimasti su «invio»: 'chiusura' alla prima
  // passata della sessione, 'memoria' dopo che il motore si è fermato, '' se no.
  let daRecuperare = 'chiusura';
  // Vero quando il motore si è fermato perché il telefono non ha posto per
  // scrivere la coda (29/12/2026). Prima si fermava con un errore non gestito,
  // senza dirlo e senza riprovare.
  let fermoMemoria = false;
  let richiestaRiprocesso = false;
  let timerRetry = null;
  let timerAttesa = null;
  let ritardoMs = RITARDO_MINIMO_MS;
  let ascoltatore = () => {};

  // La vista si registra per ridisegnarsi a ogni cambio di stato della coda.
  function alCambiamento(funzione) {
    ascoltatore = funzione;
  }

  function notifica() {
    ascoltatore();
  }

  // Avvio (o riavvio) dell'invio: a ogni apertura, al ritorno della rete,
  // dopo Invia e sul retry manuale. Azzera il backoff.
  function avvia() {
    if (timerRetry) {
      clearTimeout(timerRetry);
      timerRetry = null;
    }
    ritardoMs = RITARDO_MINIMO_MS;
    processa();
  }

  // Retry manuale di un singolo elemento in errore.
  async function riprova(id) {
    const record = (await coda.elenca()).find(r => r.id === id);
    if (record && record.stato === 'errore') {
      record.stato = 'in_coda';
      record.ultimoErrore = '';
      try {
        await coda.aggiorna(record);
      } catch (errore) {
        if (!memoriaPiena(errore)) throw errore;
        fermoMemoria = true;
      }
      notifica();
    }
    avvia();
  }

  // Un elemento su «invio» all'avvio di una sessione è, per definizione,
  // INTERROTTO: quello stato è vero solo finché vive la pagina che ha avviato
  // la richiesta, e quella pagina non c'è più. Finora restava lì: il filtro
  // degli invii prende «in_coda» e «errore», non «invio», quindi non veniva
  // mai ripreso — e nella vista non aveva né «Riprova» né «Rimanda», perché
  // quelli si accendono su «errore» e su «inviata». Un elemento così è
  // invisibile all'app e mancante a destinazione: il 29/09/2026 uno è rimasto
  // fermo sette giorni, segnalato ogni giorno come buco di continuità.
  //
  // Si rimette in coda e riparte da solo. **Rimandare è sicuro**: il flow
  // riconosce un `idClient` già visto e risponde `gia_presente` senza creare
  // un secondo file (provato sul campo il 29/09/2026). Fra un pulsante da
  // premere e una ripartenza automatica si sceglie la seconda proprio per
  // questo: la promessa della coda è che lo scatto non si perda, e aspettare
  // che qualcuno se ne accorga un elemento fermo è il modo in cui si è perso.
  //
  // Il caricamento a blocchi NON si azzera: `urlCaricamento` e `byteInviati`
  // restano, e la ripresa chiede al server quanti byte ha davvero. Ricominciare
  // da zero un video quasi finito sarebbe il contrario di quello che serve.
  //
  // Una sola volta per sessione, prima del primo giro: dopo, un elemento su
  // «invio» è quello che il motore sta lavorando adesso.
  // `chiusura` falso: a interrompere non è stata una chiusura dell'app ma la
  // memoria piena, e la riga «Invio interrotto da una chiusura dell'app» non vale.
  async function recuperaInterrotti({ chiusura = true } = {}) {
    const interrotti = (await coda.elenca()).filter(r => r.stato === 'invio');
    for (const record of interrotti) {
      record.stato = 'in_coda';
      if (chiusura) record.ripreso = true;
      record.ultimoErrore = '';
      await coda.aggiorna(record);
    }
    if (interrotti.length > 0) notifica();
    return interrotti.length;
  }

  async function processa() {
    if (inCorso) {
      // Una richiesta arrivata mentre si stava già lavorando non si perde:
      // si rifà il giro alla fine, invece di aprirne uno parallelo.
      richiestaRiprocesso = true;
      return;
    }
    inCorso = true;
    try {
      if (daRecuperare) {
        await recuperaInterrotti({ chiusura: daRecuperare === 'chiusura' });
        daRecuperare = '';
      }
      do {
        richiestaRiprocesso = false;
        // Dalla 0.62.0: un elemento con `partireDopo` nel futuro aspetta (i 5
        // secondi di «Annulla» delle segnalazioni). È già salvato: se la pagina
        // si chiude, alla riapertura l'ora è passata e parte. Un'attesa più
        // lunga di ATTESA_MASSIMA_MS (orologio spostato dopo il tocco) non vale:
        // il passo parte. Gli elementi della stessa fila (`filaDi`, per le
        // segnalazioni la segnalazione) che vengono DOPO uno in attesa aspettano
        // con lui: l'ordine in cui sono stati fatti non si rompe.
        const adesso = Date.now();
        const tutti = await coda.elenca();
        const inAttesa = [];
        const daInviare = [];
        const fileFerme = new Set();
        for (const r of tutti) {
          const attesa = Number(r.partireDopo) - adesso;
          const fila = filaDi ? filaDi(r) : '';
          if (r.stato === 'in_coda' && attesa > 0 && attesa <= ATTESA_MASSIMA_MS) {
            inAttesa.push(r);
            if (fila) fileFerme.add(fila);
            continue;
          }
          if (r.stato !== 'in_coda' && r.stato !== 'errore') continue;
          if (fila && fileFerme.has(fila)) continue;
          daInviare.push(r);
        }
        if (inAttesa.length > 0) {
          const prossimo = Math.min(...inAttesa.map(r => Number(r.partireDopo)));
          clearTimeout(timerAttesa);
          timerAttesa = setTimeout(() => { timerAttesa = null; processa(); }, Math.max(0, prossimo - adesso) + 20);
        }
        if (daInviare.length === 0 && fermoMemoria) {
          fermoMemoria = false;
          notifica();
        }
        let falliti = false;
        for (const record of daInviare) {
          // Senza rete gli elementi restano «In coda», non vanno in errore:
          // non c'è nessun guasto da segnalare, si ritenta al ritorno della
          // connettività (evento online) o col timer di backoff.
          if (!navigator.onLine) {
            falliti = daInviare.length > 0;
            break;
          }
          if (preparaRecord) await preparaRecord(record);
          record.stato = 'invio';
          record.ultimoErrore = '';
          // Una coda che sa ritirare (Segnalazioni, «Annulla») si fa prendere
          // l'elemento in una transazione sola: se intanto è stato ritirato, non
          // si manda e non si ricrea.
          if (coda.prendiPerInvio) {
            if (!(await coda.prendiPerInvio(record))) continue;
          } else {
            await coda.aggiorna(record);
          }
          fermoMemoria = false;
          notifica();
          try {
            const risposta = (await inviaRecord(record)) || {};
            record.stato = 'inviata';
            record.inviatoIl = Date.now();
            // Prima di potare: quello che deve sopravvivere alla foto — lo
            // storico delle bolle — si scrive adesso, perché la foto verrà
            // eliminata dal dispositivo.
            if (segnaInviato) await segnaInviato(record, risposta);
            // Un «Rimanda la stessa» non aggiunge niente in raccolta: il flow
            // riconosce l'idClient e risponde `gia_presente`. Contarlo fra le
            // «inviate oggi» gonfierebbe l'unico numero che serve a dimostrare
            // che nulla si è perso — quello da confrontare con i file atterrati
            // — e un collaudo che non torna per un motivo innocuo è un
            // collaudo che poi nessuno guarda.
            const daContare = !record.nonContare;
            record.nonContare = false;
            await coda.aggiorna(record);
            if (daContare) coda.incrementaInviate(1);
            // Prima di potare (revisione C, 3): con «da conservare» a 0 l'elemento
            // sparisce subito, e chi aspetta la conferma del server non lo vedrebbe
            // mai «inviata». L'evento lo dice nell'istante giusto.
            window.dispatchEvent(new CustomEvent('llitalia:inviato', { detail: { id: record.id } }));
            await coda.potaInviate(conservaUltime());
          } catch (errore) {
            record.stato = 'errore';
            record.tentativi += 1;
            record.ultimoErrore = errore.message;
            // Dalla 0.62.0: il caso e lo stato, per la frase della riga (core/riga-errore.js).
            record.erroreCaso = (errore && errore.caso) || '';
            record.erroreStato = (errore && errore.stato) || 0;
            await coda.aggiorna(record);
            falliti = true;
          }
          notifica();
        }
        if (falliti) pianificaRetry();
        else ritardoMs = RITARDO_MINIMO_MS;
      } while (richiestaRiprocesso);
    } catch (errore) {
      // Memoria piena: gli elementi restano in coda, intatti. Lo si dice (la vista
      // chiede `fermoPerMemoria`) e si riprova da soli: liberato lo spazio, riparte.
      if (!memoriaPiena(errore)) throw errore;
      fermoMemoria = true;
      if (!daRecuperare) daRecuperare = 'memoria';
      notifica();
      pianificaRetry();
    } finally {
      inCorso = false;
    }
  }

  // Backoff esponenziale: 5 s, 10 s, 20 s… fino a 5 minuti. Serve a non
  // consumare batteria e dati in cantiere quando il magazzino non risponde.
  function pianificaRetry() {
    if (timerRetry) return;
    timerRetry = setTimeout(() => {
      timerRetry = null;
      processa();
    }, ritardoMs);
    ritardoMs = Math.min(ritardoMs * 2, RITARDO_MASSIMO_MS);
  }

  // Le parole della coda dipendono dalla rete: quando va o torna, la vista si ridisegna.
  window.addEventListener('offline', notifica);
  window.addEventListener('online', notifica);

  return { alCambiamento, avvia, riprova, notifica, recuperaInterrotti, fermoPerMemoria: () => fermoMemoria };
}
