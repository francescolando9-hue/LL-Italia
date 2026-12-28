// Righe sospese e SAL emessi nel modulo SAL (dalla 0.63.1, consegna 0.63.1
// §2–5). Francesco, 09/12/2026: «validare le righe che sono in sospeso, vedere
// quali SAL sono stati emessi ultimamente».
//
// Pagine:
//   #/sal/sospese                 le righe sospese aperte per fornitore;
//                                 `?chiuse=1` anche le chiuse, `?conteggio=…`
//                                 solo quelle di un conteggio
//   #/sal/sospesa?id=…            la scheda di una riga sospesa, tutto per intero
//   #/sal/emessi                  i SAL emessi dal più recente; `?fornitore=…`
//                                 e `?cantiere=…`
//   #/sal/emesso?id=…             la scheda di un SAL emesso
//
// Si leggono e basta: le scrive il giro. Chi vede cosa lo decide il server
// (funzioni/src/sal.js, azioni `sospese` ed `emessi`). Importi riservati come
// nei conteggi: le risposte vivono solo nella vista, niente copie.
//
// Regole della parte B (consegna, «Come si lavora la parte B»): l'Indietro lo
// disegna la shell per ogni pagina sotto #/sal/…; l'indirizzo dice dove si è
// (filtri compresi), quindi ricaricando si resta lì; la riga intera si tocca;
// l'azione principale è un pulsante pieno; da una scheda si va con un tocco al
// conteggio collegato. Testi del Designer del 10/12/2026 00:00 (niente nomi di
// file né percorsi a video).
import { CANTIERI, etichettaCantiere } from '../../core/cantieri.js';
import { scappaHtml } from '../../core/impostazioni.js';
import { daPc } from '../../core/schermo.js';
import { naviga } from '../../core/router.js';
import { chiama, fraseDi, DA_RIPROVARE } from './servizio.js';
import {
  bloccoInvio, comandoRiga, daInviare, statoInvio, TESTI_INVIO,
} from './invio.js';
import { importoRiga } from './importi.js';
import { percorso } from './passi.js';

const ROTTA = '#/sal';
const e = scappaHtml;

// --- Testi (Designer, 10/12/2026 00:00) ------------------------------------------------
export const TESTI = {
  // «Righe sospese» diventa «Serve una tua verifica» (Francesco, 10/12/2026):
  // le righe gialle e rosse dei conteggi non ancora decise, più le righe aperte
  // del registro, con la fonte accanto. «Sospeso» non compare più a schermo.
  // Dalla 0.65.1 (seconda parte): «Da fare» e «Storico»; nello Storico
  // «Conteggi», «Emessi» e «Righe del registro».
  schede: {
    dafare: 'Da fare', storico: 'Storico', conteggi: 'Conteggi', emessi: 'Emessi', sospese: 'Righe del registro',
  },
  sospeseVuote: 'Niente da verificare.',
  sospeseVuoteTutte: 'Niente da verificare, nemmeno fra le righe chiuse del registro.',
  sospeseVuoteConteggio: 'Niente da verificare per questo conteggio.',
  fonteConteggio: 'Dal conteggio',
  fonteRegistro: 'Dal registro',
  // «Da verificare» ovunque (Francesco, 10/12/2026 alle 19:2x).
  esitoRiga: { Giallo: 'da verificare', Rosso: 'non torna' },
  daVerificareNonLette: 'Le righe dei conteggi non si sono lette: qui c\'è solo il registro.',
  emessiVuoti: 'Nessun SAL emesso.',
  // Dalla 0.65.0 (Francesco: «Sì: Pronti da inviare / Emessi»): «emesso» vuol
  // dire mandato al fornitore.
  // Dalla 0.65.1 (seconda parte) «Da inviare» ovunque.
  prontiDaInviare: 'Da inviare',
  emessiInviati: 'Emessi',
  emessiVuotiFiltri: 'Nessun SAL emesso con questi filtri.',
  mostraChiuse: 'Mostra anche le chiuse del registro',
  nonTrovata: 'Questa riga del registro non c\'è più nell\'elenco. Torna a «Serve una tua verifica».',
  nonTrovato: 'Questo SAL emesso non c\'è più nell\'elenco. Torna ai SAL emessi.',
  apriConteggio: 'Apri il conteggio',
  tuttiIConteggi: 'Tutti i conteggi',
  senzaCantiere: 'Cantiere non indicato',
  senzaConteggio: 'conteggio non indicato',
  pdf: 'PDF del SAL',
  copiaPercorso: 'Copia il percorso',
  apriExcel: 'Apri in Excel',
  percorsoCopiato: 'Percorso copiato: incollalo in Esplora file.',
  percorsoNonCopiato: 'Percorso non copiato: riprova.',
  // Dalla 0.65.1: il PDF mandato al fornitore, dentro l'app.
  apriPdf: 'Apri il PDF',
  aproPdf: 'Apro il PDF…',
  // lo sportello dei file (solo per chi è abilitato dal server).
  apriDalServer: 'Apri dal server',
  aproDalServer: 'Apro dal server…',
  pdfInviato: 'Il PDF come è partito al fornitore.',
  // Dalla 0.65.1 (seconda parte): la colonna del PDF, da PC.
  pdfDelSal: 'PDF del SAL',
  paginaNuova: 'Apri in una pagina nuova',
  chiudiPdf: 'Chiudi il PDF',
};

