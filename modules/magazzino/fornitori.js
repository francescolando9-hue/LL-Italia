// Il Magazzino per fornitore (dalla 0.63.0, consegna 0.63.0 §7). SOLA LETTURA.
//
// Parole di chi usa il Magazzino (registrazione del 09/12/2026 alle 17:49):
// «Più che altro è vedere il magazzino per fornitore»; «io devo arrivare a
// blocchi, quindi sul fornitore»; «la data settimanale … ordini … così vedo
// cosa c'ho»; «per fornitore, per materiale, per il materiale che c'è».
//
// Al telefono un blocco richiudibile per fornitore della commessa, in ordine di nome
// (da PC, dal 30/12/2026, una tabella: la disegna index.js). Dentro:
//   - materiale arrivato: i carichi raggruppati per materiale (e unità), con le
//     quantità sommate e l'ultima data di arrivo;
//   - ordini aperti, raggruppati per settimana di consegna prevista (da lunedì
//     a domenica; senza data in fondo), con ordinato, arrivato e mancante;
//   - bolle: in fondo e chiuse; da lì si arriva alla bolla nella vista «Bolle».
// Cerca nel nome del fornitore e nel materiale; la settimana filtra gli ordini.
//
// Dati: le stesse tre azioni della funzione che il modulo usa già (`ordini`,
// `arrivato`, `bolle`), sempre per commessa. I raggruppamenti si fanno qui:
// nessuna lista nuova, niente scritture, niente copie (le risposte vivono solo
// nella vista). Le bolle non hanno il fornitore: si legano ai carichi con la
// chiave della foto (`IdClient`, che il giro scrive anche in `Carichi`).
import { scappaHtml } from '../../core/impostazioni.js';
import { paginaFornitore } from '../../core/pagina-fornitore.js';
import { conUnita, soloNumero, nomeUnita } from '../../core/unita.js';
import { pillolaStato } from './stati.js';

const e = scappaHtml;
// Gli indirizzi dentro il Magazzino, sempre per chiave: il numero di riga della bolla, dell'ordine
// e del fornitore. Il fornitore senza numero (le funzioni di prima, un ordine senza anagrafica)
// resta testo: per nome non si collega.
const via = (commessa, vista, chiave, id) => `#/magazzino/${encodeURIComponent(commessa)}/${vista}?${chiave}=${id}`;
export const bollaHref = (commessa, b) => via(commessa, 'bolle', 'bolla', b.id);
export const ordineHref = (commessa, o) => via(commessa, 'ordini', 'ordine', o.id);
// Il nome apre la pagina «Fornitore» a chi ha almeno due dei suoi moduli; agli altri il Magazzino di sempre.
export const fornitoreHtml = (commessa, nome, id) => (id
  ? `<a class="mg-vai-fornitore" href="${paginaFornitore(id) || via(commessa, 'fornitori', 'fornitore', id)}">${e(nome)}\u00a0›</a>` : e(nome));
export const SENZA_FORNITORE = 'Fornitore non indicato';
export const SENZA_SETTIMANA = 'senza';
// «140 sacchi» in riga; una quantità che manca si dice, in grigio e senza grassetto.
export const quantoHtml = (n, unita, classe = 'mg-arr-quanto') => `<span class="${classe}${typeof n === 'number' ? '' : ' mg-mat-senza-q'}">${e(conUnita(n, unita))}</span>`;
// Telefono, una riga d'ordine: «4 di 10 sacchi», con l'unità del numero ordinato. Se l'ordinato manca si
// va a capo solo dopo il «·» (Designer, 30/12/2026).
export const diQuanti = r => (typeof r.ordinata === 'number' ? `${soloNumero(r.arrivata)} di ${conUnita(r.ordinata, r.unita)}` : `${conUnita(r.arrivata, r.unita)}\u00a0· ordinato\u00a0non\u00a0indicato`);
// Da PC tre numeri da confrontare e l'unità una volta sola, sempre al plurale.
export const celleOrdine = r => ({ ordinato: typeof r.ordinata === 'number' ? soloNumero(r.ordinata) : 'non indicato', arrivato: soloNumero(r.arrivata), residuo: soloNumero(r.manca), unita: nomeUnita(r.unita || '') });
const dataIt = g => (/^\d{4}-\d{2}-\d{2}/.test(String(g || '')) ? `${g.slice(8, 10)}/${g.slice(5, 7)}/${g.slice(0, 4)}` : '');
const giornoMese = g => `${g.slice(8, 10)}/${g.slice(5, 7)}`;
const plurale = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;
// Senza maiuscole e accenti: «caffe» trova «Caffè».
export const piana = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it');
export const chiaveTesto = s => String(s || '').trim().toLocaleLowerCase('it');

