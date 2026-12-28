// La prova di vista: con la configurazione vera e l'account vero, lo sportello legge
// i file? Senza relay, senza Azure e senza chiavi: si fa PRIMA di creare qualunque
// cosa in Azure. Si lancia con un'attività temporanea che gira con l'account del servizio:
//
//   node strumenti/prova-vista.mjs <configurazione> <elenco.json>
//
// L'elenco sta fuori dal repository, perché contiene percorsi veri:
//   { "file": [{ "tipo": "pdf", "riferimento": "…/SL/Nome.pdf" }], "vietate": ["…"] }
// Riferimenti e cartelle vietate sono relativi alla radice, con le barre dritte. Serve
// almeno un file per ogni cartella ammessa della configurazione (le cartelle sopra sono
// diverse da una all'altra) e almeno una cartella che l'account NON deve leggere: fra queste
// una subito sopra una ammessa, dove ha i soli attributi (RA,S,X) e l'elenco deve restargli negato.
// Scrive `ProvaVistaSportello.txt` nella cartella dei registri: istante, esiti, byte,
// millisecondi. Mai il contenuto. Esce con 0 se tutto torna.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { leggiConfigurazione } from '../src/configurazione.js';
import { creaRegistro } from '../src/registro.js';
import { leggiDocumento, corrisponde } from '../src/percorso.js';

const [indirizzo, indirizzoElenco] = process.argv.slice(2);
if (!indirizzo || !indirizzoElenco) {
  console.error('Uso: prova-vista.mjs <configurazione> <elenco.json>');
  process.exit(2);
}
const leggiJson = f => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
const righe = [`${new Date().toISOString()} utente ${os.userInfo().username}, Node ${process.version}`];
let ok = true;
let cartella = '';
try {
  // La cartella dei registri si prende subito, da sola: se il resto della configurazione
  // non va, il file dell'esito si riscrive lo stesso e non resta una riuscita vecchia.
  cartella = String(leggiJson(indirizzo).cartellaRegistri || '');
  const c = leggiConfigurazione(indirizzo, { senzaChiavi: true });
  righe.push('configurazione e cartella del fermo: lette (le chiavi non servono)');
  const { file = [], vietate = [] } = leggiJson(indirizzoElenco);
  if (!Array.isArray(file) || !Array.isArray(vietate) || file.length === 0 || vietate.length === 0) throw new Error('elenco: servono almeno un file e una cartella vietata');

  // Cosa vede l'account sopra la cartella ammessa: dice la causa, se il file non si legge.
  const legge = async p => { try { await fs.promises.realpath(p); return 'letto'; } catch (e) { return (e && e.code) || 'errore'; } };
  righe.push(`percorso vero della radice: ${await legge(c.radice)}`);

  // La prima cartella, dalla radice a quella sopra l'ammessa, di cui l'account non vede gli attributi.
  const passaggioNegato = async segmenti => {
    for (let i = 0; i <= segmenti.length - 2; i += 1) {
      const p = path.join(c.radice, ...segmenti.slice(0, i));
      try { await (i === 0 ? fs.promises.realpath(p) : fs.promises.lstat(p)); } catch { return i === 0 ? 'la radice' : segmenti.slice(0, i).join('/'); }
    }
    return 'nessuna';
  };

  let letti = 0;
  for (const { tipo, riferimento } of file) {
    const da = Date.now();
    try {
      const d = await leggiDocumento({ tipo, riferimento, radice: c.radice, modelli: c.modelli });
      letti += 1;
      righe.push(`file ammesso: letto, byte ${d.byte.length}, ${Date.now() - da} ms: ${riferimento}`);
    } catch (e) {
      const segmenti = String(riferimento).split('/');
      righe.push(`file ammesso: NON letto, ${e.esito || (e && e.code) || 'errore'}: ${riferimento} (percorso vero: cartella ${await legge(path.join(c.radice, ...segmenti.slice(0, -1)))}, file ${await legge(path.join(c.radice, ...segmenti))}; cartella di passaggio negata: ${await passaggioNegato(segmenti)})`);
    }
  }
  const scoperte = c.modelli.filter(m => !file.some(f => corrisponde(String(f.riferimento).split('/').slice(0, -1), m)));
  for (const m of scoperte) righe.push(`cartella ammessa SENZA un file di prova: ${m.join('/')}`);

  // Il permesso, non il codice: si chiede a Windows l'elenco di ogni cartella vietata.
  let negate = 0;
  for (const vietata of vietate) {
    let esito;
    try { fs.readdirSync(path.join(c.radice, ...String(vietata).split('/'))); esito = 'LEGGIBILE'; } catch (e) { esito = (e && e.code) || 'errore'; }
    const negata = esito === 'EPERM' || esito === 'EACCES';
    if (negata) negate += 1;
    righe.push(`cartella vietata: ${negata ? 'negata da Windows (atteso)' : `NON negata, ${esito}`}: ${vietata}`);
  }
  ok = letti === file.length && scoperte.length === 0 && negate === vietate.length;
  righe.push(`file letti ${letti} su ${file.length}; cartelle vietate negate ${negate} su ${vietate.length}`);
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
