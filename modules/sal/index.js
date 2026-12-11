// Modulo SAL (dalla 0.63.0, consegna 0.63.0 §3): la validazione dei conteggi
// dei fornitori, sullo stile della validazione delle fatture.
//
// Parole di Francesco (09/12/2026): «arrivano i conteggi, claude code li
// verifica e noi li validiamo in app con il compare fra conteggio inviato,
// prezzo da contratto/listino e quantità dichiarate vs da progetto secondo
// Revit»; «vorrei poi che mi fosse segnalato che c'è un conteggio da guardare»;
// si lavora soprattutto dal PC, ma deve funzionare anche dal telefono.
//
// Pagine:
//   #/sal                         l'elenco dei conteggi, coi filtri (cantiere e
//                                 stato, anche dall'indirizzo: `?cantiere=…&stato=…`)
//   #/sal/sospese, #/sal/sospesa, #/sal/emessi, #/sal/emesso
//                                 righe sospese e SAL emessi (dalla 0.63.1, registri.js)
//   #/sal/scheda?chiave=…         la scheda del conteggio: righe, confronti,
//                                 validazione, «Gira a…», «Prepara la bozza»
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
  chiama, fraseDi, DA_RIPROVARE, MOTIVI_BOZZA, nuovoIdEvento,
} from './servizio.js';
import {
  vistaSospese, vistaSospesa, vistaEmessi, vistaEmesso, schedeSal, bloccoCollegati, bloccoPercorso, collegaCopia, linkExcel,
} from './registri.js';
import { riepilogoPagamenti } from './riepilogo.js';
import { nostroSal } from './nostro.js';
import { vistaRiepilogo, motivoSospeso, faseAttivitaDi } from './centro.js';
import {
  PAROLE_STATO, NOMI_STATO, statoApp, statoInParole, perTe, STATI_LAVORABILI, esitoVisto, verdeDaValidare, meseDoppio,
} from './stati.js';
import { avvisoTestata, testoVaBene } from './importi.js';
import {
  avvisoTestaContributo, bloccoContributoRiga, pillolaContributo,
} from './contributo.js';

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
// Lo stesso tetto della funzione (MAX_VERDI): più verdi vanno a blocchi.
const BLOCCO_VERDI = 300;
export const FRASE_SENZA_REGISTRAZIONE = 'Il SAL si legge da un dispositivo registrato: registralo dalle Impostazioni.';
// Gli stati a schermo (0.65.0) stanno in stati.js: li usa anche centro.js.
// Dalla 0.65.1 anche STATI_LAVORABILI e `perTe`, il numero «per te».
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
  const doc =motivoInParole(String(documento || '').split(/\s+—\s+|\s—|—/)[0].trim());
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
// I tre esiti di una riga e il colore del loro pulsante (classi comuni btn-esito-*).
const ESITI_VALIDAZIONE = [['Va bene', 'ok'], ['Da rivedere', 'attesa'], ['Non va bene', 'errore']];
// Perché la bozza non si chiede, stato per stato (bug della validazione, 0.63.1).
export const MOTIVI_STATO_BOZZA = {
  Arrivato: 'il conteggio è appena arrivato, il giro non l\'ha ancora verificato',
  Sospeso: 'serve una tua verifica: prima si decide cosa fare del conteggio',
  Emesso: 'il SAL di questo conteggio è già emesso',
  Sostituito: 'questo conteggio è stato sostituito da uno più recente',
};
// La bozza fatta dal giro su un conteggio non approvato (0.65.1, punto 2).
export const TESTI_BOZZA = {
  nonApprovata: 'La bozza c\'è, ma il conteggio non è approvato: prima si decidono le righe. Fino ad allora la bozza non è pronta da emettere.',
};

// I filtri di stato dell'elenco (anche nell'indirizzo: `?stato=verifica`): uno
// per stato, senza doppioni; «Da validare» e «Da guardare» non ci sono più
// (Francesco, 10/12/2026). I superati restano fuori da tutti, salvo «Mostra
// anche i superati» (`?superati=1`).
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
const maiuscola = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const cantiere = c => (c ? etichettaCantiere(c) || c : 'Cantiere non indicato');
const fornitore = c => c.fornitore || 'Fornitore non indicato';
const nonCerto = v => (!v || v === 'N/D' ? '<span class="sal-sec">da confermare</span>' : e(v));
// Nell'elenco, per i Sospeso, la prima riga del resoconto (una riga, coi puntini).
export const primaRiga = t => String(t || '').split(/\r?\n/).map(x => x.trim()).find(Boolean) || '';
const motivoBreve = c => (c.stato === 'Sospeso' && primaRiga(c.motivoStato)
  ? `<span class="sal-motivo-breve" data-motivo title="${e(String(c.motivoStato).trim())}">${e(motivoSospeso(c.motivoStato))}</span>` : '');
const hrefScheda = chiave => `${ROTTA}/scheda?chiave=${encodeURIComponent(chiave)}`;

