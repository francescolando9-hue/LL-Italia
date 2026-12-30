// Modulo Magazzino (dalla 0.62.0, consegna 0.62.0 §B). SOLA LETTURA.
//
// Parole di Francesco (08/12/2026): «Bolle per commessa, ordini aperti e un
// modulo apposito per il magazzino dove filtro ogni cantiere e vedo cosa c'è».
// Chi vede: «Tutti tutto», con il modulo acceso nel gestionale.
//
// Pagine (forma «Ordine quieto», DESIGN.md capitolo «App di cantiere» ed
// elenco del rinnovo, righe M1–M7):
//   #/magazzino                       scelta del cantiere (M2)
//   #/magazzino/<commessa>/fornitori  per fornitore (dalla 0.63.0, consegna §7):
//                                     la vista con cui si apre il cantiere
//   #/magazzino/<commessa>/bolle      le bolle mandate dal cantiere (M4, stati P9).
//                                     Da PC: «sono state registrate tutte?», con
//                                     ricerca, conto ed eccezioni; la riga si apre
//   #/magazzino/<commessa>/ordini     gli ordini non evasi, con le righe (M5)
//   #/magazzino/<commessa>/arrivato   cosa è arrivato da `Carichi` (M6), con la
//                                     scritta che le uscite non si contano: la
//                                     giacenza non c'è (`Scarichi` è ferma). Da
//                                     PC una riga per bolla, che si apre sugli
//                                     articoli, e un campo di ricerca.
//                                     Con `?per=materiale` le quantità sommate
//                                     (materiali.js, materiali-vista.js)
//
// Serve un dispositivo registrato: la funzione vuole la firma. Le risposte
// vivono solo nella vista (niente copie); senza rete, «Serve la connessione».
import { CANTIERI, etichettaCantiere } from '../../core/cantieri.js';
import { etichettaFase } from '../../core/fasi.js';
import { scappaHtml } from '../../core/impostazioni.js';
import { naviga } from '../../core/router.js';
import { registrato, moduloAcceso } from '../../core/accesso.js';
import { daPc } from '../../core/schermo.js';
import { chiama, fraseDi, DA_RIPROVARE, fotoBolla } from './servizio.js';
import { assicuraStileFoto, apriVisore } from '../../core/foto-vista.js';
import { pillolaStato, parolaStato } from './stati.js';
import {
  raggruppa, filtra, settimaneDi, etichettaSettimana, disegnaBlocchi, legami, chiaveTesto, SENZA_SETTIMANA,
  eMateriale, senzaFoto, fotoDelleBolle, numeroDi, bollaHref, ordineHref, fornitoreHtml,
  giornoDiRoma, giorno, nonArrivate, passata, percheNonSiApre, fraseFaseDaConfermare, SOLO_PRESTAZIONI, nessunOrdine, nessunMateriale, numeroBolla, piana,
} from './fornitori.js';
import { SCRITTA_ARRIVATO, VUOTO, SOLO_PRESTAZIONI_ARRIVATE, nonDisponibili } from './materiali.js';
import { disegnaMateriali, avvisoNonDisponibili } from './materiali-vista.js';

export { giornoDiRoma, piana, SCRITTA_ARRIVATO };

const ROTTA = '#/magazzino';
// «Per fornitore» per prima: è quella con cui si apre il cantiere (consegna
// 0.63.0 §7: «quando apro il magazzino, mi sono sulle bolle … non me ne frega
// niente»).
export const VISTE = [
  { id: 'fornitori', titolo: 'Per fornitore' },
  { id: 'bolle', titolo: 'Bolle' },
  { id: 'ordini', titolo: 'Ordini aperti' },
  { id: 'arrivato', titolo: 'Arrivato' },
];
// «Arrivato» letto in due modi (Designer, 30/12/2026). Si apre su «Per data»; «Per materiale» ha il
// suo indirizzo, così «Indietro» torna alla vista da cui si è partiti.
export const VISTE_ARRIVATO = [{ id: 'data', titolo: 'Per data', coda: '' }, { id: 'materiale', titolo: 'Per materiale', coda: '?per=materiale' }];
const arrivatoHref = (cod, v) => `${ROTTA}/${encodeURIComponent(cod)}/arrivato${v.coda}`;
const linguetteArrivato = (cod, quale) => `<nav class="mg-linguette" aria-label="Come leggere gli arrivi">${VISTE_ARRIVATO.map(v => `<a href="${arrivatoHref(cod, v)}" class="mg-linguetta"${v.id === quale ? ' aria-current="page"' : ''}>${v.titolo}</a>`).join('')}</nav>`;
export const FRASE_SENZA_REGISTRAZIONE = 'Il Magazzino si legge da un dispositivo registrato: registralo dalle Impostazioni.';
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

function assicuraStile() {
  if (!document.getElementById('stile-magazzino')) {
    const l = document.createElement('link');
    l.id = 'stile-magazzino';
    l.rel = 'stylesheet';
    l.href = './modules/magazzino/magazzino.css';
    document.head.appendChild(l);
  }
}

// --- Piccoli aiuti --------------------------------------------------------------
const e = scappaHtml;
export const dataIt = iso => (/^\d{4}-\d{2}-\d{2}/.test(String(iso || '')) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
// Il mese di adesso a Roma (0–11), come lo conta il server per «bolle a <mese>».
const meseDiRoma = () => Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', month: 'numeric' }).format(new Date())) - 1;
// La forma delle commesse che la funzione accetta (COMMESSA in
// funzioni/src/magazzino.js): una che non la rispetta non si può aprire.
const COMMESSA_LEGGIBILE = /^[A-Za-z0-9.]{2,12}$/;
// Data e ora dell'ora di Roma, da un istante ISO: «08/12/2026 alle 10:14».
export function dataOraIt(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return dataIt(iso);
  const p = Object.fromEntries(new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return /T\d{2}:\d{2}/.test(iso) ? `${p.day}/${p.month}/${p.year} alle ${p.hour}:${p.minute}` : `${p.day}/${p.month}/${p.year}`;
}
const oraIt = iso => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t)) : '';
};
// Le quantità: il punto delle migliaia anche a quattro cifre, la virgola.
const FORMATO_NUMERO = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 3, useGrouping: 'always' });
export const quantita = n => (typeof n === 'number' && Number.isFinite(n) ? FORMATO_NUMERO.format(n) : '—');
const fase = codice => (codice ? etichettaFase(codice) || codice : '');
const vuoto = v => (v === '' || v === null || v === undefined ? '<span class="mg-sec">—</span>' : e(String(v)));
const plurale = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;

// L'avviso di un errore, con «Riprova» quando basta riprovare (C19).
function avvisoErrore(err, riprova) {
  const giallo = DA_RIPROVARE.includes(err.caso);
  // Regola 7 del Designer: con «avvisa Francesco» nessun comando (revisore 0.62.0, punto 7).
  if (/avvisa Francesco|chiedi a Francesco/i.test(fraseDi(err))) riprova = false;
  return `<div class="avviso ${giallo ? 'avviso-attenzione' : 'avviso-errore'} mg-avviso" role="alert" data-caso="${e(err.caso || 'inatteso')}">
    <span>${e(fraseDi(err))}</span>
    ${riprova ? '<button type="button" class="btn btn-secondario btn-piccolo mg-riprova">Riprova</button>' : ''}
  </div>`;
}

// Il piede: quando l'elenco è stato letto, e se è stato tagliato (M7).
function piede(dati, quanti, cosa) {
  const ora = oraIt(dati.letto);
  return `<div class="mg-piede">${ora ? `Elenco aggiornato alle ${ora}` : ''}${dati.troncato ? ` · Sono i ${quanti} ${cosa} più recenti: gli altri non si mostrano.` : ''}</div>`;
}

// --- Ordinamento delle tabelle (↕ sulle colonne che si ordinano) -----------------
// Due date con l'ora (`AAAA-MM-GGTHH:MM…`) si confrontano come istanti, non come
// testo: con fusi scritti in modo diverso («Z», «+01:00») il testo sbaglia
// l'ordine (0.66.7: lo usano le bolle al telefono e da PC, per data di scatto).
const istante = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) ? Date.parse(v) : NaN);
function ordina(righe, chiave, verso) {
  const s = [...righe].sort((a, b) => {
    const x = a[chiave]; const y = b[chiave];
    if (typeof x === 'number' || typeof y === 'number') return (x ?? -Infinity) - (y ?? -Infinity);
    const tx = istante(x); const ty = istante(y);
    if (Number.isFinite(tx) && Number.isFinite(ty)) return tx - ty;
    return String(x || '').localeCompare(String(y || ''), 'it', { numeric: true });
  });
  return verso === 'giu' ? s.reverse() : s;
}
function testaColonna(col, stato) {
  if (!col.ordina) return `<th${col.num ? ' class="mg-num"' : ''} scope="col">${e(col.titolo)}</th>`;
  const attiva = stato.chiave === col.chiave;
  const segno = attiva ? (stato.verso === 'giu' ? '↓' : '↑') : '↕';
  const aria = attiva ? ` aria-sort="${stato.verso === 'giu' ? 'descending' : 'ascending'}"` : '';
  return `<th scope="col" class="${attiva ? 'mg-attiva' : ''}${col.num ? ' mg-num' : ''}"${aria}><button type="button" class="mg-ordina" data-chiave="${col.chiave}">${e(col.titolo)}<span class="mg-freccia" aria-hidden="true">${segno}</span></button></th>`;
}

// --- Il ritorno alla riga di partenza ------------------------------------------------
// Chi tocca un collegamento e poi torna indietro ritrova la vista come l'ha lasciata: filtro, ordine,
// riga aperta, e il collegamento alla stessa altezza (regola del Designer, 30/12/2026). Il segno sta
// nella voce della storia da cui si parte: chi entra dalla linguetta apre una voce nuova, senza segno.
// Alla prima azione che non è un collegamento il segno cade: da lì in poi la vista è un'altra.
const rigaDi = a => ['carico', 'arrivo', 'bolla', 'ordine', 'fornitore'].map(k => (a.closest(`[data-${k}]`) || { dataset: {} }).dataset[k] || '').join('|');
function creaRitorno(el, corpo, pc) {
  const segno = history.state && history.state.magazzino;
  const suo = segno && segno.hash === location.hash ? segno : null;
  // Chi si muove mentre la vista si legge resta dov'è.
  let fermo = Boolean(suo);
  for (const x of ['wheel', 'touchmove', 'keydown', 'pointerdown']) corpo.addEventListener(x, () => { fermo = false; }, { once: true, passive: true });
  const dimentica = () => {
    if (!history.state || !history.state.magazzino) return;
    const { magazzino, ...resto } = history.state;
    history.replaceState(resto, '');
  };
  const ritorno = {
    vista: suo ? suo.vista : null,
    // Cosa ricordare della vista: lo dice chi la disegna.
    stato: () => ({}),
    // Riporta il collegamento dov'era. Si chiama a ogni passo della lettura: quelli che nascono
    // dopo (le bolle, gli ordini) si trovano al passo dopo.
    riporta() {
      if (!fermo) return;
      const a = [...corpo.querySelectorAll('a[href]')].find(x => x.getAttribute('href') === suo.href && rigaDi(x) === suo.riga);
      if (!a) return;
      const scarto = () => a.getBoundingClientRect().top - suo.y;
      if (pc) el.scrollTop += scarto();
      window.scrollBy(0, scarto());
      a.focus({ preventScroll: true });
    },
  };
  corpo.addEventListener('click', ev => {
    const a = ev.target.closest('a[href]');
    if (!a) {
      dimentica();
      return;
    }
    const segnato = { hash: location.hash, href: a.getAttribute('href'), riga: rigaDi(a), y: a.getBoundingClientRect().top, vista: ritorno.stato() };
    history.replaceState({ ...history.state, magazzino: segnato }, '');
  });
  // Anche il giorno delle bolle, che sta nella testata.
  corpo.parentElement.addEventListener('input', dimentica);
  return ritorno;
}

// --- La vista ------------------------------------------------------------------------
let giro = 0;

