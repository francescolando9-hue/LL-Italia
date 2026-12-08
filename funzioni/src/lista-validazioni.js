// La lista «ValidazioniFatture» (dalla 0.60.0, specifica del pannello di
// validazione delle fatture, §2.4 e §3).
//
// Sito Cantieri LL. Lo schema lo tengono le Fatture; la scrive l'App, dalla
// persona firmata. Una riga per EVENTO, mai riscritta né cancellata:
//   - il GIRO di Francesco a una persona: `Esito` vuoto, `GiratoDa`/`GiratoIl`;
//   - ogni VALIDAZIONE: `Esito` (Va bene / Da rivedere / Non va bene), `Nota`,
//     e il giro a cui risponde (`GiratoDa`/`GiratoIl` ripetuti).
// Conta l'ultima validazione di una persona per una fattura (`Quando`); lo
// storico resta. Nella lista non vanno fornitore, numero, importo o stato: si
// leggono dalla lista `StatoFatture` per `Chiave` (niente seconde copie, §2.2).
//
// Colonne (proposta dell'App alle Fatture dell'08/12/2026 14:56; i nomi interni
// sono quelli che le Fatture confermano: se cambiano, cambiano QUI e nel
// collaudo):
//   Title        IdEvento (UUID scritto dall'App: una scrittura ripetuta si
//                riconosce e non si raddoppia), indicizzata, unica
//   Chiave       la fattura, come in StatoFatture, indicizzata
//   NumeroLinea  vuota = intera fattura (sempre vuota nella 0.60.0)
//   IdPersona    a chi è girata / chi valida (id dell'identità), indicizzata
//   Persona      la firma della persona («Nome Cognome»)
//   Esito        vuoto = giro
//   Nota         al massimo 500 caratteri
//   Quando       data e ora della riga (server, UTC), indicizzata
//   GiratoDa, GiratoIl, Dispositivo (impronta di chi ha firmato)
//
// Regole per la soglia delle 5.000 righe: filtri solo su colonne indicizzate
// (`IdPersona`, `Chiave`, `Title`), un'unica condizione per richiesta; l'elenco
// di Francesco legge le ultime righe per ID (sempre indicizzato), senza filtro.
//
// `chiama(indirizzo, { metodo, corpo })` restituisce il JSON della risposta o
// lancia un errore con `stato` (in esercizio: token dell'identità gestita e
// fetch; nei collaudi la lista finta).

export const CAMPI_VALIDAZIONI = ['ID', 'Title', 'Chiave', 'NumeroLinea', 'IdPersona', 'Persona', 'Esito', 'Nota', 'Quando', 'GiratoDa', 'GiratoIl', 'Dispositivo'];
// I campi che si scrivono (i nomi interni sono quelli di sopra, senza `ID`).
export const ESITI = ['Va bene', 'Da rivedere', 'Non va bene'];
export const NOTA_MAX = 500;
export const ID_EVENTO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// Quante righe si leggono al massimo per una persona o una fattura, e quante
// ne legge l'elenco di Francesco (le più recenti).
export const MAX_RIGHE = 2000;
export const RIGHE_ELENCO = 500;
const RILETTURA_MS = 10 * 60 * 1000;
const SKIPTOKEN = /^Paged=TRUE(&[A-Za-z_]+=[^&]{0,80}){0,4}$/;

const odata = v => `'${String(v).replace(/'/g, "''")}'`;

// Perché la lista delle validazioni non risponde, in un codice per l'app.
export function causaErroreValidazioni(e) {
  if (e && e.campiMancanti) return 'validazioni_campi_mancanti';
  if (e && e.stato === 404) return 'validazioni_non_trovata';
  if (e && (e.stato === 401 || e.stato === 403)) return e.scrittura ? 'validazioni_scrittura_negata' : 'validazioni_accesso_negato';
  if (e && /threshold|SPQueryThrottledException/i.test(String(e.message || ''))) return 'validazioni_soglia';
  return 'errore_validazioni';
}

