// Il percorso unico del SAL (0.65.1, seconda parte): le regole pure dell'app
// (modules/sal/passi.js e modules/sal/importi.js), provate qui perché sono le
// stesse della funzione (statoBozza, importoPagato). DATI INVENTATI.
//
// PREVISIONE, scritta prima di girarlo:
//   - l'ora del passo 3, all'ora italiana: 7:00 e 20:45 «Pronta entro un quarto
//     d'ora»; 20:46 e 23:00 «Pronta domani alle 7»; 6:59 «Pronta alle 7»; anche
//     d'estate (ora legale) e d'inverno;
//   - N2 (prova d'uso dell'11/12): una richiesta più vecchia del primo giro
//     utile (più 10 minuti) dice «Chiesta il GG/MM alle hh:mm: il giro non l'ha
//     ancora presa», mai «entro un quarto d'ora»; una già «Presa» no; in orario
//     e recente, fuori orario e prima delle 7 come prima;
//   - il passo: Arrivato 1 (tocca al giro); Verificato con 2 da decidere 1
//     (tocca a te); tutte decise 2 con «Approva · 2.630,00 €» per chi supervisiona
//     e «Tocca a chi supervisiona» per gli altri; nessuna da pagare 2 con
//     «Rivedi le righe»; Validato o richiesta aperta 3 con l'ora; lavorazione
//     non trovata fuori dal percorso, «Tocca a: Fatture», «Lavorazione da
//     scegliere: righe 2 e 5»; Sospeso da sistemare; Emesso partito nello storico;
//     programmato 4 «Parte domani alle 7»; senza indirizzo 4 con «Aggiungi
//     l'indirizzo»;
//   - il numero «per te» conta solo «Da fare» che tocca a te (non i da sistemare);
//   - importi: Riferimento conta il riferimento, Rimandata zero ed esce,
//     Dichiarato il dichiarato, come importoPagato della funzione.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  quandoBozza, quandoParte, fraseParte, casoDelGiro, toccaInParole, passoDi, percorso, perTe, TESTI_PASSI, elencoNumeri,
} from '../../modules/sal/passi.js';
import {
  importoRiga, totaleDelSal, rigaPagata, contaDecisioni, decisioneDi, haRiferimento,
} from '../../modules/sal/importi.js';
import { importoPagato, daPagareDi } from '../src/sal.js';

// Un istante all'ora di Roma: inverno UTC+1, estate UTC+2.
const roma = (mese, giorno, ora, minuti = 0) => {
  const estate = mese >= 4 && mese <= 9;
  return Date.UTC(2026, mese - 1, giorno, ora - (estate ? 2 : 1), minuti);
};

test('passo 3: l\'ora della bozza all\'ora italiana', () => {
  assert.equal(quandoBozza(roma(12, 11, 7, 0)), TESTI_PASSI.prontaPresto);
  assert.equal(quandoBozza(roma(12, 11, 20, 45)), TESTI_PASSI.prontaPresto);
  assert.equal(quandoBozza(roma(12, 11, 20, 46)), TESTI_PASSI.prontaDomani);
  assert.equal(quandoBozza(roma(12, 11, 23, 0)), TESTI_PASSI.prontaDomani);
  assert.equal(quandoBozza(roma(12, 11, 6, 59)), TESTI_PASSI.prontaAlle7);
  assert.equal(quandoBozza(roma(7, 15, 7, 0)), TESTI_PASSI.prontaPresto, 'estate');
  assert.equal(quandoBozza(roma(7, 15, 21, 0)), TESTI_PASSI.prontaDomani, 'estate');
  assert.equal(TESTI_PASSI.prontaPresto, 'Pronta entro un quarto d\'ora');
  assert.equal(TESTI_PASSI.prontaDomani, 'Pronta domani alle 7');
  assert.equal(elencoNumeri([2, 5]), '2 e 5');
  assert.equal(elencoNumeri([2, 3, 5]), '2, 3 e 5');
});

