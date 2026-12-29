// Le correzioni del SAL (modulo SAL rifatto; decisione di Francesco del 17/12/2026: «le righe
// del SAL si correggono nell'app»). DATI INVENTATI: le liste finte del SAL
// (collaudi/liste-sal-finte.js) e il database finto (collaudi/database-sal-finto.js), che
// prende colonne, tipi e vincoli dal file SQL vero (funzioni/strumenti/SalDatabase.sql).
//
// PREVISIONE, scritta prima di far girare il collaudo (conteggio A di SNZ2.2, Verificato, 6
// righe: quantità 10·n, prezzo dichiarato 12,5+n, riferimento uguale sulle verdi 1, 2, 4, 6 e
// un euro meno sulle gialle 3 e 5; da pagare oggi, senza decisioni, 3.455,00):
//   - il file SQL: 11 colonne (COLONNE_CORREZIONI), 8 tipi (TIPI_CORREZIONE), sal_app solo
//     SELECT ed EXECUTE della procedura, sal_giro solo SELECT; nessun INSERT, UPDATE, DELETE;
//   - SAL_CORREZIONI assente, vuota, «lista» o altro = spenta; «database» = il database;
//   - spenta: la scheda è quella di oggi (3.455,00, `correzioni` null) e `correggi` dà 409
//     correzioni_non_attive, senza toccare il database;
//   - quantità della riga 3 a 25: 25 × 14,50 = 362,50; totale 3.382,50 (scheda ed elenco);
//   - prezzo della riga 5 a 15: 50 × 15 = 750,00; quantità 35 e prezzo 16 sulla 4: 560,00;
//   - posizione e codifica cambiano la riga, non l'importo; LAV fuori forma: 400 valori;
//   - aggiungi (2 cad × 50) fa una riga nuova «…|A» + 8 cifre dell'evento, 100,00; poi la sua
//     quantità a 3: 150,00;
//   - dividi la riga 2 (20) in 12 + 8: due righe «|2/1» e «|2/2», 174,00 + 116,00 = 290,00
//     come prima; la riga 2 non c'è più fra quelle da pagare; dividerla ancora: 409 riga_divisa;
//     una parte sola: 400 valori;
//   - togli la riga 6: 0, «tolta»; ripristina la riga 3: di nuovo 435,00, non corretta;
//   - «Non va bene» sulla 4, poi la quantità a 35: la correzione è più recente e si paga
//     35 × 16,50 = 577,50;
//   - stesso idEvento due volte: `gia`, una riga sola nel database; stesso idEvento su un'altra
//     riga: 400 idEvento; tipo fuori elenco: 400 tipo; quantità non numerica o enorme: 400
//     valori; nota oltre 500: 400 nota_lunga; riga che non c'è: 404; conteggio Emesso: 409
//     conteggio_non_lavorabile;
//   - Validatore Uno senza giro: 403 non_girato e nessuna lettura né scrittura del database;
//     dopo il giro: ok; il PC non registrato: 403 dispositivo_non_registrato;
//   - guasti: lettura negata → la scheda resta (200) con `correzioni.letto` false e il caso;
//     scrittura negata → 502 scrittura_negata; tabella assente → 502 tabella_non_trovata;
//     rete → 503 dato_non_disponibile; nessun testo tecnico nella risposta;
//   - l'app scrive solo con EXEC sal.ScriviCorrezione: nessun INSERT nel testo delle richieste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaAccesso } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaListeSal } from '../src/liste-sal.js';
import { creaSal, idEventoBozza, ID_EVENTO } from '../src/sal.js';
import {
  COLONNE_CORREZIONI, TIPI_CORREZIONE, TIPI_DATABASE, TIPO_BOZZA, archivioCorrezioniDa, creaArchivioCorrezioni, creaDatabaseCorrezioni, applicaCorrezioni, chiaveAggiunta,
} from '../src/correzioni-sal.js';
import { creaListeSalFinte, CHIAVE_A, CHIAVE_B, CHIAVE_EMESSO } from './liste-sal-finte.js';
import { archivioDiCollaudo } from './database-righe-sal-finto.js';
import { creaDatabaseSalFinto, colonneDelFileSql, tipiDelFileSql, permessiDelFileSql, FILE_SQL } from './database-sal-finto.js';

const TOKEN = 'LLI-SEGN-collaudo-correzioni';
let orologio = Date.UTC(2026, 11, 10, 9, 0, 0);
const avanti = (s = 60) => { orologio += s * 1000; };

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
const uuid = () => crypto.randomUUID();
const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] },
  { nome: 'Validatore Uno', ufficio: '', tipo: 'persona', moduli: ['sal'], ruoli: [] },
];

