// Web Push senza librerie (dalla 0.48.0): la cifratura si prova DECIFRANDO con
// un decifratore scritto qui, a parte, dal lato del telefono (RFC 8291 letta
// dal verso opposto); la firma VAPID verificandola con la chiave pubblica.
//
// PREVISIONE: il testo torna identico, anche con caratteri accentati; due
// cifrature dello stesso testo sono diverse (sale e chiave effimera nuovi); un
// `auth` sbagliato non decifra; il JWT ha aud = origine del servizio, exp
// entro 24 ore, sub, e la firma è valida; chiavi mal formate → la frase.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  cifra, intestazioneVapid, generaChiaviVapid, chiaviNonValide, b64url, daB64url, endpointPushAmmesso, inviaPush,
} from '../src/webpush.js';

// Il telefono: una coppia P-256 e un segreto di 16 byte, come li dà il browser.
function telefono() {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return { ecdh, p256dh: b64url(ecdh.getPublicKey()), auth: b64url(auth) };
}

// La privata generata è sempre di 32 byte. `getPrivateKey()` toglie gli zeri
// in testa: circa una volta su 256 dava 31 byte, che `chiaviNonValide` rifiuta
// (trovato il 05/12/2026 come errore casuale dei collaudi). Con 3.000 coppie
// almeno una corta esce quasi sempre: senza il riempimento questo collaudo è
// rosso.
test('generaChiaviVapid: la privata è sempre di 32 byte e la coppia vale', () => {
  const corte = [];
  for (let i = 0; i < 3000; i += 1) {
    const c = generaChiaviVapid();
    const d = daB64url(c.privata);
    if (d.length !== 32) corte.push(d.length);
    else if (d[0] === 0 && chiaviNonValide({ ...c, soggetto: 'mailto:prova@esempio.invalid' }) !== '') corte.push('zero in testa rifiutato');
  }
  assert.deepEqual(corte, []);
});

// Decifratore indipendente (lato telefono): legge l'intestazione aes128gcm,
// ricava le chiavi con HKDF di node:crypto (non con l'HMAC a mano del codice
// che cifra) e toglie il delimitatore.
function decifra(corpo, t) {
  const sale = corpo.subarray(0, 16);
  const rs = corpo.readUInt32BE(16);
  const lung = corpo[20];
  const asPubblica = corpo.subarray(21, 21 + lung);
  const cifrato = corpo.subarray(21 + lung);
  assert.equal(rs, 4096);
  const condiviso = t.ecdh.computeSecret(asPubblica);
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), t.ecdh.getPublicKey(), asPubblica]);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', condiviso, daB64url(t.auth), info, 32));
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, sale, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, sale, Buffer.from('Content-Encoding: nonce\0'), 12));
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(cifrato.subarray(cifrato.length - 16));
  const chiaro = Buffer.concat([d.update(cifrato.subarray(0, cifrato.length - 16)), d.final()]);
  assert.equal(chiaro[chiaro.length - 1], 2, 'delimitatore dell\'ultimo record');
  return chiaro.subarray(0, chiaro.length - 1).toString('utf8');
}

test('cifratura aes128gcm: il telefono decifra il testo identico', () => {
  const t = telefono();
  const testo = JSON.stringify({ titolo: 'MAR · Umidità e muffa', testo: 'Tocca a te', url: '#/segnalazioni/scheda?id=x' });
  const corpo = cifra(testo, t.p256dh, t.auth);
  assert.equal(decifra(corpo, t), testo);
  assert.equal(corpo.length, 16 + 4 + 1 + 65 + Buffer.byteLength(testo) + 1 + 16);
});

test('due cifrature dello stesso testo sono diverse; un auth sbagliato non decifra', () => {
  const t = telefono();
  const a = cifra('ciao', t.p256dh, t.auth);
  const b = cifra('ciao', t.p256dh, t.auth);
  assert.notDeepEqual(a, b);
  assert.throws(() => decifra(a, { ...t, auth: b64url(crypto.randomBytes(16)) }));
});

test('chiavi del telefono mal formate → errore, non un corpo qualsiasi', () => {
  const t = telefono();
  assert.throws(() => cifra('x', b64url(crypto.randomBytes(33)), t.auth), /p256dh/);
  assert.throws(() => cifra('x', t.p256dh, b64url(crypto.randomBytes(8))), /auth/);
});

test('VAPID: JWT ES256 con aud, exp entro 24 ore e sub; firma valida con la chiave pubblica', () => {
  const chiavi = { ...generaChiaviVapid(), soggetto: 'mailto:app@example.invalid' };
  assert.equal(chiaviNonValide(chiavi), '');
  const ora = Date.UTC(2026, 11, 3, 12, 0, 0);
  const h = intestazioneVapid('https://fcm.googleapis.com/fcm/send/abc', chiavi, ora);
  const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h);
  assert.equal(k, chiavi.pubblica);
  const [testa, corpo, firma] = jwt.split('.');
  assert.deepEqual(JSON.parse(daB64url(testa)), { typ: 'JWT', alg: 'ES256' });
  const c = JSON.parse(daB64url(corpo));
  assert.equal(c.aud, 'https://fcm.googleapis.com');
  assert.equal(c.sub, 'mailto:app@example.invalid');
  assert.ok(c.exp > ora / 1000 && c.exp <= ora / 1000 + 24 * 3600);
  const p = daB64url(chiavi.pubblica);
  const pubblica = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64url(p.subarray(1, 33)), y: b64url(p.subarray(33)) }, format: 'jwk' });
  assert.ok(crypto.verify('sha256', Buffer.from(`${testa}.${corpo}`), { key: pubblica, dsaEncoding: 'ieee-p1363' }, daB64url(firma)));
});

test('chiavi VAPID mancanti o sbagliate: la frase del caso', () => {
  assert.match(chiaviNonValide({}), /non impostate/);
  assert.match(chiaviNonValide({ ...generaChiaviVapid(), soggetto: 'app@example.invalid' }), /SOGGETTO/);
  assert.match(chiaviNonValide({ pubblica: b64url(crypto.randomBytes(65)), privata: b64url(crypto.randomBytes(32)), soggetto: 'mailto:a@b.c' }), /PUBBLICA/);
});

test('servizi push ammessi; la richiesta porta le intestazioni giuste', async () => {
  assert.ok(endpointPushAmmesso('https://fcm.googleapis.com/fcm/send/abc'));
  assert.ok(endpointPushAmmesso('https://web.push.apple.com/QGx'));
  assert.ok(!endpointPushAmmesso('http://fcm.googleapis.com/x'));
  assert.ok(!endpointPushAmmesso('https://esempio.invalid/push'));
  const t = telefono();
  const chiavi = { ...generaChiaviVapid(), soggetto: 'mailto:app@example.invalid' };
  let vista;
  const stato = await inviaPush({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: t.p256dh, auth: t.auth } }, 'ciao', chiavi, {
    fetchFn: async (indirizzo, o) => { vista = { indirizzo, ...o }; return new Response(null, { status: 201 }); },
  });
  assert.equal(stato, 201);
  assert.equal(vista.headers['Content-Encoding'], 'aes128gcm');
  assert.equal(vista.headers.TTL, '86400');
  assert.match(vista.headers.Authorization, /^vapid t=/);
  assert.equal(decifra(vista.body, t), 'ciao');
});
