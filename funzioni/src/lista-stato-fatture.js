// La lettura della lista «Stato fatture» (dalla 0.50.0, specifica 0.50.0 §3).
//
// La lista la crea e la scrive l'area Fatture (sito Cantieri LL); qui SOLO
// lettura. Nomi interni riletti dalle Fatture dopo la creazione (ritorno del
// 03/12/2026 19:06, §4): `Title` (fornitore), `Numero`, `DataFattura`,
// `Commessa` (principale), `Commesse` (tutte), `Totale`, `Stato`, `PagataIl`
// e altri che il modulo non mostra. Le date sono scritte a mezzogiorno UTC: il
// giorno è quello della data, e si consegna come `AAAA-MM-GG`.
//
// Si legge col REST di SharePoint e l'identità gestita della Function App, come
// le segnalazioni (src/sharepoint.js): è la strada già misurata per quella
// identità e per il suo `Sites.Selected` sul sito. La specifica diceva Graph:
// cambia il canale, non i permessi né le regole (filtri, pagine, campi).
//
// Regole per la soglia delle 5.000 righe:
//   - filtri SOLO su colonne indicizzate: `Commessa`, `Stato`, `Title`
//     (`startswith`), e ordinamento su `DataFattura`, indicizzata;
//   - `$top=50` e lettura a pagine: «Altre» manda il `$skiptoken` che
//     SharePoint ha dato con la pagina prima, e i filtri si ricostruiscono qui;
//   - campi chiesti per nome interno, solo quelli mostrati. I campi si
//     controllano prima di leggere: un campo che manca è un errore che dice
//     quale, non un elenco vuoto.
//
// La data dell'ultimo aggiornamento sta nella descrizione della lista (la
// scrive il giro delle Fatture, ritorno del 03/12/2026 19:22).

// Dalla 0.52.0 i quattro stati di Francesco (05/12/2026), nel suo ordine:
// «1. Pagata 2. Autorizzata, ancora da pagare 3. Da pagare 4. Scadute». Il
// valore lo scrive il giro delle Fatture (proposta dei nomi del 05/12 alle
// 12:50). Una fattura scaduta ma già autorizzata ha un quinto stato,
// «Scaduta, autorizzata», senza colonne nuove: Francesco, 05/12/2026, al Capo:
// «un quinto stato, tanto non capiterà praticamente mai». Gli altri quattro
// restano per le fatture senza scadenza (decisione di Francesco del 09/10).
// «Fuori da Matrix» (Francesco, 05/12/2026: «Sì, aggiungilo»; testo esatto
// dalle Fatture alle 18:58): fatture di LL Immobiliare, LL Italia e MLP
// precedenti a Matrix, che prima stavano in «Chiedere a Contabilità». Non è
// uno stato aperto.
export const STATI = [
  'Pagata', 'Autorizzata, ancora da pagare', 'Da pagare', 'Scaduta', 'Scaduta, autorizzata',
  'Nota di credito', 'Annullata', 'Nulla da pagare', 'Fuori da Matrix', 'Chiedere a Contabilità',
];
// `Scadenza` (data) e `Fattura` (testo: il collegamento alla copia leggibile)
// ci sono già nella lista dalla 0.50.0; la 0.52.0 le legge.
export const CAMPI = ['Title', 'Numero', 'DataFattura', 'Commessa', 'Commesse', 'Totale', 'Stato', 'PagataIl', 'Scadenza', 'Fattura'];

// Il collegamento alla copia leggibile passa solo se è un indirizzo web
// (`http:` o `https:`), intero e senza spazi: è testo scritto nella lista, e il
// telefono lo mette in un pulsante. Tutto il resto (vuoto, `javascript:`,
// percorsi di rete di Windows, `file:`) diventa '' e il pulsante non c'è.
export function collegamentoValido(v) {
  const s = String(v || '').trim();
  if (!s || s.length > 2000 || /\s/.test(s)) return '';
  try {
    const u = new URL(s);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname ? u.href : '';
  } catch {
    return '';
  }
}
export const PER_PAGINA = 50;
export const RILETTURA_MS = 10 * 60 * 1000;
const SKIPTOKEN = /^Paged=TRUE(&[A-Za-z_]+=[^&]{0,80}){0,4}$/;

const odata = v => `'${String(v).replace(/'/g, "''")}'`;
const giorno = v => (v ? String(v).slice(0, 10) : '');

// Dalla descrizione: «… lista aggiornata il 02/12/2026 21:00 …».
export function aggiornataDa(descrizione) {
  const m = /lista aggiornata il (\d{2}\/\d{2}\/\d{4} \d{2}:\d{2})/i.exec(String(descrizione || ''));
  return m ? m[1] : '';
}

export function filtroDi({ cantiere, stato, fornitore }) {
  const parti = [];
  if (cantiere) parti.push(`Commessa eq ${odata(cantiere)}`);
  if (stato) parti.push(`Stato eq ${odata(stato)}`);
  if (fornitore) parti.push(`startswith(Title,${odata(fornitore)})`);
  return parti.join(' and ');
}

