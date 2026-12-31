// Il disegno di «Per materiale» (tavole del Designer `202612301446`): da PC tre tabelle, al
// telefono righe che si aprono. I conti stanno in materiali.js.
import { scappaHtml } from '../../core/impostazioni.js';
import { etichettaFase } from '../../core/fasi.js';
import { unitaAttaccate } from '../../core/unita.js';
import { fornitoreHtml, numeroBolla, fotoDelleBolle, senzaFoto, giornoDiRoma, quantoHtml, SENZA_FORNITORE } from './fornitori.js';
import {
  prepara, filtraMateriali, consegneDi, avvisi, fraseVuoto, fraseFuori, fraseNessuno, quandoCorto, SENZA_FASE, SENZA_FILTRI, SCRITTA_ARRIVATO,
} from './materiali.js';

const e = scappaHtml;
const TITOLI = { materiale: 'Materiale', minuto: 'Materiale minuto' };
const fase = codice => (codice ? etichettaFase(codice) || codice : '');
const quando = giorno => quandoCorto(giorno, giornoDiRoma(new Date().toISOString()).slice(0, 4));
const titolo = (testo, n) => `<div class="mg-scheda-testa"><h2>${e(testo)} <span class="mg-mat-n">· ${n}</span></h2></div>`;
const quantitaHtml = (n, unita, classe = '') => quantoHtml(n, unita, `mg-mat-q ${classe}`);
const avviso = a => `<span class="mg-mat-avviso${a.tipo === 'incompleto' ? ' mg-mat-incompleto' : ''}">${e(a.testo)}</span>`;
// La riga da cui si leggono numero e foto: la prima con la chiave di una foto.
const dellaBolla = righe => righe.find(r => r.idClient && !senzaFoto(r)) || righe.find(r => r.bolla) || righe[0];
const descrizione = r => (r.articolo ? e(unitaAttaccate(r.articolo)) : '—');
const postoBolla = (r, numero) => {
  const dentro = numero(r);
  return dentro ? `<span class="mg-num-bolla" data-num-bolla="${r.id}">${dentro}</span>` : '';
};
const mancano = v => v.materiale.length + v.minuto.length + v.senzaCodice.materiale.length + v.senzaCodice.minuto.length === 0;
// Per fornitore: l'ordine del server, o al contrario; dentro un fornitore i materiali restano in ordine.
const alfabetico = new Intl.Collator('it', { sensitivity: 'base', numeric: true });
const perVerso = (voci, verso) => (verso === 'giu' ? [...voci].sort((a, b) => alfabetico.compare(b.fornitore, a.fornitore)) : voci);

// --- Da PC ------------------------------------------------------------------------------------------
const testaFornitore = verso => `<th scope="col" class="mg-attiva" aria-sort="${verso === 'giu' ? 'descending' : 'ascending'}"><button type="button" class="mg-ordina" data-chiave="fornitore">Fornitore<span class="mg-freccia" aria-hidden="true">${verso === 'giu' ? '↓' : '↑'}</span></button></th>`;
const COLONNE = '<colgroup><col><col class="mg-mat-c-codice"><col class="mg-mat-c-fornitore"><col class="mg-mat-c-q"><col class="mg-mat-c-consegne"><col class="mg-mat-c-ultima"><col class="mg-c-apri"></colgroup>';
const tabella = (nomi, verso, corpi) => `<div class="mg-tabella-scorre"><table class="mg-tabella mg-arrivi mg-materiali">${COLONNE}
  <thead><tr>${nomi.map(n => (n === 'Fornitore' ? testaFornitore(verso) : `<th scope="col">${n}</th>`)).join('')}<th class="mg-arr-apri" aria-hidden="true"></th></tr></thead>${corpi}</table></div>`;

