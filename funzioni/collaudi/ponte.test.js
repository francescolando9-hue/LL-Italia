// I ponti di Bolle e Foto (dalla 0.58.0, specifica identità §4 e §8 punto 2).
// Dispositivi finti con chiavi P-256 generate qui; tabelle in memoria; il flow
// è una funzione che registra cosa riceve. Nomi inventati dove non servono quelli
// delle persone iniziali.
//
// PREVISIONE, scritta prima di girarlo:
//   - codice dell'app sbagliato 401 `token_non_valido`; ponte senza URL o token
//     del flow 503 `ponte_non_configurato`; in tutti e due il flow non riceve niente;
//   - senza firma e interruttore spento: il flow riceve il corpo con l'operatore
//     del corpo e il token DEL FLOW (non quello dell'app); l'invio si conta fra
//     chi usa l'app senza registrazione, col servizio `bolle`; la preparazione
//     del caricamento a blocchi non si conta, il completamento sì;
//   - con la firma: operatore = la persona del dispositivo, anche se il corpo
//     dice un altro nome; `firmaDispositivo` non arriva al flow;
//   - Roberta non ha Foto → 403 `modulo_spento`; la Riunione non firma → 403
//     `senza_firma`; corpo cambiato dopo la firma → 401 `firma_non_valida`;
//     stessa richiesta due volte → 401 `nonce_ripetuto`; in nessuno il flow riceve;
//   - interruttore acceso, senza firma → 401 `solo_registrati`;
//   - firma di 5 minuti fa: il ponte la accetta (finestra 10 minuti), le
//     segnalazioni no (2 minuti); di 11 minuti fa: rifiutata anche dal ponte;
//   - la risposta del flow torna com'è (200 con `gia_presente` e il suo tipo, 202
//     vuota, l'indirizzo del caricamento); flow che rifiuta il token del ponte
//     502 `flow_rifiuta_token`; flow che non c'è 502 `flow_non_trovato`; flow
//     irraggiungibile 502; flow che non risponde 504 `flow_scaduto`;
//   - senza identità: senza firma passa, con la firma 500 `errore_identita`;
//   - una foto da 8 MB in base64 arriva al flow identica, byte per byte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { PERSONE_DELLA_SEMINA } from './persone-della-semina.js';
import { creaAccesso } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { readFile } from 'node:fs/promises';
import { creaPonte, FINESTRA_PONTE_MS, SERVIZI_PONTE } from '../src/ponte.js';
import { creaMemoria } from '../src/memoria.js';
import { riceviPasso } from '../src/regole.js';

const TOKEN = 'LLI-SEGN-collaudo-0580';
const TOKEN_FLOW = 'flow-collaudo-0580';
const URL_FLOW = 'https://flow.esempio.invalid/workflows/finto/triggers/manual/paths/invoke';
let orologio = Date.UTC(2026, 11, 7, 19, 0, 0);

function nuovoDispositivo(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}
const firma = (dev, d) => crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
const nonceNuovo = () => crypto.randomBytes(16).toString('base64url');

function richiesta(dev, azione, parametri = {}) {
  const d = { token: TOKEN, azione, impronta: dev.impronta, istante: orologio, nonce: nonceNuovo(), parametri };
  d.firma = firma(dev, d);
  if (azione === 'chiedi') d.chiavePubblica = dev.spki;
  return d;
}

// Un invio firmato come lo firma l'app (core/accesso.js, conFirma).
function firmaInvio(dev, corpo, azione, { istante = orologio } = {}) {
  const { token, ...parametri } = corpo;
  void token;
  const f = { impronta: dev.impronta, istante, nonce: nonceNuovo() };
  f.firma = firma(dev, { ...f, azione, parametri });
  return { ...corpo, firmaDispositivo: f };
}

// Il flow finto: registra le richieste e risponde con `rispondi`.
function flowFinto(rispondi = () => new Response(null, { status: 202 })) {
  const ricevuti = [];
  const inoltra = async (url, opzioni) => {
    ricevuti.push({ url, corpo: JSON.parse(opzioni.body) });
    return rispondi(url, opzioni);
  };
  return { ricevuti, inoltra };
}

