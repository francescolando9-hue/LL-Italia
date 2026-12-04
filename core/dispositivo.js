// Identificativo stabile dell'installazione, uno per telefono, condiviso da
// tutti i moduli.
//
// Perché sta nella shell e non in un modulo: è l'identità del dispositivo, non
// di una funzione. Serve alle bolle per dare un titolare certo alla sequenza
// dei progressivi, e serve alle foto di cantiere per lo stesso motivo. Se ogni
// modulo se ne tenesse una copia, due verità finirebbero per divergere e il
// controllo di continuità — che è l'unica prova che nulla si è perso fra
// telefono e raccolta — smetterebbe di valere.
//
// Perché in IndexedDB e non in localStorage: è la scelta già presa quando
// l'identificativo viveva accanto al contatore progressivo delle bolle.
// localStorage è più esposto alle pulizie del browser, e un identificativo che
// cambia da solo spezza la sequenza in raccolta senza dare alcun segnale.
//
// Migrazione: sui telefoni che usano l'app da prima di questa versione
// l'identificativo esiste già dentro il database delle bolle. Va RIPRESO, non
// rigenerato: un id nuovo farebbe apparire in raccolta due dispositivi dove ce
// n'è uno, e la sequenza delle bolle già inviate risulterebbe interrotta.

const NOME_DB = 'llitalia-dispositivo';
const STORE = 'identita';
const CHIAVE = 'idDispositivo';
// Dalla 0.50.0 (specifica 0.50.0 §2) lo stesso database tiene, in uno store
// suo, la chiave del telefono per lo Stato fatture (core/chiave-telefono.js).
// Versione 2 del database: chi apre con la 1 un database già alla 2 riceve un
// errore, quindi la versione si apre SOLO da qui (`apriDatabase`).
const VERSIONE_DB = 2;
export const STORE_CHIAVI = 'chiavi';

// Dove l'identificativo viveva prima: database del modulo Bolle, accanto al
// contatore. Si legge solo per ereditarlo; nessun modulo viene importato, così
// la shell non dipende da un modulo.
const DB_PRECEDENTE = 'llitalia-bolle';
const STORE_PRECEDENTE = 'contatore';

let dbPromise = null;
let idPromise = null;

// Il passaggio dalla versione 1 alla 2 (0.50.0) aspetta che ogni altra scheda
// o finestra dell'app chiuda il database. Due regole:
//   - questa versione chiude il suo appena un'altra ne chiede una più nuova
//     (`onversionchange`), così non blocca la prossima;
//   - se a bloccare è una scheda vecchia, che non lo chiude, l'apertura non
//     resta appesa per sempre: si rifiuta con il caso `database_bloccato`, che
//     ha la sua frase, e la volta dopo si riprova.
function apri() {
  if (!dbPromise) {
    dbPromise = new Promise((risolvi, rifiuta) => {
      let rinunciato = false;
      const richiesta = indexedDB.open(NOME_DB, VERSIONE_DB);
      richiesta.onblocked = () => {
        rinunciato = true;
        dbPromise = null;
        const e = new Error('database del dispositivo tenuto aperto da un\'altra scheda con una versione vecchia');
        e.caso = 'database_bloccato';
        rifiuta(e);
      };
      richiesta.onupgradeneeded = () => {
        const db = richiesta.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'chiave' });
        }
        if (!db.objectStoreNames.contains(STORE_CHIAVI)) {
          db.createObjectStore(STORE_CHIAVI, { keyPath: 'chiave' });
        }
      };
      richiesta.onsuccess = () => {
        const db = richiesta.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        // Arrivato dopo la rinuncia (l'altra scheda si è chiusa): non serve più.
        if (rinunciato) {
          db.close();
          return;
        }
        risolvi(db);
      };
      // Un errore non resta in memoria: la volta dopo si riprova.
      richiesta.onerror = () => {
        if (!rinunciato) dbPromise = null;
        rifiuta(richiesta.error);
      };
    });
  }
  return dbPromise;
}

export const apriDatabase = apri;

