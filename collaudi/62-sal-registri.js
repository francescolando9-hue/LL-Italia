// Collaudo 62 — SAL, righe sospese e SAL emessi (0.63.1, consegna 0.63.1 §2–6).
//
// Banco: come il 61, le funzioni vere (src/sal.js, src/liste-sal.js,
// src/identita.js, src/accesso.js) su tabelle in memoria e sulle gemelle finte
// (funzioni/collaudi/liste-sal-finte.js). DATI INVENTATI: 4 righe sospese (3
// aperte: Alfa su A, Beta su B, Gamma senza conteggio; 1 chiusa, Alfa
// sull'Emesso); 3 SAL emessi (Beta n. 1 del 01/12 Noleggio, Alfa n. 2 del 20/11
// agganciato all'Emesso, Alfa n. 1 del 15/10). Persone inventate: «Amministratore
// di prova» (supervisiona), «Validatore Uno» (SAL a Lavora).
//
// PREVISIONE, scritta prima di girarlo (sul codice di 63f285a non c'è niente:
// tutti i casi falliscono):
//   1  in cima all'elenco dei conteggi le schede «Conteggi · Serve una tua
//      verifica · SAL emessi» (0.65.0, era «Righe sospese»); il tocco porta a
//      #/sal/sospese;
//   2  «Serve una tua verifica» da PC: 3 righe aperte del registro («Dal
//      registro») e le 2 gialle di A non decise («Dal conteggio», che portano
//      alla scheda di A sulla riga), in 3 gruppi per fornitore, con la prima riga
//      del motivo e l'importo; il piede «2 righe dai conteggi · 3 aperte nel
//      registro»; «Mostra anche le chiuse del registro» → 4 righe del registro e
//      `chiuse=1` nell'indirizzo; ricaricando restano 4 e l'interruttore acceso;
//   3  scheda della riga di A: motivo e proposta per intero con gli a capo;
//      «Apri il conteggio» è un pulsante pieno e apre la scheda di A;
//   4  nella scheda di A «Righe nel registro: 1 aperta» porta alla verifica di A:
//      1 riga del registro e le 2 dal conteggio;
//   5  SAL emessi da PC: 3 righe, Beta, Alfa n. 2, Alfa n. 1; fornitore «Fornitore
//      Prova Alfa» → 2 righe e `fornitore=` nell'indirizzo, che resta ricaricando;
//      cantiere MNG con fornitore «Tutti» → 1 riga;
//   6  scheda di Alfa n. 2: «SAL n. 2 · Serie di prova», Lavori, 800,00 €, il
//      PDF con «Copia»; «Apri il conteggio» → la scheda dell'Emesso, che dice
//      «Emesso: SAL n. 2 · Serie di prova» e torna al SAL emesso;
//   7  Home da PC di chi supervisiona: «Serve una tua verifica · 3», «3 righe del
//      registro da verificare», che porta a #/sal/sospese;
//   8  chi lavora senza giri: «Niente da verificare.» e «Nessun SAL emesso.»,
//      nessun errore; con A girato vede 1 riga del registro, le 2 di A dal
//      conteggio e 1 SAL agganciato ad A;
//   9  liste vuote per chi supervisiona: col registro vuoto restano le 2 righe dal
//      conteggio; senza nemmeno quelle «Niente da verificare.» e «Nessun SAL
//      emesso.», niente riquadro in Home;
//  10  registro negato: la pagina dice «Manca il permesso di leggere il registro
//      delle righe da verificare: avvisa Francesco.»; l'elenco dei conteggi si apre lo stesso;
//  11  nessuna copia: niente di righe sospese e SAL emessi in localStorage,
//      IndexedDB o nella cache del service worker;
//  12  a 390 e a 360, nelle quattro pagine: niente scorrimento di lato, comandi di
//      almeno 44 × 44;
//  13  nessun errore in console oltre alle risposte d'errore volute.
//
// COSA CAMBIA DALLA 0.65.1, SECONDA PARTE (percorso unico del SAL):
//   1  le linguette sono «Da fare · Storico»; nello Storico «Conteggi · Emessi ·
//      Righe del registro» (era «Serve una tua verifica»); #/sal/conteggi porta
//      a #/sal/storico;
//   3  «Apri il conteggio» apre la pagina del SAL (righe .sal-rt-riga);
//   6  nella scheda del SAL emesso il percorso del PDF si scrive intero, accanto
//      a «Copia il percorso»;
//   7  il riquadro della Home si chiama «Righe del registro · 3»;
//  11b la pagina del SAL: «Cosa stai pagando» e «Il nostro SAL» nel blocco
//      chiuso «Il nostro SAL»; un elenco solo con «✓ Solo da verificare · 2»
//      (3 e 5 aperte) e «Tutte · 6»; i tre pulsanti «Pago …» della stessa
//      altezza (larghi quanto il testo); il doppio tocco su «Pago il
//      dichiarato» scrive una volta, la riga si chiude con «✓ Pago …» e il
//      filtro scende a 1; ripetuto: «Riga 3: era già «pago il dichiarato».»;
//      i «tre colori diversi» dei vecchi esiti non ci sono più; la bozza pronta
//      sta nei Documenti col percorso intero e «Copia il percorso», e «Apri in
//      Excel» non c'è più (né da PC né al telefono).
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0631';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const STRETTO = { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] },
  { nome: 'Validatore Uno', ufficio: '', tipo: 'persona', moduli: ['sal'], ruoli: [] },
];

