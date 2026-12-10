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
//   #/magazzino/<commessa>/bolle      le bolle mandate dal cantiere (M4, stati P9)
//   #/magazzino/<commessa>/ordini     gli ordini non evasi, con le righe (M5)
//   #/magazzino/<commessa>/arrivato   cosa è arrivato da `Carichi` (M6), con la
//                                     scritta che le uscite non si contano: la
//                                     giacenza non c'è (`Scarichi` è ferma)
//
// Serve un dispositivo registrato: la funzione vuole la firma. Le risposte
// vivono solo nella vista (niente copie); senza rete, «Serve la connessione».
import { CANTIERI, etichettaCantiere } from '../../core/cantieri.js';
import { etichettaFase } from '../../core/fasi.js';
import { scappaHtml } from '../../core/impostazioni.js';
import { naviga } from '../../core/router.js';
import { registrato, moduloAcceso } from '../../core/accesso.js';
import { daPc } from '../../core/schermo.js';
import { chiama, fraseDi, DA_RIPROVARE } from './servizio.js';
import { pillolaStato, parolaStato } from './stati.js';
import {
  raggruppa, filtra, settimaneDi, etichettaSettimana, disegnaBlocchi, legami, SENZA_SETTIMANA,
} from './fornitori.js';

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
// La scritta della vista «Arrivato» (consegna §B: «con la scritta che non
// tiene conto delle uscite»). Testo del Designer, 09/12/2026: una riga.
export const SCRITTA_ARRIVATO = 'Solo gli arrivi: le uscite non sono contate.';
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
// Il giorno a Roma di un istante ISO, «AAAA-MM-GG» ('' se non è una data).
const GIORNO_ROMA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
export function giornoDiRoma(iso) {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? GIORNO_ROMA.format(new Date(t)) : '';
}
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
function ordina(righe, chiave, verso) {
  const s = [...righe].sort((a, b) => {
    const x = a[chiave]; const y = b[chiave];
    if (typeof x === 'number' || typeof y === 'number') return (x ?? -Infinity) - (y ?? -Infinity);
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
        </nav>
      </div>
      <div id="mg-corpo" aria-live="polite"><p class="mg-attesa">Sto leggendo…</p></div>
    </div>`;
  el.querySelector('#mg-cantiere').addEventListener('change', ev => naviga(`${ROTTA}/${encodeURIComponent(ev.target.value)}/${quale}`));
  const corpo = el.querySelector('#mg-corpo');
  const carica = async () => {
    corpo.innerHTML = '<p class="mg-attesa">Sto leggendo…</p>';
    try {
      if (quale === 'fornitori') {
        // Le tre azioni di sempre, insieme: i blocchi si fanno qui.
        const [o, a, b] = await Promise.all(['ordini', 'arrivato', 'bolle'].map(az => chiama(az, { commessa: cod })));
        if (ancora()) disegnaFornitori(corpo, { ordini: o, arrivato: a, bolle: b }, pc, cod);
        return;
      }
      const dati = await chiama(quale, { commessa: cod });
      if (!ancora()) return;
      if (quale === 'bolle' || quale === 'ordini') {
        // Dalla 0.64.0 (M1): bolla ↔ ordine. Prima si disegna la vista, poi si
        // leggono le altre due parti per i legami e si ridisegna; se non si
        // leggono, la vista resta com'è e il dettaglio lo dice.
        const disegnaVista = quale === 'bolle' ? disegnaBolle : disegnaOrdini;
        const ridisegna = disegnaVista(corpo, dati, pc, parametri, undefined);
        const altre = quale === 'bolle' ? ['arrivato', 'ordini'] : ['arrivato', 'bolle'];
        const [a, x] = await Promise.all(altre.map(az => chiama(az, { commessa: cod }).catch(() => null)));
        if (!ancora()) return;
        const leg = a && x ? legami(quale === 'bolle'
          ? { bolle: dati.bolle || [], carichi: a.carichi || [], ordini: x.ordini || [] }
          : { ordini: dati.ordini || [], carichi: a.carichi || [], bolle: x.bolle || [] }) : null;
        if (ridisegna) ridisegna(leg);
        return;
      }
      disegnaArrivato(corpo, dati, pc);
    } catch (err) {
      if (!ancora()) return;
      corpo.innerHTML = avvisoErrore(err, true);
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
  da: f => `Da ${f}`,
  ordini: f => `Ordini aperti con ${f}`,
  nessunOrdine: f => `Nessun ordine aperto con ${f}.`,
  vaiOrdine: o => `Ordine del ${dataIt(o.data) || '—'}${o.numero ? ` · n. ${o.numero}` : ''}`,
  bolle: 'Bolle arrivate da questo fornitore',
  nessunaBolla: 'Nessuna bolla di questo fornitore fra quelle del cantiere.',
  vaiBolla: b => `Bolla del ${dataOraIt(b.scattata)}`,
};
const ordineHref = (commessa, o) => `${ROTTA}/${encodeURIComponent(commessa)}/ordini?ordine=${o.id}`;
const bollaHref = (commessa, b) => `${ROTTA}/${encodeURIComponent(commessa)}/bolle?bolla=${b.id}`;
const vaiA = (href, testo, classe) => `<a class="mg-riga mg-vai ${classe}" href="${href}"><span class="mg-corpo-riga"><span>${e(testo)}</span></span><span class="mg-va" aria-hidden="true">›</span></a>`;

// Il dettaglio di una bolla: da chi, cosa ha portato, gli ordini aperti con quel
// fornitore (un tocco porta all'ordine). `leg`: undefined in lettura, null se non letti.
function dettaglioBolla(b, leg, commessa) {
  if (leg === undefined) return `<p class="mg-sottoriga mg-sec">${e(FRASI_LEGAMI.inLettura)}</p>`;
  if (leg === null) return `<p class="mg-sottoriga mg-sec">${e(FRASI_LEGAMI.nonLetti)}</p>`;
  const x = leg.perBolla.get(b.id);
  if (!x || !x.carichi.length) return `<p class="mg-sottoriga mg-sec">${e(FRASI_LEGAMI.senzaCarichi)}</p>`;
  const chi = x.fornitori.join(', ') || SENZA_NOME;
  return `<div class="mg-sottoriga mg-bolla-da"><b>${e(FRASI_LEGAMI.da(chi))}</b></div>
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
  return `<div class="mg-legami" data-legami-ordine="${o.id}"><div class="mg-legami-titolo">${e(FRASI_LEGAMI.bolle)}</div>${bolle.length
    ? bolle.map(b => vaiA(bollaHref(commessa, b), FRASI_LEGAMI.vaiBolla(b), 'mg-vai-bolla')).join('')
    : `<p class="mg-sec mg-legami-niente">${e(FRASI_LEGAMI.nessunaBolla)}</p>`}</div>`;
}

// --- Bolle (M4) ---------------------------------------------------------------------
// Restituisce la funzione che ridisegna coi legami (M1, dalla 0.64.0).
function disegnaBolle(corpo, dati, pc, parametri) {
  const bolle = dati.bolle || [];
  if (bolle.length === 0) {
    corpo.innerHTML = vuotoNeutro('Nessuna bolla da questo cantiere.');
    return null;
  }
  const commessa = commessaDi();
  const righe = bolle.map(b => ({ ...b, faseTesto: fase(b.fase), statoTesto: parolaStato(b.stato) }));
  // Dalla 0.63.0: la bolla aperta dal blocco di un fornitore (`?bolla=<id>`);
  // dalla 0.64.0 al telefono è anche aperta.
  const chiesta = Number(parametri && parametri.get && parametri.get('bolla')) || 0;
  evidenzia(corpo, chiesta);
  let leg;
  if (!pc) {
    let aperta = bolle.some(b => b.id === chiesta) ? chiesta : 0;
    const disegna = () => {
      corpo.innerHTML = `<section class="mg-scheda"><div class="mg-righe">${righe.map(b => {
        const sotto = [b.da, b.faseTesto, b.righe !== null && b.righe !== undefined ? plurale(b.righe, 'riga', 'righe') : ''].filter(Boolean).join(' · ');
        const su = b.id === aperta;
        return `<button type="button" class="mg-riga mg-riga-bolla${b.id === chiesta ? ' mg-evidenza' : ''}${su ? ' mg-aperta' : ''}" data-bolla="${b.id}" aria-expanded="${su}"${b.id === chiesta ? ' aria-current="true"' : ''}><span class="mg-corpo-riga"><span class="mg-tit">${e(dataOraIt(b.scattata))}</span>
          ${sotto ? `<span class="mg-sec mg-tronca">${e(sotto)}</span>` : ''}
          ${b.stato ? `<span class="mg-sotto-pill">${pillolaStato(b.stato)}</span>` : ''}</span><span class="mg-va" aria-hidden="true">${su ? '⌃' : '⌄'}</span></button>
          ${su ? `<div class="mg-sotto-righe mg-bolla-dentro">${dettaglioBolla(b, leg, commessa)}</div>` : ''}`;
      }).join('')}</div>${piede(dati, bolle.length, 'bolle')}</section>`;
      corpo.querySelectorAll('.mg-riga-bolla').forEach(r => r.addEventListener('click', () => {
        const id = Number(r.dataset.bolla);
        aperta = aperta === id ? 0 : id;
        disegna();
        const di = corpo.querySelector(`.mg-riga-bolla[data-bolla="${id}"]`);
        if (di) di.focus();
      }));
    };
    disegna();
    return nuovi => { leg = nuovi; disegna(); };
  }
  const colonne = [
    { chiave: 'scattata', titolo: 'Scattata', ordina: true },
    { chiave: 'da', titolo: 'Da', ordina: true },
    { chiave: 'faseTesto', titolo: 'Fase', ordina: true },
    { chiave: 'righe', titolo: 'Righe', num: true },
    { chiave: 'statoTesto', titolo: 'Stato', ordina: true },
    { chiave: 'ordini', titolo: 'Ordini aperti del fornitore' },
  ];
  // Da PC l'ordine è nell'ultima colonna: un tocco ci porta (M1, dalla 0.64.0).
  const cellaOrdini = b => {
    if (leg === undefined) return '<span class="mg-sec">…</span>';
    const x = leg && leg.perBolla.get(b.id);
    if (!x || !x.ordini.length) return '<span class="mg-sec">—</span>';
    return x.ordini.map(o => `<a class="mg-vai-ordine mg-link-cella" href="${ordineHref(commessa, o)}">${e(FRASI_LEGAMI.vaiOrdine(o))} ›</a>`).join('');
  };
  const disegna = () => tabella(corpo, dati, righe, colonne, { chiave: 'scattata', verso: 'giu' }, b => `<tr data-bolla="${b.id}"${b.id === chiesta ? ' class="mg-evidenza" aria-current="true"' : ''}>
    <td>${e(dataOraIt(b.scattata))}</td><td>${vuoto(b.da)}</td><td>${vuoto(b.faseTesto)}</td>
    <td class="mg-num">${b.righe === null || b.righe === undefined ? '<span class="mg-sec">—</span>' : e(quantita(b.righe))}</td>
    <td>${pillolaStato(b.stato) || '<span class="mg-sec">—</span>'}</td><td class="mg-col-legami">${cellaOrdini(b)}</td></tr>`, 'bolle');
  disegna();
  return nuovi => { leg = nuovi; disegna(); evidenzia(corpo, chiesta); };
}

// La commessa della pagina aperta, dall'indirizzo (`#/magazzino/<commessa>/…`).
function commessaDi() {
  const m = /^#\/magazzino\/([^/?]+)/.exec(location.hash || '');
  try { return m ? decodeURIComponent(m[1]) : ''; } catch { return ''; }
}

// Una tabella da PC che si riordina toccando le intestazioni.
function tabella(corpo, dati, righe, colonne, iniziale, riga, cosa, sopra = '') {
  const stato = { ...iniziale };
  const disegna = () => {
    corpo.innerHTML = `${sopra}<section class="mg-scheda"><div class="mg-tabella-scorre"><table class="mg-tabella">
      <thead><tr>${colonne.map(c => testaColonna(c, stato)).join('')}</tr></thead>
      <tbody>${ordina(righe, stato.chiave, stato.verso).map(riga).join('')}</tbody></table></div>${piede(dati, righe.length, cosa)}</section>`;
    corpo.querySelectorAll('.mg-ordina').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.chiave;
      if (stato.chiave === k) stato.verso = stato.verso === 'giu' ? 'su' : 'giu';
      else Object.assign(stato, { chiave: k, verso: 'su' });
      disegna();
      const di = corpo.querySelector(`.mg-ordina[data-chiave="${k}"]`);
      if (di) di.focus();
    }));
  };
  disegna();
}

