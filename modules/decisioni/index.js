// Modulo Decisioni (dalla 0.64.0, consegna 0.64.0 parte A; regola 15, punto 1
// bis): le decisioni che le aree aspettano, una riga per decisione; chi decide
// risponde dall'app. Base grafica e testi: passaggio del Designer del
// 09/12/2026 22:12, §1–8.
//
// Chi vede cosa lo decide il server (funzioni/src/decisioni.js): a ognuno
// arrivano solo le decisioni in cui è fra «chi decide», Francesco compreso
// (decisione di Francesco del 10/12/2026 10:0x). Qui si mostra quello che
// arriva: niente gruppo «Le decidono altri», niente «Rispondi al posto di».
//
// Pagine:
//   #/decisioni                  l'elenco: numeri in testa, filtro per area,
//                                «Decise di recente» (anche `?area=…`)
//   #/decisioni/scheda?id=N      la scheda: opzioni, nota, «Invia la risposta»
//   #/decisioni/storico          le risposte date (lo storico)
//
// Dalla 0.66.7 (Francesco, 15/12/2026: «gli altri non devono averlo») il
// modulo si dà persona per persona nel gestionale, come gli altri: lo vede chi
// ha il modulo «decisioni» (`moduli` dell'accesso) e la lista c'è (la funzione,
// `conta.vede`). «Amministra» da solo non basta più, e chi compare fra chi
// decide senza il modulo non lo vede. Il sì o no della funzione si tiene per la
// barra e la Home, e si rilegge all'apertura, al ritorno in primo piano e ogni
// 5 minuti; senza il modulo non si chiede niente alla funzione.
//
// Nessun codice a video: l'id della riga sta solo nell'indirizzo della scheda.
import { scappaHtml } from '../../core/impostazioni.js';
import { naviga, ridisegnaRotta } from '../../core/router.js';
import { registrato, personaDelDispositivo, moduloAcceso } from '../../core/accesso.js';
import { riquadroRiepilogo, giorniDa, fraseGiorni } from '../../core/home.js';
import { conData, dopoIDuePunti } from '../../core/parole.js';
import { daPc } from '../../core/schermo.js';
import { confermaFatto } from '../../core/conferma.js';
import { creaSospesi, aspettaArrivo, rifiutato } from '../../core/sospesi.js';
import {
  chiama, prepara, invia as inviaPreparata, fraseDi, DA_RIPROVARE, FRASE_NON_INVIATA, nuovoIdEvento,
} from './servizio.js';

const ROTTA = '#/decisioni';
const e = scappaHtml;
export const ANNULLA_MS = 5000;
export const GIORNI_RECENTI = 7;
export const FRASE_SENZA_REGISTRAZIONE = 'Le decisioni si leggono da un dispositivo registrato: registralo dalle Impostazioni.';
// Testi del Designer (§4, §6, §8 del suo passaggio).
export const TESTI = {
  vuoto: 'Nessuna decisione da prendere.',
  consigliata: 'Consigliata',
  seScegli: 'Se scegli questa: ',
  altro: 'Altro: scrivo io',
  nota: 'Nota per l\'area (facoltativa)',
  notaAltro: 'Nota per l\'area',
  senzaNota: 'Scrivi la risposta nella nota.',
  invia: 'Invia la risposta',
  annullato: 'Annullato: la decisione resta da prendere.',
  partita: 'Troppo tardi per annullare: la risposta è già partita.',
  persa: (domanda, conNota) => `La risposta a «${domanda}» non è partita${conNota ? ' e la nota si è persa' : ''}: rispondi di nuovo.`,
  persaQui: conNota => (conNota ? 'La risposta non è partita e la nota si è persa: scegli di nuovo e riscrivila.' : 'La risposta non è partita: scegli di nuovo e inviala.'),
};

function assicuraStile() {
  if (!document.getElementById('stile-decisioni')) {
    const l = document.createElement('link');
    l.id = 'stile-decisioni';
    l.rel = 'stylesheet';
    l.href = './modules/decisioni/decisioni.css';
    document.head.appendChild(l);
  }
}