// Prova d'uso N2 (11/12/2026): la frase dipende anche dall'età della richiesta.
test('N2: le frasi sui tempi guardano anche quando è stata chiesta', () => {
  const iso = t => new Date(t).toISOString();
  const ritardo = 'Chiesta il 11/12 alle 10:05: il giro non l\'ha ancora presa';
  // In orario e recente: la promessa resta.
  assert.equal(casoDelGiro(iso(roma(12, 11, 10, 5)), roma(12, 11, 10, 12)), 'presto');
  assert.equal(quandoBozza(roma(12, 11, 10, 12), iso(roma(12, 11, 10, 5))), TESTI_PASSI.prontaPresto);
  assert.equal(fraseParte(roma(12, 11, 10, 12), { richiesta: iso(roma(12, 11, 10, 5)), stato: 'Nuova' }), 'Parte entro un quarto d\'ora');
  // In orario e vecchia: il giro delle 10:15 (più il margine) è passato.
  assert.equal(casoDelGiro(iso(roma(12, 11, 10, 5)), roma(12, 11, 10, 25)), 'presto', 'entro il margine');
  assert.equal(casoDelGiro(iso(roma(12, 11, 10, 5)), roma(12, 11, 10, 26)), 'ritardo');
  assert.equal(quandoBozza(roma(12, 11, 10, 40), iso(roma(12, 11, 10, 5))), ritardo);
  assert.equal(fraseParte(roma(12, 11, 10, 40), { richiesta: iso(roma(12, 11, 10, 5)), stato: 'Nuova' }), ritardo);
  assert.equal(TESTI_PASSI.giroInRitardo('11/12', '10:05'), ritardo);
  // Già presa dal giro: non è in ritardo.
  assert.equal(fraseParte(roma(12, 11, 10, 40), { richiesta: iso(roma(12, 11, 10, 5)), stato: 'Presa' }), 'Parte entro un quarto d\'ora');
  // Fuori orario: chiesta alle 22, alle 23:30 «domani alle 7».
  assert.equal(quandoBozza(roma(12, 11, 23, 30), iso(roma(12, 11, 22, 0))), TESTI_PASSI.prontaDomani);
  assert.equal(fraseParte(roma(12, 11, 23, 30), { richiesta: iso(roma(12, 11, 22, 0)) }), 'Parte domani alle 7');
  // Prima delle 7: chiesta ieri sera o stanotte, alle 6:30 «alle 7»; alle 7:30 è in ritardo.
  assert.equal(quandoBozza(roma(12, 12, 6, 30), iso(roma(12, 11, 22, 0))), TESTI_PASSI.prontaAlle7);
  assert.equal(fraseParte(roma(12, 12, 6, 30), { richiesta: iso(roma(12, 12, 5, 0)) }), 'Parte alle 7');
  assert.equal(casoDelGiro(iso(roma(12, 12, 5, 0)), roma(12, 12, 7, 30)), 'ritardo');
  // Ieri: mai «entro un quarto d'ora».
  assert.equal(fraseParte(roma(12, 12, 12, 0), { richiesta: iso(roma(12, 11, 15, 0)), stato: 'Nuova' }), 'Chiesta il 11/12 alle 15:00: il giro non l\'ha ancora presa');
  assert.equal(quandoBozza(roma(12, 12, 12, 0), iso(roma(12, 11, 22, 0))), 'Chiesta il 11/12 alle 22:00: il giro non l\'ha ancora presa');
  // D'estate (ora legale) lo stesso.
  assert.equal(quandoBozza(roma(7, 15, 10, 40), iso(roma(7, 15, 10, 5))), 'Chiesta il 15/07 alle 10:05: il giro non l\'ha ancora presa');
  // Senza ora della richiesta (appena scritta) come prima.
  assert.equal(quandoParte(roma(12, 11, 20, 59)), 'entro un quarto d\'ora');
  assert.equal(quandoParte(roma(12, 11, 21, 0)), 'domani alle 7');
  // Nel passo: una mail programmata ieri, il giro non l'ha presa.
  const base = campi => ({
    chiave: 'Conteggio di prova|Cantiere di prova', fornitore: 'Fornitore Delta Prova', stato: 'Verificato', totale: 6, validate: 0, daDecidere: 2, girati: [], ...campi,
  });
  const c = base({ stato: 'Emesso' });
  const emessi = {
    invioAttivo: true,
    sal: [{
      id: 'SAL di prova', chiaveConteggio: c.chiave, importo: 10, pdf: 'Cartella di prova/sal.pdf', invio: { a: 'ufficio@prova.invalid', richiesta: { aperta: true, stato: 'Nuova', richiesta: iso(roma(12, 11, 15, 0)) } },
    }],
  };
  const p = passoDi(c, { sv: true, emessi, adesso: roma(12, 12, 12, 0) });
  assert.deepEqual([p.passo, p.attesa, p.tocca], [4, 'Chiesta il 11/12 alle 15:00: il giro non l\'ha ancora presa', TESTI_PASSI.giro]);
  const b = passoDi(base({ nonDecise: 0, richiesta: { tipo: 'PreparaBozza', stato: 'Nuova', richiesta: iso(roma(12, 11, 15, 0)) } }), { sv: true, adesso: roma(12, 12, 12, 0) });
  assert.deepEqual([b.passo, b.attesa], [3, 'Chiesta il 11/12 alle 15:00: il giro non l\'ha ancora presa']);
  // «Tocca a» per intero (al telefono).
  assert.deepEqual(['Te', 'Fatture', 'Persona Prova'].map(toccaInParole), ['Tocca a te', 'Tocca alle Fatture', 'Tocca a Persona Prova']);
});

