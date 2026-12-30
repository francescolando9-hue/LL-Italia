// Collaudo di src/archivio-fatture.js su un SQL Server VERO (LocalDB di questo PC): le stesse
// domande al database finto dei collaudi e a tabelle vere con le stesse righe inventate. Non gira
// con gli altri collaudi, perché LocalDB non c'è dappertutto:
//
//   node funzioni/strumenti/CollaudoArchivioFatture.mjs --sql=<script delle Fatture> [--istanza=MSSQLLocalDB]
//
// Tabelle, viste e procedura sono quelle VERE: si prendono dallo script delle Fatture, pezzo per
// pezzo. Qui nasce solo `fatture.Fatture`, con le colonne che le viste leggono, e i permessi
// dell'app. Crea il suo database e lo toglie.
//
// PREVISIONE (scritta prima, banco non ancora girato): 13 verdi, 0 rossi. 6.000 fatture; 48 pagine
// per MNG; 180 fatture dello stesso giorno in 4 pagine; 620 esiti → 500; 20 coppie di tocchi
// insieme → 20 eventi e 20 «già fatto»; rifiuti 52094, 52095 e 52096. Numero della fattura
// (`IdFattura`, dallo script del 30/12/2026 07:24): 5.998 righe in elenco, 5.998 numeri diversi da
// 1.000.001 in su; `perId` rende la fattura del numero; inesistente, oltre l'`int`, uscita e fuori
// elenco → null. I numeri del finto sono altri: si confronta che ci siano, non che siano uguali.
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { apriPonte } from './ponte-localdb.mjs';
import { creaDatabaseFatture, COLONNE, OGGETTI } from '../src/archivio-fatture.js';
import { creaDatabaseFattureFinto } from '../collaudi/database-fatture-finto.js';
import { righeInventate } from '../collaudi/lista-finta.js';
import { righeDiProva } from '../collaudi/lista-esiti-righe-finta.js';

const opzione = nome => (process.argv.find(x => x.startsWith(`--${nome}=`)) || '').split('=').slice(1).join('=');
const ISTANZA = opzione('istanza') || 'MSSQLLocalDB';
if (!opzione('sql')) {
  console.error('Manca --sql=<script delle Fatture con le tabelle e le viste>');
  process.exit(1);
}
// I pezzi dello script (divisi sulle righe GO) che fanno ciò che l'app usa.
const PEZZI = readFileSync(opzione('sql'), 'utf8').split(/^\s*GO\s*$/im);
const VOLUTI = [/CREATE TABLE fatture\.EsitiRighe /, /CREATE TABLE fatture\.Validazioni /, /CREATE TABLE fatture\.AggiornamentoListe /, /INSERT INTO fatture\.AggiornamentoListe /,
  /PROCEDURE fatture\.ScriviValidazione\b/, /VIEW fatture\.VistaStatoFatture\b/, /VIEW fatture\.VistaEsitiRighe\b/, /VIEW fatture\.VistaAggiornamentoListe\b/]
  .map(cerca => {
    const trovati = PEZZI.filter(p => cerca.test(p));
    if (trovati.length !== 1) throw new Error(`nello script: ${trovati.length} pezzi con ${cerca}, atteso 1`);
    return trovati[0];
  });
