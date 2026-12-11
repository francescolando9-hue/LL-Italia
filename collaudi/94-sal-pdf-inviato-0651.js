// Collaudo 94 — «Apri il PDF» per i SAL già mandati e il percorso intero nei
// «Documenti del SAL» (0.65.1; decisione di Francesco: «Subito i PDF, poi
// copie»; chi apre: «Chi vede il SAL nell'app»). Funzione `sal`, azione
// `pdf-inviato` (parametro `id`), e campo `pdfInviato` di `emessi`.
// Funzioni VERE (identità, accesso, SAL) su liste finte con DATI INVENTATI: il
// SAL emesso «Alfa 3» (agganciato al conteggio A) è partito al fornitore ed è
// nella raccolta finta della posta inviata con un PDF di prova; «Beta 1»
// (agganciato al conteggio B) no.
//
// PREVISIONE:
//   1  da PC (1536), A aperto: la riga «SAL in PDF» ha «Apri il PDF» e «Copia il
//      percorso», la frase «Si apre come è partito al fornitore.» e il percorso
//      intero a schermo, testo vero selezionabile (`user-select: text`);
//      conteggio e bozza col percorso intero e «Copia il percorso»;
//   2  «Apri il PDF» apre UNA pagina nuova su un indirizzo `blob:` che contiene
//      il PDF di prova («%PDF-», byte uguali); la risposta della funzione è
//      `application/pdf` con `Cache-Control: private, no-store`; nessuna
//      risposta del SAL nelle cache del browser;
//   3  con il file sparito dalla raccolta: la pagina nuova si chiude, accanto
//      al pulsante «Il PDF mandato al fornitore non si trova più: …»
//      (`pdf_non_trovato`);
//   4  B aperto (PDF non mandato): niente «Apri il PDF», «Copia il percorso»,
//      il percorso intero e la riga «Il browser non apre i file di L:…»;
//   5  a 1024 (la misura più stretta del riepilogo) il percorso lungo va a capo
//      sulle barre e resta dentro la scheda, niente scorrimento di lato;
//   6  al telefono (360) il riepilogo non c'è (resta l'elenco): «Apri il PDF»
//      sta nella pagina del SAL emesso, apre il `blob:`, niente scorrimento di
//      lato, pulsante alto almeno 44;
//   7  nessun errore in console; nel registro delle funzioni solo il file
//      sparito apposta.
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
      await p.waitForSelector(sel, { timeout: 20000 });
      await p.waitForTimeout(500);
    };
    const riepilogo = chiave => `#/sal?aperto=${encodeURIComponent(chiave)}`;
    // Apre il PDF col pulsante: la pagina nuova, il suo indirizzo e i primi byte
    // letti dall'indirizzo `blob:` nella pagina che l'ha creato.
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
      const contenuto = /^blob:/.test(indirizzo)
        ? await t.pagina.evaluate(async u => {
          const b = new Uint8Array(await (await fetch(u)).arrayBuffer());
          let s = '';
          for (const x of b) s += String.fromCharCode(x);
          return s;
        }, indirizzo).catch(e => `errore: ${e.message}`)
        : '';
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

    // --- 1 Il PDF mandato, da PC --------------------------------------------------------------
    registro.titolo('1 Da PC, A aperto: «Apri il PDF» e i percorsi interi');
    const F = await dispositivo('F', 'Amministratore di prova', PC);
    const f = F.pagina;
    await vai(f, riepilogo(CHIAVE_A), '#sal-documenti [data-documento="pdf"] .sal-file');
    const comandiPdf = await f.$$eval('#sal-documenti [data-documento="pdf"] .sal-file .btn', x => x.map(b => b.innerText.trim()));
    registro.controlla('la riga del PDF: «Apri il PDF» e «Copia il percorso»', comandiPdf.join(' | ') === 'Apri il PDF | Copia il percorso', comandiPdf.join(' | '));
    const rigaPdf = spazi(await testo(f, '#sal-documenti [data-documento="pdf"]'));
    registro.controlla('«Si apre come è partito al fornitore.», non più «Il browser non apre i file di L:»',
      rigaPdf.includes('Si apre come è partito al fornitore.') && !rigaPdf.includes('Il browser non apre'), rigaPdf);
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

    // --- 2 Apri il PDF ----------------------------------------------------------------------
    registro.titolo('2 «Apri il PDF»: una pagina nuova sul blob:, senza copie');
    const aperto = await apri(F, '#sal-documenti [data-documento="pdf"] .sal-apri-pdf');
    registro.controlla('una pagina nuova su un indirizzo blob:', F.nuove === 1 && /^blob:/.test(aperto.indirizzo), `${F.nuove} | ${aperto.indirizzo.replace(/^(blob:[^/]+\/\/[^/]+\/).*/, '$1…')}`);
    registro.controlla('il blob è il PDF di prova mandato al fornitore («%PDF-», stessi byte)', aperto.contenuto.startsWith('%PDF-') && aperto.contenuto === byteAlfa3, aperto.contenuto.slice(0, 40));
    const risp = F.pdf[F.pdf.length - 1] || {};
    registro.controlla('la funzione risponde application/pdf con Cache-Control: private, no-store', risp.stato === 200 && /^application\/pdf/.test(risp.tipo) && risp.cache === 'private, no-store', JSON.stringify(risp));
    const inCache = await cacheDelSal(F);
    registro.controlla('nessuna risposta del SAL né PDF nelle cache del browser', inCache.length === 0, inCache.join(' '));
    const esitoDopo = spazi(await testo(f, '#sal-documenti [data-documento="pdf"] .sal-pdf-esito'));
    registro.controlla('accanto al pulsante nessun messaggio rimasto', esitoDopo === '', esitoDopo);
    await aperto.nuova.close().catch(() => {});

    // --- 3 File sparito -----------------------------------------------------------------------
    registro.titolo('3 Il file sparito dalla raccolta: la frase accanto al pulsante');
    const salvato = d.FilePdf[refAlfa3];
    delete d.FilePdf[refAlfa3];
    const [nuova3] = await Promise.all([f.waitForEvent('popup', { timeout: 15000 }), f.click('#sal-documenti [data-documento="pdf"] .sal-apri-pdf')]);
    await f.waitForFunction(() => /non si trova più/.test((document.querySelector('#sal-documenti [data-documento="pdf"] .sal-pdf-esito') || {}).innerText || ''), null, { timeout: 15000 }).catch(() => {});
    const frase3 = spazi(await testo(f, '#sal-documenti [data-documento="pdf"] .sal-pdf-esito'));
    const caso3 = await f.$eval('#sal-documenti [data-documento="pdf"] .sal-pdf-esito', x => x.dataset.caso).catch(() => '');
    registro.controlla('«Il PDF mandato al fornitore non si trova più: …» (pdf_non_trovato)', frase3.startsWith('Il PDF mandato al fornitore non si trova più') && caso3 === 'pdf_non_trovato', `${caso3} | ${frase3}`);
    await f.waitForTimeout(300);
    registro.controlla('la pagina nuova aperta al tocco si richiude', nuova3.isClosed());
    d.FilePdf[refAlfa3] = salvato;

    // --- 4 PDF non mandato ----------------------------------------------------------------------
    registro.titolo('4 B aperto: il PDF non mandato resta a «Copia il percorso»');
    await vai(f, riepilogo(CHIAVE_B), '#sal-documenti [data-documento="pdf"] .sal-file');
    const comandiB = await f.$$eval('#sal-documenti [data-documento="pdf"] .sal-file .btn', x => x.map(b => b.innerText.trim()));
    const rigaB = spazi(await testo(f, '#sal-documenti [data-documento="pdf"]'));
    const percorsoB = await f.$eval('#sal-documenti [data-documento="pdf"] [data-percorso-intero]', p => p.textContent).catch(() => '');
    registro.controlla('niente «Apri il PDF», «Copia il percorso», il percorso intero e la riga che dice come',
      comandiB.join(' | ') === 'Copia il percorso' && percorsoB === PDF_BETA1 && rigaB.includes('Il browser non apre i file di L:'), `${comandiB.join(' | ')} | ${rigaB}`);

    // --- 5 A 1024 ------------------------------------------------------------------------------
    registro.titolo('5 A 1024: il percorso lungo va a capo sulle barre e resta nella scheda');
    const S = await dispositivo('S', 'Amministratore di prova', PC_STRETTO);
    await vai(S.pagina, riepilogo(CHIAVE_A), '#sal-documenti [data-percorso-intero]');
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
    registro.titolo('6 Al telefono (360): «Apri il PDF» nella pagina del SAL emesso');
    const T = await dispositivo('T', 'Amministratore di prova', TELEFONO);
    await vai(T.pagina, '#/sal', '.sal-vista');
    registro.controlla('al telefono #/sal resta l\'elenco: niente «Documenti»', !(await T.pagina.$('#sal-documenti')));
    await vai(T.pagina, `#/sal/emesso?id=${encodeURIComponent(ALFA3)}`, '[data-percorso="pdf-inviato"] .sal-apri-pdf');
    const tel = await T.pagina.evaluate(() => {
      const b = document.querySelector('[data-percorso="pdf-inviato"] .sal-apri-pdf').getBoundingClientRect();
      return { largo: document.documentElement.scrollWidth - window.innerWidth, alto: Math.round(b.height), destra: Math.round(b.right), w: window.innerWidth };
    });
    registro.controlla('niente scorrimento di lato, pulsante alto almeno 44 e dentro lo schermo', tel.largo <= 0 && tel.alto >= 44 && tel.destra <= tel.w, JSON.stringify(tel));
    const apertoT = await apri(T, '[data-percorso="pdf-inviato"] .sal-apri-pdf');
    registro.controlla('al telefono il PDF si apre a parte, da un blob: col PDF di prova', /^blob:/.test(apertoT.indirizzo) && apertoT.contenuto === byteAlfa3, apertoT.indirizzo.slice(0, 12));
    await apertoT.nuova.close().catch(() => {});
    await vai(T.pagina, `#/sal/emesso?id=${encodeURIComponent(BETA1)}`, '[data-percorso="pdf"]');
    registro.controlla('Beta 1 (non mandato): niente «Apri il PDF»', !(await T.pagina.$('.sal-apri-pdf')));
    registro.controlla('nessuna risposta del SAL nelle cache, neanche al telefono', (await cacheDelSal(T)).length === 0);

    registro.titolo('Console');
    registro.controlla('nel registro delle funzioni solo il file sparito apposta',
      registroFunzioni.length === 1 && /^pdf-inviato: SharePoint GET 404/.test(registroFunzioni[0]), registroFunzioni.join(' | '));
    // Il 404 del file sparito (caso 3) il browser lo scrive in console: è voluto, ed è uno solo.
    const errori = tutti.flatMap(x => x.errori);
    registro.controlla('in console un solo 404, quello del file sparito apposta', errori.filter(x => x.includes('status of 404')).length === 1, errori.join(' | '));
    registro.controllaConsole(errori, ['status of 404']);
    for (const x of tutti) await x.contesto.close();
  },
};