const base = campi => ({
  chiave: 'Conteggio di prova|Cantiere di prova', fornitore: 'Fornitore Delta Prova', stato: 'Verificato', totale: 6, validate: 0,
  daDecidere: 2, girati: [], ...campi,
});
const mezzogiorno = roma(12, 11, 12, 0);

test('il passo di un conteggio, per chi supervisiona e per chi lavora', () => {
  const sv = { sv: true, idPersona: 'chi-supervisiona', adesso: mezzogiorno };
  const p1 = passoDi(base({ stato: 'Arrivato' }), sv);
  assert.deepEqual([p1.dove, p1.passo, p1.tocca, p1.azione], ['dafare', 1, TESTI_PASSI.giro, null]);
  const p2 = passoDi(base({ daVerificareRighe: 2, nonDecise: 6 }), sv);
  assert.deepEqual([p2.passo, p2.tocca, p2.toccaATe, p2.azione.testo, p2.parola], [1, 'Te', true, 'Verifica le righe', '1 · Verifica righe: 2 da verificare']);
  const decise = base({ nonDecise: 0, daVerificareRighe: 0, daPagare: 2630 });
  const p3 = passoDi(decise, sv);
  // Intl mette lo spazio fisso prima di «€».
  assert.deepEqual([p3.passo, p3.azione.testo.replace(/\s/g, ' '), p3.azione.fa], [2, 'Approva · 2.630,00 €', 'approva']);
  const p3b = passoDi(decise, { sv: false, adesso: mezzogiorno });
  assert.deepEqual([p3b.passo, p3b.azione, p3b.attesa, p3b.toccaATe], [2, null, 'Tocca a chi supervisiona', false]);
  const p4 = passoDi(base({ nonDecise: 0, motivoBozza: 'nessuna_da_pagare', daPagare: 0 }), sv);
  assert.deepEqual([p4.passo, p4.azione.testo, p4.parola], [2, 'Rivedi le righe', '2 · Approva: nessuna riga da pagare']);
  const p5 = passoDi(base({ nonDecise: 0, richiesta: { tipo: 'PreparaBozza', stato: 'Nuova' } }), sv);
  assert.deepEqual([p5.passo, p5.tocca, p5.attesa, p5.azione], [3, TESTI_PASSI.giro, 'Pronta entro un quarto d\'ora', null]);
  const p5b = passoDi(base({ stato: 'Validato' }), { ...sv, adesso: roma(12, 11, 22, 0) });
  assert.deepEqual([p5b.passo, p5b.attesa], [3, 'Pronta domani alle 7']);
  const p6 = passoDi(base({ lavorazioniNonTrovate: [2, 5] }), sv);
  assert.deepEqual([p6.dove, p6.tocca, p6.motivo], ['sistemare', 'Fatture', 'Lavorazione da scegliere: righe 2 e 5']);
  const p6b = passoDi(base({ lavorazioniNonTrovate: [3] }), sv);
  assert.equal(p6b.motivo, 'Lavorazione da scegliere: riga 3');
  const p7 = passoDi(base({ stato: 'Sospeso', motivoStato: 'foglio senza cantiere' }), sv);
  assert.deepEqual([p7.dove, p7.azione.testo], ['sistemare', 'Scegli il cantiere']);
  // Girato a un'altra persona: tocca a lei, per chi supervisiona solo l'attesa.
  const p8 = passoDi(base({ girati: [{ persona: 'Persona Prova', idPersona: 'persona-prova' }] }), sv);
  assert.deepEqual([p8.tocca, p8.toccaATe, p8.azione, p8.attesa], ['Persona Prova', false, null, 'Tocca a Persona Prova']);
});

