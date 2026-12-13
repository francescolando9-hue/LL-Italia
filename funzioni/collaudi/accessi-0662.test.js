// Accessi 0.66.2 (decisioni di Francesco del 13/12/2026): la ripresa firmata
// del collegamento (`rinnova` sulla funzione senza chiave), le ultime foto del
// cantiere di tutti per chi ha Foto, i dati tecnici del dispositivo.
// Funzioni vere su tabelle e archivio in memoria; dispositivi finti con chiavi
// P-256 generate qui; persone INVENTATE.
//
// PREVISIONE, scritta prima di girarlo:
//  (a) un dispositivo registrato (persona attiva) chiede `rinnova` senza
//      codice: 200 con `collegamento` = { chiave, token } delle impostazioni;
//      nella sua riga Sistema «Android 14», Browser «Chrome 131», DallaHome
//      true, UltimoUso e Rinnovato; nel registro della funzione «rinnovo ok
//      con collegamento dispositivo …», senza chiave né codice.
//  (b) sconosciuto, in attesa, revocato, persona disattivata, abilitato senza
//      persona, firma di un'altra chiave: 6 risposte IDENTICHE, 403
//      { esito: 'rinnovo_rifiutato' }, nessuna con `collegamento`.
//  (c) istante fuori finestra → 401 `istante_fuori_finestra`; la stessa
//      richiesta due volte → la seconda 401 `nonce_ripetuto`; senza chiave
//      nelle impostazioni → 503 `riscatto_non_configurato` senza leggere
//      tabelle; un'azione diversa da `accetta` e `rinnova` → 400.
//  (d) il tetto al minuto è comune a riscatto e ripresa: 15 riscatti + 5
//      riprese passano alla firma, la 21ª richiesta (ripresa) → 429, senza
//      leggere tabelle.
//  (e) il cambio: funzioni ripartite con chiave e codice nuovi; il codice
//      vecchio → 401 `token_non_valido`; `rinnova` → il collegamento nuovo; col
//      codice nuovo `stato` → 200 registrato.
//  (f) dati tecnici: 9 casi di `ambienteDa` (validi, lunghi 31, con «<», non
//      testo, dallaHome non booleano, vuoto) secondo la tabella; `chiedi` con
//      dati tecnici guasti resta `in_attesa` e la riga non li ha; con dati
//      buoni `elenco` li riporta (sistema, browser, dallaHome) sulla richiesta
//      e, dopo il riscatto di un invito, sul dispositivo della persona.
//  (g) «Ultime foto del cantiere» (3 foto in MNG: 2 di Dario, 1 di Elena):
//      Dario, firmato, senza «Solo le mie» → 3 (prima della correzione: 2);
//      con «Solo le mie» (operatore qualsiasi) → 2, `operatore` = la sua
//      firma; Elena → 3; Bruno, senza Foto → 403 `modulo_spento` foto;
//      senza firma, interruttore spento → 3.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaAccesso, RISCATTI_AL_MINUTO, ambienteDa } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaMemoria } from '../src/memoria.js';
import { leggi } from '../src/regole.js';

const TOKEN = 'LLI-SEGN-collaudo-0662-accessi-vecchio';
const CHIAVE = 'chiave-delle-funzioni-di-collaudo-0662==';
const TOKEN_NUOVO = 'LLI-SEGN-collaudo-0662-accessi-nuovo';
const CHIAVE_NUOVA = 'chiave-nuova-delle-funzioni-collaudo-0662';
const AMBIENTE = { sistema: 'Android 14', browser: 'Chrome 131', dallaHome: true };
let orologio = Date.UTC(2026, 11, 13, 9, 0, 0);

function nuovoDispositivo(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}
const firma = (dev, d) => crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
const nonce = () => crypto.randomBytes(16).toString('base64url');

