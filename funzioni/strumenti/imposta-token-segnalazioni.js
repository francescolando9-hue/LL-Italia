// Cambia il codice di accesso delle funzioni (TOKEN_SEGNALAZIONI) con uno
// nuovo, casuale (dalla 0.66.2, decisione di Francesco del 13/12/2026). Si usa
// solo DOPO che la 0.66.2 è in linea su tutti i telefoni: i dispositivi
// registrati riprendono il codice nuovo da soli con `rinnova` (funzione
// `accesso-invito`); un'app di prima resterebbe fuori e andrebbe reinvitata.
// Lo lancia chi rilascia (Francesco): non lo lancia lo sviluppo.
//
//   node funzioni/strumenti/imposta-token-segnalazioni.js --gruppo <gruppo> --app <function app> --conferma
//
// Senza `--conferma` non fa niente: cambiare il codice tocca tutti i
// dispositivi. Prima di scrivere controlla che INVITO_CHIAVE_FUNZIONI ci sia
// (senza, `rinnova` risponde 503 e nessun telefono riprenderebbe il codice).
// Il codice nuovo è `LLI-SEGN-` + 32 byte casuali di `crypto.randomBytes` in
// base64url (52 caratteri), diverso da quello di prima. Si scrive, si rilegge
// e si confronta qui dentro. Ogni esecuzione è un cambio nuovo: rilanciarla
// dopo un errore a metà è sicuro (si scrive un altro codice, i telefoni lo
// riprendono lo stesso).
//
// Dove sta il codice: mai sulla riga di comando di `az`, mai sullo schermo
// (le regole e il modo stanno in strumenti/az-sicuro.js, comuni agli strumenti
// che scrivono segreti). Sullo schermo va solo la sua lunghezza.
import crypto from 'node:crypto';
import {
  gruppoEApp, fermati, impostazionePresente, scriviImpostazione,
} from './az-sicuro.js';

const NOME = 'TOKEN_SEGNALAZIONI';
const PREFISSO = 'LLI-SEGN-';
const BYTE_CASUALI = 32;
const USO = 'Uso: node funzioni/strumenti/imposta-token-segnalazioni.js --gruppo <gruppo> --app <function app> --conferma';

const nuovoToken = () => `${PREFISSO}${crypto.randomBytes(BYTE_CASUALI).toString('base64url')}`;

async function principale() {
  const { gruppo, app } = gruppoEApp(USO);
  if (!process.argv.includes('--conferma')) {
    fermati(`${USO}\nCambia il codice di accesso di tutti i dispositivi: lancialo solo quando la 0.66.2 è su tutti i telefoni, con --conferma.`);
  }

  if (!impostazionePresente(gruppo, app, 'INVITO_CHIAVE_FUNZIONI')) {
    fermati('Su questa Function App manca INVITO_CHIAVE_FUNZIONI: i telefoni non potrebbero riprendere il codice. Lancia prima imposta-chiave-invito.js; non scrivo niente.');
  }
  const prima = impostazionePresente(gruppo, app, NOME);
  let token = nuovoToken();
  while (token === prima) token = nuovoToken();

  const scritta = scriviImpostazione(gruppo, app, NOME, token, 'il codice di accesso');
  if (!scritta.ok) fermati(`Azure CLI non è riuscito a scrivere ${NOME} (stato di uscita: ${scritta.stato}). Il codice di prima resta valido solo se Azure non l'ha cambiato: rilancia lo script.`);
  if (impostazionePresente(gruppo, app, NOME) !== token) fermati(`${NOME} su ${app}, riletto dopo la scrittura, non è quello scritto: rilancia lo script e controlla su Azure.`);
  console.log(`Impostato un ${NOME} nuovo su ${app} (${token.length} caratteri, riletto). I telefoni con la 0.66.2 lo riprendono alla prossima richiesta.`);
}

try {
  await principale();
} catch {
  // Nessun messaggio di Node: può contenere argomenti o valori.
  fermati('Errore inatteso nello script: niente è stato stampato dei dettagli. Rilancialo; se si ripete, avvisa lo sviluppo.');
}
