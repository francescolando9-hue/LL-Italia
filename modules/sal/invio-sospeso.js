// L'invio al fornitore rimasto in sospeso: chi ricarica la pagina nei 5 secondi di «Annulla» può perderlo (il perché e
// la memoria stanno in core/sospesi.js). Alla riapertura il riquadro del SAL rilegge lo stato e, se la richiesta non
// c'è, dice che non è partito.
//
// Qui non si manda mai niente (Responsabile dell'area, 30/12/2026): una mail a un fornitore parte solo con un tocco.
//
// Sul dispositivo non resta niente del fornitore, e della nota solo se c'era.
import { chiama } from './servizio.js';
import { statoInvio } from './passi.js';
import { creaSospesi, aspettaArrivo, rifiutato } from '../../core/sospesi.js';

export { rifiutato };
const sospesi = creaSospesi('llitalia.sal.invio-sospeso');
export const { dimentica } = sospesi;

const ultimaRichiesta = x => (x && x.invio && x.invio.richiesta && x.invio.richiesta.id) || 0;
// Il SAL è ancora com'era quando si è premuto: la richiesta non è arrivata, e nessun altro l'ha mandato.
function comePrima(x, v) {
  const caso = (statoInvio(x) || {}).caso;
  return ultimaRichiesta(x) === v.prima && (v.ancora ? caso === 'inviato' : ['mai', 'errore'].includes(caso));
}

// Torna il segno da dare a `dimentica`; null se non si è potuto ricordare.
export const ricorda = (x, { ancora = false, conNota = false } = {}) => sospesi.ricorda(x.id, { prima: ultimaRichiesta(x), ancora, conNota });

async function rileggi(x) {
  const { sal = [] } = await chiama('emessi');
  return sal.find(y => y.id === x.id) || null;
}

// Per il riquadro: null se non c'è niente in sospeso. Altrimenti aspetta che siano passati i 15 secondi, POI rilegge lo
// stato (uno letto prima non vale) e torna { segno, invio } se la richiesta è arrivata, { conNota } se non è partito.
// Se non si legge lancia l'errore: non si sa, e resta ricordato. `vivo`: il riquadro c'è ancora?
export async function esitoSospeso(x, vivo = () => true) {
  const v = await sospesi.mio(x.id);
  if (!v) return null;
  await aspettaArrivo(v);
  if (!vivo()) return null;
  const ora = await rileggi(x);
  // Intanto si è premuto di nuovo, o annullato: quell'invio non è più in sospeso.
  const adesso = await sospesi.mio(x.id);
  if (!ora || !ora.invio || !adesso || adesso.tentativo !== v.tentativo) return null;
  return comePrima(ora, v) ? { conNota: v.conNota === true } : { segno: v, invio: ora.invio };
}

// Si preme di nuovo: vero se intanto la richiesta di prima è arrivata, e allora non si manda. Con «Invia di nuovo» il
// server non ferma un doppione. Se lo stato non si legge lancia l'errore, e non si manda.
export async function arrivatoIntanto(x) {
  const v = await sospesi.mio(x.id);
  if (!v) return false;
  const ora = await rileggi(x);
  if (!ora || comePrima(ora, v)) return false;
  dimentica(v);
  return true;
}

// L'invio in sospeso aveva una nota, che non è stata tenuta: chi manda senza vederla va avvisato.
export async function conNotaSospesa(x) {
  const v = await sospesi.mio(x.id);
  return Boolean(v && v.conNota);
}