// --- Cosa si vede fra i materiali arrivati, e la bolla di una riga --------------------
// Francesco, 29/12/2026: trasporti e lavorazioni «io lì non le voglio vedere»; il 30/12/2026
// anche i noleggi («togli solo i noli»). Imballi e pedane sono Materiale e restano. Si guarda la
// `Natura` del carico, mai il testo dell'articolo. Senza `Natura` (la lista, le funzioni di
// prima) o con un valore che non si conosce la riga si vede. Nella bolla le righe si vedono
// tutte: questo filtro lì non passa.
const NON_MATERIALI = new Set(['Prestazione', 'Nolo']);
export const eMateriale = c => !NON_MATERIALI.has(c.natura);

// La chiave di un carico che non ha mai avuto una foto (la scrive il Magazzino).
export const senzaFoto = c => String(c.idClient || '').startsWith('SenzaFoto-');
const perChiave = bolle => new Map(bolle.filter(b => b.idClient).map(b => [b.idClient, b]));

// Le foto della bolla di un carico. Una bolla può stare su più foto: le sue righe hanno chiavi
// diverse, stesso fornitore, numero e giorno. Si parte sempre dalla chiave della riga e si
// aggiungono le sorelle; per numero da solo non si cerca mai (due fornitori possono averlo
// uguale). `carichi` sono tutti, prestazioni e noleggi compresi: una foto può avere solo quelli.
// Restituisce carico → { foto: [bolla…, dalla prima scattata], mancanti: chiavi non lette }.
export function fotoDelleBolle({ carichi = [], bolle = [] }) {
  const lette = perChiave(bolle);
  const gruppoDi = c => (chiaveTesto(c.fornitore) && c.bolla && c.arrivato
    ? JSON.stringify([chiaveTesto(c.fornitore), chiaveTesto(c.bolla), c.arrivato]) : '');
  const gruppi = new Map();
  for (const c of carichi) {
    const g = gruppoDi(c);
    if (!g || !c.idClient || senzaFoto(c)) continue;
    if (!gruppi.has(g)) gruppi.set(g, new Set());
    gruppi.get(g).add(c.idClient);
  }
  return c => {
    if (!c.idClient || senzaFoto(c)) return { foto: [], mancanti: 0 };
    const chiavi = [...new Set([c.idClient, ...(gruppi.get(gruppoDi(c)) || [])])];
    const foto = chiavi.map(k => lette.get(k)).filter(Boolean)
      .sort((x, y) => String(x.scattata || '').localeCompare(String(y.scattata || '')) || x.id - y.id);
    return { foto, mancanti: chiavi.length - foto.length };
  };
}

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

