// Un Azure CLI finto per il collaudo di strumenti/imposta-chiave-invito.js
// (rilettura della 0.66.0, punti 1 e 2). Non tocca Azure.
//
// Lo lancia un `az.cmd` (Windows) o un `az` (altri sistemi) messo in testa al
// PATH dal collaudo. Ambiente:
//   FINTO_AZ_LOG       file dove aggiungere, una riga JSON a chiamata, gli
//                      argomenti ricevuti (mai il valore del file @…);
//   FINTO_AZ_STATO     file JSON con lo stato delle impostazioni finte;
//   FINTO_AZ_CHIAVE    la chiave predefinita finta;
//   FINTO_AZ_FALLISCI  'keys' o 'set': quella chiamata esce con 1 e scrive la
//                      chiave su stdout e stderr, come un az che la riporta
//                      nell'errore.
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
function fallito() {
  process.stdout.write(`chiave ${chiave}\n`);
  process.stderr.write(`ERROR: Operation failed with settings INVITO_CHIAVE_FUNZIONI=${chiave}\n`);
  esci(1);
}

if (argomenti.join(' ').startsWith('functionapp keys list')) {
  if (fallisci === 'keys') fallito();
  esci(0, `${chiave}\n`);
} else if (comando === 'functionapp config appsettings list') {
  const elenco = [{ name: 'ALTRA_IMPOSTAZIONE', value: 'x', slotSetting: false }];
  if (stato.valore) elenco.push({ name: 'INVITO_CHIAVE_FUNZIONI', value: stato.valore, slotSetting: false });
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
  if (fallisci === 'set') fallito();
  stato.valore = contenuto.INVITO_CHIAVE_FUNZIONI;
  stato.scritture = (stato.scritture || 0) + 1;
  esci(0);
} else {
  voce.sconosciuto = true;
  esci(3);
}
