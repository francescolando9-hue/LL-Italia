// Correzione degli accessi, 0.66.0 (decisione di Francesco del 12/12/2026:
// «Correggere adesso»). Due difetti riscontrati su main 6813a51:
//   1. il link d'invito portava la chiave delle funzioni e il codice di accesso;
//   2. le letture firmate di `segnalazioni-elenco` non controllavano il modulo.
// Funzioni vere su tabelle e archivio in memoria; dispositivi finti con chiavi
// P-256 generate qui; persone INVENTATE (nessuna persona della semina).
//
// PREVISIONE, scritta prima di girarlo:
//  (a) interruttore «Solo dispositivi registrati» acceso: un dispositivo senza
//      firma non legge niente — elenco, storia, storico, foto, destinatari,
//      notifiche: 6 letture, 6 × 401 `solo_registrati`. Con l'interruttore
//      spento la stessa lettura senza firma passa (200), come prima.
//  (b) «Bruno» ha solo Bolle (come il Telefono aziendale): elenco, storia,
//      destinatari, foto di una segnalazione e iscrizione alle notifiche → 5 ×
//      403 `modulo_spento` con `modulo: 'segnalazioni'`; foto del cantiere e
//      storico delle foto → 403 con `modulo: 'foto'`; il SUO storico delle
//      bolle → 200 con le sue 2 righe (non la riga dell'altro dispositivo); lo
//      storico delle bolle con l'id di un altro dispositivo → 403
//      `storico_di_altro_dispositivo`; chiave delle notifiche e «togli» → 200.
//      «Carla» ha solo Segnalazioni: elenco, storia, destinatari 200; storico
//      delle bolle 403 `modulo: 'bolle'`. «Dario» ha Foto e Segnalazioni: foto
//      del cantiere 200, storico delle foto 200.
//  (c) riscatto senza chiave né codice: un invito valido → 200, registrato a
//      nome della persona, e nella risposta `collegamento` con la chiave e il
//      codice; un secondo dispositivo con lo stesso invito → 409 `invito_usato`
//      SENZA collegamento; scaduto → 410 senza collegamento; inventato → 404;
//      lo stesso dispositivo che ripete (risposta persa) → 200 `gia_abilitato`
//      CON collegamento, anche dopo 16 minuti e dopo un giorno (rilettura,
//      punto 3: nessun limite di tempo); impostazione della
//      chiave assente → 503 `riscatto_non_configurato` e l'invito NON è
//      consumato (dopo, configurato, lo stesso invito passa); firma sbagliata →
//      401 `firma_non_valida`; un'azione diversa da `accetta` → 400; oltre 20
//      richieste in un minuto → 429 `troppi_tentativi` senza leggere tabelle,
//      e un minuto dopo si riparte; nel registro della funzione un rigo per
//      tentativo, mai il segreto.
//  (d) un dispositivo già registrato con chiave e codice salvati continua a
//      funzionare: `stato` 200, lettura firmata col codice 200, `accetta` dalla
//      funzione `accesso` (app di prima, con il codice) registra ancora un
//      dispositivo nuovo, e la sua risposta NON porta il collegamento.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaAccesso, SCADENZA_INVITO_MS, RISCATTI_AL_MINUTO } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaMemoria } from '../src/memoria.js';
import { leggi, moduloDellaLettura } from '../src/regole.js';

const TOKEN = 'LLI-SEGN-collaudo-0660-accessi';
const CHIAVE = 'chiave-delle-funzioni-di-collaudo-0660==';
let orologio = Date.UTC(2026, 11, 12, 14, 0, 0);

function nuovoDispositivo(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}
const firma = (dev, d) => crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
const nonce = () => crypto.randomBytes(16).toString('base64url');

