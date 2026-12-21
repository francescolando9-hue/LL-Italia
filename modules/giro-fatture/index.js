// Modulo «Giro fatture» (dalla 0.71.0): la codifica e l'autorizzazione delle
// fatture passive nell'app, al posto del modulo Excel del giro. Decisioni di
// Francesco del 17/12/2026 22:1x:
//   - la decisione nasce qui e il giro delle Fatture la registra nei suoi CSV:
//     finché non l'ha registrata la fattura è «in registrazione»; se la rifiuta,
//     torna da fare col motivo;
//   - autorizza solo chi supervisiona il modulo («Solo tu, un clic»); chi ha
//     Lavora codifica e basta;
//   - alla chiusura del giro la contabilità riceve la notifica e vede «Da
//     pagare» (modules/giro-fatture/da-pagare.js); la mail la manda il giro;
//   - l'ordine è quello di arrivo nella cartella degli scaricati.
//
// Pagina da PC a tre colonne: l'elenco in ordine di arrivo, la scheda con la
// codifica (commessa, fase, attività, lavorazione) e le scelte, la copia
// leggibile. Tastiera: frecce su e giù per cambiare fattura, Invio per andare
// alla codifica, A autorizza, N non autorizzare, R rinvia, Esc torna all'elenco.
// Le scelte partono subito e la fattura passa alla successiva (invio
// ottimistico): vanno al server una alla volta, nell'ordine; se una non passa
// la fattura torna com'era e l'avviso dice perché, con «Riprova».
import { scappaHtml } from '../../core/impostazioni.js';
import { naviga, ridisegnaRotta } from '../../core/router.js';
import { registrato, moduloAcceso } from '../../core/accesso.js';
import { riquadroRiepilogo } from '../../core/home.js';
import { daPc } from '../../core/schermo.js';
import { CANTIERI } from '../../core/cantieri.js';
import {
  chiama, prepara, invia, fraseDi, FRASI, DA_RIPROVARE, nuovoId, rileggiConta, contaAttuale, ascoltaConta, aggiornaDaFare, euro, giornoIt, oraIt,
} from './servizio.js';

export const ROTTA = '#/giro-fatture';
const e = scappaHtml;
export const BLOCCHI_IN_BLOCCO = ['APreautorizzata', 'ProposteUnivoche', 'PreautorizzateBCD'];
export const BLOCCO_MAX = 60;
// I nomi dei gruppi a video (Designer, 19/12/2026, n. 57; correzioni delle Fatture, 19/12/2026 16:35).
// La lista tiene i suoi valori: qui si traducono, in un posto solo. Le lettere B, C, D e la
// famiglia stanno nel riquadro «Per l'ufficio» della scheda. L'ordine delle chiavi è quello dell'elenco.
export const NOMI_BLOCCHI = {
  PreautorizzateBCD: 'Pronte da autorizzare',
  APreautorizzata: 'Conferma la codifica',
  ProposteUnivoche: 'Codifica proposta',
  Eccezioni: 'Da guardare a mano',
  SenzaProposta: 'Senza proposta',
  SenzaFamiglia: 'Fornitore da classificare',
  AAutomatica: 'Autorizzate in automatico',
};
export const ORDINE_BLOCCHI = Object.keys(NOMI_BLOCCHI);
// I nomi della lista, solo per «Per l'ufficio».
const NOMI_LISTA = {
  PreautorizzateBCD: 'preautorizzate B, C, D', APreautorizzata: 'A preautorizzata', ProposteUnivoche: 'proposte univoche',
  Eccezioni: 'eccezioni', SenzaProposta: 'senza proposta', SenzaFamiglia: 'senza famiglia', AAutomatica: 'A automatica',
};
export const TESTI = {
  titolo: 'Giro fatture',
  senzaRegistrazione: 'Il giro delle fatture si lavora da un dispositivo registrato: registralo dalle Impostazioni.',
  senzaGiro: 'Nessun giro aperto.',
  scegli: 'Scegli una fattura dall\'elenco.',
  tutta: 'Una codifica per tutta la fattura',
  perRiga: 'Una codifica per riga',
  // Testi provvisori, da far vedere al Designer prima del rilascio.
  uffNonServe: 'non serve su UFF',
  uffSenza: 'Le spese generali UFF hanno solo la fase: attività e lavorazione non servono.',
  faseNonServe: 'non serve per questa fase',
  faseSenza: 'Acquisto terreno, Extra e Marketing hanno solo la fase: attività e lavorazione non servono.',
  salva: 'Salva la codifica',
  salvaBreve: 'Salva',
  autorizza: 'Autorizza',
  nonAutorizzare: 'Non autorizzare',
  rinvia: 'Rinvia',
  inRegistrazione: 'In registrazione: il giro la scrive al prossimo passaggio.',
  registrata: 'Registrata dal giro.',
  rifiutata: 'Il giro non l\'ha registrata',
  senzaCopia: 'La copia leggibile di questa fattura non c\'è ancora.',
  daTelefono: 'Il giro si fa da PC: qui vedi a che punto è.',
  annulla: 'Annulla',
  commessaIgnota: 'Commessa non presente nell\'elenco: avvisa Francesco Lando.',
  righeDiverse: '— righe diverse —',
  proposta: 'proposta',
  autorizzaTutte: 'Autorizza tutte',
  confermaTutte: 'Conferma tutte',
  nonRegistrata: 'Non registrata',
  // B2 (21/12/2026): testi da far vedere al Designer prima del rilascio.
  dubbi: 'Da guardare',
  nessunDubbio: 'Nessun dubbio: la proposta del giro è completa.',
  // Una frase sola, in alto, secondo lo stato vero della codifica (Designer, 21/12/2026 20:59).
  solaLettura: 'Codifica già decisa: scegli solo se autorizzarla.',
  letturaIncompleta: 'La codifica non è ancora arrivata dal giro: puoi solo non autorizzare o rinviare.',
};
// Dopo A, N e R la scelta resta in attesa per questo tempo, con «Annulla» (Designer,
// 18/12/2026): annullata non parte niente; poi va al server come sempre.
export const ANNULLA_MS = 6000;
const FRASI_FATTO = { Autorizzata: 'Autorizzata', NonAutorizzata: 'Non autorizzata', Rinviata: 'Rinviata' };
// Le commesse del menù: i cantieri dell'app, le spese generali e quelle proposte o già scritte
// per la fattura; «Altra commessa…» per un codice fuori elenco.
export const ALTRA_COMMESSA = '__altra';
const SPESE_GENERALI = { codice: 'UFF', etichetta: 'UFF - spese generali' };

function assicuraStile() {
  if (!document.getElementById('stile-giro-fatture')) {
    const l = document.createElement('link');
    l.id = 'stile-giro-fatture';
    l.rel = 'stylesheet';
    l.href = './modules/giro-fatture/giro-fatture.css';
    document.head.appendChild(l);
  }
}

// --- Parole --------------------------------------------------------------------------
export function testoDecisione(f) {
  switch (f.decisione) {
    case 'Autorizzata': return 'Autorizzata';
    case 'AutorizzataAutomatica': return 'Autorizzata dal giro';
    case 'NonAutorizzata': return 'Non autorizzata';
    case 'Rinviata': return 'Rinviata';
    default: return f.codificata ? 'Codificata' : 'Da fare';
  }
}
const classeDecisione = f => ({
  Autorizzata: 'gf-ok', AutorizzataAutomatica: 'gf-ok', NonAutorizzata: 'gf-no', Rinviata: 'gf-rinvio',
}[f.decisione] || (f.codificata ? 'gf-codificata' : 'gf-dafare'));
// Le famiglie delle Fatture, accorciate (Designer, 20/12/2026): solo nel riquadro «Per l'ufficio».
const FAMIGLIE = { A: 'A · appaltatori a SAL', B: 'B · materiali con bolla', C: 'C · misti con ritiri al banco', D: 'D · senza SAL né bolla' };
const nomeFamiglia = x => (x ? `Famiglia ${FAMIGLIE[String(x).trim().charAt(0).toUpperCase()] || x}` : '—');
const nomeBlocco = b => NOMI_BLOCCHI[b] || b || 'Altre';

