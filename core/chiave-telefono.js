// La chiave del telefono (dalla 0.50.0, specifica 0.50.0 §2): «il telefono è la
// chiave» (decisione di Francesco del 03/12/2026).
//
// Una coppia ECDSA P-256 creata con WebCrypto e NON esportabile
// (`extractable: false`): la parte privata non esce mai dal browser, nemmeno
// verso l'app, che può solo chiedere al browser di firmare. Sta in IndexedDB,
// nel database dell'identità del dispositivo (`llitalia-dispositivo`), store
// `chiavi`, accanto all'`idDispositivo`. Della parte pubblica si tengono i byte
// (SPKI, base64url), che viaggiano con la richiesta d'accesso.
//
// **Impronta** del telefono: SHA-256 della chiave pubblica, in base64url. È
// l'identità che la funzione conosce. Se si cancellano i dati del browser la
// chiave sparisce: il telefono torna «non abilitato» e va riabilitato.
//
// Sta nella shell e non nel modulo perché è identità del dispositivo, come
// l'idDispositivo, e il database lo apre solo core/dispositivo.js (la versione
// del database è una sola). Oggi la usa solo lo Stato fatture.
import { apriDatabase, STORE_CHIAVI } from './dispositivo.js';

const CHIAVE = 'telefono';
const ALGORITMO = { name: 'ECDSA', namedCurve: 'P-256' };
const FIRMA = { name: 'ECDSA', hash: 'SHA-256' };

export const inBase64Url = byte => btoa(String.fromCharCode(...new Uint8Array(byte)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// WebCrypto c'è solo in un contesto sicuro (https, o localhost in prova).
export function chiaveSupportata() {
  return Boolean(globalThis.isSecureContext && globalThis.crypto && crypto.subtle && globalThis.indexedDB);
}

function leggi(db) {
  return new Promise((risolvi, rifiuta) => {
    const lettura = db.transaction(STORE_CHIAVI, 'readonly').objectStore(STORE_CHIAVI).get(CHIAVE);
    lettura.onsuccess = () => risolvi(lettura.result || null);
    lettura.onerror = () => rifiuta(lettura.error);
  });
}

// `add` e non `put`: se due viste creano la chiave insieme, vince la prima e
// la seconda rilegge quella. Un telefono ha una chiave sola.
function aggiungi(db, record) {
  return new Promise(risolvi => {
    const tx = db.transaction(STORE_CHIAVI, 'readwrite');
    const richiesta = tx.objectStore(STORE_CHIAVI).add(record);
    richiesta.onerror = evento => { evento.preventDefault(); };
    tx.oncomplete = () => risolvi(true);
    tx.onabort = () => risolvi(false);
    tx.onerror = () => risolvi(false);
  });
}

const pubblica = r => (r ? { impronta: r.impronta, spki: r.spki, creata: r.creata } : null);

// La chiave del telefono, o null se non c'è; con `crea` la crea se manca.
export async function chiaveTelefono({ crea = false } = {}) {
  const db = await apriDatabase();
  const esistente = await leggi(db);
  if (esistente || !crea) return pubblica(esistente);
  const coppia = await crypto.subtle.generateKey(ALGORITMO, false, ['sign', 'verify']);
  const byte = await crypto.subtle.exportKey('spki', coppia.publicKey);
  const impronta = inBase64Url(await crypto.subtle.digest('SHA-256', byte));
  await aggiungi(db, { chiave: CHIAVE, privata: coppia.privateKey, spki: inBase64Url(byte), impronta, creata: new Date().toISOString() });
  return pubblica(await leggi(db));
}

// Firma un testo con la chiave privata: restituisce la firma r||s (64 byte) in
// base64url.
export async function firmaConTelefono(testo) {
  const db = await apriDatabase();
  const r = await leggi(db);
  if (!r) throw new Error('chiave del telefono assente');
  const firma = await crypto.subtle.sign(FIRMA, r.privata, new TextEncoder().encode(testo));
  return inBase64Url(firma);
}
