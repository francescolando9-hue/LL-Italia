// Modulo «Giro fatture» (dalla 0.71.0): la codifica e l'autorizzazione delle
// fatture passive nell'app, al posto del modulo Excel del giro. Decisioni di
// Francesco del 17/12/2026 22:1x:
//   - la decisione nasce qui e il giro delle Fatture la registra nei suoi CSV:
//     finché non l'ha registrata la fattura è «in registrazione»; se la rifiuta,
//     torna da fare col motivo;
//   - autorizza solo chi supervisiona il modulo («Solo tu, un clic»); chi ha
//     Lavora codifica e basta;
//   - alla chiusura del giro la contabilità riceve la notifica e vede «Da
//     pagare» (modules/giro-fatture/da-pagare.js). La mail alla contabilità è
//     decisa ma oggi non parte: nel giro in esercizio non c'è (28/12/2026);
//   - l'ordine è quello di arrivo nella cartella degli scaricati.
// Francesco, 28/12/2026 («vorrei gestire queste cose in app»): da PC l'elenco si sceglie per fornitore e per scadenza
// («entro il» o «proprio il»). I filtri valgono anche per la conferma in blocco: si conferma solo ciò che è a vista e
// spuntato. Le già scadute si dicono: «Scaduta il» sulla voce e, con «entro il», quante sono.
// Dalla 0.73.0 (Francesco, 22/12/2026 20:5x e 21:00): il giro propone e lui conferma, a blocchi,
// aprendo la singola solo se vuole. Due parti e due conferme separate:
//   - «Da codificare»: la codifica che la contabilità non ha ancora, solo se completa;
//   - «Solo da autorizzare»: la codifica c'è già (registrata in Matrix, o già data) e non si cambia;
//     si autorizza solo dove si vede.
// Dal 23/12/2026 (Francesco: «Sì, toglila») fra le due conferme non si aspetta più il giro: una fattura codificata qui
// passa subito fra le «Pronte da autorizzare»; «in registrazione» è solo un'informazione. Se poi il giro rifiuta la
// codifica, l'autorizzazione non vale più e la fattura torna «Da codificare» col motivo.
// Lo stato di ogni fattura lo dà la funzione (`stato`, `bloccata`, `codificaVisibile`, `codifica`, `decaduta`).
//
// Pagina da PC a tre colonne: l'elenco in ordine di arrivo, la scheda con la
// codifica (commessa, fase, attività, lavorazione) e le scelte, la copia
// leggibile. Tastiera: frecce su e giù per cambiare fattura, Invio per andare
// alla codifica, C conferma la codifica, A autorizza, N non autorizzare, R rinvia, Esc torna all'elenco.
// Le scelte partono subito e la fattura passa alla successiva (invio
// ottimistico): vanno al server una alla volta, nell'ordine; se una non passa
// la fattura torna com'era e l'avviso dice perché, con «Riprova».
import { scappaHtml } from '../../core/impostazioni.js';
import { naviga, ridisegnaRotta } from '../../core/router.js';
import { registrato, moduloAcceso, statoAccesso, supervisiona } from '../../core/accesso.js';
import { rifiutato } from '../../core/sospesi.js';
import { ricorda as ricordaScelta, dimentica as dimenticaScelta, dimenticaDi, sceltePerse } from './scelte-sospese.js';
import { riquadroRiepilogo } from '../../core/home.js';
import { daPc } from '../../core/schermo.js';
import { creaManiglia, ricordata, stringi } from '../../core/larghezze.js';
import { CANTIERI } from '../../core/cantieri.js';
import { hrefScheda, collegamento, commesseCollegate } from '../stato-fatture/servizio.js';
import { haDisegnatore, disegnaPagine, creaFoglio, foglioInAttesa } from '../../core/foglio.js';
import {
  chiama, prepara, invia, fraseDi, FRASI, DA_RIPROVARE, nuovoId, rileggiConta, contaAttuale, ascoltaConta, aggiornaDaFare, euro, giornoIt, giornoScadenza, oraIt,
} from './servizio.js';

