// Il SAL come tabella da correggere (modulo SAL rifatto; decisione di Francesco del
// 17/12/2026: «le righe del SAL si correggono nell'app»). Si vede solo quando le correzioni sono
// accese (la scheda porta `correzioni`, non null: impostazione SAL_CORREZIONI delle funzioni) e
// prende il posto dell'elenco a schede: una riga del fornitore è una riga della tabella.
//
// Celle che si cambiano (chi può decidere, ai passi 1 e 2): quantità e prezzo da pagare,
// posizione, fase, attività e lavorazione (codice LAV del master). Sulla riga: «Togli», «Dividi»,
// «Ripristina». In fondo: «Aggiungi una riga». Ogni modifica è un evento firmato nel database
// (azione `correggi`, funzioni/src/correzioni-sal.js); qui non si tiene nessuna copia: dopo ogni
// modifica la pagina rilegge la scheda, e l'importo è quello che calcola il server.
import { scappaHtml } from '../../core/impostazioni.js';
import { NOMI_LAVORAZIONI } from './lavorazioni.js';
import { eTutti, vuoto } from './nostro.js';

const e = scappaHtml;

export const TESTI_CORREZIONI = {
  titolo: 'Righe del SAL',
  // La frase in testa («Cambia quantità, prezzo… direttamente nella riga») è tolta dalla 0.72.0:
  // i campi si vedono da soli (Designer, 19/12/2026 17:04, correzione 4; n. 76 dei ritocchi).
  // Dalla 0.72.0 Scala, Piano e Alloggio prendono il posto di «Posizione» (Designer, 19/12/2026).
  colonne: ['N.', 'Voce del fornitore', 'Scala', 'Piano', 'Alloggio', 'Fase · attività · lavorazione', 'U.m.', 'Dichiarata', 'Da pagare', 'Prezzo dich.', 'Prezzo', 'Importo', ''],
  // La correzione è una pillola dopo il nome, bordo neutro (Designer, 19/12/2026, n. 76).
  corretta: 'Corretta',
  tolta: 'tolta da questo SAL',
  divisa: 'divisa',
  aggiunta: 'aggiunta',
  togli: 'Togli',
  ripristina: 'Ripristina',
  // Al passo 3, a bozza ferma «Ripristina la riga N.»: il solo pulsante della riga (Designer, 20/12/2026).
  ripristinaRiga: n => `Ripristina la riga ${n}`,
  annullaDivisione: 'Annulla la divisione',
  dividi: 'Dividi',
  aggiungi: 'Aggiungi una riga',
  salvaAggiunta: 'Aggiungi',
  annulla: 'Annulla',
  salvaDivisione: 'Dividi la riga',
  parte: n => `Parte ${n}`,
  altraParte: '+ un\'altra parte',
  voce: 'Voce',
  um: 'U.m.',
  quantita: 'Quantità',
  prezzo: 'Prezzo',
  posizione: 'Posizione',
  scala: 'Scala',
  piano: 'Piano',
  unita: 'Alloggio',
  // «Tutti» del giro: «Tutte» nella Scala, «Tutti» in Piano e Alloggio (Designer, 19/12/2026).
  tutte: 'Tutte',
  tutti: 'Tutti',
  fase: 'Fase',
  attivita: 'Attività',
  lavorazione: 'Lavorazione',
  segnaposto: { posizione: 'posizione', scala: 'scala', piano: 'piano', unita: 'alloggio', fase: 'fase', attivita: 'attività', lavorazione: 'lavorazione' },
  storia: n => `Modifiche: ${n}`,
  // Al telefono il dichiarato sta sulla riga dell'etichetta del suo campo (Designer, 18/12/2026).
  dichiarataTel: (q, um) => `dichiarata ${q ? `${q}${um ? ` ${um}` : ''}` : '—'}`,
  dichiaratoTel: p => `dichiarato ${p || '—'}`,
  letturaNonRiuscita: 'Le correzioni non si leggono adesso: gli importi sono quelli del giro. Riprova tra poco.',
  salvato: 'Correzione salvata.',
  numeroNonValido: 'Scrivi un numero, con la virgola per i decimali.',
  lavorazioneNonValida: 'La lavorazione è «LAV» seguito da cinque cifre, dall\'elenco.',
  vaBene: 'Va bene',
  vaBeneTutte: n => `Va bene così per le ${n} righe non ancora toccate`,
  // «Dividi»: la riga sotto le parti, mentre si scrive (Designer, 18/12/2026). Una divisione non cambia la
  // quantità: se le parti non tornano, «Dividi la riga» resta spento e la frase dice perché.
  // Designer 20/12/2026: sotto le parti, sempre la somma («Le parti fanno 25 su 30.»), senza regole né scarti; con meno di due parti «Servono almeno due parti.».
  somma: (s, q) => `Le parti fanno ${s} su ${q}.`,
  sommaServe: 'Servono almeno due parti.',
  // Dal 19/12/2026 («Tutto dal generatore») con righe corrette la bozza parte da sola, senza approvare (Designer, 19/12/2026: frasi corte, niente tempi né nomi di servizi).
  bozzaDaScript: 'Righe decise: la bozza si prepara da sola, senza approvare.',
};

