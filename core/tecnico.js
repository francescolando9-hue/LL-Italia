// Il codice tecnico di un errore, fuori dallo schermo (dalla 0.62.0).
//
// Decisione di Francesco del 09/12/2026, poco dopo mezzanotte, scelta C19
// «Frase per caso, codice nascosto»: a video va solo la frase del caso, una
// per ogni causa (mai una frase unica per cause diverse); il codice tecnico
// (il caso, lo stato HTTP, il campo) non va a video, ma nell'attributo `title`
// dell'elemento che mostra la frase e in console, perché l'assistenza lo trovi.
//
// Chi compone il messaggio chiama `nascondiTecnico(frase, tecnico)`, che
// restituisce la sola frase e ricorda il codice; `segnaTecnici` (avviata una
// volta dalla shell, core/app.js) mette il `title` sull'elemento che la mostra,
// dovunque e comunque il modulo la scriva. Nessun import: lo usano anche i
// file più in basso (core/accesso.js, i servizi dei moduli).

// La frase dell'elenco che non si aggiorna (C19, G9), comune a tutti i
// moduli: una copia sola (revisore 0.62.0, punto 6).
export const FRASE_ELENCO_NON_AGGIORNATO = 'Elenco non aggiornato. Riprova tra poco.';

const TECNICI = new Map();
const MASSIMO = 100;

export function nascondiTecnico(frase, tecnico) {
  const testo = String(frase || '');
  const t = String(tecnico || '').trim();
  if (!t || !testo) return testo;
  TECNICI.delete(testo);
  TECNICI.set(testo, t);
  if (TECNICI.size > MASSIMO) TECNICI.delete(TECNICI.keys().next().value);
  try { console.info(`[LL Italia] ${testo} — ${t}`); } catch { /* niente console */ }
  return testo;
}

// Il codice tecnico di un testo a video: quello della frase più lunga che il
// testo contiene (la frase può avere un prefisso, «Non salvato: …»).
export function tecnicoDi(testo) {
  const t = String(testo || '').replace(/\s+/g, ' ');
  let trovato = '';
  let lunga = 0;
  for (const [frase, tecnico] of TECNICI) {
    if (frase.length > lunga && t.includes(frase.replace(/\s+/g, ' '))) {
      trovato = tecnico;
      lunga = frase.length;
    }
  }
  return trovato;
}

function segna(el) {
  if (!el || !el.textContent) return;
  const t = tecnicoDi(el.textContent);
  if (!t) return;
  if (el.title !== t) el.title = t;
  if (el.dataset && el.dataset.tecnico !== t) el.dataset.tecnico = t;
}

function guarda(nodo) {
  if (!TECNICI.size || !nodo) return;
  if (nodo.nodeType === 3) { segna(nodo.parentElement); return; }
  if (nodo.nodeType !== 1) return;
  const giro = document.createTreeWalker(nodo, NodeFilter.SHOW_TEXT);
  for (let n = giro.nextNode(); n; n = giro.nextNode()) {
    if (n.nodeValue && n.nodeValue.trim()) segna(n.parentElement);
  }
}

let avviata = false;
export function segnaTecnici(radice = document.body) {
  if (avviata || !radice || typeof MutationObserver !== 'function') return;
  avviata = true;
  new MutationObserver(cambi => {
    if (!TECNICI.size) return;
    for (const c of cambi) {
      if (c.type === 'characterData') guarda(c.target);
      else c.addedNodes.forEach(guarda);
    }
  }).observe(radice, { childList: true, subtree: true, characterData: true });
  guarda(radice);
}
