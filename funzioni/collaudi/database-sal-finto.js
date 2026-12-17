// Il database finto delle correzioni del SAL, per i collaudi. DATI INVENTATI.
//
// Sostituisce `interroga` di src/dati-sql.js e risponde alle forme di query che fa
// `creaDatabaseCorrezioni` (colonne, correzioni di uno o più conteggi, una per IdEvento, la
// procedura di scrittura). Le regole che nel database vero fa il server le prende dal FILE SQL
// (funzioni/strumenti/SalDatabase.sql), non da una copia scritta qui:
//   - le colonne della tabella sono quelle del CREATE TABLE;
//   - i tipi ammessi sono quelli del CHECK su Tipo (altrimenti errore 547);
//   - un testo più lungo della sua colonna nvarchar(n) ferma la scrittura con l'errore 2628;
//   - Valori deve essere JSON (CHECK ISJSON, errore 547);
//   - l'app scrive SOLO con la procedura: un INSERT, UPDATE o DELETE diretto è negato (229),
//     come per un ruolo che ha solo SELECT ed EXECUTE.
import fs from 'node:fs';

export const FILE_SQL = new URL('../strumenti/SalDatabase.sql', import.meta.url);
const leggiFile = () => fs.readFileSync(FILE_SQL, 'utf8');

export function colonneDelFileSql(testo = leggiFile()) {
  const inizio = testo.indexOf('CREATE TABLE sal.Correzioni (');
  if (inizio < 0) return [];
  const corpo = testo.slice(inizio, testo.indexOf('\nGO', inizio));
  return [...corpo.matchAll(/^\s{4}([A-Za-z]+)\s+(int|nvarchar\(\d+\)|datetime2\(\d\))(?=[\s,])/gm)].map(m => ({ nome: m[1], tipo: m[2] }));
}
export function tipiDelFileSql(testo = leggiFile()) {
  const m = /CHECK \(Tipo IN \(([^)]*)\)\)/.exec(testo);
  return m ? [...m[1].matchAll(/N'([^']*)'/g)].map(x => x[1]) : [];
}
// I permessi dei due ruoli: [{ ruolo, permesso, oggetto }].
export function permessiDelFileSql(testo = leggiFile()) {
  return [...testo.matchAll(/^GRANT (\w+)(?: \([^)]*\))? ON ([\w.]+) TO (\w+);/gm)].map(m => ({ permesso: m[1], oggetto: m[2], ruolo: m[3] }));
}

const ERR = (number, messaggio) => Object.assign(new Error(messaggio), { number, code: 'EREQUEST' });
const valore = v => (v && typeof v === 'object' && !(v instanceof Date) && 'tipo' in v ? v.valore : v);
const jsonValido = s => { try { JSON.parse(s); return typeof s === 'string'; } catch { return false; } };

