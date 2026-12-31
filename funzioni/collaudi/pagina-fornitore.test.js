// Pagina «Fornitore» (0.83.0): che cosa scrive nei riquadri e chi ci arriva. Dati inventati.
//
// PREVISIONE, scritta prima del codice.
//   1. La pagina si apre dal nome solo con almeno due moduli fra Magazzino e Stato fatture (il SAL
//      non conta finché i suoi dati non hanno il fornitore), su un dispositivo registrato, e solo
//      col numero; altrimenti il nome del Magazzino porta dove portava, e senza numero è testo.
//   2. Ordini: prima quelli con la consegna passata, poi per consegna prevista, senza data in fondo;
//      titolo «Ordine del 02/12 · n. …»; l'anno solo se non è quello di adesso.
//   3. Arrivato: una riga per bolla, dalla più recente, senza trasporti e noleggi; si apre solo se
//      la foto c'è; una bolla su due cantieri è una riga sola.
//   4. Fatture: prima le scadute, dalla più vecchia; «scaduta il» solo su quelle; la riga si apre
//      solo se c'è la copia.
//   5. SAL: solo quelli col numero del fornitore, mai per nome; «non ancora collegati» finché nessun
//      SAL ha un numero; i pronti da inviare restano fuori.
//   6. «e altri 2», «e un altro», «e un'altra», «e altre 9»; elenco tagliato: «e altre».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  righeOrdini, righeArrivi, righeFatture, righeSal, altri, partitaIvaScritta,
} from '../../modules/pagine/dati.js';
import { paginaFornitore, moduliFornitore } from '../../core/pagina-fornitore.js';
import { filtroFornitore, FORNITORE_SCELTO } from '../../modules/stato-fatture/servizio.js';
import { fornitoreHtml } from '../../modules/magazzino/fornitori.js';
import { genitoreDi } from '../../core/router.js';

const OGGI = '2026-12-30';
const piano = r => [r.titolo, r.cosa, r.meta.join(' · '), r.pillola || ''].map(x => String(x).replace(/\u00a0/g, ' '));

function conAccesso(stato, prova) {
  globalThis.localStorage = { getItem: k => (k === 'llitalia.accesso' ? JSON.stringify(stato) : null), setItem: () => {} };
  try { return prova(); } finally { delete globalThis.localStorage; }
}
const persona = (moduli, statoFatture = false) => ({ registrato: true, persona: { id: 'p', firma: 'Prova' }, moduli, statoFatture });

test('1: la pagina si apre con due moduli e col numero', () => {
  const vede = (stato, id = 41) => conAccesso(stato, () => paginaFornitore(id));
  assert.equal(vede(persona(['magazzino'], true)), '#/fornitore/41');
  assert.equal(vede(persona(['magazzino'], true), 0), '');
  assert.equal(vede(persona(['magazzino'])), '');
  assert.equal(vede(persona([], true)), '');
  assert.equal(vede(persona(['magazzino', 'sal'])), '', 'il SAL non conta finché non è collegato');
  assert.equal(vede({ ...persona(['magazzino'], true), registrato: false }), '');
  assert.deepEqual(conAccesso(persona(['magazzino', 'sal'], true), moduliFornitore), ['magazzino', 'stato-fatture', 'sal']);

  const nome = (stato, id) => conAccesso(stato, () => fornitoreHtml('MNG', 'Alfa & figli', id));
  assert.match(nome(persona(['magazzino'], true), 41), /href="#\/fornitore\/41">Alfa &amp; figli\u00a0›/);
  assert.match(nome(persona(['magazzino']), 41), /href="#\/magazzino\/MNG\/fornitori\?fornitore=41"/);
  assert.equal(nome(persona(['magazzino'], true), 0), 'Alfa &amp; figli');
  assert.equal(genitoreDi('#/fornitore/41'), '#/home');
  assert.equal(genitoreDi('#/magazzino/tutti/ordini?fornitore=41'), '#/magazzino');
  assert.equal(genitoreDi('#/magazzino/MNG/ordini'), '');
});

