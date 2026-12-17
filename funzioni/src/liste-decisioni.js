// La lista «Decisioni» (dalla 0.64.0, consegna 0.64.0 parte A §1; regola 15,
// punto 1 bis): una riga per decisione che un'area aspetta da chi decide. La
// scrive il Responsabile dell'area (col meccanismo del suo giro); l'app legge
// e scrive SOLO la risposta. Sito Cantieri LL, gemella «DecisioniProva».
//
// UNICO punto di accesso alla lista, come src/liste-sal.js per il SAL: tutte le
// letture e le scritture passano da `chiama`, che in esercizio è il fetch col
// token dell'identità gestita (src/index.js) e nei collaudi la lista finta.
//
// Fonte unica di nomi e colonne lato server: QUESTO file. Lo script di
// creazione (strumenti/decisioni/CreaListeDecisioni.ps1) ha le stesse colonne,
// e il collaudo delle funzioni (collaudi/decisioni.test.js) le confronta: una
// differenza lo fa fallire.
//
// Gemella di prova: con DECISIONI_LISTE diverso da `esercizio` (anche vuota)
// si usa «DecisioniProva». La lista vera si accende solo col sì di Francesco:
// l'impostazione è sul server, non nell'app.

export const NOMI = { prova: 'DecisioniProva', esercizio: 'Decisioni' };
export const modalitaDa = v => (String(v || '').trim().toLowerCase() === 'esercizio' ? 'esercizio' : 'prova');

// Gli stati (scelte della colonna Stato).
export const STATI = ['Aperta', 'Risposta', 'Ritirata'];

// Le colonne, con il tipo (lo stesso elenco dello script di creazione).
//   chiave  = Title (testo, 255)      testo = una riga (255)
//   nota    = più righe               numero, data (solo giorno), dataora, sino, scelta
// `scrive` = la scrive l'app (la risposta); le altre le scrive l'area.
export const COLONNE = [
  { nome: 'Title', intestazione: 'Domanda', tipo: 'chiave' },
  { nome: 'Argomento', intestazione: 'Argomento', tipo: 'testo' },
  { nome: 'Contesto', intestazione: 'Contesto', tipo: 'nota' },
  { nome: 'Opzioni', intestazione: 'Opzioni', tipo: 'nota' },
  { nome: 'Consigliata', intestazione: 'Consigliata', tipo: 'numero' },
  { nome: 'Perche', intestazione: 'Perché la consigliata', tipo: 'nota' },
  { nome: 'Area', intestazione: 'Area', tipo: 'testo', indice: true },
  { nome: 'ChiDecide', intestazione: 'Chi decide', tipo: 'testo' },
  { nome: 'Scadenza', intestazione: 'Scadenza', tipo: 'data' },
  { nome: 'Sblocca', intestazione: 'Cosa sblocca', tipo: 'nota' },
  { nome: 'Riservata', intestazione: 'Riservata', tipo: 'sino' },
  { nome: 'Stato', intestazione: 'Stato', tipo: 'scelta', scelte: STATI, indice: true },
  { nome: 'Risposta', intestazione: 'Risposta', tipo: 'testo', scrive: true },
  { nome: 'Scelta', intestazione: 'Numero della scelta', tipo: 'numero', scrive: true },
  { nome: 'Nota', intestazione: 'Nota', tipo: 'nota', scrive: true },
  { nome: 'RispostoDa', intestazione: 'Risposto da', tipo: 'testo', scrive: true },
  { nome: 'RispostoDaId', intestazione: 'Risposto da (id)', tipo: 'testo', scrive: true },
  { nome: 'RispostoIl', intestazione: 'Risposto il', tipo: 'dataora', scrive: true },
  { nome: 'ScrittaDa', intestazione: 'Scritta da', tipo: 'testo' },
  { nome: 'IdEvento', intestazione: 'Id evento della risposta', tipo: 'testo', indice: true, scrive: true },
];
// Le colonne di sistema che si leggono (non si creano).
const DI_SISTEMA = ['ID', 'Created', 'Modified'];
export const CAMPI = [...DI_SISTEMA, ...COLONNE.map(c => c.nome)];
export const SCRITTE = COLONNE.filter(c => c.scrive).map(c => c.nome);
// Le colonne che la prova di scrittura mette in una riga nuova (solo gemella).
const SCRITTE_PROVA = COLONNE.filter(c => !c.scrive).map(c => c.nome).concat('Stato');

