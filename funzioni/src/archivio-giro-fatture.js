// L'archivio del giro di codifica e autorizzazione delle fatture (dalla 0.71.0): l'UNICO
// file che conosce le tabelle dello schema `fatture` e le viste dello schema `codifica`.
// Se le Fatture cambiano nomi o colonne (il disegno è loro: funzioni/strumenti/
// GiroFattureDatabase.sql è la bozza dell'app), si cambia qui e basta.
//
// Niente rete qui: `interroga(testo, parametri)` viene da src/dati-sql.js. Ogni chiamata
// a `interroga` apre una connessione (1–2,5 s nella prova del 12/12), quindi ogni azione
// dell'app fa UNA interrogazione sola: più SELECT nello stesso testo, ognuna con la
// colonna `Insieme` che dice a quale gruppo appartiene la riga.
//
// I tipi che dati-sql.js ammette sono pochi (NVarChar, Int, TinyInt, Bit, Date,
// DateTime2): gli id degli eventi (uniqueidentifier) e gli importi (decimal) passano come
// testo e si convertono nel testo SQL con CAST, senza toccare dati-sql.js.
import { casoErroreDatabaseDecisioni } from './liste-decisioni.js';

// Le colonne lette e scritte, tabella per tabella (il collaudo le confronta col file SQL).
// Le commesse del gruppo, storiche comprese, con le spese generali (UFF): l'anagrafica della skill
// ll-italia (§2, «Portafoglio commesse»), SNZ come altro nome di SNZ2.1. Nel database non c'è
// ancora una tabella delle commesse: quando lo schema `fatture` delle Fatture la porta, si legge di
// lì e questo elenco si toglie. Una commessa nuova si aggiunge qui solo se Francesco la registra.
export const COMMESSE_DEL_GRUPPO = Object.freeze([
  'ALB', 'BRD', 'BRU', 'CMC128', 'CND', 'DMC', 'LNC', 'MAR', 'MGT', 'MNG', 'MRS', 'SNU', 'SNZ', 'SNZ2.1', 'SNZ2.2', 'TN1', 'UFF',
]);

export const COLONNE = {
  GiriCodifica: ['IdGiro', 'Tipo', 'ApertoIl', 'AggiornatoIl', 'ChiusoIl', 'EsitoChiusura'],
  CodaGiro: ['IdGiro', 'Chiave', 'Societa', 'Fornitore', 'PartitaIva', 'Numero', 'DataFattura', 'Imponibile', 'Totale', 'Scadenza',
    'ArrivoIl', 'FonteArrivo', 'NomeFile', 'Famiglia', 'Blocco', 'MotivoBlocco', 'Protocollo', 'StatoPagamento', 'RegistrataMatrix',
    'MatrixLettoIl', 'CopiaLeggibile', 'DaGuardare', 'AggiornataIl'],
  RigheGiro: ['IdGiro', 'Chiave', 'NumeroLinea', 'Descrizione', 'Quantita', 'UM', 'Importo', 'Commessa', 'Fase', 'Attivita',
    'Lavorazione', 'FonteProposta', 'Colore', 'Motivo'],
  DecisioniApp: ['IdEvento', 'IdGiro', 'Chiave', 'NumeroLinea', 'Tipo', 'Commessa', 'Fase', 'Attivita', 'Lavorazione', 'Importo',
    'Origine', 'Decisione', 'Motivo', 'Nota', 'Persona', 'IdPersona', 'Quando', 'Dispositivo', 'Recepimento', 'RecepitaIl', 'MotivoRifiuto'],
  RichiesteGiro: ['IdRichiesta', 'Tipo', 'IdGiro', 'Persona', 'IdPersona', 'Quando', 'Stato', 'Esito', 'AggiornataIl'],
};
// Le colonne che l'app scrive (il GRANT INSERT a fatture_app nel file SQL).
export const SCRITTE = {
  DecisioniApp: ['IdEvento', 'IdGiro', 'Chiave', 'NumeroLinea', 'Tipo', 'Commessa', 'Fase', 'Attivita', 'Lavorazione', 'Importo',
    'Origine', 'Decisione', 'Motivo', 'Nota', 'Persona', 'IdPersona', 'Dispositivo'],
  RichiesteGiro: ['IdRichiesta', 'Tipo', 'IdGiro', 'Persona', 'IdPersona'],
};
export const COLONNE_DA_PAGARE = ['Chiave', 'Societa', 'Fornitore', 'Numero', 'DataFattura', 'Scadenza', 'Totale', 'Protocollo',
  'RegistrataMatrix', 'CopiaLeggibile', 'AutorizzataIl', 'IdGiro', 'Commesse'];

export const SCHEMA = 'fatture';
export const RICHIESTE_RECENTI = 20;
// Eventi per interrogazione: 17 parametri l'uno, SQL Server ne accetta 2.100.
export const EVENTI_PER_SCRITTURA = 100;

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
    else if (c === 'RegistrataMatrix') fuori[c] = v === true || v === 1;
    else if (c === 'IdEvento' || c === 'IdRichiesta') fuori[c] = v === null || v === undefined ? null : String(v).toLowerCase();
    else fuori[c] = v === undefined ? null : v;
  }
  return fuori;
}

