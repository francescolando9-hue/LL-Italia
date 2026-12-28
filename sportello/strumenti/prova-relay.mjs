// La prova breve col relay VERO (N3 del confronto di sicurezza del 20/12/2026):
// l'intestazione `X-Sportello-Sigillo` arriva davvero alla funzione? Il gettone
// (`sr=`) va bene? I file grandi passano dal canale d'incontro?
//
// Gira tutta su un PC solo, in un processo solo: ascolta col programma vero
// (`src/relay.js`, `src/servi.js`) e chiede col codice vero della funzione
// (`funzioni/src/sportello.js`), passando da Azure. Serve file INVENTATI da una
// cartella temporanea, con un sigillo nato per la prova: non tocca il server, né la
// funzione, né le impostazioni. Non stampa nessuna chiave.
//
// Lo sportello vero deve essere fermo: due ascoltatori si dividono le richieste.
// Si lancia con `ProvaRelay.ps1`, che passa le due chiavi nelle variabili
// PROVA_RELAY_ASCOLTA e PROVA_RELAY_CHIEDI del solo processo.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { avviaAscolto } from '../src/relay.js';
import { creaSportello } from '../src/servi.js';
import { creaVerificatore } from '../src/sigillo.js';
import { creaRegistro } from '../src/registro.js';
import { modelloDa } from '../src/percorso.js';
import { MASSIMO_BYTE } from '../src/elenco.js';
import { creaSportello as creaLatoFunzione } from '../../funzioni/src/sportello.js';

export const PASSI = 7;
const CARTELLA = 'Prova/Fornitore/SL';
const pdf = n => Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(n - 9)]);
const xlsx = n => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), crypto.randomBytes(n - 4)]);
const attendi = ms => new Promise(r => setTimeout(r, ms));

