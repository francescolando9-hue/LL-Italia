// Coda offline del modulo Foto su IndexedDB, database separato da quello delle
// bolle: i due moduli non si toccano, e un problema su uno non ferma l'altro.
// Stati: bozza (scattata, non ancora confermata con Invia) → in_coda → invio →
// inviata; errore = invio fallito, resta in coda e si ritenta.
//
// Più semplice della coda delle bolle, di proposito: qui non servono lo storico
// permanente né le miniature conservate.
//
// Il progressivo invece SÌ, dal 11/09/2026: senza una sequenza per dispositivo
// non esiste un controllo di continuità, cioè non si può dimostrare che nessuna
// foto si è persa fra telefono e raccolta — si può solo sperarlo. Era una scelta
// presa al contrario («una foto di cantiere che non arriva si riscatta»), che il
// collaudo del ricevente ha rovesciato: riscattare una foto richiede di sapere
// che manca, e a dirlo è solo un buco nella sequenza.
//
// La sequenza è PROPRIA di questo modulo e parte da 1: le due raccolte sono
// separate e ognuna si controlla per conto suo. Non va confrontata con quella
// delle bolle. L'identità del dispositivo, invece, è la stessa — vive nella
// shell, perché è l'identità del telefono e non di un modulo.

import { timestampDispositivo } from '../../core/orario.js';
import { segnaIngressoInCoda } from '../../core/coda-invio.js';
import { chiediSpazio } from '../../core/memoria-persistente.js';
import { TIPO_ARCHIVIO } from './categorie.js';

const NOME_DB = 'llitalia-foto';
// v2: aggiunto lo store del contatore. Le foto già in coda non si toccano.
const VERSIONE_DB = 2;
const STORE = 'foto';
const STORE_CONTATORE = 'contatore';
const CHIAVE_PROGRESSIVO = 'progressivo';
const CHIAVE_CONTATORI = 'llitalia.foto.contatori';

let dbPromise = null;

function apri() {
  if (!dbPromise) {
    dbPromise = new Promise((risolvi, rifiuta) => {
      const richiesta = indexedDB.open(NOME_DB, VERSIONE_DB);
      richiesta.onupgradeneeded = () => {
        const db = richiesta.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('stato', 'stato');
          store.createIndex('creatoIl', 'creatoIl');
        }
        if (!db.objectStoreNames.contains(STORE_CONTATORE)) {
          db.createObjectStore(STORE_CONTATORE, { keyPath: 'chiave' });
        }
      };
      richiesta.onsuccess = () => risolvi(richiesta.result);
      richiesta.onerror = () => rifiuta(richiesta.error);
    });
  }
  return dbPromise;
}

// Prima di ogni scrittura si chiede lo spazio (core/memoria-persistente.js).
async function apriPer(modo) {
  if (modo === 'readwrite') await chiediSpazio();
  return apri();
}

function transazione(modo, operazione) {
  return apriPer(modo).then(db => new Promise((risolvi, rifiuta) => {
    const tx = db.transaction(STORE, modo);
    let risultato;
    try {
      risultato = operazione(tx.objectStore(STORE));
    } catch (errore) {
      rifiuta(errore);
      return;
    }
    tx.oncomplete = () => risolvi(risultato && 'result' in risultato ? risultato.result : risultato);
    tx.onerror = () => rifiuta(tx.error);
    tx.onabort = () => rifiuta(tx.error);
  }));
}

// La foto entra in IndexedDB già allo scatto: non si perde nemmeno se l'app
// viene chiusa prima di premere Invia.
export function aggiungiBozza(fotoBlob, anteprima, nomeOriginale, tipo, extra = {}) {
  const record = nuovaBozza(fotoBlob, anteprima, nomeOriginale, tipo, extra);
  if (extra.daParte) return accodaDaParte(record, extra.daParte);
  return transazione('readwrite', store => store.add(record)).then(() => record);
}

