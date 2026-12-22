// Il secondo sigillo: la funzione dell'app firma ogni richiesta con una chiave
// che sanno solo la funzione e il PC. Il relay accetta solo chi ha la chiave
// «chiedi»; lo sportello accetta solo chi ha anche questa. Il sigillo copre
// tipo, chiave, riferimento, impronta, istante e nonce: cambiare un campo lo
// rompe, ripetere una richiesta la fa rifiutare.
//
// Il testo che si firma è uguale, carattere per carattere, in
// funzioni/src/sportello.js: il collaudo delle funzioni li confronta.
import crypto from 'node:crypto';

export const VERSIONE_SIGILLO = 'sportello-1';
export const FINESTRA_MS = 2 * 60 * 1000;
export const NONCE = /^[A-Za-z0-9_-]{16,64}$/;
const MASSIMO_NONCE = 5000;

export function ordinato(v) {
  if (Array.isArray(v)) return v.map(ordinato);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, ordinato(v[k])]));
  return v;
}

export const CAMPI_SIGILLATI = ['v', 'tipo', 'chiave', 'riferimento', 'impronta', 'istante', 'nonce'];

export function testoDaSigillare(corpo) {
  const campi = {};
  for (const k of CAMPI_SIGILLATI) campi[k] = corpo[k];
  return `${VERSIONE_SIGILLO}\n${JSON.stringify(ordinato(campi))}`;
}

// La chiave arriva come testo (base64 o base64url) e deve valere almeno 32 byte.
export function chiaveDaTesto(testo) {
  const t = String(testo || '').trim();
  if (!/^[A-Za-z0-9_+/=-]+$/.test(t)) return null;
  const byte = Buffer.from(t, 'base64url');
  return byte.length >= 32 ? byte : null;
}

export function firmaSigillo(chiave, corpo) {
  return crypto.createHmac('sha256', chiave).update(testoDaSigillare(corpo)).digest('base64url');
}

// Il sigillo di RITORNO: il PC firma la sua risposta (nonce della richiesta, impronta
// SHA-256 dei byte e tipo) con la stessa chiave; la funzione lo verifica prima di
// passare i byte al telefono. Chi ha solo la chiave «ascolta» del relay non lo sa fare.
// Il testo è uguale, carattere per carattere, in funzioni/src/sportello.js.
export const VERSIONE_RITORNO = 'sportello-1-ritorno';
export function firmaRitorno(chiave, { nonce, byte, tipo }) {
  const impronta = crypto.createHash('sha256').update(byte).digest('hex');
  return crypto.createHmac('sha256', chiave).update(`${VERSIONE_RITORNO}\n${nonce}\n${impronta}\n${tipo}`).digest('base64url');
}

export function creaVerificatore({ chiave, ora = () => Date.now(), finestraMs = FINESTRA_MS }) {
  if (!Buffer.isBuffer(chiave) || chiave.length < 32) throw new Error('chiave del sigillo troppo corta');
  const visti = new Map();
  const pulisci = adesso => {
    for (const [n, fine] of visti) if (fine <= adesso) visti.delete(n);
    // Una piena di nonce validi non deve far crescere la memoria senza limite:
    // oltre il tetto si butta il più vecchio (la finestra resta il limite vero).
    while (visti.size > MASSIMO_NONCE) visti.delete(visti.keys().next().value);
  };
  return function verifica(corpo) {
    if (typeof corpo.sigillo !== 'string' || corpo.sigillo === '') return { esito: 'sigillo_mancante' };
    if (!Number.isSafeInteger(corpo.istante) || !NONCE.test(String(corpo.nonce || ''))) return { esito: 'sigillo_non_valido' };
    const atteso = Buffer.from(firmaSigillo(chiave, corpo));
    const dato = Buffer.from(corpo.sigillo);
    if (atteso.length !== dato.length || !crypto.timingSafeEqual(atteso, dato)) return { esito: 'sigillo_non_valido' };
    const adesso = ora();
    if (Math.abs(adesso - corpo.istante) > finestraMs) return { esito: 'sigillo_scaduto' };
    pulisci(adesso);
    if (visti.has(corpo.nonce)) return { esito: 'sigillo_ripetuto' };
    visti.set(corpo.nonce, adesso + 2 * finestraMs);
    return { ok: true };
  };
}
