// La vista «Per materiale» di «Arrivato»: filtri, conti e testi (modules/magazzino/materiali.js e
// materiali-vista.js) sulla risposta vera dell'azione `materiali`. DATI INVENTATI.
//
// PREVISIONE, scritta prima del codice (rossa finché i moduli non ci sono):
//   1. Il conto dell'app è quello del server, gruppo per gruppo: senza filtro, e col filtro acceso
//      confrontato con un server a cui si danno le sole righe di quella fase. Compresi `S/N`, `?`,
//      senza numero, una bolla numerata su due foto, lo stesso numero in due giorni.
//   2. Fase «Murature»: COLLA fa 30 su 2 consegne, ultima 2026-12-20; «Senza fase» si sceglie solo
//      se c'è.
//   3. «anche in sacchi» solo se l'altra riga è in vista: sparisce col filtro che la toglie.
//   4. Quantità vuote: «Totale incompleto: 1 riga senza quantità.»; tutte vuote «Quantità non
//      indicata», mai 0. L'avviso della fase conta le righe: «su 2 righe», «su 1 riga».
//   5. `conteggio.altre` più di 0: mai «Ancora niente di arrivato»; si dice quante righe mancano.
//   6. Funzioni di prima (400, campo `azione`) e 409: stessa frase, «Per data» si apre. Un 400 su un
//      altro campo e ogni altro errore no.
//   7. Unità: plurale da un elenco chiuso, in core/unita.js; sigle, `ore`, `giorni`, `a corpo` come
//      sono.
//   8. Noli e prestazioni mai fra i materiali, nemmeno cercandoli.
//   9. Ricerca: maiuscole, accenti e spazi del codice non contano.
//  10. I testi delle righe passano da scappaHtml; un fornitore senza numero non è un collegamento.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vistaMateriali } from '../src/magazzino.js';
import { righeDalDatabase } from './magazzino-materiali-righe.js';
import { conUnita, nomeUnita, unitaAttaccate } from '../../core/unita.js';
import {
  prepara, filtraMateriali, ricalcola, consegneDi, avvisi, nonDisponibili, fraseVuoto, fraseFuori, SENZA_FASE, SENZA_FILTRI, quandoCorto,
} from '../../modules/magazzino/materiali.js';
import { elencoPc, elencoTelefono, filtriAccesi } from '../../modules/magazzino/materiali-vista.js';
import { numeroDi, fornitoreHtml } from '../../modules/magazzino/fornitori.js';