// --- Parole --------------------------------------------------------------------------
const GIORNO = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric' });
const GIORNO_MESE = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit' });
export const dataIt = iso => (Number.isFinite(Date.parse(iso)) ? GIORNO.format(new Date(iso)) : '');
const giornoMese = iso => (Number.isFinite(Date.parse(iso)) ? GIORNO_MESE.format(new Date(iso)) : '');
const ORA_MINUTI = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', hour12: false });
// «il 19/12 alle 13:10» (0.73.0, n. 67: «Hai risposto: [opzione] · il 19/12 alle 13:10»).
export const dataOra = iso => (Number.isFinite(Date.parse(iso)) ? `${conData('il', giornoMese(iso))} alle ${ORA_MINUTI.format(new Date(iso))}` : '');
// I giorni di attesa come in Home: «da oggi», «da ieri», «da 3 giorni» (R4).
export const attesaIn = giorni => fraseGiorni(giorni);
// La scadenza al posto dei giorni: «entro il 12/12», «entro l'11/12», «scaduta l'08/12».
export function scadenzaIn(v, ora = Date.now()) {
  if (!v.scadenza || !Number.isFinite(Date.parse(v.scadenza))) return null;
  const oggi = GIORNO.format(new Date(ora)).split('/').reverse().join('');
  const giorno = GIORNO.format(new Date(v.scadenza)).split('/').reverse().join('');
  return giorno < oggi ? { scaduta: true, testo: conData('scaduta il', giornoMese(v.scadenza)) } : { scaduta: false, testo: conData('entro il', giornoMese(v.scadenza)) };
}
const opzione = (v, n) => (v.opzioni || []).find(o => o.n === n) || null;
const consigliataDi = v => (v.consigliata ? opzione(v, v.consigliata) : null);
// «Maurizio e Giovanni», «Maurizio, Giovanni e Francesco».
const elenca = nomi => (nomi.length < 2 ? (nomi[0] || '') : `${nomi.slice(0, -1).join(', ')} e ${nomi[nomi.length - 1]}`);
const testaDi = v => [v.area, v.argomento].filter(Boolean).join(' · ');
// Riservata: il lucchetto e la parola, niente altro (Designer, 10/12 10:42).
const LUCCHETTO = '<svg class="dec-lucchetto" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
export const testoRiservata = () => 'Riservata';
const rigaRiservata = v => (v.riservata ? `<p class="dec-riservata" data-riservata>${LUCCHETTO}<span>${e(testoRiservata(v))}</span></p>` : '');
// La riga di una decisione chiusa: «Hai scelto: …», «Ha risposto Maurizio: …», «Ritirata dall'area».
export function rigaChiusa(v) {
  if (v.stato === 'Ritirata') return `Ritirata dall'area · ${conData('il', dataIt(v.chiusaIl))}`;
  const r = v.risposta || {};
  const scelta = r.testo || '—';
  if (r.mia) return `Hai scelto: ${scelta} · ${conData('il', dataIt(r.il))}`;
  const chi = String(r.da || '').split(/\s+/)[0] || 'un\'altra persona';
  return `Ha risposto ${chi}: ${scelta} · ${conData('il', dataIt(r.il))}`;
}

// La riga di una decisione fra «Decise di recente» (0.73.0, n. 67): chi ha risposto, cosa, quando.
export function rigaRecente(v) {
  if (v.stato === 'Ritirata') return `Ritirata dall'area · ${dataOra(v.chiusaIl)}`;
  const r = v.risposta || {};
  const scelta = r.testo || '—';
  const quando = dataOra(r.il);
  if (r.mia) return `Hai risposto: ${scelta}${quando ? ` · ${quando}` : ''}`;
  const chi = String(r.da || '').split(/\s+/)[0] || 'un\'altra persona';
  return `Ha risposto ${chi}: ${scelta}${quando ? ` · ${quando}` : ''}`;
}

// --- La risposta in attesa dei 5 secondi ------------------------------------------------
// Una sola alla volta: la nuova parte subito se ce n'è un'altra in attesa.
let inAttesa = null;
let ultimoErrore = null; // { v, scelta, nota, idEvento, err }
const ascoltatori = new Set();
const avvisa = () => ascoltatori.forEach(f => { try { f(); } catch { /* la vista non c'è più */ } });

// Le risposte mandate e non ancora confermate dal server, ricordate sul dispositivo per un giorno (core/sospesi.js: solo
// impronte, e della nota solo se c'era). Il browser a volte perde quella mandata alla chiusura della pagina, e
// «Risposta inviata a …» è già stato detto.
const sospesi = creaSospesi('llitalia.decisioni.risposta-sospesa');
// Le decisioni la cui risposta è ancora in mano a questa pagina: com'è andata lo dirà lei.
const inCorso = new Set();
async function dimenticaRisposta(r) { sospesi.dimentica(await r.segno); }
async function ricordaRisposta(r) {
  inCorso.add(r.v.id);
  r.segno = sospesi.ricorda(r.v.id, { conNota: Boolean(r.nota) });
}
// Fra queste decisioni aperte, quelle con una risposta che non è arrivata: passati i 15 secondi si rilegge l'elenco, e se
// sono ancora aperte non è partita. Torna { dati, perse: [{ id, conNota }] }, o null se non c'è niente da dire. Se non
// si legge lancia l'errore: non si sa, e restano ricordate.
async function rispostePerse(aperte, ancora) {
  const mie = [];
  for (const v of aperte) {
    // Quella con «Riprova» ha ancora la sua nota: la dice l'avviso dell'elenco.
    const s = inCorso.has(v.id) || (ultimoErrore && ultimoErrore.v.id === v.id) ? null : await sospesi.mio(v.id);
    if (s) mie.push({ id: v.id, s });
  }
  if (!mie.length) return null;
  await Promise.all(mie.map(m => aspettaArrivo(m.s)));
  if (!ancora()) return null;
  const dati = await leggi(true);
  const perse = [];
  for (const { id, s } of mie) {
    // Intanto si è risposto di nuovo, o annullato: quella risposta non è più in sospeso.
    const adesso = inCorso.has(id) ? null : await sospesi.mio(id);
    if (!adesso || adesso.tentativo !== s.tentativo) continue;
    if (dati.aperte.some(v => v.id === id)) perse.push({ id, conNota: s.conNota === true });
    else sospesi.dimentica(s);
  }
  return { dati, perse };
}
// Già decise: la risposta è arrivata, o ha risposto un altro.
async function dimenticaDecise(decise) {
  for (const v of decise) if (!inCorso.has(v.id)) sospesi.dimentica(await sospesi.mio(v.id));
}

