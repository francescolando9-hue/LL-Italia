// Le correzioni del SAL (modulo SAL rifatto; decisione di Francesco del 17/12/2026: «le righe del
// SAL si correggono nell'app»; Excel e PDF li farà uno script senza Claude dalle righe corrette).
//
// Una correzione è un EVENTO firmato (chi, quando, valori) sulla riga di un conteggio:
//   quantita   { quantita }                       la quantità da pagare
//   prezzo     { prezzo }                         il prezzo da pagare
//   posizione  { posizione?, scala?, piano?, unita? }
//   codifica   { fase?, attivita?, lavorazione? } lavorazione «LAV» + 5 cifre, o vuota
//   aggiungi   { voce, um, quantita, prezzo, … }  sulla chiave del CONTEGGIO: una riga nuova
//   dividi     { parti: [{ quantita, posizione?, scala?, piano?, unita? }] } da 2 a 20 parti
//   togli      {}                                 fuori da questo SAL
//   ripristina {}                                 annulla le correzioni di prima della riga
// La riga corretta si ricava applicando gli eventi in ordine di tempo (applicaCorrezioni): la
// stessa regola la userà il giro dei SAL per scrivere il SAL, così app e SAL dicono lo stesso.
//
// Dove stanno: nel database (schema `sal`, funzioni/strumenti/SalDatabase.sql), mai su una lista
// nuova di SharePoint. L'accesso passa SOLO da src/dati-sql.js. L'impostazione SAL_CORREZIONI
// accende l'archivio («database»); assente o altro = spento, e il modulo resta quello di oggi.
// In esercizio si accende solo dopo la misura della rete privata e la decisione di Francesco.
import { casoErroreDatabaseDecisioni } from './liste-decisioni.js';

export const TIPI_CORREZIONE = ['quantita', 'prezzo', 'posizione', 'codifica', 'aggiungi', 'dividi', 'togli', 'ripristina'];
// Il SEGNALE «bozza» (19/12/2026, «Tutto dal generatore»): scritto da «Prepara la bozza» su un conteggio
// pronto e senza correzioni, per dire al generatore del SAL di partire. Sta nella stessa tabella ma NON è
// una correzione: non si applica alle righe, non compare fra le correzioni e non rende «corretto» un
// conteggio. Non è fra TIPI_CORREZIONE perché `correggi` non deve accettarlo dall'app: lo scrive solo
// l'azione bozza. ChiaveRiga = ChiaveConteggio, Valori = '{}'.
export const TIPO_BOZZA = 'bozza';
export const TIPI_DATABASE = [...TIPI_CORREZIONE, TIPO_BOZZA];
export const COLONNE_CORREZIONI = ['ID', 'IdEvento', 'ChiaveConteggio', 'ChiaveRiga', 'Tipo', 'Valori', 'Nota', 'IdPersona', 'Persona', 'Dispositivo', 'Quando'];
const LETTE = ['IdEvento', 'ChiaveConteggio', 'ChiaveRiga', 'Tipo', 'Valori', 'Nota', 'IdPersona', 'Persona', 'Quando'];
export const TABELLA_CORREZIONI = 'sal.Correzioni';
export const IMPOSTAZIONE_CORREZIONI = 'SAL_CORREZIONI';
export const archivioCorrezioniDa = v => (String(v || '').trim().toLowerCase() === 'database' ? 'database' : 'spento');
export const VALORI_MAX = 4000;
export const PARTI_MAX = 20;
const QUANTITA_MAX = 1e7;
const PREZZO_MAX = 1e7;
const CODICE_LAV = /^LAV\d{5}$/;
const RILETTURA_CAMPI_MS = 10 * 60 * 1000;
// Quanti conteggi in una lettura sola (elenco).
export const CONTEGGI_PER_LETTURA = 40;

