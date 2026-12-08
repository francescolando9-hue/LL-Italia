// «Annulla» per 5 secondi dopo «Passa» e «Risolto, chiudi» (dalla 0.62.0;
// Francesco, 08/12/2026 23:40, sulla proposta del Designer).
//
// Scelta per la sicurezza senza rete: il passo è salvato SUBITO nella coda del
// dispositivo, con `partireDopo` = adesso + 5 s; il motore lo lascia fermo fino
// a quell'ora, e con lui i passi successivi della stessa segnalazione.
// «Annulla» lo ritira dalla coda (coda.ritira), in una transazione sola con il
// controllo dello stato: se il motore l'ha già preso, non si ritira e lo si
// dice. Se la pagina si chiude prima dei 5 secondi il passo resta salvato e
// parte alla riapertura: non si perde niente; e non parte due volte, perché il
// server riconosce l'idClient. L'alternativa — tenere il passo in memoria e
// salvarlo allo scadere — perderebbe il passo chiudendo la pagina: scartata.
//
// La conferma è quella comune (core/conferma.js, P13): resta in testa
// all'elenco finché si lascia la pagina.
import * as coda from './coda.js';
import { confermaFatto } from '../../core/conferma.js';

export const SECONDI_ANNULLA = 5;
// Una frase per caso (CLAUDE.md, «Un messaggio d'errore dice il caso preciso»).
export const FRASI_ANNULLA = {
  passaggio: nome => `Passata a ${nome}.`,
  chiusura: () => 'Segnalazione chiusa.',
  ritirato: 'Annullato: la segnalazione resta com\'era.',
  partito: 'Troppo tardi per annullare: il passo è già partito.',
  sparito: 'Non annullato: il passo non è più sul dispositivo.',
  errore: esito => `Non annullato: il dispositivo non è riuscito a leggere la sua coda${esito && esito.motivo ? ` (${esito.motivo})` : ''}.`,
};

// paginaDove: la pagina in cui si va dopo il tocco (l'elenco delle segnalazioni).
// dopo: il ridisegno di elenco, scheda e barra dopo il ritiro.
export function mostraAnnulla({ idPasso, azione, passaA = '', partireDopo, paginaDove, dopo = () => {} }) {
  return confermaFatto({
    frase: azione === 'passaggio' ? FRASI_ANNULLA.passaggio(passaA) : FRASI_ANNULLA.chiusura(),
    paginaDove,
    annulla: {
      scadeAlle: partireDopo,
      ritira: () => coda.ritira(idPasso),
      frasi: FRASI_ANNULLA,
      dopo,
    },
  });
}
