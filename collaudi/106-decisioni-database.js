// Collaudo 106 — Decisioni sul database (0.68.0, passo P2 del piano dei dati).
//
// Banco: lo stesso del 64 (funzioni vere, persone e decisioni inventate), con
// `archivio: 'database'`: al posto della lista c'è il database finto, che prende
// colonne, permessi di UPDATE e vincoli dal file SQL vero. Nessuna schermata nuova:
// l'app deve comportarsi come con la lista.
//
// PREVISIONE, scritta prima di girarlo:
//   1  elenco di Anna dal database: le risposte dicono `modalita: database`; numeri
//      5 · 2 · 1; 5 righe dalla più vecchia (8,1,10,2,9); la 8 «scaduta il …», la 1
//      «entro il …» col lucchetto (la scadenza arriva dal database nella stessa forma);
//      nessuna domanda di altri nella pagina;
//   2  Anna risponde alla 9 con la scelta 2: dopo i 5 s di «Annulla» un UPDATE solo nel
//      database; la riga ha Stato Risposta, Scelta 2, RispostoDaId anna-prova, IdEvento;
//      la decisione passa fra le «Decise di recente»;
//   3  la decisione in comune (2): Anna risponde, poi Bruno → «Ha già risposto Anna: la
//      tua risposta non è stata registrata.»; nel database resta la risposta di Anna;
//   4  database irraggiungibile (errore di connessione come quello di tedious): la pagina
//      Decisioni dice «Elenco non aggiornato. Riprova tra poco.»; la funzione risponde 503
//      `dato_non_disponibile`; né a video né nella risposta il testo dell'errore;
//   5  in console solo le risposte d'errore volute (409, 503).
const { banco } = require('./64-decisioni');

const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

