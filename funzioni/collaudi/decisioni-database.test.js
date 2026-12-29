// Le Decisioni sul database (0.68.0, passo P2 del piano dei dati). Dati inventati, database
// finto (collaudi/database-decisioni-finto.js) che prende colonne, permessi di UPDATE e
// vincoli dal file SQL vero (funzioni/strumenti/DecisioniDatabase.sql).
//
// PREVISIONE, scritta prima di far girare il collaudo (stesse 7 decisioni della lista finta;
// ora del collaudo 10/12/2026 09:00 UTC):
//   - per Persona Uno, Persona Due, Persona Tre e l'amministratore, `elenco` dal database è
//     IDENTICO a quello dalla lista, salvo `modalita` (database / prova); idem `conta`;
//   - la scadenza della decisione 1 (11/12) esce dal database come «2026-12-11T00:00:00Z»,
//     la stessa forma della lista finta, e il giorno a Roma è 11/12 in tutte e due; la
//     decisione è «in scadenza» in tutte e due (1 su 2 per Persona Uno);
//   - rispondi dal database: un UPDATE solo, sulle sole colonne della risposta più Modified,
//     con la condizione Stato = 'Aperta'; stesso idEvento di nuovo: `gia`, nessun secondo
//     UPDATE; Persona Due dopo: 409 gia_risposta «Persona»; la ritirata: 409 decisione_chiusa;
//   - due quasi insieme: un'altra risposta arriva prima dell'UPDATE → 0 righe toccate →
//     si rilegge → 409 gia_risposta, la risposta di prima resta;
//   - i casi d'errore: configurazione → 502 database_non_configurato; accesso o SELECT
//     negato → 502 lettura_negata; UPDATE negato → 502 scrittura_negata; tabella assente →
//     502 tabella_non_trovata (e `conta` non mostra il modulo, come la lista che non c'è);
//     rete, tempo, client → 503 dato_non_disponibile; nessun testo tecnico nella risposta;
//   - colonna tolta dal database → 502 campi_mancanti con il suo nome;
//   - verifica dal database: 5 aperte, 2 chiuse, 1 senza persona, lista «decisioni.Decisioni»;
//     `scrivi` → 409 solo_gemelle (sul database niente gemella);
//   - DECISIONI_ARCHIVIO assente, vuoto, «lista» o altro = la lista; «database» = il database;
//   - il file SQL: le colonne sono ID, Created, Modified e COLONNE, più Chiave e IdLista; i
//     tipi seguono i tipi di COLONNE; l'UPDATE dell'app sono le 8 colonne scritte dall'app
//     (SCRITTE) più Stato e Modified, 9 in tutto; nessun DELETE né INSERT ai ruoli; le aree
//     solo EXECUTE sulle due procedure e SELECT; stati e vincolo di coerenza dichiarati;
//   - dati-sql: un parametro { tipo, valore } va al client col suo tipo; un tipo fuori
//     elenco si ferma prima di collegarsi; righeToccate arriva dal client.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { creaListeDecisioni, creaDatabaseDecisioni, creaArchivioDecisioni, archivioDecisioniDa, COLONNE, SCRITTE, CAMPI, TABELLA_DECISIONI, rigaDaDatabase } from '../src/liste-decisioni.js';
import { creaAccessoSql, TIPI_AMMESSI } from '../src/dati-sql.js';
import { creaListaDecisioniFinta } from './lista-decisioni-finta.js';
import { creaDatabaseDecisioniFinto, colonneDelFileSql, colonneUpdateDelFileSql, vincoloCoerenzaDelFileSql, statiDelFileSql, FILE_SQL } from './database-decisioni-finto.js';
import { NOTA_MAX, OPZIONE_TESTO_MAX } from '../src/decisioni.js';
import { ambienteDecisioni, OROLOGIO } from './ambiente-decisioni.js';

