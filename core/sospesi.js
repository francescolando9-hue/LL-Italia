// Ciò che si è mandato e non si sa se è arrivato. Chi ricarica la pagina nei secondi di «Annulla» fa partire la
// richiesta con `keepalive`, ma il browser a volte la perde prima ancora di metterla in rete (misurato il 30/12/2026,
// anche con Chrome 159 vero). Il modulo la ricorda qui per un giorno; alla riapertura rilegge lo stato e, se la
// richiesta non c'è, lo dice. Lo usano il SAL (modules/sal/invio-sospeso.js), Decisioni e il
// Giro fatture (modules/giro-fatture/scelte-sospese.js).
//
// Qui non si manda mai niente (Responsabile dell'area, 30/12/2026): si riparte solo con un tocco.
//
// Sul dispositivo restano solo impronte SHA-256 degli identificativi, dell'oggetto e della persona, l'ora e ciò che il
// modulo aggiunge in `dati`: mai nomi, testi o note.
import { personaDelDispositivo } from './accesso.js';

// Da quando comincia «Annulla»: i suoi secondi, più il tempo a una richiesta già partita di arrivare.
export const ATTESA_MS = 15 * 1000;
export const DURA_MS = 24 * 60 * 60 * 1000;

export async function impronta(id) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(id)));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function improntaPersona() {
  const p = personaDelDispositivo();
  return p && p.id ? impronta(p.id) : '';
}

// `chiave`: il nome nella memoria del dispositivo, uno per modulo.
export function creaSospesi(chiave) {
  function leggi() {
    try {
      const t = JSON.parse(localStorage.getItem(chiave) || '{}');
      return Object.fromEntries(Object.entries(t || {}).filter(([, v]) => v && Math.abs(Date.now() - v.quando) < DURA_MS));
    } catch {
      return {};
    }
  }
  function scrivi(t) {
    try {
      if (Object.keys(t).length) localStorage.setItem(chiave, JSON.stringify(t));
      else localStorage.removeItem(chiave);
    } catch { /* memoria piena o spenta: resta l'invio in chiusura, come prima */ }
  }
  // All'apertura dell'app si toglie ciò che ha più di un giorno.
  scrivi(leggi());

  return {
    // Torna il segno da dare a `dimentica`; null se non si è potuto ricordare.
    async ricorda(id, dati = {}) {
      try {
        const chi = await improntaPersona();
        if (!chi) return null;
        const segno = { oggetto: await impronta(id), tentativo: crypto.randomUUID() };
        scrivi({ ...leggi(), [segno.oggetto]: { ...dati, tentativo: segno.tentativo, chi, quando: Date.now() } });
        return segno;
      } catch {
        return null;
      }
    },
    dimentica(segno) {
      const t = leggi();
      if (!segno || !t[segno.oggetto] || t[segno.oggetto].tentativo !== segno.tentativo) return;
      delete t[segno.oggetto];
      scrivi(t);
    },
    // Ciò che è in sospeso su questo oggetto, se l'ha mandato la persona di adesso.
    async mio(id) {
      if (!Object.keys(leggi()).length) return null;
      const oggetto = await impronta(id);
      const chi = await improntaPersona();
      const v = leggi()[oggetto];
      return v && v.chi === chi ? { oggetto, ...v } : null;
    },
  };
}

// Aspetta che siano passati i 15 secondi: solo uno stato letto dopo dice se la richiesta è arrivata.
export async function aspettaArrivo(v) {
  const passati = Date.now() - v.quando;
  // Un'ora nel futuro (orologio spostato) vale come passata.
  if (passati >= 0 && passati < ATTESA_MS) await new Promise(r => { setTimeout(r, ATTESA_MS - passati); });
}

// Il server ha detto di no: la richiesta non c'è. Senza risposta, o con un guasto suo, non si sa.
export const rifiutato = err => Boolean(err && err.stato >= 400 && err.stato < 500 && err.stato !== 429);