// --- Piccoli aiuti ------------------------------------------------------------------
const EURO = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const ok = n => typeof n === 'number' && Number.isFinite(n);
const euro = n => (ok(n) ? EURO.format(n) : '—');
const GIORNO = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric' });
const dataIt = iso => (Number.isFinite(Date.parse(iso)) ? GIORNO.format(new Date(iso)) : '');
const plurale = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;
export const cantiere = c => (c ? etichettaCantiere(c) || c : TESTI.senzaCantiere);
const fornitore = x => x.fornitore || 'Fornitore non indicato';
const primaRiga = t => String(t || '').split(/\r?\n/).map(x => x.trim()).find(Boolean) || '';
const periodo = x => (x.periodoDa || x.periodoA ? `${dataIt(x.periodoDa) || '…'} – ${dataIt(x.periodoA) || '…'}` : '');
const ordineCantiere = (a, b) => {
  const ia = CANTIERI.findIndex(x => x.codice === a); const ib = CANTIERI.findIndex(x => x.codice === b);
  return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || String(a).localeCompare(String(b), 'it');
};
export const hrefScheda = chiave => `${ROTTA}/scheda?chiave=${encodeURIComponent(chiave)}`;
export const hrefSospesa = id => `${ROTTA}/sospesa?id=${encodeURIComponent(id)}`;
export const hrefEmesso = id => `${ROTTA}/emesso?id=${encodeURIComponent(id)}`;
export const hrefSospeseDi = chiave => `${ROTTA}/sospese?conteggio=${encodeURIComponent(chiave)}&chiuse=1`;
export const etichettaSal = x => [ok(x.numero) ? `SAL n. ${x.numero}` : 'SAL', x.serie].filter(Boolean).join(' · ');

// «conteggio del 09/12/2026» dal nome del file (le prime 12 cifre sono
// AAAAMMGGHHMM); con `conOra` anche «alle 19:48». Senza data, «conteggio».
export function nomeConteggio(file, conOra = false) {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(String(file || '').replace(/^.*[\\/]/, ''));
  if (!m) return file ? 'conteggio' : '';
  return `conteggio del ${m[3]}/${m[2]}/${m[1]}${conOra ? ` alle ${m[4]}:${m[5]}` : ''}`;
}
// L'ora serve solo se lo stesso fornitore ha due conteggi nello stesso giorno.
function conOraPer(righe) {
  const conta = new Map();
  const chiave = r => `${r.fornitore}|${nomeConteggio(r.conteggio)}`;
  for (const r of righe) if (r.conteggio) conta.set(chiave(r), (conta.get(chiave(r)) || 0) + 1);
  return r => (conta.get(chiave(r)) || 0) > 1;
}

function avvisoErrore(err, riprova) {
  const giallo = DA_RIPROVARE.includes(err.caso);
  const frase = fraseDi(err);
  const ancheRiprova = riprova && !/avvisa Francesco|chiedi a Francesco/i.test(frase);
  return `<div class="avviso ${giallo ? 'avviso-attenzione' : 'avviso-errore'} sal-avviso" role="alert" data-caso="${e(err.caso || 'inatteso')}">
    <span>${e(frase)}</span>${ancheRiprova ? '<button type="button" class="btn btn-secondario btn-piccolo sal-riprova">Riprova</button>' : ''}</div>`;
}

// Legge con `azione` e `parametri`, disegna con `disegna(dati)`; in errore
// l'avviso con «Riprova».
function leggiEDisegna(corpo, azione, ancora, disegna, parametri = {}) {
  const carica = async () => {
    corpo.innerHTML = '<p class="sal-attesa">Sto leggendo…</p>';
    try {
      const dati = await chiama(azione, parametri);
      if (!ancora()) return;
      disegna(dati);
    } catch (err) {
      if (!ancora()) return;
      corpo.innerHTML = avvisoErrore(err, true);
      const r = corpo.querySelector('.sal-riprova');
      if (r) r.addEventListener('click', carica);
    }
  };
  carica();
}

