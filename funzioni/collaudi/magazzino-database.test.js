// «Arrivato» del Magazzino dal database, dietro l'interruttore MAGAZZINO_CARICHI. Dati
// inventati: lista finta e database finto con le STESSE righe (database-carichi-finto.js).
//
// PREVISIONE, scritta prima del codice. Per ogni caso: ingresso → esito atteso.
//   A. Interruttore
//     A1 assente, vuoto, `lista`, ` LISTA ` → la risposta di oggi, 0 domande al database;
//     A2 `database` → 0 letture della lista `Carichi`, 1 sola domanda al database;
//     A3 `databse`, `si`, `true` → «arrivato» 502 `archivio_non_configurato`, lista `carichi`,
//        senza il campo `carichi`; né lista né database letti; bolle, ordini e riepilogo 200.
//   B. Stessa risposta
//     B1 MNG e SNZ2.2, 6 righe ciascuna → corpo identico dalla lista e dal database, campo per
//        campo e nello stesso ordine; le chiavi di ogni riga sono le 10 di oggi;
//     B2 casi scomodi (stesso giorno su tre righe, luglio con l'ora legale, testo di 230
//        caratteri, spazi in coda, senza chiave della foto, quantità con decimali, Proposto)
//        → corpo identico;
//     B3 un carico col fornitore che non si trova → la riga resta, col fornitore vuoto;
//     B4 una commessa scritta con altre maiuscole nel database → fuori, come dalla lista.
//   C. Tetto
//     C1 2.000 righe → 2.000 e `troncato` falso, dalla lista e dal database;
//     C2 2.001 righe → 2.000 e `troncato` vero, stesse righe nelle due.
//   D. Mai un elenco vuoto presentato come buono
//     D1 tabella vuota → 502 `carichi_non_copiati`, lista `carichi`, senza `carichi`;
//     D2 solo righe nate nel database, copia non fatta → lo stesso errore;
//     D3 copia fatta e commessa senza carichi → 200 con 0 righe;
//     D4 il database risponde senza nessuna riga → 502 `carichi_non_copiati`.
//   L. La chiave del fornitore (`idFornitore`, il numero in `Fornitori`) è la stessa per ordini e
//      carichi, dalla lista e dal database; 0 se manca.
//   E. Guasti, tutti 502 con lista `carichi`, senza righe, e la lista `Carichi` mai letta al posto
//      del database: server o database non impostati → `archivio_non_configurato`; accesso o
//      SELECT negati (ELOGIN, 229, 916) → `lettura_negata`; tabella assente (208) →
//      `lista_non_trovata`; colonna assente (207) → `campi_mancanti` col suo nome; rete, tempo
//      scaduto, client → `errore_lista`. Nessun testo del server nella risposta.
//   F. Numeri nuovi e ordine `ORD…`
//     F1 due carichi 10001 e 10002, uno con ordine `ORD…`, su una bolla e un fornitore che ci
//        sono già → «Per fornitore» e i legami fra bolla e ordine uguali a quelli che darebbe la
//        lista con le stesse righe; la bolla ha i suoi carichi nuovi; l'ordine aperto del
//        fornitore è legato alla bolla; nella risposta l'ordine del carico non c'è, come oggi.
//   G. La SELECT è una, senza scritture, e la commessa viaggia come parametro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaAccesso } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaListeMagazzino, MASSIMI } from '../src/liste-magazzino.js';
import { creaMagazzino } from '../src/magazzino.js';
import { archivioCarichiDa, conArchivioCarichi, creaDatabaseCarichi } from '../src/carichi-database.js';
import { creaAccessoSql } from '../src/dati-sql.js';
import { raggruppa, filtra, legami, fotoDelleBolle } from '../../modules/magazzino/fornitori.js';
import { creaListeMagazzinoFinte, datiInventati } from './liste-magazzino-finte.js';
import { creaDatabaseCarichiFinto, daListaADatabase } from './database-carichi-finto.js';

const TOKEN = 'LLI-SEGN-collaudo-0620';
const OROLOGIO = Date.UTC(2026, 11, 10, 9, 0, 0);
const CAMPI_OGGI = ['id', 'arrivato', 'articolo', 'quantita', 'unita', 'natura', 'fornitore', 'idFornitore', 'bolla', 'idClient', 'fase', 'daConfermare'];