function vista(el, sotto, parametri) {
  assicuraStile();
  const mio = ++giro;
  const ancora = () => mio === giro && el.isConnected;
  const pc = daPc();
  el.classList.add('mg-vista');
  if (pc) el.classList.add('vista-larga', 'vista-scorre');
  const [commessa, quale] = String(sotto || '').split('/');
  if (!registrato()) {
    el.innerHTML = `<div class="mg-colonna">
      <div class="avviso avviso-attenzione mg-avviso" data-caso="non_registrato"><span>${e(FRASE_SENZA_REGISTRAZIONE)}</span>
      <a class="btn btn-secondario btn-piccolo" href="#/impostazioni">Apri le impostazioni</a></div></div>`;
    return;
  }
  if (!commessa) {
    sceltaCantiere(el, ancora);
    return;
  }
  const viste = VISTE.map(v => v.id);
  // Un indirizzo scritto a mano con una codifica rotta (`%E0`) torna alla scelta.
  let cod;
  try {
    cod = decodeURIComponent(commessa);
  } catch {
    naviga(ROTTA, true);
    return;
  }
  if (!viste.includes(quale)) {
    naviga(`${ROTTA}/${encodeURIComponent(cod)}/${VISTE[0].id}`, true);
    return;
  }
  el.innerHTML = `
    <div class="mg-largo">
      <div class="mg-testa">
        <label class="mg-filtro"><span class="mg-k">Cantiere</span>
          <select id="mg-cantiere" aria-label="Cantiere">
            ${opzioniCantieri(cod)}
          </select>
        </label>
        <nav class="mg-segmenti" aria-label="Parti del Magazzino">
          ${VISTE.map(v => `<a href="${ROTTA}/${encodeURIComponent(cod)}/${v.id}" class="mg-segmento"${v.id === quale ? ' aria-current="page"' : ''}>${e(v.titolo)}</a>`).join('')}
        </nav>${quale === 'bolle' ? `<label class="mg-filtro mg-filtro-giorno"><span class="mg-k">Giorno</span>
          <select id="mg-giorno" aria-label="Giorno">${GIORNI.map(g => `<option value="${g.id}"${g.id === GIORNO_INIZIALE ? ' selected' : ''}>${e(g.titolo)}</option>`).join('')}</select>
        </label>` : ''}
      </div>
      <div id="mg-corpo" aria-live="polite"><p class="mg-attesa">Sto leggendo…</p></div>
    </div>`;
  const per = quale !== 'arrivato' ? null : VISTE_ARRIVATO.find(v => v.id === (parametri && parametri.get('per'))) || VISTE_ARRIVATO[0];
  el.querySelector('#mg-cantiere').addEventListener('change', ev => naviga(per ? arrivatoHref(ev.target.value, per) : `${ROTTA}/${encodeURIComponent(ev.target.value)}/${quale}`));
  const corpo = el.querySelector('#mg-corpo');
  const ritorno = creaRitorno(el, corpo, pc);
  // Le due viste di «Arrivato» restano a portata anche mentre si legge e dopo un errore.
  const linguette = per ? linguetteArrivato(cod, per.id) : '';
  const carica = async () => {
    corpo.innerHTML = `${linguette}<p class="mg-attesa">Sto leggendo…</p>`;
    try {
      if (quale === 'fornitori') {
        // Le tre azioni di sempre, insieme: i blocchi si fanno qui.
        // Da PC, se non si leggono le sole bolle la pagina si apre lo stesso e lo dice.
        const [o, a, b] = await Promise.all(['ordini', 'arrivato', 'bolle'].map(az => {
          const lettura = chiama(az, { commessa: cod });
          return pc && az === 'bolle' ? lettura.catch(() => null) : lettura;
        }));
        if (!ancora()) return;
        disegnaFornitori(corpo, { ordini: o, arrivato: a, bolle: b }, pc, cod, parametri, ritorno);
        ritorno.riporta();
        return;
      }
      const perMateriale = Boolean(per) && per.id === 'materiale';
      const dati = await chiama(perMateriale ? 'materiali' : quale, { commessa: cod });
      if (!ancora()) return;
      if (quale === 'bolle' || quale === 'ordini') {
        // Dalla 0.64.0 (M1): bolla ↔ ordine. Prima si disegna la vista, poi si
        // leggono le altre due parti per i legami e si ridisegna; se non si
        // leggono, la vista resta com'è e il dettaglio lo dice.
        const disegnaVista = quale === 'bolle' ? disegnaBolle : disegnaOrdini;
        const ridisegna = disegnaVista(corpo, dati, pc, parametri, ritorno);
        ritorno.riporta();
        const altre = quale === 'bolle' ? ['arrivato', 'ordini'] : ['arrivato', 'bolle'];
        const [a, x] = await Promise.all(altre.map(az => chiama(az, { commessa: cod }).catch(() => null)));
        if (!ancora()) return;
        const leg = a && x ? legami(quale === 'bolle'
          ? { bolle: dati.bolle || [], carichi: a.carichi || [], ordini: x.ordini || [] }
          : { ordini: dati.ordini || [], carichi: a.carichi || [], bolle: x.bolle || [] }) : null;
        if (leg && quale === 'ordini') leg.bolleTroncate = Boolean(x.troncato || a.troncato);
        if (ridisegna) ridisegna(leg);
        ritorno.riporta();
        return;
      }
      // Prima l'elenco, che non aspetta le bolle; poi i collegamenti dei numeri. Se nessuna
      // riga in vista ha una foto da cercare, le bolle non si leggono.
      const collega = perMateriale
        ? disegnaMateriali(corpo, dati, { pc, commessa: cod, ritorno, linguette, perData: arrivatoHref(cod, VISTE_ARRIVATO[0]), ora: oraIt(dati.letto) })
        : disegnaArrivato(corpo, dati, pc, cod, ritorno, linguette);
      ritorno.riporta();
      if (!collega) return;
      const b = await chiama('bolle', { commessa: cod }).catch(() => null);
      if (!ancora()) return;
      collega(b);
      if (!b) corpo.querySelector('#mg-arrivato-avviso').innerHTML = `<p class="mg-scritta" id="mg-bolle-non-lette">${e(FRASI_ARRIVATO.bolleNonLette)}</p>`;
      ritorno.riporta();
    } catch (err) {
      if (!ancora()) return;
      if (per && per.id === 'materiale' && nonDisponibili(err)) {
        const caso = { caso: 'materiali_non_disponibili' };
        corpo.innerHTML = `${linguette}${avvisoNonDisponibili(fraseDi(caso), arrivatoHref(cod, VISTE_ARRIVATO[0]))}`;
        return;
      }
      corpo.innerHTML = `${linguette}${avvisoErrore(err, true)}`;
      const riprova = corpo.querySelector('.mg-riprova');
      if (riprova) riprova.addEventListener('click', carica);
    }
  };
  carica();
}

function opzioniCantieri(scelto) {
  const elenco = CANTIERI.some(c => c.codice === scelto) ? CANTIERI : [...CANTIERI, { codice: scelto, etichetta: scelto }];
  return elenco.map(c => `<option value="${e(c.codice)}"${c.codice === scelto ? ' selected' : ''}>${e(c.etichetta)}</option>`).join('');
}

// --- Scelta del cantiere (M2) ----------------------------------------------------
function sceltaCantiere(el, ancora) {
  const mese = MESI[meseDiRoma()];
  const righe = riepilogo => {
    const per = new Map((riepilogo || []).map(r => [r.commessa, r]));
    // I cantieri dell'anagrafica, più una commessa che compare nelle liste e non
    // c'è nell'anagrafica (per esempio una bolla fuori elenco).
    const codici = [...CANTIERI.map(c => c.codice), ...[...per.keys()].filter(c => !CANTIERI.some(x => x.codice === c))];
    return codici.map(c => {
      const r = per.get(c);
      const sotto = r ? `${plurale(r.ordiniAperti, 'ordine aperto', 'ordini aperti')} · ${plurale(r.bolleDelMese, 'bolla', 'bolle')} a ${mese}` : '';
      if (!COMMESSA_LEGGIBILE.test(c)) {
        // Una commessa scritta in una forma che il Magazzino non apre (per
        // esempio con uno spazio): si mostra, ma non si tocca.
        return `<div class="mg-riga mg-non-apribile" data-commessa="${e(c)}">
          <span class="mg-corpo-riga"><span class="mg-tit">${e(c)}</span><span class="mg-sec">${e(sotto)} · commessa scritta in una forma che il Magazzino non apre</span></span></div>`;
      }
      return `<a class="mg-riga" href="${ROTTA}/${encodeURIComponent(c)}/${VISTE[0].id}" data-commessa="${e(c)}">
        <span class="mg-corpo-riga"><span class="mg-tit">${e(etichettaCantiere(c))}</span>${sotto ? `<span class="mg-sec">${e(sotto)}</span>` : ''}</span>
        <span class="mg-va" aria-hidden="true">›</span></a>`;
    }).join('');
  };
  const disegna = (riepilogo, avviso = '', troncato = false) => {
    el.innerHTML = `
      <div class="mg-colonna">
        <div id="mg-esito">${avviso}</div>
        <section class="mg-scheda" aria-labelledby="mg-scegli">
          <div class="mg-scheda-testa"><h2 id="mg-scegli">Scegli il cantiere</h2></div>
          <div class="mg-righe">${righe(riepilogo)}</div>
        </section>
        ${troncato ? '<div class="mg-piede">Conteggi parziali: l\'elenco è più lungo di quanto l\'app legge. Avvisa Francesco.</div>' : ''}
      </div>`;
    const r = el.querySelector('.mg-riprova');
    if (r) r.addEventListener('click', carica);
  };
  const carica = async () => {
    disegna(null);
    try {
      const d = await chiama('riepilogo');
      if (ancora()) disegna(d.cantieri, '', Boolean(d.troncato));
    } catch (err) {
      // I cantieri si scelgono lo stesso: manca solo il riassunto.
      if (ancora()) disegna(null, avvisoErrore(err, true));
    }
  };
  carica();
}

// --- Bolla ↔ ordine (dalla 0.64.0, M1) ----------------------------------------------
// I testi vanno al Designer (passaggio della 0.64.0): fino al suo ritorno sono
// questi, tutti qui per cambiarli in un posto solo.
export const FRASI_LEGAMI = {
  inLettura: 'Sto cercando l\'ordine…',
  inLetturaBolle: 'Sto cercando le bolle…',
  nonLetti: 'L\'ordine non si può cercare adesso: riprova riaprendo la pagina.',
  senzaCarichi: 'Questa bolla non ha ancora righe in magazzino: l\'ordine si vede quando è stata lavorata.',
  da: 'Da',
  ordini: f => `Ordini aperti con ${f}`,
  nessunOrdine: f => `Nessun ordine aperto con ${f}.`,
  vaiOrdine: o => `Ordine del ${dataIt(o.data) || '—'}${o.numero ? ` · n. ${o.numero}` : ''}`,
  bolle: 'Bolle arrivate da questo fornitore',
  nessunaBolla: 'Nessuna bolla di questo fornitore fra quelle del cantiere.',
  // Con bolle di cui si hanno le righe ma non la foto, o con l'elenco tagliato, «nessuna» sarebbe falso.
  bolleSenzaVia: n => `${n === 1 ? 'C\'è 1 bolla' : `Ci sono ${n} bolle`} di questo fornitore, ma la foto non si può aprire.`,
  nessunaBollaRecente: 'Nessuna bolla di questo fornitore fra le più recenti del cantiere.',
  vaiBolla: b => `Bolla del ${dataOraIt(b.scattata)}`,
};
const vaiA = (href, testo, classe) => `<a class="mg-riga mg-vai ${classe}" href="${href}"><span class="mg-corpo-riga"><span>${e(testo)}</span></span><span class="mg-va" aria-hidden="true">›</span></a>`;

// Il dettaglio di una bolla: da chi, cosa ha portato, gli ordini aperti con quel
// fornitore (un tocco porta all'ordine). `leg`: undefined in lettura, null se non letti.
function dettaglioBolla(b, leg, commessa) {
  if (leg === undefined) return `<p class="mg-sottoriga mg-sec">${e(FRASI_LEGAMI.inLettura)}</p>`;
  if (leg === null) return `<p class="mg-sottoriga mg-sec">${e(FRASI_LEGAMI.nonLetti)}</p>`;
  const x = leg.perBolla.get(b.id);
  if (!x || !x.carichi.length) return `<p class="mg-sottoriga mg-sec">${e(FRASI_LEGAMI.senzaCarichi)}</p>`;
  const chi = x.fornitori.join(', ') || SENZA_NOME;
  return `<div class="mg-sottoriga mg-bolla-da"><b>${e(FRASI_LEGAMI.da)} ${x.fornitori.length ? x.fornitori.map((f, i) => fornitoreHtml(commessa, f, x.idFornitori[i])).join(', ') : e(SENZA_NOME)}</b></div>
    ${x.carichi.map(c => `<div class="mg-sottoriga"><span>${e(c.articolo || '—')}</span><span class="mg-sec">${e(quantita(c.quantita))} ${e(c.unita)}</span></div>`).join('')}
    <div class="mg-legami" data-legami-bolla="${b.id}">${x.ordini.length
      ? `<div class="mg-legami-titolo">${e(FRASI_LEGAMI.ordini(chi))}</div>${x.ordini.map(o => vaiA(ordineHref(commessa, o), FRASI_LEGAMI.vaiOrdine(o), 'mg-vai-ordine')).join('')}`
      : `<p class="mg-sec mg-legami-niente">${e(FRASI_LEGAMI.nessunOrdine(chi))}</p>`}</div>`;
}
const SENZA_NOME = 'fornitore non indicato';

// Le bolle del fornitore di un ordine (un tocco porta alla bolla).
function bolleDellOrdine(o, leg, commessa) {
  if (leg === undefined) return `<p class="mg-sec mg-legami-niente">${e(FRASI_LEGAMI.inLetturaBolle)}</p>`;
  if (leg === null) return '';
  const bolle = leg.perOrdine.get(o.id) || [];
  const sciolte = (leg.senzaFotoPerOrdine.get(o.id) || []).length;
  const nessuna = sciolte ? FRASI_LEGAMI.bolleSenzaVia(sciolte) : leg.bolleTroncate ? FRASI_LEGAMI.nessunaBollaRecente : FRASI_LEGAMI.nessunaBolla;
  return `<div class="mg-legami" data-legami-ordine="${o.id}"><div class="mg-legami-titolo">${e(FRASI_LEGAMI.bolle)}</div>${bolle.length
    ? bolle.map(b => vaiA(bollaHref(commessa, b), FRASI_LEGAMI.vaiBolla(b), 'mg-vai-bolla')).join('')
    : `<p class="mg-sec mg-legami-niente">${e(nessuna)}</p>`}</div>`;
}

