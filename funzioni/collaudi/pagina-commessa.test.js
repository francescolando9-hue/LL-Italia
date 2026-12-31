// Pagina «Commessa» (0.84.0): che cosa scrive nei riquadri e chi ci arriva. Dati inventati.
//
// PREVISIONE, scritta prima del codice.
//   1. Il codice apre la pagina solo con almeno due moduli fra Segnalazioni, Magazzino, Stato fatture,
//      SAL e Foto, su un dispositivo registrato e per un cantiere dell'elenco; altrimenti porta dove portava.
//   2. Segnalazioni: solo le aperte di quel cantiere, prima le più ferme; rossa da 7 giorni, gialla da 3,
//      sotto niente pillola; «tocca a te» in evidenza.
//   3. Ordini: il fornitore al posto del cantiere; in fondo quanti dei nascosti hanno la consegna passata.
//   4. Bolle: solo arrivate e in lavorazione, dalla più vecchia; le scartate e le registrate no.
//   5. Fatture: il fornitore nel titolo, prima le scadute, la stessa fattura una volta sola.
//   6. Fatture, arrivi e SAL non dicono mai quante altre: «e altre», «e altri».
//   7. SAL: solo del cantiere e solo partiti; con l'elenco tagliato non si dice «nessuno».
//      Chi non supervisiona legge che non ce n'è di girati a lui.
//   Dalla 0.85.0 (Designer, 30/12/2026): una riga che non si apre dice perché; «senza consegna prevista» se i nascosti
//      sono tutti così; elenco tagliato e tutto in vista: «sono i più recenti»; le foto per data di scatto, da tutte le parti.
//   8. Foto: le ultime quattro, senza video, dalla più recente; se la prima parte dell'elenco è di video si legge oltre.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// Le Segnalazioni e il visore delle foto toccano `window` quando si caricano.
globalThis.window = globalThis.window || { addEventListener() {}, dispatchEvent() {} };
globalThis.document = globalThis.document || { addEventListener() {}, getElementById: () => null, querySelector: () => null };
const memoria = new Map();
globalThis.localStorage = { getItem: k => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, String(v)), removeItem: k => memoria.delete(k) };

const {
  righeSegnalazioni, righeOrdini, righeBolle, righeFatture, righeArrivi, righeSalDi, ultimeFoto, leggiUltimeFoto, unisciFatture,
} = await import('../../modules/pagine/dati-commessa.js');
const { righeHtml } = await import('../../modules/pagine/riquadri.js');
const { paginaCommessa, moduliCommessa, moduloDelCantiere } = await import('../../core/pagina-commessa.js');
const { commesseCollegate } = await import('../../modules/stato-fatture/servizio.js');
const { commessaCollegata } = await import('../../modules/sal/registri.js');
const { genitoreDi } = await import('../../core/router.js');

