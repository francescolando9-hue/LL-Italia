// Il database finto di stato, esiti e validazioni delle fatture, per i collaudi. DATI INVENTATI:
// sono le righe delle liste finte passate alle colonne dello schema `fatture`, così lista e
// database hanno le stesse righe.
//
// Sostituisce `interroga` di src/dati-sql.js. Le SELECT non si riconoscono a memoria: si leggono
// colonne, WHERE, GROUP BY, ORDER BY e TOP dal testo e si applicano. Una SELECT cambiata dà quindi
// righe cambiate, come nel database vero. Che SQL Server accetti quel testo lo prova
// strumenti/CollaudoArchivioFatture.mjs su LocalDB, che non sta qui.
import { OGGETTI, COLONNE } from '../src/archivio-fatture.js';

export const erroreSql = (number, messaggio) => Object.assign(new Error(messaggio), { number, code: 'EREQUEST' });
const giorno = v => (v ? String(v).slice(0, 10) : null);
const indirizzo = v => (v && typeof v === 'object' ? v.Url : v) || null;

// Dalle righe delle liste a quelle delle tabelle. Il numero è un altro: quello del database parte da 1.000.001.
export const numeroNelDatabase = id => 1000000 + Number(id);
export const fatturaDaLista = r => ({
  Chiave: r.Chiave, Fornitore: r.Title, Numero: r.Numero, DataFattura: giorno(r.DataFattura), Commessa: r.Commessa || null, Commesse: r.Commesse || null,
  Totale: r.Totale ?? null, StatoFattura: r.Stato, DataPagamento: giorno(r.PagataIl), Scadenza: giorno(r.Scadenza), CopiaLeggibile: indirizzo(r.Fattura),
  NellElencoApp: 1, UscitaIl: null, IdFattura: numeroNelDatabase(r.ID),
});
export function esitoDaLista(r) {
  const sal = /\|S([^|]+)\|([^|#]+)(?:#(\d+))?$/.exec(r.ChiaveRiga);
  const { ID, Title, NumeroLinea, ChiaveRiga, ...altre } = r;
  return {
    ...altre, Tipo: sal ? 'Sal' : 'Fattura', Certificato: sal ? sal[1] : '', Riga: sal ? sal[2] : String(NumeroLinea), Occorrenza: sal && sal[3] ? Number(sal[3]) : 1,
    DataPrezzo: giorno(r.DataPrezzo),
  };
}
const data = v => (v ? new Date(v) : null);
export const validazioneDaLista = r => ({
  ...Object.fromEntries(COLONNE.validazioni.map(c => [c, r[c] ?? null])), IdEvento: String(r.Title).toUpperCase(), Quando: data(r.Quando), GiratoIl: data(r.GiratoIl),
});

// Il confronto dei testi: senza maiuscole e senza spazi in coda, come la collation del database.
const testo = v => String(v).replace(/ +$/, '').toLowerCase();
function confronta(a, b) {
  if (a === null || b === null) return a === b ? 0 : a === null ? -1 : 1;
  if (a instanceof Date || typeof a === 'number') return Number(a) - Number(b);
  const [x, y] = [testo(a), testo(b)];
  return x < y ? -1 : x > y ? 1 : 0;
}

// Il WHERE: `AND`, `OR`, parentesi e i confronti che il codice scrive. Con un valore nullo un
// confronto non è mai vero, come in SQL.
function leggiWhere(sql, parametri, leggiColonna) {
  const pezzi = sql.match(/CONVERT\(date, @\w+, 23\)|CONCAT\(' ', \w+, ' '\)|IS NULL|<=|<>|[<>=(),]|@\w+|\w+/g) || [];
  let i = 0;
  const vuole = p => { if (pezzi[i] !== p) throw new Error(`WHERE non previsto dal database finto: ${sql}`); i += 1; };
  const valore = p => {
    const m = /@(\w+)/.exec(p);
    if (!m) return () => Number(p);
    if (!(m[1] in parametri)) throw erroreSql(137, `Must declare the scalar variable "@${m[1]}".`);
    const v = parametri[m[1]];
    return () => (v && typeof v === 'object' && 'tipo' in v ? v.valore : v);
  };
  const operatori = { '=': n => n === 0, '<>': n => n !== 0, '<': n => n < 0, '<=': n => n <= 0, '>': n => n > 0 };
  function termine() {
    if (pezzi[i] === '(') {
      i += 1;
      const dentro = oppure();
      vuole(')');
      return dentro;
    }
    const nome = pezzi[i];
    i += 1;
    const unito = /^CONCAT\(' ', (\w+), ' '\)$/.exec(nome);
    const dentro = unito && leggiColonna(unito[1]);
    const sinistra = unito ? r => ` ${dentro(r) ?? ''} ` : /^\d+$/.test(nome) ? () => Number(nome) : leggiColonna(nome);
    if (pezzi[i] === 'LIKE') {
      const modello = valore(pezzi[i + 1])();
      i += 2;
      // `%` e gli insiemi `[^…]`; il resto alla lettera, senza badare alle maiuscole.
      const forma = new RegExp(`^${modello.replace(/%|\[[^\]]*\]|[^%[]+/g, p => (p === '%' ? '[^]*' : p[0] === '[' ? p : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))}$`, 'i');
      return r => sinistra(r) !== null && forma.test(sinistra(r));
    }
    if (pezzi[i] === 'IS NULL') { i += 1; return r => sinistra(r) === null; }
    if (pezzi[i] === 'IN') {
      i += 1;
      vuole('(');
      const valori = [];
      while (pezzi[i] !== ')') { if (pezzi[i] !== ',') valori.push(valore(pezzi[i])()); i += 1; }
      vuole(')');
      return r => sinistra(r) !== null && valori.some(v => confronta(sinistra(r), v) === 0);
    }
    const op = operatori[pezzi[i]];
    if (!op) throw new Error(`WHERE non previsto dal database finto: ${sql}`);
    const destra = valore(pezzi[i + 1]);
    i += 2;
    return r => sinistra(r) !== null && destra() !== null && op(confronta(sinistra(r), destra()));
  }
  function insieme() {
    const parti = [termine()];
    while (pezzi[i] === 'AND') { i += 1; parti.push(termine()); }
    return r => parti.every(p => p(r));
  }
  function oppure() {
    const parti = [insieme()];
    while (pezzi[i] === 'OR') { i += 1; parti.push(insieme()); }
    return r => parti.some(p => p(r));
  }
  const tutto = oppure();
  if (i !== pezzi.length) throw new Error(`WHERE non previsto dal database finto: ${sql}`);
  return tutto;
}

const FORMA = /^SELECT s\.CopiaIl, s\.NotaCopia, r\.\* FROM \(SELECT MAX\((\w+)\) AS CopiaIl, MAX\((\w+)\) AS NotaCopia FROM ([\w.]+)\) AS s LEFT JOIN \(SELECT (?:TOP \((\d+)\) )?ROW_NUMBER\(\) OVER \(ORDER BY (.+?)\) AS Posto, (.+?) FROM ([\w.]+)(?: WHERE (.+?))?(?: GROUP BY (\w+))?(?: ORDER BY (.+?))?\) AS r ON 1 = 1 ORDER BY r\.Posto$/;

export function creaDatabaseFattureFinto({ righe = [], esiti = [], validazioni = [] } = {}) {
  const stato = {
    fatture: righe.map(fatturaDaLista),
    esiti: esiti.map(esitoDaLista),
    validazioni: validazioni.map(validazioneDaLista),
    aggiornamento: { StatoFattureIl: new Date('2026-12-02T20:00:00Z'), EsitiRigheIl: new Date('2026-12-02T20:00:00Z'), ValidazioniCopiateIl: new Date('2026-12-02T20:00:00Z'), Nota: 'Estratto di prova; lista aggiornata il 02/12/2026 21:00.' },
    // L'orologio del database, per rifiutare un'ora nel futuro; senza, non si guarda.
    adesso: null,
    domande: [], guasto: null, guastoScrittura: null, senzaColonne: [], chiaveDoppia: false,
  };
  const tabelle = {
    [OGGETTI.stato]: { righe: () => stato.fatture, colonne: [...COLONNE.stato, ...COLONNE.segni] },
    [OGGETTI.esiti]: { righe: () => stato.esiti, colonne: COLONNE.esiti },
    [OGGETTI.validazioni]: { righe: () => stato.validazioni, colonne: COLONNE.validazioni },
  };

  function seleziona(sql, parametri) {
    const m = FORMA.exec(sql);
    if (!m) throw new Error(`SELECT non prevista dal database finto: ${sql}`);
    const [, segno, nota, segni, top, ordineNumero, elenco, oggetto, dove, gruppo, ordineTop] = m;
    const tabella = tabelle[oggetto];
    if (!tabella || segni !== OGGETTI.aggiornamento) throw erroreSql(208, `Invalid object name '${tabella ? segni : oggetto}'.`);
    if (top && ordineTop !== ordineNumero) throw new Error('TOP e Posto con due ordini diversi');
    const colonna = nome => {
      if (!tabella.colonne.includes(nome) || stato.senzaColonne.includes(nome)) throw erroreSql(207, `Invalid column name '${nome}'.`);
      return r => (r[nome] === undefined ? null : r[nome]);
    };
    const scelte = elenco.split(/, (?![^(]*\))/).map(x => {
      const c = /^CONVERT\(char\(10\), (\w+), 23\) AS (\w+)$/.exec(x);
      if (c) return [c[2], colonna(c[1])];
      if (x === 'COUNT(*) AS Righe' && gruppo) return ['Righe', r => r.quante];
      return [x, colonna(x)];
    });
    const chiavi = ordineNumero.split(/, (?![^(]*\))/).map(x => {
      const c = /^(?:TRY_CONVERT\(int, (\w+)\)|(\w+))( DESC)?$/.exec(x);
      const leggi = colonna(c[1] || c[2]);
      return { leggi: c[1] ? r => (/^\d+$/.test(String(leggi(r))) ? Number(leggi(r)) : null) : leggi, verso: c[3] ? -1 : 1 };
    });
    let trovate = tabella.righe().filter(dove ? leggiWhere(dove, parametri, colonna) : () => true);
    if (gruppo) {
      const per = new Map();
      for (const r of trovate) {
        const k = testo(colonna(gruppo)(r));
        if (per.has(k)) per.get(k).quante += 1; else per.set(k, { ...r, quante: 1 });
      }
      trovate = [...per.values()];
    }
    trovate.sort((a, b) => chiavi.reduce((n, k) => n || confronta(k.leggi(a), k.leggi(b)) * k.verso, 0));
    if (top) trovate = trovate.slice(0, Number(top));
    const a = stato.aggiornamento || {};
    const segnoDi = { CopiaIl: a[segno] ?? null, NotaCopia: a[nota] ?? null };
    if (trovate.length === 0) return [{ ...segnoDi, Posto: null, ...Object.fromEntries(scelte.map(([n]) => [n, null])) }];
    // ROW_NUMBER è un bigint: il client lo dà come testo.
    return trovate.map((r, i) => ({ ...segnoDi, Posto: String(i + 1), ...Object.fromEntries(scelte.map(([n, leggi]) => [n, leggi(r)])) }));
  }

  function scrivi(sql, p) {
    if (stato.guastoScrittura) throw stato.guastoScrittura;
    if (sql !== `EXEC ${OGGETTI.scrivi} ${COLONNE.validazioni.map(c => `@${c} = @${c}`).join(', ')}`) throw erroreSql(2812, `Could not find stored procedure: ${sql}`);
    const v = Object.fromEntries(COLONNE.validazioni.map(c => [c, p[c] && typeof p[c] === 'object' && 'tipo' in p[c] ? p[c].valore : p[c]]));
    if (Object.values(v).some(x => x === '' || x === undefined)) throw erroreSql(547, 'un parametro vuoto invece che nullo');
    // I rifiuti della procedura vera, nel suo ordine.
    const rifiuta = (n, perche) => { throw erroreSql(n, `ScriviValidazione: ${perche}`); };
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v.IdEvento)) rifiuta(52094, 'IdEvento non valido.');
    if (!(v.Quando instanceof Date) || (stato.adesso && v.Quando.getTime() > stato.adesso() + 3600000)) rifiuta(52094, 'Quando manca o nel futuro.');
    if (!v.IdPersona || !v.Persona) rifiuta(52094, 'manca la persona.');
    if (v.Esito !== null && !['Va bene', 'Da rivedere', 'Non va bene'].includes(v.Esito)) rifiuta(52094, 'esito fuori elenco.');
    if ([[v.Nota, 500], [v.IdPersona, 80], [v.Persona, 120], [v.GiratoDa, 120], [v.Dispositivo, 200]].some(([x, max]) => x && x.length > max)) rifiuta(52094, 'un testo troppo lungo.');
    if (!stato.fatture.some(f => confronta(f.Chiave, v.Chiave) === 0)) rifiuta(52095, 'la fattura non c\'è.');
    v.IdEvento = String(v.IdEvento).toUpperCase();
    const prima = stato.validazioni.find(x => x.IdEvento === v.IdEvento);
    if (prima && stato.chiaveDoppia) throw erroreSql(2627, 'Violation of PRIMARY KEY constraint.');
    if (prima && (confronta(prima.Chiave, v.Chiave) !== 0 || confronta(prima.IdPersona, v.IdPersona) !== 0)) rifiuta(52096, 'IdEvento di un\'altra fattura o persona.');
    if (prima) return [{ ...prima, GiaPresente: true }];
    stato.validazioni.push(v);
    return [{ ...v, GiaPresente: false }];
  }

  async function interroga(sql, parametri = {}) {
    stato.domande.push({ testo: sql, parametri });
    if (stato.guasto) throw stato.guasto;
    // Come il client vero: un `Int` fuori misura è un errore, non una riga che non c'è.
    for (const [nome, v] of Object.entries(parametri)) {
      if (v && v.tipo === 'Int' && v.valore !== null && (!Number.isInteger(v.valore) || Math.abs(v.valore) > 2147483647)) throw new Error(`Validation failed for parameter '${nome}'.`);
    }
    const righeRese = sql.startsWith('EXEC ') ? scrivi(sql, parametri) : seleziona(sql, parametri);
    return { righe: righeRese, righeToccate: righeRese.length };
  }
  return { interroga, stato };
}