const SITO = 'https://esempio.sharepoint.invalid/sites/prova';
const uuid = () => crypto.randomUUID();
const daLista = (finta = creaListaDecisioniFinta()) => creaListeDecisioni({ sito: SITO, chiama: finta.chiama, ora: () => OROLOGIO });
const daDatabase = (db = creaDatabaseDecisioniFinto()) => creaDatabaseDecisioni({ interroga: db.interroga });
const updateDi = db => db.stato.richieste.filter(r => r.testo.startsWith('UPDATE'));
const senzaModalita = c => { const { modalita, ...resto } = c; return resto; };

test('dal database escono le stesse decisioni della lista, per ognuno', async () => {
  const l = await ambienteDecisioni(daLista());
  const d = await ambienteDecisioni(daDatabase());
  for (const chi of ['U1', 'U2', 'U3', 'A']) {
    const rl = await l.chiedi(l[chi], 'elenco');
    const rd = await d.chiedi(d[chi], 'elenco');
    assert.equal(rd.stato, 200, JSON.stringify(rd.corpo));
    assert.equal(rd.corpo.modalita, 'database');
    assert.deepEqual(senzaModalita(rd.corpo), senzaModalita(rl.corpo), chi);
    assert.deepEqual((await d.chiedi(d[chi], 'conta')).corpo, (await l.chiedi(l[chi], 'conta')).corpo, `conta ${chi}`);
  }
  const u1 = (await d.chiedi(d.U1, 'elenco')).corpo;
  assert.deepEqual(u1.aperte.map(x => x.id), [1, 2]);
  assert.deepEqual(u1.numeri, { daPrendere: 2, inScadenza: 1, deciseSettimana: 1 });
});

test('Scadenza: stessa forma e stesso giorno a Roma dalla lista e dal database', async () => {
  const GIORNO = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric' });
  const a = await ambienteDecisioni(daLista());
  const b = await ambienteDecisioni(daDatabase());
  const l1 = (await a.chiedi(a.U1, 'elenco')).corpo.aperte.find(x => x.id === 1);
  const d1 = (await b.chiedi(b.U1, 'elenco')).corpo.aperte.find(x => x.id === 1);
  assert.equal(d1.scadenza, '2026-12-11T00:00:00Z');
  assert.equal(d1.scadenza, l1.scadenza);
  assert.equal(GIORNO.format(new Date(d1.scadenza)), '11/12/2026');
  assert.equal(GIORNO.format(new Date(d1.scadenza)), GIORNO.format(new Date(l1.scadenza)));
  // Il client SQL dà la colonna `date` come Date alla mezzanotte UTC: nessuno spostamento.
  assert.equal(rigaDaDatabase({ Scadenza: new Date(Date.UTC(2026, 11, 11)) }).Scadenza, '2026-12-11T00:00:00Z');
  assert.equal(rigaDaDatabase({ Scadenza: null }).Scadenza, null);
  assert.equal(rigaDaDatabase({ Riservata: 1 }).Riservata, true);
  assert.equal(rigaDaDatabase({ Riservata: false }).Riservata, false);
});