// --- Bolle (M4; dalla 0.66.7 la proposta 3A del Designer, 15/12/2026) ------------------
// Filtro «Giorno», lo stesso menù di «Cantiere»: si apre su «Ultimi 7 giorni».
// Il giorno è quello di scatto, a Roma.
export const GIORNI = [
  { id: 'oggi', titolo: 'Oggi' },
  { id: 'ieri', titolo: 'Ieri' },
  { id: 'settimana', titolo: 'Ultimi 7 giorni' },
  { id: 'tutte', titolo: 'Tutte' },
];
export const GIORNO_INIZIALE = 'settimana';
// Testi della proposta 3A (ritorno del Designer del 15/12/2026, Percorso 3), col
// ritocco obbligatorio: sotto il fornitore la fase resta, il numero di righe no.
export const FRASI_BOLLE = {
  nonLetto: 'Fornitore da leggere',
  scattata: iso => `scattata il ${giornoMeseOra(iso)}`,
  numeri: numeri => numeri.map(n => `n. ${n}`).join(', '),
  foto: 'Apri la foto',
  // Il filtro del giorno che non trova bolle (non disegnato dal Designer).
  nessunaNelGiorno: 'Nessuna bolla in questi giorni.',
  // Da PC (30/12/2026): la forma «una pagina, una domanda».
  mandata: nome => `Mandata da ${nome}`,
  // Il conto: le bolle del giorno scelto, poi solo le eccezioni (gli zeri tacciono).
  conto: (viste, tutte, cercando, daRegistrare, scartate) => [
    FRASI_ARRIVATO.conto(viste, tutte, cercando),
    daRegistrare ? `${daRegistrare} da registrare` : '',
    scartate ? `${scartate} ${scartate === 1 ? 'scartata' : 'scartate'}` : '',
  ].filter(Boolean).join(' · '),
  altriGiorni: n => `${n} da registrare in altri giorni ›`,
  // Carichi o ordini non letti: la ricerca non può dire che una bolla non c'è.
  soloMandante: 'Fornitori e articoli non si leggono: la ricerca trova solo chi ha mandato la bolla.',
  // In riga stanno al più due fornitori: gli altri si contano.
  altriFornitori: n => (n === 1 ? 'e un altro' : `e altri ${n}`),
  fornitori: 'Fornitori',
};
// «Da registrare»: arrivata o in lavorazione.
const DA_REGISTRARE = ['Nuova', 'Proposta'];
// L'ordine della colonna «Stato»: le eccezioni insieme, in cima al primo tocco; poi ciò che non si
// riconosce e per ultime le registrate.
const ORDINE_STATI = ['Nuova', 'Proposta', 'Scartata', 'Annullata', '', 'Lavorata'];
const ordineStato = stato => ORDINE_STATI.indexOf(ORDINE_STATI.includes(stato) ? stato : '');
// «05/12 alle 09:14» (ora di Roma); senza ora, «05/12».
function giornoMeseOra(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return /^\d{4}-\d{2}-\d{2}/.test(String(iso || '')) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return /T\d{2}:\d{2}/.test(iso) ? `${p.day}/${p.month} alle ${p.hour}:${p.minute}` : `${p.day}/${p.month}`;
}
// Il giorno «AAAA-MM-GG» `n` giorni prima di `giorno`.
function giornoPrima(giorno, n) {
  const t = Date.parse(`${giorno}T12:00:00Z`);
  return Number.isFinite(t) ? new Date(t - n * 86400000).toISOString().slice(0, 10) : '';
}
// La bolla cade nel filtro? `oggi` è il giorno di adesso a Roma.
export function nelGiorno(b, filtro, oggi) {
  if (filtro === 'tutte') return true;
  const g = giornoDiRoma(b.scattata) || String(b.scattata || '').slice(0, 10);
  if (!g) return false;
  if (filtro === 'oggi') return g === oggi;
  if (filtro === 'ieri') return g === giornoPrima(oggi, 1);
  return g >= giornoPrima(oggi, 6) && g <= oggi;
}
// Il fornitore senza la forma societaria in coda (Designer: «senza srl»; nelle
// tavole anche «spa»): «Gamma Idraulica srl» → «Gamma Idraulica».
const FORMA_SOCIETARIA = /[\s,]+(s\.?\s?r\.?\s?l\.?(\s?s\.?)?|s\.?\s?p\.?\s?a\.?|s\.?\s?n\.?\s?c\.?|s\.?\s?a\.?\s?s\.?)$/i;
export const senzaForma = nome => String(nome || '').trim().replace(FORMA_SOCIETARIA, '').trim();
// Fornitori e numeri di una bolla, dai carichi con la sua chiave (`IdClient`):
// { fornitori: ['Beta Edilizia', 'Alfa Laterizi'], numeri: ['105', '100'] },
// nell'ordine dei carichi (dal più recente). null se la bolla non ha carichi.
export function chiDellaBolla(x) {
  if (!x || !x.carichi.length) return null;
  const numeri = [];
  for (const c of x.carichi) if (c.bolla && !numeri.includes(c.bolla)) numeri.push(c.bolla);
  return { fornitori: x.fornitori.map(senzaForma).filter(Boolean), numeri };
}
// La riga in alto al telefono: «Gamma Idraulica · n. 102».
export function titoloBolla(chi) {
  if (!chi) return FRASI_BOLLE.nonLetto;
  return [chi.fornitori.join(', ') || SENZA_NOME, chi.numeri.length ? FRASI_BOLLE.numeri(chi.numeri) : ''].filter(Boolean).join(' · ');
}

// «Apri la foto» sta sotto il dettaglio, in un blocco suo: il dettaglio resta com'era.
const bottoneFoto = b => `<div class="mg-sotto-righe mg-foto-riga"><button type="button" class="btn btn-secondario btn-piccolo mg-foto-bolla" data-foto-bolla="${b.id}">${e(FRASI_BOLLE.foto)}</button></div>`;

