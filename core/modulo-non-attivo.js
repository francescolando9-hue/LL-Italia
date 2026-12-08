// La pagina di un modulo che la persona del dispositivo non ha (dalla 0.62.0,
// prova a occhi nuovi, rilievo 66 e momento 13).
//
// Fino alla 0.61.0 la barra e la home nascondevano il modulo, ma scrivendo
// `#/bolle` nell'indirizzo la pagina si apriva intera, pronta a fotografare.
// Il server rifiutava già l'invio (`modulo_spento`): adesso si chiude anche
// l'interfaccia. La frase è quella data dalla grafica nel riparto della prova.
import { scappaHtml } from './impostazioni.js';

// Lo stesso criterio della barra e della home: chiede al descrittore, e un
// descrittore che sbaglia nella risposta tiene il modulo chiuso.
export function moduloVisibile(modulo) {
  if (typeof modulo.visibile !== 'function') return true;
  try {
    return Boolean(modulo.visibile());
  } catch {
    return false;
  }
}

export const FRASE_NON_ATTIVO = 'Questo modulo non è attivo per te.';

export function vistaModuloNonAttivo(el, modulo) {
  el.innerHTML = `
    <section class="scheda" id="modulo-non-attivo" data-modulo="${scappaHtml(modulo.id)}">
      <h2>${scappaHtml(modulo.titolo)}</h2>
      <p>${FRASE_NON_ATTIVO}</p>
      <p class="tenue">Se ti serve, chiedi a chi amministra l'app di accenderlo per te.</p>
    </section>
    <a class="btn btn-secondario" href="#/home">Torna alla Home</a>`;
}
