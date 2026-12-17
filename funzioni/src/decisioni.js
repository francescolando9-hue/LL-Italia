// La funzione delle Decisioni (dalla 0.64.0, consegna 0.64.0 parte A; regola
// 15, punto 1 bis): le decisioni che le aree aspettano, una riga per decisione
// nella lista «Decisioni»; chi decide risponde dall'app.
//
//   POST /api/decisioni   { token, azione, impronta, istante, nonce, parametri, firma }
//
// Chi vede cosa. Decisione di Francesco del 10/12/2026 alle 10:0x, nella chat
// del Responsabile App: «No ognuno risponde solo alle proprie decisioni e non
// penso che sia nemmeno il caso che una persona veda le decisioni aperte di
// un'altra». Quindi:
//   - ognuno VEDE e RISPONDE solo alle decisioni in cui è fra «chi decide»,
//     Francesco e chi amministra compresi: niente «Le decidono altri», niente
//     «Rispondi al posto di …»;
//   - il filtro lo fa QUESTA funzione: una decisione di altri non arriva al
//     telefono nemmeno nei dati. Una decisione non sua, chiesta per numero,
//     risponde come una che non c'è (404), senza dire che esiste;
//   - con più persone in «chi decide» basta la risposta di una: la prima chiude
//     la decisione, gli altri del gruppo vedono chi ha risposto (proposta (a)
//     dell'App, confermata da Francesco nella stessa decisione);
//   - «Riservata» (importi o nomi di fornitori) serve alla notifica, che dice
//     solo «Una decisione da prendere» (testoNotifica): la visibilità è
//     comunque solo di chi decide.
// Il modulo lo vede chi compare in almeno una decisione fra chi decide, e chi
// amministra (consegna §4): niente livello nuovo nel gestionale (`conta.vede`).
//
// «Chi decide» (colonna ChiDecide): le persone del gestionale, separate da
// virgola o punto e virgola, col nome com'è nel gestionale («Maurizio Lando»)
// o col suo id («maurizio-lando»): si confrontano gli id (idPersonaDa).
//
// «Opzioni» (colonna Opzioni): da 2 a 4, una per riga; dopo una barra «|»,
// facoltativo, cosa succede se si sceglie («Se scegli questa: …», la parola
// iniziale si può omettere). «Consigliata»: il numero dell'opzione (1–4).
//
// Tre serrature, come il SAL: chiave della funzione (`?code=`), codice di
// accesso nel corpo (TOKEN_SEGNALAZIONI), firma del dispositivo (`llitalia-1`).
//
// Azioni (parametri):
//   elenco    {}                                  le mie aperte, le mie decise (storico), i numeri
//   conta     {}                                  quante aperte, e se il modulo si vede
//   rispondi  { id, scelta (0 = Altro), nota?, idEvento }
//   verifica  { scrivi? }                         (amministra) la lista si legge; sulla
//                                                 gemella si scrive una decisione di prova
//                                                 per chi verifica
import { tokenValido } from './regole.js';
import { firmaDi, idPersonaDa } from './identita.js';
import { causaErroreDecisioni, STATI } from './liste-decisioni.js';

export const AZIONI_DECISIONI = ['elenco', 'conta', 'rispondi', 'verifica'];
export const NOTA_MAX = 1000;
// Il testo di un'opzione (e quindi di Risposta): al più tanti caratteri (la colonna Risposta
// del database è lunga almeno così: il collaudo lo confronta col file SQL).
export const OPZIONE_TESTO_MAX = 300;
// Il modulo del gestionale (dalla 0.66.7): `moduli` della persona.
export const MODULO = 'decisioni';
export const OPZIONI_MIN = 2;
export const OPZIONI_MAX = 4;
export const ID_EVENTO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// «In scadenza»: entro 2 giorni o già scadute (Designer §6).
export const GIORNI_IN_SCADENZA = 2;
// «Decise di recente»: le ultime 7 giornate (Designer §2).
export const GIORNI_RECENTI = 7;
// Lo storico delle risposte date: le ultime, al massimo.
export const STORICO_MAX = 200;
// La notifica di una decisione riservata (Designer §7).
export const NOTIFICA_RISERVATA = 'Una decisione da prendere';
const GIORNO_MS = 86400000;