export const MASSIMI = { aperte: 500, chiuse: 500 };
const RILETTURA_CAMPI_MS = 10 * 60 * 1000;
const SKIPTOKEN = /^Paged=TRUE(&[A-Za-z_]+=[^&]{0,80}){0,4}$/;
const odata = v => `'${String(v).replace(/'/g, "''")}'`;

// Perché la lista (o il database, dalla 0.68.0) non risponde, in un codice per l'app.
export function causaErroreDecisioni(e) {
  if (e && e.campiMancanti) return 'campi_mancanti';
  // Il database: un esito per caso, come per i giri (casoErroreDatabaseDecisioni).
  if (e && e.casoDatabase === 'database_non_configurato') return 'database_non_configurato';
  if (e && e.casoDatabase === 'lettura_negata') return 'lettura_negata';
  if (e && e.casoDatabase === 'scrittura_negata') return 'scrittura_negata';
  if (e && e.casoDatabase === 'tabella_non_trovata') return 'tabella_non_trovata';
  if (e && e.casoDatabase === 'scrittura_rifiutata') return 'scrittura_rifiutata';
  if (e && e.casoDatabase === 'dato_non_disponibile') return 'dato_non_disponibile';
  if (e && e.stato === 404) return 'lista_non_trovata';
  if (e && (e.stato === 401 || e.stato === 403)) return e.scrittura ? 'scrittura_negata' : 'lettura_negata';
  if (e && (e.stato === 429 || e.stato === 503)) return 'occupato';
  if (e && /threshold|SPQueryThrottledException/i.test(String(e.message || ''))) return 'soglia';
  return 'errore_lista';
}

