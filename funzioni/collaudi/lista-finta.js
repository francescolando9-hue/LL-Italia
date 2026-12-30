// La lista «Stato fatture» finta, per i collaudi delle funzioni e dell'app
// (dalla 0.50.0). Risponde agli stessi indirizzi REST che legge
// src/lista-stato-fatture.js e si comporta come SharePoint dove conta:
//
//   - **soglia:** sopra le `soglia` righe (5.000) una richiesta che filtra su una
//     colonna NON indicizzata, o non filtra affatto, o ordina su una colonna non
//     indicizzata, o la cui prima condizione tocca più di `soglia` righe,
//     risponde 500 «exceeds the list view threshold»;
//   - `$top` oltre 5.000 rifiutato; le pagine con `odata.nextLink` e
//     `$skiptoken` (`Paged=TRUE&p_DataFattura=…&p_ID=…`);
//   - un campo in `$select` che non c'è: 400, come SharePoint;
//   - `/fields` elenca le colonne che ha (`colonne`, che un collaudo può
//     accorciare per provare il campo mancante).
//
// Le righe sono INVENTATE (fornitori «Fornitore di prova NNN», importi
// calcolati): nessun dato vero entra qui.
export const COLONNE_VERE = ['ID', 'Title', 'Numero', 'DataFattura', 'Commessa', 'Commesse', 'Societa', 'Totale', 'Stato', 'Scadenza',
  'PagataIl', 'StatoMatrix', 'Fattura', 'Chiave'];
export const INDICIZZATE = ['ID', 'Title', 'DataFattura', 'Commessa', 'Stato', 'PagataIl', 'Chiave'];

const STATI_FINTI = ['Da pagare', 'Autorizzata, ancora da pagare', 'Pagata', 'Scaduta', 'Scaduta, autorizzata', 'Nota di credito', 'Annullata', 'Nulla da pagare', 'Chiedere a Contabilità', 'Fuori da Matrix'];
// Collegamento inventato alla copia leggibile, su un dominio che non esiste.
export const COPIA_FINTA = n => `http://server-di-prova.invalid/fatture/Prova/P-${n}.pdf`;

// `quante` righe inventate; `perCantiere` dice quante righe dare a ogni commessa
// (le altre vanno senza commessa).
export function righeInventate(quante, perCantiere = { MNG: 2400, MAR: 1500, 'SNZ2.1': 900, BRU: 300 }) {
  const righe = [];
  const commesse = Object.entries(perCantiere).flatMap(([c, n]) => Array(n).fill(c));
  for (let i = 0; i < quante; i += 1) {
    const giorno = new Date(Date.UTC(2025, 0, 1, 12) + (i * 7919 % 700) * 86400000);
    // Dalla 0.52.0 anche «Scaduta» (ogni 11); la copia leggibile su una riga
    // ogni due, così le righe senza pulsante ci sono sempre. «Scaduta,
    // autorizzata» (ogni 13) è rara, come nella lista vera.
    const stato = STATI_FINTI[i % 7 === 0 ? 0 : (i % 5 === 0 ? 1 : (i % 11 === 0 ? 3 : (i % 13 === 0 ? 4 : 2)))];
    righe.push({
      ID: i + 1,
      Title: `Fornitore di prova ${String(i % 120).padStart(3, '0')}`,
      Numero: `P-${i + 1}`,
      DataFattura: giorno.toISOString().replace('.000Z', 'Z'),
      Commessa: commesse[i] || '',
      Commesse: commesse[i] || '',
      Societa: 'Società di prova',
      Totale: Math.round(((i * 37) % 9000 + 100.25) * 100) / 100,
      Stato: stato,
      Scadenza: new Date(giorno.getTime() + 60 * 86400000).toISOString().replace('.000Z', 'Z'),
      PagataIl: stato === 'Pagata' ? new Date(giorno.getTime() + 30 * 86400000).toISOString().replace('.000Z', 'Z') : null,
      StatoMatrix: '',
      Fattura: i % 2 === 0 ? COPIA_FINTA(i + 1) : '',
      // Dalla 0.60.0 nella forma delle Fatture, con un «paese+IVA» inventato
      // (lettere, niente partita IVA vera): `ZZPROVA007|TD01|2025|P-8`.
      Chiave: `ZZPROVA${String(i % 120).padStart(3, '0')}|TD01|${giorno.getUTCFullYear()}|P-${i + 1}`,
    });
  }
  return righe;
}