const risposta = (stato, corpo) => ({ stato, corpo });
const testoValido = s => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/.test(s);
const testo = (v, max = 400) => String(v === null || v === undefined ? '' : v).trim().slice(0, max);
const intero = v => (Number.isSafeInteger(Number(v)) && String(v).trim() !== '' ? Number(v) : null);

// «Maurizio Lando; Giovanni Lippolis» → [{ id, nome }]. Il nome a video è il
// primo nome, com'è scritto («Decidono: Maurizio e Giovanni»).
export function personeDi(chiDecide) {
  const viste = new Set();
  const fuori = [];
  for (const pezzo of String(chiDecide || '').split(/[,;\n]+/)) {
    const t = pezzo.trim();
    const id = idPersonaDa(t);
    if (!id || viste.has(id)) continue;
    viste.add(id);
    const primo = (/\s/.test(t) ? t.split(/\s+/)[0] : t.split('-')[0]) || t;
    fuori.push({ id, nome: primo.charAt(0).toUpperCase() + primo.slice(1) });
  }
  return fuori;
}

// Le opzioni, una per riga: «Testo | Se scegli questa: cosa succede».
// I numeri davanti («1.», «2)», «-») si tolgono. Al massimo OPZIONI_MAX.
export function opzioniDi(t) {
  return String(t || '').split(/\r?\n/)
    .map(r => r.trim().replace(/^(\d+\s*[.)]|[-–•])\s*/, ''))
    .filter(Boolean)
    .slice(0, OPZIONI_MAX)
    .map((r, i) => {
      const [primo, ...resto] = r.split('|');
      const dopo = resto.join('|').trim().replace(/^se scegli questa\s*:\s*/i, '');
      return { n: i + 1, testo: testo(primo, OPZIONE_TESTO_MAX), seScegli: testo(dopo, 500) };
    })
    .filter(o => o.testo);
}

const stato = f => (STATI.includes(f.Stato) ? f.Stato : 'Aperta');

// La riga come la usa l'app. Niente ChiDecide grezzo: solo i nomi. `mia` dice
// se la risposta l'ho data io.
export function vistaDecisione(f, idPersona = '') {
  const persone = personeDi(f.ChiDecide);
  const opzioni = opzioniDi(f.Opzioni);
  const consigliata = intero(f.Consigliata);
  const s = stato(f);
  const scelta = intero(f.Scelta);
  return {
    id: Number(f.ID) || 0,
    domanda: testo(f.Title, 255),
    argomento: testo(f.Argomento, 120),
    contesto: testo(f.Contesto, 4000),
    opzioni,
    consigliata: opzioni.some(o => o.n === consigliata) ? consigliata : null,
    perche: testo(f.Perche, 1000),
    area: testo(f.Area, 80),
    decidono: persone.map(p => p.nome),
    bastaUno: persone.length > 1,
    scadenza: testo(f.Scadenza, 30),
    sblocca: testo(f.Sblocca, 1000),
    riservata: f.Riservata === true || f.Riservata === 1 || String(f.Riservata).toLowerCase() === 'true',
    stato: s,
    chiestaIl: testo(f.Created, 30),
    chiusaIl: s === 'Aperta' ? '' : testo(s === 'Risposta' ? (f.RispostoIl || f.Modified) : f.Modified, 30),
    risposta: s === 'Risposta' ? {
      scelta,
      testo: testo(f.Risposta, OPZIONE_TESTO_MAX),
      nota: testo(f.Nota, NOTA_MAX),
      da: testo(f.RispostoDa, 120),
      il: testo(f.RispostoIl, 30),
      mia: Boolean(idPersona) && testo(f.RispostoDaId, 80) === idPersona,
    } : null,
  };
}

