// Coda offline del modulo Bolle su IndexedDB.
// Ogni foto è un record autonomo con un id client univoco (idempotenza lato server).
// Stati: bozza (scattata, non ancora confermata con Invia) → in_coda → invio → inviata;
// errore = invio fallito, resta in coda e si ritenta.

import { timestampDispositivo } from '../../core/orario.js';
import { segnaIngressoInCoda } from '../../core/coda-invio.js';
import { chiediSpazio } from '../../core/memoria-persistente.js';
import { valutaCorrezione } from './correzione.js';

const NOME_DB = 'llitalia-bolle';
const VERSIONE_DB = 4;
const STORE = 'foto';
// Storico permanente degli invii confermati: solo dati, senza foto. Le foto
// pesano e vengono potate; il registro invece resta e permette di rispondere a
// "cosa ho mandato questa settimana" anche a distanza di mesi.
const STORE_STORICO = 'storico';
// Miniature separate dalle righe: l'elenco resta leggero perché non carica le
// immagini, che si leggono una alla volta quando la bolla viene aperta.
const STORE_MINIATURE = 'miniature';
const MINIATURE_DA_CONSERVARE = 300;
// Progressivo per dispositivo: serve al runbook per accorgersi di una foto
// scattata e mai arrivata in raccolta (un numero mancante nella sequenza).
// Non si azzera mai; su un dispositivo reinstallato riparte da 1, quindi va
// sempre letto insieme a operatore e idClient.
const STORE_CONTATORE = 'contatore';
const CHIAVE_PROGRESSIVO = 'progressivo';
// Nello store del contatore c'è anche la chiave 'idDispositivo', scritta dalle
// versioni precedenti: la shell la eredita da qui (core/dispositivo.js). Non
// va riusata per altro e non va riscritta.
const CHIAVE_CONTATORI = 'llitalia.bolle.contatori';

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
        let storico;
        if (!db.objectStoreNames.contains(STORE_STORICO)) {
          storico = db.createObjectStore(STORE_STORICO, { keyPath: 'idClient' });
          storico.createIndex('inviatoIl', 'inviatoIl');
        } else {
          storico = richiesta.transaction.objectStore(STORE_STORICO);
        }
        if (!storico.indexNames.contains('impronta')) {
          storico.createIndex('impronta', 'impronta');
        }
        if (!db.objectStoreNames.contains(STORE_MINIATURE)) {
          db.createObjectStore(STORE_MINIATURE, { keyPath: 'idClient' })
            .createIndex('inviatoIl', 'inviatoIl');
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

function transazione(nomeStore, modo, operazione) {
  return apriPer(modo).then(db => new Promise((risolvi, rifiuta) => {
    const tx = db.transaction(nomeStore, modo);
    const store = tx.objectStore(nomeStore);
    let risultato;
    try {
      risultato = operazione(store);
    } catch (errore) {
      rifiuta(errore);
      return;
    }
    tx.oncomplete = () => risolvi(risultato && 'result' in risultato ? risultato.result : risultato);
    tx.onerror = () => rifiuta(tx.error);
    tx.onabort = () => rifiuta(tx.error);
  }));
}

// La foto entra in IndexedDB già allo scatto (stato bozza): non si perde
// nemmeno se l'app viene chiusa prima di premere Invia.
export function aggiungiBozza(...dati) {
  const record = nuovaBozza(...dati);
  return transazione(STORE, 'readwrite', store => store.add(record)).then(() => record);
}

function nuovaBozza(fotoBlob, nomeOriginale, miniatura = null, impronta = '', qualita = 'ok', motivoQualita = '') {
  return {
    id: crypto.randomUUID(),
    stato: 'bozza',
    cantiere: '',
    autore: '',
    foto: fotoBlob,
    miniatura,
    impronta,
    qualita,
    motivoQualita,
    nome: nomeOriginale || '',
    // Fase di lavoro (o lotto, per le urbanizzazioni): si sceglie con Invia,
    // come il cantiere.
    fase: '',
    timestampDispositivo: timestampDispositivo(),
    creatoIl: Date.now(),
    tentativi: 0,
    ultimoErrore: '',
    inviatoIl: null,
    idServer: null,
  };
}

export function elenca() {
  return transazione(STORE, 'readonly', store => store.getAll())
    .then(record => record.sort((a, b) => a.creatoIl - b.creatoIl));
}

export function aggiorna(record) {
  return transazione(STORE, 'readwrite', store => store.put(record));
}

export function elimina(id) {
  return transazione(STORE, 'readwrite', store => store.delete(id));
}

// Riserva uno o più progressivi in un'unica transazione: leggere e scrivere
// separatamente esporrebbe a due invii simultanei che prendono lo stesso numero.
export function riservaProgressivi(quanti = 1) {
  return apriPer('readwrite').then(db => new Promise((risolvi, rifiuta) => {
    const tx = db.transaction(STORE_CONTATORE, 'readwrite');
    const store = tx.objectStore(STORE_CONTATORE);
    let primo = 1;
    const lettura = store.get(CHIAVE_PROGRESSIVO);
    lettura.onsuccess = () => {
      const ultimo = Number(lettura.result && lettura.result.valore) || 0;
      primo = ultimo + 1;
      store.put({ chiave: CHIAVE_PROGRESSIVO, valore: ultimo + quanti });
    };
    tx.oncomplete = () => risolvi(primo);
    tx.onerror = () => rifiuta(tx.error);
    tx.onabort = () => rifiuta(tx.error);
  }));
}

// Numeri e passaggio in coda in una scrittura sola (29/12/2026): o valgono
// tutti o nessuno. Prima i numeri si riservavano a parte, e a memoria piena
// restavano presi senza una foto: ogni tocco su Invia apriva un buco nella
// sequenza, che il runbook legge come «bolla persa».
// Le pagine di una correzione passano insieme: o tutte o nessuna.
function mettiInCoda(record) {
  return apriPer('readwrite').then(db => new Promise((risolvi, rifiuta) => {
    const tx = db.transaction([STORE, STORE_CONTATORE], 'readwrite');
    const contatore = tx.objectStore(STORE_CONTATORE);
    const lettura = contatore.get(CHIAVE_PROGRESSIVO);
    lettura.onsuccess = () => {
      let numero = Number(lettura.result && lettura.result.valore) || 0;
      for (const r of record) {
        numero += 1;
        r.progressivo = numero;
        tx.objectStore(STORE).put(r);
      }
      contatore.put({ chiave: CHIAVE_PROGRESSIVO, valore: numero });
    };
    tx.oncomplete = () => risolvi(record);
    tx.onerror = () => rifiuta(tx.error);
    tx.onabort = () => rifiuta(tx.error);
  }));
}

// L'identità del dispositivo NON sta più qui: vive nella shell, in
// `core/dispositivo.js`, perché è l'identità del telefono e non di un modulo —
// la usano sia le bolle sia le foto di cantiere, e due copie divergerebbero.
// Il valore scritto dalle versioni precedenti resta in questo store: è la
// fonte da cui la shell lo eredita, e va lasciato dov'è. Riscriverlo o
// cancellarlo farebbe apparire in raccolta un dispositivo nuovo, spezzando la
// sequenza delle bolle già inviate.

// Quanti progressivi sono stati assegnati finora su questo dispositivo.
export function progressivoRaggiunto() {
  return transazione(STORE_CONTATORE, 'readonly', store => store.get(CHIAVE_PROGRESSIVO))
    .then(riga => Number(riga && riga.valore) || 0);
}

// Invia: tutte le bozze passano in coda con cantiere e autore correnti.
// Il progressivo si assegna QUI, all'accodamento, non allo scatto: una foto
// scartata dalle anteprime non deve bruciare un numero, perché il buco nella
// sequenza è proprio il segnale che il runbook legge come "bolla persa".
// Assegnato una volta, non cambia più: i retry riusano lo stesso numero.
//
// unaSolaBolla = le foto sono le PAGINE di una sola bolla: prendono un
// idBolla comune e la numerazione pagina/pagine, nell'ordine di scatto.
// Resta comunque un invio per pagina — il contratto è un file per richiesta —
// e ogni pagina consuma il suo progressivo, così il controllo di continuità
// non cambia: una pagina mai arrivata è un buco come qualsiasi altro.
// Le conferme si fanno una alla volta (dalla 0.62.0, prova, rilievi 29–30): con
// un doppio tocco su Invia due conferme leggevano la stessa bozza, riservavano
// due numeri e ne scrivevano uno solo; il numero saltato restava un buco e
// «scattate» contava una foto in più. In fila, la seconda non trova più bozze.
let filaConferme = Promise.resolve();
export function confermaBozze(cantiere, autore, unaSolaBolla = false, fase = '') {
  const turno = filaConferme.then(() => confermaBozzeOra(cantiere, autore, unaSolaBolla, fase));
  filaConferme = turno.catch(() => {});
  return turno;
}

async function confermaBozzeOra(cantiere, autore, unaSolaBolla, fase) {
  const bozze = (await elenca()).filter(r => r.stato === 'bozza');
  if (bozze.length === 0) return 0;
  const idComune = unaSolaBolla ? crypto.randomUUID() : '';
  let pagina = 1;
  // Un invio, un momento d'ingresso in coda: è il tocco su Invia.
  const adesso = Date.now();
  // Una foto alla volta, perché a memoria quasi piena serva posto per una copia
  // sola: se una non passa ci si ferma, quelle prima sono in coda e quelle dopo
  // restano pronte. Se non passa nemmeno la prima l'errore esce.
  let passate = 0;
  for (const record of bozze) {
    record.stato = 'in_coda';
    segnaIngressoInCoda(record, adesso);
    record.cantiere = cantiere;
    record.fase = fase;
    record.autore = autore;
    // Anche una bolla di una pagina sola ha il suo idBolla: a valle la regola
    // è una — si raggruppa per idBolla — senza casi particolari da ricordare.
    record.idBolla = idComune || crypto.randomUUID();
    record.pagina = unaSolaBolla ? pagina : 1;
    record.pagine = unaSolaBolla ? bozze.length : 1;
    pagina += 1;
    try {
      await mettiInCoda([record]);
    } catch (errore) {
      if (passate === 0) throw errore;
      break;
    }
    passate += 1;
  }
  return passate;
}

// Conferma una sola bozza: usata dalla correzione del cantiere, dove non si
// possono coinvolgere le altre foto in attesa, che vanno su un altro cantiere.
// Rimando di una singola foto (correzione del cantiere dallo storico).
// `bolla` porta l'appartenenza dell'originale: una pagina corretta deve
// restare la stessa pagina della stessa bolla, altrimenti la correzione
// spezzerebbe in due una bolla di più pagine.
export async function confermaSingola(id, cantiere, autore, bolla = null, fase = undefined) {
  const record = (await elenca()).find(r => r.id === id && r.stato === 'bozza');
  if (!record) return false;
  record.stato = 'in_coda';
  segnaIngressoInCoda(record);
  record.cantiere = cantiere;
  // La fase: quella scelta nel riquadro «Cantiere o fase sbagliati?» (dalla
  // 0.41.1, dove si corregge anche la fase), anche vuota se la si è tolta
  // apposta; se chi chiama non la passa, quella dell'invio originale.
  record.fase = fase !== undefined ? (fase || '') : ((bolla && bolla.fase) || '');
  record.autore = autore;
  record.progressivo = await riservaProgressivi(1);
  record.idBolla = (bolla && bolla.idBolla) || crypto.randomUUID();
  record.pagina = (bolla && bolla.pagina) || 1;
  record.pagine = (bolla && bolla.pagine) || 1;
  await aggiorna(record);
  return true;
}

// Le foto inviate restano consultabili: si conservano le ultime N, le più
// vecchie si eliminano (la conferma del server è già arrivata).
export async function potaInviate(conservaUltime) {
  const inviate = (await elenca()).filter(r => r.stato === 'inviata');
  const daEliminare = inviate.slice(0, Math.max(0, inviate.length - conservaUltime));
  for (const record of daEliminare) {
    await elimina(record.id);
  }
  return daEliminare.length;
}

// Contatori del giorno per il collaudo sui numeri (scattate = confermate con Invia).
function giornoOggi() {
  return new Date().toLocaleDateString('sv-SE');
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

// Riparte il conteggio del giorno da zero. Serve quando l'ufficio cancella da
// SharePoint delle bolle mandate per sbaglio e queste vanno rimandate: senza
// azzerare, il contatore somma invii veri e invii annullati e il collaudo
// "scattate contro atterrate" non torna più.
// NON tocca il progressivo, che è la sequenza su cui si scoprono le bolle
// perse: azzerarlo aprirebbe un buco falso in raccolta.
export function azzeraContatoriOggi() {
  const prima = contatoriOggi();
  salvaContatori({ giorno: giornoOggi(), scattate: 0, inviate: 0 });
  return prima;
}

// Toglie dalla coda a video le foto già confermate dal server, che restano solo
// come promemoria. Le bolle non ancora confermate (bozza, in coda, in errore)
// non si toccano MAI: una foto non arrivata non deve poter sparire da qui.
// Lo storico resta intatto: è il registro del dispositivo, non un contatore.
export async function rimuoviInviate() {
  const inviate = (await elenca()).filter(r => r.stato === 'inviata');
  for (const record of inviate) {
    await elimina(record.id);
  }
  return inviate.length;
}

// --- Storico degli invii confermati -----------------------------------------

// Chiamata quando il server conferma: riga e miniatura restano anche dopo che
// la foto a piena risoluzione è stata potata dal dispositivo.
export async function registraInvio(record) {
  await transazione(STORE_STORICO, 'readwrite', store => store.put({
    idClient: record.id,
    commessa: record.cantiere,
    fase: record.fase || '',
    operatore: record.autore,
    dataInvio: record.timestampDispositivo,
    inviatoIl: record.inviatoIl || Date.now(),
    impronta: record.impronta || '',
    progressivo: record.progressivo || null,
    idBolla: record.idBolla || '',
    pagina: record.pagina || 1,
    pagine: record.pagine || 1,
  }));
  if (record.miniatura) {
    await transazione(STORE_MINIATURE, 'readwrite', store => store.put({
      idClient: record.id,
      blob: record.miniatura,
      inviatoIl: record.inviatoIl || Date.now(),
    }));
    await potaMiniature();
  }
}

// Le righe dello storico rilette dal server (dalla 0.46.0): solo quelle che il
// telefono non ha già, riconosciute dall'idClient, così una seconda lettura non
// fa doppioni e una riga del telefono — che ha la miniatura e l'impronta — non
// viene sostituita da una più povera. Le righe nuove non hanno immagine
// (`dalServer`): si vedono come una bolla con la foto potata.
export async function aggiungiDalServer(righe) {
  const noti = new Set((await elencaStorico()).map(r => r.idClient));
  let aggiunte = 0;
  for (const r of righe) {
    if (!r || !r.idClient || noti.has(r.idClient)) continue;
    noti.add(r.idClient);
    await transazione(STORE_STORICO, 'readwrite', store => store.put({
      idClient: r.idClient,
      commessa: r.commessa || '',
      fase: r.fase || '',
      operatore: r.operatore || '',
      dataInvio: r.dataScatto || '',
      inviatoIl: r.inviatoIl,
      impronta: '',
      progressivo: Number.isInteger(r.progressivo) ? r.progressivo : null,
      idBolla: r.idBolla || '',
      pagina: r.pagina || 1,
      pagine: r.pagine || 1,
      dalServer: true,
    }));
    aggiunte += 1;
  }
  return aggiunte;
}

// Ordine cronologico decrescente: l'ultimo invio in cima. Non carica immagini.
export function elencaStorico() {
  return transazione(STORE_STORICO, 'readonly', store => store.getAll())
    .then(righe => righe.sort((a, b) => b.inviatoIl - a.inviatoIl));
}

export function leggiMiniatura(idClient) {
  return transazione(STORE_MINIATURE, 'readonly', store => store.get(idClient))
    .then(riga => (riga ? riga.blob : null));
}

// Tetto alle miniature conservate: le righe più vecchie restano nell'elenco,
// ma senza immagine. Evita che lo storico cresca senza limite sul telefono.
export async function potaMiniature() {
  const righe = await transazione(STORE_MINIATURE, 'readonly', store => store.getAll());
  if (righe.length <= MINIATURE_DA_CONSERVARE) return 0;
  const daEliminare = righe
    .sort((a, b) => a.inviatoIl - b.inviatoIl)
    .slice(0, righe.length - MINIATURE_DA_CONSERVARE);
  for (const riga of daEliminare) {
    await transazione(STORE_MINIATURE, 'readwrite', store => store.delete(riga.idClient));
  }
  return daEliminare.length;
}

// Riconosce la stessa identica immagine già presente: stesso file scelto due
// volte dalla galleria ha la stessa impronta. Cerca sia tra le foto ancora in
// coda sia tra quelle già inviate.
export async function cercaPerImpronta(impronta) {
  if (!impronta) return null;
  const suDispositivo = (await elenca()).find(r => r.impronta === impronta);
  if (suDispositivo) {
    const dove = { bozza: 'bozza', inviata: 'inviata' }[suDispositivo.stato] || 'coda';
    return {
      dove,
      commessa: suDispositivo.cantiere,
      dataInvio: suDispositivo.timestampDispositivo,
    };
  }
  const righe = await transazione(STORE_STORICO, 'readonly', store => store.getAll());
  const inviata = righe
    .filter(r => r.impronta === impronta)
    .sort((a, b) => b.inviatoIl - a.inviatoIl)[0];
  if (!inviata) return null;
  return { dove: 'inviata', commessa: inviata.commessa, dataInvio: inviata.dataInvio };
}

// Recupero delle foto già confermate prima dell'introduzione dello storico:
// si esegue una volta sola, poi le righe esistono già.
export async function allineaStorico() {
  const inviate = (await elenca()).filter(r => r.stato === 'inviata');
  if (inviate.length === 0) return 0;
  const noti = new Set((await elencaStorico()).map(r => r.idClient));
  let aggiunte = 0;
  for (const record of inviate) {
    if (noti.has(record.id)) continue;
    await registraInvio(record);
    aggiunte += 1;
  }
  return aggiunte;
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
  await aggiorna(record);
  return record;
}

// «Correggi» una bolla (dalla 0.71.2, guasto n. 47): TUTTE le pagine della bolla ripartono, ognuna
// con la sua foto identica e il suo progressivo nuovo (consecutivi, nell'ordine delle pagine), sul
// cantiere e sulla fase nuovi. `idBolla`, `pagina` e `pagine` restano quelli dell'originale: il
// contratto con la raccolta non cambia e la correzione non spezza la bolla. `id` è una pagina
// qualunque della bolla, dalla coda (`id`) o dallo storico (`idClient`). Una correzione non è una
// bolla in più: non si conta fra le scattate né fra le inviate di oggi (`nonContare`).
// Esiti: { esito: 'ok', nuove } · 'assente' · 'gia_corretta' · 'non_arrivata' (una pagina è
// ancora in coda o in errore) · { esito: 'senza_foto', pagine } (non si fa niente a metà).
export async function correggiBolla(id, dati) {
  const inCoda = await elenca();
  const voci = [...await elencaStorico(), ...inCoda];
  const origine = inCoda.find(r => r.id === id) || voci.find(r => r.idClient === id);
  if (!origine) return { esito: 'assente' };
  const v = valutaCorrezione(origine, voci);
  if (v.caso !== 'ok') return { esito: v.caso, pagine: v.senzaFoto };
  const originali = v.pagine;
  const adesso = Date.now();
  const idComune = originali[0].idBolla || crypto.randomUUID();
  const nuove = [];
  for (let i = 0; i < originali.length; i += 1) {
    const originale = originali[i];
    const nuovo = nuovaBozza(
      originale.foto, originale.nome, originale.miniatura,
      originale.impronta, originale.qualita, originale.motivoQualita);
    nuovo.stato = 'in_coda';
    // Un millisecondo l'una: partono nell'ordine delle pagine.
    nuovo.creatoIl = adesso + i;
    segnaIngressoInCoda(nuovo, adesso);
    nuovo.cantiere = dati.cantiere;
    nuovo.fase = dati.fase || '';
    nuovo.autore = dati.autore || originale.autore;
    nuovo.idBolla = idComune;
    nuovo.pagina = originale.pagina || 1;
    nuovo.pagine = originale.pagine || 1;
    nuovo.nonContare = true;
    nuove.push(nuovo);
  }
  await mettiInCoda(nuove);
  return { esito: 'ok', nuove };
}
