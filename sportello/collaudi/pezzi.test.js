// Prove dei pezzi (previsione, sezione C): il sigillo, la configurazione, il
// protocollo del relay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import WebSocket from 'ws';
import {
  creaVerificatore, firmaSigillo, chiaveDaTesto, testoDaSigillare,
} from '../src/sigillo.js';
import { leggiConfigurazione, NOMI_CHIAVI } from '../src/configurazione.js';
import { creaGettone, avviaAscolto } from '../src/relay.js';
import { creaRelayFinto } from './relay-finto.js';
import { creaAlbero, avviaTutto, impronta } from './aiuto.js';

// --- Sigillo ---------------------------------------------------------------------
const chiave = crypto.randomBytes(32);
const base = (istante, nonce) => ({
  v: 1, tipo: 'pdf', chiave: 'Alfa/File.xlsx|Cm1', riferimento: 'A/B/SL/x.pdf', impronta: 'i', istante, nonce,
});
const firmato = c => ({ ...c, sigillo: firmaSigillo(chiave, c) });

test('sigillo 1: valido passa', () => {
  const v = creaVerificatore({ chiave, ora: () => 1000000 });
  assert.deepEqual(v(firmato(base(1000000, 'nonce-0000000001-aaaa'))), { ok: true });
});
test('sigillo 2: un campo cambiato dopo la firma lo rompe', () => {
  const v = creaVerificatore({ chiave, ora: () => 1000000 });
  const c = firmato(base(1000000, 'nonce-0000000002-aaaa'));
  for (const campo of ['tipo', 'chiave', 'riferimento', 'impronta']) {
    assert.equal(v({ ...c, [campo]: `${c[campo]}x`, nonce: `${c.nonce}${campo[0]}`.slice(0, 40) }).esito, 'sigillo_non_valido', campo);
  }
  assert.equal(v({ ...c, istante: c.istante + 1 }).esito, 'sigillo_non_valido');
});
test('sigillo 3: istante nel passato oltre la finestra: scaduto', () => {
  const v = creaVerificatore({ chiave, ora: () => 5000000 });
  assert.equal(v(firmato(base(5000000 - 3 * 60 * 1000, 'nonce-0000000003-aaaa'))).esito, 'sigillo_scaduto');
});
test('sigillo 4: istante nel futuro oltre la finestra: scaduto', () => {
  const v = creaVerificatore({ chiave, ora: () => 5000000 });
  assert.equal(v(firmato(base(5000000 + 3 * 60 * 1000, 'nonce-0000000004-aaaa'))).esito, 'sigillo_scaduto');
});
test('sigillo 5: lo stesso nonce due volte: ripetuto; la chiave sbagliata non passa', () => {
  const v = creaVerificatore({ chiave, ora: () => 1000000 });
  const c = firmato(base(1000000, 'nonce-0000000005-aaaa'));
  assert.equal(v(c).ok, true);
  assert.equal(v(c).esito, 'sigillo_ripetuto');
  const altro = creaVerificatore({ chiave: crypto.randomBytes(32), ora: () => 1000000 });
  assert.equal(altro(firmato(base(1000000, 'nonce-0000000006-aaaa'))).esito, 'sigillo_non_valido');
});
test('sigillo 6: il testo firmato ha un\'ordine fisso dei campi e la chiave corta si rifiuta', () => {
  const a = testoDaSigillare({ ...base(1, 'nonce-0000000007-aaaa'), sigillo: 'x' });
  const b = testoDaSigillare({ nonce: 'nonce-0000000007-aaaa', istante: 1, impronta: 'i', riferimento: 'A/B/SL/x.pdf', chiave: 'Alfa/File.xlsx|Cm1', tipo: 'pdf', v: 1 });
  assert.equal(a, b);
  assert.equal(chiaveDaTesto('corta'), null);
  assert.throws(() => creaVerificatore({ chiave: Buffer.alloc(8) }));
});

