// La lista «EsitiRigheFatture» finta (dalla 0.61.0), per i collaudi delle
// funzioni e dell'app. Risponde agli indirizzi REST di src/lista-esiti-righe.js
// e fa come SharePoint dove conta:
//   - `/fields` elenca le colonne (un collaudo le accorcia per il campo mancante);
//   - GET `/items` con `$filter` `Chiave eq '…'` (solo colonne indicizzate,
//     una condizione), `$orderby` `ID asc`, `$top`, pagine con `odata.nextLink`;
//   - niente scritture: la lista la scrive solo il giro delle Fatture;
//   - guasti: `non_trovata` (404), `negato` (403), `soglia` (500 con il
//     messaggio della soglia).
// Le colonne sono quelle vere (schema di Fatture del 08/12/2026 21:25):
// `NumeroLinea` è testo, `Colore` una scelta, `DataPrezzo` una data. Righe solo inventate.
export const COLONNE_ESITI_RIGHE = [
  'ID', 'Title', 'Chiave', 'NumeroLinea', 'ChiaveRiga', 'Descrizione', 'Quantita', 'UnitaMisura', 'PrezzoUnitario', 'PrezzoTotale', 'Famiglia',
  'Colore', 'Motivo', 'PrezzoAtteso', 'FontePrezzo', 'DataPrezzo', 'Differenza',
  'DocumentoConcordato', 'PaginaConcordato', 'CertificatoSal', 'LinkSal',
  'Commessa', 'Fase', 'Attivita', 'Lavorazione', 'IdGiro',
];
export const INDICIZZATE_ESITI_RIGHE = ['ID', 'Chiave', 'ChiaveRiga'];

const errore = (stato, testo, metodo = 'GET') => {
  const e = new Error(`SharePoint ${metodo} ${stato} ${testo}`);
  e.stato = stato;
  return e;
};

// Le righe di prova di una fattura: tre righe di materiale (verde, giallo,
// rosso) e, se `sal`, due voci di un SAL con la riga ripetuta.
export function righeDiProva(chiave, { sito = 'https://esempio.sharepoint.invalid/sites/prova', sal = false, primoId = 1 } = {}) {
  let id = primoId;
  const riga = (n, campi) => ({
    ID: id++, Chiave: chiave, NumeroLinea: String(n), ChiaveRiga: `${chiave}|${n}`, Famiglia: 'B', IdGiro: 'giro-di-prova', Commessa: 'MNG', Fase: 'Strutture', Attivita: 'Getti', Lavorazione: 'Calcestruzzo', ...campi,
  });
  const righe = [
    riga(1, {
      Descrizione: 'Calcestruzzo di prova C25/30', Quantita: 12, UnitaMisura: 'mc', PrezzoUnitario: 100, PrezzoTotale: 1200,
      Colore: 'Verde', Motivo: 'Prezzo uguale al concordato', PrezzoAtteso: 100, FontePrezzo: 'Concordato', DataPrezzo: '2026-01-10T12:00:00Z', Differenza: 0,
      DocumentoConcordato: 'Listino di prova 2026', PaginaConcordato: '3',
    }),
    riga(2, {
      Descrizione: 'Pompa di prova', Quantita: 1, UnitaMisura: 'nr', PrezzoUnitario: 250, PrezzoTotale: 250,
      Colore: 'Giallo', Motivo: 'Nessuno storico per questo articolo', PrezzoAtteso: null, FontePrezzo: '', DataPrezzo: '', Differenza: null,
    }),
    riga(3, {
      Descrizione: 'Ferro di prova B450C', Quantita: 800, UnitaMisura: 'kg', PrezzoUnitario: 1.2, PrezzoTotale: 960,
      Colore: 'Rosso', Motivo: 'Sopra il massimo degli ultimi 12 mesi', PrezzoAtteso: 1, FontePrezzo: 'Mediana12Mesi', DataPrezzo: '2026-01-15T00:00:00Z', Differenza: 20,
    }),
  ];
  if (sal) {
    const voce = (r, ripetuta, campi) => ({
      ID: id++, Chiave: chiave, NumeroLinea: null, ChiaveRiga: `${chiave}|S7|${r}${ripetuta ? `#${ripetuta}` : ''}`, IdGiro: 'giro-di-prova',
      CertificatoSal: 'SAL 7', Famiglia: 'A', LinkSal: `${sito}/CertificatiSal/sal-di-prova-7.pdf`, Commessa: 'MNG', ...campi,
    });
    righe.push(
      voce('12', 0, { Descrizione: 'Muratura di prova', Quantita: 40, UnitaMisura: 'mq', PrezzoUnitario: 30, PrezzoTotale: 1200, Colore: 'Verde', Motivo: 'Voce uguale al listino delle lavorazioni', PrezzoAtteso: 30, FontePrezzo: 'Concordato', Differenza: 0 }),
      voce('12', 2, { Descrizione: 'Muratura di prova, secondo tratto', Quantita: 10, UnitaMisura: 'mq', PrezzoUnitario: 33, PrezzoTotale: 330, Colore: 'Rosso', Motivo: 'Voce sopra il listino delle lavorazioni', PrezzoAtteso: 30, FontePrezzo: 'Concordato', Differenza: 10 }),
    );
  }
  return righe;
}

