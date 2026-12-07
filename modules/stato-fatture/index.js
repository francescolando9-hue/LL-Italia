// Modulo Stato fatture (dalla 0.50.0, specifica 0.50.0).
//
// Chi legge: i telefoni che Francesco abilita, uno per uno, inquadrando il
// loro QR. Il telefono è la chiave (core/chiave-telefono.js): niente account,
// niente password, e chi legge è deciso in un posto solo, la tabella dei
// telefoni abilitati sul server.
//
// Cosa si vede (§1 e chiarimenti dello sviluppo confermati il 03/12/2026):
//   - chi non è abilitato non vede niente in home; dalla 0.56.0 nelle
//     impostazioni ha la voce «Stato fatture» con «Chiedi l'accesso» (Francesco,
//     07/12/2026, «Voce in Impostazioni»: l'app configurata coi 3 moduli non
//     dava modo di chiederlo), tranne il dispositivo della «Riunione»;
//   - la richiesta parte dal link diretto `…/#/stato-fatture`, che Francesco
//     manda ai sei lettori: apre «chiedi l'accesso», col nome scelto dagli
//     operatori più «Segreteria» e «Contabilità», e poi il QR con «Fai
//     inquadrare a Francesco». Il link non passa dal benvenuto;
//   - abilitato, il modulo compare in home: ricerca per cantiere, fornitore
//     (almeno 3 lettere) e stato; 50 righe alla volta, con «Altre»;
//   - Francesco, amministratore, ha «Telefoni abilitati» nelle impostazioni.
//
// Niente copie (§4): i risultati vivono solo in questa vista; senza rete il
// modulo dice «Serve la connessione», e niente di più.
import { CANTIERI } from '../../core/cantieri.js';
import { PERSONE, RIUNIONE } from '../../core/operatori.js';
import { scappaHtml, impostazioniApp } from '../../core/impostazioni.js';
import { naviga } from '../../core/router.js';
import { chiaveTelefono } from '../../core/chiave-telefono.js';
import { ALFABETO_CODICE, CODICE_VALIDO } from './firma.js';
import { daPc } from '../../core/schermo.js';
import { vistaRicercaPc } from './da-pc.js';
import {
  chiama, aggiornaStato, statoLocale, salvaStatoLocale, fraseDi, disponibile, FRASI,
} from './servizio.js';

const ROTTA = '#/stato-fatture';
const PREFISSO_QR = 'LLISF1';
// Solo qui, nella pagina «chiedi l'accesso», ai nomi degli operatori si
// aggiungono i due uffici che lavorano dal PC (chiarimento del 03/12/2026).
// Foto, Bolle e Segnalazioni non cambiano. Dalla 0.55.0 le PERSONE e non tutto
// l'elenco: «Riunione» non è una persona e non chiede lo Stato fatture.
export const NOMI_RICHIESTA = [...PERSONE, 'Segreteria', 'Contabilità'];
const RICONTROLLO_MS = 5 * 60 * 1000;

function assicuraStile() {
  if (!document.getElementById('stile-stato-fatture')) {
    const collegamento = document.createElement('link');
    collegamento.id = 'stile-stato-fatture';
    collegamento.rel = 'stylesheet';
    collegamento.href = './modules/stato-fatture/stato-fatture.css';
    document.head.appendChild(collegamento);
  }
}

