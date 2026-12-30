// L'archivio dei SAL sul database (src/archivio-sal.js) e il suo interruttore. DATI INVENTATI.
// Le prove di sal.test.js e correzioni-sal.test.js girano sul database nei due file
// `…-database.test.js`; qui ci sono l'interruttore, il confronto riga per riga fra i due
// archivi e i casi che le liste non hanno.
//
// PREVISIONE, scritta prima di girarlo:
//   - SAL_ARCHIVIO assente o vuota = lista; «fermo» legge dalle liste e non scrive (503
//     archivio_fermo); un valore sconosciuto 503 archivio_non_valido senza chiamare nessuno;
//   - due decisioni, bozze o invii insieme: una riga, e `gia` solo a chi non l'ha scritta;
//   - colonne lette e parametri scritti: tutti nell'estratto dello script SQL (6 tabelle, colonne
//     24, 31, 22, 27, 16, 17; 2 procedure con 11 e 9 parametri); tipi dell'elenco chiuso;
//   - le 17 letture danno le stesse righe sui due archivi (vuoto della lista = nullo);
//   - richiesta valida: una «Fatta» caricata dopo (ID più alto, Richiesta più vecchia) NON copre
//     la «Nuova»; con le liste, dove vale l'ID, la coprirebbe;
//   - un giro ha Esito e Pagamento nulli; una validazione ha GiratoIl nullo;
//   - due tocchi insieme: stessa validazione, 1 riga e 200 a tutti e due; due bozze, 1 richiesta;
//   - `verifica` con scrivi: 409 e nessuna procedura; la procedura rifiuta uno stato non «Nuova»;
//   - RichiestaDa vuota e IdPersona «amministratore-di-prova»; GiratoA e RichiestaDa mai lette;
//   - database fermo: 503 dato_non_disponibile; permesso 502; nessuna chiamata alle liste;
//   - commessa SNZ2.1 con chiave «…|SNZ»: scheda, giro, 3 validazioni, bozza, tutto sulla chiave;
//   - 4 conteggi in elenco: una sola lettura delle righe;
//   - ore al secondo, troncate: a pari secondo vince il Title più alto (validazioni) o l'ID (richieste).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaAccesso } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaListeSal } from '../src/liste-sal.js';
import { creaSal } from '../src/sal.js';
import { TIPI_AMMESSI } from '../src/dati-sql.js';
import {
  archivioSalDa, creaArchivioSal, creaDatabaseSal, idRichiestaDi, richiestaPiuRecente, IMPOSTAZIONE_ARCHIVIO, TABELLE, CHIAVI_PER_LETTURA,
} from '../src/archivio-sal.js';
import { creaListeSalFinte, CHIAVE_A, CHIAVE_B, CHIAVE_SOSPESO, CHIAVE_EMESSO } from './liste-sal-finte.js';
import { creaDatabaseRigheSalFinto, ESTRATTO } from './database-righe-sal-finto.js';
import { creaDatabaseCorrezioni } from '../src/correzioni-sal.js';
import { creaDatabaseSalFinto } from './database-sal-finto.js';

const TOKEN = 'LLI-SEGN-collaudo-archivio';
let orologio = Date.UTC(2026, 11, 10, 9, 0, 0);
const ora = () => orologio;
const uuid = () => crypto.randomUUID();
const ERR = (number, code = 'EREQUEST') => Object.assign(new Error('dettaglio tecnico'), { number, code });

// I due archivi sugli stessi dati finti.
function archivi({ decisioniImporto = false, finte = creaListeSalFinte() } = {}) {
  Object.assign(finte.stato, { decisione: true, invio: true, pagamento: true });
  const lista = creaListeSal({
    sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, leggiBinario: finte.leggiFile, ora, decisioniImporto,
  });
  const db = creaDatabaseRigheSalFinto({ finte, adesso: () => new Date(orologio) });
  return { finte, lista, db, database: creaDatabaseSal({ interroga: db.interroga, posta: lista, decisioniImporto, ora }) };
}

function nuovoDispositivo() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { privateKey, spki, impronta: improntaDi(spki) };
}
function richiesta(dev, azione, parametri = {}) {
  const d = { token: TOKEN, azione, impronta: dev.impronta, istante: orologio, nonce: crypto.randomBytes(16).toString('base64url'), parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  if (azione === 'chiedi') d.chiavePubblica = dev.spki;
  return d;
}
async function ambiente(opz = {}) {
  const a = archivi(opz);
  const F = nuovoDispositivo();
  const dispositivi = creaTelefoniInMemoria();
  await dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora,
    personeIniziali: [
      { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] },
      { nome: 'Validatore Uno', ufficio: '', tipo: 'persona', moduli: ['sal'], ruoli: [] },
    ],
  });
  const accesso = creaAccesso({ identita, token: TOKEN, ora });
  const conArchivio = (liste, registro = [], correzioni = null) => {
    const sal = creaSal({ identita, liste, token: TOKEN, ora, correzioni });
    return (dev, azione, parametri) => sal.gestisci(richiesta(dev, azione, parametri), { registra: (passo, e) => registro.push(`${passo}: ${e && e.message}`), accesso: () => {} });
  };
  const registra = async (id, persona) => {
    const dev = nuovoDispositivo();
    const c = await accesso.gestisci(richiesta(dev, 'chiedi', { nome: `Telefono ${id}`, tipo: 'telefono', idDispositivo: `disp-${id}-0001` }));
    const r = await accesso.gestisci(richiesta(F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona }));
    assert.equal(r.corpo.esito, 'ok', JSON.stringify(r.corpo));
    return dev;
  };
  const A = await registra('A', 'amministratore-di-prova');
  const V1 = await registra('V1', 'validatore-uno');
  const registro = [];
  const conInterruttore = (archivio, correzioni) => conArchivio(creaArchivioSal({ archivio, lista: a.lista, database: () => a.database }), registro, correzioni);
  return { ...a, A, V1, registro, conInterruttore, chiedi: conArchivio(a.database), chiediLista: conArchivio(a.lista) };
}
const eseguite = (db, nome) => db.stato.richieste.filter(x => x.testo.includes(`EXEC sal.${nome} `));
const nudo = v => (v && typeof v === 'object' && 'tipo' in v ? v.valore : v);

