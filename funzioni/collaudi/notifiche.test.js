// Notifiche a chi viene assegnata una segnalazione (dalla 0.48.0, specifica §3
// e §4). Il servizio push è finto; iscrizioni e segnalazioni in memoria.
//
// PREVISIONE: notifica a chi diventa «a chi tocca» all'apertura, al passaggio e
// alla riapertura, mai a chi fa il passo; niente per chiusura, foto e to do;
// 410 e 404 tolgono l'iscrizione, 500 no; un servizio che fallisce o non
// risponde non cambia la risposta del passo (200 ok, segnalazione scritta);
// senza chiavi niente invio e una riga nel registro; un'iscrizione riscritta
// non raddoppia; chiave, iscrizione e richieste sbagliate dalla funzione
// dell'elenco.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { riceviPasso as riceviPassoVero, leggi } from '../src/regole.js';
import { creaMemoria } from '../src/memoria.js';
import { creaNotifiche, destinatarioDi } from '../src/notifiche.js';
import { creaIscrizioniInMemoria } from '../src/tabelle.js';
import { generaChiaviVapid } from '../src/webpush.js';
import { identitaDiPrima } from './identita-di-prima.js';

// Dalla 0.63.0 (consegna §12) senza identità non chiude e non riapre nessuno:
// qui l'operatore è una persona registrata coi ruoli di prima (identita-di-prima.js).
const DI_PRIMA = identitaDiPrima();
const riceviPasso = (d, a, o = {}) => riceviPassoVero(d, a, { identita: DI_PRIMA, ...o });

const TOKEN = 'token-di-prova-lungo-abbastanza';
const CHIAVI = { ...generaChiaviVapid(), soggetto: 'mailto:app@example.invalid' };
let contatore = 0;
const id = () => `id-${String(++contatore).padStart(8, '0')}`;
const KEYS = { p256dh: 'BPx1aZ2bY3cX4dW5eV6fU7gT8hS9iR0jQ1kP2lO3mN4oM5', auth: 'aGVsbG9oZWxsb2hlbGxv' };

function ambiente({ risposta = () => 201, tetto = 300 } = {}) {
  const iscrizioni = creaIscrizioniInMemoria();
  const mandate = [];
  const registro = [];
  const notifiche = creaNotifiche({
    iscrizioni, chiavi: CHIAVI, tetto,
    registra: (passo, e) => registro.push(`${passo}: ${e.message}`),
    inviaPush: async (iscrizione, testo) => { mandate.push({ a: iscrizione.endpoint, messaggio: JSON.parse(testo) }); return risposta(iscrizione); },
  });
  return { iscrizioni, mandate, registro, notifiche, archivio: creaMemoria() };
}

const iscrivi = (amb, nome, dispositivo, endpoint = `https://fcm.googleapis.com/fcm/send/${dispositivo}`) => leggi({
  token: TOKEN, notifiche: 'iscrivi', operatore: nome, idDispositivo: dispositivo, iscrizione: { endpoint, keys: KEYS },
}, amb.archivio, { token: TOKEN, notifiche: amb.notifiche });

function passo(campi = {}) {
  return {
    token: TOKEN, azione: 'apertura', idClient: id(), idSegnalazione: 'seg-00000001', operatore: 'Paolo Sanzarello', passaA: 'Rosario Incarbone',
    titolo: 'Umidità e muffa', testo: 'muffa', commessa: 'MAR', ambito: 'Alloggio', unita: '1A', dataIntervento: '2026-12-03T12:45:07+01:00', foto: [], ...campi,
  };
}
const manda = (amb, campi) => riceviPasso(passo(campi), amb.archivio, { token: TOKEN, notifiche: amb.notifiche, registra: (p, e) => amb.registro.push(`${p}: ${e.message}`) });

test('chi diventa «a chi tocca», e mai chi fa il passo', () => {
  assert.equal(destinatarioDi({ azione: 'apertura', operatore: 'A', passaA: 'B' }), 'B');
  assert.equal(destinatarioDi({ azione: 'apertura', operatore: 'A', passaA: '' }), '', 'la tengo io: nessuna notifica');
  assert.equal(destinatarioDi({ azione: 'passaggio', operatore: 'A', passaA: 'C' }), 'C');
  assert.equal(destinatarioDi({ azione: 'riapertura', operatore: 'A', passaA: 'D' }), 'D');
  assert.equal(destinatarioDi({ azione: 'passaggio', operatore: 'A', passaA: 'A' }), '');
  assert.equal(destinatarioDi({ azione: 'chiusura', operatore: 'A', passaA: 'B' }), '');
  assert.equal(destinatarioDi({ azione: 'foto', operatore: 'A' }), '');
});