// Una richiesta alla funzione `accesso` (col codice) o al riscatto (senza).
function richiesta(dev, azione, parametri = {}, { conToken = true } = {}) {
  const d = { ...(conToken ? { token: TOKEN } : {}), azione, impronta: dev.impronta, istante: orologio, nonce: nonce(), parametri };
  d.firma = firma(dev, d);
  if (azione === 'chiedi' || azione === 'accetta') d.chiavePubblica = dev.spki;
  return d;
}
// Una lettura firmata come la firma l'app (core/accesso.js, conFirma).
function lettura(dev, corpo) {
  const { token, ...parametri } = corpo;
  void token;
  const f = { impronta: dev.impronta, istante: orologio, nonce: nonce() };
  f.firma = firma(dev, { ...f, azione: 'segnalazioni-elenco', parametri });
  return { ...corpo, firmaDispositivo: f };
}

async function ambiente({ chiave = CHIAVE } = {}) {
  const dispositivi = creaTelefoniInMemoria();
  const gestione = creaTabellaInMemoria();
  const F = nuovoDispositivo('F');
  void dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    personeIniziali: [], dispositivi, persone: creaTabellaInMemoria(), gestione, senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => orologio,
  });
  const log = [];
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => orologio, collegamento: { chiave } });
  const fai = (dev, azione, p) => accesso.gestisci(richiesta(dev, azione, p));
  const riscatta = (dev, p, opz = {}) => accesso.riscatta(opz.d || richiesta(dev, 'accetta', p, { conToken: false }), { accesso: t => log.push(t) });
  const persona = async (nome, moduli, ruoli, tipo = 'persona') => {
    const r = await fai(F, 'persona', { nome, ufficio: '', tipo, moduli, ruoli });
    assert.equal(r.corpo.esito, 'ok', JSON.stringify(r.corpo));
    return r.corpo.persona.id;
  };
  const archivio = creaMemoria();
  return { identita, accesso, gestione, dispositivi, F, fai, riscatta, persona, archivio, log };
}

