// La lista dello stato dei giri (dalla 0.64.0, consegna 0.64.0 parte B §1):
// `GiriEsiti` sul sito Cantieri LL, con la gemella `GiriEsitiProva`.
//
// UNICO punto di accesso alla lista, come src/liste-sal.js per il SAL: tutte
// le letture passano da `chiama`, che in esercizio è il fetch col token
// dell'identità gestita (src/index.js) e nei collaudi la lista finta.
//
// Chi scrive cosa: ogni area scrive UNA riga a fine giro (corsa), con lo
// script comune `funzioni/strumenti/GiriEsiti.psm1` (Add-GiroEsito). L'app la
// legge e basta: qui non c'è nessuna scrittura.
//
// Colonne (le crea `funzioni/strumenti/CreaListeGiriEsiti.ps1`; le definizioni
// stanno in GiriEsiti.psm1, `Get-DefinizioneGiriEsiti`, e qui si copiano i soli
// nomi letti: il collaudo delle funzioni li confronta):
//   Title               la corsa: «Area|Giro|AAAAMMGGHHMM», unica (un giro
//                       riscritto due volte non fa due righe)
//   Area                l'area che ha fatto girare il giro (nome della cartella)
//   Giro                il giro in parole, come lo legge Francesco, mai un codice
//   Inizio, Fine        data e ora
//   Esito               Ok / Con avvisi / Fermo
//   Riepilogo           nota breve: cosa ha fatto
//   DaFare              nota: cosa ha lasciato da fare, a chi
//   UltimoAggiornamento quando la riga è stata scritta l'ultima volta
//   CadenzaOre          ogni quante ore il giro deve partire (in più rispetto
//                       alla consegna: senza, «non partito da più del
//                       previsto» non si può dire; vuota = 24)
//
// Gemella: con GIRI_LISTE diverso da `esercizio` (anche assente) si usa
// `GiriEsitiProva`. La lista vera si accende solo col sì di Francesco.
export const NOMI_GIRI = { prova: 'GiriEsitiProva', esercizio: 'GiriEsiti' };
export const modalitaGiriDa = v => (String(v || '').trim().toLowerCase() === 'esercizio' ? 'esercizio' : 'prova');

export const CAMPI_GIRI = ['ID', 'Title', 'Area', 'Giro', 'Inizio', 'Fine', 'Esito', 'Riepilogo', 'DaFare', 'UltimoAggiornamento', 'CadenzaOre'];
export const ESITI_GIRO = ['Ok', 'Con avvisi', 'Fermo'];
// Le corse si leggono dalle più recenti: bastano per avere l'ultima di ogni
// giro (con 30 giri al giorno, una settimana). Vale per la lista; il database,
// dalla 0.71.1, dà direttamente l'ultima corsa di ogni giro (vedi sotto).
export const MASSIMO_CORSE = 1000;
// Dal database: al massimo tanti giri (oggi sono 2, a regime qualche decina).
// Oltre, `troncato`.
export const MASSIMO_GIRI = 500;
const RILETTURA_CAMPI_MS = 10 * 60 * 1000;
const SKIPTOKEN = /^Paged=TRUE(&[A-Za-z_]+=[^&]{0,80}){0,4}$/;

export function causaErroreGiri(e) {
  if (e && e.campiMancanti) return 'campi_mancanti';
  // Il database non risponde (rete chiusa, token, client assente): per l'app è
  // «giri: dato non disponibile», non un errore.
  if (e && e.casoDatabase) return e.casoDatabase;
  if (e && e.databaseNonDisponibile) return 'dato_non_disponibile';
  if (e && e.stato === 404) return 'lista_non_trovata';
  if (e && (e.stato === 401 || e.stato === 403)) return 'lettura_negata';
  if (e && (e.stato === 429 || e.stato === 503)) return 'occupato';
  return 'errore_lista';
}