function dentroPc(g, numero) {
  const righe = consegneDi(g.righe).map(c => c.map((r, i) => `<tr data-carico="${r.id}">${i === 0
    ? `<td rowspan="${c.length}">${e(quando(r.arrivato)) || '—'}</td><td rowspan="${c.length}">${postoBolla(dellaBolla(c), numero) || '—'}</td>` : ''}
    <td>${descrizione(r)}</td><td>${quantitaHtml(r.quantita, g.unita)}</td><td>${`${e(fase(r.fase))}${r.daConfermare ? '<span class="mg-mat-avviso">fase da confermare</span>' : ''}` || '—'}</td></tr>`).join('')).join('');
  return `<tr class="mg-tr-dentro mg-arr-dentro" id="mg-mat-${g.chiave}"><td colspan="7"><table class="mg-arr-articoli mg-mat-righe">
    <thead><tr><th scope="col">Arrivato il</th><th scope="col">Bolla</th><th scope="col">Descrizione</th><th scope="col">Quantità</th><th scope="col">Fase</th></tr></thead><tbody>${righe}</tbody></table></td></tr>`;
}
function rigaPc(g, { commessa, aperte, numero }) {
  const su = aperte.has(g.chiave);
  // Con una consegna sola la bolla è già qui, senza aprire.
  const bolla = g.consegne === 1 ? postoBolla(dellaBolla(g.righe), numero) : '';
  return `<tr class="mg-arr-riga mg-tr-bolla${su ? ' mg-aperta' : ''}" data-materiale="${g.chiave}" data-carico="${g.righe[0].id}">
    <td>${descrizione(g)}</td><td>${e(g.codice)}</td><td>${g.fornitore ? fornitoreHtml(commessa, g.fornitore, g.idFornitore) : SENZA_FORNITORE}</td>
    <td>${quantitaHtml(g.quantita, g.unita, 'mg-mat-forte')}${avvisi(g).map(avviso).join('')}</td>
    <td>${bolla ? `<span class="mg-mat-una">1 · ${bolla}</span>` : `${g.consegne} ${g.consegne === 1 ? 'consegna' : 'consegne'}`}</td><td class="mg-mat-data">${e(quando(g.ultima)) || '—'}</td>
    <td class="mg-arr-apri"><button type="button" class="mg-apri" aria-expanded="${su}"${su ? ` aria-controls="mg-mat-${g.chiave}"` : ''} aria-label="${e(`Consegne di ${g.articolo || g.codice}`)}"><span class="mg-va mg-va-apri" aria-hidden="true">›</span></button></td></tr>${su ? dentroPc(g, numero) : ''}`;
}
function sciolaPc(r, { commessa, numero }) {
  const laFase = [e(fase(r.fase)), r.daConfermare && `<span class="mg-mat-avviso">${r.fase ? 'da confermare' : 'fase da confermare'}</span>`].filter(Boolean).join('');
  return `<tr class="mg-arr-riga" data-carico="${r.id}"><td>${descrizione(r)}</td><td>${laFase || 'Senza fase'}</td><td>${r.fornitore ? fornitoreHtml(commessa, r.fornitore, r.idFornitore) : SENZA_FORNITORE}</td>
    <td>${quantitaHtml(r.quantita, r.unita, 'mg-mat-forte')}</td><td>${postoBolla(r, numero) || '—'}</td><td class="mg-mat-data">${e(quando(r.arrivato)) || '—'}</td><td class="mg-arr-apri"></td></tr>`;
}
const opzioni = o => ({ aperte: new Set(), verso: 'su', numero: r => numeroBolla(r, { commessa: o.commessa }), ...o });
export function elencoPc(v, o) {
  const op = opzioni(o);
  const parte = quale => (v[quale].length === 0 ? '' : `<section class="mg-scheda">${titolo(TITOLI[quale], v[quale].length)}${tabella(['Materiale', 'Codice', 'Fornitore', 'Quantità', 'Consegne', 'Ultima'], op.verso,
    `<tbody>${perVerso(v[quale], op.verso).map(g => rigaPc(g, op)).join('')}</tbody>`)}</section>`);
  const s = v.senzaCodice;
  const sciolte = s.materiale.length + s.minuto.length;
  return parte('materiale') + parte('minuto') + (sciolte === 0 ? '' : `<section class="mg-scheda">${titolo('Senza codice', sciolte)}${tabella(['Materiale', 'Fase', 'Fornitore', 'Quantità', 'Bolla', 'Arrivato il'], op.verso,
    ['materiale', 'minuto'].filter(k => s[k].length).map(k => `<tbody><tr class="mg-mat-sotto"><th scope="rowgroup" colspan="7">${TITOLI[k]}</th></tr>${perVerso(s[k], op.verso).map(r => sciolaPc(r, op)).join('')}</tbody>`).join(''))}</section>`);
}

