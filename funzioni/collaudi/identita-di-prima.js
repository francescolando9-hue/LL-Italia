// Un'identità finta per i collaudi delle segnalazioni scritti prima delle
// persone del gestionale (dalla 0.63.0, consegna §12). DATI INVENTATI.
//
// Fino alla 0.62.0 un invio senza identità chiudeva e riapriva coi nomi
// degli elenchi COORDINANO e POSSONO_APRIRE. Dalla 0.63.0 non ci sono più: chi
// non è registrato non coordina e non apre. Questi collaudi provano altro (foto, notifiche, to
// do, il giro intero): con questa identità l'operatore dell'invio è una persona
// registrata coi ruoli che aveva con gli elenchi di prima, e i collaudi restano
// quelli. Il rifiuto di chi non è registrato lo provano identita.test.js e il
// collaudo 60.
// Chi apriva con gli elenchi di prima (POSSONO_APRIRE fino alla 0.62.0).
export const APRONO_DI_PROVA = [
  'Alessia (Segreteria)', 'Andrea Gondos', 'Domenico Caminiti', 'Enzo Santovito', 'Florin Zaharia',
  'Francesco Lando', 'Paolo Sanzarello', 'Riunione', 'Roberta (Contabilità)', 'Roberto Borinschi', 'Rosario Incarbone',
];

export const COORDINANO_DI_PROVA = ['Francesco Lando', 'Paolo Sanzarello'];

export function identitaDiPrima({ coordinano = COORDINANO_DI_PROVA } = {}) {
  return {
    async perInvio(d) {
      // Il nome com'è, senza ritocchi: come gli elenchi di prima.
      const n = String((d && d.operatore) || '');
      return {
        contesto: {
          firma: n,
          moduli: ['segnalazioni'],
          ruoli: ['firma', 'riceve', ...(APRONO_DI_PROVA.includes(n) ? ['apre'] : []), ...(coordinano.includes(n) ? ['coordina'] : []), 'todo'],
          supervisiona: [],
        },
      };
    },
    async segnaSenzaRegistrazione() {},
    // Come prima: si passa a chiunque (l'elenco fisso stava nell'app).
    async destinatariSegnalazioni() {
      return { includes: () => true };
    },
  };
}