export function creaListaEsitiRigheFinta() {
  // `troppe`: quante risposte 429 dare ancora alle letture delle righe
  // (`troppeDopo`: solo dalla pagina che ha il $skiptoken); `riprovaDopo`: il
  // Retry-After, in secondi (null: senza); `indicizzate`: le colonne con l'indice.
  const stato = { colonne: new Set(COLONNE_ESITI_RIGHE), richieste: [], guasto: '', righe: [], troppe: 0, troppeDopo: false, riprovaDopo: 1, indicizzate: new Set(INDICIZZATE_ESITI_RIGHE) };
  async function chiama(indirizzo, { metodo = 'GET' } = {}) {
    stato.richieste.push(`${metodo} ${indirizzo}`);
    if (metodo !== 'GET') throw errore(405, 'la lista degli esiti si legge e basta', metodo);
    if (stato.guasto === 'non_trovata') throw errore(404, "List 'EsitiRigheFatture' does not exist at site.");
    if (stato.guasto === 'negato') throw errore(403, 'Access denied.');
    const url = new URL(indirizzo);
    const percorso = decodeURIComponent(url.pathname);
    if (percorso.endsWith('/fields')) return { value: [...stato.colonne].map(c => ({ InternalName: c, Indexed: stato.indicizzate.has(c) })) };
    if (!percorso.endsWith('/items')) throw errore(400, 'indirizzo non capito');
    if (stato.guasto === 'soglia') throw errore(500, 'The attempted operation is prohibited because it exceeds the list view threshold.');
    const q = url.searchParams;
    if (stato.troppe > 0 && (!stato.troppeDopo || q.get('$skiptoken'))) {
      stato.troppe -= 1;
      const e = errore(429, 'The request has been throttled.');
      if (stato.riprovaDopo !== null) e.riprovaDopo = stato.riprovaDopo;
      throw e;
    }
    const select = (q.get('$select') || '').split(',').filter(Boolean);
    const assente = select.find(c => !stato.colonne.has(c));
    if (assente) throw errore(400, `The field or property '${assente}' does not exist.`);
    const filtro = q.get('$filter') || '';
    const m = /^(\w+) eq '((?:[^']|'')*)'$/.exec(filtro);
    if (!m) throw errore(400, `filtro non capito: ${filtro}`);
    if (!INDICIZZATE_ESITI_RIGHE.includes(m[1])) throw errore(400, `colonna non indicizzata: ${m[1]}`);
    const valore = m[2].replace(/''/g, "'");
    if ((q.get('$orderby') || 'ID asc') !== 'ID asc') throw errore(400, 'ordinamento non previsto');
    const top = Number(q.get('$top') || 100);
    const ordinate = stato.righe.filter(r => String(r[m[1]] ?? '') === valore).sort((a, b) => a.ID - b.ID);
    const salto = q.get('$skiptoken');
    const dopo = salto ? Number(/p_ID=([0-9]+)/.exec(salto)?.[1] || 0) : 0;
    const pagina = ordinate.filter(r => r.ID > dopo).slice(0, top);
    const resto = ordinate.filter(r => r.ID > dopo).length > top;
    const ultima = pagina[pagina.length - 1];
    return {
      value: pagina.map(r => Object.fromEntries(select.map(c => [c, r[c] ?? null]))),
      ...(resto ? { 'odata.nextLink': `${url.origin}${url.pathname}?$skiptoken=${encodeURIComponent(`Paged=TRUE&p_ID=${ultima.ID}`)}` } : {}),
    };
  }
  return { stato, chiama };
}