// Porta in vista la bolla chiesta, appena è disegnata.
function evidenzia(corpo, id) {
  if (!id) return;
  setTimeout(() => {
    const r = corpo.querySelector(`[data-bolla="${id}"]`);
    if (r && r.scrollIntoView) r.scrollIntoView({ block: 'center' });
  }, 0);
}

// --- Per fornitore (dalla 0.63.0, consegna §7) ---------------------------------------
// I testi di questa vista vanno al Designer prima del rilascio.
// Testi definitivi del Designer (ritorno del 09/12/2026 alle 22:04).
export const FRASI_FORNITORI = {
  vuoto: 'Nessun materiale arrivato e nessun ordine aperto per questo cantiere.',
  nessuno: cercato => `Nessun fornitore o materiale con «${cercato}».`,
  parziale: 'Dati parziali: alcuni elenchi sono più lunghi di quanto l\'app legge. Avvisa Francesco.',
  filtro: 'Consegna prevista',
  senzaData: 'Senza data',
};
function disegnaFornitori(corpo, risposte, pc, commessa) {
  const blocchi = raggruppa({ ordini: risposte.ordini.ordini || [], carichi: risposte.arrivato.carichi || [], bolle: risposte.bolle.bolle || [] });
  if (blocchi.length === 0) {
    corpo.innerHTML = vuotoNeutro(FRASI_FORNITORI.vuoto);
    return;
  }
  const settimane = settimaneDi(blocchi);
  const stato = { cerca: '', settimana: '', aperti: new Set() };
  const letti = Object.values(risposte).map(r => r.letto).filter(Boolean).sort();
  const ora = oraIt(letti[0]);
  const troncato = Object.values(risposte).some(r => r.troncato);
  corpo.innerHTML = `<div class="mg-pf-filtri">
      <label class="mg-filtro mg-pf-cerca"><span class="mg-k">Cerca</span>
        <input type="search" id="mg-pf-cerca" placeholder="Fornitore o materiale" aria-label="Cerca fornitore o materiale" autocomplete="off" enterkeyhint="search"></label>
      ${settimane.length ? `<label class="mg-filtro mg-pf-settimane"><span class="mg-k">${e(FRASI_FORNITORI.filtro)}</span>
        <select id="mg-pf-settimana" aria-label="Settimana di consegna degli ordini"><option value="">Tutte le settimane</option>
          ${settimane.map(s => `<option value="${e(s)}">${e(s === SENZA_SETTIMANA ? FRASI_FORNITORI.senzaData : etichettaSettimana(s))}</option>`).join('')}</select></label>` : ''}
    </div>
    <div id="mg-pf-blocchi" class="mg-pf-blocchi"></div>
    <div class="mg-piede mg-pf-piede">${ora ? `Elenco aggiornato alle ${ora}` : ''}${troncato ? ` · ${e(FRASI_FORNITORI.parziale)}` : ''}</div>`;
  const posto = corpo.querySelector('#mg-pf-blocchi');
  const disegna = () => {
    const visti = filtra(blocchi, stato);
    const filtrato = Boolean(stato.cerca.trim() || stato.settimana);
    posto.innerHTML = visti.length
      ? disegnaBlocchi(visti, { pc, commessa, aperti: stato.aperti, tuttiAperti: filtrato })
      : `<p class="mg-pf-niente mg-pf-nessuno">${e(FRASI_FORNITORI.nessuno(stato.cerca.trim()))}</p>`;
    posto.querySelectorAll('.mg-pf-blocco').forEach(d => d.addEventListener('toggle', () => {
      if (filtrato) return;
      if (d.open) stato.aperti.add(d.dataset.fornitore);
      else stato.aperti.delete(d.dataset.fornitore);
    }));
  };
  corpo.querySelector('#mg-pf-cerca').addEventListener('input', ev => { stato.cerca = ev.target.value; disegna(); });
  const sel = corpo.querySelector('#mg-pf-settimana');
  if (sel) sel.addEventListener('change', ev => { stato.settimana = ev.target.value; disegna(); });
  disegna();
}

