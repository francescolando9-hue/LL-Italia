// Gli importi del SAL in un posto solo (dalla 0.65.1, punti 4 e 5 della
// consegna; §2bis, punti 5 e 6 della revisione dell'usabilità).
//
// Una riga ha due importi: il dichiarato (del fornitore) e il ricalcolato (del
// giro, al prezzo di riferimento). Si paga il ricalcolato, se c'è; altrimenti
// il dichiarato. Il totale del SAL è la somma di ciò che si paga: righe non
// sospese e non «Non va bene» (come la bozza). «Il nostro SAL», «Cosa stai
// pagando» e il pulsante «Va bene» leggono da qui.
//
// La testata del conteggio (ConteggiSal) porta i totali del giro: il dichiarato
// è la somma dei dichiarati di tutte le righe; il ricalcolato, finché la bozza
// non c'è, la somma dei ricalcolati delle righe non sospese (dopo, il totale
// della bozza, che comprende le righe del registro: lì non si confronta). Se
// non coincidono con le righe, la scheda lo dice ben visibile.
import { scappaHtml as e } from '../../core/impostazioni.js';

// I testi (il dizionario delle parole del modulo, come TESTI_* negli altri file).
export const TESTI_IMPORTI = {
  // «Va bene» dice cosa si paga (punto 5): «Va bene · si paga 435,00 €».
  vaBenePaga: importo => `Va bene · si paga ${importo}`,
  testataDiversa: 'La testata e le righe non coincidono',
  dichiaratoDiverso: (testata, righe) => `Dichiarato: la testata dice ${testata}, le righe sommano ${righe}.`,
  ricalcolatoDiverso: (testata, righe) => `Ricalcolato: la testata dice ${testata}, le righe sommano ${righe}.`,
  testataSpiega: 'Fanno fede le righe: «Il nostro SAL» e «Cosa stai pagando» sommano quelle. Segnalalo all\'area SAL.',
};

const EURO = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const numero = v => typeof v === 'number' && Number.isFinite(v);
export const euroImporto = v => (numero(v) ? EURO.format(v) : '—');
// Al centesimo: 0,1 + 0,2 non deve sembrare diverso da 0,3.
const centesimi = v => Math.round(v * 100);

// L'importo che si paga per una riga, o null.
export const importoRiga = r => (numero(r.importoRicalcolato) ? r.importoRicalcolato : numero(r.importoDichiarato) ? r.importoDichiarato : null);
// Una riga entra nel SAL: non sospesa, non «Non va bene».
export const rigaPagata = r => !r.sospesa && !(r.validazione && r.validazione.esito === 'Non va bene');
// Il totale del SAL: un numero solo, da questa funzione sola.
export const totaleDelSal = righe => (righe || []).filter(rigaPagata).reduce((s, r) => s + (importoRiga(r) || 0), 0);

// Testata contro righe: { dichiarato, ricalcolato } con { testata, righe }
// solo dove non coincidono; `diverso` se almeno uno non coincide.
export function confrontoTestata(conteggio, righe) {
  const tutte = righe || [];
  const somma = (rr, campo) => rr.reduce((s, r) => s + (numero(r[campo]) ? r[campo] : 0), 0);
  const fuori = {};
  if (tutte.length && numero(conteggio.totaleDichiarato)) {
    const s = somma(tutte, 'importoDichiarato');
    if (centesimi(s) !== centesimi(conteggio.totaleDichiarato)) fuori.dichiarato = { testata: conteggio.totaleDichiarato, righe: s };
  }
  // Dopo la bozza il ricalcolato della testata è il totale della bozza.
  const conBozza = ['BozzaPronta', 'Emesso'].includes(conteggio.stato);
  const nonSospese = tutte.filter(r => !r.sospesa);
  if (!conBozza && nonSospese.length && numero(conteggio.totaleRicalcolato)) {
    const s = nonSospese.reduce((t, r) => t + (importoRiga(r) || 0), 0);
    if (centesimi(s) !== centesimi(conteggio.totaleRicalcolato)) fuori.ricalcolato = { testata: conteggio.totaleRicalcolato, righe: s };
  }
  return { ...fuori, diverso: Boolean(fuori.dichiarato || fuori.ricalcolato) };
}

// L'avviso ben visibile (rosso) quando testata e righe non coincidono; vuoto se coincidono.
export function avvisoTestata(conteggio, righe) {
  const c = confrontoTestata(conteggio, righe);
  if (!c.diverso) return '';
  const frasi = [
    c.dichiarato ? TESTI_IMPORTI.dichiaratoDiverso(euroImporto(c.dichiarato.testata), euroImporto(c.dichiarato.righe)) : '',
    c.ricalcolato ? TESTI_IMPORTI.ricalcolatoDiverso(euroImporto(c.ricalcolato.testata), euroImporto(c.ricalcolato.righe)) : '',
  ].filter(Boolean);
  return `<div class="avviso avviso-errore sal-avviso sal-testata-diversa" role="alert" id="sal-testata-diversa">
    <span><b>${e(TESTI_IMPORTI.testataDiversa)}.</b> ${frasi.map(f => e(f)).join(' ')} ${e(TESTI_IMPORTI.testataSpiega)}</span></div>`;
}

// Il testo del pulsante «Va bene» di una riga.
export const testoVaBene = r => (numero(importoRiga(r)) ? TESTI_IMPORTI.vaBenePaga(euroImporto(importoRiga(r))) : 'Va bene');
