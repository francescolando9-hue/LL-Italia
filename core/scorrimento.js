// Lo scorrimento da una foto all'altra: il gesto del dito e i tasti freccia, in
// un posto solo (0.66.6; Francesco, 15/12/2026: «passare da una foto all'altra
// scorrendo… in alcuni moduli ma non in tutti»).
//
// Nato nel visore dello storico di Bolle (0.40.x), qui perché lo usano il visore
// comune delle foto (core/foto-vista.js) e lo storico delle bolle: due copie
// del gesto divergerebbero. Chi lo usa dà `vai(+1 | -1)` e decide da sé che cosa
// fare ai capi: ai capi ci si ferma, non si ricomincia.
//
// Regole del gesto, tutte misurate dal collaudo 25 (Bolle) e 93 (foto):
// - un dito solo: con due dita lo zoom è del browser e non si tocca;
// - solo con la pagina non ingrandita: ingrandita, il dito sposta la foto;
// - non se parte dal bordo: lì c'è il gesto «indietro» del telefono;
// - solo se chiaramente orizzontale.
// Gli ascoltatori sono passivi: lo scorrimento e lo zoom restano del browser.
export const SOGLIA_GESTO_PX = 60;
export const RAPPORTO_GESTO = 2;
export const FASCIA_BORDO_PX = 32;

const ingrandita = () => Boolean(window.visualViewport) && window.visualViewport.scale > 1.01;

// Collega il gesto a `nodo`. Dito verso sinistra → `vai(1)` (la foto dopo);
// verso destra → `vai(-1)`. Torna la funzione che lo scollega.
export function collegaGesto(nodo, vai) {
  let inizio = null;
  const alTocco = evento => {
    if (evento.touches.length !== 1) { inizio = null; return; }
    const tocco = evento.touches[0];
    const bordo = tocco.clientX < FASCIA_BORDO_PX || tocco.clientX > window.innerWidth - FASCIA_BORDO_PX;
    inizio = bordo || ingrandita() ? null : { x: tocco.clientX, y: tocco.clientY };
  };
  const alMovimento = evento => { if (evento.touches.length > 1) inizio = null; };
  const annulla = () => { inizio = null; };
  const alRilascio = evento => {
    if (!inizio || evento.touches.length > 0 || ingrandita()) { inizio = null; return; }
    const tocco = evento.changedTouches[0];
    const dx = tocco.clientX - inizio.x;
    const dy = tocco.clientY - inizio.y;
    inizio = null;
    if (Math.abs(dx) < SOGLIA_GESTO_PX || Math.abs(dx) < RAPPORTO_GESTO * Math.abs(dy)) return;
    vai(dx < 0 ? 1 : -1);
  };
  nodo.addEventListener('touchstart', alTocco, { passive: true });
  nodo.addEventListener('touchmove', alMovimento, { passive: true });
  nodo.addEventListener('touchcancel', annulla, { passive: true });
  nodo.addEventListener('touchend', alRilascio, { passive: true });
  return () => {
    nodo.removeEventListener('touchstart', alTocco);
    nodo.removeEventListener('touchmove', alMovimento);
    nodo.removeEventListener('touchcancel', annulla);
    nodo.removeEventListener('touchend', alRilascio);
  };
}

// I tasti freccia sinistra e destra: foto prima e foto dopo. Non si intromette
// mentre si scrive in un campo, né con tasti modificatori (le scorciatoie del
// browser, per esempio Alt+freccia, sono «indietro»). `attivo()` dice se il
// visore è aperto. Torna la funzione che lo scollega.
export function collegaTasti(vai, attivo = () => true) {
  const alTasto = evento => {
    if (!attivo() || evento.altKey || evento.ctrlKey || evento.metaKey || evento.shiftKey) return;
    if (evento.key !== 'ArrowLeft' && evento.key !== 'ArrowRight') return;
    const bersaglio = evento.target;
    if (bersaglio && (bersaglio.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(bersaglio.tagName))) return;
    evento.preventDefault();
    vai(evento.key === 'ArrowRight' ? 1 : -1);
  };
  document.addEventListener('keydown', alTasto);
  return () => document.removeEventListener('keydown', alTasto);
}