test('apertura passata a Rosario: una notifica a ognuno dei suoi telefoni, col testo del contratto', async () => {
  const amb = ambiente();
  await iscrivi(amb, 'Rosario Incarbone', 'disp-rosario-1');
  await iscrivi(amb, 'Rosario Incarbone', 'disp-rosario-2');
  await iscrivi(amb, 'Paolo Sanzarello', 'disp-paolo-0001');
  const r = await manda(amb);
  assert.equal(r.corpo.esito, 'ok');
  assert.equal(amb.mandate.length, 2);
  assert.deepEqual(amb.mandate[0].messaggio, {
    titolo: 'MAR · Umidità e muffa', testo: 'Tocca a te', url: '#/segnalazioni/scheda?id=seg-00000001', tag: 'seg-00000001',
  });
  assert.ok(amb.mandate.every(m => /disp-rosario/.test(m.a)));
});

test('passaggio e riapertura notificano; chiusura no; il titolo viene dalla segnalazione', async () => {
  const amb = ambiente();
  await iscrivi(amb, 'Domenico Caminiti', 'disp-domenico-1');
  await iscrivi(amb, 'Rosario Incarbone', 'disp-rosario-1');
  await manda(amb, { passaA: '' });
  assert.equal(amb.mandate.length, 0, 'apertura tenuta da chi apre');
  await manda(amb, { azione: 'passaggio', passaA: 'Domenico Caminiti', titolo: '' });
  assert.equal(amb.mandate.length, 1);
  assert.equal(amb.mandate[0].messaggio.titolo, 'MAR · Umidità e muffa');
  await manda(amb, { azione: 'chiusura', operatore: 'Paolo Sanzarello', passaA: '' });
  assert.equal(amb.mandate.length, 1, 'la chiusura non notifica');
  await manda(amb, { azione: 'riapertura', passaA: 'Rosario Incarbone' });
  assert.equal(amb.mandate.length, 2);
});

test('iscrizione scaduta (410 e 404): si toglie; 500 no', async () => {
  const amb = ambiente({ risposta: i => (/scaduta410/.test(i.endpoint) ? 410 : /scaduta404/.test(i.endpoint) ? 404 : /guasta/.test(i.endpoint) ? 500 : 201) });
  await iscrivi(amb, 'Rosario Incarbone', 'disp-scaduta410');
  await iscrivi(amb, 'Rosario Incarbone', 'disp-scaduta404');
  await iscrivi(amb, 'Rosario Incarbone', 'disp-guasta-001');
  await iscrivi(amb, 'Rosario Incarbone', 'disp-buona-0001');
  assert.equal(amb.iscrizioni.righe.size, 4);
  const conti = await amb.notifiche.avvisa('Rosario Incarbone', { titolo: 't', testo: 'Tocca a te' });
  assert.deepEqual(conti, { iscritti: 4, mandate: 1, tolte: 2, fallite: 1 });
  assert.deepEqual([...amb.iscrizioni.righe.values()].map(r => r.dispositivo).sort(), ['disp-buona-0001', 'disp-guasta-001']);
  assert.ok(amb.registro.some(r => /servizio push 500/.test(r)));
});

test('notifica che fallisce o non risponde: la segnalazione si apre lo stesso, l\'errore va nel registro', async () => {
  const lento = ambiente({ tetto: 200 });
  lento.notifiche = creaNotifiche({
    iscrizioni: lento.iscrizioni, chiavi: CHIAVI, tetto: 200, registra: (p, e) => lento.registro.push(`${p}: ${e.message}`),
    inviaPush: () => new Promise(() => {}),
  });
  await iscrivi(lento, 'Rosario Incarbone', 'disp-rosario-1');
  const inizio = Date.now();
  const r = await manda(lento);
  assert.equal(r.stato, 200);
  assert.equal(r.corpo.esito, 'ok');
  assert.equal(lento.archivio.segnalazioni.size, 1);
  assert.ok(Date.now() - inizio < 3000, `${Date.now() - inizio} ms`);
  assert.ok(lento.registro.some(x => /oltre/.test(x)), lento.registro.join(' | '));

  const rotto = ambiente();
  rotto.notifiche = creaNotifiche({
    iscrizioni: rotto.iscrizioni, chiavi: CHIAVI, registra: (p, e) => rotto.registro.push(`${p}: ${e.message}`),
    inviaPush: async () => { throw new Error('rete del servizio push giù'); },
  });
  await iscrivi(rotto, 'Rosario Incarbone', 'disp-rosario-1');
  rotto.iscrizioni.guasto = 'elenca';
  const r2 = await manda(rotto);
  assert.equal(r2.corpo.esito, 'ok');
  assert.ok(rotto.registro.some(x => /guasto simulato: elenca/.test(x)), rotto.registro.join(' | '));
  rotto.iscrizioni.guasto = '';
  await manda(rotto, { idSegnalazione: 'seg-00000002' });
  assert.ok(rotto.registro.some(x => /rete del servizio push giù/.test(x)));
  assert.equal(rotto.archivio.segnalazioni.size, 2);
});

