// La funzione del giro di codifica e autorizzazione delle fatture (dalla 0.71.0).
//
//   POST /api/giro-fatture   { token, azione, impronta, istante, nonce, parametri, firma }
//
// Decisioni di Francesco del 17/12/2026 alle 22:1x (riquadro della chat del Responsabile App):
//   - la decisione nasce nell'app e la registra il giro delle Fatture nei CSV su L:
//     («App, il giro la registra»): qui si scrive un evento in fatture.DecisioniApp, che
//     resta «in registrazione» finché il giro non lo segna Registrata (o Rifiutata, col motivo);
//   - autorizza solo lui, con un clic («Solo tu, un clic»): livello Supervisiona del modulo
//     «giro-fatture», che nel gestionale ha solo lui; Lavora codifica e basta;
//   - alla chiusura del giro una notifica a chi ha «Da pagare» (la mail la manda il giro dal PC
//     24/7, dalla casella dell'assistente, come per i SAL);
//   - Roberta vede solo «Da pagare» (modulo «da-pagare», livello Vede), nessuna spunta sua.
// L'ordine delle fatture è quello di arrivo nella cartella «Scaricati» del server (ArrivoIl, a
// parità il nome del file): lo dà il database, qui non si riordina.
//
// Tre serrature, come Decisioni e SAL: chiave della funzione (`?code=`), codice d'accesso nel
// corpo (TOKEN_SEGNALAZIONI), firma del dispositivo (`llitalia-1`).
//
// Azioni (parametri):
//   conta      {}                                   numeri per la barra e la Home
//   giro       { idGiro? }                          il giro (aperto, o l'ultimo): fatture, richieste
//   scheda     { chiave, idGiro? }                  una fattura: righe con proposta e codifica, storia
//   scelte     {}                                   fasi, attività, lavorazioni (schema codifica), commesse (fatture.VistaCommesse)
//   decidi     { idEvento, chiave, codifica?, decisione?, motivo?, nota? }
//   blocco     { idEvento, chiavi }                 conferma in blocco delle proposte e autorizza
//   richiedi   { idRichiesta, tipo }                GiroStraordinario o ChiudiGiro
//   da-pagare  {}                                   le autorizzate registrate non pagate
//   copia      { chiave }                           il PDF, in binario, senza conservarlo
import crypto from 'node:crypto';
import { tokenValido } from './regole.js';
import { firmaDi } from './identita.js';
import { almeno } from './livelli.js';
import { causaErroreDecisioni } from './liste-decisioni.js';
import { STATO_COPIA } from './copia-fattura.js';
import { DISPOSITIVO_MAX } from './archivio-giro-fatture.js';

export const AZIONI_GIRO_FATTURE = ['conta', 'giro', 'scheda', 'scelte', 'decidi', 'blocco', 'richiedi', 'da-pagare', 'copia'];
export const MODULO_GIRO = 'giro-fatture';
export const MODULO_PAGARE = 'da-pagare';
export const DECISIONI = ['Autorizzata', 'NonAutorizzata', 'Rinviata'];
export const TIPI_RICHIESTA = ['GiroStraordinario', 'ChiudiGiro'];
export const BLOCCHI = ['AAutomatica', 'APreautorizzata', 'ProposteUnivoche', 'SenzaProposta', 'Eccezioni', 'SenzaFamiglia', 'PreautorizzateBCD'];
// I blocchi che Francesco oggi conferma in blocco (runbook delle Fatture, §1 e §2).
export const BLOCCHI_IN_BLOCCO = ['APreautorizzata', 'ProposteUnivoche', 'PreautorizzateBCD'];
export const MOTIVO_MAX = 200;
export const NOTA_MAX = 500;
export const BLOCCO_MAX = 60;
export const SCELTE_VALIDE_MS = 10 * 60 * 1000;
export const ID_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const COMMESSA = /^[A-Z0-9][A-Z0-9.]{1,9}$/;
export const LAVORAZIONE = /^LAV\d{5}$/;
export const CHIAVE = /^[A-Z]{2}[A-Za-z0-9]{2,28}\|TD[0-9A-Z]{2}\|\d{4}\|[^\u0000-\u001f<>]{1,60}$/;
// Testi della notifica a chi ha «Da pagare» quando Francesco chiude il giro.
export const NOTIFICA_CHIUSURA = { titolo: 'Fatture: giro chiuso', testo: 'Le autorizzate arrivano in «Da pagare» appena il giro le registra.', url: '#/da-pagare' };

