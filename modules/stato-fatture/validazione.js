// La validazione delle fatture nell'app (dalla 0.60.0, specifica del pannello
// di validazione, §3, fase 1).
//
// Grafica: indicazioni del Designer `GraficaIndicazioniPannelloValidazione0600…`
// (08/12/2026 15:15) e decisioni di Francesco del 08/12/2026 15:29 e 15:31
// (`SistemaPassaggioDecisioniGrafica0600…`):
//   - da PC sempre due colonne, come Segnalazioni B: a sinistra l'elenco delle
//     girate, a destra la scheda della fattura aperta (o «Scegli una fattura
//     dall'elenco.»). Le colonne scorrono ognuna per conto suo;
//   - una riga per persona; la riga è la stessa da PC e al telefono, quattro
//     righe corte: fornitore e importo; numero, data e «girata il»; lo stato
//     (pillola tonda); l'esito con la sua etichetta («Validazione:» o il nome);
//   - l'esito è un quadratino pieno con la parola, mai una pillola: non si
//     confonde con lo stato. «Da fare» è il quadrato tratteggiato;
//   - la scheda: testa, [posto della 0.61.0], la tua validazione (il riquadro
//     primario), «Validazioni N», le fatture precedenti;
//   - «Gira a…» è un pannello che entra da destra (come «Nuova segnalazione»),
//     solo per Francesco e solo da PC;
//   - la fattura si vede nella pagina, letta dal server dopo il controllo del
//     giro (azione `copia`). Disposizione A, scelta da Francesco (Designer,
//     08/12/2026 15:4x): aperta una fattura, l'elenco si richiude in una
//     striscia verticale «☰ Elenco · N da fare» da 56 px; scheda (560 px) e
//     fattura (il resto) affiancate, la fattura ferma mentre la scheda scorre.
//     Da 1900 px tre colonne: elenco 440, scheda 560, fattura. Nella scheda
//     «‹ Precedente» e «Successiva ›». Al telefono «Apri la fattura» la apre a
//     parte. Le misure fini arrivano col ritorno del Designer.
//   - dalla 0.62.0 (rinnovo, forma B, Francesco 08/12/2026 alle 23:23; righe
//     V7–V9 dell'elenco del Designer) la striscia esce: da PC, con una fattura
//     aperta, l'elenco sta nella barra di sinistra, sotto le voci dei moduli, e
//     segue da dove si arriva: le girate con «Da fare | Tutte» (V7) o i risultati
//     della ricerca col filtro in breve (V8). Senza fattura aperta le girate sono
//     la pagina. Le righe della fattura ci sono sempre (V9); per chi valida «La
//     tua validazione» resta ferma in fondo alla colonna; con la finestra bassa
//     (fino a 800 px) Precedente e Successiva salgono nella testa della pagina.
//
// Chi vede cosa lo decide il server (funzioni/src/validazione.js): qui si
// mostra quello che arriva. La chiave della fattura aperta sta solo in memoria,
// non nell'indirizzo: contiene la partita IVA del fornitore, e la cronologia
// del browser non la deve tenere. Dalla 0.62.0 (N3, 2° giro della prova)
// ricaricando la scheda si riapre la stessa fattura: la chiave sta anche in
// sessionStorage, che vive solo in questa scheda del browser, sopravvive al
// ricaricamento e non entra nella cronologia; chiusa la scheda, sparisce.
//
// Niente copie (§2.2): le risposte vivono solo nella vista; il PDF è un Blob
// in memoria, il suo indirizzo `blob:` si revoca quando si cambia fattura.
//
// Dalla 0.61.0 fra la testa e la validazione `#sf-righe-fattura`: le righe
// colorate col motivo, il riferimento (listino, contratto) e il SAL (righe.js).

import { creaManiglia, stringi } from '../../core/larghezze.js';
import { righeHtml, collegaRighe } from './righe.js';
import { postoNellaBarra, chiediPaginaMinima, conBarraDiPartenza } from '../../core/barra-moduli.js';
import { creaRiquadri } from '../../core/riquadri.js';
import { aDavanti } from '../../core/parole.js';
import { statoAccesso } from '../../core/accesso.js';
import {
  ROTTA_SCHEDA, hrefScheda, comandoScheda, clicSemplice, collegamento, commesseCollegate,
} from './servizio.js';

export const ESITI = ['Va bene', 'Da rivedere', 'Non va bene'];
export const NOTA_MAX = 500;
// Il contatore della nota compare oltre il 90% del limite (Designer, 08/12).
const NOTA_AVVISO = 450;
const PRECEDENTI_SUBITO = 10;
const CLASSE_ESITO = { 'Va bene': 'va-bene', 'Da rivedere': 'da-rivedere', 'Non va bene': 'non-va-bene' };

// La chiave della fattura aperta e da dove si è arrivati (in memoria, vedi sopra).
let chiaveAperta = '';
let daRicerca = false;
// I risultati della ricerca da cui si è aperta la scheda (V8): { breve, righe,
// altre }. Solo in memoria, come la chiave.
let listaRicerca = null;
// Le schede già aperte in quest'app, per numero di riga: «indietro» le ritrova con l'elenco da cui erano state aperte.
const aperte = new Map(); // numero → { chiave, ricerca, lista }
const CHIAVE_SESSIONE = 'llitalia.stato-fatture.scheda';
function ricordaScheda() {
  try { sessionStorage.setItem(CHIAVE_SESSIONE, JSON.stringify({ chiave: chiaveAperta, daRicerca })); } catch { /* niente sessionStorage: si torna all'elenco */ }
}
function ritrovaScheda() {
  try {
    const s = JSON.parse(sessionStorage.getItem(CHIAVE_SESSIONE) || 'null');
    if (s && typeof s.chiave === 'string' && s.chiave) { chiaveAperta = s.chiave; daRicerca = s.daRicerca === true; }
  } catch { /* come sopra */ }
}
export function apriScheda(chiave, naviga, { ricerca = true, lista = null } = {}) {
  chiaveAperta = String(chiave || '');
  daRicerca = ricerca;
  ricordaScheda();
  listaRicerca = ricerca && lista && Array.isArray(lista.righe) ? lista : null;
  naviga(ROTTA_SCHEDA);
}

// L'indirizzo della scheda porta il numero della fattura aperta, appena si sa: «indietro» e la ricarica ritrovano
// questa, e l'indirizzo si può mandare a un altro. Senza numero l'indirizzo resta quello senza fattura.
const nellaScheda = () => location.hash.split('?')[0] === ROTTA_SCHEDA;
function fissaIndirizzo(id = '') {
  if (id) aperte.set(id, { chiave: chiaveAperta, ricerca: daRicerca, lista: listaRicerca });
  const indirizzo = hrefScheda(id) || ROTTA_SCHEDA;
  if (nellaScheda() && location.hash !== indirizzo) history.replaceState(history.state, '', indirizzo);
}

const due = n => String(n).padStart(2, '0');
const giornoIt = iso => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${due(d.getDate())}/${due(d.getMonth() + 1)}/${d.getFullYear()}`;
};
const oraIt = iso => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${giornoIt(iso)} alle ${due(d.getHours())}:${due(d.getMinutes())}`;
};

const nuovoId = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, ch => (ch ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (ch / 4)))).toString(16)));

// Un errore a video: la frase del caso, senza codice; il codice tecnico resta
// nell'elemento (`data-caso`), per chi diagnostica (regola della 0.59.0).
function mostraErrore(c, dove, e, frase = '') {
  if (!dove) return;
  c.avviso(dove, frase || c.fraseCorta(e), c.tipoAvviso(e.caso));
  const p = dove.querySelector('p');
  if (p) p.dataset.caso = [e.caso, e.stato ? `HTTP ${e.stato}` : '', e.campo ? `campo ${e.campo}` : ''].filter(Boolean).join(', ');
}

// --- L'esito: quadratino + parola (Designer, 08/12, §0.1) -------------------------
// Il segno è un SVG nel colore dell'esito (`currentColor`), il simbolo dentro nel
// colore della scheda. «Da fare» dalla 0.62.0 (P11, V5) è il quadrato pieno in
// app-neutro coi tre punti: il tratteggiato vuoto sembrava una casella da spuntare.
// Mai emoji.
const DENTRO = {
  'va-bene': '<path class="sf-quadro-dentro" d="M4.2 8.3l2.5 2.5 5-5.4"/>',
  'da-rivedere': '<path class="sf-quadro-dentro" d="M6 6.2a2 2 0 1 1 2.8 1.8c-.6.3-.8.7-.8 1.3v.4"/><circle class="sf-quadro-punto" cx="8" cy="11.9" r="0.9"/>',
  'non-va-bene': '<path class="sf-quadro-dentro" d="M5.4 5.4l5.2 5.2M10.6 5.4l-5.2 5.2"/>',
};
function quadro(classe) {
  if (!classe) return '<svg class="sf-quadro sf-quadro-da-fare" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><rect x="0" y="0" width="16" height="16" rx="3" fill="currentColor"/><circle class="sf-quadro-punto" cx="4.4" cy="8" r="1.3"/><circle class="sf-quadro-punto" cx="8" cy="8" r="1.3"/><circle class="sf-quadro-punto" cx="11.6" cy="8" r="1.3"/></svg>';
  return `<svg class="sf-quadro sf-quadro-${classe}" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><rect x="0" y="0" width="16" height="16" rx="3" fill="currentColor"/>${DENTRO[classe]}</svg>`;
}
// v: { esito, quando } o null (Da fare). `data`: aggiungere la data.
export function esitoHtml(c, v, { data = true, ora = false } = {}) {
  if (!v || !v.esito) return `<span class="sf-v-esito sf-v-esito-da-fare">${quadro('')}<span class="sf-v-esito-parola">Da fare</span></span>`;
  const classe = CLASSE_ESITO[v.esito] || '';
  const quando = data && v.quando ? `<span class="sf-v-esito-data">${ora ? oraIt(v.quando) : giornoIt(v.quando)}</span>` : '';
  return `<span class="sf-v-esito sf-v-esito-${classe}">${quadro(classe)}<span class="sf-v-esito-parola">${c.scappaHtml(v.esito)}</span>${quando}</span>`;
}

