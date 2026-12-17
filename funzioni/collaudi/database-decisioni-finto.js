// Il database finto delle Decisioni, per i collaudi (dalla 0.68.0). DATI INVENTATI: le
// righe sono quelle di lista-decisioni-finta.js (righeIniziali), con i tipi che darebbe il
// client SQL: date e ore come `Date` (in UTC), la scadenza come `Date` alla mezzanotte UTC,
// `Riservata` booleana, `null` dove la colonna è vuota.
//
// Sostituisce `interroga` di src/dati-sql.js e risponde alle quattro forme di query che fa
// `creaDatabaseDecisioni` (colonne, elenco aperte o chiuse, una riga per ID, UPDATE della
// risposta). Le regole che nel database vero fa il server le prende dal FILE SQL
// (funzioni/strumenti/DecisioniDatabase.sql), non da una copia scritta qui:
//   - le colonne della tabella sono quelle del CREATE TABLE;
//   - l'UPDATE può toccare solo le colonne del GRANT UPDATE a decisioni_app (altrimenti
//     errore 230, come SQL Server per una colonna senza permesso);
//   - il vincolo di coerenza della risposta (CK_Decisioni_Risposta) e gli stati ammessi
//     sono controllati qui, e il collaudo verifica che il file li dichiari.
import fs from 'node:fs';
import { righeIniziali } from './lista-decisioni-finta.js';

export const FILE_SQL = new URL('../strumenti/DecisioniDatabase.sql', import.meta.url);

// Le colonne del CREATE TABLE, nell'ordine del file.
export function colonneDelFileSql(testo = fs.readFileSync(FILE_SQL, 'utf8')) {
  const inizio = testo.indexOf('CREATE TABLE decisioni.Decisioni (');
  if (inizio < 0) return [];
  const corpo = testo.slice(inizio, testo.indexOf('\nGO', inizio));
  return [...corpo.matchAll(/^\s{4}([A-Za-z]+)\s+(int|uniqueidentifier|nvarchar\(\d+\)|tinyint|date|bit|datetime2\(\d\))(?=[\s,])/gm)]
    .map(m => ({ nome: m[1], tipo: m[2] }));
}

// Le colonne che decisioni_app può aggiornare, dal GRANT UPDATE (…) del file.
export function colonneUpdateDelFileSql(testo = fs.readFileSync(FILE_SQL, 'utf8')) {
  const m = /GRANT UPDATE \(([^)]*)\) ON decisioni\.Decisioni TO decisioni_app;/.exec(testo);
  return m ? m[1].split(',').map(x => x.trim()).filter(Boolean) : [];
}

const giorno = v => (v ? new Date(`${String(v).slice(0, 10)}T00:00:00Z`) : null);
const ora = v => (v ? new Date(v) : null);

export const righeDatabaseIniziali = () => comeRigheDatabase(righeIniziali());

// Righe della lista finta → righe come le darebbe il database (lo usa anche il banco 106).
export function comeRigheDatabase(righeLista) {
  return righeLista.map(r => {
    const d = {};
    for (const { nome } of colonneDelFileSql()) d[nome] = r[nome] === undefined || r[nome] === '' ? null : r[nome];
    d.Scadenza = giorno(r.Scadenza);
    d.Created = ora(r.Created);
    d.Modified = ora(r.Modified);
    d.RispostoIl = ora(r.RispostoIl);
    d.Riservata = r.Riservata === true;
    d.Chiave = `00000000-0000-4000-8000-${String(r.ID).padStart(12, '0')}`;
    return d;
  });
}

const ERR = (number, messaggio) => Object.assign(new Error(messaggio), { number, code: 'EREQUEST' });

// Il vincolo di coerenza della risposta, come CK_Decisioni_Risposta del file.
function coerente(r) {
  const vuote = ['Risposta', 'Scelta', 'Nota', 'RispostoDa', 'RispostoDaId', 'RispostoIl', 'IdEvento'].every(k => r[k] === null);
  if (r.Stato === 'Aperta') return vuote;
  if (r.Stato === 'Risposta') return ['Risposta', 'Scelta', 'RispostoDaId', 'RispostoIl', 'IdEvento'].every(k => r[k] !== null);
  return r.Stato === 'Ritirata';
}

