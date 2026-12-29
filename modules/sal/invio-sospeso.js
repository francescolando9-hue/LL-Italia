// L'invio al fornitore rimasto in sospeso. Chi ricarica la pagina nei 5 secondi di «Annulla» fa partire la richiesta
// con `keepalive` (invio.js), ma il browser a volte la perde prima ancora di metterla in rete (misurato il 30/12/2026,
// anche con Chrome 159 vero). Per questo l'invio si ricorda sul dispositivo e, alla riapertura, si completa.
//
// Riparte da solo soltanto se (Responsabile dell'area, 30/12/2026): sono passati meno di 10 minuti da quando si è
// premuto; sul dispositivo c'è la stessa persona, chiesta al server; lo stato si è letto, e l'ultima richiesta di quel
// SAL è ancora quella di prima (altrimenti è arrivato, o l'ha mandato qualcun altro). Nel dubbio non si manda. Chi
// annulla dimentica subito. Passati i 10 minuti lo dice il riquadro del SAL, e si preme di nuovo.
//
// Sul dispositivo non resta niente del fornitore: del SAL e della persona c'è solo l'impronta SHA-256
// dell'identificativo, e della nota solo se c'era. Un invio con la nota quindi non riparte da sé (partirebbe senza).
import { chiama } from './servizio.js';
import { statoInvio } from './passi.js';
import { chiamaAccesso, personaDelDispositivo } from '../../core/accesso.js';

const CHIAVE = 'llitalia.sal.invio-sospeso';
// Da quando comincia «Annulla»: i 5 secondi, più il tempo a una richiesta già partita di arrivare.
export const ATTESA_MS = 15 * 1000;
// Da quando si è premuto: dopo, non si manda più da sé.
export const SCADE_MS = 10 * 60 * 1000;
// Per quanto il riquadro può ancora dire che l'invio non è partito.
const TIENI_MS = 30 * 24 * 60 * 60 * 1000;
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

export async function impronta(id) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(id)));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const improntaPersona = async p => (p && p.id ? impronta(p.id) : '');
const ultimaRichiesta = x => (x && x.invio && x.invio.richiesta && x.invio.richiesta.id) || 0;
const passati = v => Date.now() - v.premuto;
// Un'ora nel futuro (orologio spostato) non dice quanto è passato: vale come scaduta.
const scaduto = v => !(passati(v) >= 0 && passati(v) < SCADE_MS);
// Il SAL è ancora com'era quando si è premuto, e si può mandare.
function daMandare(x, v) {
  const caso = (statoInvio(x) || {}).caso;
  return ultimaRichiesta(x) === v.prima && (v.ancora ? caso === 'inviato' : ['mai', 'errore'].includes(caso));
}

// Torna il segno da dare a `dimentica`; null se non si è potuto ricordare.
export async function ricorda(x, { premuto = Date.now(), ancora = false, conNota = false } = {}) {
  try {
    const chi = await improntaPersona(personaDelDispositivo());
    if (!chi) return null;
    const sal = await impronta(x.id);
    const segno = { sal, tentativo: crypto.randomUUID() };
    scrivi({ ...leggi(), [sal]: { tentativo: segno.tentativo, chi, premuto, quando: Date.now(), prima: ultimaRichiesta(x), ancora, conNota } });
    return segno;
  } catch {
    return null;
  }
}
export const eAncora = segno => { const v = segno && leggi()[segno.sal]; return Boolean(v) && v.tentativo === segno.tentativo; };
export function dimentica(segno) {
  if (!eAncora(segno)) return;
  const t = leggi();
  delete t[segno.sal];
  scrivi(t);
}
const cambiato = sal => window.dispatchEvent(new CustomEvent(EVENTO, { detail: { sal } }));

// Chi manda, uno alla volta fra tutte le finestre: il completamento, o chi preme adesso.
const unoAllaVolta = fn => (navigator.locks ? navigator.locks.request(`${CHIAVE}.manda`, fn) : fn());
// Si preme di nuovo: l'invio in sospeso di quel SAL non deve più partire da sé, e se sta partendo si aspetta la fine.
export async function lasciaIlPosto(x) {
  if (!Object.keys(leggi()).length) return;
  const sal = await impronta(x.id);
  const v = leggi()[sal];
  if (v) await unoAllaVolta(async () => dimentica({ sal, tentativo: v.tentativo }));
}
// Non riparte più da sé: da qui lo dice il riquadro del SAL.
function segnaPerso(v) {
  if (!eAncora(v)) return;
  const t = leggi();
  scrivi({ ...t, [v.sal]: { ...t[v.sal], perso: true } });
  cambiato(v.sal);
}