const pillolaStato = (c, stato) => (stato ? `<span class="sf-stato ${c.classeStato(stato)}">${c.segnoStato(stato)}${c.scappaHtml(stato)}</span>` : '');

// Le due schede in testa, per chi amministra: «Cerca le fatture» e «Girate»
// (testi del Designer approvati da Francesco l'08/12): stesso aspetto del
// filtro, la scelta su fondo tenue con la spunta.
// Chi legge lo Stato fatture e valida, senza amministrare, ha «Da verificare».
export function schede(attiva, { amministra = true } = {}) {
  // Dalla 0.62.0 (rinnovo, C1 e C15): il titolo della pagina e, a destra, le
  // due parti del modulo nel controllo a segmenti. La parte scelta si vede dal
  // fondo, non da una spunta.
  const voce = (dove, testo, chi) => `<a class="sf-scheda-voce" href="${dove}"${attiva === chi ? ' aria-current="page"' : ''}>${testo}</a>`;
  return `<div class="testa-pagina"><h1 class="titolo-pagina">Stato fatture</h1><nav class="sf-schede segmenti" aria-label="Stato fatture">${voce('#/stato-fatture', 'Cerca le fatture', 'ricerca')}${voce('#/stato-fatture/da-validare', amministra ? 'Girate' : 'Da verificare', 'girate')}</nav></div>`;
}

// --- Le viste --------------------------------------------------------------------
// #/stato-fatture/da-validare: da PC le due colonne; al telefono l'elenco.
export function vistaDaValidare(el, c, opzioni = {}) {
  chiaveAperta = '';
  try { sessionStorage.removeItem(CHIAVE_SESSIONE); } catch { /* niente sessionStorage */ }
  listaRicerca = null;
  // Da PC, senza fattura aperta, l'elenco è la pagina (V7: «fuori dalla scheda
  // della fattura l'elenco [nella barra] non c'è»); aperta una fattura passa
  // nella barra.
  if (c.daPc()) {
    vistaElencoTelefono(el, c, { conSchede: Boolean(opzioni.amministra), ...opzioni, pc: true });
    return;
  }
  vistaElencoTelefono(el, c, opzioni);
}
// #/stato-fatture/scheda: da PC le due colonne con la scheda aperta; al
// telefono la scheda è la pagina.
export async function vistaScheda(el, c, opzioni = {}) {
  const { amministra = false, id = '', conSchede = amministra } = opzioni;
  let pronta = null;
  if (id) {
    // Aperta da un indirizzo. Una fattura mai vista in quest'app la trova la funzione dal numero.
    let nota = aperte.get(id);
    if (!nota) {
      el.innerHTML = `<div class="sf-validazione">${conSchede ? schede(amministra ? 'ricerca' : 'girate', { amministra }) : ''}<div id="sf-esito" aria-live="polite"></div></div>`;
      const esito = el.querySelector('#sf-esito');
      c.avviso(esito, 'Carico la fattura…', 'tenue');
      try {
        pronta = await c.chiama('scheda', { id });
      } catch (e) {
        if (esito.isConnected) mostraErrore(c, esito, e);
        return;
      }
      if (!esito.isConnected) return;
      // Dopo una ricarica la scheda resta sotto la linguetta da cui era stata aperta.
      if (!chiaveAperta) ritrovaScheda();
      const { chiave } = pronta.fattura;
      nota = { chiave, ricerca: chiave === chiaveAperta ? daRicerca : amministra, lista: chiave === chiaveAperta ? listaRicerca : null };
    }
    chiaveAperta = nota.chiave;
    daRicerca = nota.ricerca;
    listaRicerca = nota.lista;
    ricordaScheda();
  } else if (!chiaveAperta) ritrovaScheda();
  if (!chiaveAperta) {
    c.naviga(amministra && daRicerca ? '#/stato-fatture' : '#/stato-fatture/da-validare', true);
    return;
  }
  // Dalla 0.62.0 (prova a occhi nuovi, rilievi 58 e 59): la scheda aperta da
  // «Cerca le fatture» resta sotto quella linguetta, non passa a «Girate», e
  // «Torna ai risultati» ritrova la ricerca (la rifà: index.js, `ultimaRicerca`).
  const dallaRicerca = amministra && daRicerca;
  if (c.daPc()) {
    vistaDueColonne(el, c, { ...opzioni, dallaRicerca, pronta });
    return;
  }
  el.classList.add('vista-scorre');
  // Dalla 0.64.0 al telefono non c'è più «Torna ai risultati» / «Torna
  // all'elenco»: faceva la stessa cosa dell'«Indietro» della shell, che sta
  // sopra il titolo (Designer, 09/12/2026 23:55, §1: «Nessun altro «Torna a …»:
  // dove serve tornare indietro, si usa «Indietro»»). Tornando, la ricerca resta
  // (è nell'indirizzo, `?cantiere=…`, o la rifà index.js).
  el.innerHTML = `
    <div class="sf-validazione sf-v-telefono" id="sf-scheda-fattura">
      <div id="sf-esito" aria-live="polite"></div>
      <div id="sf-scheda-corpo"></div>
    </div>`;
  creaScheda(el.querySelector('#sf-scheda-fattura'), c, { ...opzioni, chiave: chiaveAperta, telefono: true, pronta }).carica();
}

// --- L'elenco (V1) -----------------------------------------------------------------
// Prima le «Da fare», poi le altre; dentro ciascun gruppo dalla girata più
// recente. Una riga validata qui resta visibile anche con «Da fare» finché
// l'elenco si aggiorna (`restano`): non sparisce sotto la mano.
function ordina(righe) {
  const daFare = r => (r.validazione ? 1 : 0);
  return [...righe].sort((a, b) => daFare(a) - daFare(b) || String(b.giratoIl).localeCompare(String(a.giratoIl)));
}

function rigaHtml(c, r, { amministra, aperta }) {
  const nome = r.nellaLista ? c.scappaHtml(r.fornitore) : '<span class="tenue">Non più nella lista</span>';
  const etichetta = amministra ? `${c.scappaHtml(r.persona)}:` : 'Validazione:';
  const tag = r.nellaLista ? comandoScheda(r.id).apre : 'div';
  const chiudi = r.nellaLista ? comandoScheda(r.id).chiude : 'div';
  return `
    <li><${tag} class="sf-v-riga${aperta ? ' sf-v-riga-aperta' : ''}" data-chiave="${c.scappaHtml(r.chiave)}" data-persona="${c.scappaHtml(r.idPersona || '')}"${aperta ? ' aria-current="true"' : ''}>
      <span class="sf-v-riga-1"><strong class="sf-v-fornitore">${nome}</strong><strong class="sf-v-importo">${c.euro(r.totale)}</strong></span>
      <span class="sf-v-riga-2">${c.scappaHtml(r.numero || '—')}${r.data ? ` · ${c.dataIt(r.data)}` : ''} · girata il ${giornoIt(r.giratoIl) || '—'}</span>
      ${r.stato ? `<span class="sf-v-riga-3">${pillolaStato(c, r.stato)}</span>` : ''}
      <span class="sf-v-riga-4"><span class="sf-v-etichetta">${etichetta}</span> ${esitoHtml(c, r.validazione)}</span>
    </${chiudi}></li>`;
}

// La riga dell'elenco nella barra (V7, V8): alta 56 su due linee, il segno di
// 16 e il fornitore 17/600 troncato, sotto l'importo 15 col «€». Il segno è
// l'esito della validazione (dalle girate) o lo stato della fattura (dalla
// ricerca). Il resto (cantiere, numero, data) è nella scheda accanto.
function rigaBarraHtml(c, { chiave, id = '', persona = '', fornitore, totale, segno, parola, aperta, apribile = true }) {
  const tag = apribile ? comandoScheda(id).apre : 'div';
  const chiudi = apribile ? comandoScheda(id).chiude : 'div';
  const nome = fornitore ? c.scappaHtml(fornitore) : '—';
  return `
    <li><${tag} class="sf-b-riga${aperta ? ' sf-b-riga-aperta' : ''}" data-chiave="${c.scappaHtml(chiave)}" data-persona="${c.scappaHtml(persona)}"${aperta ? ' aria-current="true"' : ''} title="${nome}">
      <span class="sf-b-riga-1"><span class="sf-b-segno">${segno}</span><span class="sf-b-parola">${c.scappaHtml(parola)}</span><span class="sf-b-fornitore">${nome}</span></span>
      <span class="sf-b-riga-2">${c.euro(totale)}</span>
    </${chiudi}></li>`;
}