const RIGHE = [
  // COLLA: due unità, più fasi, una bolla numerata su due foto.
  { Id: 1, Articolo: 'Colla per blocchi', Codice: 'COLLA', Quantita: 20, Unita: 'sacco', Bolla: '100', Giorno: '2026-12-20', Fase: 'Murature', IdClient: 'f1' },
  { Id: 2, Articolo: 'Colla per blocchi', Codice: 'col la', Quantita: 5.5, Unita: 'sacco', Bolla: '100', Giorno: '2026-12-20', Fase: 'Impianti', IdClient: 'f2', Proposto: true },
  { Id: 3, Articolo: 'Colla, sacco da 25 kg', Codice: 'COLLA', Quantita: 10, Unita: 'sacco', Bolla: '90', Giorno: '2026-11-24', Fase: 'Murature', IdClient: 'f3' },
  { Id: 4, Articolo: 'Colla per blocchi', Codice: 'COLLA', Quantita: 1, Unita: 'bancale', Bolla: '101', Giorno: '2026-12-21', Fase: 'Impianti', IdClient: 'f4' },
  { Id: 5, Articolo: 'Colla per blocchi', Codice: 'COLLA', Quantita: 2, Unita: 'sacco', Bolla: '102', Giorno: '2026-12-22', Fase: null, IdClient: 'f5', Proposto: true },
  // Bolle che non si riconoscono dal numero: due foto dello stesso giorno sono due consegne.
  ...['S/N 01/12/2026', '1?3', null].flatMap((Bolla, i) => [1, 2].map(n => (
    { Id: 10 + i * 2 + n, Articolo: 'Rete', Codice: 'RETE', Quantita: 1, Unita: 'm²', Bolla, Giorno: '2026-12-01', Fase: n === 1 ? 'Murature' : 'Impianti', IdClient: `r${i}${n}` }))),
  // Lo stesso numero in due giorni: due consegne.
  ...['2026-12-03', '2026-12-04'].map((Giorno, i) => ({ Id: 26 + i, Articolo: 'Rete', Codice: 'RETE', Quantita: 1, Unita: 'm²', Bolla: '500', Giorno, Fase: 'Murature' })),
  { Id: 20, Articolo: 'Guaina', Codice: 'GUAINA', Quantita: 12, Unita: 'pz', Fase: 'Murature' },
  { Id: 21, Articolo: 'Guaina', Codice: 'GUAINA', Quantita: null, Unita: 'pz', Fase: 'Murature' },
  { Id: 22, Articolo: 'Paraspigoli <b>', Codice: 'PARA', Quantita: null, Unita: 'pz', Fase: 'Impianti', Fornitore: 'BETA' },
  { Id: 23, Articolo: 'Secchi', Codice: 'SEC', Quantita: 20, Unita: 'pz', Natura: 'Minuto', Fornitore: 'NESSUNO' },
  { Id: 24, Articolo: 'Sabbia lavata', Codice: null, Quantita: 12, Unita: 'm³', Fase: 'Murature', Proposto: true, Fornitore: 'BETA' },
  { Id: 25, Articolo: 'Caffettièra', Codice: null, Quantita: 1, Unita: 'pz', Natura: 'Minuto' },
  { Id: 30, Articolo: 'Trabattello', Codice: 'NOLO1', Quantita: 3, Unita: 'giorni', Natura: 'Nolo' },
  { Id: 31, Articolo: 'Trasporto', Codice: 'TRASP', Quantita: 1, Unita: 'viaggio', Natura: 'Prestazione' },
];
const risposta = async (righe = RIGHE) => ({ esito: 'ok', commessa: 'MNG', letto: '2026-12-30T13:40:00Z', ...vistaMateriali(await righeDalDatabase(righe)) });
const pronti = async righe => prepara(await risposta(righe));
const tutti = v => [...v.materiale, ...v.minuto];
const di = (v, codice, unita) => tutti(v).find(g => g.codice === codice && (!unita || g.unita === unita));
const NUMERI = ['articolo', 'descrizioni', 'fasi', 'quantita', 'senzaQuantita', 'daConfermare', 'consegne', 'ultima', 'righe'];
const soloNumeri = g => Object.fromEntries(NUMERI.map(k => [k, g[k]]));

test('1 le consegne e i totali dell\'app sono quelli del server, a filtro spento', async () => {
  const dati = await risposta();
  const gruppi = [...dati.materiale.gruppi, ...dati.minuto.gruppi];
  assert.equal(gruppi.length, 6);
  for (const g of gruppi) assert.deepEqual(soloNumeri(ricalcola(g, g.righe)), soloNumeri(g), g.codice);
  assert.equal(gruppi.find(g => g.codice === 'RETE').consegne, 8);
  assert.equal(gruppi.find(g => g.codice === 'COLLA' && g.unita === 'sacco').consegne, 3);
});

test('1 e a filtro acceso, come se il server avesse solo le righe di quella fase', async () => {
  const dati = await pronti();
  for (const [scelta, fase] of [['Murature', 'Murature'], ['Impianti', 'Impianti'], [SENZA_FASE, null]]) {
    const app = filtraMateriali(dati, { ...SENZA_FILTRI, fase: scelta });
    const server = await risposta(RIGHE.filter(r => (r.Fase ?? null) === fase));
    const chiave = g => `${g.fornitore}|${g.codice}|${g.unita}`;
    const attesi = [...server.materiale.gruppi, ...server.minuto.gruppi];
    assert.ok(attesi.length > 0, scelta);
    assert.deepEqual(tutti(app).map(chiave).sort(), attesi.map(chiave).sort(), scelta);
    for (const s of attesi) assert.deepEqual(soloNumeri(tutti(app).find(g => chiave(g) === chiave(s))), soloNumeri(s), `${scelta} ${s.codice}`);
  }
});

