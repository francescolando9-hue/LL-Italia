// Decisioni come modulo dato persona per persona (0.66.7, consegna punto 8).
//
// Parole di Francesco (15/12/2026, 23:5x): «al momento il modulo decisioni ce
// l'ho solo io in prova, eventualmente ce lo potrebbero avere anche Giovanni e
// Maurizio, ma gli altri non devono averlo». Fino alla 0.66.6 il modulo lo
// vedeva chi amministra o chi compariva fra «chi decide» (`conta.vede`). Dalla
// 0.66.7 lo vede solo chi ha il modulo «decisioni» nel gestionale, come gli
// altri moduli; «amministra» da solo non basta, e la funzione risponde come per
// un modulo spento (403 `modulo_spento`).
//
// PREVISIONE, scritta prima (su fa1ff6e, la 0.66.6, falliscono tutti tranne
// «chi ha il modulo e decisioni sue»): chi ha il modulo senza decisioni vede
// (vede vero, 0); chi amministra senza modulo → 403 modulo_spento su conta e
// elenco; chi compare fra chi decide ma non ha il modulo → 403; la scorta
// senza persona → 403; «decisioni» è un modulo del gestionale con un livello
// solo, «Lavora», e passa dalla colonna dei livelli e da quella dei moduli.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi, MODULI } from '../src/identita.js';
import { creaAccesso } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaListeDecisioni } from '../src/liste-decisioni.js';
import { creaDecisioni } from '../src/decisioni.js';
import {
  LIVELLI_DEL_MODULO, livelliDaRuoli, ruoliDaLivelli, livelliDaTesto, livelliVersoTesto,
} from '../src/livelli.js';
import { creaListaDecisioniFinta } from './lista-decisioni-finta.js';

const TOKEN = 'LLI-SEGN-collaudo-0667';
const orologio = Date.UTC(2026, 11, 15, 9, 0, 0);

function nuovoDispositivo(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}
function richiesta(dev, azione, parametri = {}) {
  const d = { token: TOKEN, azione, impronta: dev.impronta, istante: orologio, nonce: crypto.randomBytes(16).toString('base64url'), parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  if (azione === 'chiedi') d.chiavePubblica = dev.spki;
  return d;
}

// DATI INVENTATI.
const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'segnalazioni'], ruoli: ['amministra', 'apre', 'riceve'] },
  { nome: 'Persona Col Modulo', ufficio: '', tipo: 'persona', moduli: ['decisioni'], ruoli: [] },
  { nome: 'Persona Che Decide', ufficio: '', tipo: 'persona', moduli: ['bolle', 'decisioni'], ruoli: [] },
  { nome: 'Persona Senza Modulo', ufficio: '', tipo: 'persona', moduli: ['bolle'], ruoli: [] },
];
const RIGHE = [
  { ID: 1, Stato: 'Aperta', Title: 'Domanda di prova per chi decide', Opzioni: 'Prima\nSeconda', Consigliata: 1, Area: 'App', ChiDecide: 'Persona Che Decide', Created: '2026-12-14T09:00:00Z', Modified: '2026-12-14T09:00:00Z' },
  { ID: 2, Stato: 'Aperta', Title: 'Domanda di prova per chi non ha il modulo', Opzioni: 'Prima\nSeconda', Consigliata: 1, Area: 'App', ChiDecide: 'Persona Senza Modulo', Created: '2026-12-14T09:00:00Z', Modified: '2026-12-14T09:00:00Z' },
  { ID: 3, Stato: 'Aperta', Title: 'Domanda di prova per chi amministra', Opzioni: 'Prima\nSeconda', Consigliata: 1, Area: 'App', ChiDecide: 'Amministratore di prova', Created: '2026-12-14T09:00:00Z', Modified: '2026-12-14T09:00:00Z' },
];