export const ROTTA = '#/giro-fatture';
const e = scappaHtml;
export const BLOCCO_MAX = 60;
// I gruppi dell'elenco, nell'ordine a video, divisi nelle due parti, più le decise (solo con «tutte»).
// `cosa` dice cosa si conferma in blocco nel gruppo; `scelte` se le caselle partono accese: le già
// codificate vanno guardate prima (dubbi, commessa), le pronte no. `breve`: il nome nell'elenco, dove «da autorizzare» lo
// dice già il titolo della parte e il pulsante deve stare sulla stessa riga.
export const SEZIONI = [
  { id: 'codificare', stato: 'da-codificare', nome: 'Da codificare' },
  { id: 'autorizzare', stato: 'da-autorizzare', nome: 'Solo da autorizzare' },
  { id: 'decise', stato: '', nome: 'Già decise' },
];
export const GRUPPI = {
  proposta: { sezione: 'codificare', nome: 'Codifica proposta', cosa: 'codifica', scelte: true },
  incompleta: { sezione: 'codificare', nome: 'Proposta da completare' },
  senza: { sezione: 'codificare', nome: 'Senza proposta' },
  fornitore: { sezione: 'codificare', nome: 'Fornitore da classificare' },
  mano: { sezione: 'codificare', nome: 'Da guardare a mano' },
  pronte: { sezione: 'autorizzare', nome: 'Pronte da autorizzare', breve: 'Pronte', cosa: 'autorizza', scelte: true },
  gia: { sezione: 'autorizzare', nome: 'Già codificate', cosa: 'autorizza', scelte: false },
  nonvisibile: { sezione: 'autorizzare', nome: 'Codifica non ancora arrivata' },
  autorizzate: { sezione: 'decise', nome: 'Autorizzate' },
  nonautorizzate: { sezione: 'decise', nome: 'Non autorizzate' },
  rinviate: { sezione: 'decise', nome: 'Rinviate' },
};
export const ORDINE_GRUPPI = Object.keys(GRUPPI);
const CON_PROPOSTA = ['APreautorizzata', 'ProposteUnivoche', 'AAutomatica'];
export function gruppoDi(f) {
  switch (f.stato) {
    case 'da-codificare':
      if (CON_PROPOSTA.includes(f.blocco)) return f.propostaCompleta ? 'proposta' : 'incompleta';
      return f.blocco === 'SenzaFamiglia' ? 'fornitore' : f.blocco === 'Eccezioni' ? 'mano' : 'senza';
    case 'da-autorizzare':
      if (!f.codificaVisibile) return 'nonvisibile';
      return f.blocco === 'Eccezioni' ? 'gia' : 'pronte';
    case 'non-autorizzata': return 'nonautorizzate';
    case 'rinviata': return 'rinviate';
    default: return 'autorizzate';
  }
}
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
  salva: 'Conferma la codifica',
  autorizza: 'Autorizza',
  nonAutorizzare: 'Non autorizzare',
  rinvia: 'Rinvia',
  inRegistrazione: 'In registrazione: il giro la scrive al prossimo passaggio.',
  // Codifica già data (`bloccata`): la frase parla della decisione, non della fattura (Designer, 23/12/2026).
  decisioneInRegistrazione: 'Decisione in registrazione: il giro la scrive al prossimo passaggio.',
  registrata: 'Registrata dal giro.',
  ripeti: 'Ripeti la scelta.',
  // La codifica rifiutata porta via l'autorizzazione data sopra. Testo da far vedere al Designer prima del rilascio.
  decaduta: 'L\'autorizzazione non vale più: codifica di nuovo, poi autorizza.',
  // Scelta A del 23/12/2026: l'autorizzazione di una persona ferma la codifica (testi del Designer, 23/12/2026 09:15).
  autorizzataFerma: 'Per correggere la codifica, la fattura va prima rinviata o non autorizzata.',
  autorizzazioneFerma: 'L\'autorizzazione non è partita: va ridata dopo la codifica.',
  rifiutata: 'Il giro non l\'ha registrata',
  senzaCopia: 'La copia leggibile di questa fattura non c\'è ancora.',
  daTelefono: 'Il giro si fa da PC: qui vedi a che punto è.',
  annulla: 'Annulla',
  commessaIgnota: 'Commessa non presente nell\'elenco: avvisa Francesco.',
  righeDiverse: '— righe diverse —',
  proposta: 'proposta',
  autorizzaTutte: 'Autorizza',
  confermaTutte: 'Conferma le codifiche',
  nonRegistrata: 'Non registrata',
  // B2 (21/12/2026): testi da far vedere al Designer prima del rilascio.
  dubbi: 'Da guardare',
  // Una frase sola, in alto, secondo lo stato vero della codifica (Designer, 21/12/2026 20:59).
  // Autorizzata fuori dall'app, in chat (testo del Designer, 28/12/2026 16:14: «nelle Fatture» è un nome nostro).
  giaAutorizzata: 'Autorizzata fuori dall\'app: non si autorizza di nuovo.',
  // Nel riquadro di «Rinvia» e «Non autorizzare», prima della conferma: il giro la riporta da pagare (Fatture, 28/12/2026).
  togliAutorizzazione: 'Così togli l\'autorizzazione già data.',
  solaLettura: 'Codifica già data: qui scegli solo se autorizzarla.',
  // Codifica già data, non in Matrix e già autorizzata: niente da scegliere (Designer, 23/12/2026).
  solaLetturaAutorizzata: 'Codifica già data.',
  solaLetturaMatrix: 'Già registrata in Matrix: qui scegli solo se autorizzarla.',
  solaLetturaMatrixAutorizzata: 'Già registrata in Matrix.',
  letturaIncompleta: 'La codifica non è ancora arrivata dal giro: puoi solo non autorizzare o rinviare.',
  commessaSbagliata: 'Se la commessa è sbagliata non si corregge da qui: si vede con la contabilità.',
  dalConsuntivo: 'Codifica presa dal consuntivo storico.',
  manca: 'manca',
  altriFiltri: 'Altri filtri',
  ugualePrima: 'Uguale alla fattura prima',
  filtroAcceso: 'Un filtro è acceso: resta aperto.',
  nessunaProposta: 'nessuna proposta',
  nonArrivata: 'codifica non ancora arrivata',
  // La scelta per fornitore e scadenza (28/12/2026; testi rivisti dal Designer lo stesso giorno alle 16:14).
  togliFiltri: 'Togli i filtri',
  nessunaConFiltri: 'Nessuna fattura con questi filtri.',
  nessunaNelGruppo: 'Nessuna fattura di questo gruppo con questi filtri.',
  senzaScadenza: 'Senza scadenza',
  dataIncompleta: 'Data incompleta: il filtro della scadenza non è acceso.',
  chiusuraTutto: 'Vale per tutto il giro, anche per le fatture fuori dai filtri.',
  chiusura: 'Alla chiusura chi ha «Da pagare» riceve la notifica nell\'app.',
};
// Dopo A, N e R la scelta resta in attesa per questo tempo, con «Annulla» (Designer,
// 18/12/2026): annullata non parte niente; poi va al server come sempre.
export const ANNULLA_MS = 6000;
const FRASI_FATTO = { Codifica: 'Codifica confermata', Autorizzata: 'Autorizzata', NonAutorizzata: 'Non autorizzata', Rinviata: 'Rinviata' };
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
// Una fattura senza codifica resta «Da codificare» anche se è già autorizzata dal giro o non autorizzata:
// la decisione si legge nella scheda.
export function testoDecisione(f) {
  if (f.stato === 'da-codificare') return 'Da codificare';
  if (f.stato === 'da-autorizzare') return 'Da autorizzare';
  return nomeDecisione(f);
}
const nomeDecisione = f => (f.giaAutorizzata ? 'Già autorizzata' : {
  Autorizzata: 'Autorizzata', AutorizzataAutomatica: 'Autorizzata dal giro', NonAutorizzata: 'Non autorizzata', Rinviata: 'Rinviata',
}[f.decisione] || '');
// «Pagata» (Designer, 23/12/2026 14:09): una fattura autorizzata (da una persona o dal giro) che risulta già pagata si legge «✓ Pagata»,
// con la spunta dello «Stato fatture» nel verde di app-ok; lo stato resta «autorizzata» (i numeri tornano). Una già pagata ma non ancora
// autorizzata resta com'è e porta l'etichetta «✓ Già pagata». Il dato lo dà la funzione (pagata); se manca, tutto come prima.
const SPUNTA = '<svg class="gf-spunta" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" focusable="false"><path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const pagataAutorizzata = f => Boolean(f && f.pagata && f.stato === 'autorizzata');
export const giaPagata = f => Boolean(f && f.pagata && f.stato !== 'autorizzata');
export const FRASI_GIA_PAGATA = {
  'da-codificare': 'Già pagata: resta da codificare.',
  'da-codificare-e-autorizzare': 'Già pagata: resta da codificare e autorizzare.',
  'da-autorizzare': 'Già pagata: resta da autorizzare.',
  rinviata: 'Già pagata: la decisione è rinviata.',
  'non-autorizzata': 'Già pagata, ma non autorizzata.',
};
// La frase della scheda per una già pagata: conta prima la decisione già presa (Designer, 23/12/2026 14:09, §4).
export function fraseGiaPagata(f) {
  if (!giaPagata(f)) return null;
  if (f.decisione === 'NonAutorizzata') return { chiave: 'non-autorizzata', testo: FRASI_GIA_PAGATA['non-autorizzata'], avviso: true };
  if (f.decisione === 'Rinviata') return { chiave: 'rinviata', testo: FRASI_GIA_PAGATA.rinviata, avviso: false };
  if (f.stato === 'da-codificare') {
    const chiave = f.decisione ? 'da-codificare' : 'da-codificare-e-autorizzare';
    return { chiave, testo: FRASI_GIA_PAGATA[chiave], avviso: false };
  }
  return { chiave: 'da-autorizzare', testo: FRASI_GIA_PAGATA['da-autorizzare'], avviso: false };
}
const classeDi = decisione => ({ Autorizzata: 'gf-ok', AutorizzataAutomatica: 'gf-ok', NonAutorizzata: 'gf-no', Rinviata: 'gf-rinvio' }[decisione] || '');
const classeStato = f => (f.stato === 'da-codificare' ? 'gf-dafare' : f.stato === 'da-autorizzare' ? 'gf-codificata' : classeDi(f.decisione));
// Le famiglie delle Fatture, accorciate (Designer, 20/12/2026): solo nel riquadro «Per l'ufficio».
const FAMIGLIE = { A: 'A · appaltatori a SAL', B: 'B · materiali con bolla', C: 'C · misti con ritiri al banco', D: 'D · senza SAL né bolla' };
const nomeFamiglia = x => (x ? `Famiglia ${FAMIGLIE[String(x).trim().charAt(0).toUpperCase()] || x}` : '—');
// La codifica in breve («MNG · Strutture · Ferro · Rete»), per l'elenco e per il blocco. Con più codifiche
// diverse: ciò che hanno in comune e quante sono; `intera` le scrive tutte.
const nomeLavorazione = codice => { const l = codice && st.scelte && st.scelte.lavorazioni.find(x => x.codice === codice); return l ? l.nome : codice; };
const parteCodifica = c => [c.commessa, c.fase, c.attivita, nomeLavorazione(c.lavorazione)].filter(Boolean).join(' · ');
export function codificaInParole(f, { intera = false } = {}) {
  const voci = f.codifica || [];
  if (f.stato !== 'da-codificare' && !f.codificaVisibile) return TESTI.nonArrivata;
  if (!voci.length) return f.codificata ? TESTI.nonArrivata : TESTI.nessunaProposta;
  if (voci.length === 1) return `${parteCodifica(voci[0])}${voci[0].righe < f.righe ? ` (${voci[0].righe} righe su ${f.righe})` : ''}`;
  if (intera) return voci.map(v => `${parteCodifica(v)} (${v.righe} ${v.righe === 1 ? 'riga' : 'righe'})`).join('; ');
  const comuni = [];
  for (const k of ['commessa', 'fase', 'attivita']) { if (!voci.every(v => v[k] === voci[0][k])) break; if (voci[0][k]) comuni.push(voci[0][k]); }
  if (!comuni.length) comuni.push([...new Set(voci.map(v => v.commessa).filter(Boolean))].join(', '));
  return `${comuni.filter(Boolean).join(' · ')} · ${voci.length} codifiche diverse`;
}
// Il dubbio che il giro ha scritto sulla codifica, con la maiuscola e il punto.
const frase = x => { const s = String(x || '').trim().replace(/[.\s]+$/, ''); return s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}.` : ''; };

// --- Proposta e dubbi (B2, Francesco 21/12/2026: «le fatture del giro dovrebbero essere portate come
// i sal, ovvero con già una proposta di codifica e con i dubbi segnalati») ---------------------------
// Fonte: ritorno delle Fatture del 21/12/2026 17:12. La proposta per riga arriva dal giro (VistaRigheGiro:
// commessa, fase, attività, lavorazione, FonteProposta, Colore, Motivo) e riempie già i campi; a video
// restano in evidenza solo i dubbi, con la causa in parole semplici.
// Dove la codifica è già data (`bloccata`) si mostra come testo, in sola lettura, e si sceglie solo
// Autorizza, Non autorizzare o Rinvia.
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
const NOMI_CAMPI = { commessa: 'commessa', fase: 'fase', attivita: 'attività', lavorazione: 'lavorazione' };
const senzaProposta = r => !r.proposta || !r.proposta.fonte || r.proposta.fonte === 'Nessuna';
const COLORI_DUBBIO = { rosso: 'In rosso', giallo: 'In giallo' };
// «righe 1, 4 e 7» / «riga 3».
const elencoRighe = ns => (ns.length === 1 ? `riga ${ns[0]}` : `righe ${ns.slice(0, -1).join(', ')} e ${ns[ns.length - 1]}`);
// Il perché del gruppo, dal testo del giro (MotivoBlocco): i due casi noti delle Eccezioni si dicono in
// parole, corte (il dettaglio del giro resta in «Per l'ufficio»); gli altri restano come li scrive il giro.
const ULTIME_UFF = /^ultime tre codifiche decise del fornitore su UFF\b/i;
export function motivoInParole(m) {
  const t = accenti(m).trim();
  if (!t) return '';
  if (/^aperta, fuori dal giro/i.test(t)) return 'Fattura aperta rimasta fuori dai giri di prima.';
  // Lo dice già la frase della sola lettura, in alto.
  if (/^codificata, autorizzazione da decidere/i.test(t)) return '';
  // Lo dice già «Fornitore non ancora classificato.».
  if (/^fornitore senza famiglia$/i.test(t)) return '';
  if (/^nessun segnale: bolla, ordine, utenza, indirizzo/i.test(t)) return 'Nessun segnale da bolla, ordine, utenza o indirizzo.';
  // Non è un dubbio, è da dove viene la proposta: lo dice `fraseFonte`.
  if (ULTIME_UFF.test(t)) return '';
  const attesa = /\bin attesa del certificato\b.*\bscade il (\d{1,2}\/\d{1,2}\/\d{4})/i.exec(t);
  if (attesa) return `In attesa del certificato SAL fino al ${attesa[1]}.`;
  if (/\bnon è titolare né ammessa in nessuna serie$/i.test(t)) return 'Nessuna serie di SAL per questo fornitore.';
  return t;
}
// Il giro scrive senza accenti («piu'», «attivita'»): a video si leggono con l'accento. Solo le parole che usa, perché
// un apostrofo può essere un troncamento («un po'»).
const ACCENTATE = {
  piu: 'più', attivita: 'attività', quantita: 'quantità', societa: 'società', unita: 'unità', citta: 'città', e: 'è', ne: 'né',
  gia: 'già', perche: 'perché', poiche: 'poiché', finche: 'finché', cioe: 'cioè', puo: 'può', sara: 'sarà', cosi: 'così', meta: 'metà',
};
export function accenti(t) {
  return String(t || '').replace(/(?<!\p{L}|(?<!\p{L})')(\p{L}+)'(?!\p{L})/gu, (tutto, parola) => {
    const con = ACCENTATE[parola.toLowerCase()];
    if (!con) return tutto;
    return /^\p{Lu}/u.test(parola) ? `${con.charAt(0).toUpperCase()}${con.slice(1)}` : con;
  });
}
// --- Il motivo di una riga, in parole corte (Francesco, 30/12/2026: «non riesco a seguire a guardarli») --------------
// Il testo intero del giro resta nel suggerimento e in «Per l'ufficio». Un motivo che non è qui si mostra com'è: mai
// inventare, mai nascondere. `null`: si legge solo in «Per l'ufficio», perché a video lo dice già un'altra frase.
const numeroGiro = x => Number(String(x).replace(/^\+/, ''));
const importo = n => euro(n).replace(/^-/, '−');
const MOTIVI_RIGA = [
  [/^importo diverso dal credito del SAL\b.*\bcredito ([+-]?\d+(?:\.\d+)?), differenza ([+-]?\d+(?:\.\d+)?)$/i,
    m => `Diverso dal SAL: credito ${importo(numeroGiro(m[1]))}, differenza ${/^\+/.test(m[2]) ? '+' : ''}${importo(numeroGiro(m[2]))}`],
  [/^tolleranza non fissata: imponibile (.+?) contro (.+?) della fattura .+$/i, m => (m[1] === m[2] ? TESTI.ugualePrima : `Fattura prima: ${m[2].replace(/^-/, '−')}`)],
  [/^sopra il massimo dei (\d+) mesi$/i, m => `Prezzo sopra il massimo di ${m[1]} mesi`],
  [/^sotto il minimo dei (\d+) mesi$/i, m => `Prezzo sotto il minimo di ${m[1]} mesi`],
  [/^caro: oltre la mediana\b/i, () => 'Prezzo più alto del solito'],
  [/^oltre la mediana dei \d+ mesi, entro la soglia$/i, () => 'Prezzo poco sopra il solito'],
  [/^nessuno storico\b/i, () => 'Primo acquisto di questo articolo'],
  [/^SAL non ancora abbinato\b/i, () => 'SAL non ancora abbinato'],
  [/^nessun contratto, preventivo o listino\b/i, () => 'Nessun contratto, preventivo o listino'],
  [/^nessuna fattura precedente comparabile$/i, () => 'Nessuna fattura prima da confrontare'],
  [/^riga non confrontabile: nota di credito$/i, () => 'Nota di credito: non si confronta'],
  [/^riga non confrontabile: .*\bquantità, prezzo totale o descrizione mancanti$/i, () => 'Mancano quantità, prezzo o descrizione'],
  [/^da guardare: NotaDiCredito\b/i, () => 'Nota di credito: non si abbina ai SAL'],
  [/^da guardare: SocietaDiversa: .*\bha lo stesso credito ma è della commessa (\S+), società (\S+)$/i, m => `Stesso credito in un SAL di ${m[1]} (${m[2]})`],
  [/^famiglia del fornitore non assegnata$/i, () => null],
  [/^codifica (?:decisa|dal consuntivo storico) senza (.+)$/i, m => fraseCampiMancanti(campiDaTesto(m[1])) || undefined],
];
export function motivoRigaInParole(t) {
  const pulito = accenti(t).trim();
  if (!pulito) return '';
  for (const [forma, parole] of MOTIVI_RIGA) {
    const m = forma.exec(pulito);
    if (!m) continue;
    const detto = parole(m);
    if (detto === undefined) break;
    return detto === null ? '' : detto.replace(/\.$/, '');
  }
  return pulito;
}
// Un motivo può portare più cause, divise da «|»; un certificato ha il «|» nel nome («…|SituazioneLavori|10»), quindi
// si divide solo dove ci sono gli spazi intorno.
export const motivoCorto = t => String(t || '').split(' | ').map(motivoRigaInParole).filter(Boolean).join(' · ');
// «fase, attività, lavorazione» → le chiavi dei campi; [] se c'è una parola che non è un campo.
function campiDaTesto(t) {
  const nomi = String(t || '').split(/\s*,\s*|\s+e\s+/).map(x => x.trim().toLowerCase()).filter(Boolean);
  const chiavi = nomi.map(x => Object.keys(NOMI_CAMPI).find(k => NOMI_CAMPI[k] === x));
  return chiavi.every(Boolean) ? chiavi : [];
}
const elencoCampi = (chiavi, unione = 'e') => {
  const nomi = Object.keys(NOMI_CAMPI).filter(k => chiavi.includes(k)).map(k => NOMI_CAMPI[k]);
  return nomi.length < 2 ? nomi.join('') : `${nomi.slice(0, -1).join(', ')} ${unione} ${nomi[nomi.length - 1]}`;
};
// «Manca la lavorazione.» / «Mancano attività e lavorazione.»
export function fraseCampiMancanti(chiavi) {
  if (!chiavi.length) return '';
  if (chiavi.length === 1) return `Manca ${chiavi[0] === 'attivita' ? 'l\'' : 'la '}${NOMI_CAMPI[chiavi[0]]}.`;
  return `Mancano ${elencoCampi(chiavi)}.`;
}
// Il dubbio sulla codifica già data, in parole. Più dubbi insieme (uno per riga, divisi da «; ») tutti su campi che
// mancano fanno una frase sola; uno che non si riconosce si legge com'è. Divisa su più fasi: quali, si scrive solo se le
// codifiche non sono già a video una per una (`divisaAVideo`).
export function dubbioCodifica(t, { divisaAVideo = false } = {}) {
  const parti = accenti(t).split('; ').map(x => x.trim()).filter(Boolean);
  const campi = parti.map(x => { const m = /^codifica (?:decisa|dal consuntivo storico) senza (.+)$/i.exec(x); return m ? campiDaTesto(m[1]) : []; });
  if (parti.length && campi.every(c => c.length)) {
    if (parti.length === 1) return fraseCampiMancanti(campi[0]);
    return `Secondo la riga, mancano ${elencoCampi([...new Set(campi.flat())], 'o')}.`;
  }
  return parti.map(x => { const m = /^codifica divisa su più (fasi|attività)\b/i.exec(x); return m && divisaAVideo ? `Codifica divisa su più ${m[1].toLowerCase()}.` : frase(x); }).join(' ');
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
const RIGHE_ELENCATE = 6;
// Il motivo del giro su una riga, intero. Il dubbio sulla codifica sta nel riquadro; sulla riga resta solo se le righe
// ne hanno di diversi.
const motivoDiRiga = (r, f) => accenti(String(f.dubbio || '').includes('; ') ? String(r.motivo || '').replace(/^dubbio:\s*/i, '') : String(r.motivo || '').replace(/^dubbio:[^|]*(\|\s*)?/i, '')).trim();
// I campi vuoti dell'unica codifica già data e a video.
function campiVuoti(f) {
  const voci = f.codifica || [];
  if (!f.codificata || !f.codificaVisibile || voci.length !== 1) return [];
  return Object.keys(NOMI_CAMPI).filter(k => !voci[0][k] && !nonServe(k, voci[0]));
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
  const senza = !f.bloccata && !f.codificata && righe.length > 0 && righe.every(senzaProposta);
  // Senza proposta lo dice già «Nessuna proposta…»: che non ci fossero segnali è la causa, e sta in «Per l'ufficio».
  if (perche && !RIGUARDA_RIGHE.test(perche) && !(senza && /^Nessun segnale /.test(perche))) metti('motivo', perche);
  if (!String(f.famiglia || '').trim()) out.push({ tipo: 'famiglia', testo: 'Fornitore non ancora classificato.' });
  if (f.daGuardare && !RIGUARDA_RIGHE.test(f.daGuardare)) metti('guardare', accenti(f.daGuardare));
  if (lunghi) out.find(d => d.tipo === 'rimando').testo = fraseDubbiLunghi(lunghi);
  // Il dubbio sulla codifica già data (divisa, senza lavorazione…): è ciò che si autorizza. Senza un dubbio scritto,
  // i campi che mancano si dicono lo stesso.
  if (f.dubbio) out.push({ tipo: 'codifica', testo: dubbioCodifica(f.dubbio, { divisaAVideo: (f.codifica || []).length > 1 }) });
  if (campiVuoti(f).length && !/\bsenza\b/i.test(f.dubbio || '')) out.push({ tipo: 'codifica', testo: fraseCampiMancanti(campiVuoti(f)) });
  if (senza) out.push({ tipo: 'senza-proposta', testo: 'Nessuna proposta di codifica dal giro.' });
  // Rosso e giallo: pallino e motivo stanno sulla riga; qui solo una frase corta che le richiama, il rosso prima
  // (Responsabile App, 21/12/2026 20:34, scelta a: lo stesso dato non compare due volte, il riquadro si accorcia).
  // Con una riga sola non serve dirlo, e una riga uguale alla fattura prima non ha un giallo da spiegare (30/12/2026).
  const daDire = righe.length < 2 ? [] : righe.filter(x => x.colore !== 'giallo' || motivoCorto(motivoDiRiga(x, f)) !== TESTI.ugualePrima);
  const colori = ['rosso', 'giallo'].map(c => [c, daDire.filter(x => x.colore === c).map(x => x.numeroLinea)]).filter(([, ns]) => ns.length);
  if (colori.length) {
    // Tante righe si contano: l'elenco dei numeri non si legge.
    const parti = colori.map(([c, ns]) => (ns.length > RIGHE_ELENCATE ? `${COLORI_DUBBIO[c]} ${ns.length} righe` : `${COLORI_DUBBIO[c]} ${ns.length === 1 ? 'la' : 'le'} ${elencoRighe(ns)}`));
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
  if (ULTIME_UFF.test(String((s.fattura || {}).motivoBlocco || '').trim())) return 'Proposta del giro: le ultime tre codifiche del fornitore sono su UFF.';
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
  filtri: { fornitore: '', giorno: '', modo: 'entro' }, // un pezzo del nome; il giorno (AAAA-MM-GG) e come si prende: 'entro' | 'proprio'
  bloccoGruppo: '',  // il gruppo (GRUPPI) del pannello di conferma in blocco
  accese: new Set(), // le fatture con la casella accesa in quel pannello: stanno qui, non nella pagina, che si ridisegna
  cadute: new Set(), // le spunte tolte da quel pannello perché la fattura è uscita dalla vista o è cambiata
  pannello: '',      // '' | 'blocco' | 'chiudi' | 'straordinario' | 'no' | 'rinvio'
  avvisi: [],        // [{ id, err, riprova }]
  pdf: { chiave: '', url: '', stato: '', pagine: null },
  sospesa: null,     // la scelta in attesa con «Annulla»: { passo, prima, frase, chiave, bozza, modo, timer }
  proposto: {},      // i campi ancora quelli proposti dal giro e non toccati: { numeroLinea: Set(campi) } (n. 58)
  misto: {},         // i campi dove le righe non coincidono, passando a «tutta la fattura»: { 0: Set(campi) }
  altra: {},         // le righe con «Altra commessa…»: { numeroLinea: true }
  ripristina: null,  // la bozza da rimettere dopo «Annulla»: { chiave, bozza, modo }
  altriFiltri: false, // «Altri filtri» aperto: «Mostra» e «Scadenza» a vista
  elencoChiuso: false, // n. 75: sotto i 1.700 px, aperta una fattura, l'elenco è una striscia di 56 px
};
let turno = 0;
let elPagina = null;

// --- La coda degli invii (uno alla volta, nell'ordine) ------------------------------
// Dal 23/12/2026 si autorizza appena codificato: l'ordine conta. Una scelta parte solo quando quella prima ha avuto
// risposta, anche con la rete lenta e anche se quella prima era partita fuori dalla coda.
//   chiavi     le fatture toccate
//   tipo       'codifica' | 'autorizza' | '': un'autorizzazione non parte se la codifica sotto non è passata
//   riapplica  rimette la scelta a video sopra i dati nuovi
//   finito     si risolve quando l'invio è finito, riuscito o no, o quando la scelta non parte più
const coda = [];
let corrente = null;
// Le scelte partite fuori dalla coda (mandaSubito) di cui si aspetta la risposta.
const inVolo = new Set();
// Gli invii non ancora finiti, nell'ordine in cui arrivano al server; la scelta con «Annulla» non è ancora un invio.
// `corrente` già partita da sola è fra quelle in volo; fermata, non è più un invio: contarla farebbe aspettare a vuoto.
const inAttesa = () => [...inVolo, ...(corrente && !corrente.partita ? [corrente] : []), ...coda];
const suFattura = (passo, chiave) => (passo.chiavi || []).includes(chiave);
// Le scelte mandate si ricordano sul dispositivo finché il server non risponde: il browser a volte perde quelle partite
// alla chiusura della pagina, e alla riapertura lo si dice (scelte-sospese.js). Un passo le porta in `sospesa(chiave)`.
function ricorda(passo) {
  if (!passo.sospesa || passo.segni) return;
  togliPerse(passo.chiavi, passo.tipo === 'codifica');
  passo.segni = new Map(passo.chiavi.map(k => [k, ricordaScelta({ chiave: k, ...passo.sospesa(k) }, improntaCodifica)]));
}
// Solo i ricordi di questo passo: una scelta data dopo sulla stessa fattura ha il suo.
// Le riletture e la chiusura del giro non hanno chiavi.
function dimentica(passo, chiavi = passo.chiavi || []) {
  for (const k of chiavi) if (passo.segni && passo.segni.has(k)) dimenticaScelta(passo.segni.get(k));
}
// L'avviso «non è partita» vale finché la scelta non si ridà.
function togliPerse(chiavi, codifica) {
  st.avvisi = st.avvisi.flatMap(a => {
    if (!a.perse || (a.gruppo === 'codifica') !== codifica) return [a];
    const perse = a.perse.filter(k => !chiavi.includes(k));
    return perse.length ? [{ ...a, perse, frase: frasePerse(a.gruppo, perse) }] : [];
  });
}
const PERSE = {
  codifica: ['La codifica', 'codifiche'],
  autorizza: ['L\'autorizzazione', 'autorizzazioni'],
  decisione: ['La decisione', 'decisioni'],
};
// Prima che cosa è successo, poi i nomi (Designer, 30/12/2026).
const frasePerse = (gruppo, chiavi, nome = nomeFattura) => (chiavi.length === 1
  ? `${PERSE[gruppo][0]} per ${nome(chiavi[0])} non è partita: ridalla.`
  : `${chiavi.length} ${PERSE[gruppo][1]} non sono partite, ridalle: ${elencoNomi(chiavi, nome)}.`);
// La stessa frase a video, col nome di ogni fattura che la apre: al posto del nome un segno, poi il pulsante.
const vistaPerse = a => e(frasePerse(a.gruppo, a.perse, k => `\u0001${a.perse.indexOf(k)}\u0001`)).replace(/\u0001(\d+)\u0001/g, (_, i) => {
  const k = a.perse[Number(i)];
  return fattura(k) ? `<button type="button" class="gf-nesso gf-avviso-fattura" data-chiave="${e(k)}">${e(nomeFattura(k))}<span class="gf-nesso-segno" aria-hidden="true"></span></button>` : '';
});
// Alla riapertura: le scelte ancora ricordate di cui questa pagina non sa niente. Passati i 15 secondi si rilegge il
// giro, in coda come ogni rilettura; ciò che non c'è non è partito. Se non si legge non si dice niente, e resta ricordato.
function dicePerse(ancora) {
  const libera = f => !inAttesa().some(p => suFattura(p, f.chiave)) && !(st.sospesa && suFattura(st.sospesa.passo, f.chiave));
  return sceltePerse(st.dati.fatture.filter(libera), improntaCodifica, () => new Promise(ok => {
    if (!ancora()) { ok(null); return; }
    accoda({
      rilettura: true,
      cosa: 'Rilettura del giro',
      fai: () => chiama('giro').catch(() => null),
      dopo: d => {
        // Letto dopo ogni scelta di questa pagina: quelle con una scelta nuova non si guardano.
        const fatture = d ? d.fatture.filter(libera) : null;
        if (d) riletto(d);
        ok(fatture);
      },
    });
  })).then(perse => {
    if (!perse || !ancora()) return;
    for (const gruppo of Object.keys(PERSE)) {
      const chiavi = perse.filter(x => x.gruppo === gruppo && libera(x)).map(x => x.chiave);
      st.avvisi = st.avvisi.filter(a => a.gruppo !== gruppo);
      if (chiavi.length) st.avvisi.push({ id: nuovoId(), err: { caso: 'scelta_persa' }, gruppo, perse: chiavi, frase: frasePerse(gruppo, chiavi) });
    }
    disegna();
  }).catch(err => console.error(err));
}
function daFinire(passo) {
  passo.partita = false;
  passo.concluso = false;
  ricorda(passo);
  passo.finito = new Promise(ok => { passo.finisci = ok; });
  return passo;
}
// La scelta di queste fatture torna a video sopra lo stato appena arrivato (o tutte, senza `chiavi`).
function riapplica(chiavi = null, tranne = null) {
  const mie = p => (p.chiavi || []).filter(k => !chiavi || chiavi.includes(k));
  for (const p of inAttesa()) if (p !== tranne && p.riapplica && mie(p).length) p.riapplica(mie(p));
  const s = st.sospesa;
  if (s && s.passo.riapplica && mie(s.passo).length) s.prima = s.passo.riapplica(mie(s.passo)) || s.prima;
}
// Su questa fattura c'è già una scelta data dopo `passo`, in coda o con «Annulla».
const sceltaDopo = (passo, chiave) => inAttesa().some(p => p !== passo && suFattura(p, chiave)) || Boolean(st.sospesa && suFattura(st.sospesa.passo, chiave));
// Su questa fattura c'è già una decisione in viaggio o con «Annulla».
const decisaInCoda = chiave => [...inAttesa(), ...(st.sospesa ? [st.sospesa.passo] : [])].some(p => p.tipo !== 'codifica' && !p.concluso && suFattura(p, chiave));
const nomeFattura = k => { const f = fattura(k); return f ? `${f.fornitore} ${f.numero}` : ''; };
const elencoNomi = (chiavi, nome = nomeFattura) => `${chiavi.slice(0, 3).map(nome).join(', ')}${chiavi.length === 4 ? ' e un\'altra' : chiavi.length > 4 ? ` e altre ${chiavi.length - 3}` : ''}`;
// Toglie queste fatture dagli invii non ancora partiti che `quali` sceglie; un invio rimasto vuoto non parte. Torna le tolte.
function togliDagliInvii(chiavi, quali) {
  const tolte = [];
  const toglie = p => {
    if (!quali(p)) return false;
    const sue = p.chiavi.filter(k => chiavi.includes(k));
    if (!sue.length) return false;
    tolte.push(...sue);
    // Non parte, e si dice qui. Ma se la pagina si sta chiudendo (la codifica cade per quello) non lo legge nessuno: si
    // dimentica fra due secondi, e in una pagina chiusa non succede.
    const fermati = { segni: p.segni, chiavi: sue };
    setTimeout(() => dimentica(fermati), 2000);
    p.togli(sue);
    if (p.chiavi.length) return false;
    p.partita = true; // non deve più partire
    if (p.finisci) p.finisci();
    return true;
  };
  if (corrente && corrente.attende) toglie(corrente);
  for (const p of [...coda]) if (toglie(p)) coda.splice(coda.indexOf(p), 1);
  if (st.sospesa && toglie(st.sospesa.passo)) { clearTimeout(st.sospesa.timer); st.sospesa = null; }
  return tolte;
}
// La codifica di queste fatture non è passata: l'autorizzazione che la seguiva non parte. Torna le fatture ferme.
const fermaAutorizzazioni = chiavi => togliDagliInvii(chiavi, p => p.tipo === 'autorizza');
// Per una fattura sola la frase va in coda all'errore della codifica, o a parte dove «va ridata dopo la codifica» non è vero
// (Designer, 23/12/2026 09:15); per un blocco è una riga del suo riquadro. Se poi la codifica passa, la frase cambia: manca
// solo l'autorizzazione (Designer, 23/12/2026 11:45). `nomi` di `n` fatture.
const fraseFerme = (n, nomi) => `${nomi}: ${n === 1 ? 'L\'autorizzazione non è partita' : 'Le autorizzazioni non sono partite'}, perché la codifica non è stata salvata.`;
const fraseSalvate = (n, nomi) => `${nomi}: ${n === 1 ? 'La codifica ora è salvata. L\'autorizzazione va ridata.' : 'Le codifiche ora sono salvate. Le autorizzazioni vanno ridate.'}`;
function avvisaFerma(chiave, nome) {
  st.avvisi.push({ id: nuovoId(), err: { caso: 'autorizzazione_ferma' }, ferma: chiave, nome, frase: fraseFerme(1, nome) });
}
// Un riquadro solo per ogni invio del blocco, con le fatture rimaste com'erano: una riga per motivo, coi nomi (Designer,
// 23/12/2026 10:23). È un avviso con `invio`:
//   righe  [{ err, chiavi, passi }]: `passi` sono gli invii che «Riprova» rimanda, solo per le fatture di quella riga
//   ferme  le autorizzazioni non partite perché la loro codifica è in questo blocco e non è salvata
//   salvate  quelle ferme la cui codifica intanto è passata, da «Riprova» o dalla scheda: resta da ridare l'autorizzazione
//   nomi   come si chiamava ogni fattura alla conferma del blocco: una può uscire dal giro prima che il riquadro compaia
const ORDINE_MOTIVI = ['decisione_cambiata', 'gia_autorizzata', 'codifica_cambiata', 'codifica_rifiutata', 'codifica_autorizzata', 'fase_non_valida', 'blocco_saltate'];
const MOTIVI_BLOCCO = {
  // Niente «ripeti la scelta»: ha deciso un altro, e prima si legge la sua decisione (Designer, 23/12/2026 12:55).
  decisione_cambiata: n => (n === 1 ? 'Intanto la decisione è cambiata. Guardala prima di sceglierne un\'altra.' : 'Intanto le decisioni sono cambiate. Guardale prima di sceglierne altre.'),
  gia_autorizzata: n => (n === 1 ? 'La fattura era già autorizzata: non si autorizza di nuovo.' : 'Le fatture erano già autorizzate: non si autorizzano di nuovo.'),
  codifica_cambiata: n => `La codifica è cambiata. ${n === 1 ? 'Guardala' : 'Guardale'} e ripeti la scelta.`,
  codifica_rifiutata: n => `Il giro ha rifiutato la codifica. ${n === 1 ? 'Codificala' : 'Codificale'} di nuovo.`,
  codifica_autorizzata: n => (n === 1 ? 'La fattura è già autorizzata. Prima va rinviata o non autorizzata.' : 'Le fatture sono già autorizzate. Prima vanno rinviate o non autorizzate.'),
  fase_non_valida: () => 'La fase proposta non è accettata per la commessa.',
  blocco_saltate: (n, cosa) => (cosa === 'codifica' ? 'Proposta incompleta o già codificata.' : 'Senza una codifica che si vede, o già decisa.'),
};
const postoMotivo = r => { const i = ORDINE_MOTIVI.indexOf(r.err.caso); return i < 0 ? ORDINE_MOTIVI.length : i; };
const rimaste = a => [...new Set([...a.righe.flatMap(r => r.chiavi), ...a.ferme])];
const vuoto = a => !rimaste(a).length && !a.salvate.length;
// Queste fatture escono dalle righe; una riga vuota se ne va.
function togliDalleRighe(a, chiavi) {
  for (const r of a.righe) {
    if (!r.chiavi.some(k => chiavi.includes(k))) continue;
    r.chiavi = r.chiavi.filter(k => !chiavi.includes(k));
    for (const p of r.passi) if (p.chiavi.some(k => chiavi.includes(k))) p.togli(chiavi);
    r.passi = r.passi.filter(p => p.chiavi.length);
  }
  a.righe = a.righe.filter(r => r.chiavi.length);
}
// Le fatture ferme di un invio vanno nel suo riquadro, anche se arrivano in più risposte (blocco lungo, «Riprova»).
function segnaRimaste({ invio, tipo, nomi }, nuove, ferme) {
  if (!nuove.length && !ferme.length) return;
  let a = st.avvisi.find(x => x.invio === invio);
  if (!a) { a = { id: nuovoId(), err: { caso: 'blocco' }, invio, cosa: tipo, righe: [], ferme: [], salvate: [], nomi }; st.avvisi.push(a); }
  for (const { err, chiavi, passo } of nuove) {
    togliDalleRighe(a, chiavi);
    let r = a.righe.find(x => x.err.caso === err.caso);
    if (!r) { r = { err, chiavi: [], passi: [] }; a.righe.push(r); }
    r.chiavi.push(...chiavi);
    if (passo) r.passi.push(passo);
  }
  a.righe.sort((x, y) => postoMotivo(x) - postoMotivo(y));
  // Già autorizzata: non c'è niente da ridare, e la sua riga dice già che cosa fare (Designer, 23/12/2026 12:14).
  const giaAutorizzate = a.righe.filter(r => ['codifica_autorizzata', 'gia_autorizzata'].includes(r.err.caso)).flatMap(r => r.chiavi);
  a.ferme = [...new Set([...a.ferme, ...ferme])].filter(k => !giaAutorizzate.includes(k));
  a.salvate = a.salvate.filter(k => !a.ferme.includes(k));
}
// Su queste fatture ha deciso un altro (rinviata, rifiutata o già autorizzata): l'autorizzazione non è più «da ridare», in nessun avviso (Designer, 23/12/2026 12:55).
const DECISE = ['decisione_cambiata', 'gia_decisa', 'gia_autorizzata'];
function deciseDaAltri(chiavi) {
  const via = k => chiavi.includes(k);
  st.avvisi = st.avvisi.filter(a => {
    if (!a.invio) return !(a.ferma && via(a.ferma));
    a.ferme = a.ferme.filter(k => !via(k));
    a.salvate = a.salvate.filter(k => !via(k));
    return !vuoto(a);
  });
}
// Una scelta su queste fatture è arrivata, dalla scheda o da un blocco: il loro errore di prima non vale più (n. 56). Se è una
// decisione escono anche dalle autorizzazioni non partite; se è la codifica, lì e in un blocco di autorizzazioni resta da
// ridare l'autorizzazione, e la codifica del blocco ancora in coda («Riprova» in due riquadri) non serve più.
function arrivate(chiavi, decisione) {
  if (!decisione) togliDagliInvii(chiavi, p => p.tipo === 'codifica' && Boolean(p.invio));
  st.avvisi = st.avvisi.filter(a => !a.chiave || !chiavi.includes(a.chiave)).flatMap(a => {
    if (a.invio) {
      // Di queste non c'è un'autorizzazione da ridare: ha deciso un altro, o sono già autorizzate.
      const altrui = a.righe.filter(r => ['decisione_cambiata', 'gia_autorizzata'].includes(r.err.caso)).flatMap(r => r.chiavi);
      const daRidare = (a.cosa === 'autorizza' ? rimaste(a) : a.ferme).filter(k => chiavi.includes(k) && !altrui.includes(k));
      togliDalleRighe(a, chiavi);
      if (decisione) a.salvate = a.salvate.filter(k => !chiavi.includes(k));
      else a.salvate.push(...daRidare);
      a.ferme = a.ferme.filter(k => !chiavi.includes(k));
      return vuoto(a) ? [] : [a];
    }
    if (!a.ferma || !chiavi.includes(a.ferma)) return [a];
    return decisione ? [] : [{ ...a, salvata: true, frase: fraseSalvate(1, a.nome) }];
  });
}
// Qui la codifica non va rifatta (già autorizzata, già data, giro chiuso, fattura uscita dal giro): «va ridata dopo la codifica» sarebbe falso, e
// l'autorizzazione ferma si dice a parte; se è già autorizzata non si dice.
const SENZA_CODA = ['codifica_autorizzata', 'codifica_bloccata', 'giro_chiuso', 'fattura_non_trovata'];
const testoAvviso = a => `${a.frase || fraseDi(a.err)}${a.coda ? ` ${a.coda}` : ''}`;
// La fine di un invio, dalla coda o da mandaSubito: riuscito si aggiorna; fallito la fattura torna com'era e
// l'avviso dice perché. `errore` è null se è riuscito.
function concludi(passo, r, errore) {
  passo.concluso = true;
  try {
    if (errore) throw errore;
    dimentica(passo);
    if (passo.chiave) arrivate([passo.chiave], passo.tipo !== 'codifica');
    if (passo.dopo) passo.dopo(r);
  } catch (x) {
    // Senza un no del server non si sa se è arrivata: resta ricordata.
    if (rifiutato(x)) dimentica(passo);
    passo.segni = null; // un «Riprova» la ricorda da capo
    const err = passo.traduci ? passo.traduci(x) : x;
    if (passo.annulla) passo.annulla(err);
    // L'errore di una scelta sulla fattura sta sotto la barra della scheda, mai in testa alla pagina
    // (Designer, n. 55): senza il nome della fattura, perché la scheda è quella.
    // Se intanto si è passati a un'altra fattura lì non si vedrebbe: allora sta in testa, col nome.
    const aperta = Boolean(passo.chiave) && passo.chiave === st.chiave;
    const ferme = passo.tipo === 'codifica' ? fermaAutorizzazioni(passo.chiavi) : [];
    // Resta detto anche se «Riprova» cade di nuovo: l'autorizzazione va ridata comunque.
    if (passo.chiave && ferme.length) passo.daRidare = true;
    const unito = Boolean(passo.daRidare) && !SENZA_CODA.includes(err.caso);
    // Un blocco caduto tutto sta nel riquadro del suo invio, con le fatture che portava.
    if (passo.invio) segnaRimaste(passo, [{ err, chiavi: [...passo.chiavi], passo: DA_RIPROVARE.includes(err.caso) ? passo : null }], ferme);
    else st.avvisi.push({ id: nuovoId(), err, riprova: DA_RIPROVARE.includes(err.caso) ? passo : null, cosa: passo.cosa, chiave: passo.chiave || '', sulComando: aperta, coda: unito ? TESTI.autorizzazioneFerma : '' });
    if (passo.daRidare && !unito && err.caso !== 'codifica_autorizzata') avvisaFerma(passo.chiave, passo.cosa);
  }
  // La risposta porta lo stato del server: le scelte fatte dopo sulla stessa fattura si rimettono sopra.
  // Un guasto nel ridisegno non deve fermare la coda: chi aspetta questo invio riparte comunque.
  try {
    if (passo.chiavi) riapplica(passo.chiavi, passo);
  } finally {
    if (passo.finisci) passo.finisci();
  }
  disegna();
}
async function svuotaCoda() {
  if (corrente) return;
  while (coda.length) {
    corrente = coda.shift();
    corrente.attende = true;
    while (inVolo.size && !corrente.partita) await Promise.all([...inVolo].map(p => p.finito));
    corrente.attende = false;
    let r = null;
    let errore = null;
    // Mentre aspettava può essere partita da sola (pagina che si chiude) o non dover più partire.
    if (corrente.partita) { corrente = null; continue; }
    try { r = await corrente.fai(); } catch (x) { errore = x; }
    const passo = corrente;
    try { concludi(passo, r, errore); } catch (x) { console.error(x); }
    corrente = null;
  }
  rileggiConta(haModuli);
}
// Gli invii di una fattura (o tutti) sono finiti.
async function finiti(chiave = '') {
  for (;;) {
    const p = inAttesa().filter(x => !chiave || suFattura(x, chiave)).pop();
    if (!p) return;
    await p.finito;
    await null; // chi l'ha concluso libera il posto
  }
}
// I dati del giro riletti: una casella accesa su una codifica che non è più quella si spegne (va guardata di nuovo),
// e le scelte non ancora arrivate si rimettono sopra.
function metti(d) {
  const prima = new Map(((st.dati && st.dati.fatture) || []).map(f => [f.chiave, improntaVista(f)]));
  st.dati = d;
  riapplica();
  for (const f of st.dati.fatture) {
    if (prima.get(f.chiave) === improntaVista(f) || !st.accese.delete(f.chiave)) continue;
    if (st.pannello === 'blocco') st.cadute.add(f.chiave);
  }
  ricontaNumeri();
}
// Il giro riletto dal server quando una codifica è cambiata sotto gli occhi. Passa dalla coda, così nessun'altra
// scrittura è a metà.
function rileggi() {
  if (coda.some(p => p.rilettura)) return;
  accoda({
    rilettura: true,
    cosa: 'Rilettura del giro',
    fai: () => chiama('giro'),
    dopo: riletto,
  });
}
function riletto(d) {
  metti(d);
  const aperta = fattura(st.chiave);
  if (!aperta || !passaIFiltri(aperta)) { const x = elencoVisibile()[0]; apri(x ? x.chiave : '', false); return; }
  const vista = st.scheda && st.scheda.fattura;
  if (vista && (!stessaCodifica(vista, aperta) || vista.decisioneEvento !== aperta.decisioneEvento)) {
    caricaScheda(aperta.chiave, true).then(() => disegna()).catch(() => {});
  }
}
// La codifica in breve come testo solo: due uguali sono la stessa codifica sulle stesse righe. Con il dubbio è tutto
// ciò che si è visto (la funzione confronta le stesse cose).
const improntaCodifica = voci => (voci || []).map(v => [...CAMPI.map(k => v[k] || ''), v.righe, (v.linee || []).join(',')].join('|')).sort().join('\n');
const improntaVista = f => `${improntaCodifica(f.codifica)}\n${f.dubbio || ''}`;
const stessaCodifica = (a, b) => improntaVista(a) === improntaVista(b) && a.bloccata === b.bloccata && a.codificata === b.codificata;
function accoda(passo) {
  coda.push(daFinire(passo));
  svuotaCoda();
}
// Una richiesta di scrittura: si firma subito, così alla chiusura della pagina parte senza attese (mandaSubito); un
// «Riprova», una richiesta cambiata dopo la firma (`rifai`) o rimasta in coda troppo a lungo (la funzione accetta la
// firma per due minuti) la rifà da capo. `parametri` è una funzione.
const FIRMA_BUONA_MS = 60000;
function scrittura(azione, parametri) {
  const firmata = Date.now();
  let pronta = null;
  let usata = false;
  let cambiata = false;
  const buona = () => !cambiata && Date.now() - firmata < FIRMA_BUONA_MS;
  const preparata = prepara(azione, parametri()).then(x => { pronta = x; return x; }).catch(() => null);
  return {
    preparata,
    rifai: () => { cambiata = true; },
    fai: async () => {
      if (!usata && buona()) {
        usata = true;
        const x = pronta || await preparata;
        if (x && buona()) return invia(x);
      }
      usata = true;
      return chiama(azione, parametri());
    },
    // La pagina si chiude: parte adesso, fuori dalla coda. Se la firma non è ancora pronta (pagina chiusa subito dopo
    // la scelta) si aspetta solo lei. Torna la promessa della risposta, o null se la richiesta è già partita.
    subito: () => {
      if (usata) return null;
      usata = true;
      if (buona() && pronta) return invia(pronta, { keepalive: true });
      return (buona() ? preparata : Promise.resolve(null)).then(x => (x ? invia(x, { keepalive: true }) : chiama(azione, parametri())));
    },
  };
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
  ricorda(passo);
  const s = {
    passo, prima, frase, chiave: prima.chiave, bozza: st.bozza, modo: st.modo, pronta: !passo.preparata,
    timer: setTimeout(() => { mandaSospesa(); disegna(); }, ANNULLA_MS),
  };
  st.sospesa = s;
  // La riga con «Annulla» compare quando la richiesta è già firmata: da lì in poi, chiudere la
  // pagina la manda subito (mandaSubito); prima passano solo i millisecondi della firma.
  if (passo.preparata) passo.preparata.then(() => { s.pronta = true; if (st.sospesa === s) disegna(); });
}
// Fuori dalla coda, con la richiesta già firmata e `keepalive`: il browser la porta a termine anche a pagina chiusa. Se
// la pagina è ancora viva la risposta si ascolta come quelle della coda: un errore si vede.
function parteOra(passo) {
  const risposta = passo.subito ? passo.subito() : null;
  if (!risposta) return false;
  if (!passo.finisci) daFinire(passo);
  passo.partita = true;
  inVolo.add(passo);
  risposta.then(r => [r, null], err => [null, err]).then(([r, err]) => {
    inVolo.delete(passo);
    concludi(passo, r, err);
    rileggiConta(haModuli);
  });
  return true;
}
// La pagina si nasconde o si chiude: la scelta in attesa non aspetta i 6 secondi. Se si nasconde e altre scelte sono
// ancora in viaggio va in coda dietro di loro, così l'ordine resta. Se si chiude (`pagehide`) parte tutto ciò che
// resta, nell'ordine: qui l'ordine di arrivo non è garantito, e un'autorizzazione arrivata prima della sua codifica
// la funzione la rifiuta (la fattura resta da autorizzare).
function mandaSubito(chiude) {
  if (chiude) {
    if (corrente && corrente.attende) parteOra(corrente);
    for (const p of [...coda]) if (parteOra(p)) coda.splice(coda.indexOf(p), 1);
  }
  const s = st.sospesa;
  if (!s) return;
  if (!chiude && inAttesa().length) { mandaSospesa(); return; }
  clearTimeout(s.timer);
  st.sospesa = null;
  if (!parteOra(s.passo)) accoda(s.passo);
}
function annullaSospesa() {
  const s = st.sospesa;
  if (!s) return;
  clearTimeout(s.timer);
  st.sospesa = null;
  dimentica(s.passo);
  sostituisci(s.prima);
  st.ripristina = { chiave: s.chiave, bozza: s.bozza, modo: s.modo };
  st.scheda = null;
  st.chiave = '';
  apri(s.chiave, false);
}
if (typeof window !== 'undefined' && !window.__giroFattureSospesa) {
  window.__giroFattureSospesa = true;
  window.addEventListener('pagehide', () => mandaSubito(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') mandaSubito(false); });
  // Si cambia pagina nell'app: la scelta parte subito, non allo scadere dei 6 secondi.
  window.addEventListener('hashchange', () => { if (!location.hash.startsWith(ROTTA)) mandaSospesa(); });
}

// --- Letture -------------------------------------------------------------------------
async function caricaGiro({ tieniScelta = true } = {}) {
  // Le scelte ancora in viaggio prima arrivano, poi si legge: se no la lettura le farebbe sparire da video.
  await finiti();
  const d = await chiama('giro');
  metti(d);
  if (!tieniScelta || !d.fatture.some(f => f.chiave === st.chiave && passaIFiltri(f))) {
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
// `tieni`: una rilettura non chiesta dalla persona. Se la codifica è la stessa, ciò che sta scrivendo nei menù resta.
async function caricaScheda(chiave, tieni = false) {
  // Una scelta appena data su questa fattura prima arriva al server, poi si legge: la scheda la porta già.
  if (st.sospesa && suFattura(st.sospesa.passo, chiave)) mandaSospesa();
  await finiti(chiave);
  if (chiave !== st.chiave) return null;
  const s = await chiama('scheda', { chiave });
  if (chiave !== st.chiave) return null;
  const prima = st.scheda;
  st.scheda = s;
  if (tieni && st.bozza && prima && prima.fattura.chiave === chiave && stessaCodifica(prima.fattura, s.fattura)) return s;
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
  // Rifiutata dal giro, si può confermare anche la stessa di prima.
  const giaScritta = s.fattura.codificata && s.righe.every(r => r.codifica && uguali(r.codifica, st.modo === 'tutta' ? st.bozza[0] : st.bozza[r.numeroLinea]));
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
// I gruppi nell'ordine di GRUPPI, dentro ogni gruppo per numero crescente (Designer, n. 57: «105 dopo
// 104 si spiega da sé»).
const perNumero = (a, b) => String(a.numero).localeCompare(String(b.numero), 'it', { numeric: true });
const perScadenza = (a, b) => giornoScadenza(a.scadenza).localeCompare(giornoScadenza(b.scadenza)) || perNumero(a, b);
export function gruppiDi(fatture, confronta = perNumero) {
  return ORDINE_GRUPPI.map(id => ({ id, ...GRUPPI[id], fatture: fatture.filter(f => gruppoDi(f) === id).sort(confronta) })).filter(g => g.fatture.length);
}

// --- La scelta per fornitore e scadenza ----------------------------------------------
// Il nome senza badare a maiuscole, accenti, apostrofi e spazi doppi.
const nomePiano = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, '\'').toLowerCase().replace(/\s+/g, ' ').trim();
// La data a metà, con l'anno scritto una cifra per volta (0002, 0020…), non è ancora un filtro.
const giornoScelto = v => (/^20\d\d-\d\d-\d\d$/.test(v || '') ? v : '');
export const filtriAccesi = ({ fornitore = '', giorno = '' } = {}) => Boolean(nomePiano(fornitore) || giornoScelto(giorno));
// Col giorno scelto, «entro» tiene le scadenze fino a quel giorno compreso, «proprio» solo quelle di quel giorno. Una
// fattura senza scadenza non passa: quante sono si dice (`senzaScadenzaFuori`).
export function filtraFatture(fatture, { fornitore = '', giorno = '', modo = 'entro' } = {}) {
  const nome = nomePiano(fornitore);
  const scelto = giornoScelto(giorno);
  return fatture.filter(f => {
    if (nome && !nomePiano(f.fornitore).includes(nome)) return false;
    if (!scelto) return true;
    const sua = giornoScadenza(f.scadenza);
    return Boolean(sua) && (modo === 'proprio' ? sua === scelto : sua <= scelto);
  });
}
const senzaScadenzaFuori = fatture => (giornoScelto(st.filtri.giorno)
  ? filtraFatture(fatture, { fornitore: st.filtri.fornitore }).filter(f => !giornoScadenza(f.scadenza)).length : 0);
// `dove` dice di quale conto si parla: in testa è tutto l'elenco, nel riquadro del blocco il solo gruppo.
const fraseSenzaScadenza = (n, dove = '') => (n ? `${n} senza scadenza${dove} ${n === 1 ? 'resta' : 'restano'} fuori` : '');
// Scaduta: scadenza prima di oggi, giorno di Roma. Quella che scade oggi non lo è.
const oggi = () => giornoScadenza(new Date().toISOString());
// Una nota di credito non scade mai: la sua data è quella del documento (la dice la funzione, `notaCredito`).
export const eScaduta = (f, adesso = oggi()) => { const sua = giornoScadenza(f.scadenza); return !f.notaCredito && Boolean(sua) && sua < adesso; };
// Con «entro il» passano anche le scadute da tempo: quante sono, fra quelle a vista, si dice. Le note di credito passano il
// filtro con la loro data ma non si contano.
const fraseScadute = fatture => {
  if (!giornoScelto(st.filtri.giorno) || st.filtri.modo !== 'entro') return '';
  const n = fatture.filter(f => eScaduta(f)).length;
  return n ? `${n} già ${n === 1 ? 'scaduta' : 'scadute'}` : '';
};
const passaIFiltri = f => filtraFatture([f], st.filtri).length === 1;
// Col filtro della scadenza acceso l'ordine dentro i gruppi è per scadenza.
const inOrdine = () => (giornoScelto(st.filtri.giorno) ? perScadenza : perNumero);
// Nell'elenco e nel riquadro: la scadenza; di una nota di credito, la data del documento.
const conDataDocumento = (nome, f) => (f.data ? `${nome} del ${giornoIt(f.data)}` : nome);
const testoScadenza = f => {
  if (f.notaCredito) return conDataDocumento('Nota di credito', f);
  return giornoScadenza(f.scadenza) ? `${eScaduta(f) ? 'Scaduta' : 'Scade'} il ${giornoIt(giornoScadenza(f.scadenza))}` : TESTI.senzaScadenza;
};

const tuttiInOrdine = () => gruppiDi((st.dati && st.dati.fatture) || [], inOrdine()).flatMap(g => g.fatture);
// Decisa intanto da un altro: resta nell'elenco finché c'è il suo avviso, che dice di guardarla.
const daGuardare = k => st.avvisi.some(a => (a.invio ? a.righe.some(r => r.err.caso === 'decisione_cambiata' && r.chiavi.includes(k)) : a.err.caso === 'decisione_cambiata' && a.chiave === k));
const daMostrare = f => st.filtro === 'tutte' || f.daFare || f.registrazione === 'rifiutata' || daGuardare(f.chiave);
// «Mostra» prima, poi i filtri: il conto «N di M» è fra ciò che «Mostra» darebbe e ciò che resta a vista.
const primaDeiFiltri = () => tuttiInOrdine().filter(daMostrare);
function elencoVisibile() {
  return filtraFatture(primaDeiFiltri(), st.filtri);
}
const delGruppo = id => ((st.dati && st.dati.fatture) || []).filter(f => gruppoDi(f) === id).sort(inOrdine());
// Le fatture che il pannello del blocco mostra, e le sole che può confermare: il gruppo ristretto ai filtri.
const candidateBlocco = () => filtraFatture(delGruppo(st.bloccoGruppo), st.filtri);
// Chi può confermare in blocco: la codifica chi lavora al giro, l'autorizzazione chi supervisiona.
const puoiInBlocco = g => Boolean(g && g.cosa && st.dati && st.dati.giro && st.dati.giro.aperto && (g.cosa === 'codifica' || st.dati.autorizza));
// Il pulsante del gruppo sta sulla riga del titolo: a video la parola corta (il numero è nel
// titolo), nel suggerimento e per la voce quella intera.
const nomeBlocco = g => `${g.cosa === 'codifica' ? TESTI.confermaTutte : TESTI.autorizzaTutte} · ${g.fatture.length}`;
// Le etichette della riga, in un contenitore che va a capo (Designer, 23/12/2026): «Non registrata» e «✓ Già pagata» sulla stessa riga se ci stanno.
const etichetteRiga = (f, stato, rifiutata) => {
  const parti = [stato, rifiutata, giaPagata(f) ? `<span class="gf-rif gf-gia-pagata" title="Già pagata">${SPUNTA}Già pagata</span>` : ''].filter(Boolean);
  return parti.length ? `\n    <span class="gf-etichette">${parti.join('')}</span>` : '';
};
// La scadenza in breve, a destra: «31/12», o da quanti giorni è scaduta. L'anno si scrive se la data è lontana. Una già
// pagata non è scaduta: la data resta, senza rosso. La nota di credito non scade, e senza scadenza non si scrive niente.
const giorniFra = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
// Nell'elenco (`corta`), oltre i tre mesi bastano i mesi e poi gli anni: i giorni contati toglievano il posto alla fase.
const daQuanto = (giorni, corta) => {
  if (corta && giorni >= 730) return `${Math.floor(giorni / 365)} anni`;
  if (corta && giorni > 90) return `${Math.round(giorni / 30.44)} mesi`;
  return `${giorni} ${giorni === 1 ? 'giorno' : 'giorni'}`;
};
export function scadenzaBreve(f, adesso = oggi(), { corta = false } = {}) {
  if (f.notaCredito) return { testo: 'nota di credito', scaduta: false };
  const sua = giornoScadenza(f.scadenza);
  if (!sua) return { testo: '', scaduta: false };
  const giorni = giorniFra(sua, adesso);
  if (giorni > 0 && !f.pagata) return { testo: `scaduta da ${daQuanto(giorni, corta)}`, scaduta: true };
  const intera = giornoIt(sua);
  return { testo: Math.abs(giorni) > 300 ? intera : intera.slice(0, 5), scaduta: false };
}
// Commessa e fase, che dicono di che cosa si parla; attività e lavorazione stanno nel suggerimento.
export function codificaBreve(f) {
  const voci = f.codifica || [];
  if ((f.stato !== 'da-codificare' && !f.codificaVisibile) || !voci.length) return codificaInParole(f);
  const comune = k => (voci.every(v => v[k] === voci[0][k]) ? voci[0][k] : '');
  const commessa = comune('commessa') || [...new Set(voci.map(v => v.commessa).filter(Boolean))].join(', ');
  const fase = comune('fase') || (voci.some(v => v.fase) ? 'più fasi' : '');
  return [commessa, fase].filter(Boolean).join(' · ') || codificaInParole(f);
}
function rigaElenco(f) {
  const scelta = f.chiave === st.chiave;
  const inRegistrazione = f.registrazione === 'in-registrazione' ? '<span class="gf-reg" title="In registrazione">⟳</span>' : '';
  const rifiutata = f.registrazione === 'rifiutata' ? `<span class="gf-rif" title="Non registrata dal giro">${e(TESTI.nonRegistrata)}</span>` : '';
  // Il normale tace (30/12/2026): «Da codificare» e «Da autorizzare» li dice già il gruppo; si scrivono gli altri stati.
  const stato = f.daFare ? '' : `<span class="gf-stato ${pagataAutorizzata(f) ? 'gf-ok gf-pagata' : classeStato(f)}">${inRegistrazione}${pagataAutorizzata(f) ? `${SPUNTA}Pagata` : e(testoDecisione(f))}</span>`;
  const scadenza = scadenzaBreve(f, oggi(), { corta: true });
  const intera = codificaInParole(f, { intera: true });
  const resto = [`n. ${f.numero}`, f.societa, giornoScadenza(f.scadenza) || f.notaCredito ? testoScadenza(f) : '', intera].filter(Boolean);
  const nome = [f.fornitore, euro(f.totale), testoDecisione(f), giaPagata(f) ? 'Già pagata' : '', rifiutata ? TESTI.nonRegistrata : '', inRegistrazione ? 'In registrazione' : '', ...resto].filter(Boolean).join(', ');
  // Due righe: fornitore e totale; commessa e fase, a destra la scadenza. Una terza solo per ciò che esce dal normale.
  return `<li><button type="button" class="gf-riga${scelta ? ' gf-scelta' : ''}" data-chiave="${e(f.chiave)}" data-numero-fattura="${e(f.numero)}" data-stato="${e(f.stato)}" aria-current="${scelta ? 'true' : 'false'}" title="${e(resto.join('\n'))}" aria-label="${e(nome)}">
    <span class="gf-riga-testa"><span class="gf-fornitore">${e(f.fornitore)}</span><span class="gf-totale">${e(euro(f.totale))}</span></span>
    <span class="gf-riga-sotto"><span class="gf-riga-breve">${stato ? '' : inRegistrazione}${e(codificaBreve(f))}</span>${scadenza.testo ? `<span class="gf-riga-scadenza${scadenza.scaduta ? ' gf-scaduta' : ''}">${e(scadenza.testo)}</span>` : ''}</span>${etichetteRiga(f, stato, rifiutata)}
  </button></li>`;
}
// Un gruppo: testata col nome e il numero; il pulsante del blocco solo dove si può (n. 57).
function vistaGruppo(g) {
  return `<section class="gf-gruppo-elenco" data-gruppo="${e(g.id)}" aria-label="${e(g.nome)}">
    <header class="gf-gruppo-testa"><h3>${e(g.breve || g.nome)} · ${g.fatture.length}</h3>${puoiInBlocco(g)
    ? `<button type="button" class="btn btn-secondario btn-piccolo gf-blocco-gruppo" data-gruppo="${e(g.id)}" ${st.pannello ? 'disabled' : ''} title="${e(nomeBlocco(g))}" aria-label="${e(nomeBlocco(g))}">${e(g.cosa === 'codifica' ? 'Conferma' : TESTI.autorizzaTutte)}</button>` : ''}</header>
    <ul class="gf-elenco">${g.fatture.map(rigaElenco).join('')}</ul></section>`;
}
// Le due parti dell'elenco (e le decise, col filtro «tutte»), ognuna col suo totale.
function vistaElenco(lista) {
  const gruppi = gruppiDi(lista, inOrdine());
  return SEZIONI.map(z => ({ ...z, gruppi: gruppi.filter(g => g.sezione === z.id) })).filter(z => z.gruppi.length).map(z => `<section class="gf-parte-elenco" data-parte="${e(z.id)}" aria-label="${e(z.nome)}">
    <h2 class="gf-parte-testa">${e(z.nome)} · ${z.gruppi.reduce((n, g) => n + g.fatture.length, 0)}</h2>
    ${z.gruppi.map(vistaGruppo).join('')}</section>`).join('');
}

// Un pannello sopra le colonne è aperto: i pulsanti in testa si spengono (Designer, 18/12/2026).
const pannelloGrande = () => st.pannello === 'blocco' || st.pannello === 'chiudi' || st.pannello === 'straordinario';
function testa() {
  const d = st.dati;
  const g = d && d.giro;
  const n = (d && d.numeri) || {};
  const autorizza = Boolean(d && d.autorizza);
  const chiusura = d && d.richieste ? d.richieste.find(r => r.tipo === 'ChiudiGiro' && g && r.idGiro === g.id) : null;
  // Giro straordinario: la richiesta in corso (Nuova, Presa) blocca il pulsante; una finita in Errore o Rifiutata si vede, con la frase di Esito,
  // ma solo se è la richiesta straordinaria più recente, e il pulsante resta attivo. Una Fatta non si mostra.
  const straordinarie = d && d.richieste ? d.richieste.filter(r => r.tipo === 'GiroStraordinario').sort((a, b) => String(b.quando || '').localeCompare(String(a.quando || ''))) : [];
  const inCorso = straordinarie.find(r => r.stato === 'Nuova' || r.stato === 'Presa') || null;
  const finita = !inCorso && straordinarie[0] && (straordinarie[0].stato === 'Errore' || straordinarie[0].stato === 'Rifiutata') ? straordinarie[0] : null;
  const straord = inCorso;
  const straordVista = inCorso || finita;
  const pulsanti = autorizza && g && g.aperto ? `
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-chiudi" ${(chiusura && chiusura.stato !== 'Errore' && chiusura.stato !== 'Rifiutata') || pannelloGrande() ? 'disabled' : ''}>Chiudi il giro</button>` : '';
  const straordinario = autorizza ? `<button type="button" class="btn btn-secondario btn-piccolo" id="gf-straordinario" ${straord || pannelloGrande() ? 'disabled' : ''}>Giro straordinario</button>` : '';
  const richiesta = r => (r ? `<p class="gf-richiesta tenue" data-richiesta="${e(r.tipo)}" data-stato="${e(r.stato)}">${r.tipo === 'ChiudiGiro' ? 'Chiusura' : 'Giro straordinario'} chiesta ${e(oraIt(r.quando))}: ${e({
    Nuova: 'in attesa del giro', Presa: 'il giro ci sta lavorando', Fatta: 'fatta', Rifiutata: 'rifiutata', Errore: 'non riuscita',
  }[r.stato] || r.stato)}${r.esito ? ` · ${e(r.esito)}` : ''}</p>` : '');
  return `<header class="gf-testa">
    <div class="gf-testa-riga">
      <div class="gf-numeri" role="group" aria-label="Numeri del giro">${numeriGiro(n)}</div>
      ${infoInTesta(g) ? `<span class="gf-info tenue" id="gf-info">${infoGiro(g)}</span>` : ''}
      <span class="gf-pulsanti gruppo-pulsanti">${pulsanti}${straordinario}</span>
    </div>
    ${richiesta(chiusura)}${richiesta(straordVista)}
  </header>`;
}

