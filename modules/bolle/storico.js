// Bolle inviate: calendario del mese, elenco del giorno o del mese scelto,
// apertura della foto. Legge il registro locale del dispositivo, che
// sopravvive alla potatura delle immagini a piena risoluzione.
import { impostazioniApp, scappaHtml, vistaSenzaFirma } from '../../core/impostazioni.js';
import { moduloAcceso, registrato } from '../../core/accesso.js';
import { pulisciParametri } from '../../core/router.js';
import { CANTIERI, etichettaCantiere } from '../../core/cantieri.js';
import { etichettaFaseOLotto, sincronizzaLivelli, campiLivelli, faseDaRivedere } from '../../core/anagrafica.js';
import { fraseFaseDaRivedere } from '../../core/errori.js';
import { collegaGesto, collegaTasti } from '../../core/scorrimento.js';
import * as coda from './coda.js';
import * as invio from './invio.js';
import { chiama as chiamaMagazzino } from '../magazzino/servizio.js';
import {
  sostitutaDi, riquadroGiaCorretta, valutaCorrezione, fraseTutteLePagine, fraseNonArrivata, fraseSenzaFoto,
} from './correzione.js';
import { leggiInviiDalServer, storicoServerDisponibile, msDa, mettiComandoCaso } from '../../core/storico-server.js';

// Il foglio del modulo: sta qui perché «Bolle inviate» si apre anche da sola, dall'indirizzo.
export function assicuraStile() {
  if (!document.getElementById('stile-bolle')) {
    const collegamento = document.createElement('link');
    collegamento.id = 'stile-bolle';
    collegamento.rel = 'stylesheet';
    collegamento.href = './modules/bolle/bolle.css';
    document.head.appendChild(collegamento);
  }
}

// --- Gli indirizzi (30/12/2026) ---------------------------------------------------
// Una bolla ha due pagine: qui, nello storico del telefono che l'ha mandata, e nel
// Magazzino, dove c'è la foto originale. La chiave è la stessa, l'IdClient dell'invio.
export const indirizzoBolla = idClient => `#/bolle/storico?bolla=${encodeURIComponent(idClient)}`;

export const ROTTA_MAGAZZINO = '#/magazzino';
export const conMagazzino = () => registrato() && moduloAcceso('magazzino');
export const indirizzoBolleArrivate = cantiere => (cantiere
  ? `${ROTTA_MAGAZZINO}/${encodeURIComponent(cantiere)}/bolle` : ROTTA_MAGAZZINO);

// Le bolle di un cantiere nel Magazzino, per IdClient: una lettura vale un minuto, così
// scorrendo le bolle di una giornata non se ne fa una per bolla.
const VALE_MS = 60000;
const lette = new Map();
function bolleNelMagazzino(commessa) {
  const gia = lette.get(commessa);
  if (gia && Date.now() - gia.quando < VALE_MS) return gia.promessa;
  const promessa = chiamaMagazzino('bolle', { commessa })
    .then(({ bolle }) => new Map((bolle || []).filter(b => b.idClient && b.id).map(b => [b.idClient, b.id])));
  lette.set(commessa, { quando: Date.now(), promessa });
  promessa.catch(() => lette.delete(commessa));
  return promessa;
}

// La pagina di questa bolla nel Magazzino, o '' se non si può dire che c'è.
async function indirizzoNelMagazzino({ commessa, idClient }) {
  if (!commessa || !conMagazzino() || navigator.onLine === false) return '';
  const id = await bolleNelMagazzino(commessa).then(m => m.get(idClient), () => 0);
  return id ? `${indirizzoBolleArrivate(commessa)}?bolla=${id}` : '';
}

// Un tocco che apre altrove (altra scheda, altra finestra) lo fa il browser.
const apreAltrove = e => e.ctrlKey || e.metaKey || e.shiftKey || e.altKey;

// Lo storico vuoto si rilegge dal server da solo una volta per apertura
// dell'app (dalla 0.46.0): un telefono che non ha mai mandato bolle non deve
// chiedere al server a ogni ingresso nello storico. «Ricarica dal server» lo
// chiede sempre.
let rilettoDaSolo = false;

const GIORNI = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
  'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

let radice = null;
let righe = [];
let urlAperti = [];
// Mese mostrato dal calendario e giorno selezionato ('' = tutto il mese).
let mese = new Date();
let giornoScelto = '';
let commessaScelta = '';
// Le righe nell'ordine in cui l'elenco le mostra, e quella aperta nel visore:
// lo scorrimento (dalla 0.41.0) va da una all'altra di QUESTE, cioè dentro
// l'elenco che si sta guardando — giorno o mese, col filtro del cantiere.
let mostrate = [];
let aperta = -1;
// Ogni apertura ha un numero: con scorrimenti rapidi una lettura lenta della
// bolla di prima non deve sovrascrivere quella di adesso.
let aperturaInCorso = 0;
// Lo scollegamento dei tasti freccia del visore: la pagina si ridisegna e ne nasce uno nuovo.
let fermaTasti = () => {};