// Il pezzo dell'elenco. `forma`: 'pagina' (la pagina delle girate, e il
// telefono) o 'barra' (accanto alla fattura aperta, da PC). `apri(r)` al tocco.
function creaElenco(dove, c, {
  amministra, apri, aperta = () => false, dopo = () => {}, forma = 'pagina',
}) {
  let solo = 'da-fare';
  let righe = [];
  let ordineMostrate = [];
  let restano = new Set();
  let lettoAlle = '';
  let caricato = false;
  const titolo = amministra ? 'Girate' : 'Da verificare';
  const inBarra = forma === 'barra';
  dove.innerHTML = inBarra ? `
    <section class="sf-b" aria-label="${amministra ? 'Fatture girate' : 'Fatture da verificare'}">
      <div class="sf-b-testa">
        <p class="sf-b-titolo"><span class="sf-b-nome">${titolo}</span> <span class="sf-b-conta" id="sf-b-conta"></span></p>
        <div class="segmenti sf-b-filtro" role="group" aria-label="Quali fatture">
          <button type="button" data-solo="da-fare" aria-pressed="true">Da fare</button>
          <button type="button" data-solo="tutte" aria-pressed="false">Tutte</button>
        </div>
      </div>
      <div id="sf-elenco-esito" aria-live="polite"><p class="tenue sf-v-carico">Carico le fatture&hellip;</p></div>
      <ul class="sf-b-righe" id="sf-elenco"></ul>
    </section>` : `
    <div class="sf-v-elenco-testa">
      <h2 class="sf-v-titolo">${titolo}</h2>
      <div class="sf-v-filtro segmenti" role="group" aria-label="Quali fatture">
        <button type="button" data-solo="da-fare" aria-pressed="true"></button>
        <button type="button" data-solo="tutte" aria-pressed="false"></button>
      </div>
    </div>
    <div id="sf-elenco-esito" aria-live="polite"><p class="tenue sf-v-carico">Carico le fatture&hellip;</p></div>
    <ul class="sf-v-righe" id="sf-elenco"></ul>
    <div class="sf-v-piede nascosto" id="sf-elenco-piede">
      <p class="sf-v-aggiornato" id="sf-aggiornato"></p>
      <button type="button" class="btn btn-secondario" id="sf-aggiorna-elenco">Aggiorna l'elenco</button>
    </div>`;
  const chiave = r => `${r.chiave}\u0000${r.idPersona || ''}`;
  const daFare = () => righe.filter(r => !r.validazione || restano.has(chiave(r)));
  function disegna() {
    const nFare = righe.filter(r => !r.validazione).length;
    for (const b of dove.querySelectorAll('[data-solo]')) {
      const acceso = b.dataset.solo === solo;
      b.setAttribute('aria-pressed', String(acceso));
      // A segmenti (C15, 0.62.0): la scelta si vede dal fondo, non da una spunta.
      if (!inBarra) b.innerHTML = b.dataset.solo === 'tutte' ? `<span>Tutte <span class="segmenti-numero">${righe.length}</span></span>` : `<span>Da fare <span class="segmenti-numero">${nFare}</span></span>`;
    }
    const conta = dove.querySelector('#sf-b-conta');
    if (conta) conta.textContent = `· ${nFare} da fare`;
    const mostrate = solo === 'tutte' ? ordina(righe) : ordina(daFare());
    ordineMostrate = [...new Set(mostrate.filter(r => r.nellaLista).map(r => r.chiave))];
    const ul = dove.querySelector('#sf-elenco');
    // Prima della risposta l'elenco resta vuoto: «Nessuna fattura» sarebbe falso.
    if (!caricato) {
      ul.innerHTML = '';
    } else if (mostrate.length === 0) {
      const frase = solo === 'tutte' ? (amministra ? 'Nessuna fattura girata.' : 'Nessuna fattura girata a te.') : 'Nessuna fattura da verificare.';
      ul.innerHTML = `<li class="sf-v-vuoto" id="sf-vuoto"><svg class="sf-v-vuoto-spunta" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M4 12.5l5 5 11-11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${frase}</span></li>`;
    } else if (inBarra) {
      ul.innerHTML = mostrate.map(r => {
        const v = r.validazione;
        const classe = v && v.esito ? CLASSE_ESITO[v.esito] || '' : '';
        return rigaBarraHtml(c, {
          chiave: r.chiave, id: r.id, persona: r.idPersona || '', fornitore: r.nellaLista ? r.fornitore : 'Non più nella lista', totale: r.totale,
          segno: quadro(classe), parola: `${amministra ? `${r.persona}: ` : ''}${v && v.esito ? v.esito : 'Da fare'}`, aperta: aperta(r), apribile: r.nellaLista,
        });
      }).join('');
    } else {
      ul.innerHTML = mostrate.map(r => rigaHtml(c, r, { amministra, aperta: aperta(r) })).join('');
    }
    for (const b of ul.querySelectorAll(':is(a, button):is(.sf-v-riga, .sf-b-riga)')) {
      b.addEventListener('click', ev => {
        if (!clicSemplice(ev)) return;
        ev.preventDefault();
        const r = righe.find(x => x.chiave === b.dataset.chiave && String(x.idPersona || '') === b.dataset.persona);
        if (r) apri(r);
      });
    }
    const piede = dove.querySelector('#sf-elenco-piede');
    if (piede) {
      piede.classList.toggle('nascosto', !lettoAlle);
      dove.querySelector('#sf-aggiornato').textContent = lettoAlle ? `Elenco aggiornato alle ${lettoAlle}.` : '';
    }
    dopo();
  }
  for (const b of dove.querySelectorAll('[data-solo]')) {
    b.addEventListener('click', () => {
      solo = b.dataset.solo;
      disegna();
    });
  }
  async function carica() {
    try {
      const r = await c.chiama('da-validare');
      if (!dove.isConnected) return;
      righe = r.righe || [];
      caricato = true;
      restano = new Set();
      const adesso = new Date();
      lettoAlle = `${due(adesso.getHours())}:${due(adesso.getMinutes())}`;
      c.avviso(dove.querySelector('#sf-elenco-esito'), r.oltre ? `Mostro le ${righe.length} girate più recenti; ce ne sono altre ${r.oltre}.` : '', 'tenue');
      disegna();
    } catch (e) {
      if (!dove.isConnected) return;
      mostraErrore(c, dove.querySelector('#sf-elenco-esito'), e);
    }
  }
  const aggiorna = dove.querySelector('#sf-aggiorna-elenco');
  if (aggiorna) aggiorna.addEventListener('click', carica);
  return {
    carica,
    ridisegna: disegna,
    daFare: () => righe.filter(r => !r.validazione).length,
    // La fattura prima e dopo nell'ordine dell'elenco mostrato.
    vicine(chiaveFattura) {
      const i = ordineMostrate.indexOf(chiaveFattura);
      // `fatta`: la fattura aperta è già validata (resta in elenco finché non si
      // aggiorna); allora la barra dice quante ne restano, come la striscia
      // (prova a occhi nuovi, rilievo 63: «1 di 1 da fare» accanto a «0 da fare»).
      const fatta = righe.some(r => r.chiave === chiaveFattura && r.validazione) && !righe.some(r => r.chiave === chiaveFattura && !r.validazione);
      const rimaste = righe.filter(r => !r.validazione).length;
      if (i < 0) return { prima: '', dopo: '', posizione: 0, totale: ordineMostrate.length, daFare: solo === 'da-fare', fatta, rimaste };
      return {
        prima: ordineMostrate[i - 1] || '', dopo: ordineMostrate[i + 1] || '', posizione: i + 1, totale: ordineMostrate.length, daFare: solo === 'da-fare', fatta, rimaste,
      };
    },
    // Dopo «Valida»: la riga cambia esito subito e resta visibile (vedi sopra).
    validata(chiaveFattura, idPersona, v) {
      for (const r of righe) {
        if (r.chiave === chiaveFattura && String(r.idPersona || '') === String(idPersona || '')) {
          if (!r.validazione) restano.add(chiave(r));
          r.validazione = v;
        }
      }
      disegna();
    },
  };
}

// I risultati della ricerca nella barra (V8): la lista che c'era nella tabella,
// nello stesso ordine, senza «Da fare | Tutte». In testa la ricerca in breve e
// il numero. Si apre solo una riga con la chiave (le altre non hanno scheda).
// Oltre le prime della ricerca, l'ultima riga lo dice (SF11).
function creaListaRisultati(dove, c, lista, { apri, aperta = () => false, dopo = () => {} }) {
  const righe = lista.righe;
  const apribili = righe.filter(r => r.chiave).map(r => r.chiave);
  dove.innerHTML = `
    <section class="sf-b" aria-label="Risultati della ricerca">
      <div class="sf-b-testa">
        <p class="sf-b-titolo"><span class="sf-b-nome">${c.scappaHtml(lista.breve)}</span> <span class="sf-b-conta">· ${apribili.length}</span></p>
      </div>
      <ul class="sf-b-righe" id="sf-elenco"></ul>
    </section>`;
  function disegna() {
    const ul = dove.querySelector('#sf-elenco');
    ul.innerHTML = righe.map(r => rigaBarraHtml(c, {
      chiave: r.chiave, id: r.id, fornitore: r.fornitore, totale: r.totale,
      segno: r.stato ? `<span class="${c.classeStato(r.stato)}">${c.segnoStato(r.stato)}</span>` : '', parola: r.stato || '', aperta: aperta(r), apribile: Boolean(r.chiave),
    })).join('') + (lista.altre ? `<li class="sf-b-oltre" id="sf-b-oltre">Sono le prime ${righe.length}: restringi la ricerca.</li>` : '');
    for (const b of ul.querySelectorAll(':is(a, button).sf-b-riga')) {
      b.addEventListener('click', ev => {
        if (!clicSemplice(ev)) return;
        ev.preventDefault();
        apri({ chiave: b.dataset.chiave });
      });
    }
    dopo();
  }
  return {
    carica: () => disegna(),
    ridisegna: disegna,
    daFare: () => 0,
    vicine(chiaveFattura) {
      const i = apribili.indexOf(chiaveFattura);
      if (i < 0) return { prima: '', dopo: '', posizione: 0, totale: apribili.length, daFare: false, fatta: false, rimaste: 0 };
      return { prima: apribili[i - 1] || '', dopo: apribili[i + 1] || '', posizione: i + 1, totale: apribili.length, daFare: false, fatta: false, rimaste: 0 };
    },
    validata: () => {},
  };
}

