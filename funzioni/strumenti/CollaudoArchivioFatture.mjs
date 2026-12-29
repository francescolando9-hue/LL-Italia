// Collaudo di src/archivio-fatture.js su un SQL Server VERO (LocalDB di questo PC): le stesse
// domande al database finto dei collaudi e a tabelle vere con le stesse righe inventate. Non gira
// con gli altri collaudi, perché LocalDB non c'è dappertutto:
//
//   node funzioni/strumenti/CollaudoArchivioFatture.mjs [istanza]      (predefinita MSSQLLocalDB)
//
// Le tabelle qui sotto sono la forma che l'app SI ASPETTA (OGGETTI e COLONNE): lo script vero è
// delle Fatture, e il confronto con quello si fa quando arriva. Crea il suo database e lo toglie.
//
// PREVISIONE (scritta prima, banco non ancora girato al primo commit): 11 verdi, 0 rossi. 6.000 fatture; 48 pagine per MNG; 180 fatture dello stesso giorno in
// 4 pagine; 620 esiti → 500; 20 coppie di tocchi insieme → 20 eventi e 20 «già fatto».
import crypto from 'node:crypto';
import { apriPonte } from './ponte-localdb.mjs';
import { creaDatabaseFatture, COLONNE, OGGETTI } from '../src/archivio-fatture.js';
import { creaDatabaseFattureFinto } from '../collaudi/database-fatture-finto.js';
import { righeInventate } from '../collaudi/lista-finta.js';
import { righeDiProva } from '../collaudi/lista-esiti-righe-finta.js';

const ISTANZA = process.argv[2] || 'MSSQLLocalDB';
const DATABASE = 'CollaudoArchivioFatture';
const SITO = 'https://esempio.sharepoint.invalid/sites/prova';
const TIPI = {
  stato: 'Chiave nvarchar(120) NOT NULL PRIMARY KEY, Fornitore nvarchar(200) NOT NULL, Numero nvarchar(40) NOT NULL, DataFattura date NOT NULL, Commessa nvarchar(20), Commesse nvarchar(400), Totale decimal(14,2), StatoFattura nvarchar(40), DataPagamento date, Scadenza date, CopiaLeggibile nvarchar(400), NellElencoApp bit NOT NULL, UscitaIl datetime2(3)',
  esiti: 'Chiave nvarchar(120) NOT NULL, Tipo nvarchar(10) NOT NULL, Certificato nvarchar(40) NOT NULL, Riga nvarchar(20) NOT NULL, Occorrenza int NOT NULL, Descrizione nvarchar(1000), Quantita decimal(14,4), UnitaMisura nvarchar(20), PrezzoUnitario decimal(18,6), PrezzoTotale decimal(14,2), Colore nvarchar(10), Motivo nvarchar(500), PrezzoAtteso decimal(18,6), FontePrezzo nvarchar(200), DataPrezzo date, Differenza decimal(14,4), DocumentoConcordato nvarchar(300), PaginaConcordato nvarchar(20), CertificatoSal nvarchar(100), LinkSal nvarchar(1000), Commessa nvarchar(40), Fase nvarchar(80), Attivita nvarchar(120), Lavorazione nvarchar(200)',
};