// --- Proposta e dubbi (B2, Francesco 21/12/2026: «le fatture del giro dovrebbero essere portate come
// i sal, ovvero con già una proposta di codifica e con i dubbi segnalati») ---------------------------
// Fonte: ritorno delle Fatture del 21/12/2026 17:12. La proposta per riga arriva dal giro (VistaRigheGiro:
// commessa, fase, attività, lavorazione, FonteProposta, Colore, Motivo) e riempie già i campi; a video
// restano in evidenza solo i dubbi, con la causa in parole semplici.
// Nel gruppo «Da guardare a mano» (Eccezioni) la codifica è già decisa: si mostra in sola lettura e si
// sceglie solo Autorizza, Non autorizzare o Rinvia.
export const BLOCCHI_SOLO_AUTORIZZA = ['Eccezioni'];
// Da dove viene la proposta, in parole (FonteProposta). Una fonte che non è qui si scrive com'è.
export const FONTI_PROPOSTA = {
  SerieSal: 'dai SAL del fornitore',
  Indirizzo: 'dall\'indirizzo di consegna',
  UltimaCodifica: 'dall\'ultima codifica dello stesso fornitore',
  StoriaConsuntivo: 'dal consuntivo storico',
  Ordine: 'dall\'ordine',
  Bolla: 'dalla bolla',
  Utenza: 'dall\'utenza',
  Sede: 'dalla sede',
  Contabilita: 'dalla contabilità',
  Registro: 'dalla codifica già decisa',
  Decisa: 'dalla codifica già decisa',
};
const senzaProposta = r => !r.proposta || !r.proposta.fonte || r.proposta.fonte === 'Nessuna';
const COLORI_DUBBIO = { rosso: 'In rosso', giallo: 'In giallo' };
// «righe 1, 4 e 7» / «riga 3».
const elencoRighe = ns => (ns.length === 1 ? `riga ${ns[0]}` : `righe ${ns.slice(0, -1).join(', ')} e ${ns[ns.length - 1]}`);
// Il perché del gruppo, dal testo del giro (MotivoBlocco): i due casi noti delle Eccezioni si dicono in
// parole, corte (il dettaglio del giro resta in «Per l'ufficio»); gli altri restano come li scrive il giro.
export function motivoInParole(m) {
  const t = String(m || '').trim();
  if (!t) return '';
  if (/^aperta, fuori dal giro/i.test(t)) return 'Fattura aperta rimasta fuori dai giri di prima.';
  if (/^codificata, autorizzazione da decidere/i.test(t)) return 'Già codificata: manca solo l\'autorizzazione.';
  return t;
}
// Un testo che parla di righe riguarda una riga: il suo posto è sulla riga, non nel riquadro.
const RIGUARDA_RIGHE = /\b(riga|righe)\b/i;
// Al massimo 8 parole (Designer, 21/12/2026 20:59); più lungo: '' e il dubbio si conta nel rimando a «Per l'ufficio».
export const PAROLE_DUBBIO = 8;
export function breve(t) {
  const x = String(t || '').trim().replace(/[.\s]+$/, '');
  return x.split(/\s+/).length <= PAROLE_DUBBIO ? `${x}.` : '';
}
// I dubbi lunghi in una frase sola (Designer, 21/12/2026 21:09: virgolette solo attorno al nome della voce).
export function fraseDubbiLunghi(n) {
  return n === 1 ? 'Un dubbio del giro: leggilo in «Per l\'ufficio».' : `${n} dubbi del giro: leggili in «Per l'ufficio».`;
}
// I dubbi della fattura aperta, nell'ordine in cui vanno guardati. Ognuno: { tipo, testo }.
export function dubbiDi(s) {
  if (!s) return [];
  const f = s.fattura;
  const righe = s.righe || [];
  // Designer, 21/12/2026 20:59: nel riquadro niente motivi ripetuti. Ciò che riguarda una riga sta sulla riga (pallino,
  // motivo, menù vuoti); restano i dubbi della fattura, in una frase di 8 parole al massimo. Un testo del giro più
  // lungo si legge intero in «Per l'ufficio».
  const out = [];
  // Un dubbio lungo non si scrive qui: si conta, e i lunghi stanno in una frase sola al posto del primo.
  let lunghi = 0;
  const metti = (tipo, t) => {
    const b = breve(t);
    if (b) out.push({ tipo, testo: b });
    else if (lunghi++ === 0) out.push({ tipo: 'rimando', testo: '' });
  };
  const perche = motivoInParole(f.motivoBlocco);
  if (perche && !RIGUARDA_RIGHE.test(perche)) metti('motivo', perche);
  if (!String(f.famiglia || '').trim()) out.push({ tipo: 'famiglia', testo: 'Fornitore non ancora classificato.' });
  if (f.daGuardare && !RIGUARDA_RIGHE.test(f.daGuardare)) metti('guardare', f.daGuardare);
  if (lunghi) out.find(d => d.tipo === 'rimando').testo = fraseDubbiLunghi(lunghi);
  if (righe.length && righe.every(senzaProposta)) out.push({ tipo: 'senza-proposta', testo: 'Nessuna proposta di codifica dal giro.' });
  // Rosso e giallo: pallino e motivo stanno sulla riga; qui solo una frase corta che le richiama, il rosso prima
  // (Responsabile App, 21/12/2026 20:34, scelta a: lo stesso dato non compare due volte, il riquadro si accorcia).
  const colori = ['rosso', 'giallo'].map(c => [c, righe.filter(x => x.colore === c).map(x => x.numeroLinea)]).filter(([, ns]) => ns.length);
  if (colori.length) {
    const parti = colori.map(([c, ns]) => `${COLORI_DUBBIO[c]} ${ns.length === 1 ? 'la' : 'le'} ${elencoRighe(ns)}`);
    out.push({ tipo: 'colori', testo: `${parti.join(', ').replace(', In giallo', ', in giallo')}.` });
  }
  return out;
}
// Da dove viene la proposta: «Proposta del giro dall'ordine.» o, con più fonti, ognuna con le sue righe.
export function fraseFonte(s) {
  const righe = ((s && s.righe) || []).filter(r => !senzaProposta(r));
  if (!righe.length) return '';
  const per = new Map();
  for (const r of righe) {
    const k = r.proposta.fonte;
    if (!per.has(k)) per.set(k, []);
    per.get(k).push(r.numeroLinea);
  }
  const parola = k => FONTI_PROPOSTA[k] || `da ${k}`;
  if (per.size === 1 && righe.length === s.righe.length) return `Proposta del giro ${parola([...per.keys()][0])}.`;
  return `Proposta del giro ${[...per].map(([k, ns]) => `${parola(k)} (${elencoRighe(ns)})`).join(', ')}.`;
}
// Una codifica completa? Francesco, 18/12/2026 12:5x: «Sempre sui cantieri, UFF esclusa». Su UFF
// solo la fase, senza attività né lavorazione (skill, codifica-costi.md); sui cantieri fase,
// attività e lavorazione. Stessa regola in funzioni/src/giro-fatture.js (codificaBuona).
// Le fasi di UFF sono quelle di ambito «generale» del master (oggi gen, tec, cespiti), che arrivano
// con le scelte (`fasiGenerali`): non sono scritte qui, e sui cantieri non si offrono (Francesco,
// 23/11/2026, «fase cespiti in UFF»; ritorno delle Fatture del 18/12/2026 15:18).
const fasiGeneraliDi = () => (st.scelte && st.scelte.fasiGenerali) || [];
const speseGenerali = c => Boolean(c) && c.commessa === SPESE_GENERALI.codice;
// Francesco, 18/12/2026 13:11 («Solo la fase»): sui cantieri Acquisto terreno, Extra e Marketing
// hanno la sola fase, come UFF. Stessa lista in funzioni/src/giro-fatture.js (FASI_SENZA_ATTIVITA).
export const FASI_SENZA_ATTIVITA = ['Acquisto terreno', 'Extra', 'Marketing'];
const faseSenzaAttivita = c => Boolean(c) && !speseGenerali(c) && FASI_SENZA_ATTIVITA.includes(c.fase);
const completa = c => Boolean(c && c.commessa && c.fase && (speseGenerali(c)
  ? fasiGeneraliDi().includes(c.fase) && !c.attivita && !c.lavorazione
  : FASI_SENZA_ATTIVITA.includes(c.fase) ? !c.attivita && !c.lavorazione : c.attivita && c.lavorazione));
// Le fasi del menù: quelle di ambito generale solo su UFF, le altre solo sui cantieri.
export const fasiPer = (c, fasi, generali = fasiGeneraliDi()) => fasi.filter(f => generali.includes(f) === speseGenerali(c));
const uguali = (a, b) => completa(a) && completa(b) && a.commessa === b.commessa && a.fase === b.fase && a.attivita === b.attivita && a.lavorazione === b.lavorazione;
export const COMMESSA = /^[A-Z0-9][A-Z0-9.]{1,9}$/;

// --- Stato della pagina (solo in memoria) -------------------------------------------
const st = {
  dati: null,        // la risposta di `giro`
  scelte: null,      // fasi, attività, lavorazioni
  chiave: '',        // la fattura aperta
  scheda: null,      // la risposta di `scheda`
  modo: 'tutta',     // 'tutta' | 'riga'
  bozza: null,       // la codifica a video: { 0: {...} } oppure { n: {...} }
  filtro: 'da-fare', // 'da-fare' | 'tutte'
  bloccoGruppo: '',  // il gruppo del pannello «Autorizza tutte»
  pannello: '',      // '' | 'blocco' | 'chiudi' | 'straordinario' | 'no' | 'rinvio'
  avvisi: [],        // [{ id, err, riprova }]
  pdf: { chiave: '', url: '', stato: '' },
  sospesa: null,     // la scelta in attesa con «Annulla»: { passo, prima, frase, chiave, bozza, modo, timer }
  proposto: {},      // i campi ancora quelli proposti dal giro e non toccati: { numeroLinea: Set(campi) } (n. 58)
  misto: {},         // i campi dove le righe non coincidono, passando a «tutta la fattura»: { 0: Set(campi) }
  altra: {},         // le righe con «Altra commessa…»: { numeroLinea: true }
  ripristina: null,  // la bozza da rimettere dopo «Annulla»: { chiave, bozza, modo }
  elencoChiuso: false, // n. 75: sotto i 1.700 px, aperta una fattura, l'elenco è una striscia di 56 px
};
let turno = 0;
let elPagina = null;

// --- La coda degli invii (uno alla volta, nell'ordine) ------------------------------
const coda = [];
let inCorso = false;
async function svuotaCoda() {
  if (inCorso) return;
  inCorso = true;
  while (coda.length) {
    const passo = coda.shift();
    try {
      const r = await passo.fai();
      // Il primo salvataggio riuscito toglie l'errore della fattura (n. 56).
      if (passo.chiave) st.avvisi = st.avvisi.filter(a => !(a.sulComando && a.chiave === passo.chiave));
      if (passo.dopo) passo.dopo(r);
    } catch (errore) {
      const err = passo.traduci ? passo.traduci(errore) : errore;
      if (passo.annulla) passo.annulla(err);
      // L'errore di una scelta sulla fattura sta sotto la barra della scheda, mai in testa alla pagina
      // (Designer, n. 55): senza il nome della fattura, perché la scheda è quella.
      st.avvisi.push({ id: nuovoId(), err, riprova: DA_RIPROVARE.includes(err.caso) ? passo : null, cosa: passo.chiave ? '' : passo.cosa, chiave: passo.chiave || '', sulComando: Boolean(passo.chiave) });
    }
    disegna();
  }
  inCorso = false;
  rileggiConta(haModuli);
}
function accoda(passo) {
  coda.push(passo);
  svuotaCoda();
}
// La scelta in attesa parte (alla scadenza, a una scelta nuova, al blocco, alla chiusura).
function mandaSospesa() {
  const s = st.sospesa;
  if (!s) return;
  clearTimeout(s.timer);
  st.sospesa = null;
  accoda(s.passo);
}
function sospendi(passo, prima, frase) {
  mandaSospesa();
  const s = {
    passo, prima, frase, chiave: prima.chiave, bozza: st.bozza, modo: st.modo, pronta: !passo.preparata,
    timer: setTimeout(() => { mandaSospesa(); disegna(); }, ANNULLA_MS),
  };
  st.sospesa = s;
  // La riga con «Annulla» compare quando la richiesta è già firmata: da lì in poi, chiudere la
  // pagina la manda subito (mandaSubito); prima passano solo i millisecondi della firma.
  if (passo.preparata) passo.preparata.then(() => { s.pronta = true; if (st.sospesa === s) disegna(); });
}
// La pagina si chiude o si nasconde: la scelta in attesa parte adesso, con la richiesta già
// firmata e `keepalive`, così il browser la porta a termine anche a pagina chiusa.
function mandaSubito() {
  const s = st.sospesa;
  if (!s) return;
  if (s.passo.subito && s.passo.subito()) {
    clearTimeout(s.timer);
    st.sospesa = null;
    return;
  }
  mandaSospesa();
}
function annullaSospesa() {
  const s = st.sospesa;
  if (!s) return;
  clearTimeout(s.timer);
  st.sospesa = null;
  sostituisci(s.prima);
  st.ripristina = { chiave: s.chiave, bozza: s.bozza, modo: s.modo };
  st.scheda = null;
  st.chiave = '';
  apri(s.chiave, false);
}
if (typeof window !== 'undefined' && !window.__giroFattureSospesa) {
  window.__giroFattureSospesa = true;
  window.addEventListener('pagehide', () => mandaSubito());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') mandaSubito(); });
  // Si cambia pagina nell'app: la scelta parte subito, non allo scadere dei 6 secondi.
  window.addEventListener('hashchange', () => { if (!location.hash.startsWith(ROTTA)) mandaSospesa(); });
}

// --- Letture -------------------------------------------------------------------------
async function caricaGiro({ tieniScelta = true } = {}) {
  const d = await chiama('giro');
  st.dati = d;
  // I numeri si contano qui, sulle fatture: la funzione non conta le codificate né separa chi codifica da chi autorizza.
  d.numeri = contatori(d.fatture);
  if (!tieniScelta || !d.fatture.some(f => f.chiave === st.chiave)) {
    const prima = elencoVisibile()[0];
    st.chiave = prima ? prima.chiave : '';
    st.scheda = null;
  }
  return d;
}
async function caricaScelte() {
  if (!st.scelte) st.scelte = await chiama('scelte');
  return st.scelte;
}
async function caricaScheda(chiave) {
  const s = await chiama('scheda', { chiave });
  if (chiave !== st.chiave) return null;
  st.scheda = s;
  preparaBozza();
  st.altra = {};
  if (st.ripristina && st.ripristina.chiave === chiave) {
    st.bozza = st.ripristina.bozza;
    st.modo = st.ripristina.modo;
  }
  st.ripristina = null;
  return s;
}