const riga = (articolo, ordinata = 10, arrivata = 0) => ({ articolo, unita: 'pz', ordinata, arrivata, manca: ordinata - arrivata });
const ORDINI = [
  { id: 1, commessa: 'MAR', numero: 'ORD9', data: '2026-12-09', consegnaPrevista: '', righe: [riga('Colla per blocchi'), riga('Altro')] },
  { id: 2, commessa: 'SNZ2.2', numero: 'ORD14', data: '2026-12-15', consegnaPrevista: '2027-01-12', righe: [riga('Blocchi per tramezzi, 10 cm')] },
  { id: 3, commessa: 'SNZ2.2', numero: 'ORD2', data: '2026-12-02', consegnaPrevista: '2026-12-18', righe: [riga('Già arrivato', 5, 5), riga('Lastra, sp. 13 mm'), riga('X')] },
  { id: 4, commessa: 'MNG', numero: '', data: '2025-12-11', consegnaPrevista: '2026-12-10', righe: [riga('Tutto arrivato', 5, 5)] },
];
test('2: gli ordini', () => {
  const r = righeOrdini({ ordini: ORDINI }, OGGI);
  assert.deepEqual(r.righe.map(piano), [
    ['Ordine del 02/12 · n. ORD2', 'Lastra, sp. 13 mm, e altri 2 articoli', 'SNZ2.2 · consegna prevista 18/12', 'Passata'],
    ['Ordine dell\'11/12/2025', 'Tutto arrivato', 'MNG · consegna prevista 10/12', ''],
    ['Ordine del 15/12 · n. ORD14', 'Blocchi per tramezzi, 10 cm', 'SNZ2.2 · consegna prevista 12/01/2027', ''],
    ['Ordine del 09/12 · n. ORD9', 'Colla per blocchi e un altro articolo', 'MAR · senza consegna prevista', ''],
  ]);
  assert.equal(r.righe[0].href, '#/magazzino/SNZ2.2/ordini?ordine=3');
  assert.equal(r.quanti, 4);
  assert.equal(righeOrdini({ ordini: ORDINI, troncato: true }, OGGI).quanti, null);
  const vuoto = righeOrdini({ ordini: [] }, OGGI);
  assert.deepEqual([vuoto.righe.length, vuoto.vuoto], [0, 'Nessun ordine aperto con questo fornitore.']);
  assert.equal(righeOrdini({ ordini: [{ id: 9, commessa: 'MNG', numero: 'N', data: '', consegnaPrevista: '', righe: [] }] }, OGGI).righe[0].titolo.replace(/\u00a0/g, ' '), 'Ordine n. N');
});

