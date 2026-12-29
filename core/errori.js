// Messaggi d'errore, in un posto solo.
//
// Due cose, entrambe nate da difetti veri:
//
// 1. La spiegazione dei codici HTTP era scritta due volte, una per modulo, e
//    aveva già iniziato a divergere: il modulo Foto spiegava il 413 («file
//    troppo grande»), quello Bolle no — stesso errore, stesso operatore, una
//    frase utile e una muta, a seconda di dove premeva.
//
// 2. Un errore di salvataggio arrivava a video **così com'è**, cioè in inglese
//    e nel gergo del browser: *«Failed to execute 'add' on 'IDBObjectStore'»*.
//    Il caso che conta è la memoria piena — succede in cantiere, su telefoni
//    con la galleria piena e le foto d'archivio che non si comprimono — e lì
//    la foto NON è entrata in coda. Con l'offline-first tutto dipende dal fatto
//    che l'operatore lo capisca e faccia qualcosa: un messaggio che non si
//    legge vale come nessun messaggio.

import { SOGLIA_RITARDO_MS } from './coda-invio.js';
import { memoriaPiena } from './memoria-persistente.js';

export { memoriaPiena };

// L'avviso in cima ai due moduli (dalla 0.41.0), quando un elemento della coda
// non è arrivato 10 minuti dopo esserci entrato. Sta qui perché è un messaggio
// all'operatore condiviso dai due moduli, come gli altri di questo file. Una
// riga per caso, a parole e non col solo colore, col numero e con singolare e
// plurale giusti. I casi sono quelli di `elementiInRitardo`
// (core/coda-invio.js) e il collaudo verifica che ognuno abbia la sua frase:
// un caso nuovo senza frase lo fa fallire. `nome` è la parola del modulo:
// { uno: 'bolla', tanti: 'bolle' } oppure { uno: 'foto o video', tanti: 'foto o video' }.
const MINUTI_RITARDO = Math.round(SOGLIA_RITARDO_MS / 60000);
export const FRASI_AVVISO_RITARDO = {
  attesa: (n, nome) => `${n} ${n === 1 ? nome.uno : nome.tanti} in attesa da più di ${MINUTI_RITARDO} minuti`,
  errore: (n, nome) => `${n} ${n === 1 ? nome.uno : nome.tanti} in errore da più di ${MINUTI_RITARDO} minuti`,
};

// Le righe dell'avviso, nell'ordine dei casi: vuoto quando tutto è in ordine.
export function righeAvvisoRitardo(conti, nome) {
  return Object.keys(FRASI_AVVISO_RITARDO)
    .filter(caso => conti[caso] > 0)
    .map(caso => ({ caso, testo: FRASI_AVVISO_RITARDO[caso](conti[caso], nome) }));
}

// La fase di una bolla da rimandare che il menù non offre per il cantiere
// scelto (dalla 0.41.1). Il caso lo decide `faseDaRivedere` in
// core/anagrafica.js, che passa qui i suoi dati: la frase dice la fase (o il
// lotto) della bolla con la sua etichetta, e cosa scegliere nel menù che si ha
// davanti — la fase, o il lotto su un'urbanizzazione. Quattro combinazioni,
// quattro frasi: il collaudo 26 le lega una per una al loro caso.
//   «La fase «Interrato» non è fra quelle che si possono scegliere per questo
//    cantiere: scegli la fase per correggerla.»
// Dalla 0.46.0 «per correggerla» (era «per rimandarla»): la frase compare solo
// nei riquadri di correzione delle bolle già confermate, dove «Rimanda» non
// compare più (decisione 2 di Francesco del 02/12/2026).
export function fraseFaseDaRivedere(caso) {
  const soggetto = caso.lotto
    ? `Il lotto «${caso.etichetta}» non è fra quelli`
    : `La fase «${caso.etichetta}» non è fra quelle`;
  return `${soggetto} che si possono scegliere per questo cantiere: `
    + `scegli ${caso.menuLotti ? 'il lotto' : 'la fase'} per correggerla.`;
}

// Percorso 4, proposta 4A (Designer, 15/12/2026; «Sì, tutte le A», Francesco,
// 15/12/2026): ciò che manca per inviare, detto in una volta con le parole dei
// campi a schermo. «Per inviare mancano: fase, piano e alloggio.»; con un campo
// solo «Per inviare manca: piano e alloggio.». Le parole si separano SOLO con
// la virgola, come nella frase della proposta: «piano e alloggio» ha già la sua
// «e», e «fase e piano e alloggio» non si leggerebbe. Nata in Foto nella
// 0.66.7, qui perché la usa anche Bolle: una frase, una funzione.
export function fraseMancanti(parole) {
  if (parole.length === 0) return '';
  if (parole.length === 1) return `Per inviare manca: ${parole[0]}.`;
  return `Per inviare mancano: ${parole.join(', ')}.`;
}

// Perché il flow ha rifiutato: il numero da solo non dice a chi guarda cosa
// fare. Il 502 in particolare non è un problema di rete — è il flow che è
// terminato senza eseguire nessuna azione Response: il file non è stato
// salvato e la spiegazione sta nella cronologia del flow.
export function spiegazioneStato(stato) {
  if (stato === 400) return ' — verifica api-version nell’URL, o il file è troppo grande per il flow';
  if (stato === 401 || stato === 403) return ' — token o firma non validi';
  if (stato === 413) return ' — file troppo grande per il flow';
  if (stato === 502) return ' — il flow è terminato senza rispondere: guarda la cronologia del flow';
  if (stato === 504) return ' — il flow non ha risposto in tempo: guarda la cronologia del flow';
  if (stato >= 500) return ' — il flow non è arrivato in fondo: guarda la cronologia del flow';
  return '';
}

