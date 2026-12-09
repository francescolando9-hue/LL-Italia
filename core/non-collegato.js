// L'avviso «modulo non collegato» (dalla 0.62.0, C18/P12 del rinnovo; testi
// decisi il 08/12/2026 alle 23:38). Prova a occhi nuovi, momento 4 e rilievi
// 20 e 22: nella pagina dove si lavora non c'era niente, e una bolla fotografata
// su un telefono senza indirizzo restava in coda senza che nessuno lo sapesse.
//
// La shell non sa com'è fatto un modulo: chiede al descrittore
// `nonCollegato: { frase, rotta, vero() }`. Se `vero()` dice sì, in testa alla
// pagina del modulo (sopra la vista, come la conferma di P13) compare l'avviso
// con «Apri le impostazioni». Quando il modulo è collegato non si scrive niente
// (direzione «Ordine quieto»: meno testo). Sulla pagina delle impostazioni del
// modulo l'avviso non c'è: è già lì che si rimedia.

const ID = 'non-collegato';

export function togliNonCollegato() {
  const vecchio = document.getElementById(ID);
  if (vecchio) vecchio.remove();
}

// Registrato all'importazione, quindi prima del router: a ogni cambio di pagina
// l'avviso si toglie, e la pagina nuova lo rimette se è del modulo e serve.
window.addEventListener('hashchange', togliNonCollegato);

const scappa = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function segnalaNonCollegato(modulo) {
  togliNonCollegato();
  const d = modulo && modulo.nonCollegato;
  if (!d || typeof d.vero !== 'function') return null;
  const pagina = (location.hash || '#/').split('?')[0];
  if (pagina === d.rotta) return null;
  let manca = false;
  try { manca = Boolean(d.vero()); } catch { manca = false; }
  if (!manca) return null;
  const vista = document.getElementById('vista');
  if (!vista || !vista.parentNode) return null;
  const nodo = document.createElement('div');
  nodo.id = ID;
  nodo.className = 'avviso avviso-attenzione non-collegato';
  nodo.setAttribute('role', 'status');
  nodo.innerHTML = `<span class="non-collegato-segno" aria-hidden="true">!</span><span class="non-collegato-testo">${scappa(d.frase)}</span>`
    + `<a class="btn btn-secondario non-collegato-apri" href="${scappa(d.rotta)}">Apri le impostazioni</a>`;
  vista.parentNode.insertBefore(nodo, vista);
  return nodo;
}
