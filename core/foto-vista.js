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
import {
  pianiDi, etichettaScala, codiceTutti, tutti, etichettaFaseOLotto,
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
    // Il motivo tecnico, quando il server lo dà, nel title e in console, non a
    // video (C19, Francesco 09/12/2026; core/tecnico.js).
    const motivo = m.motivo ? String(m.motivo).slice(0, 60) : '';
    const frase = nascondiTecnico(FRASI_FOTO[caso], motivo);
    return `<span class="segn-mini segn-mini-errore" data-caso="${scappaHtml(caso)}"${motivo ? ` title="${scappaHtml(motivo)}" data-tecnico="${scappaHtml(motivo)}"` : ''}>${scappaHtml(frase)}</span>`;
  }
  return `<span class="segn-mini segn-mini-attesa" data-attesa="${scappaHtml(m.nome)}">…</span>`;
}

// Una miniatura sola chiesta al server, o la cella del suo errore.
export async function miniaturaOErrore(dove, nome) {
  try {
    return await unaMiniatura(dove, nome);
  } catch (e) {
    return { nome, errore: e.caso && FRASI_FOTO[e.caso] ? e.caso : 'risposta_illeggibile' };
  }
}

// La foto intera, a tutto schermo, con «Indietro». Si apre sopra la pagina e
// prende un passo della cronologia: il tasto indietro del telefono la chiude
// invece di uscire dalla pagina.
let intera = null;

export function chiudiIntera() {
  if (!intera) return;
  intera.velo.remove();
  if (intera.url) URL.revokeObjectURL(intera.url);
  document.body.classList.remove('segn-intera-aperta');
  intera = null;
}

export async function apriIntera(dove, nome, didascalia) {
  chiudiIntera();
  const velo = document.createElement('div');
  velo.className = 'segn-intera';
  velo.id = 'segn-intera';
  velo.setAttribute('role', 'dialog');
  velo.setAttribute('aria-modal', 'true');
  velo.innerHTML = `
    <div class="segn-intera-barra">
      <button class="btn btn-primario" type="button" id="intera-indietro">Indietro</button>
      <span class="segn-intera-titolo">${scappaHtml(didascalia)}</span>
    </div>
    <div class="segn-intera-corpo"><p class="segn-intera-esito" id="intera-esito">Foto in arrivo dal server…</p></div>`;
  document.body.appendChild(velo);
  document.body.classList.add('segn-intera-aperta');
  const questa = { velo, url: null };
  intera = questa;
  history.pushState({ segnIntera: true }, '');
  velo.querySelector('#intera-indietro').addEventListener('click', () => {
    if (history.state && history.state.segnIntera) history.back(); else chiudiIntera();
  });
  const esito = velo.querySelector('#intera-esito');
  const dice = (testo, caso) => {
    esito.textContent = testo;
    esito.className = 'avviso avviso-attenzione segn-intera-esito';
    esito.dataset.caso = caso;
  };
  let blob;
  try {
    blob = await fotoIntera(dove, nome);
  } catch (e) {
    if (intera === questa) dice(e.message, e.caso || '');
    return;
  }
  if (intera !== questa) return;
  questa.url = URL.createObjectURL(blob);
  const img = new Image();
  img.alt = didascalia;
  img.className = 'segn-intera-foto';
  img.onload = () => { if (intera === questa) esito.replaceWith(img); };
  img.onerror = () => { if (intera === questa) dice(FRASI_FOTO.non_mostrabile, 'non_mostrabile'); };
  img.src = questa.url;
}

window.addEventListener('popstate', chiudiIntera);
window.addEventListener('hashchange', chiudiIntera);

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
