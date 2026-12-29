// Collaudo 140 — SAL, «Da guardare» e le correzioni non applicate prima di mandare il SAL al fornitore, e la bozza ferma
// a richiesta chiusa (disegno del Designer del 22/12/2026, 22:03 e 22:05). Funzioni VERE (identità, accesso, SAL) su
// liste finte con DATI INVENTATI (funzioni/collaudi/liste-sal-finte.js). Il SAL emesso Alfa 1 è del conteggio «emesso»
// (cinque voci e la nota), Beta 1 del conteggio B (una voce, poi due), Alfa 2 — già inviato — del conteggio A.
//
// PREVISIONE, scritta prima di girarlo (sul codice di prima: rosso dal punto 1):
//   1  bozza ferma a richiesta in Errore o senza richiesta, conteggio Verificato e Girato: passo 3, la frase del
//      fermo, niente «Approva»; in «Da fare» «▲ 3 · Bozza ferma»;
//   2  pagina al passo 4, cinque voci e nota: nel riquadro «Invio» la nota, poi «Da guardare · 5» con tre voci e
//      «Altre 2 ›», poi il pulsante, acceso; «Altre 2 ›» le apre sul posto; anche nell'anteprima;
//   3  una voce sola: «Da guardare: …» su una riga, senza numero e senza «Altre»; senza nota;
//   4  scheda del SAL emesso: le stesse due cose sopra «Invia al fornitore» e nell'anteprima;
//   5  già inviato: la nota resta, «Da guardare» non c'è; torna nell'anteprima di «Invia di nuovo»; «Chiudi» la toglie;
//   6  testo sconosciuto: si vede com'è; campo senza voci: niente; lettura del conteggio fallita: lo dice;
//   7  «Da fare»: «▲ 4 · Invia: da guardare»; senza indirizzo «manca l'indirizzo»; «Tocca a te» non cambia;
//   8  «Invia al fornitore»: durante «Annulla» tutto resta; a richiesta scritta «Da guardare» sparisce, la nota no;
//   9  a 390 e 360: niente di lato, «Altre» di almeno 44; nessun errore in console (oltre al 502 voluto).
// Dopo il Designer (28/12/2026 19:39; visti rossi prima): voci col pallino e 8 px; «e altre N voci» vale N nel titolo e
// in «Altre»; il ▲ fuori dallo span del testo, con la seconda riga nella colonna di «Da guardare»; frase del conteggio
// non letto e caso in peso 400; in scuro cambiano davvero `data-tema`, fondo e avviso, poi torna chiaro.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-140-guardare';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const STRETTO = { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const spazi = t => String(t || '').replace(/\s+/g, ' ').trim();
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];

const ALFA1 = '202610151200SalProvaAlfa1';
const ALFA2 = '202611201200SalProvaAlfa2';
const BETA1 = '202612011200SalProvaBeta1';

const PRONTO = 'SAL n. 1 pronto il 15/10 alle 17:00.';
const NOTA = 'Correzioni arrivate dopo il SAL già pronto: non applicate. Ci pensa l\'ufficio.';
const FERMA = 'Bozza ferma: la preparazione non è riuscita. Ci pensa l\'ufficio.';
const CINQUE = [
  'fra il SAL n. 2 (fino al 31/10/2026) e questo (dal 05/11/2026) mancano 4 giorni',
  'il totale è uguale a quello del SAL n. 2 (1.500,00 €), le righe no',
  'riga 4: controlla fase, attività e lavorazione',
  'riga 2 contestata, non è nel SAL',
  'riga aggiunta «Voce di prova»: manca la posizione',
];
const maiuscola = s => s.charAt(0).toUpperCase() + s.slice(1);
const DUE = [CINQUE[0], CINQUE[3]];
const ALTRE3 = 'e altre 3 voci: le ha l\'ufficio';

// Il colore dell'app viene da `data-tema`, non dal telefono: `emulateMedia` non basta.
const tema = async (p, quale) => {
  await p.evaluate(q => window.temaApp.imposta(q), quale);
  await p.waitForTimeout(250);
};
// Tavole per il Designer (leve SCHERMATE e TIMBRO).
const tavola = async (p, nome, larghezza, scuro = false) => {
  if (!process.env.SCHERMATE) return;
  fs.mkdirSync(process.env.SCHERMATE, { recursive: true });
  await tema(p, scuro ? 'scuro' : 'chiaro');
  await p.screenshot({ path: path.join(process.env.SCHERMATE, `AppTavolaDaGuardareSal${nome}${larghezza}${scuro ? 'Scuro' : 'Chiaro'}${process.env.TIMBRO || ''}Claude.png`), fullPage: true });
  await tema(p, 'chiaro');
};