// Registra `dev` per la persona `id` come fa il gestionale (chiedi + abilita).
async function registra(env, dev, id) {
  const c = await env.fai(dev, 'chiedi', { nome: `Telefono ${dev.id}`, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0660` });
  assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
  const a = await env.fai(env.F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona: id });
  assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
}

const segnalazioneDiProva = archivio => archivio.creaSegnalazione({
  IdSegnalazione: 'seg-prova-0660', Commessa: 'MNG', Testo: 'Prova', Titolo: 'Prova', Stato: 'Aperta', ApertaDa: 'Carla Collaudo', ToccaA: 'Carla Collaudo',
});

// Le letture che un dispositivo può chiedere, col modulo che serve a ciascuna.
const LETTURE = idDispositivo => ({
  elenco: { modulo: 'segnalazioni', corpo: { token: TOKEN, operatore: 'x' } },
  storia: { modulo: 'segnalazioni', corpo: { token: TOKEN, idSegnalazione: 'seg-prova-0660' } },
  destinatari: { modulo: 'segnalazioni', corpo: { token: TOKEN, destinatari: true } },
  fotoSegnalazione: { modulo: 'segnalazioni', corpo: { token: TOKEN, foto: 'segnalazione', idSegnalazione: 'seg-prova-0660' } },
  iscriviNotifiche: { modulo: 'segnalazioni', corpo: { token: TOKEN, notifiche: 'iscrivi', idDispositivo } },
  fotoCantiere: { modulo: 'foto', corpo: { token: TOKEN, foto: 'cantiere', commessa: 'MNG' } },
  storicoFoto: { modulo: 'foto', corpo: { token: TOKEN, storico: 'foto', idDispositivo } },
  storicoBolle: { modulo: 'bolle', corpo: { token: TOKEN, storico: 'bolle', idDispositivo } },
});

test('il modulo di ogni lettura: la tabella del codice', () => {
  const casi = Object.entries(LETTURE('disp-x-0660')).map(([nome, l]) => [nome, moduloDellaLettura(l.corpo), l.modulo]);
  for (const [nome, ricavato, atteso] of casi) assert.equal(ricavato, atteso, nome);
  assert.equal(moduloDellaLettura({ notifiche: 'chiave' }), '');
  assert.equal(moduloDellaLettura({ notifiche: 'togli' }), '');
  assert.equal(moduloDellaLettura({ storico: 'altro' }), '', 'un valore sconosciuto non chiede un modulo: risponde il 400 della lettura');
});

test('(a) interruttore acceso: senza firma non si legge niente; spento, come prima', async () => {
  const env = await ambiente();
  await segnalazioneDiProva(env.archivio);
  const corpi = Object.values(LETTURE('disp-z-0660')).map(l => l.corpo).filter(c => !c.storico || c.storico === 'bolle').slice(0, 6);
  assert.equal(corpi.length, 6);
  assert.equal((await env.fai(env.F, 'interruttore', { acceso: true })).corpo.esito, 'ok');
  const esiti = [];
  for (const c of corpi) {
    const r = await leggi(c, env.archivio, { token: TOKEN, identita: env.identita, ora: new Date(orologio) });
    esiti.push(`${r.stato} ${r.corpo.esito}`);
  }
  assert.deepEqual(esiti, Array(6).fill('401 solo_registrati'));
  // L'interruttore si rilegge al più ogni minuto: si sposta l'orologio.
  assert.equal((await env.fai(env.F, 'interruttore', { acceso: false })).corpo.esito, 'ok');
  const libero = await leggi(corpi[0], env.archivio, { token: TOKEN, identita: env.identita, ora: new Date(orologio) });
  assert.deepEqual([libero.stato, libero.corpo.modalita], [200, 'elenco']);
});

test('(b) ogni lettura firmata controlla il modulo; lo storico solo del proprio dispositivo', async () => {
  const env = await ambiente();
  await segnalazioneDiProva(env.archivio);
  const ieri = new Date(orologio - 86400000);
  env.archivio.invii.bolle.push(
    { IdDispositivo: 'disp-B-0660', IdClient: 'bolla-1', Commessa: 'MNG', Created: ieri },
    { IdDispositivo: 'disp-B-0660', IdClient: 'bolla-2', Commessa: 'MNG', Created: ieri },
    { IdDispositivo: 'disp-altro-0660', IdClient: 'bolla-3', Commessa: 'MNG', Created: ieri },
  );
  // Operatore = Dario: con la firma le «Ultime foto del cantiere» oggi danno solo
  // quelle della persona del dispositivo (chiFirma scrive sempre `operatore`;
  // comportamento di prima della 0.66.0, segnalato nel ritorno, non toccato qui).
  env.archivio.invii.foto.push({ IdDispositivo: 'disp-D-0660', IdClient: 'foto-1', Commessa: 'MNG', Operatore: 'Dario Collaudo', Created: ieri });
  const bruno = await env.persona('Bruno Collaudo', ['bolle'], ['firma'], 'servizio');
  const carla = await env.persona('Carla Collaudo', ['segnalazioni'], ['riceve']);
  const dario = await env.persona('Dario Collaudo', ['foto', 'segnalazioni'], ['firma', 'riceve']);
  const B = nuovoDispositivo('B');
  const C = nuovoDispositivo('C');
  const D = nuovoDispositivo('D');
  await registra(env, B, bruno);
  await registra(env, C, carla);
  await registra(env, D, dario);
  const leggiCome = (dev, corpo) => leggi(lettura(dev, corpo), env.archivio, { token: TOKEN, identita: env.identita, ora: new Date(orologio) });

  // Bruno: solo Bolle.
  const lb = LETTURE('disp-B-0660');
  const rifiutiB = {};
  for (const nome of ['elenco', 'storia', 'destinatari', 'fotoSegnalazione', 'iscriviNotifiche', 'fotoCantiere', 'storicoFoto']) {
    const r = await leggiCome(B, lb[nome].corpo);
    rifiutiB[nome] = `${r.stato} ${r.corpo.esito} ${r.corpo.modulo}`;
  }
  assert.deepEqual(rifiutiB, {
    elenco: '403 modulo_spento segnalazioni',
    storia: '403 modulo_spento segnalazioni',
    destinatari: '403 modulo_spento segnalazioni',
    fotoSegnalazione: '403 modulo_spento segnalazioni',
    iscriviNotifiche: '403 modulo_spento segnalazioni',
    fotoCantiere: '403 modulo_spento foto',
    storicoFoto: '403 modulo_spento foto',
  });
  const suo = await leggiCome(B, lb.storicoBolle.corpo);
  assert.equal(suo.stato, 200, JSON.stringify(suo.corpo));
  assert.deepEqual(suo.corpo.righe.map(r => r.idClient).sort(), ['bolla-1', 'bolla-2']);
  const altrui = await leggiCome(B, { ...lb.storicoBolle.corpo, idDispositivo: 'disp-altro-0660' });
  assert.deepEqual([altrui.stato, altrui.corpo.esito], [403, 'storico_di_altro_dispositivo']);
  assert.ok(!JSON.stringify(altrui.corpo).includes('bolla-3'));
  for (const n of ['chiave', 'togli']) {
    const r = await leggiCome(B, { token: TOKEN, notifiche: n, idDispositivo: 'disp-B-0660' });
    assert.equal(r.stato, 200, `notifiche ${n}: ${JSON.stringify(r.corpo)}`);
  }

  // Carla: solo Segnalazioni.
  const lc = LETTURE('disp-C-0660');
  for (const nome of ['elenco', 'storia', 'destinatari']) {
    const r = await leggiCome(C, lc[nome].corpo);
    assert.equal(r.stato, 200, `${nome}: ${JSON.stringify(r.corpo)}`);
  }
  const bolleCarla = await leggiCome(C, lc.storicoBolle.corpo);
  assert.deepEqual([bolleCarla.stato, bolleCarla.corpo.esito, bolleCarla.corpo.modulo], [403, 'modulo_spento', 'bolle']);

  // Dario: Foto e Segnalazioni.
  const ld = LETTURE('disp-D-0660');
  const fc = await leggiCome(D, ld.fotoCantiere.corpo);
  assert.deepEqual([fc.stato, fc.corpo.foto, fc.corpo.totale], [200, 'cantiere', 1], JSON.stringify(fc.corpo));
  const sf = await leggiCome(D, ld.storicoFoto.corpo);
  assert.deepEqual([sf.stato, sf.corpo.righe.length], [200, 1], JSON.stringify(sf.corpo));
});

test('(c) riscatto senza chiave né codice: collegamento solo con invito valido, una volta, ripetibile dallo stesso dispositivo', async () => {
  const env = await ambiente();
  const mario = await env.persona('Mario Rossi', ['bolle', 'foto'], ['firma']);
  const invita = async () => (await env.fai(env.F, 'invita', { persona: mario })).corpo;
  const parametri = (dev, invito) => ({ invito, nome: `Telefono ${dev.id}`, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0660` });

  const i = await invita();
  const N = nuovoDispositivo('N');
  const ok = await env.riscatta(N, parametri(N, i.invito));
  assert.deepEqual([ok.stato, ok.corpo.esito, ok.corpo.persona], [200, 'ok', 'Mario Rossi'], JSON.stringify(ok.corpo));
  assert.deepEqual(ok.corpo.collegamento, { chiave: CHIAVE, token: TOKEN });
  const stato = await env.fai(N, 'stato');
  assert.deepEqual([stato.corpo.registrato, stato.corpo.persona.nome], [true, 'Mario Rossi']);

  const N2 = nuovoDispositivo('N2');
  const due = await env.riscatta(N2, parametri(N2, i.invito));
  assert.deepEqual([due.stato, due.corpo.esito, due.corpo.collegamento], [409, 'invito_usato', undefined]);

  // Risposta persa: lo stesso dispositivo ripete → di nuovo, senza limite di tempo.
  orologio += 5 * 60 * 1000;
  const ripete = await env.riscatta(N, parametri(N, i.invito));
  assert.deepEqual([ripete.stato, ripete.corpo.esito, ripete.corpo.collegamento], [200, 'gia_abilitato', { chiave: CHIAVE, token: TOKEN }]);
  orologio += 11 * 60 * 1000;
  const tardi = await env.riscatta(N, parametri(N, i.invito));
  assert.deepEqual([tardi.stato, tardi.corpo.esito, tardi.corpo.collegamento], [200, 'gia_abilitato', { chiave: CHIAVE, token: TOKEN }]);
  orologio += 24 * 60 * 60 * 1000;
  const giorno = await env.riscatta(N, parametri(N, i.invito));
  assert.deepEqual([giorno.stato, giorno.corpo.esito, giorno.corpo.collegamento], [200, 'gia_abilitato', { chiave: CHIAVE, token: TOKEN }]);
  // L'altro dispositivo, anche dopo, con lo stesso invito: niente.
  const dueTardi = await env.riscatta(N2, parametri(N2, i.invito));
  assert.deepEqual([dueTardi.stato, dueTardi.corpo.esito, dueTardi.corpo.collegamento], [409, 'invito_usato', undefined]);

  // Un altro dispositivo registrato che usa un invito non suo: niente.
  const j = await invita();
  const giaReg = await env.riscatta(N, parametri(N, j.invito));
  assert.deepEqual([giaReg.corpo.esito, giaReg.corpo.collegamento], ['gia_abilitato', undefined]);

  const scaduto = await invita();
  orologio += SCADENZA_INVITO_MS + 60 * 1000;
  const S = nuovoDispositivo('S');
  const sc = await env.riscatta(S, parametri(S, scaduto.invito));
  assert.deepEqual([sc.stato, sc.corpo.esito, sc.corpo.collegamento], [410, 'invito_scaduto', undefined]);

  const G = nuovoDispositivo('G');
  const finto = await env.riscatta(G, parametri(G, crypto.randomBytes(32).toString('base64url')));
  assert.deepEqual([finto.stato, finto.corpo.esito, finto.corpo.collegamento], [404, 'invito_non_valido', undefined]);

  // Firma sbagliata (firmata da un'altra chiave), azione diversa.
  const k = await invita();
  const H = nuovoDispositivo('H');
  const altra = nuovoDispositivo('altra');
  const d = richiesta(H, 'accetta', parametri(H, k.invito), { conToken: false });
  d.firma = firma(altra, d);
  const firmaCattiva = await env.riscatta(H, null, { d });
  assert.deepEqual([firmaCattiva.stato, firmaCattiva.corpo.esito], [401, 'firma_non_valida']);
  const statoNo = await env.accesso.riscatta(richiesta(H, 'stato', {}, { conToken: false }));
  assert.deepEqual([statoNo.stato, statoNo.corpo.esito], [400, 'payload_incompleto']);
  // L'invito k è ancora buono: la firma cattiva non l'ha consumato.
  const buono = await env.riscatta(H, parametri(H, k.invito));
  assert.equal(buono.corpo.esito, 'ok', JSON.stringify(buono.corpo));

  // Il registro della funzione: un rigo per tentativo, mai un segreto.
  const segreti = [i.invito, j.invito, scaduto.invito, k.invito];
  assert.ok(env.log.length >= 9, `${env.log.length} righe`);
  assert.ok(env.log.every(r => segreti.every(s => !r.includes(s)) && !r.includes(CHIAVE) && !r.includes(TOKEN)), env.log.join(' | '));
  assert.ok(env.log.some(r => /^riscatto ok con collegamento dispositivo /.test(r)) && env.log.some(r => /^riscatto invito_usato /.test(r)), env.log.join(' | '));
});