function nuovaBozza(fotoBlob, anteprima, nomeOriginale, tipo, extra) {
  return {
    id: crypto.randomUUID(),
    stato: 'bozza',
    tipo,
    // Foto o video: il flow deve saperlo per dare al file l'estensione
    // giusta — un video salvato come .jpg non si apre.
    genere: extra.genere || 'foto',
    estensione: extra.estensione || 'jpg',
    // Il MIME dichiarato nel payload. Per una FOTO è sempre `image/jpeg`, e
    // dalla 0.37.3 non si prende più da `fotoBlob.type`: dopo
    // `preparaImmagine` una foto è un JPEG per costruzione — o byte originali
    // riconosciuti dalla firma, o un JPEG prodotto dalla conversione — mentre
    // `type` può essere `''` o `application/octet-stream` se così l'ha
    // dichiarato il selettore del sistema. Dichiarare quel tipo manderebbe in
    // raccolta un `.jpg` con un MIME che non è il suo. Per il VIDEO invece il
    // tipo del file è l'unica fonte, e va rispettato.
    //
    // Dalla 0.42.0 una foto può essere anche un HEIC partito com'è: chi accoda
    // lo dichiara in `extra.mime`, deciso dai byte (`formatoFoto`). Senza, resta
    // `image/jpeg`, per il motivo qui sopra.
    mime: extra.genere === 'video' ? (fotoBlob.type || 'video/mp4') : (extra.mime || 'image/jpeg'),
    durata: extra.durata || 0,
    commessa: '',
    fase: '',
    // I tre livelli dell'archivio (dalla 0.36.0). `null`, non stringa vuota:
    // dove il livello non si applica il campo deve arrivare in raccolta come
    // assente, e `''` in una colonna somiglia a un dato che non c'è mai stato.
    piano: null,
    unita: null,
    prospetto: null,
    // La palazzina (dalla 0.39.0), solo nelle commesse a corpi distinti: il
    // codice della scala, come testo, oppure `null`. Come i livelli, mai ''.
    scala: null,
    autore: '',
    nota: '',
    foto: fotoBlob,
    anteprima,
    byte: fotoBlob.size,
    nome: nomeOriginale || '',
    // Due ore diverse, che vanno tenute diverse.
    //
    // `dataScatto` è QUANDO LA FOTO È STATA FATTA: la legge chi chiama —
    // dall'EXIF del file originale per le foto di galleria, dall'orologio del
    // momento per gli scatti fatti dentro l'app — e per l'archivio di commessa
    // è il dato che conta. `timestampDispositivo` è quando la foto è entrata in
    // coda, cioè l'ora dell'INVIO: serve alle diagnosi, non alla raccolta.
    //
    // Fino alla 0.28.0 c'era solo la seconda e viaggiava come `dataScatto`:
    // due foto delle 08:31 sono atterrate in raccolta con l'ora in cui
    // l'operatore ha premuto Invia, senza che nulla lo segnalasse.
    //
    // Quando l'ora dello scatto non si riesce a sapere si ripiega su quella di
    // accodamento, e lo si DICHIARA: `scattoStimato` vale 'SI', così chi legge
    // la raccolta sa che quel numero è un'approssimazione per eccesso e non un
    // dato misurato. Testo 'SI'/'NO' e non un booleano: le colonne di tipo Sì/No
    // in SharePoint sono quelle che il connettore riscrive più volentieri.
    dataScatto: extra.dataScatto || timestampDispositivo(),
    // Dichiarato da chi accoda, non dedotto dalla presenza della data: una
    // copia ridotta senza EXIF può partire con la data del FILE — più vicina
    // allo scatto dell'ora dell'invio — e resta comunque una stima, mentre
    // uno scatto fatto dall'app ha un'ora misurata. Dedurlo dalla data
    // confonderebbe i due casi, che sono quelli che si devono distinguere.
    scattoStimato: extra.scattoStimato || (extra.dataScatto ? 'NO' : 'SI'),
    timestampDispositivo: timestampDispositivo(),
    creatoIl: Date.now(),
    tentativi: 0,
    ultimoErrore: '',
    inviatoIl: null,
    // Assegnato quando la foto entra in coda con Invia, non allo scatto: una
    // bozza scartata lascerebbe un buco nella sequenza, e un buco significa
    // «una foto non è arrivata» per chi controlla la raccolta.
    progressivo: null,
    // Caricamento in due fasi: si ricorda dove si era arrivati, così un video
    // interrotto a metà riprende da lì e non ricomincia da zero.
    urlCaricamento: '',
    byteInviati: 0,
    byteCaricati: false,
  };
}