// Il gesto e i tasti freccia stanno in core/scorrimento.js, comuni al visore
// delle foto (dalla 0.66.6): soglie, bordi e zoom sono lì, con le loro ragioni.

function iso(data) {
  return data.toLocaleDateString('sv-SE');
}

// Il raggruppamento usa la data di scatto, non l'istante di invio: è quella
// che l'operatore ricorda, e per una foto accodata offline sono giorni diversi.
function giornoDi(riga) {
  return String(riga.dataInvio || '').slice(0, 10);
}

export async function vistaStorico(el, _sotto, parametri) {
  // Dalla 0.55.0: dallo storico si correggono bolle, cioè si manda di nuovo;
  // un dispositivo «Riunione» non firma, quindi non ci entra.
  if (impostazioniApp.autore && !impostazioniApp.firma) {
    vistaSenzaFirma(el, 'bolle');
    return;
  }
  assicuraStile();
  radice = el;
  await coda.allineaStorico();
  righe = await coda.elencaStorico();

  const opzioniCommessa = ['<option value="">Tutti i cantieri</option>']
    .concat(CANTIERI.map(c => `<option value="${scappaHtml(c.codice)}">${scappaHtml(c.etichetta)}</option>`))
    .join('');

  el.innerHTML = `
    <section class="scheda">
      <div class="bolle-mese">
        <button id="mese-prec" class="bolle-freccia" aria-label="Mese precedente">&#8249;</button>
        <h2 id="titolo-mese"></h2>
        <button id="mese-succ" class="bolle-freccia" aria-label="Mese successivo">&#8250;</button>
      </div>
      <div class="bolle-calendario" id="calendario"></div>
      <div class="campo">
        <label for="commessa">Cantiere</label>
        <select id="commessa">${opzioniCommessa}</select>
      </div>
    </section>
    <div id="riepilogo"></div>
    <section class="scheda">
      <div id="elenco-storico"></div>
    </section>
    <section class="scheda" id="storico-server">
      <div class="ricarica-server">
        <p>Non trovi una bolla mandata da questo telefono?</p>
        <button id="ricarica-server" class="btn btn-secondario btn-piccolo" type="button">Ricarica dal server</button>
      </div>
      <p id="esito-server" class="tenue" aria-live="polite"></p>
    </section>
    <a class="btn btn-secondario" href="#/bolle">Torna a Bolle</a>
    <div id="visore" class="bolle-visore nascosto">
      <button id="chiudi-visore" class="bolle-chiudi" aria-label="Chiudi">&#10005;</button>
      <div id="visore-testa" class="bolle-visore-testa">
        <div id="visore-riga"></div>
        <p id="visore-capo" class="bolle-visore-capo" aria-live="polite"></p>
      </div>
      <div id="visore-contenuto" class="bolle-visore-contenuto"></div>
      <button id="bolla-prec" class="bolle-visore-freccia bolle-visore-prima" type="button" aria-label="Bolla precedente">&#8249;</button>
      <button id="bolla-succ" class="bolle-visore-freccia bolle-visore-dopo" type="button" aria-label="Bolla successiva">&#8250;</button>
    </div>
  `;

  const visore = el.querySelector('#visore');
  el.querySelector('#mese-prec').addEventListener('click', () => cambiaMese(-1));
  el.querySelector('#mese-succ').addEventListener('click', () => cambiaMese(1));
  el.querySelector('#commessa').addEventListener('change', evento => {
    commessaScelta = evento.target.value;
    disegna();
  });
  el.querySelector('#chiudi-visore').addEventListener('click', chiudiVisore);
  el.querySelector('#ricarica-server').addEventListener('click', () => ricaricaDalServer(el));
  // Il dito (come sempre) e, dalla 0.66.6, le frecce della tastiera. Frecce a
  // schermo: dalla 0.66.7 SOLO DA PC (decisione di Francesco del 15/12/2026
  // 21:57, «Si solo da PC per le frecce»), come nel visore unico delle foto;
  // al telefono resta la decisione del 27/10/2026 (0.41.1): niente frecce, si
  // scorre col dito. I due pulsanti si disegnano sempre, il foglio li mostra
  // solo da 1024 px (core/schermo.js). Ai capi ci si ferma.
  const vaiDi = verso => vaiA(aperta + verso);
  el.querySelector('#bolla-prec').addEventListener('click', () => vaiDi(-1));
  el.querySelector('#bolla-succ').addEventListener('click', () => vaiDi(1));
  collegaGesto(el.querySelector('#visore'), vaiDi);
  const scollegaTasti = collegaTasti(vaiDi, () => aperta >= 0 && Boolean(radice.querySelector('#visore')));
  fermaTasti();
  fermaTasti = scollegaTasti;


  apriSulMeseDellUltima();
  disegna();

  // Storico vuoto: si prova a rileggerlo dal server, da solo, una volta.
  if (righe.length === 0 && !rilettoDaSolo && storicoServerDisponibile() && navigator.onLine) {
    rilettoDaSolo = true;
    await ricaricaDalServer(el);
  }
  const chiesta = parametri ? parametri.get('bolla') : '';
  // Dopo la rilettura dal server la pagina può essere un'altra: `el` è sempre quello.
  if (chiesta && visore.isConnected) apriChiesta(el, chiesta);
}