const parametriDi = r => ({ id: r.v.id, scelta: r.scelta, nota: r.nota, idEvento: r.idEvento });

// `keepalive`: la pagina si sta chiudendo, la richiesta (già firmata) parte subito e il browser la
// porta a termine anche a pagina chiusa (0.71.2, guasto n. 45; come il giro fatture).
async function invia(r, { keepalive = false } = {}) {
  try {
    // La richiesta firmata si usa una volta sola: un «Riprova» la firma di nuovo (nonce nuovo).
    const x = r.preparata ? (r.pronta || await r.preparata) : null;
    if (x) await inviaPreparata(x, { keepalive });
    else await chiama('rispondi', parametriDi(r));
    ultimoErrore = null;
    await dimenticaRisposta(r);
  } catch (err) {
    // Senza un no del server non si sa se è arrivata: resta ricordata, e lo dice chi riapre.
    ultimoErrore = { ...r, preparata: null, pronta: null, err };
    if (rifiutato(err)) await dimenticaRisposta(r);
  }
  inCorso.delete(r.v.id);
  invalida();
  avvisa();
}

function partiOra({ keepalive = false } = {}) {
  if (!inAttesa) return;
  const r = inAttesa;
  clearTimeout(r.timer);
  inAttesa = null;
  invia(r, { keepalive });
}
// Se la pagina si chiude, o si nasconde (telefono bloccato), prima dei 5 secondi la risposta parte
// subito, con la richiesta già firmata e `keepalive`.
window.addEventListener('pagehide', () => partiOra({ keepalive: true }));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') partiOra({ keepalive: true }); });

function preparaRisposta(v, scelta, nota, idEvento = nuovoIdEvento()) {
  partiOra();
  const testo = scelta === 0 ? 'Altro' : ((opzione(v, scelta) || {}).testo || '');
  const r = { v, scelta, nota, idEvento, testo, scadeAlle: Date.now() + ANNULLA_MS };
  // Si firma subito, nei 5 secondi di «Annulla»: se la pagina si chiude la risposta non aspetta la firma.
  r.preparata = prepara('rispondi', parametriDi(r)).then(x => { r.pronta = x; return x; }, () => null);
  ricordaRisposta(r);
  r.timer = setTimeout(() => { if (inAttesa === r) partiOra(); }, ANNULLA_MS);
  inAttesa = r;
  ultimoErrore = null;
  naviga(ROTTA);
  confermaFatto({
    frase: `Risposta inviata a ${v.area || 'l\'area'}: ${testo}.`,
    paginaDove: ROTTA,
    annulla: {
      scadeAlle: r.scadeAlle,
      ritira: async () => {
        if (inAttesa !== r) return { esito: 'partita' };
        clearTimeout(r.timer);
        inAttesa = null;
        await dimenticaRisposta(r);
        inCorso.delete(r.v.id);
        return { esito: 'ritirato' };
      },
      frasi: { ritirato: TESTI.annullato, partita: TESTI.partita, errore: TESTI.partita },
      dopo: () => avvisa(),
    },
  });
}

// --- Letture -----------------------------------------------------------------------------
// Una lettura sola per Home, barra ed elenco aperti insieme (5 s).
let lettura = { quando: 0, promessa: null };
function invalida() { lettura = { quando: 0, promessa: null }; conta = { quando: 0, numero: 0 }; }
function leggi(forza = false) {
  if (forza || !lettura.promessa || Date.now() - lettura.quando > 5000) {
    lettura = { quando: Date.now(), promessa: chiama('elenco') };
    lettura.promessa.catch(() => { lettura = { quando: 0, promessa: null }; });
  }
  return lettura.promessa;
}
// Le decisioni come le vede chi guarda adesso: quella in attesa dei 5 secondi
// è già fra le decise di recente.
function conAttesa(d) {
  if (!inAttesa) return d;
  const id = inAttesa.v.id;
  const v = d.aperte.find(x => x.id === id);
  if (!v) return d;
  const scelta = {
    ...v, stato: 'Risposta', chiusaIl: new Date().toISOString(), inAttesa: true, risposta: { testo: inAttesa.testo, mia: true, il: new Date().toISOString() },
  };
  return { ...d, aperte: d.aperte.filter(x => x.id !== id), decise: [scelta, ...d.decise] };
}