// --- Piccoli aiuti --------------------------------------------------------------
const dataIt = iso => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const oraIt = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
// Col punto delle migliaia anche a quattro cifre: `4.180,50 €`, `-1.234,00 €`
// (Francesco, 04/12/2026). In italiano il browser non raggruppa da solo le
// cifre a quattro posti: serve `useGrouping: 'always'`.
const FORMATO_EURO = new Intl.NumberFormat('it-IT', {
  style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always',
});
export const euro = n => (typeof n === 'number' && Number.isFinite(n) ? FORMATO_EURO.format(n) : '—');
// Stati delle fatture dalla 0.52.0 (capitolo «App di cantiere», *Stati delle
// fatture*, 05/12/2026): parola, segno e colore. I colori li ha decisi Francesco
// («Verde pagata, rossa scaduta, giallo da pagare»), il grigio di «Autorizzata»
// e i segni il Designer. «Autorizzata, non ancora pagata» è la parola di prima:
// resta riconosciuta finché il giro la scrive ancora. «Scaduta, autorizzata» è
// il quinto stato (Francesco, 05/12/2026: «un quinto stato, tanto non capiterà
// praticamente mai»): rosso come «Scaduta», col segno ◭ (ritorno del Designer
// del 05/12/2026 18:20: triangolo = scaduta, metà piena = autorizzata).
const STATI_FATTURA = {
  Pagata: { classe: 'sf-stato-pagata', segno: 'spunta' },
  'Autorizzata, ancora da pagare': { classe: 'sf-stato-autorizzata', segno: 'mezzo' },
  'Autorizzata, non ancora pagata': { classe: 'sf-stato-autorizzata', segno: 'mezzo' },
  'Da pagare': { classe: 'sf-stato-da-pagare', segno: 'cerchio' },
  Scaduta: { classe: 'sf-stato-scaduta', segno: 'triangolo' },
  'Scaduta, autorizzata': { classe: 'sf-stato-scaduta-autorizzata', segno: 'triangoloMezzo' },
  'Chiedere a Contabilità': { classe: 'sf-stato-chiedere', segno: '' },
};
const classeStato = stato => (STATI_FATTURA[stato] || {}).classe || 'sf-stato-altro';
// Il segno è un disegno nel colore dello stato (`currentColor`, dato dal foglio
// di stile), mai un'emoji né un carattere: al telefono ⚠ diventerebbe un'emoji.
const DISEGNI = {
  spunta: '<path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  mezzo: '<circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7 1.5a5.5 5.5 0 0 0 0 11z" fill="currentColor"/>',
  cerchio: '<circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="1.75"/>',
  triangolo: '<path d="M7 1.2l6.2 11.3H.8z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M7 5.2v3.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="7" cy="10.7" r="0.95" fill="currentColor"/>',
  // ◭: lo stesso triangolo di ⚠, la metà sinistra piena, senza punto esclamativo.
  triangoloMezzo: '<path d="M7 1.2V12.5H.8z" fill="currentColor"/><path d="M7 1.2l6.2 11.3H.8z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
};
const segnoStato = stato => {
  const nome = (STATI_FATTURA[stato] || {}).segno;
  return nome ? `<svg class="sf-segno" data-segno="${nome}" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" focusable="false">${DISEGNI[nome]}</svg>` : '';
};
// Il collegamento alla copia leggibile l'ha già ripulito la funzione; qui si
// ricontrolla lo stesso (`http:`/`https:` soltanto), perché finisce in un `href`.
const copiaApribile = v => {
  try {
    const u = new URL(String(v || ''));
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
  } catch {
    return '';
  }
};

// La riga sotto il conteggio (dalla 0.56.0) dipende da dove stanno le copie
// delle righe mostrate (Francesco, 07/12/2026: «Dipende dal link»). Le copie
// passano dal server dell'ufficio (http, raggiungibile solo dalla sua rete) alla
// raccolta SharePoint `CopieLeggibiliFatture` (https, account aziendale) col giro
// delle Fatture del 07/12: finché anche una sola riga porta al server
// dell'ufficio resta la frase di prima; se tutte portano a SharePoint, la nuova;
// senza nessuna copia, niente riga.
export const FRASE_UFFICIO = 'Le fatture si aprono solo dalla rete dell\'ufficio.';
export const FRASE_ACCOUNT = 'Le fatture si aprono con l\'account aziendale.';
export function fraseApertura(righe) {
  let sharePoint = false;
  for (const r of righe || []) {
    const copia = copiaApribile(r && r.fattura);
    if (!copia) continue;
    const u = new URL(copia);
    if (u.protocol === 'https:' && /(^|\.)sharepoint\.com$/i.test(u.hostname)) sharePoint = true;
    else return FRASE_UFFICIO;
  }
  return sharePoint ? FRASE_ACCOUNT : '';
}
const scriviFraseApertura = (el, righe) => {
  const p = el.querySelector('#sf-solo-ufficio');
  if (!p) return;
  const frase = fraseApertura(righe);
  p.textContent = frase;
  p.classList.toggle('nascosto', !frase);
};

function avviso(el, testo, tipo = 'errore') {
  el.innerHTML = testo ? `<p class="avviso avviso-${tipo}">${scappaHtml(testo)}</p>` : '';
}

// --- Vista principale: decide fra richiesta e ricerca -----------------------------
async function vista(el) {
  assicuraStile();
  const manca = disponibile();
  if (manca) {
    el.innerHTML = `<section class="scheda"><h2>Stato fatture</h2><p class="avviso avviso-attenzione" id="sf-frase">${scappaHtml(FRASI[manca])}</p></section>`;
    return;
  }
  const locale = statoLocale();
  // Mai chiesto da qui: la pagina della richiesta, senza rete né chiave.
  if (!locale || !locale.chiesto) {
    vistaRichiesta(el, {});
    return;
  }
  el.innerHTML = '<section class="scheda"><h2>Stato fatture</h2><p class="tenue" id="sf-frase">Controllo l\'accesso&hellip;</p></section>';
  let s;
  try {
    s = await aggiornaStato();
  } catch (e) {
    if (e.caso === 'telefono_sconosciuto' || e.caso === 'firma_non_valida') {
      vistaRichiesta(el, { frase: fraseDi(e) });
      return;
    }
    // Solo la frase (specifica §5: «Serve la connessione.», niente di più).
    el.innerHTML = `<section class="scheda"><h2>Stato fatture</h2><p class="avviso avviso-${e.caso === 'rete' ? 'attenzione' : 'errore'}" id="sf-frase">${scappaHtml(fraseDi(e))}</p></section>`;
    return;
  }
  if (s.abilitato) {
    vistaRicerca(el, s.risposta);
    return;
  }
  const r = s.risposta;
  vistaRichiesta(el, {
    codice: r.partizione === 'in-attesa' ? r.codice : '',
    frase: r.partizione === 'revocati' ? 'L\'accesso di questo telefono è stato revocato. Se serve di nuovo, chiedilo qui sotto.' : '',
  });
}

