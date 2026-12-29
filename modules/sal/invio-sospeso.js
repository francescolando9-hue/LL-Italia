// L'invio al fornitore rimasto in sospeso (dalla 0.79.1). Chi ricarica la pagina nei 5 secondi di «Annulla» fa partire
// la richiesta con `keepalive` (invio.js), ma il browser a volte la perde prima ancora di metterla in rete (misurato il
// 30/12/2026, anche con Chrome 159 vero). Per questo l'invio si ricorda sul dispositivo e, alla riapertura, si completa.
//
// Mai due volte: prima di mandare si rilegge lo stato sul server, e se l'ultima richiesta di quel SAL non è più quella
// di prima l'invio è arrivato (o l'ha fatto qualcun altro) e qui si dimentica. Chi annulla dimentica subito.
//
// Sul dispositivo non resta niente del fornitore: del SAL c'è solo l'impronta SHA-256 dell'identificativo, e della nota
// solo se c'era. Un invio con la nota quindi non si completa da sé (partirebbe senza): lo dice il riquadro del SAL.
import { chiama } from './servizio.js';
import { statoInvio } from './passi.js';

const CHIAVE = 'llitalia.sal.invio-sospeso';
// Da quando comincia «Annulla»: i 5 secondi, più il tempo a una richiesta già partita di arrivare.
export const ATTESA_MS = 15 * 1000;
// Dopo un giorno non si manda più da sé: il SAL resta «da inviare».
export const SCADE_MS = 24 * 60 * 60 * 1000;
// Lo stato di un invio in sospeso è cambiato: il riquadro aperto si rilegge.
export const EVENTO = 'llitalia:sal-invio-sospeso';

function leggi() {
  try {
    const t = JSON.parse(localStorage.getItem(CHIAVE) || '{}');
    return t && typeof t === 'object' && !Array.isArray(t) ? t : {};
  } catch {
    return {};
  }
}
function scrivi(t) {
  try {
    if (Object.keys(t).length) localStorage.setItem(CHIAVE, JSON.stringify(t));
    else localStorage.removeItem(CHIAVE);
  } catch { /* memoria piena o spenta: resta l'invio in chiusura, come prima */ }
}

export async function improntaSal(id) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(id)));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const ultimaRichiesta = x => (x && x.invio && x.invio.richiesta && x.invio.richiesta.id) || 0;

// Torna il segno da dare a `dimentica`; null se non si è potuto ricordare.
export async function ricorda(x, { ancora = false, conNota = false } = {}) {
  try {
    const sal = await improntaSal(x.id);
    const segno = { sal, tentativo: crypto.randomUUID() };
    scrivi({ ...leggi(), [sal]: { tentativo: segno.tentativo, quando: Date.now(), prima: ultimaRichiesta(x), ancora, conNota } });
    return segno;
  } catch {
    return null;
  }
}
const eAncora = segno => { const v = segno && leggi()[segno.sal]; return Boolean(v) && v.tentativo === segno.tentativo; };
export function dimentica(segno) {
  if (!eAncora(segno)) return;
  const t = leggi();
  delete t[segno.sal];
  scrivi(t);
}

// Per il riquadro del SAL: vero, una volta sola, se un invio con la nota non è arrivato (lo stabilisce `completa`).
export async function notaPersa(x) {
  if (!Object.keys(leggi()).length) return false;
  const sal = await improntaSal(x.id);
  const v = leggi()[sal];
  if (!v || !v.persa) return false;
  dimentica({ sal, tentativo: v.tentativo });
  return ultimaRichiesta(x) === v.prima;
}

const aspetta = ms => new Promise(r => { setTimeout(r, ms); });
// Il server ha risposto di no: riprovare da soli non serve, il SAL dice com'è.
const rifiutato = err => Boolean(err && err.stato >= 400 && err.stato < 500 && err.stato !== 429);

async function completaTutti() {
  const tutti = Object.entries(leggi());
  const vivi = tutti.filter(([, v]) => v && Date.now() - v.quando < SCADE_MS);
  if (vivi.length < tutti.length) scrivi(Object.fromEntries(vivi));
  const daFare = vivi.filter(([, v]) => !v.persa).map(([sal, v]) => ({ sal, ...v }));
  if (!daFare.length) return;
  const manca = Math.max(...daFare.map(v => v.quando + ATTESA_MS)) - Date.now();
  if (manca > 0) await aspetta(Math.min(manca, ATTESA_MS));
  if (!daFare.some(eAncora)) return;
  const { sal: elenco = [], invioAttivo } = await chiama('emessi');
  if (!invioAttivo) return;
  const perImpronta = new Map(await Promise.all(elenco.map(async x => [await improntaSal(x.id), x])));
  for (const v of daFare) {
    if (!eAncora(v)) continue;
    const x = perImpronta.get(v.sal);
    const caso = x && (statoInvio(x) || {}).caso;
    const daMandare = x && ultimaRichiesta(x) === v.prima && (v.ancora ? caso === 'inviato' : ['mai', 'errore'].includes(caso));
    if (daMandare && v.conNota) {
      // La nota non è rimasta sul dispositivo: non si manda senza, lo dice il riquadro del SAL.
      const { [v.sal]: voce, ...altre } = leggi();
      scrivi({ ...altre, [v.sal]: { ...voce, persa: true } });
      window.dispatchEvent(new CustomEvent(EVENTO));
      continue;
    }
    if (daMandare) {
      try {
        await chiama('invia', { id: x.id, ...(v.ancora ? { ancora: true } : {}) });
      } catch (err) {
        if (!rifiutato(err)) continue; // resta in sospeso: si riprova alla prossima apertura
      }
    }
    dimentica(v);
    window.dispatchEvent(new CustomEvent(EVENTO));
  }
}

let inCorso = null;
export function completa() {
  if (inCorso || !Object.keys(leggi()).length) return inCorso || Promise.resolve();
  // Due finestre aperte: una alla volta, e la seconda rilegge.
  const uno = () => completaTutti().catch(() => { /* senza rete: si riprova alla prossima apertura */ });
  inCorso = (navigator.locks ? navigator.locks.request(CHIAVE, uno) : uno()).finally(() => { inCorso = null; });
  return inCorso;
}

// All'apertura dell'app e ogni volta che torna in primo piano.
export function avviaCompletamento() {
  completa();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') completa(); });
  window.addEventListener('pageshow', e => { if (e.persisted) completa(); });
}
