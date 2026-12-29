// La lista «EsitiRigheFatture» (dalla 0.61.0, specifica del pannello di
// validazione §4, specifica di Fatture «Esiti per riga» §1 e §2).
//
// Sito Cantieri LL. La scrive SOLO il giro delle Fatture, come StatoFatture:
// qui sola lettura, niente seconde copie (regola §2.2). Una riga per riga di
// fattura; per gli appaltatori (famiglia A) una riga per voce del SAL, con
// `NumeroLinea` vuoto e `ChiaveRiga` = `Chiave|S<certificato>|<riga>` (con
// `#n` quando il numero di riga si ripete; Responsabile, 08/12/2026 20:4x).
//
// Parole di Francesco (08/12/2026): «una colorazione delle righe verde gialla e
// rossa che mi indica quali righe secondo il controllo fatture di claude code
// vanno bene e quali invece sono da ricontrollare e perché», «il listino
// prezzi collegato a quella fattura», «il riferimento contrattuale se presente».
//
// Colonne: lo schema vero, letto da Fatture su Graph (ritorno del 08/12/2026
// 21:25, «nomi e tipi definitivi»): `NumeroLinea` è testo (vuoto per le voci
// del SAL), `Colore` una scelta (Verde, Giallo, Rosso), `DataPrezzo` una data,
// `LinkSal` testo. `Motivo` è una frase per le persone, da mostrare così com'è.
// Le colonne `Title` e `Famiglia` ci sono ma l'app non le legge. I nomi interni
// si controllano prima di leggere: un campo che manca è un errore che dice
// quale (la scheda della fattura si apre lo stesso, senza le righe).
//
// Soglia delle 5.000 righe (decine di migliaia di righe): un solo filtro, su
// `Chiave` (indicizzata), ordinamento per ID. Se l'indice c'è lo dice la
// lettura dei campi (`Indexed`): finisce nel registro al primo avvio.
//
// Troppe richieste (429, o 503 col Retry-After; nota del Capo del 08/12: alla
// prima scrittura grossa di Fatture SharePoint ha risposto 429): si aspetta
// quanto dice Retry-After e si riprova UNA volta; se non basta, la scheda dice
// `righe_occupata` e non mostra righe a metà. Un'attesa più lunga di
// ATTESA_MASSIMA_MS non si fa: la scheda non resta ferma.

