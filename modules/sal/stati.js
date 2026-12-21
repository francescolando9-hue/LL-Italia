// Gli stati del SAL a schermo (dalla 0.65.0). Tre stati, quattro nomi
// (Francesco, 10/12/2026 17:3x, testuali): «Nuovo, Serve una tua verifica, Da
// approvare, Approvato». Valgono per conteggi e righe; «sospeso» non compare
// più. Sono solo nomi: gli stati del giro nelle liste non cambiano.
//   Nuovo                  = Arrivato;
//   Serve una tua verifica = Sospeso, oppure Verificato, Girato o BozzaPronta
//                            con righe gialle o rosse non ancora decise;
//   Da approvare           = Verificato, Girato o BozzaPronta con tutte le
//                            righe verdi o decise;
//   Approvato              = Validato, validato da te senza righe «Da
//                            rivedere» (0.65.1), Emesso.
// Sostituito resta «Superato da uno più nuovo», in grigio, e nell'elenco si
// vede solo con «Mostra anche i superati».
// Modulo a parte perché lo usano sia index.js sia centro.js.

// Gli stati del giro in parole (le scelte di ConteggiSal), per uno stato che
// l'app non conosce ancora.
export const PAROLE_STATO = {
  Arrivato: 'Arrivato', Verificato: 'Verificato', Girato: 'Girato', Validato: 'Validato', BozzaPronta: 'Bozza pronta',
  Emesso: 'Emesso', Sospeso: 'Sospeso', Sostituito: 'Sostituito',
};

export const NOMI_STATO = {
  nuovo: 'Nuovo', verifica: 'Serve una tua verifica', 'da-approvare': 'Da approvare', approvato: 'Approvato', superato: 'Superato da uno più nuovo',
};
const COLORE = { nuovo: 'neutro', verifica: 'giallo', 'da-approvare': 'azione', approvato: 'verde', superato: 'neutro' };

// Gli stati del giro in cui il conteggio si lavora (validazione, giro, bozza).
export const STATI_LAVORABILI = ['Verificato', 'Girato', 'Validato', 'BozzaPronta'];

// Le righe gialle o rosse non ancora decise (senza validazione): dalla
// funzione (`daDecidere`, 0.65.0); dove non l'ha contato, le gialle e rosse
// del giro. Dalla 0.65.1 una riga «Da rivedere» non è qui: è in `daRivedere`.
export const daDecidereDi = c => (typeof c.daDecidere === 'number' ? c.daDecidere : (c.gialle || 0) + (c.rosse || 0));
// Le righe con l'ultima validazione «Da rivedere» (0.65.1, punto 1): fermano
// la bozza, quindi il conteggio resta «Da approvare».
export const daRivedereDi = c => (typeof c.daRivedere === 'number' && c.daRivedere > 0 ? c.daRivedere : 0);

// «Approvato» solo se nessuna riga ferma la bozza (0.65.1, punto 1): tutte
// validate e nessuna «Da rivedere». Con righe «Da rivedere» il conteggio resta
// «Da approvare»; con righe non ancora decise è «Serve una tua verifica».
export function statoApp(c) {
  switch (c.stato) {
    case 'Sostituito': return 'superato';
    case 'Arrivato': return 'nuovo';
    case 'Emesso': case 'Validato': return 'approvato';
    case 'Sospeso': return 'verifica';
    default: {
      if (c.validato && daRivedereDi(c) === 0) return 'approvato';
      if (c.validato) return 'da-approvare';
      if (['Verificato', 'Girato', 'BozzaPronta'].includes(c.stato)) return daDecidereDi(c) > 0 ? 'verifica' : 'da-approvare';
      return '';
    }
  }
}

// L'esito di una riga a schermo (0.65.1, punto 6): una riga verde con la
// lavorazione non trovata non «torna», è «Da verificare» (gialla). Lo stato
// del conteggio resta quello dei colori del giro.
// Dalla 0.65.1 (punto 9) lo stesso per una riga del contributo magazzino con un
// mese già pagato in un altro SAL (contributo.js).
export const meseDoppio = r => Boolean(r && r.contributoMagazzino && Array.isArray(r.contributoMagazzino.doppi) && r.contributoMagazzino.doppi.length > 0);
export const esitoVisto = r => ((r.lavorazioneNonTrovata || meseDoppio(r)) && r.esito === 'Verde' ? 'Giallo' : r.esito);
// Le righe che «Va bene per le N righe che tornano» prende: verdi, non sospese,
// non ancora decise, con la lavorazione trovata e senza mesi doppi. Dalla
// 0.65.1 (seconda parte) una riga «Da rivedere» della storia va decisa di nuovo.
export const ESITI_DECISI = ['Va bene', 'Non va bene', 'Rimandata'];
export const rigaDecisa = r => Boolean(r.validazione) && ESITI_DECISI.includes(r.validazione.esito);
export const verdeDaValidare = r => esitoVisto(r) === 'Verde' && !r.sospesa && !rigaDecisa(r);

// La bozza è pronta solo per un conteggio approvato (0.65.1, punto 2): lo
// stato «BozzaPronta» del giro da solo non basta.
export const bozzaPronta = c => c.stato === 'BozzaPronta' && statoApp(c) === 'approvato';

// --- «Per te»: un numero solo -----------------------------------------------------------
// Dalla 0.65.1 (seconda parte) sta in passi.js: i SAL di «Da fare» il cui passo
// tocca alla persona. Lo stesso numero per la Home, il menu e il filtro
// «Tocca a te» di «Da fare».
export { perTe, percorso } from './passi.js';

export function statoInParole(c) {
  // Un SAL emesso ha un nome solo, «Emesso» (Designer, 19/12/2026, n. 62): lo stesso della Storico › Emessi,
  // non «Approvato · Bozza: fatta». Per i filtri resta «approvato».
  if (c.stato === 'Emesso') return { id: 'approvato', testo: 'Emesso', colore: 'verde', segno: '✓' };
  const id = statoApp(c);
  if (!id) return { id: '', testo: PAROLE_STATO[c.stato] || c.stato || '—', colore: 'neutro' };
  return { id, testo: NOMI_STATO[id], colore: COLORE[id] };
}
