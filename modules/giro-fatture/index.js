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
// I nomi dei blocchi a video (quelli del runbook delle Fatture).
export const NOMI_BLOCCHI = {
  AAutomatica: 'A automatica',
  APreautorizzata: 'A preautorizzata',
  ProposteUnivoche: 'Proposte univoche',
  PreautorizzateBCD: 'Preautorizzate B, C, D',
  Eccezioni: 'Eccezioni',
  SenzaProposta: 'Senza proposta',
  SenzaFamiglia: 'Senza famiglia',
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
const nomeBlocco = b => NOMI_BLOCCHI[b] || b || '';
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
  pannello: '',      // '' | 'blocco' | 'chiudi' | 'straordinario' | 'no' | 'rinvio'
  avvisi: [],        // [{ id, err, riprova }]
  pdf: { chiave: '', url: '', stato: '' },
  sospesa: null,     // la scelta in attesa con «Annulla»: { passo, prima, frase, chiave, bozza, modo, timer }
  altra: {},         // le righe con «Altra commessa…»: { numeroLinea: true }
  ripristina: null,  // la bozza da rimettere dopo «Annulla»: { chiave, bozza, modo }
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
      if (passo.dopo) passo.dopo(r);
    } catch (errore) {
      const err = passo.traduci ? passo.traduci(errore) : errore;
      if (passo.annulla) passo.annulla(err);
      st.avvisi.push({ id: nuovoId(), err, riprova: DA_RIPROVARE.includes(err.caso) ? passo : null, cosa: passo.cosa });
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
  apri(s.chiave);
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
  for (const r of s.righe) {
    const base = r.codifica || r.proposta || {};
    per[r.numeroLinea] = { commessa: base.commessa || '', fase: base.fase || '', attivita: base.attivita || '', lavorazione: base.lavorazione || '' };
  }
  const valori = Object.values(per);
  const tutteUguali = valori.length > 0 && valori.every(v => uguali(v, valori[0]));
  const tutteVuote = valori.every(v => !v.commessa && !v.fase && !v.lavorazione);
  st.modo = tutteUguali || tutteVuote || valori.length === 1 ? 'tutta' : 'riga';
  st.bozza = st.modo === 'tutta' ? { 0: { ...(valori[0] || { commessa: '', fase: '', attivita: '', lavorazione: '' }) } } : per;
}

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
function elencoVisibile() {
  const fatture = (st.dati && st.dati.fatture) || [];
  return st.filtro === 'tutte' ? fatture : fatture.filter(f => f.daFare || f.registrazione === 'rifiutata');
}
function rigaElenco(f) {
  const scelta = f.chiave === st.chiave;
  const stato = f.registrazione === 'in-registrazione' ? '<span class="gf-reg" title="In registrazione">⟳</span>' : f.registrazione === 'rifiutata' ? '<span class="gf-rif" title="Non registrata dal giro">!</span>' : '';
  return `<li><button type="button" class="gf-riga${scelta ? ' gf-scelta' : ''}" data-chiave="${e(f.chiave)}" aria-current="${scelta ? 'true' : 'false'}">
    <span class="gf-riga-testa"><span class="gf-fornitore">${e(f.fornitore)}</span><span class="gf-totale">${e(euro(f.totale))}</span></span>
    <span class="gf-riga-sotto tenue"><span>${e(f.numero)} · ${e(giornoIt(f.data))} · ${e(f.societa)}</span>
      <span class="gf-stato ${classeDecisione(f)}">${stato}${e(testoDecisione(f))}</span></span>
    <span class="gf-riga-blocco tenue">${e(nomeBlocco(f.blocco))}${f.daGuardare ? ' · <span class="gf-guarda">da guardare</span>' : ''}</span>
  </button></li>`;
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
  const inBlocco = d ? d.fatture.filter(f => f.daFare && BLOCCHI_IN_BLOCCO.includes(f.blocco)).length : 0;
  const pulsanti = autorizza && g && g.aperto ? `
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-blocco" ${inBlocco && !st.pannello ? '' : 'disabled'}>Conferma in blocco · ${inBlocco}</button>
      <button type="button" class="btn btn-primario btn-piccolo" id="gf-chiudi" ${(chiusura && chiusura.stato !== 'Errore' && chiusura.stato !== 'Rifiutata') || pannelloGrande() ? 'disabled' : ''}>Chiudi il giro</button>` : '';
  const straordinario = autorizza ? `<button type="button" class="btn btn-secondario btn-piccolo" id="gf-straordinario" ${straord || pannelloGrande() ? 'disabled' : ''}>Giro straordinario</button>` : '';
  const richiesta = r => (r ? `<p class="gf-richiesta tenue" data-richiesta="${e(r.tipo)}" data-stato="${e(r.stato)}">${r.tipo === 'ChiudiGiro' ? 'Chiusura' : 'Giro straordinario'} chiesta ${e(oraIt(r.quando))}: ${e({
    Nuova: 'in attesa del giro', Presa: 'il giro ci sta lavorando', Fatta: 'fatta', Rifiutata: 'rifiutata', Errore: 'non riuscita',
  }[r.stato] || r.stato)}${r.esito ? ` · ${e(r.esito)}` : ''}</p>` : '');
  const cella = (etichetta, valore, id) => `<span class="gf-numero" data-numero="${id}"><span class="tenue">${e(etichetta)}</span> <strong>${valore || 0}</strong></span>`;
  return `<header class="gf-testa">
    <div class="gf-testa-riga">
      <span class="gf-info tenue" id="gf-info">${infoGiro}</span>
      <span class="gf-pulsanti">${pulsanti}${straordinario}</span>
    </div>
    <div class="gf-testa-riga">
      <div class="gf-numeri" role="group" aria-label="Numeri del giro">
        ${cella('Fatture', n.fatture, 'fatture')}${cella('Da fare', n.daFare, 'da-fare')}${cella('Autorizzate', n.autorizzate, 'autorizzate')}${cella('Non autorizzate', n.nonAutorizzate, 'non-autorizzate')}${cella('Rinviate', n.rinviate, 'rinviate')}${cella('In registrazione', n.inRegistrazione, 'in-registrazione')}
      </div>
      <label class="gf-filtro">Mostra <select id="gf-filtro" class="gf-menu">
        <option value="da-fare"${st.filtro === 'da-fare' ? ' selected' : ''}>da fare</option>
        <option value="tutte"${st.filtro === 'tutte' ? ' selected' : ''}>tutte</option>
      </select></label>
    </div>
    ${richiesta(chiusura)}${richiesta(straord)}
  </header>`;
}