test('2 il filtro della fase ricalcola; «Senza fase» si sceglie solo se c\'è', async () => {
  const dati = await pronti();
  const murature = di(filtraMateriali(dati, { ...SENZA_FILTRI, fase: 'Murature' }), 'COLLA', 'sacco');
  assert.deepEqual([murature.quantita, murature.consegne, murature.ultima, murature.daConfermare.righe], [30, 2, '2026-12-20', 0]);
  const senza = filtraMateriali(dati, { ...SENZA_FILTRI, fase: SENZA_FASE });
  assert.deepEqual([di(senza, 'COLLA', 'sacco').quantita, di(senza, 'COLLA', 'sacco').consegne], [2, 1]);
  assert.ok(dati.fasi.some(f => f.id === SENZA_FASE));
  const piene = await pronti(RIGHE.filter(r => r.Fase));
  assert.ok(!piene.fasi.some(f => f.id === SENZA_FASE));
  // Il filtro non tocca i dati da cui parte.
  assert.equal(di(filtraMateriali(dati, SENZA_FILTRI), 'COLLA', 'sacco').quantita, 37.5);
});

test('2 le consegne raccolgono le righe della stessa bolla, nell\'ordine del server', async () => {
  const dati = await pronti();
  const g = di(filtraMateriali(dati, SENZA_FILTRI), 'COLLA', 'sacco');
  assert.deepEqual(consegneDi(g.righe).map(c => c.map(r => r.id)), [[5], [2, 1], [3]]);
});

test('3 l\'altra unità si dice solo se l\'altra riga è in vista', async () => {
  const dati = await pronti();
  const altra = (f, unita) => di(filtraMateriali(dati, { ...SENZA_FILTRI, ...f }), 'COLLA', unita).altreInVista;
  assert.deepEqual(altra({}, 'sacco'), ['bancale']);
  assert.deepEqual(altra({ fase: 'Impianti' }, 'bancale'), ['sacco']);
  assert.deepEqual(altra({ fase: 'Murature' }, 'sacco'), []);
  // La ricerca trova una descrizione che ha solo la riga in sacchi.
  assert.deepEqual(altra({ cerca: '25 kg' }, 'sacco'), []);
});

test('4 avvisi: prima il totale incompleto, poi la fase, poi l\'altra unità', async () => {
  const v = filtraMateriali(await pronti(), SENZA_FILTRI);
  const testi = (c, u) => avvisi(di(v, c, u)).map(a => a.testo);
  assert.deepEqual(testi('GUAINA'), ['Totale incompleto: 1 riga senza quantità.']);
  assert.deepEqual(testi('PARA'), []);
  assert.deepEqual(testi('COLLA', 'sacco'), ['fase da confermare su 2 righe', 'anche in bancali, su un\'altra riga']);
  const g = { quantita: 3, senzaQuantita: 2, daConfermare: { righe: 1 }, altreInVista: ['sacco', 'pz'] };
  assert.deepEqual(avvisi(g).map(a => a.testo), ['Totale incompleto: 2 righe senza quantità.', 'fase da confermare su 1 riga', 'anche in sacchi e pz, su altre righe']);
});

test('4 una quantità vuota non diventa 0, né sulla riga né aprendola', async () => {
  const v = filtraMateriali(await pronti(), SENZA_FILTRI);
  const aperte = new Set(tutti(v).map(g => g.chiave));
  for (const html of [elencoPc(v, { commessa: 'MNG', aperte }), elencoTelefono(v, { commessa: 'MNG', aperte })]) {
    assert.match(html, /Quantità non indicata/);
    assert.doesNotMatch(html, />0 pz/);
    assert.match(html, /Totale incompleto: 1 riga senza quantità\./);
  }
});

test('5 nature che non si conoscono: si dicono, e «niente di arrivato» non si scrive', async () => {
  const strana = { Id: 40, Articolo: 'Cosa', Codice: 'X', Quantita: 1, Unita: 'pz', Natura: 'MaiVista' };
  const sola = await pronti([strana]);
  assert.equal(sola.totale, 0);
  assert.doesNotMatch(fraseVuoto(sola.conteggio), /Ancora niente/);
  assert.match(fraseVuoto(sola.conteggio), /«Per data»/);
  const insieme = await pronti([...RIGHE, strana, { ...strana, Id: 41 }]);
  assert.match(fraseFuori(insieme.conteggio), /^2 righe fuori dai totali/);
  assert.match(fraseFuori(sola.conteggio), /^1 riga fuori dai totali/);
  assert.equal(fraseFuori((await pronti()).conteggio), '');
  assert.equal(fraseVuoto((await pronti([])).conteggio), 'Ancora niente di arrivato in questo cantiere.');
  assert.match(fraseVuoto((await pronti(RIGHE.filter(r => r.Id >= 30))).conteggio), /finora solo trasporti, lavorazioni o noleggi/);
});