export function creaListeDecisioni({
  sito, chiama, modalita = 'prova', ora = () => Date.now(),
}) {
  const m = modalitaDa(modalita);
  const nome = NOMI[m];
  const radice = String(sito).replace(/\/+$/, '');
  const base = `${radice}/_api/web/lists/getbytitle('${encodeURIComponent(nome)}')`;
  let campiLetti = null;

  const conLista = async (f, scrittura = false) => {
    try {
      return await f();
    } catch (e) {
      if (e && typeof e === 'object') { e.lista = 'decisioni'; if (scrittura) e.scrittura = true; }
      throw e;
    }
  };

  async function controllaCampi() {
    if (!campiLetti || ora() - campiLetti.quando > RILETTURA_CAMPI_MS) {
      const r = await conLista(() => chiama(`${base}/fields?$select=InternalName`));
      campiLetti = { quando: ora(), presenti: new Set(((r && r.value) || []).map(x => x.InternalName)) };
    }
    const mancanti = COLONNE.map(c => c.nome).filter(x => !campiLetti.presenti.has(x));
    if (mancanti.length > 0) {
      campiLetti = null;
      const e = new Error(`campi mancanti nella lista ${nome}: ${mancanti.join(', ')}`);
      e.campiMancanti = mancanti;
      e.lista = 'decisioni';
      throw e;
    }
  }

  // Tutte le pagine di una lettura, fino a `massimo`. { righe, troncato }.
  async function tutte({ filtro = '', ordine = 'ID desc', massimo = 500, campi = CAMPI } = {}) {
    await controllaCampi();
    const primo = [
      `$select=${campi.join(',')}`,
      ...(filtro ? [`$filter=${encodeURIComponent(filtro)}`] : []),
      `$orderby=${encodeURIComponent(ordine)}`,
      `$top=${Math.min(500, massimo)}`,
    ].join('&');
    const righe = [];
    let indirizzo = `${base}/items?${primo}`;
    let troncato = false;
    while (indirizzo) {
      const p = await conLista(() => chiama(indirizzo));
      righe.push(...((p && p.value) || []));
      let salto = '';
      const dopo = p && p['odata.nextLink'];
      if (dopo) {
        try { salto = new URL(dopo).searchParams.get('$skiptoken') || ''; } catch { salto = ''; }
        if (!SKIPTOKEN.test(salto)) { troncato = true; break; }
      }
      if (righe.length >= massimo) { troncato = troncato || Boolean(salto) || righe.length > massimo; break; }
      indirizzo = salto ? `${base}/items?${primo}&$skiptoken=${encodeURIComponent(salto)}` : '';
    }
    return { righe: righe.slice(0, massimo), troncato };
  }

  return {
    modalita: m,
    nome,
    controllaCampi,
    // Le aperte (indice su Stato): tutte, il filtro per persona lo fa decisioni.js.
    aperte: () => tutte({ filtro: `Stato eq ${odata('Aperta')}`, massimo: MASSIMI.aperte }),
    // Le chiuse più recenti (risposte e ritirate), per «Decise di recente» e lo storico.
    chiuse: () => tutte({ filtro: `Stato ne ${odata('Aperta')}`, massimo: MASSIMI.chiuse }),
    // Una riga per ID, con l'etag (arriva con `minimalmetadata`): null se non c'è.
    una: async id => {
      await controllaCampi();
      try {
        const r = await chiama(`${base}/items(${Number(id)})?$select=${CAMPI.join(',')}`, {
          intestazioni: { Accept: 'application/json;odata=minimalmetadata' },
        });
        return r ? { ...r, etag: r['odata.etag'] || '' } : null;
      } catch (e) {
        if (e && e.stato === 404) return null;
        if (e && typeof e === 'object') e.lista = 'decisioni';
        throw e;
      }
    },
    // La risposta: MERGE delle sole colonne della risposta, con l'etag letto.
    // Se la riga è cambiata nel frattempo (un'altra risposta), SharePoint dice 412.
    rispondi: async (id, campi, etag) => {
      await controllaCampi();
      const corpo = Object.fromEntries(Object.entries(campi).filter(([k]) => SCRITTE.includes(k) || k === 'Stato'));
      await conLista(() => chiama(`${base}/items(${Number(id)})`, {
        metodo: 'POST', corpo, intestazioni: { 'X-HTTP-Method': 'MERGE', 'IF-MATCH': etag || '*' },
      }), true);
      return corpo;
    },
    // Solo sulla gemella: una riga nuova, per la prova di scrittura dopo la
    // distribuzione (`verifica` con `scrivi`).
    scriviProva: async campi => {
      if (m !== 'prova') throw Object.assign(new Error('solo gemella'), { soloGemella: true });
      await controllaCampi();
      const corpo = Object.fromEntries(Object.entries(campi).filter(([k, v]) => SCRITTE_PROVA.includes(k) && v !== '' && v !== null && v !== undefined));
      const r = await conLista(() => chiama(`${base}/items`, { metodo: 'POST', corpo }), true);
      return { ...corpo, ID: r && (r.ID || r.Id) };
    },
  };
}

// --- L'archivio sul database (dalla 0.68.0, passo P2 del piano dei dati) ---------------
// Con DECISIONI_ARCHIVIO=database le decisioni si leggono e le risposte si scrivono in
// `decisioni.Decisioni` (database LLItaliaDati) al posto della lista. Stessa interfaccia di
// `creaListeDecisioni`: `decisioni.js` non sa quale dei due ha davanti. Una casa sola:
// lettura e risposta si spostano insieme; con DECISIONI_ARCHIVIO assente o `lista` resta
// tutto com'era (e DECISIONI_LISTE sceglie ancora fra la lista vera e la gemella).
//
// La tabella ha gli STESSI NOMI di colonna della lista (ID, Created, Modified e COLONNE),
// quindi le righe escono nella stessa forma; il file che la crea è
// funzioni/strumenti/DecisioniDatabase.sql, e il collaudo confronta le sue colonne con
// COLONNE. Niente gemella: la prova sul vero si fa con una riga dell'area «Prova».
//
// Qui non c'è nessun modo di arrivare alla rete: `interroga(testo, parametri)` viene da
// src/dati-sql.js, l'unico punto d'accesso al database.
//
// La risposta: un solo UPDATE con la condizione `Stato = 'Aperta'`. Se non tocca righe,
// un'altra persona ha risposto o la decisione è stata ritirata nel frattempo: lo si dice
// come la lista dice 412 (riga cambiata), e decisioni.js rilegge e risponde come oggi.
export const ARCHIVI_DECISIONI = ['database', 'lista'];
export const archivioDecisioniDa = v => (String(v || '').trim().toLowerCase() === 'database' ? 'database' : 'lista');
export const TABELLA_DECISIONI = 'decisioni.Decisioni';