// «Copia il percorso» senza il percorso a video; l'esito accanto al pulsante.
// «Apri in Excel» (dalla 0.63.1, solo da PC): l'originale sul server, in
// modifica, con `ms-excel:ofe|u|file://server/condivisione/…`. Solo per i
// percorsi sotto l'unità L: o sotto la condivisione dell'impostazione, solo per
// .xls, .xlsx e .xlsm; niente «..». Altrimenti nessun tasto (resta «Copia»).
export function linkExcel(percorso, cfg) {
  if (!cfg || !cfg.condivisione || typeof percorso !== 'string') return '';
  const p = percorso.trim().replace(/\//g, '\\');
  if (!/\.(xls|xlsx|xlsm)$/i.test(p)) return '';
  const unita = `${String(cfg.unita || 'L:').toLowerCase()}\\`;
  const radice = `${cfg.condivisione.toLowerCase()}\\`;
  let resto = '';
  if (p.toLowerCase().startsWith(unita)) resto = p.slice(unita.length);
  else if (p.toLowerCase().startsWith(radice)) resto = p.slice(radice.length);
  else return '';
  const parti = resto.split('\\').filter(Boolean);
  if (parti.length === 0 || parti.some(x => x === '.' || x === '..')) return '';
  const server = cfg.condivisione.replace(/^\\\\/, '').split('\\').map(encodeURIComponent).join('/');
  return `ms-excel:ofe|u|file://${server}/${parti.map(encodeURIComponent).join('/')}`;
}

// «Apri in Excel» è pieno solo dove aprire è l'azione principale (la bozza
// pronta); altrove è secondario come «Copia il percorso» (Designer, 10/12).
export function bloccoPercorso(titolo, valore, id, excel = '', pieno = false) {
  if (!valore) return '';
  return `<div class="gruppo-pulsanti sal-file" data-percorso="${e(id)}">${titolo ? `<span class="sal-sec">${e(titolo)}</span>` : ''}
    ${excel ? `<a class="btn ${pieno ? 'btn-primario' : 'btn-secondario'} btn-piccolo sal-apri-excel" href="${e(excel)}">${e(TESTI.apriExcel)}</a>` : ''}
    <button type="button" class="btn btn-secondario btn-piccolo sal-copia-percorso" data-testo="${e(valore)}">${e(TESTI.copiaPercorso)}</button>
    <span class="sal-sec sal-copia-esito" role="status"></span></div>`;
}
// Il percorso intero a schermo, testo vero da selezionare, che va a capo sulle
// barre (`<wbr>` dopo ogni barra; il testo copiato non cambia). Dalla 0.65.1.
export const percorsoIntero = p => `<span class="sal-percorso" data-percorso-intero>${e(p).replace(/([\\/])/g, '$1<wbr>')}</span>`;
// «Copia il percorso», secondario (da PC: al telefono non c'è).
export const bottoneCopia = p => `<button type="button" class="btn btn-secondario btn-piccolo sal-copia-percorso" data-testo="${e(p)}">${e(TESTI.copiaPercorso)}</button>`;
export function collegaCopia(radice) {
  radice.querySelectorAll('.sal-copia-percorso').forEach(b => b.addEventListener('click', async () => {
    const esito = b.parentElement.querySelector('.sal-copia-esito');
    try {
      await navigator.clipboard.writeText(b.dataset.testo);
      esito.textContent = TESTI.percorsoCopiato;
    } catch {
      esito.textContent = TESTI.percorsoNonCopiato;
    }
  }));
}

// --- «Apri il PDF» (dalla 0.65.1) -------------------------------------------------------
// Decisione di Francesco: «Subito i PDF, poi copie»; chi apre: «Chi vede il SAL
// nell'app», nessun permesso SharePoint alle persone. Il PDF mandato al
// fornitore arriva dalla funzione (azione `pdf-inviato`, con la firma del
// dispositivo), che lo legge dalla raccolta della posta inviata; qui vive solo
// in un indirizzo `blob:` in una pagina nuova, da PC e al telefono (come la
// fattura al telefono e «Apri in una pagina nuova» da PC), e si libera dopo un
// minuto. Niente cache: la richiesta è una POST `no-store` e il service worker
// non tocca `/api/sal`. Il pulsante c'è solo se la funzione dice `pdfInviato`.
// `titolo`: il titolo della colonna del PDF, da PC («SAL n. 3 · Fornitore»).
export function bottoneApriPdf(id, titolo = '') {
  return `<button type="button" class="btn btn-secondario btn-piccolo sal-apri-pdf" data-sal="${e(id)}"${titolo ? ` data-titolo="${e(titolo)}"` : ''}>${e(TESTI.apriPdf)}</button>`;
}
// Dalla 0.65.1 (seconda parte; Designer, DESIGN.md «percorso unico, dalla
// 0.65.1»): da PC il PDF si apre ACCANTO alla scheda, nella colonna di
// destra, come la copia leggibile nello Stato fatture (stesso schema: una
// cornice con l'indirizzo `blob:` e il lettore pulito, «Apri in una pagina
// nuova» per il lettore intero, l'indirizzo revocato quando si chiude o si
// cambia). Al telefono si apre in una pagina nuova, come prima.
// Il lettore senza barra e senza miniature (come PDF_PULITO in
// modules/stato-fatture/validazione.js).
const PDF_PULITO = '#toolbar=0&navpanes=0&view=FitH';
export function colonnaPdf() {
  return `<section class="sal-scheda sal-pdf-colonna" id="sal-pdf-colonna" hidden aria-labelledby="sal-pdf-di">
    <div class="sal-pdf-testa"><h3 class="sal-blocco-titolo" id="sal-pdf-di">${e(TESTI.pdfDelSal)}</h3>
      <div class="gruppo-pulsanti sal-pdf-comandi"><button type="button" class="btn btn-secondario btn-piccolo" id="sal-pdf-nuova">${e(TESTI.paginaNuova)}</button>
        <button type="button" class="btn btn-secondario btn-piccolo" id="sal-pdf-chiudi">${e(TESTI.chiudiPdf)}</button></div></div>
    <p class="sal-sec sal-pad-orizzontale">${e(TESTI.pdfInviato)}</p>
    <iframe class="sal-pdf-cornice" id="sal-pdf-cornice" title="${e(TESTI.pdfInviato)}"></iframe></section>`;
}
let urlColonna = '';
function mostraNellaColonna(colonna, blob, titolo) {
  if (urlColonna) URL.revokeObjectURL(urlColonna);
  urlColonna = URL.createObjectURL(blob);
  colonna.hidden = false;
  colonna.querySelector('#sal-pdf-di').textContent = titolo || TESTI.pdfDelSal;
  colonna.querySelector('#sal-pdf-cornice').src = urlColonna + PDF_PULITO;
  const nuova = colonna.querySelector('#sal-pdf-nuova');
  nuova.onclick = () => { if (urlColonna) window.open(urlColonna, '_blank'); };
  colonna.querySelector('#sal-pdf-chiudi').onclick = () => {
    colonna.hidden = true;
    colonna.querySelector('#sal-pdf-cornice').removeAttribute('src');
    if (urlColonna) URL.revokeObjectURL(urlColonna);
    urlColonna = '';
    document.body.classList.remove('sal-pdf-aperto');
  };
  document.body.classList.add('sal-pdf-aperto');
  colonna.scrollIntoView({ block: 'nearest' });
}
// La finestra si apre al tocco (prima di ogni attesa, se no il browser la
// blocca); l'indirizzo arriva quando il PDF è letto. Da PC, con la colonna
// nella pagina, il PDF va lì.
export async function apriPdfInviato(id, { titolo = '' } = {}) {
  const colonna = daPc() ? document.getElementById('sal-pdf-colonna') : null;
  if (colonna) {
    const blob = await chiama('pdf-inviato', { id }, { binario: true });
    if (colonna.isConnected) mostraNellaColonna(colonna, blob, titolo);
    return;
  }
  const finestra = window.open('', '_blank');
  try {
    const blob = await chiama('pdf-inviato', { id }, { binario: true });
    const url = URL.createObjectURL(blob);
    if (finestra) finestra.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) {
    if (finestra) finestra.close();
    throw err;
  }
}
// L'esito (attesa o errore) nello `.sal-pdf-esito` accanto al pulsante.
export function collegaApriPdf(radice) {
  radice.querySelectorAll('.sal-apri-pdf').forEach(b => b.addEventListener('click', async () => {
    if (b.getAttribute('aria-busy') === 'true') return; // un secondo tocco non apre due pagine
    const esito = b.parentElement.querySelector('.sal-pdf-esito');
    b.setAttribute('aria-busy', 'true');
    if (esito) { esito.textContent = TESTI.aproPdf; delete esito.dataset.caso; }
    try {
      await apriPdfInviato(b.dataset.sal, { titolo: b.dataset.titolo || '' });
      if (esito) esito.textContent = '';
    } catch (err) {
      if (esito) {
        esito.textContent = fraseDi(err);
        esito.dataset.caso = (err && err.caso) || 'inatteso';
      }
    } finally {
      b.removeAttribute('aria-busy');
    }
  }));
}

// --- Lo sportello dei file --------------------------------------------------------
// «Apri dal server»: il telefono manda solo il tipo e la chiave del conteggio,
// mai un percorso; il server controlla chi sei e chiede il file al PC. Il
// pulsante c'è solo se la risposta di `scheda`/`emessi` porta `sportello` col
// tipo (cioè solo per chi è abilitato e a sportello acceso).
export function bottoneApriServer(tipo, chiave) {
  return `<button type="button" class="btn btn-secondario btn-piccolo sal-apri-server" data-tipo="${e(tipo)}" data-chiave="${e(chiave)}">${e(TESTI.apriDalServer)}</button>`;
}
const NOMI_DOCUMENTO = { bozza: 'BozzaSal', conteggio: 'ConteggioSal', pdf: 'PdfSal' };
export async function apriDalServer(tipo, chiave) {
  const colonna = daPc() ? document.getElementById('sal-pdf-colonna') : null;
  // Come `apriPdfInviato`: la finestra si apre al tocco, prima dell'attesa, se no il
  // browser del telefono la blocca. Solo per il PDF: la bozza si scarica, e il conteggio
  // può essere l'uno o l'altro (se è un PDF si apre nella pagina stessa).
  const finestra = !colonna && tipo === 'pdf' ? window.open('', '_blank') : null;
  let blob;
  try {
    blob = await chiama('documento', { tipo, chiave }, { binario: true });
  } catch (err) {
    if (finestra) finestra.close();
    throw err;
  }
  if (blob.type === 'application/pdf') {
    if (colonna) { if (colonna.isConnected) mostraNellaColonna(colonna, blob, TESTI.pdfDelSal); return; }
    const url = URL.createObjectURL(blob);
    if (finestra) finestra.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }
  if (finestra) finestra.close();
  // Excel: si scarica sul dispositivo (resta nella cartella dei download).
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${NOMI_DOCUMENTO[tipo] || 'Documento'}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export function collegaApriServer(radice) {
  radice.querySelectorAll('.sal-apri-server').forEach(b => b.addEventListener('click', async () => {
    if (b.getAttribute('aria-busy') === 'true') return;
    const esito = b.parentElement.querySelector('.sal-pdf-esito');
    b.setAttribute('aria-busy', 'true');
    if (esito) { esito.textContent = TESTI.aproDalServer; delete esito.dataset.caso; }
    try {
      await apriDalServer(b.dataset.tipo, b.dataset.chiave);
      if (esito) esito.textContent = '';
    } catch (err) {
      if (esito) {
        esito.textContent = fraseDi(err);
        esito.dataset.caso = (err && err.caso) || 'inatteso';
      }
    } finally {
      b.removeAttribute('aria-busy');
    }
  }));
}

// Dalla 0.65.1 (seconda parte, schizzo del Designer dell'11/12/2026) due
// linguette nel selettore a segmenti comune (C15): «Da fare» (#/sal, il
// percorso) e «Storico» (sola lettura). Nello Storico tre parti: i conteggi
// coi nomi degli stati («Nuovo, Serve una tua verifica, Da approvare,
// Approvato», nei filtri), i SAL emessi e le righe del registro.
// `attiva`: 'dafare' | 'conteggi' | 'emessi' | 'sospese'.
export function schedeSal(attiva) {
  const storico = attiva !== 'dafare';
  const voci = [['dafare', ROTTA], ['storico', `${ROTTA}/storico`]];
  const sotto = [['conteggi', `${ROTTA}/storico`], ['emessi', `${ROTTA}/emessi`], ['sospese', `${ROTTA}/sospese`]];
  // Il titolo «SAL» lo scrive la shell: qui solo le linguette.
  return `<nav class="segmenti sal-schede" aria-label="Parti del SAL">${voci.map(([id, href]) => `<a href="${href}" data-scheda="${id}"${(id === 'storico') === storico ? ' aria-current="page"' : ''}>${e(TESTI.schede[id])}</a>`).join('')}</nav>
    ${storico ? `<nav class="segmenti sal-sotto-schede" aria-label="Parti dello Storico">${sotto.map(([id, href]) => `<a href="${href}" data-scheda="${id}"${id === attiva ? ' aria-current="page"' : ''}>${e(TESTI.schede[id])}</a>`).join('')}</nav>` : ''}`;
}

const testo = (titolo, valore, id) => (valore ? `<section class="sal-blocco" data-campo="${id}"><h3 class="sal-blocco-titolo">${e(titolo)}</h3><div class="sal-resoconto">${e(valore)}</div></section>` : '');
const sostituisci = indirizzo => history.replaceState(history.state, '', indirizzo);

// --- Righe sospese (§2) ---------------------------------------------------------------
// Dove sta una riga: «SNZ2.2 - Settimo Torinese · conteggio del 09/12/2026»;
// senza cantiere né conteggio «Cantiere non indicato · conteggio non indicato».
function doveSospesa(r, conOra) {
  const nome = nomeConteggio(r.conteggio, conOra);
  return [cantiere(r.commessa), nome || (r.commessa ? '' : TESTI.senzaConteggio)].filter(Boolean).join(' · ');
}

export function vistaSospese(el, ancora, parametri) {
  const pc = daPc();
  const filtro = {
    chiuse: parametri.get('chiuse') === '1',
    conteggio: parametri.get('conteggio') || '',
  };
  const indirizzo = () => {
    const q = new URLSearchParams();
    if (filtro.conteggio) q.set('conteggio', filtro.conteggio);
    if (filtro.chiuse) q.set('chiuse', '1');
    return `${ROTTA}/sospese${q.toString() ? `?${q}` : ''}`;
  };
  el.innerHTML = `<div class="sal-largo">${schedeSal('sospese')}<div id="sal-corpo" aria-live="polite"></div></div>`;
  const corpo = el.querySelector('#sal-corpo');
  leggiEDisegna(corpo, 'sospese', ancora, dati => {
    const tutte = dati.righe.filter(r => !filtro.conteggio || r.chiaveConteggio === filtro.conteggio);
    const righe = tutte.filter(r => filtro.chiuse || r.aperta);
    // Le righe gialle e rosse dei conteggi, non ancora decise (0.65.0).
    const daConteggio = (dati.daVerificare || []).filter(r => !filtro.conteggio || r.chiaveConteggio === filtro.conteggio);
    const conOra = conOraPer(righe);
    const gruppi = new Map();
    const metti = (k, voce) => { if (!gruppi.has(k)) gruppi.set(k, []); gruppi.get(k).push(voce); };
    for (const r of daConteggio) metti(fornitore(r), voceDaConteggio(r, pc));
    for (const r of righe) metti(fornitore(r), voceSospesa(r, pc, conOra(r)));
    const ordinati = [...gruppi].sort((a, b) => a[0].localeCompare(b[0], 'it'));
    let vuoto = filtro.chiuse ? TESTI.sospeseVuoteTutte : TESTI.sospeseVuote;
    if (filtro.conteggio) vuoto = TESTI.sospeseVuoteConteggio;
    const aperte = tutte.filter(r => r.aperta).length;
    corpo.innerHTML = `
      <div class="sal-testa">
        <label class="sal-interruttore"><input type="checkbox" id="sal-mostra-chiuse"${filtro.chiuse ? ' checked' : ''}> <span>${e(TESTI.mostraChiuse)}</span></label>
        ${filtro.conteggio ? `<a class="btn btn-secondario btn-piccolo" href="${ROTTA}/sospese${filtro.chiuse ? '?chiuse=1' : ''}" id="sal-togli-conteggio">${e(TESTI.tuttiIConteggi)}</a>
          <a class="btn btn-secondario btn-piccolo" href="${hrefScheda(filtro.conteggio)}" id="sal-al-conteggio">${e(TESTI.apriConteggio)}</a>` : ''}
      </div>
      ${dati.daVerificare === null ? `<div class="avviso avviso-attenzione" id="sal-da-verificare-guasto" role="status">${e(TESTI.daVerificareNonLette)}</div>` : ''}
      ${righe.length + daConteggio.length === 0 ? `<section class="sal-scheda"><p class="sal-pad sal-sec" id="sal-vuoto">${e(vuoto)}</p></section>`
    : ordinati.map(([nome, rr]) => `<section class="sal-scheda sal-gruppo" data-fornitore="${e(nome)}">
        <h2 class="sal-gruppo-titolo">${e(nome)} <span class="sal-sec">${plurale(rr.length, 'riga', 'righe')}</span></h2>
        <div class="sal-righe">${rr.join('')}</div></section>`).join('')}
      <p class="sal-sec sal-piede-libero" id="sal-sospese-piede">${plurale(daConteggio.length, 'riga', 'righe')} dai conteggi · ${plurale(aperte, 'aperta', 'aperte')} nel registro${filtro.chiuse ? ` · ${plurale(tutte.length - aperte, 'chiusa', 'chiuse')}` : ''}${dati.troncato ? ' · Sono le più recenti: le altre non si mostrano.' : ''}</p>`;
    // Le chiuse le legge il server solo a richiesta: si rilegge la pagina.
    corpo.querySelector('#sal-mostra-chiuse').addEventListener('change', ev => {
      filtro.chiuse = ev.target.checked;
      sostituisci(indirizzo());
      vistaSospese(el, ancora, new URLSearchParams(indirizzo().split('?')[1] || ''));
    });
  }, { chiuse: filtro.chiuse });
}

// Una riga gialla o rossa di un conteggio, non ancora decisa: porta alla
// scheda del conteggio, sulla riga (0.65.0).
function voceDaConteggio(r, pc) {
  const colore = r.esito === 'Rosso' ? 'rosso' : 'giallo';
  // L'importo che si paga, come nella scheda (0.65.1, punto 4): prima era il dichiarato.
  const importo = importoRiga({ importoRicalcolato: r.importoRicalcolato, importoDichiarato: r.importo });
  const dove = [cantiere(r.commessa), ok(r.numero) ? `SAL n. ${r.numero}` : '', `riga ${r.n}`].filter(Boolean).join(' · ');
  return `<a class="sal-voce sal-voce-sospesa" href="${hrefScheda(r.chiaveConteggio)}&riga=${encodeURIComponent(r.n)}" data-fonte="conteggio" data-riga-conteggio="${e(r.chiave)}">
    <span class="sal-corpo-voce">
      <span class="sal-riga-sospesa-testa"><span class="sal-tit">${e(dove)}</span>
        <span class="sal-pillola sal-c-neutro" data-fonte-pillola>${e(TESTI.fonteConteggio)}</span>
        <span class="sal-pillola sal-c-${colore}">${e(TESTI.esitoRiga[r.esito] || r.esito)}</span></span>
      ${r.voce ? `<span class="sal-motivo-breve">${e(primaRiga(r.voce))}</span>` : ''}
      ${r.motivo ? `<span class="sal-sec" data-motivo>${e(primaRiga(r.motivo))}</span>` : ''}
      ${!pc && ok(importo) ? `<span class="sal-sec">${e(euro(importo))}</span>` : ''}
    </span>
    ${pc ? `<span class="sal-importo">${e(euro(importo))}</span>` : ''}
    <span class="sal-va" aria-hidden="true">›</span></a>`;
}

function voceSospesa(r, pc, conOra) {
  return `<a class="sal-voce sal-voce-sospesa" href="${hrefSospesa(r.id)}" data-id="${e(r.id)}" data-fonte="registro" data-aperta="${r.aperta ? '1' : '0'}"${r.conteggio ? ` title="${e(r.conteggio)}"` : ''}>
    <span class="sal-corpo-voce">
      <span class="sal-riga-sospesa-testa"><span class="sal-tit">${e(doveSospesa(r, conOra))}</span>
        <span class="sal-pillola sal-c-neutro" data-fonte-pillola>${e(TESTI.fonteRegistro)}</span>${r.aperta ? '' : '<span class="sal-pillola sal-c-neutro">Chiusa</span>'}</span>
      ${r.motivo ? `<span class="sal-motivo-breve" data-motivo>${e(primaRiga(r.motivo))}</span>` : ''}
      ${!pc && ok(r.importo) ? `<span class="sal-sec">${e(euro(r.importo))}</span>` : ''}
    </span>
    ${pc ? `<span class="sal-importo">${e(euro(r.importo))}</span>` : ''}
    <span class="sal-va" aria-hidden="true">›</span></a>`;
}

export function vistaSospesa(el, ancora, parametri) {
  const id = parametri.get('id') || '';
  el.innerHTML = '<div class="sal-largo"><div id="sal-corpo" aria-live="polite"></div></div>';
  const corpo = el.querySelector('#sal-corpo');
  leggiEDisegna(corpo, 'sospese', ancora, dati => {
    const r = dati.righe.find(x => x.id === id);
    if (!r) {
      corpo.innerHTML = `<div class="avviso avviso-attenzione sal-avviso" role="status" data-caso="non_trovata"><span>${e(TESTI.nonTrovata)}</span></div>`;
      return;
    }
    const conOra = conOraPer(dati.righe)(r);
    const nome = nomeConteggio(r.conteggio, conOra);
    corpo.innerHTML = `
      <section class="sal-scheda sal-pad" aria-labelledby="sal-titolo">
        <h2 class="sal-titolo" id="sal-titolo">${e(fornitore(r))}</h2>
        <div class="sal-meta"><span>${e(cantiere(r.commessa))}</span>${nome ? `<span title="${e(r.conteggio)}" id="sal-nome-conteggio">${e(nome.charAt(0).toUpperCase() + nome.slice(1))}</span>` : ''}
          ${r.ultimoGiro ? `<span>aggiornata il ${e(dataIt(r.ultimoGiro))}</span>` : ''}</div>
        <div class="sal-pillole" style="margin-top:10px"><span class="sal-pillola ${r.aperta ? 'sal-c-giallo' : 'sal-c-neutro'}" data-stato-sospesa>${r.aperta ? 'Aperta' : 'Chiusa'}</span></div>
        <div class="sal-numeri"><div class="sal-numero"><span class="sal-sec">Importo</span><b id="sal-importo-sospesa">${e(euro(r.importo))}</b></div></div>
        ${r.chiaveConteggio ? `<div class="sal-comandi"><a class="btn btn-primario" href="${hrefScheda(r.chiaveConteggio)}" id="sal-apri-conteggio">${e(TESTI.apriConteggio)}</a></div>` : ''}
      </section>
      <section class="sal-scheda sal-pad sal-dettagli">
        ${testo('Riga del conteggio', r.rigaConteggio, 'riga')}
        ${testo('Motivo', r.motivo, 'motivo')}
        ${testo('Proposta', r.proposta, 'proposta')}
        ${testo('Decisione', [r.decisione, r.dettaglioDecisione].filter(Boolean).join('\n'), 'decisione')}
        ${testo('Esito', r.esito, 'esito')}
      </section>`;
  }, { chiuse: true });
}

// --- SAL emessi (§3) ---------------------------------------------------------------------
const SENZA = 'senza';
export function vistaEmessi(el, ancora, parametri) {
  const pc = daPc();
  const filtro = { fornitore: parametri.get('fornitore') || '', cantiere: parametri.get('cantiere') || '' };
  el.innerHTML = `<div class="sal-largo">${schedeSal('emessi')}<div id="sal-corpo" aria-live="polite"></div></div>`;
  const corpo = el.querySelector('#sal-corpo');
  leggiEDisegna(corpo, 'emessi', ancora, async dati => {
    // Dalla 0.65.1 (Designer, 11/12/2026 12:15, punto A): lo Storico ha i SAL
    // partiti. Un SAL non partito che sta in «Da fare» al passo 4 (lo dice il
    // percorso, letto come in «Da fare») qui non c'è; senza l'elenco, quelli
    // col conteggio.
    const elencoDati = await chiama('elenco').catch(() => null);
    if (!ancora()) return;
    const nelPercorso = elencoDati ? new Set(percorso(elencoDati, { emessi: dati }).daFare.map(v => v.x && v.x.id).filter(Boolean)) : null;
    const postaOk = !(dati.posta && dati.posta.letta === false);
    const inDaFare = x => {
      const s = dati.invioAttivo && postaOk ? statoInvio(x) : null;
      if (!s || s.caso === 'inviato') return false;
      return nelPercorso ? nelPercorso.has(x.id) : Boolean(x.chiaveConteggio);
    };
    const tutti = dati.sal.filter(x => !inDaFare(x));
    const valoreDi = c => c || SENZA;
    const fornitori = [...new Set(tutti.map(fornitore))].sort((a, b) => a.localeCompare(b, 'it'));
    const commesse = [...new Set(tutti.map(x => x.commessa))].sort(ordineCantiere);
    const disegna = () => {
      const sal = tutti.filter(x => (!filtro.fornitore || fornitore(x) === filtro.fornitore) && (!filtro.cantiere || valoreDi(x.commessa) === filtro.cantiere));
      const vuoto = tutti.length === 0 ? TESTI.emessiVuoti : TESTI.emessiVuotiFiltri;
      corpo.innerHTML = `
        <div class="sal-testa">
          <label class="sal-filtro"><span class="sal-k">Fornitore</span><select id="sal-filtro-fornitore" aria-label="Fornitore">
            <option value="">Tutti</option>${fornitori.map(f => `<option value="${e(f)}"${f === filtro.fornitore ? ' selected' : ''}>${e(f)}</option>`).join('')}</select></label>
          <label class="sal-filtro"><span class="sal-k">Cantiere</span><select id="sal-filtro-cantiere" aria-label="Cantiere">
            <option value="">Tutti</option>${commesse.map(c => `<option value="${e(valoreDi(c))}"${valoreDi(c) === filtro.cantiere ? ' selected' : ''}>${e(cantiere(c))}</option>`).join('')}</select></label>
        </div>
        ${dati.invioAttivo && dati.posta && dati.posta.letta === false ? `<div class="avviso avviso-attenzione" id="sal-posta-non-letta" role="status"><span>${e(TESTI_INVIO.postaNonLetta)}</span></div>` : ''}
        ${sal.length === 0 ? `<section class="sal-scheda"><p class="sal-pad sal-sec" id="sal-vuoto">${e(vuoto)}</p></section>` : gruppiEmessi(sal, dati, pc)}
        ${sal.length && dati.troncato ? '<div class="sal-piede sal-piede-libero">Sono i più recenti: gli altri non si mostrano.</div>' : ''}`;
      const cambia = () => {
        const q = new URLSearchParams();
        if (filtro.fornitore) q.set('fornitore', filtro.fornitore);
        if (filtro.cantiere) q.set('cantiere', filtro.cantiere);
        sostituisci(`${ROTTA}/emessi${q.toString() ? `?${q}` : ''}`);
        disegna();
      };
      corpo.querySelector('#sal-filtro-fornitore').addEventListener('change', ev => { filtro.fornitore = ev.target.value; cambia(); });
      corpo.querySelector('#sal-filtro-cantiere').addEventListener('change', ev => { filtro.cantiere = ev.target.value; cambia(); });
      corpo.querySelectorAll('tr[data-id]').forEach(tr => tr.addEventListener('click', ev => {
        if (ev.target.closest('a')) return;
        naviga(hrefEmesso(tr.dataset.id));
      }));
    };
    disegna();
  });
}

// Con l'invio attivo (chi supervisiona) due parti, nella stessa tabella o
// lista: «Da inviare» e «Emessi» (mail partita), ognuna col suo titolo
// (DESIGN.md, «SAL da PC, dalla 0.65.0»). Dalla 0.65.1 (Designer, 11/12/2026
// 12:15, punto A) lo Storico si legge e basta: nessun pulsante; in «Da inviare»
// restano solo i SAL non partiti che non stanno in «Da fare» (senza conteggio
// nel percorso), con «▲ Da inviare»; gli altri sono in «Da fare» al passo 4.
// Senza l'invio, una parte sola come prima. Con la posta non letta tutti stanno
// fra gli emessi finché non si legge (funzioni, 0.65.0).
function gruppiEmessi(sal, dati, pc) {
  if (!dati.invioAttivo) return `<section class="sal-scheda">${pc ? tabellaEmessi([[null, sal]], false) : listaEmessi([[null, sal]], false)}</section>`;
  const postaOk = !(dati.posta && dati.posta.letta === false);
  const pronti = postaOk ? sal.filter(x => daInviare(x) || (statoInvio(x) || {}).caso === 'aperta') : [];
  const inviati = sal.filter(x => !pronti.includes(x));
  const gruppi = [[{ id: 'sal-pronti-da-inviare', titolo: TESTI.prontiDaInviare }, pronti], [{ id: 'sal-emessi-inviati', titolo: TESTI.emessiInviati }, inviati]]
    .filter(([, l]) => l.length);
  return `<section class="sal-scheda">${pc ? tabellaEmessi(gruppi, true) : listaEmessi(gruppi, true)}</section>`;
}
// Il numero in app-testo-2, come nella Home per aree (Designer, 10/12 19:15).
const titoloParte = (g, n) => `${e(g.titolo)} <span class="sal-parte-conta">· ${n}</span>`;

// Con l'invio attivo (0.63.2, solo chi supervisiona) la colonna «Invio».
function tabellaEmessi(gruppi, invio = false) {
  const colonne = invio ? 10 : 9;
  return `<div class="sal-tabella-scorre"><table class="sal-tabella" id="sal-tabella-emessi">
    <thead><tr><th scope="col">Fornitore</th><th scope="col">Cantiere</th><th scope="col">SAL</th><th scope="col">Genere</th><th scope="col">Data</th><th scope="col">Periodo</th>
      <th scope="col" class="sal-num">Importo</th><th scope="col" class="sal-num">Credito</th><th scope="col" class="sal-num">Ritenuta</th>${invio ? '<th scope="col">Invio</th>' : ''}</tr></thead>
    ${gruppi.map(([g, sal]) => `<tbody${g ? ` id="${g.id}"` : ''}>${g ? `<tr class="sal-parte-emessi"><th scope="rowgroup" colspan="${colonne}">${titoloParte(g, sal.length)}</th></tr>` : ''}${sal.map(x => `<tr data-id="${e(x.id)}">
      <td><a href="${hrefEmesso(x.id)}">${e(fornitore(x))}</a></td><td>${e(cantiere(x.commessa))}</td><td>${e(etichettaSal(x))}</td><td>${e(x.genere || '—')}</td>
      <td class="sal-sec">${e(dataIt(x.data) || '—')}</td><td class="sal-sec">${e(periodo(x) || '—')}</td>
      <td class="sal-num">${e(euro(x.importo))}</td><td class="sal-num">${e(euro(x.credito))}</td><td class="sal-num">${e(euro(x.ritenuta))}</td>${invio ? `<td>${comandoRiga(x, hrefEmesso(x.id), { senzaPulsante: true })}</td>` : ''}</tr>`).join('')}</tbody>`).join('')}</table></div>`;
}

function listaEmessi(gruppi, invio = false) {
  return `<div class="sal-righe" id="sal-lista-emessi">${gruppi.map(([g, sal]) => `${g ? `<h2 class="sal-gruppo-titolo sal-parte-emessi" id="${g.id}">${titoloParte(g, sal.length)}</h2>` : ''}${sal.map(x => `${invio ? '<div class="sal-emesso-riga">' : ''}<a class="sal-voce" href="${hrefEmesso(x.id)}" data-id="${e(x.id)}">
    <span class="sal-corpo-voce"><span class="sal-tit">${e(fornitore(x))}</span>
      <span class="sal-sec">${e([cantiere(x.commessa), etichettaSal(x), x.genere, dataIt(x.data)].filter(Boolean).join(' · '))}</span>
      <span class="sal-sec">importo ${e(euro(x.importo))}</span></span>
    <span class="sal-va" aria-hidden="true">›</span></a>${invio ? `<div class="sal-voce-invio">${comandoRiga(x, hrefEmesso(x.id), { senzaPulsante: true })}</div></div>` : ''}`).join('')}`).join('')}</div>`;
}

export function vistaEmesso(el, ancora, parametri) {
  const id = parametri.get('id') || '';
  el.innerHTML = '<div class="sal-largo"><div id="sal-corpo" aria-live="polite"></div></div>';
  const corpo = el.querySelector('#sal-corpo');
  leggiEDisegna(corpo, 'emessi', ancora, dati => {
    const x = dati.sal.find(s => s.id === id);
    if (!x) {
      corpo.innerHTML = `<div class="avviso avviso-attenzione sal-avviso" role="status" data-caso="non_trovato"><span>${e(TESTI.nonTrovato)}</span></div>`;
      return;
    }
    const meta = [cantiere(x.commessa), etichettaSal(x), x.genere, x.data ? `del ${dataIt(x.data)}` : '', periodo(x) ? `periodo ${periodo(x)}` : ''].filter(Boolean).join(' · ');
    // Dalla 0.65.1 (seconda parte): «Apri il PDF» (il PDF mandato) e, da PC,
    // «Copia il percorso» accanto, secondario, col percorso intero scritto;
    // da PC il PDF si apre nella colonna di destra.
    const pc = daPc();
    corpo.innerHTML = `<div class="sal-pagina-griglia${pc ? '' : ' sal-pagina-una'}"><div class="sal-pagina-sinistra">
      <section class="sal-scheda sal-pad" aria-labelledby="sal-titolo">
        <h2 class="sal-titolo" id="sal-titolo">${e(fornitore(x))}</h2>
        <p class="sal-sec sal-meta-riga" id="sal-meta-emesso">${e(meta)}</p>
        <div class="sal-numeri">
          <div class="sal-numero"><span class="sal-sec">Importo del SAL</span><b id="sal-importo-emesso">${e(euro(x.importo))}</b></div>
          <div class="sal-numero"><span class="sal-sec">Credito</span><b>${e(euro(x.credito))}</b></div>
          <div class="sal-numero"><span class="sal-sec">Ritenuta</span><b>${e(euro(x.ritenuta))}</b></div>
        </div>
        ${x.pdfInviato || x.pdf ? `<div class="sal-file-intero" data-percorso="pdf"><span class="sal-sec">${e(TESTI.pdf)}</span>
          ${x.pdf ? percorsoIntero(x.pdf) : ''}
          <div class="gruppo-pulsanti sal-file" data-percorso="pdf-inviato">${x.pdfInviato ? bottoneApriPdf(x.id, `${etichettaSal(x)} · ${fornitore(x)}`) : ''}${pc && x.pdf ? bottoneCopia(x.pdf) : ''}
            <span class="sal-sec sal-copia-esito" role="status"></span><span class="sal-sec sal-pdf-esito" role="status"></span></div>
          ${x.pdfInviato ? `<p class="sal-sec">${e(TESTI.pdfInviato)}</p>` : ''}</div>` : ''}
        ${x.chiaveConteggio ? `<div class="sal-comandi"><a class="btn ${x.invio ? 'btn-secondario' : 'btn-primario'}" href="${hrefScheda(x.chiaveConteggio)}" id="sal-apri-conteggio">${e(TESTI.apriConteggio)}</a></div>` : ''}
      </section>${x.invio ? '<section class="sal-scheda sal-pad" id="sal-invio" aria-live="polite"></section>' : ''}</div>
      ${pc ? `<div class="sal-pagina-destra">${colonnaPdf()}</div>` : ''}</div>`;
    collegaCopia(corpo);
    collegaApriPdf(corpo);
    collegaApriServer(corpo);
    // «Invia al fornitore» (0.63.2): c'è solo se il server lo porta (invio attivo, chi supervisiona).
    const invio = corpo.querySelector('#sal-invio');
    if (invio) {
      bloccoInvio(invio, x, {
        apri: parametri.get('manda') === '1', ridisegna: () => vistaEmesso(el, ancora, parametri),
        copia: { html: bloccoPercorso('', x.pdf, 'pdf-invio'), collega: collegaCopia },
      });
    }
  });
}

// --- Nella scheda del conteggio (§3, «e viceversa») -----------------------------------
// «Emesso: SAL n. …» per ogni SAL emesso dal conteggio, e le sue righe sospese.
// Dalla 0.65.1 (Designer, 11/12/2026 12:15, decisione 2) «Emesso: …» si vede
// solo quando il SAL è partito (`conEmessi`); «Righe nel registro» sempre.
export function bloccoCollegati(dati, { conEmessi = true } = {}) {
  const emessi = conEmessi && Array.isArray(dati.emessi) ? dati.emessi : [];
  const s = dati.sospese;
  const voci = [
    ...emessi.map(x => `<a class="sal-voce" href="${hrefEmesso(x.id)}" data-emesso="${e(x.id)}"><span class="sal-corpo-voce"><span class="sal-tit">Emesso: ${e(etichettaSal(x))}</span>
      <span class="sal-sec">${e([x.genere, x.data ? `del ${dataIt(x.data)}` : '', ok(x.importo) ? euro(x.importo) : ''].filter(Boolean).join(' · '))}</span></span><span class="sal-va" aria-hidden="true">›</span></a>`),
    ...(s && s.totale ? [`<a class="sal-voce" href="${hrefSospeseDi(dati.conteggio.chiave)}" data-sospese-conteggio><span class="sal-corpo-voce"><span class="sal-tit">Righe nel registro: ${plurale(s.aperte, 'aperta', 'aperte')}</span>
      <span class="sal-sec">${s.totale} in tutto, con le chiuse</span></span><span class="sal-va" aria-hidden="true">›</span></a>`] : []),
  ];
  if (voci.length === 0) return '';
  return `<section class="sal-scheda" id="sal-collegati" style="margin-top:16px"><div class="sal-righe">${voci.join('')}</div></section>`;
}