export function pillolaStato(c) {
  const s = statoInParole(c);
  const p = [`<span class="sal-pillola sal-c-${s.colore}" data-stato="${e(c.stato)}" data-stato-app="${e(s.id)}">${e(s.testo)}</span>`];
  if (c.girato && c.girati && c.girati.length) p.push(`<span class="sal-pillola sal-c-neutro" data-pillola="girato">Girato${c.girati.length > 1 ? ` a ${c.girati.length}` : ''}</span>`);
  // «Approvato» lo dice già lo stato: niente pillola «Validato» accanto (0.65.0).
  if (!c.validato && c.validate > 0) p.push(`<span class="sal-pillola sal-c-neutro" data-pillola="parziale">${c.validate} di ${c.totale} validate</span>`);
  if (c.richiesta && c.richiesta.stato) p.push(`<span class="sal-pillola sal-c-neutro" data-pillola="richiesta">${c.richiesta.tipo === 'DecisioneSospeso' ? 'Decisione' : 'Bozza'}: ${e((PILLOLA_RICHIESTA[c.richiesta.tipo === 'DecisioneSospeso' ? 'DecisioneSospeso' : 'PreparaBozza'][c.richiesta.stato]) || c.richiesta.stato.toLowerCase())}</span>`);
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

// Nella scheda le righe si contano in parole, col segno colorato prima del numero.
// Dalla 0.65.1 (punto 3) «da verificare» sono le righe ancora da decidere, non
// le gialle del giro: dopo le decisioni la testata non dice più «2 da
// verificare» accanto a «Validate 6 di 6». Le «Da rivedere» a parte.
const righeInParole = (c, daDecidere = c.gialle, daRivedere = 0) => `<span class="sal-righe-parole"><span class="sal-pallino sal-c-verde">${c.verdi} ${c.verdi === 1 ? 'torna' : 'tornano'}</span><span class="sal-pallino sal-c-giallo">${daDecidere} da verificare</span>${daRivedere ? `<span class="sal-pallino sal-c-giallo">${daRivedere} da rivedere</span>` : ''}<span class="sal-pallino sal-c-rosso">${c.rosse} ${c.rosse === 1 ? 'non torna' : 'non tornano'}</span></span>`;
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
  el.classList.add('sal-vista');
  if (pc) el.classList.add('vista-larga', 'vista-scorre');
  if (!registrato()) {
    el.innerHTML = `<div class="sal-largo"><div class="avviso avviso-attenzione sal-avviso" data-caso="non_registrato"><span>${e(FRASE_SENZA_REGISTRAZIONE)}</span>
      <a class="btn btn-secondario btn-piccolo" href="#/impostazioni">Apri le impostazioni</a></div></div>`;
    return;
  }
  if (sotto === 'scheda') {
    const chiave = parametri && parametri.get ? parametri.get('chiave') || '' : '';
    if (!chiave) { naviga(ROTTA, true); return; }
    scheda(el, chiave, ancora, pc, parametri);
    return;
  }
  if (sotto && Object.hasOwn(REGISTRI, sotto)) {
    REGISTRI[sotto](el, ancora, parametri && parametri.get ? parametri : new URLSearchParams());
    return;
  }
  if (sotto && sotto !== 'conteggi') { naviga(ROTTA, true); return; }
  // Dalla 0.64.1 da PC la prima pagina è il riepilogo (centro.js); l'elenco sta
  // in #/sal/conteggi. Con i filtri nell'indirizzo (i link della Home) resta
  // l'elenco. Al telefono #/sal è l'elenco, come prima.
  const conFiltri = parametri && parametri.get && (parametri.get('stato') || parametri.get('cantiere'));
  if (pc && !sotto && !conFiltri) {
    vistaRiepilogo(el, ancora, {
      euro, dataIt, dataOraIt, fontePrezzoTesto, motivoInParole, PAROLE_ESITO, STATI_LAVORABILI, avvisoErrore, invalidaConta, idPer, risposto,
      persona: personaDelDispositivo(), ricordaConta,
    }, parametri && parametri.get ? parametri : new URLSearchParams());
    return;
  }
  elenco(el, ancora, pc, parametri);
}

