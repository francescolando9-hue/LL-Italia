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
    'ArrivoIl', 'FonteArrivo', 'NomeFile', 'Famiglia', 'Blocco', 'MotivoBlocco', 'Protocollo', 'StatoPagamento', 'RegistrataMatrix',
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
// con la firma delle procedure nel file SQL).
export const SCRITTE = {
  DecisioniApp: ['IdEvento', 'IdGiro', 'Chiave', 'NumeroLinea', 'Tipo', 'Commessa', 'Fase', 'Attivita', 'Lavorazione', 'Importo',
    'Origine', 'Decisione', 'Motivo', 'Nota', 'Persona', 'IdPersona', 'Dispositivo'],
  RichiesteGiro: ['IdRichiesta', 'Tipo', 'IdGiro', 'Persona', 'IdPersona'],
};
// Le misure delle colonne dello schema delle Fatture che l'app riempie da sé.
export const ID_PERSONA_MAX = 80;
export const DISPOSITIVO_MAX = 200;

export const SCHEMA = 'fatture';
export const RICHIESTE_RECENTI = 20;
// Eventi per interrogazione: 17 parametri l'uno, SQL Server ne accetta 2.100.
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
  async function esegui(testo, parametri, { scrittura = false } = {}) {
    try {
      return (await interroga(testo, parametri)) || { righe: [] };
    } catch (e) {
      if (e && typeof e === 'object') {
        // Un rifiuto di una procedura (52xxx) è una scrittura rifiutata; src/giro-fatture.js
        // ne trasforma alcuni nel loro esito (giro chiuso, commessa non trovata…).
        e.casoDatabase = erroreProcedura(e) ? 'scrittura_rifiutata' : casoErroreDatabaseDecisioni(e, { scrittura });
        if (scrittura) e.scrittura = true;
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

  // Un blocco di chiamate a una procedura in UNA interrogazione e in una transazione (tutto o
  // niente: una procedura che si ferma annulla il blocco). La procedura non riscrive un id già
  // scritto: le righe nuove sono quelle che la vista ha dopo meno quelle che aveva prima.
  function bloccoDiProcedura(procedura, vista, colonnaId, righe, tipi) {
    const parametri = {};
    const ids = [];
    const chiamate = righe.map((r, n) => {
      const argomenti = SCRITTE[tipi].map((c) => {
        const nome = `${c}_${n}`;
        const v = r[c];
        if (c === 'IdGiro' || c === 'NumeroLinea') parametri[nome] = { tipo: 'Int', valore: v === null || v === undefined || v === '' ? null : Number(v) };
        else parametri[nome] = testoOVuoto(v);
        return `@${c} = @${nome}`;
      });
      ids.push(`(TRY_CONVERT(uniqueidentifier, @${colonnaId}_${n}))`);
      return `EXEC ${procedura} ${argomenti.join(', ')};`;
    });
    const testo = [
      'SET NOCOUNT ON; SET XACT_ABORT ON;',
      'DECLARE @Ids TABLE (Id uniqueidentifier NULL);',
      `INSERT INTO @Ids (Id) VALUES ${ids.join(', ')};`,
      `DECLARE @Prima int = (SELECT COUNT(*) FROM ${vista} WHERE ${colonnaId} IN (SELECT Id FROM @Ids));`,
      'BEGIN TRANSACTION;',
      ...chiamate,
      'COMMIT TRANSACTION;',
      `SELECT N'esito' AS Insieme, (SELECT COUNT(*) FROM ${vista} WHERE ${colonnaId} IN (SELECT Id FROM @Ids)) - @Prima AS Scritte;`,
    ].join('\n');
    return { testo, parametri };
  }
  const scritteDa = (righe) => {
    const r = (righe || []).find(x => x.Insieme === 'esito');
    return r ? Number(r.Scritte) || 0 : 0;
  };

  // Gli eventi, in blocchi da EVENTI_PER_SCRITTURA. Restituisce le righe scritte davvero.
  async function scriviDecisioni(eventi) {
    let scritte = 0;
    for (let i = 0; i < eventi.length; i += EVENTI_PER_SCRITTURA) {
      const blocco = eventi.slice(i, i + EVENTI_PER_SCRITTURA);
      const { testo, parametri } = bloccoDiProcedura(PROCEDURE.DecisioniApp, VISTE.DecisioniApp, 'IdEvento', blocco, 'DecisioniApp');
      const r = await esegui(testo, parametri, { scrittura: true });
      scritte += scritteDa(r.righe);
    }
    return scritte;
  }

  async function scriviRichiesta(r) {
    const { testo, parametri } = bloccoDiProcedura(PROCEDURE.RichiesteGiro, VISTE.RichiesteGiro, 'IdRichiesta', [r], 'RichiesteGiro');
    const e = await esegui(testo, parametri, { scrittura: true });
    return scritteDa(e.righe);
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