test('6 funzioni di prima e carichi sulla lista: la stessa frase; gli altri errori no', async () => {
  assert.equal(nonDisponibili({ caso: 'materiali_non_disponibili', stato: 409 }), true);
  assert.equal(nonDisponibili({ caso: 'payload_incompleto', stato: 400, campo: 'azione' }), true);
  for (const err of [{ caso: 'payload_incompleto', campo: 'commessa' }, { caso: 'payload_incompleto' }, { caso: 'rete' }, { caso: 'carichi_non_copiati' }, null]) assert.equal(nonDisponibili(err), false);
});

test('7 le unità: plurale da un elenco chiuso, il resto com\'è', () => {
  const casi = [[140, 'sacco', '140 sacchi'], [1, 'bancale', '1 bancale'], [64, 'bancale', '64 bancali'], [0.5, 'sacco', '0,5 sacchi'], [2, 'viaggio', '2 viaggi'], [3, 'confezione', '3 confezioni'],
    [2, 'ora', '2 ore'], [2, 'giorno', '2 giorni'], [5, 'ore', '5 ore'], [5, 'giorni', '5 giorni'], [1, 'a corpo', '1 a corpo'], [2, 'a corpo', '2 a corpo'], [240, 'm²', '240 m²'], [12, 'pz', '12 pz'],
    [1500, 'cad.', '1.500 cad.'], [3, 'scatole', '3 scatole'], [4, '', '4']];
  for (const [n, u, atteso] of casi) assert.equal(conUnita(n, u).replace(/\u00a0/g, ' '), atteso);
  assert.equal(conUnita(null, 'sacco'), 'Quantità non indicata');
  // Nella descrizione il numero non si stacca dalla sua unità; il resto va a capo come sempre.
  assert.equal(unitaAttaccate('Lastra 1200 × 3000 mm, spessore 13 mm'), 'Lastra 1200\u00a0×\u00a03000\u00a0mm, spessore 13\u00a0mm');
  assert.equal(unitaAttaccate('Rotolo 25 M² da 4 KG'), 'Rotolo 25\u00a0M² da 4\u00a0KG');
  assert.equal(unitaAttaccate('Trave 8 x 12 x 400 cm'), 'Trave 8\u00a0x\u00a012\u00a0x\u00a0400\u00a0cm');
  for (const x of ['Tubo 20 multistrato', 'Tipo 3 x interni', 'Blocchi 30 color grigio', 'Classe 2 lastre', '13mm']) assert.equal(unitaAttaccate(x), x);
  assert.deepEqual([nomeUnita('sacco'), nomeUnita('pz'), nomeUnita('constructor')], ['sacchi', 'pz', 'constructor']);
});

test('8 noli e prestazioni mai fra i materiali, nemmeno cercandoli', async () => {
  const dati = await pronti();
  const v = filtraMateriali(dati, SENZA_FILTRI);
  assert.deepEqual([v.materiale.length, v.minuto.length, v.senzaCodice.materiale.length, v.senzaCodice.minuto.length, v.viste, dati.totale], [5, 1, 1, 1, 8, 8]);
  for (const cerca of ['trabattello', 'NOLO1', 'trasporto']) assert.equal(filtraMateriali(dati, { ...SENZA_FILTRI, cerca }).viste, 0);
  for (const html of [elencoPc(v, { commessa: 'MNG' }), elencoTelefono(v, { commessa: 'MNG' })]) assert.doesNotMatch(html, /Trabattello|Trasporto/);
});

test('9 la ricerca: accenti, maiuscole e spazi del codice non contano; coi filtri si somma', async () => {
  const dati = await pronti();
  const quanti = f => filtraMateriali(dati, { ...SENZA_FILTRI, ...f }).viste;
  assert.deepEqual([quanti({ cerca: 'CAFFETTIERA' }), quanti({ cerca: ' col la ' }), quanti({ cerca: 'colla' }), quanti({ cerca: 'mai' })], [1, 2, 2, 0]);
  const beta = dati.fornitori.find(f => f.nome === 'Beta Impianti srl').id;
  assert.deepEqual([quanti({ fornitore: beta }), quanti({ fornitore: beta, fase: 'Murature' }), quanti({ fornitore: beta, cerca: 'colla' })], [2, 1, 0]);
  assert.ok(dati.fornitori.some(f => f.nome === 'Fornitore non indicato'));
});

