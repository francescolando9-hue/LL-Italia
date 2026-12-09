// «Riunione» fra le persone (dalla 0.55.0, regole di Francesco del 06/12/2026).
//
// PREVISIONE, scritta prima di girarlo (06/12/2026 sera):
//   - apertura da «Riunione» → 200 ok, 1 segnalazione; riapertura da
//     «Riunione» → 403 operatore_non_ammesso (non coordina);
//   - passaggio a «Riunione» → 200 ok, ToccaA = Riunione, 1 notifica ai
//     dispositivi iscritti come «Riunione» (nessun indirizzo serve);
//   - to do per conto della Riunione → todo_non_previsto, motivo riunione,
//     0 righe Task e TaskRif vuoto; anche se la richiesta non lo dice
//     (perConto vuoto, indirizzo di Paolo) e il passo della storia tocca a lei;
//   - un passaggio successivo a una persona → to do -03, non -02: il numero
//     del passo della Riunione resta occupato;
//   - SENZA_TODO è uguale a NON_PERSONE di core/operatori.js; dalla 0.63.0
//     nessun elenco di chi apre, né nell'app né nelle funzioni.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as regole from '../src/regole.js';
import { creaMemoria } from '../src/memoria.js';
import { SENZA_TODO, destinatarioDelPasso } from '../src/todo.js';
import { creaNotifiche } from '../src/notifiche.js';
import { creaIscrizioniInMemoria } from '../src/tabelle.js';
import { generaChiaviVapid } from '../src/webpush.js';
import { identitaDiPrima } from './identita-di-prima.js';

const { riceviPasso: riceviPassoVero, leggi } = regole;

// Dalla 0.63.0 (consegna §12) senza identità non chiude e non riapre nessuno:
// qui l'operatore è una persona registrata coi ruoli di prima (identita-di-prima.js).
const DI_PRIMA = identitaDiPrima();
const riceviPasso = (d, a, o = {}) => riceviPassoVero(d, a, { identita: DI_PRIMA, ...o });

const TOKEN = 'token-di-prova-lungo-abbastanza';
let contatore = 0;
const id = () => `id-${String(++contatore).padStart(8, '0')}`;
const SEG = 'b2c3d4e5-0000-4000-8000-000000000055';
const qui = path.dirname(fileURLToPath(import.meta.url));
const sorgente = rel => fs.readFileSync(path.join(qui, '..', '..', ...rel.split('/')), 'utf8');
// L'elenco `export const NOME = [ … ]` letto dal sorgente, senza espressioni
// con barre rovesciate doppie (il controllo di riservatezza le prende per UNC).
const elencoIn = (testo, nome) => {
  const inizio = testo.indexOf(`export const ${nome} = [`);
  assert.ok(inizio >= 0, `${nome} non trovato`);
  const corpo = testo.slice(inizio, testo.indexOf(']', inizio));
  return [...corpo.matchAll(/'([^']+)'/g)].map(x => x[1]);
};

function apertura(campi = {}) {
  return {
    token: TOKEN, azione: 'apertura', idClient: id(), idSegnalazione: SEG, operatore: 'Paolo Sanzarello', passaA: '',
    titolo: 'Infiltrazione', testo: 'macchia sul soffitto', commessa: 'MAR', ambito: 'Alloggio', piano: 'P1',
    unita: '1A', parteComune: '', dataIntervento: '2026-12-06T21:00:00+01:00', foto: [], ...campi,
  };
}
const passaggio = (passaA, campi = {}) => ({
  token: TOKEN, azione: 'passaggio', idClient: id(), idSegnalazione: SEG, operatore: 'Paolo Sanzarello', passaA,
  testo: '', commessa: 'MAR', dataIntervento: '2026-12-06T21:10:00+01:00', foto: [], ...campi,
});
const todo = (passo, campi = {}) => ({
  token: TOKEN, azione: 'todo', idClient: id(), idSegnalazione: SEG, idPasso: passo.idClient,
  operatore: passo.operatore, assegnatario: 'paolo.sanzarello@llitalia.com', perConto: '', scadenza: '', ...campi,
});
const manda = (a, d, altro = {}) => riceviPasso(d, a, { token: TOKEN, ...altro });

test('la Riunione apre una segnalazione; non la riapre', async () => {
  const a = creaMemoria();
  const r = await manda(a, apertura({ operatore: 'Riunione' }));
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.equal(r.corpo.esito, 'ok');
  assert.equal(a.segnalazioni.size, 1);
  const seg = [...a.segnalazioni.values()][0];
  assert.equal(seg.ApertaDa, 'Riunione');
  assert.equal(seg.ToccaA, 'Riunione', 'senza passaggio tocca a chi apre');
  // Dalla 0.63.0 (consegna §8) la Riunione non chiude: chiude solo chi supervisiona.
  assert.equal((await manda(a, { token: TOKEN, azione: 'chiusura', idClient: id(), idSegnalazione: SEG, operatore: 'Riunione', testo: '', dataIntervento: '2026-12-06T21:05:00+01:00', foto: [] })).corpo.esito, 'chiusura_non_ammessa');
  assert.equal((await manda(a, { token: TOKEN, azione: 'chiusura', idClient: id(), idSegnalazione: SEG, operatore: 'Paolo Sanzarello', testo: '', dataIntervento: '2026-12-06T21:05:00+01:00', foto: [] })).corpo.esito, 'ok');
  const riapre = await manda(a, { token: TOKEN, azione: 'riapertura', idClient: id(), idSegnalazione: SEG, operatore: 'Riunione', passaA: '', testo: 'di nuovo', dataIntervento: '2026-12-06T21:06:00+01:00', foto: [] });
  assert.equal(riapre.stato, 403);
  assert.equal(riapre.corpo.esito, 'operatore_non_ammesso');
  // Dalla 0.63.0 (consegna §12) gli elenchi dei nomi di chi coordina e di chi
  // apre non ci sono più: la Riunione apre col suo ruolo «apre» del gestionale.
  assert.equal(regole.COORDINANO, undefined);
  assert.equal(regole.POSSONO_APRIRE, undefined);
});

