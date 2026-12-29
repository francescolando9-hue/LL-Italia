// Le foto dal server a video: miniature, foto intera, righe delle ultime foto
// (nella shell dalla 0.48.0, specifica 0.48.0 §1).
//
// Nate nella 0.47.0 dentro Segnalazioni; dalla 0.48.0 le usano due moduli:
// Segnalazioni (le foto della scheda) e Foto cantiere («Ultime foto del
// cantiere»). Due copie divergerebbero, quindi stanno qui. Le classi restano
// quelle della 0.47.0 (`segn-mini`, `segn-intera`, …): i collaudi e chi ha
// visto le schermate le conoscono già. Il foglio è core/foto-vista.css.
import { scappaHtml } from './impostazioni.js';
import { nascondiTecnico } from './tecnico.js';
import { FRASI_FOTO, unaMiniatura, fotoIntera } from './foto-server.js';
import { collegaGesto, collegaTasti } from './scorrimento.js';
import {
  pianiDi, unitaDi, etichettaScala, codiceTutti, tutti, etichettaFaseOLotto,
} from './anagrafica.js';

export function assicuraStileFoto() {
  if (document.getElementById('stile-foto-vista')) return;
  const collegamento = document.createElement('link');
  collegamento.id = 'stile-foto-vista';
  collegamento.rel = 'stylesheet';
  collegamento.href = './core/foto-vista.css';
  document.head.appendChild(collegamento);
}

// Quante miniature si chiedono insieme quando arrivano una per una.
export const MINIATURE_INSIEME = 3;

export async function aGruppi(elementi, quanti, lavoro) {
  let prossimo = 0;
  const operaio = async () => {
    while (prossimo < elementi.length) await lavoro(elementi[prossimo++]);
  };
  await Promise.all(Array.from({ length: Math.min(quanti, elementi.length) }, operaio));
}

export function cellaMiniatura(m, numero = null) {
  const quale = numero ? ` ${numero}` : '';
  if (m.src) {
    return `<button type="button" class="segn-mini" data-nome="${scappaHtml(m.nome)}" aria-label="Apri la foto${quale}">
      <img src="${m.src}" alt="Foto${quale}"></button>`;
  }
  if (m.errore) {
    const caso = FRASI_FOTO[m.errore] ? m.errore : 'caso_sconosciuto';
    // Dalla 0.62.0 (Designer, 09/12 11:00): nella miniatura niente testo, solo
    // il segno «!»; la frase sta una volta sola sopra l'elenco
    // (`avvisaFotoNonCaricate`). Il motivo tecnico nel title e in console (C19).
    const motivo = m.motivo ? String(m.motivo).slice(0, 60) : '';
    nascondiTecnico(FRASI_FOTO[caso], motivo);
    return `<span class="segn-mini segn-mini-errore" role="img" aria-label="Foto${quale} non caricata" data-caso="${scappaHtml(caso)}" data-nome="${scappaHtml(m.nome || '')}"${numero ? ` data-numero="${numero}"` : ''}${motivo ? ` title="${scappaHtml(motivo)}" data-tecnico="${scappaHtml(motivo)}"` : ''}>${SEGNO_ERRORE}</span>`;
  }
  return `<span class="segn-mini segn-mini-attesa" data-attesa="${scappaHtml(m.nome)}">…</span>`;
}

// Il segno «!» disegnato (cerchio e punto esclamativo), colore del testo
// d'attesa: lo dà il CSS di `.segn-mini-errore`.
const SEGNO_ERRORE = '<svg class="segn-mini-segno" viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 6.5v7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="17.2" r="1.4" fill="currentColor"/></svg>';

