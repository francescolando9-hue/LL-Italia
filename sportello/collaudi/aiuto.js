// Il banco di prova dello sportello: cartelle temporanee con dati inventati,
// un relay finto, una funzione finta che firma i sigilli. Niente di vero.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { creaRelayFinto } from './relay-finto.js';
import { creaRegistro, nomeRegistro } from '../src/registro.js';
import { creaVerificatore, firmaSigillo } from '../src/sigillo.js';
import { creaSportello } from '../src/servi.js';
import { avviaAscolto } from '../src/relay.js';
import { modelloDa } from '../src/percorso.js';

export const CHIAVE_CONTEGGIO = 'Alfa/FileFinto01.xlsx|Cm1';
export const IMPRONTA = 'impronta-finta-di-prova';

export const pdfFinto = (n = 400) => Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(Math.max(0, n - 9))]);
export const xlsxFinto = (n = 400) => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), crypto.randomBytes(Math.max(0, n - 4))]);
export const impronta = b => crypto.createHash('sha256').update(b).digest('hex');

export function scrivi(radice, rel, byte) {
  const f = path.join(radice, ...rel.split('/'));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, byte);
  return f;
}

// L'albero di prova: due SL ammesse, una fuori elenco, cartelle escluse.
export function creaAlbero() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sportello-prova-'));
  const radice = path.join(base, 'condivisione');
  const esterno = path.join(base, 'esterno');
  fs.mkdirSync(radice, { recursive: true });
  fs.mkdirSync(esterno, { recursive: true });
  const file = {
    pdf: pdfFinto(1000), bozza: xlsxFinto(2000), conteggio: xlsxFinto(3000), cento: pdfFinto(100 * 1024), otto: pdfFinto(8 * 1024 * 1024), troppo: pdfFinto(8 * 1024 * 1024 + 1),
  };
  scrivi(radice, 'Archivio/Commessa1/Fornitori/Alfa/SL/Sal01.pdf', file.pdf);
  scrivi(radice, 'Archivio/Commessa1/Fornitori/Alfa/SL/Bozza01.xlsx', file.bozza);
  scrivi(radice, 'Archivio/Commessa1/Fornitori/Alfa/SL/Conteggio01.xlsx', file.conteggio);
  scrivi(radice, 'Archivio/Commessa1/Fornitori/Alfa/SL/Cento.pdf', file.cento);
  scrivi(radice, 'Archivio/Commessa1/Fornitori/Alfa/SL/Otto.pdf', file.otto);
  scrivi(radice, 'Archivio/Commessa1/Fornitori/Alfa/SL/Troppo.pdf', file.troppo);
  scrivi(radice, 'Archivio/Commessa1/Fornitori/Alfa/SL/Superati/Vecchio.pdf', pdfFinto());
  scrivi(radice, 'Archivio/Commessa1/Fornitori/Alfa/SL/Relazione.docx', Buffer.from('docx finto'));
  scrivi(radice, 'Archivio/Commessa1/Fornitori/Alfa/SL/Macro.xlsm', xlsxFinto());
  scrivi(radice, 'Archivio/Commessa1/Fornitori/Alfa/SL/Falso.pdf', Buffer.from('questo non è un pdf, è testo'));
  scrivi(radice, 'Archivio/Commessa1/Soci/SL/Soci.pdf', pdfFinto());
  scrivi(radice, 'Archivio/Commessa1/Fornitori/Amministrazione/SL/Conti.pdf', pdfFinto());
  scrivi(radice, 'Archivio/Commessa1/Fornitori/Configurazione/SL/Chiavi.pdf', pdfFinto());
  scrivi(radice, 'Archivio/Commessa1/Altro/SL/Fuori.pdf', pdfFinto());
  scrivi(radice, 'Archivio/Commessa1/Fornitori/Beta/SL/Dentro.pdf', pdfFinto());
  scrivi(esterno, 'Segreto.pdf', pdfFinto());
  return { base, radice, esterno, file };
}

// Una giunzione di cartella (non chiede privilegi su Windows) e, se il sistema
// lo lascia, un collegamento a file.
export function creaCollegamenti(albero) {
  const gSl = path.join(albero.radice, 'Archivio', 'Commessa1', 'Fornitori', 'Giunta', 'SL');
  fs.mkdirSync(path.dirname(gSl), { recursive: true });
  fs.symlinkSync(albero.esterno, gSl, 'junction');
  let collegamentoFile = false;
  try {
    fs.symlinkSync(path.join(albero.esterno, 'Segreto.pdf'), path.join(albero.radice, 'Archivio', 'Commessa1', 'Fornitori', 'Alfa', 'SL', 'Collegato.pdf'), 'file');
    collegamentoFile = true;
  } catch { /* senza privilegio: il caso si salta e si dichiara */ }
  return { collegamentoFile };
}

export function creaProva({ albero, ora = () => Date.now(), modelli = ['Archivio/Commessa1/Fornitori/*/SL'], attese = [0] } = {}) {
  const cartellaRegistri = path.join(albero.base, 'registri');
  const fileDiFermo = path.join(albero.base, 'FERMO');
  const chiaveSigillo = crypto.randomBytes(32);
  const configurazione = { radice: albero.radice, modelli: modelli.map(modelloDa), cartellaRegistri, fileDiFermo };
  const registro = creaRegistro({ cartella: cartellaRegistri });
  const verifica = creaVerificatore({ chiave: chiaveSigillo, ora });
  const sportello = creaSportello({ configurazione, verifica, registro, chiaveSigillo });
  let n = 0;
  const nonce = () => `nonce-${String(++n).padStart(6, '0')}-${crypto.randomBytes(6).toString('hex')}`;
  return {
    configurazione, registro, chiaveSigillo, sportello, cartellaRegistri, fileDiFermo,
    corpo(campi, { senzaSigillo = false, istante = ora() } = {}) {
      const c = {
        v: 1, tipo: 'pdf', chiave: CHIAVE_CONTEGGIO, riferimento: 'Archivio/Commessa1/Fornitori/Alfa/SL/Sal01.pdf', impronta: IMPRONTA, istante, nonce: nonce(), ...campi,
      };
      if (!senzaSigillo) c.sigillo = firmaSigillo(chiaveSigillo, c);
      return c;
    },
    righeRegistro() {
      const f = path.join(cartellaRegistri, nomeRegistro(new Date()));
      if (!fs.existsSync(f)) return [];
      return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(r => JSON.parse(r));
    },
  };
}

// Il relay finto con lo sportello in ascolto.
export async function avviaTutto(albero, opzioni = {}) {
  const prova = creaProva({ albero, ...opzioni });
  const relay = await creaRelayFinto();
  const eventi = [];
  const ascolto = avviaAscolto({
    host: relay.host, schema: 'ws', connessione: relay.connessione, regola: 'ascolta', chiave: 'chiave-finta-di-ascolto', gestisci: r => prova.sportello.gestisci(r), evento: (n, d) => eventi.push({ n, ...d }), attese: [0], durataGettoneS: opzioni.durataGettoneS || 3600,
  });
  for (let i = 0; i < 100 && relay.ascoltatori() === 0; i += 1) await new Promise(r => setTimeout(r, 20));
  return {
    prova, relay, eventi, ascolto,
    async chiudi() { await ascolto.ferma(); await relay.chiudi(); },
  };
}
