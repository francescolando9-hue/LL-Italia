// Collaudo 94 — «Apri il PDF» per i SAL già mandati e il percorso intero nei
// «Documenti del SAL» (0.65.1; decisione di Francesco: «Subito i PDF, poi
// copie»; chi apre: «Chi vede il SAL nell'app»). Funzione `sal`, azione
// `pdf-inviato` (parametro `id`), e campo `pdfInviato` di `emessi`.
// Funzioni VERE (identità, accesso, SAL) su liste finte con DATI INVENTATI: il
// SAL emesso «Alfa 3» (agganciato al conteggio A) è partito al fornitore ed è
// nella raccolta finta della posta inviata con un PDF di prova; «Beta 1»
// (agganciato al conteggio B) no.
//
// Cosa cambia dalla 0.65.1, seconda parte («percorso unico del SAL»,
// correzione del coordinatore): il riepilogo da PC (#/sal?aperto=…) non c'è
// più; i «Documenti del SAL n. …» stanno nella colonna di destra della pagina
// del SAL (#/sal/scheda?chiave=…). Da PC «Apri il PDF» apre il PDF NELLA
// COLONNA DI DESTRA (#sal-pdf-colonna, una cornice su un indirizzo `blob:`,
// come nello Stato fatture), non più in una pagina nuova; accanto resta «Copia
// il percorso», secondario. Al telefono il PDF si apre in una pagina nuova e
// «Copia il percorso» non c'è. Sotto il pulsante «Il PDF come è partito al
// fornitore.» (prima «Si apre come è partito al fornitore.»). Il file sparito
// dice da PC «Non si apre da qui: copia il percorso e incollalo in Esplora
// file.» e al telefono «Dal telefono questo file non si apre: aprilo dal PC.»
// (prima «Il PDF mandato al fornitore non si trova più: …»).
//
// PREVISIONE:
//   1  da PC (1536), pagina di A: la riga «SAL in PDF» ha «Apri il PDF» e
//      «Copia il percorso» (secondario), la frase «Il PDF come è partito al
//      fornitore.» e il percorso intero a schermo, testo vero selezionabile
//      (`user-select: text`); conteggio e bozza col percorso intero e «Copia il
//      percorso»; niente «Apri in Excel»;
//   2  «Apri il PDF» dice «Apro il PDF…» mentre legge, poi apre il PDF nella
//      colonna di destra (titolo «SAL n. 3 · Fornitore Prova Alfa», «Il PDF come
//      è partito al fornitore.»), su un indirizzo `blob:` che contiene il PDF di
//      prova («%PDF-», byte uguali); nessuna pagina nuova; la risposta della
//      funzione è `application/pdf` con `Cache-Control: private, no-store`;
//      nessuna risposta del SAL nelle cache del browser; «Chiudi il PDF» la
//      chiude;
//   3  con il file sparito dalla raccolta: nessuna pagina nuova, la colonna
//      resta chiusa, accanto al pulsante «Non si apre da qui: copia il percorso
//      e incollalo in Esplora file.» (`pdf_non_trovato`);
//   4  pagina di B (PDF non mandato): niente «Apri il PDF», «Copia il
//      percorso», il percorso intero e la riga «Non si apre da qui: copia il percorso…» (da PC) al posto di
//      la frase vecchia; la bozza che non c'è: «Non ancora creato: nasce al passo 3»;
//   5  a 1024 il percorso lungo va a capo sulle barre e resta dentro la
//      scheda, niente scorrimento di lato;
//   6  al telefono (360) #/sal è Da fare, senza «Documenti»; nella pagina di A
//      il PDF ha «Apri il PDF» senza «Copia il percorso»; nella pagina del SAL
//      emesso «Apri il PDF» apre una pagina nuova sul `blob:`, niente
//      scorrimento di lato, pulsante alto almeno 44; col file sparito «Dal
//      telefono questo file non si apre: aprilo dal PC.» e la pagina nuova si
//      richiude;
//   7  nessun errore in console; nel registro delle funzioni solo il file
//      sparito apposta (da PC e al telefono).
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0651-pdf';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const PC_STRETTO = { viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const spazi = t => String(t || '').replace(/\s+/g, ' ').trim();
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];
// Le frasi dei PDF che non si aprono (modules/sal/servizio.js).
const FRASE_PDF_PC = 'Non si apre da qui: copia il percorso e incollalo in Esplora file.';
const FRASE_PDF_TELEFONO = 'Dal telefono questo file non si apre: aprilo dal PC.';

