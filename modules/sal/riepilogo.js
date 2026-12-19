// «Cosa stai pagando» (dalla 0.63.1): il riepilogo in parole del conteggio.
// Fatto a regole, senza intelligenza artificiale: le righe si raggruppano per
// lavorazione (o voce del dizionario, o voce del fornitore) e se ne dice dove
// stanno (scala, piano, alloggio; quello che manca non si dice). Le frasi
// vanno per importo, le prime FRASI_MAX in vista e il resto in «e altre n voci».
// Le righe in meno vanno in una frase a parte, «Si scala: …». Si dice solo ciò
// che si paga: niente righe sospese, niente righe «Non va bene», niente su ciò
// che manca. Come la scheda: nessuna copia, si legge da ciò che è già a video.
import { scappaHtml as e } from '../../core/impostazioni.js';
import { importoRiga, rigaPagata } from './importi.js';
import { eTutti } from './nostro.js';

export const FRASI_MAX = 7;
const POSIZIONI_MAX = 3;
const OGGETTO_MAX = 80;
const EURO = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
// «N/D» e «—» sono campi vuoti scritti dal giro: non si dicono.
const pieno = v => typeof v === 'string' && !/^(n\/?d|—|-)?$/i.test(v.trim());
// L'importo che si paga: il ricalcolato, se c'è; altrimenti il dichiarato
// (dalla 0.65.1 da importi.js, la stessa regola del nostro SAL e di «Va bene»).
export const importoDi = importoRiga;

export function oggettoDi(r) {
  const t = [r.lavorazione, r.voceDizionario, r.voceFornitore].find(pieno) || '';
  const s = t.trim().replace(/\s+/g, ' ');
  return s.length > OGGETTO_MAX ? `${s.slice(0, OGGETTO_MAX - 1)}…` : s;
}

// «scala A, piano 2, alloggio 5»; senza alloggio niente (dalla 0.72.0: un alloggio
// vuoto è un campo non assegnato, non «parti comuni», che la codifica scrive con
// «Tutti» o con un piano senza unità; Designer, 19/12/2026 17:04). Se non c'è
// né scala né piano né alloggio si usa la posizione scritta, se c'è; se non c'è
// niente, niente (mai un «—» vuoto). Dalla 0.72.0 «Tutti» del giro si dice al suo
// genere: «tutte le scale», «tutti i piani», «tutti gli alloggi» (non «scala Tutti»);
// con le correzioni accese valgono scala, piano e alloggio corretti, come nel nostro SAL.
const valoreDi = (r, k) => (r.daPagare && typeof r.daPagare[k] === 'string' ? r.daPagare[k] : r[k]);
const parte = (v, nome, tutti) => (eTutti(v) ? tutti : `${nome} ${v.trim()}`);
export function posizioneDi(r) {
  const p = [];
  const [scala, piano, unita] = ['scala', 'piano', 'unita'].map(k => valoreDi(r, k));
  if (pieno(scala)) p.push(parte(scala, 'scala', 'tutte le scale'));
  if (pieno(piano)) p.push(parte(piano, 'piano', 'tutti i piani'));
  if (pieno(unita)) p.push(parte(unita, 'alloggio', 'tutti gli alloggi'));
  if (p.length) return p.join(', ');
  return pieno(r.posizione) ? r.posizione.trim() : '';
}

const pagata = r => rigaPagata(r) && importoDi(r) !== null && importoDi(r) !== 0;

export function gruppiPagamenti(righe) {
  const piu = new Map();
  const meno = new Map();
  for (const r of (righe || []).filter(pagata)) {
    const imp = importoDi(r);
    const dove = imp < 0 ? meno : piu;
    const chi = oggettoDi(r) || 'Voce senza descrizione';
    const chiave = chi.toLowerCase();
    if (!dove.has(chiave)) dove.set(chiave, { oggetto: chi, importo: 0, righe: 0, posizioni: [] });
    const g = dove.get(chiave);
    g.importo += imp;
    g.righe += 1;
    const pos = posizioneDi(r);
    if (pos && !g.posizioni.includes(pos)) g.posizioni.push(pos);
  }
  const ordina = m => [...m.values()].sort((a, b) => Math.abs(b.importo) - Math.abs(a.importo) || a.oggetto.localeCompare(b.oggetto, 'it'));
  return { piu: ordina(piu), meno: ordina(meno) };
}

const dove = g => {
  if (g.posizioni.length === 0) return '';
  // La stessa scala per tutte si dice una volta: «scala B: piano 1, …; piano 2, …».
  const scale = new Set(g.posizioni.map(p => (/^scala [^,]+/.exec(p) || [''])[0]));
  const comune = scale.size === 1 && [...scale][0] && g.posizioni.length > 1 ? [...scale][0] : '';
  const parti = g.posizioni.slice(0, POSIZIONI_MAX).map(p => (comune ? p.slice(comune.length).replace(/^, /, '') || 'tutta' : p));
  const viste = `${comune ? `${comune}: ` : ''}${parti.join('; ')}`;
  const altre = g.posizioni.length - POSIZIONI_MAX;
  // «e un'altra posizione» con una, «e altre N posizioni» con più (Designer, 19/12/2026 17:04, correzione 6).
  return ` — ${viste}${altre > 0 ? (altre === 1 ? ' e un\'altra posizione' : ` e altre ${altre} posizioni`) : ''}`;
};
export const fraseDi = g => `${g.oggetto}${dove(g)}: ${EURO.format(g.importo)}`;

export function riepilogoPagamenti(righe) {
  const { piu, meno } = gruppiPagamenti(righe);
  if (piu.length === 0 && meno.length === 0) return '';
  const viste = piu.slice(0, FRASI_MAX);
  const resto = piu.slice(FRASI_MAX);
  const restoTot = resto.reduce((s, g) => s + g.importo, 0);
  const li = g => `<li>${e(fraseDi(g))}</li>`;
  return `<section class="sal-scheda sal-pad sal-riepilogo" id="sal-riepilogo" aria-labelledby="sal-riepilogo-titolo">
    <h3 class="sal-blocco-titolo" id="sal-riepilogo-titolo">Cosa stai pagando</h3>
    ${viste.length ? `<ul class="sal-riepilogo-frasi">${viste.map(li).join('')}</ul>` : ''}
    ${resto.length ? `<details class="sal-riepilogo-resto" id="sal-riepilogo-resto"><summary>e altre ${resto.length === 1 ? '1 voce' : `${resto.length} voci`} per ${e(EURO.format(restoTot))}</summary>
      <ul class="sal-riepilogo-frasi">${resto.map(li).join('')}</ul></details>` : ''}
    ${meno.length ? `<p class="sal-riepilogo-meno" id="sal-riepilogo-meno">Si scala: ${e(meno.map(g => `${g.oggetto}${dove(g)} (${EURO.format(g.importo)})`).join('; '))}.</p>` : ''}
  </section>`;
}
