// Conferma dopo il tocco (P13, riga C17 del rinnovo «Ordine quieto»; dalla 0.62.0).
//
// Un avviso «fatto» in testa alla pagina dove si lavora, che resta finché si
// lascia quella pagina: «Passata a [nome].», «Segnalazione chiusa.», «Bolla
// inviata.»… (testi decisi dal Designer, 08/12/2026 23:38). Sta nel flusso,
// subito sotto il titolo di pagina (core/sotto-titolo.js), non sopra i comandi: non copre niente.
//
// Con `annulla` porta il pulsante «Annulla N» per i secondi indicati
// (Francesco, 08/12/2026 23:40, per «Passa» e «Risolto, chiudi»): al tocco
// chiama `annulla.ritira()`, che risponde con un esito; la frase dell'esito
// prende il posto della conferma. Allo scadere il pulsante sparisce e la
// conferma resta. Una sola conferma alla volta: la nuova prende il posto della
// vecchia (il passo della vecchia parte all'ora sua).
import { scappaHtml } from './impostazioni.js';
import { posaSottoTitolo, lascia } from './sotto-titolo.js';

let attiva = null;

const pagina = () => (location.hash || '#/').split('?')[0];

export function togliConferma() {
  if (!attiva) return;
  clearInterval(attiva.timer);
  window.removeEventListener('hashchange', attiva.suCambioPagina);
  lascia(attiva.nodo);
  attiva = null;
}

// frase: il testo della conferma. paginaDove: la pagina (hash senza parametri)
// in cui resta; di solito quella in cui si va dopo il tocco.
// annulla: { scadeAlle, ritira: async () => esito, frasi: { [esito]: testo }, dopo }.
export function confermaFatto({ frase, paginaDove = pagina(), annulla = null }) {
  togliConferma();
  const vista = document.getElementById('vista');
  if (!vista || !vista.parentNode) return null;
  const nodo = document.createElement('div');
  nodo.id = 'conferma-fatto';
  nodo.className = 'avviso avviso-info conferma-fatto';
  nodo.setAttribute('role', 'status');
  nodo.innerHTML = `<span class="conferma-segno" aria-hidden="true">✓</span><span class="conferma-testo">${scappaHtml(frase)}</span>`;
  posaSottoTitolo(nodo);
  const stato = { nodo, timer: null, suCambioPagina: null };
  stato.suCambioPagina = () => { if (pagina() !== paginaDove && attiva === stato) togliConferma(); };
  window.addEventListener('hashchange', stato.suCambioPagina);
  attiva = stato;
  if (!annulla) return stato;

  const restano = () => Math.max(0, Math.ceil((annulla.scadeAlle - Date.now()) / 1000));
  const bottone = document.createElement('button');
  bottone.type = 'button';
  bottone.id = 'conferma-annulla';
  bottone.className = 'btn btn-secondario conferma-annulla';
  bottone.innerHTML = `Annulla <span class="conferma-secondi" aria-hidden="true">${restano()}</span>`;
  nodo.appendChild(bottone);
  stato.timer = setInterval(() => {
    if (attiva !== stato) return;
    const sec = bottone.querySelector('.conferma-secondi');
    if (sec) sec.textContent = String(restano());
    if (Date.now() >= annulla.scadeAlle) {
      clearInterval(stato.timer);
      bottone.remove();
    }
  }, 250);
  bottone.addEventListener('click', async () => {
    if (attiva !== stato || bottone.disabled) return;
    bottone.disabled = true;
    clearInterval(stato.timer);
    let esito;
    try {
      esito = await annulla.ritira();
    } catch (errore) {
      esito = { esito: 'errore', motivo: errore && errore.message ? errore.message : '' };
    }
    const chiave = esito && esito.esito;
    const testo = annulla.frasi[chiave] || annulla.frasi.errore;
    nodo.innerHTML = `<span class="conferma-testo">${scappaHtml(typeof testo === 'function' ? testo(esito) : testo)}</span>`;
    nodo.dataset.esito = chiave || 'errore';
    if (annulla.dopo) annulla.dopo(esito);
  });
  return stato;
}

// --- «Bolla inviata.», «Foto inviate.»: alla conferma del server -----------------
// (C17, testi decisi il 08/12/2026 23:38.) Al tocco su «Invia» il modulo dice
// quali elementi aspetta; a ogni cambiamento della coda passa i record a
// `controllaConfermaInvio`. Quando sono tutti «inviata» la conferma compare,
// se si è ancora su quella pagina: «Inviata» è la risposta del server, non il
// tocco. Un elemento in errore la tiene in sospeso: il motore ritenta, e la
// riga in errore dice già il suo caso.
const inAttesaDiConferma = new Map();

export function aspettaConfermaInvio({ ids, frase, paginaDove }) {
  if (!ids || ids.length === 0) return;
  inAttesaDiConferma.set(paginaDove, { ids: new Set(ids), arrivati: new Set(), frase, paginaDove });
}

// L'arrivo lo annuncia il motore (core/coda-invio.js) prima di togliere le
// inviate oltre le «da conservare»: con 0 l'elemento sparisce subito
// (revisione C, 3). Se a quell'istante si è su un'altra pagina, la conferma
// non resta in serbo per il ritorno: si guarda «Oggi».
window.addEventListener('llitalia:inviato', ev => {
  const id = ev.detail && ev.detail.id;
  for (const a of inAttesaDiConferma.values()) {
    if (!a.ids.has(id)) continue;
    a.arrivati.add(id);
    if (a.arrivati.size === a.ids.size && pagina() !== a.paginaDove) inAttesaDiConferma.delete(a.paginaDove);
  }
});

export function controllaConfermaInvio(paginaDove, record) {
  const a = inAttesaDiConferma.get(paginaDove);
  if (!a) return false;
  const presenti = new Map(record.filter(r => a.ids.has(r.id)).map(r => [r.id, r]));
  for (const [id, r] of presenti) if (r.stato === 'inviata') a.arrivati.add(id);
  // Un elemento uscito dalla coda conta come arrivato solo se era già stato
  // visto «inviata» (si tengono le ultime N inviate). Uno tolto prima
  // dell'invio non è arrivato: la conferma non compare.
  for (const id of a.ids) {
    if (a.arrivati.has(id)) continue;
    if (!presenti.has(id)) { inAttesaDiConferma.delete(paginaDove); return false; }
    return false;
  }
  inAttesaDiConferma.delete(paginaDove);
  if (pagina() !== paginaDove) return false;
  confermaFatto({ frase: a.frase, paginaDove });
  return true;
}