// La bolla dell'indirizzo (`?bolla=<IdClient>`), nel suo mese. Aperta, il parametro si
// toglie: chiudendo il visore e ricaricando si resta nell'elenco.
function apriChiesta(el, idClient) {
  pulisciParametri();
  const riga = righe.find(r => r.idClient === idClient);
  if (!riga) {
    el.insertAdjacentHTML('afterbegin', '<p class="avviso avviso-info" role="status">Questa bolla non è nello storico di questo telefono.</p>');
    return;
  }
  const giorno = giornoDi(riga);
  mese = new Date(Number(giorno.slice(0, 4)), Number(giorno.slice(5, 7)) - 1, 1);
  giornoScelto = '';
  commessaScelta = '';
  disegna();
  apriBolla(idClient);
}

// Apre il calendario sul mese dell'ultimo invio: se non si manda nulla da
// qualche giorno, è più utile del mese corrente vuoto.
function apriSulMeseDellUltima() {
  if (righe.length === 0) return;
  const ultima = giornoDi(righe[0]);
  if (ultima) mese = new Date(Number(ultima.slice(0, 4)), Number(ultima.slice(5, 7)) - 1, 1);
}

// «Ricarica dal server» (dalla 0.46.0): le bolle confermate di questo telefono
// negli ultimi 60 giorni. Si aggiungono solo quelle che mancano; quelle che il
// telefono ha già restano com'erano, con la loro miniatura.
async function ricaricaDalServer(el) {
  const esito = el.querySelector('#esito-server');
  const pulsante = el.querySelector('#ricarica-server');
  if (!esito || !pulsante) return;
  pulsante.disabled = true;
  esito.textContent = 'Lettura dal server in corso…';
  try {
    const { righe: dalServer, giorni } = await leggiInviiDalServer('bolle');
    const aggiunte = await coda.aggiungiDalServer(dalServer.map(r => ({ ...r, inviatoIl: msDa(r.arrivatoIl) })));
    righe = await coda.elencaStorico();
    if (!el.isConnected) return;
    // Dalla 0.62.0 (prova a occhi nuovi, rilievo 31): se il server non ne ha
    // nessuna ma qui ce ne sono, la frase lo dice invece di contraddire l'elenco.
    const limite = Date.now() - giorni * 86400000;
    const quiRecenti = righe.filter(r => Number(r.inviatoIl) >= limite && !r.dalServer).length;
    esito.textContent = dalServer.length === 0
      ? (quiRecenti > 0
        ? `Il server non riconosce bolle di questo dispositivo negli ultimi ${giorni} giorni, ma qui ce ne sono ${quiRecenti} confermate: restano nello storico. Se manca qualcosa in ufficio, avvisa chi amministra.`
        : `Sul server non ci sono bolle di questo dispositivo negli ultimi ${giorni} giorni.`)
      : `Sul server ${dalServer.length} ${dalServer.length === 1 ? 'bolla' : 'bolle'} di questo dispositivo negli ultimi ${giorni} giorni: ${aggiunte === 0 ? 'c\'erano già tutte' : `${aggiunte} ${aggiunte === 1 ? 'aggiunta' : 'aggiunte'} allo storico, senza foto`}.`;
    esito.dataset.caso = dalServer.length === 0 ? (quiRecenti > 0 ? 'server_vuoto_qui_no' : 'vuoto') : 'trovate';
    if (aggiunte > 0) {
      giornoScelto = '';
      apriSulMeseDellUltima();
      disegna();
    }
  } catch (errore) {
    if (el.isConnected) { esito.textContent = errore.message; mettiComandoCaso(esito, errore.caso); }
  } finally {
    pulsante.disabled = false;
  }
}

function cambiaMese(delta) {
  mese = new Date(mese.getFullYear(), mese.getMonth() + delta, 1);
  giornoScelto = '';
  disegna();
}

function filtrate() {
  return righe.filter(riga => {
    const giorno = giornoDi(riga);
    if (commessaScelta && riga.commessa !== commessaScelta) return false;
    if (giornoScelto) return giorno === giornoScelto;
    return giorno.slice(0, 7) === `${mese.getFullYear()}-${String(mese.getMonth() + 1).padStart(2, '0')}`;
  });
}

function disegna() {
  disegnaCalendario();
  disegnaElenco();
}