// --- Chiedi l'accesso --------------------------------------------------------------
function vistaRichiesta(el, { codice = '', frase = '' }) {
  assicuraStile();
  // Nessun nome preselezionato, nemmeno l'autore del telefono (osservazione 10
  // del Designer): chi chiede sceglie, e «Chiedi l'accesso» resta fermo finché
  // non ha scelto.
  const opzioni = `<option value="" selected disabled>Scegli il tuo nome</option>${
    NOMI_RICHIESTA.map(n => `<option value="${scappaHtml(n)}">${scappaHtml(n)}</option>`).join('')}`;
  el.innerHTML = `
    <section class="scheda" id="sf-richiesta">
      <h2>Stato fatture: chiedi l'accesso</h2>
      <div id="sf-esito">${frase ? `<p class="avviso avviso-attenzione">${scappaHtml(frase)}</p>` : ''}</div>
      <p class="tenue">Lo stato delle fatture si legge solo dai telefoni che Francesco abilita. Questo telefono crea una sua chiave, che non esce dal telefono, e mostra un codice QR da far inquadrare a Francesco.</p>
      <div class="campo">
        <label for="sf-nome">Il tuo nome</label>
        <select id="sf-nome" required>${opzioni}</select>
      </div>
      <button class="btn btn-primario" id="sf-chiedi" type="button" disabled>Chiedi l'accesso</button>
    </section>
    <section class="scheda nascosto" id="sf-qr-scheda">
      <h2>Fai inquadrare a Francesco</h2>
      <div id="sf-qr" class="qr-configurazione sf-qr" role="img" aria-label="Codice QR della richiesta"></div>
      <p class="sf-codice">Codice <strong id="sf-codice"></strong></p>
      <p class="tenue">Il codice QR contiene solo l'impronta di questo telefono e il codice della richiesta. Quando Francesco ti ha abilitato, tocca qui sotto.</p>
      <button class="btn btn-secondario" id="sf-controlla" type="button">Controlla se sei abilitato</button>
    </section>`;
  const esito = el.querySelector('#sf-esito');
  const mostraQr = async c => {
    const chiave = await chiaveTelefono();
    el.querySelector('#sf-qr-scheda').classList.remove('nascosto');
    el.querySelector('#sf-codice').textContent = c;
    const contenitore = el.querySelector('#sf-qr');
    contenitore.dataset.contenuto = `${PREFISSO_QR}:${chiave.impronta}:${c}`;
    try {
      const { default: qrcode } = await import('../../core/vendor/qrcode.mjs');
      const q = qrcode(0, 'M');
      q.addData(contenitore.dataset.contenuto);
      q.make();
      contenitore.innerHTML = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
    } catch {
      contenitore.innerHTML = '<p class="avviso avviso-errore">Codice QR non disegnabile qui: fai leggere a Francesco il codice qui sotto.</p>';
    }
  };
  if (codice) {
    el.querySelector('#sf-chiedi').textContent = 'Chiedi di nuovo';
    mostraQr(codice);
  }
  const chiedi = el.querySelector('#sf-chiedi');
  const menuNome = el.querySelector('#sf-nome');
  menuNome.addEventListener('change', () => { chiedi.disabled = !NOMI_RICHIESTA.includes(menuNome.value); });
  chiedi.addEventListener('click', async () => {
    const nomeScelto = el.querySelector('#sf-nome').value;
    if (!NOMI_RICHIESTA.includes(nomeScelto)) {
      avviso(esito, 'Scegli il tuo nome: è quello che Francesco vede quando ti abilita.', 'attenzione');
      return;
    }
    chiedi.disabled = true;
    avviso(esito, '');
    try {
      const { idDispositivo } = await import('../../core/dispositivo.js');
      const r = await chiama('chiedi', { nome: nomeScelto, idDispositivo: await idDispositivo() });
      salvaStatoLocale({ chiesto: true, abilitato: r.esito === 'gia_abilitato', amministratore: Boolean(r.amministratore) });
      if (r.esito === 'gia_abilitato') {
        naviga(ROTTA, true);
        return;
      }
      chiedi.textContent = 'Chiedi di nuovo';
      await mostraQr(r.codice);
      el.querySelector('#sf-qr-scheda').scrollIntoView({ block: 'start' });
    } catch (e) {
      avviso(esito, fraseDi(e), e.caso === 'rete' ? 'attenzione' : 'errore');
    } finally {
      chiedi.disabled = false;
    }
  });
  el.querySelector('#sf-controlla').addEventListener('click', async () => {
    try {
      const s = await aggiornaStato();
      if (s.abilitato) {
        vistaRicerca(el, s.risposta);
        return;
      }
      avviso(esito, 'Non ancora abilitato: fai inquadrare il codice a Francesco.', 'attenzione');
    } catch (e) {
      avviso(esito, fraseDi(e), e.caso === 'rete' ? 'attenzione' : 'errore');
    }
    esito.scrollIntoView({ block: 'center' });
  });
}