const elenco = (colonne, alias = '') => colonne.map(c => `${alias}${c}`).join(', ');

export function creaArchivioGiroFatture({ interroga }) {
  async function esegui(testo, parametri, { scrittura = false } = {}) {
    try {
      return (await interroga(testo, parametri)) || { righe: [] };
    } catch (e) {
      if (e && typeof e === 'object') {
        e.casoDatabase = casoErroreDatabaseDecisioni(e, { scrittura });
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
  // Con le righe (`conRighe`) tutte quelle del giro, o solo di una fattura (`chiave`).
  async function quadro({ idGiro = null, conRighe = false, chiave = null } = {}) {
    const testo = [
      'SET NOCOUNT ON;',
      'DECLARE @G int = @IdGiro;',
      'IF @G IS NULL SELECT TOP 1 @G = IdGiro FROM fatture.GiriCodifica ORDER BY CASE WHEN ChiusoIl IS NULL THEN 0 ELSE 1 END, IdGiro DESC;',
      `SELECT N'giro' AS Insieme, ${elenco(COLONNE.GiriCodifica)} FROM fatture.GiriCodifica WHERE IdGiro = @G;`,
      `SELECT N'coda' AS Insieme, ${elenco(COLONNE.CodaGiro)} FROM fatture.CodaGiro WHERE IdGiro = @G ORDER BY ArrivoIl, NomeFile, Chiave;`,
      `SELECT N'decisione' AS Insieme, ${elenco(COLONNE.DecisioniApp)} FROM fatture.DecisioniApp WHERE IdGiro = @G ORDER BY Quando, IdEvento;`,
      `SELECT TOP ${RICHIESTE_RECENTI} N'richiesta' AS Insieme, ${elenco(COLONNE.RichiesteGiro)} FROM fatture.RichiesteGiro ORDER BY Quando DESC;`,
      "SELECT N'conteggio' AS Insieme, Chiave, COUNT(*) AS Righe FROM fatture.RigheGiro WHERE IdGiro = @G GROUP BY Chiave;",
      ...(conRighe ? [`SELECT N'riga' AS Insieme, ${elenco(COLONNE.RigheGiro)} FROM fatture.RigheGiro WHERE IdGiro = @G${chiave ? ' AND Chiave = @Chiave' : ''} ORDER BY Chiave, NumeroLinea;`] : []),
    ].join('\n');
    const parametri = { IdGiro: { tipo: 'Int', valore: idGiro === null ? null : Number(idGiro) }, ...(chiave ? { Chiave: String(chiave) } : {}) };
    const { righe } = await esegui(testo, parametri);
    const d = dividi(righe, {
      giro: COLONNE.GiriCodifica, coda: COLONNE.CodaGiro, decisione: COLONNE.DecisioniApp, richiesta: COLONNE.RichiesteGiro, riga: COLONNE.RigheGiro, conteggio: ['Chiave', 'Righe'],
    });
    return {
      giro: d.giro[0] || null, coda: d.coda, decisioni: d.decisione, richieste: d.richiesta, righe: d.riga,
      righePerFattura: Object.fromEntries(d.conteggio.map(r => [r.Chiave, Number(r.Righe) || 0])),
    };
  }

  // Le scelte di fase, attività e lavorazione dallo schema `codifica` (ruolo codifica_lettura), e
  // le commesse del gruppo (COMMESSE_DEL_GRUPPO, finché il database non ha la sua tabella).
  async function scelte() {
    const testo = [
      'SET NOCOUNT ON;',
      "SELECT N'fase' AS Insieme, Nome AS Fase, Ordine FROM codifica.Fasi WHERE InUso = 1 AND NelMaster = 1 ORDER BY Ordine;",
      "SELECT N'attivita' AS Insieme, Fase, Nome AS Attivita, Ordine FROM codifica.Attivita WHERE InUso = 1 AND NelMaster = 1 ORDER BY Fase, Ordine;",
      "SELECT N'lavorazione' AS Insieme, Fase, Attivita, Codice, Nome, UM FROM codifica.VistaLavorazioni WHERE InUso = 1 AND NelMaster = 1 ORDER BY Fase, Attivita, Codice;",
    ].join('\n');
    const { righe } = await esegui(testo, {});
    const d = dividi(righe, { fase: ['Fase', 'Ordine'], attivita: ['Fase', 'Attivita', 'Ordine'], lavorazione: ['Fase', 'Attivita', 'Codice', 'Nome', 'UM'] });
    return {
      fasi: d.fase.map(r => r.Fase),
      attivita: d.attivita.map(r => ({ fase: r.Fase, nome: r.Attivita })),
      lavorazioni: d.lavorazione.map(r => ({ fase: r.Fase, attivita: r.Attivita, codice: String(r.Codice || '').trim(), nome: r.Nome, um: r.UM || '' })),
      commesse: [...COMMESSE_DEL_GRUPPO],
    };
  }

  // Gli eventi, in blocchi da EVENTI_PER_SCRITTURA, ognuno in una transazione: un id già
  // scritto non si riscrive (la stessa azione ripetuta non fa doppioni). Restituisce le
  // righe scritte davvero.
  async function scriviDecisioni(eventi) {
    let scritte = 0;
    for (let i = 0; i < eventi.length; i += EVENTI_PER_SCRITTURA) {
      const blocco = eventi.slice(i, i + EVENTI_PER_SCRITTURA);
      const parametri = {};
      const pezzi = blocco.map((ev, n) => {
        const nomi = SCRITTE.DecisioniApp.map(c => `${c}_${n}`);
        SCRITTE.DecisioniApp.forEach((c, k) => {
          const v = ev[c];
          if (c === 'IdGiro' || c === 'NumeroLinea') parametri[nomi[k]] = { tipo: 'Int', valore: Number(v) };
          else parametri[nomi[k]] = v === null || v === undefined || v === '' ? null : String(v);
        });
        const valori = SCRITTE.DecisioniApp.map((c, k) => {
          if (c === 'IdEvento') return `CAST(@${nomi[k]} AS uniqueidentifier)`;
          if (c === 'Importo') return `CAST(@${nomi[k]} AS decimal(14,2))`;
          return `@${nomi[k]}`;
        });
        return `INSERT INTO fatture.DecisioniApp (${SCRITTE.DecisioniApp.join(', ')}) SELECT ${valori.join(', ')} `
          + `WHERE NOT EXISTS (SELECT 1 FROM fatture.DecisioniApp WHERE IdEvento = CAST(@IdEvento_${n} AS uniqueidentifier));`;
      });
      const testo = ['SET XACT_ABORT ON;', 'BEGIN TRANSACTION;', ...pezzi, 'COMMIT TRANSACTION;'].join('\n');
      const r = await esegui(testo, parametri, { scrittura: true });
      scritte += Number.isInteger(r.righeToccate) ? r.righeToccate : 0;
    }
    return scritte;
  }

  async function scriviRichiesta(r) {
    const testo = `INSERT INTO fatture.RichiesteGiro (${SCRITTE.RichiesteGiro.join(', ')}) `
      + 'SELECT CAST(@IdRichiesta AS uniqueidentifier), @Tipo, @IdGiro, @Persona, @IdPersona '
      + 'WHERE NOT EXISTS (SELECT 1 FROM fatture.RichiesteGiro WHERE IdRichiesta = CAST(@IdRichiesta AS uniqueidentifier));';
    const parametri = {
      IdRichiesta: String(r.IdRichiesta), Tipo: String(r.Tipo), IdGiro: { tipo: 'Int', valore: r.IdGiro === null || r.IdGiro === undefined ? null : Number(r.IdGiro) },
      Persona: String(r.Persona), IdPersona: String(r.IdPersona),
    };
    const e = await esegui(testo, parametri, { scrittura: true });
    return Number.isInteger(e.righeToccate) ? e.righeToccate : 0;
  }

  // Le «Da pagare» e quante autorizzazioni aspettano ancora la registrazione del giro.
  async function daPagare() {
    const testo = [
      'SET NOCOUNT ON;',
      `SELECT N'pagare' AS Insieme, ${elenco(COLONNE_DA_PAGARE)} FROM fatture.VistaDaPagare ORDER BY Societa, Scadenza, Fornitore, Numero;`,
      "SELECT N'attesa' AS Insieme, COUNT(DISTINCT Chiave) AS Quante FROM fatture.DecisioniApp WHERE Tipo = N'Autorizzazione' AND Decisione = N'Autorizzata' AND Recepimento = N'Nuova';",
    ].join('\n');
    const { righe } = await esegui(testo, {});
    const d = dividi(righe, { pagare: COLONNE_DA_PAGARE, attesa: ['Quante'] });
    return { righe: d.pagare, inRegistrazione: Number((d.attesa[0] || {}).Quante || 0) };
  }

  // Il collegamento alla copia leggibile di una fattura (dall'ultima coda che la porta) e se
  // è fra le «Da pagare»: serve al controllo di chi può leggerla.
  async function copiaDi(chiave) {
    const testo = [
      'SET NOCOUNT ON;',
      "SELECT TOP 1 N'coda' AS Insieme, IdGiro, CopiaLeggibile FROM fatture.CodaGiro WHERE Chiave = @Chiave ORDER BY IdGiro DESC;",
      "SELECT N'pagare' AS Insieme, Chiave FROM fatture.VistaDaPagare WHERE Chiave = @Chiave;",
    ].join('\n');
    const { righe } = await esegui(testo, { Chiave: String(chiave) });
    const d = dividi(righe, { coda: ['IdGiro', 'CopiaLeggibile'], pagare: ['Chiave'] });
    return d.coda[0] ? { idGiro: d.coda[0].IdGiro, collegamento: d.coda[0].CopiaLeggibile || '', daPagare: d.pagare.length > 0 } : null;
  }

  return { modalita: 'database', quadro, scelte, scriviDecisioni, scriviRichiesta, daPagare, copiaDi };
}