// Identificativo lasciato dalle versioni precedenti, se c'è. Non fa rumore in
// nessun caso: un database che non esiste, uno store che non c'è o un errore
// qualunque valgono "nessuna eredità", e si genera un id nuovo.
function idPrecedente() {
  return new Promise(risolvi => {
    let richiesta;
    try {
      richiesta = indexedDB.open(DB_PRECEDENTE);
    } catch {
      risolvi('');
      return;
    }
    richiesta.onerror = () => risolvi('');
    richiesta.onblocked = () => risolvi('');
    richiesta.onsuccess = () => {
      const db = richiesta.result;
      if (!db.objectStoreNames.contains(STORE_PRECEDENTE)) {
        db.close();
        risolvi('');
        return;
      }
      try {
        const lettura = db.transaction(STORE_PRECEDENTE, 'readonly')
          .objectStore(STORE_PRECEDENTE).get(CHIAVE);
        lettura.onsuccess = () => {
          const valore = (lettura.result && lettura.result.valore) || '';
          db.close();
          risolvi(valore);
        };
        lettura.onerror = () => { db.close(); risolvi(''); };
      } catch {
        db.close();
        risolvi('');
      }
    };
  });
}

function leggiOScrivi(ereditato) {
  return apri().then(db => new Promise((risolvi, rifiuta) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    let id = '';
    const lettura = store.get(CHIAVE);
    lettura.onsuccess = () => {
      id = (lettura.result && lettura.result.valore) || '';
      // Lettura e scrittura nella stessa transazione: due viste che aprono
      // insieme l'app non devono poter generare due identità diverse.
      if (!id) {
        id = ereditato || crypto.randomUUID();
        store.put({ chiave: CHIAVE, valore: id });
      }
    };
    tx.oncomplete = () => risolvi(id);
    tx.onerror = () => rifiuta(tx.error);
    tx.onabort = () => rifiuta(tx.error);
  }));
}

// Solo lettura (dalla 0.49.0), per la pagina Informazioni: una pagina che si
// apre per guardare non deve scrivere niente sul telefono. Se l'identificativo
// c'è lo restituisce; se c'è solo quello lasciato nel database delle bolle,
// restituisce quello, senza migrarlo; se non c'è ancora, stringa vuota — lo
// crea il primo invio, come sempre.
//
// Un database si apre senza crearlo così: apertura senza versione e, se il
// browser chiama `onupgradeneeded` (vuol dire che non c'era), si annulla la
// transazione di creazione: il database non nasce e la richiesta va in errore.
// Funziona anche dove `indexedDB.databases()` non c'è.
function apriSeEsiste(nome) {
  return new Promise(risolvi => {
    let richiesta;
    try {
      richiesta = indexedDB.open(nome);
    } catch {
      risolvi(null);
      return;
    }
    richiesta.onupgradeneeded = () => { richiesta.transaction.abort(); };
    richiesta.onsuccess = () => risolvi(richiesta.result);
    richiesta.onerror = evento => { if (evento && evento.preventDefault) evento.preventDefault(); risolvi(null); };
    richiesta.onblocked = () => risolvi(null);
  });
}

function leggiValore(db, store) {
  return new Promise(risolvi => {
    if (!db || !db.objectStoreNames.contains(store)) { if (db) db.close(); risolvi(''); return; }
    try {
      const lettura = db.transaction(store, 'readonly').objectStore(store).get(CHIAVE);
      lettura.onsuccess = () => { db.close(); risolvi((lettura.result && lettura.result.valore) || ''); };
      lettura.onerror = () => { db.close(); risolvi(''); };
    } catch {
      db.close();
      risolvi('');
    }
  });
}

export async function leggiIdDispositivo() {
  const proprio = await leggiValore(await apriSeEsiste(NOME_DB), STORE);
  if (proprio) return proprio;
  return leggiValore(await apriSeEsiste(DB_PRECEDENTE), STORE_PRECEDENTE);
}

// Una sola lettura per sessione: la eredità si valuta una volta sola, e le
// chiamate successive tornano subito. Un errore non viene memorizzato, così un
// problema momentaneo non rende l'id indisponibile per tutta la sessione.
export function idDispositivo() {
  if (!idPromise) {
    idPromise = idPrecedente()
      .then(ereditato => leggiOScrivi(ereditato))
      .catch(errore => { idPromise = null; throw errore; });
  }
  return idPromise;
}