test('rispondi dal database: un UPDATE solo, solo le colonne della risposta, la prima chiude', async () => {
  const db = creaDatabaseDecisioniFinto();
  const { chiedi, U1, U2 } = await ambienteDecisioni(daDatabase(db));
  const ev = uuid();
  const ok = await chiedi(U1, 'rispondi', { id: 2, scelta: 2, nota: 'Va bene così.', idEvento: ev });
  assert.equal(ok.stato, 200, JSON.stringify(ok.corpo));
  assert.equal(ok.corpo.decisione.risposta.testo, 'No, lunedì');
  const riga = db.dati.find(x => x.ID === 2);
  assert.deepEqual([riga.Stato, riga.Scelta, riga.RispostoDaId, riga.IdEvento], ['Risposta', 2, 'persona-uno', ev]);
  assert.ok(riga.RispostoIl instanceof Date && riga.RispostoIl.toISOString() === '2026-12-10T09:00:00.000Z');
  const u = updateDi(db);
  assert.equal(u.length, 1);
  assert.match(u[0].testo, / WHERE ID = @ID AND Stato = N'Aperta'$/);
  assert.equal(u[0].parametri.ID.tipo, 'Int');
  assert.equal(u[0].parametri.Scelta.tipo, 'TinyInt');
  assert.equal(u[0].parametri.RispostoIl.tipo, 'DateTime2');
  assert.ok(u[0].parametri.RispostoIl.valore instanceof Date);

  const di = await chiedi(U1, 'rispondi', { id: 2, scelta: 2, nota: 'Va bene così.', idEvento: ev });
  assert.equal(di.corpo.gia, true);
  assert.equal(updateDi(db).length, 1, 'un doppio invio non scrive due volte');
  const altro = await chiedi(U2, 'rispondi', { id: 2, scelta: 1, idEvento: uuid() });
  assert.deepEqual([altro.stato, altro.corpo.esito, altro.corpo.persona], [409, 'gia_risposta', 'Persona']);
  const ritirata = await chiedi(U1, 'rispondi', { id: 5, scelta: 1, idEvento: uuid() });
  assert.deepEqual([ritirata.stato, ritirata.corpo.esito], [409, 'decisione_chiusa']);
  const altroSenzaNota = await chiedi(U1, 'rispondi', { id: 1, scelta: 0, idEvento: uuid() });
  assert.equal(altroSenzaNota.corpo.esito, 'nota_obbligatoria');
  const conNota = await chiedi(U1, 'rispondi', { id: 1, scelta: 0, nota: 'Chiedo un altro preventivo.', idEvento: uuid() });
  assert.equal(conNota.stato, 200, JSON.stringify(conNota.corpo));
  assert.equal(db.dati.find(x => x.ID === 1).Risposta, 'Altro');
});

test('due quasi insieme: 0 righe toccate, si rilegge, 409 gia_risposta', async () => {
  const db = creaDatabaseDecisioniFinto();
  db.stato.primaDellUpdate = dati => Object.assign(dati.find(x => x.ID === 2), {
    Stato: 'Risposta', Risposta: 'Sì, domani', Scelta: 1, RispostoDa: 'Persona Uno', RispostoDaId: 'persona-uno',
    RispostoIl: new Date('2026-12-10T08:59:00Z'), IdEvento: uuid(),
  });
  const { chiedi, U2 } = await ambienteDecisioni(daDatabase(db));
  const r = await chiedi(U2, 'rispondi', { id: 2, scelta: 2, idEvento: uuid() });
  assert.deepEqual([r.stato, r.corpo.esito], [409, 'gia_risposta'], JSON.stringify(r.corpo));
  assert.equal(db.dati.find(x => x.ID === 2).Risposta, 'Sì, domani');
});

