// Stato, esiti per riga e validazioni delle fatture dal database, dietro l'interruttore
// FATTURE_ARCHIVIO (src/archivio-fatture.js). Dati inventati: le liste finte di sempre e un
// database finto con le STESSE righe (database-fatture-finto.js), confrontati risposta per
// risposta. I tre collaudi di prima (stato-fatture, validazione, fornitore) girano sul database
// con fatture-dal-database.test.js.
//
// PREVISIONE, scritta prima del codice. Righe della lista finta: 6.000, date su 700 giorni.
//   A. Interruttore
//     A1 assente, vuoto, `lista`, ` LISTA ` → le stesse tre liste, lo stesso oggetto; 0 domande al
//        database (nemmeno si crea);
//     A2 `database` → 0 richieste alle tre liste;
//     A3 `fermo` → si legge dalle liste; `gira` e `valida` 502 `errore_validazioni`, 0 scritture,
//        e nel registro la frase con «fermo»;
//     A4 `databse`, `si` → ogni lettura e scrittura fallisce, 0 richieste a liste e database;
//        `cerca` 502 `lista_non_trovata`.
//     A5 i nomi sono quelli su cui l'app ha il permesso: scritti qui per esteso, perché il database
//        finto li prende dal codice.
//   B. Ricerca uguale nei due archivi, tutte le pagine
//     B1 MNG 2.400 righe in 48 pagine; «Scaduta» (due valori); MNG+«Scaduta»; «Da pagare»+MAR;
//        un pezzo di nome: stesse righe, stesse date nello stesso ordine, ogni pagina di 50 salvo
//        l'ultima, nessuna riga due volte;
//     B2 180 fatture con la STESSA data → 4 pagine (50, 50, 50, 30), 180 chiavi diverse;
//     B3 fra una pagina e l'altra entra una fattura più recente e ne esce una già vista → nessun
//        doppione e nessun salto fra quelle rimaste;
//     B4 `fornitore_nessuno`, `fornitore_troppi` (stesso `quanti`), `fornitore_corto`: identici.
//     B5 nomi dei fornitori: una lettura a 0, 1 e 30 minuti, la seconda a 31.
//   C. «Altre» col segno di pagina dell'altro archivio → 400 `payload_incompleto`, campo `continua`,
//      0 domande; nei due versi; un segno del database alterato → lo stesso.
//   D. `perChiavi` (1, 20, 45 chiavi, una che non c'è, una ripetuta) e `precedenti` (20 al massimo,
//      stesso fornitore, fino al giorno, senza di lei) uguali nei due archivi. Corretta dopo il primo
//      giro: a parità di data la lista non promette un ordine, il database usa la chiave; nel giorno
//      in cui cade il taglio delle 20 le righe scelte possono quindi essere altre.
//   D2. Numero della fattura (30/12, con `IdFattura` delle Fatture): c'è in ogni riga dei due archivi, diverso
//      fra i due e senza doppioni; `perId` rende la stessa fattura di `perChiavi`; un numero che non c'è, quello della
//      lista e uno oltre l'`int` (9999999999) → null; una forma non valida e il fuori misura → null con 0 domande;
//      uscita o fuori elenco → null, e tolto il segno torna; il numero viaggia come parametro `Int`, mai nel testo;
//      senza la colonna → `lista_campi_mancanti`, mai un elenco senza numeri.
//   E. Segni: uscita dall'estratto o fuori dall'elenco → non c'è in cerca, perChiavi, precedenti e
//      nei nomi dei fornitori; tolto il segno, torna.
//   F. Esiti: scheda con 3 righe di fattura e 2 voci di SAL identica alla lista campo per campo
//      (salvo `id`); riga di fattura ripetuta → occorrenza 2, `chiaveRiga` con `#2`, subito dopo la
//      prima; 620 righe → 500, dalla 1 alla 500.
//   G. Fattura senza totale: null dalla lista, imponibile più imposta dal database; il resto uguale.
//   H. Validazioni
//     H1 un giro intero (gira, valida due volte, scheda, da-validare) → risposte identiche nei due
//        archivi, e 3 eventi nel database;
//     H2 stesso codice ripetuto → 200 `gia`, sempre 1 riga; due tocchi insieme (la seconda lettura
//        arriva prima della prima scrittura) → tutti e due 200, uno solo con `gia`, stessa ora, 1 riga;
//     H3 la procedura che perde la corsa con l'errore di chiave doppia → «già fatto», non un guasto;
//     H4 (corretta con lo script delle Fatture del 29/12) stesso codice per un'altra fattura o
//        persona, dopo o insieme → 400 `payload_incompleto` campo `idEvento`, 1 riga, mai «già fatto»;
//        stesso codice, fattura e persona con esito o nota diversi → `gia`, vale la riga di prima;
//     H5 ogni scrittura è una EXEC della procedura: nessun INSERT, UPDATE, DELETE, MERGE.
//     H6 rifiuti della procedura: 52094 → 400 `payload_incompleto`; 52095 → 404
//        `fattura_non_trovata`; 52096 → 400 campo `idEvento`; ognuno nel registro, 0 righe scritte;
//     H7 chiave di 120 caratteri → passa; di 121 → 400 campo `chiave` in valida, gira, scheda e
//        copia, 0 domande; con le liste la risposta è quella di sempre.
//   K. Colori e testi degli esiti: `verde` → Verde, 0 avvisi; `Viola` e vuoto → riga senza colore e
//      1 avviso nel registro col numero di righe; testi lunghi come le tabelle, non accorciati.
//      Certificato del SAL con le barre dentro, riga 12 anche ripetuta → `voceSal` col certificato
//      intero e la riga 12, 0 avvisi.
//   I. Guasti, tutti visti: rete → `errore_lista`; server non impostato, tabella assente (208) →
//      `lista_non_trovata`; permesso negato (229) → `lista_accesso_negato`; colonna assente (207) →
//      `lista_campi_mancanti` col nome nel registro; copia non fatta → `lista_non_trovata`. Gli
//      stessi per validazioni (`validazioni_*`) e righe (`righe_*`, con la scheda aperta). Mai 200
//      con zero righe, mai una richiesta alle liste.
//   J. L'ora in alto viene dal database, in ora italiana: 02/12/2026 20:00 UTC → «02/12/2026 21:00»;
//      con l'ora legale 15/07/2026 08:05 UTC → «15/07/2026 10:05». La nota è quella del database.
//      Ai cambi: 25/10/2026 00:59 UTC → 02:59 e 01:00 UTC → 02:00; 28/03/2027 00:59 UTC → 01:59 e
//      01:00 UTC → 03:00.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { creaStatoFatture, testoDaFirmareUnica, improntaDi } from '../src/stato-fatture.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaIdentita, creaNonceTabella } from '../src/identita.js';
import { creaListaStatoFatture } from '../src/lista-stato-fatture.js';
import { creaListaValidazioni } from '../src/lista-validazioni.js';
import { creaListaEsitiRighe } from '../src/lista-esiti-righe.js';
import { conArchivioFatture, creaDatabaseFatture, archivioFattureDa, OGGETTI } from '../src/archivio-fatture.js';
import { creaListaFinta, righeInventate } from './lista-finta.js';
import { creaListaValidazioniFinta } from './lista-validazioni-finta.js';
import { creaListaEsitiRigheFinta, righeDiProva } from './lista-esiti-righe-finta.js';
import { creaDatabaseFattureFinto, erroreSql } from './database-fatture-finto.js';

