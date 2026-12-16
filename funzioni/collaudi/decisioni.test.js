// La funzione delle Decisioni (dalla 0.64.0, consegna parte A; decisione di
// Francesco del 10/12/2026 10:0x: ognuno vede e risponde solo alle proprie).
// Dispositivi finti con chiavi P-256 generate qui; persone, dispositivi e nonce
// in memoria; lista finta con DATI INVENTATI (collaudi/lista-decisioni-finta.js).
//
// PREVISIONE, scritta prima di girarlo (lista: 7 righe; aperte la 1 di Persona
// Uno, riservata, scadenza 11/12; la 2 di Persona Uno e Persona Due; la 3 di
// Persona Due; la 6 di nessuno del gestionale; la 7 dell'amministratore;
// chiuse la 4 risposta da Persona Uno, la 5 ritirata):
//   - Persona Uno: aperte 1 e 2 (la più vecchia prima), decise 4 e 5; numeri
//     2 da prendere, 1 in scadenza (oggi 10/12 alle 09:00), 1 decisa negli
//     ultimi 7 giorni (la 4, dell'08/12; la 5 è del 21/11). Nei dati NON ci
//     sono la 3, la 6 e la 7, né il testo di ChiDecide;
//   - Persona Due: aperte 2 e 3; l'amministratore: solo la 7 (niente gruppo
//     delle altre); Persona Tre (senza decisioni): 0;
//   - conta: Persona Uno vede (2), Persona Tre e l'amministratore anche
//     (dalla 0.66.7 tutti e quattro hanno il modulo «decisioni»: lo vede chi ha
//     il modulo; prima Persona Tre non lo vedeva);
//   - la 1 vista: opzioni 3, «Se scegli questa» tolto dal testo, la terza senza
//     seguito; consigliata 1; riservata; decidono [Persona];
//   - Persona Uno risponde alla 3 (non sua): 404 `decisione_non_trovata`, e
//     nessuna scrittura;
//   - Persona Uno risponde alla 2 con la scelta 2: ok, Stato Risposta, Risposta
//     «No, lunedì»; stesso idEvento di nuovo: ok `gia`, una scrittura sola;
//     Persona Due sulla 2 con un altro idEvento: 409 `gia_risposta` col nome
//     «Persona»; nel suo elenco la 2 sta fra le decise, con `mia` falso;
//   - «Altro» senza nota: 400 `nota_obbligatoria`; con la nota: ok, Risposta
//     «Altro»; scelta 4 su una decisione con 2 opzioni: 400 `scelta_non_valida`;
//   - la 5 (ritirata): 409 `decisione_chiusa`;
//   - due quasi insieme: un'altra risposta arriva fra lettura e scrittura →
//     412 → si rilegge → 409 `gia_risposta`;
//   - guasti: lista che non c'è → conta ok senza vedere, elenco 502
//     `lista_non_trovata`; 403 → `lettura_negata`; scrittura negata →
//     `scrittura_negata`; colonna tolta → `campi_mancanti` che la nomina;
//   - verifica: solo chi amministra; conta 4 aperte… (1,2,3,6,7 = 5) e 1 senza
//     persona; `scrivi` sulla gemella aggiunge una riga per l'amministratore,
//     che poi la vede; con DECISIONI_LISTE=esercizio la gemella non si scrive;
//   - le colonne del server sono quelle dello script di creazione;
//   - testoNotifica: riservata → «Una decisione da prendere».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaAccesso } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaListeDecisioni, COLONNE, NOMI, modalitaDa } from '../src/liste-decisioni.js';
import {
  creaDecisioni, personeDi, opzioniDi, testoNotifica, NOTIFICA_RISERVATA, AZIONI_DECISIONI,
} from '../src/decisioni.js';
import { creaListaDecisioniFinta } from './lista-decisioni-finta.js';

const TOKEN = 'LLI-SEGN-collaudo-0640';
const orologio = Date.UTC(2026, 11, 10, 9, 0, 0);
const QUI = path.dirname(fileURLToPath(import.meta.url));