export function creaDatabaseSalFinto({
  righe = [], testoSql = leggiFile(), guasto = null, guastoScrittura = null, senzaColonna = null,
  adesso = () => new Date('2026-12-10T09:00:00Z'),
} = {}) {
  const dati = righe.map(r => ({ ...r }));
  const definite = colonneDelFileSql(testoSql);
  const colonne = definite.map(c => c.nome).filter(c => c !== senzaColonna);
  const lunghezze = Object.fromEntries(definite.map(c => [c.nome, /^nvarchar\((\d+)\)$/.exec(c.tipo)]).filter(([, m]) => m).map(([n, m]) => [n, Number(m[1])]));
  const tipi = tipiDelFileSql(testoSql);
  const stato = { richieste: [], scritture: 0 };
  let prossimo = dati.reduce((m, r) => Math.max(m, r.ID || 0), 0) + 1;
  const copia = r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? new Date(v) : v]));
  const fuori = (r, campi) => Object.fromEntries(campi.map(c => [c, copia(r)[c] === undefined ? null : copia(r)[c]]));

  async function interroga(testo, parametri = {}) {
    stato.richieste.push({ testo, parametri });
    if (guasto) throw guasto;
    if (/INFORMATION_SCHEMA\.COLUMNS/.test(testo)) return { righe: colonne.map(c => ({ COLUMN_NAME: c })) };
    if (/^\s*(INSERT|UPDATE|DELETE)\b/i.test(testo)) throw ERR(229, 'The permission was denied on the object \'Correzioni\'.');

    const sel = /^SELECT (.+?) FROM sal\.Correzioni WHERE (.+?) ORDER BY ID$/.exec(testo);
    if (sel) {
      const campi = sel[1].split(',').map(x => x.trim());
      for (const c of campi) if (!colonne.includes(c)) throw ERR(207, `Invalid column name '${c}'.`);
      let el = [...dati].sort((a, b) => a.ID - b.ID);
      const inLista = /^ChiaveConteggio IN \((.+)\)$/.exec(sel[2]);
      if (sel[2] === 'ChiaveConteggio = @ChiaveConteggio') el = el.filter(x => x.ChiaveConteggio === valore(parametri.ChiaveConteggio));
      else if (sel[2] === 'IdEvento = @IdEvento') el = el.filter(x => x.IdEvento === valore(parametri.IdEvento));
      else if (inLista) {
        const chiavi = inLista[1].split(',').map(x => valore(parametri[x.trim().slice(1)]));
        el = el.filter(x => chiavi.includes(x.ChiaveConteggio));
      } else throw new Error(`condizione non prevista dal database finto: ${sel[2]}`);
      const righeFuori = el.map(r => fuori(r, campi));
      return { righe: righeFuori, righeToccate: righeFuori.length };
    }

    const exec = /^EXEC sal\.ScriviCorrezione (.+)$/.exec(testo);
    if (exec) {
      if (guastoScrittura) throw guastoScrittura;
      const nuova = {};
      for (const a of exec[1].split(',').map(x => x.trim())) {
        const [c, espr] = a.split('=').map(x => x.trim());
        if (!c.startsWith('@') || !espr.startsWith('@')) throw new Error(`argomento non previsto: ${a}`);
        const v = valore(parametri[espr.slice(1)]);
        nuova[c.slice(1)] = v === undefined ? null : v;
      }
      for (const c of Object.keys(nuova)) if (!colonne.includes(c)) throw ERR(207, `Invalid column name '${c}'.`);
      const gia = dati.find(x => x.IdEvento === nuova.IdEvento);
      if (!gia) {
        for (const [c, v] of Object.entries(nuova)) {
          if (typeof v === 'string' && lunghezze[c] && v.length > lunghezze[c]) throw ERR(2628, `String or binary data would be truncated in table 'sal.Correzioni', column '${c}'.`);
        }
        for (const c of ['IdEvento', 'ChiaveConteggio', 'ChiaveRiga', 'Tipo', 'Valori', 'IdPersona', 'Persona']) {
          if (nuova[c] === null || nuova[c] === undefined) throw ERR(515, `Cannot insert the value NULL into column '${c}'.`);
        }
        if (!tipi.includes(nuova.Tipo)) throw ERR(547, 'The INSERT statement conflicted with the CHECK constraint "CK_Correzioni_Tipo".');
        if (!jsonValido(nuova.Valori)) throw ERR(547, 'The INSERT statement conflicted with the CHECK constraint "CK_Correzioni_Valori".');
        dati.push({ ID: prossimo++, ...nuova, Quando: adesso() });
        stato.scritture += 1;
      }
      const r = dati.find(x => x.IdEvento === nuova.IdEvento);
      return { righe: [fuori(r, ['IdEvento', 'ChiaveConteggio', 'ChiaveRiga', 'Tipo', 'Valori', 'Nota', 'IdPersona', 'Persona', 'Quando'])], righeToccate: 1 };
    }
    throw new Error(`query non prevista dal database finto: ${testo}`);
  }
  return { interroga, dati, stato };
}
