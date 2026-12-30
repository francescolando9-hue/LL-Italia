// Il disegno dei riquadri delle pagine che riuniscono più moduli (dalla 0.83.0, «Fornitore»).
// Tavole del Designer del 30/12/2026 (202612301509). Le righe le prepara `dati.js`.
import { scappaHtml as e } from '../../core/impostazioni.js';
import { segnoStato } from '../stato-fatture/index.js';
import { altri } from './dati.js';

export const IN_VISTA = 3;

export function assicuraStilePagine() {
  if (document.getElementById('stile-pagine')) return;
  const l = document.createElement('link');
  l.id = 'stile-pagine';
  l.rel = 'stylesheet';
  l.href = './modules/pagine/pagine.css';
  document.head.appendChild(l);
}

// Le parole delle pillole e il loro colore; il segno delle fatture è quello dello Stato fatture.
const COLORI = {
  Passata: 'attesa', 'Da pagare': 'attesa', 'Autorizzata, ancora da pagare': 'grigio', Scaduta: 'rosso', 'Scaduta, autorizzata': 'rosso', 'Scaduta, da decidere': 'rosso',
};
const pillola = p => (p ? `<span class="pu-pillola pu-${COLORI[p] || 'grigio'}">${segnoStato(p)}${e(p)}</span>` : '');

export function rigaHtml(r) {
  const dentro = `<span><span class="pu-uno"><b>${e(r.titolo)}</b>${pillola(r.pillola)}</span>${r.cosa ? `<span class="pu-cosa">${e(r.cosa)}</span>` : ''}
    <span class="pu-meta">${r.meta.map(m => `<span class="pu-nb">${e(m)}</span>`).join(' · ')}</span></span>`;
  if (!r.href) return `<div class="pu-riga pu-ferma">${dentro}</div>`;
  return `<a class="pu-riga" href="${e(r.href)}"${r.fuori ? ' target="_blank" rel="noopener noreferrer"' : ''}>${dentro}<span class="pu-va" aria-hidden="true">›</span></a>`;
}

// Le righe di un riquadro letto: le prime tre e quante restano, o tutte.
export function righeHtml(dati, { tutte = false } = {}) {
  if (dati.righe.length === 0) {
    const { porta } = dati;
    return `<p class="pu-vuoto">${e(dati.vuoto)}${porta ? ` <a class="pu-porta" href="${e(porta.href)}">${e(porta.testo)}&nbsp;›</a>` : ''}</p>`;
  }
  const viste = tutte ? dati.righe : dati.righe.slice(0, IN_VISTA);
  const restano = dati.quanti === null ? null : dati.quanti - viste.length;
  const coda = altri(restano, dati.genere);
  return `${viste.map(rigaHtml).join('')}${coda ? `<p class="pu-altri">${e(coda)}</p>` : ''}`;
}

// `numero`: quante ce ne sono, accanto al titolo; solo per ciò che è da fare, e mai zero.
// Senza `href` il titolo è testo.
export const titoloHtml = (titolo, href, numero = null) => (!href ? `<h2><span class="pu-capo pu-capo-testo">${e(titolo)}</span></h2>` : `<h2><a class="pu-capo" href="${e(href)}"><span><span class="pu-nome">${e(titolo)}</span>${numero ? `<small> · ${numero}</small>` : ''} ›</span></a></h2>`);
export const erroreHtml = frase => `<div class="pu-errore" role="alert"><span>${e(frase)}</span><button type="button" class="btn btn-secondario pu-riprova">Riprova</button></div>`;
export const ATTESA = '<p class="pu-vuoto">Sto leggendo…</p>';
