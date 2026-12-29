// Dove stanno le segnalazioni: lista di SharePoint o database. Lo dice UNA
// impostazione delle funzioni, senza segreti, che cambia solo chi rilascia:
//
//   SEGNALAZIONI_ARCHIVIO
//     lista      (o assente) la lista di SharePoint: lo stesso archivio di prima;
//     fermo      le scritture aspettano: 503 `archivio_fermo` (src/regole.js), e i
//                telefoni tengono tutto in coda e riprovano da soli. Si legge
//                ancora dalla lista. Serve la sera del passaggio e al ritorno;
//     database   lo schema `segnalazioni` del database (src/segnalazioni-database.js).
//
// Un valore che non si riconosce vale `fermo`, e lo dice il registro: scrivere
// nel posto sbagliato farebbe perdere dei passi, aspettare no.
//
// Lo storico degli invii, le ultime foto del cantiere e i file delle raccolte
// NON sono segnalazioni: restano su SharePoint in ogni posizione.
export const IMPOSTAZIONE_SEGNALAZIONI = 'SEGNALAZIONI_ARCHIVIO';
export const POSIZIONI = ['lista', 'fermo', 'database'];

export function posizioneDa(valore, registra = () => {}) {
  const v = String(valore === undefined || valore === null ? '' : valore).trim().toLowerCase();
  if (v === '') return 'lista';
  if (POSIZIONI.includes(v)) return v;
  registra('interruttore', new Error(`${IMPOSTAZIONE_SEGNALAZIONI}: valore sconosciuto, trattato come fermo`));
  return 'fermo';
}

const DELLE_RACCOLTE = ['storicoInvii', 'fotoCantiere', 'fileFotoCantiere', 'scaricaFile'];

// `lista` e `database` sono due funzioni che danno l'archivio: quello che non
// serve non si apre (con `lista` il database non si sfiora).
export function creaArchivioSegnalazioni({ posizione, lista, database }) {
  if (posizione === 'lista') return lista();
  if (posizione === 'fermo') return { ...lista(), fermo: true };
  if (posizione !== 'database') throw new Error(`posizione sconosciuta: ${posizione}`);
  const raccolte = lista();
  return { ...database(), ...Object.fromEntries(DELLE_RACCOLTE.map(n => [n, raccolte[n]])) };
}
