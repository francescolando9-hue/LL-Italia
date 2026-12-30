// L'archivio dei SAL sul database (passo «SAL» del piano dei dati): le sei tabelle dello schema
// `sal` al posto delle sei liste di SharePoint. Stessa interfaccia di `creaListeSal`
// (src/liste-sal.js): src/sal.js non sa quale dei due ha davanti.
//
// Interruttore: impostazione SAL_ARCHIVIO della Function App.
//   assente, vuota o `lista`  le liste, e resta tutto com'è (SAL_LISTE sceglie fra vere e gemelle);
//   `fermo`                   si legge dalle liste e non si scrive: 503 `archivio_fermo`. È per la sera
//                             del cambio, fra l'ultima copia e l'accensione del database;
//   `database`                le sei tabelle;
//   qualunque altro valore    503 `archivio_non_valido` su letture e scritture, senza chiamare
//                             nessuno: un refuso dopo il cambio riporterebbe l'app sulle liste vecchie.
// Una casa sola: letture e scritture si spostano insieme. Se il database non risponde lo si dice:
// NESSUN ripiego sulla lista, che dopo il cambio è ferma e mostrerebbe dati vecchi.
//
// Restano su SharePoint, con qualunque archivio, la cartella EmissioniSal con la posta e i PDF
// inviati (`posta`: le funzioni di creaListeSal) e, nel loro archivio, le correzioni
// (src/correzioni-sal.js).
//
// Tabelle e procedure le tiene l'area SAL; qui se ne usano i nomi, e il collaudo li confronta con
// un estratto del suo script (collaudi/estratto-tabelle-sal.json). L'app legge le sei tabelle e
// scrive SOLO con sal.ScriviValidazione e sal.ScriviRichiesta: nessun INSERT, UPDATE o DELETE.
//
// Qui non c'è nessun modo di arrivare alla rete: `interroga(testo, parametri)` viene da
// src/dati-sql.js, l'unico punto d'accesso al database. Ogni chiamata apre una connessione:
// per questo le letture si raggruppano (le righe di tutti i conteggi dell'elenco in una sola).
import { createHash, randomUUID } from 'node:crypto';
import { casoErroreDatabaseDecisioni } from './liste-decisioni.js';
import {
  CAMPI, CAMPI_DECISIONE, CAMPI_INVIO, CAMPO_FORNITORE, CHIAVI_PER_FILTRO, COLONNA_PAGAMENTO, MASSIMI, TIPO_INVIO,
} from './liste-sal.js';

export const IMPOSTAZIONE_ARCHIVIO = 'SAL_ARCHIVIO';
export function archivioSalDa(v) {
  const x = String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  if (x === '') return 'lista';
  return ['lista', 'fermo', 'database'].includes(x) ? x : 'sconosciuto';
}

// La tabella di ogni lista e la colonna che prende il posto di `Title`.
export const TABELLE = {
  conteggi: { nome: 'Conteggi', titolo: 'ChiaveConteggio' },
  righe: { nome: 'RigheConteggi', titolo: 'ChiaveRiga' },
  validazioni: { nome: 'Validazioni', titolo: 'IdEvento' },
  richieste: { nome: 'Richieste', titolo: 'ChiaveConteggio' },
  sospese: { nome: 'RigheSospese', titolo: 'IdRegistro' },
  emessi: { nome: 'Emessi', titolo: 'NomeFile' },
};
// Quante chiavi in una lettura sola (SQL Server ammette 2.100 parametri per richiesta).
export const CHIAVI_PER_LETTURA = 500;
const RILETTURA_CAMPI_MS = 10 * 60 * 1000;
// Le colonne solo giorno (`date`): escono a mezzogiorno UTC, come le scrive il giro nelle liste,
// così il giorno italiano è lo stesso.
const GIORNI = ['PeriodoDa', 'PeriodoA', 'DataSal'];
// SQL Server: valore già presente in una colonna unica; procedura che non c'è.
const CHIAVE_DOPPIA = new Set([2601, 2627]);
const PROCEDURA_ASSENTE = 2812;

