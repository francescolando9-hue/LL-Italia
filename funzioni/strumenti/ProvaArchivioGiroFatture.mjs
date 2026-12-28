// Prova dell'archivio del giro fatture (src/archivio-giro-fatture.js, 0.71.0) sul database di
// PROVA, con lo schema `fatture` delle Fatture. SOLO ProvaDati: su un altro database si ferma.
//
//   node funzioni/strumenti/ProvaArchivioGiroFatture.mjs
//
// Cosa fa (scritto il 18/12/2026 dalla sessione «App · PR 126 sullo schema fatture (0.71.0)»):
//   1. come amministratore (il token di `az` di chi la lancia, solo in memoria) crea, se mancano,
//      due utenti SENZA login: `prova_app_giro_fatture` (ruoli fatture_app e codifica_lettura, come
//      l'identità delle funzioni) e `prova_giro_giro_fatture` (ruolo fatture_giro, come il giro);
//   2. come `prova_giro_giro_fatture` (EXECUTE AS USER) apre un giro di prova e scrive UNA fattura
//      inventata con due righe e la coda, con le procedure delle Fatture;
//   3. come `prova_app_giro_fatture` fa girare L'ARCHIVIO VERO dell'app (gli stessi testi SQL che
//      manderanno le funzioni) e confronta ogni risultato con la previsione scritta qui sotto;
//   4. come il giro registra le decisioni, e l'app rilegge «Da pagare».
// Dati INVENTATI (partita IVA finta). Nessun DELETE: si rilancia e dà lo stesso esito (gli eventi
// hanno id fissi; al rilancio le scritture contano 0, ed è nella previsione).
// Uscita: 0 se tutto come previsto, 1 se una prova è KO, 2 se non si collega o non è ProvaDati.
//
// PREVISIONE (prima volta | rilancio):
//   P1  giro di prova aperto, 1 fattura, 2 righe, 1 in coda
//   P2  scelte: 17 commesse; SNZ2.1, SNZ3 e UFF ci sono, SNZ no; la terna di prova c'è
//   P3  quadro del giro: CodiceGiro 20261218170000, 1 fattura, 2 righe, riga 1 proposta MAR
//   P4  due codifiche (riga 1 Confermata, riga 2 Scritta): scritte 2 | 0
//   P5  le stesse di nuovo: scritte 0
//   P6  un blocco con una codifica buona e una su SNZ: errore 52006, la buona NON scritta (tutto o niente)
//   P7  lavorazione non in uso (LAV00003): errore 52007
//   P8  autorizzazione: scritte 1 | 0
//   P9  richiesta GiroStraordinario: scritte 1 | 0
//   P10 quadro: 3 decisioni della fattura; la richiesta c'è
//   P11 IdPersona di 81 caratteri: errore 2628 (la colonna è nvarchar(80)); Dispositivo di 200: scritto
//   P12 permessi: INSERT diretto in fatture.DecisioniApp negato (229); lettura della TABELLA negata (229)
//   P13 il giro registra: «Da pagare» ha la fattura di prova con commessa MAR; copiaDi la dà da pagare
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { creaAccessoSql } from '../src/dati-sql.js';
import { creaArchivioGiroFatture } from '../src/archivio-giro-fatture.js';

const SERVER = 'sql-llitalia-dati.database.windows.net';
const DATABASE = 'ProvaDati';
const UTENTE_APP = 'prova_app_giro_fatture';
const UTENTE_GIRO = 'prova_giro_giro_fatture';
const CODICE_GIRO = '20261218170000';
const CHIAVE = 'IT02222222222|TD01|2026|PROVA-APP-1';
const ID = {
  cod1: '33333333-3333-4333-8333-000000000001', cod2: '33333333-3333-4333-8333-000000000002',
  buona: '33333333-3333-4333-8333-000000000003', snz: '33333333-3333-4333-8333-000000000004',
  nonInUso: '33333333-3333-4333-8333-000000000005', aut: '33333333-3333-4333-8333-000000000006',
  lunga: '33333333-3333-4333-8333-000000000007', disp: '33333333-3333-4333-8333-000000000008',
  richiesta: '44444444-4444-4444-8444-000000000001',
};
const TERNA = { Fase: 'Fase uno', Attivita: 'Getto', Lavorazione: 'LAV00001' };