// Un dispositivo registrato, una volta sola: chi può leggere lo prova magazzino.test.js.
function nuovoDispositivo() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { privateKey, spki, impronta: improntaDi(spki) };
}
function richiesta(azione, parametri = {}, dev = LETTORE) {
  const d = { token: TOKEN, azione, impronta: dev.impronta, istante: OROLOGIO, nonce: crypto.randomBytes(16).toString('base64url'), parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  if (azione === 'chiedi') d.chiavePubblica = dev.spki;
  return d;
}
const LETTORE = nuovoDispositivo();
const AMMINISTRA = nuovoDispositivo();
const dispositivi = creaTelefoniInMemoria();
await dispositivi.scrivi('in-attesa', AMMINISTRA.impronta, { ChiavePubblica: AMMINISTRA.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
const identita = creaIdentita({
  dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
  nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [AMMINISTRA.impronta], ora: () => OROLOGIO,
  personeIniziali: [
    { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['magazzino'], ruoli: ['amministra'] },
    { nome: 'Lettore Magazzino', ufficio: '', tipo: 'persona', moduli: ['bolle', 'magazzino'], ruoli: ['firma'] },
  ],
});
{
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => OROLOGIO });
  const c = await accesso.gestisci(richiesta('chiedi', { nome: 'Telefono L', tipo: 'telefono', idDispositivo: 'disp-L-0001' }));
  assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
  const a = await accesso.gestisci(richiesta('abilita', { dispositivo: LETTORE.impronta, codice: c.corpo.codice, persona: 'lettore-magazzino' }, AMMINISTRA));
  assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
}

// Il Magazzino con l'interruttore: `db` è il database finto, `interroga` lo sostituisce.
function ambiente({ archivio, dati = datiInventati(), db = creaDatabaseCarichiFinto(daListaADatabase(dati.Carichi)), interroga = db.interroga } = {}) {
  const finte = creaListeMagazzinoFinte({ dati });
  const registro = [];
  const liste = conArchivioCarichi({
    archivio,
    liste: creaListeMagazzino({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, ora: () => OROLOGIO, attendi: async () => {} }),
    database: () => creaDatabaseCarichi({ interroga }),
  });
  const mag = creaMagazzino({ identita, liste, token: TOKEN, ora: () => OROLOGIO });
  return {
    db, finte, registro,
    chiedi: (azione, parametri) => mag.gestisci(richiesta(azione, parametri), { registra: (p, e) => registro.push(`${p}: ${e && e.message}`) }),
    lettureCarichi: () => finte.stato.richieste.filter(i => i.includes("getbytitle('Carichi')")).length,
  };
}
// La lista non dà la `Natura`, il database sì: il resto della risposta deve essere uguale.
const senzaNatura = corpo => ({ ...corpo, carichi: corpo.carichi.map(c => ({ ...c, natura: '' })) });
const arrivato = (env, commessa = 'MNG') => env.chiedi('arrivato', { commessa });
function senzaRighe(r, esito, messaggio = '') {
  assert.equal(r.stato, 502, `${messaggio} ${JSON.stringify(r.corpo)}`);
  assert.equal(r.corpo.esito, esito, messaggio);
  assert.equal(r.corpo.lista, 'carichi', messaggio);
  assert.equal('carichi' in r.corpo, false, `${messaggio}: nessun elenco insieme a un errore`);
}

test('A1: assente, vuoto o «lista» → la risposta di oggi, e il database non si tocca', async () => {
  const diretta = creaListeMagazzino({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: creaListeMagazzinoFinte().chiama });
  assert.equal(conArchivioCarichi({ archivio: undefined, liste: diretta, database: () => assert.fail('database costruito') }), diretta, 'spento: le liste di oggi, lo stesso oggetto');
  const oggi = await arrivato(ambiente());
  assert.equal(oggi.stato, 200, JSON.stringify(oggi.corpo));
  assert.equal(oggi.corpo.carichi.length, 6);
  for (const archivio of [undefined, null, '', '  ', 'lista', ' LISTA ']) {
    const env = ambiente({ archivio });
    assert.equal(archivioCarichiDa(archivio), 'lista');
    assert.deepEqual((await arrivato(env)).corpo, oggi.corpo, String(archivio));
    assert.equal(env.db.stato.richieste.length, 0, String(archivio));
    assert.ok(env.lettureCarichi() >= 1);
  }
});

test('A2: «database» → una domanda sola al database, la lista Carichi non si legge', async () => {
  for (const archivio of ['database', ' Database ']) {
    const env = ambiente({ archivio });
    const r = await arrivato(env);
    assert.equal(r.stato, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo.carichi.length, 6);
    assert.equal(env.db.stato.richieste.length, 1);
    assert.equal(env.lettureCarichi(), 0);
  }
});

test('A3: un valore sbagliato è un errore che si vede; le altre viste restano', async () => {
  for (const archivio of ['databse', 'si', 'true', 'lista,database']) {
    const env = ambiente({ archivio });
    senzaRighe(await arrivato(env), 'archivio_non_configurato', archivio);
    assert.equal(env.db.stato.richieste.length, 0);
    assert.equal(env.lettureCarichi(), 0);
    assert.ok(env.registro.some(x => x.includes('MAGAZZINO_CARICHI')), 'il registro dice quale impostazione');
    for (const altra of ['bolle', 'ordini']) assert.equal((await env.chiedi(altra, { commessa: 'MNG' })).stato, 200, altra);
    assert.equal((await env.chiedi('riepilogo')).stato, 200);
  }
});

test('B1: stesse righe, stessa risposta, campo per campo e nello stesso ordine', async () => {
  for (const commessa of ['MNG', 'SNZ2.2']) {
    const l = await arrivato(ambiente(), commessa);
    const d = await arrivato(ambiente({ archivio: 'database' }), commessa);
    assert.equal(d.stato, 200, JSON.stringify(d.corpo));
    assert.equal(d.corpo.carichi.length, 6);
    assert.equal(JSON.stringify(senzaNatura(d.corpo)), JSON.stringify(l.corpo), commessa);
    assert.ok(d.corpo.carichi.every(c => c.natura === 'Materiale'), 'dal database la natura c\'è');
    for (const c of d.corpo.carichi) assert.deepEqual(Object.keys(c), CAMPI_OGGI);
  }
});

function datiScomodi() {
  const d = datiInventati({ commesse: ['MNG'], carichi: 3 });
  const base = { ...d.Carichi[0], Commessa: 'MNG' };
  d.Carichi.push(
    { ...base, ID: 901, Title: 'Terzo dello stesso giorno', DataConsegna: '2026-07-14T22:00:00Z' },
    { ...base, ID: 900, Title: 'Secondo dello stesso giorno', DataConsegna: '2026-07-14T22:00:00Z', Quantita: 0.0625 },
    { ...base, ID: 899, Title: 'x'.repeat(230), DataConsegna: '2026-07-14T22:00:00Z', StatoAttribuzione: 'Confermato' },
    { ...base, ID: 902, Title: 'Con spazi in coda  ', NumeroBolla: ' 77 ', IdClient: null, Quantita: 1234.5 },
    { ...base, ID: 903, IdClient: `SenzaFoto-${'k'.repeat(90)}`, UnitaMisura: 'm²' },
  );
  return d;
}
test('B2: i casi scomodi escono uguali', async () => {
  const dati = datiScomodi();
  const l = await arrivato(ambiente({ dati }));
  const d = await arrivato(ambiente({ archivio: 'database', dati }));
  assert.equal(l.corpo.carichi.length, 8);
  assert.equal(JSON.stringify(senzaNatura(d.corpo)), JSON.stringify(l.corpo));
  const luglio = d.corpo.carichi.filter(c => c.arrivato === '2026-07-15');
  assert.deepEqual(luglio.map(c => c.id), [899, 900, 901]);
  for (const c of d.corpo.carichi) {
    assert.equal(typeof c.quantita, 'number');
    assert.equal(typeof c.id, 'number');
  }
});

test('B3: il fornitore che non si trova non fa sparire il carico', async () => {
  const dati = datiInventati({ commesse: ['MNG'] });
  dati.Carichi[2].FornitoreRif = null;
  dati.Carichi[2].FornitoreRifId = null;
  const l = await arrivato(ambiente({ dati }));
  const d = await arrivato(ambiente({ archivio: 'database', dati }));
  assert.equal(d.corpo.carichi.length, 6);
  assert.equal(d.corpo.carichi.filter(c => c.fornitore === '').length, 1);
  assert.deepEqual(senzaNatura(d.corpo), l.corpo);
});

test('B4: una commessa con altre maiuscole resta fuori, come dalla lista', async () => {
  const dati = datiInventati({ commesse: ['MNG'] });
  dati.Carichi[0].Commessa = 'mng';
  const l = await arrivato(ambiente({ dati }));
  const d = await arrivato(ambiente({ archivio: 'database', dati }));
  assert.equal(d.corpo.carichi.length, 5);
  assert.deepEqual(senzaNatura(d.corpo), l.corpo);
});

test('C: stesso tetto e stesso segno di elenco troncato', async () => {
  assert.equal(MASSIMI.carichi, 2000);
  for (const [quanti, troncato] of [[2000, false], [2001, true]]) {
    const dati = datiInventati({ commesse: ['MNG'], carichi: quanti });
    const l = await arrivato(ambiente({ dati }));
    const d = await arrivato(ambiente({ archivio: 'database', dati }));
    assert.equal(l.corpo.troncato, troncato, `lista ${quanti}`);
    assert.equal(d.corpo.troncato, troncato, `database ${quanti}`);
    assert.equal(d.corpo.carichi.length, 2000);
    assert.equal(JSON.stringify(senzaNatura(d.corpo)), JSON.stringify(l.corpo));
  }
});

test('D1, D2 e D4: senza la copia iniziale è un errore, non «niente è arrivato»', async () => {
  const { Carichi } = datiInventati();
  const casi = {
    'tabella vuota': creaDatabaseCarichiFinto(),
    'solo righe nate nel database': creaDatabaseCarichiFinto(daListaADatabase(Carichi.map((r, i) => ({ ...r, ID: 10001 + i })), { primaDelDatabase: false })),
    'nessuna riga nella risposta': { stato: { richieste: [] }, interroga: async () => ({ righe: [] }) },
    'risposta senza righe': { stato: { richieste: [] }, interroga: async () => null },
  };
  for (const [nome, db] of Object.entries(casi)) {
    const env = ambiente({ archivio: 'database', db });
    senzaRighe(await arrivato(env), 'carichi_non_copiati', nome);
    assert.equal(env.lettureCarichi(), 0, `${nome}: la lista ferma non si legge al suo posto`);
  }
});

test('D3: copia fatta e cantiere senza carichi → niente è arrivato, e va bene', async () => {
  const r = await arrivato(ambiente({ archivio: 'database' }), 'TN1');
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.deepEqual(r.corpo.carichi, []);
  assert.equal(r.corpo.troncato, false);
});

test('E: ogni guasto del database ha il suo esito, e la lista non si legge al suo posto', async () => {
  const guasto = (messaggio, altro) => Object.assign(new Error(messaggio), altro);
  const SEGRETO = 'server-inventato.database.windows.net';
  const casi = [
    ['archivio_non_configurato', creaAccessoSql({ server: '', database: '' })],
    ['lettura_negata', guasto(`Login failed ${SEGRETO}`, { code: 'ELOGIN' })],
    ['lettura_negata', guasto(`SELECT permission was denied ${SEGRETO}`, { number: 229 })],
    ['lettura_negata', guasto(`not able to access the database ${SEGRETO}`, { number: 916 })],
    ['lista_non_trovata', guasto(`Invalid object name ${SEGRETO}`, { number: 208 })],
    ['errore_lista', guasto(`Failed to connect to ${SEGRETO}`, { code: 'ESOCKET' })],
    ['errore_lista', guasto(`Timeout ${SEGRETO}`, { code: 'ETIMEOUT' })],
    ['errore_lista', guasto('Cannot find package tedious', { code: 'ERR_MODULE_NOT_FOUND' })],
  ];
  for (const [esito, come] of casi) {
    const env = ambiente({ archivio: 'database', interroga: typeof come === 'function' ? come : async () => { throw come; } });
    const r = await arrivato(env);
    senzaRighe(r, esito, String(come.message || 'configurazione'));
    assert.ok(!JSON.stringify(r.corpo).includes(SEGRETO));
    assert.equal(env.lettureCarichi(), 0);
    assert.equal(env.registro.length, 1, 'la causa vera va nel registro');
  }
  const { Carichi } = datiInventati();
  const senza = ambiente({ archivio: 'database', db: creaDatabaseCarichiFinto({ ...daListaADatabase(Carichi), senzaColonna: 'StatoAttribuzione' }) });
  const r = await arrivato(senza);
  senzaRighe(r, 'campi_mancanti');
  assert.deepEqual(r.corpo.campi, ['StatoAttribuzione']);
});

test('F1: numeri da 10001 e ordine «ORD…»: «Per fornitore» e legami reggono', async () => {
  const dati = datiInventati({ commesse: ['MNG'] });
  const bolla = dati.BolleInArrivo[4];
  const fornitore = dati.Ordini[0].FornitoreRif.Title;
  const nuovo = { ...dati.Carichi[0], FornitoreRif: { Title: fornitore }, IdClient: bolla.IdClient, NumeroBolla: '900', DataConsegna: '2026-12-09T23:00:00Z', StatoAttribuzione: 'Automatico' };
  const nuovi = [{ ...nuovo, ID: 10001, Title: 'Articolo nuovo', IdOrdine: 'ORD2026120901' }, { ...nuovo, ID: 10002, Title: 'Altro articolo nuovo', IdOrdine: null }];
  // Il database: le righe della lista più le due nuove. La lista «come sarebbe»: le stesse righe.
  const db = daListaADatabase([...dati.Carichi, ...nuovi]);
  for (const r of db.righe) if (r.Id > 10000) r.PrimaDelDatabase = false;
  const conDb = ambiente({ archivio: 'database', dati, db: creaDatabaseCarichiFinto(db) });
  const conLista = ambiente({ dati: { ...dati, Carichi: [...dati.Carichi, ...nuovi] } });
  const viste = async env => {
    const [o, a, b] = await Promise.all([env.chiedi('ordini', { commessa: 'MNG' }), arrivato(env), env.chiedi('bolle', { commessa: 'MNG' })]);
    for (const r of [o, a, b]) assert.equal(r.stato, 200, JSON.stringify(r.corpo));
    return { ordini: o.corpo.ordini, carichi: a.corpo.carichi, bolle: b.corpo.bolle };
  };
  const d = await viste(conDb);
  const l = await viste(conLista);
  assert.equal(d.carichi.length, 8);
  assert.deepEqual(d.carichi.slice(0, 2).map(c => c.id), [10001, 10002]);
  assert.ok(!JSON.stringify(d.carichi).includes('ORD2026120901'), 'l\'ordine del carico non è nella risposta, come oggi');
  assert.deepEqual(raggruppa(d), raggruppa(l));
  const ld = legami(d);
  const ll = legami(l);
  const nudi = m => [...m].map(([id, x]) => [id, { ...x, carichi: senzaNatura(x).carichi }]);
  assert.deepEqual(nudi(ld.perBolla), nudi(ll.perBolla));
  assert.deepEqual([...ld.perOrdine], [...ll.perOrdine]);
  const sua = ld.perBolla.get(bolla.ID);
  assert.deepEqual(sua.carichi.map(c => c.id).filter(id => id > 10000), [10001, 10002]);
  assert.ok(sua.ordini.some(o => o.id === dati.Ordini[0].ID), 'l\'ordine aperto del fornitore, col numero della lista');
  assert.ok(ld.perOrdine.get(dati.Ordini[0].ID).some(b => b.id === bolla.ID));
  const blocco = raggruppa(d).find(b => b.nome === fornitore);
  assert.ok(blocco.materiali.some(m => m.articolo === 'Articolo nuovo'));
  assert.ok(blocco.ordini.some(o => o.id === dati.Ordini[0].ID));
});

test('G: una SELECT sola, senza scritture, con la commessa come parametro', async () => {
  const env = ambiente({ archivio: 'database' });
  await arrivato(env);
  const [{ testo, parametri }] = env.db.stato.richieste;
  assert.deepEqual(parametri, { commessa: 'MNG' });
  assert.ok(!testo.includes('MNG'));
  assert.ok(!/\b(INSERT|UPDATE|DELETE|MERGE|EXEC)\b/i.test(testo));
  assert.deepEqual([...new Set([...testo.matchAll(/\b(magazzino|gruppo)\.\w+/g)].map(m => m[0]))].sort(), ['gruppo.Fornitori', 'magazzino.Carichi']);
});

test('L: la chiave del fornitore è la stessa per ordini e carichi, dalla lista e dal database', async () => {
  const dati = datiInventati({ commesse: ['MNG'] });
  dati.Carichi[5].FornitoreRif = { Title: 'Fornitore nato nel database' };
  dati.Carichi[5].FornitoreRifId = null;
  dati.Ordini[1].FornitoreRif = null;
  dati.Ordini[1].FornitoreRifId = null;
  for (const archivio of ['lista', 'database']) {
    const env = ambiente({ archivio, dati });
    const { carichi } = (await arrivato(env)).corpo;
    const { ordini } = (await env.chiedi('ordini', { commessa: 'MNG' })).corpo;
    const attesi = new Map(dati.Carichi.map(r => [r.ID, r.FornitoreRifId || 0]));
    assert.equal(carichi.length, 6);
    for (const c of carichi) assert.equal(c.idFornitore, attesi.get(c.id), `${archivio} carico ${c.id}`);
    assert.equal(carichi.find(c => c.fornitore === 'Fornitore nato nel database').idFornitore, 0);
    assert.equal(ordini.find(o => o.id === dati.Ordini[1].ID).idFornitore, 0, 'ordine senza anagrafica');
    // Stesso nome, stesso numero: è ciò che porta dall'ordine al blocco del fornitore.
    const alfa = ordini.find(o => o.fornitore === 'Alfa Laterizi srl');
    assert.ok(alfa.idFornitore > 0);
    assert.ok(carichi.filter(c => c.fornitore === alfa.fornitore).every(c => c.idFornitore === alfa.idFornitore));
    const blocchi = raggruppa({ ordini, carichi });
    assert.deepEqual(blocchi.filter(b => b.ids.includes(alfa.idFornitore)).map(b => b.nome), ['Alfa Laterizi srl'], 'un blocco solo ha quella chiave');
  }
});

test('H: la Natura arriva com\'è scritta, e nessuna riga si perde per la strada', async () => {
  const dati = datiInventati({ commesse: ['MNG'] });
  const nature = ['Materiale', 'Minuto', 'Nolo', 'Prestazione', null, 'NaturaMaiVista'];
  dati.Carichi.forEach((r, i) => { r.Natura = nature[i]; });
  const d = await arrivato(ambiente({ archivio: 'database', dati }));
  assert.equal(d.stato, 200, JSON.stringify(d.corpo));
  const perId = new Map(d.corpo.carichi.map(c => [c.id, c.natura]));
  assert.deepEqual(dati.Carichi.map(r => perId.get(r.ID)), ['Materiale', 'Minuto', 'Nolo', 'Prestazione', '', 'NaturaMaiVista']);
  // Dalla lista la colonna non si chiede: la natura è vuota, e l'app mostra tutto.
  const env = ambiente({ dati });
  const l = await arrivato(env);
  assert.equal(l.corpo.carichi.length, 6);
  assert.ok(l.corpo.carichi.every(c => c.natura === ''));
  assert.ok(!env.finte.stato.richieste.some(x => x.includes('Natura')));
});

test('I: «Per fornitore» non conta prestazioni e noleggi fra i materiali; bolle e dettaglio le tengono', () => {
  const riga = (id, altro) => ({ id, arrivato: '2026-12-02', articolo: `Voce ${id}`, quantita: 1, unita: 'n', natura: 'Materiale', fornitore: 'Alfa', bolla: '10', idClient: 'k1', fase: '', daConfermare: false, ...altro });
  const carichi = [
    riga(1), riga(2, { natura: 'Prestazione' }), riga(3, { natura: 'Minuto' }), riga(4, { natura: 'Nolo' }), riga(5, { natura: '' }), riga(6, { natura: 'Altra' }), riga(7, { natura: undefined }),
    riga(8, { fornitore: 'Beta', natura: 'Prestazione', bolla: '11', idClient: 'k2' }),
    riga(9, { fornitore: 'Gamma', natura: 'Nolo', bolla: '12', idClient: 'k3', articolo: 'Trabattello' }),
  ];
  const bolle = [{ id: 101, idClient: 'k1', scattata: '2026-12-02' }, { id: 102, idClient: 'k2', scattata: '2026-12-02' }, { id: 103, idClient: 'k3', scattata: '2026-12-02' }];
  const [alfa, beta, gamma] = raggruppa({ carichi, bolle });
  assert.deepEqual(alfa.materiali.map(m => m.articolo), ['Voce 1', 'Voce 3', 'Voce 5', 'Voce 6', 'Voce 7']);
  assert.equal(beta.nome, 'Beta');
  assert.equal(beta.materiali.length, 0);
  assert.deepEqual([alfa, beta, gamma].map(b => b.soloPrestazioni), [false, true, true]);
  assert.deepEqual([gamma.nome, gamma.materiali.length, gamma.bolle.map(b => b.bolla.id)], ['Gamma', 0, [103]], 'chi ha solo noleggi resta, con la sua bolla');
  // Una ricerca che toglie i materiali di Alfa non lo fa diventare «solo trasporti».
  const ordini = [{ id: 1, fornitore: 'Alfa', righe: [{ articolo: 'Tubo' }] }];
  const [cercato] = filtra(raggruppa({ carichi, bolle, ordini }), { cerca: 'tubo' });
  assert.deepEqual([cercato.nome, cercato.materiali.length, cercato.soloPrestazioni], ['Alfa', 0, false]);
  // Si cerca un noleggio: l'ordine si trova, e il fornitore resta «solo noleggi», non «niente arrivato».
  const nolo = [{ id: 2, fornitore: 'Gamma', righe: [{ articolo: 'Trabattello' }] }];
  const trovati = filtra(raggruppa({ carichi, bolle, ordini: nolo }), { cerca: 'trabattello' });
  assert.deepEqual(trovati.map(b => [b.nome, b.materiali.length, b.soloPrestazioni]), [['Gamma', 0, true]]);
  assert.deepEqual(beta.bolle.map(b => b.bolla.id), [102], 'la bolla di sole prestazioni resta');
  const l = legami({ carichi, bolle });
  assert.equal(l.perBolla.get(101).carichi.length, 7, 'nella bolla tutte le righe');
  assert.equal(l.perBolla.get(102).carichi.length, 1);
});

test('L: la bolla si trova per chiave, mai per numero; due foto si aprono tutte e due', () => {
  const riga = (idClient, altro) => ({ arrivato: '2026-12-02', natura: 'Materiale', fornitore: 'Alfa', bolla: '10', idClient, ...altro });
  const [uno, due] = [riga('a1'), riga('a2', { natura: 'Prestazione' })];
  const altroFornitore = riga('b1', { fornitore: 'Beta' });
  const altroGiorno = riga('a3', { arrivato: '2025-12-02' });
  const senza = riga('SenzaFoto-CHIAVE-10-20261202');
  const vecchia = riga('');
  const nonLetta = riga('c1', { fornitore: 'Gamma' });
  const carichi = [uno, due, altroFornitore, altroGiorno, senza, vecchia, nonLetta];
  const bolle = [
    { id: 4, idClient: 'a3', scattata: '2025-12-02' }, { id: 3, idClient: 'b1', scattata: '2026-12-02' },
    { id: 2, idClient: 'a2', scattata: '2026-12-02T10:01:00Z' }, { id: 1, idClient: 'a1', scattata: '2026-12-02T10:00:00Z' },
  ];
  const di = fotoDelleBolle({ carichi, bolle });
  const esito = c => { const r = di(c); return [r.foto.map(b => b.id), r.mancanti]; };
  assert.deepEqual(esito(uno), [[1, 2], 0], 'la seconda foto ha solo una prestazione, ma si apre');
  assert.deepEqual(esito(due), [[1, 2], 0]);
  assert.deepEqual(esito(altroFornitore), [[3], 0]);
  assert.deepEqual(esito(altroGiorno), [[4], 0]);
  assert.deepEqual(esito(senza), [[], 0]);
  assert.deepEqual(esito(vecchia), [[], 0], 'senza chiave non si cerca per numero');
  assert.deepEqual(esito(nonLetta), [[], 1]);
  assert.deepEqual(fotoDelleBolle({ carichi, bolle: bolle.slice(0, 3) })(uno).mancanti, 1, 'una delle due foto non letta si dice');
});