function vuotoNeutro(frase) {
  return `<section class="mg-scheda mg-vuoto"><span class="mg-tondo" aria-hidden="true">📦</span><p class="mg-vuoto-frase">${e(frase)}</p></section>`;
}

// --- Ordini aperti (M5) ---------------------------------------------------------------
function misuratore(o) {
  const n = o.righe.length;
  const parte = n ? Math.round((o.arrivate / n) * 100) : 0;
  return `<span class="mg-misura" role="img" aria-label="${o.arrivate} di ${n} righe arrivate"><b style="width:${parte}%"></b></span>
    <span class="mg-sec">${o.arrivate} di ${plurale(n, 'riga arrivata', 'righe arrivate')}</span>`;
}

function tabellaOrdine(o) {
  return `<table class="mg-tabella">
    <thead><tr><th scope="col">Articolo</th><th scope="col" class="mg-num">Ordinato</th><th scope="col" class="mg-num">Arrivato</th><th scope="col" class="mg-num">Manca</th><th scope="col">Unità</th></tr></thead>
    <tbody>${o.righe.map(r => `<tr><td>${vuoto(r.articolo)}</td><td class="mg-num">${e(quantita(r.ordinata))}</td><td class="mg-num">${e(quantita(r.arrivata))}</td>
      <td class="mg-num">${r.manca > 0 ? `<b>${e(quantita(r.manca))}</b>` : `<span class="mg-sec">${e(quantita(r.manca))}</span>`}</td><td class="mg-sec">${e(r.unita)}</td></tr>`).join('')}</tbody>
  </table>`;
}