// Il token di az, solo in memoria: mai stampato né scritto.
function tokenDaAz() {
  // Comando fisso, senza parti variabili.
  const testo = execSync('az account get-access-token --resource https://database.windows.net/ -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(testo).accessToken;
}

const esiti = [];
const segna = (prova, atteso, visto) => {
  const ok = String(atteso) === String(visto);
  esiti.push({ prova, atteso: String(atteso), visto: String(visto), esito: ok ? 'OK' : 'KO' });
};
const numeroErrore = async (f) => { try { await f(); return 'nessun errore'; } catch (e) { return `errore ${e.number || e.code || e.message}`; } };

async function main() {
  let token;
  try { token = tokenDaAz(); } catch { console.log('ERRORE: az non ha dato il token. Lancia "az login" e riprova.'); process.exit(2); }
  const base = creaAccessoSql({ server: SERVER, database: DATABASE, token: async () => token, scadenzaMs: 30000 });
  // ProvaDati in pausa: i primi tentativi scadono; si riprova per circa un minuto.
  let chi;
  for (let n = 1; n <= 5; n++) {
    try { chi = await base("SELECT DB_NAME() AS Db, SUSER_SNAME() AS Chi;"); break; } catch (e) {
      console.log(`Collegamento ${n}/5 non riuscito (${e.number || e.code || 'errore'}): riprovo fra 15 s.`);
      if (n === 5) process.exit(2);
      await new Promise(r => setTimeout(r, 15000));
    }
  }
  if (chi.righe[0].Db !== DATABASE) { console.log(`ERRORE: collegato a ${chi.righe[0].Db}, non a ${DATABASE}.`); process.exit(2); }
  console.log(`Collegato a ${DATABASE}.`);
  const come = utente => (testo, parametri) => base(`EXECUTE AS USER = N'${utente}';\n${testo}\nREVERT;`, parametri);

  // 1. Utenti senza login nei ruoli.
  await base([
    "IF DB_NAME() <> N'ProvaDati' THROW 59001, N'Solo ProvaDati.', 1;",
    `IF DATABASE_PRINCIPAL_ID('${UTENTE_APP}') IS NULL CREATE USER ${UTENTE_APP} WITHOUT LOGIN;`,
    `IF DATABASE_PRINCIPAL_ID('${UTENTE_GIRO}') IS NULL CREATE USER ${UTENTE_GIRO} WITHOUT LOGIN;`,
    `ALTER ROLE fatture_app ADD MEMBER ${UTENTE_APP};`,
    `ALTER ROLE codifica_lettura ADD MEMBER ${UTENTE_APP};`,
    `ALTER ROLE fatture_giro ADD MEMBER ${UTENTE_GIRO};`,
  ].join('\n'));

  // 2. Il giro di prova, come il giro delle Fatture.
  const giro = come(UTENTE_GIRO);
  const g = await giro("SET NOCOUNT ON; EXEC fatture.ApriGiro @CodiceGiro = @C, @Tipo = N'Straordinario';", { C: CODICE_GIRO });
  const idGiro = g.righe[0].IdGiro;
  const fattura = [{
    Chiave: CHIAVE, PartitaIva: 'IT02222222222', Fornitore: 'Fornitore inventato della prova app', PartitaIvaSocieta: '00000000000', Societa: 'Prv',
    TipoDocumento: 'TD01', Numero: 'PROVA-APP-1', DataFattura: '2026-12-15', Imponibile: 500, Totale: 610, Scadenza: '2027-01-31',
    ArrivoIl: '2026-12-16T09:00:00', FonteArrivo: 'CreazioneFile', NomeFile: 'IT02222222222_provaapp1.xml', RegistrataMatrix: false,
  }];
  const righe = [
    { Chiave: CHIAVE, NumeroLinea: 1, Descrizione: 'Getto inventato', Quantita: 5, UM: 'm3', Importo: 400, Commessa: 'MAR', ...TERNA, FonteProposta: 'UltimaCodifica', Colore: 'verde' },
    { Chiave: CHIAVE, NumeroLinea: 2, Descrizione: 'Trasporto inventato', Importo: 100, FonteProposta: 'Nessuna', Colore: 'giallo', Motivo: 'senza proposta' },
  ];
  const coda = [{ Chiave: CHIAVE, Famiglia: 'B', Blocco: 'ProposteUnivoche' }];
  await giro('SET NOCOUNT ON; EXEC fatture.ScriviFatture @IdGiro = @G, @Json = @J;', { G: { tipo: 'Int', valore: idGiro }, J: JSON.stringify(fattura) });
  await giro('SET NOCOUNT ON; EXEC fatture.ScriviRigheFatture @IdGiro = @G, @Json = @J;', { G: { tipo: 'Int', valore: idGiro }, J: JSON.stringify(righe) });
  await giro('SET NOCOUNT ON; EXEC fatture.ScriviCoda @IdGiro = @G, @Json = @J;', { G: { tipo: 'Int', valore: idGiro }, J: JSON.stringify(coda) });
  const stato0 = await giro('SET NOCOUNT ON; SELECT (SELECT COUNT(*) FROM fatture.GiriCodifica WHERE IdGiro = @G AND ChiusoIl IS NULL) AS Aperto, '
    + '(SELECT COUNT(*) FROM fatture.Fatture WHERE Chiave = @K) AS F, (SELECT COUNT(*) FROM fatture.RigheFatture WHERE Chiave = @K) AS R, '
    + '(SELECT COUNT(*) FROM fatture.CodaGiro WHERE IdGiro = @G AND Chiave = @K) AS Q;', { G: { tipo: 'Int', valore: idGiro }, K: CHIAVE });
  const s0 = stato0.righe[0];
  segna('P1 giro di prova: aperto, fatture, righe, coda', '1 1 2 1', `${s0.Aperto} ${s0.F} ${s0.R} ${s0.Q}`);

  // 3. L'archivio vero, come l'identità delle funzioni. `scrivi` dà le scritte, o l'errore della fattura rifiutata.
  const arc = creaArchivioGiroFatture({ interroga: come(UTENTE_APP) });
  const scrivi = async (eventi) => { const r = await arc.scriviDecisioni(eventi); if (r.errori.length) throw r.errori[0].errore; return r.scritte; };
  const sc = await arc.scelte();
  segna('P2 scelte: commesse', 17, sc.commesse.length);
  segna('P2 scelte: SNZ2.1 SNZ3 UFF si, SNZ no', 'true true true false', ['SNZ2.1', 'SNZ3', 'UFF', 'SNZ'].map(c => sc.commesse.includes(c)).join(' '));
  segna('P2 scelte: la terna di prova', true, sc.lavorazioni.some(l => l.fase === TERNA.Fase && l.attivita === TERNA.Attivita && l.codice === TERNA.Lavorazione));
  const q1 = await arc.quadro({ idGiro, conRighe: true, chiave: CHIAVE });
  segna('P3 quadro: CodiceGiro, fatture, righe, proposta riga 1', `${CODICE_GIRO} 1 2 MAR`,
    `${q1.giro && q1.giro.CodiceGiro} ${q1.coda.filter(c => c.Chiave === CHIAVE).length} ${q1.righe.length} ${(q1.righe.find(r => r.NumeroLinea === 1) || {}).Commessa}`);

  const gia = new Set((q1.decisioni || []).map(d => d.IdEvento));
  const prima = id => (gia.has(id) ? 0 : 1);
  const comune = { IdGiro: idGiro, Chiave: CHIAVE, Persona: 'Persona di prova', IdPersona: 'prova-app', Dispositivo: 'collaudo' };
  const cod1 = { ...comune, IdEvento: ID.cod1, NumeroLinea: 1, Tipo: 'Codifica', Commessa: 'MAR', ...TERNA, Importo: '400.00', Origine: 'Confermata' };
  const cod2 = { ...comune, IdEvento: ID.cod2, NumeroLinea: 2, Tipo: 'Codifica', Commessa: 'MAR', ...TERNA, Importo: '100.00', Origine: 'Scritta' };
  segna('P4 due codifiche: scritte', prima(ID.cod1) + prima(ID.cod2), await scrivi([cod1, cod2]));
  segna('P5 le stesse di nuovo: scritte', 0, await scrivi([cod1, cod2]));
  const buona = { ...cod2, IdEvento: ID.buona };
  const snz = { ...cod2, IdEvento: ID.snz, Commessa: 'SNZ' };
  segna('P6 blocco con SNZ: errore', 'errore 52006', await numeroErrore(() => scrivi([buona, snz])));
  const q2 = await arc.quadro({ idGiro });
  segna('P6 la buona dello stesso blocco non scritta', 0, q2.decisioni.filter(d => d.IdEvento === ID.buona).length);
  segna('P7 lavorazione non in uso: errore', 'errore 52007', await numeroErrore(() => scrivi([{ ...cod2, IdEvento: ID.nonInUso, Lavorazione: 'LAV00003' }])));
  const aut = { ...comune, IdEvento: ID.aut, NumeroLinea: 0, Tipo: 'Autorizzazione', Decisione: 'Autorizzata', CodificaVista: ID.cod2 };
  segna('P8 autorizzazione: scritte', prima(ID.aut), await scrivi([aut]));
  const giaRichiesta = q1.richieste.some(r => r.IdRichiesta === ID.richiesta);
  segna('P9 richiesta GiroStraordinario: scritte', giaRichiesta ? 0 : 1,
    await arc.scriviRichiesta({ IdRichiesta: ID.richiesta, Tipo: 'GiroStraordinario', IdGiro: null, Persona: 'Persona di prova', IdPersona: 'prova-app' }));
  const q3 = await arc.quadro({ idGiro });
  segna('P10 quadro: decisioni della fattura, richiesta presente', '3 true',
    `${q3.decisioni.filter(d => d.Chiave === CHIAVE && [ID.cod1, ID.cod2, ID.aut].includes(d.IdEvento)).length} ${q3.richieste.some(r => r.IdRichiesta === ID.richiesta)}`);
  segna('P11 IdPersona di 81 caratteri: errore', 'errore 2628',
    await numeroErrore(() => scrivi([{ ...aut, IdEvento: ID.lunga, Decisione: 'Rinviata', Nota: 'prova', IdPersona: 'x'.repeat(81) }])));
  const dispScritte = await scrivi([{ ...aut, IdEvento: ID.disp, Decisione: 'Rinviata', Nota: 'prova', Dispositivo: 'd'.repeat(200) }]);
  segna('P11 Dispositivo di 200 caratteri: scritto (1 | 0)', prima(ID.disp), dispScritte);

  const app = come(UTENTE_APP);
  segna('P12 INSERT diretto in fatture.DecisioniApp', 'errore 229', await numeroErrore(() => app(
    "INSERT INTO fatture.DecisioniApp (IdEvento, IdGiro, Chiave, NumeroLinea, Tipo, Decisione, Nota, Persona, IdPersona) VALUES (NEWID(), @G, @K, 0, N'Autorizzazione', N'Rinviata', N'x', N'x', N'x');",
    { G: { tipo: 'Int', valore: idGiro }, K: CHIAVE },
  )));
  segna('P12 lettura della tabella fatture.DecisioniApp', 'errore 229', await numeroErrore(() => app('SELECT TOP 1 IdEvento FROM fatture.DecisioniApp;', {})));

  // 4. Il giro registra le decisioni della fattura di prova; l'app rilegge «Da pagare».
  for (const id of [ID.cod1, ID.cod2, ID.aut]) {
    await giro("SET NOCOUNT ON; EXEC fatture.RegistraRecepimento @IdEvento = @E, @Esito = N'Registrata';", { E: id });
  }
  const dp = await arc.daPagare();
  const mia = dp.righe.find(r => r.Chiave === CHIAVE);
  segna('P13 Da pagare: la fattura di prova, commessa', 'MAR', mia ? mia.Commesse : 'assente');
  const cp = await arc.copiaDi(CHIAVE);
  segna('P13 copiaDi: giro e da pagare', `${idGiro} true`, cp ? `${cp.idGiro} ${cp.daPagare}` : 'nulla');

  const larghe = Math.max(...esiti.map(e => e.prova.length));
  for (const e of esiti) console.log(`${e.esito}  ${e.prova.padEnd(larghe)}  atteso ${e.atteso}  visto ${e.visto}`);
  const ko = esiti.filter(e => e.esito === 'KO').length;
  console.log(`TOTALE: ${esiti.length - ko} OK, ${ko} KO su ${esiti.length}.`);
  process.exit(ko ? 1 : 0);
}

// Parte SOLO se lanciato direttamente (node …/ProvaArchivioGiroFatture.mjs): importarlo non fa niente.
// Il 18/12/2026 un import fatto per controllarne la sintassi l'ha fatto partire: da allora questa guardia.
export const PARTE_DA_SOLO = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (PARTE_DA_SOLO) main().catch((e) => { console.log(`ERRORE inatteso: ${e.number || ''} ${e.message}`); process.exit(1); });