// Dalla 0.71.0 le scritture passano dalle procedure delle Fatture, che controllano di nuovo e si
// fermano con un THROW 52xxx. Quelli che dicono una cosa che l'app sa già dire (la scelta è
// arrivata mentre il giro si chiudeva, o il dato è cambiato fra la lettura e la scrittura)
// tornano col loro esito; gli altri 52xxx sono «scrittura_rifiutata».
// I rifiuti che riguardano la fase (52008, 52009, 52010) sono `fase_non_valida`, quello sulla terna
// (52007) `codifica_non_valida`: l'app dice il campo (Designer, 18/12/2026 16:17).
export const RIFIUTI_PROCEDURE = {
  52003: { stato: 409, esito: 'giro_chiuso' },         // ScriviDecisione: giro che non c'è o già chiuso
  52012: { stato: 409, esito: 'giro_chiuso' },         // ScriviRichiesta: giro da chiudere già chiuso
  52004: { stato: 404, esito: 'fattura_non_trovata' }, // la fattura non è nella coda del giro
  52005: { stato: 400, esito: 'riga_non_valida' },     // la fattura non ha quella riga
  52006: { stato: 400, esito: 'commessa_non_trovata' },// commessa non nell'elenco, o un altro nome
  52007: { stato: 400, esito: 'codifica_non_valida' }, // fase, attività e lavorazione non in uso nel master
  52008: { stato: 400, esito: 'fase_non_valida' },     // UFF: fase di ambito generale, senza attività (18/12/2026)
  52009: { stato: 400, esito: 'fase_non_valida' },     // Acquisto terreno, Extra, Marketing: sola fase (18/12/2026 13:11)
  52010: { stato: 400, esito: 'fase_non_valida' },     // fase generale (gen, tec, cespiti) su un cantiere (18/12/2026 16:1x)
};

const risposta = (stato, corpo) => ({ stato, corpo });
const testoValido = s => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/.test(s);
const testo = (v, max = 400) => String(v === null || v === undefined ? '' : v).trim().slice(0, max);