test('passo 4: invio programmato, senza indirizzo, partito', () => {
  const emesso = invio => ({
    invioAttivo: true, sal: [{ id: 'SAL di prova', chiaveConteggio: 'Conteggio di prova|Cantiere di prova', importo: 2630, pdf: 'Cartella di prova/sal.pdf', invio }],
  });
  const c = base({ stato: 'Emesso' });
  const sv = { sv: true, adesso: roma(12, 11, 21, 30) };
  const prog = passoDi(c, { ...sv, emessi: emesso({ a: 'ufficio@prova.invalid', richiesta: { aperta: true } }) });
  assert.deepEqual([prog.dove, prog.passo, prog.attesa, prog.tocca], ['dafare', 4, 'Parte domani alle 7', TESTI_PASSI.giroDelle7]);
  const senza = passoDi(c, { ...sv, emessi: emesso({ a: '' }) });
  // Niente «Aggiungi l'indirizzo» (Designer, 11/12/2026 12:15, punto 5): la
  // parola del passo in attenzione e «Controlla e invia».
  assert.deepEqual([senza.dove, senza.passo, senza.parola, senza.attenzione, senza.azione.testo, senza.azione.fa, senza.toccaATe, senza.avviso],
    ['dafare', 4, '4 · Invia: manca l\'indirizzo', true, 'Controlla e invia', 'scheda', true, '']);
  assert.equal(TESTI_PASSI.mancaIndirizzoDove(), 'Manca l\'indirizzo email del fornitore. Si aggiunge nella colonna delle email della lista Fornitori su SharePoint.');
  const pronto = passoDi(c, { ...sv, emessi: emesso({ a: 'ufficio@prova.invalid' }) });
  assert.deepEqual([pronto.passo, pronto.azione.testo], [4, 'Controlla e invia']);
  const partito = passoDi(c, { ...sv, emessi: emesso({ a: 'ufficio@prova.invalid', esito: 'Inviato', inviatoIl: '2026-12-11T09:30:00Z' }) });
  assert.equal(partito.dove, 'storico');
  // Senza posta (o con la posta non letta) un Emesso resta nello storico.
  assert.equal(passoDi(c, sv).dove, 'storico');
});

test('«Tocca a te»: un numero solo, i conteggi da sistemare non contano', () => {
  const dati = {
    supervisiona: true,
    conteggi: [
      base({ chiave: 'a|x', daVerificareRighe: 2, nonDecise: 2 }),
      base({ chiave: 'b|x', nonDecise: 0, daPagare: 100 }),
      base({ chiave: 'c|x', stato: 'Arrivato' }),
      base({ chiave: 'd|x', lavorazioniNonTrovate: [4] }),
      base({ chiave: 'e|x', stato: 'Sospeso', motivoStato: 'senza cantiere' }),
      base({ chiave: 'f|x', stato: 'Sostituito' }),
    ],
  };
  const p = percorso(dati, { adesso: mezzogiorno });
  assert.deepEqual([p.daFare.length, p.sistemare.length, p.storico.length, p.totale], [3, 2, 1, 2]);
  // Prima ciò che tocca a te.
  assert.deepEqual(p.daFare.map(x => x.c.chiave), ['a|x', 'b|x', 'c|x']);
  assert.equal(perTe(dati).totale, 2);
});