// Per il riquadro del SAL: { conNota } se un invio di questa persona non è partito e va premuto di nuovo, altrimenti
// null. Resta finché non si preme di nuovo o il SAL non parte in un altro modo.
export async function nonPartito(x) {
  if (!Object.keys(leggi()).length) return null;
  const sal = await impronta(x.id);
  const chi = await improntaPersona(personaDelDispositivo());
  const v = leggi()[sal];
  if (!v || !(v.perso || scaduto(v)) || v.chi !== chi) return null;
  if (daMandare(x, v)) return { conNota: v.conNota === true };
  dimentica({ sal, tentativo: v.tentativo });
  return null;
}

const aspetta = ms => new Promise(r => { setTimeout(r, ms); });
// Il server ha risposto di no: riprovare da soli non serve.
const rifiutato = err => Boolean(err && err.stato >= 400 && err.stato < 500 && err.stato !== 429);

async function completaTutti() {
  const tutti = Object.entries(leggi());
  const tenuti = tutti.filter(([, v]) => v && passati(v) < TIENI_MS);
  if (tenuti.length < tutti.length) scrivi(Object.fromEntries(tenuti));
  const aperti = tenuti.filter(([, v]) => !v.perso).map(([sal, v]) => ({ sal, ...v }));
  aperti.filter(scaduto).forEach(segnaPerso);
  const daFare = aperti.filter(v => !scaduto(v));
  if (!daFare.length) return;
  const manca = Math.max(...daFare.map(v => v.quando + ATTESA_MS)) - Date.now();
  if (manca > 0) await aspetta(Math.min(manca, ATTESA_MS));
  if (!daFare.some(eAncora)) return;
  // Chi è la persona adesso lo dice il server: la copia sul dispositivo può essere di prima. Se una delle due letture
  // non riesce non si manda niente, e si riprova alla prossima apertura.
  const [accesso, stato] = await Promise.all([chiamaAccesso('stato'), chiama('emessi')]);
  const chi = await improntaPersona(accesso.persona);
  // Con la posta inviata non letta non si sa se il SAL è già partito.
  if (!chi || !stato.invioAttivo || (stato.posta && stato.posta.letta === false)) return;
  const perImpronta = new Map(await Promise.all((stato.sal || []).map(async x => [await impronta(x.id), x])));
  for (const v of daFare) {
    if (!eAncora(v) || v.chi !== chi) continue;
    const x = perImpronta.get(v.sal);
    if (!x && stato.troncato) continue;
    if (!x || !daMandare(x, v)) {
      dimentica(v);
      cambiato(v.sal);
      continue;
    }
    if (v.conNota || scaduto(v)) {
      segnaPerso(v);
      continue;
    }
    await unoAllaVolta(async () => {
      if (!eAncora(v)) return; // intanto si è premuto di nuovo
      try {
        await chiama('invia', { id: x.id, ...(v.ancora ? { ancora: true } : {}) });
        dimentica(v);
        cambiato(v.sal);
      } catch (err) {
        if (rifiutato(err)) segnaPerso(v); // altrimenti resta in sospeso: si riprova alla prossima apertura
      }
    });
  }
}

let inCorso = null;
export function completa() {
  if (inCorso || !Object.keys(leggi()).length) return inCorso || Promise.resolve();
  // Due finestre aperte: una alla volta, e la seconda rilegge.
  const uno = () => completaTutti().catch(() => { /* lettura non riuscita: si riprova alla prossima apertura */ });
  inCorso = (navigator.locks ? navigator.locks.request(CHIAVE, uno) : uno()).finally(() => { inCorso = null; });
  return inCorso;
}

// Un'altra finestra ha tolto o cambiato un invio in sospeso: si rilegge anche qui.
function daUnAltraFinestra(ev) {
  if (ev.key !== CHIAVE) return;
  let prima = {};
  try { prima = JSON.parse(ev.oldValue || '{}') || {}; } catch { /* niente da confrontare */ }
  const ora = leggi();
  for (const [sal, v] of Object.entries(prima)) {
    if (!ora[sal] || ora[sal].tentativo !== v.tentativo || Boolean(ora[sal].perso) !== Boolean(v.perso)) cambiato(sal);
  }
}

// All'apertura dell'app e ogni volta che torna in primo piano.
export function avviaCompletamento() {
  window.addEventListener('storage', daUnAltraFinestra);
  completa();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') completa(); });
  window.addEventListener('pageshow', e => { if (e.persisted) completa(); });
}