const DATABASE = 'CollaudoArchivioFatture';
const SITO = 'https://esempio.sharepoint.invalid/sites/prova';
// Solo le colonne che le viste leggono, coi tipi di FattureDatabase.sql.
const FATTURE = "Chiave nvarchar(120) NOT NULL PRIMARY KEY, Fornitore nvarchar(200) NOT NULL, PartitaIva nvarchar(30) NOT NULL DEFAULT (N'-'), Numero nvarchar(40) NOT NULL, DataFattura date NOT NULL, Societa nvarchar(40) NOT NULL DEFAULT (N'-'), TipoDocumento nvarchar(4) NOT NULL DEFAULT (N'TD01'), CommessaPrincipale nvarchar(20) NULL, Commesse nvarchar(400) NULL, Totale decimal(14,2) NULL, StatoFattura nvarchar(40) NULL, StatoPagamento nvarchar(40) NULL, DataPagamento date NULL, Scadenza date NULL, CopiaLeggibile nvarchar(400) NULL, NellElencoApp bit NULL, UscitaIl datetime2(3) NULL, IdFattura int IDENTITY(1000001,1) NOT NULL UNIQUE";
// Come si caricano le righe inventate, da JSON.
const CARICO = {
  'fatture.Fatture': { Chiave: 'nvarchar(120)', Fornitore: 'nvarchar(200)', Numero: 'nvarchar(40)', DataFattura: 'date', Commessa: 'nvarchar(20)', Commesse: 'nvarchar(400)', Totale: 'decimal(14,2)', StatoFattura: 'nvarchar(40)', DataPagamento: 'date', Scadenza: 'date', CopiaLeggibile: 'nvarchar(400)', NellElencoApp: 'bit', UscitaIl: 'datetime2(3)' },
  'fatture.EsitiRighe': {
    ...Object.fromEntries(COLONNE.esiti.map(c => [c, 'nvarchar(2000)'])),
    Occorrenza: 'int', Quantita: 'decimal(18,6)', PrezzoUnitario: 'decimal(18,6)', PrezzoTotale: 'decimal(14,2)', PrezzoAtteso: 'decimal(18,6)', DataPrezzo: 'date', Differenza: 'decimal(18,2)',
  },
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
  await admin.interroga(`CREATE TABLE fatture.Fatture (${FATTURE})`);
  for (const pezzo of VOLUTI) await admin.interroga(pezzo);
  const carica = async (tabella, dati, { rinomina = {}, inPiu = '', valori = '' } = {}) => {
    const c = Object.keys(CARICO[tabella]);
    await admin.interroga(`INSERT INTO ${tabella} (${c.map(x => rinomina[x] || x).join(', ')}${inPiu}) SELECT ${c.join(', ')}${valori} FROM OPENJSON(@dati) WITH (${c.map(x => `${x} ${CARICO[tabella][x]}`).join(', ')})`, { dati: JSON.stringify(dati) });
  };
  await carica('fatture.Fatture', finto.stato.fatture, { rinomina: { Commessa: 'CommessaPrincipale' } });
  await carica('fatture.EsitiRighe', finto.stato.esiti, { inPiu: ', Impronta', valori: ", REPLICATE('0', 64)" });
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
  await admin.interroga('UPDATE fatture.AggiornamentoListe SET StatoFattureIl = @S, EsitiRigheIl = @E, ValidazioniCopiateIl = @V, Nota = @N WHERE Id = 1', { S: { tipo: 'DateTime2', valore: a.StatoFattureIl }, E: { tipo: 'DateTime2', valore: a.EsitiRigheIl }, V: { tipo: 'DateTime2', valore: a.ValidazioniCopiateIl }, N: a.Nota });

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
  const insieme = l => l.map(({ id, ...x }) => JSON.stringify({ ...x, conNumero: /^[1-9]\d*$/.test(String(id)) })).sort();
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
  const tutte = [];
  for (let i = 0; i < righe.length; i += 500) tutte.push(...await vero.lista.perChiavi(righe.slice(i, i + 500).map(r => r.Chiave)));
  const numeri = tutte.map(x => Number(x.id));
  const [una] = tutte.filter(x => x.chiave === K);
  // Le due che la vista non mostra: il loro numero si prende dalla tabella.
  const nascoste = (await admin.interroga('SELECT IdFattura FROM fatture.Fatture WHERE Chiave IN (@uscita, @fuori)', { uscita: righe[20].Chiave, fuori: righe[21].Chiave })).righe.map(r => r.IdFattura);
  const trovata = await vero.lista.perId(una.id);
  const assenti = await Promise.all(['2147483647', '9999999999', ...nascoste.map(String)].map(n => vero.lista.perId(n)));
  caso('8 perId: la fattura del suo numero; inesistente, fuori misura, uscita e fuori elenco → null',
    tutte.length === 5998 && new Set(numeri).size === 5998 && numeri.every(n => n >= 1000001) && uguali(trovata, una) && nascoste.length === 2 && assenti.length === 4 && assenti.every(x => x === null),
    `${tutte.length} righe, numeri da ${Math.min(...numeri)} a ${Math.max(...numeri)}, ${assenti.filter(x => x === null).length} null su ${assenti.length}`);
  await vero.righe.controllaCampi();
  const [ev, ef] = [await vero.righe.dellaFattura(K), await prova.righe.dellaFattura(K)];
  const molte = await vero.righe.dellaFattura(righe[13].Chiave);
  caso('9 esiti: 6 righe uguali al finto con l\'occorrenza 2; 620 → le prime 500', ev.length === 6 && uguali(ev, ef) && ev[2].chiaveRiga.endsWith('|2#2') && molte.length === 500 && molte[499].numeroLinea === 500, `${ev.length}, ${molte.length}`);

  const evento = () => ({ Title: crypto.randomUUID(), Chiave: K, IdPersona: 'p-1', Persona: 'Persona di prova', Esito: 'Va bene', Nota: 'perché sì', Quando: '2026-12-08T15:00:01.234Z', GiratoDa: '', GiratoIl: '', Dispositivo: 'x' });
  const esitiCoppie = [];
  for (let i = 0; i < 20; i += 1) {
    const e = evento();
    esitiCoppie.push(...await Promise.all([vero.validazioni.scrivi(e), vero.validazioni.scrivi(e)]));
  }
  const scritte = (await vero.validazioni.dellaFattura(K));
  caso('10 venti coppie di tocchi insieme: 20 eventi, 20 «già fatto», ora al millesimo', scritte.length === 20 && esitiCoppie.filter(x => x.gia).length === 20 && scritte.every(x => x.quando === '2026-12-08T15:00:01.234Z' && x.nota === 'perché sì' && x.giratoIl === ''), `${scritte.length}, ${esitiCoppie.filter(x => x.gia).length}`);
  const uno = await vero.validazioni.perIdEvento(scritte[0].idEvento);
  caso('11 per codice, per persona, ultime', uno && uno.idEvento === scritte[0].idEvento && (await vero.validazioni.diPersona('p-1')).length === 20 && (await vero.validazioni.ultime()).length === 20 && await vero.validazioni.perIdEvento(crypto.randomUUID()) === null);

  const rifiuti = [];
  for (const altro of [{ Quando: new Date(Date.now() + 2 * 3600000).toISOString() }, { Chiave: 'X|1|2026|Z' }, { Title: scritte[0].idEvento, Chiave: righe[11].Chiave }, { Title: scritte[0].idEvento, IdPersona: 'p-2' }]) {
    const e = await errore(vero.validazioni.scrivi({ ...evento(), ...altro }));
    rifiuti.push(e && e.number, e && e.rifiuto && e.rifiuto.stato);
  }
  const cambiata = await vero.validazioni.scrivi({ ...evento(), Title: scritte[0].idEvento, Esito: 'Non va bene', Nota: 'dopo' });
  caso('12 rifiuti 52094, 52095, 52096 (due); stesso codice con altro esito: la riga di prima', uguali(rifiuti, [52094, 400, 52095, 404, 52096, 400, 52096, 400]) && cambiata.gia && cambiata.esito === 'Va bene' && cambiata.nota === 'perché sì', rifiuti.join(' '));

  // I guasti con gli errori veri di SQL Server.
  const negata = await errore(app.interroga(`UPDATE ${OGGETTI.validazioni} SET Nota = NULL`));
  await admin.interroga(`REVOKE EXECUTE ON ${OGGETTI.scrivi} FROM fatture_app`);
  const senzaPermesso = await errore(vero.validazioni.scrivi(evento()));
  await admin.interroga(`CREATE OR ALTER VIEW ${OGGETTI.stato} AS SELECT ${[...COLONNE.stato, ...COLONNE.segni].filter(c => c !== 'Commesse').map(c => (c === 'Commessa' ? 'CommessaPrincipale AS Commessa' : c)).join(', ')} FROM fatture.Fatture`);
  const colonna = await errore(vero.lista.cerca({ cantiere: 'MNG' }));
  await admin.interroga(`DROP PROCEDURE ${OGGETTI.scrivi}`);
  const procedura = await errore(vero.validazioni.scrivi(evento()));
  await admin.interroga(`DROP VIEW ${OGGETTI.stato}`);
  const tabella = await errore(vero.lista.cerca({ cantiere: 'MNG' }));
  caso('13 guasti: modifica negata, scrittura negata, colonna, procedura e tabella assenti', negata && negata.number === 229 && senzaPermesso.stato === 403 && senzaPermesso.scrittura && uguali(colonna.campiMancanti, ['Commesse']) && procedura.stato === 404 && tabella.stato === 404,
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