function vistaElencoTelefono(el, c, { amministra = false, conSchede = false, pc = false } = {}) {
  el.classList.add('vista-scorre');
  el.innerHTML = `<div class="sf-validazione sf-v-telefono${pc ? ' sf-v-lista-pc' : ''}" id="sf-da-validare">${conSchede ? schede('girate', { amministra }) : ''}<div id="sf-elenco-pezzo" class="sf-v-elenco"></div></div>`;
  const elenco = creaElenco(el.querySelector('#sf-elenco-pezzo'), c, { amministra, apri: r => apriScheda(r.chiave, c.naviga, { ricerca: false }) });
  elenco.carica();
}

// --- Da PC: elenco, scheda e fattura (disposizione A) --------------------------------
// I casi della colonna della fattura (ritorno del Designer del 08/12/2026 15:45):
// la frase prende il posto del lettore, e la validazione si fa lo stesso.
// `pagina`: 'funzione' riapre il PDF dalla funzione in una pagina nuova (vale per
// tutti); 'diretto' apre il collegamento di SharePoint (solo per chi amministra:
// chi valida non ha il permesso sulla raccolta, e legge «avvisa Francesco»).
const CASI_COPIA = {
  copia_assente: { tipo: 'info' },
  copia_non_trovata: { tipo: 'errore' },
  copia_troppo_grande: { tipo: 'attenzione', pagina: 'diretto' },
  copia_non_pdf: { tipo: 'attenzione', pagina: 'diretto' },
  copia_accesso_negato: { tipo: 'errore' },
  errore_copia: { tipo: 'attenzione', pagina: 'funzione' },
};
const FRASI_COPIA_CHI_VALIDA = {
  copia_troppo_grande: 'La fattura è troppo pesante per vederla qui: avvisa Francesco.',
  copia_non_pdf: 'La copia non è un PDF: avvisa Francesco.',
};

// Il PDF in una pagina nuova, dalla funzione: la finestra si apre al tocco,
// l'indirizzo arriva quando il PDF è letto.
async function pdfInPaginaNuova(c, parametri) {
  const finestra = window.open('', '_blank');
  try {
    const blob = await c.chiama('copia', parametri, { binario: true });
    const url = URL.createObjectURL(blob);
    if (finestra) finestra.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    if (finestra) finestra.close();
    throw e;
  }
}

// La colonna della fattura: il PDF in una cornice, da un indirizzo `blob:` che
// si revoca quando cambia. `mostra(quale, girata, descrizione)`: `girata` è la
// fattura della scheda (per una precedente il server la controlla).
// Dalla 0.61.0 (Francesco, 08/12: «voglio vedere il pdf aperto pulito»; Designer,
// 20:05): il lettore del browser senza barra e senza miniature, col foglio alla
// larghezza della cornice. I parametri vanno dopo il `#` dell'indirizzo `blob:`.
// «Apri in una pagina nuova» apre invece il lettore intero (stampa, scarica).
export const PDF_PULITO = '#toolbar=0&navpanes=0&view=FitH';

// `amministra`: i casi «troppo pesante» e «non PDF» mostrano il collegamento
// diretto (dalla 0.61.0 anche `diretto`, per «Cerca le fatture», dove il
// collegamento c'era già per tutti). `chiudi` (dalla 0.61.0): il pulsante
// «Chiudi la fattura» nella riga del titolo, con la sua azione.
export function creaColonnaPdf(dove, c, { amministra = false, diretto: direttoPerTutti = false, chiudi = null, apriScheda = null } = {}) {
  let url = '';
  let di = '';
  let attuale = '';
  let turno = 0;
  dove.innerHTML = `
    <div class="sf-v-pdf-testa">
      <h3 class="sf-v-pdf-di" id="sf-pdf-di"></h3>
      <div class="gruppo-pulsanti sf-v-pdf-comandi">
        ${apriScheda ? '<span id="sf-pdf-scheda-posto"></span>' : ''}
        <span class="gruppo-pulsanti sf-v-pdf-gruppo">
          <button type="button" class="btn btn-secondario nascosto" id="sf-pdf-torna">Torna alla fattura girata</button>
          <button type="button" class="btn btn-secondario nascosto" id="sf-pdf-nuova">Apri in una pagina nuova</button>
          ${chiudi ? '<button type="button" class="btn btn-secondario" id="sf-pdf-chiudi">Chiudi la fattura</button>' : ''}
        </span>
      </div>
    </div>
    <div id="sf-pdf-esito" aria-live="polite"></div>
    <iframe class="sf-v-pdf nascosto" id="sf-pdf" title="Copia leggibile della fattura"></iframe>`;
  const cornice = dove.querySelector('#sf-pdf');
  const esito = dove.querySelector('#sf-pdf-esito');
  const torna = dove.querySelector('#sf-pdf-torna');
  // I pulsanti sono un gruppo solo (Designer, 08/12 20:34): su una riga se ci
  // stanno; se no tutti a capo, uno sotto l'altro, allineati a destra. Mai una scala.
  const comandi = dove.querySelector('.sf-v-pdf-comandi');
  const impila = () => {
    if (!comandi.isConnected) return;
    comandi.classList.remove('sf-v-pdf-pila');
    // Lo spazio è la riga del titolo intera (i pulsanti vanno sotto il titolo se
    // non stanno accanto); serve la somma dei pulsanti visibili e degli stacchi.
    const testa = comandi.parentElement;
    const s = getComputedStyle(testa);
    const spazio = testa.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    const pulsanti = [...comandi.querySelectorAll('.btn')].filter(b => b.getClientRects().length > 0);
    const serve = pulsanti.reduce((t, b) => t + b.getBoundingClientRect().width, 0) + 8 * Math.max(0, pulsanti.length - 1);
    if (serve > spazio + 0.5) comandi.classList.add('sf-v-pdf-pila');
  };
  new ResizeObserver(() => requestAnimationFrame(impila)).observe(dove);
  new MutationObserver(m => { if (m.some(x => x.target !== comandi)) requestAnimationFrame(impila); }).observe(comandi, { subtree: true, attributes: true, attributeFilter: ['class'] });
  if (chiudi) dove.querySelector('#sf-pdf-chiudi').addEventListener('click', () => chiudi());
  const postoScheda = dove.querySelector('#sf-pdf-scheda-posto');
  if (postoScheda) postoScheda.addEventListener('click', ev => {
    if (!attuale || !ev.target.closest('#sf-pdf-scheda') || !clicSemplice(ev)) return;
    ev.preventDefault();
    apriScheda(attuale);
  });
  let tornaA = null;
  torna.addEventListener('click', () => { if (tornaA) tornaA(); });
  // «Apri in una pagina nuova» in testa: passa sempre dalla funzione (vale per
  // tutti). C'è quando può servire: PDF letto, oppure «non si carica» o un
  // errore di rete. Non c'è quando la funzione il file lo rifiuta (assente,
  // non trovato, troppo pesante, non PDF, accesso negato).
  const nuova = dove.querySelector('#sf-pdf-nuova');
  let parametri = null;
  nuova.addEventListener('click', () => {
    if (url) {
      window.open(url, '_blank');
      return;
    }
    if (parametri) pdfInPaginaNuova(c, parametri).catch(errore => mostraErrore(c, esito, errore));
  });
  const libera = () => {
    if (url) URL.revokeObjectURL(url);
    url = '';
    di = '';
  };
  return {
    // `senzaCopia` (dalla 0.61.0): la riga non ha la copia, si dice il caso
    // senza chiederla alla funzione.
    async mostra(quale, girata, descrizione, { allaGirata = null, collegamento = '', senzaCopia = false, id = '' } = {}) {
      dove.querySelector('#sf-pdf-di').innerHTML = descrizione;
      attuale = quale;
      if (postoScheda) postoScheda.innerHTML = `<${comandoScheda(id).apre} class="btn btn-secondario" id="sf-pdf-scheda">Apri la scheda</${comandoScheda(id).chiude}>`;
      tornaA = allaGirata;
      torna.classList.toggle('nascosto', !allaGirata);
      if (di === quale && url) return;
      const mio = ++turno;
      libera();
      cornice.classList.add('nascosto');
      cornice.removeAttribute('src');
      nuova.classList.add('nascosto');
      c.avviso(esito, 'Carico la fattura…', 'tenue');
      parametri = quale === girata ? { chiave: quale } : { chiave: quale, girata };
      try {
        if (senzaCopia) throw Object.assign(new Error('copia_assente'), { caso: 'copia_assente' });
        const blob = await c.chiama('copia', parametri, { binario: true });
        if (mio !== turno || !dove.isConnected) return;
        url = URL.createObjectURL(blob);
        di = quale;
        c.avviso(esito, '');
        cornice.src = url + PDF_PULITO;
        cornice.classList.remove('nascosto');
        nuova.classList.remove('nascosto');
      } catch (e) {
        if (mio !== turno || !dove.isConnected) return;
        const caso = CASI_COPIA[e.caso];
        if (!caso) {
          mostraErrore(c, esito, e);
          nuova.classList.remove('nascosto');
          return;
        }
        // «Troppo pesante» e «non PDF»: la funzione il file lo rifiuta; per
        // chi amministra il collegamento diretto, sotto la frase.
        const conDiretto = amministra || direttoPerTutti;
        const diretto = caso.pagina === 'diretto' && conDiretto ? c.copiaApribile(collegamento) : '';
        const frase = !conDiretto && FRASI_COPIA_CHI_VALIDA[e.caso] ? FRASI_COPIA_CHI_VALIDA[e.caso] : c.FRASI[e.caso];
        esito.innerHTML = `<p class="avviso avviso-${caso.tipo}" data-caso="${c.scappaHtml(e.caso)}">${c.scappaHtml(frase)}</p>${
          diretto ? `<a class="btn btn-secondario sf-v-pagina-nuova" id="sf-pdf-pagina" href="${c.scappaHtml(diretto)}" target="_blank" rel="noopener noreferrer">Apri in una pagina nuova</a>` : ''}`;
        nuova.classList.toggle('nascosto', caso.pagina !== 'funzione');
      }
    },
    libera() {
      turno += 1;
      libera();
      parametri = null;
      cornice.removeAttribute('src');
      cornice.classList.add('nascosto');
      nuova.classList.add('nascosto');
      c.avviso(esito, '');
    },
  };
}