// --- Le viste ------------------------------------------------------------------------------
let turno = 0;

function avvisoErrore(err, { riprova = false } = {}) {
  const giallo = DA_RIPROVARE.includes(err.caso);
  const frase = fraseDi(err);
  return `<div class="avviso ${giallo ? 'avviso-attenzione' : 'avviso-errore'} dec-avviso" role="alert" data-caso="${e(err.caso || 'inatteso')}">
    <span>${e(frase)}</span>${riprova && giallo ? '<button type="button" class="btn btn-secondario btn-piccolo dec-riprova">Riprova</button>' : ''}</div>`;
}

// La risposta che non è partita: gialla con «Riprova» se si può riprovare.
function avvisoNonInviata() {
  if (!ultimoErrore) return '';
  const giallo = DA_RIPROVARE.includes(ultimoErrore.err.caso);
  return `<div class="avviso ${giallo ? 'avviso-attenzione' : 'avviso-errore'} dec-avviso" role="alert" id="dec-non-inviata" data-caso="${e(ultimoErrore.err.caso || 'inatteso')}">
    <span>${e(giallo ? FRASE_NON_INVIATA : fraseDi(ultimoErrore.err))}</span>
    ${giallo ? '<button type="button" class="btn btn-secondario btn-piccolo" id="dec-riprova-invio">Riprova</button>' : ''}</div>`;
}

function vista(el, sotto, parametri) {
  assicuraStile();
  const mio = ++turno;
  const ancora = () => mio === turno && el.isConnected;
  el.classList.add('dec-vista');
  if (daPc()) el.classList.add('vista-scorre');
  if (!registrato()) {
    el.innerHTML = `<div class="dec-largo"><div class="avviso avviso-attenzione dec-avviso" data-caso="non_registrato"><span>${e(FRASE_SENZA_REGISTRAZIONE)}</span>
      <a class="btn btn-secondario btn-piccolo" href="#/impostazioni">Apri le impostazioni</a></div></div>`;
    return;
  }
  const p = parametri && parametri.get ? parametri : new URLSearchParams();
  if (sotto === 'scheda') {
    const id = Number(p.get('id'));
    if (!Number.isSafeInteger(id) || id < 1) { naviga(ROTTA, true); return; }
    scheda(el, id, ancora);
    return;
  }
  if (sotto === 'storico') { storico(el, ancora); return; }
  if (sotto) { naviga(ROTTA, true); return; }
  elenco(el, ancora, p);
}

// Le tre celle in testa sono filtri (Designer, 19/12/2026, n. 67; «numeri che filtrano»):
// al tocco l'elenco sotto mostra quelle decisioni. La scelta ha il fondo app-tenue e il
// filetto di 2 px app-bordo-azione.
function numeri(n, scelta) {
  const cella = (etichetta, valore, id) => `<button type="button" class="dec-numero" data-numero="${id}" aria-pressed="${scelta === id}"><span class="dec-numero-etichetta">${e(etichetta)}</span><span class="dec-numero-valore">${valore}</span></button>`;
  return `<div class="dec-numeri" role="group" aria-label="Numeri delle decisioni">
    ${cella('Da prendere', n.daPrendere, 'da-prendere')}${cella('In scadenza', n.inScadenza, 'in-scadenza')}${cella('Decise di recente', n.deciseSettimana, 'decise')}</div>`;
}

// La riga dell'elenco (Riga-decisione, con il tocco che apre la scheda).
function riga(v, ora = Date.now()) {
  const sc = scadenzaIn(v, ora);
  const destra = sc
    ? `<span class="dec-quando${sc.scaduta ? ' dec-scaduta' : ''}" data-quando="${sc.scaduta ? 'scaduta' : 'scadenza'}">${sc.scaduta ? '<span aria-hidden="true">⚠</span> ' : ''}${e(sc.testo)}</span>`
    : `<span class="dec-quando" data-quando="attesa">${e(attesaIn(giorniDa(v.chiestaIl)))}</span>`;
  const c = consigliataDi(v);
  return `<li><a class="dec-riga" href="${ROTTA}/scheda?id=${v.id}" data-id="${v.id}">
    <span class="dec-riga-testa"><span class="dec-area">${e(testaDi(v))}</span>${destra}</span>
    <span class="dec-domanda">${e(v.domanda)}</span>
    ${c ? `<span class="dec-consigliata-breve">Consigliata: ${e(c.testo)}</span>` : ''}
    ${v.riservata ? `<span class="dec-riservata">${LUCCHETTO}<span>${e(testoRiservata(v))}</span></span>` : ''}
  </a></li>`;
}