const TOKEN = 'LLI-SEGN-collaudo-archivio-fatture';
const SITO = 'https://esempio.sharepoint.invalid/sites/prova';
const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'validazione-fatture'], ruoli: ['amministra'] },
  { nome: 'Validatore Gamma', ufficio: '', tipo: 'persona', moduli: ['validazione-fatture'], ruoli: ['firma'] },
];
const evento = () => crypto.randomUUID();

function nuovoDispositivo() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { privateKey, spki, impronta: improntaDi(spki) };
}

// Un banco: le tre liste finte e il database finto con le stesse righe, l'archivio scelto
// dall'interruttore. `righe` e `esiti` sono righe della lista.
async function banco(archivio, { righe = righeInventate(6000), esiti = [] } = {}) {
  let orologio = Date.UTC(2026, 11, 8, 15, 0, 0);
  const ora = () => orologio;
  const sp = { stato: creaListaFinta({ righe }), validazioni: creaListaValidazioniFinta(), esiti: creaListaEsitiRigheFinta() };
  sp.stato.stato.descrizione = 'Estratto di prova; lista aggiornata il 02/12/2026 21:00.';
  sp.esiti.stato.righe.push(...esiti);
  const db = creaDatabaseFattureFinto({ righe, esiti });
  db.stato.adesso = ora;
  let creati = 0;
  const liste = {
    lista: creaListaStatoFatture({ sito: SITO, chiama: sp.stato.chiama, ora }),
    validazioni: creaListaValidazioni({ sito: SITO, chiama: sp.validazioni.chiama, ora }),
    righe: creaListaEsitiRighe({ sito: SITO, chiama: sp.esiti.chiama, ora }),
  };
  const scelto = conArchivioFatture({
    archivio, liste, database: () => { creati += 1; return creaDatabaseFatture({ interroga: db.interroga, sito: SITO, ora, avvisa: x => registro.push(x) }); },
  });
  const F = nuovoDispositivo();
  const G = nuovoDispositivo();
  const dispositivi = creaTelefoniInMemoria();
  const identita = creaIdentita({
    dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora, personeIniziali: PERSONE,
  });
  const id = Object.fromEntries((await identita.elencoPersone()).map(p => [p.nome, p.id]));
  await dispositivi.scrivi('abilitati', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC F', Persona: id['Amministratore di prova'] });
  await dispositivi.scrivi('abilitati', G.impronta, { ChiavePubblica: G.spki, Nome: 'PC G', Persona: id['Validatore Gamma'] });
  const registro = [];
  const sf = creaStatoFatture({
    identita, ...scelto, copie: { leggi: async () => { throw new Error('nessuna copia in questo banco'); } }, token: TOKEN, registra: (passo, e) => registro.push(`${passo}: ${e && e.message}`), ora,
  });
  const firmata = (dev, azione, parametri) => {
    const d = { token: TOKEN, azione, impronta: dev.impronta, istante: orologio, nonce: crypto.randomBytes(16).toString('base64url'), parametri };
    d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmareUnica(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    return d;
  };
  const chiama = async (dev, azione, parametri = {}) => {
    orologio += 1000;
    return sf.gestisci(firmata(dev, azione, parametri));
  };
  const richiesteListe = () => sp.stato.stato.richieste.length + sp.validazioni.stato.richieste.length + sp.esiti.stato.richieste.length;
  return { sp, db, liste, scelto, F, G, gamma: id['Validatore Gamma'], chiama, registro, richiesteListe, creati: () => creati, sf, firmata };
}

async function tutteLePagine(b, filtri, fra = () => {}) {
  const pagine = [];
  let continua = '';
  do {
    const r = await b.chiama(b.F, 'cerca', { ...filtri, ...(continua ? { continua } : {}) });
    assert.equal(r.stato, 200, JSON.stringify(r.corpo));
    pagine.push(r.corpo.righe);
    continua = r.corpo.continua;
    if (continua) fra(pagine.length);
  } while (continua && pagine.length < 200);
  return pagine;
}
const perChiave = righe => [...righe].sort((a, b) => (a.chiave < b.chiave ? -1 : 1));

test('A. interruttore: valori', () => {
  for (const v of [undefined, null, '', '  ', 'lista', ' LISTA ']) assert.equal(archivioFattureDa(v), 'lista', String(v));
  assert.equal(archivioFattureDa(' Database '), 'database');
  assert.equal(archivioFattureDa('FERMO'), 'fermo');
  for (const v of ['databse', 'si', 'true', '1']) assert.equal(archivioFattureDa(v), 'sconosciuto', v);
});

test('A1. assente, vuoto o lista: le stesse liste, il database non si crea', async () => {
  for (const v of [undefined, '', 'lista', ' LISTA ']) {
    const b = await banco(v, { righe: righeInventate(200) });
    assert.equal(b.scelto, b.liste, 'lo stesso oggetto');
    assert.equal((await b.chiama(b.F, 'cerca', { cantiere: 'MNG' })).stato, 200);
    assert.deepEqual([b.creati(), b.db.stato.domande.length], [0, 0]);
  }
});

test('A3. fermo: si legge dalle liste, le validazioni non si scrivono e si dice perché', async () => {
  const b = await banco('fermo', { righe: righeInventate(200) });
  const chiave = b.sp.stato.righe[10].Chiave;
  assert.equal((await b.chiama(b.F, 'cerca', { cantiere: 'MNG' })).stato, 200);
  assert.equal((await b.chiama(b.F, 'scheda', { chiave })).stato, 200);
  for (const [azione, altri] of [['gira', { persona: b.gamma }], ['valida', { esito: 'Va bene' }]]) {
    const r = await b.chiama(b.F, azione, { chiave, idEvento: evento(), ...altri });
    assert.deepEqual([r.stato, r.corpo.esito], [502, 'errore_validazioni'], azione);
  }
  assert.equal(b.sp.validazioni.stato.scritture.length, 0);
  assert.equal(b.db.stato.domande.length, 0);
  assert.equal(b.registro.length, 2);
  assert.ok(b.registro.every(x => /FATTURE_ARCHIVIO è «fermo»/.test(x)), b.registro.join('|'));
});

test('A4. un valore sconosciuto: errore che si vede, nessuno chiamato', async () => {
  for (const v of ['databse', 'si']) {
    const b = await banco(v, { righe: righeInventate(200) });
    const chiave = b.sp.stato.righe[10].Chiave;
    const c = await b.chiama(b.F, 'cerca', { cantiere: 'MNG' });
    assert.deepEqual([c.stato, c.corpo.esito, c.corpo.righe], [502, 'lista_non_trovata', undefined]);
    const d = await b.chiama(b.F, 'da-validare');
    assert.deepEqual([d.stato, d.corpo.esito], [502, 'validazioni_non_trovata']);
    const w = await b.chiama(b.F, 'valida', { chiave, esito: 'Va bene', idEvento: evento() });
    assert.deepEqual([w.stato, w.corpo.esito], [502, 'validazioni_non_trovata']);
    await assert.rejects(b.scelto.righe.controllaCampi(), /FATTURE_ARCHIVIO/);
    assert.deepEqual([b.richiesteListe(), b.db.stato.domande.length, b.creati()], [0, 0, 0]);
    assert.ok(b.registro.every(x => x.includes(v)), 'il valore è nel registro');
  }
});

test('A5. si leggono e si scrivono solo gli oggetti su cui l\'app ha il permesso', () => {
  assert.deepEqual(OGGETTI, {
    stato: 'fatture.VistaStatoFatture', esiti: 'fatture.VistaEsitiRighe', validazioni: 'fatture.Validazioni',
    aggiornamento: 'fatture.VistaAggiornamentoListe', scrivi: 'fatture.ScriviValidazione',
  });
});

// Il numero c'è nei due archivi ma non è lo stesso: si guarda che ci sia in ogni riga, poi si confronta il resto.
const senzaNumero = righe => righe.map(({ id, ...x }) => {
  assert.match(String(id), /^[1-9]\d*$/, `${x.chiave}: manca il numero`);
  return x;
});

test('B1. la ricerca è uguale nei due archivi, a ogni pagina', async () => {
  const altri = righeInventate(6000).map((r, i) => (i % 120 === 5 ? { ...r, Title: 'Calcestruzzi Monteverde Srl' } : i % 120 === 7 ? { ...r, Title: 'L\'Edile Montesano' } : r));
  const l = await banco('lista', { righe: altri });
  const d = await banco('database', { righe: altri });
  for (const [filtri, quante] of [[{ cantiere: 'MNG' }, 2400], [{ stato: 'Scaduta' }, null], [{ cantiere: 'MNG', stato: 'Scaduta' }, null], [{ stato: 'Da pagare', cantiere: 'MAR' }, null], [{ fornitore: 'monte' }, 100], [{ fornitore: 'l edile', cantiere: 'MNG' }, 20]]) {
    const nome = JSON.stringify(filtri);
    const a = await tutteLePagine(l, filtri);
    const b = await tutteLePagine(d, filtri);
    assert.deepEqual(b.map(p => p.length), a.map(p => p.length), `${nome}: pagine`);
    assert.ok(b.slice(0, -1).every(p => p.length === 50), nome);
    const [ra, rb] = [a.flat(), b.flat()];
    if (quante !== null) assert.equal(rb.length, quante, nome);
    assert.ok(rb.length > 0, nome);
    assert.equal(new Set(rb.map(x => x.chiave)).size, rb.length, `${nome}: nessuna due volte`);
    assert.deepEqual(rb.map(x => x.data), ra.map(x => x.data), `${nome}: stesso ordine per data`);
    assert.deepEqual(perChiave(senzaNumero(rb)), perChiave(senzaNumero(ra)), `${nome}: stesse righe, campo per campo`);
  }
  assert.equal(d.richiesteListe(), 0, 'A2: nessuna richiesta alle liste');
  assert.deepEqual(d.registro, []);
});

test('B2, B3. pagine a parità di data, e con l\'elenco che cambia fra una pagina e l\'altra', async () => {
  const righe = righeInventate(180, { MNG: 180 }).map(r => ({ ...r, DataFattura: '2026-10-01T12:00:00Z' }));
  const b = await banco('database', { righe });
  const pagine = await tutteLePagine(b, { cantiere: 'MNG' });
  assert.deepEqual(pagine.map(p => p.length), [50, 50, 50, 30]);
  assert.equal(new Set(pagine.flat().map(x => x.chiave)).size, 180);

  const c = await banco('database', { righe });
  const prima = [];
  const viste = await tutteLePagine(c, { cantiere: 'MNG' }, n => {
    if (n !== 1) return;
    const via = c.db.stato.fatture.find(f => f.Commessa === 'MNG');
    prima.push(...c.db.stato.fatture.map(f => f.Chiave));
    c.db.stato.fatture.push({ ...via, Chiave: 'ZZPROVA999|TD01|2026|NUOVA', Numero: 'NUOVA', DataFattura: '2026-10-02' });
    // Esce una già vista: con un salto a contare le righe la pagina dopo ne perderebbe una.
    [...c.db.stato.fatture].sort((x, y) => (x.Chiave < y.Chiave ? -1 : 1))[0].UscitaIl = '2026-12-08';
  });
  const chiavi = viste.flat().map(x => x.chiave);
  assert.equal(new Set(chiavi).size, chiavi.length, 'nessun doppione');
  assert.deepEqual([...chiavi].sort(), [...prima].sort(), 'nessun salto');
});

test('B4. nessun fornitore, troppi, corto: la stessa risposta', async () => {
  const l = await banco('lista');
  const d = await banco('database');
  for (const fornitore of ['zzzz', 'prova', '...']) {
    const a = await l.chiama(l.F, 'cerca', { fornitore });
    const b = await d.chiama(d.F, 'cerca', { fornitore });
    assert.deepEqual([b.stato, b.corpo], [a.stato, a.corpo], fornitore);
  }
  assert.equal((await d.chiama(d.F, 'cerca', { fornitore: 'prova' })).corpo.quanti, 120);
});

test('B5. i nomi dei fornitori si leggono una volta per 30 minuti', async () => {
  let adesso = 0;
  const db = creaDatabaseFattureFinto({ righe: righeInventate(300) });
  const { lista } = creaDatabaseFatture({ interroga: db.interroga, sito: SITO, ora: () => adesso });
  const deiNomi = () => db.stato.domande.filter(x => x.testo.includes('GROUP BY Fornitore')).length;
  const conta = [];
  for (const minuti of [0, 1, 30, 31]) {
    adesso = minuti * 60 * 1000;
    await lista.cerca({ fornitore: 'prova 007' });
    conta.push(deiNomi());
  }
  assert.deepEqual(conta, [1, 1, 1, 2]);
  assert.deepEqual([lista.elencoNomi().righe, lista.elencoNomi().nomi], [300, 120]);
});

test('C. «Altre» col segno di pagina dell\'altro archivio: errore chiaro, nessuna lettura', async () => {
  const l = await banco('lista');
  const d = await banco('database');
  const dl = (await l.chiama(l.F, 'cerca', { cantiere: 'MNG' })).corpo.continua;
  const dd = (await d.chiama(d.F, 'cerca', { cantiere: 'MNG' })).corpo.continua;
  assert.ok(dl && dd);
  const prove = [[d, dl, 'della lista'], [l, dd, 'del database'], [d, `${dd.slice(0, -4)}%%%%`, 'alterato'], [d, 'db1.', 'vuoto'], [d, `db1.${Buffer.from('2026-10-01|').toString('base64url')}`, 'senza chiave']];
  for (const [b, continua, nome] of prove) {
    const prima = b.richiesteListe() + b.db.stato.domande.length;
    const r = await b.chiama(b.F, 'cerca', { cantiere: 'MNG', continua });
    assert.deepEqual([r.stato, r.corpo.esito, r.corpo.campo, r.corpo.righe], [400, 'payload_incompleto', 'continua', undefined], nome);
    assert.equal(b.richiesteListe() + b.db.stato.domande.length, prima, nome);
  }
});

test('D. perChiavi e precedenti uguali nei due archivi', async () => {
  const l = await banco('lista');
  const d = await banco('database');
  const chiavi = l.sp.stato.righe.map(r => r.Chiave);
  for (const gruppo of [chiavi.slice(7, 8), chiavi.slice(100, 120), chiavi.slice(300, 345), [chiavi[3], 'ZZPROVA999|TD01|2025|NON-C-E', chiavi[3]], []]) {
    const a = await l.scelto.lista.perChiavi(gruppo);
    const b = await d.scelto.lista.perChiavi(gruppo);
    assert.deepEqual(perChiave(senzaNumero(b)), perChiave(senzaNumero(a)), `${gruppo.length} chiavi`);
  }
  for (const i of [3000, 17, 5999]) {
    const r = l.sp.stato.righe[i];
    const chiedi = { fornitore: r.Title, data: r.DataFattura.slice(0, 10), chiave: r.Chiave };
    const a = await l.scelto.lista.precedenti(chiedi);
    const b = await d.scelto.lista.precedenti(chiedi);
    assert.ok(b.length > 0 && b.length <= 20);
    assert.deepEqual(b.map(x => x.data), a.map(x => x.data), 'stesse date nello stesso ordine');
    // Le stesse righe, tranne quelle del giorno in cui cade il taglio delle 20.
    const taglio = b[b.length - 1].data;
    const piene = r20 => perChiave(r20.filter(x => b.length < 20 || x.data > taglio));
    assert.ok(piene(b).length >= 10);
    assert.deepEqual(piene(senzaNumero(b)), piene(senzaNumero(a)));
    assert.ok(b.every(x => x.fornitore === r.Title && x.chiave !== r.Chiave && x.data <= chiedi.data));
  }
  assert.deepEqual(await d.scelto.lista.precedenti({ fornitore: ' ', data: '', chiave: '' }), []);
});

test('D2. il numero della fattura: c\'è nei due archivi, e perId la ritrova', async () => {
  const righe = righeInventate(300);
  const l = await banco('lista', { righe });
  const d = await banco('database', { righe });
  const chiavi = righe.map(r => r.Chiave);
  const [a, b] = [perChiave(await l.scelto.lista.perChiavi(chiavi)), perChiave(await d.scelto.lista.perChiavi(chiavi))];
  assert.deepEqual([a.length, b.length, new Set(a.map(x => x.id)).size, new Set(b.map(x => x.id)).size], [300, 300, 300, 300]);
  assert.ok(b.every((x, i) => x.chiave === a[i].chiave && x.id !== a[i].id && Number(x.id) > 1000000));

  const una = b[40];
  d.db.stato.domande.length = 0;
  assert.deepEqual(await d.scelto.lista.perId(una.id), una);
  const [domanda] = d.db.stato.domande;
  assert.equal(d.db.stato.domande.length, 1);
  assert.ok(!domanda.testo.includes(una.id));
  assert.deepEqual(domanda.parametri, { idFattura: { tipo: 'Int', valore: Number(una.id) } });
  // Un numero che non c'è, e quello della lista, che dopo il cambio non vale più.
  for (const id of ['2147483647', a[40].id]) assert.equal(await d.scelto.lista.perId(id), null, id);
  d.db.stato.domande.length = 0;
  for (const id of ['2147483648', '9999999999', '12345678901', '0', '-1', '1 OR 1 = 1', '1.5', '', null, undefined]) assert.equal(await d.scelto.lista.perId(id), null, String(id));
  assert.equal(d.db.stato.domande.length, 0);

  const f = d.db.stato.fatture.find(x => x.Chiave === una.chiave);
  for (const segno of [{ UscitaIl: '2026-12-08' }, { NellElencoApp: 0 }]) {
    const prima = { ...f };
    Object.assign(f, segno);
    assert.equal(await d.scelto.lista.perId(una.id), null, JSON.stringify(segno));
    Object.assign(f, prima);
    assert.deepEqual(await d.scelto.lista.perId(una.id), una, 'torna');
  }
  d.db.stato.senzaColonne = ['IdFattura'];
  await assert.rejects(d.scelto.lista.perId(una.id), e => e.campiMancanti[0] === 'IdFattura');
  assert.equal((await d.chiama(d.F, 'cerca', { cantiere: 'MNG' })).corpo.esito, 'lista_campi_mancanti');
  assert.equal(d.richiesteListe(), 0);
});

test('E. uscita dall\'estratto o fuori dall\'elenco: non si vede da nessuna parte; tolto il segno torna', async () => {
  for (const segno of [{ UscitaIl: '2026-12-08' }, { NellElencoApp: 0 }]) {
    const righe = righeInventate(200).map((r, i) => (i === 40 || i === 41 ? { ...r, Title: 'Gamma Sabbie Unica' } : r));
    const b = await banco('database', { righe });
    const f = b.db.stato.fatture.find(x => x.Chiave === righe[40].Chiave);
    const prima = { ...f };
    Object.assign(f, segno);
    const nome = JSON.stringify(segno);
    const trovate = await tutteLePagine(b, { cantiere: righe[40].Commessa });
    assert.ok(!trovate.flat().some(x => x.chiave === f.Chiave), nome);
    assert.deepEqual(await b.scelto.lista.perChiavi([f.Chiave]), [], nome);
    const prec = await b.scelto.lista.precedenti({ fornitore: 'Gamma Sabbie Unica', data: '2027-01-01', chiave: 'x' });
    assert.deepEqual(prec.map(x => x.chiave), [righe[41].Chiave], nome);
    const giro = await b.chiama(b.F, 'gira', { chiave: f.Chiave, persona: b.gamma, idEvento: evento() });
    assert.deepEqual([giro.stato, giro.corpo.esito], [404, 'fattura_non_trovata'], nome);
    Object.assign(f, prima);
    assert.equal((await b.scelto.lista.perChiavi([f.Chiave])).length, 1, `${nome}: torna`);
    // Un fornitore che ha solo fatture fuori: il suo nome non si trova.
    const c = await banco('database', { righe });
    for (const x of c.db.stato.fatture) if (x.Fornitore === 'Gamma Sabbie Unica') Object.assign(x, segno);
    assert.equal((await c.chiama(c.F, 'cerca', { fornitore: 'sabbie' })).corpo.esito, 'fornitore_nessuno', nome);
  }
});

test('F. esiti: righe di fattura e voci di SAL come dalla lista; occorrenza 2; tetto di 500', async () => {
  const righe = righeInventate(200);
  const [K, altra] = [righe[10].Chiave, righe[11].Chiave];
  const esiti = [...righeDiProva(K, { sito: SITO, sal: true }), ...righeDiProva(altra, { sito: SITO, primoId: 100 })];
  esiti.push({ ...righeDiProva(K, { sito: SITO, primoId: 200 })[0], NumeroLinea: '11', ChiaveRiga: `${K}|11`, Colore: 'Viola', LinkSal: 'https://altro-sito.invalid/x.pdf' });
  const l = await banco('lista', { righe, esiti });
  const d = await banco('database', { righe, esiti });
  const senzaId = c => c.righe.map(({ id, ...r }) => r);
  const a = await l.chiama(l.F, 'scheda', { chiave: K });
  const b = await d.chiama(d.F, 'scheda', { chiave: K });
  assert.deepEqual([b.stato, b.corpo.casoRighe, b.corpo.righe.length], [200, undefined, 6]);
  assert.deepEqual(senzaId(b.corpo), senzaId(a.corpo));
  assert.deepEqual(b.corpo.righe.map(r => r.chiaveRiga.slice(K.length)), ['|1', '|2', '|3', '|11', '|S7|12', '|S7|12#2']);

  // La stessa riga due volte: la lista non la saprebbe tenere, il database sì.
  d.db.stato.esiti.push({ ...d.db.stato.esiti.find(e => e.Chiave === K && e.Riga === '2'), Occorrenza: 2, Descrizione: 'Pompa ripetuta' });
  const c = await d.chiama(d.F, 'scheda', { chiave: K });
  assert.deepEqual(c.corpo.righe.map(r => r.chiaveRiga.slice(K.length)), ['|1', '|2', '|2#2', '|3', '|11', '|S7|12', '|S7|12#2']);
  assert.deepEqual([c.corpo.righe[2].numeroLinea, c.corpo.righe[2].voceSal, c.corpo.righe[2].descrizione], [2, null, 'Pompa ripetuta']);

  // Una fattura senza esiti: nessuna riga, senza un caso (come dalla lista).
  assert.deepEqual((await d.chiama(d.F, 'scheda', { chiave: righe[12].Chiave })).corpo.righe, []);

  for (let i = 620; i >= 1; i -= 1) d.db.stato.esiti.push({ Chiave: righe[13].Chiave, Tipo: 'Fattura', Certificato: '', Riga: String(i), Occorrenza: 1, Colore: 'Verde', Motivo: 'ok' });
  const molte = await d.scelto.righe.dellaFattura(righe[13].Chiave);
  assert.deepEqual([molte.length, molte[0].numeroLinea, molte[499].numeroLinea], [500, 1, 500]);
});

test('G. una fattura senza totale: vuoto dalla lista, imponibile più imposta dal database, il resto uguale', async () => {
  const righe = righeInventate(50, { MNG: 50 }).map((r, i) => (i === 9 ? { ...r, Totale: null } : r));
  const l = await banco('lista', { righe });
  const d = await banco('database', { righe });
  d.db.stato.fatture.find(f => f.Chiave === righe[9].Chiave).Totale = 122;
  const [a] = await l.scelto.lista.perChiavi([righe[9].Chiave]);
  const [b] = await d.scelto.lista.perChiavi([righe[9].Chiave]);
  assert.deepEqual([a.totale, b.totale], [null, 122]);
  assert.deepEqual(senzaNumero([{ ...b, totale: null }]), senzaNumero([a]));
});

test('H1. un giro intero: le stesse risposte dai due archivi', async () => {
  const giro = async quale => {
    const b = await banco(quale, { righe: righeInventate(300) });
    const chiave = b.sp.stato.righe[10].Chiave;
    const fatte = [];
    for (const [dev, azione, p] of [
      [b.F, 'gira', { chiave, persona: b.gamma, nota: 'Guarda il trasporto.', idEvento: evento() }],
      [b.F, 'gira', { chiave, persona: b.gamma, idEvento: evento() }],
      [b.G, 'da-validare', {}],
      [b.G, 'valida', { chiave, esito: 'Va bene', idEvento: evento() }],
      [b.G, 'valida', { chiave, esito: 'Da rivedere', nota: 'Il trasporto non era concordato.', idEvento: evento() }],
      [b.G, 'scheda', { chiave }], [b.F, 'scheda', { chiave }], [b.F, 'da-validare', {}],
      [b.G, 'scheda', { chiave: b.sp.stato.righe[11].Chiave }],
    ]) fatte.push(await b.chiama(dev, azione, p));
    // L'id della persona nasce a caso in ogni banco: si mette uguale. Il numero della fattura è un altro nei due archivi: si mette uguale, e se manca si vede.
    return { b, fatte: JSON.parse(JSON.stringify(fatte).replaceAll(b.gamma, 'PERSONA').replace(/"id":"\d+",(?="chiave")/g, '"id":"NUMERO",')) };
  };
  const l = await giro('lista');
  const d = await giro('database');
  assert.deepEqual(d.fatte, l.fatte);
  assert.deepEqual(d.fatte.map(x => x.stato), [200, 409, 200, 200, 200, 200, 200, 200, 403]);
  assert.equal(d.b.db.stato.validazioni.length, 3);
  assert.equal(d.b.richiesteListe(), 0);
  assert.deepEqual(d.b.registro, []);
});

test('H2. la stessa validazione ripetuta, e due tocchi insieme: una riga, «già fatto»', async () => {
  const b = await banco('database', { righe: righeInventate(300) });
  const chiave = b.sp.stato.righe[10].Chiave;
  const idEvento = evento();
  const uno = await b.chiama(b.F, 'valida', { chiave, esito: 'Va bene', idEvento });
  const due = await b.chiama(b.F, 'valida', { chiave, esito: 'Va bene', idEvento });
  assert.deepEqual([uno.corpo.gia, due.stato, due.corpo.gia, due.corpo.quando], [undefined, 200, true, uno.corpo.quando]);
  assert.equal(b.db.stato.validazioni.length, 1);

  for (const [azione, altri] of [['valida', { esito: 'Va bene' }], ['gira', { persona: b.gamma }]]) {
    const insieme = { chiave: b.sp.stato.righe[20].Chiave, idEvento: evento(), ...altri };
    const prima = b.db.stato.validazioni.length;
    const r = await Promise.all([b.chiama(b.F, azione, insieme), b.chiama(b.F, azione, insieme)]);
    assert.deepEqual(r.map(x => x.stato), [200, 200], azione);
    assert.deepEqual(r.map(x => x.corpo.gia === true).sort(), [false, true], `${azione}: uno dei due è «già fatto»`);
    assert.equal(new Set(r.map(x => x.corpo.quando || x.corpo.giratoIl)).size, 1, `${azione}: la stessa ora`);
    assert.equal(b.db.stato.validazioni.length, prima + 1, azione);
  }
});

test('H3, H4. chiave doppia: si rilegge e si dice «già fatto»; codice di un\'altra fattura: rifiutata', async () => {
  const b = await banco('database', { righe: righeInventate(300) });
  const campi = { Title: evento(), Chiave: b.sp.stato.righe[10].Chiave, IdPersona: b.gamma, Persona: 'Validatore Gamma', Esito: 'Va bene', Nota: '', Quando: '2026-12-08T15:00:00.000Z', GiratoDa: '', GiratoIl: '', Dispositivo: 'x' };
  assert.equal((await b.scelto.validazioni.scrivi(campi)).gia, undefined);
  b.db.stato.chiaveDoppia = true;
  const r = await b.scelto.validazioni.scrivi(campi);
  assert.deepEqual([r.gia, r.idEvento, r.quando], [true, campi.Title, campi.Quando]);
  b.db.stato.chiaveDoppia = false;
  for (const doppia of [false, true]) {
    b.db.stato.chiaveDoppia = doppia;
    for (const altro of [{ Chiave: b.sp.stato.righe[11].Chiave }, { IdPersona: 'altra' }]) {
      await assert.rejects(b.scelto.validazioni.scrivi({ ...campi, ...altro }), e => e.rifiuto.corpo.campo === 'idEvento');
    }
  }
  b.db.stato.chiaveDoppia = false;
  assert.equal(b.db.stato.validazioni.length, 1);

  // Dall'app: dopo, e insieme.
  const [K, altra] = [b.sp.stato.righe[20].Chiave, b.sp.stato.righe[21].Chiave];
  for (const [azione, altri] of [['valida', { esito: 'Va bene' }], ['gira', { persona: b.gamma }]]) {
    const idEvento = evento();
    assert.equal((await b.chiama(b.F, azione, { chiave: K, idEvento, ...altri })).stato, 200);
    const dopo = await b.chiama(b.F, azione, { chiave: altra, idEvento, ...altri });
    assert.deepEqual([dopo.stato, dopo.corpo], [400, { esito: 'payload_incompleto', campo: 'idEvento' }], azione);
    const insieme = evento();
    const r2 = await Promise.all([K, altra].map(chiave => b.chiama(b.F, azione === 'gira' ? 'valida' : azione, { chiave, idEvento: insieme, esito: 'Va bene' })));
    assert.deepEqual(r2.map(x => x.stato).sort(), [200, 400]);
    assert.ok(r2.every(x => x.corpo.gia === undefined));
  }
  // Lo stesso codice con un altro esito e un'altra nota: vale, e si vede, la riga di prima.
  const idEvento = evento();
  const C = b.sp.stato.righe[30].Chiave;
  const uno = await b.chiama(b.F, 'valida', { chiave: C, esito: 'Va bene', nota: 'prima', idEvento });
  const due = await b.chiama(b.F, 'valida', { chiave: C, esito: 'Non va bene', nota: 'dopo', idEvento });
  assert.deepEqual([due.stato, due.corpo.gia, due.corpo.quando], [200, true, uno.corpo.quando]);
  const { Quando, ...resto } = campi;
  const resa = await b.scelto.validazioni.scrivi({ ...resto, Title: idEvento, Chiave: C, IdPersona: b.db.stato.validazioni.at(-1).IdPersona, Esito: 'Non va bene', Nota: 'dopo', Quando });
  assert.deepEqual([resa.gia, resa.esito, resa.nota], [true, 'Va bene', 'prima']);
  const s = await b.chiama(b.F, 'scheda', { chiave: C });
  assert.deepEqual(s.corpo.storico.map(x => [x.esito, x.nota]), [['Va bene', 'prima']]);
});

test('H5. si scrive solo con la procedura', async () => {
  const b = await banco('database', { righe: righeInventate(300) });
  const chiave = b.sp.stato.righe[10].Chiave;
  await b.chiama(b.F, 'gira', { chiave, persona: b.gamma, idEvento: evento() });
  await b.chiama(b.G, 'valida', { chiave, esito: 'Non va bene', nota: 'x', idEvento: evento() });
  await b.chiama(b.F, 'scheda', { chiave });
  await b.chiama(b.F, 'cerca', { fornitore: 'prova 007', stato: 'Scaduta' });
  const testi = b.db.stato.domande.map(x => x.testo);
  assert.equal(testi.filter(t => t.startsWith(`EXEC ${OGGETTI.scrivi} `)).length, 2);
  assert.ok(testi.every(t => /^(SELECT|EXEC) /.test(t) && !/\b(INSERT|UPDATE|DELETE|MERGE|DROP|ALTER|TRUNCATE)\b/i.test(t)));
  // I valori viaggiano come parametri, mai nel testo.
  assert.ok(testi.every(t => !t.includes('ZZPROVA') && !t.includes('Scaduta') && !t.includes(b.gamma)));
});

test('H6. i rifiuti della procedura: ognuno la sua risposta, niente scritto', async () => {
  for (const [numero, stato, corpo] of [
    [52094, 400, { esito: 'payload_incompleto', campo: 'validazione' }],
    [52095, 404, { esito: 'fattura_non_trovata' }],
    [52096, 400, { esito: 'payload_incompleto', campo: 'idEvento' }],
  ]) {
    for (const [azione, altri] of [['valida', { esito: 'Va bene' }], ['gira', {}]]) {
      const b = await banco('database', { righe: righeInventate(300) });
      b.db.stato.guastoScrittura = erroreSql(numero, 'ScriviValidazione: rifiutata.');
      const r = await b.chiama(b.F, azione, { chiave: b.sp.stato.righe[10].Chiave, idEvento: evento(), ...(azione === 'gira' ? { persona: b.gamma } : {}), ...altri });
      assert.deepEqual([r.stato, r.corpo], [stato, corpo], `${azione} ${numero}`);
      assert.equal(b.registro.filter(x => /ScriviValidazione: rifiutata/.test(x)).length, 1);
      assert.equal(b.db.stato.validazioni.length, 0);
    }
  }
  // I casi veri: l'orologio avanti di più di un'ora, la fattura che non c'è.
  const b = await banco('database', { righe: righeInventate(300) });
  const campi = { Title: evento(), Chiave: b.sp.stato.righe[10].Chiave, IdPersona: b.gamma, Persona: 'Validatore Gamma', Esito: 'Va bene', Nota: '', GiratoDa: '', GiratoIl: '', Dispositivo: 'x' };
  await assert.rejects(b.scelto.validazioni.scrivi({ ...campi, Quando: '2026-12-08T16:30:00.000Z' }), e => e.rifiuto.corpo.campo === 'validazione');
  await assert.rejects(b.scelto.validazioni.scrivi({ ...campi, Quando: '2026-12-08T15:00:00.000Z', Chiave: 'X|1|2026|Z' }), e => e.rifiuto.stato === 404);
  assert.equal(b.db.stato.validazioni.length, 0);
});

test('H7. una chiave più lunga di quella delle tabelle: errore chiaro, nessuna domanda', async () => {
  const lunga = n => `IT00000000000|MNG|2026|${'9'.repeat(n - 23)}`;
  assert.equal(lunga(121).length, 121);
  const richieste = b => [
    ['valida', { chiave: lunga(121), esito: 'Va bene', idEvento: evento() }], ['gira', { chiave: lunga(121), persona: b.gamma, idEvento: evento() }],
    ['scheda', { chiave: lunga(121) }], ['copia', { chiave: lunga(121) }],
  ];
  const b = await banco('database', { righe: righeInventate(300) });
  for (const [azione, p] of richieste(b)) {
    const r = await b.chiama(b.F, azione, p);
    assert.deepEqual([r.stato, r.corpo], [400, { esito: 'payload_incompleto', campo: 'chiave' }], azione);
  }
  assert.equal(b.db.stato.domande.length, 0);
  const giusta = await b.chiama(b.F, 'valida', { chiave: lunga(120), esito: 'Va bene', idEvento: evento() });
  assert.deepEqual([giusta.stato, giusta.corpo.esito], [404, 'fattura_non_trovata']);
  const l = await banco('lista', { righe: righeInventate(300) });
  const comeOggi = await l.chiama(l.F, 'valida', { chiave: lunga(121), esito: 'Va bene', idEvento: evento() });
  assert.deepEqual([comeOggi.stato, comeOggi.corpo.esito], [404, 'fattura_non_trovata']);
});

test('K. esiti: un colore in altra forma si vede, i testi non si accorciano', async () => {
  const b = await banco('database', { righe: righeInventate(100) });
  const chiave = b.sp.stato.righe[10].Chiave;
  const riga = (Riga, altri) => ({ Chiave: chiave, Tipo: 'Fattura', Certificato: '', Riga, Occorrenza: 1, Colore: 'Verde', Motivo: 'ok', ...altri });
  b.db.stato.esiti.push(riga('1', { Colore: 'verde' }), riga('2', { Colore: 'ROSSO' }));
  const bene = await b.chiama(b.F, 'scheda', { chiave });
  assert.deepEqual([bene.corpo.righe.map(r => r.colore), b.registro], [['Verde', 'Rosso'], []]);

  const [descrizione, motivo, commessa, certificato] = ['d'.repeat(2000), 'm'.repeat(1000), 'c'.repeat(400), 'S'.repeat(80)];
  b.db.stato.esiti.push(riga('3', { Colore: 'Viola' }), riga('4', { Colore: null }), riga('5', { Tipo: 'Sal', Certificato: certificato, Descrizione: descrizione, Motivo: motivo, Commessa: commessa }));
  const r = await b.chiama(b.F, 'scheda', { chiave });
  assert.deepEqual([r.stato, r.corpo.righe.map(x => x.colore)], [200, ['Verde', 'Rosso', '', '', 'Verde']]);
  assert.deepEqual(b.registro, ['righe: colore sconosciuto su 2 righe di 5: "Viola", ""']);
  const s = r.corpo.righe[4];
  assert.deepEqual([s.descrizione, s.motivo, s.commessa], [descrizione, motivo, commessa]);
  assert.deepEqual(s.voceSal, { certificato, riga: '5', ripetuta: null });
});

test('K2. un certificato del SAL con le barre dentro resta intero, anche con la riga ripetuta', async () => {
  const b = await banco('database', { righe: righeInventate(100) });
  const chiave = b.sp.stato.righe[10].Chiave;
  const certificato = 'ForFornitore|SituazioneLavori|02';
  for (const Occorrenza of [1, 2]) b.db.stato.esiti.push({ Chiave: chiave, Tipo: 'Sal', Certificato: certificato, Riga: '12', Occorrenza, Colore: 'Verde', Motivo: 'ok' });
  const r = await b.chiama(b.F, 'scheda', { chiave });
  assert.equal(r.stato, 200);
  assert.deepEqual(r.corpo.righe.map(x => [x.numeroLinea, x.voceSal]), [
    [null, { certificato, riga: '12', ripetuta: null }], [null, { certificato, riga: '12', ripetuta: 2 }],
  ]);
  assert.deepEqual(r.corpo.righe.map(x => x.chiaveRiga), [`${chiave}|S${certificato}|12`, `${chiave}|S${certificato}|12#2`]);
  assert.deepEqual(b.registro, []);
});

test('I. ogni guasto si vede: mai un elenco vuoto, mai la lista al suo posto', async () => {
  const casi = [
    ['rete', s => { s.guasto = new Error('connessione caduta'); }, 'errore_lista', 'errore_validazioni', 'errore_righe'],
    ['non configurato', s => { s.guasto = Object.assign(new Error('DATI_SQL_SERVER non impostato'), { configurazioneMancante: true }); }, 'lista_non_trovata', 'validazioni_non_trovata', 'righe_non_trovata'],
    ['tabella assente', s => { s.guasto = erroreSql(208, 'Invalid object name.'); }, 'lista_non_trovata', 'validazioni_non_trovata', 'righe_non_trovata'],
    ['accesso negato', s => { s.guasto = Object.assign(new Error('Login failed.'), { code: 'ELOGIN' }); }, 'lista_accesso_negato', 'validazioni_accesso_negato', 'righe_accesso_negato'],
    ['permesso negato', s => { s.guasto = erroreSql(229, 'The SELECT permission was denied.'); }, 'lista_accesso_negato', 'validazioni_accesso_negato', 'righe_accesso_negato'],
    ['colonna assente', s => { s.senzaColonne = ['Commesse', 'Nota', 'Motivo']; }, 'lista_campi_mancanti', 'validazioni_campi_mancanti', 'righe_campi_mancanti'],
    ['copia non fatta', s => { s.aggiornamento = { StatoFattureIl: null, EsitiRigheIl: null, ValidazioniCopiateIl: null, Nota: null }; }, 'lista_non_trovata', 'validazioni_non_trovata', 'righe_non_trovata'],
    ['riga dei segni assente', s => { s.aggiornamento = null; }, 'lista_non_trovata', 'validazioni_non_trovata', 'righe_non_trovata'],
  ];
  for (const [nome, guasta, diLista, diValidazioni, diRighe] of casi) {
    const b = await banco('database', { righe: righeInventate(300) });
    const chiave = b.sp.stato.righe[10].Chiave;
    assert.equal((await b.chiama(b.F, 'cerca', { cantiere: 'MNG' })).stato, 200, 'prima va');
    guasta(b.db.stato);
    for (const filtri of [{ cantiere: 'MNG' }, { fornitore: 'prova 007' }]) {
      const c = await b.chiama(b.F, 'cerca', filtri);
      assert.deepEqual([c.stato, c.corpo.esito, c.corpo.righe], [502, diLista, undefined], `${nome}: cerca`);
    }
    for (const [azione, p] of [['da-validare', {}], ['scheda', { chiave }], ['valida', { chiave, esito: 'Va bene', idEvento: evento() }]]) {
      const r = await b.chiama(b.F, azione, p);
      assert.deepEqual([r.stato, r.corpo.esito, r.corpo.righe], [502, diValidazioni, undefined], `${nome}: ${azione}`);
    }
    const e = await b.scelto.righe.dellaFattura(chiave).then(() => null, x => x);
    const { causaErroreRighe } = await import('../src/lista-esiti-righe.js');
    assert.equal(causaErroreRighe(e), diRighe, `${nome}: righe`);
    assert.equal(b.richiesteListe(), 0, `${nome}: nessun ripiego sulle liste`);
    assert.equal(b.db.stato.validazioni.length, 0, nome);
    if (nome === 'colonna assente') assert.ok(b.registro.some(x => /^lista: .*Commesse/.test(x)), b.registro.join('|'));
  }
  // Solo gli esiti guasti: la scheda si apre lo stesso e dice perché le righe mancano.
  const s = await banco('database', { righe: righeInventate(300) });
  s.db.stato.aggiornamento.EsitiRigheIl = null;
  const r = await s.chiama(s.F, 'scheda', { chiave: s.sp.stato.righe[10].Chiave });
  assert.deepEqual([r.stato, r.corpo.righe, r.corpo.casoRighe], [200, null, 'righe_non_trovata']);
  // Solo la scrittura negata: si legge, non si salva, e il caso è quello della scrittura.
  s.db.stato.guastoScrittura = erroreSql(229, 'The EXECUTE permission was denied.');
  const w = await s.chiama(s.F, 'valida', { chiave: s.sp.stato.righe[10].Chiave, esito: 'Va bene', idEvento: evento() });
  assert.deepEqual([w.stato, w.corpo.esito], [502, 'validazioni_scrittura_negata']);
  s.db.stato.guastoScrittura = erroreSql(2812, 'Could not find stored procedure.');
  const p = await s.chiama(s.F, 'valida', { chiave: s.sp.stato.righe[10].Chiave, esito: 'Va bene', idEvento: evento() });
  assert.deepEqual([p.stato, p.corpo.esito], [502, 'validazioni_non_trovata']);
  s.db.stato.guastoScrittura = erroreSql(52001, 'ScriviValidazione: rifiutata.');
  const q = await s.chiama(s.F, 'valida', { chiave: s.sp.stato.righe[10].Chiave, esito: 'Va bene', idEvento: evento() });
  assert.deepEqual([q.stato, q.corpo.esito], [502, 'errore_validazioni']);
});

test('J. l\'ora in alto e la nota vengono dal database, in ora italiana', async () => {
  const b = await banco('database', { righe: righeInventate(100) });
  for (const [utc, attesa] of [['2026-12-02T20:00:00Z', '02/12/2026 21:00'], ['2026-07-15T08:05:00Z', '15/07/2026 10:05'],
    ['2026-10-25T00:59:00Z', '25/10/2026 02:59'], ['2026-10-25T01:00:00Z', '25/10/2026 02:00'], ['2027-03-28T00:59:00Z', '28/03/2027 01:59'], ['2027-03-28T01:00:00Z', '28/03/2027 03:00'],
    ['2026-12-31T23:30:00Z', '01/01/2027 00:30']]) {
    b.db.stato.aggiornamento = { ...b.db.stato.aggiornamento, StatoFattureIl: new Date(utc), Nota: 'Testo del database.' };
    const r = await b.chiama(b.F, 'cerca', { cantiere: 'MNG' });
    assert.deepEqual([r.corpo.aggiornata, r.corpo.nota], [attesa, 'Testo del database.']);
  }
  // Una ricerca che non trova niente porta l'ora lo stesso, ed è un elenco vuoto vero.
  const vuota = await b.chiama(b.F, 'cerca', { cantiere: 'ZZZ' });
  assert.deepEqual([vuota.stato, vuota.corpo.righe, vuota.corpo.continua, vuota.corpo.aggiornata], [200, [], '', '01/01/2027 00:30']);
  assert.equal(b.richiesteListe(), 0);
  // La lettura all'avvio dell'istanza (index.js).
  await b.scelto.righe.controllaCampi();
  assert.equal(b.scelto.righe.chiaveIndicizzata(), true);
});