// Sopra l'elenco delle foto, una volta sola: la frase del caso e «Riprova»,
// che richiede solo le miniature che mancano. Con più casi diversi la frase è
// quella della prima miniatura che manca (le frasi sono per caso, C19). Se
// non manca più niente l'avviso sparisce.
export function avvisaFotoNonCaricate(contenitore, dove) {
  if (!contenitore || !contenitore.isConnected) return;
  let avviso = contenitore.previousElementSibling;
  if (!avviso || !avviso.classList.contains('segn-foto-avviso')) avviso = null;
  const mancanti = [...contenitore.querySelectorAll('.segn-mini-errore')];
  if (mancanti.length === 0) {
    if (avviso) avviso.remove();
    return;
  }
  const caso = mancanti[0].dataset.caso;
  if (avviso && avviso.dataset.caso === caso && avviso.dataset.mancanti === String(mancanti.length)) return;
  if (!avviso) {
    avviso = document.createElement('div');
    avviso.className = 'avviso avviso-attenzione segn-foto-avviso';
    avviso.setAttribute('role', 'alert');
    contenitore.before(avviso);
  }
  avviso.dataset.caso = caso;
  avviso.dataset.mancanti = String(mancanti.length);
  avviso.innerHTML = `<span>${scappaHtml(fraseFotoMancanti(caso, mancanti.length, contenitore.querySelectorAll('.segn-mini').length))}</span>
    ${DA_RIPROVARE_FOTO.includes(caso) ? '<button type="button" class="btn btn-secondario btn-piccolo segn-foto-riprova">Riprova</button>' : ''}`;
  const riprova = avviso.querySelector('.segn-foto-riprova');
  if (riprova) riprova.addEventListener('click', () => riprovaMiniature(contenitore, dove));
}

// «Riprova» solo dove riprovare può servire (regola 7 del Designer: con
// «chiedi a Francesco» o «avvisa Francesco», o una foto che non c'è più,
// nessun comando). Seconda revisione 0.62.0, D1.
const DA_RIPROVARE_FOTO = ['senza_rete', 'non_raggiungibile', 'lento', 'errore_server', 'errore_lettura_foto'];

// Designer, 09/12 11:20: se ne mancano solo alcune, la frase dice quante.
function fraseFotoMancanti(caso, mancanti, tutte) {
  if (caso === 'errore_server' && mancanti < tutte) {
    return mancanti === 1
      ? '1 foto non si è caricata per un errore del servizio. Riprova tra poco.'
      : `${mancanti} foto non si sono caricate per un errore del servizio. Riprova tra poco.`;
  }
  return FRASI_FOTO[caso] || FRASI_FOTO.caso_sconosciuto;
}

async function riprovaMiniature(contenitore, dove) {
  const mancanti = [...contenitore.querySelectorAll('.segn-mini-errore')];
  const avviso = contenitore.previousElementSibling;
  if (avviso && avviso.classList.contains('segn-foto-avviso')) avviso.remove();
  for (const c of mancanti) c.outerHTML = cellaMiniatura({ nome: c.dataset.nome });
  await aGruppi(mancanti.map(c => ({ nome: c.dataset.nome, numero: Number(c.dataset.numero) || null })), MINIATURE_INSIEME, async ({ nome, numero }) => {
    if (!contenitore.isConnected) return;
    const m = await miniaturaOErrore(dove, nome);
    const cella = [...contenitore.querySelectorAll('[data-attesa]')].find(c => c.dataset.attesa === nome);
    if (cella) cella.outerHTML = cellaMiniatura({ ...m, nome }, numero);
  });
  avvisaFotoNonCaricate(contenitore, dove);
}

// Una miniatura sola chiesta al server, o la cella del suo errore.
export async function miniaturaOErrore(dove, nome) {
  try {
    return await unaMiniatura(dove, nome);
  } catch (e) {
    // Il codice tecnico resta con la miniatura (title e console, C19).
    return { nome, errore: e.caso && FRASI_FOTO[e.caso] ? e.caso : 'risposta_illeggibile', motivo: e.tecnico || '' };
  }
}

