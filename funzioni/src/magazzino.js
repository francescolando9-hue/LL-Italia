// La funzione del Magazzino (dalla 0.62.0, consegna 0.62.0 §B).
//
//   POST /api/magazzino   { token, azione, impronta, istante, nonce, parametri, firma }
//
// Parole di Francesco (08/12/2026): «Bolle per commessa, ordini aperti e un
// modulo apposito per il magazzino dove filtro ogni cantiere e vedo cosa c'è».
// Chi vede: «Tutti tutto», con il modulo `magazzino` acceso nel gestionale.
//
// SOLA LETTURA (src/liste-magazzino.js). Tre serrature, come lo Stato fatture:
// la chiave della funzione nell'indirizzo (`?code=`), il codice di accesso nel
// corpo (TOKEN_SEGNALAZIONI) e la FIRMA del dispositivo (`llitalia-1`). Senza
// firma non si legge niente: il magazzino non ha un «come prima».
// Chi legge: un dispositivo abilitato con una persona attiva che ha il modulo
// `magazzino` acceso.
//
// Azioni (parametri):
//   riepilogo   {}             per la scelta del cantiere: ordini aperti e
//                              bolle del mese, per commessa
//   bolle       { commessa }   le bolle arrivate dal cantiere
//   ordini      { commessa }   gli ordini non evasi, con le righe
//   arrivato    { commessa }   le righe di `Carichi`: cosa è arrivato. NON è la
//                              giacenza: le uscite (`Scarichi`) non ci sono
//                              (ritorno del Magazzino del 08/12/2026 20:34)
//   ordini, arrivato { fornitore }  (dalla 0.83.0) gli stessi di un fornitore in tutte
//                              le commesse: `fornitore` è il suo numero in anagrafica
//                              (src/anagrafica-fornitori.js), ogni riga dice la commessa e
//                              la risposta chi è il fornitore
//   materiali   { commessa }   le quantità arrivate, sommate per materiale su TUTTE le
//                              righe della commessa (`vistaMateriali`). Solo coi carichi
//                              sul database: la lista non dà la natura
//   foto        { commessa, id }  dalla 0.66.7 (decisione di Francesco del
//                              15/12/2026): la foto della bolla `id` di
//                              `BolleInArrivo`, in binario, col tipo deciso dai
//                              byte. Stesso permesso delle altre azioni: chi non
//                              ha il Magazzino non la vede. Il file si scarica col
//                              lettore di src/sharepoint.js (`scaricaFile`), il
//                              tipo con `tipoDaiByte` di src/miniature.js e il
//                              tetto con `MASSIMO_INTERA` di src/regole.js: niente
//                              lettori nuovi.
//
// La traduzione degli stati delle bolle in parole da cantiere (P9) NON sta
// qui: sta nell'app, in un posto solo (modules/magazzino/stati.js). Qui lo
// stato viaggia col valore della lista.
import { tokenValido, MASSIMO_INTERA } from './regole.js';
import { causaErroreMagazzino } from './liste-magazzino.js';
import { tipoDaiByte } from './miniature.js';
import { numeroFornitore } from './anagrafica-fornitori.js';

export const AZIONI_MAGAZZINO = ['riepilogo', 'bolle', 'ordini', 'arrivato', 'materiali', 'foto'];
export const MODULO = 'magazzino';
// Una commessa come la scrive l'app (core/cantieri.js): lettere, cifre, punto.
export const COMMESSA = /^[A-Za-z0-9.]{2,12}$/;
// `Carichi` si legge da subito: il blocco «dal 10/12» è stato tolto il
// 09/12/2026 (Responsabile App, su decisione di Francesco).
// «Annullata» è nello schema vivo (ritorno del Magazzino del 08/12/2026, §2):
// la bolla tolta dall'ufficio. L'app la dice grigia (Designer, 09/12/2026).
export const STATI_BOLLA = ['Nuova', 'Proposta', 'Lavorata', 'Scartata', 'Annullata'];
export const STATI_ATTRIBUZIONE = ['Proposto', 'Automatico', 'Confermato'];