module.exports = {
  nome: 'Decisioni sul database: stesse righe della lista, risposta come UPDATE, database irraggiungibile',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const { db, leva, dispositivo, vai, conta, aspetta, scritture, risposteDecisioni, registroFunzioni, tutti } = await banco({ browser, app, flow, aiuto, archivioDecisioni: 'database' });
    const A = await dispositivo('A', 'Anna Prova');
    const a = A.pagina;

    // --- 1 Elenco dal database -------------------------------------------------------------
    registro.titolo('1 Elenco di Anna dal database');
    await vai(A, '#/decisioni', '#dec-aperte .dec-riga');
    const elenchi = risposteDecisioni.filter(x => x.azione === 'elenco');
    registro.controlla('le risposte dicono «database»', elenchi.length > 0 && elenchi.every(x => x.corpo.modalita === 'database'), JSON.stringify(elenchi.map(x => x.corpo.modalita)));
    const numeri = await a.$$eval('.dec-numero-valore', x => x.map(e => e.innerText.trim()));
    registro.controlla('numeri: 5 da prendere, 2 in scadenza, 1 decisa negli ultimi 7 giorni', numeri.join(' ') === '5 2 1', numeri.join(' '));
    const ids = await a.$$eval('#dec-aperte .dec-riga', x => x.map(e => Number(e.dataset.id)));
    registro.controlla('5 righe dalla più vecchia', ids.join(',') === '8,1,10,2,9', ids.join(','));
    registro.controlla('la 8 dice «scaduta il …»', /^⚠?\s*scaduta (il |l')\d\d\/\d\d$/.test((await testo(a, '.dec-riga[data-id="8"] .dec-quando')).trim()), await testo(a, '.dec-riga[data-id="8"] .dec-quando'));
    registro.controlla('la 1 dice «entro il …», col lucchetto', /^entro (il |l')\d\d\/\d\d$/.test((await testo(a, '.dec-riga[data-id="1"] .dec-quando')).trim()) && await conta(a, '.dec-riga[data-id="1"] .dec-lucchetto') === 1, await testo(a, '.dec-riga[data-id="1"] .dec-quando'));
    const pagina = await a.content();
    registro.controlla('nella pagina nessuna domanda di altri', ['Domanda di prova solo per Bruno', 'Domanda di prova di nessuno', 'Domanda di prova dell'].every(x => !pagina.includes(x)));

    // --- 2 Risposta: un UPDATE nel database ---------------------------------------------------
    registro.titolo('2 La risposta di Anna diventa un UPDATE nel database');
    await vai(A, '#/decisioni/scheda?id=9', '#dec-opzioni');
    await a.click('.dec-opzione[data-n="2"]');
    await a.click('#dec-invia');
    await aspetta(a, () => Boolean(document.querySelector('#conferma-annulla')));
    await aspetta(a, () => !document.querySelector('#conferma-annulla'), undefined, 8000);
    await a.waitForTimeout(800);
    registro.controlla('dopo 5 s un UPDATE solo', scritture() === 1, String(scritture()));
    const r9 = db.dati.find(x => x.ID === 9);
    registro.controlla('nel database: Risposta, Scelta 2, da Anna, con IdEvento e l\'ora', r9.Stato === 'Risposta' && r9.Scelta === 2 && r9.RispostoDaId === 'anna-prova' && /^[0-9a-f-]{36}$/.test(r9.IdEvento || '') && r9.RispostoIl instanceof Date, JSON.stringify({ ...r9, Contesto: undefined }));
    await vai(A, '#/decisioni', '.dec-numero');
    await a.click('[data-numero="decise"]');
    await a.waitForSelector('#dec-recenti');
    registro.controlla('la 9 è fra le «Decise di recente»: 2 righe', await a.$$eval('#dec-recenti .dec-riga', x => x.length) === 2 && /Hai risposto: /.test(await testo(a, '#dec-recenti')), await testo(a, '#dec-recenti'));

    // --- 3 Decisione in comune --------------------------------------------------------------------
    registro.titolo('3 Decisione in comune: la prima risposta chiude, anche nel database');
    const B = await dispositivo('B', 'Bruno Prova', { opzioni: TELEFONO });
    const b = B.pagina;
    await vai(B, '#/decisioni/scheda?id=2', '#dec-opzioni');
    await vai(A, '#/decisioni/scheda?id=2', '#dec-opzioni');
    await a.click('.dec-opzione[data-n="1"]');
    await a.click('#dec-invia');
    await a.waitForTimeout(5800);
    await b.click('.dec-opzione[data-n="2"]');
    await b.click('#dec-invia');
    const gia = await aspetta(b, () => Boolean(document.querySelector('#dec-non-inviata')), undefined, 12000);
    registro.controlla('Bruno legge «Ha già risposto Anna: la tua risposta non è stata registrata.»', gia && /Ha già risposto Anna: la tua risposta non è stata registrata\./.test(await testo(b, '#dec-non-inviata')), await testo(b, '#dec-non-inviata'));
    registro.controlla('nel database resta la risposta di Anna, due UPDATE in tutto', db.dati.find(x => x.ID === 2).Risposta === 'Sì, domani' && scritture() === 2, String(scritture()));

    // --- 4 Database irraggiungibile ------------------------------------------------------------
    registro.titolo('4 Database irraggiungibile: «Elenco non aggiornato», niente testo dell\'errore');
    leva.guasto = Object.assign(new Error('Failed to connect to dati-finti.database.invalid:1433 - getaddrinfo ENOTFOUND dati-finti.database.invalid'), { code: 'ESOCKET' });
    const prima = risposteDecisioni.length;
    await a.goto(`${app.indirizzo}/index.html#/decisioni`);
    await a.reload();
    const frase = await aspetta(a, () => /Elenco non aggiornato\. Riprova tra poco\./.test(document.querySelector('#vista') ? document.querySelector('#vista').innerText : ''), undefined, 20000);
    const nuove = risposteDecisioni.slice(prima);
    const vista = await testo(a, '#vista');
    registro.dice('risposte col database irraggiungibile', JSON.stringify(nuove.map(x => [x.azione, x.corpo.esito])));
    registro.controlla('la pagina dice «Elenco non aggiornato. Riprova tra poco.»', frase, vista.slice(0, 200));
    registro.controlla('la funzione risponde «dato_non_disponibile»', nuove.some(x => x.corpo.esito === 'dato_non_disponibile'));
    registro.controlla('né a video né nelle risposte il testo dell\'errore', !/ENOTFOUND|1433|database\.invalid|Failed to connect/.test(vista + JSON.stringify(nuove)));
    leva.guasto = null;

    // --- Console -------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controlla('registro delle funzioni: solo il database irraggiungibile', registroFunzioni.every(x => /ENOTFOUND/.test(x)), registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), ['status of 409 (Conflict)', 'status of 503 (Service Unavailable)']);
    for (const x of tutti) await x.contesto.close();
  },
};