// Lo stesso database, ma VIVO sulle liste finte: legge le loro righe a ogni domanda, scrive nelle
// loro righe, e i guasti messi sulle liste diventano gli errori corrispondenti del database. Così i
// collaudi scritti per le liste (stato-fatture, validazione, fornitore) girano sui due archivi con
// gli stessi casi. Ogni domanda si conta fra le `richieste` della lista che sostituisce.
const DA_LISTA = {
  Fornitore: 'Title', StatoFattura: 'Stato', DataPagamento: 'PagataIl', CopiaLeggibile: 'Fattura', IdEvento: 'Title', Riga: 'NumeroLinea', IdFattura: 'ID',
};
const GUASTI = {
  rete: () => new Error('connessione caduta'),
  non_trovata: () => erroreSql(208, 'Invalid object name.'),
  negato: () => erroreSql(229, 'The SELECT permission was denied.'),
};
export function creaDatabaseSulleListe({ finta, vfinta = null, rfinta = null }) {
  const db = creaDatabaseFattureFinto();
  const liste = { [OGGETTI.stato]: finta, [OGGETTI.esiti]: rfinta, [OGGETTI.validazioni]: vfinta };
  async function interroga(sql, parametri) {
    const scrittura = sql.startsWith('EXEC ');
    const quale = scrittura ? OGGETTI.validazioni : Object.keys(liste).find(o => sql.includes(`FROM ${o}`));
    const s = liste[quale].stato;
    s.richieste.push(scrittura ? `POST ${sql}` : `GET ${sql}`);
    if (GUASTI[s.guasto]) throw GUASTI[s.guasto]();
    if (scrittura && s.guasto === 'scrittura_negata') throw erroreSql(229, 'The EXECUTE permission was denied.');
    const colonne = quale === OGGETTI.stato ? COLONNE.stato : quale === OGGETTI.esiti ? COLONNE.esiti : COLONNE.validazioni;
    const calcolate = ['Tipo', 'Certificato', 'Occorrenza'];
    db.stato.senzaColonne = colonne.filter(c => !calcolate.includes(c) && !s.colonne.has(DA_LISTA[c] || c));
    if (quale === OGGETTI.stato || scrittura) db.stato.fatture = finta.righe.map(fatturaDaLista);
    if (quale === OGGETTI.esiti) db.stato.esiti = s.righe.map(esitoDaLista);
    if (quale === OGGETTI.validazioni) db.stato.validazioni = s.righe.map(validazioneDaLista);
    const r = await db.interroga(sql, parametri);
    if (scrittura && !r.righe[0].GiaPresente) {
      const v = db.stato.validazioni[db.stato.validazioni.length - 1];
      const { IdEvento, ...altri } = v;
      const riga = { ID: s.righe.length + 1, Title: IdEvento.toLowerCase(), ...Object.fromEntries(Object.entries(altri).filter(([, x]) => x !== null).map(([k, x]) => [k, x instanceof Date ? x.toISOString() : x])) };
      s.righe.push(riga);
      s.scritture.push(riga);
    }
    return r;
  }
  return { interroga, stato: db.stato };
}