// --- Elenco (§3.1) ----------------------------------------------------------------------
const SENZA = 'senza';
function elenco(el, ancora, pc, parametri) {
  const BASE = pc ? `${ROTTA}/conteggi` : ROTTA;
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
    // «Serve una tua verifica» in testa, se il filtro non la mostra già. Dalla
    // 0.65.1 (punto 7) conta quelli per te, come la cella del riepilogo (perTe).
    const persona = personaDelDispositivo();
    const daVerificare = perTe(dati, persona ? persona.id : '').celle.verifica;
    const daGuardare = sv && daVerificare > 0 && filtro.stato !== 'verifica'
      ? `<div class="avviso avviso-attenzione sal-da-guardare" id="sal-avviso-da-guardare" role="status"><span>${daVerificare === 1 ? '1 conteggio: serve una tua verifica.' : `${daVerificare} conteggi: serve una tua verifica.`}</span>
        <a class="btn btn-secondario btn-piccolo" href="${BASE}?stato=verifica">Mostrali</a></div>` : '';
    const vuoto = dati.conteggi.length === 0
      ? (sv ? 'Nessun conteggio dal giro.' : 'Nessun conteggio girato a te.')
      : 'Nessun conteggio con questi filtri.';
    corpo.innerHTML = `
      ${daGuardare}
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
      ricordaConta(dati);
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
      <span class="sal-sec">${e([cantiere(c.commessa), ok(c.numero) ? `SAL n. ${c.numero}` : '', periodo(c)].filter(Boolean).join(' · '))}</span>
      ${pillolaStato(c)}${motivoBreve(c)}
      <span class="sal-sec">${pallini(c)} · dichiarato ${e(euro(c.totaleDichiarato))}</span></span>
    <span class="sal-va" aria-hidden="true">›</span></a>`).join('')}</div>`;
}

// --- Scheda (§3.3–3.6) ---------------------------------------------------------------------
function scheda(el, chiave, ancora, pc, parametri) {
  const chiesto = n => (parametri && parametri.get ? parametri.get(n) : null);
  // «‹ Tutti i conteggi» tolto nella 0.63.1: «Indietro» lo mette la shell, uguale
  // in tutti i moduli (core/router.js, mettiIndietro).
  el.innerHTML = `<div class="sal-largo"><div id="sal-corpo" aria-live="polite"><p class="sal-attesa">Sto leggendo…</p></div></div>`;
  const corpo = el.querySelector('#sal-corpo');
  let dati = null;
  // L'ultima frase di esito di un'azione, le righe compatte aperte e la vista
  // delle righe (restano com'erano quando la scheda si ridisegna).
  const stato = { esito: '', aperte: new Set(), vista: chiesto('vista') === 'nostro' ? 'nostro' : 'fornitore' };
  // «Gira a…» dal riepilogo (0.64.1): la scheda si apre con le persone già lette.
  let giraSubito = chiesto('gira') === '1';
  let rigaSubito = /^\d{1,5}$/.test(chiesto('riga') || '') ? chiesto('riga') : '';
  // «Apri in Excel» solo da PC e solo se la funzione ha la condivisione; al
  // telefono resta «Copia il percorso».
  const xl = percorso => (pc && dati && dati.apriExcel ? linkExcel(percorso, dati.apriExcel) : '');

  const carica = async (scorriA = '') => {
    try {
      dati = await chiama('scheda', { chiave });
      if (!ancora()) return;
      // Le righe con un mese del contributo già pagato (0.65.1, punto 9) si
      // aprono da sole la prima volta: l'avviso rosso si vede senza toccare.
      if (!stato.doppiAperti) {
        stato.doppiAperti = true;
        dati.righe.filter(meseDoppio).forEach(r => stato.aperte.add(r.n));
      }
      disegna();
      // Da «Serve una tua verifica» (0.65.0): `&riga=N` porta alla riga, una volta.
      if (rigaSubito) {
        const r = corpo.querySelector(`#sal-riga-${rigaSubito}`);
        rigaSubito = '';
        if (r) r.scrollIntoView({ block: 'center' });
      }
      if (giraSubito && dati.supervisiona && corpo.querySelector('#sal-apri-gira')) {
        giraSubito = false;
        apriGira();
        const g = corpo.querySelector('#sal-gira');
        if (g) g.scrollIntoView({ block: 'center' });
      }
      if (scorriA) {
        const r = corpo.querySelector(`[data-riga="${scorriA}"]`);
        if (r && r.offsetParent) r.scrollIntoView({ block: 'center' });
        else {
          // Validata «Va bene», la riga è scesa tra le compatte: si mostra lì, chiusa.
          const g = corpo.querySelector(`[data-compatta="${scorriA}"] > summary`);
          if (g) g.scrollIntoView({ block: 'center' });
        }
      }
    } catch (err) {
      if (!ancora()) return;
      corpo.innerHTML = avvisoErrore(err, true);
      const r = corpo.querySelector('.sal-riprova');
      if (r) r.addEventListener('click', () => carica());
    }
  };

  const grande = r => !r.sospesa && (r.validazione ? r.validazione.esito === 'Da rivedere' : r.esito !== 'Verde');
  const disegna = () => {
    const c = dati.conteggio;
    const sv = dati.supervisiona;
    const lavorabile = STATI_LAVORABILI.includes(c.stato);
    const validabile = lavorabile && registrato();
    const verdiDaValidare = dati.righe.filter(verdeDaValidare);
    const validate = dati.righe.filter(r => r.validazione).length;
    // Le sospese non si validano: non contano nel totale (revisore, 0.63.0).
    const daValidareTot = dati.righe.filter(r => !r.sospesa).length;
    // Tutto il SAL nella stessa scheda (Francesco, 10/12): in alto, grandi, le
    // righe da rivedere (gialle e rosse non ancora validate, e le «Da rivedere»);
    // sotto tutte le altre, una riga ciascuna, che si apre al tocco.
    // «grande» sta fuori da disegna: serve anche a rigaHtml (punto 9, 0.65.0).
    // Dalla 0.65.1 (punti 1 e 3) due gruppi: «Da verificare» (non ancora
    // decise) e «Da rivedere» (segnate così dalla persona, da decidere).
    const grandi = dati.righe.filter(r => grande(r) && !r.validazione);
    const rivedute = dati.righe.filter(r => grande(r) && r.validazione);
    const altre = dati.righe.filter(r => !grande(r));
    // Lo stato con la stessa regola del server nell'elenco (0.65.1): le righe
    // gialle e rosse del giro senza validazione, e a parte le «Da rivedere».
    const daDecidere = grandi.length;
    const daRivedere = rivedute.length;
    const righeFornitore = dati.righe.length === 0
      ? '<section class="sal-scheda"><p class="sal-pad sal-sec">Questo conteggio non ha righe.</p></section>'
      : `${grandi.length ? `<h3 class="sal-sotto-titolo" id="sal-da-rivedere">Da verificare · ${grandi.length}</h3>${grandi.map(r => rigaHtml(r, validabile)).join('')}`
        : '<p class="sal-sec" id="sal-niente-da-rivedere">Nessuna riga da verificare.</p>'}
        ${rivedute.length ? `<h3 class="sal-sotto-titolo" id="sal-rivedute">Da rivedere · ${rivedute.length}</h3>${rivedute.map(r => rigaHtml(r, validabile)).join('')}` : ''}
        <h3 class="sal-sotto-titolo" id="sal-altre-titolo">Tutte le righe del fornitore · ${dati.righe.length}</h3>
        <p class="sal-sec" id="sal-tutte-spiega">Il testo come l'ha scritto il fornitore e, sotto, fase, attività e lavorazione che gli ha dato il giro.</p>
        <div class="sal-compatte" id="sal-compatte">${dati.righe.map(r => `<details class="sal-compatta${grande(r) ? ' sal-compatta-sopra' : ''}" data-compatta="${r.n}"${stato.aperte.has(r.n) ? ' open' : ''}>
          <summary>${rigaBreve(r)}</summary>${grande(r)
            ? `<p class="sal-sec sal-compatta-nota">È fra le righe ${r.validazione ? 'da rivedere' : 'da verificare'}, qui sopra: <a href="#sal-riga-${r.n}" data-vai-riga="${r.n}">vai alla riga ${r.n}</a>.</p>`
            : rigaHtml(r, validabile)}</details>`).join('')}</div>`;
    corpo.innerHTML = `
      ${stato.esito}
      <div class="sal-testa-scheda">
        <div>
        <section class="sal-scheda sal-pad" aria-labelledby="sal-titolo">
          <h2 class="sal-titolo" id="sal-titolo">${e(fornitore(c))}</h2>
          <p class="sal-sec sal-meta-riga" id="sal-meta-conteggio">${e([cantiere(c.commessa), ok(c.numero) ? `SAL n. ${c.numero}` : '', c.serie, periodo(c) ? `periodo ${periodo(c)}` : '', c.arrivato ? `arrivato il ${dataOraIt(c.arrivato).replace(' alle ', ' alle\u00a0')}` : ''].filter(Boolean).join(' · '))}</p>
          <div style="margin-top:10px">${pillolaStato({ ...c, daDecidere, daRivedere, prontoBozza: Boolean(dati.bozza && dati.bozza.puoChiedere), girati: dati.girati, girato: dati.girati.length > 0, validato: validate > 0 && validate >= daValidareTot, validate, totale: daValidareTot, richiesta: null })}</div>
          ${avvisoTestata(c, dati.righe)}
          ${avvisoTestaContributo(dati.contributoMagazzino, dati.righe)}
          ${c.motivoStato ? resoconto(c.motivoStato, Boolean(sv && dati.sospeso && dati.sospeso.scelte.length)) : ''}
          ${bloccoPercorso('File del conteggio', c.file, 'file', xl(c.file))}
          ${c.bozza && !(sv && c.stato === 'BozzaPronta') ? bloccoPercorso('Bozza del SAL', c.bozza, 'bozza', xl(c.bozza)) : ''}
          <div class="sal-numeri">
            <div class="sal-numero"><span class="sal-sec">Dichiarato</span><b id="sal-tot-dichiarato">${e(euro(c.totaleDichiarato))}</b></div>
            <div class="sal-numero"><span class="sal-sec">Ricalcolato</span><b id="sal-tot-ricalcolato">${e(euro(c.totaleRicalcolato))}</b></div>
            <div class="sal-numero"><span class="sal-sec">Righe</span><b id="sal-righe-parole">${righeInParole(c, daDecidere, daRivedere)}</b></div>
            <div class="sal-numero"><span class="sal-sec">Validate</span><b id="sal-validate">${validate} di ${daValidareTot}</b></div>
          </div>
        </section>
        ${riepilogoPagamenti(dati.righe)}
        </div>
        <div>
          ${sv && dati.sospeso ? bloccoSospeso() : ''}
          ${bloccoGiri(sv, lavorabile)}
          ${sv ? bloccoBozza(c, validate > 0 && validate >= daValidareTot && daRivedere === 0) : ''}
          ${bloccoCollegati(dati)}
        </div>
      </div>
      <div class="sal-righe-testa"><h2>Righe del conteggio</h2>
        ${validabile && verdiDaValidare.length > 0 ? `<button type="button" class="btn btn-secondario" id="sal-tutte-verdi">${verdiDaValidare.length === 1 ? 'Va bene per la riga che torna' : `Va bene per le ${verdiDaValidare.length} righe che tornano`}</button>` : ''}</div>
      <div class="segmenti sal-vista-righe" role="group" aria-label="Come vedere le righe">
        <button type="button" data-vista="fornitore" aria-pressed="${stato.vista !== 'nostro'}">Righe del fornitore</button>
        <button type="button" data-vista="nostro" aria-pressed="${stato.vista === 'nostro'}">Il nostro SAL</button></div>
      <div id="sal-righe-vista" data-vista="${stato.vista === 'nostro' ? 'nostro' : 'fornitore'}">${stato.vista === 'nostro' ? nostroSal(dati.righe) : righeFornitore}</div>`;
    collega(verdiDaValidare);
  };

  const bloccoGiri = (sv, lavorabile) => {
    const giri = dati.girati.length
      ? `<ul class="sal-righe" style="list-style:none;margin:0;padding:0">${dati.girati.map(g => `<li class="sal-voce" style="min-height:56px"><span class="sal-corpo-voce">
        <span><b>${e(g.persona)}</b>${g.mio ? ' (tu)' : ''}</span><span class="sal-sec">girato da ${e(g.giratoDa || '—')} il ${e(dataOraIt(g.giratoIl))}</span>
        ${g.nota ? `<span class="sal-sec">«${e(g.nota)}»</span>` : ''}</span></li>`).join('')}</ul>`
      : '<p class="sal-sec" style="margin:0">Non ancora girato.</p>';
    return `<section class="sal-scheda sal-pad" id="sal-giri"><h3 class="sal-blocco-titolo">Girato a</h3>${giri}
      ${sv && lavorabile ? `<div id="sal-gira"><button type="button" class="btn btn-secondario" id="sal-apri-gira" style="width:auto;margin-top:12px">Gira a…</button></div>` : ''}</section>`;
  };

  // Il blocco della bozza dice sempre, in chiaro, perché il pulsante è spento.
  const bloccoBozza = (c, approvato) => {
    const b = dati.bozza;
    const r = b.richiesta;
    const titolo = '<h3 class="sal-blocco-titolo">Bozza del SAL</h3>';
    if (c.stato === 'BozzaPronta') {
      // Bozza pronta solo dopo l'approvazione (0.65.1, punto 2): se le righe
      // non sono tutte decise, la bozza c'è ma non si emette.
      return `<section class="sal-scheda sal-pad" id="sal-bozza" style="margin-top:16px">${titolo}
        ${approvato ? '' : `<div class="avviso avviso-attenzione sal-avviso" role="status" id="sal-bozza-non-approvata"><span>${e(TESTI_BOZZA.nonApprovata)}</span></div>`}
        ${c.bozza ? bloccoPercorso('', c.bozza, 'bozza-pronta', xl(c.bozza), true) : '<p class="sal-sec">Il percorso della bozza non è ancora scritto nel conteggio.</p>'}</section>`;
    }
    const statoRichiesta = r ? `<p class="sal-esito-testo" id="sal-richiesta" data-stato="${e(r.stato)}"><b>Bozza ${e(PAROLE_RICHIESTA[r.stato] || r.stato)}</b>${r.richiesta ? ` · il ${e(dataOraIt(r.richiesta))}` : ''}</p>
      ${r.esito ? `<p class="sal-sec" id="sal-richiesta-esito">${e(r.esito)}</p>` : ''}` : '';
    let manca = '';
    if (!b.pronto) {
      if (b.motivo === 'stato') manca = MOTIVI_STATO_BOZZA[c.stato] || MOTIVI_BOZZA.stato;
      else if (b.motivo === 'mancanti') manca = `${b.mancanti === 1 ? 'c\'è 1 riga' : `ci sono ${b.mancanti} righe`} senza validazione`;
      else if (b.motivo === 'da_rivedere' && b.daRivedere) manca = `${b.daRivedere === 1 ? 'c\'è 1 riga' : `ci sono ${b.daRivedere} righe`} «Da rivedere»: va decisa «Va bene» o «Non va bene»`;
      else manca = MOTIVI_BOZZA[b.motivo] || b.motivo;
    } else if (!b.puoChiedere && r) {
      manca = 'la bozza è già chiesta, arriva al prossimo giro';
    }
    const motivo = manca ? `<p class="sal-sec" id="sal-bozza-motivo">Non ancora: ${e(manca)}.</p>` : '';
    return `<section class="sal-scheda sal-pad" id="sal-bozza" style="margin-top:16px">${titolo}
      ${statoRichiesta}${motivo}
      <p class="sal-sec">Le righe «Non va bene» restano fuori dalla bozza.</p>
      <button type="button" class="btn btn-primario" id="sal-prepara-bozza" style="width:auto"${b.puoChiedere ? '' : ' disabled'}>Prepara la bozza</button></section>`;
  };

  // Il conteggio Sospeso (chi supervisiona): le scelte della riga «Da decidere:»
  // del resoconto diventano pulsanti; la scelta la applica il giro.
  const bloccoSospeso = () => {
    const s = dati.sospeso;
    const titolo = '<h3 class="sal-blocco-titolo">Cosa fare di questo conteggio</h3>';
    if (s.richiesta) {
      return `<section class="sal-scheda sal-pad" id="sal-sospeso" style="margin-bottom:16px">${titolo}
        <p class="sal-esito-testo" id="sal-decisione-inviata"><b>Decisione inviata: la applica il prossimo giro.</b>${s.richiesta.richiesta ? ` · il ${e(dataOraIt(s.richiesta.richiesta))}` : ''}</p></section>`;
    }
    if (!s.scelte.length) {
      return `<section class="sal-scheda sal-pad" id="sal-sospeso" style="margin-bottom:16px">${titolo}
        <p class="sal-sec" id="sal-sospeso-motivo">Il resoconto non propone scelte: decidi in chat con l'area SAL.</p></section>`;
    }
    // Senza la regola del giro (colonne della decisione assenti) i pulsanti non
    // compaiono: le scelte si leggono, e si decide in chat con l'area SAL.
    if (!s.attiva) {
      return `<section class="sal-scheda sal-pad" id="sal-sospeso" style="margin-bottom:16px">${titolo}
        <ul class="sal-scelte-testo">${s.scelte.map(x => `<li>${e(maiuscola(x.testo))}</li>`).join('')}</ul>
        <p class="sal-sec" id="sal-sospeso-motivo">Per ora si decide in chat con l'area SAL.</p></section>`;
    }
    const spento = s.puoDecidere ? '' : ' disabled';
    return `<section class="sal-scheda sal-pad" id="sal-sospeso" style="margin-bottom:16px">${titolo}
      <div class="gruppo-pulsanti sal-scelte-sospeso" role="group" aria-label="Scelte per il conteggio">${s.scelte.map(x => `<button type="button" class="btn btn-secondario sal-decidi" data-scelta="${x.n}"${spento}>${e(maiuscola(x.testo))}</button>`).join('')}</div>
      <label class="sal-sec" for="sal-nota-decisione">Nota (facoltativa)</label>
      <textarea class="sal-nota" id="sal-nota-decisione" maxlength="500"${spento}></textarea></section>`;
  };

  // La riga compatta: numero, voce, esito, a che punto è, importo; una riga sola.
  const rigaBreve = r => {
    const colore = { Verde: 'verde', Giallo: 'giallo', Rosso: 'rosso' }[esitoVisto(r)] || 'neutro';
    const v = r.validazione;
    // «non ancora validata» (0.65.1): «da verificare» accanto a «Torna» si
    // leggeva come una contraddizione (§2bis, punto 4).
    const aPunto = r.sospesa ? 'nel registro' : v ? `${v.esito} · ${v.mia ? 'tu' : v.persona}` : 'non ancora validata';
    const fal = faseAttivitaDi(r);
    return `<span class="sal-breve-n">Riga ${r.n}</span><span class="sal-breve-voce"><span class="sal-breve-testo">${e(r.voceFornitore || '—')}</span>
      <span class="sal-breve-fal" data-fase-riga>${fal ? e(fal) : 'Fase, attività e lavorazione: il giro non le ha assegnate'}</span></span>
      <span class="sal-pillola sal-c-${colore}">${e(PAROLE_ESITO[esitoVisto(r)] || 'Senza esito')}</span>${pillolaContributo(r)}<span class="sal-breve-punto${v && v.esito === 'Va bene' ? ' sal-breve-ok' : ''}">${e(aPunto)}</span>
      <span class="sal-breve-importo">${e(euro(ok(r.importoRicalcolato) ? r.importoRicalcolato : r.importoDichiarato))}</span>`;
  };

  const rigaHtml = (r, validabile) => {
    const colore = { Verde: 'verde', Giallo: 'giallo', Rosso: 'rosso' }[esitoVisto(r)] || 'neutro';
    const diverso = (a, b) => ok(a) && ok(b) && Math.abs(a - b) > 0.005;
    const progetto = ok(r.quantitaProgetto)
      ? `<div class="sal-coppia"><span${r.fonteQuantita && /\.[a-z0-9]{2,4}$/i.test(r.fonteQuantita) ? ` title="${e(r.fonteQuantita)}"` : ''}>Da progetto</span><b${diverso(r.quantitaCumulata, r.quantitaProgetto) && r.quantitaCumulata > r.quantitaProgetto ? ' class="sal-diverso"' : ''}>${e(quantita(r.quantitaProgetto))} ${e(r.um)}</b></div>${r.fonteQuantita && !/\.[a-z0-9]{2,4}$/i.test(r.fonteQuantita) ? `<div class="sal-sec">${e(r.fonteQuantita)}</div>` : ''}`
      : `<div class="sal-coppia"><span>Da progetto</span><span class="sal-sec" data-motivo-quantita>${e(r.fonteQuantita || 'non disponibile')}</span></div>`;
    const v = r.validazione;
    const storico = r.storico.length > 1 ? `<details class="sal-storico"><summary>Storico (${r.storico.length})</summary><ul>${r.storico.map(s => `<li>${e(s.esito)} · ${e(s.persona)}${s.mia ? ' (tu)' : ''} · ${e(dataOraIt(s.quando))}${s.nota ? ` · «${e(s.nota)}»` : ''}</li>`).join('')}</ul></details>` : '';
    return `<article class="sal-scheda sal-pad sal-riga sal-c-${colore}" data-riga="${r.n}" data-esito="${e(r.esito)}"${grande(r) ? ` id="sal-riga-${r.n}"` : ''}>
      <div class="sal-riga-testa"><span class="sal-riga-n">Riga ${r.n}</span><span class="sal-pillola sal-c-${colore}">${e(PAROLE_ESITO[esitoVisto(r)] || 'Senza esito')}</span>
        ${r.sospesa ? '<span class="sal-pillola sal-c-neutro" data-pillola="registro">Nel registro</span>' : ''}</div>
      ${r.motivoEsito ? `<p class="sal-motivo">${e(motivoInParole(r.motivoEsito))}</p>` : ''}
      ${bloccoContributoRiga(r, dati.conteggio, hrefScheda)}
      <p class="sal-voce-fornitore">${e(r.voceFornitore || '—')}</p>
      ${r.voceDizionario ? `<div class="sal-sec">${e(r.voceDizionario)}</div>` : ''}
      <p class="sal-sec sal-meta-riga" data-meta-riga>Fase: ${r.fase ? e(r.fase) : '—'} · Attività: ${r.attivita ? e(r.attivita) : '—'} · Lavorazione: ${nonCerto(r.lavorazione)} · ${r.posizione ? `Posizione: ${e(r.posizione)}` : 'Posizione non indicata'}</p>
      <div class="sal-confronti">
        <div class="sal-confronto" data-confronto="importo"><h3>Importo</h3>
          <div class="sal-coppia"><span>Dichiarato</span><b${diverso(r.importoDichiarato, r.importoRicalcolato) ? ' class="sal-diverso"' : ''}>${e(euro(r.importoDichiarato))}</b></div>
          <div class="sal-coppia"><span>Ricalcolato</span><b>${e(euro(r.importoRicalcolato))}</b></div></div>
        <div class="sal-confronto" data-confronto="prezzo"><h3>Prezzo unitario</h3>
          <div class="sal-coppia"><span>Dichiarato</span><b${diverso(r.prezzoDichiarato, r.prezzoRiferimento) ? ' class="sal-diverso"' : ''}>${e(euro(r.prezzoDichiarato))}</b></div>
          <div class="sal-coppia"><span>Riferimento</span><b>${e(euro(r.prezzoRiferimento))}</b></div>
          <div class="sal-sec">${e(fontePrezzoTesto(r.fontePrezzo, r.documentoPrezzo) || '—')}</div></div>
        <div class="sal-confronto" data-confronto="quantita"><h3>Quantità${r.um ? ` (${e(r.um)})` : ''}</h3>
          <div class="sal-coppia"><span>Dichiarata</span><b>${e(quantita(r.quantitaDichiarata))}</b></div>
          <div class="sal-coppia"><span>Già contabilizzata</span><span>${e(quantita(r.quantitaGia))}</span></div>
          <div class="sal-coppia"><span>Cumulata</span><b>${e(quantita(r.quantitaCumulata))}</b></div>
          ${progetto}</div>
      </div>
      <div class="sal-validazione" data-validazione>${v ? `Ultima validazione: <b>${e(v.esito)}</b> · ${e(v.persona)}${v.mia ? ' (tu)' : ''} · ${e(dataOraIt(v.quando))}${v.nota ? `<div>«${e(v.nota)}»</div>` : ''}` : '<span class="sal-sec">Non ancora validata.</span>'}</div>
      ${storico}
      ${r.sospesa ? '<p class="sal-sec" data-nel-registro>Questa riga è nel registro: si decide in «Serve una tua verifica».</p>' : ''}
      ${validabile && !r.sospesa ? `
        <div class="gruppo-pulsanti sal-azioni sal-azioni-esito" role="group" aria-label="Validazione della riga ${r.n}">
        ${ESITI_VALIDAZIONE.map(([esitoV, classe]) => {
          const registrato = v && v.esito === esitoV;
          // «Va bene · si paga 435,00 €» (0.65.1, punto 5): l'importo che si paga.
          const parola = esitoV === 'Va bene' ? testoVaBene(r) : esitoV;
          return `<button type="button" class="btn sal-scelta btn-esito-${classe}${registrato ? ' btn-esito-pieno' : ''}" data-esito="${esitoV}"${registrato ? ' aria-pressed="true"' : ''}>${e(parola)}</button>`;
        }).join('')}</div>
        <div class="sal-nota-riga" hidden><label class="sal-sec" for="sal-nota-${r.n}">Nota <span data-obbligatoria hidden>(obbligatoria)</span></label>
          <textarea class="sal-nota" id="sal-nota-${r.n}" maxlength="500"></textarea>
          <div class="sal-comandi"><button type="button" class="btn btn-primario sal-conferma">Conferma</button><button type="button" class="btn btn-secondario sal-annulla">Annulla</button></div></div>` : ''}
    </article>`;
  };

  const esito = (testo, errore = false) => {
    stato.esito = `<div class="avviso ${errore ? 'avviso-errore' : 'avviso-info'} sal-avviso" role="${errore ? 'alert' : 'status'}" id="sal-esito"><span>${e(testo)}</span></div>`;
  };

  const collega = verdi => {
    collegaCopia(corpo);
    // «Controllo dei mesi del contributo magazzino non fatto: riprova».
    const riprovaContributo = corpo.querySelector('.sal-riprova-contributo');
    if (riprovaContributo) riprovaContributo.addEventListener('click', () => { riprovaContributo.disabled = true; carica(); });
    // «vai alla riga N»: si scorre alla riga grande, senza cambiare l'indirizzo.
    corpo.querySelectorAll('[data-vai-riga]').forEach(l => l.addEventListener('click', ev => {
      ev.preventDefault();
      const r = corpo.querySelector(`#sal-riga-${l.dataset.vaiRiga}`);
      if (r) r.scrollIntoView({ block: 'center' });
    }));
    corpo.querySelectorAll('.sal-compatta').forEach(d => d.addEventListener('toggle', () => {
      const n = Number(d.dataset.compatta);
      if (d.open) stato.aperte.add(n); else stato.aperte.delete(n);
    }));
    corpo.querySelectorAll('.sal-vista-righe [data-vista]').forEach(b => b.addEventListener('click', () => {
      if (stato.vista === b.dataset.vista) return;
      stato.vista = b.dataset.vista;
      stato.esito = '';
      disegna();
    }));
    // Validare una riga: «Va bene» va subito; gli altri due aprono la nota.
    corpo.querySelectorAll('.sal-riga').forEach(art => {
      const n = Number(art.dataset.riga);
      const riga = dati.righe.find(r => r.n === n);
      const area = art.querySelector('.sal-nota-riga');
      let scelto = '';
      const manda = async esitoScelto => {
        if (art.dataset.invio) return; // un secondo tocco non manda niente
        art.dataset.invio = '1';
        const nota = area ? area.querySelector('textarea').value.trim() : '';
        // Spenti subito, e il pulsante toccato dice che sta registrando.
        art.querySelectorAll('button, textarea').forEach(b => { b.disabled = true; });
        const toccato = art.querySelector(`.sal-scelta[data-esito="${esitoScelto}"]`);
        if (toccato) toccato.setAttribute('aria-busy', 'true');
        try {
          const tentativo = `valida|${riga.chiave}|${esitoScelto}|${nota}`;
          let risposta;
          try {
            risposta = await chiama('valida', { chiave: riga.chiave, esito: esitoScelto, nota, idEvento: idPer(tentativo) });
            risposto(tentativo);
          } catch (err) { risposto(tentativo, err); throw err; }
          esito(risposta && risposta.gia ? `Riga ${n} era già «${esitoScelto}».` : `Riga ${n} segnata «${esitoScelto}».`);
        } catch (err) {
          esito(`Riga ${n}: ${fraseDi(err)}`, true);
        }
        invalidaConta();
        carica(String(n));
      };
      art.querySelectorAll('.sal-scelta').forEach(b => b.addEventListener('click', () => {
        if (b.dataset.esito === 'Va bene') { manda('Va bene'); return; }
        scelto = b.dataset.esito;
        art.querySelectorAll('.sal-scelta').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        area.hidden = false;
        area.querySelector('[data-obbligatoria]').hidden = scelto !== 'Non va bene';
        area.querySelector('textarea').focus();
      }));
      if (area) {
        area.querySelector('.sal-annulla').addEventListener('click', () => {
          area.hidden = true; scelto = '';
          art.querySelectorAll('.sal-scelta').forEach(x => x.removeAttribute('aria-pressed'));
        });
        area.querySelector('.sal-conferma').addEventListener('click', () => {
          const t = area.querySelector('textarea');
          if (scelto === 'Non va bene' && !t.value.trim()) {
            t.setAttribute('aria-invalid', 'true');
            t.placeholder = 'Scrivi cosa non torna';
            t.focus();
            return;
          }
          manda(scelto);
        });
      }
    });
    const tutte = corpo.querySelector('#sal-tutte-verdi');
    if (tutte) tutte.addEventListener('click', async () => {
      tutte.disabled = true;
      try {
        const r = { scritte: 0 };
        for (let i = 0; i < verdi.length; i += BLOCCO_VERDI) {
          const blocco = verdi.slice(i, i + BLOCCO_VERDI);
          const eventi = blocco.map(x => ({ chiaveRiga: x.chiave, idEvento: idPer(`verdi|${x.chiave}`) }));
          let parte;
          try {
            parte = await chiama('valida-verdi', { chiave, eventi });
          } catch (err) { blocco.forEach(x => risposto(`verdi|${x.chiave}`, err)); throw err; }
          blocco.forEach(x => risposto(`verdi|${x.chiave}`));
          r.scritte += parte.scritte || 0;
        }
        esito(`${plurale(r.scritte, 'riga che torna segnata', 'righe che tornano segnate')} «Va bene».`);
      } catch (err) {
        esito(fraseDi(err), true);
      }
      invalidaConta();
      carica();
    });
    const apri = corpo.querySelector('#sal-apri-gira');
    if (apri) apri.addEventListener('click', () => apriGira());
    // La scelta per il Sospeso: una sola richiesta aperta; i pulsanti si spengono al tocco.
    corpo.querySelectorAll('.sal-decidi').forEach(b => b.addEventListener('click', async () => {
      const blocco = corpo.querySelector('#sal-sospeso');
      if (blocco.dataset.invio) return;
      blocco.dataset.invio = '1';
      const nota = (corpo.querySelector('#sal-nota-decisione') || {}).value || '';
      blocco.querySelectorAll('button, textarea').forEach(x => { x.disabled = true; });
      b.setAttribute('aria-busy', 'true');
      try {
        const r = await chiama('decidi', { chiave, scelta: Number(b.dataset.scelta), nota: nota.trim() });
        esito(r.gia ? 'C\'era già una decisione inviata per questo conteggio: la applica il prossimo giro.' : 'Decisione inviata: la applica il prossimo giro.');
      } catch (err) {
        esito(fraseDi(err), true);
      }
      invalidaConta();
      carica();
    }));
    const bozza = corpo.querySelector('#sal-prepara-bozza');
    if (bozza) bozza.addEventListener('click', async () => {
      if (bozza.disabled) return;
      bozza.disabled = true;
      try {
        const r = await chiama('bozza', { chiave });
        esito(r.gia ? 'La bozza era già stata chiesta.' : 'Bozza chiesta: arriva al prossimo giro.');
      } catch (err) {
        esito(fraseDi(err), true);
      }
      invalidaConta();
      carica();
    });
  };

  // «Gira a…» (§3.4): le persone col SAL acceso, una o più; nota facoltativa.
  const apriGira = async () => {
    const posto = corpo.querySelector('#sal-gira');
    posto.innerHTML = '<p class="sal-attesa">Sto leggendo le persone…</p>';
    let persone;
    try {
      persone = (await chiama('persone')).persone;
    } catch (err) {
      posto.innerHTML = avvisoErrore(err, false);
      return;
    }
    const gia = new Set(dati.girati.map(g => g.idPersona));
    const libere = persone.filter(p => !gia.has(p.id));
    if (libere.length === 0) {
      posto.innerHTML = '<p class="sal-sec">Nessun\'altra persona ha il SAL acceso.</p>';
      return;
    }
    posto.innerHTML = `<fieldset style="border:0;padding:0;margin:12px 0 0"><legend class="sal-sec">A chi lo giri</legend>
      <div class="sal-gira-persone">${libere.map(p => `<label><input type="checkbox" value="${e(p.id)}" data-firma="${e(p.firma)}"> ${e(p.firma)}</label>`).join('')}</div></fieldset>
      <label class="sal-sec" for="sal-nota-gira">Nota (facoltativa)</label><textarea class="sal-nota" id="sal-nota-gira" maxlength="500"></textarea>
      <div class="sal-comandi"><button type="button" class="btn btn-primario" id="sal-gira-conferma">Gira</button><button type="button" class="btn btn-secondario" id="sal-gira-annulla">Annulla</button></div>`;
    posto.querySelector('#sal-gira-annulla').addEventListener('click', () => disegna());
    posto.querySelector('#sal-gira-conferma').addEventListener('click', async () => {
      const scelte = [...posto.querySelectorAll('input:checked')];
      if (scelte.length === 0) return;
      const nota = posto.querySelector('#sal-nota-gira').value.trim();
      posto.querySelectorAll('button, input, textarea').forEach(x => { x.disabled = true; });
      const fatti = []; const errori = [];
      for (const s of scelte) {
        try {
          const tentativo = `gira|${chiave}|${s.value}`;
          try {
            await chiama('gira', { chiave, persona: s.value, nota, idEvento: idPer(tentativo) });
            risposto(tentativo);
          } catch (err) { risposto(tentativo, err); throw err; }
          fatti.push(s.dataset.firma);
        } catch (err) {
          errori.push(`${s.dataset.firma}: ${fraseDi(err)}`);
        }
      }
      if (errori.length) esito([fatti.length ? `Girato a ${fatti.join(', ')}.` : '', ...errori].filter(Boolean).join(' '), true);
      else esito(`Girato a ${fatti.join(', ')}.`);
      invalidaConta();
      carica();
    });
  };

  carica();
}