// Perché un numero di bolla non si apre: una frase per caso (testi del Designer, 29/12/2026).
export const FRASI_SENZA_COLLEGAMENTO = {
  senzaFoto: 'senza foto',
  nonTrovata: 'foto non trovata',
  // L'elenco delle bolle è più lungo di quanto si legge: la foto può esserci.
  nonLetta: 'foto non trovata fra le più recenti',
  // Se ne aprono alcune e ne mancano altre, col numero vero.
  altre: (n, troncate) => `${n === 1 ? 'un\'altra foto non trovata' : `altre ${n} foto non trovate`}${troncate ? ' fra le più recenti' : ''}`,
};
// «n. 100»: fra «n.» e il numero lo spazio non va a capo. `S/N 24/11/2026` è come si registra un documento
// senza numero: la data è già accanto (Designer, 30/12/2026).
const SENZA_NUMERO = /^\s*s\/n\b/i;
export const numeroDi = n => (SENZA_NUMERO.test(n) ? 'senza numero' : `n.\u00a0${n}`);

// Il numero della bolla di una riga, nelle due viste di «Arrivato»: testo finché le bolle non sono
// lette (`fotoDi` manca), poi un collegamento per foto. `vuoto`: quando la riga non ha né numero né chiave.
export function numeroBolla(c, { commessa, prefisso = '', vuoto = '', fotoDi = null, troncate = false }) {
  const chiave = Boolean(c.idClient);
  if (!c.bolla && !chiave) return vuoto;
  const scritto = `${prefisso}${c.bolla ? numeroDi(c.bolla) : 'senza numero'}`;
  // La frase non si spezza: se non sta sulla riga va a capo intera, dopo «·».
  const conFrase = frase => `<span>${e(scritto)}<span class="mg-num-punto"> · </span><span class="mg-num-frase">${e(frase)}</span></span>`;
  if (senzaFoto(c)) return conFrase(FRASI_SENZA_COLLEGAMENTO.senzaFoto);
  if (!chiave || !fotoDi) return `<span>${e(scritto)}</span>`;
  const { foto, mancanti } = fotoDi(c);
  if (foto.length === 0) return conFrase(troncate ? FRASI_SENZA_COLLEGAMENTO.nonLetta : FRASI_SENZA_COLLEGAMENTO.nonTrovata);
  return foto.map((b, i) => {
    const testo = i > 0 ? `foto ${i + 1}` : `${scritto}${foto.length > 1 ? ' · foto 1' : ''}`;
    return `<a href="${bollaHref(commessa, b)}" data-apre-bolla="${b.id}" aria-label="Apri la bolla: ${e(i > 0 ? `${scritto}, ${testo}` : testo)}">${e(testo)} ›</a>`;
  }).join('') + (mancanti ? `<span>${e(FRASI_SENZA_COLLEGAMENTO.altre(mancanti, troncate))}</span>` : '');
}

// Il lunedì della settimana di un giorno «AAAA-MM-GG» ('' se non è un giorno).
export function lunediDi(giorno) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(giorno || ''));
  if (!m) return '';
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(t);
  const passo = (d.getUTCDay() + 6) % 7; // lunedì 0 … domenica 6
  return new Date(t - passo * 86400000).toISOString().slice(0, 10);
}

