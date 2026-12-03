// Dati tecnici dietro un tocco (dalla 0.49.0, revisione grafica approvata da
// Francesco il 03/12/2026, proposta 9).
//
// Nelle impostazioni di un modulo l'operatore vede solo se il telefono è
// collegato all'ufficio; indirizzi, codici, pesi e le loro spiegazioni stanno
// in «Dati tecnici (per l'ufficio)», chiuso. Non si tolgono: servono a chi
// configura a mano e alla diagnosi. Su un telefono non ancora collegato il
// riquadro parte aperto, perché lì c'è proprio da scrivere.
//
// Un punto solo per i tre moduli: tre copie della stessa frase divergerebbero.
export const FRASE_COLLEGATO = 'Collegato all\'ufficio';
export const FRASE_NON_COLLEGATO = 'Non ancora collegato: fatti mostrare il codice QR da chi usa già l\'app (Impostazioni ⚙ → «Configura un altro telefono»).';

function rigaStato(collegato) {
  return `<p class="stato-collegamento ${collegato ? 'collegato' : 'non-collegato'}" id="stato-collegamento">${collegato ? FRASE_COLLEGATO : FRASE_NON_COLLEGATO}</p>`;
}

export function datiTecnici(collegato, contenuto) {
  return `
    ${rigaStato(collegato)}
    <details class="dati-tecnici" id="dati-tecnici"${collegato ? '' : ' open'}>
      <summary>Dati tecnici (per l'ufficio)</summary>
      <div class="dati-tecnici-dentro">${contenuto}</div>
    </details>`;
}

// Dopo «Salva» la riga dello stato dice quello che c'è adesso: un indirizzo
// appena incollato fa «Collegato», uno svuotato fa «Non ancora collegato».
export function aggiornaStatoCollegamento(el, collegato) {
  const riga = el.querySelector('#stato-collegamento');
  if (riga) riga.outerHTML = rigaStato(collegato);
}