function rigaDecisa(v, recente = false) {
  return `<li><a class="dec-riga dec-riga-decisa" href="${ROTTA}/scheda?id=${v.id}" data-id="${v.id}">
    <span class="dec-riga-testa"><span class="dec-area">${e(testaDi(v))}</span></span>
    <span class="dec-domanda">${e(v.domanda)}</span>
    <span class="dec-esito-chiuso" data-esito="${e(v.stato)}">${e(recente ? rigaRecente(v) : rigaChiusa(v))}</span>
  </a></li>`;
}

function elenco(el, ancora, parametri) {
  const filtroArea = parametri.get('area') || '';
  el.innerHTML = '<div class="dec-largo"><div id="dec-corpo" aria-live="polite"><p class="dec-attesa">Sto leggendo…</p></div></div>';
  const corpo = el.querySelector('#dec-corpo');
  let dati = null;
  let erroreLettura = null;
  let perse = []; // le risposte non partite: { id, conNota }
  // Quale cella è scelta (0.73.0, n. 67): resta scelta quando l'elenco si ridisegna.
  let cella = 'da-prendere';
  const disegna = () => {
    if (!ancora()) return;
    if (erroreLettura && !dati) {
      corpo.innerHTML = avvisoNonInviata() + avvisoErrore(erroreLettura, { riprova: true });
      collegaRiprova();
      const b = corpo.querySelector('.dec-riprova');
      if (b) b.addEventListener('click', () => carica(true));
      return;
    }
    if (!dati) return;
    // Una decisione passa fra le decise solo quando la risposta è salvata, cioè dopo i
    // 5 secondi dell'«Annulla» (0.73.0, n. 67): prima resta da prendere.
    const d = dati;
    const ora = Date.now();
    const inScadenza = v => v.scadenza && Date.parse(v.scadenza) - ora <= 2 * 86400000;
    // Le schede d'area contano solo le decisioni della cella scelta; un'area a 0 non si
    // mostra, e se l'area scelta non c'è più si torna su «Tutte» (verde del Designer, 21/12).
    const dellaCella = cella === 'in-scadenza' ? d.aperte.filter(inScadenza) : d.aperte;
    const aree = [...new Set(dellaCella.map(v => v.area).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
    const area = aree.includes(filtroArea) ? filtroArea : '';
    const aperte = dellaCella.filter(v => !area || v.area === area);
    const recenti = d.decise.filter(v => {
      const t = Date.parse(v.chiusaIl);
      return Number.isFinite(t) && ora - t <= GIORNI_RECENTI * 86400000;
    });
    const numeriOra = {
      daPrendere: d.aperte.length,
      inScadenza: d.aperte.filter(inScadenza).length,
      deciseSettimana: recenti.length,
    };
    // Una risposta non partita si dice una volta sola: quella con «Riprova» la dice già l'avviso di sopra.
    const nonPartite = perse.map(x => ({ ...x, v: d.aperte.find(v => v.id === x.id) }))
      .filter(x => x.v && !inCorso.has(x.id) && !(ultimoErrore && ultimoErrore.v.id === x.id));
    const errore = avvisoNonInviata() + nonPartite.map(x => `<div class="avviso avviso-errore dec-avviso dec-persa" role="alert">
      <span>${e(TESTI.persa(x.v.domanda, x.conNota))}</span><a class="btn btn-secondario btn-piccolo" href="${ROTTA}/scheda?id=${x.id}" aria-label="${e(`Apri: ${x.v.domanda}`)}">Apri</a></div>`).join('');
    const schede = aree.length > 1 ? `<div class="dec-aree" role="group" aria-label="Filtro per area">
        <button type="button" class="dec-area-scheda" data-area="" aria-pressed="${area === ''}">Tutte <span class="dec-conta">${dellaCella.length}</span></button>
        ${aree.map(a => `<button type="button" class="dec-area-scheda" data-area="${e(a)}" aria-pressed="${area === a}">${e(a)} <span class="dec-conta">${dellaCella.filter(v => v.area === a).length}</span></button>`).join('')}
      </div>` : '';
    corpo.innerHTML = `
      ${errore}
      ${numeri(numeriOra, cella)}
      ${cella === 'decise' ? '' : schede}
      ${cella === 'decise'
    ? (recenti.length
      ? `<ul class="dec-elenco" id="dec-recenti">${recenti.map(v => rigaDecisa(v, true)).join('')}</ul>`
      : '<p class="dec-vuoto" id="dec-vuoto">Nessuna decisione presa di recente.</p>')
    : (aperte.length
      ? `<ul class="dec-elenco" id="dec-aperte">${aperte.map(v => riga(v, ora)).join('')}</ul>`
      : `<p class="dec-vuoto" id="dec-vuoto">${e(cella === 'in-scadenza' ? 'Niente in scadenza.' : TESTI.vuoto)}</p>`)}`;
    corpo.querySelectorAll('.dec-numero').forEach(b => b.addEventListener('click', () => { cella = b.dataset.numero; disegna(); }));
    corpo.querySelectorAll('.dec-area-scheda').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.area;
      naviga(a ? `${ROTTA}?area=${encodeURIComponent(a)}` : ROTTA, true);
    }));
    collegaRiprova();
  };
  const collegaRiprova = () => {
    const rip = corpo.querySelector('#dec-riprova-invio');
    if (rip) {
      rip.addEventListener('click', () => {
        const r = ultimoErrore;
        if (!r) return;
        ultimoErrore = null;
        rip.disabled = true;
        ricordaRisposta(r);
        invia(r);
      });
    }
  };
  // Se la rilettura non riesce restano a video le decisioni lette prima: una
  // risposta non partita senza rete non deve sparire dietro l'errore di lettura.
  const carica = async forza => {
    erroreLettura = null;
    try {
      dati = await leggi(forza);
    } catch (err) {
      erroreLettura = err;
    }
    disegna();
    if (erroreLettura || !ancora()) return;
    try {
      await dimenticaDecise(dati.decise);
      const p = await rispostePerse(dati.aperte, ancora);
      if (!p || !ancora()) return;
      dati = p.dati;
      perse = p.perse;
      disegna();
    } catch { /* non si è letto: non si sa, e lo dirà la prossima lettura */ }
  };
  const ascolta = () => { if (!ancora()) { ascoltatori.delete(ascolta); return; } carica(true); };
  ascoltatori.add(ascolta);
  carica(false);
}