const risposta = (stato, corpo) => ({ stato, corpo });
const testo = (v, max = 200) => String(v === null || v === undefined ? '' : v).trim().slice(0, max);
const numero = v => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const giorno = v => {
  const s = testo(v, 40);
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(s) ? s : '';
};
// Il giorno, a Roma, di una colonna Data di SharePoint: il REST la dà in UTC,
// e il 10/12 a mezzanotte arriva come `2026-12-09T23:00:00Z`. Tenerne i primi
// dieci caratteri porterebbe la consegna al giorno prima (lo slittamento già
// pagato da `DataScatto`, passata a testo per questo).
const GIORNO_ROMA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
export function giornoRoma(v) {
  const s = giorno(v);
  if (!s) return '';
  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s)) return s;
  const t = Date.parse(s);
  return Number.isFinite(t) ? GIORNO_ROMA.format(new Date(t)) : s.slice(0, 10);
}

// --- Le righe come le usa l'app -----------------------------------------------
export function vistaBolla(r) {
  // `FaseCorretta` è la ricerca su `Fasi`: arriva come { Title }.
  const fase = testo(r.FaseCorretta && r.FaseCorretta.Title, 80) || testo(r.Fase, 80) || testo(r.FaseProposta, 80);
  return {
    id: Number(r.ID) || 0,
    idClient: testo(r.IdClient, 80),
    scattata: giorno(r.DataScatto) || giorno(r.Created),
    da: testo(r.Operatore, 80),
    fase,
    righe: numero(r.RigheGenerate),
    stato: STATI_BOLLA.includes(r.Stato) ? r.Stato : '',
  };
}

export function vistaRigaOrdine(r) {
  const ordinata = numero(r.Quantita);
  const arrivata = numero(r.QuantitaConsegnata) ?? 0;
  return {
    id: Number(r.ID) || 0,
    articolo: testo(r.Title, 200),
    ordinata,
    arrivata,
    manca: ordinata === null ? null : Math.max(0, ordinata - arrivata),
    unita: testo(r.UnitaMisura, 20),
  };
}

export function vistaOrdini(ordini, righe) {
  const perOrdine = new Map();
  for (const r of righe) {
    const id = Number(r.OrdineId);
    if (!perOrdine.has(id)) perOrdine.set(id, []);
    perOrdine.get(id).push(vistaRigaOrdine(r));
  }
  return ordini.map(o => {
    const sue = perOrdine.get(Number(o.ID)) || [];
    return {
      id: Number(o.ID) || 0,
      numero: testo(o.Title, 40),
      fornitore: testo(o.FornitoreRif && o.FornitoreRif.Title, 120),
      idFornitore: Number(o.FornitoreRifId) || 0,
      data: giornoRoma(o.DataOrdine),
      // Dalla 0.63.0 (vista «Per fornitore»): '' se non è indicata o se la
      // lista non ha la colonna.
      consegnaPrevista: giornoRoma(o.ConsegnaPrevista),
      stato: testo(o.Stato, 20),
      righe: sue,
      arrivate: sue.filter(x => x.manca === 0).length,
    };
  }).sort((a, b) => (b.data || '').localeCompare(a.data || '') || b.id - a.id);
}

export function vistaCarico(r) {
  return {
    id: Number(r.ID) || 0,
    arrivato: giornoRoma(r.DataConsegna),
    articolo: testo(r.Title, 200),
    quantita: numero(r.Quantita),
    unita: testo(r.UnitaMisura, 20),
    // Materiale, Minuto, Nolo o Prestazione; '' se non si sa (la lista non la dà). Le righe
    // escono tutte: cosa mostrare lo decide l'app, perché nella bolla servono tutte.
    natura: testo(r.Natura, 20),
    fornitore: testo(r.FornitoreRif && r.FornitoreRif.Title, 120),
    // La chiave del fornitore (il suo numero in `Fornitori`), la stessa per ordini e carichi; 0 se manca.
    idFornitore: Number(r.FornitoreRifId) || 0,
    bolla: testo(r.NumeroBolla, 40),
    // La chiave della bolla in `BolleInArrivo` (dalla 0.63.0): '' se manca.
    idClient: testo(r.IdClient, 80),
    fase: testo(r.Fase && r.Fase.Title, 80),
    // «Proposto» = da confermare da Francesco: l'app la distingue (ritorno del
    // Magazzino, §4: «l'app mostra tutte le righe e distingue le Proposto»).
    daConfermare: r.StatoAttribuzione === 'Proposto',
  };
}

// --- I materiali sommati (richiesta di Francesco, 30/12/2026) ------------------------
// Un gruppo = stesso fornitore, stesso codice del fornitore (maiuscolo, senza spazi) e stessa
// unità. Le unità non si sommano mai fra loro, nemmeno se equivalenti: `altreUnita` lo dice.
// Una riga senza codice resta singola: per descrizione non si abbina. È l'arrivato, non la
// giacenza.
const alfabetico = new Intl.Collator('it', { sensitivity: 'base', numeric: true });
export const codiceArticolo = v => String(v ?? '').replace(/\s+/g, '').toUpperCase();

