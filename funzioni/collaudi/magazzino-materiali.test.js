// L'azione `materiali` del Magazzino: le quantità arrivate, sommate per materiale. DATI INVENTATI.
//
// PREVISIONE, scritta prima di girarlo. Le righe sono in RIGHE, qui sotto.
//   1. Gruppi di MNG: 5 di Materiale e 1 di Minuto. «AB12» di Alfa in pz, scritto in tre modi
//      (`ab 12`, `AB12`, ` Ab12 `) = 3 righe, 10 + 5,5 + 0,25 = 15,75, 2 consegne (due righe
//      sulla stessa bolla), ultima 2026-12-20, descrizione della più recente, 2 descrizioni,
//      2 fasi, 1 riga da confermare con 5,5.
//      Una consegna è numero e giorno; per `S/N` e per i numeri con `?` conta anche la foto: due
//      foto = 2 consegne. Una bolla col suo numero su due foto = 1.
//   2. Unità: lo stesso codice in `cad.` resta un gruppo suo, da 7; 1 codice con più unità. E
//      `pz` e `PZ` non si uniscono.
//   3. Lo stesso codice di un altro fornitore è un altro gruppo; due fornitori senza numero
//      restano due.
//   4. Natura: Minuto a parte anche con lo stesso codice; Prestazione, Nolo e una natura mai
//      vista fuori dalle somme e dentro `conteggio`, che torna col totale delle righe.
//   5. Senza codice (null, vuoto, soli spazi): righe singole, anche con la stessa descrizione.
//   6. Quantità vuota: totale delle altre e `senzaQuantita` 1; tutte vuote → null, mai 0.
//   7. 2.501 righe da 0,1 → 250,1 esatto e 2.501 righe nel gruppo, senza TOP nella domanda.
//      «Arrivato» sulle stesse righe si ferma a 2.000.
//   8. Copia iniziale non fatta → 502 `carichi_non_copiati`; guasti → 502 col loro esito; mai
//      un elenco insieme a un errore, mai la lista al posto del database. Cantiere senza
//      carichi, copia fatta → 200 con zero gruppi.
//   9. Interruttore su `lista` o assente → 409 `materiali_non_disponibili`, 0 letture; valore
//      sbagliato → 502 `archivio_non_configurato`.
//  10. Permesso: modulo spento → 403, 0 domande. Commessa non valida → 400.
//  11. La chiave del fornitore (nel database vero la partita IVA) non è nella risposta.
//  12. Un'azione che le funzioni non conoscono → 400 `payload_incompleto`, campo `azione`: è ciò
//      che la pagina riceve dalle funzioni di prima.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaMagazzino, codiceArticolo } from '../src/magazzino.js';
import { conArchivioCarichi, creaDatabaseCarichi } from '../src/carichi-database.js';
import { creaDatabaseCarichiFinto } from './database-carichi-finto.js';

const TOKEN = 'LLI-SEGN-collaudo-0620';
const FORNITORI = [
  { PartitaIva: 'CHIAVE-ALFA', Nome: 'Alfa Laterizi srl', IdLista: 11 },
  { PartitaIva: 'CHIAVE-BETA', Nome: 'Beta Impianti srl', IdLista: 12 },
  { PartitaIva: 'CHIAVE-UNO', Nome: 'Senza numero uno', IdLista: null },
  { PartitaIva: 'CHIAVE-DUE', Nome: 'Senza numero due', IdLista: null },
];
const riga = (Id, altro = {}) => ({
  Id, Articolo: `Voce ${Id}`, NumeroBolla: `B${Id}`, DataConsegna: '2026-12-01', Quantita: 1, UnitaMisura: 'pz', Natura: 'Materiale', Commessa: 'MNG', Fase: 'Murature',
  Fornitore: 'CHIAVE-ALFA', CodiceArticoloFornitore: `COD${Id}`, IdClient: `foto-${Id}`, StatoAttribuzione: 'Confermato', PrimaDelDatabase: true, ...altro,
});
const AB12 = { CodiceArticoloFornitore: 'AB12' };
const RIGHE = [
  // La consegna più vecchia ha il numero più alto: l'ordine è quello del giorno.
  riga(20, { ...AB12, CodiceArticoloFornitore: 'ab 12', Articolo: 'Blocco vecchio nome', Quantita: 10, DataConsegna: '2026-11-05', NumeroBolla: '100' }),
  riga(3, { ...AB12, Articolo: 'Blocco nuovo nome', Quantita: 0.25, DataConsegna: '2026-12-20', NumeroBolla: '200' }),
  riga(2, { ...AB12, CodiceArticoloFornitore: ' Ab12 ', Articolo: 'Blocco vecchio nome', Quantita: 5.5, DataConsegna: '2026-12-20', NumeroBolla: '200', Fase: 'Impianti', StatoAttribuzione: 'Proposto' }),
  riga(4, { ...AB12, UnitaMisura: 'cad.', Quantita: 7 }),
  riga(5, { ...AB12, Fornitore: 'CHIAVE-BETA', Quantita: 100 }),
  riga(6, { ...AB12, Natura: 'Minuto', Quantita: 1000 }),
  riga(7, { ...AB12, Natura: 'Prestazione', Quantita: 5000 }),
  riga(8, { ...AB12, Natura: 'Nolo', Quantita: 6000 }),
  riga(9, { ...AB12, Natura: 'MaiVista', Quantita: 7000 }),
  riga(10, { CodiceArticoloFornitore: null, Articolo: 'Sabbia', Quantita: 3 }),
  riga(11, { CodiceArticoloFornitore: '', Articolo: 'Sabbia', Quantita: 4 }),
  riga(12, { CodiceArticoloFornitore: ' \u00a0 ', Articolo: 'Sabbia', Quantita: 5 }),
  riga(13, { CodiceArticoloFornitore: 'VUOTA', Quantita: 8 }),
  riga(14, { CodiceArticoloFornitore: 'VUOTA', Quantita: null, StatoAttribuzione: 'Proposto' }),
  riga(15, { CodiceArticoloFornitore: 'TUTTE-VUOTE', Quantita: null }),
  riga(16, { ...AB12, Commessa: 'SNZ2.2', Quantita: 9999 }),
];