const errore = (stato, testo) => {
  const e = new Error(`SharePoint GET ${stato} ${testo}`);
  e.stato = stato;
  return e;
};

// Spezza su ` and ` (o ` or `) fuori dagli apici e dalle parentesi: un nome
// di fornitore può contenere «and».
function spezza(testo, unione) {
  const parti = [];
  let livello = 0;
  let apice = false;
  let da = 0;
  for (let i = 0; i < testo.length; i += 1) {
    const ch = testo[i];
    if (ch === "'") apice = !apice;
    else if (!apice && ch === '(') livello += 1;
    else if (!apice && ch === ')') livello -= 1;
    else if (!apice && livello === 0 && testo.startsWith(unione, i)) {
      parti.push(testo.slice(da, i));
      da = i + unione.length;
      i += unione.length - 1;
    }
  }
  parti.push(testo.slice(da));
  return parti;
}

// Le condizioni di `$filter` che il codice scrive: `Col eq 'v'`,
// `startswith(Col,'v')` e, dalla 0.58.0, `(Col eq 'a' or Col eq 'b')` sulla
// stessa colonna, unite da `and`.
function leggiFiltro(testo) {
  if (!testo) return [];
  return spezza(testo, ' and ').map(parte => {
    const gruppo = /^\((.*)\)$/.exec(parte);
    if (gruppo) {
      const scelte = spezza(gruppo[1], ' or ').map(p => leggiFiltro(p)[0]);
      const colonne = new Set(scelte.map(s => s.colonna));
      // Dalla 0.83.0: `(Commessa eq 'X' or substringof('X',Commesse))`, su due colonne.
      if (colonne.size !== 1 && !gruppo[1].includes('substringof(')) throw errore(400, `filtro non capito: ${parte}`);
      if (colonne.size !== 1) return { colonna: scelte.map(s => s.colonna).join('+'), provaRiga: r => scelte.some(s => s.prova(r[s.colonna])) };
      return { colonna: scelte[0].colonna, prova: v => scelte.some(s => s.prova(v)) };
    }
    // Dalla scheda aperta per numero di riga: l'ID è un numero, senza apici.
    let m = /^ID eq (\d+)$/.exec(parte);
    if (m) return { colonna: 'ID', prova: v => Number(v) === Number(m[1]) };
    m = /^(\w+) eq '((?:[^']|'')*)'$/.exec(parte);
    if (m) return { colonna: m[1], prova: v => String(v ?? '') === m[2].replace(/''/g, "'") };
    // Dalla 0.60.0: `DataFattura le datetime'…'` (le precedenti di un fornitore).
    m = /^(\w+) le datetime'([0-9T:Z-]+)'$/.exec(parte);
    if (m) {
      const limite = m[2];
      return { colonna: m[1], prova: v => v !== null && v !== undefined && String(v) <= limite };
    }
    m = /^startswith\((\w+),'((?:[^']|'')*)'\)$/.exec(parte);
    if (m) {
      const inizio = m[2].replace(/''/g, "'").toLowerCase();
      return { colonna: m[1], prova: v => String(v ?? '').toLowerCase().startsWith(inizio) };
    }
    m = /^substringof\('((?:[^']|'')*)',(\w+)\)$/.exec(parte);
    if (m) {
      const pezzo = m[1].replace(/''/g, "'").toLowerCase();
      return { colonna: m[2], prova: v => String(v ?? '').toLowerCase().includes(pezzo) };
    }
    throw errore(400, `filtro non capito: ${parte}`);
  });
}