// Le chiavi delle righe che le correzioni toccano: quelle del giro («…|n»), le parti di una
// riga divisa («…|n/p»), le righe aggiunte («…|A» + 8 cifre esadecimali dell'evento) e le loro parti.
export const CHIAVE_RIGA_CORRETTA = /^([^/\\|]+\/[^/\\|]+\|[^|]+)\|((?:[1-9][0-9]{0,4}|A[0-9a-f]{8})(?:\/[1-9][0-9]?)?)$/;
export const conteggioDiChiave = k => (CHIAVE_RIGA_CORRETTA.exec(String(k)) || [])[1] || '';
export const chiaveAggiunta = (chiaveConteggio, idEvento) => `${chiaveConteggio}|A${String(idEvento).slice(0, 8)}`;

// --- valori ---------------------------------------------------------------------------
const testoValido = s => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/.test(s);
const numeroValido = (v, max, decimali) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max
  && Math.abs(Math.round(v * 10 ** decimali) - v * 10 ** decimali) < 1e-6;
function testoFacoltativo(v, max) {
  if (v === undefined || v === null) return { ok: true, valore: undefined };
  if (typeof v !== 'string') return { ok: false };
  const t = v.trim();
  return t.length <= max && testoValido(t) ? { ok: true, valore: t } : { ok: false };
}
const CAMPI_POSIZIONE = { posizione: 255, scala: 40, piano: 40, unita: 40 };
const CAMPI_CODIFICA = { fase: 120, attivita: 120, lavorazione: 120 };
function prendiTesti(sorgente, campi, fuori) {
  for (const [k, max] of Object.entries(campi)) {
    const t = testoFacoltativo(sorgente[k], max);
    if (!t.ok) return false;
    if (t.valore !== undefined) fuori[k] = t.valore;
  }
  return true;
}
const quantitaValida = v => numeroValido(v, QUANTITA_MAX, 3);
const prezzoValido = v => numeroValido(v, PREZZO_MAX, 4);

// I valori puliti di una correzione, o null se non vanno.
export function valoriCorrezione(tipo, v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const f = {};
  switch (tipo) {
    case 'quantita': return quantitaValida(v.quantita) ? { quantita: v.quantita } : null;
    case 'prezzo': return prezzoValido(v.prezzo) ? { prezzo: v.prezzo } : null;
    case 'posizione': return prendiTesti(v, CAMPI_POSIZIONE, f) && Object.keys(f).length > 0 ? f : null;
    case 'codifica':
      if (!prendiTesti(v, CAMPI_CODIFICA, f) || Object.keys(f).length === 0) return null;
      return f.lavorazione && !CODICE_LAV.test(f.lavorazione) ? null : f;
    case 'aggiungi': {
      const voce = testoFacoltativo(v.voce, 2000);
      const um = testoFacoltativo(v.um, 20);
      if (!voce.ok || !voce.valore || !um.ok || !um.valore || !quantitaValida(v.quantita) || !prezzoValido(v.prezzo)) return null;
      Object.assign(f, { voce: voce.valore, um: um.valore, quantita: v.quantita, prezzo: v.prezzo });
      if (!prendiTesti(v, { ...CAMPI_POSIZIONE, ...CAMPI_CODIFICA }, f)) return null;
      return f.lavorazione && !CODICE_LAV.test(f.lavorazione) ? null : f;
    }
    case 'dividi': {
      if (!Array.isArray(v.parti) || v.parti.length < 2 || v.parti.length > PARTI_MAX) return null;
      const parti = [];
      for (const p of v.parti) {
        if (!p || typeof p !== 'object' || !quantitaValida(p.quantita)) return null;
        const q = { quantita: p.quantita };
        if (!prendiTesti(p, CAMPI_POSIZIONE, q)) return null;
        parti.push(q);
      }
      return { parti };
    }
    case 'togli':
    case 'ripristina':
      return Object.keys(v).length === 0 ? {} : null;
    default: return null;
  }
}