export const CAMPI_ESITI_RIGHE = [
  'ID', 'Chiave', 'NumeroLinea', 'ChiaveRiga', 'Descrizione', 'Quantita', 'UnitaMisura', 'PrezzoUnitario', 'PrezzoTotale',
  'Colore', 'Motivo', 'PrezzoAtteso', 'FontePrezzo', 'DataPrezzo', 'Differenza',
  'DocumentoConcordato', 'PaginaConcordato', 'CertificatoSal', 'LinkSal',
  'Commessa', 'Fase', 'Attivita', 'Lavorazione', 'IdGiro',
];
export const COLORI = ['Verde', 'Giallo', 'Rosso'];
// Quante righe al massimo per una fattura (un SAL ha decine di voci).
export const MAX_RIGHE_FATTURA = 500;
const RILETTURA_MS = 10 * 60 * 1000;
export const ATTESA_MASSIMA_MS = 10 * 1000;
const ATTESA_SENZA_INDICAZIONE_MS = 2 * 1000;
const troppe = e => Boolean(e) && (e.stato === 429 || (e.stato === 503 && e.riprovaDopo !== undefined && e.riprovaDopo !== null));
const SKIPTOKEN = /^Paged=TRUE(&[A-Za-z_]+=[^&]{0,80}){0,4}$/;
// La voce di un SAL: `Chiave|S<certificato>|<riga>`, con `#n` se la riga si ripete. Le barre stanno
// anche nella chiave e nel certificato: l'inizio lo dà il campo `Chiave`, la riga l'ultima barra.
const RIGA_SAL = /^([^|#]{1,20})(?:#([0-9]{1,4}))?$/;
function voceDelSal(chiaveRiga, chiave) {
  const inizio = `${String(chiave ?? '').trimStart()}|S`;
  if (inizio === '|S' || !chiaveRiga.startsWith(inizio)) return null;
  const resto = chiaveRiga.slice(inizio.length);
  const barra = resto.lastIndexOf('|');
  const m = barra > 0 ? RIGA_SAL.exec(resto.slice(barra + 1)) : null;
  return m ? { certificato: resto.slice(0, barra), riga: m[1], ripetuta: m[2] ? Number(m[2]) : null } : null;
}

const odata = v => `'${String(v).replace(/'/g, "''")}'`;
const numero = v => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const testo = (v, max = 500) => String(v === null || v === undefined ? '' : v).trim().slice(0, max);
const data = v => {
  const s = testo(v, 40);
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(s) ? s.slice(0, 10) : '';
};

// Il collegamento al SAL passa solo se è un indirizzo web sul sito delle
// Fatture (https); il resto si scarta (non si mostra un indirizzo qualsiasi).
export function linkSicuro(v, sito) {
  const s = testo(v, 1000);
  if (!s) return '';
  try {
    const u = new URL(s);
    const base = new URL(sito);
    return u.protocol === 'https:' && u.host === base.host ? u.href : '';
  } catch {
    return '';
  }
}

// Perché la lista degli esiti per riga non risponde, in un codice per l'app.
export function causaErroreRighe(e) {
  if (e && e.campiMancanti) return 'righe_campi_mancanti';
  if (e && e.stato === 404) return 'righe_non_trovata';
  if (troppe(e)) return 'righe_occupata';
  if (e && (e.stato === 401 || e.stato === 403)) return 'righe_accesso_negato';
  if (e && /threshold|SPQueryThrottledException/i.test(String(e.message || ''))) return 'righe_soglia';
  return 'errore_righe';
}

// Una riga com'è usata dall'app. Un colore che non è dei tre resta vuoto.
export function vistaRiga(r, sito) {
  const chiaveRiga = testo(r.ChiaveRiga, 400);
  const linea = numero(r.NumeroLinea);
  return {
    id: Number(r.ID) || 0,
    chiaveRiga,
    numeroLinea: linea,
    voceSal: linea === null ? voceDelSal(chiaveRiga, r.Chiave) : null,
    descrizione: testo(r.Descrizione, 1000),
    quantita: numero(r.Quantita),
    unitaMisura: testo(r.UnitaMisura, 20),
    prezzoUnitario: numero(r.PrezzoUnitario),
    prezzoTotale: numero(r.PrezzoTotale),
    colore: COLORI.includes(r.Colore) ? r.Colore : '',
    motivo: testo(r.Motivo, 500),
    prezzoAtteso: numero(r.PrezzoAtteso),
    fontePrezzo: testo(r.FontePrezzo, 200),
    dataPrezzo: data(r.DataPrezzo),
    differenza: numero(r.Differenza),
    documentoConcordato: testo(r.DocumentoConcordato, 300),
    paginaConcordato: testo(r.PaginaConcordato, 20),
    certificatoSal: testo(r.CertificatoSal, 100),
    linkSal: linkSicuro(r.LinkSal, sito),
    commessa: testo(r.Commessa, 40),
    fase: testo(r.Fase, 80),
    attivita: testo(r.Attivita, 120),
    lavorazione: testo(r.Lavorazione, 200),
  };
}

// L'ordine delle righe: prima le righe della fattura per numero, poi le voci
// del SAL per certificato e riga; a parità l'ID.
export function ordine(a, b) {
  const va = a.voceSal ? 1 : 0;
  const vb = b.voceSal ? 1 : 0;
  if (va !== vb) return va - vb;
  if (!va) return (a.numeroLinea ?? Infinity) - (b.numeroLinea ?? Infinity) || a.id - b.id;
  return String(a.voceSal.certificato).localeCompare(String(b.voceSal.certificato), 'it', { numeric: true })
    || String(a.voceSal.riga).localeCompare(String(b.voceSal.riga), 'it', { numeric: true })
    || (a.voceSal.ripetuta || 0) - (b.voceSal.ripetuta || 0) || a.id - b.id;
}

// Quanto aspettare dopo un 429: Retry-After in secondi (dalla risposta), o 2 s
// se SharePoint non lo dice. Oltre il tetto non si aspetta.
export function attesaDopo(e) {
  const s = Number(e && e.riprovaDopo);
  return e && e.riprovaDopo !== undefined && e.riprovaDopo !== null && Number.isFinite(s) && s >= 0 ? s * 1000 : ATTESA_SENZA_INDICAZIONE_MS;
}

export function creaListaEsitiRighe({ sito, lista = 'EsitiRigheFatture', chiama, ora = () => Date.now(), attendi = ms => new Promise(r => setTimeout(r, ms)) }) {
  const base = `${String(sito).replace(/\/+$/, '')}/_api/web/lists/getbytitle('${encodeURIComponent(lista)}')`;
  let campiLetti = null;

  // Una lettura, con al massimo un secondo tentativo dopo un 429.
  async function leggi(indirizzo) {
    try {
      return await chiama(indirizzo);
    } catch (e) {
      if (!troppe(e)) throw e;
      const ms = attesaDopo(e);
      if (ms > ATTESA_MASSIMA_MS) throw e;
      await attendi(ms);
      return chiama(indirizzo);
    }
  }

  async function controllaCampi() {
    if (!campiLetti || ora() - campiLetti.quando > RILETTURA_MS) {
      const r = await leggi(`${base}/fields?$select=InternalName,Indexed`);
      const campi = (r && r.value) || [];
      campiLetti = { quando: ora(), presenti: new Set(campi.map(c => c.InternalName)), indicizzate: new Set(campi.filter(c => c.Indexed === true).map(c => c.InternalName)) };
    }
    const mancanti = CAMPI_ESITI_RIGHE.filter(c => !campiLetti.presenti.has(c));
    if (mancanti.length > 0) {
      campiLetti = null;
      const e = new Error(`campi mancanti nella lista ${lista}: ${mancanti.join(', ')}`);
      e.campiMancanti = mancanti;
      throw e;
    }
  }

  return {
    controllaCampi,
    // Dopo controllaCampi: se la colonna del filtro ha l'indice (per il registro).
    chiaveIndicizzata: () => Boolean(campiLetti && campiLetti.indicizzate.has('Chiave')),
    // Le righe di una fattura, nell'ordine della fattura e poi del SAL.
    async dellaFattura(chiave) {
      await controllaCampi();
      const primo = [
        `$select=${CAMPI_ESITI_RIGHE.join(',')}`,
        `$filter=${encodeURIComponent(`Chiave eq ${odata(chiave)}`)}`,
        `$orderby=${encodeURIComponent('ID asc')}`,
        '$top=500',
      ].join('&');
      const tutte = [];
      let indirizzo = `${base}/items?${primo}`;
      while (indirizzo && tutte.length < MAX_RIGHE_FATTURA) {
        let p;
        try {
          p = await leggi(indirizzo);
        } catch (e) {
          // La lista è in assestamento: un campo tolto dopo l'ultima lettura dei
          // campi si dice per nome, non come errore generico.
          if (e && e.stato === 400 && /does not exist/i.test(String(e.message || ''))) {
            campiLetti = null;
            await controllaCampi();
          }
          throw e;
        }
        tutte.push(...((p && p.value) || []));
        let salto = '';
        try {
          salto = p && p['odata.nextLink'] ? new URL(p['odata.nextLink']).searchParams.get('$skiptoken') || '' : '';
        } catch {
          salto = '';
        }
        indirizzo = salto && SKIPTOKEN.test(salto) ? `${base}/items?${primo}&$skiptoken=${encodeURIComponent(salto)}` : '';
      }
      // Solo le righe di questa chiave (un filtro che la lista ignorasse non
      // deve mostrare righe di altre fatture).
      return tutte.filter(r => String(r.Chiave || '') === chiave).slice(0, MAX_RIGHE_FATTURA).map(r => vistaRiga(r, sito)).sort(ordine);
    },
  };
}
