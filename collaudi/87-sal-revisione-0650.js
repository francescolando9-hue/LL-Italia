// Collaudo 87 — SAL, revisione di Francesco del 10/12/2026 (0.65.0), punti 1, 5,
// 6 e 9. Funzione vera del SAL (funzioni/src/sal.js) su liste finte con DATI
// INVENTATI (funzioni/collaudi/liste-sal-finte.js), con la condivisione di
// prova per «Apri» degli Excel e percorsi di prova sotto L:.
//
// PREVISIONE (consegna 0.65.0 e DESIGN.md, «SAL da PC, dalla 0.65.0»):
//   1  punto 1: nella riga da rivedere, accanto a «Posizione», «Fase · attività ·
//      lavorazione» = «Strutture › Pilastri» (la lavorazione N/D non si scrive);
//   2  punto 6: all'ingresso i due SAL da validare sono chiusi, righe di almeno
//      56 px col riassunto «✓ 4 tornano · ! 2 da verificare» e la linguetta ▸;
//      se ne aprono due; l'ultimo aperto ha il filo blu; la linguetta diventa ▾;
//      la riga intera si tocca; la tastiera (Invio) apre e chiude;
//   3  punto 5: «Documenti» segue l'ultimo aperto («Documenti del SAL n. 3 ·
//      Fornitore Prova Alfa · SNZ2.2», poi Beta), tre righe fisse in ordine;
//      «Apri» del conteggio sotto L: è `ms-excel:ofe|u|file://SRVPROVA/CONDIV/…`;
//      il PDF senza «Apri», con «Copia il percorso» e la riga che dice come;
//      chiuso l'ultimo, «Documenti» torna al SAL aperto prima;
//   4  punto 9: nella scheda di Alfa «Tutte le righe del fornitore · 6», ogni riga
//      col testo del fornitore e sotto «Strutture › Pilastri» o «Murature ›
//      Tramezzi»; le righe 3 e 5 dicono che sono fra le da verificare; in «Il
//      nostro SAL» la legenda del «—» e «da verificare» sotto le righe 3 e 5;
//   5  schermate per il Designer: riepilogo a 1536 e 1920, chiaro e scuro; la
//      scheda al telefono a 360; nessun testo sotto 14 px, niente di lato;
//      nessun errore in console.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0650';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true };
const BR = '\\';
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];