// La somma in decimillesimi, com'è la colonna (quattro decimali): 0,1 + 0,2 fa 0,3. Una
// quantità vuota non vale zero: si conta in `senzaQuantita`, e se sono tutte vuote il totale
// non c'è (null).
function somma(viste) {
  const note = viste.filter(v => v.quantita !== null);
  return {
    quantita: note.length ? note.reduce((t, v) => t + Math.round(v.quantita * 10000), 0) / 10000 : null,
    senzaQuantita: viste.length - note.length,
  };
}

// Una consegna è una bolla in un giorno: le sue righe, anche su più foto, sono una consegna.
// Un documento senza numero (`S/N …`) o con cifre illeggibili (`?`) non si riconosce dal
// numero: lì conta anche la foto, o due documenti dello stesso giorno sembrerebbero uno.
const numeroIncerto = n => n === '' || /^s\/n\b/i.test(n) || n.includes('?');
function chiaveConsegna({ riga, vista }) {
  const n = testo(riga.NumeroBolla).toLowerCase();
  return JSON.stringify([n, vista.arrivato, numeroIncerto(n) ? testo(riga.IdClient) : '']);
}

function unGruppo({ codice, righe }) {
  const viste = righe.map(x => x.vista);
  const [ultima] = viste;
  const proposte = viste.filter(v => v.daConfermare);
  return {
    fornitore: ultima.fornitore,
    idFornitore: ultima.idFornitore,
    codice,
    unita: ultima.unita,
    altreUnita: [],
    // La descrizione della consegna più recente, e quante diverse ce ne sono nel gruppo.
    articolo: ultima.articolo,
    descrizioni: new Set(viste.map(v => v.articolo)).size,
    fasi: [...new Set(viste.map(v => v.fase).filter(Boolean))].sort(alfabetico.compare),
    ...somma(viste),
    daConfermare: { righe: proposte.length, ...somma(proposte) },
    consegne: new Set(righe.map(chiaveConsegna)).size,
    ultima: ultima.arrivato,
    righe: viste.map(({ id, arrivato, articolo, quantita, bolla, idClient, fase, daConfermare }) => ({ id, arrivato, articolo, quantita, bolla, idClient, fase, daConfermare })),
  };
}

function sommati(elenco) {
  const gruppi = new Map();
  const perCodice = new Map(); // fornitore e codice → i suoi gruppi, uno per unità
  const senzaCodice = [];
  for (const x of elenco) {
    const codice = codiceArticolo(x.riga.CodiceArticolo);
    if (!codice) { senzaCodice.push(x.vista); continue; }
    // La chiave del fornitore, non il suo numero: due fornitori senza numero restano due.
    const articolo = JSON.stringify([testo(x.riga.ChiaveFornitore).toUpperCase(), codice]);
    const chiave = JSON.stringify([articolo, x.vista.unita]);
    if (!gruppi.has(chiave)) {
      gruppi.set(chiave, { codice, righe: [] });
      perCodice.set(articolo, [...(perCodice.get(articolo) || []), chiave]);
    }
    gruppi.get(chiave).righe.push(x);
  }
  const viste = new Map([...gruppi].map(([chiave, g]) => [chiave, unGruppo(g)]));
  const conPiuUnita = [...perCodice.values()].filter(chiavi => chiavi.length > 1);
  for (const chiavi of conPiuUnita) {
    const unita = chiavi.map(k => viste.get(k).unita).sort(alfabetico.compare);
    for (const k of chiavi) viste.get(k).altreUnita = unita.filter(u => u !== viste.get(k).unita);
  }
  const ordine = (a, b) => alfabetico.compare(a.fornitore, b.fornitore) || alfabetico.compare(a.articolo, b.articolo);
  return {
    gruppi: [...viste.values()].sort((a, b) => ordine(a, b) || alfabetico.compare(a.codice, b.codice) || alfabetico.compare(a.unita, b.unita)),
    senzaCodice: senzaCodice.sort(ordine),
    codiciConPiuUnita: conPiuUnita.length,
  };
}