let verdi = 0;
let rossi = 0;
function caso(nome, vero, dettaglio = '') {
  if (vero) verdi += 1; else rossi += 1;
  console.log(`${vero ? 'VERDE' : 'ROSSO'} ${nome}${dettaglio !== '' ? ` — ${dettaglio}` : ''}`);
}
const uguali = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const master = await apriPonte({ istanza: ISTANZA, database: 'master' });
const TOGLI = `IF DB_ID('${DATABASE}') IS NOT NULL BEGIN ALTER DATABASE ${DATABASE} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${DATABASE}; END`;
await master.interroga(TOGLI);
await master.interroga(`CREATE DATABASE ${DATABASE} COLLATE SQL_Latin1_General_CP1_CI_AS`);
const ponti = [];
const apri = async opzioni => { const p = await apriPonte({ istanza: ISTANZA, database: DATABASE, ...opzioni }); ponti.push(p); return p; };
try {
  const righe = righeInventate(6000).map((r, i) => ({
    ...r,
    ...(i >= 5400 && i < 5580 ? { Commessa: 'BRU', Commesse: 'BRU', DataFattura: '2027-01-05T12:00:00Z' } : {}),
    ...(i % 120 === 7 ? { Title: 'L\'Edile Montesano' } : i % 120 === 8 ? { Title: 'Beta Ponteggi Srl ' } : {}),
  }));
  const K = righe[10].Chiave;
  const esiti = righeDiProva(K, { sito: SITO, sal: true });
  const finto = creaDatabaseFattureFinto({ righe, esiti });
  finto.stato.fatture[20].UscitaIl = '2026-12-08T00:00:00.000Z';
  finto.stato.fatture[21].NellElencoApp = 0;
  for (let i = 620; i >= 1; i -= 1) finto.stato.esiti.push({ Chiave: righe[13].Chiave, Tipo: 'Fattura', Certificato: '', Riga: String(i), Occorrenza: 1, Colore: 'Verde', Motivo: 'ok' });
  finto.stato.esiti.push({ ...finto.stato.esiti[1], Occorrenza: 2 });

  const admin = await apri({});
  await admin.interroga("EXEC('CREATE SCHEMA fatture')");
  for (const [quale, dati] of [['stato', finto.stato.fatture], ['esiti', finto.stato.esiti]]) {
    await admin.interroga(`CREATE TABLE ${OGGETTI[quale]} (${TIPI[quale]})`);
    await admin.interroga(`INSERT INTO ${OGGETTI[quale]} SELECT * FROM OPENJSON(@dati) WITH (${TIPI[quale].replace(/ NOT NULL| PRIMARY KEY/g, '')})`, { dati: JSON.stringify(dati) });
  }
  await admin.interroga(`CREATE TABLE ${OGGETTI.validazioni} (IdEvento uniqueidentifier NOT NULL PRIMARY KEY, Chiave nvarchar(120) NOT NULL, NumeroLinea int, IdPersona nvarchar(80) NOT NULL, Persona nvarchar(120) NOT NULL, Esito nvarchar(20) CHECK (Esito IN (N'Va bene', N'Da rivedere', N'Non va bene')), Nota nvarchar(500), Quando datetime2(3) NOT NULL, GiratoDa nvarchar(120), GiratoIl datetime2(3), Dispositivo nvarchar(200))`);
  await admin.interroga(`CREATE TABLE ${OGGETTI.aggiornamento} (StatoFattureIl datetime2(3), EsitiRigheIl datetime2(3), ValidazioniCopiateIl datetime2(3), Nota nvarchar(1000))`);
  const tipiParametri = { NumeroLinea: 'int', Quando: 'datetime2(3)', GiratoIl: 'datetime2(3)' };
  // Senza blocco apposta: due tocchi insieme arrivano anche all'errore di chiave doppia.
  await admin.interroga(`CREATE PROCEDURE ${OGGETTI.scrivi} ${COLONNE.validazioni.map(c => `@${c} ${tipiParametri[c] || 'nvarchar(max)'}`).join(', ')} AS
    BEGIN SET NOCOUNT ON; DECLARE @gia bit = 1;
    IF NOT EXISTS (SELECT 1 FROM ${OGGETTI.validazioni} WHERE IdEvento = @IdEvento)
    BEGIN SET @gia = 0; INSERT INTO ${OGGETTI.validazioni} (${COLONNE.validazioni.join(', ')}) VALUES (${COLONNE.validazioni.map(c => `@${c}`).join(', ')}); END
    SELECT ${COLONNE.validazioni.join(', ')}, @gia AS GiaPresente FROM ${OGGETTI.validazioni} WHERE IdEvento = @IdEvento; END`);
  await admin.interroga('CREATE USER prova_app WITHOUT LOGIN; CREATE ROLE fatture_app; ALTER ROLE fatture_app ADD MEMBER prova_app;');
  for (const o of ['stato', 'esiti', 'validazioni', 'aggiornamento']) await admin.interroga(`GRANT SELECT ON ${OGGETTI[o]} TO fatture_app`);
  await admin.interroga(`GRANT EXECUTE ON ${OGGETTI.scrivi} TO fatture_app`);

  const app = await apri({ utente: 'prova_app', connessioni: 4 });
  const vero = creaDatabaseFatture({ interroga: app.interroga, sito: SITO });
  const prova = creaDatabaseFatture({ interroga: finto.interroga, sito: SITO });
  const errore = p => p.then(() => null, e => e);

  const senzaCopia = [await errore(vero.lista.cerca({ cantiere: 'MNG' })), await errore(vero.righe.dellaFattura(K)), await errore(vero.validazioni.ultime())];
  caso('1 copia non fatta: tre errori, nessun elenco vuoto', senzaCopia.every(e => e && e.stato === 404), senzaCopia.map(e => e && e.message.slice(0, 60)).join(' | '));
  const a = finto.stato.aggiornamento;
  await admin.interroga(`INSERT INTO ${OGGETTI.aggiornamento} VALUES (@S, @E, @V, @N)`, { S: { tipo: 'DateTime2', valore: a.StatoFattureIl }, E: { tipo: 'DateTime2', valore: a.EsitiRigheIl }, V: { tipo: 'DateTime2', valore: a.ValidazioniCopiateIl }, N: a.Nota });

  // La chiave ordina con la collation del database: a parità di data il finto può metterla altrove.
  // Si confrontano le date in ordine e le righe come insieme.
  const pagine = async (l, filtri) => {
    const fuori = [];
    let continua = '';
    do {
      const r = await l.cerca(filtri, continua);
      fuori.push(r);
      continua = r.continua;
    } while (continua && fuori.length < 200);
    return fuori;
  };
  const insieme = l => l.map(x => JSON.stringify(x)).sort();
  for (const [n, filtri] of [[2, { cantiere: 'MNG' }], [3, { stato: 'Scaduta' }], [4, { cantiere: 'BRU' }], [5, { fornitore: 'l edile', stato: 'Pagata' }]]) {
    const v = await pagine(vero.lista, filtri);
    const f = await pagine(prova.lista, filtri);
    const [rv, rf] = [v.flatMap(p => p.righe), f.flatMap(p => p.righe)];
    caso(`${n} ricerca ${JSON.stringify(filtri)}`, rv.length > 0 && uguali(insieme(rv), insieme(rf)) && uguali(rv.map(x => x.data), rf.map(x => x.data)) && new Set(rv.map(x => x.chiave)).size === rv.length && v[0].aggiornata === f[0].aggiornata && v[0].nota === f[0].nota,
      `${rv.length} righe, ${v.length} pagine, ${v[0].aggiornata}`);
  }
  const chiavi = righe.slice(0, 45).map(r => r.Chiave);
  const pv = await vero.lista.perChiavi(chiavi);
  caso('6 perChiavi: 45 chieste, 43 trovate (una uscita, una fuori elenco)', pv.length === 43 && uguali(insieme(pv), insieme(await prova.lista.perChiavi(chiavi))), pv.length);
  const chiedi = { fornitore: 'Beta Ponteggi Srl ', data: '2026-10-01', chiave: righe[8].Chiave };
  const [qv, qf] = [await vero.lista.precedenti(chiedi), await prova.lista.precedenti(chiedi)];
  caso('7 precedenti: 20, nome con lo spazio in coda', qv.length === 20 && uguali(qv.map(x => x.data), qf.map(x => x.data)), qv.length);
  await vero.righe.controllaCampi();
  const [ev, ef] = [await vero.righe.dellaFattura(K), await prova.righe.dellaFattura(K)];
  const molte = await vero.righe.dellaFattura(righe[13].Chiave);
  caso('8 esiti: 6 righe uguali al finto con l\'occorrenza 2; 620 → le prime 500', ev.length === 6 && uguali(ev, ef) && ev[2].chiaveRiga.endsWith('|2#2') && molte.length === 500 && molte[499].numeroLinea === 500, `${ev.length}, ${molte.length}`);

  const evento = () => ({ Title: crypto.randomUUID(), Chiave: K, IdPersona: 'p-1', Persona: 'Persona di prova', Esito: 'Va bene', Nota: 'perché sì', Quando: '2026-12-08T15:00:01.234Z', GiratoDa: '', GiratoIl: '', Dispositivo: 'x' });
  const esitiCoppie = [];
  for (let i = 0; i < 20; i += 1) {
    const e = evento();
    esitiCoppie.push(...await Promise.all([vero.validazioni.scrivi(e), vero.validazioni.scrivi(e)]));
  }
  const scritte = (await vero.validazioni.dellaFattura(K));
  caso('9 venti coppie di tocchi insieme: 20 eventi, 20 «già fatto», ora al millesimo', scritte.length === 20 && esitiCoppie.filter(x => x.gia).length === 20 && scritte.every(x => x.quando === '2026-12-08T15:00:01.234Z' && x.nota === 'perché sì' && x.giratoIl === ''), `${scritte.length}, ${esitiCoppie.filter(x => x.gia).length}`);
  const uno = await vero.validazioni.perIdEvento(scritte[0].idEvento);
  caso('10 per codice, per persona, ultime', uno && uno.idEvento === scritte[0].idEvento && (await vero.validazioni.diPersona('p-1')).length === 20 && (await vero.validazioni.ultime()).length === 20 && await vero.validazioni.perIdEvento(crypto.randomUUID()) === null);

  // I guasti con gli errori veri di SQL Server.
  const negata = await errore(app.interroga(`DELETE FROM ${OGGETTI.validazioni}`));
  await admin.interroga(`REVOKE EXECUTE ON ${OGGETTI.scrivi} FROM fatture_app`);
  const senzaPermesso = await errore(vero.validazioni.scrivi(evento()));
  await admin.interroga(`ALTER TABLE ${OGGETTI.stato} DROP COLUMN Commesse`);
  const colonna = await errore(vero.lista.cerca({ cantiere: 'MNG' }));
  await admin.interroga(`DROP PROCEDURE ${OGGETTI.scrivi}`);
  const procedura = await errore(vero.validazioni.scrivi(evento()));
  await admin.interroga(`EXEC sp_rename '${OGGETTI.stato}', 'Altrove'`);
  const tabella = await errore(vero.lista.cerca({ cantiere: 'MNG' }));
  caso('11 guasti: cancellazione negata, scrittura negata, colonna, procedura e tabella assenti', negata && negata.number === 229 && senzaPermesso.stato === 403 && senzaPermesso.scrittura && uguali(colonna.campiMancanti, ['Commesse']) && procedura.stato === 404 && tabella.stato === 404,
    [negata, senzaPermesso, colonna, procedura, tabella].map(e => e && e.number).join(' '));
} catch (e) {
  caso('il collaudo arriva in fondo', false, e.stack);
} finally {
  await Promise.all(ponti.map(p => p.chiudi()));
  await master.interroga(TOGLI);
  await master.chiudi();
}
console.log(`\n${verdi} verdi, ${rossi} rossi`);
process.exitCode = rossi ? 1 : 0;
