// Modulo Stato fatture (dalla 0.50.0, specifica 0.50.0).
//
// Chi legge: i telefoni che Francesco abilita, uno per uno, inquadrando il
// loro QR. Il telefono è la chiave (core/chiave-telefono.js): niente account,
// niente password, e chi legge è deciso in un posto solo, la tabella dei
// telefoni abilitati sul server.
//
// Cosa si vede (§1 e chiarimenti dello sviluppo confermati il 03/12/2026):
//   - chi non è abilitato non vede niente in home;
//   - dalla 0.57.0 (specifica identità §5 e §6) la richiesta è la registrazione
//     del dispositivo: il link diretto `…/#/stato-fatture` porta a
//     `#/registrazione?da=stato-fatture`, e Francesco abilita e assegna la
//     persona dal gestionale (`#/gestione`), che prende il posto dei «Telefoni
//     abilitati». Chi legge lo decide il ruolo della persona, non un nome scelto
//     sul telefono; i telefoni abilitati prima della 0.57.0 continuano a leggere;
//   - abilitato, il modulo compare in home: ricerca per cantiere, fornitore
//     (almeno 3 lettere) e stato; 50 righe alla volta, con «Altre».
//
// Niente copie (§4): i risultati vivono solo in questa vista; senza rete il
// modulo dice «Serve la connessione», e niente di più.
import { CANTIERI } from '../../core/cantieri.js';
import { scappaHtml } from '../../core/impostazioni.js';
import { naviga } from '../../core/router.js';
import { registrato, statoAccesso, aggiornaAccesso, personaDelDispositivo, supervisiona } from '../../core/accesso.js';
import { riquadroRiepilogo, giorniDa } from '../../core/home.js';
import { daPc } from '../../core/schermo.js';
import { vistaRicercaPc } from './da-pc.js';
import {
  vistaDaValidare, vistaScheda, schede, apriScheda,
} from './validazione.js';
import {
  chiama, aggiornaStato, statoLocale, salvaStatoLocale, fraseDi, fraseCorta, disponibile, FRASI, tipoAvviso, statiDelMenu, hrefScheda, comandoScheda, clicSemplice,
  cercaFatture, cercaDelFornitore, filtroFornitore, FORNITORE_SCELTO, FRASE_PRINCIPALE, soloPrincipale, collegamento,
} from './servizio.js';
import { paginaFornitore } from '../../core/pagina-fornitore.js';

const ROTTA = '#/stato-fatture';
const RICONTROLLO_MS = 5 * 60 * 1000;

