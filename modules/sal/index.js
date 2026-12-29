// Modulo SAL (dalla 0.63.0, consegna 0.63.0 §3): la validazione dei conteggi
// dei fornitori, sullo stile della validazione delle fatture.
//
// Parole di Francesco (09/12/2026): «arrivano i conteggi, claude code li
// verifica e noi li validiamo in app con il compare fra conteggio inviato,
// prezzo da contratto/listino e quantità dichiarate vs da progetto secondo
// Revit»; «vorrei poi che mi fosse segnalato che c'è un conteggio da guardare»;
// si lavora soprattutto dal PC, ma deve funzionare anche dal telefono.
//
// Dalla 0.65.1 (seconda parte) il percorso unico: quattro passi (Verifica
// righe, Approva, Bozza, Invia) e due linguette.
// Pagine:
//   #/sal                         «Da fare» (dafare.js): un SAL per riga finché
//                                 non è partito, coi filtri «Tocca a te» e «Tutti»
//                                 (`?filtro=tutti`), e «Conteggi da sistemare»
//   #/sal/storico                 lo Storico dei conteggi, coi filtri (cantiere e
//                                 stato, anche dall'indirizzo: `?cantiere=…&stato=…`);
//                                 i collegamenti di prima (#/sal?stato=…,
//                                 #/sal/conteggi) portano qui
//   #/sal/emessi, #/sal/emesso, #/sal/sospese, #/sal/sospesa
//                                 SAL emessi e righe del registro (registri.js)
//   #/sal/scheda?chiave=…         la pagina del SAL (pagina.js): i passi, le
//                                 righe e le decisioni, l'approvazione, l'invio
//
// Chi vede cosa lo decide il server (funzioni/src/sal.js): qui si mostra quello
// che arriva. Le risposte vivono solo nella vista: niente copie.
import { CANTIERI, etichettaCantiere } from '../../core/cantieri.js';
import { scappaHtml } from '../../core/impostazioni.js';
import { naviga } from '../../core/router.js';
import { registrato, moduloAcceso, personaDelDispositivo } from '../../core/accesso.js';
import { riquadroRiepilogo, giorniDa } from '../../core/home.js';
import { daPc } from '../../core/schermo.js';
import {
  chiama, fraseDi, DA_RIPROVARE, nuovoIdEvento,
} from './servizio.js';
import {
  vistaSospese, vistaSospesa, vistaEmessi, vistaEmesso, schedeSal,
} from './registri.js';
import { avviaCompletamento } from './invio-sospeso.js';
import { vistaDaFare } from './dafare.js';
import { paginaSal } from './pagina.js';
import { motivoSospeso, percorso, numeroUnito } from './passi.js';
import {
  PAROLE_STATO, NOMI_STATO, statoApp, statoInParole, perTe, STATI_LAVORABILI,
} from './stati.js';

const ROTTA = '#/sal';
// Le pagine di righe sospese e SAL emessi (dalla 0.63.1, in registri.js).
const REGISTRI = {
  sospese: vistaSospese, sospesa: vistaSospesa, emessi: vistaEmessi, emesso: vistaEmesso,
};