function disegnaCalendario() {
  radice.querySelector('#titolo-mese').textContent = `${MESI[mese.getMonth()]} ${mese.getFullYear()}`;

  // Conteggio per giorno del mese, già filtrato per cantiere.
  const perGiorno = new Map();
  for (const riga of righe) {
    if (commessaScelta && riga.commessa !== commessaScelta) continue;
    const giorno = giornoDi(riga);
    perGiorno.set(giorno, (perGiorno.get(giorno) || 0) + 1);
  }

  const primo = new Date(mese.getFullYear(), mese.getMonth(), 1);
  const giorniNelMese = new Date(mese.getFullYear(), mese.getMonth() + 1, 0).getDate();
  // getDay(): 0 = domenica. La settimana di cantiere parte da lunedì.
  const scarto = (primo.getDay() + 6) % 7;
  const oggi = iso(new Date());

  const celle = GIORNI.map(g => `<span class="bolle-intestazione">${g}</span>`);
  for (let i = 0; i < scarto; i += 1) celle.push('<span></span>');
  for (let numero = 1; numero <= giorniNelMese; numero += 1) {
    const giorno = iso(new Date(mese.getFullYear(), mese.getMonth(), numero));
    const quante = perGiorno.get(giorno) || 0;
    const classi = ['bolle-giorno-cella'];
    if (quante > 0) classi.push('con-bolle');
    if (giorno === giornoScelto) classi.push('scelto');
    if (giorno === oggi) classi.push('oggi');
    celle.push(`
      <button class="${classi.join(' ')}" data-giorno="${giorno}"${quante === 0 ? ' disabled' : ''}>
        <span class="numero">${numero}</span>
        ${quante > 0 ? `<span class="quante">${quante}</span>` : ''}
      </button>
    `);
  }

  const calendario = radice.querySelector('#calendario');
  calendario.innerHTML = celle.join('');
  for (const cella of calendario.querySelectorAll('.bolle-giorno-cella:not([disabled])')) {
    cella.addEventListener('click', () => {
      // Un secondo tocco sullo stesso giorno torna alla vista del mese.
      giornoScelto = giornoScelto === cella.dataset.giorno ? '' : cella.dataset.giorno;
      disegna();
    });
  }
}

// Una riga per bolla (dalla 0.62.0, momento 8 della prova, sì di Francesco
// dell'08/12/2026): le pagine con lo stesso idBolla stanno insieme, in ordine di
// pagina. Una riga senza idBolla (storico vecchio) è una bolla da sola. I
// progressivi restano uno per pagina: si leggono «n. 1–2».
export function raggruppaPerBolla(righe) {
  const gruppi = new Map();
  for (const riga of righe) {
    // Revisore 0.62.0: una pagina mandata corretta tiene l'idBolla ma cambia
    // cantiere o fase; con la sola idBolla si univa alla bolla di prima.
    const chiave = riga.idBolla ? `${riga.idBolla}|${riga.commessa || ''}|${riga.fase || ''}` : `solo-${riga.idClient}`;
    if (!gruppi.has(chiave)) gruppi.set(chiave, []);
    gruppi.get(chiave).push(riga);
  }
  return [...gruppi.values()].map(pagine => pagine.sort((a, b) => (a.pagina || 1) - (b.pagina || 1)));
}

function contenutoBolla(pagine) {
  if (pagine.length === 1) return contenutoRiga(pagine[0]);
  const prima = pagine[0];
  const numeri = pagine.map(r => r.progressivo).filter(Number.isInteger).sort((a, b) => a - b);
  const n = numeri.length ? `<span class="bolle-progressivo">n. ${numeri[0]}${numeri.length > 1 ? `–${numeri[numeri.length - 1]}` : ''}</span> ` : '';
  return `<span class="ora">${scappaHtml(String(prima.dataInvio).slice(11, 16))}</span>
            <span class="cantiere">${n}<span class="bolle-pagina-riga">${Math.max(pagine.length, Number(prima.pagine) || 0)} pagine</span> ${scappaHtml(etichettaCantiere(prima.commessa))}${prima.fase ? ` · ${scappaHtml(etichettaFaseOLotto(prima.fase))}` : ''}</span>
            <span class="tenue">${scappaHtml(prima.operatore)}</span>`;
}

