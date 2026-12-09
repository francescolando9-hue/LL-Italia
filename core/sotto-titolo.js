// Avvisi della shell «in testa alla pagina, sotto il titolo» (dalla 0.62.0):
// la conferma dopo il tocco (P13, core/conferma.js) e il modulo non collegato
// (C18/P12, core/non-collegato.js). Il titolo di pagina del rinnovo (C1,
// `h1.titolo-pagina`) sta dentro la vista; un modulo che ridisegna la vista
// intera lo cancella e la shell lo rimette (core/app.js). Questi avvisi stanno
// subito dopo il titolo; senza titolo, subito sopra la vista. Se un ridisegno
// li toglie o li sposta, tornano al loro posto. Si tolgono solo con `lascia`.

const tenuti = [];
let osservatore = null;

function vista() {
  return document.getElementById('vista');
}

// Ordine fisso (revisione D, 3), qualunque sia l'ordine d'arrivo: prima lo
// stato del modulo («non collegato»), poi il fatto appena successo (la conferma).
function peso(nodo) {
  return nodo.classList && nodo.classList.contains('non-collegato') ? 0 : 1;
}

function colloca() {
  const v = vista();
  if (!v || !v.parentNode) return;
  const titolo = v.querySelector(':scope > .titolo-pagina');
  let dopo = titolo;
  tenuti.sort((a, b) => peso(a) - peso(b));
  for (const nodo of tenuti) {
    if (dopo) {
      if (dopo.nextElementSibling !== nodo) dopo.after(nodo);
    } else if (nodo.nextElementSibling !== v || nodo.parentNode !== v.parentNode) {
      v.parentNode.insertBefore(nodo, v);
    }
    if (dopo) dopo = nodo;
  }
}

function sorveglia() {
  if (osservatore || typeof MutationObserver !== 'function') return;
  const v = vista();
  if (!v) return;
  osservatore = new MutationObserver(() => {
    if (tenuti.length) colloca();
  });
  osservatore.observe(v, { childList: true });
}

export function posaSottoTitolo(nodo) {
  if (!tenuti.includes(nodo)) tenuti.push(nodo);
  colloca();
  sorveglia();
}

export function lascia(nodo) {
  const i = tenuti.indexOf(nodo);
  if (i >= 0) tenuti.splice(i, 1);
  nodo.remove();
}
