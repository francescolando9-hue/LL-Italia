// «Da guardare» e le correzioni non applicate, prima di mandare il SAL: la lettura di `ConteggiSal.MotivoStato`
// (modules/sal/motivobozza.js) e le regole dei passi (modules/sal/passi.js). DATI INVENTATI.
//
// PREVISIONE, scritta prima di girarlo (sul codice di prima: tutto rosso, `leggiDaGuardare` non c'è):
//   - nessuna voce, una, cinque; la nota da sola; la nota con voci; la frase vecchia («già emesso»);
//     un testo sconosciuto si conserva com'è; la nota si riconosce solo all'inizio del campo;
//   - la bozza ferma si vede anche a richiesta chiusa, in `Verificato` e `Girato`, a righe tutte decise;
//   - al passo 4 con voci, nota o testo sconosciuto «4 · Invia: da guardare», in attenzione;
//     «manca l'indirizzo» ha la precedenza; azione e «Tocca a te» non cambiano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conNumeroDiverso, contaVoci, leggiDaGuardare, NOTA_CORREZIONI } from '../../modules/sal/motivobozza.js';
import { passoDi, percorso } from '../../modules/sal/passi.js';

const PRONTO = 'SAL n. 3 pronto il 10/12 alle 09:00.';
const NOTA = 'Correzioni arrivate dopo il SAL già pronto: non applicate. Ci pensa l\'ufficio.';
const NOTA_VECCHIA = 'Correzioni arrivate dopo il SAL già emesso: non applicate. Ci pensa l\'ufficio.';
const TARDI = 'Richiesta di bozza arrivata dopo il SAL già pronto: niente da rifare.';
const FERMA = 'Bozza ferma: la preparazione non è riuscita. Ci pensa l\'ufficio.';
const CINQUE = [
  'fra il SAL n. 2 (fino al 31/10/2026) e questo (dal 05/11/2026) mancano 4 giorni',
  'il totale è uguale a quello del SAL n. 2 (1.500,00 €), le righe no',
  'riga 4: controlla fase, attività e lavorazione',
  'riga 2 contestata, non è nel SAL',
  'riga aggiunta «Voce di prova»: manca la posizione',
];
const vuoto = { correzioni: false, voci: [], altro: '' };

test('lettura: campo vuoto o SAL pronto senza voci', () => {
  for (const t of ['', '   ', null, undefined, PRONTO, TARDI]) assert.deepEqual(leggiDaGuardare(t), vuoto, String(t));
});

test('lettura: una voce e cinque voci, fino in fondo al campo', () => {
  assert.deepEqual(leggiDaGuardare(`${PRONTO} Da guardare: ${CINQUE[3]}.`), { ...vuoto, voci: [CINQUE[3]] });
  assert.deepEqual(leggiDaGuardare(`${PRONTO} Da guardare: ${CINQUE.join('; ')}.`), { ...vuoto, voci: CINQUE });
  // Il punto in fondo è del campo; i punti e i punti e virgola senza spazio restano nella voce.
  assert.deepEqual(leggiDaGuardare(`${PRONTO} Da guardare: ${CINQUE[1]}; e altre 3 voci: le ha l'ufficio.`).voci, [CINQUE[1], 'e altre 3 voci: le ha l\'ufficio']);
});

test('lettura: la nota sulle correzioni, da sola e con le voci, nelle due forme', () => {
  assert.equal(NOTA_CORREZIONI, NOTA);
  for (const nota of [NOTA, NOTA_VECCHIA]) {
    assert.deepEqual(leggiDaGuardare(nota), { ...vuoto, correzioni: true }, nota);
    // A BozzaPronta la nota prende il posto di «SAL n. N pronto…»; a Emesso gli sta davanti.
    assert.deepEqual(leggiDaGuardare(`${nota} Da guardare: ${CINQUE[0]}; ${CINQUE[2]}.`), { correzioni: true, voci: [CINQUE[0], CINQUE[2]], altro: '' }, nota);
    assert.deepEqual(leggiDaGuardare(`${nota} ${PRONTO} Da guardare: ${CINQUE[3]}.`), { correzioni: true, voci: [CINQUE[3]], altro: '' }, nota);
  }
});

test('lettura: la richiesta arrivata tardi non si mostra, le voci sì', () => {
  assert.deepEqual(leggiDaGuardare(`${TARDI} Da guardare: ${CINQUE[3]}.`), { ...vuoto, voci: [CINQUE[3]] });
});

