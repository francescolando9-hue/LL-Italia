// Gli esiti dei giri letti dal database (0.67.0). Dati inventati, database finto.
//
// PREVISIONE, scritta prima di far girare il collaudo (stesse sette corse di
// lista-giri-finta.js, ora del collaudo 10/12/2026 09:00 UTC):
//   - dal database finto escono le stesse sei giri della lista, nello stesso ordine
//     e con gli stessi «da guardare» (4; erano 3 prima della regola unica): la lettura è identica alla lista;
//   - 1.200 corse: si leggono 1.000, `troncato` vero, UNA sola query di corse + una
//     delle colonne (2 richieste), e il TOP chiesto è 1.001;
//     [SUPERATO dalla 0.71.1: il database dà l'ultima corsa di ogni giro; 1.200 corse di
//     40 giri sono 40 righe, `troncato` falso, TOP (501); 520 giri sono 500 e `troncato`;
//     un giro raro sepolto da 1.500 corse di un altro resta; vedi i collaudi sotto]
//   - una colonna mancante: 502 campi_mancanti con l'elenco; database che non risponde
//     (rete, token, client assente): 503 dato_non_disponibile, non un errore, e il
//     messaggio dell'errore non esce nella risposta;
//   - GIRI_ARCHIVIO assente, vuoto o `lista` = la lista di prima; `database` = il database;
//   - il token del database si chiede all'indirizzo dell'identità gestita con l'ambito
//     `https://database.windows.net/` e si tiene in memoria fino a 5 minuti dalla scadenza;
//   - senza `tedious` installato, `interroga` lancia (diventa «dato non disponibile»);
//     con un client finto passa testo, parametri e restituisce le righe per nome di colonna.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  creaDatabaseGiri, creaArchivioGiri, archivioGiriDa, creaListeGiri, causaErroreGiri, CAMPI_GIRI, MASSIMO_CORSE, MASSIMO_GIRI, TABELLA_ESITI,
} from '../src/liste-giri.js';
import { creaGiri } from '../src/giri.js';
import { creaAccessoSql, tokenDatabase } from '../src/dati-sql.js';
import { creaDatabaseFinto } from './database-finto.js';
import { creaListaGiriFinta, ORA_COLLAUDO, corseDiProva } from './lista-giri-finta.js';

const TOKEN = 'LLI-SEGN-collaudo-0670';
const identitaDiProva = {
  verifica: async () => ({ riga: {} }),
  contestoDi: async () => ({ amministra: true, registrato: false, persona: null }),
  ultimoUso: async () => {},
};
function funzione(liste, registro = []) {
  const g = creaGiri({ identita: identitaDiProva, liste, token: TOKEN, ora: () => ORA_COLLAUDO });
  return azione => g.gestisci({ token: TOKEN, azione }, { registra: (p, e) => registro.push(`${p}: ${e && e.message}`) });
}

test('dal database escono gli stessi giri della lista, nello stesso ordine', async () => {
  const db = creaDatabaseFinto();
  const daDatabase = await funzione(creaDatabaseGiri({ interroga: db.interroga }))('stato');
  const daLista = await funzione(creaListeGiri({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: creaListaGiriFinta().chiama }))('stato');
  assert.equal(daDatabase.stato, 200, JSON.stringify(daDatabase.corpo));
  assert.equal(daDatabase.corpo.modalita, 'database');
  assert.equal(daDatabase.corpo.giri.length, 6);
  assert.equal(daDatabase.corpo.daGuardare, 4);
  assert.deepEqual(daDatabase.corpo.giri, daLista.corpo.giri);
  const fatture = daDatabase.corpo.giri.find(g => g.area === 'Fatture');
  assert.equal(fatture.esito, 'Ok');
  assert.equal(fatture.daFare, '');
});

// Dalla 0.71.1 `corse` conta le righe lette: dal database una per giro (7 corse, 6 giri).
test('verifica: nome della tabella e numero di righe lette (una per giro)', async () => {
  const r = await funzione(creaDatabaseGiri({ interroga: creaDatabaseFinto().interroga }))('verifica');
  assert.deepEqual([r.stato, r.corpo.lista, r.corpo.corse, r.corpo.modalita], [200, TABELLA_ESITI, 6, 'database']);
});