// Lo stesso idEvento finché la stessa scrittura non ha una risposta del server:
// un nuovo tentativo dopo un tempo scaduto non scrive due volte (revisore, 0.63.0).
const tentativi = new Map();
const idPer = chiave => { if (!tentativi.has(chiave)) tentativi.set(chiave, nuovoIdEvento()); return tentativi.get(chiave); };
const risposto = (chiave, err) => { if (!err || typeof err.stato === 'number') tentativi.delete(chiave); };
export const FRASE_SENZA_REGISTRAZIONE = 'Il SAL si legge da un dispositivo registrato: registralo dalle Impostazioni.';
// Gli stati a schermo (0.65.0) stanno in stati.js. Dalla 0.65.1 anche
// STATI_LAVORABILI e `perTe`, il numero «per te» (passi.js).
export {
  PAROLE_STATO, NOMI_STATO, statoApp, statoInParole, STATI_LAVORABILI, perTe,
};
export const PAROLE_FONTE_PREZZO = {
  ListinoFirmato: 'listino firmato', SchedaFornitore: 'scheda del fornitore', Modello: 'prezzi da contratto', Nessuno: 'nessun riferimento',
  // Dalla 0.63.2 il prezzo dell'ultimo SAL certificato. Dalla 0.65.0 (punto 11,
  // Francesco: «senza listino, confronto con lo storico») non è un difetto.
  UltimoCertificato: 'confronto con lo storico dei SAL',
  Contratto: 'contratto firmato',
};
// Un codice di registro in testa al documento: «ListiniConcordati L1-0072»,
// «ListiniConcordati R3-0011», «PrezziConcordati 0072», o il solo «R3-0011».
// Dalla 0.65.1 (consegna, punto 9): qualsiasi codice, non solo «L1-».
const CODICE_REGISTRO = /^\s*(?:(?:Listini|Prezzi)Concordat[ie]\b|[A-Z]{1,2}\d+-\d+\b)/i;
// «ultimo prezzo pagato · SAL n. 3 del 20/11/2026»: del documento si tiene la
// parte prima di «—», che dopo c'è il nome del file e a video non va (0.63.2).
export function fontePrezzoTesto(fonte, documento) {
  // Il registro dei prezzi concordati (giro D6, ritorno del SAL del 10/12 18:53):
  // «ListiniConcordati L1-0072 — listino di riferimento MNG» a video è solo la
  // parte dopo «—» (il tipo di fonte), mai il codice né «contratto firmato».
  const testoDoc = String(documento || '');
  if (CODICE_REGISTRO.test(testoDoc)) {
    const dopo = testoDoc.split(/\s*[—–]\s*/).slice(1).join(' — ').trim();
    // Se anche dopo «—» c'è un codice, a video non va: resta la parola generica.
    return dopo && !CODICE_REGISTRO.test(dopo) ? dopo : 'listino di riferimento';
  }
  const doc = motivoInParole(String(documento || '').split(/\s+—\s+|\s—|—/)[0].trim());
  const parola = PAROLE_FONTE_PREZZO[fonte] || fonte;
  return [parola, doc === parola ? '' : doc].filter(Boolean).join(' · ');
}
// «scheda senza listino», come la scrive il giro per un fornitore senza
// listino (di un fornitore), a schermo diventa «confronto con lo storico dei SAL»: non è
// un difetto (punto 11, 0.65.0).
export const motivoInParole = t => String(t || '').replace(/scheda(\s+del\s+fornitore)?\s+senza\s+listino/gi, 'confronto con lo storico dei SAL');
// Niente «PC dei giri» a video: è una parola nostra (Designer, 10/12/2026).
export const PAROLE_RICHIESTA = {
  Nuova: 'chiesta, arriva al prossimo giro', Presa: 'in preparazione', Fatta: 'fatta',
  Rifiutata: 'non preparata', Errore: 'non preparata per un errore',
};
// Le pillole della richiesta: «Bozza: chiesta», «Decisione: inviata».
const PILLOLA_RICHIESTA = {
  PreparaBozza: { Nuova: 'chiesta', Presa: 'in preparazione', Fatta: 'fatta', Rifiutata: 'non preparata', Errore: 'non preparata' },
  DecisioneSospeso: { Nuova: 'inviata', Presa: 'in corso', Fatta: 'applicata', Rifiutata: 'non applicata', Errore: 'non applicata' },
};
// L'esito proposto dal giro, in parole (non il colore): Designer, 10/12/2026.
// «Da verificare» ovunque (Francesco, 10/12/2026 alle 19:2x, master «SAL da PC»).
export const PAROLE_ESITO = { Verde: 'Torna', Giallo: 'Da verificare', Rosso: 'Non torna' };
// Perché la bozza non si chiede, stato per stato (bug della validazione, 0.63.1).
export const MOTIVI_STATO_BOZZA = {
  Arrivato: 'il conteggio è appena arrivato, il giro non l\'ha ancora verificato',
  Sospeso: 'serve una tua verifica: prima si decide cosa fare del conteggio',
  Emesso: 'il SAL di questo conteggio è già emesso',
  Sostituito: 'questo conteggio è stato sostituito da uno più recente',
};
// La bozza fatta dal giro su un conteggio non approvato (0.65.1, punto 2).
export const TESTI_BOZZA = {
  nonApprovata: 'La bozza c\'è, ma il conteggio non è approvato: prima si decidono le righe. Fino ad allora la bozza non è da inviare.',
};