// Restituisce la funzione che ridisegna coi legami (M1, dalla 0.64.0).
function disegnaBolle(corpo, dati, pc, parametri, ritorno) {
  const bolle = dati.bolle || [];
  const menu = corpo.parentElement && corpo.parentElement.querySelector('#mg-giorno');
  if (bolle.length === 0) {
    corpo.innerHTML = vuotoNeutro('Nessuna bolla da questo cantiere.');
    if (menu) menu.onchange = null;
    return null;
  }
  const commessa = commessaDi();
  const righe = bolle.map(b => ({ ...b, faseTesto: fase(b.fase), statoOrdine: ordineStato(b.stato), fornitoreTesto: '', numeroTesto: '' }));
  // Dalla 0.63.0: la bolla aperta dal blocco di un fornitore (`?bolla=<id>`);
  // dalla 0.64.0 al telefono è anche aperta, dalla 0.66.7 anche da PC.
  const chiesta = Number(parametri && parametri.get && parametri.get('bolla')) || 0;
  const oggi = giornoDiRoma(new Date().toISOString());
  // Il filtro si apre su «Ultimi 7 giorni»; se la bolla chiesta cade fuori, su
  // «Tutte»: chi arriva da un collegamento deve trovarla.
  // Il menù nasce con la testa su «Ultimi 7 giorni»; una scelta fatta mentre
  // l'elenco si leggeva (o prima di «Riprova») resta.
  let filtro = menu && GIORNI.some(g => g.id === menu.value) ? menu.value : GIORNO_INIZIALE;
  const laChiesta = bolle.find(b => b.id === chiesta);
  if (laChiesta && !nelGiorno(laChiesta, filtro, oggi)) filtro = 'tutte';
  let aperta = laChiesta ? chiesta : 0;
  let leg;
  const ordinePc = { chiave: 'scattata', verso: 'giu' };
  const prima = ritorno.vista;
  if (prima) {
    ({ filtro, aperta } = prima);
    Object.assign(ordinePc, prima.ordine);
  }
  if (menu) menu.value = filtro;
  // Da PC sopra la tabella stanno la ricerca, il conto e le eccezioni degli altri giorni.
  corpo.innerHTML = `${pc ? `<div class="mg-pf-filtri mg-arr-filtri">
      <label class="mg-filtro mg-pf-cerca"><span class="mg-k">Cerca</span>
        <input type="search" id="mg-bol-cerca" placeholder="${e(FRASI_ARRIVATO.cerca)}" aria-label="Cerca articolo, fornitore o bolla" autocomplete="off" enterkeyhint="search"></label>
      <span class="mg-arr-conto" id="mg-bol-conto" role="status"></span>
      <button type="button" class="mg-bol-altri" id="mg-bol-altri" hidden></button>
    </div>` : ''}<div id="mg-bolle-elenco"></div>`;
  const posto = corpo.querySelector('#mg-bolle-elenco');
  const campo = corpo.querySelector('#mg-bol-cerca');
  if (campo && prima) campo.value = prima.cerca || '';
  let cercato = campo ? piana(campo.value).trim() : '';
  ritorno.stato = () => ({ filtro, aperta, ordine: { ...ordinePc }, cerca: campo ? campo.value : '' });

  const disegnaTelefono = visti => {
    posto.innerHTML = `<section class="mg-scheda"><div class="mg-righe">${visti.map(b => {
      const chi = leg ? chiDellaBolla(leg.perBolla.get(b.id)) : undefined;
      const titolo = leg === undefined ? '<span class="mg-tit mg-non-letto">…</span>'
        : leg === null ? '<span class="mg-tit mg-non-letto">—</span>'
          : `<span class="mg-tit${chi ? '' : ' mg-non-letto'}">${e(titoloBolla(chi))}</span>`;
      // Fornitore, numeri, chi e fase vanno a capo invece di finire coi puntini: il
      // ritocco del Designer vuole la fase leggibile (schermate del 16/12/2026).
      const sotto = [FRASI_BOLLE.scattata(b.scattata), b.da, b.faseTesto].filter(Boolean).join(' · ');
      const su = b.id === aperta;
      return `<button type="button" class="mg-riga mg-riga-bolla${b.id === chiesta ? ' mg-evidenza' : ''}${su ? ' mg-aperta' : ''}" data-bolla="${b.id}" aria-expanded="${su}"${b.id === chiesta ? ' aria-current="true"' : ''}><span class="mg-corpo-riga">${titolo}
        <span class="mg-sec">${e(sotto)}</span>
        ${b.stato ? `<span class="mg-sotto-pill">${pillolaStato(b.stato)}</span>` : ''}</span><span class="mg-va mg-va-apri" aria-hidden="true">›</span></button>
        ${su ? `<div class="mg-sotto-righe mg-bolla-dentro">${dettaglioBolla(b, leg, commessa)}</div>${bottoneFoto(b)}` : ''}`;
    }).join('')}</div>${piede(dati, bolle.length, 'bolle')}</section>`;
  };

  const colonne = [
    { chiave: 'scattata', titolo: 'Scattata', ordina: true },
    { chiave: 'fornitoreTesto', titolo: 'Fornitore', ordina: true },
    { chiave: 'numeroTesto', titolo: 'Bolla' },
    { chiave: 'cosa', titolo: 'Che cosa' },
    { chiave: 'faseTesto', titolo: 'Fase', ordina: true },
    { chiave: 'statoOrdine', titolo: 'Stato', ordina: true },
  ];
  // Ciò che i carichi dicono di una bolla: undefined in lettura, null se non letti o senza carichi.
  const suoi = b => (leg === undefined ? undefined : (leg && leg.perBolla.get(b.id)) || null);
  const contiene = v => piana(v).includes(cercato);
  const trovato = c => Boolean(cercato) && contiene(c.articolo);
  // Finché i carichi non sono letti si trova solo per chi l'ha mandata.
  const passa = b => {
    if (!cercato || contiene(b.da)) return true;
    const x = suoi(b);
    return Boolean(x) && x.carichi.some(c => contiene(c.articolo) || contiene(c.fornitore) || contiene(c.bolla));
  };
  // L'anno si scrive solo se non è quello di adesso.
  const scattata = b => (giornoDiRoma(b.scattata).slice(0, 4) === oggi.slice(0, 4) ? giornoMeseOra(b.scattata) : dataOraIt(b.scattata));
  const niente = '<span class="mg-sec">—</span>';
  const attesa = '<span class="mg-sec">…</span>';
  const fornitori = (x, quanti = x.fornitori.length) => x.fornitori.slice(0, quanti).map((f, i) => fornitoreHtml(commessa, senzaForma(f), x.idFornitori[i])).join('');
  const inRiga = x => fornitori(x, 2) + (x.fornitori.length > 2
    ? `<span class="mg-sec mg-bol-altri-fornitori">${e(FRASI_BOLLE.altriFornitori(x.fornitori.length - 2))}</span>` : '');
  const cellaFornitore = b => {
    const x = suoi(b);
    if (x === undefined) return attesa;
    if (leg === null) return niente;
    return b.fornitoreTesto
      ? `<span class="mg-bol-fornitori" title="${e(b.fornitoreTesto)}">${inRiga(x)}</span>`
      : `<span class="mg-non-letto mg-bol-testo">${e(FRASI_BOLLE.nonLetto)}</span>`;
  };
  const testo = v => (v ? `<span class="mg-bol-testo" title="${e(v)}">${e(v)}</span>` : niente);
  const quanto = c => `<span class="mg-arr-quanto">${e(quantita(c.quantita))} ${e(c.unita)}</span>`;
  // Il primo articolo, o quello cercato: con la quantità se è solo, se no quanti altri.
  const cosa = b => {
    const x = suoi(b);
    if (x === undefined) return attesa;
    if (!x || !x.carichi.length) return niente;
    const c = x.carichi.find(trovato) || x.carichi[0];
    const altri = x.carichi.length - 1;
    return `<span class="mg-arr-cosa"><span class="mg-arr-nome${trovato(c) ? ' mg-trovato' : ''}" title="${e(c.articolo || '')}">${vuoto(c.articolo)}</span>${altri
      ? `<span class="mg-sec mg-arr-altri">+ ${plurale(altri, 'articolo', 'articoli')}</span>`
      : `<span aria-hidden="true">·</span>${quanto(c)}`}</span>`;
  };
  // «Registrata» è il caso normale: a video tace, per chi ascolta resta la parola.
  const stato = b => (b.stato === 'Lavorata'
    ? `<span class="mg-solo-lettore">${e(parolaStato(b.stato))}</span>`
    : pillolaStato(b.stato) || niente);
  const articoli = x => {
    if (leg === undefined) return `<p class="mg-sec mg-bol-riga">${e(FRASI_LEGAMI.inLettura)}</p>`;
    if (leg === null) return `<p class="mg-sec mg-bol-riga">${e(FRASI_LEGAMI.nonLetti)}</p>`;
    if (!x || !x.carichi.length) return `<p class="mg-sec mg-bol-riga">${e(FRASI_LEGAMI.senzaCarichi)}</p>`;
    const fasi = x.carichi.map(c => fase(c.fase));
    const conFase = new Set(fasi.filter(Boolean)).size > 1;
    return `<table class="mg-arr-articoli"><thead><tr><th scope="col">Articolo</th><th scope="col">Quantità</th>${conFase ? '<th scope="col">Fase</th>' : ''}</tr></thead>
      <tbody>${x.carichi.map((c, i) => `<tr><td><span class="mg-arr-art${trovato(c) ? ' mg-trovato' : ''}">${vuoto(c.articolo)}</span></td><td>${quanto(c)}</td>${conFase ? `<td>${vuoto(fasi[i])}</td>` : ''}</tr>`).join('')}</tbody></table>`;
  };
  const ordiniDi = (b, x) => {
    if (!x || !x.carichi.length) return '';
    const chi = x.fornitori.map(senzaForma).join(', ') || SENZA_NOME;
    return `<div class="mg-bol-ordini" data-legami-bolla="${b.id}">${x.ordini.length
      ? `<p class="mg-bol-titolo">${e(FRASI_LEGAMI.ordini(chi))}</p><div class="mg-bol-vie">${x.ordini.map(o => `<a class="mg-vai-ordine mg-link-cella" href="${ordineHref(commessa, o)}">${e(FRASI_LEGAMI.vaiOrdine(o))} ›</a>`).join('')}</div>`
      : `<p class="mg-sec mg-bol-riga">${e(FRASI_LEGAMI.nessunOrdine(chi))}</p>`}</div>`;
  };
  const dentro = b => {
    const x = suoi(b);
    return `<tr class="mg-tr-dentro mg-arr-dentro" id="mg-bol-dentro-${b.id}" data-dentro="${b.id}"><td colspan="${colonne.length + 1}"><div class="mg-bolla-dentro mg-bol-dentro">
      ${articoli(x)}${x && x.fornitori && x.fornitori.length > 2 ? `<p class="mg-bol-titolo">${e(FRASI_BOLLE.fornitori)}</p><div class="mg-bol-vie">${fornitori(x)}</div>` : ''}${b.da ? `<p class="mg-bol-riga mg-bol-mandata">${e(FRASI_BOLLE.mandata(b.da))}</p>` : ''}${ordiniDi(b, x)}${bottoneFoto(b)}</div></td></tr>`;
  };
  const rigaPc = b => {
    const su = b.id === aperta;
    const classi = ['mg-arr-riga', 'mg-tr-bolla', b.id === chiesta ? 'mg-evidenza' : '', su ? 'mg-aperta' : ''].filter(Boolean).join(' ');
    const nome = `Dettaglio della bolla ${b.numeroTesto || 'senza numero'} di ${b.fornitoreTesto || 'fornitore non indicato'}, scattata il ${dataOraIt(b.scattata)}`;
    return `<tr data-bolla="${b.id}" class="${classi}"${b.id === chiesta ? ' aria-current="true"' : ''}>
    <td class="mg-bol-quando">${e(scattata(b))}</td><td>${cellaFornitore(b)}</td><td>${testo(b.numeroTesto)}</td>
    <td>${cosa(b)}</td><td>${testo(b.faseTesto)}</td><td class="mg-bol-stato">${stato(b)}</td>
    <td class="mg-arr-apri"><button type="button" class="mg-apri" aria-expanded="${su}"${su ? ` aria-controls="mg-bol-dentro-${b.id}"` : ''} aria-label="${e(nome)}"><span class="mg-va mg-va-apri" aria-hidden="true">›</span></button></td></tr>${su ? dentro(b) : ''}`;
  };
  const daRegistrare = elenco => elenco.filter(b => DA_REGISTRARE.includes(b.stato)).length;
  // Ordinando per un'altra colonna, a parità le bolle vanno dalla più recente, in tutti e due i versi:
  // in discendente `ordina` rovescia anche le parità, e qui si entra già rovesciati. Per data restano
  // nell'ordine del telefono, anche quando due sono dello stesso istante.
  const ordinate = viste => {
    if (ordinePc.chiave === 'scattata') return ordina(viste, ordinePc.chiave, ordinePc.verso);
    const recenti = ordina(viste, 'scattata', 'giu');
    return ordina(ordinePc.verso === 'giu' ? recenti.reverse() : recenti, ordinePc.chiave, ordinePc.verso);
  };
  const disegnaPc = () => {
    const delGiorno = righe.filter(b => nelGiorno(b, filtro, oggi));
    const viste = delGiorno.filter(passa);
    corpo.querySelector('#mg-bol-conto').textContent = delGiorno.length
      ? FRASI_BOLLE.conto(viste.length, delGiorno.length, Boolean(cercato), daRegistrare(viste), viste.filter(b => b.stato === 'Scartata').length) : '';
    // Ciò che il filtro «Giorno» nasconde e va ancora registrato si dice comunque.
    const fuori = daRegistrare(righe) - daRegistrare(delGiorno);
    const altri = corpo.querySelector('#mg-bol-altri');
    altri.hidden = fuori === 0;
    altri.textContent = fuori ? FRASI_BOLLE.altriGiorni(fuori) : '';
    if (delGiorno.length === 0) {
      posto.innerHTML = vuotoNeutro(FRASI_BOLLE.nessunaNelGiorno);
      return;
    }
    posto.innerHTML = `<section class="mg-scheda">${viste.length
      ? `<div class="mg-tabella-scorre"><table class="mg-tabella mg-arrivi mg-bolle-pc">
      <colgroup><col class="mg-b-quando"><col class="mg-b-fornitore"><col class="mg-b-bolla"><col><col class="mg-b-fase"><col class="mg-b-stato"><col class="mg-c-apri"></colgroup>
      <thead><tr>${colonne.map(c => testaColonna(c, ordinePc)).join('')}<th class="mg-arr-apri" aria-hidden="true"></th></tr></thead>
      <tbody>${ordinate(viste).map(rigaPc).join('')}</tbody></table></div>`
      : `<p class="mg-pf-niente mg-arr-niente">${e(leg === null ? FRASI_BOLLE.soloMandante : FRASI_ARRIVATO.nessuno(campo.value.trim()))}</p>`}${piede(dati, bolle.length, 'bolle')}</section>`;
  };

  const disegna = () => {
    if (pc) {
      disegnaPc();
      return;
    }
    const visti = righe.filter(b => nelGiorno(b, filtro, oggi));
    if (visti.length === 0) {
      posto.innerHTML = vuotoNeutro(FRASI_BOLLE.nessunaNelGiorno);
      return;
    }
    // Al telefono le bolle vanno per data di scatto, dalla più recente, come da PC
    // (Designer, ritorno sulle schermate del 16/12/2026, punto 5): prima andavano
    // nell'ordine in cui le dà il server, e le date saltavano.
    disegnaTelefono(ordina(visti, 'scattata', 'giu'));
    // Al telefono ogni riga ha il suo ascoltatore, come prima della 0.66.7.
    posto.querySelectorAll('.mg-riga-bolla').forEach(r => r.addEventListener('click', () => apriTelefono(Number(r.dataset.bolla))));
  };

  const apriChiudi = id => {
    aperta = aperta === id ? 0 : id;
    disegna();
  };
  const apriTelefono = id => {
    apriChiudi(id);
    posto.querySelector(`.mg-riga-bolla[data-bolla="${id}"]`)?.focus();
  };
  // Per la tabella da PC (e per «Apri la foto») un ascoltatore solo, sul contenitore:
  // la tabella si ridisegna quando si riordina, si cerca o si apre una riga.
  posto.addEventListener('click', ev => {
    const foto = ev.target.closest('.mg-foto-bolla');
    if (foto) {
      const b = bolle.find(x => x.id === Number(foto.dataset.fotoBolla));
      if (b) apriFotoBolla(commessa, b);
      return;
    }
    if (!pc) return;
    const colonna = ev.target.closest('.mg-ordina');
    if (colonna) {
      const k = colonna.dataset.chiave;
      if (ordinePc.chiave === k) ordinePc.verso = ordinePc.verso === 'giu' ? 'su' : 'giu';
      else Object.assign(ordinePc, { chiave: k, verso: 'su' });
      disegna();
      posto.querySelector(`.mg-ordina[data-chiave="${k}"]`)?.focus();
      return;
    }
    // Tutta la riga è il comando, tranne i collegamenti; la freccia è il suo comando da tastiera.
    if (ev.target.closest('a, .mg-tr-dentro')) return;
    const r = ev.target.closest('tr.mg-tr-bolla');
    if (!r) return;
    const id = Number(r.dataset.bolla);
    apriChiudi(id);
    // Il fuoco torna alla freccia solo da tastiera (Invio e Spazio danno un clic senza conteggio).
    if (!ev.detail) posto.querySelector(`tr[data-bolla="${id}"] .mg-apri`)?.focus({ preventScroll: true });
  });
  if (campo) {
    campo.addEventListener('input', () => {
      cercato = piana(campo.value).trim();
      disegna();
    });
    corpo.querySelector('#mg-bol-altri').addEventListener('click', () => {
      filtro = 'tutte';
      if (menu) menu.value = filtro;
      // La ricerca si toglie: le bolle annunciate devono vedersi.
      campo.value = '';
      cercato = '';
      Object.assign(ordinePc, { chiave: 'statoOrdine', verso: 'su' });
      disegna();
      // Il comando sparisce: il fuoco va alla colonna su cui si è ordinato.
      posto.querySelector('.mg-ordina[data-chiave="statoOrdine"]')?.focus({ preventScroll: true });
    });
  }
  if (menu) {
    menu.onchange = () => {
      filtro = GIORNI.some(g => g.id === menu.value) ? menu.value : GIORNO_INIZIALE;
      disegna();
    };
  }
  disegna();
  if (!prima) evidenzia(corpo, chiesta);
  return nuovi => {
    leg = nuovi;
    for (const b of righe) {
      const chi = leg ? chiDellaBolla(leg.perBolla.get(b.id)) : null;
      b.fornitoreTesto = chi ? chi.fornitori.join(', ') : '';
      b.numeroTesto = chi ? chi.numeri.join(', ') : '';
    }
    disegna();
    if (pc && !prima) evidenzia(corpo, chiesta);
  };
}

// La foto della bolla nel visore unico (dalla 0.66.7, decisione di Francesco del
// 15/12/2026): la legge la funzione del Magazzino, col suo permesso.
function apriFotoBolla(commessa, b) {
  assicuraStileFoto();
  const didascalia = FRASI_LEGAMI.vaiBolla(b);
  apriVisore([{
    didascalia,
    carica: async () => {
      try {
        return await fotoBolla(commessa, b.id);
      } catch (err) {
        const x = new Error(fraseDi(err));
        x.caso = err.caso || 'inatteso';
        throw x;
      }
    },
  }], 0, didascalia);
}

// La commessa della pagina aperta, dall'indirizzo (`#/magazzino/<commessa>/…`).
function commessaDi() {
  const m = /^#\/magazzino\/([^/?]+)/.exec(location.hash || '');
  try { return m ? decodeURIComponent(m[1]) : ''; } catch { return ''; }
}

// Porta in vista la riga chiesta (la bolla, o l'ordine da PC), appena è disegnata.
function evidenzia(corpo, id, chiave = 'bolla') {
  if (!id) return;
  inVista(() => corpo.querySelector(`[data-${chiave}="${id}"]`), 'center');
}
function inVista(quale, block) {
  setTimeout(() => {
    const r = quale();
    if (r && r.scrollIntoView) r.scrollIntoView({ block });
  }, 0);
}