function vistaDueColonne(el, c, opzioni) {
  const { amministra = false, conSchede = amministra, dallaRicerca = false } = opzioni;
  el.classList.add('vista-larga');
  el.classList.remove('vista-scorre');
  // La testa della pagina c'è sempre: con la finestra bassa ci salgono
  // Precedente e Successiva (V9, la b decisa alle 23:44).
  el.innerHTML = `
    <div class="sf-validazione sf-v-pc" id="sf-da-validare">
      ${conSchede ? schede(dallaRicerca ? 'ricerca' : 'girate', { amministra }) : '<div class="testa-pagina"><h1 class="titolo-pagina">Stato fatture</h1></div>'}
      <div id="sf-rq-avvisi"></div>
      <div class="sf-v-colonne sf-v-aperta" id="sf-colonne">
        <div class="sf-rq-colonna" id="sf-col-a">
          <div class="sf-rq" id="sf-rq-fattura"><section class="sf-v-destra" id="sf-destra" aria-label="Scheda della fattura"></section></div>
          <div class="sf-rq" id="sf-rq-righe"><div class="sf-v-scheda" id="sf-righe-posto"></div></div>
        </div>
        <div class="sf-rq-colonna" id="sf-col-b">
          <div class="sf-rq sf-rq-pdf" id="sf-rq-pdf"><section class="sf-v-fattura" id="sf-fattura-colonna" aria-label="La fattura"></section></div>
        </div>
      </div>
    </div>`;
  const colonne = el.querySelector('#sf-colonne');
  const destra = el.querySelector('#sf-destra');
  const colA = el.querySelector('#sf-col-a');
  const colB = el.querySelector('#sf-col-b');
  const postoRighe = el.querySelector('#sf-righe-posto');
  const colonnaPdf = el.querySelector('#sf-fattura-colonna');
  const testaPagina = el.querySelector('.testa-pagina');
  const pdf = creaColonnaPdf(colonnaPdf, c, { amministra });
  let scheda = null;
  const maniglie = larghezzeValidazione(colonne, colA, colB);
  // Riquadri spostabili (0.62.0, core/riquadri.js): «Fattura», «Righe» (con
  // «La tua validazione» attaccata) e «PDF», in due colonne. Base: la colonna
  // di 560 con Fattura e sotto Righe, il PDF a destra.
  const comandiRq = document.createElement('div');
  comandiRq.className = 'gruppo-pulsanti rq-comandi';
  comandiRq.id = 'sf-rq-comandi';
  testaPagina.append(comandiRq);
  const testoDi = sel => { const e = el.querySelector(sel); return e ? c.scappaHtml(e.textContent.trim()) : ''; };
  creaRiquadri({
    pagina: 'stato-fatture.scheda',
    contenitore: colonne,
    colonne: [{ id: 'a', el: colA }, { id: 'b', el: colB }],
    riquadri: [
      { id: 'fattura', nome: 'Fattura', el: el.querySelector('#sf-rq-fattura'), minimo: MINIME_VALIDAZIONE.scheda, riassunto: () => testoDi('#sf-scheda-fornitore') },
      { id: 'righe', nome: 'Righe', el: el.querySelector('#sf-rq-righe'), get minimo() { return maniglie.minimaScelte(); }, riassunto: () => testoDi('#sf-righe-riassunto') },
      { id: 'pdf', nome: 'PDF', el: el.querySelector('#sf-rq-pdf'), minimo: MINIME_VALIDAZIONE.pdf, riassunto: () => testoDi('#sf-pdf-di') },
    ],
    base: { riquadri: ['fattura', 'righe', 'pdf'], colonne: { a: ['fattura', 'righe'], b: ['pdf'] } },
    comandi: comandiRq,
    avvisi: el.querySelector('#sf-rq-avvisi'),
    dopo: () => maniglie.riadatta(),
    conPiuSpazio: conBarraDiPartenza,
  });
  // L'elenco nella barra, che segue da dove si arriva (V7, V8). Dalla ricerca
  // senza risultati in memoria (la finestra è passata dal telefono al PC) la
  // barra resta senza elenco e la scheda senza Precedente e Successiva.
  const posto = postoNellaBarra();
  let elenco = null;
  const comuni = {
    aperta: r => r.chiave === chiaveAperta,
    apri: r => apri(r.chiave),
    dopo: () => { if (scheda) scheda.aggiornaVicine(); },
  };
  if (posto && (!dallaRicerca || listaRicerca)) {
    const pezzo = document.createElement('div');
    pezzo.id = 'sf-elenco-pezzo';
    pezzo.className = 'sf-b-pezzo';
    posto.replaceChildren(pezzo);
    posto.hidden = false;
    elenco = dallaRicerca ? creaListaRisultati(pezzo, c, listaRicerca, comuni) : creaElenco(pezzo, c, { amministra, forma: 'barra', ...comuni });
  }
  function apri(chiave) {
    // Cambiata fattura sul posto, l'indirizzo non è più quello della fattura di prima.
    if (scheda) fissaIndirizzo();
    if (scheda) scheda.chiudi();
    pdf.libera();
    // Il riquadro «Righe» della fattura di prima si svuota subito: finché la
    // nuova non arriva, la sua validazione non deve restare visibile né
    // passare alla scheda nuova (revisore, 09/12).
    postoRighe.innerHTML = '';
    chiaveAperta = chiave;
    ricordaScheda();
    destra.innerHTML = `
      <div id="sf-scheda-fattura" class="sf-v-scheda">
        <div id="sf-esito" aria-live="polite"></div>
        <div id="sf-scheda-corpo"></div>
      </div>`;
    scheda = creaScheda(destra.querySelector('#sf-scheda-fattura'), c, {
      ...opzioni,
      chiave,
      telefono: false,
      testaPagina,
      postoRighe,
      vediPdf: (quale, descrizione, extra) => pdf.mostra(quale, chiave, descrizione, extra),
      vicine: elenco ? () => elenco.vicine(chiave) : null,
      vai: apri,
      dopoValida: (v, idPersona) => { if (elenco) elenco.validata(chiave, idPersona, v); },
      dopoGiro: () => { if (elenco) elenco.carica(); },
      pronta: scheda ? null : opzioni.pronta,
    });
    scheda.carica();
    if (elenco) elenco.ridisegna();
    colA.scrollTop = 0;
    maniglie.riadatta();
    // La riga aperta si vede nella barra (Successiva può portare oltre il bordo).
    const riga = posto && posto.querySelector('[aria-current="true"]');
    if (riga) riga.scrollIntoView({ block: 'nearest' });
  }
  apri(chiaveAperta);
  if (elenco) elenco.carica();
}

// --- Le larghezze a trascinamento (dalla 0.61.0) ------------------------------------
// Francesco, 08/12/2026: «devo poter gestire la larghezza delle varie colonne a
// piacimento con un drag molto semplice». Le minime del Designer (08/12 20:34):
// elenco 320, scheda 440, PDF 420; i massimi lasciano alle altre la minima,
// quindi niente scorrimento orizzontale. Dalla 0.62.0 (V7) l'elenco sta nella
// barra: resta la maniglia fra la scheda e il PDF.
// `scelte` (Designer, 29/12/2026 17:48): la colonna con «La tua validazione» tiene
// «Va bene», «Da rivedere» e «Non va bene» su una riga, se no «Valida» scende sotto
// il bordo. Il conto: tre pulsanti da 139 («Non va bene» 92, segno 16, stacco 8,
// bordi e margini 24), due stacchi da 8, 34 di scheda, 15 di barra di scorrimento.
export const MINIME_VALIDAZIONE = { elenco: 320, scheda: 440, scelte: 488, pdf: 420 };
const STACCO_VALIDAZIONE = 16;
function larghezzeValidazione(colonne, destra, pdf) {
  const M = MINIME_VALIDAZIONE;
  const w = x => x.getBoundingClientRect().width;
  const si = x => !x.classList.contains('nascosto') && x.getClientRects().length > 0 && w(x) > 0;
  colonne.style.position = 'relative';
  // Scheda con le scelte su una riga e PDF alla sua minima, coi margini della pagina (32 per lato): la barra allargata a
  // mano lascia questo spazio.
  chiediPaginaMinima(M.scelte + STACCO_VALIDAZIONE + M.pdf + 64);
  const spazioScheda = () => w(colonne) - STACCO_VALIDAZIONE - M.pdf;
  // Sotto i 1.204 px di finestra le due minime non ci stanno insieme: la scheda scende fino a 440, come prima.
  const minimaScelte = () => stringi(spazioScheda(), M.scheda, M.scelte);
  const conScheda = creaManiglia(colonne, {
    vista: 'validazione', nome: 'scheda', colonna: () => destra,
    applica: px => (px === null ? colonne.style.removeProperty('--sf-larg-scheda') : colonne.style.setProperty('--sf-larg-scheda', `${Math.round(px)}px`)),
    bordo: () => (si(destra) && si(pdf) ? destra.getBoundingClientRect().right - colonne.getBoundingClientRect().left + STACCO_VALIDAZIONE / 2 : null),
    minimo: minimaScelte,
    massimo: spazioScheda,
    osserva: [destra, pdf],
  });
  return {
    minimaScelte,
    riadatta() {
      conScheda.riadatta();
    },
  };
}

