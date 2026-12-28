// Avvio dello sportello sul PC 24/7:
//
//   node src/avvio.js --configurazione <file>
//   (oppure la variabile SPORTELLO_CONFIGURAZIONE)
//
// Il file di configurazione sta fuori dal repository (README, «Configurazione»).
// Il programma non apre porte locali: apre una sola connessione in uscita
// verso il relay. Gli eventi del servizio (connesso, caduto, rifiutato) vanno
// in un file per giorno nella cartella dei registri, accanto a quello delle
// richieste.
import fs from 'node:fs';
import path from 'node:path';
import { leggiConfigurazione } from './configurazione.js';
import { creaRegistro, nomeRegistro } from './registro.js';
import { creaVerificatore } from './sigillo.js';
import { creaSportello } from './servi.js';
import { avviaAscolto } from './relay.js';

function indirizzoConfigurazione(argv, ambiente) {
  const i = argv.indexOf('--configurazione');
  if (i >= 0 && argv[i + 1]) return argv[i + 1];
  return ambiente.SPORTELLO_CONFIGURAZIONE || '';
}

const indirizzo = indirizzoConfigurazione(process.argv.slice(2), process.env);
if (!indirizzo) {
  console.error('Manca la configurazione: --configurazione <file> oppure SPORTELLO_CONFIGURAZIONE.');
  process.exit(2);
}

let configurazione;
try {
  configurazione = leggiConfigurazione(indirizzo);
} catch (e) {
  console.error(`Sportello non avviato: ${e.message}`);
  process.exit(2);
}

const registro = creaRegistro({ cartella: configurazione.cartellaRegistri });
function scriviEvento(nome, dati) {
  try {
    const d = new Date();
    fs.mkdirSync(configurazione.cartellaRegistri, { recursive: true });
    const file = path.join(configurazione.cartellaRegistri, nomeRegistro(d).replace('SportelloRegistro', 'SportelloEventi'));
    fs.appendFileSync(file, `${JSON.stringify({ ora: d.toISOString(), evento: nome, ...dati })}\n`, 'utf8');
  } catch { /* gli eventi sono un aiuto: non fermano lo sportello */ }
}

const sportello = creaSportello({
  configurazione,
  verifica: creaVerificatore({ chiave: configurazione.chiaveSigillo }),
  registro,
  chiaveSigillo: configurazione.chiaveSigillo,
});

scriviEvento('avvio', { node: process.version });
const ascolto = avviaAscolto({
  host: `${configurazione.spazioRelay}.servicebus.windows.net`,
  schema: 'wss',
  connessione: configurazione.connessione,
  regola: configurazione.regolaAscolta,
  chiave: configurazione.chiaveAscolta,
  gestisci: r => sportello.gestisci(r),
  evento: scriviEvento,
});

const esci = async () => {
  scriviEvento('arresto', {});
  await ascolto.ferma();
  process.exit(0);
};
process.on('SIGINT', esci);
process.on('SIGTERM', esci);