// Un errore di salvataggio detto all'operatore, con dentro cosa fare.
// `cosa` è la parola giusta per il modulo: «la foto», «la bolla». `quante` sono
// le foto di una stessa scelta che non sono entrate: con più di una si dice il
// numero, e la parola è «foto» anche in Bolle, dove più foto possono essere le
// pagine di una bolla sola.
export function messaggioSalvataggio(errore, cosa = 'la foto', quante = 1) {
  if (memoriaPiena(errore)) {
    return `Memoria del telefono piena: ${quante > 1 ? `${quante} foto NON sono state salvate` : `${cosa} NON è stata salvata`}. `
      + 'Manda quelle in attesa, poi libera spazio (foto e video della galleria) e riprova.';
  }
  const testo = (errore && errore.message) || '';
  // Un messaggio del browser, in inglese e nel suo gergo, non dice niente a
  // chi è in cantiere: meglio una frase che almeno indica la via d'uscita.
  if (!testo || /IDBObjectStore|IndexedDB|transaction|DOMException/i.test(testo)) {
    return `Non è stato possibile salvare ${cosa} su questo telefono: riprova, e se succede ancora riavvia l'app.`;
  }
  return testo;
}

// A memoria piena Invia può non mandare niente, o mandarne una parte: le foto
// sono salve, ma passare in coda le riscrive e vuole posto (parole del Designer,
// 29/12/2026). `partite` e `ferme` sono foto anche in Bolle. Con niente di fermo
// non c'è frase. Il singolare «la foto è salva ma non parte» è ricavato dalle sue.
const LIBERA_SPAZIO = 'Libera spazio (foto e video della galleria) e riprova.';
export function fraseMemoriaInvio(partite, ferme) {
  if (ferme === 0) return '';
  if (partite === 0) {
    return `Memoria del telefono piena: ${ferme === 1 ? 'la foto è salva ma non parte' : 'le foto sono salve ma non partono'}. ${LIBERA_SPAZIO}`;
  }
  return `Memoria del telefono piena: ${partite === 1 ? '1 foto è partita' : `${partite} foto sono partite`}, `
    + `${ferme === 1 ? '1 è salva ma non parte' : `${ferme} sono salve ma non partono`}. ${LIBERA_SPAZIO}`;
}
// Una modifica scritta sul telefono e non salvata (il segno «Per la riunione», 29/12/2026).
export function fraseModificaNonSalvata(errore) {
  return memoriaPiena(errore)
    ? `Memoria del telefono piena: la modifica NON è stata salvata. ${LIBERA_SPAZIO}`
    : messaggioSalvataggio(null, 'la modifica');
}
export function fraseMemoriaSegnalazioni(ferme) {
  if (ferme === 0) return '';
  return `Memoria del telefono piena: ${ferme === 1 ? 'la segnalazione è salva ma non parte' : 'le segnalazioni sono salve ma non partono'}. ${LIBERA_SPAZIO}`;
}

// L'avviso di Foto e Bolle, uno per tutti e due. `premute` sono gli id delle foto
// che c'erano quando si è premuto Invia ed è mancata la memoria (vuoto se non è
// successo); `motoreFermo` dice che anche la coda si è fermata per la memoria.
// Ferma è una foto rimasta pronta, o una in coda che il motore non riesce a
// muovere; partita, fra le premute, una che il motore ha preso o può prendere.
export function fraseMemoriaDi(record, premute, motoreFermo) {
  const inCoda = r => r.stato === 'in_coda' || r.stato === 'invio';
  const ferme = record.filter(r => (r.stato === 'bozza' && premute.includes(r.id)) || (motoreFermo && inCoda(r)));
  const altrove = new Set([...ferme, ...record.filter(r => r.stato === 'errore' || (r.stato === 'in_coda' && navigator.onLine === false))].map(r => r.id));
  return fraseMemoriaInvio(premute.filter(id => !altrove.has(id)).length, ferme.length);
}

// La mette nel riquadro di avviso del modulo, in testa, o la toglie.
export function mostraMemoriaInvio(riquadro, frase) {
  const prima = riquadro.querySelector('#memoria-invio');
  if (prima && prima.textContent === frase) return;
  if (prima) prima.remove();
  if (!frase) return;
  const avviso = document.createElement('p');
  avviso.id = 'memoria-invio';
  avviso.className = 'avviso avviso-errore';
  avviso.setAttribute('role', 'status');
  avviso.textContent = frase;
  riquadro.prepend(avviso);
}

// Le foto HEIC in Bolle e Segnalazioni (dalla 0.45.0): una frase per ogni caso
// in cui `core/heic.js` non riesce, con cosa fare. I casi sono quelli di
// `MOTIVI_HEIC` e il collaudo 30 verifica che ognuno abbia la sua frase.
export const FRASI_HEIC = {
  libreria: 'Questa foto ora non si può preparare: riprova quando c\'è campo, o usa «Fotografa».',
  avvio: 'Questa foto non si apre su questo telefono: usa «Fotografa».',
  lettura: 'Questa foto non è più leggibile: sceglila di nuovo dalla galleria, o usa «Fotografa».',
  decodifica: 'Questa foto è rovinata o di un tipo che l\'app non apre: usa «Fotografa».',
  'troppo-grande': 'Questa foto è troppo grande per questo telefono: usa «Fotografa».',
};

export function fraseHeic(motivo) {
  return FRASI_HEIC[motivo] || FRASI_HEIC.decodifica;
}