// --- Per fornitore (dalla 0.63.0, consegna §7) ---------------------------------------
// I testi di questa vista vanno al Designer prima del rilascio.
// Testi definitivi del Designer (ritorno del 09/12/2026 alle 22:04).
export const FRASI_FORNITORI = {
  vuoto: 'Nessun materiale arrivato e nessun ordine aperto per questo cantiere.',
  nessuno: cercato => `Nessun fornitore o materiale con «${cercato}».`,
  // La ricerca trova qualcosa, ma non in quella settimana: dire «nessuno» sarebbe falso.
  nonInSettimana: (cercato, settimana) => `Per «${cercato}» nessun ordine ${settimana === SENZA_SETTIMANA ? 'senza data prevista'
    : `nella ${etichettaSettimana(settimana).replace(/^S/, 's')}`}. Si trova con «Tutte le settimane».`,
  parziale: 'Dati parziali: alcuni elenchi sono più lunghi di quanto l\'app legge. Avvisa Francesco.',
  filtro: 'Consegna prevista',
  senzaData: 'Senza data',
};
// La frase dell'elenco vuoto: per la sola ricerca, o per la settimana che la svuota.
function nessunTrovato(blocchi, { cerca, settimana }) {
  const q = cerca.trim();
  const altrove = q && settimana && filtra(blocchi, { cerca }).length > 0;
  return altrove ? FRASI_FORNITORI.nonInSettimana(q, settimana) : FRASI_FORNITORI.nessuno(q);
}
function disegnaFornitori(corpo, risposte, pc, commessa, parametri, ritorno) {
  // Da PC le bolle possono mancare (lettura fallita): `risposte.bolle` è null.
  const blocchi = raggruppa({ ordini: risposte.ordini.ordini || [], carichi: risposte.arrivato.carichi || [], bolle: (risposte.bolle && risposte.bolle.bolle) || [] });
  if (blocchi.length === 0) {
    corpo.innerHTML = vuotoNeutro(FRASI_FORNITORI.vuoto);
    return;
  }
  const settimane = settimaneDi(blocchi);
  // Il fornitore chiesto da un collegamento (`?fornitore=<numero in Fornitori>`) si apre e si porta in vista.
  const chiesto = Number(parametri && parametri.get && parametri.get('fornitore')) || 0;
  const suo = chiesto ? blocchi.find(b => b.ids.includes(chiesto)) : null;
  const prima = ritorno.vista;
  const stato = { cerca: '', settimana: '', aperti: new Set(suo ? [suo.nome] : []) };
  if (prima) Object.assign(stato, { cerca: prima.cerca, settimana: settimane.includes(prima.settimana) ? prima.settimana : '', aperti: new Set(prima.aperti) });
  const lette = Object.values(risposte).filter(Boolean);
  const letti = lette.map(r => r.letto).filter(Boolean).sort();
  const ora = oraIt(letti[0]);
  const troncato = lette.some(r => r.troncato);
  // Da PC il filtro c'è solo se almeno un ordine aperto ha la data di consegna.
  const conFiltro = pc ? settimane.some(s => s !== SENZA_SETTIMANA) : settimane.length > 0;
  corpo.innerHTML = `<div class="mg-pf-filtri">
      <label class="mg-filtro mg-pf-cerca"><span class="mg-k">Cerca</span>
        <input type="search" id="mg-pf-cerca" placeholder="Fornitore o materiale" aria-label="Cerca fornitore o materiale" autocomplete="off" enterkeyhint="search"></label>
      ${conFiltro ? `<label class="mg-filtro mg-pf-settimane"><span class="mg-k">${e(FRASI_FORNITORI.filtro)}</span>
        <select id="mg-pf-settimana" aria-label="Settimana di consegna degli ordini"><option value="">Tutte le settimane</option>
          ${settimane.map(s => `<option value="${e(s)}">${e(s === SENZA_SETTIMANA ? FRASI_FORNITORI.senzaData : etichettaSettimana(s))}</option>`).join('')}</select></label>` : ''}
    </div>
    <div id="mg-pf-blocchi" class="mg-pf-blocchi"></div>
    <div class="mg-piede mg-pf-piede">${ora ? `Elenco aggiornato alle ${ora}` : ''}${troncato ? ` · ${e(FRASI_FORNITORI.parziale)}` : ''}</div>`;
  const posto = corpo.querySelector('#mg-pf-blocchi');
  if (pc) {
    tabellaFornitori(corpo, posto, blocchi, { commessa, suo, prima, settimana: conFiltro ? stato.settimana : '', bolleLette: Boolean(risposte.bolle), bolleTroncate: Boolean(risposte.bolle && risposte.bolle.troncato), ritorno });
    return;
  }
  const disegna = () => {
    const visti = filtra(blocchi, stato);
    const filtrato = Boolean(stato.cerca.trim() || stato.settimana);
    posto.innerHTML = visti.length
      ? disegnaBlocchi(visti, { commessa, aperti: stato.aperti, tuttiAperti: filtrato, bolleTroncate: Boolean(risposte.bolle.troncato) })
      : `<p class="mg-pf-niente mg-pf-nessuno">${e(nessunTrovato(blocchi, stato))}</p>`;
    posto.querySelectorAll('.mg-pf-blocco').forEach(d => d.addEventListener('toggle', () => {
      if (filtrato) return;
      if (d.open) stato.aperti.add(d.dataset.fornitore);
      else stato.aperti.delete(d.dataset.fornitore);
    }));
  };
  corpo.querySelector('#mg-pf-cerca').addEventListener('input', ev => { stato.cerca = ev.target.value; disegna(); });
  const sel = corpo.querySelector('#mg-pf-settimana');
  if (sel) sel.addEventListener('change', ev => { stato.settimana = ev.target.value; disegna(); });
  corpo.querySelector('#mg-pf-cerca').value = stato.cerca;
  if (sel) sel.value = stato.settimana;
  disegna();
  // Le bolle di un blocco stanno in una parte sua, da aprire: anche quella torna com'era.
  const bolleAperte = () => [...posto.querySelectorAll('.mg-pf-bolle[open]')].map(d => d.closest('.mg-pf-blocco').dataset.fornitore);
  if (prima) posto.querySelectorAll('.mg-pf-bolle').forEach(d => { d.open = prima.bolle.includes(d.closest('.mg-pf-blocco').dataset.fornitore); });
  ritorno.stato = () => ({ cerca: stato.cerca, settimana: stato.settimana, aperti: [...stato.aperti], bolle: bolleAperte() });
  if (suo && !prima) inVista(() => posto.querySelector('.mg-pf-blocco[open]'), 'start');
}

// --- Per fornitore da PC (30/12/2026): «con quali fornitori lavora questo cantiere, e che cosa
// c'è con ciascuno?». Una riga per fornitore, una sola aperta alla volta: ordini aperti, ultime
// bolle, materiali (prima ciò che è corto: i materiali possono essere decine).
export const FRASI_FORNITORI_PC = {
  materiale: 'Materiale arrivato',
  ordini: 'Ordini aperti',
  passate: n => `${n} ${n === 1 ? 'passata' : 'passate'}`,
  consegna: quando => `consegna prevista ${quando}`,
  // Si dice una volta, nel titolo: in riga si tace.
  senzaConsegna: n => `${n} senza consegna prevista`,
  passateSu: (n, tutti) => `${n} ${n === 1 ? 'passata' : 'passate'} su ${tutti} ${tutti === 1 ? 'ordine aperto' : 'ordini aperti'}`,
};

function tabellaFornitori(corpo, posto, blocchi, { commessa, suo, prima, settimana, bolleLette, bolleTroncate, ritorno }) {
  const oggi = giornoDiRoma(new Date().toISOString());
  const campo = corpo.querySelector('#mg-pf-cerca');
  const sel = corpo.querySelector('#mg-pf-settimana');
  const stato = { cerca: '', settimana: '' };
  const ordine = { chiave: 'fornitore', verso: 'su' };
  // `aperto` è la riga scelta da chi guarda; `trovato` quella aperta dalla ricerca di un
  // materiale, che vale finché si cerca.
  let aperto = suo ? suo.nome : '';
  let trovato = null;
  // La ricerca apre la riga finché chi guarda non la chiude o non ne sceglie una: anche se intanto non trova niente.
  let segue = false;
  if (prima) {
    Object.assign(stato, { cerca: prima.cerca || '', settimana });
    Object.assign(ordine, prima.ordine);
    aperto = prima.aperto || '';
  }
  campo.value = stato.cerca;
  if (sel) sel.value = stato.settimana;
  const inVistaAperto = () => (trovato === null ? aperto : trovato);
  ritorno.stato = () => ({ cerca: stato.cerca, settimana: stato.settimana, aperto, daRicerca: segue, ordine: { ...ordine } });

  const ultimoDi = b => b.tutti.materiali.reduce((u, m) => ((m.ultimo || '') > u ? m.ultimo : u), '');
  const cercato = () => chiaveTesto(stato.cerca);
  // `blocchi` arriva già in ordine di nome, chi non ha il nome in fondo.
  const ordinati = viste => {
    if (ordine.chiave === 'fornitore') {
      if (ordine.verso !== 'giu') return viste;
      return viste.filter(b => !b.senzaNome).reverse().concat(viste.filter(b => b.senzaNome));
    }
    const segno = ordine.verso === 'giu' ? -1 : 1;
    // Chi non ha un arrivo sta in fondo, nei due versi.
    return [...viste].sort((a, b) => {
      const x = ultimoDi(a); const y = ultimoDi(b);
      if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1);
      return segno * x.localeCompare(y);
    });
  };

  // «GG/MM»; l'anno si scrive solo se non è quello di adesso.
  const corta = v => {
    const g = v ? giorno(v) : '';
    if (!g) return '';
    return g.slice(0, 4) === oggi.slice(0, 4) ? `${g.slice(8, 10)}/${g.slice(5, 7)}` : dataIt(g);
  };
  const zero = '<span class="mg-sec">—</span>';
  // «—» solo se il fornitore non ne ha; se ricerca o settimana ne tolgono, «1 di 7».
  const conta = (visti, tutti) => (!tutti ? zero : visti === tutti ? tutti : `${visti} di ${tutti}`);
  const titolo = t => `<p class="mg-bol-titolo">${e(t)}</p>`;
  const frase = t => `<p class="mg-sec mg-bol-riga">${e(t)}</p>`;

  const ordiniDentro = b => {
    if (!b.ordini.length) return frase(nessunOrdine(b.tutti.ordini.length));
    const recenti = [...b.ordini].sort((x, y) => giorno(y.data).localeCompare(giorno(x.data)) || y.id - x.id);
    return recenti.map(o => `<div class="mg-pf-ord" data-ordine="${o.id}"><a class="mg-vai-ordine mg-link-cella" href="${ordineHref(commessa, o)}">Ordine del ${e(corta(o.data) || '—')}${o.numero ? ` · n. ${e(o.numero)}` : ''} ›</a>
      ${o.consegnaPrevista ? `<span class="mg-sec">${e(FRASI_FORNITORI_PC.consegna(corta(o.consegnaPrevista)))}</span>` : ''}${passata(o, oggi) ? `<span class="mg-in-ritardo mg-passata">${e(FRASI_ORDINI.passata)}</span>` : ''}</div>`).join('');
  };
  const titoloOrdini = b => {
    const senza = b.ordini.filter(o => !o.consegnaPrevista).length;
    return titolo(senza ? `${FRASI_FORNITORI_PC.ordini} · ${FRASI_FORNITORI_PC.senzaConsegna(senza)}` : FRASI_FORNITORI_PC.ordini);
  };
  const nomeBolla = x => {
    if (!x.numero && x.bolla) return FRASI_LEGAMI.vaiBolla(x.bolla);
    const che = x.numero ? FRASI_BOLLE.numeri([x.numero]) : 'senza numero';
    return x.arrivato ? FRASI_ORDINI.numeroBolla(che, corta(x.arrivato)) : `Bolla ${che}`;
  };
  const bolleDentro = bolle => {
    if (!bolleLette) return frase(FRASI_ORDINI.bolleNonLette);
    if (!bolle.length) return frase(FRASI_ORDINI.nessunaBollaSenzaData);
    const altre = bolle.length - BOLLE_IN_VISTA;
    const voci = bolle.slice(0, BOLLE_IN_VISTA).map(x => {
      if (x.bolla) return `<a class="mg-pf-bolla mg-vai-bolla mg-link-cella" href="${bollaHref(commessa, x.bolla)}" data-bolla="${x.bolla.id}">${e(nomeBolla(x))} ›</a>`;
      const perche = percheNonSiApre(x, bolleTroncate);
      return `<span class="mg-pf-bolla">${e(nomeBolla(x))}${perche ? ` <span class="mg-sec">${e(perche)}</span>` : ''}</span>`;
    });
    // «e altre N» va a capo insieme all'ultima bolla, mai da sola.
    if (altre > 0) voci.push(`<span class="mg-bol-coda">${voci.pop()}<span class="mg-sec mg-ord-altre">${e(FRASI_ORDINI.altreBolle(altre))}</span></span>`);
    return `${titolo(FRASI_ORDINI.bolleSenzaData)}<div class="mg-bol-vie">${voci.join('')}</div>`;
  };
  const materialiDentro = (b, perMateriale) => {
    if (b.soloPrestazioni) return frase(`${SOLO_PRESTAZIONI}.`);
    // Con una ricerca il blocco può avere solo l'ordine col materiale cercato: non è «niente arrivato».
    if (!b.materiali.length) return frase(nessunMateriale(b.tutti.materiali.length));
    // Dal più recente; a parità di giorno per nome (l'ordine in cui arrivano).
    const recenti = [...b.materiali].sort((x, y) => (y.ultimo || '').localeCompare(x.ultimo || ''));
    return `${titolo(FRASI_FORNITORI_PC.materiale)}<table class="mg-arr-articoli mg-pf-materiali">
      <colgroup><col><col class="mg-pf-c-q"><col class="mg-pf-c-u"><col class="mg-pf-c-d"></colgroup>
      <thead><tr><th scope="col">Materiale</th><th scope="col">Quantità</th><th scope="col">Unità</th><th scope="col">Ultimo arrivo</th></tr></thead>
      <tbody>${recenti.map(m => `<tr data-materiale="${e(m.articolo)}"><td><span class="mg-arr-cosa"><span class="mg-arr-nome${perMateriale && chiaveTesto(m.articolo).includes(cercato()) ? ' mg-trovato' : ''}" title="${e(m.articolo)}">${e(m.articolo || '—')}</span>${m.daConfermare
        ? `<span class="mg-da-confermare mg-arr-altri">${e(fraseFaseDaConfermare(m))}</span>` : ''}</span></td>
        <td>${e(quantita(m.quantita))}</td><td class="mg-sec">${vuoto(m.unita)}</td><td>${e(corta(m.ultimo) || '—')}</td></tr>`).join('')}</tbody></table>`;
  };

  const riga = (b, i) => {
    const su = b.nome === inVistaAperto();
    const passate = b.tutti.ordini.filter(o => passata(o, oggi)).length;
    const bolle = b.tutti.bolle;
    const perMateriale = Boolean(cercato()) && !chiaveTesto(b.nome).includes(cercato());
    const id = `mg-pf-dentro-${i}`;
    return `<tr data-fornitore="${e(b.nome)}" class="mg-arr-riga mg-tr-fornitore${su ? ' mg-aperta' : ''}">
    <td><span class="mg-bol-testo mg-pf-nome${b.senzaNome ? ' mg-non-letto' : ''}" title="${e(b.nome)}">${e(senzaForma(b.nome) || b.nome)}</span></td>
    <td>${conta(b.materiali.length, b.tutti.materiali.length)}</td><td class="mg-bol-quando">${corta(ultimoDi(b)) ? e(corta(ultimoDi(b))) : zero}</td>
    <td class="mg-ord-consegna"><span class="mg-ord-data">${conta(b.ordini.length, b.tutti.ordini.length)}${passate ? `<span class="mg-in-ritardo mg-passata" title="${e(FRASI_FORNITORI_PC.passateSu(passate, b.tutti.ordini.length))}">${e(FRASI_FORNITORI_PC.passate(passate))}</span>` : ''}</span></td>
    <td>${bolle.length || zero}</td>
    <td class="mg-arr-apri"><button type="button" class="mg-apri" aria-expanded="${su}"${su ? ` aria-controls="${id}"` : ''} aria-label="${e(`Dettaglio di ${b.nome}`)}"><span class="mg-va mg-va-apri" aria-hidden="true">›</span></button></td></tr>${su
      ? `<tr class="mg-tr-dentro mg-arr-dentro" id="${id}"><td colspan="6"><div class="mg-bol-dentro" data-fornitore="${e(b.nome)}">
      <section class="mg-pf-sez-ordini" aria-label="Ordini aperti con ${e(b.nome)}">${titoloOrdini(b)}${ordiniDentro(b)}</section>
      <section class="mg-pf-sez-bolle" aria-label="Bolle di ${e(b.nome)}">${bolleDentro(bolle)}</section>
      <section class="mg-pf-sez-materiali" aria-label="Materiale arrivato da ${e(b.nome)}">${materialiDentro(b, perMateriale)}</section></div></td></tr>` : ''}`;
  };
  const colonne = [
    { chiave: 'fornitore', titolo: 'Fornitore', ordina: true },
    { chiave: 'materiali', titolo: 'Materiali arrivati' },
    { chiave: 'ultimo', titolo: 'Ultimo arrivo', ordina: true },
    { chiave: 'ordini', titolo: 'Ordini aperti' },
    { chiave: 'bolle', titolo: 'Bolle' },
  ];
  const disegna = () => {
    const viste = ordinati(filtra(blocchi, stato));
    posto.innerHTML = viste.length
      ? `<section class="mg-scheda"><div class="mg-tabella-scorre"><table class="mg-tabella mg-arrivi mg-bolle-pc mg-pf-pc">
      <colgroup><col><col class="mg-pf-c-materiali"><col class="mg-pf-c-ultimo"><col class="mg-pf-c-ordini"><col class="mg-pf-c-bolle"><col class="mg-c-apri"></colgroup>
      <thead><tr>${colonne.map(c => testaColonna(c, ordine)).join('')}<th class="mg-arr-apri" aria-hidden="true"></th></tr></thead>
      <tbody>${viste.map(riga).join('')}</tbody></table></div></section>`
      : `<p class="mg-pf-niente mg-pf-nessuno">${e(nessunTrovato(blocchi, stato))}</p>`;
  };
  // Il materiale cercato apre la riga: la prima trovata non per il nome del fornitore.
  const apriTrovato = () => {
    const q = cercato();
    const b = q ? ordinati(filtra(blocchi, stato)).find(x => !chiaveTesto(x.nome).includes(q)) : null;
    trovato = b ? b.nome : null;
  };
  posto.addEventListener('click', ev => {
    const colonna = ev.target.closest('.mg-ordina');
    if (colonna) {
      const k = colonna.dataset.chiave;
      if (ordine.chiave === k) ordine.verso = ordine.verso === 'giu' ? 'su' : 'giu';
      else Object.assign(ordine, { chiave: k, verso: 'su' });
      disegna();
      posto.querySelector(`.mg-ordina[data-chiave="${k}"]`)?.focus();
      return;
    }
    // Tutta la riga è il comando; la freccia è il suo comando da tastiera.
    if (ev.target.closest('a, .mg-tr-dentro')) return;
    const r = ev.target.closest('tr.mg-tr-fornitore');
    if (!r) return;
    const nome = r.dataset.fornitore;
    aperto = inVistaAperto() === nome ? '' : nome;
    trovato = null;
    segue = false;
    disegna();
    if (!ev.detail) [...posto.querySelectorAll('tr.mg-tr-fornitore')].find(x => x.dataset.fornitore === nome)?.querySelector('.mg-apri')?.focus({ preventScroll: true });
  });
  campo.addEventListener('input', () => {
    stato.cerca = campo.value;
    segue = Boolean(cercato());
    apriTrovato();
    disegna();
  });
  if (sel) sel.addEventListener('change', () => {
    stato.settimana = sel.value;
    if (segue) apriTrovato();
    disegna();
  });
  if (prima && prima.daRicerca) {
    segue = true;
    apriTrovato();
  }
  disegna();
  if (suo && !prima) inVista(() => posto.querySelector('tr.mg-tr-fornitore.mg-aperta'), 'start');
}