// --- Il numero sulla barra (§3.2) ---------------------------------------------------------
// Dalla 0.65.1 (punto 7) il numero «per te» di perTe (stati.js), lo stesso
// della Home e di «Da fare per te»: si legge l'elenco (la stessa lettura della
// Home), non più `conta`. Una lettura al minuto al più: la barra chiede a ogni
// cambio di pagina.
let conta = { quando: 0, numero: 0 };
const CONTA_MS = 60 * 1000;
const idPersona = () => { const p = personaDelDispositivo(); return p ? p.id : ''; };
function ricordaConta(d) {
  conta = { quando: Date.now(), numero: perTe(d, idPersona()).totale };
}
function invalidaConta() {
  conta = { quando: 0, numero: conta.numero };
  elencoHome = { quando: 0, promessa: null };
  window.dispatchEvent(new CustomEvent('llitalia:elenco'));
}

// --- In Home da PC (consegna §11) ---------------------------------------------------
// «Tocca a te»: per chi lavora i conteggi girati a lui e non ancora validati;
// per chi supervisiona i conteggi «da guardare» (§3.2) e quelli girati a sé.
// «Hai girato tu»: per chi supervisiona, i conteggi che ha girato e che non
// sono ancora validati, con chi li ha. Una lettura dell'elenco per le due zone:
// la stessa funzione e gli stessi permessi del modulo. Al telefono niente.
let elencoHome = { quando: 0, promessa: null };
function elencoPerHome() {
  if (!elencoHome.promessa || Date.now() - elencoHome.quando > 5000) {
    elencoHome = { quando: Date.now(), promessa: chiama('elenco') };
  }
  return elencoHome.promessa;
}
const perAttesa = (a, b) => String(a.data || '').localeCompare(String(b.data || ''));
const sottoConteggio = (c, coda) => [cantiere(c.commessa), c.numero ? `SAL n. ${c.numero}` : '', coda].filter(Boolean).join(' · ');

