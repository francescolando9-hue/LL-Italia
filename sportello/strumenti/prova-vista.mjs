// La prova di vista: con la configurazione vera e l'account vero, lo sportello legge
// un file? Senza relay, senza Azure e senza chiavi: si fa PRIMA di creare qualunque
// cosa in Azure. Si lancia con un'attività temporanea che gira con l'account del servizio:
//
//   node strumenti/prova-vista.mjs <configurazione> <riferimento> <tipo> [<cartella che l'account NON deve leggere>]
//
// Riferimento e cartella sono relativi alla radice, con le barre dritte. Scrive
// `ProvaVistaSportello.txt` nella cartella dei registri: istante, esito, byte,
// millisecondi. Mai il contenuto. Esce con 0 se tutto torna.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { leggiConfigurazione } from '../src/configurazione.js';
import { creaRegistro } from '../src/registro.js';
import { leggiDocumento } from '../src/percorso.js';

const [indirizzo, riferimento, tipo, vietata] = process.argv.slice(2);
if (!indirizzo || !riferimento || !tipo) {
  console.error('Uso: prova-vista.mjs <configurazione> <riferimento> <tipo> [<cartella che l\'account NON deve leggere>]');
  process.exit(2);
}
const righe = [`${new Date().toISOString()} utente ${os.userInfo().username}, Node ${process.version}`];
let ok = true;
let cartella = '';
try {
  // La cartella dei registri si prende subito, da sola: se il resto della configurazione
  // non va, il file dell'esito si riscrive lo stesso e non resta una riuscita vecchia.
  cartella = String(JSON.parse(fs.readFileSync(indirizzo, 'utf8')).cartellaRegistri || '');
  const c = leggiConfigurazione(indirizzo, { senzaChiavi: true });
  righe.push('configurazione e cartella del fermo: lette (le chiavi non servono)');

  // Cosa vede l'account sopra la cartella ammessa: dice la causa, se il file non si legge.
  const legge = async p => { try { await fs.promises.realpath(p); return 'letto'; } catch (e) { return (e && e.code) || 'errore'; } };
  const segmenti = riferimento.split('/');
  righe.push(`percorso vero: radice ${await legge(c.radice)}, cartella ammessa ${await legge(path.join(c.radice, ...segmenti.slice(0, -1)))}, file ${await legge(path.join(c.radice, ...segmenti))}`);

  const da = Date.now();
  try {
    const d = await leggiDocumento({ tipo, riferimento, radice: c.radice, modelli: c.modelli });
    righe.push(`file ammesso: letto, byte ${d.byte.length}, ${Date.now() - da} ms`);
  } catch (e) {
    ok = false;
    righe.push(`file ammesso: NON letto, ${e.esito || (e && e.code) || 'errore'}`);
  }

  // Il permesso, non il codice: si chiede a Windows l'elenco della cartella vietata.
  if (vietata) {
    let esito;
    try { fs.readdirSync(path.join(c.radice, ...vietata.split('/'))); esito = 'LEGGIBILE'; } catch (e) { esito = (e && e.code) || 'errore'; }
    const negata = esito === 'EPERM' || esito === 'EACCES';
    ok = ok && negata;
    righe.push(`cartella vietata: ${negata ? 'negata da Windows (atteso)' : `NON negata, ${esito}`}`);
  }
  await creaRegistro({ cartella }).scrivi({ tipo: 'prova', esito: ok ? 'ok' : 'rifiutata', motivo: 'prova di vista' });
  righe.push('registro: scritto');
} catch (e) {
  ok = false;
  righe.push(`fermata: ${(e && e.message) || 'errore'}`);
}
righe.push(ok ? 'PROVA RIUSCITA' : 'PROVA NON RIUSCITA');
if (cartella) {
  try { fs.writeFileSync(path.join(cartella, 'ProvaVistaSportello.txt'), `${righe.join('\r\n')}\r\n`, 'utf8'); } catch { ok = false; }
}
console.log(righe.join('\n'));
process.exit(ok ? 0 : 1);