function vuotoNeutro(frase) {
  return `<section class="mg-scheda mg-vuoto"><span class="mg-tondo" aria-hidden="true">📦</span><p class="mg-vuoto-frase">${e(frase)}</p></section>`;
}

// --- Ordini aperti (M5) ---------------------------------------------------------------
function misuratore(o) {
  const n = o.righe.length;
  const parte = n ? Math.round((o.arrivate / n) * 100) : 0;
  // Dalla 0.73.0 (Designer, n. 35): «0 di 2 righe complete · 2 in parte». Completa = manca zero;
  // in parte = qualcosa è arrivato e manca ancora (risposta del Magazzino, 19/12/2026).
  const inParte = o.righe.filter(r => r.arrivata > 0 && r.manca > 0).length;
  const frase = `${o.arrivate} di ${plurale(n, 'riga completa', 'righe complete')}${inParte > 0 ? ` · ${inParte} in parte` : ''}`;
  return `<span class="mg-misura" role="img" aria-label="${frase}"><b style="width:${parte}%"></b></span>
    <span class="mg-sec">${frase}</span>`;
}

// Un consegnato superiore all'ordinato non è «più completo»: di solito è la consegna di un altro
// ordine agganciata male, e va segnalato (runbook del Magazzino, risposta del 19/12/2026).
function eccesso(r) {
  return typeof r.ordinata === 'number' && r.arrivata > r.ordinata
    ? ' <span class="mg-in-ritardo mg-eccesso">Oltre l’ordinato</span>' : '';
}

function tabellaOrdine(o) {
  return `<table class="mg-arr-articoli">
    <thead><tr><th scope="col">Articolo</th><th scope="col" class="mg-num">Ordinato</th><th scope="col" class="mg-num">Arrivato</th><th scope="col" class="mg-num">Residuo</th><th scope="col">Unità</th></tr></thead>
    <tbody>${o.righe.map(r => `<tr><td>${vuoto(r.articolo)}</td><td class="mg-num">${e(quantita(r.ordinata))}</td><td class="mg-num">${e(quantita(r.arrivata))}${eccesso(r)}</td>
      <td class="mg-num">${r.manca > 0 ? `<b>${e(quantita(r.manca))}</b>` : `<span class="mg-sec">${e(quantita(r.manca))}</span>`}</td><td class="mg-sec">${e(r.unita)}</td></tr>`).join('')}</tbody>
  </table>`;
}

// --- Ordini aperti da PC (30/12/2026): «quali ordini non risultano ancora arrivati?» --
// Quasi nessuna riga ha una quantità consegnata: la pagina dice che cosa risulta, mai che un ordine
// è in ritardo o che la merce manca in cantiere.
export const FRASI_ORDINI = {
  cerca: 'Articolo, fornitore o ordine',
  nessuno: cercato => `Nessun ordine con «${cercato}».`,
  conto: (viste, tutti, cercando, passate) => [
    `${cercando ? `${viste} di ` : ''}${tutti} ${tutti === 1 ? 'ordine' : 'ordini'}`,
    passate ? `${passate} con consegna prevista passata` : '',
  ].filter(Boolean).join(' · '),
  passata: 'Passata',
  tuttoArrivato: 'Tutto arrivato',
  // «Registrate»: una bolla non ancora lavorata non ha un fornitore e non si può contare.
  bolle: 'Bolle registrate di questo fornitore dopo l\'ordine',
  bolleSenzaData: 'Bolle registrate di questo fornitore',
  nessunaBolla: 'Nessuna bolla registrata di questo fornitore dopo l\'ordine.',
  nessunaBollaSenzaData: 'Nessuna bolla registrata di questo fornitore.',
  senzaFornitore: 'L\'ordine non ha un fornitore: le bolle non si possono cercare.',
  numeroBolla: (numeri, quando) => `Bolla ${numeri} · ${quando}`,
  complete: (complete, righe) => `${complete} di ${righe} arrivati`,
  bolleNonLette: 'Le bolle non si leggono.',
  altreBolle: n => (n === 1 ? 'e un\'altra' : `e altre ${n}`),
  senzaRighe: 'Quest\'ordine non ha righe.',
};
const BOLLE_IN_VISTA = 5;

