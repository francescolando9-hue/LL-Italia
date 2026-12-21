// Gli importi del SAL in un posto solo (dalla 0.65.1, punti 4 e 5 della
// consegna; §2bis, punti 5 e 6 della revisione dell'usabilità).
//
// Dalla 0.65.1, seconda parte (scelta di Francesco dell'11/12/2026: «sulla
// riga si decide l'importo»), una riga si paga secondo la decisione presa:
//   - «Pago il dichiarato»: il dichiarato del fornitore (esito «Va bene»,
//     `pagamento` «Dichiarato» o vuoto: vuota vale «Dichiarato», SAL 11/12);
//   - «Pago il riferimento»: il ricalcolato del giro al prezzo di riferimento
//     (esito «Va bene», `pagamento` «Riferimento»);
//   - «Non la pago in questo SAL»: zero, esce dalle righe del SAL e torna nel
//     prossimo (esito «Rimandata»); «Non va bene» (contestata, della storia) zero;
//   - non ancora decisa (o «Da rivedere», della storia): quello che propone il
//     giro, il ricalcolato se c'è.
// Il totale «Da pagare, con le decisioni di oggi» è la somma: la stessa regola
// di `importoPagato` in funzioni/src/sal.js (il collaudo 92 le confronta).
//
// La testata del conteggio (ConteggiSal) porta i totali del giro: il dichiarato
// è la somma dei dichiarati di tutte le righe; il ricalcolato, finché la bozza
// non c'è, la somma dei ricalcolati delle righe non sospese. Se non coincidono
// con le righe, la pagina lo dice con l'avviso giallo sopra il totale.
import { scappaHtml as e } from '../../core/impostazioni.js';

// I testi (il dizionario delle parole del modulo, come TESTI_* negli altri file).
export const TESTI_IMPORTI = {
  // Le tre decisioni sulla riga (Designer, schizzo del passo 1).
  pagoDichiarato: importo => `Pago il dichiarato · ${importo}`,
  pagoRiferimento: importo => `Pago il riferimento · ${importo}`,
  nonPago: 'Non la pago in questo SAL',
  // La colonna «La tua decisione»: «✓ Pago 435,00 €».
  pago: importo => `Pago ${importo}`,
  nonPagata: 'Non la pago: torna nel prossimo SAL',
  contestata: 'Non va bene: fuori dal SAL',
  daRivedere: 'Da rivedere: va decisa di nuovo',
  nonDecisa: 'non ancora decisa',
  // L'avviso giallo (schizzo del Designer): una frase sola.
  testataTitolo: 'La testata non coincide con le righe.',
  testataDichiarato: (testata, righe) => `Il fornitore scrive ${testata} in testata, le sue righe fanno ${righe}.`,
  testataRicalcolato: (testata, righe) => `Il giro scrive ${testata} al riferimento, le righe fanno ${righe}.`,
  // n. 76 (Designer, 20/12/2026 14:57; risposta del SAL, 19/12/2026 16:34): sempre sopra «Da pagare», in grigio.
  chiedePaghi: (chiede, paghi) => `Il fornitore chiede ${chiede}; con le tue decisioni paghi ${paghi}.`,
  chiedePaghiNonTorna: (chiede, paghi) => `Le righe del fornitore fanno ${chiede}; con le tue decisioni paghi ${paghi}.`,
  perUfficio: 'Per l’ufficio',
  // Il riassunto delle decisioni al passo 4: «6 righe: 5 al dichiarato, 1 al riferimento · nessuna esclusa».
  riassunto: ({ righe, dichiarato, riferimento, escluse }) => `${righe} ${righe === 1 ? 'riga' : 'righe'}: ${[
    dichiarato ? `${dichiarato} al dichiarato` : '', riferimento ? `${riferimento} al riferimento` : '',
  ].filter(Boolean).join(', ') || 'nessuna pagata'} · ${escluse ? `${escluse} ${escluse === 1 ? 'esclusa' : 'escluse'}` : 'nessuna esclusa'}`,
};

const EURO = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const numero = v => typeof v === 'number' && Number.isFinite(v);
export const euroImporto = v => (numero(v) ? EURO.format(v) : '—');
// Al centesimo: 0,1 + 0,2 non deve sembrare diverso da 0,3.
const centesimi = v => Math.round(v * 100);

// Il dichiarato e il riferimento (ricalcolato) di una riga, o null.
export const importoDichiarato = r => (numero(r.importoDichiarato) ? r.importoDichiarato : null);
export const importoRiferimento = r => (numero(r.importoRicalcolato) ? r.importoRicalcolato : null);
// «Pago il riferimento» solo se la riga ha il prezzo di riferimento (SAL, 11/12/2026).
export const haRiferimento = r => numero(r.prezzoRiferimento) && numero(r.importoRicalcolato);

// La decisione presa sulla riga: 'dichiarato' | 'riferimento' | 'rimandata' |
// 'contestata' | 'rivedere' | '' (non ancora decisa).
export function decisioneDi(r) {
  const v = r && r.validazione;
  if (!v) return '';
  if (v.esito === 'Va bene') return v.pagamento === 'Riferimento' ? 'riferimento' : 'dichiarato';
  if (v.esito === 'Rimandata') return 'rimandata';
  if (v.esito === 'Non va bene') return 'contestata';
  if (v.esito === 'Da rivedere') return 'rivedere';
  return '';
}