test('database: un esito per caso, nessun testo tecnico nella risposta', async () => {
  const conErrore = (messaggio, campi = {}) => Object.assign(new Error(messaggio), campi);
  const lettura = [
    ['configurazione mancante', null, 502, 'database_non_configurato'],
    ['accesso rifiutato', conErrore("Login failed for user '<token-identified principal>'.", { code: 'ELOGIN' }), 502, 'lettura_negata'],
    ['SELECT negato', conErrore('The SELECT permission was denied on the object', { number: 229 }), 502, 'lettura_negata'],
    ['tabella assente', conErrore("Invalid object name 'decisioni.Decisioni'.", { number: 208 }), 502, 'tabella_non_trovata'],
    ['rete chiusa', conErrore('Failed to connect to x.invalid:1433 - getaddrinfo ENOTFOUND', { code: 'ESOCKET' }), 503, 'dato_non_disponibile'],
    ['tempo scaduto', conErrore('Failed to connect to x.invalid:1433 in 15000ms', { code: 'ETIMEOUT' }), 503, 'dato_non_disponibile'],
  ];
  for (const [nome, guasto, stato, esito] of lettura) {
    const liste = guasto ? daDatabase(creaDatabaseDecisioniFinto({ guasto })) : creaDatabaseDecisioni({ interroga: creaAccessoSql({ server: '', database: '' }) });
    const { chiedi, U1, registro } = await ambienteDecisioni(liste);
    const r = await chiedi(U1, 'elenco');
    assert.deepEqual([r.stato, r.corpo.esito], [stato, esito], nome);
    assert.ok(!/Login failed|permission|Invalid object|ENOTFOUND|15000ms|non impostati/.test(JSON.stringify(r.corpo)), nome);
    assert.ok(registro.length >= 1, `${nome}: il caso va nel registro della funzione`);
  }
  const senzaClient = creaDatabaseDecisioni({ interroga: creaAccessoSql({ server: 'x.invalid', database: 'd', token: async () => 't', caricaClient: async () => { throw new Error('Cannot find package tedious'); } }) });
  const a = await ambienteDecisioni(senzaClient);
  const sc = await a.chiedi(a.U1, 'elenco');
  assert.deepEqual([sc.stato, sc.corpo.esito], [503, 'dato_non_disponibile']);

  // La scrittura negata: legge, poi l'UPDATE è rifiutato.
  const negata = creaDatabaseDecisioniFinto({ guastoScrittura: conErrore("The UPDATE permission was denied on the object 'Decisioni'", { number: 229 }) });
  const w = await ambienteDecisioni(daDatabase(negata));
  const s = await w.chiedi(w.U1, 'rispondi', { id: 2, scelta: 1, idEvento: uuid() });
  assert.deepEqual([s.stato, s.corpo.esito], [502, 'scrittura_negata']);

  // La tabella che non c'è: il modulo non si vede, come per la lista che non c'è.
  const assente = await ambienteDecisioni(daDatabase(creaDatabaseDecisioniFinto({ guasto: conErrore("Invalid object name 'decisioni.Decisioni'.", { number: 208 }) })));
  assert.deepEqual((await assente.chiedi(assente.U1, 'conta')).corpo, { esito: 'ok', daPrendere: 0, vede: false, lista: false });
});

// Dal 17/12, rilievi del revisore: la scrittura che il database rifiuta per il dato non è
// «riprova»; un ID fuori dalla misura di `int` è una decisione che non c'è, come per la lista.
test('database: scrittura rifiutata per il dato → 502 scrittura_rifiutata; ID fuori misura → 404', async () => {
  const conErrore = (messaggio, campi = {}) => Object.assign(new Error(messaggio), campi);
  for (const numero of [2628, 8152, 547, 2601, 2627, 515]) {
    const db = creaDatabaseDecisioniFinto({ guastoScrittura: conErrore('rifiuto del dato', { number: numero }) });
    const w = await ambienteDecisioni(daDatabase(db));
    const s = await w.chiedi(w.U1, 'rispondi', { id: 2, scelta: 1, idEvento: uuid() });
    assert.deepEqual([s.stato, s.corpo.esito], [502, 'scrittura_rifiutata'], `numero ${numero}`);
    assert.ok(!/rifiuto del dato/.test(JSON.stringify(s.corpo)));
  }
  // Lo stesso numero in LETTURA non è un rifiuto della scrittura: resta il caso passeggero.
  const lettura = await ambienteDecisioni(daDatabase(creaDatabaseDecisioniFinto({ guasto: conErrore('x', { number: 547 }) })));
  assert.equal((await lettura.chiedi(lettura.U1, 'elenco')).corpo.esito, 'dato_non_disponibile');
  // Il finto stesso rifiuta un testo più lungo della colonna (2628), come il database.
  const db = creaDatabaseDecisioniFinto();
  await assert.rejects(db.interroga("UPDATE decisioni.Decisioni SET Nota = @Nota WHERE ID = @ID AND Stato = N'Aperta'", { Nota: 'x'.repeat(1001), ID: { tipo: 'Int', valore: 2 } }), e => e.number === 2628);
  // ID oltre 2^31-1: nessuna query, 404 come la lista.
  const grande = creaDatabaseDecisioniFinto();
  const g = await ambienteDecisioni(daDatabase(grande));
  const r = await g.chiedi(g.U1, 'rispondi', { id: 2147483648, scelta: 1, idEvento: uuid() });
  assert.deepEqual([r.stato, r.corpo.esito], [404, 'decisione_non_trovata']);
  assert.equal(grande.stato.richieste.filter(x => /WHERE ID = @ID/.test(x.testo)).length, 0);
});

