// L'archivio del giro di codifica e autorizzazione delle fatture (dalla 0.71.0): l'UNICO
// file che conosce i nomi dello schema `fatture` e dello schema `codifica`.
//
// Dalla 0.71.0 lo schema è quello disegnato dalle Fatture (18/12/2026): l'originale sta nella
// loro cartella (`Fatture\04Script\Database\FattureDatabase.sql`), qui ce n'è una copia
// uguale, `funzioni/strumenti/FattureDatabase.sql`, che i collaudi leggono (e confrontano con
// l'originale quando il server c'è). Regole dello schema che valgono qui:
//   - si LEGGE solo dalle viste (e da `fatture.GiriCodifica`): sono le sole cose che il ruolo
//     `fatture_app` può leggere;
//   - si SCRIVE solo con le due procedure `fatture.ScriviDecisione` e `fatture.ScriviRichiesta`:
//     nessun ruolo ha INSERT, UPDATE o DELETE diretti;
//   - le commesse vengono da `fatture.VistaCommesse` (che rilegge `gruppo.VistaCommesse`,
//     l'originale delle commesse: decisione di Francesco del 18/12/2026), solo quelle con
//     `SceltaInCodifica = 1`. Niente elenco scritto nel codice.
// Se le Fatture cambiano nomi o colonne, si cambia qui e basta: i nomi stanno in VISTE,
// VISTA_COMMESSE e PROCEDURE.
//
// Niente rete qui: `interroga(testo, parametri)` viene da src/dati-sql.js. Ogni chiamata
// a `interroga` apre una connessione (1–2,5 s nella prova del 12/12), quindi ogni azione
// dell'app fa UNA interrogazione sola: più SELECT nello stesso testo, ognuna con la
// colonna `Insieme` che dice a quale gruppo appartiene la riga. Le righe che le procedure
// restituiscono (senza `Insieme`) si ignorano.
//
// I tipi che dati-sql.js ammette sono pochi (NVarChar, Int, TinyInt, Bit, Date,
// DateTime2): gli id degli eventi e gli importi passano come testo, e li converte la procedura.
import { casoErroreDatabaseDecisioni } from './liste-decisioni.js';

// Da dove si legge e con cosa si scrive. Il nome della vista delle commesse sta in UN punto
// solo: le Fatture potrebbero spostarla (`gruppo.…`), e allora si cambia questa riga.
export const VISTA_COMMESSE = 'fatture.VistaCommesse';
export const VISTE = {
  GiriCodifica: 'fatture.GiriCodifica',
  CodaGiro: 'fatture.VistaCoda',
  RigheGiro: 'fatture.VistaRigheGiro',
  DecisioniApp: 'fatture.VistaDecisioni',
  RichiesteGiro: 'fatture.VistaRichieste',
  DaPagare: 'fatture.VistaDaPagare',
  Commesse: VISTA_COMMESSE,
  FasiAmmesse: 'fatture.VistaFasiAmmesse',
};
export const PROCEDURE = { DecisioniApp: 'fatture.ScriviDecisione', RichiesteGiro: 'fatture.ScriviRichiesta' };