function storico(el, ancora) {
  el.innerHTML = '<div class="dec-largo"><h2 class="dec-sottotitolo">Risposte date</h2><div id="dec-corpo" aria-live="polite"><p class="dec-attesa">Sto leggendo…</p></div></div>';
  const corpo = el.querySelector('#dec-corpo');
  leggi(false).then(d => {
    if (!ancora()) return;
    const decise = conAttesa(d).decise;
    corpo.innerHTML = decise.length
      ? `<ul class="dec-elenco" id="dec-storico-elenco">${decise.map(rigaDecisa).join('')}</ul>`
      : '<p class="dec-vuoto">Nessuna risposta data.</p>';
  }).catch(err => { if (ancora()) corpo.innerHTML = avvisoErrore(err); });
}

// --- La scheda ---------------------------------------------------------------------------
// La consigliata per prima, le altre nel loro ordine; poi «Altro: scrivo io».
export function ordineOpzioni(v) {
  const c = v.consigliata;
  return [...(v.opzioni || [])].sort((a, b) => (a.n === c ? -1 : b.n === c ? 1 : a.n - b.n));
}

function scheda(el, id, ancora) {
  el.innerHTML = '<div class="dec-largo"><div id="dec-corpo" aria-live="polite"><p class="dec-attesa">Sto leggendo…</p></div></div>';
  const corpo = el.querySelector('#dec-corpo');
  leggi(false).then(d0 => {
    if (!ancora()) return;
    const d = conAttesa(d0);
    const v = d.aperte.find(x => x.id === id) || d.decise.find(x => x.id === id);
    if (!v) {
      corpo.innerHTML = `<div class="avviso avviso-attenzione dec-avviso" role="status" data-caso="decisione_non_trovata"><span>${e(fraseDi({ caso: 'decisione_non_trovata' }))}</span>
        <a class="btn btn-secondario btn-piccolo" href="${ROTTA}">Torna all'elenco</a></div>`;
      return;
    }
    disegnaScheda(corpo, v);
    if (v.stato === 'Aperta') dicePersa(corpo, v, ancora).catch(() => { /* non si è letto: non si sa */ });
  }).catch(err => { if (ancora()) corpo.innerHTML = avvisoErrore(err); });
}

// La risposta di prima non è partita: la frase va in testa alla scheda, senza ridisegnarla, così ciò che si sta
// scrivendo resta. Se invece era arrivata si mostra la decisione presa, a meno che si stia già scegliendo.
async function dicePersa(corpo, v, ancora) {
  const p = await rispostePerse([v], ancora);
  if (!p || !ancora()) return;
  if (p.perse.length) {
    corpo.insertAdjacentHTML('afterbegin', `<div class="avviso avviso-errore dec-avviso dec-persa" role="alert"><span>${e(TESTI.persaQui(p.perse[0].conNota))}</span></div>`);
    return;
  }
  const presa = p.dati.decise.find(x => x.id === v.id);
  if (presa && !corpo.querySelector('input[name="dec-scelta"]:checked') && !corpo.querySelector('#dec-nota').value) disegnaScheda(corpo, presa);
}