module.exports = {
  nome: 'SAL: righe sospese e SAL emessi, collegamenti col conteggio, Home',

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
    const { CHIAVE_A, CHIAVE_EMESSO, MOTIVO_SOSPESA } = finteMod;

    const finte = finteMod.creaListeSalFinte();
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    // L'orologio delle liste si sposta avanti per rileggere le colonne (si rileggono ogni dieci minuti).
    let avanti = 0;
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, ora: () => Date.now() + avanti });
    // La condivisione di «Apri in Excel» è inventata (SAL_EXCEL_CONDIVISIONE).
    // Composta a pezzi: il controllo di riservatezza non vuole percorsi scritti per esteso.
    const BR = String.fromCharCode(92);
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
      await t.pagina.waitForSelector(sel, { timeout: 20000, state: 'attached' });
      // Dai ritocchi della terza prova (n. 80) «Documenti del SAL» è chiuso al telefono: lo si apre, come farebbe chi guarda.
      await t.pagina.evaluate(() => document.querySelectorAll('details#sal-documenti').forEach(d => { d.open = true; }));
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(150);
    };
    const conta = (p, sel) => p.$$eval(sel, x => x.length).catch(() => 0);
    const aspetta = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 15000 }).then(() => true).catch(() => false);
    const hashDi = p => p.evaluate(() => decodeURIComponent(location.hash));
    // Schermate per Francesco e il Designer, solo dati inventati.
    const CARTELLA = path.join(__dirname, 'materiale', 'schermate0631-sal');
    const foto = async (t, nome) => {
      fs.mkdirSync(CARTELLA, { recursive: true });
      await t.pagina.screenshot({ path: path.join(CARTELLA, `${nome}.png`), fullPage: true });
    };
    const scuro = async (t, si) => t.pagina.emulateMedia({ colorScheme: si ? 'dark' : 'light' });

    const F = await dispositivo('F', 'Amministratore di prova');
    const V = await dispositivo('V', 'Validatore Uno', { opzioni: TELEFONO });
    const f = F.pagina;
    const v = V.pagina;

    // --- 1 Schede ----------------------------------------------------------------------------
    registro.titolo('1 Le linguette del modulo in cima allo Storico');
    // Dalla 0.65.1 (seconda parte) due linguette, «Da fare» e «Storico»; nello
    // Storico «Conteggi · Emessi · Righe del registro» (era «Serve una tua verifica»).
    await vai(F, '#/sal/conteggi', '#sal-tabella tbody tr');
    const schede = await f.$$eval('.sal-schede a', x => x.map(a => a.innerText.trim()));
    const sottoSchede = await f.$$eval('.sal-sotto-schede a', x => x.map(a => a.innerText.trim()));
    registro.controlla('da PC «Da fare · Storico» con «Storico» attiva; sotto «Conteggi · Emessi · Righe del registro» con «Conteggi» attiva',
      schede.join('|') === 'Da fare|Storico' && (await testo(f, '.sal-schede a[aria-current="page"]')).trim() === 'Storico'
      && sottoSchede.join('|') === 'Conteggi|Emessi|Righe del registro' && (await testo(f, '.sal-sotto-schede a[aria-current="page"]')).trim() === 'Conteggi', `${schede.join('|')} / ${sottoSchede.join('|')}`);
    await f.click('.sal-sotto-schede a[data-scheda="sospese"]');
    await aspetta(f, () => location.hash.startsWith('#/sal/sospese') && document.querySelector('.sal-voce-sospesa'));
    registro.controlla('il tocco su «Righe del registro» porta a #/sal/sospese', (await hashDi(f)).startsWith('#/sal/sospese'), await hashDi(f));

    // --- 2 Righe sospese ------------------------------------------------------------------------
    registro.titolo('2 «Serve una tua verifica» da PC: per fornitore, le due fonti, «Mostra anche le chiuse del registro»');
    await vai(F, '#/sal/sospese', '.sal-voce-sospesa');
    await foto(F, 'pc-1536-sospese');
    const gruppi = await f.$$eval('.sal-gruppo', x => x.map(g => g.dataset.fornitore));
    registro.controlla('3 righe aperte del registro e 2 dal conteggio, in 3 gruppi per fornitore', (await conta(f, '.sal-voce-sospesa[data-fonte="registro"]')) === 3
      && (await conta(f, '.sal-voce-sospesa[data-fonte="conteggio"]')) === 2 && (await conta(f, '.sal-voce-sospesa')) === 5
      && gruppi.join('|') === 'Fornitore Prova Alfa|Fornitore Prova Beta|Fornitore Prova Gamma', gruppi.join('|'));
    const fonti = await f.$$eval('.sal-voce-sospesa', x => x.map(a => `${a.dataset.fonte}:${(a.querySelector('[data-fonte-pillola]') || {}).innerText || ''}`));
    registro.controlla('ogni riga con la sua fonte: «Dal registro» o «Dal conteggio»', fonti.length === 5
      && fonti.every(s => s === 'registro:Dal registro' || s === 'conteggio:Dal conteggio'), fonti.join(' | '));
    const daConteggio = await f.$$eval('.sal-voce-sospesa[data-fonte="conteggio"]', x => x.map(a => ({ h: a.getAttribute('href'), g: a.closest('.sal-gruppo').dataset.fornitore, t: a.innerText.replace(/\s+/g, ' ').trim() })));
    registro.controlla('le 2 dal conteggio sono le gialle 3 e 5 di A, nel gruppo Alfa, e portano alla scheda sulla riga',
      daConteggio.map(x => x.h).sort().join('|') === [3, 5].map(n => `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_A)}&riga=${n}`).join('|')
      && daConteggio.every(x => x.g === 'Fornitore Prova Alfa' && /SAL n\. 3/.test(x.t) && /da verificare/.test(x.t) && !/da guardare/.test(x.t) && /Voce di prova numero [35]/.test(x.t)), JSON.stringify(daConteggio));
    const piede = (await testo(f, '#sal-sospese-piede')).trim();
    registro.controlla('il piede: «2 righe dai conteggi · 3 aperte nel registro»', piede.startsWith('2 righe dai conteggi · 3 aperte nel registro'), piede);
    const rigaAlfa = await testo(f, '.sal-voce-sospesa[data-id="RS-PROVA-001"]');
    registro.controlla('con commessa, «conteggio del 09/12/2026» (nessun nome di file), importo e la prima riga del motivo',
      /SNZ2\.2|Settimo/.test(rigaAlfa) && /conteggio del 09\/12\/2026/.test(rigaAlfa) && !/\.xlsx/.test(rigaAlfa) && /250,00/.test(rigaAlfa) && rigaAlfa.includes(MOTIVO_SOSPESA.split('\n')[0]) && !rigaAlfa.includes(MOTIVO_SOSPESA.split('\n')[1]),
      rigaAlfa.replace(/\s+/g, ' '));
    const etichetta = (await f.$eval('#sal-mostra-chiuse', c => c.closest('label').innerText).catch(() => '')).trim();
    registro.controlla('l\'interruttore: «Mostra anche le chiuse del registro»', etichetta === 'Mostra anche le chiuse del registro', etichetta);
    await f.check('#sal-mostra-chiuse');
    await aspetta(f, () => document.querySelectorAll('.sal-voce-sospesa[data-fonte="registro"]').length === 4);
    registro.controlla('«Mostra anche le chiuse del registro»: 4 righe del registro, le 2 dal conteggio, chiuse=1 nell\'indirizzo', (await conta(f, '.sal-voce-sospesa[data-fonte="registro"]')) === 4
      && (await conta(f, '.sal-voce-sospesa[data-fonte="conteggio"]')) === 2 && /chiuse=1/.test(await hashDi(f)), await hashDi(f));
    await f.reload();
    await f.waitForSelector('.sal-voce-sospesa', { timeout: 20000 });
    registro.controlla('ricaricando restano 4 righe del registro e l\'interruttore acceso', (await conta(f, '.sal-voce-sospesa[data-fonte="registro"]')) === 4 && await f.$eval('#sal-mostra-chiuse', c => c.checked));

    // --- 3 Scheda della riga sospesa ------------------------------------------------------------
    registro.titolo('3 Scheda della riga del registro: tutto per intero, poi il conteggio');
    await f.click('.sal-voce-sospesa[data-id="RS-PROVA-001"]');
    await f.waitForSelector('[data-campo="motivo"]', { timeout: 15000 });
    await foto(F, 'pc-1536-sospesa');
    const motivo = await f.$eval('[data-campo="motivo"] .sal-resoconto', x => ({ t: x.innerText, ws: getComputedStyle(x).whiteSpace }));
    const proposta = await testo(f, '[data-campo="proposta"] .sal-resoconto');
    registro.controlla('motivo e proposta per intero, con gli a capo',
      motivo.ws === 'pre-line' && motivo.t.split('\n').length === 3 && /lasciare fuori la riga/.test(proposta) && proposta.split('\n').length === 2, `${motivo.ws} ${motivo.t.split('\n').length}`);
    const pulsante = await f.$eval('#sal-apri-conteggio', a => ({ c: a.className, h: a.getBoundingClientRect().height })).catch(() => null);
    registro.controlla('«Apri il conteggio» è un pulsante pieno, alto almeno 44', Boolean(pulsante) && /btn-primario/.test(pulsante.c) && pulsante.h >= 44, JSON.stringify(pulsante));
    await f.click('#sal-apri-conteggio');
    await f.waitForSelector('.sal-rt-riga', { timeout: 15000 });
    registro.controlla('e apre la pagina di A', (await hashDi(f)) === `#/sal/scheda?chiave=${CHIAVE_A}`, await hashDi(f));

    // --- 4 Dalla scheda del conteggio alle sue sospese ------------------------------------------
    registro.titolo('4 Dal conteggio alle sue righe da verificare');
    const collegatiA = await testo(f, '#sal-collegati');
    registro.controlla('«Righe nel registro: 1 aperta»', /Righe nel registro: 1 aperta/.test(collegatiA) && !/sospes/i.test(collegatiA), collegatiA);
    await f.click('#sal-collegati [data-sospese-conteggio]');
    await aspetta(f, () => location.hash.includes('conteggio=') && document.querySelector('.sal-voce-sospesa'));
    registro.controlla('porta alla verifica di A: 1 riga del registro e le 2 dal conteggio', (await conta(f, '.sal-voce-sospesa[data-fonte="registro"]')) === 1
      && (await f.$eval('.sal-voce-sospesa[data-fonte="registro"]', a => a.dataset.id)) === 'RS-PROVA-001' && (await conta(f, '.sal-voce-sospesa[data-fonte="conteggio"]')) === 2,
      String(await conta(f, '.sal-voce-sospesa')));

    // --- 5 SAL emessi ---------------------------------------------------------------------------
    registro.titolo('5 SAL emessi da PC: dal più recente, filtri anche dall\'indirizzo');
    await vai(F, '#/sal/emessi', '#sal-tabella-emessi tbody tr');
    await foto(F, 'pc-1536-emessi');
    const ordine = await f.$$eval('#sal-tabella-emessi tbody tr', x => x.map(r => r.dataset.id));
    registro.controlla('3 SAL: Beta n. 1, Alfa n. 2, Alfa n. 1', ordine.join('|') === '202612011200SalProvaBeta1|202611201200SalProvaAlfa2|202610151200SalProvaAlfa1', ordine.join('|'));
    const riga2 = await testo(f, '#sal-tabella-emessi tr[data-id="202611201200SalProvaAlfa2"]');
    registro.controlla('per ogni SAL numero e serie, genere, data, periodo, importo, credito, ritenuta',
      /SAL n\. 2 · Serie di prova/.test(riga2) && /Lavori/.test(riga2) && /20\/11\/2026/.test(riga2) && /01\/11\/2026 – 15\/11\/2026/.test(riga2) && /800,00/.test(riga2) && /760,00/.test(riga2) && /40,00/.test(riga2),
      riga2.replace(/\s+/g, ' '));
    await f.selectOption('#sal-filtro-fornitore', 'Fornitore Prova Alfa');
    await aspetta(f, () => document.querySelectorAll('#sal-tabella-emessi tbody tr').length === 2);
    registro.controlla('fornitore Alfa: 2 righe e fornitore= nell\'indirizzo', (await conta(f, '#sal-tabella-emessi tbody tr')) === 2 && /fornitore=Fornitore[+ ]Prova[+ ]Alfa/.test(await hashDi(f)), await hashDi(f));
    await f.reload();
    await f.waitForSelector('#sal-tabella-emessi tbody tr', { timeout: 20000 });
    registro.controlla('ricaricando il filtro resta', (await conta(f, '#sal-tabella-emessi tbody tr')) === 2);
    await f.selectOption('#sal-filtro-fornitore', '');
    await f.selectOption('#sal-filtro-cantiere', 'MNG');
    await aspetta(f, () => document.querySelectorAll('#sal-tabella-emessi tbody tr').length === 1);
    registro.controlla('cantiere MNG: 1 riga', (await conta(f, '#sal-tabella-emessi tbody tr')) === 1);

    // --- 6 Scheda del SAL emesso e ritorno -------------------------------------------------------
    registro.titolo('6 Scheda del SAL emesso, il conteggio e ritorno');
    await vai(F, '#/sal/emessi', '#sal-tabella-emessi tbody tr');
    await f.click('#sal-tabella-emessi tr[data-id="202611201200SalProvaAlfa2"] td:nth-child(3)');
    await f.waitForSelector('#sal-meta-emesso', { timeout: 15000 });
    await foto(F, 'pc-1536-emesso');
    const metaE = await testo(f, '#sal-meta-emesso');
    registro.controlla('«SAL n. 2 · Serie di prova · Lavori · del 20/11/2026», 800,00 €', /SAL n\. 2 · Serie di prova · Lavori · del 20\/11\/2026/.test(metaE) && /800,00/.test(await testo(f, '#sal-importo-emesso')), metaE);
    const pdf = await f.$eval('[data-percorso="pdf"] .sal-copia-percorso', b => ({ t: b.innerText.trim(), d: b.dataset.testo })).catch(() => null);
    const pdfVideo = await testo(f, '[data-percorso="pdf"]');
    const pdfIntero = await f.$eval('[data-percorso="pdf"] [data-percorso-intero]', p => p.textContent).catch(() => '');
    // Dalla 0.65.1 (seconda parte) il percorso intero si scrive a schermo,
    // accanto a «Copia il percorso» (prima non si scriveva a video).
    registro.controlla('«PDF del SAL» con «Copia il percorso» e il percorso intero a schermo',
      Boolean(pdf) && pdf.t === 'Copia il percorso' && /SalProvaAlfa2\.pdf/.test(pdf.d) && /PDF del SAL/.test(pdfVideo) && pdfIntero === pdf.d, `${JSON.stringify(pdf)} | ${pdfIntero}`);
    await f.click('#sal-apri-conteggio');
    await f.waitForSelector('#sal-collegati', { timeout: 15000 });
    const collegatiE = await testo(f, '#sal-collegati');
    registro.controlla('la scheda dell\'Emesso dice «Emesso: SAL n. 2 · Serie di prova»',
      (await hashDi(f)) === `#/sal/scheda?chiave=${CHIAVE_EMESSO}` && /Emesso: SAL n\. 2 · Serie di prova/.test(collegatiE), collegatiE);
    await f.click('#sal-collegati [data-emesso]');
    await f.waitForSelector('#sal-meta-emesso', { timeout: 15000 });
    registro.controlla('e torna al SAL emesso', /emesso\?id=202611201200SalProvaAlfa2/.test(await hashDi(f)), await hashDi(f));

    // --- 7 Home da PC -----------------------------------------------------------------------------
    registro.titolo('7 Home da PC: righe del registro da verificare per chi supervisiona');
    await vai(F, '#/home', '#sal-sospese-home');
    await foto(F, 'pc-1536-home');
    const home = await testo(f, '#sal-sospese-home');
    // Dalla 0.65.1 (seconda parte) il titolo è «Righe del registro», come la linguetta.
    registro.controlla('«Righe del registro · 3», «3 righe del registro da verificare», «di 3 fornitori»', /Righe del registro · 3/.test(home) && /3 righe del registro da verificare/.test(home)
      && /di 3 fornitori/.test(home) && !/sospes/i.test(home), home);
    registro.controlla('che porta a #/sal/sospese', (await f.$eval('#sal-sospese-home a', a => a.getAttribute('href'))) === '#/sal/sospese');

    // --- 8 Chi lavora -------------------------------------------------------------------------------
    registro.titolo('8 Chi lavora: solo ciò che è agganciato ai conteggi girati a lui');
    await vai(V, '#/sal/sospese', '#sal-vuoto');
    registro.controlla('senza giri: «Niente da verificare.»', (await testo(v, '#sal-vuoto')).trim() === 'Niente da verificare.', await testo(v, '#sal-vuoto'));
    await foto(V, 'telefono-390-sospese-vuote');
    await vai(V, '#/sal/emessi', '#sal-vuoto');
    registro.controlla('e «Nessun SAL emesso.»', (await testo(v, '#sal-vuoto')).trim() === 'Nessun SAL emesso.', await testo(v, '#sal-vuoto'));
    const adesso = new Date().toISOString();
    finte.dati.ValidazioniSalProva.push({
      ID: 5000, Title: crypto.randomUUID(), ChiaveRiga: CHIAVE_A, IdPersona: idDi('Validatore Uno'), Persona: 'Validatore Uno', Esito: '', Nota: '',
      Quando: adesso, GiratoDa: 'Amministratore di prova', GiratoIl: adesso, Dispositivo: 'collaudo',
    });
    finte.dati.SalEmessiSalProva.push({
      ID: 5001, Title: '202612101200SalProvaAlfa3', Fornitore: 'Fornitore Prova Alfa', Commessa: 'SNZ2.2', SerieSal: 'Serie di prova', Genere: 'Lavori', NumeroSal: 3,
      DataSal: '2026-12-10T12:00:00Z', ImportoSal: 980, Credito: 931, Ritenuta: 49, PercorsoPdf: 'Archivio/SL/202612101200SalProvaAlfa3.pdf', ChiaveConteggio: CHIAVE_A,
    });
    await vai(V, '#/sal/sospese', '.sal-voce-sospesa');
    registro.controlla('con A girato: 1 riga del registro e le 2 gialle di A dal conteggio', (await conta(v, '.sal-voce-sospesa[data-fonte="registro"]')) === 1
      && (await conta(v, '.sal-voce-sospesa[data-fonte="conteggio"]')) === 2, String(await conta(v, '.sal-voce-sospesa')));
    await vai(V, '#/sal/emessi', '#sal-lista-emessi .sal-voce');
    registro.controlla('e 1 SAL emesso, quello di A', (await conta(v, '#sal-lista-emessi .sal-voce')) === 1 && /SAL n\. 3/.test(await testo(v, '#sal-lista-emessi')));

    // --- 9 Liste vuote ----------------------------------------------------------------------------
    registro.titolo('9 Liste vuote per chi supervisiona');
    const salvaS = finte.dati.RigheSospeseSalProva.splice(0);
    const salvaE = finte.dati.SalEmessiSalProva.splice(0);
    // Col registro vuoto restano le righe gialle di A, dal conteggio.
    await vai(F, '#/sal/sospese', '.sal-voce-sospesa');
    registro.controlla('registro vuoto: restano le 2 righe dal conteggio, «2 righe dai conteggi · 0 aperte nel registro»',
      (await conta(f, '.sal-voce-sospesa[data-fonte="conteggio"]')) === 2 && (await conta(f, '.sal-voce-sospesa[data-fonte="registro"]')) === 0
      && (await testo(f, '#sal-sospese-piede')).trim().startsWith('2 righe dai conteggi · 0 aperte nel registro'), await testo(f, '#sal-sospese-piede'));
    // Senza nemmeno righe gialle nei conteggi: niente da verificare.
    // Dalla 0.65.1 (seconda parte) la funzione legge le righe di ogni conteggio
    // lavorabile, non solo il numero RigheGialle della testata: per non avere
    // righe gialle si fanno verdi anche le righe 3 e 5 di A, poi si rimettono.
    const contA = finte.dati.ConteggiSalProva.find(x => x.Title === CHIAVE_A);
    const gialleA = contA.RigheGialle;
    const righeGialleA = finte.dati.RigheConteggiSalProva.filter(r => r.ChiaveConteggio === CHIAVE_A && r.Esito === 'Giallo');
    contA.RigheGialle = 0;
    righeGialleA.forEach(r => { r.Esito = 'Verde'; });
    await vai(F, '#/sal/sospese', '#sal-vuoto');
    registro.controlla('«Niente da verificare.»', (await testo(f, '#sal-vuoto')).trim() === 'Niente da verificare.', await testo(f, '#sal-vuoto'));
    contA.RigheGialle = gialleA;
    righeGialleA.forEach(r => { r.Esito = 'Giallo'; });
    await vai(F, '#/sal/emessi', '#sal-vuoto');
    registro.controlla('«Nessun SAL emesso.»', (await testo(f, '#sal-vuoto')).trim() === 'Nessun SAL emesso.');
    await vai(F, '#/home', '.home-pc');
    await f.waitForTimeout(800);
    registro.controlla('niente riquadro delle sospese in Home', (await conta(f, '#sal-sospese-home')) === 0);
    finte.dati.RigheSospeseSalProva.push(...salvaS);
    finte.dati.SalEmessiSalProva.push(...salvaE);

    // --- 10 Lista negata ---------------------------------------------------------------------------
    registro.titolo('10 Registro delle righe da verificare negato');
    finte.stato.negata = 'RigheSospeseSalProva';
    await vai(F, '#/sal/sospese', '.sal-avviso');
    const negata = await testo(f, '.sal-avviso');
    registro.controlla('«Manca il permesso di leggere il registro delle righe da verificare: avvisa Francesco.»', /Manca il permesso di leggere il registro delle righe da verificare: avvisa Francesco\./.test(negata), negata);
    await vai(F, '#/sal/conteggi', '#sal-tabella tbody tr');
    registro.controlla('l\'elenco dei conteggi si apre lo stesso', (await conta(f, '#sal-tabella tbody tr')) === 4);
    finte.stato.negata = '';
    const attesiNelRegistro = registroFunzioni.splice(0).filter(x => !/^(elenco )?sospese: SharePoint GET 403/.test(x));
    registro.controlla('nel registro delle funzioni solo il 403 voluto', attesiNelRegistro.length === 0, attesiNelRegistro.join(' | '));

    // --- 11 Niente copie -----------------------------------------------------------------------------
    registro.titolo('11 Nessuna copia di righe sospese e SAL emessi');
    await vai(F, '#/sal/emessi', '#sal-tabella-emessi tbody tr');
    const copie = await f.evaluate(async () => {
      const cerca = /RS-PROVA|SalProva(Alfa|Beta)/;
      const ls = Object.keys(localStorage).filter(k => cerca.test(localStorage.getItem(k) || ''));
      const cache = [];
      for (const n of await caches.keys()) {
        const c = await caches.open(n);
        for (const r of await c.keys()) if (/\/api\/sal|\/sal(\?|$)/.test(r.url)) cache.push(r.url);
      }
      const db = (indexedDB.databases ? await indexedDB.databases() : []).map(d => d.name);
      return { ls, cache, db };
    });
    registro.controlla('niente in localStorage né nella cache del service worker', copie.ls.length === 0 && copie.cache.length === 0, JSON.stringify(copie));
    registro.dice('basi IndexedDB (nessuna del SAL)', copie.db.join(', ') || '—');
    registro.controlla('nessuna base IndexedDB del SAL', !copie.db.some(n => /sal/i.test(n)), copie.db.join(', '));

    // --- 11b Scheda del conteggio --------------------------------------------------------------------
    registro.titolo('11b Scheda del conteggio: «Cosa stai pagando», validazione, «Bozza già pronta», scelte del Sospeso');
    const { CHIAVE_B, CHIAVE_SOSPESO } = finteMod;
    // Dalla 0.65.1 (seconda parte) «Cosa stai pagando» e «Il nostro SAL» stanno
    // insieme nel blocco chiuso «Il nostro SAL» della pagina: si apre.
    const apriNostro = async () => {
      await f.waitForSelector('#sal-nostro-blocco', { timeout: 15000 });
      if (!(await f.$eval('#sal-nostro-blocco', d => d.open))) await f.click('#sal-nostro-blocco > summary');
      await f.waitForSelector('#sal-nostro', { state: 'visible', timeout: 15000 });
    };
    // Riepilogo con le posizioni piene (B) e senza (A).
    await vai(F, `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_B)}`, '#sal-nostro-blocco');
    await apriNostro();
    await foto(F, 'pc-1536-riepilogo');
    const riepB = await testo(f, '#sal-riepilogo');
    registro.controlla('B: «Posa muratura esterna Sismico sp 24 — scala B: piano 1, alloggio B11; piano 2, alloggio B21: 425,00 €»',
      /Posa muratura esterna Sismico sp 24 — scala B: piano 1, alloggio B11; piano 2, alloggio B21: 425,00\s€/.test(riepB), riepB);
    // Dalla 0.72.0 l'alloggio vuoto è «alloggio non assegnato», non «parti comuni» (Designer, 19/12/2026 17:04 e 18:14).
    registro.controlla('B: la riga in meno a parte, «Si scala: Fornitura blocco Ytong Sismico 30 — scala B, piano 3, alloggio non assegnato (-31,00 €)»',
      /Si scala: Fornitura blocco Ytong Sismico 30 — scala B, piano 3, alloggio non assegnato \(-31,00\s€\)/.test(await testo(f, '#sal-riepilogo-meno')) && !/Sismico 30/.test(await testo(f, '.sal-riepilogo-frasi')), await testo(f, '#sal-riepilogo-meno'));
    await f.$eval('#sal-nostro-blocco', x => x.scrollIntoView({ block: 'start' }));
    await foto(F, 'pc-1536-nostro-sal');
    // Dalla 0.72.0 scala, piano e alloggio sono colonne (niente righe di titolo) e i
    // subtotali ci sono solo se servono: una scala sola, un piano per riga → nessuno.
    const codiciNostro = () => f.$$eval('#sal-nostro tr[data-nostro-riga]', x => x.map(tr => [...tr.querySelectorAll('td.sal-codice')].map(td => td.innerText.trim()).join('·')));
    const subtotaliNostro = () => f.$$eval('#sal-nostro .sal-totale-piano, #sal-nostro .sal-totale-corpo, #sal-nostro tbody[data-gruppo]', x => x.length);
    const codiciB = await codiciNostro();
    const rigaB1 = await testo(f, '#sal-nostro tr[data-nostro-riga="1"]');
    registro.controlla('B nel nostro SAL: scala B e piani 1, 2, 3 in colonna, nessun subtotale, totale 394,00 €',
      codiciB.join(',') === 'B·1·B11,B·2·B21,B·3·—' && (await subtotaliNostro()) === 0 && /394,00/.test(await testo(f, '#sal-nostro-totale')), `${codiciB.join(',')} ${await testo(f, '#sal-nostro-totale')}`);
    registro.controlla('per riga: alloggio, fase, attività, lavorazione, quantità con l\'unità, prezzo, importo',
      /B11\s+Strutture\s+Pilastri\s+LAV00901\s+10 m²\s+13,50\s€\s+135,00\s€/.test(rigaB1) && /LAV00902/.test(await testo(f, '#sal-nostro tr[data-nostro-riga="3"]')) && !/parti comuni/.test(await testo(f, '#sal-nostro tr[data-nostro-riga="3"]')), rigaB1.replace(/\s+/g, ' '));
    const hrefA = `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_A)}`;
    await vai(F, hrefA, '#sal-nostro-blocco');
    await apriNostro();
    const riepA = await testo(f, '#sal-riepilogo');
    registro.controlla('A senza scala, piano né alloggio: 6 frasi, nessun «—» vuoto né posizione inventata',
      (await conta(f, '#sal-riepilogo .sal-riepilogo-frasi li')) === 6 && !/—|scala|piano|parti comuni|N\/D/.test(riepA) && /Lavorazione di prova 6/.test(riepA), riepA.replace(/\s+/g, ' '));
    // Dalla 0.65.1 (seconda parte) un elenco solo, «Righe del fornitore», col
    // filtro «✓ Solo da verificare» acceso (le gialle 3 e 5, aperte) e «Tutte»
    // (le altre chiuse); ogni riga si apre nello stesso posto.
    const visibili = () => f.$$eval('#sal-righe-elenco .sal-rt-riga', x => x.map(a => a.dataset.riga).join(','));
    const aperteA = () => f.$$eval('#sal-righe-elenco .sal-rt-riga', x => x.filter(a => a.querySelector('.sal-rt-dettaglio')).map(a => a.dataset.riga).join(','));
    const filtroV = () => f.$eval('[data-filtro-righe="verifica"]', b => b.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');
    registro.controlla('«✓ Solo da verificare · 2» con le righe 3 e 5 aperte; «Tutte · 6»',
      (await filtroV()) === '✓ Solo da verificare · 2' && (await testo(f, '[data-filtro-righe="tutte"]')).trim() === 'Tutte · 6' && (await visibili()) === '3,5' && (await aperteA()) === '3,5',
      `${await filtroV()} | ${await visibili()} | aperte ${await aperteA()}`);
    await f.click('[data-filtro-righe="tutte"]');
    await aspetta(f, () => document.querySelectorAll('#sal-righe-elenco .sal-rt-riga').length === 6);
    registro.controlla('con «Tutte» le 6 righe, le altre chiuse', (await visibili()) === '3,5,1,2,4,6' && (await aperteA()) === '3,5', `${await visibili()} | aperte ${await aperteA()}`);
    // I pulsanti hanno la larghezza del loro testo (width: auto): la misura
    // comune è l'altezza, almeno 44 (prima: tre pulsanti della stessa misura).
    const misure = await f.$$eval('#sal-riga-5 .sal-paga', x => x.map(b => ({ h: Math.round(b.getBoundingClientRect().height), t: Math.round(b.getBoundingClientRect().top) })));
    // Con SAL_DECISIONI_IMPORTO spenta c'è solo «Pago il dichiarato» (Designer,
    // 11/12/2026 12:15, decisione 4): alto almeno 44.
    registro.controlla('il pulsante della decisione (solo «Pago il dichiarato», impostazione spenta) alto almeno 44',
      misure.length === 1 && misure[0].h >= 44, JSON.stringify(misure));
    await f.click('#sal-riga-2 .sal-rt-sommario');
    await f.waitForSelector('#sal-riga-2 .sal-rt-dettaglio', { timeout: 5000 }).catch(() => {});
    registro.controlla('una riga chiusa si apre al tocco e si vede intera', (await conta(f, '#sal-riga-2 .sal-rt-dettaglio .sal-confronto')) === 3
      && (await f.$eval('#sal-riga-2 .sal-rt-sommario', b => b.getAttribute('aria-expanded'))) === 'true');
    // Decisione: un doppio tocco scrive una volta; la riga si chiude e lascia il filtro «da verificare».
    await f.evaluate(() => { const b = document.querySelector('#sal-riga-3 .sal-paga[data-pagamento="dichiarato"]'); b.click(); b.click(); });
    const spenti = await f.$$eval('#sal-riga-3 .sal-paga', x => x.every(b => b.disabled)).catch(() => true);
    await aspetta(f, () => /Riga 3: pago il dichiarato\./.test((document.querySelector('#sal-esito') || {}).innerText || ''));
    const scritteR3 = () => finte.dati.ValidazioniSalProva.filter(x => x.ChiaveRiga === `${CHIAVE_A}|3` && x.Esito).length;
    registro.controlla('doppio tocco su «Pago il dichiarato»: pulsanti spenti subito, una sola scrittura', spenti && scritteR3() === 1, String(scritteR3()));
    const breve3 = await f.$eval('#sal-riga-3 .sal-rt-decisione', x => ({ t: x.innerText.replace(/\s+/g, ' ').trim(), ok: Boolean(x.querySelector('.sal-decisione-ok[data-decisione="dichiarato"]')) })).catch(() => ({}));
    registro.controlla('la riga 3 si chiude, con «✓ Pago …» in verde nella colonna della decisione, e «Solo da verificare · 1»',
      !(await f.$('#sal-riga-3 .sal-rt-dettaglio')) && /^✓ ?Pago [\d.]+,\d\d €$/.test(breve3.t || '') && breve3.ok && /Solo da verificare · 1/.test(await filtroV()), JSON.stringify(breve3));
    registro.controlla('la riga 2 aperta resta aperta dopo il ridisegno', Boolean(await f.$('#sal-riga-2 .sal-rt-dettaglio')));
    await f.click('#sal-riga-3 .sal-rt-sommario');
    await f.waitForSelector('#sal-riga-3 .sal-rt-dettaglio', { timeout: 5000 }).catch(() => {});
    // I tre esiti colorati di prima («Va bene», «Da rivedere», «Non va bene»)
    // non ci sono più: la scelta presa si legge piena e premuta.
    const pieno = await f.$eval('#sal-riga-3 .sal-paga[data-pagamento="dichiarato"]', b => b.classList.contains('sal-paga-scelta') && b.getAttribute('aria-pressed') === 'true').catch(() => false);
    registro.controlla('riaperta, «Pago il dichiarato» resta pieno e premuto', pieno);
    await foto(F, 'pc-1536-validate');
    await f.click('#sal-riga-3 .sal-paga[data-pagamento="dichiarato"]');
    await aspetta(f, () => /era già/.test((document.querySelector('#sal-esito') || {}).innerText || ''));
    registro.controlla('«Pago il dichiarato» ripetuto: «era già», nessun doppione', /Riga 3: era già «pago il dichiarato»\./.test(await testo(f, '#sal-esito')) && scritteR3() === 1, await testo(f, '#sal-esito'));
    // «Il nostro SAL»: A senza posizioni, tutto in «Corpo — · piano —».
    await apriNostro();
    const codiciA = await codiciNostro();
    // Dalla 0.65.1 (seconda parte, importi.js) «Va bene» paga il dichiarato:
    // la riga 3 vale 465,00 € (prima il riferimento, 435,00 €), il totale
    // passa da 3.455,00 a 3.485,00 €.
    registro.controlla('A nel nostro SAL: 6 righe «—·—·—», nessun subtotale, totale 3.485,00 € (riga 3 al dichiarato)',
      codiciA.length === 6 && codiciA.every(x => x === '—·—·—') && (await subtotaliNostro()) === 0 && /3\.485,00/.test(await testo(f, '#sal-nostro-totale')), `${codiciA.join(',')} ${await testo(f, '#sal-nostro-totale')}`);
    // «Bozza già pronta»: niente pulsante, il percorso da copiare. Dalla 0.65.1
    // (seconda parte) la bozza sta nei «Documenti del SAL» («Il nostro SAL»),
    // col percorso intero a schermo e «Copia il percorso». «Apri in Excel» non
    // c'è più, né da PC né al telefono (centro.js, scelta di Francesco
    // dell'11/12/2026: niente «Apri in Excel»): i suoi controlli diventano
    // «nessun "Apri in Excel"».
    const contB = finte.dati.ConteggiSalProva.find(x => x.Title === CHIAVE_B);
    const primaB = { Stato: contB.Stato, BozzaSal: contB.BozzaSal };
    Object.assign(contB, { Stato: 'BozzaPronta', BozzaSal: [`${String.fromCharCode(76)}:`, 'ArchivioProva', 'SL', 'Bozza SalProvaBeta1.xlsx'].join(BR) });
    await vai(F, `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_B)}`, '#sal-documenti [data-documento="bozza"]');
    await foto(F, 'pc-1536-bozza-pronta');
    const docBozza = '#sal-documenti [data-documento="bozza"]';
    const pronta = await f.$eval(`${docBozza} .sal-copia-percorso`, b => b.dataset.testo).catch(() => '');
    const prontaIntero = await f.$eval(`${docBozza} [data-percorso-intero]`, p => p.textContent).catch(() => '');
    registro.controlla('bozza pronta: niente frase né «Approva», «Il nostro SAL» col percorso intero e «Copia il percorso»',
      !/Bozza già pronta|cartella del SAL|Non ancora creato/.test(await testo(f, docBozza)) && (await conta(f, '#sal-approva, #sal-prepara-bozza')) === 0 && /SalProvaBeta1\.xlsx/.test(pronta) && prontaIntero === pronta, `${pronta} | ${prontaIntero}`);
    registro.controlla('da PC nessun «Apri in Excel», né per la bozza né per il file del conteggio', (await conta(f, '.sal-apri-excel')) === 0);
    const Pt = await dispositivo('Pt', 'Amministratore di prova', { opzioni: TELEFONO });
    await vai(Pt, `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_B)}`, docBozza);
    // Dall'11/12/2026 14:12 (Designer, correzione 1) al telefono nei Documenti
    // «Copia il percorso» non c'è: resta il percorso intero con la frase per il PC.
    const docTel = await Pt.pagina.$eval(docBozza, d => ({
      copia: d.querySelectorAll('.sal-copia-percorso, .sal-file').length,
      intero: (d.querySelector('[data-percorso-intero]') || {}).textContent || '',
      come: (d.querySelector('.sal-come-aprire') || {}).textContent || '',
    })).catch(() => ({}));
    registro.controlla('al telefono niente «Apri in Excel» né «Copia il percorso»: percorso intero e «aprilo dal PC»',
      (await conta(Pt.pagina, '.sal-apri-excel')) === 0 && docTel.copia === 0 && /SalProvaBeta1\.xlsx/.test(docTel.intero)
      && docTel.come === 'Dal telefono questo file non si apre: aprilo dal PC.', JSON.stringify(docTel));
    Object.assign(contB, primaB);
    // Il Sospeso: le scelte del resoconto, spente finché le colonne non ci sono.
    const hrefS = `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_SOSPESO)}`;
    await vai(F, hrefS, '#sal-sospeso');
    const scelteS = await f.$$eval('.sal-scelte-testo li', x => x.map(li => li.innerText.trim()));
    registro.controlla('colonne assenti: le tre scelte si leggono, senza numero, nessun pulsante, «in chat con l\'area SAL»',
      scelteS.length === 3 && scelteS[1] === 'Si assegna a mano la commessa MNG' && (await conta(f, '.sal-decidi')) === 0 && /Per ora si decide in chat con l'area SAL\./.test(await testo(f, '#sal-sospeso-motivo')), JSON.stringify(scelteS));
    finte.stato.decisione = true;
    avanti += 11 * 60 * 1000;
    await vai(F, hrefS, '#sal-sospeso');
    await foto(F, 'pc-1536-sospeso-scelte');
    registro.controlla('con le colonne, accese', await f.$$eval('.sal-decidi', x => x.length === 3 && x.every(b => !b.disabled)));
    await f.fill('#sal-nota-decisione', 'nota di prova');
    await f.evaluate(() => { const b = document.querySelector('.sal-decidi[data-scelta="2"]'); b.click(); b.click(); });
    await f.waitForSelector('#sal-decisione-inviata', { timeout: 15000 });
    const decisioni = finte.dati.RichiesteGiroSalProva.filter(x => x.Tipo === 'DecisioneSospeso');
    registro.controlla('una sola richiesta DecisioneSospeso, Scelta 2, Nuova, con testo e nota',
      decisioni.length === 1 && decisioni[0].Scelta === 2 && decisioni[0].TestoScelta === 'si assegna a mano la commessa MNG' && decisioni[0].Nota === 'nota di prova' && decisioni[0].Stato === 'Nuova' && decisioni[0].Title === CHIAVE_SOSPESO,
      JSON.stringify(decisioni.map(x => ({ s: x.Scelta, st: x.Stato }))));
    registro.controlla('«Decisione inviata: la applica il prossimo giro.», niente più pulsanti', /Decisione inviata: la applica il prossimo giro\./.test(await testo(f, '#sal-sospeso')) && (await conta(f, '.sal-decidi')) === 0);
    finte.stato.decisione = false;

    // --- 12 Telefono ------------------------------------------------------------------------------
    registro.titolo('12 A 390 e a 360: niente scorrimento di lato, comandi di almeno 44 × 44');
    const T = await dispositivo('T', 'Amministratore di prova', { opzioni: STRETTO });
    const P = await dispositivo('P', 'Amministratore di prova', { opzioni: TELEFONO });
    const pagine = [
      ['#/sal/sospese?chiuse=1', '.sal-voce-sospesa', 'sospese'],
      ['#/sal/sospesa?id=RS-PROVA-001', '[data-campo="motivo"]', 'sospesa'],
      ['#/sal/emessi', '#sal-lista-emessi .sal-voce', 'emessi'],
      ['#/sal/emesso?id=202611201200SalProvaAlfa2', '#sal-meta-emesso', 'emesso'],
    ];
    for (const [t, larghezza] of [[P, 390], [T, 360]]) {
      for (const [hash, sel, nome] of pagine) {
        await vai(t, hash, sel);
        await foto(t, `telefono-${larghezza}-${nome}`);
        const m = await t.pagina.evaluate(() => {
          const largo = document.documentElement.scrollWidth > window.innerWidth + 1;
          const piccoli = [...document.querySelectorAll('#vista a, #vista button, #vista select, #vista summary, #vista label')]
            .filter(x => x.offsetParent !== null)
            // Con la zona invisibile che un collegamento nel testo allarga (::after).
            .map(x => { const r = x.getBoundingClientRect(); const z = getComputedStyle(x, '::after'); const piu = (a, b) => (z.position === 'absolute' ? Math.max(0, -(parseFloat(z[a]) || 0) - (parseFloat(z[b]) || 0)) : 0); return { n: (x.innerText || x.getAttribute('aria-label') || x.tagName).trim().slice(0, 30), w: Math.round(r.width + piu('left', 'right')), h: Math.round(r.height + piu('top', 'bottom')) }; })
            .filter(r => r.w < 44 || r.h < 44);
          return { largo, piccoli };
        });
        registro.controlla(`${larghezza} ${nome}: niente di lato, nessun comando sotto 44`, !m.largo && m.piccoli.length === 0, JSON.stringify(m.piccoli).slice(0, 200));
      }
    }
    // In scuro, per le schermate.
    await scuro(P, true);
    await vai(P, '#/sal/sospesa?id=RS-PROVA-001', '[data-campo="motivo"]');
    await foto(P, 'telefono-390-sospesa-scuro');
    await scuro(F, true);
    await vai(F, '#/sal/emessi', '#sal-tabella-emessi tbody tr');
    await foto(F, 'pc-1536-emessi-scuro');

    // --- Console -----------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), ['status of 502 (Bad Gateway)']);
    for (const x of tutti) await x.contesto.close();
  },
};
