// Le chiamate ad Azure CLI degli strumenti che scrivono segreti nelle
// impostazioni della Function App (dalla 0.66.2: prima stavano solo in
// imposta-chiave-invito.js, della 0.66.0; ora le usa anche
// imposta-token-segnalazioni.js). Una copia sola: due copie della stessa
// cautela divergono.
//
// Le regole (rilettura della 0.66.0, punti 1 e 2):
// - un segreto MAI sulla riga di comando di `az`: si scrive con
//   `--settings @file`, da un file JSON in una cartella temporanea nuova
//   (permessi del solo utente dove il sistema li rispetta), tolta in `finally`
//   anche se `az` fallisce;
// - MAI sullo schermo: di ogni chiamata ad `az` si stampano solo lo stato di
//   uscita e una frase nostra. L'uscita e gli errori di `az` non si stampano
//   (possono contenere valori), né i messaggi d'errore di Node (che riportano
//   la riga di comando). Per capire un errore si rilancia `az` a mano;
// - niente shell per gli argomenti: su Windows `az` è un file .cmd, che si
//   lancia solo attraverso cmd.exe. Si cerca `az.cmd` nel PATH e si chiama
//   `cmd.exe /d /s /c ""…\az.cmd" "arg" …"` con le virgolette messe qui, e
//   argomenti controllati (niente `"`, `%`, `!`, `^`, a capo). Niente query
//   JMESPath con `|`: le impostazioni si leggono in JSON e si filtrano qui.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// I nomi di Azure: gruppo di risorse (lettere, cifre, . _ - ( )) e Function App
// (lettere, cifre, -). Tutto il resto si rifiuta prima di chiamare `az`.
export const GRUPPO = /^[A-Za-z0-9._()-]{1,90}$/;
export const APP = /^[A-Za-z0-9-]{2,60}$/;
// Un argomento che passa da cmd.exe dentro le virgolette: niente che cmd.exe
// interpreti anche lì (variabili, escape, fine delle virgolette, a capo).
const ARGOMENTO_SICURO = /^[^"%!^\u0000-\u001f]+$/;

export function argomento(nome) {
  const i = process.argv.indexOf(`--${nome}`);
  return i > 0 ? String(process.argv[i + 1] || '') : '';
}

export function fermati(frase) {
  console.error(frase);
  process.exit(1);
}

// Gruppo e Function App dalla riga di comando, controllati, o si ferma.
export function gruppoEApp(uso) {
  const gruppo = argomento('gruppo');
  const app = argomento('app');
  if (!gruppo || !app) fermati(uso);
  if (!GRUPPO.test(gruppo)) fermati('Il nome del gruppo di risorse ha caratteri che Azure non usa: controllalo.');
  if (!APP.test(app)) fermati('Il nome della Function App ha caratteri che Azure non usa: controllalo.');
  return { gruppo, app };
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
export function az(argomenti) {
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

export function azOFermati(argomenti, cosa) {
  const r = az(argomenti);
  if (!r.ok) fermati(`Azure CLI non è riuscito a ${cosa} (stato di uscita: ${r.stato}). Rilancia il comando di az a mano per vedere l'errore.`);
  return r.uscita;
}

// Il valore dell'impostazione `nome` com'è adesso, o '' se non c'è.
export function impostazionePresente(gruppo, app, nome) {
  const uscita = azOFermati(['functionapp', 'config', 'appsettings', 'list', '-g', gruppo, '-n', app, '-o', 'json'], 'leggere le impostazioni della Function App');
  let elenco;
  try {
    elenco = JSON.parse(uscita);
  } catch {
    fermati('Le impostazioni lette con Azure CLI non sono JSON: non scrivo niente.');
  }
  if (!Array.isArray(elenco)) fermati('Le impostazioni lette con Azure CLI non sono un elenco: non scrivo niente.');
  const riga = elenco.find(s => s && s.name === nome);
  return riga && typeof riga.value === 'string' ? riga.value : '';
}

// Scrive l'impostazione `nome` = `valore` da un file temporaneo, tolto in ogni
// caso. `cosa` serve solo alla frase se la cartella non si toglie.
export function scriviImpostazione(gruppo, app, nome, valore, cosa = 'il valore') {
  let cartella = '';
  try {
    cartella = fs.mkdtempSync(path.join(os.tmpdir(), 'llitalia-impostazione-'));
    try { fs.chmodSync(cartella, 0o700); } catch { /* su Windows contano i permessi della cartella temporanea dell'utente */ }
    const file = path.join(cartella, 'impostazione.json');
    fs.writeFileSync(file, JSON.stringify({ [nome]: valore }), { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    return az(['functionapp', 'config', 'appsettings', 'set', '-g', gruppo, '-n', app, '-o', 'none', '--settings', `@${file}`]);
  } finally {
    if (cartella) {
      try {
        fs.rmSync(cartella, { recursive: true, force: true });
      } catch {
        console.error(`Attenzione: la cartella temporanea ${cartella} non si è tolta: cancellala a mano (contiene ${cosa}).`);
      }
    }
  }
}