function disegnaElenco() {
  const selezionate = filtrate();
  const bolle = raggruppaPerBolla(selezionate);
  const perCommessa = new Map();
  for (const [riga] of bolle) {
    perCommessa.set(riga.commessa, (perCommessa.get(riga.commessa) || 0) + 1);
  }
  const dettaglio = [...perCommessa.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([codice, quante]) => `${scappaHtml(codice)} ${quante}`)
    .join(' · ');
  const ambito = giornoScelto
    ? formattaGiorno(giornoScelto)
    : `${MESI[mese.getMonth()]} ${mese.getFullYear()}`;

  radice.querySelector('#riepilogo').innerHTML = `
    <div class="bolle-riepilogo">
      <span class="totale">${bolle.length}</span>
      <span class="etichetta">${bolle.length === 1 ? 'bolla' : 'bolle'} — ${scappaHtml(ambito)}${dettaglio ? ` · ${dettaglio}` : ''}</span>
      ${giornoScelto ? '<button id="tutto-mese" class="btn btn-secondario btn-piccolo">Tutto il mese</button>' : ''}
    </div>
  `;
  const tuttoMese = radice.querySelector('#tutto-mese');
  if (tuttoMese) {
    tuttoMese.addEventListener('click', () => { giornoScelto = ''; disegna(); });
  }

  const elenco = radice.querySelector('#elenco-storico');
  if (selezionate.length === 0) {
    elenco.innerHTML = '<p class="tenue">Nessuna bolla inviata nel periodo scelto.</p>';
    return;
  }

  const giorni = new Map();
  for (const riga of selezionate) {
    const giorno = giornoDi(riga);
    if (!giorni.has(giorno)) giorni.set(giorno, []);
    giorni.get(giorno).push(riga);
  }

  // L'ordine dello scorrimento è quello in cui le righe si vedono: giorno
  // per giorno, e dentro il giorno come sono elencate.
  // Le pagine di una bolla nel visore si scorrono una dopo l'altra.
  const bolleDelGiorno = new Map([...giorni.entries()].map(([g, r]) => [g, raggruppaPerBolla(r)]));
  mostrate = [...bolleDelGiorno.values()].flat(2);
  elenco.innerHTML = [...bolleDelGiorno.entries()].map(([giorno, delGiorno]) => `
    <h3 class="bolle-giorno">${formattaGiorno(giorno)} <span class="tenue">(${delGiorno.length})</span></h3>
    <ul class="bolle-storico">
      ${delGiorno.map(pagine => `
        <li>
          <a class="bolle-riga" href="${indirizzoBolla(pagine[0].idClient)}" data-id="${scappaHtml(pagine[0].idClient)}" data-pagine="${pagine.length}">
            ${contenutoBolla(pagine)}
            <span class="lente" aria-hidden="true">&#128269;</span>
          </a>
        </li>
      `).join('')}
    </ul>
  `).join('');

  for (const riga of elenco.querySelectorAll('.bolle-riga')) {
    riga.addEventListener('click', evento => {
      if (apreAltrove(evento)) return;
      evento.preventDefault();
      apriBolla(riga.dataset.id);
    });
  }
}

// I dati di una riga — ora, n. progressivo, pagina, cantiere, fase, operatore
// — scritti una volta: li usano l'elenco e la testa del visore, che deve dire
// di quale bolla si tratta con le stesse parole.
function contenutoRiga(riga) {
  return `<span class="ora">${scappaHtml(String(riga.dataInvio).slice(11, 16))}</span>
            <span class="cantiere">${Number.isInteger(riga.progressivo)
              ? `<span class="bolle-progressivo">n. ${riga.progressivo}</span> ` : ''}${Number(riga.pagine) > 1
              ? `<span class="bolle-pagina-riga">pag. ${riga.pagina}/${riga.pagine}</span> ` : ''}${scappaHtml(etichettaCantiere(riga.commessa))}${riga.fase ? ` · ${scappaHtml(etichettaFaseOLotto(riga.fase))}` : ''}</span>
            <span class="tenue">${scappaHtml(riga.operatore)}</span>`;
}

function apriBolla(idClient) {
  return mostraBolla(mostrate.findIndex(r => r.idClient === idClient));
}

// Bolla successiva o precedente nell'elenco mostrato. Ai due capi ci si
// ferma: niente giro dall'inizio, niente cambio di mese.
function vaiA(indice) {
  if (indice < 0 || indice >= mostrate.length || indice === aperta) return;
  mostraBolla(indice);
}

