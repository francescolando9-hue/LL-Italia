// Un Azure CLI finto per il collaudo di strumenti/imposta-chiave-invito.js
// (rilettura della 0.66.0, punti 1 e 2) e, dalla 0.66.2, di
// strumenti/imposta-token-segnalazioni.js. Non tocca Azure.
//
// Lo lancia un `az.cmd` (Windows) o un `az` (altri sistemi) messo in testa al
// PATH dal collaudo. Ambiente:
//   FINTO_AZ_LOG       file dove aggiungere, una riga JSON a chiamata, gli
//                      argomenti ricevuti (mai il valore del file @…);
//   FINTO_AZ_STATO     file JSON con lo stato delle impostazioni finte:
//                      `valore` è INVITO_CHIAVE_FUNZIONI, `altre` le altre
//                      impostazioni scritte ({ NOME: valore }), `scritture` il
//                      numero di `appsettings set` riusciti;
//   FINTO_AZ_CHIAVE    la chiave predefinita finta;
//   FINTO_AZ_FALLISCI  'keys' o 'set': quella chiamata esce con 1 e scrive la
//                      chiave (e, per 'set', i valori del file) su stdout e
//                      stderr, come un az che li riporta nell'errore;
//                      dalla 0.70.0 anche 'zip' (config-zip) e 'token'
//                      (get-access-token).
//
// Dalla 0.70.0 (funzioni sul Flex), senza `--query`, con `-o json`:
//   `functionapp keys list` → { functionKeys: { default }, masterKey, systemKeys };
//   `resource show … --resource-type Microsoft.Web/sites` → { properties:
//     { defaultHostName } }, il nome host da FINTO_AZ_HOST ('-' = assente);
//   `functionapp deployment source config-zip` → registra `--src` (impronta
//     SHA-256 del file in `voce.impronta`) e risponde come az;
//   `account get-access-token` → { accessToken: FINTO_AZ_TOKEN, subscription:
//     FINTO_AZ_SOTTOSCRIZIONE }; `account show` → { id: FINTO_AZ_SOTTOSCRIZIONE }.
import crypto from 'node:crypto';
import fs from 'node:fs';

const argomenti = process.argv.slice(2);
const chiave = process.env.FINTO_AZ_CHIAVE || '';
const fallisci = process.env.FINTO_AZ_FALLISCI || '';
const leggiStato = () => {
  try { return JSON.parse(fs.readFileSync(process.env.FINTO_AZ_STATO, 'utf8')); } catch { return {}; }
};
const stato = leggiStato();
const voce = { argomenti };
const comando = argomenti.slice(0, 4).join(' ');

function esci(codice, uscita = '') {
  fs.appendFileSync(process.env.FINTO_AZ_LOG, `${JSON.stringify(voce)}\n`);
  fs.writeFileSync(process.env.FINTO_AZ_STATO, JSON.stringify(stato));
  if (uscita) process.stdout.write(uscita);
  process.exit(codice);
}
function fallito(valori = []) {
  process.stdout.write(`chiave ${chiave} ${valori.join(' ')}\n`);
  process.stderr.write(`ERROR: Operation failed with settings INVITO_CHIAVE_FUNZIONI=${chiave} ${valori.map(v => `VALORE=${v}`).join(' ')}\n`);
  esci(1);
}

const valoreDi = nome => {
  const i = argomenti.indexOf(nome);
  return i >= 0 ? argomenti[i + 1] : undefined;
};
const sottoscrizione = process.env.FINTO_AZ_SOTTOSCRIZIONE || '00000000-0000-4000-8000-000000000700';

if (argomenti.join(' ').startsWith('functionapp keys list') && !argomenti.includes('--query')) {
  if (fallisci === 'keys') fallito();
  esci(0, JSON.stringify({ functionKeys: { default: chiave }, masterKey: 'chiave-principale-finta', systemKeys: {} }));
} else if (argomenti.join(' ').startsWith('functionapp keys list')) {
  if (fallisci === 'keys') fallito();
  esci(0, `${chiave}\n`);
} else if (argomenti[0] === 'resource' && argomenti[1] === 'show') {
  voce.tipo = valoreDi('--resource-type');
  const host = process.env.FINTO_AZ_HOST === undefined ? 'app-collaudo.azurewebsites.net' : process.env.FINTO_AZ_HOST;
  esci(0, JSON.stringify({ name: valoreDi('-n'), properties: host === '-' ? { state: 'Running' } : { state: 'Running', defaultHostName: host } }));
} else if (argomenti.slice(0, 4).join(' ') === 'functionapp deployment source config-zip') {
  const src = valoreDi('--src') || '';
  voce.impronta = fs.existsSync(src) ? crypto.createHash('sha256').update(fs.readFileSync(src)).digest('hex') : '';
  if (fallisci === 'zip') {
    process.stderr.write('ERROR: caricamento finto fallito\n');
    esci(1);
  }
  esci(0, JSON.stringify({ status: 'Succeeded', complete: true }));
} else if (argomenti[0] === 'account' && argomenti[1] === 'get-access-token') {
  if (fallisci === 'token') esci(1);
  esci(0, JSON.stringify({ accessToken: process.env.FINTO_AZ_TOKEN || 'token-finto', subscription: sottoscrizione, tokenType: 'Bearer' }));
} else if (argomenti[0] === 'account' && argomenti[1] === 'show') {
  esci(0, JSON.stringify({ id: sottoscrizione, name: 'sottoscrizione finta' }));
} else if (comando === 'functionapp config appsettings list' && argomenti.includes('--query')) {
  // ProvaFunzioni.ps1 (dalla 0.66.2 nel collaudo): legge un valore con la
  // query JMESPath e `-o tsv`.
  const q = argomenti[argomenti.indexOf('--query') + 1] || '';
  const nome = (q.match(/name=='([A-Z_]+)'/) || [])[1] || '';
  const valore = nome === 'INVITO_CHIAVE_FUNZIONI' ? stato.valore : (stato.altre || {})[nome];
  voce.query = nome;
  esci(0, valore ? `${valore}\n` : '');
} else if (comando === 'functionapp config appsettings list') {
  const elenco = [{ name: 'ALTRA_IMPOSTAZIONE', value: 'x', slotSetting: false }];
  if (stato.valore) elenco.push({ name: 'INVITO_CHIAVE_FUNZIONI', value: stato.valore, slotSetting: false });
  for (const [name, value] of Object.entries(stato.altre || {})) elenco.push({ name, value, slotSetting: false });
  esci(0, JSON.stringify(elenco));
} else if (comando === 'functionapp config appsettings set') {
  const i = argomenti.indexOf('--settings');
  const v = argomenti[i + 1] || '';
  if (!v.startsWith('@')) {
    voce.settingsSenzaFile = true;
    esci(2);
  }
  const file = v.slice(1);
  voce.file = file;
  const contenuto = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (fallisci === 'set') {
    // Il collaudo deve sapere che cosa cercare sullo schermo.
    stato.tentati = Object.values(contenuto);
    fallito(Object.values(contenuto));
  }
  for (const [nome, valore] of Object.entries(contenuto)) {
    if (nome === 'INVITO_CHIAVE_FUNZIONI') stato.valore = valore;
    else stato.altre = { ...(stato.altre || {}), [nome]: valore };
  }
  stato.scritture = (stato.scritture || 0) + 1;
  esci(0);
} else {
  voce.sconosciuto = true;
  esci(3);
}