// La bozza di codifica dalla scheda: quella registrata o in registrazione, se no la proposta.
function preparaBozza() {
  const s = st.scheda;
  if (!s) { st.bozza = null; return; }
  const per = {};
  st.proposto = {};
  st.misto = {};
  for (const r of s.righe) {
    const base = r.codifica || r.proposta || {};
    per[r.numeroLinea] = { commessa: base.commessa || '', fase: base.fase || '', attivita: base.attivita || '', lavorazione: base.lavorazione || '' };
    // «proposta»: il valore viene dal giro e nessuno l'ha toccato né salvato.
    if (!r.codifica && r.proposta) st.proposto[r.numeroLinea] = new Set(CAMPI.filter(k => per[r.numeroLinea][k]));
  }
  const valori = Object.values(per);
  const tutteUguali = valori.length > 0 && valori.every(v => uguali(v, valori[0]));
  const tutteVuote = valori.every(v => !v.commessa && !v.fase && !v.lavorazione);
  st.modo = tutteUguali || tutteVuote || valori.length === 1 ? 'tutta' : 'riga';
  st.bozza = st.modo === 'tutta' ? { 0: { ...(valori[0] || { commessa: '', fase: '', attivita: '', lavorazione: '' }) } } : per;
  // In una codifica per tutta la fattura il segno vale per la fattura intera (riga 0).
  if (st.modo === 'tutta') {
    const prime = st.proposto[s.righe[0] && s.righe[0].numeroLinea];
    st.proposto = prime ? { 0: new Set(prime) } : {};
  }
}
const CAMPI = ['commessa', 'fase', 'attivita', 'lavorazione'];
const eProposto = (n, campo) => Boolean(st.proposto[n] && st.proposto[n].has(campo));
// Il campo toccato (o salvato) non è più «proposta».
const tolgoProposta = (n, campo) => { if (st.proposto[n]) st.proposto[n].delete(campo); };

// La codifica da mandare, o null se a video è uguale a quella già scritta.
function codificaDaMandare() {
  const s = st.scheda;
  if (!s || !st.bozza) return null;
  const lista = st.modo === 'tutta'
    ? [{ numeroLinea: 0, ...st.bozza[0] }]
    : s.righe.map(r => ({ numeroLinea: r.numeroLinea, ...st.bozza[r.numeroLinea] }));
  const giaScritta = s.righe.every(r => r.codifica && uguali(r.codifica, st.modo === 'tutta' ? st.bozza[0] : st.bozza[r.numeroLinea]));
  return giaScritta ? null : lista;
}
// Una commessa scritta a mano si controlla sull'elenco delle commesse del gruppo (dalla funzione,
// `scelte`) e su quelle proposte o già scritte per la fattura (decisione del Responsabile App,
// 18/12/2026): un codice inventato non si salva. Il server fa lo stesso controllo.
function commessaNota(codice) {
  if (!codice) return true;
  const elenco = (st.scelte && st.scelte.commesse) || [];
  return elenco.includes(codice) || commesseDelMenu(null).some(x => x.valore === codice);
}
const bozzaCompleta = () => Boolean(st.bozza && Object.values(st.bozza).length && Object.values(st.bozza).every(c => completa(c) && COMMESSA.test(c.commessa) && commessaNota(c.commessa)));

// --- Elenco --------------------------------------------------------------------------
// I gruppi nell'ordine dell'elenco (ORDINE_BLOCCHI, poi gli altri), dentro ogni gruppo per numero
// crescente (Designer, n. 57: «105 dopo 104 si spiega da sé»).
const perNumero = (a, b) => String(a.numero).localeCompare(String(b.numero), 'it', { numeric: true });
export function gruppiDi(fatture) {
  const chiavi = [...new Set(fatture.map(f => f.blocco || ''))];
  const rango = b => { const i = ORDINE_BLOCCHI.indexOf(b); return i < 0 ? ORDINE_BLOCCHI.length : i; };
  chiavi.sort((a, b) => rango(a) - rango(b) || String(a).localeCompare(String(b), 'it'));
  return chiavi.map(b => ({ b, fatture: fatture.filter(f => (f.blocco || '') === b).sort(perNumero) }));
}
const tuttiInOrdine = () => gruppiDi((st.dati && st.dati.fatture) || []).flatMap(g => g.fatture);
// «Autorizza tutte» solo nelle «Pronte da autorizzare»; «Conferma tutte» negli altri due gruppi in blocco.
const paroleBlocco = b => (b === 'PreautorizzateBCD' ? TESTI.autorizzaTutte : TESTI.confermaTutte);
const daMostrare = f => st.filtro === 'tutte' || f.daFare || f.registrazione === 'rifiutata';
function elencoVisibile() {
  return tuttiInOrdine().filter(daMostrare);
}
// Le tre pile che si possono autorizzare in blocco (quelle col «Autorizza tutte» nella testata).
const inBloccoDi = b => ((st.dati && st.dati.fatture) || []).filter(f => f.blocco === b && f.daFare);
function rigaElenco(f) {
  const scelta = f.chiave === st.chiave;
  const stato = f.registrazione === 'in-registrazione' ? '<span class="gf-reg" title="In registrazione">⟳</span>' : f.registrazione === 'rifiutata' ? `<span class="gf-rif" title="Non registrata dal giro">${e(TESTI.nonRegistrata)}</span>` : '';
  // Due righe (Designer, n. 75): fornitore e importo; numero e società, a destra lo stato. La data sta nella scheda.
  return `<li><button type="button" class="gf-riga${scelta ? ' gf-scelta' : ''}" data-chiave="${e(f.chiave)}" aria-current="${scelta ? 'true' : 'false'}">
    <span class="gf-riga-testa"><span class="gf-fornitore">${e(f.fornitore)}</span><span class="gf-totale">${e(euro(f.totale))}</span></span>
    <span class="gf-riga-sotto"><span class="gf-riga-numero">${e(f.numero)} · ${e(f.societa)}</span>
      <span class="gf-stato ${classeDecisione(f)}">${stato}${e(testoDecisione(f))}</span></span>
  </button></li>`;
}
// Un gruppo: testata alta 56 col nome e il numero; «Autorizza tutte» solo dove si può (n. 57).
function vistaGruppo(g) {
  const nome = nomeBlocco(g.b);
  const pile = BLOCCHI_IN_BLOCCO.includes(g.b) ? inBloccoDi(g.b).length : 0;
  const puoi = pile > 0 && Boolean(st.dati && st.dati.autorizza && st.dati.giro && st.dati.giro.aperto);
  // «Autorizzate in automatico»: solo da vedere, testata chiusa all'ingresso, si apre al tocco (Designer, 20/12/2026).
  if (g.b === 'AAutomatica') {
    return `<details class="gf-gruppo-elenco gf-gruppo-chiuso" data-blocco="${e(g.b)}"><summary class="gf-gruppo-testa"><h3>${e(nome)} · ${g.fatture.length}</h3><span class="gf-gruppo-freccia" aria-hidden="true">›</span></summary>
      <ul class="gf-elenco">${g.fatture.map(rigaElenco).join('')}</ul></details>`;
  }
  return `<section class="gf-gruppo-elenco" data-blocco="${e(g.b)}" aria-label="${e(nome)}">
    <header class="gf-gruppo-testa"><h3>${e(nome)} · ${g.fatture.length}</h3>${puoi
    ? `<button type="button" class="btn btn-secondario btn-piccolo gf-blocco-gruppo" data-blocco="${e(g.b)}" ${st.pannello ? 'disabled' : ''}>${e(paroleBlocco(g.b))} · ${pile}</button>` : ''}</header>
    <ul class="gf-elenco">${g.fatture.map(rigaElenco).join('')}</ul></section>`;
}

// Un pannello sopra le colonne è aperto: i pulsanti in testa si spengono (Designer, 18/12/2026).
const pannelloGrande = () => st.pannello === 'blocco' || st.pannello === 'chiudi' || st.pannello === 'straordinario';
function testa() {
  const d = st.dati;
  const g = d && d.giro;
  const n = (d && d.numeri) || {};
  const autorizza = Boolean(d && d.autorizza);
  const chiusura = d && d.richieste ? d.richieste.find(r => r.tipo === 'ChiudiGiro' && g && r.idGiro === g.id) : null;
  const straord = d && d.richieste ? d.richieste.find(r => r.tipo === 'GiroStraordinario' && (r.stato === 'Nuova' || r.stato === 'Presa')) : null;
  const infoGiro = g
    ? `${g.tipo === 'Straordinario' ? 'Giro straordinario' : 'Giro settimanale'} aperto ${e(oraIt(g.apertoIl))}${g.aggiornatoIl ? ` · aggiornato ${e(oraIt(g.aggiornatoIl))}` : ''}${g.aperto ? '' : ` · <strong>chiuso ${e(oraIt(g.chiusoIl))}</strong>`}`
    : e(TESTI.senzaGiro);
  const pulsanti = autorizza && g && g.aperto ? `
      <button type="button" class="btn btn-primario btn-piccolo" id="gf-chiudi" ${(chiusura && chiusura.stato !== 'Errore' && chiusura.stato !== 'Rifiutata') || pannelloGrande() ? 'disabled' : ''}>Chiudi il giro</button>` : '';
  const straordinario = autorizza ? `<button type="button" class="btn btn-secondario btn-piccolo" id="gf-straordinario" ${straord || pannelloGrande() ? 'disabled' : ''}>Giro straordinario</button>` : '';
  const richiesta = r => (r ? `<p class="gf-richiesta tenue" data-richiesta="${e(r.tipo)}" data-stato="${e(r.stato)}">${r.tipo === 'ChiudiGiro' ? 'Chiusura' : 'Giro straordinario'} chiesta ${e(oraIt(r.quando))}: ${e({
    Nuova: 'in attesa del giro', Presa: 'il giro ci sta lavorando', Fatta: 'fatta', Rifiutata: 'rifiutata', Errore: 'non riuscita',
  }[r.stato] || r.stato)}${r.esito ? ` · ${e(r.esito)}` : ''}</p>` : '');
  const cella = (etichetta, valore, id) => `<span class="gf-numero" data-numero="${id}"><span class="gf-et">${e(etichetta)}</span> <strong>${valore || 0}</strong></span>`;
  const op = o => `<span class="gf-op" aria-hidden="true">${o}</span>`;
  return `<header class="gf-testa">
    <div class="gf-testa-riga">
      <span class="gf-info tenue" id="gf-info">${infoGiro}</span>
      <span class="gf-pulsanti">${pulsanti}${straordinario}</span>
    </div>
    <div class="gf-testa-riga">
      <div class="gf-numeri" role="group" aria-label="Numeri del giro">
        ${equazione(n, cella, op)}
      </div>
      <label class="gf-filtro">Mostra <select id="gf-filtro" class="gf-menu">
        <option value="da-fare"${st.filtro === 'da-fare' ? ' selected' : ''}>da fare</option>
        <option value="tutte"${st.filtro === 'tutte' ? ' selected' : ''}>tutte</option>
      </select></label>
    </div>
    ${richiesta(chiusura)}${richiesta(straord)}
  </header>`;
}