async function mostraBolla(indice) {
  const riga = mostrate[indice];
  if (!riga) return;
  const idClient = riga.idClient;
  const mia = ++aperturaInCorso;
  aperta = indice;
  const contenuto = radice.querySelector('#visore-contenuto');
  const visore = radice.querySelector('#visore');
  visore.classList.remove('nascosto');
  disegnaTesta();
  const nelMagazzino = indirizzoNelMagazzino(riga);
  // La bolla di prima si toglie e la sua immagine si rilascia dalla memoria:
  // scorrendo una giornata intera le immagini non si accumulano. Con lei se ne
  // va una scelta nel riquadro «Cantiere o fase sbagliati?» non mandata, e il
  // riquadro della bolla nuova riparte dai suoi valori.
  liberaImmagini();
  contenuto.innerHTML = '<p class="bolle-visore-messaggio">Apertura&hellip;</p>';
  visore.scrollTop = 0;

  // Se la foto a piena risoluzione è ancora sul dispositivo si mostra quella,
  // altrimenti la miniatura conservata nello storico.
  const inCoda = await coda.elenca();
  const record = inCoda.find(r => r.id === idClient && r.foto);
  // Già corretta (dalla 0.66.5): niente «Correggi», e si dice da quale bolla è
  // sostituita. Si guarda nello storico e nella coda: una correzione appena
  // mandata è in coda prima di arrivare nello storico.
  const sostituta = sostitutaDi(riga, [...righe, ...inCoda]);
  // Si corregge tutta la bolla (0.71.2): se una pagina non è ancora arrivata o ha perso la foto,
  // al posto del riquadro c'è la frase che lo dice.
  const valutazione = sostituta ? null : valutaCorrezione(riga, [...righe, ...inCoda]);
  const nonSiCorregge = valutazione && valutazione.caso === 'non_arrivata' ? fraseNonArrivata
    : valutazione && valutazione.caso === 'senza_foto' ? fraseSenzaFoto(valutazione.senzaFoto) : '';
  const quante = valutazione ? valutazione.pagine.length : 1;
  const versoSostituta = sostituta && righe.some(r => r.idClient === sostituta.idClient) ? indirizzoBolla(sostituta.idClient) : '';
  const immagine = record ? record.foto : await coda.leggiMiniatura(idClient);
  if (mia !== aperturaInCorso) return;
  // A contenuto disegnato: la risposta del Magazzino arriva dopo.
  nelMagazzino.then(href => { if (href && mia === aperturaInCorso && visore.isConnected) collegaAlMagazzino(href); });
  if (!immagine) {
    // Una riga riletta dal server (dalla 0.46.0) non ha mai avuto la foto su
    // questo telefono: lo si dice con le sue parole. Senza la foto non si
    // corregge da qui, come per una bolla con la foto potata.
    contenuto.innerHTML = `
      <p class="bolle-visore-messaggio">
        ${riga.dalServer
          ? 'Bolla riletta dal server: la foto non è su questo telefono. <span data-originale>L\'originale</span> resta nella raccolta del magazzino; senza la foto non si può correggere da qui.'
          : 'Questa foto non è più sul dispositivo: <span data-originale>l\'originale</span> resta nella raccolta del magazzino.'}
      </p>
      ${sostituta ? riquadroGiaCorretta(sostituta, versoSostituta) : ''}`;
    return;
  }
  const url = URL.createObjectURL(immagine);
  urlAperti.push(url);
  contenuto.innerHTML = `<img src="${url}" alt="Bolla inviata">
    ${record ? '' : '<p class="bolle-visore-messaggio">Anteprima ridotta conservata sul telefono.</p>'}
    ${sostituta ? riquadroGiaCorretta(sostituta, versoSostituta) : nonSiCorregge && record ? `<p class="bolle-visore-messaggio" id="correzione-non-possibile">${scappaHtml(nonSiCorregge)}</p>` : record ? riquadroCorrezione(riga, quante) : ''}`;
  if (record && !sostituta && !nonSiCorregge) collegaCorrezione(record, riga, quante);
}

// La bolla c'è nel Magazzino: la testa del visore e «l'originale» ci portano.
function collegaAlMagazzino(href) {
  const collega = (vecchio, classe) => {
    if (!vecchio) return;
    const a = document.createElement('a');
    a.className = classe;
    a.href = href;
    a.append(...vecchio.childNodes);
    vecchio.replaceWith(a);
  };
  collega(radice.querySelector('.bolle-riga-testa'), 'bolle-riga bolle-riga-testa');
  collega(radice.querySelector('#visore-contenuto [data-originale]'), 'bolle-legame');
}

// La testa del visore: la riga della bolla, la posizione nell'elenco e, ai
// capi, UNA frase che lo dice. Dalla 0.41.1 (decisione di Francesco del
// 27/10/2026) non ci sono più le frecce né il piede fisso che le conteneva: il
// gesto si capisce da solo, e il piede copriva la parte del riquadro dove si
// sceglie il cantiere. La frase dei capi sta qui, in un elemento che scorre
// con la pagina, e non in un elemento fisso. Con una bolla sola è la prima e
// l'ultima insieme: fino alla 0.41.0 si leggevano le due frasi una sotto
// l'altra, ora una sola. Dalla 0.66.7 da PC tornano due frecce a schermo, ai
// lati e non in un piede (decisione del 15/12/2026): spente ai capi.
function disegnaTesta() {
  radice.querySelector('#bolla-prec').disabled = aperta <= 0;
  radice.querySelector('#bolla-succ').disabled = aperta >= mostrate.length - 1;
  radice.querySelector('#visore-riga').innerHTML = `<div class="bolle-riga bolle-riga-testa">${contenutoRiga(mostrate[aperta])}</div>
    <p class="bolle-visore-posizione">${aperta + 1} di ${mostrate.length}</p>`;
  radice.querySelector('#visore-capo').textContent = mostrate.length === 1 ? 'È l’unica bolla di questo elenco'
    : aperta === 0 ? 'È la prima bolla di questo elenco'
      : aperta === mostrate.length - 1 ? 'È l’ultima bolla di questo elenco' : '';
}