// --- Al telefono --------------------------------------------------------------------------------------
function dentroTelefono(g, numero) {
  return `<div class="mg-mat-dentro" id="mg-mat-${g.chiave}">${consegneDi(g.righe).map(c => `<div class="mg-mat-consegna">
    <div class="mg-mat-riga"><b>${e(quando(c[0].arrivato)) || 'Senza data'}</b>${postoBolla(dellaBolla(c), numero)}</div>
    ${c.map(r => `<div class="mg-mat-riga" data-carico="${r.id}"><span>${e(fase(r.fase) || 'Senza fase')}${r.daConfermare ? '<span class="mg-mat-avviso">fase da confermare</span>' : ''}${r.articolo !== g.articolo ? `<span class="mg-mat-avviso">${descrizione(r)}</span>` : ''}</span>${quantitaHtml(r.quantita, g.unita, 'mg-mat-forte')}</div>`).join('')}</div>`).join('')}</div>`;
}
function rigaTelefono(g, { aperte, numero }) {
  const su = aperte.has(g.chiave);
  const tutti = avvisi(g);
  const quante = g.consegne === 1 ? '1 consegna' : `${g.consegne} consegne`;
  const data = quando(g.ultima);
  // «ultima il 22/12» non si spezza a capo.
  const consegne = data ? `${quante}${g.consegne === 1 ? '' : ', ultima'} il ${data}` : quante;
  return `<div class="mg-mat-voce${su ? ' mg-aperta' : ''}" data-materiale="${g.chiave}" data-carico="${g.righe[0].id}"><button type="button" class="mg-riga mg-mat-apri" aria-expanded="${su}"${su ? ` aria-controls="mg-mat-${g.chiave}"` : ''}>
    <span class="mg-corpo-riga"><span class="mg-mat-riga"><span class="mg-tit mg-mat-nome">${descrizione(g)}</span>${quantitaHtml(g.quantita, g.unita, 'mg-mat-forte')}</span>
    <span class="mg-sec">${e(g.codice)} · ${e(consegne)}</span>${(su ? tutti : tutti.slice(0, 1)).map(avviso).join('')}</span><span class="mg-va mg-va-apri" aria-hidden="true">›</span></button>${su ? dentroTelefono(g, numero) : ''}</div>`;
}
function perFornitore(gruppi, op) {
  let prima = null;
  return gruppi.map(g => {
    const testa = g.daFornitore === prima ? '' : `<div class="mg-gruppo-testa">${e(g.fornitore || SENZA_FORNITORE)}</div>`;
    prima = g.daFornitore;
    return testa + rigaTelefono(g, op);
  }).join('');
}
function sciolaTelefono(r, { numero }) {
  const laFase = r.fase ? `${fase(r.fase)}${r.daConfermare ? ', da confermare' : ''}` : (r.daConfermare ? 'fase da confermare' : 'senza fase');
  const parti = [r.fornitore || SENZA_FORNITORE, laFase, quando(r.arrivato)].filter(Boolean);
  const bolla = postoBolla(r, numero);
  return `<div class="mg-riga" data-carico="${r.id}"><span class="mg-corpo-riga"><span class="mg-mat-riga"><span class="mg-tit mg-mat-nome">${descrizione(r)}</span>${quantitaHtml(r.quantita, r.unita, 'mg-mat-forte')}</span>
    <span class="mg-sec mg-mat-parti"><span class="mg-mat-pezzi">${[...parti.map(e), bolla].filter(Boolean).map((x, i) => `<span class="mg-mat-pezzo">${i ? '<span class="mg-mat-punto"> · </span>' : ''}${x}</span>`).join('')}</span></span></span></div>`;
}
export function elencoTelefono(v, o) {
  const op = opzioni({ ...o, numero: o.numero || (r => numeroBolla(r, { commessa: o.commessa, prefisso: 'bolla ' })) });
  const parte = quale => (v[quale].length === 0 ? '' : `<section class="mg-scheda">${titolo(TITOLI[quale], v[quale].length)}${perFornitore(v[quale], op)}</section>`);
  const s = v.senzaCodice;
  const sciolte = s.materiale.length + s.minuto.length;
  return parte('materiale') + parte('minuto') + (sciolte === 0 ? '' : `<section class="mg-scheda">${titolo('Senza codice', sciolte)}${
    ['materiale', 'minuto'].filter(k => s[k].length).map(k => `<div class="mg-gruppo-testa">${TITOLI[k]}</div><div class="mg-righe">${s[k].map(r => sciolaTelefono(r, op)).join('')}</div>`).join('')}</section>`);
}