test('passaggio alla Riunione: ToccaA e una notifica ai suoi dispositivi, senza indirizzo', async () => {
  const iscrizioni = creaIscrizioniInMemoria();
  const mandate = [];
  const notifiche = creaNotifiche({
    iscrizioni, chiavi: { ...generaChiaviVapid(), soggetto: 'mailto:app@example.invalid' }, tetto: 300,
    inviaPush: async (i, testo) => { mandate.push({ a: i.endpoint, m: JSON.parse(testo) }); return 201; },
  });
  const a = creaMemoria();
  const iscritto = await leggi({
    token: TOKEN, notifiche: 'iscrivi', operatore: 'Riunione', idDispositivo: 'disp-sala-0001',
    iscrizione: { endpoint: 'https://fcm.googleapis.com/fcm/send/disp-sala-0001', keys: { p256dh: 'BPx1aZ2bY3cX4dW5eV6fU7gT8hS9iR0jQ1kP2lO3mN4oM5', auth: 'aGVsbG9oZWxsb2hlbGxv' } },
  }, a, { token: TOKEN, notifiche });
  assert.equal(iscritto.corpo.esito, 'ok', JSON.stringify(iscritto.corpo));
  await manda(a, apertura(), { notifiche });
  const r = await manda(a, passaggio('Riunione'), { notifiche });
  assert.equal(r.corpo.esito, 'ok');
  assert.equal([...a.segnalazioni.values()][0].ToccaA, 'Riunione');
  assert.equal(mandate.length, 1);
  assert.equal(mandate[0].m.testo, 'Tocca a te');
});

test('to do per conto della Riunione: niente riga, niente TaskRif, motivo riunione', async () => {
  const a = creaMemoria();
  await manda(a, apertura());
  const p = passaggio('Riunione');
  await manda(a, p);
  const r = await manda(a, todo(p, { perConto: 'Riunione' }));
  assert.equal(r.stato, 200);
  assert.deepEqual(r.corpo, { esito: 'todo_non_previsto', motivo: 'riunione' });
  assert.equal(a.task.size, 0);
  assert.deepEqual([...a.segnalazioni.values()][0].TaskRifId || [], []);
});

test('anche senza perConto: il passo della storia tocca alla Riunione, e il to do non nasce', async () => {
  const a = creaMemoria();
  // Apertura della Riunione senza passaggio: tocca a lei.
  const ap = apertura({ operatore: 'Riunione' });
  await manda(a, ap);
  const r1 = await manda(a, todo(ap));
  assert.equal(r1.corpo.esito, 'todo_non_previsto');
  assert.equal(r1.corpo.motivo, 'riunione');
  // Passaggio alla Riunione, richiesta con il solo indirizzo di Paolo.
  const p = passaggio('Riunione');
  await manda(a, p);
  const r2 = await manda(a, todo(p));
  assert.equal(r2.corpo.motivo, 'riunione');
  assert.equal(a.task.size, 0);
  // Il passo dopo, a una persona: to do -03, il numero della Riunione resta occupato.
  const p3 = passaggio('Domenico Caminiti', { operatore: 'Riunione' });
  await manda(a, p3);
  const r3 = await manda(a, todo(p3, { assegnatario: 'domenico.caminiti@llitalia.com' }));
  assert.equal(r3.corpo.esito, 'ok', JSON.stringify(r3.corpo));
  assert.match(r3.corpo.idTask, /-03$/);
  assert.equal(a.task.size, 1);
});

test('una persona senza indirizzo continua a far nascere il to do a Paolo, col nome', async () => {
  const a = creaMemoria();
  await manda(a, apertura());
  const p = passaggio('Rosario Incarbone');
  await manda(a, p);
  const r = await manda(a, todo(p, { perConto: 'Rosario Incarbone' }));
  assert.equal(r.corpo.esito, 'ok');
  assert.match([...a.task.values()][0].Title, /— per Rosario Incarbone$/);
});

test('chi tocca dopo un passo della storia', () => {
  assert.equal(destinatarioDelPasso({ Azione: 'apertura', Operatore: 'A', PassaA: '' }), 'A');
  assert.equal(destinatarioDelPasso({ Azione: 'apertura', Operatore: 'A', PassaA: 'B' }), 'B');
  assert.equal(destinatarioDelPasso({ Azione: 'riapertura', Operatore: 'A', PassaA: '' }), 'A');
  assert.equal(destinatarioDelPasso({ Azione: 'passaggio', Operatore: 'A', PassaA: 'C' }), 'C');
  assert.equal(destinatarioDelPasso({ Azione: 'passaggio', Operatore: 'A', PassaA: '' }), '');
});

test('le copie coincidono: SENZA_TODO = NON_PERSONE dell\'app, nessun elenco di chi apre, la Riunione nell\'elenco', () => {
  const operatori = sorgente('core/operatori.js');
  assert.match(operatori, /export const RIUNIONE = 'Riunione';/);
  assert.match(operatori, /export const NON_PERSONE = \[RIUNIONE\];/);
  assert.deepEqual(SENZA_TODO, ['Riunione']);
  assert.ok(elencoIn(operatori, 'OPERATORI').includes('Riunione'));
  assert.ok(!/POSSONO_APRIRE\s*=/.test(sorgente('modules/segnalazioni/impostazioni.js')));
});