// «Settimana dal 07/12 al 13/12»; senza data, «Senza data prevista».
export function etichettaSettimana(lunedi) {
  if (!lunedi || lunedi === SENZA_SETTIMANA) return 'Senza data prevista';
  const fine = new Date(Date.parse(`${lunedi}T00:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10);
  return `Settimana dal ${giornoMese(lunedi)} al ${giornoMese(fine)}`;
}

// --- I blocchi ---------------------------------------------------------------------
// Da { ordini, carichi, bolle } (le risposte delle tre azioni) ai blocchi per
// fornitore, in ordine di nome; quello senza nome in fondo.
export function raggruppa({ ordini = [], carichi = [], bolle = [] }) {
  const blocchi = new Map();
  const blocco = (nome, id) => {
    const chiave = chiaveTesto(nome) || '';
    if (!blocchi.has(chiave)) {
      blocchi.set(chiave, { nome: String(nome || '').trim() || SENZA_FORNITORE, senzaNome: !chiaveTesto(nome), ids: new Set(), materiali: new Map(), nonMateriali: 0, ordini: [], bolle: new Map() });
    }
    if (id) blocchi.get(chiave).ids.add(id);
    return blocchi.get(chiave);
  };
  const perIdClient = perChiave(bolle);
  const contaMateriale = (b, c) => {
    const k = `${chiaveTesto(c.articolo)}|${chiaveTesto(c.unita)}`;
    if (!b.materiali.has(k)) b.materiali.set(k, { articolo: String(c.articolo || '').trim(), unita: c.unita || '', quantita: null, righe: 0, ultimo: '', daConfermare: 0, quantitaDaConfermare: 0 });
    const m = b.materiali.get(k);
    if (typeof c.quantita === 'number' && Number.isFinite(c.quantita)) m.quantita = (m.quantita || 0) + c.quantita;
    m.righe += 1;
    if ((c.arrivato || '') > m.ultimo) m.ultimo = c.arrivato;
    // «Da confermare» è la FASE (StatoAttribuzione = Proposto), non la quantità: il materiale è
    // arrivato ed è già contato in «Arrivato» (Magazzino, 19/12/2026). Si dice quanto è con fase proposta.
    if (c.daConfermare) {
      m.daConfermare += 1;
      if (typeof c.quantita === 'number' && Number.isFinite(c.quantita)) m.quantitaDaConfermare += c.quantita;
    }
  };
  for (const c of carichi) {
    const b = blocco(c.fornitore, c.idFornitore);
    // Una prestazione o un noleggio non è un materiale arrivato, ma la sua bolla resta fra quelle del fornitore.
    if (eMateriale(c)) contaMateriale(b, c);
    else b.nonMateriali += 1;
    // La bolla: per chiave della foto, o almeno per numero.
    const kb = c.idClient ? `id:${c.idClient}` : (c.bolla ? `n:${c.bolla}` : '');
    if (kb) {
      if (!b.bolle.has(kb)) b.bolle.set(kb, { numero: c.bolla || '', arrivato: '', conChiave: Boolean(c.idClient), senzaFoto: senzaFoto(c), bolla: c.idClient ? perIdClient.get(c.idClient) || null : null });
      const x = b.bolle.get(kb);
      if ((c.arrivato || '') > x.arrivato) x.arrivato = c.arrivato;
      if (!x.numero && c.bolla) x.numero = c.bolla;
    }
  }
  for (const o of ordini) {
    blocco(o.fornitore, o.idFornitore).ordini.push({ ...o, settimana: lunediDi(o.consegnaPrevista) || SENZA_SETTIMANA });
  }
  return [...blocchi.values()].map(b => ({
    nome: b.nome,
    senzaNome: b.senzaNome,
    ids: [...b.ids],
    materiali: [...b.materiali.values()].sort((x, y) => x.articolo.localeCompare(y.articolo, 'it', { numeric: true })),
    // Deciso qui, su tutti i carichi: con una ricerca i materiali in vista possono essere zero.
    soloPrestazioni: b.materiali.size === 0 && b.nonMateriali > 0,
    ordini: b.ordini.sort(perSettimana),
    bolle: [...b.bolle.values()].sort((x, y) => (y.arrivato || '').localeCompare(x.arrivato || '') || String(x.numero).localeCompare(String(y.numero), 'it', { numeric: true })),
  })).sort((x, y) => (x.senzaNome - y.senzaNome) || x.nome.localeCompare(y.nome, 'it', { sensitivity: 'base', numeric: true }));
}

// --- Bolla ↔ ordine (dalla 0.64.0, usabilità 0.63.1, M1) ----------------------------
// Una bolla non porta né il fornitore né l'ordine: si lega ai carichi del
// magazzino con la chiave della foto (`Carichi.IdClient`, come nella vista per
// fornitore), e i carichi hanno il fornitore. Gli ordini aperti si legano alla
// bolla per fornitore: sono «gli ordini aperti con quel fornitore», non per forza
// quelli che la bolla ha consegnato. Niente letture nuove: le stesse tre azioni.
//   perBolla:  id della bolla → { fornitori, idFornitori, carichi, ordini } (idFornitori: la chiave
//              di ogni nome di `fornitori`, allo stesso posto; 0 se manca)
//   perOrdine: id dell'ordine → le bolle del suo fornitore, dalla più recente
//   senzaFotoPerOrdine: id dell'ordine → le bolle del suo fornitore di cui si hanno i carichi ma non
//              una foto letta: { numero, arrivato, conChiave, senzaFoto }, una per numero e giorno (le
//              due ultime sono quelle che legge `percheNonSiApre`).
export function legami({ ordini = [], carichi = [], bolle = [] }) {
  const ordiniDi = new Map();
  for (const o of ordini) {
    const k = chiaveTesto(o.fornitore);
    if (!k) continue;
    if (!ordiniDi.has(k)) ordiniDi.set(k, []);
    ordiniDi.get(k).push(o);
  }
  const perIdClient = perChiave(bolle);
  const perBolla = new Map();
  const perOrdine = new Map();
  for (const c of carichi) {
    const b = c.idClient ? perIdClient.get(c.idClient) : null;
    if (!b) continue;
    if (!perBolla.has(b.id)) perBolla.set(b.id, { fornitori: [], idFornitori: [], carichi: [], ordini: [] });
    const x = perBolla.get(b.id);
    x.carichi.push(c);
    const nome = String(c.fornitore || '').trim();
    if (!nome) continue;
    const posto = x.fornitori.findIndex(f => chiaveTesto(f) === chiaveTesto(nome));
    if (posto === -1) {
      x.fornitori.push(nome);
      x.idFornitori.push(c.idFornitore || 0);
    } else if (!x.idFornitori[posto]) x.idFornitori[posto] = c.idFornitore || 0;
  }
  for (const [id, x] of perBolla) {
    const bolla = bolle.find(b => b.id === id);
    for (const f of x.fornitori) {
      for (const o of ordiniDi.get(chiaveTesto(f)) || []) {
        if (!x.ordini.includes(o)) x.ordini.push(o);
        if (!perOrdine.has(o.id)) perOrdine.set(o.id, []);
        if (!perOrdine.get(o.id).includes(bolla)) perOrdine.get(o.id).push(bolla);
      }
    }
  }
  for (const l of perOrdine.values()) l.sort((x, y) => String(y.scattata || '').localeCompare(String(x.scattata || '')) || y.id - x.id);
  // Una bolla su più foto ha più chiavi: se una è letta, la bolla c'è già.
  const chiaveBolla = c => JSON.stringify([chiaveTesto(c.fornitore), chiaveTesto(c.bolla), String(c.arrivato || '').slice(0, 10)]);
  const coperte = new Set(carichi.filter(c => c.bolla && c.idClient && perIdClient.has(c.idClient)).map(chiaveBolla));
  const sciolte = new Map();
  for (const c of carichi) {
    const f = chiaveTesto(c.fornitore);
    if (!f || (c.idClient && perIdClient.has(c.idClient)) || (!c.bolla && !c.idClient)) continue;
    const k = c.bolla ? chiaveBolla(c) : `id:${c.idClient}`;
    if (coperte.has(k)) continue;
    if (!sciolte.has(f)) sciolte.set(f, new Map());
    // Di più carichi della stessa bolla basta una chiave vera perché la foto sia «non trovata».
    const prima = sciolte.get(f).get(k);
    const conChiave = Boolean(c.idClient) || Boolean(prima && prima.conChiave);
    const foto = Boolean(c.idClient && !senzaFoto(c)) || Boolean(prima && prima.conChiave && !prima.senzaFoto);
    sciolte.get(f).set(k, { numero: c.bolla || '', arrivato: c.arrivato || '', conChiave, senzaFoto: conChiave && !foto });
  }
  const senzaFotoPerOrdine = new Map();
  for (const o of ordini) {
    const l = sciolte.get(chiaveTesto(o.fornitore));
    if (l) senzaFotoPerOrdine.set(o.id, [...l.values()]);
  }
  return { perBolla, perOrdine, senzaFotoPerOrdine };
}

// Le settimane in ordine di data, «senza data» in fondo; nella settimana, per
// consegna prevista e poi per data d'ordine.
function perSettimana(x, y) {
  const sx = x.settimana === SENZA_SETTIMANA ? '9999' : x.settimana;
  const sy = y.settimana === SENZA_SETTIMANA ? '9999' : y.settimana;
  return sx.localeCompare(sy) || (x.consegnaPrevista || '').localeCompare(y.consegnaPrevista || '') || (x.data || '').localeCompare(y.data || '') || x.id - y.id;
}

// Le settimane che compaiono negli ordini, per il filtro.
export function settimaneDi(blocchi) {
  const s = new Set();
  for (const b of blocchi) for (const o of b.ordini) s.add(o.settimana);
  return [...s].sort((x, y) => (x === SENZA_SETTIMANA ? 1 : y === SENZA_SETTIMANA ? -1 : x.localeCompare(y)));
}

// Cerca e settimana. Il nome del fornitore che corrisponde tiene il blocco
// intero; altrimenti restano solo i materiali e gli ordini col materiale
// cercato. La settimana filtra gli ordini: con una settimana scelta restano
// i fornitori che hanno ordini in quella settimana. `tutti` è il blocco intero: ciò che il
// filtro toglie c'è ancora, e non si dice «nessuno».
export function filtra(blocchi, { cerca = '', settimana = '' } = {}) {
  const q = chiaveTesto(cerca);
  const ha = s => chiaveTesto(s).includes(q);
  const out = [];
  for (const b of blocchi) {
    let { materiali, ordini, bolle } = b;
    if (q && !ha(b.nome)) {
      materiali = materiali.filter(m => ha(m.articolo));
      ordini = ordini.filter(o => o.righe.some(r => ha(r.articolo)));
      bolle = [];
      if (materiali.length === 0 && ordini.length === 0) continue;
    }
    if (settimana) {
      ordini = ordini.filter(o => o.settimana === settimana);
      if (ordini.length === 0) continue;
    }
    out.push({ ...b, materiali, ordini, bolle, tutti: b });
  }
  return out;
}

// --- Il disegno --------------------------------------------------------------------
// Un fornitore che ha solo prestazioni o noleggi: «niente di arrivato» sarebbe falso.
export const SOLO_PRESTAZIONI = 'Nessun materiale: solo trasporti, lavorazioni o noleggi';
export const NIENTE_ARRIVATO = 'Non risulta arrivato niente da questo fornitore.';
export const NESSUN_ORDINE = 'Nessun ordine aperto con questo fornitore.';
// Il vuoto fatto dalla ricerca: il fornitore ne ha `n` e nessuno corrisponde.
export const nessunOrdine = n => (!n ? NESSUN_ORDINE : n === 1
  ? 'L\'ordine aperto non corrisponde alla ricerca.' : `Nessuno dei ${n} ordini aperti corrisponde alla ricerca.`);
export const nessunMateriale = n => (!n ? NIENTE_ARRIVATO : n === 1
  ? 'Il materiale arrivato non corrisponde alla ricerca.' : `Nessuno dei ${n} materiali arrivati corrisponde alla ricerca.`);
// La riga in testa al blocco: cosa c'è dentro, in breve.
function sommario(b) {
  const parti = [];
  if (b.materiali.length) parti.push(plurale(b.materiali.length, 'materiale arrivato', 'materiali arrivati'));
  if (b.ordini.length) parti.push(plurale(b.ordini.length, 'ordine aperto', 'ordini aperti'));
  const ultimo = b.materiali.reduce((u, m) => (m.ultimo > u ? m.ultimo : u), '');
  if (ultimo) parti.push(`ultimo arrivo ${dataIt(ultimo)}`);
  if (parti.length === 0 && b.soloPrestazioni) return SOLO_PRESTAZIONI;
  return parti.join(' · ') || 'Niente risulta arrivato, nessun ordine aperto';
}

// «40 con fase da confermare»: la quantità arrivata la cui fase è solo proposta dal giro.
export function fraseFaseDaConfermare(m) {
  return m.quantitaDaConfermare > 0 ? `${soloNumero(m.quantitaDaConfermare)} con fase da confermare` : 'fase da confermare';
}

function materiali(b) {
  if (b.soloPrestazioni) return `<p class="mg-pf-niente">${e(SOLO_PRESTAZIONI)}.</p>`;
  if (b.materiali.length === 0) return `<p class="mg-pf-niente">${e(nessunMateriale(b.tutti.materiali.length))}</p>`;
  return `<div class="mg-righe">${b.materiali.map(m => `<div class="mg-riga mg-pf-riga" data-materiale="${e(m.articolo)}"><span class="mg-corpo-riga"><span class="mg-tit">${e(m.articolo || '—')}</span>
    <span class="mg-sec">ultimo arrivo ${e(dataIt(m.ultimo) || '—')}</span>${m.daConfermare ? `<span class="mg-da-confermare">${e(fraseFaseDaConfermare(m))}</span>` : ''}</span>
    ${quantoHtml(m.quantita, m.unita, 'mg-q')}</div>`).join('')}</div>`;
}

// Consegnato oltre l'ordinato: pillola «Oltre l'ordinato» accanto ad «Arrivato», come «In ritardo» (Designer, 20/12/2026, n. 35):
// di solito è la bolla di un altro ordine agganciata male, e va guardata.
function eccessoRiga(r) {
  return typeof r.ordinata === 'number' && r.arrivata > r.ordinata
    ? ' <span class="mg-in-ritardo mg-eccesso">Oltre l’ordinato</span>' : '';
}

function righeOrdine(o) {
  if (o.righe.length === 0) return '<p class="mg-pf-niente">Quest\'ordine non ha righe.</p>';
  return o.righe.map(r => `<div class="mg-sottoriga"><span>${e(r.articolo || '—')}</span>
    <span class="mg-sec">${e(diQuanti(r))}${r.manca > 0 ? ` · residuo <b>${e(soloNumero(r.manca))}</b>` : ''}</span>${eccessoRiga(r)}</div>`).join('');
}

// --- «Passata»: una regola sola per «Per fornitore» e «Ordini aperti» -----------------
// Il giorno a Roma di un istante ISO, «AAAA-MM-GG» ('' se non è una data).
const GIORNO_ROMA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
export function giornoDiRoma(iso) {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? GIORNO_ROMA.format(new Date(t)) : '';
}
export const giorno = v => giornoDiRoma(v) || String(v || '').slice(0, 10);
// Le righe che non risultano arrivate per intero.
export const nonArrivate = o => o.righe.filter(r => !(typeof r.manca === 'number' && r.manca <= 0));
// Consegna prevista passata (dal giorno dopo), e qualcosa non risulta arrivato; un ordine senza
// righe conta come non arrivato. `oggi` («AAAA-MM-GG») si può passare per i collaudi.
export function passata(o, oggi = giornoDiRoma(new Date().toISOString())) {
  return Boolean(o.consegnaPrevista) && giorno(o.consegnaPrevista) < oggi && (o.righe.length === 0 || nonArrivate(o).length > 0);
}

function ordini(b, commessa) {
  if (b.ordini.length === 0) return `<p class="mg-pf-niente">${e(nessunOrdine(b.tutti.ordini.length))}</p>`;
  const gruppi = [];
  for (const o of b.ordini) {
    const g = gruppi[gruppi.length - 1];
    if (g && g.settimana === o.settimana) g.ordini.push(o);
    else gruppi.push({ settimana: o.settimana, ordini: [o] });
  }
  return gruppi.map(g => `<div class="mg-gruppo-testa mg-pf-settimana" data-settimana="${e(g.settimana)}">${e(etichettaSettimana(g.settimana))}</div>
    ${g.ordini.map(o => `<div class="mg-pf-ordine" data-ordine="${o.id}">
      <div class="mg-pf-ordine-testa"><a class="mg-tit mg-vai-ordine" href="${ordineHref(commessa, o)}">Ordine del ${e(dataIt(o.data) || '—')}${o.numero ? ` · n. ${e(o.numero)}` : ''} ›</a>
        <span class="mg-sec">${o.consegnaPrevista ? `consegna prevista il ${e(dataIt(o.consegnaPrevista))}` : 'consegna prevista non indicata'}${passata(o) ? ' <span class="mg-in-ritardo">Passata</span>' : ''}</span></div>
      <div class="mg-pf-sottorighe">${righeOrdine(o)}</div></div>`).join('')}`).join('');
}

// Perché la bolla di un blocco non si apre ('' se non c'è una chiave: nessuna foto è stata
// cercata, resta il numero, come in «Arrivato»).
export const percheNonSiApre = (x, troncate) => (!x.conChiave ? '' : x.senzaFoto ? FRASI_SENZA_COLLEGAMENTO.senzaFoto
  : troncate ? FRASI_SENZA_COLLEGAMENTO.nonLetta : FRASI_SENZA_COLLEGAMENTO.nonTrovata);

function bolle(b, commessa, troncate) {
  if (b.bolle.length === 0) return '';
  return `<details class="mg-pf-bolle"><summary class="mg-pf-sommario-bolle"><span>${e(plurale(b.bolle.length, 'bolla', 'bolle'))}</span><span class="mg-va" aria-hidden="true">›</span></summary>
    <div class="mg-righe">${b.bolle.map(x => {
      const titolo = `${x.numero ? `Bolla ${e(numeroDi(x.numero))}` : 'Bolla senza numero'}${x.arrivato ? ` · ${e(dataIt(x.arrivato))}` : ''}`;
      if (!x.bolla) return `<div class="mg-riga mg-pf-bolla"><span class="mg-corpo-riga"><span>${titolo}</span><span class="mg-sec">${e(percheNonSiApre(x, troncate))}</span></span></div>`;
      return `<a class="mg-riga mg-pf-bolla" href="${bollaHref(commessa, x.bolla)}" data-bolla="${x.bolla.id}">
        <span class="mg-corpo-riga"><span>${titolo}</span>${x.bolla.stato ? `<span class="mg-sotto-pill">${pillolaStato(x.bolla.stato)}</span>` : ''}</span><span class="mg-va" aria-hidden="true">›</span></a>`;
    }).join('')}</div></details>`;
}

// I blocchi del telefono, ognuno un <details>: `aperti` è l'insieme dei nomi aperti.
export function disegnaBlocchi(blocchi, { commessa, aperti, tuttiAperti = false, bolleTroncate = false }) {
  return blocchi.map(b => `<details class="mg-scheda mg-pf-blocco" data-fornitore="${e(b.nome)}"${tuttiAperti || aperti.has(b.nome) ? ' open' : ''}>
    <summary class="mg-pf-testa"><span class="mg-corpo-riga"><span class="mg-tit${b.senzaNome ? ' mg-sec' : ''}">${e(b.nome)}</span><span class="mg-sec">${e(sommario(b))}</span></span>
      <span class="mg-va mg-va-apri mg-pf-freccia" aria-hidden="true">›</span></summary>
    <div class="mg-pf-dentro">
      <section class="mg-pf-parte" aria-label="Materiale arrivato da ${e(b.nome)}"><h3 class="mg-pf-titolo">Materiale arrivato</h3>${materiali(b)}</section>
      <section class="mg-pf-parte" aria-label="Ordini aperti con ${e(b.nome)}"><h3 class="mg-pf-titolo">Ordini aperti</h3>${ordini(b, commessa)}</section>
    </div>
    ${bolle(b, commessa, bolleTroncate)}
  </details>`).join('');
}