// --- I filtri accesi, sopra l'elenco: ognuno si toglie da solo ---------------------------------------------
const comando = (cosa, testo) => `<button type="button" class="btn btn-secondario btn-piccolo" data-togli="${cosa}">${testo}</button>`;
const togli = f => [(f.fase || f.fornitore) && comando('filtri', 'Togli i filtri'), f.cerca.trim() && comando('cerca', 'Togli la ricerca')].filter(Boolean).join('');
export function filtriAccesi(dati, f, { viste }) {
  if (!f.fase && !f.fornitore && !f.cerca.trim()) return '';
  const nome = (elenco, id) => (elenco.find(x => x.id === id) || {}).nome || '';
  const segno = (cosa, testo) => `<button type="button" class="mg-mat-acceso" data-togli="${cosa}" aria-label="${e(`Togli il filtro ${testo}`)}">${e(testo)} <span aria-hidden="true">×</span></button>`;
  const laFase = f.fase && nome(dati.fasi, f.fase);
  const frase = !f.fase ? '' : f.fase === SENZA_FASE ? 'Solo le righe senza fase: quantità, consegne e date contano queste.'
    : `Solo la fase <b>${e(laFase)}</b>: quantità, consegne e date contano le sue righe.`;
  const accesi = [f.fase && segno('fase', f.fase === SENZA_FASE ? laFase : `Fase: ${laFase}`), f.fornitore && segno('fornitore', nome(dati.fornitori, f.fornitore))].filter(Boolean).join('');
  // Con niente in vista i comandi per togliere stanno nel riquadro vuoto.
  const conto = viste === 0 ? '' : `<span class="mg-mat-conto" role="status">${viste} di ${dati.totale} ${dati.totale === 1 ? 'materiale' : 'materiali'}</span>${f.cerca.trim() ? comando('cerca', 'Togli la ricerca') : ''}`;
  return `${frase ? `<p class="mg-mat-frase">${frase}</p>` : ''}${accesi || conto ? `<div class="mg-mat-accesi">${accesi}${conto}</div>` : ''}`;
}

// --- La pagina --------------------------------------------------------------------------------------------
const riquadroVuoto = (frase, comandi = '') => `<section class="mg-scheda mg-vuoto"><span class="mg-tondo" aria-hidden="true">📦</span><p class="mg-vuoto-frase">${e(frase)}</p>${comandi ? `<div class="mg-mat-comandi">${comandi}</div>` : ''}</section>`;
const conVia = (frase, via) => e(frase).replace('«Per data»', `<a class="mg-mat-via" href="${via}">«Per data» ›</a>`);
export const avvisoNonDisponibili = (frase, via) => `<p class="mg-mat-info" data-caso="materiali_non_disponibili"><span>${conVia(frase, via)}</span></p>`;