// Difetto del 19/12 (0.71.1): si leggevano le ultime 1.000 corse di TUTTI i giri e poi
// l'ultima per giro, quindi un giro raro, sepolto dalle corse di uno frequente, spariva
// dall'hub. PREVISIONE: 1.500 corse orarie di un giro frequente, tutte più recenti
// dell'unica corsa (di due mesi fa) di un giro raro → 2 giri, il raro con la sua corsa,
// `troncato` falso. Col codice della 0.71.0 il giro raro manca (visto rosso).
test('un giro raro sepolto da molte corse di un altro giro resta nell’hub', async () => {
  const base = corseDiProva()[0];
  const frequente = Array.from({ length: 1500 }, (_, i) => ({
    ...base, ID: i + 2, Area: 'Foto', Giro: 'Archiviatore di prova', Esito: 'Ok', CadenzaOre: 1,
    Inizio: new Date(ORA_COLLAUDO - i * 3600000).toISOString(), Fine: new Date(ORA_COLLAUDO - i * 3600000 + 60000).toISOString(),
  }));
  const raro = {
    ...base, ID: 1, Area: 'Prova', Giro: 'Giro raro di prova', Esito: 'Ok', CadenzaOre: 8760, DaFare: '',
    Inizio: new Date(ORA_COLLAUDO - 61 * 86400000).toISOString(), Fine: new Date(ORA_COLLAUDO - 61 * 86400000 + 60000).toISOString(),
  };
  const db = creaDatabaseFinto({ righe: [...frequente, raro] });
  const r = await funzione(creaDatabaseGiri({ interroga: db.interroga }))('stato');
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.deepEqual(r.corpo.giri.map(g => `${g.area}|${g.giro}`).sort(), ['Foto|Archiviatore di prova', 'Prova|Giro raro di prova']);
  const g = r.corpo.giri.find(x => x.giro === 'Giro raro di prova');
  assert.equal(g.inizio, raro.Inizio);
  assert.equal(g.nonPartito, false);
  assert.equal(r.corpo.giri.find(x => x.area === 'Foto').inizio, frequente[0].Inizio);
  assert.equal(r.corpo.troncato, false);
});

// Dalla 0.71.1: 1.200 corse di 40 giri non sono più «troncato» (si leggono 40 righe, una
// per giro, con una sola query di corse); `troncato` vuol dire più di MASSIMO_GIRI giri.
test('molte corse: una riga per giro, non troncato, due richieste', async () => {
  const base = corseDiProva()[0];
  const righe = Array.from({ length: 1200 }, (_, i) => ({
    ...base, ID: i + 1, Giro: `Giro ${i % 40}`, Inizio: new Date(ORA_COLLAUDO - i * 60000).toISOString(),
  }));
  const db = creaDatabaseFinto({ righe });
  const r = await funzione(creaDatabaseGiri({ interroga: db.interroga }))('stato');
  assert.equal(r.stato, 200);
  assert.equal(r.corpo.giri.length, 40);
  assert.equal(r.corpo.troncato, false);
  assert.equal(db.stato.richieste.length, 2);
  const q = db.stato.richieste[1].testo;
  assert.ok(q.includes(`TOP (${MASSIMO_GIRI + 1}) `), q);
  assert.ok(q.includes('ROW_NUMBER() OVER (PARTITION BY Area, Giro ORDER BY Inizio DESC, ID DESC)'), q);
  assert.ok(q.includes('FROM giri.Esiti WHERE Inizio IS NOT NULL'), q);
  assert.ok(q.includes('WHERE u.n = 1 ORDER BY e.Inizio DESC, e.ID DESC'), q);
  assert.equal(MASSIMO_CORSE, 1000, 'la lista resta a 1.000 corse');
  // Una sola istruzione di lettura: niente punto e virgola, niente scritture.
  assert.ok(!/;|\b(INSERT|UPDATE|DELETE|MERGE|EXEC)\b/i.test(q), q);
  // Ogni giro ha la sua corsa più recente.
  const giro0 = r.corpo.giri.find(g => g.giro === 'Giro 0');
  assert.equal(giro0.inizio, new Date(ORA_COLLAUDO).toISOString());
});