// L'ultima ricerca fatta, solo i filtri e solo in memoria (dalla 0.62.0, prova
// a occhi nuovi, rilievo 59): tornando dalla scheda — con «Torna ai risultati»
// o con l'indietro del browser — la ricerca si rifà con gli stessi filtri. Le
// risposte non si tengono (niente copie): si richiedono. Ricaricando la pagina
// si riparte dal modulo vuoto.
// Dalla 0.63.1 (usabilità, F1) i filtri stanno anche nell'indirizzo
// (`#/stato-fatture?cantiere=…&stato=…&fornitore=…`): ricaricando, o tornando
// con l'indietro da un'altra pagina, i risultati si rifanno. Solo i filtri,
// mai le risposte; i parametri restano dentro l'hash e non vanno al server.
let ultimaRicerca = null;
// Dalla 0.83.0 anche `idFornitore`, il numero in anagrafica: ci arriva la pagina «Fornitore».
const CAMPI_RICERCA = ['cantiere', 'stato', 'fornitore', 'idFornitore'];
const ricorda = filtri => {
  ultimaRicerca = filtri ? { ...filtri } : null;
  if (!filtri || !/^#\/stato-fatture(\?|$)/.test(location.hash)) return;
  const q = new URLSearchParams();
  for (const k of CAMPI_RICERCA) if (filtri[k]) q.set(k, filtri[k]);
  history.replaceState(history.state, '', `${ROTTA}${q.toString() ? `?${q}` : ''}`);
};
const filtriDallIndirizzo = parametri => {
  if (!parametri || typeof parametri.get !== 'function') return null;
  const f = {};
  for (const k of CAMPI_RICERCA) { const v = (parametri.get(k) || '').trim(); if (v) f[k] = v; }
  return Object.keys(f).length ? f : null;
};
// Solo tornando dalla scheda: chi riapre lo Stato fatture dalla home o dalla
// barra riparte dal modulo vuoto, come prima (collaudo 42).
let tornoDallaScheda = false;
const apriDallaRicerca = (chiave, lista = null) => { tornoDallaScheda = true; apriScheda(chiave, naviga, { lista }); };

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
// Il conteggio dei risultati e, se ce ne sono altri, la frase decisa (SF11,
// Decisione testi del 08/12/2026 23:38) sotto: «Sono le prime 50: restringi la
// ricerca.». Dopo «Altre» il numero segue le righe mostrate.
export function frasiConteggio(mostrate, continua) {
  return {
    conta: mostrate === 0 ? 'Nessuna fattura con questi filtri.' : `${mostrate} ${mostrate === 1 ? 'fattura' : 'fatture'}`,
    prime: continua ? `Sono le prime ${mostrate}: restringi la ricerca.` : '',
  };
}
export function scriviConteggio(el, mostrate, continua) {
  const f = frasiConteggio(mostrate, continua);
  el.querySelector('#sf-conta').textContent = f.conta;
  const prime = el.querySelector('#sf-prime');
  if (prime) { prime.textContent = f.prime; prime.classList.toggle('nascosto', !f.prime); }
}

// Col punto delle migliaia anche a quattro cifre: `4.180,50 €`, `-1.234,00 €`
// (Francesco, 04/12/2026). In italiano il browser non raggruppa da solo le
// cifre a quattro posti: serve `useGrouping: 'always'`.
const FORMATO_EURO = new Intl.NumberFormat('it-IT', {
  style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always',
});
export const euro = n => (typeof n === 'number' && Number.isFinite(n) ? FORMATO_EURO.format(n) : '—');
// Solo la cifra, senza «€» (P10, Francesco 08/12/2026 alle 22:40): nella tabella
// delle fatture da PC il «€» sta nell'intestazione «Importo €».
const FORMATO_CIFRA = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
export const cifra = n => (typeof n === 'number' && Number.isFinite(n) ? FORMATO_CIFRA.format(n) : '—');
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
  // Il valore che le Fatture porteranno per le scadute senza il dato dell'autorizzazione (Francesco, 20/12/2026):
  // se arriva, la pillola è già quella di «Scaduta». Il menù del filtro non cambia finché non arriva (Designer, 20/12).
  'Scaduta, da decidere': { classe: 'sf-stato-scaduta', segno: 'triangolo' },
  'Scaduta, autorizzata': { classe: 'sf-stato-scaduta-autorizzata', segno: 'triangoloMezzo' },
  'Chiedere a Contabilità': { classe: 'sf-stato-chiedere', segno: '' },
};
// Il nome del fornitore porta alla sua pagina, a chi ce l'ha e se il fornitore è in anagrafica.
export const nomeFornitore = r => collegamento(r.fornitore, paginaFornitore(r.idFornitore), 'sf-nesso');
// Lo stato arrivato con l'indirizzo («Ancora da pagare») si vede nel menù finché è scelto.
export const conStatoScelto = (stati, filtri) => (filtri && filtri.stato && !stati.includes(filtri.stato) ? [filtri.stato, ...stati] : stati);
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
export const segnoStato = stato => {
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
  el.innerHTML = testo ? `<p class="${tipo === 'tenue' ? 'tenue' : `avviso avviso-${tipo}`}">${scappaHtml(testo)}</p>` : '';
}