// I numeri sono un'equazione (Designer, n. 53; la somma deve sempre tornare):
//   Fatture = Da codificare + Da autorizzare + Autorizzate (anche dal giro) + Non autorizzate + Rinviate.
// Dopo il filo: «di cui in registrazione» (la decisione dell'app che il giro non ha ancora recepito, parte
// di Autorizzate, Non autorizzate o Rinviate). Una decisione che il giro ha rifiutato (Rifiutata) torna
// nel gruppo e nell'addendo di prima: la riga porta la pillola «Non registrata», non un numero a parte.
function equazione(n, cella, op) {
  return `${cella('Fatture', n.fatture, 'fatture')}${op('=')}${cella('Da codificare', n.daCodificare, 'da-codificare')}${op('+')}${cella('Da autorizzare', n.codificate, 'codificate')}${op('+')}${cella('Autorizzate', n.autorizzate, 'autorizzate')}${op('+')}${cella('Non autorizzate', n.nonAutorizzate, 'non-autorizzate')}${op('+')}${cella('Rinviate', n.rinviate, 'rinviate')}
        <span class="gf-filo" aria-hidden="true"></span>${cella('di cui in registrazione', n.inRegistrazione, 'in-registrazione')}`;
}

function avvisi() {
  return st.avvisi.filter(a => !a.sulComando).map(a => {
    const giallo = a.frase || DA_RIPROVARE.includes(a.err.caso);
    return `<div class="avviso ${giallo ? 'avviso-attenzione' : 'avviso-errore'} gf-avviso" role="alert" data-caso="${e(a.err.caso || 'inatteso')}" data-avviso="${e(a.id)}">
      <span>${a.cosa ? `${e(a.cosa)}: ` : ''}${e(a.frase || fraseDi(a.err))}</span>
      ${a.riprova ? '<button type="button" class="btn btn-secondario btn-piccolo gf-riprova">Riprova</button>' : ''}
      <button type="button" class="btn btn-piccolo gf-chiudi-avviso" aria-label="Chiudi l'avviso">×</button></div>`;
  }).join('');
}