function avvisi() {
  return st.avvisi.map(a => {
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
function intestazioneCodifica() {
  return `<span class="gf-griglia gf-codifica-intesta" aria-hidden="true">${ETICHETTE.map(([, t]) => `<span class="gf-etichetta">${e(t)}</span>`).join('')}</span>`;
}
function controlliCodifica(n, c, disabilitato, { etichette = false } = {}) {
  const s = st.scelte || { fasi: [], attivita: [], lavorazioni: [] };
  const att = s.attivita.filter(a => a.fase === c.fase);
  const lav = s.lavorazioni.filter(l => l.fase === c.fase && l.attivita === c.attivita);
  const dis = disabilitato ? ' disabled' : '';
  const lavScelta = lav.find(l => l.codice === c.lavorazione);
  const ignota = st.altra[n] && c.commessa && !commessaNota(c.commessa);
  const commessa = st.altra[n]
    ? `<input class="gf-campo-testo gf-commessa" data-campo="commessa" value="${e(c.commessa)}" placeholder="codice commessa" maxlength="10" autocomplete="off" spellcheck="false" aria-label="Commessa"${ignota ? ` aria-invalid="true" aria-describedby="gf-ignota-${n}"` : ''}${dis}>${ignota ? `<span class="gf-errore-campo" id="gf-ignota-${n}" role="alert">${e(FRASI.commessa_non_trovata)}</span>` : ''}`
    : `<select class="gf-menu" data-campo="commessa" aria-label="Commessa"${dis}>${opzioni(commesseDelMenu(c), c.commessa, 'commessa')}<option value="${ALTRA_COMMESSA}">Altra commessa…</option></select>`;
  const campi = {
    commessa,
    fase: `<select class="gf-menu" data-campo="fase" aria-label="Fase"${dis}>${opzioni(fasiPer(c, s.fasi).map(f => ({ valore: f, testo: f })), c.fase, 'fase')}</select>`,
    attivita: `<select class="gf-menu" data-campo="attivita" aria-label="Attività"${dis}>${opzioni(att.map(a => ({ valore: a.nome, testo: a.nome })), c.attivita, 'attività')}</select>`,
    lavorazione: `<select class="gf-menu" data-campo="lavorazione" aria-label="Lavorazione"${lavScelta ? ` title="${e(lavScelta.codice)}"` : ''}${dis}>${opzioni(lav.map(l => ({ valore: l.codice, testo: l.nome, titolo: l.codice })), c.lavorazione, 'lavorazione')}</select>`,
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
    ? `<label class="gf-campo"><span class="gf-etichetta">${e(t)}</span>${campi[k]}</label>`
    : `<span class="gf-campo">${campi[k]}</span>`)).join('')}</span>`;
}
function vistaScheda() {
  const s = st.scheda;
  if (!st.chiave) return `<p class="tenue gf-vuoto">${e(TESTI.scegli)}</p>`;
  if (!s) return '<p class="tenue gf-vuoto" aria-busy="true">Carico la fattura…</p>';
  const f = s.fattura;
  const aperto = Boolean(st.dati && st.dati.giro && st.dati.giro.aperto);
  const decisa = !f.daFare;
  const blocca = !aperto;
  const righe = s.righe.map(r => `<tr data-linea="${r.numeroLinea}">
      <td class="gf-desc">${r.colore ? `<span class="gf-pallino gf-${e(r.colore)}" title="${e(r.motivo)}" aria-label="${e(r.colore)}"></span>` : ''}${e(r.descrizione)}${r.motivo ? `<span class="gf-motivo tenue">${e(r.motivo)}</span>` : ''}</td>
      <td class="gf-num">${e(r.quantita ?? '')} ${e(r.um)}</td>
      <td class="gf-num">${e(euro(r.importo))}</td>
    </tr>${st.modo === 'riga' ? `<tr class="gf-riga-codifica"><td colspan="3">${controlliCodifica(r.numeroLinea, st.bozza[r.numeroLinea], blocca)}</td></tr>` : ''}`).join('');
  const intestaRighe = st.modo === 'riga' ? `<tr class="gf-intesta-codifica"><th colspan="3">${intestazioneCodifica()}</th></tr>` : '';
  const stato = f.registrazione === 'in-registrazione' ? `<p class="gf-nota-stato" data-registrazione="in">${e(TESTI.inRegistrazione)}</p>`
    : f.registrazione === 'rifiutata' ? `<p class="avviso avviso-errore gf-nota-stato" data-registrazione="rifiutata">${e(TESTI.rifiutata)}: ${e(f.motivoRifiuto)}</p>`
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
    </div>` : `<div class="gf-scelte"><span class="gf-scelte-riga gruppo-pulsanti">
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-salva" title="${e(TESTI.salva)}" ${bozzaCompleta() && codificaDaMandare() ? '' : 'disabled'}>${e(TESTI.salvaBreve)}</button>
      ${autorizza ? `<button type="button" class="btn btn-primario btn-piccolo" id="gf-autorizza" ${bozzaCompleta() ? '' : 'disabled'} title="A">${e(TESTI.autorizza)} <kbd>A</kbd></button>
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-no" title="N">${e(TESTI.nonAutorizzare)} <kbd>N</kbd></button>
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-rinvia" title="R">${e(TESTI.rinvia)} <kbd>R</kbd></button>` : ''}
    </span></div>`;
  const storia = s.storia.length ? `<details class="gf-storia"><summary>Storia · ${s.storia.length}</summary><ul>${s.storia.map(x => `<li>${e(oraIt(x.quando))} · ${e(x.persona)} · ${x.tipo === 'Codifica'
    ? `codifica ${x.numeroLinea ? `riga ${x.numeroLinea}` : 'di tutta la fattura'}: ${e(x.commessa)} ${e(x.fase)} ${e(x.attivita)} ${e(x.lavorazione)} (${e(x.origine)})`
    : `${e(x.decisione)}${x.motivo ? `: ${e(x.motivo)}` : ''}${x.nota ? `: ${e(x.nota)}` : ''}`} · <span data-recepimento="${e(x.recepimento)}">${e({ Nuova: 'in registrazione', Registrata: 'registrata', Rifiutata: `non registrata: ${x.motivoRifiuto}` }[x.recepimento] || x.recepimento)}</span></li>`).join('')}</ul></details>` : '';
  return `<article class="gf-fattura" data-chiave="${e(f.chiave)}">
    <h2>${e(f.fornitore)} <span class="tenue">· ${e(f.numero)}</span></h2>
    <dl class="gf-dati">
      <div><dt>Società</dt><dd>${e(f.societa)}</dd></div>
      <div><dt>Data</dt><dd>${e(giornoIt(f.data))}</dd></div>
      <div><dt>Imponibile</dt><dd>${e(euro(f.imponibile))}</dd></div>
      <div><dt>Totale</dt><dd>${e(euro(f.totale))}</dd></div>
      <div><dt>Scadenza</dt><dd>${e(giornoIt(f.scadenza)) || '—'}</dd></div>
      <div><dt>Arrivata</dt><dd>${e(oraIt(f.arrivoIl))}</dd></div>
      <div><dt>Blocco</dt><dd>${e(nomeBlocco(f.blocco))}${f.famiglia ? ` · famiglia ${e(f.famiglia)}` : ''}</dd></div>
      ${f.protocollo ? `<div><dt>Protocollo</dt><dd>${e(f.protocollo)}${f.registrataMatrix ? ' · in Matrix' : ''}</dd></div>` : ''}
    </dl>
    ${f.motivoBlocco ? `<p class="gf-motivo-blocco">${e(f.motivoBlocco)}</p>` : ''}
    ${f.daGuardare ? `<p class="avviso avviso-attenzione gf-guarda-testo">${e(f.daGuardare)}</p>` : ''}
    ${decisione}${stato}
    <div class="gf-modo" role="radiogroup" aria-label="Come si codifica">
      <label><input type="radio" name="gf-modo" value="tutta"${st.modo === 'tutta' ? ' checked' : ''}${blocca ? ' disabled' : ''}> ${e(TESTI.tutta)}</label>
      <label><input type="radio" name="gf-modo" value="riga"${st.modo === 'riga' ? ' checked' : ''}${blocca || s.righe.length < 2 ? ' disabled' : ''}> ${e(TESTI.perRiga)}</label>
    </div>
    ${st.modo === 'tutta' ? `<div class="gf-codifica-tutta">${controlliCodifica(0, st.bozza[0], blocca, { etichette: true })}</div>` : ''}
    <table class="gf-righe"><thead><tr><th>Descrizione</th><th class="gf-num">Quantità</th><th class="gf-num">Importo</th></tr>${intestaRighe}</thead><tbody>${righe}</tbody></table>
    ${storia}
    ${scelte}
  </article>`;
}

// La riga della scelta appena fatta, con «Annulla», in testa alla colonna della scheda.
function vistaFatto() {
  const s = st.sospesa;
  if (!s || !s.pronta) return '';
  return `<p class="gf-fatto gruppo-pulsanti" role="status"><span>${e(s.frase)}</span>
    <button type="button" class="btn btn-secondario btn-piccolo" id="gf-annulla-scelta">${e(TESTI.annulla)}</button></p>`;
}

// --- La copia leggibile ----------------------------------------------------------------
function vistaPdf() {
  const f = st.scheda && st.scheda.fattura;
  if (!f) return '';
  if (!f.copia) return `<p class="tenue gf-vuoto">${e(TESTI.senzaCopia)}</p>`;
  if (st.pdf.chiave === f.chiave && st.pdf.url) return `<iframe class="gf-pdf-cornice" title="Copia leggibile della fattura" src="${e(st.pdf.url)}#view=FitH"></iframe>`;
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
    const candidate = d.fatture.filter(f => f.daFare && BLOCCHI_IN_BLOCCO.includes(f.blocco));
    const per = BLOCCHI_IN_BLOCCO.map(b => ({ b, n: candidate.filter(f => f.blocco === b) })).filter(x => x.n.length);
    const totale = n => n.reduce((t, f) => t + (Number(f.totale) || 0), 0);
    return `<section class="gf-pannello scheda" id="gf-pannello" aria-labelledby="gf-pannello-titolo">
      <h2 id="gf-pannello-titolo">Conferma in blocco</h2>
      <p>Si confermano le proposte e si autorizzano le fatture scelte. Quelle senza una proposta completa restano da fare.</p>
      ${per.map(x => `<fieldset class="gf-gruppo"><legend><label><input type="checkbox" class="gf-tutto-blocco" data-blocco="${e(x.b)}" checked> ${e(nomeBlocco(x.b))} · ${x.n.length} · ${e(euro(totale(x.n)))}</label></legend>
        <ul>${x.n.map(f => `<li><label><input type="checkbox" class="gf-in-blocco" data-blocco="${e(x.b)}" value="${e(f.chiave)}" checked> <span>${e(f.fornitore)} · ${e(f.numero)} · ${e(f.societa)}</span> <span class="gf-num">${e(euro(f.totale))}</span></label></li>`).join('')}</ul></fieldset>`).join('')}
      <div class="gf-pannello-barra gruppo-pulsanti"><button type="button" class="btn btn-primario btn-piccolo" id="gf-conferma-blocco">Conferma ${candidate.length} ${candidate.length === 1 ? 'fattura' : 'fatture'}</button>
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
function rinumera(fatture) {
  st.dati.numeri = {
    fatture: fatture.length,
    daFare: fatture.filter(f => f.daFare).length,
    autorizzate: fatture.filter(f => f.decisione === 'Autorizzata' || f.decisione === 'AutorizzataAutomatica').length,
    nonAutorizzate: fatture.filter(f => f.decisione === 'NonAutorizzata').length,
    rinviate: fatture.filter(f => f.decisione === 'Rinviata').length,
    inRegistrazione: fatture.filter(f => f.registrazione === 'in-registrazione').length,
    rifiutate: fatture.filter(f => f.registrazione === 'rifiutata').length,
  };
  if (st.dati.giro) aggiornaDaFare(st.dati.giro.id, st.dati.numeri.daFare);
}
function vaiAllaSuccessiva(chiave) {
  const lista = elencoVisibile();
  const tutte = (st.dati && st.dati.fatture) || [];
  const i = tutte.findIndex(f => f.chiave === chiave);
  const dopo = tutte.slice(i + 1).find(f => lista.includes(f) && f.chiave !== chiave) || lista.find(f => f.chiave !== chiave);
  apri(dopo ? dopo.chiave : '');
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
  if (st.chiave && prima.has(st.chiave)) vaiAllaSuccessiva(st.chiave);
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

function apri(chiave) {
  if (chiave === st.chiave && st.scheda) return;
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
  elPagina.querySelector('[data-colonna="elenco"]').innerHTML = lista.length
    ? `<ul class="gf-elenco" aria-label="Fatture del giro in ordine di arrivo">${lista.map(rigaElenco).join('')}</ul>`
    : `<p class="tenue gf-vuoto">${st.dati ? (st.filtro === 'da-fare' ? 'Niente da fare in questo giro.' : 'Nessuna fattura nel giro.') : ''}</p>`;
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

function legaEventi(el) {
  el.addEventListener('click', ev => {
    const t = ev.target.closest('button, input[type="checkbox"]');
    if (!t) return;
    if (t.classList.contains('gf-riga')) { apri(t.dataset.chiave); return; }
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
      case 'gf-blocco': st.pannello = 'blocco'; disegna(); break;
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
      const base = st.modo === 'tutta' ? st.bozza[0] : st.bozza[st.scheda.righe[0].numeroLinea];
      st.modo = t.value;
      st.bozza = st.modo === 'tutta' ? { 0: { ...base } } : Object.fromEntries(st.scheda.righe.map(r => [r.numeroLinea, { ...base }]));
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
        ${cella('Fatture', n.fatture, 'fatture')}${cella('Da fare', n.daFare, 'da-fare')}${cella('Autorizzate', n.autorizzate, 'autorizzate')}${cella('Non autorizzate', n.nonAutorizzate, 'non-autorizzate')}${cella('Rinviate', n.rinviate, 'rinviate')}${cella('In registrazione', n.inRegistrazione, 'in-registrazione')}
      </div>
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
  legaEventi(elPagina);
  elPagina.querySelector('.gf-sopra').innerHTML = '<p class="tenue" aria-busy="true">Carico il giro…</p>';
  Promise.all([caricaGiro(), caricaScelte()]).then(() => {
    if (!ancora()) return;
    disegna();
    if (st.chiave) { const k = st.chiave; st.chiave = ''; apri(k); }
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
  if (c.giro.id === st.dati.giro.id && c.giro.aperto) c.giro.daFare = st.dati.numeri.daFare;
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