// Dalla 0.65.1 (punto 7) «SAL che toccano a te» sono quelli di perTe, gli
// stessi di «Da fare per te» e del numero del menu: conteggi da verificare o da
// approvare, fermi in attesa di una decisione, bozze pronte.
export function righeHomeSal(dati, persona) {
  const conteggi = (dati && dati.conteggi) || [];
  const aperto = c => STATI_LAVORABILI.includes(c.stato) && ['verifica', 'da-approvare'].includes(statoApp(c));
  const id = persona ? persona.id : '';
  const firma = persona ? persona.firma : '';
  const p = perTe(dati, id);
  const tocca = [...p.aperti, ...p.sospesi, ...p.bozze].map(c => {
    const girati = c.girati || [];
    const g = girati.find(x => x.idPersona === id) || girati[0] || {};
    const da = c.giratoDa || g.giratoDa;
    const coda = da && g.idPersona === id ? `girato da ${da}`
      : p.bozze.includes(c) ? 'bozza pronta da emettere' : (statoInParole(c).testo || '').toLowerCase();
    return { c, data: g.giratoIl || c.giratoIl || c.arrivato, sotto: sottoConteggio(c, coda) };
  });
  const girate = [];
  for (const c of conteggi) {
    const girati = c.girati || [];
    if (dati.supervisiona && firma && aperto(c)) {
      const miei = girati.filter(g => g.giratoDa === firma && g.idPersona !== id);
      if (miei.length) {
        const primo = [...miei].sort((a, b) => String(a.giratoIl).localeCompare(String(b.giratoIl)))[0];
        girate.push({ c, data: primo.giratoIl, sotto: sottoConteggio(c, `girato a ${miei.map(g => g.persona).join(', ')}`) });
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
      <div class="rie-testa"><h2>Serve una tua verifica · <span class="rie-conta">${n}</span></h2></div>
      <ul class="rie-elenco"><li><a class="rie-riga rie-normale" href="${ROTTA}/sospese" data-attesa="normale">
        <span class="rie-corpo"><span class="rie-titolo">${n === 1 ? '1 riga del registro da verificare' : `${n} righe del registro da verificare`}</span>
          ${typeof dati.sospeseFornitori === 'number' && dati.sospeseFornitori > 0 ? `<span class="rie-sotto tenue">di ${dati.sospeseFornitori === 1 ? '1 fornitore' : `${dati.sospeseFornitori} fornitori`}</span>` : ''}</span>
        <span class="rie-freccia" aria-hidden="true">›</span></a></li></ul>
    </section>`;
}

async function inCima(el, { pc = false, zona = 'tocca' } = {}) {
  if (!pc || !visibile()) { el.innerHTML = ''; return false; }
  let dati;
  try {
    dati = await elencoPerHome();
  } catch {
    // Senza rete la Home non dice niente del SAL: lo dice il modulo, aprendolo.
    el.innerHTML = '';
    return true;
  }
  if (!el.isConnected) return true;
  const { tocca, girate } = righeHomeSal(dati, personaDelDispositivo());
  const riga = r => ({ href: hrefScheda(r.c.chiave), titolo: fornitore(r.c), sotto: r.sotto, giorni: giorniDa(r.data) });
  if (zona === 'tocca') {
    el.innerHTML = riquadroRiepilogo({
      id: 'sal-tocca',
      // «SAL che toccano a te» (schizzo della Home allargata, Designer 10/12/2026).
      titolo: 'SAL che toccano a te',
      tutte: dati.supervisiona ? `${ROTTA}?stato=verifica` : ROTTA,
      righe: tocca.map(riga),
      tutteTesto: 'Vedi tutti',
    }) + riquadroSospese(dati);
  } else if (zona === 'girato') {
    el.innerHTML = riquadroRiepilogo({
      id: 'sal-girati',
      titolo: 'Conteggi del SAL che hai girato',
      tutte: ROTTA,
      righe: girate.map(riga),
      tutteTesto: 'Vedi tutti',
    });
  } else {
    el.innerHTML = '';
  }
  return true;
}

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
    if (Date.now() - conta.quando > CONTA_MS) ricordaConta(await elencoPerHome());
    return { numero: conta.numero };
  },
  registra(registraRotta) {
    registraRotta(ROTTA, vista);
  },
};