// --- Scheda --------------------------------------------------------------------------
function opzioni(valori, scelto, vuoto = '—') {
  return `<option value="">${e(vuoto)}</option>${valori.map(v => `<option value="${e(v.valore)}"${v.valore === scelto ? ' selected' : ''}${v.titolo ? ` title="${e(v.titolo)}"` : ''}>${e(v.testo)}</option>`).join('')}`;
}
// Le commesse per il menù della fattura aperta.
function commesseDelMenu(c) {
  const voci = new Map([...CANTIERI, SPESE_GENERALI].map(x => [x.codice, x.etichetta]));
  const s = st.scheda;
  const altre = [
    ...(s ? s.righe.flatMap(r => [r.proposta && r.proposta.commessa, r.codifica && r.codifica.commessa]) : []),
    ...(s ? s.storia.map(x => x.commessa) : []),
    c && c.commessa,
  ].filter(Boolean);
  for (const k of altre) if (!voci.has(k)) voci.set(k, k);
  return [...voci.entries()].sort((a, b) => a[0].localeCompare(b[0], 'it')).map(([valore, testo]) => ({ valore, testo }));
}
// Le etichette dei quattro campi, sopra la codifica unica o in testa alle righe.
const ETICHETTE = [['commessa', 'Commessa'], ['fase', 'Fase'], ['attivita', 'Attività'], ['lavorazione', 'Lavorazione']];
// «Fase · proposta»: la parola dopo il punto in 15 `app-testo-2` (n. 58).
const etichettaCampo = (t, proposta) => `${e(t)}${proposta ? ` <span class="gf-proposta">· ${e(TESTI.proposta)}</span>` : ''}`;
function intestazioneCodifica() {
  // Per riga l'intestazione dice «proposta» se lo sono tutte le righe.
  const tutte = campo => Boolean(st.scheda) && st.scheda.righe.length > 0 && st.scheda.righe.every(r => eProposto(r.numeroLinea, campo));
  return `<span class="gf-griglia gf-codifica-intesta" aria-hidden="true">${ETICHETTE.map(([k, t]) => `<span class="gf-etichetta">${etichettaCampo(t, tutte(k))}</span>`).join('')}</span>`;
}
// La prima voce di un menù vuoto: dove le righe non coincidono dice «— righe diverse —» (n. 58).
const vuotoDi = (n, campo, normale) => (st.misto[n] && st.misto[n].has(campo) ? TESTI.righeDiverse : normale);
function controlliCodifica(n, c, disabilitato, { etichette = false } = {}) {
  const s = st.scelte || { fasi: [], attivita: [], lavorazioni: [] };
  const att = s.attivita.filter(a => a.fase === c.fase);
  const lav = s.lavorazioni.filter(l => l.fase === c.fase && l.attivita === c.attivita);
  const dis = disabilitato ? ' disabled' : '';
  const man = campo => (mancaOra.has(`${n}:${campo}`) ? ' gf-manca-campo' : '');
  const lavScelta = lav.find(l => l.codice === c.lavorazione);
  const ignota = st.altra[n] && c.commessa && !commessaNota(c.commessa);
  const commessa = st.altra[n]
    ? `<input class="gf-campo-testo gf-commessa${man('commessa')}" data-campo="commessa" value="${e(c.commessa)}" placeholder="codice commessa" maxlength="10" autocomplete="off" spellcheck="false" aria-label="Commessa"${ignota ? ` aria-invalid="true" aria-describedby="gf-ignota-${n}"` : ''}${dis}>${ignota ? `<span class="gf-errore-campo" id="gf-ignota-${n}" role="alert">${e(TESTI.commessaIgnota)}</span>` : ''}`
    : `<select class="gf-menu${man('commessa')}" data-campo="commessa" aria-label="Commessa"${dis}>${opzioni(commesseDelMenu(c), c.commessa, vuotoDi(n, 'commessa', 'commessa'))}<option value="${ALTRA_COMMESSA}">Altra commessa…</option></select>`;
  const campi = {
    commessa,
    fase: `<select class="gf-menu${man('fase')}" data-campo="fase" aria-label="Fase"${dis}>${opzioni(fasiPer(c, s.fasi).map(f => ({ valore: f, testo: f })), c.fase, vuotoDi(n, 'fase', 'fase'))}</select>`,
    attivita: `<select class="gf-menu${man('attivita')}" data-campo="attivita" aria-label="Attività"${dis}>${opzioni(att.map(a => ({ valore: a.nome, testo: a.nome })), c.attivita, vuotoDi(n, 'attivita', 'attività'))}</select>`,
    lavorazione: `<select class="gf-menu${man('lavorazione')}" data-campo="lavorazione" aria-label="Lavorazione"${lavScelta ? ` title="${e(lavScelta.codice)}"` : ''}${dis}>${opzioni(lav.map(l => ({ valore: l.codice, testo: l.nome, titolo: l.codice })), c.lavorazione, vuotoDi(n, 'lavorazione', 'lavorazione'))}</select>`,
  };
  // Su UFF attività e lavorazione non ci sono: i due menù restano a vista, spenti.
  // Lo stesso sui cantieri per Acquisto terreno, Extra e Marketing (Francesco, 18/12/2026 13:11).
  // Designer, 18/12/2026 16:17: il menù spento non ha la freccia (gf-menu-spento); il perché resta
  // nel suggerimento al passaggio del puntatore e arriva a tastiera e lettore di schermo come
  // descrizione del campo (aria-describedby su un testo nascosto), non come testo a vista.
  if (speseGenerali(c) || faseSenzaAttivita(c)) {
    const [breve, perche] = speseGenerali(c) ? [TESTI.uffNonServe, TESTI.uffSenza] : [TESTI.faseNonServe, TESTI.faseSenza];
    const id = `gf-perche-${n}`;
    const spento = (campo, etichetta) => `<select class="gf-menu gf-menu-spento" data-campo="${campo}" aria-label="${etichetta}" disabled title="${e(perche)}" aria-describedby="${id}"><option value="">${e(breve)}</option></select>`;
    campi.attivita = spento('attivita', 'Attività');
    campi.lavorazione = `${spento('lavorazione', 'Lavorazione')}<span id="${id}" hidden>${e(perche)}</span>`;
  }
  return `<span class="gf-griglia gf-codifica" data-linea="${n}">${ETICHETTE.map(([k, t]) => (etichette
    ? `<label class="gf-campo"><span class="gf-etichetta">${etichettaCampo(t, eProposto(n, k))}</span>${campi[k]}</label>`
    : `<span class="gf-campo">${campi[k]}</span>`)).join('')}</span>`;
}
// Le parti della riga sotto il fornitore: ognuna a capo intera, col suo «·» davanti (n. 75).
const partiDati = f => [
  f.societa, f.data ? `del ${giornoIt(f.data)}` : '', f.scadenza ? `scade il ${giornoIt(f.scadenza)}` : '',
  f.arrivoIl ? `arrivata il ${oraIt(f.arrivoIl)}` : '',
].filter(Boolean);
// Cosa manca per salvare: i campi vuoti o non validi, nell'ordine delle righe e dei campi (n. 58).
// Gli errori di una scelta sulla fattura aperta: sotto i comandi, mai in testa alla pagina (n. 55).
function erroriSulComando(chiave) {
  return st.avvisi.filter(a => a.sulComando && a.chiave === chiave).map(a => {
    const giallo = a.frase || DA_RIPROVARE.includes(a.err.caso);
    return `<div class="avviso ${giallo ? 'avviso-attenzione' : 'avviso-errore'} gf-avviso gf-errore-comando" role="alert" data-caso="${e(a.err.caso || 'inatteso')}" data-avviso="${e(a.id)}">
      <span>${e(a.frase || fraseDi(a.err))}</span>
      ${a.riprova ? '<button type="button" class="btn btn-secondario btn-piccolo gf-riprova">Riprova</button>' : ''}</div>`;
  }).join('');
}
const NOMI_CAMPI = { commessa: 'commessa', fase: 'fase', attivita: 'attività', lavorazione: 'lavorazione' };
export function mancanti() {
  if (!st.bozza || !st.scheda) return [];
  const linee = st.modo === 'tutta' ? [[0, st.bozza[0]]] : st.scheda.righe.map(r => [r.numeroLinea, st.bozza[r.numeroLinea]]);
  const manca = [];
  for (const [n, c] of linee) {
    if (!c) continue;
    if (!c.commessa || !COMMESSA.test(c.commessa) || !commessaNota(c.commessa)) manca.push({ n, campo: 'commessa' });
    if (!c.fase || (speseGenerali(c) && !fasiGeneraliDi().includes(c.fase))) manca.push({ n, campo: 'fase' });
    // Su UFF e nelle fasi con la sola fase attività e lavorazione non servono; altrove, anche prima di scegliere la fase, mancano.
    if (!speseGenerali(c) && !faseSenzaAttivita(c)) {
      if (!c.attivita) manca.push({ n, campo: 'attivita' });
      if (!c.lavorazione) manca.push({ n, campo: 'lavorazione' });
    }
  }
  return manca;
}
export function fraseManca(manca) {
  if (!manca.length) return '';
  const voci = manca.map(m => `${NOMI_CAMPI[m.campo]}${st.modo === 'riga' ? ` della riga ${m.n}` : ''}`);
  return `Per salvare ${voci.length === 1 ? 'manca' : 'mancano'}: ${voci.join(', ')}.`;
}
let mancaOra = new Set();
function vistaScheda() {
  const s = st.scheda;
  if (!st.chiave) return `<p class="tenue gf-vuoto">${e(TESTI.scegli)}</p>`;
  if (!s) return '<p class="tenue gf-vuoto" aria-busy="true">Carico la fattura…</p>';
  const f = s.fattura;
  const aperto = Boolean(st.dati && st.dati.giro && st.dati.giro.aperto);
  const decisa = !f.daFare;
  const manca = mancanti();
  // «Da guardare a mano»: la codifica è già decisa, qui si autorizza soltanto (B2).
  const soloLettura = BLOCCHI_SOLO_AUTORIZZA.includes(f.blocco);
  mancaOra = new Set(manca.filter(() => aperto && !decisa && !soloLettura).map(m => `${m.n}:${m.campo}`));
  const blocca = !aperto || soloLettura;
  // Codifica non arrivata in sola lettura: niente menu né intestazione, solo le righe (Designer, 21/12/2026 21:09:
  // un campo che non si può usare non si mostra con l'aspetto di un campo).
  const conMenu = !(soloLettura && manca.length > 0);
  const righe = s.righe.map(r => `<tr data-linea="${r.numeroLinea}">
      <td class="gf-desc">${r.colore ? `<span class="gf-pallino gf-${e(r.colore)}" title="${e(r.motivo)}" aria-label="${e(r.colore)}"></span>` : ''}${e(r.descrizione)}${r.motivo ? `<span class="gf-motivo tenue">${e(r.motivo)}</span>` : ''}</td>
      <td class="gf-num">${e(r.quantita ?? '')} ${e(r.um)}</td>
      <td class="gf-num">${e(euro(r.importo))}</td>
    </tr>${st.modo === 'riga' && conMenu ? `<tr class="gf-riga-codifica"><td colspan="3">${controlliCodifica(r.numeroLinea, st.bozza[r.numeroLinea], blocca)}</td></tr>` : ''}`).join('');
  const intestaRighe = st.modo === 'riga' && conMenu ? `<tr class="gf-intesta-codifica"><th colspan="3">${intestazioneCodifica()}</th></tr>` : '';
  const stato = f.registrazione === 'in-registrazione' ? `<p class="gf-nota-stato" data-registrazione="in">${e(TESTI.inRegistrazione)}</p>`
    : f.registrazione === 'rifiutata' ? `<p class="avviso avviso-attenzione gf-nota-stato" data-registrazione="rifiutata">Non registrata dal giro: ${e(String(f.motivoRifiuto || '').replace(/[.\s]+$/, ''))}. Ripeti la decisione.</p>`
      : f.registrazione === 'registrata' ? `<p class="gf-nota-stato tenue" data-registrazione="si">${e(TESTI.registrata)}</p>` : '';
  const decisione = decisa ? `<p class="gf-decisa ${classeDecisione(f)}" data-decisione="${e(f.decisione)}"><strong>${e(testoDecisione(f))}</strong>${f.decisaDa ? ` da ${e(f.decisaDa)}` : ''}${f.decisaIl ? ` ${e(oraIt(f.decisaIl))}` : ''}${f.motivo ? ` · ${e(f.motivo)}` : ''}${f.nota ? ` · ${e(f.nota)}` : ''}</p>` : '';
  const autorizza = Boolean(s.autorizza);
  // La barra fissa in fondo alla scheda (Designer, 18/12/2026): le quattro scelte su una riga;
  // col motivo o la nota aperti, solo il campo, la conferma e «Annulla».
  const conTesto = st.pannello === 'no' || st.pannello === 'rinvio';
  const scelte = !aperto ? '' : conTesto ? `<div class="gf-scelte gf-scelte-testo" id="gf-pannello-testo">
      <label class="gf-etichetta" for="gf-testo">${st.pannello === 'no' ? 'Perché non la autorizzi' : 'Nota per il rinvio'}</label>
      <textarea id="gf-testo" class="gf-campo-testo" rows="2" maxlength="${st.pannello === 'no' ? 200 : 500}"></textarea>
      <span class="gf-scelte-riga gruppo-pulsanti"><button type="button" class="btn btn-primario btn-piccolo" id="gf-conferma-testo">${st.pannello === 'no' ? 'Non autorizzare' : 'Rinvia'}</button>
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-annulla-testo">Annulla</button></span>
    </div>` : `<div class="gf-scelte">${manca.length && !decisa && !soloLettura ? `<button type="button" class="gf-manca" id="gf-manca">${e(fraseManca(manca))}</button>` : ''}<span class="gf-scelte-riga gruppo-pulsanti">
      ${soloLettura ? '' : `<button type="button" class="btn btn-secondario btn-piccolo" id="gf-salva" title="${e(TESTI.salva)}" ${bozzaCompleta() && codificaDaMandare() ? '' : 'disabled'}>${e(TESTI.salvaBreve)}</button>`}
      ${autorizza ? `<button type="button" class="btn btn-primario btn-piccolo" id="gf-autorizza" ${bozzaCompleta() ? '' : 'disabled'} title="A">${e(TESTI.autorizza)} <kbd>A</kbd></button>
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-no" title="N">${e(TESTI.nonAutorizzare)} <kbd>N</kbd></button>
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-rinvia" title="R">${e(TESTI.rinvia)} <kbd>R</kbd></button>` : ''}
    </span>${erroriSulComando(f.chiave)}</div>`;
  const storia = s.storia.length ? `<details class="gf-storia"><summary>Storia · ${s.storia.length}</summary><ul>${s.storia.map(x => `<li>${e(oraIt(x.quando))} · ${e(x.persona)} · ${x.tipo === 'Codifica'
    ? `codifica ${x.numeroLinea ? `riga ${x.numeroLinea}` : 'di tutta la fattura'}: ${e(x.commessa)} ${e(x.fase)} ${e(x.attivita)} ${e(x.lavorazione)} (${e(x.origine)})`
    : `${e(x.decisione)}${x.motivo ? `: ${e(x.motivo)}` : ''}${x.nota ? `: ${e(x.nota)}` : ''}`} · <span data-recepimento="${e(x.recepimento)}">${e({ Nuova: 'in registrazione', Registrata: 'registrata', Rifiutata: `non registrata: ${x.motivoRifiuto}` }[x.recepimento] || x.recepimento)}</span>${x.giroPrima ? ' · <span class="gf-giro-prima">giro di prima</span>' : ''}</li>`).join('')}</ul></details>` : '';
  return `<article class="gf-fattura" data-chiave="${e(f.chiave)}">
    <header class="gf-testa-fattura">
      <h2><span class="gf-fornitore-scheda">${e(f.fornitore)} <span class="gf-numero-scheda">· ${e(f.numero)}</span></span><span class="gf-totale-scheda">${e(euro(f.totale))}</span></h2>
      <p class="gf-riga-dati">${partiDati(f).map((x, i) => `<span class="gf-parte">${i ? '· ' : ''}${e(x)}</span>`).join(' ')}</p>
      <p class="gf-riga-dati">imponibile ${e(euro(f.imponibile))}</p>
    </header>
    <details class="gf-ufficio"><summary>Per l'ufficio</summary>
      <dl class="gf-dati">
        <div><dt>Gruppo</dt><dd>${e(NOMI_LISTA[f.blocco] || f.blocco || '—')}</dd></div>
        <div><dt>Famiglia</dt><dd>${e(nomeFamiglia(f.famiglia))}</dd></div>
        ${f.motivoBlocco ? `<div><dt>Perché</dt><dd>${e(f.motivoBlocco)}</dd></div>` : ''}
        ${f.daGuardare ? `<div><dt>Da guardare</dt><dd>${e(f.daGuardare)}</dd></div>` : ''}
        ${f.protocollo ? `<div><dt>Protocollo</dt><dd>${e(f.protocollo)}${f.registrataMatrix ? ' · in Matrix' : ''}</dd></div>` : ''}
      </dl>
    </details>
    ${vistaDubbi(s, decisa, soloLettura && manca.length > 0)}
    ${decisione}${stato}
    ${soloLettura ? `<p class="gf-sola-lettura" id="gf-sola-lettura" data-codifica="${manca.length ? 'manca' : 'arrivata'}">${e(manca.length ? TESTI.letturaIncompleta : TESTI.solaLettura)}</p>` : ''}
    ${soloLettura ? '' : `<div class="gf-modo" role="radiogroup" aria-label="Come si codifica">
      <label><input type="radio" name="gf-modo" value="tutta"${st.modo === 'tutta' ? ' checked' : ''}${blocca ? ' disabled' : ''}> ${e(TESTI.tutta)}</label>
      <label><input type="radio" name="gf-modo" value="riga"${st.modo === 'riga' ? ' checked' : ''}${blocca || s.righe.length < 2 ? ' disabled' : ''}> ${e(TESTI.perRiga)}</label>
    </div>`}
    ${st.modo === 'tutta' && conMenu ? `<div class="gf-codifica-tutta">${controlliCodifica(0, st.bozza[0], blocca, { etichette: true })}</div>` : ''}
    <table class="gf-righe"><thead><tr><th>Descrizione</th><th class="gf-num">Quantità</th><th class="gf-num">Importo</th></tr>${intestaRighe}</thead><tbody>${righe}</tbody></table>
    ${storia}
    ${scelte}
  </article>`;
}

// I dubbi della fattura (B2): un riquadro solo, sopra la codifica, con la fonte della proposta e,
// uno per riga, i dubbi in parole. Senza dubbi una riga grigia. A fattura già decisa non si mostra.
// `senzaCodifica`: «Da guardare a mano» con la codifica non ancora arrivata dal giro: niente proposta da mostrare.
function vistaDubbi(s, decisa, senzaCodifica = false) {
  if (decisa) return '';
  const dubbi = dubbiDi(s);
  const fonte = senzaCodifica ? '' : fraseFonte(s);
  if (!dubbi.length && senzaCodifica) return '';
  if (!dubbi.length) return `<p class="gf-nessun-dubbio tenue" id="gf-dubbi" data-dubbi="0">${fonte ? `${e(fonte)} ` : ''}${e(TESTI.nessunDubbio)}</p>`;
  // Senza titolo: il filetto basta (scelta a del Responsabile, 21/12/2026 20:34); il nome resta per chi legge con la voce.
  return `<section class="gf-dubbi" id="gf-dubbi" data-dubbi="${dubbi.length}" aria-label="${e(TESTI.dubbi)} · ${dubbi.length}">
    <ul>${dubbi.map(d => `<li class="gf-dubbio gf-dubbio-${e(d.tipo)}" data-tipo="${e(d.tipo)}">${e(d.testo)}</li>`).join('')}</ul>
    ${fonte ? `<p class="gf-fonte tenue">${e(fonte)}</p>` : ''}
  </section>`;
}

// La riga della scelta appena fatta, con «Annulla», in testa alla colonna della scheda.
function vistaFatto() {
  const s = st.sospesa;
  if (!s || !s.pronta) return '';
  return `<p class="gf-fatto gruppo-pulsanti" role="status"><span>${e(s.frase)}</span>
    <button type="button" class="btn btn-secondario btn-piccolo" id="gf-annulla-scelta">${e(TESTI.annulla)}</button></p>`;
}

// --- La copia leggibile ----------------------------------------------------------------
// La fattura piena a tutta la larghezza del pannello (Francesco, 21/12/2026): il visore di Chrome ed Edge,
// in una cornice larga, apre la colonna delle miniature e adatta la pagina a ciò che resta (72% sul PC).
// `navpanes=0` la tiene chiusa, `view=FitH` adatta la pagina alla larghezza; la barra resta (pagine, scarica, stampa).
export const VISTA_PDF = '#navpanes=0&view=FitH';
function vistaPdf() {
  const f = st.scheda && st.scheda.fattura;
  if (!f) return '';
  if (!f.copia) return `<p class="tenue gf-vuoto">${e(TESTI.senzaCopia)}</p>`;
  if (st.pdf.chiave === f.chiave && st.pdf.url) return `<iframe class="gf-pdf-cornice" title="Copia leggibile della fattura" src="${e(st.pdf.url)}${VISTA_PDF}"></iframe>`;
  if (st.pdf.chiave === f.chiave && st.pdf.stato) return `<p class="avviso avviso-attenzione gf-vuoto">${e(st.pdf.stato)}</p>`;
  return '<p class="tenue gf-vuoto" aria-busy="true">Carico la copia leggibile…</p>';
}
async function caricaPdf(chiave) {
  if (st.pdf.url) URL.revokeObjectURL(st.pdf.url);
  st.pdf = { chiave, url: '', stato: '' };
  try {
    const b = await chiama('copia', { chiave }, { binario: true });
    if (st.pdf.chiave !== chiave) return;
    st.pdf.url = URL.createObjectURL(b);
  } catch (err) {
    if (st.pdf.chiave !== chiave) return;
    st.pdf.stato = fraseDi(err);
  }
  disegnaColonna('pdf');
}

// --- Pannelli: conferma in blocco, chiusura, giro straordinario ------------------------------
function vistaPannello() {
  const d = st.dati;
  if (!d || !st.pannello || st.pannello === 'no' || st.pannello === 'rinvio') return '';
  if (st.pannello === 'blocco') {
    const candidate = d.fatture.filter(f => f.daFare && f.blocco === st.bloccoGruppo && BLOCCHI_IN_BLOCCO.includes(f.blocco)).sort(perNumero);
    const per = [{ b: st.bloccoGruppo, n: candidate }].filter(x => x.n.length);
    const totale = n => n.reduce((t, f) => t + (Number(f.totale) || 0), 0);
    return `<section class="gf-pannello scheda" id="gf-pannello" aria-labelledby="gf-pannello-titolo">
      <h2 id="gf-pannello-titolo">${e(paroleBlocco(st.bloccoGruppo))}</h2>
      <p>Le fatture scelte si autorizzano con la codifica proposta.</p>
      ${per.map(x => `<fieldset class="gf-gruppo"><legend><label><input type="checkbox" class="gf-tutto-blocco" data-blocco="${e(x.b)}" checked> ${e(nomeBlocco(x.b))} · ${x.n.length} · ${e(euro(totale(x.n)))}</label></legend>
        <ul>${x.n.map(f => `<li><label><input type="checkbox" class="gf-in-blocco" data-blocco="${e(x.b)}" value="${e(f.chiave)}" checked> <span>${e(f.fornitore)} · ${e(f.numero)} · ${e(f.societa)}</span> <span class="gf-num">${e(euro(f.totale))}</span></label></li>`).join('')}</ul></fieldset>`).join('')}
      <div class="gf-pannello-barra gruppo-pulsanti"><button type="button" class="btn btn-primario btn-piccolo" id="gf-conferma-blocco">Autorizza ${candidate.length} ${candidate.length === 1 ? 'fattura' : 'fatture'}</button>
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-annulla-pannello">Annulla</button></div>
    </section>`;
  }
  if (st.pannello === 'chiudi') {
    const n = d.numeri;
    return `<section class="gf-pannello scheda" id="gf-pannello" aria-labelledby="gf-pannello-titolo">
      <h2 id="gf-pannello-titolo">Chiudi il giro</h2>
      <table class="gf-riepilogo"><thead><tr><th>Società</th><th class="gf-num">Fatture</th><th class="gf-num">Autorizzate</th><th class="gf-num">Non autorizzate</th><th class="gf-num">Rinviate</th><th class="gf-num">Da fare</th><th class="gf-num">Da pagare</th></tr></thead>
      <tbody>${d.perSocieta.map(s => `<tr data-societa="${e(s.societa)}"><td>${e(s.societa)}</td><td class="gf-num">${s.fatture}</td><td class="gf-num">${s.autorizzate}</td><td class="gf-num">${s.nonAutorizzate}</td><td class="gf-num">${s.rinviate}</td><td class="gf-num">${s.daFare}</td><td class="gf-num">${e(euro(s.daPagare))}</td></tr>`).join('')}</tbody></table>
      ${n.daFare ? `<p class="avviso avviso-attenzione">${n.daFare === 1 ? 'Una fattura resta' : `${n.daFare} fatture restano`} senza decisione.</p>` : ''}
      ${n.inRegistrazione ? `<p class="tenue">${n.inRegistrazione} ancora in registrazione.</p>` : ''}
      <p>Alla chiusura il giro delle Fatture manda la mail alla contabilità; chi ha «Da pagare» riceve la notifica.</p>
      <div class="gf-pannello-barra gruppo-pulsanti"><button type="button" class="btn btn-primario btn-piccolo" id="gf-conferma-chiudi">Chiudi il giro</button>
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-annulla-pannello">Annulla</button></div>
    </section>`;
  }
  if (st.pannello === 'straordinario') {
    return `<section class="gf-pannello scheda" id="gf-pannello" aria-labelledby="gf-pannello-titolo">
      <h2 id="gf-pannello-titolo">Giro straordinario</h2>
      <p>Il giro delle Fatture legge subito le fatture arrivate e le aggiunge qui. Ci vuole qualche minuto.</p>
      <div class="gf-pannello-barra gruppo-pulsanti"><button type="button" class="btn btn-primario btn-piccolo" id="gf-conferma-straordinario">Avvia il giro</button>
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-annulla-pannello">Annulla</button></div>
    </section>`;
  }
  return '';
}

// --- Azioni ------------------------------------------------------------------------------------
function fattura(chiave) { return st.dati ? st.dati.fatture.find(f => f.chiave === chiave) : null; }
function sostituisci(nuova) {
  if (!st.dati || !nuova) return;
  const i = st.dati.fatture.findIndex(f => f.chiave === nuova.chiave);
  if (i >= 0) st.dati.fatture[i] = nuova;
  ricontaNumeri();
}
function ricontaNumeri() {
  const fatture = st.dati.fatture;
  rinumera(fatture);
}
// I numeri del giro, contati sulle fatture a video: la somma torna sempre (n. 53).
export function contatori(fatture) {
  const daFare = fatture.filter(f => f.daFare);
  return {
    fatture: fatture.length,
    daFare: daFare.length,
    daCodificare: daFare.filter(f => !f.codificata).length,
    codificate: daFare.filter(f => f.codificata).length,
    autorizzate: fatture.filter(f => f.decisione === 'Autorizzata' || f.decisione === 'AutorizzataAutomatica').length,
    nonAutorizzate: fatture.filter(f => f.decisione === 'NonAutorizzata').length,
    rinviate: fatture.filter(f => f.decisione === 'Rinviata').length,
    inRegistrazione: fatture.filter(f => f.registrazione === 'in-registrazione').length,
    rifiutate: fatture.filter(f => f.registrazione === 'rifiutata').length,
  };
}
// Il numero della barra: chi autorizza conta Da codificare + Codificate (da autorizzare, cioè tutto
// quello che resta da fare); chi codifica soltanto conta Da codificare (n. 53; il ruolo lo dice la funzione:
// «autorizza» è chi supervisiona il giro).
export const numeroBarra = (n, autorizza) => (autorizza ? n.daFare : n.daCodificare);
function rinumera(fatture) {
  st.dati.numeri = contatori(fatture);
  if (st.dati.giro) aggiornaDaFare(st.dati.giro.id, numeroBarra(st.dati.numeri, st.dati.autorizza));
}
// `chiudi` false dopo «Autorizza tutte»: si lavorava nell'elenco, e l'elenco resta com'era (n. 75).
function vaiAllaSuccessiva(chiave, chiudi = true) {
  const lista = elencoVisibile();
  const tutte = tuttiInOrdine();
  const i = tutte.findIndex(f => f.chiave === chiave);
  const dopo = tutte.slice(i + 1).find(f => lista.includes(f) && f.chiave !== chiave) || lista.find(f => f.chiave !== chiave);
  apri(dopo ? dopo.chiave : '', chiudi);
}

// Una scelta sulla fattura aperta: codifica sola, o decisione (con la codifica se cambiata).
function decidi(decisione = null, testoLibero = '') {
  const s = st.scheda;
  if (!s) return;
  const f = s.fattura;
  const codifica = codificaDaMandare();
  if (decisione === 'Autorizzata' && !bozzaCompleta()) return;
  if (decisione === null && !codifica) return;
  const parametri = {
    idEvento: nuovoId(), chiave: f.chiave,
    ...(codifica && bozzaCompleta() ? { codifica } : {}),
    ...(decisione ? { decisione } : {}),
    ...(decisione === 'NonAutorizzata' ? { motivo: testoLibero } : {}),
    ...(decisione === 'Rinviata' ? { nota: testoLibero } : {}),
  };
  const prima = { ...fattura(f.chiave) };
  // Subito a video: la fattura cambia stato e si passa alla successiva.
  sostituisci({
    ...prima, decisione: decisione || prima.decisione, daFare: decisione ? false : prima.daFare,
    codificata: Boolean(codifica) || prima.codificata, registrazione: 'in-registrazione',
    motivo: decisione === 'NonAutorizzata' ? testoLibero : prima.motivo, nota: decisione === 'Rinviata' ? testoLibero : prima.nota,
  });
  st.pannello = '';
  const cosa = `${prima.fornitore} ${prima.numero}`;
  // Per una decisione la richiesta si firma subito (vedi mandaSubito); un «Riprova» la rifà da capo.
  let pronta = null;
  let usata = false;
  const preparata = decisione ? prepara('decidi', parametri).then(x => { pronta = x; return x; }).catch(() => null) : null;
  const passo = {
    cosa,
    chiave: f.chiave,
    fai: async () => {
      if (preparata && !usata) {
        usata = true;
        const x = pronta || await preparata;
        if (x) return invia(x);
      }
      return chiama('decidi', parametri);
    },
    // La pagina si chiude: se la richiesta firmata è pronta parte adesso, fuori dalla coda.
    preparata,
    // Se la firma non è ancora pronta (pagina chiusa subito dopo la scelta) si aspetta solo lei.
    subito: () => {
      if (!preparata || usata) return false;
      usata = true;
      if (pronta) invia(pronta, { keepalive: true }).catch(() => {});
      else preparata.then(x => (x ? invia(x, { keepalive: true }) : null)).catch(() => {});
      return true;
    },
    dopo: r => { sostituisci(r.fattura); if (st.chiave === f.chiave) caricaScheda(f.chiave).then(() => disegna()).catch(() => {}); },
    annulla: () => { sostituisci(prima); },
    // Un rifiuto sulla terna per una codifica con la sola fase (UFF, Acquisto terreno, Extra,
    // Marketing) non manda a controllare attività e lavorazione: frase generale (servizio.js).
    traduci: err => (err && err.caso === 'codifica_non_valida' && (codifica || []).some(x => speseGenerali(x) || faseSenzaAttivita(x))
      ? Object.assign(err, { caso: 'codifica_non_accettata' }) : err),
  };
  if (decisione) {
    // Dopo A, N e R: la riga con «Annulla»; la scelta parte allo scadere (ANNULLA_MS).
    sospendi(passo, prima, `${FRASI_FATTO[decisione]}: ${prima.fornitore}, ${prima.numero}.`);
    vaiAllaSuccessiva(f.chiave);
  } else {
    accoda(passo);
    disegna();
  }
}

function confermaBlocco() {
  const chiavi = [...elPagina.querySelectorAll('.gf-in-blocco:checked')].map(x => x.value);
  if (!chiavi.length) return;
  mandaSospesa();
  st.pannello = '';
  const prima = new Map(chiavi.map(k => [k, { ...fattura(k) }]));
  for (const k of chiavi) sostituisci({ ...prima.get(k), decisione: 'Autorizzata', daFare: false, codificata: true, registrazione: 'in-registrazione' });
  for (let i = 0; i < chiavi.length; i += BLOCCO_MAX) {
    const parte = chiavi.slice(i, i + BLOCCO_MAX);
    const idEvento = nuovoId();
    accoda({
      cosa: `Conferma in blocco di ${parte.length} ${parte.length === 1 ? 'fattura' : 'fatture'}`,
      fai: () => chiama('blocco', { idEvento, chiavi: parte }),
      dopo: r => {
        for (const x of r.saltate || []) { const p = prima.get(x.chiave); if (p) sostituisci(p); }
        if (r.saltate && r.saltate.length) {
          st.avvisi.push({ id: nuovoId(), err: { caso: 'blocco_saltate' }, frase: `${r.saltate.length} ${r.saltate.length === 1 ? 'fattura è rimasta' : 'fatture sono rimaste'} da fare: proposta incompleta o già decisa.` });
        }
      },
      annulla: () => { for (const k of parte) sostituisci(prima.get(k)); },
    });
  }
  if (st.chiave && prima.has(st.chiave)) vaiAllaSuccessiva(st.chiave, false);
  else disegna();
}

function richiedi(tipo) {
  mandaSospesa();
  st.pannello = '';
  const idRichiesta = nuovoId();
  accoda({
    cosa: tipo === 'ChiudiGiro' ? 'Chiusura del giro' : 'Giro straordinario',
    fai: () => chiama('richiedi', { idRichiesta, tipo }),
    dopo: r => { if (st.dati && r.richiesta) st.dati.richieste = [r.richiesta, ...st.dati.richieste.filter(x => x.id !== r.richiesta.id)]; },
  });
  disegna();
}

// n. 75 (Designer, 21/12/2026 17:23, scelta b): chi apre una fattura chiude l'elenco (sotto i 1.700 px
// diventa la striscia); col passaggio alla fattura dopo resta chiuso. Al primo caricamento e dopo
// «Annulla» non si chiude (`chiudi` false): l'elenco con i gruppi e «Autorizza tutte» resta a vista.
function apri(chiave, chiudi = true) {
  if (chiudi && chiave && !st.elencoChiuso) { st.elencoChiuso = true; if (chiave === st.chiave && st.scheda) { disegna(); return; } }
  if (chiave === st.chiave && st.scheda) return;
  // Cambiando fattura l'errore della scelta di prima sparisce (n. 56).
  st.avvisi = st.avvisi.filter(a => !(a.sulComando && a.chiave !== chiave));
  st.chiave = chiave;
  st.scheda = null;
  st.bozza = null;
  if (st.pannello === 'no' || st.pannello === 'rinvio') st.pannello = '';
  disegna();
  if (!chiave) return;
  caricaScheda(chiave).then(s => {
    if (!s) return;
    disegna();
    if (daPc()) caricaPdf(chiave);
  }).catch(err => {
    if (chiave !== st.chiave) return;
    st.avvisi.push({ id: nuovoId(), err, riprova: null, cosa: 'Fattura' });
    disegna();
  });
}

// --- Disegno -------------------------------------------------------------------------------
function disegnaColonna(quale) {
  if (!elPagina || !elPagina.isConnected) return;
  const c = elPagina.querySelector(`[data-colonna="${quale}"]`);
  if (!c) return;
  if (quale === 'pdf') c.innerHTML = vistaPdf();
}
function disegna() {
  if (!elPagina || !elPagina.isConnected) return;
  const attivo = document.activeElement;
  const fuoco = attivo && elPagina.contains(attivo) ? (attivo.id || (attivo.dataset && attivo.dataset.campo ? `${attivo.closest('[data-linea]').dataset.linea}:${attivo.dataset.campo}` : '')) : '';
  const lista = elencoVisibile();
  const pdf = elPagina.querySelector('[data-colonna="pdf"]');
  const cornice = pdf && pdf.querySelector('iframe');
  elPagina.querySelector('.gf-sopra').innerHTML = `${testa()}${avvisi()}${vistaPannello()}`;
  const chiuso = Boolean(st.elencoChiuso && st.chiave);
  elPagina.querySelector('.gf-colonne').classList.toggle('gf-elenco-chiuso', chiuso);
  elPagina.querySelector('[data-colonna="elenco"]').innerHTML = (chiuso ? vistaStriscia(lista.length) : '') + (lista.length
    ? gruppiDi(lista).map(vistaGruppo).join('')
    : `<p class="tenue gf-vuoto">${st.dati ? (st.filtro === 'da-fare' ? 'Niente da fare in questo giro.' : 'Nessuna fattura nel giro.') : ''}</p>`);
  elPagina.querySelector('[data-colonna="scheda"]').innerHTML = `${vistaFatto()}${vistaScheda()}`;
  // La copia leggibile non si ridisegna se è la stessa: il PDF resta dov'era.
  if (!(cornice && st.scheda && st.pdf.chiave === st.scheda.fattura.chiave && cornice.src.startsWith(st.pdf.url))) disegnaColonna('pdf');
  if (fuoco) {
    const [linea, campo] = fuoco.split(':');
    const el = campo ? elPagina.querySelector(`[data-linea="${linea}"] [data-campo="${campo}"]`) : elPagina.querySelector(`#${CSS.escape(fuoco)}`);
    if (el) el.focus();
  }
  const scelta = elPagina.querySelector('.gf-riga.gf-scelta');
  if (scelta && scelta.scrollIntoView) scelta.scrollIntoView({ block: 'nearest' });
  const testo = elPagina.querySelector('#gf-testo');
  if (testo && !fuoco) testo.focus();
}

