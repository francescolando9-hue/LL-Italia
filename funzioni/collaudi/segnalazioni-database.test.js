// Le segnalazioni sul database, senza un database: l'interruttore, la posizione
// «fermo» e ogni chiamata dell'app confrontata col file SQL (procedure, parametri,
// permessi). Le regole sulle procedure vere le prova, dove c'è LocalDB,
// funzioni/strumenti/CollaudoSegnalazioniDatabase.mjs. Dati inventati.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { riceviPasso, leggi, ESITO_FERMO } from '../src/regole.js';
import { creaMemoria } from '../src/memoria.js';
import { creaArchivioSegnalazioni, posizioneDa } from '../src/archivio-segnalazioni.js';
import { creaDatabaseSegnalazioni, cifreItaliane, istanteDi } from '../src/segnalazioni-database.js';
import { TIPI_AMMESSI } from '../src/dati-sql.js';
import { colonneScritte } from '../strumenti/colonne-scritte.mjs';
import { RIFIUTI_DEFINITIVI, RIFIUTI_IDENTITA } from './rifiuti-del-telefono.js';

const SQL = readFileSync(new URL('../strumenti/SegnalazioniDatabase.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const PASSAGGIO = readFileSync(new URL('../strumenti/SegnalazioniPassaggio.psm1', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const TOKEN = 'token-di-prova-lungo-abbastanza';
const JPEG = Buffer.from([0xFF, 0xD8, 0xFF, 0xD9]).toString('base64');
const S = 'aaaaaaaa-0000-4000-8000-000000000001';
let n = 0;
const id = () => `bbbbbbbb-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const identita = {
  async perInvio(d) { return { contesto: { firma: d.operatore, moduli: ['segnalazioni', 'foto'], ruoli: ['apre', 'coordina'], supervisiona: [] } }; },
  async segnaSenzaRegistrazione() {},
  async destinatariSegnalazioni() { return ['Persona Due']; },
};
const passo = c => ({
  token: TOKEN, azione: 'apertura', idClient: id(), idSegnalazione: S, operatore: 'Persona Uno', passaA: 'Persona Due', testo: 'prova', titolo: 'Prova',
  commessa: 'MAR', ambito: 'Alloggio', piano: 'P1', unita: '1A', parteComune: '', dataIntervento: '2026-12-01T10:20:30+01:00', idDispositivo: 'd', versioneApp: 'v', foto: [], ...c,
});
const opzioni = { token: TOKEN, identita, registra() {} };

test('interruttore: assente o vuoto = lista; un valore sbagliato non è nessuna posizione, e lo dice', () => {
  const note = [];
  const registra = (p, e) => note.push(`${p} ${e.message}`);
  assert.deepEqual([undefined, null, '', ' ', 'lista', ' Lista '].map(v => posizioneDa(v, registra)), Array(6).fill('lista'));
  assert.deepEqual(['fermo', 'fermo-database', 'database', ' DATABASE '].map(v => posizioneDa(v, registra)), ['fermo', 'fermo-database', 'database', 'database']);
  assert.equal(note.length, 0);
  assert.equal(posizioneDa('databse', registra), 'sconosciuta');
  assert.equal(posizioneDa('sconosciuta', registra), 'sconosciuta');
  assert.equal(note.length, 2);
});

test('lista: è lo stesso archivio di prima, e il database non si apre', () => {
  const lista = creaMemoria();
  const database = () => { throw new Error('non si doveva aprire'); };
  assert.equal(creaArchivioSegnalazioni({ posizione: 'lista', lista: () => lista, database }), lista);
  assert.equal(creaArchivioSegnalazioni({ posizione: 'fermo', lista: () => lista, database }).fermo, true);
  assert.equal(lista.fermo, undefined, 'fermo non sporca l\'archivio della lista');
});

test('database: le raccolte di foto e bolle restano su SharePoint, il resto no', () => {
  const lista = creaMemoria();
  const a = creaArchivioSegnalazioni({ posizione: 'database', lista: () => lista, database: () => creaDatabaseSegnalazioni({ interroga: async () => ({ righe: [] }) }) });
  for (const nome of ['storicoInvii', 'fotoCantiere', 'fileFotoCantiere', 'scaricaFile']) assert.equal(a[nome], lista[nome], nome);
  for (const nome of ['creaSegnalazione', 'aggiornaSegnalazione', 'creaIntervento', 'aggiungiFoto', 'creaTask', 'collegaTask']) assert.equal(a[nome], undefined, `${nome} non deve arrivare alla lista`);
});

// I sei invii che un telefono può fare: da fermi nessuno passa.
const INVII = () => [{ azione: 'passaggio' }, { azione: 'chiusura' }, { idSegnalazione: id() }, { azione: 'foto', idPasso: id(), foto: [{ nome: id(), contenutoBase64: JPEG }] },
  { azione: 'todo', idPasso: id(), assegnatario: 'segreteria@llitalia.com' }, { azione: 'scadenza' }];
const FERMO = { stato: 503, corpo: { esito: 'archivio_fermo' } };
// Il database dopo il passaggio: la segnalazione è chiusa, nella lista è rimasta aperta.
const CHIUSA = () => finto(nome => ({
  CercaSegnalazione: [{ ...RIGA, Stato: 'Chiusa' }], Elenco: [{ ...RIGA, Stato: 'Chiusa' }], NomiFoto: [{ NomeFile: 'aaaaaaaa-1.jpg' }], LeggiFoto: [{ Contenuto: Buffer.from(JPEG, 'base64') }],
  Storia: [1, 2].map(k => ({ ID: k, IdClient: `pppppppp-${k}`, Azione: k === 1 ? 'apertura' : 'chiusura', DataIntervento: new Date('2026-12-01T09:20:30Z') })),
}[nome] || []));
const TASK_INTERI = () => ({ async cercaTask() { return null; }, async registraTask() { return { ID: 9, nuova: true }; }, async aggiornaScadenza() {}, async taskDellaSegnalazione() { return []; } });
async function listaVecchia() {
  const lista = creaMemoria();
  await riceviPasso(passo(), lista, opzioni);
  return lista;
}

for (const [nome, posizione, task] of [['fermo-database', 'fermo-database', null], ['database senza i task', 'database', null],
  ['database con tre pezzi dei task su quattro', 'database', { ...TASK_INTERI(), aggiornaScadenza: undefined }]]) {
  test(`${nome}: niente si scrive, e si legge dal database`, async () => {
    const lista = await listaVecchia();
    const prima = JSON.stringify([[...lista.segnalazioni], lista.interventi]);
    const f = CHIUSA();
    const note = [];
    const apri = () => creaArchivioSegnalazioni({ posizione, lista: () => lista, database: () => creaDatabaseSegnalazioni({ interroga: f.interroga, task }), registra: (p, e) => note.push(`${p} ${e.message}`) });
    for (const c of INVII()) assert.deepEqual(await riceviPasso(passo(c), apri(), opzioni), FERMO, JSON.stringify(c));
    assert.equal(f.chiamate.length, 0, 'nessuna procedura');
    assert.equal(note.length, posizione === 'database' ? 6 : 0, 'una riga di registro a richiesta, solo se i task mancano');
    assert.equal(JSON.stringify([[...lista.segnalazioni], lista.interventi]), prima, 'la lista non si tocca');
    const elenco = (await leggi({ token: TOKEN }, apri(), opzioni)).corpo.segnalazioni;
    assert.deepEqual(elenco.map(s => s.stato), ['Chiusa'], 'lo stato del database, non quello vecchio della lista');
    assert.equal((await leggi({ token: TOKEN, idSegnalazione: S }, apri(), opzioni)).corpo.interventi.length, 2);
    assert.deepEqual((await leggi({ token: TOKEN, foto: 'segnalazione', idSegnalazione: S }, apri(), opzioni)).corpo.nomi, ['aaaaaaaa-1.jpg']);
    for (const r of ['storicoInvii', 'fotoCantiere', 'fileFotoCantiere', 'scaricaFile']) assert.equal(apri()[r], lista[r], r);
  });
}

test('database con tutti i task: si scrive, e il registro tace', async () => {
  const note = [];
  const f = finto(nome => ({ CercaSegnalazione: [RIGA], RegistraPasso: [{ Esito: 'ok', ID: 7, NumeroFoto: 2 }] }[nome] || []));
  const a = creaArchivioSegnalazioni({ posizione: 'database', lista: creaMemoria, database: () => creaDatabaseSegnalazioni({ interroga: f.interroga, task: TASK_INTERI() }), registra: p => note.push(p) });
  assert.equal((await riceviPasso(passo({ azione: 'passaggio' }), a, opzioni)).stato, 200);
  assert.equal(note.length, 0);
});

test('valore sconosciuto: né scritture né letture delle segnalazioni; il resto va', async () => {
  const lista = await listaVecchia();
  const a = creaArchivioSegnalazioni({ posizione: posizioneDa('databse'), lista: () => lista, database: () => { throw new Error('non si doveva aprire'); } });
  for (const c of INVII()) assert.deepEqual(await riceviPasso(passo(c), a, opzioni), FERMO, JSON.stringify(c));
  for (const c of [{}, { idSegnalazione: S }, { foto: 'segnalazione', idSegnalazione: S }, { foto: 'segnalazione', idSegnalazione: S, nome: 'aaaaaaaa-1.jpg', formato: 'intera' }]) {
    assert.deepEqual(await leggi({ token: TOKEN, ...c }, a, opzioni), FERMO, JSON.stringify(c));
  }
  for (const c of [{ storico: 'foto', idDispositivo: 'dispositivo-1' }, { foto: 'cantiere', commessa: 'MAR' }, { destinatari: true }]) assert.equal((await leggi({ token: TOKEN, ...c }, a, opzioni)).stato, 200, JSON.stringify(c));
  assert.equal((await leggi({ token: 'altro' }, a, opzioni)).stato, 401);
});

test('fermo: passo, foto, to do e scadenza → 503, niente scritto; le letture vanno, foto comprese', async () => {
  const lista = await listaVecchia();
  const conFoto = passo({ azione: 'foto', idPasso: id(), foto: [{ nome: id(), contenutoBase64: JPEG }] });
  await riceviPasso(conFoto, lista, opzioni);
  const prima = JSON.stringify([[...lista.segnalazioni], lista.interventi]);
  const a = creaArchivioSegnalazioni({ posizione: 'fermo', lista: () => lista });
  let firme = 0;
  const conta = { ...identita, async perInvio(d) { firme += 1; return identita.perInvio(d); } };
  for (const c of INVII()) assert.deepEqual(await riceviPasso(passo(c), a, { ...opzioni, identita: conta }), FERMO, JSON.stringify(c));
  assert.equal(firme, 0, 'la firma del dispositivo non si consuma');
  assert.equal(JSON.stringify([[...lista.segnalazioni], lista.interventi]), prima);
  assert.equal((await riceviPasso(passo({ token: 'altro' }), a, opzioni)).stato, 401);
  assert.equal((await leggi({ token: TOKEN }, a, opzioni)).corpo.segnalazioni.length, 1);
  assert.equal((await leggi({ token: TOKEN, idSegnalazione: S }, a, opzioni)).corpo.interventi.length, 2);
  const nome = `${conFoto.foto[0].nome}.jpg`;
  assert.deepEqual((await leggi({ token: TOKEN, foto: 'segnalazione', idSegnalazione: S }, a, opzioni)).corpo.nomi, [nome]);
  const intera = await leggi({ token: TOKEN, foto: 'segnalazione', idSegnalazione: S, nome, formato: 'intera' }, a, opzioni);
  assert.equal(intera.stato, 200);
  assert.equal(Buffer.from(intera.binario).toString('base64'), JPEG, 'la foto intera, gli stessi byte');
});

test('ogni colonna che le funzioni scrivono è nota alla copia, al ritorno e alle tabelle', async () => {
  const scritte = await colonneScritte();
  assert.deepEqual([scritte.segnalazioni.length, scritte.interventi.length], [22, 12]);
  const copia = nome => [...PASSAGGIO.split(`$script:${nome} = [ordered]@{`)[1].split('\n}')[0].matchAll(/(\w+) = '/g)].map(m => m[1]);
  const tabella = nome => [...SQL.split(`CREATE TABLE segnalazioni.${nome} (`)[1].split('\n);')[0].matchAll(/^ {4}(\w+) /gm)].map(m => m[1]);
  assert.deepEqual(scritte.segnalazioni.filter(c => !copia('ColonneSegnalazioni').includes(c)), [], 'Segnalazioni, copia');
  assert.deepEqual(scritte.interventi.filter(c => !copia('ColonneInterventi').includes(c)), [], 'SegnalazioniInterventi, copia');
  assert.deepEqual(scritte.segnalazioni.filter(c => !tabella('Segnalazioni').includes(c)), [], 'Segnalazioni, tabella');
  assert.deepEqual(scritte.interventi.filter(c => !tabella('Interventi').includes(c)), [], 'Interventi, tabella');
});

test('fermo: l\'esito non è fra quelli che il telefono prende per definitivi', () => {
  assert.ok(RIFIUTI_DEFINITIVI.length >= 10 && RIFIUTI_DEFINITIVI.includes('segnalazione_tolta'), 'elenco letto da invio.js');
  assert.ok(![...RIFIUTI_DEFINITIVI, ...RIFIUTI_IDENTITA, 'segnalazione_sconosciuta', 'gia_presente', 'ok'].includes(ESITO_FERMO));
});

// --- Ogni chiamata dell'app contro il file SQL ----------------------------------------
const procedure = Object.fromEntries([...SQL.matchAll(/CREATE OR ALTER PROCEDURE segnalazioni\.(\w+)([\s\S]*?)\nAS\n/g)]
  .map(([, nome, firma]) => [nome, [...firma.matchAll(/@(\w+) [a-z]/g)].map(m => m[1])]));
const dellApp = [...SQL.matchAll(/GRANT EXECUTE ON segnalazioni\.(\w+) TO segnalazioni_app;/g)].map(m => m[1]).sort();

function finto(rispondi = () => []) {
  const chiamate = [];
  const interroga = async (testo, parametri) => {
    const nome = (/^EXEC segnalazioni\.(\w+)(.*)$/.exec(testo) || [])[1];
    assert.ok(nome, `solo procedure: ${testo}`);
    assert.ok(dellApp.includes(nome), `${nome} non è concessa all'app`);
    for (const [k, v] of Object.entries(parametri)) {
      assert.ok(procedure[nome].includes(k), `${nome}: @${k} non c'è nel file SQL`);
      assert.ok(testo.includes(`@${k} = @${k}`), `${nome}: @${k} non passa`);
      assert.ok(TIPI_AMMESSI.includes(v.tipo), `${nome}: @${k} senza tipo ammesso`);
    }
    chiamate.push({ nome, parametri });
    return { righe: rispondi(nome, parametri) };
  };
  return { chiamate, interroga };
}
const RIGA = {
  ID: 7, IdSegnalazione: S, IdClient: id(), Commessa: 'MAR', Stato: 'Aperta', NumeroFoto: 2, ApertaIl: new Date('2026-10-24T07:15:30Z'), UltimoIntervento: new Date('2026-12-01T09:20:30Z'),
  ChiusaIl: null, DataPrevista: new Date('2026-12-14T00:00:00Z'), Modified: new Date(),
};

test('ogni chiamata dell\'app è una procedura del file SQL, coi suoi parametri', async () => {
  const f = finto(nome => ({ CercaSegnalazione: [RIGA], Elenco: [RIGA], RegistraPasso: [{ Esito: 'ok', ID: 7, NumeroFoto: 3 }], RegistraFoto: [{ Esito: 'ok', ID: 7, NumeroFoto: 3 }],
    NomiFoto: [{ NomeFile: 'aaaaaaaa-1.jpg' }], LeggiFoto: [{ Contenuto: Buffer.from(JPEG, 'base64') }], Storia: [] }[nome] || []));
  const a = creaDatabaseSegnalazioni({ interroga: f.interroga });
  const tre = [1, 2, 3].map(i => ({ nome: `aaaaaaaa-${i}`, contenutoBase64: JPEG }));
  assert.deepEqual((await riceviPasso(passo({ azione: 'passaggio', dataPrevista: '2026-12-14', foto: tre }), a, opzioni)).corpo, { esito: 'ok', idSegnalazione: S, id: 7, azione: 'passaggio' });
  assert.deepEqual((await riceviPasso(passo({ azione: 'foto', idPasso: id(), foto: [{ nome: id(), contenutoBase64: JPEG }] }), a, opzioni)).corpo,
    { esito: 'ok', idSegnalazione: S, id: 7, azione: 'foto', numeroFoto: 3 });
  await leggi({ token: TOKEN, idSegnalazione: S }, a, opzioni);
  await leggi({ token: TOKEN, foto: 'segnalazione', idSegnalazione: S }, a, opzioni);
  const s = (await leggi({ token: TOKEN }, a, opzioni)).corpo.segnalazioni[0];
  assert.deepEqual([s.id, s.apertaIl, s.ultimoIntervento, s.chiusaIl, s.dataPrevista], [7, '20261024091530', '20261201102030', '', '2026-12-14']);
  assert.deepEqual([...new Set(f.chiamate.map(c => c.nome))].sort(), dellApp, 'tutte le procedure dell\'app, e solo quelle');
  const p = f.chiamate.find(c => c.nome === 'RegistraPasso').parametri;
  assert.deepEqual(Object.keys(p).sort(), [...procedure.RegistraPasso].sort(), 'il passo porta tutti i parametri della procedura');
  assert.equal(p.DataIntervento.valore.toISOString(), '2026-12-01T09:20:30.000Z');
  assert.deepEqual(Object.keys(f.chiamate.find(c => c.nome === 'RegistraFoto').parametri).sort(), [...procedure.RegistraFoto].sort());
});

test('gli esiti della procedura diventano le risposte di oggi; uno sconosciuto o un guasto è 500', async () => {
  const prova = async rispondi => {
    const a = creaDatabaseSegnalazioni({ interroga: finto((nome, p) => (nome === 'RegistraPasso' ? rispondi(p) : nome === 'CercaSegnalazione' ? [RIGA] : [])).interroga });
    const d = passo({ azione: 'passaggio' });
    const r = await riceviPasso(d, a, opzioni);
    return `${r.stato} ${r.corpo.esito}${r.corpo.idClient === d.idClient ? ' con idClient' : ''}`;
  };
  assert.equal(await prova(() => [{ Esito: 'gia_presente', ID: 7 }]), '200 gia_presente con idClient');
  assert.equal(await prova(() => [{ Esito: 'gia_chiusa', ID: 7 }]), '409 gia_chiusa');
  assert.equal(await prova(() => [{ Esito: 'segnalazione_sconosciuta' }]), '409 segnalazione_sconosciuta');
  assert.equal(await prova(() => [{ Esito: 'boh' }]), '500 errore_scrittura_segnalazione');
  assert.equal(await prova(() => []), '500 errore_scrittura_segnalazione');
  assert.equal(await prova(() => { throw new Error('rete'); }), '500 errore_scrittura_segnalazione');
});

test('to do: senza i task nel database si ritenta; con `registraTask` riga e legame in un colpo solo', async () => {
  const storia = [{ ID: 1, IdClient: 'pppppppp-1', Azione: 'apertura', Operatore: 'Persona Uno', PassaA: 'Persona Due', DataIntervento: new Date('2026-12-01T09:20:30Z') }];
  const { interroga } = finto(nome => ({ CercaSegnalazione: [RIGA], Storia: storia }[nome] || []));
  const d = passo({ azione: 'todo', idPasso: 'pppppppp-1', assegnatario: 'segreteria@llitalia.com', scadenza: '20261214' });
  const senza = await riceviPasso(d, creaDatabaseSegnalazioni({ interroga }), opzioni);
  assert.deepEqual([senza.stato, senza.corpo.esito], [500, 'errore_lettura_task']);
  const visti = [];
  const task = { async cercaTask() { return null; }, async registraTask(campi, s) { visti.push([campi, s]); return { ID: 9, nuova: true }; } };
  const con = await riceviPasso(d, creaDatabaseSegnalazioni({ interroga, task }), opzioni);
  assert.deepEqual(con, { stato: 200, corpo: { esito: 'ok', idTask: 'Segnalazioneaaaaaaaa202610240915-01', id: 9, nuova: true } });
  assert.equal(visti.length, 1);
  assert.deepEqual(visti[0][1], { id: 7, idSegnalazione: S });
  assert.equal(visti[0][0].IdTask, 'Segnalazioneaaaaaaaa202610240915-01', 'lo stesso codice della lista');
});

test('le ore: istanti in UTC, risposte in ora italiana, anche a cavallo del cambio', () => {
  const giro = iso => cifreItaliane(istanteDi(iso));
  assert.equal(istanteDi('2026-07-01T10:00:00+02:00').toISOString(), '2026-07-01T08:00:00.000Z');
  for (const [iso, cifre] of [['2026-07-01T10:00:00+02:00', '20260701100000'], ['2026-10-25T02:30:00+02:00', '20261025023000'], ['2026-10-25T02:30:00+01:00', '20261025023000'],
    ['2026-12-01T00:00:00+01:00', '20261201000000'], ['2026-07-01T10:00:00', '20260701100000'], ['2026-12-31T23:59:59', '20261231235959']]) assert.equal(giro(iso), cifre, iso);
  const note = [];
  const ora = new Date('2026-12-29T01:00:00.500Z');
  for (const storta of ['2026-13-45T99:00:00+01:00', '2027-03-28T02:30:00', '']) {
    assert.equal(istanteDi(storta, { ora, registra: (p, e) => note.push(e.message) }).toISOString(), '2026-12-29T01:00:00.000Z', storta);
  }
  assert.equal(note.length, 3);
});

test('mettere da parte le tabelle: solo ASCII, si spostano e non si cancella niente', () => {
  const testo = readFileSync(new URL('../strumenti/SegnalazioniMettiDaParte.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(/^[\x00-\x7f]*$/.test(testo));
  const comandi = testo.split('\n').filter(r => !r.startsWith('--')).join('\n');
  assert.ok(!/\b(DELETE|DROP|TRUNCATE)\b/i.test(comandi));
  assert.match(comandi, /TRANSFER segnalazioni\./);
});

test('il file SQL: solo ASCII, nessuna cancellazione, nessun permesso sulle tabelle, nessun nome riservato', () => {
  assert.ok(/^[\x00-\x7f]*$/.test(SQL));
  assert.equal(/^\s*(DELETE|DROP|TRUNCATE|MERGE)\b/im.test(SQL.replace(/--.*$/gm, '')), false);
  const permessi = [...SQL.matchAll(/^GRANT (.+?) ON (?:SCHEMA::)?segnalazioni\.?(\w*) TO (\w+);/gm)].map(m => m.slice(1));
  assert.equal(permessi.length, (SQL.match(/\bGRANT\b/g) || []).length - 1, 'uno nel commento in testa, gli altri tutti riconosciuti');
  for (const [cosa, oggetto, ruolo] of permessi) {
    assert.ok((cosa === 'EXECUTE' && procedure[oggetto]) || (cosa === 'SELECT' && oggetto === 'StatoPerTask' && ruolo === 'segnalazioni_task'), `${cosa} ${oggetto} ${ruolo}`);
  }
  assert.equal(permessi.length, 15);
  assert.equal(/ADD MEMBER|database\.windows\.net|EXTERNAL PROVIDER/.test(SQL), false, 'i membri stanno in un file a parte');
});

test('index.js: passi ed elenco passano dall\'interruttore; il Magazzino resta su SharePoint', () => {
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(index, /riceviPasso\(dati, archivioDelleSegnalazioni\(registra\)/);
  assert.match(index, /leggi\(dati, archivioDelleSegnalazioni\(registra\)/);
  assert.match(index, /archivioVero\(\)\.scaricaFile/);
});
