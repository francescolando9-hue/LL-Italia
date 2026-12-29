// Il database finto delle righe dei SAL (src/archivio-sal.js), per i collaudi. DATI INVENTATI.
//
// È una VISTA sugli stessi dati delle liste finte (collaudi/liste-sal-finte.js): legge le righe
// da `finte.dati` coi tipi che darebbe il client SQL (date e ore come `Date`, i giorni alla
// mezzanotte UTC, vuoti = null) e ci scrive le righe nuove. Così gli stessi collaudi girano sui
// due archivi e guardano lo stesso posto.
//
// Sostituisce `interroga` di src/dati-sql.js. Le regole che nel database vero fa il server le
// prende dall'estratto dello script SQL (estratto-tabelle-sal.json), non da una copia scritta qui:
//   - una colonna che non c'è: errore 207; una tabella che non c'è: 208;
//   - scelte dei CHECK (547), testi troppo lunghi (2628), colonne obbligatorie (515);
//   - i parametri e le colonne rese dalle due procedure;
//   - l'app scrive SOLO con le due procedure: INSERT, UPDATE e DELETE sono negati (229);
//   - i confronti fra testi non badano alle maiuscole, come nel database.
// Una query di forma non prevista ferma il collaudo con un errore.
import fs from 'node:fs';
import { creaDatabaseSal } from '../src/archivio-sal.js';

export const ESTRATTO = JSON.parse(fs.readFileSync(new URL('./estratto-tabelle-sal.json', import.meta.url), 'utf8'));
// Tabella → lista finta e colonna che nella lista è `Title`.
const LISTE = {
  Conteggi: ['ConteggiSalProva', 'ChiaveConteggio'],
  RigheConteggi: ['RigheConteggiSalProva', 'ChiaveRiga'],
  Validazioni: ['ValidazioniSalProva', 'IdEvento'],
  Richieste: ['RichiesteGiroSalProva', 'ChiaveConteggio'],
  RigheSospese: ['RigheSospeseSalProva', 'IdRegistro'],
  Emessi: ['SalEmessiSalProva', 'NomeFile'],
};
const ERR = (number, messaggio) => Object.assign(new Error(messaggio), { number, code: 'EREQUEST' });
const valore = v => (v && typeof v === 'object' && !(v instanceof Date) && 'tipo' in v ? v.valore : v);
const minuscolo = v => (typeof v === 'string' ? v.toLowerCase() : v);
const vuoto = v => v === '' || v === null || v === undefined;

function comeSql(tipo, v) {
  if (vuoto(v)) return null;
  if (tipo === 'date') return new Date(`${String(v).slice(0, 10)}T00:00:00Z`);
  if (tipo.startsWith('datetime2')) return new Date(v);
  if (tipo === 'bit') return v === true || v === 1;
  return tipo.startsWith('decimal') || tipo === 'int' ? Number(v) : String(v);
}