function ambiente({ archivio = 'database', righe = RIGHE, fornitori = FORNITORI, moduli = ['magazzino'], db = creaDatabaseCarichiFinto({ righe, fornitori }), interroga = db.interroga } = {}) {
  const letture = [];
  const daLista = nome => async () => { letture.push(nome); return { righe: [], troncato: false }; };
  const liste = conArchivioCarichi({ archivio, liste: { carichi: daLista('carichi') }, database: () => creaDatabaseCarichi({ interroga }) });
  // Chi può leggere lo provano magazzino.test.js e identita.test.js: qui basta il contesto.
  const identita = { verifica: async () => ({ riga: {} }), contestoDi: async () => ({ registrato: true, moduli, firma: 'Persona di prova' }), ultimoUso: async () => {} };
  const mag = creaMagazzino({ identita, liste, token: TOKEN });
  return { db, letture, chiedi: (azione, parametri = { commessa: 'MNG' }) => mag.gestisci({ token: TOKEN, azione, parametri }) };
}
async function materiali(opzioni, commessa = 'MNG') {
  const r = await ambiente(opzioni).chiedi('materiali', { commessa });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  return r.corpo;
}
const trova = (sezione, codice, unita = 'pz', fornitore = 'Alfa Laterizi srl') => sezione.gruppi.find(g => g.codice === codice && g.unita === unita && g.fornitore === fornitore);

test('1: un gruppo somma le sue righe e dice consegne, ultima data, descrizione, fasi e da confermare', async () => {
  const c = await materiali();
  assert.equal(c.materiale.gruppi.length, 5);
  assert.equal(c.minuto.gruppi.length, 1);
  const g = trova(c.materiale, 'AB12');
  const { righe, ...resto } = g;
  assert.deepEqual(resto, {
    fornitore: 'Alfa Laterizi srl', idFornitore: 11, codice: 'AB12', unita: 'pz', altreUnita: ['cad.'], articolo: 'Blocco nuovo nome', descrizioni: 2,
    fasi: ['Impianti', 'Murature'], quantita: 15.75, senzaQuantita: 0, daConfermare: { righe: 1, quantita: 5.5, senzaQuantita: 0 }, consegne: 2, ultima: '2026-12-20',
  });
  assert.deepEqual(righe.map(r => r.id), [3, 2, 20], 'dalla più recente; nello stesso giorno, dall\'ultima registrata');
  assert.deepEqual(righe[2], { id: 20, arrivato: '2026-11-05', articolo: 'Blocco vecchio nome', quantita: 10, bolla: '100', idClient: 'foto-20', fase: 'Murature', daConfermare: false });
});

test('1: stesso numero di bolla in giorni diversi = due consegne', async () => {
  const righe = ['2026-12-01', '2026-12-02'].map((DataConsegna, i) => riga(i + 1, { ...AB12, NumeroBolla: '7', DataConsegna }));
  assert.equal((await materiali({ righe })).materiale.gruppi[0].consegne, 2);
});

