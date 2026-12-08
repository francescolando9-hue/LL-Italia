// Conferma dopo il tocco (P13, riga C17 del rinnovo «Ordine quieto»; dalla 0.62.0).
//
// Un avviso «fatto» in testa alla pagina dove si lavora, che resta finché si
// lascia quella pagina: «Passata a [nome].», «Segnalazione chiusa.», «Bolla
// inviata.»… (testi decisi dal Designer, 08/12/2026 23:38). Sta nel flusso,
// subito sopra la vista, non sopra i comandi: non copre niente.
//
// Con `annulla` porta il pulsante «Annulla N» per i secondi indicati
// (Francesco, 08/12/2026 23:40, per «Passa» e «Risolto, chiudi»): al tocco
// chiama `annulla.ritira()`, che risponde con un esito; la frase dell'esito
// prende il posto della conferma. Allo scadere il pulsante sparisce e la
// conferma resta. Una sola conferma alla volta: la nuova prende il posto della
// vecchia (il passo della vecchia parte all'ora sua).
import { scappaHtml } from './impostazioni.js';

let attiva = null;

const pagina = () => (location.hash || '#/').split('?')[0];

export function togliConferma() {
  if (!attiva) return;
  clearInterval(attiva.timer);
  window.removeEventListener('hashchange', attiva.suCambioPagina);
  attiva.nodo.remove();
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
  vista.parentNode.insertBefore(nodo, vista);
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