// ---------------------------------------------------------------------------
// Le foto messe da parte (29/12/2026, dall'elenco dei difetti dell'11/12): i
// file di galleria senza l'ora dello scatto, o che il telefono non ha lasciato
// leggere, che aspettano una decisione. Stavano solo in memoria, e se l'app si
// ricaricava sparivano senza dirlo.
//
// Stanno nello store del contatore, con chiave `daParte:<id>`, e non fra le
// foto né in uno store nuovo. I motivi sono tre:
//  - fra le foto comparirebbero in ogni `elenca()`, e una versione precedente
//    dell'app le mostrerebbe «In coda» senza mandarle mai;
//  - uno store nuovo vorrebbe la versione 3 del database, e tornando alla
//    versione precedente dell'app il modulo Foto non si aprirebbe più;
//  - lo store del contatore è nello STESSO database: accodare e togliere da
//    parte sono una transazione sola. Se l'app si chiude nel mezzo valgono
//    tutte e due le scritture o nessuna: la foto non si perde e non si doppia.
// Chi legge il contatore chiede la sua chiave, e queste non le vede.
//
// `file` è la copia in memoria della foto, o `null` quando non c'è niente da
// conservare: allora la riga serve solo a dire, alla riapertura, che quella
// foto va scelta di nuovo.
// ---------------------------------------------------------------------------
const PREFISSO_DA_PARTE = 'daParte:';

function transazioneDaParte(modo, store, operazione) {
  return apriPer(modo).then(db => new Promise((risolvi, rifiuta) => {
    const tx = db.transaction(store, modo);
    const esito = {};
    tx.oncomplete = () => risolvi(esito.valore);
    // `tx.error` si riempie solo quando la transazione cade: prima, il motivo sta nella richiesta.
    tx.onerror = evento => rifiuta(tx.error || (evento.target && evento.target.error));
    tx.onabort = () => rifiuta(tx.error);
    operazione(tx, esito);
  }));
}

// Conserva una foto da parte. Prima la riga senza byte, poi i byte: se i byte
// non ci stanno, o l'app si chiude mentre li scrive, la riga è già lì a dire che
// una foto non è rimasta. Non solleva errori, dice com'è andata.
export async function conservaDaParte({ file, ...riga }) {
  const scrivi = contenuto => transazioneDaParte('readwrite', STORE_CONTATORE, tx => {
    tx.objectStore(STORE_CONTATORE).put({ ...riga, file: contenuto, chiave: PREFISSO_DA_PARTE + riga.id });
  });
  const esito = { conservata: false, ricordata: false, errore: null };
  try {
    await scrivi(null);
    esito.ricordata = true;
  } catch (errore) {
    esito.errore = errore;
  }
  if (file) {
    try {
      await scrivi(file);
      esito.conservata = true;
      esito.ricordata = true;
    } catch (errore) {
      esito.errore = errore;
    }
  }
  return esito;
}

export function elencaDaParte() {
  return transazioneDaParte('readonly', STORE_CONTATORE, (tx, esito) => {
    const lettura = tx.objectStore(STORE_CONTATORE)
      .getAll(IDBKeyRange.bound(PREFISSO_DA_PARTE, `${PREFISSO_DA_PARTE}\uffff`));
    lettura.onsuccess = () => { esito.valore = lettura.result.sort((a, b) => a.ordine - b.ordine); };
  });
}