test('1: documenti senza numero o illeggibili si distinguono per foto; una bolla su più foto resta una', async () => {
  const consegne = async (...bolle) => {
    const righe = bolle.map(([NumeroBolla, IdClient], i) => riga(i + 1, { ...AB12, NumeroBolla, IdClient }));
    const [g] = (await materiali({ righe })).materiale.gruppi;
    assert.equal(g.quantita, bolle.length);
    return g.consegne;
  };
  assert.equal(await consegne(['S/N', 'foto-a'], ['S/N', 'foto-b']), 2, 'senza numero');
  assert.equal(await consegne(['S/N 01/12/2026', 'foto-a'], ['S/N 01/12/2026', 'foto-b']), 2, 'senza numero, come lo scrive il Magazzino');
  assert.equal(await consegne(['12??/XX', 'foto-a'], ['12??/XX', 'foto-b']), 2, 'cifre illeggibili');
  assert.equal(await consegne(['S/N', 'foto-a'], ['S/N', 'foto-a']), 1, 'due righe dello stesso documento');
  assert.equal(await consegne(['1234/XX', 'foto-a'], ['1234/XX', 'foto-b']), 1, 'una bolla vera su due foto');
});

test('2: unità diverse mai insieme, e si dice quante volte succede', async () => {
  const c = await materiali();
  assert.equal(trova(c.materiale, 'AB12', 'cad.').quantita, 7);
  assert.deepEqual(trova(c.materiale, 'AB12', 'cad.').altreUnita, ['pz']);
  assert.equal(c.materiale.codiciConPiuUnita, 1);
  assert.equal(c.minuto.codiciConPiuUnita, 0);
  assert.deepEqual(trova(c.materiale, 'VUOTA').altreUnita, []);
  const m = await materiali({ righe: [riga(1, AB12), riga(2, { ...AB12, UnitaMisura: 'PZ' })] });
  assert.deepEqual(m.materiale.gruppi.map(g => g.quantita), [1, 1]);
});

test('3: il fornitore è parte della chiave, anche quando non ha un numero', async () => {
  const beta = trova((await materiali()).materiale, 'AB12', 'pz', 'Beta Impianti srl');
  assert.deepEqual([beta.quantita, beta.idFornitore, beta.altreUnita], [100, 12, []]);
  const c = await materiali({ righe: [riga(1, { ...AB12, Fornitore: 'CHIAVE-UNO' }), riga(2, { ...AB12, Fornitore: 'CHIAVE-DUE' }), riga(3, { ...AB12, Fornitore: 'CHIAVE-SPARITA' })] });
  assert.deepEqual(c.materiale.gruppi.map(g => [g.fornitore, g.idFornitore, g.quantita]), [['', 0, 1], ['Senza numero due', 0, 1], ['Senza numero uno', 0, 1]]);
});

test('4: Minuto a parte, Prestazione e Nolo fuori, e il conto delle righe torna', async () => {
  const c = await materiali();
  assert.equal(c.minuto.gruppi[0].quantita, 1000);
  assert.deepEqual(c.conteggio, { totale: 15, materiale: 11, minuto: 1, prestazione: 1, nolo: 1, altre: 1 });
  for (const natura of ['materiale', 'minuto']) {
    const s = c[natura];
    assert.equal(s.gruppi.reduce((n, g) => n + g.righe.length, 0) + s.senzaCodice.length, c.conteggio[natura], `${natura}: nessuna riga persa o doppia`);
  }
  const ids = [c.materiale, c.minuto].flatMap(s => [...s.gruppi.flatMap(g => g.righe), ...s.senzaCodice]).map(r => r.id);
  assert.ok([7, 8, 9, 16].every(id => !ids.includes(id)));
});

test('5: senza codice le righe restano singole, mai unite per descrizione', async () => {
  const { senzaCodice } = (await materiali()).materiale;
  assert.deepEqual(senzaCodice.map(r => [r.id, r.articolo, r.quantita]), [[12, 'Sabbia', 5], [11, 'Sabbia', 4], [10, 'Sabbia', 3]]);
  assert.deepEqual([senzaCodice[2].fornitore, senzaCodice[2].idFornitore, senzaCodice[2].bolla, senzaCodice[2].idClient], ['Alfa Laterizi srl', 11, 'B10', 'foto-10']);
  assert.equal(codiceArticolo(' a b\t1\u00a02 '), 'AB12');
  assert.equal(codiceArticolo('00.12-a'), '00.12-A', 'zeri, punti e trattini restano');
});