// Il visore: la foto intera, a tutto schermo, con «Indietro» — e da una foto
// all'altra scorrendo (0.66.6). Si apre sopra la pagina e prende un passo della
// cronologia: il tasto indietro del telefono la chiude invece di uscire dalla
// pagina; scorrere fra le foto NON aggiunge passi, quindi un «indietro» chiude
// il visore a qualunque foto si sia arrivati.
//
// È l'unico visore di foto dell'app (Segnalazioni, Foto cantiere, e le foto non
// ancora partite di Segnalazioni, Bolle e Foto). Si scorre fra le foto dello
// STESSO elemento (la stessa segnalazione, la stessa bolla, lo stesso invio),
// col dito, con le frecce della tastiera e, da PC, con due frecce a schermo; la
// posizione si legge «3 di 7»; alla prima e all'ultima ci si ferma.
//
// Un elemento del visore è `{ dove, nome }` (una foto sul server, letta al
// momento) oppure `{ blob }` (una foto ancora sul telefono), con la sua
// `didascalia` se diversa da quella comune. Dalla 0.66.7 anche `{ carica }`: una
// funzione che dà il Blob da un altro servizio (la foto della bolla dal
// Magazzino) e, se non ci riesce, lancia un errore con la frase e il `caso`.
//
// `fascia(elemento, visore)` (29/12/2026, foto «Per la riunione») dà il nodo che sta sotto la
// foto, o `null`; con la fascia i pallini non ci sono. Riceve i comandi del visore: `ridisegna()`
// rifà la fascia, `togli(elemento)` lo leva (se è quello a video si passa alla foto dopo;
// finite le foto si chiude), `rimetti(elemento, posizione)` lo riporta, `avviso(nodo)` mette una
// riga sotto la barra. `alChiudi(finite)` si chiama una volta, comunque si chiuda.
let intera = null;

export function chiudiIntera() {
  if (!intera) return;
  intera.velo.remove();
  for (const scollega of intera.scollega) scollega();
  if (intera.url) URL.revokeObjectURL(intera.url);
  document.body.classList.remove('segn-intera-aperta');
  const { alChiudi, lista } = intera;
  intera = null;
  if (alChiudi) alChiudi(lista.length === 0);
}

// Le due frecce a schermo si disegnano sempre; il foglio le mostra solo da PC
// (1024 px, come `core/schermo.js`).
const FRECCE = `
  <button class="segn-intera-freccia segn-intera-prima" type="button" id="intera-prima" aria-label="Foto prima">‹</button>
  <button class="segn-intera-freccia segn-intera-dopo" type="button" id="intera-dopo" aria-label="Foto dopo">›</button>`;