// «Cantiere o fase sbagliati?» (dalla 0.41.1; era «Cantiere sbagliato?»):
// possibile solo se la foto originale è ancora sul dispositivo, perché
// rimandare la miniatura significherebbe consegnare al magazzino una bolla meno
// leggibile dell'originale.
//
// Decisione di Francesco del 27/10/2026: si rimanda la bolla perché è
// sbagliata la fase, o il cantiere, o tutti e due. I due menù **partono dai
// valori della bolla** — il suo cantiere, che quindi è fra le voci, e la sua
// fase — e il pulsante si accende solo quando almeno uno dei due è cambiato:
// non c'è niente di preselezionato da confermare senza guardare (era il
// difetto che la 0.38.0 aveva tolto col segnaposto), perché a pulsante acceso
// qualcuno ha cambiato qualcosa. Il segnaposto «— scegli il cantiere —» resta
// solo per una bolla il cui cantiere non è più nel menù: senza, il menù
// mostrerebbe la prima voce come se fosse quella della bolla.
// Il menù della fase è lo stesso del riquadro «Rimanda questa bolla» della
// Coda invii (`sincronizzaLivelli`, prefisso `c-`): lotti su SNU e BRU, fasi
// escluse non offerte, e la regola della fase che non si perde in silenzio.
function riquadroCorrezione(riga, quante = 1) {
  const attuale = riga ? riga.commessa : '';
  const nelMenu = CANTIERI.some(c => c.codice === attuale);
  return `
    <div class="bolle-correzione" id="riquadro-correzione">
      <p class="titolo">Correggi questa bolla</p>
      <p class="tenue">Cantiere o fase sbagliati? Scegli quelli giusti: ${quante > 1 ? 'partono le stesse foto, corrette.' : 'parte la stessa foto, corretta.'}</p>
      ${quante > 1 ? `<p class="tenue" id="correzione-tutte">${scappaHtml(fraseTutteLePagine(quante))}</p>` : ''}
      <div class="campo">
        <label for="cantiere-corretto">Cantiere</label>
        <select id="cantiere-corretto">
          ${nelMenu ? '' : '<option value="" selected>— scegli il cantiere —</option>'}
          ${CANTIERI.map(c => `<option value="${scappaHtml(c.codice)}"${c.codice === attuale ? ' selected' : ''}>${scappaHtml(c.etichetta)}</option>`).join('')}
        </select>
      </div>
      ${campiLivelli('c-', false)}
      <button id="rimanda" class="btn btn-secondario btn-piccolo" type="button" disabled>Manda corretta</button>
      <p id="spiegazione-correzione" class="tenue"></p>
      <p id="esito-correzione" class="tenue"></p>
    </div>
  `;
}

const eLotto = codice => /^Lotto\d+$/.test(String(codice || ''));

// Quello che c'è scritto nel riquadro adesso, confrontato con la bolla. Una
// lettura sola per il pulsante, la riga sotto e la conferma: il pulsante non
// può dire una cosa e mandarne un'altra.
function letturaCorrezione(riquadro, riga) {
  const cantiereBolla = riga ? riga.commessa : '';
  const faseBolla = (riga && riga.fase) || '';
  const cantiere = riquadro.querySelector('#cantiere-corretto').value;
  const fase = sincronizzaLivelli(riquadro, cantiere, scappaHtml, 'c-',
    { fase: faseBolla }, false, { faseDallaBolla: true }).fase;
  const daRivedere = cantiere && !fase ? faseDaRivedere(cantiere, faseBolla) : null;
  const cambiaCantiere = Boolean(cantiere) && cantiere !== cantiereBolla;
  const cambiaFase = fase !== faseBolla;
  return {
    cantiere, fase, faseBolla, daRivedere, cambiaCantiere, cambiaFase,
    pronta: Boolean(cantiere) && !daRivedere && (cambiaCantiere || cambiaFase),
  };
}

// La fase a parole: «fase Murature», «Lotto 1», oppure «senza fase» quando la
// si toglie apposta.
function testoFase(fase, faseBolla) {
  if (fase) return eLotto(fase) ? etichettaFaseOLotto(fase) : `fase ${etichettaFaseOLotto(fase)}`;
  return eLotto(faseBolla) ? 'senza lotto' : 'senza fase';
}

// La domanda della conferma, con le sole parti che cambiano: il cantiere col
// codice, la fase con l'etichetta.
function domandaCorrezione(l) {
  const fase = l.cambiaFase ? testoFase(l.fase, l.faseBolla) : '';
  // Dalla 0.46.0 «Correggere», non più «Rimandare» (decisione 2 di Francesco
  // del 02/12/2026): sulle bolle già confermate non compare mai «Rimanda».
  if (l.cambiaCantiere) return `Correggere questa bolla su ${l.cantiere}${fase ? `, ${fase}` : ''}?`;
  return `Correggere questa bolla ${fase.startsWith('senza') ? fase : `con ${fase}`}?`;
}