export function creaListeGiri({
  sito, chiama, modalita = 'prova', ora = () => Date.now(),
}) {
  const nome = NOMI_GIRI[modalitaGiriDa(modalita)];
  const base = `${String(sito).replace(/\/+$/, '')}/_api/web/lists/getbytitle('${encodeURIComponent(nome)}')`;
  let campiLetti = null;

  async function controllaCampi() {
    if (!campiLetti || ora() - campiLetti.quando > RILETTURA_CAMPI_MS) {
      const r = await chiama(`${base}/fields?$select=InternalName`);
      campiLetti = { quando: ora(), presenti: new Set(((r && r.value) || []).map(x => x.InternalName)) };
    }
    const mancanti = CAMPI_GIRI.filter(x => !campiLetti.presenti.has(x));
    if (mancanti.length > 0) {
      campiLetti = null;
      const e = new Error(`campi mancanti nella lista ${nome}: ${mancanti.join(', ')}`);
      e.campiMancanti = mancanti;
      throw e;
    }
  }

  // Le corse più recenti per inizio, fino a MASSIMO_CORSE. { righe, troncato }.
  async function corseRecenti() {
    await controllaCampi();
    const primo = `$select=${CAMPI_GIRI.join(',')}&$orderby=${encodeURIComponent('Inizio desc')}&$top=500`;
    const righe = [];
    let indirizzo = `${base}/items?${primo}`;
    let troncato = false;
    while (indirizzo) {
      const p = await chiama(indirizzo);
      righe.push(...((p && p.value) || []));
      let salto = '';
      const dopo = p && p['odata.nextLink'];
      if (dopo) {
        try { salto = new URL(dopo).searchParams.get('$skiptoken') || ''; } catch { salto = ''; }
        if (!SKIPTOKEN.test(salto)) { troncato = true; break; }
      }
      if (righe.length >= MASSIMO_CORSE) { troncato = troncato || Boolean(salto); break; }
      indirizzo = salto ? `${base}/items?${primo}&$skiptoken=${encodeURIComponent(salto)}` : '';
    }
    return { righe: righe.slice(0, MASSIMO_CORSE), troncato };
  }

  return { modalita: modalitaGiriDa(modalita), nome, controllaCampi, corseRecenti };
}

// --- L'archivio sul database (dalla 0.67.0) ------------------------------------------
// Con GIRI_ARCHIVIO=database le corse si leggono da `giri.Esiti` (database
// LLItaliaDati) al posto della lista. Stessa interfaccia di `creaListeGiri`
// ({ modalita, nome, controllaCampi, corseRecenti }): `giri.js` non sa quale
// dei due ha davanti. Con GIRI_ARCHIVIO assente o `lista` tutto resta com'era.
//
// Qui non c'è nessun modo di arrivare alla rete: `interroga(testo, parametri)` è
// l'UNICO punto d'accesso (src/dati-sql.js), perché dopo ACET può cambiare.
// Restituisce { righe: [ {colonna: valore} ] }; se il database non si raggiunge
// lancia un errore, e qui diventa `databaseNonDisponibile`.
export const ARCHIVI_GIRI = ['database', 'lista'];
export const archivioGiriDa = v => (String(v || '').trim().toLowerCase() === 'database' ? 'database' : 'lista');
export const TABELLA_ESITI = 'giri.Esiti';

// Un esito per caso (CLAUDE.md, «Un messaggio d'errore dice il caso preciso»). Solo la
// rete, il tempo scaduto e il client assente sono «dato non disponibile» (503, passeggero);
// configurazione, accesso e tabella sono guasti da correggere (502). I numeri sono quelli
// di SQL Server: 208 oggetto inesistente; 229/230 permesso negato su oggetto/colonna;
// 262 permesso negato nel database; 916 il database non è accessibile all'utente.
const NUMERI_PERMESSO = new Set([229, 230, 262, 916]);
export function casoErroreDatabase(e) {
  if (e && e.configurazioneMancante) return 'database_non_configurato';
  if (e && (e.code === 'ELOGIN' || NUMERI_PERMESSO.has(e.number) || e.number === 18456)) return 'lettura_negata';
  if (e && e.number === 208) return 'tabella_non_trovata';
  return 'dato_non_disponibile';
}

