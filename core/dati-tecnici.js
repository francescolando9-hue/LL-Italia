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
import { tipoDispositivo } from './accesso.js';
import { ROTTA_COLLEGA } from './collega.js';

export const FRASE_COLLEGATO = 'Collegato all\'ufficio';
export const FRASE_NON_COLLEGATO = 'Non ancora collegato: fatti mostrare il codice QR da chi usa già l\'app (Impostazioni ⚙ → «Configura un altro telefono»).';
// N8 (2° giro della prova): un PC non inquadra un QR; si collega col link
// d'invito in «Collega questo dispositivo». Testo proposto, va al Designer.
export const FRASE_NON_COLLEGATO_PC = 'Non ancora collegato: apri «Collega questo dispositivo» e incolla il link d\'invito.';
export function fraseNonCollegatoHtml() {
  if (tipoDispositivo() !== 'pc') return FRASE_NON_COLLEGATO;
  return FRASE_NON_COLLEGATO_PC.replace('«Collega questo dispositivo»', `<a href="${ROTTA_COLLEGA}">«Collega questo dispositivo»</a>`);
}

function rigaStato(collegato) {
  return `<p class="stato-collegamento ${collegato ? 'collegato' : 'non-collegato'}" id="stato-collegamento">${collegato ? FRASE_COLLEGATO : fraseNonCollegatoHtml()}</p>`;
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

// La conferma sotto «Salva» dice solo quello che è vero adesso (dalla 0.62.0,
// prova a occhi nuovi, rilievo 19). Fino alla 0.61.0 «Impostazioni salvate.»
// del salvataggio prima restava a video quando il browser bloccava il
// salvataggio dopo (un indirizzo non valido, un numero sotto il minimo): sembrava
// salvato e non lo era. Adesso un campo che cambia toglie la conferma, e un
// salvataggio bloccato la sostituisce col campo da correggere.
export function seguiConferma(form, conferma) {
  const nascondi = () => conferma.classList.add('nascosto');
  form.addEventListener('input', nascondi);
  form.addEventListener('change', nascondi);
  let giro = 0;
  form.addEventListener('invalid', evento => {
    // Il browser manda un `invalid` per ogni campo sbagliato: si nomina il primo.
    const adesso = Date.now();
    if (adesso - giro < 500) return;
    giro = adesso;
    const campo = evento.target;
    const etichetta = (campo.id && form.querySelector(`label[for="${campo.id}"]`)) ? form.querySelector(`label[for="${campo.id}"]`).textContent.trim() : 'un campo';
    const dettagli = campo.closest('details');
    if (dettagli) dettagli.open = true;
    mostraConferma(conferma, `Non salvato: controlla «${etichetta}».`, 'errore');
  }, true);
}

// Scrive la conferma col suo tono: 'info' (salvato), 'attenzione' (salvato ma
// con una conseguenza da sapere), 'errore' (non salvato).
export function mostraConferma(conferma, testo, tono = 'info') {
  conferma.textContent = testo;
  conferma.className = `avviso avviso-${tono}`;
  conferma.dataset.tono = tono;
}

// Salvato senza un indirizzo di invio (rilievo 18): si dice cosa succede.
export const FRASE_SALVATO_SENZA_INDIRIZZO = cosa => `Impostazioni salvate, ma senza indirizzo di invio ${cosa} non partono: restano in coda su questo dispositivo.`;