test('(c) senza la chiave nelle impostazioni: 503 e l\'invito resta buono', async () => {
  const env = await ambiente({ chiave: '' });
  const mario = await env.persona('Mario Rossi', ['bolle'], ['firma']);
  const i = (await env.fai(env.F, 'invita', { persona: mario })).corpo;
  const N = nuovoDispositivo('N');
  const p = { invito: i.invito, nome: 'Telefono N', tipo: 'telefono', idDispositivo: 'disp-N-0660' };
  const r = await env.riscatta(N, p);
  assert.deepEqual([r.stato, r.corpo.esito], [503, 'riscatto_non_configurato']);
  assert.equal(await env.gestione.leggi('inviti-usati', i.id), null, 'invito non consumato');
  assert.equal((await env.fai(N, 'stato')).corpo.esito, 'telefono_sconosciuto', 'dispositivo non scritto');
  // Configurata (istanza nuova della funzione), lo stesso invito passa.
  const configurato = creaAccesso({ identita: env.identita, token: TOKEN, ora: () => orologio, collegamento: { chiave: CHIAVE } });
  const ok = await configurato.riscatta(richiesta(N, 'accetta', p, { conToken: false }));
  assert.deepEqual([ok.corpo.esito, ok.corpo.collegamento && ok.corpo.collegamento.chiave], ['ok', CHIAVE]);
});