test('il vincolo di coerenza del finto è quello del file: tre alternative, IdEvento obbligatorio con la risposta', async () => {
  const sql = fs.readFileSync(FILE_SQL, 'utf8');
  const v = vincoloCoerenzaDelFileSql(sql);
  assert.equal(v.length, 3);
  assert.deepEqual(statiDelFileSql(sql), ['Aperta', 'Risposta', 'Ritirata']);
  // Una risposta completa salvo IdEvento non entra: lo dice il file, e il finto lo legge da lì.
  const db = creaDatabaseDecisioniFinto();
  const set = "UPDATE decisioni.Decisioni SET Stato = @Stato, Risposta = @Risposta, Scelta = @Scelta, RispostoDaId = @RispostoDaId, RispostoIl = @RispostoIl, IdEvento = @IdEvento WHERE ID = @ID AND Stato = N'Aperta'";
  const p = { Stato: 'Risposta', Risposta: 'Sì', Scelta: { tipo: 'TinyInt', valore: 1 }, RispostoDaId: 'persona-uno', RispostoIl: { tipo: 'DateTime2', valore: new Date() }, ID: { tipo: 'Int', valore: 2 } };
  await assert.rejects(db.interroga(set, { ...p, IdEvento: null }), e => e.number === 547);
  assert.equal((await db.interroga(set, { ...p, IdEvento: uuid() })).righeToccate, 1);
  // Una condizione che il finto non sa leggere lo ferma, invece di passare in silenzio.
  assert.throws(() => vincoloCoerenzaDelFileSql(sql.replace('AND IdEvento IS NOT NULL', 'AND LEN(IdEvento) = 36')), /non sa leggere/);
});

test('le lunghezze: ciò che scrivono l\'app e le aree ci sta nelle colonne del file SQL', () => {
  const sql = fs.readFileSync(FILE_SQL, 'utf8');
  const lung = Object.fromEntries(colonneDelFileSql(sql).map(c => [c.nome, /^nvarchar\((\d+)\)$/.exec(c.tipo)]).filter(([, m]) => m).map(([n, m]) => [n, Number(m[1])]));
  // Lato app: il testo di un'opzione va in Risposta, la nota in Nota, l'idEvento (uuid) in IdEvento.
  assert.ok(lung.Risposta >= OPZIONE_TESTO_MAX, `Risposta ${lung.Risposta} < ${OPZIONE_TESTO_MAX}`);
  assert.ok(lung.Nota >= NOTA_MAX, `Nota ${lung.Nota} < ${NOTA_MAX}`);
  assert.ok(lung.IdEvento >= 36);
  // Lato aree: $script:LunghezzeMassime di Decisioni.psm1 = le lunghezze delle colonne.
  const psm = fs.readFileSync(new URL('../../strumenti/decisioni/Decisioni.psm1', import.meta.url), 'utf8');
  const blocco = psm.slice(psm.indexOf('$script:LunghezzeMassime = [ordered]@{'), psm.indexOf('\n}', psm.indexOf('$script:LunghezzeMassime = [ordered]@{')));
  const daPs = Object.fromEntries([...blocco.matchAll(/(\w+) = (\d+)/g)].map(m => [m[1], Number(m[2])]));
  assert.equal(Object.keys(daPs).length, 9);
  for (const [n, l] of Object.entries(daPs)) assert.equal(l, lung[n], n);
  // Le procedure ricevono i testi come nvarchar(max): un parametro più corto troncherebbe senza dirlo.
  for (const nome of ['ScriviDecisione', 'RitiraDecisione']) {
    const i = sql.indexOf(`CREATE OR ALTER PROCEDURE decisioni.${nome}`);
    const intestazione = sql.slice(i, sql.indexOf('\nAS\n', i));
    assert.ok(!/nvarchar\(\d+\)/.test(intestazione), `${nome}: ${intestazione}`);
  }
});