// Una riga di sal.Correzioni come la usa l'app.
export function vistaCorrezione(r) {
  let valori = {};
  try { valori = JSON.parse(r.Valori); } catch { valori = {}; }
  const q = r.Quando instanceof Date ? r.Quando.toISOString() : String(r.Quando || '');
  return {
    idEvento: String(r.IdEvento || ''), chiaveConteggio: String(r.ChiaveConteggio || ''), chiaveRiga: String(r.ChiaveRiga || ''),
    tipo: TIPI_DATABASE.includes(r.Tipo) ? r.Tipo : '', valori, nota: String(r.Nota || ''), idPersona: String(r.IdPersona || ''),
    persona: String(r.Persona || ''), quando: q,
  };
}

// --- applicare -------------------------------------------------------------------------
const tempo = q => { const t = Date.parse(q); return Number.isFinite(t) ? t : 0; };
const tondo = v => Math.round(v * 100) / 100;
const finito = v => typeof v === 'number' && Number.isFinite(v);
const PAGA_NIENTE = ['Non va bene', 'Rimandata'];

// Lo stato di partenza di una riga del giro con la sua ultima validazione (la regola di oggi,
// importoPagato di src/sal.js): «Non va bene» e «Rimandata» non si pagano; «Va bene» paga il
// dichiarato o il riferimento; una riga non decisa quello che propone il giro.
function partenza(r, ultima) {
  const pagamento = ultima && ultima.esito === 'Va bene' ? ultima.pagamento : '';
  const prezzo = pagamento === 'Riferimento' ? (r.prezzoRiferimento ?? r.prezzoDichiarato)
    : pagamento === 'Dichiarato' ? (r.prezzoDichiarato ?? r.prezzoRiferimento) : (r.prezzoRiferimento ?? r.prezzoDichiarato);
  const dich = finito(r.importoDichiarato) ? r.importoDichiarato : null;
  const ric = finito(r.importoRicalcolato) ? r.importoRicalcolato : null;
  const importo = pagamento === 'Riferimento' ? ric ?? dich : pagamento === 'Dichiarato' ? dich ?? ric : ric ?? dich;
  return {
    quantita: r.quantitaDichiarata, prezzo: prezzo ?? null, importoGiro: importo ?? 0,
    posizione: r.posizione || '', scala: r.scala || '', piano: r.piano || '', unita: r.unita || '',
    fase: r.fase || '', attivita: r.attivita || '', lavorazione: r.lavorazione || '',
    tolta: Boolean(ultima && PAGA_NIENTE.includes(ultima.esito)), nonPagata: Boolean(ultima && PAGA_NIENTE.includes(ultima.esito)),
    quandoValidazione: ultima ? tempo(ultima.quando) : 0, ultimaPaga: 0,
    cambiata: false, divisa: false, correzioni: [],
  };
}

function importoDi(s) {
  if (s.tolta || s.divisa) return 0;
  if (!s.cambiata) return tondo(s.importoGiro || 0);
  return finito(s.quantita) && finito(s.prezzo) ? tondo(s.quantita * s.prezzo) : 0;
}
function daPagare(s, corretta) {
  return {
    quantita: s.quantita ?? null, prezzo: s.prezzo ?? null, importo: importoDi(s), posizione: s.posizione, scala: s.scala, piano: s.piano,
    unita: s.unita, fase: s.fase, attivita: s.attivita, lavorazione: s.lavorazione, tolta: s.tolta, divisa: s.divisa, corretta,
    correzioni: s.correzioni,
  };
}