function nuovoDispositivo(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}
function richiesta(dev, azione, parametri = {}, { token = TOKEN } = {}) {
  const d = { token, azione, impronta: dev.impronta, istante: orologio, nonce: crypto.randomBytes(16).toString('base64url'), parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  if (azione === 'chiedi') d.chiavePubblica = dev.spki;
  return d;
}
const uuid = () => crypto.randomUUID();

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'decisioni'], ruoli: ['amministra'] },
  { nome: 'Persona Uno', ufficio: '', tipo: 'persona', moduli: ['bolle', 'decisioni'], ruoli: [] },
  { nome: 'Persona Due', ufficio: '', tipo: 'persona', moduli: ['bolle', 'decisioni'], ruoli: [] },
  { nome: 'Persona Tre', ufficio: '', tipo: 'persona', moduli: ['bolle', 'decisioni'], ruoli: [] },
];

async function ambiente({ finta = creaListaDecisioniFinta(), modalita = '' } = {}) {
  const dispositivi = creaTelefoniInMemoria();
  const F = nuovoDispositivo('F');
  await dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => orologio, personeIniziali: PERSONE,
  });
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => orologio });
  const liste = creaListeDecisioni({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finta.chiama, modalita, ora: () => orologio });
  const registro = [];
  const accessi = [];
  const dec = creaDecisioni({ identita, liste, token: TOKEN, ora: () => orologio });
  const chiedi = (dev, azione, parametri, opz) => dec.gestisci(richiesta(dev, azione, parametri, opz), {
    registra: (p, e) => registro.push(`${p}: ${e && e.message}`), accesso: t => accessi.push(t),
  });
  const registra = async (dev, persona) => {
    const c = await accesso.gestisci(richiesta(dev, 'chiedi', { nome: `Telefono ${dev.id}`, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0001` }));
    assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
    const a = await accesso.gestisci(richiesta(F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona }));
    assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
  };
  const A = nuovoDispositivo('A'); await registra(A, 'amministratore-di-prova');
  const U1 = nuovoDispositivo('U1'); await registra(U1, 'persona-uno');
  const U2 = nuovoDispositivo('U2'); await registra(U2, 'persona-due');
  const U3 = nuovoDispositivo('U3'); await registra(U3, 'persona-tre');
  const N = nuovoDispositivo('N');
  return {
    chiedi, finta, registro, accessi, A, U1, U2, U3, N,
  };
}
const merge = finta => finta.stato.richieste.filter(r => r.intestazioni && r.intestazioni['X-HTTP-Method'] === 'MERGE');

test('ognuno vede solo le sue: aperte, decise, numeri, niente ChiDecide', async () => {
  const { chiedi, A, U1, U2, U3 } = await ambiente();
  const r = await chiedi(U1, 'elenco');
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.deepEqual(r.corpo.aperte.map(x => x.id), [1, 2]);
  assert.deepEqual(r.corpo.decise.map(x => x.id), [4, 5]);
  assert.deepEqual(r.corpo.numeri, { daPrendere: 2, inScadenza: 1, deciseSettimana: 1 });
  const testoTutto = JSON.stringify(r.corpo);
  for (const vietato of ['Domanda solo per Persona Due', 'Decisione per nessuno', 'Decisione dell\'amministratore', 'ChiDecide', 'persona-uno; Persona Due']) {
    assert.ok(!testoTutto.includes(vietato), `nei dati di Persona Uno non deve esserci «${vietato}»`);
  }
  const d4 = r.corpo.decise.find(x => x.id === 4);
  assert.equal(d4.risposta.mia, true);
  assert.equal(r.corpo.decise.find(x => x.id === 5).stato, 'Ritirata');

  const u2 = await chiedi(U2, 'elenco');
  assert.deepEqual(u2.corpo.aperte.map(x => x.id), [3, 2]);
  const a = await chiedi(A, 'elenco');
  assert.deepEqual(a.corpo.aperte.map(x => x.id), [7], 'anche chi amministra vede solo le sue');
  assert.deepEqual(a.corpo.decise, []);
  const u3 = await chiedi(U3, 'elenco');
  assert.deepEqual(u3.corpo.aperte, []);
});

test('conta: chi vede il modulo', async () => {
  const { chiedi, A, U1, U3, N } = await ambiente();
  assert.deepEqual((await chiedi(U1, 'conta')).corpo, { esito: 'ok', daPrendere: 2, vede: true, lista: true });
  // Dalla 0.66.7 vede chi ha il modulo, anche senza decisioni (prima: falso).
  // Chi non ha il modulo: collaudi/decisioni-modulo-0667.test.js.
  assert.equal((await chiedi(U3, 'conta')).corpo.vede, true);
  assert.equal((await chiedi(A, 'conta')).corpo.vede, true);
  const n = await chiedi(N, 'conta');
  assert.equal(n.stato, 403);
});

test('la vista: opzioni, consigliata, riservata, chi decide', async () => {
  const { chiedi, U1, U2 } = await ambiente();
  const v = (await chiedi(U1, 'elenco')).corpo.aperte.find(x => x.id === 1);
  assert.deepEqual(v.opzioni, [
    { n: 1, testo: 'Fornitore di prova 001', seScegli: 'si ordina oggi' },
    { n: 2, testo: 'Fornitore di prova 002', seScegli: 'si ordina domani' },
    { n: 3, testo: 'Aspetta un terzo preventivo', seScegli: '' },
  ]);
  assert.equal(v.consigliata, 1);
  assert.equal(v.riservata, true);
  assert.deepEqual(v.decidono, ['Persona']);
  assert.equal(v.bastaUno, false);
  const v2 = (await chiedi(U2, 'elenco')).corpo.aperte.find(x => x.id === 2);
  assert.deepEqual(v2.decidono, ['Persona', 'Persona']);
  assert.equal(v2.bastaUno, true);
});

test('rispondi: solo alle proprie, una volta, la prima chiude', async () => {
  const { chiedi, finta, U1, U2, accessi } = await ambiente();
  const no = await chiedi(U1, 'rispondi', { id: 3, scelta: 1, idEvento: uuid() });
  assert.equal(no.stato, 404);
  assert.equal(no.corpo.esito, 'decisione_non_trovata');
  const nonCe = await chiedi(U1, 'rispondi', { id: 99, scelta: 1, idEvento: uuid() });
  assert.equal(nonCe.corpo.esito, 'decisione_non_trovata');
  assert.equal(merge(finta).length, 0);

  const ev = uuid();
  const ok = await chiedi(U1, 'rispondi', { id: 2, scelta: 2, nota: 'Va bene così.', idEvento: ev });
  assert.equal(ok.stato, 200, JSON.stringify(ok.corpo));
  assert.equal(ok.corpo.decisione.stato, 'Risposta');
  assert.equal(ok.corpo.decisione.risposta.testo, 'No, lunedì');
  assert.equal(ok.corpo.decisione.risposta.mia, true);
  const riga = finta.dati.find(x => x.ID === 2);
  assert.equal(riga.Stato, 'Risposta');
  assert.equal(riga.Scelta, 2);
  assert.equal(riga.RispostoDaId, 'persona-uno');
  assert.equal(riga.IdEvento, ev);
  const di = await chiedi(U1, 'rispondi', { id: 2, scelta: 2, nota: 'Va bene così.', idEvento: ev });
  assert.equal(di.stato, 200);
  assert.equal(di.corpo.gia, true);
  assert.equal(merge(finta).length, 1, 'un doppio invio non scrive due volte');

  const altro = await chiedi(U2, 'rispondi', { id: 2, scelta: 1, idEvento: uuid() });
  assert.equal(altro.stato, 409);
  assert.equal(altro.corpo.esito, 'gia_risposta');
  assert.equal(altro.corpo.persona, 'Persona');
  assert.equal(altro.corpo.tu, false);
  const el2 = (await chiedi(U2, 'elenco')).corpo;
  assert.deepEqual(el2.aperte.map(x => x.id), [3]);
  const d2 = el2.decise.find(x => x.id === 2);
  assert.equal(d2.risposta.mia, false);
  assert.equal(d2.risposta.da, 'Persona Uno');
  assert.ok(accessi.some(t => /^rispondi id=2 persona=persona-uno scelta=2$/.test(t)));
  assert.ok(!accessi.some(t => /lunedì|Va bene così/.test(t)), 'nel registro niente testi');
});

test('Altro, scelte che non ci sono, ritirata, campi', async () => {
  const { chiedi, finta, U1 } = await ambiente();
  const senza = await chiedi(U1, 'rispondi', { id: 1, scelta: 0, idEvento: uuid() });
  assert.equal(senza.stato, 400);
  assert.equal(senza.corpo.esito, 'nota_obbligatoria');
  const con = await chiedi(U1, 'rispondi', { id: 1, scelta: 0, nota: 'Chiedo un altro preventivo.', idEvento: uuid() });
  assert.equal(con.stato, 200);
  assert.equal(finta.dati.find(x => x.ID === 1).Risposta, 'Altro');
  assert.equal(finta.dati.find(x => x.ID === 1).Nota, 'Chiedo un altro preventivo.');
  const fuori = await chiedi(U1, 'rispondi', { id: 7, scelta: 1, idEvento: uuid() });
  assert.equal(fuori.corpo.esito, 'decisione_non_trovata');
  // La 2 ha due opzioni.
  const quattro = await chiedi(U1, 'rispondi', { id: 2, scelta: 4, idEvento: uuid() });
  assert.equal(quattro.corpo.esito, 'scelta_non_valida');
  const ritirata = await chiedi(U1, 'rispondi', { id: 5, scelta: 1, idEvento: uuid() });
  assert.equal(ritirata.stato, 409);
  assert.equal(ritirata.corpo.esito, 'decisione_chiusa');
  for (const [p, campo] of [[{ id: 'x', scelta: 1, idEvento: uuid() }, 'id'], [{ id: 2, scelta: 9, idEvento: uuid() }, 'scelta'], [{ id: 2, scelta: 1, idEvento: 'no' }, 'idEvento']]) {
    const r = await chiedi(U1, 'rispondi', p);
    assert.equal(r.stato, 400);
    assert.equal(r.corpo.campo, campo);
  }
  const lunga = await chiedi(U1, 'rispondi', { id: 2, scelta: 1, nota: 'x'.repeat(1001), idEvento: uuid() });
  assert.equal(lunga.corpo.esito, 'nota_lunga');
});

test('due risposte quasi insieme: la seconda legge chi ha risposto', async () => {
  const { chiedi, finta, U2 } = await ambiente();
  finta.stato.primaDelMerge = r => Object.assign(r, {
    Stato: 'Risposta', Risposta: 'Sì, domani', Scelta: 1, RispostoDa: 'Persona Uno', RispostoDaId: 'persona-uno', RispostoIl: '2026-12-10T08:59:00Z', IdEvento: uuid(),
  });
  const r = await chiedi(U2, 'rispondi', { id: 2, scelta: 2, idEvento: uuid() });
  assert.equal(r.stato, 409, JSON.stringify(r.corpo));
  assert.equal(r.corpo.esito, 'gia_risposta');
  assert.equal(finta.dati.find(x => x.ID === 2).Risposta, 'Sì, domani');
});

test('guasti della lista: frasi giuste, mai dati altrui', async () => {
  let a = await ambiente();
  a.finta.stato.assente = true;
  const c = await a.chiedi(a.U1, 'conta');
  assert.deepEqual(c.corpo, { esito: 'ok', daPrendere: 0, vede: false, lista: false });
  // Senza la lista il modulo non si vede neanche per chi amministra: l'app può uscire
  // prima che Francesco crei le liste, senza un errore a video (Responsabile, 10/12).
  assert.deepEqual((await a.chiedi(a.A, 'conta')).corpo, { esito: 'ok', daPrendere: 0, vede: false, lista: false });
  const e = await a.chiedi(a.U1, 'elenco');
  assert.equal(e.stato, 502);
  assert.equal(e.corpo.esito, 'lista_non_trovata');

  a = await ambiente();
  a.finta.stato.nega = 'tutto';
  assert.equal((await a.chiedi(a.U1, 'elenco')).corpo.esito, 'lettura_negata');

  a = await ambiente();
  a.finta.stato.nega = 'scrittura';
  const s = await a.chiedi(a.U1, 'rispondi', { id: 2, scelta: 1, idEvento: uuid() });
  assert.equal(s.corpo.esito, 'scrittura_negata');

  a = await ambiente();
  a.finta.stato.senzaColonna = 'ChiDecide';
  const m = await a.chiedi(a.U1, 'elenco');
  assert.equal(m.corpo.esito, 'campi_mancanti');
  assert.deepEqual(m.corpo.campi, ['ChiDecide']);

  a = await ambiente();
  const t = await a.chiedi(a.U1, 'elenco', {}, { token: 'sbagliato' });
  assert.equal(t.stato, 401);
});

test('verifica: solo chi amministra, numeri e prova di scrittura sulla gemella', async () => {
  const { chiedi, finta, A, U1 } = await ambiente();
  assert.equal((await chiedi(U1, 'verifica')).corpo.esito, 'non_amministra');
  const v = await chiedi(A, 'verifica');
  assert.equal(v.stato, 200, JSON.stringify(v.corpo));
  assert.equal(v.corpo.aperte, 5);
  assert.equal(v.corpo.chiuse, 2);
  assert.equal(v.corpo.senzaPersona, 1);
  assert.equal(v.corpo.lista, 'DecisioniProva');
  const w = await chiedi(A, 'verifica', { scrivi: true });
  assert.equal(w.stato, 200, JSON.stringify(w.corpo));
  assert.ok(w.corpo.scritta);
  const nuova = finta.dati.find(x => x.ID === w.corpo.scritta);
  assert.equal(nuova.ChiDecide, 'amministratore-di-prova');
  assert.deepEqual((await chiedi(A, 'elenco')).corpo.aperte.map(x => x.id).sort(), [7, w.corpo.scritta].sort());

  const vera = creaListaDecisioniFinta({ nome: NOMI.esercizio });
  const es = await ambiente({ finta: vera, modalita: 'esercizio' });
  const no = await es.chiedi(es.A, 'verifica', { scrivi: true });
  assert.equal(no.stato, 409);
  assert.equal(no.corpo.esito, 'solo_gemelle');
});

test('gemella con DECISIONI_LISTE vuota, la vera solo con «esercizio»', () => {
  assert.equal(modalitaDa(''), 'prova');
  assert.equal(modalitaDa(undefined), 'prova');
  assert.equal(modalitaDa('Esercizio'), 'esercizio');
  assert.equal(modalitaDa('vera'), 'prova');
  assert.equal(NOMI.prova, 'DecisioniProva');
  assert.equal(NOMI.esercizio, 'Decisioni');
});

test('persone e opzioni: come le scrive un Responsabile', () => {
  assert.deepEqual(personeDi('Maurizio Lando; Giovanni Lippolis, maurizio-lando'), [
    { id: 'maurizio-lando', nome: 'Maurizio' }, { id: 'giovanni-lippolis', nome: 'Giovanni' },
  ]);
  assert.deepEqual(personeDi('francesco-lando'), [{ id: 'francesco-lando', nome: 'Francesco' }]);
  assert.deepEqual(opzioniDi('Sì | Se scegli questa: parte\nNo\n\n3. Forse | dopo\n4) Quattro\n5. Cinque').map(o => o.testo), ['Sì', 'No', 'Forse', 'Quattro']);
  assert.equal(testoNotifica({ riservata: true, domanda: 'Pago 1.000 € al fornitore di prova?' }), NOTIFICA_RISERVATA);
  assert.equal(testoNotifica({ riservata: false, domanda: 'Si prova domani?' }), 'Si prova domani?');
  assert.deepEqual(AZIONI_DECISIONI, ['elenco', 'conta', 'rispondi', 'verifica']);
});

test('le colonne del server sono quelle dello script di creazione', () => {
  const script = fs.readFileSync(path.join(QUI, '..', '..', 'strumenti', 'decisioni', 'Decisioni.psm1'), 'utf8');
  const righe = [...script.matchAll(/^\s*\(New-Colonna\s+(\w+)\s+'([^']*)'\s+(\w+)([^)]*)\)/gm)].map(m => ({
    nome: m[1], intestazione: m[2].replace(/''/g, "'"), tipo: m[3], indice: /-Indice/.test(m[4]), scelte: /-Scelte/.test(m[4]),
  }));
  assert.deepEqual(righe.map(r => r.nome), COLONNE.map(c => c.nome));
  for (const c of COLONNE) {
    const r = righe.find(x => x.nome === c.nome);
    assert.equal(r.tipo, c.tipo, `${c.nome}: tipo`);
    assert.equal(r.intestazione, c.intestazione, `${c.nome}: intestazione`);
    assert.equal(r.indice, Boolean(c.indice), `${c.nome}: indice`);
    assert.equal(r.scelte, Array.isArray(c.scelte), `${c.nome}: scelte`);
  }
  assert.match(script, /\$script:Stati\s*=\s*@\('Aperta', 'Risposta', 'Ritirata'\)/);
});