export function togliDaParte(ids) {
  return transazioneDaParte('readwrite', STORE_CONTATORE, tx => {
    for (const id of ids) tx.objectStore(STORE_CONTATORE).delete(PREFISSO_DA_PARTE + id);
  });
}

// Da parte → bozza, in una transazione sola. Se la foto era conservata e la sua
// riga non c'è più, l'ha già decisa un'altra finestra dell'app: non si aggiunge
// una seconda volta, e si torna `null`.
function accodaDaParte(record, { id, conservata }) {
  return transazioneDaParte('readwrite', [STORE, STORE_CONTATORE], (tx, esito) => {
    const daParte = tx.objectStore(STORE_CONTATORE);
    const lettura = daParte.get(PREFISSO_DA_PARTE + id);
    lettura.onsuccess = () => {
      if (conservata && !lettura.result) { esito.valore = null; return; }
      tx.objectStore(STORE).add(record);
      daParte.delete(PREFISSO_DA_PARTE + id);
      esito.valore = record;
    };
  });
}

export function elenca() {
  return transazione('readonly', store => store.getAll())
    .then(record => record.sort((a, b) => a.creatoIl - b.creatoIl));
}

export function aggiorna(record) {
  return transazione('readwrite', store => store.put(record));
}

export function elimina(id) {
  return transazione('readwrite', store => store.delete(id));
}

// Numero e passaggio in coda in una scrittura sola (29/12/2026): o valgono
// tutti e due o nessuno. Prima i numeri si riservavano a parte, e a memoria
// piena restavano presi senza una foto: ogni tocco su Invia apriva un buco nella
// sequenza, che per l'ufficio vuol dire «foto persa». Lettura e scrittura del
// contatore stanno nella stessa transazione, quindi due invii lanciati a un
// attimo di distanza non prendono lo stesso numero.
//
// `segno` (29/12/2026): se la foto è «Per la riunione», la riga del suo segno e, per una
// foto corretta, quella della foto di prima. Stessa transazione: chi trova la foto in coda
// trova anche il segno. Una riga che non si scrive non ferma la foto.
function mettiInCoda(record, segno = null) {
  return transazioneDaParte('readwrite', [STORE, STORE_CONTATORE], (tx, esito) => {
    const contatore = tx.objectStore(STORE_CONTATORE);
    const lettura = contatore.get(CHIAVE_PROGRESSIVO);
    lettura.onsuccess = () => {
      record.progressivo = (Number(lettura.result && lettura.result.valore) || 0) + 1;
      contatore.put({ chiave: CHIAVE_PROGRESSIVO, valore: record.progressivo });
      tx.objectStore(STORE).put(record);
      esito.valore = record;
      if (segno && record.genere !== 'video') {
        scriviSegno(contatore, rigaSegnata(null, record.id, record.commessa, segno.riga));
        if (segno.togliDa) cambiaSegnoIn(contatore, segno.togliDa.idFoto, segno.togliDa.commessa, { azione: 'togli' });
      }
    };
  });
}

// ---------------------------------------------------------------------------
// Il segno «Per la riunione» (29/12/2026): una riga sua, `riunione:<idFoto>`, nello store del
// contatore, per gli stessi tre motivi delle foto messe da parte. Sul record della foto non si
// scrive niente: il motore dell'invio lo riscrive intero, e un segno cambiato a metà invio si
// perderebbe.
//
//   segnata, riga, segnataIl   ciò che si vede
//   operazione                 ciò che il server non ha ancora confermato, o null:
//                              { azione, riga, rigaDiPrima, dataSegno, idRichiesta, idTogli? }
//   tentata                    una richiesta è partita almeno una volta: il server può saperlo
//   confermataIl               quando il server ha confermato l'ultima
//   rifiuto                    il motivo, se il server ha detto di no
//
// L'operazione è una sola: un tocco nuovo sostituisce quello che aspettava. `idRichiesta`
// nasce al tocco e resta quello a ogni tentativo.
// ---------------------------------------------------------------------------
const PREFISSO_SEGNO = 'riunione:';
const GIORNI_SEGNO = 8;