// Il server dice che questo dispositivo non legge più (revocato, Stato fatture
// spento): lo stato dell'identità si ricontrolla subito, senza aspettare i 5
// minuti del ricontrollo all'avvio, così la tessera sparisce adesso; poi la
// registrazione. Se resta registrato (lo Stato fatture gli è stato spento), la
// registrazione direbbe «Fatto» e basta: si mostra la frase del modulo spento.
export const FRASE_SPENTO = 'Lo Stato fatture è spento per te: chiedi a Francesco.';
function vistaSpento(el) {
  el.innerHTML = `<section class="scheda"><p class="avviso avviso-attenzione" id="sf-frase">${scappaHtml(FRASE_SPENTO)}</p></section>`;
}
async function allaRegistrazione(el) {
  if (registrato()) await aggiornaAccesso().catch(() => null);
  if (registrato()) {
    vistaSpento(el);
    return;
  }
  naviga('#/registrazione?da=stato-fatture', true);
}

// Gli aiuti che le viste della validazione ricevono (validazione.js non importa
// il modulo: niente import circolare, come da-pc.js).
const aiuti = () => ({
  FRASI, scappaHtml, chiama, fraseDi, fraseCorta, tipoAvviso, avviso, dataIt, euro, classeStato, segnoStato, copiaApribile, naviga, daPc,
});