// Il testo della notifica (per quando le decisioni avranno la notifica):
// per le riservate niente domanda, importi o nomi; per le altre la domanda, a
// una riga.
export function testoNotifica(v) {
  if (!v || v.riservata) return NOTIFICA_RISERVATA;
  const d = String(v.domanda || '').replace(/\s+/g, ' ').trim();
  return d.length > 80 ? `${d.slice(0, 79)}…` : (d || NOTIFICA_RISERVATA);
}

const msDi = iso => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
};

// Le scadenze si confrontano sul giorno (la colonna è solo giorno).
export function inScadenza(v, ora) {
  const t = msDi(v.scadenza);
  return t !== null && t - ora <= GIORNI_IN_SCADENZA * GIORNO_MS;
}

export function creaDecisioni({
  identita, liste, token, ora = () => Date.now(),
}) {
  async function chi(d, log) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'corpo' }) };
    if (!tokenValido(token, d.token)) return { rifiuto: risposta(401, { esito: 'token_non_valido' }) };
    if (!AZIONI_DECISIONI.includes(d.azione)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'azione' }) };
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
    // Dalla 0.66.7 (Francesco, 15/12/2026: «gli altri non devono averlo») le
    // Decisioni sono un modulo dato persona per persona nel gestionale: senza
    // il modulo, o senza persona (la scorta), la funzione risponde come per un
    // modulo spento. «Amministra» da solo non basta più.
    if (!c.registrato && !c.amministra) return { rifiuto: risposta(403, { esito: 'dispositivo_non_registrato' }) };
    if (!c.registrato || !Array.isArray(c.moduli) || !c.moduli.includes(MODULO)) {
      return { rifiuto: risposta(403, { esito: 'modulo_spento', modulo: MODULO }) };
    }
    await identita.ultimoUso(v.riga, log);
    return { contesto: c };
  }

  const guasto = (e, log, passo) => {
    log.registra(passo, e);
    const caso = causaErroreDecisioni(e);
    // Passeggeri (503): la lista occupata e, dalla 0.68.0, il database che non si
    // raggiunge (rete, tempo, client). Il resto è un guasto da correggere (502).
    return risposta(caso === 'occupato' || caso === 'dato_non_disponibile' ? 503 : 502, {
      esito: caso, lista: 'decisioni', ...(e && e.campiMancanti ? { campi: e.campiMancanti } : {}),
    });
  };

  const idDi = c => (c.registrato && c.persona ? c.persona.id : '');
  const mia = (f, id) => Boolean(id) && personeDi(f.ChiDecide).some(p => p.id === id);

  // Le mie: il filtro sta qui, prima che i dati escano dalla funzione.
  async function mie(c, { chiuse = true } = {}) {
    const id = idDi(c);
    const [a, ch] = await Promise.all([liste.aperte(), chiuse ? liste.chiuse() : Promise.resolve({ righe: [], troncato: false })]);
    return {
      id,
      aperte: id ? a.righe.filter(f => mia(f, id)) : [],
      chiuse: id ? ch.righe.filter(f => mia(f, id)) : [],
      // Ce n'è almeno una, aperta o chiusa, in cui sono fra chi decide?
      troncato: a.troncato || ch.troncato,
    };
  }

  async function elenco(c, log) {
    let m;
    try {
      m = await mie(c);
    } catch (e) {
      return guasto(e, log, 'elenco');
    }
    const adesso = ora();
    const aperte = m.aperte.map(f => vistaDecisione(f, m.id))
      .sort((x, y) => (msDi(x.chiestaIl) ?? Infinity) - (msDi(y.chiestaIl) ?? Infinity) || x.id - y.id);
    const decise = m.chiuse.map(f => vistaDecisione(f, m.id))
      .sort((x, y) => (msDi(y.chiusaIl) ?? -Infinity) - (msDi(x.chiusaIl) ?? -Infinity) || y.id - x.id)
      .slice(0, STORICO_MAX);
    const recente = v => { const t = msDi(v.chiusaIl); return t !== null && adesso - t <= GIORNI_RECENTI * GIORNO_MS; };
    log.accesso(`elenco persona=${m.id || '-'} aperte=${aperte.length} decise=${decise.length}`);
    return risposta(200, {
      esito: 'ok',
      persona: m.id ? { id: m.id, firma: firmaDi(c.persona) } : null,
      aperte,
      decise,
      numeri: {
        daPrendere: aperte.length,
        inScadenza: aperte.filter(v => inScadenza(v, adesso)).length,
        deciseSettimana: decise.filter(recente).length,
      },
      troncato: m.troncato,
      modalita: liste.modalita,
    });
  }

  async function conta(c, log) {
    let m;
    try {
      m = await mie(c);
    } catch (e) {
      // La lista che non c'è ancora (prima che Francesco la crei): il modulo
      // non si vede, neanche per chi amministra, e nessun errore a video.
      // Dalla 0.68.0 lo stesso per la tabella del database che non c'è ancora.
      if (['lista_non_trovata', 'tabella_non_trovata'].includes(causaErroreDecisioni(e))) {
        log.registra('conta', e);
        return risposta(200, { esito: 'ok', daPrendere: 0, vede: false, lista: false });
      }
      return guasto(e, log, 'conta');
    }
    return risposta(200, {
      esito: 'ok',
      daPrendere: m.aperte.length,
      // Dalla 0.66.7: chi arriva qui ha il modulo (`chi`), quindi lo vede,
      // anche senza decisioni.
      vede: true,
      lista: true,
    });
  }

  function notaDi(p, obbligatoria) {
    const nota = String(p.nota === undefined || p.nota === null ? '' : p.nota).trim();
    if (nota.length > NOTA_MAX) return { rifiuto: risposta(400, { esito: 'nota_lunga', massimo: NOTA_MAX }) };
    if (!testoValido(nota)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'nota' }) };
    if (obbligatoria && !nota) return { rifiuto: risposta(400, { esito: 'nota_obbligatoria' }) };
    return { nota };
  }

  async function rispondi(c, p, log) {
    const id = idDi(c);
    if (!id) return risposta(403, { esito: 'persona_assente' });
    const numero = intero(p.id);
    if (!numero || numero < 1) return risposta(400, { esito: 'payload_incompleto', campo: 'id' });
    const scelta = intero(p.scelta);
    if (scelta === null || scelta < 0 || scelta > OPZIONI_MAX) return risposta(400, { esito: 'payload_incompleto', campo: 'scelta' });
    if (!ID_EVENTO.test(String(p.idEvento || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idEvento' });
    const n = notaDi(p, scelta === 0);
    if (n.rifiuto) return n.rifiuto;

    // Due giri al massimo: se fra la lettura e la scrittura un'altra persona del
    // gruppo ha risposto (412), si rilegge e si dice chi.
    for (let giro = 0; giro < 2; giro++) {
      let f;
      try {
        f = await liste.una(numero);
      } catch (e) {
        return guasto(e, log, 'rispondi lettura');
      }
      // Una decisione non mia risponde come una che non c'è.
      if (!f || !mia(f, id)) return risposta(404, { esito: 'decisione_non_trovata' });
      const s = stato(f);
      if (s === 'Risposta') {
        if (testo(f.IdEvento, 80) === p.idEvento) return risposta(200, { esito: 'ok', gia: true, decisione: vistaDecisione(f, id) });
        return risposta(409, {
          esito: 'gia_risposta',
          persona: personeDi(f.RispostoDa)[0] ? personeDi(f.RispostoDa)[0].nome : testo(f.RispostoDa, 120),
          tu: testo(f.RispostoDaId, 80) === id,
        });
      }
      if (s === 'Ritirata') return risposta(409, { esito: 'decisione_chiusa' });
      const opzione = scelta === 0 ? null : opzioniDi(f.Opzioni).find(o => o.n === scelta);
      if (scelta !== 0 && !opzione) return risposta(400, { esito: 'scelta_non_valida' });
      const quando = new Date(ora()).toISOString();
      const campi = {
        Stato: 'Risposta',
        Risposta: scelta === 0 ? 'Altro' : opzione.testo,
        Scelta: scelta,
        Nota: n.nota,
        RispostoDa: firmaDi(c.persona),
        RispostoDaId: id,
        RispostoIl: quando,
        IdEvento: p.idEvento,
      };
      try {
        await liste.rispondi(numero, campi, f.etag);
      } catch (e) {
        if (e && e.stato === 412 && giro === 0) continue;
        return guasto(e, log, 'rispondi scrittura');
      }
      log.accesso(`rispondi id=${numero} persona=${id} scelta=${scelta}`);
      return risposta(200, { esito: 'ok', decisione: vistaDecisione({ ...f, ...campi }, id) });
    }
    return risposta(503, { esito: 'occupato', lista: 'decisioni' });
  }

  // Solo chi amministra: la lista si legge (colonne, aperte, chiuse) e, sulla
  // gemella, si scrive una decisione di prova per chi verifica. Niente
  // contenuto di decisioni altrui: solo numeri (quante aperte non trovano una
  // persona del gestionale, perché nessuno le vedrebbe).
  async function verifica(c, p, log) {
    if (!c.amministra) return risposta(403, { esito: 'non_amministra' });
    const esito = { esito: 'ok', modalita: liste.modalita, lista: liste.nome };
    try {
      await liste.controllaCampi();
      const [a, ch] = await Promise.all([liste.aperte(), liste.chiuse()]);
      let conosciute = null;
      if (typeof identita.elencoPersone === 'function') {
        try {
          conosciute = new Set((await identita.elencoPersone()).filter(x => x.attiva).map(x => x.id));
        } catch (e) {
          log.registra('verifica persone', e);
        }
      }
      esito.aperte = a.righe.length;
      esito.chiuse = ch.righe.length;
      esito.senzaPersona = conosciute ? a.righe.filter(f => !personeDi(f.ChiDecide).some(x => conosciute.has(x.id))).length : null;
    } catch (e) {
      return guasto(e, log, 'verifica lettura');
    }
    if (p.scrivi === true) {
      const id = idDi(c);
      if (liste.modalita !== 'prova') return risposta(409, { esito: 'solo_gemelle' });
      if (!id) return risposta(403, { esito: 'persona_assente' });
      try {
        const r = await liste.scriviProva({
          Title: 'Decisione di prova: va bene questa prova di scrittura?',
          Argomento: 'Prova del modulo',
          Contesto: 'Riga scritta dalla verifica dopo la distribuzione, sulla lista di prova. Si può rispondere o lasciare.',
          Opzioni: 'Va bene | Se scegli questa: la prova è chiusa\nNon va bene | Se scegli questa: si ricontrolla',
          Consigliata: 1,
          Perche: 'La scrittura è riuscita.',
          Area: 'App',
          ChiDecide: id,
          Sblocca: 'Il rilascio del modulo Decisioni',
          Riservata: false,
          Stato: 'Aperta',
          ScrittaDa: 'Verifica dell\'app',
        });
        esito.scritta = r.ID || true;
      } catch (e) {
        return guasto(e, log, 'verifica scrittura');
      }
    }
    log.accesso(`verifica persona=${idDi(c) || '-'} scrivi=${p.scrivi === true}`);
    return risposta(200, esito);
  }

  async function gestisci(d, log = { registra() {}, accesso() {} }) {
    const l = { registra: log.registra || (() => {}), accesso: log.accesso || (() => {}) };
    const a = await chi(d, l);
    if (a.rifiuto) return a.rifiuto;
    const c = a.contesto;
    const p = (d.parametri && typeof d.parametri === 'object' && !Array.isArray(d.parametri)) ? d.parametri : {};
    if (d.azione === 'elenco') return elenco(c, l);
    if (d.azione === 'conta') return conta(c, l);
    if (d.azione === 'rispondi') return rispondi(c, p, l);
    return verifica(c, p, l);
  }

  return { gestisci };
}