test('importi: Riferimento il riferimento, Rimandata zero ed esce, Dichiarato il dichiarato, come la funzione', () => {
  const r = (n, validazione, campi = {}) => ({
    chiave: `k|${n}`, importoDichiarato: 465, importoRicalcolato: 435, prezzoRiferimento: 14.5, validazione, ...campi,
  });
  const righe = [
    r(1, { esito: 'Va bene', pagamento: 'Dichiarato' }),
    r(2, { esito: 'Va bene', pagamento: 'Riferimento' }),
    r(3, { esito: 'Rimandata', pagamento: '' }),
    r(4, { esito: 'Non va bene', pagamento: '' }),
    r(5, null),
    r(6, { esito: 'Va bene', pagamento: '' }),
    r(7, null, { sospesa: true }),
  ];
  assert.deepEqual(righe.map(importoRiga), [465, 435, 0, 0, 435, 465, 0]);
  assert.deepEqual(righe.map(rigaPagata), [true, true, false, false, true, true, false]);
  assert.equal(totaleDelSal(righe), 465 + 435 + 435 + 465);
  assert.deepEqual(righe.map(decisioneDi), ['dichiarato', 'riferimento', 'rimandata', 'contestata', '', 'dichiarato', '']);
  assert.deepEqual(contaDecisioni(righe), {
    righe: 6, dichiarato: 2, riferimento: 1, escluse: 2,
  });
  // La stessa regola della funzione.
  const ultime = new Map(righe.filter(x => x.validazione).map(x => [x.chiave, x.validazione]));
  assert.equal(daPagareDi(righe, ultime), totaleDelSal(righe));
  righe.forEach(x => assert.equal(importoPagato(x, ultime.get(x.chiave)), importoRiga(x), x.chiave));
  // «Pago il riferimento» solo con il prezzo di riferimento.
  assert.equal(haRiferimento(r(1, null)), true);
  assert.equal(haRiferimento(r(1, null, { prezzoRiferimento: null })), false);
});

// Segnale `bozza` già scritto (19/12/2026, Designer): passo 3 stabile «3 · Bozza», niente pulsante, niente ora.
// PREVISIONE: +1 caso → 406 (con quello di prima): pronto e col segnale → passo 3, parola «3 · Bozza», tocca al
// giro dei SAL, azione nessuna, attesa «Bozza in preparazione» e `segnale` vero, a qualunque ora; Validato col segnale
// lo stesso; senza segnale come prima («2 · Approva»); BozzaPronta approvata va al passo 4 anche col segnale.
test('segnale bozza scritto: passo 3 «Bozza», senza pulsante né ora', () => {
  const sv = { sv: true, idPersona: 'chi-supervisiona', adesso: mezzogiorno };
  for (const adesso of [mezzogiorno, roma(12, 11, 22, 0), roma(12, 11, 6, 30)]) {
    const p = passoDi(base({ nonDecise: 0, segnaleBozza: true }), { ...sv, adesso });
    assert.deepEqual([p.passo, p.parola, p.tocca, p.azione, p.attesa, p.segnale], [3, '3 · Bozza', TESTI_PASSI.giro, null, 'Bozza in preparazione', true]);
  }
  const v = passoDi(base({ stato: 'Validato', segnaleBozza: true }), sv);
  assert.deepEqual([v.passo, v.parola, v.attesa, v.segnale], [3, '3 · Bozza', 'Bozza in preparazione', true]);
  const senza = passoDi(base({ nonDecise: 0 }), sv);
  assert.deepEqual([senza.passo, senza.azione.fa, senza.segnale], [2, 'approva', undefined]);
});