function scriviSegno(contatore, riga) {
  try {
    contatore.put(riga).onerror = evento => { evento.preventDefault(); evento.stopPropagation(); };
  } catch { /* la foto passa lo stesso */ }
}

// Il server aggiorna la frase solo quando ne arriva una: per toglierla si toglie il segno e si
// rimette. Le due richieste hanno ognuna il suo identificativo.
function rigaSegnata(prima, idFoto, commessa, riga, rigaDiPrima = '', sulServer = false) {
  const dataSegno = timestampDispositivo();
  return {
    chiave: PREFISSO_SEGNO + idFoto, idFoto, commessa, ordine: Date.now(),
    segnata: true, riga, segnataIl: dataSegno,
    operazione: {
      azione: 'segna', riga, rigaDiPrima, dataSegno, idRichiesta: crypto.randomUUID(),
      ...(!riga && rigaDiPrima ? { idTogli: crypto.randomUUID() } : {}),
    },
    tentata: sulServer || Boolean(prima && prima.tentata), confermataIl: 0, rifiuto: '',
  };
}

// `sulServer`: il server ha già un segno su questa foto, anche se nel telefono non c'è la riga (l'ha
// messo un'altra persona, o la riga è già stata ripulita). Senza, un segno cambiato e poi tolto
// senza rete passerebbe per mai partito, e in riunione resterebbe.
function cambiaSegnoIn(contatore, idFoto, commessa, { azione, riga = '', rigaDiPrima = '', sulServer = false }, scrivi = scriviSegno) {
  const lettura = contatore.get(PREFISSO_SEGNO + idFoto);
  lettura.onsuccess = () => {
    const prima = lettura.result;
    if (azione === 'segna') {
      scrivi(contatore, rigaSegnata(prima, idFoto, commessa, riga, rigaDiPrima, sulServer));
    } else if (prima && !prima.tentata && !sulServer) {
      // Mai partito: il server non ne sa niente, non c'è niente da togliere.
      contatore.delete(PREFISSO_SEGNO + idFoto);
    } else {
      scrivi(contatore, {
        chiave: PREFISSO_SEGNO + idFoto, idFoto, commessa, ordine: Date.now(),
        segnata: false, riga: '', segnataIl: '',
        operazione: { azione: 'togli', idRichiesta: crypto.randomUUID() },
        tentata: true, confermataIl: 0, rifiuto: '',
      });
    }
  };
}

// Il tocco della persona: qui una riga che non si scrive è un errore, e chi chiama lo dice.
export function cambiaSegno(idFoto, commessa, cambio) {
  return transazioneDaParte('readwrite', STORE_CONTATORE, tx => {
    cambiaSegnoIn(tx.objectStore(STORE_CONTATORE), idFoto, commessa, cambio, (contatore, riga) => contatore.put(riga));
  });
}

export function elencaSegni() {
  return transazioneDaParte('readonly', STORE_CONTATORE, (tx, esito) => {
    const lettura = tx.objectStore(STORE_CONTATORE)
      .getAll(IDBKeyRange.bound(PREFISSO_SEGNO, `${PREFISSO_SEGNO}\uffff`));
    lettura.onsuccess = () => { esito.valore = lettura.result.sort((a, b) => a.ordine - b.ordine); };
  });
}

// Scrive su una riga solo se aspetta ancora QUELLA richiesta: nel frattempo la persona può aver
// cambiato idea. Torna la riga scritta, o niente.
export function aggiornaSegno(idFoto, idRichiesta, modifiche) {
  return transazioneDaParte('readwrite', STORE_CONTATORE, (tx, esito) => {
    const store = tx.objectStore(STORE_CONTATORE);
    const lettura = store.get(PREFISSO_SEGNO + idFoto);
    lettura.onsuccess = () => {
      const riga = lettura.result;
      if (!riga || !riga.operazione || riga.operazione.idRichiesta !== idRichiesta) return;
      esito.valore = { ...riga, ...modifiche };
      store.put(esito.valore);
    };
  });
}