test('6: una quantità vuota non vale zero', async () => {
  const { materiale } = await materiali();
  const g = trova(materiale, 'VUOTA');
  assert.deepEqual([g.quantita, g.senzaQuantita, g.righe.length], [8, 1, 2]);
  assert.deepEqual(g.daConfermare, { righe: 1, quantita: null, senzaQuantita: 1 });
  assert.equal(g.righe.find(r => r.id === 14).quantita, null);
  const vuote = trova(materiale, 'TUTTE-VUOTE');
  assert.deepEqual([vuote.quantita, vuote.senzaQuantita], [null, 1]);
});

test('7: oltre 2.000 righe la somma è intera ed esatta; «Arrivato» si ferma', async () => {
  const righe = Array.from({ length: 2501 }, (_, i) => riga(i + 1, { ...AB12, Quantita: 0.1 }));
  const env = ambiente({ righe });
  const { corpo } = await env.chiedi('materiali');
  assert.equal(corpo.materiale.gruppi.length, 1);
  assert.equal(corpo.materiale.gruppi[0].quantita, 250.1);
  assert.equal(corpo.materiale.gruppi[0].righe.length, 2501);
  const [{ testo, parametri }] = env.db.stato.richieste;
  assert.equal(env.db.stato.richieste.length, 1);
  assert.ok(!/\bTOP\b/i.test(testo));
  assert.deepEqual(parametri, { commessa: 'MNG' });
  const arrivato = (await env.chiedi('arrivato')).corpo;
  assert.deepEqual([arrivato.carichi.length, arrivato.troncato], [2000, true]);
});

test('8: copia mancante e database fermo sono errori, mai un elenco vuoto', async () => {
  const guasto = (messaggio, altro) => async () => { throw Object.assign(new Error(messaggio), altro); };
  const casi = [
    ['carichi_non_copiati', { righe: [] }],
    ['carichi_non_copiati', { righe: RIGHE.map(r => ({ ...r, PrimaDelDatabase: false })) }],
    ['carichi_non_copiati', { interroga: async () => ({ righe: [] }) }],
    ['errore_lista', { interroga: guasto('Failed to connect', { code: 'ESOCKET' }) }],
    ['errore_lista', { interroga: guasto('Timeout', { code: 'ETIMEOUT' }) }],
    ['lettura_negata', { interroga: guasto('permission denied', { number: 229 }) }],
    ['lista_non_trovata', { interroga: guasto('Invalid object name', { number: 208 }) }],
    ['campi_mancanti', { db: creaDatabaseCarichiFinto({ righe: RIGHE, fornitori: FORNITORI, senzaColonna: 'CodiceArticoloFornitore' }) }],
  ];
  for (const [esito, opzioni] of casi) {
    const env = ambiente(opzioni);
    const r = await env.chiedi('materiali');
    assert.deepEqual([r.stato, r.corpo.esito, r.corpo.lista], [502, esito, 'carichi']);
    assert.equal('materiale' in r.corpo || 'minuto' in r.corpo, false);
    assert.equal(env.letture.length, 0);
  }
  const vuoto = await materiali({}, 'TN1');
  assert.deepEqual(vuoto.materiale, { gruppi: [], senzaCodice: [], codiciConPiuUnita: 0 });
  assert.equal(vuoto.conteggio.totale, 0);
});

test('9: coi carichi sulla lista l\'azione dice che non è disponibile', async () => {
  for (const archivio of [null, '', 'lista']) {
    const env = ambiente({ archivio });
    const r = await env.chiedi('materiali');
    assert.deepEqual([r.stato, r.corpo], [409, { esito: 'materiali_non_disponibili' }]);
    assert.equal(env.letture.length + env.db.stato.richieste.length, 0);
  }
  const r = await ambiente({ archivio: 'databse' }).chiedi('materiali');
  assert.deepEqual([r.stato, r.corpo.esito], [502, 'archivio_non_configurato']);
});

test('10 e 12: permesso, commessa e azione sconosciuta', async () => {
  const spento = ambiente({ moduli: ['bolle'] });
  assert.deepEqual([(await spento.chiedi('materiali')).stato, spento.db.stato.richieste.length], [403, 0]);
  const env = ambiente();
  assert.deepEqual((await env.chiedi('materiali', { commessa: "MNG' or 1=1" })).corpo, { esito: 'payload_incompleto', campo: 'commessa' });
  assert.deepEqual(await env.chiedi('azioneNuova'), { stato: 400, corpo: { esito: 'payload_incompleto', campo: 'azione' } });
  assert.equal(env.db.stato.richieste.length, 0);
});

test('11: la chiave del fornitore non esce', async () => {
  const testo = JSON.stringify(await materiali());
  assert.ok(testo.includes('Alfa Laterizi srl'));
  assert.ok(!testo.includes('CHIAVE-'));
});