export function apriVisore(elementi, indice = 0, didascalia = '', { fascia = null, alChiudi = null } = {}) {
  chiudiIntera();
  const lista = (Array.isArray(elementi) ? elementi : []).filter(Boolean);
  const piuDiUna = lista.length > 1;
  if (lista.length === 0) return;
  const velo = document.createElement('div');
  velo.className = 'segn-intera';
  velo.id = 'segn-intera';
  velo.setAttribute('role', 'dialog');
  velo.setAttribute('aria-modal', 'true');
  velo.innerHTML = `
    <div class="segn-intera-barra">
      <span class="segn-intera-titolo" id="intera-titolo"></span>
      <span class="segn-intera-posizione" id="intera-posizione" aria-live="polite"></span>
      <button class="segn-intera-chiudi" type="button" id="intera-chiudi" aria-label="Chiudi">&#10005;</button>
    </div>
    <div class="segn-intera-corpo" id="intera-corpo"><p class="segn-intera-esito" id="intera-esito">Foto in arrivo…</p></div>
    ${piuDiUna && !fascia ? `<div class="segn-intera-pallini" id="intera-pallini" aria-hidden="true">${lista.map(() => '<span class="segn-intera-pallino"></span>').join('')}</div>` : ''}
    ${piuDiUna ? FRECCE : ''}`;
  document.body.appendChild(velo);
  document.body.classList.add('segn-intera-aperta');
  const questa = { velo, url: null, scollega: [], lista, i: Math.min(Math.max(indice, 0), lista.length - 1), didascalia, giro: 0, alChiudi };
  intera = questa;
  history.pushState({ segnIntera: true }, '');
  const chiudi = () => {
    if (history.state && history.state.segnIntera) history.back(); else chiudiIntera();
  };
  velo.querySelector('#intera-chiudi').addEventListener('click', chiudi);

  const corpo = velo.querySelector('#intera-corpo');
  const prima = velo.querySelector('#intera-prima');
  const dopo = velo.querySelector('#intera-dopo');
  const visore = {
    aperto: () => intera === questa,
    corrente: () => questa.lista[questa.i],
    posizione: () => questa.i,
    ridisegna() {
      if (!fascia || intera !== questa) return;
      const nodo = fascia(questa.lista[questa.i], visore);
      const prima = velo.querySelector('.riu-fascia');
      if (prima) prima.remove();
      if (nodo) corpo.after(nodo);
    },
    togli(elemento) {
      const n = questa.lista.indexOf(elemento);
      if (n < 0) return;
      questa.lista.splice(n, 1);
      if (questa.lista.length === 0) { chiudi(); return; }
      if (n < questa.i) questa.i -= 1;
      if (n === questa.i && questa.i === questa.lista.length) questa.i -= 1;
      if (questa.lista[questa.i] === questa.mostrato) dicePosizione(); else mostra();
    },
    rimetti(elemento, posizione) {
      questa.i = Math.min(posizione, questa.lista.length);
      questa.lista.splice(questa.i, 0, elemento);
      mostra();
    },
    avviso(nodo) {
      const prima = velo.querySelector('.riu-fatto');
      if (prima) prima.remove();
      if (nodo) velo.querySelector('.segn-intera-barra').after(nodo);
    },
  };
  const dicePosizione = () => {
    velo.querySelector('#intera-posizione').textContent = questa.lista.length > 1 ? `${questa.i + 1} di ${questa.lista.length}` : '';
    velo.dataset.posizione = String(questa.i + 1);
    velo.dataset.totale = String(questa.lista.length);
    // I pallini di posizione (ritocco n. 66, 0.73.0): al telefono dicono a che foto sei; da PC ci sono le frecce.
    velo.querySelectorAll('.segn-intera-pallino').forEach((p, n) => p.classList.toggle('segn-intera-pallino-attivo', n === questa.i));
    if (prima) { prima.disabled = questa.i === 0; dopo.disabled = questa.i === questa.lista.length - 1; }
  };
  const mostra = async () => {
    const giro = ++questa.giro;
    const el = questa.lista[questa.i];
    const testo = el.didascalia || questa.didascalia;
    questa.mostrato = el;
    velo.querySelector('#intera-titolo').textContent = testo;
    dicePosizione();
    visore.ridisegna();
    if (questa.url) { URL.revokeObjectURL(questa.url); questa.url = null; }
    corpo.innerHTML = '<p class="segn-intera-esito" id="intera-esito">Foto in arrivo…</p>';
    const esito = corpo.querySelector('#intera-esito');
    const dice = (frase, caso) => {
      esito.textContent = frase;
      esito.className = 'avviso avviso-attenzione segn-intera-esito';
      esito.dataset.caso = caso;
    };
    let blob = el.blob || null;
    if (!blob) {
      try {
        blob = typeof el.carica === 'function' ? await el.carica() : await fotoIntera(el.dove, el.nome);
      } catch (e) {
        if (intera === questa && giro === questa.giro) dice(e.message, e.caso || '');
        return;
      }
    }
    if (intera !== questa || giro !== questa.giro) return;
    questa.url = URL.createObjectURL(blob);
    const img = new Image();
    img.alt = testo;
    img.className = 'segn-intera-foto';
    img.onload = () => { if (intera === questa && giro === questa.giro) esito.replaceWith(img); };
    img.onerror = () => { if (intera === questa && giro === questa.giro) dice(FRASI_FOTO.non_mostrabile, 'non_mostrabile'); };
    img.src = questa.url;
  };
  // Ai capi ci si ferma: niente giro dall'inizio.
  const vai = verso => {
    const nuova = questa.i + verso;
    if (nuova < 0 || nuova >= questa.lista.length || nuova === questa.i) return;
    questa.i = nuova;
    mostra();
  };
  if (piuDiUna) {
    prima.addEventListener('click', () => vai(-1));
    dopo.addEventListener('click', () => vai(1));
    questa.scollega.push(collegaGesto(velo, vai), collegaTasti(vai, () => intera === questa));
  }
  mostra();
}

window.addEventListener('popstate', chiudiIntera);
window.addEventListener('hashchange', chiudiIntera);

// --- Dove, in parole ------------------------------------------------------------------

// «Piano primo» → «primo piano», «Piano terra» → «piano terra», «Primo piano
// interrato» → «primo piano interrato»: il piano come si dice, dall'anagrafica.
export function pianoAParole(etichetta) {
  const testo = String(etichetta || '').trim();
  const ordinale = /^Piano (\S+)$/.exec(testo);
  if (ordinale && ordinale[1].toLowerCase() !== 'terra') return `${ordinale[1].toLowerCase()} piano`;
  return testo.charAt(0).toLowerCase() + testo.slice(1);
}

