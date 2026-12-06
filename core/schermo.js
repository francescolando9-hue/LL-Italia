// Larghezza dello schermo: telefono o PC (dalla 0.53.0).
//
// Una sola app che si allarga (capitolo «App di cantiere», blocco «Da PC»):
// sotto i 1024 px di larghezza tutto resta com'è sul telefono, da 1024 in su
// Home e Segnalazioni usano il guscio con la barra laterale. La soglia è una,
// qui; il foglio di stile `guscio.css` ripete lo stesso numero nelle sue
// media query (un foglio di stile non può leggerla da JavaScript).
export const SOGLIA_PC = 1024;

const misura = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia(`(min-width: ${SOGLIA_PC}px)`)
  : null;

// Vero se la finestra è larga almeno 1024 px.
export const daPc = () => Boolean(misura && misura.matches);

// Chiama `funzione` quando la finestra attraversa i 1024 px (ridimensionata,
// o schermo girato): chi la riceve ridisegna la vista in corso.
export function alCambioDiSchermo(funzione) {
  if (misura) misura.addEventListener('change', funzione);
}
