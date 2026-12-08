// La lista «ValidazioniFatture» finta (dalla 0.60.0), per i collaudi delle
// funzioni e dell'app. Risponde agli indirizzi REST di src/lista-validazioni.js
// e fa come SharePoint dove conta:
//   - `/fields` elenca le colonne (un collaudo le accorcia per il campo mancante);
//   - GET `/items` con `$filter` `Col eq '…'` (una condizione), `$orderby`
//     `ID desc` o `ID asc`, `$top`, pagine con `odata.nextLink`;
//   - POST `/items`: una riga nuova con ID crescente; `Title` (IdEvento) unico:
//     un doppione risponde 400, come una colonna a valori unici;
//   - guasti: `non_trovata` (404), `negato` (403 su tutto), `scrittura_negata`
//     (403 solo sul POST).
// Righe solo inventate.
export const COLONNE_VALIDAZIONI = ['ID', 'Title', 'Chiave', 'NumeroLinea', 'IdPersona', 'Persona', 'Esito', 'Nota', 'Quando', 'GiratoDa', 'GiratoIl', 'Dispositivo'];
export const INDICIZZATE_VALIDAZIONI = ['ID', 'Title', 'Chiave', 'IdPersona', 'Quando'];

const errore = (stato, testo, metodo = 'GET') => {
  const e = new Error(`SharePoint ${metodo} ${stato} ${testo}`);
  e.stato = stato;
  return e;
};

export function creaListaValidazioniFinta() {
  const stato = { colonne: new Set(COLONNE_VALIDAZIONI), richieste: [], scritture: [], guasto: '', righe: [] };
  let prossimoId = 1;
  async function chiama(indirizzo, { metodo = 'GET', corpo } = {}) {
    stato.richieste.push(`${metodo} ${indirizzo}`);
    if (stato.guasto === 'non_trovata') throw errore(404, "List 'ValidazioniFatture' does not exist at site.", metodo);
    if (stato.guasto === 'negato') throw errore(403, 'Access denied.', metodo);
    const url = new URL(indirizzo);
    const percorso = decodeURIComponent(url.pathname);
    if (percorso.endsWith('/fields')) return { value: [...stato.colonne].map(c => ({ InternalName: c })) };
    if (!percorso.endsWith('/items')) throw errore(400, 'indirizzo non capito', metodo);
    if (metodo === 'POST') {
      if (stato.guasto === 'scrittura_negata') throw errore(403, 'Access denied.', metodo);
      const fuori = Object.keys(corpo).find(c => !stato.colonne.has(c) || c === 'ID');
      if (fuori) throw errore(400, `The property '${fuori}' does not exist.`, metodo);
      if (!corpo.Title) throw errore(400, 'Title obbligatorio', metodo);
      if (stato.righe.some(r => r.Title === corpo.Title)) throw errore(400, 'valore duplicato in una colonna a valori unici', metodo);
      const riga = { ...corpo, ID: prossimoId };
      prossimoId += 1;
      stato.righe.push(riga);
      stato.scritture.push(riga);
      return { ...riga };
    }
    const q = url.searchParams;
    const select = (q.get('$select') || '').split(',').filter(Boolean);
    const assente = select.find(c => !stato.colonne.has(c));
    if (assente) throw errore(400, `The field or property '${assente}' does not exist.`);
    const filtro = q.get('$filter') || '';
    let prova = () => true;
    if (filtro) {
      const m = /^(\w+) eq '((?:[^']|'')*)'$/.exec(filtro);
      if (!m) throw errore(400, `filtro non capito: ${filtro}`);
      if (!INDICIZZATE_VALIDAZIONI.includes(m[1])) throw errore(400, `colonna non indicizzata: ${m[1]}`);
      const valore = m[2].replace(/''/g, "'");
      prova = r => String(r[m[1]] ?? '') === valore;
    }
    const [ordine, verso] = (q.get('$orderby') || 'ID asc').split(' ');
    if (ordine !== 'ID') throw errore(400, `ordinamento non previsto: ${ordine}`);
    const top = Number(q.get('$top') || 100);
    const ordinate = stato.righe.filter(prova).sort((a, b) => (a.ID - b.ID) * (verso === 'desc' ? -1 : 1));
    let da = 0;
    const salto = q.get('$skiptoken');
    if (salto) {
      const id = Number(new URLSearchParams(salto).get('p_ID'));
      da = ordinate.findIndex(r => r.ID === id) + 1;
    }
    const pagina = ordinate.slice(da, da + top);
    const risposta = { value: pagina.map(r => Object.fromEntries(select.map(c => [c, r[c] ?? null]))) };
    if (da + top < ordinate.length) {
      const prossimo = new URL(indirizzo);
      prossimo.searchParams.set('$skiptoken', `Paged=TRUE&p_ID=${pagina[pagina.length - 1].ID}`);
      risposta['odata.nextLink'] = prossimo.toString();
    }
    return risposta;
  }
  return { chiama, stato };
}
