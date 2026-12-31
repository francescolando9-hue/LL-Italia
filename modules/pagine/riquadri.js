// Il disegno dei riquadri delle pagine che riuniscono più moduli (dalla 0.83.0, «Fornitore»).
// Tavole del Designer del 30/12/2026 (202612301509). Le righe le prepara `dati.js`.
import { scappaHtml as e } from '../../core/impostazioni.js';
import { segnoStato } from '../stato-fatture/index.js';
import { segnoBolla } from '../magazzino/stati.js';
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
const pillola = ({ pillola: p, tono, bolla }) => (p ? `<span class="pu-pillola pu-${tono || COLORI[p] || 'grigio'}">${bolla ? segnoBolla(bolla) : segnoStato(p)}${e(p)}</span>` : '');
const pezzo = m => (m.forte ? `<b>${e(m.testo)}</b>` : e(m));

// Il «·» sta davanti a ogni pezzo: quello che apre una riga cade nel margine e si taglia, e nessuno resta in fondo.
const pezzi = parti => `<span class="pu-pezzi">${parti.map((x, i) => `<span class="pu-pezzo">${i ? '<span class="pu-punto"> · </span>' : ''}${x}</span>`).join('')}</span>`;
// `fine`: la coda di `cosa` che si legge sempre («, e altri 2 articoli»), anche dove il nome si accorcia.
const cosaHtml = ({ cosa, fine = '' }) => (!cosa ? '' : `<span class="pu-cosa">${fine ? `<span class="pu-inizio">${e(cosa.slice(0, -fine.length))}</span><span class="pu-fine">${e(fine)}</span>` : `<span class="pu-inizio">${e(cosa)}</span>`}</span>`);

export function rigaHtml(r) {
  const dentro = `<span class="pu-testi"><span class="pu-uno"><b>${pezzi(r.titolo.split(' · ').map(e))}</b>${pillola(r)}</span>${cosaHtml(r)}
    <span class="pu-meta">${pezzi(r.meta.map(pezzo))}</span></span>`;
  const classe = `pu-riga${r.ordine ? ' pu-ordine' : ''}`;
  if (!r.href) return `<div class="${classe} pu-ferma">${dentro}</div>`;
  return `<a class="${classe}" href="${e(r.href)}"${r.fuori ? ' target="_blank" rel="noopener noreferrer"' : ''}>${dentro}<span class="pu-va" aria-hidden="true">›</span></a>`;
}

// Le righe di un riquadro letto: le prime tre e quante restano, o tutte. `senzaQuanti`: che ce ne sono altre si
// dice, quante no. `eccezioni(nascoste)`: che cosa di importante sta fra quelle che non si vedono; con l'elenco
// tagliato (`quanti` null) non si chiede, perché le nascoste non sono tutte. `soloRecenti`: l'elenco tagliato si
// filtra qui, e se le righe stanno tutte in vista non si sa se ce ne sono altre. `nota(viste)`: una frase in fondo.
export function righeHtml(dati, { tutte = false } = {}) {
  if (dati.righe.length === 0) {
    const { porta } = dati;
    return `<p class="pu-vuoto">${e(dati.vuoto)}${porta ? ` <a class="pu-porta" href="${e(porta.href)}">${e(porta.testo)}&nbsp;›</a>` : ''}</p>`;
  }
  const viste = tutte ? dati.righe : dati.righe.slice(0, IN_VISTA);
  const restano = dati.quanti === null ? null : dati.quanti - viste.length;
  const nascoste = dati.righe.slice(viste.length);
  const coda = dati.soloRecenti && restano === null && nascoste.length === 0 ? `sono ${dati.genere === 'f' ? 'le' : 'i'} più recenti` : altri(dati.senzaQuanti && restano ? null : restano, dati.genere)
    + (restano && dati.eccezioni ? dati.eccezioni(nascoste) : '');
  const nota = dati.nota ? dati.nota(viste) : '';
  return `${viste.map(rigaHtml).join('')}${coda ? `<p class="pu-altri">${e(coda)}</p>` : ''}${nota ? `<p class="pu-altri pu-nota">${e(nota)}</p>` : ''}`;
}

// `numero`: quante ce ne sono, accanto al titolo; solo per ciò che è da fare, e mai zero.
// Senza `href` il titolo è testo. `h`: h3 dove i riquadri stanno sotto un titolo di parte.
export const titoloHtml = (titolo, href, numero = null, h = 'h2') => (!href ? `<${h}><span class="pu-capo pu-capo-testo">${e(titolo)}</span></${h}>` : `<${h}><a class="pu-capo" href="${e(href)}"><span><span class="pu-nome">${e(titolo)}</span>${numero ? `<small> · ${numero}</small>` : ''} ›</span></a></${h}>`);
export const erroreHtml = frase => `<div class="pu-errore" role="alert"><span>${e(frase)}</span><button type="button" class="btn btn-secondario pu-riprova">Riprova</button></div>`;
export const ATTESA = '<p class="pu-vuoto">Sto leggendo…</p>';