// I numeri di SQL Server per il permesso negato (come per i giri): 229/230 su oggetto o
// colonna, 262 nel database, 916 database non accessibile; 18456 accesso non riuscito.
const NUMERI_PERMESSO = new Set([229, 230, 262, 916, 18456]);
// La scrittura che il database rifiuta per il dato, non per la rete: ripeterla dà lo stesso
// rifiuto (2628 e 8152 testo troppo lungo, 547 vincolo, 2601 e 2627 valore unico già
// presente, 515 valore obbligatorio mancante). Non è «riprova»: è un guasto da correggere.
const NUMERI_RIFIUTO_SCRITTURA = new Set([2628, 8152, 547, 2601, 2627, 515]);
export function casoErroreDatabaseDecisioni(e, { scrittura = false } = {}) {
  if (e && e.configurazioneMancante) return 'database_non_configurato';
  if (e && (e.code === 'ELOGIN' || NUMERI_PERMESSO.has(e.number))) return scrittura ? 'scrittura_negata' : 'lettura_negata';
  if (e && e.number === 208) return 'tabella_non_trovata';
  if (scrittura && e && NUMERI_RIFIUTO_SCRITTURA.has(e.number)) return 'scrittura_rifiutata';
  return 'dato_non_disponibile';
}
// Gli ID della tabella sono `int`: un numero fuori misura non può essere una decisione.
export const ID_MASSIMO_DATABASE = 2147483647;