// Quando è aperto il giro e quando è aggiornato: in fondo all'elenco. In testa solo se conta: nessun giro, giro chiuso,
// dati più vecchi di un giorno (30/12/2026).
const GIORNO_MS = 24 * 60 * 60 * 1000;
export const giroVecchio = (g, adesso = Date.now()) => Boolean(g && g.aggiornatoIl) && adesso - Date.parse(g.aggiornatoIl) > GIORNO_MS;
const infoInTesta = g => !g || !g.aperto || giroVecchio(g);
const infoGiro = g => (g
  ? `${g.tipo === 'Straordinario' ? 'Giro straordinario' : 'Giro settimanale'} aperto ${e(oraIt(g.apertoIl))}${g.aggiornatoIl ? ` · <span${giroVecchio(g) ? ' class="gf-vecchio"' : ''}>aggiornato ${e(oraIt(g.aggiornatoIl))}</span>` : ''}${g.aperto ? '' : ` · <strong>chiuso ${e(oraIt(g.chiusoIl))}</strong>`}`
  : e(TESTI.senzaGiro));
function piedeElenco() {
  const d = st.dati;
  if (!d) return '';
  const g = d.giro;
  const n = (d.numeri || {}).fatture || 0;
  return `<p class="gf-piede-elenco"><span data-numero="fatture"><strong>${n}</strong> ${n === 1 ? 'fattura' : 'fatture'} nel giro</span>${infoInTesta(g) ? '' : `<span id="gf-info">${infoGiro(g)}</span>`}</p>`;
}