// Via le righe chiuse da più di otto giorni la cui foto non è più sul telefono: in «Oggi» non
// c'è più, e «Ultime foto» guarda sette giorni e sa i segni dal server.
export function pulisciSegni() {
  const limite = Date.now() - GIORNI_SEGNO * 86400000;
  return transazioneDaParte('readwrite', [STORE, STORE_CONTATORE], tx => {
    const contatore = tx.objectStore(STORE_CONTATORE);
    const lettura = contatore.getAll(IDBKeyRange.bound(PREFISSO_SEGNO, `${PREFISSO_SEGNO}\uffff`));
    lettura.onsuccess = () => {
      for (const riga of lettura.result) {
        if (riga.operazione || riga.ordine > limite) continue;
        const foto = tx.objectStore(STORE).getKey(riga.idFoto);
        foto.onsuccess = () => { if (foto.result === undefined) contatore.delete(riga.chiave); };
      }
    };
  });
}

// A quanto è arrivata la numerazione su questo telefono: serve al riscontro
// con l'ufficio, che vede l'ultimo numero atterrato in raccolta.
export function progressivoRaggiunto() {
  return apri().then(db => new Promise((risolvi, rifiuta) => {
    const tx = db.transaction(STORE_CONTATORE, 'readonly');
    const lettura = tx.objectStore(STORE_CONTATORE).get(CHIAVE_PROGRESSIVO);
    lettura.onsuccess = () => risolvi(Number(lettura.result && lettura.result.valore) || 0);
    tx.onerror = () => rifiuta(tx.error);
    tx.onabort = () => rifiuta(tx.error);
  }));
}

// Invia: le bozze passano in coda con categoria, commessa, autore e nota
// correnti. La categoria è già sul record dallo scatto, perché decide come
// l'immagine è stata preparata.
// Una conferma alla volta, come in Bolle (dalla 0.62.0, prova, rilievi 29–30):
// un doppio tocco su Invia non riserva due numeri per le stesse bozze.
let filaConferme = Promise.resolve();
// `segno`: `{ riga }` se le foto di questo invio sono «Per la riunione», se no `null`.
export function confermaBozze(commessa, autore, nota, fase = '', livelli = {}, segno = null) {
  const turno = filaConferme.then(() => confermaBozzeOra(commessa, autore, nota, fase, livelli, segno));
  filaConferme = turno.catch(() => {});
  return turno;
}

async function confermaBozzeOra(commessa, autore, nota, fase, livelli, segno) {
  const bozze = (await elenca()).filter(r => r.stato === 'bozza');
  if (bozze.length === 0) return 0;
  // I numeri si danno in ordine di scatto: `elenca()` ordina per creatoIl,
  // quindi la sequenza in raccolta rispecchia l'ordine in cui le foto sono state
  // fatte. Una foto alla volta, perché a memoria quasi piena serva posto per una
  // copia sola: se una non passa ci si ferma, quelle prima sono in coda e quelle
  // dopo restano pronte. Se non passa nemmeno la prima l'errore esce.
  let passate = 0;
  // Un invio, un momento d'ingresso in coda: è il tocco su Invia.
  const adesso = Date.now();
  for (const record of bozze) {
    record.stato = 'in_coda';
    segnaIngressoInCoda(record, adesso);
    record.commessa = commessa;
    record.fase = fase;
    record.piano = livelli.piano || null;
    record.unita = livelli.unita || null;
    record.prospetto = livelli.prospetto || null;
    record.scala = livelli.scala || null;
    // La fase dentro il lotto delle urbanizzazioni (dalla 0.64.0); null altrove.
    record.faseLotto = livelli.faseLotto || null;
    record.autore = autore;
    record.nota = nota;
    try {
      await mettiInCoda(record, segno);
    } catch (errore) {
      if (passate === 0) throw errore;
      break;
    }
    passate += 1;
  }
  return passate;
}

