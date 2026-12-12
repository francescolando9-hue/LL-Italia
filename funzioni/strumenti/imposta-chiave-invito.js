// Mette nelle impostazioni della Function App la chiave che la funzione
// `accesso-invito` consegna al dispositivo che riscatta un invito (dalla
// 0.66.0, correzione degli accessi). Si usa AL RILASCIO delle funzioni, da chi
// rilascia (Francesco): non lo lancia lo sviluppo.
//
//   node funzioni/strumenti/imposta-chiave-invito.js --gruppo <gruppo> --app <function app>
//
// La chiave è quella che i telefoni usano già (`?code=`): la chiave predefinita
// delle funzioni (`functionKeys.default`), la stessa che legge ProvaFunzioni.ps1.
// Lo script la legge con Azure CLI, controlla che le funzioni la accettino
// (una chiamata a `segnalazioni-elenco` con un codice di accesso finto deve
// rispondere `token_non_valido` dalla funzione, non il 401 vuoto di Azure) e la
// scrive in INVITO_CHIAVE_FUNZIONI. La chiave non tocca mai il disco né lo
// schermo: sullo schermo escono solo la lunghezza e l'esito.
//
// Rieseguibile: se l'impostazione ha già quella chiave non riscrive niente.
// Quando la chiave predefinita delle funzioni cambia, si rilancia: altrimenti i
// dispositivi invitati dopo il cambio riceverebbero la chiave vecchia.
import { execFileSync } from 'node:child_process';

function argomento(nome) {
  const i = process.argv.indexOf(`--${nome}`);
  return i > 0 ? process.argv[i + 1] : '';
}

const gruppo = argomento('gruppo');
const app = argomento('app');
if (!gruppo || !app) {
  console.error('Uso: node funzioni/strumenti/imposta-chiave-invito.js --gruppo <gruppo> --app <function app>');
  process.exit(1);
}

// Su Windows `az` è un file .cmd: si chiama attraverso la shell.
const az = args => execFileSync('az', args, { encoding: 'utf8', shell: process.platform === 'win32' });

const chiave = az(['functionapp', 'keys', 'list', '-g', gruppo, '-n', app, '--query', 'functionKeys.default', '-o', 'tsv']).trim();
if (!chiave) {
  console.error('Chiave predefinita delle funzioni non leggibile con Azure CLI.');
  process.exit(1);
}
// Una chiave con caratteri fuori dall'alfabeto delle chiavi di Azure non si
// passa alla shell.
if (!/^[A-Za-z0-9_\-+/=]{20,200}$/.test(chiave)) {
  console.error(`Chiave con una forma inattesa (${chiave.length} caratteri): non la scrivo.`);
  process.exit(1);
}

const prova = await fetch(`https://${app}.azurewebsites.net/api/segnalazioni-elenco?code=${encodeURIComponent(chiave)}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: 'prova-della-chiave-0660' }),
});
const corpo = await prova.json().catch(() => null);
if (!corpo || corpo.esito !== 'token_non_valido') {
  console.error(`Le funzioni non accettano questa chiave (HTTP ${prova.status}): non la scrivo.`);
  process.exit(1);
}

const presente = az(['functionapp', 'config', 'appsettings', 'list', '-g', gruppo, '-n', app, '--query', "[?name=='INVITO_CHIAVE_FUNZIONI'].value | [0]", '-o', 'tsv']).trim();
if (presente === chiave) {
  console.log(`INVITO_CHIAVE_FUNZIONI su ${app} ha già la chiave predefinita (${chiave.length} caratteri): niente da fare.`);
  process.exit(0);
}
az(['functionapp', 'config', 'appsettings', 'set', '-g', gruppo, '-n', app, '-o', 'none', '--settings', `INVITO_CHIAVE_FUNZIONI=${chiave}`]);
console.log(`Impostata INVITO_CHIAVE_FUNZIONI su ${app} (${chiave.length} caratteri, controllata sulle funzioni).`);