// n. 75: la striscia dell'elenco chiuso. Si vede solo sotto i 1.700 px (CSS); si tocca tutta.
function vistaStriscia(n) {
  return `<button type="button" class="gf-striscia" id="gf-striscia" aria-label="Riapri l'elenco delle fatture"><span class="gf-striscia-testo">Fatture · ${n}</span><span class="gf-striscia-segno" aria-hidden="true">▸</span></button>`;
}

function legaEventi(el) {
  el.addEventListener('click', ev => {
    const t = ev.target.closest('button, input[type="checkbox"]');
    if (!t) return;
    // Riaperto l'elenco, la fattura aperta è segnata e in vista (Designer, 21/12/2026 20:59): fuoco su di lei, al centro.
    if (t.id === 'gf-striscia') {
      st.elencoChiuso = false; disegna();
      const p = el.querySelector('.gf-riga.gf-scelta') || el.querySelector('.gf-riga');
      if (p) { p.focus({ preventScroll: true }); p.scrollIntoView({ block: 'center' }); }
      return;
    }
    if (t.classList.contains('gf-riga')) { apri(t.dataset.chiave); return; }
    if (t.classList.contains('gf-blocco-gruppo')) { st.bloccoGruppo = t.dataset.blocco; st.pannello = 'blocco'; disegna(); return; }
    if (t.classList.contains('gf-tutto-blocco')) {
      el.querySelectorAll(`.gf-in-blocco[data-blocco="${CSS.escape(t.dataset.blocco)}"]`).forEach(x => { x.checked = t.checked; });
      return;
    }
    if (t.classList.contains('gf-chiudi-avviso')) { const id = t.closest('[data-avviso]').dataset.avviso; st.avvisi = st.avvisi.filter(a => a.id !== id); disegna(); return; }
    if (t.classList.contains('gf-riprova')) {
      const id = t.closest('[data-avviso]').dataset.avviso;
      const a = st.avvisi.find(x => x.id === id);
      st.avvisi = st.avvisi.filter(x => x.id !== id);
      if (a && a.riprova) accoda(a.riprova);
      disegna();
      return;
    }
    switch (t.id) {
      case 'gf-salva': decidi(null); break;
      case 'gf-manca': {
        const m = mancanti()[0];
        const campo = m && el.querySelector(`[data-linea="${m.n}"] [data-campo="${m.campo}"]`);
        if (campo) { campo.scrollIntoView({ block: 'center' }); campo.focus(); }
        break;
      }
      case 'gf-annulla-scelta': annullaSospesa(); break;
      case 'gf-autorizza': decidi('Autorizzata'); break;
      case 'gf-no': st.pannello = 'no'; disegna(); break;
      case 'gf-rinvia': st.pannello = 'rinvio'; disegna(); break;
      case 'gf-annulla-testo': case 'gf-annulla-pannello': st.pannello = ''; disegna(); break;
      case 'gf-conferma-testo': {
        const v = el.querySelector('#gf-testo').value.trim();
        if (!v) { el.querySelector('#gf-testo').focus(); return; }
        decidi(st.pannello === 'no' ? 'NonAutorizzata' : 'Rinviata', v);
        break;
      }
      case 'gf-chiudi': st.pannello = 'chiudi'; disegna(); break;
      case 'gf-straordinario': st.pannello = 'straordinario'; disegna(); break;
      case 'gf-conferma-blocco': confermaBlocco(); break;
      case 'gf-conferma-chiudi': richiedi('ChiudiGiro'); break;
      case 'gf-conferma-straordinario': richiedi('GiroStraordinario'); break;
      default:
    }
  });
  el.addEventListener('change', ev => {
    const t = ev.target;
    if (t.id === 'gf-filtro') { st.filtro = t.value; disegna(); return; }
    if (t.name === 'gf-modo') {
      if (t.value === st.modo || !st.scheda) return;
      const eraTutta = st.modo === 'tutta';
      const righe = st.scheda.righe;
      const base = eraTutta ? st.bozza[0] : st.bozza[righe[0].numeroLinea];
      st.modo = t.value;
      if (st.modo === 'tutta') {
        // Dove le righe non coincidono il campo parte vuoto, con «— righe diverse —», e manca per salvare (n. 58):
        // niente valore della prima riga per tutta la fattura. Se cambia la fase, anche attività e lavorazione.
        const tutte = campo => righe.every(r => (st.bozza[r.numeroLinea] || {})[campo] === base[campo]);
        const unica = { ...base };
        const misto = new Set();
        for (const k of CAMPI) if (!tutte(k) || [...misto].some(m => (k === 'attivita' && m === 'fase') || (k === 'lavorazione' && (m === 'fase' || m === 'attivita')))) misto.add(k);
        for (const k of misto) unica[k] = '';
        st.bozza = { 0: unica };
        st.misto = { 0: misto };
        st.proposto = {};
      } else {
        st.bozza = Object.fromEntries(righe.map(r => [r.numeroLinea, { ...base }]));
        st.misto = {};
        st.proposto = {};
      }
      disegna();
      return;
    }
    const campo = t.dataset && t.dataset.campo;
    if (!campo || !st.bozza) return;
    const n = Number(t.closest('[data-linea]').dataset.linea);
    const c = st.bozza[n];
    if (!c) return;
    if (campo === 'commessa' && t.value === ALTRA_COMMESSA) {
      st.altra[n] = true;
      c.commessa = '';
      disegna();
      const campoNuovo = elPagina.querySelector(`[data-linea="${n}"] [data-campo="commessa"]`);
      if (campoNuovo) campoNuovo.focus();
      return;
    }
    c[campo] = campo === 'commessa' ? t.value.trim().toUpperCase() : t.value;
    // Toccato: non è più «proposta» né «righe diverse»; cambiando la fase si azzerano anche i campi che ne dipendono.
    tolgoProposta(n, campo);
    if (st.misto[n]) st.misto[n].delete(campo);
    if (campo === 'fase') for (const k of ['attivita', 'lavorazione']) { tolgoProposta(n, k); }
    if (campo === 'attivita') tolgoProposta(n, 'lavorazione');
    // Passando da un cantiere a UFF o al contrario la fase scelta non vale più: si ricomincia.
    if (campo === 'commessa' && c.fase && !fasiPer(c, (st.scelte && st.scelte.fasi) || []).includes(c.fase)) { c.fase = ''; c.attivita = ''; c.lavorazione = ''; }
    if (campo === 'fase') { c.attivita = ''; c.lavorazione = ''; }
    if (campo === 'attivita') c.lavorazione = '';
    disegna();
  });
}