test('10 i testi si scappano, e il fornitore senza numero non si apre', async () => {
  const v = filtraMateriali(await pronti(), SENZA_FILTRI);
  for (const html of [elencoPc(v, { commessa: 'MNG' }), elencoTelefono(v, { commessa: 'MNG' })]) {
    assert.doesNotMatch(html, /Paraspigoli <b>/);
    assert.match(html, /Paraspigoli &lt;b&gt;/);
    assert.match(html, /Fornitore non indicato/);
    assert.doesNotMatch(html, /Fornitore non indicato ›/);
    assert.doesNotMatch(html, /CHIAVE-/);
  }
});

test('10 il filtro acceso si legge e si toglie da solo', async () => {
  const dati = await pronti();
  const beta = dati.fornitori.find(f => f.nome === 'Beta Impianti srl').id;
  const html = filtriAccesi(dati, { ...SENZA_FILTRI, fase: 'Murature', fornitore: beta }, { viste: 1 });
  assert.match(html, /quantità, consegne e date contano le sue righe\./);
  assert.match(html, /data-togli="fase"/);
  assert.match(html, /data-togli="fornitore"/);
  assert.match(html, /1 di 8 materiali/);
  assert.equal(filtriAccesi(dati, SENZA_FILTRI, { viste: 8 }), '');
  assert.match(filtriAccesi(dati, { ...SENZA_FILTRI, fase: SENZA_FASE }, { viste: 1 }), /Solo le righe senza fase/);
});

test('10 l\'anno si scrive solo se non è quello in corso', () => {
  assert.deepEqual([quandoCorto('2026-12-22', '2026'), quandoCorto('2026-12-22', '2027'), quandoCorto('', '2026')], ['22/12', '22/12/2026', '']);
});

// Ritocchi del Designer (30/12/2026 16:02), dalla 0.85.0.
const SCIOLTE = [
  { Id: 41, Articolo: 'Chiodi', Codice: null, Quantita: 1, Unita: 'pz', Bolla: '74/26', Giorno: '2026-11-25', IdClient: 'SenzaFoto-1' },
  { Id: 42, Articolo: 'Viti', Codice: null, Quantita: 1, Unita: 'pz', Bolla: 'S/N 24/11/2026', Giorno: '2026-11-24', Fase: 'Murature', IdClient: 'SenzaFoto-2' },
  { Id: 43, Articolo: 'Rete', Codice: 'RETE', Quantita: 1, Unita: 'm²', Bolla: 's/n 24/11/2026', Giorno: '2026-11-24', Fase: 'Murature', Proposto: true, IdClient: 'SenzaFoto-3' },
];
test('11 la fase che manca si dice, e una bolla S/N è «senza numero»', async () => {
  const dati = prepara(vistaMateriali(await righeDalDatabase(SCIOLTE)));
  const v = filtraMateriali(dati, SENZA_FILTRI);
  const nudo = h => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  const pc = nudo(elencoPc(v, { commessa: 'MNG', aperte: new Set() }));
  const tel = nudo(elencoTelefono(v, { commessa: 'MNG', aperte: new Set() }));
  assert.match(pc, /Senza fase/);
  assert.match(tel, /· senza fase · /);
  assert.doesNotMatch(pc + tel, /s\/n/i);
  assert.match(tel, /senza numero · senza foto/);
  assert.match(pc, /senza numero/);
  assert.equal(numeroDi('S/N 24/11/2026'), 'senza numero');
  assert.equal(numeroDi('SN/12'), 'n.\u00a0SN/12');
});
test('12 riga aperta da PC: la fase da confermare sta sotto la fase, senza punto', async () => {
  const dati = prepara(vistaMateriali(await righeDalDatabase(SCIOLTE)));
  const g = dati.materiale[0];
  const pc = elencoPc(filtraMateriali(dati, SENZA_FILTRI), { commessa: 'MNG', aperte: new Set([g.chiave]) });
  const cella = /<table class="mg-arr-articoli mg-mat-righe">.*?<tbody>.*<td>([^·]*?)<span class="mg-mat-avviso">fase da confermare<\/span><\/td><\/tr><\/tbody>/s.exec(pc);
  assert.ok(cella, 'fase, poi l\'avviso, senza «·»');
});
test('13 la freccia del fornitore non va a capo da sola', () => {
  assert.match(fornitoreHtml('MNG', 'Alfa Laterizi srl', 41), /srl\u00a0›<\/a>$/);
});
