// «Annulla» per 5 secondi dopo «Passa» e «Risolto, chiudi» (dalla 0.62.0;
// Francesco, 08/12/2026 23:40, sulla proposta del Designer).
//
// Scelta per la sicurezza senza rete: il passo è salvato SUBITO nella coda del
// telefono, con `partireDopo` = adesso + 5 s; il motore lo lascia fermo fino a
// quell'ora. «Annulla» lo ritira dalla coda (coda.ritira). Se la pagina si
// chiude prima dei 5 secondi il passo resta salvato e parte alla riapertura:
// non si perde niente; e non parte due volte, perché il server riconosce
// l'idClient. L'alternativa — tenere il passo in memoria e salvarlo allo
// scadere — perderebbe il passo chiudendo la pagina: scartata.
//
// L'avviso sta nel corpo della pagina, non nella vista: resta mentre l'app
// torna all'elenco. Un solo avviso alla volta: il secondo prende il posto del
// primo, e il primo passo parte all'ora sua.
import * as coda from './coda.js';
import { scappaHtml } from '../../core/impostazioni.js';

export const SECONDI_ANNULLA = 5;
export const FRASI_ANNULLA = {
  passaggio: nome => `Passata a ${nome}.`,
  chiusura: () => 'Segnalazione chiusa.',
  ritirato: 'Annullato: la segnalazione resta com\'era.',
  partito: 'Troppo tardi per annullare: il passo è già partito.',
  sparito: 'Troppo tardi per annullare: il passo è già partito.',
};

let attivo = null;

function togli() {
  if (!attivo) return;
  clearInterval(attivo.timer);
  attivo.nodo.remove();
  attivo = null;
}

// Mostra l'avviso e restituisce una promessa che si risolve con l'esito:
// 'scaduto' (il passo parte) o quello di coda.ritira.
export function mostraAnnulla({ idPasso, azione, passaA = '', partireDopo, avvia = () => {} }) {
  togli();
  const nodo = document.createElement('div');
  nodo.className = 'segn-annulla';
  nodo.id = 'segn-annulla';
  nodo.setAttribute('role', 'status');
  const frase = azione === 'passaggio' ? FRASI_ANNULLA.passaggio(passaA) : FRASI_ANNULLA.chiusura();
  nodo.innerHTML = `<span class="segn-annulla-testo">${scappaHtml(frase)}</span>
    <button type="button" class="btn btn-secondario segn-annulla-btn" id="segn-annulla-btn">Annulla <span class="segn-annulla-sec" aria-hidden="true">${SECONDI_ANNULLA}</span></button>`;
  document.body.appendChild(nodo);
  return new Promise(risolvi => {
    const stato = { nodo, timer: null };
    attivo = stato;
    const restano = () => Math.max(0, Math.ceil((partireDopo - Date.now()) / 1000));
    stato.timer = setInterval(() => {
      if (attivo !== stato) return;
      const s = restano();
      const sec = nodo.querySelector('.segn-annulla-sec');
      if (sec) sec.textContent = String(s);
      if (Date.now() >= partireDopo) {
        togli();
        risolvi('scaduto');
      }
    }, 250);
    nodo.querySelector('#segn-annulla-btn').addEventListener('click', async () => {
      if (attivo !== stato) return;
      clearInterval(stato.timer);
      const r = await coda.ritira(idPasso).catch(() => ({ esito: 'partito' }));
      nodo.innerHTML = `<span class="segn-annulla-testo">${scappaHtml(FRASI_ANNULLA[r.esito] || FRASI_ANNULLA.partito)}</span>`;
      nodo.dataset.esito = r.esito;
      if (r.esito !== 'ritirato') avvia();
      setTimeout(() => { if (attivo === stato) togli(); }, 3000);
      risolvi(r.esito);
    });
  });
}