// I numeri: quante restano da fare, poi di che cosa sono fatte. Gli zeri non si scrivono (30/12/2026). La somma torna
// sempre: Fatture (in fondo all'elenco) = da codificare (anche già decise) + da autorizzare + autorizzate (anche dal
// giro) + non autorizzate + rinviate. «In registrazione» è la scelta dell'app che il giro non ha ancora recepito: parte
// degli altri. Una decisione che il giro ha rifiutato torna nel gruppo di prima: la riga porta «Non registrata».
function numeriGiro(n) {
  const voci = [
    ['da-codificare', n.daCodificare, 'da codificare', 'da codificare'], ['da-autorizzare', n.daAutorizzare, 'da autorizzare', 'da autorizzare'],
    ['autorizzate', n.autorizzate, 'autorizzata', 'autorizzate'], ['non-autorizzate', n.nonAutorizzate, 'non autorizzata', 'non autorizzate'],
    ['rinviate', n.rinviate, 'rinviata', 'rinviate'], ['in-registrazione', n.inRegistrazione, 'in registrazione', 'in registrazione'],
  ].filter(([, quante]) => quante > 0);
  return `<span class="gf-numero gf-da-fare" data-numero="da-fare"><strong>${n.daFare || 0}</strong> da fare</span>${voci.length ? `<span class="gf-numeri-resto">${voci.map(([id, quante, una, tante]) => `<span class="gf-numero" data-numero="${id}"><strong>${quante}</strong> ${quante === 1 ? una : tante}</span>`).join('<span aria-hidden="true"> · </span>')}</span>` : ''}`;
}

