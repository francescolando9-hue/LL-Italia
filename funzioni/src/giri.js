// Lo stato dei giri automatici delle aree (dalla 0.64.0, consegna 0.64.0
// parte B §1).
//
//   POST /api/giri   { token, azione, impronta, istante, nonce, parametri, firma }
//
// Ogni area, a fine giro, scrive una riga nella lista `GiriEsiti` (vedi
// src/liste-giri.js; dalla 0.67.0 nel database, `giri.Esiti`). Qui si leggono le
// corse (dal database, dalla 0.71.1, già l'ultima di ogni giro; dalla lista le
// più recenti) e si dà, per ogni
// giro, l'ultima: quando ha girato, con che esito, cosa ha lasciato da fare, e
// se è fermo o non partito da più del previsto. Solo per chi amministra l'app.
//
// Con l'elenco dei giri attesi (src/archivio-attese.js) si vede anche un giro che non
// ha mai scritto. La regola per «non partito» è una sola e sta in src/attese-giri.js.
//
// Tre serrature, come il SAL: chiave della funzione (`?code=`), codice di
// accesso nel corpo (TOKEN_SEGNALAZIONI), firma del dispositivo (`llitalia-1`).
//
// Azioni:
//   stato     {}   una riga per giro (Area + Giro), la più recente per Inizio
//   verifica  {}   la lista si legge e ha le colonne (per il rilascio)
import { tokenValido } from './regole.js';
import { causaErroreGiri, ESITI_GIRO } from './liste-giri.js';
import { chiaveGiro, valuta } from './attese-giri.js';

export const AZIONI_GIRI = ['stato', 'verifica'];
// Senza CadenzaOre un giro si aspetta una volta al giorno.
export const CADENZA_PREDEFINITA_ORE = 24;

const risposta = (stato, corpo) => ({ stato, corpo });
const testo = (v, max = 400) => String(v === null || v === undefined ? '' : v).trim().slice(0, max);
const istanteDi = v => {
  const t = Date.parse(String(v || ''));
  return Number.isFinite(t) ? t : null;
};

export function vistaCorsa(f) {
  const cadenza = Number(f.CadenzaOre);
  return {
    area: testo(f.Area, 60),
    giro: testo(f.Giro, 120),
    inizio: istanteDi(f.Inizio) === null ? '' : new Date(istanteDi(f.Inizio)).toISOString(),
    fine: istanteDi(f.Fine) === null ? '' : new Date(istanteDi(f.Fine)).toISOString(),
    // PowerShell e il database non badano alle maiuscole: «fermo» è «Fermo».
    esito: ESITI_GIRO.find(e => e.toLowerCase() === testo(f.Esito).toLowerCase()) || '',
    riepilogo: testo(f.Riepilogo, 1000),
    daFare: testo(f.DaFare, 1000),
    cadenzaOre: Number.isFinite(cadenza) && cadenza > 0 ? cadenza : CADENZA_PREDEFINITA_ORE,
  };
}

// La prossima partenza prevista, o null.
const prossimaDi = (g, adesso) => {
  const future = (g ? g.attese : []).filter(a => a > adesso);
  return future.length > 0 ? Math.min(...future) : null;
};