async function ambiente({ archivio = 'database', db = creaDatabaseSalFinto({ adesso: () => new Date(orologio) }) } = {}) {
  const finte = creaListeSalFinte();
  const dispositivi = creaTelefoniInMemoria();
  const F = nuovoDispositivo('F');
  await dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => orologio, personeIniziali: PERSONE,
  });
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => orologio });
  const lista = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, ora: () => orologio });
  const liste = archivioDiCollaudo({ lista, finte, ora: () => orologio });
  const correzioni = creaArchivioCorrezioni({ archivio, database: () => creaDatabaseCorrezioni({ interroga: db.interroga, ora: () => orologio }) });
  const registro = [];
  const sal = creaSal({ identita, liste, token: TOKEN, ora: () => orologio, correzioni });
  const chiedi = (dev, azione, parametri) => sal.gestisci(richiesta(dev, azione, parametri), { registra: (p, e) => registro.push(`${p}: ${e && e.message}`), accesso: () => {} });
  const registra = async (dev, persona) => {
    const c = await accesso.gestisci(richiesta(dev, 'chiedi', { nome: `Telefono ${dev.id}`, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0001` }));
    const a = await accesso.gestisci(richiesta(F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona }));
    assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
  };
  const A = nuovoDispositivo('A'); await registra(A, 'amministratore-di-prova');
  const V1 = nuovoDispositivo('V1'); await registra(V1, 'validatore-uno');
  const correggi = (dev, chiave, tipo, valori = {}, extra = {}) => chiedi(dev, 'correggi', { chiave, tipo, valori, idEvento: uuid(), ...extra });
  const scheda = async (dev = A, chiave = CHIAVE_A) => {
    const s = await chiedi(dev, 'scheda', { chiave });
    assert.equal(s.stato, 200, JSON.stringify(s.corpo));
    return s.corpo;
  };
  return { db, finte, chiedi, correggi, scheda, A, V1, F, registro };
}
// Tutte e sei le righe del conteggio A «Va bene»: il conteggio è pronto per la bozza.
async function validaTutte(env) {
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const v = await env.chiedi(env.A, 'valida', { chiave: `${CHIAVE_A}|${n}`, esito: 'Va bene', idEvento: uuid() });
    assert.equal(v.stato, 200, JSON.stringify(v.corpo));
  }
}
const eventiBozza = env => env.db.dati.filter(x => x.Tipo === 'bozza');
const richiesteBozza = env => env.finte.dati.RichiesteGiroSalProva.filter(x => x.Tipo === 'PreparaBozza');
const riga = (s, n) => s.righe.find(x => x.chiave === `${CHIAVE_A}|${n}`);

test('il file SQL: colonne, tipi e permessi minimi', () => {
  assert.deepEqual(colonneDelFileSql().map(c => c.nome), COLONNE_CORREZIONI);
  assert.equal(COLONNE_CORREZIONI.length, 11);
  // Il vincolo del database ha gli 8 tipi di correzione più il segnale `bozza` (19/12/2026).
  assert.deepEqual(tipiDelFileSql(), TIPI_DATABASE);
  assert.deepEqual(TIPI_DATABASE, [...TIPI_CORREZIONE, 'bozza']);
  assert.equal(TIPI_CORREZIONE.length, 8);
  const p = permessiDelFileSql().map(x => `${x.ruolo} ${x.permesso} ${x.oggetto}`).sort();
  assert.deepEqual(p, ['sal_app EXECUTE sal.ScriviCorrezione', 'sal_app SELECT sal.Correzioni', 'sal_giro SELECT sal.Correzioni']);
});

test('SAL_CORREZIONI: solo «database» accende', () => {
  for (const v of [undefined, '', 'lista', 'altro', 'Database ']) assert.equal(archivioCorrezioniDa(v), v === 'Database ' ? 'database' : 'spento', String(v));
  assert.equal(creaArchivioCorrezioni({ archivio: '', database: () => { throw new Error('non si apre'); } }), null);
});

test('spente: la scheda è quella di oggi e «correggi» non scrive', async () => {
  const env = await ambiente({ archivio: '' });
  const s = await env.scheda();
  assert.equal(s.daPagare, 3455);
  assert.equal(s.correzioni, null);
  assert.equal(riga(s, 3).daPagare.importo, 435);
  const r = await env.correggi(env.A, `${CHIAVE_A}|3`, 'quantita', { quantita: 25 });
  assert.deepEqual([r.stato, r.corpo.esito], [409, 'correzioni_non_attive']);
  assert.equal(env.db.stato.richieste.length, 0);
});

test('quantità, prezzo, e tutte e due: importi e totale', async () => {
  const env = await ambiente();
  let r = await env.correggi(env.A, `${CHIAVE_A}|3`, 'quantita', { quantita: 25 });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  let s = await env.scheda();
  assert.deepEqual([riga(s, 3).daPagare.quantita, riga(s, 3).daPagare.prezzo, riga(s, 3).daPagare.importo, riga(s, 3).daPagare.corretta], [25, 14.5, 362.5, true]);
  assert.equal(s.daPagare, 3382.5);
  const l = await env.chiedi(env.A, 'elenco', {});
  assert.equal(l.corpo.conteggi.find(x => x.chiave === CHIAVE_A).daPagare, 3382.5);
  r = await env.correggi(env.A, `${CHIAVE_A}|5`, 'prezzo', { prezzo: 15 });
  assert.equal(r.stato, 200);
  await env.correggi(env.A, `${CHIAVE_A}|4`, 'quantita', { quantita: 35 });
  await env.correggi(env.A, `${CHIAVE_A}|4`, 'prezzo', { prezzo: 16 });
  s = await env.scheda();
  assert.equal(riga(s, 5).daPagare.importo, 750);
  assert.equal(riga(s, 4).daPagare.importo, 560);
  assert.equal(s.daPagare, Math.round((3455 - 435 + 362.5 - 825 + 750 - 660 + 560) * 100) / 100);
  assert.equal(riga(s, 4).daPagare.correzioni.length, 2);
  assert.equal(riga(s, 4).daPagare.correzioni[0].persona, 'Amministratore di prova');
});

test('posizione e codifica: cambia la riga, non l\'importo', async () => {
  const env = await ambiente();
  let r = await env.correggi(env.A, `${CHIAVE_A}|1`, 'posizione', { posizione: 'Scala A, piano 2', scala: 'A', piano: 'P02', unita: 'A21' });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  r = await env.correggi(env.A, `${CHIAVE_A}|1`, 'codifica', { fase: 'Murature', attivita: 'Tramezzi', lavorazione: 'LAV00123' });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  const s = await env.scheda();
  const d = riga(s, 1).daPagare;
  assert.deepEqual([d.posizione, d.scala, d.piano, d.unita, d.fase, d.attivita, d.lavorazione, d.importo], ['Scala A, piano 2', 'A', 'P02', 'A21', 'Murature', 'Tramezzi', 'LAV00123', 135]);
  const no = await env.correggi(env.A, `${CHIAVE_A}|1`, 'codifica', { fase: 'Murature', attivita: 'Tramezzi', lavorazione: 'XYZ' });
  assert.deepEqual([no.stato, no.corpo.esito, no.corpo.campo], [400, 'payload_incompleto', 'valori']);
});

test('aggiungi una riga, poi correggila', async () => {
  const env = await ambiente();
  const id = uuid();
  const r = await env.chiedi(env.A, 'correggi', {
    chiave: CHIAVE_A, tipo: 'aggiungi', idEvento: id, valori: { voce: 'Piatto doccia di prova', um: 'cad', quantita: 2, prezzo: 50 },
  });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  const chiave = chiaveAggiunta(CHIAVE_A, id);
  assert.equal(chiave, `${CHIAVE_A}|A${id.slice(0, 8)}`);
  assert.equal(r.corpo.chiaveRiga, chiave);
  let s = await env.scheda();
  const nuova = s.righe.find(x => x.chiave === chiave);
  assert.deepEqual([nuova.aggiunta, nuova.voceFornitore, nuova.um, nuova.daPagare.importo], [true, 'Piatto doccia di prova', 'cad', 100]);
  assert.equal(s.daPagare, 3555);
  await env.correggi(env.A, chiave, 'quantita', { quantita: 3 });
  s = await env.scheda();
  assert.equal(s.righe.find(x => x.chiave === chiave).daPagare.importo, 150);
  const senzaVoce = await env.correggi(env.A, CHIAVE_A, 'aggiungi', { um: 'cad', quantita: 1, prezzo: 1 });
  assert.deepEqual([senzaVoce.stato, senzaVoce.corpo.campo], [400, 'valori']);
});

test('dividi una riga in due posizioni', async () => {
  const env = await ambiente();
  const parti = [{ quantita: 12, posizione: 'Scala A, piano 1' }, { quantita: 8, posizione: 'Scala A, piano 2' }];
  const r = await env.correggi(env.A, `${CHIAVE_A}|2`, 'dividi', { parti });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  const s = await env.scheda();
  const p1 = s.righe.find(x => x.chiave === `${CHIAVE_A}|2/1`);
  const p2 = s.righe.find(x => x.chiave === `${CHIAVE_A}|2/2`);
  assert.deepEqual([p1.daPagare.importo, p2.daPagare.importo, p1.daPagare.posizione, p2.daPagare.posizione], [174, 116, 'Scala A, piano 1', 'Scala A, piano 2']);
  assert.equal(riga(s, 2).daPagare.divisa, true);
  assert.equal(riga(s, 2).daPagare.importo, 0);
  assert.equal(s.daPagare, 3455);
  const ancora = await env.correggi(env.A, `${CHIAVE_A}|2`, 'dividi', { parti });
  assert.deepEqual([ancora.stato, ancora.corpo.esito], [409, 'riga_divisa']);
  const una = await env.correggi(env.A, `${CHIAVE_A}|4`, 'dividi', { parti: [{ quantita: 40 }] });
  assert.deepEqual([una.stato, una.corpo.campo], [400, 'valori']);
  await env.correggi(env.A, `${CHIAVE_A}|2/1`, 'quantita', { quantita: 10 });
  assert.equal((await env.scheda()).righe.find(x => x.chiave === `${CHIAVE_A}|2/1`).daPagare.importo, 145);
  // Ripristinare una parte la riporta a com'era appena divisa (12), non alla riga intera.
  avanti();
  await env.correggi(env.A, `${CHIAVE_A}|2/1`, 'ripristina');
  let s2 = await env.scheda();
  assert.deepEqual([s2.righe.find(x => x.chiave === `${CHIAVE_A}|2/1`).daPagare.quantita, s2.righe.find(x => x.chiave === `${CHIAVE_A}|2/1`).daPagare.importo], [12, 174]);
  // «Annulla la divisione» = ripristina la riga divisa: le parti spariscono, la riga torna intera.
  avanti();
  const annulla = await env.correggi(env.A, `${CHIAVE_A}|2`, 'ripristina');
  assert.equal(annulla.stato, 200, JSON.stringify(annulla.corpo));
  s2 = await env.scheda();
  assert.equal(s2.righe.some(x => x.chiave.startsWith(`${CHIAVE_A}|2/`)), false);
  assert.deepEqual([riga(s2, 2).daPagare.divisa, riga(s2, 2).daPagare.importo], [false, 290]);
  assert.equal(s2.daPagare, 3455);
});

test('togli e ripristina', async () => {
  const env = await ambiente();
  await env.correggi(env.A, `${CHIAVE_A}|6`, 'togli', {}, { nota: 'nel prossimo SAL' });
  await env.correggi(env.A, `${CHIAVE_A}|3`, 'quantita', { quantita: 25 });
  avanti();
  await env.correggi(env.A, `${CHIAVE_A}|3`, 'ripristina');
  const s = await env.scheda();
  assert.deepEqual([riga(s, 6).daPagare.tolta, riga(s, 6).daPagare.importo], [true, 0]);
  assert.deepEqual([riga(s, 3).daPagare.importo, riga(s, 3).daPagare.corretta], [435, false]);
  assert.equal(s.daPagare, 3455 - 1110);
});

test('una correzione più recente di «Non va bene» si paga', async () => {
  const env = await ambiente();
  const v = await env.chiedi(env.A, 'valida', { chiave: `${CHIAVE_A}|4`, esito: 'Non va bene', nota: 'quantità sbagliata', idEvento: uuid() });
  assert.equal(v.stato, 200, JSON.stringify(v.corpo));
  assert.equal(riga(await env.scheda(), 4).daPagare.importo, 0);
  avanti();
  await env.correggi(env.A, `${CHIAVE_A}|4`, 'quantita', { quantita: 35 });
  assert.equal(riga(await env.scheda(), 4).daPagare.importo, 577.5);
});

test('idEvento, tipo, valori, nota, riga e stato', async () => {
  const env = await ambiente();
  const id = uuid();
  const a = await env.chiedi(env.A, 'correggi', { chiave: `${CHIAVE_A}|3`, tipo: 'quantita', valori: { quantita: 25 }, idEvento: id });
  const b = await env.chiedi(env.A, 'correggi', { chiave: `${CHIAVE_A}|3`, tipo: 'quantita', valori: { quantita: 25 }, idEvento: id });
  assert.deepEqual([a.stato, b.stato, b.corpo.gia], [200, 200, true]);
  assert.equal(env.db.dati.length, 1);
  const altra = await env.chiedi(env.A, 'correggi', { chiave: `${CHIAVE_A}|4`, tipo: 'quantita', valori: { quantita: 25 }, idEvento: id });
  assert.deepEqual([altra.stato, altra.corpo.campo], [400, 'idEvento']);
  const tipo = await env.correggi(env.A, `${CHIAVE_A}|3`, 'cancella', {});
  assert.deepEqual([tipo.stato, tipo.corpo.campo], [400, 'tipo']);
  for (const q of ['tanti', null, 1e9, Number.NaN, '12']) {
    const x = await env.correggi(env.A, `${CHIAVE_A}|3`, 'quantita', { quantita: q });
    assert.deepEqual([x.stato, x.corpo.campo], [400, 'valori'], String(q));
  }
  const nota = await env.correggi(env.A, `${CHIAVE_A}|3`, 'togli', {}, { nota: 'x'.repeat(501) });
  assert.deepEqual([nota.stato, nota.corpo.esito], [400, 'nota_lunga']);
  const manca = await env.correggi(env.A, `${CHIAVE_A}|99`, 'quantita', { quantita: 1 });
  assert.deepEqual([manca.stato, manca.corpo.esito], [404, 'riga_non_trovata']);
  const emesso = await env.correggi(env.A, `${CHIAVE_EMESSO}|1`, 'quantita', { quantita: 1 });
  assert.deepEqual([emesso.stato, emesso.corpo.esito], [409, 'conteggio_non_lavorabile']);
  assert.equal(env.db.dati.length, 1);
  assert.ok(env.db.stato.richieste.every(x => !/INSERT/i.test(x.testo)));
  assert.ok(env.db.stato.richieste.some(x => x.testo.startsWith('EXEC sal.ScriviCorrezione ')));
});

test('chi non ha il conteggio non corregge e non legge', async () => {
  const env = await ambiente();
  const no = await env.correggi(env.V1, `${CHIAVE_A}|3`, 'quantita', { quantita: 25 });
  assert.deepEqual([no.stato, no.corpo.esito], [403, 'non_girato']);
  assert.equal(env.db.stato.richieste.length, 0);
  const pc = await env.correggi(env.F, `${CHIAVE_A}|3`, 'quantita', { quantita: 25 });
  assert.deepEqual([pc.stato, pc.corpo.esito], [403, 'dispositivo_non_registrato']);
  const g = await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', idEvento: uuid() });
  assert.equal(g.stato, 200, JSON.stringify(g.corpo));
  const si = await env.correggi(env.V1, `${CHIAVE_A}|3`, 'quantita', { quantita: 25 });
  assert.equal(si.stato, 200, JSON.stringify(si.corpo));
  const b = await env.correggi(env.V1, `${CHIAVE_B}|1`, 'quantita', { quantita: 1 });
  assert.equal(b.stato, 403);
});

test('guasti del database', async () => {
  const negato = Object.assign(new Error('The SELECT permission was denied'), { number: 229 });
  const s = await (await ambiente({ db: creaDatabaseSalFinto({ guasto: negato }) })).scheda();
  assert.deepEqual(s.correzioni, { letto: false, esito: 'lettura_negata' });
  assert.equal(s.daPagare, 3455);
  const casi = [
    [{ guastoScrittura: Object.assign(new Error('x'), { number: 229 }) }, 502, 'scrittura_negata'],
    [{ guasto: Object.assign(new Error('Invalid object name'), { number: 208 }) }, 502, 'tabella_non_trovata'],
    [{ guasto: Object.assign(new Error('socket hang up'), { code: 'ESOCKET' }) }, 503, 'dato_non_disponibile'],
  ];
  for (const [opz, stato, esito] of casi) {
    const env = await ambiente({ db: creaDatabaseSalFinto(opz) });
    const r = await env.correggi(env.A, `${CHIAVE_A}|3`, 'quantita', { quantita: 25 });
    assert.deepEqual([r.stato, r.corpo.esito], [stato, esito], esito);
    assert.ok(!JSON.stringify(r.corpo).match(/permission|socket|Invalid/i));
  }
});

test('un conteggio con righe corrette non va al giro di oggi: 409 bozza_da_script', async () => {
  const env = await ambiente();
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const v = await env.chiedi(env.A, 'valida', { chiave: `${CHIAVE_A}|${n}`, esito: 'Va bene', idEvento: uuid() });
    assert.equal(v.stato, 200, JSON.stringify(v.corpo));
  }
  await env.correggi(env.A, `${CHIAVE_A}|3`, 'quantita', { quantita: 25 });
  const b = await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  assert.deepEqual([b.stato, b.corpo.esito], [409, 'bozza_da_script']);
  // Dal 19/12/2026 anche senza correzioni la bozza è del generatore: 409 e un evento `bozza` (vedi sotto).
  const senza = await ambiente();
  await validaTutte(senza);
  const ok = await senza.chiedi(senza.A, 'bozza', { chiave: CHIAVE_A });
  assert.deepEqual([ok.stato, ok.corpo.esito], [409, 'bozza_da_script']);
});

test('applicaCorrezioni: in ordine di tempo, l\'ultima vince', () => {
  const base = [{ chiave: 'X/y|C|1', n: 1, quantitaDichiarata: 10, prezzoDichiarato: 2, prezzoRiferimento: null, importoDichiarato: 20, importoRicalcolato: null, sospesa: false }];
  const ev = (tipo, valori, quando) => ({ chiaveRiga: 'X/y|C|1', tipo, valori, quando, persona: 'P', idEvento: quando });
  const r = applicaCorrezioni(base, new Map(), [ev('quantita', { quantita: 5 }, '2026-12-10T09:02:00Z'), ev('quantita', { quantita: 7 }, '2026-12-10T09:01:00Z')]);
  assert.equal(r[0].daPagare.quantita, 5);
  assert.equal(r[0].daPagare.importo, 10);
});

// --- Bozza dal generatore anche senza correzioni (19/12/2026, «Tutto dal generatore») -----------------
// PREVISIONE (scritta prima del collaudo; base: funzioni 394 verdi su main 89ae15e): 9 casi nuovi → 403;
// i due casi toccati (colonne/tipi del file SQL e «409 bozza_da_script») restano due, con attese nuove.
//   - senza correzioni e pronto: 409 bozza_da_script, 1 evento Tipo bozza (ChiaveRiga = ChiaveConteggio,
//     Valori '{}', chi e dispositivo), 0 richieste PreparaBozza, scritto con la procedura;
//   - doppio tocco, anche insieme: sempre 409, 1 evento sola (idEvento dalla chiave);
//   - non pronto: bozza_non_pronta, 0 eventi; con correzioni: 409 senza scrivere; spenta: 200 e
//     PreparaBozza, 0 richieste al database;
//   - lettura: il segnale non è una correzione (n 0, 3.535,00 con tutte «Va bene», nessuna riga «corretta»); correggi non
//     lo accetta (400 tipo); guasto di scrittura: 502 scrittura_negata, niente PreparaBozza;
//   - SQL: vincolo vecchio rifiuta bozza; lo script ha la stessa lista nel CREATE e nel rimettere il
//     vincolo, lo tocca solo se manca bozza, e il riscontro dice la definizione.
test('senza correzioni e pronto: un evento `bozza`, 409 bozza_da_script, niente PreparaBozza', async () => {
  const env = await ambiente();
  await validaTutte(env);
  const b = await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  assert.deepEqual([b.stato, b.corpo.esito], [409, 'bozza_da_script'], JSON.stringify(b.corpo));
  assert.equal(eventiBozza(env).length, 1);
  const e = eventiBozza(env)[0];
  assert.deepEqual([e.Tipo, e.ChiaveConteggio, e.ChiaveRiga, e.Valori, e.Nota, e.IdPersona, e.Persona], ['bozza', CHIAVE_A, CHIAVE_A, '{}', null, 'amministratore-di-prova', 'Amministratore di prova']);
  assert.equal(e.Dispositivo, env.A.impronta);
  assert.match(e.IdEvento, ID_EVENTO);
  assert.equal(e.IdEvento, idEventoBozza(CHIAVE_A));
  assert.equal(richiesteBozza(env).length, 0);
  assert.equal(env.db.dati.length, 1);
  // Si scrive con la procedura, mai con un INSERT.
  assert.ok(env.db.stato.richieste.every(r => !/^\s*INSERT/i.test(r.testo)));
});

test('un secondo «Prepara la bozza» non scrive un secondo evento, nemmeno se i tocchi sono insieme', async () => {
  const env = await ambiente();
  await validaTutte(env);
  const due = await Promise.all([env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A }), env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A })]);
  assert.deepEqual(due.map(x => [x.stato, x.corpo.esito]), [[409, 'bozza_da_script'], [409, 'bozza_da_script']]);
  const terzo = await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  assert.deepEqual([terzo.stato, terzo.corpo.esito], [409, 'bozza_da_script']);
  assert.equal(eventiBozza(env).length, 1);
  assert.equal(env.db.dati.length, 1);
});

test('conteggio non pronto: bozza_non_pronta come oggi, nessun evento', async () => {
  const env = await ambiente();
  const b = await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  assert.deepEqual([b.stato, b.corpo.esito, b.corpo.motivo], [409, 'bozza_non_pronta', 'mancanti']);
  assert.equal(env.db.dati.length, 0);
  assert.equal(env.db.stato.scritture, 0);
  assert.equal(richiesteBozza(env).length, 0);
});

test('conteggio con correzioni: bozza_da_script come oggi, senza scrivere il segnale', async () => {
  const env = await ambiente();
  await validaTutte(env);
  await env.correggi(env.A, `${CHIAVE_A}|3`, 'quantita', { quantita: 25 });
  const prima = env.db.stato.scritture;
  const b = await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  assert.deepEqual([b.stato, b.corpo.esito], [409, 'bozza_da_script']);
  assert.equal(env.db.stato.scritture, prima);
  assert.equal(eventiBozza(env).length, 0);
  assert.equal(richiesteBozza(env).length, 0);
});

test('SAL_CORREZIONI spenta: niente cambia, la richiesta PreparaBozza e nessun accesso al database', async () => {
  const env = await ambiente({ archivio: '' });
  await validaTutte(env);
  const b = await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  assert.equal(b.stato, 200, JSON.stringify(b.corpo));
  assert.equal(b.corpo.esito, 'ok');
  assert.equal(richiesteBozza(env).length, 1);
  assert.equal(env.db.stato.richieste.length, 0);
});

test('il segnale non è una correzione: scheda, elenco e totali restano quelli di prima', async () => {
  const env = await ambiente();
  await validaTutte(env);
  const prima = await env.scheda();
  await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  assert.equal(eventiBozza(env).length, 1);
  const s = await env.scheda();
  assert.deepEqual(s.correzioni, { letto: true, n: 0 });
  assert.equal(s.daPagare, prima.daPagare);
  assert.equal(s.daPagare, 3535); // misurato: 3.455,00 senza decisioni più i 80,00 delle due gialle «Va bene» al dichiarato
  assert.ok(s.righe.every(r => r.daPagare.corretta === false && r.daPagare.correzioni.length === 0));
  const l = await env.chiedi(env.A, 'elenco', {});
  assert.equal(l.corpo.conteggi.find(x => x.chiave === CHIAVE_A).daPagare, 3535);
  // Una correzione vera dopo il segnale conta da sola: il segnale non fa numero.
  await env.correggi(env.A, `${CHIAVE_A}|3`, 'quantita', { quantita: 25 });
  const dopo = await env.scheda();
  assert.deepEqual(dopo.correzioni, { letto: true, n: 1 });
  assert.equal(dopo.daPagare, Math.round((prima.daPagare - riga(prima, 3).daPagare.importo + 25 * riga(prima, 3).daPagare.prezzo) * 100) / 100);
});

test('applicaCorrezioni salta il segnale e `correggi` non lo accetta dall\'app', async () => {
  const base = [{ chiave: 'X/y|C|1', n: 1, quantitaDichiarata: 10, prezzoDichiarato: 2, prezzoRiferimento: null, importoDichiarato: 20, importoRicalcolato: null, sospesa: false }];
  const sol = [{ chiaveConteggio: 'X/y|C', chiaveRiga: 'X/y|C', tipo: TIPO_BOZZA, valori: {}, quando: '2026-12-10T09:00:00Z', persona: 'P', idEvento: 'e1' }];
  const r = applicaCorrezioni(base, new Map(), sol);
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].daPagare.corretta, r[0].daPagare.importo, r[0].daPagare.correzioni.length], [false, 20, 0]);
  const env = await ambiente();
  const c = await env.correggi(env.A, CHIAVE_A, TIPO_BOZZA, {});
  assert.deepEqual([c.stato, c.corpo.campo], [400, 'tipo']);
  assert.equal(env.db.dati.length, 0);
});

test('guasto nella scrittura del segnale: 502 scrittura_negata, niente PreparaBozza', async () => {
  const env = await ambiente({ db: creaDatabaseSalFinto({ guastoScrittura: Object.assign(new Error('x'), { number: 229 }), adesso: () => new Date(orologio) }) });
  await validaTutte(env);
  const b = await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  assert.deepEqual([b.stato, b.corpo.esito], [502, 'scrittura_negata']);
  assert.equal(richiesteBozza(env).length, 0);
  assert.ok(!JSON.stringify(b.corpo).match(/permission|number|229/i));
});

test('il database col vincolo vecchio rifiuta `bozza`; lo script lo allarga ed è rieseguibile', async () => {
  const sql = fs.readFileSync(FILE_SQL, 'utf8');
  const vecchio = sql.replace(/, N'bozza'\)\)/g, '))');
  assert.notEqual(vecchio, sql);
  assert.ok(!tipiDelFileSql(vecchio).includes('bozza'));
  const env = await ambiente({ db: creaDatabaseSalFinto({ testoSql: vecchio, adesso: () => new Date(orologio) }) });
  await validaTutte(env);
  const b = await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  assert.notEqual(b.stato, 200);
  assert.equal(eventiBozza(env).length, 0);
  assert.equal(richiesteBozza(env).length, 0);
  // Lo script vero: la lista del CREATE TABLE e quella del vincolo rimesso sono la stessa, con bozza.
  const liste = [...sql.matchAll(/CHECK \(Tipo IN \(([^)]*)\)\)/g)].map(m => [...m[1].matchAll(/N'([^']*)'/g)].map(x => x[1]));
  assert.equal(liste.length, 2);
  assert.deepEqual(liste[0], TIPI_DATABASE);
  assert.deepEqual(liste[1], TIPI_DATABASE);
  // Rieseguibile: tocca il vincolo solo se non contiene già `bozza`; e il riscontro dice la definizione.
  assert.match(sql, /IF EXISTS \(SELECT 1 FROM sys\.check_constraints WHERE name = 'CK_Correzioni_Tipo'[^\n]*definition NOT LIKE '%bozza%'\)/);
  assert.match(sql, /N'vincolo tipo'[\s\S]*sys\.check_constraints/);
  assert.equal([...sql.matchAll(/DROP CONSTRAINT CK_Correzioni_Tipo/g)].length, 1);
});

// --- Stato stabile dopo «Approva» (19/12/2026, Designer): la funzione dice «segnale già scritto» ---------
// PREVISIONE: +2 casi → 405. Prima del tocco `segnaleBozza` è false e la bozza si può chiedere (scheda: puoChiedere
// vero, elenco: prontoBozza vero); dopo, in scheda ed elenco, `segnaleBozza` è true e puoChiedere/prontoBozza falsi;
// spente: false sempre; un altro conteggio non ce l'ha; le correzioni non cambiano (n 0, totale uguale).
test('segnale già scritto: scheda ed elenco lo dicono, e «Approva» non si può più chiedere', async () => {
  const env = await ambiente();
  await validaTutte(env);
  const prima = await env.scheda();
  const elencoPrima = (await env.chiedi(env.A, 'elenco', {})).corpo.conteggi.find(x => x.chiave === CHIAVE_A);
  assert.deepEqual([prima.segnaleBozza, prima.bozza.puoChiedere, elencoPrima.segnaleBozza, elencoPrima.prontoBozza], [false, true, false, true]);
  await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  const dopo = await env.scheda();
  const elencoDopo = (await env.chiedi(env.A, 'elenco', {})).corpo.conteggi.find(x => x.chiave === CHIAVE_A);
  assert.deepEqual([dopo.segnaleBozza, dopo.bozza.puoChiedere, elencoDopo.segnaleBozza, elencoDopo.prontoBozza], [true, false, true, false]);
  assert.deepEqual(dopo.correzioni, { letto: true, n: 0 });
  assert.equal(dopo.daPagare, prima.daPagare);
  // Un altro conteggio non ha il segnale.
  const b = (await env.chiedi(env.A, 'elenco', {})).corpo.conteggi.find(x => x.chiave === CHIAVE_B);
  assert.ok(!b || b.segnaleBozza === false);
});

test('correzioni spente: segnaleBozza è sempre false', async () => {
  const env = await ambiente({ archivio: '' });
  await validaTutte(env);
  const s = await env.scheda();
  assert.equal(s.segnaleBozza, false);
  assert.equal(s.bozza.puoChiedere, true);
  const e = (await env.chiedi(env.A, 'elenco', {})).corpo.conteggi.find(x => x.chiave === CHIAVE_A);
  assert.equal(e.segnaleBozza, false);
});

// Il motivo del fermo (19/12/2026, SAL): `ConteggiSal.MotivoStato` esce in scheda ed elenco anche fuori dai Sospesi.
// PREVISIONE: +1 caso → 407; un conteggio Verificato con MotivoStato pieno lo porta così com'è in scheda ed elenco; vuoto resta vuoto.
test('MotivoStato esce in scheda ed elenco anche per un conteggio non Sospeso, senza riconoscerne il caso', async () => {
  const env = await ambiente();
  const testoFermo = "Bozza ferma: la riga è senza quantità o prezzo. Correggi la riga 3 e si rifà da sola.";
  const prima = await env.scheda();
  assert.equal(prima.conteggio.motivoStato, '');
  env.finte.dati.ConteggiSalProva.find(x => x.Title === CHIAVE_A).MotivoStato = testoFermo;
  const s = await env.scheda();
  assert.equal(s.conteggio.stato, 'Verificato');
  assert.equal(s.conteggio.motivoStato, testoFermo);
  const e = (await env.chiedi(env.A, 'elenco', {})).corpo.conteggi.find(x => x.chiave === CHIAVE_A);
  assert.equal(e.motivoStato, testoFermo);
});
