// Dove stanno le segnalazioni: lista di SharePoint o database. Lo dice UNA
// impostazione delle funzioni, senza segreti, che cambia solo chi rilascia:
//
//   SEGNALAZIONI_ARCHIVIO
//     lista           (o assente) la lista di SharePoint: lo stesso archivio di prima;
//     fermo           le scritture aspettano: 503 `archivio_fermo` (src/regole.js), e i
//                     telefoni tengono tutto in coda e riprovano da soli. Si legge
//                     dalla lista. Serve la sera del passaggio, PRIMA della copia;
//     fermo-database  scritture ferme allo stesso modo, letture dal database. Serve
//                     DOPO la copia e per tornare indietro: la lista allora è vecchia,
//                     e mostrerebbe di nuovo aperte le segnalazioni chiuse;
//     database        lo schema `segnalazioni` del database (src/segnalazioni-database.js).
//                     Senza i task collegati vale `fermo-database`, e lo dice il registro:
//                     i to do darebbero errore a ogni tentativo e una chiusura non
//                     arriverebbe al suo task.
//
// Un valore che non si riconosce non dice quale delle due letture è giusta: non si
// scrive e non si legge (503), e lo dice il registro. I telefoni tengono i passi in
// coda e l'ultimo elenco letto, con la sua ora.
//
// Lo storico degli invii, le ultime foto del cantiere e i file delle raccolte
// NON sono segnalazioni: restano su SharePoint in ogni posizione.
export const IMPOSTAZIONE_SEGNALAZIONI = 'SEGNALAZIONI_ARCHIVIO';
export const POSIZIONI = ['lista', 'fermo', 'fermo-database', 'database'];

export function posizioneDa(valore, registra = () => {}) {
  const v = String(valore === undefined || valore === null ? '' : valore).trim().toLowerCase();
  if (v === '') return 'lista';
  if (POSIZIONI.includes(v)) return v;
  registra('interruttore', new Error(`${IMPOSTAZIONE_SEGNALAZIONI}: valore sconosciuto, segnalazioni ferme anche in lettura`));
  return 'sconosciuta';
}

const DELLE_RACCOLTE = ['storicoInvii', 'fotoCantiere', 'fileFotoCantiere', 'scaricaFile'];

// `lista` e `database` sono due funzioni che danno l'archivio: quello che non
// serve non si apre (con `lista` il database non si sfiora).
export function creaArchivioSegnalazioni({ posizione, lista, database, registra = () => {} }) {
  if (posizione === 'lista') return lista();
  if (posizione === 'fermo') return { ...lista(), fermo: true };
  const tutte = lista();
  const raccolte = Object.fromEntries(DELLE_RACCOLTE.map(n => [n, tutte[n]]));
  if (posizione === 'sconosciuta') return { ...raccolte, fermo: true, nonSiLegge: true };
  if (posizione !== 'database' && posizione !== 'fermo-database') throw new Error(`posizione sconosciuta: ${posizione}`);
  const archivio = { ...database(), ...raccolte };
  if (posizione === 'fermo-database') return { ...archivio, fermo: true };
  if (archivio.taskCollegati) return archivio;
  registra('interruttore', new Error(`${IMPOSTAZIONE_SEGNALAZIONI}: i task non sono collegati al database, scritture ferme come con fermo-database`));
  return { ...archivio, fermo: true };
}