test('senza chiavi VAPID: niente invio, una riga nel registro, il passo va', async () => {
  const amb = ambiente();
  amb.notifiche = creaNotifiche({ iscrizioni: amb.iscrizioni, chiavi: {}, registra: (p, e) => amb.registro.push(`${p}: ${e.message}`), inviaPush: async () => { throw new Error('non deve partire'); } });
  const r = await manda(amb);
  assert.equal(r.corpo.esito, 'ok');
  assert.deepEqual(amb.registro, ['notifica: chiavi VAPID non impostate']);
  const chiave = await leggi({ token: TOKEN, notifiche: 'chiave' }, amb.archivio, { token: TOKEN, notifiche: amb.notifiche });
  assert.deepEqual(chiave.corpo, { modalita: 'notifiche', esito: 'notifiche_non_attive' });
});

test('funzione dell\'elenco: chiave, iscrizione che si riscrive senza raddoppiare, richieste sbagliate', async () => {
  const amb = ambiente();
  const chiave = await leggi({ token: TOKEN, notifiche: 'chiave' }, amb.archivio, { token: TOKEN, notifiche: amb.notifiche });
  assert.equal(chiave.corpo.chiave, CHIAVI.pubblica);
  assert.equal(chiave.corpo.modalita, 'notifiche');
  assert.equal((await iscrivi(amb, 'Rosario Incarbone', 'disp-rosario-1')).corpo.esito, 'ok');
  assert.equal((await iscrivi(amb, 'Rosario Incarbone', 'disp-rosario-1', 'https://fcm.googleapis.com/fcm/send/nuovo')).corpo.esito, 'ok');
  assert.equal(amb.iscrizioni.righe.size, 1);
  assert.match([...amb.iscrizioni.righe.values()][0].iscrizione.endpoint, /nuovo$/);
  assert.equal((await iscrivi(amb, 'Rosario Incarbone', 'disp-rosario-1', 'https://esempio.invalid/ruba')).corpo.campo, 'iscrizione');
  assert.equal((await iscrivi(amb, '', 'disp-rosario-1')).corpo.campo, 'operatore');
  assert.equal((await iscrivi(amb, 'Rosario Incarbone', 'x')).corpo.campo, 'idDispositivo');
  const tolta = await leggi({ token: TOKEN, notifiche: 'togli', operatore: 'Rosario Incarbone', idDispositivo: 'disp-rosario-1' }, amb.archivio, { token: TOKEN, notifiche: amb.notifiche });
  assert.equal(tolta.corpo.tolta, true);
  assert.equal(amb.iscrizioni.righe.size, 0);
  assert.equal((await leggi({ token: 'sbagliato', notifiche: 'chiave' }, amb.archivio, { token: TOKEN, notifiche: amb.notifiche })).stato, 401);
  // Funzioni senza notifiche configurate (archivio delle 0.47.x nei collaudi): la frase.
  assert.equal((await leggi({ token: TOKEN, notifiche: 'chiave' }, amb.archivio, { token: TOKEN })).corpo.esito, 'notifiche_non_attive');
});

test('il to do e le foto non notificano', async () => {
  const amb = ambiente();
  await iscrivi(amb, 'Rosario Incarbone', 'disp-rosario-1');
  const ap = passo({ passaA: '' });
  await riceviPasso(ap, amb.archivio, { token: TOKEN, notifiche: amb.notifiche });
  await riceviPasso({
    token: TOKEN, azione: 'todo', idClient: id(), idSegnalazione: ap.idSegnalazione, idPasso: ap.idClient, operatore: 'Paolo Sanzarello',
    assegnatario: 'paolo.sanzarello@llitalia.com', perConto: 'Rosario Incarbone',
  }, amb.archivio, { token: TOKEN, notifiche: amb.notifiche });
  await riceviPasso({
    token: TOKEN, azione: 'foto', idClient: id(), idSegnalazione: ap.idSegnalazione, idPasso: ap.idClient, operatore: 'Paolo Sanzarello',
    dataIntervento: '2026-12-03T12:45:07+01:00', foto: [{ nome: id(), contenutoBase64: Buffer.from([0xFF, 0xD8, 0xFF, 0xD9]).toString('base64') }],
  }, amb.archivio, { token: TOKEN, notifiche: amb.notifiche });
  assert.equal(amb.mandate.length, 0);
});