const colonnaDi = (quale, campo) => (campo === 'Title' ? TABELLE[quale].titolo : campo);
const tabellaDi = quale => `sal.${TABELLE[quale].nome}`;

function valoreDaDatabase(campo, v) {
  if (v === null || v === undefined) return null;
  if (GIORNI.includes(campo)) return `${(v instanceof Date ? v.toISOString() : String(v)).slice(0, 10)}T12:00:00Z`;
  // Le ore al secondo, troncate, come SharePoint e come le rilegge il giro dei SAL. Deve restare
  // uguale al giro: fra due validazioni della stessa riga nello stesso secondo vince per tutti e due
  // il `Title` più alto; coi millesimi l'app mostrerebbe l'una e il giro pagherebbe secondo l'altra.
  // Nella tabella il millesimo resta scritto.
  if (v instanceof Date) return `${v.toISOString().slice(0, 19)}Z`;
  return v;
}
// Una riga del database con i nomi della lista (`campi`: quelli chiesti).
export const rigaDaDatabase = (quale, r, campi) => Object.fromEntries(campi.map(c => [c, valoreDaDatabase(c, r[colonnaDi(quale, c)])]));

// L'ordine delle richieste, la più recente prima: per `Richiesta` e poi `ID`, non per il solo
// `ID`. Il caricamento può scrivere dopo una richiesta chiesta prima, e il suo ID è più alto.
const istante = v => {
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : -Infinity;
};
export const richiestaPiuRecente = (a, b) => (istante(b.Richiesta) - istante(a.Richiesta)) || ((Number(b.ID) || 0) - (Number(a.ID) || 0));