test('interruttore: assente = lista, tre valori ammessi, gli altri sconosciuti', () => {
  assert.equal(IMPOSTAZIONE_ARCHIVIO, 'SAL_ARCHIVIO');
  const lista = { io: 'lista' };
  let creati = 0;
  const database = () => { creati += 1; return { io: 'database' }; };
  for (const v of [undefined, null, '', ' ', 'lista', ' Lista ']) {
    assert.equal(archivioSalDa(v), 'lista', String(v));
    assert.equal(creaArchivioSal({ archivio: v, lista, database }), lista, String(v));
  }
  for (const v of ['fermo', ' Fermo ']) assert.equal(archivioSalDa(v), 'fermo');
  for (const v of ['databse', 'liste', 'sql', 'true', '1', 'constructor']) assert.equal(archivioSalDa(v), 'sconosciuto', v);
  assert.equal(creati, 0);
  for (const v of ['database', ' Database ']) assert.equal(creaArchivioSal({ archivio: v, lista, database }).io, 'database');
  assert.equal(creati, 2);
});

test('col fermo le correzioni si salvano ma «Approva» no; col valore sconosciuto niente', async () => {
  const env = await ambiente();
  for (const n of [1, 2, 3]) assert.equal((await env.chiediLista(env.A, 'valida', { chiave: `${CHIAVE_B}|${n}`, esito: 'Va bene', idEvento: uuid() })).stato, 200);
  const prova = async archivio => {
    const db = creaDatabaseSalFinto({ adesso: () => new Date(orologio) });
    const chiedi = env.conInterruttore(archivio, creaDatabaseCorrezioni({ interroga: db.interroga, ora }));
    const b = await chiedi(env.A, 'bozza', { chiave: CHIAVE_B });
    const c = await chiedi(env.A, 'correggi', { chiave: `${CHIAVE_A}|3`, tipo: 'quantita', valori: { quantita: 25 }, idEvento: uuid() });
    return [b.stato, b.corpo.esito, c.stato, c.corpo.esito, db.dati.map(x => x.Tipo).join()];
  };
  // Un segnale `bozza` farebbe partire il generatore senza le validazioni del dopo cambio.
  assert.deepEqual(await prova('fermo'), [503, 'archivio_fermo', 200, 'ok', 'quantita']);
  assert.deepEqual(await prova('lista'), [409, 'bozza_da_script', 200, 'ok', 'bozza,quantita']);
  assert.deepEqual(await prova('database'), [409, 'bozza_da_script', 200, 'ok', 'bozza,quantita']);
  assert.deepEqual(await prova('databse'), [503, 'archivio_non_valido', 503, 'archivio_non_valido', '']);
  // Una richiesta già aperta c'è davvero: risponde «già» anche ad archivio fermo.
  env.finte.dati.RichiesteGiroSalProva.push({ ID: 50, Title: CHIAVE_B, Tipo: 'PreparaBozza', Stato: 'Nuova', Richiesta: '2026-12-10T08:30:00Z' });
  const aperta = await env.conInterruttore('fermo')(env.A, 'bozza', { chiave: CHIAVE_B });
  assert.deepEqual([aperta.stato, aperta.corpo.gia], [200, true]);
});

const azioniScritte = [
  ['gira', { chiave: CHIAVE_A, persona: 'validatore-uno' }], ['valida', { chiave: `${CHIAVE_B}|1`, esito: 'Va bene' }],
  ['valida-verdi', { chiave: CHIAVE_B, eventi: [{ chiaveRiga: `${CHIAVE_B}|2`, idEvento: uuid() }] }],
  ['decidi', { chiave: CHIAVE_SOSPESO, scelta: 2 }], ['invia', { id: '202610151200SalProvaAlfa1' }], ['invia', { id: '202610151200SalProvaAlfa1', controlla: true }],
];
const salNuovo = finte => Object.assign(finte.dati.SalEmessiSalProva.find(x => x.Title === '202610151200SalProvaAlfa1'), { DataSal: '2026-11-22T12:00:00Z', EmessoIl: '2026-11-22T15:00:00Z' });

