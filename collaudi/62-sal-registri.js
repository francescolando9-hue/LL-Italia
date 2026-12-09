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
//   1  in cima all'elenco dei conteggi le schede «Conteggi · Righe sospese · SAL
//      emessi»; il tocco su «Righe sospese» porta a #/sal/sospese;
//   2  righe sospese da PC: 3 righe in 3 gruppi per fornitore, con la prima riga
//      del motivo e l'importo; «Mostra anche le chiuse» → 4 righe e `chiuse=1`
//      nell'indirizzo; ricaricando restano 4 e l'interruttore acceso;
//   3  scheda della riga di A: motivo e proposta per intero con gli a capo;
//      «Apri il conteggio» è un pulsante pieno e apre la scheda di A;
//   4  nella scheda di A «Righe sospese: 1 aperta» porta alle sospese di A: 1 riga;
//   5  SAL emessi da PC: 3 righe, Beta, Alfa n. 2, Alfa n. 1; fornitore «Fornitore
//      Prova Alfa» → 2 righe e `fornitore=` nell'indirizzo, che resta ricaricando;
//      cantiere MNG con fornitore «Tutti» → 1 riga;
//   6  scheda di Alfa n. 2: «SAL n. 2 · Serie di prova», Lavori, 800,00 €, il
//      PDF con «Copia»; «Apri il conteggio» → la scheda dell'Emesso, che dice
//      «Emesso: SAL n. 2 · Serie di prova» e torna al SAL emesso;
//   7  Home da PC di chi supervisiona: «Righe sospese del SAL» col numero 3, che
//      porta a #/sal/sospese;
//   8  chi lavora senza giri: «Nessuna riga sospesa aperta.» e «Nessun SAL emesso.»,
//      nessun errore; con A girato vede 1 riga sospesa e 1 SAL agganciato ad A;
//   9  liste vuote per chi supervisiona: le stesse frasi, niente riquadro in Home;
//  10  lista delle sospese negata: la pagina dice «Manca il permesso di leggere le
//      righe sospese: avvisa Francesco.»; l'elenco dei conteggi si apre lo stesso;
//  11  nessuna copia: niente di righe sospese e SAL emessi in localStorage,
//      IndexedDB o nella cache del service worker;
//  12  a 390 e a 360, nelle quattro pagine: niente scorrimento di lato, comandi di
//      almeno 44 × 44;
//  13  nessun errore in console oltre alle risposte d'errore volute.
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
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama });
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
    registro.titolo('1 Le schede del modulo in cima all\'elenco');
    await vai(F, '#/sal', '#sal-tabella tbody tr');
    const schede = await f.$$eval('.sal-schede a', x => x.map(a => a.innerText.trim()));
    registro.controlla('«Conteggi · Righe sospese · SAL emessi», «Conteggi» attiva',
      schede.join('|') === 'Conteggi|Righe sospese|SAL emessi' && (await testo(f, '.sal-schede a[aria-current="page"]')).trim() === 'Conteggi', schede.join('|'));
    await f.click('.sal-schede a[data-scheda="sospese"]');
    await aspetta(f, () => location.hash.startsWith('#/sal/sospese') && document.querySelector('.sal-voce-sospesa'));
    registro.controlla('il tocco su «Righe sospese» porta a #/sal/sospese', (await hashDi(f)).startsWith('#/sal/sospese'), await hashDi(f));

    // --- 2 Righe sospese ------------------------------------------------------------------------
    registro.titolo('2 Righe sospese da PC: per fornitore, aperte, «Mostra anche le chiuse»');
    await vai(F, '#/sal/sospese', '.sal-voce-sospesa');
    await foto(F, 'pc-1536-sospese');
    const gruppi = await f.$$eval('.sal-gruppo', x => x.map(g => g.dataset.fornitore));
    registro.controlla('3 righe aperte in 3 gruppi per fornitore', (await conta(f, '.sal-voce-sospesa')) === 3 && gruppi.join('|') === 'Fornitore Prova Alfa|Fornitore Prova Beta|Fornitore Prova Gamma', gruppi.join('|'));
    const rigaAlfa = await testo(f, '.sal-voce-sospesa[data-id="RS-PROVA-001"]');
    registro.controlla('con commessa, conteggio, importo e la prima riga del motivo',
      /SNZ2\.2|Settimo/.test(rigaAlfa) && /ConteggioProva1\.xlsx/.test(rigaAlfa) && /250,00/.test(rigaAlfa) && rigaAlfa.includes(MOTIVO_SOSPESA.split('\n')[0]) && !rigaAlfa.includes(MOTIVO_SOSPESA.split('\n')[1]),
      rigaAlfa.replace(/\s+/g, ' '));
    await f.check('#sal-mostra-chiuse');
    await aspetta(f, () => document.querySelectorAll('.sal-voce-sospesa').length === 4);
    registro.controlla('«Mostra anche le chiuse»: 4 righe e chiuse=1 nell\'indirizzo', (await conta(f, '.sal-voce-sospesa')) === 4 && /chiuse=1/.test(await hashDi(f)), await hashDi(f));
    await f.reload();
    await f.waitForSelector('.sal-voce-sospesa', { timeout: 20000 });
    registro.controlla('ricaricando restano 4 righe e l\'interruttore acceso', (await conta(f, '.sal-voce-sospesa')) === 4 && await f.$eval('#sal-mostra-chiuse', c => c.checked));

    // --- 3 Scheda della riga sospesa ------------------------------------------------------------
    registro.titolo('3 Scheda della riga sospesa: tutto per intero, poi il conteggio');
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
    await f.waitForSelector('.sal-riga', { timeout: 15000 });
    registro.controlla('e apre la scheda di A', (await hashDi(f)) === `#/sal/scheda?chiave=${CHIAVE_A}`, await hashDi(f));

    // --- 4 Dalla scheda del conteggio alle sue sospese ------------------------------------------
    registro.titolo('4 Dal conteggio alle sue righe sospese');
    const collegatiA = await testo(f, '#sal-collegati');
    registro.controlla('«Righe sospese: 1 aperta»', /Righe sospese: 1 aperta/.test(collegatiA), collegatiA);
    await f.click('#sal-collegati [data-sospese-conteggio]');
    await aspetta(f, () => location.hash.includes('conteggio=') && document.querySelector('.sal-voce-sospesa'));
    registro.controlla('porta alle sospese di A: 1 riga', (await conta(f, '.sal-voce-sospesa')) === 1 && (await f.$eval('.sal-voce-sospesa', a => a.dataset.id)) === 'RS-PROVA-001');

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
    await f.waitForSelector('#sal-etichetta-emesso', { timeout: 15000 });
    await foto(F, 'pc-1536-emesso');
    registro.controlla('«SAL n. 2 · Serie di prova», 800,00 €', (await testo(f, '#sal-etichetta-emesso')) === 'SAL n. 2 · Serie di prova' && /800,00/.test(await testo(f, '#sal-importo-emesso')));
    registro.controlla('il PDF a video con «Copia»', /SalProvaAlfa2\.pdf/.test(await testo(f, '[data-percorso="pdf"]')) && (await conta(f, '[data-percorso="pdf"] .sal-copia')) === 1);
    await f.click('#sal-apri-conteggio');
    await f.waitForSelector('#sal-collegati', { timeout: 15000 });
    const collegatiE = await testo(f, '#sal-collegati');
    registro.controlla('la scheda dell\'Emesso dice «Emesso: SAL n. 2 · Serie di prova»',
      (await hashDi(f)) === `#/sal/scheda?chiave=${CHIAVE_EMESSO}` && /Emesso: SAL n\. 2 · Serie di prova/.test(collegatiE), collegatiE);
    await f.click('#sal-collegati [data-emesso]');
    await f.waitForSelector('#sal-etichetta-emesso', { timeout: 15000 });
    registro.controlla('e torna al SAL emesso', /emesso\?id=202611201200SalProvaAlfa2/.test(await hashDi(f)), await hashDi(f));

    // --- 7 Home da PC -----------------------------------------------------------------------------
    registro.titolo('7 Home da PC: righe sospese aperte per chi supervisiona');
    await vai(F, '#/home', '#sal-sospese-home');
    await foto(F, 'pc-1536-home');
    const home = await testo(f, '#sal-sospese-home');
    registro.controlla('«Righe sospese del SAL» col numero 3', /Righe sospese del SAL\s*3/.test(home) && /3 righe sospese aperte/.test(home), home);
    registro.controlla('che porta a #/sal/sospese', (await f.$eval('#sal-sospese-home a', a => a.getAttribute('href'))) === '#/sal/sospese');

    // --- 8 Chi lavora -------------------------------------------------------------------------------
    registro.titolo('8 Chi lavora: solo ciò che è agganciato ai conteggi girati a lui');
    await vai(V, '#/sal/sospese', '#sal-vuoto');
    registro.controlla('senza giri: «Nessuna riga sospesa aperta.»', (await testo(v, '#sal-vuoto')).trim() === 'Nessuna riga sospesa aperta.', await testo(v, '#sal-vuoto'));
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
    registro.controlla('con A girato: 1 riga sospesa', (await conta(v, '.sal-voce-sospesa')) === 1);
    await vai(V, '#/sal/emessi', '#sal-lista-emessi .sal-voce');
    registro.controlla('e 1 SAL emesso, quello di A', (await conta(v, '#sal-lista-emessi .sal-voce')) === 1 && /SAL n\. 3/.test(await testo(v, '#sal-lista-emessi')));

    // --- 9 Liste vuote ----------------------------------------------------------------------------
    registro.titolo('9 Liste vuote per chi supervisiona');
    const salvaS = finte.dati.RigheSospeseSalProva.splice(0);
    const salvaE = finte.dati.SalEmessiSalProva.splice(0);
    await vai(F, '#/sal/sospese', '#sal-vuoto');
    registro.controlla('«Nessuna riga sospesa aperta.»', (await testo(f, '#sal-vuoto')).trim() === 'Nessuna riga sospesa aperta.');
    await vai(F, '#/sal/emessi', '#sal-vuoto');
    registro.controlla('«Nessun SAL emesso.»', (await testo(f, '#sal-vuoto')).trim() === 'Nessun SAL emesso.');
    await vai(F, '#/home', '.home-pc');
    await f.waitForTimeout(800);
    registro.controlla('niente riquadro delle sospese in Home', (await conta(f, '#sal-sospese-home')) === 0);
    finte.dati.RigheSospeseSalProva.push(...salvaS);
    finte.dati.SalEmessiSalProva.push(...salvaE);

    // --- 10 Lista negata ---------------------------------------------------------------------------
    registro.titolo('10 Lista delle sospese negata');
    finte.stato.negata = 'RigheSospeseSalProva';
    await vai(F, '#/sal/sospese', '.sal-avviso');
    const negata = await testo(f, '.sal-avviso');
    registro.controlla('«Manca il permesso di leggere le righe sospese: avvisa Francesco.»', /Manca il permesso di leggere le righe sospese: avvisa Francesco\./.test(negata), negata);
    await vai(F, '#/sal', '#sal-tabella tbody tr');
    registro.controlla('l\'elenco dei conteggi si apre lo stesso', (await conta(f, '#sal-tabella tbody tr')) === 4);
    finte.stato.negata = '';
    const attesiNelRegistro = registroFunzioni.splice(0).filter(x => !/^sospese: SharePoint GET 403/.test(x));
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

    // --- 12 Telefono ------------------------------------------------------------------------------
    registro.titolo('12 A 390 e a 360: niente scorrimento di lato, comandi di almeno 44 × 44');
    const T = await dispositivo('T', 'Amministratore di prova', { opzioni: STRETTO });
    const P = await dispositivo('P', 'Amministratore di prova', { opzioni: TELEFONO });
    const pagine = [
      ['#/sal/sospese?chiuse=1', '.sal-voce-sospesa', 'sospese'],
      ['#/sal/sospesa?id=RS-PROVA-001', '[data-campo="motivo"]', 'sospesa'],
      ['#/sal/emessi', '#sal-lista-emessi .sal-voce', 'emessi'],
      ['#/sal/emesso?id=202611201200SalProvaAlfa2', '#sal-etichetta-emesso', 'emesso'],
    ];
    for (const [t, larghezza] of [[P, 390], [T, 360]]) {
      for (const [hash, sel, nome] of pagine) {
        await vai(t, hash, sel);
        await foto(t, `telefono-${larghezza}-${nome}`);
        const m = await t.pagina.evaluate(() => {
          const largo = document.documentElement.scrollWidth > window.innerWidth + 1;
          const piccoli = [...document.querySelectorAll('#vista a, #vista button, #vista select, #vista summary, #vista label')]
            .filter(x => x.offsetParent !== null)
            .map(x => { const r = x.getBoundingClientRect(); return { n: (x.innerText || x.getAttribute('aria-label') || x.tagName).trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) }; })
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