test('lettura: un testo sconosciuto si conserva com\'è', () => {
  const ignoto = 'Testo di prova che il giro non scrive: da verificare.';
  assert.deepEqual(leggiDaGuardare(ignoto), { ...vuoto, altro: ignoto });
  assert.deepEqual(leggiDaGuardare(`${NOTA} ${ignoto}`), { correzioni: true, voci: [], altro: ignoto });
  assert.deepEqual(leggiDaGuardare(`${PRONTO} ${ignoto} Da guardare: ${CINQUE[3]}.`), { correzioni: false, voci: [CINQUE[3]], altro: ignoto });
  // La nota si riconosce solo all'inizio del campo: più avanti è testo, e si vede.
  assert.deepEqual(leggiDaGuardare(`${ignoto} ${NOTA}`), { ...vuoto, altro: `${ignoto} ${NOTA}` });
  assert.deepEqual(leggiDaGuardare(FERMA), { ...vuoto, altro: FERMA });
});

test('conto: «e altre N voci» vale N, ogni altra voce vale 1', () => {
  assert.equal(contaVoci([]), 0);
  assert.equal(contaVoci(CINQUE), 5);
  assert.equal(contaVoci([...CINQUE.slice(0, 4), 'e altre 3 voci: le ha l\'ufficio']), 7);
  assert.equal(contaVoci([CINQUE[0], 'e altre 12 voci: le ha l\'ufficio']), 13);
  // Una frase che non si riconosce conta 1, anche se le somiglia.
  assert.equal(contaVoci(['e altre voci: le ha l\'ufficio', 'riga 3: e altre 4 voci']), 2);
});

test('numero diverso fra conteggio ed emesso: una voce in testa, solo se i due numeri ci sono', () => {
  const letto = { correzioni: true, voci: [CINQUE[3]], altro: '' };
  const voce = 'al controllo era il SAL n. 12, adesso è il SAL n. 13';
  assert.deepEqual(conNumeroDiverso(letto, 12, 13), { ...letto, voci: [voce, CINQUE[3]] });
  assert.deepEqual(conNumeroDiverso(vuoto, 12, 13), { ...vuoto, voci: [voce] });
  for (const [a, b] of [[12, 12], [null, 13], [12, null], [undefined, 13], [12, undefined]]) assert.equal(conNumeroDiverso(letto, a, b), letto, `${a} ${b}`);
  // Già scritta dal giro con le stesse parole: non si ripete. Con altre parole non si riconosce.
  const gia = { ...vuoto, voci: ['Al controllo era il SAL n. 12, adesso è il SAL n. 13'] };
  assert.equal(conNumeroDiverso(gia, 12, 13), gia);
  assert.equal(conNumeroDiverso({ ...vuoto, voci: ['il numero del SAL è diverso'] }, 12, 13).voci.length, 2);
});

// --- La bozza ferma a richiesta chiusa ------------------------------------------------------------
const decise = (stato, richiesta, motivoStato = FERMA) => ({
  chiave: 'ProvaA', stato, motivoStato, totale: 3, validato: true, nonDecise: 0, daPagare: 100,
  richiesta: richiesta ? { tipo: 'PreparaBozza', stato: richiesta, richiesta: '2026-12-10T08:00:00Z' } : null,
});
const qui = c => passoDi(c, { sv: true, adesso: Date.parse('2026-12-10T09:00:00Z') });

test('la bozza ferma si vede anche a richiesta chiusa, in Verificato e Girato', () => {
  for (const stato of ['Verificato', 'Girato']) {
    for (const r of ['Errore', 'Rifiutata']) {
      const p = qui(decise(stato, r));
      assert.equal(p.passo, 3, `${stato} ${r}`);
      assert.equal(p.parola, '3 · Bozza ferma');
      assert.equal(p.bozza3.frase, FERMA);
      assert.equal(p.tocca, 'Ufficio');
      assert.equal(p.azione, null);
    }
  }
  const riga = qui(decise('Verificato', 'Errore', 'Bozza ferma: la riga è senza quantità o prezzo. Correggi la riga 2.'));
  assert.equal(riga.passo, 3);
  assert.equal(riga.azione.testo, 'Correggi la riga 2');
});

test('a richiesta chiusa senza fermo tutto resta com\'era', () => {
  // Senza frase di fermo, con «da rifare» o con un testo qualunque: passo 2, «Approva».
  for (const motivo of ['', 'Bozza da rifare: manca il controllo del giro. In coda dal 10/12 alle 09:00.', 'Testo di prova.']) {
    const p = qui(decise('Verificato', 'Errore', motivo));
    assert.equal(p.passo, 2, motivo);
    assert.equal(p.azione.fa, 'approva');
  }
  // Senza richiesta e con «da rifare»: passo 2.
  assert.equal(qui(decise('Verificato', null, 'Bozza da rifare: manca il controllo del giro. In coda dal 10/12 alle 09:00.')).passo, 2);
  // Righe ancora da decidere: passo 1, si decidono.
  assert.equal(qui({ ...decise('Verificato', 'Errore'), validato: false, nonDecise: 1 }).passo, 1);
});