test('valore sconosciuto: 503 ovunque, detto nel registro, nessuna chiamata', async () => {
  const env = await ambiente();
  salNuovo(env.finte);
  const chiedi = env.conInterruttore('databse');
  env.finte.stato.richieste.length = 0;
  for (const [azione, p] of [['elenco'], ['conta'], ['scheda', { chiave: CHIAVE_A }], ['sospese'], ['emessi'], ['bozza', { chiave: CHIAVE_B }], ...azioniScritte]) {
    env.registro.length = 0;
    const r = await chiedi(env.A, azione, { ...p, idEvento: uuid() });
    assert.deepEqual([r.stato, r.corpo.esito], [503, 'archivio_non_valido'], azione);
    assert.ok(env.registro.length >= 1 && env.registro.every(x => /SAL_ARCHIVIO.*databse/.test(x)), azione);
  }
  const perChiLavora = await chiedi(env.V1, 'elenco');
  assert.deepEqual([perChiLavora.stato, perChiLavora.corpo.esito], [503, 'archivio_non_valido']);
  assert.deepEqual([env.finte.stato.richieste, env.db.stato.richieste], [[], []]);
});

test('fermo: si legge dalle liste e non si scrive niente', async () => {
  const env = await ambiente();
  salNuovo(env.finte);
  const chiedi = env.conInterruttore('fermo');
  for (const [azione, p] of [['elenco'], ['scheda', { chiave: CHIAVE_A }], ['sospese'], ['emessi']]) assert.deepEqual(await chiedi(env.A, azione, p), await env.chiediLista(env.A, azione, p), azione);
  for (const [azione, p] of azioniScritte) {
    const r = await chiedi(env.A, azione, { ...p, idEvento: uuid() });
    assert.deepEqual([r.stato, r.corpo.esito], [503, 'archivio_fermo'], `${azione} ${JSON.stringify(p)}`);
  }
  // La bozza di un conteggio pronto (validato prima del fermo).
  for (const n of [1, 2, 3]) assert.equal((await env.chiediLista(env.A, 'valida', { chiave: `${CHIAVE_B}|${n}`, esito: 'Va bene', idEvento: uuid() })).stato, 200);
  const scritte = () => env.finte.stato.richieste.filter(x => x.startsWith('POST')).length;
  assert.equal(scritte(), 3);
  const b = await chiedi(env.A, 'bozza', { chiave: CHIAVE_B });
  assert.deepEqual([b.stato, b.corpo.esito], [503, 'archivio_fermo']);
  assert.equal(scritte(), 3);
  assert.equal(env.db.stato.richieste.length, 0);
  // La verifica legge; le due scritture dicono perché no.
  const v = await chiedi(env.A, 'verifica', { scrivi: true });
  assert.deepEqual([v.corpo.verifiche.conteggi.ok, v.corpo.verifiche.scrittura_validazioni.caso, v.corpo.verifiche.scrittura_richieste.caso], [true, 'archivio_fermo', 'archivio_fermo']);
});

test('i due archivi hanno la stessa interfaccia', () => {
  const { lista, database } = archivi();
  assert.deepEqual(Object.keys(lista).filter(k => !(k in database)), []);
  // In più, il database dice qual è la richiesta più recente.
  assert.deepEqual(Object.keys(database).filter(k => !(k in lista)), ['richiestaPiuRecente']);
});