// `righe`: tutte quelle della commessa (src/carichi-database.js, `materiali`). Il Minuto sta a
// parte e non si somma mai al Materiale; Prestazione e Nolo restano fuori. `conteggio` dice
// quante righe sono entrate e quante no: una natura mai vista va in `altre`, non sparisce.
export function vistaMateriali(righe) {
  const tutte = righe.map(riga => ({ riga, vista: vistaCarico(riga) }))
    .sort((a, b) => b.vista.arrivato.localeCompare(a.vista.arrivato) || b.vista.id - a.vista.id);
  const di = natura => tutte.filter(x => x.vista.natura === natura);
  const conteggio = { totale: tutte.length, materiale: di('Materiale').length, minuto: di('Minuto').length, prestazione: di('Prestazione').length, nolo: di('Nolo').length };
  conteggio.altre = conteggio.totale - conteggio.materiale - conteggio.minuto - conteggio.prestazione - conteggio.nolo;
  return { materiale: sommati(di('Materiale')), minuto: sommati(di('Minuto')), conteggio };
}

// Il primo giorno del mese di `adesso`, a Roma (per «12 bolle a dicembre»).
export function inizioMese(adesso) {
  const parti = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit' })
    .formatToParts(new Date(adesso)).map(p => [p.type, p.value]));
  // Mezzanotte a Roma è le 23:00 UTC del giorno prima (le 22:00 con l'ora legale).
  let t = Date.UTC(Number(parti.year), Number(parti.month) - 1, 1) - 60 * 60 * 1000;
  const oraRoma = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', hourCycle: 'h23' }).format(new Date(t)));
  if (oraRoma === 1) t -= 60 * 60 * 1000;
  return new Date(t);
}

export function vistaRiepilogo({ ordini, bolle }) {
  const conta = elenco => elenco.reduce((m, c) => (c ? m.set(c, (m.get(c) || 0) + 1) : m), new Map());
  const o = conta(ordini);
  const b = conta(bolle);
  const commesse = [...new Set([...o.keys(), ...b.keys()])].sort((x, y) => x.localeCompare(y, 'it'));
  return commesse.map(c => ({ commessa: c, ordiniAperti: o.get(c) || 0, bolleDelMese: b.get(c) || 0 }));
}