function disegnaScheda(corpo, v) {
  const aperta = v.stato === 'Aperta';
  const testa = `
    <p class="dec-area">${e(testaDi(v))}</p>
    <h2 class="dec-scheda-domanda">${e(v.domanda)}</h2>
    <p class="dec-chiesta">${e(conData('Chiesta il', dataIt(v.chiestaIl)))}${v.scadenza ? ` · ${e(scadenzaIn(v).testo)}` : ''}</p>
    ${rigaRiservata(v)}
    ${v.bastaUno ? `<p class="dec-decidono" data-decidono>Decidono: ${e(elenca(v.decidono))} · basta la risposta di uno</p>` : ''}
    ${v.contesto ? `<div class="dec-contesto" id="dec-contesto"><p class="dec-contesto-testo">${e(v.contesto)}</p>
      <button type="button" class="dec-leggi-tutto" id="dec-leggi-tutto" hidden>Leggi tutto</button></div>` : ''}
    ${v.sblocca ? `<p class="dec-sblocca">Sblocca: ${e(dopoIDuePunti(v.sblocca))}</p>` : ''}`;
  if (!aperta) {
    const r = v.risposta || {};
    corpo.innerHTML = `<article class="dec-scheda" data-stato="${e(v.stato)}">${testa}
      <ul class="dec-opzioni dec-opzioni-chiuse">${ordineOpzioni(v).map(o => `<li class="dec-opzione${r.scelta === o.n ? ' dec-opzione-scelta' : ''}">
        <span class="dec-opzione-titolo">${e(o.testo)}</span>${o.seScegli ? `<span class="dec-se-scegli">${e(TESTI.seScegli + dopoIDuePunti(o.seScegli))}</span>` : ''}</li>`).join('')}</ul>
      <p class="dec-esito-chiuso" id="dec-esito">${e(rigaChiusa(v))}</p>
      ${r.nota ? `<p class="dec-nota-letta">Nota: ${e(r.nota)}</p>` : ''}
      <p><a class="btn btn-secondario" href="${ROTTA}">Torna all'elenco</a></p></article>`;
    legaContesto(corpo);
    return;
  }
  const ops = ordineOpzioni(v);
  corpo.innerHTML = `<article class="dec-scheda" data-stato="Aperta">${testa}
    <fieldset class="dec-opzioni" id="dec-opzioni"><legend class="dec-legenda">Scegli una risposta</legend>
      ${ops.map(o => `<label class="dec-opzione" data-n="${o.n}">
        <input type="radio" name="dec-scelta" value="${o.n}">
        <span class="dec-opzione-corpo"><span class="dec-opzione-titolo">${e(o.testo)}${o.n === v.consigliata ? ` <span class="dec-gettone">${e(TESTI.consigliata)}</span>` : ''}</span>
          ${o.n === v.consigliata && v.perche ? `<span class="dec-perche">Perché: ${e(dopoIDuePunti(v.perche))}</span>` : ''}
          ${o.seScegli ? `<span class="dec-se-scegli">${e(TESTI.seScegli + dopoIDuePunti(o.seScegli))}</span>` : ''}</span></label>`).join('')}
      <label class="dec-opzione dec-opzione-altro" data-n="0"><input type="radio" name="dec-scelta" value="0"><span class="dec-opzione-corpo"><span class="dec-opzione-titolo">${e(TESTI.altro)}</span></span></label>
    </fieldset>
    <label class="dec-etichetta-nota" for="dec-nota" id="dec-etichetta-nota">${e(TESTI.nota)}</label>
    <textarea id="dec-nota" class="dec-nota" rows="3" maxlength="1000"></textarea>
    <p class="dec-errore-nota" id="dec-errore-nota" role="alert" hidden>${e(TESTI.senzaNota)}</p>
    <div class="dec-comandi"><button type="button" class="btn btn-primario" id="dec-invia" disabled>${e(TESTI.invia)}</button></div>
  </article>`;
  legaContesto(corpo);
  const invia = corpo.querySelector('#dec-invia');
  const nota = corpo.querySelector('#dec-nota');
  const etichetta = corpo.querySelector('#dec-etichetta-nota');
  const errNota = corpo.querySelector('#dec-errore-nota');
  const scelta = () => { const r = corpo.querySelector('input[name="dec-scelta"]:checked'); return r ? Number(r.value) : null; };
  corpo.querySelectorAll('input[name="dec-scelta"]').forEach(r => r.addEventListener('change', () => {
    invia.disabled = scelta() === null;
    etichetta.textContent = scelta() === 0 ? TESTI.notaAltro : TESTI.nota;
    corpo.querySelectorAll('.dec-opzione').forEach(l => l.classList.toggle('dec-opzione-scelta', Number(l.dataset.n) === scelta()));
    if (scelta() !== 0) errNota.hidden = true;
  }));
  invia.addEventListener('click', () => {
    const s = scelta();
    if (s === null) return;
    if (s === 0 && !nota.value.trim()) { errNota.hidden = false; nota.focus(); return; }
    preparaRisposta(v, s, nota.value.trim());
  });
}

// Il contesto: tre righe visibili, poi «Leggi tutto» (Designer §3).
function legaContesto(corpo) {
  const testo = corpo.querySelector('.dec-contesto-testo');
  const b = corpo.querySelector('#dec-leggi-tutto');
  if (!testo || !b) return;
  requestAnimationFrame(() => {
    if (testo.scrollHeight > testo.clientHeight + 2) b.hidden = false;
  });
  b.addEventListener('click', () => { testo.classList.add('dec-contesto-aperto'); b.hidden = true; });
}