function disegnaOrdini(corpo, dati, pc, parametri) {
  const ordini = dati.ordini || [];
  if (ordini.length === 0) {
    corpo.innerHTML = vuotoNeutro('Nessun ordine aperto per questo cantiere.');
    return null;
  }
  const commessa = commessaDi();
  let leg;
  const chiesto = Number(parametri && parametri.get && parametri.get('ordine'));
  let aperto = ordini.find(o => o.id === chiesto) ? chiesto : (pc ? ordini[0].id : 0);
  const titolo = o => `<span class="mg-tit">${o.fornitore ? e(o.fornitore) : '<span class="mg-sec">Fornitore non indicato</span>'}</span>
    <span class="mg-sec">ordine del ${e(dataIt(o.data) || '—')}${o.numero ? ` · ${e(o.numero)}` : ''}</span>
    <span class="mg-misura-riga">${misuratore(o)}</span>`;
  const disegna = () => {
    if (pc) {
      const o = ordini.find(x => x.id === aperto) || ordini[0];
      corpo.innerHTML = `<div class="mg-due">
        <section class="mg-scheda"><div class="mg-righe">${ordini.map(x => `<button type="button" class="mg-riga mg-riga-ordine${x.id === o.id ? ' mg-aperta' : ''}" data-ordine="${x.id}"${x.id === o.id ? ' aria-current="true"' : ''}>
          <span class="mg-corpo-riga">${titolo(x)}</span><span class="mg-va" aria-hidden="true">›</span></button>`).join('')}</div>${piede(dati, ordini.length, 'ordini')}</section>
        <section class="mg-scheda" aria-labelledby="mg-ordine-titolo"><div class="mg-pad"><div class="mg-etic">Ordine del ${e(dataIt(o.data) || '—')}${o.numero ? ` · ${e(o.numero)}` : ''}</div>
          <h2 id="mg-ordine-titolo" class="mg-titolo-ordine">${o.fornitore ? e(o.fornitore) : 'Fornitore non indicato'}</h2></div>
          ${o.righe.length ? `<div class="mg-tabella-scorre">${tabellaOrdine(o)}</div>` : '<p class="mg-pad mg-sec">Quest\'ordine non ha righe.</p>'}
          <div class="mg-pad mg-legami-pc">${bolleDellOrdine(o, leg, commessa)}</div></section>
      </div>`;
    } else {
      corpo.innerHTML = `<section class="mg-scheda"><div class="mg-righe">${ordini.map(x => {
        const su = x.id === aperto;
        return `<button type="button" class="mg-riga mg-riga-ordine${su ? ' mg-aperta' : ''}" data-ordine="${x.id}" aria-expanded="${su}">
          <span class="mg-corpo-riga">${titolo(x)}</span><span class="mg-va" aria-hidden="true">${su ? '⌃' : '⌄'}</span></button>
          ${su ? `<div class="mg-sotto-righe">${x.righe.length ? x.righe.map(r => `<div class="mg-sottoriga"><span>${e(r.articolo || '—')}</span>
            <span class="mg-sec">${e(quantita(r.arrivata))} di ${e(quantita(r.ordinata))} ${e(r.unita)}</span></div>`).join('') : '<div class="mg-sottoriga mg-sec">Quest\'ordine non ha righe.</div>'}
            ${bolleDellOrdine(x, leg, commessa)}</div>` : ''}`;
      }).join('')}</div>${piede(dati, ordini.length, 'ordini')}</section>`;
    }
    corpo.querySelectorAll('.mg-riga-ordine').forEach(b => b.addEventListener('click', () => {
      const id = Number(b.dataset.ordine);
      aperto = !pc && aperto === id ? 0 : id;
      disegna();
      const di = corpo.querySelector(`.mg-riga-ordine[data-ordine="${id}"]`);
      if (di) di.focus();
    }));
  };
  disegna();
  return nuovi => { leg = nuovi; disegna(); };
}