// --- Configurazione --------------------------------------------------------------
function cartellaConfig(modifica = c => c, { sigillo = true, ascolta = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sportello-config-'));
  const chiavi = path.join(dir, 'chiavi');
  fs.mkdirSync(chiavi);
  if (sigillo) fs.writeFileSync(path.join(chiavi, NOMI_CHIAVI.sigillo), crypto.randomBytes(32).toString('base64url'));
  if (ascolta) fs.writeFileSync(path.join(chiavi, NOMI_CHIAVI.ascolta), crypto.randomBytes(32).toString('base64'));
  const c = modifica({
    spazioRelay: 'spazio-finto-di-prova', connessione: 'sportello-finto', regolaAscolta: 'ascolta', radice: dir, cartelleAmmesse: ['A/B/*/SL'], cartellaRegistri: path.join(dir, 'reg'), cartellaChiavi: chiavi, fileDiFermo: path.join(dir, 'FERMO'),
  });
  const f = path.join(dir, 'config.json');
  fs.writeFileSync(f, JSON.stringify(c));
  return f;
}
test('configurazione 1: una configurazione buona si legge', () => {
  const c = leggiConfigurazione(cartellaConfig());
  assert.equal(c.modelli.length, 1);
  assert.ok(Buffer.isBuffer(c.chiaveSigillo));
});
test('configurazione 2: le chiavi mancanti fermano la partenza', () => {
  assert.throws(() => leggiConfigurazione(cartellaConfig(c => c, { sigillo: false })), /sigillo/);
  assert.throws(() => leggiConfigurazione(cartellaConfig(c => c, { ascolta: false })), /ascolta/);
});
test('configurazione 3: una cartella ammessa con un nome escluso fa fermare lo sportello', () => {
  assert.throws(() => leggiConfigurazione(cartellaConfig(c => ({ ...c, cartelleAmmesse: ['A/Soci/*/SL'] }))), /escluso/);
});
test('configurazione 4: il tetto non si cambia da configurazione', () => {
  assert.throws(() => leggiConfigurazione(cartellaConfig(c => ({ ...c, massimoByte: 999999999 }))), /tetto/);
});
test('configurazione 5: l\'esempio del repository si legge come JSON e non porta percorsi veri', () => {
  const testo = fs.readFileSync(new URL('../configurazione.esempio.json', import.meta.url), 'utf8');
  const j = JSON.parse(testo);
  assert.ok(j.cartelleAmmesse.length >= 1);
  assert.ok(!/[A-Za-z]:\\|\\\\|\/\/[a-z]/i.test(testo), 'niente lettere di unità né percorsi di rete');
});

// --- Protocollo del relay -------------------------------------------------------------
test('relay 1: l\'ascoltatore si registra col gettone e risponde su una richiesta piccola', async () => {
  const albero = creaAlbero();
  const banco = await avviaTutto(albero);
  try {
    assert.equal(banco.relay.stato.gettoni.length, 1);
    assert.match(banco.relay.stato.gettoni[0], /^SharedAccessSignature sr=.+&sig=.+&se=\d+&skn=ascolta$/);
    const r = await banco.relay.chiedi(banco.prova.corpo({ riferimento: 'Archivio/Commessa1/Fornitori/Alfa/SL/Sal01.pdf' }));
    assert.equal(r.stato, 200);
    assert.equal(impronta(r.corpo), impronta(albero.file.pdf));
    assert.equal(banco.relay.stato.rendezvousAperti, 0, 'una risposta piccola resta sul canale di controllo');
  } finally {
    await banco.chiudi();
    fs.rmSync(albero.base, { recursive: true, force: true });
  }
});
test('relay 2: il gettone ha la firma attesa', () => {
  const g = creaGettone({ uri: 'http://x.example/c', regola: 'ascolta', chiave: 'chiave', ora: () => 1000 * 1000, durataS: 60 });
  const sr = encodeURIComponent('http://x.example/c');
  const atteso = crypto.createHmac('sha256', 'chiave').update(`${sr}\n1060`).digest('base64');
  assert.equal(g, `SharedAccessSignature sr=${sr}&sig=${encodeURIComponent(atteso)}&se=1060&skn=ascolta`);
});
test('relay 3: risposta grande sul rendezvous, in frammenti, con i byte giusti', async () => {
  const albero = creaAlbero();
  const banco = await avviaTutto(albero);
  try {
    const r = await banco.relay.chiedi(banco.prova.corpo({ riferimento: 'Archivio/Commessa1/Fornitori/Alfa/SL/Cento.pdf' }));
    assert.equal(r.stato, 200);
    assert.equal(impronta(r.corpo), impronta(albero.file.cento));
    assert.ok(banco.relay.stato.rendezvousAperti >= 1);
  } finally {
    await banco.chiudi();
    fs.rmSync(albero.base, { recursive: true, force: true });
  }
});
test('relay 4: il gettone si rinnova sul canale prima di scadere', async () => {
  const albero = creaAlbero();
  const banco = await avviaTutto(albero, { durataGettoneS: 1 });
  try {
    for (let i = 0; i < 40 && banco.relay.stato.rinnovi.length === 0; i += 1) await new Promise(r => setTimeout(r, 50));
    assert.ok(banco.relay.stato.rinnovi.length >= 1, 'nessun renewToken');
    assert.match(banco.relay.stato.rinnovi[0], /^SharedAccessSignature /);
  } finally {
    await banco.chiudi();
    fs.rmSync(albero.base, { recursive: true, force: true });
  }
});
test('relay 5: dopo una caduta si riconnette da solo e serve ancora', async () => {
  const albero = creaAlbero();
  const banco = await avviaTutto(albero);
  try {
    banco.relay.cadere();
    for (let i = 0; i < 100 && banco.relay.stato.gettoni.length < 2; i += 1) await new Promise(r => setTimeout(r, 30));
    assert.equal(banco.relay.stato.gettoni.length, 2, 'non si è riconnesso con un gettone nuovo');
    for (let i = 0; i < 100 && banco.relay.ascoltatori() === 0; i += 1) await new Promise(r => setTimeout(r, 30));
    assert.equal(banco.relay.ascoltatori(), 1, 'non si è riconnesso');
    assert.ok(banco.eventi.some(e => e.n === 'caduto'));
    const r = await banco.relay.chiedi(banco.prova.corpo({ riferimento: 'Archivio/Commessa1/Fornitori/Alfa/SL/Sal01.pdf' }));
    assert.equal(r.stato, 200);
  } finally {
    await banco.chiudi();
    fs.rmSync(albero.base, { recursive: true, force: true });
  }
});
test('relay 6: un indirizzo di rendezvous fuori dallo spazio non si apre', async () => {
  const relay = await creaRelayFinto();
  const eventi = [];
  let chiamate = 0;
  const ascolto = avviaAscolto({
    host: relay.host, schema: 'ws', connessione: relay.connessione, regola: 'ascolta', chiave: 'k', attese: [0], evento: (n, d) => eventi.push({ n, ...d }),
    gestisci: async () => { chiamate += 1; return { stato: 200, mime: 'application/pdf', byte: Buffer.alloc(100 * 1024, 1) }; },
  });
  try {
    for (let i = 0; i < 100 && relay.ascoltatori() === 0; i += 1) await new Promise(r => setTimeout(r, 20));
    // Un relay che dà un indirizzo di rendezvous su un altro host: lo sportello
    // elabora la richiesta (la risposta è grande) ma non apre quell'indirizzo.
    relay.inviaCruda({ request: { address: 'ws://altro-host.invalid:9/$hc/x?sb-hc-action=request', id: 'r1', method: 'POST', requestTarget: '/x', requestHeaders: {}, body: false } });
    for (let i = 0; i < 50 && !eventi.some(e => e.n === 'risposta_non_inviata'); i += 1) await new Promise(r => setTimeout(r, 30));
  } finally {
    await ascolto.ferma();
    await relay.chiudi();
  }
  assert.equal(chiamate, 1, 'la richiesta è stata elaborata');
  const e = eventi.find(x => x.n === 'risposta_non_inviata');
  assert.ok(e, 'doveva fallire l\'invio');
  assert.match(e.motivo, /fuori dallo spazio/);
});
test('relay 7: una richiesta di accettazione WebSocket si rifiuta col protocollo', async () => {
  const albero = creaAlbero();
  const banco = await avviaTutto(albero);
  try {
    banco.relay.accept('mittente-finto');
    for (let i = 0; i < 50 && banco.relay.stato.rifiutiAccept.length === 0; i += 1) await new Promise(r => setTimeout(r, 30));
    assert.deepEqual(banco.relay.stato.rifiutiAccept, ['403']);
  } finally {
    await banco.chiudi();
    fs.rmSync(albero.base, { recursive: true, force: true });
  }
});