// Le foto inviate restano sul telefono solo come promemoria: si conservano le
// ultime N, le più vecchie si eliminano. La conferma del server è già arrivata,
// e qui i file pesano (una foto d'archivio non compressa sono megabyte).
export async function potaInviate(conservaUltime) {
  const inviate = (await elenca()).filter(r => r.stato === 'inviata');
  const daTogliere = inviate.slice(0, Math.max(0, inviate.length - conservaUltime));
  for (const record of daTogliere) await elimina(record.id);
  return daTogliere.length;
}

function giornoOggi() {
  return timestampDispositivo().slice(0, 10);
}

export function contatoriOggi() {
  let dati;
  try {
    dati = JSON.parse(localStorage.getItem(CHIAVE_CONTATORI)) || {};
  } catch {
    dati = {};
  }
  if (dati.giorno !== giornoOggi()) {
    dati = { giorno: giornoOggi(), scattate: 0, inviate: 0 };
  }
  return dati;
}

function salvaContatori(dati) {
  localStorage.setItem(CHIAVE_CONTATORI, JSON.stringify(dati));
}

export function incrementaScattate(quante) {
  const dati = contatoriOggi();
  dati.scattate += quante;
  salvaContatori(dati);
}

export function incrementaInviate(quante) {
  const dati = contatoriOggi();
  dati.inviate += quante;
  salvaContatori(dati);
}

// ---------------------------------------------------------------------------
// «Rimanda», in due casi che vanno tenuti distinti (deciso il 18/09/2026).
//
// SENZA modifiche — «temo che non sia arrivata»: STESSO idClient, stesso
// progressivo. Il flow ha una guardia sui duplicati e risponde
// `gia_presente`: se era già arrivata non se ne crea una seconda, e l'app lo
// dice. È il caso che prima non c'era, e che costringeva a rimandare alla
// cieca creando doppioni che poi l'ufficio doveva annullare a mano.
//
// CON modifiche — foto venuta male, dato sbagliato: idClient NUOVO e
// progressivo NUOVO, perché in raccolta deve comparire una riga diversa. Quella
// già mandata resta dov'è: annullarla è dell'ufficio, e il telefono non ha modo
// di sapere se è già stata lavorata.
// ---------------------------------------------------------------------------

export async function rimandaStessa(id) {
  const record = (await elenca()).find(r => r.id === id);
  if (!record || record.stato !== 'inviata') return null;
  record.stato = 'in_coda';
  // Rientra in coda adesso: il ritardo si conta da qui, non dal primo invio.
  segnaIngressoInCoda(record);
  record.tentativi = 0;
  record.ultimoErrore = '';
  record.inviatoIl = null;
  record.giaPresente = false;
  // Non va contato fra le «inviate oggi»: in raccolta non arriva niente di
  // nuovo, e quel contatore serve a essere confrontato coi file atterrati.
  record.nonContare = true;
  // La sessione di caricamento a blocchi di prima è chiusa da tempo: si
  // riparte da zero, invece di chiedere al server byte di una sessione che
  // non esiste più.
  record.urlCaricamento = '';
  record.byteInviati = 0;
  record.byteCaricati = false;
  await aggiorna(record);
  return record;
}