// `linguette`: la scelta fra le due viste. `perData`: l'indirizzo dell'altra. `ora`: quando si è letto.
// Restituisce la funzione che mette i collegamenti ai numeri, o null se non servono.
export function disegnaMateriali(corpo, risposta, { pc, commessa, ritorno, linguette, perData, ora }) {
  const dati = prepara(risposta);
  const { conteggio } = dati;
  if (dati.totale === 0) {
    corpo.innerHTML = `${linguette}${riquadroVuoto(fraseVuoto(conteggio))}`;
    const p = corpo.querySelector('.mg-vuoto-frase');
    p.innerHTML = conVia(fraseVuoto(conteggio), perData);
    return null;
  }
  // Chi torna «Indietro» ritrova filtri, ricerca e righe aperte.
  const prima = ritorno.vista || {};
  const filtri = { ...SENZA_FILTRI, ...prima.filtri };
  if (!dati.fasi.some(x => x.id === filtri.fase)) filtri.fase = '';
  if (!dati.fornitori.some(x => x.id === filtri.fornitore)) filtri.fornitore = '';
  const aperte = new Set(prima.aperte || []);
  let verso = prima.verso || 'su';
  let conFiltri = Boolean(prima.conFiltri);
  ritorno.stato = () => ({ filtri: { ...filtri }, aperte: [...aperte], verso, conFiltri });

  const menu = (id, nome, tutti, voci) => `<label class="mg-filtro mg-mat-menu">${pc ? `<span class="mg-k">${nome}</span>` : ''}<select id="mg-mat-${id}" aria-label="${nome}">
    <option value="">${tutti}</option>${voci.map(x => `<option value="${e(x.id)}">${e(x.nome)}</option>`).join('')}</select></label>`;
  const menuDue = menu('fase', 'Fase', 'Tutte le fasi', dati.fasi) + menu('fornitore', 'Fornitore', 'Tutti i fornitori', dati.fornitori);
  const campo = `<label class="mg-filtro mg-pf-cerca"><span class="mg-k">Cerca</span><input type="search" id="mg-mat-cerca" placeholder="${pc ? 'Materiale o codice' : 'Nome o codice'}" aria-label="Cerca materiale o codice" autocomplete="off" enterkeyhint="search"></label>`;
  const scritta = `<p class="mg-scritta" id="mg-scritta-arrivato">${e(SCRITTA_ARRIVATO)}</p>`;
  corpo.innerHTML = `<div id="mg-materiali">${pc
    ? `<div class="mg-pf-filtri mg-arr-filtri mg-mat-filtri">${linguette}${campo}${menuDue}</div>${scritta}`
    : `${linguette}${scritta}<div class="mg-mat-cerca">${campo}<button type="button" class="btn btn-secondario mg-mat-tasto" id="mg-mat-filtri" aria-controls="mg-mat-menu"></button></div><div class="mg-mat-due" id="mg-mat-menu">${menuDue}</div>`}
    <div id="mg-mat-accesi"></div>${conteggio.altre > 0 ? `<p class="mg-scritta" id="mg-mat-fuori">${conVia(fraseFuori(conteggio), perData)}</p>` : ''}
    <div id="mg-arrivato-avviso"></div><div id="mg-mat-elenco"></div>${ora ? `<p class="mg-mat-piede">Elenco aggiornato alle ${e(ora)}</p>` : ''}</div>`;
  const pagina = corpo.querySelector('#mg-materiali');
  const cerca = pagina.querySelector('#mg-mat-cerca');
  const scelte = { fase: pagina.querySelector('#mg-mat-fase'), fornitore: pagina.querySelector('#mg-mat-fornitore') };
  const tasto = pagina.querySelector('#mg-mat-filtri');
  const posto = pagina.querySelector('#mg-mat-elenco');

  const bolle = { commessa, prefisso: pc ? '' : 'bolla ', fotoDi: null, troncate: false };
  // Nelle righe senza codice del telefono il numero sta già in fila con gli altri dati: senza «bolla».
  const sciolte = new Set([...dati.senzaCodice.materiale, ...dati.senzaCodice.minuto].map(r => r.id));
  const conFornitore = new Map(dati.righe.map(r => [r.id, r]));
  const scritto = r => numeroBolla(conFornitore.get(r.id), sciolte.has(r.id) ? { ...bolle, prefisso: '' } : bolle);

  const disegna = () => {
    const v = filtraMateriali(dati, filtri);
    for (const [k, s] of Object.entries(scelte)) {
      s.value = filtri[k];
      s.closest('.mg-filtro').classList.toggle('mg-acceso', Boolean(filtri[k]));
    }
    cerca.closest('.mg-filtro').classList.toggle('mg-acceso', Boolean(filtri.cerca.trim()));
    if (tasto) {
      const n = [filtri.fase, filtri.fornitore].filter(Boolean).length;
      tasto.textContent = n ? `Filtri · ${n}` : 'Filtri';
      tasto.classList.toggle('mg-acceso', n > 0);
      tasto.setAttribute('aria-expanded', String(conFiltri));
      pagina.querySelector('#mg-mat-menu').hidden = !conFiltri;
    }
    pagina.querySelector('#mg-mat-accesi').innerHTML = filtriAccesi(dati, filtri, v);
    posto.innerHTML = mancano(v) ? riquadroVuoto(fraseNessuno(filtri), togli(filtri)) : (pc ? elencoPc : elencoTelefono)(v, { commessa, aperte, verso, numero: scritto });
  };
  cerca.value = filtri.cerca;
  cerca.addEventListener('input', () => { filtri.cerca = cerca.value; disegna(); });
  for (const [k, s] of Object.entries(scelte)) s.addEventListener('change', () => { filtri[k] = s.value; disegna(); });
  pagina.addEventListener('click', ev => {
    if (ev.target.closest('a')) return;
    const via = ev.target.closest('[data-togli]');
    if (via) {
      const cosa = via.dataset.togli;
      if (cosa === 'filtri') Object.assign(filtri, { fase: '', fornitore: '' });
      else filtri[cosa] = '';
      if (cosa === 'cerca') cerca.value = '';
      disegna();
      // Il comando toccato non c'è più: il fuoco va dove si cerca, senza aprire la tastiera del telefono.
      if (cosa === 'cerca' && pc) cerca.focus();
      else (tasto || scelte[cosa] || scelte.fase).focus();
      return;
    }
    if (tasto && ev.target.closest('#mg-mat-filtri')) {
      conFiltri = !conFiltri;
      disegna();
      return;
    }
    const ordine = ev.target.closest('.mg-ordina');
    if (ordine) {
      const quale = [...posto.querySelectorAll('.mg-ordina')].indexOf(ordine);
      verso = verso === 'su' ? 'giu' : 'su';
      disegna();
      posto.querySelectorAll('.mg-ordina')[quale]?.focus({ preventScroll: true });
      return;
    }
    const voce = ev.target.closest(pc ? 'tr[data-materiale]' : '.mg-mat-apri')?.closest('[data-materiale]');
    if (!voce) return;
    const { materiale } = voce.dataset;
    if (!aperte.delete(materiale)) aperte.add(materiale);
    disegna();
    // Il fuoco torna al comando solo da tastiera (Invio e Spazio danno un clic senza conteggio).
    if (!ev.detail) posto.querySelector(`[data-materiale="${materiale}"] [aria-expanded]`)?.focus({ preventScroll: true });
  });
  disegna();

  if (!dati.righe.some(r => r.idClient && !senzaFoto(r))) return null;
  // Riceve la risposta delle bolle, o null se non si sono lette; il resto della pagina non si muove.
  return lette => {
    if (!lette) return;
    bolle.fotoDi = fotoDelleBolle({ carichi: dati.righe, bolle: lette.bolle || [] });
    bolle.troncate = Boolean(lette.troncato);
    posto.querySelectorAll('[data-num-bolla]').forEach(x => { x.innerHTML = scritto(conFornitore.get(Number(x.dataset.numBolla))); });
  };
}