// L'importo che si paga per una riga con la decisione di oggi, o null.
export function importoRiga(r) {
  if (r.sospesa) return 0;
  // Modulo rifatto: con le correzioni accese l'importo lo calcola il server (daPagare).
  if (r.daPagare) return r.daPagare.importo;
  const d = importoDichiarato(r);
  const rif = importoRiferimento(r);
  switch (decisioneDi(r)) {
    case 'dichiarato': return d ?? rif;
    case 'riferimento': return rif ?? d;
    case 'rimandata': case 'contestata': return 0;
    default: return rif ?? d;
  }
}
// Una riga entra nel SAL: non sospesa, non «Non va bene», non «Rimandata».
export const rigaPagata = r => (r.daPagare ? !r.sospesa && !r.daPagare.tolta && !r.daPagare.divisa
  : !r.sospesa && !['rimandata', 'contestata'].includes(decisioneDi(r)));
// Il totale del SAL: un numero solo, da questa funzione sola.
export const totaleDelSal = righe => (righe || []).filter(rigaPagata).reduce((s, r) => s + (importoRiga(r) || 0), 0);

// Il riassunto delle decisioni: { righe, dichiarato, riferimento, escluse }.
export function contaDecisioni(righe) {
  const attive = (righe || []).filter(r => !r.sospesa);
  const d = attive.map(decisioneDi);
  return {
    righe: attive.length,
    dichiarato: d.filter(x => x === 'dichiarato').length,
    riferimento: d.filter(x => x === 'riferimento').length,
    escluse: d.filter(x => x === 'rimandata' || x === 'contestata').length,
  };
}

// Testata contro righe: { dichiarato, ricalcolato } con { testata, righe }
// solo dove non coincidono; `diverso` se almeno uno non coincide.
export function confrontoTestata(conteggio, righe) {
  // Le righe del fornitore: non quelle aggiunte da noi né le parti di una riga divisa.
  const tutte = (righe || []).filter(r => !r.aggiunta && !r.divisaDa);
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
    const s = nonSospese.reduce((t, r) => t + (importoRiferimento(r) ?? importoDichiarato(r) ?? 0), 0);
    if (centesimi(s) !== centesimi(conteggio.totaleRicalcolato)) fuori.ricalcolato = { testata: conteggio.totaleRicalcolato, righe: s };
  }
  return { ...fuori, diverso: Boolean(fuori.dichiarato || fuori.ricalcolato) };
}

// n. 76, riga 1: «Il fornitore chiede X €; con le tue decisioni paghi Y €.», sempre, sopra «Da pagare».
// X = somma dei dichiarati delle righe del fornitore (non quelle aggiunte da noi né le parti di una riga divisa);
// Y = il totale a video; si rifà a ogni correzione.
export function rigaChiedePaghi(righe, totale, testataNonTorna = false) {
  const tutte = (righe || []).filter(r => !r.aggiunta && !r.divisaDa);
  if (!tutte.length || !numero(totale)) return '';
  const x = tutte.reduce((s, r) => s + (numero(r.importoDichiarato) ? r.importoDichiarato : 0), 0);
  return `<p class="sal-sec sal-chiede-paghi" id="sal-chiede-paghi">${e((testataNonTorna ? TESTI_IMPORTI.chiedePaghiNonTorna : TESTI_IMPORTI.chiedePaghi)(euroImporto(x), euroImporto(totale)))}</p>`;
}

// n. 76, riga 2: la fascia gialla solo quando la testata del fornitore non torna con le sue righe. Il confronto
// del giro (ricalcolato) non è più a video: sta in «Per l'ufficio».
export function avvisoTestata(conteggio, righe) {
  const c = confrontoTestata(conteggio, righe);
  if (!c.dichiarato) return '';
  return `<div class="avviso avviso-attenzione sal-avviso sal-testata-diversa" role="status" id="sal-testata-diversa">
    <span><span class="sal-avviso-segno" aria-hidden="true">▲</span> <b>${e(TESTI_IMPORTI.testataTitolo)}</b> ${e(TESTI_IMPORTI.testataDichiarato(euroImporto(c.dichiarato.testata), euroImporto(c.dichiarato.righe)))}</span></div>`;
}

// n. 76, riga 3: nel riquadro chiuso «Per l'ufficio» il confronto del giro (totale del giro contro i riferimenti
// delle righe). Vuoto se coincidono.
export function perUfficioSal(conteggio, righe) {
  const c = confrontoTestata(conteggio, righe);
  if (!c.ricalcolato) return '';
  return `<details class="sal-per-ufficio" id="sal-per-ufficio"><summary>${e(TESTI_IMPORTI.perUfficio)}</summary>
    <p class="sal-sec">${e(TESTI_IMPORTI.testataRicalcolato(euroImporto(c.ricalcolato.testata), euroImporto(c.ricalcolato.righe)))}</p></details>`;
}

// La colonna «La tua decisione»: { segno, testo, tono } ('ok' | 'errore' | 'attesa' | '').
export function laTuaDecisione(r) {
  const dec = decisioneDi(r);
  if (dec === 'dichiarato' || dec === 'riferimento') return { segno: '✓', testo: TESTI_IMPORTI.pago(euroImporto(importoRiga(r))), tono: 'ok' };
  if (dec === 'rimandata') return { segno: '✕', testo: TESTI_IMPORTI.nonPagata, tono: 'errore' };
  if (dec === 'contestata') return { segno: '✕', testo: TESTI_IMPORTI.contestata, tono: 'errore' };
  if (dec === 'rivedere') return { segno: '!', testo: TESTI_IMPORTI.daRivedere, tono: 'attesa' };
  return { segno: '', testo: TESTI_IMPORTI.nonDecisa, tono: '' };
}