// «3B · terzo piano», «piano terra»: l'alloggio e il piano di una foto. Dove l'anagrafica non
// basta (una palazzina, un prospetto, «Tutti») si scrive come nelle ultime foto.
export function postoFoto(r, commessa) {
  const alloggio = r.unita && unitaDi(commessa).find(u => u.codice === r.unita);
  if (alloggio && alloggio.etichettaPiano && !r.prospetto) {
    return [r.scala ? etichettaScala(r.scala) : '', alloggio.codice, pianoAParole(alloggio.etichettaPiano)].filter(Boolean).join(' · ');
  }
  const piano = r.piano && !r.unita && !r.prospetto && !r.scala && pianiDi(commessa).find(p => p.codice === r.piano);
  return piano ? pianoAParole(piano.etichetta) : livelloFoto(r, commessa);
}

// --- Le righe delle «Ultime foto del cantiere» -------------------------------------

// Le date dal server sono 14 cifre AAAAMMGGHHMMSS. A video «GG/MM/AAAA alle HH:MM».
function dataLeggibile(cifre) {
  const t = String(cifre || '');
  if (!/^\d{12,14}$/.test(t)) return '';
  return `${t.slice(6, 8)}/${t.slice(4, 6)}/${t.slice(0, 4)} alle ${t.slice(8, 10)}:${t.slice(10, 12)}`;
}

function oraLeggibile(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} alle ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// Il livello di una foto come lo scrive la raccolta: palazzina, piano,
// alloggio, prospetto. «Tutti» si legge con l'etichetta del suo livello
// («Tutti i piani»), un piano con la sua etichetta dell'anagrafica quando c'è.
export function livelloFoto(r, commessa) {
  const tuttiVoce = codiceTutti();
  const t = tutti() || {};
  const pezzo = (valore, etichettaTutti, prefisso) => {
    if (!valore) return '';
    if (tuttiVoce && valore === tuttiVoce) return t[etichettaTutti] || valore;
    return `${prefisso} ${valore}`;
  };
  // Un piano dell'anagrafica ha già la sua etichetta («Piano primo»); un codice
  // che l'anagrafica non conosce si mostra così com'è, col suo nome davanti.
  const pianoNoto = r.piano && r.piano !== tuttiVoce ? pianiDi(commessa).find(p => p.codice === r.piano) : null;
  return [
    r.scala ? etichettaScala(r.scala) : '',
    pianoNoto ? pianoNoto.etichetta : pezzo(r.piano, 'etichettaPiano', 'piano'),
    pezzo(r.unita, 'etichettaUnita', 'alloggio'),
    pezzo(r.prospetto, 'etichettaProspetto', 'prospetto'),
  ].filter(Boolean).join(' · ');
}

export function quandoFoto(r) {
  const scatto = dataLeggibile(String(r.dataScatto || '').replace(/\D/g, '').slice(0, 14));
  if (scatto) return scatto;
  const t = Date.parse(r.arrivatoIl || '');
  return Number.isFinite(t) ? oraLeggibile(t) : '';
}

export function rigaFotoCantiere(r, commessa) {
  const video = r.genere === 'video';
  const livello = livelloFoto(r, commessa);
  return `
    <li class="segn-foto-riga" data-id="${scappaHtml(r.idClient)}">
      ${video
    ? '<span class="segn-mini segn-mini-video" aria-label="Video">🎬</span>'
    : `<span class="segn-mini segn-mini-attesa" data-attesa="${scappaHtml(r.idClient)}">…</span>`}
      <span class="segn-foto-info">
        <span class="segn-dove">${scappaHtml(etichettaFaseOLotto(r.fase) || r.fase || 'Fase non indicata')}${video ? ' · video' : ''}</span>
        ${livello ? `<span class="segn-meta">${scappaHtml(livello)}</span>` : ''}
        <span class="segn-meta tenue">${scappaHtml(r.operatore || '')}${quandoFoto(r) ? ` · ${quandoFoto(r)}` : ''}</span>
      </span>
    </li>`;
}

export function didascaliaFoto(r, commessa) {
  return r ? `${etichettaFaseOLotto(r.fase) || r.fase} · ${r.operatore || ''} · ${quandoFoto(r)}` : commessa;
}
