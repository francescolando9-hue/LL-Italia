// Chi riceve il to do di una segnalazione: la tabella persona → indirizzo
// (dalla 0.48.0, specifica 0.48.0 §2). Sta accanto a core/operatori.js e una
// volta sola: l'indirizzo si sceglie da qui, non si ribatte.
//
// Gli indirizzi sono solo quelli fra le scelte della colonna `Assegnatario`
// della lista `Task` (riscontro del 03/12/2026): il flusso del Cronoprogramma
// passa il valore così com'è a Planner, e un valore fuori elenco manderebbe la
// riga in `Errore`. Il collaudo funzioni/collaudi/todo.test.js controlla che
// ogni indirizzo scritto qui stia fra quelle scelte.
//
// Chi non ha un indirizzo (un operatore senza account LL) non riceve il to do
// da Planner: il task va a Paolo Sanzarello, col nome nel titolo (decisione 2
// di Francesco del 02/12/2026: «si esatto»).
//
// La corrispondenza nome → indirizzo segue la forma nome.cognome delle scelte
// della colonna: da confermare da Francesco (ritorno 0.48.0).
import { OPERATORI } from './operatori.js';

export const INDIRIZZO_DI = {
  'Alessio Ferrara': 'alessio.ferrara@llitalia.com',
  'Domenico Caminiti': 'domenico.caminiti@llitalia.com',
  'Francesco Lando': 'francesco.lando@llitalia.com',
  'Giovanni Lippolis': 'giovanni.lippolis@llitalia.com',
  'Maurizio Lando': 'maurizio.lando@llitalia.com',
  'Paolo Sanzarello': 'paolo.sanzarello@llitalia.com',
};

export const NOME_DI_RISERVA = 'Paolo Sanzarello';

// A chi va il to do di `nome`: `{ assegnatario, perConto }`. `perConto` è il
// nome da mettere nel titolo, vuoto quando il to do arriva alla persona stessa.
export function assegnatarioDi(nome) {
  const chi = String(nome || '');
  if (INDIRIZZO_DI[chi]) return { assegnatario: INDIRIZZO_DI[chi], perConto: '' };
  return { assegnatario: INDIRIZZO_DI[NOME_DI_RISERVA], perConto: OPERATORI.includes(chi) ? chi : '' };
}

// Le commesse della lista `Task` (le scelte della colonna meno `Gruppo`) e,
// fra queste, quelle senza un piano in Planner (risposta del Cronoprogramma del
// 02/12/2026, §2). Stessi elenchi in funzioni/src/todo.js: il collaudo 36 li
// confronta.
export const COMMESSE_CON_PIANO = ['BRU', 'MAR', 'MNG', 'SNZ2.1', 'SNZ2.2'];
export const COMMESSE_SENZA_PIANO = ['SNU', 'TN1'];

// Perché il to do non si crea per un cantiere, o '' se si crea.
export function todoNonPrevisto(commessa) {
  if (COMMESSE_CON_PIANO.includes(commessa)) return '';
  return COMMESSE_SENZA_PIANO.includes(commessa) ? 'commessa_senza_piano' : 'commessa_fuori_elenco';
}