// Applica una correzione allo stato di una riga. Ritorna le parti nuove, per «dividi».
function applica(s, c, base) {
  const v = c.valori || {};
  const segno = { tipo: c.tipo, valori: v, nota: c.nota, persona: c.persona, quando: c.quando };
  switch (c.tipo) {
    case 'quantita': s.quantita = v.quantita; s.cambiata = true; s.tolta = false; s.ultimaPaga = tempo(c.quando); break;
    case 'prezzo': s.prezzo = v.prezzo; s.cambiata = true; s.tolta = false; s.ultimaPaga = tempo(c.quando); break;
    case 'posizione': for (const k of Object.keys(CAMPI_POSIZIONE)) if (v[k] !== undefined) s[k] = v[k]; break;
    case 'codifica': for (const k of Object.keys(CAMPI_CODIFICA)) if (v[k] !== undefined) s[k] = v[k]; break;
    case 'togli': s.tolta = true; break;
    case 'dividi': s.divisa = true; break;
    case 'ripristina': Object.assign(s, base(), { correzioni: [], ultimaPaga: 0 }); return;
    default: return;
  }
  s.correzioni.push(segno);
}

// Le righe del giro (vistaRiga di src/sal.js), con la loro ultima validazione (Map chiave →
// evento) e le correzioni del conteggio: ogni riga riceve `daPagare`; le aggiunte e le parti di
// una divisione arrivano come righe in più, dopo la riga da cui nascono.
export function applicaCorrezioni(righe, ultime, correzioni) {
  // In ordine di tempo; a parità, l'ordine di scrittura (ID del database: arrivano già così).
  const ordinate = [...correzioni].filter(c => c.tipo && c.tipo !== TIPO_BOZZA).sort((a, b) => tempo(a.quando) - tempo(b.quando));
  const stati = new Map();
  const ordine = [];
  const righeDi = new Map();
  for (const r of righe) {
    const ultima = ultime.get(r.chiave);
    const base = () => partenza(r, ultima);
    stati.set(r.chiave, { s: base(), base, r, quando: ultima ? tempo(ultima.quando) : 0 });
    ordine.push(r.chiave);
    righeDi.set(r.chiave, r);
  }
  const nuova = (chiave, r, s, dopo) => {
    const iniziale = { ...s, correzioni: [] };
    stati.set(chiave, { s, base: () => ({ ...iniziale, correzioni: [] }), r, derivata: true });
    const i = ordine.indexOf(dopo);
    let j = i + 1;
    while (j < ordine.length && ordine[j].startsWith(`${dopo}/`)) j += 1;
    ordine.splice(j, 0, chiave);
  };
  for (const c of ordinate) {
    if (c.tipo === 'aggiungi') {
      const chiave = chiaveAggiunta(c.chiaveConteggio, c.idEvento);
      if (stati.has(chiave)) continue;
      const v = c.valori || {};
      const r = {
        chiave, n: 0, aggiunta: true, voceFornitore: v.voce || '', voceDizionario: '', um: v.um || '', quantitaDichiarata: null, prezzoDichiarato: null,
        prezzoRiferimento: null, importoDichiarato: null, importoRicalcolato: null, esito: '', motivoEsito: '', sospesa: false,
        posizione: v.posizione || '', scala: v.scala || '', piano: v.piano || '', unita: v.unita || '', fase: v.fase || '', attivita: v.attivita || '', lavorazione: v.lavorazione || '',
      };
      const s = { ...partenza(r, null), quantita: v.quantita, prezzo: v.prezzo, cambiata: true };
      s.correzioni = [{ tipo: 'aggiungi', valori: v, nota: c.nota, persona: c.persona, quando: c.quando }];
      const iniziale = { ...s, correzioni: [] };
      stati.set(chiave, { s, base: () => ({ ...iniziale, correzioni: [] }), r, derivata: true });
      ordine.push(chiave);
      continue;
    }
    const x = stati.get(c.chiaveRiga);
    if (!x) continue;
    // Una validazione più recente della correzione resta valida solo se la correzione è vecchia:
    // qui le correzioni arrivano in ordine e la validazione è già nella partenza; una correzione
    // di quantità o prezzo più recente di un «Non va bene» rimette la riga fra le pagate.
    applica(x.s, c, x.base);
    if (c.tipo === 'dividi') {
      (c.valori.parti || []).forEach((p, i) => {
        const chiave = `${c.chiaveRiga}/${i + 1}`;
        const s = {
          ...x.s, divisa: false, tolta: false, cambiata: true, quantita: p.quantita, correzioni: [{ tipo: 'dividi', valori: p, nota: c.nota, persona: c.persona, quando: c.quando }],
        };
        for (const k of Object.keys(CAMPI_POSIZIONE)) if (p[k] !== undefined) s[k] = p[k];
        nuova(chiave, { ...x.r, chiave, parte: i + 1, divisaDa: c.chiaveRiga }, s, c.chiaveRiga);
      });
    }
    if (c.tipo === 'ripristina') {
      // Le parti di una divisione annullata spariscono con lei.
      for (const k of [...ordine]) if (k.startsWith(`${c.chiaveRiga}/`)) { ordine.splice(ordine.indexOf(k), 1); stati.delete(k); }
    }
  }
  return ordine.map(k => {
    const { s, r } = stati.get(k);
    // «Non va bene» o «Rimandata» più recente dell'ultima correzione di quantità o prezzo: vince lei.
    if (s.nonPagata && s.quandoValidazione > s.ultimaPaga) s.tolta = true;
    return { ...r, daPagare: daPagare(s, s.correzioni.length > 0) };
  });
}
// UN SOLO CALCOLO di quante righe di un conteggio sono decise, per tutte le viste del SAL (0.71.2,
// guasto n. 48 della terza prova: la scheda diceva «Decise 6 di 6», l'elenco «1 da verificare» e lo
// storico «4 di 6 validate» per lo stesso SAL). Una riga è decisa se ha l'ultima validazione fra
// `esitiDecisi`, oppure se è stata corretta, tolta, aggiunta o è parte di una divisione: la stessa
// regola di `rigaFatta` della scheda (modules/sal/correzioni.js). `righe`: quelle che la tabella
// mostra e che non sono sospese (con le correzioni: applicaCorrezioni, senza le divise); senza
// correzioni sono le righe del giro e il risultato è quello di sempre.
export function contaRighe(righe, ultime, esitiDecisi) {
  const corretta = r => Boolean(r.aggiunta || r.divisaDa || (r.daPagare && (r.daPagare.corretta || r.daPagare.tolta)));
  const decisa = r => esitiDecisi.includes((ultime.get(r.chiave) || {}).esito);
  const nonDecise = righe.filter(r => !(decisa(r) || corretta(r)));
  return {
    totale: righe.length,
    // Con almeno una validazione (anche «Da rivedere»), o corretta: come «validate» di sempre.
    validate: righe.filter(r => ultime.has(r.chiave) || corretta(r)).length,
    nonDecise: nonDecise.length,
    daVerificareRighe: nonDecise.filter(r => r.esito !== 'Verde').length,
    // Gialle o rosse mai toccate: né validate né corrette.
    daDecidere: righe.filter(r => (r.esito === 'Giallo' || r.esito === 'Rosso') && !ultime.get(r.chiave) && !corretta(r)).length,
    // Le righe gialle o rosse da raccogliere per «Serve una tua verifica».
    daDecidereRighe: righe.filter(r => (r.esito === 'Giallo' || r.esito === 'Rosso') && !ultime.get(r.chiave) && !corretta(r)),
  };
}
export const totaleDaPagare = righe => tondo(righe.reduce((t, r) => t + (r.sospesa ? 0 : r.daPagare.importo), 0));