// --- Vista principale: decide fra richiesta, ricerca e validazione ----------------
// `sotto` (dalla 0.60.0): '' la ricerca, 'da-validare' l'elenco delle girate,
// 'scheda' la scheda della fattura aperta.
async function vista(el, sotto = '', parametri = null) {
  assicuraStile();
  const manca = disponibile();
  if (manca) {
    el.innerHTML = `<section class="scheda"><p class="avviso avviso-attenzione" id="sf-frase">${scappaHtml(FRASI[manca])}</p></section>`;
    return;
  }
  const locale = statoLocale();
  // Dalla 0.57.0 chi non legge lo Stato fatture si registra (specifica
  // identità §5): la richiesta dello Stato fatture confluisce lì. Un
  // dispositivo abilitato prima della 0.57.0 continua da qui. Dalla 0.60.0
  // entra anche chi valida soltanto (modulo «Validazione fatture»).
  const daRegistrato = registrato() && (statoAccesso().statoFatture || statoAccesso().validaFatture);
  if (registrato() && !daRegistrato) {
    vistaSpento(el);
    return;
  }
  if (!daRegistrato && !(locale && locale.abilitato)) {
    naviga('#/registrazione?da=stato-fatture', true);
    return;
  }
  el.innerHTML = '<section class="scheda"><p class="tenue" id="sf-frase">Controllo l\'accesso&hellip;</p></section>';
  let s;
  try {
    s = await aggiornaStato();
  } catch (e) {
    if (e.caso === 'telefono_sconosciuto' || e.caso === 'firma_non_valida') {
      await allaRegistrazione(el);
      return;
    }
    // Solo la frase (specifica §5: «Serve la connessione.», niente di più).
    el.innerHTML = `<section class="scheda"><p class="avviso avviso-${e.caso === 'rete' ? 'attenzione' : 'errore'}" id="sf-frase">${scappaHtml(fraseDi(e))}</p></section>`;
    return;
  }
  const info = s.risposta || {};
  const valida = Boolean(info.validaFatture) || Boolean(info.amministratore);
  const persona = info.validaFatture || (info.amministratore && info.persona) ? String(info.persona || '') : '';
  // Le due rotte da PC disegnano la stessa pagina a colonne (elenco, scheda,
  // fattura): servono a tutte e due la persona e le schede in testa.
  const opzioni = { amministra: Boolean(info.amministratore), conSchede: Boolean(s.abilitato), persona };
  if (sotto === 'da-validare' && valida) {
    vistaDaValidare(el, aiuti(), opzioni);
    return;
  }
  if (sotto === 'scheda' && valida) {
    await vistaScheda(el, aiuti(), { ...opzioni, id: (parametri && parametri.get && parametri.get('id')) || '' });
    return;
  }
  if (s.abilitato) {
    vistaRicerca(el, s.risposta, { filtri: filtriDallIndirizzo(parametri) || (tornoDallaScheda ? ultimaRicerca : null) });
    tornoDallaScheda = false;
    return;
  }
  // Chi valida soltanto non ha la ricerca: apre sulle fatture girate a lui.
  if (info.validaFatture) {
    vistaDaValidare(el, aiuti(), { amministra: false, persona });
    return;
  }
  await allaRegistrazione(el);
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
  const amministra = Boolean(info && info.amministratore);
  // «Cerca le fatture | Girate» per chi amministra (Designer, 08/12); chi
  // legge e valida ha «Da verificare».
  const testa = amministra || (info && info.validaFatture) ? schede('ricerca', { amministra }) : '';
  // Da PC (dalla 0.54.0): ricerca e tabella nella stessa pagina (da-pc.js).
  if (daPc()) {
    vistaRicercaPc(el, info, {
      // Dalla 0.61.0 la colonna del PDF (validazione.js) usa gli stessi aiuti.
      ...aiuti(),
      CANTIERI, FRASI, tipoAvviso, scappaHtml, chiama, fraseDi, salvaStatoLocale, avviso, dataIt, euro, cifra, classeStato, segnoStato, copiaApribile, scriviFraseApertura, scriviConteggio, statiDelMenu,
      // Dalla 0.60.0: le schede «Ricerca | Da verificare» e, per chi amministra,
      // «Scheda» su ogni riga (per girarla o validarla).
      testa, amministra, ricorda, apriScheda: apriDallaRicerca, cercaFatture, filtroFornitore, FORNITORE_SCELTO, FRASE_PRINCIPALE, soloPrincipale, nomeFornitore,
    }, { filtri: iniziali });
    return;
  }
  // Dalla 0.58.1 le sei scelte del filtro (servizio.js, STATI_FILTRO).
  const stati = statiDelMenu(info);
  let filtri = iniziali;
  let mostrate = 0;
  let viste = [];
  let nomeCercato = filtri && filtri.idFornitore ? FORNITORE_SCELTO : ''; // il nome del fornitore cercato per numero, dalla risposta

  const etichettaCantiere = codice => {
    const c = CANTIERI.find(x => x.codice === codice);
    return c ? c.etichetta : codice;
  };

  // --- Lo stato «ricerca»
  function disegnaRicerca(daAprire = '') {
    el.innerHTML = `${testa}
      <section class="scheda" id="sf-ricerca">

        <form id="sf-modulo">
          <div class="campo">
            <label for="sf-cantiere">Cantiere</label>
            <select id="sf-cantiere"><option value="">Tutti i cantieri</option>${CANTIERI.map(c => `<option value="${scappaHtml(c.codice)}">${scappaHtml(c.etichetta)}</option>`).join('')}</select>
          </div>
          <div class="campo">
            <label for="sf-stato">Stato</label>
            <select id="sf-stato"><option value="">Tutti gli stati</option>${conStatoScelto(stati, filtri).map(s => `<option value="${scappaHtml(s)}">${scappaHtml(s)}</option>`).join('')}</select>
          </div>
          <div class="campo">
            <label for="sf-fornitore">Fornitore</label>
            <input id="sf-fornitore" type="search" autocomplete="off" placeholder="Almeno 3 lettere del nome">
          </div>
          <button class="btn btn-primario" id="sf-cerca" type="submit">Cerca</button>
        </form>
        <div id="sf-esito"></div>
      </section>`;
    if (filtri) {
      el.querySelector('#sf-cantiere').value = filtri.cantiere || '';
      el.querySelector('#sf-stato').value = filtri.stato || '';
      el.querySelector('#sf-fornitore').value = filtri.fornitore || nomeCercato;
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
      const nuovi = { ...(cantiere ? { cantiere } : {}), ...(stato ? { stato } : {}), ...filtroFornitore(fornitore, filtri, nomeCercato) };
      if (Object.keys(nuovi).length === 0) {
        avviso(esito, FRASI.filtro_mancante, 'attenzione');
        return;
      }
      filtri = nuovi;
      ricorda(filtri);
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
    <article class="sf-riga${amministra && r.chiave ? ' sf-riga-tocca' : ''}"${amministra && r.chiave ? ` data-chiave="${scappaHtml(r.chiave)}"` : ''}>
      <div class="sf-riga-testa"><strong class="sf-fornitore">${nomeFornitore(r)}</strong><span class="sf-totale">${euro(r.totale)}</span></div>
      <div class="sf-riga-sotto">n. ${scappaHtml(r.numero)}${r.data ? ` del ${dataIt(r.data)}` : ''} · ${scappaHtml(r.commesse || r.commessa || 'senza cantiere')}</div>
      <div class="sf-riga-sotto"><span class="sf-stato ${classeStato(r.stato)}">${segnoStato(r.stato)}${scappaHtml(r.stato)}</span>${r.pagataIl ? ` ${/^pagata$/i.test(String(r.stato || '').trim()) ? 'il' : 'pagata il'} ${dataIt(r.pagataIl)}` : ''}</div>
      ${copiaApribile(r.fattura) ? `<a class="btn btn-secondario btn-piccolo sf-apri" href="${scappaHtml(copiaApribile(r.fattura))}" target="_blank" rel="noopener noreferrer">Apri la fattura</a>` : ''}
      ${amministra && r.chiave ? `<${comandoScheda(r.id).apre} class="btn btn-secondario btn-piccolo sf-apri sf-apri-scheda" data-chiave="${scappaHtml(r.chiave)}">Apri la scheda</${comandoScheda(r.id).chiude}>` : ''}
    </article>`).join('');

  const fasciaRicerca = () => {
    const voci = [
      { campo: 'cantiere', testo: filtri.cantiere ? etichettaCantiere(filtri.cantiere) : 'Tutti i cantieri' },
      { campo: 'stato', testo: filtri.stato || 'Tutti gli stati' },
      ...(filtri.fornitore || filtri.idFornitore ? [{ campo: 'fornitore', testo: `Fornitore: ${filtri.fornitore || nomeCercato}` }] : []),
    ];
    return voci.map(v => `
      <button class="sf-etichetta" type="button" data-campo="${v.campo}">
        <span class="sf-etichetta-testo">${scappaHtml(v.testo)}</span><span aria-hidden="true">&#9662;</span>
      </button>`).join('');
  };

  function disegnaRisultati(r) {
    mostrate = 0;
    el.innerHTML = `${testa}
      <div id="sf-risultati" aria-live="polite">
        <section class="scheda sf-fascia" id="sf-fascia">
          <div class="sf-etichette">${fasciaRicerca()}</div>
          <p id="sf-conta" class="sf-conta"></p>
          <p id="sf-prime" class="sf-prime tenue nascosto"></p>
          <p id="sf-solo-ufficio" class="sf-solo-ufficio nascosto"></p>
          ${soloPrincipale(filtri, r) ? `<p class="tenue" id="sf-principale">${scappaHtml(FRASE_PRINCIPALE)}</p>` : ''}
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
      // Dalla 0.61.0 il telefono non mostra le fatture tutte UFF (Francesco,
      // 08/12/2026: «UFF … non ha senso che mostri le sue fatture. Nella
      // versione desktop invece si»): le toglie il server (`senzaUff`).
      const r = await (filtri.idFornitore ? cercaDelFornitore : cercaFatture)({ ...filtri, senzaUff: true, ...(continua ? { continua } : {}) });
      if (!ancora()) return;
      nomeCercato = filtri.idFornitore ? r.fornitore.nome || FORNITORE_SCELTO : '';
      if (!continua) disegnaRisultati(r);
      mostrate += r.righe.length;
      viste = continua ? [...viste, ...r.righe] : [...r.righe];
      scriviFraseApertura(el, viste);
      el.querySelector('#sf-elenco').insertAdjacentHTML('beforeend', disegnaRighe(r.righe));
      for (const b of el.querySelectorAll('.sf-apri-scheda:not([data-collegato])')) {
        b.dataset.collegato = '1';
        b.addEventListener('click', ev => {
          if (!clicSemplice(ev)) return;
          ev.preventDefault();
          apriDallaRicerca(b.dataset.chiave);
        });
      }
      // La riga intera apre la scheda (0.63.1, usabilità F2); i comandi dentro
      // la riga («Apri la fattura») fanno la loro cosa.
      for (const riga of el.querySelectorAll('.sf-riga-tocca:not([data-collegato])')) {
        riga.dataset.collegato = '1';
        riga.addEventListener('click', evento => {
          if (evento.target.closest('a, button')) return;
          apriDallaRicerca(riga.dataset.chiave);
        });
      }
      scriviConteggio(el, mostrate, r.continua);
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
      avviso(dove, fraseDi(e), tipoAvviso(e.caso));
      dove.scrollIntoView({ block: 'center' });
    } finally {
      if (pulsante && pulsante.isConnected) pulsante.disabled = false;
    }
  }

  disegnaRicerca(apri);
  // Tornando dalla scheda (rilievo 59) i filtri ci sono già: la ricerca si rifà.
  if (filtri && !apri) carica('');
}