test('più di MASSIMO_GIRI giri: se ne leggono MASSIMO_GIRI e «troncato»', async () => {
  const base = corseDiProva()[0];
  const righe = Array.from({ length: MASSIMO_GIRI + 20 }, (_, i) => ({
    ...base, ID: i + 1, Giro: `Giro ${i}`, Inizio: new Date(ORA_COLLAUDO - i * 60000).toISOString(),
  }));
  const r = await funzione(creaDatabaseGiri({ interroga: creaDatabaseFinto({ righe }).interroga }))('stato');
  assert.equal(r.stato, 200);
  assert.equal(r.corpo.giri.length, MASSIMO_GIRI);
  assert.equal(r.corpo.troncato, true);
  const esatti = Array.from({ length: MASSIMO_GIRI }, (_, i) => ({
    ...base, ID: i + 1, Giro: `Giro ${i}`, Inizio: new Date(ORA_COLLAUDO - i * 60000).toISOString(),
  }));
  const s = await funzione(creaDatabaseGiri({ interroga: creaDatabaseFinto({ righe: esatti }).interroga }))('stato');
  assert.deepEqual([s.corpo.giri.length, s.corpo.troncato], [MASSIMO_GIRI, false]);
});

test('ultima corsa per giro: nomi che differiscono per maiuscole o spazi sono lo stesso giro; corse senza inizio escluse', async () => {
  const base = corseDiProva()[0];
  const ora = k => new Date(ORA_COLLAUDO - k * 3600000).toISOString();
  const righe = [
    { ...base, ID: 1, Area: 'Prova', Giro: 'Giro  doppio', Inizio: ora(1), Esito: 'Ok' },
    { ...base, ID: 2, Area: 'prova', Giro: 'giro doppio ', Inizio: ora(3), Esito: 'Fermo' },
    { ...base, ID: 3, Area: 'Prova', Giro: 'Giro doppio', Inizio: ora(2), Esito: 'Con avvisi' },
    { ...base, ID: 4, Area: 'Prova', Giro: 'Senza inizio', Inizio: null, Esito: 'Fermo' },
  ];
  const r = await funzione(creaDatabaseGiri({ interroga: creaDatabaseFinto({ righe }).interroga }))('stato');
  assert.equal(r.stato, 200);
  // Il database ne dà due (spazi doppi diversi per la collation), giri.js li unisce: resta la più recente.
  assert.equal(r.corpo.giri.length, 1, JSON.stringify(r.corpo.giri));
  assert.deepEqual([r.corpo.giri[0].inizio, r.corpo.giri[0].esito], [ora(1), 'Ok']);
});

test('colonna mancante: 502 campi_mancanti', async () => {
  const db = creaDatabaseFinto({ colonne: CAMPI_GIRI.filter(c => c !== 'CadenzaOre') });
  const r = await funzione(creaDatabaseGiri({ interroga: db.interroga }))('stato');
  assert.deepEqual([r.stato, r.corpo.esito, r.corpo.campi], [502, 'campi_mancanti', ['CadenzaOre']]);
});

test('database che non risponde: «dato non disponibile», 503, niente testo dell’errore', async () => {
  const registro = [];
  const db = creaDatabaseFinto({ guasto: new Error('Failed to connect to sql-esempio.invalid:1433 - blocked') });
  const r = await funzione(creaDatabaseGiri({ interroga: db.interroga }), registro)('stato');
  assert.deepEqual([r.stato, r.corpo.esito], [503, 'dato_non_disponibile']);
  assert.ok(!JSON.stringify(r.corpo).includes('blocked'));
  assert.ok(registro.some(x => x.startsWith('giri_lettura') && x.includes('blocked')));
  assert.equal(causaErroreGiri({ databaseNonDisponibile: true }), 'dato_non_disponibile');
  // La lista continua a rispondere come prima.
  assert.equal(causaErroreGiri({ stato: 403 }), 'lettura_negata');
});

test('GIRI_ARCHIVIO: assente, vuoto o «lista» = la lista; «database» = il database', () => {
  for (const v of [undefined, '', 'lista', 'Lista', 'qualunque']) assert.equal(archivioGiriDa(v), 'lista', String(v));
  for (const v of ['database', ' DATABASE ']) assert.equal(archivioGiriDa(v), 'database', String(v));
  const scelte = [];
  const arch = a => creaArchivioGiri({ archivio: a, lista: () => { scelte.push('lista'); return { n: 'l' }; }, database: () => { scelte.push('database'); return { n: 'd' }; } });
  assert.equal(arch(undefined).n, 'l');
  assert.equal(arch('database').n, 'd');
  assert.deepEqual(scelte, ['lista', 'database']);
});