// `chiama(indirizzo)` restituisce il JSON della risposta o lancia un errore con
// lo stato (in esercizio: token dell'identità gestita e fetch; nei collaudi la
// lista finta).
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Perché la lettura non è riuscita, in un codice per la risposta: ogni causa
// la sua frase sul telefono (soglia, lista assente, accesso negato, altro).
export function causaErroreLista(e) {
  if (e && e.campiMancanti) return 'lista_campi_mancanti';
  if (e && /threshold|SPQueryThrottledException/i.test(String(e.message || ''))) return 'lista_soglia';
  if (e && e.stato === 404) return 'lista_non_trovata';
  if (e && (e.stato === 401 || e.stato === 403)) return 'lista_accesso_negato';
  return 'errore_lista';
}

// La lista si legge per id se c'è (`idLista`, impostazione
// LISTA_STATO_FATTURE_ID): non cambia se qualcuno rinomina la lista. Senza, per
// titolo.
export function creaListaStatoFatture({ sito, lista = 'StatoFatture', idLista = '', chiama, ora = () => Date.now() }) {
  if (idLista && !GUID.test(String(idLista))) throw new Error(`id della lista non valido: ${idLista}`);
  const radice = `${String(sito).replace(/\/+$/, '')}/_api/web/lists`;
  const base = idLista ? `${radice}(guid'${idLista}')` : `${radice}/getbytitle('${encodeURIComponent(lista)}')`;
  let campiLetti = null; // { quando, presenti: Set }
  let descrizioneLetta = null; // { quando, testo }

  async function controllaCampi() {
    if (!campiLetti || ora() - campiLetti.quando > RILETTURA_MS) {
      const r = await chiama(`${base}/fields?$select=InternalName`);
      campiLetti = { quando: ora(), presenti: new Set((r.value || []).map(c => c.InternalName)) };
    }
    const mancanti = CAMPI.filter(c => !campiLetti.presenti.has(c));
    if (mancanti.length > 0) {
      // Alla prossima ricerca si rilegge: le Fatture potrebbero averla sistemata.
      campiLetti = null;
      const e = new Error(`campi mancanti nella lista ${lista}: ${mancanti.join(', ')}`);
      e.campiMancanti = mancanti;
      throw e;
    }
  }

  async function descrizione() {
    if (!descrizioneLetta || ora() - descrizioneLetta.quando > RILETTURA_MS) {
      const r = await chiama(`${base}?$select=Description`);
      descrizioneLetta = { quando: ora(), testo: String((r && r.Description) || '') };
    }
    return descrizioneLetta.testo;
  }

  return {
    STATI,
    continuaValido: t => typeof t === 'string' && SKIPTOKEN.test(t),
    async cerca(filtri, continua = '') {
      await controllaCampi();
      const query = [
        `$select=${CAMPI.join(',')}`,
        `$filter=${encodeURIComponent(filtroDi(filtri))}`,
        `$orderby=${encodeURIComponent('DataFattura desc')}`,
        `$top=${PER_PAGINA}`,
        ...(continua ? [`$skiptoken=${encodeURIComponent(continua)}`] : []),
      ].join('&');
      let pagina;
      try {
        pagina = await chiama(`${base}/items?${query}`);
      } catch (e) {
        // Una colonna tolta dopo l'ultima lettura dei campi: SharePoint risponde
        // 400 al `$select`. Si rileggono subito i campi, così l'errore dice
        // quale manca invece di un «non risponde» generico.
        if (e && e.stato === 400) {
          campiLetti = null;
          await controllaCampi();
        }
        throw e;
      }
      let prossima = '';
      const link = pagina && pagina['odata.nextLink'];
      if (link) {
        try {
          prossima = new URL(link).searchParams.get('$skiptoken') || '';
        } catch {
          prossima = '';
        }
      }
      const testo = await descrizione().catch(() => '');
      return {
        righe: ((pagina && pagina.value) || []).slice(0, PER_PAGINA).map(r => ({
          fornitore: String(r.Title || ''),
          numero: String(r.Numero || ''),
          data: giorno(r.DataFattura),
          commessa: String(r.Commessa || ''),
          commesse: String(r.Commesse || ''),
          totale: typeof r.Totale === 'number' ? r.Totale : (r.Totale === null || r.Totale === undefined || r.Totale === '' ? null : Number(r.Totale)),
          stato: String(r.Stato || ''),
          pagataIl: giorno(r.PagataIl),
          scadenza: giorno(r.Scadenza),
          // Testo, o colonna «collegamento» di SharePoint, che in REST arriva
          // come `{ Description, Url }` (le Fatture la chiamano «collegamento,
          // testo “Apri PDF”», ritorno del 05/12 18:32): si prende `Url`.
          fattura: collegamentoValido(r.Fattura && typeof r.Fattura === 'object' ? r.Fattura.Url : r.Fattura),
        })),
        continua: SKIPTOKEN.test(prossima) ? prossima : '',
        nota: testo,
        aggiornata: aggiornataDa(testo),
      };
    },
  };
}