// In home solo per i telefoni abilitati; il server lo ricontrolla comunque a
// ogni richiesta.
// Dalla 0.57.0, su un dispositivo registrato: se la sua persona ha lo Stato
// fatture acceso (lo dice la funzione `accesso`, campo `statoFatture`).
const visibile = () => {
  if (registrato()) return Boolean(statoAccesso().statoFatture || statoAccesso().validaFatture);
  return Boolean(statoLocale() && statoLocale().abilitato);
};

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

// --- In Home da PC: il riepilogo delle fatture girate (dalla 0.63.0, §11) ------
// «le fatture che mi hanno girato … le fatture che ho girato io a qualcuno».
// Una sola richiesta, `da-validare`, la stessa della pagina «Da validare» /
// «Girate»: il server dà a chi valida SOLO le sue girate e a chi supervisiona la
// validazione quelle di tutti (funzioni/src/validazione.js, `daValidare`). La
// Home non vede niente di più del modulo.
//   - zona 'tocca': le fatture girate a te e non ancora validate;
//   - zona 'girato': per chi supervisiona, quelle che hai girato tu ad altri e
//     che nessuno ha ancora validato, con chi le ha e da quanti giorni.
// La risposta resta solo in memoria, al massimo un minuto (le due zone fanno una
// richiesta sola): niente copie nel telefono (§4 della specifica 0.50.0).
const LETTURA_HOME_MS = 60 * 1000;
let letturaHome = null;
function girateDaServer() {
  if (letturaHome && Date.now() - letturaHome.quando < LETTURA_HOME_MS) return letturaHome.promessa;
  const promessa = chiama('da-validare');
  letturaHome = { quando: Date.now(), promessa };
  promessa.catch(() => { if (letturaHome && letturaHome.promessa === promessa) letturaHome = null; });
  return promessa;
}