export function creaListaFinta({ righe = righeInventate(6000), soglia = 5000, descrizione = '' } = {}) {
  const stato = { colonne: new Set(COLONNE_VERE), richieste: [], descrizione, guasto: '' };
  async function chiama(indirizzo) {
    stato.richieste.push(indirizzo);
    if (stato.guasto === 'rete') throw errore(503, 'Service Unavailable');
    if (stato.guasto === 'non_trovata') throw errore(404, "List 'StatoFatture' does not exist at site.");
    if (stato.guasto === 'negato') throw errore(403, 'Access denied.');
    const url = new URL(indirizzo);
    const percorso = decodeURIComponent(url.pathname);
    if (percorso.endsWith('/fields')) return { value: [...stato.colonne].map(c => ({ InternalName: c })) };
    if (!percorso.endsWith('/items')) return { Description: stato.descrizione };
    const q = url.searchParams;
    const select = (q.get('$select') || '').split(',').filter(Boolean);
    const assente = select.find(c => !stato.colonne.has(c));
    if (assente) throw errore(400, `The field or property '${assente}' does not exist.`);
    const top = Number(q.get('$top') || 100);
    if (top > 5000) throw errore(400, '$top oltre 5000');
    const condizioni = leggiFiltro(q.get('$filter') || '');
    const [ordine, verso] = (q.get('$orderby') || 'ID asc').split(' ');
    // Senza filtro e senza ordinamento, a pagine non più grandi della soglia,
    // nell'ordine dell'ID: SharePoint la consente anche sopra la soglia (è la
    // lettura dell'elenco dei fornitori, dalla 0.58.0).
    const sfoglia = condizioni.length === 0 && !q.get('$orderby') && top <= soglia;
    if (righe.length > soglia && !sfoglia) {
      // Conta la prima condizione: se è indicizzata e resta sotto la soglia, le altre possono non
      // esserlo (documentazione di SharePoint; sulla lista vera `substringof` non è provato).
      const fuori = condizioni.slice(0, 1).find(c => !INDICIZZATE.includes(c.colonna));
      if (condizioni.length === 0 || fuori || !INDICIZZATE.includes(ordine)) {
        throw errore(500, 'The attempted operation is prohibited because it exceeds the list view threshold.');
      }
      const prima = righe.filter(r => condizioni[0].prova(r[condizioni[0].colonna])).length;
      if (prima > soglia) throw errore(500, 'The attempted operation is prohibited because it exceeds the list view threshold.');
    }
    const segno = verso === 'desc' ? -1 : 1;
    const ordinate = righe.filter(r => condizioni.every(c => (c.provaRiga ? c.provaRiga(r) : c.prova(r[c.colonna]))))
      .sort((a, b) => (String(a[ordine]).localeCompare(String(b[ordine])) || a.ID - b.ID) * segno);
    let da = 0;
    const salto = q.get('$skiptoken');
    if (salto) {
      const p = new URLSearchParams(salto);
      const id = Number(p.get('p_ID'));
      da = ordinate.findIndex(r => r.ID === id) + 1;
      if (da === 0) throw errore(400, 'skiptoken non valido');
    }
    const pagina = ordinate.slice(da, da + top);
    const risposta = {
      value: pagina.map(r => Object.fromEntries(select.map(c => [c, r[c] ?? null]))),
    };
    if (da + top < ordinate.length) {
      const ultima = pagina[pagina.length - 1];
      const token = `Paged=TRUE&p_${ordine}=${String(ultima[ordine])}&p_ID=${ultima.ID}`;
      const prossimo = new URL(indirizzo);
      prossimo.searchParams.set('$skiptoken', token);
      risposta['odata.nextLink'] = stato.guasto === 'nextlink' ? 'non-un-indirizzo' : prossimo.toString();
    }
    return risposta;
  }
  return { chiama, stato, righe };
}