test('estratto dello script SQL: colonne, procedure e tipi', async () => {
  assert.deepEqual(Object.fromEntries(Object.entries(ESTRATTO.tabelle).map(([k, v]) => [k, v.length])),
    { Conteggi: 24, RigheConteggi: 31, RigheSospese: 22, Emessi: 27, Validazioni: 16, Richieste: 17 });
  assert.deepEqual(Object.values(TABELLE).map(t => t.nome).sort(), Object.keys(ESTRATTO.tabelle).sort());
  for (const t of Object.values(TABELLE)) assert.ok(ESTRATTO.tabelle[t.nome].some(c => c.nome === t.titolo), t.nome);
  const { database, db } = archivi({ decisioniImporto: true });
  await database.scriviValidazione({ Title: uuid(), ChiaveRiga: `${CHIAVE_A}|1`, IdPersona: 'p', Persona: 'P', Esito: 'Va bene', Pagamento: 'Dichiarato', Quando: '2026-12-10T09:00:00.123Z' });
  await database.scriviRichiesta({ Title: CHIAVE_SOSPESO, Tipo: 'DecisioneSospeso', Scelta: 2, TestoScelta: 'due', Nota: '', Stato: 'Nuova' }, { idPersona: 'p', persona: 'P' });
  assert.deepEqual([eseguite(db, 'ScriviValidazione').length, eseguite(db, 'ScriviRichiesta').length], [1, 1]);
  assert.equal(ESTRATTO.procedure.ScriviValidazione.parametri.length, 11);
  assert.equal(ESTRATTO.procedure.ScriviRichiesta.parametri.length, 9);
  for (const { testo, parametri } of db.stato.richieste) {
    for (const v of Object.values(parametri)) if (v && typeof v === 'object') assert.ok(TIPI_AMMESSI.includes(v.tipo), `${testo} ${v.tipo}`);
    assert.doesNotMatch(testo, /\b(INSERT|UPDATE|DELETE|MERGE)\b/);
    // Nessun valore dentro il testo: solo parametri.
    assert.doesNotMatch(testo, /'/);
  }
});

test('letture: le stesse righe sui due archivi', async () => {
  const { lista, database, finte } = archivi({ decisioniImporto: true });
  finte.stato.fornitore = true;
  finte.dati.SalEmessiSalProva[0].PartitaIvaFornitore = 'ZZPROVA005';
  finte.dati.ValidazioniSalProva.push(
    { ID: 900, Title: uuid(), ChiaveRiga: CHIAVE_A, IdPersona: 'validatore-uno', Persona: 'Validatore Uno', Nota: 'n', Quando: '2026-12-10T08:00:00Z', GiratoDa: 'X', GiratoIl: '2026-12-10T08:00:00Z' },
    { ID: 901, Title: 'evento-901', ChiaveRiga: `${CHIAVE_A}|1`, IdPersona: 'validatore-uno', Persona: 'Validatore Uno', Esito: 'Va bene', Pagamento: 'Riferimento', Quando: '2026-12-10T08:01:00Z' },
  );
  finte.dati.RichiesteGiroSalProva.push(
    { ID: 910, Title: CHIAVE_A, Tipo: 'PreparaBozza', Stato: 'Fatta', Esito: 'ok', Richiesta: '2026-12-10T08:02:00Z' },
    { ID: 911, Title: '202611201200SalProvaAlfa2', Tipo: 'InviaSal', Stato: 'Nuova', Richiesta: '2026-12-10T08:03:00Z' },
  );
  const pulite = x => JSON.parse(JSON.stringify(x, (k, v) => (v === '' || v === undefined ? null : v)));
  const letture = {
    conteggiRecenti: [], conteggi: [[CHIAVE_A, CHIAVE_B, 'non-c-e']], righeDi: [CHIAVE_A], validazioniDi: ['validatore-uno'], validazioniPer: [[CHIAVE_A, `${CHIAVE_A}|1`]],
    validazioniUltime: [], validazionePerEvento: ['evento-901'], richiesteDi: [CHIAVE_A], richiesteUltime: [], richiesteInvio: [], righeSospese: [{ chiuse: true }],
    contaSospeseAperte: [], sospesePer: [[CHIAVE_A, CHIAVE_B]], salEmessi: [], emessiPer: [[CHIAVE_EMESSO]], emessoDi: ['202611201200SalProvaAlfa2'], inviiRiusciti: [],
  };
  assert.equal(Object.keys(letture).length, 17);
  for (const [nome, argomenti] of Object.entries(letture)) {
    const l = pulite(await lista[nome](...argomenti));
    const d = pulite(await database[nome](...argomenti));
    assert.ok(l && (!l.righe || l.righe.length > 0), `${nome}: il confronto non è a vuoto`);
    assert.deepEqual(d, l, nome);
  }
  assert.deepEqual(pulite(await database.righeSospese()), pulite(await lista.righeSospese()));
  assert.deepEqual([await database.validazionePerEvento('manca'), await database.emessoDi('manca')], [null, null]);
  assert.deepEqual([await database.decisioneAttiva(), await database.invioAttivo()], [true, true]);
});

test('le risposte all\'app sono le stesse sui due archivi', async () => {
  const env = await ambiente();
  const g = await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', nota: 'guarda', idEvento: uuid() });
  assert.equal(g.stato, 200, JSON.stringify(g.corpo));
  assert.equal((await env.chiedi(env.V1, 'valida', { chiave: `${CHIAVE_A}|3`, esito: 'Non va bene', nota: 'no', idEvento: uuid() })).stato, 200);
  for (const [dev, azione, p] of [
    [env.A, 'elenco'], [env.V1, 'elenco'], [env.A, 'conta'], [env.A, 'scheda', { chiave: CHIAVE_A }], [env.V1, 'scheda', { chiave: CHIAVE_A }],
    [env.A, 'scheda', { chiave: CHIAVE_B }], [env.A, 'scheda', { chiave: CHIAVE_SOSPESO }], [env.A, 'scheda', { chiave: CHIAVE_EMESSO }],
    [env.A, 'sospese'], [env.A, 'sospese', { chiuse: true }], [env.A, 'emessi'], [env.V1, 'emessi'],
  ]) {
    const l = await env.chiediLista(dev, azione, p);
    const d = await env.chiedi(dev, azione, p);
    assert.equal(l.stato, 200, `${azione} ${JSON.stringify(l.corpo)}`);
    if ('modalita' in l.corpo) { assert.equal(d.corpo.modalita, 'database'); d.corpo.modalita = l.corpo.modalita; }
    assert.deepEqual(d, l, `${azione} ${JSON.stringify(p || {})}`);
  }
});

test('la richiesta valida è l\'ultima per Richiesta e poi ID, non per il solo ID', async () => {
  const env = await ambiente();
  env.finte.dati.RichiesteGiroSalProva.push(
    { ID: 50, Title: CHIAVE_A, Tipo: 'PreparaBozza', Stato: 'Nuova', Richiesta: '2026-12-10T08:30:00Z' },
    // Caricata dopo, chiesta prima: l'ID è più alto.
    { ID: 60, Title: CHIAVE_A, Tipo: 'PreparaBozza', Stato: 'Fatta', Richiesta: '2026-12-01T08:00:00Z' },
  );
  const stati = async chiedi => [
    (await chiedi(env.A, 'scheda', { chiave: CHIAVE_A })).corpo.bozza.richiesta.stato,
    (await chiedi(env.A, 'elenco')).corpo.conteggi.find(x => x.chiave === CHIAVE_A).richiesta.stato,
  ];
  assert.deepEqual(await stati(env.chiedi), ['Nuova', 'Nuova']);
  // Con le liste resta com'è oggi: l'ID più alto.
  assert.deepEqual(await stati(env.chiediLista), ['Fatta', 'Fatta']);
  // Una seconda bozza trova quella aperta.
  await env.database.scriviRichiesta({ Title: CHIAVE_A, Tipo: 'PreparaBozza', Stato: 'Nuova' });
  assert.equal(eseguite(env.db, 'ScriviRichiesta').length, 0);
  // A parità di ora vale l'ID; una richiesta senza ora è la più vecchia.
  const r = [{ ID: 1, Richiesta: 'x' }, { ID: 2, Richiesta: '2026-12-10T08:00:00Z' }, { ID: 3, Richiesta: '2026-12-10T08:00:00Z' }];
  assert.deepEqual(r.sort(richiestaPiuRecente).map(x => x.ID), [3, 2, 1]);
});

test('le richieste d\'invio seguono lo stesso ordine nei SAL emessi', async () => {
  const env = await ambiente();
  const id = '202611201200SalProvaAlfa2';
  env.finte.dati.RichiesteGiroSalProva.push(
    { ID: 70, Title: id, Tipo: 'InviaSal', Stato: 'Presa', Richiesta: '2026-12-10T08:30:00Z' },
    { ID: 80, Title: id, Tipo: 'InviaSal', Stato: 'Errore', Richiesta: '2026-12-02T08:00:00Z' },
  );
  const stato = async chiedi => (await chiedi(env.A, 'emessi')).corpo.sal.find(x => x.id === id).invio.richiesta.stato;
  assert.equal(await stato(env.chiedi), 'Presa');
  assert.equal(await stato(env.chiediLista), 'Errore');
});

test('i vuoti si mandano nulli: Esito, Pagamento, GiratoIl', async () => {
  const env = await ambiente({ decisioniImporto: true });
  assert.equal((await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', idEvento: uuid() })).stato, 200);
  // Una validazione di chi supervisiona, su un conteggio non girato: nessun dato di giro.
  assert.equal((await env.chiedi(env.A, 'valida', { chiave: `${CHIAVE_B}|1`, esito: 'Da rivedere', idEvento: uuid() })).stato, 200);
  const [giro, val] = eseguite(env.db, 'ScriviValidazione').map(x => x.parametri);
  assert.deepEqual([giro.Esito, giro.Pagamento, giro.Nota], [null, null, null]);
  assert.ok(nudo(giro.GiratoIl) instanceof Date);
  assert.deepEqual([val.Esito, val.Pagamento, nudo(val.GiratoIl), val.GiratoDa], ['Da rivedere', null, null, null]);
  await env.database.scriviValidazione({ Title: uuid(), ChiaveRiga: `${CHIAVE_A}|2`, IdPersona: 'p', Persona: 'P', Esito: '', Pagamento: '', GiratoIl: '', Quando: '2026-12-10T09:00:00Z' });
  const ultima = eseguite(env.db, 'ScriviValidazione').at(-1).parametri;
  assert.deepEqual([ultima.Esito, ultima.Pagamento, nudo(ultima.GiratoIl)], [null, null, null]);
});

test('due tocchi nello stesso istante: una validazione sola, nessun errore', async () => {
  const env = await ambiente();
  const p = { chiave: `${CHIAVE_B}|1`, esito: 'Va bene', idEvento: uuid() };
  // L'altro tocco scrive fra il controllo della procedura e la sua scrittura: errore 2627.
  let altro;
  env.db.stato.nelMezzo = async () => { altro = await env.chiedi(env.A, 'valida', p); };
  const uno = await env.chiedi(env.A, 'valida', p);
  assert.deepEqual([uno.stato, uno.corpo.esito, altro.stato, altro.corpo.esito], [200, 'ok', 200, 'ok']);
  assert.equal(env.finte.dati.ValidazioniSalProva.length, 1);
  assert.equal(env.db.stato.richieste.filter(x => x.testo.startsWith('SELECT TOP 1 ') && x.testo.includes('WHERE IdEvento = @IdEvento')).length, 1);
  assert.equal((await env.chiedi(env.A, 'valida', p)).corpo.gia, true);
  // Lo stesso identificativo per un'altra riga, nello stesso istante: non è «già fatto».
  const id = uuid();
  const riga = n => ({ Title: id, ChiaveRiga: `${CHIAVE_B}|${n}`, IdPersona: 'p', Persona: 'P', Esito: 'Va bene', Quando: '2026-12-10T09:00:00Z' });
  await env.database.scriviValidazione(riga(2));
  await assert.rejects(env.database.scriviValidazione(riga(3)), e => e.casoDatabase === 'scrittura_rifiutata');
});

test('due bozze nello stesso istante: una richiesta sola, e dopo una chiusa se ne fa una nuova', async () => {
  const env = await ambiente();
  for (const n of [1, 2, 3]) assert.equal((await env.chiedi(env.A, 'valida', { chiave: `${CHIAVE_B}|${n}`, esito: 'Va bene', idEvento: uuid() })).stato, 200);
  const due = await Promise.all([env.chiedi(env.A, 'bozza', { chiave: CHIAVE_B }), env.chiedi(env.A, 'bozza', { chiave: CHIAVE_B })]);
  assert.deepEqual(due.map(x => [x.stato, x.corpo.richiesta.stato]), [[200, 'Nuova'], [200, 'Nuova']]);
  assert.equal(due.filter(x => x.corpo.gia === true).length, 1);
  const righe = env.finte.dati.RichiesteGiroSalProva;
  assert.equal(righe.length, 1);
  assert.equal(due[0].corpo.richiesta.id, due[1].corpo.richiesta.id);
  assert.match(righe[0].IdRichiesta, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  righe[0].Stato = 'Errore';
  orologio += 60000;
  const c = { Title: CHIAVE_B, Tipo: 'PreparaBozza', Stato: 'Nuova' };
  const dopo = await env.database.scriviRichiesta(c);
  assert.deepEqual([dopo.Stato, 'gia' in dopo], ['Nuova', false]);
  assert.equal(righe.length, 2);
  // Tabella ricaricata con una riga in meno: l'identificativo è di una richiesta già chiusa.
  righe.length = 0;
  righe.push({ ID: 5, Title: CHIAVE_A, IdRichiesta: idRichiestaDi(CHIAVE_B, 'PreparaBozza', 0), Tipo: 'PreparaBozza', Stato: 'Fatta', Richiesta: '2026-12-01T08:00:00Z' });
  const nuova = await env.database.scriviRichiesta(c);
  assert.deepEqual([nuova.Title, nuova.Stato, righe.length], [CHIAVE_B, 'Nuova', 2]);
});

test('due decisioni o due invii insieme: una riga sola, e a chi non l\'ha scritta si dice «già»', async () => {
  const decidi = (scelta, nota) => env => env.chiedi(env.A, 'decidi', { chiave: CHIAVE_SOSPESO, scelta, nota });
  const invia = nota => env => env.chiedi(env.A, 'invia', { id: '202610151200SalProvaAlfa1', nota });
  for (const [nome, uno, due] of [
    ['scelte diverse', decidi(1, 'a'), decidi(2, 'b')], ['stessa scelta e stessa nota', decidi(1, 'a'), decidi(1, 'a')],
    ['invii con note diverse', invia('a'), invia('b')], ['invii uguali', invia(''), invia('')],
  ]) {
    for (const nelMezzo of [false, true]) {
      const env = await ambiente();
      salNuovo(env.finte);
      let risposte;
      if (nelMezzo) {
        // Il secondo scrive fra il controllo della procedura e la sua scrittura: errore 2627.
        let altro;
        env.db.stato.nelMezzo = async () => { altro = await due(env); };
        risposte = [await uno(env), altro];
      } else risposte = await Promise.all([uno(env), due(env)]);
      const righe = env.finte.dati.RichiesteGiroSalProva;
      assert.equal(righe.length, 1, nome);
      assert.deepEqual(risposte.map(x => [x.stato, x.corpo.esito, x.corpo.richiesta.id]), [[200, 'ok', righe[0].ID], [200, 'ok', righe[0].ID]], nome);
      assert.deepEqual(risposte.map(x => x.corpo.gia === true), nelMezzo ? [true, false] : [false, true], `${nome} ${nelMezzo}`);
    }
  }
});

test('la prova di verifica non fa nascere una richiesta «Nuova»', async () => {
  const env = await ambiente();
  const v = await env.chiedi(env.A, 'verifica', { scrivi: true });
  assert.deepEqual([v.stato, v.corpo.esito], [409, 'solo_gemelle']);
  await assert.rejects(env.database.scriviRichiesta({ Title: 'verifica-app', Tipo: 'PreparaBozza', Stato: 'Rifiutata' }), e => e.casoDatabase === 'scrittura_rifiutata');
  assert.equal(env.db.stato.richieste.filter(x => x.testo.includes('EXEC ')).length, 0);
  assert.equal(env.finte.dati.RichiesteGiroSalProva.length, 0);
});

test('chi chiede: l\'identificativo dell\'app; RichiestaDa resta vuota e GiratoA non si legge', async () => {
  const env = await ambiente();
  const r = await env.chiedi(env.A, 'decidi', { chiave: CHIAVE_SOSPESO, scelta: 2, nota: 'prova' });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  const [{ testo, parametri }] = eseguite(env.db, 'ScriviRichiesta');
  assert.deepEqual([parametri.IdPersona, parametri.Persona, nudo(parametri.Scelta)], ['amministratore-di-prova', 'Amministratore di prova', 2]);
  assert.doesNotMatch(testo, /RichiestaDa/);
  await env.chiedi(env.A, 'elenco');
  await env.chiedi(env.A, 'scheda', { chiave: CHIAVE_A });
  assert.ok(env.db.stato.richieste.every(x => !/\b(GiratoA|RichiestaDa|FornitoreRif)\b/.test(x.testo)));
  // Le liste non hanno dove metterlo: la riga scritta è quella di oggi.
  const l = await ambiente();
  await l.chiediLista(l.A, 'decidi', { chiave: CHIAVE_SOSPESO, scelta: 2, nota: 'prova' });
  const { ID, ...riga } = l.finte.dati.RichiesteGiroSalProva[0];
  assert.deepEqual(Object.keys(riga).sort(), ['Nota', 'Richiesta', 'Scelta', 'Stato', 'TestoScelta', 'Tipo', 'Title']);
});

test('database fermo o negato: lo si dice, senza ripiegare sulla lista', async () => {
  const env = await ambiente();
  const casi = [
    [Object.assign(new Error('dettaglio tecnico'), { code: 'ETIMEOUT' }), 503, 'dato_non_disponibile'],
    [Object.assign(new Error('dettaglio tecnico'), { code: 'ESOCKET' }), 503, 'dato_non_disponibile'],
    [Object.assign(new Error('dettaglio tecnico'), { configurazioneMancante: true }), 502, 'database_non_configurato'],
    [ERR(18456, 'ELOGIN'), 502, 'lettura_negata'],
    [ERR(208), 502, 'tabella_non_trovata'],
  ];
  for (const [errore, stato, caso] of casi) {
    env.db.stato.guasto = errore;
    env.finte.stato.richieste.length = 0;
    for (const [azione, p] of [['elenco'], ['scheda', { chiave: CHIAVE_A }], ['sospese'], ['emessi'], ['valida', { chiave: `${CHIAVE_A}|1`, esito: 'Va bene', idEvento: uuid() }], ['bozza', { chiave: CHIAVE_A }]]) {
      const r = await env.chiedi(env.A, azione, p);
      assert.deepEqual([r.stato, r.corpo.esito], [stato, caso], `${azione} ${caso}`);
      assert.doesNotMatch(JSON.stringify(r.corpo), /dettaglio tecnico/);
    }
    // Il finto segna qui ogni indirizzo di SharePoint chiamato.
    assert.deepEqual(env.finte.stato.richieste, [], 'nessuna chiamata alle liste');
  }
  // Ripartito il database, si riparte senza aspettare i dieci minuti.
  env.db.stato.guasto = null;
  assert.equal((await env.chiedi(env.A, 'elenco')).stato, 200);
});

test('scritture che falliscono: rete, permesso, procedura che manca, vincolo', async () => {
  const p = () => ({ chiave: `${CHIAVE_B}|1`, esito: 'Va bene', idEvento: uuid() });
  for (const [errore, stato, caso] of [
    [Object.assign(new Error('x'), { code: 'ETIMEOUT' }), 503, 'dato_non_disponibile'], [ERR(229), 502, 'scrittura_negata'],
    [ERR(2812), 502, 'tabella_non_trovata'], [ERR(547), 502, 'scrittura_rifiutata'], [ERR(2627), 502, 'scrittura_rifiutata'],
  ]) {
    const env = await ambiente();
    env.db.stato.guastoScrittura = errore;
    const r = await env.chiedi(env.A, 'valida', p());
    assert.deepEqual([r.stato, r.corpo.esito, r.corpo.lista], [stato, caso, 'validazioni'], `${errore.number || errore.code}`);
    assert.equal(env.finte.dati.ValidazioniSalProva.length, 0);
  }
  const senza = await ambiente();
  senza.db.stato.senzaTabella = 'Conteggi';
  const r = await senza.chiedi(senza.A, 'elenco');
  assert.deepEqual([r.stato, r.corpo.esito, r.corpo.lista], [502, 'tabella_non_trovata', 'conteggi']);
});

test('commessa SNZ2.1 con la chiave di prima («…|SNZ»): scheda, giro, validazioni e bozza', async () => {
  const env = await ambiente();
  const chiave = CHIAVE_B.replace(/\|MNG$/, '|SNZ');
  const cambia = v => (typeof v === 'string' ? v.replace(CHIAVE_B, chiave) : v);
  for (const lista of ['ConteggiSalProva', 'RigheConteggiSalProva', 'RigheSospeseSalProva']) {
    env.finte.dati[lista] = env.finte.dati[lista].map(r => {
      const n = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, cambia(v)]));
      return n.Commessa === 'MNG' ? { ...n, Commessa: 'SNZ2.1' } : n;
    });
  }
  const e = (await env.chiedi(env.A, 'elenco')).corpo.conteggi.find(x => x.chiave === chiave);
  assert.deepEqual([e.commessa, e.totale], ['SNZ2.1', 3]);
  assert.equal((await env.chiedi(env.A, 'gira', { chiave, persona: 'validatore-uno', idEvento: uuid() })).stato, 200);
  const s = await env.chiedi(env.V1, 'scheda', { chiave });
  assert.equal(s.stato, 200, JSON.stringify(s.corpo));
  assert.deepEqual([s.corpo.conteggio.chiave, s.corpo.conteggio.commessa, s.corpo.righe.length], [chiave, 'SNZ2.1', 3]);
  for (const n of [1, 2, 3]) assert.equal((await env.chiedi(env.V1, 'valida', { chiave: `${chiave}|${n}`, esito: 'Va bene', idEvento: uuid() })).stato, 200);
  assert.equal((await env.chiedi(env.A, 'bozza', { chiave })).stato, 200);
  assert.deepEqual(env.finte.dati.RichiesteGiroSalProva.map(x => x.Title), [chiave]);
  const dopo = await env.chiedi(env.A, 'scheda', { chiave });
  assert.deepEqual([dopo.corpo.righe.filter(x => x.validazione).length, dopo.corpo.bozza.richiesta.stato], [3, 'Nuova']);
});

test('le righe di tutti i conteggi dell\'elenco in una lettura sola', async () => {
  const env = await ambiente();
  await env.chiedi(env.A, 'elenco');
  const righe = env.db.stato.richieste.filter(x => x.testo.includes('sal.RigheConteggi'));
  assert.equal(righe.length, 1);
  assert.equal(env.db.stato.richieste.filter(x => x.testo.includes('INFORMATION_SCHEMA')).length, 1);
  // Oltre CHIAVI_PER_LETTURA chiavi si legge a gruppi, senza perdere righe.
  const chiavi = Array.from({ length: CHIAVI_PER_LETTURA + 10 }, (_, i) => `x${i}`).concat(CHIAVE_A);
  env.db.stato.richieste.length = 0;
  assert.equal((await env.database.conteggi(chiavi)).righe.length, 1);
  assert.deepEqual(env.db.stato.richieste.map(x => Object.keys(x.parametri).length), [CHIAVI_PER_LETTURA, 11]);
  // Una lettura che fallisce non ferma la successiva.
  env.db.stato.guasto = ERR(229);
  await assert.rejects(env.database.righeDi(CHIAVE_A));
  env.db.stato.guasto = null;
  assert.equal((await env.database.righeDi(CHIAVE_A)).righe.length, 6);
});

test('le chiavi si confrontano con le maiuscole, come nelle liste', async () => {
  const { database } = archivi();
  assert.equal((await database.conteggi([CHIAVE_A.toUpperCase()])).righe.length, 0);
  assert.equal((await database.righeDi(CHIAVE_A.toUpperCase())).righe.length, 0);
});

test('date e ore: il giorno resta quello, le ore escono al secondo, troncate', async () => {
  const { database, db } = archivi();
  const c = (await database.conteggi([CHIAVE_A])).righe[0];
  assert.deepEqual([c.PeriodoDa, c.PeriodoA, c.Arrivato], ['2026-11-01T12:00:00Z', '2026-11-30T12:00:00Z', '2026-12-09T18:48:00Z']);
  const v = await database.scriviValidazione({ Title: uuid(), ChiaveRiga: `${CHIAVE_A}|1`, IdPersona: 'p', Persona: 'P', Esito: 'Va bene', Quando: '2026-12-10T09:00:00.987Z' });
  assert.equal(v.Quando, '2026-12-10T09:00:00Z');
  // Nella tabella il millesimo si scrive.
  assert.equal(nudo(eseguite(db, 'ScriviValidazione')[0].parametri.Quando).toISOString(), '2026-12-10T09:00:00.987Z');
});

test('due validazioni nello stesso secondo: vince il Title più alto, come nel giro', async () => {
  const env = await ambiente();
  // Per i millesimi l'ultima sarebbe «aaa»; il giro legge le ore al secondo e paga secondo «zzz».
  const riga = { ChiaveRiga: `${CHIAVE_B}|1`, IdPersona: 'p', Persona: 'P' };
  await env.database.scriviValidazione({ ...riga, Title: 'zzz', Esito: 'Va bene', Quando: '2026-12-10T09:00:00.100Z' });
  await env.database.scriviValidazione({ ...riga, Title: 'aaa', Esito: 'Non va bene', Nota: 'no', Quando: '2026-12-10T09:00:00.900Z' });
  const s = await env.chiedi(env.A, 'scheda', { chiave: CHIAVE_B });
  assert.equal(s.corpo.righe.find(x => x.chiave === riga.ChiaveRiga).validazione.esito, 'Va bene');
});

test('due richieste nello stesso secondo: vale l\'ID più alto, in lettura e in scrittura', async () => {
  const env = await ambiente();
  env.finte.dati.RichiesteGiroSalProva.push(
    { ID: 50, Title: CHIAVE_A, Tipo: 'PreparaBozza', Stato: 'Fatta', Richiesta: '2026-12-10T08:30:00.900Z' },
    { ID: 60, Title: CHIAVE_A, Tipo: 'PreparaBozza', Stato: 'Nuova', Richiesta: '2026-12-10T08:30:00.100Z' },
  );
  assert.deepEqual((await env.database.richiesteDi(CHIAVE_A)).righe.map(x => x.ID), [60, 50]);
  assert.equal((await env.chiedi(env.A, 'scheda', { chiave: CHIAVE_A })).corpo.bozza.richiesta.stato, 'Nuova');
  // La scrittura vede la stessa richiesta aperta, e non ne fa un'altra.
  assert.equal((await env.database.scriviRichiesta({ Title: CHIAVE_A, Tipo: 'PreparaBozza', Stato: 'Nuova' })).ID, 60);
  assert.equal(eseguite(env.db, 'ScriviRichiesta').length, 0);
});

// PREVISIONE dalla lettura di sal.js: da cinque a sei per riga (Responsabile, 29/12/2026).
test('quante connessioni apre una «valida» riuscita, a colonne già lette', async t => {
  const env = await ambiente();
  await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', idEvento: uuid() });
  await env.chiedi(env.A, 'elenco');
  const conta = async (dev, azione, p) => {
    env.db.stato.richieste.length = 0;
    const r = await env.chiedi(dev, azione, p);
    assert.equal(r.stato, 200, JSON.stringify(r.corpo));
    assert.ok(env.db.stato.richieste.every(x => !x.testo.includes('INFORMATION_SCHEMA')));
    return env.db.stato.richieste.map(x => x.testo.replace(/^SELECT .*? FROM (\(SELECT .* FROM )?(sal\.\w+).*$/, 'legge $2').replace(/^(EXEC sal\.\w+).*$/, '$1'));
  };
  const valida = n => ({ chiave: `${CHIAVE_A}|${n}`, esito: 'Va bene', idEvento: uuid() });
  const verdi = ns => ({ chiave: CHIAVE_A, eventi: ns.map(n => ({ chiaveRiga: `${CHIAVE_A}|${n}`, idEvento: uuid() })) });
  const esiti = {
    supervisiona: await conta(env.A, 'valida', valida(3)), girato: await conta(env.V1, 'valida', valida(5)),
    unaVerde: await conta(env.V1, 'valida-verdi', verdi([1])), treVerdi: await conta(env.V1, 'valida-verdi', verdi([2, 4, 6])),
  };
  for (const [k, v] of Object.entries(esiti)) t.diagnostic(`${k}: ${v.length} = ${v.join(', ')}`);
  // Misurato il 29/12/2026. «Va bene per tutte le verdi»: quattro letture, più una scrittura per riga.
  assert.deepEqual(Object.values(esiti).map(v => v.length), [6, 6, 5, 7]);
});