test('dati-sql: senza server, errore di configurazione; senza client, «dato non disponibile»', async () => {
  await assert.rejects(creaAccessoSql({ server: '', database: '' })('SELECT 1'), /non impostati/);
  const senzaClient = creaAccessoSql({ server: 'x.invalid', database: 'd', token: async () => 't', caricaClient: async () => { throw new Error('Cannot find package tedious'); } });
  const r = await funzione(creaDatabaseGiri({ interroga: senzaClient }))('stato');
  assert.deepEqual([r.stato, r.corpo.esito], [503, 'dato_non_disponibile']);
});

// Rilievo del revisore (16/12): «un messaggio d'errore dice il caso preciso». Il 503
// «dato_non_disponibile» resta per la rete e il client; configurazione, permesso e
// tabella hanno il loro esito (a video la stessa riga «non si legge ora»).
test('database: un esito per caso — configurazione, permesso, tabella, rete', async () => {
  const conErrore = (messaggio, campi = {}) => async () => { throw Object.assign(new Error(messaggio), campi); };
  const casi = [
    ['configurazione mancante', creaAccessoSql({ server: '', database: '' }), 502, 'database_non_configurato'],
    ['accesso rifiutato (identità non utente del database)', conErrore("Login failed for user '<token-identified principal>'.", { code: 'ELOGIN' }), 502, 'lettura_negata'],
    ['permesso SELECT negato', conErrore('The SELECT permission was denied on the object', { code: 'EREQUEST', number: 229 }), 502, 'lettura_negata'],
    ['tabella assente', conErrore("Invalid object name 'giri.Esiti'.", { code: 'EREQUEST', number: 208 }), 502, 'tabella_non_trovata'],
    ['rete chiusa', conErrore('Failed to connect to x.invalid:1433 - getaddrinfo ENOTFOUND', { code: 'ESOCKET' }), 503, 'dato_non_disponibile'],
    ['tempo scaduto', conErrore('Failed to connect to x.invalid:1433 in 15000ms', { code: 'ETIMEOUT' }), 503, 'dato_non_disponibile'],
    ['client assente', creaAccessoSql({ server: 'x.invalid', database: 'd', token: async () => 't', caricaClient: async () => { throw new Error('Cannot find package tedious'); } }), 503, 'dato_non_disponibile'],
  ];
  for (const [nome, interroga, stato, esito] of casi) {
    const r = await funzione(creaDatabaseGiri({ interroga }))('stato');
    assert.deepEqual([r.stato, r.corpo.esito], [stato, esito], nome);
    assert.ok(!/Login failed|SELECT permission|Invalid object|ENOTFOUND|15000ms|non impostati/.test(JSON.stringify(r.corpo)), nome);
  }
});

test('dati-sql: con un client finto passa testo e parametri e rende le righe per nome', async () => {
  const visto = {};
  class Connection {
    constructor(c) { visto.conf = c; this.eventi = {}; }
    on(n, f) { this.eventi[n] = f; }
    connect() { this.eventi.connect(null); }
    execSql(r) { visto.richiesta = r; r.onRiga([{ metadata: { colName: 'COLUMN_NAME' }, value: 'Title' }]); r.fine(null); }
    close() { visto.chiusa = true; }
  }
  class Request {
    constructor(testo, fine) { visto.testo = testo; this.fine = fine; this.parametri = {}; this.righe = null; }
    addParameter(n, t, v) { this.parametri[n] = [t, v]; }
    on(n, f) { if (n === 'row') this.onRiga = f; }
  }
  const client = { Connection, Request, TYPES: { NVarChar: 'nvarchar' } };
  const interroga = creaAccessoSql({ server: 'x.invalid', database: 'DatiInventati', token: async () => 'TOKEN-FINTO', caricaClient: async () => client });
  const r = await interroga('SELECT COLUMN_NAME FROM X WHERE A = @schema', { schema: 'giri' });
  assert.deepEqual(r.righe, [{ COLUMN_NAME: 'Title' }]);
  assert.equal(visto.conf.authentication.type, 'azure-active-directory-access-token');
  assert.equal(visto.conf.authentication.options.token, 'TOKEN-FINTO');
  assert.equal(visto.conf.options.database, 'DatiInventati');
  assert.equal(visto.conf.options.encrypt, true);
  assert.deepEqual(visto.richiesta.parametri, { schema: ['nvarchar', 'giri'] });
  assert.equal(visto.chiusa, true);
});