export function creaDatabaseDecisioniFinto({
  righe = righeDatabaseIniziali(), testoSql = fs.readFileSync(FILE_SQL, 'utf8'), guasto = null, guastoScrittura = null,
  senzaColonna = null, adesso = () => new Date('2026-12-10T09:00:00Z'),
} = {}) {
  const dati = righe.map(r => ({ ...r }));
  const colonne = colonneDelFileSql(testoSql).map(c => c.nome).filter(c => c !== senzaColonna);
  const aggiornabili = new Set(colonneUpdateDelFileSql(testoSql));
  const stato = { richieste: [], update: 0, primaDellUpdate: null };
  const copia = r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? new Date(v) : v]));
  const valore = v => (v && typeof v === 'object' && !(v instanceof Date) && 'tipo' in v ? v.valore : v);

  async function interroga(testo, parametri = {}) {
    stato.richieste.push({ testo, parametri });
    if (guasto) throw guasto;
    if (/INFORMATION_SCHEMA\.COLUMNS/.test(testo)) return { righe: colonne.map(c => ({ COLUMN_NAME: c })) };

    const sel = /^SELECT (TOP (\d+) )?(.+?) FROM decisioni\.Decisioni WHERE (.+?)( ORDER BY ID DESC)?$/.exec(testo);
    if (sel) {
      const campi = sel[3].split(',').map(x => x.trim());
      for (const c of campi) if (!colonne.includes(c)) throw ERR(207, `Invalid column name '${c}'.`);
      let el = [...dati].sort((a, b) => b.ID - a.ID);
      if (sel[4] === "Stato = N'Aperta'") el = el.filter(x => x.Stato === 'Aperta');
      else if (sel[4] === "Stato <> N'Aperta'") el = el.filter(x => x.Stato !== 'Aperta');
      else if (sel[4] === 'ID = @ID') el = el.filter(x => x.ID === valore(parametri.ID));
      else throw new Error(`condizione non prevista dal database finto: ${sel[4]}`);
      if (sel[2]) el = el.slice(0, Number(sel[2]));
      const righeFuori = el.map(r => Object.fromEntries(campi.map(c => [c, copia(r)[c] === undefined ? null : copia(r)[c]])));
      return { righe: righeFuori, righeToccate: righeFuori.length };
    }

    const upd = /^UPDATE decisioni\.Decisioni SET (.+) WHERE ID = @ID AND Stato = N'Aperta'$/.exec(testo);
    if (upd) {
      if (guastoScrittura) throw guastoScrittura;
      const assegnazioni = upd[1].split(',').map(x => x.trim()).map(x => x.split('=').map(y => y.trim()));
      for (const [c] of assegnazioni) if (!aggiornabili.has(c)) throw ERR(230, `The UPDATE permission was denied on the column '${c}'.`);
      if (stato.primaDellUpdate) { const f = stato.primaDellUpdate; stato.primaDellUpdate = null; f(dati); }
      const r = dati.find(x => x.ID === valore(parametri.ID) && x.Stato === 'Aperta');
      if (!r) return { righe: [], righeToccate: 0 };
      const nuova = { ...r };
      for (const [c, espr] of assegnazioni) {
        if (espr === 'SYSUTCDATETIME()') nuova[c] = adesso();
        else if (espr.startsWith('@')) { const v = valore(parametri[espr.slice(1)]); nuova[c] = v === undefined ? null : v; } else throw new Error(`assegnazione non prevista: ${c} = ${espr}`);
      }
      if (!['Aperta', 'Risposta', 'Ritirata'].includes(nuova.Stato)) throw ERR(547, 'CK_Decisioni_Stato');
      if (!coerente(nuova)) throw ERR(547, 'The UPDATE statement conflicted with the CHECK constraint "CK_Decisioni_Risposta".');
      if (nuova.IdEvento !== null && dati.some(x => x !== r && x.IdEvento === nuova.IdEvento)) throw ERR(2601, 'UX_Decisioni_IdEvento');
      Object.assign(r, nuova);
      stato.update += 1;
      return { righe: [], righeToccate: 1 };
    }
    throw new Error(`query non prevista dal database finto: ${testo}`);
  }
  return { interroga, dati, stato };
}