// --- archivio sul database -------------------------------------------------------------
export function creaDatabaseCorrezioni({ interroga, ora = () => Date.now() }) {
  let campiLetti = null;
  async function esegui(testo, parametri, { scrittura = false } = {}) {
    try {
      return (await interroga(testo, parametri)) || { righe: [] };
    } catch (e) {
      if (e && typeof e === 'object') {
        e.casoDatabase = casoErroreDatabaseDecisioni(e, { scrittura });
        e.lista = 'correzioni';
        if (scrittura) e.scrittura = true;
      }
      throw e;
    }
  }
  const leggi = async (testo, parametri) => (await esegui(testo, parametri)).righe || [];
  async function controllaCampi() {
    if (!campiLetti || ora() - campiLetti.quando > RILETTURA_CAMPI_MS) {
      const righe = await leggi('SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @schema AND TABLE_NAME = @tabella', { schema: 'sal', tabella: 'Correzioni' });
      campiLetti = { quando: ora(), presenti: new Set(righe.map(x => x.COLUMN_NAME)) };
    }
    const mancanti = COLONNE_CORREZIONI.filter(x => !campiLetti.presenti.has(x));
    if (mancanti.length > 0) {
      campiLetti = null;
      throw Object.assign(new Error(`colonne mancanti in ${TABELLA_CORREZIONI}: ${mancanti.join(', ')}`), { campiMancanti: mancanti, lista: 'correzioni', casoDatabase: 'campi_mancanti' });
    }
  }
  return {
    modalita: 'database',
    // Le correzioni dei conteggi. Il segnale `bozza` non è una correzione: resta fuori, salvo con
    // `conSegnali` (solo l'azione bozza, che deve sapere se il conteggio ha già qualunque evento).
    async perConteggi(chiavi, { conSegnali = false } = {}) {
      const elenco = [...new Set(chiavi)].slice(0, CONTEGGI_PER_LETTURA);
      if (elenco.length === 0) return [];
      await controllaCampi();
      const parametri = Object.fromEntries(elenco.map((k, i) => [`c${i}`, k]));
      const condizione = elenco.length === 1 ? 'ChiaveConteggio = @ChiaveConteggio' : `ChiaveConteggio IN (${elenco.map((_, i) => `@c${i}`).join(', ')})`;
      const righe = await leggi(`SELECT ${LETTE.join(', ')} FROM ${TABELLA_CORREZIONI} WHERE ${condizione} ORDER BY ID`, elenco.length === 1 ? { ChiaveConteggio: elenco[0] } : parametri);
      return righe.map(vistaCorrezione).filter(x => conSegnali || x.tipo !== TIPO_BOZZA);
    },
    async perEvento(idEvento) {
      await controllaCampi();
      const righe = await leggi(`SELECT ${LETTE.join(', ')} FROM ${TABELLA_CORREZIONI} WHERE IdEvento = @IdEvento ORDER BY ID`, { IdEvento: idEvento });
      return righe.length ? vistaCorrezione(righe[0]) : null;
    },
    async scrivi(ev) {
      await controllaCampi();
      const parametri = {
        IdEvento: ev.idEvento, ChiaveConteggio: ev.chiaveConteggio, ChiaveRiga: ev.chiaveRiga, Tipo: ev.tipo, Valori: JSON.stringify(ev.valori),
        Nota: ev.nota || null, IdPersona: ev.idPersona, Persona: ev.persona, Dispositivo: ev.dispositivo || null,
      };
      const testo = `EXEC sal.ScriviCorrezione ${Object.keys(parametri).map(k => `@${k} = @${k}`).join(', ')}`;
      const r = await esegui(testo, parametri, { scrittura: true });
      return r.righe && r.righe[0] ? vistaCorrezione(r.righe[0]) : null;
    },
  };
}

// L'archivio dall'impostazione SAL_CORREZIONI: il database, o null (spento).
export function creaArchivioCorrezioni({ archivio, database }) {
  return archivioCorrezioniDa(archivio) === 'database' ? database() : null;
}

// Il codice e lo stato HTTP di un guasto dell'archivio.
export function rispostaGuastoCorrezioni(e) {
  const caso = (e && e.casoDatabase) || 'dato_non_disponibile';
  return { stato: caso === 'dato_non_disponibile' ? 503 : 502, esito: caso, ...(caso === 'lettura_negata' || caso === 'scrittura_negata' || caso === 'campi_mancanti' ? { lista: 'correzioni' } : {}) };
}