// La tastiera: solo quando la pagina è aperta e non si sta scrivendo.
function tasto(ev) {
  if (!elPagina || !elPagina.isConnected) return;
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const t = ev.target;
  const scrive = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  if (ev.key === 'Escape') {
    if (st.pannello) { st.pannello = ''; disegna(); ev.preventDefault(); return; }
    if (scrive) { t.blur(); ev.preventDefault(); }
    return;
  }
  if (scrive || st.pannello === 'blocco' || st.pannello === 'chiudi' || st.pannello === 'straordinario') return;
  const lista = elencoVisibile();
  const i = lista.findIndex(f => f.chiave === st.chiave);
  const autorizza = Boolean(st.scheda && st.scheda.autorizza && st.dati && st.dati.giro && st.dati.giro.aperto);
  switch (ev.key) {
    case 'ArrowDown': case 'j': if (lista.length) apri(lista[Math.min(lista.length - 1, i + 1)].chiave); break;
    case 'ArrowUp': case 'k': if (lista.length) apri(lista[Math.max(0, i - 1)].chiave); break;
    case 'Enter': { const c = elPagina.querySelector('.gf-fattura [data-campo]:not([disabled])'); if (c) c.focus(); break; }
    case 'a': case 'A': if (autorizza && bozzaCompleta()) decidi('Autorizzata'); else return; break;
    case 'n': case 'N': if (autorizza) { st.pannello = 'no'; disegna(); } else return; break;
    case 'r': case 'R': if (autorizza) { st.pannello = 'rinvio'; disegna(); } else return; break;
    default: return;
  }
  ev.preventDefault();
}
if (typeof document !== 'undefined' && !window.__giroFattureTastiera) {
  window.__giroFattureTastiera = true;
  document.addEventListener('keydown', tasto);
}