// `schema` e `chiama` cambiano solo nei collaudi (relay finto in locale).
export async function provaRelay({
  spazio, connessione, chiaveAscolta, chiaveChiedi, host = `${spazio}.servicebus.windows.net`, schema = 'wss', chiama = (...a) => fetch(...a), scrivi = console.log, attesaMs = 20000,
}) {
  const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'sportello-relay-')));
  const radice = path.join(base, 'condivisione');
  const sl = path.join(radice, ...CARTELLA.split('/'));
  fs.mkdirSync(sl, { recursive: true });
  const file = { 'Piccolo.pdf': pdf(2000), 'Medio.xlsx': xlsx(100 * 1024), 'Grande.pdf': pdf(MASSIMO_BYTE) };
  for (const [nome, byte] of Object.entries(file)) fs.writeFileSync(path.join(sl, nome), byte);

  const sigillo = crypto.randomBytes(32);
  const sportello = creaSportello({
    configurazione: { radice, modelli: [modelloDa('Prova/*/SL')], fileDiFermo: path.join(base, 'FERMO') },
    verifica: creaVerificatore({ chiave: sigillo }),
    registro: creaRegistro({ cartella: path.join(base, 'registri') }),
    chiaveSigillo: sigillo,
  });
  const eventi = [];
  let servite = 0;
  const ascolto = avviaAscolto({
    host, schema, connessione, regola: 'ascolta', chiave: chiaveAscolta, gestisci: r => { servite += 1; return sportello.gestisci(r); }, evento: (nome, dati) => eventi.push({ nome, ...dati }),
  });

  // Il lato funzione, che si ricorda com'era la risposta: solo stato e presenza del sigillo.
  let vista = null;
  const funzione = creaLatoFunzione({
    ambiente: {
      SPORTELLO_RELAY_SPAZIO: spazio, SPORTELLO_RELAY_CONNESSIONE: connessione, SPORTELLO_RELAY_REGOLA: 'chiedi', SPORTELLO_RELAY_CHIAVE: chiaveChiedi, SPORTELLO_SIGILLO: sigillo.toString('base64url'),
    },
    chiama: async (...a) => {
      const r = await chiama(...a);
      vista = { stato: r.status, sigillo: r.headers.has('x-sportello-sigillo') };
      return r;
    },
  });
  const chiedi = async (tipo, nome) => {
    vista = null;
    const da = Date.now();
    const r = await funzione.chiedi({ tipo, chiave: 'Prova/FileFinto.xlsx|Prova', riferimento: `${CARTELLA}/${nome}`, impronta: 'prova' });
    return { ...r, ms: Date.now() - da, vista };
  };

  let riusciti = 0;
  let numero = 0;
  const passo = (titolo, ok, dettaglio) => {
    numero += 1;
    if (ok) riusciti += 1;
    scrivi(`${ok ? 'OK ' : 'NO '} ${numero}. ${titolo}: ${dettaglio}`);
  };
  const esitoDi = r => `stato ${r.stato}${r.corpo ? `, esito ${r.corpo.esito}` : ''}, relay ${r.vista ? r.vista.stato : 'nessuna risposta'}, intestazione del sigillo ${r.vista && r.vista.sigillo ? 'presente' : 'ASSENTE'}, ${r.ms} ms`;

  try {
    for (let t = 0; t < attesaMs && !eventi.some(e => e.nome === 'connesso'); t += 100) await attendi(100);
    const connesso = eventi.some(e => e.nome === 'connesso');
    const guasto = eventi.find(e => e.nome !== 'connesso');
    passo('Il PC si collega al relay in uscita', connesso, connesso ? 'collegato' : `non collegato (${guasto ? `${guasto.nome} ${guasto.stato || guasto.motivo || guasto.codice || ''}` : 'nessun evento'})`);

    for (const [titolo, tipo, nome] of [
      ['PDF piccolo, col sigillo di ritorno', 'pdf', 'Piccolo.pdf'],
      ['Excel di 100 kB (canale d\'incontro)', 'bozza', 'Medio.xlsx'],
      ['PDF di 8 MB, il massimo', 'pdf', 'Grande.pdf'],
    ]) {
      const r = await chiedi(tipo, nome);
      passo(titolo, r.stato === 200 && r.binario.equals(file[nome]) && r.vista.sigillo, esitoDi(r));
    }

    const manca = await chiedi('pdf', 'NonCe.pdf');
    passo('File che non c\'è: arriva il motivo del PC', manca.stato === 404 && manca.corpo.esito === 'file_non_trovato', `stato ${manca.stato}, esito ${manca.corpo && manca.corpo.esito}`);

    const prima = servite;
    const senza = await chiama(`https://${spazio}.servicebus.windows.net/${connessione}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    await senza.arrayBuffer();
    passo('Senza la chiave «chiedi» il relay rifiuta e il PC non riceve niente', senza.status === 401 && servite === prima, `relay ${senza.status}, richieste arrivate al PC ${servite - prima}`);

    await ascolto.ferma();
    await attendi(1000);
    const spento = await chiedi('pdf', 'Piccolo.pdf');
    passo('A programma fermo l\'app lo sa entro 5 secondi', spento.stato === 503 && spento.corpo.esito === 'sportello_spento' && Boolean(spento.vista) && [502, 503].includes(spento.vista.stato) && spento.ms < 5000, `stato ${spento.stato}, esito ${spento.corpo && spento.corpo.esito}, relay ${spento.vista ? spento.vista.stato : 'nessuna risposta'}, ${spento.ms} ms`);
  } finally {
    await ascolto.ferma();
    fs.rmSync(base, { recursive: true, force: true });
  }
  const ok = riusciti === PASSI;
  scrivi(ok ? `PROVA RIUSCITA: ${riusciti} su ${PASSI}` : `PROVA NON RIUSCITA: ${riusciti} su ${PASSI}`);
  return { ok, riusciti };
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const [spazio, connessione] = process.argv.slice(2);
  const chiaveAscolta = process.env.PROVA_RELAY_ASCOLTA || '';
  const chiaveChiedi = process.env.PROVA_RELAY_CHIEDI || '';
  delete process.env.PROVA_RELAY_ASCOLTA;
  delete process.env.PROVA_RELAY_CHIEDI;
  if (!spazio || !connessione || !chiaveAscolta || !chiaveChiedi) {
    console.error('Mancano lo spazio, la connessione o le chiavi: si lancia con ProvaRelay.ps1.');
    process.exit(2);
  }
  try {
    const { ok } = await provaRelay({ spazio, connessione, chiaveAscolta, chiaveChiedi });
    process.exit(ok ? 0 : 1);
  } catch (e) {
    console.error(`PROVA INTERROTTA: ${e && e.message}${e && e.cause ? ` (${e.cause.code || e.cause.message})` : ''}`);
    process.exit(1);
  }
}