// La riga sotto il pulsante: cosa manca, o cosa cambierà.
function rigaCorrezione(l) {
  if (!l.cantiere) return 'Scegli il cantiere per correggerla.';
  if (l.daRivedere) return fraseFaseDaRivedere(l.daRivedere);
  if (!l.cambiaCantiere && !l.cambiaFase) return 'Cambia il cantiere o la fase per correggerla.';
  const parti = [l.cambiaCantiere && `cantiere ${l.cantiere}`, l.cambiaFase && testoFase(l.fase, l.faseBolla)];
  return `Cambia: ${parti.filter(Boolean).join(', ')}. Invio nuovo, con un identificativo nuovo.`;
}

function collegaCorrezione(record, riga, quante = 1) {
  const riquadro = radice.querySelector('#riquadro-correzione');
  if (!riquadro) return;
  const pulsante = riquadro.querySelector('#rimanda');
  // Mandata la correzione, il riquadro non riparte (dalla 0.66.5): fino alla
  // 0.66.4 cambiando di nuovo un menù il pulsante si riaccendeva, e la stessa
  // bolla partiva corretta una seconda volta.
  let mandata = false;
  const aggiorna = () => {
    const l = letturaCorrezione(riquadro, riga);
    pulsante.disabled = mandata || !l.pronta;
    riquadro.querySelector('#spiegazione-correzione').textContent = rigaCorrezione(l);
    return l;
  };
  riquadro.querySelector('#cantiere-corretto').addEventListener('change', aggiorna);
  riquadro.querySelector('#c-fase').addEventListener('change', aggiorna);
  aggiorna();
  pulsante.addEventListener('click', async () => {
    const l = aggiorna();
    if (mandata || !l.pronta) return;
    const esito = riquadro.querySelector('#esito-correzione');
    const conferma = window.confirm(
      `${domandaCorrezione(l)}\n\n`
      + `${quante > 1 ? `${fraseTutteLePagine(quante)}\n\n` : ''}`
      + `Attenzione: quella già inviata${riga ? ` su ${riga.commessa}` : ''} resta in magazzino `
      + 'e va annullata dall\'ufficio.');
    if (!conferma) return;
    // Il nome può essere diventato «Riunione» in un'altra scheda: non firma bolle.
    if (impostazioniApp.autore && !impostazioniApp.firma) {
      esito.textContent = `Questo dispositivo è impostato come ${impostazioniApp.autore}, che non firma bolle: scegli il tuo nome nelle impostazioni.`;
      return;
    }
    pulsante.disabled = true;
    esito.textContent = 'Invio in corso…';
    try {
      // Tutte le pagine della bolla ripartono insieme, sullo stesso cantiere nuovo (0.71.2): una
      // correzione non è una bolla in più e non si conta fra le scattate.
      const esito2 = await coda.correggiBolla(record.id, { cantiere: l.cantiere, fase: l.fase, autore: impostazioniApp.firma || record.autore });
      if (esito2.esito !== 'ok') {
        esito.textContent = esito2.esito === 'senza_foto' ? fraseSenzaFoto(esito2.pagine)
          : esito2.esito === 'non_arrivata' ? fraseNonArrivata : 'Questa bolla è già stata corretta: aggiorna la pagina.';
        pulsante.disabled = false;
        return;
      }
      mandata = true;
      for (const menu of riquadro.querySelectorAll('select')) menu.disabled = true;
      invio.avvia();
      esito.textContent = `In coda per ${l.cantiere}${quante > 1 ? ` (${quante} pagine)` : ''}: la trovi nella coda invii, dove diventa verde a consegna avvenuta.`
        + ' Avvisa l\'ufficio di annullare quella sbagliata.';
    } catch {
      esito.textContent = 'Non è stato possibile mandarla corretta: riprova.';
      pulsante.disabled = false;
    }
  });
}

function chiudiVisore() {
  aperturaInCorso += 1;
  aperta = -1;
  radice.querySelector('#visore').classList.add('nascosto');
  radice.querySelector('#visore-riga').innerHTML = '';
  radice.querySelector('#visore-capo').textContent = '';
  liberaImmagini();
}

function liberaImmagini() {
  radice.querySelector('#visore-contenuto').innerHTML = '';
  for (const url of urlAperti) URL.revokeObjectURL(url);
  urlAperti = [];
}

function formattaGiorno(giorno) {
  if (!giorno) return 'Data non disponibile';
  const [anno, m, di] = giorno.split('-');
  const data = new Date(Number(anno), Number(m) - 1, Number(di));
  if (giorno === iso(new Date())) return 'Oggi';
  return data.toLocaleDateString('it-IT', { weekday: 'long', day: '2-digit', month: 'long' });
}