test('il modulo PowerShell scrive le stesse colonne che l’app legge (MERGE su Title)', async () => {
  const { readFile } = await import('node:fs/promises');
  const psm = await readFile(new URL('../strumenti/GiriEsiti.psm1', import.meta.url), 'utf8');
  const merge = psm.slice(psm.indexOf('MERGE $Tabella'), psm.indexOf('"@', psm.indexOf('MERGE $Tabella')));
  assert.ok(merge.includes('ON t.Title = s.Title'));
  for (const c of CAMPI_GIRI.filter(x => x !== 'ID')) assert.ok(merge.includes(`@${c}`), c);
  assert.ok(psm.includes("[string] $Tabella = 'giri.Esiti'"));
  assert.ok(psm.includes("'https://database.windows.net/.default'"));
  assert.ok(!/DELETE/i.test(merge));
});

// Consegna del 16/12 (A2): nessuna attesa infinita verso il database. Per SqlClient e per
// tedious 0 vuol dire «senza limite»: il comando e la connessione hanno un limite finito e
// scritto; AttesaMassimaSecondi è un'altra cosa (quanto riprovare se il database dorme) e
// resta 0 = un tentativo solo, come deciso il 13/12 per S0, che non va in pausa.
test('nessuna attesa infinita: limiti finiti nel modulo PowerShell e in dati-sql', async () => {
  const { readFile } = await import('node:fs/promises');
  const psm = await readFile(new URL('../strumenti/GiriEsiti.psm1', import.meta.url), 'utf8');
  const comando = [...psm.matchAll(/CommandTimeout\s*=\s*(\d+)/g)].map(m => Number(m[1]));
  assert.ok(comando.length >= 1, 'CommandTimeout scritto');
  for (const s of comando) assert.ok(s > 0 && s <= 60, `CommandTimeout ${s}`);
  const connessione = [...psm.matchAll(/Connection Timeout=(\d+)/g)].map(m => Number(m[1]));
  assert.ok(connessione.length >= 1, 'Connection Timeout scritto');
  for (const s of connessione) assert.ok(s > 0 && s <= 30, `Connection Timeout ${s}`);
  const richiesteRete = [...psm.matchAll(/^.*Invoke-RestMethod.*$/gm)].map(m => m[0]);
  assert.ok(richiesteRete.length >= 1);
  for (const riga of richiesteRete) {
    const m = riga.match(/-TimeoutSec (\d+)/);
    assert.ok(m && Number(m[1]) > 0 && Number(m[1]) <= 60, `Invoke-RestMethod senza limite: ${riga.trim()}`);
  }
  const risveglio = [...psm.matchAll(/\[int\] \$AttesaMassimaSecondi = (\d+)/g)].map(m => Number(m[1]));
  assert.deepEqual(risveglio, [0, 0]);
  let opzioni;
  class Connection { constructor(c) { opzioni = c.options; this.eventi = {}; } on(n, f) { this.eventi[n] = f; } connect() { this.eventi.connect(null); } execSql(r) { r.fine(null); } close() {} }
  class Request { constructor(t, fine) { this.fine = fine; } addParameter() {} on() {} }
  await creaAccessoSql({ server: 'x.invalid', database: 'd', token: async () => 't', caricaClient: async () => ({ Connection, Request, TYPES: {} }) })('SELECT 1');
  assert.ok(opzioni.connectTimeout > 0 && opzioni.requestTimeout > 0, JSON.stringify(opzioni));
});

// Sì di Francesco del 16/12 su tedious: versione esatta, la stessa dell'albero letto, e il
// pacchetto delle funzioni installa senza script e confronta l'albero con quello letto.
test('tedious: versione esatta in package.json, uguale all’albero letto; pacchetto senza script', async () => {
  const { readFile } = await import('node:fs/promises');
  const pacchetto = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const letto = JSON.parse(await readFile(new URL('../strumenti/AlberoTediousLetto.json', import.meta.url), 'utf8'));
  const versione = pacchetto.dependencies.tedious;
  assert.match(versione, /^\d+\.\d+\.\d+$/, `tedious «${versione}» non è una versione esatta`);
  assert.equal(letto.radice, 'tedious');
  assert.ok(letto.pacchetti.includes(`tedious@${versione}`), `tedious@${versione} non è nell'albero letto`);
  assert.equal(letto.pacchetti.filter(p => p.startsWith('tedious@')).length, 1);
  assert.equal(new Set(letto.pacchetti).size, letto.pacchetti.length, 'doppioni nell’albero letto');
  const script = await readFile(new URL('../strumenti/PacchettoFunzioni.ps1', import.meta.url), 'utf8');
  const installa = script.split('\n').filter(r => /^\s*& npm install/.test(r));
  assert.equal(installa.length, 1);
  assert.match(installa[0], /--ignore-scripts/);
  assert.ok(script.includes("'strumenti/AlberoTediousLetto.json'"));
});