module.exports = {
  nome: 'SAL: «Da guardare» e le correzioni non applicate, prima di mandare il SAL',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal } = await imp('src/sal.js');
    const finteMod = await imp('collaudi/liste-sal-finte.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const { CHIAVE_A, CHIAVE_B, CHIAVE_EMESSO } = finteMod;

    const finte = finteMod.creaListeSalFinte();
    finte.stato.invio = true;
    const d = finte.dati;
    const salDi = id => d.SalEmessiSalProva.find(r => r.Title === id);
    const conteggio = chiave => d.ConteggiSalProva.find(r => r.Title === chiave);
    const motivo = (chiave, t) => { conteggio(chiave).MotivoStato = t; };
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama });
    const sal = creaSal({ identita, liste, token: TOKEN });
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    let schedaRotta = false;
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal') && schedaRotta && dati && dati.azione === 'scheda') return { stato: 502, corpo: { esito: 'errore_lista', lista: 'conteggi' } };
      if (url.startsWith('/sal')) return sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, opzioni = PC) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
      }, segn);
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di prova ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi('Amministratore di prova') });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(200);
    };
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;
    const emesso = id => `#/sal/emesso?id=${id}`;
    const conta = (p, sel) => p.$$eval(sel, x => x.length).catch(() => 0);
    const visibili = p => p.$$eval('#sal-da-guardare .sal-dg-voce', x => x.filter(v => v.offsetParent !== null).map(v => v.innerText.trim()));
    // `a` sta prima di `b` nel documento.
    const prima = (p, a, b) => p.evaluate(([x, y]) => {
      const i = document.querySelector(x); const j = document.querySelector(y);
      return Boolean(i && j && (i.compareDocumentPosition(j) & Node.DOCUMENT_POSITION_FOLLOWING));
    }, [a, b]);
    // Il ▲ è un figlio dell'avviso, e accanto c'è lo span del solo testo.
    const segnoFuori = (p, sel) => p.$eval(sel, x => x.children.length === 2 && x.children[0].classList.contains('sal-avviso-segno') && !x.children[1].querySelector('.sal-avviso-segno')).catch(() => false);
    const stato = async p => ({ nota: spazi(await testo(p, '#sal-nota-correzioni')), guardare: spazi(await testo(p, '#sal-da-guardare')), altro: spazi(await testo(p, '#sal-nota-altro')) });
    const rigaDaFare = async (p, chiave) => spazi(await testo(p, `#sal-da-fare [data-sal="${chiave}"]`));

    const F = await dispositivo('F');
    const f = F.pagina;

    // --- 1 Bozza ferma a richiesta chiusa ------------------------------------------------------------
    registro.titolo('1 Bozza ferma a richiesta chiusa: Verificato e Girato');
    await vai(F, scheda(CHIAVE_B), '#sal-tutte-verdi');
    await f.click('#sal-tutte-verdi');
    await f.waitForSelector('#sal-approva', { timeout: 15000 });
    d.RichiesteGiroSalProva.push({ ID: 9001, Title: CHIAVE_B, Tipo: 'PreparaBozza', Richiesta: new Date().toISOString(), Stato: 'Errore', Esito: 'prova' });
    motivo(CHIAVE_B, FERMA);
    for (const s of ['Verificato', 'Girato']) {
      conteggio(CHIAVE_B).Stato = s;
      await vai(F, scheda(CHIAVE_B), '#sal-fascia');
      registro.controlla(`${s}: la frase del fermo, al passo 3, senza «Approva»`,
        spazi(await testo(f, '#sal-bozza-motivo-giro')).endsWith(FERMA) && (await f.$eval('#sal-fascia [aria-current="step"]', x => x.dataset.passo).catch(() => '')) === '3' && (await conta(f, '#sal-approva')) === 0,
        `${await testo(f, '#sal-bozza-motivo-giro')} | approva ${await conta(f, '#sal-approva')}`);
    }
    await vai(F, '#/sal?filtro=tutti', `#sal-da-fare [data-sal="${CHIAVE_B}"]`);
    registro.controlla('in «Da fare» «▲ 3 · Bozza ferma»', /▲ ?3 · Bozza ferma/.test(await rigaDaFare(f, CHIAVE_B)), await rigaDaFare(f, CHIAVE_B));
    d.RichiesteGiroSalProva.length = 0;
    // Senza nessuna richiesta: il giro ferma anche così (SAL, 28/12/2026).
    for (const s of ['Verificato', 'Girato']) {
      conteggio(CHIAVE_B).Stato = s;
      await vai(F, scheda(CHIAVE_B), '#sal-fascia');
      registro.controlla(`${s} senza richiesta: la frase del fermo, al passo 3, senza «Approva»`,
        spazi(await testo(f, '#sal-bozza-motivo-giro')).endsWith(FERMA) && (await conta(f, '#sal-approva')) === 0,
        `${await testo(f, '#sal-bozza-motivo-giro')} | approva ${await conta(f, '#sal-approva')}`);
    }
    await vai(F, '#/sal?filtro=tutti', `#sal-da-fare [data-sal="${CHIAVE_B}"]`);
    registro.controlla('senza richiesta, in «Da fare» «▲ 3 · Bozza ferma»', /▲ ?3 · Bozza ferma/.test(await rigaDaFare(f, CHIAVE_B)), await rigaDaFare(f, CHIAVE_B));

    // --- Il passo 4: Alfa 1 sul conteggio «emesso», Beta 1 su B, Alfa 2 (già inviato) su A -----------
    Object.assign(salDi(ALFA1), { ChiaveConteggio: CHIAVE_EMESSO, EmessoIl: '2026-11-25T15:00:00Z' });
    Object.assign(salDi(BETA1), { ChiaveConteggio: CHIAVE_B, EmessoIl: '2026-11-26T15:00:00Z', InvioA: 'A: ufficio@beta-prova.invalid' });
    Object.assign(salDi(ALFA2), { ChiaveConteggio: CHIAVE_A });
    conteggio(CHIAVE_B).Stato = 'Emesso';
    conteggio(CHIAVE_A).Stato = 'Emesso';
    // Il numero del conteggio è quello del suo SAL emesso: la voce sui numeri diversi è del collaudo 148.
    conteggio(CHIAVE_EMESSO).NumeroSal = salDi(ALFA1).NumeroSal;
    conteggio(CHIAVE_A).NumeroSal = salDi(ALFA2).NumeroSal;
    motivo(CHIAVE_EMESSO, ''); motivo(CHIAVE_B, ''); motivo(CHIAVE_A, `${NOTA} ${PRONTO} Da guardare: ${DUE.join('; ')}.`);
    await vai(F, '#/sal', '#sal-da-fare-titolo');
    const toccaPrima = spazi(await testo(f, '#sal-da-fare [data-filtro="te"]'));

    motivo(CHIAVE_EMESSO, `${NOTA} ${PRONTO} Da guardare: ${CINQUE.join('; ')}.`);
    motivo(CHIAVE_B, `${PRONTO} Da guardare: ${CINQUE[3]}.`);

    // --- 2 Cinque voci e la nota, pagina al passo 4 ----------------------------------------------------
    registro.titolo('2 Pagina al passo 4: cinque voci e la nota');
    await vai(F, scheda(CHIAVE_EMESSO), '#sal-manda-subito');
    let s = await stato(f);
    registro.controlla('la nota, com\'è', s.nota === `▲ ${NOTA}`, s.nota);
    registro.controlla('«Da guardare · 5», tre voci a vista con la maiuscola', /^▲ ?Da guardare · 5 /.test(s.guardare) && JSON.stringify(await visibili(f)) === JSON.stringify(CINQUE.slice(0, 3).map(maiuscola)), `${s.guardare} | ${JSON.stringify(await visibili(f))}`);
    registro.controlla('«Altre 2 ›»', spazi(await testo(f, '#sal-dg-altre')) === 'Altre 2 ›', await testo(f, '#sal-dg-altre'));
    registro.controlla('nel riquadro «Invio»: nota, poi «Da guardare», poi il pulsante, acceso',
      (await prima(f, '#sal-invio #sal-nota-correzioni', '#sal-invio #sal-da-guardare')) && (await prima(f, '#sal-invio #sal-da-guardare', '#sal-invio #sal-manda-subito'))
      && !(await f.$eval('#sal-manda-subito', b => b.disabled)) && (await f.$eval('#sal-manda-subito', b => b.classList.contains('btn-successo'))));
    registro.controlla('niente «SAL n. 1 pronto» nel riquadro', !/pronto il 15\/10/.test(await testo(f, '#sal-invio')), await testo(f, '#sal-invio'));
    const elenco = await f.$eval('#sal-da-guardare .sal-dg-voci', u => ({ segno: getComputedStyle(u).listStyleType, stacco: getComputedStyle(u.children[1]).marginTop }));
    registro.controlla('voci col pallino, staccate di 8 px', elenco.segno === 'disc' && elenco.stacco === '8px', JSON.stringify(elenco));
    await tavola(f, 'Passo4CinqueVociENota', 1536);
    await tavola(f, 'Passo4CinqueVociENota', 1536, true);
    await f.click('#sal-dg-altre');
    registro.controlla('«Altre 2 ›» apre sul posto le cinque', JSON.stringify(await visibili(f)) === JSON.stringify(CINQUE.map(maiuscola)) && (await conta(f, '#sal-dg-altre')) === 0, JSON.stringify(await visibili(f)));
    await f.click('#sal-manda');
    await f.waitForSelector('#sal-anteprima', { timeout: 5000 });
    s = await stato(f);
    registro.controlla('nell\'anteprima ci sono tutte e due, sopra «Invia il PDF», e le voci restano aperte',
      s.nota.endsWith(NOTA) && /Da guardare · 5/.test(s.guardare) && (await visibili(f)).length === 5 && (await prima(f, '#sal-da-guardare', '#sal-ant-manda')), JSON.stringify(s));

    // --- 3 Una voce -----------------------------------------------------------------------------------
    registro.titolo('3 Una voce sola: tutto su una riga');
    await vai(F, scheda(CHIAVE_B), '#sal-manda-subito');
    s = await stato(f);
    const altezza = await f.$eval('#sal-da-guardare .sal-dg-testo', x => ({ h: x.getBoundingClientRect().height, riga: parseFloat(getComputedStyle(x).lineHeight) || 24 })).catch(() => null);
    registro.controlla('«Da guardare: riga 2 contestata, non è nel SAL», senza numero e senza «Altre»', s.guardare === `▲ Da guardare: ${CINQUE[3]}` && (await conta(f, '#sal-dg-altre')) === 0 && s.nota === '', s.guardare);
    registro.controlla('il titolo e la voce stanno nello stesso paragrafo', Boolean(altezza) && altezza.h <= altezza.riga * 2 + 2, JSON.stringify(altezza));
    await tavola(f, 'Passo4UnaVoce', 1536);

    // --- 4 Scheda del SAL emesso ------------------------------------------------------------------------
    registro.titolo('4 Scheda del SAL emesso: le stesse due cose');
    await vai(F, emesso(ALFA1), '#sal-manda');
    s = await stato(f);
    registro.controlla('nota e «Da guardare · 5» sopra «Invia al fornitore»',
      s.nota.endsWith(NOTA) && /Da guardare · 5/.test(s.guardare) && (await prima(f, '#sal-nota-correzioni', '#sal-da-guardare')) && (await prima(f, '#sal-da-guardare', '#sal-manda')), JSON.stringify(s));
    motivo(CHIAVE_B, `${PRONTO} Da guardare: ${DUE.join('; ')}.`);
    await vai(F, emesso(BETA1), '#sal-manda');
    registro.controlla('Beta: «Da guardare · 2», le due voci, senza «Altre»', /Da guardare · 2/.test((await stato(f)).guardare) && (await visibili(f)).length === 2 && (await conta(f, '#sal-dg-altre')) === 0, (await stato(f)).guardare);
    await tavola(f, 'SchedaEmessoDueVoci', 1536);
    motivo(CHIAVE_B, `${PRONTO} Da guardare: ${CINQUE.slice(0, 4).join('; ')}.`);
    await vai(F, emesso(BETA1), '#sal-manda');
    registro.controlla('quattro voci: tre a vista e «Un\'altra ›»', (await visibili(f)).length === 3 && spazi(await testo(f, '#sal-dg-altre')) === 'Un\'altra ›', await testo(f, '#sal-dg-altre'));
    motivo(CHIAVE_B, `${PRONTO} Da guardare: ${CINQUE.slice(0, 4).join('; ')}; ${ALTRE3}.`);
    await vai(F, emesso(BETA1), '#sal-manda');
    registro.controlla('quattro voci e «e altre 3 voci»: «Da guardare · 7» e «Altre 4 ›»', /Da guardare · 7/.test((await stato(f)).guardare) && spazi(await testo(f, '#sal-dg-altre')) === 'Altre 4 ›', `${(await stato(f)).guardare} | ${await testo(f, '#sal-dg-altre')}`);
    motivo(CHIAVE_B, `${PRONTO} Da guardare: ${DUE.join('; ')}; ${ALTRE3}.`);
    await vai(F, emesso(BETA1), '#sal-manda');
    registro.controlla('due voci e «e altre 3 voci»: «Da guardare · 5», tre a vista, senza «Altre»', /Da guardare · 5/.test((await stato(f)).guardare) && (await visibili(f)).length === 3 && (await conta(f, '#sal-dg-altre')) === 0, (await stato(f)).guardare);
    motivo(CHIAVE_B, `${NOTA} Da guardare: ${DUE.join('; ')}.`);
    await vai(F, emesso(BETA1), '#sal-manda');
    await f.click('#sal-manda');
    await f.waitForSelector('#sal-anteprima', { timeout: 5000 });
    s = await stato(f);
    registro.controlla('anteprima con due voci e la nota', s.nota.endsWith(NOTA) && /Da guardare · 2/.test(s.guardare), JSON.stringify(s));
    await tavola(f, 'AnteprimaDueVociENota', 1536);

    // --- 5 Già inviato ------------------------------------------------------------------------------------
    registro.titolo('5 Già inviato: la nota resta, «Da guardare» torna solo con «Invia di nuovo»');
    await vai(F, emesso(ALFA2), '#sal-manda');
    s = await stato(f);
    registro.controlla('la nota c\'è, «Da guardare» no', s.nota.endsWith(NOTA) && s.guardare === '', JSON.stringify(s));
    await f.click('#sal-manda');
    await f.waitForSelector('#sal-anteprima', { timeout: 5000 });
    s = await stato(f);
    registro.controlla('anteprima di «Invia di nuovo»: tutte e due', s.nota.endsWith(NOTA) && /Da guardare · 2/.test(s.guardare), JSON.stringify(s));
    await f.click('#sal-ant-chiudi');
    registro.controlla('«Chiudi»: «Da guardare» sparisce, la nota resta', (await conta(f, '#sal-da-guardare')) === 0 && (await conta(f, '#sal-nota-correzioni')) === 1);

    // --- 6 Testo sconosciuto, campo senza voci, lettura fallita ----------------------------------------------
    registro.titolo('6 Testo sconosciuto, niente da guardare, conteggio non letto');
    motivo(CHIAVE_B, 'Testo di prova che il giro non scrive.');
    await vai(F, emesso(BETA1), '#sal-manda');
    registro.controlla('il testo sconosciuto si vede com\'è', (await stato(f)).altro === '▲ Testo di prova che il giro non scrive.', (await stato(f)).altro);
    registro.controlla('testo sconosciuto: il ▲ fuori dallo span del testo', await segnoFuori(f, '#sal-nota-altro'), await f.$eval('#sal-nota-altro', x => x.innerHTML));
    await vai(F, scheda(CHIAVE_B), '#sal-manda-subito');
    registro.controlla('anche alla pagina al passo 4', (await stato(f)).altro === '▲ Testo di prova che il giro non scrive.', (await stato(f)).altro);
    motivo(CHIAVE_B, PRONTO);
    await vai(F, emesso(BETA1), '#sal-manda');
    s = await stato(f);
    registro.controlla('solo «SAL pronto»: nessun avviso', s.nota === '' && s.guardare === '' && s.altro === '' && (await conta(f, '#sal-dg-non-letto')) === 0, JSON.stringify(s));
    schedaRotta = true;
    await vai(F, emesso(BETA1), '#sal-manda');
    const perche = spazi(await testo(f, '#sal-dg-perche'));
    registro.controlla('conteggio non letto: lo dice sopra il pulsante, che resta',
      spazi(await testo(f, '#sal-dg-non-letto')).startsWith('▲ Non leggo cosa c\'è da guardare prima di inviare.') && (await prima(f, '#sal-dg-non-letto', '#sal-manda')), await testo(f, '#sal-invio'));
    registro.controlla('col caso preciso, il codice tecnico nel title e «Riprova» di almeno 44',
      perche.length > 10 && /502/.test(await f.$eval('#sal-dg-perche', x => x.title).catch(() => '')) && (await f.$eval('#sal-dg-riprova', b => b.getBoundingClientRect().height).catch(() => 0)) >= 44,
      `${perche} | ${await f.$eval('#sal-dg-perche', x => x.title).catch(() => '(manca)')}`);
    const pesi = await f.$$eval('#sal-dg-non-letto .sal-dg-testo', x => x.map(v => getComputedStyle(v).fontWeight));
    registro.controlla('la frase semibold, il caso in 400', JSON.stringify(pesi) === '["600","400"]', JSON.stringify(pesi));
    schedaRotta = false;
    motivo(CHIAVE_B, `${PRONTO} Da guardare: ${CINQUE[3]}.`);
    await f.click('#sal-dg-riprova', { timeout: 3000 }).catch(() => {});
    await f.waitForSelector('#sal-da-guardare', { timeout: 10000 }).catch(() => {});
    registro.controlla('«Riprova» rilegge: compaiono le voci e l\'avviso sparisce', (await conta(f, '#sal-dg-non-letto')) === 0 && /Da guardare:/.test((await stato(f)).guardare), await testo(f, '#sal-invio'));

    // --- 7 Da fare -----------------------------------------------------------------------------------------
    registro.titolo('7 «Da fare»: «4 · Invia: da guardare»');
    motivo(CHIAVE_B, `${PRONTO} Da guardare: ${CINQUE[3]}.`);
    await vai(F, '#/sal', `#sal-da-fare [data-sal="${CHIAVE_EMESSO}"]`);
    for (const k of [CHIAVE_EMESSO, CHIAVE_B]) registro.controlla(`${k.split('/')[0]}: «▲ 4 · Invia: da guardare», «Controlla e invia»`, /▲ ?4 · Invia: da guardare/.test(await rigaDaFare(f, k)) && /Controlla e invia/.test(await rigaDaFare(f, k)), await rigaDaFare(f, k));
    registro.controlla(`«Tocca a te» come senza cose da guardare (${toccaPrima})`, spazi(await testo(f, '#sal-da-fare [data-filtro="te"]')) === toccaPrima && /Tocca a te · 2/.test(toccaPrima), await testo(f, '#sal-da-fare [data-filtro="te"]'));
    await tavola(f, 'DaFare', 1536);
    salDi(BETA1).InvioA = '';
    await vai(F, '#/sal', `#sal-da-fare [data-sal="${CHIAVE_B}"]`);
    registro.controlla('senza indirizzo: «manca l\'indirizzo» ha la precedenza', /4 · Invia: manca l'indirizzo/.test(await rigaDaFare(f, CHIAVE_B)) && !/da guardare/.test(await rigaDaFare(f, CHIAVE_B)), await rigaDaFare(f, CHIAVE_B));
    await vai(F, scheda(CHIAVE_B), '#sal-invio-stato');
    registro.controlla('nella pagina senza indirizzo non c\'è pulsante d\'invio: resta l\'avviso, senza «Da guardare»', /Manca l'indirizzo/.test(await testo(f, '#sal-invio-stato')) && (await conta(f, '#sal-manda, #sal-manda-subito')) === 0 && (await conta(f, '#sal-da-guardare')) === 0, await testo(f, '#sal-invio'));
    await vai(F, emesso(BETA1), '#sal-manda');
    registro.controlla('nella scheda emessa senza indirizzo il pulsante c\'è, spento: «Da guardare» sopra', (await f.$eval('#sal-manda', b => b.disabled)) && (await prima(f, '#sal-da-guardare', '#sal-manda')), await testo(f, '#sal-invio'));
    salDi(BETA1).InvioA = 'A: ufficio@beta-prova.invalid';

    // --- 8 L'invio ---------------------------------------------------------------------------------------------
    registro.titolo('8 «Invia al fornitore»: «Da guardare» sparisce a richiesta scritta, la nota no');
    await vai(F, scheda(CHIAVE_EMESSO), '#sal-manda-subito');
    await f.click('#sal-manda-subito');
    await f.waitForSelector('#sal-invio-annullabile', { timeout: 10000 });
    s = await stato(f);
    registro.controlla('durante «Annulla» restano tutte e due', s.nota.endsWith(NOTA) && /Da guardare · 5/.test(s.guardare), JSON.stringify(s));
    await f.waitForSelector('#sal-invio-stato[data-invio="aperta"]', { timeout: 20000 }).catch(() => {});
    await f.waitForTimeout(500);
    s = await stato(f);
    registro.controlla('a richiesta scritta: la nota resta, «Da guardare» no', d.RichiesteGiroSalProva.filter(x => x.Tipo === 'InviaSal').length === 1 && s.nota.endsWith(NOTA) && s.guardare === '', JSON.stringify(s));

    // --- 9 Telefono ----------------------------------------------------------------------------------------------
    registro.titolo('9 Al telefono, 390 e 360');
    d.RichiesteGiroSalProva.length = 0;
    for (const [opzioni, larghezza] of [[TELEFONO, 390], [STRETTO, 360]]) {
      const P = await dispositivo(`P${larghezza}`, opzioni);
      for (const [hash, sel, nome] of [[scheda(CHIAVE_EMESSO), '#sal-manda-subito', 'pagina'], [emesso(ALFA1), '#sal-manda', 'scheda emessa']]) {
        await vai(P, hash, sel);
        if (larghezza === 360 && nome === 'pagina') await tavola(P.pagina, 'Passo4CinqueVociENota', 360);
        const m = await P.pagina.evaluate(() => {
          const r = document.querySelector('#sal-dg-altre')?.getBoundingClientRect();
          return { largo: document.documentElement.scrollWidth > window.innerWidth + 1, w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0 };
        });
        registro.controlla(`${larghezza} ${nome}: niente di lato, «Altre» almeno 44`, !m.largo && m.w >= 44 && m.h >= 44, JSON.stringify(m));
        const a = await P.pagina.evaluate(() => {
          const giro = document.createRange();
          giro.selectNodeContents(document.querySelector('#sal-nota-correzioni'));
          const colonna = document.querySelector('#sal-da-guardare .sal-dg-corpo').getBoundingClientRect().left;
          const righe = [...giro.getClientRects()].filter(r => r.width > 1);
          // Le righe dopo la prima partono dalla colonna del testo di «Da guardare».
          const sotto = Math.min(...righe.filter(r => r.top > righe[0].top + 8).map(r => r.left));
          return { colonna: Math.round(colonna), sotto: Math.round(sotto) };
        });
        registro.controlla(`${larghezza} ${nome}: la seconda riga della nota sta nella colonna di «Da guardare», non sotto il ▲`, Number.isFinite(a.sotto) && Math.abs(a.sotto - a.colonna) <= 1, JSON.stringify(a));
        registro.controlla(`${larghezza} ${nome}: nella nota il ▲ è fuori dallo span del testo`, await segnoFuori(P.pagina, '#sal-nota-correzioni'));
      }
    }

    // --- Tema scuro --------------------------------------------------------------------------------------------
    registro.titolo('Tema scuro: cambia davvero, poi torna chiaro');
    await vai(F, emesso(ALFA1), '#sal-da-guardare');
    const colori = () => f.evaluate(() => ({ tema: document.documentElement.dataset.tema, fondo: getComputedStyle(document.body).backgroundColor, avviso: getComputedStyle(document.querySelector('#sal-da-guardare')).backgroundColor }));
    const chiaro = await colori();
    await tema(f, 'scuro');
    const scuro = await colori();
    registro.controlla('in scuro cambiano data-tema, il fondo e l\'avviso', chiaro.tema === 'chiaro' && scuro.tema === 'scuro' && scuro.fondo !== chiaro.fondo && scuro.avviso !== chiaro.avviso, JSON.stringify({ chiaro, scuro }));
    await tema(f, 'chiaro');
    registro.controlla('e torna chiaro', JSON.stringify(await colori()) === JSON.stringify(chiaro), JSON.stringify(await colori()));

    // --- Console -----------------------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), ['status of 502 (Bad Gateway)']);
    for (const x of tutti) await x.contesto.close();
  },
};
