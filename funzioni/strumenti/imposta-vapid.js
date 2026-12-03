// Genera le chiavi VAPID delle notifiche e le mette nelle impostazioni della
// Function App (dalla 0.48.0, specifica 0.48.0 §3). Si usa AL RILASCIO, sul PC
// 24/7, da chi rilascia: non lo lancia lo sviluppo.
//
//   node funzioni/strumenti/imposta-vapid.js --gruppo <gruppo> --app <function app> [--soggetto mailto:<indirizzo>]
//
// Senza --soggetto vale mailto:francesco.lando@llitalia.com.
//
// La chiave privata non tocca mai il disco né lo schermo: nasce in memoria e
// passa ad `az functionapp config appsettings set`. Sullo schermo esce solo la
// chiave pubblica, per controllo.
//
// Se le chiavi ci sono già si ferma: chiavi nuove invalidano tutte le
// iscrizioni dei telefoni (ognuno dovrebbe ritoccare «Attiva le notifiche»).
// Per rigenerarle apposta: `--rigenera`.
import { execFileSync } from 'node:child_process';
import { generaChiaviVapid, chiaviNonValide } from '../src/webpush.js';

function argomento(nome) {
  const i = process.argv.indexOf(`--${nome}`);
  return i > 0 ? process.argv[i + 1] : '';
}

const gruppo = argomento('gruppo');
const app = argomento('app');
// Decisione di Francesco del 03/12/2026: il soggetto è il suo indirizzo.
const SOGGETTO_PREDEFINITO = 'mailto:francesco.lando@llitalia.com';
const soggetto = argomento('soggetto') || SOGGETTO_PREDEFINITO;
const rigenera = process.argv.includes('--rigenera');
if (!gruppo || !app || !/^mailto:|^https:/.test(soggetto)) {
  console.error('Uso: node funzioni/strumenti/imposta-vapid.js --gruppo <gruppo> --app <function app> [--soggetto mailto:<indirizzo>] [--rigenera]');
  process.exit(1);
}

// Su Windows `az` è un file .cmd: si chiama attraverso la shell.
const az = args => execFileSync('az', args, { encoding: 'utf8', shell: process.platform === 'win32' });

const presenti = JSON.parse(az(['functionapp', 'config', 'appsettings', 'list', '-g', gruppo, '-n', app, '-o', 'json']))
  .map(s => s.name);
if (presenti.includes('VAPID_PUBBLICA') && !rigenera) {
  console.error('Le chiavi VAPID ci sono già: niente da fare. Per rigenerarle (i telefoni dovranno riattivare le notifiche) aggiungi --rigenera.');
  process.exit(2);
}

const chiavi = { ...generaChiaviVapid(), soggetto };
const guasto = chiaviNonValide(chiavi);
if (guasto) {
  console.error(`Chiavi non valide: ${guasto}`);
  process.exit(1);
}
az(['functionapp', 'config', 'appsettings', 'set', '-g', gruppo, '-n', app, '-o', 'none', '--settings',
  `VAPID_PUBBLICA=${chiavi.pubblica}`, `VAPID_PRIVATA=${chiavi.privata}`, `VAPID_SOGGETTO=${chiavi.soggetto}`]);
console.log(`Impostate VAPID_PUBBLICA, VAPID_PRIVATA e VAPID_SOGGETTO su ${app}.`);
console.log(`Chiave pubblica (per controllo): ${chiavi.pubblica}`);
