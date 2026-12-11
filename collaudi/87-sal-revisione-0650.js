// Collaudo 87 — SAL, revisione di Francesco del 10/12/2026 (0.65.0), punti 1, 5,
// 6 e 9. Funzione vera del SAL (funzioni/src/sal.js) su liste finte con DATI
// INVENTATI (funzioni/collaudi/liste-sal-finte.js), con percorsi di prova su
// un'unità inventata (X:).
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
//
// COSA CAMBIA DALLA 0.65.1, SECONDA PARTE (percorso unico del SAL):
//   2  il riepilogo coi SAL che si aprono sul posto non c'è più: #/sal è «Da
//      fare», una riga per SAL. La riga di Alfa (alta almeno 56) dice «SNZ2.2 ·
//      SAL n. 3» e «1 · Verifica righe: 2 da verificare» (al posto del
//      riassunto «✓ 4 tornano · ! 2 da verificare» e della linguetta);
//      toccando la riga (non solo il nome) si apre la pagina del SAL; da
//      tastiera, Invio sul nome di Beta apre la pagina di Beta. Filo blu,
//      linguette ▸/▾, due SAL aperti insieme e l'indirizzo «?aperto=…» sono
//      tolti apposta: un SAL alla volta, nella sua pagina;
//   1  fase › attività › lavorazione sta sotto la voce, nel sommario della
//      riga (#sal-riga-3 [data-fase-riga]); l'intestazione della colonna dice
//      «Voce del fornitore · fase › attività › lavorazione»; nel dettaglio la
//      riga «Fase … · Attività … · Lavorazione … · Posizione …»;
//   3  «Documenti del SAL n. …» sta in ogni pagina del SAL (non segue più
//      l'ultimo aperto): pagina di Alfa, poi pagina di Beta. «Apri» in Excel
//      del conteggio è tolto apposta (scelta di Francesco dell'11/12: niente
//      «Apri in Excel»): ogni file ha il percorso intero e «Copia il percorso».
//      Il PDF non mandato non ha «Apri il PDF»; un file che manca dice «Non
//      ancora creato: nasce al passo 3». «Chiuso l'ultimo, torna al
//      precedente» non ha più oggetto;
//   4  le righe: «Righe del fornitore · 6» con «✓ Solo da verificare · 2» (3 e
//      5) e «Tutte · 6»; ogni riga una volta sola, in un posto solo (niente più
//      riga compatta che rimanda a quella grande, niente «vai alla riga»);
//      «Il nostro SAL» è il riquadro #sal-nostro-blocco, da aprire;
//   5  schermate: Da fare, la pagina di Alfa con tutte le righe e il nostro
//      SAL, a 1536 e 1920, chiaro e scuro; il telefono a 360 come prima.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0650';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true };
const BR = '\\';
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const spazi = t => String(t || '').replace(/\s+/g, ' ').trim();
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];
// Percorsi di prova su un'unità inventata (X:), composti qui (collaudo 22).
const percorsoProva = (...parti) => ['X:', 'ArchivioProva', ...parti].join(BR);