// Le ore escono nella forma di SharePoint, al secondo («2026-12-01T08:00:00Z»): le righe
// sono identiche a quelle della lista (il collaudo lo confronta).
const isoDi = v => (v instanceof Date ? `${v.toISOString().slice(0, 19)}Z` : v === null || v === undefined ? null : String(v));
// La scadenza è solo un giorno (`date`): esce nella forma che la lista finta e
// decisioni.js usano, «AAAA-MM-GGT00:00:00Z», senza spostamenti di fuso.
const giornoDi = v => {
  if (v === null || v === undefined || v === '') return null;
  const d = v instanceof Date ? v : new Date(`${String(v).slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(d.getTime()) ? `${d.toISOString().slice(0, 10)}T00:00:00Z` : null;
};

export function rigaDaDatabase(r) {
  const fuori = {};
  for (const c of CAMPI) {
    const v = r[c];
    if (c === 'Created' || c === 'Modified' || c === 'RispostoIl') fuori[c] = isoDi(v);
    else if (c === 'Scadenza') fuori[c] = giornoDi(v);
    else if (c === 'Riservata') fuori[c] = v === true || v === 1;
    else fuori[c] = v === undefined ? null : v;
  }
  return fuori;
}

// Le colonne della risposta col loro tipo nel database.
const TIPI_RISPOSTA = {
  Stato: 'NVarChar', Risposta: 'NVarChar', Scelta: 'TinyInt', Nota: 'NVarChar',
  RispostoDa: 'NVarChar', RispostoDaId: 'NVarChar', RispostoIl: 'DateTime2', IdEvento: 'NVarChar',
};

export function creaDatabaseDecisioni({ interroga, tabella = TABELLA_DECISIONI, ora = () => Date.now() }) {
  const [schema, nomeTabella] = tabella.split('.');
  // Come per la lista: le colonne si rileggono ogni 10 minuti, non a ogni richiesta.
  let campiLetti = null;

  async function esegui(testo, parametri, { scrittura = false } = {}) {
    try {
      return (await interroga(testo, parametri)) || { righe: [] };
    } catch (e) {
      if (e && typeof e === 'object') {
        e.casoDatabase = casoErroreDatabaseDecisioni(e, { scrittura });
        e.lista = 'decisioni';
        if (scrittura) e.scrittura = true;
      }
      throw e;
    }
  }
  const leggi = async (testo, parametri) => (await esegui(testo, parametri)).righe || [];

  async function controllaCampi() {
    if (!campiLetti || ora() - campiLetti.quando > RILETTURA_CAMPI_MS) {
      const righe = await leggi(
        'SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @schema AND TABLE_NAME = @tabella',
        { schema, tabella: nomeTabella },
      );
      campiLetti = { quando: ora(), presenti: new Set(righe.map(x => x.COLUMN_NAME)) };
    }
    const mancanti = CAMPI.filter(x => !campiLetti.presenti.has(x));
    if (mancanti.length > 0) {
      campiLetti = null;
      const e = new Error(`colonne mancanti in ${tabella}: ${mancanti.join(', ')}`);
      e.campiMancanti = mancanti;
      e.lista = 'decisioni';
      throw e;
    }
  }

  // Le aperte o le chiuse più recenti per ID, fino a `massimo`: con una in più, troncato.
  async function elenco(condizione, massimo) {
    await controllaCampi();
    const righe = await leggi(`SELECT TOP ${massimo + 1} ${CAMPI.join(', ')} FROM ${schema}.${nomeTabella} WHERE ${condizione} ORDER BY ID DESC`, {});
    return { righe: righe.slice(0, massimo).map(rigaDaDatabase), troncato: righe.length > massimo };
  }

  return {
    modalita: 'database',
    nome: tabella,
    controllaCampi,
    aperte: () => elenco("Stato = N'Aperta'", MASSIMI.aperte),
    chiuse: () => elenco("Stato <> N'Aperta'", MASSIMI.chiuse),
    una: async id => {
      const n = Number(id);
      if (!Number.isSafeInteger(n) || n < 1 || n > ID_MASSIMO_DATABASE) return null;
      await controllaCampi();
      const righe = await leggi(`SELECT ${CAMPI.join(', ')} FROM ${schema}.${nomeTabella} WHERE ID = @ID`, { ID: { tipo: 'Int', valore: Number(id) } });
      return righe.length ? { ...rigaDaDatabase(righe[0]), etag: '' } : null;
    },
    rispondi: async (id, campi) => {
      await controllaCampi();
      const corpo = Object.fromEntries(Object.entries(campi).filter(([k]) => SCRITTE.includes(k) || k === 'Stato'));
      const nomi = Object.keys(corpo);
      if (nomi.some(k => !TIPI_RISPOSTA[k])) throw new Error(`colonna di risposta senza tipo: ${nomi.filter(k => !TIPI_RISPOSTA[k]).join(', ')}`);
      const parametri = { ID: { tipo: 'Int', valore: Number(id) } };
      for (const k of nomi) {
        const v = corpo[k];
        parametri[k] = { tipo: TIPI_RISPOSTA[k], valore: TIPI_RISPOSTA[k] === 'DateTime2' ? new Date(v) : v === '' ? null : v };
      }
      const testo = `UPDATE ${schema}.${nomeTabella} SET ${nomi.map(k => `${k} = @${k}`).join(', ')}, Modified = SYSUTCDATETIME() WHERE ID = @ID AND Stato = N'Aperta'`;
      const r = await esegui(testo, parametri, { scrittura: true });
      if (r.righeToccate !== 1) {
        // Riga cambiata nel frattempo (risposta o ritiro): come il 412 della lista.
        throw Object.assign(new Error(`risposta non scritta: righe toccate ${r.righeToccate}`), { stato: 412, lista: 'decisioni', scrittura: true });
      }
      return corpo;
    },
    // Sul database non c'è la gemella: la prova si fa con una riga dell'area «Prova».
    scriviProva: async () => { throw Object.assign(new Error('solo gemella'), { soloGemella: true }); },
  };
}

// Sceglie l'archivio dall'impostazione DECISIONI_ARCHIVIO: `database` o `lista`.
export function creaArchivioDecisioni({ archivio, lista, database }) {
  return archivioDecisioniDa(archivio) === 'database' ? database() : lista();
}
