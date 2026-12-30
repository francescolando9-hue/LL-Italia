// L'invio al fornitore rimasto in sospeso. Chi ricarica la pagina nei 5 secondi di «Annulla» fa partire la richiesta
// con `keepalive` (invio.js), ma il browser a volte la perde prima ancora di metterla in rete (misurato il 30/12/2026,
// anche con Chrome 159 vero). L'invio si ricorda sul dispositivo per un giorno: alla riapertura il riquadro del SAL
// rilegge lo stato e, se la richiesta non c'è, dice che non è partito.
//
// Qui non si manda mai niente (Responsabile dell'area, 30/12/2026): una mail a un fornitore parte solo con un tocco.
//
// Sul dispositivo non resta niente del fornitore: del SAL e della persona c'è solo l'impronta SHA-256
// dell'identificativo, e della nota solo se c'era.
import { chiama } from './servizio.js';
import { statoInvio } from './passi.js';
import { personaDelDispositivo } from '../../core/accesso.js';

const CHIAVE = 'llitalia.sal.invio-sospeso';
// Da quando comincia «Annulla»: i 5 secondi, più il tempo a una richiesta già partita di arrivare.
export const ATTESA_MS = 15 * 1000;
export const DURA_MS = 24 * 60 * 60 * 1000;

function leggi() {
  try {
    const t = JSON.parse(localStorage.getItem(CHIAVE) || '{}');
    return Object.fromEntries(Object.entries(t || {}).filter(([, v]) => v && Math.abs(Date.now() - v.quando) < DURA_MS));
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
// All'apertura dell'app si toglie ciò che ha più di un giorno.
scrivi(leggi());

async function impronta(id) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(id)));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function improntaPersona() {
  const p = personaDelDispositivo();
  return p && p.id ? impronta(p.id) : '';
}
const ultimaRichiesta = x => (x && x.invio && x.invio.richiesta && x.invio.richiesta.id) || 0;
// Il SAL è ancora com'era quando si è premuto: la richiesta non è arrivata, e nessun altro l'ha mandato.
function comePrima(x, v) {
  const caso = (statoInvio(x) || {}).caso;
  return ultimaRichiesta(x) === v.prima && (v.ancora ? caso === 'inviato' : ['mai', 'errore'].includes(caso));
}

// Torna il segno da dare a `dimentica`; null se non si è potuto ricordare.
export async function ricorda(x, { ancora = false, conNota = false } = {}) {
  try {
    const chi = await improntaPersona();
    if (!chi) return null;
    const segno = { sal: await impronta(x.id), tentativo: crypto.randomUUID() };
    scrivi({ ...leggi(), [segno.sal]: { tentativo: segno.tentativo, chi, quando: Date.now(), prima: ultimaRichiesta(x), ancora, conNota } });
    return segno;
  } catch {
    return null;
  }
}
export function dimentica(segno) {
  const t = leggi();
  if (!segno || !t[segno.sal] || t[segno.sal].tentativo !== segno.tentativo) return;
  delete t[segno.sal];
  scrivi(t);
}
// L'invio in sospeso di questo SAL, se l'ha premuto la persona di adesso.
async function mio(x) {
  if (!Object.keys(leggi()).length) return null;
  const sal = await impronta(x.id);
  const chi = await improntaPersona();
  const v = leggi()[sal];
  return v && v.chi === chi ? { sal, ...v } : null;
}

const aspetta = ms => new Promise(r => { setTimeout(r, ms); });
async function rileggi(x) {
  const { sal = [] } = await chiama('emessi');
  return sal.find(y => y.id === x.id) || null;
}

// Per il riquadro: null se non c'è niente in sospeso. Altrimenti aspetta che siano passati i 15 secondi, POI rilegge lo
// stato (uno letto prima non vale) e torna { segno, invio } se la richiesta è arrivata, { conNota } se non è partito.
// Se non si legge lancia l'errore: non si sa, e resta ricordato. `vivo`: il riquadro c'è ancora?
export async function esitoSospeso(x, vivo = () => true) {
  const v = await mio(x);
  if (!v) return null;
  const passati = Date.now() - v.quando;
  // Un'ora nel futuro (orologio spostato) vale come passata.
  if (passati >= 0 && passati < ATTESA_MS) await aspetta(ATTESA_MS - passati);
  if (!vivo()) return null;
  const ora = await rileggi(x);
  // Intanto si è premuto di nuovo, o annullato: quell'invio non è più in sospeso.
  const adesso = await mio(x);
  if (!ora || !ora.invio || !adesso || adesso.tentativo !== v.tentativo) return null;
  return comePrima(ora, v) ? { conNota: v.conNota === true } : { segno: v, invio: ora.invio };
}

// Si preme di nuovo: vero se intanto la richiesta di prima è arrivata, e allora non si manda. Con «Invia di nuovo» il
// server non ferma un doppione. Se lo stato non si legge lancia l'errore, e non si manda.
export async function arrivatoIntanto(x) {
  const v = await mio(x);
  if (!v) return false;
  const ora = await rileggi(x);
  if (!ora || comePrima(ora, v)) return false;
  dimentica(v);
  return true;
}

// L'invio in sospeso aveva una nota, che non è stata tenuta: chi manda senza vederla va avvisato.
export async function conNotaSospesa(x) {
  const v = await mio(x);
  return Boolean(v && v.conNota);
}

// Il server ha detto di no: la richiesta non c'è. Senza risposta, o con un guasto suo, non si sa.
export const rifiutato = err => Boolean(err && err.stato >= 400 && err.stato < 500 && err.stato !== 429);