// L'identificativo di una richiesta, nella forma di un UUID: dalla chiave, dal tipo e da quante
// richieste quella chiave ha già. Due tocchi nello stesso istante danno lo stesso
// identificativo, e la tabella ne tiene una riga sola (due InviaSal sarebbero due mail).
export function idRichiestaDi(chiave, tipo, quante) {
  const h = createHash('sha256').update(`${tipo}|${quante}|${chiave}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

const nullo = v => (v === '' || v === undefined ? null : v);
const oraSql = v => ({ tipo: 'DateTime2', valore: nullo(v) === null ? null : new Date(v) });

export function creaDatabaseSal({
  interroga, posta, decisioniImporto = false, ora = () => Date.now(),
}) {
  const decisioni = decisioniImporto === true;
  // Come per le liste, `Pagamento` si legge solo con SAL_DECISIONI_IMPORTO accesa.
  const campiDi = quale => [
    ...CAMPI[quale],
    ...(quale === 'validazioni' && decisioni ? [COLONNA_PAGAMENTO] : []),
    ...(quale === 'emessi' ? [...CAMPI_INVIO, CAMPO_FORNITORE] : []),
  ];

  // Un errore nuovo per chi chiama (uno stesso guasto può arrivare a più letture insieme), col
  // caso per l'app, la lista e, se scriveva, `scrittura`.
  function guasto(e, quale, scrittura = false) {
    if (e && e.casoDatabase && e.lista === quale) return e;
    const casoDatabase = (e && e.casoDatabase) || (e && e.number === PROCEDURA_ASSENTE ? 'tabella_non_trovata' : casoErroreDatabaseDecisioni(e, { scrittura }));
    return Object.assign(new Error((e && e.message) || String(e), { cause: e }), {
      casoDatabase, lista: quale, ...(e && e.number ? { number: e.number } : {}), ...(scrittura ? { scrittura: true } : {}),
    });
  }
  async function esegui(quale, testo, parametri, scrittura = false) {
    try {
      const r = await interroga(testo, parametri);
      return (r && r.righe) || [];
    } catch (e) {
      throw guasto(e, quale, scrittura);
    }
  }

  // Le colonne delle sei tabelle, in una lettura sola ogni 10 minuti (come per le liste).
  let colonne = null;
  async function controllaCampi(quale) {
    if (!colonne || ora() - colonne.quando > RILETTURA_CAMPI_MS) {
      const lettura = {
        quando: ora(),
        tabelle: Promise.resolve().then(() => interroga('SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @schema', { schema: 'sal' }))
          .then(r => ((r && r.righe) || []).reduce((m, x) => m.set(x.TABLE_NAME, (m.get(x.TABLE_NAME) || new Set()).add(x.COLUMN_NAME)), new Map())),
      };
      colonne = lettura;
    }
    const questa = colonne;
    const dimentica = () => { if (colonne === questa) colonne = null; };
    let tabelle;
    try {
      tabelle = await questa.tabelle;
    } catch (e) {
      dimentica();
      throw guasto(e, quale);
    }
    const presenti = tabelle.get(TABELLE[quale].nome);
    if (!presenti) {
      dimentica();
      // Una tabella senza permessi non si vede, come una che non c'è.
      throw Object.assign(new Error(`${tabellaDi(quale)} non c'è, o manca il permesso di leggerla`), { casoDatabase: 'tabella_non_trovata', lista: quale });
    }
    const servono = [...campiDi(quale).map(c => colonnaDi(quale, c)), ...(quale === 'richieste' ? ['IdRichiesta', ...CAMPI_DECISIONE] : [])];
    const mancanti = [...new Set(servono)].filter(c => !presenti.has(c));
    if (mancanti.length > 0) {
      dimentica();
      throw Object.assign(new Error(`colonne mancanti in ${tabellaDi(quale)}: ${mancanti.join(', ')}`), { campiMancanti: mancanti, lista: quale });
    }
  }

  const elencoColonne = (quale, campi) => [...new Set(campi.map(c => colonnaDi(quale, c)))].join(', ');

  // Le righe di una tabella, le più recenti, fino a `massimo` (una in più dice `troncato`).
  async function tutte(quale, {
    condizione = '', parametri = {}, massimo = MASSIMI[quale], campi = campiDi(quale),
  } = {}) {
    await controllaCampi(quale);
    const ordine = quale === 'richieste' ? 'Richiesta DESC, ID DESC' : 'ID DESC';
    const righe = await esegui(
      quale,
      `SELECT TOP ${massimo + 1} ${elencoColonne(quale, campi)} FROM ${tabellaDi(quale)}${condizione ? ` WHERE ${condizione}` : ''} ORDER BY ${ordine}`,
      parametri,
    );
    const rese = righe.slice(0, massimo).map(r => rigaDaDatabase(quale, r, campi));
    // Il database ordina coi millesimi: a ore troncate si riordina, così chi legge e chi scrive
    // vedono la stessa richiesta come ultima.
    if (quale === 'richieste') rese.sort(richiestaPiuRecente);
    return { righe: rese, troncato: righe.length > massimo };
  }

  const inElenco = (colonna, chiavi) => ({
    condizione: `${colonna} IN (${chiavi.map((_, i) => `@k${i}`).join(', ')})`,
    parametri: Object.fromEntries(chiavi.map((k, i) => [`k${i}`, k])),
  });
  function* gruppi(chiavi) {
    for (let i = 0; i < chiavi.length; i += CHIAVI_PER_LETTURA) yield chiavi.slice(i, i + CHIAVI_PER_LETTURA);
  }

  async function perChiavi(quale, campo, chiavi) {
    const righe = [];
    let troncato = false;
    for (const gruppo of gruppi([...new Set(chiavi.map(String))])) {
      // Quante righe al massimo: quante ne darebbero le liste, che leggono a gruppi più piccoli.
      const massimo = MASSIMI[quale] * Math.ceil(gruppo.length / CHIAVI_PER_FILTRO);
      const r = await tutte(quale, { ...inElenco(colonnaDi(quale, campo), gruppo), massimo });
      // Il database confronta i testi senza badare alle maiuscole: qui contano.
      righe.push(...r.righe.filter(x => gruppo.includes(String(x[campo] || ''))));
      troncato = troncato || r.troncato;
    }
    return { righe, troncato };
  }

  // Le righe di più conteggi: Map chiave → { righe, troncato }. Il massimo vale per conteggio.
  async function righeDiPiu(chiavi) {
    await controllaCampi('righe');
    const campi = campiDi('righe');
    const nomi = elencoColonne('righe', campi);
    const massimo = MASSIMI.righe;
    const per = new Map(chiavi.map(k => [k, []]));
    for (const gruppo of gruppi(chiavi)) {
      const { condizione, parametri } = inElenco('ChiaveConteggio', gruppo);
      const righe = await esegui(
        'righe',
        `SELECT ${nomi} FROM (SELECT ${nomi}, ROW_NUMBER() OVER (PARTITION BY ChiaveConteggio ORDER BY ID) AS Posto FROM ${tabellaDi('righe')} WHERE ${condizione}) AS r WHERE Posto <= ${massimo + 1} ORDER BY ID`,
        parametri,
      );
      for (const r of righe) if (per.has(r.ChiaveConteggio)) per.get(r.ChiaveConteggio).push(rigaDaDatabase('righe', r, campi));
    }
    return new Map([...per].map(([k, v]) => [k, { righe: v.slice(0, massimo), troncato: v.length > massimo }]));
  }
  // L'elenco chiede le righe di ogni conteggio, tutte insieme (fino a 40): le richieste dello
  // stesso istante diventano una lettura sola, invece di 40 connessioni.
  let inAttesa = null;
  function righeDi(chiave) {
    const k = String(chiave);
    if (!inAttesa) {
      const chiavi = new Set();
      const lettura = Promise.resolve().then(() => {
        inAttesa = null;
        return righeDiPiu([...chiavi]);
      });
      inAttesa = { chiavi, lettura };
    }
    inAttesa.chiavi.add(k);
    return inAttesa.lettura.then(m => m.get(k));
  }

  // --- scritture: solo con le due procedure -----------------------------------------------
  // Due tocchi nello stesso istante: il secondo può prendere l'errore di chiave doppia invece
  // della riga già scritta. Non è un guasto: la riga c'è, e si rilegge («già fatto»).
  //
  // `diceSeScritta`: la riga torna con `gia: true` se non l'ha scritta QUESTA chiamata. La procedura
  // rende la stessa riga in tutti e due i casi; lo dice @@IDENTITY, l'ultimo ID nato in questa
  // connessione: se la procedura non ha inserito, resta quello di prima (di solito nullo).
  async function esegueProcedura(quale, procedura, chiave, parametri, { diceSeScritta = false } = {}) {
    await controllaCampi(quale);
    const chiamata = `EXEC sal.${procedura} ${Object.keys(parametri).map(k => `@${k} = @${k}`).join(', ')}`;
    const testo = diceSeScritta
      ? `DECLARE @prima numeric(38,0) = @@IDENTITY; ${chiamata}; SELECT CASE WHEN @@IDENTITY IS NULL OR @@IDENTITY = @prima THEN 0 ELSE 1 END AS ScrittaOra`
      : chiamata;
    const campi = campiDi(quale);
    let righe;
    let scrittaOra = false;
    try {
      const rese = await esegui(quale, testo, parametri, true);
      righe = rese.filter(x => !('ScrittaOra' in x));
      scrittaOra = rese.some(x => x.ScrittaOra === 1);
    } catch (e) {
      if (!CHIAVE_DOPPIA.has(e.number)) throw e;
      righe = await esegui(quale, `SELECT TOP 1 ${elencoColonne(quale, campi)} FROM ${tabellaDi(quale)} WHERE ${chiave} = @${chiave} ORDER BY ID DESC`, { [chiave]: parametri[chiave] });
      if (righe.length === 0) throw e;
    }
    if (righe.length === 0) throw Object.assign(new Error(`${procedura} non ha reso la riga`), { casoDatabase: 'scrittura_rifiutata', lista: quale, scrittura: true });
    return { ...rigaDaDatabase(quale, righe[0], campi), ...(diceSeScritta && !scrittaOra ? { gia: true } : {}) };
  }
  const rifiutata = (quale, messaggio) => Object.assign(new Error(messaggio), { casoDatabase: 'scrittura_rifiutata', lista: quale, scrittura: true });

  async function scriviValidazione(c) {
    const scritta = await esegueProcedura('validazioni', 'ScriviValidazione', 'IdEvento', {
      IdEvento: c.Title, ChiaveRiga: nullo(c.ChiaveRiga), IdPersona: nullo(c.IdPersona), Persona: nullo(c.Persona),
      // Vuoti = nulli: i vincoli su Esito e Pagamento rifiutano il testo vuoto.
      Esito: nullo(c.Esito), Pagamento: nullo(c[COLONNA_PAGAMENTO]), Nota: nullo(c.Nota),
      Quando: oraSql(c.Quando), Dispositivo: nullo(c.Dispositivo), GiratoDa: nullo(c.GiratoDa), GiratoIl: oraSql(c.GiratoIl),
    });
    // Un identificativo già usato rende la riga di prima: se è di un'altra riga o di un'altra
    // persona, questa validazione NON è stata scritta, e va detto.
    if (scritta.ChiaveRiga !== nullo(c.ChiaveRiga) || scritta.IdPersona !== nullo(c.IdPersona)) throw rifiutata('validazioni', 'identificativo già usato da un\'altra validazione');
    return scritta;
  }

  // `chi`: { idPersona, persona }, l'identificativo dell'app (non la posta). `RichiestaDa` porta un
  // account e l'app non lo conosce: resta vuota. Stato e ora li mette la procedura.
  // Rende la richiesta che vale; con `gia: true` se l'ha scritta un'altra chiamata.
  async function scriviRichiesta(c, { idPersona = '', persona = '' } = {}) {
    // La procedura fa nascere ogni richiesta «Nuova», e il giro la prenderebbe: una prova di
    // scrittura («Rifiutata») non passa di qui.
    if (c.Stato !== 'Nuova') throw rifiutata('richieste', 'la procedura scrive solo richieste nuove');
    const { righe } = await tutte('richieste', { condizione: 'ChiaveConteggio = @ChiaveConteggio', parametri: { ChiaveConteggio: c.Title } });
    // Un altro tocco è arrivato prima: vale quella richiesta.
    const ultima = righe.filter(r => c.Tipo !== TIPO_INVIO || r.Tipo === TIPO_INVIO)[0];
    const aperta = r => Boolean(r) && (r.Stato === 'Nuova' || r.Stato === 'Presa');
    if (aperta(ultima)) return { ...ultima, gia: true };
    const scrivi = IdRichiesta => esegueProcedura('richieste', 'ScriviRichiesta', 'IdRichiesta', {
      IdRichiesta, ChiaveConteggio: c.Title, Tipo: c.Tipo,
      Scelta: { tipo: 'Int', valore: nullo(c.Scelta) }, TestoScelta: nullo(c.TestoScelta), Nota: nullo(c.Nota),
      IdPersona: nullo(idPersona), Persona: nullo(persona),
    }, { diceSeScritta: true });
    const scritta = await scrivi(idRichiestaDi(c.Title, c.Tipo, righe.length));
    // Se l'identificativo era di una richiesta già chiusa (tabella ricaricata con righe in meno),
    // questa non è stata scritta: si riscrive con uno nuovo.
    return aperta(scritta) ? scritta : scrivi(randomUUID());
  }

  return {
    modalita: 'database',
    nomi: Object.fromEntries(Object.keys(TABELLE).map(q => [q, tabellaDi(q)])),
    decisioniImporto: decisioni,
    richiestaPiuRecente,
    controllaCampi,
    conteggiRecenti: () => tutte('conteggi'),
    conteggi: chiavi => perChiavi('conteggi', 'Title', chiavi),
    righeDi,
    validazioniDi: idPersona => tutte('validazioni', { condizione: 'IdPersona = @IdPersona', parametri: { IdPersona: idPersona } }),
    validazioniPer: chiavi => perChiavi('validazioni', 'ChiaveRiga', chiavi),
    validazioniUltime: () => tutte('validazioni'),
    validazionePerEvento: async idEvento => (await tutte('validazioni', { condizione: 'IdEvento = @IdEvento', parametri: { IdEvento: idEvento }, massimo: 1 })).righe[0] || null,
    richiesteDi: chiave => tutte('richieste', { condizione: 'ChiaveConteggio = @ChiaveConteggio', parametri: { ChiaveConteggio: chiave } }),
    richiesteUltime: () => tutte('richieste'),
    richiesteInvio: () => tutte('richieste', { condizione: 'Tipo = @Tipo', parametri: { Tipo: TIPO_INVIO } }),
    righeSospese: ({ chiuse = false } = {}) => tutte('sospese', chiuse ? {} : { condizione: 'Aperta = 1' }),
    contaSospeseAperte: async () => {
      const { righe } = await tutte('sospese', { condizione: 'Aperta = 1', campi: ['ID', 'Fornitore'] });
      return { aperte: righe.length, fornitori: new Set(righe.map(x => String(x.Fornitore || ''))).size };
    },
    sospesePer: chiavi => perChiavi('sospese', 'ChiaveConteggio', chiavi),
    salEmessi: () => tutte('emessi'),
    emessiPer: chiavi => perChiavi('emessi', 'ChiaveConteggio', chiavi),
    emessoDi: async id => (await perChiavi('emessi', 'Title', [id])).righe[0] || null,
    inviiRiusciti: () => tutte('emessi', { condizione: 'EsitoInvio = @EsitoInvio', parametri: { EsitoInvio: 'Inviato' }, campi: ['ID', 'Title', 'InviatoIl', 'EsitoInvio'] }),
    scriviValidazione,
    scriviRichiesta,
    // Le colonne della decisione e dell'invio nascono con le tabelle: se mancano lo dice
    // controllaCampi (`campi_mancanti`), non si spengono in silenzio.
    decisioneAttiva: async () => { await controllaCampi('richieste'); return true; },
    invioAttivo: async () => { await controllaCampi('emessi'); await controllaCampi('richieste'); return true; },
    // EmissioniSal resta su SharePoint.
    emissioniPosta: posta.emissioniPosta,
    mailEmissione: posta.mailEmissione,
    pdfEmissione: posta.pdfEmissione,
  };
}