// --- Ricerca -------------------------------------------------------------------------
// Dalla 0.51.0 (capitolo «App di cantiere», «Stato fatture, risultati (B)»):
// due stati. La RICERCA è il modulo coi tre campi e un solo pieno, «Cerca». I
// RISULTATI hanno in testa la ricerca fatta, scritta come etichette — il
// cantiere, lo stato e, se scelto, il fornitore —, ognuna toccabile da sola: il
// tocco riporta alla ricerca con quel campo già aperto (Francesco, 04/12/2026).
// «Cambia» non c'è più. La nota sull'aggiornamento dei dati sta in fondo.
function vistaRicerca(el, info, { filtri: iniziali = null, apri = '' } = {}) {
  assicuraStile();
  // Da PC (dalla 0.54.0): ricerca e tabella nella stessa pagina (da-pc.js).
  if (daPc()) {
    vistaRicercaPc(el, info, {
      CANTIERI, FRASI, scappaHtml, chiama, fraseDi, salvaStatoLocale, avviso, dataIt, euro, classeStato, segnoStato, copiaApribile, scriviFraseApertura,
    }, { filtri: iniziali });
    return;
  }
  const stati = Array.isArray(info && info.stati) ? info.stati : [];
  let filtri = iniziali;
  let mostrate = 0;
  let viste = [];

  const etichettaCantiere = codice => {
    const c = CANTIERI.find(x => x.codice === codice);
    return c ? c.etichetta : codice;
  };

  // --- Lo stato «ricerca»
  function disegnaRicerca(daAprire = '') {
    el.innerHTML = `
      <section class="scheda" id="sf-ricerca">
        <h2>Stato fatture</h2>
        <form id="sf-modulo">
          <div class="campo">
            <label for="sf-cantiere">Cantiere</label>
            <select id="sf-cantiere"><option value="">Tutti i cantieri</option>${CANTIERI.map(c => `<option value="${scappaHtml(c.codice)}">${scappaHtml(c.etichetta)}</option>`).join('')}</select>
          </div>
          <div class="campo">
            <label for="sf-stato">Stato</label>
            <select id="sf-stato"><option value="">Tutti gli stati</option>${stati.map(s => `<option value="${scappaHtml(s)}">${scappaHtml(s)}</option>`).join('')}</select>
          </div>
          <div class="campo">
            <label for="sf-fornitore">Fornitore</label>
            <input id="sf-fornitore" type="search" autocomplete="off" placeholder="Le prime lettere, almeno 3">
          </div>
          <p class="tenue">Una fattura su più cantieri si trova sotto il cantiere principale.</p>
          <button class="btn btn-primario" id="sf-cerca" type="submit">Cerca</button>
        </form>
        <div id="sf-esito"></div>
      </section>`;
    if (filtri) {
      el.querySelector('#sf-cantiere').value = filtri.cantiere || '';
      el.querySelector('#sf-stato').value = filtri.stato || '';
      el.querySelector('#sf-fornitore').value = filtri.fornitore || '';
    }
    el.querySelector('#sf-modulo').addEventListener('submit', evento => {
      evento.preventDefault();
      const esito = el.querySelector('#sf-esito');
      const cantiere = el.querySelector('#sf-cantiere').value;
      const stato = el.querySelector('#sf-stato').value;
      const fornitore = el.querySelector('#sf-fornitore').value.trim();
      if (fornitore && fornitore.length < 3) {
        avviso(esito, FRASI.fornitore_corto, 'attenzione');
        return;
      }
      if (!cantiere && !stato && !fornitore) {
        avviso(esito, FRASI.filtro_mancante, 'attenzione');
        return;
      }
      filtri = { ...(cantiere ? { cantiere } : {}), ...(stato ? { stato } : {}), ...(fornitore ? { fornitore } : {}) };
      carica('');
    });
    const campo = daAprire ? el.querySelector(`#sf-${daAprire}`) : null;
    if (campo) {
      campo.focus();
      // Un menu si apre da solo dove il browser lo consente; altrove resta col
      // campo evidenziato e basta un tocco.
      if (campo.tagName === 'SELECT' && typeof campo.showPicker === 'function') {
        try { campo.showPicker(); } catch { /* serve un gesto dell'utente: già perso */ }
      }
    }
  }

  // --- Lo stato «risultati»
  const disegnaRighe = righe => righe.map(r => `
    <article class="sf-riga">
      <div class="sf-riga-testa"><strong class="sf-fornitore">${scappaHtml(r.fornitore)}</strong><span class="sf-totale">${euro(r.totale)}</span></div>
      <div class="sf-riga-sotto">n. ${scappaHtml(r.numero)}${r.data ? ` del ${dataIt(r.data)}` : ''} · ${scappaHtml(r.commesse || r.commessa || 'senza cantiere')}</div>
      <div class="sf-riga-sotto"><span class="sf-stato ${classeStato(r.stato)}">${segnoStato(r.stato)}${scappaHtml(r.stato)}</span>${r.pagataIl ? ` pagata il ${dataIt(r.pagataIl)}` : ''}</div>
      ${copiaApribile(r.fattura) ? `<a class="btn btn-secondario btn-piccolo sf-apri" href="${scappaHtml(copiaApribile(r.fattura))}" target="_blank" rel="noopener noreferrer">Apri la fattura</a>` : ''}
    </article>`).join('');

  const fasciaRicerca = () => {
    const voci = [
      { campo: 'cantiere', testo: filtri.cantiere ? etichettaCantiere(filtri.cantiere) : 'Tutti i cantieri' },
      { campo: 'stato', testo: filtri.stato || 'Tutti gli stati' },
      ...(filtri.fornitore ? [{ campo: 'fornitore', testo: `Fornitore: ${filtri.fornitore}` }] : []),
    ];
    return voci.map(v => `
      <button class="sf-etichetta" type="button" data-campo="${v.campo}">
        <span class="sf-etichetta-testo">${scappaHtml(v.testo)}</span><span aria-hidden="true">&#9662;</span>
      </button>`).join('');
  };

  function disegnaRisultati(r) {
    mostrate = 0;
    el.innerHTML = `
      <div id="sf-risultati" aria-live="polite">
        <section class="scheda sf-fascia" id="sf-fascia">
          <div class="sf-etichette">${fasciaRicerca()}</div>
          <p id="sf-conta" class="sf-conta"></p>
          <p id="sf-solo-ufficio" class="sf-solo-ufficio nascosto"></p>
        </section>
        <div id="sf-elenco"></div>
        <div id="sf-esito"></div>
        <div id="sf-coda"></div>
        <section class="scheda sf-testata-risultati">
          <p class="tenue" id="sf-aggiornata">${r.aggiornata ? `Lista aggiornata il ${scappaHtml(r.aggiornata)}` : 'Data dell\'aggiornamento non indicata dalla lista'}</p>
          ${r.nota ? `<p class="tenue" id="sf-nota">${scappaHtml(r.nota)}</p>` : ''}
        </section>
      </div>`;
    for (const b of el.querySelectorAll('.sf-etichetta')) {
      b.addEventListener('click', () => disegnaRicerca(b.dataset.campo));
    }
  }

  async function carica(continua) {
    const esito = el.querySelector('#sf-esito');
    const pulsante = continua ? el.querySelector('#sf-altre') : el.querySelector('#sf-cerca');
    // `el` è lo spazio condiviso del router: se mentre la risposta arriva sei
    // andato in un'altra pagina, quel che arriva non si disegna lì sopra.
    const pagina = el.querySelector('#sf-ricerca, #sf-risultati');
    const ancora = () => Boolean(pagina) && el.contains(pagina);
    if (pulsante) pulsante.disabled = true;
    avviso(esito, '');
    try {
      const r = await chiama('cerca', { ...filtri, ...(continua ? { continua } : {}) });
      if (!ancora()) return;
      if (!continua) disegnaRisultati(r);
      mostrate += r.righe.length;
      viste = continua ? [...viste, ...r.righe] : [...r.righe];
      scriviFraseApertura(el, viste);
      el.querySelector('#sf-elenco').insertAdjacentHTML('beforeend', disegnaRighe(r.righe));
      el.querySelector('#sf-conta').textContent = mostrate === 0 ? 'Nessuna fattura con questi filtri.'
        : `${mostrate} ${mostrate === 1 ? 'fattura' : 'fatture'}${r.continua ? ', ce ne sono altre' : ''}`;
      el.querySelector('#sf-coda').innerHTML = r.continua
        ? '<button class="btn btn-secondario" id="sf-altre" type="button">Altre</button>' : '';
      const altre = el.querySelector('#sf-altre');
      if (altre) altre.addEventListener('click', () => carica(r.continua));
      if (!continua) el.querySelector('#sf-risultati').scrollIntoView({ block: 'start' });
    } catch (e) {
      // Una ricerca nuova non riuscita resta sul modulo, con la frase del caso.
      // Su «Altre» le righe già mostrate restano, perché sono di quei filtri.
      if (['non_abilitato', 'telefono_sconosciuto'].includes(e.caso)) {
        salvaStatoLocale({ abilitato: false, amministratore: false });
      }
      if (!ancora()) return;
      const dove = el.querySelector('#sf-esito');
      avviso(dove, fraseDi(e), e.caso === 'rete' ? 'attenzione' : 'errore');
      dove.scrollIntoView({ block: 'center' });
    } finally {
      if (pulsante && pulsante.isConnected) pulsante.disabled = false;
    }
  }

  disegnaRicerca(apri);
}