module.exports = {
  nome: 'SAL: revisione 0.65.0 (fase nella riga, «Da fare», «Documenti», righe del fornitore)',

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
    // Percorsi di prova (inventati): il conteggio di Alfa, la bozza di Beta, il PDF di Alfa n. 1.
    const FILE_A = percorsoProva('Conteggi', '202612091948ConteggioProva1.xlsx');
    const BOZZA_B = percorsoProva('SL', '202612100900BozzaProvaBeta1.xlsx');
    const PDF_A1 = percorsoProva('SL', '202610151200SalProvaAlfa1.pdf');
    const contA = finte.dati.ConteggiSalProva.find(x => x.Title === CHIAVE_A);
    contA.FileConteggio = FILE_A;
    const contB = finte.dati.ConteggiSalProva.find(x => x.Title === CHIAVE_B);
    contB.BozzaSal = BOZZA_B;
    const alfa1 = finte.dati.SalEmessiSalProva.find(x => x.Title === '202610151200SalProvaAlfa1');
    Object.assign(alfa1, { ChiaveConteggio: CHIAVE_A, PercorsoPdf: PDF_A1 });

    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, ora: () => Date.now() });
    // Dalla 0.65.1 (seconda parte) niente «Apri in Excel»: la condivisione di prova non serve più.
    const sal = creaSal({ identita, liste, token: TOKEN });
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
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;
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
    // Apre le righe col filtro «Tutte» (le righe che tornano partono chiuse).
    const tutteAperte = async (p, numeri) => {
      await p.click('[data-filtro-righe="tutte"]').catch(() => {});
      await aspetta(p, n => document.querySelectorAll('.sal-rt-riga').length === n, numeri.length);
      for (const n of numeri) {
        if (!(await p.$(`#sal-riga-${n} .sal-rt-dettaglio`))) {
          await p.click(`#sal-riga-${n} .sal-rt-sommario`);
          await p.waitForSelector(`#sal-riga-${n} .sal-rt-dettaglio`, { timeout: 5000 }).catch(() => {});
        }
      }
    };

    const F = await dispositivo('F', 'Amministratore di prova');
    const f = F.pagina;

    // --- 2 «Da fare»: una riga per SAL --------------------------------------------------------
    // Dalla 0.65.1 (seconda parte): niente SAL che si aprono sul posto, niente
    // linguette né filo blu: una riga per SAL, che porta alla sua pagina.
    registro.titolo('2 Punto 6, dalla 0.65.1: «Da fare», una riga per SAL');
    await vai(F, '#/sal', '#sal-df-tabella');
    const righeDf = await f.$$eval('#sal-df-tabella tr[data-sal]', x => x.map(r => `${r.dataset.sal}#${r.dataset.passo}`).sort());
    registro.controlla('i due SAL da verificare, al passo 1, una riga ciascuno, nessun dettaglio sul posto',
      righeDf.join('|') === [`${CHIAVE_A}#1`, `${CHIAVE_B}#1`].sort().join('|') && (await conta(f, '.sal-aperto, [data-linguetta]')) === 0, righeDf.join(' | '));
    const rigaA = await f.$eval(`#sal-df-tabella tr[data-sal="${CHIAVE_A}"]`, b => ({ alto: b.getBoundingClientRect().height, t: b.innerText.replace(/\s+/g, ' ').trim() }));
    registro.controlla('la riga di Alfa: alta almeno 56, «SNZ2.2 · SAL n. 3», «1 · Verifica righe: 2 da verificare», «Verifica le righe»',
      rigaA.alto >= 56 && /SNZ2\.2 · SAL n\. 3/.test(rigaA.t) && /1 · Verifica righe: 2 da verificare/.test(rigaA.t) && /Verifica le righe/.test(rigaA.t), JSON.stringify(rigaA));
    registro.controlla('in Da fare non c\'è «Documenti»: sta nella pagina di ogni SAL', (await conta(f, '#sal-documenti, #sal-documenti-vuoto')) === 0);
    // Si tocca la riga intera, non solo il nome: un punto sulla parola del passo.
    const box = await f.$eval(`#sal-df-tabella tr[data-sal="${CHIAVE_A}"] .sal-df-passo`, x => { const r = x.getBoundingClientRect(); return { x: r.left + 5, y: r.top + r.height / 2 }; });
    await f.mouse.click(box.x, box.y);
    await f.waitForSelector('#sal-fascia', { timeout: 15000 }).catch(() => {});
    registro.controlla('toccando la riga (fuori dal nome) si apre la pagina di Alfa', (await f.evaluate(() => location.hash)) === scheda(CHIAVE_A) && /Fornitore Prova Alfa/.test(await testo(f, '#sal-titolo')),
      await f.evaluate(() => location.hash));

    // --- 1 Fase, attività e lavorazione ----------------------------------------------------
    registro.titolo('1 Punto 1: fase, attività e lavorazione nella riga');
    await f.waitForSelector('#sal-riga-3', { timeout: 15000 }).catch(() => {});
    const fase3 = spazi(await testo(f, '#sal-riga-3 [data-fase-riga]'));
    registro.controlla('riga 3: sotto la voce «Strutture › Pilastri», senza N/D', /^Strutture › Pilastri( · |$)/.test(fase3) && !/N\/D/.test(fase3), fase3);
    const colonna = await f.$$eval('.sal-rt-testa span', x => x.map(s => s.innerText.trim()));
    registro.controlla('la colonna si chiama «Voce del fornitore · fase › attività › lavorazione»', colonna.includes('Voce del fornitore · fase › attività › lavorazione'), colonna.join(' | '));
    const meta3 = spazi(await testo(f, '#sal-riga-3 [data-meta-riga]'));
    registro.controlla('nel dettaglio, accanto alla posizione: «Fase: Strutture · Attività: Pilastri · Lavorazione: da confermare · Posizione non indicata»',
      meta3 === 'Fase: Strutture · Attività: Pilastri · Lavorazione: da confermare · Posizione non indicata', meta3);
    const fun = await f.evaluate(async () => {
      const { faseAttivitaDi } = await import('./modules/sal/centro.js');
      return [faseAttivitaDi({ fase: 'Cantiere', attivita: 'Magazzino', lavorazione: 'Contributo magazzino' }), faseAttivitaDi({ fase: 'N/D', attivita: '', lavorazione: '' }), faseAttivitaDi({ fase: 'Cantiere', attivita: '', lavorazione: '—' })];
    });
    registro.controlla('con la lavorazione «Cantiere › Magazzino › Contributo magazzino»; tutto vuoto: niente; senza attività: «Cantiere › —»',
      fun[0] === 'Cantiere › Magazzino › Contributo magazzino' && fun[1] === '' && fun[2] === 'Cantiere › —', JSON.stringify(fun));

    // --- 3 «Documenti» -------------------------------------------------------------------------
    registro.titolo('3 Punto 5, dalla 0.65.1: «Documenti» in ogni pagina del SAL');
    registro.controlla('«Documenti del SAL n. 3 · Fornitore Prova Alfa · SNZ2.2»', (await testo(f, '#sal-documenti-titolo')).trim() === 'Documenti del SAL n. 3 · Fornitore Prova Alfa · SNZ2.2', await testo(f, '#sal-documenti-titolo'));
    const docsA = await f.$$eval('#sal-documenti [data-documento]', x => x.map(d => `${d.dataset.documento}:${d.querySelector('.sal-tit').innerText.trim()}`));
    registro.controlla('tre righe in ordine: «SAL in PDF», «Conteggio del fornitore», «Il nostro SAL»', docsA.join('|') === 'pdf:SAL in PDF|conteggio:Conteggio del fornitore|bozza:Il nostro SAL', docsA.join('|'));
    // «Apri» in Excel tolto apposta (Francesco, 11/12/2026): percorso intero e «Copia il percorso».
    const contDoc = await f.$eval('#sal-documenti [data-documento="conteggio"]', d => ({
      intero: (d.querySelector('[data-percorso-intero]') || {}).textContent || '', copia: (d.querySelector('.sal-copia-percorso') || { dataset: {} }).dataset.testo || '',
      apri: d.querySelectorAll('.sal-apri-doc, a[href^="ms-excel"]').length, t: d.innerText,
    })).catch(() => null);
    registro.controlla('il conteggio: percorso intero, «Copia il percorso», nessun «Apri» in Excel',
      Boolean(contDoc) && contDoc.intero === FILE_A && contDoc.copia === FILE_A && contDoc.apri === 0, JSON.stringify(contDoc && { ...contDoc, t: undefined }));
    registro.controlla('il conteggio: «creato il 09/12/2026»', /creato il 09\/12\/2026/.test(await testo(f, '[data-documento="conteggio"]')), await testo(f, '[data-documento="conteggio"]'));
    const pdf = await testo(f, '[data-documento="pdf"]');
    registro.controlla('il PDF (non mandato): «creato il 15/10/2026», niente «Apri il PDF», percorso intero, «Copia il percorso» e come aprirlo', /creato il 15\/10\/2026/.test(pdf) && !/emesso il/.test(pdf)
      && (await conta(f, '[data-documento="pdf"] .sal-apri-pdf, [data-documento="pdf"] .sal-apri-doc')) === 0 && (await conta(f, '[data-documento="pdf"] .sal-copia-percorso')) === 1
      && (await f.$eval('[data-documento="pdf"] [data-percorso-intero]', p => p.textContent).catch(() => '')) === PDF_A1 && /incollalo in Esplora file/.test(pdf), pdf);
    registro.controlla('«Il nostro SAL» di Alfa non c\'è: «Non ancora creato: nasce al passo 3», senza pulsanti', /Non ancora creato: nasce al passo 3/.test(await testo(f, '[data-documento="bozza"]'))
      && (await conta(f, '[data-documento="bozza"] .btn')) === 0);
    registro.controlla('Alfa non è stato mandato: niente riga della mail', (await conta(f, '[data-documento="mail"]')) === 0);
    // Beta, da tastiera: Invio sul suo nome in Da fare.
    await vai(F, '#/sal', '#sal-df-tabella');
    await f.focus(`#sal-df-tabella tr[data-sal="${CHIAVE_B}"] .sal-df-nome`);
    await f.keyboard.press('Enter');
    await aspetta(f, () => /Beta/.test((document.querySelector('#sal-documenti-titolo') || {}).innerText || ''));
    registro.controlla('con Invio sul nome si apre la pagina di Beta, coi suoi «Documenti»', (await f.evaluate(() => location.hash)) === scheda(CHIAVE_B)
      && (await testo(f, '#sal-documenti-titolo')).trim() === 'Documenti del SAL n. 1 · Fornitore Prova Beta · MNG', `${await f.evaluate(() => location.hash)} | ${await testo(f, '#sal-documenti-titolo')}`);
    registro.controlla('Beta: il PDF non c\'è («Non ancora creato: nasce al passo 3»), «Il nostro SAL» c\'è col percorso intero e «Copia il percorso»',
      /Non ancora creato: nasce al passo 3/.test(await testo(f, '[data-documento="pdf"]'))
      && (await conta(f, '[data-documento="bozza"] .sal-copia-percorso')) === 1 && (await conta(f, '[data-documento="bozza"] .sal-apri-doc')) === 0
      && (await f.$eval('[data-documento="bozza"] [data-percorso-intero]', p => p.textContent).catch(() => '')) === BOZZA_B
      && /creato il 10\/12\/2026/.test(await testo(f, '[data-documento="bozza"]')), await testo(f, '[data-documento="bozza"]'));

    // --- 5 Schermate e misure ----------------------------------------------------------------
    registro.titolo('5 Schermate per il Designer, a 1536 e 1920, chiaro e scuro');
    for (const larghezza of [1536, 1920]) {
      for (const tema of ['chiaro', 'scuro']) {
        await f.setViewportSize({ width: larghezza, height: 864 });
        await vai(F, '#/sal', '#sal-df-tabella');
        await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
        await f.waitForTimeout(200);
        const m = await misure(f);
        registro.controlla(`${larghezza} ${tema}, Da fare: niente di lato, nessun testo sotto 14 px`, !m.largo && m.piccoli.length === 0, JSON.stringify(m.piccoli).slice(0, 200));
        await fotoIntera(F, `pc-${larghezza}-${tema}-da-fare`, larghezza);
        await vai(F, scheda(CHIAVE_A), '.sal-rt-riga');
        await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
        await tutteAperte(f, [1, 2, 3, 4, 5, 6]);
        await f.waitForTimeout(150);
        const mp = await misure(f);
        registro.controlla(`${larghezza} ${tema}, pagina di Alfa: niente di lato, nessun testo sotto 14 px`, !mp.largo && mp.piccoli.length === 0, JSON.stringify(mp.piccoli).slice(0, 200));
        await fotoIntera(F, `pc-${larghezza}-${tema}-righe-del-fornitore`, larghezza);
        await f.click('#sal-nostro-blocco > summary');
        await f.waitForSelector('#sal-nostro', { timeout: 5000 }).catch(() => {});
        await fotoIntera(F, `pc-${larghezza}-${tema}-il-nostro-sal`, larghezza);
      }
    }
    await f.setViewportSize({ width: 1536, height: 864 });
    await f.evaluate(() => window.temaApp && window.temaApp.imposta('chiaro'));

    // --- 3b Chiuso l'ultimo aperto -----------------------------------------------------------
    // Tolto dalla 0.65.1 (seconda parte): i SAL non si aprono più insieme sul
    // posto, «Documenti» sta nella pagina di ciascuno (sopra, Alfa e Beta).

    // --- 4 Righe del fornitore e «Il nostro SAL» -----------------------------------------------
    registro.titolo('4 Punto 9: le righe del fornitore');
    await vai(F, scheda(CHIAVE_A), '.sal-rt-riga');
    const titoloRighe = spazi(await testo(f, '#sal-righe-titolo'));
    const filtroVer = spazi(await testo(f, '[data-filtro-righe="verifica"]'));
    const filtroTutte = spazi(await testo(f, '[data-filtro-righe="tutte"]'));
    const viste = await f.$$eval('#sal-righe-elenco .sal-rt-riga', x => x.map(r => r.dataset.riga).join(','));
    registro.controlla('«Righe del fornitore · 6»: «✓ Solo da verificare · 2» (3 e 5) acceso, «Tutte · 6»',
      titoloRighe === 'Righe del fornitore · 6' && filtroVer === '✓ Solo da verificare · 2' && filtroTutte === 'Tutte · 6' && viste === '3,5', `${titoloRighe} | ${filtroVer} | ${filtroTutte} | ${viste}`);
    await f.click('[data-filtro-righe="tutte"]');
    await aspetta(f, () => document.querySelectorAll('.sal-rt-riga').length === 6);
    const brevi = await f.$$eval('.sal-rt-riga', x => x.map(s => ({ n: Number(s.dataset.riga), v: s.querySelector('.sal-rt-voce-testo').innerText.trim(), fal: s.querySelector('[data-fase-riga]').innerText.trim().split(' · ')[0] })).sort((a, b) => a.n - b.n));
    registro.controlla('ogni riga una volta sola: il testo del fornitore e sotto fase › attività', brevi.length === 6 && brevi.every((b, i) => b.n === i + 1 && b.v === `Voce di prova numero ${i + 1}` && b.fal === ((i + 1) % 2 ? 'Strutture › Pilastri' : 'Murature › Tramezzi')), JSON.stringify(brevi.slice(0, 2)));
    const daVer = await f.$$eval('.sal-rt-riga.sal-rt-da-verificare', x => x.map(r => r.dataset.riga).join(','));
    const pillole = await f.$$eval('.sal-rt-riga', x => x.filter(r => ['3', '5'].includes(r.dataset.riga)).map(r => r.querySelector('[data-controllo]').innerText.replace(/\s+/g, ' ').trim()));
    registro.controlla('le righe 3 e 5 dicono che sono da verificare (segno e pillola «Da verificare»)', daVer === '3,5' && pillole.every(p => /Da verificare/.test(p)) && pillole.length === 2, `${daVer} | ${pillole.join(' | ')}`);
    // «Il nostro SAL» è un riquadro da aprire, nella stessa pagina.
    await f.click('#sal-nostro-blocco > summary');
    await f.waitForSelector('#sal-nostro', { timeout: 5000 }).catch(() => {});
    registro.controlla('«Il nostro SAL»: la legenda del «—»', /«—»: il giro non ha assegnato quel campo/.test(await testo(f, '#sal-nostro-legenda')), await testo(f, '#sal-nostro-legenda'));
    const rivedere = await f.$$eval('#sal-nostro [data-da-rivedere]', x => x.map(d => d.closest('tr').dataset.nostroRiga).join(','));
    const paroleNostro = await f.$$eval('#sal-nostro [data-da-rivedere]', x => x.map(d => d.innerText.trim()).join(','));
    registro.controlla('«da verificare» sotto le righe 3 e 5', rivedere === '3,5' && paroleNostro === 'da verificare,da verificare', `${rivedere} ${paroleNostro}`);

    // --- 5b Telefono -----------------------------------------------------------------------
    registro.titolo('5b Al telefono, a 360');
    const T = await dispositivo('T', 'Amministratore di prova', { opzioni: TELEFONO });
    await vai(T, scheda(CHIAVE_A), '.sal-rt-riga');
    const mt = await misure(T.pagina);
    registro.controlla('360: niente di lato, nessun testo sotto 14 px', !mt.largo && mt.piccoli.length === 0, JSON.stringify(mt).slice(0, 200));
    await fotoIntera(T, 'telefono-360-righe-del-fornitore', 360, 780);
    await T.pagina.click('[data-filtro-righe="tutte"]').catch(() => {});
    await T.pagina.click('#sal-riga-2 .sal-rt-sommario').catch(() => {});
    await T.pagina.waitForTimeout(200);
    const mt2 = await misure(T.pagina);
    registro.controlla('360, riga 2 aperta: niente di lato, nessun testo sotto 14 px', Boolean(await T.pagina.$('#sal-riga-2 .sal-rt-dettaglio')) && !mt2.largo && mt2.piccoli.length === 0, JSON.stringify(mt2).slice(0, 200));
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