const OGGI = '2026-12-30';
const ADESSO = new Date(2026, 11, 30, 14, 40);
const pulito = x => String(x).replace(/\u00a0/g, ' ');
const parola = m => (typeof m === 'string' ? m : m.testo);
const piano = r => [r.titolo, r.cosa, r.meta.map(parola).join(' · '), r.pillola || ''].map(pulito);
const testoDi = html => pulito(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function conAccesso(stato, prova) {
  memoria.set('llitalia.accesso', JSON.stringify(stato));
  try { return prova(); } finally { memoria.delete('llitalia.accesso'); }
}
const persona = (moduli, statoFatture = false) => ({ registrato: true, persona: { id: 'p', firma: 'Prova' }, moduli, statoFatture });

test('1: chi arriva alla pagina, e dove porta il codice agli altri', () => {
  const vede = (stato, codice = 'SNZ2.2') => conAccesso(stato, () => paginaCommessa(codice));
  assert.equal(vede(persona(['segnalazioni', 'magazzino'])), '#/commessa/SNZ2.2');
  assert.equal(vede(persona(['foto', 'sal'])), '#/commessa/SNZ2.2');
  assert.equal(vede(persona(['foto'], true)), '#/commessa/SNZ2.2');
  assert.equal(vede(persona(['magazzino'])), '');
  assert.equal(vede(persona([], true)), '');
  assert.equal(vede(persona(['bolle', 'decisioni', 'magazzino'])), '', 'gli altri moduli non contano');
  assert.equal(vede(persona(['segnalazioni', 'magazzino']), 'UFF'), '', 'non è un cantiere dell\'elenco');
  assert.equal(vede(persona(['segnalazioni', 'magazzino']), ''), '');
  assert.equal(vede({ ...persona(['segnalazioni', 'magazzino']), registrato: false }), '');
  assert.deepEqual(conAccesso(persona(['foto', 'sal', 'magazzino', 'segnalazioni'], true), moduliCommessa), ['segnalazioni', 'magazzino', 'stato-fatture', 'sal', 'foto']);

  const due = persona(['magazzino'], true);
  const una = persona([], true);
  assert.match(conAccesso(due, () => commesseCollegate('MNG, UFF', 'x')), /^<a class="x" href="#\/commessa\/MNG">MNG.*<\/a>, UFF$/);
  assert.match(conAccesso(una, () => commesseCollegate('MNG', 'x')), /href="#\/stato-fatture\?cantiere=MNG"/);
  assert.match(conAccesso(persona(['sal', 'foto']), () => commessaCollegata('MNG', 'emessi')), /href="#\/commessa\/MNG"/);
  assert.match(conAccesso(persona(['sal']), () => commessaCollegata('MNG', 'storico')), /href="#\/sal\/storico\?cantiere=MNG"/);
  assert.match(conAccesso(persona(['sal', 'foto']), () => commessaCollegata('XYZ', 'emessi')), /href="#\/sal\/emessi\?cantiere=XYZ"/);

  assert.deepEqual(['segnalazioni', 'magazzino', 'stato-fatture', 'sal', 'foto'].map(m => moduloDelCantiere(m, 'MNG')),
    ['#/segnalazioni/cantiere?c=MNG', '#/magazzino/MNG/fornitori', '#/stato-fatture?cantiere=MNG', '#/sal/emessi?cantiere=MNG', '#/foto/ultime?c=MNG']);
  assert.equal(genitoreDi('#/commessa/SNZ2.2'), '#/home');
});

const segn = (id, titolo, giorno, x = {}) => ({
  id: 1, idSegnalazione: id, commessa: 'SNZ2.2', stato: 'Aperta', ambito: 'Alloggio', unita: '2B', titolo, toccaA: 'Operaio Due', apertaIl: '20261101080000', ultimoIntervento: `${giorno}080000`, ...x,
});
test('2: le segnalazioni aperte', () => {
  const r = righeSegnalazioni([
    segn('d', 'Di ieri', '20261229', { ambito: 'ParteComune', unita: '', parteComune: '', toccaA: 'Prova' }),
    segn('b', 'Da quattro', '20261226', { unita: '7A' }), segn('a', 'Da dodici', '20261218'), segn('s', 'Da sette', '20261223'),
    segn('x', 'Chiusa', '20261201', { stato: 'Chiusa' }), segn('y', 'Altro cantiere', '20261201', { commessa: 'MAR' }),
    segn('t', 'Da tre', '20261227'), segn('u', 'Da due', '20261228'),
  ], 'SNZ2.2', 'Prova', ADESSO);
  assert.deepEqual(r.righe.map(piano), [
    ['Da dodici', '', 'alloggio 2B · tocca a Operaio Due', 'ferma da 12 giorni'],
    ['Da sette', '', 'alloggio 2B · tocca a Operaio Due', 'ferma da 7 giorni'],
    ['Da quattro', '', 'alloggio 7A · tocca a Operaio Due', 'ferma da 4 giorni'],
    ['Da tre', '', 'alloggio 2B · tocca a Operaio Due', 'ferma da 3 giorni'],
    ['Da due', '', 'alloggio 2B · tocca a Operaio Due', ''],
    ['Di ieri', '', 'parti comuni · tocca a te', ''],
  ]);
  assert.deepEqual(r.righe.map(x => x.tono || ''), ['rosso', 'rosso', 'attesa', 'attesa', '', '']);
  assert.equal(r.righe[5].meta[1].forte, true);
  assert.equal(r.righe[0].href, '#/segnalazioni/scheda?id=a');
  assert.equal(r.quanti, 6);
  assert.match(testoDi(righeHtml(r)), /e altre 3$/);
  assert.match(righeHtml({ ...r, righe: r.righe.slice(5) }), /<b>tocca a te<\/b>/);
  assert.equal(righeSegnalazioni([], 'SNZ2.2', 'Prova', ADESSO).vuoto, 'Nessuna segnalazione aperta.');
});

const pezzo = (articolo, ordinata = 10, arrivata = 0) => ({ articolo, unita: 'pz', ordinata, arrivata, manca: ordinata - arrivata });
// Come risponde il server a chi chiede un cantiere: l'ordine non ripete la commessa.
const ordine = (id, consegnaPrevista, x = {}) => ({ id, numero: `ORD${id}`, fornitore: 'Fornitore Alfa', idFornitore: 41, data: '2026-12-02', consegnaPrevista, righe: [pezzo('Tubo, 25 mm')], ...x });
test('3: gli ordini, col fornitore e le eccezioni nascoste', () => {
  const tardi = [1, 2, 3, 4].map(n => ordine(n, `2026-12-1${n}`));
  const r = righeOrdini({ ordini: [ordine(9, '2027-01-12'), ...tardi, ordine(8, '', { fornitore: '' })] }, 'SNZ2.2', OGGI);
  assert.deepEqual(piano(r.righe[0]), ['Ordine del 02/12 · n. ORD1', 'Tubo, 25 mm', 'Fornitore Alfa · consegna prevista 11/12', 'Passata']);
  assert.deepEqual(piano(r.righe[5]), ['Ordine del 02/12 · n. ORD8', 'Tubo, 25 mm', 'fornitore non indicato · senza consegna prevista', '']);
  assert.equal(r.righe[0].href, '#/magazzino/SNZ2.2/ordini?ordine=1');
  assert.equal(r.quanti, 6);
  assert.match(testoDi(righeHtml(r)), /e altri 3, uno con consegna prevista passata$/);
  const coda = ordini => testoDi(righeHtml(righeOrdini({ ordini }, 'SNZ2.2', OGGI))).replace(/^.*(?=e (?:altri|un altro))/, '');
  assert.equal(coda([...tardi, ordine(5, '2026-12-15')]), 'e altri 2, tutti con consegna prevista passata');
  assert.equal(coda([...tardi, ordine(5, '2026-12-15'), ordine(9, '')]), 'e altri 3, 2 con consegna prevista passata');
  assert.equal(coda(tardi), 'e un altro, con consegna prevista passata');
  assert.equal(coda([...tardi.slice(0, 3), ordine(9, '')]), 'e un altro, senza consegna prevista');
  assert.equal(coda([...tardi.slice(0, 3), ordine(8, ''), ordine(9, '')]), 'e altri 2, senza consegna prevista');
  assert.equal(coda([...tardi.slice(0, 3), ordine(8, '2027-01-12'), ordine(9, '')]), 'e altri 2', 'uno la consegna ce l\'ha');
  assert.equal(righeOrdini({ ordini: [] }, 'SNZ2.2', OGGI).vuoto, 'Nessun ordine aperto per questo cantiere.');
  // Elenco tagliato: quanti siano in tutto non si sa, e non si dice.
  assert.match(testoDi(righeHtml(righeOrdini({ ordini: tardi, troncato: true }, 'SNZ2.2', OGGI))), /e altri$/);
});

test('4: le bolle da registrare', () => {
  const b = (id, stato, scattata, da = 'Operaio Uno') => ({ id, idClient: `K${id}`, stato, scattata, da });
  const r = righeBolle({ bolle: [
    b(1, 'Nuova', '2026-12-29T08:14:00Z', 'Operaio Due'), b(2, 'Proposta', '2026-12-28T15:05:00Z'), b(3, 'Lavorata', '2026-12-01T08:00:00Z'),
    b(4, 'Scartata', '2026-12-01T08:00:00Z'), b(5, 'Annullata', '2026-12-01T08:00:00Z'), b(6, '', '2026-12-01T08:00:00Z'), b(7, 'Nuova', '2025-11-08T08:00:00Z', ''),
  ] }, 'SNZ2.2', OGGI);
  assert.deepEqual(r.righe.map(piano), [
    ['Bolla dell\'08/11/2025 alle 09:00', '', '', 'Arrivata'],
    ['Bolla del 28/12 alle 16:05', '', 'mandata da Operaio Uno', 'In lavorazione'],
    ['Bolla del 29/12 alle 09:14', '', 'mandata da Operaio Due', 'Arrivata'],
  ]);
  assert.equal(r.righe[1].href, '#/magazzino/SNZ2.2/bolle?bolla=2');
  assert.equal(r.quanti, 3);
  assert.match(righeHtml(r), /<svg/, 'il segno dello stato');
  assert.equal(righeBolle({ bolle: [b(3, 'Lavorata', '2026-12-01T08:00:00Z')] }, 'SNZ2.2', OGGI).vuoto, 'Nessuna bolla da registrare.');
  const una = righeBolle({ bolle: [b(1, 'Nuova', '2026-12-29T08:14:00Z')], troncato: true }, 'SNZ2.2', OGGI);
  assert.equal(una.quanti, null);
  assert.match(testoDi(righeHtml(una)), /sono le più recenti$/, 'di altre non si sa: non «e altre»');
  const quattro = righeBolle({ bolle: [1, 2, 3, 4].map(n => b(n, 'Nuova', '2026-12-29T08:14:00Z')), troncato: true }, 'SNZ2.2', OGGI);
  assert.match(testoDi(righeHtml(quattro)), /e altre$/, 'una è nascosta: ce ne sono altre');
  // Elenco tagliato: delle più vecchie non si sa, e non si dice che non ce n'è nessuna.
  assert.equal(righeBolle({ bolle: [b(3, 'Lavorata', '2026-12-01T08:00:00Z')], troncato: true }, 'SNZ2.2', OGGI).vuoto, 'Nessuna bolla da registrare fra le più recenti.');
});

const fattura = (id, stato, data, x = {}) => ({ id, numero: `F${id}`, stato, data, fornitore: 'Fornitore Beta', commessa: 'MAR', commesse: 'MAR, SNZ2.2', scadenza: '2026-11-30', fattura: '', ...x });
test('5: le fatture da pagare, senza doppioni e senza dire quante', () => {
  const scaduta = fattura(1, 'Scaduta', '2026-10-31', { fattura: 'https://esempio.sharepoint.invalid/a.pdf' });
  const dati = unisciFatture({ righe: [scaduta], continua: '' }, { righe: [fattura(2, 'Da pagare', '2026-11-28'), scaduta, fattura(3, 'Da pagare', '2026-11-25'), fattura(4, 'Da pagare', '2026-11-20')], continua: '' });
  assert.equal(dati.righe.length, 4, 'la scaduta arriva da tutte e due le letture');
  const r = righeFatture(dati, OGGI);
  assert.deepEqual(r.righe.slice(0, 2).map(piano), [
    ['Fornitore Beta', '', 'n. F1 · del 31/10 · scaduta il 30/11', 'Scaduta'],
    ['Fornitore Beta', '', 'n. F2 · del 28/11 · senza copia', 'Da pagare'],
  ]);
  assert.deepEqual([r.righe[0].href, r.righe[0].fuori, r.righe[1].href], ['https://esempio.sharepoint.invalid/a.pdf', true, '']);
  assert.match(testoDi(righeHtml(r)), /e altre Le fatture si aprono solo dalla rete dell'ufficio\.$/, 'mai quante');
  assert.equal(piano(righeFatture({ righe: [fattura(5, 'Da pagare', '', { fornitore: '', numero: '' })] }, OGGI).righe[0]).join('|'), 'Fornitore non indicato||senza numero · senza copia|Da pagare');
  assert.equal(righeFatture({ righe: [] }, OGGI).vuoto, 'Nessuna fattura da pagare.');
  // Tre in vista e l'elenco che continua: ce ne sono altre.
  assert.match(testoDi(righeHtml(righeFatture(unisciFatture({ righe: [], continua: '' }, { righe: [2, 3, 4].map(n => fattura(n, 'Da pagare', '2026-11-20')), continua: 'x' }), OGGI))), /e altre$/);
  assert.doesNotMatch(testoDi(righeHtml(righeFatture({ righe: [2, 3, 4].map(n => fattura(n, 'Da pagare', '2026-11-20')), continua: '' }, OGGI))), /e altr/);
  // La ricerca ha guardato solo il cantiere principale (la lista ha rifiutato l'altro filtro): si dice.
  const una = { righe: [], continua: '' };
  assert.equal(unisciFatture({ ...una, soloPrincipale: false }, { ...una, soloPrincipale: false }).soloPrincipale, false);
  assert.equal(unisciFatture({ ...una, soloPrincipale: false }, { ...una, soloPrincipale: true }).soloPrincipale, true);
  assert.equal(unisciFatture(una, una).soloPrincipale, true, 'le funzioni di prima non lo dicono: guardano solo lì');
});

test('6: gli arrivi, col fornitore e senza dire quanti', () => {
  const c = (id, x = {}) => ({ id, fornitore: 'Fornitore Alfa', idFornitore: 41, natura: 'Materiale', unita: 'sacco', quantita: 60, articolo: 'Colla', arrivato: `2026-12-1${id}`, bolla: `10${id}`, idClient: `K${id}`, ...x });
  const carichi = [c(1), c(2, { idClient: 'SenzaFoto-2' }), c(3), c(4), c(5, { natura: 'Nolo' })];
  const r = righeArrivi({ carichi }, 'SNZ2.2', OGGI, { bolle: [{ id: 504, idClient: 'K4' }], nonLette: [], troncate: [] });
  assert.deepEqual(piano(r.righe[0]), ['Bolla n. 104', 'Colla, 60 sacchi', 'Fornitore Alfa · arrivata il 14/12', '']);
  assert.deepEqual(r.righe.map(x => x.href), ['#/magazzino/SNZ2.2/bolle?bolla=504', '', '', '']);
  const perche = x => x.righe.map(y => (y.href ? '' : pulito(parola(y.meta.at(-1)))));
  assert.deepEqual(perche(r), ['', 'foto non trovata', 'senza foto', 'foto non trovata']);
  assert.deepEqual(perche(righeArrivi({ carichi }, 'SNZ2.2', OGGI, { bolle: [], nonLette: ['SNZ2.2'], troncate: [] })), ['foto non lette adesso', 'foto non lette adesso', 'senza foto', 'foto non lette adesso']);
  assert.equal(perche(righeArrivi({ carichi }, 'SNZ2.2', OGGI, { bolle: [], nonLette: [], troncate: ['SNZ2.2'] }))[0], 'foto non trovata fra le più recenti');
  assert.match(testoDi(righeHtml(r)), /e altre$/);
  assert.equal(righeArrivi({ carichi: [] }, 'SNZ2.2', OGGI).vuoto, 'Nessun materiale ancora registrato in questo cantiere.');
  assert.equal(righeArrivi({ carichi: [c(5, { natura: 'Nolo' })] }, 'SNZ2.2', OGGI).vuoto, 'Nessun materiale arrivato in questo cantiere: finora solo trasporti, lavorazioni o noleggi.');
});

test('7: i SAL emessi del cantiere', () => {
  const s = (id, x = {}) => ({ id, fornitore: `Fornitore ${id}`, commessa: 'SNZ2.2', numero: 4, serie: '', data: '2026-12-05T12:00:00Z', ...x });
  const pronto = s('p', { pdf: 'x', invio: { a: 'A: prova@esempio.invalid', esito: '' } });
  const r = righeSalDi({ sal: [s('c', { data: '2026-11-08T12:00:00Z', numero: 2 }), s('a'), s('m', { commessa: 'MAR' }), s('b'), s('d', { data: '2026-11-01T12:00:00Z', numero: null, serie: 'Extra' }), pronto], invioAttivo: true }, 'SNZ2.2', OGGI);
  assert.deepEqual(r.righe.map(piano), [
    ['Fornitore a', '', 'SAL n. 4 · emesso il 05/12', ''], ['Fornitore b', '', 'SAL n. 4 · emesso il 05/12', ''],
    ['Fornitore c', '', 'SAL n. 2 · emesso l\'08/11', ''], ['Fornitore d', '', 'SAL · Extra · emesso il 01/11', ''],
  ]);
  assert.equal(r.righe[0].href, '#/sal/emesso?id=a');
  assert.match(testoDi(righeHtml(r)), /e altri$/);
  assert.equal(righeSalDi({ sal: [s('m', { commessa: 'MAR' })] }, 'SNZ2.2', OGGI).vuoto, 'Nessun SAL emesso.');
  assert.equal(righeSalDi({ sal: [s('m', { commessa: 'MAR' })], troncato: true }, 'SNZ2.2', OGGI).vuoto, 'Nessun SAL di questo cantiere fra i più recenti.');
  for (const troncato of [false, true]) assert.equal(righeSalDi({ sal: [], supervisiona: false, troncato }, 'SNZ2.2', OGGI).vuoto, 'Nessun SAL emesso di questo cantiere girato a te.');
  assert.equal(righeSalDi({ sal: [], supervisiona: true }, 'SNZ2.2', OGGI).vuoto, 'Nessun SAL emesso.');
  assert.deepEqual([false, true].map(supervisiona => righeSalDi({ sal: [], supervisiona }, 'SNZ2.2', OGGI).titolo), ['I tuoi SAL', undefined]);
  // Elenco tagliato: tutto in vista, e di altri non si sa.
  assert.match(testoDi(righeHtml(righeSalDi({ sal: [s('a')], troncato: true }, 'SNZ2.2', OGGI))), /sono i più recenti$/);
  assert.equal(r.apre, undefined);
  // Un SAL del cantiere non ancora partito non è una riga, ma c'è: «Nessun SAL» non sarebbe vero.
  for (const troncato of [false, true]) {
    const fermo = righeSalDi({ sal: [pronto, s('m', { commessa: 'MAR' })], invioAttivo: true, troncato }, 'SNZ2.2', OGGI);
    assert.deepEqual([fermo.righe.length, fermo.vuoto, fermo.apre], [0, 'Ci sono SAL di questo cantiere non ancora inviati.', '#/sal'], 'lo Storico li nasconde: si apre «Da fare»');
  }
  assert.equal(righeSalDi({ sal: [{ ...pronto, commessa: 'MAR' }], invioAttivo: true }, 'SNZ2.2', OGGI).vuoto, 'Nessun SAL emesso.', 'il non partito è di un altro cantiere');
});

test('8: le ultime foto', () => {
  const f = (n, x = {}) => ({ idClient: `f${n}`, genere: 'foto', fase: 'non-in-elenco', operatore: 'Operaio Uno', dataScatto: `202612${20 + n}152000`, ...x });
  const foto = ultimeFoto({ righe: [f(1), f(6), f(9, { genere: 'video' }), f(2), f(5), f(3), f(4, { fase: '', dataScatto: '20251231080000' })] }, OGGI);
  assert.deepEqual(foto.map(x => [x.nome, x.titolo, x.quando]), [
    ['f6', 'non-in-elenco', '26/12 alle 15:20'], ['f5', 'non-in-elenco', '25/12 alle 15:20'],
    ['f3', 'non-in-elenco', '23/12 alle 15:20'], ['f2', 'non-in-elenco', '22/12 alle 15:20'],
  ]);
  assert.deepEqual(ultimeFoto({ righe: [f(4, { fase: '', dataScatto: '20251231080000' })] }, OGGI).map(x => [x.titolo, x.quando]), [['Fase non indicata', '31/12/2025 alle 08:00']]);
});

test('8: le foto oltre la prima parte dell\'elenco', async () => {
  const video = n => ({ idClient: `v${n}`, genere: 'video', dataScatto: '20261229120000' });
  const foto = n => ({ idClient: `f${n}`, genere: 'foto', dataScatto: '20261226120000' });
  const finta = tutte => { const chiesti = []; return { chiesti, chiedi: async da => { chiesti.push(da); return { totale: tutte.length, righe: tutte.slice(da, da + 30), giorni: 7 }; } }; };
  const nove = n => Array.from({ length: n }, (_, i) => i);
  const a = finta([...nove(29).map(video), ...nove(6).map(foto)]);
  assert.equal(ultimeFoto(await leggiUltimeFoto(a.chiedi), OGGI).length, 4);
  assert.deepEqual(a.chiesti, [0, 30]);
  // Quaranta foto vecchie caricate insieme, e lo scatto di oggi arrivato prima: sta nella seconda parte, ma va per primo.
  const b = finta([...nove(40).map(foto), { idClient: 'oggi', genere: 'foto', dataScatto: '20261230120000' }]);
  assert.equal(ultimeFoto(await leggiUltimeFoto(b.chiedi), OGGI)[0].nome, 'oggi');
  assert.deepEqual(b.chiesti, [0, 30], 'tutte le parti');
  const tante = finta(nove(400).map(foto));
  assert.equal((await leggiUltimeFoto(tante.chiedi)).righe.length, 300);
  assert.deepEqual(tante.chiesti, nove(10).map(n => n * 30), 'dieci parti e non di più');
  // Una foto arrivata a metà lettura sposta l'elenco: la stessa torna due volte e si mostra una volta.
  const doppia = await leggiUltimeFoto(async da => ({ totale: 60, righe: da ? nove(30).map(n => foto(n + 29)) : nove(30).map(foto) }));
  assert.equal(doppia.righe.length, 59);
  const c = finta(nove(31).map(video));
  assert.equal(ultimeFoto(await leggiUltimeFoto(c.chiedi), OGGI).length, 0);
  assert.deepEqual(c.chiesti, [0, 30], 'fino in fondo, e basta');
  const d = { chiesti: 0, chiedi: async () => { d.chiesti += 1; return { totale: 90, righe: [] }; } };
  await leggiUltimeFoto(d.chiedi);
  assert.equal(d.chiesti, 1, 'una parte vuota ferma la lettura');
});