// I filtri di stato dello Storico dei conteggi (anche nell'indirizzo:
// `?stato=verifica`): i quattro nomi «Nuovo, Serve una tua verifica, Da
// approvare, Approvato» restano qui (0.65.1, seconda parte). I superati restano
// fuori da tutti, salvo «Mostra anche i superati» (`?superati=1`).
export const FILTRI_STATO = [
  { id: '', titolo: 'Tutti', vale: () => true },
  ...['nuovo', 'verifica', 'da-approvare', 'approvato'].map(id => ({ id, titolo: NOMI_STATO[id], vale: c => statoApp(c) === id })),
];
// I nomi dei filtri fino alla 0.64.1, per i collegamenti già salvati.
export const FILTRI_DI_PRIMA = {
  'da-guardare': 'verifica', 'da-validare': '', validati: 'approvato', bozza: 'da-approvare', pronti: 'da-approvare', fermi: '', emessi: 'approvato',
};

function assicuraStile() {
  if (!document.getElementById('stile-sal')) {
    const l = document.createElement('link');
    l.id = 'stile-sal';
    l.rel = 'stylesheet';
    l.href = './modules/sal/sal.css';
    document.head.appendChild(l);
  }
}

// --- Piccoli aiuti ------------------------------------------------------------------
const e = scappaHtml;
const EURO = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const NUMERO = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 3, useGrouping: 'always' });
const ok = n => typeof n === 'number' && Number.isFinite(n);
export const euro = n => (ok(n) ? EURO.format(n) : '—');
export const quantita = n => (ok(n) ? NUMERO.format(n) : '—');
const GIORNO = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric' });
const GIORNO_ORA = new Intl.DateTimeFormat('it-IT', {
  timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
export const dataIt = iso => (Number.isFinite(Date.parse(iso)) ? GIORNO.format(new Date(iso)) : '');
export function dataOraIt(iso) {
  if (!Number.isFinite(Date.parse(iso))) return '';
  const p = Object.fromEntries(GIORNO_ORA.formatToParts(new Date(iso)).map(x => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} alle ${p.hour}:${p.minute}`;
}
const periodo = c => (c.periodoDa || c.periodoA ? `${dataIt(c.periodoDa) || '…'} – ${dataIt(c.periodoA) || '…'}` : '');
const plurale = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;
const cantiere = c => (c ? etichettaCantiere(c) || c : 'Cantiere non indicato');
const fornitore = c => c.fornitore || 'Fornitore non indicato';
// Nell'elenco, per i Sospeso, la prima riga del resoconto (una riga, coi puntini).
export const primaRiga = t => String(t || '').split(/\r?\n/).map(x => x.trim()).find(Boolean) || '';
const motivoBreve = c => (c.stato === 'Sospeso' && primaRiga(c.motivoStato)
  ? `<span class="sal-motivo-breve" data-motivo title="${e(String(c.motivoStato).trim())}">${e(motivoSospeso(c.motivoStato))}</span>` : '');
const hrefScheda = chiave => `${ROTTA}/scheda?chiave=${encodeURIComponent(chiave)}`;

export function pillolaStato(c) {
  const s = statoInParole(c);
  const p = [`<span class="sal-pillola sal-c-${s.colore}" data-stato="${e(c.stato)}" data-stato-app="${e(s.id)}">${s.segno ? `<span aria-hidden="true">${s.segno} </span>` : ""}${e(s.testo)}</span>`];
  if (c.girato && c.girati && c.girati.length) p.push(`<span class="sal-pillola sal-c-neutro" data-pillola="girato">Girato${c.girati.length > 1 ? ` a ${c.girati.length}` : ''}</span>`);
  // «Approvato» lo dice già lo stato: niente pillola «Validato» accanto (0.65.0).
  if (!c.validato && c.validate > 0) p.push(`<span class="sal-pillola sal-c-neutro" data-pillola="parziale">${c.validate} di ${c.totale} validate</span>`);
  if (c.richiesta && c.richiesta.stato && c.stato !== 'Emesso') p.push(`<span class="sal-pillola sal-c-neutro" data-pillola="richiesta">${c.richiesta.tipo === 'DecisioneSospeso' ? 'Decisione' : 'Bozza'}: ${e((PILLOLA_RICHIESTA[c.richiesta.tipo === 'DecisioneSospeso' ? 'DecisioneSospeso' : 'PreparaBozza'][c.richiesta.stato]) || c.richiesta.stato.toLowerCase())}</span>`);
  return `<span class="sal-pillole">${p.join('')}</span>`;
}
// Il resoconto di un Sospeso per intero, con gli a capo; l'elenco «Cosa non
// torna» oltre le prime 5 righe si chiude in «Altre N righe» (Designer, 10/12).
const RESOCONTO_RIGHE = 5;
// Con le scelte a lato, «Scelte possibili: …» e «Da decidere: …» non si ripetono;
// «Fine del resoconto» non si mostra mai (Designer, 10/12/2026).
function resoconto(intero, conScelte = false) {
  const righe = String(intero).split(/\r?\n/)
    .filter(x => !/^fine del resoconto/i.test(x.trim()) && !(conScelte && /^(scelte possibili|da decidere)\s*:/i.test(x.trim())));
  while (righe.length && !righe[righe.length - 1].trim()) righe.pop();
  const testo = righe.join('\n');
  const da = righe.findIndex(x => /^cosa non torna\s*:?\s*$/i.test(x.trim()));
  let a = da;
  if (da >= 0) while (a + 1 < righe.length && /^\s*-\s/.test(righe[a + 1])) a += 1;
  const elenco = da >= 0 ? a - da : 0;
  if (elenco <= RESOCONTO_RIGHE) return `<div class="sal-resoconto" id="sal-motivo-stato">${e(testo)}</div>`;
  const prima = righe.slice(0, da + 1 + RESOCONTO_RIGHE).join('\n');
  const chiuse = righe.slice(da + 1 + RESOCONTO_RIGHE, a + 1);
  const dopo = righe.slice(a + 1).join('\n');
  return `<div class="sal-resoconto" id="sal-motivo-stato">${e(prima)}<details class="sal-resoconto-altre" id="sal-resoconto-altre"><summary>Altre ${chiuse.length} righe</summary>${e(chiuse.join('\n'))}</details>${e(dopo)}</div>`;
}

const pallini = c => `<span class="sal-pallini" aria-label="${c.verdi} tornano, ${c.gialle} da verificare, ${c.rosse} non tornano">
  <span class="sal-pallino sal-c-verde">${c.verdi}</span><span class="sal-pallino sal-c-giallo">${c.gialle}</span><span class="sal-pallino sal-c-rosso">${c.rosse}</span></span>`;

function avvisoErrore(err, riprova) {
  const giallo = DA_RIPROVARE.includes(err.caso);
  const frase = fraseDi(err);
  if (/avvisa Francesco|chiedi a Francesco/i.test(frase)) riprova = false;
  return `<div class="avviso ${giallo ? 'avviso-attenzione' : 'avviso-errore'} sal-avviso" role="alert" data-caso="${e(err.caso || 'inatteso')}">
    <span>${e(frase)}</span>${riprova ? '<button type="button" class="btn btn-secondario btn-piccolo sal-riprova">Riprova</button>' : ''}</div>`;
}

// --- Le viste ---------------------------------------------------------------------------
let turno = 0;

function vista(el, sotto, parametri) {
  assicuraStile();
  const mio = ++turno;
  const ancora = () => mio === turno && el.isConnected;
  const pc = daPc();
  const q = parametri && parametri.get ? parametri : new URLSearchParams();
  el.classList.add('sal-vista');
  if (pc) el.classList.add('vista-larga', 'vista-scorre');
  if (!registrato()) {
    el.innerHTML = `<div class="sal-largo"><div class="avviso avviso-attenzione sal-avviso" data-caso="non_registrato"><span>${e(FRASE_SENZA_REGISTRAZIONE)}</span>
      <a class="btn btn-secondario btn-piccolo" href="#/impostazioni">Apri le impostazioni</a></div></div>`;
    return;
  }
  if (sotto === 'scheda') {
    const chiave = q.get('chiave') || '';
    if (!chiave) { naviga(ROTTA, true); return; }
    paginaSal(el, chiave, ancora, {
      pc, euro, quantita, dataIt, dataOraIt, fontePrezzoTesto, motivoInParole, PAROLE_ESITO, avvisoErrore, invalidaConta, idPer, risposto,
      persona: personaDelDispositivo(), resoconto,
    }, q);
    return;
  }
  if (sotto && Object.hasOwn(REGISTRI, sotto)) {
    REGISTRI[sotto](el, ancora, q);
    return;
  }
  // Lo Storico dei conteggi; #/sal/conteggi (fino alla 0.65.1) porta qui.
  if (sotto === 'storico' || sotto === 'conteggi') {
    if (sotto === 'conteggi') history.replaceState(history.state, '', `${ROTTA}/storico${q.toString() ? `?${q}` : ''}`);
    elenco(el, ancora, pc, q);
    return;
  }
  if (sotto) { naviga(ROTTA, true); return; }
  // I collegamenti di prima coi filtri dei conteggi (#/sal?stato=…) portano allo Storico.
  if (q.get('stato') || q.get('cantiere') || q.get('superati')) {
    const r = new URLSearchParams();
    ['stato', 'cantiere', 'superati'].forEach(k => { if (q.get(k)) r.set(k, q.get(k)); });
    history.replaceState(history.state, '', `${ROTTA}/storico?${r}`);
    elenco(el, ancora, pc, r);
    return;
  }
  vistaDaFare(el, ancora, {
    pc, avvisoErrore, invalidaConta, ricordaConta, persona: personaDelDispositivo(), dataIt,
  }, q);
}

// --- Storico › Conteggi (§3.1) ------------------------------------------------------------
const SENZA = 'senza';
function elenco(el, ancora, pc, parametri) {
  const BASE = `${ROTTA}/storico`;
  const filtro = {
    cantiere: (parametri && parametri.get && parametri.get('cantiere')) || '',
    stato: (parametri && parametri.get && parametri.get('stato')) || '',
    superati: Boolean(parametri && parametri.get && parametri.get('superati')),
  };
  // I collegamenti di prima della 0.65.0 portano allo stato nuovo che ne fa le veci.
  if (Object.prototype.hasOwnProperty.call(FILTRI_DI_PRIMA, filtro.stato)) {
    if (filtro.stato === 'fermi') filtro.superati = true;
    filtro.stato = FILTRI_DI_PRIMA[filtro.stato];
  }
  el.innerHTML = `<div class="sal-largo">${schedeSal('conteggi')}<div id="sal-corpo" aria-live="polite"><p class="sal-attesa">Sto leggendo…</p></div></div>`;
  const corpo = el.querySelector('#sal-corpo');
  let dati = null;
  const disegna = () => {
    const sv = dati.supervisiona;
    const filtri = FILTRI_STATO;
    if (!filtri.some(f => f.id === filtro.stato)) filtro.stato = '';
    const commesse = [...new Set(dati.conteggi.map(c => c.commessa))].sort((a, b) => {
      const ia = CANTIERI.findIndex(x => x.codice === a); const ib = CANTIERI.findIndex(x => x.codice === b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || String(a).localeCompare(String(b), 'it');
    });
    const regola = filtri.find(f => f.id === filtro.stato);
    // I conteggi senza commessa hanno nel filtro il valore SENZA, non il vuoto di «Tutti».
    const valoreDi = c => c || SENZA;
    const visibili = dati.conteggi.filter(c => filtro.superati || statoApp(c) !== 'superato');
    const righe = visibili.filter(c => (!filtro.cantiere || valoreDi(c.commessa) === filtro.cantiere) && regola.vale(c));
    const superati = dati.conteggi.length - visibili.length;
    const vuoto = dati.conteggi.length === 0
      ? (sv ? 'Nessun conteggio dal giro.' : 'Nessun conteggio girato a te.')
      : 'Nessun conteggio con questi filtri.';
    corpo.innerHTML = `
      <div class="sal-testa">
        <label class="sal-filtro"><span class="sal-k">Cantiere</span><select id="sal-filtro-cantiere" aria-label="Cantiere">
          <option value="">Tutti</option>${commesse.map(c => `<option value="${e(valoreDi(c))}"${valoreDi(c) === filtro.cantiere ? ' selected' : ''}>${e(cantiere(c))}</option>`).join('')}</select></label>
        <label class="sal-filtro"><span class="sal-k">Stato</span><select id="sal-filtro-stato" aria-label="Stato">
          ${filtri.map(f => `<option value="${f.id}"${f.id === filtro.stato ? ' selected' : ''}>${e(f.titolo)}</option>`).join('')}</select></label>
        ${superati || filtro.superati ? `<label class="sal-filtro sal-filtro-spunta"><input type="checkbox" id="sal-filtro-superati"${filtro.superati ? ' checked' : ''}> <span>Mostra anche i superati${superati ? ` · ${superati}` : ''}</span></label>` : ''}
      </div>
      <section class="sal-scheda">${righe.length === 0 ? `<p class="sal-pad sal-sec" id="sal-vuoto">${e(vuoto)}</p>` : (pc ? tabellaElenco(righe, sv) : listaElenco(righe, sv))}
        <div class="sal-piede">${righe.length === visibili.length ? plurale(righe.length, 'conteggio', 'conteggi') : `${righe.length} di ${plurale(visibili.length, 'conteggio', 'conteggi')}`}${dati.troncato ? ' · Sono i più recenti: gli altri non si mostrano.' : ''}</div>
      </section>`;
    const cambia = () => {
      const q = new URLSearchParams();
      if (filtro.cantiere) q.set('cantiere', filtro.cantiere);
      if (filtro.stato) q.set('stato', filtro.stato);
      if (filtro.superati) q.set('superati', '1');
      history.replaceState(history.state, '', `${BASE}${q.toString() ? `?${q}` : ''}`);
      disegna();
    };
    corpo.querySelector('#sal-filtro-cantiere').addEventListener('change', ev => { filtro.cantiere = ev.target.value; cambia(); });
    corpo.querySelector('#sal-filtro-stato').addEventListener('change', ev => { filtro.stato = ev.target.value; cambia(); });
    const spunta = corpo.querySelector('#sal-filtro-superati');
    if (spunta) spunta.addEventListener('change', ev => { filtro.superati = ev.target.checked; cambia(); });
    corpo.querySelectorAll('tr[data-chiave]').forEach(tr => tr.addEventListener('click', ev => {
      if (ev.target.closest('a')) return;
      naviga(hrefScheda(tr.dataset.chiave));
    }));
  };
  const carica = async () => {
    corpo.innerHTML = '<p class="sal-attesa">Sto leggendo…</p>';
    try {
      dati = await chiama('elenco');
      if (!ancora()) return;
      disegna();
    } catch (err) {
      if (!ancora()) return;
      corpo.innerHTML = avvisoErrore(err, true);
      const r = corpo.querySelector('.sal-riprova');
      if (r) r.addEventListener('click', carica);
    }
  };
  carica();
}

function tabellaElenco(righe, sv) {
  return `<div class="sal-tabella-scorre"><table class="sal-tabella" id="sal-tabella">
    <thead><tr><th scope="col">Fornitore</th><th scope="col">Cantiere</th><th scope="col">SAL</th><th scope="col">Periodo</th><th scope="col">Arrivato</th>
      <th scope="col">Stato</th><th scope="col">Righe</th><th scope="col" class="sal-num">Dichiarato</th><th scope="col" class="sal-num">Ricalcolato</th></tr></thead>
    <tbody>${righe.map(c => `<tr data-chiave="${e(c.chiave)}">
      <td><a href="${hrefScheda(c.chiave)}">${e(fornitore(c))}</a>${motivoBreve(c)}${!sv && c.giratoIl ? `<div class="sal-sec">girato il ${e(dataIt(c.giratoIl))}</div>` : ''}</td>
      <td>${e(cantiere(c.commessa))}</td><td>${ok(c.numero) ? `n. ${e(c.numero)}` : '—'}</td><td class="sal-sec">${e(periodo(c) || '—')}</td>
      <td class="sal-sec">${e(dataIt(c.arrivato) || '—')}</td><td>${pillolaStato(c)}</td><td>${pallini(c)}</td>
      <td class="sal-num">${e(euro(c.totaleDichiarato))}</td><td class="sal-num">${e(euro(c.totaleRicalcolato))}</td></tr>`).join('')}</tbody></table></div>`;
}

function listaElenco(righe) {
  return `<div class="sal-righe" id="sal-lista">${righe.map(c => `<a class="sal-voce" href="${hrefScheda(c.chiave)}" data-chiave="${e(c.chiave)}">
    <span class="sal-corpo-voce"><span class="sal-tit">${e(fornitore(c))}</span>
      <span class="sal-sec">${numeroUnito(e([cantiere(c.commessa), ok(c.numero) ? `SAL n. ${c.numero}` : '', periodo(c)].filter(Boolean).join(' · ')))}</span>
      ${pillolaStato(c)}${motivoBreve(c)}
      <span class="sal-sec">${pallini(c)} · dichiarato ${e(euro(c.totaleDichiarato))}</span></span>
    <span class="sal-va" aria-hidden="true">›</span></a>`).join('')}</div>`;
}

// --- Il numero sulla barra (§3.2) ---------------------------------------------------------
// Dalla 0.65.1 (seconda parte) il numero «per te» di `percorso` (passi.js), lo
// stesso della Home e del filtro «Tocca a te» di «Da fare»: si leggono
// l'elenco e i SAL emessi (le stesse letture di «Da fare»). Una lettura al
// minuto al più: la barra chiede a ogni cambio di pagina.
let conta = { quando: 0, numero: 0 };
const CONTA_MS = 60 * 1000;
const idPersona = () => { const p = personaDelDispositivo(); return p ? p.id : ''; };
function ricordaConta(d, emessi = null) {
  conta = { quando: Date.now(), numero: perTe(d, idPersona(), emessi).totale };
}
function invalidaConta() {
  conta = { quando: 0, numero: conta.numero };
  elencoHome = { quando: 0, promessa: null };
  window.dispatchEvent(new CustomEvent('llitalia:elenco'));
}

// --- In Home da PC (consegna §11) ---------------------------------------------------
// «SAL che toccano a te»: i SAL di «Da fare» il cui passo tocca alla persona,
// gli stessi del numero del menu. «Hai girato tu»: per chi supervisiona, i SAL
// che ha girato e che sono ancora alla verifica, con chi li ha. Una lettura
// dell'elenco e dei SAL emessi per le due zone: la stessa funzione e gli
// stessi permessi del modulo. Al telefono niente.
let elencoHome = { quando: 0, promessa: null };
function elencoPerHome() {
  if (!elencoHome.promessa || Date.now() - elencoHome.quando > 5000) {
    elencoHome = {
      quando: Date.now(),
      promessa: Promise.all([chiama('elenco'), chiama('emessi').catch(() => null)]).then(([dati, emessi]) => ({ dati, emessi })),
    };
  }
  return elencoHome.promessa;
}
const perAttesa = (a, b) => String(a.data || '').localeCompare(String(b.data || ''));
const sottoConteggio = (c, coda) => [cantiere(c.commessa), c.numero ? `SAL n. ${c.numero}` : '', coda].filter(Boolean).join(' · ');
// Le parole della Home per passo (dalla 0.65.1, seconda parte: «Da inviare»,
// non più «da emettere»).
export const TESTI_HOME_SAL = {
  1: 'righe da verificare', 2: 'da approvare', 3: 'bozza in preparazione', 4: 'da inviare', indirizzo: 'da inviare: manca l\'indirizzo',
};

export function righeHomeSal(dati, persona, emessi = null) {
  const id = persona ? persona.id : '';
  const firma = persona ? persona.firma : '';
  const p = percorso(dati, { idPersona: id, emessi });
  const tocca = p.tocca.map(v => {
    const c = v.c;
    const girati = c.girati || [];
    const g = girati.find(x => x.idPersona === id) || girati[0] || {};
    const da = c.giratoDa || g.giratoDa;
    const coda = da && g.idPersona === id && v.passo === 1 ? `girato da ${da}`
      : v.mancaIndirizzo ? TESTI_HOME_SAL.indirizzo : TESTI_HOME_SAL[v.passo] || '';
    return { c, data: g.giratoIl || c.giratoIl || c.arrivato, sotto: sottoConteggio(c, coda) };
  });
  const girate = [];
  if (dati && dati.supervisiona && firma) {
    for (const v of p.daFare) {
      if (v.passo !== 1) continue;
      const miei = (v.c.girati || []).filter(g => g.giratoDa === firma && g.idPersona !== id);
      if (miei.length) {
        const primo = [...miei].sort((a, b) => String(a.giratoIl).localeCompare(String(b.giratoIl)))[0];
        girate.push({ c: v.c, data: primo.giratoIl, sotto: sottoConteggio(v.c, `girato a ${miei.map(g => g.persona).join(', ')}`) });
      }
    }
  }
  return { tocca: tocca.sort(perAttesa), girate: girate.sort(perAttesa) };
}

// Le righe sospese aperte, per chi supervisiona (consegna 0.63.1 §4): solo il
// numero e il passaggio alla pagina; niente se sono zero o se la lista non si
// legge (`sospeseAperte` null). Testi provvisori, al Designer.
export function riquadroSospese(dati) {
  const n = dati && dati.supervisiona ? dati.sospeseAperte : null;
  if (typeof n !== 'number' || n <= 0) return '';
  return `
    <section class="rie-riquadro" id="sal-sospese-home">
      <div class="rie-testa"><h2>Righe del registro · <span class="rie-conta">${n}</span></h2></div>
      <ul class="rie-elenco"><li><a class="rie-riga rie-normale" href="${ROTTA}/sospese" data-attesa="normale">
        <span class="rie-corpo"><span class="rie-titolo">${n === 1 ? '1 riga del registro da verificare' : `${n} righe del registro da verificare`}</span>
          ${typeof dati.sospeseFornitori === 'number' && dati.sospeseFornitori > 0 ? `<span class="rie-sotto tenue">di ${dati.sospeseFornitori === 1 ? '1 fornitore' : `${dati.sospeseFornitori} fornitori`}</span>` : ''}</span>
        <span class="rie-freccia" aria-hidden="true">›</span></a></li></ul>
    </section>`;
}

async function inCima(el, { pc = false, zona = 'tocca' } = {}) {
  if (!pc || !visibile()) { el.innerHTML = ''; return false; }
  let letti;
  try {
    letti = await elencoPerHome();
  } catch {
    // Senza rete la Home non dice niente del SAL: lo dice il modulo, aprendolo.
    el.innerHTML = '';
    return true;
  }
  if (!el.isConnected) return true;
  const { dati, emessi } = letti;
  const { tocca, girate } = righeHomeSal(dati, personaDelDispositivo(), emessi);
  const riga = r => ({ href: hrefScheda(r.c.chiave), titolo: fornitore(r.c), sotto: r.sotto, giorni: giorniDa(r.data) });
  if (zona === 'tocca') {
    el.innerHTML = riquadroRiepilogo({
      id: 'sal-tocca',
      // «SAL che toccano a te» (schizzo della Home allargata, Designer 10/12/2026).
      titolo: 'SAL che toccano a te',
      tutte: ROTTA,
      righe: tocca.map(riga),
      tutteTesto: 'Vedi tutti',
    }) + riquadroSospese(dati);
  } else if (zona === 'girato') {
    el.innerHTML = riquadroRiepilogo({
      id: 'sal-girati',
      titolo: 'Conteggi del SAL che hai girato',
      tutte: `${ROTTA}?filtro=tutti`,
      righe: girate.map(riga),
      tutteTesto: 'Vedi tutti',
    });
  } else {
    el.innerHTML = '';
  }
  return true;
}

// Un invio al fornitore perso alla chiusura della pagina si completa appena l'app si riapre, da qualunque pagina.
avviaCompletamento();

// --- Il descrittore ------------------------------------------------------------------------
const visibile = () => registrato() && moduloAcceso('sal');

export default {
  id: 'sal',
  titolo: 'SAL',
  descrizione: 'Conteggi dei fornitori da verificare, riga per riga',
  icona: '📐',
  visibile,
  // Dalla 0.63.0, in Home da PC (sopra).
  inCima,
  zoneDaPc: ['tocca', 'girato'],
  cambiaConLoSchermo: hash => hash === ROTTA || hash.startsWith(`${ROTTA}/`) || hash.startsWith(`${ROTTA}?`),
  async perBarra() {
    // Una lettura sola anche con due richieste quasi insieme (revisore, 0.63.0):
    // elencoPerHome tiene la stessa promessa per 5 secondi.
    if (Date.now() - conta.quando > CONTA_MS) {
      const { dati, emessi } = await elencoPerHome();
      ricordaConta(dati, emessi);
    }
    return { numero: conta.numero };
  },
  registra(registraRotta) {
    registraRotta(ROTTA, vista);
  },
};