// Una riga per giro: l'ultima corsa per Inizio, più i giri accesi in `elenco` che
// dovevano già aver scritto e non l'hanno mai fatto. Un giro acceso si giudica con l'elenco; gli altri con la cadenza
// che scrivono da sé; di uno spento si dice comunque la prossima partenza, se è in elenco. `nascosti`: chiavi dei giri da non mostrare.
export function statoDeiGiri(righe, adesso, { elenco = [], nascosti = [] } = {}) {
  const accesi = new Map(elenco.filter(g => g.acceso).map(g => [g.chiave, g]));
  const spenti = new Map(elenco.filter(g => !g.acceso).map(g => [g.chiave, g]));
  const ultime = new Map();
  for (const r of righe) {
    const c = vistaCorsa(r);
    if (!c.giro || !c.inizio) continue;
    const k = chiaveGiro(c.area, c.giro);
    if (nascosti.includes(k)) continue;
    const prima = ultime.get(k);
    if (!prima || Date.parse(c.inizio) > Date.parse(prima.inizio)) ultime.set(k, c);
  }
  for (const [k, g] of accesi) {
    if (!ultime.has(k)) ultime.set(k, vistaCorsa({ Area: g.area, Giro: g.giro, CadenzaOre: g.cadenzaOre }));
  }
  const giri = [...ultime.entries()].flatMap(([k, corsa]) => {
    const g = accesi.get(k);
    const v = valuta({ giro: g || { cadenzaOre: corsa.cadenzaOre }, ultima: corsa.inizio ? corsa : null, attese: g ? g.attese : [], adesso });
    const nonPartito = ['nonPartito', 'maiPartito', 'senzaProgramma'].includes(v.stato);
    if (!corsa.inizio && !nonPartito) return [];
    const istante = t => (t === null ? '' : new Date(t).toISOString());
    const c = {
      ...corsa,
      ...(g ? {
        pc: testo(g.pc, 60), cadenzaOre: Number(g.cadenzaOre) > 0 ? Number(g.cadenzaOre) : null, prossima: istante(v.prossima),
      } : { prossima: istante(prossimaDi(spenti.get(k), adesso)) }),
      // Il perché, per l'app: maiPartito e senzaProgramma hanno la loro frase.
      motivo: nonPartito ? v.stato : '',
      entro: istante(v.entro),
    };
    // L'ordine a video: prima i fermi e quelli non partiti, poi quelli con avvisi.
    const gravita = c.esito === 'Fermo' || nonPartito ? 2 : (c.esito === 'Con avvisi' || !c.esito ? 1 : 0);
    return [{ ...c, nonPartito, daGuardare: gravita > 0, gravita }];
  });
  giri.sort((a, b) => b.gravita - a.gravita || a.area.localeCompare(b.area, 'it') || a.giro.localeCompare(b.giro, 'it'));
  return giri;
}

export function creaGiri({
  identita, liste, token, ora = () => Date.now(), attese = null, nascosti = () => [],
}) {
  async function chi(d, log) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'corpo' }) };
    if (!tokenValido(token, d.token)) return { rifiuto: risposta(401, { esito: 'token_non_valido' }) };
    if (!AZIONI_GIRI.includes(d.azione)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'azione' }) };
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
    // Dalla 0.66.7 (regola di Francesco del 15/12/2026: «amministra» apre solo
    // persone e dispositivi; scelta del Responsabile App, che si annulla) lo
    // stato dei giri lo vede chi ha il modulo Decisioni. La scorta di chi
    // amministra (senza persona) resta com'era.
    const scorta = c.amministra === true && !c.registrato;
    const conModulo = c.registrato && Array.isArray(c.moduli) && c.moduli.includes('decisioni');
    if (!scorta && !conModulo) return { rifiuto: risposta(403, { esito: 'modulo_spento', modulo: 'decisioni' }) };
    if (c.registrato) await identita.ultimoUso(v.riga, log);
    return { contesto: c };
  }

  const guasto = (e, log, passo) => {
    log.registra(passo, e);
    const caso = causaErroreGiri(e);
    return risposta(caso === 'occupato' || caso === 'dato_non_disponibile' ? 503 : 502, { esito: caso, ...(e && e.campiMancanti ? { campi: e.campiMancanti } : {}) });
  };

  async function stato(log) {
    let letto;
    try {
      letto = await liste.corseRecenti();
    } catch (e) {
      return guasto(e, log, 'giri_lettura');
    }
    // L'elenco che manca (script non ancora lanciato) o non si legge non spegne la Home:
    // si torna alla cadenza di ogni giro. A notifiche accese lo dice il battito del controllo.
    let elenco = [];
    if (attese) {
      try {
        elenco = await attese.elenco();
      } catch (e) {
        log.registra('giri_attese', e);
      }
    }
    const adesso = ora();
    const giri = statoDeiGiri(letto.righe, adesso, { elenco, nascosti: nascosti() }).map(({ gravita, ...g }) => g);
    return risposta(200, {
      esito: 'ok', modalita: liste.modalita, adesso: new Date(adesso).toISOString(),
      giri, daGuardare: giri.filter(g => g.daGuardare).length, troncato: letto.troncato,
    });
  }

  async function verifica(log) {
    try {
      await liste.controllaCampi();
      const { righe } = await liste.corseRecenti();
      return risposta(200, { esito: 'ok', modalita: liste.modalita, lista: liste.nome, corse: righe.length });
    } catch (e) {
      return guasto(e, log, 'giri_verifica');
    }
  }

  async function gestisci(dati, { registra = () => {}, accesso = () => {} } = {}) {
    const log = { registra, accesso };
    const c = await chi(dati, log);
    if (c.rifiuto) return c.rifiuto;
    log.accesso(`${dati.azione}`);
    return dati.azione === 'verifica' ? verifica(log) : stato(log);
  }

  return { gestisci };
}
