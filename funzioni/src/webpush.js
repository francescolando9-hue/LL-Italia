// Web Push senza librerie (dalla 0.48.0, specifica 0.48.0 §3).
//
// Due pezzi, tutti e due con `node:crypto`:
//   - la firma VAPID (RFC 8292): un JWT ES256 col servizio push come `aud`,
//     firmato con la chiave privata delle funzioni;
//   - la cifratura del contenuto `aes128gcm` (RFC 8291 sopra RFC 8188): chiave
//     ECDH effimera, HKDF col segreto `auth` del telefono, un record solo.
//
// Le chiavi VAPID stanno nelle impostazioni della Function App (VAPID_PUBBLICA,
// VAPID_PRIVATA, VAPID_SOGGETTO), in base64url senza riempimento: la pubblica
// è il punto non compresso (65 byte), la privata lo scalare (32 byte). Nel
// repository non c'è nessuna chiave. La pubblica la chiede l'app alle funzioni.
import crypto from 'node:crypto';

export const b64url = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const daB64url = testo => Buffer.from(String(testo).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

const hmac = (chiave, dati) => crypto.createHmac('sha256', chiave).update(dati).digest();

// Una coppia di chiavi P-256 in base64url, come vanno nelle impostazioni.
// Serve al rilascio (passi per chi rilascia) e ai collaudi, che la tengono in
// memoria: non si scrive su disco. `getPrivateKey()` toglie gli zeri in testa
// (circa una volta su 256 dà 31 byte): lo scalare si riporta a 32 byte, come
// lo vuole il JWK e come lo controlla `chiavePrivata`.
export function generaChiaviVapid() {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const scalare = ecdh.getPrivateKey();
  const privata = Buffer.concat([Buffer.alloc(32 - scalare.length), scalare]);
  return { pubblica: b64url(ecdh.getPublicKey()), privata: b64url(privata) };
}

// La chiave privata come oggetto di Node, ricostruita dal punto pubblico e
// dallo scalare (formato JWK).
function chiavePrivata(pubblica, privata) {
  const p = daB64url(pubblica);
  if (p.length !== 65 || p[0] !== 4) throw new Error('VAPID_PUBBLICA non è un punto P-256 non compresso (65 byte)');
  const d = daB64url(privata);
  if (d.length !== 32) throw new Error('VAPID_PRIVATA non è uno scalare P-256 (32 byte)');
  return crypto.createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', x: b64url(p.subarray(1, 33)), y: b64url(p.subarray(33, 65)), d: b64url(d) },
    format: 'jwk',
  });
}

// Controlla che le tre impostazioni ci siano e stiano insieme. Restituisce la
// frase del caso, o '' se vanno bene.
export function chiaviNonValide(chiavi) {
  if (!chiavi || !chiavi.pubblica || !chiavi.privata) return 'chiavi VAPID non impostate';
  if (!/^mailto:|^https:/.test(String(chiavi.soggetto || ''))) return 'VAPID_SOGGETTO deve cominciare con mailto: o https:';
  try {
    chiavePrivata(chiavi.pubblica, chiavi.privata);
  } catch (e) {
    return e.message;
  }
  return '';
}

// L'intestazione Authorization per un servizio push: `vapid t=<jwt>, k=<chiave>`.
export function intestazioneVapid(endpoint, chiavi, ora = Date.now()) {
  const aud = new URL(endpoint).origin;
  const testa = b64url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  // Dodici ore: il massimo ammesso è 24.
  const corpo = b64url(JSON.stringify({ aud, exp: Math.floor(ora / 1000) + 12 * 3600, sub: chiavi.soggetto }));
  const firma = crypto.sign('sha256', Buffer.from(`${testa}.${corpo}`), {
    key: chiavePrivata(chiavi.pubblica, chiavi.privata), dsaEncoding: 'ieee-p1363',
  });
  return `vapid t=${testa}.${corpo}.${b64url(firma)}, k=${chiavi.pubblica}`;
}

// Il contenuto cifrato per un telefono (RFC 8291). `p256dh` e `auth` sono le
// chiavi dell'iscrizione, in base64url. `sale` e `effimera` si passano solo nei
// collaudi, per avere un risultato ripetibile.
export function cifra(testo, p256dh, auth, { sale = crypto.randomBytes(16), effimera = null } = {}) {
  const uaPubblica = daB64url(p256dh);
  const segreto = daB64url(auth);
  if (uaPubblica.length !== 65) throw new Error('p256dh non è un punto P-256 non compresso');
  if (segreto.length !== 16) throw new Error('auth non è di 16 byte');
  const ecdh = crypto.createECDH('prime256v1');
  if (effimera) ecdh.setPrivateKey(effimera); else ecdh.generateKeys();
  const asPubblica = ecdh.getPublicKey();
  const condiviso = ecdh.computeSecret(uaPubblica);
  // IKM = HKDF(auth, condiviso, "WebPush: info" || 0 || ua || as, 32)
  const prkChiave = hmac(segreto, condiviso);
  const ikm = hmac(prkChiave, Buffer.concat([Buffer.from('WebPush: info\0'), uaPubblica, asPubblica, Buffer.from([1])]));
  const prk = hmac(sale, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);
  // Un record solo: il testo, poi il delimitatore 0x02 dell'ultimo record.
  const cifratore = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const cifrato = Buffer.concat([cifratore.update(Buffer.concat([Buffer.from(testo, 'utf8'), Buffer.from([2])])), cifratore.final(), cifratore.getAuthTag()]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([sale, rs, Buffer.from([asPubblica.length]), asPubblica, cifrato]);
}

// I servizi push che si chiamano: quelli dei browser dei telefoni. Un indirizzo
// qualsiasi arrivato da fuori non si chiama (le funzioni non fanno da ponte).
const SERVIZI_PUSH = [
  /^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /\.push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/, /^web\.push\.apple\.com$/,
];

export function endpointPushAmmesso(endpoint) {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && SERVIZI_PUSH.some(r => r.test(u.hostname));
  } catch {
    return false;
  }
}

// Manda una notifica. Restituisce lo stato HTTP del servizio push; lancia
// solo se la richiesta non parte o scade (`tetto` ms).
export async function inviaPush(iscrizione, testo, chiavi, { tetto = 5000, ttl = 86400, fetchFn = globalThis.fetch } = {}) {
  const corpo = cifra(testo, iscrizione.keys.p256dh, iscrizione.keys.auth);
  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), tetto);
  try {
    const r = await fetchFn(iscrizione.endpoint, {
      method: 'POST',
      headers: {
        Authorization: intestazioneVapid(iscrizione.endpoint, chiavi),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(ttl),
        Urgency: 'high',
      },
      body: corpo,
      signal: controllo.signal,
    });
    return r.status;
  } finally {
    clearTimeout(timer);
  }
}