function disegnaOrdiniPc(corpo, dati, parametri, ritorno) {
  const ordini = dati.ordini || [];
  const commessa = commessaDi();
  const oggi = giornoDiRoma(new Date().toISOString());
  const chiesto = Number(parametri && parametri.get && parametri.get('ordine'));
  const esiste = id => ordini.some(o => o.id === id);
  let aperto = esiste(chiesto) ? chiesto : 0;
  let leg;
  const ordine = { chiave: 'data', verso: 'giu' };
  const prima = ritorno.vista;
  if (prima) {
    aperto = esiste(prima.aperto) ? prima.aperto : 0;
    Object.assign(ordine, prima.ordine);
  }
  corpo.innerHTML = `<div class="mg-pf-filtri mg-arr-filtri">
      <label class="mg-filtro mg-pf-cerca"><span class="mg-k">Cerca</span>
        <input type="search" id="mg-ord-cerca" placeholder="${e(FRASI_ORDINI.cerca)}" aria-label="Cerca articolo, fornitore o ordine" autocomplete="off" enterkeyhint="search"></label>
      <span class="mg-arr-conto" id="mg-ord-conto" role="status"></span>
    </div><div id="mg-ordini-elenco"></div>`;
  const posto = corpo.querySelector('#mg-ordini-elenco');
  const campo = corpo.querySelector('#mg-ord-cerca');
  if (prima) campo.value = prima.cerca || '';
  let cercato = piana(campo.value).trim();
  ritorno.stato = () => ({ aperto, ordine: { ...ordine }, cerca: campo.value });

  const contiene = v => piana(v).includes(cercato);
  const trovato = r => Boolean(cercato) && contiene(r.articolo);
  const passa = o => !cercato || contiene(o.fornitore) || contiene(o.numero) || o.righe.some(r => contiene(r.articolo));
  // Dal più recente; a parità di data l'ultimo registrato. È anche l'ordine delle parità.
  const recenti = [...ordini].sort((a, b) => giorno(b.data).localeCompare(giorno(a.data)) || b.id - a.id);
  const valore = { fornitore: o => senzaForma(o.fornitore), consegnaPrevista: o => (o.consegnaPrevista ? giorno(o.consegnaPrevista) : '') };
  const ordinati = viste => {
    const base = recenti.filter(o => viste.includes(o));
    // Per data dell'ordine le parità si capovolgono col verso; chi non ha la data sta in fondo.
    if (ordine.chiave === 'data') {
      const con = base.filter(o => giorno(o.data));
      if (ordine.verso !== 'giu') con.reverse();
      return con.concat(base.filter(o => !giorno(o.data)));
    }
    const segno = ordine.verso === 'giu' ? -1 : 1;
    const v = valore[ordine.chiave];
    // Chi non ha il valore sta in fondo, nei due versi.
    return base.sort((a, b) => {
      const x = v(a); const y = v(b);
      if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1);
      return segno * x.localeCompare(y, 'it', { numeric: true });
    });
  };

  // «GG/MM»; l'anno si scrive solo se non è quello di adesso.
  const data = v => {
    if (!v) return '<span class="mg-sec">—</span>';
    const g = giorno(v);
    return e(g.slice(0, 4) === oggi.slice(0, 4) ? `${g.slice(8, 10)}/${g.slice(5, 7)}` : dataIt(v));
  };
  const testo = v => (v ? `<span class="mg-bol-testo" title="${e(v)}">${e(v)}</span>` : '<span class="mg-sec">—</span>');
  const cosa = o => {
    if (!o.righe.length) return '<span class="mg-sec">—</span>';
    const mancanti = nonArrivate(o);
    const oltre = o.righe.map(eccesso).find(Boolean) || '';
    if (!mancanti.length) return `<span class="mg-arr-cosa"><span class="mg-arr-nome">${e(FRASI_ORDINI.tuttoArrivato)}</span>${oltre}</span>`;
    const r = mancanti.find(trovato) || mancanti[0];
    const quanto = typeof r.manca === 'number' ? r.manca : r.ordinata;
    const complete = o.righe.length - mancanti.length;
    return `<span class="mg-arr-cosa"><span class="mg-arr-nome${trovato(r) ? ' mg-trovato' : ''}" title="${e(r.articolo || '')}">${vuoto(r.articolo)}</span><span aria-hidden="true">·</span><span class="mg-arr-quanto">${e(quantita(quanto))} ${e(r.unita)}</span>${mancanti.length > 1
      ? `<span class="mg-sec mg-arr-altri">+ ${plurale(mancanti.length - 1, 'articolo', 'articoli')}</span>` : ''}${complete
      ? `<span class="mg-sec" aria-hidden="true">·</span><span class="mg-sec mg-arr-altri mg-ord-complete">${e(FRASI_ORDINI.complete(complete, o.righe.length))}</span>` : ''}${oltre}</span>`;
  };
  // «Bolla n. 105 · 05/12», coi soli numeri letti dai carichi del fornitore dell'ordine;
  // senza numero, data e ora. Più bolle dello stesso giorno restano distinguibili.
  const giornoBreve = g => (g.slice(0, 4) === oggi.slice(0, 4) ? `${g.slice(8, 10)}/${g.slice(5, 7)}` : dataIt(g));
  const nomeBolla = (b, o) => {
    const carichi = (leg.perBolla.get(b.id) || { carichi: [] }).carichi;
    const numeri = [...new Set(carichi.filter(c => c.bolla && chiaveTesto(c.fornitore) === chiaveTesto(o.fornitore)).map(c => c.bolla))];
    const g = giorno(b.scattata);
    if (!numeri.length || !g) return FRASI_LEGAMI.vaiBolla(b);
    return FRASI_ORDINI.numeroBolla(FRASI_BOLLE.numeri(numeri), giornoBreve(g));
  };
  // In vista «n. 105 · 05/12»: «Bolla» lo dice il titolo, e resta per il lettore di schermo.
  const breve = t => (t.startsWith('Bolla n.') ? `<span class="mg-solo-lettore">Bolla </span>${e(t.slice(6))}` : e(t));
  const bolleDopo = o => {
    if (!chiaveTesto(o.fornitore)) return `<p class="mg-sec mg-bol-riga">${e(FRASI_ORDINI.senzaFornitore)}</p>`;
    if (leg === undefined) return `<p class="mg-sec mg-bol-riga">${e(FRASI_LEGAMI.inLetturaBolle)}</p>`;
    if (leg === null) return `<p class="mg-sec mg-bol-riga">${e(FRASI_ORDINI.bolleNonLette)}</p>`;
    const dal = giorno(o.data);
    // Con la foto si aprono; senza, restano in testo. Insieme, dalla più recente.
    const bolle = [
      ...(leg.perOrdine.get(o.id) || []).map(b => ({ g: giorno(b.scattata), b })),
      ...(leg.senzaFotoPerOrdine.get(o.id) || []).map(x => ({ g: giorno(x.arrivato), x })),
    ].filter(v => v.g >= dal).sort((p, q) => q.g.localeCompare(p.g));
    if (!bolle.length) {
      const frase = dal ? FRASI_ORDINI.nessunaBolla : FRASI_ORDINI.nessunaBollaSenzaData;
      return `<p class="mg-sec mg-bol-riga">${e(leg.bolleTroncate ? frase.replace(/\.$/, ' fra le più recenti.') : frase)}</p>`;
    }
    const voci = bolle.slice(0, BOLLE_IN_VISTA).map(({ b, x, g }) => {
      if (b) return `<a class="mg-vai-bolla mg-link-cella" href="${bollaHref(commessa, b)}">${breve(nomeBolla(b, o))} ›</a>`;
      const che = x.numero ? FRASI_BOLLE.numeri([x.numero]) : 'senza numero';
      const perche = percheNonSiApre(x, leg.bolleTroncate);
      return `<span class="mg-sec mg-ord-sciolta">${breve(g ? FRASI_ORDINI.numeroBolla(che, giornoBreve(g)) : `Bolla ${che}`)}${perche ? ` ${e(perche)}` : ''}</span>`;
    });
    const altre = bolle.length - BOLLE_IN_VISTA;
    // «e altre N» va a capo insieme all'ultima bolla, mai da sola.
    if (altre > 0) voci.push(`<span class="mg-bol-coda">${voci.pop()}<span class="mg-sec mg-ord-altre">${e(FRASI_ORDINI.altreBolle(altre))}</span></span>`);
    return `<p class="mg-bol-titolo">${e(dal ? FRASI_ORDINI.bolle : FRASI_ORDINI.bolleSenzaData)}</p><div class="mg-bol-vie mg-ord-vie">${voci.join('')}</div>`;
  };
  const dentro = o => `<tr class="mg-tr-dentro mg-arr-dentro" id="mg-ord-dentro-${o.id}" data-dentro="${o.id}"><td colspan="6"><div class="mg-bol-dentro" data-ordine="${o.id}">
      ${o.righe.length ? tabellaOrdine(o) : `<p class="mg-sec mg-bol-riga">${e(FRASI_ORDINI.senzaRighe)}</p>`}${bolleDopo(o)}</div></td></tr>`;
  const riga = o => {
    const su = o.id === aperto;
    const classi = ['mg-arr-riga', 'mg-tr-ordine', o.id === chiesto ? 'mg-evidenza' : '', su ? 'mg-aperta' : ''].filter(Boolean).join(' ');
    const nome = `Dettaglio dell'ordine ${o.numero || 'senza numero'} di ${o.fornitore || 'fornitore non indicato'}, del ${dataIt(o.data) || '—'}`;
    return `<tr data-ordine="${o.id}" class="${classi}"${o.id === chiesto ? ' aria-current="true"' : ''}>
    <td class="mg-bol-quando">${data(o.data)}</td><td>${o.fornitore
      ? `<span class="mg-bol-fornitori" title="${e(o.fornitore)}">${fornitoreHtml(commessa, senzaForma(o.fornitore), o.idFornitore)}</span>`
      : '<span class="mg-non-letto mg-bol-testo">Fornitore non indicato</span>'}</td><td>${testo(o.numero)}</td><td>${cosa(o)}</td>
    <td class="mg-ord-consegna"><span class="mg-ord-data">${data(o.consegnaPrevista)}${passata(o, oggi) ? `<span class="mg-in-ritardo mg-passata">${e(FRASI_ORDINI.passata)}</span>` : ''}</span></td>
    <td class="mg-arr-apri"><button type="button" class="mg-apri" aria-expanded="${su}"${su ? ` aria-controls="mg-ord-dentro-${o.id}"` : ''} aria-label="${e(nome)}"><span class="mg-va mg-va-apri" aria-hidden="true">›</span></button></td></tr>${su ? dentro(o) : ''}`;
  };
  const colonne = [
    { chiave: 'data', titolo: 'Ordinato il', ordina: true },
    { chiave: 'fornitore', titolo: 'Fornitore', ordina: true },
    { chiave: 'numero', titolo: 'Ordine' },
    { chiave: 'cosa', titolo: 'Che cosa' },
    { chiave: 'consegnaPrevista', titolo: 'Consegna prevista', ordina: true },
  ];
  const disegna = () => {
    const viste = ordini.filter(passa);
    corpo.querySelector('#mg-ord-conto').textContent = FRASI_ORDINI.conto(viste.length, ordini.length, Boolean(cercato), viste.filter(o => passata(o, oggi)).length);
    posto.innerHTML = `<section class="mg-scheda">${viste.length
      ? `<div class="mg-tabella-scorre"><table class="mg-tabella mg-arrivi mg-bolle-pc mg-ordini-pc">
      <colgroup><col class="mg-o-quando"><col class="mg-b-fornitore"><col class="mg-b-bolla"><col><col class="mg-o-consegna"><col class="mg-c-apri"></colgroup>
      <thead><tr>${colonne.map(c => testaColonna(c, ordine)).join('')}<th class="mg-arr-apri" aria-hidden="true"></th></tr></thead>
      <tbody>${ordinati(viste).map(riga).join('')}</tbody></table></div>`
      : `<p class="mg-pf-niente mg-arr-niente">${e(FRASI_ORDINI.nessuno(campo.value.trim()))}</p>`}${piede(dati, ordini.length, 'ordini')}</section>`;
  };
  posto.addEventListener('click', ev => {
    const colonna = ev.target.closest('.mg-ordina');
    if (colonna) {
      const k = colonna.dataset.chiave;
      if (ordine.chiave === k) ordine.verso = ordine.verso === 'giu' ? 'su' : 'giu';
      else Object.assign(ordine, { chiave: k, verso: 'su' });
      disegna();
      posto.querySelector(`.mg-ordina[data-chiave="${k}"]`)?.focus();
      return;
    }
    // Tutta la riga è il comando, tranne i collegamenti; la freccia è il suo comando da tastiera.
    if (ev.target.closest('a, .mg-tr-dentro')) return;
    const r = ev.target.closest('tr.mg-tr-ordine');
    if (!r) return;
    const id = Number(r.dataset.ordine);
    aperto = aperto === id ? 0 : id;
    disegna();
    if (!ev.detail) posto.querySelector(`tr[data-ordine="${id}"] .mg-apri`)?.focus({ preventScroll: true });
  });
  campo.addEventListener('input', () => {
    cercato = piana(campo.value).trim();
    disegna();
  });
  disegna();
  if (!prima && aperto) evidenzia(corpo, aperto, 'ordine');
  return nuovi => {
    leg = nuovi;
    disegna();
    if (!prima && aperto) evidenzia(corpo, aperto, 'ordine');
  };
}

// Al telefono: l'elenco con gli ordini che si aprono sotto la riga.
function disegnaOrdini(corpo, dati, pc, parametri, ritorno) {
  const ordini = dati.ordini || [];
  if (ordini.length === 0) {
    corpo.innerHTML = vuotoNeutro('Nessun ordine aperto per questo cantiere.');
    return null;
  }
  if (pc) return disegnaOrdiniPc(corpo, dati, parametri, ritorno);
  const commessa = commessaDi();
  let leg;
  const chiesto = Number(parametri && parametri.get && parametri.get('ordine'));
  let aperto = ordini.find(o => o.id === chiesto) ? chiesto : 0;
  const prima = ritorno.vista;
  if (prima && (!prima.aperto || ordini.some(o => o.id === prima.aperto))) aperto = prima.aperto;
  ritorno.stato = () => ({ aperto });
  const titolo = o => `<span class="mg-tit">${o.fornitore ? e(o.fornitore) : '<span class="mg-sec">Fornitore non indicato</span>'}</span>
    <span class="mg-sec">ordine del ${e(dataIt(o.data) || '—')}${o.numero ? ` · ${e(o.numero)}` : ''}</span>
    <span class="mg-misura-riga">${misuratore(o)}</span>`;
  const disegna = () => {
    corpo.innerHTML = `<section class="mg-scheda"><div class="mg-righe">${ordini.map(x => {
      const su = x.id === aperto;
      return `<button type="button" class="mg-riga mg-riga-ordine${su ? ' mg-aperta' : ''}" data-ordine="${x.id}" aria-expanded="${su}">
        <span class="mg-corpo-riga">${titolo(x)}</span><span class="mg-va mg-va-apri" aria-hidden="true">›</span></button>
        ${su ? `<div class="mg-sotto-righe">${x.righe.length ? x.righe.map(r => `<div class="mg-sottoriga"><span>${e(r.articolo || '—')}</span>
          <span class="mg-sec">${e(quantita(r.arrivata))} di ${e(quantita(r.ordinata))} ${e(r.unita)}</span>${eccesso(r)}</div>`).join('') : '<div class="mg-sottoriga mg-sec">Quest\'ordine non ha righe.</div>'}
          ${bolleDellOrdine(x, leg, commessa)}</div>` : ''}`;
    }).join('')}</div>${piede(dati, ordini.length, 'ordini')}</section>`;
    corpo.querySelectorAll('.mg-riga-ordine').forEach(b => b.addEventListener('click', () => {
      const id = Number(b.dataset.ordine);
      aperto = aperto === id ? 0 : id;
      disegna();
      const di = corpo.querySelector(`.mg-riga-ordine[data-ordine="${id}"]`);
      if (di) di.focus();
    }));
  };
  disegna();
  // L'ordine chiesto può stare in fondo all'elenco.
  if (!prima && chiesto && aperto === chiesto) inVista(() => corpo.querySelector(`[data-ordine="${chiesto}"]`), 'start');
  return nuovi => { leg = nuovi; disegna(); };
}