// Un archivio che rifiuta: stesse funzioni di `lista`, quelle in `quali` danno `caso` senza
// chiamare nessuno. L'errore nasce alla richiesta, non al caricamento: le altre funzioni dell'app
// non se ne accorgono, e ogni rifiuto lascia la sua riga nel registro.
function rifiuta(lista, quali, caso, messaggio) {
  return {
    ...lista,
    ...Object.fromEntries(quali.map(k => [k, async () => { throw Object.assign(new Error(messaggio), { casoDatabase: caso }); }])),
  };
}
const SCRITTURE = ['scriviValidazione', 'scriviRichiesta'];

// Sceglie l'archivio dall'impostazione SAL_ARCHIVIO (in testa al file).
export function creaArchivioSal({ archivio, lista, database }) {
  const quale = archivioSalDa(archivio);
  if (quale === 'database') return database();
  // `fermo`: chi controlla soltanto (`invia` con `controlla`) lo sappia prima di scrivere.
  if (quale === 'fermo') return { ...rifiuta(lista, SCRITTURE, 'archivio_fermo', 'SAL_ARCHIVIO è «fermo»: si legge e non si scrive'), fermo: true };
  if (quale === 'sconosciuto') {
    return rifiuta(lista, Object.keys(lista).filter(k => typeof lista[k] === 'function'), 'archivio_non_valido',
      `SAL_ARCHIVIO ha un valore sconosciuto: ${JSON.stringify(String(archivio).slice(0, 20))} (valgono lista, fermo, database)`);
  }
  return lista;
}