test('dati-sql: token dell’identità gestita per il database, tenuto in memoria', async () => {
  const chiamate = [];
  const env = { IDENTITY_ENDPOINT: 'http://identita.invalid/token', IDENTITY_HEADER: 'segreto-finto' };
  const richiedi = async (indirizzo, opzioni) => {
    chiamate.push([indirizzo, opzioni.headers['X-IDENTITY-HEADER'], opzioni.signal instanceof AbortSignal]);
    return { ok: true, json: async () => ({ access_token: 'T1', expires_on: String(Math.floor(Date.now() / 1000) + 3600) }) };
  };
  assert.equal(await tokenDatabase(env, richiedi), 'T1');
  assert.equal(await tokenDatabase(env, richiedi), 'T1');
  assert.equal(chiamate.length, 1);
  assert.equal(chiamate[0][0], `http://identita.invalid/token?resource=${encodeURIComponent('https://database.windows.net/')}&api-version=2019-08-01`);
  assert.equal(chiamate[0][1], 'segreto-finto');
  assert.equal(chiamate[0][2], true, 'la richiesta del token ha un limite di tempo');
});

// Correzione della rilettura (0.67.0): un evento «error» sulla connessione senza ascoltatore
// fa cadere il processo della funzione. Il finto Connection emette «error» come tedious.
function clientConErrore({ quando }) {
  class Connection {
    constructor() { this.eventi = {}; }
    on(n, f) { this.eventi[n] = f; }
    connect() {
      if (quando === 'prima') this.eventi.error(new Error('Socket closed: ECONNRESET'));
      else this.eventi.connect(null);
    }
    execSql(r) { setImmediate(() => this.eventi.error(new Error('Socket closed durante la richiesta'))); this.richiesta = r; }
    close() {}
  }
  class Request { constructor(t, fine) { this.fine = fine; } addParameter() {} on() {} }
  return { Connection, Request, TYPES: { NVarChar: 'nvarchar' } };
}

test('dati-sql: «error» della connessione durante la richiesta = «dato non disponibile», senza eccezioni non gestite', async () => {
  for (const quando of ['prima', 'durante']) {
    const interroga = creaAccessoSql({ server: 'x.invalid', database: 'd', token: async () => 't', caricaClient: async () => clientConErrore({ quando }) });
    await assert.rejects(interroga('SELECT 1'), /Socket closed/, quando);
    const registro = [];
    const r = await funzione(creaDatabaseGiri({ interroga }), registro)('stato');
    assert.deepEqual([r.stato, r.corpo.esito], [503, 'dato_non_disponibile'], quando);
    assert.ok(!JSON.stringify(r.corpo).includes('Socket'), quando);
  }
});

test('dati-sql: un «error» dopo la fine della richiesta si registra e non cade', async () => {
  let conn;
  class Connection {
    constructor() { this.eventi = {}; conn = this; }
    on(n, f) { this.eventi[n] = f; }
    connect() { this.eventi.connect(null); }
    execSql(r) { r.fine(null); }
    close() {}
  }
  class Request { constructor(t, fine) { this.fine = fine; } addParameter() {} on() {} }
  const interroga = creaAccessoSql({ server: 'x.invalid', database: 'd', token: async () => 't', caricaClient: async () => ({ Connection, Request, TYPES: {} }) });
  assert.deepEqual((await interroga('SELECT 1')).righe, []);
  const avvisi = []; const originale = console.warn; console.warn = m => avvisi.push(m);
  try { assert.doesNotThrow(() => conn.eventi.error(new Error('chiusa dal server'))); } finally { console.warn = originale; }
  assert.equal(avvisi.length, 1);
  assert.match(avvisi[0], /chiusa dal server/);
});