function richiesta(dev, azione, parametri = {}, { token = TOKEN, istante = orologio } = {}) {
  const d = { ...(token ? { token } : {}), azione, impronta: dev.impronta, istante, nonce: nonce(), parametri };
  d.firma = firma(dev, d);
  if (azione === 'chiedi' || azione === 'accetta') d.chiavePubblica = dev.spki;
  return d;
}
function lettura(dev, corpo) {
  const { token, ...parametri } = corpo;
  void token;
  const f = { impronta: dev.impronta, istante: orologio, nonce: nonce() };
  f.firma = firma(dev, { ...f, azione: 'segnalazioni-elenco', parametri });
  return { ...corpo, firmaDispositivo: f };
}

function ambiente({ chiave = CHIAVE, token = TOKEN } = {}) {
  const dispositivi = creaTelefoniInMemoria();
  const gestione = creaTabellaInMemoria();
  const F = nuovoDispositivo('F');
  void dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    personeIniziali: [], dispositivi, persone: creaTabellaInMemoria(), gestione, senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => orologio,
  });
  const log = [];
  const crea = (c, t) => creaAccesso({ identita, token: t, ora: () => orologio, collegamento: { chiave: c } });
  const env = { identita, dispositivi, gestione, F, log, accesso: crea(chiave, token) };
  env.riparti = (c, t) => { env.accesso = crea(c, t); };
  env.fai = (dev, azione, p, opz) => env.accesso.gestisci(richiesta(dev, azione, p, opz));
  env.senzaChiave = d => env.accesso.riscatta(d, { accesso: t => log.push(t) });
  env.rinnova = (dev, p = { ambiente: AMBIENTE }, opz = {}) => env.senzaChiave(richiesta(dev, 'rinnova', p, { token: '', ...opz }));
  env.persona = async (nome, moduli, ruoli, tipo = 'persona') => {
    const r = await env.fai(F, 'persona', { nome, ufficio: '', tipo, moduli, ruoli });
    assert.equal(r.corpo.esito, 'ok', JSON.stringify(r.corpo));
    return r.corpo.persona.id;
  };
  env.registra = async (dev, id, ambienteChiesto) => {
    const c = await env.fai(dev, 'chiedi', { nome: `Telefono ${dev.id}`, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0662`, ...(ambienteChiesto ? { ambiente: ambienteChiesto } : {}) });
    assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
    const a = await env.fai(F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona: id });
    assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
  };
  env.riga = async dev => env.dispositivi.leggi(dev.impronta);
  return env;
}

test('(a) un dispositivo registrato riprende chiave e codice, coi suoi dati tecnici', async () => {
  const env = ambiente();
  const mario = await env.persona('Mario Collaudo', ['bolle', 'foto'], ['firma']);
  const M = nuovoDispositivo('M');
  await env.registra(M, mario);
  orologio += 60 * 1000;
  const r = await env.rinnova(M);
  assert.deepEqual([r.stato, r.corpo], [200, { esito: 'ok', collegamento: { chiave: CHIAVE, token: TOKEN } }]);
  const riga = await env.riga(M);
  assert.deepEqual([riga.Sistema, riga.Browser, riga.DallaHome], ['Android 14', 'Chrome 131', true]);
  assert.equal(riga.UltimoUso, new Date(orologio).toISOString());
  assert.equal(riga.Rinnovato, new Date(orologio).toISOString());
  assert.equal(riga.AmbienteIl, new Date(orologio).toISOString());
  assert.equal(env.log.length, 1);
  assert.match(env.log[0], /^rinnovo ok con collegamento dispositivo [A-Za-z0-9_-]{8}$/);
  assert.ok(!env.log[0].includes(CHIAVE) && !env.log[0].includes(TOKEN));
});

test('(b) sconosciuto, in attesa, revocato, persona disattivata, senza persona, firma altrui: lo stesso rifiuto', async () => {
  const env = ambiente();
  const carla = await env.persona('Carla Collaudo', ['bolle'], ['firma']);
  const dino = await env.persona('Dino Collaudo', ['bolle'], ['firma']);
  const S = nuovoDispositivo('S'); // mai visto
  const A = nuovoDispositivo('A'); // in attesa
  assert.equal((await env.fai(A, 'chiedi', { nome: 'Telefono A', tipo: 'telefono', idDispositivo: 'disp-A-0662' })).corpo.esito, 'in_attesa');
  const R = nuovoDispositivo('R'); // revocato
  await env.registra(R, carla);
  assert.equal((await env.fai(env.F, 'revoca', { dispositivo: R.impronta })).corpo.esito, 'ok');
  const D = nuovoDispositivo('D'); // persona disattivata
  await env.registra(D, dino);
  assert.equal((await env.fai(env.F, 'persona', { id: dino, nome: 'Dino Collaudo', ufficio: '', tipo: 'persona', moduli: ['bolle'], ruoli: ['firma'], attiva: false })).corpo.esito, 'ok');
  const V = nuovoDispositivo('V'); // abilitato senza persona (veniva dallo Stato fatture)
  await env.dispositivi.scrivi('abilitati', V.impronta, { ChiavePubblica: V.spki, Nome: 'Telefono V', Abilitato: '2026-11-01T09:00:00.000Z' });
  const C = nuovoDispositivo('C'); // registrato, ma la richiesta la firma un'altra chiave
  await env.registra(C, carla);
  const altra = nuovoDispositivo('altra');
  const dAltra = richiesta(C, 'rinnova', { ambiente: AMBIENTE }, { token: '' });
  dAltra.firma = firma(altra, dAltra);

  const esiti = [];
  for (const dev of [S, A, R, D, V]) esiti.push(await env.rinnova(dev));
  esiti.push(await env.senzaChiave(dAltra));
  assert.equal(esiti.length, 6);
  for (const r of esiti) assert.deepEqual([r.stato, r.corpo], [403, { esito: 'rinnovo_rifiutato' }]);
  assert.ok(env.log.every(l => /^rinnovo rinnovo_rifiutato dispositivo /.test(l)), env.log.join(' | '));
  // Nessun dato tecnico scritto per chi è rifiutato.
  assert.equal((await env.riga(R)).Sistema, undefined);
});

test('(c) finestra, nonce, configurazione, azione', async () => {
  const env = ambiente();
  const elena = await env.persona('Elena Collaudo', ['bolle'], ['firma']);
  const E = nuovoDispositivo('E');
  await env.registra(E, elena);
  const fuori = await env.rinnova(E, {}, { istante: orologio - 3 * 60 * 1000 });
  assert.deepEqual([fuori.stato, fuori.corpo.esito], [401, 'istante_fuori_finestra']);
  const d = richiesta(E, 'rinnova', {}, { token: '' });
  assert.equal((await env.senzaChiave(d)).stato, 200);
  const due = await env.senzaChiave(d);
  assert.deepEqual([due.stato, due.corpo.esito, due.corpo.collegamento], [401, 'nonce_ripetuto', undefined]);
  const az = await env.senzaChiave(richiesta(E, 'stato', {}, { token: '' }));
  assert.deepEqual([az.stato, az.corpo.esito, az.corpo.campo], [400, 'payload_incompleto', 'azione']);

  const senza = ambiente({ chiave: '' });
  let letture = 0;
  const vera = senza.identita.verifica;
  senza.identita.verifica = async (...a) => { letture += 1; return vera(...a); };
  const r = await senza.rinnova(nuovoDispositivo('X'));
  assert.deepEqual([r.stato, r.corpo.esito, letture], [503, 'riscatto_non_configurato', 0]);
});

test('(d) il tetto al minuto è comune a riscatto e ripresa', async () => {
  const env = ambiente();
  const elena = await env.persona('Elena Collaudo', ['bolle'], ['firma']);
  const E = nuovoDispositivo('E');
  await env.registra(E, elena);
  orologio += 2 * 60 * 1000; // un minuto pulito per il contatore
  let letture = 0;
  const vera = env.identita.verifica;
  env.identita.verifica = async (...a) => { letture += 1; return vera(...a); };
  const X = nuovoDispositivo('X');
  const stati = [];
  for (let n = 0; n < 15; n += 1) {
    stati.push((await env.senzaChiave(richiesta(X, 'accetta', { invito: crypto.randomBytes(32).toString('base64url'), nome: 'Telefono X', tipo: 'telefono', idDispositivo: 'disp-X-0662' }, { token: '' }))).stato);
  }
  for (let n = 0; n < 5; n += 1) stati.push((await env.rinnova(E)).stato);
  const oltre = await env.rinnova(E);
  assert.equal(RISCATTI_AL_MINUTO, 20);
  assert.deepEqual(stati, [...Array(15).fill(404), ...Array(5).fill(200)]);
  assert.deepEqual([oltre.stato, oltre.corpo.esito, oltre.corpo.collegamento], [429, 'troppi_tentativi', undefined]);
  assert.equal(letture, 20, 'la richiesta di troppo non arriva alla firma né alle tabelle');
  assert.equal(env.log[env.log.length - 1], 'rinnovo troppi_tentativi');
});

test('(e) il cambio di chiave e codice: il codice vecchio è rifiutato, la ripresa dà quello nuovo', async () => {
  const env = ambiente();
  const elena = await env.persona('Elena Collaudo', ['bolle', 'foto'], ['firma']);
  const E = nuovoDispositivo('E');
  await env.registra(E, elena);
  env.riparti(CHIAVE_NUOVA, TOKEN_NUOVO);
  const vecchio = await env.fai(E, 'stato');
  assert.deepEqual([vecchio.stato, vecchio.corpo.esito], [401, 'token_non_valido']);
  const r = await env.rinnova(E);
  assert.deepEqual(r.corpo.collegamento, { chiave: CHIAVE_NUOVA, token: TOKEN_NUOVO });
  const nuovo = await env.fai(E, 'stato', {}, { token: r.corpo.collegamento.token });
  assert.deepEqual([nuovo.stato, nuovo.corpo.registrato], [200, true]);
});

test('(f) i dati tecnici: validati, corti, mai un rifiuto della registrazione', async () => {
  const IL = '2026-12-13T09:00:00.000Z';
  const casi = [
    [AMBIENTE, { Sistema: 'Android 14', Browser: 'Chrome 131', DallaHome: true, AmbienteIl: IL }],
    [{ sistema: 'iOS 17.4', browser: 'Safari 17', dallaHome: false }, { Sistema: 'iOS 17.4', Browser: 'Safari 17', DallaHome: false, AmbienteIl: IL }],
    [{ sistema: ' Windows 11 ', browser: 'Edge 131' }, { Sistema: 'Windows 11', Browser: 'Edge 131', AmbienteIl: IL }],
    [{ sistema: 'A'.repeat(31), browser: 'Chrome 131' }, { Browser: 'Chrome 131', AmbienteIl: IL }],
    [{ sistema: 'Android <14>', browser: 'Chrome"131' }, {}],
    [{ sistema: 14, browser: ['Chrome'], dallaHome: 'si' }, {}],
    [{ dallaHome: true }, { DallaHome: true, AmbienteIl: IL }],
    [null, {}],
    ['Android 14', {}],
  ];
  assert.equal(casi.length, 9);
  for (const [dentro, atteso] of casi) assert.deepEqual(ambienteDa(dentro, IL), atteso, JSON.stringify(dentro));

  const env = ambiente();
  const G = nuovoDispositivo('G');
  const guasto = await env.fai(G, 'chiedi', { nome: 'Telefono G', tipo: 'telefono', idDispositivo: 'disp-G-0662', ambiente: { sistema: '<script>', browser: 'x'.repeat(200), dallaHome: 1 } });
  assert.equal(guasto.corpo.esito, 'in_attesa', JSON.stringify(guasto.corpo));
  const rg = await env.riga(G);
  assert.deepEqual([rg.Sistema, rg.Browser, rg.DallaHome, rg.AmbienteIl], [undefined, undefined, undefined, undefined]);

  const H = nuovoDispositivo('H');
  assert.equal((await env.fai(H, 'chiedi', { nome: 'Telefono H', tipo: 'telefono', idDispositivo: 'disp-H-0662', ambiente: AMBIENTE })).corpo.esito, 'in_attesa');
  const el = (await env.fai(env.F, 'elenco')).corpo;
  const h = el.inAttesa.find(x => x.dispositivo === H.impronta);
  assert.deepEqual([h.sistema, h.browser, h.dallaHome], ['Android 14', 'Chrome 131', true]);
  const g = el.inAttesa.find(x => x.dispositivo === G.impronta);
  assert.deepEqual([g.sistema, g.browser, g.dallaHome], ['', '', null]);

  // Riscatto di un invito con i dati tecnici: li ha il dispositivo della persona.
  const ivo = await env.persona('Ivo Collaudo', ['bolle'], ['firma']);
  const inv = (await env.fai(env.F, 'invita', { persona: ivo })).corpo;
  const I = nuovoDispositivo('I');
  const ri = await env.senzaChiave(richiesta(I, 'accetta', {
    invito: inv.invito, nome: 'Telefono I', tipo: 'telefono', idDispositivo: 'disp-I-0662', ambiente: { sistema: 'iOS 17.4', browser: 'Safari 17', dallaHome: false },
  }, { token: '' }));
  assert.equal(ri.corpo.esito, 'ok', JSON.stringify(ri.corpo));
  const el2 = (await env.fai(env.F, 'elenco')).corpo;
  const di = el2.persone.find(p => p.id === ivo).dispositivi[0];
  assert.deepEqual([di.sistema, di.browser, di.dallaHome], ['iOS 17.4', 'Safari 17', false]);
});

test('(g) le ultime foto del cantiere: di tutti per chi ha Foto, le sue con «Solo le mie»', async () => {
  const env = ambiente();
  const archivio = creaMemoria();
  const ieri = new Date(orologio - 86400000);
  archivio.invii.foto.push(
    { IdDispositivo: 'disp-D-0662', IdClient: 'foto-d1', Commessa: 'MNG', Operatore: 'Dario Collaudo', Created: ieri },
    { IdDispositivo: 'disp-D-0662', IdClient: 'foto-d2', Commessa: 'MNG', Operatore: 'Dario Collaudo', Created: ieri },
    { IdDispositivo: 'disp-E-0662', IdClient: 'foto-e1', Commessa: 'MNG', Operatore: 'Elena Collaudo', Created: ieri },
  );
  const dario = await env.persona('Dario Collaudo', ['foto'], ['firma']);
  const elena = await env.persona('Elena Collaudo', ['foto', 'bolle'], ['firma']);
  const bruno = await env.persona('Bruno Collaudo', ['bolle'], ['firma'], 'servizio');
  const D = nuovoDispositivo('D');
  const E = nuovoDispositivo('E');
  const B = nuovoDispositivo('B');
  await env.registra(D, dario);
  await env.registra(E, elena);
  await env.registra(B, bruno);
  const corpo = { token: TOKEN, foto: 'cantiere', commessa: 'MNG' };
  const leggiCome = (dev, c) => leggi(dev ? lettura(dev, c) : c, archivio, { token: TOKEN, identita: env.identita, ora: new Date(orologio) });

  const tutte = await leggiCome(D, corpo);
  assert.deepEqual([tutte.stato, tutte.corpo.totale, tutte.corpo.operatore], [200, 3, undefined], JSON.stringify(tutte.corpo));
  assert.deepEqual(tutte.corpo.righe.map(r => r.idClient).sort(), ['foto-d1', 'foto-d2', 'foto-e1']);
  const mie = await leggiCome(D, { ...corpo, operatore: 'Nome scritto a mano' });
  assert.deepEqual([mie.stato, mie.corpo.totale, mie.corpo.operatore], [200, 2, 'Dario Collaudo'], JSON.stringify(mie.corpo));
  const diElena = await leggiCome(E, corpo);
  assert.equal(diElena.corpo.totale, 3);
  const diBruno = await leggiCome(B, corpo);
  assert.deepEqual([diBruno.stato, diBruno.corpo.esito, diBruno.corpo.modulo], [403, 'modulo_spento', 'foto']);
  const libera = await leggiCome(null, corpo);
  assert.deepEqual([libera.stato, libera.corpo.totale], [200, 3]);
});