// --- Arrivato in cantiere (M6) -----------------------------------------------------
function disegnaArrivato(corpo, dati, pc) {
  const scritta = `<p class="mg-scritta" id="mg-scritta-arrivato">${e(SCRITTA_ARRIVATO)}</p>`;
  const carichi = (dati.carichi || []).map(c => ({ ...c, faseTesto: fase(c.fase) }));
  if (carichi.length === 0) {
    corpo.innerHTML = `${scritta}${vuotoNeutro('Ancora niente di arrivato in questo cantiere.')}`;
    return;
  }
  const daConfermare = c => (c.daConfermare ? ' <span class="mg-da-confermare">da confermare</span>' : '');
  if (!pc) {
    const giorni = [];
    for (const c of carichi) {
      const g = giorni[giorni.length - 1];
      if (g && g.giorno === c.arrivato.slice(0, 10)) g.righe.push(c);
      else giorni.push({ giorno: c.arrivato.slice(0, 10), righe: [c] });
    }
    corpo.innerHTML = `${scritta}<section class="mg-scheda">${giorni.map(g => `<div class="mg-gruppo-testa">${e(dataIt(g.giorno) || 'Senza data')}</div>
      <div class="mg-righe">${g.righe.map(c => `<div class="mg-riga" data-carico="${c.id}"><span class="mg-corpo-riga"><span class="mg-tit">${vuoto(c.articolo)}</span>
        <span class="mg-sec">${e([c.fornitore, c.bolla ? `bolla n. ${c.bolla}` : '', c.faseTesto].filter(Boolean).join(' · '))}</span>${c.daConfermare ? '<span class="mg-da-confermare">da confermare</span>' : ''}</span>
        <b class="mg-q">${e(quantita(c.quantita))} ${e(c.unita)}</b></div>`).join('')}</div>`).join('')}${piede(dati, carichi.length, 'carichi')}</section>`;
    return;
  }
  const colonne = [
    { chiave: 'arrivato', titolo: 'Arrivato il', ordina: true },
    { chiave: 'articolo', titolo: 'Articolo', ordina: true },
    { chiave: 'quantita', titolo: 'Quantità', num: true },
    { chiave: 'unita', titolo: 'Unità' },
    { chiave: 'fornitore', titolo: 'Fornitore', ordina: true },
    { chiave: 'bolla', titolo: 'Bolla' },
    { chiave: 'faseTesto', titolo: 'Fase', ordina: true },
  ];
  tabella(corpo, dati, carichi, colonne, { chiave: 'arrivato', verso: 'giu' }, c => `<tr data-carico="${c.id}">
    <td>${e(dataIt(c.arrivato))}</td><td><b>${vuoto(c.articolo)}</b>${daConfermare(c)}</td><td class="mg-num mg-q">${e(quantita(c.quantita))}</td>
    <td class="mg-sec">${e(c.unita)}</td><td>${vuoto(c.fornitore)}</td><td class="mg-sec">${c.bolla ? `n. ${e(c.bolla)}` : '—'}</td><td>${vuoto(c.faseTesto)}</td></tr>`, 'carichi', scritta);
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