module.exports = {
  nome: 'SAL: revisione 0.65.0 (fase nella riga, «Da fare per te» compatto, «Documenti», righe del fornitore)',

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

    const finte = finteMod.creaListeSalFinte();
    const { CHIAVE_A, CHIAVE_B } = finteMod;
    // Percorsi di prova sotto L: (inventati): il conteggio di Alfa si apre in Excel.
    const contA = finte.dati.ConteggiSalProva.find(x => x.Title === CHIAVE_A);
    contA.FileConteggio = ['L:', 'ArchivioProva', 'Conteggi', '202612091948ConteggioProva1.xlsx'].join(BR);
    const contB = finte.dati.ConteggiSalProva.find(x => x.Title === CHIAVE_B);
    contB.BozzaSal = ['L:', 'ArchivioProva', 'SL', '202612100900BozzaProvaBeta1.xlsx'].join(BR);
    const alfa1 = finte.dati.SalEmessiSalProva.find(x => x.Title === '202610151200SalProvaAlfa1');
    Object.assign(alfa1, { ChiaveConteggio: CHIAVE_A, PercorsoPdf: ['L:', 'ArchivioProva', 'SL', '202610151200SalProvaAlfa1.pdf'].join(BR) });

    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, ora: () => Date.now() });
    const sal = creaSal({ identita, liste, token: TOKEN, excel: [BR, 'SRVPROVA', 'CONDIV'].join(BR) });
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal')) return sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, persona, { opzioni = PC } = {}) {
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
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(persona) });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(150);
    };
    const conta = (p, sel) => p.$$eval(sel, x => x.length).catch(() => 0);
    const aspetta = (p, fn, arg, timeout = 15000) => p.waitForFunction(fn, arg, { timeout }).then(() => true).catch(() => false);
    const CARTELLA = path.join(__dirname, 'materiale', 'schermate0650-sal');
    const foto = async (t, nome) => {
      fs.mkdirSync(CARTELLA, { recursive: true });
      await t.pagina.screenshot({ path: path.join(CARTELLA, `${nome}.png`), fullPage: true });
    };
    const fotoIntera = async (t, nome, larghezza, alto0 = 864) => {
      const alto = await t.pagina.evaluate(() => Math.ceil(document.querySelector('#sal-corpo').getBoundingClientRect().bottom + 40));
      await t.pagina.setViewportSize({ width: larghezza, height: Math.max(alto0, alto) });
      await t.pagina.waitForTimeout(150);
      await foto(t, nome);
      await t.pagina.setViewportSize({ width: larghezza, height: alto0 });
    };
    const misure = p => p.evaluate(() => {
      const largo = document.documentElement.scrollWidth > window.innerWidth + 1;
      const piccoli = [...document.querySelectorAll('#sal-corpo *')]
        .filter(x => x.offsetParent !== null && x.childNodes.length && [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
        .map(x => ({ t: x.innerText.trim().slice(0, 30), px: parseFloat(getComputedStyle(x).fontSize) }))
        .filter(x => x.px < 14);
      return { largo, piccoli };
    });

    const F = await dispositivo('F', 'Amministratore di prova');
    const f = F.pagina;

    // --- 2 «Da fare per te» compatto ------------------------------------------------------
    registro.titolo('2 Punto 6: «Da fare per te» compatto');
    await vai(F, '#/sal', '#sal-da-fare');
    registro.controlla('all\'ingresso i due SAL sono chiusi, nessun dettaglio', (await conta(f, '[data-linguetta][aria-expanded="false"]')) === 2 && (await conta(f, '.sal-aperto')) === 0);
    const rigaA = await f.$eval(`[data-linguetta="${CHIAVE_A}"]`, b => ({ alto: b.getBoundingClientRect().height, t: b.innerText.replace(/\s+/g, ' ').trim() }));
    registro.controlla('la riga chiusa: alta almeno 56, «SNZ2.2 · SAL n. 3», «✓ 4 tornano · ! 2 da verificare», linguetta ▸',
      rigaA.alto >= 56 && /SNZ2\.2 · SAL n\. 3/.test(rigaA.t) && /✓ 4 tornano · ! 2 da verificare/.test(rigaA.t) && /▸/.test(rigaA.t), JSON.stringify(rigaA));
    registro.controlla('senza SAL aperto, «Documenti» dice di aprirne uno', (await testo(f, '#sal-documenti-vuoto')).trim() === 'Apri un SAL per vedere i suoi documenti.');
    // Si tocca la riga intera, non solo la linguetta: un punto a sinistra, sul nome.
    const box = await f.$eval(`[data-linguetta="${CHIAVE_A}"] .sal-tit`, x => { const r = x.getBoundingClientRect(); return { x: r.left + 5, y: r.top + r.height / 2 }; });
    await f.mouse.click(box.x, box.y);
    await f.waitForSelector(`.sal-aperto[data-chiave="${CHIAVE_A}"] .sal-riga-centro`, { timeout: 15000 });
    registro.controlla('toccando il nome si apre Alfa: ▾, aria-expanded, filo blu', (await f.$eval(`[data-linguetta="${CHIAVE_A}"]`, b => b.getAttribute('aria-expanded') === 'true' && /▾/.test(b.innerText)))
      && (await f.$eval(`[data-sal="${CHIAVE_A}"]`, x => x.classList.contains('sal-ultimo') && getComputedStyle(x).borderLeftWidth === '4px')));

    // --- 1 Fase, attività e lavorazione ----------------------------------------------------
    registro.titolo('1 Punto 1: fase, attività e lavorazione nella riga');
    const fase3 = await testo(f, `.sal-aperto[data-chiave="${CHIAVE_A}"] .sal-riga-centro[data-riga="3"] [data-campo="fase"]`);
    registro.controlla('riga 3: «Fase · attività · lavorazione Strutture › Pilastri», senza N/D', /Fase · attività · lavorazione\s+Strutture › Pilastri$/.test(fase3.trim()) && !/N\/D/.test(fase3), fase3);
    const ordineCampi = await f.$$eval(`.sal-aperto[data-chiave="${CHIAVE_A}"] .sal-riga-centro[data-riga="3"] [data-campo]`, x => x.map(c => c.dataset.campo).join(','));
    registro.controlla('accanto alla posizione (subito dopo, se c\'è)', /fase/.test(ordineCampi) && (!/posizione/.test(ordineCampi) || /posizione,fase/.test(ordineCampi)), ordineCampi);
    const fun = await f.evaluate(async () => {
      const { faseAttivitaDi } = await import('./modules/sal/centro.js');
      return [faseAttivitaDi({ fase: 'Cantiere', attivita: 'Magazzino', lavorazione: 'Contributo magazzino' }), faseAttivitaDi({ fase: 'N/D', attivita: '', lavorazione: '' }), faseAttivitaDi({ fase: 'Cantiere', attivita: '', lavorazione: '—' })];
    });
    registro.controlla('con la lavorazione «Cantiere › Magazzino › Contributo magazzino»; tutto vuoto: niente; senza attività: «Cantiere › —»',
      fun[0] === 'Cantiere › Magazzino › Contributo magazzino' && fun[1] === '' && fun[2] === 'Cantiere › —', JSON.stringify(fun));

    // --- 3 «Documenti» -------------------------------------------------------------------------
    registro.titolo('3 Punto 5: «Documenti» segue il SAL aperto');
    await aspetta(f, () => /Alfa/.test((document.querySelector('#sal-documenti-titolo') || {}).innerText || ''));
    registro.controlla('«Documenti del SAL n. 3 · Fornitore Prova Alfa · SNZ2.2»', (await testo(f, '#sal-documenti-titolo')).trim() === 'Documenti del SAL n. 3 · Fornitore Prova Alfa · SNZ2.2', await testo(f, '#sal-documenti-titolo'));
    const docsA = await f.$$eval('#sal-documenti [data-documento]', x => x.map(d => `${d.dataset.documento}:${d.querySelector('.sal-tit').innerText.trim()}`));
    registro.controlla('tre righe in ordine: «SAL in PDF», «Conteggio del fornitore», «Il nostro SAL»', docsA.join('|') === 'pdf:SAL in PDF|conteggio:Conteggio del fornitore|bozza:Il nostro SAL', docsA.join('|'));
    const apriC = await f.$eval('[data-documento="conteggio"] .sal-apri-doc', a => ({ t: a.innerText.trim(), h: a.getAttribute('href') })).catch(() => null);
    registro.controlla('«Apri» del conteggio sotto L: apre in Excel sulla condivisione', Boolean(apriC) && apriC.t === 'Apri'
      && apriC.h === 'ms-excel:ofe|u|file://SRVPROVA/CONDIV/ArchivioProva/Conteggi/202612091948ConteggioProva1.xlsx', JSON.stringify(apriC));
    registro.controlla('il conteggio: «creato il 09/12/2026»', /creato il 09\/12\/2026/.test(await testo(f, '[data-documento="conteggio"]')), await testo(f, '[data-documento="conteggio"]'));
    const pdf = await testo(f, '[data-documento="pdf"]');
    registro.controlla('il PDF: «creato il 15/10/2026», niente «Apri», «Copia il percorso» e come aprirlo', /creato il 15\/10\/2026/.test(pdf) && !/emesso il/.test(pdf)
      && (await conta(f, '[data-documento="pdf"] .sal-apri-doc')) === 0 && (await conta(f, '[data-documento="pdf"] .sal-copia-percorso')) === 1 && /incollalo in Esplora file/.test(pdf), pdf);
    registro.controlla('«Il nostro SAL» di Alfa non c\'è: «Non ancora creato», senza pulsanti', /Non ancora creato/.test(await testo(f, '[data-documento="bozza"]')) && (await conta(f, '[data-documento="bozza"] .btn')) === 0);
    registro.controlla('Alfa non è stato mandato: niente riga della mail', (await conta(f, '[data-documento="mail"]')) === 0);
    // Il secondo SAL, da tastiera: Tab fino alla sua riga, Invio.
    await f.focus(`[data-linguetta="${CHIAVE_B}"]`);
    await f.keyboard.press('Enter');
    await aspetta(f, () => /Beta/.test((document.querySelector('#sal-documenti-titolo') || {}).innerText || ''));
    registro.controlla('con Invio si apre Beta: due SAL aperti, filo blu su Beta, «Documenti» di Beta', (await conta(f, '.sal-sal-aperto')) === 2
      && (await conta(f, `[data-sal="${CHIAVE_B}"].sal-ultimo`)) === 1 && (await conta(f, '.sal-ultimo')) === 1
      && (await testo(f, '#sal-documenti-titolo')).trim() === 'Documenti del SAL n. 1 · Fornitore Prova Beta · MNG', await testo(f, '#sal-documenti-titolo'));
    registro.controlla('Beta: il PDF non c\'è («Non ancora creato»), «Il nostro SAL» c\'è con «Apri»', /Non ancora creato/.test(await testo(f, '[data-documento="pdf"]'))
      && (await conta(f, '[data-documento="bozza"] .sal-apri-doc')) === 1 && /creato il 10\/12\/2026/.test(await testo(f, '[data-documento="bozza"]')));
    registro.controlla('l\'indirizzo ricorda i due aperti', (await f.evaluate(() => location.hash)) === `#/sal?aperto=${encodeURIComponent(CHIAVE_A)}&aperto=${encodeURIComponent(CHIAVE_B)}`, await f.evaluate(() => location.hash));

    // --- 5 Schermate e misure ----------------------------------------------------------------
    registro.titolo('5 Schermate per il Designer, a 1536 e 1920, chiaro e scuro');
    for (const larghezza of [1536, 1920]) {
      for (const tema of ['chiaro', 'scuro']) {
        await f.setViewportSize({ width: larghezza, height: 864 });
        await vai(F, `#/sal?aperto=${encodeURIComponent(CHIAVE_A)}&aperto=${encodeURIComponent(CHIAVE_B)}`, '#sal-documenti [data-documento="pdf"]');
        await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
        await f.waitForTimeout(200);
        const m = await misure(f);
        registro.controlla(`${larghezza} ${tema}: niente di lato, nessun testo sotto 14 px`, !m.largo && m.piccoli.length === 0, JSON.stringify(m.piccoli).slice(0, 200));
        await fotoIntera(F, `pc-${larghezza}-${tema}-riepilogo-due-aperti`, larghezza);
        await vai(F, '#/sal', '#sal-documenti-vuoto');
        await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
        await f.waitForTimeout(150);
        await fotoIntera(F, `pc-${larghezza}-${tema}-riepilogo-ingresso`, larghezza);
        await vai(F, `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_A)}`, '#sal-compatte');
        await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
        await f.waitForTimeout(150);
        await fotoIntera(F, `pc-${larghezza}-${tema}-righe-del-fornitore`, larghezza);
        await f.click('.sal-vista-righe [data-vista="nostro"]');
        await f.waitForSelector('#sal-nostro');
        await fotoIntera(F, `pc-${larghezza}-${tema}-il-nostro-sal`, larghezza);
      }
    }
    await f.setViewportSize({ width: 1536, height: 864 });
    await f.evaluate(() => window.temaApp && window.temaApp.imposta('chiaro'));

    // --- 3b Chiuso l'ultimo, «Documenti» torna al precedente ---------------------------------
    registro.titolo('3b Chiuso l\'ultimo aperto');
    await vai(F, `#/sal?aperto=${encodeURIComponent(CHIAVE_A)}&aperto=${encodeURIComponent(CHIAVE_B)}`, '#sal-documenti [data-documento="pdf"]');
    await f.click(`[data-linguetta="${CHIAVE_B}"]`);
    await aspetta(f, () => /Alfa/.test((document.querySelector('#sal-documenti-titolo') || {}).innerText || ''));
    registro.controlla('chiuso Beta: «Documenti» torna ad Alfa, il filo su Alfa', /Fornitore Prova Alfa/.test(await testo(f, '#sal-documenti-titolo'))
      && (await conta(f, `[data-sal="${CHIAVE_A}"].sal-ultimo`)) === 1 && (await conta(f, '.sal-sal-aperto')) === 1);

    // --- 4 Righe del fornitore e «Il nostro SAL» -----------------------------------------------
    registro.titolo('4 Punto 9: tutte le righe del fornitore');
    await vai(F, `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_A)}`, '#sal-compatte');
    registro.controlla('«Tutte le righe del fornitore · 6» sotto le «Da verificare · 2»', (await testo(f, '#sal-altre-titolo')).trim() === 'Tutte le righe del fornitore · 6'
      && (await f.evaluate(() => document.querySelector('#sal-da-rivedere').compareDocumentPosition(document.querySelector('#sal-altre-titolo')) & Node.DOCUMENT_POSITION_FOLLOWING)) > 0);
    const brevi = await f.$$eval('#sal-compatte .sal-compatta > summary', x => x.map(s => ({ v: s.querySelector('.sal-breve-testo').innerText.trim(), fal: s.querySelector('[data-fase-riga]').innerText.trim() })));
    registro.controlla('ogni riga: il testo del fornitore e sotto fase › attività', brevi.length === 6 && brevi.every((b, i) => b.v === `Voce di prova numero ${i + 1}` && b.fal === ((i + 1) % 2 ? 'Strutture › Pilastri' : 'Murature › Tramezzi')), JSON.stringify(brevi.slice(0, 2)));
    await f.click('#sal-compatte [data-compatta="3"] > summary');
    registro.controlla('la riga 3 aperta in fondo rimanda a quella grande, senza doppioni dei pulsanti', /fra le righe da verificare, qui sopra/.test(await testo(f, '#sal-compatte [data-compatta="3"]'))
      && (await conta(f, '#sal-compatte [data-compatta="3"] .sal-scelta')) === 0);
    const primaHash = await f.evaluate(() => location.hash);
    await f.click('#sal-compatte [data-vai-riga="3"]');
    await f.waitForTimeout(300);
    registro.controlla('«vai alla riga 3» porta alla riga grande senza cambiare l\'indirizzo', (await f.evaluate(() => location.hash)) === primaHash
      && (await f.$eval('#sal-riga-3', x => { const r = x.getBoundingClientRect(); return r.top < window.innerHeight && r.bottom > 0; })));
    await f.click('.sal-vista-righe [data-vista="nostro"]');
    await f.waitForSelector('#sal-nostro');
    registro.controlla('«Il nostro SAL»: la legenda del «—»', /«—»: il giro non ha assegnato quel campo/.test(await testo(f, '#sal-nostro-legenda')));
    const rivedere = await f.$$eval('#sal-nostro [data-da-rivedere]', x => x.map(d => d.closest('tr').dataset.nostroRiga).join(','));
    const paroleNostro = await f.$$eval('#sal-nostro [data-da-rivedere]', x => x.map(d => d.innerText.trim()).join(','));
    registro.controlla('«da verificare» sotto le righe 3 e 5', rivedere === '3,5' && paroleNostro === 'da verificare,da verificare', `${rivedere} ${paroleNostro}`);

    // --- 5b Telefono -----------------------------------------------------------------------
    registro.titolo('5b Al telefono, a 360');
    const T = await dispositivo('T', 'Amministratore di prova', { opzioni: TELEFONO });
    await vai(T, `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_A)}`, '#sal-compatte');
    const mt = await misure(T.pagina);
    registro.controlla('360: niente di lato, nessun testo sotto 14 px', !mt.largo && mt.piccoli.length === 0, JSON.stringify(mt).slice(0, 200));
    await fotoIntera(T, 'telefono-360-righe-del-fornitore', 360, 780);
    await T.pagina.click('#sal-compatte [data-compatta="2"] > summary');
    await T.pagina.waitForTimeout(200);
    await fotoIntera(T, 'telefono-360-riga-aperta', 360, 780);
    for (const tema of ['scuro']) {
      await T.pagina.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
      await T.pagina.waitForTimeout(150);
      await fotoIntera(T, `telefono-360-${tema}-righe-del-fornitore`, 360, 780);
    }

    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