// Il giro ferma anche un conteggio senza nessuna richiesta e senza segnale: correzioni vere, tutte le righe decise e
// dieci minuti di quiete (SAL, 28/12/2026).
test('la bozza ferma si vede anche senza nessuna richiesta, in Verificato e Girato', () => {
  for (const stato of ['Verificato', 'Girato']) {
    const p = qui(decise(stato, null));
    assert.equal(p.passo, 3, stato);
    assert.equal(p.parola, '3 · Bozza ferma');
    assert.equal(p.bozza3.frase, FERMA);
    assert.equal(p.tocca, 'Ufficio');
    const riga = qui(decise(stato, null, 'Bozza ferma: la riga è senza quantità o prezzo. Correggi la riga 2.'));
    assert.equal(riga.azione.testo, 'Correggi la riga 2');
  }
});

test('una frase di fermo superata non si presenta come attuale', () => {
  const frase = 'Bozza ferma: la riga è senza quantità o prezzo. Correggi la riga 2.';
  // Correzione dopo l'ultimo giro: la bozza è in coda.
  const dopo = qui({ ...decise('Verificato', null, frase), ultimoGiro: '2026-12-10T08:00:00Z', ultimaCorrezione: '2026-12-10T08:05:00Z' });
  assert.equal(dopo.bozza3.dopoCorrezione, true);
  assert.notEqual(dopo.bozza3.frase, frase);
  // Righe ancora da decidere: il generatore non rifà il conteggio finché non sono decise.
  for (const stato of ['Verificato', 'Girato', 'Validato']) {
    const p = qui({ ...decise(stato, null), validato: false, nonDecise: 1 });
    assert.equal(p.bozza3, undefined, stato);
  }
});

test('a Validato la frase di fermo si vede senza richiesta', () => {
  const p = qui(decise('Validato', null));
  assert.equal(p.parola, '3 · Bozza ferma');
  assert.equal(p.bozza3.frase, FERMA);
});

// --- «Da fare» al passo 4 --------------------------------------------------------------------------
const emesso = (motivoStato) => ({ chiave: 'ProvaE', stato: 'Emesso', motivoStato });
const emessi = (invio = {}, richiesta = null) => ({
  invioAttivo: true,
  sal: [{ chiaveConteggio: 'ProvaE', pdf: 'Archivio/prova.pdf', importo: 100, invio: { a: 'A: ufficio@prova.invalid', esito: '', inviatoIl: '', richiesta, ...invio } }],
});
const alPasso4 = (motivo, e = emessi()) => passoDi(emesso(motivo), { sv: true, emessi: e });

test('passo 4: con voci, nota o testo sconosciuto la riga dice «da guardare»', () => {
  for (const motivo of [`${PRONTO} Da guardare: ${CINQUE[3]}.`, NOTA, 'Testo di prova sconosciuto.']) {
    const p = alPasso4(motivo);
    assert.equal(p.parola, '4 · Invia: da guardare', motivo);
    assert.equal(p.attenzione, true);
    assert.equal(p.tocca, 'Te');
    assert.equal(p.azione.testo, 'Controlla e invia');
  }
  for (const motivo of ['', PRONTO]) {
    const p = alPasso4(motivo);
    assert.equal(p.parola, '4 · Invia: bozza pronta', motivo);
    assert.ok(!p.attenzione);
  }
});

test('passo 4: «manca l\'indirizzo» ha la precedenza; errore e programmato restano', () => {
  const motivo = `${NOTA} Da guardare: ${CINQUE[3]}.`;
  assert.equal(alPasso4(motivo, emessi({ a: '' })).parola, '4 · Invia: manca l\'indirizzo');
  assert.equal(alPasso4(motivo, emessi({ esito: 'Errore', motivo: 'prova' })).parola, '4 · Invia: non partito');
  assert.equal(alPasso4(motivo, emessi({}, { aperta: true, stato: 'Nuova' })).parola, '4 · Invia: programmato');
  assert.equal(alPasso4(motivo, emessi({ esito: 'Inviato', inviatoIl: '2026-12-10T09:00:00Z' })).dove, 'storico');
});

test('passo 4 con la posta non letta: il pulsante nella pagina c\'è, e la riga dice «da guardare»', () => {
  // Con la posta non letta un conteggio già «Emesso» sta nello storico, come prima: qui è ancora «BozzaPronta».
  const e = { ...emessi(), posta: { letta: false } };
  const riga = motivo => passoDi({ ...decise('BozzaPronta', null, motivo), chiave: 'ProvaE' }, { sv: true, emessi: e });
  const p = riga(`${PRONTO} Da guardare: ${CINQUE[3]}.`);
  assert.equal(p.parola, '4 · Invia: da guardare');
  assert.equal(p.attenzione, true);
  assert.equal(riga(PRONTO).parola, '4 · Invia: bozza pronta');
});

test('«Tocca a te» conta gli stessi SAL, con o senza cose da guardare', () => {
  const conta = motivo => percorso({ supervisiona: true, conteggi: [emesso(motivo)] }, { emessi: emessi() }).totale;
  assert.equal(conta(''), 1);
  assert.equal(conta(`${PRONTO} Da guardare: ${CINQUE[3]}.`), 1);
});