// Una riga com'è usata dalla funzione.
export function vistaValidazione(r) {
  return {
    id: Number(r.ID) || 0,
    idEvento: String(r.Title || ''),
    chiave: String(r.Chiave || ''),
    numeroLinea: r.NumeroLinea === null || r.NumeroLinea === undefined || r.NumeroLinea === '' ? null : Number(r.NumeroLinea),
    idPersona: String(r.IdPersona || ''),
    persona: String(r.Persona || ''),
    esito: ESITI.includes(r.Esito) ? r.Esito : '',
    nota: String(r.Nota || ''),
    quando: String(r.Quando || ''),
    giratoDa: String(r.GiratoDa || ''),
    giratoIl: String(r.GiratoIl || ''),
  };
}

export function creaListaValidazioni({ sito, lista = 'ValidazioniFatture', chiama, ora = () => Date.now() }) {
  const base = `${String(sito).replace(/\/+$/, '')}/_api/web/lists/getbytitle('${encodeURIComponent(lista)}')`;
  let campiLetti = null;

  async function controllaCampi() {
    if (!campiLetti || ora() - campiLetti.quando > RILETTURA_MS) {
      const r = await chiama(`${base}/fields?$select=InternalName`);
      campiLetti = { quando: ora(), presenti: new Set(((r && r.value) || []).map(c => c.InternalName)) };
    }
    const mancanti = CAMPI_VALIDAZIONI.filter(c => !campiLetti.presenti.has(c));
    if (mancanti.length > 0) {
      campiLetti = null;
      const e = new Error(`campi mancanti nella lista ${lista}: ${mancanti.join(', ')}`);
      e.campiMancanti = mancanti;
      throw e;
    }
  }

  // Tutte le righe di un filtro, a pagine da 500, fino a `MAX_RIGHE`.
  async function righe(filtro, { orderby = 'ID desc', massimo = MAX_RIGHE } = {}) {
    await controllaCampi();
    const primo = [
      `$select=${CAMPI_VALIDAZIONI.join(',')}`,
      ...(filtro ? [`$filter=${encodeURIComponent(filtro)}`] : []),
      `$orderby=${encodeURIComponent(orderby)}`,
      `$top=${Math.min(500, massimo)}`,
    ].join('&');
    const tutte = [];
    let indirizzo = `${base}/items?${primo}`;
    while (indirizzo && tutte.length < massimo) {
      const p = await chiama(indirizzo);
      tutte.push(...((p && p.value) || []));
      let salto = '';
      try {
        salto = p && p['odata.nextLink'] ? new URL(p['odata.nextLink']).searchParams.get('$skiptoken') || '' : '';
      } catch {
        salto = '';
      }
      indirizzo = salto && SKIPTOKEN.test(salto) ? `${base}/items?${primo}&$skiptoken=${encodeURIComponent(salto)}` : '';
    }
    return tutte.slice(0, massimo).map(vistaValidazione);
  }

  return {
    controllaCampi,
    // Le righe di una persona: i giri a lei e le sue validazioni.
    diPersona: idPersona => righe(`IdPersona eq ${odata(idPersona)}`),
    // Le righe di una fattura: i giri e le validazioni di tutti.
    dellaFattura: chiave => righe(`Chiave eq ${odata(chiave)}`),
    // Le ultime righe, per l'elenco di chi amministra.
    ultime: () => righe('', { massimo: RIGHE_ELENCO }),
    async perIdEvento(idEvento) {
      const r = await righe(`Title eq ${odata(idEvento)}`, { massimo: 1 });
      return r[0] || null;
    },
    // Una riga nuova. `campi` coi nomi interni; i vuoti non si mandano.
    async scrivi(campi) {
      await controllaCampi();
      const corpo = Object.fromEntries(Object.entries(campi).filter(([, v]) => v !== '' && v !== null && v !== undefined));
      let r;
      try {
        r = await chiama(`${base}/items`, { metodo: 'POST', corpo });
      } catch (e) {
        // La scrittura ha il suo caso (permesso di scrittura, non di lettura).
        if (e && typeof e === 'object') e.scrittura = true;
        throw e;
      }
      return vistaValidazione({ ...corpo, ID: r && (r.ID || r.Id) });
    },
  };
}