test('(c) oltre il tetto di richieste al minuto: 429 senza leggere tabelle, poi si riparte', async () => {
  const env = await ambiente();
  let letture = 0;
  const vera = env.identita.verifica;
  env.identita.verifica = async (...a) => { letture += 1; return vera(...a); };
  const X = nuovoDispositivo('X');
  const esiti = [];
  for (let n = 0; n < RISCATTI_AL_MINUTO + 3; n += 1) {
    esiti.push((await env.riscatta(X, { invito: crypto.randomBytes(32).toString('base64url'), nome: 'Telefono X', tipo: 'telefono', idDispositivo: 'disp-X-0660' })).stato);
  }
  assert.equal(RISCATTI_AL_MINUTO, 20);
  assert.deepEqual(esiti.slice(0, 20), Array(20).fill(404));
  assert.deepEqual(esiti.slice(20), [429, 429, 429]);
  assert.equal(letture, 20, 'le tre richieste di troppo non arrivano alla firma né alle tabelle');
  orologio += 61 * 1000;
  const dopo = await env.riscatta(X, { invito: crypto.randomBytes(32).toString('base64url'), nome: 'Telefono X', tipo: 'telefono', idDispositivo: 'disp-X-0660' });
  assert.equal(dopo.stato, 404);
});

test('(d) un dispositivo già registrato, con chiave e codice salvati, continua a funzionare', async () => {
  const env = await ambiente();
  await segnalazioneDiProva(env.archivio);
  const elena = await env.persona('Elena Collaudo', ['bolle', 'foto', 'segnalazioni'], ['firma', 'apre', 'riceve']);
  const E = nuovoDispositivo('E');
  await registra(env, E, elena);
  // Quello che fa ogni giorno, col codice salvato: stato, elenco firmato, storico.
  const s = await env.fai(E, 'stato');
  assert.deepEqual([s.stato, s.corpo.registrato], [200, true]);
  const el = await leggi(lettura(E, { token: TOKEN, operatore: 'x' }), env.archivio, { token: TOKEN, identita: env.identita, ora: new Date(orologio) });
  assert.deepEqual([el.stato, el.corpo.modalita, el.corpo.segnalazioni.length], [200, 'elenco', 1]);
  const st = await leggi(lettura(E, { token: TOKEN, storico: 'bolle', idDispositivo: 'disp-E-0660' }), env.archivio, { token: TOKEN, identita: env.identita, ora: new Date(orologio) });
  assert.deepEqual([st.stato, st.corpo.modalita], [200, 'storico']);
  // L'app di prima (0.65.x) riscatta dalla funzione `accesso`, con chiave e
  // codice presi dal link: funziona ancora, e non riceve il collegamento.
  const i = (await env.fai(env.F, 'invita', { persona: elena })).corpo;
  const V = nuovoDispositivo('V');
  const vecchia = await env.fai(V, 'accetta', { invito: i.invito, nome: 'Telefono V', tipo: 'telefono', idDispositivo: 'disp-V-0660' });
  assert.deepEqual([vecchia.stato, vecchia.corpo.esito, vecchia.corpo.collegamento], [200, 'ok', undefined]);
});