// Le colonne lette, vista per vista (il collaudo le cerca nel file SQL).
export const COLONNE = {
  GiriCodifica: ['IdGiro', 'CodiceGiro', 'Tipo', 'ApertoIl', 'AggiornatoIl', 'ChiusoIl', 'EsitoChiusura'],
  CodaGiro: ['IdGiro', 'Chiave', 'Societa', 'Fornitore', 'PartitaIva', 'Numero', 'DataFattura', 'Imponibile', 'Totale', 'Scadenza',
    'ArrivoIl', 'FonteArrivo', 'NomeFile', 'Famiglia', 'Blocco', 'MotivoBlocco', 'Protocollo', 'StatoPagamento', 'StatoFattura', 'RegistrataMatrix',
    'MatrixLettoIl', 'CopiaLeggibile', 'DaGuardare', 'AggiornataIl'],
  RigheGiro: ['IdGiro', 'Chiave', 'NumeroLinea', 'Descrizione', 'Quantita', 'UM', 'Importo', 'Commessa', 'Fase', 'Attivita',
    'Lavorazione', 'FonteProposta', 'Colore', 'Motivo'],
  DecisioniApp: ['IdEvento', 'IdGiro', 'Chiave', 'NumeroLinea', 'Tipo', 'Commessa', 'Fase', 'Attivita', 'Lavorazione', 'Importo',
    'Origine', 'Decisione', 'Motivo', 'Nota', 'Persona', 'IdPersona', 'Quando', 'Dispositivo', 'Recepimento', 'RecepitaIl', 'MotivoRifiuto'],
  RichiesteGiro: ['IdRichiesta', 'Tipo', 'IdGiro', 'Persona', 'IdPersona', 'Quando', 'Stato', 'Esito', 'AggiornataIl'],
  DaPagare: ['Chiave', 'Societa', 'Fornitore', 'Numero', 'DataFattura', 'Scadenza', 'Totale', 'Protocollo',
    'RegistrataMatrix', 'CopiaLeggibile', 'AutorizzataIl', 'IdGiro', 'Commesse'],
  Commesse: ['Codice', 'SceltaInCodifica'],
  FasiAmmesse: ['Commessa', 'Fase'],
};
export const COLONNE_DA_PAGARE = COLONNE.DaPagare;
// La codifica (proposta o già decisa) di ogni fattura in breve, dalle righe del giro: una voce per
// ogni codifica diversa, con quante righe la portano e quali (`Linee`, «1,2,5»), quante rosse e gialle, e il dubbio del giro
// (il testo «dubbio: …» che il giro mette in testa a Motivo). Dalla 0.73.0: l'elenco e il blocco
// mostrano la codifica senza aprire la fattura (Francesco, 22/12/2026).
export const COLONNE_SINTESI = ['Chiave', 'Commessa', 'Fase', 'Attivita', 'Lavorazione', 'FonteProposta', 'Righe', 'Linee', 'Rosse', 'Gialle', 'Dubbio'];
// I parametri delle due procedure, cioè quello che l'app scrive (il collaudo li confronta
// con la firma delle procedure nel file SQL). `CodificaVista` (Fatture, 23/12/2026 09:07) è della procedura nuova, che va
// in linea prima dell'app: con quella di prima ogni autorizzazione dà errore. Va solo con `Autorizzata`: l'`IdEvento` della
// codifica dell'app che la persona ha visto, o testo vuoto se veniva dal giro.
export const SCRITTE = {
  DecisioniApp: ['IdEvento', 'IdGiro', 'Chiave', 'NumeroLinea', 'Tipo', 'Commessa', 'Fase', 'Attivita', 'Lavorazione', 'Importo',
    'Origine', 'Decisione', 'Motivo', 'Nota', 'Persona', 'IdPersona', 'Dispositivo', 'CodificaVista'],
  RichiesteGiro: ['IdRichiesta', 'Tipo', 'IdGiro', 'Persona', 'IdPersona'],
};
// Le misure delle colonne dello schema delle Fatture che l'app riempie da sé.
export const ID_PERSONA_MAX = 80;
export const DISPOSITIVO_MAX = 200;

export const SCHEMA = 'fatture';
export const RICHIESTE_RECENTI = 20;
// Eventi per interrogazione, circa: una fattura non si divide mai (scriviDecisioni).
export const EVENTI_PER_SCRITTURA = 100;
// Gli errori delle procedure delle Fatture: THROW 52000–52999, col motivo in italiano.
export const erroreProcedura = e => Boolean(e) && Number.isInteger(e.number) && e.number >= 52000 && e.number <= 52999;