// --- Visibilità (barra e Home) ------------------------------------------------------------------
const CHIAVE_VEDE = 'llitalia-decisioni-vede';
function vedeSalvato() {
  try {
    const s = JSON.parse(localStorage.getItem(CHIAVE_VEDE));
    const p = personaDelDispositivo();
    return Boolean(s && s.vede && p && s.persona === p.id);
  } catch {
    return false;
  }
}
// Il modulo dal gestionale, e la lista che c'è (conta, dal server).
const haIlModulo = () => registrato() && moduloAcceso('decisioni');
const visibile = () => haIlModulo() && vedeSalvato();
function salvaVede(vede) {
  const p = personaDelDispositivo();
  const prima = visibile();
  try { localStorage.setItem(CHIAVE_VEDE, JSON.stringify({ persona: p ? p.id : '', vede: Boolean(vede) })); } catch { /* niente spazio: resta com'era */ }
  if (visibile() !== prima) {
    window.dispatchEvent(new CustomEvent('llitalia:accesso'));
    const hash = (location.hash || '#/').split('?')[0];
    // Anche le pagine del modulo: chi apre per la prima volta il collegamento a
    // una decisione, prima che arrivi il conteggio, legge «non attivo» e poi la
    // decisione, senza ricaricare.
    if (['', '#/', '#/home', '#/decisioni'].includes(hash) || hash.startsWith('#/decisioni/')) ridisegnaRotta();
  }
}
let conta = { quando: 0, numero: 0 };
let contaInCorso = null;
function rileggiConta() {
  if (!haIlModulo()) return Promise.resolve(null);
  if (!contaInCorso) {
    contaInCorso = chiama('conta').then(d => {
      conta = { quando: Date.now(), numero: d.daPrendere };
      salvaVede(d.vede);
      return d;
    }).catch(() => null).finally(() => { contaInCorso = null; });
  }
  return contaInCorso;
}
const CONTROLLO_MS = 5 * 60 * 1000;
if (typeof window !== 'undefined' && !window.__decisioniAvviate) {
  window.__decisioniAvviate = true;
  setTimeout(rileggiConta, 1500);
  setInterval(() => { if (document.visibilityState !== 'hidden') rileggiConta(); }, CONTROLLO_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden' && Date.now() - conta.quando > 60000) rileggiConta(); });
  window.addEventListener('llitalia:accesso', () => { if (!contaInCorso && Date.now() - conta.quando > 10000) setTimeout(rileggiConta, 0); });
}

// --- Il riquadro in testa alla Home da PC (§1) -------------------------------------------------
async function inCima(el, { pc = false } = {}) {
  if (!pc || !visibile()) { el.innerHTML = ''; return false; }
  let d;
  try {
    // Niente conAttesa: in Home la decisione resta «da prendere» fino ai 5 secondi dell'Annulla.
    d = await leggi(false);
  } catch {
    el.innerHTML = '';
    return true;
  }
  if (!el.isConnected) return true;
  assicuraStile();
  // Come nello schizzo della Home allargata (Designer, 10/12/2026 10:35 e
  // 10:42): area · argomento sopra, la domanda intera, «Riservata» e
  // «Consigliata: …» sotto; a destra la scadenza («entro l'11/12», «scaduta
  // l'08/12» in ambra con l'icona) o, senza scadenza, l'età («da 3 giorni»,
  // rossa oltre i 7 giorni).
  const ora = Date.now();
  el.innerHTML = riquadroRiepilogo({
    id: 'dec-home',
    titolo: 'Decisioni da prendere',
    tutte: ROTTA,
    sempreTutte: true,
    righe: d.aperte.map(v => {
      const c = consigliataDi(v);
      const sc = scadenzaIn(v, ora);
      return {
        href: `${ROTTA}/scheda?id=${v.id}`,
        sopra: testaDi(v),
        titolo: v.domanda,
        riservata: Boolean(v.riservata),
        sotto: c ? `Consigliata: ${c.testo}` : '',
        giorni: giorniDa(v.chiestaIl),
        ...(sc ? { attesa: sc.scaduta ? `⚠ ${sc.testo}` : sc.testo, livello: sc.scaduta ? 'attenzione' : 'normale' } : {}),
      };
    }),
  });
  return true;
}

export default {
  id: 'decisioni',
  titolo: 'Decisioni',
  descrizione: 'Le decisioni che le aree aspettano da te',
  icona: '🧭',
  visibile,
  inCima,
  zoneDaPc: ['tocca'],
  async perBarra() {
    if (Date.now() - conta.quando > 60000) await rileggiConta();
    return { numero: conta.numero };
  },
  registra(registraRotta) {
    registraRotta(ROTTA, vista);
  },
};
