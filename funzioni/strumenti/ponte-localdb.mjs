// Un `interroga(testo, parametri)` con la stessa forma di src/dati-sql.js, ma su
// un'istanza LocalDB di questo PC: `tedious` non sa parlare con LocalDB. Serve ai
// collaudi che fanno girare le regole vere sulle procedure vere. Un processo di
// PowerShell per connessione: con `connessioni` più di uno le richieste partono
// davvero insieme.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./PonteLocalDb.ps1', import.meta.url));

const inUscita = v => {
  const tipizzato = v && typeof v === 'object' && !(v instanceof Date) && 'tipo' in v ? v : { tipo: 'NVarChar', valore: v };
  let valore = tipizzato.valore === undefined ? null : tipizzato.valore;
  if (Buffer.isBuffer(valore) || valore instanceof Uint8Array) valore = Buffer.from(valore).toString('base64');
  else if (valore instanceof Date) valore = valore.toISOString();
  return { tipo: tipizzato.tipo, valore };
};
const inEntrata = v => {
  if (v && typeof v === 'object' && 'data' in v) return new Date(v.data);
  if (v && typeof v === 'object' && 'byte' in v) return Buffer.from(v.byte, 'base64');
  return v;
};

async function connessione(argomenti) {
  const p = spawn('pwsh', ['-NoProfile', '-NonInteractive', '-File', SCRIPT, ...argomenti], { stdio: ['pipe', 'pipe', 'pipe'] });
  let guasto = '';
  p.stderr.on('data', b => { guasto += b; });
  const attese = [];
  const perse = () => { for (const a of attese.splice(0)) a.rifiuta(new Error(`ponte chiuso: ${guasto.slice(0, 400)}`)); };
  p.on('exit', perse);
  createInterface({ input: p.stdout }).on('line', l => {
    const a = attese.shift();
    if (!a) return;
    const r = JSON.parse(l);
    if (r.errore) a.rifiuta(Object.assign(new Error(r.errore.messaggio), { number: r.errore.numero }));
    else a.risolvi(r);
  });
  const chiedi = riga => new Promise((risolvi, rifiuta) => {
    attese.push({ risolvi, rifiuta });
    if (riga) p.stdin.write(`${riga}\n`);
  });
  await chiedi('');
  return { chiedi, chiudi: () => new Promise(ok => { p.on('exit', ok); p.stdin.end(); }), inCorso: () => attese.length };
}

export async function apriPonte({ istanza, database, utente = '', connessioni = 1 }) {
  const argomenti = ['-Istanza', istanza, '-Database', database, ...(utente ? ['-Utente', utente] : [])];
  const tutte = await Promise.all(Array.from({ length: connessioni }, () => connessione(argomenti)));
  return {
    async interroga(testo, parametri = {}) {
      const c = tutte.reduce((a, b) => (b.inCorso() < a.inCorso() ? b : a));
      const r = await c.chiedi(JSON.stringify({ testo, parametri: Object.fromEntries(Object.entries(parametri).map(([k, v]) => [k, inUscita(v)])) }));
      return { righe: r.righe.map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, inEntrata(v)]))), righeToccate: r.righeToccate };
    },
    chiudi: () => Promise.all(tutte.map(c => c.chiudi())),
  };
}

// Un file .sql diviso sulle righe GO, come fa lo script dei comandi SQL.
export async function eseguiFile(ponte, percorso, cambia = t => t) {
  const pezzi = cambia(readFileSync(percorso, 'utf8')).split(/^\s*GO\s*$/im)
    .filter(p => p.split(/\r?\n/).some(r => r.trim() && !r.trim().startsWith('--')));
  let ultimo = null;
  for (const p of pezzi) ultimo = await ponte.interroga(p);
  return { pezzi: pezzi.length, righe: ultimo ? ultimo.righe : [] };
}