// Al telefono (Designer, 18/12/2026): solo a che punto è il giro; il giro si fa da PC.
function vistaTelefono(el, ancora) {
  elPagina = null;
  el.innerHTML = '<div class="gf-telefono"><p class="tenue" aria-busy="true">Carico il giro…</p></div>';
  caricaGiro().then(() => {
    if (!ancora()) return;
    st.pannello = '';
    const d = st.dati;
    const n = d.numeri || {};
    const cella = (etichetta, valore, id) => `<div class="gf-tel-numero" data-numero="${id}"><span class="tenue">${e(etichetta)}</span><strong>${valore || 0}</strong></div>`;
    const g = d.giro;
    el.innerHTML = `<div class="gf-telefono">
      <p class="gf-info tenue">${g ? `${g.tipo === 'Straordinario' ? 'Giro straordinario' : 'Giro settimanale'} aperto ${e(oraIt(g.apertoIl))}${g.aperto ? '' : ` · chiuso ${e(oraIt(g.chiusoIl))}`}` : e(TESTI.senzaGiro)}</p>
      <div class="gf-tel-numeri" role="group" aria-label="Numeri del giro">
        ${cella('Fatture', n.fatture, 'fatture')}${cella('Da codificare', n.daCodificare, 'da-codificare')}${cella('Da autorizzare', n.codificate, 'codificate')}${cella('Autorizzate', n.autorizzate, 'autorizzate')}${cella('Non autorizzate', n.nonAutorizzate, 'non-autorizzate')}${cella('Rinviate', n.rinviate, 'rinviate')}
      </div>
      <p class="gf-tel-registrazione tenue" id="gf-tel-in-registrazione">di cui in registrazione ${n.inRegistrazione}</p>
      <p class="gf-tel-frase">${e(TESTI.daTelefono)}</p>
    </div>`;
  }).catch(err => {
    if (!ancora()) return;
    el.innerHTML = `<div class="gf-telefono"><div class="avviso ${DA_RIPROVARE.includes(err.caso) ? 'avviso-attenzione' : 'avviso-errore'}" role="alert" data-caso="${e(err.caso || 'inatteso')}"><span>${e(fraseDi(err))}</span></div></div>`;
  });
}

function vista(el, sotto) {
  assicuraStile();
  const mio = ++turno;
  const ancora = () => mio === turno && el.isConnected;
  if (sotto) { naviga(ROTTA, true); return; }
  el.classList.add('gf-vista');
  // Da PC la pagina è alta quanto la finestra e scorrono le colonne (come lo Stato fatture).
  if (daPc()) el.classList.add('vista-larga');
  if (!registrato()) {
    el.innerHTML = `<div class="avviso avviso-attenzione" data-caso="non_registrato"><span>${e(TESTI.senzaRegistrazione)}</span>
      <a class="btn btn-secondario btn-piccolo" href="#/impostazioni">Apri le impostazioni</a></div>`;
    return;
  }
  if (!daPc()) { vistaTelefono(el, ancora); return; }
  el.innerHTML = `<div class="gf-pagina${daPc() ? ' gf-pc' : ''}">
      <div class="gf-sopra"></div>
      <div class="gf-colonne">
        <section class="gf-colonna" data-colonna="elenco" aria-label="Elenco"></section>
        <section class="gf-colonna" data-colonna="scheda" aria-label="Fattura"></section>
        <section class="gf-colonna" data-colonna="pdf" aria-label="Copia leggibile"></section>
      </div>
    </div>`;
  elPagina = el.querySelector('.gf-pagina');
  st.elencoChiuso = false;
  legaEventi(elPagina);
  elPagina.querySelector('.gf-sopra').innerHTML = '<p class="tenue" aria-busy="true">Carico il giro…</p>';
  Promise.all([caricaGiro(), caricaScelte()]).then(() => {
    if (!ancora()) return;
    disegna();
    if (st.chiave) { const k = st.chiave; st.chiave = ''; apri(k, false); }
  }).catch(err => {
    if (!ancora()) return;
    st.avvisi = [{ id: nuovoId(), err, riprova: null }];
    elPagina.querySelector('.gf-sopra').innerHTML = `${avvisi()}<button type="button" class="btn btn-secondario" id="gf-ricarica">Riprova</button>`;
    const b = elPagina.querySelector('#gf-ricarica');
    if (b) b.addEventListener('click', () => { st.avvisi = []; ridisegnaRotta(); });
  });
}

// --- Barra e Home ---------------------------------------------------------------------------
export const haGiro = () => registrato() && moduloAcceso('giro-fatture');
export const haModuli = () => registrato() && (moduloAcceso('giro-fatture') || moduloAcceso('da-pagare'));
const CONTROLLO_MS = 5 * 60 * 1000;
// Una lettura dal server non deve riportare indietro il numero mentre la pagina mostra una scelta
// non ancora partita: con la pagina aperta vale il riepilogo della pagina.
ascoltaConta(c => {
  if (!elPagina || !elPagina.isConnected || !st.dati || !st.dati.giro || !st.dati.numeri || !c.giro) return;
  if (c.giro.id === st.dati.giro.id && c.giro.aperto) c.giro.daFare = numeroBarra(st.dati.numeri, st.dati.autorizza);
});
if (typeof window !== 'undefined' && !window.__giroFattureConta) {
  window.__giroFattureConta = true;
  setTimeout(() => rileggiConta(haModuli), 1500);
  setInterval(() => { if (document.visibilityState !== 'hidden') rileggiConta(haModuli); }, CONTROLLO_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden' && Date.now() - contaAttuale().quando > 60000) rileggiConta(haModuli); });
}

async function inCima(el, { pc = false } = {}) {
  if (!pc || !haGiro()) { el.innerHTML = ''; return false; }
  await rileggiConta(haModuli);
  const c = contaAttuale();
  if (!el.isConnected) return true;
  if (!c.giro || !c.giro.aperto || !c.giro.daFare) { el.innerHTML = ''; return true; }
  el.innerHTML = riquadroRiepilogo({
    id: 'gf-home',
    titolo: 'Fatture del giro da fare',
    tutte: ROTTA,
    righe: [{ href: ROTTA, titolo: `${c.giro.daFare} ${c.giro.daFare === 1 ? 'fattura' : 'fatture'} da codificare o autorizzare`, attesa: ' ' }],
  });
  const conta = el.querySelector('.rie-conta');
  if (conta) conta.textContent = String(c.giro.daFare);
  return true;
}

export default {
  id: 'giro-fatture',
  titolo: 'Giro fatture',
  descrizione: 'Codifica e autorizzazione delle fatture del giro',
  icona: '🧾',
  visibile: haGiro,
  inCima,
  zoneDaPc: ['tocca'],
  async perBarra() {
    if (Date.now() - contaAttuale().quando > 60000) await rileggiConta(haModuli);
    const c = contaAttuale();
    return { numero: c.giro && c.giro.aperto ? c.giro.daFare : 0 };
  },
  registra(registraRotta) {
    registraRotta(ROTTA, vista);
  },
};