const carico = (id, x) => ({ id, commessa: 'SNZ2.2', fornitore: 'Alfa', idFornitore: 41, natura: 'Materiale', unita: 'sacco', quantita: 60, articolo: 'Colla', arrivato: '2026-12-22', bolla: '1204', idClient: `CHIAVE-${id}`, ...x });
test('3: gli arrivi', () => {
  const carichi = [
    carico(1), carico(2, { articolo: 'Rete', unita: 'pz', quantita: 3 }), carico(3, { articolo: 'Trasporto', natura: 'Prestazione' }),
    carico(4, { bolla: '1183', arrivato: '2026-12-11', commessa: 'MAR', quantita: null, articolo: 'Blocchi, 10 cm' }),
    carico(5, { bolla: '1190', arrivato: '2026-12-15', quantita: 1, unita: 'bancale' }), carico(6, { bolla: '1190', arrivato: '2026-12-15', commessa: 'MAR' }),
    carico(7, { bolla: '', arrivato: '2025-12-15', idClient: 'SenzaFoto-7' }), carico(8, { bolla: '77', natura: 'Nolo' }),
  ];
  const r = righeArrivi({ carichi }, OGGI);
  assert.deepEqual(r.righe.map(piano), [
    ['Bolla n. 1204', 'Colla, 60 sacchi, e un altro materiale', 'SNZ2.2 · arrivata il 22/12', ''],
    ['Bolla n. 1190', 'Colla, 1 bancale, e un altro materiale', 'SNZ2.2, MAR · arrivata il 15/12', ''],
    ['Bolla n. 1183', 'Blocchi, 10 cm', 'MAR · arrivata l\'11/12', ''],
    ['Bolla senza numero', 'Colla, 60 sacchi', 'SNZ2.2 · arrivata il 15/12/2025', ''],
  ]);
  assert.ok(r.righe.every(x => !x.href), 'finché le foto non sono lette');
  // Le foto si leggono per commessa: ogni bolla porta la sua.
  const conFoto = righeArrivi({ carichi }, OGGI, [{ id: 504, idClient: 'CHIAVE-4', commessa: 'MAR' }, { id: 501, idClient: 'CHIAVE-1', commessa: 'SNZ2.2' }]);
  assert.deepEqual(conFoto.righe.map(x => x.href), ['#/magazzino/SNZ2.2/bolle?bolla=501', '', '#/magazzino/MAR/bolle?bolla=504', '']);
  assert.equal(righeArrivi({ carichi: [] }, OGGI).vuoto, 'Non risulta arrivato niente da questo fornitore.');
  assert.equal(righeArrivi({ carichi: [carico(1, { natura: 'Nolo' })] }, OGGI).vuoto, 'Nessun materiale: solo trasporti, lavorazioni o noleggi.');
});

test('4: le fatture da pagare', () => {
  const f = (numero, stato, data, x = {}) => ({ numero, stato, data, commessa: 'MAR', commesse: 'MAR', scadenza: '2026-11-30', fattura: '', ...x });
  const r = righeFatture({ righe: [
    f('7021', 'Da pagare', '2026-11-28', { fattura: 'https://esempio.sharepoint.invalid/a.pdf' }),
    f('7018', 'Autorizzata, ancora da pagare', '2026-11-20', { commesse: 'SNZ2.2, MAR' }),
    f('7003', 'Scaduta', '2026-10-30'), f('6900', 'Scaduta, autorizzata', '2026-09-30', { scadenza: '2026-11-08', fattura: 'javascript:alert(1)' }),
  ] }, OGGI);
  assert.deepEqual(r.righe.map(piano), [
    ['Fattura n. 6900', '', 'MAR · del 30/09 · scaduta l\'08/11', 'Scaduta, autorizzata'],
    ['Fattura n. 7003', '', 'MAR · del 30/10 · scaduta il 30/11', 'Scaduta'],
    ['Fattura n. 7021', '', 'MAR · del 28/11', 'Da pagare'],
    ['Fattura n. 7018', '', 'SNZ2.2, MAR · del 20/11', 'Autorizzata, ancora da pagare'],
  ]);
  assert.deepEqual(r.righe.map(x => x.href), ['', '', 'https://esempio.sharepoint.invalid/a.pdf', '']);
  assert.ok(r.righe[2].fuori, 'la copia si apre in un\'altra scheda');
  assert.equal(r.quanti, 4);
  assert.equal(righeFatture({ righe: [], continua: 'x' }, OGGI).quanti, null);
  assert.equal(righeFatture({ righe: [] }, OGGI).vuoto, 'Nessuna fattura da pagare.');
  // Al telefono il server toglie le fatture tutte UFF: possono essercene, e non si dice che non ce n'è nessuna.
  assert.equal(righeFatture({ righe: [], senzaUff: true }, OGGI).vuoto, 'Nessuna fattura di cantiere da pagare.');
});

