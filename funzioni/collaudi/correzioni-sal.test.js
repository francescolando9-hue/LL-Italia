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
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaAccesso } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaListeSal } from '../src/liste-sal.js';
import { creaSal } from '../src/sal.js';
import {
  COLONNE_CORREZIONI, TIPI_CORREZIONE, archivioCorrezioniDa, creaArchivioCorrezioni, creaDatabaseCorrezioni, applicaCorrezioni, chiaveAggiunta,
} from '../src/correzioni-sal.js';
import { creaListeSalFinte, CHIAVE_A, CHIAVE_B, CHIAVE_EMESSO } from './liste-sal-finte.js';
import { creaDatabaseSalFinto, colonneDelFileSql, tipiDelFileSql, permessiDelFileSql } from './database-sal-finto.js';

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
  const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, ora: () => orologio });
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
  return { db, chiedi, correggi, scheda, A, V1, F, registro };
}
const riga = (s, n) => s.righe.find(x => x.chiave === `${CHIAVE_A}|${n}`);

test('il file SQL: colonne, tipi e permessi minimi', () => {
  assert.deepEqual(colonneDelFileSql().map(c => c.nome), COLONNE_CORREZIONI);
  assert.equal(COLONNE_CORREZIONI.length, 11);
  assert.deepEqual(tipiDelFileSql(), TIPI_CORREZIONE);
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
  const senza = await ambiente();
  for (const n of [1, 2, 3, 4, 5, 6]) await senza.chiedi(senza.A, 'valida', { chiave: `${CHIAVE_A}|${n}`, esito: 'Va bene', idEvento: uuid() });
  const ok = await senza.chiedi(senza.A, 'bozza', { chiave: CHIAVE_A });
  assert.equal(ok.stato, 200, JSON.stringify(ok.corpo));
});

test('applicaCorrezioni: in ordine di tempo, l\'ultima vince', () => {
  const base = [{ chiave: 'X/y|C|1', n: 1, quantitaDichiarata: 10, prezzoDichiarato: 2, prezzoRiferimento: null, importoDichiarato: 20, importoRicalcolato: null, sospesa: false }];
  const ev = (tipo, valori, quando) => ({ chiaveRiga: 'X/y|C|1', tipo, valori, quando, persona: 'P', idEvento: quando });
  const r = applicaCorrezioni(base, new Map(), [ev('quantita', { quantita: 5 }, '2026-12-10T09:02:00Z'), ev('quantita', { quantita: 7 }, '2026-12-10T09:01:00Z')]);
  assert.equal(r[0].daPagare.quantita, 5);
  assert.equal(r[0].daPagare.importo, 10);
});
