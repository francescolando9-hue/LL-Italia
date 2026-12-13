// Mette nelle impostazioni della Function App la chiave che la funzione
// `accesso-invito` consegna al dispositivo che riscatta un invito (dalla
// 0.66.0, correzione degli accessi) e, dalla 0.66.2, a quello che riprende il
// collegamento (`rinnova`). Si usa AL RILASCIO delle funzioni e a ogni cambio
// della chiave, da chi rilascia (Francesco): non lo lancia lo sviluppo.
//
//   node funzioni/strumenti/imposta-chiave-invito.js --gruppo <gruppo> --app <function app>
//
// La chiave è quella che i telefoni usano già (`?code=`): la chiave predefinita
// delle funzioni (`functionKeys.default`), la stessa che legge ProvaFunzioni.ps1.
// Lo script la legge con Azure CLI, controlla che le funzioni la accettino
// (una chiamata a `segnalazioni-elenco` con un codice di accesso finto deve
// rispondere `token_non_valido` dalla funzione, non il 401 vuoto di Azure) e la
// scrive in INVITO_CHIAVE_FUNZIONI. Poi rilegge l'impostazione e controlla che
// sia uguale. Rieseguibile: se l'impostazione ha già quella chiave non riscrive
// niente. Quando la chiave predefinita delle funzioni cambia, si rilancia:
// altrimenti i dispositivi invitati, o ripresi, dopo il cambio riceverebbero
// la chiave vecchia.
//
// Dove sta la chiave: mai sulla riga di comando di `az`, mai sullo schermo
// (le regole e il modo stanno in strumenti/az-sicuro.js, comuni agli strumenti
// che scrivono segreti).
import {
  gruppoEApp, azOFermati, fermati, impostazionePresente, scriviImpostazione,
} from './az-sicuro.js';

const NOME = 'INVITO_CHIAVE_FUNZIONI';
// L'alfabeto delle chiavi di Azure Functions.
const FORMA_CHIAVE = /^[A-Za-z0-9_\-+/=]{20,200}$/;

async function principale() {
  const { gruppo, app } = gruppoEApp('Uso: node funzioni/strumenti/imposta-chiave-invito.js --gruppo <gruppo> --app <function app>');

  const chiave = azOFermati(['functionapp', 'keys', 'list', '-g', gruppo, '-n', app, '--query', 'functionKeys.default', '-o', 'tsv'], 'leggere la chiave predefinita delle funzioni').trim();
  if (!chiave) fermati('Chiave predefinita delle funzioni non leggibile con Azure CLI.');
  if (!FORMA_CHIAVE.test(chiave)) fermati(`Chiave con una forma inattesa (${chiave.length} caratteri): non la scrivo.`);

  let corpo = null;
  let statoHttp = 0;
  try {
    const prova = await fetch(`https://${app}.azurewebsites.net/api/segnalazioni-elenco?code=${encodeURIComponent(chiave)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: 'prova-della-chiave-0660' }),
    });
    statoHttp = prova.status;
    corpo = await prova.json().catch(() => null);
  } catch {
    // Il messaggio dell'errore può contenere l'indirizzo, con la chiave.
    fermati('Le funzioni non si raggiungono per provare la chiave: non la scrivo.');
  }
  if (!corpo || corpo.esito !== 'token_non_valido') fermati(`Le funzioni non accettano questa chiave (HTTP ${statoHttp}): non la scrivo.`);

  if (impostazionePresente(gruppo, app, NOME) === chiave) {
    console.log(`${NOME} su ${app} ha già la chiave predefinita (${chiave.length} caratteri): niente da fare.`);
    return;
  }
  const scritta = scriviImpostazione(gruppo, app, NOME, chiave, 'la chiave');
  if (!scritta.ok) fermati(`Azure CLI non è riuscito a scrivere ${NOME} (stato di uscita: ${scritta.stato}). Rilancia lo script; se si ripete, prova a mano «az functionapp config appsettings list» per vedere se Azure risponde.`);
  if (impostazionePresente(gruppo, app, NOME) !== chiave) fermati(`${NOME} su ${app}, riletta dopo la scrittura, non è la chiave predefinita: controlla su Azure.`);
  console.log(`Impostata ${NOME} su ${app} (${chiave.length} caratteri, controllata sulle funzioni e riletta).`);
}

try {
  await principale();
} catch {
  // Nessun messaggio di Node: può contenere argomenti o valori.
  fermati('Errore inatteso nello script: niente è stato stampato dei dettagli. Rilancialo; se si ripete, avvisa lo sviluppo.');
}