export function creaDatabaseRigheSalFinto({ finte, adesso = () => new Date('2026-12-10T09:00:00Z') }) {
  const { dati } = finte;
  const stato = {
    richieste: [], // { testo, parametri } di ogni chiamata
    guasto: null, // errore di ogni chiamata
    guastoScrittura: null, // errore delle sole procedure
    guastoSu: null, // { tabella, errore }: solo le letture di quella tabella
    // Chiamata una volta sola DOPO il controllo «c'è già?» della procedura e PRIMA della
    // scrittura: ci si mette l'altro tocco, che arriva nello stesso istante.
    nelMezzo: null,
  };
  let prossimo = 20000;
  const definite = t => {
    const c = ESTRATTO.tabelle[t];
    if (!c) throw ERR(208, `Invalid object name 'sal.${t}'.`);
    const senza = finte.stato.senza && LISTE[t][0] === finte.stato.senza.lista ? finte.stato.senza.colonna : null;
    return c.filter(x => x.nome !== senza);
  };
  // Una riga della lista finta come la dà il database: tutte le colonne della tabella.
  // Un testo più lungo della sua colonna non può essere in tabella: come il server, errore 2628.
  const controllaLunghezza = (c, v) => {
    const max = /^nvarchar\((\d+)\)$/.exec(c.tipo);
    if (max && typeof v === 'string' && v.length > Number(max[1])) throw ERR(2628, `String or binary data would be truncated, column '${c.nome}'.`);
    return v;
  };
  const rigaSql = (t, r) => Object.fromEntries(definite(t).map(c => [c.nome, controllaLunghezza(c, comeSql(c.tipo, c.nome === LISTE[t][1] ? r.Title : r[c.nome]))]));
  const tutte = t => dati[LISTE[t][0]].map(r => rigaSql(t, r));
  const segna = (t, metodo) => finte.stato.richieste.push(`${metodo} https://database.invalid/getbytitle('${LISTE[t][0]}')/items`);
  const proietta = (t, colonne, righe) => {
    const ci = new Set(definite(t).map(c => c.nome));
    for (const c of colonne) if (!ci.has(c)) throw ERR(207, `Invalid column name '${c}'.`);
    return righe.map(r => Object.fromEntries(colonne.map(c => [c, r[c]])));
  };
  function condizione(t, testo, parametri) {
    const uguale = (a, b) => a !== null && !vuoto(b) && minuscolo(a) === minuscolo(b);
    let m;
    if (!testo) return () => true;
    if (testo === 'Aperta = 1') return r => r.Aperta === true;
    if ((m = /^(\w+) = @(\w+)$/.exec(testo))) return r => uguale(r[m[1]], valore(parametri[m[2]]));
    if ((m = /^(\w+) IN \(([^)]+)\)$/.exec(testo))) {
      const nomi = m[2].split(', ').map(x => x.slice(1));
      if (nomi.some(n => !(n in parametri))) throw ERR(137, 'Must declare the scalar variable.');
      return r => nomi.some(n => uguale(r[m[1]], valore(parametri[n])));
    }
    throw new Error(`condizione non prevista dal database finto: ${testo}`);
  }
  function controllaLettura(t) {
    definite(t);
    if (finte.stato.negata === LISTE[t][0]) throw ERR(229, `The SELECT permission was denied on the object '${t}'.`);
    if (stato.guastoSu && stato.guastoSu.tabella === t) throw stato.guastoSu.errore;
    segna(t, 'GET');
  }

  async function esegui(nome, argomenti, parametri) {
    const p = ESTRATTO.procedure[nome];
    if (!p) throw ERR(2812, `Could not find stored procedure 'sal.${nome}'.`);
    const t = p.tabella;
    if (stato.guastoScrittura) throw stato.guastoScrittura;
    if (finte.stato.scritturaNegata === LISTE[t][0]) throw ERR(229, `The EXECUTE permission was denied on the object '${nome}'.`);
    const dato = {};
    for (const a of argomenti.split(', ')) {
      const m = /^@(\w+) = @(\w+)$/.exec(a);
      if (!m) throw new Error(`argomento non previsto dal database finto: ${a}`);
      if (!p.parametri.some(x => x.nome === m[1])) throw ERR(8145, `@${m[1]} is not a parameter for procedure ${nome}.`);
      const v = valore(parametri[m[2]]);
      dato[m[1]] = v === undefined ? null : v;
    }
    for (const x of p.parametri) if (!x.facoltativo && !(x.nome in dato)) throw ERR(201, `Procedure expects parameter '@${x.nome}'.`);
    segna(t, 'POST');
    const unica = p.parametri[0].nome;
    const cerca = () => tutte(t).find(r => minuscolo(r[unica]) === minuscolo(dato[unica]));
    let scritta = false;
    if (!cerca()) {
      if (stato.nelMezzo) { const f = stato.nelMezzo; stato.nelMezzo = null; await f(); }
      const riga = Object.fromEntries(p.inserisce.map(c => [c, dato[c] === undefined ? null : dato[c]]));
      if (nome === 'ScriviRichiesta') Object.assign(riga, { Stato: 'Nuova', Richiesta: adesso() });
      if (nome === 'ScriviValidazione' && riga.Quando === null) riga.Quando = adesso();
      for (const c of definite(t)) {
        const v = riga[c.nome];
        controllaLunghezza(c, v);
        if (c.obbligatoria && c.nome in riga && v === null) throw ERR(515, `Cannot insert the value NULL into column '${c.nome}'.`);
        // Un CHECK lascia passare il nullo, non il testo vuoto.
        if (c.scelte && v !== null && v !== undefined && !c.scelte.includes(v)) throw ERR(547, `The INSERT statement conflicted with the CHECK constraint on '${c.nome}'.`);
      }
      if (cerca()) throw ERR(2627, 'Violation of UNIQUE KEY constraint. Cannot insert duplicate key.');
      scritta = true;
      const { [LISTE[t][1]]: Title, ...resto } = riga;
      dati[LISTE[t][0]].push({
        ID: prossimo++, Title,
        ...Object.fromEntries(Object.entries(resto).filter(([, v]) => v !== null).map(([k, v]) => [k, v instanceof Date ? v.toISOString().replace('.000Z', 'Z') : v])),
      });
    }
    return { righe: proietta(t, p.rende, [cerca()]), scritta };
  }

  async function interroga(testo, parametri = {}) {
    stato.richieste.push({ testo, parametri });
    await null; // come una rete: chi chiama insieme arriva insieme
    if (stato.guasto) throw stato.guasto;
    const esito = righe => ({ righe, righeToccate: righe.length });
    if (testo === 'SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @schema') {
      if (parametri.schema !== 'sal') return esito([]);
      return esito(Object.keys(ESTRATTO.tabelle).filter(t => stato.senzaTabella !== t).flatMap(t => definite(t).map(c => ({ TABLE_NAME: t, COLUMN_NAME: c.nome }))));
    }
    if (/^\s*(INSERT|UPDATE|DELETE|MERGE)\b/i.test(testo)) throw ERR(229, 'The permission was denied.');
    let m = /^SELECT TOP (\d+) ([\w, ]+) FROM sal\.(\w+)(?: WHERE (.+?))? ORDER BY (ID DESC|Richiesta DESC, ID DESC)$/.exec(testo);
    if (m) {
      const [, quante, colonne, t, dove, ordine] = m;
      controllaLettura(t);
      const vale = condizione(t, dove, parametri);
      const ora = r => (r.Richiesta ? r.Richiesta.getTime() : -1);
      const righe = tutte(t).filter(vale).sort((a, b) => (ordine === 'ID DESC' ? 0 : ora(b) - ora(a)) || b.ID - a.ID);
      return esito(proietta(t, colonne.split(', '), righe.slice(0, Number(quante))));
    }
    m = /^SELECT ([\w, ]+) FROM \(SELECT \1, ROW_NUMBER\(\) OVER \(PARTITION BY ChiaveConteggio ORDER BY ID\) AS Posto FROM sal\.RigheConteggi WHERE (.+?)\) AS r WHERE Posto <= (\d+) ORDER BY ID$/.exec(testo);
    if (m) {
      controllaLettura('RigheConteggi');
      const visti = new Map();
      const righe = tutte('RigheConteggi').filter(condizione('RigheConteggi', m[2], parametri)).sort((a, b) => a.ID - b.ID).filter(r => {
        const k = minuscolo(r.ChiaveConteggio);
        visti.set(k, (visti.get(k) || 0) + 1);
        return visti.get(k) <= Number(m[3]);
      });
      return esito(proietta('RigheConteggi', m[1].split(', '), righe));
    }
    m = /^EXEC sal\.(\w+) (.+)$/.exec(testo);
    if (m) return esito((await esegui(m[1], m[2], parametri)).righe);
    // La procedura e, in coda, se la riga l'ha scritta questa chiamata (@@IDENTITY: ogni chiamata è
    // una connessione nuova). I due risultati arrivano in fila, come da src/dati-sql.js.
    m = /^DECLARE @prima numeric\(38,0\) = @@IDENTITY; EXEC sal\.(\w+) ([^;]+); SELECT CASE WHEN @@IDENTITY IS NULL OR @@IDENTITY = @prima THEN 0 ELSE 1 END AS ScrittaOra$/.exec(testo);
    if (m) {
      const r = await esegui(m[1], m[2], parametri);
      return esito([...r.righe, { ScrittaOra: r.scritta ? 1 : 0 }]);
    }
    throw new Error(`query non prevista dal database finto: ${testo}`);
  }
  return { interroga, stato };
}

// Con SAL_COLLAUDI_ARCHIVIO=database i collaudi del SAL girano sull'archivio del database invece
// che sulle liste (sal-database.test.js e correzioni-sal-database.test.js): stesse prove, stessi dati.
export const SU_DATABASE = process.env.SAL_COLLAUDI_ARCHIVIO === 'database';
export function archivioDiCollaudo({ lista, finte, ora, decisioniImporto = false }) {
  if (!SU_DATABASE) return lista;
  finte.db = finte.db || creaDatabaseRigheSalFinto({ finte, adesso: () => new Date(ora()) });
  return creaDatabaseSal({ interroga: finte.db.interroga, posta: lista, decisioniImporto, ora });
}