// L'id di ogni riga scritta nasce dall'id dell'azione (dato dall'app): la stessa azione
// ripetuta (rete che cade, «Riprova») non scrive due volte.
export function idDerivato(idAzione, ...parti) {
  const h = crypto.createHash('sha256').update([idAzione, ...parti].join('|')).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${(8 + (parseInt(h[16], 16) & 3)).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// Le spese generali (Francesco, 18/12/2026 12:5x: «Sempre sui cantieri, UFF esclusa»): su UFF la
// codifica è commessa e fase, senza attività né lavorazione (skill, codifica-costi.md); su ogni
// commessa di cantiere fase, attività e lavorazione sono obbligatorie. Stessa regola in
// modules/giro-fatture/index.js (l'app) e nelle procedure delle Fatture.
// Le fasi di UFF sono quelle di ambito «generale» del master (oggi gen, tec, cespiti), lette da
// codifica.Fasi (`scelte().fasiGenerali`), non scritte qui; sui cantieri non si scelgono
// (Francesco, 23/11/2026, «fase cespiti in UFF»; ritorno delle Fatture del 18/12/2026 15:18).
export const SPESE_GENERALI = 'UFF';
const speseGenerali = c => c.commessa === SPESE_GENERALI;
// Le fasi di cantiere senza attività (Francesco, 18/12/2026 13:11, alle Fatture: «Solo la fase
// (Consigliato)»): Acquisto terreno, Extra e Marketing, su qualunque commessa di cantiere, hanno
// la sola fase, senza attività né lavorazione, come UFF (skill, codifica-costi.md, punto Attività;
// nel master non hanno attività). Stessa regola nell'app e nelle procedure delle Fatture.
export const FASI_SENZA_ATTIVITA = Object.freeze(['Acquisto terreno', 'Extra', 'Marketing']);
const soloFase = c => speseGenerali(c) || FASI_SENZA_ATTIVITA.includes(c.fase);

const proposta = r => ({ commessa: r.Commessa || '', fase: r.Fase || '', attivita: r.Attivita || '', lavorazione: (r.Lavorazione || '').trim() });
const completa = c => Boolean(c && c.commessa && c.fase && (soloFase(c) || (c.attivita && c.lavorazione)));
// Una codifica buona per le scelte del master (`sc`: chiavi fase|attività|lavorazione, fasi in uso
// e fasi di ambito generale).
export function codificaBuona(c, sc) {
  if (!completa(c) || !COMMESSA.test(c.commessa)) return false;
  const generali = sc.generali || new Set();
  if (speseGenerali(c)) return generali.has(c.fase) && sc.fasi.has(c.fase) && !c.attivita && !c.lavorazione;
  if (generali.has(c.fase)) return false;
  if (FASI_SENZA_ATTIVITA.includes(c.fase)) return sc.fasi.has(c.fase) && !c.attivita && !c.lavorazione;
  return LAVORAZIONE.test(c.lavorazione) && sc.chiavi.has(`${c.fase}|${c.attivita}|${c.lavorazione}`);
}
// Il rifiuto di una codifica non buona, con lo stesso criterio delle procedure: sulla fase (UFF,
// fase generale su un cantiere, fasi con la sola fase: come 52008, 52010, 52009) o sulla terna (52007).
const esitoCodifica = (c, sc) => (c.fase && (speseGenerali(c) || (sc.generali || new Set()).has(c.fase) || FASI_SENZA_ATTIVITA.includes(c.fase))
  ? 'fase_non_valida' : 'codifica_non_valida');
const uguali = (a, b) => completa(a) && completa(b) && a.commessa === b.commessa && a.fase === b.fase && a.attivita === b.attivita && a.lavorazione === b.lavorazione;
const codificaDi = e => ({ commessa: e.Commessa || '', fase: e.Fase || '', attivita: e.Attivita || '', lavorazione: (e.Lavorazione || '').trim() });

// Gli eventi che contano per le fatture del giro: quelli del giro e, prima, l'ULTIMA autorizzazione
// registrata in un giro di prima per ciascuna fattura (archivio.quadro, insieme «precedente»). Una
// fattura autorizzata o non autorizzata e registrata non torna «da fare» nel giro dopo; rinviata sì
// (il giro dopo la ripropone). Responsabile App, 21/12/2026 ~17:25 (B2, punto 4): «come
// VistaDaPagare», nessuna rotta, colonna o vista nuova, nessuna scrittura.
export function eventiDelGiro(q) {
  const ultima = new Map();
  for (const e of q.precedenti || []) ultima.set(e.Chiave, e);
  const prima = [...ultima.values()].filter(e => e.Decisione !== 'Rinviata').map(e => ({ ...e, DaGiroPrima: true }));
  return [...prima, ...(q.decisioni || [])];
}

// Lo stato di una fattura nel giro, dagli eventi dell'app (in ordine di tempo).
//   decisione      l'ultima autorizzazione valida (non rifiutata dal giro), o null
//   codifica       per riga (0 = tutta) l'ultima codifica valida
//   registrazione  'in-registrazione' se un evento aspetta il giro; 'rifiutata' se l'ultimo
//                  è stato rifiutato; 'registrata' se tutti sono registrati; null senza eventi
export function statoFattura(f, eventi, righe = 0) {
  const miei = eventi.filter(e => e.Chiave === f.Chiave);
  const validi = miei.filter(e => e.Recepimento !== 'Rifiutata');
  const aut = validi.filter(e => e.Tipo === 'Autorizzazione').pop() || null;
  const codifica = {};
  for (const e of validi) {
    if (e.Tipo !== 'Codifica') continue;
    // Una codifica di tutta la fattura prende il posto di quelle per riga; una per riga vale
    // per la sua riga, e le altre restano con quella di tutta la fattura (vale l'ultima).
    if (e.NumeroLinea === 0) for (const k of Object.keys(codifica)) delete codifica[k];
    codifica[e.NumeroLinea] = codificaDi(e);
  }
  const coperte = codifica[0] ? righe : Object.keys(codifica).length;
  const ultimo = miei[miei.length - 1] || null;
  let registrazione = null;
  if (miei.some(e => e.Recepimento === 'Nuova')) registrazione = 'in-registrazione';
  else if (ultimo && ultimo.Recepimento === 'Rifiutata') registrazione = 'rifiutata';
  else if (ultimo) registrazione = 'registrata';
  const automatica = !aut && f.Blocco === 'AAutomatica';
  return {
    decisione: aut ? aut.Decisione : (automatica ? 'AutorizzataAutomatica' : null),
    motivo: aut ? testo(aut.Motivo, MOTIVO_MAX) : '',
    nota: aut ? testo(aut.Nota, NOTA_MAX) : '',
    decisaDa: aut ? testo(aut.Persona, 120) : '',
    decisaIl: aut ? aut.Quando : '',
    codifica,
    codificata: righe > 0 && coperte >= righe,
    registrazione,
    motivoRifiuto: ultimo && ultimo.Recepimento === 'Rifiutata' ? testo(ultimo.MotivoRifiuto, 400) : '',
    daFare: !aut && !automatica,
  };
}

export function vistaFattura(f, eventi, righe) {
  const s = statoFattura(f, eventi, righe);
  return {
    chiave: f.Chiave,
    societa: f.Societa,
    fornitore: f.Fornitore,
    partitaIva: f.PartitaIva,
    numero: f.Numero,
    data: f.DataFattura,
    imponibile: f.Imponibile,
    totale: f.Totale,
    scadenza: f.Scadenza,
    arrivoIl: f.ArrivoIl,
    fonteArrivo: f.FonteArrivo,
    famiglia: f.Famiglia || '',
    blocco: f.Blocco,
    motivoBlocco: testo(f.MotivoBlocco, 400),
    daGuardare: testo(f.DaGuardare, 400),
    protocollo: f.Protocollo || '',
    statoPagamento: f.StatoPagamento || '',
    registrataMatrix: Boolean(f.RegistrataMatrix),
    copia: Boolean(f.CopiaLeggibile),
    righe,
    decisione: s.decisione,
    motivo: s.motivo,
    nota: s.nota,
    decisaDa: s.decisaDa,
    decisaIl: s.decisaIl,
    codificata: s.codificata,
    registrazione: s.registrazione,
    motivoRifiuto: s.motivoRifiuto,
    daFare: s.daFare,
  };
}

const vistaGiro = g => (g ? {
  id: g.IdGiro, codice: g.CodiceGiro || '', tipo: g.Tipo, apertoIl: g.ApertoIl, aggiornatoIl: g.AggiornatoIl, chiusoIl: g.ChiusoIl, aperto: !g.ChiusoIl, esitoChiusura: testo(g.EsitoChiusura, 400),
} : null);
const vistaRichiesta = r => ({
  id: r.IdRichiesta, tipo: r.Tipo, idGiro: r.IdGiro, persona: testo(r.Persona, 120), quando: r.Quando, stato: r.Stato, esito: testo(r.Esito, 400), aggiornataIl: r.AggiornataIl,
});
const vistaEvento = e => ({
  quando: e.Quando, persona: testo(e.Persona, 120), tipo: e.Tipo, numeroLinea: e.NumeroLinea, decisione: e.Decisione || '', motivo: testo(e.Motivo, MOTIVO_MAX),
  nota: testo(e.Nota, NOTA_MAX), commessa: e.Commessa || '', fase: e.Fase || '', attivita: e.Attivita || '', lavorazione: (e.Lavorazione || '').trim(),
  origine: e.Origine || '', recepimento: e.Recepimento, motivoRifiuto: testo(e.MotivoRifiuto, 400),
  giroPrima: Boolean(e.DaGiroPrima),
});

export function numeriDelGiro(fatture) {
  return {
    fatture: fatture.length,
    daFare: fatture.filter(f => f.daFare).length,
    autorizzate: fatture.filter(f => f.decisione === 'Autorizzata' || f.decisione === 'AutorizzataAutomatica').length,
    nonAutorizzate: fatture.filter(f => f.decisione === 'NonAutorizzata').length,
    rinviate: fatture.filter(f => f.decisione === 'Rinviata').length,
    inRegistrazione: fatture.filter(f => f.registrazione === 'in-registrazione').length,
    rifiutate: fatture.filter(f => f.registrazione === 'rifiutata').length,
  };
}

// Il riepilogo per società che si mostra prima di chiudere il giro.
export function riepilogoPerSocieta(fatture) {
  const per = new Map();
  for (const f of fatture) {
    if (!per.has(f.societa)) per.set(f.societa, { societa: f.societa, fatture: 0, autorizzate: 0, nonAutorizzate: 0, rinviate: 0, daFare: 0, daPagare: 0 });
    const s = per.get(f.societa);
    s.fatture += 1;
    if (f.decisione === 'Autorizzata' || f.decisione === 'AutorizzataAutomatica') { s.autorizzate += 1; s.daPagare = Math.round((s.daPagare + Number(f.totale || 0)) * 100) / 100; }
    else if (f.decisione === 'NonAutorizzata') s.nonAutorizzate += 1;
    else if (f.decisione === 'Rinviata') s.rinviate += 1;
    else s.daFare += 1;
  }
  return [...per.values()].sort((a, b) => a.societa.localeCompare(b.societa, 'it'));
}

export function creaGiroFatture({
  identita, archivio, copie = null, notifiche = null, token, ora = () => Date.now(),
}) {
  let sceltePronte = null;

  async function chi(d, log) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'corpo' }) };
    if (!tokenValido(token, d.token)) return { rifiuto: risposta(401, { esito: 'token_non_valido' }) };
    if (!AZIONI_GIRO_FATTURE.includes(d.azione)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'azione' }) };
    if (!identita) return { rifiuto: risposta(500, { esito: 'errore_identita' }) };
    const v = await identita.verifica(d, { log });
    if (v.rifiuto) return v;
    let c;
    try {
      c = await identita.contestoDi(v.riga);
    } catch (e) {
      log.registra('persone_lettura', e);
      return { rifiuto: risposta(500, { esito: 'errore_telefoni' }) };
    }
    if (c.persona && !c.persona.attiva) return { rifiuto: risposta(403, { esito: 'persona_non_attiva' }) };
    // Solo dispositivi registrati con una persona: ogni decisione si firma col nome.
    if (!c.registrato) return { rifiuto: risposta(403, { esito: 'dispositivo_non_registrato' }) };
    const livelli = c.livelli || {};
    const giro = almeno(livelli, MODULO_GIRO, 'lavora');
    const autorizza = almeno(livelli, MODULO_GIRO, 'supervisiona');
    const pagare = almeno(livelli, MODULO_PAGARE, 'vede');
    if (!giro && !pagare) return { rifiuto: risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO }) };
    await identita.ultimoUso(v.riga, log);
    return { contesto: { ...c, giro, autorizza, pagare } };
  }

  const guasto = (e, log, passo) => {
    log.registra(passo, e);
    const rifiuto = e && RIFIUTI_PROCEDURE[e.number];
    if (rifiuto) return risposta(rifiuto.stato, { esito: rifiuto.esito });
    const caso = causaErroreDecisioni(e);
    return risposta(caso === 'occupato' || caso === 'dato_non_disponibile' ? 503 : 502, { esito: caso === 'errore_lista' ? 'dato_non_disponibile' : caso });
  };

  async function leggiScelte() {
    if (!sceltePronte || ora() - sceltePronte.quando > SCELTE_VALIDE_MS) {
      const s = await archivio.scelte();
      const chiavi = new Set(s.lavorazioni.map(l => `${l.fase}|${l.attivita}|${l.codice}`));
      const commesse = new Set((s.commesse || []).map(x => String(x).toUpperCase()));
      const fasi = new Set(s.fasi || []);
      const generali = new Set(s.fasiGenerali || []);
      sceltePronte = { quando: ora(), scelte: s, chiavi, commesse, fasi, generali };
    }
    return sceltePronte;
  }

  async function conta(c, log) {
    const fuori = { esito: 'ok', giro: null, daPagare: null };
    try {
      if (c.giro) {
        const q = await archivio.quadro();
        const fatture = q.coda.map(f => vistaFattura(f, eventiDelGiro(q), q.righePerFattura[f.Chiave] || 0));
        fuori.giro = { aperto: Boolean(q.giro && !q.giro.ChiusoIl), id: q.giro ? q.giro.IdGiro : null, daFare: q.giro && !q.giro.ChiusoIl ? numeriDelGiro(fatture).daFare : 0 };
      }
      if (c.pagare) fuori.daPagare = (await archivio.daPagare()).righe.length;
    } catch (e) {
      if (causaErroreDecisioni(e) === 'tabella_non_trovata') {
        // Le tabelle che non ci sono ancora (prima che le crei Francesco): il modulo non si
        // vede e nessun errore a video, come per le Decisioni.
        log.registra('conta', e);
        return risposta(200, { esito: 'ok', giro: null, daPagare: null, tabelle: false });
      }
      return guasto(e, log, 'conta');
    }
    return risposta(200, fuori);
  }

  async function giro(c, p, log) {
    if (!c.giro) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO });
    let q;
    try {
      q = await archivio.quadro({ idGiro: Number.isSafeInteger(Number(p.idGiro)) && Number(p.idGiro) > 0 ? Number(p.idGiro) : null });
    } catch (e) {
      return guasto(e, log, 'giro');
    }
    const fatture = q.coda.map(f => vistaFattura(f, eventiDelGiro(q), q.righePerFattura[f.Chiave] || 0));
    log.accesso(`giro persona=${c.persona.id} giro=${q.giro ? q.giro.IdGiro : '-'} fatture=${fatture.length}`);
    return risposta(200, {
      esito: 'ok',
      giro: vistaGiro(q.giro),
      fatture,
      numeri: numeriDelGiro(fatture),
      perSocieta: riepilogoPerSocieta(fatture),
      richieste: q.richieste.map(vistaRichiesta),
      autorizza: c.autorizza,
      persona: { id: c.persona.id, firma: firmaDi(c.persona) },
    });
  }

  async function scheda(c, p, log) {
    if (!c.giro) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO });
    const chiave = testo(p.chiave, 200);
    if (!CHIAVE.test(chiave)) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    let q;
    try {
      q = await archivio.quadro({ idGiro: Number(p.idGiro) > 0 ? Number(p.idGiro) : null, conRighe: true, chiave });
    } catch (e) {
      return guasto(e, log, 'scheda');
    }
    const f = q.coda.find(x => x.Chiave === chiave);
    if (!f) return risposta(404, { esito: 'fattura_non_trovata' });
    const righe = q.righe.filter(r => r.Chiave === chiave);
    const s = statoFattura(f, eventiDelGiro(q), righe.length);
    return risposta(200, {
      esito: 'ok',
      giro: vistaGiro(q.giro),
      fattura: vistaFattura(f, eventiDelGiro(q), righe.length),
      righe: righe.map(r => ({
        numeroLinea: r.NumeroLinea,
        descrizione: testo(r.Descrizione, 1000),
        quantita: r.Quantita,
        um: r.UM || '',
        importo: r.Importo,
        proposta: { ...proposta(r), fonte: r.FonteProposta || '' },
        codifica: s.codifica[r.NumeroLinea] || s.codifica[0] || null,
        colore: r.Colore || '',
        motivo: testo(r.Motivo, 400),
      })),
      storia: eventiDelGiro(q).filter(e => e.Chiave === chiave).map(vistaEvento),
      autorizza: c.autorizza,
    });
  }

  async function scelte(c, log) {
    if (!c.giro) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO });
    try {
      const { scelte: s } = await leggiScelte();
      return risposta(200, { esito: 'ok', ...s });
    } catch (e) {
      return guasto(e, log, 'scelte');
    }
  }

  // Gli eventi di codifica di una fattura dalle righe codificate a video. Se tutte le righe
  // hanno la stessa codifica diventa una riga sola, NumeroLinea 0 (come Codifica2026.csv).
  function eventiCodifica(idAzione, f, righe, codifica, comune) {
    const perLinea = new Map(codifica.map(x => [x.numeroLinea, x]));
    const tutte = perLinea.has(0) ? righe.map(r => ({ ...perLinea.get(0), numeroLinea: r.NumeroLinea })) : [...perLinea.values()];
    const unica = perLinea.has(0) || (tutte.length === righe.length && righe.length > 0 && tutte.every(x => uguali(x, tutte[0])));
    if (unica && tutte.length === 0) tutte.push({ ...perLinea.get(0) });
    const origineDi = (val, rr) => {
      const prop = rr.map(proposta);
      if (prop.every(x => !completa(x))) return 'Scritta';
      return prop.every(x => uguali(x, val)) ? 'Confermata' : 'Corretta';
    };
    if (unica) {
      const v = tutte[0];
      return [{
        ...comune, IdEvento: idDerivato(idAzione, f.Chiave, 'Codifica', 0), Chiave: f.Chiave, NumeroLinea: 0, Tipo: 'Codifica',
        Commessa: v.commessa, Fase: v.fase, Attivita: v.attivita, Lavorazione: v.lavorazione, Importo: f.Imponibile.toFixed(2), Origine: origineDi(v, righe),
      }];
    }
    return tutte.map(v => {
      const r = righe.find(x => x.NumeroLinea === v.numeroLinea);
      return {
        ...comune, IdEvento: idDerivato(idAzione, f.Chiave, 'Codifica', v.numeroLinea), Chiave: f.Chiave, NumeroLinea: v.numeroLinea, Tipo: 'Codifica',
        Commessa: v.commessa, Fase: v.fase, Attivita: v.attivita, Lavorazione: v.lavorazione, Importo: Number(r.Importo).toFixed(2), Origine: origineDi(v, [r]),
      };
    });
  }

  // Controlla una codifica arrivata dall'app; restituisce { codifica } o { rifiuto }.
  // Dal 18/12/2026 (decisione del Responsabile App): la commessa deve essere fra quelle del gruppo;
  // un codice scritto a mano e inventato non entra (dato unico: nessuna commessa nasce nell'app).
  // Dalla 0.71.0 l'elenco è quello del database (`scelte().commesse`, fatture.VistaCommesse con
  // SceltaInCodifica = 1), l'unico: anche le proposte del giro ci stanno (le righe hanno la commessa
  // legata a gruppo.Commesse), e un «altro nome» (SNZ) non si sceglie, come nella procedura.
  // Dal 18/12/2026 (Francesco): UFF senza attività né lavorazione, fase di ambito generale del master (codificaBuona).
  function codificaValida(lista, righe, { chiavi = new Set(), fasi = new Set(), generali = new Set(), commesse = new Set() } = {}) {
    if (!Array.isArray(lista) || lista.length === 0) return { codifica: [] };
    if (lista.length > Math.max(1, righe.length)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'codifica' }) };
    const viste = new Set();
    const fuori = [];
    for (const x of lista) {
      if (!x || typeof x !== 'object') return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'codifica' }) };
      const n = Number(x.numeroLinea);
      if (!Number.isSafeInteger(n) || n < 0 || viste.has(n) || (n > 0 && !righe.some(r => r.NumeroLinea === n))) {
        return { rifiuto: risposta(400, { esito: 'riga_non_valida', numeroLinea: x.numeroLinea }) };
      }
      viste.add(n);
      const v = {
        numeroLinea: n, commessa: testo(x.commessa, 20).toUpperCase(), fase: testo(x.fase, 60), attivita: testo(x.attivita, 120), lavorazione: testo(x.lavorazione, 8).toUpperCase(),
      };
      if (!COMMESSA.test(v.commessa)) return { rifiuto: risposta(400, { esito: 'commessa_non_valida', numeroLinea: n }) };
      if (!commesse.has(v.commessa)) {
        return { rifiuto: risposta(400, { esito: 'commessa_non_trovata', numeroLinea: n }) };
      }
      if (!codificaBuona(v, { chiavi, fasi, generali })) {
        return { rifiuto: risposta(400, { esito: esitoCodifica(v, { generali }), numeroLinea: n }) };
      }
      fuori.push(v);
    }
    if (viste.has(0) && viste.size > 1) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'codifica' }) };
    return { codifica: fuori };
  }

  const comuneDi = (c, d, idGiro) => ({
    IdGiro: idGiro, Persona: firmaDi(c.persona), IdPersona: c.persona.id, Dispositivo: testo(d.impronta, DISPOSITIVO_MAX),
    Commessa: null, Fase: null, Attivita: null, Lavorazione: null, Importo: null, Origine: null, Decisione: null, Motivo: null, Nota: null,
  });

  // Dopo la codifica nuova, ogni riga è codificata? (serve per autorizzare)
  const copreTutte = (f, eventi, righe, nuovi) => statoFattura(f, [...eventi, ...nuovi.map(e => ({ ...e, Recepimento: 'Nuova' }))], righe.length).codificata;

  async function decidi(c, d, p, log) {
    if (!c.giro) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO });
    if (!ID_UUID.test(String(p.idEvento || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idEvento' });
    const chiave = testo(p.chiave, 200);
    if (!CHIAVE.test(chiave)) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    const decisione = p.decisione === undefined || p.decisione === null || p.decisione === '' ? null : String(p.decisione);
    if (decisione !== null && !DECISIONI.includes(decisione)) return risposta(400, { esito: 'payload_incompleto', campo: 'decisione' });
    if (decisione !== null && !c.autorizza) return risposta(403, { esito: 'non_autorizza' });
    const motivo = testo(p.motivo, MOTIVO_MAX + 1);
    const nota = testo(p.nota, NOTA_MAX + 1);
    if (motivo.length > MOTIVO_MAX) return risposta(400, { esito: 'motivo_lungo', massimo: MOTIVO_MAX });
    if (nota.length > NOTA_MAX) return risposta(400, { esito: 'nota_lunga', massimo: NOTA_MAX });
    if (!testoValido(motivo) || !testoValido(nota)) return risposta(400, { esito: 'payload_incompleto', campo: 'testo' });
    if (decisione === 'NonAutorizzata' && !motivo) return risposta(400, { esito: 'motivo_obbligatorio' });
    if (decisione === 'Rinviata' && !nota) return risposta(400, { esito: 'nota_obbligatoria' });
    if (decisione === null && !(Array.isArray(p.codifica) && p.codifica.length)) return risposta(400, { esito: 'payload_incompleto', campo: 'codifica' });

    let q;
    let sc;
    try {
      q = await archivio.quadro({ conRighe: true, chiave });
      if (Array.isArray(p.codifica) && p.codifica.length) sc = await leggiScelte();
    } catch (e) {
      return guasto(e, log, 'decidi lettura');
    }
    if (!q.giro || q.giro.ChiusoIl) return risposta(409, { esito: 'giro_chiuso' });
    const f = q.coda.find(x => x.Chiave === chiave);
    if (!f) return risposta(404, { esito: 'fattura_non_trovata' });
    const righe = q.righe.filter(r => r.Chiave === chiave);
    const v = codificaValida(p.codifica, righe, sc);
    if (v.rifiuto) return v.rifiuto;
    const comune = comuneDi(c, d, q.giro.IdGiro);
    const eventi = v.codifica.length ? eventiCodifica(p.idEvento, f, righe, v.codifica, comune) : [];
    if (decisione === 'Autorizzata' && !copreTutte(f, eventiDelGiro(q), righe, eventi)) return risposta(409, { esito: 'codifica_incompleta' });
    if (decisione) {
      eventi.push({
        ...comune, IdEvento: idDerivato(p.idEvento, chiave, 'Autorizzazione'), Chiave: chiave, NumeroLinea: 0, Tipo: 'Autorizzazione',
        Decisione: decisione, Motivo: motivo || null, Nota: nota || null,
      });
    }
    let scritte;
    try {
      scritte = await archivio.scriviDecisioni(eventi);
    } catch (e) {
      return guasto(e, log, 'decidi scrittura');
    }
    log.accesso(`decidi persona=${c.persona.id} giro=${q.giro.IdGiro} eventi=${eventi.length} scritte=${scritte} decisione=${decisione || '-'}`);
    const dopo = [...eventiDelGiro(q), ...eventi.map(e => ({ ...e, Quando: new Date(ora()).toISOString(), Recepimento: 'Nuova' }))];
    return risposta(200, { esito: 'ok', scritte, gia: scritte === 0, fattura: vistaFattura(f, dopo, righe.length) });
  }

  // Conferma in blocco: per ogni fattura scelta, la codifica proposta dal giro (tutte le righe
  // devono averla completa e valida) e l'autorizzazione. Quelle che non si possono fare si
  // dicono, col motivo; le altre si scrivono in una volta.
  async function blocco(c, d, p, log) {
    if (!c.giro) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO });
    if (!c.autorizza) return risposta(403, { esito: 'non_autorizza' });
    if (!ID_UUID.test(String(p.idEvento || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idEvento' });
    const chiaviFatture = Array.isArray(p.chiavi) ? [...new Set(p.chiavi.map(x => testo(x, 200)))] : [];
    if (chiaviFatture.length === 0 || chiaviFatture.length > BLOCCO_MAX || chiaviFatture.some(x => !CHIAVE.test(x))) {
      return risposta(400, { esito: 'payload_incompleto', campo: 'chiavi', massimo: BLOCCO_MAX });
    }
    let q;
    let sc;
    try {
      q = await archivio.quadro({ conRighe: true });
      sc = await leggiScelte();
    } catch (e) {
      return guasto(e, log, 'blocco lettura');
    }
    if (!q.giro || q.giro.ChiusoIl) return risposta(409, { esito: 'giro_chiuso' });
    const comune = comuneDi(c, d, q.giro.IdGiro);
    const eventi = [];
    const saltate = [];
    const fatte = [];
    for (const chiave of chiaviFatture) {
      const f = q.coda.find(x => x.Chiave === chiave);
      if (!f) { saltate.push({ chiave, motivo: 'fattura_non_trovata' }); continue; }
      if (!BLOCCHI_IN_BLOCCO.includes(f.Blocco)) { saltate.push({ chiave, motivo: 'blocco_non_ammesso' }); continue; }
      const righe = q.righe.filter(r => r.Chiave === chiave);
      if (!statoFattura(f, eventiDelGiro(q), righe.length).daFare) { saltate.push({ chiave, motivo: 'gia_decisa' }); continue; }
      const prop = righe.map(r => ({ numeroLinea: r.NumeroLinea, ...proposta(r) }));
      if (prop.length === 0 || !prop.every(x => codificaBuona(x, sc))) {
        saltate.push({ chiave, motivo: 'proposta_incompleta' });
        continue;
      }
      eventi.push(...eventiCodifica(p.idEvento, f, righe, prop, comune));
      eventi.push({ ...comune, IdEvento: idDerivato(p.idEvento, chiave, 'Autorizzazione'), Chiave: chiave, NumeroLinea: 0, Tipo: 'Autorizzazione', Decisione: 'Autorizzata' });
      fatte.push(chiave);
    }
    let scritte = 0;
    if (eventi.length) {
      try {
        scritte = await archivio.scriviDecisioni(eventi);
      } catch (e) {
        return guasto(e, log, 'blocco scrittura');
      }
    }
    log.accesso(`blocco persona=${c.persona.id} giro=${q.giro.IdGiro} fatte=${fatte.length} saltate=${saltate.length} scritte=${scritte}`);
    return risposta(200, { esito: 'ok', fatte, saltate, scritte });
  }

  async function richiedi(c, d, p, log) {
    if (!c.giro) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_GIRO });
    if (!c.autorizza) return risposta(403, { esito: 'non_autorizza' });
    if (!ID_UUID.test(String(p.idRichiesta || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idRichiesta' });
    if (!TIPI_RICHIESTA.includes(p.tipo)) return risposta(400, { esito: 'payload_incompleto', campo: 'tipo' });
    let q;
    try {
      q = await archivio.quadro();
    } catch (e) {
      return guasto(e, log, 'richiedi lettura');
    }
    const id = String(p.idRichiesta);
    const gia = q.richieste.find(r => r.IdRichiesta === id);
    if (gia) return risposta(200, { esito: 'ok', gia: true, richiesta: vistaRichiesta(gia) });
    const inCorso = r => r.Tipo === p.tipo && ['Nuova', 'Presa'].includes(r.Stato);
    if (p.tipo === 'GiroStraordinario' && q.richieste.some(inCorso)) return risposta(409, { esito: 'richiesta_in_corso' });
    let idGiro = null;
    if (p.tipo === 'ChiudiGiro') {
      if (!q.giro || q.giro.ChiusoIl) return risposta(409, { esito: 'giro_chiuso' });
      idGiro = q.giro.IdGiro;
      if (q.richieste.some(r => inCorso(r) && r.IdGiro === idGiro)) return risposta(409, { esito: 'richiesta_in_corso' });
    }
    const riga = { IdRichiesta: id, Tipo: p.tipo, IdGiro: idGiro, Persona: firmaDi(c.persona), IdPersona: c.persona.id };
    try {
      await archivio.scriviRichiesta(riga);
    } catch (e) {
      return guasto(e, log, 'richiedi scrittura');
    }
    let avvisate = null;
    if (p.tipo === 'ChiudiGiro' && notifiche && typeof identita.elencoPersone === 'function') {
      // La notifica non ferma mai il passo: un guasto finisce nel registro.
      try {
        const chi = (await identita.elencoPersone()).filter(x => x.attiva && x.tipo === 'persona' && almeno(x.livelli, MODULO_PAGARE, 'vede'));
        avvisate = 0;
        for (const x of chi) {
          const conti = await notifiche.avvisa(firmaDi(x), { ...NOTIFICA_CHIUSURA, tag: `giro-fatture-${idGiro}` });
          avvisate += conti && conti.mandate ? 1 : 0;
        }
      } catch (e) {
        log.registra('notifica chiusura', e);
      }
    }
    log.accesso(`richiedi persona=${c.persona.id} tipo=${p.tipo} giro=${idGiro || '-'} avvisate=${avvisate === null ? '-' : avvisate}`);
    return risposta(200, { esito: 'ok', richiesta: vistaRichiesta({ ...riga, Quando: new Date(ora()).toISOString(), Stato: 'Nuova', Esito: null, AggiornataIl: null }), avvisate });
  }

  async function daPagare(c, log) {
    if (!c.pagare && !c.autorizza) return risposta(403, { esito: 'modulo_spento', modulo: MODULO_PAGARE });
    let r;
    try {
      r = await archivio.daPagare();
    } catch (e) {
      return guasto(e, log, 'da-pagare');
    }
    const righe = r.righe.map(x => ({
      chiave: x.Chiave, societa: x.Societa, fornitore: x.Fornitore, numero: x.Numero, data: x.DataFattura, scadenza: x.Scadenza, totale: x.Totale,
      protocollo: x.Protocollo || '', registrataMatrix: Boolean(x.RegistrataMatrix), autorizzataIl: x.AutorizzataIl, idGiro: x.IdGiro, commesse: x.Commesse || '',
      copia: Boolean(x.CopiaLeggibile),
    }));
    const perSocieta = [];
    for (const x of righe) {
      let s = perSocieta.find(y => y.societa === x.societa);
      if (!s) { s = { societa: x.societa, fatture: 0, totale: 0 }; perSocieta.push(s); }
      s.fatture += 1;
      s.totale = Math.round((s.totale + Number(x.totale || 0)) * 100) / 100;
    }
    log.accesso(`da-pagare persona=${c.persona.id} righe=${righe.length}`);
    return risposta(200, { esito: 'ok', righe, perSocieta, inRegistrazione: r.inRegistrazione });
  }

  async function copia(c, p, log) {
    const chiave = testo(p.chiave, 200);
    if (!CHIAVE.test(chiave)) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    if (!copie) return risposta(502, { esito: 'errore_copia' });
    let dove;
    try {
      dove = await archivio.copiaDi(chiave);
    } catch (e) {
      return guasto(e, log, 'copia lettura');
    }
    // Chi codifica legge le fatture dei giri; chi ha solo «Da pagare» solo quelle.
    if (!dove || (!c.giro && !dove.daPagare)) return risposta(404, { esito: 'fattura_non_trovata' });
    try {
      const byte = await copie.leggi(dove.collegamento);
      log.accesso(`copia persona=${c.persona.id} byte=${byte.length}`);
      return { stato: 200, binario: byte, tipo: 'application/pdf' };
    } catch (e) {
      log.registra('copia', e);
      const caso = e && e.caso in STATO_COPIA ? e.caso : 'errore_copia';
      return risposta(STATO_COPIA[caso], { esito: caso });
    }
  }

  async function gestisci(d, log = {}) {
    const l = { registra: log.registra || (() => {}), accesso: log.accesso || (() => {}) };
    const a = await chi(d, l);
    if (a.rifiuto) return a.rifiuto;
    const c = a.contesto;
    const p = (d.parametri && typeof d.parametri === 'object' && !Array.isArray(d.parametri)) ? d.parametri : {};
    switch (d.azione) {
      case 'conta': return conta(c, l);
      case 'giro': return giro(c, p, l);
      case 'scheda': return scheda(c, p, l);
      case 'scelte': return scelte(c, l);
      case 'decidi': return decidi(c, d, p, l);
      case 'blocco': return blocco(c, d, p, l);
      case 'richiedi': return richiedi(c, d, p, l);
      case 'da-pagare': return daPagare(c, l);
      default: return copia(c, p, l);
    }
  }

  return { gestisci };
}