// --- Telefoni abilitati (solo Francesco) ------------------------------------------------
async function vistaTelefoni(el) {
  assicuraStile();
  el.innerHTML = `
    <section class="scheda" id="sf-telefoni">
      <h2>Telefoni abilitati allo Stato fatture</h2>
      <button class="btn btn-primario" id="sf-inquadra" type="button">Inquadra un telefono</button>
      <div id="sf-lettore" class="nascosto">
        <video id="sf-video" class="sf-video" playsinline muted></video>
        <button class="btn btn-secondario" id="sf-chiudi-lettore" type="button">Chiudi la fotocamera</button>
      </div>
      <div id="sf-trovato"></div>
      <div id="sf-esito"></div>
      <button class="btn btn-secondario" id="sf-aggiorna" type="button">Aggiorna l'elenco</button>
    </section>
    <section class="scheda" id="sf-in-attesa"><h2>In attesa</h2><p class="tenue">Lettura&hellip;</p></section>
    <section class="scheda" id="sf-abilitati"><h2>Abilitati</h2><p class="tenue">Lettura&hellip;</p></section>
    <details class="scheda" id="sf-revocati"><summary>Revocati</summary><div></div></details>
    <a class="btn btn-secondario" href="#/impostazioni">Torna alle impostazioni</a>`;
  const esito = el.querySelector('#sf-esito');
  let elenco = null;

  async function abilita(telefono, codice, pulsante) {
    pulsante.disabled = true;
    try {
      const r = await chiama('abilita', { telefono, codice });
      avviso(esito, `${r.nome || 'Telefono'} abilitato.`, 'info');
      el.querySelector('#sf-trovato').innerHTML = '';
      await ricarica();
    } catch (e) {
      avviso(esito, fraseDi(e));
      pulsante.disabled = false;
    }
  }

  async function revoca(telefono, pulsante) {
    // Due tocchi: il primo chiede conferma, il secondo revoca.
    if (pulsante.dataset.conferma !== 'si') {
      pulsante.dataset.conferma = 'si';
      pulsante.textContent = 'Conferma la revoca';
      pulsante.classList.add('sf-conferma');
      return;
    }
    pulsante.disabled = true;
    try {
      const r = await chiama('revoca', { telefono });
      avviso(esito, `${r.nome || 'Telefono'}: accesso revocato.`, 'info');
      await ricarica();
    } catch (e) {
      avviso(esito, fraseDi(e));
      pulsante.disabled = false;
    }
  }

  function disegna() {
    const attesa = el.querySelector('#sf-in-attesa');
    // La stessa persona non compare due volte: un telefono già abilitato non
    // resta anche fra le richieste in attesa (osservazione del Designer, 0.50.0).
    const abilitatiOra = new Set(elenco.abilitati.map(t => t.telefono));
    const richieste = elenco.inAttesa.filter(t => !abilitatiOra.has(t.telefono));
    // Senza QR: il codice non arriva dal server, Francesco lo scrive leggendolo
    // sullo schermo di chi ha chiesto (è la prova che ha il telefono davanti).
    attesa.innerHTML = `<h2>In attesa</h2>${richieste.length === 0 ? '<p class="tenue">Nessuna richiesta.</p>' : `
      <p class="tenue">Se non puoi inquadrare il QR, scrivi il codice che vedi sotto il QR, sullo schermo di chi ha chiesto.</p>
      ${richieste.map((t, i) => `
      <div class="sf-telefono sf-telefono-attesa">
        <div><strong>${scappaHtml(t.nome)}</strong><span class="sf-telefono-sotto">richiesta del ${scappaHtml(oraIt(t.richiesta))}</span></div>
        <div class="sf-abilita-codice">
          <input id="sf-codice-${i}" class="sf-codice-scritto" aria-label="Codice di ${scappaHtml(t.nome)}" data-codice-di="${scappaHtml(t.telefono)}" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="6" placeholder="Codice">
          <button class="btn btn-secondario sf-btn-riga" type="button" data-abilita="${scappaHtml(t.telefono)}">Abilita</button>
        </div>
      </div>`).join('')}`}`;
    const abilitati = el.querySelector('#sf-abilitati');
    abilitati.innerHTML = `<h2>Abilitati</h2>${elenco.abilitati.length === 0 ? '<p class="tenue">Nessun telefono.</p>' : elenco.abilitati.map(t => `
      <div class="sf-telefono">
        <div><strong>${scappaHtml(t.nome)}</strong><span class="sf-telefono-sotto">abilitato il ${scappaHtml(oraIt(t.abilitato))} · ultimo uso ${t.ultimoUso ? scappaHtml(oraIt(t.ultimoUso)) : 'mai'}</span></div>
        ${t.amministratore ? '<span class="sf-telefono-sotto">amministratore</span>'
    : `<button class="btn btn-secondario btn-distruttivo sf-btn-riga" type="button" data-revoca="${scappaHtml(t.telefono)}">Revoca</button>`}
      </div>`).join('')}`;
    el.querySelector('#sf-revocati summary').textContent = `Revocati (${elenco.revocati.length})`;
    el.querySelector('#sf-revocati div').innerHTML = elenco.revocati.length === 0 ? '<p class="tenue">Nessuno.</p>' : elenco.revocati.map(t => `
      <div class="sf-telefono"><div><strong>${scappaHtml(t.nome)}</strong><span class="sf-telefono-sotto">revocato il ${scappaHtml(oraIt(t.revocato))}</span></div></div>`).join('');
    for (const b of el.querySelectorAll('[data-abilita]')) {
      b.addEventListener('click', () => {
        const campo = [...el.querySelectorAll('[data-codice-di]')].find(c => c.dataset.codiceDi === b.dataset.abilita);
        const codice = String((campo && campo.value) || '').trim().toUpperCase();
        if (!CODICE_VALIDO.test(codice)) {
          avviso(esito, FRASI.codice_da_scrivere, 'attenzione');
          esito.scrollIntoView({ block: 'center' });
          if (campo) campo.focus();
          return;
        }
        abilita(b.dataset.abilita, codice, b);
      });
    }
    for (const b of el.querySelectorAll('[data-revoca]')) b.addEventListener('click', () => revoca(b.dataset.revoca, b));
  }

  async function ricarica() {
    try {
      elenco = await chiama('elenco-telefoni');
      disegna();
    } catch (e) {
      el.querySelector('#sf-in-attesa').innerHTML = '<h2>In attesa</h2>';
      el.querySelector('#sf-abilitati').innerHTML = '<h2>Abilitati</h2>';
      avviso(esito, fraseDi(e), e.caso === 'rete' ? 'attenzione' : 'errore');
    }
  }

  // Il QR letto: si cerca la richiesta e si mostra nome e data prima di abilitare.
  async function letto(testo) {
    const m = new RegExp(`^${PREFISSO_QR}:([A-Za-z0-9_-]{43}):([${ALFABETO_CODICE}]{6})$`).exec(String(testo).trim());
    const trovato = el.querySelector('#sf-trovato');
    if (!m) {
      avviso(trovato, 'Questo non è il codice QR di una richiesta dello Stato fatture.', 'attenzione');
      return;
    }
    await ricarica();
    const t = elenco && elenco.inAttesa.find(x => x.telefono === m[1]);
    if (!t) {
      const gia = elenco && elenco.abilitati.find(x => x.telefono === m[1]);
      avviso(trovato, gia ? `${gia.nome} è già abilitato.` : 'Nessuna richiesta in attesa per questo telefono: deve chiedere di nuovo l\'accesso.', 'attenzione');
      return;
    }
    trovato.innerHTML = `
      <div class="sf-trovato">
        <p><strong>${scappaHtml(t.nome)}</strong></p>
        <p class="tenue">Richiesta del ${scappaHtml(oraIt(t.richiesta))} · codice ${scappaHtml(m[2])}</p>
        <button class="btn btn-secondario" id="sf-abilita-letto" type="button">Abilita</button>
      </div>`;
    trovato.querySelector('#sf-abilita-letto').addEventListener('click', e => abilita(t.telefono, m[2], e.currentTarget));
  }

  let flusso = null;
  let attivo = false;
  const chiudiLettore = () => {
    attivo = false;
    if (flusso) flusso.getTracks().forEach(t => t.stop());
    flusso = null;
    el.querySelector('#sf-lettore').classList.add('nascosto');
  };
  el.querySelector('#sf-chiudi-lettore').addEventListener('click', chiudiLettore);
  const aggiorna = el.querySelector('#sf-aggiorna');
  aggiorna.addEventListener('click', async () => {
    aggiorna.disabled = true;
    avviso(esito, '');
    await ricarica();
    aggiorna.disabled = false;
  });
  window.addEventListener('hashchange', chiudiLettore, { once: true });
  el.querySelector('#sf-inquadra').addEventListener('click', async () => {
    const trovato = el.querySelector('#sf-trovato');
    avviso(trovato, '');
    if (!('BarcodeDetector' in window)) {
      avviso(trovato, 'Questo browser non legge i codici QR: abilita dall\'elenco «In attesa», scrivendo il codice che vedi sullo schermo di chi ha chiesto.', 'attenzione');
      return;
    }
    let lettore;
    try {
      const formati = await window.BarcodeDetector.getSupportedFormats();
      if (!formati.includes('qr_code')) throw new Error('qr_code non supportato');
      lettore = new window.BarcodeDetector({ formats: ['qr_code'] });
      flusso = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch {
      avviso(trovato, 'Fotocamera o lettore dei QR non disponibili: abilita dall\'elenco «In attesa», scrivendo il codice che vedi sullo schermo di chi ha chiesto.', 'attenzione');
      return;
    }
    const video = el.querySelector('#sf-video');
    video.srcObject = flusso;
    el.querySelector('#sf-lettore').classList.remove('nascosto');
    await video.play().catch(() => {});
    attivo = true;
    const giro = async () => {
      if (!attivo) return;
      try {
        const codici = await lettore.detect(video);
        if (codici.length > 0) {
          chiudiLettore();
          await letto(codici[0].rawValue);
          return;
        }
      } catch { /* fotogramma non pronto */ }
      setTimeout(giro, 250);
    };
    giro();
  });
  await ricarica();
}

// --- Nelle impostazioni -------------------------------------------------------------------
// Amministratore: «Telefoni abilitati». Abilitato: niente (il modulo è in home).
// Dalla 0.56.0, chi non è abilitato: la voce per chiedere l'accesso, che apre la
// stessa pagina del link diretto. La «Riunione» non chiede lo Stato fatture.
function inImpostazioni(el) {
  const s = statoLocale();
  if (s && s.amministratore) {
    el.innerHTML = `
    <section class="scheda" id="sf-voce-telefoni">
      <h2>Telefoni abilitati</h2>
      <p class="tenue">Chi legge lo Stato fatture: inquadra il QR di un telefono per abilitarlo, o revoca un accesso.</p>
      <a class="btn btn-secondario" href="${ROTTA}/telefoni">Gestisci gli accessi</a>
    </section>`;
    return;
  }
  if ((s && s.abilitato) || impostazioniApp.autore === RIUNIONE) {
    el.innerHTML = '';
    return;
  }
  const chiesto = Boolean(s && s.chiesto);
  el.innerHTML = `
    <section class="scheda" id="sf-voce-richiesta">
      <h2>Stato fatture</h2>
      <p class="tenue">${chiesto ? "Hai già chiesto l'accesso. Se Francesco non l'ha ancora vista, riapri la richiesta e fagliela inquadrare." : "Per vedere lo stato delle fatture serve l'abilitazione di Francesco."}</p>
      <a class="btn btn-secondario" href="${ROTTA}">${chiesto ? 'Riapri la richiesta' : "Chiedi l'accesso"}</a>
    </section>`;
}

// In home solo per i telefoni abilitati; il server lo ricontrolla comunque a
// ogni richiesta.
const visibile = () => Boolean(statoLocale() && statoLocale().abilitato);

// All'avvio, solo sui telefoni che hanno chiesto l'accesso: si ricontrolla lo
// stato (al massimo ogni 5 minuti), così un telefono revocato perde la tessera
// e uno appena abilitato la trova. Un telefono che non ha mai chiesto non
// tocca la rete e non apre il database della chiave.
function ricontrollaAllAvvio() {
  const s = statoLocale();
  if (!s || !s.chiesto || navigator.onLine === false) return;
  if (s.controllatoIl && Date.now() - new Date(s.controllatoIl).getTime() < RICONTROLLO_MS) return;
  const prima = JSON.stringify([s.abilitato, s.amministratore]);
  aggiornaStato().then(n => {
    if (JSON.stringify([n.abilitato, n.amministratore]) !== prima && ['', '#/', '#/home', '#/impostazioni'].includes(location.hash)) {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }).catch(() => {});
}

export default {
  id: 'stato-fatture',
  titolo: 'Stato fatture',
  descrizione: 'Le fatture dei fornitori: stato e data di pagamento',
  icona: '🧾',
  visibile,
  inImpostazioni,
  // Dalla 0.54.0 la ricerca ha due forme (telefono e PC), ma passando i 1024 px
  // a finestra aperta NON si ridisegna (niente `cambiaConLoSchermo`): i risultati
  // vivono solo nella vista e il ridisegno li perderebbe, con una richiesta in
  // più e «Serve la connessione» se manca la rete (revisore, 0.54.0). La forma
  // resta quella con cui la pagina si è aperta finché non la si lascia, come
  // le bozze della 0.53.0.
  registra(registraRotta) {
    registraRotta(ROTTA, (el, sotto) => {
      if (sotto === 'telefoni') {
        vistaTelefoni(el);
        return;
      }
      vista(el);
    });
    ricontrollaAllAvvio();
  },
};
