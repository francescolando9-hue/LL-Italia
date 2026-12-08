// Configurazione trasferibile del modulo Bolle: qui stanno solo i testi e le
// impostazioni del modulo. Il meccanismo — link nell'hash, QR, applicazione sul
// telefono che riceve — vive nella shell, in `core/configurazione-link.js`,
// perché è identico per ogni modulo.
import { configurazioneTrasferibile } from '../../core/configurazione-link.js';
import { impostazioniBolle, salvaImpostazioniBolle, normalizzaEndpoint } from './impostazioni.js';

const { linkConfigurazione, vistaConfigura, vistaCondividi, parteCompleta } = configurazioneTrasferibile({
  rotta: '#/bolle',
  etichettaModulo: 'Bolle',
  frasePresentazione: 'Il link contiene l\'indirizzo del magazzino e il codice di accesso. Applicandolo, questo telefono potrà inviare le bolle.',
  fraseFatto: 'Puoi iniziare a mandare le bolle. Se ti viene chiesto nome e cognome, è la prima volta: scrivilo e prosegui.',
  impostazioni: impostazioniBolle,
  salva: salvaImpostazioniBolle,
  normalizzaEndpoint,
  // La modalità di prova va spenta su un telefono che viene configurato per il
  // cantiere: accesa, l'app darebbe per inviate bolle che non partono.
  extraDaSalvare: { mock: false },
  // Sul dispositivo registrato le bolle passano dal server dell'app (0.59.0).
  passaDalServer: { servizio: 'bolle', cosa: 'le bolle', titolo: 'Bolle già collegate' },
});

// La parte del modulo nel QR completo (dalla 0.46.0): la chiave `b` è il suo
// posto nel link, e non cambia più — i QR già distribuiti la portano.
const configurazione = { chiave: 'b', ...parteCompleta };

export { linkConfigurazione, vistaConfigura, vistaCondividi, configurazione };