function ambiente() {
  const dispositivi = creaTelefoniInMemoria();
  const senzaRegistrazione = creaTabellaInMemoria();
  const gestione = creaTabellaInMemoria();
  const F = nuovoDispositivo('F');
  void dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    personeIniziali: PERSONE_DELLA_SEMINA,
    dispositivi, persone: creaTabellaInMemoria(), gestione, senzaRegistrazione,
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => orologio,
  });
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => orologio });
  return { identita, accesso, F, senzaRegistrazione };
}

async function registra(env, dev, persona) {
  const c = await env.accesso.gestisci(richiesta(dev, 'chiedi', { nome: `Telefono di ${dev.id}`, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0001` }));
  assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
  const a = await env.accesso.gestisci(richiesta(env.F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona }));
  assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
}

const bolla = (operatore, extra = {}) => ({
  token: TOKEN, commessa: 'MNG', fase: 'Strutture', operatore, idClient: `cli-${crypto.randomBytes(4).toString('hex')}`,
  idDispositivo: 'disp-prova-0001', progressivo: 1, idBolla: 'b1', pagina: 1, pagine: 1, dataInvio: '2026-12-07T20:00:00+01:00',
  versioneApp: '0.58.0', nomeFile: 'BollaMNG.jpg', contenutoBase64: 'AAAA', ...extra,
});

const ponte = (env, servizio, flow, extra = {}) => creaPonte({
  servizio, token: TOKEN, flow: { url: URL_FLOW, token: TOKEN_FLOW }, identita: env ? env.identita : null, inoltra: flow.inoltra, ...extra,
});

test('codice dell\'app sbagliato 401; ponte senza flow configurato 503; il flow non riceve niente', async () => {
  const env = ambiente();
  const flow = flowFinto();
  assert.equal((await ponte(env, 'bolle', flow).gestisci(bolla('Paolo Sanzarello', { token: 'sbagliato' }))).corpo.esito, 'token_non_valido');
  for (const configurato of [{ url: '', token: TOKEN_FLOW }, { url: URL_FLOW, token: '' }]) {
    const r = await creaPonte({ servizio: 'foto', token: TOKEN, flow: configurato, identita: env.identita, inoltra: flow.inoltra }).gestisci(bolla('Paolo Sanzarello'));
    assert.equal(r.stato, 503);
    assert.equal(r.corpo.esito, 'ponte_non_configurato');
  }
  assert.equal((await ponte(env, 'bolle', flow).gestisci(null)).corpo.esito, 'payload_incompleto');
  assert.equal(flow.ricevuti.length, 0);
});

// Revisione 0.58.0: il 503 faceva ripiegare l'app sul flow diretto anche a
// interruttore acceso. Prima l'identità, poi la configurazione.
test('interruttore acceso e ponte senza flow: il non registrato ha solo_registrati, non il 503', async () => {
  const env = ambiente();
  const flow = flowFinto();
  await env.accesso.gestisci(richiesta(env.F, 'interruttore', { acceso: true }));
  const r = await creaPonte({ servizio: 'bolle', token: TOKEN, flow: { url: '', token: '' }, identita: env.identita, inoltra: flow.inoltra }).gestisci(bolla('Paolo Sanzarello'));
  assert.equal(r.stato, 401);
  assert.equal(r.corpo.esito, 'solo_registrati');
  assert.equal(flow.ricevuti.length, 0);
});

// Revisione 0.58.0: i nonce in memoria duravano 4 minuti, la finestra del ponte 10.
test('nonce in memoria: la stessa richiesta ripetuta dopo 6 minuti è rifiutata', async () => {
  const dispositivi = creaTelefoniInMemoria();
  const F = nuovoDispositivo('F');
  void dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    personeIniziali: PERSONE_DELLA_SEMINA,
    dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    amministratori: [F.impronta], ora: () => orologio,
  });
  const env = { identita, accesso: creaAccesso({ identita, token: TOKEN, ora: () => orologio }), F };
  const C = nuovoDispositivo('C');
  await registra(env, C, 'paolo-sanzarello');
  const flow = flowFinto();
  const una = firmaInvio(C, bolla('x'), 'bolle');
  assert.equal((await ponte(env, 'bolle', flow).gestisci(una)).stato, 202);
  const prima = orologio;
  orologio += 6 * 60 * 1000;
  try {
    assert.equal((await ponte(env, 'bolle', flow).gestisci(una)).corpo.esito, 'nonce_ripetuto');
  } finally {
    orologio = prima;
  }
  assert.equal(flow.ricevuti.length, 1);
});

test('senza firma, interruttore spento: passa come prima col token del flow, e si conta (la preparazione no)', async () => {
  const env = ambiente();
  const flow = flowFinto();
  const r = await ponte(env, 'bolle', flow).gestisci(bolla('Paolo Sanzarello', { idDispositivo: 'disp-vecchio-0001' }));
  assert.equal(r.stato, 202);
  assert.equal(flow.ricevuti.length, 1);
  assert.equal(flow.ricevuti[0].url, URL_FLOW);
  assert.equal(flow.ricevuti[0].corpo.operatore, 'Paolo Sanzarello');
  assert.equal(flow.ricevuti[0].corpo.token, TOKEN_FLOW);
  const foto = ponte(env, 'foto', flow);
  await foto.gestisci(bolla('Enzo Santovito', { idDispositivo: 'disp-vecchio-0002', azione: 'preparaCaricamento' }));
  await foto.gestisci(bolla('Enzo Santovito', { idDispositivo: 'disp-vecchio-0002', azione: 'completaCaricamento' }));
  const el = (await env.accesso.gestisci(richiesta(env.F, 'elenco'))).corpo.senzaRegistrazione;
  const di = nome => el.find(x => x.nome === nome);
  assert.equal(di('Paolo Sanzarello').servizio, 'bolle');
  assert.equal(di('Paolo Sanzarello').invii, 1);
  assert.equal(di('Enzo Santovito').servizio, 'foto');
  assert.equal(di('Enzo Santovito').invii, 1, 'preparazione + completamento = un invio');
});

test('con la firma: operatore dalla persona; firmaDispositivo non arriva al flow', async () => {
  const env = ambiente();
  const C = nuovoDispositivo('C');
  await registra(env, C, 'paolo-sanzarello');
  const flow = flowFinto();
  const r = await ponte(env, 'foto', flow).gestisci(firmaInvio(C, bolla('Enzo Santovito'), 'foto'));
  assert.equal(r.stato, 202);
  assert.equal(flow.ricevuti[0].corpo.operatore, 'Paolo Sanzarello');
  assert.equal(flow.ricevuti[0].corpo.token, TOKEN_FLOW);
  assert.equal('firmaDispositivo' in flow.ricevuti[0].corpo, false);
  // Il Telefono aziendale firma le bolle col suo nome.
  const T = nuovoDispositivo('T');
  await registra(env, T, 'telefono-aziendale');
  await ponte(env, 'bolle', flow).gestisci(firmaInvio(T, bolla('Paolo Sanzarello'), 'bolle'));
  assert.equal(flow.ricevuti[1].corpo.operatore, 'Telefono aziendale');
  // Una firma fatta per le bolle non vale per le foto: l'azione è nel testo firmato.
  const scambiata = await ponte(env, 'foto', flow).gestisci(firmaInvio(T, bolla('Paolo Sanzarello'), 'bolle'));
  assert.equal(scambiata.corpo.esito, 'firma_non_valida');
  assert.equal(flow.ricevuti.length, 2);
});

test('rifiuti: modulo spento, chi non firma, corpo cambiato, richiesta doppia, interruttore acceso; il flow non riceve', async () => {
  const env = ambiente();
  const flow = flowFinto();
  const R = nuovoDispositivo('R');
  await registra(env, R, 'roberta-contabilita');
  const spento = await ponte(env, 'foto', flow).gestisci(firmaInvio(R, bolla('Roberta (Contabilità)'), 'foto'));
  assert.equal(spento.stato, 403);
  assert.equal(spento.corpo.esito, 'modulo_spento');
  const U = nuovoDispositivo('U');
  await registra(env, U, 'riunione');
  const nonFirma = await ponte(env, 'bolle', flow).gestisci(firmaInvio(U, bolla('Riunione'), 'bolle'));
  assert.equal(nonFirma.stato, 403);
  // Dalla 0.63.0 (§9 B, tabella approvata): Bolle senza firma = modulo spento.
  assert.equal(nonFirma.corpo.esito, 'modulo_spento');
  const alterato = firmaInvio(R, bolla('Roberta (Contabilità)'), 'bolle');
  alterato.commessa = 'SNZ';
  assert.equal((await ponte(env, 'bolle', flow).gestisci(alterato)).corpo.esito, 'firma_non_valida');
  const una = firmaInvio(R, bolla('Roberta (Contabilità)'), 'bolle');
  assert.equal((await ponte(env, 'bolle', flow).gestisci(una)).stato, 202);
  assert.equal((await ponte(env, 'bolle', flow).gestisci(una)).corpo.esito, 'nonce_ripetuto');
  assert.equal(flow.ricevuti.length, 1);
  await env.accesso.gestisci(richiesta(env.F, 'interruttore', { acceso: true }));
  const chiuso = await ponte(env, 'bolle', flow).gestisci(bolla('Paolo Sanzarello'));
  assert.equal(chiuso.stato, 401);
  assert.equal(chiuso.corpo.esito, 'solo_registrati');
  assert.equal(flow.ricevuti.length, 1);
});

test('finestra: firma di 5 minuti fa accettata dal ponte e non dalle segnalazioni; di 11 minuti fa rifiutata', async () => {
  const env = ambiente();
  const C = nuovoDispositivo('C');
  await registra(env, C, 'paolo-sanzarello');
  const flow = flowFinto();
  const cinque = orologio - 5 * 60 * 1000;
  assert.ok(5 * 60 * 1000 < FINESTRA_PONTE_MS);
  assert.equal((await ponte(env, 'bolle', flow).gestisci(firmaInvio(C, bolla('x'), 'bolle', { istante: cinque }))).stato, 202);
  const segn = {
    token: TOKEN, azione: 'apertura', idClient: 'cli-0001', idSegnalazione: 'seg-0001', dataIntervento: '2026-12-07T16:00:00+01:00',
    operatore: 'Paolo Sanzarello', commessa: 'MNG', unita: '1.01', testo: 'Prova', titolo: 'Prova', foto: [],
  };
  const s = await riceviPasso(firmaInvio(C, segn, 'segnalazioni', { istante: cinque }), creaMemoria(), { token: TOKEN, identita: env.identita });
  assert.equal(s.corpo.esito, 'istante_fuori_finestra');
  const undici = await ponte(env, 'bolle', flow).gestisci(firmaInvio(C, bolla('x'), 'bolle', { istante: orologio - 11 * 60 * 1000 }));
  assert.equal(undici.corpo.esito, 'istante_fuori_finestra');
  assert.equal(flow.ricevuti.length, 1);
});

test('la risposta del flow torna com\'è; i guasti del flow hanno il loro esito', async () => {
  const env = ambiente();
  const gia = flowFinto(() => new Response('{"esito":"gia_presente"}', { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } }));
  const r = await ponte(env, 'bolle', gia).gestisci(bolla('Paolo Sanzarello'));
  assert.deepEqual([r.stato, r.testo, r.tipo], [200, '{"esito":"gia_presente"}', 'application/json; charset=utf-8']);
  const sessione = flowFinto(() => new Response('{"urlCaricamento":"https://graph.esempio.invalid/sessione","dimensioneBlocco":10485760}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
  const p = await ponte(env, 'foto', sessione).gestisci(bolla('Paolo Sanzarello', { azione: 'preparaCaricamento' }));
  assert.equal(JSON.parse(p.testo).urlCaricamento, 'https://graph.esempio.invalid/sessione');
  const vuota = await ponte(env, 'bolle', flowFinto()).gestisci(bolla('Paolo Sanzarello'));
  assert.deepEqual([vuota.stato, vuota.testo], [202, '']);
  const casi = [
    [() => new Response('', { status: 401 }), 502, 'flow_rifiuta_token'],
    [() => new Response('', { status: 404 }), 502, 'flow_non_trovato'],
    [() => { throw new TypeError('fetch failed'); }, 502, 'flow_non_raggiungibile'],
  ];
  for (const [rispondi, stato, esito] of casi) {
    const x = await ponte(env, 'bolle', flowFinto(rispondi)).gestisci(bolla('Paolo Sanzarello'));
    assert.deepEqual([x.stato, x.corpo.esito], [stato, esito]);
  }
  // Un flow che non risponde: il ponte smette di aspettare (qui dopo 50 ms).
  const appeso = flowFinto((url, o) => new Promise((_, no) => o.signal.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { name: 'AbortError' })))));
  const s = await ponte(env, 'bolle', appeso, { scadenzaMs: 50 }).gestisci(bolla('Paolo Sanzarello'));
  assert.deepEqual([s.stato, s.corpo.esito], [504, 'flow_scaduto']);
  // Un 500 del flow torna com'è: è il flow, e l'app lo dice come prima.
  const cinquecento = await ponte(env, 'bolle', flowFinto(() => new Response('', { status: 502 }))).gestisci(bolla('Paolo Sanzarello'));
  assert.equal(cinquecento.stato, 502);
  assert.equal(cinquecento.corpo, undefined);
});

test('senza identità: senza firma passa, con la firma 500 errore_identita', async () => {
  const env = ambiente();
  const C = nuovoDispositivo('C');
  await registra(env, C, 'paolo-sanzarello');
  const flow = flowFinto();
  assert.equal((await ponte(null, 'bolle', flow).gestisci(bolla('Paolo Sanzarello'))).stato, 202);
  const r = await ponte(null, 'bolle', flow).gestisci(firmaInvio(C, bolla('Paolo Sanzarello'), 'bolle'));
  assert.deepEqual([r.stato, r.corpo.esito], [500, 'errore_identita']);
  assert.equal(flow.ricevuti.length, 1);
});

// index.js non si carica qui (vuole @azure/functions, che c'è solo su Azure):
// se ne legge il testo, così una route o un nome d'impostazione persi fanno rosso.
test('index.js: le route bolle e foto e i quattro nomi delle impostazioni', async () => {
  const testo = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(testo, /for \(const servizio of SERVIZI_PONTE\)/);
  assert.match(testo, /route: servizio/);
  assert.match(testo, /const prefisso = `PONTE_\$\{servizio\.toUpperCase\(\)\}_FLOW`/);
  assert.match(testo, /process\.env\[`\$\{prefisso\}_URL`\]/);
  assert.match(testo, /process\.env\[`\$\{prefisso\}_TOKEN`\]/);
  assert.match(testo, /PONTE_BOLLE_FLOW_URL, PONTE_BOLLE_FLOW_TOKEN, PONTE_FOTO_FLOW_URL, PONTE_FOTO_FLOW_TOKEN/);
  assert.deepEqual(SERVIZI_PONTE, ['bolle', 'foto']);
});

test('una foto da 8 MB firmata arriva al flow identica', async () => {
  const env = ambiente();
  const C = nuovoDispositivo('C');
  await registra(env, C, 'paolo-sanzarello');
  const flow = flowFinto();
  const contenuto = crypto.randomBytes(8 * 1048576).toString('base64');
  const r = await ponte(env, 'foto', flow).gestisci(firmaInvio(C, bolla('Paolo Sanzarello', { contenutoBase64: contenuto }), 'foto'));
  assert.equal(r.stato, 202);
  const arrivato = flow.ricevuti[0].corpo.contenutoBase64;
  assert.equal(crypto.createHash('sha256').update(arrivato).digest('hex'), crypto.createHash('sha256').update(contenuto).digest('hex'));
});