// Chi può avere qualcosa in Home: chi valida le fatture o le supervisiona.
const validaOSupervisiona = () => registrato()
  && Boolean(statoAccesso().validaFatture || supervisiona('validazione-fatture'));

const sottoFattura = (r, altro) => [r.numero ? `n. ${r.numero}` : '', r.data ? `del ${dataIt(r.data)}` : '',
  typeof r.totale === 'number' ? euro(r.totale) : '', altro].filter(Boolean).join(' · ');

export function righeHome(risposta, persona) {
  const righe = (risposta && Array.isArray(risposta.righe) ? risposta.righe : [])
    .filter(r => !r.validazione && r.nellaLista !== false);
  // Le più vecchie in cima: aspettano da più tempo.
  const perAttesa = (a, b) => String(a.giratoIl || '').localeCompare(String(b.giratoIl || ''));
  const id = persona ? persona.id : '';
  const firma = persona ? persona.firma : 'Amministratore';
  const tocca = righe.filter(r => id && r.idPersona === id).sort(perAttesa);
  const girate = risposta && risposta.amministra
    ? righe.filter(r => r.idPersona !== id && r.giratoDa === firma).sort(perAttesa) : [];
  return { tocca, girate };
}

async function inCima(el, { pc = false, zona = 'tocca' } = {}) {
  // Al telefono la Home resta l'elenco dei moduli (§11, punto 6).
  if (!pc || !validaOSupervisiona()) { el.innerHTML = ''; return false; }
  let risposta;
  try {
    risposta = await girateDaServer();
  } catch {
    // Senza rete o col servizio che non risponde la Home non dice niente delle
    // fatture: lo dice il modulo, aprendolo, con la frase del caso.
    el.innerHTML = '';
    return true;
  }
  if (!el.isConnected) return true;
  const { tocca, girate } = righeHome(risposta, personaDelDispositivo());
  if (zona === 'tocca') {
    el.innerHTML = riquadroRiepilogo({
      id: 'fatture-da-validare',
      // Dentro l'area «Fatture» (0.65.0) il titolo non ripete l'area.
      titolo: 'Da verificare',
      altri: 'fatture',
      tutte: `${ROTTA}/da-validare`,
      righe: tocca.map(r => ({
        href: hrefScheda(r.id), chiave: r.chiave, titolo: r.fornitore, giorni: giorniDa(r.giratoIl),
        sotto: sottoFattura(r, r.giratoDa ? `girata da ${r.giratoDa}` : ''),
      })),
    });
  } else if (zona === 'girato') {
    el.innerHTML = riquadroRiepilogo({
      id: 'fatture-girate',
      titolo: 'Che hai girato',
      altri: 'fatture',
      tutte: `${ROTTA}/da-validare`,
      righe: girate.map(r => ({
        href: hrefScheda(r.id), chiave: r.chiave, titolo: r.fornitore, giorni: giorniDa(r.giratoIl),
        sotto: sottoFattura(r, `girata a ${r.persona}`),
      })),
    });
  } else {
    el.innerHTML = '';
  }
  for (const b of el.querySelectorAll('.rie-riga')) {
    b.addEventListener('click', ev => {
      const r = [...tocca, ...girate].find(x => (b.dataset.chiave ? x.chiave === b.dataset.chiave : hrefScheda(x.id) === b.getAttribute('href')));
      if (!r || !clicSemplice(ev)) return;
      ev.preventDefault();
      apriScheda(r.chiave, naviga, { ricerca: false });
    });
  }
  return true;
}

