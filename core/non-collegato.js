// L'avviso «modulo non collegato» (dalla 0.62.0, C18/P12 del rinnovo; testi
// decisi il 08/12/2026 alle 23:38). Prova a occhi nuovi, momento 4 e rilievi
// 20 e 22: nella pagina dove si lavora non c'era niente, e una bolla fotografata
// su un telefono senza indirizzo restava in coda senza che nessuno lo sapesse.
//
// La shell non sa com'è fatto un modulo: chiede al descrittore
// `nonCollegato: { frase, rotta, vero() }`. Se `vero()` dice sì, in testa alla
// pagina del modulo (sotto il titolo di pagina, come la conferma di P13) compare l'avviso
// con «Apri le impostazioni». Quando il modulo è collegato non si scrive niente
// (direzione «Ordine quieto»: meno testo). Sulla pagina delle impostazioni del
// modulo l'avviso non c'è: è già lì che si rimedia.

import { scappaHtml } from './impostazioni.js';
import { posaSottoTitolo, lascia } from './sotto-titolo.js';

const ID = 'non-collegato';

export function togliNonCollegato() {
  const vecchio = document.getElementById(ID);
  if (vecchio) lascia(vecchio);
}

// Registrato all'importazione, quindi prima del router: a ogni cambio di pagina
// l'avviso si toglie, e la pagina nuova lo rimette se è del modulo e serve.
window.addEventListener('hashchange', togliNonCollegato);

// Dove l'avviso non va: fuori dal modulo, e nelle pagine in cui il collegamento
// si fa (impostazioni, configurazione da link, condivisione). Revisione C, 1 e 2:
// un modulo può portare altrove con `naviga(…, true)`, che cambia l'indirizzo
// senza hashchange; e la configurazione da link riscrive la pagina senza
// cambiarla. Per questo si guarda l'indirizzo vero a ogni ridisegno della vista.
const paginaOra = () => (location.hash || '#/').split('?')[0];
const baseDi = rotta => String(rotta).split('/').slice(0, 2).join('/');
function alSuoPosto(d) {
  const pagina = paginaOra();
  const base = baseDi(d.rotta);
  if (pagina !== base && !pagina.startsWith(`${base}/`)) return false;
  return ![d.rotta, `${base}/configura`, `${base}/condividi`].includes(pagina);
}

let osservatore = null;
let mostrato = null;
function sorveglia() {
  if (osservatore || typeof MutationObserver !== 'function') return;
  const vista = document.getElementById('vista');
  if (!vista) return;
  osservatore = new MutationObserver(() => {
    if (!mostrato || !document.getElementById(ID)) return;
    let manca = true;
    try { manca = Boolean(mostrato.vero()); } catch { manca = true; }
    if (!alSuoPosto(mostrato) || !manca) { togliNonCollegato(); mostrato = null; }
  });
  osservatore.observe(vista, { childList: true });
}

export function segnalaNonCollegato(modulo) {
  togliNonCollegato();
  mostrato = null;
  const d = modulo && modulo.nonCollegato;
  if (!d || typeof d.vero !== 'function') return null;
  if (!alSuoPosto(d)) return null;
  let manca = false;
  try { manca = Boolean(d.vero()); } catch { manca = false; }
  if (!manca) return null;
  const vista = document.getElementById('vista');
  if (!vista || !vista.parentNode) return null;
  const nodo = document.createElement('div');
  nodo.id = ID;
  nodo.className = 'avviso avviso-attenzione non-collegato';
  nodo.setAttribute('role', 'status');
  nodo.innerHTML = `<span class="non-collegato-segno" aria-hidden="true">!</span><span class="non-collegato-testo">${scappaHtml(d.frase)}</span>`
    + `<a class="btn btn-secondario non-collegato-apri" href="${scappaHtml(d.rotta)}">Apri le impostazioni</a>`;
  posaSottoTitolo(nodo);
  mostrato = d;
  sorveglia();
  return nodo;
}