// --- Arrivato in cantiere (M6) -----------------------------------------------------
// I testi vanno al Designer prima del rilascio.
export const FRASI_ARRIVATO = {
  vuoto: VUOTO,
  soloPrestazioni: SOLO_PRESTAZIONI_ARRIVATE,
  bolleNonLette: 'Le bolle non si leggono adesso: per aprirle dal numero riapri la pagina.',
  // Da PC (30/12/2026): la ricerca e il conto delle bolle.
  cerca: 'Articolo, fornitore o bolla',
  // In «Bolle». In «Arrivato» una bolla di soli trasporti o noleggi c'è e non si mostra: si parla dei materiali.
  nessuno: cercato => `Nessuna bolla con «${cercato}».`,
  nessunMateriale: cercato => `Nessun materiale arrivato con «${cercato}».`,
  conto: (viste, tutte, cercando) => `${cercando ? `${viste} di ` : ''}${tutte} ${tutte === 1 ? 'bolla' : 'bolle'}`,
};
// Le righe arrivate raccolte per bolla, nell'ordine in cui arrivano. Le foto diverse di una
// stessa bolla hanno chiavi diverse ma stesso fornitore, numero e giorno (lo stesso criterio di
// `fotoDelleBolle`): stanno in una riga sola. Se manca uno dei tre, vale la chiave della foto.
export function perBolle(carichi) {
  const gruppi = new Map();
  for (const c of carichi) {
    const terna = JSON.stringify([piana(c.fornitore).trim(), piana(c.bolla).trim(), String(c.arrivato || '').slice(0, 10)]);
    const intera = c.fornitore && c.bolla && c.arrivato && !senzaFoto(c);
    const chiave = intera || !c.idClient ? `t:${terna}` : `id:${c.idClient}`;
    if (!gruppi.has(chiave)) gruppi.set(chiave, []);
    gruppi.get(chiave).push(c);
  }
  return [...gruppi.values()].map(righe => {
    const fasi = [...new Set(righe.map(c => c.faseTesto).filter(Boolean))];
    return {
      id: righe[0].id,
      righe,
      // La riga da cui si leggono numero e foto: la prima con la chiave di una foto.
      dellaFoto: righe.find(c => c.idClient && !senzaFoto(c)) || righe.find(c => c.bolla) || righe[0],
      arrivato: righe[0].arrivato,
      fornitore: righe[0].fornitore,
      idFornitore: righe.find(c => c.idFornitore)?.idFornitore || 0,
      numero: righe.find(c => c.bolla)?.bolla || '',
      fasi: fasi.length,
      faseTesto: fasi.length > 1 ? `${fasi.length} fasi` : (fasi[0] || ''),
      daConfermare: righe.some(c => c.daConfermare),
    };
  });
}
// Restituisce la funzione che mette i collegamenti ai numeri, o null se non servono.
function disegnaArrivato(corpo, dati, pc, commessa, ritorno, linguette) {
  const scritta = `<p class="mg-scritta" id="mg-scritta-arrivato">${e(SCRITTA_ARRIVATO)}</p>`;
  const tutti = dati.carichi || [];
  const carichi = tutti.filter(eMateriale).map(c => ({ ...c, faseTesto: fase(c.fase) }));
  if (carichi.length === 0) {
    corpo.innerHTML = `${linguette}${scritta}${vuotoNeutro(tutti.length ? FRASI_ARRIVATO.soloPrestazioni : FRASI_ARRIVATO.vuoto)}`;
    return null;
  }
  const bolle = pc ? perBolle(carichi) : [];
  corpo.innerHTML = pc
    ? `<div class="mg-pf-filtri mg-arr-filtri">${linguette}
      <label class="mg-filtro mg-pf-cerca"><span class="mg-k">Cerca</span>
        <input type="search" id="mg-arr-cerca" placeholder="${e(FRASI_ARRIVATO.cerca)}" aria-label="Cerca articolo, fornitore o bolla" autocomplete="off" enterkeyhint="search"></label>
      <span class="mg-arr-conto" id="mg-arr-conto" role="status"></span>
    </div>${scritta}<div id="mg-arrivato-avviso"></div><div id="mg-arrivato-elenco"></div>`
    : `${linguette}${scritta}<div id="mg-arrivato-avviso"></div><div id="mg-arrivato-elenco"></div>`;
  const posto = corpo.querySelector('#mg-arrivato-elenco');
  // Il numero della bolla: testo finché le bolle non sono lette, poi un collegamento per foto.
  const bolleLette = { commessa, prefisso: pc ? '' : 'bolla ', vuoto: pc ? '—' : '', fotoDi: null, troncate: false };
  const scritto = c => numeroBolla(c, bolleLette);
  const postoNumero = (c, id = c.id) => {
    const dentro = scritto(c);
    return dentro ? `<span class="mg-num-bolla" data-num-bolla="${id}">${dentro}</span>` : '';
  };
  // Riceve la risposta delle bolle, o null se non si sono lette. Cambia solo i numeri: l'elenco
  // resta dov'è, con il suo ordine.
  const collega = risposta => {
    if (!risposta) return;
    bolleLette.fotoDi = fotoDelleBolle({ carichi: tutti, bolle: risposta.bolle || [] });
    bolleLette.troncate = Boolean(risposta.troncato);
    const perId = new Map(pc ? bolle.map(b => [String(b.id), b.dellaFoto]) : carichi.map(c => [String(c.id), c]));
    posto.querySelectorAll('[data-num-bolla]').forEach(x => { x.innerHTML = scritto(perId.get(x.dataset.numBolla)); });
  };
  const serve = carichi.some(c => c.idClient && !senzaFoto(c)) ? collega : null;
  // Al telefono il fornitore è testo: collegato, la riga cresceva di 31 px (Designer, 30/12/2026). Ci si
  // arriva dalla bolla.
  if (!pc) {
    const giorni = [];
    for (const c of carichi) {
      const g = giorni[giorni.length - 1];
      if (g && g.giorno === c.arrivato.slice(0, 10)) g.righe.push(c);
      else giorni.push({ giorno: c.arrivato.slice(0, 10), righe: [c] });
    }
    posto.innerHTML = `<section class="mg-scheda">${giorni.map(g => `<div class="mg-gruppo-testa">${e(dataIt(g.giorno) || 'Senza data')}</div>
      <div class="mg-righe">${g.righe.map(c => `<div class="mg-riga" data-carico="${c.id}"><span class="mg-corpo-riga"><span class="mg-tit">${vuoto(c.articolo)}</span>
        <span class="mg-sec">${e([c.fornitore, c.faseTesto].filter(Boolean).join(' · '))}</span>${c.daConfermare ? '<span class="mg-da-confermare">fase da confermare</span>' : ''}${postoNumero(c)}</span>
        <b class="mg-q">${e(quantita(c.quantita))} ${e(c.unita)}</b></div>`).join('')}</div>`).join('')}${piede(dati, carichi.length, 'carichi')}</section>`;
    return serve;
  }
  tabellaArrivi(corpo, dati, bolle, carichi.length, postoNumero, commessa, ritorno);
  return serve;
}

// Da PC: una riga per bolla, dalla più recente; si apre sugli articoli.
function tabellaArrivi(corpo, dati, bolle, quanti, postoNumero, commessa, ritorno) {
  const posto = corpo.querySelector('#mg-arrivato-elenco');
  const colonne = [
    { chiave: 'arrivato', titolo: 'Arrivato il', ordina: true },
    { chiave: 'fornitore', titolo: 'Fornitore', ordina: true },
    { chiave: 'bolla', titolo: 'Bolla' },
    { chiave: 'cosa', titolo: 'Che cosa' },
    { chiave: 'faseTesto', titolo: 'Fase', ordina: true },
  ];
  // Chi torna «Indietro» ritrova ordine, ricerca e righe aperte.
  const prima = ritorno.vista;
  const stato = { chiave: 'arrivato', verso: 'giu', ...(prima && prima.ordine) };
  // Le righe aperte a mano; durante una ricerca, quelle trovate per articolo si aprono da sé
  // e `chiuse` tiene quelle richiuse a mano.
  const aperte = new Set(prima ? prima.aperte : []);
  const chiuse = new Set(prima ? prima.chiuse : []);
  const campo = corpo.querySelector('#mg-arr-cerca');
  if (prima) campo.value = prima.cerca;
  let cercato = piana(campo.value).trim();
  ritorno.stato = () => ({ ordine: { ...stato }, cerca: campo.value, aperte: [...aperte], chiuse: [...chiuse] });
  const trovato = c => Boolean(cercato) && piana(c.articolo).includes(cercato);
  const passa = b => !cercato || b.righe.some(trovato) || piana(b.fornitore).includes(cercato) || piana(b.numero).includes(cercato);
  const eAperta = b => b.righe.length > 1 && (b.righe.some(trovato) ? !chiuse.has(b.id) : aperte.has(b.id));
  const articolo = c => `<span class="mg-arr-nome${trovato(c) ? ' mg-trovato' : ''}" title="${e(c.articolo || '')}">${vuoto(c.articolo)}</span>`;
  const quanto = c => `<span class="mg-arr-quanto">${e(quantita(c.quantita))} ${e(c.unita)}</span>`;
  const cosa = b => (b.righe.length === 1
    ? `${articolo(b.righe[0])}<span aria-hidden="true">·</span>${quanto(b.righe[0])}`
    : `${articolo(b.righe[0])}<span class="mg-sec mg-arr-altri">+ ${plurale(b.righe.length - 1, 'articolo', 'articoli')}</span>`);
  const fasi = b => {
    const conferma = b.daConfermare ? '<span class="mg-da-confermare">fase da confermare</span>' : '';
    if (!b.faseTesto) return conferma || '<span class="mg-sec">—</span>';
    return `<span class="mg-arr-fase" title="${e(b.faseTesto)}">${e(b.faseTesto)}</span>${conferma}`;
  };
  const dentro = b => {
    const conFase = b.fasi > 1;
    return `<tr class="mg-tr-dentro mg-arr-dentro" id="mg-arr-dentro-${b.id}"><td colspan="${colonne.length + 1}">
      <table class="mg-arr-articoli"><thead><tr><th scope="col">Articolo</th><th scope="col">Quantità</th>${conFase ? '<th scope="col">Fase</th>' : ''}</tr></thead>
      <tbody>${b.righe.map(c => `<tr data-carico="${c.id}"><td><span class="mg-arr-art${trovato(c) ? ' mg-trovato' : ''}">${vuoto(c.articolo)}</span></td><td>${quanto(c)}</td>${conFase
    ? `<td>${vuoto(c.faseTesto)}${c.daConfermare ? '<span class="mg-da-confermare">fase da confermare</span>' : ''}</td>` : ''}</tr>`).join('')}</tbody></table></td></tr>`;
  };
  const riga = b => {
    const apre = b.righe.length > 1;
    const su = eAperta(b);
    const nome = `Articoli della bolla ${b.numero ? numeroDi(b.numero) : 'senza numero'} di ${b.fornitore || 'fornitore non indicato'}`;
    return `<tr class="mg-arr-riga${apre ? ' mg-tr-bolla' : ''}${su ? ' mg-aperta' : ''}" data-arrivo="${b.id}"${apre ? '' : ` data-carico="${b.id}"`}>
      <td>${e(dataIt(b.arrivato))}</td><td>${b.fornitore ? fornitoreHtml(commessa, b.fornitore, b.idFornitore) : vuoto('')}</td><td>${postoNumero(b.dellaFoto, b.id) || '—'}</td>
      <td><span class="mg-arr-cosa">${cosa(b)}</span></td><td>${fasi(b)}</td>
      <td class="mg-arr-apri">${apre ? `<button type="button" class="mg-apri" aria-expanded="${su}"${su ? ` aria-controls="mg-arr-dentro-${b.id}"` : ''} aria-label="${e(nome)}"><span class="mg-va mg-va-apri" aria-hidden="true">›</span></button>` : ''}</td></tr>${su ? dentro(b) : ''}`;
  };
  const disegna = () => {
    const viste = bolle.filter(passa);
    corpo.querySelector('#mg-arr-conto').textContent = FRASI_ARRIVATO.conto(viste.length, bolle.length, Boolean(cercato));
    const fondo = piede(dati, quanti, 'carichi');
    posto.innerHTML = `<section class="mg-scheda">${viste.length
      ? `<div class="mg-tabella-scorre"><table class="mg-tabella mg-arrivi">
      <colgroup><col class="mg-c-data"><col class="mg-c-fornitore"><col class="mg-c-bolla"><col class="mg-c-cosa"><col class="mg-c-fase"><col class="mg-c-apri"></colgroup>
      <thead><tr>${colonne.map(c => testaColonna(c, stato)).join('')}<th class="mg-arr-apri" aria-hidden="true"></th></tr></thead>
      <tbody>${ordina(viste, stato.chiave, stato.verso).map(riga).join('')}</tbody></table></div>`
      : `<p class="mg-pf-niente mg-arr-niente">${e(FRASI_ARRIVATO.nessunMateriale(campo.value.trim()))}</p>`}${fondo}</section>`;
  };
  // Tutta la riga è il comando, tranne i collegamenti del fornitore e della bolla.
  posto.addEventListener('click', ev => {
    const ordine = ev.target.closest('.mg-ordina');
    if (ordine) {
      const k = ordine.dataset.chiave;
      if (stato.chiave === k) stato.verso = stato.verso === 'giu' ? 'su' : 'giu';
      else Object.assign(stato, { chiave: k, verso: 'su' });
      disegna();
      posto.querySelector(`.mg-ordina[data-chiave="${k}"]`)?.focus();
      return;
    }
    if (ev.target.closest('a')) return;
    const tr = ev.target.closest('tr.mg-arr-riga.mg-tr-bolla');
    if (!tr) return;
    const b = bolle.find(x => String(x.id) === tr.dataset.arrivo);
    if (eAperta(b)) { aperte.delete(b.id); chiuse.add(b.id); } else { aperte.add(b.id); chiuse.delete(b.id); }
    disegna();
    // Il fuoco torna alla freccia solo da tastiera (Invio e Spazio danno un clic senza conteggio).
    if (!ev.detail) posto.querySelector(`tr[data-arrivo="${b.id}"] .mg-apri`)?.focus({ preventScroll: true });
  });
  campo.addEventListener('input', ev => {
    cercato = piana(ev.target.value).trim();
    chiuse.clear();
    disegna();
  });
  disegna();
}

// --- Il descrittore -------------------------------------------------------------------
// Si vede su un dispositivo registrato la cui persona ha il Magazzino acceso.
// Su un dispositivo non registrato no: senza firma il server non risponde.
const visibile = () => registrato() && moduloAcceso('magazzino');

export default {
  id: 'magazzino',
  titolo: 'Magazzino',
  descrizione: 'Per fornitore, bolle, ordini aperti e arrivato, per cantiere',
  icona: '📦',
  visibile,
  // Le tabelle da PC e le righe del telefono sono due forme: passando i 1024 px
  // si rilegge (è sola lettura, non c'è niente da perdere).
  cambiaConLoSchermo: hash => hash === ROTTA || hash.startsWith(`${ROTTA}/`),
  registra(registraRotta) {
    registraRotta(ROTTA, vista);
  },
};