const comeTesto = v => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : String(v));

export function creaDatabaseGiri({ interroga, tabella = TABELLA_ESITI }) {
  const [schema, nomeTabella] = tabella.split('.');

  async function leggi(testo, parametri) {
    try {
      const r = await interroga(testo, parametri);
      return (r && r.righe) || [];
    } catch (e) {
      if (e && typeof e === 'object') {
        e.casoDatabase = casoErroreDatabase(e);
        if (e.casoDatabase === 'dato_non_disponibile') e.databaseNonDisponibile = true;
      }
      throw e;
    }
  }

  async function controllaCampi() {
    const righe = await leggi(
      'SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @schema AND TABLE_NAME = @tabella',
      { schema, tabella: nomeTabella },
    );
    const presenti = new Set(righe.map(x => x.COLUMN_NAME));
    const mancanti = CAMPI_GIRI.filter(x => !presenti.has(x));
    if (mancanti.length > 0) {
      const e = new Error(`colonne mancanti in ${tabella}: ${mancanti.join(', ')}`);
      e.campiMancanti = mancanti;
      throw e;
    }
  }

  // L'ultima corsa di OGNI giro (dalla 0.71.1). Fino alla 0.71.0 si leggevano le
  // ultime 1.000 corse di tutti i giri insieme e l'ultima per giro si sceglieva in
  // giri.js: un giro raro, sepolto dalle corse di uno frequente, spariva dall'hub.
  // Ora il database numera le corse di ciascun giro (Area, Giro) dalla più recente
  // e dà la prima; le colonne lunghe si leggono solo per quelle righe. Le corse
  // senza Inizio restano fuori, come in giri.js. Una sola SELECT su giri.Esiti:
  // basta il permesso del ruolo giri_lettura. I nomi si confrontano con la collation
  // della colonna (maiuscole e spazi in coda non contano); giri.js normalizza ancora
  // anche gli spazi doppi e tiene, fra queste, la più recente. Fino a MASSIMO_GIRI
  // giri: se ce n'è uno in più, troncato. L'ordine è quello di prima.
  async function corseRecenti() {
    await controllaCampi();
    const colonne = CAMPI_GIRI.map(c => `e.${c}`).join(', ');
    const righe = await leggi(
      `WITH ultime AS (SELECT ID, ROW_NUMBER() OVER (PARTITION BY Area, Giro ORDER BY Inizio DESC, ID DESC) AS n FROM ${schema}.${nomeTabella} WHERE Inizio IS NOT NULL) `
      + `SELECT TOP (${MASSIMO_GIRI + 1}) ${colonne} FROM ${schema}.${nomeTabella} AS e JOIN ultime AS u ON u.ID = e.ID WHERE u.n = 1 ORDER BY e.Inizio DESC, e.ID DESC`,
      {},
    );
    const corse = righe.slice(0, MASSIMO_GIRI).map(r => Object.fromEntries(
      CAMPI_GIRI.map(c => [c, c === 'ID' || c === 'CadenzaOre' ? r[c] : comeTesto(r[c])]),
    ));
    return { righe: corse, troncato: righe.length > MASSIMO_GIRI };
  }

  return { modalita: 'database', nome: tabella, controllaCampi, corseRecenti };
}

// Sceglie l'archivio dall'impostazione GIRI_ARCHIVIO: `database` o `lista` (la
// stessa di oggi, con GIRI_LISTE a scegliere fra GiriEsiti e la gemella di prova).
export function creaArchivioGiri({ archivio, lista, database }) {
  return archivioGiriDa(archivio) === 'database' ? database() : lista();
}