test('database: le colonne si rileggono ogni 10 minuti, non a ogni richiesta', async () => {
  let adesso = Date.parse('2026-12-10T09:00:00Z');
  const db = creaDatabaseDecisioniFinto();
  const liste = creaDatabaseDecisioni({ interroga: db.interroga, ora: () => adesso });
  const colonne = () => db.stato.richieste.filter(x => /INFORMATION_SCHEMA/.test(x.testo)).length;
  await liste.aperte(); await liste.chiuse(); await liste.una(2);
  assert.equal(colonne(), 1);
  adesso += 10 * 60 * 1000 + 1;
  await liste.aperte();
  assert.equal(colonne(), 2);
});

test('colonna tolta dalla tabella: 502 campi_mancanti che la nomina', async () => {
  const { chiedi, U1 } = await ambienteDecisioni(daDatabase(creaDatabaseDecisioniFinto({ senzaColonna: 'ChiDecide' })));
  const r = await chiedi(U1, 'elenco');
  assert.deepEqual([r.stato, r.corpo.esito, r.corpo.campi], [502, 'campi_mancanti', ['ChiDecide']]);
});

test('verifica dal database: numeri, nome della tabella, niente gemella', async () => {
  const { chiedi, A } = await ambienteDecisioni(daDatabase());
  const v = await chiedi(A, 'verifica');
  assert.equal(v.stato, 200, JSON.stringify(v.corpo));
  assert.deepEqual([v.corpo.aperte, v.corpo.chiuse, v.corpo.senzaPersona, v.corpo.lista, v.corpo.modalita], [5, 2, 1, TABELLA_DECISIONI, 'database']);
  const w = await chiedi(A, 'verifica', { scrivi: true });
  assert.deepEqual([w.stato, w.corpo.esito], [409, 'solo_gemelle']);
});

test('DECISIONI_ARCHIVIO: assente, vuoto, «lista» o altro = la lista; «database» = il database', () => {
  for (const v of [undefined, '', 'lista', 'Lista', 'esercizio', 'qualunque']) assert.equal(archivioDecisioniDa(v), 'lista', String(v));
  for (const v of ['database', ' DATABASE ']) assert.equal(archivioDecisioniDa(v), 'database', String(v));
  const scelte = [];
  const arch = a => creaArchivioDecisioni({ archivio: a, lista: () => { scelte.push('lista'); return { n: 'l' }; }, database: () => { scelte.push('database'); return { n: 'd' }; } });
  assert.equal(arch(undefined).n, 'l');
  assert.equal(arch('database').n, 'd');
  assert.deepEqual(scelte, ['lista', 'database'], 'si costruisce un archivio solo: una casa sola');
});