// --- La funzione ----------------------------------------------------------------
// `identita`: src/identita.js. `liste`: src/liste-magazzino.js, o le liste
// finte dei collaudi.
export function creaMagazzino({
  identita, liste, anagrafica = null, token, ora = () => Date.now(),
}) {
  async function chi(d, log) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'corpo' }) };
    if (!tokenValido(token, d.token)) return { rifiuto: risposta(401, { esito: 'token_non_valido' }) };
    if (!AZIONI_MAGAZZINO.includes(d.azione)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'azione' }) };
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
    if (!c.registrato) return { rifiuto: risposta(403, { esito: 'dispositivo_non_registrato' }) };
    if (!c.moduli.includes(MODULO)) return { rifiuto: risposta(403, { esito: 'modulo_spento', modulo: MODULO }) };
    await identita.ultimoUso(v.riga, log);
    return { contesto: c };
  }

  const errore = (e, log, passo) => {
    log.registra(passo, e);
    const caso = causaErroreMagazzino(e);
    const corpo = { esito: caso };
    if (e && e.lista) corpo.lista = e.lista;
    if (e && e.campiMancanti) corpo.campi = e.campiMancanti;
    return risposta(caso === 'occupato' ? 503 : 502, corpo);
  };

  // La foto di una bolla (dalla 0.66.7): la riga di `BolleInArrivo` per id E
  // commessa (una bolla di un altro cantiere non si legge da qui), poi il file.
  async function fotoBolla(commessa, valoreId, { log, accesso, persona }) {
    const id = Number(valoreId);
    if (!Number.isSafeInteger(id) || id <= 0) return risposta(400, { esito: 'payload_incompleto', campo: 'id' });
    accesso(`${persona} foto ${commessa} ${id}`);
    let riga;
    try {
      riga = await liste.fileBolla(commessa, id);
    } catch (e) {
      return errore(e, log, 'foto');
    }
    if (!riga || !riga.FileRef) return risposta(404, { esito: 'bolla_sconosciuta' });
    // La dimensione arriva da `$expand=File` come stringa (`File.Length`).
    const dimensione = riga.File ? Number(riga.File.Length) || 0 : 0;
    if (dimensione > MASSIMO_INTERA) return risposta(413, { esito: 'foto_troppo_grande', byte: dimensione });
    let byte;
    try {
      byte = await liste.scaricaFile(riga.FileRef);
    } catch (e) {
      log.registra('foto_file', e);
      return risposta(500, { esito: 'errore_lettura_foto' });
    }
    if (!byte) return risposta(404, { esito: 'allegato_sparito' });
    if (byte.length > MASSIMO_INTERA) return risposta(413, { esito: 'foto_troppo_grande', byte: byte.length });
    return { stato: 200, corpo: null, binario: byte, tipo: tipoDaiByte(byte) || 'application/octet-stream' };
  }

  // Ordini aperti o arrivi di un fornitore, in tutte le commesse. L'anagrafica dà il nome e dice se
  // il numero esiste; se non si legge, le righe (che si trovano per numero) escono lo stesso.
  async function delFornitore(azione, valore, { log, accesso, persona }) {
    const id = numeroFornitore(valore);
    if (!id) return risposta(400, { esito: 'payload_incompleto', campo: 'fornitore' });
    accesso(`${persona} ${azione} fornitore ${id}`);
    let fornitore = { id };
    try {
      if (anagrafica) fornitore = await anagrafica.perNumero(id);
    } catch (e) {
      log.registra('anagrafica', e);
    }
    if (!fornitore) return risposta(404, { esito: 'fornitore_sconosciuto' });
    const letto = new Date(ora()).toISOString();
    try {
      const r = azione === 'ordini' ? await liste.ordiniDelFornitore(id) : await liste.carichiDelFornitore(id);
      const commesse = new Map((azione === 'ordini' ? r.ordini : r.righe).map(x => [Number(x.ID), testo(x.Commessa, 12)]));
      const conCommessa = x => ({ ...x, commessa: commesse.get(x.id) || '' });
      const righe = azione === 'ordini'
        ? { ordini: vistaOrdini(r.ordini, r.righe).map(conCommessa) } : { carichi: r.righe.map(vistaCarico).map(conCommessa) };
      return risposta(200, { esito: 'ok', fornitore, ...righe, troncato: r.troncato, letto });
    } catch (e) {
      return errore(e, log, azione);
    }
  }

  async function gestisci(dati, { registra = () => {}, accesso = () => {} } = {}) {
    const log = { registra };
    const c = await chi(dati, log);
    if (c.rifiuto) return c.rifiuto;
    const p = dati.parametri || {};
    const persona = c.contesto.firma;
    if (dati.azione === 'riepilogo') {
      accesso(`${persona} riepilogo`);
      try {
        const r = await liste.riepilogo(inizioMese(ora()));
        return risposta(200, { esito: 'ok', cantieri: vistaRiepilogo(r), troncato: Boolean(r.troncato), letto: new Date(ora()).toISOString() });
      } catch (e) {
        return errore(e, log, 'riepilogo');
      }
    }
    if (p.fornitore !== undefined && ['ordini', 'arrivato'].includes(dati.azione)) {
      if (p.commessa) return risposta(400, { esito: 'payload_incompleto', campo: 'fornitore' });
      return delFornitore(dati.azione, p.fornitore, { log, accesso, persona });
    }
    const commessa = String(p.commessa || '');
    if (!COMMESSA.test(commessa)) return risposta(400, { esito: 'payload_incompleto', campo: 'commessa' });
    if (dati.azione === 'foto') return fotoBolla(commessa, p.id, { log, accesso, persona });
    accesso(`${persona} ${dati.azione} ${commessa}`);
    const letto = new Date(ora()).toISOString();
    try {
      if (dati.azione === 'bolle') {
        const r = await liste.bolle(commessa);
        return risposta(200, { esito: 'ok', commessa, bolle: r.righe.map(vistaBolla), troncato: r.troncato, letto });
      }
      if (dati.azione === 'ordini') {
        const r = await liste.ordiniAperti(commessa);
        const ordini = vistaOrdini(r.ordini, r.righe);
        return risposta(200, { esito: 'ok', commessa, ordini, troncato: r.troncato, letto });
      }
      if (dati.azione === 'materiali') {
        // Coi carichi sulla lista la natura non c'è, e una somma mescolerebbe materiali e prestazioni.
        if (!liste.materiali) return risposta(409, { esito: 'materiali_non_disponibili' });
        return risposta(200, { esito: 'ok', commessa, ...vistaMateriali(await liste.materiali(commessa)), letto });
      }
      // arrivato
      const r = await liste.carichi(commessa);
      return risposta(200, { esito: 'ok', commessa, carichi: r.righe.map(vistaCarico), troncato: r.troncato, letto });
    } catch (e) {
      return errore(e, log, dati.azione);
    }
  }

  return { gestisci };
}