// Come sono scritte le colonne nel database, per riportarle in una forma sola.
const ORE = new Set(['ApertoIl', 'AggiornatoIl', 'ChiusoIl', 'ArrivoIl', 'MatrixLettoIl', 'AggiornataIl', 'Quando', 'RecepitaIl', 'AutorizzataIl']);
const GIORNI = new Set(['DataFattura', 'Scadenza']);
const NUMERI = new Set(['Imponibile', 'Totale', 'Quantita', 'Importo']);
const isoDi = v => (v instanceof Date ? `${v.toISOString().slice(0, 19)}Z` : v === null || v === undefined || v === '' ? null : String(v));
const giornoDi = v => {
  if (v === null || v === undefined || v === '') return null;
  const d = v instanceof Date ? v : new Date(`${String(v).slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : null;
};
const numeroDi = v => (v === null || v === undefined || v === '' ? null : Number(v));

// Una riga del database nella forma che usa src/giro-fatture.js.
export function rigaDa(r, colonne) {
  const fuori = {};
  for (const c of colonne) {
    const v = r[c];
    if (ORE.has(c)) fuori[c] = isoDi(v);
    else if (GIORNI.has(c)) fuori[c] = giornoDi(v);
    else if (NUMERI.has(c)) fuori[c] = numeroDi(v);
    else if (c === 'RegistrataMatrix' || c === 'SceltaInCodifica') fuori[c] = v === true || v === 1;
    else if (c === 'IdEvento' || c === 'IdRichiesta') fuori[c] = v === null || v === undefined ? null : String(v).toLowerCase();
    else fuori[c] = v === undefined ? null : v;
  }
  return fuori;
}

const elenco = (colonne, alias = '') => colonne.map(c => `${alias}${c}`).join(', ');
const testoOVuoto = v => (v === null || v === undefined || v === '' ? null : String(v));

export function creaArchivioGiroFatture({ interroga }) {
  // Un rifiuto di una procedura (52xxx) è una scrittura rifiutata; src/giro-fatture.js
  // ne trasforma alcuni nel loro esito (giro chiuso, commessa non trovata…).
  function classifica(e, scrittura) {
    e.casoDatabase = erroreProcedura(e) ? 'scrittura_rifiutata' : casoErroreDatabaseDecisioni(e, { scrittura });
    if (scrittura) e.scrittura = true;
    return e;
  }
  async function esegui(testo, parametri, { scrittura = false } = {}) {
    try {
      return (await interroga(testo, parametri)) || { righe: [] };
    } catch (e) {
      if (e && typeof e === 'object') {
        classifica(e, scrittura);
      }
      throw e;
    }
  }
  // Le righe divise per `Insieme`, ognuna nella sua forma.
  const dividi = (righe, forme) => {
    const fuori = Object.fromEntries(Object.keys(forme).map(k => [k, []]));
    for (const r of righe || []) {
      const k = r.Insieme;
      if (forme[k]) fuori[k].push(rigaDa(r, forme[k]));
    }
    return fuori;
  };

  // Il giro da mostrare: quello chiesto, oppure l'aperto più recente, oppure l'ultimo chiuso.
  // Con le righe (`conRighe`) tutte quelle del giro, o solo di una fattura (`chiave`). Le righe
  // portano l'ULTIMA proposta del giro per la fattura (la vista le lega alla coda per Chiave).
  async function quadro({ idGiro = null, conRighe = false, chiave = null } = {}) {
    const testo = [
      'SET NOCOUNT ON;',
      'DECLARE @G int = @IdGiro;',
      `IF @G IS NULL SELECT TOP 1 @G = IdGiro FROM ${VISTE.GiriCodifica} ORDER BY CASE WHEN ChiusoIl IS NULL THEN 0 ELSE 1 END, IdGiro DESC;`,
      `SELECT N'giro' AS Insieme, ${elenco(COLONNE.GiriCodifica)} FROM ${VISTE.GiriCodifica} WHERE IdGiro = @G;`,
      `SELECT N'coda' AS Insieme, ${elenco(COLONNE.CodaGiro)} FROM ${VISTE.CodaGiro} WHERE IdGiro = @G ORDER BY ArrivoIl, NomeFile, Chiave;`,
      `SELECT N'decisione' AS Insieme, ${elenco(COLONNE.DecisioniApp)} FROM ${VISTE.DecisioniApp} WHERE IdGiro = @G ORDER BY Quando, IdEvento;`,
      // Le autorizzazioni dei giri di prima che il giro ha REGISTRATO, per le fatture della coda di
      // questo giro (come VistaDaPagare): una fattura già decisa e registrata non torna «da fare».
      // Solo lettura, sulla stessa vista; quale vale lo dice src/giro-fatture.js (eventiDelGiro).
      `SELECT N'precedente' AS Insieme, ${elenco(COLONNE.DecisioniApp)} FROM ${VISTE.DecisioniApp} WHERE IdGiro <> @G AND Tipo = N'Autorizzazione' AND Recepimento = N'Registrata' AND Chiave IN (SELECT Chiave FROM ${VISTE.CodaGiro} WHERE IdGiro = @G) ORDER BY Quando, IdEvento;`,
      `SELECT TOP ${RICHIESTE_RECENTI} N'richiesta' AS Insieme, ${elenco(COLONNE.RichiesteGiro)} FROM ${VISTE.RichiesteGiro} ORDER BY Quando DESC;`,
      `SELECT N'sintesi' AS Insieme, Chiave, Commessa, Fase, Attivita, Lavorazione, FonteProposta, COUNT(*) AS Righe, STRING_AGG(CONVERT(nvarchar(max), NumeroLinea), N',') WITHIN GROUP (ORDER BY NumeroLinea) AS Linee, SUM(CASE WHEN Colore = N'rosso' THEN 1 ELSE 0 END) AS Rosse, SUM(CASE WHEN Colore = N'giallo' THEN 1 ELSE 0 END) AS Gialle, MAX(CASE WHEN Motivo LIKE N'dubbio:%' THEN Motivo END) AS Dubbio FROM ${VISTE.RigheGiro} WHERE IdGiro = @G GROUP BY Chiave, Commessa, Fase, Attivita, Lavorazione, FonteProposta ORDER BY Chiave, MIN(NumeroLinea);`,
      ...(conRighe ? [`SELECT N'riga' AS Insieme, ${elenco(COLONNE.RigheGiro)} FROM ${VISTE.RigheGiro} WHERE IdGiro = @G${chiave ? ' AND Chiave = @Chiave' : ''} ORDER BY Chiave, NumeroLinea;`] : []),
    ].join('\n');
    const parametri = { IdGiro: { tipo: 'Int', valore: idGiro === null ? null : Number(idGiro) }, ...(chiave ? { Chiave: String(chiave) } : {}) };
    const { righe } = await esegui(testo, parametri);
    const d = dividi(righe, {
      giro: COLONNE.GiriCodifica, coda: COLONNE.CodaGiro, decisione: COLONNE.DecisioniApp, precedente: COLONNE.DecisioniApp, richiesta: COLONNE.RichiesteGiro, riga: COLONNE.RigheGiro, sintesi: COLONNE_SINTESI,
    });
    return {
      giro: d.giro[0] || null, coda: d.coda, decisioni: d.decisione, precedenti: d.precedente, richieste: d.richiesta, righe: d.riga,
      sintesi: d.sintesi.map(r => ({ ...r, Righe: Number(r.Righe) || 0, Rosse: Number(r.Rosse) || 0, Gialle: Number(r.Gialle) || 0 })),
    };
  }

  // Le scelte di fase, attività e lavorazione dallo schema `codifica` (ruolo codifica_lettura), e
  // le commesse che si scelgono in codifica (VISTA_COMMESSE, SceltaInCodifica = 1: un «altro
  // nome» come SNZ non si sceglie, si sceglie il codice principale). Le fasi ammesse per commessa
  // (52013 della procedura) solo se la vista c'è: se manca, `fasiAmmesse` è vuoto e decide la procedura.
  async function scelte() {
    const testo = [
      'SET NOCOUNT ON;',
      "SELECT N'fase' AS Insieme, Nome AS Fase, Ordine, Ambito FROM codifica.Fasi WHERE InUso = 1 AND NelMaster = 1 ORDER BY Ordine;",
      "SELECT N'attivita' AS Insieme, Fase, Nome AS Attivita, Ordine FROM codifica.Attivita WHERE InUso = 1 AND NelMaster = 1 ORDER BY Fase, Ordine;",
      "SELECT N'lavorazione' AS Insieme, Fase, Attivita, Codice, Nome, UM FROM codifica.VistaLavorazioni WHERE InUso = 1 AND NelMaster = 1 ORDER BY Fase, Attivita, Codice;",
      `SELECT N'commessa' AS Insieme, ${elenco(COLONNE.Commesse)} FROM ${VISTA_COMMESSE} WHERE SceltaInCodifica = 1 ORDER BY Codice;`,
      `IF OBJECT_ID(N'${VISTE.FasiAmmesse}') IS NOT NULL SELECT N'ammessa' AS Insieme, ${elenco(COLONNE.FasiAmmesse)} FROM ${VISTE.FasiAmmesse};`,
    ].join('\n');
    const { righe } = await esegui(testo, {});
    const d = dividi(righe, {
      fase: ['Fase', 'Ordine', 'Ambito'], attivita: ['Fase', 'Attivita', 'Ordine'], lavorazione: ['Fase', 'Attivita', 'Codice', 'Nome', 'UM'], commessa: COLONNE.Commesse, ammessa: COLONNE.FasiAmmesse,
    });
    return {
      fasi: d.fase.map(r => r.Fase),
      // Le fasi di ambito «generale» del master: le sole che si scelgono su UFF (18/12/2026).
      fasiGenerali: d.fase.filter(r => r.Ambito === 'generale').map(r => r.Fase),
      attivita: d.attivita.map(r => ({ fase: r.Fase, nome: r.Attivita })),
      lavorazioni: d.lavorazione.map(r => ({ fase: r.Fase, attivita: r.Attivita, codice: String(r.Codice || '').trim(), nome: r.Nome, um: r.UM || '' })),
      commesse: d.commessa.filter(r => r.SceltaInCodifica).map(r => String(r.Codice || '').trim()).filter(Boolean),
      fasiAmmesse: d.ammessa.map(r => ({ commessa: String(r.Commessa || '').trim(), fase: r.Fase })),
    };
  }

  // Gli eventi di più fatture in UNA interrogazione, con UNA transazione per fattura (23/12/2026): tutti gli eventi di
  // una fattura o nessuno, e una rifiutata non ferma le altre. Gli eventi viaggiano in un parametro solo, in JSON: coi
  // parametri uno per uno una fattura con più di 120 righe divise passerebbe i 2.100 di SQL Server e andrebbe spezzata.
  // Con XACT_ABORT un THROW lascia la transazione da annullare: il CATCH fa ROLLBACK prima di scrivere l'esito, e
  // @Esiti, che è una variabile, resta. Torna una riga per fattura: quante scritte, o il numero e il testo dell'errore.
  // La procedura non riscrive un id già scritto: le scritte sono quelle che la vista ha dopo meno quelle di prima.
  // `CodificaVista` si passa solo se c'è (le autorizzazioni): testo vuoto e NULL per la procedura sono due cose diverse.
  const TIPO_JSON = c => (c === 'IdGiro' || c === 'NumeroLinea' ? 'int' : 'nvarchar(max)');
  const argomenti = colonne => colonne.map(c => `@${c} = @${c}`).join(', ');
  const SENZA_VISTA = SCRITTE.DecisioniApp.filter(c => c !== 'CodificaVista');
  const TESTO_DECISIONI = [
    'SET NOCOUNT ON; SET XACT_ABORT ON;',
    `DECLARE @Ev TABLE (N int PRIMARY KEY, Gruppo int NOT NULL, ${SCRITTE.DecisioniApp.map(c => `${c} ${TIPO_JSON(c)} NULL`).join(', ')});`,
    `INSERT INTO @Ev (N, Gruppo, ${elenco(SCRITTE.DecisioniApp)}) SELECT N, Gruppo, ${elenco(SCRITTE.DecisioniApp)} FROM OPENJSON(@Eventi) WITH (N int, Gruppo int, ${SCRITTE.DecisioniApp.map(c => `${c} ${TIPO_JSON(c)}`).join(', ')});`,
    'DECLARE @Esiti TABLE (Gruppo int PRIMARY KEY, Scritte int NOT NULL, Numero int NULL, Messaggio nvarchar(2048) NULL);',
    `DECLARE ${SCRITTE.DecisioniApp.map(c => `@${c} ${TIPO_JSON(c)}`).join(', ')};`,
    'DECLARE @G int = 0, @UltimoG int = (SELECT MAX(Gruppo) FROM @Ev), @N int, @UltimoN int, @Prima int, @Dopo int;',
    'WHILE @G <= @UltimoG',
    'BEGIN',
    '  BEGIN TRY',
    '    SELECT @N = MIN(N), @UltimoN = MAX(N) FROM @Ev WHERE Gruppo = @G;',
    '    BEGIN TRANSACTION;',
    `    SELECT @Prima = COUNT(*) FROM ${VISTE.DecisioniApp} WHERE IdEvento IN (SELECT TRY_CONVERT(uniqueidentifier, IdEvento) FROM @Ev WHERE Gruppo = @G);`,
    '    WHILE @N <= @UltimoN',
    '    BEGIN',
    `      SELECT ${SCRITTE.DecisioniApp.map(c => `@${c} = ${c}`).join(', ')} FROM @Ev WHERE N = @N;`,
    `      IF @CodificaVista IS NULL EXEC ${PROCEDURE.DecisioniApp} ${argomenti(SENZA_VISTA)};`,
    `      ELSE EXEC ${PROCEDURE.DecisioniApp} ${argomenti(SCRITTE.DecisioniApp)};`,
    '      SET @N += 1;',
    '    END;',
    `    SELECT @Dopo = COUNT(*) FROM ${VISTE.DecisioniApp} WHERE IdEvento IN (SELECT TRY_CONVERT(uniqueidentifier, IdEvento) FROM @Ev WHERE Gruppo = @G);`,
    '    COMMIT TRANSACTION;',
    '    INSERT INTO @Esiti (Gruppo, Scritte) VALUES (@G, @Dopo - @Prima);',
    '  END TRY',
    '  BEGIN CATCH',
    '    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;',
    '    INSERT INTO @Esiti (Gruppo, Scritte, Numero, Messaggio) VALUES (@G, 0, ERROR_NUMBER(), ERROR_MESSAGE());',
    '  END CATCH;',
    '  SET @G += 1;',
    'END;',
    "SELECT N'esito' AS Insieme, Gruppo, Scritte, Numero, Messaggio FROM @Esiti ORDER BY Gruppo;",
  ].join('\n');
  const eventiInJson = fatture => JSON.stringify(fatture.flatMap((f, Gruppo) => f.eventi.map(ev => ({ Gruppo, ev }))).map(({ Gruppo, ev }, N) => ({
    N, Gruppo,
    ...Object.fromEntries(SCRITTE.DecisioniApp.map((c) => {
      const v = ev[c];
      if (c === 'CodificaVista') return [c, v === null || v === undefined ? null : String(v)];
      if (TIPO_JSON(c) === 'int') return [c, v === null || v === undefined || v === '' ? null : Number(v)];
      return [c, testoOVuoto(v)];
    })),
  })));

  // Gli eventi divisi per fattura (`Chiave`), in richieste da circa EVENTI_PER_SCRITTURA eventi: una fattura non si divide
  // mai, e una più lunga va da sola. Restituisce { scritte, errori: [{ chiave, errore }] }: una voce per ogni fattura non
  // scritta. Se cade una richiesta dopo che altre sono passate, le sue fatture e quelle che restano hanno quell'errore (non
  // si sa se sono scritte: la ripetizione con lo stesso id lo dice); se cade la prima, l'errore è di tutta la chiamata.
  async function scriviDecisioni(eventi) {
    const per = new Map();
    for (const ev of eventi) { if (!per.has(ev.Chiave)) per.set(ev.Chiave, { chiave: ev.Chiave, eventi: [] }); per.get(ev.Chiave).eventi.push(ev); }
    const richieste = [];
    let quanti = 0;
    for (const f of per.values()) {
      if (!richieste.length || quanti + f.eventi.length > EVENTI_PER_SCRITTURA) { richieste.push([]); quanti = 0; }
      richieste[richieste.length - 1].push(f);
      quanti += f.eventi.length;
    }
    let scritte = 0;
    const errori = [];
    for (let i = 0; i < richieste.length; i += 1) {
      let righe;
      try {
        ({ righe } = await esegui(TESTO_DECISIONI, { Eventi: eventiInJson(richieste[i]) }, { scrittura: true }));
      } catch (errore) {
        if (i === 0) throw errore;
        errori.push(...richieste.slice(i).flat().map(f => ({ chiave: f.chiave, errore })));
        break;
      }
      const esiti = new Map((righe || []).filter(r => r.Insieme === 'esito').map(r => [Number(r.Gruppo), r]));
      richieste[i].forEach((f, n) => {
        const r = esiti.get(n);
        if (r && (r.Numero === null || r.Numero === undefined)) { scritte += Number(r.Scritte) || 0; return; }
        const errore = Object.assign(new Error(r ? String(r.Messaggio || '') : 'ScriviDecisione: nessun esito per la fattura'), r ? { number: Number(r.Numero) } : {});
        errori.push({ chiave: f.chiave, errore: classifica(errore, true) });
      });
    }
    return { scritte, errori };
  }

  // Una richiesta al giro: una riga sola, nella sua transazione.
  async function scriviRichiesta(r) {
    const parametri = Object.fromEntries(SCRITTE.RichiesteGiro.map(c => [c, c === 'IdGiro'
      ? { tipo: 'Int', valore: r[c] === null || r[c] === undefined || r[c] === '' ? null : Number(r[c]) } : testoOVuoto(r[c])]));
    const quante = `(SELECT COUNT(*) FROM ${VISTE.RichiesteGiro} WHERE IdRichiesta = TRY_CONVERT(uniqueidentifier, @IdRichiesta))`;
    const testo = [
      'SET NOCOUNT ON; SET XACT_ABORT ON;',
      `DECLARE @Prima int = ${quante};`,
      'BEGIN TRANSACTION;',
      `EXEC ${PROCEDURE.RichiesteGiro} ${argomenti(SCRITTE.RichiesteGiro)};`,
      'COMMIT TRANSACTION;',
      `SELECT N'esito' AS Insieme, ${quante} - @Prima AS Scritte;`,
    ].join('\n');
    const e = await esegui(testo, parametri, { scrittura: true });
    const esito = (e.righe || []).find(x => x.Insieme === 'esito');
    return esito ? Number(esito.Scritte) || 0 : 0;
  }

  // Le «Da pagare» e quante autorizzazioni aspettano ancora la registrazione del giro.
  async function daPagare() {
    const testo = [
      'SET NOCOUNT ON;',
      `SELECT N'pagare' AS Insieme, ${elenco(COLONNE.DaPagare)} FROM ${VISTE.DaPagare} ORDER BY Societa, Scadenza, Fornitore, Numero;`,
      `SELECT N'attesa' AS Insieme, COUNT(DISTINCT Chiave) AS Quante FROM ${VISTE.DecisioniApp} WHERE Tipo = N'Autorizzazione' AND Decisione = N'Autorizzata' AND Recepimento = N'Nuova';`,
    ].join('\n');
    const { righe } = await esegui(testo, {});
    const d = dividi(righe, { pagare: COLONNE.DaPagare, attesa: ['Quante'] });
    return { righe: d.pagare, inRegistrazione: Number((d.attesa[0] || {}).Quante || 0) };
  }

  // Il collegamento alla copia leggibile di una fattura (dall'ultima coda che la porta) e se
  // è fra le «Da pagare»: serve al controllo di chi può leggerla. Una «Da pagare» mai passata
  // da una coda (autorizzata nel registro delle Fatture) porta il collegamento nella vista.
  async function copiaDi(chiave) {
    const testo = [
      'SET NOCOUNT ON;',
      `SELECT TOP 1 N'coda' AS Insieme, IdGiro, CopiaLeggibile FROM ${VISTE.CodaGiro} WHERE Chiave = @Chiave ORDER BY IdGiro DESC;`,
      `SELECT N'pagare' AS Insieme, Chiave, CopiaLeggibile FROM ${VISTE.DaPagare} WHERE Chiave = @Chiave;`,
    ].join('\n');
    const { righe } = await esegui(testo, { Chiave: String(chiave) });
    const d = dividi(righe, { coda: ['IdGiro', 'CopiaLeggibile'], pagare: ['Chiave', 'CopiaLeggibile'] });
    const [coda] = d.coda;
    const [pagare] = d.pagare;
    if (!coda && !pagare) return null;
    return { idGiro: coda ? coda.IdGiro : null, collegamento: (coda && coda.CopiaLeggibile) || (pagare && pagare.CopiaLeggibile) || '', daPagare: Boolean(pagare) };
  }

  return { modalita: 'database', quadro, scelte, scriviDecisioni, scriviRichiesta, daPagare, copiaDi };
}