async function ambiente() {
  const dispositivi = creaTelefoniInMemoria();
  const F = nuovoDispositivo('F');
  await dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => orologio, personeIniziali: PERSONE,
  });
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => orologio });
  const finta = creaListaDecisioniFinta({ righe: RIGHE });
  const liste = creaListeDecisioni({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finta.chiama, ora: () => orologio });
  const dec = creaDecisioni({ identita, liste, token: TOKEN, ora: () => orologio });
  const chiedi = (dev, azione, parametri) => dec.gestisci(richiesta(dev, azione, parametri), { registra() {}, accesso() {} });
  const registra = async (dev, persona) => {
    const c = await accesso.gestisci(richiesta(dev, 'chiedi', { nome: `Telefono ${dev.id}`, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0001` }));
    assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
    const a = await accesso.gestisci(richiesta(F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona }));
    assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
  };
  const A = nuovoDispositivo('A'); await registra(A, 'amministratore-di-prova');
  const M = nuovoDispositivo('M'); await registra(M, 'persona-col-modulo');
  const D = nuovoDispositivo('D'); await registra(D, 'persona-che-decide');
  const S = nuovoDispositivo('S'); await registra(S, 'persona-senza-modulo');
  return { chiedi, identita, F, A, M, D, S };
}

test('«decisioni» è un modulo del gestionale, con il solo livello «Lavora»', () => {
  assert.ok(MODULI.includes('decisioni'));
  assert.deepEqual(LIVELLI_DEL_MODULO.decisioni, ['lavora']);
  assert.deepEqual(livelliDaRuoli({ moduli: ['decisioni'], ruoli: [] }), { decisioni: 'lavora' });
  assert.deepEqual(livelliDaRuoli({ moduli: [], ruoli: ['amministra'] }).decisioni, undefined, 'amministra non dà le Decisioni');
  assert.deepEqual(ruoliDaLivelli({ decisioni: 'lavora' }).moduli, ['decisioni']);
  assert.deepEqual(livelliDaTesto('decisioni:lavora'), { decisioni: 'lavora' });
  assert.equal(livelliVersoTesto({ bolle: 'lavora', decisioni: 'lavora' }), 'bolle:lavora,decisioni:lavora');
});

test('chi ha il modulo vede, anche senza decisioni; chi decide e ha il modulo ha il numero', async () => {
  const a = await ambiente();
  assert.deepEqual((await a.chiedi(a.M, 'conta')).corpo, { esito: 'ok', daPrendere: 0, vede: true, lista: true });
  assert.deepEqual((await a.chiedi(a.D, 'conta')).corpo, { esito: 'ok', daPrendere: 1, vede: true, lista: true });
  const el = await a.chiedi(a.D, 'elenco');
  assert.equal(el.stato, 200);
  assert.deepEqual(el.corpo.aperte.map(x => x.id), [1]);
});

test('chi amministra senza il modulo: la funzione risponde come per un modulo spento', async () => {
  const a = await ambiente();
  for (const azione of ['conta', 'elenco']) {
    const r = await a.chiedi(a.A, azione);
    assert.equal(r.stato, 403, `${azione}: ${JSON.stringify(r.corpo)}`);
    assert.deepEqual(r.corpo, { esito: 'modulo_spento', modulo: 'decisioni' });
  }
});

test('chi compare fra chi decide ma non ha il modulo: rifiutato, la decisione non esce', async () => {
  const a = await ambiente();
  const r = await a.chiedi(a.S, 'elenco');
  assert.equal(r.stato, 403);
  assert.equal(r.corpo.esito, 'modulo_spento');
  assert.ok(!JSON.stringify(r.corpo).includes('Domanda di prova'));
  const ri = await a.chiedi(a.S, 'rispondi', { id: 2, scelta: 1, nota: '' });
  assert.equal(ri.stato, 403);
  assert.equal(ri.corpo.esito, 'modulo_spento');
});

test('la scorta senza persona: rifiutata come un modulo spento', async () => {
  const a = await ambiente();
  const r = await a.chiedi(a.F, 'conta');
  assert.equal(r.stato, 403);
  assert.equal(r.corpo.esito, 'modulo_spento');
});