// L'avviso con l'autorizzazione da ridare sta sotto i comandi solo se i comandi ci sono: con la scheda non caricata o il giro
// chiuso sta in testa, col nome, se no non si vedrebbe.
const sottoIComandi = a => Boolean(a.sulComando && (!a.coda || (st.scheda && st.scheda.fattura.chiave === a.chiave && st.dati && st.dati.giro && st.dati.giro.aperto)));
// Il riquadro di un invio del blocco: titolo col conto, una riga per motivo, poi le autorizzazioni non partite (coi nomi, a
// meno che non siano tutte le fatture del riquadro) e per ultime quelle con la codifica ormai salvata. Il titolo conta le
// fatture con la codifica o la scelta non salvata; se non ne resta nessuna, quelle da autorizzare.
function vistaRimaste(a) {
  const n = rimaste(a).length;
  // Già ridata e non ancora arrivata: «va ridata» non si dice.
  const salvate = a.salvate.filter(k => !decisaInCoda(k));
  const s = salvate.length;
  if (!n && !s) return '';
  const titolo = n ? (n === 1 ? '1 fattura è rimasta com\'era' : `${n} fatture sono rimaste com'erano`) : (s === 1 ? '1 fattura è da autorizzare' : `${s} fatture sono da autorizzare`);
  const nomi = chiavi => elencoNomi(chiavi, k => a.nomi.get(k));
  const conMotivo = a.righe.flatMap(r => r.chiavi);
  const tutte = !s && conMotivo.length === a.ferme.length && a.ferme.every(k => conMotivo.includes(k));
  const riga = r => {
    const motivo = MOTIVI_BLOCCO[r.err.caso] ? MOTIVI_BLOCCO[r.err.caso](r.chiavi.length, a.cosa) : fraseDi(r.err);
    return `<li data-motivo="${e(r.err.caso || 'inatteso')}"><span>${e(`${nomi(r.chiavi)}: ${motivo}`)}</span>
      ${r.passi.length ? '<button type="button" class="btn btn-secondario btn-piccolo gf-riprova">Riprova</button>' : ''}</li>`;
  };
  const f = a.ferme.length;
  const ferme = tutte ? `${f === 1 ? 'Autorizzazione non partita' : `${f} autorizzazioni non partite`}: la codifica non è stata salvata.` : fraseFerme(f, nomi(a.ferme));
  return `<div class="avviso avviso-attenzione gf-avviso gf-rimaste" role="alert" data-caso="blocco" data-avviso="${e(a.id)}">
      <strong>${titolo}</strong>
      <ul>${a.righe.map(riga).join('')}${f ? `<li data-motivo="autorizzazione_ferma"><span>${e(ferme)}</span></li>` : ''}${s ? `<li data-motivo="codifica_salvata"><span>${e(fraseSalvate(s, nomi(salvate)))}</span></li>` : ''}</ul>
      <button type="button" class="btn btn-secondario btn-piccolo gf-chiudi-avviso" aria-label="Chiudi l'avviso">×</button></div>`;
}
function avvisi() {
  return st.avvisi.filter(a => !sottoIComandi(a) && !(a.salvata && decisaInCoda(a.ferma))).map(a => {
    if (a.invio) return vistaRimaste(a);
    // Rosso anche per una scelta persa: l'app l'aveva detta mandata (Designer, 30/12/2026).
    const giallo = !a.perse && (a.frase || DA_RIPROVARE.includes(a.err.caso));
    return `<div class="avviso ${giallo ? 'avviso-attenzione' : 'avviso-errore'} gf-avviso gruppo-pulsanti" role="alert" data-caso="${e(a.err.caso || 'inatteso')}" data-avviso="${e(a.id)}">
      <span>${a.cosa ? `${e(a.cosa)}: ` : ''}${a.perse ? vistaPerse(a) : e(testoAvviso(a))}</span>
      ${a.riprova ? '<button type="button" class="btn btn-secondario btn-piccolo gf-riprova">Riprova</button>' : ''}
      <button type="button" class="btn btn-secondario btn-piccolo gf-chiudi-avviso" aria-label="Chiudi l'avviso">×</button></div>`;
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
// Sotto il fornitore: «n. 78/001 del 18/12/2026 · Imf» e la scadenza. Arrivo, imponibile e il giorno esatto della
// scadenza stanno in «Per l'ufficio».
const documentoInParole = (f, numero) => `${f.notaCredito ? 'Nota di credito ' : ''}n. ${numero}${f.data ? ` del ${e(giornoIt(f.data))}` : ''}`;
function vistaScadenza(f) {
  const s = scadenzaBreve(f);
  if (f.notaCredito || !s.testo) return '';
  const giorno = giornoIt(giornoScadenza(f.scadenza));
  if (s.scaduta) return `<span class="gf-scadenza-scheda gf-scaduta" title="Scaduta il ${e(giorno)}">${e(s.testo.charAt(0).toUpperCase() + s.testo.slice(1))}</span>`;
  return `<span class="gf-scadenza-scheda">${f.pagata ? 'Scadenza' : 'Scade il'} ${e(giorno)}</span>`;
}
// Cosa manca per salvare: i campi vuoti o non validi, nell'ordine delle righe e dei campi (n. 58).
// Gli errori di una scelta sulla fattura aperta: sotto i comandi, mai in testa alla pagina (n. 55).
function erroriSulComando(chiave) {
  return st.avvisi.filter(a => a.sulComando && a.chiave === chiave).map(a => {
    const giallo = a.frase || DA_RIPROVARE.includes(a.err.caso);
    return `<div class="avviso ${giallo ? 'avviso-attenzione' : 'avviso-errore'} gf-avviso gf-errore-comando" role="alert" data-caso="${e(a.err.caso || 'inatteso')}" data-avviso="${e(a.id)}">
      <span>${e(testoAvviso(a))}</span>
      ${a.riprova ? '<button type="button" class="btn btn-secondario btn-piccolo gf-riprova">Riprova</button>' : ''}</div>`;
  }).join('');
}
export function mancanti() {
  if (!st.bozza || !st.scheda || st.scheda.fattura.bloccata) return [];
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
  return `Per confermare ${voci.length === 1 ? 'manca' : 'mancano'}: ${voci.join(', ')}.`;
}
let mancaOra = new Set();
// La codifica già data, come testo: una sola se vale per tutta la fattura, se no riga per riga.
const testoCampo = (campo, c) => (campo === 'lavorazione' ? nomeLavorazione(c.lavorazione) : c[campo]) || '';
const nonServe = (campo, c) => (campo === 'attivita' || campo === 'lavorazione') && (speseGenerali(c) || faseSenzaAttivita(c));
// I collegamenti allo Stato fatture, solo per chi può aprirli: la scheda di ogni fattura a chi supervisiona la
// Validazione fatture, l'elenco del cantiere a chi ha lo Stato fatture. Agli altri resta il testo.
// Il numero di riga lo dà la funzione, solo a chi può; senza, il numero della fattura resta testo.
export const numeroCollegato = (numero, id) => collegamento(numero, supervisiona('validazione-fatture') ? hrefScheda(id) : '', 'gf-nesso');
// Con più commesse di `massimo` restano testo: in una riga al massimo due collegamenti, le altre sono nella scheda.
export const commesseDi = (testo, massimo = Infinity) => (statoAccesso().statoFatture && String(testo || '').split(',').length <= massimo
  ? commesseCollegate(testo, 'gf-nesso') : e(testo));
// Una riga sola, «SNZ2.1 · Finitura alloggi». I campi che mancano li dice il riquadro in alto; dove il riquadro non c'è
// (fattura già decisa) li dice la riga stessa.
function vistaCodificaData(c, diVuoti) {
  const vuoti = ETICHETTE.filter(([k]) => !nonServe(k, c) && !testoCampo(k, c)).map(([k]) => k);
  const pieni = ETICHETTE.filter(([k]) => testoCampo(k, c));
  return `<p class="gf-codifica-data">${pieni.map(([k, etichetta]) => `<span data-campo-testo="${k}" title="${e(etichetta)}">${k === 'commessa' ? commesseDi(testoCampo(k, c)) : e(testoCampo(k, c))}</span>`).join(' · ')}${diVuoti && vuoti.length ? ` <span class="gf-vuoto-testo">${e(fraseCampiMancanti(vuoti))}</span>` : ''}</p>`;
}
// Più codifiche nella stessa fattura: ognuna una volta sola, con le sue righe, sopra i dubbi. Si vede ciò che si
// autorizza senza scorrere (Designer, 22/12/2026); riga per riga stanno nella tabella.
function vistaCodificheDate(f) {
  if (!f.codifica.length) return '';
  // Un collegamento per commessa, non per riga: sulla prima codifica che la porta.
  const prima = v => f.codifica.find(x => x.commessa === v.commessa) === v;
  return `<ul class="gf-codifiche-date">${f.codifica.map(v => `<li><strong>${prima(v) ? commesseDi(v.commessa || '') : e(v.commessa || '')}${e(parteCodifica(v).slice((v.commessa || '').length))}</strong> <span class="gf-righe-codifica">· ${v.righe} ${v.righe === 1 ? 'riga' : 'righe'}</span></li>`).join('')}</ul>`;
}
// Si autorizza solo una codifica che c'è, che si vede e senza correzioni a video non ancora confermate. Se è data
// nell'app non si aspetta che il giro la registri.
const autorizzabile = () => {
  const f = st.scheda && st.scheda.fattura;
  return Boolean(f && st.scheda.autorizza && f.decisione !== 'Autorizzata' && f.codificata && f.codificaVisibile && (f.bloccata || !codificaDaMandare()));
};
// Autorizzata da una persona: la codifica non si corregge finché non la si rinvia o non la si non autorizza.
const fermaCodifica = f => Boolean(f.codificata && !f.bloccata && f.decisione === 'Autorizzata');
const confermabile = () => Boolean(st.scheda && !st.scheda.fattura.bloccata && !fermaCodifica(st.scheda.fattura) && bozzaCompleta() && codificaDaMandare());
function vistaScheda() {
  const s = st.scheda;
  if (!st.chiave) return elencoVisibile().length ? `<p class="tenue gf-vuoto">${e(TESTI.scegli)}</p>` : '';
  if (!s) return '<p class="tenue gf-vuoto" aria-busy="true">Carico la fattura…</p>';
  const f = s.fattura;
  const aperto = Boolean(st.dati && st.dati.giro && st.dati.giro.aperto);
  const manca = mancanti();
  const soloLettura = f.bloccata;
  const ferma = fermaCodifica(f);
  // Dove la codifica non si tocca (già data, o autorizzata da una persona) si legge come testo: niente menù.
  const conMenu = !soloLettura && !ferma;
  const siCodifica = f.daFare;
  const daCorreggere = conMenu && f.codificata && Boolean(codificaDaMandare());
  mancaOra = new Set(manca.filter(() => aperto && siCodifica).map(m => `${m.n}:${m.campo}`));
  // La codifica già data, dalle sole righe che la portano. Una riga senza, se ha un importo, dice «manca»;
  // a importo zero (una descrizione, un riferimento) non dice niente.
  // Si autorizza ciò che si vede (Designer, 23/12/2026 09:15): anche una codifica data qui sta in chiaro sopra i dubbi; con
  // una correzione a video non confermata si toglie, perché due codifiche diverse insieme confondono.
  const siVede = f.codificata && f.codificaVisibile && !daCorreggere;
  // Vale quella data nell'app solo se copre tutte le righe, come nella funzione (`daApp`): se no (in Matrix, con una riga
  // rifiutata dal giro) vale quella del giro, ed è quella che si manda autorizzando.
  const daApp = s.righe.every(r => r.codifica);
  const codificaRiga = r => (!siVede ? null : daApp ? r.codifica : r.decisa === true ? r.proposta : null);
  const data = s.righe.map(codificaRiga).filter(Boolean);
  const unaSola = data.length > 0 && data.every(c => CAMPI.every(k => (c[k] || '') === (data[0][k] || '')));
  const testoRiga = r => {
    const c = codificaRiga(r);
    if (conMenu || !data.length || (c ? unaSola : !Number(r.importo))) return '';
    return `<span class="gf-codifica-riga">${e((c && parteCodifica(c)) || TESTI.manca)}</span>`;
  };
  // Sulla riga, in parole corte, solo ciò che è rosso o giallo; il testo intero nel suggerimento e in «Per l'ufficio».
  const motivoRiga = r => motivoDiRiga(r, f).replace(/ \| /g, ' · ');
  const corto = r => (r.colore === 'rosso' || r.colore === 'giallo' ? motivoCorto(motivoDiRiga(r, f)) : '');
  const righe = s.righe.map(r => `<tr data-linea="${r.numeroLinea}">
      <td class="gf-desc">${r.colore ? `<span class="gf-pallino gf-${e(r.colore)}" role="img" title="${e(motivoRiga(r))}" aria-label="${e(r.colore)}"></span>` : ''}${e(r.descrizione)}${corto(r) ? `<span class="gf-motivo" title="${e(motivoRiga(r))}">${e(corto(r))}</span>` : ''}${testoRiga(r)}</td>
      <td class="gf-num">${e(r.quantita ?? '')} ${e(r.um)}</td>
      <td class="gf-num">${e(euro(r.importo))}</td>
    </tr>${st.modo === 'riga' && conMenu ? `<tr class="gf-riga-codifica"><td colspan="3">${controlliCodifica(r.numeroLinea, st.bozza[r.numeroLinea], !aperto)}</td></tr>` : ''}`).join('');
  const intestaRighe = st.modo === 'riga' && conMenu ? `<tr class="gf-intesta-codifica"><th colspan="3">${intestazioneCodifica()}</th></tr>` : '';
  const stato = f.registrazione === 'in-registrazione' ? `<p class="gf-nota-stato" data-registrazione="in">${e(f.bloccata ? TESTI.decisioneInRegistrazione : TESTI.inRegistrazione)}</p>`
    : f.registrazione === 'rifiutata' ? `<p class="avviso avviso-attenzione gf-nota-stato" data-registrazione="rifiutata">Non registrata dal giro: ${e(String(f.motivoRifiuto || '').replace(/[.\s]+$/, ''))}. ${e(f.decaduta ? TESTI.decaduta : TESTI.ripeti)}</p>`
      : '';
  const giaPagataFrase = (g => (g ? `<p class="gf-gia-pagata-frase${g.avviso ? ' avviso avviso-attenzione' : ''}" data-gia-pagata="${e(g.chiave)}">${e(g.testo)}</p>` : ''))(fraseGiaPagata(f));
  const decisione = f.decisione ? `<p class="gf-decisa ${pagataAutorizzata(f) ? 'gf-decisa-pagata' : classeDi(f.decisione)}" data-decisione="${e(f.decisione)}">${pagataAutorizzata(f) ? `<strong class="gf-pagata">${SPUNTA}Pagata</strong> · ${f.decisione === 'AutorizzataAutomatica' ? 'autorizzata dal giro' : `autorizzata${f.decisaDa ? ` da ${e(f.decisaDa)}` : ''}`}` : `<strong>${e(nomeDecisione(f))}</strong>${f.decisaDa ? ` da ${e(f.decisaDa)}` : ''}`}${f.decisaIl ? ` ${e(oraIt(f.decisaIl))}` : ''}${f.motivo ? ` · ${e(f.motivo)}` : ''}${f.nota ? ` · ${e(f.nota)}` : ''}</p>` : '';
  const autorizza = Boolean(s.autorizza);
  // La barra fissa in fondo alla scheda (Designer, 18/12/2026): le scelte su una riga; col motivo o la
  // nota aperti, solo il campo, la conferma e «Annulla». Finché manca la codifica c'è «Conferma la
  // codifica»; data la codifica, «Autorizza»: due conferme separate.
  const conTesto = st.pannello === 'no' || st.pannello === 'rinvio';
  const conferma = !soloLettura && (!f.codificata || daCorreggere)
    ? `<button type="button" class="btn btn-primario btn-piccolo" id="gf-salva" title="C" ${confermabile() ? '' : 'disabled'}>${e(TESTI.salva)} <kbd>C</kbd></button>` : '';
  const scelte = !aperto ? '' : conTesto ? `<div class="gf-scelte gf-scelte-testo" id="gf-pannello-testo">
      ${f.giaAutorizzata ? `<p class="gf-toglie" id="gf-toglie">${e(TESTI.togliAutorizzazione)}</p>` : ''}
      <label class="gf-etichetta" for="gf-testo">${st.pannello === 'no' ? 'Perché non la autorizzi' : 'Nota per il rinvio'}</label>
      <textarea id="gf-testo" class="gf-campo-testo" rows="2" data-per="${e(`${st.pannello}|${f.chiave}`)}" maxlength="${st.pannello === 'no' ? 200 : 500}"></textarea>
      <span class="gf-scelte-riga gruppo-pulsanti"><button type="button" class="btn btn-primario btn-piccolo" id="gf-conferma-testo">${st.pannello === 'no' ? 'Non autorizzare' : 'Rinvia'}</button>
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-annulla-testo">Annulla</button></span>
    </div>` : `<div class="gf-scelte">${manca.length && siCodifica ? `<button type="button" class="gf-manca" id="gf-manca">${e(fraseManca(manca))}</button>` : ''}<span class="gf-scelte-riga gruppo-pulsanti">
      ${conferma}
      ${autorizza && f.codificata && !conferma && f.decisione !== 'Autorizzata' ? `<button type="button" class="btn btn-primario btn-piccolo" id="gf-autorizza" ${autorizzabile() ? '' : 'disabled'} title="A">${e(TESTI.autorizza)} <kbd>A</kbd></button>` : ''}
      ${autorizza ? `<span class="gf-scelte-altre gruppo-pulsanti"><button type="button" class="btn btn-secondario btn-piccolo" id="gf-no" title="N">${e(TESTI.nonAutorizzare)} <kbd>N</kbd></button>
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-rinvia" title="R">${e(TESTI.rinvia)} <kbd>R</kbd></button></span>` : ''}
    </span>${erroriSulComando(f.chiave)}</div>`;
  const storia = s.storia.length ? `<details class="gf-storia"><summary>Storia · ${s.storia.length}</summary><ul>${s.storia.map(x => `<li>${e(oraIt(x.quando))} · ${e(x.persona)} · ${x.tipo === 'Codifica'
    ? `codifica ${x.numeroLinea ? `riga ${x.numeroLinea}` : 'di tutta la fattura'}: ${e(x.commessa)} ${e(x.fase)} ${e(x.attivita)} ${e(x.lavorazione)} (${e(x.origine)})`
    : `${e(x.decisione)}${x.motivo ? `: ${e(x.motivo)}` : ''}${x.nota ? `: ${e(x.nota)}` : ''}`} · <span data-recepimento="${e(x.recepimento)}">${e({ Nuova: 'in registrazione', Registrata: 'registrata', Rifiutata: `non registrata: ${x.motivoRifiuto}` }[x.recepimento] || x.recepimento)}</span>${x.giroPrima ? ' · <span class="gf-giro-prima">giro di prima</span>' : ''}</li>`).join('')}</ul></details>` : '';
  const lettura = f.codificaVisibile ? (f.registrataMatrix ? (f.decisione === 'Autorizzata' || f.decisione === 'AutorizzataAutomatica' ? TESTI.solaLetturaMatrixAutorizzata : TESTI.solaLetturaMatrix) : (f.decisione === 'Autorizzata' || f.decisione === 'AutorizzataAutomatica' ? TESTI.solaLetturaAutorizzata : TESTI.solaLettura)) : TESTI.letturaIncompleta;
  const consuntivo = soloLettura && data.length > 0 && data.every(c => c.fonte === 'StoriaConsuntivo');
  const dubbi = vistaDubbi(s, !f.daFare);
  return `<article class="gf-fattura" data-chiave="${e(f.chiave)}" data-stato="${e(f.stato)}">
    <header class="gf-testa-fattura">
      <h2><span class="gf-fornitore-scheda">${e(f.fornitore)}</span><span class="gf-totale-scheda">${e(euro(f.totale))}</span></h2>
      <p class="gf-riga-dati"><span class="gf-numero-scheda">${documentoInParole(f, numeroCollegato(f.numero, s.idStatoFatture))}${f.societa ? ` · ${e(f.societa)}` : ''}</span>${vistaScadenza(f)}</p>
    </header>
    ${dubbi}
    ${decisione}${giaPagataFrase}${stato}
    ${f.giaAutorizzata ? `<p class="gf-sola-lettura" id="gf-gia-autorizzata">${e(TESTI.giaAutorizzata)}</p>` : ''}
    ${soloLettura && !f.codificaVisibile ? `<p class="gf-sola-lettura" id="gf-sola-lettura" data-codifica="manca">${e(lettura)}</p>` : ''}
    ${ferma && aperto ? `<p class="gf-sola-lettura" id="gf-autorizzata-ferma">${e(TESTI.autorizzataFerma)}</p>` : ''}
    ${siVede ? (unaSola ? vistaCodificaData(data[0], !dubbi) : vistaCodificheDate(f)) : ''}
    ${conMenu ? vistaFonte(s, !f.daFare) : ''}
    ${!conMenu ? '' : `<div class="gf-modo" role="radiogroup" aria-label="Come si codifica">
      <label><input type="radio" name="gf-modo" value="tutta"${st.modo === 'tutta' ? ' checked' : ''}${aperto ? '' : ' disabled'}> ${e(TESTI.tutta)}</label>
      <label><input type="radio" name="gf-modo" value="riga"${st.modo === 'riga' ? ' checked' : ''}${!aperto || s.righe.length < 2 ? ' disabled' : ''}> ${e(TESTI.perRiga)}</label>
    </div>`}
    ${st.modo === 'tutta' && conMenu ? `<div class="gf-codifica-tutta">${controlliCodifica(0, st.bozza[0], !aperto, { etichette: true })}</div>` : ''}
    <table class="gf-righe"><thead><tr><th>Descrizione</th><th class="gf-num">Quantità</th><th class="gf-num">Importo</th></tr>${intestaRighe}</thead><tbody>${righe}</tbody></table>
    ${vistaUfficio(s, {
    frasi: [
      f.registrazione === 'registrata' ? `<p class="gf-nota-stato" data-registrazione="si">${e(TESTI.registrata)}</p>` : '',
      soloLettura && f.codificaVisibile ? `<p class="gf-nota-stato" id="gf-sola-lettura" data-codifica="arrivata">${e(lettura)}</p>
      <p class="gf-commessa-sbagliata">${consuntivo ? `${e(TESTI.dalConsuntivo)} ` : ''}${e(TESTI.commessaSbagliata)}</p>` : '',
    ],
    motivoRiga,
  })}
    ${storia}
    ${scelte}
  </article>`;
}

// «Per l'ufficio», in fondo e chiuso: tutto ciò che non serve a decidere, coi testi interi del giro (30/12/2026).
function vistaUfficio(s, { frasi, motivoRiga }) {
  const f = s.fattura;
  const voce = (nome, valore) => (valore ? `<div><dt>${e(nome)}</dt><dd>${e(valore)}</dd></div>` : '');
  const per = new Map();
  for (const r of s.righe) { const m = motivoRiga(r); if (m) per.set(m, [...(per.get(m) || []), r.numeroLinea]); }
  const motivi = [...per].map(([m, ns]) => {
    const quali = s.righe.length > 1 && ns.length === s.righe.length ? 'tutte le righe' : elencoRighe(ns);
    return `<li>${e(`${quali.charAt(0).toUpperCase()}${quali.slice(1)}: ${m}`)}</li>`;
  }).join('');
  return `<details class="gf-ufficio"><summary>Per l'ufficio</summary>
      <dl class="gf-dati">
        ${voce('Arrivata', f.arrivoIl ? oraIt(f.arrivoIl) : '')}${voce('Scadenza', f.notaCredito ? '' : giornoScadenza(f.scadenza) ? giornoIt(giornoScadenza(f.scadenza)) : 'nessuna')}
        ${voce('Imponibile', Number(f.imponibile) === Number(f.totale) ? '' : euro(f.imponibile))}
        ${voce('Gruppo', NOMI_LISTA[f.blocco] || f.blocco || '—')}${voce('Famiglia', nomeFamiglia(f.famiglia))}
        ${voce('Protocollo', f.protocollo ? `${f.protocollo}${f.registrataMatrix ? ' · in Matrix' : ''}` : '')}
      </dl>
      <dl class="gf-dati gf-dati-interi">${voce('Perché', accenti(f.motivoBlocco))}${voce('Da guardare', accenti(f.daGuardare))}${voce('Dubbio sulla codifica', accenti(f.dubbio))}${motivi ? `<div><dt>Che cosa dice il giro delle righe</dt><dd><ul class="gf-motivi-interi">${motivi}</ul></dd></div>` : ''}</dl>
      ${frasi.filter(Boolean).join('')}
    </details>`;
}

// Che cosa non torna (B2; 30/12/2026): un riquadro solo, subito sotto la testa, un dubbio per riga in parole corte. Senza
// dubbi non c'è: il normale tace. A fattura già decisa non si mostra. Da dove viene la proposta non è un dubbio: si legge
// sopra i menù (`vistaFonte`).
function vistaDubbi(s, decisa) {
  if (decisa) return '';
  const dubbi = dubbiDi(s);
  if (!dubbi.length) return '';
  // Senza titolo: il filetto basta (scelta a del Responsabile, 21/12/2026 20:34); il nome resta per chi legge con la voce.
  return `<section class="gf-dubbi" id="gf-dubbi" data-dubbi="${dubbi.length}" aria-label="${e(TESTI.dubbi)} · ${dubbi.length}">
    <ul>${dubbi.map(d => `<li class="gf-dubbio gf-dubbio-${e(d.tipo)}" data-tipo="${e(d.tipo)}">${e(d.testo)}</li>`).join('')}</ul>
  </section>`;
}
// Dove la codifica è già data, dal giro o nell'app, niente fonte: non è una proposta.
function vistaFonte(s, decisa) {
  const fonte = decisa || s.fattura.bloccata || s.fattura.codificata ? '' : fraseFonte(s);
  return fonte ? `<p class="gf-fonte tenue" id="gf-fonte">${e(fonte)}</p>` : '';
}

// «In rosso la riga 1» non serve se la riga si vede già nella tabella, col suo pallino, senza scorrere (30/12/2026). Si
// misura a scheda disegnata, contando dall'inizio della scheda e non da dov'è scorsa.
function riassestaDubbi() {
  const colonna = elPagina && elPagina.querySelector('[data-colonna="scheda"]');
  const voce = colonna && colonna.querySelector('#gf-dubbi [data-tipo="colori"]');
  if (!voce) return;
  const riquadro = voce.closest('#gf-dubbi');
  const tutte = [...riquadro.querySelectorAll('li')];
  voce.hidden = true;
  riquadro.hidden = tutte.length === 1;
  const barra = colonna.querySelector('.gf-scelte');
  const fine = colonna.clientHeight - (barra ? barra.getBoundingClientRect().height : 0);
  const cima = colonna.getBoundingClientRect().top + colonna.clientTop - colonna.scrollTop;
  const inVista = [...colonna.querySelectorAll('.gf-righe .gf-rosso, .gf-righe .gf-giallo')].every(x => x.getBoundingClientRect().bottom - cima <= fine);
  if (!inVista) { voce.hidden = false; riquadro.hidden = false; }
  const n = tutte.filter(x => !x.hidden).length;
  riquadro.dataset.dubbi = String(n);
  riquadro.setAttribute('aria-label', `${TESTI.dubbi} · ${n}`);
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
// Dal 28/12/2026 (Designer) la fattura la disegna l'app, sul foglio di core/foglio.js, quando c'è chi ne disegna le
// pagine. Finché il componente manca, o se il disegno non riesce, resta il visore.
const CARICO = 'Carico la copia leggibile…';
function nodoFoglio() {
  const f = st.scheda && st.scheda.fattura;
  if (!f || !f.copia || !haDisegnatore()) return null;
  if (st.pdf.chiave !== f.chiave || (!st.pdf.url && !st.pdf.stato)) return foglioInAttesa(CARICO);
  if (!st.pdf.pagine) return null;
  const x = creaFoglio(st.pdf.pagine, { url: st.pdf.url, nomeFile: `Fattura${String(f.numero).replace(/[^A-Za-z0-9]+/g, '-')}.pdf` });
  x.dataset.chiave = f.chiave;
  return x;
}
function vistaPdf() {
  const f = st.scheda && st.scheda.fattura;
  if (!f) return '';
  if (!f.copia) return `<p class="tenue gf-vuoto">${e(TESTI.senzaCopia)}</p>`;
  if (st.pdf.chiave === f.chiave && st.pdf.url) return `<iframe class="gf-pdf-cornice" title="Copia leggibile della fattura" src="${e(st.pdf.url)}${VISTA_PDF}"></iframe>`;
  if (st.pdf.chiave === f.chiave && st.pdf.stato) return `<p class="avviso avviso-attenzione gf-vuoto">${e(st.pdf.stato)}</p>`;
  return `<p class="tenue gf-vuoto" aria-busy="true">${CARICO}</p>`;
}
async function caricaPdf(chiave) {
  if (st.pdf.url) URL.revokeObjectURL(st.pdf.url);
  // `mia`: una risposta arrivata tardi non tocca la copia chiesta dopo, anche se è della stessa fattura.
  const mia = st.pdf = { chiave, url: '', stato: '', pagine: null };
  disegnaColonna('pdf');
  try {
    const b = await chiama('copia', { chiave }, { binario: true });
    if (st.pdf !== mia) return;
    const pagine = await disegnaPagine(b);
    if (st.pdf !== mia) return;
    mia.pagine = pagine;
    mia.url = URL.createObjectURL(b);
  } catch (err) {
    if (st.pdf !== mia) return;
    mia.stato = fraseDi(err);
  }
  disegnaColonna('pdf');
}

// --- Pannelli: conferma in blocco, chiusura, giro straordinario ------------------------------
const testoConfermaBlocco = (cosa, n) => (cosa === 'codifica' ? `Conferma ${n} ${n === 1 ? 'codifica' : 'codifiche'}` : `Autorizza ${n} ${n === 1 ? 'fattura' : 'fatture'}`);
const automatica = f => f.decisione === 'AutorizzataAutomatica';
// Cosa succede alle fatture accese (Designer, 22/12/2026): confermando la codifica quelle già autorizzate dal giro
// passano fra le autorizzate, le altre restano da autorizzare. Senza decise fra le accese basta la frase corta.
export function fraseBlocco(cosa, accese) {
  if (cosa !== 'codifica') return 'Si autorizzano con la codifica che hanno già: la codifica non cambia.';
  const dalGiro = accese.filter(automatica).length;
  const giaAutorizzate = accese.filter(f => f.giaAutorizzata).length;
  const decise = accese.filter(f => f.decisione && !automatica(f) && !f.giaAutorizzata).length;
  const restano = accese.length - dalGiro - giaAutorizzate - decise;
  if (!dalGiro && !giaAutorizzate && !decise) return 'Si conferma solo la codifica proposta: l\'autorizzazione resta da dare.';
  return `Confermi solo la codifica: ${[
    restano ? `${restano} ${restano === 1 ? 'resta' : 'restano'} da autorizzare` : '',
    dalGiro ? `${dalGiro} ${dalGiro === 1 ? 'l\'ha già autorizzata' : 'le ha già autorizzate'} il giro` : '',
    giaAutorizzate ? `${giaAutorizzate} ${giaAutorizzate === 1 ? 'è già autorizzata' : 'sono già autorizzate'}` : '',
    decise ? `${decise} ${decise === 1 ? 'è già decisa' : 'sono già decise'}` : '',
  ].filter(Boolean).join(', ')}.`;
}
// Il pannello dice sempre quello che confermerebbe adesso: caselle, casella «tutte», frase, conto e pulsante vengono
// dalle fatture accese (`st.accese`), a ogni tocco e a ogni ridisegno.
const acceseInBlocco = () => candidateBlocco().filter(f => st.accese.has(f.chiave));
// Numero e totale delle spuntate, su quante sono a vista.
const contoBlocco = (accese, quante) => `spuntate ${accese.length} di ${quante} · ${euro(accese.reduce((n, f) => n + (Number(f.totale) || 0), 0))}`;
const fraseCadute = n => (!n ? '' : n === 1 ? '1 spunta tolta: fattura uscita dall\'elenco o cambiata.' : `${n} spunte tolte: fatture uscite dall'elenco o cambiate.`);
// Sopra le caselle, a filtri accesi: quali sono, quante del gruppo restano fuori perché senza scadenza e, con «entro il»,
// quante di quelle a vista sono già scadute.
function fraseFiltroBlocco() {
  if (!filtriAccesi(st.filtri)) return '';
  const nome = st.filtri.fornitore.trim();
  const giorno = giornoScelto(st.filtri.giorno);
  const quali = [nome ? `fornitore «${nome}»` : '', giorno ? `scadenza ${st.filtri.modo === 'proprio' ? 'proprio' : 'entro'} il ${giornoIt(giorno)}` : ''].filter(Boolean).join(', ');
  const altre = [fraseSenzaScadenza(senzaScadenzaFuori(delGruppo(st.bloccoGruppo)), ' di questo gruppo'), fraseScadute(candidateBlocco())].filter(Boolean);
  return `Solo ${quali}.${altre.map(x => ` ${x}.`).join('')}`;
}
function contaScelte() {
  const g = GRUPPI[st.bloccoGruppo];
  if (!g || st.pannello !== 'blocco') return;
  const caselle = [...elPagina.querySelectorAll('.gf-in-blocco')];
  // Chi esce dal gruppo o dai filtri perde la scelta: se rientra, rientra spenta, e si dice quante.
  const presenti = new Set(caselle.map(x => x.value));
  for (const k of [...st.accese]) if (!presenti.has(k)) { st.accese.delete(k); st.cadute.add(k); }
  for (const k of st.accese) st.cadute.delete(k);
  for (const x of caselle) x.checked = st.accese.has(x.value);
  const conto = elPagina.querySelector('#gf-conto-blocco');
  if (conto) conto.textContent = contoBlocco(acceseInBlocco(), caselle.length);
  const cadute = elPagina.querySelector('#gf-cadute');
  if (cadute) {
    const testoCadute = fraseCadute(st.cadute.size);
    if (cadute.textContent !== testoCadute) cadute.textContent = testoCadute;
    cadute.hidden = !testoCadute;
  }
  const n = st.accese.size;
  const b = elPagina.querySelector('#gf-conferma-blocco');
  if (b) { b.disabled = n === 0; b.textContent = testoConfermaBlocco(g.cosa, n); }
  const t = elPagina.querySelector('.gf-tutto-blocco');
  if (t) { t.checked = n === caselle.length && n > 0; t.indeterminate = n > 0 && n < caselle.length; }
  const f = elPagina.querySelector('#gf-frase-blocco');
  const nuova = fraseBlocco(g.cosa, acceseInBlocco());
  if (f && f.textContent !== nuova) f.textContent = nuova;
}
function vistaPannello() {
  const d = st.dati;
  if (!d || !st.pannello || st.pannello === 'no' || st.pannello === 'rinvio') return '';
  if (st.pannello === 'blocco') {
    // La lista come arrivava in chat: fattura, codifica intera, dubbio, importo; una conferma per tutte
    // quelle accese. Aprire la singola serve solo se si vuole guardare.
    const g = GRUPPI[st.bloccoGruppo];
    const candidate = candidateBlocco();
    const filtro = fraseFiltroBlocco();
    const colori = f => [
      f.rosse ? `<span class="gf-pallino gf-rosso" aria-hidden="true"></span>${f.rosse} ${f.rosse === 1 ? 'riga' : 'righe'} in rosso` : '',
      f.gialle ? `<span class="gf-pallino gf-giallo" aria-hidden="true"></span>${f.gialle} ${f.gialle === 1 ? 'riga' : 'righe'} in giallo` : '',
      automatica(f) ? '<span class="gf-voce-automatica">già autorizzata dal giro</span>' : '',
      f.giaAutorizzata ? '<span class="gf-voce-automatica">già autorizzata</span>' : '',
    ].filter(Boolean).join(' · ');
    return `<section class="gf-pannello scheda" id="gf-pannello" data-cosa="${e(g.cosa)}" aria-labelledby="gf-pannello-titolo">
      <h2 id="gf-pannello-titolo">${e(g.cosa === 'codifica' ? 'Conferma le codifiche' : 'Autorizza le fatture')}</h2>
      <p id="gf-frase-blocco" aria-live="polite">${e(fraseBlocco(g.cosa, acceseInBlocco()))}</p>
      ${filtro ? `<p class="gf-pannello-filtro" id="gf-pannello-filtro">${e(filtro)}</p>` : ''}
      <p class="avviso avviso-attenzione gf-cadute" id="gf-cadute" role="status" hidden></p>
      <fieldset class="gf-gruppo"><legend><label><input type="checkbox" class="gf-tutto-blocco"> <span>${e(g.nome)} · <span id="gf-conto-blocco">${e(contoBlocco(acceseInBlocco(), candidate.length))}</span></span></label></legend>
        ${candidate.length ? '' : `<p class="tenue gf-nessuna-nel-gruppo">${e(TESTI.nessunaNelGruppo)}</p>`}
        <ul>${candidate.map(f => `<li><label><input type="checkbox" class="gf-in-blocco" value="${e(f.chiave)}"${st.accese.has(f.chiave) ? ' checked' : ''}> <span class="gf-voce-blocco"><span class="gf-voce-fattura">${e(f.fornitore)} · ${e(f.numero)} · ${e(f.societa)}</span>
          <span class="gf-voce-scadenza">${e(testoScadenza(f))}</span>${giaPagata(f) ? `<span class="gf-etichette"><span class="gf-rif gf-gia-pagata">${SPUNTA}Già pagata</span></span>` : ''}
          <span class="gf-voce-codifica">${e(codificaInParole(f, { intera: true }))}</span>${f.dubbio ? `<span class="gf-voce-dubbio">${e(frase(f.dubbio))}</span>` : ''}${colori(f) ? `<span class="gf-voce-colori">${colori(f)}</span>` : ''}</span> <span class="gf-num">${e(euro(f.totale))}</span></label></li>`).join('')}</ul></fieldset>
      <div class="gf-pannello-barra gruppo-pulsanti"><button type="button" class="btn btn-primario btn-piccolo" id="gf-conferma-blocco"${acceseInBlocco().length ? '' : ' disabled'}>${e(testoConfermaBlocco(g.cosa, acceseInBlocco().length))}</button>
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-annulla-pannello">Annulla</button></div>
    </section>`;
  }
  if (st.pannello === 'chiudi') {
    const n = d.numeri;
    return `<section class="gf-pannello scheda" id="gf-pannello" aria-labelledby="gf-pannello-titolo">
      <h2 id="gf-pannello-titolo">Chiudi il giro</h2>
      <table class="gf-riepilogo"><thead><tr><th>Società</th><th class="gf-num">Fatture</th><th class="gf-num">Da codificare</th><th class="gf-num">Da autorizzare</th><th class="gf-num">Autorizzate</th><th class="gf-num">Non autorizzate</th><th class="gf-num">Rinviate</th><th class="gf-num">Da pagare</th></tr></thead>
      <tbody>${perSocieta(d.fatture).map(s => `<tr data-societa="${e(s.societa)}"><td>${e(s.societa)}</td><td class="gf-num">${s.numeri.fatture}</td><td class="gf-num">${s.numeri.daCodificare}</td><td class="gf-num">${s.numeri.daAutorizzare}</td><td class="gf-num">${s.numeri.autorizzate}</td><td class="gf-num">${s.numeri.nonAutorizzate}</td><td class="gf-num">${s.numeri.rinviate}</td><td class="gf-num">${e(euro(s.daPagare))}</td></tr>`).join('')}</tbody></table>
      ${n.daFare ? `<p class="avviso avviso-attenzione">Restano ${[n.daCodificare ? `${n.daCodificare} da codificare` : '', n.daAutorizzare ? `${n.daAutorizzare} da autorizzare` : ''].filter(Boolean).join(' e ')}.</p>` : ''}
      ${n.inRegistrazione ? `<p class="tenue">${n.inRegistrazione} ancora in registrazione.</p>` : ''}
      ${filtriAccesi(st.filtri) ? `<p class="gf-pannello-filtro" id="gf-chiudi-tutto">${e(TESTI.chiusuraTutto)}</p>` : ''}
      <p>${e(TESTI.chiusura)}</p>
      <div class="gf-pannello-barra gruppo-pulsanti"><button type="button" class="btn btn-primario btn-piccolo" id="gf-conferma-chiudi">Chiudi il giro</button>
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-annulla-pannello">Annulla</button></div>
    </section>`;
  }
  if (st.pannello === 'straordinario') {
    return `<section class="gf-pannello scheda" id="gf-pannello" aria-labelledby="gf-pannello-titolo">
      <h2 id="gf-pannello-titolo">Giro straordinario</h2>
      <p>La richiesta la prende il prossimo passaggio del giro delle Fatture, che dura circa un'ora: le fatture arrivate compaiono qui alla fine.</p>
      <div class="gf-pannello-barra gruppo-pulsanti"><button type="button" class="btn btn-primario btn-piccolo" id="gf-conferma-straordinario">Chiedi il giro</button>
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
// I numeri del giro, contati sulle fatture a video, uno stato per fattura: la somma torna sempre (n. 53).
export function contatori(fatture) {
  const quante = stato => fatture.filter(f => f.stato === stato).length;
  return {
    fatture: fatture.length,
    daFare: quante('da-codificare') + quante('da-autorizzare'),
    daCodificare: quante('da-codificare'),
    daAutorizzare: quante('da-autorizzare'),
    autorizzate: quante('autorizzata'),
    nonAutorizzate: quante('non-autorizzata'),
    rinviate: quante('rinviata'),
    inRegistrazione: fatture.filter(f => f.registrazione === 'in-registrazione').length,
    rifiutate: fatture.filter(f => f.registrazione === 'rifiutata').length,
  };
}
// Il riepilogo prima di chiudere, contato sulle fatture a video: comprende le scelte appena fatte.
export function perSocieta(fatture) {
  return [...new Set(fatture.map(f => f.societa))].sort((a, b) => a.localeCompare(b, 'it')).map(societa => {
    const sue = fatture.filter(f => f.societa === societa);
    return { societa, numeri: contatori(sue), daPagare: sue.filter(f => f.stato === 'autorizzata' && !f.pagata).reduce((n, f) => n + (Number(f.totale) || 0), 0) };
  });
}
// Lo stato dopo una scelta appena fatta, come lo darà la funzione (statoFattura): vale finché non risponde.
export function conScelta(f, { codifica = null, decisione = null, motivo = '', nota = '' }) {
  const dopo = { ...f, registrazione: 'in-registrazione' };
  if (codifica) Object.assign(dopo, { codificata: true, codificaVisibile: true, aspettaGiro: true, propostaCompleta: false, codifica, dubbio: '', decaduta: false });
  if (decisione) Object.assign(dopo, { decisione, giaAutorizzata: false, motivo: decisione === 'NonAutorizzata' ? motivo : '', nota: decisione === 'Rinviata' ? nota : '' });
  dopo.stato = dopo.decisione === 'Rinviata' ? 'rinviata' : !dopo.codificata ? 'da-codificare'
    : !dopo.decisione ? 'da-autorizzare' : dopo.decisione === 'NonAutorizzata' ? 'non-autorizzata' : 'autorizzata';
  dopo.daFare = dopo.stato === 'da-codificare' || dopo.stato === 'da-autorizzare';
  return dopo;
}
// Il numero della barra: chi autorizza conta Da codificare + Da autorizzare (cioè tutto
// quello che resta da fare); chi codifica soltanto conta Da codificare (n. 53; il ruolo lo dice la funzione:
// «autorizza» è chi supervisiona il giro).
export const numeroBarra = (n, autorizza) => (autorizza ? n.daFare : n.daCodificare);
function rinumera(fatture) {
  st.dati.numeri = contatori(fatture);
  if (st.dati.giro) aggiornaDaFare(st.dati.giro.id, numeroBarra(st.dati.numeri, st.dati.autorizza));
}
// La fattura dopo, scelta PRIMA di segnare la decisione (la fattura cambia gruppo): la prossima nello
// stesso stato, se no la prima rimasta in quello stato, se no la prima che resta da fare. `escluse`: quelle appena confermate in blocco.
function prossima(chiave, escluse = new Set([chiave])) {
  const lista = elencoVisibile();
  const i = lista.findIndex(f => f.chiave === chiave);
  const stato = (lista[i] || {}).stato;
  const buona = f => !escluse.has(f.chiave);
  const dopo = lista.slice(i + 1).find(f => buona(f) && f.stato === stato) || lista.find(f => buona(f) && f.stato === stato) || lista.find(buona);
  return dopo ? dopo.chiave : '';
}

// I rifiuti che dicono che a video c'è uno stato vecchio: si rilegge il giro. I primi sono di una scelta, gli altri di
// una fattura saltata nel blocco.
const DA_RILEGGERE = ['decisione_cambiata', 'codifica_cambiata', 'codifica_autorizzata', 'codifica_rifiutata', 'codifica_incompleta', 'codifica_bloccata', 'da_codificare', 'gia_codificata', 'gia_decisa', 'gia_autorizzata'];

// Le saltate del blocco che non hanno una frase loro: il database ha rifiutato quella fattura sola (occupata, giro chiuso,
// permesso…). Si dicono con la frase di sempre dell'esito; fra queste, quelle in DA_RIPROVARE hanno «Riprova».
const DAL_DATABASE = [...DA_RIPROVARE, 'giro_chiuso', 'codifica_autorizzata', 'commessa_non_trovata', 'codifica_non_valida', 'riga_non_valida', 'scrittura_rifiutata', 'scrittura_negata', 'tabella_non_trovata', 'database_non_configurato'];

// I rinvii e i rifiuti dati da questa pagina, per fattura: gli idEvento. Chi autorizza li conosce anche se la scheda non li
// mostrava ancora («Riprova» dopo un proprio rinvio), e non devono sembrare la scelta di un altro.
const mieFermate = new Map();

// Una scelta sulla fattura aperta: la codifica (senza `decisione`) o la decisione, mai insieme
// («Due conferme separate», Francesco, 22/12/2026).
function decidi(decisione = null, testoLibero = '') {
  const s = st.scheda;
  if (!s) return;
  const f = s.fattura;
  const codifica = decisione ? null : codificaDaMandare();
  if (decisione === 'Autorizzata' && !autorizzabile()) return;
  if (!decisione && !confermabile()) return;
  let prima = { ...fattura(f.chiave) };
  const inBreve = codifica && unisci(codifica.map(({ numeroLinea, ...c }) => {
    const linee = numeroLinea === 0 ? s.righe.map(r => r.numeroLinea) : [numeroLinea];
    return { ...c, righe: linee.length, linee };
  }));
  // Si scrive solo ciò che si è visto: chi autorizza, o conferma la proposta com'è, manda la codifica che ha davanti;
  // se intanto il giro o un'altra persona l'ha cambiata la funzione rifiuta (`codifica_cambiata`).
  const conVista = decisione === 'Autorizzata' || (codifica && !f.codificata && improntaCodifica(inBreve) === improntaCodifica(f.codifica));
  const parametri = {
    idEvento: nuovoId(), chiave: f.chiave,
    ...(codifica ? { codifica } : {}),
    ...(decisione ? { decisione } : {}),
    ...(conVista ? { vista: f.codifica, dubbio: f.dubbio } : {}),
    ...(decisione === 'NonAutorizzata' ? { motivo: testoLibero } : {}),
    ...(decisione === 'Rinviata' ? { nota: testoLibero } : {}),
  };
  if (decisione && decisione !== 'Autorizzata') mieFermate.set(f.chiave, [...(mieFermate.get(f.chiave) || []), parametri.idEvento]);
  // Si autorizza solo sulla decisione che si è vista: se intanto un altro ha rinviato o rifiutato la funzione rifiuta
  // (`decisione_cambiata`). Le proprie si leggono quando la richiesta parte. Una funzione di prima non dà l'evento.
  const conDecisione = decisione === 'Autorizzata' && typeof f.decisioneEvento === 'string';
  const daMandare = () => (conDecisione ? { ...parametri, decisioneVista: [f.decisioneEvento, ...(mieFermate.get(f.chiave) || [])] } : parametri);
  const dopo = prossima(f.chiave);
  // Subito a video: la fattura cambia stato e si passa alla successiva.
  const segna = () => sostituisci(conScelta(prima, { codifica: inBreve, decisione, motivo: testoLibero, nota: testoLibero }));
  segna();
  st.pannello = '';
  const cosa = `${prima.fornitore} ${prima.numero}`;
  const passo = {
    ...scrittura('decidi', daMandare),
    cosa,
    chiave: f.chiave,
    chiavi: [f.chiave],
    tipo: decisione === 'Autorizzata' ? 'autorizza' : codifica ? 'codifica' : '',
    togli: () => { passo.chiavi = []; },
    sospesa: () => ({ idEvento: parametri.idEvento, decisione, prima, codifica: inBreve }),
    // La scelta non ancora arrivata si rimette sopra i dati nuovi.
    riapplica: () => { const x = fattura(f.chiave); if (!x) return null; prima = { ...x }; segna(); return prima; },
    dopo: r => { sostituisci(r.fattura); if (st.chiave === f.chiave && st.scheda) caricaScheda(f.chiave).then(() => disegna()).catch(() => {}); },
    annulla: err => { sostituisci(prima); if (err && DECISE.includes(err.caso)) deciseDaAltri([f.chiave]); if (err && DA_RILEGGERE.includes(err.caso)) rileggi(); },
    // Un rifiuto sulla terna per una codifica con la sola fase (UFF, Acquisto terreno, Extra,
    // Marketing) non manda a controllare attività e lavorazione: frase generale (servizio.js).
    traduci: err => (err && err.caso === 'codifica_non_valida' && (codifica || []).some(x => speseGenerali(x) || faseSenzaAttivita(x))
      ? Object.assign(err, { caso: 'codifica_non_accettata' }) : err),
  };
  // Dopo C, A, N e R: la riga con «Annulla»; la scelta parte allo scadere (ANNULLA_MS).
  sospendi(passo, prima, `${FRASI_FATTO[decisione || 'Codifica']}: ${prima.fornitore}, ${prima.numero}.`);
  apri(dopo);
  if (!dopo) disegna();
}
// Le codifiche uguali di più righe in una voce sola, come le dà la funzione.
function unisci(voci) {
  const out = [];
  for (const v of voci) {
    const u = out.find(x => CAMPI.every(k => x[k] === v[k]));
    if (u) { u.righe += v.righe; u.linee = [...u.linee, ...v.linee].sort((a, b) => a - b); } else out.push({ ...v });
  }
  return out;
}

function confermaBlocco() {
  // Solo ciò che passa i filtri adesso e ha la casella spuntata a video.
  const aVideo = new Set([...elPagina.querySelectorAll('.gf-in-blocco:checked')].map(x => x.value));
  const chiavi = acceseInBlocco().map(f => f.chiave).filter(k => aVideo.has(k));
  const g = GRUPPI[st.bloccoGruppo];
  if (!chiavi.length || !g || !g.cosa) return;
  const { cosa } = g;
  const invio = nuovoId();
  // La codifica mostrata nel pannello, fattura per fattura: la funzione scrive solo se è ancora quella.
  const viste = new Map(chiavi.map(k => [k, (({ codifica, dubbio }) => ({ codifica, dubbio }))(fattura(k))]));
  st.accese = new Set();
  mandaSospesa();
  st.pannello = '';
  const prima = new Map(chiavi.map(k => [k, { ...fattura(k) }]));
  const nomi = new Map(chiavi.map(k => [k, nomeFattura(k)]));
  const dopo = st.chiave && prima.has(st.chiave) ? prossima(st.chiave, new Set(chiavi)) : null;
  const segna = k => sostituisci(conScelta(prima.get(k), cosa === 'codifica' ? { codifica: viste.get(k).codifica } : { decisione: 'Autorizzata' }));
  for (const k of chiavi) segna(k);
  const passoDi = (idEvento, sue) => {
    const passo = {
      chiavi: sue,
      tipo: cosa,
      invio,
      nomi,
      togli: via => { passo.chiavi = passo.chiavi.filter(k => !via.includes(k)); passo.rifai(); },
      sospesa: k => ({ idEvento, decisione: cosa === 'codifica' ? null : 'Autorizzata', prima: prima.get(k), codifica: viste.get(k).codifica }),
      dopo: r => {
        const saltate = r.saltate || [];
        arrivate(r.fatte || [], cosa !== 'codifica');
        for (const x of saltate) { const p = prima.get(x.chiave); if (p) sostituisci(p); }
        // La risposta del blocco non porta le fatture. Dove c'è già una scelta dopo si rimette l'esito di questo passo, prima
        // che quella torni sopra (`riapplica`): se poi cade, la fattura torna com'era davvero e non resta segnata come fatta.
        for (const k of r.fatte || []) if (sceltaDopo(passo, k)) segna(k);
        // Già codificata da un'altra persona: l'autorizzazione parte lo stesso, con la codifica vista; se quella salvata è
        // un'altra la funzione la rifiuta (`codifica_cambiata`).
        const cadute = saltate.filter(x => x.motivo !== 'gia_codificata').map(x => x.chiave);
        const ferme = cosa === 'codifica' && cadute.length ? fermaAutorizzazioni(cadute) : [];
        deciseDaAltri(saltate.filter(x => DECISE.includes(x.motivo)).map(x => x.chiave));
        const per = new Map();
        for (const x of saltate) {
          const caso = MOTIVI_BLOCCO[x.motivo] || DAL_DATABASE.includes(x.motivo) ? x.motivo : 'blocco_saltate';
          per.set(caso, [...(per.get(caso) || []), x.chiave]);
        }
        // «Riprova» rimanda solo quelle, con lo stesso id: ciò che è già scritto non si riscrive.
        segnaRimaste(passo, [...per].map(([caso, sue]) => ({ err: { caso }, chiavi: sue, passo: DA_RIPROVARE.includes(caso) ? passoDi(idEvento, sue) : null })), ferme);
        if (saltate.some(x => DA_RILEGGERE.includes(x.motivo))) rileggi();
      },
      riapplica: (quali = passo.chiavi) => { for (const k of quali) { const x = fattura(k); if (x) { prima.set(k, { ...x }); segna(k); } } },
      annulla: () => { for (const k of passo.chiavi) sostituisci(prima.get(k)); },
    };
    return Object.assign(passo, scrittura('blocco', () => ({ idEvento, cosa, fatture: passo.chiavi.map(k => ({ chiave: k, ...viste.get(k) })) })));
  };
  for (let i = 0; i < chiavi.length; i += BLOCCO_MAX) accoda(passoDi(nuovoId(), chiavi.slice(i, i + BLOCCO_MAX)));
  if (dopo !== null) apri(dopo, false);
  disegna();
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
// diventa la striscia); col passaggio alla fattura dopo resta chiuso. Dal 28/12/2026 si chiude anche al
// primo caricamento; coi filtri e dopo «Annulla» lo stato dell'elenco non cambia (`chiudi` false).
function apri(chiave, chiudi = true) {
  if (chiudi && chiave && !st.elencoChiuso) { st.elencoChiuso = true; if (chiave === st.chiave && st.scheda) { disegna(); return; } }
  if (chiave === st.chiave && st.scheda) return;
  // Cambiando fattura l'errore della scelta di prima sparisce (n. 56). Resta, in testa e col nome, se dice anche che
  // l'autorizzazione va ridata: è una scelta fatta e non partita, non deve perdersi.
  st.avvisi = st.avvisi.filter(a => !(a.sulComando && a.chiave !== chiave && !a.coda));
  for (const a of st.avvisi) if (a.sulComando && a.chiave !== chiave) a.sulComando = false;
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

// --- I filtri --------------------------------------------------------------------------------
// «Mostra» e i due filtri stanno fissi in testa (un ridisegno non li tocca, se no si perde ciò che si sta scrivendo);
// accanto, a filtro acceso, quante fatture su quante e il solo pulsante che li toglie. «Mostra», che dalla testata è sceso
// qui, è il primo della riga: un comando non cambia posto mentre lo si usa, e a capo ci vanno i conti (Designer,
// 28/12/2026). Ogni campo dice a vista che cosa filtra.
// Dal 30/12/2026 in vista c'è solo «Fornitore», con l'etichetta dentro il campo; «Altri filtri» apre lì accanto «Mostra» e
// «Scadenza», e restano aperti finché uno dei due è acceso.
function vistaCampiFiltro() {
  return `<div class="gf-filtri" role="search" aria-label="Scegli le fatture" hidden>
      <input type="search" id="gf-f-fornitore" class="gf-campo-testo" autocomplete="off" spellcheck="false" placeholder="Fornitore" aria-label="Fornitore, un pezzo del nome" title="Un pezzo del nome" value="${e(st.filtri.fornitore)}">
      <button type="button" class="btn btn-secondario btn-piccolo" id="gf-altri-filtri" aria-expanded="false" aria-controls="gf-filtri-altri">${e(TESTI.altriFiltri)}</button>
      <span class="gf-filtri-altri" id="gf-filtri-altri" hidden>
        <label class="gf-filtro">Mostra <select id="gf-filtro" class="gf-menu">
          <option value="da-fare"${st.filtro === 'da-fare' ? ' selected' : ''}>da fare</option>
          <option value="tutte"${st.filtro === 'tutte' ? ' selected' : ''}>tutte</option>
        </select></label>
        <span class="gf-filtro-campo">Scadenza <select id="gf-f-modo" class="gf-menu" aria-label="Scadenza: entro il giorno o proprio quel giorno">
          <option value="entro"${st.filtri.modo === 'entro' ? ' selected' : ''}>entro il</option>
          <option value="proprio"${st.filtri.modo === 'proprio' ? ' selected' : ''}>proprio il</option>
        </select><input type="date" id="gf-f-scadenza" class="gf-campo-testo" aria-label="Giorno della scadenza" max="2099-12-31" value="${e(st.filtri.giorno)}"></span>
      </span>
      <span class="gf-filtri-stato" role="status"></span>
    </div>`;
}
function disegnaFiltri() {
  const riga = elPagina.querySelector('.gf-filtri');
  if (!riga) return;
  riga.hidden = !st.dati;
  if (!st.dati) return;
  riga.querySelector('#gf-filtro').value = st.filtro;
  const data = riga.querySelector('#gf-f-scadenza');
  const incompleta = data.validity.badInput;
  // Un filtro acceso non si nasconde: finché c'è, «Altri filtri» resta aperto e il pulsante non lo chiude.
  const acceso = st.filtro !== 'da-fare' || Boolean(st.filtri.giorno) || incompleta;
  if (acceso) st.altriFiltri = true;
  const altri = riga.querySelector('#gf-altri-filtri');
  altri.setAttribute('aria-expanded', st.altriFiltri ? 'true' : 'false');
  altri.disabled = acceso;
  altri.title = acceso ? TESTI.filtroAcceso : '';
  riga.querySelector('#gf-filtri-altri').hidden = !st.altriFiltri;
  let dentro = incompleta ? `<span>${e(TESTI.dataIncompleta)}</span>` : '';
  if (filtriAccesi(st.filtri)) {
    const tutte = primaDeiFiltri();
    const vista = elencoVisibile();
    const altre = [fraseSenzaScadenza(senzaScadenzaFuori(tutte)), fraseScadute(vista)].filter(Boolean);
    dentro += `<strong>${vista.length} di ${tutte.length} ${tutte.length === 1 ? 'fattura' : 'fatture'}</strong>${altre.map(x => `<span>${e(x)}</span>`).join('')}`;
  }
  if (dentro) dentro += `<button type="button" class="btn btn-secondario btn-piccolo" id="gf-togli-filtri">${e(TESTI.togliFiltri)}</button>`;
  const stato = riga.querySelector('.gf-filtri-stato');
  if (stato.innerHTML !== dentro) stato.innerHTML = dentro;
}
const ATTESA_FILTRO_MS = 300;
let attesaFiltro = 0;
// Cambiati i filtri: l'elenco e il pannello seguono subito. La fattura aperta non resta fuori dai filtri: la sua scheda
// si svuota subito, e la prima a vista si apre quando si smette di scrivere.
function filtriCambiati() {
  clearTimeout(attesaFiltro);
  st.elencoChiuso = false;
  const aperta = fattura(st.chiave);
  if (st.chiave && !(aperta && passaIFiltri(aperta))) apri('', false);
  else disegna();
  if (st.chiave) return;
  attesaFiltro = setTimeout(() => {
    const x = !st.chiave && elencoVisibile()[0];
    if (x) apri(x.chiave, false);
  }, ATTESA_FILTRO_MS);
}

// --- Le larghezze a mano (Francesco, 08/12 e 29/12/2026) ---------------------------------------
// Due maniglie, fra elenco e scheda e fra scheda e fattura: la fattura prende ciò che resta. Le minime sono quelle che
// le fasce del foglio di stile danno già oggi. Le misure ricordate non cambiano se lo spazio manca: si stringono a
// video e tornano. L'elenco si allarga prima a spese della fattura, poi della scheda. Con la striscia (56) la misura
// dell'elenco aspetta che si riapra. Senza misure scelte decide il foglio di stile, e qui non si tocca niente.
export const MINIME_COLONNE = { elenco: 230, scheda: 320, pdf: 286 };
const STACCO = 12;
let disponiColonne = null;
function larghezzeColonne(colonne) {
  const M = MINIME_COLONNE;
  const col = k => colonne.querySelector(`[data-colonna="${k}"]`);
  const elenco = col('elenco');
  const scheda = col('scheda');
  const pdf = col('pdf');
  const w = x => x.getBoundingClientRect().width;
  const striscia = () => { const s = elenco.querySelector('.gf-striscia'); return Boolean(s && s.getClientRects().length); };
  const spazio = () => Math.floor(w(colonne)) - 2 * STACCO;
  const misure = { elenco: ricordata('giro-fatture', 'elenco'), scheda: ricordata('giro-fatture', 'scheda') };
  const disponi = () => {
    if (!colonne.isConnected || !w(colonne)) return;
    // Prima le misure del foglio di stile: la colonna senza misura scelta resta quella, qualunque cosa faccia l'altra.
    colonne.classList.remove('gf-misurate');
    const chiuso = striscia();
    // Senza misure scelte si stringe solo se la fattura uscirebbe: capita con la barra dei moduli allargata a mano.
    const esce = pdf.getBoundingClientRect().right > colonne.getBoundingClientRect().right + 1;
    if (!esce && !misure.scheda && (chiuso || !misure.elenco)) return;
    const largo = chiuso ? Math.round(w(elenco)) : stringi(misure.elenco || w(elenco), M.elenco, spazio() - M.scheda - M.pdf);
    const larga = stringi(misure.scheda || w(scheda), M.scheda, spazio() - largo - M.pdf);
    colonne.style.setProperty('--gf-larg-elenco', `${largo}px`);
    colonne.style.setProperty('--gf-larg-scheda', `${larga}px`);
    colonne.classList.add('gf-misurate');
  };
  const maniglia = (nome, colonna, massimo, etichetta, ce = () => true) => creaManiglia(colonne, {
    vista: 'giro-fatture', nome, etichetta, colonna: () => colonna, minimo: M[nome], massimo, scendi: false, osserva: [elenco, scheda, pdf],
    applica: px => { misure[nome] = px; disponi(); },
    bordo: () => (w(colonna) > 0 && ce() ? colonna.getBoundingClientRect().right - colonne.getBoundingClientRect().left + STACCO / 2 : null),
  });
  disponiColonne = disponi;
  disponi();
  maniglia('elenco', elenco, () => spazio() - M.scheda - M.pdf, 'Larghezza dell\'elenco', () => !striscia());
  maniglia('scheda', scheda, () => spazio() - w(elenco) - M.pdf, 'Larghezza della scheda');
}

// --- Disegno -------------------------------------------------------------------------------
function disegnaColonna(quale) {
  if (!elPagina || !elPagina.isConnected) return;
  const c = elPagina.querySelector(`[data-colonna="${quale}"]`);
  if (!c) return;
  if (quale !== 'pdf') return;
  const foglio = nodoFoglio();
  if (foglio) c.replaceChildren(foglio);
  else c.innerHTML = vistaPdf();
}
function disegna() {
  if (!elPagina || !elPagina.isConnected) return;
  const attivo = document.activeElement;
  const fuoco = attivo && elPagina.contains(attivo) ? (attivo.id || (attivo.dataset && attivo.dataset.campo ? `${attivo.closest('[data-linea]').dataset.linea}:${attivo.dataset.campo}` : '')) : '';
  // Il motivo o la nota che si sta scrivendo: un ridisegno (una scelta che parte, una risposta) non lo tocca.
  const t0 = elPagina.querySelector('#gf-testo');
  const scritto = t0 && { per: t0.dataset.per, valore: t0.value, da: t0.selectionStart, a: t0.selectionEnd };
  const lista = elencoVisibile();
  const pdf = elPagina.querySelector('[data-colonna="pdf"]');
  const cornice = pdf && pdf.querySelector('iframe');
  const foglio = pdf && pdf.querySelector('.foglio[data-chiave]');
  // Un ridisegno (una scelta che parte, una risposta) non sposta il pannello del blocco che si sta guardando.
  const casella = attivo && attivo.classList && attivo.classList.contains('gf-in-blocco') && elPagina.contains(attivo) ? attivo.value : '';
  const SCORRONO = ['#gf-pannello', '#gf-pannello .gf-gruppo', '#gf-pannello .gf-gruppo ul'];
  const scorse = SCORRONO.map(x => { const el = elPagina.querySelector(x); return el ? el.scrollTop : 0; });
  elPagina.querySelector('.gf-sopra-testa').innerHTML = testa();
  disegnaFiltri();
  elPagina.querySelector('.gf-sopra-resto').innerHTML = `${avvisi()}${vistaPannello()}`;
  if (st.pannello === 'blocco') {
    contaScelte();
    SCORRONO.forEach((x, i) => { const el = elPagina.querySelector(x); if (el && scorse[i]) el.scrollTop = scorse[i]; });
    const c = casella && [...elPagina.querySelectorAll('.gf-in-blocco')].find(x => x.value === casella);
    if (c) c.focus({ preventScroll: true });
  }
  const chiuso = Boolean(st.elencoChiuso && st.chiave);
  elPagina.querySelector('.gf-colonne').classList.toggle('gf-elenco-chiuso', chiuso);
  if (disponiColonne) disponiColonne();
  elPagina.querySelector('[data-colonna="elenco"]').innerHTML = (chiuso ? vistaStriscia(lista.length) : '') + (lista.length
    ? vistaElenco(lista)
    : `<p class="tenue gf-vuoto">${!st.dati ? '' : filtriAccesi(st.filtri) ? e(TESTI.nessunaConFiltri) : st.filtro === 'da-fare' ? 'Niente da fare in questo giro.' : 'Nessuna fattura nel giro.'}</p>`) + piedeElenco();
  // Un ridisegno della stessa fattura non richiude «Per l'ufficio».
  const ufficio = elPagina.querySelector('.gf-fattura .gf-ufficio');
  const ufficioDi = ufficio && ufficio.open ? ufficio.closest('.gf-fattura').dataset.chiave : '';
  elPagina.querySelector('[data-colonna="scheda"]').innerHTML = `${vistaFatto()}${vistaScheda()}`;
  if (ufficioDi && ufficioDi === st.chiave) { const x = elPagina.querySelector('.gf-fattura .gf-ufficio'); if (x) x.open = true; }
  riassestaDubbi();
  // La copia leggibile non si ridisegna se è la stessa: il PDF e il foglio restano dov'erano.
  const stessa = st.scheda && st.pdf.chiave === st.scheda.fattura.chiave && ((cornice && cornice.src.startsWith(st.pdf.url)) || (foglio && foglio.dataset.chiave === st.pdf.chiave));
  if (!stessa) disegnaColonna('pdf');
  if (fuoco) {
    const [linea, campo] = fuoco.split(':');
    const el = campo ? elPagina.querySelector(`[data-linea="${linea}"] [data-campo="${campo}"]`) : elPagina.querySelector(`#${CSS.escape(fuoco)}`);
    if (el) el.focus();
  }
  const scelta = elPagina.querySelector('.gf-riga.gf-scelta');
  if (scelta && scelta.scrollIntoView) scelta.scrollIntoView({ block: 'nearest' });
  const testo = elPagina.querySelector('#gf-testo');
  if (testo && scritto && scritto.per === testo.dataset.per) { testo.value = scritto.valore; testo.setSelectionRange(scritto.da, scritto.a); }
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
    if (t.classList.contains('gf-riga') || t.classList.contains('gf-avviso-fattura')) { apri(t.dataset.chiave); return; }
    if (t.classList.contains('gf-blocco-gruppo')) {
      st.bloccoGruppo = t.dataset.gruppo;
      // La scelta si azzera qui e solo qui; chi entra nel gruppo a pannello aperto arriva spento.
      const g = GRUPPI[st.bloccoGruppo];
      st.accese = new Set(g && g.scelte ? candidateBlocco().map(f => f.chiave) : []);
      st.cadute = new Set();
      st.pannello = 'blocco';
      disegna();
      return;
    }
    if (t.classList.contains('gf-tutto-blocco')) {
      st.accese = new Set(t.checked ? candidateBlocco().map(f => f.chiave) : []);
      contaScelte();
      return;
    }
    if (t.classList.contains('gf-in-blocco')) {
      if (t.checked) st.accese.add(t.value); else st.accese.delete(t.value);
      contaScelte();
      return;
    }
    if (t.classList.contains('gf-chiudi-avviso')) { const id = t.closest('[data-avviso]').dataset.avviso; st.avvisi.filter(a => a.id === id && a.perse).forEach(a => dimenticaDi(a.perse, a.gruppo === 'codifica')); st.avvisi = st.avvisi.filter(a => a.id !== id); disegna(); return; }
    if (t.classList.contains('gf-riprova')) {
      const id = t.closest('[data-avviso]').dataset.avviso;
      const a = st.avvisi.find(x => x.id === id);
      // Nel riquadro di un blocco riparte solo la riga premuta; le altre restano.
      if (a && a.invio) {
        const caso = t.closest('[data-motivo]').dataset.motivo;
        const r = a.righe.find(x => (x.err.caso || 'inatteso') === caso);
        a.righe = a.righe.filter(x => x !== r);
        if (vuoto(a)) st.avvisi = st.avvisi.filter(x => x !== a);
        for (const p of r ? r.passi : []) { p.riapplica(); accoda(p); }
        disegna();
        return;
      }
      st.avvisi = st.avvisi.filter(x => x.id !== id);
      // La scelta torna a video mentre riparte: se passa, la fattura è già dove deve stare.
      if (a && a.riprova) { if (a.riprova.riapplica) a.riprova.riapplica(); accoda(a.riprova); }
      disegna();
      return;
    }
    switch (t.id) {
      case 'gf-altri-filtri': st.altriFiltri = !st.altriFiltri; disegnaFiltri(); break;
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
      case 'gf-togli-filtri':
        st.filtri = { fornitore: '', giorno: '', modo: 'entro' };
        el.querySelector('#gf-f-fornitore').value = '';
        el.querySelector('#gf-f-scadenza').value = '';
        el.querySelector('#gf-f-modo').value = 'entro';
        filtriCambiati();
        break;
      case 'gf-conferma-chiudi': richiedi('ChiudiGiro'); break;
      case 'gf-conferma-straordinario': richiedi('GiroStraordinario'); break;
      default:
    }
  });
  el.addEventListener('input', ev => {
    const campoFiltro = { 'gf-f-fornitore': 'fornitore', 'gf-f-scadenza': 'giorno' }[ev.target.id];
    if (!campoFiltro) return;
    st.filtri = { ...st.filtri, [campoFiltro]: ev.target.value };
    filtriCambiati();
  });
  // Uscendo dalla data lasciata a metà si dice che il filtro non è acceso.
  el.addEventListener('focusout', ev => { if (ev.target.id === 'gf-f-scadenza') disegnaFiltri(); });
  el.addEventListener('change', ev => {
    const t = ev.target;
    // Il menù perde il fuoco come quando la testata si ridisegnava: se no le scelte da tastiera restano ferme.
    if (t.id === 'gf-filtro') { st.filtro = t.value; t.blur(); disegna(); return; }
    // Cambiare «entro il» / «proprio il» è cambiare filtro: le spunte di ciò che esce cadono e si dice.
    if (t.id === 'gf-f-modo') { st.filtri = { ...st.filtri, modo: t.value }; t.blur(); filtriCambiati(); return; }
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
// Un tasto di scelta tenuto premuto vale una volta: le ripetizioni non passano alla fattura dopo, e quelle di N e R
// non finiscono nel campo del motivo che si è appena aperto. Le frecce si possono tenere premute.
const DI_SCELTA = ['a', 'c', 'n', 'r'];
let tenuto = '';
function tasto(ev) {
  if (!elPagina || !elPagina.isConnected) return;
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const lettera = String(ev.key || '').toLowerCase();
  if (!ev.repeat) tenuto = '';
  else if (tenuto && tenuto === lettera) { ev.preventDefault(); return; }
  const t = ev.target;
  const scrive = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  // Nel foglio le frecce scorrono le pagine e Invio preme il comando: non cambiano fattura.
  if (t && t.closest && t.closest('.foglio') && ['ArrowUp', 'ArrowDown', 'Enter'].includes(ev.key)) return;
  // «Altri filtri» e «Per l'ufficio» si aprono e si chiudono con Invio.
  if (ev.key === 'Enter' && t && t.closest && t.closest('#gf-altri-filtri, summary')) return;
  if (ev.key === 'Escape') {
    if (st.pannello) { st.pannello = ''; disegna(); ev.preventDefault(); return; }
    if (scrive) { t.blur(); ev.preventDefault(); }
    return;
  }
  if (scrive || st.pannello === 'blocco' || st.pannello === 'chiudi' || st.pannello === 'straordinario') return;
  if (DI_SCELTA.includes(lettera)) {
    if (ev.repeat) { ev.preventDefault(); return; }
    tenuto = lettera;
  }
  const lista = elencoVisibile();
  const i = lista.findIndex(f => f.chiave === st.chiave);
  const autorizza = Boolean(st.scheda && st.scheda.autorizza && st.dati && st.dati.giro && st.dati.giro.aperto);
  switch (ev.key) {
    case 'ArrowDown': case 'j': if (lista.length) apri(lista[Math.min(lista.length - 1, i + 1)].chiave); break;
    case 'ArrowUp': case 'k': if (lista.length) apri(lista[Math.max(0, i - 1)].chiave); break;
    case 'Enter': { const c = elPagina.querySelector('.gf-fattura [data-campo]:not([disabled])'); if (c) c.focus(); break; }
    case 'a': case 'A': if (autorizza && autorizzabile()) decidi('Autorizzata'); else return; break;
    case 'c': case 'C': if (st.dati && st.dati.giro && st.dati.giro.aperto && confermabile()) decidi(null); else return; break;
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
        ${cella('Fatture', n.fatture, 'fatture')}${cella('Da codificare', n.daCodificare, 'da-codificare')}${cella('Da autorizzare', n.daAutorizzare, 'da-autorizzare')}${cella('Autorizzate', n.autorizzate, 'autorizzate')}${cella('Non autorizzate', n.nonAutorizzate, 'non-autorizzate')}${cella('Rinviate', n.rinviate, 'rinviate')}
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
      <div class="gf-sopra"><div class="gf-sopra-testa"></div>${vistaCampiFiltro()}<div class="gf-sopra-resto"></div></div>
      <div class="gf-colonne">
        <section class="gf-colonna" data-colonna="elenco" aria-label="Elenco"></section>
        <section class="gf-colonna" data-colonna="scheda" aria-label="Fattura"></section>
        <section class="gf-colonna" data-colonna="pdf" aria-label="Copia leggibile"></section>
      </div>
    </div>`;
  elPagina = el.querySelector('.gf-pagina');
  larghezzeColonne(elPagina.querySelector('.gf-colonne'));
  st.elencoChiuso = false;
  st.altriFiltri = false;
  legaEventi(elPagina);
  // Cambiata l'altezza della scheda, una riga colorata può entrare o uscire dalla vista.
  new ResizeObserver(() => riassestaDubbi()).observe(elPagina.querySelector('[data-colonna="scheda"]'));
  elPagina.querySelector('.gf-sopra-testa').innerHTML = '<p class="tenue" aria-busy="true">Carico il giro…</p>';
  Promise.all([caricaGiro(), caricaScelte()]).then(() => {
    if (!ancora()) return;
    disegna();
    // L'elenco parte a striscia anche sulla fattura scelta al caricamento (Designer, 28/12/2026). Coi filtri accesi no: si sta scegliendo.
    if (st.chiave) { const k = st.chiave; st.chiave = ''; apri(k, !filtriAccesi(st.filtri)); }
    dicePerse(ancora);
  }).catch(err => {
    if (!ancora()) return;
    st.avvisi = [{ id: nuovoId(), err, riprova: null }];
    elPagina.querySelector('.gf-sopra-testa').innerHTML = `${avvisi()}<button type="button" class="btn btn-secondario" id="gf-ricarica">Riprova</button>`;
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