export default {
  id: 'stato-fatture',
  titolo: 'Stato fatture',
  descrizione: 'Le fatture dei fornitori: stato e data di pagamento',
  icona: '🧾',
  visibile,
  // Dalla 0.63.0, in Home da PC (sopra).
  inCima,
  zoneDaPc: ['tocca', 'girato'],
  // Il modulo spento per la persona lo dice lui, con la sua frase («Lo Stato
  // fatture è spento per te», collaudo 49): la shell non mette la sua pagina.
  dicePaginaSpenta: true,
  // Dalla 0.54.0 la ricerca ha due forme (telefono e PC), ma passando i 1024 px
  // a finestra aperta NON si ridisegna (niente `cambiaConLoSchermo`): i risultati
  // vivono solo nella vista e il ridisegno li perderebbe, con una richiesta in
  // più e «Serve la connessione» se manca la rete (revisore, 0.54.0). La forma
  // resta quella con cui la pagina si è aperta finché non la si lascia, come
  // le bozze della 0.53.0.
  registra(registraRotta) {
    registraRotta(ROTTA, (el, sotto, parametri) => {
      // Dalla 0.57.0 i «Telefoni abilitati» sono il gestionale (specifica
      // identità §6): il vecchio indirizzo porta lì.
      if (sotto === 'telefoni') {
        naviga('#/gestione', true);
        return;
      }
      vista(el, ['da-validare', 'scheda'].includes(sotto) ? sotto : '', parametri);
    });
    ricontrollaAllAvvio();
  },
};