// `dati.segno`: `{ riga }` se la foto da correggere è ancora da vedere in riunione. Il segno
// passa alla foto nuova e si toglie da quella di prima, nella stessa scrittura.
export async function rimandaCorretta(id, dati) {
  const originale = (await elenca()).find(r => r.id === id);
  if (!originale || !originale.foto) return null;
  // Il tipo del nuovo invio è `ARCHIVIO`, non quello dell'originale: dalla
  // 0.37.0 tutto quello che parte dall'app va in archivio, e una copia
  // corretta di una vecchia foto `AVANZAMENTO` che ripartisse come
  // `AVANZAMENTO` atterrerebbe in raccolta e non verrebbe mai archiviata.
  const nuovo = nuovaBozza(
    originale.foto, originale.anteprima, originale.nome, TIPO_ARCHIVIO, {
      genere: originale.genere,
      estensione: originale.estensione,
      // Il MIME va con l'estensione (dalla 0.42.0): senza, un HEIC rimandato
      // con modifiche partirebbe come `.heic` dichiarato `image/jpeg`.
      mime: originale.mime,
      durata: originale.durata,
      // L'ora dello scatto è della FOTO, non dell'invio: rimandarla non la
      // cambia, e non cambia nemmeno se era misurata o stimata.
      dataScatto: originale.dataScatto,
      scattoStimato: originale.scattoStimato,
    });
  nuovo.stato = 'in_coda';
  segnaIngressoInCoda(nuovo);
  nuovo.commessa = dati.commessa;
  nuovo.fase = dati.fase || '';
  nuovo.piano = dati.piano || null;
  nuovo.unita = dati.unita || null;
  nuovo.prospetto = dati.prospetto || null;
  nuovo.scala = dati.scala || null;
  nuovo.faseLotto = dati.faseLotto || null;
  nuovo.autore = dati.autore || originale.autore;
  nuovo.nota = dati.nota || '';
  // L'invio che questa correzione corregge (dalla 0.46.0, decisione 3 di
  // Francesco del 02/12/2026): viaggia come `correggeIdClient`, e
  // l'archiviatore sposta il file già archiviato nella cartella nuova invece
  // di annotarlo come doppione. Una correzione di una correzione porta l'id
  // dell'invio che corregge, cioè dell'ultima: è quella che sta sul server.
  nuovo.correggeIdClient = originale.id;
  return mettiInCoda(nuovo, dati.segno
    ? { riga: dati.segno.riga, togliDa: { idFoto: originale.id, commessa: originale.commessa } } : null);
}

// Le foto confermate di questo telefono rilette dal server (dalla 0.46.0),
// quando qui non ce n'è più nessuna: righe «Inviata» senza file né anteprima
// (`dalServer`), che si vedono e non si correggono — senza i byte non c'è niente
// da mandare. Solo quelle che il telefono non ha (per idClient), e al massimo
// `quante`, le più recenti: il telefono tiene come promemoria le ultime N
// inviate, e lo stesso vale per quelle ricostruite.
export async function aggiungiDalServer(righe, quante) {
  const presenti = new Set((await elenca()).map(r => r.id));
  const nuove = righe
    .filter(r => r && r.idClient && !presenti.has(r.idClient))
    .sort((a, b) => b.inviatoIl - a.inviatoIl)
    .slice(0, Math.max(0, quante));
  for (const r of nuove) {
    const record = {
      id: r.idClient,
      stato: 'inviata',
      dalServer: true,
      tipo: TIPO_ARCHIVIO,
      genere: r.genere || 'foto',
      estensione: '',
      mime: '',
      durata: 0,
      commessa: r.commessa || '',
      fase: r.fase || '',
      piano: r.piano || null,
      unita: r.unita || null,
      prospetto: r.prospetto || null,
      scala: r.scala || null,
      autore: r.operatore || '',
      nota: r.nota || '',
      foto: null,
      anteprima: null,
      byte: 0,
      nome: '',
      dataScatto: r.dataScatto || '',
      scattoStimato: '',
      timestampDispositivo: '',
      creatoIl: r.inviatoIl,
      tentativi: 0,
      ultimoErrore: '',
      inviatoIl: r.inviatoIl,
      progressivo: Number.isInteger(r.progressivo) ? r.progressivo : null,
      urlCaricamento: '',
      byteInviati: 0,
      byteCaricati: true,
    };
    await transazione('readwrite', store => store.put(record));
  }
  return nuove.length;
}