// --- La scheda (V2) ----------------------------------------------------------------
function creaScheda(radice, c, {
  amministra = false, persona = '', idPersona = '', chiave, telefono = false, dopoValida = () => {}, dopoGiro = () => {},
  vediPdf = null, vicine = null, vai = null, testaPagina = null, postoRighe = null, conSchede: conRicerca = amministra, pronta = null,
}) {
  const corpo = radice.querySelector('#sf-scheda-corpo');
  const ancora = () => radice.isConnected;
  // Da PC (riquadri spostabili, 0.62.0) le righe con «La tua validazione», lo
  // storico e le precedenti stanno in un riquadro loro, `postoRighe`: ogni
  // ricerca dentro la scheda guarda in tutti e due i posti.
  const trova = sel => radice.querySelector(sel) || (postoRighe ? postoRighe.querySelector(sel) : null);
  const trovaTutti = sel => [...radice.querySelectorAll(sel), ...(postoRighe ? postoRighe.querySelectorAll(sel) : [])];
  // Precedente e Successiva: in cima alla scheda; con la finestra bassa (fino a
  // 800 px) nella testa della pagina, accanto al titolo (V9, la b).
  let navEl = null;
  const bassa = testaPagina && window.matchMedia ? window.matchMedia('(max-height: 800px)') : null;
  function mettiNaviga() {
    if (!navEl) return;
    const su = Boolean(bassa && bassa.matches);
    navEl.classList.toggle('sf-v-naviga-testa', su);
    if (su && navEl.parentNode !== testaPagina) testaPagina.insertBefore(navEl, testaPagina.querySelector('.titolo-pagina') ? testaPagina.querySelector('.titolo-pagina').nextSibling : testaPagina.firstChild);
    if (!su && navEl.parentNode !== corpo) corpo.prepend(navEl);
  }
  const alCambioAltezza = () => {
    if (!ancora()) { bassa.removeEventListener('change', alCambioAltezza); return; }
    mettiNaviga();
  };
  if (bassa) bassa.addEventListener('change', alCambioAltezza);
  const togliNaviga = () => { if (navEl && navEl.parentNode && navEl.parentNode !== corpo) navEl.remove(); navEl = null; };
  let dati = null;
  let chiudiPannello = () => {};
  const conPdf = Boolean(vediPdf);

  function testaHtml(s) {
    const f = s.fattura;
    const girate = s.girate || [];
    const mia = girate.find(g => g.mia);
    // «girata il … · Va bene il …», nell'ordine in cui sono successe (Designer, 08/12 16:15).
    const girataHtml = g => {
      const v = g.validazione;
      const esito = v && v.esito
        ? `${esitoHtml(c, v, { data: false })}${v.quando ? ` <span class="sf-v-girata-il">il ${giornoIt(v.quando)}</span>` : ''}`
        : esitoHtml(c, null);
      return `<strong>${c.scappaHtml(g.persona)}</strong> <span class="sf-v-girata-il">girata il ${giornoIt(g.giratoIl)} ·</span> ${esito}`;
    };
    const dato = (etichetta, valore) => `<div class="sf-v-dato"><span class="sf-v-dato-nome">${etichetta}</span><span class="sf-v-dato-valore">${valore}</span></div>`;
    const copia = c.copiaApribile(f.fattura);
    // Col PDF accanto «Apri la fattura» esce dalla testa: sopra il PDF c'è
    // «Apri in una pagina nuova» (Designer, 08/12 16:15). Al telefono resta.
    const comandi = [
      copia && !conPdf ? '<button type="button" class="btn btn-secondario" id="sf-apri-fattura">Apri la fattura</button>' : '',
      amministra && !telefono ? '<button type="button" class="btn btn-secondario" id="sf-gira-apri">Gira a&hellip;</button>' : '',
    ].join('');
    return `
      <section class="scheda sf-v-testa" aria-labelledby="sf-scheda-fornitore">
        <p class="sf-v-cantiere">${conRicerca ? commesseCollegate(f.commesse || f.commessa || 'Senza cantiere', 'sf-nesso') : c.scappaHtml(f.commesse || f.commessa || 'Senza cantiere')}</p>
        <h2 id="sf-scheda-fornitore">${c.scappaHtml(f.fornitore)}</h2>
        <div class="sf-v-dati">
          ${dato('Numero', c.scappaHtml(f.numero || '—'))}
          ${dato('Data', c.dataIt(f.data) || '—')}
          ${dato('Importo', `<strong class="sf-v-cifre">${c.euro(f.totale)}</strong>`)}
          ${f.stato ? `<div class="sf-v-dato sf-v-dato-stato"><span class="sf-v-dato-nome">Stato</span><span class="sf-v-dato-valore">${pillolaStato(c, f.stato)}</span></div>` : ''}
        </div>
        ${!amministra && mia ? `
        <div class="sf-v-giro" id="sf-giro-mio">
          <p class="sf-v-giro-chi">Girata da ${c.scappaHtml(mia.giratoDa || 'Francesco')} il ${giornoIt(mia.giratoIl)}</p>
          ${mia.notaGiro ? `<p class="sf-v-giro-nota">${c.scappaHtml(mia.notaGiro)}</p>` : ''}
        </div>` : ''}
        ${amministra ? `
        <div class="sf-v-girata-a" id="sf-girate">
          <h3 class="sf-v-sotto-titolo">Girata a</h3>
          ${girate.length === 0 ? '<p class="tenue">Non è girata a nessuno.</p>' : `<ul class="sf-v-girate">${girate.map(g => `<li>${girataHtml(g)}</li>`).join('')}</ul>`}
        </div>` : ''}
        ${comandi ? `<div class="gruppo-pulsanti sf-v-testa-comandi">${comandi}</div>` : ''}
        ${amministra && telefono ? '<p class="tenue" id="sf-gira-pc">Le fatture si girano dal PC.</p>' : ''}
        <div id="sf-gira-fatto" aria-live="polite"></div>
      </section>`;
  }

  function validaHtml(s) {
    const mie = (s.storico || []).filter(v => (amministra ? v.persona === persona : v.mia));
    const ultima = mie[0];
    const destra = ultima ? `<span class="sf-v-ultima">Ultima: ${esitoHtml(c, ultima, { ora: true })}</span>` : `<span class="sf-v-ultima">${esitoHtml(c, null)}</span>`;
    return `
      <section class="scheda sf-v-valida" id="sf-valida-scheda" aria-labelledby="sf-valida-titolo">
        <div class="sf-v-valida-testa"><h3 id="sf-valida-titolo">La tua validazione</h3>${destra}</div>
        <div id="sf-valida-fatto" aria-live="polite"></div>
        <form id="sf-valida" novalidate>
          <div class="selettore-tema sf-v-scelte" role="radiogroup" aria-labelledby="sf-valida-titolo" id="sf-scelte">
            ${ESITI.map(e => `<button type="button" role="radio" aria-checked="false" data-esito="${e}">${quadro(CLASSE_ESITO[e])}<span class="sf-v-scelta-parola">${e}</span></button>`).join('')}
          </div>
          <div id="sf-scelte-errore" aria-live="polite"></div>
          <div class="campo sf-v-nota">
            <label for="sf-valida-nota">Nota</label>
            <textarea id="sf-valida-nota" rows="3" placeholder="Facoltativa"></textarea>
            <div class="sf-v-nota-sotto"><div id="sf-nota-errore" aria-live="polite"></div><span class="sf-v-conta nascosto" id="sf-conta-nota"></span></div>
          </div>
          <button class="btn btn-primario sf-v-valida-invia" id="sf-valida-invia" type="submit">Valida</button>
          <div id="sf-valida-esito" aria-live="polite"></div>
        </form>
      </section>`;
  }

  function storicoHtml(s) {
    const storico = s.storico || [];
    if (storico.length === 0) return '';
    return `
      <section class="scheda sf-v-storico" id="sf-storico" aria-labelledby="sf-storico-titolo">
        <h3 id="sf-storico-titolo">Validazioni <span class="sf-v-numero">${storico.length}</span></h3>
        <ol class="sf-v-storico-voci">${storico.map((v, i) => `
          <li class="${i === 0 ? 'sf-v-storico-ultima' : 'sf-v-storico-prima'}">
            <p class="sf-v-storico-riga">${i === 0 ? '<strong>Ultima</strong> ' : ''}${esitoHtml(c, v, { data: false })} <span class="sf-v-storico-chi">${c.scappaHtml(v.persona)} · ${oraIt(v.quando)}</span></p>
            ${v.nota ? `<p class="sf-v-storico-nota">${c.scappaHtml(v.nota)}</p>` : ''}
          </li>`).join('')}</ol>
      </section>`;
  }

  function precedentiHtml(s) {
    const precedenti = s.precedenti || [];
    const riga = n => (n === 0 ? 'Nessuna fattura precedente' : `${n === 1 ? '1 fattura' : `${n} fatture`}`);
    const voce = (p, i) => `
      <li class="sf-v-prec${i >= PRECEDENTI_SUBITO ? ' sf-v-prec-oltre nascosto' : ''}">
        <span class="sf-v-prec-numero">${collegamento(p.numero || '—', amministra ? hrefScheda(p.id) : '', 'sf-nesso')}</span>
        <span class="sf-v-prec-data">${c.dataIt(p.data) || '—'}</span>
        <span class="sf-v-prec-importo">${c.euro(p.totale)}</span>
        <span class="sf-v-prec-stato">${pillolaStato(c, p.stato)}</span>
        <span class="sf-v-prec-azione">${c.copiaApribile(p.fattura) ? `<button type="button" class="btn btn-secondario sf-v-prec-apri" data-chiave="${c.scappaHtml(p.chiave)}">Apri la fattura</button>` : ''}</span>
      </li>`;
    return `
      <section class="scheda sf-v-precedenti" id="sf-precedenti" aria-labelledby="sf-precedenti-titolo">
        <h3 id="sf-precedenti-titolo">Fatture precedenti di ${c.scappaHtml(s.fattura.fornitore)}</h3>
        <p class="sf-v-prec-quante">${riga(precedenti.length)} · ultimi due anni e le aperte</p>
        ${precedenti.length ? `<ul class="sf-v-prec-elenco sf-precedenti">${precedenti.map(voce).join('')}</ul>` : ''}
        ${precedenti.length > PRECEDENTI_SUBITO ? `<button type="button" class="btn btn-secondario sf-v-altre" id="sf-prec-altre">Mostra le altre ${precedenti.length - PRECEDENTI_SUBITO}</button>` : ''}
      </section>`;
  }

  // «‹ Precedente» e «Successiva ›»: nell'ordine dell'elenco (Francesco, 08/12).
  const navigaHtml = () => (vicine ? `
      <nav class="sf-v-naviga" aria-label="Fatture dell'elenco">
        <button type="button" class="btn btn-secondario" id="sf-prima" disabled>&lsaquo; Precedente</button>
        <span class="sf-v-posizione" id="sf-posizione"></span>
        <button type="button" class="btn btn-secondario" id="sf-dopo" disabled>Successiva &rsaquo;</button>
      </nav>` : '');
  function aggiornaVicine() {
    if (!vicine || !ancora()) return;
    const v = vicine();
    if (!navEl) return;
    const prima = navEl.querySelector('#sf-prima');
    const dopoB = navEl.querySelector('#sf-dopo');
    if (prima) { prima.disabled = !v.prima; prima.dataset.chiave = v.prima; }
    if (dopoB) { dopoB.disabled = !v.dopo; dopoB.dataset.chiave = v.dopo; }
    // «1 di 3 da fare» in mezzo (ritorno del Designer, 08/12 15:45).
    const pos = navEl.querySelector('#sf-posizione');
    if (pos) pos.textContent = v.daFare && v.fatta ? `${v.rimaste} da fare` : v.posizione ? `${v.posizione} di ${v.totale}${v.daFare ? ' da fare' : ''}` : '';
  }

  function disegna(s) {
    dati = s;
    togliNaviga();
    const sotto = `
      ${righeHtml(c, s, { telefono })}
      ${persona ? validaHtml(s) : ''}
      ${storicoHtml(s)}
      ${precedentiHtml(s)}`;
    corpo.innerHTML = `
      ${navigaHtml()}
      ${testaHtml(s)}
      ${postoRighe ? '' : sotto}`;
    if (postoRighe) postoRighe.innerHTML = sotto;
    navEl = corpo.querySelector('.sf-v-naviga');
    collega();
    mettiNaviga();
    aggiornaVicine();
  }

  const descrizioneDi = quale => {
    if (quale === chiave) return `Fattura ${c.scappaHtml(dati.fattura.numero || '—')}`;
    const p = (dati.precedenti || []).find(x => x.chiave === quale) || {};
    return `Fattura precedente ${c.scappaHtml(p.numero || '—')} · ${c.dataIt(p.data)}`;
  };

  // Il PDF dal server (azione `copia`), dopo il controllo del giro. Per una
  // precedente si manda anche la fattura girata (`girata`). Da PC va nella
  // colonna accanto; al telefono si apre a parte.
  async function apriPdf(quale) {
    const precedente = quale !== chiave;
    if (conPdf) {
      const collegamento = precedente ? ((dati.precedenti || []).find(x => x.chiave === quale) || {}).fattura : dati.fattura.fattura;
      vediPdf(quale, descrizioneDi(quale), { allaGirata: precedente ? () => apriPdf(chiave) : null, collegamento });
      return;
    }
    // Al telefono la fattura si apre a parte, sempre dalla funzione.
    try {
      await pdfInPaginaNuova(c, precedente ? { chiave: quale, girata: chiave } : { chiave: quale });
    } catch (e) {
      if (!ancora()) return;
      const frase = !amministra && FRASI_COPIA_CHI_VALIDA[e.caso] ? FRASI_COPIA_CHI_VALIDA[e.caso] : '';
      mostraErrore(c, trova('#sf-esito'), e, frase);
    }
  }

  function collega() {
    for (const id of ['#sf-prima', '#sf-dopo']) {
      const b = trova(id);
      if (b && vai) b.addEventListener('click', () => { if (b.dataset.chiave) vai(b.dataset.chiave); });
    }
    const apriFattura = trova('#sf-apri-fattura');
    if (apriFattura) apriFattura.addEventListener('click', () => apriPdf(chiave));
    // Una precedente si apre con lo stesso elenco accanto.
    for (const a of trovaTutti('.sf-v-prec-numero a')) {
      a.addEventListener('click', ev => {
        const p = (dati.precedenti || []).find(x => hrefScheda(x.id) === a.getAttribute('href'));
        if (!p || !clicSemplice(ev)) return;
        ev.preventDefault();
        apriScheda(p.chiave, c.naviga, { ricerca: daRicerca, lista: listaRicerca });
      });
    }
    for (const b of trovaTutti('.sf-v-prec-apri')) b.addEventListener('click', () => apriPdf(b.dataset.chiave));
    collegaRighe(postoRighe || radice);
    const altre = trova('#sf-prec-altre');
    if (altre) {
      altre.addEventListener('click', () => {
        for (const li of trovaTutti('.sf-v-prec-oltre')) li.classList.remove('nascosto');
        altre.remove();
      });
    }
    if (persona) collegaValida();
    const gira = trova('#sf-gira-apri');
    if (gira) gira.addEventListener('click', () => apriPannello(gira));
  }

  // --- «Valida» ---------------------------------------------------------------------
  // Lo stesso idEvento finché la richiesta non riesce: un secondo clic dopo un
  // errore di rete non scrive una riga in più (il server la riconosce).
  function collegaValida() {
    const modulo = trova('#sf-valida');
    const nota = trova('#sf-valida-nota');
    const scelte = trova('#sf-scelte');
    const conta = trova('#sf-conta-nota');
    let scelto = '';
    let idEvento = nuovoId();
    const nuovo = () => { idEvento = nuovoId(); };
    const pulisci = (id, campo) => {
      c.avviso(trova(id), '');
      if (campo) campo.classList.remove('sf-v-in-errore');
    };
    for (const b of scelte.querySelectorAll('[role="radio"]')) {
      b.addEventListener('click', () => {
        scelto = b.dataset.esito;
        for (const x of scelte.querySelectorAll('[role="radio"]')) x.setAttribute('aria-checked', String(x === b));
        // Con «Non va bene» la nota serve (R60): il segnaposto non la dice «Facoltativa» (collaudo mobile 0.62.0).
        if (nota) nota.placeholder = scelto === 'Non va bene' ? 'Obbligatoria' : 'Facoltativa';
        pulisci('#sf-scelte-errore', scelte);
        nuovo();
      });
    }
    // Frecce dentro il gruppo, come un radiogroup.
    scelte.addEventListener('keydown', e => {
      if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return;
      const tasti = [...scelte.querySelectorAll('[role="radio"]')];
      const i = tasti.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      const dopo = tasti[(i + (['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : tasti.length - 1)) % tasti.length];
      dopo.focus();
      dopo.click();
    });
    nota.addEventListener('input', () => {
      const n = nota.value.length;
      conta.textContent = `${n} / ${NOTA_MAX}`;
      conta.classList.toggle('nascosto', n <= NOTA_AVVISO);
      conta.classList.toggle('sf-v-conta-oltre', n > NOTA_MAX);
      if (n <= NOTA_MAX) pulisci('#sf-nota-errore', nota);
      nuovo();
    });
    modulo.addEventListener('submit', async evento => {
      evento.preventDefault();
      const esitoEl = trova('#sf-valida-esito');
      c.avviso(esitoEl, '');
      let fermo = false;
      if (!scelto) {
        c.avviso(trova('#sf-scelte-errore'), c.FRASI.esito_mancante, 'errore');
        scelte.classList.add('sf-v-in-errore');
        fermo = true;
      }
      if (nota.value.trim().length > NOTA_MAX) {
        c.avviso(trova('#sf-nota-errore'), c.FRASI.nota_lunga, 'errore');
        nota.classList.add('sf-v-in-errore');
        fermo = true;
      } else if (scelto === 'Non va bene' && !nota.value.trim()) {
        // R60: un «Non va bene» muto non dice a nessuno cosa correggere.
        c.avviso(trova('#sf-nota-errore'), c.FRASI.nota_mancante, 'errore');
        nota.classList.add('sf-v-in-errore');
        fermo = true;
      }
      if (fermo) return;
      const pulsante = trova('#sf-valida-invia');
      pulsante.disabled = true;
      try {
        const r = await c.chiama('valida', { chiave, esito: scelto, nota: nota.value.trim(), idEvento });
        if (!ancora()) return;
        nuovo();
        dopoValida({ esito: scelto, nota: nota.value.trim(), quando: r.quando }, idPersona || (dati.girate || []).find(g => g.mia)?.idPersona);
        await carica({ validata: true });
      } catch (e) {
        if (!ancora()) return;
        // Per chi valida una frase sola quando il salvataggio non va (testo
        // approvato l'08/12); Francesco legge il caso preciso.
        const delServer = /^validazioni_|^errore_validazioni$/.test(e.caso || '');
        mostraErrore(c, esitoEl, e, !amministra && delServer ? c.FRASI.validazione_non_salvata : '');
      } finally {
        if (pulsante.isConnected) pulsante.disabled = false;
      }
    });
  }

  // Dopo «Valida» il riquadro si chiude su sé stesso: «Ultima:» col nuovo
  // esito, l'avviso «Validazione salvata.» e «Valida di nuovo».
  // `annullata`: si richiude senza un salvataggio nuovo, quindi senza l'avviso.
  function chiudiValida({ annullata = false } = {}) {
    const modulo = trova('#sf-valida');
    if (!modulo) return;
    modulo.classList.add('nascosto');
    trova('#sf-valida-fatto').innerHTML = `
      ${annullata ? '' : '<p class="avviso avviso-info sf-v-fatto"><svg class="sf-v-fatto-spunta" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M4 12.5l5 5 11-11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>Validazione salvata.</p>'}
      <button type="button" class="btn btn-secondario sf-v-di-nuovo" id="sf-valida-di-nuovo">Valida di nuovo</button>`;
    trova('#sf-valida-di-nuovo').addEventListener('click', () => {
      trova('#sf-valida-fatto').innerHTML = '';
      modulo.classList.remove('nascosto');
      // «Annulla» accanto a «Valida» (rilievo 61): si torna alla validazione
      // salvata senza toccarla.
      if (!modulo.querySelector('#sf-valida-annulla')) {
        modulo.querySelector('#sf-valida-invia').insertAdjacentHTML('afterend', '<button type="button" class="btn btn-secondario sf-v-annulla" id="sf-valida-annulla">Annulla</button>');
        modulo.querySelector('#sf-valida-annulla').addEventListener('click', () => chiudiValida({ annullata: true }));
      }
      const primo = modulo.querySelector('[role="radio"]');
      if (primo) primo.focus();
    });
  }

  // La bozza della validazione: { aperta, esito, nota, diNuovo } o null.
  function leggiBozza() {
    const modulo = trova('#sf-valida');
    if (!modulo) return null;
    const scelta = modulo.querySelector('[role="radio"][aria-checked="true"]');
    const nota = modulo.querySelector('#sf-valida-nota');
    return {
      aperta: !modulo.classList.contains('nascosto'),
      diNuovo: Boolean(modulo.querySelector('#sf-valida-annulla')),
      esito: scelta ? scelta.dataset.esito : '',
      nota: nota ? nota.value : '',
    };
  }
  function rimettiBozza(b) {
    const modulo = trova('#sf-valida');
    if (!modulo) return;
    if (!b.aperta) {
      chiudiValida({ annullata: true });
      return;
    }
    if (b.diNuovo) {
      chiudiValida({ annullata: true });
      trova('#sf-valida-di-nuovo').click();
    }
    if (b.esito) {
      const tasto = [...modulo.querySelectorAll('[role="radio"]')].find(x => x.dataset.esito === b.esito);
      if (tasto) tasto.click();
    }
    if (b.nota) {
      const nota = modulo.querySelector('#sf-valida-nota');
      nota.value = b.nota;
      nota.dispatchEvent(new Event('input'));
    }
  }

  // --- «Gira a…» (V3): pannello da destra, solo da PC ---------------------------------
  function apriPannello(daDove) {
    chiudiPannello();
    const f = dati.fattura;
    const gia = new Map((dati.girate || []).map(g => [g.idPersona, g]));
    const pannello = document.createElement('div');
    pannello.className = 'sf-v-pannello';
    pannello.id = 'sf-gira-pannello';
    pannello.setAttribute('role', 'dialog');
    pannello.setAttribute('aria-modal', 'false');
    pannello.setAttribute('aria-labelledby', 'sf-gira-titolo');
    pannello.innerHTML = `
      <form id="sf-gira" class="sf-v-pannello-modulo" novalidate>
        <div class="sf-v-pannello-corpo">
          <h2 id="sf-gira-titolo">Gira a&hellip;</h2>
          <p class="sf-v-pannello-di">${c.scappaHtml(f.fornitore)} · ${c.scappaHtml(f.numero || '—')} · ${c.euro(f.totale)}</p>
          <div class="campo"><label for="sf-gira-persona">A chi</label><select id="sf-gira-persona" disabled><option value="">Carico le persone&hellip;</option></select></div>
          <div id="sf-gira-esito" aria-live="polite"></div>
          <div class="campo"><label for="sf-gira-nota">Nota</label><textarea id="sf-gira-nota" rows="3" placeholder="Facoltativa"></textarea></div>
          <div id="sf-gira-nota-errore" aria-live="polite"></div>
        </div>
        <div class="sf-v-pannello-barra">
          <button type="button" class="btn btn-secondario" id="sf-gira-annulla">Annulla</button>
          <button type="submit" class="btn btn-primario" id="sf-gira-invia" disabled>Gira la fattura</button>
        </div>
      </form>`;
    document.body.appendChild(pannello);
    document.documentElement.classList.add('sf-v-con-pannello');
    const scelta = pannello.querySelector('#sf-gira-persona');
    const nota = pannello.querySelector('#sf-gira-nota');
    const pulsante = pannello.querySelector('#sf-gira-invia');
    const esitoEl = pannello.querySelector('#sf-gira-esito');
    let idEvento = nuovoId();
    const nuovo = () => { idEvento = nuovoId(); };
    let persone = [];
    // Esc chiude (col menu aperto, Esc chiude prima il menu: il browser non
    // passa il tasto alla pagina).
    const esc = e => {
      if (e.key === 'Escape') chiudiPannello();
    };
    chiudiPannello = (fuoco = true) => {
      document.removeEventListener('keydown', esc);
      pannello.remove();
      document.documentElement.classList.remove('sf-v-con-pannello');
      chiudiPannello = () => {};
      if (fuoco && daDove && daDove.isConnected) daDove.focus();
    };
    document.addEventListener('keydown', esc);
    pannello.querySelector('#sf-gira-annulla').addEventListener('click', () => chiudiPannello());
    // Già girata a quella persona: la frase sotto il menu e «Gira la fattura» spento.
    const controlla = () => {
      nuovo();
      const g = gia.get(scelta.value);
      if (g) {
        c.avviso(esitoEl, c.fraseCorta({ caso: 'gia_girata', persona: g.persona, giratoIl: g.giratoIl }), 'errore');
        scelta.classList.add('sf-v-in-errore');
      } else {
        c.avviso(esitoEl, '');
        scelta.classList.remove('sf-v-in-errore');
      }
      pulsante.disabled = !scelta.value || Boolean(g);
    };
    scelta.addEventListener('change', controlla);
    nota.addEventListener('input', () => {
      nuovo();
      if (nota.value.length <= NOTA_MAX) c.avviso(pannello.querySelector('#sf-gira-nota-errore'), '');
    });
    c.chiama('validatori').then(r => {
      if (!pannello.isConnected) return;
      // R62 (prova a occhi nuovi, 2° giro): non si gira una fattura a sé stessi.
      const io = (statoAccesso() || {}).persona;
      persone = (r.persone || []).filter(p => !(io && io.id && p.id === io.id));
      scelta.innerHTML = persone.length === 0 ? '<option value="">Nessuno ha la validazione accesa</option>'
        : `<option value="">Scegli&hellip;</option>${persone.map(p => `<option value="${c.scappaHtml(p.id)}">${c.scappaHtml(p.firma)}${gia.has(p.id) ? ' · già girata' : ''}</option>`).join('')}`;
      scelta.disabled = persone.length === 0;
      scelta.focus();
    }).catch(e => {
      if (!pannello.isConnected) return;
      scelta.innerHTML = '<option value="">Elenco non disponibile</option>';
      mostraErrore(c, esitoEl, e);
    });
    pannello.querySelector('#sf-gira').addEventListener('submit', async evento => {
      evento.preventDefault();
      if (!scelta.value || gia.has(scelta.value)) return;
      if (nota.value.trim().length > NOTA_MAX) {
        c.avviso(pannello.querySelector('#sf-gira-nota-errore'), c.FRASI.nota_lunga, 'errore');
        return;
      }
      pulsante.disabled = true;
      try {
        const r = await c.chiama('gira', { chiave, persona: scelta.value, nota: nota.value.trim(), idEvento });
        if (!pannello.isConnected) return;
        nuovo();
        chiudiPannello(false);
        await carica({ girata: `Girata ${aDavanti(r.persona)} ${r.persona}.` });
        dopoGiro();
      } catch (e) {
        if (!pannello.isConnected) return;
        mostraErrore(c, esitoEl, e);
        if (e.caso === 'gia_girata') scelta.classList.add('sf-v-in-errore');
        else pulsante.disabled = false;
      }
    });
  }

  async function carica({ validata = false, girata = '' } = {}) {
    const esito = trova('#sf-esito');
    if (!dati) c.avviso(esito, 'Carico la fattura…', 'tenue');
    try {
      const s = pronta || await c.chiama('scheda', { chiave });
      pronta = null;
      if (!ancora()) return;
      if (chiave === chiaveAperta) fissaIndirizzo(s.fattura.id);
      c.avviso(esito, '');
      const prima = !dati;
      // La validazione a metà non si perde quando la scheda si ridisegna dopo
      // «Gira a…» (dalla 0.62.0, prova a occhi nuovi, rilievo 61): scelta, nota
      // e riquadro chiuso o aperto tornano com'erano. Dopo «Valida» no: è salvata.
      const bozza = validata ? null : leggiBozza();
      disegna(s);
      if (bozza) rimettiBozza(bozza);
      // Da PC la fattura si vede da subito, accanto (Francesco, 08/12).
      if (prima && conPdf) apriPdf(chiave);
      if (validata) chiudiValida();
      if (girata) {
        const dove = trova('#sf-gira-fatto');
        dove.innerHTML = `<p class="avviso avviso-info sf-v-fatto"><svg class="sf-v-fatto-spunta" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M4 12.5l5 5 11-11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>${c.scappaHtml(girata)}</p>`;
        const g = trova('#sf-gira-apri');
        if (g) g.focus();
      }
    } catch (e) {
      if (!ancora()) return;
      // «Non girata a te», modulo spento, persona disattivata: l'avviso prende il
      // posto della scheda.
      corpo.innerHTML = '';
      if (postoRighe) postoRighe.innerHTML = '';
      mostraErrore(c, esito, e);
    }
  }

  return {
    carica,
    aggiornaVicine,
    chiudi() {
      chiudiPannello(false);
      togliNaviga();
      if (bassa) bassa.removeEventListener('change', alCambioAltezza);
    },
  };
}