// Percorsi di prova lunghi, con le barre rovesce, su un'unità inventata (X:) e
// cartelle inventate; composti qui, così nel sorgente non c'è la forma di un
// percorso (collaudo 22, riservatezza).
const percorsoProva = (...parti) => ['X:', 'Archivio di prova', ...parti].join('\\');
const PDF_ALFA3 = percorsoProva('Cantiere di prova Uno', 'SAL emessi dei fornitori', 'Fornitore Prova Alfa', '2026', '202612051200SalProvaAlfa3.pdf');
const PDF_BETA1 = percorsoProva('Cantiere di prova Due', 'SAL emessi dei fornitori', 'Fornitore Prova Beta', '2026', '202612011200SalProvaBeta1.pdf');
const FILE_A = percorsoProva('Cantiere di prova Uno', 'Conteggi dei fornitori in arrivo', 'Fornitore Prova Alfa', '202612091948ConteggioProva1.xlsx');
const BOZZA_A = percorsoProva('Cantiere di prova Uno', 'Bozze dei nostri SAL', '202612101200BozzaProvaAlfa3.xlsx');
const ALFA3 = '202612051200SalProvaAlfa3';
const BETA1 = '202612011200SalProvaBeta1';
const PREFISSO = '20261205160000';

module.exports = {
  nome: '«Apri il PDF» dei SAL già mandati e percorso intero nei Documenti (0.65.1)',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal, rispostaHttpSal } = await imp('src/sal.js');
    const finteMod = await imp('collaudi/liste-sal-finte.js');
    const { creaListeGiri } = await imp('src/liste-giri.js');
    const { creaGiri } = await imp('src/giri.js');
    const { creaListaGiriFinta, corseDiProva, ORA_COLLAUDO } = await imp('collaudi/lista-giri-finta.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const sito = 'https://esempio.sharepoint.invalid/sites/prova';

    // --- I dati -------------------------------------------------------------------------------
    const finte = finteMod.creaListeSalFinte();
    const { CHIAVE_A, CHIAVE_B } = finteMod;
    const d = finte.dati;
    Object.assign(d.ConteggiSalProva.find(x => x.Title === CHIAVE_A), { FileConteggio: FILE_A, BozzaSal: BOZZA_A });
    Object.assign(d.SalEmessiSalProva.find(x => x.Title === BETA1), { ChiaveConteggio: CHIAVE_B, PercorsoPdf: PDF_BETA1, EmessoIl: '2026-12-01T15:00:00Z' });
    d.SalEmessiSalProva.push({
      ID: 9900, Title: ALFA3, Fornitore: 'Fornitore Prova Alfa', Commessa: 'PRV1', SerieSal: 'Serie di prova', Genere: 'Lavori', NumeroSal: 3,
      DataSal: '2026-12-05T12:00:00Z', PeriodoDa: '', PeriodoA: '', ImportoSal: 980, Credito: 931, Ritenuta: 49, PercorsoPdf: PDF_ALFA3,
      EmessoIl: '2026-12-05T15:00:00Z', ChiaveConteggio: CHIAVE_A, UltimoGiro: '2026-12-09T19:00:00Z',
    });
    finteMod.aggiungiEmissione(d, PREFISSO, [ALFA3], { Inviata: '2026-12-05T15:00:00+00:00', A: 'ufficio@alfa-prova.invalid', Cc: null, Oggetto: 'SAL di prova', IdMessaggio: '<prova@posta.invalid>' });
    const refAlfa3 = `${finteMod.CARTELLA_EMISSIONI}/${PREFISSO}_${ALFA3}.pdf`;
    const byteAlfa3 = Buffer.from(d.FilePdf[refAlfa3]).toString('latin1');

    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;

    const liste = creaListeSal({ sito, chiama: finte.chiama, leggiBinario: finte.leggiFile, ora: () => Date.now() });
    const sal = creaSal({ identita, liste, token: TOKEN });
    const giri = creaGiri({
      identita, token: TOKEN, ora: () => ORA_COLLAUDO,
      liste: creaListeGiri({ sito, chiama: (...a) => creaListaGiriFinta({ righe: corseDiProva() }).chiama(...a) }),
    });
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal')) {
        const r = await sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
        // Il PDF con le intestazioni vere della funzione (src/index.js usa rispostaHttpSal).
        return r.binario ? { ...r, intestazioni: rispostaHttpSal(r).headers } : r;
      }
      if (url.startsWith('/giri')) return giri.gestisci(dati);
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, persona, opzioni) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      t.nuove = 0;
      t.pagina.on('popup', () => { t.nuove += 1; });
      // Le risposte del PDF dalla funzione, con le intestazioni.
      t.pdf = [];
      t.pagina.on('response', async r => {
        if (!/\/sal$/.test(new URL(r.url()).pathname)) return;
        const corpo = r.request().postData() || '';
        if (!corpo.includes('"pdf-inviato"')) return;
        t.pdf.push({ stato: r.status(), tipo: r.headers()['content-type'] || '', cache: r.headers()['cache-control'] || '' });
      });
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Amministratore di prova' }));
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
      await t.pagina.reload();
      return t;
    }
    const vai = async (p, hash, sel) => {
      await p.goto(`${app.indirizzo}/index.html${hash}`);
      await p.reload();
      await p.waitForSelector(sel, { timeout: 20000, state: 'attached' });
      // Dai ritocchi della terza prova (n. 80) «Documenti del SAL» è chiuso al telefono: lo si apre, come farebbe chi guarda.
      await p.evaluate(() => document.querySelectorAll('details#sal-documenti').forEach(d => { d.open = true; }));
      await p.waitForSelector(sel, { timeout: 20000 });
      await p.waitForTimeout(500);
    };
    // Dalla 0.65.1 (seconda parte) i Documenti stanno nella pagina del SAL.
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;
    // I primi byte di un indirizzo `blob:`, letti nella pagina che l'ha creato.
    const leggiBlob = (pagina, u) => pagina.evaluate(async x => {
      const b = new Uint8Array(await (await fetch(x)).arrayBuffer());
      let s = '';
      for (const c of b) s += String.fromCharCode(c);
      return s;
    }, u).catch(e => `errore: ${e.message}`);
    // Al telefono: apre il PDF col pulsante, la pagina nuova, il suo indirizzo
    // e i byte letti dall'indirizzo `blob:` nella pagina che l'ha creato.
    const apri = async (t, sel) => {
      const [nuova] = await Promise.all([t.pagina.waitForEvent('popup', { timeout: 15000 }), t.pagina.click(sel)]);
      // Il browser del collaudo (senza finestra) può non mostrare il PDF e
      // scaricarlo: allora l'indirizzo `blob:` è quello dello scaricamento,
      // aperto comunque nella pagina nuova.
      let scaricato = '';
      nuova.on('download', s => { scaricato = s.url(); });
      let indirizzo = '';
      for (let i = 0; i < 50 && !/^blob:/.test(indirizzo) && !nuova.isClosed(); i++) {
        indirizzo = /^blob:/.test(nuova.url()) ? nuova.url() : scaricato;
        if (!/^blob:/.test(indirizzo)) await t.pagina.waitForTimeout(100);
      }
      const contenuto = /^blob:/.test(indirizzo) ? await leggiBlob(t.pagina, indirizzo) : '';
      return { nuova, indirizzo, contenuto };
    };
    const cacheDelSal = t => t.pagina.evaluate(async () => {
      const trovate = [];
      for (const k of await caches.keys()) {
        for (const r of await (await caches.open(k)).keys()) {
          const u = new URL(r.url);
          if (/\/sal$/.test(u.pathname) || u.protocol === 'blob:' || /\.pdf$/i.test(u.pathname)) trovate.push(r.url);
        }
      }
      return trovate;
    });
    // Le frasi che passano nell'esito accanto a «Apri il PDF» (anche quelle
    // che restano un attimo solo, come «Apro il PDF…»).
    const ascoltaEsito = (p, sel) => p.evaluate(s => {
      window.esitiPdf = [];
      const x = document.querySelector(s);
      if (!x) return false;
      new MutationObserver(() => window.esitiPdf.push(x.textContent)).observe(x, { childList: true, characterData: true, subtree: true });
      return true;
    }, sel);

    // --- 1 Il PDF mandato, da PC --------------------------------------------------------------
    registro.titolo('1 Da PC, pagina di A: «Apri il PDF» e i percorsi interi');
    const F = await dispositivo('F', 'Amministratore di prova', PC);
    const f = F.pagina;
    await vai(f, scheda(CHIAVE_A), '#sal-documenti [data-documento="pdf"] .sal-apri-pdf');
    const comandiPdf = await f.$$eval('#sal-documenti [data-documento="pdf"] .sal-file .btn', x => x.map(b => b.innerText.trim()));
    const copiaSecondario = await f.$eval('#sal-documenti [data-documento="pdf"] .sal-copia-percorso', b => b.classList.contains('btn-secondario')).catch(() => false);
    registro.controlla('la riga del PDF: «Apri il PDF» e accanto «Copia il percorso», secondario', comandiPdf.join(' | ') === 'Apri il PDF | Copia il percorso' && copiaSecondario, comandiPdf.join(' | '));
    const rigaPdf = spazi(await testo(f, '#sal-documenti [data-documento="pdf"]'));
    registro.controlla('«Il PDF come è partito al fornitore.», non più «Non si apre da qui: …»',
      rigaPdf.includes('Il PDF come è partito al fornitore.') && !rigaPdf.includes('Non si apre da qui'), rigaPdf);
    registro.controlla('nei Documenti niente «Apri in Excel»', !(await f.$('#sal-documenti .sal-apri-excel')) && !/Apri in Excel/.test(spazi(await testo(f, '#sal-documenti'))));
    const percorsi = await f.$$eval('#sal-documenti [data-percorso-intero]', x => x.map(p => ({
      testo: p.innerText.replace(/\n/g, ''), contenuto: p.textContent, selezione: getComputedStyle(p).userSelect || getComputedStyle(p).webkitUserSelect,
      documento: p.closest('[data-documento]').dataset.documento, copia: (p.closest('[data-documento]').querySelector('.sal-copia-percorso') || {}).dataset?.testo || '',
    })));
    const atteso = { pdf: PDF_ALFA3, conteggio: FILE_A, bozza: BOZZA_A };
    registro.controlla('PDF, conteggio e bozza: il percorso intero a schermo, uguale a quello copiato',
      percorsi.length === 3 && percorsi.every(p => p.contenuto === atteso[p.documento] && p.copia === atteso[p.documento]), JSON.stringify(percorsi.map(p => [p.documento, p.contenuto])));
    registro.controlla('il percorso è testo selezionabile (user-select: text)', percorsi.every(p => p.selezione === 'text'), percorsi.map(p => p.selezione).join(', '));
    const selezionato = await f.evaluate(() => {
      const p = document.querySelector('#sal-documenti [data-documento="pdf"] [data-percorso-intero]');
      const r = document.createRange();
      r.selectNodeContents(p);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
      const t = s.toString();
      s.removeAllRanges();
      return t;
    });
    registro.controlla('selezionato, il testo è il percorso intero (le possibilità di a capo non aggiungono niente)', selezionato === PDF_ALFA3, selezionato);

    // --- 2 Apri il PDF, da PC: nella colonna di destra ----------------------------------------
    registro.titolo('2 «Apri il PDF» da PC: nella colonna di destra, sul blob:, senza copie');
    registro.controlla('prima del tocco la colonna del PDF è chiusa', await f.$eval('#sal-pdf-colonna', c => c.hidden).catch(() => false));
    await ascoltaEsito(f, '#sal-documenti [data-documento="pdf"] .sal-pdf-esito');
    await f.click('#sal-documenti [data-documento="pdf"] .sal-apri-pdf');
    await f.waitForFunction(() => /^blob:/.test((document.querySelector('#sal-pdf-colonna iframe') || {}).src || ''), null, { timeout: 15000 }).catch(() => {});
    await f.waitForTimeout(300);
    const colonna = await f.evaluate(() => {
      const c = document.querySelector('#sal-pdf-colonna');
      const x = c && c.querySelector('iframe');
      const r = c ? c.getBoundingClientRect() : { width: 0, left: 0 };
      const destra = c && c.closest('.sal-pagina-destra');
      return c ? {
        aperta: !c.hidden, larga: r.width > 200, aDestra: Boolean(destra), src: x ? x.src : '', titolo: (c.querySelector('#sal-pdf-di') || {}).textContent || '',
        testo: c.innerText.replace(/\s+/g, ' ').trim(),
      } : null;
    });
    registro.controlla('il PDF si apre nella colonna di destra della pagina, su un indirizzo blob:',
      Boolean(colonna) && colonna.aperta && colonna.larga && colonna.aDestra && /^blob:/.test(colonna.src), JSON.stringify(colonna && { ...colonna, src: colonna.src.slice(0, 5) }));
    registro.controlla('nella colonna «SAL n. 3 · Fornitore Prova Alfa» e «Il PDF come è partito al fornitore.»',
      Boolean(colonna) && colonna.titolo === 'SAL n. 3 · Fornitore Prova Alfa' && colonna.testo.includes('Il PDF come è partito al fornitore.'), colonna ? `${colonna.titolo} | ${colonna.testo}` : '');
    registro.controlla('nessuna pagina nuova', F.nuove === 0, String(F.nuove));
    const contenuto = colonna && /^blob:/.test(colonna.src) ? await leggiBlob(f, colonna.src.replace(/#.*$/, '')) : '';
    registro.controlla('il blob è il PDF di prova mandato al fornitore («%PDF-», stessi byte)', contenuto.startsWith('%PDF-') && contenuto === byteAlfa3, contenuto.slice(0, 40));
    const esiti = await f.evaluate(() => window.esitiPdf || []);
    const esitoDopo = spazi(await testo(f, '#sal-documenti [data-documento="pdf"] .sal-pdf-esito'));
    registro.controlla('durante l\'apertura «Apro il PDF…», poi accanto al pulsante nessun messaggio rimasto', esiti.includes('Apro il PDF…') && esitoDopo === '', `${JSON.stringify(esiti)} | ${esitoDopo}`);
    const risp = F.pdf[F.pdf.length - 1] || {};
    registro.controlla('la funzione risponde application/pdf con Cache-Control: private, no-store', risp.stato === 200 && /^application\/pdf/.test(risp.tipo) && risp.cache === 'private, no-store', JSON.stringify(risp));
    const inCache = await cacheDelSal(F);
    registro.controlla('nessuna risposta del SAL né PDF nelle cache del browser', inCache.length === 0, inCache.join(' '));
    await f.click('#sal-pdf-chiudi');
    await f.waitForTimeout(200);
    registro.controlla('«Chiudi il PDF» chiude la colonna e toglie l\'indirizzo', await f.$eval('#sal-pdf-colonna', c => c.hidden && !c.querySelector('iframe').getAttribute('src')).catch(() => false));

    // --- 3 File sparito, da PC ----------------------------------------------------------------
    registro.titolo('3 Il file sparito dalla raccolta: la frase accanto al pulsante');
    const salvato = d.FilePdf[refAlfa3];
    delete d.FilePdf[refAlfa3];
    await f.click('#sal-documenti [data-documento="pdf"] .sal-apri-pdf');
    await f.waitForFunction(f0 => ((document.querySelector('#sal-documenti [data-documento="pdf"] .sal-pdf-esito') || {}).innerText || '') === f0, FRASE_PDF_PC, { timeout: 15000 }).catch(() => {});
    const frase3 = spazi(await testo(f, '#sal-documenti [data-documento="pdf"] .sal-pdf-esito'));
    const caso3 = await f.$eval('#sal-documenti [data-documento="pdf"] .sal-pdf-esito', x => x.dataset.caso).catch(() => '');
    registro.controlla(`«${FRASE_PDF_PC}» (pdf_non_trovato)`, frase3 === FRASE_PDF_PC && caso3 === 'pdf_non_trovato', `${caso3} | ${frase3}`);
    await f.waitForTimeout(300);
    registro.controlla('nessuna pagina nuova e la colonna resta chiusa', F.nuove === 0 && await f.$eval('#sal-pdf-colonna', c => c.hidden).catch(() => false), String(F.nuove));
    d.FilePdf[refAlfa3] = salvato;

    // --- 4 PDF non mandato ----------------------------------------------------------------------
    registro.titolo('4 Pagina di B: il PDF non mandato resta a «Copia il percorso»');
    await vai(f, scheda(CHIAVE_B), '#sal-documenti [data-documento="pdf"] .sal-file');
    const comandiB = await f.$$eval('#sal-documenti [data-documento="pdf"] .sal-file .btn', x => x.map(b => b.innerText.trim()));
    const rigaB = spazi(await testo(f, '#sal-documenti [data-documento="pdf"]'));
    const percorsoB = await f.$eval('#sal-documenti [data-documento="pdf"] [data-percorso-intero]', p => p.textContent).catch(() => '');
    registro.controlla('niente «Apri il PDF», «Copia il percorso», il percorso intero e la riga che dice come',
      comandiB.join(' | ') === 'Copia il percorso' && percorsoB === PDF_BETA1 && rigaB.includes('Non si apre da qui: copia il percorso') && !rigaB.includes('Il PDF come è partito'), `${comandiB.join(' | ')} | ${rigaB}`);
    const bozzaB = spazi(await testo(f, '#sal-documenti [data-documento="bozza"]'));
    registro.controlla('la bozza che non c\'è: «Non ancora creato: nasce al passo 3», senza pulsanti',
      bozzaB.includes('Non ancora creato: nasce al passo 3') && !(await f.$('#sal-documenti [data-documento="bozza"] .btn')), bozzaB);

    // --- 4 bis «‹ Indietro» e briciole sul bordo della colonna (Designer, 11/12/2026 14:12,
    // correzione 2): a 1920 partivano a 280, la colonna a 364; a 1536 erano già giusti.
    registro.titolo('4 bis «‹ Indietro» e briciole allineati al titolo, a 1536 e a 1920');
    const primaVista = f.viewportSize();
    for (const larghezza of [1536, 1920]) {
      await f.setViewportSize({ width: larghezza, height: larghezza === 1920 ? 1080 : 864 });
      await vai(f, scheda(CHIAVE_B), '#sal-documenti [data-documento="pdf"] .sal-file');
      const testa = await f.evaluate(() => {
        const x = s => { const n = document.querySelector(s); return n ? Math.round(n.getBoundingClientRect().left) : null; };
        const ind = document.querySelector('.sal-vista-pagina > .barra-indietro');
        const b = document.querySelector('#sal-briciole a');
        return {
          indietro: ind ? Math.round(ind.getBoundingClientRect().left) : null, titolo: x('#sal-titolo'), colonna: x('.sal-pagina'),
          briciole: b ? Math.round(b.getBoundingClientRect().left) : null, rigaInd: ind ? Math.round(ind.getBoundingClientRect().top) : null,
          rigaBri: b ? Math.round(b.getBoundingClientRect().top) : null,
        };
      });
      registro.controlla(`a ${larghezza}: «‹ Indietro» parte dal bordo della colonna come il titolo, le briciole dopo di lui sulla stessa riga`,
        testa.indietro !== null && Math.abs(testa.indietro - testa.titolo) <= 1 && Math.abs(testa.titolo - testa.colonna) <= 1
        && testa.briciole > testa.indietro && Math.abs(testa.rigaBri - testa.rigaInd) <= 12, JSON.stringify(testa));
    }
    if (primaVista) await f.setViewportSize(primaVista);

    // --- 5 A 1024 ------------------------------------------------------------------------------
    registro.titolo('5 A 1024: il percorso lungo va a capo sulle barre e resta nella scheda');
    const S = await dispositivo('S', 'Amministratore di prova', PC_STRETTO);
    await vai(S.pagina, scheda(CHIAVE_A), '#sal-documenti [data-percorso-intero]');
    const misure = await S.pagina.evaluate(() => {
      const scheda = document.querySelector('#sal-documenti').getBoundingClientRect();
      return {
        largo: document.documentElement.scrollWidth - window.innerWidth,
        righe: [...document.querySelectorAll('#sal-documenti [data-percorso-intero]')].map(p => {
          const r = p.getBoundingClientRect();
          const linea = parseFloat(getComputedStyle(p).lineHeight) || parseFloat(getComputedStyle(p).fontSize) * 1.4;
          return { dentro: r.left >= scheda.left - 0.5 && r.right <= scheda.right + 0.5, aCapo: r.height > linea * 1.5, font: parseFloat(getComputedStyle(p).fontSize) };
        }),
      };
    });
    registro.controlla('nessuno scorrimento di lato', misure.largo <= 0, `${misure.largo} px in più`);
    registro.controlla('i percorsi restano dentro la scheda e vanno a capo', misure.righe.length === 3 && misure.righe.every(r => r.dentro && r.aCapo), JSON.stringify(misure.righe));
    registro.controlla('testo del percorso di almeno 14 px', misure.righe.every(r => r.font >= 14), JSON.stringify(misure.righe.map(r => r.font)));
    const pezzi = await S.pagina.evaluate(() => {
      // Dove va a capo: ogni riga del percorso finisce con una barra (o col nome del file).
      const p = document.querySelector('#sal-documenti [data-documento="pdf"] [data-percorso-intero]');
      const nodo = [...p.childNodes].filter(n => n.nodeType === 3);
      const fine = [];
      let ultima = null;
      for (const n of nodo) {
        const r = document.createRange();
        r.selectNodeContents(n);
        const top = Math.round(r.getBoundingClientRect().top);
        if (ultima !== null && top > ultima.top) fine.push(ultima.testo.slice(-1));
        ultima = { top, testo: n.textContent };
      }
      return fine;
    });
    registro.controlla('va a capo solo dopo una barra', pezzi.length > 0 && pezzi.every(c => c === '\\' || c === '/'), JSON.stringify(pezzi));

    // --- 6 Al telefono --------------------------------------------------------------------------
    registro.titolo('6 Al telefono (360): «Apri il PDF» in una pagina nuova, senza «Copia il percorso»');
    const T = await dispositivo('T', 'Amministratore di prova', TELEFONO);
    await vai(T.pagina, '#/sal', '#sal-da-fare');
    registro.controlla('al telefono #/sal è Da fare: niente «Documenti»', !(await T.pagina.$('#sal-documenti')));
    await vai(T.pagina, scheda(CHIAVE_A), '#sal-documenti [data-documento="pdf"] .sal-apri-pdf');
    const comandiTel = await T.pagina.$$eval('#sal-documenti [data-documento="pdf"] .btn', x => x.map(b => b.innerText.trim()));
    registro.controlla('pagina di A al telefono: il PDF ha «Apri il PDF», senza «Copia il percorso»; niente colonna del PDF',
      comandiTel.join(' | ') === 'Apri il PDF' && !(await T.pagina.$('#sal-pdf-colonna')), comandiTel.join(' | '));
    await vai(T.pagina, `#/sal/emesso?id=${encodeURIComponent(ALFA3)}`, '[data-percorso="pdf-inviato"] .sal-apri-pdf');
    const tel = await T.pagina.evaluate(() => {
      const b = document.querySelector('[data-percorso="pdf-inviato"] .sal-apri-pdf').getBoundingClientRect();
      return {
        largo: document.documentElement.scrollWidth - window.innerWidth, alto: Math.round(b.height), destra: Math.round(b.right), w: window.innerWidth,
        copia: Boolean(document.querySelector('[data-percorso="pdf-inviato"] .sal-copia-percorso')),
      };
    });
    registro.controlla('niente scorrimento di lato, pulsante alto almeno 44 e dentro lo schermo, niente «Copia il percorso»', tel.largo <= 0 && tel.alto >= 44 && tel.destra <= tel.w && !tel.copia, JSON.stringify(tel));
    const apertoT = await apri(T, '[data-percorso="pdf-inviato"] .sal-apri-pdf');
    registro.controlla('al telefono il PDF si apre a parte, da un blob: col PDF di prova', T.nuove === 1 && /^blob:/.test(apertoT.indirizzo) && apertoT.contenuto === byteAlfa3, `${T.nuove} | ${apertoT.indirizzo.slice(0, 12)}`);
    await apertoT.nuova.close().catch(() => {});
    // Il file sparito, al telefono: la frase del telefono.
    delete d.FilePdf[refAlfa3];
    const [nuovaT] = await Promise.all([T.pagina.waitForEvent('popup', { timeout: 15000 }), T.pagina.click('[data-percorso="pdf-inviato"] .sal-apri-pdf')]);
    await T.pagina.waitForFunction(f0 => ((document.querySelector('[data-percorso="pdf-inviato"] .sal-pdf-esito') || {}).innerText || '') === f0, FRASE_PDF_TELEFONO, { timeout: 15000 }).catch(() => {});
    const fraseT = spazi(await testo(T.pagina, '[data-percorso="pdf-inviato"] .sal-pdf-esito'));
    const casoT = await T.pagina.$eval('[data-percorso="pdf-inviato"] .sal-pdf-esito', x => x.dataset.caso).catch(() => '');
    registro.controlla(`col file sparito al telefono: «${FRASE_PDF_TELEFONO}» (pdf_non_trovato)`, fraseT === FRASE_PDF_TELEFONO && casoT === 'pdf_non_trovato', `${casoT} | ${fraseT}`);
    await T.pagina.waitForTimeout(300);
    registro.controlla('la pagina nuova aperta al tocco si richiude', nuovaT.isClosed());
    d.FilePdf[refAlfa3] = salvato;
    await vai(T.pagina, `#/sal/emesso?id=${encodeURIComponent(BETA1)}`, '[data-percorso="pdf"]');
    registro.controlla('Beta 1 (non mandato): niente «Apri il PDF»', !(await T.pagina.$('.sal-apri-pdf')));
    registro.controlla('nessuna risposta del SAL nelle cache, neanche al telefono', (await cacheDelSal(T)).length === 0);

    registro.titolo('Console');
    registro.controlla('nel registro delle funzioni solo il file sparito apposta (da PC e al telefono)',
      registroFunzioni.length === 2 && registroFunzioni.every(x => /^pdf-inviato: SharePoint GET 404/.test(x)), registroFunzioni.join(' | '));
    // I 404 del file sparito (casi 3 e 6) il browser li scrive in console: sono voluti, e sono due.
    const errori = tutti.flatMap(x => x.errori);
    registro.controlla('in console due 404, quelli del file sparito apposta', errori.filter(x => x.includes('status of 404')).length === 2, errori.join(' | '));
    registro.controllaConsole(errori, ['status of 404']);
    for (const x of tutti) await x.contesto.close();
  },
};