const ok = v => typeof v === 'number' && Number.isFinite(v);
// Un numero scritto all'italiana («1.234,5» o «12,50» o «12.5»), o null.
export function numeroDa(testo) {
  const t = String(testo || '').trim().replace(/\s/g, '');
  if (!t) return null;
  let s = t;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
const numeroIt = (v, max = 3, min = 0) => (ok(v) ? v.toLocaleString('it-IT', { minimumFractionDigits: min, maximumFractionDigits: max }) : '');
// Il prezzo ha sempre due decimali, come l'importo accanto («13,50»): Designer, 19/12/2026, n. 76.
const cifreDi = campo => (campo === 'prezzo' ? [4, 2] : [3, 0]);

// Le righe che la tabella mostra: tutte, salvo quelle divise (al loro posto le parti).
export const righeInTabella = righe => (righe || []).filter(r => !(r.daPagare && r.daPagare.divisa));
// Quante righe sono decise: UN SOLO calcolo per la barra della scheda, per «Da fare» e per il passo
// (0.71.2, guasto n. 48). Con le correzioni le righe sono quelle che la tabella mostra (senza le
// divise) e una corretta, tolta, aggiunta o divisa è decisa (rigaFatta); senza, le righe del giro.
// Il server fa lo stesso conto per l'elenco e per lo storico (funzioni/src/correzioni-sal.js, contaRighe).
export function contaRighe(righe, decisa, conCorrezioni) {
  const attive = (conCorrezioni ? righeInTabella(righe) : (righe || [])).filter(r => !r.sospesa);
  const nonDecise = attive.filter(r => !(conCorrezioni ? rigaFatta(r, decisa) : decisa(r)));
  return { attive, nonDecise, totale: attive.length, decise: attive.length - nonDecise.length };
}
// Una riga conta come decisa se è validata, corretta, aggiunta o parte di una divisione.
export const rigaFatta = (r, decisa) => decisa(r) || Boolean(r.aggiunta || r.divisaDa || (r.daPagare && (r.daPagare.corretta || r.daPagare.tolta)));

const idRiga = r => e(r.chiave);
const nRiga = r => (r.aggiunta ? '+' : r.divisaDa ? `${r.n}.${r.parte}` : String(r.n));

function cellaTesto(r, campo, valore, attiva, etichetta, lista = '') {
  if (!attiva) return `<span>${e(valore || '—')}</span>`;
  const sp = TESTI_CORREZIONI.segnaposto[campo] || '';
  return `<input class="sal-cella" type="text" data-chiave="${idRiga(r)}" data-campo="${campo}" value="${e(valore || '')}" placeholder="${e(sp)}" aria-label="${e(etichetta)} della riga ${e(nRiga(r))}"${lista ? ` list="${lista}"` : ''}>`;
}
// Scala, piano, alloggio (dalla 0.72.0): codici, a sinistra, nel carattere dei codici. «Tutti» del
// giro si legge «Tutte» nella Scala, in colore secondario; scritto («Tutte» o «Tutti»), torna «Tutti». «N/D» del giro
// si legge «—», e nel campo resta vuoto col segnaposto.
const vistaCodice = (campo, v) => (eTutti(v) ? (campo === 'scala' ? TESTI_CORREZIONI.tutte : TESTI_CORREZIONI.tutti) : vuoto(v) ? '' : v.trim());
export const codiceDaScritto = v => (eTutti(v) ? 'Tutti' : String(v || '').trim());
// Colonna «Fase · attività · lavorazione» quando non si può correggere (Designer, 20/12/2026, punto 3):
// un valore solo, centrato, «Fase › Attività › Lavorazione», con «—» al posto di ciò che manca.
// Se non sta su una riga va a capo sui separatori, e ogni riga resta centrata.
export const percorso = d => `<span class="sal-tc-percorso-testo">${[d.fase, d.attivita, d.lavorazione === 'N/D' ? '' : d.lavorazione]
  .map(v => `<span class="sal-tc-pezzo">${e(vuoto(v) ? '—' : String(v).trim())}</span>`).join(' › ')}</span>`;
function cellaCodice(r, campo, valore, attiva) {
  const vista = vistaCodice(campo, valore);
  const tutti = eTutti(valore) ? ' sal-tutti' : '';
  const etichetta = TESTI_CORREZIONI[campo];
  const td = dentro => `<td class="sal-codice${campo === 'unita' ? ' sal-codice-alloggio' : ''}${tutti}" data-etichetta="${e(etichetta)}">${dentro}</td>`;
  if (!attiva) return td(`<span>${e(vista || '—')}</span>`);
  // Senza segnaposto (Designer, 20/12/2026: in scuro si leggevano poco; l'intestazione della colonna dice già cosa scrivere).
  return td(`<input class="sal-cella sal-cella-codice" type="text" data-chiave="${idRiga(r)}" data-campo="${campo}" value="${e(vista)}" aria-label="${e(etichetta)} della riga ${e(nRiga(r))}">`);
}
function cellaNumero(r, campo, valore, attiva, etichetta) {
  if (!attiva) return `<span class="sal-num">${e(numeroIt(valore, ...cifreDi(campo)) || '—')}</span>`;
  return `<input class="sal-cella sal-cella-num" type="text" inputmode="decimal" data-chiave="${idRiga(r)}" data-campo="${campo}" value="${e(numeroIt(valore, ...cifreDi(campo)))}" aria-label="${e(etichetta)} della riga ${e(nRiga(r))}">`;
}

function segni(r) {
  const d = r.daPagare || {};
  const s = [];
  if (r.aggiunta) s.push(TESTI_CORREZIONI.aggiunta);
  if (d.tolta) s.push(TESTI_CORREZIONI.tolta);
  else if (d.corretta && !r.aggiunta) s.push(TESTI_CORREZIONI.corretta);
  return s.map(x => `<span class="sal-pillola sal-c-neutro" data-segno="${e(x)}">${e(x)}</span>`).join(' ');
}
function storia(r, dataOraIt) {
  const c = (r.daPagare && r.daPagare.correzioni) || [];
  if (!c.length) return '';
  return `<details class="sal-storico"><summary>${e(TESTI_CORREZIONI.storia(c.length))}</summary><ul>${c.map(x => `<li>${e(x.tipo)} · ${e(x.persona)} · ${e(dataOraIt(x.quando))}${x.nota ? ` · «${e(x.nota)}»` : ''}</li>`).join('')}</ul></details>`;
}

// La tabella. `attiva` = chi guarda può correggere adesso.
// Il pagamento che tiene l'importo che la riga mostra: il riferimento se la tabella mostra il
// prezzo di riferimento (diverso dal dichiarato, con le decisioni accese), altrimenti il dichiarato.
export function pagamentoVisto(r, decisioniImporto) {
  const d = r.daPagare || {};
  return decisioniImporto && ok(r.prezzoRiferimento) && d.prezzo === r.prezzoRiferimento && r.prezzoRiferimento !== r.prezzoDichiarato ? 'riferimento' : 'dichiarato';
}
// Le righe del giro ancora da toccare: né decise né corrette (quelle a cui serve «Va bene»).
export const righeDaToccare = (righe, decisa) => righeInTabella(righe).filter(r => !r.sospesa && !r.aggiunta && !r.divisaDa && !rigaFatta(r, decisa));

// Al telefono: l'etichetta del campo a sinistra, il dichiarato a destra (da PC è nascosta).
const telEtichetta = (etichetta, dichiarato) => `<span class="sal-tc-etichetta-tel"><b>${e(etichetta)}</b><span class="sal-tc-dich-tel">${e(dichiarato)}</span></span>`;
// L'importo che la riga aveva prima di essere tolta (quantità × prezzo da pagare), da mostrare barrato.
const importoPrima = d => (ok(d.quantita) && ok(d.prezzo) ? Math.round(d.quantita * d.prezzo * 100) / 100 : 0);

export function tabellaCorrezioni(dati, {
  attiva, euro, dataOraIt, decisa = () => false, salvata = '', aFerma = null, quieta = false,
}) {
  // `aFerma` ({ riga, stato }): al passo 3, a bozza ferma, si apre SOLO la riga N (Designer, 20/12/2026); le altre restano a sola lettura.
  // «Correggi»: i campi di quella riga, nessun altro comando; «Ripristina»: il solo pulsante «Ripristina la riga N». Senza `riga` (le righe indicate
  // dal giro non si sanno dalla frase) non si apre niente. `quieta`: al passo 3 la conferma sta tutta nell'avviso sotto i passi (niente verde nella riga, niente «Modifiche»).
  const righe = righeInTabella(dati.righe);
  const daToccare = righeDaToccare(dati.righe, decisa);
  const lettura = dati.correzioni && dati.correzioni.letto === false
    ? `<div class="avviso avviso-attenzione sal-avviso" role="status" id="sal-correzioni-non-lette"><span>${e(TESTI_CORREZIONI.letturaNonRiuscita)}</span></div>` : '';
  const elenco = Object.entries(NOMI_LAVORAZIONI).map(([k, v]) => `<option value="${e(k)}">${e(v)}</option>`).join('');
  const corpo = righe.map(r => {
    const d = r.daPagare || {};
    const fuori = r.sospesa;
    const apertaFerma = Boolean(aFerma) && aFerma.riga === r.n && !r.aggiunta && !fuori;
    const qui = aFerma ? apertaFerma && aFerma.stato === 'correggi' && (aFerma.dividi || !r.divisaDa) : attiva && !fuori;
    const ripristinaQui = aFerma && aFerma.stato === 'ripristina' && apertaFerma && (!r.divisaDa || r.parte === 1);
    const azioni = ripristinaQui ? `<div class="gruppo-pulsanti sal-tc-azioni"><button type="button" class="btn btn-secondario sal-tc-ripristina" data-chiave="${e(r.divisaDa || r.chiave)}">${e(TESTI_CORREZIONI.ripristinaRiga(r.n))}</button></div>`
      : qui && aFerma && aFerma.dividi && !r.aggiunta && (!r.divisaDa || r.parte === 1) ? `<div class="gruppo-pulsanti sal-tc-azioni"><button type="button" class="btn btn-secondario sal-tc-dividi" data-chiave="${e(r.divisaDa || r.chiave)}" data-modulo-per="${idRiga(r)}">${e(TESTI_CORREZIONI.dividi)}</button></div>`
      : !qui || aFerma ? '' : `<div class="gruppo-pulsanti sal-tc-azioni">
        ${daToccare.includes(r) ? `<button type="button" class="btn btn-primario sal-paga sal-tc-va-bene" data-chiave="${idRiga(r)}">${e(TESTI_CORREZIONI.vaBene)}</button>` : ''}
        ${d.tolta ? '' : `<button type="button" class="btn btn-secondario sal-tc-togli" data-chiave="${idRiga(r)}">${e(TESTI_CORREZIONI.togli)}</button>`}
        ${r.divisaDa || r.aggiunta ? '' : `<button type="button" class="btn btn-secondario sal-tc-dividi" data-chiave="${idRiga(r)}">${e(TESTI_CORREZIONI.dividi)}</button>`}
        ${d.correzioni && d.correzioni.length && !r.aggiunta ? `<button type="button" class="btn btn-secondario sal-tc-ripristina" data-chiave="${idRiga(r)}">${e(TESTI_CORREZIONI.ripristina)}</button>` : ''}
        ${r.divisaDa && r.parte === 1 ? `<button type="button" class="btn btn-secondario sal-tc-ripristina" data-chiave="${e(r.divisaDa)}">${e(TESTI_CORREZIONI.annullaDivisione)}</button>` : ''}</div>`;
    return `<tr class="sal-tc-riga${d.tolta ? ' sal-tc-tolta' : ''}${d.corretta ? ' sal-tc-corretta' : ''}" data-chiave-riga="${idRiga(r)}"${r.aggiunta || r.divisaDa ? '' : ` data-riga="${r.n}"`} data-esito="${e(r.esito || '')}">
      <td class="sal-num">${e(nRiga(r))}</td>
      <td class="sal-tc-voce"><span class="sal-rt-voce-testo">${e(r.voceFornitore || '—')}</span> ${segni(r)}${quieta ? '' : storia(r, dataOraIt)}${!quieta && salvata && salvata === r.chiave ? `<span class="sal-tc-salvata" role="status">${e(TESTI_CORREZIONI.salvato)}</span>` : ''}</td>
      ${['scala', 'piano', 'unita'].map(k => cellaCodice(r, k, d[k] !== undefined ? d[k] : r[k], qui)).join('')}
      <td class="sal-tc-codifica${qui ? '' : ' sal-tc-percorso'}" data-etichetta="${e(TESTI_CORREZIONI.colonne[5])}">${qui
    ? `<div class="sal-tc-fa">${cellaTesto(r, 'fase', d.fase, qui, TESTI_CORREZIONI.fase)}${cellaTesto(r, 'attivita', d.attivita, qui, TESTI_CORREZIONI.attivita)}</div>${cellaTesto(r, 'lavorazione', d.lavorazione === 'N/D' ? '' : d.lavorazione, qui, TESTI_CORREZIONI.lavorazione, 'sal-lavorazioni')}`
    : percorso(d)}</td>
      <td class="sal-tc-um">${e(r.um || '')}</td>
      <td class="sal-num sal-tc-dich" data-etichetta="${e(TESTI_CORREZIONI.colonne[7])}">${e(r.divisaDa ? '—' : `${numeroIt(r.quantitaDichiarata) || '—'}`)}</td>
      <td class="sal-tc-qta">${telEtichetta(TESTI_CORREZIONI.colonne[8], TESTI_CORREZIONI.dichiarataTel(r.divisaDa ? '' : numeroIt(r.quantitaDichiarata), r.um))}${cellaNumero(r, 'quantita', d.quantita, qui, TESTI_CORREZIONI.quantita)}</td>
      <td class="sal-num sal-tc-dich" data-etichetta="${e(TESTI_CORREZIONI.colonne[9])}">${e(ok(r.prezzoDichiarato) ? euro(r.prezzoDichiarato) : '—')}</td>
      <td class="sal-tc-prz">${telEtichetta(TESTI_CORREZIONI.colonne[10], TESTI_CORREZIONI.dichiaratoTel(ok(r.prezzoDichiarato) ? euro(r.prezzoDichiarato) : ''))}${cellaNumero(r, 'prezzo', d.prezzo, qui, TESTI_CORREZIONI.prezzo)}</td>
      <td class="sal-num sal-tc-importo"><b data-importo>${e(euro(d.tolta ? importoPrima(d) : d.importo || 0))}</b></td>
      <td class="sal-tc-cella-azioni">${azioni}</td></tr>
      <tr class="sal-tc-modulo" hidden data-dividi-per="${idRiga(r)}"><td colspan="13"></td></tr>`;
  }).join('');
  const aggiungi = attiva ? `<div class="sal-pad" id="sal-tc-aggiungi-blocco"><button type="button" class="btn btn-secondario" id="sal-tc-aggiungi">${e(TESTI_CORREZIONI.aggiungi)}</button>
      <form id="sal-tc-aggiungi-modulo" class="sal-tc-modulo-aggiungi" hidden>
        ${CAMPI_AGGIUNTA.map(k => campoModulo(k, TESTI_CORREZIONI[k], {
    numero: k === 'quantita' || k === 'prezzo', obbligatorio: ['voce', 'um', 'quantita', 'prezzo'].includes(k), lista: k === 'lavorazione' ? 'sal-lavorazioni' : '',
  })).join('')}
        <div class="gruppo-pulsanti"><button type="submit" class="btn btn-primario">${e(TESTI_CORREZIONI.salvaAggiunta)}</button><button type="button" class="btn btn-secondario" id="sal-tc-aggiungi-annulla">${e(TESTI_CORREZIONI.annulla)}</button></div>
      </form></div>` : '';
  return `<section class="sal-scheda sal-righe-sezione" id="sal-righe" aria-labelledby="sal-righe-titolo" data-correzioni="accese">
    <div class="sal-df-testa"><h2 class="sal-blocco-titolo" id="sal-righe-titolo">${e(TESTI_CORREZIONI.titolo)} <span class="sal-df-conta">· ${righe.length}</span></h2></div>
    ${lettura}
    ${attiva && daToccare.length ? `<div class="sal-pad sal-va-bene"><button type="button" class="btn btn-secondario" id="sal-tc-va-bene-tutte">${e(TESTI_CORREZIONI.vaBeneTutte(daToccare.length))}</button></div>` : ''}
    <datalist id="sal-lavorazioni">${elenco}</datalist>
    <div class="sal-tc-scorri"><table class="sal-tc" id="sal-tabella">
      <thead><tr>${TESTI_CORREZIONI.colonne.map(t => `<th scope="col">${e(t)}</th>`).join('')}</tr></thead>
      <tbody>${corpo}</tbody></table></div>
    ${aggiungi}</section>`;
}

// Dalla 0.72.0 la posizione si scrive in scala, piano e alloggio, come nella tabella (la funzione
// li accetta già nella correzione `posizione`, in «Aggiungi» e nelle parti di «Dividi»).
const CAMPI_POSIZIONE = ['scala', 'piano', 'unita'];
const CAMPI_AGGIUNTA = ['voce', 'um', 'quantita', 'prezzo', ...CAMPI_POSIZIONE, 'fase', 'attivita', 'lavorazione'];
// Un campo dei moduli «Dividi» e «Aggiungi»: come gli altri campi dell'app (etichetta sopra, altezza 56).
function campoModulo(nome, etichetta, { numero = false, obbligatorio = false, lista = '', valore = '' } = {}) {
  const sp = CAMPI_POSIZIONE.includes(nome) ? '' : TESTI_CORREZIONI.segnaposto[nome] || '';
  return `<div class="campo sal-tc-campo"><label>${e(etichetta)}<input name="${nome}" type="text"${numero ? ' inputmode="decimal"' : ''}${lista ? ` list="${lista}"` : ''}${obbligatorio ? ' required' : ''}${sp ? ` placeholder="${e(sp)}"` : ''} value="${e(valore)}"></label></div>`;
}
const CAMPI_CODIFICA = ['fase', 'attivita', 'lavorazione'];

// I gesti della tabella. `manda(tipo, chiave, valori)` scrive la correzione e rilegge.
export function collegaCorrezioni(corpo, dati, {
  manda, avvisa, valida = async () => {}, decisa = () => false,
}) {
  const riga = k => dati.righe.find(r => r.chiave === k);
  const unaVolta = (b, f) => b.addEventListener('click', async () => { if (b.disabled) return; b.disabled = true; await f(); });
  corpo.querySelectorAll('.sal-tc-va-bene').forEach(b => unaVolta(b, () => {
    const r = riga(b.dataset.chiave);
    return r ? valida([r]) : null;
  }));
  const tutte = corpo.querySelector('#sal-tc-va-bene-tutte');
  if (tutte) unaVolta(tutte, () => valida(righeDaToccare(dati.righe, decisa)));
  corpo.querySelectorAll('input.sal-cella').forEach(inp => {
    const iniziale = inp.value;
    const invia = async () => {
      if (inp.value === iniziale || inp.dataset.invio) return;
      const k = inp.dataset.chiave;
      const campo = inp.dataset.campo;
      let tipo; let valori;
      if (campo === 'quantita' || campo === 'prezzo') {
        const n = numeroDa(inp.value);
        if (n === null) { avvisa(TESTI_CORREZIONI.numeroNonValido, true); inp.value = iniziale; return; }
        tipo = campo; valori = { [campo]: n };
      } else if (CAMPI_POSIZIONE.includes(campo)) {
        tipo = 'posizione'; valori = { [campo]: codiceDaScritto(inp.value) };
      } else if (CAMPI_CODIFICA.includes(campo)) {
        const v = inp.value.trim().toUpperCase();
        if (campo === 'lavorazione' && v && !/^LAV\d{5}$/.test(v)) { avvisa(TESTI_CORREZIONI.lavorazioneNonValida, true); inp.value = iniziale; return; }
        tipo = 'codifica'; valori = { [campo]: campo === 'lavorazione' ? v : inp.value.trim() };
      } else return;
      inp.dataset.invio = '1';
      inp.disabled = true;
      await manda(tipo, k, valori);
    };
    inp.addEventListener('change', invia);
    inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); invia(); } });
  });
  corpo.querySelectorAll('.sal-tc-togli').forEach(b => unaVolta(b, () => manda('togli', b.dataset.chiave, {})));
  corpo.querySelectorAll('.sal-tc-ripristina').forEach(b => unaVolta(b, () => manda('ripristina', b.dataset.chiave, {})));
  corpo.querySelectorAll('.sal-tc-dividi').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.chiave;
    const r = riga(k);
    const tr = [...corpo.querySelectorAll('tr[data-dividi-per]')].find(x => x.dataset.dividiPer === (b.dataset.moduloPer || k));
    if (!tr || !r) return;
    // La quantità della riga: quella che le parti devono fare. Una riga già divisa (`divisione_non_torna`) si apre con le sue parti salvate.
    const q = r.daPagare && ok(r.daPagare.quantita) ? r.daPagare.quantita : (ok(r.quantitaDichiarata) ? r.quantitaDichiarata : 0);
    const salvate = dati.righe.filter(x => x.divisaDa === k).sort((x, y) => x.parte - y.parte);
    const parte = (i, qq = '', x = null) => `<fieldset class="sal-tc-parte" data-parte="${i}"><legend>${e(TESTI_CORREZIONI.parte(i))}</legend>
      ${campoModulo('quantita', TESTI_CORREZIONI.quantita, { numero: true, valore: qq })}${CAMPI_POSIZIONE.map(c => campoModulo(c, TESTI_CORREZIONI[c], { valore: x ? vistaCodice(c, x.daPagare && x.daPagare[c] !== undefined ? x.daPagare[c] : x[c]) : '' })).join('')}</fieldset>`;
    tr.hidden = false;
    tr.firstElementChild.innerHTML = `<form class="sal-tc-modulo-dividi">${salvate.length >= 2 ? salvate.map((x, i) => parte(i + 1, numeroIt(x.daPagare && x.daPagare.quantita), x)).join('') : `${parte(1, numeroIt(q))}${parte(2)}`}
      <p class="sal-tc-somma" id="sal-tc-somma" role="status"></p>
      <div class="gruppo-pulsanti"><button type="button" class="btn btn-secondario sal-tc-altra">${e(TESTI_CORREZIONI.altraParte)}</button>
      <button type="submit" class="btn btn-primario">${e(TESTI_CORREZIONI.salvaDivisione)}</button>
      <button type="button" class="btn btn-secondario sal-tc-annulla">${e(TESTI_CORREZIONI.annulla)}</button></div></form>`;
    const f = tr.querySelector('form');
    // Una parte: la quantità e, se scritti, scala, piano e alloggio.
    const leggiParti = () => [...f.querySelectorAll('.sal-tc-parte')].map(p => {
      const parte = { quantita: numeroDa(p.querySelector('[name=quantita]').value) };
      for (const c of CAMPI_POSIZIONE) {
        const v = codiceDaScritto(p.querySelector(`[name=${c}]`).value);
        if (v) parte[c] = v;
      }
      return parte;
    }).filter(p => p.quantita !== null || CAMPI_POSIZIONE.some(c => p[c]));
    // La somma delle parti, mentre si scrive: «Dividi la riga» è acceso solo se tornano.
    const aggiornaSomma = () => {
      const parti = leggiParti();
      const somma = Math.round(parti.reduce((t, p) => t + (p.quantita || 0), 0) * 1000) / 1000;
      const scarto = Math.round((q - somma) * 1000) / 1000;
      const conQuantita = parti.filter(p => p.quantita !== null && p.quantita > 0).length;
      const valide = parti.length >= 2 && parti.every(p => p.quantita !== null && p.quantita > 0);
      const torna = valide && Math.abs(scarto) < 0.0005;
      const riga = f.querySelector('#sal-tc-somma');
      riga.textContent = conQuantita < 2 ? TESTI_CORREZIONI.sommaServe : TESTI_CORREZIONI.somma(numeroIt(somma), numeroIt(q));
      riga.dataset.torna = torna ? 'si' : 'no';
      f.querySelector('[type=submit]').disabled = !torna;
      return torna;
    };
    f.addEventListener('input', aggiornaSomma);
    aggiornaSomma();
    f.querySelector('.sal-tc-altra').addEventListener('click', () => {
      const n = f.querySelectorAll('.sal-tc-parte').length + 1;
      f.querySelector('#sal-tc-somma').insertAdjacentHTML('beforebegin', parte(n));
      aggiornaSomma();
    });
    f.querySelector('.sal-tc-annulla').addEventListener('click', () => { tr.hidden = true; tr.firstElementChild.innerHTML = ''; });
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (!aggiornaSomma()) return;
      f.querySelector('[type=submit]').disabled = true;
      // Una riga già divisa: il server vuole prima «Ripristina» (annulla la divisione), poi la divisione nuova con le parti scritte qui.
      await manda(salvate.length ? ['ripristina', 'dividi'] : 'dividi', k, { parti: leggiParti() });
    });
  }));
  const apri = corpo.querySelector('#sal-tc-aggiungi');
  const modulo = corpo.querySelector('#sal-tc-aggiungi-modulo');
  if (apri && modulo) {
    apri.addEventListener('click', () => { modulo.hidden = false; apri.hidden = true; modulo.querySelector('[name=voce]').focus(); });
    corpo.querySelector('#sal-tc-aggiungi-annulla').addEventListener('click', () => { modulo.hidden = true; apri.hidden = false; });
    modulo.addEventListener('submit', async ev => {
      ev.preventDefault();
      const v = k => modulo.querySelector(`[name=${k}]`).value.trim();
      const quantita = numeroDa(v('quantita'));
      const prezzo = numeroDa(v('prezzo'));
      if (quantita === null || prezzo === null) { avvisa(TESTI_CORREZIONI.numeroNonValido, true); return; }
      const lav = v('lavorazione').toUpperCase();
      if (lav && !/^LAV\d{5}$/.test(lav)) { avvisa(TESTI_CORREZIONI.lavorazioneNonValida, true); return; }
      const valori = { voce: v('voce'), um: v('um'), quantita, prezzo };
      for (const c of CAMPI_POSIZIONE) if (v(c)) valori[c] = codiceDaScritto(v(c));
      for (const c of ['fase', 'attivita']) if (v(c)) valori[c] = v(c);
      if (lav) valori.lavorazione = lav;
      modulo.querySelector('[type=submit]').disabled = true;
      await manda('aggiungi', dati.conteggio.chiave, valori);
    });
  }
}
