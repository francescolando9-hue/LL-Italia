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
// scrive in INVITO_CHIAVE_FUNZIONI. Poi rilegge l'impostazione e controlla che
// sia uguale. Rieseguibile: se l'impostazione ha già quella chiave non riscrive
// niente. Quando la chiave predefinita delle funzioni cambia, si rilancia:
// altrimenti i dispositivi invitati dopo il cambio riceverebbero la chiave
// vecchia.
//
// Dove sta la chiave (rilettura della 0.66.0, punti 1 e 2):
// - MAI sulla riga di comando di `az`: si scrive con `--settings @file`, da un
//   file JSON in una cartella temporanea nuova (permessi del solo utente dove
//   il sistema li rispetta), tolta in `finally` anche se `az` fallisce.
// - MAI sullo schermo: di ogni chiamata ad `az` si stampano solo lo stato di
//   uscita e una frase nostra. L'uscita e gli errori di `az` non si stampano
//   (possono contenere valori), né i messaggi d'errore di Node (che riportano
//   la riga di comando). Per capire un errore si rilancia `az` a mano.
// - Niente shell per gli argomenti: su Windows `az` è un file .cmd, che si
//   lancia solo attraverso cmd.exe. Si cerca `az.cmd` nel PATH e si chiama
//   `cmd.exe /d /s /c ""…\az.cmd" "arg" …"` con le virgolette messe qui, e
//   argomenti controllati (niente `"`, `%`, `!`, `^`, a capo). Niente query
//   JMESPath con `|`: le impostazioni si leggono in JSON e si filtrano qui.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const NOME = 'INVITO_CHIAVE_FUNZIONI';
// I nomi di Azure: gruppo di risorse (lettere, cifre, . _ - ( )) e Function App
// (lettere, cifre, -). Tutto il resto si rifiuta prima di chiamare `az`.
const GRUPPO = /^[A-Za-z0-9._()-]{1,90}$/;
const APP = /^[A-Za-z0-9-]{2,60}$/;
// L'alfabeto delle chiavi di Azure Functions.
const FORMA_CHIAVE = /^[A-Za-z0-9_\-+/=]{20,200}$/;
// Un argomento che passa da cmd.exe dentro le virgolette: niente che cmd.exe
// interpreti anche lì (variabili, escape, fine delle virgolette, a capo).
const ARGOMENTO_SICURO = /^[^"%!^\u0000-\u001f]+$/;

function argomento(nome) {
  const i = process.argv.indexOf(`--${nome}`);
  return i > 0 ? String(process.argv[i + 1] || '') : '';
}

function fermati(frase) {
  console.error(frase);
  process.exit(1);
}

// `az.cmd` nel PATH, la prima cartella che lo ha.
function azDiWindows() {
  for (const cartella of String(process.env.PATH || '').split(';')) {
    const c = cartella.trim().replace(/^"(.*)"$/, '$1');
    if (!c) continue;
    const file = path.join(c, 'az.cmd');
    try {
      if (fs.statSync(file).isFile()) return file;
    } catch { /* non c'è qui */ }
  }
  return '';
}

// Una chiamata ad Azure CLI. Restituisce { ok, stato, uscita }: `uscita` è lo
// stdout, che resta qui dentro; lo stderr non si legge nemmeno.
function az(argomenti) {
  const opzioni = {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, maxBuffer: 16 * 1024 * 1024,
  };
  let r;
  if (process.platform === 'win32') {
    const file = azDiWindows();
    if (!file) return { ok: false, stato: 'az.cmd non trovato nel PATH', uscita: '' };
    const parti = [file, ...argomenti];
    if (!parti.every(a => ARGOMENTO_SICURO.test(a))) return { ok: false, stato: 'argomento non sicuro per cmd.exe', uscita: '' };
    const riga = `"${parti.map(a => `"${a}"`).join(' ')}"`;
    r = spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', riga], { ...opzioni, windowsVerbatimArguments: true });
  } else {
    r = spawnSync('az', argomenti, opzioni);
  }
  // Dell'errore di Node si tiene solo il codice (ENOENT, ETIMEDOUT…): il
  // messaggio può riportare la riga di comando.
  if (r.error) return { ok: false, stato: String(r.error.code || 'errore di avvio'), uscita: '' };
  return { ok: r.status === 0, stato: r.status === null ? `segnale ${r.signal}` : r.status, uscita: String(r.stdout || '') };
}

function azOFermati(argomenti, cosa) {
  const r = az(argomenti);
  if (!r.ok) fermati(`Azure CLI non è riuscito a ${cosa} (stato di uscita: ${r.stato}). Rilancia il comando di az a mano per vedere l'errore.`);
  return r.uscita;
}

// Il valore di INVITO_CHIAVE_FUNZIONI com'è adesso, o '' se non c'è.
function impostazionePresente(gruppo, app) {
  const uscita = azOFermati(['functionapp', 'config', 'appsettings', 'list', '-g', gruppo, '-n', app, '-o', 'json'], 'leggere le impostazioni della Function App');
  let elenco;
  try {
    elenco = JSON.parse(uscita);
  } catch {
    fermati('Le impostazioni lette con Azure CLI non sono JSON: non scrivo niente.');
  }
  if (!Array.isArray(elenco)) fermati('Le impostazioni lette con Azure CLI non sono un elenco: non scrivo niente.');
  const riga = elenco.find(s => s && s.name === NOME);
  return riga && typeof riga.value === 'string' ? riga.value : '';
}

// Scrive l'impostazione da un file temporaneo, tolto in ogni caso.
function scriviImpostazione(gruppo, app, chiave) {
  let cartella = '';
  try {
    cartella = fs.mkdtempSync(path.join(os.tmpdir(), 'llitalia-invito-'));
    try { fs.chmodSync(cartella, 0o700); } catch { /* su Windows contano i permessi della cartella temporanea dell'utente */ }
    const file = path.join(cartella, 'impostazione.json');
    fs.writeFileSync(file, JSON.stringify({ [NOME]: chiave }), { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    return az(['functionapp', 'config', 'appsettings', 'set', '-g', gruppo, '-n', app, '-o', 'none', '--settings', `@${file}`]);
  } finally {
    if (cartella) {
      try {
        fs.rmSync(cartella, { recursive: true, force: true });
      } catch {
        console.error(`Attenzione: la cartella temporanea ${cartella} non si è tolta: cancellala a mano (contiene la chiave).`);
      }
    }
  }
}

async function principale() {
  const gruppo = argomento('gruppo');
  const app = argomento('app');
  if (!gruppo || !app) fermati('Uso: node funzioni/strumenti/imposta-chiave-invito.js --gruppo <gruppo> --app <function app>');
  if (!GRUPPO.test(gruppo)) fermati('Il nome del gruppo di risorse ha caratteri che Azure non usa: controllalo.');
  if (!APP.test(app)) fermati('Il nome della Function App ha caratteri che Azure non usa: controllalo.');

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

  if (impostazionePresente(gruppo, app) === chiave) {
    console.log(`${NOME} su ${app} ha già la chiave predefinita (${chiave.length} caratteri): niente da fare.`);
    return;
  }
  const scritta = scriviImpostazione(gruppo, app, chiave);
  if (!scritta.ok) fermati(`Azure CLI non è riuscito a scrivere ${NOME} (stato di uscita: ${scritta.stato}). Rilancia lo script; se si ripete, prova a mano «az functionapp config appsettings list» per vedere se Azure risponde.`);
  if (impostazionePresente(gruppo, app) !== chiave) fermati(`${NOME} su ${app}, riletta dopo la scrittura, non è la chiave predefinita: controlla su Azure.`);
  console.log(`Impostata ${NOME} su ${app} (${chiave.length} caratteri, controllata sulle funzioni e riletta).`);
}

try {
  await principale();
} catch {
  // Nessun messaggio di Node: può contenere argomenti o valori.
  fermati('Errore inatteso nello script: niente è stato stampato dei dettagli. Rilancialo; se si ripete, avvisa lo sviluppo.');
}