test('5: i SAL emessi, solo per numero', () => {
  const s = (id, idFornitore, x = {}) => ({ id, idFornitore, fornitore: 'Alfa', commessa: 'SNZ2.2', numero: 4, serie: '', data: '2026-12-05T12:00:00Z', ...x });
  const r = righeSal({ sal: [s('a', 41), s('b', 42), s('c', 0), s('d', 41, { numero: 3, data: '2026-11-08T12:00:00Z' })] }, 41, OGGI);
  assert.deepEqual(r.righe.map(piano), [['SAL n. 4', '', 'SNZ2.2 · emesso il 05/12', ''], ['SAL n. 3', '', 'SNZ2.2 · emesso l\'08/11', '']]);
  assert.equal(r.righe[0].href, '#/sal/emesso?id=a');
  assert.deepEqual([r.collegati, r.porta], [true, undefined]);
  assert.equal(righeSal({ sal: [s('b', 42)] }, 41, OGGI).vuoto, 'Nessun SAL emesso.');
  // Lo stesso nome senza numero non basta: né dalle funzioni nuove (0) né da quelle di prima.
  for (const id of [0, undefined]) {
    const no = righeSal({ sal: [s('a', id)] }, 41, OGGI);
    assert.deepEqual([no.righe.length, no.collegati, no.vuoto], [0, false, 'I SAL non si leggono ancora per fornitore:']);
    assert.deepEqual(no.porta, { testo: 'apri tutti i SAL', href: '#/sal/emessi' });
  }
  // «Nessuno» solo se di ogni SAL si sa di chi è: i vecchi senza numero, o un elenco tagliato, possono averne.
  for (const dati of [{ sal: [s('b', 42), s('c', 0)] }, { sal: [s('b', 42)], troncato: true }]) assert.equal(righeSal(dati, 41, OGGI).collegati, false);
  assert.equal(righeSal({ sal: [s('a', 41), s('c', 0)] }, 41, OGGI).collegati, true, 'i suoi ci sono: si mostrano');
  // Chi non supervisiona riceve solo i SAL dei conteggi girati a lui: degli altri non si sa, e non si dice «nessuno».
  for (const sal of [[], [s('b', 42)]]) assert.equal(righeSal({ sal, supervisiona: false }, 41, OGGI).vuoto, 'Nessun SAL emesso di questo fornitore girato a te.');
  assert.equal(righeSal({ sal: [], supervisiona: true }, 41, OGGI).vuoto, 'Nessun SAL emesso.');
  assert.equal(righeSal({ sal: [s('c', 0)], supervisiona: false }, 41, OGGI).collegati, false);
  const pronto = s('p', 41, { pdf: 'x', invio: { a: 'A: prova@esempio.invalid', esito: '' } });
  assert.deepEqual(righeSal({ sal: [pronto, s('a', 41)], invioAttivo: true }, 41, OGGI).righe.map(x => x.titolo.replace(/\u00a0/g, ' ')).length, 1);
  assert.equal(righeSal({ sal: [pronto], invioAttivo: true, posta: { letta: false } }, 41, OGGI).righe.length, 1, 'con la posta non letta non si sa: resta');
});

test('7: Stato fatture, il filtro per numero si vede sempre nel campo e si toglie svuotandolo', () => {
  const f = { idFornitore: '41', stato: 'Scaduta' };
  assert.deepEqual(filtroFornitore('Alfa srl', f, 'Alfa srl'), { idFornitore: '41' });
  assert.deepEqual(filtroFornitore(FORNITORE_SCELTO, f, FORNITORE_SCELTO), { idFornitore: '41' }, 'prima della risposta, o se non arriva');
  assert.deepEqual(filtroFornitore('', f, FORNITORE_SCELTO), {});
  assert.deepEqual(filtroFornitore('', f, ''), {});
  assert.deepEqual(filtroFornitore('Beta', f, 'Alfa srl'), { fornitore: 'Beta' });
});

test('6: quanti altri, e la partita IVA in testa', () => {
  assert.deepEqual([altri(2, 'm'), altri(1, 'm'), altri(1, 'f'), altri(9, 'f'), altri(0, 'f'), altri(null, 'f'), altri(null, 'm')],
    ['e altri 2', 'e un altro', 'e un\'altra', 'e altre 9', '', 'e altre', 'e altri']);
  assert.equal(partitaIvaScritta('IT00000000001'), '00000000001');
  assert.equal(partitaIvaScritta('ATU00000001'), 'ATU00000001');
});
