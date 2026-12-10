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

// Perché la lista non risponde, in un codice per l'app (come il SAL).
export function causaErroreDecisioni(e) {
  if (e && e.campiMancanti) return 'campi_mancanti';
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
