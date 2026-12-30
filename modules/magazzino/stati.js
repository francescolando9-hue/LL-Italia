// Gli stati delle bolle nel Magazzino, in parole da cantiere (P9, Francesco,
// 08/12/2026 alle 21:52; DESIGN.md, capitolo «App di cantiere», «Stati delle
// bolle nel Magazzino»).
//
// I valori della lista `BolleInArrivo` restano quelli del giro serale e li
// decide il Magazzino; l'app li traduce, e la traduzione sta QUI e da nessun
// altra parte. Un valore che non è dei cinque non si inventa: la riga resta
// senza pillola.
//
//   A video          Valore      Segno               Colore
//   Arrivata         Nuova       cerchio vuoto       neutro
//   In lavorazione   Proposta    mezzo cerchio       neutro
//   Registrata       Lavorata    spunta              ok
//   Scartata         Scartata    croce               errore
//   Annullata        Annullata   cerchio barrato     neutro   (Designer, 09/12/2026 08:24)
export const STATI_BOLLE = {
  Nuova: { parola: 'Arrivata', segno: 'cerchio', classe: 'mg-stato-neutro' },
  Proposta: { parola: 'In lavorazione', segno: 'mezzo', classe: 'mg-stato-neutro' },
  Lavorata: { parola: 'Registrata', segno: 'spunta', classe: 'mg-stato-ok' },
  Scartata: { parola: 'Scartata', segno: 'croce', classe: 'mg-stato-errore' },
  // La bolla tolta dall'ufficio: non è un errore di chi l'ha mandata.
  Annullata: { parola: 'Annullata', segno: 'barrato', classe: 'mg-stato-neutro' },
};

// I segni disegnati, 14 × 14, col colore dello stato (`currentColor`).
const SEGNI = {
  cerchio: '<circle cx="7" cy="7" r="5.25" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  mezzo: '<circle cx="7" cy="7" r="5.25" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 1.75a5.25 5.25 0 0 1 0 10.5z" fill="currentColor"/>',
  spunta: '<path d="M2.5 7.4l3 3 6-6.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  croce: '<path d="M3.2 3.2l7.6 7.6M10.8 3.2l-7.6 7.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  barrato: '<circle cx="7" cy="7" r="5.25" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.3 10.7l7.4-7.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
};

export const parolaStato = valore => (Object.hasOwn(STATI_BOLLE, String(valore)) ? STATI_BOLLE[valore].parola : '');

// Il solo segno, per chi disegna la pillola da sé (pagina «Commessa»).
export const segnoBolla = valore => (Object.hasOwn(STATI_BOLLE, String(valore)) ? `<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">${SEGNI[STATI_BOLLE[valore].segno]}</svg>` : '');

// La pillola di uno stato, o '' se il valore non è dei cinque.
export function pillolaStato(valore) {
  const s = Object.hasOwn(STATI_BOLLE, String(valore)) ? STATI_BOLLE[valore] : null;
  if (!s) return '';
  return `<span class="mg-pillola ${s.classe}" data-stato="${valore}">${segnoBolla(valore)}${s.parola}</span>`;
}