// Il collaudo che confronta le colonne del file SQL con COLONNE (richiesto nel riscontro di A0,
// nasce nello stesso commit del file SQL).
const TIPI_SQL = {
  chiave: /^nvarchar\(255\)$/, testo: /^nvarchar\(\d+\)$/, nota: /^nvarchar\(\d+\)$/, numero: /^(tinyint|int)$/,
  data: /^date$/, dataora: /^datetime2\(\d\)$/, sino: /^bit$/, scelta: /^nvarchar\(\d+\)$/,
};
test('il file SQL: colonne, tipi, permessi minimi, vincoli', () => {
  const testo = fs.readFileSync(FILE_SQL, 'utf8');
  assert.ok(/^[\x00-\x7F]*$/.test(testo), 'il file SQL è solo ASCII');
  const colonne = colonneDelFileSql(testo);
  assert.deepEqual(colonne.map(c => c.nome).sort(), [...CAMPI, 'Chiave', 'IdLista'].sort());
  for (const c of COLONNE) {
    const t = colonne.find(x => x.nome === c.nome).tipo;
    assert.match(t, TIPI_SQL[c.tipo], `${c.nome}: ${c.tipo} → ${t}`);
  }
  assert.match(colonne.find(x => x.nome === 'Created').tipo, /^datetime2/);
  assert.match(colonne.find(x => x.nome === 'Modified').tipo, /^datetime2/);
  // L'UPDATE dell'app: le colonne che l'app scrive, più Stato e Modified, e niente altro.
  assert.deepEqual(colonneUpdateDelFileSql(testo).sort(), [...SCRITTE, 'Stato', 'Modified'].sort());
  assert.equal(colonneUpdateDelFileSql(testo).length, 9);
  // Permessi: nessun DELETE, nessun INSERT, nessun ruolo largo.
  const grant = [...testo.matchAll(/^GRANT .*$/gm)].map(m => m[0]);
  assert.equal(grant.length, 5);
  for (const g of grant) assert.ok(!/DELETE|INSERT|ALTER|CONTROL|db_owner|SCHEMA::/i.test(g), g);
  assert.deepEqual(grant.filter(g => / TO decisioni_aree;$/.test(g)), [
    'GRANT SELECT ON decisioni.Decisioni TO decisioni_aree;',
    'GRANT EXECUTE ON decisioni.ScriviDecisione TO decisioni_aree;',
    'GRANT EXECUTE ON decisioni.RitiraDecisione TO decisioni_aree;',
  ]);
  assert.ok(!/\bDELETE\b/i.test(testo.replace(/^--.*$/gm, '')), 'nessun DELETE nel file');
  // Stati e coerenza.
  assert.match(testo, /CHECK \(Stato IN \(N'Aperta', N'Risposta', N'Ritirata'\)\)/);
  assert.match(testo, /CONSTRAINT CK_Decisioni_Risposta CHECK/);
  assert.match(testo, /CREATE UNIQUE INDEX UX_Decisioni_IdEvento ON decisioni\.Decisioni \(IdEvento\) WHERE IdEvento IS NOT NULL/);
  assert.match(testo, /CONSTRAINT DF_Decisioni_Created DEFAULT \(SYSUTCDATETIME\(\)\)/);
  // Le procedure: la scrittura delle aree mette Stato Aperta, il ritiro tocca solo le aperte.
  assert.match(testo, /VALUES \([^;]*N'Aperta', @ScrittaDa\);/);
  assert.match(testo, /WHERE ID = @ID AND Area = @Area AND Stato = N'Aperta';/);
  // Niente nomi di identità nel repository: i membri stanno in un file a parte, fuori.
  assert.ok(!/ADD MEMBER|CREATE USER/i.test(testo));
});

test('il database finto rifiuta un UPDATE fuori dalle colonne permesse e una risposta a metà', async () => {
  const db = creaDatabaseDecisioniFinto();
  await assert.rejects(db.interroga("UPDATE decisioni.Decisioni SET Title = @Title WHERE ID = @ID AND Stato = N'Aperta'", { Title: 'x', ID: { tipo: 'Int', valore: 2 } }), e => e.number === 230);
  await assert.rejects(db.interroga("UPDATE decisioni.Decisioni SET Stato = @Stato WHERE ID = @ID AND Stato = N'Aperta'", { Stato: 'Risposta', ID: { tipo: 'Int', valore: 2 } }), e => e.number === 547);
  assert.equal(db.stato.update, 0);
});

