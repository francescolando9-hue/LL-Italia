// Gli stati del SAL a schermo (dalla 0.65.0). Tre stati, quattro nomi
// (Francesco, 10/12/2026 17:3x, testuali): «Nuovo, Serve una tua verifica, Da
// approvare, Approvato». Valgono per conteggi e righe; «sospeso» non compare
// più. Sono solo nomi: gli stati del giro nelle liste non cambiano.
//   Nuovo                  = Arrivato;
//   Serve una tua verifica = Sospeso, oppure Verificato, Girato o BozzaPronta
//                            con righe gialle o rosse non ancora decise;
//   Da approvare           = Verificato, Girato o BozzaPronta con tutte le
//                            righe verdi o decise;
//   Approvato              = Validato, validato da te, Emesso.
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

// Le righe gialle o rosse non ancora decise: dalla funzione (`daDecidere`,
// 0.65.0); dove non l'ha contato, le gialle e rosse del giro.
export const daDecidereDi = c => (typeof c.daDecidere === 'number' ? c.daDecidere : (c.gialle || 0) + (c.rosse || 0));

export function statoApp(c) {
  switch (c.stato) {
    case 'Sostituito': return 'superato';
    case 'Arrivato': return 'nuovo';
    case 'Emesso': case 'Validato': return 'approvato';
    case 'Sospeso': return 'verifica';
    default:
      if (c.validato) return 'approvato';
      if (['Verificato', 'Girato', 'BozzaPronta'].includes(c.stato)) return daDecidereDi(c) > 0 ? 'verifica' : 'da-approvare';
      return '';
  }
}

export function statoInParole(c) {
  const id = statoApp(c);
  if (!id) return { id: '', testo: PAROLE_STATO[c.stato] || c.stato || '—', colore: 'neutro' };
  return { id, testo: NOMI_STATO[id], colore: COLORE[id] };
}