test('i parametri della procedura delle aree: gli stessi nel file SQL e in Decisioni.psm1', () => {
  const sql = fs.readFileSync(FILE_SQL, 'utf8');
  const proc = sql.slice(sql.indexOf('CREATE OR ALTER PROCEDURE decisioni.ScriviDecisione'), sql.indexOf('\nAS\n', sql.indexOf('CREATE OR ALTER PROCEDURE decisioni.ScriviDecisione')));
  const daSql = [...proc.matchAll(/@([A-Za-z]+) (\w+)/g)].map(m => [m[1], m[2].toLowerCase()]);
  const psm = fs.readFileSync(new URL('../../strumenti/decisioni/Decisioni.psm1', import.meta.url), 'utf8');
  const blocco = psm.slice(psm.indexOf('$script:ParametriScrivi = [ordered]@{'), psm.indexOf('\n}', psm.indexOf('$script:ParametriScrivi = [ordered]@{')));
  const daPs = [...blocco.matchAll(/(\w+) = '(\w+)'/g)].map(m => [m[1], m[2].toLowerCase()]);
  assert.equal(daSql.length, 13);
  assert.deepEqual(daPs, daSql);
  // Ogni parametro è una colonna della tabella.
  const colonne = colonneDelFileSql(sql).map(c => c.nome);
  for (const [n] of daSql) assert.ok(colonne.includes(n), n);
});

const pwsh = spawnSync('pwsh', ['-NoProfile', '-Command', '1'], { encoding: 'utf8' });
test('PowerShell delle aree: token col certificato finto, parametri, -Archivio obbligatorio', { skip: pwsh.error || pwsh.status !== 0 ? 'pwsh non disponibile' : false }, () => {
  const script = fileURLToPath(new URL('../../strumenti/decisioni/CollaudoDecisioniDatabase.ps1', import.meta.url));
  const r = spawnSync('pwsh', ['-NoProfile', '-File', script], { encoding: 'utf8', timeout: 120000 });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.equal((r.stdout.match(/^OK /gm) || []).length, 19, r.stdout);
  assert.equal((r.stdout.match(/^NO /gm) || []).length, 0, r.stdout);
});

test('dati-sql: parametri col tipo, tipo fuori elenco fermato prima, righe toccate dal client', async () => {
  assert.deepEqual(TIPI_AMMESSI, ['NVarChar', 'Int', 'TinyInt', 'Bit', 'Date', 'DateTime2', 'VarBinary']);
  const visto = { collegato: false };
  class Connection {
    constructor() { this.eventi = {}; }
    on(n, f) { this.eventi[n] = f; }
    connect() { visto.collegato = true; this.eventi.connect(null); }
    execSql(r) { visto.richiesta = r; r.fine(null, 1); }
    close() {}
  }
  class Request {
    constructor(t, fine) { this.fine = fine; this.parametri = {}; }
    addParameter(n, t, v) { this.parametri[n] = [t, v]; }
    on() {}
  }
  const TYPES = { NVarChar: 'nvarchar', Int: 'int', TinyInt: 'tinyint', Bit: 'bit', Date: 'date', DateTime2: 'datetime2' };
  const interroga = creaAccessoSql({ server: 'x.invalid', database: 'd', token: async () => 't', caricaClient: async () => ({ Connection, Request, TYPES }) });
  const quando = new Date('2026-12-10T09:00:00Z');
  const r = await interroga('UPDATE X SET A = @A WHERE ID = @ID', { ID: { tipo: 'Int', valore: 7 }, A: 'testo', Q: { tipo: 'DateTime2', valore: quando }, N: { tipo: 'NVarChar', valore: undefined } });
  assert.equal(r.righeToccate, 1);
  assert.deepEqual(visto.richiesta.parametri, { ID: ['int', 7], A: ['nvarchar', 'testo'], Q: ['datetime2', quando], N: ['nvarchar', null] });
  visto.collegato = false;
  await assert.rejects(interroga('SELECT 1', { X: { tipo: 'Xml', valore: 1 } }), /tipo di parametro non ammesso/);
  assert.equal(visto.collegato, false, 'un tipo fuori elenco non apre nemmeno la connessione');
});
